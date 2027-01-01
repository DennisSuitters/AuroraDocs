# Security notes

## filemanager/save.php — fixed

The demo save endpoint used to sanitise with regular expressions. These inputs survived it:

- `<img/src=x/onerror=alert(1)>`: event handler separated by `/`, not whitespace.
- `<a href="javascript:alert(1)">`: the URL rewrite only matched the bare word `javascript`
  directly followed by a closing quote.
- `<a href=javascript:alert(1)>`: unquoted `javascript:` URL.
- `<a href=" javascript:alert(1)">`: leading space before the scheme.

It now `require`s [`sanitizer/sanitize.php`](sanitizer/sanitize.php), the DOM allowlist
sanitiser that reads the same policy as the browser
([`sanitizer/rules.json`](sanitizer/rules.json)). `test/save-endpoints.mjs` posts every payload
above to the PHP endpoint and to the Node reference endpoint in
[`examples/save-endpoint/server.mjs`](examples/save-endpoint/server.mjs), and fails if any
survives. Keep that check passing if you change either endpoint.

The save endpoint is a demo, but it now has an opt-in session layer shared with
`revisions/index.php` through [`server/demo-auth.php`](server/demo-auth.php). Set
`AURORA_SAVE_REQUIRE_AUTH=1` (or `AURORA_AUTH_REQUIRED=1`, or `requireAuth` in the
`AURORA_AUTH_CONFIG` file) to require a signed-in session, a per-session CSRF token on POST
(`X-Aurora-CSRF` or `_csrf`) and per-owner storage under `filemanager/saved/<owner>/` (folder mode
`0700`; `<owner>` is the SHA-256 hash of the signed-in user's `id`). Without that flag the endpoint
keeps its local-demo behaviour and writes into
`filemanager/saved/` with no login; run it only on loopback for demonstrations. `ALLOWED_ORIGIN`
and `AURORA_SAVE_CSRF` remain available as extra origin and token guards. The production example
in `examples/production-backend/` is still the full reference for a real deployment.

`server/demo-auth.php` adds `?action=login` (JSON or form `username` and `password`),
`?action=logout` (session and CSRF token required) and `?action=session` to both endpoints, after
the demo gate and loopback check. Configure users in a PHP file named by `AURORA_AUTH_CONFIG` (a
`users` map whose entries carry a `password_hash()` value and a stable `id`, plus optional
`requireAuth`, `loginRateLimit` and `loginRateWindow`), or in `AURORA_AUTH_USERS` as JSON. Plain
passwords are refused. The session cookie is `HttpOnly`, `SameSite=Lax`, `Path=/` and `Secure` on
HTTPS; `X-Forwarded-Proto` counts as HTTPS only when `AURORA_AUTH_TRUST_PROXY=1` marks the proxy as
trusted. Session files and login counters are keyed by the install path, not the `Host` header.
Login calls `session_regenerate_id(true)`, rotates the CSRF token, verifies with `password_verify()`
(a dummy hash runs for unknown names) and rate-limits failed attempts per client address and
username (`AURORA_AUTH_LOGIN_LIMIT`, `AURORA_AUTH_LOGIN_WINDOW`).

The demo endpoints run only when the operator opts in. `AURORA_DEMO_ENABLED=1` enables all of
them for a local demo. Each endpoint also has its own flag so one demo can run alone:
`AURORA_DEMO_SAVE=1` for `filemanager/save.php`, `AURORA_DEMO_SAVE_NODE=1` for
`examples/save-endpoint/server.mjs`, `AURORA_DEMO_SAVE_PHP=1` for `examples/save-php/save.php` and
`load.php`, `AURORA_DEMO_REVISIONS=1` for `revisions/index.php`, `AURORA_DEMO_COLLAB=1` for
`examples/collab-endpoint/server.mjs`, and `AURORA_FORMS_ENABLED=1` for
`examples/forms-endpoint/server.mjs` (which also accepts the global flag). Copying a folder onto a
web server therefore does not publish an open endpoint by accident.

The demo servers and PHP endpoints accept loopback clients only by default. A Node demo server
binds `127.0.0.1` and refuses a non-loopback `HOST` unless `AURORA_DEMO_ALLOW_REMOTE=1` is set.
The PHP endpoints refuse a non-loopback `REMOTE_ADDR` unless that same variable is set. The
save and revisions endpoints check a present `Origin` against `ALLOWED_ORIGIN` or the server's own
scheme and `Host`, and refuse `Sec-Fetch-Site: cross-site` requests. `AURORA_SAVE_CSRF` and
`AURORA_REVISIONS_CSRF` are optional shared CSRF tokens; `AURORA_FORMS_CSRF` and `_idempotency`
guard repeated or forged form posts, but a real receiver still needs its own authorisation and
duplicate store.

`test/save-endpoints.mjs` checks both save-endpoint states, the save-php example endpoints, file
permissions, Origin/CSRF checks and storage placement. `test/forms-endpoint.mjs` and
`test/demo-flags.mjs` check the forms receiver, flag isolation, loopback defaults and security
headers.

## Client review points — hardened

- The context menu's **Open link** entry in `js/aurora-ui.js` checks the link address before
  calling `window.open()`. Relative links and `http(s)`, `mailto`, `tel` and `sms` addresses pass;
  `javascript:`, `vbscript:`, `data:`, `file:`, `blob:` and unknown schemes do not open even if a
  plugin or host changed the `href` after the last sanitise.
- All three sanitisers add `noopener noreferrer` to links (and forms) that keep a `target`
  attribute, without duplicates and only when `rel` is allowed by the policy.
- The collaboration plugin (`plugins/collab/aurora-collab.js`) validates every incoming message:
  client ids, known types, markup profiles, finite non-negative integer revisions, splice offsets
  and bounds, message sizes (2 MB HTML cap), and presence names, colours (3 or 6 hex digits) and
  offsets. Invalid messages are ignored. The WebSocket token now travels in the
  `Sec-WebSocket-Protocol` list (`aurora-collab`, `aurora-token.<base64url>`); `tokenInQuery: true`
  is a legacy opt-in. The reference relay `examples/collab-endpoint/server.mjs` adds the demo gate,
  loopback bind, Origin check, constant-time token check, room isolation, 256 KB message limit and
  connection caps.
- The templates plugin has an opt-in `pluginOptions.templates.safePreview: true` mode that renders
  the filled preview inside a sandboxed iframe with its own CSP, so untrusted template markup cannot
  run script in the editor origin. The default stays the trusted-template preview.
- `image-annotate` and `watermark` refuse `data:image/svg+xml` URLs. Static `.svg` responses from
  `scripts/serve.mjs`, `scripts/serve.php` and the CMS example carry `Content-Security-Policy:
  sandbox`, so a directly opened uploaded SVG cannot run script. Deployments should also serve
  uploaded SVG from a separate origin or as an attachment; an SVG loaded through `<img>` is safe,
  but a stored SVG opened directly on the site origin is not.
- The dev static servers (`scripts/serve.mjs`, `scripts/serve.php`) and the CMS example add
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone,
  geolocation, payment and USB off), `X-Content-Type-Options: nosniff`, and a CSP that blocks
  plugins, objects and base changes while allowing the inline script and styles the examples use.

## Responsive image attributes — reviewed

`picture`, `source`, `srcset`, `sizes`, `loading` and `decoding` are allowed on images. `srcset`
is not a single URL, so it does not go through the ordinary URL check: every candidate's address
must be relative or `http(s)`, and `data:`, `javascript:` or any other scheme drops the whole
attribute. Descriptors must be a positive number with `w` or `x`, each used once, and a list over
12 candidates is refused. A `data:` image is still accepted through `src` alone, where the existing
scheme check covers it. All three sanitisers implement this — `js/aurora-sanitize.js`,
`server/render.mjs` and `sanitizer/sanitize.php` — and `test/sanitizer-parity.mjs` runs the same
corpus through the browser policy, the Node renderer and the PHP CLI, so the three cannot drift
without a failing check.

## Revisions endpoint — hardened and tested

- `revisions/index.php` supports an `authorize` callback called as
  `($action, $table, $column, $id, $pdo, $user)` before every list, get, save or remove request;
  the sixth argument is the signed-in user (or `null` when auth is off), and older five-argument
  callbacks keep working. Refusing returns `403`. `revisions/auth-example.php` shows a session and
  ownership callback that queries the content row; point `authorize` at your own policy and
  include it from `config.php`.
- With `requireAuth` (or `AURORA_REVISIONS_REQUIRE_AUTH=1`/`AURORA_AUTH_REQUIRED=1`) it requires a
  session from `server/demo-auth.php` and the per-session CSRF token on save and remove. Setting
  `ownerColumns` (for example `['articles' => 'author_id']`) also requires a session and limits
  every action to content rows whose owner column matches the signed-in user's id; the column
  name is validated as an identifier and its value is bound as a parameter.
- It checks same-origin `Origin` and `Sec-Fetch-Site` headers, requires a matching CSRF token when
  `csrfToken` / `AURORA_REVISIONS_CSRF` is set (`X-Aurora-CSRF`, `X-Revisions-CSRF` header or
  `_csrf` field), and accepts loopback clients only unless `AURORA_DEMO_ALLOW_REMOTE=1` is set. It
  runs with `AURORA_DEMO_REVISIONS=1` or the global flag. `AURORA_REVISIONS_CONFIG` selects another
  config file.
- The default SQLite store is a private per-install directory in the system temp folder (`0700`),
  and `index.php` sets the database file to `0600`. A SQLite path that resolves inside the project
  web root is refused; point `dsn` or `AURORA_DB_DSN` outside the docroot for a persistent store.
- `test/revisions-php.mjs` starts PHP with SQLite and checks the flags, CSRF, Origin, authorize
  callback, sanitisation, file mode and refusal of an in-project database.
  `test/demo-hardening.mjs` starts both PHP endpoints with auth required and checks login, logout,
  cookie flags, login rate limiting, per-session CSRF, owner isolation for documents and
  revisions, and that auth-off demo mode still works.

The old file manager backend (`filemanager/index.php`, `lib.php`) was removed with the old client;
its review points (`fm_check_type`, `fm_record_reference`, `fm_resolve`) no longer apply. File
features now use AuroraFM's `fm.php` backend, which is reviewed with its own project.

## save-php example — hardened

`examples/save-php/save.php` and `load.php` store documents outside the web root: by default in a
private per-install temp directory, or at `AURORA_SAVE_PHP_DIR` (refused if it resolves inside the
project root). Files are `0600` in a `0700` folder, so no direct URL can read a stored document.
Both endpoints require the demo flag, accept loopback clients only unless
`AURORA_DEMO_ALLOW_REMOTE=1`, check `Origin`/`Sec-Fetch-Site`, and `save.php` accepts an optional
`AURORA_SAVE_CSRF` token through `X-Aurora-CSRF` or `_csrf`. Shared guards and storage live in
`common.php`. `test/save-endpoints.mjs` covers the flags, permissions, storage refusal and CSRF
checks.

## Full-project security review — hardened

- The sanitisers (`js/aurora-sanitize.js`, `server/render.mjs`, `sanitizer/sanitize.php`) reject
  CSS `image-set()` values that can load a remote URL without `url()`. The browser and PHP
  sanitisers drop the fallback children of a kept YouTube iframe. The server sanitiser removes
  iframes by default and, with `{ allowYouTube: true }` (used by the CMS example), keeps only the
  same bare embed with fixed attributes and no children. `test/sanitize-corpus.mjs`,
  `test/sanitizer-parity.mjs` and `test/server-render.mjs` cover these rules.
- Trusted Types: destroy/restore and the print-document probe use `AuroraDocs.setHTML`, and the
  print paginator clones DOM nodes instead of reparsing HTML in the fresh print window.
  `test/trusted-types.mjs` covers restore and runs the paginator in a fresh frame under the
  enforcing policy.
- The dev servers (`scripts/serve.mjs`, `scripts/serve.php`) refuse dot files, `node_modules`,
  backslashes and NUL in path segments; the Node server resolves real paths so a symlink cannot
  escape the root. The CMS `--site` server uses the same real-path check.
- `examples/cms/server.mjs` parses multipart saves through the 5 MB streaming body cap (including
  chunked requests), sanitises HTML before every write including publish, keeps a bare YouTube
  embed accepted by the editor, and rejects symlinks outside the site folder.
  `test/cms-contract.mjs` covers these and the save-and-load round trip.
- The pull-request test job has no issues-write token. Flake tracking runs in a separate job that
  skips `pull_request` and reads the uploaded results artifact. Every workflow checkout uses
  `persist-credentials: false`; `test/workflows.mjs` checks both properties.
- DOCX, ebook and Office-paste image fetches send no cookies and accept only allowlisted image
  responses within their size caps. Ebook export applies the same type and size checks to decoded
  `data:` URLs. Link checking sends no cookies and does not retry same-origin links with GET.
  Preview ignores non-`http(s)`/relative `previewUrl` and `baseUrl` values. `test/docx.mjs`,
  `test/ebook-qa-cover.mjs`, `test/office-review.mjs`, `test/link-check.mjs` and
  `test/preview.mjs` cover these paths.
- The templates plugin keeps its documented trust boundary: set
  `pluginOptions.templates.safePreview: true` when template files come from an untrusted source.
  The default live preview expects trusted templates. `vendor/fm.php` remains a vendored
  third-party backend, reviewed with its own project.

## Follow-up security batch — hardened and documented

- **Property-aware CSS and one URL policy.** `sanitizer/rules.json` now carries a `styleValues`
  allowlist for every allowed CSS property instead of a single value deny pattern. The browser
  (`js/aurora-sanitize.js`), Node renderer (`server/render.mjs`) and PHP sanitiser
  (`sanitizer/sanitize.php`) share it and refuse CSS comments, escapes, vendor-prefixed and
  image-loading functions while keeping safe declarations. `AuroraDocs.isSafeUrl(value, opts)`,
  `isSafeUrl()` in `scripts/link-policy.mjs` and `server/render.mjs`, and the PHP URL check use one
  scheme policy; plugin preview, image and link checks use the shared browser policy.
  `test/css-sanitize.mjs`, `test/url-policy.mjs`, `test/link-policy.mjs`, `test/sanitize-rules.mjs`
  and `test/server-render.mjs` cover the shared rules.
- **Differential fuzzing.** `test/sanitize-fuzz.mjs` now fuzzes CSS mutations as well as malformed
  HTML, runs browser→Node→PHP→browser round trips, and checks idempotence and equal security
  decisions. `test/sanitizer-parity.mjs` and `test/sanitize-fuzz.mjs` fail in CI when PHP is
  missing; `.github/workflows/tests.yml` ensures `php-cli` is installed for the Chromium job.
- **Capped streaming reads and shared plugin requests.** `AuroraDocs.fetchImage()` reads the body
  stream chunk by chunk, cancels at `maxBytes` and handles a false or missing `Content-Length`.
  `AuroraDocs.request()`, `readResponse()`, `fetchText()` and `fetchJson()` share URL checks,
  cookie-free default credentials with explicit opt-in, MIME regex checks and streaming caps; the
  plugins and file-manager UI that fetch files use them. `test/capped-fetch.mjs` and
  `test/network-helper.mjs` cover the paths.
- **Server conformance.** `test/server-security.mjs` starts and checks `scripts/serve.mjs`,
  `scripts/serve.php`, the CMS `--site` server, save endpoints, revisions, forms and collaboration
  for security headers, CSP, dot-file and traversal blocking, symlink escapes, method rules and
  demo gating. The reference Node and PHP endpoints send the shared headers, including
  `JSON_CSP` (`default-src 'none'`), and `scripts/serve.php` refuses non-GET/HEAD static requests.
- **Workflow assertions.** `test/workflows.mjs` rejects untrusted `${{ }}` expressions in `run:`
  scripts, requires read-only permissions on pull-request jobs unless a write is justified in the
  workflow file, and requires pull-request jobs to reference no secrets. `size-report.yml` uses
  `github.token` for its PR checkout; `tests.yml` keeps a separate trusted flake-tracking job.
- **Plugin CSP metadata.** Every manifest plugin and module declares its extra CSP sources in the
  `csp` field. `scripts/plugin-csp.mjs` generates the table in `docs/PLUGIN-REFERENCE.md` and the
  policy in `examples/csp.html`; `test/plugin-csp.mjs` tests every distinct profile in Chromium.
- **Operator guidance.** [`SECURITY.md`](SECURITY.md) holds the vulnerability reporting policy and
  the deployment checklist (demo flags, authentication, CSRF, server sanitising, CSP and Trusted
  Types, headers, uploads, network fetches and updates). The saving guide and migration notes list
  what the sanitiser removes, with before-and-after examples.

## Deployment and verification batch — added

- **Sanitiser loss reports and policy stamp.** `AuroraDocs.sanitizeReport()`,
  `server/render.mjs` `sanitizeReport()` and PHP `aurora_sanitize_html_report()` return the cleaned
  HTML with matching counts and reasons for dropped tags, unwrapped elements, attributes, styles,
  URLs and values. `sanitizer/rules.json` carries a `version` and SHA-256 `policyHash`, generated
  into the browser and PHP policies; Node exports `POLICY_VERSION` and `POLICY_HASH`. Editor option
  `warnSanitizeLoss` emits `sanitizeloss` and shows an opt-in notice when content is removed, and
  `editor.sanitizeReport()` returns the report for that editor. Reference save sidecars store
  `policyVersion` and `policyHash`; `scripts/sanitize-migrate.mjs --check|--write` lists or
  re-sanitises saved documents and sidecars. `test/sanitize-report.mjs` and
  `test/sanitize-migrate.mjs` cover the paths.
- **Production-shaped backend example.** `examples/production-backend/` contains Node and PHP
  servers for saves, revisions, form submissions and uploads with fixture session accounts,
  per-document ownership and role checks, CSRF tokens, Origin and `Sec-Fetch-Site` checks,
  per-IP rate limits, private storage, upload type and magic-byte checks, safe SVG response
  headers and the shared security headers. `test/production-backend.mjs` checks both servers, and
  the deployment checklist points to the folder as a starting shape, not a finished product.
- **Deployment preflight and endpoint contract runner.** `scripts/security-preflight.mjs` checks
  a live site's HTTPS status, headers, CSP, cookie flags, dangerous methods, demo gates, dot-file
  and traversal blocking, upload response types and endpoint body caps. `scripts/endpoint-contract.mjs`
  runs save, revisions and forms contract checks against a host's own routes, including version
  conflicts, checksums, sidecar fields, markup profiles, CSRF, Origin, body caps and duplicate
  handling. `test/security-preflight.mjs` and `test/endpoint-contract.mjs` cover both tools against
  compliant and deliberately failing servers.
- **Safe server-side fetch.** `server/safe-fetch.mjs` and `server/safe-fetch.php` require a host
  allowlist, allow only `http` and `https` without URL credentials, reject private, loopback,
  link-local, metadata and reserved IPv4/IPv6 ranges after DNS lookup, pin the resolved address,
  revalidate each redirect, cap redirects, bytes and time, check MIME types, and strip cookies and
  credential headers. The PHP helper needs curl. `test/safe-fetch.mjs` covers both helpers and
  their address rules.
- **CMS metadata helpers.** `scripts/cms-meta.mjs` and `examples/cms/cms-meta.php` validate and
  normalise `cms.*` metadata fields and provide safe HTML, attribute, URL and JSON-LD encoders plus
  a metadata head renderer. They close the gap where the body sanitiser does not clean metadata.
  `test/cms-meta.mjs` checks Node/PHP parity and hostile inputs.
- **CSP drift and full Trusted Types coverage.** `test/plugin-csp-drift.mjs` loads every manifest
  plugin and module demo under the policy from its own `csp` metadata and fails on an undeclared
  host, scheme or CSP violation. `test/trusted-types-full.mjs` runs the edit, save, preview, print,
  plugin and restore paths under `require-trusted-types-for 'script'` and `trusted-types auroradocs`.
  The `auroradocs` policy allows `createHTML` and `createScriptURL` for lazy plugin chunks; the
  affected plugins use `AuroraDocs.html()` or `AuroraDocs.setHTML()`.
- **Scheduled deep fuzzing.** `.github/workflows/fuzz.yml` runs larger HTML, CSS and URL batches on
  a weekly schedule with a saved corpus in `test/fuzz-corpus/` and failing cases uploaded as an
  artifact. `test/url-fuzz.mjs` compares the shared, browser, Node and PHP URL decisions on
  generated addresses. `AURORA_FUZZ_SEED`, `AURORA_FUZZ_SAVED_DIR` and `AURORA_FUZZ_FAILURE_DIR`
  control the seed and replay or archive paths.
