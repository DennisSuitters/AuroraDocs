# Changelog

All notable changes to AuroraDocs. The version number is in `package.json`, `VERSION` and `AuroraDocs.VERSION`.

## 1.0.3 (2027-01-01)

Patch follow-up for 1.0.2: safer offline caching, tighter responsive and touch accessibility, a cleaner template email export, complete offline API types and a stable browser suite.

### Changes
- The offline service worker (`sw/aurora-offline-sw.js`, cache version `auroradocs-offline-v5`) skips private requests and responses. It does not cache requests with `Authorization` or `cache: 'no-store'`, responses marked `Cache-Control: no-store` or `private` (or carrying `Set-Cookie`, `WWW-Authenticate` or a `Vary` of `*`, `Cookie` or `Authorization`), or API and other dynamic non-navigation GETs. `SECURITY.md` and `docs/PLUGIN-REFERENCE.md` document the headers a private page must send, and `test/sw-cache.mjs` covers the policy.
- Demo authentication stores saved files under a SHA-256 hash of the signed-in user's `id` in `filemanager/save.php`, and the collaboration example rejects non-GET `/health` requests. `SECURITY-NOTES.md` and `docs/SAVE-ENDPOINTS.md` describe the owner key.

### Fixes
- The find bar label and buttons use the theme text colour and the search placeholder uses the muted colour, with contrast checks for the search and status controls in the light, dark and high-contrast themes in `test/contrast2.mjs`.
- Responsive and accessibility fixes: dialogs fit short screens, search and menu touch targets are larger, capped side toolbars scroll instead of folding commands into More, bottom popovers stay above the toolbar edge, generated table wrappers are keyboard focusable, closed documentation menus stay hidden, long words wrap, and dark-theme host links keep their contrast.
- Template email export strips column-resize handles and editor-only `[data-aurora-ui]` nodes before restyling the message, so exported email HTML carries no editor chrome.

### Updates
- `index.d.ts` declares the offline plugin's `conflictInfo()`, `attempts()`, `outbox()`, `storageInfo()` and `registerBackgroundSync()` members, adds `'quota'` and `'evicted'` to `status()` and accepts `'merge'` in `resolveSync()`. `test/plugin-api-types.mjs` keeps the declarations and runtime API in step.
- Browser checks handle narrow toolbars that fold commands into More, wait for the ribbon theme transition before axe scans, add the freshness test paragraph to the newest changelog release, and allow 250 s for `test/docs-site.mjs`. Size records follow the template fix and the split changelog index page.
- Version bumped to 1.0.3, with rebuilt dist files, registry, generated wiki and HTML docs, builder, size records, hashes and SBOM.

## 1.0.2 (2026-12-31)

Follow-up batch for 1.0.1: endpoint and collaboration hardening, reusable backend adapters, a plugin permission model, offline sync, server export, a Python sanitiser, more languages with right-to-left support, accessibility and browser coverage, large-document performance guards and release supply-chain checks.

### Changes
- The toolbar has a cleaner, lighter look: white surfaces in the light theme, 32 px rounded controls, accent-tinted hover and active states, soft separators, field-like font, size and style selectors with a down arrow on the right, and modern popovers with rounded items. Dropdown buttons show their open state, and the More overflow menu shows each folded command with its icon, shortcut, disabled state and active state. Folded controls, groups and separators now leave the layout, so the More menu works on narrow screens and text menu bars.
- The demo endpoints can now require a session. `server/demo-auth.php` adds login, logout, session and CSRF endpoints with hashed passwords, session regeneration, `HttpOnly`/`SameSite=Lax`/`Secure` cookies and a login rate limit. `filemanager/save.php` accepts `AURORA_SAVE_REQUIRE_AUTH=1`, requires the session CSRF token on writes and stores documents under `saved/<owner>/`, refusing reads and overwrites of another owner's document. `revisions/index.php` accepts `AURORA_REVISIONS_REQUIRE_AUTH=1`, checks the session CSRF token on save and remove, passes the signed-in user as a sixth `authorize` argument and supports `ownerColumns` for per-table ownership. The auth-off demo gate and all existing behaviour stay.
- Reusable backend adapters in `server/aurora-backend.mjs` and `server/aurora-backend.php` give any Node or PHP host the save, revision, form and upload routes with the shared server sanitiser, checksums, ETag/If-Match/If-None-Match preconditions, atomic sidecars, body caps, Origin and CSRF hooks, rate-limit and ownership callbacks, private storage and upload type checks. `examples/backend-adapter/` shows a minimal Node server and PHP router mount, and `docs/SAVE-ENDPOINTS.md` documents the options and callbacks.
- The collaboration reference server (`examples/collab-endpoint/server.mjs`) gains login and session auth, Bearer and WebSocket subprotocol tokens, per-account room allow lists, durable sanitised snapshot storage with `baseRev` conflict replies, logout and session routes, snapshot rate limits and storage status in `/health`. Demo mode without auth matches the earlier relay. `test/collab-server.mjs` covers the paths.
- The offline plugin stores queued saves in an IndexedDB v3 outbox, checks `navigator.storage.estimate()` and evicts other drafts to stay under a configurable `quotaShare`, handles quota errors and reports `storageInfo()`. Retries use backoff with an attempt cap, conflicts carry `conflictInfo()` and `conflictStrategy`, and `resolveSync()` accepts `'merge'` beside `'local'` and `'server'`. With a supporting service worker, the plugin registers Background Sync (`aurora-offline-sync`) and `sw/aurora-offline-sw.js` sends the outbox entries, keeps failures for retry and reports back to open pages. `test/offline-v2.mjs` covers quota, retry, conflict and worker paths.
- Plugins now declare their capabilities in the manifest `permissions` field (`network`, `storage`, `clipboard`, `download`, `media`, `serviceWorker`, `notifications`, `geolocation`). Every shipped entry declares its permissions, `scripts/plugin-permissions.mjs --check` compares declarations with the source (including lazy chunks) and checks network sources against the entry's CSP, and the registry, plugin reference and CSP example carry the metadata. `docs/PLUGINS.md` explains that this is a build-time audit and CSP contract, not a runtime sandbox.
- `sanitizer/sanitize.py` adds a pure Python 3 runtime driven by `sanitizer/rules.json`: `sanitize_html()`, `sanitize_report()`, `policy_info()`, URL and CSS checks, markup profiles and a JSON stdin/stdout CLI. `test/python-sanitize.mjs` checks HTML, CSS, URL and report parity with `server/render.mjs` and `sanitizer/sanitize.php`, and documents the deliberate differences.
- `server/export.mjs` adds server-side DOCX, EPUB, ODT and email HTML export with Node built-ins only, using `server/render.mjs` for sanitising and a deterministic ZIP writer (stored `mimetype` first for EPUB and ODT, fixed timestamps, embedded `data:` or supplied assets). `examples/server-export.mjs` is a small CLI. `test/server-export.mjs` validates the archives, XML, sanitising, determinism and browser parity, and `docs/SAVE-ENDPOINTS.md` documents the mapping and limits.
- Spanish (`lang/es.json`) and Arabic (`lang/ar.json`) join the interface languages. The new `direction` option is `null` by default and follows `lang`, so right-to-left languages (`ar`, `he`, `fa`, `ur` and base tags such as `ar-EG`) set `dir="rtl"` on the editor root and copy it to dialogs, menus, popovers and side panels; an explicit direction wins. Localized quick-start pages cover Spanish (`quickstart-es.html`) and Arabic (`quickstart-ar.html`), and `docs/TRANSLATING.md` describes both.
- Release supply chain: `scripts/sbom.mjs` generates a deterministic CycloneDX SBOM (`auroradocs-sbom.cdx.json`, `--check` keeps it current), `scripts/changelog-check.mjs` validates release sections, versions and tags, and `scripts/verify-tag.mjs` checks an annotated tag, its version and its signature state. The release workflow runs the changelog and SBOM checks before publishing and uploads the SBOM as an artifact; `docs/DEVELOPING.md` documents signed tags and the commands.

### Fixes
- Documentation now builds as GitHub Wiki Markdown pages in `wiki/` with `_Sidebar.md`, `_Footer.md`, copied images and a page per plugin; each plugin's live example moves to a standalone page under `examples/plugins/<name>.html` with a browser index. The legacy HTML documentation site stays available through `npm run docs:html` for the example pages and browser tests. `test/wiki-docs.mjs` runs the wiki build and checks every page, internal link, anchor, copied image and live plugin example page, and is part of `npm run check` and `test/run-all.sh`.
- The manual screen-reader pass fixed keyboard and dialog issues: popover menus now move with Arrow keys, Home and End and wrap at the ends, and a nested menu role inside a popover no longer makes Orca announce "menu" twice. Initial dialog focus goes to the first body control (the Link dialog puts it in the URL field), and nested AuroraBox dialogs no longer carry a second dialog role. Tab and Shift+Tab now wrap inside a dialog shell instead of falling to the page body. Choosing a More menu or grouped menu item returns focus to its button when the command does not move focus itself, instead of dropping it on the page body; the Read aloud panel gains a Close button and Escape handling, and closing the Outline and Dictation panels returns focus to their toolbar button. Navigation summaries on the documentation pages and the bundle builder use the shared 3 px focus ring. `docs/A11Y-TESTING.md` records the partial Orca 46.1 Linux pass and its gaps, and `docs/A11Y-STATEMENT.md` states what it does and does not prove.
- An icon that loads after the toolbar is drawn no longer breaks the More overflow fold: the replaced control joins the fold list, keeps its folded state and stays reachable after the window is narrowed and widened again. `test/plugin-demo-flows.mjs` opens folded demo commands from the More menu, checks the icon there, and covers the keyboard path with Enter and Tab and focus return to the More button.
- The editing area shows a visible focus ring when focus reaches it from the keyboard, so the Tab stop after the toolbar is not invisible. Forced-colours mode uses the system highlight colour.
- The API reference uses level-three headings under **Built-in text and image tools**, so the page heading order is valid.
- The font-size menu marks the current size with a tick and opens with focus on that size, including a current size that is not in `fontSizes`. The custom size field starts at the current size. Other list menus also open on their checked item.
- The search bar fills its own full-width line in the status bar, so the notice and the right-hand counts stay below it; the right-hand area keeps its right alignment there, and the word-count, limit, workflow and publish-queue badges stay right-aligned with and without the search bar. Narrow screens still stack and left-align the status bar as before.
- Status-bar text and notices in the dark theme use light colours, so the message, the profile badge and the word count stay readable on the dark bar. The light and high-contrast themes keep their colours.
- The offline plugin keeps encrypted drafts out of the shared outbox, so their HTML is never written in plaintext to IndexedDB; an open page retries the sync and a reload resumes it after unlock. Quota eviction now removes only other synced drafts and never deletes an unsynced draft or its outbox entry. Merge keeps the merged HTML in memory after an encrypted update, so its queued and sent payload has content.
- Demo auth keys its session files and login counters by the install path, not the `Host` header, so a changed Host cannot bypass the login limit or split sessions; `X-Forwarded-Proto` is trusted only with `AURORA_AUTH_TRUST_PROXY=1`. The collaboration server requires an `Origin` header on writes, requires the session CSRF token on cookie-authenticated snapshot writes, and runs a dummy scrypt check for unknown usernames; the collab plugin accepts `csrf` and sends `X-Aurora-CSRF`.
- `scripts/plugin-permissions.mjs` no longer mistakes a regex literal such as `/https?:\/\//` for a line comment; `examples/csp.html` shows inline code elements instead of literal backticks; column resizing no longer rebuilds its handles twice after an edit.
- Accessibility for WCAG 2.2 AA: editor chrome controls, colour swatches, popover and context-menu items, template tiles, dialog close buttons and column handles now meet the 24 px minimum target size; focus rings are visible on popovers, context-menu and overflow items and Google Fonts choices; checkbox label rows keep a 24 px height; table column handles are keyboard `role="separator"` controls (Left/Right resizes by 10 px, Shift by 1 px, focus stays on the handle), with the new `resizeColumn` string. `test/a11y-wcag22.mjs` adds axe WCAG 2.2 AA scans, target-size, focus-visibility, keyboard-resize and 320 px reflow checks.
- Cross-browser coverage grows: `test/cross-browser-extended.mjs` runs 34 engine-portable checks on Firefox and WebKit covering save round trips, paste, find and replace, tables, dialogs, drafts, offline sync, exports, print preview and axe results. `cross-engine.yml` and `tests.yml` run it on both engines, and `docs/COMPATIBILITY.md` states the real counts.
- Large-document performance: `test/perf-large.mjs` adds typing in the middle and end, pasting 200 paragraphs, saving and creating from large initial content at 50k and 100k words. `scripts/perf-large-summary.mjs`, `perf-large-baseline.json`, `test/perf-large-trend.mjs` and `.github/workflows/perf.yml` record and compare the readings on pull requests.
- `test/docs-site.mjs` now counts the extra page for older changelog releases in the sitemap, so a second release keeps the sitemap check accurate. `build-docs.mjs` dates a page whose inputs are not committed yet from the newest file time of those inputs, so the sitemap dates new pages before their first commit; committed pages keep their commit date.

### Updates
- Docs, types and generated pages follow the work: `README.md` and `docs/OPTIONS.md` list `direction`; `SECURITY.md` and `SECURITY-NOTES.md` describe the demo endpoint auth; `docs/SAVE-ENDPOINTS.md` covers adapters and server export; `docs/PLUGINS.md` and `docs/PLUGIN-REFERENCE.md` cover permissions and the offline changes; `docs/TRANSLATING.md`, `docs/COMPATIBILITY.md`, `docs/DEVELOPING.md`, `docs/A11Y-STATEMENT.md` and `docs/A11Y-TESTING.md` describe the new checks and honest remaining limits.
- New checks are wired into `npm run check` and `test/run-all.sh`: `demo-hardening`, `backend-adapter`, `collab-server`, `python-sanitize`, `plugin-permissions`, `release-chain`, `server-export`, `perf-large-trend`, `lang-new`, `a11y-wcag22`, `offline-v2` and `cross-browser-extended`. Package scripts `release:check`, `sbom`, `sbom:check`, `verify:tag`, `perf:large`, `perf:large:write` and `perf:large:summary` are added.
- Version bumped to 1.0.2, with rebuilt dist files, generated docs pages, `build-stamp.json`, `dist-hashes.json`, size records and SBOM.

## 1.0.1 (2026-12-31)

Security, deployment and plugin layout follow-up for 1.0.0.

### Changes
- The sanitiser can explain what it removed. `AuroraDocs.sanitizeReport(html)`, `sanitizeReport(html)` in `server/render.mjs` and `aurora_sanitize_html_report($html)` in PHP return `{ html, report }` with matching counts and reasons for dropped tags, unwrapped elements, attributes, styles, URLs and values. `AuroraDocs.SANITIZE_POLICY`, `POLICY_VERSION` and `POLICY_HASH` expose the shared policy stamp, the editor option `warnSanitizeLoss` emits `sanitizeloss` and shows an opt-in notice on loss, and `editor.sanitizeReport()` returns the same report for that editor. Saved markup sidecars now include `policyVersion` and `policyHash`, and `scripts/sanitize-migrate.mjs --check|--write [--force] [--json]` re-sanitises saved HTML and sidecars.
- A production-shaped save, revision, form and upload example in `examples/production-backend/` shows Node and PHP servers with session login, per-document ownership and role checks, CSRF tokens, Origin and `Sec-Fetch-Site` checks, per-IP rate limits, private storage, upload type checks and shared security headers.
- `scripts/security-preflight.mjs` checks a live deployment for HTTPS, required headers, CSP directives, cookie flags, dangerous methods, demo endpoint gates, dot-file and traversal blocking, upload response types and endpoint body caps. `scripts/endpoint-contract.mjs` is a reusable contract test runner for a host's save, revisions and forms endpoints.
- `server/safe-fetch.mjs` and `server/safe-fetch.php` add a safe server-side fetch helper with a required host allowlist, private and special address blocking after DNS lookup with address pinning, redirect revalidation and limits, streaming byte caps, MIME checks, timeouts and cookie/credential header stripping.
- `scripts/cms-meta.mjs` and `examples/cms/cms-meta.php` validate and normalise `cms.*` metadata (slugs, titles, URLs, site paths, tags, taxonomy terms, dates, ids, locales, statuses and booleans) and encode HTML, attributes, URLs and JSON-LD safely, with `renderMetaHead` / `aurora_cms_render_meta_head` helpers.
- Plugins declare their Content-Security-Policy needs in the manifest `csp` field. `scripts/plugin-csp.mjs` generates the plugin reference table and `examples/csp.html` policy from it, and `--check` keeps them current.
- `.github/workflows/fuzz.yml` adds a weekly scheduled deep fuzz run for HTML, CSS and URL parity with a saved corpus in `test/fuzz-corpus/` and failing cases uploaded as an artifact. `test/url-fuzz.mjs` compares the shared, browser, Node and PHP URL decisions on generated addresses; `AURORA_FUZZ_SEED`, `AURORA_FUZZ_SAVED_DIR` and `AURORA_FUZZ_FAILURE_DIR` control the replay and archive paths.
- A shared network helper (`AuroraDocs.request()`, `AuroraDocs.readResponse()`, `AuroraDocs.fetchText()` and the existing `fetchJson()`) centralises cookie-free defaults, explicit credential opt-in, allowed MIME checks, streamed size limits and URL validation; plugins and the file-manager UI use it.

### Fixes
- The sanitiser CSS filter is property-aware and shared: `sanitizer/rules.json` carries a safe-value allowlist for every allowed property, and the browser, Node and PHP sanitisers apply the same rule. Comments, escapes, vendor prefixes and image-loading functions are refused while safe declarations stay. URL validation now uses one shared policy (`AuroraDocs.isSafeUrl()` in the browser, `isSafeUrl()` from `server/render.mjs` and `scripts/link-policy.mjs`, and the same scheme rules in PHP) with a common test corpus. Plugin preview, image and link checks use the shared URL policy.
- `AuroraDocs.fetchImage()` streams the response body and cancels at `maxBytes`, so a false or missing `Content-Length` cannot bypass the image cap.
- The `auroradocs` Trusted Types policy now also allows `createScriptURL` for lazy plugin chunks, and the affected plugins use `AuroraDocs.html()` or `AuroraDocs.setHTML()`.
- The reference endpoints now send the shared security headers, including a JSON `default-src 'none'` policy, and `scripts/serve.php` enforces GET and HEAD on static files.
- Workflow checks reject untrusted expressions in `run:` scripts and require read-only, secret-free pull-request jobs; `size-report.yml` uses `github.token` for its PR checkout and justifies its write permission.
- Footprint and accessibility follow-up: plugin ES module twins are thin generated entries that import the core module and the classic script (the lazy-chunk `forms` and `templates` plugins keep their body inline for `import.meta.url`), and the shared `AuroraDocs.textNodesProbe()` and `AuroraFormsRuntime.attributes(form)` helpers replace plugin copies. Toolbar popup triggers declare `aria-haspopup="menu"` or `"dialog"` while grouped panels omit it, the command palette keeps `aria-expanded` in step with its results, the collaboration peer strip is a labelled group, and chart SVG output carries a title.
- Follow-up guards for the plugin layout: `scripts/build-freshness.mjs` also compares the source fingerprints in `build-stamp.json` and the file hashes in `dist-hashes.json`; `test/plugin-html-paths.mjs` rejects minified plugin script paths outside `dist/plugins/` in HTML pages; and `test/workflows.mjs` keeps the plugin checks wired into the fast gate and the browser suite.

### Updates
- Added `SECURITY.md` with the reporting policy and deployment checklist, plus content-loss examples for the sanitiser in the saving guide and migration notes. Docs, plugin docs, types and generated pages follow the new helpers and metadata.
- New checks cover every change: `test/sanitize-report.mjs`, `test/sanitize-migrate.mjs`, `test/production-backend.mjs`, `test/security-preflight.mjs`, `test/endpoint-contract.mjs`, `test/safe-fetch.mjs`, `test/cms-meta.mjs`, `test/plugin-csp-drift.mjs`, `test/trusted-types-full.mjs`, `test/css-sanitize.mjs`, `test/url-policy.mjs`, `test/sanitizer-parity.mjs`, `test/sanitize-fuzz.mjs`, `test/capped-fetch.mjs`, `test/network-helper.mjs`, `test/plugin-csp.mjs`, `test/server-security.mjs` and `test/packed-package.mjs`. PHP is required in CI instead of being skipped.

## 1.0.0 (2026-12-18)

First complete version. A plain JavaScript WYSIWYG editor with no `document.execCommand()`, multiple
isolated instances, and a plugin API. Built up in these areas:

### Follow-up batch
- Minified plugin scripts move from each `plugins/<name>/` source folder to `dist/plugins/<name>/`. The source folders keep the readable scripts, ES module twins, CSS, content, schemas and demo pages, and `require('auroradocs/plugins/<name>')` resolves to `dist/plugins/<name>/aurora-<name>.min.js`. `build-min.mjs` removes old minified copies from the source folders.
- Find and replace expands capture references (`$1`, `$&`, `$<name>`) in regex replacements, refuses complex nested-quantifier patterns and stops slow regex runs at a step budget, reports when results stop at 10,000 matches, and uses Unicode word boundaries for whole-word search. Typing runs (smart typography and autolink) form one undo step. Letter and word spacing follow an exact selection, sentence and title case continue across bold, italic and link boundaries, smart quotes and casing follow the editor `lang` (English, German, French, with locale-aware Unicode casing), and new checks cover each case.
- Track changes records formatting changes (bold, italic, alignment and block style) as `ad-fmt-mark` marks with accept and reject, alongside text insertions and deletions. The chart plugin adds an SVG output option, draws every series for pie, doughnut and scatter charts, and puts the data table beside each new chart by default. Office paste converts `w:insText`/`w:delText`, field codes and results (including safe HYPERLINK links) and Word numbered and bulleted list definitions into nested lists. Templates can export and import custom templates as JSON and save required placeholders for each custom template. Timeline styling moves from inline styles into `css/auroradocs.css` and the published `plugins/timeline/aurora-timeline.css` with theme and print rules. Every shipped editor plugin API now has TypeScript declarations in `index.d.ts` and a runtime contract check in `test/plugin-api-types.mjs`.
- Added focused browser checks for the follow-ups: `search-hardening`, `format-followups`, `track-format`, `chart-followups`, `office-review`, `templates-portable`, `timeline-css` and `plugin-api-types`.

### Plugins
- Section numbering joins the plugin set: `section-numbers` numbers headings from their order and inserts “Section 2.1” references that follow edits. The table of contents plugin can insert a contents block with `insertToc`, and its entries show the printed page number in print and print preview. Citations adds `apa`, `mla`, `chicago` and `vancouver` styles with metadata-first reference formatting and a `styles()` method. Shipped plugins now use the shared `AuroraDocs.make()` and `AuroraDocs.escapeText()` helpers instead of local copies, checked by `test/plugin-helpers.mjs`. The forms builder dialogs load lazily from `plugins/forms/forms-builder.js`. The full bundle leaves out the `example` API-demo plugin. Nine new example pages cover forms, citations, merge fields, cross-references, publish queue, sign-off, data table, version compare and style check.

### Editing
- The plugin follow-ups are in. Dictation, Sign-off and Revisions diff surfaces follow light, dark and high-contrast theme variables; Sign-off saved blocks use light-safe theme fallbacks and edit dialogs offer **Use current time** for legacy signed blocks without a timestamp. Citations adds **Clear saved metadata** and `clearSavedMetadata()`; Data table opens a fallback dialog with **Copy CSV**, **Replace with plain table** and **Cancel**, plus `toCSV()` and `flatten()`; Image annotations adds **Upload** and **Files** through the editor's image dialog and AuroraFM picker, prefills empty alt text from the asset and keeps the sample figure aligned; Audio note takes `pluginOptions['audio-note'].documentLimitBytes` (3 MB default), shows a size line and over-limit warning, and exposes `documentSize()`. Directional icon mirroring reads `data-mirror` metadata from icons and lists it under `mirror` in `icons/names.json`, and `icons.html` is a generated gallery of every icon with owner and mirror flag. Dialogs now return focus to the command control that opened them, keyboard toolbar clicks no longer steal focus after a quickly closed dialog, and hidden file inputs no longer widen narrow dialogs in WebKit.
- Plugin demo and browser checks cover the new work. `test/plugin-demo-flows.mjs` checks all eight updated plugin pages in light, dark and high-contrast themes, at 360 px, in right-to-left pages, by keyboard and with axe; `test/cross-browser.mjs` smoke-checks Dictation, Data table, Image annotations and Audio note on Chromium, Firefox and WebKit; and eight older browser checks now use the shared `test/lib/browser.mjs` helpers. `docs/DEVELOPING.md` and `docs/PLUGIN-REFERENCE.md` document the icon metadata, generated icon gallery, demo hooks, plugin changes and shared helper.
- The icon transport keeps every root paint attribute on each sprite symbol and inline icon, so stroke-only toolbar icons no longer render blank. The icon checks prove sprite and inline markup match the files, check toolbar icon contrast in the light, dark and high-contrast themes, and check right-to-left mirroring of directional icons. Dictation, Audio note, Data table, Image annotations and Sign-off have distinct toolbar icons, and `docs/DEVELOPING.md` documents the icon authoring contract.
- Citations keep imported metadata across reloads in a versioned localStorage shape that still reads older flat data. Unknown BibTeX and RIS entry types, extra fields and common LaTeX accents round-trip. Storage quota failures are ignored, and users can clear saved metadata by removing the `auroradocs:citations:<document key>` key.
- Data-table editing refuses tables with merged cells, rich content, extra styling or extra attributes instead of dropping them, with a notice. Comments validate comments loaded from storage with strict ID and field rules. Comments, citations and data-table share `AuroraDocs.dialog.readTextFile`.
- Revision compare keeps its panel per editor, closes with Escape, and returns focus to the button that opened it. Revision compare also aligns elements after insertions and deletions.
- Image annotations support keyboard movement and removal, require CORS for cross-origin images, include the pin position in each pin's label, and announce pin changes in a polite live region. Audio notes stop at the size limit and replace sources during edit, including a new recording in the edit dialog. Sign-off validates and localizes signed timestamps and keeps no timestamp when an older signed block without one is edited.
- Dictation covers result shapes and undo. Plugin demos cover the new flows and follow the page light/dark color scheme, and the image-annotate sample shows a visible numbered pin.
- The seven writing and reading plugins gain their review follow-ups. **Watermark** adds opacity, a 3x3 repeated mark, a logo image picker and kept state after undo, redo and content loads, and its fixed mark prints on every page. **QR code** supports error correction levels L, M, Q and H, picks the best of the eight masks, marks UTF-8 text with ECI, writes compact run paths and edits a saved code in place. **Timeline** uses an ordered list, sorts events by date on request and edits in place. **Reading time** scans the document directly, updates the badge after a short pause and keeps singular and plural labels, with a `stopAt` option for a chosen section. **Read aloud** reads long text in sentence chunks, shows and highlights the current sentence, offers a voice picker that follows `voiceschanged`, and stops another editor cleanly when speech moves between editors. **Sign-off** writes a semantic `<time>` date, starts with today's date and edits in place. **Table of authorities** shows a stale warning and a rebuild button in its dialog. Shared sanitiser rules allow the new date, list and watermark styles and the saved QR source, and the seven plugins are covered by the browser, Node and PHP round-trip, export, print, engine, narrow-dialog and accessibility checks.
- Seven writing and reading plugins join the set: **watermark** for an overlay mark saved with the document, **qr-code** for an offline QR picture, **timeline** for dated events, **reading-time** for a live badge under the editor, **text-to-speech** for read-aloud controls, **sign-off** for a signature block, and **table-of-authorities** for a sorted linked list of marked authorities and citations. Each ships English and German strings, docs, a live demo, types and generated package entries; the full bundle carries them.
- The five new authoring dialogs and their plugin output are checked at desktop width, in right-to-left pages, in the dark and high-contrast themes, at 360 px, in print and with the keyboard, with axe scans. The seven new plugins are also checked through the browser, Node and PHP cleaners, the email export, the EPUB and ODT archives, a real Chromium print PDF, and Firefox and WebKit. The invalid `:::highlight(aurora-search-1)` selector is fixed, the print preview carries the page base URL and tab and gallery styles, the print output lays the document out into pages so Chrome shows `Page N of M` on every page (with `pageSize: 'auto'` pages using A4 because browsers do not expose their default paper size), Firefox and WebKit checks verify the print preview page boxes, repeated headers, page numbers and automatic pagination, the preview has no inline script and runs under the documented Content Security Policy, the print dialog keeps first-page and even-page overrides it does not show, and the ebook export fetches relative pictures in folders.
- Seven authoring plugins join the set: **special-chars** for a searchable symbol picker, **tabs** for script-free tabbed panels, **document-index** for a linked back-of-book index, **table-of-figures** for a linked list of figures and tables, **gallery** for multi-image captions, **anchors** for jump targets and links, and **print-layout** for page size, margins, headers, footers and page numbers. Each ships English and German strings, docs, a live demo and generated package entries; the full bundle carries them.
- The toast split is checked end to end: `AURORA_TOASTS` works for the core build, CSS copy, type check, static export and both dev servers, and an invalid path fails clearly. `AuroraToasts` has its own git repository, CI, package check and LICENSE; the published unminified stylesheet imports a local toast copy; and `npm run toasts:export` prepares the `/AuroraToasts/` mount for static hosts.
- The toast layer gains a follow-up batch for focus, history and page fit. A focused card pauses its timer and is never dropped by a cap. `toastHistory()`, `replayToast()` and `clearToastHistory()` recover recent cards with their actions, and `runWithToast(work, options)` runs a promise or function through a loading card to a success or error card with Undo and Retry. `notify()` accepts per-card `position`, `compact`, `dismissible`, `pinned` and `priority` overrides, and actions can be safe links. Labels and repeat counts are localizable, bottom stacks follow the visual viewport above an on-screen keyboard, `AuroraToasts.hub()` shares one manager across a page, and long action lists scroll inside the card. The standalone project moves to 1.3.0 and has its own build path; AuroraDocs consumes its built files. Tests, types, docs, example options, bundles, hashes and size records are updated.
- The toast project gains its next follow-up batch. The editor adds `configureToasts(options)` to apply corner, cap, timeout, order, container and callback changes to live cards, and `pauseToasts()` now works before the first card; `closeToast()` accepts a card element. Cards can keep a focused card on a lower cap and keep keyboard focus when live configure moves them. `newestAtEdge` puts each new card at the corner edge, `cardVars` sets CSS variables on each card, and custom theme variables from `setTheme('custom', styles)` style that editor's cards. `onShow` and `onClose` callbacks run with a close reason, message line breaks are kept, coarse pointers get a 44 px action button, and `aurora-toastr.mjs` adds the ES module Toastr entry. The standalone project's 1.2.0 update adds `compact` cards, a list of actions on one card and a manual popover stack above an open dialog; the editor passes `compact` through and accepts an action list.
- The toast layer gains its follow-up batch. `show()` updates the whole card on a tagged call, including its action button and a timeout change to 0. `configure()` moves live cards, trims a lower cap and restarts a changed timeout; the editor also follows theme and direction changes right away. An action, Close or Escape returns focus to the previous element or `focusTarget`. `hold()` and `resume()` pause cards, the editor pauses its cards while a dialog is open, and `pauseToasts()` and `resumeToasts()` give a page control the same switch. A card can mount in a `container` (element, selector or function, including a shadow root) instead of the body. `timeOut` takes a per-kind object and errors stay until closed by default. A `aurora-toastr.js` facade offers the common `toastr` calls. The standalone project ships minified page files with a source map, and the stylesheet exposes `--aurora-toast-width`, `--aurora-toast-offset`, `--aurora-toast-gap`, `--aurora-toast-shadow` and `--aurora-toast-z`. `test/toasts.mjs` adds axe checks for the cards in the three themes and keyboard focus checks.
- The toast cards are a standalone project in `../AuroraToasts/`. It has the script (`auroratoasts.js`, a browser global and CommonJS), an ES module entry, the stylesheet, TypeScript declarations, a README and a package manifest, so another page can use the same cards without AuroraDocs. The editor bundles the project in every core build, so `options.toasts` and `notify()` work as before; a page that loads the separate `js/`
  files adds `../AuroraToasts/dist/auroratoasts.min.js` before `js/aurora-ui.js`. `test/toasts.mjs` covers the standalone page too.
- The toast cards finish the tag pattern and cover the remaining edge cases. `notify()` and the manager take an optional `action` (`{ label, onClick }`) that adds a button before Close, and `closeToast(tag)` / `close(tag)` take one tagged card away without a result. A repeat of the same message adds a small count on the card and is not spoken again. Normal messages use a polite status region and errors use an assertive alert region, both made before the first card. A timed card draws a thin countdown line that pauses with the timer and hides under reduced motion. A shared corner keeps the smallest `max` in use, a tap on a touch screen no longer holds a card open, existing cards repaint when the theme, direction or close label changes, and the phone stack shift follows a resize.
- Notifications can be corner toasts. With `toasts: true` (or `{ position, max, timeOut }`) every `notify()` message becomes a card in the corner in the Toastr style: a colour for each type, an icon, the message, a close button and a timeout. A card is inserted as text, so a message cannot inject markup; the message is announced through visually hidden live regions (`role="status"` for normal messages and `role="alert"` for errors) that are on the page before the first card, so a screen reader sees a changed region rather than one that arrived with its text, each message is a line in that region so two in the same moment are both spoken, and the card itself carries no live role; the stack is the first element of `<body>`, so a keyboard reaches the close button before the editor, which keeps Tab for indentation; a right-to-left editor gets right-to-left cards, with the icon at the right end and the close button at the left; hovering or focusing a card holds it open; a full corner drops the oldest card of the editor that holds the most there, so a burst takes its own cards off before a quiet editor's; each of the four corners (`position` is `'top-right'`, `'bottom-right'`, `'top-left'` or `'bottom-left'`) has its own stack, which editors that use that corner share, so an editor in another corner cannot move or drop another editor's cards; each card carries its editor's theme, so a dark or high-contrast card keeps its colours in a shared corner; the countdown stops while the tab is hidden and starts again on return; on a short screen each corner gets half the page and scrolls its own cards, so two full corners never meet; and `destroy()` takes an editor's cards and its stack, and the last editor with toasts takes the live regions away. A repeat of the same message from one editor in one corner is a single card, and a `tag` turns the card it names into the new message, so a working card becomes its result; `notify()` returns the card, and `clearToasts()` takes every card of one editor at once; the option's `timeOut` grows with a long message so a reader can finish it; a card the reader is on is not the one a full corner drops; a very long message scrolls inside its card instead of filling the screen; a touch screen gets a 44 px close button, and at a phone width the second stack on an edge sits below the first instead of on it; a printed page shows no cards, and forced colours keep an edge on each card. The cards are the editor's own code, so Toastr's jQuery is neither loaded nor needed. The status bar stays the default, so nothing changes for a page that does not ask for toasts. `test/toasts.mjs` covers both modes, the four colours, the limit, the close button, a timeout, markup in a message and `destroy()`. `examples/toasts.html` mounts two editors, one in each right-hand corner, with a button for each type and its options table, so the split and the cards can be tried and closed by hand. The four fills and the corner radius are custom properties (`--aurora-toast-bg-ok`, `-info`, `-warning`, `-error`, `--aurora-toast-fg`, `--aurora-toast-fg-warning`, `--aurora-toast-radius`) with rows in `docs/THEMING.md`, so a custom, dark or high-contrast theme can change them; the high-contrast theme sets its own dark fills and square corners, and `test/toasts.mjs` measures the text contrast of the four cards in the light, dark and high-contrast themes.
- Phone fullscreen is easy to leave and easy to read. The folded strip is a 44 px tap target, and an exit button sits in its corner, so a writer leaves the mode without the More menu. The open bar is one row that fits 360 px, and the commands that do not fit wait behind **More**; before, a hidden command was still drawn, so a 360 px phone showed every command on five rows. A command folds the bar again and keeps the scroll position and the selection. The fold follows the visible area, so a keyboard that covers the screen or a phone held sideways folds the bar too. `Alt+F10` puts the keyboard on the bar, the grip and the exit button are both focus stops, and the safe-area insets keep the strip and the status bar off a notch. A long document now scrolls inside the text area in fullscreen: the main column could not shrink, so the end of the text was off the screen and the locked page gave no way to reach it. `selectionToolbar` works on a touch screen, with 44 px targets and the Format action moved below the bar so the two do not overlap. `test/fullscreen-phone.mjs` covers the strip, the exit button, the one-row bar, a command, `Alt+F10`, a landscape phone, a bottom toolbar, a real PDF print and the touch bar.
- The authoring dialogs are checked at 360 px, and the review's follow-ups are in. `examples/dialogs.html` opens every dialog the authoring plugins have, in English or German, and `test/dialogs-narrow.mjs` opens each one at 360 px and fails when a box, a field or a footer button leaves the screen. A chart picture can be edited: the **Chart** command on a chart fills the dialog from the saved data and replaces that picture, its alt text and its data table in one undo step. A glossary term can mark every use, not only the first. A CSV sheet with several rows fills one copy of the document per row, after a page break and in one undo step, and the reference list and glossary are not copied. A citation takes a locator (`(Lovelace 1843, p. 12)`, saved in `<span class="ad-cite-loc">`), shows `et al.` for three or more names, and reads the year from a BibTeX `date` field when `year` is missing. The style check ignores a wording on request, for the session, including inside **Check all**. The EPUB export has a `cover` option, and **Check before export** lists the pictures without alt text, broken pictures, skipped heading levels and unsafe links first. Version compare picks any two saved copies, or a copy and the text now (`diff(from, to)`); cross-references gains an **All references** panel with reference counts and **Go to**; and the email client note in the Templates export folds away under **About email clients**. On a phone, fullscreen folds the toolbar to a grip; a touch opens it, a second touch on the text folds it again, and the page behind it does not scroll. The grip is a button, so a reader without a pointer can tab to it, press Enter and reach the commands; Escape folds the bar back to the grip. A browser print leaves fullscreen so the page is not clipped, and comes back after it. `test/fullscreen-phone.mjs` covers all of it. The **Lorem ipsum** plugin joins the authoring set, its example page and the builder preset.
- The plugin dialogs hold their buttons on a narrow screen. The footer of a dialog now wraps its buttons instead of pushing the first one off the left edge, which the glossary dialog did at 360 px with its four buttons. **Check all** inside an open style report no longer opens a second report on top of the first. The report counts its findings in plain words (`1 style issue`, `4 style issues`) instead of `4 style issue(s)`, and an accessibility finding on a table shows its first row as `Q1 | 120` instead of one run of every cell.
- A new **Lorem ipsum** plugin inserts placeholder paragraphs. The dialog asks how many (1 to 30, three by default); the words come from a fixed seed, so the same count gives the same text after a reload, and the first paragraph opens with the classic “Lorem ipsum dolor sit amet…”. The insert is plain `<p>` markup, so nothing is lost in the email or plain profile, and one undo removes the whole insert. `getPlugin('lorem-ipsum')` exposes `paragraphs(count)`, `html(count)` and `insert(count)`. `test/lorem-ipsum.mjs` covers the count, the opener, the 1-to-30 limit and the undo.
- Fullscreen no longer loses to a host page rule. A page selector such as `#app .aurora { position: relative }` is more specific than the fullscreen class, so the editor stayed in the flow at the window's width, pushed its parent wide and hid the right-hand toolbar buttons. Every layout value of `.aurora-fullscreen` is now `!important`, and its width is `100%` of the fixed box instead of `100vw`, so a classic scrollbar adds no overflow. When the mode turns on, the same layout is also written inline with `!important` and removed on exit, so even a host rule that uses `!important` cannot keep the editor in the flow. `test/fs-button.mjs` covers both a host rule that sets the position, the margin and the display, and one that adds `!important`.
- Citations no longer guesses the author for its author-date list. The family name must sit before a comma that comes before the year in brackets, as in `Lovelace, Ada (1843). Notes`; a source such as `Notes on the Engine (1843)` keeps its number instead of becoming `(Engine 1843)`, and so does `Notes, 1843`. A BibTeX entry is written with the family name first, so a pasted entry still gets `(Author Year)`. `test/citations-import.mjs` covers both shapes.
- The twelve authoring plugins close the gaps their review named. A merge fill is one undo step, and a version that browser storage cannot hold is reported as this session only instead of as saved. `version-compare` drops the oldest copies to make room. Cross-references gains `broken()` and a notice when a figure or table is gone, and `link-check` names such a reference. Citations reads a pasted DOI, web address or BibTeX entry and can write an author-date list. `style-check` has an ASD-STE100 limit profile and a **Check all** button that merges the accessibility and link checks into one report. The chart reads CSV and has a colour set and alt field, and the glossary can mark the first use of each term. The EPUB and ODT export take the title, author, date and version from the properties table, and keep a table header's `scope`. The slash menu lists the plugin commands, a size guard keeps the twelve under 32 KB, and `test/authoring-export.mjs` proves the set survives one export.
- The twelve authoring plugins now guard what the review could only find by hand. Two dialogs showed a raw string key as their heading (`citations` and `forms`); both pass a title now, and `test/dialog-titles.mjs` opens every plugin dialog and fails on one. `test/plugin-lang.mjs` also checks the other direction, that every key the code asks for exists. The EPUB and ODT files get their own test (`test/ebook-export.mjs`): `mimetype` first and stored, a container and a package document, a chapter and the pictures inside. The accessibility checker learns collapsible blocks. A chart can carry its numbers as a table and fits a narrow column, the style check says its rules are English, and the demo page builds the EPUB without downloading it. The builder has an **Authoring set** preset and `examples/authoring.html` runs the twelve on one report.
- The CMS plugins now close the loop with a host. A revision snapshot stores the `cms.*` data with the body and restores both, locally and through the `dd` field of the PHP endpoint. `workflow` locks editing while a page is in review (`lockStatuses`, `locked()`). `slug-history.rules()` writes htaccess, nginx or JSON redirect rules. `link-check` reads an optional page index and reports links to draft or missing pages. `content-meta` adds a search and share preview and a shared term list in `cms.taxonomy` (`terms()`, `setTerms()`, `termsUrl`). `translations` compares a linked version with the current page. `content-links` and `media-files` accept a `searchUrl` for a server search. A reference CMS host saves and validates the whole payload (`examples/cms/server.mjs` and `schema.json`), and `scripts/cms-index.mjs`, `scripts/media-usage.mjs` and `scripts/publish-worker.mjs` build the indexes, find unused or missing media and publish due pages. `docs/CMS.md` describes the payload and each job.
- Eight CMS plugins join the set. **Link to page** inserts a link from a page index instead of a pasted URL; **Slug history** records every slug change and lists the redirects a host writes; **Language versions** links the translated pages beside the body; **Related pages** stores a picked page list; **Publish queue** lists scheduled documents, marks the due ones and can POST them to one endpoint; **Preview** shows the saved HTML in a sandboxed frame; **Media files** inserts PDF, video and audio assets; **Sitemap** builds `sitemap.xml` and an RSS feed. All eight keep their data in `cms.*` keys except the two that insert content, and the builder's CMS group lists them together without merging their code. Their shared index loading, validation, element, search and single-select picker code lives in one `content-index` module that they declare in `requires`, so the eight files stay separate without repeating it.
- The publish queue worker now names each row it drops, honours a `Retry-After` wait, caps a run with `--limit`, resumes a stopped entry with `--resume`, and prints a `--json` summary. A failed `--update-queue` write exits `4` instead of `0`, the write is repeated when the queue changed during the run, and `--audit` exits `1` on a due entry that is still waiting. The reference host records `publishId`, so a repeat after a lost reply adds no audit row, and the dialog gains an **Overdue** filter and a badge next-due time that does not age.
- The publish worker now fails its audit on a dropped row or a stopped entry and names it, lets a newly due entry wait out `--grace` (300 seconds by default) before it counts, reports a queue that is not JSON as a clear exit `2` instead of a stack trace, and lets `--resume` clear an entry that reached the attempt cap. It drops a day that does not exist, such as `2026-02-30`, instead of letting the browser move it to March. The reference host refuses to publish a page that is not `scheduled`, and keeps the newest 500 notice ids in `notices.json` as it already did for publish ids. The checklist plugin strikes through a ticked item from the saved `checked` attribute, and its box sits inside the task's `<label>`, so a screen reader reads both and a list saved before the change still ticks. The publish queue badge marks a failed refresh as old instead of showing a stale count as current.
- The checklist plugin is documented as the TODO list it is. `examples/todo-list.html` is a working demo with one ticked item, and `docs/CMS.md` and `docs/PLUGIN-REFERENCE.md` state that a tick changes only the saved HTML, so a CMS needs no new endpoint, request or `cms.*` key.
- The publish queue now follows the host loop: the worker and the dialog apply the same row rules (a title, a safe and unique id, a date with a zone, a safe address, and an unknown status as `scheduled`), the worker's `--update-queue` marks a published entry so the badge and the due list clear, and the reference CMS host serves `POST /api/publish` and `POST /api/notify`. A notice id is derived from the endpoint and the due list, so a retry carries the same id and a host can ignore it; above 200 due entries the POST sends ids only. The dialog reads the index again before it notifies, keeps its due group and relative times current while it is open, shows the index and read time, names each skipped row and its reason, warns when the browser clock differs from the server's `Date` header and computes due from that server time, reads the badge again when the tab returns, offers Draft and In review filters, searches ids and addresses as well as titles, caps each group at `maxRows` (1000), and warns that a cross-origin endpoint gets no cookie. `list()`, `due()` and `refresh()` resolve `null` after a failed read instead of an empty list.
- The publish queue now marks a due row more than a day past its time and counts the overdue ones, shows a warning badge when the index cannot be read, names the next due time in the badge title, shows when a published row went out, and names an invalid time zone. The worker reads the queue again before each `--update-queue` write so a rebuild made during the run is kept, records `publishedAt`, sends a repeat-safe `publishId`, and gains `--audit` for ledger/queue mismatches.
- The publish queue now reads its index again each time its dialog opens, and on a timer when `refreshMs` is set, so a page left open cannot keep an old due count. Due entries sit under a **Due now** heading and the rest under **Later**; a row links to its page, gives the exact time and how far away it is, and published rows are hidden unless the filter asks for them. A filter joins the search and a **Copy due list** button sits on the due count line, the two lists keep their own scroll so a few hundred entries never push the footer off the window, the lists are measured again when the window is resized while the dialog is open, the dialog reports the rows the index had to skip, and `publishAt` must carry a zone so two operators cannot disagree on what is due. A notice now asks before it sends for a limited time, carries a `noticeId`, is not sent twice for the same due list in this tab even after a reload, is aborted when the endpoint hangs, and can be retried after a failure, and a load error offers **Retry**. The badge follows the clock with no dialog open, a stale index reply cannot overwrite a newer one, a hidden tab stops reading the index, the lists keep their scroll position across a redraw and take keyboard focus, **Copy due list** adds each page address, and a 1000-entry index is covered by the check.
- Fullscreen now covers the whole browser window when the editor sits inside a transformed, filtered, contained or otherwise fixed-containing parent: the root moves to `<body>` for the duration and returns to its original place on exit, instead of covering only that parent and being clipped by its overflow. The move preserves the host's CSS custom properties through a `display:contents` host and re-applies the root, chrome and content styles that ancestor-scoped rules gave them, so a themed parent stays themed in fullscreen. The fullscreen view also uses `100dvh` where supported.
- The Templates plugin has a working picker layout: the grid container now lays its thumbnails out as a responsive grid instead of a row of unspaced inline buttons, and the placeholder form stacks each label above its control instead of inheriting the host's two-column field grid. Four email/newsletter layouts join the four office templates: a product email with a product card, a newsletter with a lead story and two side-by-side stories, a three-column product grid, and an announcement with an event details table. The regression check covers the grid geometry, the stacked form and the new content.
- The reference configurations' wire ceilings (`maxWireKB`) are now ordinary measured ceilings with a history entry and a measurement, so `sizes:raise`, `sizes:ratchet` and the budget check treat them like gzip and brotli instead of a hand-edited number.
- An engine without CSS cascade layers gets the editor's default dialog field skin from a `.aurora-no-layers` fallback added by the dialog builder, and the coarse-pointer minimum is 44px on buttons and fields, not 40.
- `<aurora-docs>` accepts `dialog-form-styles` and `dialog-engine` attributes, and `setDialogFormStyles(mode)` restyles the dialogs already open; a custom element can therefore opt out of the host form styles without giving up dialogs that are already mounted.
- Every dialog body now watches for controls added after its builder returns, so the `aurora-field-input` hook reaches the Templates form's fields (built when a tile is chosen) and any plugin that renders its form late. The observer disconnects with the dialog on both engines.
- The product and email templates now carry sanitizer-safe `ad-email` card classes, styled in both the editor and rendered output: a rounded email shell, product cards, a three-column grid, newsletter columns, an event-details table and a call-to-action button.
- The email export now leaves the editor in a shape an inbox keeps: the shell is a fixed `width="640"` table and a paragraph that is only a call to action becomes a coloured table cell, so Outlook's Word engine keeps the column and the button; relative image and link URLs are made absolute; an empty field stays a `{{name}}` merge tag instead of shipping a blank image or link; and each email layout ends with a footer block and an unsubscribe link. The export dialog adds a subject, a preview-text line, a **Dark palette**, a plain-text copy, a downloadable `.html` file, a preview tab, and a status line with the size, the merge tags left, images without a source or description, links that are not `http(s)`/`mailto`/`tel`, and the 100 KB where Gmail starts clipping. The same export is in the More menu for a layout already edited in the document, and a new text-first **Receipt** template joins the picker. The export's drift check now compares each palette value with what the stylesheet computes, and a recorded export snapshot makes a structural change show up as a diff.
- The export now keeps the writer's own inline declarations under the palette, leaves a link inside a sentence as a link instead of a button that a parser hoists out of its paragraph, gives images a `width` attribute and the button cell `mso-padding-alt` for Outlook, and keeps the layout's `ad-email` hooks beside one `<style>` block with the narrow-screen rules and a dark client's overrides. The dialog previews at phone and desktop widths, downloads an `.eml` a mail client opens, and copies the merge tags as `tag,"value"` CSV; template entries carry a `kind` and a default `subject` and `preheader`; the picker groups documents and email layouts, says the template text is English on a localised page, and draws the filled layout under the fields. The receipt is itemised (order details, two line items, subtotal, tax, total, currency, a tracking button and a PDF link), and every email footer carries a view-in-browser link and the sender's postal address beside the unsubscribe link.
- The email export now meets a real inbox from both ends. Every layout table is `role="presentation"` while the receipt's details keep their header cells; the dark palette is also written for Outlook.com and the Gmail app (`[data-ogsc]`, `u + .body`), not only for `prefers-color-scheme`; a **Brand colour** moves the accent, the emphasis and the button, and flips the label between black and white for contrast; a document with several email layouts asks which one to export; and the preview blocks remote images until **Load images** is ticked, so opening it no longer fires the sender's pixels. The report names links and images that point at this computer or a private network, and the merge-tag list downloads as a `.csv` file. The `.eml` is a `multipart/alternative` message with the plain-text part beside the HTML and an RFC 2047 subject, and `emailHTML`/`emailStyles` accept a palette override. A static check now resolves every plugin command's icon key against `icons/`, the shared `plugins/content-index.schema.json` is what the manifest check validates, and a German/English parity check covers the plugin strings.
- The templates plugin now keeps translations out of the English index: an `index.<lang>.json` beside it is merged in, trying the full tag and then its base, and all nine templates have German names, subjects and bodies, so a German editor no longer falls back to English documents. Localised tiles carry a `DE` badge. An inserted email layout records its template name, language, subject and preview text on the block, so exporting it later starts from the template's wording instead of the page title; those attributes are stripped from the exported message. The export dialog is a chunk loaded on first use (and inlined in the full bundle), adds a `.txt` download, a dark-preview checkbox and a contrast warning for a brand colour under 4.5:1, remembers the last brand colour, base64-encodes both MIME parts with an RFC 2047 subject so long lines cannot break the 998-octet limit, neutralises CSV cells that start like a formula, and drops the editor's empty spacing blocks from the message. `AuroraDocs` gains a public `runCommand(name)`. The export keeps the subject and preview text edited in its dialog on the block, strips template identity from pasted HTML, writes the template's language onto the inserted content, loads the minified chunk with the build version in its URL, adds `Message-ID`, `Content-Language` and optional sender headers to the `.eml`, warns about subjects over 60 and preview text over 100 characters, and trims whitespace and a BOM before the CSV formula guard. `scripts/email-inbox.mjs` sends an exported `.eml` to a real inbox through `curl` when SMTP settings are supplied.
- Three CMS plugins join the set: **Page metadata** keeps a slug, excerpt, canonical and social URL and tags out of the document body; **Media library** browses an image index and inserts a figure with alt text and caption; **Publishing workflow** tracks draft, review, scheduled and published states with an audit trail and a status badge. The builder groups related plugins under headings (CMS content, structure, quality, editing, publishing, utilities) without merging their code or APIs. The tarball's file ceiling moves to 340 for the German entries, the export chunk and its recorded document.
- The Templates picker loads its layouts per editor language instead of warning that the text is English: an index entry may carry a `lang` object (`de`, `fr`, `pt-br`) that renames the tile, translates its subject and preview text and names its own body file, and the editor's `lang` option decides which one is used. The five email layouts ship with German entries, two of them with German bodies (`announcement.de.html`, `receipt.de.html`: Datum, Ort, Bestellung, Zahlung, Zwischensumme, Steuer, Gesamt), so a German editor lists **Produkt-E-Mail**, **Ankündigung** and **Beleg** and inserts German HTML. The English-only note now appears only when the chosen entry has no body for the page language (the four document templates, or a custom index), not as a blanket warning over every German page; the shared content-index schema declares the new field and the manifest check verifies each language's file.
- Image placeholders in the Templates form offer **Choose image** when AuroraFM is loaded, filling the field from the file manager instead of requiring a pasted URL.
- Dialog form fields keep belonging to the host page's form styles: the low-priority `aurora.fields` cascade layer now also covers the plugin dialogs (forms builder, map search and coordinates, Google Fonts picker, template form), the stylesheet declares the layer's order before filling it, and every built-in dialog field control carries an `aurora-field-input` class a CMS can target. `dialog: { formStyles: 'editor' }` opts a dialog back into the editor's own skin when the page's form CSS is not meant for it. The static field check proves the layer membership and the no-`!important` rule in both the source and the shipped stylesheet, and the browser check covers the documented `@layer aurora.fields, cms;` fix, the opt-out, a hostile host chrome rule and contrast in all three themes.
- Idle icon prefetch now waits for the user's first interaction with the editor: an idle callback runs almost immediately after `ready`, so it used to warm up to 24 icons for commands nobody had reached for, on every editor a page created. A metered connection still turns it off, one warm-up stays within `iconPrefetchMax`, and the sprite transport answers it without a request per icon.
- Only a click or a key press counts as that first contact: a scripted `focus()` or an `autofocus` field fires `focusin` with nobody reaching for a command, so a focused editor no longer spends a reader's data on icons they never asked for. `destroy()` releases the listener the wait installed, so an editor replaced before it is touched leaves nothing behind.
- The link dialog's saved-link picker is repeatable and profile-aware: a pick rests on its placeholder, so the same entry can be applied again, and an entry whose link type the document profile cannot carry is disabled instead of posing as usable and then failing the hint.
- Editing a link now lets a saved pick replace the anchor's own text, while a selection in the document is left alone; an entry may carry `title` and `target`, and one without them leaves the dialog's own values in place. The URL field also selects the entry it spells, so the picker shows state rather than only the last pick.
- The saved-link picker sits at the top of the dialog, where choosing an entry fills the fields below it, and lists the entries the document profile cannot carry under one "Not available in this document" heading instead of leaving them as unmarked greyed rows.
- A successful pick says what it applied through the dialog's live region, instead of changing the type, URL and text fields silently.
- Size budget: reconciled ceilings were raised for the four icon transport options documented in the demo options block.
- Size budget: reconciled ceilings were raised for the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface.
- Size budget: reconciled ceilings were raised for the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs.
- Every icon is now demand-loaded, not just the 14 table actions: each control marks the icon it could not draw, only that set is fetched, and the affected controls are filled in place instead of rebuilding the toolbar. Concurrent calls for one file share a single request, a failed fetch is retried after a short cooldown instead of being remembered as missing, hovering Insert table prefetches the table action set, and the three icons that shipped with an 18 px root now follow the 24 px, `aria-hidden`, `currentColor` contract. Start-up drops the icons for commands the current bar does not draw.
- The whole icon set now travels in one request: the generated `icons/sprite.svg` holds every icon as a `<symbol>`, a name the sprite does not carry falls back to its own file, and `iconSprite: false` keeps one file per icon.
- A default `iconPath` now resolves against the folder the editor script was loaded from, so a page that imports `dist/auroradocs.min.js` from a CDN or `node_modules` finds `icons/`; an explicitly passed path stays page-relative.
- Loading `icons/inline.js` after the editor sets `AuroraDocs.inlineIcons` and removes icon requests entirely, which covers `file://` pages and policies that block the fetches.
- `ready` waits at most `iconPreloadMs` (2 s) for the first bar's icons and patches them in when they arrive, and a control drawn before its icon reserves the icon's box, so the toolbar and the ribbon fold keep their layout.
- While the page is idle, up to `iconPrefetchMax` icons for commands the current bar does not draw are warmed, skipping connections that report `saveData` or 2g.
- `refreshIcons()` retries icons that failed and picks up `options.icons` changed after init; `iconsfailed` reports the names, and the toolbar falls back to text labels instead of empty boxes.
- Size budget: reconciled ceilings were raised for the lazy table icon loading entry.
- Size budget: reconciled ceilings were raised for lazy contextual table icon loading with its ribbon and caret-bar checks.
- Every contextual Table ribbon action now has its own icon instead of sharing the generic table grid: insert row above/below, insert column left/right, delete row/column, merge right/down/selection, split, header row, caption, scope and delete table.
- The 14 contextual table action icons load the first time a table command is drawn, so a full editor that never enters a table makes no table-icon requests of its own. The Table ribbon and the caret table bar redraw with their icons once a table is active, and the lite build, which has no table editor, still loads none of them.
- Size budget: reconciled ceilings were raised for save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles.
- Size budget: reconciled ceilings were raised for the published forms runtime, its API reference and the save response guard.
- Size budget: reconciled ceilings were raised for the published forms runtime, optimistic save preconditions and their documentation.
- Size budget: reconciled ceilings were raised for the conditional-field load and insert-above fixes in the forms plugin.
- Size budget: reconciled ceilings were raised for the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch.
- The forms plugin gained its submission path: `submit` chooses whether a submit is blocked (the default), handed to the page through a `formsubmit` event carrying the values and destination, or left to the page natively, and `serialize()`/`submit()` expose the same payload to a host.
- Form fields now carry help text, a default value, an autofill hint, range limits, a validation pattern, textarea rows and a conditional value. A field can be conditional on another field's value (`data-ad-show-if`), and hidden fields are skipped by validation and left out of the payload. `validate()` marks invalid controls, focuses the first problem and announces a translated summary.
- Conditional fields are applied when a saved document loads and after its content is replaced, so a reader sees only the fields their controlling values select. Hidden conditional controls are no longer marked disabled, which used to survive in the saved HTML and leave a field permanently disabled once its condition matched. A form inserted above an existing one is found by comparing the form list before and after the insert, so the builder configures the form it actually added, not the old form that ended up last. Conditions are validated as a graph: a missing controller, a self-reference and a loop are refused instead of hiding a field forever.
- A small standalone `forms-runtime` module applies saved conditional fields and submit events on a published page, with `serialize()`, `validate()` and `submit()` available and a native submit left intact when no listener prevents `aurora:formsubmit`. Template labels, option text and default field labels now follow the editor language. `serialize()` normalizes line endings and matches `FormData` for visible controls.
- The builder names the host an action posts to; a cross-origin destination needs an explicit trust confirmation, and strict privacy refuses other origins, sensitive field names and default autofill. Password and file inputs remain unavailable. New forms can start from contact, sign-up or survey templates, an unfinished new form is offered back as a draft, and a form can set its own LTR or RTL direction. The plugin ships English and German strings, and the forms layout check covers 320 px, dark mode and right-to-left geometry.
- The editor save path carries an optimistic version token: `save.etag` seeds it, successful responses replace it from `ETag`, and the next save sends `If-Match`. A `412` emits `saveconflict` and calls `save.onConflict` with the server's current ETag instead of appearing as a generic failure. `save.headers` adds request headers or overrides the precondition.
- Saves no longer lose or overwrite newer work: identical calls coalesce, different HTML queues behind the in-flight request, an earlier response leaves newer content dirty and its draft intact, and a 2xx `{ok:false}` is a failure rather than “Saved”. `save.ifNoneMatch` supports create-only writes, `save.signal` and `destroy()` cancel requests, and `save.crossTab` emits `remotesave` without adopting another tab's token.
- `save.conflict: 'prompt'` adds a built-in accessible conflict panel: Reload current (GET and adopt the server document/ETag), Overwrite with mine (adopt the token and save the draft), or Keep my draft. `savereload` reports a reload without a false save event.
- The standalone forms runtime now shares its condition engine with the builder and supports `&`/`|`, `!=`, `~=` contains, `^=` starts-with, `$=` ends-with and bare truthy fields. It adds a linked error summary with localized English/German messages, `aria-describedby` error text, reset/bfcache reapplication, an `_idempotency` field, pending/`settle()` state and a status live region. A standalone stylesheet gives published forms their layout, focus, invalid and dark-mode styles; the runtime injects it from its script URL.
- The forms builder gained an advanced-condition expression field, validates every referenced field and cycle through the shared parser, and exposes `forms.schema(form)` for server-side field validation. The sample receiver loads that schema, checks types, lengths, patterns, options and conditional visibility, and supports CSRF plus idempotent retries.
- The reference save endpoints take an `If-Match` precondition against the stored checksum and return it in `ETag`, answering `412` with the current checksum instead of overwriting a newer save. They also support `If-Match: *` and `If-None-Match: *`. The check and the write are serialised per document across processes (an owner-token lock directory with a heartbeat in Node, a PHP `flock` on `<id>.lock`), and `GET` takes the same lock so it cannot pair new HTML with an old sidecar. `test/save-endpoints.mjs` starts a second Node process and several PHP workers and expects one `200` and one `412`.
- Both reference savers now require `AURORA_DEMO_ENABLED=1` and accept optional `ALLOWED_ORIGIN` and `AURORA_SAVE_CSRF`; the forms receiver requires `AURORA_FORMS_ENABLED=1` and supports `AURORA_FORMS_CSRF`. Tests cover disabled, CSRF, star-precondition and stale-lock paths.
- `examples/forms-endpoint/server.mjs` is a dependency-free published-form receiver that re-checks same origin, required fields, body and field limits, a honeypot and a per-IP rate limit, complementing the plugin's authoring-time privacy guard. The new sanitizer parity corpus runs the same forms through the browser, PHP and Node sanitizers, and the forms builder gets a keyboard/focus accessibility check.
- Size budget: the forms plugin's submission, validation, field model, templates, drafts and right-to-left additions make it the largest plugin at 44.3 KB minified. The plugin-set totals rise to 256 KB minified / 83 KB brotli for the advanced conditions, the standalone runtime accessibility/idempotency work and the published-form styles; the duplication total moves from 14,000 to 15,000 bytes for the shared runtime/forms condition and validation fragments. The core raw and minified ceilings rise by about 1.5 KB for the conflict panel's save-a-copy action. The packed-package ceiling moves to 2550 KB for the same sources and the save-conflict/cross-tab code.
- Size budget: reconciled ceilings were raised for the forms builder and narrow-screen context-menu layout.
- Size budget: reconciled ceilings were raised for the forms plugin lifecycle listener and the final plugin build.
- Size budget: the changelog page ceiling was raised again for the forms plugin, sanitizer, profile and save-metadata entries in this batch.
- A new `forms` plugin builds an accessible HTML form in the editor. Its toolbar dialog sets the form's action URL, method and target, then adds, edits, reorders, duplicates and removes fields with type-specific settings. Right-clicking a field offers edit, duplicate, move and remove actions. The plugin runs only in HTML: email output strips forms and their controls, so a newsletter cannot post one.
- The sanitiser keeps safe form markup in every engine (browser, Node and PHP), including `form`, `label`, `fieldset`, `input`, `select`, `textarea` and `button`, with validated action URLs, methods, targets, types and names. Handler attributes and unsafe schemes are still removed, and the editor's own container fields are kept out of the editable content so a form never posts a duplicate.
- The status bar carries a profile badge, and `profileInfo()` reports the profile, allowed link types, active and skipped plugins and the save-metadata version. It opens a dialog explaining why a plugin is off; the same badge is updated when a profile switch activates or deactivates a plugin.
- The reference save endpoints now checksum the saved HTML in the sidecar (`sha256:`), return the document and metadata through `GET ?id=`, migrate a legacy `.markup` sidecar on read and answer `409` when the HTML no longer matches its checksum.
- A cross-profile paste report carries the conversion counts (`formatting`, `media`, `attributes`, `styling`) as well as the two profiles, and the report is announced through the live status output.
- A bare host is no longer autolinked when it looks like prose: a capitalised suffix, an empty or malformed label, or an invalid host is left as text, while an explicit `http(s)://` or `www.` address still links. The autolink stays one undo step.
- Revision history uses the shared sanitiser instead of a second regex pass, so a saved revision keeps labelled form controls and still loses scripts, handlers and unsafe URLs.
- Test hygiene: the busy-overlay screenshot is written to a temporary directory and removed, and the tracked copy was deleted; the full suite is 243 checks.
- Size budget: the changelog page ceiling was raised for the forms, save-metadata and test-hygiene entries in this batch.
- Size budget: the `index.d.ts` cap was raised for the profile, paste-report and plugin lifecycle event declarations.
- Size budget: the language, reference-configuration wire and per-change plugin growth ceilings were raised for the forms plugin, its strings and the larger core payload.
- Size budget: the plugin demo wire ceiling and the example-page ceiling were raised for the extra plugin page and the enlarged editor payload.
- Size budget: reconciled ceilings were raised for the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation.
- Size budget: reconciled ceilings were raised for the profile link policy, standalone autolink guard, clipboard conversion, versioned save metadata and collaboration conflict resolver.
- Size budget: reconciled ceilings were raised for the profile link policy, clipboard conversion, versioned save metadata and collaboration conflict resolver.
- Each markup profile now carries its own link policy. Rich HTML keeps web, email, phone and SMS links; email keeps only web and email links; plain text carries none. `linkTypes` and `markupLinkTypes` override the list, the dialog filters its types and warns about a mismatch, pasting a bare typed address becomes a link, and `lintEmailMarkup()` reports `link-type` for an unsupported scheme. The policy lives in `sanitizer/rules.json`, with the Worker-safe mirror in `scripts/link-policy.mjs` and a parity test.
- Copying and pasting between editors preserves the source profile: the copied fragment names it in `data-aurora-markup`, a paste into another profile converts it and reports `{ from, to }` through `markupclipboard`, and `formatMarkup()` unwraps an `sms:` or `tel:` anchor in email output instead of leaving a dead link.
- The reference save endpoints write a versioned `.markup.json` sidecar (with the legacy `.markup` file kept for older readers), atomically and only for metadata version 1. The editor sends `X-Aurora-Markup-Version: 1`; a version the server does not know is a 400 rather than a guess.
- `render()` and `formatMarkup()` accept the profile on the server as well: plain text, email attribute stripping and profile link filtering are shared with the browser, and the server returns the profile it actually rendered as `markup`.
- A plugin skipped by the current profile is visible: the root carries `data-plugin-skipped`, `pluginStatus()` and `getSkippedPlugins()` report it, and the About dialog lists the profiles each plugin supports. Collaboration accepts `resolveMarkupConflict(detail, editor)` returning `'remote'`, so a host can choose the peer's profile instead of blocking every patch.
- Ribbon fields keep their icon above their label for Paragraph styles, Font family, Font size, Text colour and Background colour. Justify is a labelled field like Fullscreen, and all Home-tab icons share the same top edge.
- Size budget: reconciled ceilings were raised for the documented profile link policy and autolink options.
- Size budget: reconciled ceilings were raised for the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout, and for the generated demo, example, language and reference payloads.
- Size budgets: the core, lite and full bundles, the collaboration, Markdown and link-check plugins and the playground, plugin-demo and example payloads were raised for typed links, profile round-trip, email lint, plugin profiles and drop handling.
- A saved document can carry its profile back: when no `markup` option is passed, the editor reads `data-markup` from its host, and `destroy({ restore: true })` writes it beside the restored document. `AuroraDocs.render()` takes `{ markup }` for a read-only view, and a dropped HTML selection now goes through `insertHTML()` instead of the browser's own insertion, so the sanitiser and the profile both apply. `test/markup-integration.mjs` covers reload, render and both drop paths.
- Links have a type in the dialog: Web address, Email address, Phone number or SMS number. Each writes its own scheme (`https:`, `mailto:`, `tel:`, `sms:`, optionally with an SMS body), checks the value before writing the `href`, and refuses an invalid value without closing. `AuroraDocs.normalizeLink()` and `linkTypeOf()` are the same checks for hosts; the sanitiser, Node renderer and PHP endpoint keep exactly those schemes plus `http`, relative paths and anchors, and drop `javascript:`, `data:`, `file:` and every other one. `test/link-types.mjs` covers the four types and the scheme list.
- Email output can be checked without rewriting it: `AuroraDocs.lintEmailMarkup(html)` reports classes, ids, responsive-picture attributes, players, data attributes, relative addresses and declarations a client drops. The reference save endpoints now validate the `X-Aurora-Markup` header (or the `markup` field), reject an unknown value with 400 and write `<id>.markup` beside the HTML, so a page can put `data-markup` on the host when it renders the document.
- A plugin can declare the profiles it works in (`profiles: ['html', 'email']`, or the `markup` alias). It is not initialised in another profile, so it cannot inject classes or media the profile would strip. Plain-text enforcement now runs only for a formatting, paste or drop input instead of scanning the document on every keystroke (a script-dispatched input without an `inputType` is still checked), and a repeated identical content-loss warning is throttled while every `markuploss` event still fires.
- Markdown export follows the current profile (`ed.getHTML()` first), and its `markdown:export` event carries `markup`, so an email or plain document exports what `save()` would have stored rather than the live rich DOM.
- Collaboration reports a profile switch at once. A peer that switches to the room's profile resumes without a re-handshake, and the `collab-markup` event carries `blocked: true` for a mismatch and `blocked: false` for the recovery.
- A `setMarkup()` switch is a history step: `undo()` restores the previous profile along with the formatting it had, and `redo()` applies the switch again. `onMarkupChange` reports inline styling the email profile drops as `styling`, and `setHTML()` / `insertHTML()` run the same count for host content — they emit `markuploss` with `{ source, change }` and warn instead of flattening silently. `confirmMarkup: 'dialog'` asks in the editor's own dialog, and `requestMarkup(mode)` is the awaitable form for a host that needs to wait.
- Drafts record the profile they were written in (`draft().markup`), and `save.markupField` posts it beside the content, so a server and a later restore both know what they have. `setHTML()` accepts `{ quiet: true }` for an internal restore that already asked.
- Collaboration peers exchange their markup profile with every message. A patch or snapshot from another profile is not applied — that would flatten it — and the mismatch is reported through `collab-markup` and a notification instead.
- The map plugin's tiles carry `data-aurora-no-resize`, which the sanitiser keeps and image resize ignores: clicking a map no longer shows resize or rotate handles, and `resizeImage()` / `rotateImage()` refuse a marked picture. `test/image-no-resize.mjs` covers the plugin and a marked picture.
- Plain text is enforced on browsers without `contenteditable="plaintext-only"`: formatting an engine injects through its own shortcuts is flattened on input with the caret kept, and `test/cross-browser.mjs` checks it on every engine.
- Email output now makes relative picture and link addresses absolute as well as player fallbacks, and `test/email-markup.mjs` checks the output contract: no classes, ids, responsive-picture attributes, players or layout declarations, plus image dimensions as attributes. `formatMarkup()` takes `{ document }` so a Node host can pass jsdom or linkedom instead of the browser DOM.
- `docs/PLUGINS.md` documents `plainSafe` and a markup-profile matrix naming every shipped plugin, and `test/plugins-markup.mjs` keeps the matrix complete. `test/i18n-preflight.mjs` fails fast when a default string is missing from `en.json`, `_template.json` or `qps.json`, and reports the dead-key count.
- Autosave and drafts are covered by the same guard: the `onMarkupChange` report names whether autosave or drafts will receive the converted document, an unguarded lossy switch with either enabled warns that the stored copies now hold it, and `restoreDraft()` asks (`confirmMarkup`) or warns before a restore that would flatten the stored rich draft with the current profile. `test/markup-modes.mjs` checks a cancelled switch writes neither, an allowed one writes the converted copy, and a refused restore leaves both the document and the stored draft untouched.
- `setMarkup()` no longer destroys formatting silently: before a switch that would discard it, `onMarkupChange(change, editor)` receives the old and new profile with counts of the formatting, media and attributes that would be lost (null when nothing would be), and returning `false` cancels the switch; `confirmMarkup: true` asks with a confirm whose text is a language string. Both run before anything is rewritten, and `test/markup-modes.mjs` checks the cancel, the allowed switch, the no-loss case and the confirm.
- `test/docs-markup-lists.mjs` compares the plain and email command lists in the options page with `MARKUP_OFF` and `PLAIN_SAFE`, so adding a command to a profile cannot leave the documentation behind. It runs in `npm run check` and the full suite.
- `AuroraDocs.formatMarkup(html, mode)` writes stored HTML in a markup profile without creating an editor — the pipeline `getHTML()` uses, so a saved document can become newsletter HTML or plain text before it is sent. It sanitises first, resolves relative media addresses in email mode against the page, and returns the rich HTML for an unknown mode. The API reference has a section for it and `test/markup-modes.mjs` checks it.
- `markup: 'plain'` now reaches plugin and extra commands: plain text runs only commands that declare `plainSafe: true` (save, undo and redo, find, print, read-only, fullscreen, the command palette, help and about do), and a command registered after init — a lazy plugin, a host script — is turned off at registration unless it opts in. Emoji no longer stays on the plain bar, and an explicit `features` entry still turns any command back on. `test/markup-modes.mjs` covers it with a synthetic plugin and a command added after init.
- Email markup no longer deletes a clip without trace: `<video>`, `<audio>`, `<iframe>`, `<object>` and `<embed>` are replaced by a plain link to the address they played (a `<video>` with a `poster` keeps that frame as an image inside the link), labelled with the element's `title` or `aria-label` when it has one. The link and the poster image carry an absolute address, resolved against the page, so a relative `src` still works in an inbox. An embed with no address still goes.
- A document-language option, `markup`: `'html'` (the default), `'plain'` or `'email'`. Plain text turns the formatting, insert, table, list, alignment, code-block and source-view commands off, asks the browser for `contenteditable="plaintext-only"` where it exists, and writes one `<p>` per line; markup handed to `setHTML()` or pasted is read for its words and its lines, and pasted or dropped pictures are refused. Email keeps the rich editor but writes newsletter-safe markup: inline `style` properties only, no classes, ids, `srcset`, `sizes` or `data-*`, `<picture>` reduced to its `<img>`, a `<figcaption>` turned into a styled `<p>`, and video, audio and iframes replaced by a link to what they played. `options.features` can turn a single command back on, `setMarkup()` switches at run time and rewrites the content, `AuroraDocs.MARKUP_MODES` lists the values, and the editor root carries `data-markup` for host styling.
- Switching `markup` from source view rewrites the source the reader is editing, not the hidden WYSIWYG copy behind it: edits typed in code view are carried into the new profile instead of being replaced by older content, the source no longer keeps markup the profile would strip, and a switch back to the rich editor starts from the rewritten source. `test/markup-modes.mjs` covers the switch from both views.
- A `markup` profile now reaches the toolbar layouts: a ribbon tab with no enabled command is left out (it already was), a grouped menu whose members the profile turned off is not rendered, and a ribbon whose tabs are all empty — plain text with the default ribbon, or a custom ribbon made only of formatting commands — falls back to the flat bar so save, undo and redo stay reachable instead of an empty strip. A profile switch back re-applies the grouping, so a menu's members do not reappear beside the menu that lists them. Grouped menus also appear in the default icon toolbar, which used to hide their commands without drawing a button to reach them — `markup: 'email'` with `toolbarMenus: true` now keeps Table, Image and Link inside Insert. They render at last on an editor whose plugins add no commands, too: the grouping used to run after the bar's final render, so `toolbarMenus` showed no menus at all without a plugin to trigger a redraw. `test/markup-modes.mjs` covers the ribbon and grouped-menu layouts for both profiles.
- The optional plugins' sections moved off the API reference: Word documents and PDF, collaboration, and the document outline with offline drafts now live on the plugin reference, with their old `api.html` bookmarks kept as index rows that link to the section's new home. The index rows carry each section's opening sentence when the manifest has no description for it, and a bookmarked row is highlighted on arrival. The generated-page table in `docs/DEVELOPING.md` now names every page in the manifest, and `test/docs-drift.mjs` fails when one is missing.
- The image dialog edits a `<picture>`'s `<source>` rows (srcset, media condition, type). Adding a source wraps the picture in a `<picture>`; removing every source unwraps it. `srcset` descriptors must be a positive number with `w` or `x` and each may appear once; more than 12 candidates drops the attribute, in the browser, the Node server and the PHP endpoint alike.
- Pasting a screenshot or an image copied from the file system inserts a picture (with the file name as alt), using the same 4 MB guard as a drop.
- A `<textarea>` can be the editor target, a field inside it or beside it in the same form, or the form itself can be the target: the editor then takes the textarea's place and leaves the rest of the form intact. The field named by `save.field` wins; a form with only one other textarea uses that one and keeps it in step on save: the editor starts from its `value`, hides the textarea and keeps it in the form, so native submits — in any save mode — post the edited document. `form.reset()`, `destroy()` and `initialContent` keep the field in step. The packed tarball ceiling moves to 2120 KB.
- `form.reset()` restores the content the editor started with and marks it clean. `destroy()` returns the document and `destroy({ restore: true })` writes it back into the container, keeping the form fields that live there. Those fields, hidden inputs and buttons in the container now survive initialisation in every save mode, not only `submitBy: 'button'`.
- Button-mode saves run constraint validation first and reject instead of claiming “Saved” when the form is invalid; the clicked submit button is carried through `requestSubmit()` (or `save({ submitter })`), and every submit path writes the current document into the field. A save-field name already used by radio buttons is rejected rather than posting two values.
- The accessibility check and the DOCX export report warn when alt text is only a file name, and a `<figure>` exports its caption as its own paragraph in Word instead of running it into the picture.
- The image dialog edits one picture at a time. Updating a picture in a shared `<figure>` keeps the other pictures, their captions and the figure; clearing **Wrap in figure** moves only that picture out. It also has a **Decorative image** switch, a **Remove element** action, and sizes that win over the resize plugin's inline style. A new picture is wrapped only when asked for.
- Figure cleanup matches a caption to the picture it belongs to, including a picture wrapped in a link or a `div`, and runs when the number of pictures changes instead of on every keystroke.
- Deleting a picture removes the `<figure>` it was wrapped in, along with that picture's `<figcaption>`, for the image command, the context menu and a native Backspace. A figure that still holds other images keeps them and their captions, and a figure with text in it is never removed. The caret stays where the picture was.
- The sanitiser keeps responsive images: `picture`, `source`, `srcset`, `sizes`, `loading` and `decoding`. Every `srcset` candidate must be relative or `http(s)`, so a `data:` or `javascript:` candidate drops the attribute. A dropped image over 4 MB is not embedded as a data URL; the file manager is offered instead, and pictures whose source fails get a dashed outline while editing.
- Embedding in a CMS: the stylesheet ends with a host-isolation layer that re-asserts dialog fields, menu chrome and the image resize handles, so a host's bare `input`, `button`, `dialog` or `div` rules (even with `!important`) no longer hide the handles or restyle the dialog. Menus and dialogs are body children, so an `overflow: hidden` or transformed panel cannot clip them, and the image handles are tested under a strict `style-src 'self'` policy.
- Tracked changes: consecutive deletions merge into one `<del>`; typing and pasting inside a deletion insert one `<ins>` after the run.
- Collapsed side toolbar (`sideToolbar: 'collapsed'`): a narrow Tools rail on the left or right opens the full toolbar as a panel over the page.
- Code view: common CodeMirror modes (`xml`, `javascript`, `css`, `markdown`, `python`, `sql`, `clike`, `php`) with their dependencies loaded in order; token colours are CSS variables.
- Rich-text editing with ranges, undo and redo, and code view (CodeMirror, optional; textarea fallback).
- Tables with merged cells, column resizing (saved in `<colgroup>`), row and column edits.
- Markdown import and export: nested lists, GFM tables, opt-in sanitised raw HTML, live conversion on Enter.
- Tracked changes (switchable), read-only, and a full lock (`locked`) for view-only use.
- Text direction (per block and per document), an RTL-aware alignment, and plain-text paste (Ctrl+Shift+V).
- Image resize and rotation; image slots (clickable image areas inside a block or template). The resize and rotate handles are in the keyboard tab order (arrows resize and rotate, Shift for 1 px steps) and the overlay is a labelled group rather than `aria-hidden`.
- Word `.docx` import and export, plus a print preview with page-aware print styles, through the optional DOCX plugin. Imports reject oversized or path-traversing archives and expose counts plus dropped headers, footers, footnotes and comments through `importReport()`.
- Real-time collaboration through the optional collaboration plugin: revision patches, presence, remote
  carets, BroadcastChannel between same-origin tabs or a WebSocket relay, snapshot resync, optional
authenticated REST snapshots and reconnect status callbacks.
- Plugins share one dialog kit instead of copying the same code into every file: `AuroraDocs.dialog` holds `escape`, `field` (a labelled field whose label points at its control), `input`, `checkbox`, `option`, `select`, `button` and `foot`, and `AuroraDocs.fetchJson` holds the JSON read. The plugin dialogs call it, so the cross-file duplication budget is back to 28 000 B with a 90-token run, down from 41 000 B and 100 tokens.
- The twelve plugins of the last batch were reviewed for weight and trimmed. Twenty-nine strings that no code read are gone in both languages, with one dead helper in collapsible, a duplicated table read and validation in chart, a copy of the same field list in cross-references and merge-fields, and the private line diff in version compare, which now uses the core's `AuroraDocs.diffHTML` and takes its dialog look from the stylesheet instead of inline styles. The twelve files are 70.8 KB minified, 9.9 KB less than when they shipped, and no plugin holds an unused string or function. Opening the chart, callouts and merge fields dialogs showed their real headings for the first time: chart read "Chart title" and the other two showed a missing key name, because a dialog with no title falls back to `<name>Title`. Each now passes a title string it already had.

### Interface
- Dialog form controls belong to the host page again: the editor's skin for `input`, `select` and `textarea` inside a dialog is now a plain default at zero specificity (`:where(…)`), so a CMS's form stylesheet is what its dialog forms look like instead of being overridden by the isolation layer's `!important` rules. The same holds for a dialog rendered inside the `.aurora` root, and the mobile font size and coarse-pointer minimum heights are zero-specificity defaults too; the isolation layer now leaves dialog form fields out entirely. Those defaults sit in the low-priority `aurora.fields` cascade layer, so an unlayered host stylesheet wins whatever its specificity and whichever sheet loads first; that covers the field layout too (the label column, a row's flex basis, the checkbox column and checkbox sizing), while the wrappers' display and gaps stay the editor's so a generic host `div` rule cannot pull a dialog apart. Buttons, menus and the image resize handles are still isolated, and the demo pages look unchanged when no host form CSS is present.
- Find and replace claims one of the 32 `::highlight()` rule slots when an editor builds its search UI and releases it on `destroy()`, so two live editors never share highlight names, however many editors a page creates and destroys over its life. A page with more than 32 open editors gets one warning and falls back to the old creation-order names. The language file (`<langPath><lang>.json`) is fetched and parsed once per `langPath` + `lang` for the whole page and shared by every editor that asks for it; a failed fetch is not cached and now warns once per file rather than once per editor, and `AuroraDocs.clearLanguageCache()` makes the next editor fetch it again. A per-instance `strings` override still wins.
- `AuroraDocs.create()` initialises every element its target names: a selector that matches several elements, or an array or `NodeList` of elements, gives each one its own editor, in document order. The promise still resolves with the first editor, so the return type is unchanged; a selector that matches nothing throws before any editor is built. Calling create() again on those elements reuses their editors instead of building a second one over the first, a host nested inside another host is skipped with a warning, and a failed init destroys the editors that call built so a rejected create() leaves nothing behind. `AuroraDocs.get(element)` and `AuroraDocs.instances()` reach the editors the promise does not carry.
- `AuroraDocs.createAll()` is the same one-call mount carried as an array: it resolves with every editor the call mounted or reused, in document order, while `create()` keeps its single-editor promise. `new AuroraDocs(selector)` and `AuroraDocs.get(selector)` warn once when the selector matches more than one element, because they use only the first; `AuroraDocs.get()` with no argument is the editor created most recently, and `AuroraDocs.destroyAll()` unmounts every editor and returns the count. `examples/multiple-editors.html` walks a class-selector page through all of it.
- `await editor.ready()` resolves when an editor is built, at once when it already is, and also when it is destroyed before it was ever built. `createAll()` settles when its eager editors are built, so with `initOnVisible` the editors after the first are still unbuilt at that moment; `Promise.all(editors.map((editor) => editor.ready()))` is the documented wait. A host skipped for sitting inside another host is now reported once per host rather than on every `create()` call, and the created list `createAll()` walks is keyed by instance instead of scanned, so mounting many hosts no longer pays a quadratic pass; the performance budget measured thirty-two hosts in one call for the first time.
- `adapters/auto.js` mounts every `[data-aurora-docs]` element when the document is parsed, so a page rendered by a CMS or a template needs no per-host script: options come from `data-aurora-options` as JSON (an unreadable value is reported once and the element gets the defaults), `data-draft-id` names the draft, and `AuroraAuto.init(root)` / `AuroraAuto.ready` cover a page that mounts its own markup later. It ships beside `adapters/element.js` and is not part of `dist/`.
- `examples/multiple-editors.html`'s three containers carry a `data-draft-id` and turn drafts on, and the draft documentation says why: a host named only by its position changes key when a same-tag sibling is inserted above it, so a list that can be reordered or that gains items should name its hosts.
- The Files page is navigable rather than one heading over 42 KB of tables: the size report now emits sections for bundle sizes, ceilings and caps, reference configurations, page and asset payloads, where the bytes come from, plugins and size history, so the page has an on-this-page list and an anchor per table. The size-tool documentation — exit codes, the ratchet, what a raise records — moved there from the API reference, which keeps a pointer to it.
- A size raise recorded from 2026-12-04 needs a reason of at least four words. The check is that the reason appears in `CHANGELOG.md`, and `"the"` appears in every changelog, so a truncated reason used to pass; the four page ceilings recorded on that date carried it and now say what happened: raised in the bulk raise for createAll(), id-less draft keys and the Files page split; the reason text was lost.
- Size budget: this batch moved ceilings and one cap for what it added — the core artifacts for `ready() and the single-pass created list`, `index.d.ts` to 36.6 KB for `the ready() method in the type declarations`, `files.html` for `the per-table sections and the ratchet documentation`, `changelog.html` for `the entries this batch adds to the changelog and the room for the line each raise records`, and `search.html` for `the new sections in the documentation`. The example-page payload cap moves to 212 KB brotli, because the German Markdown reference crossed 211 KB with the core's growth.
- Size budget: `README.md` and the `docs.html` page it renders grew for `the quick-start auto-mount path and the ready() method row`; `ready()` is now in the API reference's public method table, and the README quick start shows the `[data-aurora-docs]` markup that `adapters/auto.js` mounts.
- A container with no id keys its draft by its `data-draft-id` or its position in the page instead of the instance counter, so a class of editors keeps its unsaved copies when they are created in a different order after a reload.
- The API reference no longer carries the file layout or the size tables: the file layout and every size table moved off the API reference onto their own page (`files.html`, from `docs/FILES.md`), which takes a quarter off the largest documentation page and gives the size report one place to write.
- The plugin reference has its own page as well: the shipped plugin catalog, every plugin's options and API, and the notes for plugin authors moved off the API reference onto `plugin-reference.html` (from `docs/PLUGIN-REFERENCE.md`). The API reference keeps `## Plugins` with one row per moved section, each carrying that section's old anchor, so `api.html#templates-plugin` and the other bookmarks still resolve, and every plugin page links whichever of the two pages now owns its section.
- `create()` takes a different options object per element: an array by position or a function `(element, index)`. Option arrays are copied per instance, so a page cannot mutate one editor's list through another. `initOnVisible: true` defers the editors after the first until they scroll into view.
- The editor controls above moved four caps: `index.d.ts` to 36.3 KB, the source maps to 2850 KB, a plugin demo page to 108 KB on the wire and the largest example page to 211 KB brotli. The shared example shell also gains a rule that suppresses the host tooltip inside the 46px collapsed side panel, where it was clipped into a stray strip; its cap moves to 3.4 KB. The playground now defers every script and boots on `DOMContentLoaded`, so none of the core it loads blocks first paint; its parser-blocking budget is zero.
- Every editor can be named for assistive technology: `label` becomes the editor group's accessible name, falling back to the container's `aria-label` or `aria-labelledby`, so a page with several toolbars can tell them apart.
- Five tools moved from plugins into the core: find and replace (`search`), the word count
  (`wordcount`), image resize and rotate (`imageResize`), image slots (`imageSlots`) and the alt-text
  prompt (`altPrompt`). They load with `dist/auroradocs.js`, need no `plugins` entry and are
  configured with their own top-level option objects; the editor exposes `openSearch()`,
  `wordCount()`, `selectImage()`, `imageSlots()` and `checkAltText()` and their siblings directly.
  The five folders are gone from `plugins/`, the manifest, the registry, the package exports and the
  plugin catalog, and the documentation now describes them under options and API instead.
- The four camelCase redirect folders (`codeLang`, `cellStyle`, `googleFonts`, `themeSelect`) are
  gone; the alias map in the manifest and the loader still resolve those names, so a pre-1.0 page
  keeps working without the duplicate directories in the package.
- Four plugin names are kebab-case, matching every other plugin: `themeSelect` → `theme-select`, `codeLang` → `code-lang`, `cellStyle` → `cell-style` and `googleFonts` → `google-fonts`. The new name is used everywhere one appears: folder, manifest, `./plugins/<name>` export, the `plugins` array, the `pluginOptions` key (quote it in an object literal: `'google-fonts': { … }`), the editor's plugin API (`editor.getPlugin('theme-select')`), command names, demo and example pages, and the documentation. The plugin files themselves are unchanged. `plugins/manifest.json` also carries an `aliases` map, so a page that still passes `codeLang` (or `themeSelect`, `cellStyle`, `googleFonts`) keeps loading the modern file with a deprecation warning; the loader, the registry and `editor.getPlugin()` all resolve it.
- `AuroraDocs.loadPlugins()` pins every script to the SHA-256 in `plugins/registry.json` with Subresource Integrity, so a CDN or a tampered folder cannot swap a plugin between the manifest and the page. `verify: 'strict'` refuses an unpinned plugin, `'off'` skips the registry request, and the default `'auto'` warns and loads when the registry is unavailable. A refused script is reported as an integrity failure instead of a generic load error.
- Plugins can be removed at runtime: `editor.unloadPlugin(name)` runs its `destroy()`, deletes the commands it registered (and only those), drops its per-instance API and fires `pluginunloaded`; `loadPlugins()` can add it back. Loading a plugin the editor already has is now a no-op, so a `plugins` entry and a lazy load cannot run `init()` twice.
- The documentation site ranks a heading or keyword match above a passing mention, so a search for an option name lands on the table that documents it; the plugin catalog reports how many rows a filter matched, offers a Clear button and says when nothing matches; and every plugin page has a Copy snippet button for its load order.
- Packaging and documentation are now checked rather than asserted: a bundler/format matrix, a tarball publish audit, an integrity-pinned loader and unload lifecycle, alias resolution, a browser-capability matrix, example option tables and a shared example shell. This is the packaging and documentation follow-up batch.
- The demo page and the documentation pages style their own tooltips: a small `[data-tooltip]` rule shows the label on hover and keyboard focus. It lives in the page styles, not in the library stylesheet, which still ships no tooltip CSS for a CMS to override.
- Tooltips are the host page's: the editor draws no tooltip element and ships no tooltip CSS, so it no longer overlaps a CMS's own tooltips when embedded. Every toolbar button keeps the label twice — `data-tooltip="…"` for the host's tooltip styling and the same text in `aria-label` for assistive technology. In the 46px collapsed panel, where no tooltip can fit, each button also gets a native `title` from its label, except the font button, whose title names the current font and block.
- Dialogs opened from the editor are centred in both engines (inside AuroraBox's padding-free
  panel the dialog used to sit at the panel's left edge). The demo editor spans the full page width.
- Toolbar with optional grouped menus (`toolbarMenus`), shown as icon buttons or as a text menu bar
  (`toolbarStyle: 'text'`) with underlined access keys (I, R, V and M, while the bar has focus).
- `toolbar` declares the exact flat-bar order, with nested arrays as groups separated by a divider:
  `[['save'], ['bold', 'italic']]`. It takes precedence over `toolbarMenus`; the ribbon keeps its tabs.
- The flat bar is now labelled groups with one divider between them, roving arrow-key focus and
  `aria-keyshortcuts` on every control. Narrow widths fold trailing commands into **More** instead of
  wrapping without limit (`toolbarOverflow`), and **Customize toolbar** (right-click or the command
  palette) reorders groups and hides commands, remembered by `persistUI`. Code and read-only modes
  show a state chip, disable what cannot run, and the save button reports saving, saved and failure.
  On a fine pointer, `selectionToolbar` follows a selection and `contextualTools` adds table and link
  actions. Plugin commands place themselves with `toolbarGroup`, `toolbarBefore`, `toolbarAfter` and
  `toolbarOrder`; the command palette is a default flat-bar button.
- Documentation pages gain a generated "On this page" contents list, previous/next links, a search
  page that filters an index of every heading in the browser, per-plugin links to their own API
  section, and rendered `security.html`, `changelog.html` and `developing.html` pages. The shared
  shell adds a skip link, a labelled navigation, table header scopes, visible focus rings and print
  rules, and `index.html` now shows every option and nested field, checked by `docs-drift`.
- Size budget: contents list, previous/next links and cross-linked navigation for the generated pages (their HTML ceilings were remeasured).
- Size budget: the demo options block names every option, so `index.html` gets a 23 KB source ceiling.
- The API reference documents the six methods the coverage check exempted: `afterEdit`,
  `getColorAtCaret`, `tableSetCaption`, `tableSetScope`, `openToolbar` and `closeToolbar`.
- The docs machinery is smaller and stricter: one footer instead of a duplicate page lead, one search
  key handler instead of three, no allowlists in the theming, API, shortcut or sample checks, and a
  shortcut parser that reads commands spread over several lines.
- The documentation gains a troubleshooting page for the failures support handles most, generated
  styling and shortcut references, a compatibility matrix and an accessibility statement.
- Every documentation page now ends with the version and the Markdown source it was generated from,
  and search supports `/`, arrow keys and Enter.
- The examples gain `save-php/`, a complete sanitising PHP save and load endpoint with a demo page.
- The package cap grows for the documentation screenshots, the new reference pages and the PHP
example.
- Budget reasons, one line each: the troubleshooting page answers the failures support handles most.
- the theming page documents every CSS custom property
- the shortcuts page lists every default key
- the compatibility page states the supported browsers, runtimes and servers
- the accessibility statement records the WCAG target and known gaps
- search now covers the new pages and documents its keyboard navigation
- New checks keep the theming tokens, default shortcuts, API methods and events and documentation
  code samples honest: `docs-tokens`, `docs-shortcuts`, `docs-coverage` and `docs-samples`.
- The guide explains printing a page to PDF, and the developer guide says what the print rules keep.
- The developer guide states its size-budget rules once: the documentation page budget, hash and
  freshness notes sit under `Size budgets` as `Generated pages`, and the "Adding a page" steps match
  the current build.
- The npm README is the user guide again: install, environment, test and size-budget internals moved
  to `docs/DEVELOPING.md` (`developing.html`), and the README links to them.
- The dead static deploy configuration (`deploy.json`, `deploy/worker.js`) is removed: it pointed at
  the old `site/` output, and the documentation is served from the project root.
- The documentation is local HTML, not an online site: `npm run docs` writes the pages into the
  project root, which the existing local Apache vhost serves; no web server is bundled and nothing
  is published. `docs.html` is the guide, with `features.html`, `options.html`, `api.html`,
  `plugins.html` and one page per plugin, `examples.html`, `save.html`, `frameworks.html`,
  `a11y.html`, `migrating.html`, `translating.html` and `builder.html` beside it. Every page shares
  one navigation, so the documentation is cross-linked and `index.html` (the demo editor) links into
  it. The features and options pages carry the complete feature rundown and every top-level and
  nested option (including save, toolbar, drafts, ribbon, dialog, code-view, sanitize and print
  fields). The playground stays a separate local demo at `playground.html` and is not part of the
  documentation pages. The primary reference gains the complete shipped-plugin catalog (file,
  dependencies and examples), checked against `plugins/manifest.json`.
  The grouped bar is a text-level toolbar again: Page break, Code language and Cell style join
  Insert, Save and every plugin button join More, and contextual table/image/link commands never sit
  on a toolbar, while Code view, Fullscreen, Find and Table of contents stay one click away.
- Optional ribbon (`ribbon: true`): the toolbar as a tabbed Office 2007-style bar (Home, Insert,
  Review, View, More) with large labelled buttons, group captions and arrow-key tab switching.
- Ribbon layout object (`{ tabs, quickAccess, minimized, autoMinimize }`) for exact declarative tabs
  and a Quick Access Toolbar; adaptive whole-group overflow into a More flyout (one row on phones, two
  above), contextual Table/Image/Link tabs that activate on entry and restore the previous tab on
  leaving, a command palette (Ctrl/Cmd+Shift+P), and `persistUI` to
  remember the active tab, minimized state, pinned toolbar, theme, Quick Access and hidden tabs.
- Office-style Alt KeyTips for ribbon tabs and commands, and a user ribbon customizer for Quick Access,
  ordering and visible tabs.
- Heading outline and IndexedDB offline-draft plugins, an optional React adapter, and a pseudo-locale
  plus a portable RTL layout baseline (tolerant geometry rather than a screenshot hash) for layout
  regression checks.
- Table authoring from the ribbon: insert/delete rows and columns, merge/split, header row, caption and
  header scope, plus Alt+Arrow cell navigation with a "Row N, column M" announcement.
- Phone layout (`mobileToolbar: 'auto'`): fixed bottom toolbar, 44 px targets, 16 px dialog inputs and
  a floating Format action that opens a full-width selection bottom sheet.
- Fullscreen as a plain toolbar button (F11 also), auto-hide toolbar with a pin, sticky toolbar.
- Popovers and context menus float over the page, anchored to their control and kept in the viewport.
- Tooltips on the page, dialog transitions (configurable), dark, light and sepia themes.
- Search and replace in a footer slot; word count; character limit; status bar.

### Plugins (shipped)
Templates, Blocks (snippets), Search, Markdown, Table of contents, Revisions, Comments,
Character limit, Spell-check, Block outlines, Image resize, Spreadsheet paste (Excel, Calc),
OpenStreetMap, SEO check (in-place marks, busy overlay), Google Fonts, Theme selector,
Code-block language, Table cell styling, Slash commands, Link suggestions, Alt-text prompts,
Footnotes, Link checker, Accessibility checker, Revision diff, Text direction, Mentions (fixed or server-backed),
DOCX import/export, real-time collaboration, equations (TeX to HTML and OMML) and offline drafts.
- Every plugin page is a live demo: `plugins/<name>/index.html` mounts a real editor with the plugin loaded, in the same order as the snippet under it. Demo content and the plugins that need a server are declared once, in `scripts/plugin-demos.mjs`.
- Demo pages are build output: `plugins/*/index.html` is ignored by git and excluded from the npm tarball, and `test/pack-budget.mjs` fails if one is ever shipped.
- The manifest carries a `description` and an `api` anchor on every entry, `content` for a plugin that reads a folder, and `note` when the name misleads. `plugins/manifest.schema.json` states the shape; `test/plugin-manifest.mjs` enforces it and checks that every content index names files that exist.
- `require('auroradocs/plugins/<name>')` resolves a plugin's minified file, and `test/package-install.mjs` resolves all of them from a clean install. The skeleton moved to `plugins/_template/plugin.js` so nothing shipped is a loose file in `plugins/`.
- `docs/PLUGINS.md` (the “Plugin guide” page) documents the folders, manifest fields, demo content, packaging and the checks behind them.
- The demo check no longer trusts a status line: every mounted page must render an editor with height and a toolbar, and the eight plugins whose command answers a bare click are clicked on every run (`interact` in `scripts/plugin-demos.mjs`).
- Content indexes are validated like code: known keys only, unique ids, a `mode` of `locked` or `inline`, and every referenced file present. The guide documents the keys in a table.
- The “Try it” section has an id and is in the search index: the 38 demo sections are indexed, so their text can be found from the search page by its own words.
- The catalog separates base modules from optional plugins and links each source file: the catalog splits base modules from plugins, links every source file and points at the generated registry. Links both ways: the gallery links the plugin pages each example loads, so the example and its plugins can be walked in both directions.
- `./plugins/<name>` subpaths are generated from the manifest by `npm run exports:write` and checked in `npm run check`; `package.json` declares `sideEffects` for `plugins/**/*` — a plugin lives two levels down, so `plugins/*` would cover none of them — and the guide explains that they register on a global rather than exporting values; `test/pack-budget.mjs` matches the patterns against every shipped plugin file.
- `plugins/registry.json` records every entry with its file sizes and SHA-256 hashes, written by `npm run registry:write` and checked by `npm run check`, for a CDN listing or an integrity pin.
- `test/plugin-template.mjs` loads the shipped skeleton against a stand-in editor, so an API change breaks the check before it breaks the guide. And the builder names the content folders a selected plugin needs copied, and the CSS, icons and language files the snippet leaves out; the plugin demo pages have their own payload ceilings.

### Document fidelity, print and integrations
- Saving inside a `<form>`: `save.submitBy: 'button'` writes the sanitised HTML into the form's named field and submits the form, so a server-rendered page saves on a plain page post; `'ajax'` (the default) keeps posting to `save.url`. Form controls that sit inside the editor's container (hidden fields such as a CSRF token, and buttons) are left in the container instead of being deleted at init.

- DOCX headers, footers, footnotes, endnotes, comments, page breaks, list numbering (`type`/`start`),
  tracked changes, image alt text and the document language are imported and exported. `exportReport()`
  lists accessibility problems and `exportBuffer({ gate: 'warn' | 'block' })` acts on them; the DOCX
  fixture corpus checks import, re-export and re-import against a LibreOffice oracle.
- Print page setup (`print: { pageSize, margin, header, footer, pageNumbers }` plus `title`):
  `@page` margin boxes, running header and footer with `{title}`/`{date}`/`{url}` tokens, PDF
  bookmark levels on headings, repeated table headers and `insertPageBreak()`/the `pageBreak` command.
- Collaboration conflicts keep the writer's text: a `409` replays the local journal onto the server
  copy and reports the replaced copy through `conflict()` and `collab-conflict`; nothing is discarded
  silently. Offline drafts can be encrypted with a passphrase, register the shipped service worker,
  and resolve sync conflicts explicitly with `resolveSync()`.
- Equations plugin: a TeX subset renders to sanitised HTML (TeX kept in `title`) and to OMML for DOCX.
- `<aurora-docs>` custom element in `adapters/element.js`: attributes for content, placeholder, lang,
  theme, ribbon, read-only and paths; `ready`, `value`, `setHTML()`, `save()` and bubbling
  `aurora-ready`/`aurora-change`/`aurora-save` events.
- Trusted Types: every HTML write goes through `AuroraDocs.setHTML()` and an `auroradocs` policy, so
  the editor runs under `require-trusted-types-for 'script'`.
- `server/render.mjs`: DOM-free sanitiser, renderer and text extractor for stored HTML, checked
  against the browser's allowlists.
- New checks: Trusted Types under a real CSP, print page setup, 50k-word document budgets, language
  coverage and placeholder parity, the plugin contract across every shipped plugin, the custom
  element, the server renderer and the DOCX corpus. A CI workflow runs the suite.
- `docs/MIGRATING.md` and `examples/web-component.html`.

### Build and tests
- `dist/plugins/` mirrors every minified plugin, including lazy chunks, so `dist/` is a complete build; the mirror is checked, hashed and included in the package.
- `dist/` is self-contained: `dist/plugins/` also mirrors each plugin's readable scripts, CSS, content, schema, manifest and registry, `dist/icons/` holds the final icon set and `dist/lang/` the language files.
- Dependency and CI health follow-ups: every workflow that checks out `AuroraToasts` now explains that Dependabot pull requests need a read-only `AURORA_TOASTS_TOKEN` Dependabot secret when that checkout fails; the full-suite budget is 30 minutes with its reason recorded in `size-budget.json`; a weekly `action-pins` workflow checks every pinned action commit against its version tag; each new size history row records the esbuild and Terser versions and the size page shows them beside Node; the generated size page lists every raised ceiling and cap (raw, gzip, brotli, brotli9, wire, htmlKB and maxKB) as one compact row per file and metric, with every raise as a date and from→to KB and reasons linked in `size-budget.json`; `docs/DEVELOPING.md` has a dependency upgrade checklist with exact commands; all development tools use exact versions; a weekly `browser-review` job in `cross-engine.yml` flags a newer Playwright release; `playwright-core` and the CI browser builds are now 1.66.1; and the weekly size ratchet commits `docs/FILES.md` with the other generated files it rewrites.
- Each page entry carries its `menu`, so the navigation groups live on the page set and `NAV_GROUPS` is gone. A page outside the short flat bar must name a menu, which keeps the phone row short as pages are added. The README and developer-guide page lists are written from the same manifest by `npm run docs:pages`.
- The generated README page list and developer-guide table read like the hand-written ones they replaced: a page's `note` is the bracket after its name in the README (`docs.html` (this guide), `cms.html` (the CMS guide)), a `tableNote` the bracket after its source in the table (`docs/DEVELOPING.md` is this page), and a generated source is written as code (`plugins/manifest.json`, `scripts/build-builder.mjs`). Both lists still come from `scripts/docs-pages.mjs`.
- The build writes `sitemap.xml` and `robots.txt` only when `--origin` or `AD_DOCS_ORIGIN` names the address the pages answer on. Without one it writes neither file and removes an older copy, so a public host never serves a sitemap of `http://localhost:8080` links. `docs-redirects.conf` holds page paths only and is always written. The build checks the manifest before it writes anything. Every page gets a `<meta name="description">` from its opening sentence. A moved page can keep its old address in `oldTargets`.
- New checks: every search result names a page and anchor that exist, every page is in the search index, every page has a description, the page lists match the manifest, and an open menu stays inside a short window.
- The bundle builder's bar draws the same three menus as every other page, from `navigation()` in `scripts/docs-pages.mjs`, so a phone gets the same short row there. The check opens `builder.html` at 360 px with the other pages.
- The navigation menus sit in `scripts/docs-pages.mjs` beside the page list, so the page set and its menus are one manifest. `test/docs-drift.mjs` fails when a menu names a page the set does not have, or puts one page in two menus.
- The shared page CSS is compacted by a scan that copies quoted text unchanged, so a value such as `content: "A, B"` keeps its spaces and punctuation. `test/docs-structure.mjs` parses the readable shell CSS and each page's compacted copy, and fails when the two differ.
- The documentation build covers the host's edges. With an origin, every page carries a `<link rel="canonical">` and an `og:url` for link previews, the sitemap gives each Markdown page a `<lastmod>` from the newest commit that touched its source, and `404.html` (same navigation) is written for an address that matches no page. `npm run docs:origin` runs the build with the address from `AD_DOCS_ORIGIN`. The sitemap's scope is checked: documentation and plugin pages only, never the editor demo, the example pages or the not-found page. A page description is cut between words at 160 characters, and the build refuses a page without one or two pages that share one. The reuse digest hashes all of `scripts/`, and a check reads the drawn navigation bar to prove each menu holds every page once, in reading order.
- The documentation navigation is three menus (Plugins, CMS and More) instead of 28 links in one row, so it wraps on a phone instead of scrolling sideways. The shared page CSS is compacted to pay for the menus, and the two page ceilings raised for the CMS link are back at their old values.
- The CMS jobs have their own page: `cms-operations.html` (from `docs/CMS-OPERATIONS.md`) covers the index, redirect and publish jobs, and the README names every generated page. `test/docs-drift.mjs` fails when a page in the manifest is missing from that list.
- The examples are easier to find and follow: the gallery links the browser save page and lists the two server example folders, the TODO example's published list follows the editor, and `--site` refuses dot files and `node_modules`. New checks cover those refusals, the pre-ticked catalog, the live published list, the server-rendered tick and axe after a click.
- Size budget: `changelog.html` htmlKB ceiling raised to 319.5 KB (the changelog records the TODO list size raises).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 145.5 KB (the checklist section documents the TODO example).
- Size budget: `features.html` htmlKB ceiling raised to 20 KB (the plugin list now names all 48 files).
- Size budget: `examples.html` htmlKB ceiling raised to 50.2 KB (the TODO list example appears in the gallery).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 108 KB (the TODO list example and its documentation).
- Size budget: `changelog.html` htmlKB ceiling raised to 317.9 KB (the changelog records the worker audit, host guard and checklist strike-through work).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1329.9 KB (the worker audit, host publish guard and checklist strike-through grew the full bundle).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 298.6 KB (the worker audit, host publish guard and checklist strike-through grew the full bundle).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 349.2 KB (the worker audit, host publish guard and checklist strike-through grew the full bundle).
- Size budget: `changelog.html` htmlKB ceiling raised to 316 KB (the changelog lists the publish queue work and its two size raises).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1329 KB (the publish queue shows overdue rows, a warning badge, the published time and the next due time).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 686 KB (the publish queue shows overdue rows, a warning badge, the published time and the next due time).

- Size budget: the plugin-set cap moved to 387 KB minified and 123 KB brotli (the publish queue host loop, details, clock, focus and cap checks).
- Size budget: `changelog.html` htmlKB ceiling raised to 314.9 KB (the publish queue changelog rows grew).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 144.5 KB (the publish queue reference grew).
- Size budget: `changelog.html` htmlKB ceiling raised to 313.5 KB (the publish queue changelog row grew).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 107 KB (the publish queue reference grew).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 298.2 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1326.6 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 270.5 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 348.8 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 171.6 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 685 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 159.4 KB (the publish queue host loop and clock checks).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 197.6 KB (the publish queue host loop and clock checks).
- Size budget: the pack's unpacked cap moved to 10.5 MB and the plugin set to 381 KB minified and 121 KB brotli for the publish queue's settled lists, timed notice, badge and focus work and the reference page that describes them.
- Size budget: `changelog.html` htmlKB ceiling raised to 311.6 KB (The changelog records the publish queue work and its measured size raises.).
- Size budget: `files.html` htmlKB ceiling raised to 146 KB (The queue reference is longer; the generated file list follows it.).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 142.2 KB (The publish queue reference documents the new prompt, timeout, focus, badge and copy behaviour.).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 104.9 KB (The publish queue reference documents the new prompt, timeout, focus, badge and copy behaviour.).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 295.3 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1313.3 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 345.2 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 170 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 141.2 KB (The publish queue reference documents the new prompt, timeout, focus, badge and copy behaviour.).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 103.9 KB (The publish queue reference documents the new prompt, timeout, focus, badge and copy behaviour.).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 294.3 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1312.3 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 266.7 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 344.2 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 169 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 679.2 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 157 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 195.5 KB (The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list.).
- Size budget: `changelog.html` htmlKB ceiling raised to 308 KB (the publish queue resize note and its size entry).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 677.5 KB (the publish queue refits its lists when the window is resized while its dialog is open).
- Size budget: `changelog.html` htmlKB ceiling raised to 307 KB (the publish queue entry names the large-index scrolling).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 293.4 KB (the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1308 KB (the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 266 KB (the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 342.9 KB (the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body).
- Size budget: `changelog.html` htmlKB ceiling raised to 306 KB (the publish queue entry now describes the filter-only reveal of published rows).
- Size budget: `files.html` htmlKB ceiling raised to 144 KB (the FILES table follows the simplified publish queue file).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 265.6 KB (the publish queue was simplified: one timer stop path, no showPublished, one zone lookup).
- Size budget: `changelog.html` htmlKB ceiling raised to 305.6 KB (the publish queue entry lists the phone footer fix and the copy button move).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1307 KB (the copy button moved to the due count line so the footer fits two buttons at phone width).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 342.5 KB (the copy button moved to the due count line so the footer fits two buttons at phone width).
- Size budget: `changelog.html` htmlKB ceiling raised to 305 KB (the publish queue entry lists the new dialog and notice behaviour).
- Size budget: `files.html` htmlKB ceiling raised to 143.4 KB (the FILES table lists the larger publish queue file).
- Size budget: `changelog.html` htmlKB ceiling raised to 304.6 KB (the publish queue entry lists the new dialog and notice behaviour).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 140.5 KB (the publish queue section documents its refresh, groups, filter, options and notice rules).
- Size budget: `changelog.html` htmlKB ceiling raised to 302.3 KB (the publish queue entry lists the new dialog and notice behaviour).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 103.2 KB (the publish queue section documents its refresh, groups, filter, options and notice rules).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 292.9 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1306.2 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 265.4 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 342.3 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 168.6 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 676.5 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 156.5 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 194.2 KB (the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1293 KB (Publish-queue dialog layout: the Due badge shares the title line).
- Size budget: `files.html` htmlKB ceiling raised to 142.5 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `changelog.html` htmlKB ceiling raised to 301.5 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 289.9 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 138.7 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `search.html` htmlKB ceiling raised to 156.4 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `api.html` htmlKB ceiling raised to 129.4 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 102 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `docs/API.md` raw ceiling raised to 86 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 289 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1292 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 263 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 339 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 167 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 669 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 155 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 192.2 KB (Checklist plugin and the full toolbar name list in the docs).
- Size budget: `files.html` htmlKB ceiling raised to 142 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `changelog.html` htmlKB ceiling raised to 299.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `index.d.ts` maxKB cap raised to 52 KB (save.dataField in the type surface).
- Size budget: `options.html` htmlKB ceiling raised to 53 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `save.html` htmlKB ceiling raised to 21 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `files.html` htmlKB ceiling raised to 140.1 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `api.html` htmlKB ceiling raised to 119.8 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `playground.html` gzip ceiling raised to 184.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 288.7 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1285 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 261.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 337 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 532 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 143.8 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 565.5 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 151.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 565.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 151.6 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 665.8 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 271.4 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 289.4 KB (CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data).
- Size budget: `changelog.html` htmlKB ceiling raised to 294.4 KB (record the save data sizes and docs).
- Size budget: `files.html` htmlKB ceiling raised to 139.6 KB (record the save data sizes and docs).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 563.9 KB (record the save data sizes and docs).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 530.3 KB (send CMS data with the editor save).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 563.8 KB (send CMS data with the editor save).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 563.9 KB (send CMS data with the editor save).
- Size budget: `index.d.ts` maxKB cap raised to 51.4 KB (send CMS data with the editor save).
- Size budget: `index.d.ts` maxKB cap raised to 51.2 KB (declare the shared AuroraDocs.escapeText helper the plugins call).
- Reconciled size ceilings: CMS dialog review: phone-width field layout, picker and compare styles, and the workflow panel in read-only; the builder page's wire budget follows the larger stylesheet.
- Reconciled size ceilings: the CMS follow-up batch: revision data, review lock, redirect rules, index link check, term list, compare, server search, CMS host and guides.
- Reconciled size ceilings: CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides.
- Reconciled size ceilings: the shared content-index module and its thin plugin wrappers.
- Reconciled size ceilings: the eight CMS follow-up plugins, their pages and docs.
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 124.2 KB (the CMS plugin catalog rows and sections).
- Size budget: `files.html` htmlKB ceiling raised to 135.5 KB (the CMS plugin file list and their docs).
- Size budget: `index.d.ts` maxKB cap raised to 47.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 123.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `search.html` htmlKB ceiling raised to 142 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `builder.html` htmlKB ceiling raised to 21.4 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `plugins.html` htmlKB ceiling raised to 23.2 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `api.html` htmlKB ceiling raised to 117 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 90.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `playground.html` brotli ceiling raised to 155.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `playground.html` gzip ceiling raised to 181 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 267.8 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1167.8 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 242.9 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 310.4 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 153.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 605.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 142.5 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 176 KB (the CMS plugins, grouped builder and email-export follow-ups).
- Size budget: `changelog.html` htmlKB ceiling raised to 292 KB (the CMS plugins, grouped builder and email-export follow-ups (room for the raise record itself)).
- Size budget: `changelog.html` htmlKB ceiling raised to 291 KB (the German template language, layout identity and export-dialog batch (room for the raise record itself)).
- Size budget: `files.html` htmlKB ceiling raised to 133.4 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `changelog.html` htmlKB ceiling raised to 285 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 118.7 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 299.9 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 530.2 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 563.8 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 583.8 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 138 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 169.6 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `changelog.html` htmlKB ceiling raised to 282.3 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 118.2 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 86.1 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 68.9 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 259 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1125.8 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 235 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 299.4 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 529.7 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 563.3 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 148 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 583.3 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 137.5 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 169.1 KB (the German template language, layout identity and export-dialog batch).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 137.2 KB (the template picker's per-language bodies and exported lang attribute).
- Size budget: `changelog.html` htmlKB ceiling raised to 281.9 KB (the template picker's German entries and bodies).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 117.2 KB (the template picker's per-language index entries and German bodies).
- Size budget: `changelog.html` htmlKB ceiling raised to 280.3 KB (the template picker's per-language index entries and German bodies).
- Size budget: `common` wire ceiling raised to 137.3 KB (the template picker's per-language index entries and German bodies).
- Size budget: `common` brotli ceiling raised to 116.5 KB (the template picker's per-language index entries and German bodies).
- Size budget: `common` gzip ceiling raised to 136.5 KB (the template picker's per-language index entries and German bodies).
- Size budget: `playground.html` brotli ceiling raised to 149.4 KB (the template picker's per-language index entries and German bodies).
- Size budget: `playground.html` gzip ceiling raised to 174.2 KB (the template picker's per-language index entries and German bodies).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1113.4 KB (the template picker's per-language index entries and German bodies).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 232.7 KB (the template picker's per-language index entries and German bodies).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 296.4 KB (the template picker's per-language index entries and German bodies).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 578.8 KB (the template picker's per-language index entries and German bodies).
- Size budget: `files.html` htmlKB ceiling raised to 132 KB (the new content-index schema row and check list).
- Size budget: `changelog.html` htmlKB ceiling raised to 279 KB (the export's palette, layout choice, multipart .eml and the new checks).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 147.4 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 116.1 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `changelog.html` htmlKB ceiling raised to 275.8 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 84.4 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `common` wire ceiling raised to 137.1 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `common` brotli ceiling raised to 116.4 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `common` gzip ceiling raised to 136.3 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `playground.html` brotli ceiling raised to 149.3 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `playground.html` gzip ceiling raised to 174 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 256.1 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1111.5 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 232.3 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 295.8 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.min.css` raw ceiling raised to 97.8 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 578.2 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 137.1 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 168.2 KB (the export's brand palette, layout choice, multipart .eml and image-blocked preview).
- Size budget: `files.html` htmlKB ceiling raised to 130.8 KB (the file list records the larger export bundles).
- Size budget: `changelog.html` htmlKB ceiling raised to 274.1 KB (the changelog records the export follow-ups).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 114.1 KB (the generated reference page carries the export documentation).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 82.5 KB (the reference documents the responsive export, the merge-tag list and the grouped picker).
- Size budget: `common` wire ceiling raised to 135.9 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `common` brotli ceiling raised to 115.3 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `common` gzip ceiling raised to 135.2 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `playground.html` brotli ceiling raised to 148.2 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `playground.html` gzip ceiling raised to 172.8 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 254 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1103 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 230.3 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 293.1 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 146.5 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 574.7 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 135.9 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 167 KB (the email export's responsive and dark rules, preview widths and merge-tag list).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 111.2 KB (the reference documents the email export options and client table).
- Size budget: `changelog.html` htmlKB ceiling raised to 269.7 KB (the changelog records the email export work).
- Size budget: the pack's unpacked cap moved to 9.4 MB for the email export's Outlook tables, palettes, plain-text part and dialog options.
- Size budget: the pack's unpacked cap moved to 9.6 MB for the export's brand palette, layout choice, multipart `.eml`, image-blocked preview, CSV download and the new string, icon and end-to-end checks; the full bundle and the reference configurations took the ceiling room their floors allow.
- Size budget: the shared example-page ceiling moved to 258 KB brotli and the plugin demo wire ceiling to 136 KB, since every example and demo page carries the rebuilt export engine.
- Size budget: the templates content folder moved to 12 KB and the `plugins` totals to 285 KB minified and 90.5 KB brotli for the itemised receipt, the compliance footer and the grouped picker.
- Size budget: `plugins` totals moved to 280 KB minified and 88.5 KB brotli for the rebuilt export engine.
- Size budget: `files.html` htmlKB ceiling raised to 129.6 KB (the file list records the larger email export bundles).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 80.1 KB (the plugin reference documents the email export options and its client table).
- Size budget: `common` wire ceiling raised to 134.1 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `common` brotli ceiling raised to 113.7 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `common` gzip ceiling raised to 133.4 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `playground.html` brotli ceiling raised to 146.6 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `playground.html` gzip ceiling raised to 171 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 251.2 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1091.3 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 227.7 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 289.9 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.min.css` raw ceiling raised to 96.6 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 144.9 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 568.6 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 134.7 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 165.3 KB (the email export's Outlook tables, palettes and dialog options).
- Size budget: `changelog.html` htmlKB ceiling raised to 265.9 KB (the changelog records the full bundle's new ceilings).
- Size budget: `files.html` htmlKB ceiling raised to 128.2 KB (the generated file list now records the rebuilt full bundle).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1071.9 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 142 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 131.9 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 161.9 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 557 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 246.6 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 223.6 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 284.4 KB (the full bundle now ships the email export and four newsletter layouts).
- Size budget: `changelog.html` htmlKB ceiling raised to 264.5 KB (the templates email export's budget lines and reconciled ceilings).
- Reconciled size ceilings: the templates email export, its copy dialog and the plugin totals it moves, with the example pages that share the stylesheet.
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 108.5 KB (the email export's documentation and the caveat it keeps).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 78.3 KB (the email export's documentation and the caveat it keeps).
- Size budget: `common` wire ceiling raised to 130.5 KB (the templates email export).
- Size budget: `common` brotli ceiling raised to 110.5 KB (the templates email export).
- Size budget: `common` gzip ceiling raised to 129.5 KB (the templates email export).
- Size budget: `playground.html` brotli ceiling raised to 143.5 KB (the Templates email export, its copy dialog and the inline-style strings).
- Size budget: `playground.html` gzip ceiling raised to 167.5 KB (the Templates email export, its copy dialog and the inline-style strings).
- Size budget: `files.html` htmlKB ceiling raised to 127 KB (Templates docs grew: network-first content, search, preview, print and label notes).
- Reconciled size ceilings: templates: network-first content, narrow/print rules, image preview, search and labels.
- Reconciled size ceilings: email template cards and the image picker.
- Reconciled size ceilings: the dialog field observer for late controls.
- Reconciled size ceilings: the fullscreen style context layout coverage.
- Reconciled size ceilings: the fullscreen style context preservation.
- Reconciled size ceilings: the fullscreen breakout out of transformed parents.
- Reconciled size ceilings: the templates, dialog fallback and wire history batch.
- Reconciled size ceilings: CMS form styles layer ordering and opt-out.
- Reconciled size ceilings: the cascade-layer limitation and its fix in the API reference.
- `test/css-fields.mjs` fails the build if any `!important` declaration in `css/auroradocs.css` styles an `input`, `select` or `textarea` under `.aurora-dialog` or `.aurora-field`, including inside `@media`, `@supports` or `@layer`; it checks itself against a planted re-pin and a control sheet and runs no browser.
- Reconciled size ceilings: the form-styling note for dialogs inside the editor root.
- Reconciled size ceilings: each demo's setup source, the scripts it loads and a copy button in the gallery; the dialog form-styling note in the docs.
- Each demo page's setup source is checked against the `create()` call the page really runs, comparing the option names each side sets, so a hand-copied snippet cannot drift from the code the way the option tables' Default column used to; the blocks that had already drifted now list every option their page sets.
- The demo source is now runnable and reachable: every setup block is self-contained (no undeclared `editor`, `html` or top-level `await`), every page has `#setup` and the gallery links to it, and each gallery card shows the source, the scripts and stylesheets the page loads, and a copy button. Every block is compile-checked, its short literal values are compared with the page's call, the AuroraFM, `render()` and `<aurora-docs>` samples are checked the same way, and `--write` repairs a block's keys from the script. The extraction lives in one module used by the docs build and the test, the gallery escapes the sample before inserting it, code blocks are kept out of the search index, and the backend tag reads the page's scripts rather than a snippet that merely mentions an endpoint.
- The duration history drops a timing recorded before the machine fingerprint existed when a stamped run arrives, keeping its outcome for the flake ledger, so the kept file no longer carries a duration nothing may compare; the docs build's reuse path is checked by rebuilding and expecting the unchanged-inputs message.
- Reconciled size ceilings: show each example's full setup options in the gallery.
- Reconciled size ceilings: show every example's setup source in its page and in the gallery.
- Reconciled size ceilings: document the duration gate's machine-aware history, limit raises and CI reporting.
- Each recorded run carries a fingerprint of the machine that took it, and a check's duration is compared only with runs from the same machine, so a runner image change or a faster laptop cannot name every check as slower at once; a row from before the fingerprint existed is reported as not compared. The gate's `check-duration-<name>` entries are kept out of the intermittent-check ledger, so the flake issue is opened only for a real check.
- A per-check limit is raised from a measured run rather than a hand edit: `check-durations --raise <check> --reason '<why>'` rewrites the suite line to `launch <limit>`, keeps the reason above it, and refuses an unmeasured check, one the suite does not run, a reason under ten characters, a limit that is still comfortable, or a fixed-port `run_alone` check; `--summary` renders the near-limit checks as a markdown table for the step summary.
- A killed check is reported as `timed out at its 150s limit` instead of pointing at the log the kill truncated, the summary lists the three checks closest to their own limit beside the eight slowest, a `--jobs` run says it recorded no timings, and `SUITE_DURATION_FAIL=never` reports a total over its budget without failing it.
- CI appends the duration gate's table to the run's step summary and sets `SUITE_DURATION_FAIL=never` beside `CHECK_DURATION_FAIL=never`; `test/workflows.mjs` asserts both levers and the summary step, so a shared runner that crosses a limit measured on a developer machine reports it instead of reddening a correct change.
- The dispatch gate is covered behaviourally: a field holding focus warms no icons until a real key press, an editor destroyed before its scheduled idle callback fetches nothing and raises no error, and destroying one of two editors leaves the survivor's gate intact while warming neither's icons.
- `build-docs.mjs` reuses the pages of an unchanged tree: it hashes the docs, examples and plugins it renders and writes nothing when every page is present and newer than its sources, with `--force` for a caller that needs the write.
- A full local run prints `--- checks that got slower` with one line per check that took more than 50% and 2 s longer than the median of the runs the history kept, so a check creeping toward its timeout is visible to whoever ran the suite instead of only in CI's step summary.
- Reconciled size ceilings: the prefetch gate waits for a click or key press and the size tooling gains a duration gate.
- A check close to its own `timeout` now fails at 90% of the limit and is named from 60%, with the arithmetic in `scripts/check-durations.mjs` and both branches covered by `test/check-durations.mjs`; `CHECK_DURATION_FAIL=never` reports without failing, which CI sets because a shared runner is not the machine the limits were measured on. `reconcile-caps` runs under the slow-check limit, so the cap audit is not the first check to time out there.
- A cap raise now appears in the generated ceiling-changes table beside the ceilings, and a cap history that moves down is a failure rather than a silent hand edit, so the reason a cap keeps is one the documentation shows.
- `scripts/run-history.mjs` keeps each check's duration beside its outcome and names a check slower than the median of the runs it kept, so creep is visible before the 60% note.
- `sizes:reconcile` announces a budget move as `Reconciled size ceilings: <reason>.`, so the reason reads as a sentence instead of the object of "raised for".
- Reconciled size ceilings: the prefetch gate waits for the first interaction and the size tooling grows.
- Size budget: reconciled ceilings were raised for the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes.
- `npm run sizes:raise` measures only the ceiling it is moving instead of running the whole report, so a raise no longer builds the leave-one-out core and recompresses every page to read one number. It also accepts `maxKB` for `index.d.ts`, the example stylesheets and both icon transports, and those caps now keep the same reason-bearing history as a ceiling, so `sizes:reconcile` and the raise tool are audited alike.
- Each generated page is compared with the Markdown `DOC_PAGES` renders it from, so every Markdown-backed page is checked against its own source rather than the seven a hand-written map remembered; the map is gone.
- The full suite fails a check that uses 90% of its own timeout and names one that crosses 60%, so a check creeping toward a timeout is raised deliberately. A new `reconcile-caps` check runs `sizes:reconcile` against doctored caps and proves an icon overage raises the icon's own cap instead of `index.d.ts`'s.
- `npm run sizes:raise` builds the generated page it is raising, before and after the changelog line it writes, so a page ceiling is no longer refused for the staleness the raise creates.
- The icon transports are capped where they ship: `icons/sprite.svg` and `icons/inline.js` each hold a `maxKB`, so the plugin icons the sprite now carries cannot grow it unchecked. `build-icons` reports the named and plugin counts it writes, and `docs/DEVELOPING.md` describes what `icons/names.json` carries.
- The pack budget's compression ratio may sit at most `maxRatioSlack` above the measured ratio, so the derived tarball ceiling cannot drift from the tree it describes.
- Size budget: `changelog.html` htmlKB ceiling raised to 247.8 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 515.4 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `changelog.html` htmlKB ceiling raised to 246.2 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1034.4 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 515.3 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 549.9 KB (the saved-link picker rules and the plugin icons in the sprite).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 549.9 KB (the saved-link picker rules and the plugin icons in the sprite).
- The icon sprite and the inline map now carry every file in `icons/`, not only the names the editor lists, so a plugin icon such as `code-lang` no longer costs a second request at start-up.
- The tarball ceiling is derived: packed bytes must stay within the unpacked cap and within `maxPackedRatio` of their unpacked size, instead of a hand-set `maxPackedKB`.
- `node scripts/build-icons.mjs` generates `icons/sprite.svg`, `icons/names.json` and `icons/inline.js`, `npm run check` fails when they are stale, `dist-hashes.json` covers the icon files, and the offline service worker precaches the sprite.
- Size budget: `files.html` htmlKB ceiling raised to 109.6 KB (table action icons for the contextual Table ribbon).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 135 KB (table action icons for the contextual Table ribbon).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 153.6 KB (table action icons for the contextual Table ribbon).
- Size budget: `changelog.html` htmlKB ceiling raised to 242.1 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 1008.8 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 489.9 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 523.3 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 523.3 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 527 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 254.4 KB (conflict panel save-a-copy action).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 272.3 KB (conflict panel save-a-copy action).
- Size budget: `changelog.html` htmlKB ceiling raised to 224 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `files.html` htmlKB ceiling raised to 92 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `common` brotli ceiling raised to 94.2 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `common` gzip ceiling raised to 109.7 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `core` brotli ceiling raised to 68.5 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `core` gzip ceiling raised to 80.9 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 93.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `search.html` htmlKB ceiling raised to 133.7 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `changelog.html` htmlKB ceiling raised to 216.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `options.html` htmlKB ceiling raised to 40.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 65.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `playground.html` brotli ceiling raised to 126.7 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `playground.html` gzip ceiling raised to 147 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 196.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 848.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 179.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 226.8 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 103.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 434.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 95 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 116.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 110.5 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 467.7 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 101.2 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 124.4 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 110.5 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 467.8 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 101.2 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 124.4 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 112.7 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 439.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 105 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 127.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 57.1 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 225.6 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 52.8 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 63.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 61.4 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 243.5 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 56.3 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 68.4 KB (guarding content entry points, history, drafts and collaboration for markup profiles).
- Size budget: `changelog.html` htmlKB ceiling raised to 214.5 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `files.html` htmlKB ceiling raised to 88.7 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `common` brotli ceiling raised to 93.1 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `common` gzip ceiling raised to 108.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `core` brotli ceiling raised to 67.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `core` gzip ceiling raised to 79.6 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `options.html` htmlKB ceiling raised to 39.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `playground.html` brotli ceiling raised to 125.7 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `playground.html` gzip ceiling raised to 145.6 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 193.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 835.9 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 176.9 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 223.3 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 101.1 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 423.7 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 92.7 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 113.6 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 108 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 457.1 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 98.9 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 121.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 108 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 457.2 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 98.9 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 121.4 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 111.3 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 433.6 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 103.7 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 126.1 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 220.8 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 62 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 60.2 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 238.6 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 55.3 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 67.1 KB (guarding autosave and draft restores after a markup switch).
- Size budget: `index.html` raw ceiling raised to 25.9 KB (the markup switch guard options).
- Size budget: `changelog.html` htmlKB ceiling raised to 208.7 KB (the markup switch guard).
- Size budget: `files.html` htmlKB ceiling raised to 86.1 KB (the markup switch guard).
- Size budget: `common` brotli ceiling raised to 92.9 KB (the markup switch guard).
- Size budget: `common` gzip ceiling raised to 108.1 KB (the markup switch guard).
- Size budget: `core` brotli ceiling raised to 67.2 KB (the markup switch guard).
- Size budget: `core` gzip ceiling raised to 79.3 KB (the markup switch guard).
- Size budget: `options.html` htmlKB ceiling raised to 38.9 KB (the markup switch guard).
- Size budget: `docs.html` htmlKB ceiling raised to 68.6 KB (the markup switch guard).
- Size budget: `README.md` raw ceiling raised to 48.7 KB (the markup switch guard).
- Size budget: `playground.html` brotli ceiling raised to 125.4 KB (the markup switch guard).
- Size budget: `playground.html` gzip ceiling raised to 145.4 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 192.8 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 833.8 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 176.4 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 222.6 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 100.6 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 421.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 92.2 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 113 KB (the markup switch guard).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 107.5 KB (the markup switch guard).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 455.1 KB (the markup switch guard).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 98.4 KB (the markup switch guard).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 120.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 107.5 KB (the markup switch guard).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 455.1 KB (the markup switch guard).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 98.4 KB (the markup switch guard).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 120.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 111.1 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 432.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 103.4 KB (the markup switch guard).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 125.8 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 55.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 219.9 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 51.6 KB (the markup switch guard).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 61.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 59.9 KB (the markup switch guard).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 237.7 KB (the markup switch guard).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 55 KB (the markup switch guard).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 66.8 KB (the markup switch guard).
- Size budget: `changelog.html` htmlKB ceiling raised to 204 KB (the documented markup command lists).
- Size budget: `options.html` htmlKB ceiling raised to 37.9 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 192.2 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 831.8 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 100 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 419.6 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 106.9 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 453 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 97.9 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 453.1 KB (the documented markup command lists).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 97.9 KB (the documented markup command lists).
- Size budget: `changelog.html` htmlKB ceiling raised to 202.1 KB (the editor-free markup serialiser).
- Size budget: `files.html` htmlKB ceiling raised to 83.4 KB (the editor-free markup serialiser).
- Size budget: `common` brotli ceiling raised to 92.6 KB (the editor-free markup serialiser).
- Size budget: `common` gzip ceiling raised to 107.7 KB (the editor-free markup serialiser).
- Size budget: `core` brotli ceiling raised to 66.9 KB (the editor-free markup serialiser).
- Size budget: `core` gzip ceiling raised to 79 KB (the editor-free markup serialiser).
- Size budget: `search.html` htmlKB ceiling raised to 133.4 KB (the editor-free markup serialiser).
- Size budget: `playground.html` brotli ceiling raised to 125.1 KB (the editor-free markup serialiser).
- Size budget: `playground.html` gzip ceiling raised to 145 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 831.5 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 175.9 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 221.9 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 419.3 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 91.6 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 112.2 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 452.8 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 120 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 452.8 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 119.9 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 431.6 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 125.5 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 59.6 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 54.7 KB (the editor-free markup serialiser).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 66.4 KB (the editor-free markup serialiser).
- Size budget: `changelog.html` htmlKB ceiling raised to 198.8 KB (the plain profile command opt-in).
- Size budget: `files.html` htmlKB ceiling raised to 81.7 KB (the plain profile command opt-in).
- Size budget: `options.html` htmlKB ceiling raised to 36.7 KB (the plain profile command opt-in).
- Size budget: `docs.html` htmlKB ceiling raised to 68.1 KB (the plain profile command opt-in).
- Size budget: `README.md` raw ceiling raised to 48.3 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 192 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 830.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 175.6 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 221.6 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 99.8 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 418.5 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 91.4 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 112 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 106.6 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 451.9 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 97.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 119.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 106.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 452 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 97.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 119.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 110.7 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 431.4 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 218.6 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 51.2 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 61.2 KB (the plain profile command opt-in).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 236.5 KB (the plain profile command opt-in).
- Size budget: `changelog.html` htmlKB ceiling raised to 194.9 KB (the absolute email fallback addresses).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 829.1 KB (the absolute email fallback addresses).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 416.9 KB (the absolute email fallback addresses).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 450.3 KB (the absolute email fallback addresses).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 450.4 KB (the absolute email fallback addresses).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 103 KB (the absolute email fallback addresses).
- Size budget: `files.html` htmlKB ceiling raised to 79.9 KB (the email embed fallback links).
- Size budget: `changelog.html` htmlKB ceiling raised to 193.9 KB (the email embed fallback links).
- Size budget: `common` brotli ceiling raised to 92.4 KB (the email embed fallback links).
- Size budget: `common` gzip ceiling raised to 107.5 KB (the email embed fallback links).
- Size budget: `core` brotli ceiling raised to 66.6 KB (the email embed fallback links).
- Size budget: `core` gzip ceiling raised to 78.7 KB (the email embed fallback links).
- Size budget: `playground.html` brotli ceiling raised to 124.9 KB (the email embed fallback links).
- Size budget: `playground.html` gzip ceiling raised to 144.7 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 191.5 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 828.7 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 175.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 221.1 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 99.3 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 416.6 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 91 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 111.4 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 106.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 450 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 97.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 119.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 106.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 450 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 97.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 119.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 430.8 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 125.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 55.2 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 218 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 61 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 59.4 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 235.8 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 54.5 KB (the email embed fallback links).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 66.1 KB (the email embed fallback links).
- Size budget: `changelog.html` htmlKB ceiling raised to 189.7 KB (the icon toolbar menu and profile notes).
- Size budget: `playground.html` gzip ceiling raised to 144.5 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 827.3 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 415.1 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 448.6 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 448.6 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 110.4 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 430.1 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 217.3 KB (the icon toolbar menus and profile layout rules).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 235.2 KB (the icon toolbar menus and profile layout rules).
- Size budget: `files.html` htmlKB ceiling raised to 77.2 KB (the ribbon and grouped-menu entries this batch adds).
- Size budget: `changelog.html` htmlKB ceiling raised to 188 KB (the ribbon and grouped-menu entries this batch adds).
- Size budget: `changelog.html` htmlKB ceiling raised to 184.2 KB (the ribbon and grouped-menu profile rules).
- Size budget: `options.html` htmlKB ceiling raised to 36.4 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 191.1 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 826.7 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 174.8 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 220.5 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 98.9 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 414.6 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 90.6 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 110.9 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 105.7 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 448 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 96.8 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 118.6 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 105.7 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 448.1 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 96.8 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 118.6 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 429.9 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 217.1 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 50.9 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 60.8 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 235 KB (the ribbon and grouped-menu profile rules).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 65.9 KB (the ribbon and grouped-menu profile rules).
- Size budget: `changelog.html` htmlKB ceiling raised to 183.5 KB (the entries this batch records for the source-view fix).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 824.7 KB (the source-view markup switch).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 412.6 KB (the source-view markup switch).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 446 KB (the source-view markup switch).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 446.1 KB (the source-view markup switch).
- Size budget: `files.html` htmlKB ceiling raised to 75.1 KB (the size tables the markup profiles add).
- Size budget: `changelog.html` htmlKB ceiling raised to 182.9 KB (the entries this batch records for the markup profiles).
- Size budget: `common` brotli ceiling raised to 92.1 KB (the markup profiles in the common bundle).
- Size budget: `common` gzip ceiling raised to 107.1 KB (the markup profiles in the common bundle).
- Size budget: `core` brotli ceiling raised to 66.4 KB (the markup profiles in the core bundle).
- Size budget: `core` gzip ceiling raised to 78.3 KB (the markup profiles in the core bundle).
- Size budget: `changelog.html` htmlKB ceiling raised to 179.5 KB (the markup profiles and the moved plugin sections).
- Size budget: `playground.html` brotli ceiling raised to 124.7 KB (the markup profiles and the moved plugin sections).
- Size budget: `playground.html` gzip ceiling raised to 144.3 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 110.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 429.3 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 102.7 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 124.8 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 54.8 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 216.5 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 50.7 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 60.6 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 59.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 234.4 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 54.3 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 65.7 KB (the markup profiles and the moved plugin sections).
- Size budget: the `index.d.ts` cap moves to 37 KB for `the markup profiles in the type declarations`, and two page caps move with the core's growth: each plugin demo page to 12.3 KB and the largest example page to 214 KB brotli, because `markup` adds bytes to the script every one of those pages loads.
- Size budget: `plugin-reference.html` htmlKB ceiling raised to 93 KB (the markup profiles and the moved plugin sections).
- Size budget: `search.html` htmlKB ceiling raised to 133.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `developing.html` htmlKB ceiling raised to 31.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `changelog.html` htmlKB ceiling raised to 177.3 KB (the markup profiles and the moved plugin sections).
- Size budget: `translating.html` htmlKB ceiling raised to 10.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `migrating.html` htmlKB ceiling raised to 19 KB (the markup profiles and the moved plugin sections).
- Size budget: `options.html` htmlKB ceiling raised to 36 KB (the markup profiles and the moved plugin sections).
- Size budget: `features.html` htmlKB ceiling raised to 18.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `a11y-statement.html` htmlKB ceiling raised to 14.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `a11y.html` htmlKB ceiling raised to 13.5 KB (the markup profiles and the moved plugin sections).
- Size budget: `troubleshooting.html` htmlKB ceiling raised to 27.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `frameworks.html` htmlKB ceiling raised to 14.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `plugins.html` htmlKB ceiling raised to 21.4 KB (the markup profiles and the moved plugin sections).
- Size budget: `examples.html` htmlKB ceiling raised to 15.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `recipes.html` htmlKB ceiling raised to 16.3 KB (the markup profiles and the moved plugin sections).
- Size budget: `shortcuts.html` htmlKB ceiling raised to 17.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `theming.html` htmlKB ceiling raised to 23.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `docs.html` htmlKB ceiling raised to 67.8 KB (the markup profiles and the moved plugin sections).
- Size budget: `docs/PLUGIN-REFERENCE.md` raw ceiling raised to 64.8 KB (the markup profiles and the moved plugin sections).
- Size budget: `README.md` raw ceiling raised to 48.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 190.4 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 824.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 174.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 219.6 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 98.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 412 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 89.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 109.9 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 105 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 445.5 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 96.2 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 117.7 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 105 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 445.5 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 96.1 KB (the markup profiles and the moved plugin sections).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 117.7 KB (the markup profiles and the moved plugin sections).
- Size budget: `developing.html` htmlKB ceiling raised to 31.5 KB (the generated-pages table names the plugin reference and Files pages).
- Size budget: `docs.html` htmlKB ceiling raised to 67.4 KB (the quick-start auto-mount path and the ready() method row).
- Size budget: `README.md` raw ceiling raised to 47.5 KB (the quick-start auto-mount path and the ready() method row).
- Size budget: `changelog.html` htmlKB ceiling raised to 174 KB (the entries this batch adds to the changelog and the room for the line each raise records).
- Size budget: `files.html` htmlKB ceiling raised to 72.4 KB (the per-table sections and the ratchet documentation).
- Size budget: `changelog.html` htmlKB ceiling raised to 167.9 KB (the entries this batch adds to the changelog).
- Size budget: `search.html` htmlKB ceiling raised to 131.8 KB (the new sections in the documentation).
- Size budget: `files.html` htmlKB ceiling raised to 71.5 KB (the per-table sections and the ratchet documentation).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 188.4 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 813 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 172.4 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 216.9 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 96 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 400.7 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 88.1 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 107.2 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 102.9 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 434.3 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 94.3 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 115 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 102.9 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 434.3 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 94.3 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 115 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 424.8 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 212 KB (ready() and the single-pass created list).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 229.9 KB (ready() and the single-pass created list).
- Size budget: `api.html` htmlKB ceiling raised to 170.2 KB (the image slots sample now carries the page it mounts, which the live-sample check runs).
- Size budget: `files.html` htmlKB ceiling raised to 66.1 KB (the file layout and every size table moved off the API reference onto their own page).
- Size budget: `changelog.html` htmlKB ceiling raised to 164.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `search.html` htmlKB ceiling raised to 128.5 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `translating.html` htmlKB ceiling raised to 10.6 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `options.html` htmlKB ceiling raised to 33.2 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `troubleshooting.html` htmlKB ceiling raised to 26.8 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `plugins.html` htmlKB ceiling raised to 21.1 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `examples.html` htmlKB ceiling raised to 15.6 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `recipes.html` htmlKB ceiling raised to 16 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `theming.html` htmlKB ceiling raised to 23.6 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `docs.html` htmlKB ceiling raised to 66 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `index.html` raw ceiling raised to 25 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `README.md` raw ceiling raised to 46.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 187.3 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 810.7 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 171.3 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 215.7 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 94.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 398.5 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 87.1 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 106.1 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 101.8 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 431.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 93.3 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 113.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 101.8 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 432 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 93.3 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 113.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 109.2 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 423.7 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 210.9 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 228.8 KB (createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page).
- Size budget: `api.html` htmlKB ceiling raised to 223.9 KB (the guide and reference show one class selector mounting several editors with per-instance options).
- Size budget: `docs.html` htmlKB ceiling raised to 65.4 KB (the guide and reference show one class selector mounting several editors with per-instance options).
- Size budget: `README.md` raw ceiling raised to 46.4 KB (the guide and reference show one class selector mounting several editors with per-instance options).
- Size budget: `changelog.html` htmlKB ceiling raised to 157.1 KB (the release covers performance, packaging and the demo-endpoint guard).
- Size budget: `search.html` htmlKB ceiling raised to 128.1 KB (the).
- Size budget: `security.html` htmlKB ceiling raised to 13.2 KB (the).
- Size budget: `save.html` htmlKB ceiling raised to 14.4 KB (the).
- Size budget: `compatibility.html` htmlKB ceiling raised to 22.4 KB (the).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 807.9 KB (the create-path fix adds comments to the readable full bundle).
- Size budget: `changelog.html` htmlKB ceiling raised to 151.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `docs/API.md` raw ceiling raised to 163.8 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `api.html` htmlKB ceiling raised to 223.6 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `playground.html` brotli ceiling raised to 123.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `playground.html` gzip ceiling raised to 143.2 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `changelog.html` htmlKB ceiling raised to 151.1 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `docs/API.md` raw ceiling raised to 161.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `common` brotli ceiling raised to 91.4 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `common` gzip ceiling raised to 105.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `core` brotli ceiling raised to 65.6 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `core` gzip ceiling raised to 77.1 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 186.7 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 806.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 170.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 215 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 94.4 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 394.8 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 86.6 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 105.4 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 101.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 428.2 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 92.8 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 113.1 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 101.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 428.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 92.9 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 113.1 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 423.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 102.1 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 123.6 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 54 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 210.5 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 50 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 59.5 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 58.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 228.3 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 53.5 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 64.6 KB (the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor).
- The core is minified with terser instead of esbuild's `--minify`: 53,639 B brotli against 56,487 B on the same tree, with an external source map. CSS still goes through esbuild. The size budget was ratcheted afterwards, and only the ceilings the new code needed were raised.
- The browser checks run the create()/reuse/`initOnVisible` path on Chromium, Firefox and WebKit, share one launch/settle helper, and the reference documentation has its own structure check (fences, table shapes, leftover fragments, anchors).
- The duplicate report's largest-pair ratchet moves from 260 B to 300 B: terser's output makes the shared link-suggest/mention block measure 280 B, and those plugins ship as separate bundles, so no source extraction can remove it. The total shared bytes and longest run stay under their unchanged ceilings.
- Size budget: `changelog.html` htmlKB ceiling raised to 143.3 KB (the recorded budget history grows the changelog page).
- Size budget: `api.html` htmlKB ceiling raised to 219.8 KB (the reuse-warning documentation and the recorded budget history grow the reference and changelog pages).
- Size budget: `docs/API.md` raw ceiling raised to 160.8 KB (the reuse-warning documentation and the ratchet's recorded history grow the reference and changelog pages).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 806.4 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 394.3 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 427.7 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 427.7 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 58.4 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 228.2 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 64.7 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 53.6 KB (reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room).
- Size budget: `changelog.html` htmlKB ceiling raised to 140.7 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `api.html` htmlKB ceiling raised to 219.2 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `docs/API.md` raw ceiling raised to 159.7 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `changelog.html` htmlKB ceiling raised to 137.8 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `options.html` htmlKB ceiling raised to 33.9 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `api.html` htmlKB ceiling raised to 216.2 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `index.html` raw ceiling raised to 25.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `docs/API.md` raw ceiling raised to 157.3 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `common` brotli ceiling raised to 95.1 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `core` brotli ceiling raised to 68.4 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 186.4 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 805.2 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 170.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 214.6 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 94 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 393.1 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 86.3 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 104.9 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 100.9 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 426.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 92.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 112.7 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 100.9 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 426.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 92.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 112.7 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 116.1 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 426.9 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 108.4 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 129.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 56.4 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 210.6 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 52.5 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 61.8 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 61 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 228.4 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 67.1 KB (create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file).
- Size budget: `changelog.html` htmlKB ceiling raised to 131.4 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `api.html` htmlKB ceiling raised to 213.7 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 797.8 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 169 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 385.7 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 419.1 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 419.1 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 207.9 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 60.8 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 55.4 KB (AuroraDocs.create() initialises every element its target names).
- Size budget: `api.html` htmlKB ceiling raised to 212.8 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `changelog.html` htmlKB ceiling raised to 129.6 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `docs/API.md` raw ceiling raised to 153.9 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `common` gzip ceiling raised to 108.5 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `core` gzip ceiling raised to 78.7 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 184.4 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 796.9 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 212.3 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 92 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 384.7 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 84.4 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 98.9 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 418.1 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 90.6 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 110.4 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 98.9 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 418.2 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 90.6 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 110.4 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.min.css` raw ceiling raised to 78.3 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 423.6 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 225.5 KB (search highlight slots widened to 32 and the language file is fetched once per langPath and lang).
- Size budget: `changelog.html` htmlKB ceiling raised to 125.5 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 383.6 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 102.3 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 417 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 55.5 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `api.html` htmlKB ceiling raised to 211.3 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budget: `docs/API.md` raw ceiling raised to 152.8 KB (AuroraDocs.create() warns when its selector matches more than one element).
- Size budgets were raised for the documentation of the five built-in tools: the API, options and changelog pages document the five built-in tools.
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 90.6 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 382.4 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 83.1 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 101.3 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 97.5 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 415.9 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 89.4 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 109 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 97.5 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 415.9 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 89.3 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 109 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 422.7 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 106.5 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 127.6 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 54.6 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 206.7 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 50.7 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 59.9 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 59.2 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 224.6 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 54.5 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 65.2 KB (five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core).
- Size budget: `changelog.html` htmlKB ceiling raised to 118 KB (the changelog records the example-page checks, the generated option tables and the gate parity check).
- Size budget: `api.html` htmlKB ceiling raised to 203.2 KB (the size report documents the file caps beside the other budgets).
- Size budget: `docs/API.md` raw ceiling raised to 147.2 KB (the size report documents the file caps beside the other budgets).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 114.4 KB (the collaboration chips pick a readable text colour from the host's peer colour).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 167.2 KB (the collaboration chips pick a readable text colour from the host's peer colour).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 793.5 KB (the collaboration chips pick a readable text colour from the host's peer colour).
- Size budget: `changelog.html` htmlKB ceiling raised to 116.5 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 166.8 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 81.6 KB (the packaging and documentation follow-up batch).
- Size budget: `search.html` htmlKB ceiling raised to 128.8 KB (the packaging and documentation follow-up batch).
- Size budget: `migrating.html` htmlKB ceiling raised to 19.2 KB (the packaging and documentation follow-up batch).
- Size budget: `compatibility.html` htmlKB ceiling raised to 22 KB (the packaging and documentation follow-up batch).
- Size budget: `plugins.html` htmlKB ceiling raised to 23.5 KB (the packaging and documentation follow-up batch).
- Size budget: `changelog.html` htmlKB ceiling raised to 115.5 KB (the packaging and documentation follow-up batch).
- Size budget: `api.html` htmlKB ceiling raised to 201.6 KB (the packaging and documentation follow-up batch).
- Size budget: `docs/API.md` raw ceiling raised to 146.2 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 183.2 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 793.3 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 211.3 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 342.1 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 91.7 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 375.6 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 99.6 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 89.4 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 375.6 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 99 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 422.2 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 186.4 KB (the packaging and documentation follow-up batch).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 205.2 KB (the packaging and documentation follow-up batch).
- Size budget: `changelog.html` htmlKB ceiling raised to 111.6 KB (the demo and docs pages style their own tooltips).
- Size budget: `search.html` htmlKB ceiling raised to 123.5 KB (the demo and docs pages style their own tooltips).
- Size budget: `developing.html` htmlKB ceiling raised to 31.6 KB (the demo and docs pages style their own tooltips).
- Size budget: `migrating.html` htmlKB ceiling raised to 18 KB (the demo and docs pages style their own tooltips).
- Size budget: `features.html` htmlKB ceiling raised to 19.3 KB (the demo and docs pages style their own tooltips).
- Size budget: `a11y.html` htmlKB ceiling raised to 14 KB (the demo and docs pages style their own tooltips).
- Size budget: `index.html` raw ceiling raised to 24.6 KB (the demo and docs pages style their own tooltips).
- Size budget: `changelog.html` htmlKB ceiling raised to 109.9 KB (the changelog records the kebab-case plugin names).
- Size budget: `plugins.html` htmlKB ceiling raised to 22 KB (the catalog has a filter over both tables and links the registry).
- Size budget: `api.html` htmlKB ceiling raised to 196.5 KB (the API page documents the host-owned tooltip contract).
- Size budget: `changelog.html` htmlKB ceiling raised to 108.8 KB (the changelog records the host-owned tooltip change).
- Size budget: `docs/API.md` raw ceiling raised to 142 KB (the embedding section explains that tooltips belong to the host page and that buttons keep data-tooltip and aria-label).
- Size budget: `changelog.html` htmlKB ceiling raised to 107.7 KB (the changelog records the plugin validation, demo, catalog, exports and registry changes).
- Size budget: `docs/API.md` raw ceiling raised to 141.5 KB (the plugin guide is linked from Writing a plugin, for the folder, content and packaging rules).
- Size budget: `changelog.html` htmlKB ceiling raised to 105.2 KB (the 1.0 changelog now records the plugin demo pages, manifest metadata and packaging changes).
- Size budget: `plugins.html` htmlKB ceiling raised to 17 KB (the plugin catalog now lists each plugin's content folder and where it is loaded, and links the plugin guide).
- Size budget: `api.html` htmlKB ceiling raised to 195.4 KB (the API guide now states that the Blocks picker's source is in plugins/snippets/ and its library in plugins/blocks/content/).
- Size budget: `changelog.html` htmlKB ceiling raised to 102.4 KB (the changelog description of the flat-toolbar work).
- Size budget: the playground's blocking-script ceiling is 390 KB (measured 386.1 KB), and the pack limits move to 2320 KB packed and 2700 KB of source maps, after the flat toolbar grew the core.
- Size budget: `changelog.html` htmlKB ceiling raised to 101.2 KB (the wire-ceiling note for the flat-toolbar payload).
- Size budget: the core and common reference configurations' wire ceilings are 71 KB (measured 70.3 KB) and 105 KB (104.1 KB) after the flat toolbar grew the payload.
- Size budget: `api.html` htmlKB ceiling raised to 193.2 KB (the flat-toolbar UI reference and its generated API page).
- Size budget: `docs/API.md` raw ceiling raised to 139.5 KB (the flat-toolbar UI reference and its generated API page).
- Size budget: `changelog.html` htmlKB ceiling raised to 100.6 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `api.html` htmlKB ceiling raised to 189.1 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `docs/API.md` raw ceiling raised to 136.3 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `common` brotli ceiling raised to 90.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `common` gzip ceiling raised to 103.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `core` brotli ceiling raised to 61.8 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `core` gzip ceiling raised to 71.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `playground.html` brotli ceiling raised to 128.1 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `playground.html` gzip ceiling raised to 146.9 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 182.2 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 790.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 166.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 210 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 81.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 339.6 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 74.8 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 90.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 88.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 373 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 81.1 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 98.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 88.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 372.8 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 81.1 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 98.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.css` brotli9 ceiling raised to 12.3 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.css` raw ceiling raised to 72.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.css` brotli ceiling raised to 11.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.css` gzip ceiling raised to 13.2 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 114 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 420.7 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 106.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 127.4 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 49.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 185.9 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 46 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 54.1 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 54.2 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 203.6 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 49.8 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 59.5 KB (flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools).
- Size budget: `api.html` htmlKB ceiling raised to 186 KB (the toolbar order paragraph and its size history).
- Size budget: `changelog.html` htmlKB ceiling raised to 92 KB (the toolbar order and its budget history).
- Size budget: `docs/API.md` raw ceiling raised to 133.8 KB (the toolbar order paragraph and its size history).
- Size budget: the common reference configuration's wire ceiling is 101 KB (measured 100.2 KB) after the built-in toolbar's explicit group order grew the payload.
- Size budget: `core` brotli ceiling raised to 58.2 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 767.7 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 205.2 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 77.4 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 317 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 84.4 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 350.4 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 77.3 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 93.7 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 84.4 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 350.1 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 77.3 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 93.6 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 405.6 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 103.3 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 46.3 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 170.8 KB (the built-in toolbar now declares its group order).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 188.5 KB (the built-in toolbar now declares its group order).
- Size budget: `changelog.html` htmlKB ceiling raised to 89.1 KB (the changelog records the API coverage fix and its budget move).
- Size budget: `docs/API.md` raw ceiling raised to 133.3 KB (the API reference documents the six previously exempted methods).
- Size budget: `docs.html` htmlKB ceiling raised to 67 KB (the guide table links the complete options reference).
- Example-page payload caps raised to 205 KB brotli and 52 requests: the pages now load the
  readable plugin files the project actually ships with, which the old pruned `site/` copy left out
  of the measurement.
- Size budget: `README.md` raw ceiling raised to 52.5 KB (the guide gains the complete feature rundown).
- Size budget: `docs.html` htmlKB ceiling raised to 66 KB (the guide gains the complete feature rundown).
- Size budget: the generated root-page ceiling retired with `site/index.html`: the documentation moved to `docs.html` and the project root, and `index.html` is the demo page again, budgeted as a source.
- Size budget: `docs/API.md` raw ceiling raised to 131.7 KB (the primary API reference now carries the shipped plugin catalog).
- Size budget: `docs.html` htmlKB ceiling raised to 63 KB (the guide links the shipped plugin catalog).
- Size budget: `api.html` htmlKB ceiling raised to 176 KB (the primary API reference now carries the shipped plugin catalog).
- Size budget: `api.html` htmlKB ceiling raised to 169 KB (declarative toolbar order and groups).
- Size budget: `docs/API.md` raw ceiling raised to 127 KB (declarative toolbar order and groups).
- Size budget: `README.md` raw ceiling raised to 49 KB (declarative toolbar order and groups).
- Size budget: `common` gzip ceiling raised to 100 KB (declarative toolbar order and groups).
- Size budget: `core` gzip ceiling raised to 68 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 766 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 163 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 315 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 86 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 349 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 348 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 405 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 51 KB (declarative toolbar order and groups).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 188 KB (declarative toolbar order and groups).
- Size budget: `playground.html` gzip ceiling raised to 143 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 178 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 764 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 205 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 71 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 347 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.full.min.js` brotli9 ceiling raised to 111 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 124 KB (mount on a form target beside its data textarea).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 170 KB (mount on a form target beside its data textarea).
- Size budget: `api.html` htmlKB ceiling raised to 167 KB (textarea field detection beside and under another name).
- Size budget: `docs/API.md` raw ceiling raised to 126 KB (textarea field detection beside and under another name).
- Size budget: `playground.html` brotli ceiling raised to 125 KB (textarea field detection beside and under another name).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 313 KB (textarea field detection beside and under another name).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 763 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 312 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 84 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 346 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 77 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 84 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 346 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 77 KB (form textareas beside the editor seed and sync the document).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 93 KB (form textareas beside the editor seed and sync the document).
- Size budget: `api.html` htmlKB ceiling raised to 166 KB (the textarea mount and wrapped data field).
- Size budget: `docs/API.md` raw ceiling raised to 125 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 762 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 77 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 311 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 85 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 345 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 93 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 344 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 404 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 169 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 51 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 187 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 47 KB (the textarea mount and wrapped data field).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 56 KB (the textarea mount and wrapped data field).
- Size budget: `api.html` htmlKB ceiling raised to 165 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 761 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 162 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 204 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 310 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 343 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 343 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 403 KB (textarea targets are mounted beside the hidden form field).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 186 KB (textarea targets are mounted beside the hidden form field).
- Size budget: the playground front page's wire ceiling is 151 KB (measured 150.3 KB), the core reference configuration 66 KB (65.4 KB) and the common one 100 KB (99.3 KB) after the follow-up batch grew the payload. The pack limits move to 9 MB unpacked and 2500 KB of source maps.

- Size budget: `api.html` htmlKB ceiling raised to 164 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `docs/API.md` raw ceiling raised to 124 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `common` brotli ceiling raised to 87 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `common` gzip ceiling raised to 99 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `core` brotli ceiling raised to 58 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `core` gzip ceiling raised to 67 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `api.html` htmlKB ceiling raised to 162 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `docs/API.md` raw ceiling raised to 122 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 177 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 759 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 161 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.js` gzip ceiling raised to 203 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 76 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 308 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 70 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 84 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 83 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 342 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 76 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 92 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 83 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 341 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 76 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 92 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 402 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.min.js` brotli ceiling raised to 103 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.full.min.js` gzip ceiling raised to 123 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 46 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 168 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 43 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 50 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 50 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 185 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 46 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 55 KB (the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests).
- Size budget: `docs/API.md` raw ceiling raised to 120 KB (the form paragraph documents controls kept in the container).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 330 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 89 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 395 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 162 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 746 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 73 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 67 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 80 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 80 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 330 KB (form controls in the editor container survive button-mode init).
- Size budget: `api.html` htmlKB ceiling raised to 159 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.full.js` brotli ceiling raised to 159 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 297 KB (form controls in the editor container survive button-mode init).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 329 KB (paragraph-safe figure wrapping in the image dialog).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 745 KB (paragraph-safe figure wrapping in the image dialog).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 296 KB (paragraph-safe figure wrapping in the image dialog).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 81 KB (paragraph-safe figure wrapping in the image dialog).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 329 KB (image-count bookkeeping added to insertNode).
- Size guard: one change may grow the playground by up to 2 KB of brotli (was 1 KB). The image dialog rewrite and the host-isolation layer land in the same change, and the playground bundles both.
- Package budget after the same change: unpacked ceiling 7 → 8 MB and source maps 2320 → 2400 KB; the tarball stays under its 2100 KB ceiling.
- Size budget: `api.html` htmlKB ceiling raised to 158 KB (the API page carries the new image and embedding documentation).
- Size budget: `docs/API.md` raw ceiling raised to 119 KB (documenting the image dialog, responsive images and host isolation).
- Size budget: `docs/API.md` raw ceiling raised to 117 KB (documenting the image dialog, responsive images and host isolation).
- Size budget: `core` gzip ceiling raised to 65 KB (core (script plus stylesheet) after the image and isolation work).
- Size budget: `dist/auroradocs.full.js` brotli9 ceiling raised to 173 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.full.js` raw ceiling raised to 744 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.js` brotli9 ceiling raised to 72.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 295 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.min.css` brotli9 ceiling raised to 11.5 KB (host-isolation layer for CMS embedding, including image resize chrome).
- Size budget: `dist/auroradocs.min.css` raw ceiling raised to 69 KB (host-isolation layer for CMS embedding, including image resize chrome).
- Size budget: `dist/auroradocs.min.css` brotli ceiling raised to 11 KB (host-isolation layer for CMS embedding, including image resize chrome).
- Size budget: `dist/auroradocs.min.css` gzip ceiling raised to 12.5 KB (host-isolation layer for CMS embedding, including image resize chrome).
- Size budget: `dist/auroradocs.lite.js` brotli ceiling raised to 66.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.js` gzip ceiling raised to 80 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.esm.js` brotli9 ceiling raised to 79.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 328 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.esm.js` brotli ceiling raised to 73 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.esm.js` gzip ceiling raised to 88.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.js` brotli9 ceiling raised to 79.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.js` raw ceiling raised to 328 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.js` brotli ceiling raised to 73 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.js` gzip ceiling raised to 88 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.full.min.js` raw ceiling raised to 394.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.min.js` brotli9 ceiling raised to 44 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.min.js` raw ceiling raised to 161 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.min.js` brotli ceiling raised to 41 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.lite.min.js` gzip ceiling raised to 48 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.min.js` brotli9 ceiling raised to 48.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.min.js` raw ceiling raised to 179 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 44.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.min.js` gzip ceiling raised to 53.5 KB (image dialog rewrite, figure/caption ownership and caret handling).
- Size budget: `dist/auroradocs.esm.js` raw ceiling raised to 319 KB (the empty-figure and caption cleanup runs after an image is deleted).
- Size budget: `dist/auroradocs.lite.js` raw ceiling raised to 285 KB (the empty-figure and caption cleanup runs after an image is deleted).
- Size budget: `docs/API.md` raw ceiling raised to 115 KB (the API reference documents the save.submitBy form-submit mode).
- Size budget: `dist/auroradocs.min.js` brotli ceiling raised to 43.5 KB (the save.submitBy form-submit branch is new code in the core bundle).
- Package budget: `pack.maxMapKB` 2300 → 2320 KB, because the new branch sits in three bundles and their source maps embed it.
- Measuring no longer rewrites the tree: `snapshot()` used to rebuild `site/` on every invocation,
  including read-only modes. Only `--check`, `--write`, `--ratchet` and `--relax` build the pages
  they judge; `--raise` and `--lower` read the files on disk and refuse to move a site ceiling from
  a page older than its sources, and `--report`/`--explain` name the staleness instead of hiding
  it. `test/site-freshness.mjs` covers all four behaviours.
- `npm run sizes:check` is now the single gate for every section: it compares every ceiling —
  artifacts, pages, configurations, documentation sources and generated site pages — with
  `ceiling - floor` and exits 4 on a budget, instead of leaving source and site ceilings to the
  size test. `test/size-budget.mjs` stays as the fast, detailed check, and `test/sizes-check.mjs`
  proves the gate fails on a doctored budget and passes on the real one.
- The generated site pages are now budgeted like everything else: each carries a ceiling, a floor
  and a history, and the weekly ratchet lowers them, so the guide's HTML budget is no longer the one
  number nothing tightens. A page is rebuilt before it is measured, never judged from yesterday's
  copy.
- Two ways to move a ceiling that are not a raise: `sizes:lower` refuses to go below the measured
  size, and `sizes:relax` restores the floor when a measurement lands inside it without passing the
  ceiling — compressor noise recorded as a floor repair, not a decision. `CHANGELOG.md` and the
  budget history are checked in both directions, so a raise line with no history entry is an error.
- `dist-hashes.json` now pins the generated site pages as well as `dist/`, the weekly job fails on a
  mismatch instead of warning, and the Node probe splits its build (must pass) from its comparison
  (informational): a new Node that cannot build these sources is a failure, a different compressed
  size is a notice.
- Size budget: `docs/API.md` raw ceiling raised to 114 KB (the size-budget reference documents source and site ceilings, floor repairs and hashes).
- Source budgets: `README.md` and `docs/API.md` carry their own ceilings, measured at the source and
  ratcheted like the pages they render, and `sizes:raise` refuses a ceiling more than a floor plus
  1 KB above the measured size unless `--force` reserves the room deliberately. `sizes:check` also
  fails when one plugin grows more than `plugins.growthKB` above its baselined size, which the
  aggregate cap used to hide.
- `dist-hashes.json` (`npm run build:hashes`) pins the bytes of `dist/`, so a rebuild on a different
  runner or toolchain is an explicit diff instead of a quiet baseline change; the weekly job checks
  it. Workflow steps are verified locally to name npm scripts and script paths that exist, every
  pinned action keeps its version comment, and every job runs on a versioned runner image.
  Intermittent checks become CI annotations and a tracking issue instead of a paragraph nobody acts
  on.
- The dialog button reset no longer restyles an embedded AuroraFM: the file manager's toolbar keeps
  its own height, radius and hover inside the file manager dialog.
- The scheduled size comparison separates a source change from a compressor change: raw and
  minified bytes decide pass/fail, while a compressed-only difference is reported as compressor
  drift with a warning, so a Node or zlib update no longer looks like a regression. The
  pull-request report diffs the ceilings against the base branch with each raise's reason, names
  the tightest remaining headroom, and renders its table as Markdown rows instead of one
  comma-joined line.
- `test/site-payload.mjs` measures the built site's page payloads, request counts, media and HTML
  budgets without a browser, so `npm run check` catches page-weight growth before the browser
  suite; `test/docs-site.mjs` reuses the same checks while it renders the pages. The CI build and
  check run once and are shared with the browser matrix instead of three times.
- Re-baselining is previewable and traceable: `npm run sizes:write -- --dry-run` says which files
  would change and writes nothing; each history row records the version, commit and packed
  tarball; and `test/size-history.mjs` proves the last row matches the committed baseline and that
  a dry run leaves every generated file untouched. The generated guide's HTML budget moved from
  58 to 60 KB for the two provenance columns it now reproduces.
- Timings are recorded next to the ceilings: `test/perf-budget.mjs` writes its readings and
  `npm run perf:summary` compares them with `perf-baseline.json` at a 20% tolerance on the same
  Node and platform, so a slowdown under a generous ceiling still shows up as a trend.
  `npm run perf:write` accepts the current readings.
- The tracking issue is labelled and bot-owned: `scripts/track-issue.sh` finds it by its title
  and a marker in its body, never edits or closes an identically titled issue a person opened, and
  leaves the issue open with a comment when its last reopen was by a person. The lookup searches by
  title first and falls back to the open list, so a busy tracker cannot produce a duplicate.
- Size budgets are enforced where they are reviewed: the pull-request report names the core files
  the bytes went to, and `size-summary`/`sizes:check` emit workflow annotations, which also reach a
  fork pull request that cannot get the sticky comment. A large growth against the base branch is
  reported, not failed, by the comment: a surface has one limit, its ceiling minus its floor, and
  `sizes:check` enforces it. A separate per-pull-request growth allowance was implemented, found
  unable to bind (every ceiling left less room than it, and loosening all 32 ceilings to make it
  bind would hand back the headroom they protect), and removed rather than left as decoration.
  `--snapshot <file>` reports a recorded measurement, which took `test/size-summary.mjs` from 120 s
  to 16 s.
- The ratchet decides per ceiling, by the drop it would actually make (`ratchet.minSlackKB`), so one
  tight artifact cannot hold the rest back and a ceiling that was just lowered is not due again; the
  weekly job could never fire before. It lowers to the measured size plus the floor, so a ratchet
  never takes away the room the next change is allowed. A compressed-only move in an unchanged
  environment is a failure (exit 2) with its tracking issue, while a different Node is reported as
  expected.
- The ratchet covers every ceiling in the budget, not just the published files: the pages and the
  reference configurations drift loose exactly the same way, and a visitor downloads them. One run
  lowers at most `ratchet.maxPerRun` ceilings (ten, or `--max <n>`) so its pull request is
  reviewable; the rest stay due and are reported, which is how a wide drift is worked off over a
  few weeks instead of arriving as thirty unexplained numbers.
- The suite can be filtered and run in parallel: `npm test -- --only <pattern>` and `-- --jobs <n>`,
  with a check that holds a fixed port running alone. Parallelism is for the local loop, because a
  timing history is only comparable when the checks run one at a time. Each check's outcome is kept
  as an artifact and compared with the last few runs, so a check that fails one run in three is
  named as intermittent instead of looking like a regression every time. `npm run build:twice`
  proves two builds of the same sources are byte-identical, which is what lets the byte baseline be
  compared on another machine at all.
- The weekly comparison answers the upgrade that will actually happen: a probe on the newest 22.x
  patch beside the newest release, both informational, while `pinned` remains the gate. CI runs
  Firefox and WebKit on merges and on a `cross-browser` label instead of every pull request — that
  choice is a tested script (`scripts/browsers.mjs`, with `test/browsers.mjs`) rather than an `if`
  in the workflow that had never run, and an unexpected event fails the step instead of quietly
  running fewer engines,
  compares the packed tarball's contents with the checkout before publishing (same-size files are
  compared by SHA-256, not just by length), and keeps the performance, timing and outcome artifacts
  for ninety days so a quiet month no longer discards the baseline they compare against.
- The performance trend compares like with like: the environment records laptop versus shared runner
  and the core count, and CI compares each run with the previous measurement from the default branch
  instead of the developer baseline, keeping `perf-latest.json` as an artifact. A CI run with no
  previous artifact is not judged at all, and says so.
- CI caches Playwright's browsers under the version installed from `package.json`, so the browser and
  the library cannot drift apart, skips the browser matrix for a prose-only change and renders the
  documentation pages in one browser instead (`finish` is the check to require either way), records
  each check's duration as an artifact and reports which checks got slower against the previous CI
  run, caps every job's run time, cancels a superseded `size-report`, and `.github/dependabot.yml`
  keeps the pinned actions current. `release.yml` checks the `npm pack` tarball before publishing,
  verifies `dist/` before publishing and compares the registry's tarball afterwards.
- The weekly size comparison is two jobs: `pinned` rebuilds on the Node version `.nvmrc` records and
  fails on any byte move, since the same toolchain cannot differ on identical sources; `next` builds
  the same sources on the newest Node and reports the difference as information. Only the pinned job
  opens the tracking issue, a dispatch no longer races the weekly run, and a default-branch merge
  checks that both scheduled workflows still run, because GitHub disables a schedule silently.
- Every workflow action is pinned to a commit SHA, and `test/workflows.mjs` checks the YAML, the
  pins, the permissions, and that every downloaded artifact is uploaded by the same workflow.
- Sizes have one source of truth. `scripts/size-report.mjs` measures every published file and
  plugin through `scripts/compressed-size.mjs` (pinned gzip and brotli settings), rewrites the
  generated section of `docs/API.md` plus the README and CHANGELOG figures, and keeps
  `size-baseline.json` and `size-history.jsonl`; `npm run sizes:check` (in `npm run check`) fails on
  a stale figure. `npm run sizes:ratchet` lowers a ceiling after a shrink. `.nvmrc` pins the exact
  recorded version (22.23.5) and every workflow, the release one included, installs that file, so a
  new Node 22 patch release cannot change the measured environment and fail `npm run check`;
  `test/node-version.mjs` fails when the pin and the baseline disagree, so a re-baseline moves both.
- A scheduled `size-latest` or `size-ratchet` failure opens one tracking issue with the report and
  the run link, keeps that issue's body current while it fails, and closes it when a run passes
  (`scripts/track-issue.sh`). Only scheduled runs touch the issue, so a manual dispatch cannot close
  a real one, and an issue with the same title but no marker is left alone.
- `size-budget.json` gives the core, lite, full, CSS and readable bundles raw, gzip, brotli and
  brotli-quality-9 ceilings, each with a floor so a passing build keeps headroom for the next
  change, plus a `maxBrotliRatio` that fails a payload which barely compresses. Reference
  configurations (`core`, a common plugin set) sum their real files into their own ceilings, and
  `lang/`, `templates/`, `blocks/`, `vendor/` and `sw/` have totals and per-file maximums.
  `test/size-budget.mjs` checks all of it without a browser, together with per-plugin caps, page
  payloads and the site/deploy budget (enforced on the built `site/` in `test/docs-site.mjs`,
  which also refuses a published source map). `test/pack-budget.mjs` caps the `npm pack` tarball
  and keeps tests, the built site and the size tooling out of it.
- `scripts/feature-cost.mjs` ranks the core's files by compressed cost: real esbuild minification
  with each file left out in turn, plus `--without a,b` for a group. `scripts/unused-exports.mjs`
  lists exports no source, test, example or document mentions and fails on a new one unless
  `scripts/unused-exports.allow.json` records why it stays. `npm run duplicates` reports the
  longest shared token run between any two minified files, so a helper copied into several plugins
  is visible before it becomes a budget line.
- `vendor/` has an integrity manifest: `vendor-integrity.json` records each third-party file's size
  and SHA-256, `npm run vendor:check` fails on an unrecorded change (part of `npm run check`), and
  `npm run vendor:manifest` accepts a reviewed upgrade. The bundle builder now shows the
  compressed transfer estimate (brotli 11 and gzip 9 per file) next to the minified total.
- `npm run sizes:explain` answers why a number moved: which sources changed since the recorded
  build, the change since the baseline, and the last history row. `sizes:check` labels each failure
  (`docs`, `baseline`, `budget`, `environment`) and exits 3 for a stale measurement environment and
  4 for a budget, so CI can route them differently; plugin counts in the prose are regenerated from
  `plugins/manifest.json` by `sizes:write` rather than maintained by hand.
- The baseline, history and delta now cover plugins and pages as well as artifacts, so a change is
  reviewed per surface, not only for the core. A weekly workflow
  (`.github/workflows/size-latest.yml`) re-measures on the newest Node and compares those bytes with
  the committed baseline, failing only on a real size change; it never rewrites the baseline, so the
  recorded environment stays where it was measured;
  `test/perf-budget.mjs` also measures editor creation for the core alone and core plus one plugin
  under a 4× CPU throttle, a create/destroy leak loop, long tasks and the full playground load,
  which catches parse and init work the byte budgets cannot see.
- The size story is where the change is reviewed: `npm run sizes:summary` prints a Markdown table
  of every surface with its delta, wire bytes and any over-budget ceiling, and
  `.github/workflows/size-report.yml` posts it as a sticky pull-request comment and a job summary.
  `--fail-on-change` makes the same comparison decide the scheduled newest-Node run, so only real
  byte changes fail there: it compares gzip as well as brotli for every artifact, page and reference
  configuration, and both metrics for each plugin rather than their total. `size-baseline.json` now
  records a `schemaVersion` and must name every surface in `size-budget.json`; a baseline with an
  unreadable version, or one missing a surface or still naming a file the build dropped, is an error
  with the names rather than a blank delta.
  `npm run sizes:explain` and the check's failure output also name the compressed core modules that
  moved, so "the core grew" points at a file. A weekly `size-ratchet` workflow lowers the ceilings
  that have slack and opens a reviewed PR.
- The runtime is budgeted as well as the download: startup request counts and a forbidden-asset
  list (the file manager and template index must not load before use), a slow-4G network emulation
  for time-to-interactive, and parser-blocking script and render-blocking stylesheet caps on the
  shipped page,
  service-worker cache entry/byte caps plus an offline-serving check, and a `getHTML()` output size
  with sanitise stability. Site images gained total and per-file caps, `index.d.ts` (and its parity
  with the runtime surface) has a budget, and the suite fails if it exceeds its time budget.
- A second build must be byte-identical, and no minified file may reference a map or embed a
  machine path. `npm run published:diff -- --dir <package>` compares the checkout with a published
  tarball at release time.
- Requests are budgeted, not just bytes: reference configurations and site pages cap their file
  count and add 300 B of framing per request to a wire ceiling, so splitting files cannot trade
  latency for bytes. Every generated documentation page has an HTML budget, example pages have
  payload and request caps, and the plugin manifest has a checked module contract (dependency
  existence, use and orphan detection) plus a browser registry check that every listed plugin
  registers. The measurement environment records platform and esbuild version, and `cost` can price
  a named feature group (`--feature tables`) rather than a single file.
- `test/api-surface.mjs` loads the readable core in jsdom, checks every non-optional member
  `index.d.ts` declares, and compares the public runtime surface (documented statics and methods
  without a leading underscore) with the reviewed snapshot in `api-surface.json`; private renaming
  does not touch the snapshot. The unused `AuroraDocs.version` static declaration was removed; the
  runtime has always exposed `AuroraDocs.VERSION`.
- `npm run check` now also covers the builder page, the documented sizes, the budgets, the package
  and the API surface, so a change that forgets one fails before the browser suite starts.
- Sizes are pinned to their measurement environment: `size-baseline.json` and each history row
  record the Node and zlib versions, and a different zlib build asks for `sizes:write` instead of
  reporting a phantom regression or silently eroding a floor.
- Every ceiling carries a history. `npm run sizes:raise -- <file> <gzip|brotli> <KB> "<reason>"` is
  the only way up: it appends the change and its reason to the budget, to the generated documentation
  and to this changelog, and `sizes:check` refuses a ceiling that does not match its last entry.
- `npm run sizes` reports the change since the baseline (artifacts and the largest per-file deltas),
  and a failing `sizes:check` prints the same diff, so a size regression is a direction and a size
  rather than a single number to bisect.
- Page and asset payloads are budgeted: `playground.html` (core, stylesheet, every plugin and
  AuroraBox, 37 files) and the `lang/`, `templates/` and `blocks/` folders. The plugin table now
  reports gzip and brotli per plugin, and plugin caps cover both; `npm run cost -- --plugins` adds
  each plugin's cost inside the full bundle (about twenty seconds, on demand).
- The stylesheet is attributed the same way as the core: leave-one-out compressed cost for every
  section already marked out by a comment, so print and ribbon CSS cannot grow invisibly.
- The package budget covers the unpacked size and the source maps, not just the tarball; the
  performance budget gains editor-creation time and a heap ceiling, which a byte budget cannot see.
- The ESM entry and the readable lite/full twins have ceilings of their own, and `size-history.jsonl`
  gains a growth guard: one recorded change may add at most 1 KB of core brotli before it has to be
  split or the limit raised deliberately.
- `test/size-write.mjs` proves `sizes:write` is deterministic: on a current tree it rewrites
  nothing, so the generated docs cannot churn on dates or iteration order. The two overlapping CI
  workflows were consolidated into one, with the failure logs kept.
- The minified core keeps its 43 KB brotli budget with about 340 bytes to spare. Duplicate
  expressions were folded rather than features dropped: one theme-class helper for panels drawn on
  `<body>`, one popover toggle for the toolbar, menubar and popover controls, one column-width
  measurement for dragging and for pinning the other columns, the empty `_ribbonCustomizable`
  guard removed, and the `/*!` banner shortened to name the licence (the full file list lives in
  `build-core.js`). `test/perf-budget.mjs` and the size tables are unchanged in shape.
- `npm run build`: writes the sanitiser policy (`build-sanitize.js`), concatenates the core into
  `dist/auroradocs.js`, and minifies it to `auroradocs.min.js` plus `auroradocs.min.css`. Two
  scripts in `dist/` at the project root, one readable and one minified; plugins stay separate in
  `plugins/`, also at the project root, with a minified twin for each. The superseded
  `auroradocs.bundle.js` and `auroradocs.min.combined.js` are gone.
- `npm test`: browser and unit checks (Chromium, axe-core accessibility audits, jsdom for Markdown).
  The harness refuses to run on port 8765 if something else holds it, verifies it is serving this
  folder, and needs Node ≥ 22 (`.nvmrc`; `AURORA_NODE` points it at another runtime, `AD_PORT`
  changes the port). Every check now honours `AD_BASE`, so the suite runs on any port.
- `build-min.mjs --check` compares the built output with a fresh minification without writing
  (CI runs it). `npm run sizes` reports the whole distribution and `npm run check` runs the
  sanitiser, minified-output, builder, size, package and API checks together.
- `npm run build:check` rebuilds and fails when any committed build output differs from the fresh
  one: `dist/`, `sanitizer/rules.php`, or a `plugins/*.min.js` twin (which `build-min.mjs` also
  writes, so a forgotten plugin rebuild used to pass). CI used to build before checking, so a
  change that forgot to commit its rebuilt files was silently built over; `tests.yml` now runs this
  before `npm run check`.
- `dist/auroradocs.esm.js` is the same core as an ES module, for bundlers; `dist/auroradocs.min.js`
  and `dist/auroradocs.min.css` ship source maps.
- `plugins/manifest.json` records every plugin file, its plugin name and its load dependencies;
  `test/plugin-manifest.mjs` keeps it in step with the folder and with `index.html`.
- `.github/workflows/tests.yml` runs the build check and the suite on Node 22, with Firefox and
  WebKit cross-browser jobs (`test/cross-browser.mjs`).
- `playground.html` plus `build-playground.mjs` build a static, no-backend playground in `site/`,
  served by `deploy/worker.js` through `deploy.json`.
- The example pages are held to the same bar as the editor: `test/examples-a11y.mjs` scans every one
  of them with axe, and every image in `examples/` carries an `alt`. `test/example-options.mjs` now
  also fails a page that overrides a shared shell background without setting its text colour, and one
  that re-declares what `examples/shell.css` already sets.
- The example option tables are generated from the source: `scripts/option-tables.mjs` takes the
  option names from `index.d.ts` and the Default cells from `DEFAULT_OPTIONS`, so a table cannot
  describe a default the editor no longer has.
- `npm run check` and `test/run-all.sh` now cover the same checks, and `test/gate-parity.mjs` fails
  when a check runs in only one of them or a test file is run by neither. `index.d.ts` and the
  example pages' shared stylesheets are capped with `test/size-budget.mjs`.

### Licence and packaging
- MIT (`LICENSE`). `package.json` is publishable: `main`, `module`, `style`, `files` and keywords,
  with `npm run check` / `npm run sizes` for releases. `test/version.mjs` keeps the version in
  `package.json`, the README, `AuroraDocs.VERSION`, the changelog and the built core in agreement.

### Distribution and tooling
- `index.d.ts` declares the options, every documented method, the built-in events and the plugin
  API. `package.json` gains `types`, an `exports` map, `unpkg`/`jsdelivr`, `homepage` and `author`;
  `test/types.mjs` compiles a usage fixture with `tsc --strict`.
- `dist/auroradocs.lite.min.js` is the core without table editing and column resizing (120.0 KB
  gzip against 125.5 KB); `dist/auroradocs.full.min.js` is the core plus every plugin (364.0 KB
  gzip). Both ship readable twins and source maps, and `build-min.mjs --check` covers all 39
  outputs. `test/build-variants.mjs` loads each bundle alone.
- `AuroraDocs.loadPlugins(names, opts)` reads `plugins/manifest.json`, resolves `requires` and
  adds the scripts in order, so a page needs no hand-written plugin tags.
- Every plugin now lives in its own folder: `plugins/<name>/` holds the source, its minified twin,
  its generated demo page (`index.html`) and the content it reads. The Blocks plugin's index and
  HTML are in `plugins/blocks/content/` and the Templates plugin's in
  `plugins/templates/content/`, so `plugins/` is one self-contained folder instead of a flat list
  plus two root-level asset folders. `loadPlugins()` still resolves every file through
  `plugins/manifest.json`; only the documented script paths changed. Five documentation ceilings
  were repaired afterwards because the longer paths made a few pages a fraction of a KB bigger:
  floor repair: the measurement moved inside the floor, not past the ceiling. The plugin catalog,
  each plugin page and the API guide now say where a shared library lives: the Blocks picker's
  source is in `plugins/snippets/` and its block library in `plugins/blocks/content/`, which is not
  the `blocks` (Block outlines) plugin beside it.
- `examples/csp.html`, `examples/csp-demo.js` and `test/csp.mjs` show the editor under a real
  Content-Security-Policy, including which directives plugins need.
- `lang/_template.json` plus `docs/TRANSLATING.md` give translators a starting point;
  `test/lang-template.mjs` keeps the template complete. `plugins/_template/plugin.js` is a documented
  plugin skeleton, ignored by the build and the manifest.
- `npm run release -- <version>` bumps the version in every file, rebuilds and verifies;
  `.github/workflows/release.yml` publishes a `v*` tag with provenance.
- `README.md` opens with a screenshot of the demo.

### Translations
- A language file now overrides plugin strings instead of being overwritten by them, and a plugin
  without a table for the chosen language falls back to its English one. Precedence is
  `options.strings` > language file > plugin table > built-in English, so a new language is one
  JSON file. `test/i18n-override.mjs` checks it and `test/i18n-keys.mjs` now also checks every
  plugin's `en`/`de` tables for missing keys, empty values and placeholder drift.

### Security
- The sanitiser policy (tags, attributes, styles, URL schemes, the YouTube embed rule) has one
  source, `sanitizer/rules.json`, generated into the browser sanitiser and into `sanitizer/rules.php`.
  `sanitizer/sanitize.php` is a DOM-based reference implementation for server endpoints using the
  same rules.   `test/sanitize-corpus.mjs` runs the same payloads through both engines, and
  `test/sanitize-rules.mjs` fails if a generated copy drifts.
- `filemanager/save.php` no longer sanitises with regular expressions: it requires
  `sanitizer/sanitize.php`. The bypasses recorded in `SECURITY-NOTES.md` were the reason.
- `examples/save-endpoint/server.mjs` is a reference Node endpoint that runs the same browser
  sanitiser in jsdom, so PHP and Node share one policy. `test/save-endpoints.mjs` posts every
  known bypass payload to both endpoints.

### Integration
- Dialogs run in AuroraBox when its script is on the page (`vendor/aurorabox.min.js`): the editor's
  dialog markup is hosted in AuroraBox's inline panel, with the built-in native `<dialog>` engine as
  the automatic fallback (`dialog.engine: 'auto' | 'aurorabox' | 'native'`). All dialog types,
  plugins and animations keep working in both engines. `examples/dialog-engine.html` shows the
  two engines side by side, including the per-call override.
- The built-in file manager client (`js/aurora-filemanager.js`) and its PHP backend
  (`filemanager/index.php`) were removed. File features now go through the real AuroraFM
  (`vendor/fm.min.js`): `openFileManager()` uses AuroraFM's own modal picker, and the upload button
  posts to AuroraFM's `action=upload` contract. The backend ships as `vendor/fm.php` and needs
  a writable `vendor/uploads/` folder and PHP (see the README).
- New checks: `test/dialog-engine.mjs` (both engines) and `test/fm-adoption.mjs` (the AuroraFM
  bridge); the stale AuroraBox smoke test (written against a different AuroraBox API) was removed.
  When the manager must stack above an open AuroraBox session it mounts in AuroraFM's own modal
  mode (`_modal`), so the stacked dialog carries the manager's full picker styling, and the
  dialog shell uses opacity-only transitions so the manager's fullscreen fills the browser
  window instead of stopping at the dialog box (a filled transform animation would otherwise
  become the containing block for its `position: fixed`).
- Themes: the editor accepts `'hc'` (high contrast: black on white, hard borders) and
  `theme: 'auto'`, which follows `data-theme` on `<body>` live (empty value is light;
  `AuroraDocs.pageTheme()` reads it, `editor.themeName()` reports the editor's theme, and
  `destroy()` disconnects the observer). The View menu's theme picker offers High contrast too.
- The demo page (`index.html`) now has a single editor that follows the page theme and a
  header button cycling light → dark → high contrast by writing `data-theme` on `<body>`.
- `fileUploadButton` no longer depends on the page configuring a CSRF token: it reads fm.php's
  `token` from the backend's `action=config` (cached per endpoint) when none is set. The token
  travels as the POST field fm.php actually checks (the `X-FM-Token` header is refused with 403).
- New checks: `test/page-theme.mjs` (data-theme mapping, auto-follow, opt-out, hc dialogs,
  observer teardown, demo toggle), `multiple: true` array resolve and the stacked manager's
  close-button cancel in `test/fm-adoption.mjs`, the stacked-fullscreen viewport check and a
  real `fileUploadButton` upload (with and without a configured token) in `test/fm-backend.mjs`.
- New example: `examples/page-theme.html`.
- Stacked AuroraBox levels no longer tear each other down. AuroraBox v1.2 hosts one <dialog>
  per stack level and fires aurorabox:closed on the closing dialog after emptying its content;
  the editor now remembers which level hosts a dialog at injection time and only cleans that
  session up when its own level closes. Before, closing a dialog in another level (for example
  AuroraFM's help modal, opened from the settings dropdown of a stacked file manager) emptied
  the underlying Insert dialog: no fields, no controls.
- All demo pages (index.html and every example that runs the editor) now load AuroraBox from
  `vendor/` (script + stylesheet), so their dialogs use the AuroraBox engine by default —
  previously only three pages did and the rest silently fell back to the native engine.

### Drafts
- The YouTube plugin and its section in the video dialog are gone: video selection is AuroraFM's
  job. The sanitiser still keeps a YouTube embed, and only that embed, so content pasted or chosen
  through the file manager still plays.
- `drafts` keeps a copy of unsaved content in local or session storage, so a reload, crash or closed
  tab does not lose work. `restore: 'prompt'` offers a Restore/Discard banner above the toolbar,
  `'auto'` restores at once, and `false` records only, for `draft()` / `restoreDraft()` in your own
  UI. The copy is cleared by a successful save and sanitised again on restore. `AuroraDocs.VERSION`
  and the draft timestamp are stored with it. The key follows `options.id` or the container's id,
  not the generated instance name, so a reload finds the same draft. `examples/drafts.html`
  demonstrates the whole path: type, reload, restore from the banner, or use the API directly.
- Draft writes are guarded: `drafts.maxBytes` (default 2 MB) refuses a copy before it can fill the
  origin's storage, a failed write no longer fails silently, and `draftError()` reports `'too-large'`,
  `'quota'` or `'unavailable'` so a host can tell a huge document from a full browser.
- When another tab writes the same local-storage draft while this document has unsaved changes, the
  editor says so (`draftOtherTab`) instead of letting the next autosave replace that copy silently.

### Read-only rendering
- `AuroraDocs.render(target, html, options)` sanitises stored content and renders it in a
  `div.aurora-render` with the reading styles, without an editor, toolbar, dialogs, icons or
  language requests. It needs only `js/auroradocs.js` and `js/aurora-sanitize.js`, takes the same
  `sanitize` overrides the editor does, and returns the element it made. `examples/render.html`
  renders a saved copy and a hostile one beside the editor that produced them.
- The sanitiser's `removeTags: ['iframe']` override now removes YouTube embeds too, in both engines;
  before, the special-cased iframe ignored the allowlist.

### Documentation and checks
- The built site now includes the guide (`docs.html`, generated from the README), the API reference
  (`api.html`, from `docs/API.md`) and an examples gallery (`examples.html`), alongside the
  playground and the example pages themselves. `scripts/md-to-html.mjs` renders the Markdown, so the
  site still has no dependencies, and `test/docs-site.mjs` loads the pages and checks their links.
- `test/docs-structure.mjs` checks the Markdown's structure rather than its words: every fence closes and renders as one code block, every table row has its header's cell count and renders with that many cells, no line is a leftover fragment, and every in-page anchor has a heading. It found that table cells escaped as `a \| b` were split into two, which the renderer now handles.
- `test/docs-drift.mjs` keeps the documentation honest against `index.d.ts` and the disk: every
  README option is declared, every declared option is in the README, every public method in the API
  reference exists, every example page is linked from `index.html`, and every option named in an
  example's options table is real.
- `test/package-install.mjs` packs the tarball, installs it into a clean project offline and
  resolves every `exports` subpath, including the templates, blocks, icons and language folders the
  plugins read at run time.
- `test/clipboard-fixtures.mjs` checks the paste plugins against fixtures in
  `test/fixtures/clipboard/` for Excel, LibreOffice Calc, Google Sheets, Apple Numbers, Word,
  Google Docs, LibreOffice Writer and Outlook, and against the plain markup Notion, Confluence and
  Apple Pages copy.
- `test/sanitize-fuzz.mjs` generates deterministic markup and requires the two sanitisers to produce
  the same document for well-formed input and the same verdicts for parser-hostile fragments, so the
  PHP and browser policies cannot drift apart.
- `test/scenarios.mjs` sets budgets on realistic work: keystroke latency in a 200-section document,
  a 5,000-row table, and a 1 MB document through load, save and reload.
- `test/a11y-names.mjs` checks that every toolbar control exposes an accessible name, the editing
  area is labelled, the status slot is a polite live region, focus is visible and a dialog closes on
  Escape. `docs/A11Y-TESTING.md` is the manual screen-reader script that automation cannot replace.
- `test/builder.mjs` checks the bundle builder against the manifest and the files on disk, including
  dependency selection, the size total and the copied snippet.
- The site now also ships `plugins.html` and one generated page per plugin (file names, real sizes,
  dependencies and the examples that load them), `builder.html`, and the framework, saving and
  accessibility pages (`docs/FRAMEWORKS.md`, `docs/SAVE-ENDPOINTS.md`, `docs/A11Y-TESTING.md`).
- `test/drafts.mjs` and `test/a11y-live.mjs` cover draft recovery and the polite announcements for
  the character limit.
- The cross-browser checks grew from 11 to 18: tracked changes, image slots, the text menu bar, the
  collapsed side toolbar, drafts and the toolbar's ARIA state now run on Firefox and WebKit too.
  They found two tracked-changes bugs, both fixed: the first character typed into an empty block
  escaped its `<ins>`, and Firefox produced one `<ins>` per keystroke instead of one per run.
- Toolbar buttons now carry `aria-disabled` in every state, and the character-limit warning is
  announced once through the status slot while the counter itself stays `aria-live="off"`.
- `README.md` has an Examples table linking all 24 example pages, and `docs/API.md` no longer
  carries a stale partial list of them.
- `index.d.ts` types the API of every shipped plugin (30 interfaces), so `getPlugin()` is no longer
  `any` for them, and `test/types-usage.ts` exercises those types.
- `docs/RECIPES.md` adds task-oriented recipes; the documentation checks now derive options,
  defaults, source links and event payloads from the code.
- Code blocks are focusable for keyboard scrolling.

### Performance, packaging and release
- Creating an editor no longer builds its toolbar three times. `setFeature()` re-rendered during
  init, and the post-plugin render ran even when no plugin had added a command: a 32 ms create was
  30 ms of toolbar. It now renders once with no plugins and twice with them, measured at 11.7 ms
  (from 26.5 ms) and 43.2 ms at 4x CPU throttle (from 110 ms). `test/perf-budget.mjs` counts the
  renders as well as the time, so the regression cannot return silently, and the four create
  ceilings were tightened from 21x/14x/7x/5x the measurement to 5x/4.6x/4.3x/3.7x. The performance
  baseline was re-recorded on the same machine class afterwards, so the trend compares against the
  fixed build rather than against numbers from before the features it now includes.
- `scripts/budget-debt.mjs` (`npm run sizes:debt`) reports the ledger behind the headings:
  granted bytes per ceiling, measured size, slack, and the room above the floor. It makes 1.3 MB of
  historical grants and the surfaces that were never ratcheted visible in one table;
  `test/budget-debt.mjs` checks its arithmetic against every history.
- `scripts/release-preflight.mjs` checks what a release cannot undo: one version in
  `package.json`, the lockfile, the built `VERSION` and the README; a CHANGELOG heading; a
  publishable package; the tarball's required and forbidden files; and the git tag and remote as
  warnings. It runs in the release workflow before the publish step, and
  `test/release-preflight.mjs` proves both directions with a bogus version.
- Every plugin now ships an ES module twin (`plugins/<name>/aurora-<name>.esm.js`), generated by
  `scripts/plugin-esm.mjs` and exposed as `auroradocs/plugins/<name>/esm`. An app that imports the
  core as a module can import its plugins instead of adding 30 script tags, and a bundler keeps one
  copy of the core. `test/consumer-build.mjs` packs the tarball, extracts it into a clean project,
  bundles it with esbuild, and drives the module build, two plugin twins, the custom element and
  `server/render.mjs` in Chromium and Node.
- `test/syntax-floor.mjs` declares and enforces the language floor (ES2017) that
  `docs/COMPATIBILITY.md` now states: each shipped file is transformed at the floor and at esnext,
  and a difference fails.
- `docs/` and the playground: `playground.html` accepts `#doc=<base64url>` and has a Copy link
  button, so a demo or a bug report can point at an exact document (`test/playground-share.mjs`).
- The changelog is split per release by `scripts/changelog-pages.mjs`: the newest release renders on
  `changelog.html` and older ones get their own page linked from a release index, so that page's
  payload stops growing with the project's history.
- Both PHP demo endpoints (`filemanager/save.php`, `revisions/index.php`) refuse every request
  unless the server runs with `AURORA_DEMO_ENABLED=1`; the test checks the refusal and the enabled
  behaviour. This is an accident guard, not authentication.
- `test/cross-browser.mjs` grew from 21 to 27 checks (find and replace, lists, code view, the
  ribbon and menu-bar arrow keys), all green on Chromium, Firefox and WebKit; the new weekly
  `cross-engine` workflow runs it on Firefox and WebKit. The rest of the suite remains
  Chromium-only, which `docs/COMPATIBILITY.md` still says.
- `test/pseudo-locale.mjs` runs the interface in `qps.json` at 1280, 1024 and 768 px, checking that
  no toolbar button leaves the viewport, every menu panel fits, the ribbon tab bar does not scroll,
  and no English string is left untranslated.

### Known limits
- `filemanager/save.php` is a demo endpoint. At 1.0.0 it sanitised with the shared policy but had no
  authentication, authorisation or CSRF protection. It is disabled unless `AURORA_DEMO_ENABLED=1`;
  that guard prevents accidents, not attackers. 1.0.2 adds opt-in session authentication, CSRF and
  per-owner storage through `server/demo-auth.php`; keep it disabled or put it behind your session
  layer before exposing it (see SECURITY-NOTES.md).
- `revisions/index.php` is a demo endpoint too. At 1.0.0 it used its own stopgap sanitiser, had no
  session or ownership check, and kept SQLite under the web root. It is also disabled unless
  `AURORA_DEMO_ENABLED=1`. 1.0.2 uses the shared sanitiser policy, refuses a SQLite file inside the
  web root, and adds opt-in session auth, `ownerColumns` ownership and a sixth `$user` argument for
  `authorize`. Review it before use; SECURITY-NOTES.md lists the points.
- The lock is for viewers, not security: the page's own code can still change a locked editor.
- Clipboard paste is checked with fixtures in `test/fixtures/clipboard/`. They follow the formats
  Excel, LibreOffice Calc, Word, Google Docs and Google Sheets write, but they were assembled from
  those formats rather than captured on every version of each application.
- Drafts (`drafts`) are stored in the browser's local or session storage, which any script on the
  page can read. Use server-side saving for confidential documents.
