import * as signEvent from '../event/sign.js';

const SYSTEM = { sub: 'system', name: 'system' };
const STATS_TTL = 30;

export const __metadata = {
    name: 'wss.stats',
    description: 'describes the websocket server: its version, configuration and every open connection',
    triggers: {
        effect: {
            params: {}
        },
        api: {
            params: {}
        }
    }
}

function statsUrl(url) {
    const target = new URL(url);

    target.protocol = target.protocol.replace(/^ws/, 'http');
    target.pathname = '/stats';
    target.search = '';

    return target.toString();
}

async function stats(claims, deps) {
    const { logger } = deps.resolve('logger');
    const wss = deps.resolveSingle({ name: 'wss', optional: true });
    const fetch_ = deps.resolveSingle({ name: 'fetch', optional: true }) || globalThis.fetch;

    if (!wss?.url) throw Object.assign(new Error('websocket server url is not configured (wss.url)'), { status: 500 });

    const { token } = await signEvent.effect({
        params: { claims, audience: signEvent.STATS_AUDIENCE, ttl: STATS_TTL },
        deps
    });
    const target = statsUrl(wss.url);

    let response;
    try {
        response = await fetch_(target, { headers: { 'Authorization': `Bearer ${token}` } });
    } catch (err) {
        logger.warn(`websocket server unreachable (url=${target}; error="${err?.cause?.code || err?.message}")`);

        return { status: 'UNREACHABLE', url: wss.url, error: err?.cause?.code || err?.message, checkedAt: Date.now() };
    }

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw Object.assign(new Error(`websocket server stats failed (status=${response.status}; error=${result.error || response.statusText})`), { status: 502 });
    }

    return { status: 'OK', url: wss.url, ...result, checkedAt: Date.now() };
}

export async function effect({ deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="wss.stats")');

    return stats(SYSTEM, deps);
}

export async function api({ caller, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="wss.stats")');

    const user$ = caller?.snapshotAttribute('user');

    return stats(user$?.id ? { sub: user$.id, email: user$.email, name: user$.displayName } : SYSTEM, deps);
}
