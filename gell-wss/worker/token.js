import { AUDIENCE, BROADCAST_AUDIENCE, STATS_AUDIENCE } from '../audiences.js';

export { AUDIENCE, BROADCAST_AUDIENCE, STATS_AUDIENCE };

const CLOCK_SKEW = 30;

const encoder = new TextEncoder();

function base64urlDecode(text) {
    const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);

    return Uint8Array.from(binary, c => c.charCodeAt(0));
}

function decodeJson(text) {
    return JSON.parse(new TextDecoder().decode(base64urlDecode(text)));
}

function failure(reason, status = 401) {
    return { ok: false, status, reason };
}

export async function verify(token, secret, { now = Date.now(), roles, audience = AUDIENCE } = {}) {
    if (!secret) return failure('websocket token secret is not configured', 500);
    if (!token) return failure('token is required');

    const parts = token.split('.');
    if (parts.length !== 3) return failure('token is malformed');

    const [header, payload, signature] = parts;

    let header$, claims;
    try {
        header$ = decodeJson(header);
        claims = decodeJson(payload);
    } catch {
        return failure('token is malformed');
    }

    if (header$?.alg !== 'HS256') return failure('token algorithm is not supported');

    let valid;
    try {
        const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
        valid = await crypto.subtle.verify('HMAC', key, base64urlDecode(signature), encoder.encode(`${header}.${payload}`));
    } catch {
        return failure('token is malformed');
    }

    if (!valid) return failure('token signature is invalid');

    const seconds = Math.floor(now / 1000);

    if (claims.aud !== audience) return failure('token audience is invalid');
    if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW < seconds) return failure('token has expired');
    if (typeof claims.iat === 'number' && claims.iat - CLOCK_SKEW > seconds) return failure('token is not yet valid');
    if (!claims.sub) return failure('token has no subject');

    if (roles?.length && !roles.includes(claims.role)) return failure(`role is not allowed (role=${claims.role})`, 403);

    return { ok: true, claims };
}

export function parseRoles(value) {
    return (value || '').split(',').map(role => role.trim()).filter(Boolean);
}
