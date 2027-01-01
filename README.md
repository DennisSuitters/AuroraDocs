# AuroraDocs

AuroraDocs is a plain-JavaScript WYSIWYG editor. It has no build step and no dependencies,
and it never calls `document.execCommand()`: every edit is a DOM and Range operation.

Version 1.0.2. MIT licensed. The documentation lives in this repository: the guide below, the
complete [features](docs/FEATURES.md), every [option](docs/OPTIONS.md) and the API reference. Run
`npm run docs` to write them as HTML pages in the project root, then open `docs.html` through your
local Apache vhost. Nothing is published online.

![AuroraDocs: the editor with its toolbar and an open dialog](docs/screenshot.png)

This file is the guide: install, options, build, dialogs. The method, event, command and plugin
reference is in [docs/API.md](docs/API.md).

## Features

**Editing**

- WYSIWYG editing built on DOM ranges, with no `document.execCommand()`, multiple isolated editors on
  one page, undo/redo history and a source view (CodeMirror or the textarea fallback).
- Paragraph styles and headings, font family and size, bold, italic, underline, strike, colours,
  alignment and justification, lists, indentation, quotes, code blocks, horizontal rules,
  sub/superscript, clear formatting and per-block or per-document text direction.
- Find and replace with match case, Unicode whole-word search, regular expressions with capture-group
  replacements, selection-only search and a 10,000-match cap notice; spell-check toggle, word and
  character count, document outline, block outlines, read-only mode and a full view-only lock.
- Text case changes (locale-aware, continuous across inline formatting), list start and numbering
  styles, line/letter/word spacing and paragraph indent (letter/word spacing follows an exact
  selection), opt-in locale-aware smart typography with grouped undo, and date/time insertion.
- Tables with row and column edits, merged cells, header row, caption, scope, column sorting, column
  resizing saved in `<colgroup>`, and table cell styling.
- Pictures with resize, rotation, alt-text prompts, responsive `<picture>`/`srcset`, image slots and
  link suggestions; web, email, phone and SMS links; video, audio, maps, footnotes, math and emoji.
- Mentions, slash commands, reusable blocks, templates with fields and image slots, and Markdown
  import/export with live conversion.
- Word `.docx` import and export, print and page-aware print preview/PDF.
- Tracked changes (text and formatting changes, with accept and reject), comments, revisions, real-time collaboration with presence and carets, draft recovery and an offline queue.

**Toolbar and interface**

- Top, bottom, left or right toolbar; flat bar, grouped menus, text menu bar or Office-style ribbon.
- Declarative `toolbar` order with nested groups, auto-hide and pin, collapsed side rail, mobile bar,
  command palette, KeyTips, full screen and a bundle builder.
- Light, dark, high-contrast, custom and page-following themes.

**Saving and integration**

- AJAX saving, native form submits with validation and submitter support, autosave, local drafts, and
  `<textarea>` or `<form>` mount targets that stay in step with the editor.
- One sanitiser policy shared by the browser, Node server and PHP endpoint, with CSP and Trusted
  Types support, server-side rendering, a web component, framework adapters and the AuroraFM file
  manager. An opt-in loss report explains what the sanitiser removes, saved sidecars carry the
  policy version, and `scripts/sanitize-migrate.mjs` refreshes old saves.
- A plugin manifest and loader with lazy loading, 77 optional plugins and three shared modules, and
  readable or minified core and full bundles.

**Accessibility and languages**

- Full keyboard operation and shortcuts, labelled controls, managed dialog focus, RTL layout,
  high-contrast themes, language packs and a pseudo-locale for truncation checks.

**Build and verification**

- No build step for the source; optional bundles, a size-budget ratchet, a browser suite, a Node
  suite, PHP endpoint tests and framework fixtures. A scheduled deep fuzz run extends the HTML,
  CSS and URL parity checks, and runtime CSP tests check every plugin demo against its metadata.

The options table below lists every top-level option. The [complete options reference](docs/OPTIONS.md)
adds every nested field and default; the [features page](docs/FEATURES.md) is the full rundown. The
[API reference](docs/API.md) lists every method, event, command and plugin; the
[shipped plugin catalog](docs/PLUGIN-REFERENCE.md#shipped-plugins) names every plugin file and its examples.

More: [framework integration](docs/FRAMEWORKS.md) (React, Vue, Svelte, SSR),
[saving and serving](docs/SAVE-ENDPOINTS.md) (the server contract and a security checklist),
[the complete feature rundown](docs/FEATURES.md), [every option](docs/OPTIONS.md),
[accessibility testing](docs/A11Y-TESTING.md) (what the suite covers and the manual script),
[the shipped plugin catalog](docs/PLUGIN-REFERENCE.md#shipped-plugins), [the manifest](plugins/manifest.json) and
[build a bundle](builder.html).

## Quick start

Serve the folder over HTTP. Opening `index.html` straight from disk stops PHP and language files from loading.

```html
<link rel="stylesheet" href="css/auroradocs.css">
<div id="editor">
  <p>Hello <strong>world</strong>.</p>
</div>

<script src="js/auroradocs.js"></script>
<script src="js/aurora-sanitize.js"></script>
<script src="js/aurora-format.js"></script>
<script src="js/aurora-tables.js"></script>
<script src="js/aurora-col-resize.js"></script>
<script src="js/aurora-search.js"></script>
<script src="js/aurora-wordcount.js"></script>
<script src="js/aurora-image-resize.js"></script>
<script src="js/aurora-image-slots.js"></script>
<script src="js/aurora-alt-prompt.js"></script>
<script src="js/aurora-ui.js"></script>

<!-- Optional integrations, loaded before the dialog system (see below):
     AuroraBox runs the editor's dialogs when present; AuroraFM is the file manager. -->
<script src="vendor/aurorabox.min.js"></script>
<link rel="stylesheet" href="vendor/aurorabox.min.css">
<script src="vendor/fm.min.js"></script>
<link rel="stylesheet" href="vendor/fm.min.css">
<script src="js/aurora-modals.js"></script>
<script src="js/aurora-commands.js"></script>
<script src="js/aurora-extras.js"></script>
<script>
  // create() returns a Promise. It resolves with the editor once the language files have loaded and the
  // first bar's icons have been requested (waiting at most iconPreloadMs for them).
  AuroraDocs.create('#editor', {
    theme: 'light',
    placement: 'top',
    save: { url: 'filemanager/save.php' }
  }).then(function (editor) {
    console.log(editor.getVersion());
  });
</script>
```

The container's HTML becomes the initial content. `AuroraDocs.create` returns a Promise that
resolves with the editor instance, so use `.then(editor => ...)` or `await`. Do the same with
`new AuroraDocs(target, options).init()`.

`target` may name several elements: a selector matching more than one, or an array or `NodeList`
of elements. Every one gets its own editor, built in document order, and the promise resolves with
the first of them. Each editor is still independent — its own options object, its own state — so a
page that needs every instance initialises the elements one call at a time, or builds each with
`new AuroraDocs(element, options).init()`.

A page that cannot run a mount call — one rendered by a CMS or a template — can mark its
containers instead. `adapters/auto.js` mounts every `[data-aurora-docs]` element when the document
is parsed, with per-host options from `data-aurora-options` as JSON:

```html
<div data-aurora-docs data-aurora-options='{"theme":"dark"}' data-draft-id="report">
  <p>Editable on load.</p>
</div>
<script src="js/auroradocs.js"></script>
<script src="adapters/auto.js"></script>
```

`AuroraAuto.init(root)` and `AuroraAuto.ready` are for markup that arrives later. A
`data-draft-id` names the host's draft, so reordering the containers does not strand it.

Prefer one file? The built distribution in `dist/` is the same core as a single script:
`auroradocs.min.js` (or the readable `auroradocs.js`) plus `auroradocs.min.css`. Load those
instead of the `js/aurora-*.js` list above, then add the plugins you use. See [Build](#build).

Two more bundles cover the common cases:

- `dist/auroradocs.full.min.js` is the core **plus every shipped plugin** in one file (1229.5 KB, 363.9 KB gzip). Nothing else is needed for the whole editor. The `example` API-demo plugin is left out; load it from `plugins/example/` when you need it. If that is more than you need,
  [builder.html](builder.html) shows the real size of each plugin and copies the script tags for
  just the set you choose.
- `dist/auroradocs.lite.min.js` leaves out table editing and column resizing (412.5 KB, 119.9 KB gzip, against 125.4 KB for the full core). Tables already in the content still load, sanitise
  and save; the table button and dialog are simply absent.

### Loading plugins without script tags

`plugins/manifest.json` lists every plugin file, its plugin name and what must load before it.
`AuroraDocs.loadPlugins()` reads it and adds the scripts in that order, once:

```js
await AuroraDocs.loadPlugins(['markdown', 'toc']);   // markdown-core is loaded first
await AuroraDocs.loadPlugins(['markdown'], { base: '/vendor/aurora/plugins/' });
```

It needs the page to be served over HTTP (the manifest is fetched). A plugin already on the
page is not loaded twice, so mixing script tags and the helper is safe. This is what the full
bundle does for you at build time.

Bundler? `dist/auroradocs.esm.js` is the same core as an ES module, with a default and a named
export. It still sets `window.AuroraDocs`, so plugin scripts load after it unchanged:

```ts
import AuroraDocs from 'auroradocs';            // or: import { AuroraDocs } from 'auroradocs'
import type { AuroraDocsOptions, AuroraEditor } from 'auroradocs';
const editor = await AuroraDocs.create('#editor', { theme: 'light' });
```

The ES module files — the core and each plugin's `aurora-<name>.esm.js` entry — are browser
entries, not Node or server entries. They need `window` and a DOM; importing the core in Node
without `window` fails with `TypeError: Cannot set properties of undefined (setting 'AuroraDocs')`.
Use `server/render.mjs` for DOM-free stored-HTML rendering in Node.

A page with several editors can create them in one call and reach the ones beyond the first with
`AuroraDocs.get(element)` (or `AuroraDocs.instances()`), or take them all at once from
`AuroraDocs.createAll()`. A second call on the same elements reuses their editors instead of
building a second one. Options can differ per element: pass an array by position or a function
`(element, index)`, and set `initOnVisible: true` to build the editors after the first only when
they scroll into view. `new AuroraDocs(target, options)` mounts only the first element its target
matches and warns when the selector names several, so use `create()` (or one constructor call per
element) when a class should cover the whole page. The
[worked example](docs/API.md#worked-example-one-class-several-editors) and
[examples/multiple-editors.html](examples/multiple-editors.html) show the whole pattern.

```js
await AuroraDocs.create('.editor', (element) => ({ label: element.dataset.title }));
const second = AuroraDocs.get('#second');
```

The package ships TypeScript declarations (`index.d.ts`) for the options, every documented
method, the built-in events and the plugin API. `npm run typecheck` compiles a fixture that
uses them.

Load the plugins you use after the core. See [Plugins](docs/PLUGIN-REFERENCE.md#plugins).

### Quick options

- **Ribbon:** `ribbon: true` turns the toolbar into a tabbed Office 2007-style ribbon: Home, Insert,
  Review, View and More, with large labelled buttons and a caption under each group. It requires
  `placement: 'top'` and takes precedence over `toolbarMenus` and `toolbarStyle`. Pass an object to
  declare exact tabs, a Quick Access Toolbar and a minimized start; `persistUI: true` remembers the tab,
  minimize, pin and theme. Groups move as whole units into a More flyout on narrow screens, and table
  commands appear on a contextual Table tab. Ctrl/Cmd+Shift+P opens the command palette. See
  [ribbon.html](examples/ribbon.html) and [ribbon layout](docs/API.md#ribbon-layout-quick-access-and-contextual-tabs).
  Alt shows KeyTips for tabs and commands, and the gear opens a user ribbon customizer for Quick Access
  and visible tabs; both are remembered with `persistUI`.
- **Flat toolbar:** commands are labelled groups with one divider between them, roving arrow-key
  navigation and `aria-keyshortcuts`. On narrow widths trailing commands fold into **More** rather than
  wrapping without limit (`toolbarOverflow: 'auto'`; `'wrap'` keeps every row). Right-click the bar or
  run **Customize toolbar** to reorder groups and hide commands; `persistUI: true` remembers it. See
  [toolbar order](docs/API.md#toolbar-order).
- **Selection tools:** a compact format bar follows a selection, on a touch screen and on a fine
  pointer, and table cells and links get their own caret tools on a fine pointer. `selectionToolbar`
  and `contextualTools` turn them off.
- **Phone and touch:** `mobileToolbar: 'auto'` moves the toolbar to a fixed bottom bar on phones; a
  floating **Format** action opens a bottom sheet for the current selection, with 44 px targets. See
  [mobile/touch](docs/API.md#ribbon-layout-quick-access-and-contextual-tabs).
- **Menu bar:** `toolbarMenus: true` groups the commands under Insert, Review, View and More. Add
  `toolbarStyle: 'text'` to show them as a text menu bar across the top, with underlined access keys
  (I, R, V and M, while the bar has focus). See [Grouped menus](docs/API.md#grouped-menus).
- **Side toolbar:** `placement: 'left'` or `'right'` keeps the toolbar beside the text. With
  `sideToolbar: 'collapsed'` it becomes a narrow rail with a **Tools** button that opens the full
  toolbar as a panel over the page, so the text does not move. See
  [collapsed-side-toolbar.html](examples/collapsed-side-toolbar.html).
- **Fullscreen:** a button on the bar, or F11.
- **Lock (view only):** `locked: true` hides the toolbar, stops editing, and leaves only Print and
  Full screen in the context menu. The lock is for viewers, not security. Code on the page can still
  change a locked editor with `setHTML()`, and `setLocked(false)` removes the lock. Protect saved
  content on the server.
- **Unsaved work:** `drafts: true` keeps a local copy while the writer types, so a reload or crash
  does not lose it; the next load offers Restore or Discard. `autosave` covers the server side. See
  [Draft recovery](docs/API.md#draft-recovery).

### Build and test

The install, environment and test commands are in the developer guide:
[Build and test](docs/DEVELOPING.md#build-and-test). None of it is needed to use the editor.

## Build

The core is split across many files in `js/` for reading. `npm run build` combines them into
`dist/`, which ships two scripts — one readable, one minified — and the minified stylesheet:

| File | What it is |
| --- | --- |
| `dist/auroradocs.js` | Every core file in `js/`, concatenated in load order. Readable. |
| `dist/auroradocs.esm.js` | The same core as a browser ES module (`export default` and `export { AuroraDocs }`); needs `window` and a DOM. |
| `dist/auroradocs.min.js` | The same core, minified, with `auroradocs.min.js.map`. |
| `dist/auroradocs.lite.js` | The core without table editing and column resizing, readable. |
| `dist/auroradocs.lite.min.js` | Its minified twin, with a source map. |
| `dist/auroradocs.full.js` | The core plus every plugin from `plugins/manifest.json` except the `example` demo, readable. |
| `dist/auroradocs.full.min.js` | Its minified twin, with a source map. |
| `dist/auroradocs.min.css` | `css/auroradocs.css`, minified, with `auroradocs.min.css.map`. |
| `dist/plugins/` | Readable and minified plugin scripts, lazy chunks, each plugin's CSS and content, `manifest.json` and `registry.json`. |
| `dist/icons/` | The final icon set: per-icon SVGs, `sprite.svg`, `names.json`, `inline.js` and `aliases.json`. |
| `dist/lang/` | The language files the editor loads from `langPath`. |

Load `auroradocs.min.css` and `auroradocs.min.js`, then any plugins you use from
`dist/plugins/<name>/` (or the readable source in `plugins/<name>/`). Plugins are never bundled:
they stay separate add-ons, and `plugins/<name>/` keeps each plugin's readable source, ES module
entry (a thin wrapper that imports the core module and the classic script; the two lazy-chunk
plugins keep their body inline for `import.meta.url`), demo page and content. `npm run build` writes each plugin's minified script under
`dist/plugins/` and mirrors its runtime files there: readable and minified scripts, lazy chunks,
CSS, content, `manifest.json` and `registry.json`; the JSON Schema files stay in `plugins/` because
no page fetches them. The final icons are in `dist/icons/`
and the language files in `dist/lang/`. Serve the contents of `dist/` from the site root to use the
build on its own. `plugins/manifest.json` lists every
plugin file, its plugin name and what must load before it. The Blocks picker is the `snippets`
plugin: its script is `plugins/snippets/aurora-snippets.js` and the block library it reads is
`plugins/blocks/content/` (`plugins/blocks/aurora-blocks.js` is the separate Block outlines toggle).
Each plugin also has a page with a live editor in the catalog (`plugins.html`), and
`require('auroradocs/plugins/search')` resolves its minified file. `docs/PLUGINS.md` is the guide to
the folders, the manifest and packaging. `js/aurora-demo.js` is the demo page's own setup, not part
of the editor, and is not bundled either.

The build steps (`npm run build` runs the first four plus the plugin ES module and icon generators):

| Step | What it does |
| --- | --- |
| `node build-sanitize.js` | Writes the sanitiser policy from `sanitizer/rules.json` into `js/aurora-sanitize.js` and `sanitizer/rules.php`. `--check` verifies they are current. |
| `node build-watermark-css.mjs` | Writes the watermark rules from `plugins/watermark/aurora-watermark.css` into `css/auroradocs.css` (scoped to `.aurora-editable`) and `js/aurora-extras.js` (print preview and print window). `--check` verifies they are current. |
| `node build-core.js` | Concatenates the core files into `dist/auroradocs.js`, with the built toast script from `../AuroraToasts/dist/`. It fails if a file in `js/` is neither bundled nor listed as excluded. |
| `node build-min.mjs` | Minifies into `auroradocs.min.js` and `auroradocs.min.css` (both with source maps), and removes superseded build files. It writes each plugin's minified script under `dist/plugins/` (`plugins/x/aurora-x.js` → `dist/plugins/x/aurora-x.min.js`), mirrors the readable scripts and plugin runtime assets there, removes old `plugins/**/*.min.js` copies from source folders, and copies `icons/` and `lang/` to `dist/`. `--check` compares without writing (CI runs it). |
| `node scripts/plugin-esm.mjs` | Writes each plugin's browser-only `aurora-<name>.esm.js` entry: a thin import of the core module and classic script, or the inline body for the two lazy-chunk plugins. `--check` compares without writing. |
| `node scripts/size-report.mjs` | Not part of `npm run build`: measures every published file and plugin against the budgets and rewrites the documented sizes (`--write`); `--check` is part of `npm run check`. See [Size budgets](docs/DEVELOPING.md#size-budgets). |
| `node scripts/docs-page-list.mjs` | Rewrites the page lists in this README and in `docs/DEVELOPING.md` from `DOC_PAGES` (`--write`, or `npm run docs:pages`); `--check` is part of `npm run check`. |

The toast project has its own build in `../AuroraToasts/` (`npm run build` there). AuroraDocs reads
its built script and stylesheet from `../AuroraToasts/dist/`; set `AURORA_TOASTS` to use another
folder. `build-min` copies the built toast stylesheet to `css/auroratoasts.min.css`, so the
unminified stylesheet works in the package and on a static host. `npm run toasts:export -- --out
public` copies the public toast files to `public/AuroraToasts/` for a static host's
`/AuroraToasts/` mount. The minifiers are esbuild for CSS and Terser for JavaScript, dev
dependencies: run `npm install` once. `npm run check` verifies the
generated sanitiser policy, every minified file, the builder page, the documented sizes, the size
budgets, the package contents and the API surface — everything that can drift without a browser.
It also measures the generated documentation's page payloads, request counts and HTML budgets, so
page weight fails the fast gate instead of waiting for the browser suite.

### Size budgets

Every limit, its recorded history and the tools that move one are in the developer guide:
[Size budgets](docs/DEVELOPING.md#size-budgets). `npm run sizes:check` is part of `npm run check`.

## Documentation

`npm run docs` builds GitHub Wiki pages in `wiki/`:
`Home.md` (this guide), `Features.md`, `Options-Reference.md`, `API-Reference.md`,
`Files-and-Sizes.md`, `Theming.md`, `Keyboard-Shortcuts.md`, `Recipes.md`,
`Plugins.md` (with a page per plugin), `Plugin-Guide.md`, `Plugin-Reference.md`,
`Build-a-CMS.md` (the CMS guide), `Run-a-CMS.md` (the run and publish jobs),
`Examples.md` (the gallery of the example pages), `Build-a-Bundle.md`, `Saving-and-Serving.md`,
`Framework-Integration.md`, `Compatibility.md`, `Troubleshooting.md`, `Accessibility-Testing.md`,
`Accessibility-Statement.md`, `Migrating-to-1.0.md`, `Translating.md`, `Quickstart-es.md`,
`Quickstart-ar.md`, `Changelog.md`, `Security-Notes.md`, `Security-Policy-and-Deployment.md`,
`Developing.md`, `Icons.md` (the full icon set), `Search.md`.

The `wiki/` folder holds `Home.md`, `_Sidebar.md`, `_Footer.md`, one Markdown page for every topic
below, a generated page for each plugin (`Plugin-<name>.md`), and copied images under `wiki/images/`.
Copy or push the folder to the GitHub wiki repository. Links to repository files and examples use
the GitHub address from `git remote origin`; pass `--repo <url>` or set `AD_REPO_URL` for another
address, and `--ref <branch>` for another branch.

Each plugin's live example is a standalone HTML page in `examples/plugins/<name>.html`. Run
`npm run serve` and open <http://127.0.0.1:8080/examples/plugins/index.html> to browse them in a
browser. The other example pages stay in `examples/`.

The older local HTML documentation site (the generated HTML pages in the project root) is still
available with `npm run docs:html` (or `npm run docs:build`) for the example pages and the browser
test suite; `npm run docs:origin -- <url>` builds that site with an origin.

`playground.html` is a separate local demo: 27 plugins, no backend, nothing saved. Open it with
`npm run serve` (<http://127.0.0.1:8080/playground.html>). It is not part of the documentation pages.

The editor's sanitiser policy — allowed tags, attributes, CSS properties, URL schemes, the YouTube
embed rule — has one source: [`sanitizer/rules.json`](sanitizer/rules.json). The browser sanitiser,
the server-side one in [`sanitizer/sanitize.php`](sanitizer/sanitize.php) and the Python 3 port in
[`sanitizer/sanitize.py`](sanitizer/sanitize.py) all come from it; `test/sanitize-corpus.mjs` and
`test/python-sanitize.mjs` check the same payloads across them.

### Printing and PDF

Every page prints on its own: the navigation, contents list, previous/next links and search box are
hidden, code blocks and tables are kept off page breaks, and links print as underlined text, so
**Print → Save as PDF** in the browser gives a clean copy of the page you are reading. The legacy
HTML documentation site is not a combined handbook, so a whole-set PDF means printing the pages you
need or the pages in reading order; the editor's own print and DOCX export are separate from
this ([Word and PDF](docs/PLUGIN-REFERENCE.md#word-documents-printing-and-pdf)).

## Examples

Every example is a complete page under [`examples/`](examples/). Each one shows the source its demo needs — the `create()` call with its options, the `AuroraFM` call, or the `<aurora-docs>` markup — under its setup heading (`examples/<name>.html#setup`), and ends with an **Options on this page** section: the editor and plugin options it sets, their defaults, and the functions it calls. The rendered [`examples.html`](examples.html) gallery repeats each page's setup source, lists the scripts and stylesheets the page loads, and has a copy button and a link to that anchor. The snippets compile, declare what they use, and are checked against the page's own calls, so a copied sample does not drift from the demo. `npm run serve` and open `index.html` for the same list with descriptions.

| Page | What it shows |
| --- | --- |
| [auto-hide-toolbar.html](examples/auto-hide-toolbar.html) | Show the toolbar on hover or focus, pin it open, and compare with an always-visible toolbar. |
| [blocks.html](examples/blocks.html) | Locked and inline snippets, CMS tags, and the `blocks()` and `insert()` API. |
| [codemirror.html](examples/codemirror.html) | Edit the HTML source with CodeMirror, and the textarea fallback. |
| [collapsed-side-toolbar.html](examples/collapsed-side-toolbar.html) | A left or right toolbar as a narrow Tools rail that opens the full bar as a panel. |
| [csp.html](examples/csp.html) | The editor on a page with a strict Content-Security-Policy, and the directives plugins need. |
| [dialog-engine.html](examples/dialog-engine.html) | AuroraBox dialogs beside the built-in native `<dialog>` engine. |
| [dialog-transitions.html](examples/dialog-transitions.html) | Choose and preview the open and close animations for dialogs. |
| [cms-form-styles.html](examples/cms-form-styles.html) | Let a CMS form stylesheet style dialog fields, and opt one dialog back into the editor's skin. |
| [drafts.html](examples/drafts.html) | Unsaved work is kept locally, offered back after a reload, and cleared by a save. |
| [multiple-editors.html](examples/multiple-editors.html) | One class selector mounting an editor in every match, options per element, and the registry calls. |
| [render.html](examples/render.html) | Saved HTML rendered read-only through the sanitiser, with no editor chrome. |
| [ribbon.html](examples/ribbon.html) | The toolbar as a tabbed Office 2007-style ribbon with large labelled buttons. |
| [docx.html](examples/docx.html) | Import and export Word documents, and print to PDF. |
| [collab.html](examples/collab.html) | Two editors in one room exchanging patches, presence and carets. |
| [fm-dialog.html](examples/fm-dialog.html) | The standalone AuroraFM file manager opened from a native dialog. |
| [fm-embed.html](examples/fm-embed.html) | The standalone AuroraFM file manager mounted inside a page. |
| [google-fonts.html](examples/google-fonts.html) | The searchable font picker and external font loading. |
| [image-resize.html](examples/image-resize.html) | Resize with proportions locked, rotate in steps, and the resize/rotate API. |
| [image-slots.html](examples/image-slots.html) | Clickable picture slots that a snippet or template can mark. |
| [markdown-reference-de.html](examples/markdown-reference-de.html) | A German Markdown syntax reference with `lang: 'de'` and the text menu bar. |
| [new-features.html](examples/new-features.html) | Link suggestions, alt-text prompts, footnotes, link and accessibility checks, text direction, and server mentions. |
| [new-plugins.html](examples/new-plugins.html) | Table of contents, revisions, comments, limits, spell-check, theme, code language, table cells, and slash commands. |
| [office-paste.html](examples/office-paste.html) | Word and Google Docs paste conversion, and dropping images into the editor. |
| [page-theme.html](examples/page-theme.html) | An editor with `theme: 'auto'` follows `data-theme` on the page live; a fixed-theme editor ignores it. |
| [revisions-server.html](examples/revisions-server.html) | The revisions plugin with server storage (needs PHP and a database). |
| [save-php/](examples/save-php/) | A complete PHP save and load endpoint that sanitises on the server, with a demo page and atomic file storage. |
| [collab-endpoint/](examples/collab-endpoint/) | A dependency-free Node WebSocket relay for the collaboration plugin, with Origin, token and size checks. |
| [seo.html](examples/seo.html) | Inline severity marks for headings, alt text, link text and length. |
| [spreadsheet-map.html](examples/spreadsheet-map.html) | Insert a spreadsheet grid as a table, and place an OpenStreetMap location. |
| [tables.html](examples/tables.html) | Insert and change rows, columns and merged cells, set a column width, and drag a header edge to resize. |
| [templates.html](examples/templates.html) | Thumbnail template picker, placeholder fields and the `list()` and `open()` API. |
| [track-changes.html](examples/track-changes.html) | Record typed and deleted text as insertions and deletions, then accept or reject them. |

`npm run docs` renders the same list at `examples.html` in the project root; open it through Apache
like the rest of the documentation.

## Options

Every option has a default. Pass only what you change.

| Option | Default | Purpose |
|---|---|---|
| `id` | `'aurora-N'` | Identifier sent with a save, and used for the editor's namespace and draft key. When it is not set, the container's own `id` is used where there is one, so a reload finds the same draft. |
| `lang` | `'en'` | Loads `<langPath><lang>.json`, once per `langPath` + `lang` for the whole page. The English strings are built in, so the editor still works without the file. |
| `langPath` | `'lang/'` | Folder of language files. |
| `direction` | `null` | Interface and document direction: `'ltr'`, `'rtl'` or `'auto'`. `null` follows `lang`: right-to-left languages (`ar`, `he`, `fa`, `ur`, and base tags such as `ar-EG`) get `'rtl'`; an explicit value wins. The direction is set on the editor root and copied to dialogs, menus and popups. |
| `strings` | `null` | Inline string overrides, `{ key: 'text' }`. |
| `theme` | `'light'` | `'light'`, `'dark'`, `'hc'` (high contrast: black on white) or `'custom'`. `'auto'` follows `data-theme` on `<body>` (empty or missing is light) and keeps following it live; `setTheme()` with a name opts out again. |
| `styles` | `null` | CSS variables for the custom theme, for example `{'--aurora-accent': '#0a0'}`. |
| `placement` | `'top'` | Toolbar position: `'top'`, `'bottom'`, `'left'` or `'right'`. |
| `autoHideToolbar` | `false` | Hide the toolbar until the editor is focused or hovered. A pin button at the end of the bar keeps it open; the pin is part of the toolbar, not the saved content. |
| `sideToolbar` | `'expanded'` | Left or right toolbar only: `'expanded'` shows every button beside the text; `'collapsed'` shows a narrow rail with a **Tools** button that opens the full toolbar as a panel over the page. Ignored for top and bottom toolbars. |
| `toolbar` | `null` | Exact order of the flat toolbar. Nested arrays are groups, separated by a divider: `[['save'], ['bold', 'italic']]`. Strings at the top level share one group. Unknown, hidden, contextual, disabled and repeated commands are skipped; `[]` shows no buttons. Takes precedence over `toolbarMenus`; the ribbon keeps its own tabs. Full details in [the options reference](docs/OPTIONS.md#toolbar-and-interface). |
| `toolbarMenus` | `false` | Group related commands under dropdowns: **Insert** (link, image, video, audio, map, table, and so on), **Review** (track changes, revisions, comments, spell-check, link and accessibility checks), **View** (full screen, read-only, theme, block outlines) and **More** (print, Markdown, SEO, Google Fonts, help, about). A menu is only created when the editor has at least one of its commands, so a bare editor shows Insert, View and More and **Review** appears with the first review plugin. Plugins join **More** when their command group is `plugin`, and Insert and More also absorb Page break, Code language, Cell style and Save, so the bar itself keeps text-level actions plus the one-click Code view, Fullscreen, Find and Table of contents buttons. Off: a flat bar of every command. Each grouped command keeps its shortcut and API. |
| `ribbon` | `false` | Office 2007-style tabbed toolbar: **Home**, **Insert**, **Review**, **View** and **More**, with large icon-and-label buttons and a caption under each group. The tabs use the same member lists as `toolbarMenus`, so Review appears with the first review plugin, and every command, shortcut and API method still works. Left and Right (and Home/End) move between tabs; the open tab survives toolbar rebuilds. `true`, or `{ tabs, quickAccess, minimized, autoMinimize }` for an exact declarative layout. Groups move into a More flyout when the panel is narrow; commands with `contextual: 'table'`, `'image'` or `'link'` appear on a contextual tab, which activates as the caret enters that content and hands control back to the previous tab when it leaves. Alt reveals KeyTips; the gear opens user customization. `autoMinimize` collapses the panels on a phone-width first render. Requires `placement: 'top'`; a side or bottom toolbar keeps the flat bar. Ignored: `toolbarMenus` and `toolbarStyle` when the ribbon is active. |
| `persistUI` | `false` | Remember the active ribbon tab, minimized state, pinned toolbar, theme, Quick Access list, hidden ribbon tabs and flat-toolbar layout in local storage under `aurora-docs:ui:<id>`. `getUIState()` / `setUIState()` expose the same shape. |
| `charStoragePrefix` | `'auroradocs'` | Prefix for the emoji picker's skin-tone and recent-character local-storage keys (`<prefix>.emoji-tone` and `<prefix>.recent-chars`). Set a different prefix per editor to keep those lists separate. Set `''`, `false` or `null` to keep the tone and recent list in memory only and write no storage keys. |
| `mobileToolbar` | `'top'` | `'auto'` moves a top or bottom toolbar to a fixed bottom bar on phone widths; `'bottom'` forces it and `'top'` keeps it. |
| `touchSelection` | `true` on coarse pointers | Show a floating **Format** action above a touch selection; it opens a full-width bottom-sheet menu. Set `false` for the normal context menu only. Phone bars respect safe-area insets. |
| `toasts` | `false` | Show `notify()` messages as corner toasts in the Toastr style instead of in the status bar. `true`, or `{ position: 'bottom-right', max: 4, timeOut: 4000, compact, newestAtEdge, history, labels, closeLabel, container, hub, onShow, onClose }`. `position` is `'top-right'` (the default), `'bottom-right'`, `'top-left'` or `'bottom-left'`; `max` counts the cards in one corner, stops at 6 and takes the oldest card of the editor that holds the most there; `timeOut` is a number or `{ ok, info, warning, error }` and errors stay until closed by default; `compact` uses the small two-row card; `newestAtEdge` puts each new card at the corner edge; `container` puts the stacks in an element, selector, function or shadow root instead of the body (a removed container or shadow host drops its cards, stacks and live regions); `onShow(card)` and `onClose(card, reason)` run when a card enters or leaves; `history` keeps that many recent cards (`toastHistory()`, `replayToast(index)`, `clearToastHistory()`) as plain copies without callbacks, and `labels`/`closeLabel` localise built-in text and counts; `hub` shares a named manager across editors and releases on destroy or change; each card keeps its editor's theme; the countdown stops while the tab is hidden, while a card is hovered or focused, and while a dialog is open, and `pauseToasts()`/`resumeToasts()` hold or release the cards; `configureToasts()` applies option changes to live cards; an action, Close or Escape returns focus; on a short screen each corner gets half the page and scrolls; at a phone width the second stack on an edge moves below the first; a repeat of the same message is one card with a count and no second announcement, and a `tag` turns its card, action and timeout into the new message; `notify()` takes an optional `action` (`{ label, onClick, href, target, rel }`) button or safe link, or a list, plus optional per-card `{ position, compact, dismissible, pinned, priority }`, returns the card, and `closeToast(tag or card)` or `clearToasts()` drops cards; `runWithToast(work, options)` runs a promise with a loading card and then a success or error card; pinned cards stay out of cap trimming and low-priority cards go first; a focused card pauses its timer and a focused or pinned card is never dropped by a cap; errors are spoken as an alert while normal messages stay polite; a shared corner keeps the smallest `max`; the option's `timeOut` grows with a long message and a timed card shows a countdown line that pauses with the timer; a printed page shows no cards; `destroy()` takes the cards and the stack, and the last editor with toasts takes the live regions. Message line breaks are kept, stacks respect safe-area insets and the visual viewport above an on-screen keyboard, and custom theme toast variables style the cards. The cards come from the standalone `AuroraToasts` project, which also ships minified files and a Toastr facade, so the page needs no jQuery and no extra file. |
| `selectionToolbar` | `true` | Show a small floating format bar above a non-collapsed selection, on a touch screen or a fine pointer. |
| `contextualTools` | `true` | Show a small table or link toolbar above the caret while it is inside one. |
| `toolbarOverflow` | `'auto'` | Fold trailing flat-bar commands into a **More** menu when the bar would wrap too far on a narrow editor. `'wrap'` keeps every button on wrapped rows. |
| `toolbarStyle` | `'icons'` | With `toolbarMenus`: `'icons'` shows each menu as an icon button; `'text'` shows the four menus as a text menu bar across the top of the toolbar. Each menu has its icon and an underlined letter: I (Insert), R (Review), V (View), M (More). With the bar focused, the letter opens its menu, and Left and Right move between menus. After the menus the bar keeps the text-level commands (history, paragraph type, font and size, inline formatting, colours, lists, indentation, alignment, quote, text direction) and the one-click Code view, Fullscreen, Find and Table of contents buttons. Ignored when `toolbarMenus` is off. |
| `locked` | `false` | View only. The editing area cannot be edited, the toolbar is hidden and cannot be shown (not by hover, focus or the pin), and the context menu offers only **Print** and **Full screen**. Shortcuts that edit are refused. Print and full screen still work. Set at init, or change it with `setLocked()`. |
| `markup` | `'html'` | The document language. `'html'` is the rich HTML editor; `'plain'` turns the formatting, insert, table, list, alignment, code-block and source-view commands off, and also any command that has not opted in with `plainSafe: true` (plugin commands included), and writes one paragraph per line of text; `'email'` keeps the rich editor but writes newsletter-safe markup (inline styles only, no classes, ids, `srcset`, `sizes` or `data-*`, no `<picture>`, video, audio or iframe — a removed player becomes a link to its URL, or its poster image linked there, with relative addresses made absolute). `features` can turn one command back on, `setMarkup()` switches at run time (cancellable through `confirmMarkup` or `onMarkupChange`), and `AuroraDocs.formatMarkup(html, mode)` converts stored HTML without an editor. |
| `markupLinkTypes` | `null` | Link types each profile can carry. `null` uses the built-in policy (HTML `web`, `email`, `tel`, `sms`; email `web`, `email`; plain none); an object such as `{ email: ['web', 'email', 'tel'] }` is merged over it. |
| `autolink` | `true` | Turn a pasted or typed URL, email address or phone number into a typed link. `false` keeps pasted text literal. |
| `features` | `{}` | Turn toolbar commands on or off, for example `{ strike: false, video: false }`. All are on by default except `alignLeft`, `alignCenter` and `alignRight`: alignment is in the Justify dropdown, so those three are off. Turn them on with `{ alignLeft: true }` if you want separate buttons. |
| `shortcuts` | `{ enabled: true, keys: {} }` | Keyboard shortcuts. Override a key with `keys: { bold: 'Mod+Alt+B' }`. |
| `colors` | 16 swatches | Palette for the colour pickers. |
| `fonts` | 7 fonts | `[{ name, family }]` for the font menu. |
| `externalFonts` | `[]` | Extra fonts for the menu: `[{ name, family, href }]`. `href` is a stylesheet URL (for example Google Fonts or a self-hosted `@font-face` file). It loads before the editor is built, and a font that fails to load is skipped. |
| `fontSizes` | `[10, 12, 14, 16, 18, 24, 32]` | Sizes offered in the size menu. |
| `fontUnits` | `['px', 'pt', 'em', 'rem', '%']` | Units offered for font sizes. |
| `blockTypes` | `['p', 'h1', 'h2', 'h3', 'blockquote', 'pre']` | Block styles in the paragraph menu. |
| `classes` | `[]` | Classes for the class plugin's context menu. |
| `links` | `[]` | `[{ label, url }]` shown in the link dialog. |
| `icons` | `{}` | Override icons by name. |
| `iconPath` | `'icons/'` | Folder of SVG icons; at its default it follows the editor script's own folder, so a CDN or `node_modules` import finds the package's `icons/`. |
| `iconSprite` | `null` | `null` loads the generated `sprite.svg`, one request for the whole set; `false` loads one file per icon. |
| `iconPreloadMs` | `2000` | `ready()` waits at most this long for the first bar's icons, then fills them in when they arrive. |
| `iconPrefetch` | `true` | Warm the icons of commands the current bar does not draw, after the first click or key press in the editor and while the page is idle. |
| `iconPrefetchMax` | `24` | How many of those icons to warm. |
| `placeholder` | `''` | Text shown in an empty editor. |
| `label` | `null` | Accessible name for this editor's group; defaults to the container's `aria-label` or `aria-labelledby`. |
| `initOnVisible` | `false` | `create()` only: build this editor when it first scrolls into view. The first editor in a call is always built now. |
| `minHeight` | `'200px'` | Minimum height of the editing area. |
| `maxHeight` | `null` | Maximum height. Set it to scroll, for example `'60vh'`. |
| `initialContent` | `null` | HTML to use instead of the container's HTML. |
| `sanitize` | `{}` | Overrides for the sanitiser's allowlist. See `aurora-sanitize.js`. |
| `warnSanitizeLoss` | `false` | Opt-in: report content dropped by the sanitiser on load, `setHTML`, `save` and `sanitize()`. Emits `sanitizeloss` with `{ source, report }` and shows a notice. |
| `codeView` | `{ codeMirror: false, ... }` | Source view. Set `codeMirror: true` to use CodeMirror, with `codeMirrorSrc` and `codeMirrorCss`. |
| `contextMenu` | `true` | Right-click menu on or off. The menu shows only the items for the element clicked: an image, link, video or audio menu has its own items and no text formatting; a text click shows the font, colour and clear-formatting controls, and a table cell shows the table items. |
| `history` | `100` | Number of undo steps kept. |
| `save` | `{ url: null, method: 'POST', field: 'content', submitBy: 'ajax', onSave: null }` | `url`: endpoint for AJAX saves (`null` resolves with the HTML). `method`: HTTP method. `field`: form-data key and form field name (default `content`). `submitBy`: `'ajax'` or `'button'`; button mode writes the sanitised HTML into the enclosing form's field, validates, carries the clicked submitter and submits. `onSave`: `function(html, editor)` after success. [Full save options](docs/OPTIONS.md#save-object). |
| `autosave` | `null` | `null` is off. `true` or `{ interval }` saves changed content every `interval` ms (default `30000`) through `save()`, so it needs `save.url`; ignored in button mode. A failed save is retried with a growing delay, up to five minutes. |
| `drafts` | `null` | `null` is off. `true` or `{ storage, key, interval, restore, maxBytes }` keeps unsaved content locally. `storage`: `'local'` (default) or `'session'`; `key`: storage key; `interval`: debounce in ms (default `800`); `restore`: `'prompt'` (default), `'auto'` or `false`; `maxBytes`: largest draft (default 2 MB). A successful save clears it. [Full draft options](docs/OPTIONS.md#drafts-object). |
| `warnUnsaved` | `false` | Warn before leaving the page with unsaved changes. |
| `confirmMarkup` | `false` | Ask before a `setMarkup()` switch that discards formatting: `true` for a native confirm, `'dialog'` for the editor's own dialog (use `requestMarkup()`). |
| `onMarkupChange` | `null` | `function(change, editor)` before that switch, with what would be lost; return `false` to cancel. |
| `print` | `null` | Page setup for `print()` and `printPreview()`: `{ pageSize, margin, header, footer, pageNumbers, pageNumberFormat, pageNumberStart, firstPage, evenPage, author }`. `margin` is a CSS string or `{ top, right, bottom, left }`; `header` and `footer` are text or `{ left, center, right }` and replace `{title}`, `{date}`, `{url}` and `{author}`. `firstPage` and `evenPage` override the header, footer or page number. With no header, footer or page numbers, `pageSize: 'auto'` keeps the browser default; when the paginator creates page boxes, `'auto'` uses A4 because browsers do not expose their default paper size. |
| `title` | `null` | Document title for print headers, PDF metadata and PDF bookmarks; falls back to `id`. |
| `dialog` | `{ engine: 'auto', openTransition: 'fade-zoom', closeTransition: 'fade-zoom', duration: 180 }` | Dialog engine and animations. `engine`: `'auto'` runs dialogs in AuroraBox when it is loaded and in the native `<dialog>` otherwise; `'aurorabox'` and `'native'` force one. Transitions: `fade-zoom`, `fade`, `zoom`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `flip`, `drop`, `none`; an unknown name falls back to `fade-zoom`. `duration` is in milliseconds. |
| `fileManager` | `{ url: null, options: {} }` | AuroraFM endpoint and options. `url: null` leaves AuroraFM's own default (`fm.php` beside the page); the demo passes `'vendor/fm.php'`. `options` is passed to AuroraFM as-is — see its `fm.d.ts`. |
| `plugins` | `[]` | Plugin names or plugin objects for this editor. Load the plugin files first, or use `AuroraDocs.loadPlugins()`. |
| `lazyPlugins` | `[]` | Plugin names whose scripts should load after the editor is running. `editor.loadPlugins()` does the same on demand. |
| `pluginOptions` | `{}` | Per-plugin options keyed by plugin name, for example `{ mention: { users: [...] } }`. |
| `search` | `{ enabled: true }` | Built-in find and replace with whole-word, regular-expression and selection-only options. `enabled: false` hides the Find button and disables Ctrl+F and Ctrl+H. |
| `smartTypography` | `false` | Convert straight quotes, `--`/`---` dashes and `...` to typographic characters while typing, outside code. `true`, or `{ quotes, dashes, ellipsis }` to choose rules. |
| `wordcount` | `{ enabled: true, chars: true, selection: true, onCount: null }` | Built-in word and character counter in the status bar. |
| `imageResize` | `{ enabled: true, minSize: 24, step: 15 }` | Built-in resize-and-rotate overlay, shown when an image is clicked. |
| `imageSlots` | `{ enabled: true, onPick: null }` | Built-in replaceable image slots (`data-aurora-slot`). |
| `altPrompt` | `{ enabled: true, fileName: true }` | Built-in alt-text prompt for images without a description. |
| `onReady`, `onChange`, `onFocus`, `onBlur` | `null` | `function(editor)` callbacks for the same moments as the events, each called with the editor as `this` as well. |
| `onSave` | `null` | `function(html, editor)` after each save. |


### CodeMirror source view

By default the source view is a plain textarea. To get CodeMirror, load it from a CDN or your own copy and turn it on:

```js
AuroraDocs.create('#editor', {
  codeView: {
    codeMirror: true,
    codeMirrorSrc: 'https://cdn.jsdelivr.net/npm/codemirror@5.65.16/lib/codemirror.js',
    codeMirrorCss: 'https://cdn.jsdelivr.net/npm/codemirror@5.65.16/lib/codemirror.css',
    mode: 'htmlmixed'
  }
});
```

CodeMirror loads the first time the source view opens. If it cannot load, the editor keeps the textarea and logs a warning. Opening the source view does not mark the document dirty; only edits made in the source view do. See `examples/codemirror.html`.

Set `codeView.mode` to any of these: `htmlmixed` (the default), `xml`, `javascript`, `css`, `markdown`, `python`, `sql`, `clike`, `php`. Each one loads the files it needs, in order (PHP loads HTML, JavaScript, CSS, C-like and PHP). An unlisted mode logs a warning and stays plain text; add it to `MODE_DEPS` in `js/aurora-ui.js` to support it.

The token colours are CSS variables on `.aurora`: `--aurora-cm-tag`, `--aurora-cm-attr`, `--aurora-cm-string`, `--aurora-cm-bracket`, `--aurora-cm-comment`, `--aurora-cm-gutter` and `--aurora-cm-rule`. Set them through `styles` to theme the source view.

The CodeMirror area fills the code view. Long lines wrap onto more rows, and the editor never shows a horizontal scrollbar. The sizing is set in `css/auroradocs.css` (the `.aurora-cm-host` rules), so change it there if your page needs a different height. The height limits are `--aurora-min-height` and `--aurora-max-height`.

### Page theme and high contrast

The page can choose the theme for its editors with `data-theme` on `<body>`: an empty value
(the default) is light, `"dark"` is the dark theme and `"hc"` is the high-contrast theme
(pure black on white with hard borders):

```html
<body data-theme="dark">
```

Editors pick this up in two ways:

- `theme: 'auto'` in the options resolves the attribute at init and follows it live while
  the page runs (a MutationObserver on `<body>`; `destroy()` disconnects it). A later
  `editor.setTheme('light'|'dark'|'hc')` opts that editor out of following.
- An editor created without `theme: 'auto'` keeps its own theme and ignores the attribute.

`AuroraDocs.pageTheme()` returns the resolved page theme (`'light'`, `'dark'` or `'hc'`),
and `editor.themeName()` the theme class the editor is showing now. The theme picker in the
View menu also offers High contrast. Dialogs, popovers and the context menu follow the
editor's theme.

## Dialog engine

Every demo page (index.html and the examples) loads AuroraBox from `vendor/` (`aurorabox.min.js`
plus `aurorabox.min.css`), so their dialogs use AuroraBox by default; drop the two tags and the
same pages fall back to the native engine with no other change.

With `vendor/aurorabox.min.js` (+ its stylesheet) on the page, every editor dialog opens in
AuroraBox's inline panel: the editor builds its usual dialog markup, AuroraBox hosts it in the
top layer with its own focus trap, Esc handling and backdrop. Without AuroraBox the editor falls
back automatically to its built-in native `<dialog>` engine — the same markup, animations and
behaviour, so pages work with or without AuroraBox loaded. `dialog: { engine: 'native' }` keeps
the built-in engine even when AuroraBox is present (useful when a plugin stacks dialogs), and
`engine: 'aurorabox'` requires it.

The AuroraBox engine keeps `openTransition` (the panel's close animation comes from AuroraBox),
suppresses AuroraBox's deep-link hash (the editor restores the page's own hash after a dialog
closes), and returns focus to the editor. AuroraBox hosts one dialog at a time; when a dialog is
already open and a second one is needed, the editor opens the second one as a native `<dialog>`
stacked above the AuroraBox session (this is how the file manager opens from the image dialog).

Set the editor default in `dialog`, or override it for one dialog in `openModal`:

```js
AuroraDocs.create('#editor', {
  dialog: { openTransition: 'slide-up', closeTransition: 'fade', duration: 240 }
});

editor.openModal('link', { dialog: { openTransition: 'flip' } });
```

`editor.dialogTransitions()` returns the list of names. Reduced-motion settings turn all dialog animations off.

`examples/dialog-transitions.html` lets you pick each transition and duration, see the matching
options snippet, and open a link, table or help dialog to try them.

`examples/dialog-engine.html` shows both engines side by side on one page (with AuroraBox
loaded): the AuroraBox panel for `engine: 'auto'`, the built-in native `<dialog>` for
`engine: 'native'`, and the per-call override that switches engine for a single dialog.

## Auto-hide toolbar

Set `autoHideToolbar: true` to keep the toolbar out of the way. At rest only a thin bar with the pin
button shows. The full toolbar appears when the pointer moves over the editor or the editor has focus,
and hides again when both leave. Clicking the pin keeps the toolbar open, and clicking it again releases
it. The pin's state is kept on the editor, so it survives toolbar rebuilds.

Try it in [examples/auto-hide-toolbar.html](examples/auto-hide-toolbar.html), which shows an auto-hide
editor beside an always-visible one, with buttons to pin, unpin and show the toolbar from code.


## Saving and sanitising

The editor sanitises content in the browser, on load and before a save. That protects the page
the editor runs in, not your server: **sanitising saved HTML on the backend is up to you**, in PHP,
Node or whatever receives it. See [Security](docs/API.md#security), [the security policy and deployment checklist](SECURITY.md) and `SECURITY-NOTES.md`.

Two working reference endpoints show the server side:

- `filemanager/save.php` — PHP. `require`s `sanitizer/sanitize.php` and stores the cleaned HTML.
- `examples/save-endpoint/server.mjs` — Node. Runs the same browser sanitiser in jsdom, so both
  sides share one policy (`sanitizer/rules.json`). It needs `jsdom`, which `npm install` adds here;
  in your own project run `npm install jsdom` before copying the file.

Both are posted the payloads that used to bypass the demo's regex step, by
`test/save-endpoints.mjs`. Copy one, replace the write with your storage, and keep the sanitising.
For a fuller starting point, [examples/production-backend/](examples/production-backend/) has Node
and PHP servers with session login, per-document ownership checks, CSRF tokens, rate limits,
private storage, uploads and the shared security headers; it is still an example with fixture
accounts.

To see what the sanitiser drops without changing the default return value, use
`AuroraDocs.sanitizeReport(html)` in the browser, `sanitizeReport()` in `server/render.mjs` or
`aurora_sanitize_html_report()` in PHP. Each returns `{ html, report }`, where `report` carries the
policy version and hash, counts and one reason per dropped item. Set `warnSanitizeLoss: true` on
an editor to show an opt-in warning and emit `sanitizeloss` when load, save or `sanitize()` drops
content. Saved sidecars record `policyVersion` and `policyHash`;
`node scripts/sanitize-migrate.mjs --check|--write <dir>` finds and updates saved documents that
were cleaned by an older policy.

Before launch, run `node scripts/security-preflight.mjs --base https://your.site/` to check the
live headers, CSP, cookie flags, demo gates, traversal blocking, upload response types and endpoint
body caps. `node scripts/endpoint-contract.mjs --base https://your.site/ --save-url /api/save`
checks a host's save, revisions and forms routes against this contract. Server code that fetches a
user-supplied address can use `server/safe-fetch.mjs` or `server/safe-fetch.php` for an allowlist,
private-address blocking, redirect revalidation and response caps.

[Saving and serving](docs/SAVE-ENDPOINTS.md) has the request contract, both endpoints in full,
the content the sanitiser removes and the deployment checklist (body limits, id allow-list, where
to write, how to serve). [SECURITY.md](SECURITY.md) collects the reporting policy and the full
before-launch deployment checklist. [docs/CMS.md](docs/CMS.md) covers metadata validation and
encoding for `cms.*` fields.

## Content Security Policy

The editor's own interface writes styles through CSSOM, which CSP does not police, so it starts
and runs under a policy without `'unsafe-inline'` for styles (`test/csp.mjs` checks this). Every
page needs this base policy; add only the sources the plugins loaded on that page declare:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
  img-src 'self' data:; media-src 'self'; frame-src 'self' https://www.youtube.com;
  connect-src 'self'; object-src 'none'; base-uri 'none'
```

| Directive | Needed for |
|---|---|
| `script-src 'self'` | The core and the plugins. No inline script is generated. |
| `style-src 'self' 'unsafe-inline'` | Saved `style="…"` attributes, which the sanitiser keeps, and the print and preview document's inline stylesheet. Add it when your writers paste styled HTML or you use print preview. |
| `img-src 'self' data:` | Dropped and pasted images are `data:` URLs until they are uploaded. |
| `frame-src 'self' https://www.youtube.com` | YouTube embeds that arrive from pasted content or the file manager. |
| `connect-src 'self'` | Same-origin plugin reads and the link checker's default. The map plugin also needs `https://nominatim.openstreetmap.org`; the link checker needs the hosts it checks. |

Each entry in [`plugins/manifest.json`](plugins/manifest.json) records the extra sources it needs in
its `csp` field. The generated table is in the [plugin reference](docs/PLUGIN-REFERENCE.md#plugin-content-security-policy),
and `node scripts/plugin-csp.mjs --check` keeps that table and `examples/csp.html` in step with the
manifest. For example, the map plugin adds `img-src https://tile.openstreetmap.org` and
`connect-src https://nominatim.openstreetmap.org`; Google Fonts adds `style-src https://fonts.googleapis.com`
and `font-src https://fonts.gstatic.com`; the collaboration plugin adds `ws:` and `wss:` to
`connect-src`. When the page also enforces Trusted Types, add
`require-trusted-types-for 'script'; trusted-types auroradocs`.

`examples/csp.html` is a page served under a policy built from that metadata; `test/csp.mjs` and
`test/plugin-csp.mjs` serve the policies with real headers and fail on any
`securitypolicyviolation`. `test/plugin-csp-drift.mjs` loads every manifest plugin and module demo
under the policy built from its own `csp` field, captures CSP violations and network requests, and
fails on an undeclared host or scheme.

When a page enforces Trusted Types, the `auroradocs` policy allows `createHTML` for HTML writes and
`createScriptURL` for lazy plugin chunks. `test/trusted-types-full.mjs` runs the main editing,
save, preview, print, plugin and restore paths under `require-trusted-types-for 'script'` and
`trusted-types auroradocs`.

## Translations

`lang/_template.json` is the English key set with a note for translators. Copy it to
`lang/<code>.json`, translate the values and keep the keys. Plugin strings can be translated in
the same file; a language file wins over a plugin's own table. Missing keys fall back to English.
English, German, Spanish (`lang/es.json`) and Arabic (`lang/ar.json`) ship with the editor. The
`direction` option follows `lang` by default, so Arabic and other right-to-left languages set
`dir="rtl"` on the editor, dialogs and panels; set `direction: 'ltr'` or `'rtl'` to override it.
See [docs/TRANSLATING.md](docs/TRANSLATING.md), the Spanish and Arabic quick starts
(`quickstart-es.html`, `quickstart-ar.html`), `test/i18n-keys.mjs` and `test/lang-template.mjs`.

## Releasing

```bash
npm run release -- 1.1.0 --dry-run   # show every file that would change
npm run release -- 1.1.0             # bump, rebuild dist/, run the packaging checks
npm test
```

The helper updates `package.json`, `package-lock.json`, `VERSION`, `js/auroradocs.js`, `README.md` and
`CHANGELOG.md`, then rebuilds and verifies. It never commits, tags or publishes.

`.github/workflows/release.yml` publishes on a `v*` tag with npm provenance; the tag must match
`package.json`. It verifies the committed `dist/` against the sources, packs the tarball and
compares its contents with the checkout *before* publishing (by SHA-256, so a same-size rewrite is
caught), then repeats the comparison against the registry's tarball afterwards.

`.github/workflows/tests.yml` builds and checks once, shares that build with the browser matrix and
caches Playwright's browsers under the version installed from `package.json`. Chromium runs on every
pull request; Firefox and WebKit on merges to the default branch and on a `cross-browser` label
(`scripts/browsers.mjs` decides, and is tested); a documentation-only change renders the pages in
one browser instead — `finish`, the check to require, is green on every path. Chromium keeps each
check's duration and outcome as artifacts, so the next run names the checks that got slower and the
ones that failed in more than one of the last few runs. On a merge to the default branch `finish`
also checks that the scheduled workflows still run: GitHub disables a schedule after 60 days of
inactivity, silently. `.github/dependabot.yml` keeps the pins current.
`release.yml` and `tests.yml` only run once the project is in a git repository.

## Licence

MIT. See [LICENSE](LICENSE).

## Upgrading

What changed for 1.0 — Trusted Types, print setup, the extra DOCX parts, collaboration conflicts,
offline encryption, the math plugin, server rendering and the web component — is in
[docs/MIGRATING.md](docs/MIGRATING.md).

## Reference

The full reference is in [docs/API.md](docs/API.md):

- [Public methods](docs/API.md#public-methods) — content, saving, formatting, tables, modals, lifecycle
- [Keyboard shortcuts](docs/SHORTCUTS.md), [theming](docs/THEMING.md) and [troubleshooting](docs/TROUBLESHOOTING.md)
- [Events](docs/API.md#events) and [Commands](docs/API.md#commands), with [grouped menus](docs/API.md#grouped-menus)
- [Plugins](docs/PLUGIN-REFERENCE.md#plugins) — every shipped plugin, its options and its API
- [File manager (AuroraFM)](docs/API.md#file-manager-aurorafm)
- [Files and sizes](docs/FILES.md), [Security](docs/API.md#security), [Browser support](docs/API.md#browser-support)
- [Compatibility](docs/COMPATIBILITY.md) and the [accessibility statement](docs/A11Y-STATEMENT.md)
