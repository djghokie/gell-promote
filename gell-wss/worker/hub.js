import { DurableObject } from 'cloudflare:workers';

import { DEFAULT_SERVICE, HEARTBEAT, HEARTBEAT_ACK, broadcast, connectionStats, respond, stats, welcome } from './protocol.js';

export const IDENTITY_HEADER = 'X-Gell-WSS-Identity';

export function json(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

export class Hub extends DurableObject {
    constructor(ctx, env) {
        super(ctx, env);

        this.service = env.SERVICE || DEFAULT_SERVICE;
        this.wokeAt = Date.now();

        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(HEARTBEAT, HEARTBEAT_ACK));
    }

    async fetch(request) {
        const { pathname } = new URL(request.url);

        if (pathname === '/broadcast') return this.broadcast(request);
        if (pathname === '/stats') return this.stats(request);

        return this.accept(request);
    }

    async broadcast(request) {
        const { body, sender } = await request.json();

        const message = broadcast(body, sender, crypto.randomUUID(), Date.now(), this.service);
        const payload = JSON.stringify(message);

        const sockets = this.ctx.getWebSockets();

        let delivered = 0;
        let failed = 0;

        sockets.forEach(ws => {
            try {
                ws.send(payload);
                delivered += 1;
            } catch (err) {
                failed += 1;
                console.warn(`broadcast send failed (connectionId=${ws.deserializeAttachment()?.id}; error="${err?.message ?? err}")`);
            }
        });

        console.log(`broadcast sent (id=${message.id}; sub=${sender.sub}; delivered=${delivered}; failed=${failed})`);

        return json({ id: message.id, connections: sockets.length, delivered, failed, serverTime: message.serverTime });
    }

    async stats(request) {
        const { name } = await request.json();

        const connections = this.ctx.getWebSockets().map(ws => {
            const heartbeat = this.ctx.getWebSocketAutoResponseTimestamp(ws);

            return connectionStats(ws.deserializeAttachment() || {}, heartbeat ? heartbeat.getTime() : null);
        });

        return json(stats({
            service: this.service,
            hub: { name, id: this.ctx.id.toString(), wokeAt: this.wokeAt },
            config: {
                allowedOrigins: this.env.ALLOWED_ORIGINS || null,
                allowedRoles: this.env.ALLOWED_ROLES || null,
            },
            connections,
            now: Date.now(),
        }));
    }

    async accept(request) {
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);

        const connection = {
            id: crypto.randomUUID(),
            connectedAt: Date.now(),
            colo: request.cf?.colo ?? null,
            pings: 0,
            service: this.service,
            identity: JSON.parse(request.headers.get(IDENTITY_HEADER) || 'null'),
        };

        this.ctx.acceptWebSocket(server);
        server.serializeAttachment(connection);
        server.send(JSON.stringify(welcome(connection, Date.now())));

        console.log(`websocket connected (connectionId=${connection.id}; sub=${connection.identity?.sub}; tenantId=${connection.identity?.tenantId}; colo=${connection.colo})`);

        return new Response(null, { status: 101, webSocket: client });
    }

    async webSocketMessage(ws, raw) {
        const receivedAt = Date.now();
        const current = ws.deserializeAttachment();

        const { reply, connection } = respond(raw, { ...current, connections: this.ctx.getWebSockets().length }, receivedAt);

        const { connections, ...attachment } = connection;
        ws.serializeAttachment({ ...attachment, lastMessageAt: receivedAt });
        ws.send(JSON.stringify(reply));
    }

    async webSocketClose(ws, code, reason) {
        const { id } = ws.deserializeAttachment() || {};

        console.log(`websocket closed (connectionId=${id}; code=${code}; reason="${reason}")`);

        try {
            ws.close(code === 1005 ? 1000 : code, reason);
        } catch {}
    }

    async webSocketError(ws, err) {
        const { id } = ws.deserializeAttachment() || {};

        console.error(`websocket error (connectionId=${id}; error="${err?.message ?? err}")`);
    }
}
