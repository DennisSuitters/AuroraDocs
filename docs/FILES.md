# AuroraDocs — Files and sizes

What each path in the repository is for, what the published files weigh, and every size
table the size report writes. The editor’s methods, events, commands and plugins are in
[API.md](API.md); the build and release commands are in [DEVELOPING.md](DEVELOPING.md).

## Files

| Path | Purpose |
| --- | --- |
| `index.html` | The demo page: one editor that follows the page theme, a theme toggle (light → dark → high contrast) on `<body data-theme>`, the API list and the examples. |
| `js/` | The editor and its modules. Load them in the order shown in the quick start. |
| `plugins/` | The shipped plugins, one folder per plugin (`plugins/<name>/aurora-<name>.js`) with its minified twin and a generated demo page. `manifest.json` lists every file, its plugin name, its description and API anchor, and what must load before it. Load the ones you use after the core, either file but not both; they are never bundled. |
| `dist/` | The built distribution: `auroradocs.js` (every core file, readable), `auroradocs.esm.js` (the same core as an ES module), `auroradocs.min.js` and `auroradocs.min.css`, with source maps for the minified pair. `auroradocs.lite.*` leaves out table editing and column resizing; `auroradocs.full.*` is the core plus every plugin. Plugins are never inside the plain core. |
| `index.d.ts` | TypeScript declarations for the options, methods, events and plugin API. `npm run typecheck` compiles a usage fixture against them. |
| `plugins/_template/plugin.js` | A documented plugin skeleton. Not in the manifest and not built: copy it to start a plugin. |
| `docs/TRANSLATING.md` | How to add a language from `lang/_template.json`. |
| `css/auroradocs.css` | Styles, including the three themes. It imports `css/auroratoasts.min.css`, the built toast stylesheet copied from `../AuroraToasts/dist/` by `build-min`. |
| `css/auroratoasts.min.css` | Generated copy of the built toast stylesheet from `../AuroraToasts/dist/auroratoasts.min.css`, so the unminified stylesheet works in the package and on a static host. |
| `sanitizer/` | The sanitiser policy (`rules.json`, generated into `rules.php`) and `sanitize.php`, the reference server-side sanitiser. |
| `docs/API.md` | The API reference. The guide is `README.md`. |
| `docs/FILES.md` | This page: the file layout and every size table. |
| `docs/PLUGIN-REFERENCE.md` | Every shipped plugin's options, methods and behaviour, and how to write one. |
| `docs/DEVELOPING.md` | The developer guide: build, tests, how the documentation pages are generated, and the size-budget tools. |
| `docs/MIGRATING.md` | What changed for 1.0: Trusted Types, print setup, DOCX parts, conflicts, offline encryption, the math plugin, server rendering and the web component. |
| `adapters/element.js` | The `<aurora-docs>` custom element, with its types in `element.d.ts`. |
| `adapters/auto.js` | Mounts every `[data-aurora-docs]` element on load, with per-host options from `data-aurora-options`, for pages that are rendered rather than scripted. |
| `server/render.mjs` | DOM-free sanitiser and renderer for stored HTML. |
| `sw/aurora-offline-sw.js` | App-shell service worker for the offline plugin. Copy it beside your page. |
| `build-docs.mjs`, `scripts/docs-pages.mjs` | The documentation build and its page manifest (page order, navigation labels, plugin-to-API anchors). |
| `.nvmrc` | The Node version the build and checks need: 22.23.5, the version `size-baseline.json` was measured with. |
| `lang/` | Language files, `en.json` and `de.json`. A language file may also translate plugin strings; see [Translations](API.md#translations). |
| `icons/` | SVG icons for the editor, one file per command. `sprite.svg`, `names.json` and `inline.js` in this folder are generated from them by `node scripts/build-icons.mjs`: edit the artwork, then rebuild, or `npm run check` reports the generated files as stale. |
| `favicon.svg` | Icon for the demo and example pages. |
| `vendor/` | The two integrated libraries: AuroraBox (`aurorabox.min.js`/`.css`) and AuroraFM (`fm.min.js`/`.css`, with its TypeScript definitions in `fm.d.ts`), plus AuroraFM's `fm.php` backend with its `uploads/` folder (sample files; uploads and thumbnails land here). |
| `filemanager/` | The demo save endpoint (`save.php`). Needs PHP. |
| `revisions/` | Database-backed revisions endpoint (`index.php`) and its settings (`config.php`). Needs PHP and a database. |
| `templates/` | Template index (`index.json`), the template HTML files and their thumbnails, used by the templates plugin. |
| `examples/` | Example pages, one per feature: every page shows the setup source its demo needs and ends with the options it sets and the functions it calls. The README's [Examples](../README.md#examples) table lists them all; `npm run docs` renders the same list at `examples.html` in the project root. |
| `SECURITY-NOTES.md` | Known gaps and production cautions. Read it before going live. |
| `playground.html` | A local demo of a selection of plugins, with no backend. Open it with `npm run serve`; it is not part of the documentation pages. |
| Generated pages | `npm run docs` writes the documentation HTML into the project root: the guide (`docs.html`), the features and options pages, the API reference (`api.html`), the examples gallery (`examples.html`), the icon gallery (`icons.html`), the plugin catalog (`plugins.html` plus one page per plugin), the plugin reference (`plugin-reference.html`), `builder.html`, `changelog.html`, `security.html`, `developing.html`, `search.html` and the framework, saving, accessibility, migrating and translating pages. They reference the project's own files and share one navigation, an "On this page" list and previous/next links; `search.html` filters an inline index of every heading. Not tracked in git and never published. |

<!-- size-report:start -->
### Bundle sizes

`npm run sizes` prints this section from the files on disk; `npm run sizes:write` rewrites it,
and `npm run sizes:check` (part of `npm run check`) fails when any figure here, in the README
or in the CHANGELOG is stale. Minified, before compression:

| File | Size |
| --- | --- |
| `dist/auroradocs.min.js` | 407.9 KB (120.0 KB gzip, 99.0 KB brotli) |
| `dist/auroradocs.lite.min.js` | 388.3 KB (114.6 KB gzip, 94.8 KB brotli) |
| `dist/auroradocs.full.min.js` | 1192.4 KB (354.1 KB gzip, 279.3 KB brotli) |
| `dist/auroradocs.min.css` | 131.4 KB (21.0 KB gzip, 17.8 KB brotli) |
| `dist/auroradocs.js` | 765.0 KB (207.0 KB gzip, 166.9 KB brotli) |
| `dist/auroradocs.esm.js` | 765.0 KB (207.0 KB gzip, 166.9 KB brotli) |
| `dist/auroradocs.lite.js` | 727.7 KB (198.0 KB gzip, 159.8 KB brotli) |
| `dist/auroradocs.full.js` | 2321.2 KB (598.3 KB gzip, 452.6 KB brotli) |
| all 80 plugin files | 1511.4 KB (761.9 KB minified) |

**Lower-effort encodings.** Quality 11 is the like-for-like baseline; a host that does not spend
maximum effort serves more. `gzip -6` and brotli quality 9 are what those users download:

| File | gzip 6 | brotli q9 |
| --- | --- | --- |
| `dist/auroradocs.min.js` | 120.4 KB | 107.2 KB |
| `dist/auroradocs.lite.min.js` | 115.0 KB | 102.6 KB |
| `dist/auroradocs.full.min.js` | 355.2 KB | 303.5 KB |
| `dist/auroradocs.min.css` | 21.2 KB | 19.0 KB |
| `dist/auroradocs.js` | 207.7 KB | 182.8 KB |
| `dist/auroradocs.esm.js` | 207.7 KB | 182.8 KB |
| `dist/auroradocs.lite.js` | 198.7 KB | 175.1 KB |
| `dist/auroradocs.full.js` | 600.8 KB | 500.6 KB |

### Ceilings and caps

`size-budget.json` holds a gzip and a brotli ceiling for every published file and
page. Each ceiling carries a floor: a build passes only while it stays that far below the
ceiling, so passing always leaves room for the next change. A ceiling only moves through
`npm run sizes:ratchet` (down, to the measured size plus its floor, so the room the next change is
allowed is not given back) or `npm run sizes:raise` (up, with a reason),
which record the change in this table and in `CHANGELOG.md`. The plugin and package caps are in
the same file.

| File | Metric | Ceiling | Floor | Headroom | Since |
| --- | --- | --- | --- | --- | --- |
| `dist/auroradocs.min.js` | gzip | 121.8 KB | 1.5 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.min.js` | brotli | 99.5 KB | 0.2 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.min.js` | raw | 410.9 KB | 2 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.min.js` | brotli9 | 108.5 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.lite.min.js` | gzip | 115.9 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.lite.min.js` | brotli | 95.6 KB | 0.5 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.lite.min.js` | raw | 390.8 KB | 1.5 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.lite.min.js` | brotli9 | 103.7 KB | 0.75 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.full.min.js` | gzip | 356.5 KB | 2 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.full.min.js` | brotli | 281.6 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.full.min.js` | raw | 1197.4 KB | 4 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.full.min.js` | brotli9 | 305.8 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.min.css` | gzip | 21.8 KB | 0.5 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.min.css` | brotli | 18.9 KB | 0.5 KB | 0.6 KB | 2026-12-26 |
| `dist/auroradocs.min.css` | raw | 133.4 KB | 1 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.min.css` | brotli9 | 19.9 KB | 0.4 KB | 0.5 KB | 2026-12-26 |
| `dist/auroradocs.js` | gzip | 208.3 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.js` | brotli | 168.3 KB | 1 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.js` | raw | 768.0 KB | 2 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.js` | brotli9 | 184.2 KB | 1 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.esm.js` | gzip | 208.3 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.esm.js` | brotli | 168.3 KB | 1 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.esm.js` | raw | 768.0 KB | 2 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.esm.js` | brotli9 | 184.2 KB | 1 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.lite.js` | gzip | 199.3 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.lite.js` | brotli | 161.2 KB | 1 KB | 0.4 KB | 2026-12-27 |
| `dist/auroradocs.lite.js` | raw | 730.7 KB | 2 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.lite.js` | brotli9 | 176.4 KB | 1 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.full.js` | gzip | 600.6 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.full.js` | brotli | 454.9 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `dist/auroradocs.full.js` | raw | 2326.2 KB | 4 KB | 1.0 KB | 2026-12-27 |
| `dist/auroradocs.full.js` | brotli9 | 502.9 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `playground.html` | gzip | 253.1 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `playground.html` | brotli | 216.5 KB | 2 KB | 0.3 KB | 2026-12-27 |
| `core` | gzip | 142.8 KB | 1.5 KB | 0.3 KB | 2026-12-27 |
| `core` | brotli | 118.6 KB | 1.5 KB | 0.3 KB | 2026-12-27 |
| `common` | gzip | 193.7 KB | 2 KB | 0.4 KB | 2026-12-27 |
| `common` | brotli | 164.0 KB | 2 KB | 0.3 KB | 2026-12-27 |

Ceilings and caps raised since the budgets were introduced:

| File | Metric | From | To | Date | Reason |
| --- | --- | --- | --- | --- | --- |
| `dist/auroradocs.min.js` | gzip | 52 KB | 53.5 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.min.js` | gzip | 53.5 KB | 55 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.min.js` | gzip | 55 KB | 56 KB | 2026-12-02 | the textarea mount and wrapped data field |
| `dist/auroradocs.min.js` | gzip | 56 KB | 59.5 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.js` | gzip | 59.5 KB | 65.2 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.min.js` | gzip | 65.2 KB | 65.5 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.min.js` | gzip | 65.5 KB | 67.1 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.min.js` | gzip | 63.7 KB | 64.7 KB | 2026-12-03 | reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room |
| `dist/auroradocs.min.js` | gzip | 63.7 KB | 64.6 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.min.js` | gzip | 64.6 KB | 65.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.min.js` | gzip | 65.7 KB | 65.9 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.min.js` | gzip | 65.9 KB | 66.1 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.min.js` | gzip | 66.1 KB | 66.4 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.min.js` | gzip | 66.4 KB | 66.8 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.min.js` | gzip | 66.8 KB | 67.1 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.min.js` | gzip | 67.1 KB | 68.4 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.min.js` | gzip | 68.4 KB | 70.1 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.min.js` | gzip | 70.1 KB | 72.3 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.min.js` | gzip | 72.3 KB | 74.5 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.min.js` | gzip | 74 KB | 77 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.min.js` | gzip | 77 KB | 78.5 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.min.js` | gzip | 78.5 KB | 79.9 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.min.js` | gzip | 79.9 KB | 81 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.min.js` | gzip | 81 KB | 81.9 KB | 2026-12-07 | the fullscreen style context layout coverage |
| `dist/auroradocs.min.js` | gzip | 81.9 KB | 83.1 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.min.js` | gzip | 83.1 KB | 83.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.js` | gzip | 83.5 KB | 84.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.js` | gzip | 84.2 KB | 84.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.js` | gzip | 84.3 KB | 84.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.js` | gzip | 84.4 KB | 85.4 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.min.js` | gzip | 85.4 KB | 86.7 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.min.js` | gzip | 86.7 KB | 88.6 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.min.js` | gzip | 88.6 KB | 89.5 KB | 2026-12-15 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.min.js` | gzip | 89.5 KB | 91.9 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.min.js` | gzip | 91.9 KB | 92.4 KB | 2026-12-16 | toast lifecycle review: cleanup roots earlier, keep detached containers, reuse callbacks and simplify ownership |
| `dist/auroradocs.min.js` | gzip | 92.4 KB | 92.5 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.min.js` | gzip | 92.5 KB | 93.1 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `dist/auroradocs.min.js` | gzip | 93.1 KB | 95.3 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.min.js` | gzip | 95.3 KB | 96 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.min.js` | gzip | 96 KB | 99.8 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.min.js` | gzip | 99.8 KB | 101.5 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.min.js` | gzip | 101.5 KB | 106 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.min.js` | gzip | 106 KB | 107.4 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.min.js` | gzip | 107.4 KB | 111.3 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.min.js` | gzip | 111.3 KB | 111.5 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.min.js` | gzip | 111.5 KB | 112.2 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.min.js` | gzip | 112.2 KB | 112.4 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.min.js` | gzip | 112.4 KB | 112.9 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.min.js` | gzip | 112.9 KB | 113.6 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.min.js` | gzip | 113.6 KB | 114.6 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.min.js` | gzip | 114.6 KB | 120.8 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.min.js` | gzip | 120.8 KB | 121.8 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.min.js` | brotli | 43 KB | 43.5 KB | 2026-12-01 | the save.submitBy form-submit branch is new code in the core bundle |
| `dist/auroradocs.min.js` | brotli | 43.5 KB | 44.5 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.min.js` | brotli | 44.5 KB | 46 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.min.js` | brotli | 46 KB | 47 KB | 2026-12-02 | the textarea mount and wrapped data field |
| `dist/auroradocs.min.js` | brotli | 47 KB | 49.8 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.js` | brotli | 49.8 KB | 54.5 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.min.js` | brotli | 54.5 KB | 55.4 KB | 2026-12-03 | AuroraDocs.create() initialises every element its target names |
| `dist/auroradocs.min.js` | brotli | 52.6 KB | 53.6 KB | 2026-12-03 | reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room |
| `dist/auroradocs.min.js` | brotli | 52.6 KB | 53.5 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.min.js` | brotli | 53.5 KB | 54.3 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.min.js` | brotli | 54.3 KB | 54.5 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.min.js` | brotli | 54.5 KB | 54.7 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.min.js` | brotli | 54.7 KB | 55 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.min.js` | brotli | 55 KB | 55.3 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.min.js` | brotli | 55.3 KB | 56.3 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.min.js` | brotli | 56.3 KB | 57.8 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.min.js` | brotli | 57.8 KB | 59.6 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.min.js` | brotli | 59.6 KB | 61.3 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.min.js` | brotli | 60.7 KB | 61.7 KB | 2026-12-05 | the published forms runtime, its API reference and the save response guard |
| `dist/auroradocs.min.js` | brotli | 61.7 KB | 63.2 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.min.js` | brotli | 63.2 KB | 64.5 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.min.js` | brotli | 64.5 KB | 65.6 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.min.js` | brotli | 65.6 KB | 67.1 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.min.js` | brotli | 67.1 KB | 68.1 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.min.js` | brotli | 68.1 KB | 68.8 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.min.js` | brotli | 68.8 KB | 69.8 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.min.js` | brotli | 69.8 KB | 70.9 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.min.js` | brotli | 70.9 KB | 72.4 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.min.js` | brotli | 72.4 KB | 73.4 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.min.js` | brotli | 73.4 KB | 75.2 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.min.js` | brotli | 75.2 KB | 75.3 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes and editor error defaults |
| `dist/auroradocs.min.js` | brotli | 75.3 KB | 75.4 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.min.js` | brotli | 75.4 KB | 75.5 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.min.js` | brotli | 75.5 KB | 76 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `dist/auroradocs.min.js` | brotli | 76 KB | 77.7 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.min.js` | brotli | 77.7 KB | 78.3 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.min.js` | brotli | 78.3 KB | 81.6 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.min.js` | brotli | 81.6 KB | 83 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.min.js` | brotli | 83 KB | 86.6 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.min.js` | brotli | 86.6 KB | 87.9 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.min.js` | brotli | 87.9 KB | 91.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.min.js` | brotli | 91.1 KB | 91.9 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.min.js` | brotli | 91.9 KB | 92.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.min.js` | brotli | 92.5 KB | 93.6 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.min.js` | brotli | 93.6 KB | 98.9 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.min.js` | brotli | 98.9 KB | 99.5 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.lite.min.js` | gzip | 47 KB | 48 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.min.js` | gzip | 48 KB | 50 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.min.js` | gzip | 50 KB | 51 KB | 2026-12-02 | declarative toolbar order and groups |
| `dist/auroradocs.lite.min.js` | gzip | 51 KB | 54.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.min.js` | gzip | 54.1 KB | 59.9 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | gzip | 59.9 KB | 60.8 KB | 2026-12-03 | AuroraDocs.create() initialises every element its target names |
| `dist/auroradocs.lite.min.js` | gzip | 60.8 KB | 61.8 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.min.js` | gzip | 58.7 KB | 59.5 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.min.js` | gzip | 59.5 KB | 60.6 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.lite.min.js` | gzip | 60.6 KB | 60.8 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.lite.min.js` | gzip | 60.8 KB | 61 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.lite.min.js` | gzip | 61 KB | 61.2 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.lite.min.js` | gzip | 61.2 KB | 61.7 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.lite.min.js` | gzip | 61.7 KB | 62 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.lite.min.js` | gzip | 62 KB | 63.3 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.lite.min.js` | gzip | 63.3 KB | 65 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.lite.min.js` | gzip | 65 KB | 67.2 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.lite.min.js` | gzip | 67.2 KB | 69.3 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.lite.min.js` | gzip | 68.9 KB | 71.9 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.lite.min.js` | gzip | 71.9 KB | 73.3 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.lite.min.js` | gzip | 73.3 KB | 74.8 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.lite.min.js` | gzip | 74.8 KB | 75.8 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.lite.min.js` | gzip | 75.8 KB | 76.8 KB | 2026-12-07 | the fullscreen style context layout coverage |
| `dist/auroradocs.lite.min.js` | gzip | 76.8 KB | 78 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.lite.min.js` | gzip | 78 KB | 78.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 78.3 KB | 78.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 78.4 KB | 79 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 79 KB | 79.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 79.1 KB | 79.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 79.2 KB | 80.3 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.lite.min.js` | gzip | 80.3 KB | 81.5 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.lite.min.js` | gzip | 81.5 KB | 83.5 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.lite.min.js` | gzip | 83.5 KB | 84.6 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.lite.min.js` | gzip | 84.6 KB | 86.8 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.lite.min.js` | gzip | 86.8 KB | 87.4 KB | 2026-12-16 | toast lifecycle review and sibling toast shortcut: detached containers, earlier root cleanup, reused callbacks and one ownership list |
| `dist/auroradocs.lite.min.js` | gzip | 87.4 KB | 88 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `dist/auroradocs.lite.min.js` | gzip | 88 KB | 90.2 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.lite.min.js` | gzip | 90.2 KB | 90.9 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.lite.min.js` | gzip | 90.9 KB | 94.7 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.lite.min.js` | gzip | 94.7 KB | 96.4 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.lite.min.js` | gzip | 96.4 KB | 100.9 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.lite.min.js` | gzip | 100.9 KB | 102.2 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.lite.min.js` | gzip | 102.2 KB | 106.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.lite.min.js` | gzip | 106.1 KB | 106.4 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.lite.min.js` | gzip | 106.4 KB | 107.1 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.lite.min.js` | gzip | 107.1 KB | 107.3 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.lite.min.js` | gzip | 107.3 KB | 107.8 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.lite.min.js` | gzip | 107.8 KB | 108.4 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.lite.min.js` | gzip | 108.4 KB | 108.5 KB | 2026-12-25 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.min.js` | gzip | 108.5 KB | 109.5 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.lite.min.js` | gzip | 108.7 KB | 109.2 KB | 2026-12-25 | shared triggerQuery helper in the core and its API row |
| `dist/auroradocs.lite.min.js` | gzip | 109.2 KB | 115 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.lite.min.js` | gzip | 115 KB | 115.9 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.lite.min.js` | brotli | 40.5 KB | 41 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.min.js` | brotli | 41 KB | 43 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.min.js` | brotli | 43 KB | 46 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.min.js` | brotli | 46 KB | 50.7 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | brotli | 50.7 KB | 51 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | brotli | 51 KB | 52.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.min.js` | brotli | 49.2 KB | 50 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.min.js` | brotli | 50 KB | 50.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.lite.min.js` | brotli | 50.7 KB | 50.9 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.lite.min.js` | brotli | 50.9 KB | 51.2 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.lite.min.js` | brotli | 51.2 KB | 51.6 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.lite.min.js` | brotli | 51.6 KB | 52.8 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.lite.min.js` | brotli | 52.8 KB | 54.3 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.lite.min.js` | brotli | 54.3 KB | 56.2 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.lite.min.js` | brotli | 56.2 KB | 57.8 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.lite.min.js` | brotli | 57.3 KB | 59.8 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.lite.min.js` | brotli | 59.8 KB | 61 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.lite.min.js` | brotli | 61 KB | 62.1 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.lite.min.js` | brotli | 62.1 KB | 63.6 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.lite.min.js` | brotli | 63.6 KB | 64.6 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.lite.min.js` | brotli | 64.6 KB | 65.3 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.lite.min.js` | brotli | 65.3 KB | 66.3 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.lite.min.js` | brotli | 66.3 KB | 67.4 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.lite.min.js` | brotli | 67.4 KB | 68.9 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.lite.min.js` | brotli | 68.9 KB | 69.8 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.lite.min.js` | brotli | 69.8 KB | 71.7 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.lite.min.js` | brotli | 71.7 KB | 71.8 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes and editor error defaults |
| `dist/auroradocs.lite.min.js` | brotli | 71.8 KB | 71.9 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.lite.min.js` | brotli | 71.9 KB | 72 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.lite.min.js` | brotli | 72 KB | 72.6 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `dist/auroradocs.lite.min.js` | brotli | 72.6 KB | 74.3 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.lite.min.js` | brotli | 74.3 KB | 75 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.lite.min.js` | brotli | 75 KB | 78.2 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.lite.min.js` | brotli | 78.2 KB | 79.6 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.lite.min.js` | brotli | 79.6 KB | 83.2 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.lite.min.js` | brotli | 83.2 KB | 84.4 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.lite.min.js` | brotli | 84.4 KB | 87.7 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.lite.min.js` | brotli | 87.7 KB | 88.4 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.lite.min.js` | brotli | 88.4 KB | 88.6 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.lite.min.js` | brotli | 88.6 KB | 89.1 KB | 2026-12-24 | auto theme follows the system colour scheme so plugin demo pages need no inline theme script |
| `dist/auroradocs.lite.min.js` | brotli | 89.1 KB | 90.1 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.lite.min.js` | brotli | 90.1 KB | 94.9 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.lite.min.js` | brotli | 94.9 KB | 95.6 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.full.min.js` | gzip | 122 KB | 123 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.min.js` | gzip | 123 KB | 124 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `dist/auroradocs.full.min.js` | gzip | 124 KB | 127.4 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.min.js` | gzip | 127.4 KB | 127.6 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | gzip | 127.6 KB | 127.9 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | gzip | 127.9 KB | 129.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.min.js` | gzip | 122.7 KB | 123.6 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.min.js` | gzip | 123.6 KB | 124.8 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.full.min.js` | gzip | 124.8 KB | 125.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.full.min.js` | gzip | 125.2 KB | 125.5 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.full.min.js` | gzip | 125.5 KB | 125.8 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.full.min.js` | gzip | 125.8 KB | 126.1 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.full.min.js` | gzip | 126.1 KB | 127.6 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.full.min.js` | gzip | 127.6 KB | 129.5 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.full.min.js` | gzip | 129.5 KB | 131.8 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.full.min.js` | gzip | 131.8 KB | 140.2 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.full.min.js` | gzip | 140.2 KB | 149.2 KB | 2026-12-05 | the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch |
| `dist/auroradocs.full.min.js` | gzip | 147.7 KB | 153.2 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.full.min.js` | gzip | 152.5 KB | 153.6 KB | 2026-12-05 | table action icons for the contextual Table ribbon |
| `dist/auroradocs.full.min.js` | gzip | 153.6 KB | 154.6 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.full.min.js` | gzip | 154.6 KB | 156.1 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.full.min.js` | gzip | 156.1 KB | 157.1 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.full.min.js` | gzip | 157.1 KB | 158.4 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.full.min.js` | gzip | 158.4 KB | 160 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.full.min.js` | gzip | 160 KB | 161.9 KB | 2026-12-08 | the full bundle now ships the email export and four newsletter layouts |
| `dist/auroradocs.full.min.js` | gzip | 161.9 KB | 165.3 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `dist/auroradocs.full.min.js` | gzip | 165.3 KB | 167 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `dist/auroradocs.full.min.js` | gzip | 167 KB | 168.2 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `dist/auroradocs.full.min.js` | gzip | 168.2 KB | 169.1 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.min.js` | gzip | 169.1 KB | 169.6 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.min.js` | gzip | 169.6 KB | 176 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `dist/auroradocs.full.min.js` | gzip | 176 KB | 187.2 KB | 2026-12-09 | the eight CMS follow-up plugins, their pages and docs |
| `dist/auroradocs.full.min.js` | gzip | 187.2 KB | 191.3 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `dist/auroradocs.full.min.js` | gzip | 191.3 KB | 192.2 KB | 2026-12-09 | Checklist plugin and the full toolbar name list in the docs |
| `dist/auroradocs.full.min.js` | gzip | 192.2 KB | 194.2 KB | 2026-12-09 | the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards |
| `dist/auroradocs.full.min.js` | gzip | 194.2 KB | 195.5 KB | 2026-12-10 | The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list. |
| `dist/auroradocs.full.min.js` | gzip | 195.5 KB | 197.6 KB | 2026-12-10 | the publish queue host loop and clock checks |
| `dist/auroradocs.full.min.js` | gzip | 197.6 KB | 221 KB | 2026-12-12 | twelve new authoring plugins and the shared plugin styles |
| `dist/auroradocs.full.min.js` | gzip | 221 KB | 224 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `dist/auroradocs.full.min.js` | gzip | 224 KB | 225 KB | 2026-12-13 | the lorem ipsum plugin adds its source, icon and page to the full bundle and the pack |
| `dist/auroradocs.full.min.js` | gzip | 225 KB | 230.8 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.full.min.js` | gzip | 229.3 KB | 230 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `dist/auroradocs.full.min.js` | gzip | 230 KB | 230.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | gzip | 230.1 KB | 230.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | gzip | 230.2 KB | 230.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | gzip | 230.8 KB | 230.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | gzip | 230.9 KB | 231 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | gzip | 231 KB | 232.1 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.full.min.js` | gzip | 232.1 KB | 233.3 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.full.min.js` | gzip | 233.3 KB | 235.3 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.full.min.js` | gzip | 235.3 KB | 236.4 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.full.min.js` | gzip | 236.4 KB | 238.6 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.full.min.js` | gzip | 238.6 KB | 239.2 KB | 2026-12-16 | toast lifecycle review and sibling toast shortcut: detached containers, earlier root cleanup, reused callbacks and one ownership list |
| `dist/auroradocs.full.min.js` | gzip | 239.2 KB | 248.4 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.full.min.js` | gzip | 248.4 KB | 249.5 KB | 2026-12-18 | gallery retry, stale index hints and plugin dialog coverage |
| `dist/auroradocs.full.min.js` | gzip | 249.5 KB | 251.8 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.full.min.js` | gzip | 251.8 KB | 252.6 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.full.min.js` | gzip | 252.6 KB | 257.4 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.full.min.js` | gzip | 257.4 KB | 260.1 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.full.min.js` | gzip | 260.1 KB | 265.6 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.full.min.js` | gzip | 265.6 KB | 267.5 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.full.min.js` | gzip | 267.5 KB | 271.8 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.full.min.js` | gzip | 271.8 KB | 272.4 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.full.min.js` | gzip | 272.4 KB | 282.5 KB | 2026-12-21 | the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) and their docs |
| `dist/auroradocs.full.min.js` | gzip | 282.5 KB | 290.3 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.full.min.js` | gzip | 290.3 KB | 305 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `dist/auroradocs.full.min.js` | gzip | 305 KB | 309.8 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `dist/auroradocs.full.min.js` | gzip | 309.8 KB | 312.1 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.full.min.js` | gzip | 312.1 KB | 313.5 KB | 2026-12-24 | follow-up plugin logic, icons, shared text reader and icon mirroring |
| `dist/auroradocs.full.min.js` | gzip | 313.5 KB | 314.3 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.full.min.js` | gzip | 314.3 KB | 316.2 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.full.min.js` | gzip | 316.2 KB | 318.8 KB | 2026-12-25 | section numbering, citation styles, TOC page numbers, shared helpers and the forms builder chunk |
| `dist/auroradocs.full.min.js` | gzip | 318.8 KB | 320.2 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.full.min.js` | gzip | 319.4 KB | 321.3 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.full.min.js` | gzip | 321.3 KB | 349.4 KB | 2026-12-26 | core and plugin feature additions across the editor |
| `dist/auroradocs.full.min.js` | gzip | 349.4 KB | 356.5 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.full.min.js` | brotli | 102 KB | 103 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.min.js` | brotli | 103 KB | 103.3 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.full.min.js` | brotli | 103.3 KB | 106.4 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.min.js` | brotli | 106.4 KB | 106.5 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | brotli | 106.5 KB | 106.8 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | brotli | 106.8 KB | 108.4 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.min.js` | brotli | 101.1 KB | 102.1 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.min.js` | brotli | 102.1 KB | 102.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.full.min.js` | brotli | 102.7 KB | 103 KB | 2026-12-04 | the absolute email fallback addresses |
| `dist/auroradocs.full.min.js` | brotli | 103 KB | 103.4 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.full.min.js` | brotli | 103.4 KB | 103.7 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.full.min.js` | brotli | 103.7 KB | 105 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.full.min.js` | brotli | 105 KB | 106.6 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.full.min.js` | brotli | 106.6 KB | 108.5 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.full.min.js` | brotli | 108.5 KB | 115 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.full.min.js` | brotli | 115 KB | 122.3 KB | 2026-12-05 | the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch |
| `dist/auroradocs.full.min.js` | brotli | 120.8 KB | 125.1 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.full.min.js` | brotli | 125.1 KB | 126.4 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.full.min.js` | brotli | 126.4 KB | 127.4 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.full.min.js` | brotli | 127.4 KB | 128.3 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.full.min.js` | brotli | 128.3 KB | 129.3 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.full.min.js` | brotli | 129.3 KB | 130.4 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.full.min.js` | brotli | 130.4 KB | 131.9 KB | 2026-12-08 | the full bundle now ships the email export and four newsletter layouts |
| `dist/auroradocs.full.min.js` | brotli | 131.9 KB | 134.7 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `dist/auroradocs.full.min.js` | brotli | 134.7 KB | 135.9 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `dist/auroradocs.full.min.js` | brotli | 135.9 KB | 137.1 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `dist/auroradocs.full.min.js` | brotli | 136.1 KB | 137.2 KB | 2026-12-08 | the template picker's per-language bodies and exported lang attribute |
| `dist/auroradocs.full.min.js` | brotli | 137.2 KB | 137.5 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.min.js` | brotli | 137.5 KB | 138 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.min.js` | brotli | 138 KB | 142.5 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `dist/auroradocs.full.min.js` | brotli | 142.5 KB | 151.5 KB | 2026-12-09 | the eight CMS follow-up plugins, their pages and docs |
| `dist/auroradocs.full.min.js` | brotli | 151.5 KB | 154.4 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `dist/auroradocs.full.min.js` | brotli | 154.4 KB | 155 KB | 2026-12-09 | Checklist plugin and the full toolbar name list in the docs |
| `dist/auroradocs.full.min.js` | brotli | 155 KB | 156.5 KB | 2026-12-09 | the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards |
| `dist/auroradocs.full.min.js` | brotli | 156.5 KB | 157 KB | 2026-12-10 | The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list. |
| `dist/auroradocs.full.min.js` | brotli | 157 KB | 159.4 KB | 2026-12-10 | the publish queue host loop and clock checks |
| `dist/auroradocs.full.min.js` | brotli | 159.4 KB | 177 KB | 2026-12-12 | twelve new authoring plugins and the shared plugin styles |
| `dist/auroradocs.full.min.js` | brotli | 177 KB | 180 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `dist/auroradocs.full.min.js` | brotli | 180 KB | 185.3 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.full.min.js` | brotli | 183.9 KB | 184.5 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `dist/auroradocs.full.min.js` | brotli | 184.5 KB | 184.6 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | brotli | 184.6 KB | 185.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | brotli | 185.2 KB | 186.2 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.full.min.js` | brotli | 186.2 KB | 187.6 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.full.min.js` | brotli | 187.6 KB | 188.7 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.full.min.js` | brotli | 188.7 KB | 189.8 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.full.min.js` | brotli | 189.8 KB | 191.4 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.full.min.js` | brotli | 191.4 KB | 191.8 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `dist/auroradocs.full.min.js` | brotli | 191.8 KB | 198.2 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.full.min.js` | brotli | 198.2 KB | 199.5 KB | 2026-12-18 | gallery retry, stale index hints and plugin dialog coverage |
| `dist/auroradocs.full.min.js` | brotli | 199.5 KB | 200.9 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.full.min.js` | brotli | 200.9 KB | 201.6 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.full.min.js` | brotli | 201.6 KB | 205.5 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.full.min.js` | brotli | 205.5 KB | 207.1 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.full.min.js` | brotli | 207.1 KB | 211.5 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.full.min.js` | brotli | 211.5 KB | 213.2 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.full.min.js` | brotli | 213.2 KB | 216.7 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.full.min.js` | brotli | 216.7 KB | 216.9 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.full.min.js` | brotli | 216.9 KB | 224.9 KB | 2026-12-21 | the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) and their docs |
| `dist/auroradocs.full.min.js` | brotli | 224.9 KB | 231 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.full.min.js` | brotli | 231 KB | 242 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `dist/auroradocs.full.min.js` | brotli | 242 KB | 242.8 KB | 2026-12-23 | the citations bulk row wrap fix adds a few bytes to the full minified bundle |
| `dist/auroradocs.full.min.js` | brotli | 242.8 KB | 245.8 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `dist/auroradocs.full.min.js` | brotli | 245.8 KB | 247.6 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.full.min.js` | brotli | 247.6 KB | 248.9 KB | 2026-12-24 | follow-up plugin logic, icons, shared text reader and icon mirroring |
| `dist/auroradocs.full.min.js` | brotli | 248.9 KB | 249.5 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.full.min.js` | brotli | 249.5 KB | 251.2 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.full.min.js` | brotli | 251.2 KB | 253 KB | 2026-12-25 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.min.js` | brotli | 253 KB | 254.2 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.full.min.js` | brotli | 254.2 KB | 255.2 KB | 2026-12-26 | collaboration snapshot and header refactor |
| `dist/auroradocs.full.min.js` | brotli | 255.2 KB | 276.5 KB | 2026-12-26 | core and plugin feature additions across the editor |
| `dist/auroradocs.full.min.js` | brotli | 276.5 KB | 281.6 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.min.css` | gzip | 12 KB | 12.5 KB | 2026-12-01 | host-isolation layer for CMS embedding, including image resize chrome |
| `dist/auroradocs.min.css` | gzip | 12.5 KB | 13.2 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.css` | gzip | 13.2 KB | 14.1 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.min.css` | gzip | 14.1 KB | 15.1 KB | 2026-12-05 | the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch |
| `dist/auroradocs.min.css` | gzip | 14.2 KB | 15.2 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.min.css` | gzip | 15.2 KB | 16.4 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.min.css` | gzip | 16.4 KB | 17.4 KB | 2026-12-09 | CMS dialog review: phone-width field layout, picker and compare styles, and the workflow panel in read-only |
| `dist/auroradocs.min.css` | gzip | 17.4 KB | 17.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | gzip | 17.5 KB | 17.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | gzip | 17.8 KB | 18 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | gzip | 18 KB | 19 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.min.css` | gzip | 19 KB | 19.2 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes and editor error defaults |
| `dist/auroradocs.min.css` | gzip | 19.2 KB | 19.6 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.min.css` | gzip | 19.6 KB | 19.9 KB | 2026-12-19 | the emoji picker uses the popover item styling |
| `dist/auroradocs.min.css` | gzip | 19.9 KB | 20 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.min.css` | gzip | 20 KB | 21 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.min.css` | gzip | 21 KB | 21.25 KB | 2026-12-27 | Small plugin CSS additions for custom templates, steps and gallery edits. |
| `dist/auroradocs.min.css` | gzip | 21.25 KB | 21.8 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.min.css` | brotli | 10.5 KB | 11 KB | 2026-12-01 | host-isolation layer for CMS embedding, including image resize chrome |
| `dist/auroradocs.min.css` | brotli | 11 KB | 11.7 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.css` | brotli | 11.4 KB | 12.4 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.min.css` | brotli | 12.4 KB | 13.3 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.min.css` | brotli | 13.3 KB | 14.2 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.min.css` | brotli | 14.2 KB | 15.2 KB | 2026-12-09 | CMS dialog review: phone-width field layout, picker and compare styles, and the workflow panel in read-only |
| `dist/auroradocs.min.css` | brotli | 15.2 KB | 15.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | brotli | 15.3 KB | 15.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | brotli | 15.4 KB | 15.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.min.css` | brotli | 15.5 KB | 16.5 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.min.css` | brotli | 16.5 KB | 16.8 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.min.css` | brotli | 16.8 KB | 17.8 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.min.css` | brotli | 17.8 KB | 18.9 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.js` | gzip | 86 KB | 88 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.js` | gzip | 88 KB | 89 KB | 2026-12-02 | form controls in the editor container survive button-mode init |
| `dist/auroradocs.js` | gzip | 89 KB | 92 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.js` | gzip | 92 KB | 93 KB | 2026-12-02 | form textareas beside the editor seed and sync the document |
| `dist/auroradocs.js` | gzip | 93 KB | 93.6 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.js` | gzip | 93.6 KB | 98.4 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.js` | gzip | 98.4 KB | 99 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.js` | gzip | 99 KB | 109 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.js` | gzip | 109 KB | 109.3 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.js` | gzip | 109.3 KB | 110.4 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.js` | gzip | 110.4 KB | 112.7 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.js` | gzip | 112.2 KB | 113.1 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.js` | gzip | 113.1 KB | 113.9 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.js` | gzip | 113.9 KB | 115 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.js` | gzip | 115 KB | 117.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.js` | gzip | 117.7 KB | 118.6 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.js` | gzip | 118.6 KB | 119.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.js` | gzip | 119.2 KB | 119.7 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.js` | gzip | 119.7 KB | 119.9 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.js` | gzip | 119.9 KB | 120.7 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.js` | gzip | 120.7 KB | 121.4 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.js` | gzip | 121.4 KB | 124.4 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.js` | gzip | 124.4 KB | 127.6 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.js` | gzip | 127.6 KB | 131.1 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.js` | gzip | 131.1 KB | 134.4 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.js` | gzip | 134.4 KB | 138.9 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.js` | gzip | 138.9 KB | 140.2 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.js` | gzip | 140.2 KB | 142.8 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.js` | gzip | 142.8 KB | 146.4 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.js` | gzip | 146.4 KB | 147.5 KB | 2026-12-06 | the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes |
| `dist/auroradocs.js` | gzip | 147.5 KB | 148.6 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.js` | gzip | 148.6 KB | 151 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.js` | gzip | 151 KB | 151.6 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `dist/auroradocs.js` | gzip | 151.6 KB | 152 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 152 KB | 153.3 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.js` | gzip | 153.3 KB | 155.5 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.js` | gzip | 155.5 KB | 155.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 155.7 KB | 155.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 155.9 KB | 157.4 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.js` | gzip | 157.4 KB | 157.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 157.7 KB | 157.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 157.9 KB | 158.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 158.1 KB | 158.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 158.2 KB | 158.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | gzip | 158.3 KB | 159.7 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.js` | gzip | 159.7 KB | 161.3 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.js` | gzip | 161.3 KB | 162.6 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.js` | gzip | 162.6 KB | 166 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.js` | gzip | 166 KB | 168.5 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.js` | gzip | 168.5 KB | 171.7 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.js` | gzip | 171.7 KB | 172.7 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.js` | gzip | 172.7 KB | 173.2 KB | 2026-12-16 | toast lifecycle review and sibling config helpers: earlier root cleanup, detached containers, reused callbacks and plain toast defaults |
| `dist/auroradocs.js` | gzip | 173.2 KB | 177.4 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.js` | gzip | 177.4 KB | 179.6 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.js` | gzip | 179.6 KB | 185 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.js` | gzip | 185 KB | 186.4 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.js` | gzip | 186.4 KB | 191.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.js` | gzip | 191.1 KB | 191.9 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.js` | gzip | 191.9 KB | 192.5 KB | 2026-12-21 | the shared dialog helpers and simpler plugin code for the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) |
| `dist/auroradocs.js` | gzip | 192.5 KB | 193.6 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.js` | gzip | 193.6 KB | 194.3 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.js` | gzip | 194.3 KB | 195.4 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.js` | gzip | 195.4 KB | 196.4 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.js` | gzip | 196.4 KB | 197 KB | 2026-12-25 | the shared chunk loader timeout in the core |
| `dist/auroradocs.js` | gzip | 197 KB | 198 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.js` | gzip | 198 KB | 206.1 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.js` | gzip | 206.1 KB | 208.3 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.js` | brotli | 71 KB | 73 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.js` | brotli | 73 KB | 76 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.js` | brotli | 76 KB | 77 KB | 2026-12-02 | form textareas beside the editor seed and sync the document |
| `dist/auroradocs.js` | brotli | 77 KB | 77.3 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.js` | brotli | 77.3 KB | 81.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.js` | brotli | 81.1 KB | 89.3 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.js` | brotli | 89.3 KB | 89.6 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.js` | brotli | 89.6 KB | 90.6 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.js` | brotli | 90.6 KB | 92.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.js` | brotli | 91.9 KB | 92.9 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.js` | brotli | 92.9 KB | 93.3 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.js` | brotli | 93.3 KB | 94.3 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.js` | brotli | 94.3 KB | 96.1 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.js` | brotli | 96.1 KB | 96.8 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.js` | brotli | 96.8 KB | 97.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.js` | brotli | 97.2 KB | 97.7 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.js` | brotli | 97.7 KB | 97.9 KB | 2026-12-04 | the documented markup command lists |
| `dist/auroradocs.js` | brotli | 97.9 KB | 98.4 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.js` | brotli | 98.4 KB | 98.9 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.js` | brotli | 98.9 KB | 101.2 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.js` | brotli | 101.2 KB | 103.9 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.js` | brotli | 103.9 KB | 106.8 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.js` | brotli | 106.8 KB | 109.5 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.js` | brotli | 109.1 KB | 112.9 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.js` | brotli | 112.9 KB | 115.8 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.js` | brotli | 115.8 KB | 118.5 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.js` | brotli | 118.5 KB | 119.5 KB | 2026-12-06 | the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes |
| `dist/auroradocs.js` | brotli | 119.5 KB | 121 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.js` | brotli | 121 KB | 122.2 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.js` | brotli | 122.2 KB | 122.7 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 122.7 KB | 123.9 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.js` | brotli | 123.9 KB | 125 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.js` | brotli | 125 KB | 125.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 125.5 KB | 125.6 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 125.6 KB | 126.8 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.js` | brotli | 126.8 KB | 127 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 127 KB | 127.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 127.2 KB | 127.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 127.4 KB | 127.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.js` | brotli | 127.5 KB | 128.9 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.js` | brotli | 128.9 KB | 130.1 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.js` | brotli | 130.1 KB | 131.6 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.js` | brotli | 131.6 KB | 133.6 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.js` | brotli | 133.6 KB | 135.5 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.js` | brotli | 135.5 KB | 138 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.js` | brotli | 138 KB | 138.7 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.js` | brotli | 138.7 KB | 139.2 KB | 2026-12-16 | toast lifecycle review and sibling default manager: earlier root cleanup, detached containers, reused callbacks and plain toast config |
| `dist/auroradocs.js` | brotli | 139.2 KB | 143.7 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.js` | brotli | 143.7 KB | 145.5 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.js` | brotli | 145.5 KB | 149.9 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.js` | brotli | 149.9 KB | 151.2 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.js` | brotli | 151.2 KB | 155.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.js` | brotli | 155.1 KB | 155.6 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.js` | brotli | 155.6 KB | 156.3 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.js` | brotli | 156.3 KB | 156.9 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.js` | brotli | 156.9 KB | 157.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.js` | brotli | 157.5 KB | 158.2 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.js` | brotli | 158.2 KB | 159.1 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.js` | brotli | 159.1 KB | 159.5 KB | 2026-12-25 | shared triggerQuery helper in the core and its API row |
| `dist/auroradocs.js` | brotli | 159.5 KB | 166.6 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.js` | brotli | 166.6 KB | 168.3 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.esm.js` | gzip | 86 KB | 88.5 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.esm.js` | gzip | 88.5 KB | 92 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.esm.js` | gzip | 92 KB | 93 KB | 2026-12-02 | the textarea mount and wrapped data field |
| `dist/auroradocs.esm.js` | gzip | 93 KB | 93.7 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.esm.js` | gzip | 93.7 KB | 98.5 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.esm.js` | gzip | 98.5 KB | 99.6 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.esm.js` | gzip | 99.6 KB | 109 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.esm.js` | gzip | 109 KB | 109.3 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.esm.js` | gzip | 109.3 KB | 110.4 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.esm.js` | gzip | 110.4 KB | 112.7 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.esm.js` | gzip | 112.2 KB | 113.1 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.esm.js` | gzip | 113.1 KB | 113.9 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.esm.js` | gzip | 113.9 KB | 115 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.esm.js` | gzip | 115 KB | 117.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.esm.js` | gzip | 117.7 KB | 118.6 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.esm.js` | gzip | 118.6 KB | 119.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.esm.js` | gzip | 119.2 KB | 119.7 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.esm.js` | gzip | 119.7 KB | 120 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.esm.js` | gzip | 120 KB | 120.7 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.esm.js` | gzip | 120.7 KB | 121.4 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.esm.js` | gzip | 121.4 KB | 124.4 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.esm.js` | gzip | 124.4 KB | 127.6 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.esm.js` | gzip | 127.6 KB | 131.1 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.esm.js` | gzip | 131.1 KB | 134.4 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.esm.js` | gzip | 134.4 KB | 138.9 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.esm.js` | gzip | 138.9 KB | 140.2 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.esm.js` | gzip | 140.2 KB | 142.8 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.esm.js` | gzip | 142.8 KB | 146.4 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.esm.js` | gzip | 146.4 KB | 147.5 KB | 2026-12-06 | the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes |
| `dist/auroradocs.esm.js` | gzip | 147.5 KB | 148.6 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.esm.js` | gzip | 148.6 KB | 151 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.esm.js` | gzip | 151 KB | 151.6 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `dist/auroradocs.esm.js` | gzip | 151.6 KB | 152 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 152 KB | 153.3 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.esm.js` | gzip | 153.3 KB | 155.5 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.esm.js` | gzip | 155.5 KB | 155.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 155.7 KB | 155.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 155.9 KB | 157.4 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.esm.js` | gzip | 157.4 KB | 157.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 157.7 KB | 157.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 157.9 KB | 158.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 158.1 KB | 158.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 158.2 KB | 158.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | gzip | 158.3 KB | 159.7 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.esm.js` | gzip | 159.7 KB | 161.3 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.esm.js` | gzip | 161.3 KB | 162.6 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.esm.js` | gzip | 162.6 KB | 165.9 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.esm.js` | gzip | 165.9 KB | 168.4 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.esm.js` | gzip | 168.4 KB | 171.7 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.esm.js` | gzip | 171.7 KB | 172.7 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.esm.js` | gzip | 172.7 KB | 173.2 KB | 2026-12-16 | toast lifecycle review and sibling config helpers: earlier root cleanup, detached containers, reused callbacks and plain toast defaults |
| `dist/auroradocs.esm.js` | gzip | 173.2 KB | 177.4 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.esm.js` | gzip | 177.4 KB | 179.6 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.esm.js` | gzip | 179.6 KB | 185 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.esm.js` | gzip | 185 KB | 186.4 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.esm.js` | gzip | 186.4 KB | 191.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.esm.js` | gzip | 191.1 KB | 191.9 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.esm.js` | gzip | 191.9 KB | 192.5 KB | 2026-12-21 | the shared dialog helpers and simpler plugin code for the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) |
| `dist/auroradocs.esm.js` | gzip | 192.5 KB | 193.6 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.esm.js` | gzip | 193.6 KB | 194.3 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.esm.js` | gzip | 194.3 KB | 195.3 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.esm.js` | gzip | 195.3 KB | 196.4 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.esm.js` | gzip | 196.4 KB | 197 KB | 2026-12-25 | the shared chunk loader timeout in the core |
| `dist/auroradocs.esm.js` | gzip | 197 KB | 198 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.esm.js` | gzip | 198 KB | 206.1 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.esm.js` | gzip | 206.1 KB | 208.3 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.esm.js` | brotli | 71 KB | 73 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.esm.js` | brotli | 73 KB | 76 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.esm.js` | brotli | 76 KB | 77 KB | 2026-12-02 | form textareas beside the editor seed and sync the document |
| `dist/auroradocs.esm.js` | brotli | 77 KB | 77.3 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.esm.js` | brotli | 77.3 KB | 81.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.esm.js` | brotli | 81.1 KB | 89.4 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.esm.js` | brotli | 89.4 KB | 90.6 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.esm.js` | brotli | 90.6 KB | 92.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.esm.js` | brotli | 91.9 KB | 92.8 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.esm.js` | brotli | 92.8 KB | 93.3 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.esm.js` | brotli | 93.3 KB | 94.3 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.esm.js` | brotli | 94.3 KB | 96.2 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.esm.js` | brotli | 96.2 KB | 96.8 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.esm.js` | brotli | 96.8 KB | 97.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.esm.js` | brotli | 97.2 KB | 97.7 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.esm.js` | brotli | 97.7 KB | 97.9 KB | 2026-12-04 | the documented markup command lists |
| `dist/auroradocs.esm.js` | brotli | 97.9 KB | 98.4 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.esm.js` | brotli | 98.4 KB | 98.9 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.esm.js` | brotli | 98.9 KB | 101.2 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.esm.js` | brotli | 101.2 KB | 103.9 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.esm.js` | brotli | 103.9 KB | 106.7 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.esm.js` | brotli | 106.7 KB | 109.4 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.esm.js` | brotli | 109.1 KB | 112.8 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.esm.js` | brotli | 112.8 KB | 113.8 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.esm.js` | brotli | 113.8 KB | 115.8 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.esm.js` | brotli | 115.8 KB | 118.6 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.esm.js` | brotli | 118.6 KB | 119.7 KB | 2026-12-06 | the prefetch gate waits for the first interaction and the size tooling grows |
| `dist/auroradocs.esm.js` | brotli | 119.7 KB | 120.9 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.esm.js` | brotli | 120.9 KB | 122.1 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.esm.js` | brotli | 122.1 KB | 122.7 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 122.7 KB | 124 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.esm.js` | brotli | 124 KB | 125 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.esm.js` | brotli | 125 KB | 125.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 125.5 KB | 125.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 125.7 KB | 126.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 126.7 KB | 126.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 126.8 KB | 127.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 127.1 KB | 127.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 127.2 KB | 127.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 127.4 KB | 127.5 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 127.5 KB | 128.9 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.esm.js` | brotli | 128.9 KB | 130.1 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.esm.js` | brotli | 130.1 KB | 131.6 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.esm.js` | brotli | 131.6 KB | 133.6 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.esm.js` | brotli | 133.6 KB | 135.5 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.esm.js` | brotli | 135.5 KB | 138 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.esm.js` | brotli | 138 KB | 138.7 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.esm.js` | brotli | 138.7 KB | 139.2 KB | 2026-12-16 | toast lifecycle review and sibling config helpers: earlier root cleanup, detached containers, reused callbacks and plain toast defaults |
| `dist/auroradocs.esm.js` | brotli | 139.2 KB | 143.7 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.esm.js` | brotli | 143.7 KB | 145.6 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.esm.js` | brotli | 145.6 KB | 149.8 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.esm.js` | brotli | 149.8 KB | 151.2 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.esm.js` | brotli | 151.2 KB | 155.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.esm.js` | brotli | 155.1 KB | 155.6 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.esm.js` | brotli | 155.6 KB | 156.5 KB | 2026-12-21 | the shared dialog helpers and simpler plugin code for the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) |
| `dist/auroradocs.esm.js` | brotli | 156.5 KB | 156.8 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.esm.js` | brotli | 156.8 KB | 157.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.esm.js` | brotli | 157.5 KB | 158.3 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.esm.js` | brotli | 158.3 KB | 158.6 KB | 2026-12-25 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.esm.js` | brotli | 158.6 KB | 159.7 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.esm.js` | brotli | 158.9 KB | 159.5 KB | 2026-12-25 | the shared chunk loader timeout in the core |
| `dist/auroradocs.esm.js` | brotli | 159.5 KB | 166.5 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.esm.js` | brotli | 166.5 KB | 168.3 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.lite.js` | gzip | 79 KB | 80 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.js` | gzip | 80 KB | 81 KB | 2026-12-01 | paragraph-safe figure wrapping in the image dialog |
| `dist/auroradocs.lite.js` | gzip | 81 KB | 84 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.js` | gzip | 84 KB | 85 KB | 2026-12-02 | the textarea mount and wrapped data field |
| `dist/auroradocs.lite.js` | gzip | 85 KB | 86 KB | 2026-12-02 | declarative toolbar order and groups |
| `dist/auroradocs.lite.js` | gzip | 86 KB | 90.7 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.js` | gzip | 90.7 KB | 91.7 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.lite.js` | gzip | 91.7 KB | 101.3 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.js` | gzip | 101.3 KB | 102.3 KB | 2026-12-03 | AuroraDocs.create() warns when its selector matches more than one element |
| `dist/auroradocs.lite.js` | gzip | 102.3 KB | 104.9 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.js` | gzip | 104.4 KB | 105.4 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.js` | gzip | 105.4 KB | 106.1 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.lite.js` | gzip | 106.1 KB | 107.2 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.lite.js` | gzip | 107.2 KB | 109.9 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.lite.js` | gzip | 109.9 KB | 110.9 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.lite.js` | gzip | 110.9 KB | 111.4 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.lite.js` | gzip | 111.4 KB | 112 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.lite.js` | gzip | 112 KB | 112.2 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.lite.js` | gzip | 112.2 KB | 113 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.lite.js` | gzip | 113 KB | 113.6 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.lite.js` | gzip | 113.6 KB | 116.6 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.lite.js` | gzip | 116.6 KB | 119.8 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.lite.js` | gzip | 119.8 KB | 123.3 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.lite.js` | gzip | 123.3 KB | 126.7 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.lite.js` | gzip | 126.7 KB | 131.2 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.lite.js` | gzip | 131.2 KB | 132.4 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.lite.js` | gzip | 132.4 KB | 135 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.lite.js` | gzip | 135 KB | 138.5 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.lite.js` | gzip | 138.5 KB | 139.6 KB | 2026-12-06 | the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes |
| `dist/auroradocs.lite.js` | gzip | 139.6 KB | 140.8 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.lite.js` | gzip | 140.8 KB | 143.2 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.lite.js` | gzip | 143.2 KB | 143.8 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `dist/auroradocs.lite.js` | gzip | 143.8 KB | 144.1 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 144.1 KB | 145.4 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.lite.js` | gzip | 145.4 KB | 146 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.lite.js` | gzip | 146 KB | 147.5 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.lite.js` | gzip | 147.5 KB | 147.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 147.8 KB | 148 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 148 KB | 149.5 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.lite.js` | gzip | 149.5 KB | 149.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 149.9 KB | 150 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 150 KB | 150.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 150.3 KB | 150.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | gzip | 150.4 KB | 151.9 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.lite.js` | gzip | 151.9 KB | 153.4 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.lite.js` | gzip | 153.4 KB | 154.7 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.lite.js` | gzip | 154.7 KB | 155.6 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.lite.js` | gzip | 155.6 KB | 158.1 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.lite.js` | gzip | 158.1 KB | 160.6 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.lite.js` | gzip | 160.6 KB | 163.8 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.lite.js` | gzip | 163.8 KB | 164.8 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.lite.js` | gzip | 164.8 KB | 165.4 KB | 2026-12-16 | toast lifecycle review and sibling config helpers: earlier root cleanup, detached containers, reused callbacks and plain toast defaults |
| `dist/auroradocs.lite.js` | gzip | 165.4 KB | 169.6 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.lite.js` | gzip | 169.6 KB | 171.8 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.lite.js` | gzip | 171.8 KB | 177.2 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.lite.js` | gzip | 177.2 KB | 178.6 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.lite.js` | gzip | 178.6 KB | 183.3 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.lite.js` | gzip | 183.3 KB | 184.1 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.lite.js` | gzip | 184.1 KB | 184.9 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.lite.js` | gzip | 184.9 KB | 185.7 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.lite.js` | gzip | 185.7 KB | 186.4 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.lite.js` | gzip | 186.4 KB | 187.5 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.lite.js` | gzip | 187.5 KB | 188.5 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.lite.js` | gzip | 188.5 KB | 189 KB | 2026-12-25 | the shared chunk loader timeout in the core |
| `dist/auroradocs.lite.js` | gzip | 189 KB | 190.1 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.lite.js` | gzip | 190.1 KB | 197.2 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.lite.js` | gzip | 197.2 KB | 199.3 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.lite.js` | brotli | 66 KB | 66.5 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.js` | brotli | 66.5 KB | 67 KB | 2026-12-02 | form controls in the editor container survive button-mode init |
| `dist/auroradocs.lite.js` | brotli | 67 KB | 70 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.js` | brotli | 70 KB | 71 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `dist/auroradocs.lite.js` | brotli | 71 KB | 74.8 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.js` | brotli | 74.8 KB | 83.1 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.js` | brotli | 83.1 KB | 83.4 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.js` | brotli | 83.4 KB | 84.4 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.lite.js` | brotli | 84.4 KB | 86.3 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.js` | brotli | 85.7 KB | 86.6 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.js` | brotli | 86.6 KB | 87.1 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.lite.js` | brotli | 87.1 KB | 88.1 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.lite.js` | brotli | 88.1 KB | 89.9 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.lite.js` | brotli | 89.9 KB | 90.6 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.lite.js` | brotli | 90.6 KB | 91 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.lite.js` | brotli | 91 KB | 91.4 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.lite.js` | brotli | 91.4 KB | 91.6 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.lite.js` | brotli | 91.6 KB | 92.2 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.lite.js` | brotli | 92.2 KB | 92.7 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.lite.js` | brotli | 92.7 KB | 95 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.lite.js` | brotli | 95 KB | 97.7 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.lite.js` | brotli | 97.7 KB | 100.4 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.lite.js` | brotli | 100.4 KB | 103.2 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.lite.js` | brotli | 102.9 KB | 106.6 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.lite.js` | brotli | 106.6 KB | 109.5 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.lite.js` | brotli | 109.5 KB | 112.3 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.lite.js` | brotli | 112.3 KB | 113.3 KB | 2026-12-06 | the prefetch gate waits for the first interaction and the size tooling grows |
| `dist/auroradocs.lite.js` | brotli | 113.3 KB | 114.7 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.lite.js` | brotli | 114.7 KB | 115.9 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.lite.js` | brotli | 115.9 KB | 116.4 KB | 2026-12-13 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 116.4 KB | 117.6 KB | 2026-12-13 | fullscreen writes its layout inline so a host !important rule cannot break it |
| `dist/auroradocs.lite.js` | brotli | 117.6 KB | 118 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `dist/auroradocs.lite.js` | brotli | 118 KB | 118.8 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `dist/auroradocs.lite.js` | brotli | 118.8 KB | 119.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 119.2 KB | 119.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 119.3 KB | 120.6 KB | 2026-12-14 | the toast notifications and their styles |
| `dist/auroradocs.lite.js` | brotli | 120.6 KB | 120.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 120.7 KB | 120.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 120.9 KB | 121 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 121 KB | 121.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 121.2 KB | 121.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 121.3 KB | 122.6 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.lite.js` | brotli | 122.6 KB | 123.9 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.lite.js` | brotli | 123.9 KB | 125.3 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.lite.js` | brotli | 125.3 KB | 127.4 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.lite.js` | brotli | 127.4 KB | 129.3 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.lite.js` | brotli | 129.3 KB | 131.8 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.lite.js` | brotli | 131.8 KB | 132.5 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.lite.js` | brotli | 132.5 KB | 133 KB | 2026-12-16 | toast lifecycle review and sibling default manager: earlier root cleanup, detached containers, reused callbacks and plain toast config |
| `dist/auroradocs.lite.js` | brotli | 133 KB | 137.6 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.lite.js` | brotli | 137.6 KB | 139.3 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.lite.js` | brotli | 139.3 KB | 143.7 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.lite.js` | brotli | 143.7 KB | 145 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.lite.js` | brotli | 145 KB | 148.9 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.lite.js` | brotli | 148.9 KB | 149.3 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.lite.js` | brotli | 149.3 KB | 150 KB | 2026-12-21 | the shared dialog helpers and simpler plugin code for the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) |
| `dist/auroradocs.lite.js` | brotli | 150 KB | 150.6 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.lite.js` | brotli | 150.6 KB | 151.2 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.lite.js` | brotli | 151.2 KB | 152.1 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.lite.js` | brotli | 152.1 KB | 152.4 KB | 2026-12-25 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.lite.js` | brotli | 152.4 KB | 153.5 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.lite.js` | brotli | 153.5 KB | 159.5 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `dist/auroradocs.lite.js` | brotli | 159.5 KB | 161.2 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.full.js` | gzip | 200 KB | 203 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.js` | gzip | 203 KB | 204 KB | 2026-12-02 | textarea targets are mounted beside the hidden form field |
| `dist/auroradocs.full.js` | gzip | 204 KB | 205 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `dist/auroradocs.full.js` | gzip | 205 KB | 205.2 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.full.js` | gzip | 205.2 KB | 210 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.js` | gzip | 210 KB | 211.3 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.full.js` | gzip | 211.3 KB | 212.3 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.full.js` | gzip | 212.3 KB | 214.6 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.js` | gzip | 214.1 KB | 215 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.js` | gzip | 215 KB | 215.7 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.full.js` | gzip | 215.7 KB | 216.9 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.full.js` | gzip | 216.9 KB | 219.6 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.full.js` | gzip | 219.6 KB | 220.5 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.full.js` | gzip | 220.5 KB | 221.1 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.full.js` | gzip | 221.1 KB | 221.6 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.full.js` | gzip | 221.6 KB | 221.9 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.full.js` | gzip | 221.9 KB | 222.6 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.full.js` | gzip | 222.6 KB | 223.3 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.full.js` | gzip | 223.3 KB | 226.8 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.full.js` | gzip | 226.8 KB | 230.5 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.full.js` | gzip | 230.5 KB | 234.4 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.full.js` | gzip | 234.4 KB | 246.9 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.full.js` | gzip | 246.9 KB | 257.9 KB | 2026-12-05 | the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch |
| `dist/auroradocs.full.js` | gzip | 257.9 KB | 266 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.full.js` | gzip | 266 KB | 267.2 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.full.js` | gzip | 267.2 KB | 269.8 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.full.js` | gzip | 269.8 KB | 273.4 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.full.js` | gzip | 273.4 KB | 274.5 KB | 2026-12-06 | the saved-link picker's grouping and announcement, the icon transport caps and the size-tooling notes |
| `dist/auroradocs.full.js` | gzip | 274.5 KB | 276.1 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `dist/auroradocs.full.js` | gzip | 276.1 KB | 278.5 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.full.js` | gzip | 278.5 KB | 281.1 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.full.js` | gzip | 281.1 KB | 284.4 KB | 2026-12-08 | the full bundle now ships the email export and four newsletter layouts |
| `dist/auroradocs.full.js` | gzip | 284.4 KB | 289.9 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `dist/auroradocs.full.js` | gzip | 289.9 KB | 293.1 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `dist/auroradocs.full.js` | gzip | 293.1 KB | 295.8 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `dist/auroradocs.full.js` | gzip | 294.8 KB | 296.4 KB | 2026-12-08 | the template picker's per-language index entries and German bodies |
| `dist/auroradocs.full.js` | gzip | 296.4 KB | 299.4 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.js` | gzip | 299.4 KB | 299.9 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.js` | gzip | 299.9 KB | 310.4 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `dist/auroradocs.full.js` | gzip | 310.4 KB | 327.6 KB | 2026-12-09 | the eight CMS follow-up plugins, their pages and docs |
| `dist/auroradocs.full.js` | gzip | 327.6 KB | 335.8 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `dist/auroradocs.full.js` | gzip | 335.8 KB | 337 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `dist/auroradocs.full.js` | gzip | 337 KB | 339 KB | 2026-12-09 | Checklist plugin and the full toolbar name list in the docs |
| `dist/auroradocs.full.js` | gzip | 339 KB | 342.3 KB | 2026-12-09 | the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards |
| `dist/auroradocs.full.js` | gzip | 342.3 KB | 342.5 KB | 2026-12-09 | the copy button moved to the due count line so the footer fits two buttons at phone width |
| `dist/auroradocs.full.js` | gzip | 342.5 KB | 342.9 KB | 2026-12-10 | the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body |
| `dist/auroradocs.full.js` | gzip | 342.9 KB | 344.2 KB | 2026-12-10 | The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list. |
| `dist/auroradocs.full.js` | gzip | 344.2 KB | 345.2 KB | 2026-12-10 | The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list. |
| `dist/auroradocs.full.js` | gzip | 345.2 KB | 348.8 KB | 2026-12-10 | the publish queue host loop and clock checks |
| `dist/auroradocs.full.js` | gzip | 348.8 KB | 349.2 KB | 2026-12-11 | the worker audit, host publish guard and checklist strike-through grew the full bundle |
| `dist/auroradocs.full.js` | gzip | 349.2 KB | 384 KB | 2026-12-12 | twelve new authoring plugins and the shared plugin styles |
| `dist/auroradocs.full.js` | gzip | 384 KB | 392.2 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `dist/auroradocs.full.js` | gzip | 392.2 KB | 393.7 KB | 2026-12-13 | the lorem ipsum plugin adds its source, icon and page to the full bundle and the pack |
| `dist/auroradocs.full.js` | gzip | 393.7 KB | 404.4 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.full.js` | gzip | 403.1 KB | 404.2 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `dist/auroradocs.full.js` | gzip | 404.2 KB | 404.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 404.8 KB | 405 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 405 KB | 406.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 406.4 KB | 406.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 406.8 KB | 407 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 407 KB | 407.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 407.2 KB | 407.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 407.3 KB | 407.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | gzip | 407.4 KB | 408.8 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.full.js` | gzip | 408.8 KB | 410.4 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.full.js` | gzip | 410.4 KB | 411.7 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `dist/auroradocs.full.js` | gzip | 411.7 KB | 412.6 KB | 2026-12-15 | Keep no-timeout toast cards out of the paused state. |
| `dist/auroradocs.full.js` | gzip | 412.6 KB | 415.1 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.full.js` | gzip | 415.1 KB | 417.6 KB | 2026-12-16 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.full.js` | gzip | 417.6 KB | 420.8 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.full.js` | gzip | 420.8 KB | 421.8 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.full.js` | gzip | 421.8 KB | 422.3 KB | 2026-12-16 | toast lifecycle review and sibling config helpers: earlier root cleanup, detached containers, reused callbacks and plain toast defaults |
| `dist/auroradocs.full.js` | gzip | 422.3 KB | 429.8 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.full.js` | gzip | 429.8 KB | 431.5 KB | 2026-12-18 | gallery retry, stale index hints and plugin dialog coverage |
| `dist/auroradocs.full.js` | gzip | 431.5 KB | 434.9 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.full.js` | gzip | 434.9 KB | 436.1 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.full.js` | gzip | 436.1 KB | 443.1 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.full.js` | gzip | 443.1 KB | 447.2 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.full.js` | gzip | 447.2 KB | 454.1 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.full.js` | gzip | 454.1 KB | 456.5 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.full.js` | gzip | 456.5 KB | 461.6 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.full.js` | gzip | 461.6 KB | 463.1 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.full.js` | gzip | 463.1 KB | 478.5 KB | 2026-12-21 | the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) and their docs |
| `dist/auroradocs.full.js` | gzip | 478.5 KB | 479.5 KB | 2026-12-21 | the shared dialog helpers and simpler plugin code for the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) |
| `dist/auroradocs.full.js` | gzip | 479.5 KB | 491.3 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.full.js` | gzip | 491.3 KB | 491.5 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.full.js` | gzip | 491.5 KB | 516 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `dist/auroradocs.full.js` | gzip | 516 KB | 523.4 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `dist/auroradocs.full.js` | gzip | 523.4 KB | 527.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.full.js` | gzip | 527.5 KB | 530.5 KB | 2026-12-24 | follow-up plugin logic, icons, shared text reader and icon mirroring |
| `dist/auroradocs.full.js` | gzip | 530.5 KB | 531.4 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `dist/auroradocs.full.js` | gzip | 531.4 KB | 534.5 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.full.js` | gzip | 534.5 KB | 540 KB | 2026-12-25 | section numbering, citation styles, TOC page numbers, shared helpers and the forms builder chunk |
| `dist/auroradocs.full.js` | gzip | 540 KB | 542.6 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.full.js` | gzip | 542.6 KB | 544.6 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.full.js` | gzip | 544.6 KB | 587.6 KB | 2026-12-26 | core and plugin feature additions across the editor |
| `dist/auroradocs.full.js` | gzip | 587.6 KB | 600.6 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `dist/auroradocs.full.js` | brotli | 158 KB | 159 KB | 2026-12-02 | form controls in the editor container survive button-mode init |
| `dist/auroradocs.full.js` | brotli | 159 KB | 161 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.js` | brotli | 161 KB | 162 KB | 2026-12-02 | textarea targets are mounted beside the hidden form field |
| `dist/auroradocs.full.js` | brotli | 162 KB | 163 KB | 2026-12-02 | declarative toolbar order and groups |
| `dist/auroradocs.full.js` | brotli | 163 KB | 166.7 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.js` | brotli | 166.7 KB | 166.8 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.full.js` | brotli | 166.8 KB | 167.2 KB | 2026-12-03 | the collaboration chips pick a readable text colour from the host's peer colour |
| `dist/auroradocs.full.js` | brotli | 167.2 KB | 167.8 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.js` | brotli | 167.8 KB | 169 KB | 2026-12-03 | AuroraDocs.create() initialises every element its target names |
| `dist/auroradocs.full.js` | brotli | 169 KB | 170.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.js` | brotli | 170 KB | 170.9 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.js` | brotli | 170.9 KB | 171.3 KB | 2026-12-04 | createAll(), the first-match warning, id-less draft keys and the size tables' move to their own page |
| `dist/auroradocs.full.js` | brotli | 171.3 KB | 172.4 KB | 2026-12-04 | ready() and the single-pass created list |
| `dist/auroradocs.full.js` | brotli | 172.4 KB | 174.2 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `dist/auroradocs.full.js` | brotli | 174.2 KB | 174.8 KB | 2026-12-04 | the ribbon and grouped-menu profile rules |
| `dist/auroradocs.full.js` | brotli | 174.8 KB | 175.2 KB | 2026-12-04 | the email embed fallback links |
| `dist/auroradocs.full.js` | brotli | 175.2 KB | 175.6 KB | 2026-12-04 | the plain profile command opt-in |
| `dist/auroradocs.full.js` | brotli | 175.6 KB | 175.9 KB | 2026-12-04 | the editor-free markup serialiser |
| `dist/auroradocs.full.js` | brotli | 175.9 KB | 176.4 KB | 2026-12-04 | the markup switch guard |
| `dist/auroradocs.full.js` | brotli | 176.4 KB | 176.9 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `dist/auroradocs.full.js` | brotli | 176.9 KB | 179.6 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `dist/auroradocs.full.js` | brotli | 179.6 KB | 182.5 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `dist/auroradocs.full.js` | brotli | 182.5 KB | 185.7 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `dist/auroradocs.full.js` | brotli | 185.7 KB | 195.3 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `dist/auroradocs.full.js` | brotli | 195.3 KB | 204.1 KB | 2026-12-05 | the forms submission, validation, privacy, templates, drafts and right-to-left follow-up batch |
| `dist/auroradocs.full.js` | brotli | 203.6 KB | 209.8 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `dist/auroradocs.full.js` | brotli | 209.8 KB | 210.8 KB | 2026-12-06 | lazy contextual table icon loading with its ribbon and caret-bar checks |
| `dist/auroradocs.full.js` | brotli | 210.8 KB | 212.7 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `dist/auroradocs.full.js` | brotli | 212.7 KB | 215.5 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `dist/auroradocs.full.js` | brotli | 215.5 KB | 216.6 KB | 2026-12-06 | the prefetch gate waits for the first interaction and the size tooling grows |
| `dist/auroradocs.full.js` | brotli | 216.6 KB | 218.1 KB | 2026-12-07 | the fullscreen breakout out of transformed parents |
| `dist/auroradocs.full.js` | brotli | 218.1 KB | 219.3 KB | 2026-12-07 | the fullscreen style context preservation |
| `dist/auroradocs.full.js` | brotli | 219.3 KB | 221.2 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `dist/auroradocs.full.js` | brotli | 221.2 KB | 223.6 KB | 2026-12-08 | the full bundle now ships the email export and four newsletter layouts |
| `dist/auroradocs.full.js` | brotli | 223.6 KB | 227.7 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `dist/auroradocs.full.js` | brotli | 227.7 KB | 230.3 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `dist/auroradocs.full.js` | brotli | 230.3 KB | 232.3 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `dist/auroradocs.full.js` | brotli | 231.4 KB | 232.7 KB | 2026-12-08 | the template picker's per-language index entries and German bodies |
| `dist/auroradocs.full.js` | brotli | 232.7 KB | 235 KB | 2026-12-08 | the German template language, layout identity and export-dialog batch |
| `dist/auroradocs.full.js` | brotli | 235 KB | 242.9 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `dist/auroradocs.full.js` | brotli | 242.9 KB | 254.7 KB | 2026-12-09 | the eight CMS follow-up plugins, their pages and docs |
| `dist/auroradocs.full.js` | brotli | 254.7 KB | 255.6 KB | 2026-12-09 | the shared content-index module and its thin plugin wrappers |
| `dist/auroradocs.full.js` | brotli | 255.6 KB | 260.5 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `dist/auroradocs.full.js` | brotli | 260.5 KB | 261.6 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `dist/auroradocs.full.js` | brotli | 261.6 KB | 263 KB | 2026-12-09 | Checklist plugin and the full toolbar name list in the docs |
| `dist/auroradocs.full.js` | brotli | 263 KB | 265.4 KB | 2026-12-09 | the publish queue dialog grew: refresh, group headings, links, relative times, a filter, copy, skip notes and notice safeguards |
| `dist/auroradocs.full.js` | brotli | 265.4 KB | 265.6 KB | 2026-12-09 | the publish queue was simplified: one timer stop path, no showPublished, one zone lookup |
| `dist/auroradocs.full.js` | brotli | 265.6 KB | 266 KB | 2026-12-10 | the publish queue sizes its lists so a large index scrolls inside the dialog instead of growing the body |
| `dist/auroradocs.full.js` | brotli | 266 KB | 266.7 KB | 2026-12-10 | The queue dialog keeps its place, follows the clock, times out a hung notice and remembers the sent list. |
| `dist/auroradocs.full.js` | brotli | 266.7 KB | 270.5 KB | 2026-12-10 | the publish queue host loop and clock checks |
| `dist/auroradocs.full.js` | brotli | 270.5 KB | 296 KB | 2026-12-12 | twelve new authoring plugins and the shared plugin styles |
| `dist/auroradocs.full.js` | brotli | 296 KB | 302.8 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `dist/auroradocs.full.js` | brotli | 302.8 KB | 304.2 KB | 2026-12-13 | the lorem ipsum plugin adds its source, icon and page to the full bundle and the pack |
| `dist/auroradocs.full.js` | brotli | 304.2 KB | 312.3 KB | 2026-12-14 | the authoring follow-ups: citation locators, a chart edited in place, the CSV mail merge, the style check's ignore list, the export QA panel and cover, two-version compare, the reference panel, the folded email note, and the two new checks |
| `dist/auroradocs.full.js` | brotli | 311 KB | 312 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `dist/auroradocs.full.js` | brotli | 312 KB | 312.2 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 312.2 KB | 312.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 312.3 KB | 313.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 313.4 KB | 313.6 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 313.6 KB | 313.9 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 313.9 KB | 314 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 314 KB | 314.1 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 314.1 KB | 314.3 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `dist/auroradocs.full.js` | brotli | 314.3 KB | 315.6 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `dist/auroradocs.full.js` | brotli | 315.6 KB | 316.8 KB | 2026-12-15 | the toast follow-up batch: duplicate folding, tags, clear-all, remaining-time pause, length-based timeouts, phone stacking, print and forced colours |
| `dist/auroradocs.full.js` | brotli | 316.8 KB | 318.2 KB | 2026-12-15 | toast follow-ups: action button, close(tag), repeat count, alert region, progress line, shared cap, resize shift |
| `dist/auroradocs.full.js` | brotli | 318.2 KB | 320.2 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `dist/auroradocs.full.js` | brotli | 320.2 KB | 321.4 KB | 2026-12-15 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `dist/auroradocs.full.js` | brotli | 321.4 KB | 324.6 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `dist/auroradocs.full.js` | brotli | 324.6 KB | 325.3 KB | 2026-12-16 | toast follow-up features: shared hubs, late promise guards, history snapshots, container cleanup and callbacks |
| `dist/auroradocs.full.js` | brotli | 325.3 KB | 325.9 KB | 2026-12-16 | toast lifecycle review and sibling default manager: earlier root cleanup, detached containers, reused callbacks and editor error defaults |
| `dist/auroradocs.full.js` | brotli | 325.9 KB | 331.8 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `dist/auroradocs.full.js` | brotli | 331.8 KB | 332.2 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `dist/auroradocs.full.js` | brotli | 332.2 KB | 334.6 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `dist/auroradocs.full.js` | brotli | 334.6 KB | 335.6 KB | 2026-12-18 | split tall list items and table rows |
| `dist/auroradocs.full.js` | brotli | 335.6 KB | 341.2 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `dist/auroradocs.full.js` | brotli | 341.2 KB | 343.5 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `dist/auroradocs.full.js` | brotli | 343.5 KB | 348.8 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `dist/auroradocs.full.js` | brotli | 348.8 KB | 349 KB | 2026-12-20 | the emoji picker scroll guard and footnote caret check add a few bytes; raised to the measured size plus its floor |
| `dist/auroradocs.full.js` | brotli | 349 KB | 350.9 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `dist/auroradocs.full.js` | brotli | 350.9 KB | 355.1 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `dist/auroradocs.full.js` | brotli | 355.1 KB | 356 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `dist/auroradocs.full.js` | brotli | 356 KB | 367.5 KB | 2026-12-21 | the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) and their docs |
| `dist/auroradocs.full.js` | brotli | 367.5 KB | 376.5 KB | 2026-12-21 | the seven writing plugin follow-ups grew the bundled release artifacts |
| `dist/auroradocs.full.js` | brotli | 376.5 KB | 376.9 KB | 2026-12-22 | shared text, walker and dialog helpers moved into the core |
| `dist/auroradocs.full.js` | brotli | 376.9 KB | 394 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `dist/auroradocs.full.js` | brotli | 394 KB | 398.8 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `dist/auroradocs.full.js` | brotli | 398.8 KB | 399 KB | 2026-12-23 | the audio note dialog now passes its title directly in openModal |
| `dist/auroradocs.full.js` | brotli | 399 KB | 402 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `dist/auroradocs.full.js` | brotli | 402 KB | 404.3 KB | 2026-12-24 | follow-up plugin logic, icons, shared text reader and icon mirroring |
| `dist/auroradocs.full.js` | brotli | 404.3 KB | 407.4 KB | 2026-12-24 | the plugin follow-up batch: theme-safe plugin UI, image upload, audio note size controls, data-table fallback, citations metadata clearing, mirror metadata, dialog focus return and docs/tests |
| `dist/auroradocs.full.js` | brotli | 407.4 KB | 411.5 KB | 2026-12-25 | section numbering, citation styles, TOC page numbers, shared helpers and the forms builder chunk |
| `dist/auroradocs.full.js` | brotli | 411.5 KB | 413.6 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `dist/auroradocs.full.js` | brotli | 413.6 KB | 415.1 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `dist/auroradocs.full.js` | brotli | 415.1 KB | 445.7 KB | 2026-12-26 | core and plugin feature additions across the editor |
| `dist/auroradocs.full.js` | brotli | 445.7 KB | 454.9 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `playground.html` | gzip | 142 KB | 143 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `playground.html` | gzip | 143 KB | 146.9 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `playground.html` | gzip | 142.3 KB | 143.2 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `playground.html` | gzip | 143.2 KB | 144.3 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `playground.html` | gzip | 144.3 KB | 144.5 KB | 2026-12-04 | the icon toolbar menus and profile layout rules |
| `playground.html` | gzip | 144.5 KB | 144.7 KB | 2026-12-04 | the email embed fallback links |
| `playground.html` | gzip | 144.7 KB | 145 KB | 2026-12-04 | the editor-free markup serialiser |
| `playground.html` | gzip | 145 KB | 145.4 KB | 2026-12-04 | the markup switch guard |
| `playground.html` | gzip | 145.4 KB | 145.6 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `playground.html` | gzip | 145.6 KB | 147 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `playground.html` | gzip | 147 KB | 148.8 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `playground.html` | gzip | 148.8 KB | 151.2 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `playground.html` | gzip | 151.2 KB | 153.9 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `playground.html` | gzip | 153.9 KB | 155 KB | 2026-12-05 | the published forms runtime, optimistic save preconditions and their documentation |
| `playground.html` | gzip | 154.2 KB | 157.2 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `playground.html` | gzip | 157.2 KB | 158.6 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `playground.html` | gzip | 158.6 KB | 160.2 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `playground.html` | gzip | 160.2 KB | 161.5 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `playground.html` | gzip | 161.5 KB | 162.8 KB | 2026-12-07 | the fullscreen style context preservation |
| `playground.html` | gzip | 162.8 KB | 165.3 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `playground.html` | gzip | 165.3 KB | 167.5 KB | 2026-12-08 | the Templates email export, its copy dialog and the inline-style strings |
| `playground.html` | gzip | 167.5 KB | 171 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `playground.html` | gzip | 171 KB | 172.8 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `playground.html` | gzip | 172.8 KB | 174 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `playground.html` | gzip | 173 KB | 174.2 KB | 2026-12-08 | the template picker's per-language index entries and German bodies |
| `playground.html` | gzip | 174.2 KB | 181 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `playground.html` | gzip | 181 KB | 184 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `playground.html` | gzip | 184 KB | 184.6 KB | 2026-12-09 | CMS follow-up batch: host precondition and access checks, worker stop ledger, picker row validation, cap messages, button-mode CMS data |
| `playground.html` | gzip | 184.6 KB | 186 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `playground.html` | gzip | 186 KB | 187 KB | 2026-12-14 | the fullscreen fold hold and wake listeners |
| `playground.html` | gzip | 187 KB | 187.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 187.4 KB | 188.4 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 188.4 KB | 188.6 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 188.6 KB | 188.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 188.7 KB | 188.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 188.8 KB | 190 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `playground.html` | gzip | 190 KB | 191.4 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `playground.html` | gzip | 191.4 KB | 193.5 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `playground.html` | gzip | 193.5 KB | 194.7 KB | 2026-12-15 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `playground.html` | gzip | 194.7 KB | 197.2 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `playground.html` | gzip | 197.2 KB | 197.7 KB | 2026-12-16 | toast lifecycle review: cleanup roots earlier, keep detached containers, reuse callbacks and simplify ownership |
| `playground.html` | gzip | 197.7 KB | 197.9 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes and editor error defaults |
| `playground.html` | gzip | 197.9 KB | 198.1 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `playground.html` | gzip | 198.1 KB | 199.3 KB | 2026-12-18 | the seven new authoring plugins, their responsive styles and docs, and the print-layout and gallery fixes |
| `playground.html` | gzip | 199.3 KB | 201.3 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `playground.html` | gzip | 201.3 KB | 202.1 KB | 2026-12-18 | split tall list items and table rows |
| `playground.html` | gzip | 202.1 KB | 205.8 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `playground.html` | gzip | 205.8 KB | 209 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `playground.html` | gzip | 209 KB | 214.6 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `playground.html` | gzip | 214.6 KB | 216.7 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `playground.html` | gzip | 216.7 KB | 220.8 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `playground.html` | gzip | 220.8 KB | 221.7 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `playground.html` | gzip | 221.7 KB | 223 KB | 2026-12-21 | watermark and writing plugin follow-up batch grew the playground |
| `playground.html` | gzip | 223 KB | 226 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `playground.html` | gzip | 226 KB | 227.7 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `playground.html` | gzip | 227.7 KB | 228.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `playground.html` | gzip | 228.5 KB | 229 KB | 2026-12-24 | auto theme follows the system colour scheme so plugin demo pages need no inline theme script |
| `playground.html` | gzip | 229 KB | 229.1 KB | 2026-12-25 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | gzip | 229.1 KB | 229.5 KB | 2026-12-25 | section numbering and table of contents styles in the full demo page |
| `playground.html` | gzip | 229.5 KB | 230.7 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `playground.html` | gzip | 229.8 KB | 231.1 KB | 2026-12-26 | demo security hardening and collaboration validation |
| `playground.html` | gzip | 231.1 KB | 246.3 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `playground.html` | gzip | 246.3 KB | 253.1 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `playground.html` | brotli | 124 KB | 125 KB | 2026-12-02 | textarea field detection beside and under another name |
| `playground.html` | brotli | 125 KB | 128.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `playground.html` | brotli | 123 KB | 123.9 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `playground.html` | brotli | 123.9 KB | 124.7 KB | 2026-12-04 | the markup profiles and the moved plugin sections |
| `playground.html` | brotli | 124.7 KB | 124.9 KB | 2026-12-04 | the email embed fallback links |
| `playground.html` | brotli | 124.9 KB | 125.1 KB | 2026-12-04 | the editor-free markup serialiser |
| `playground.html` | brotli | 125.1 KB | 125.4 KB | 2026-12-04 | the markup switch guard |
| `playground.html` | brotli | 125.4 KB | 125.7 KB | 2026-12-04 | guarding autosave and draft restores after a markup switch |
| `playground.html` | brotli | 125.7 KB | 126.7 KB | 2026-12-05 | guarding content entry points, history, drafts and collaboration for markup profiles |
| `playground.html` | brotli | 126.7 KB | 128.2 KB | 2026-12-05 | typed links, profile round-trip, email lint, plugin profiles and drop handling |
| `playground.html` | brotli | 128.2 KB | 130.3 KB | 2026-12-05 | the typed-link policy, autolink, clipboard profiles, versioned save metadata, server profile rendering and ribbon field layout |
| `playground.html` | brotli | 130.3 KB | 132.5 KB | 2026-12-05 | the forms plugin, its sanitizer allowlist, the profile badge, checksummed save sidecars and their documentation |
| `playground.html` | brotli | 132.5 KB | 133.4 KB | 2026-12-05 | the published forms runtime, its API reference and the save response guard |
| `playground.html` | brotli | 133.4 KB | 135 KB | 2026-12-05 | save conflict/cross-tab reliability, advanced form conditions, runtime accessibility/idempotency and published-form styles |
| `playground.html` | brotli | 135 KB | 136.2 KB | 2026-12-06 | the demand-loaded icon pipeline, its coverage and the icon loading contract in the docs |
| `playground.html` | brotli | 136.2 KB | 137.5 KB | 2026-12-06 | the icon sprite transport, its inline map, the bounded preload, idle prefetch and the icon recovery surface |
| `playground.html` | brotli | 137.5 KB | 138.5 KB | 2026-12-07 | the templates, dialog fallback and wire history batch |
| `playground.html` | brotli | 138.5 KB | 139.5 KB | 2026-12-07 | the fullscreen style context preservation |
| `playground.html` | brotli | 139.5 KB | 141.6 KB | 2026-12-08 | templates: network-first content, narrow/print rules, image preview, search and labels |
| `playground.html` | brotli | 141.6 KB | 143.5 KB | 2026-12-08 | the Templates email export, its copy dialog and the inline-style strings |
| `playground.html` | brotli | 143.5 KB | 146.6 KB | 2026-12-08 | the email export's Outlook tables, palettes and dialog options |
| `playground.html` | brotli | 146.6 KB | 148.2 KB | 2026-12-08 | the email export's responsive and dark rules, preview widths and merge-tag list |
| `playground.html` | brotli | 148.2 KB | 149.3 KB | 2026-12-08 | the export's brand palette, layout choice, multipart .eml and image-blocked preview |
| `playground.html` | brotli | 148.3 KB | 149.4 KB | 2026-12-08 | the template picker's per-language index entries and German bodies |
| `playground.html` | brotli | 149.4 KB | 155.5 KB | 2026-12-08 | the CMS plugins, grouped builder and email-export follow-ups |
| `playground.html` | brotli | 155.5 KB | 158.2 KB | 2026-12-09 | CMS follow-up batch: revision data, workflow lock, redirect rules, index link check, term list, compare, server search, CMS host and guides |
| `playground.html` | brotli | 158.2 KB | 159 KB | 2026-12-12 | twelve new authoring plugins and the shared plugin styles |
| `playground.html` | brotli | 159 KB | 159.9 KB | 2026-12-13 | the twelve authoring follow-ups: CSV charts, imported citations, one check report, export metadata |
| `playground.html` | brotli | 159.9 KB | 160.6 KB | 2026-12-14 | the fullscreen grip is a keyboard button |
| `playground.html` | brotli | 160.6 KB | 160.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | brotli | 160.7 KB | 161.6 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | brotli | 161.6 KB | 161.7 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | brotli | 161.7 KB | 161.8 KB | 2026-12-14 | floor repair: the measurement moved inside the floor, not past the ceiling |
| `playground.html` | brotli | 161.8 KB | 162.9 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `playground.html` | brotli | 162.9 KB | 164.1 KB | 2026-12-15 | toasts moved to the standalone vendors/aurora-toasts project |
| `playground.html` | brotli | 164.1 KB | 165.8 KB | 2026-12-15 | the toast follow-up batch: live configure, focus return, hold/resume, containers, per-kind timeouts, the Toastr facade and minified files |
| `playground.html` | brotli | 165.8 KB | 166.7 KB | 2026-12-15 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `playground.html` | brotli | 166.7 KB | 168.9 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `playground.html` | brotli | 168.9 KB | 169.3 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes and editor error defaults |
| `playground.html` | brotli | 169.3 KB | 169.5 KB | 2026-12-16 | the expanded built AuroraToasts script and stylesheet |
| `playground.html` | brotli | 169.5 KB | 169.8 KB | 2026-12-16 | toast review and standalone project build path: lifecycle cleanup, callbacks, theme classes, editor error defaults and budget history rows |
| `playground.html` | brotli | 169.8 KB | 170.3 KB | 2026-12-18 | print document base URL and plugin print styles, plus the release notes and new checks |
| `playground.html` | brotli | 170.3 KB | 172 KB | 2026-12-18 | print document paginator that shows page numbers in Chrome |
| `playground.html` | brotli | 172 KB | 172.7 KB | 2026-12-18 | split tall list items and table rows |
| `playground.html` | brotli | 172.7 KB | 175.9 KB | 2026-12-18 | print paginator layout follow-up features and documentation |
| `playground.html` | brotli | 175.9 KB | 178.6 KB | 2026-12-20 | the footnote editing and searchable named emoji picker |
| `playground.html` | brotli | 178.6 KB | 183.3 KB | 2026-12-20 | expanded emoji picker with skin tones and keywords and the footnote follow-ups |
| `playground.html` | brotli | 183.3 KB | 185.2 KB | 2026-12-20 | emoji picker and footnote follow-ups plus sanitizer and Markdown fixes |
| `playground.html` | brotli | 185.2 KB | 188.6 KB | 2026-12-21 | the emoji picker and footnote follow-up features |
| `playground.html` | brotli | 188.6 KB | 189.3 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `playground.html` | brotli | 189.3 KB | 190.5 KB | 2026-12-21 | watermark and writing plugin follow-up batch grew the playground |
| `playground.html` | brotli | 190.5 KB | 193 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `playground.html` | brotli | 193 KB | 194.6 KB | 2026-12-23 | the eleven plugin follow-up ideas grew the bundled artifacts, config and docs |
| `playground.html` | brotli | 194.6 KB | 195.4 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `playground.html` | brotli | 195.4 KB | 196.1 KB | 2026-12-24 | the print paginator re-layouts pages when images load late |
| `playground.html` | brotli | 196.1 KB | 197.3 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `playground.html` | brotli | 197.3 KB | 210.7 KB | 2026-12-26 | core feature additions for editing, tables, search, spacing and smart typing |
| `playground.html` | brotli | 210.7 KB | 216.5 KB | 2026-12-27 | Follow-up batch: search and typography core work, formatting tracking, chart SVG/series/table, Word review paste, portable templates, timeline CSS and full plugin API types |
| `index.d.ts` | maxKB | 47.5 KB | 51.1 KB | 2026-12-09 | the eight CMS follow-up plugins, their pages and docs |
| `index.d.ts` | maxKB | 51.1 KB | 51.2 KB | 2026-12-09 | declare the shared AuroraDocs.escapeText helper the plugins call |
| `index.d.ts` | maxKB | 51.2 KB | 51.4 KB | 2026-12-09 | send CMS data with the editor save |
| `index.d.ts` | maxKB | 51.4 KB | 52 KB | 2026-12-09 | save.dataField in the type surface |
| `index.d.ts` | maxKB | 52 KB | 53 KB | 2026-12-13 | the shared plugin kit: escape, field, input, checkbox, option, select, button and foot in the dialog module, plus fetchJson |
| `index.d.ts` | maxKB | 53 KB | 54.2 KB | 2026-12-14 | the four toast corners, a theme on each card, a fair card cap, a paused countdown, a short-screen fit and the stack cleanup |
| `index.d.ts` | maxKB | 54.2 KB | 55.3 KB | 2026-12-15 | the toast follow-up review: facade timeOut fixes, container types and docs, smaller engine |
| `index.d.ts` | maxKB | 55.3 KB | 56.3 KB | 2026-12-15 | the toast follow-up batch and Toasts 1.2.0 integration: live configure, callbacks, compact cards, action lists, card variables, touch targets, line breaks, the ESM Toastr entry and the top-layer stack |
| `index.d.ts` | maxKB | 56.3 KB | 58.4 KB | 2026-12-16 | the toast focus, history, per-card, action, labels, hub, safe keyboard and async follow-up batch |
| `index.d.ts` | maxKB | 58.4 KB | 63 KB | 2026-12-18 | the seven authoring plugin declarations and their options |
| `index.d.ts` | maxKB | 63 KB | 64 KB | 2026-12-21 | the footnote and emoji picker follow-up batch |
| `index.d.ts` | maxKB | 64 KB | 66.8 KB | 2026-12-21 | the seven new plugins (watermark, QR code, timeline, reading time, text to speech, sign-off and table of authorities) and their docs |
| `index.d.ts` | maxKB | 66.8 KB | 68.5 KB | 2026-12-21 | the seven plugin follow-up types grew the declaration file |
| `index.d.ts` | maxKB | 68.5 KB | 72 KB | 2026-12-23 | four new plugins (dictation, data table, image annotation, audio note) and five plugin improvements (contrast check, bulk citations, structure diff, review export, sign-off signatures) |
| `index.d.ts` | maxKB | 72 KB | 72.6 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `index.d.ts` | maxKB | 72.6 KB | 74 KB | 2026-12-25 | section numbering, citation style and table of contents API declarations |
| `index.d.ts` | maxKB | 74 KB | 75.8 KB | 2026-12-25 | undoable TOC and section updates, citation edge style rules and shared chunk loader |
| `index.d.ts` | maxKB | 75.8 KB | 79.1 KB | 2026-12-26 | new core declarations for editing, typography, search, tables and date commands |
| `index.d.ts` | maxKB | 79.1 KB | 89.2 KB | 2026-12-27 | Follow-up batch: full plugin API declarations and contract types |
| `icons/sprite.svg` | maxKB | 29.5 KB | 31 KB | 2026-12-24 | five distinct plugin icons |
| `icons/sprite.svg` | maxKB | 31 KB | 32 KB | 2026-12-25 | section numbering, citation styles, TOC page numbers, shared helpers and the forms builder chunk |
| `icons/inline.js` | maxKB | 35 KB | 38.5 KB | 2026-12-23 | the icon paint fix, plugin follow-ups, docs and types growth |
| `icons/inline.js` | maxKB | 38.5 KB | 40.3 KB | 2026-12-24 | five distinct plugin icons |
| `icons/inline.js` | maxKB | 40.3 KB | 41 KB | 2026-12-25 | section numbering, citation styles, TOC page numbers, shared helpers and the forms builder chunk |

#### File caps

Two downloads are capped with a single number rather than a ceiling and a floor:
the declarations a TypeScript user gets, and the example pages' shared chrome, which a reader
downloads with every demo. A floor would be most of what either file may grow by, so the cap
is the whole limit.

| File | Used | Cap | Free |
| --- | --- | --- | --- |
| `index.d.ts` | 88.2 KB | 89.2 KB | 1.0 KB |
| `examples/options.css` | 1.0 KB | 1.5 KB | 0.5 KB |
| `examples/shell.css` | 3.3 KB | 3.4 KB | 0.1 KB |
| `icons/sprite.svg` | 31.1 KB | 32 KB | 0.9 KB |
| `icons/inline.js` | 40.5 KB | 41 KB | 0.5 KB |

### Reference configurations

Most integrations load the core and a handful of plugins, not the
full bundle. These named sets are budgeted so the common choice cannot drift unnoticed:

| Configuration | Files | gzip | brotli |
| --- | --- | --- | --- |
| `core` | 2 | 141.0 KB (0.3 KB free) | 116.8 KB (0.3 KB free) |
| `common` | 9 | 191.3 KB (0.4 KB free) | 161.7 KB (0.3 KB free) |

### Page payloads

A page pays for every script and stylesheet it references, compressed, and
those files are fetched separately, so the sum is the real transfer cost. `playground.html`
loads the core, the stylesheet, every plugin and AuroraBox.

| Page | Files | gzip | brotli |
| --- | --- | --- | --- |
| `playground.html` | 35 | 250.8 KB (253.1 KB ceiling) | 214.2 KB (216.5 KB ceiling) |

### Asset payloads

These folders ship and load at run time without being scripts:

| Folder | Files | Size | Cap |
| --- | --- | --- | --- |
| `lang/` | 4 | 65.0 KB | 66 KB |
| `plugins/blocks/content/` | 16 | 5.7 KB | 10 KB |
| `plugins/templates/content/` | 26 | 15.1 KB | 16 KB |
| `vendor/` | 8 | 861.0 KB | 900 KB |
| `sw/` | 1 | 3.4 KB | 4 KB |

### Where the bytes come from

The core is a concatenation rather than a module graph, so
there is nothing for esbuild's metafile to attribute. `node scripts/feature-cost.mjs` measures
each file by leaving it out of a full build and comparing brotli sizes (`--without a,b` asks the
same question about a group). The files share one compression dictionary, so the column does not
add up exactly, but it ranks them honestly:

| Source file | Compressed cost | Share of the core |
| --- | --- | --- |
| `js/auroradocs.js` | 23.7 KB | 24% |
| `js/aurora-extras.js` | 23.1 KB | 23% |
| `js/aurora-ui.js` | 18.7 KB | 19% |
| `js/aurora-modals.js` | 7.8 KB | 8% |
| `js/aurora-format.js` | 4.8 KB | 5% |
| `js/aurora-tables.js` | 3.8 KB | 4% |

#### Where the stylesheet's bytes go

The same leave-one-out measurement over the sections the
stylesheet already marks with comments:

| Section | Compressed cost | Share of the CSS |
| --- | --- | --- |
| page breaks, imported Word parts and equations | 3.1 KB | 19% |
| CMS plugin dialogs: page picker, media files, slug history, language versions, the publishing workflow and page metadata. Their field skins sit in the aurora.fields layer. | 3.0 KB | 18% |
| Dialogs (native <dialog>, created and removed on demand) | 1.5 KB | 9% |
| Revision diff | 1.3 KB | 8% |
| Ribbon (options.ribbon: true): a tabbed Office-style bar | 1.2 KB | 7% |
| Editing area | 1.0 KB | 6% |

### Plugins

Source, minified, and what a page downloads for that script alone. A plugin
over 52 KB minified or 14.5 KB brotli fails the budget, and so
does the set over 765 KB minified or 244 KB brotli.

| Plugin | Source | Minified | gzip | brotli |
| --- | --- | --- | --- | --- |
| `a11y-check/aurora-a11y-check.js` | 18.3 KB | 10.0 KB | 3.8 KB | 3.4 KB |
| `anchors/aurora-anchors.js` | 8.7 KB | 4.9 KB | 1.8 KB | 1.6 KB |
| `audio-note/aurora-audio-note.js` | 31.5 KB | 14.7 KB | 5.2 KB | 4.7 KB |
| `blocks/aurora-blocks.js` | 3.9 KB | 1.7 KB | 0.8 KB | 0.7 KB |
| `callouts/aurora-callouts.js` | 6.2 KB | 3.2 KB | 1.4 KB | 1.2 KB |
| `cell-style/aurora-cell-style.js` | 6.3 KB | 3.6 KB | 1.3 KB | 1.1 KB |
| `chart/aurora-chart.js` | 52.7 KB | 24.8 KB | 8.7 KB | 7.9 KB |
| `checklist/aurora-checklist.js` | 7.6 KB | 3.3 KB | 1.3 KB | 1.1 KB |
| `citations/aurora-citations.js` | 62.8 KB | 26.4 KB | 8.7 KB | 7.9 KB |
| `class-menu/aurora-class-menu.js` | 2.3 KB | 1.2 KB | 0.6 KB | 0.5 KB |
| `code-highlight/aurora-code-highlight.js` | 10.4 KB | 5.8 KB | 2.5 KB | 2.1 KB |
| `code-lang/aurora-code-lang.js` | 5.2 KB | 2.7 KB | 1.1 KB | 1.0 KB |
| `collab/aurora-collab.js` | 32.7 KB | 14.3 KB | 5.0 KB | 4.5 KB |
| `collapsible/aurora-collapsible.js` | 5.8 KB | 2.5 KB | 1.1 KB | 1.0 KB |
| `comments/aurora-comments.js` | 24.4 KB | 12.9 KB | 4.1 KB | 3.7 KB |
| `content-index/aurora-content-index.js` | 13.1 KB | 4.7 KB | 1.9 KB | 1.7 KB |
| `content-links/aurora-content-links.js` | 7.5 KB | 4.1 KB | 1.5 KB | 1.4 KB |
| `content-meta/aurora-content-meta.js` | 21.8 KB | 10.8 KB | 3.6 KB | 3.2 KB |
| `cross-references/aurora-cross-references.js` | 13.2 KB | 6.3 KB | 2.0 KB | 1.8 KB |
| `data-table/aurora-data-table.js` | 34.2 KB | 17.7 KB | 5.8 KB | 5.2 KB |
| `dictation/aurora-dictation.js` | 12.9 KB | 5.8 KB | 2.1 KB | 1.8 KB |
| `direction/aurora-direction.js` | 4.7 KB | 1.7 KB | 0.8 KB | 0.7 KB |
| `document-index/aurora-document-index.js` | 13.4 KB | 7.4 KB | 2.7 KB | 2.4 KB |
| `document-properties/aurora-document-properties.js` | 7.4 KB | 3.7 KB | 1.4 KB | 1.3 KB |
| `docx/aurora-docx.js` | 64.0 KB | 38.2 KB | 12.4 KB | 11.1 KB |
| `ebook-export/aurora-ebook-export.js` | 44.0 KB | 25.2 KB | 8.1 KB | 7.2 KB |
| `example/aurora-example-full.js` | 7.8 KB | 3.7 KB | 1.6 KB | 1.4 KB |
| `footnotes/aurora-footnotes.js` | 26.3 KB | 12.4 KB | 4.2 KB | 3.8 KB |
| `forms-runtime/aurora-forms-runtime.js` | 22.4 KB | 12.2 KB | 4.3 KB | 3.8 KB |
| `forms/aurora-forms.js` | 57.6 KB | 32.8 KB | 10.7 KB | 9.5 KB |
| `gallery/aurora-gallery.js` | 15.1 KB | 8.2 KB | 2.9 KB | 2.6 KB |
| `glossary/aurora-glossary.js` | 17.2 KB | 8.0 KB | 2.7 KB | 2.4 KB |
| `google-fonts/aurora-google-fonts.js` | 11.0 KB | 5.5 KB | 2.3 KB | 2.0 KB |
| `image-annotate/aurora-image-annotate.js` | 29.3 KB | 15.8 KB | 5.5 KB | 4.9 KB |
| `limit/aurora-limit.js` | 4.9 KB | 2.1 KB | 1.0 KB | 0.9 KB |
| `link-check/aurora-link-check.js` | 18.4 KB | 8.1 KB | 3.1 KB | 2.8 KB |
| `link-suggest/aurora-link-suggest.js` | 6.7 KB | 3.2 KB | 1.4 KB | 1.2 KB |
| `lorem-ipsum/aurora-lorem-ipsum.js` | 5.0 KB | 2.4 KB | 1.2 KB | 1.1 KB |
| `map/aurora-map.js` | 20.4 KB | 10.2 KB | 3.9 KB | 3.5 KB |
| `markdown-core/aurora-markdown-core.js` | 21.2 KB | 9.8 KB | 3.8 KB | 3.5 KB |
| `markdown/aurora-markdown.js` | 30.6 KB | 15.7 KB | 5.7 KB | 5.1 KB |
| `math/aurora-math.js` | 13.5 KB | 7.1 KB | 2.9 KB | 2.5 KB |
| `media-files/aurora-media-files.js` | 8.6 KB | 4.6 KB | 1.7 KB | 1.5 KB |
| `media-library/aurora-media-library.js` | 13.6 KB | 7.0 KB | 2.7 KB | 2.3 KB |
| `mention/aurora-mention.js` | 7.3 KB | 3.6 KB | 1.6 KB | 1.3 KB |
| `merge-fields/aurora-merge-fields.js` | 16.8 KB | 7.6 KB | 2.9 KB | 2.5 KB |
| `office-paste/aurora-office-paste.js` | 31.7 KB | 17.5 KB | 5.9 KB | 5.4 KB |
| `offline/aurora-offline.js` | 11.9 KB | 6.4 KB | 2.4 KB | 2.2 KB |
| `outline/aurora-outline.js` | 3.8 KB | 2.3 KB | 1.0 KB | 0.9 KB |
| `preview/aurora-preview.js` | 5.3 KB | 3.1 KB | 1.5 KB | 1.2 KB |
| `print-layout/aurora-print-layout.js` | 17.3 KB | 8.7 KB | 2.9 KB | 2.6 KB |
| `publish-queue/aurora-publish-queue.js` | 47.7 KB | 23.7 KB | 7.7 KB | 6.8 KB |
| `qr-code/aurora-qr-code.js` | 41.7 KB | 20.6 KB | 8.1 KB | 7.2 KB |
| `reading-time/aurora-reading-time.js` | 5.9 KB | 2.8 KB | 1.4 KB | 1.2 KB |
| `relations/aurora-relations.js` | 11.2 KB | 5.8 KB | 2.1 KB | 1.8 KB |
| `revisions/aurora-revisions.js` | 30.7 KB | 13.9 KB | 5.1 KB | 4.6 KB |
| `section-numbers/aurora-section-numbers.js` | 15.4 KB | 6.4 KB | 2.3 KB | 2.1 KB |
| `seo/aurora-seo.js` | 24.5 KB | 12.3 KB | 4.8 KB | 4.3 KB |
| `sign-off/aurora-sign-off.js` | 22.8 KB | 11.6 KB | 4.2 KB | 3.8 KB |
| `sitemap/aurora-sitemap.js` | 10.5 KB | 6.4 KB | 2.5 KB | 2.2 KB |
| `slash/aurora-slash.js` | 11.9 KB | 6.3 KB | 2.5 KB | 2.2 KB |
| `slug-history/aurora-slug-history.js` | 10.6 KB | 5.4 KB | 2.1 KB | 1.9 KB |
| `snippets/aurora-snippets.js` | 16.6 KB | 7.9 KB | 3.0 KB | 2.7 KB |
| `special-chars/aurora-special-chars.js` | 10.3 KB | 6.8 KB | 2.6 KB | 2.3 KB |
| `spellcheck/aurora-spellcheck.js` | 2.4 KB | 1.1 KB | 0.5 KB | 0.5 KB |
| `spreadsheet-paste/aurora-spreadsheet-paste.js` | 7.3 KB | 3.5 KB | 1.6 KB | 1.4 KB |
| `style-check/aurora-style-check.js` | 30.2 KB | 14.9 KB | 5.6 KB | 5.0 KB |
| `table-of-authorities/aurora-table-of-authorities.js` | 14.5 KB | 7.7 KB | 3.0 KB | 2.7 KB |
| `table-of-figures/aurora-table-of-figures.js` | 7.8 KB | 3.7 KB | 1.4 KB | 1.2 KB |
| `tabs/aurora-tabs.js` | 4.0 KB | 1.9 KB | 0.9 KB | 0.8 KB |
| `templates/aurora-templates.js` | 96.8 KB | 51.2 KB | 16.1 KB | 14.1 KB |
| `text-to-speech/aurora-text-to-speech.js` | 23.2 KB | 9.8 KB | 3.8 KB | 3.4 KB |
| `theme-select/aurora-theme-select.js` | 4.7 KB | 2.2 KB | 1.0 KB | 0.9 KB |
| `timeline/aurora-timeline.js` | 15.8 KB | 8.5 KB | 3.3 KB | 2.9 KB |
| `toc/aurora-toc.js` | 11.6 KB | 5.7 KB | 2.2 KB | 1.9 KB |
| `track-changes/aurora-track-changes.js` | 33.8 KB | 14.0 KB | 4.7 KB | 4.2 KB |
| `translations/aurora-translations.js` | 17.7 KB | 10.0 KB | 3.3 KB | 3.0 KB |
| `version-compare/aurora-version-compare.js` | 13.9 KB | 6.8 KB | 2.3 KB | 2.1 KB |
| `watermark/aurora-watermark.js` | 15.3 KB | 8.0 KB | 3.0 KB | 2.7 KB |
| `workflow/aurora-workflow.js` | 13.8 KB | 7.0 KB | 2.5 KB | 2.2 KB |

#### Largest downloads

The plugin set sorted by what it costs to fetch, rather than by source:

| Plugin | brotli | gzip |
| --- | --- | --- |
| `templates/aurora-templates.js` | 14.1 KB | 16.1 KB |
| `docx/aurora-docx.js` | 11.1 KB | 12.4 KB |
| `forms/aurora-forms.js` | 9.5 KB | 10.7 KB |
| `citations/aurora-citations.js` | 7.9 KB | 8.7 KB |
| `chart/aurora-chart.js` | 7.9 KB | 8.7 KB |
| `ebook-export/aurora-ebook-export.js` | 7.2 KB | 8.1 KB |

Inside the full bundle a plugin costs something different: `npm run cost -- --plugins` drops one
already-minified plugin at a time from the full bundle and recompresses (about twenty seconds),
so it is on demand rather than part of the check.

### Size history

`npm run sizes:write` appends a row when the shipped numbers change
(`size-history.jsonl`), so slow growth is visible instead of remembered. Each row names the
version and commit that produced it, and the tarball it packed.

| Date | Version | Node | Core brotli | Lite brotli | Full brotli | CSS brotli | Playground brotli | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-26 | 1.0.0 | 22.23.5 | 92.9 KB | 89.3 KB | 251.6 KB | 17.2 KB | 194.3 KB | — |
| 2026-12-26 | 1.0.0 | 22.23.5 | 93.0 KB | 89.3 KB | 252.2 KB | 17.2 KB | 194.6 KB | — |
| 2026-12-26 | 1.0.0 | 22.23.5 | 93.0 KB | 89.3 KB | 252.4 KB | 17.2 KB | 194.6 KB | — |
| 2026-12-26 | 1.0.0 | 22.23.5 | 97.7 KB | 93.4 KB | 273.5 KB | 17.4 KB | 207.7 KB | — |
| 2026-12-26 | 1.0.0 | 22.23.5 | 97.7 KB | 93.4 KB | 273.5 KB | 17.3 KB | 207.7 KB | — |
| 2026-12-27 | 1.0.0 | 22.23.5 | 97.7 KB | 93.4 KB | 273.4 KB | 17.5 KB | 207.9 KB | — |
| 2026-12-27 | 1.0.0 | 22.23.5 | 99.0 KB | 94.8 KB | 279.5 KB | 17.8 KB | 214.2 KB | — |
| 2026-12-27 | 1.0.0 | 22.23.5 | 99.0 KB | 94.8 KB | 279.3 KB | 17.8 KB | 214.2 KB | — |

`npm run sizes:check` also compares `size-baseline.json`, a committed snapshot of these numbers
taken in the recorded environment (Node 22.23.5, zlib 1.3.1-e00f703, linux-x64, esbuild 0.25.0 --minify), so a different zlib build
asks for a deliberate re-measurement instead of reporting a phantom regression. `build-stamp.json`
records which sources the distribution was built from, so sizes cannot describe a stale `dist/`.
<!-- size-report:end -->

## Size report, drift and the ratchet

`npm run sizes:summary` prints the Markdown report the pull-request comment shows: every surface,
its change against a base branch's baseline, wire bytes, the tightest headroom and any ceiling
that is over. `--budget-base <file>` adds the ceilings that moved, with the recorded reason for
each raise; `--modules` names the core files that moved. `--snapshot <file>` reports a recorded
measurement instead of taking one, so a check can ask many questions of a single build; a snapshot
that misses a surface the budget has is an error, never a partial re-measurement.

It exits 0 for a report, 1 only when raw or minified bytes moved (`--fail-on-change`), and 2 on a
baseline it cannot read or one that misses a surface, and for a compressed-only move in an
unchanged environment. Raw and minified bytes are the real signal: identical sources that compress
differently are compressor drift, which is how the scheduled Node run tells a toolchain change
from a regression. Under a different environment that compressed-only move passes, because the
environment is part of the measurement.

Growth against the base branch is reported, not failed. A ceiling and its floor are the only limit,
and `npm run sizes:check` enforces it, so a pull request cannot trade a raise for a green build.

**What is budgeted.** The published artifacts, the playground page, the reference configurations,
the documentation sources (`README.md`, `docs/API.md`, `docs/FILES.md`) and the generated site pages
all carry a ceiling, a floor and a history, and all of them are ratcheted. A site page is rebuilt
before it is measured, so a budget never describes yesterday's HTML.

**Changing a ceiling.** `npm run sizes:raise` may sit at most its floor plus 1 KB above the measured
size, records the measurement with the reason, and refuses a ceiling that stores room for prose
nobody has written; `--force` is for deliberately reserved room. `npm run sizes:lower` goes the
other way and refuses to set a ceiling below the current size. `npm run sizes:relax` is neither:
it restores the floor when a measurement lands inside it without passing the ceiling, which is
compressor or rounding noise, not a decision. Every raise also needs its reason to be a phrase of
four words or more: a truncated reason used to pass the check that a raise is explained.

**What else can move.** A plugin more than `plugins.growthKB` above its baseline fails even under
the per-plugin cap. `dist-hashes.json` (`npm run build:hashes`) pins `dist/` and the generated
pages, so a different runner, zlib, esbuild or renderer is re-recorded deliberately; the weekly
job checks it. `npm run ratchet:check` reports the ceilings a ratchet would lower and by how much,
decided per ceiling so one tight artifact cannot hold the rest back; `-- --apply` performs it when
any is due, `-- --slack <KB>` sets the smallest drop worth a pull request and `-- --max <n>` the
most it lowers.
