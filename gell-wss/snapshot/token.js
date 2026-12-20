import * as signEvent from '../event/sign.js';

export const __metadata = {
    name: 'wss.token',
    description: 'issues a short-lived token that authenticates a websocket connection to the websocket server as the caller',
    triggers: {
        effect: {
            params: {
                userId: 'string',
                email: { type: 'string', optional: true },
                tenantId: 'string',
                role: 'string'
            }
        },
        api: {
            params: {}
        }
    }
}

function defined(o) {
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && v !== null));
}

async function issue(claims, deps) {
    const { logger } = deps.resolve('logger');

    logger.info(`issuing websocket token (sub=${claims.sub}; tenantId=${claims.tenantId}; role=${claims.role})`);

    const { token, expiresAt } = await signEvent.effect({
        params: { claims },
        deps
    });

    return { token, expiresAt };
}

export async function effect({ params={}, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing effect (name="wss.token")');

    const { userId, email, tenantId, role } = params;

    return issue(defined({ sub: userId, email, tenantId, role }), deps);
}

export async function api({ caller, deps }) {
    const { logger } = deps.resolve('logger');

    logger.info('executing api (name="wss.token")');

    const user$ = caller.snapshotAttribute('user') || {};

    return issue(defined({
        sub: user$.id,
        email: user$.email,
        name: user$.displayName,
        tenantId: caller.snapshotAttribute('tenantId'),
        role: caller.snapshotAttribute('role'),
    }), deps);
}
