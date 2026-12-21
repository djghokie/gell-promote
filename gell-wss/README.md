# gell-wss

A websocket server on Cloudflare (a Worker with a Durable Object hub, `worker/`) and the gell handlers that talk to it
(`event/`, `snapshot/`). They share a secret: the server verifies HS256 tokens signed by `wss.sign`, a connect token
(audience `gell-wss`) before it accepts a websocket, a broadcast token (audience `gell-wss/broadcast`) on
`POST /broadcast` and a stats token (audience `gell-wss/stats`) on `GET /stats`.

Everything here is an ES module (`package.json` sets `"type": "module"` for this directory; the rest of gell-promote is
CommonJS). Node 22.12+ lets CommonJS code `require()` the handlers (the namespace object has `__metadata`, `effect`,
...). Next.js apps must bundle the package (it can't `require()` an external ES module): add `gell-promote/gell-wss` to
the server externals that are bundled. `audiences.js` holds the audience names both sides use.

## gell handlers

- `event/sign` - effect only (never exposed): signs `claims` as an HS256 JWT with the `wss` dependency's secret;
  `audience` (`gell-wss`, the default, `gell-wss/broadcast` or `gell-wss/stats`), `ttl` (seconds; else `wss.ttl`, else 60). Sets
  `aud`, `iat`, `exp` and `jti` itself (claims can't override them). Answers `{ token, issuedAt, expiresAt }`.
  Exports `AUDIENCE` and `BROADCAST_AUDIENCE`
- `snapshot/token` - api: a connect token for the caller's session (`sub` = user id, `email`, `name`, `tenantId`,
  `role`); effect: the same for `userId`, `email`, `tenantId`, `role` params
- `event/broadcast` - POSTs `{ message, data, sentAt }` to `<wss.url>/broadcast` with a 30s broadcast token
  (`ws`/`wss` urls become `http`/`https`); action: sends as the caller's user; effect: sends as `sender` (claims,
  e.g. `{ sub: 'job:name' }`) or `system`. Answers the server's reply (e.g. `{ id, connections, delivered, failed }`);
  500 without `wss.url` or `wss.secret`, 502 when the server refuses
- `snapshot/stats` - api and effect: GETs `<wss.url>/stats` with a 30s stats token (as the caller, or `system` from the
  effect) and answers the server's stats plus `{ status: 'OK', url, checkedAt }`; `{ status: 'UNREACHABLE', url, error }`
  when the server can't be reached, 502 when it refuses, 500 without `wss.url` or `wss.secret`

The application defines the `wss` dependency, `{ url, secret, ttl }`. `event/broadcast` resolves an optional `fetch`
dependency before `globalThis.fetch` (tests).

`snapshot/token`, `snapshot/stats` and `event/broadcast` don't define roles: applications register them with
`gell-dispatch/util/restrict`, e.g. `restrict(require('gell-promote/gell-wss/snapshot/token'), ['administrator'])`.
`event/sign` exports no `action` or `api`, so discovery never registers it.

## worker

`worker/index.js` exports the Worker (`default`, a `fetch` handler) and the `Hub` Durable Object class. An application
deploys it with a one-line entry point and its own wrangler config:

```javascript
export { Hub, default } from 'gell-promote/gell-wss/worker/index.js';
```

- `GET /`, `/health`: `{ service, status: 'OK', serverTime }`
- `GET /connect?token=<connect token>` (websocket upgrade): 426 without `Upgrade: websocket`, 403 for an `Origin` not in
  `ALLOWED_ORIGINS`, 401/403/500 for a bad token (see `worker/token.js`), else the hub accepts it and sends a
  `welcome` with the verified user (`id`, `email`, `name`, `tenantId`, `role`)
- `POST /broadcast` (`Authorization: Bearer <broadcast token>`, `{ message, data?, sentAt? }`, at most 16 KiB): the hub
  sends `{ type: 'broadcast', ... }` to every socket and answers `{ id, connections, delivered, failed, serverTime }`
- `GET /stats` (`Authorization: Bearer <stats token>`): `{ service, hub: { name, id, wokeAt }, config: { allowedOrigins,
  allowedRoles }, connections, users, sockets, serverTime, worker: { colo, version } }`; each socket is `{ id,
  connectedAt, colo, pings, lastMessageAt, lastHeartbeatAt, expiresAt, user }` (oldest first; `lastHeartbeatAt` comes
  from the hub's auto-response, `expiresAt` is the connect token's expiry, which does not close the socket).
  `worker.version` is the `CF_VERSION_METADATA` binding (`{ id, tag, timestamp }`) when the application binds it
- messages: `ping` gets a `pong` (echo, timestamps, ping count, open connections); `{"type":"heartbeat"}` gets
  `{"type":"heartbeat-ack"}` from the hub's auto-response, without waking it; anything else gets an `error`
- `worker/hub.js`: the hub uses the WebSocket Hibernation API; per-connection state lives in the socket attachment
- `worker/protocol.js`: message parsing and building, runtime independent; `worker/token.js`: `verify` (Web Crypto)

Configuration (wrangler `vars` and secrets):

| name | |
|------|-|
| `HUB` | Durable Object binding to the `Hub` class (required; migrate it as a `new_sqlite_classes` class) |
| `WSS_TOKEN_SECRET` | secret shared with the gell backend's `wss.secret` (required; the server refuses every token without it) |
| `ALLOWED_ORIGINS` | comma separated origins allowed to connect; unset allows any; `*` allows any |
| `ALLOWED_ROLES` | comma separated roles a connect token must carry; unset allows any |
| `SERVICE` | name reported in `welcome`, `pong`, `broadcast` and `/health` (default `gell-wss`) |
| `HUB_NAME` | name of the hub instance (default `default`) |
| `CF_VERSION_METADATA` | optional `version_metadata` binding: `/stats` reports the deployed version |

## tests

`test/gell-wss` (ES modules too): `yarn workspace gell-promote test test/gell-wss`. The worker tests sign with
`wss.sign`, so the two sides can't drift.
