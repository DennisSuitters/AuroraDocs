# Production-shaped backend example

This folder shows a complete save, revision, form and upload backend shape in Node and PHP.
It is still an example: the accounts are fixtures and the store is files on disk. Replace both
with your identity provider and database, and keep the request checks and server-side sanitiser.

The Node server (`server.mjs`) uses only Node built-ins and `server/render.mjs`. The PHP server
(`router.php`) uses only PHP built-ins and `sanitizer/sanitize.php`. Storage defaults to a private
folder in the system temp folder. Set `AURORA_BACKEND_DIR` to an absolute folder outside the web
root; the server refuses a path inside the project.

```bash
# Node, http://127.0.0.1:8110
PORT=8110 node examples/production-backend/server.mjs

# PHP, http://127.0.0.1:8111
php -S 127.0.0.1:8111 examples/production-backend/router.php

# Optional shared settings
AURORA_BACKEND_DIR=/var/lib/aurora-backend PORT=8110 node examples/production-backend/server.mjs
AURORA_COOKIE_SECURE=1 AURORA_BACKEND_DIR=/var/lib/aurora-backend \
  php -S 127.0.0.1:8111 examples/production-backend/router.php
```

Fixture accounts:

| User | Password | Role |
| --- | --- | --- |
| `alice` | `alice-pass` | editor |
| `bob` | `bob-pass` | editor |
| `admin` | `admin-pass` | admin |
| `viewer` | `viewer-pass` | viewer |

Get a session and CSRF token, then send the token on every write as `X-Aurora-CSRF` or `_csrf`:

```bash
curl -i -X POST http://127.0.0.1:8110/api/login \
  -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:8110' \
  -d '{"username":"alice","password":"alice-pass"}'
```

Routes (both servers use the same shapes):

- `POST /api/login`, `GET /api/session`, `POST /api/logout`
- `POST /save` and `GET /save?id=<id>`: the save contract (`content`, `id`, `X-Aurora-Markup`,
  `X-Aurora-Markup-Version`, `If-Match`, `If-None-Match`, `expectedChecksum`), sanitised with the
  server renderer or PHP sanitiser, stored with a private sidecar and checksum.
- `POST /revisions`: `a=list|get|save|remove`, `id`, and `da` (HTML on save, revision id on get
  and remove), with optional `label` and `author`.
- `POST /forms`: `name`, `email`, optional fields, `_gotcha`, `_idempotency`, `_csrf`. `GET /api/forms`
  lists submissions for an admin.
- `POST /uploads`: raw image body with an allowlisted `Content-Type` (`image/png`, `image/jpeg`,
  `image/gif`, `image/webp`, `image/svg+xml`) and `X-Filename`. `GET /uploads/<name>` serves it;
  SVG responses carry a sandbox content security policy and an attachment disposition.

Security controls:

- Server-side session cookie `aurora_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure`
  when `AURORA_COOKIE_SECURE=1` or the request is HTTPS.
- Per-document ownership and role checks. Editors change only their own documents; admins can
  read and manage any; viewers cannot write.
- CSRF token per session on every state change; `Origin` and `Sec-Fetch-Site` checks on writes.
- Per-IP rate limits: `AURORA_LOGIN_RATE_LIMIT` (default 10), `AURORA_RATE_LIMIT` (default 60)
  per `AURORA_RATE_WINDOW_MS` (default 60000).
- Request caps: `AURORA_MAX_SAVE_BYTES` (2 MB), `AURORA_MAX_FORM_BYTES` (64 KB),
  `AURORA_MAX_UPLOAD_BYTES` (512 KB), `AURORA_MAX_LOGIN_BYTES` (16 KB).
- Private storage: `0700` folders and `0600` files, atomic writes, no path traversal, upload type
  and magic-byte checks, and a loopback bind unless `AURORA_ALLOW_REMOTE=1` is set.
- Shared security headers, JSON responses with `Content-Security-Policy: default-src 'none'`, and
  `Cache-Control: no-store`.

`test/production-backend.mjs` starts both servers against temporary storage and checks login,
ownership isolation, CSRF, origin, size caps, traversal, upload serving headers, rate limits and
private modes. Run it with `node test/production-backend.mjs`.
