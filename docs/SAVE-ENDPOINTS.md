# Saving and serving

`editor.save()` posts the sanitised HTML to your endpoint. The browser's sanitiser protects the
editor, not your server: anyone can POST to the endpoint directly. The server must sanitise again,
with the same policy (`sanitizer/rules.json`), before storing anything.

Two reference endpoints ship with the project and are exercised on every test run:

- `filemanager/save.php` — PHP, requires `sanitizer/sanitize.php`.
- `examples/save-endpoint/server.mjs` — Node, runs `js/aurora-sanitize.js` in jsdom.

```bash
# Each demo refuses to run without its own flag (or the global AURORA_DEMO_ENABLED=1), so a copied
# folder is not an open write endpoint.
AURORA_DEMO_SAVE=1 php -S 127.0.0.1:8080
AURORA_DEMO_SAVE_NODE=1 node examples/save-endpoint/server.mjs   # 127.0.0.1:8099 by default
```

For a fuller starting shape with session login, per-document ownership checks, CSRF tokens, rate
limits, private storage and uploads, see [examples/production-backend/](../examples/production-backend/).
Its Node and PHP servers use fixture accounts and a file store; replace both before production.

Copy one reference endpoint, replace the write with your database or CMS, and keep the sanitising
step. The flags are guards against publishing a demo by accident, not authentication: see
[security notes](../SECURITY-NOTES.md) for what a real deployment still needs. Both references
  accept optional `ALLOWED_ORIGIN` and `AURORA_SAVE_CSRF`; when the token is set, send it as
  `X-Aurora-CSRF` (the editor can add that through `save.headers`). A present mismatching `Origin`
  or a cross-site `Sec-Fetch-Site` request is refused. The Node server binds `127.0.0.1` and both
  endpoints accept loopback clients only unless `AURORA_DEMO_ALLOW_REMOTE=1` is set; a
  non-loopback `HOST` on the Node server also needs that variable.

To put a session in front of the demo PHP endpoints without replacing them, set
`AURORA_SAVE_REQUIRE_AUTH=1` or `AURORA_REVISIONS_REQUIRE_AUTH=1` (or `AURORA_AUTH_REQUIRED=1`)
and configure `server/demo-auth.php` through `AURORA_AUTH_CONFIG` or `AURORA_AUTH_USERS`. Both
endpoints then answer `?action=login`, `?action=logout` and `?action=session`, require the
`X-Aurora-CSRF` token from the session on writes, and store saved files under `saved/<owner>/`
(where `<owner>` is the SHA-256 hash of the signed-in user's `id`).
On `revisions/index.php`, list ownership columns per table in `ownerColumns`, and read the
optional sixth `authorize` argument `$user` to check the signed-in account. `AURORA_AUTH_TRUST_PROXY=1`
lets `X-Forwarded-Proto` mark a request as HTTPS when a trusted proxy ends TLS. See
[SECURITY.md](../SECURITY.md) and [SECURITY-NOTES.md](../SECURITY-NOTES.md) for the deployment rules.

## Reusable adapters

Two framework-agnostic adapters implement the contract below without extra dependencies:
`server/aurora-backend.mjs` (Node 22, uses `server/render.mjs`) and `server/aurora-backend.php`
(PHP 8, uses `sanitizer/sanitize.php`). They share one request shape, one set of guards and one
storage layout, so a host can use Node or PHP without rewriting the endpoints. Both sanitise on the
server, write private files (`0700` folders, `0600` files) outside the project root, and reject a
body, Origin, CSRF token, role or ownership check that does not pass.

Node, with a plain HTTP server:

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

http.createServer(backend.httpHandler).listen(8112, '127.0.0.1');
// Or mount one route in a framework that passes Node req/res objects:
//   app.post('/api/save', backend.handleSave);
//   app.all('/api/revisions', backend.handleRevisions);
//   app.post('/api/forms', backend.handleForms);
//   app.post('/api/uploads', backend.handleUploads);
// A Fetch-style runtime calls `await backend.handle(request)` and gets a Response.
```

PHP, from any router:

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

A framework that owns the response can call `$backend->handle($request)` with an array of
`method`, `path`, `headers`, `query`, `body` and optional `post`, then send the returned `status`,
`headers` and `body`. `$backend->fromGlobals()` builds that array from PHP's globals.

Routes are `/save` (`GET ?id=<id>` and `POST`), `/revisions` (`POST`), `/forms` (`POST`) and
`/uploads` (`POST` and `GET /uploads/<name>`). `routes` and `uploads.urlPrefix` change the paths.

Callbacks and options:

- `authenticate` gets `{ method, path, headers, query, ip }` and returns a user array or object with
  an `id` (or `username` or `name`) and a `role`, or `null`. Save, revisions and uploads require a
  user when `authenticate` is set; forms stay public unless `forms.requireAuth` is true. Without an
  `authenticate` callback the adapter uses the anonymous editor role.
- `authorize(action, user, context)` returns `true` to allow and `false` to answer `403`. Actions are
  `save.read`, `save.write`, `revisions.list`, `revisions.get`, `revisions.save`, `revisions.remove`,
  `forms.submit`, `uploads.write` and `uploads.read`. The context carries `docId`, `document`
  (`owner`, `markup`, `checksum`, `saved` or `null`), `table`, `column`, `revisionId`, `fields`,
  `filename` or `contentType` as they apply. A user with role `viewer` or `readOnly: true` cannot
  write, even when `authorize` allows it.
- `csrf` is a token string or `{ token, validate, headerName, fieldName }`. `validate` gets
  `{ token, header, field, user, request }`. State changes check the `X-Aurora-CSRF` header or the
  `_csrf` form field; uploads use the header. A missing or wrong token answers `403`.
- `allowedOrigin` is one origin or an array. Without it the adapter expects the request scheme and
  `Host`; `trustProxy: true` reads `x-forwarded-proto`. A foreign `Origin`, or a write with
  `Sec-Fetch-Site: cross-site`, answers `403`.
- `rateLimit` defaults to 120 requests per IP per minute for each of the `save`, `revisions`, `forms`
  and `uploads` buckets. Pass a number, `{ limit, windowMs, buckets: { forms: 10 } }`, or `false`
  to turn it off. A refused request answers `429` with `Retry-After`.
- `tables` is an optional allowlist for revision table and column names, such as
  `{ articles: ['body'] }`. Without it any safe identifier is accepted.
- `forms` takes `required` (`['name', 'email']` by default), `emailFields` (`['email']`),
  `schema` (the same `{ version: 1, fields }` shape as `examples/forms-endpoint/schema.json`,
  including field conditions), `validate(fields)`, `requireAuth` and `rejectUnknown`. Duplicate
  fields, a filled `_gotcha`, a repeated `_idempotency` key and field limits are handled as in the
  reference forms endpoint.
- Size limits default to 2 MB for a save or revision, 64 KB for a form and 512 KB for an upload;
  `maxRevisions` keeps the newest 50 revisions per document cell. Revision `dd` data may hold only
  `cms.*` keys.

`examples/backend-adapter/` has a minimal Node server and PHP router that mount the adapters.
Neither has login: add the callbacks from the host application first. Run the adapter checks with
`node test/backend-adapter.mjs`; it starts temporary Node and PHP servers, runs
`scripts/endpoint-contract.mjs` against both, and checks sanitising, checksums, preconditions,
size caps, roles, ownership, CSRF, Origin, revisions, forms and uploads with the same results.

## The contract

The editor sends `multipart/form-data`:

| Field | Meaning |
|---|---|
| `content` | The document HTML, already sanitised in the browser. |
| `X-Aurora-Markup` header | Always sent by an AJAX save: `html`, `plain` or `email`. Validate it and store it beside the HTML so a later edit opens the same profile. |
| `X-Aurora-Markup-Version` header | The sidecar schema version, currently `1`. Reject an unsupported value with 400 instead of guessing how a future sidecar should be read. |
| `markup` | With `save.markupField: 'markup'`: the same profile as a form field, for a native form post or an endpoint that reads fields only. |
| `id` | The editor's `id` option, or the container id. |
| `data` | With `save.data`: the CMS data as JSON, so one request carries the body and the `cms.*` keys. A native form post puts it in the field named by `save.dataField` (default `data`). |

Both reference endpoints accept the header or the field, reject any value other than `html`,
`plain` or `email`, and write `<id>.markup` beside `<id>.html`. The reference endpoints also write
`<id>.markup.json` as `{ "version": 1, "markup": "…", "saved": "…", "checksum": "sha256:…",
"checksumAlgorithm": "sha256", "policyVersion": 1, "policyHash": "sha256:…" }`; both files are written
to a temporary name and renamed into place, so a crash cannot leave half a profile beside a complete
document. The checksum is over the exact bytes of the saved HTML, so a later reader can tell whether
the document and its metadata still describe the same save. `policyVersion` and `policyHash` name
the sanitiser policy that last cleaned the document, so a host can find saves made under older rules.

Both references read a document back with `GET <endpoint>?id=<id>`, returning
`{ ok, id, html, markup, markupVersion, saved, checksum, checksumValid, migrated }`. A sidecar written
before checksums existed is migrated on that read: the profile comes from the legacy `<id>.markup`
file, the checksum is added and written back, and `migrated` is `true`. A document whose bytes no
longer match its sidecar answers `409` instead of serving content with misleading metadata. A `GET`
with no `id` still answers `405`, so the save route is not a document browser. That sidecar is the
simplest form of the round trip: a page rendering the document can put `data-markup="<value>"` on the
editor host and the profile comes back without the host repeating the option.

A successful save response is JSON with `ok: true` plus whatever the host wants to return
(`bytes`, `saved` and `checksum` in the references). Non-2xx responses, or `ok: false`, make `save()`
reject and leave the draft in place, so the writer does not lose work.

## Concurrent saves

Both references accept HTTP preconditions, so two tabs or two writers cannot silently replace each
other's work. The checksum of the stored HTML is the version token: `GET` returns it in the `ETag`
header and in `checksum`, and a save can send it back.

| Request | Meaning |
| --- | --- |
| `If-Match: "sha256:…"` | Save only if the stored HTML still has that checksum. |
| `If-Match: *` | Update only when a document already exists. |
| `If-None-Match: *` | Create only when no document exists yet. |
| `expectedChecksum` form field | The same checksum value for a native form post that cannot set headers. |

A failed precondition answers `412` with `{ ok: false, id, error: 'conflict', current }`, where
  `current` is the checksum now on the server (`null` when nothing is stored). The stored HTML
  and its sidecar are left untouched. A save response carries the new checksum in `ETag`, so the
  next write can use it without another read.

Both references serialise the precondition check and the write per document. The Node endpoint
  uses an atomic lock directory under the save folder, so separate Node processes (not just
  requests in one process) take turns; the PHP endpoint holds an exclusive `flock` on `<id>.lock`.
  A `GET` takes the same lock, so a reader never pairs new HTML with an old checksum or sidecar.
  Two requests carrying the same `If-Match` therefore cannot both pass: the second waits, sees the
  first save's checksum and answers `412`. The checks start a second Node process and several PHP
  workers, and assert one `200` and one `412`.

The Node lock directory carries an owner token and refreshes its mtime while the save runs, so a
  slow legitimate write is not mistaken for a crash; release only removes a directory that still
  carries this holder's token. `AURORA_SAVE_DELAY_MS` is a test-only seam: it holds the lock for
  that many milliseconds after reading the checksum, so the concurrent-save check can force the
  overlap. Leave it unset in production.

```js
AuroraDocs.create('#editor', {
  id: 'handbook',
  save: {
    url: '/api/pages/handbook', method: 'POST', etag: initialETag,
    onConflict: function (info) {
      // GET the current document, then let the writer reload or overwrite deliberately.
    }
  }
});
editor.on('saveconflict', function (info) { /* info.status, info.etag, info.html */ });
```

## Lost-content reports and migration

The default sanitising calls keep their string return value. To see what a call removes, use a
report API:

```js
// Browser: load js/aurora-sanitize.js first.
const { html, report } = AuroraDocs.sanitizeReport(untrustedHtml);
```

```js
// Node: server/render.mjs
import { sanitizeReport, POLICY_VERSION, POLICY_HASH } from './server/render.mjs';
const { html, report } = sanitizeReport(untrustedHtml);
```

```php
// PHP: sanitizer/sanitize.php
require __DIR__ . '/sanitizer/sanitize.php';
$result = aurora_sanitize_html_report($html);          // ['html' => ..., 'report' => ...]
$info = aurora_sanitize_policy_info();                  // ['version' => 1, 'hash' => 'sha256:...']
```

The report carries `policyVersion`, `policyHash`, `changed`, `counts` (`tags`, `unwrapped`,
`attributes`, `styles`, `urls`, `values`) and `reasons` (`{ kind, target, reason }` for each dropped
item). The browser and Node policies expose the same stamp through `AuroraDocs.SANITIZE_POLICY`,
`POLICY_VERSION` and `POLICY_HASH`. Set `warnSanitizeLoss: true` on an editor to emit `sanitizeloss`
and show a notice when load, `setHTML`, `save` or `sanitize()` drops content; the default is off.

After a policy change, check and update old saved files:

```bash
node scripts/sanitize-migrate.mjs --check /var/lib/pages   # exit 1 when work is needed
node scripts/sanitize-migrate.mjs --write /var/lib/pages   # re-sanitise HTML and rewrite sidecars
node scripts/sanitize-migrate.mjs --write --force /var/lib/pages  # also migrate a checksum mismatch
```

The command follows each document's markup profile (`html`, `plain` or `email`), creates or updates
its `.markup.json` with the current `policyVersion`, `policyHash` and checksum, and writes
atomically. `--json` prints the full result including each remove reason; errors exit `2`.
`test/sanitize-report.mjs` and `test/sanitize-migrate.mjs` cover the report and migration paths.

## Checking a deployment

Run the preflight against a live site before launch and after a configuration change:

```bash
node scripts/security-preflight.mjs --base https://docs.example.com/ \
  --save-url /api/save --forms-url /api/forms --revisions-url /api/revisions \
  --upload-url /uploads/sample.svg
```

It checks HTTPS, required headers and CSP directives, cookie flags, dangerous methods, demo
endpoint gates, dot-file and traversal blocking, upload response types and endpoint body caps.
`--json` prints a report and `--strict` treats warnings as failures. Exit `1` means at least one
check failed; exit `2` means bad arguments.

Run the contract runner against your own routes to check the save, revisions and forms contract:

```bash
node scripts/endpoint-contract.mjs --base https://docs.example.com/ \
  --save-url /api/save --revisions-url /api/revisions --forms-url /api/forms \
  --csrf "$CSRF_TOKEN" --auth "Cookie: session=..."
```

It checks create and read, checksums and ETag preconditions, markup profile and metadata version
validation, sidecar policy fields when returned, body caps, Origin and CSRF refusal, revisions
list/get/save/remove, and form validation, honeypot, idempotency, size cap and rate limit when
configured. `--save-profile basic` plus `--save-read-url` covers an endpoint with a separate load
route, and `--json` prints the result. `test/security-preflight.mjs` and
`test/endpoint-contract.mjs` cover both tools against compliant and deliberately broken servers.

## Node, in full

```js
import http from 'node:http';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const MAX_BYTES = 2 * 1024 * 1024;
const dom = new JSDOM('<!doctype html><body>', { runScripts: 'dangerously' });
for (const file of ['js/auroradocs.js', 'js/aurora-sanitize.js']) {
  dom.window.eval(fs.readFileSync(file, 'utf8'));
}
const sanitize = (html) => dom.window.AuroraDocs.sanitize(html);

http.createServer(async (req, res) => {
  if (req.method !== 'POST') return res.writeHead(405).end();
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BYTES) { res.writeHead(413).end(); return; }
    chunks.push(chunk);
  }
  const form = await new Request('http://localhost/save', {
    method: 'POST',
    headers: { 'content-type': req.headers['content-type'] || '' },
    body: Buffer.concat(chunks)
  }).formData();
  const clean = sanitize(String(form.get('content') || ''));
  const id = String(form.get('id') || 'default').replace(/[^A-Za-z0-9_-]/g, '') || 'default';
  fs.writeFileSync(`/var/lib/pages/${id}.html`, clean);
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, id }));
}).listen(8099, '127.0.0.1');
```

## PHP, the parts that matter

```php
require __DIR__ . '/../sanitizer/sanitize.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit; }
$html = (string)($_POST['content'] ?? '');
if (strlen($html) > 2 * 1024 * 1024) { http_response_code(413); exit; }
$id = preg_replace('/[^A-Za-z0-9_\-]/', '', (string)($_POST['id'] ?? 'default')) ?: 'default';

$clean = aurora_sanitize_html($html);          // not a regex, not the browser's job
file_put_contents(__DIR__ . '/saved/' . $id . '.html', $clean, LOCK_EX);
echo json_encode(['ok' => true, 'id' => $id]);
```

The complete version of this endpoint, with load, atomic writes, size limits and a demo page, is in
[`examples/save-php/`](../examples/save-php/). Its `save.php` and `load.php` answer `403` unless
`AURORA_DEMO_SAVE_PHP=1` (or the global `AURORA_DEMO_ENABLED=1`) is set. They store documents
outside the web root: by default in a private per-install temp folder (`0700`, files `0600`), or at
`AURORA_SAVE_PHP_DIR` (a path inside the project root is refused). They accept loopback clients
only unless `AURORA_DEMO_ALLOW_REMOTE=1`, check `Origin` and `Sec-Fetch-Site`, and `save.php` also
accepts an optional `AURORA_SAVE_CSRF` token via `X-Aurora-CSRF` or `_csrf`. Both still need your
own authentication.

## What the sanitiser removes

The browser, Node and PHP sanitisers share the policy in `sanitizer/rules.json`: tags, attributes,
URL schemes and a property-aware CSS value allowlist. Content can be lost on a save or render when
source markup falls outside that policy. The examples below show the default behaviour; the same
decisions apply in `AuroraDocs.render()` and `sanitizer/sanitize.php`.

**Elements dropped with their content.** `script`, `style`, `iframe` (apart from a bare
YouTube-nocookie embed with an 11-character video ID), `object`, `embed`, `noscript`, `template`,
`svg`, `math`, `link`, `meta`, `base`, `frame`, `frameset` and `applet` disappear completely.

```html
<!-- before -->
<p>Keep <svg onload="alert(1)"><circle r="4"/></svg>this text.</p>
<p>Before</p><iframe src="https://example.com/embed"></iframe><p>After</p>

<!-- after -->
<p>Keep this text.</p>
<p>Before</p><p>After</p>
```

**Unknown or disallowed tags are unwrapped.** Their text stays; the tag and its attributes go.

```html
<!-- before -->
<p>Hello <mark>highlighted</mark> text</p>

<!-- after, default policy -->
<p>Hello highlighted text</p>

<!-- after, with options.sanitize = { addTags: ['mark'] } in the browser, or
     aurora_sanitize_html($html, ['addTags' => ['mark']]) in PHP -->
<p>Hello <mark>highlighted</mark> text</p>
```

**A kept YouTube embed is reduced and emptied.** Only
`https://www.youtube-nocookie.com/embed/` with an 11-character ID survives; attributes are fixed
and fallback children are removed.

```html
<!-- before -->
<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"><p>fallback</p></iframe>

<!-- after in the browser; server/render.mjs drops every iframe unless { allowYouTube: true } -->
<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen=""></iframe>
```

**Unsafe attributes and URLs are removed.** Event handlers (`onclick`, `onerror` and similar) are
always dropped. A link with a blocked scheme keeps its text but loses `href`. `srcset` candidates
must be relative or `http(s)`; `data:` is accepted only for allowed image and media attributes, and
SVG data only on `<img src>`.

```html
<!-- before -->
<p><a href="javascript:alert(1)">Bad</a> <a href="https://example.com">Good</a></p>

<!-- after -->
<p><a>Bad</a> <a href="https://example.com">Good</a></p>
```

**CSS is filtered per property.** Each allowed property has its own value allowlist. Comments, CSS
escapes, vendor-prefixed and image-loading functions such as `url()`, `image-set()`,
`-webkit-image-set()`, `image()` and `cross-fade()` are refused; unsupported properties are removed
while safe declarations stay.

```html
<!-- before -->
<p style="color: red; background-image: url(https://evil.example/a.png); list-style: image-set('https://evil.example/a.png' 1x); transform: translateX(4px); opacity: 0.5">Styled</p>

<!-- after -->
<p style="color: red; opacity: 0.5">Styled</p>
```

**Reduced markup profiles remove more.** Plain text keeps only readable text and paragraphs. Email
markup strips form controls, `<picture>`, `<source>`, classes, ids and most data attributes; a video
becomes a link or a poster image.

```html
<!-- before -->
<p>Hello <strong>Ada</strong></p><form action="/send"><label for="n">Name</label><input id="n" name="name"><button type="submit">Go</button></form>
<!-- email profile after -->
<p>Hello <strong>Ada</strong></p>Name
```

To keep trusted markup, add the exact tag, attribute or style through the `sanitize` option
(`addTags`, `addAttrs`, `addStyles`) in the browser and PHP policy. Do not weaken the default policy
for untrusted writers. `server/render.mjs` applies the default policy without per-call browser-style
overrides. Review saved output after any policy change.

## Checklist

Before launch, also complete the [deployment security checklist](../SECURITY.md#deployment-checklist).

- **Sanitise on the server.** The shipped corpus (`test/sanitize-corpus.mjs`), fuzz check
  (`test/sanitize-fuzz.mjs`) and URL fuzz check (`test/url-fuzz.mjs`) exist because regex filters
  lost to payloads this editor still accepts. Use `sanitizeReport()` or
  `aurora_sanitize_html_report()` to see what a save removed.
- **Limit the body before parsing.** The references refuse more than 2 MB with `413`.
- **Allow-list the id.** It becomes a filename: keep it to `A-Za-z0-9_-` and a length cap.
- **Write outside the web root**, or serve stored files through a route that sets
  `Content-Type: text/html; charset=utf-8` and `X-Content-Type-Options: nosniff`.
- **Authenticate and authorise before the write.** The editor sends no credentials of its own;
  add the session check your app already uses.
- **Serve with the CSP from the README**, and prefer `AuroraDocs.render()` for display, which
  sanitises again and builds no editor.
- **Do not trust `content-type` alone**; parse failures are `400`, not a stored empty document.

## Safe server-side fetch

The shared URL policy blocks dangerous schemes; it is not a guard against server-side request
forgery. Use `fetchSafe()` in `server/safe-fetch.mjs` or `aurora_safe_fetch()` in
`server/safe-fetch.php` when a server fetches a user-supplied address:

```js
import { fetchSafe } from './server/safe-fetch.mjs';
const result = await fetchSafe(userUrl, {
  allowedHosts: ['example.com', '*.trusted.example'],
  allowedMimeTypes: ['text/html', 'application/json'],
  maxBytes: 1024 * 1024
});
```

```php
require __DIR__ . '/server/safe-fetch.php';
$result = aurora_safe_fetch($url, [
    'allowedHosts' => ['example.com', '*.trusted.example'],
    'allowedMimeTypes' => ['text/html', 'application/json'],
    'maxBytes' => 1024 * 1024
]);
```

Both helpers require `allowedHosts`, allow only `http` and `https` URLs without credentials,
resolve the host and reject private, loopback, link-local, metadata and reserved IPv4/IPv6 ranges,
pin the resolved address, revalidate every redirect, cap redirects, bytes and time, enforce MIME
types, and strip cookies and credential headers. The PHP helper requires the curl extension. Pass
`method: 'HEAD'` for a header-only check; `lookup`/`resolver` and `addressCheck` are test and
controlled-deployment seams. `test/safe-fetch.mjs` covers the Node and PHP helpers.

## Receiving form submissions

`examples/forms-endpoint/server.mjs` is the published-form companion. It requires
  `AURORA_FORMS_ENABLED=1` (or the global `AURORA_DEMO_ENABLED=1`), binds `127.0.0.1` by default,
  checks same origin, body and field limits, a honeypot and a per-IP rate limit. A non-loopback
  `HOST` needs `AURORA_DEMO_ALLOW_REMOTE=1`. It also accepts `AURORA_FORMS_CSRF` (send
  `X-Aurora-CSRF` or `_csrf`), deduplicates an `_idempotency` key, and loads a JSON schema from
  `FORMS_SCHEMA` or `examples/forms-endpoint/schema.json`.
  The schema has `{ version: 1, fields: [{ name, type, required, minLength, maxLength, pattern,
  options, condition }] }`; `condition` uses the same expression grammar as the runtime, so a
  required field hidden by a condition is not required. Generate one from the builder with
  `editor.getPlugin('forms').schema(form)`.

The runtime adds `_idempotency` and exposes `settle()`: disable duplicate sends while a request is
  pending, then call `settle(form, true|false, message)` when the fetch finishes. A repeated key
  answers `{ ok: true, duplicate: true }` without processing the submission again.

`test/save-endpoints.mjs` starts both reference servers and posts the historical bypass payloads at
  them, so a regression fails the suite rather than shipping. `test/forms-endpoint.mjs` covers the
  form receiver, schema, CSRF and idempotency paths. `test/package-install.mjs` proves the
sanitiser is in the published package; keep `sanitizer/` in your deployment even if you use the Node
endpoint.

## Server-side export

`server/export.mjs` builds the same document packages as the browser plugins with Node 22 built-ins
and no DOM. Every export sanitises its input with `server/render.mjs` first, so scripts, event
handlers and unsafe URLs never reach a file.

```js
import { toDocx, toEpub, toOdt, toEmailHtml, toEmailText, exportBuffer } from './server/export.mjs';
import fs from 'node:fs';

const meta = { title: 'Quarterly report', author: 'Ada Lovelace', lang: 'en-US', date: '2026-12-31T10:00:00Z' };
const docx = await toDocx(html, meta);            // Buffer (.docx, WordprocessingML)
const epub = await toEpub(html, { ...meta, chapterLevel: 1, tocDepth: 2 }); // Buffer (EPUB 3)
const odt  = await toOdt(html, meta);             // Buffer (OpenDocument text)
const mail = toEmailHtml(html, { subject: 'News', preheader: 'Revenue up', baseUrl: 'https://example.com/news/', brandColor: '#0b7285', dark: true });
const text = toEmailText(html);                   // plain-text part for a multipart message
```

`exportBuffer(format, html, options)` takes `docx`, `epub`, `odt`, `email` (or `html`) and rejects any
other format with a clear error. `toDocx`, `toEpub` and `toOdt` resolve with a Buffer; `toEmailHtml`
and `toEmailText` return strings. The CLI example runs one export:

```bash
node examples/server-export.mjs report.html report.docx --title "Report" --author "Ada"
node examples/server-export.mjs report.html book.epub --format epub --chapter-level 1
node examples/server-export.mjs report.html book.odt
node examples/server-export.mjs report.html mail.html --subject "News" --preheader "Hello"
```

Options: `title`, `author`, `subject`, `description`, `date` (any ISO string or Date), `lang`,
`version`, `identifier`, `chapterLevel` (1-6, EPUB chapters), `tocDepth` (1-6), `assets` and
`compress`. The ZIP writer stores the EPUB and ODT `mimetype` entry first and uncompressed and
deflates the text entries; DOCX entries are deflated too. Output is deterministic: the same input
and options give identical bytes, using a fixed 1980-01-01 timestamp unless `date` is set. A stable
identifier is derived from the metadata and text when `identifier` is absent.

Pictures come from `data:` URLs or from `assets`, a Map or object keyed by the source string with a
Buffer/Uint8Array, base64 string, or `{ bytes, mime }`. Remote pictures are not fetched by default;
`allowFetch: true` with `allowedHosts` uses `server/safe-fetch.mjs`, including its private-address
and MIME checks. A picture that cannot be read is skipped, not a failed export.

Mapping: DOCX covers headings, paragraphs, bold/italic/underline/strike/subscript/superscript,
inline code, code blocks, links, nested ordered and unordered lists (start and type), tables with
header rows, images, figures and captions, block quotes and page breaks. EPUB splits chapters at
`chapterLevel`, builds navigation and package metadata, embeds images and writes XHTML chapters.
ODT writes `content.xml`, `styles.xml`, `meta.xml`, `META-INF/manifest.xml` and `Pictures/`. Email HTML wraps
the content in a 640 px shell table, inlines presentation styles and the palette, resolves relative
links and images against `baseUrl`, adds a hidden preheader, responsive rules and optional dark
rules, and turns a paragraph holding only a link into a call-to-action button.

Limits: this is a structural export, not a layout engine. Word headers/footers, footnotes,
comments, tracked changes as revisions, merged table cells, exact print pagination and browser-only
CSS layout are not carried; those stay in the browser plugins. `test/server-export.mjs` verifies the
ZIP structure, XML parts, sanitising, determinism, assets and the CLI example.
