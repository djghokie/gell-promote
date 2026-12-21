import assert from 'node:assert';
import crypto from 'node:crypto';

import runtime from '../../gell-runtime/mocha.js';

import * as tokenSnapshot from '../../gell-wss/snapshot/token.js';
import * as broadcastEvent from '../../gell-wss/event/broadcast.js';
import * as signEvent from '../../gell-wss/event/sign.js';
import * as statsSnapshot from '../../gell-wss/snapshot/stats.js';

const SECRET = 'unit-test-secret';

function decode(token) {
    const [header, payload, signature] = token.split('.');

    return {
        header: JSON.parse(Buffer.from(header, 'base64url').toString()),
        claims: JSON.parse(Buffer.from(payload, 'base64url').toString()),
        signed: `${header}.${payload}`,
        signature,
    };
}

function browser(attributes) {
    return { snapshotAttribute: name => attributes[name] };
}

const ADMINISTRATOR = browser({
    user: { id: 'u-1', displayName: 'Admin', email: 'admin@bluehour.test' },
    tenantId: 'INCUBATOR:BLUEHOUR',
    role: 'administrator',
});

describe('gell-wss', function() {
    before(runtime.beforeAll);

    describe('wss.token', function() {
        beforeEach(function() {
            this.deps.define('wss', () => ({ secret: SECRET }));
        })

        it('issues an HS256 token for the caller', async function() {
            const { token, expiresAt } = await tokenSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });

            const { header, claims, signed, signature } = decode(token);

            assert.deepStrictEqual(header, { alg: 'HS256', typ: 'JWT' });
            assert.strictEqual(signature, crypto.createHmac('sha256', SECRET).update(signed).digest('base64url'));

            assert.strictEqual(claims.sub, 'u-1');
            assert.strictEqual(claims.email, 'admin@bluehour.test');
            assert.strictEqual(claims.name, 'Admin');
            assert.strictEqual(claims.tenantId, 'INCUBATOR:BLUEHOUR');
            assert.strictEqual(claims.role, 'administrator');
            assert.strictEqual(claims.aud, 'gell-wss');
            assert.strictEqual(claims.exp - claims.iat, 60);
            assert.strictEqual(expiresAt, claims.exp * 1000);
        })

        it('issues a unique token each time', async function() {
            const first = await tokenSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });
            const second = await tokenSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });

            assert.notStrictEqual(decode(first.token).claims.jti, decode(second.token).claims.jti);
        })

        it('uses the configured ttl', async function() {
            this.deps.define('wss', () => ({ secret: SECRET, ttl: 15 }));

            const { token } = await tokenSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });
            const { claims } = decode(token);

            assert.strictEqual(claims.exp - claims.iat, 15);
        })

        it('rejects as 500 when no secret is configured', async function() {
            this.deps.define('wss', () => ({}));

            await assert.rejects(tokenSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps }), { status: 500, message: /wss\.secret/ });
        })

        it('issues a token from effect params', async function() {
            const { token } = await tokenSnapshot.effect({
                params: { userId: 'u-2', tenantId: 'INCUBATOR:BLUEHOUR', role: 'administrator' },
                deps: this.deps
            });

            const { claims } = decode(token);

            assert.strictEqual(claims.sub, 'u-2');
            assert.strictEqual(claims.email, undefined);
        })

    })

    describe('wss.broadcast', function() {
        beforeEach(function() {
            const requests = this.requests = [];

            this.deps.define('wss', () => ({ url: 'ws://localhost:8787/connect', secret: SECRET }));
            this.deps.define('fetch', () => async (url, options) => {
                requests.push({ url, options });

                return {
                    ok: true,
                    status: 200,
                    json: async () => ({ id: 'b-1', connections: 2, delivered: 2, failed: 0 }),
                };
            });
        })

        it('posts the message to the broadcast endpoint', async function() {
            const result = await broadcastEvent.effect({ params: { message: 'hello', data: { a: 1 } }, deps: this.deps });

            assert.deepStrictEqual(result, { id: 'b-1', connections: 2, delivered: 2, failed: 0 });

            const [{ url, options }] = this.requests;
            const body = JSON.parse(options.body);

            assert.strictEqual(url, 'http://localhost:8787/broadcast');
            assert.strictEqual(options.method, 'POST');
            assert.strictEqual(body.message, 'hello');
            assert.deepStrictEqual(body.data, { a: 1 });
            assert.strictEqual(typeof body.sentAt, 'number');
        })

        it('signs a broadcast token for the sender', async function() {
            await broadcastEvent.effect({ params: { message: 'hello', sender: { sub: 'job:test', name: 'test job' } }, deps: this.deps });

            const token = this.requests[0].options.headers.Authorization.replace('Bearer ', '');
            const { claims, signed, signature } = decode(token);

            assert.strictEqual(signature, crypto.createHmac('sha256', SECRET).update(signed).digest('base64url'));
            assert.strictEqual(claims.aud, 'gell-wss/broadcast');
            assert.strictEqual(claims.sub, 'job:test');
            assert.strictEqual(claims.name, 'test job');
            assert.strictEqual(claims.exp - claims.iat, 30);
        })

        it('sends as system without a sender', async function() {
            await broadcastEvent.effect({ params: { message: 'hello' }, deps: this.deps });

            const { claims } = decode(this.requests[0].options.headers.Authorization.replace('Bearer ', ''));

            assert.strictEqual(claims.sub, 'system');
        })

        it('sends as the caller from the action', async function() {
            await broadcastEvent.action({ caller: ADMINISTRATOR, params: { message: 'hello' }, deps: this.deps });

            const { claims } = decode(this.requests[0].options.headers.Authorization.replace('Bearer ', ''));

            assert.strictEqual(claims.sub, 'u-1');
            assert.strictEqual(claims.email, 'admin@bluehour.test');
        })

        it('uses an https url for a wss server', async function() {
            this.deps.define('wss', () => ({ url: 'wss://bhi-wss.example.workers.dev/connect', secret: SECRET }));

            await broadcastEvent.effect({ params: { message: 'hello' }, deps: this.deps });

            assert.strictEqual(this.requests[0].url, 'https://bhi-wss.example.workers.dev/broadcast');
        })

        it('rejects as 502 when the server refuses', async function() {
            this.deps.define('fetch', () => async () => ({ ok: false, status: 401, statusText: 'Unauthorized', json: async () => ({ error: 'token signature is invalid' }) }));

            await assert.rejects(broadcastEvent.effect({ params: { message: 'hello' }, deps: this.deps }), { status: 502, message: /status=401; error=token signature is invalid/ });
        })

        it('rejects as 500 when no url is configured', async function() {
            this.deps.define('wss', () => ({ secret: SECRET }));

            await assert.rejects(broadcastEvent.effect({ params: { message: 'hello' }, deps: this.deps }), { status: 500, message: /wss\.url/ });
        })

    })

    describe('wss.sign', function() {
        function sign(params) {
            return signEvent.effect({
                params,
                deps: this.deps
            });
        }

        beforeEach(function() {
            this.deps.define('wss', () => ({ secret: SECRET }));
        })

        it('signs an HS256 token with the claims', async function() {
            const { token, issuedAt, expiresAt } = await sign.call(this, { claims: { sub: 'u-1', role: 'administrator' } });

            const { header, claims, signed, signature } = decode(token);

            assert.deepStrictEqual(header, { alg: 'HS256', typ: 'JWT' });
            assert.strictEqual(signature, crypto.createHmac('sha256', SECRET).update(signed).digest('base64url'));
            assert.strictEqual(claims.sub, 'u-1');
            assert.strictEqual(claims.role, 'administrator');
            assert.strictEqual(claims.aud, 'gell-wss');
            assert.strictEqual(issuedAt, claims.iat * 1000);
            assert.strictEqual(expiresAt, claims.exp * 1000);
            assert(claims.jti);
        })

        it('signs for the broadcast audience', async function() {
            const { token } = await sign.call(this, { claims: { sub: 'system' }, audience: signEvent.BROADCAST_AUDIENCE });

            assert.strictEqual(decode(token).claims.aud, 'gell-wss/broadcast');
        })

        it('does not let claims override the audience or expiry', async function() {
            const { token } = await sign.call(this, { claims: { sub: 'u-1', aud: 'other', exp: 9999999999 } });

            const { claims } = decode(token);

            assert.strictEqual(claims.aud, 'gell-wss');
            assert.strictEqual(claims.exp - claims.iat, 60);
        })

        it('takes ttl from params, then the wss dependency, then 60s', async function() {
            this.deps.define('wss', () => ({ secret: SECRET, ttl: 15 }));

            const configured = decode((await sign.call(this, { claims: { sub: 'u-1' } })).token).claims;
            const explicit = decode((await sign.call(this, { claims: { sub: 'u-1' }, ttl: 5 })).token).claims;

            assert.strictEqual(configured.exp - configured.iat, 15);
            assert.strictEqual(explicit.exp - explicit.iat, 5);
        })

        it('rejects as 500 when no secret is configured', async function() {
            this.deps.define('wss', () => ({}));

            await assert.rejects(sign.call(this, { claims: { sub: 'u-1' } }), { status: 500, message: /wss\.secret/ });
        })

        it('is not exposed as an action', function() {
            assert.strictEqual(signEvent.action, undefined);
            assert.deepStrictEqual(Object.keys(signEvent.__metadata.triggers), ['effect']);
        })
    })

    describe('wss.stats', function() {
        const STATS = { service: 'gell-wss', connections: 1, users: 1, sockets: [{ id: 'c-1' }], serverTime: 5 };

        beforeEach(function() {
            const requests = this.requests = [];

            this.respond = { ok: true, status: 200, body: STATS };
            this.deps.define('wss', () => ({ url: 'wss://wss.example.com/connect', secret: SECRET }));
            this.deps.define('fetch', () => async (url, options) => {
                requests.push({ url, options });

                if (this.respond.throws) throw this.respond.throws;

                return { ok: this.respond.ok, status: this.respond.status, json: async () => this.respond.body };
            });
        })

        it('gets the stats endpoint with a stats token for the caller', async function() {
            const result = await statsSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });

            assert.strictEqual(result.status, 'OK');
            assert.strictEqual(result.url, 'wss://wss.example.com/connect');
            assert.deepStrictEqual(result.sockets, [{ id: 'c-1' }]);
            assert.strictEqual(typeof result.checkedAt, 'number');

            const [{ url, options }] = this.requests;
            const { claims } = decode(options.headers.Authorization.slice(7));

            assert.strictEqual(url, 'https://wss.example.com/stats');
            assert.strictEqual(options.method, undefined);
            assert.strictEqual(claims.aud, 'gell-wss/stats');
            assert.strictEqual(claims.sub, 'u-1');
            assert.strictEqual(claims.exp - claims.iat, 30);
        })

        it('asks as system from the effect', async function() {
            await statsSnapshot.effect({ params: {}, deps: this.deps });

            const { claims } = decode(this.requests[0].options.headers.Authorization.slice(7));

            assert.strictEqual(claims.sub, 'system');
        })

        it('answers UNREACHABLE when the server can not be reached', async function() {
            this.respond.throws = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });

            const result = await statsSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps });

            assert.strictEqual(result.status, 'UNREACHABLE');
            assert.strictEqual(result.error, 'ECONNREFUSED');
        })

        it('rejects as 502 when the server refuses', async function() {
            this.respond = { ok: false, status: 401, body: { error: 'token signature is invalid' } };

            await assert.rejects(statsSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps }), { status: 502, message: /status=401; error=token signature is invalid/ });
        })

        it('rejects as 500 when no url is configured', async function() {
            this.deps.define('wss', () => ({ secret: SECRET }));

            await assert.rejects(statsSnapshot.api({ caller: ADMINISTRATOR, deps: this.deps }), { status: 500 });
        })
    })

    describe('roles', function() {
        it('declares no roles, so an application restricts them when it registers them', function() {
            assert.strictEqual(tokenSnapshot.__metadata.triggers.api.roles, undefined);
            assert.strictEqual(broadcastEvent.__metadata.triggers.action.roles, undefined);
            assert.strictEqual(statsSnapshot.__metadata.triggers.api.roles, undefined);
        })
    })
})
