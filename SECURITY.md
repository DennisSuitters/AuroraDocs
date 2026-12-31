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
- Serve uploaded files from a separate origin or as an attachment. A stored SVG opened directly on
  the site origin can run script; static SVG responses from the shipped servers carry a sandbox CSP.

### Authenticate and authorise every write

- Require a real signed-in session and a per-document ownership or role check before a save,
  revision, upload, publish, form submission or delete. A shared token is only a stopgap.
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
  [what the sanitiser removes](docs/SAVE-ENDPOINTS.md#what-the-sanitiser-removes).
- Render stored documents with `AuroraDocs.render()` or `server/render.mjs` when a full editor is
  not needed, and keep the saved markup profile beside the HTML.
- Escape or validate CMS metadata (slugs, URLs, titles, taxonomy terms) on output as well; the body
  sanitiser does not clean `cms.*` data.

### Set the response headers and a Content Security Policy

- Serve the site over HTTPS and send `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`, and
  `frame-ancestors` where framing is not required.
- Start from the base CSP in the guide and add only the sources the plugins you load declare in
  [`plugins/manifest.json`](plugins/manifest.json); the generated table is in the
  [plugin reference](docs/PLUGIN-REFERENCE.md#plugin-content-security-policy). Run
  `node scripts/plugin-csp.mjs --check` after changing the loaded plugin set.
- Prefer `script-src 'self'` with no `'unsafe-eval'` or remote scripts. Allow `'unsafe-inline'` in
  `style-src` only when saved inline styles or the print and preview documents need it.
- When the host enforces Trusted Types, include `trusted-types auroradocs` with
  `require-trusted-types-for 'script'`. The editor does not sanitise through this policy; sanitise
  untrusted content first.
- Do not put `data:` in `script-src` or `object-src`, and keep `object-src 'none'` and
  `base-uri 'none'` unless you have a reviewed reason to change them.
- For user-uploaded or generated HTML previews, isolate the document in a sandboxed frame or a
  separate origin with its own restrictive policy.

### Guard outbound fetches and stored content

- Keep plugin and server requests cookie-free unless a feature explicitly needs same-origin cookies.
  The shared `AuroraDocs.request()`, `fetchJson()`, `fetchText()` and `fetchImage()` helpers omit
  credentials by default, enforce allowed MIME types and stream size caps, and validate URLs.
- Do not let an untrusted URL choose a server-side fetch target. Restrict allowed hosts and schemes
  in your own proxy; the shared URL policy blocks script schemes, `data:` for ordinary links and
  backslash escapes, not server-side request forgery.
- Keep the shared and server sanitisers, `scripts/serve.mjs`, `scripts/serve.php`, the CMS example
  and the proxy in step with `test/server-security.mjs`, `test/sanitizer-parity.mjs` and
  `test/sanitize-fuzz.mjs`.
- Enable the response headers shared by `scripts/security-headers.mjs` and `scripts/serve.php`.
  Dot files, `node_modules` and symlinks outside the served root must stay blocked.

### Keep dependencies and operations current

- Run `npm ci`, `npm run check` and the browser suite on every change. Pin GitHub Actions to commit
  SHA values and keep Dependabot or an equivalent update process enabled.
- Review security advisories for the browser, Node, PHP, Playwright and minifier versions in use.
- Back up saved documents and revisions, restrict access to logs that may contain document content,
  and keep an incident contact and rollback path for the deployment.
- Recheck this list after adding a plugin, a new endpoint, a new upload type or a new host name.
