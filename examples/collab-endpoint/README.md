# Collaboration relay: WebSocket example

`server.mjs` is a small, dependency-free Node 22 WebSocket relay for the `collab` plugin. It
forwards JSON messages between browsers in the same room and stores nothing. Use it for a local
demo, then add room authorisation, TLS (`wss://`) and a durable snapshot store for a deployment.

## Run it

From the project root:

```bash
AURORA_DEMO_COLLAB=1 node examples/collab-endpoint/server.mjs
# relay: ws://127.0.0.1:8097/?room=docs
```

Open `examples/collab.html` (or your own page) with a WebSocket URL in the plugin options:

```js
pluginOptions: {
  collab: {
    room: 'docs',
    client: 'ada',
    name: 'Ada',
    url: 'ws://127.0.0.1:8097/',
    token: 'shared-secret' // optional; sent as a subprotocol, not in the URL
  }
}
```

When the page and the relay use different ports, set `ALLOWED_ORIGIN` to the page's exact origin,
for example `ALLOWED_ORIGIN=http://127.0.0.1:8080`.

## Environment

| Variable | Meaning |
|---|---|
| `HOST` | Bind address. Default `127.0.0.1`. A non-loopback address needs `AURORA_DEMO_ALLOW_REMOTE=1` and is refused otherwise. |
| `AURORA_DEMO_ALLOW_REMOTE=1` | Allow a non-loopback `HOST`. Use it only behind your own access checks. |
| `PORT` | Listen port. Default `8097`. |
| `AURORA_DEMO_COLLAB=1` | Enable the relay. `AURORA_DEMO_ENABLED=1` also works. Without it, HTTP and upgrade requests answer `403`. |
| `AURORA_COLLAB_TOKEN` | Optional shared token. Required token must arrive in the `aurora-token.<base64url(token)>` WebSocket subprotocol. A `?token=` query parameter is ignored. |
| `ALLOWED_ORIGIN` | Exact page origin allowed to connect, such as `http://127.0.0.1:8080`. Default: the request `Host` over `http://` or `https://`. |

The demo gate stops accidental publishing. It is not authentication. Check room ownership, use
`wss://` and add rate limits before you expose a relay to the internet.

## Contract and limits

- Connect to `ws://host:port/?room=<name>`. The room is 1 to 128 characters, with no control
  characters. The plugin adds `room` when the URL has none.
- Send JSON objects with a known `type` (`hello`, `presence`, `markup`, `patch`, `request`,
  `snapshot`) and a `client` string of 1 to 128 characters. Messages with a `room` field must match
  the query room.
- The relay sends each valid JSON text unchanged to every other socket in the same room. Invalid
  JSON, binary frames and unknown message types are not relayed.
- The browser sends the token in the `Sec-WebSocket-Protocol` list:
  `aurora-collab`, `aurora-token.<base64url(token)>`. The relay compares it in constant time and
  never logs it. Legacy servers can still use the query parameter with `tokenInQuery: true` in the
  plugin options, but new deployments should not.
- Limits: 256 KB per message, 50 clients per room and 200 clients per process. Oversized messages
  close the connection with code `1009`. A slow reader that backs up by more than 2 MB is closed.
- Origin is required on the WebSocket upgrade. A missing or mismatching origin answers `403`; a bad
  or missing token answers `401`; a missing room answers `400`.
- `GET /health` returns `{ ok: true, service: 'aurora-collab', clients }` while enabled.
- This is a blind relay: the browser still validates peer messages and sanitises remote HTML before
  applying it. Do not assume a trusted editor just because the relay checked the token.
