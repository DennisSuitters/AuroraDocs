# Saving content: a complete PHP example

`docs/SAVE-ENDPOINTS.md` shows the PHP pieces; this folder is the whole thing, runnable. The page
edits text, `save.php` sanitises and stores it, and `load.php` restores it on reload.

## Run it

From the project root, with the built editor (`npm run build`) already in `dist/`:

```bash
AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080
# then open http://127.0.0.1:8080/examples/save-php/
```

The built-in server serves the static page, `dist/auroradocs.min.js`, the icons and the language
files from the project root. No database and no `npm install` are needed. Both endpoints answer
`403` unless the server runs with `AURORA_DEMO_ENABLED=1`, so copying this folder to a web server
does not publish an open save or read endpoint.

## What each file does

| File | Role |
|---|---|
| `index.html` | Creates the editor with `save: { url: 'save.php' }` and loads `load.php?id=save-php-demo` before the first render. |
| `save.php` | Accepts `multipart/form-data` (the editor's request) or JSON with `content` and `id`; runs `aurora_sanitize_html()`; writes `data/<id>.html`. |
| `load.php` | `GET ?id=` returns `{ ok, id, html, updated }`, or a JSON 404. |
| `data/` | Runtime storage, ignored by git. Created with `0700` on the first save. |

Both endpoints answer only `POST`/`GET` respectively (`405` otherwise), require
`AURORA_DEMO_ENABLED=1`, validate the id against
`^[A-Za-z0-9_-]{1,64}$`, cap the body at 2 MB (`413`), and send `application/json`,
`X-Content-Type-Options: nosniff` and `Cache-Control: no-store`. Nothing from the request is echoed
in an error, and the store uses a lock plus a temp-file rename so a reader never sees half a
document.

## What it deliberately leaves out

This is a demo, not a deployment:

- **No authentication or authorisation.** Anyone who can reach the endpoint can save under any id.
  Add the session check your application already uses before calling the store.
- **No CSRF protection.** A real form needs a token; the editor's `save.url` request carries the
  browser's cookies (`credentials: 'same-origin'`), so an authenticated endpoint must verify a
  token or a same-origin header.
- **One flat folder of files**, with no versions, search or backup. Use a database and keep
  versions there.
- **`data/` sits under the web root.** It must not be served directly; this example's only read
  path is `load.php`. Move storage above the docroot in production.

Keep the sanitising step wherever the content goes. It is the same allowlist the browser uses
(`sanitizer/rules.json`), which is why a direct POST cannot slip `<script>` or `onerror` past it.
