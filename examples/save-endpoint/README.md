# Saving content: a reference endpoint

The editor sanitises in the browser, but a direct POST never goes through the browser.
Whatever receives saved HTML has to sanitise it again. This folder is a working example
of doing that in Node, next to the PHP one in `filemanager/save.php`.

The endpoint imports `jsdom`, which is not a runtime dependency of the editor. In a clone of this
repository `npm install` already provides it; if you copy the endpoint into your own project, run
`npm install jsdom` first, or Node stops with `ERR_MODULE_NOT_FOUND`.

```bash
node examples/save-endpoint/server.mjs            # http://127.0.0.1:8099
PORT=8099 AURORA_SAVE_DIR=/var/lib/pages node examples/save-endpoint/server.mjs
```

Point the editor at it:

```js
AuroraDocs.create('#editor', { save: { url: 'http://127.0.0.1:8099/save' } });
```

The endpoint:

1. accepts `POST` with `multipart/form-data` (`content`, `id`) — what `editor.save()` sends;
2. runs `js/auroradocs.js` + `js/aurora-sanitize.js` in a jsdom window, so it uses the same
   allowlist (`sanitizer/rules.json`) and the same code as the browser;
3. writes the cleaned HTML to `AURORA_SAVE_DIR/<id>.html` and returns JSON.

Replace step 3 with your own storage. Keep step 2. For PHP, `sanitizer/sanitize.php` is the
equivalent: `require` it and call `aurora_sanitize_html($content)`.

`test/save-endpoints.mjs` posts the payloads that used to bypass the demo's regex step
(`<img/src=x/onerror=…>`, unquoted and space-prefixed `javascript:` links) to both endpoints
and fails if any of them survives.
