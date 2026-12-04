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

The endpoint is still a demo: it has no authentication, no authorisation and no CSRF
protection, and it writes into `filemanager/saved/`. Put it behind your session layer, or
copy the sanitising step into your own endpoint, before exposing it.

Neither demo endpoint runs at all unless the operator opts in: both `filemanager/save.php` and
`revisions/index.php` answer `403` unless the server was started with `AURORA_DEMO_ENABLED=1`.
Copying the folder onto a web server therefore does not publish an open write endpoint by
accident. `test/save-endpoints.mjs` checks both states: the refusal without the variable, and
the sanitising behaviour with it.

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
  Its SQLite default file also sits under the web root; move it outside, or point `dsn` at a
  database that is not served.
