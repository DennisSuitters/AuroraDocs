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

Copy one, replace the write with your database or CMS, and keep the sanitising step. The flags are
  guards against publishing a demo by accident, not authentication: see
  [security notes](../SECURITY-NOTES.md) for what a real deployment still needs. Both references
  accept optional `ALLOWED_ORIGIN` and `AURORA_SAVE_CSRF`; when the token is set, send it as
  `X-Aurora-CSRF` (the editor can add that through `save.headers`). A present mismatching `Origin`
  or a cross-site `Sec-Fetch-Site` request is refused. The Node server binds `127.0.0.1` and both
  endpoints accept loopback clients only unless `AURORA_DEMO_ALLOW_REMOTE=1` is set; a
  non-loopback `HOST` on the Node server also needs that variable.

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
"checksumAlgorithm": "sha256" }`; both files are written to a temporary name and renamed into place,
so a crash cannot leave half a profile beside a complete document. The checksum is over the exact
bytes of the saved HTML, so a later reader can tell whether the document and its metadata still
describe the same save.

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

## Checklist

- **Sanitise on the server.** The shipped corpus (`test/sanitize-corpus.mjs`) and fuzz check
  (`test/sanitize-fuzz.mjs`) exist because regex filters lost to payloads this editor still accepts.
- **Limit the body before parsing.** The references refuse more than 2 MB with `413`.
- **Allow-list the id.** It becomes a filename: keep it to `A-Za-z0-9_-` and a length cap.
- **Write outside the web root**, or serve stored files through a route that sets
  `Content-Type: text/html; charset=utf-8` and `X-Content-Type-Options: nosniff`.
- **Authenticate and authorise before the write.** The editor sends no credentials of its own;
  add the session check your app already uses.
- **Serve with the CSP from the README**, and prefer `AuroraDocs.render()` for display, which
  sanitises again and builds no editor.
- **Do not trust `content-type` alone**; parse failures are `400`, not a stored empty document.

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
