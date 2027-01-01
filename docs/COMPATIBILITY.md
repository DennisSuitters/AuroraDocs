# Compatibility

AuroraDocs needs no runtime dependencies and runs entirely in the browser. This page states what
the repository actually exercises and what is untested rather than promised: it is a support matrix,
not a guarantee, and there is no formal certification of any browser version.

## Browsers

| Engine | How it is exercised | What that covers |
| --- | --- | --- |
| Chromium | Every pull request, and the local suite through `CHROME` | The editor, dialogs, tables, sanitiser and the documentation pages. Chrome and Chromium are the same engine; the build of Chromium used locally is whatever `CHROME` points at. |
| Firefox | Playwright's Firefox on merges to the default branch, on a pull request labelled `cross-browser`, and weekly in the `cross-engine` workflow (`test/cross-browser.mjs`, `test/cross-browser-extended.mjs`, `scripts/browsers.mjs`) | 48 checks in `test/cross-browser.mjs`: selection and range editing, inline formatting, undo, tables, the dialog path, the sanitiser, tracked changes, image slots, live table-of-contents and section-number undo, the menu bar and side rail, drafts, the ribbon, code view, find and replace, and menu keyboard navigation. 34 checks in `test/cross-browser-extended.mjs`: save round trip with FormData, ETag/If-Match and a 412 conflict, clipboard paste paths, find/replace with undo/redo, table row/column and merge/split operations with cell copy/paste, link and image dialogs, draft restore, IndexedDB offline drafts and conflict sync, DOCX/EPUB/ODT/email/print-preview exports, and an axe and keyboard smoke check. Plus the print preview checks in `test/print-preview.mjs`. |
| WebKit | Playwright's WebKit on the same runs | The same 48 + 34 checks and print preview checks. It approximates Safari, but it is not Safari on macOS or iOS. |
| Edge | Not run separately | Edge uses the Chromium engine, so the Chromium result is the closest evidence, but no Edge-specific run is recorded. |
| Mobile browsers | No physical device run | Chromium and WebKit viewport tests approximate phones; physical iOS Safari and Android Chrome are listed as a gap in [accessibility testing](A11Y-TESTING.md). |

The shipped JavaScript targets **ES2017**: `test/syntax-floor.mjs` transforms every `dist/` file and
every plugin (source and minified file) at ES2017 and at `esnext`, and fails when the two outputs
differ, which is exactly when a file uses newer syntax. That is a language floor, not a browser
version: the editor still depends on DOM APIs an older engine may not have, and the table above is
the only support claim. `package.json` has no `browserslist` and no legacy build, and the checks run
whatever Playwright 1.66.1 and the local Chromium provide. Treat "evergreen browsers" as the
target: a browser too old for the DOM APIs the editor uses is untested, and Internet Explorer is not
supported. A missing Firefox or WebKit on a developer machine skips that engine locally instead of
failing; CI installs it.

## Feature support

Each row is one browser capability the editor actually uses, and what the repository has run for it.
`supported` means a check in this repository exercises the capability in that engine; `partial`
means it is exercised only as part of a wider path; `untested` means the engine is not run for it;
`not used` means the API is absent or the editor does not call it there. No cell is a promise about
a browser version.

| Capability | Chromium | Firefox | WebKit | Notes |
| --- | --- | --- | --- | --- |
| Selection and Range editing | supported | supported | supported | `test/cross-browser.mjs` selects, types, formats, undoes and inserts a table in all three engines. |
| `contenteditable` and `input` events | supported | supported | supported | The same typing path runs in each engine; IME composition is untested everywhere. |
| Save round trip (`fetch`, `FormData`, ETag/If-Match) | supported | supported | supported | `test/cross-browser-extended.mjs` posts a multipart save, stores the response ETag, sends it as `If-Match` on the next save and surfaces a 412 `saveconflict` in every engine. |
| Clipboard paste handling | supported | supported | supported | `test/cross-browser-extended.mjs` pastes rich HTML, plain text and Excel-style spreadsheet HTML in every engine, using a synthetic `ClipboardEvent` where the engine attaches `clipboardData` and the editor's paste handler otherwise. |
| Async Clipboard API | supported | untested | untested | `test/real-clipboard-paste.mjs` writes the system clipboard and sends a real Ctrl+V on Chromium only. |
| Find and replace, undo/redo | supported | supported | supported | `test/cross-browser-extended.mjs` counts matches, replaces all, and checks undo and redo of the replacement in every engine. |
| Table operations | supported | supported | supported | `test/cross-browser-extended.mjs` inserts and deletes rows and columns, merges and splits cells, and copies and pastes cell content in every engine. |
| IndexedDB drafts | supported | supported | supported | `test/cross-browser-extended.mjs` saves, reads, restores from the notice and resolves a 409 sync conflict in every engine; `test/offline.mjs` covers passphrase encryption on Chromium only. |
| Document exports and print preview | supported | supported | supported | `test/cross-browser-extended.mjs` builds DOCX, EPUB, ODT and email output and captures print preview output in every engine; the detailed print checks are in `test/print-preview.mjs`. |
| Service Worker offline | supported | untested | untested | `test/sw-cache.mjs` and the offline demo; a worker needs a root scope or the `Service-Worker-Allowed` header. |
| `ResizeObserver` | supported | untested | untested | Used for the ribbon layout; only the Chromium suite exercises it. |
| Custom elements / Web Components | supported | untested | untested | `adapters/element.js` and `test/web-component.mjs`; there is no cross-browser run of the element. |
| Trusted Types | supported | not used | not used | A Chromium-only API, covered by `test/trusted-types.mjs`; where it is absent the policy is not enforced and the editor runs unchanged. |
| `<dialog>` and modal focus management | supported | supported | supported | The native dialog path, link and image dialogs, Escape-to-close and focus return are in `test/cross-browser.mjs` and `test/cross-browser-extended.mjs`. |
| `FileReader` image drops | supported | untested | untested | Dropped and pasted images are read as data URLs; exercised on Chromium only. |
| `fetch` for language, icon and plugin files | supported | supported | supported | Every engine fetches `lang/`, `icons/` and the plugin scripts it loads; the dynamic `loadPlugins()` loader is exercised on Chromium only. |
| `crypto.subtle` plugin integrity | untested | untested | untested | Available only in a secure context (HTTPS or `localhost`). The loader's optional integrity check is covered by `test/plugin-integrity.mjs` in Node, not by a browser run. |
| CSS custom properties | supported | supported | supported | Themes and the documentation shell are built on them; the cross-browser pages render with the stylesheet. |
| CSS cascade layers | supported | supported | supported | The `aurora.fields` layer keeps dialog fields under the host's form styles; `test/css-isolation.mjs` runs in all three engines in CI. An engine without layers (roughly Chrome < 99, Firefox < 97, Safari < 15.4) gets the `.aurora-no-layers` fallback: the same default skin, but without the host's layered precedence. |
| Custom element dialog options | supported | untested | untested | `dialog-form-styles` and `dialog-engine` are set at build time; `test/web-component.mjs` covers the element on Chromium only. |

## Build and runtime

| Requirement | Version | Evidence |
| --- | --- | --- |
| Node.js | 22 or later | `package.json` `engines.node` is `>=22`, `.nvmrc` pins 22.23.5, and the suite refuses an older major. |
| npm | The version shipped with Node 22 | `package-lock.json` is committed; `npm ci` is the reproducible install. |
| esbuild | Installed as a dev dependency | `npm run build` writes `dist/`; there is no runtime dependency at all. |
| TypeScript | Optional | `index.d.ts` ships with the package; `npm run typecheck` checks the declarations. |

The editor itself has no server requirement: any static host that serves the files works. The
documentation pages are plain HTML and need no server of their own.

## Server-side pieces

| Piece | Requirement | Notes |
| --- | --- | --- |
| `sanitizer/sanitize.php` and `filemanager/save.php` | PHP 8.0 or later with the DOM extension | The reference server sanitiser parses with `DOMDocument`; the demo save endpoint writes files and needs no database. |
| Revisions endpoint | PHP 8.0 or later with PDO and a driver | SQLite by default in a private temp folder (`0600` file), MySQL supported through `AURORA_DB_DSN`; see the [plugin reference](PLUGIN-REFERENCE.md#revisions-plugin). |
| AuroraFM file manager | PHP for `vendor/fm.php` | The bundled AuroraFM is 3.83.2 and ships its own backend; review it as its own project. |
| Node rendering | Node 22 or later | `server/render.mjs` sanitises and renders stored HTML without a DOM. |

The optional endpoints are demos with no authentication, authorisation or CSRF protection; the
[security notes](../SECURITY-NOTES.md) say what to add before exposing them.

## Shipped bundles and formats

| File | Format | Use |
| --- | --- | --- |
| `dist/auroradocs.js` | Classic script and CommonJS (`main`, `require`) | The core editor as a global (`AuroraDocs`) in a browser; needs `window` and a DOM. |
| `dist/auroradocs.esm.js` | ES module (`module`, `import`) | Bundlers and modern `<script type="module">` in a browser; needs `window` and a DOM. |
| `dist/auroradocs.lite.js`, `dist/auroradocs.full.js` | Classic scripts | Lite leaves out table editing and column resizing; full is the core plus every shipped plugin except the `example` API demo. |
| `dist/*.min.js` and `dist/*.min.css` | Minified, with source maps | Production pages. |
| `dist/plugins/<name>/` | Mirrored readable and minified scripts, lazy chunks, CSS and content | Runtime assets for each plugin when serving `dist/` as a complete site root. |
| `dist/icons/`, `dist/lang/` | Final icon set and language files | Default artwork and translations for the core when serving `dist/` as a complete site root. |
| `css/auroradocs.css` | Readable stylesheet | Editing and debugging; pairs with any bundle. |
| `server/render.mjs` | ES module | DOM-free `sanitize`, `toText` and `render` for Node, Workers, Deno and Bun. |
| `adapters/react.js`, `adapters/element.js` | React wrapper, `<aurora-docs>` custom element | Framework use; see [framework integration](FRAMEWORKS.md). |
| `plugins/<name>/` (readable source, browser ES module entry, demo page and its `content/`), `dist/plugins/<name>/` (minified script and runtime assets), `lang/`, `icons/` | Optional assets | Loaded on demand by the manifest and the relevant plugin. |

Server-side rendering means rendering **stored, already-sanitised HTML** with `server/render.mjs`
and mounting the editor over it in the browser. The editor bundle and each plugin's ES module entry
(`aurora-<name>.esm.js`) need `window` at load, and the inline `forms` and `templates` entries also
need `document` at load, so importing them in Node without a DOM is not supported; import them only
in the browser, or use jsdom in a test. Importing the core ES module without `window` fails with
`TypeError: Cannot set properties of undefined (setting 'AuroraDocs')`, and plugin entries fail
through it; setting `window` alone still fails for `forms` and `templates`. The CommonJS
`dist/auroradocs.js` entry needs `window` too: `require()` in Node without it fails with
`ReferenceError: window is not defined`.

## Vendored pieces

- **AuroraFM 3.83.2** is vendored in `vendor/` (`fm.min.js`, `fm.php`), for the file manager dialog.
- **CodeMirror is not bundled.** The source view loads the URLs you give it in
  `codeView.codeMirrorSrc` and `codeView.codeMirrorCss`; the example pins CodeMirror 5.65.16 from a
  CDN. If it cannot load, the editor keeps the plain textarea and logs a warning, so a page without
  CodeMirror still has a working source view.

## Content Security Policy

The editor runs under a policy whose `script-src` is `'self'`; the
[security notes](../SECURITY-NOTES.md) and the
[CSP section of the guide](../README.md#content-security-policy) list the directives. Two
additions depend on what your pages contain: keep `style-src` (or `style-src-attr`) able to allow
`'unsafe-inline'` when saved content carries `style="…"` attributes or you use print preview,
and allow `img-src data:` while dropped or pasted images are still data URLs. Embeds need `frame-src` for their host.

## What is not supported

- **Legacy browsers.** No legacy build, polyfill bundle or `browserslist` is shipped; Internet
  Explorer and old evergreen releases are untested and unsupported.
- **Opening the editor from `file://`.** Serve the folder over HTTP: PHP does not run from disk and
  the language and icon files are fetched. (The generated documentation pages are the exception —
  they work from disk because their search index is inline.)
- **Importing the editor bundle in Node or an edge runtime.** It expects a DOM at load. Use
  `server/render.mjs` for stored HTML.
- **Third-party plugins.** The plugin contract is documented and `npm run audit:plugin-deps` checks
  the shipped manifest, but a plugin you write is yours to test; no compatibility is promised.
- **Physical mobile devices and Edge.** Neither is exercised on real hardware, so neither is claimed.

## See also

- [Framework integration](FRAMEWORKS.md) for React, Vue, Svelte and server-rendered content.
- [Saving and serving](SAVE-ENDPOINTS.md) for the endpoint contract.
- [Security notes](../SECURITY-NOTES.md) for sanitising, CSP and Trusted Types.
- [Accessibility statement](A11Y-STATEMENT.md) for what assistive-technology support is verified.
