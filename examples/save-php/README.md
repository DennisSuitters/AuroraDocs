# Saving content: a complete PHP example

`docs/SAVE-ENDPOINTS.md` shows the PHP pieces; this folder is the whole thing, runnable. The page
edits text, `save.php` sanitises and stores it, and `load.php` restores it on reload.

## Run it

From the project root, with the built editor (`npm run build`) already in `dist/`:

```bash
AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080
# or enable only this example:
AURORA_DEMO_SAVE_PHP=1 php -S 127.0.0.1:8080
# then open http://127.0.0.1:8080/examples/save-php/
```

The built-in server serves the static page, `dist/auroradocs.min.js`, the icons and the language
files from the project root. No database and no `npm install` are needed. Both endpoints answer
`403` unless the server runs with `AURORA_DEMO_ENABLED=1` or `AURORA_DEMO_SAVE_PHP=1`, so copying
this folder to a web server does not publish an open save or read endpoint.

## What each file does

| File | Role |
|---|---|
| `index.html` | Creates the editor with `save: { url: 'save.php' }` and loads `load.php?id=save-php-demo` before the first render. |
| `save.php` | Accepts `multipart/form-data` (the editor's request) or JSON with `content` and `id`; runs `aurora_sanitize_html()`; writes `<storage>/<id>.html`. |
| `load.php` | `GET ?id=` returns `{ ok, id, html, updated }`, or a JSON 404. |
| `common.php` | Shared demo/loopback/Origin/CSRF guards, JSON responses and the atomic store used by both endpoints. Direct requests answer `404`. |

Storage is outside the web root. By default both endpoints use a private folder in the system temp
directory, `aurora-save-php-<12 hex hash of this folder>`, created with `0700`. Set
`AURORA_SAVE_PHP_DIR` to an absolute path outside the project root to use another directory; a path
inside the project is refused with a configuration error. The folder is `0700`; its lock, temp and
stored files are `0600`.

Both endpoints answer only `POST`/`GET` respectively (`405` otherwise), require
`AURORA_DEMO_ENABLED=1` or `AURORA_DEMO_SAVE_PHP=1`, accept loopback clients only unless
`AURORA_DEMO_ALLOW_REMOTE=1` is set, validate the id against
`^[A-Za-z0-9_-]{1,64}$`, cap the body at 2 MB (`413`), and send `application/json`,
`X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. Nothing from the request is echoed
in an error, and the store uses a lock plus a temp-file rename so a reader never sees half a
document.

`save.php` also checks the request origin: a present `Origin` must match `ALLOWED_ORIGIN` or the
server's own scheme and `Host`, and `Sec-Fetch-Site: cross-site` is refused when `Origin` is
missing. Set `AURORA_SAVE_CSRF` to a secret to require `X-Aurora-CSRF` or a `_csrf` form field.
`load.php` checks the origin but needs no CSRF token.

## What it deliberately leaves out

This is a demo, not a deployment:

- **No authentication or authorisation.** Anyone who can reach the endpoint can save under any id.
  Add the session check your application already uses before calling the store.
- **No complete CSRF protection.** The optional token and origin check help, but a real
  authenticated endpoint must verify its own session token or same-origin header as well.
- **One flat folder of files**, with no versions, search or backup. Use a database and keep
  versions there.
- **Production storage placement.** The example keeps data outside the project root; a real
  deployment should still use its own approved storage location and permissions.

Keep the sanitising step wherever the content goes. It is the same allowlist the browser uses
(`sanitizer/rules.json`), which is why a direct POST cannot slip `<script>` or `onerror` past it.
