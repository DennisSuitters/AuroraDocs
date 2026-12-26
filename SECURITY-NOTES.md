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

The save endpoint is still a demo: it has no authentication or authorisation, and it writes into
`filemanager/saved/`. `ALLOWED_ORIGIN` and `AURORA_SAVE_CSRF` add origin and token checks, but they
are not a substitute for your session and ownership layer. Copy the sanitising step into your own
endpoint before exposing it.

The demo endpoints run only when the operator opts in: `filemanager/save.php`,
`examples/save-endpoint/server.mjs`, `revisions/index.php`, `examples/save-php/save.php` and
`examples/save-php/load.php` answer `403` unless the server was started with
`AURORA_DEMO_ENABLED=1`; `examples/forms-endpoint/server.mjs` needs `AURORA_FORMS_ENABLED=1`.
Copying a folder onto a web server therefore does not publish an open write endpoint by accident.
`AURORA_FORMS_CSRF` and `_idempotency` guard repeated or forged form posts, but a real receiver
still needs its own authorisation and duplicate store.

`test/save-endpoints.mjs` checks both save-endpoint states (refusal without the variable,
sanitising with it, and the save-php example endpoints), and `test/forms-endpoint.mjs` does the
same for the forms receiver.

## Client review points — hardened

- The context menu's **Open link** entry in `js/aurora-ui.js` now checks the link address before
  calling `window.open()`. Relative links and `http(s)`, `mailto`, `tel` and `sms` addresses pass;
  `javascript:`, `vbscript:`, `data:`, `file:`, `blob:` and unknown schemes do not open even if a
  plugin or host changed the `href` after the last sanitise.
- The collaboration plugin (`plugins/collab/aurora-collab.js`) validates a peer's presence colour
  as a 3- or 6-digit hex value (falling back to `#4f46e5`) before writing it into `style.background`,
  and ignores a peer offset that is not a finite number. A hostile peer can no longer inject CSS
  or provoke a bad range lookup through presence messages.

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

## Other PHP review points (not yet verified by running PHP)

- The old file manager backend (`filemanager/index.php`, `lib.php`) was removed with the old
  client; its review points (`fm_check_type`, `fm_record_reference`, `fm_resolve`) no longer apply.
  File features now use AuroraFM's `fm.php` backend, which is reviewed with its own project.
- `revisions/index.php` has not been reviewed for authentication, object ownership (IDOR) or
  CSRF. It is a demo that trusts the row id, table and column sent by the client, subject to
  `revisions/config.php`. It is disabled unless `AURORA_DEMO_ENABLED=1`, which is a guard against
  accidents, not a security control: do not expose it without a session check and a CSRF token.
  Its default SQLite file now lives in the system temp folder, outside the web root. For a
  persistent store, point `dsn` or `AURORA_DB_DSN` at a path outside the docroot; never place the
  database inside the served tree.
