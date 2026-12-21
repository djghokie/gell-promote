import assert from 'node:assert';

import { HEARTBEAT, HEARTBEAT_ACK, MAX_BROADCAST_BYTES, broadcast, connectionStats, originAllowed, parse, parseBroadcast, respond, stats, welcome } from '../../gell-wss/worker/protocol.js';

const CONNECTION = { id: 'c-1', connectedAt: 1000, colo: 'SJC', pings: 0, connections: 2 };

describe('gell-wss worker protocol', function() {
    describe('parse', function() {
        it('accepts a JSON object with a type', function() {
            assert.deepStrictEqual(parse('{"type":"ping"}'), { message: { type: 'ping' } });
        });

        it('rejects invalid JSON', function() {
            assert.strictEqual(parse('nope').error, 'message is not valid JSON');
        });

        it('rejects a message without a type', function() {
            assert.strictEqual(parse('{}').error, 'type is required');
        });

        it('rejects arrays', function() {
            assert.strictEqual(parse('[]').error, 'message must be a JSON object');
        });

        it('rejects binary messages', function() {
            assert.strictEqual(parse(new ArrayBuffer(2)).error, 'binary messages are not supported');
        });
    });

    describe('welcome', function() {
        it('describes the connection', function() {
            assert.deepStrictEqual(welcome(CONNECTION, 2000), {
                type: 'welcome',
                service: 'gell-wss',
                connectionId: 'c-1',
                connectedAt: 1000,
                colo: 'SJC',
                user: null,
                serverTime: 2000,
            });
        });

        it('names the connection\'s service', function() {
            assert.strictEqual(welcome({ ...CONNECTION, service: 'bhi-wss' }, 2000).service, 'bhi-wss');
        });

        it('describes the authenticated user', function() {
            const identity = { sub: 'u-1', email: 'admin@bluehour.test', tenantId: 'INCUBATOR:BLUEHOUR', role: 'administrator' };

            assert.deepStrictEqual(welcome({ ...CONNECTION, identity }, 2000).user, {
                id: 'u-1',
                email: 'admin@bluehour.test',
                name: null,
                tenantId: 'INCUBATOR:BLUEHOUR',
                role: 'administrator',
            });
        });
    });

    describe('respond', function() {
        it('answers a ping with a pong', function() {
            const raw = JSON.stringify({ type: 'ping', id: 'p-1', sentAt: 1500, payload: 'hello' });

            const { reply, connection } = respond(raw, CONNECTION, 2000);

            assert.deepStrictEqual(reply, {
                type: 'pong',
                id: 'p-1',
                message: 'pong',
                echo: 'hello',
                sentAt: 1500,
                receivedAt: 2000,
                respondedAt: 2000,
                connectionId: 'c-1',
                pings: 1,
                colo: 'SJC',
                connections: 2,
                service: 'gell-wss',
            });
            assert.strictEqual(connection.pings, 1);
        });

        it('counts pings per connection', function() {
            const raw = JSON.stringify({ type: 'ping' });

            const first = respond(raw, CONNECTION, 2000);
            const second = respond(raw, first.connection, 3000);

            assert.strictEqual(second.reply.pings, 2);
            assert.strictEqual(second.reply.id, null);
        });

        it('answers a heartbeat with an ack, like the hub\'s auto-response', function() {
            const { reply, connection } = respond(HEARTBEAT, CONNECTION, 2000);

            assert.deepStrictEqual(reply, JSON.parse(HEARTBEAT_ACK));
            assert.strictEqual(connection, CONNECTION);
        });

        it('answers an unknown type with an error', function() {
            const { reply, connection } = respond('{"type":"shout","id":"x"}', CONNECTION, 2000);

            assert.deepStrictEqual(reply, { type: 'error', id: 'x', error: 'unknown message type (type="shout")', serverTime: 2000 });
            assert.strictEqual(connection, CONNECTION);
        });

        it('answers invalid JSON with an error', function() {
            const { reply } = respond('{', CONNECTION, 2000);

            assert.strictEqual(reply.type, 'error');
            assert.strictEqual(reply.error, 'message is not valid JSON');
        });
    });

    describe('parseBroadcast', function() {
        it('accepts a message', function() {
            assert.deepStrictEqual(parseBroadcast('{"message":"hello","data":{"a":1}}'), { body: { message: 'hello', data: { a: 1 } } });
        });

        it('requires a body', function() {
            assert.strictEqual(parseBroadcast('').error, 'body is required');
        });

        it('requires a message', function() {
            assert.strictEqual(parseBroadcast('{"message":"  "}').error, 'message is required');
            assert.strictEqual(parseBroadcast('{}').error, 'message is required');
        });

        it('rejects invalid JSON and non-objects', function() {
            assert.strictEqual(parseBroadcast('{').error, 'body is not valid JSON');
            assert.strictEqual(parseBroadcast('[]').error, 'body must be a JSON object');
        });

        it('rejects a body that is too large', function() {
            const raw = JSON.stringify({ message: 'x'.repeat(MAX_BROADCAST_BYTES) });

            assert.match(parseBroadcast(raw).error, /too large/);
        });
    });

    describe('broadcast', function() {
        it('builds the broadcast message', function() {
            const message = broadcast({ message: 'hello', sentAt: 1500 }, { sub: 'job:wss.broadcast', name: 'bhi-job' }, 'b-1', 2000);

            assert.deepStrictEqual(message, {
                type: 'broadcast',
                id: 'b-1',
                message: 'hello',
                data: null,
                from: { id: 'job:wss.broadcast', email: null, name: 'bhi-job' },
                sentAt: 1500,
                serverTime: 2000,
                service: 'gell-wss',
            });
        });
    });

    describe('service', function() {
        it('names the service in pongs and broadcasts', function() {
            const { reply } = respond('{"type":"ping"}', { ...CONNECTION, service: 'bhi-wss' }, 2000);

            assert.strictEqual(reply.service, 'bhi-wss');
            assert.strictEqual(broadcast({ message: 'hi' }, { sub: 's' }, 'b-1', 2000, 'bhi-wss').service, 'bhi-wss');
        });
    });

    describe('connectionStats', function() {
        it('describes a connection and its user', function() {
            const connection = {
                id: 'c-1', connectedAt: 1000, colo: 'IAD', pings: 3, lastMessageAt: 1500,
                identity: { sub: 'u-1', email: 'a@b.test', name: 'A', tenantId: 'T', role: 'administrator', exp: 2 },
            };

            assert.deepStrictEqual(connectionStats(connection, 1700), {
                id: 'c-1', connectedAt: 1000, colo: 'IAD', pings: 3, lastMessageAt: 1500, lastHeartbeatAt: 1700, expiresAt: 2000,
                user: { id: 'u-1', email: 'a@b.test', name: 'A', tenantId: 'T', role: 'administrator' },
            });
        });

        it('fills in what an anonymous, idle connection lacks', function() {
            assert.deepStrictEqual(connectionStats({ id: 'c-2', connectedAt: 1000 }), {
                id: 'c-2', connectedAt: 1000, colo: null, pings: 0, lastMessageAt: null, lastHeartbeatAt: null, expiresAt: null, user: null,
            });
        });
    });

    describe('stats', function() {
        it('counts connections and distinct users, oldest connection first', function() {
            const sockets = [
                { id: 'c-2', connectedAt: 2000, user: { id: 'u-1' } },
                { id: 'c-1', connectedAt: 1000, user: { id: 'u-1' } },
                { id: 'c-3', connectedAt: 3000, user: { id: 'u-2' } },
            ];

            const result = stats({ service: 'bhi-wss', hub: { name: 'default' }, config: {}, connections: sockets, now: 9 });

            assert.strictEqual(result.service, 'bhi-wss');
            assert.strictEqual(result.connections, 3);
            assert.strictEqual(result.users, 2);
            assert.deepStrictEqual(result.sockets.map(socket => socket.id), ['c-1', 'c-2', 'c-3']);
            assert.strictEqual(result.serverTime, 9);
        });

        it('defaults the service name', function() {
            assert.strictEqual(stats({ connections: [], now: 1 }).service, 'gell-wss');
        });
    });

    describe('originAllowed', function() {
        it('allows any origin when nothing is configured', function() {
            assert.strictEqual(originAllowed('https://evil.example', undefined), true);
        });

        it('allows a listed origin', function() {
            assert.strictEqual(originAllowed('http://localhost:12301', 'http://localhost:12301, https://admin.example'), true);
        });

        it('refuses an unlisted or missing origin', function() {
            assert.strictEqual(originAllowed('https://evil.example', 'http://localhost:12301'), false);
            assert.strictEqual(originAllowed(null, 'http://localhost:12301'), false);
        });

        it('allows any origin with *', function() {
            assert.strictEqual(originAllowed('https://evil.example', '*'), true);
        });
    });
});
