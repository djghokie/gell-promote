import assert from 'node:assert';
import crypto from 'node:crypto';

import DependencyContainer from 'gell-dependency/container.js';

import * as signEvent from '../../gell-wss/event/sign.js';

import { BROADCAST_AUDIENCE, parseRoles, verify } from '../../gell-wss/worker/token.js';

const SECRET = 'unit-test-secret';
const NOW = Date.now();

const LOGGER = { info() {}, warn() {}, error() {}, debug() {} };

const CLAIMS = { sub: 'u-1', email: 'admin@bluehour.test', tenantId: 'INCUBATOR:BLUEHOUR', role: 'administrator' };

async function signed(claims = CLAIMS, options = {}) {
    const deps = new DependencyContainer({
        logger: () => LOGGER,
        wss: () => ({ secret: options.secret ?? SECRET }),
    });

    return signEvent.effect({
        params: { claims, audience: options.audience, ttl: options.ttl ?? 60 },
        deps
    });
}

async function sign(claims, options) {
    return (await signed(claims, options)).token;
}

function forge(header, payload, secret = SECRET) {
    const encode = o => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = encode(header);
    const body = encode(payload);
    const signature = crypto.createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');

    return `${head}.${body}.${signature}`;
}

describe('gell-wss worker token', function() {
    it('verifies a token signed by wss.sign', async function() {
        const result = await verify(await sign(), SECRET, { now: NOW });

        assert.strictEqual(result.ok, true);
        assert.strictEqual(result.claims.sub, 'u-1');
        assert.strictEqual(result.claims.tenantId, 'INCUBATOR:BLUEHOUR');
        assert.strictEqual(result.claims.role, 'administrator');
        assert.strictEqual(result.claims.aud, 'gell-wss');
        assert.strictEqual(result.claims.exp - result.claims.iat, 60);
        assert(result.claims.jti);
    });

    it('refuses a missing token', async function() {
        assert.deepStrictEqual(await verify(null, SECRET, { now: NOW }), { ok: false, status: 401, reason: 'token is required' });
    });

    it('refuses when no secret is configured', async function() {
        const result = await verify(await sign(), undefined, { now: NOW });

        assert.strictEqual(result.status, 500);
    });

    it('refuses a malformed token', async function() {
        assert.strictEqual((await verify('abc', SECRET, { now: NOW })).reason, 'token is malformed');
        assert.strictEqual((await verify('a.b.c', SECRET, { now: NOW })).reason, 'token is malformed');
    });

    it('refuses a token signed with another secret', async function() {
        const result = await verify(await sign(CLAIMS, { secret: 'other' }), SECRET, { now: NOW });

        assert.deepStrictEqual(result, { ok: false, status: 401, reason: 'token signature is invalid' });
    });

    it('refuses a tampered payload', async function() {
        const [header, , signature] = (await sign()).split('.');
        const payload = Buffer.from(JSON.stringify({ ...CLAIMS, role: 'administrator', sub: 'someone-else', aud: 'gell-wss', exp: Math.floor(NOW / 1000) + 60 })).toString('base64url');

        assert.strictEqual((await verify(`${header}.${payload}.${signature}`, SECRET, { now: NOW })).reason, 'token signature is invalid');
    });

    it('refuses an expired token, allowing 30s of clock skew', async function() {
        const { token, expiresAt } = await signed();

        assert.strictEqual((await verify(token, SECRET, { now: expiresAt + 29 * 1000 })).ok, true);
        assert.deepStrictEqual(await verify(token, SECRET, { now: expiresAt + 31 * 1000 }), { ok: false, status: 401, reason: 'token has expired' });
    });

    it('refuses a token issued in the future', async function() {
        const iat = Math.floor(NOW / 1000) + 120;
        const token = forge({ alg: 'HS256', typ: 'JWT' }, { ...CLAIMS, aud: 'gell-wss', iat, exp: iat + 60 });

        assert.strictEqual((await verify(token, SECRET, { now: NOW })).reason, 'token is not yet valid');
    });

    it('refuses another algorithm', async function() {
        const token = forge({ alg: 'none', typ: 'JWT' }, { ...CLAIMS, aud: 'gell-wss', exp: Math.floor(NOW / 1000) + 60 });

        assert.strictEqual((await verify(token, SECRET, { now: NOW })).reason, 'token algorithm is not supported');
    });

    it('refuses another audience', async function() {
        const token = forge({ alg: 'HS256', typ: 'JWT' }, { ...CLAIMS, aud: 'other', exp: Math.floor(NOW / 1000) + 60 });

        assert.strictEqual((await verify(token, SECRET, { now: NOW })).reason, 'token audience is invalid');
    });

    it('refuses a token without a subject', async function() {
        const { sub, ...claims } = CLAIMS;

        assert.strictEqual((await verify(await sign(claims), SECRET, { now: NOW })).reason, 'token has no subject');
    });

    it('refuses a role that is not allowed as 403', async function() {
        const result = await verify(await sign({ ...CLAIMS, role: 'user' }), SECRET, { now: NOW, roles: ['administrator'] });

        assert.deepStrictEqual(result, { ok: false, status: 403, reason: 'role is not allowed (role=user)' });
    });

    it('allows any role when no roles are configured', async function() {
        assert.strictEqual((await verify(await sign({ ...CLAIMS, role: 'user' }), SECRET, { now: NOW, roles: [] })).ok, true);
    });

    describe('broadcast audience', function() {
        const broadcastToken = () => sign({ sub: 'system' }, { audience: signEvent.BROADCAST_AUDIENCE });

        it('verifies a broadcast token signed by wss.sign', async function() {
            const result = await verify(await broadcastToken(), SECRET, { now: NOW, audience: BROADCAST_AUDIENCE });

            assert.strictEqual(result.ok, true);
            assert.strictEqual(result.claims.aud, 'gell-wss/broadcast');
        });

        it('refuses a broadcast token for connecting', async function() {
            assert.strictEqual((await verify(await broadcastToken(), SECRET, { now: NOW })).reason, 'token audience is invalid');
        });

        it('refuses a connect token for broadcasting', async function() {
            assert.strictEqual((await verify(await sign(), SECRET, { now: NOW, audience: BROADCAST_AUDIENCE })).reason, 'token audience is invalid');
        });
    });

    it('parses a comma separated role list', function() {
        assert.deepStrictEqual(parseRoles(' administrator, editor ,'), ['administrator', 'editor']);
        assert.deepStrictEqual(parseRoles(undefined), []);
    });
});
