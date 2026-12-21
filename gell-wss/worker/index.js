import { DEFAULT_SERVICE, originAllowed, parseBroadcast } from './protocol.js';
import { BROADCAST_AUDIENCE, STATS_AUDIENCE, parseRoles, verify } from './token.js';
import { Hub, IDENTITY_HEADER, json } from './hub.js';

export { Hub };

const DEFAULT_HUB = 'default';

function hubNameOf(env) {
    return env.HUB_NAME || DEFAULT_HUB;
}

function hubOf(env) {
    return env.HUB.get(env.HUB.idFromName(hubNameOf(env)));
}

function bearer(request) {
    const header = request.headers.get('Authorization') || '';

    return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
}

async function handleBroadcast(request, env) {
    if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);

    const result = await verify(bearer(request), env.WSS_TOKEN_SECRET, { audience: BROADCAST_AUDIENCE });

    if (!result.ok) {
        console.warn(`broadcast token refused (status=${result.status}; reason="${result.reason}")`);

        return json({ error: result.reason }, result.status);
    }

    const { body, error } = parseBroadcast(await request.text());

    if (error) return json({ error }, 400);

    const { sub, email, name } = result.claims;

    const hub = hubOf(env);

    return hub.fetch(new Request('https://hub/broadcast', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body, sender: { sub, email, name } }),
    }));
}

async function handleStats(request, env) {
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405);

    const result = await verify(bearer(request), env.WSS_TOKEN_SECRET, { audience: STATS_AUDIENCE });

    if (!result.ok) {
        console.warn(`stats token refused (status=${result.status}; reason="${result.reason}")`);

        return json({ error: result.reason }, result.status);
    }

    const response = await hubOf(env).fetch(new Request('https://hub/stats', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: hubNameOf(env) }),
    }));

    const hubStats = await response.json();

    const version = env.CF_VERSION_METADATA;

    return json({
        ...hubStats,
        worker: {
            colo: request.cf?.colo ?? null,
            version: version ? { id: version.id ?? null, tag: version.tag || null, timestamp: version.timestamp || null } : null,
        },
    });
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.pathname === '/' || url.pathname === '/health') {
            return json({ service: env.SERVICE || DEFAULT_SERVICE, status: 'OK', serverTime: Date.now() });
        }

        if (url.pathname === '/broadcast') return handleBroadcast(request, env);
        if (url.pathname === '/stats') return handleStats(request, env);

        if (url.pathname !== '/connect') return json({ error: 'not found' }, 404);

        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
            return json({ error: 'expected a websocket upgrade' }, 426);
        }

        const origin = request.headers.get('Origin');

        if (!originAllowed(origin, env.ALLOWED_ORIGINS)) {
            console.warn(`websocket origin refused (origin="${origin}")`);

            return json({ error: 'origin not allowed' }, 403);
        }

        const result = await verify(url.searchParams.get('token'), env.WSS_TOKEN_SECRET, { roles: parseRoles(env.ALLOWED_ROLES) });

        if (!result.ok) {
            console.warn(`websocket token refused (status=${result.status}; reason="${result.reason}")`);

            return json({ error: result.reason }, result.status);
        }

        const { sub, email, name, tenantId, role, exp } = result.claims;

        const headers = new Headers(request.headers);
        headers.set(IDENTITY_HEADER, JSON.stringify({ sub, email, name, tenantId, role, exp }));

        const hub = hubOf(env);

        return hub.fetch(new Request(request, { headers }));
    },
};
