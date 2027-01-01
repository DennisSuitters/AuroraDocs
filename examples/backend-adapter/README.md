# Backend adapter example

This folder mounts the reusable backend adapters in `server/aurora-backend.mjs` (Node 22) and
`server/aurora-backend.php` (PHP 8). Both adapters implement the same save, revisions, form
submission and image upload contract from `docs/SAVE-ENDPOINTS.md`, and both use the shared
sanitiser (`server/render.mjs` in Node, `sanitizer/sanitize.php` in PHP).

Use an adapter when you want the request checks and storage shape without writing the endpoint
code again. Use `examples/production-backend/` as a full reference with session login and fixture
accounts, then replace the fixture accounts and file store with your own.

## Run the minimal examples

```bash
# Node, http://127.0.0.1:8112
AURORA_BACKEND_DIR=/tmp/aurora-backend-node AURORA_BACKEND_CSRF=secret \
  node examples/backend-adapter/server.mjs

# PHP, http://127.0.0.1:8113
AURORA_BACKEND_DIR=/tmp/aurora-backend-php AURORA_BACKEND_CSRF=secret \
  php -S 127.0.0.1:8113 examples/backend-adapter/router.php
```

Both examples have no login. Add `authenticate` and `authorize` callbacks before exposing them.
The storage folder must be absolute and outside the project root.

## Mount the Node adapter

```js
import http from 'node:http';
import { createAuroraBackend } from './server/aurora-backend.mjs';

const backend = createAuroraBackend({
  storageDir: '/var/lib/aurora',
  authenticate: async (request) => lookupUser(request.headers.authorization),
  authorize: async (action, user, context) => checkAccess(action, user, context),
  csrf: { token: process.env.AURORA_BACKEND_CSRF },
  allowedOrigin: 'https://docs.example.com'
});

const server = http.createServer(backend.httpHandler);
// Or mount one route in a framework that passes Node req/res objects:
//   app.post('/api/save', backend.handleSave);
//   app.all('/api/revisions', backend.handleRevisions);
//   app.post('/api/forms', backend.handleForms);
//   app.post('/api/uploads', backend.handleUploads);
// A Fetch-style runtime can call `const response = await backend.handle(request);`.
```

## Mount the PHP adapter

```php
require_once __DIR__ . '/server/aurora-backend.php';

$backend = new AuroraBackend([
    'storageDir' => '/var/lib/aurora',
    'authenticate' => fn(array $request): ?array => lookupUser($request['headers'] ?? []),
    'authorize' => fn(string $action, array $user, array $context): bool => checkAccess($action, $user, $context),
    'csrf' => ['token' => getenv('AURORA_BACKEND_CSRF')],
    'allowedOrigin' => 'https://docs.example.com',
]);
$backend->handleGlobals();
```

A framework that owns the request and response can call
`$response = $backend->handle(['method' => ..., 'path' => ..., 'headers' => [...], 'body' => ...]);`
and emit `$response['status']`, `$response['headers']` and `$response['body']` itself.

## Routes and storage

- `POST /save` and `GET /save?id=<id>`: the save contract with checksums, ETag preconditions,
  markup profiles and metadata version 1. HTML is sanitised with the server policy before it is
  stored, with an atomic sidecar containing `policyVersion` and `policyHash`.
- `POST /revisions`: `a=list|get|save|remove` with `id`, `t`, `c`, `da` and optional `dd`, `label`
  and `author`. Revision HTML is sanitised; `dd` may only hold `cms.*` keys.
- `POST /forms`: field validation, honeypot, `_idempotency`, body and field caps. The optional
  `forms.schema` uses the same condition grammar as the forms plugin.
- `POST /uploads` and `GET /uploads/<name>`: image allowlist, filename extension and magic-byte
  checks, private storage, attachment disposition and a sandbox policy for SVG files.

The adapters write private files (`0700` folders, `0600` files) under `storageDir`. Point it at
a database-backed implementation if you need rows instead of files.

## Checks and options

`node test/backend-adapter.mjs` starts both adapters with the same options and runs
`scripts/endpoint-contract.mjs` plus direct checks for sanitising, preconditions, size caps,
Origin and CSRF refusal, ownership callbacks, roles, revisions, forms and uploads.

The full option list and callback shapes are at the top of `server/aurora-backend.mjs` and
`server/aurora-backend.php`. Common options: `storageDir`, `maxSaveBytes`, `maxFormBytes`,
`maxUploadBytes`, `maxRevisions`, `authenticate`, `authorize`, `csrf`, `allowedOrigin`,
`trustProxy`, `rateLimit`, `tables`, `forms` and `routes`.
