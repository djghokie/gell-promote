export const DEFAULT_SERVICE = 'gell-wss';

export const HEARTBEAT = '{"type":"heartbeat"}';
export const HEARTBEAT_ACK = '{"type":"heartbeat-ack"}';

export function parse(raw) {
    if (typeof raw !== 'string') return { error: 'binary messages are not supported' };

    try {
        const message = JSON.parse(raw);

        if (!message || typeof message !== 'object' || Array.isArray(message)) return { error: 'message must be a JSON object' };
        if (typeof message.type !== 'string' || !message.type) return { error: 'type is required' };

        return { message };
    } catch {
        return { error: 'message is not valid JSON' };
    }
}

export function welcome(connection, now) {
    return {
        type: 'welcome',
        service: connection.service ?? DEFAULT_SERVICE,
        connectionId: connection.id,
        connectedAt: connection.connectedAt,
        colo: connection.colo,
        user: identityOf(connection),
        serverTime: now,
    };
}

export function identityOf(connection) {
    const identity = connection.identity;

    if (!identity) return null;

    return {
        id: identity.sub,
        email: identity.email ?? null,
        name: identity.name ?? null,
        tenantId: identity.tenantId ?? null,
        role: identity.role ?? null,
    };
}

export function pong(message, connection, receivedAt, now) {
    return {
        type: 'pong',
        id: message.id ?? null,
        message: 'pong',
        echo: message.payload ?? null,
        sentAt: message.sentAt ?? null,
        receivedAt,
        respondedAt: now,
        connectionId: connection.id,
        pings: connection.pings,
        colo: connection.colo,
        connections: connection.connections,
        service: connection.service ?? DEFAULT_SERVICE,
    };
}

export const MAX_BROADCAST_BYTES = 16 * 1024;

export function parseBroadcast(raw) {
    if (typeof raw !== 'string' || !raw) return { error: 'body is required' };
    if (raw.length > MAX_BROADCAST_BYTES) return { error: `body is too large (max=${MAX_BROADCAST_BYTES})` };

    let body;
    try {
        body = JSON.parse(raw);
    } catch {
        return { error: 'body is not valid JSON' };
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'body must be a JSON object' };
    if (typeof body.message !== 'string' || !body.message.trim()) return { error: 'message is required' };

    return { body };
}

export function broadcast(body, sender, id, now, service = DEFAULT_SERVICE) {
    return {
        type: 'broadcast',
        id,
        message: body.message,
        data: body.data ?? null,
        from: {
            id: sender.sub,
            email: sender.email ?? null,
            name: sender.name ?? null,
        },
        sentAt: typeof body.sentAt === 'number' ? body.sentAt : null,
        serverTime: now,
        service,
    };
}

export function connectionStats(connection, lastHeartbeatAt) {
    return {
        id: connection.id,
        connectedAt: connection.connectedAt,
        colo: connection.colo ?? null,
        pings: connection.pings || 0,
        lastMessageAt: connection.lastMessageAt ?? null,
        lastHeartbeatAt: lastHeartbeatAt ?? null,
        expiresAt: connection.identity?.exp ? connection.identity.exp * 1000 : null,
        user: identityOf(connection),
    };
}

export function stats({ service = DEFAULT_SERVICE, hub, connections, config, now }) {
    const sorted = [...connections].sort((a, b) => (a.connectedAt || 0) - (b.connectedAt || 0));

    return {
        service,
        hub,
        config,
        connections: sorted.length,
        users: new Set(sorted.map(connection => connection.user?.id).filter(Boolean)).size,
        sockets: sorted,
        serverTime: now,
    };
}

export function error(text, message, now) {
    return {
        type: 'error',
        id: message?.id ?? null,
        error: text,
        serverTime: now,
    };
}

export function respond(raw, connection, now) {
    const { message, error: parseError } = parse(raw);

    if (parseError) return { reply: error(parseError, null, now), connection };

    switch (message.type) {
        case 'heartbeat':
            return { reply: JSON.parse(HEARTBEAT_ACK), connection };
        case 'ping': {
            const next = { ...connection, pings: (connection.pings || 0) + 1 };

            return { reply: pong(message, next, now, now), connection: next };
        }
        default:
            return { reply: error(`unknown message type (type="${message.type}")`, message, now), connection };
    }
}

export function originAllowed(origin, allowed) {
    if (!allowed) return true;

    const origins = allowed.split(',').map(value => value.trim()).filter(Boolean);

    if (origins.includes('*')) return true;

    return !!origin && origins.includes(origin);
}
