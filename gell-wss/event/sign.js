import crypto from 'node:crypto';

import { AUDIENCE, BROADCAST_AUDIENCE, STATS_AUDIENCE } from '../audiences.js';

export { AUDIENCE, BROADCAST_AUDIENCE, STATS_AUDIENCE };
const DEFAULT_TTL = 60;

export const __metadata = {
    name: 'wss.sign',
    description: 'signs an HS256 token for the websocket server with the wss dependency\'s shared secret',
    triggers: {
        effect: {
            params: {
                claims: 'object',
                audience: { type: 'string', optional: true, validate: { enum: [AUDIENCE, BROADCAST_AUDIENCE, STATS_AUDIENCE] } },
                ttl: { type: 'integer', optional: true, validate: { positive: true, max: 3600 } }
            }
        }
    }
}

function encode(o) {
    return Buffer.from(JSON.stringify(o)).toString('base64url');
}

export async function effect({ params={}, deps }) {
    const { logger } = deps.resolve('logger');
    const wss = deps.resolveSingle({ name: 'wss', optional: true });

    logger.info('executing effect (name="wss.sign")');

    const { claims, audience=AUDIENCE } = params;

    if (!wss?.secret) throw Object.assign(new Error('websocket token secret is not configured (wss.secret)'), { status: 500 });

    const ttl = params.ttl || wss.ttl || DEFAULT_TTL;
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + ttl;

    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({ ...claims, aud: audience, iat, exp, jti: crypto.randomUUID() });
    const signature = crypto.createHmac('sha256', wss.secret).update(`${header}.${payload}`).digest('base64url');

    logger.info(`signed websocket token (sub=${claims.sub}; aud=${audience}; ttl=${ttl})`);

    return {
        token: `${header}.${payload}.${signature}`,
        issuedAt: iat * 1000,
        expiresAt: exp * 1000,
    };
}
