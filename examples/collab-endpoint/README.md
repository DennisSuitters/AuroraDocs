# Collaboration server: WebSocket relay and durable snapshots

`server.mjs` is a small, dependency-free Node 22 server for the `collab` plugin. It combines:

- a WebSocket relay on `/?room=<name>` that forwards valid JSON messages between browsers in one
  room, and
- a durable snapshot endpoint on `/snapshot?room=<name>` (also `/api/snapshot`) that stores the
  newest sanitised document with revision conflict checks.

The relay is backwards compatible with the original example. Run it for a local demo:

```bash
AURORA_DEMO_COLLAB=1 node examples/collab-endpoint/server.mjs
# server: ws://127.0.0.1:8097/?room=docs
```

Open `examples/collab.html` (or your own page) with a WebSocket URL in the plugin options:

```js
pluginOptions: {
  collab: {
    room: 'docs',
    client: 'ada',
    name: 'Ada',
    url: 'ws://127.0.0.1:8097/',
    endpoint: 'http://127.0.0.1:8097/snapshot', // optional durable snapshots
    token: 'shared-secret' // optional; sent as a subprotocol, not in the URL
  }
}
```

When the page and the server use different ports, set `ALLOWED_ORIGIN` to the page's exact origin,
for example `ALLOWED_ORIGIN=http://127.0.0.1:8080`.

## Authentication and room access

Demo mode has no authentication. Turn authentication on in either of these ways:

- set `AURORA_COLLAB_REQUIRE_AUTH=1` (with a shared `AURORA_COLLAB_TOKEN`, a users map, or
  both), or
- configure a users map with `AURORA_COLLAB_USERS` (inline JSON) or `AURORA_COLLAB_USERS_FILE`
  (a path to a JSON file). A users map turns authentication on without a separate flag.

When authentication is on, every WebSocket upgrade and snapshot request needs a valid credential:

- a login session cookie (`aurora_collab_session`) from `POST /login`, or
- an `Authorization: Bearer <token>` header for scripted clients, or
- the `aurora-token.<base64url(token)>` WebSocket subprotocol offered by the plugin.

### Users map

```json
{
  "alice": {
    "passwordHash": "scrypt$16384$8$1$<saltHex>$<hashHex>",
    "role": "editor",
    "rooms": ["team-*", "docs"],
    "token": "optional-scripted-token"
  },
  "admin": {
    "passwordHash": "scrypt$16384$8$1$<saltHex>$<hashHex>",
    "role": "admin",
    "rooms": []
  }
}
```

- `passwordHash` is created with scrypt by `auth.mjs`:

  ```bash
  node -e "import('./examples/collab-endpoint/auth.mjs').then(m => console.log(m.hashPassword('my-pass')))"
  ```

  A plain `password` field is accepted for local tests and demos only; do not ship it.
- `role` is `editor` (default), `admin` or `viewer`. `admin` may use every room. Other roles
  may use only the room names in `rooms`: an exact name or a trailing `*` prefix such as
  `team-*`. An empty or missing `rooms` list allows no room.
- `token` is an optional per-user Bearer token.
- A `{ "users": { ... } }` wrapper around the map is also accepted.

The shared `AURORA_COLLAB_TOKEN` is compared in constant time. Its rooms come from
`AURORA_COLLAB_ALLOWED_ROOMS` (comma-separated exact names or `prefix*` patterns). When that
variable is not set, the shared token may use every room, which matches the original relay.

### Login flow

`POST /login` accepts JSON or `application/x-www-form-urlencoded`:

```bash
curl -i -c cookies.txt -X POST http://127.0.0.1:8097/login \
  -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:8097' \
  -d '{"username":"alice","password":"my-pass"}'
# 200: { ok: true, user: { username, role, rooms }, csrf: "..." }
# Set-Cookie: aurora_collab_session=...; Path=/; HttpOnly; SameSite=Lax; Secure (when HTTPS)
```

- `GET /session` returns the current user and CSRF token, or `401`.
- Snapshot writes with a session cookie need the CSRF token in `X-Aurora-CSRF` or the request
  body (`csrf` or `_csrf`). Bearer-token clients do not need a CSRF token. Pass the token to the
  plugin as `pluginOptions.collab.csrf`.
- `POST /logout` needs the session cookie and the CSRF token in `X-Aurora-CSRF` or `_csrf`.
  It removes the session, closes WebSocket connections created by that session and clears the
  cookie.
- Login failures are rate limited per IP and answer `401` without saying which field was wrong.
- Sessions are kept in memory and expire after `AURORA_COLLAB_SESSION_TTL_MIN` minutes (default
  720). A restart ends sessions; snapshots stay on disk.

## Durable snapshots

The `collab` plugin uses the snapshot route when it has an `endpoint` option. The route contract
matches the plugin:

| Request | Meaning |
| --- | --- |
| `GET /snapshot?room=<room>` | Returns `200 { ok, room, rev, html, markup, updated, updatedBy }`, or `404` when the room has no snapshot. |
| `POST /snapshot?room=<room>` | Body: `{ room, rev, baseRev, html, markup, client }`. Returns `200 { ok, room, rev, markup, updated, sanitized }`. |

- `markup` is `html` (default), `plain` or `email`.
- The HTML is sanitised with `server/render.mjs` in the named profile before storage. Scripts,
  handlers, unsafe URLs and styles outside the shared policy are removed. HTML over
  `AURORA_COLLAB_MAX_SNAPSHOT_BYTES` (default 2 MB) answers `413`.
- `baseRev` must equal the stored revision. The first save uses `0`; the stored revision starts
  at `0` and grows by one per accepted write. A stale or missing match answers `409` with
  `{ ok: false, error: 'conflict', room, rev, html, markup }` and leaves the stored document
  untouched. The plugin merges on that reply and retries.
- The room in the body, when present, must match the query room. Writes require an `Origin`
  that matches the allowed origin, and a `Sec-Fetch-Site: cross-site` request is refused.
- Snapshots are written as one JSON file per room with a temporary file and rename, private
  modes (`0600` files, `0700` folder), under `AURORA_COLLAB_DATA` or a private temp folder keyed
  by the project path. The folder must be outside the project web root. Writes and reads for a
  room are queued in the process, so two requests cannot interleave a read and a write.
- Snapshot writes are rate limited per IP (`AURORA_COLLAB_RATE_LIMIT`, default 60 per window).

When authentication is on, snapshot requests need a session or Bearer token and the room must be
allowed for that account. In demo mode with `AURORA_COLLAB_TOKEN` set, snapshot requests need that
Bearer token. In demo mode with no token, the route is open like the relay.

## Environment

| Variable | Meaning |
| --- | --- |
| `HOST` | Bind address. Default `127.0.0.1`. A non-loopback address needs `AURORA_DEMO_ALLOW_REMOTE=1` and is refused otherwise. |
| `AURORA_DEMO_ALLOW_REMOTE=1` | Allow a non-loopback `HOST`. Use it only behind TLS and your own access checks. |
| `PORT` | Listen port. Default `8097`. |
| `AURORA_DEMO_COLLAB=1` | Enable demo mode without authentication. `AURORA_DEMO_ENABLED=1` also works. Without it (and without auth), HTTP and upgrade requests answer `403`. |
| `AURORA_COLLAB_TOKEN` | Optional shared token. Send it in the `aurora-token.<base64url(token)>` WebSocket subprotocol or an `Authorization: Bearer` header. A `?token=` query parameter is ignored. |
| `AURORA_COLLAB_ALLOWED_ROOMS` | Room names or patterns for the shared token, for example `docs,team-*`. Default: every room. |
| `AURORA_COLLAB_REQUIRE_AUTH=1` | Require authentication for WebSocket upgrades and snapshot routes. Needs a users map or a token. |
| `AURORA_COLLAB_USERS` | Inline JSON users map (see above). Turns authentication on. |
| `AURORA_COLLAB_USERS_FILE` | Path to a users JSON file. Turns authentication on. |
| `AURORA_COLLAB_DATA` | Absolute storage folder outside the project root. Default: a private folder in the system temp directory keyed by the project path. |
| `AURORA_COLLAB_MAX_SNAPSHOT_BYTES` | Largest snapshot HTML in bytes after sanitising. Default 2 MB. |
| `AURORA_COLLAB_MAX_LOGIN_BYTES` | Largest login or logout body. Default 16 KB. |
| `AURORA_COLLAB_LOGIN_RATE_LIMIT` | Login attempts per IP per window. Default 10. |
| `AURORA_COLLAB_RATE_LIMIT` | Snapshot writes per IP per window. Default 60. |
| `AURORA_COLLAB_RATE_WINDOW_MS` | Rate-limit window in milliseconds. Default 60000. |
| `AURORA_COOKIE_SECURE=1` | Force the `Secure` cookie flag even when TLS ends at a proxy. It is set automatically on HTTPS requests. |
| `AURORA_COLLAB_SESSION_TTL_MIN` | Session lifetime in minutes. Default 720. |
| `ALLOWED_ORIGIN` | Exact page origin allowed to connect, such as `http://127.0.0.1:8080`. Default: the request `Host` over `http://` or `https://`. |

`GET /health` reports `{ ok, service, clients, auth, users, storage: { ok, writable } }` without
room names, document content or file paths. Other HTTP methods return `426`.

## Contract and limits

- Connect to `ws://host:port/?room=<name>`. The room is 1 to 128 characters, with no control
  characters. The plugin adds `room` when the URL has none.
- Send JSON objects with a known `type` (`hello`, `presence`, `markup`, `patch`, `request`,
  `snapshot`) and a `client` string of 1 to 128 characters. Messages with a `room` field must match
  the query room.
- The relay sends each valid JSON text unchanged to every other socket in the same room. Invalid
  JSON, binary frames and unknown message types are not relayed.
- The browser sends the token in the `Sec-WebSocket-Protocol` list:
  `aurora-collab`, `aurora-token.<base64url(token)>`. The server compares it in constant time and
  never logs it. Legacy servers can still use the query parameter with `tokenInQuery: true` in the
  plugin options, but new deployments should not.
- Limits: 256 KB per message, 50 clients per room and 200 clients per process. Oversized messages
  close the connection with code `1009`. A slow reader that backs up by more than 2 MB is closed.
- Origin is required on the WebSocket upgrade. A missing or mismatching origin answers `403`; a
  missing or invalid credential answers `401`; a room outside the account's allow list answers
  `403`; a missing room answers `400`.
- Logout closes sockets created by that session with code `1008`.
- This is a blind relay: the browser still validates peer messages and sanitises remote HTML before
  applying it. Do not assume a trusted editor just because the relay checked the credential.

## Deployment checklist

- Terminate TLS in front of the server and expose it as `wss://` and `https://`.
- Configure users with `passwordHash` (scrypt), or use a real identity provider in front of the
  routes. A plain `password` is for local tests only.
- Put `AURORA_COLLAB_DATA` on a private, backed-up disk outside the web root. Set restrictive
  permissions on that folder.
- Narrow rooms per account with `rooms` patterns, and narrow the shared token with
  `AURORA_COLLAB_ALLOWED_ROOMS`.
- Keep `AURORA_DEMO_COLLAB` unset in production and set `AURORA_COLLAB_REQUIRE_AUTH=1`.
- Limit request bodies and rate limits at your reverse proxy as well as in this server.
- Run one server process per data folder; the per-room queue is in-process and file writes are
  atomic, not a multi-process lock.
- Delete old snapshots according to your retention policy. Snapshots hold the current document,
  not a revision history; use the revisions plugin or a CMS backend for history.

`node test/collab-server.mjs` starts the server against a temporary data folder and checks login,
cookie flags, token auth, room isolation, WebSocket relay, snapshot sanitising, conflicts,
persistence across restart, logout, rate limits and demo mode. `node test/collab-protocol.mjs`
checks the original relay contract and protocol hardening.
