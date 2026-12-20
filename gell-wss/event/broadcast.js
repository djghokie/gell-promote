import * as signEvent from './sign.js';

const SYSTEM = { sub: 'system', name: 'system' };
const BROADCAST_TTL = 30;

export const __metadata = {
    name: 'wss.broadcast',
    description: 'broadcasts a message to every websocket connected to the websocket server',
    triggers: {
        action: {
            params: {
                message: { type: 'string', validate: { maxLength: 2000 } },
                data: { type: 'object', optional: true }
            }
        },
        effect: {
            params: {
                message: { type: 'string', validate: { maxLength: 2000 } },
                data: { type: 'object', optional: true },
                sender: { type: 'object', optional: true }
            }
        }
    }
}

function senderOf(caller) {
    const user$ = caller?.snapshotAttribute('user');

    if (!user$?.id) return SYSTEM;

    return { sub: user$.id, email: user$.email, name: user$.displayName };
}

function broadcastUrl(url) {
    const target = new URL(url);

    target.protocol = target.protocol.replace(/^ws/, 'http');
    target.pathname = '/broadcast';
    target.search = '';

    return target.toString();
}

async function broadcast({ message, data, sender }, deps) {
    const { logger } = deps.resolve('logger');
    const wss = deps.resolveSingle({ name: 'wss', optional: true });
    const fetch_ = deps.resolveSingle({ name: 'fetch', optional: true }) || globalThis.fetch;

    if (!wss?.url) throw Object.assign(new Error('websocket server url is not configured (wss.url)'), { status: 500 });

    const { token } = await signEvent.effect({
        params: { claims: sender, audience: signEvent.BROADCAST_AUDIENCE, ttl: BROADCAST_TTL },
        deps
    });
    const target = broadcastUrl(wss.url);

    logger.info(`broadcasting websocket message (url=${target}; sub=${sender.sub})`);

    const response = await fetch_(target, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message, data, sentAt: Date.now() }),
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw Object.assign(new Error(`websocket broadcast failed (status=${response.status}; error=${result.error || response.statusText})`), { status: 502 });
    }

    logger.info(`websocket message broadcast (id=${result.id}; delivered=${result.delivered}; failed=${result.failed})`);

    return result;
}

export async function action({ caller, params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing action (name="wss.broadcast")');

    const { message, data } = params;

    return broadcast({ message, data, sender: senderOf(caller) }, deps);
}

export async function effect({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="wss.broadcast")');

    const { message, data, sender=SYSTEM } = params;

    return broadcast({ message, data, sender }, deps);
}
