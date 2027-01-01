# Security policy and deployment

How to report a vulnerability in AuroraDocs, and the checks to complete before an editor, a saved
document or a demo endpoint is exposed to other people.

## Supported versions

Security fixes apply to the current 1.0.x release. Older snapshots, unpublished edits and local
forks are not supported; update to the latest release before reporting.

## Reporting a vulnerability

Report a suspected vulnerability through a private GitHub security advisory for this repository.
If that channel is not open, contact the maintainer privately through the repository host before
writing anywhere public.

A useful report includes the affected file and version, a minimal input or request, the expected
and actual result, and the impact you believe it has. Do not include real credentials, private
content or third-party personal data.

Do not open a public issue for an unpatched vulnerability. Keep the details private until a fix is
released and you have had a chance to confirm it.

This project has no bug bounty programme. Reports are acknowledged and reviewed on a best-effort
basis; a fix, credit and a release note are at the maintainer's discretion.

## Scope

In scope:

- The editor core, plugins, adapters and service worker in this repository.
- The browser, Node and PHP sanitisers and the shared policy in `sanitizer/rules.json`.
- The reference servers and endpoints under `scripts/`, `examples/`, `filemanager/` and
  `revisions/`.
- The bundled build scripts and GitHub workflows.

Out of scope:

- A hosted site that embeds or configures the editor, unless the fault is in the repository code.
- Third-party software in `vendor/`, including the AuroraFM backend, reviewed with its own project.
- Missing hardening on a deliberately local demo when its demo gate and loopback default are kept.
- Reports that depend on a page loading unrelated malicious script or on a compromised server.

This policy is for defensible reports, not a promise that every input is safe in every browser.
The editor is a client-side tool: server-side authorisation and sanitising remain the host's job.

## Deployment checklist

Complete every item that applies before untrusted writers or visitors reach the deployment.

### Keep demo endpoints closed

- Do not set `AURORA_DEMO_ENABLED=1` or any per-demo `AURORA_DEMO_*` flag in production. The demo
  endpoints answer `403` without their flag; keep them that way or remove the files.
- Do not set `AURORA_DEMO_ALLOW_REMOTE=1` unless a reviewed local demonstration needs it. The Node
  and PHP demo servers bind loopback and refuse non-loopback clients and hosts by default.
- Replace the demo save, revisions, forms, collaboration, CMS and upload endpoints with your own
  application routes. The shipped ones show the contract; they are not a complete application.
- The PHP demo save and revision endpoints have an opt-in session layer in
  `server/demo-auth.php`: set `AURORA_SAVE_REQUIRE_AUTH=1` and `AURORA_REVISIONS_REQUIRE_AUTH=1`
  with `AURORA_AUTH_CONFIG` or `AURORA_AUTH_USERS` to require login, a per-session CSRF token and
  owner isolation. The layer is still a demo; do not run an auth-off demo on a reachable address.
- Start from [`examples/production-backend/`](examples/production-backend/) when you need a fuller
  shape. Its Node and PHP servers show session login, per-document ownership and role checks, CSRF
  tokens, Origin checks, rate limits, private storage and uploads, but use fixture accounts and a
  file store. Replace both with your identity provider and database.
- Serve uploaded files from a separate origin or as an attachment. A stored SVG opened directly on
  the site origin can run script; static SVG responses from the shipped servers carry a sandbox CSP.

### Authenticate and authorise every write

- Require a real signed-in session and a per-document ownership or role check before a save,
  revision, upload, publish, form submission or delete. A shared token is only a stopgap.
  `filemanager/save.php` stores documents under `saved/<owner>/` when auth is required;
  `revisions/index.php` accepts an `ownerColumns` map and passes the signed-in user to its
  `authorize` callback as its sixth argument.
- Run `node scripts/endpoint-contract.mjs` against your own routes after a change. With
  `--save-url`, `--revisions-url` and `--forms-url` it checks version conflicts, checksums, sidecar
  fields, markup profiles, CSRF and Origin refusal, body caps and form duplicate handling. Pass
  `--base`, `--csrf`, `--origin` and repeatable `--auth` headers as needed.
- Keep the session cookie `HttpOnly`, `Secure` and `SameSite=Lax` or stricter where possible.
- Check a present `Origin` against the allowed origin, refuse cross-site `Sec-Fetch-Site`, and use a
  CSRF token (`AURORA_SAVE_CSRF`, `AURORA_REVISIONS_CSRF`, `AURORA_FORMS_CSRF` or your own) on state
  changes. The shipped endpoints accept `X-Aurora-CSRF` or `_csrf`.
- Allow-list document and upload ids; they become file names or storage keys. Reject traversal,
  backslashes, NUL and unexpected extensions.
- Keep saved files and databases outside the web root, with private directory and file modes.
- Cap request bodies and streamed reads before parsing or buffering. The reference CMS caps saves at
  5 MB and the save endpoints at 2 MB; set limits that fit your deployment.

### Sanitise on the server before storing or serving

- Treat the browser sanitiser as a user-interface guard, not the security boundary. Run
  `aurora_sanitize_html()` in PHP or `sanitize()` from `server/render.mjs` in Node on every path
  that stores or serves HTML, including imports, migrations, publish jobs and API writes.
- Do not replace the sanitiser with a regular expression or widen it casually. When trusted markup
  needs another tag, attribute or style, add it through the documented `addTags`, `addAttrs` or
  `addStyles` options and test the result.
- Review what the sanitiser drops before migrating existing content; see
  [what the sanitiser removes](docs/SAVE-ENDPOINTS.md#what-the-sanitiser-removes). Use
  `AuroraDocs.sanitizeReport()`, `sanitizeReport()` in `server/render.mjs` or
  `aurora_sanitize_html_report()` in PHP to get the same counts and reasons before a change. The
  opt-in editor option `warnSanitizeLoss: true` emits `sanitizeloss` when load, save or
  `sanitize()` drops content.
- Saved sidecars record `policyVersion` and `policyHash`. After a policy change, run
  `node scripts/sanitize-migrate.mjs --check <save-dir>` to list documents that need an update and
  `--write` to re-sanitise and rewrite them atomically. `--force` handles a sidecar checksum
  mismatch, and `--json` gives a machine-readable report.
- Render stored documents with `AuroraDocs.render()` or `server/render.mjs` when a full editor is
  not needed, and keep the saved markup profile beside the HTML.
- Validate and encode `cms.*` metadata (slugs, titles, URLs, tags, taxonomy terms, dates, ids and
  workflow fields) before storing or printing it. The body sanitiser does not clean `cms.*` data.
  `scripts/cms-meta.mjs` and `examples/cms/cms-meta.php` provide matching validators and
  `encodeHtml`, `encodeAttr`, `encodeUrl`, `encodeJsonLd` and `renderMetaHead` helpers; see
  [the CMS guide](docs/CMS.md#validate-and-print-page-metadata).

### Set the response headers and a Content Security Policy

- Serve the site over HTTPS and send `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, and
  `frame-ancestors` where framing is not required.
- Start from the base CSP in the guide and add only the sources the plugins you load declare in
  [`plugins/manifest.json`](plugins/manifest.json); the generated table is in the
  [plugin reference](docs/PLUGIN-REFERENCE.md#plugin-content-security-policy). Run
  `node scripts/plugin-csp.mjs --check` after changing the loaded plugin set.
- Run `test/plugin-csp-drift.mjs` after a plugin change. It loads every manifest plugin and module
  demo under the policy built from its own `csp` field and fails on an undeclared host, scheme or
  CSP violation.
- Prefer `script-src 'self'` with no `'unsafe-eval'` or remote scripts. Allow `'unsafe-inline'` in
  `style-src` only when saved inline styles or the print and preview documents need it.
- When the host enforces Trusted Types, include `trusted-types auroradocs` with
  `require-trusted-types-for 'script'`. The editor does not sanitise through this policy; sanitise
  untrusted content first. The policy allows `createHTML` for HTML writes and `createScriptURL` for
  lazy plugin chunks. `test/trusted-types-full.mjs` runs the main edit, save, preview, print, plugin
  and restore paths under enforcement.
- Do not put `data:` in `script-src` or `object-src`, and keep `object-src 'none'` and
  `base-uri 'none'` unless you have a reviewed reason to change them.
- For user-uploaded or generated HTML previews, isolate the document in a sandboxed frame or a
  separate origin with its own restrictive policy.

### Keep private pages out of the offline cache

- If you register `sw/aurora-offline-sw.js`, send `Cache-Control: no-store` or `private` on every
  private HTML page and API response. The worker caches same-origin static assets and cacheable
  HTML navigations. It skips requests with `Authorization` or `cache: 'no-store'`, responses with
  `Cache-Control: no-store`/`private`, `Set-Cookie`, `WWW-Authenticate`, or a `Vary` of `*`,
  `Cookie` or `Authorization`, and API or other dynamic non-navigation GETs. A private HTML page
  without those headers can still be stored for offline use.
- Do not register the worker on shared devices when private pages must not remain in browser
  storage; clear site data when the session ends.

### Guard outbound fetches and stored content

- Keep plugin and server requests cookie-free unless a feature explicitly needs same-origin cookies.
  The shared `AuroraDocs.request()`, `fetchJson()`, `fetchText()` and `fetchImage()` helpers omit
  credentials by default, enforce allowed MIME types and stream size caps, and validate URLs.
- Do not let an untrusted URL choose a server-side fetch target. Restrict allowed hosts and schemes
  in your own proxy; the shared URL policy blocks script schemes, `data:` for ordinary links and
  backslash escapes, not server-side request forgery.
- Use `fetchSafe()` from `server/safe-fetch.mjs` or `aurora_safe_fetch()` from
  `server/safe-fetch.php` for server-side fetches of untrusted addresses. Both require an
  `allowedHosts` list, allow only `http` and `https` without URL credentials, reject private,
  loopback, link-local, metadata and reserved addresses after DNS lookup, pin the resolved address,
  revalidate every redirect, and cap redirects, response bytes, MIME types and time. Cookies and
  credential headers are stripped. The PHP helper needs the curl extension.
- Keep the shared and server sanitisers, `scripts/serve.mjs`, `scripts/serve.php`, the CMS example
  and the proxy in step with `test/server-security.mjs`, `test/sanitizer-parity.mjs`,
  `test/sanitize-fuzz.mjs`, `test/safe-fetch.mjs` and `test/cms-meta.mjs`.
- Enable the response headers shared by `scripts/security-headers.mjs` and `scripts/serve.php`.
  Dot files, `node_modules` and symlinks outside the served root must stay blocked.

### Check the live deployment before launch

- Run `node scripts/security-preflight.mjs --base https://your.site/` against the deployed site.
  It checks HTTPS, required headers and CSP directives, cookie flags, dangerous methods, demo
  endpoint gates, dot-file and traversal blocking, upload response types and endpoint body caps.
  Add `--save-url`, `--forms-url`, `--revisions-url` and `--upload-url` for those checks;
  `--json` prints a machine-readable report and `--strict` treats warnings as failures.
- Run `node scripts/endpoint-contract.mjs --base https://your.site/` with your `--save-url`,
  `--revisions-url` and `--forms-url` before launch and after route changes.
- Fix every failure before opening the site to untrusted writers or visitors, then run the same
  commands again.

### Keep dependencies and operations current

- Run `npm ci`, `npm run check` and the browser suite on every change. Pin GitHub Actions to commit
  SHA values and keep Dependabot or an equivalent update process enabled.
- The weekly `.github/workflows/fuzz.yml` workflow runs a deeper HTML, CSS and URL fuzz batch with
  a saved corpus in `test/fuzz-corpus/`. `AURORA_FUZZ_SEED`, `AURORA_FUZZ_SAVED_DIR` and
  `AURORA_FUZZ_FAILURE_DIR` choose the seed and where saved or failing cases go; failures upload as
  an artifact.
- Review security advisories for the browser, Node, PHP, Playwright and minifier versions in use.
- Back up saved documents and revisions, restrict access to logs that may contain document content,
  and keep an incident contact and rollback path for the deployment.
- Recheck this list after adding a plugin, a new endpoint, a new upload type or a new host name.
