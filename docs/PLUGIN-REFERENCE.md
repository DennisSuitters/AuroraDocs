# AuroraDocs — Plugin reference

The options, methods and behaviour of every shipped plugin, and what a plugin author needs. The
catalog with live demos is [Plugins](../plugins.html); folders, the manifest and packaging are the
[plugin guide](PLUGINS.md); the rest of the editor's API is in [API.md](API.md).

It also owns the sections for the optional plugins that used to sit in the API reference: Word and
PDF, collaboration, and the document outline with offline drafts. Their old `api.html` bookmarks
still resolve.

Where to look: [the shipped plugins](#shipped-plugins) lists every file and what it does; each
plugin's own section below covers its options and API; [writing a plugin](#writing-a-plugin) is for
authors; [revision diff](#revision-diff) and
[phones and small screens](#phones-and-small-screens) cover the cross-cutting pieces.

## Plugin Content Security Policy

The base policy and each plugin's additional sources are recorded in `plugins/manifest.json`.
Pages that use a plugin add only the sources its row lists to the policy from the guide.

<!-- plugin-csp:start -->
The table below is generated from the `csp` and `permissions` fields in `plugins/manifest.json`.
An entry with **None** needs no sources beyond the base policy; permission columns list the
capabilities the entry declares, checked by `scripts/plugin-permissions.mjs`. Add the listed
sources to a page's policy only when that plugin is loaded. Run `node scripts/plugin-csp.mjs`
after changing the manifest; `node scripts/plugin-csp.mjs --check` fails when this table or
`examples/csp.html` is out of date.

| Entry | Kind | Additional CSP sources | Permissions |
| --- | --- | --- | --- |
| `markdown-core` | module | None | None |
| `forms-runtime` | module | None | network `'self'` |
| `content-index` | module | None | network `'self'` |
| `spreadsheet-paste` | plugin | None | None |
| `office-paste` | plugin | `connect-src https: http: data: blob:` | network `https:`, `http:`, `data:`, `blob:` |
| `class-menu` | plugin | None | None |
| `mention` | plugin | None | network `'self'` |
| `templates` | plugin | None | network `'self'`<br>storage `local`<br>clipboard `write`<br>download |
| `example` | plugin | None | None |
| `theme-select` | plugin | None | None |
| `code-lang` | plugin | None | None |
| `cell-style` | plugin | None | None |
| `toc` | plugin | None | None |
| `checklist` | plugin | None | None |
| `outline` | plugin | None | None |
| `offline` | plugin | `worker-src 'self'` | network `'self'`<br>storage `indexeddb`<br>serviceWorker |
| `revisions` | plugin | None | network `'self'` |
| `track-changes` | plugin | None | None |
| `comments` | plugin | None | clipboard `write`<br>download |
| `limit` | plugin | None | None |
| `markdown` | plugin | None | clipboard `write` |
| `docx` | plugin | `connect-src https: http: data: blob:` | network `https:`, `http:`, `data:`, `blob:`<br>download |
| `collab` | plugin | `connect-src ws: wss: https: http:` | network `ws:`, `wss:`, `https:`, `http:` |
| `slash` | plugin | None | None |
| `spellcheck` | plugin | None | storage `local` |
| `blocks` | plugin | None | None |
| `snippets` | plugin | None | network `'self'` |
| `map` | plugin | `img-src https://tile.openstreetmap.org`<br>`connect-src https://nominatim.openstreetmap.org` | network `https://nominatim.openstreetmap.org` |
| `seo` | plugin | None | None |
| `link-suggest` | plugin | None | network `'self'` |
| `footnotes` | plugin | None | None |
| `math` | plugin | None | None |
| `link-check` | plugin | `connect-src https: http:` | network `https:`, `http:` |
| `a11y-check` | plugin | None | None |
| `direction` | plugin | None | None |
| `google-fonts` | plugin | `style-src https://fonts.googleapis.com`<br>`font-src https://fonts.gstatic.com` | network `https://fonts.googleapis.com`, `https://fonts.gstatic.com` |
| `forms` | plugin | None | storage `local` |
| `content-meta` | plugin | None | network `'self'` |
| `media-library` | plugin | None | network `'self'` |
| `workflow` | plugin | None | None |
| `content-links` | plugin | None | None |
| `slug-history` | plugin | None | None |
| `translations` | plugin | `connect-src https: http:` | network `https:`, `http:` |
| `relations` | plugin | None | None |
| `publish-queue` | plugin | `connect-src https: http:` | network `https:`, `http:`<br>storage `session`<br>clipboard `write` |
| `preview` | plugin | None | None |
| `media-files` | plugin | None | None |
| `sitemap` | plugin | None | clipboard `write`<br>download |
| `version-compare` | plugin | None | storage `local` |
| `cross-references` | plugin | None | None |
| `section-numbers` | plugin | None | None |
| `citations` | plugin | None | storage `local`<br>clipboard `write` |
| `merge-fields` | plugin | None | None |
| `ebook-export` | plugin | `connect-src https: http: data: blob:` | network `https:`, `http:`, `data:`, `blob:`<br>download |
| `callouts` | plugin | None | None |
| `collapsible` | plugin | None | None |
| `chart` | plugin | None | None |
| `glossary` | plugin | None | None |
| `lorem-ipsum` | plugin | None | None |
| `code-highlight` | plugin | None | None |
| `document-properties` | plugin | None | None |
| `style-check` | plugin | None | network `'self'`<br>storage `local` |
| `special-chars` | plugin | None | None |
| `tabs` | plugin | None | None |
| `document-index` | plugin | None | None |
| `table-of-figures` | plugin | None | None |
| `gallery` | plugin | None | None |
| `anchors` | plugin | None | None |
| `print-layout` | plugin | None | None |
| `watermark` | plugin | None | None |
| `qr-code` | plugin | None | None |
| `timeline` | plugin | None | None |
| `reading-time` | plugin | None | None |
| `text-to-speech` | plugin | None | media `speech` |
| `sign-off` | plugin | None | None |
| `table-of-authorities` | plugin | None | None |
| `dictation` | plugin | None | media `speech` |
| `data-table` | plugin | None | clipboard `write` |
| `image-annotate` | plugin | None | None |
| `audio-note` | plugin | `media-src data: blob: https: http:` | media `microphone` |

Base policy for the core alone:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; frame-src 'self' https://www.youtube.com; connect-src 'self'; object-src 'none'; base-uri 'none'
```

Policy when every plugin is loaded:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https://tile.openstreetmap.org; font-src https://fonts.gstatic.com; media-src 'self' data: blob: https: http:; frame-src 'self' https://www.youtube.com; connect-src 'self' https: http: data: blob: ws: wss: https://nominatim.openstreetmap.org; worker-src 'self'; object-src 'none'; base-uri 'none'
```
<!-- plugin-csp:end -->

## Plugins

`index.d.ts` types the per-plugin API as well as the options: `editor.getPlugin('revisions')`
  returns `AuroraRevisionsPluginApi`, `editor.getPlugin('toc')` returns `AuroraTocPluginApi`, and so
  on, with `getPlugin(name: string): any` as the fallback for plugins you write yourself.

### Shipped plugins

Every optional file in `plugins/`, with the file that loads it and the examples that demonstrate it.
  The table is checked against `plugins/manifest.json`.

The Blocks picker is the `snippets` plugin, not the `blocks` plugin: its source is
  `plugins/snippets/aurora-snippets.js` and the block library it reads is in
  `plugins/blocks/content/`. `plugins/blocks/aurora-blocks.js` is the separate **Block outlines**
  toggle and never reads that folder. Each plugin's page in `plugins.html` names the folder it
  reads. Load the core first, then each dependency before the plugin; `AuroraDocs.loadPlugins()`
  resolves that order for you. Sizes are shown in the bundle builder and in the optional site's
  plugin pages.

| Plugin | Source | Needs | Examples |
| --- | --- | --- | --- |
| `markdown-core` | `plugins/markdown-core/aurora-markdown-core.js` | — | `markdown-reference-de`, `new-features`, `new-plugins` |
| `spreadsheet-paste` | `plugins/spreadsheet-paste/aurora-spreadsheet-paste.js` | — | `markdown-reference-de`, `office-paste`, `spreadsheet-map` |
| `office-paste` | `plugins/office-paste/aurora-office-paste.js` | — | `markdown-reference-de`, `office-paste` |
| `class-menu` | `plugins/class-menu/aurora-class-menu.js` | — | `markdown-reference-de` |
| `mention` | `plugins/mention/aurora-mention.js` | — | `markdown-reference-de`, `new-features` |
| `templates` | `plugins/templates/aurora-templates.js` | — | `markdown-reference-de`, `templates` |
| `content-meta` | `plugins/content-meta/aurora-content-meta.js` | — | `markdown-reference-de` |
| `media-library` | `plugins/media-library/aurora-media-library.js` | — | `markdown-reference-de` |
| `workflow` | `plugins/workflow/aurora-workflow.js` | — | `markdown-reference-de` |
| `content-links` | `plugins/content-links/aurora-content-links.js` | `content-index` | — |
| `slug-history` | `plugins/slug-history/aurora-slug-history.js` | `content-index` | — |
| `translations` | `plugins/translations/aurora-translations.js` | `content-index` | — |
| `relations` | `plugins/relations/aurora-relations.js` | `content-index` | — |
| `publish-queue` | `plugins/publish-queue/aurora-publish-queue.js` | `content-index` | `publish-queue` |
| `preview` | `plugins/preview/aurora-preview.js` | `content-index` | — |
| `media-files` | `plugins/media-files/aurora-media-files.js` | `content-index` | — |
| `sitemap` | `plugins/sitemap/aurora-sitemap.js` | `content-index` | — |
| `example` | `plugins/example/aurora-example-full.js` | — | `markdown-reference-de` |
| `theme-select` | `plugins/theme-select/aurora-theme-select.js` | — | `markdown-reference-de`, `new-plugins` |
| `code-lang` | `plugins/code-lang/aurora-code-lang.js` | — | `markdown-reference-de`, `new-plugins` |
| `cell-style` | `plugins/cell-style/aurora-cell-style.js` | — | `markdown-reference-de`, `new-plugins` |
| `toc` | `plugins/toc/aurora-toc.js` | — | `markdown-reference-de`, `new-plugins` |
| `checklist` | `plugins/checklist/aurora-checklist.js` | — | `todo-list` |
| `outline` | `plugins/outline/aurora-outline.js` | — | — |
| `offline` | `plugins/offline/aurora-offline.js` | — | — |
| `revisions` | `plugins/revisions/aurora-revisions.js` | — | `markdown-reference-de`, `new-plugins`, `revisions-server` |
| `track-changes` | `plugins/track-changes/aurora-track-changes.js` | — | `markdown-reference-de`, `track-changes` |
| `comments` | `plugins/comments/aurora-comments.js` | — | `markdown-reference-de`, `new-plugins` |
| `limit` | `plugins/limit/aurora-limit.js` | — | `markdown-reference-de`, `new-plugins` |
| `markdown` | `plugins/markdown/aurora-markdown.js` | `markdown-core` | `markdown-reference-de`, `new-plugins` |
| `docx` | `plugins/docx/aurora-docx.js` | — | `docx` |
| `collab` | `plugins/collab/aurora-collab.js` | — | `collab` |
| `slash` | `plugins/slash/aurora-slash.js` | — | `markdown-reference-de`, `new-plugins` |
| `spellcheck` | `plugins/spellcheck/aurora-spellcheck.js` | — | `markdown-reference-de`, `new-plugins` |
| `blocks` | `plugins/blocks/aurora-blocks.js` | — | `markdown-reference-de`, `new-plugins` |
| `snippets` | `plugins/snippets/aurora-snippets.js` | — | `blocks`, `markdown-reference-de` |
| `map` | `plugins/map/aurora-map.js` | — | `markdown-reference-de`, `spreadsheet-map` |
| `seo` | `plugins/seo/aurora-seo.js` | — | `markdown-reference-de`, `new-plugins`, `seo` |
| `link-suggest` | `plugins/link-suggest/aurora-link-suggest.js` | — | `markdown-reference-de`, `new-features` |
| `footnotes` | `plugins/footnotes/aurora-footnotes.js` | — | `markdown-reference-de`, `new-features` |
| `math` | `plugins/math/aurora-math.js` | — | — |
| `link-check` | `plugins/link-check/aurora-link-check.js` | `content-index` | `markdown-reference-de`, `new-features` |
| `a11y-check` | `plugins/a11y-check/aurora-a11y-check.js` | — | `markdown-reference-de`, `new-features` |
| `forms` | `plugins/forms/aurora-forms.js` | `forms-runtime` | `forms` |
| `forms-runtime` | `plugins/forms-runtime/aurora-forms-runtime.js` | — | — |
| `content-index` | `plugins/content-index/aurora-content-index.js` | — | — |
| `direction` | `plugins/direction/aurora-direction.js` | — | `markdown-reference-de`, `new-features` |
| `google-fonts` | `plugins/google-fonts/aurora-google-fonts.js` | — | `google-fonts`, `markdown-reference-de` |
| `version-compare` | `plugins/version-compare/aurora-version-compare.js` | — | `version-compare` |
| `cross-references` | `plugins/cross-references/aurora-cross-references.js` | — | `cross-references` |
| `section-numbers` | `plugins/section-numbers/aurora-section-numbers.js` | — | — |
| `citations` | `plugins/citations/aurora-citations.js` | — | `citations` |
| `merge-fields` | `plugins/merge-fields/aurora-merge-fields.js` | — | `merge-fields` |
| `ebook-export` | `plugins/ebook-export/aurora-ebook-export.js` | — | — |
| `callouts` | `plugins/callouts/aurora-callouts.js` | — | — |
| `collapsible` | `plugins/collapsible/aurora-collapsible.js` | — | — |
| `chart` | `plugins/chart/aurora-chart.js` | — | — |
| `glossary` | `plugins/glossary/aurora-glossary.js` | — | — |
| `lorem-ipsum` | `plugins/lorem-ipsum/aurora-lorem-ipsum.js` | — | — |
| `code-highlight` | `plugins/code-highlight/aurora-code-highlight.js` | — | — |
| `document-properties` | `plugins/document-properties/aurora-document-properties.js` | — | — |
| `style-check` | `plugins/style-check/aurora-style-check.js` | — | `style-check` |
| `special-chars` | `plugins/special-chars/aurora-special-chars.js` | — | `dialogs` |
| `tabs` | `plugins/tabs/aurora-tabs.js` | — | `dialogs` |
| `document-index` | `plugins/document-index/aurora-document-index.js` | — | `dialogs` |
| `table-of-figures` | `plugins/table-of-figures/aurora-table-of-figures.js` | — | `dialogs` |
| `gallery` | `plugins/gallery/aurora-gallery.js` | `content-index` | `dialogs` |
| `anchors` | `plugins/anchors/aurora-anchors.js` | — | `dialogs` |
| `print-layout` | `plugins/print-layout/aurora-print-layout.js` | — | `dialogs` |
| `watermark` | `plugins/watermark/aurora-watermark.js` | — | — |
| `qr-code` | `plugins/qr-code/aurora-qr-code.js` | — | — |
| `timeline` | `plugins/timeline/aurora-timeline.js` | — | — |
| `reading-time` | `plugins/reading-time/aurora-reading-time.js` | — | — |
| `text-to-speech` | `plugins/text-to-speech/aurora-text-to-speech.js` | — | — |
| `sign-off` | `plugins/sign-off/aurora-sign-off.js` | — | `sign-off` |
| `table-of-authorities` | `plugins/table-of-authorities/aurora-table-of-authorities.js` | — | — |
| `dictation` | `plugins/dictation/aurora-dictation.js` | — | — |
| `data-table` | `plugins/data-table/aurora-data-table.js` | — | `data-table` |
| `image-annotate` | `plugins/image-annotate/aurora-image-annotate.js` | — | — |
| `audio-note` | `plugins/audio-note/aurora-audio-note.js` | — | — |

The `example` plugin shows the plugin API; `plugins/_template/plugin.js` is the starting skeleton
  described below. Every plugin also has a generated page with a live editor in the catalog
  (`plugins.html`); the [plugin guide](PLUGINS.md) covers the folder layout, the manifest fields and
  what the package ships. The catalog is also the reference for dependencies: `markdown` needs
  `markdown-core` and `snippets` are demonstrated with `blocks`, and every other plugin loads after
  the core alone.

Plugins register with `AuroraDocs.registerPlugin(plugin)` before the editor is created, and are then
  listed in `plugins`:

```js
AuroraDocs.registerPlugin({
  name: 'hello',
  init: function (editor, opts) {
    editor.addCommand({ name: 'hello', label: 'Say hello', text: 'Hello', run: function (ed) { ed.insertText('Hello!'); } });
  }
});

AuroraDocs.create('#editor', { plugins: ['hello'] });
```

`AuroraDocs.loadPlugins(names, opts)` loads plugin scripts for you. It reads `plugins/manifest.json`
  (or `opts.manifest`), resolves each plugin's `requires`, and adds the scripts in manifest order,
  once per URL. `opts.base` changes the plugin folder. It returns a promise of the names requested
  and needs the page to be served over HTTP:

```js
await AuroraDocs.loadPlugins(['markdown', 'toc']);   // markdown-core loads first
```

To keep a heavy plugin out of the first paint, pass it in `lazyPlugins` or call
  `editor.loadPlugins(['outline'])` after the editor is created. The method loads the scripts,
  initialises them on that editor and re-renders the toolbar; `pluginsloaded` reports the names.
  Loading a plugin the editor already has is a no-op, so a lazy load and a `plugins` entry for the
  same name cannot initialise it twice.

```js
const editor = await AuroraDocs.create('#editor', { lazyPlugins: ['outline'] });
// later, when a panel opens:
await editor.loadPlugins(['outline']);
```

Every script is pinned to the SHA-256 in `plugins/registry.json` with Subresource Integrity, so a
  swapped file is refused by the browser instead of run. The registry is fetched once per base URL;
  `verify` controls what happens when it is missing or incomplete:

```js
await editor.loadPlugins(['markdown'], { verify: 'strict' });  // refuse an unpinned plugin
await editor.loadPlugins(['markdown'], { verify: 'off' });     // no registry request at all
await editor.loadPlugins(['markdown'], { registry: '/cdn/aurora/registry.json' });
```

The default (`'auto'`) warns and loads without a pin when the registry cannot be read. A page that
  serves the plugins from another origin also needs that origin to allow CORS, because the browser
  checks integrity on a cross-origin script.

Plugin names that were camelCase before 1.0 still resolve: `loadPlugins(['codeLang'])` logs a
  deprecation warning and loads `code-lang`. The map lives in `plugins/manifest.json` (`aliases`)
  and is repeated in `plugins/registry.json`, so a CDN mirrors it without a second source.

To remove a plugin at runtime, call `editor.unloadPlugin('outline')`. Its `destroy()` runs, the
  commands it registered are deleted, its API is dropped and `pluginunloaded` fires; the script
  stays loaded, so `editor.loadPlugins(['outline'])` initialises it again.

### Class menu plugin

`class-menu` adds entries to the context menu that set or clear a CSS class on the block under the
  pointer. The list comes from the plugin's `classes` option, or from the editor's `classes` option
  when the plugin is not given one, so a CMS passes the classes its stylesheet defines. Images,
  links, media and table cells are left alone.

```js
new AuroraDocs('#editor', {
  classes: ['lead', 'note', 'callout'],
  plugins: ['class-menu']
});
```

Methods: `classes()` returns the normalised `{ label, value }` list.

### Example plugin

`example` is the complete worked example the plugin guide refers to: a toolbar command, a dialog, a
  settings panel, a context-menu entry, a paste handler and a small public API. It ships so the
  guide can point at a real file that passes the same checks as every other plugin; a page does not
  need it.

```js
pluginOptions: { example: { greeting: 'Hello from the example plugin' } }
```

Methods: `greet()` inserts the greeting, `blockCount()` returns the number of top-level blocks and
  `version` is the plugin's own version string.

### Writing a plugin

`plugins/_template/plugin.js` is a working skeleton: it registers a plugin, adds a command and a
  dialog, reads its options, exposes an API object and shows where to remove page-level listeners in
  `destroy()`. Copy it to `plugins/my-feature/aurora-my-feature.js`, rename the plugin, and add the
  entry to `plugins/manifest.json` with a `description` and an `api` anchor (the manifest check
  fails until you do). The build only picks up `aurora-*.js`, so the skeleton is never minified or
  shipped as a plugin. The [plugin guide](PLUGINS.md) covers the folder contract, the content
  folders, the packaging subpaths and the checks that keep them honest; each plugin's generated page
  links the API section for its own options.

Use the core helpers instead of copies: `AuroraDocs.make(tag, attrs, children)` builds a DOM
  element, `AuroraDocs.escapeText(text)` escapes text and an attribute value,
  `AuroraDocs.walkText(root, options)` reads text from a subtree,
  `AuroraDocs.triggerQuery(editor, trigger)` finds a trigger before the caret, and
  `AuroraDocs.dialog.escape(text)` adds the apostrophe escape used in dialog markup.
  [API.md](API.md#core-helpers) lists the other helpers.
  `test/plugin-helpers.mjs` fails when a shipped plugin carries its own copy; `markdown-core` is the
  one module that keeps its own escape because it also runs in Node without the editor.

The [shipped plugin table](#shipped-plugins) names every plugin and the example that demonstrates
  it. The larger ones are `office-paste` (Word, Google Docs and LibreOffice HTML), `templates`
  (fill-in templates with `{{placeholder}}` fields), `markdown` (Markdown import/export with live
  conversion), `revisions` (snapshot and restore), `docx` (Word import/export and print), `collab`
  (real-time patches and presence) and `offline` (IndexedDB drafts and a sync queue).

Language packs are ordinary JSON in `lang/`; `lang/qps.json` is a generated pseudo-locale that
  expands every English string and accents its vowels. It is useful for checking truncation and RTL
  layouts without a translation. `test/visual-rtl.mjs` renders it with `dir="rtl"` and asserts the
  ribbon's layout (group, tab and button counts, wrapping, right-to-left order, and nothing
  overflowing) together with a stored geometry baseline that is compared within a pixel tolerance.
  It therefore passes on any platform, whatever fonts are installed; run it with `UPDATE_BASELINE=1`
  after an intentional layout change.

### Templates plugin

The templates plugin adds a **Templates** button. It opens a picker of thumbnails. Choose a template
  and the same dialog shows one field for each `{{placeholder}}` in it. Values are HTML-escaped, and
  the filled template is inserted at the caret through the sanitiser.

Templates are listed in `plugins/templates/content/index.json`:

```json
[
  { "id": "invoice", "name": "Invoice", "thumb": "invoice.svg", "file": "invoice.html" },
  { "id": "receipt", "name": "Receipt", "kind": "email",
    "subject": "Your receipt", "preheader": "Order {{order_number}}",
    "thumb": "receipt.svg", "file": "receipt.html" }
]
```

The email dialog's long note about email clients folds away under **About email clients**, so the
  fields and the preview keep the dialog.

`kind` groups the tile under **Documents** or **Email layouts** (`email`); an entry without it is a
  document. `subject` and `preheader` are what an email export starts with, so a receipt opens with
  its own wording instead of a blank subject. The allowed fields are declared once in
  `plugins/content-index.schema.json`, which `test/plugin-manifest.mjs` validates every declared
  content folder against, so a new field is added there rather than in the test and again here.

**Languages.** A content folder can keep its translations beside the index in a sibling file named
  `index.<lang>.json`, keyed by template id:

```json
{
  "receipt": { "name": "Beleg", "subject": "Ihr Beleg",
    "preheader": "Bestellung {{order_number}}", "file": "receipt.de.html" }
}
```

Each entry can rename the tile (`name`), translate its `subject` and `preheader`, and name its own
  body `file`; a field it leaves out falls back to the English entry. The editor's `lang` option
  decides which file is read (the page's `<html lang>` only when the editor has no `lang` of its
  own): it tries the full tag and then its base, so `de-AT` reads `index.de.json`. A folder without
  the file keeps the English list, and an index passed inline as an array keeps its inline `lang`
  object, which still works and takes the same shape. The shipped folder translates all nine
  templates into German — **Rechnung**, **Brief**, **Brief mit Logo**, **Besprechungsnotizen**,
  **Produkt-E-Mail**, **Newsletter**, **Produktraster**, **Ankündigung** and **Beleg** — with German
  bodies for the four documents and the five email layouts. A localised tile carries a small
  language badge (`DE`) so a mixed list shows which body a click will insert, and a template with no
  entry in the reader's language keeps the note that its text is English, beside the field labels
  in the page's language.

Paths are relative to the index. Placeholder names may contain letters, digits, `_`, `-` and `.`. An
  empty field inserts an empty string. The templates load over HTTP, so serve the page rather than
  opening it from disk. The shipped set is four office documents (invoice, letter, letter with
  logo, meeting notes) and five email layouts: a product email with a product card, a newsletter
  with a lead story and two side-by-side stories, a three-column product grid, an announcement with
  an event details table, and an itemised receipt (order details, line items, subtotal, tax, total,
  a tracking button and a PDF link). Each email layout ends with a footer holding the sender's
  postal address, a view-in-browser link and an unsubscribe link. The email templates use `ad-email`
  card classes. They start with `ad-`, not `aurora-`, because the sanitiser removes the editor's own
  prefix from inserted content; the stylesheet styles both those templates and rendered output.
  The product templates use `{{*_image}}` in `src` and `{{cta_url}}` in `href`, so the fields accept
  a path or a full URL and the sanitiser checks it when inserted. When AuroraFM is loaded, an image
  placeholder also gets a **Choose image** button that fills the field from the file manager; the
  text box still accepts a path when the manager is not loaded. A picked image shows a thumbnail
  beside its path, with a **×** button that clears it again, so a wrong pick is visible before
  Insert. When the template defines `{{<name>_alt}}` next to the image, the asset's own alt text
  fills it. Picking an asset hosted elsewhere (Unsplash, Pixabay, Wikimedia) still works, but the
  editor warns: an email should point at an image the author owns, because a third-party URL can be
  rate-limited or blocked by the client. The picker splits the tiles into **Documents** and **Email
  layouts**, has a search box once the list holds four or more templates, and the arrow keys walk
  the thumbnails. While a form is open, the filled layout is drawn underneath the fields and follows
  them as they are typed, so a wrong image path or link is visible before **Insert**. Set
  `pluginOptions.templates.safePreview: true` when template files come from an untrusted or
  user-controlled source: the live preview is then drawn inside a sandboxed iframe with its own
  CSP (no scripts, no same-origin access), while the default keeps the trusted-template preview.
  The index is re-read every time the
  picker opens, and the offline worker serves plugin content network-first, so a template added to
  `index.json` appears on the next open rather than after a cache version bump.

**Layout tables, narrow panes and print.** The email templates mark their card and column tables
  `role="presentation"`, so a screen reader reads the content instead of announcing layout rows;
  the event-details table keeps its headers with `scope="row"`. Below 600px the product grid and
  the newsletter columns stack into one column. Printing drops the card and media fills and switches
  the call-to-action to a black outline, because browsers do not print background colours by
  default.

**Document layouts and email-ready HTML.** The cards are styled by classes in this stylesheet, and
  most email clients strip `<style>` and unknown classes, so copying the inserted HTML into a
  newsletter service loses the cards and the call-to-action button. The email templates therefore
  have an **Email HTML** export, reachable two ways: the **Email HTML** button in the template form
  (it fills the placeholders) and an **Email HTML** toolbar command that exports the email layout in
  the document as it stands, including everything edited after insertion. Inserting a layout stamps
  its name, language, subject and preview text onto the block as `data-ad-*` attributes, so a later
  export starts from the template's own wording rather than the page title, and a subject edited in
  the dialog is written back to the block instead of being forgotten on the next open. A German
  block also carries `lang="de"`, so a screen reader on an English page reads it with the right
  voice. Pasted HTML has those attributes stripped: only an insertion made by this plugin may claim
  a template identity. The attributes are editor bookkeeping and are removed from the exported
  HTML. The dialog itself is loaded on demand from `plugins/templates/templates-email.js` (or its
  minified copy under `dist/plugins/templates/templates-email.min.js`, with the build version in
  the query) the first time it opens through the shared
  `AuroraDocs.loadChunk()` loader, so a page that never exports does not download it, a failed load
  can retry, a request that never finishes rejects after 15 seconds and can retry, and a cached old
  chunk is never paired with a new plugin; the full bundle inlines it.
  The `templates` ES module entry keeps its body inline and resolves the chunk beside
  `import.meta.url`; a bundled page can set `emailUrl`. The export:

  - wraps the shell in a `role="presentation"` table with `width="640" align="center"`, because
    Outlook's Word engine ignores `max-width` on a block;
  - turns a paragraph that is **only** a call to action into a table cell that carries its background
    and radius, with `mso-padding-alt` for the Word engine, so the button keeps its box there. A link
    inside a sentence stays a link: it keeps the words around it and no table is ever put inside a
    paragraph;
  - lets the writer's own inline declarations win over the palette, so alignment, colour and size
    applied in the editor survive the export;
  - sets `cellpadding="0" cellspacing="0" border="0"` on every table and `border="0"` on every
    image, and gives images a `width` attribute as well as `max-width`, because Outlook sizes them
    from the attribute and ignores `object-fit`;
  - marks every layout table `role="presentation"` while the event-details table keeps its header
    cells, so a screen reader reads the message rather than announcing layout rows;
  - keeps only the layout's own `ad-email*` classes (plus `ad-mail` on the shell cell and `body` on
    the body) and drops every other class, then adds a small `<style>` block with the narrow-screen
    rules and a dark client's overrides. The dark rules are written three times: inside
    `prefers-color-scheme` for Apple Mail, under `[data-ogsc]` for Outlook.com and the Gmail app,
    and under `u + .body` for the Gmail app's own marker. A client that drops the block falls back
    to the wide inline layout;
  - makes relative image and link URLs absolute against the page, so an inbox can follow them;
  - keeps an empty form field as its `{{name}}` merge tag instead of shipping a blank image or
    link, and reports how many are left;
  - offers a **Dark palette**, a **subject** and a **preview text** line. The subject and preview
    text start from the index entry's `subject` and `preheader`, or from the identity an inserted
    layout left on the block when the document is exported later. The preview text is padded with
    invisible characters so the first body line cannot follow it in the inbox list;
  - offers a **Brand colour**: the accent, the emphasis colour and the button background move to
    it, and the label on the button switches between black and white so a pale brand stays
    readable. A brand under 4.5:1 against the message background is reported in the status line
    with its measured ratio, and the chosen colour is remembered in `localStorage` for the next
    export, with a **Reset colour** button beside it and `pluginOptions.templates.brandColor` as the
    per-editor starting point. The same override is available to a host through
    `emailHTML(..., { palette })`;
  - asks which layout to export when the document holds more than one `ad-email` block, naming the
    choices after the page title, instead of silently taking the first one;
  - previews the document inside the dialog at **Phone** (320px) or **Desktop** (640px) width, so
    the narrow rules can be seen without a mail client. Remote images stay blocked until **Load
    images** is ticked, so opening the preview does not fire the sender's tracking pixels. A
    **Dark preview** checkbox adds the `data-ogsc`/`data-ogsb` markers the dark rules read, so the
    dark palette can be seen without switching the machine to dark mode;
  - reports images without a source or description, `data:` images (Gmail blocks them), links that
    are not `http(s)`, `mailto` or `tel`, links and images that point at this computer or a private
    network (a relative URL becomes a loopback address and works for nobody else), a subject over
    60 characters or preview text over 100 (the lengths a phone inbox cuts), and the byte size,
    because Gmail clips past about 102 KB;
  - copies the HTML, copies a plain-text part written as `Label: value` rows for tables, downloads
    that part as a `.txt` file, copies the merge tags as CSV (`tag,"value typed"`) for the sending
    tool, downloads that list as a `.csv` file, downloads an `.html` file, downloads an `.eml` that
    opens in a mail client, or shows the preview. A CSV cell that starts with `=`, `+`, `-`, `@`, a
    tab or a carriage return is prefixed with an apostrophe, and leading whitespace or a BOM is
    trimmed first, so a value typed into a field cannot become a spreadsheet formula. The `.eml` is
    a `multipart/alternative` message with the same plain-text part beside the HTML; both parts are
    base64 with an RFC 2047 subject, a `Message-ID`, a `Content-Language` and the configured
    `From`/`To`, so a long line cannot exceed the 998-octet limit and a non-ASCII subject survives.

  It is still a snapshot: a client can drop what it does not support, so send it to yourself and
  check it in the client you use. The dark rules are written for more than one client family, but
  no rendering has been recorded from a real inbox, and this project's checks stop at the file
  itself: the recorded German document, base64 decoding of both MIME parts, line length, the CSS
  parsing, and the CSV and formula cases. The table below describes what each client is documented
  to keep, not what a test verified. What each client keeps:

  | Client | What survives | What degrades |
  | --- | --- | --- |
  | Outlook desktop (Word engine) | the 640px table shell, table cells, `mso-padding-alt` buttons, image `width` attributes | rounded corners, `max-width` on any block, the `<style>` block (narrow and dark rules) |
  | Gmail (web and apps) | inline styles, tables, absolute links, the head `<style>` block | messages over about 102 KB are clipped; `data:` images are blocked |
  | Apple Mail and iOS | everything the export writes, including the narrow rules and the dark overrides | nothing in the exported set |
  | Text-only clients | the plain-text part | images, colours, layout |

  `scripts/email-inbox.mjs` sends an exported `.eml` to a real inbox through the local `curl`:
  set `AD_SMTP_URL`, `AD_MAIL_FROM` and `AD_MAIL_TO` (and `AD_SMTP_USER`/`AD_SMTP_PASS` when the
  server authenticates) and run `node scripts/email-inbox.mjs message.eml`. With none of them set it
  refuses and points at double-clicking the file. It delivers the message; the rendering check is
  still opening the copy in the client you send with.

  Without the export — an HTML page, a PDF or a CMS — the template is still a document layout, and
  inserting it into the editor is the right form.

**Date pickers.** The name decides the field type. `{{date}}` shows a date picker and
  `{{date_time}}` shows a date-and-time picker. Any other name is a text box. The picker is the
  browser's own, so no date library is needed. An empty date inserts an empty string.

**Date format.** Each date field has a format dropdown beside its picker. The default is the month
  name, so 14 November 2026 is inserted as `14 November 2026`, and a date-and-time value as
  `14 November 2026 09:30`. The other choices are day-first (`14/11/2026`, with the time as
  `14/11/2026 09:30`) and ISO (`2026-11-14`, with the time as `2026-11-14 09:30`). The dropdown is
  part of the shared field helper, so Templates and Blocks forms both offer it. The same rule
  applies to snippet forms. The shipped `letter` template uses `{{date}}` and `meeting-notes` uses
  `{{date_time}}`. Of the shipped blocks, only `footer` uses a date, as `{{date}}`; none uses
  `{{date_time}}`, so the date-and-time picker appears in Templates. A block can use `{{date_time}}`
  in the same way.

The shipped `letterhead` template (listed as **Letter with logo**) also has an image slot,
  `data-aurora-slot="logo"`, which the writer can click to choose a logo from the file manager. Its
  starting logo is an inline SVG, so it shows before any file is chosen. Image slots work in
  templates as well as snippets; see [Image slots](API.md#image-slots).

```js
AuroraDocs.create('#editor', {
  plugins: ['templates'],
  pluginOptions: { templates: { index: 'plugins/templates/content/index.json' } }
  // or pass templates: [...] inline, in the same shape as the index
});
```

By default the filled template is inserted at the caret and the existing content stays. Set
  `mode: 'replace'` to replace the whole document instead. The change is undoable, and the document
  is marked dirty. Any other value throws an error when the editor starts. Four more options shape
  the export: `brandColor` sets the brand a new reader starts with (a stored choice still wins),
  `emailFrom`/`emailTo` add those headers to the downloaded `.eml`, and `emailUrl` gives an
  explicit URL for the lazy email chunk on a bundled or ES module page; all four default to empty,
  and an empty `emailUrl` uses the chunk beside the plugin file.

```js
pluginOptions: { templates: { index: 'plugins/templates/content/index.json', mode: 'replace' } }   // 'insert' is the default
```

The plugin instance also exposes what the dialog uses: `placeholders(html)` returns the placeholder
  names in order, `fill(html, values)` fills them with escaped values, and
  `emailHTML(html, name, options)` builds the document the **Email HTML** export shows, so a host
  page can produce the same output without opening the dialog. `options` takes `subject`,
  `preheader`, `dark`, `lang` and `palette` (a map of hex overrides such as `{ accent: '#0f766e' }`), plus
  `stack: true` for a static single-column document instead of the narrow-screen rules.
  `emailText(html)` returns the plain-text part, `emailReport(html)` the leftover merge tags, images
  without a source or description, `data:` images, unsafe links, links and images pointing at a
  local or private address (`local`), and the byte size, `emailTags(html, values)` the placeholders
  as `tag,"value"` CSV rows for the sending tool, and `emailStyles(theme, overrides)` the
  declarations each part of a layout receives for `'light'` or `'dark'`, with the same hex
  overrides. `emailClasses` lists the `ad-` classes it styles.

**Custom templates and required fields.** The picker can save the current selection as a template.
  Enter an optional name, or leave it empty to use the first words of the selection, tick the
  placeholders that must be filled, and choose **Save selection**. Custom templates are stored in
  `localStorage` under `aurora-templates:<storageKey or editor id or root id or default>`, appear in
  the picker with a remove button, and are kept per editor or page. **Export** downloads all custom
  templates as `aurora-templates.json` (`{ version: 1, exportedAt, templates: [{ id, name, html,
  required }] }`), and **Import** merges a file of that shape back into storage: invalid shapes,
  active HTML (`script`, `iframe`, `object`, `embed`, `style`, inline event handlers or
  `javascript:` links) and oversized entries are rejected, accepted HTML is sanitised, colliding ids
  are renamed and the 40-template limit is kept. The API adds `customTemplates()`,
  `saveSelection(name?, required?, html?)` (returns `{ id, name, required }` or `null`),
  `removeCustom(id)`, `exportCustom()` and `importCustom(data)` (returns `{ imported, skipped,
  error }`). Mark required placeholders in a template's index metadata with `required: ['name']`,
  choose them for a custom template, or list extra names in
  `pluginOptions.templates.requiredFields`; those fields are marked required, and **Insert** is
  blocked with a message naming an empty one. Templates without `required` keep the old optional
  fields.

### Blocks plugin

The `snippets` plugin adds a **Blocks** button. It opens a picker of reusable blocks for your site,
  such as cards, footers, author boxes, advert areas and sliders. Each block is an icon in the
  picker; choosing one inserts its HTML at the caret. The plugin is separate from the outline plugin
  above, which only labels blocks already in the document.

**Where the files live.** The picker's source is `plugins/snippets/aurora-snippets.js`; its block
  library is `plugins/blocks/content/` (`index.json`, one HTML file and one icon per block). It is
  not in the picker's own folder, and the `plugins/blocks/aurora-blocks.js` plugin beside that
  library is **Block outlines**, which only draws outlines around content blocks and never reads
  them. If you are looking for the cards, footers or sliders, they are in `plugins/blocks/content/`.

**Where blocks come from.** The plugin reads `plugins/blocks/content/index.json` (set with `index`).
  Each entry names one HTML file and one icon, both relative to the index's folder:

```json
[
  { "id": "card", "name": "Card", "icon": "card.svg", "file": "card.html", "mode": "locked" },
  { "id": "breadcrumb", "name": "Breadcrumb", "icon": "breadcrumb.svg", "file": "breadcrumb.html", "mode": "inline" }
]
```

- `id` is a plain name (letters, digits, `-` and `_`). It is used as the block's marker in the
  document.
- `name` is the label shown under the icon.
- `file` is the block's HTML. It is fetched when the block is picked.
- `icon` is an optional image. Without it, the tile shows the name only.
- `mode` decides how the block is inserted (see below). The default is `locked`.

**Filling in blocks.** A block can contain placeholders written `{{name}}`, such as
  `{{author_name}}` or `{{author_url}}`. Names may use letters, digits, `_`, `-` and `.`. When a
  writer picks such a block, the dialog switches to a form with one field per unique name, in the
  order the names first appear, the same way the templates plugin works. **Insert** fills every
  placeholder and inserts the result. **Back** returns to the picker without inserting.

**Shipped example blocks.** The demo ships eight blocks. Those with placeholders are `byline`
  (`author_name`, `author_bio`, `author_url`), `footer` (`privacy_url`, `contact_url`), and
  `hero-card` (`caption`, plus an image slot named `hero`). The footer's links are placeholders, not
  fixed paths, so a writer sets their own addresses rather than sending readers to a page that does
  not exist. `card`, `advert`, `author`, `breadcrumb`, and `slider` have no placeholders and insert
  straight away.

A block with no placeholders is inserted straight away, with no form. This is the one place the
  behaviour differs from the templates plugin, which always shows its form, even when empty.

Each value is escaped as text, so a value such as `<b>` appears as typed and cannot create markup. A
  placeholder left without a value becomes empty. The block is inserted at the caret the writer had
  before opening the dialog. If the caret is in the middle of a paragraph, the block is inserted
  there and the text after the caret is kept.

**Two modes, chosen per block.**

- `locked` wraps the block in one unit that typing cannot split. The wrapper is not editable, but
  its body is, so a writer can change the text inside a card or a slider. Deleting the unit removes
  all of it. The wrapper is saved as `<div data-aurora-snippet="id">`, so the block can be found
  again on the page.
- `inline` inserts the block's markup as ordinary content, with no wrapper. Use it for blocks that
  should read as normal text, such as a breadcrumb.

**CMS tags.** The sanitiser removes tags it does not know and keeps their text. So a CMS tag such as
  `<slider>` would lose its tag. The plugin allows these tags by default:

`cover`, `slider`, `breadcrumb`, `item`, `items`, `print`, `pagenotes` and `author`.

Each keeps only the attributes in the plugin's list (for example `class`, `id`, `title`,
  `aria-label`, `href`, `src`, `alt` and common `data-*` settings such as `data-speed`). Event
  handler attributes are never kept. To allow more tags or attributes, use the options below. The
  sanitiser matches whole attribute names, so list each `data-*` name rather than a prefix.

**Options.** Set them under `pluginOptions.snippets`:

- `index`: the URL of the index (default `plugins/blocks/content/index.json`).
- `blocks`: an array in the same shape as the index, used instead of fetching it.
- `tags`: extra CMS tag names to allow, for example `['card', 'advert']`.
- `attrs`: extra attributes for those tags, as `{ tag: ['attr', ...] }`.

```js
pluginOptions: {
  snippets: {
    index: 'plugins/blocks/content/index.json',
    tags: ['card', 'advert'],
    attrs: { card: ['data-variant'] }
  }
}
```

**Methods.** `editor.getPlugin('snippets')` returns:

- `blocks()`: resolves to the list of blocks (`id`, `name`, `file`, `icon`, `mode`).
- `insert(id)`: inserts a block by its id. Resolves to `true` on success.
- `refresh()`: forgets the cached index and files, so the next use fetches them again.

**Events.** Each insert emits `snippets:insert` with `{ id, mode }`.

### Markdown plugin

The `markdown` plugin converts Markdown to HTML and back. It is loaded after
  `aurora-markdown-core.js`.

**Live conversion.** When you press Enter at the end of a line that completes one of these, the
  block converts at once:

- a heading (`## Title`) becomes `<h2>` (one to six `#` give `<h1>` to `<h6>`);
- a rule (`---`, `***` or `___`) becomes `<hr>`;
- a pipe table: a header row, a separator row, and then a body row. Enter after the body row
  converts the whole table. Alignment markers (`:---`, `---:`, `:---:`) set the column alignment;
- a list: type an item with `-`, `*`, `+` or a number (`1.`), then press Enter. Enter on an item
  with text starts the next item, with its bullet already in place. Press Enter on the **empty
  bullet** (or on an empty line) to end the list, and the whole list converts. So a single item
  converts after two Enters: one for the next bullet, one to finish. Indent an item by four spaces
  to nest it;
- a fenced code block: type the closing ` ```
  ` line, and the block converts to `<pre>`. Text inside a code block is never converted;
- a footnote definition line (`[^label]: note`) when it is completed: matching plain-text
  references are linked and the notes list is built;
- a raw HTML line, only when `allowHtml` is on: a complete element such as
  `<div class="note">Hi</div>` or a lone `<hr>`. The result still passes through the sanitiser.

Enter in the middle of a line keeps its normal behaviour. Set `liveConvert: false` to turn live
  conversion off.

**Converted syntax.** The table below lists what the converter produces when a Markdown block is
  converted, whether live or with `fromMarkdown()`.

| Markdown | HTML |
| --- | --- |
| `# Title` to `###### Title` | `<h1>` to `<h6>` |
| `**bold**` | `<strong>` |
| `*italic*` | `<em>` |
| `~~text~~` | `<del>` |
| `--text--` | `<del>` (dashes must touch the text; `wait -- then` stays as typed) |
| `_text_` | `<em>` |
| `https://…` (typed bare) | `<a href>` |
| `- [ ] item`, `- [x] item` | a task item with a box; ticked in the editor |
| `Text[^1]` with `[^1]: note` | a numbered footnote and a notes list at the end |
| `` `code` `` | `<code>` |
| `[text](https://…)` | `<a href>` |
| `![alt](https://…)` | `<img alt src>` |
| `> quote` | `<blockquote>` |
| `---`, `***`, `___` | `<hr>` |
| `- item`, `* item`, `+ item` | `<ul><li>` |
| `1. item` | `<ol><li>` |
| Indented items (four spaces) | a nested `<ul>` or `<ol>` inside the item |
| Pipe table with optional alignment | `<table>` with `text-align` on each cell |
| Fenced code block with a language (` ```js `) | `<pre data-lang="js">` |
| Fenced math block (` ```math `, ` ```latex ` or ` ```tex `) | `<span class="math" title="…">` rendered by the math plugin when loaded |

Paragraphs are plain `<p>` elements. A pipe inside a table cell is escaped as `\|`. A backslash
  escapes a Markdown character (`\*` shows a literal `*`).

**Not converted, shown as text.**

- Footnote definitions without a reference (`[^x]: note` with no `[^x]` in the text) are dropped,
  and a reference with no definition stays as text.
- Definition lists and bare URLs inside a code span stay as text.
- HTML tags are escaped to text unless `allowHtml` is on.

**Supported.**

- Emphasis inside a link label converts: `[a *b* c](https://e.com)` gives an italic `b`.
- A bare `https://` or `http://` address converts to a link when the block is converted (on import,
  or with `fromMarkdown()`). It is not linked while you type; a trailing full stop stays outside the
  link.
- Task lists: `- [ ] item` and `- [x] item` in a bullet list become items with a box. The box can be
  ticked in the editor. A task list converts when its list ends on an empty bullet, like other
  lists.
- Footnotes: `Text[^label]` with `[^label]: note` converts on import or with `fromMarkdown()`,
  and live when a completed `[^label]: note` definition line is converted. References are numbered
  by first use and listed at the end with back-links.
- Bold, italic, strikethrough (`~~text~~` or `--text--`) and code convert as soon as the closing
  marker is typed.
- A blockquote's consecutive lines form one paragraph, as in standard Markdown.

**Front matter and math blocks.** A leading YAML block between `---` lines supplies Content
  metadata when the `content-meta` plugin is loaded. Keys map as `slug`, `excerpt` (also
  `description` or `summary`), `canonical` (also `canonicalUrl` or `url`), `socialImage` (also
  `social_image`, `image` or `og_image`) and `tags` (also `categories`, a list or comma-separated
  text). Import applies the metadata and removes the block from the imported body. Export prepends
  a front-matter block from the current Content metadata when that plugin is loaded. Without the
  plugin, the Markdown is imported unchanged. A fenced `math`, `latex` or `tex` block becomes the
  math plugin's equation markup (`<span class="math" title="…">`); without the math plugin the
  formula stays as readable text, and Markdown export writes that span back as a `math` fence.

**Raw HTML.** Off by default: HTML typed as Markdown is shown as text. Set `allowHtml: true` to let
  inline and block HTML through. Every converted result still goes through the editor's sanitizer,
  so `<script>`, event-handler attributes and unsafe links are removed.

```js
AuroraDocs.create('#editor', {
  plugins: ['markdown'],
  pluginOptions: { markdown: { liveConvert: true, allowHtml: false } }
});
```

Plugin methods: `toMarkdown()` returns the content as Markdown, `fromMarkdown(md)` returns HTML, and
  `importMarkdown(md)` replaces the content.

### Checklist plugin

`checklist` is the TODO list plugin. It adds a **Checklist** button that inserts a task list of
  three empty items, each with a real checkbox. Enter inside an item adds the next one, Backspace in
  an empty item removes it, and a tick is written back to the saved HTML as `checked`:

```html
<ul class="ad-checklist"><li class="ad-checklist-item"><label><input type="checkbox" checked> Draft</label></li></ul>
```

A published page needs `plugins/checklist/aurora-checklist.css` for the box and the strike-through;
  the editor carries the same rules, so an empty box is a white outline and not a filled square. A
  ticked item is struck through from the saved `checked` attribute, so a published page and a
  reopened document need no script and keep the tick. Set
  `pluginOptions.checklist.items` to change how many items a new list starts with. The API is
  `insert()`, `addItem()` and `items()`, and a tick emits `checklist:change`. The plugin runs in rich
  HTML only: the email profile strips the boxes, so the button is not offered there.

**No backend update is needed.** A tick changes the page HTML and nothing else: the saved record
  keeps the `checked` attribute, so a CMS saves, loads and publishes a TODO list the same way it
  saves any other markup. There is no `cms.*` key, no extra request and no database change. The
  [TODO list example](../examples/todo-list.html) is a working page with one ticked item.

### Table of contents plugin

The `toc` plugin adds a **Contents** button that lists the document's headings and scrolls to the
  one you choose. It gives each heading an `id` the first time the list is opened.

```js
AuroraDocs.create('#editor', { plugins: ['toc'], pluginOptions: { toc: { minLevel: 1, maxLevel: 3, numbered: false } } });
```

Options: `minLevel` (default 1), `maxLevel` (default 3), `numbered` (default false). Methods on the
  plugin API: `entries()` returns `[{ level, text, id, number }]`, `refresh()` recomputes the list,
  `insert()` inserts the block and `remove()` removes every contents block.

**Inserted contents block.** The **Insert table of contents** command (`insertToc`) inserts a
  contents block into the document: `<div class="ad-toc"><h2 class="ad-toc-title">Contents</h2>
  <ol class="ad-toc-list">` with one `<li><a href="#id">Title</a><span class="ad-toc-page"></span>
  </li>` entry per heading in the range. Entries are indented by heading level relative to
  `minLevel` (`12px` per extra level), and the block is placed at a top-level block boundary near
  the caret, never inside a list item or table cell. The list follows the document: adding,
  renaming or moving a heading updates the entries, and each link points at the heading's `id`. New
  heading ids avoid every id already in the document, not only heading ids. Inserting, removing and
  undoing those changes are history steps.

**Page numbers in print.** In print and print preview, the core page pager fills each
  `.ad-toc-page` span with the number of the page the heading lands on. The number uses the same
  start value as the page footer (`pageNumberStart` in `print-layout`), and the editor document
  itself keeps empty spans until it is printed. A document with a contents block uses the page
  pager even without a header, footer or page numbers.

### Revisions plugin

The `revisions` plugin keeps named snapshots of the document. Choose **Revisions** to save a
  snapshot or restore an earlier one. Snapshots are kept in memory unless you pass a storage
  adapter.

```js
pluginOptions: {
  revisions: {
    max: 20,                  // snapshots kept; the oldest is dropped first
    autoSnapshotMs: 0,        // take one automatically every N ms when the document changed (0 = off)
    docId: 'article-42',
    author: '',               // optional author stored with local and server snapshots
    storage: {                // optional: persist snapshots
      load: function (docId) { return savedRevisions[docId] || []; },   // must return the list directly
      save: function (docId, list) { savedRevisions[docId] = list; }    // called after each change
    }
  }
}
```

The adapter is **synchronous**: `load` must return the list itself, not a promise. To keep snapshots
  on a server, fetch them before you create the editor, keep them in a variable such as
  `savedRevisions`, and send `save` to the server from the callback yourself.

Methods: `snapshot(label?)`, `list()` (returns `[{ id, label, author, at }]`), `restore(id)` and
  `remove(id)`. Set `author` in `pluginOptions.revisions` to record who made a snapshot. A supplied
  label is limited to 200 characters; without one the current time is used. A snapshot also stores the editor's `cms.*` data — slug, tags, workflow, language
  versions and the other CMS keys — and a restore puts it back, so an old body cannot come back with
  today's slug. Other data keys are left alone, and an older snapshot without data restores the body
  only. In server mode the data travels in a `dd` JSON field, and `revisions/index.php` keeps it in
  a `dd` column that it adds to an older table when needed.

#### Storing revisions in a database (PHP)

Set `server` to keep revisions in a database through `revisions/index.php`.
  `examples/revisions-server.html` shows the whole setup. The page names the content row it edits:
  the row `id`, its `table` and its `column`. The plugin then loads that cell's revisions when the
  editor starts, refreshes the list each time the panel opens, and sends saves, restores and deletes
  to the server.

```js
AuroraDocs.create('#editor', {
  initialContent: articleBodyFromServer,
  plugins: ['revisions'],
  pluginOptions: {
    revisions: {
      server: {
        url: 'revisions/index.php',
        id: 42,              // the row id in the content table
        table: 'articles',   // must be listed in revisions/config.php
        column: 'body',      // must be listed for that table in revisions/config.php
        token: ''            // optional, sent as X-Revisions-Token when the endpoint needs one
      }
    }
  }
});
```

`server.headers` adds any other headers to each request. If `id`, `table` or `column` is missing,
  the editor still starts and shows a notice naming what is missing; the revisions are then
  unavailable.

Each request is a `POST` (`multipart/form-data`) with these fields:

| Field | Meaning |
| --- | --- |
| `id` | The content row's id. Digits only. |
| `t` | The content table name. Must be in `tables` in `config.php`. |
| `c` | The content column name. Must be listed for that table in `config.php`. |
| `da` | `save`: the revision HTML. `get` and `remove`: the revision's id. `list`: empty. |
| `label` | `save` only, optional: plain-text snapshot label, at most 200 bytes. When empty the save time is used. |
| `author` | `save` only, optional: plain-text author, at most 120 bytes. |
| `a` | The action: `list`, `get`, `save` or `remove`. |

Responses are JSON. Success is `{"ok": true, ...}`. Failure is `{"ok": false, "error": "..."}` with
  an HTTP status of 400 (bad field, unknown table, column or action), 403 (wrong or missing token),
  404 (content row or revision not found), 405 (not POST), 413 (content too large) or 500 (database
  or config error).

`list` and `save` return `revisions` (newest first, without the HTML), each with `id`, `label`,
  `author` and `at`. `save` also returns `id`, `label` and `author`. `get` returns `da`, the
  sanitised HTML to restore, plus `label` and `author`. `remove` returns `removed`.

When no label is sent, the server generates one from the save time (`YYYY-MM-DD HH:MM`, UTC). A
  supplied label or author with control characters, or over its byte limit, is rejected with 400.

Server-side, the endpoint sanitises the HTML before it stores it (removes scripts, styles, embedded
  objects, forms, event-handler attributes and unsafe `javascript:`, `vbscript:` and non-image
  `data:` URLs). It keeps only the newest `max` revisions for each content cell, set in
  `revisions/config.php`. The editor's `max` option is not sent to the server.

**Setup**

1. Copy `revisions/index.php` and `revisions/config.php` next to your editor page.
2. In `config.php`, list each content table and its editable columns under `tables`. Only these can
  be read or written. Example: `'articles' => ['body', 'summary']`.
3. Set the database connection with `dsn`, `dbUser` and `dbPass`, or with the environment variables
  `AURORA_DB_DSN`, `AURORA_DB_USER` and `AURORA_DB_PASS`. The default is a SQLite file in a private
  per-install folder under the system temp directory (`0700`), and the database file is set to
  `0600`; set `dsn` or `AURORA_DB_DSN` to a `sqlite:/path/outside/docroot/site.sqlite` path for a
  persistent store. A SQLite path inside the project web root is refused. Set
  `AURORA_REVISIONS_TOKEN` (or `token` in `config.php`) to require a token, then put the same value
  in `server.token`.
3b. Protect the endpoint before exposing it. Set `csrfToken` (or `AURORA_REVISIONS_CSRF`) to
  require `X-Aurora-CSRF`, `X-Revisions-CSRF` or `_csrf` on `save` and `remove`, and point
  `authorize` at your own callback `(action, table, column, id, $pdo, $user = null) => bool`; see
  `revisions/auth-example.php` for a session and ownership example. Set `requireAuth` (or
  `AURORA_REVISIONS_REQUIRE_AUTH=1`) to use `server/demo-auth.php` for session login and CSRF, and
  `ownerColumns` (for example `['articles' => 'author_id']`) to limit rows to the signed-in user.
  The endpoint checks `Origin` and `Sec-Fetch-Site`, accepts loopback clients only unless
  `AURORA_DEMO_ALLOW_REMOTE=1` is set, and runs with `AURORA_DEMO_REVISIONS=1` (or the global
  `AURORA_DEMO_ENABLED=1`). `AURORA_REVISIONS_CONFIG` selects another config file.
  `test/revisions-php.mjs` exercises these checks with SQLite.
4. The revisions table (`aurora_revisions`, named by `revisionTable` in `config.php`) is created on
  first use, using the MySQL or SQLite schema for your driver. It stores `id` (the revision's own
  id), `rid` (the content row's id), `t`, `c`, `label`, `author`, `da` and `created_at`. An older
  table gets the `author` column added when the endpoint runs. Your content tables must have an
  `id` column.
5. Serve the page over HTTP. Opening the file directly from disk does not run PHP.

The endpoint needs PHP 8.0 or later with the PDO extension and a driver for your database
  (`pdo_mysql` or `pdo_sqlite`).

### Comments plugin

The `comments` plugin attaches a note to the selected text. The anchor is a `<span>` with an `id`
  such as `aurora-c-1`, so it is kept by the sanitizer and survives `getHTML()` and `setHTML()`. The
  note text is kept by the plugin, keyed by that `id`.

Choosing **Add comment** opens a dialog with a labelled note field that fills the dialog width, the
  same layout as the other dialog fields. The note is typed there, not in a browser prompt.

```js
pluginOptions: {
  comments: {
    author: 'Ana',                       // recorded on new comments
    docId: 'article-42',
    users: [{ id: 'ana', name: 'Ana' }], // optional @mention suggestions
    storage: null,                       // same synchronous adapter shape as revisions
    onChange: function (list) { console.log(list.length + ' comments'); }
  }
}
```

Methods: `add(text)`, `reply(id, text, author?)`, `removeReply(id, replyId)`, `list()`,
  `remove(id)`, `resolve(id)`, `count()`, `summary()`, `exportMarkdown()`, `exportJSON()` and
  `download(filename?)`. Removing a
  comment removes its anchor and keeps the text it marked. `summary()` returns `{ docId, total,
  open, resolved, comments }`, where each comment includes the quoted anchor text as `quote`.
  `exportMarkdown()` returns a Markdown review summary with ISO timestamps (or `''` when there are
  no comments), `exportJSON()` returns pretty JSON of the summary, and `download(filename?)` saves
  the Markdown as a file. The comments popover adds **Copy summary** and **Export .md** buttons,
  disabled when there are no comments. Comments loaded from a storage adapter are validated:
  invalid IDs are skipped, text and author are cleaned, and a missing or invalid time becomes the
  current time, and an older record without replies gets an empty `replies` list. Each comment can
  have a reply thread: the comment panel lists replies with reply and remove controls, and each
  reply has its own id, text, author and time. `reply(id, text, author?)` adds one and
  `removeReply(id, replyId)` removes it; `summary()`, `exportMarkdown()` and `exportJSON()` include
  the replies. Set `users: [{ id, name }]` in `pluginOptions.comments` to show an `@mention` picker
  under comment and reply fields; a mention inserts plain `@Name` text.

### Character limit plugin

The `limit` plugin caps the document and shows the count against the limit. Input that would go over
  the cap is refused, so the editor never holds more than the limit.

```js
pluginOptions: {
  limit: {
    mode: 'characters',                  // or 'words'
    max: 4000,
    warnAt: 0.9,                         // warn at 90% of the limit
    onLimit: function (stats) { alert('Limit reached: ' + stats.max); }
  }
}
```

Methods: `count()`, `remaining()` and `max()`.

### Spell-check plugin

The `spellcheck` plugin adds a toolbar button that turns the browser's own spell checker on or off.
  The choice is saved per editor and restored on load.

```js
pluginOptions: { spellcheck: { enabled: true, lang: 'en-GB', onChange: function (on) {} } }
```

Methods: `enabled()`, `setEnabled(on)` and `toggle()`.

### Block outlines plugin

The `blocks` plugin adds a toolbar toggle that shows each content block with a dotted outline, a
  colour for its type, and a small tag in its top-left corner naming the type (for example
  "Paragraph", "Heading 2" or "Table"). It is useful when you check how a page is structured.

```js
AuroraDocs.create('#editor', { plugins: ['blocks'], pluginOptions: { blocks: { enabled: false, onChange: function (on) {} } } });
```

Options: `enabled` (default `false`, so the outlines start hidden) and `onChange(on)`, called when
  the outlines are shown or hidden.

Methods on the plugin API, from `editor.getPlugin('blocks')`: `enabled()` returns whether the
  outlines are shown, `setEnabled(on)` shows or hides them, and `toggle()` switches them.

The outlines and tags are CSS only and use markers that are removed when the outlines are hidden.
  They are never part of the saved HTML.

### Spreadsheet paste plugin

The `spreadsheet-paste` plugin turns a spreadsheet copied from Microsoft Excel, LibreOffice Calc,
  Google Sheets or Apple Numbers into a real table when it is pasted into the editor. Rows, columns,
  merged cells (`colspan` and `rowspan`), column widths and cell alignment are kept. Office styling
  classes, cell-only attributes and inline sheet formatting are dropped, so the table matches the
  rest of the document.

It runs before the word-processor paste plugin, so a spreadsheet is never sent to the Word or Docs
  options dialog. Content that is not a spreadsheet is left to the other paste plugins.

```js
AuroraDocs.create('#editor', { plugins: ['spreadsheet-paste'], pluginOptions: { 'spreadsheet-paste': { enabled: true, keepWidths: true, headerRow: true } } });
```

Options: `enabled` (default `true`; `false` leaves spreadsheet paste to the default handling),
  `keepWidths` (default `true`, keep the column widths the sheet used) and `headerRow` (default
  `true`, make the first row header cells when it looks like a heading row).

Methods on the plugin API, from `editor.getPlugin('spreadsheet-paste')`: `enabled()` and
  `setEnabled(on)`; `detect(html)` returns the source application name (`'Microsoft Excel'`,
  `'LibreOffice Calc'`, `'Google Sheets'`, `'Apple Numbers'`) or `null`; `convert(html)` returns the
  cleaned table HTML, or an empty string if the input is not a grid.

Cell text is copied as text, never run as HTML, and the result passes through the editor's sanitiser
  before it is inserted. Detection of Google Sheets and Apple Numbers is based on markers that have
  not been checked against real clipboard data from those applications.

### Forms plugin

The `forms` plugin builds an accessible HTML form without leaving the editor. Its toolbar button
  opens a builder modal for the form as a whole: `action` URL, `method` (`POST` or `GET`),
  `target` (`_self` or `_blank`), text direction, privacy mode, an optional name and the submit
  label, then the fields. Each field has a type, a label, a name, a required flag, help text, a
  default value, an autofill hint and type-specific settings: placeholder, options for a select or
  radio group, rows for a textarea, minimum, maximum and step for a number or date, and a pattern
  for text fields.

The builder inserts `<form class="ad-form">` with the fields wrapped in
  `<div class="ad-form-field">`, so a site stylesheet can target it. Labels are real `<label>`
  elements tied to their control, help text is linked with `aria-describedby`, and a group of
  radios or checkboxes uses a `<fieldset>` and `<legend>`. The saved form is ordinary markup; a site
  still needs its own server endpoint for the `action`.

**Lazy builder chunk.** The builder dialogs and their template and draft code are loaded on demand
  from `plugins/forms/forms-builder.js` (or its minified copy under `dist/plugins/forms/forms-builder.min.js`) the first time the builder opens, so
  a page that only uses quick edits does not download them. The shared `AuroraDocs.loadChunk()`
  loader retries a later open after a failed fetch, rejects after 15 seconds when the request never
  finishes, and removes the failed script tag. The full
  bundle inlines the chunk. The plugin API is available as soon as the plugin loads;
  `openBuilder()` and `openBuilder(form)` both return a `Promise<boolean>`: it resolves true when
  the dialog opens and false for a form that is not in the document or a chunk failure, which also
  shows a translated error notice. `editForm(form)` resolves the same way. Pass `builderUrl` when a
  bundler or ES module page does not keep the chunk beside the plugin file.

**Conditional fields.** A field can show only while another field has a given value. The builder
  records that as `data-ad-show-if="field=value"` on the field wrapper, and the plugin shows or
  hides the field as the reader types. The same conditions are applied when a saved document loads
  and after content is replaced, so a reader never sees every field until touching a control.
  Hidden fields are not serialised and are skipped by validation. A condition must name another
  field in the form: a missing name, a self-reference or a loop is refused in the builder and by
  `insertForm()`, instead of hiding a field forever. The `survey` template uses this for its
  "Other" answer.

  The field editor also offers an **Advanced condition** expression. `&` means AND, `|` means OR,
  and terms may use `!=`, `~=` (contains), `^=` (starts with), `$=` (ends with) or a bare field name
  (truthy): `plan=pro & seats!=1`, `source=Other | source=Search`. The editor and the published
  runtime share the same parser; descriptions still show the legacy `field=value` form.

**Validation.** `validate(form)` checks every visible control with the browser's constraint
  validation, writes the plugin's own translated messages, marks the control `aria-invalid`, focuses
  the first problem and announces the summary through the editor's live status output. A submit
  inside the editor is cancelled by default and runs that validation, so a required-field pass never
  navigates away from an unsaved document.

**Submission.** `submit` decides what a submit does while editing:

| Value | Behaviour |
| --- | --- |
| `'block'` (default) | Cancel the submit and validate. The writer saves and opens the published page to send it. |
| `'event'` | Cancel the submit, validate, then emit `formsubmit` on the editor with the destination and values. |

`serialize(form)` returns `{ action, method, target, dir, values }`, where repeated
  names become arrays, disabled or unchecked controls are left out, hidden conditional fields are
  skipped and line endings are normalized the way `FormData` normalizes them. The plugin and the
  runtime share `AuroraFormsRuntime.attributes(form)` for the normalized `action`, `method`,
  `target` and `dir`; `dir` keeps `ltr`, `rtl` or `auto` and is empty otherwise. `submit(form)`
  validates, then emits `formsubmit` with that payload and returns `{ ok, payload }` (or
  `{ ok: false, errors }`). `forms.schema(form)` returns a version-1 description of every field
  (`name`, `type`, `required`, lengths, `pattern`, `options` and the raw `condition`) that a host
  can save next to the form for server-side validation.

**Trust and privacy.** The builder names the host an action sends data to. A cross-origin action
  shows a warning and needs the **I trust this destination** confirmation before the form is
  inserted, so a pasted address cannot quietly receive a reader's answers. `privacy: 'strict'`
  refuses cross-origin actions (unless `allowExternal` is set), refuses field names that suggest
  credentials, payment or identity numbers, and defaults autofill to `off`. Password and file
  inputs are never offered, and the sanitiser drops both types.

**Templates and drafts.** A new form starts blank, contact, sign-up or survey. Template labels,
  option text and default field labels are translated, so a German builder does not insert an
  English form. While a new form is being built, closing the builder keeps the unfinished shape on
  this device; the next builder shows **Restore draft** and **Discard**. Nothing is stored for an
  existing form, and a successful insert clears the draft.

**Direction.** A form can inherit the page's direction or set `dir="ltr"` or `dir="rtl"` itself.
  Labels, help text and option rows are bidi-safe, so a right-to-left form reads correctly inside a
  left-to-right page (and the reverse). The plugin ships English and German strings.

**Published forms.** A saved page has no editor to apply conditions or validate a submit. Load the
  small standalone runtime after the markup (or use the full bundle):

```html
<link rel="stylesheet" href="plugins/forms-runtime/aurora-forms-runtime.css">
<script src="plugins/forms-runtime/aurora-forms-runtime.js"></script>
<script>
  document.addEventListener('aurora:formsubmit', function (event) {
    event.preventDefault();
    fetch('/contact', { method: 'POST', body: new FormData(event.detail.form) })
      .then(function (response) { return response.json(); })
      .then(function (body) { event.detail.settle(body.ok, body.message); })
      .catch(function () { event.detail.settle(false); });
  });
</script>
```

The runtime injects `aurora-forms-runtime.css` from its own script URL when standalone (opt out
  with `data-aurora-no-css`). It applies conditions on load, input, reset and bfcache restore;
  serializes only visible controls; validates with a linked error summary and localized messages;
  and dispatches `aurora:formsubmit` with `{ form, payload, idempotency, settle }`. The runtime adds
  an `_idempotency` hidden field and marks the form busy, so a receiver can discard duplicate sends;
  `pending()` and `settle()` control that state. If no listener prevents the event, a valid form
  keeps its normal native submit, so the runtime never silently disables a form. Call
  `AuroraFormsRuntime.attach(root)` explicitly when the script must run beside an editor.
  `attributes()`, `serialize()`, `validate()`, `submit()`, `parseCondition()` and `conditionHolds()`
  are available too. The example server at `examples/forms-endpoint/server.mjs` shows the server-side checks a
  published form still needs: same origin, schema, required fields, size and field limits, CSRF,
  idempotency, a honeypot and a rate limit.

Right-click a field inside the editor for quick edits: **Edit field**, **Duplicate**, **Add element
  after** and **Remove**. The same actions are available from the builder. The form itself opens in
  the builder from its context menu too. The plugin only runs in HTML markup; email output strips
  form controls, so the profile deactivates it.

```js
AuroraDocs.create('#editor', {
  plugins: ['forms'],
  pluginOptions: {
    forms: {
      defaultAction: '/contact',
      // null allows every type; list the ones the endpoint accepts to narrow the builder.
      allowedTypes: ['text', 'email', 'textarea', 'select', 'checkbox'],
      submit: 'event',        // or 'block' (default)
      privacy: 'strict',      // refuses other origins and sensitive field names
      allowExternal: false,
      drafts: true,
      templates: true
    }
  }
});
editor.on('formsubmit', function (payload) {
  // payload.values, payload.action, payload.method, payload.target, payload.dir
});
```

Options: `defaultAction` (default `''`, prefilled in the builder), `allowedTypes` (default `null`,
  which allows `text`, `email`, `url`, `tel`, `number`, `date`, `textarea`, `select`, `radio`,
  `checkbox` and `submit`), `submit` (default `'block'`), `privacy` (default `'standard'`),
  `allowExternal` (default `false`), `drafts` and `templates` (both default `true`), and
  `builderUrl` (default `''`, meaning the chunk beside the plugin file).

Methods on the plugin API, from `editor.getPlugin('forms')`: `openBuilder(form?)` opens the builder,
  with an existing form to edit or empty for a new one, and returns `Promise<boolean>`;
  `insertForm(config)` inserts a form and returns its element; `editForm(form)` opens the builder
  for an existing form and returns `Promise<boolean>`; `elementAt(node)` returns the form
  field containing a node; `readForm(form)` returns the form's configuration; `forms()` lists the
  forms in the document; `actionInfo(url)` reports where an action sends data (`empty`, `internal`,
  `external` or `invalid`, with its host and origin); `validate(form, { focus, summary })` returns
  `{ valid, errors }`; `serialize(form)` returns the values a submit would send; `submit(form)`
  validates and emits `formsubmit`; and `applyConditions(form)` re-runs the conditional fields.

**Field groups and steps.** The builder's **Steps and groups** section defines up to 12 steps, each
  with a title, and assigns fields to a step (`stepIndex` in the form configuration). A form with
  steps saves each group as an ordinary `<fieldset class="ad-form-step"><legend>…</legend>` inside
  the form; flat forms are unchanged. With two or more steps, `forms-runtime` and the editor show
  one step at a time, add **Next** and **Back** controls, validate the current step before advancing,
  and keep Submit for the last step. Submit validates all fields and opens the first invalid step;
  Enter advances from an intermediate step, and reset returns to step one. `readForm()` includes
  `steps: [{ title }]` and each field's `stepIndex`; existing forms without steps round-trip as
  before.

### OpenStreetMap plugin

Every tile the saved map contains is an editor-only picture: it carries `data-aurora-no-resize`, so
  the image resize overlay ignores it when a writer clicks the map. The attribute is kept by the
  sanitiser, so the map still behaves that way after a reload.

The `map` plugin inserts a map at a chosen location. A toolbar button opens a dialog where the
  writer finds a place by name, clicks the map, or types a latitude and longitude. Confirming
  inserts a static map image at those coordinates, with the OpenStreetMap credit and a link to the
  location on openstreetmap.org.

```js
AuroraDocs.create('#editor', { plugins: ['map'], pluginOptions: { map: { zoom: 14, width: 480, height: 300, searchDelay: 1000 } } });
```

Options: `zoom` (default `14`), `width` (default `480`) and `height` (default `300`) for the
  inserted map in pixels, `tileUrl` and `searchUrl` (the OpenStreetMap tile and place-search
  endpoints), `language` (an optional Accept-Language value for place names, for example `'de'`) and
  `searchDelay` (default `1000`, the milliseconds between search requests).

Methods on the plugin API, from `editor.getPlugin('map')`: `insertMap(lat, lon, opts)` inserts a map
  without the dialog; `search(text)` resolves to a list of `{ name, lat, lon }` and is throttled;
  `tileUrl(lat, lon, zoom)` returns the tile URL the map is built from; `mapUrl(lat, lon, zoom)`
  returns the openstreetmap.org link for a position.

Tiles come from `tile.openstreetmap.org` and place search from `nominatim.openstreetmap.org`. Both
  are used under the OpenStreetMap Foundation's policies: searches are limited to one a second, and
  the credit is always shown. The map is drawn from plain tile images with no map library, and the
  inserted map is an ordinary image, so the saved content does not depend on the live tile server.
  The page must be able to reach both hosts.

### SEO check plugin

The `seo` plugin adds an **SEO check** button. Pressing it checks the content against Google's
  published guidance and marks each problem in place, with no dialog or popover:

- A **busy overlay** with a spinner covers the editor while the check runs. Editing is locked for
  that time (the editable is `contenteditable="false"` and `aria-busy="true"`), then restored. The
  overlay stays up for at least 350 ms, so it is visible even for a fast check.
- Each problem element gets a coloured **outline** and a light **background**. Red marks a problem
  to fix (for example an image with no alt text, or an empty link). Amber marks a suggestion (for
  example a vague link, a file name used as alt text, or a skipped heading level).
- **Hovering** a marked element (or focusing it with the keyboard) shows its description in a small
  tip beside it. The tip is placed at the element's edge, so it does not cover the text.
- Pressing the button again removes all marks and tips.

The marks are attributes that exist only in the live editor. `getHTML()` returns the content without
  them, so a save never contains a mark.

The checks are: a heading level that is skipped, a vague first heading, image alt text (missing, a
  file name, or repeated keywords), link text (empty, or vague such as "click here"), content
  length, and paragraph length. An H1 in the editor is flagged only when `warnH1` is on.

When the Content metadata plugin has stored `cms.meta`, these metadata checks also run: page title
  length (`metaTitleMin`/`metaTitleMax`), description length
  (`metaDescriptionMin`/`metaDescriptionMax`), slug presence and shape, canonical URL and social
  image URL validity, and a missing social image when `requireSocialImage` is on. Metadata findings
  have no document element, so they appear in the report and in a search-result preview panel below
  the editor (title, URL and description); the panel is removed by `clear()`.

```js
AuroraDocs.create('#editor', {
  plugins: ['seo'],
  pluginOptions: { seo: { warnH1: true, minWords: 300 } }
});
```

Options:

- `warnH1` (default `false`): flag an H1 in the editor. Set it to `true` when your CMS adds the
  page's H1 itself, so headings in the editor should start at H2. The editor never requires an H1.
- `minWords` (default `300`): show a notice when the content is shorter. `0` turns it off.
- `checks`: turn individual checks off, for example `{ headingOrder: false, links: false }`. The
  names are `h1`, `headingOrder`, `headingText`, `images`, `links`, `length`, `readability`,
  `metaTitle`, `metaDescription`, `metaSlug`, `metaCanonical` and `metaSocialImage`.
- `metaTitleMin` / `metaTitleMax` (defaults `15` / `60`), `metaDescriptionMin` /
  `metaDescriptionMax` (defaults `50` / `160`) and `requireSocialImage` (default `true`): metadata
  limits and the missing social image warning.
- `onReport(report)`: called after each check with the report. A report has `errors` and `warnings`
  (each an array of `{ level, message, el }`), plus `words`, `h1Count`, `metadata` (the stored
  metadata or `null`) and `preview` (`{ title, url, description }` or `null`).

Methods on the plugin API, from `editor.getPlugin('seo')`:

- `run()`: runs a check and returns a Promise that resolves to the report.
- `clear()`: removes all marks, tips and the search-result preview.
- `visible()` and `setVisible(on)`: show or hide the marks and preview without removing them.
- `preview()`: returns a copy of the last search-result preview, or `null`.
- `setOption(name, value)`: change an option at runtime.

```js
const seo = editor.getPlugin('seo');
seo.run().then(function (report) { console.log(report.errors.length, 'to fix'); });
```

These checks follow Google's guidance on descriptive titles, alt text and link text. They are a
  guide, not a ranking score: Google does not publish an SEO score, and a page can pass every check
  and still rank poorly.

### Google Fonts plugin

The `google-fonts` plugin adds a **Google Fonts** toolbar button. It opens a dialog with a search
  box and a category filter. Each family is shown in its own face. Choosing one loads its stylesheet
  from `fonts.googleapis.com`, adds it to the font menu, and applies it to the selected text.

```js
plugins: ['google-fonts'],
pluginOptions: { 'google-fonts': { weights: '400;700', italic: false, apply: true, preload: ['Roboto'] } }
```

Options: `catalogue` (a list of `{ name, category }` that replaces the built-in list), `weights`
  (default `'400;700'`), `italic` (default `false`), `apply` (default `true`), and `preload`
  (families added to the font menu at start-up, without opening the dialog).

Methods on the plugin: `addFamily(name)` (adds a family from the list and loads it), `families()`
  (the `[name, category]` pairs), and `urlFor(name)` (the stylesheet URL).

The built-in list has 42 common families. Each name was checked against the Google Fonts CSS
  endpoint. Categories are assigned by hand for filtering; they are not taken from Google.

The page's Content-Security-Policy must allow `fonts.googleapis.com` (styles) and
  `fonts.gstatic.com` (font files), or the fonts will not load.

To add a font without the plugin, use the editor's `addFont()` method, or the `externalFonts`
  option:

```js
editor.addFont({ name: 'Lobster', family: "'Lobster', cursive", href: 'https://fonts.googleapis.com/css2?family=Lobster&display=swap' });
```

### Theme selector plugin

The `theme-select` plugin adds a control that switches the theme without reloading. Each theme sets
  CSS custom properties on the editor root. Light, Dark and Sepia are built in.

```js
pluginOptions: {
  'theme-select': {
    current: 'sepia',
    themes: [
      { id: 'light', label: 'Light' },
      { id: 'dark', label: 'Dark' },
      { id: 'brand', label: 'Brand', vars: { '--aurora-bg': '#fff8e7', '--aurora-text': '#2b2118' } }
    ],
    onChange: function (id, theme) {}
  }
}
```

Methods: `themes()`, `current()` and `set(id)`.

### Code-block language plugin

When the caret is in a code block, the `code-lang` control sets its language. The language is stored
  as `data-lang` and as a `language-<name>` class, which is the convention Prism and highlight.js
  use, and the block shows the language name in a label.

```js
pluginOptions: {
  'code-lang': {
    languages: [{ id: 'js', label: 'JavaScript' }, { id: 'python', label: 'Python' }],
    onChange: function (id) {}
  }
}
```

The default list covers common languages. Methods: `languages()`, `getLanguage()` and
  `setLanguage(id)`.

### Table cell styling plugin

Select cells, then use the `cell-style` control to set background colour, border colour, border
  width and text alignment. The styles are inline, so they survive copy and paste.

```js
pluginOptions: { 'cell-style': { colors: ['#ffffff', '#dbeafe', '#fef08a'], borders: [1, 2, 3], onChange: function (styles) {} } }
```

Methods: `apply(styles)` and `clear()`.

### Slash commands plugin

Type `/` at the start of a line, or after a space, to open a menu of block commands. Type to filter,
  use the arrow keys to move, then press Enter or Tab to run the command. Escape closes the menu.
  The `/` and the filter text are removed before the command runs, and the caret is placed in the
  new block so typing continues there. Mid-word slashes such as `1/2` do not open the menu.

The default commands are Paragraph, Heading 1–3, Bulleted list, Numbered list, Quote, Code block,
  Divider and Table (3 × 3). When a plugin that registers a command is loaded, its commands join the
  list under the same translated labels the toolbar uses, so `/chart` and the Chart button run the
  same command.

```js
pluginOptions: { slash: { trigger: '/', max: 10, commands: null } }
```

- `trigger`: the character that opens the menu. Default `'/'`.
- `max`: how many items are shown at once. Default `10`.
- `commands`: replaces the default list with your own. Each item is
  `{ id, label, keywords?, run(ed) }`.

Methods: `commands()` returns the `{ id, label }` list, `add(cmd)` appends a command, `remove(id)`
  removes one, and `close()` hides the menu.

```js
var slash = editor.getPlugin('slash');
slash.add({ id: 'note', label: 'Note', keywords: 'callout', run: function (ed) { ed.insertHTML('<blockquote>Note: </blockquote>'); } });
slash.remove('hr');
```

### Link suggestions plugin

The `link-suggest` plugin adds a **Find a page** search to the link dialog. Typing filters an index
  of your pages, and picking one fills the address and, if the link text is empty, the title.

```js
AuroraDocs.create('#editor', {
  plugins: ['link-suggest'],
  pluginOptions: {
    'link-suggest': {
      pages: [{ title: 'Pricing', url: '/pricing' }, { title: 'Contact', url: '/contact' }],
      // or: endpoint: 'api/pages.php'  (GET ?q=<text>, returns [{title, url}])
      max: 8,
      minChars: 1
    }
  }
});
```

Only `http(s)` and site-relative addresses are accepted from the index. Entries with a `javascript:`
  or `data:` address are dropped, so a bad index cannot insert a script link. Methods:
  `setPages(list)` and `search(text)` (returns a Promise of matches).

### Footnotes plugin

The `footnotes` plugin adds a **Footnote** button. It opens a dialog for the note text and inserts
  a numbered reference at the caret. With the caret in a reference, the button edits that note
  instead, and the reference context menu offers **Edit footnote** and **Delete footnote**. The
  notes are listed at the end of the content in a generated section that cannot be edited.

The dialog shows how many characters remain and accepts Ctrl/Cmd+Enter to save. A character is one
  user-perceived character (a Unicode grapheme), so a toned emoji or a joined emoji sequence counts
  as one. It keeps its text when no caret is available, and an empty note is refused. A note
  longer than the limit shows an error instead of being cut, and the dialog title names the note
  number when you edit it. Previous and Next move through the notes without closing the dialog,
  announce the note number, and keep unsaved text for each note across Previous, Next, Cancel and
  Escape. The error message is linked to the text area with `aria-describedby`.
  Line breaks in the note are kept. Inserting, editing and deleting a note are each one undo step,
  and saving an unchanged note adds no undo step. A delete shows a notice that names Ctrl/Cmd+Z.
  In read-only or locked mode the dialog does not open and the API refuses changes.

The note text is stored on the reference itself, so the notes save, reload and export with the
  content. Numbers follow document order: adding a note earlier in the text renumbers the later
  ones. Each note has a link back to its reference. Click a note in the generated list to edit it,
  or focus it and press Enter or Space. Click its back arrow to return to the reference, and
  Ctrl/Cmd+click a reference to jump to its note. The generated list stays in place when the text
  changes, and it rebuilds only when the references or notes change. Footnote references are not
  offered in the Link dialog or link menu. The sanitizer keeps the notes `section` and its labels.
  Markdown import and export and DOCX import use the same footnote markup.

The saved markup uses standard elements (`sup`, `a`, `section`, `h2`, `ol`, `li`) and the classes
  `footnote-ref` and `footnotes`. Footnote ids carry the editor namespace (`{ns}-fn-1` and
  `{ns}-fnref-1`), so two editors on one page never share a target. Markdown and DOCX round trips
  number notes by document order and keep the text in `data-note`. Methods: `notes()` (returns
  `[{ n, text }]`), `insert(text)`, `edit(n)`, `remove(n)` and `renumber()`.

### Equations plugin

`plugins/math/aurora-math.js` adds **Equation** to the Insert tab. It renders a TeX subset as HTML,
  not as MathML: each formula is a `span.math` with the TeX in `title`, so it survives the
  sanitiser, keeps working when the page's CSS is missing, and copies as text. The same plugin
  converts to Office Math (OMML) for the DOCX writer.

```html
<script src="plugins/math/aurora-math.js"></script>
<script>
const editor = await AuroraDocs.create('#editor', { plugins: ['math'] });
console.log(AuroraDocs.math.toHTML('\\frac{a}{b} + x^2'));
console.log(AuroraDocs.math.toOmml('x^2'));
</script>
```

The supported subset is fractions, superscripts and subscripts, roots, sums and integrals, functions
  (`\sin`, `\log`…), Greek letters, `\left`/`\right` delimiters, matrices and common relations. An
  unsupported command is printed as plain text rather than dropped, so a formula never disappears
  silently.

| API | Meaning |
| --- | --- |
| `AuroraDocs.math.toHTML(tex)` | Sanitised HTML for a formula, with the TeX in `title`. |
| `AuroraDocs.math.toOmml(tex)` | An OMML `<m:oMath>` fragment, used by the DOCX writer. |
| `AuroraDocs.math.fromOmml(xml)` | TeX from an `<m:oMath>` fragment, used by the DOCX reader. |
| `editor.getPlugin('math').insert(tex)` | Inserts a formula at the caret. |

### Link checker plugin

The `link-check` plugin adds a **Check links** button. It marks each problem link in place and keeps
  the marks out of the saved HTML.

It always checks, without any network request:

- a link with no address (this includes `javascript:`, `vbscript:` and `data:` addresses, which the
  sanitiser removes when content loads, so they arrive as empty links),
- an address that is not `http(s)`, `mailto`, `tel`, a site path or an in-page anchor,
- an in-page link (`#name`) whose target id is not in the content. When that link is a figure or
  table reference (`a.ad-xref`), the message says the figure or table is gone instead.

With `checkRemote: true`, each `http(s)` link is also requested: a 404 or 410, or a failed request,
  is reported as broken. The request sends no cookies (`credentials: 'omit'`) and uses HEAD first;
  a same-origin link is never retried with GET, while a cross-origin link may fall back to GET when
  HEAD fails or is refused. Remote checks run only when you press the button or call
  `run({ remote: true })`, one at a time, with a timeout and a cap (`maxRemote`, default 25). A
  browser blocks most cross-site requests, so a link the site will not let the browser check is
  reported as **unknown**, not broken. Opening a document never sends a request.

Methods: `run(options)` and `clear()`. `run()` resolves to a report where `broken`, `unsafe`,
  `unknown`, `policy`, `draft`, `missing` and `redirects` are arrays of links, and `ok` is a
  **count** of the links that passed.

Set `pluginOptions.linkCheck.index` to a page index (a URL or an array of `{ title, slug, url, path,
  status }` rows) to check site paths against it. A path that matches a page whose status is not in
  `indexStatuses` (default `['published']`) is reported in `draft`; a path with no file extension
  that matches no page is reported in `missing`. The index is read once; a failed read skips these
  checks and leaves the other results intact. The plugin declares `content-index` in `requires` and
  reads the index with its loader.

Redirects come from Slug history (`cms.slugHistory`, or the loaded slug-history plugin's
  `redirects()`). If an internal path matches no current page but is an old slug, the link is marked
  as a redirect to the chained current path (up to 10 steps) and added to `report.redirects` as
  `{ text, href, to }`; it is not counted as missing or broken. A current published page still
  counts in `ok`.

### Accessibility checker plugin

The `a11y-check` plugin adds an **Accessibility check** button. It marks problems a writer can fix,
  with the same in-place marks the SEO check uses. Problems are either errors (red) or warnings
  (amber):

- an image with no alt text (error). A decorative image is exempt.
- an empty heading (error),
- a link with no text a screen reader can read (error),
- a skipped heading level, such as H2 straight to H4 (warning),
- a form control with no label, `aria-label`, `aria-labelledby` or wrapping label (error),
- a radio or checkbox group with no `fieldset` and `legend`, or named group role (warning),
- a duplicate `id` in the document (warning),
- a table with no header cells, or a header row made of data cells (warning),
- a table scope mismatch: scope on a `td`, an invalid scope value, or a column scope outside `thead` (warning),
- a collapsible block with no summary, or an empty one (error),
- text below `minFontPx` (default 12) in paragraphs and list items (warning),
- text with low colour contrast (warning): 4.5:1 for normal text and 3:1 for large text (24px,
  or 18.66px bold), measured from the rendered colours over the effective background.

Each check can be turned off with `checks: { headingOrder: false }`; the check names are
  `altMissing`, `headingOrder`, `headingEmpty`, `linkEmpty`, `formLabels`, `formGroups`,
  `duplicateIds`, `tableHeaders`, `tableScope`, `detailsLabel`, `detailsEmpty` and `contrast`.
  `minFontPx: 0` turns the font check off. The checks follow WCAG 2.2. Hidden elements, watermarks
  and editor UI are skipped.

Methods: `run()`, `clear()`, and `setOption(name, value)`. `run()` resolves to a report where
  `errors` and `warnings` are **arrays** of findings (use `.length` for a count).

### Revision diff

The revisions panel has a **Compare** button on each revision. It compares that revision with the
  current content and shows a panel with the added words (underlined in green) and the removed words
  (struck through in red), with the counts in the header.

The comparison is word by word on the text. A change that is only formatting (bold, italic, a link's
  address) does not appear in the word diff, because the words are the same; the panel also lists
  the changed block and formatting tag counts and attribute changes, and shows a read-only
  side-by-side view of the sanitised HTML of both versions, with deleted and added words marked.
  The panel never runs revision markup as script. Each editor keeps its own compare panel;
  Escape or the close button closes it and returns focus to the button that opened it. The panel
  and its added/removed highlights follow the light, dark and high-contrast theme variables.

Programmatic use: `editor.getPlugin('revisions').compare(aId, bId)`, where either id can be
  `'current'`. It works in local mode and in server mode (it uses the same `get` request as
  Restore). Each comparison is shown in the panel and resolves to `{ segments, added, removed,
  structure }`, where `structure` has changed `blocks` and `formatting` tags as
  `{ tag, before, after }` entries and changed attributes such as image alt text or link addresses
  as `attributes: [{ tag, attribute, before, after }]`. Elements are aligned by id or a stable
  identity attribute (image source, link address, audio/video source or time date) in document
  order, so an insertion or deletion does not shift later elements. Attributes of an inserted or
  deleted element have `null` on the missing side.

### Text direction plugin

The `direction` plugin sets the direction of text for right-to-left languages (Arabic, Hebrew,
  Persian, Urdu). It adds one **Text direction** dropdown to the toolbar. Its list holds **Left to
  right**, **Right to left**, **Detect from text** (`auto`) and **Default direction**, which clears
  the block's direction. The direction of the block at the caret is marked in the list.

The dropdown writes a real `dir` attribute on the selected blocks, which browsers and screen readers
  use. Right-to-left text then aligns to the right: the editor content aligns to its start edge. The
  direction on each block is saved with the content.

The direction of the whole document is kept in the editor's data store, under `dir`, and is not part
  of the saved HTML. Save `editor.getData('dir')` with your document, and set it back on load with
  `setDocumentDir()` or `setData('dir', 'rtl')`.

Options: `defaultDir: null` (`'ltr'`, `'rtl'` or `'auto'`), `blockControls: true` (set `false` to
  hide the block buttons). Methods: `setBlockDir(dir)` (`'ltr'`, `'rtl'`, `'auto'`, or `null` to
  clear), `setDocumentDir(dir)`, `blockDir()`. An unknown direction value is refused.

### Track changes plugin

The `track-changes` plugin records edits so a reviewer can accept or reject them. It is **off by
  default**: with it off, the editor behaves as before. Turn it on with the **Track changes** button
  or `setEnabled(true)`. While it is on, typed text is kept as an insertion (`<ins>`), and deleted
  text stays in the document as a deletion (`<del>`) instead of disappearing.

The saved HTML keeps `<ins>` and `<del>` while tracking is on, because they are the record of the
  changes. **Accept all** removes the deletions and keeps the insertions as plain text.

Formatting changes are tracked too. While tracking is on, bold, italic and the other inline formats,
  alignment and block type changes are marked with the `ad-fmt-mark` class and a JSON `title`
  carrying the author, time and previous state. Accepting keeps the new format and clears the mark;
  rejecting restores the previous format or block. Format marks appear in `changes()`, `authors()`,
  accept and reject, next and previous navigation, and survive saving through the sanitiser.

Options: `enabled: false`, `author: ''`, `onChange: fn(on)` (called when tracking is switched on or
  off). Methods: `enabled()`, `setEnabled(on)`, `toggle()`, `changes(filter?)` (the list of marked
  changes), `authors()` (returns `[{ author, count }]` in first-seen order), `accept(el)`,
  `reject(el)`, `acceptAll(filter?)`, `rejectAll(filter?)`, `next(filter?)`, `prev(filter?)` (move
  to the next or previous change) and `clearEmptyMarks()`. A filter is `{ author: 'Ada' }` or the
  author name as a string. Each mark keeps its author and ISO timestamp in the allowed `title`
  attribute (`author · timestamp`) so the metadata survives saving; `data-author` is also set in the
  live editor for styling and older markup. `acceptAll`, `rejectAll`, `next` and `prev` act only on
  changes that match the filter when one is given.

Typing inside a deletion is recorded as an insertion after the deletion run, whether one character
  or several. Consecutive deletions by the same author merge into one `<del>`. Pasting inside a
  deletion is recorded the same way: the pasted text becomes one `<ins>` after the deletion run. A
  paste outside a deletion is tracked as an ordinary insertion.

### Server-backed mentions

The `mention` plugin can search people on your server instead of a fixed list. Set `endpoint`:

```js
pluginOptions: { mention: { endpoint: 'api/people.php', minChars: 1 } }
```

As the person types after `@`, the plugin sends `GET endpoint?q=<text>` after a 200 ms pause. The
  response must be a JSON array of `{ id, name }`. Each entry is checked: it needs a non-empty name
  (up to 100 characters) and an id (up to 64 characters). Anything else is dropped, and a failed or
  non-JSON reply shows an empty list. Names are shown as text, never as markup.

An older reply never replaces a newer one. The server decides which people match; the plugin does
  not filter a server reply again. Without `endpoint`, the plugin uses the `users` list as before.

The server endpoint is yours to write and secure: check the caller's access, and filter by `q` on
  the server.

### Drag and drop and Office paste

**Drag and drop.** Drop one or more image files onto the editor to insert them at the drop point.
  Each image is embedded as a data URI, so it travels with the content. The `threshold` option below
  does not apply to dropped images. Files that are not images are ignored, and a drop that contains
  files never opens the file in the browser.

**Office paste.** The `office-paste` plugin recognises HTML copied from Word, Google Docs and
  LibreOffice. When you paste such content, a dialog asks what to keep before anything is inserted.
  It keeps headings, lists, tables, inline styles (bold, italic, colour, size, alignment), links and
  images, each of which you can untick. Plain text pastes and other HTML are not affected.

Word review marks are kept too: `<ins>`/`<del>` and Word `mso-element` insertion or deletion runs,
  including OOXML `w:insText`/`w:delText` elements, become safe `ins.docx-ins`/`del.docx-del` marks
  with the author in `title`, so the track-changes plugin sees them. Field codes drop the instruction
  between `field-begin` and `field-separator` and keep the result; a HYPERLINK field becomes a safe
  link when its target is `http(s)`, `mailto`, `tel`, a fragment or a relative path. Word numbered
  and bulleted list paragraphs become nested `<ol>`/`<ul>` lists from the pasted `@list` definitions
  (or the visible marker when no definition exists), with the marker text removed. Word comment
  references and `mso-element:comment` bodies become `span.docx-comment` anchors with the note text
  in `title`; when the `comments` plugin is loaded, the inserted anchors are passed to its `add()`
  API. Without that plugin the safe titled span remains.

**Paste as plain text.** Press Ctrl+Shift+V (Cmd+Shift+V on a Mac) to paste the clipboard as plain
  text. The formatting, links and images are dropped, and the text keeps its line breaks. The
  character limit still applies. An ordinary paste is unchanged, and the next paste after a plain
  paste is ordinary again. Plugin paste hooks receive `ctx.plain` set to `true` for these pastes, so
  a hook that works on HTML should return early when it is set. The options are:

| Option | Default | Effect |
| --- | --- | --- |
| `headings`, `lists`, `tables`, `links` | `true` | Keep that structure. When off, the text stays and the structure is removed. |
| `styles` | `true` | Keep inline bold, italic, colour, size and alignment. |
| `images` | `true` | Import pictures. When off, they are removed. |
| `imageMode` | `'data'` | `'data'` embeds each picture in the document. `'reference'` keeps its original URL or path. `'skip'` drops the pictures. |
| `threshold` | `20000` | With `imageMode: 'data'`, pictures larger than this many bytes are kept as references instead of being embedded, so one large paste cannot bloat the document. Set `0` to embed every picture. |
| `stripFonts` | `false` | Remove the font-family names that Office sets. |

```js
AuroraDocs.create('#editor', {
  plugins: ['office-paste'],
  pluginOptions: { 'office-paste': { imageMode: 'reference', stripFonts: true } }
});
```

With `imageMode: 'data'`, remote pictures are fetched without cookies and must return a raster
  image (`image/png`, `image/jpeg`, `image/gif`, `image/webp` or `image/bmp`). Other responses are
dropped, and pictures over `threshold` stay as references.

The example `examples/office-paste.html` shows both features, with a drop target and a working
  Office paste.

### Content metadata and taxonomy plugin

`content-meta` keeps the page-level fields a CMS needs out of the document body: a slug, an excerpt,
  a canonical URL, a social image and a list of tags. The toolbar command opens a form; nothing is
  inserted into the content, so the fields cannot break the layout. Values live on the editor
  (`ed.setData('cms.meta', values)`) and are read back with `getPlugin('content-meta').asJSON()`,
  which returns `{ slug, excerpt, canonical, socialImage, tags }`. A change emits
  `contentmeta:change`. The slug must be lower-case words joined by hyphens, and the two URLs must
  be absolute `http(s)`; an invalid field is reported beside it and the form stays open. Tag
  suggestions come from `pluginOptions.contentMeta.suggestions`. A host saving the page writes the
  JSON beside the HTML; the plugin deliberately does not invent a backend.

The dialog also shows a search and share preview: the title (from `options.title` or the first
  heading), the address (the canonical URL or `https://example.com/` plus the slug) and the excerpt.
  It updates as the fields change, so a bad title or a missing excerpt is visible before saving.

A shared term list lives in `cms.taxonomy` (`{ terms: [...] }`). The dialog lists the terms with an
  Add field and a Remove button on each; the tag datalist offers the terms beside the configured
  suggestions. `terms()` returns the list and `setTerms(list)` replaces it (up to 500 terms of 64
  characters, case-insensitive duplicates removed); a change emits `taxonomy:change`. Tags are
  capped at 50 and terms at 500, the same limits the example host checks; when the cap drops an
  entry the dialog says so and stays open instead of cutting the list without a word. Pass
  `pluginOptions.contentMeta.terms` to seed the list, or `termsUrl` for a same-origin JSON file
  `{ terms: [...] }` read once when the stored list is empty.

### Media library plugin

`media-library` is the image picker a CMS otherwise asks authors to replace with raw URLs. It reads
  an index of `{ id, name, src, alt, caption?, width?, height? }` entries (default
  `plugins/media-library/content/index.json`), shows a searchable grid, and inserts a
  `<figure class="ad-media">` with the image's `alt`, optional `width`/`height` and an optional
  `<figcaption>`. An entry with no caption inserts no empty caption. The index is normalised: ids
  must be simple, `src` must be relative and inside the folder, and duplicate or unsafe rows are
  dropped rather than rendered. The picker lets the writer edit the alt text (required) and caption
  before insertion. The plugin exposes `items()`, `insert(id, { alt, caption }?)` and `refresh()`.
  Set `pluginOptions.mediaLibrary.index` to use a different folder; the same-origin index is fetched
  when the dialog opens, so a new image appears without a code change.

### Workflow plugin

`workflow` adds the publishing state a CMS edits before it saves: `draft`, `in-review`,
  `scheduled` or `published`, a publish time, a reviewer and a note, plus an audit trail capped at
  50 entries. It stores the state with `ed.setData('cms.workflow', state)`, emits `workflow:change`
  and shows the current status in a badge beside the toolbar. The panel opens from the toolbar
  command. Scheduling requires a future date; publishing without one stamps the current time. With
  `pluginOptions.workflow.requireReviewer`, a document cannot move from review to published until a
  reviewer is named. The API is `get()`, `set(patch)`, `status()`, `publish()`, `history()` and
  `locked()`. Nothing is sent anywhere: a host listens for the event or reads the data when it
  saves.

With `pluginOptions.workflow.lockStatuses` (default `['in-review']`), the editor becomes read-only
  while the document has one of those statuses, so a reviewer cannot approve text that changes
  afterwards. Leaving the status releases the lock only when the plugin set it; a read-only state
  the host set is left alone. `locked()` reports whether the workflow holds the lock.

### Content index module

`content-index` is a module, not a plugin: the plugins that read an index declare it in
  `requires` and use its global, `AuroraContentIndex`, instead of repeating the same code. It
  fetches a same-origin JSON file (`load(url)`, which resolves `null` on any failure), reads the
  row array from a reply (`rows(data, key)`), caches one read (`source(read, parse)`), trims and
  caps text (`text`), checks a simple id (`id`), a relative asset path (`assetSrc`) and a site path
  or URL (`sitePath`, `siteUrl`), builds an element (`make`), escapes text (`escapeHtml`), derives a
  folder from a URL (`folderOf`), and draws a single-select list dialog with its search box, status
  line, arrow keys and pick button (`picker`). The picker also accepts `searchUrl` — a URL template
  with `{q}`, or a function that returns a URL — and then asks a server for `{ items: [...] }` when
  the query has two or more characters; a failed request keeps the local rows. A reply row that is
  not an object with an id, or whose row builder throws, is skipped, so a bad server row cannot
  break the dialog. It has no command, no per-editor API and no options, so it adds no UI of its own.

### Content links plugin

`content-links` inserts a link to a page of your site without asking the author to paste a URL. It
  reads a page index of `{ id, title, path, status?, summary? }` entries (default
  `plugins/content-links/content/index.json`), shows a searchable list, and inserts
  `<a href="...">title</a>` at the caret. An entry with a missing or duplicate id, a missing title,
  or an unsafe path is dropped. Paths must start with `/` (not `//`) or be a full `http(s)` URL. The
  picker exposes `pages()`, `insert(id)` and `refresh()`, and emits `content-links:insert`. Set
  `pluginOptions.contentLinks.url` to use another index; the same-origin file is read when the
  dialog opens. For a large site, set `pluginOptions.contentLinks.searchUrl` to a server search
  endpoint (`{q}` is replaced by the query, or `?q=` is appended) that answers `{ items: [...] }`
  with the same rows.

### Slug history plugin

`slug-history` watches the `content-meta` plugin and records every slug change in `cms.slugHistory`
  (`{ current, entries: [{ from, to, at }] }`, newest first, capped at `max`, default 100). A host
  reads `redirects()`, which returns `{ from, to }` pairs with the configured `prefix` (default
  `/`), and writes its server rules from them. The toolbar command lists the pairs and can clear
  the history. The API is `current()`, `history()`, `redirects()`, `rules(format)` and `reset()`;
  a change emits `slughistory:change`. `rules()` writes the history as server rules: `htaccess`
  (default, `Redirect 301 /old /new`), `nginx` (`rewrite ^/old/?$ /new permanent;`) or `json`.
  Clearing the slug removes the address; it adds no redirect. Nothing is written into the document
  and nothing is sent anywhere.

### Translations plugin

`translations` keeps the links to the other language versions of a page beside the body, in
  `cms.translations` (`{ source, versions: [{ locale, id, title, url }] }`, one entry per locale,
  newest first, capped at 20). The dialog lists the linked versions and adds or removes one; the
  source language is chosen from `locales` (default `['de','fr','es']`). Locales must be lower-case
  language tags, a title is optional up to 120 characters, and the address may be a `/path` or a
  full `http(s)` URL. The API is `get()`, `set(value)`, `link(entry)`, `unlink(locale)` and
  `locales()`; a change emits `translations:change`. Each linked version with an address has a
  **Compare** button. It reads that page, compares its text with the current document and shows the
  added and removed words with counts in the dialog. A version with no address cannot be compared.

### Relations plugin

`relations` stores the pages related to this one in `cms.relations` (`[{ id, title, path }]`, order
  kept, capped at 20). It reads a page index of `{ id, title, path, summary? }` entries (default
  `plugins/relations/content/index.json`) and shows a searchable list with toggles. Unsafe,
  duplicate or incomplete rows are dropped. The API is `get()`, `set(list)`, `add(id)`,
  `remove(id)` and `items()`; a change emits `relations:change`. Set `pluginOptions.relations.url`
  to use another index.

### Publish queue plugin

`publish-queue` is the list of scheduled documents a host's job acts on. It reads
  `{ id, title, publishAt, status?, url? }` entries (default
  `plugins/publish-queue/content/index.json`), sorts them by time and marks a `scheduled` entry as
  due when its `publishAt` has passed. `publishAt` must be an ISO date-time with a zone
  (`2030-01-01T09:00:00Z` or `2030-01-01T10:00:00+01:00`). A value without a zone would be read in
  the reader's own zone, so two operators would disagree on what is due, and the row is dropped. A
  day that does not exist, such as `2026-02-30`, is dropped too: the browser would move it to March.
  A row with a bad id, title, URL or date, or a duplicate id, is dropped too. The dialog says how
  many rows it skipped and lists each one with the reason (unsafe id, duplicate, missing title,
  missing date or zone, unsafe address). `scripts/publish-worker.mjs` applies the same rules, and a
  check runs both on one fixture, so the queue and the publishing job cannot disagree about which
  rows exist.

  The dialog shows the due count, a filter (All, Due now, Overdue, Draft, In review, Scheduled,
  Published), a search over the title, id and address, and a **Refresh** button, and it reads the index again each
  time it opens. Due entries come first under a **Due now** heading, then the rest under **Later**,
  each group earliest first, so the operator sees the work that needs attention first. A row shows
  its title as a link when the entry has a `url`, its status, the exact time and how far that time
  is from now (`3 weeks ago`). A due row more than a day past its time is marked
  **Overdue**, and the due count names how many are overdue. A published row shows when it went out
  when the row has a `publishedAt`. Published entries are hidden by default and the dialog says how
  many it hides. **Copy due list** puts the due titles, times and page addresses on the clipboard. The two
  lists scroll on their own and give up height until the dialog fits the window, and they are
  measured again when the window is resized while the dialog is open, so a few hundred entries never
  push the footer off the screen or disappear below the fold. A redraw keeps each list where the
  operator scrolled it, and each list takes keyboard focus so a long queue scrolls without a mouse
  and a screen reader can read it row by row.

  The dialog stays current while it is open: it repaints when the next entry falls due and updates
  the relative times every 30 seconds, so a row does not sit under **Later** after its time. A read
  shows the index it came from and when, and marks the list old after `staleMs`. An invalid
  `timeZone` is named, and the times then use the browser zone. If the reply's `Date` header differs
  from the browser clock by a minute or more, the dialog names the difference and uses the server
  time for **due**, so a laptop with a wrong clock cannot publish early. The badge follows the clock
  with no dialog open, shows `!` when the index cannot be read, and names the next due time as a
  fixed local time, so the text does not age while it waits. A hidden tab does not read the index on the timer, and the badge is read again when the tab
  comes back, so an entry the host published while the tab was hidden leaves the count. If that
  read fails, the badge keeps the last count but marks it old until a read succeeds, so a stale
  number is not shown as current.

  A very large group is capped at `maxRows` (1000 by default); the dialog says how many of how many
  it shows and the search narrows the rest. The cap keeps the DOM small on a queue with thousands of
  rows.

  **Notify next step** is enabled only when `pluginOptions.publishQueue.endpoint` is set and
  something is due. The first click asks and the second sends. Before it sends, the plugin reads the
  index again, so a cancelled entry is not in the notice. The POST carries `{ due: [...], noticeId }`
  as JSON. Above 200 due entries it carries `{ ids: [...], total, compact: true }` instead, which a
  host with the index can use as it is. The prompt expires after `confirmMs`, and a notice that takes
  longer than `notifyMs` is aborted so the button can be used again. `noticeId` is built from the
  endpoint and the due list, not the clock, so a retry after a timeout carries the same id and the
  host can ignore the repeat; the reference host records it under `notices.json`. The page also
  remembers the list it sent in this tab and does not send the same one again until it changes, also
  after a reload.

  The request carries no secret: the page is public, so authenticate the browser with a session
  cookie and add any bearer token on your server. A cross-origin `endpoint` gets no cookie, because
  the POST uses `credentials: 'same-origin'`; the dialog warns about that. The plugin never publishes
  anything itself.

  Options under `pluginOptions.publishQueue`:

  | Option | Type | Default | Meaning |
  | --- | --- | --- | --- |
  | `index` | string | `plugins/publish-queue/content/index.json` | The queue file. |
  | `endpoint` | string | `''` | Where a notice is POSTed; empty disables the notice. |
  | `timeZone` | string | `''` | An IANA zone for the times the dialog shows, for example `Europe/Berlin`. Empty uses the browser zone, which the dialog names. |
  | `refreshMs` | number | `0` | Milliseconds between reads while the dialog is open; below 1000 turns it off. |
  | `confirmMs` | number | `10000` | How long the second-click prompt waits before it resets; below 1000 is raised to 1000. |
  | `notifyMs` | number | `10000` | How long a notice POST may take before it is aborted; below 250 is raised to 250. |
  | `staleMs` | number | `900000` | How old a successful read may be before the dialog calls it old; below 60000 is raised to 60000. |
  | `maxRows` | number | `1000` | Rows drawn per group; below 50 is raised to 50. The rest are reachable through the search and the note says how many are shown. |

  The API is `list()`, `due(now?)`, `refresh()` and `notify()`. A failed read resolves `null`, not
  `[]`, so a host can tell a broken index from an empty queue. A successful POST emits
  `publish-queue:notify` with `{ due, noticeId }`. `notify()` resolves `false` with no endpoint, with
  nothing due, when the due list has not changed since the last notice, when the index cannot be
  read, or when the POST fails or times out.

### Preview plugin

`preview` shows the sanitised `getHTML()` in a sandboxed iframe with its own reading styles, so the
  author sees the page without the toolbar and field outlines. The iframe has `sandbox=""`: links
  are not followed and scripts do not run. `previewUrl` adds an **Open in new tab** button for a
  live page, `baseUrl` sets a `<base href>` so relative images and links resolve against the page
  instead of the editor, and `styles` appends CSS to the built-in sheet. Only relative,
  protocol-relative or `http(s)` addresses are used for `previewUrl` and `baseUrl`; other schemes are
  ignored. The API is `html()` (the full document string) and `open()`.

### Media files plugin

`media-files` is the picker for assets that are not pictures. It reads
  `{ id, name, src, kind, description? }` entries (default
  `plugins/media-files/content/index.json`), where `kind` is `pdf`, `video` or `audio` and `src` is
  relative to the index folder. A PDF is inserted as a link, video and audio as a player with
  `controls`. Unsafe paths, unknown kinds and duplicate ids are dropped. The API is `items()`,
  `insert(id)` and `refresh()`, and an insert emits `media-files:insert`. Set
  `pluginOptions.mediaFiles.index` to use another folder, and `pluginOptions.mediaFiles.searchUrl`
  to a server search endpoint that answers `{ items: [...] }` for a large library.

### Sitemap plugin

`sitemap` builds `sitemap.xml` and an RSS 2.0 feed from a page index of
  `{ path, lastmod?, changefreq?, priority?, title? }` entries (default
  `plugins/sitemap/content/index.json`). Paths must start with `/` and carry no query or fragment;
  `lastmod` is a real `YYYY-MM-DD` date; `priority` is between 0 and 1. Invalid rows are dropped.
  The dialog previews the XML, copies it and downloads `sitemap.xml`; `siteUrl` prefixes relative
  paths, and an empty site URL writes relative links. The API is `pages()`, `xml(siteUrl?)`,
  `rss(siteUrl?)` and `refresh()`.

### Phones and small screens

Below 640px the side toolbars become a wrapping row above the content, and the toolbar's icon
  buttons hide their text labels; each button keeps its accessible name. The status bar stacks, with
  the notice above the counts, both spanning the full width. The search bar spans the full width.
  Dialogs fit the screen and scroll within it. On touch devices (`pointer: coarse`) buttons and
  dialog controls are at least 40px tall.

## Word documents, printing and PDF

`plugins/docx/aurora-docx.js` adds **Import .docx…**, **Export .docx** and **Print preview** to the
  File menu. The reader handles headings, inline bold/italic/underline, hyperlinks, nested ordered
  and unordered lists, tables and embedded images in a standard DOCX package. The writer produces a
  valid OOXML package with the same features, and Print uses the browser's print dialog (choose
  *Save as PDF*). The plugin is dependency-free; reading a compressed package needs
  `DecompressionStream`, available in current Chrome, Edge, Firefox and Safari.

```html
<script src="plugins/docx/aurora-docx.js"></script>
<script>
const editor = await AuroraDocs.create('#editor', { plugins: ['docx'] });
const file = await editor.getPlugin('docx').exportFile('letter');
// or: await editor.getPlugin('docx').importFile(input.files[0]);
</script>
```

| API | Meaning |
| --- | --- |
| `importBuffer(arrayBuffer)` | Replaces the document with the package's content. |
| `importFile(file)` | Reads a `File` and imports it; resolves when finished. |
| `exportBuffer({ gate, pageSetup })` | Resolves with a `Uint8Array` DOCX package. `gate` is `'off'` (default), `'warn'` or `'block'`; a blocking gate rejects when the accessibility report has an error. `pageSetup` overrides print page settings for this export. |
| `exportFile(name, { gate, pageSetup })` | Downloads the current document as `<name>.docx`. |
| `exportReport()` | The accessibility report for the current document: `{ issues, lang }`, each issue with `level`, `message` and the element it concerns. |
| `importReport()` | Counts and dropped parts from the last import. |

The import is sanitised like any other content and is one undoable change. The document is replaced,
  so keep a copy or prompt the writer first; the menu item says so. On export, remote pictures are
  fetched without cookies. Only responses with an allowed image type (`image/png`, `image/jpeg`,
  `image/gif`, `image/webp` or `image/svg+xml`) up to 8 MiB are embedded; others are left out.

Archives are treated as untrusted input. The reader rejects a package with more than 512 entries, an
  entry over 32 MiB, more than 64 MiB expanded in total, a suspicious compression ratio, or a path
  that is absolute or contains `..`. `importReport()` returns the counts from the last import
  (`headings`, `paragraphs`, `lists`, `tables`, `images`) and `dropped` for parts a browser editor
  does not represent, so a host can warn about lost content. Headers, footers, footnotes, endnotes,
  comments, page breaks, list `type`/`start`, tracked changes (`ins`/`del`), image alt text and the
  document language are kept:

| DOCX part | In the editor |
| --- | --- |
| Header / footer | A `.docx-header` / `.docx-footer` block; exported back to `w:headerReference`/`w:footerReference` parts. |
| Footnote / endnote | `sup.footnote-ref` pointing at a notes `section.footnotes`, with `id` and `href` between them. |
| Comment | `span.docx-comment` with the comment text in `title`. |
| Page break | `hr.page-break`. `editor.insertPageBreak()` and the `pageBreak` command insert one. |
| Tracked change | `ins`/`del` export as `w:ins`/`w:del` when tracked changes are on. |
| Image description | `alt` exports as `descr`. |
| Language | The document `lang`, and an inline `lang` on a run, export as `w:lang`. |

A writer that only needs plain paragraphs and headings is unaffected; the extra parts are inert
  `div`s and `span`s that the sanitiser allows.

```js
const docx = editor.getPlugin('docx');
const report = docx.exportReport();          // { issues, lang }
await docx.exportFile('letter', { gate: 'warn' }); // warns, still exports
await docx.exportFile('letter', { gate: 'block' }); // rejects if an image has no alt text
```

**Page setup on export.** `exportBuffer` (and `exportFile`) reads page setup from the `printLayout`
  editor data written by the print-layout plugin, then the core `print` option, then `pageSetup`
  passed to the export call. Page sizes A4, Letter, Legal, A5, A3, B4 and B5, an optional
  landscape/portrait suffix, and CSS width/height pairs map to Word page size; margin strings with
  one to four values or `{ top, right, bottom, left }` map to Word margins. `pageSetup` can also set
  `mirrorMargins: true`, a `gutter` length and running `header`/`footer` text or slot objects;
  first-page and even-page overrides and the title header apply when no imported header or footer
  block is present. Without any settings the export keeps A4 with 1134-twip margins.

`editor.printPreview()` opens the same paged document in a clean window with a **Print** button;
  `editor.print({ preview: true })` does the same. Both hide the preview bar when the browser
  prints. The document has no inline script or event handler, so it runs under the Content
  Security Policy in the guide.

Page setup comes from the `print` option; `title` names the document in headers and PDF bookmarks:

```js
AuroraDocs.create('#editor', {
  title: 'Quarterly review',
  print: {
    pageSize: 'A4',
    margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
    header: 'Acme Ltd — {title}',
    footer: 'Confidential',
    pageNumbers: true
  }
});
```

| `print` option | Default | Meaning |
| --- | --- | --- |
| `pageSize` | browser default | Any CSS page size, for example `'A4'`, `'letter'` or `'210mm 297mm'`. With no header, footer or page numbers, `'auto'` keeps the browser default. When the paginator creates page boxes, `'auto'` uses A4. |
| `margin` | browser default | A CSS margin string, or `{ top, right, bottom, left }`. |
| `header` | `null` | Running header text or `{ left, center, right }`. `{title}`, `{date}`, `{url}` and `{author}` are replaced. |
| `footer` | `null` | Running footer text or `{ left, center, right }`, same tokens. |
| `pageNumbers` | `false` | Prints page numbers on every page. |
| `pageNumberFormat` | `'Page {page} of {pages}'` | Page number template with `{page}`, `{pages}` and `{total}`; `{pages}` and `{total}` both show the last page number, including `pageNumberStart`. |
| `pageNumberStart` | `1` | Number printed on the first page. |
| `firstPage` | `null` | Overrides for page 1: `{ header, footer, pageNumbers }`. |
| `evenPage` | `null` | Overrides for even pages: `{ header, footer, pageNumbers }`. |
| `author` | `''` | PDF author metadata and the `{author}` token. |

The generated document gives headings `bookmark-level` so a PDF has an outline, sets title,
  language, generator and author metadata, and marks each page box for assistive tools. When page
  decoration is needed it lays the content out into page boxes in every browser, repeats headers
  and footers, keeps table headers and footers, splits long content, keeps headings with the next
  block, scales oversized media, preserves list numbering and unique IDs, and honors page-break
  classes, `data-page-break` and inline break styles. Browsers do not expose their default paper
  size, so with page boxes `pageSize: 'auto'` uses A4; set `pageSize` to the paper size you print
  on. With no page decoration, `'auto'` keeps the browser's default page size.

## Collaboration

Peers must share a markup profile. Every message carries the sender's `markup`; a patch or snapshot
  from an editor in another profile is not applied (that would flatten it), and the mismatch is
  reported through the `collab-markup` event with `{ client, local, remote }` and a notification.

`plugins/collab/aurora-collab.js` is an optional adapter for two or more editors in one room. It
  sends revision patches, presence names, caret offsets and full selection ranges, and falls back
  to a snapshot when a client cannot apply a patch. With no `url` it uses `BroadcastChannel`, which synchronises tabs of
  the same origin without a server. With a `url` it uses a WebSocket relay.

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['collab'],
  pluginOptions: {
    collab: { room: 'draft-42', name: 'Ada', color: '#4f46e5' }
  }
});
```

The relay is deliberately small: every client sends JSON and the server broadcasts each message
  unchanged to every other socket in the same room. No message is trusted to carry an identity; the
  server should attach the authenticated user and ignore a client-supplied one. The plugin validates
  every incoming message before use: known type, valid client id and markup profile, finite
  non-negative integer revisions and splice offsets, splice bounds against the current HTML, a 2 MB
  HTML cap, and presence name, hex colour, offset and selection-range checks (`from` and `to` are
  non-negative integers with `from <= to`). Invalid messages are ignored. Presence sends `offset`
  plus `from` and `to` for a selection; peers see a remote caret and a translucent highlight over
  the full range, and older peers that send only `offset` still work. Set `observer: true` for a
  read-only viewer: the plugin sets the editor read-only where supported, receives snapshots,
  patches and presence, and sends hello, presence and request messages but never patches, snapshots
  or markup. `observer()` reports whether the mode is on. The
  adapter is not a CRDT: simultaneous edits are reconciled by asking for the newest snapshot, and the
  editor reports "Document changed elsewhere; synced to the latest version" rather than losing a
  change silently. Store the authoritative document on the server as well; a snapshot is not
  durable storage.

| Option | Default | Meaning |
| --- | --- | --- |
| `room` | `'default'` | Room name. BroadcastChannel prefixes it; a relay uses it for membership. |
| `url` | `null` | WebSocket relay. Omit for same-origin tabs. |
| `name` | `'Guest'` | Presence label. |
| `client` | random | Stable client id for this editor. |
| `color` | `'#4f46e5'` | Caret and chip colour. |
| `observer` | `false` | Read-only viewer mode: receive changes and presence, send no edits or markup. |
| `debounce` | `180` | Milliseconds between patch sends. |
| `endpoint` | `null` | Optional REST snapshot URL. A GET with `?room=` loads `{ rev, html }`; a debounced POST stores the same shape. |
| `token` | `null` | A bearer token or a function returning one. REST calls send `Authorization: Bearer …`; the WebSocket sends `aurora-token.<base64url>` as a subprotocol (not in the URL). |
| `csrf` | `null` | CSRF token or a function returning one, sent as `X-Aurora-CSRF` on snapshot POSTs for a cookie-session login (`/login` or `/session` returns it). |
| `tokenInQuery` | `false` | Legacy opt-in that appends `token=` to the WebSocket URL for old relays; new deployments should keep it off. |
| `saveDebounce` | `1000` | Milliseconds between snapshot POSTs. |
| `onStatus` | `null` | Called with `(connected, { room, client })` when the transport opens or closes, for a connection badge in the host UI. |

The peer presence strip is a labelled `role="group"`, so assistive technology announces the peers
  as one item instead of an unlabelled block.

`examples/collab-endpoint/server.mjs` is a dependency-free Node 22 WebSocket relay for local demos.
  It needs `AURORA_DEMO_COLLAB=1` (or the global flag), binds `127.0.0.1` by default, checks a
  required Origin, accepts the same subprotocol token via `AURORA_COLLAB_TOKEN`, isolates rooms,
  limits messages to 256 KB and caps connections. See its README for the contract and limits.

With an `endpoint`, a reconnect also reloads the newest durable snapshot, so a client that was away
  does not depend on another tab still being open. The endpoint must authenticate the request and
  derive the room and user from the session; never trust the client-supplied `client` field. A
  cookie-session server also needs the CSRF token from `/login` or `/session` on snapshot POSTs;
  pass it as `csrf` or use a Bearer `token`.
  `editor.getPlugin('collab')` returns `connected()`, `peers()`, `observer()`, `snapshot()` and
  `close()`.

A snapshot POST that comes back `409 Conflict` is not resolved by discarding the writer's text. The
  plugin keeps a journal of local splices, replays them onto the server copy, keeps the merged
  result in the editor, and reports the server copy it replaced through `conflict()` and the
  `collab-conflict` event (or the `onConflict` option):

```js
const collab = editor.getPlugin('collab');
collab.onConflict = function (info) {
  // info.server is the copy the server had; info.html is the merged local copy
  console.warn('Merged a conflicting server copy', info);
};
collab.conflict();   // the last conflict, or null
collab.resolve();    // accepts the merged copy as the new base
collab.pending();    // queued local patches
collab.rev();        // the revision the editor is working from
```

## Document outline and offline drafts

`plugins/outline/aurora-outline.js` adds a live heading tree beside the editor and a **Document
  outline** command on the View tab. Choose a heading to scroll to it and place the caret there. The
  panel is optional: `plugins: ['outline']`, with
  `pluginOptions.outline = { levels: '123', startOpen: true }`. `getPlugin('outline')` exposes
  `open()`, `close()`, `toggle()`, `refresh()` and `headings()`.

`plugins/offline/aurora-offline.js` keeps a durable copy in IndexedDB and, when `endpoint` is set,
  queues a JSON POST for each edit in an outbox shared with the service worker. Failed POSTs retry
  with exponential backoff and jitter while the browser is online, up to `maxAttempts`; when the
  browser supports Background Sync, the plugin asks for `aurora-offline-sync` and the worker can
  finish the queue in the background. The editor works normally with no server. On load, a
  differing copy offers **Restore** or **Discard**. Writes stay under `quotaShare` of the storage
  estimate; when a write would cross it, other synced drafts are evicted oldest first. Drafts
  still waiting to sync are never evicted, so a write may report `quota` instead of dropping
  someone else's unsent work; the status reports `evicted` or `quota` without losing the editor
  text.

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['outline', 'offline'],
  pluginOptions: { offline: { endpoint: '/api/drafts/42', quotaShare: 0.8 } }
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `endpoint` | `null` | URL that receives the draft as JSON. Without it the copy stays local. |
| `key` | editor id | IndexedDB record name. |
| `interval` | `600` | Milliseconds of quiet before a draft is written. |
| `passphrase` | `null` | Encrypts the stored draft with AES-GCM (WebCrypto). The key is derived with PBKDF2 and never stored. |
| `serviceWorker` | `null` | App-shell service worker `{ url, scope }`; `registerWorker()` uses it. |
| `quotaShare` | `0.8` | Fraction of the storage quota drafts may use before old drafts are evicted. |
| `conflictStrategy` | `'keep-local'` | What a `409` does: `'keep-local'` (wait for `resolveSync()`), `'local'`, `'server'`, `'merge'`, `'newest'`, or a function returning one of them. |
| `maxAttempts` | `5` | Retry cap for transient sync failures (network, 408, 425, 429 and 5xx). |
| `retryDelay` | `1500` | Base delay in milliseconds for the retry backoff. |
| `syncOrigins` | `[]` | Extra origins the service worker may POST to. By default it posts only to the page's own origin. |
| `persist` | `true` | Ask `navigator.storage.persist()` for persistent storage when available; the request never blocks. |

`getPlugin('offline')` exposes `save()`, `load()`, `clear()`, `sync()`, `pending()`, `status()`,
  `conflict()`, `conflictInfo()`, `attempts()`, `outbox()`, `resolveSync()`, `storageInfo()`,
  `registerWorker()`, `registerBackgroundSync()`, `encrypted()` and `locked()`. `status()` is one of
  `locked`, `quota`, `conflict`, `pending`, `evicted` or `saved`. `storageInfo()` resolves
  `{ usage, quota, share, quotaShare, persisted, evicted, full }` from the browser's storage
  estimate. A failed write from `QuotaExceededError` removes the other synced drafts and retries
  once; unsynced drafts stay, and if storage is still full it reports `quota` and keeps the draft
  in the editor.

With a `passphrase`, `locked()` is true until the stored copy unlocks with that passphrase;
  `encrypted()` reports whether the copy is encrypted. A wrong passphrase leaves the draft locked.
  The plaintext stays only in memory while the editor is open and is not written to the shared
  outbox, because the service worker has no passphrase; an open page retries the sync, and a
  reload resumes it after unlock. Background Sync is skipped for encrypted drafts. Merge works on
  the in-memory copy and falls back to rebasing because the stored base is not kept in plaintext.

A sync that comes back `409 Conflict` keeps the local copy and records the server copy
  (`conflictInfo()`); `resolveSync('local')` re-sends the local copy on top of the server revision,
  `resolveSync('server')` loads the server copy into the editor and drops the local draft, and
  `resolveSync('merge')` combines non-overlapping local and server edits against the last synced
  base (or rebases the local copy when there is no base). With `conflictStrategy: 'newest'`, a
  server copy whose `saved` or `at` time is newer than the local draft wins; a function receives
  `{ server, local, rev, baseRev, key }` and returns `'local'`, `'server'`, `'merge'` or
  `'keep-local'`. `registerWorker({ url, scope })` registers the shipped service worker
  (`sw/aurora-offline-sw.js`, copy it beside your page); without a `scope` it takes the worker's own
  directory, so a page in a subfolder works without extra configuration. The worker (cache version
  `auroradocs-offline-v5`) also handles the `aurora-offline-sync` event, reads the `outbox` store
  (IndexedDB version 3), POSTs each entry, removes it on success, keeps it on conflict or failure,
  tells open pages through a `navigator.serviceWorker` message, and rejects the sync promise for a
  transient failure below the entry's retry cap so the browser retries later. The worker caches
  same-origin static assets and cacheable HTML navigations for offline use; plugin content stays
  network-first with the cache as fallback. It does not cache requests with `Authorization` or
  `cache: 'no-store'`, responses marked `Cache-Control: no-store` or `private` (or carrying
  `Set-Cookie`, `WWW-Authenticate` or a `Vary` of `*`, `Cookie` or `Authorization`), or API and
  other dynamic non-navigation GETs. Send `Cache-Control: no-store` or `private` on private HTML
  pages that must not be stored.

## Version compare plugin

`plugins/version-compare/aurora-version-compare.js` saves a named copy of the document, compares a
  copy with the current text, and restores a copy. Versions stay in this browser under
  `aurora-versions:<key>`; nothing is sent to a server.

| Option | Default | Meaning |
| --- | --- | --- |
| `key` | page path and editor id | The local storage key for this document. |
| `limit` | `20` | How many versions are kept; the oldest are dropped. |

Commands: **Save version** and **Compare versions**. The compare dialog shows the change between a
  saved copy and the current text word by word, using the same `AuroraDocs.diffHTML` the revisions
  dialog uses, and a **Restore this version** button. Two selects, **From** and **To**, each list
  every saved copy plus **Current text**, so any two copies can be compared, not only a copy and the
  page.
  `getPlugin('version-compare')` exposes `versions()`, `save(label)`, `compare()`, `diff(from, to)`,
  `restore(id)` and `remove(id)`; `diff()` takes two version ids, and `'current'` means the text on
  the page. When browser storage is full, a save drops the oldest copies to make room. A copy
  that still does not fit stays for this session only, and the notice says so; nothing reports a
  save that did not happen.

```js
const versions = editor.getPlugin('version-compare');
versions.save('Before the review');
versions.compare();
```

## Section-numbers plugin

`plugins/section-numbers/aurora-section-numbers.js` numbers the headings of a document (“1”,
  “1.1”, “1.2”, “2”) from their order and inserts references such as “Section 2.1” that stay correct
  after edits. Numbers are not stored: each pass computes them from the heading order, so inserting,
  moving or deleting a heading renumbers the rest. A number is a `<span class="ad-secnum">1.2 </span>`
  at the start of the heading, and a reference is
  `<a class="ad-secref" href="#ad-sec-3" title="Section 2.1 — Methods">Section 2.1</a>`. A heading
  keeps the `id` it already has; a new one gets an id such as `ad-sec-2`.

Commands: **Section numbering** toggles numbering on and off, and **Section reference** opens a
  dialog that lists the numbered sections and inserts a reference to the one chosen. Numbering on
  or off is kept in the editor data under `sectionNumbers` and is read back from the `.ad-secnum`
  spans in the loaded content, so saved HTML keeps its numbers. Headings inside an inserted table
  of contents block (`.ad-toc`) are not numbered, so the contents block does not shift the section
  numbers.

Options (`pluginOptions['section-numbers']`, also `pluginOptions.sectionNumbers`):

| Option | Default | Meaning |
| --- | --- | --- |
| `maxLevel` | `3` | Highest heading level to number, `1` to `6`. |
| `separator` | `'.'` | Text between the levels of a number, as in `1.2`. |
| `prefix` | `''` | Text before the number. |
| `suffix` | `' '` | Text after the number. |

`getPlugin('section-numbers')` exposes `enabled()`, `numbers()` (returns
  `[{ level, text, id, number }]`), `targets()` (the same list with a spoken `label`), `apply()`,
  `clear()`, `renumber()`, `insertReference(indexOrId)` and `broken()` (returns `{ href, text }` for
  references whose heading is gone). References renumber after edits; a reference whose heading is
  deleted keeps its address and text and is reported by `broken()`. This plugin is separate from
  `cross-references`, which numbers figures and tables and uses the `ad-xref` class.

## Cross-references plugin

`plugins/cross-references/aurora-cross-references.js` numbers the figures and tables of a document
  and inserts references such as “Figure 2”. The number is read from the document order on every
  pass, so moving or deleting a figure renumbers the rest. A reference is a standard link:
  `<a class="ad-xref" href="#ad-fig-2">Figure 2</a>`. A target keeps the `id` it already has.

Commands: **Cross-reference** and **All references**. The second opens a panel that lists every
  figure and table with the number of references that point at it, and every reference whose target
  is gone, each with a **Go to** button.
  `getPlugin('cross-references')` exposes `targets()`, `insert(index)`, `renumber()`, `broken()` and
  `goTo(id)`; `targets()` returns `{ kind, n, id, caption, label }` in document order, and
  `broken()` returns the references whose figure or table is gone, as `{ href, text }`. A deleted
  figure leaves its reference in place with a notice, so the writer can remove or repoint it.

## Citations plugin

`plugins/citations/aurora-citations.js` inserts a numbered citation and builds a reference list from
  the sources that are cited. The source text is the link's `title`, so it survives saving. A
  repeated source keeps its first number, and the list follows document order.

Saved markup: `<sup class="ad-cite"><a href="#ad-ref-1" title="…">1</a></sup>` in the text and
  `<div class="ad-refs"><h2>References</h2><ol><li id="ad-ref-1">…</li></ol></div>` at the end.

| Option | Default | Meaning |
| --- | --- | --- |
| `heading` | translated “References” | The heading above the reference list. |
| `maxLength` | `500` | The longest source accepted. |
| `style` | `'numbered'` | `'numbered'`, `'author-date'`, `'apa'`, `'mla'`, `'chicago'` or `'vancouver'`. |

Command: **Citation**. The dialog has a **Paste a source** box that reads a DOI, a web address or
  one BibTeX entry. `getPlugin('citations')` exposes `sources()`, `cite(source, locator)`,
  `rebuild()` and `parse(text)`, which returns `{ source }` or `{ error }`. Author-date needs a
  source of the form `Lovelace, Ada (1843). Notes`: the family name comes before a comma, and the
  year sits in brackets after it. Any other source keeps its number, so `Notes on the Engine (1843)`
  does not become `(Engine 1843)` and `Notes, 1843` has no author either. A BibTeX entry is written
  in that form (family name first), so a pasted entry always gets the author-date form. A BibTeX
  entry without a `year` takes the year of its `date` field, so `date = {1843-05}` reads as 1843.

A citation can carry a **locator** — a page, chapter or section. Type it in the dialog's locator
  field, or pass it to `cite(source, locator)`; it is saved after the citation in
  `<span class="ad-cite-loc">, p. 12</span>`, so it survives saving and renumbering, and an
  author-date citation reads `(Lovelace 1843, p. 12)`. In the author-date style a source with three
  or more names reads as `(Lovelace et al. 1843)`.

**Citation styles.** `'apa'`, `'mla'`, `'chicago'` and `'vancouver'` format the in-text citation and
  the reference list from imported metadata (authors, year, title, journal, volume, issue, pages,
  publisher, DOI and URL). When a source has no metadata, the plugin falls back to the source text:
  `Lovelace, Ada (1843). Notes` gives author and year, and anything else keeps its number; a year in
  parentheses inside the title, as in `Notes on the Engine (1843)`, is kept as part of the title and
  is not read as the source year, and a year inside a URL or DOI is not read as the source year. `apa` writes `(Lovelace, 1843)` and
  `Lovelace, A. (1843). Notes…`; `mla` writes `(Lovelace 12)` for a page locator and
  `Lovelace, Ada. “Notes.”…`; `chicago` writes `(Lovelace 1843, p. 12)` and
  `Lovelace, Ada. 1843. “Notes.”…` and prints `n.d.` when a source has no year; `vancouver` keeps
  superscript numbers and writes `Lovelace A. Notes. … 1843;12(3):45-67.` Two authors read as
  `Lovelace & Babbage` in APA and `Lovelace and Babbage` in MLA and Chicago. In APA and Chicago,
  sources with the same full author list and year get year suffixes `a`, `b`, … in title order, in
  both the in-text citation and the reference list. Reference lists sort by author (and year) for
  author-date, APA, MLA and Chicago, and keep citation order for numbered and Vancouver. An unknown
  style name behaves as `numbered`. `getPlugin('citations').styles()` returns the six style names.

Bulk import and export: paste several BibTeX entries or RIS records in the **Paste a source**
  box and choose **Import all**, or choose a `.bib` or `.ris` file. The dialog also has **Copy
  BibTeX** and **Copy RIS** buttons for the cited sources. `getPlugin('citations')` adds
  `parseBibTeX(text)`, `parseRIS(text)` and `parseMany(text)` (returning source strings or
  `{ sources }` / `{ error: true }`), `citeMany(list, locator)` and `importMany(text, locator)`
  (which cite all sources in one undo step), and `exportBibTeX()` and `exportRIS()` for the
  current sources. Imported BibTeX and RIS metadata is kept in `localStorage` under
  `auroradocs:citations:<document key>` (the editor id when set, otherwise the page path): entry
  type, authors, journal, DOI, URL, year and a bounded set of extra fields (volume, number, pages,
  publisher, edition, address and note). Unknown BibTeX and RIS entry types are kept and exported
  back, and common LaTeX accents are decoded, so an exported file keeps the record, reads back to
  the same source, and survives a reload. Saved metadata uses a versioned shape (`{ v: 1,
  entries }`); older flat data is still loaded. Loaded metadata is validated and capped, and
  storage quota failures are ignored so editing still works when storage is unavailable. When
  saved or in-memory metadata exists, the dialog shows **Clear saved metadata**. Clicking it asks
  for confirmation with **Clear metadata** and **Cancel**; only the confirm click removes the
  `auroradocs:citations:<document key>` key from `localStorage` and clears the in-memory metadata.
  The citations stay in the document and exports fall back to their source text. Calling
  `clearSavedMetadata()` directly removes the metadata without the prompt and returns the number
  of entries cleared, or 0 when there are none.

## Merge fields plugin

`plugins/merge-fields/aurora-merge-fields.js` writes `{{placeholders}}` and fills them from JSON or
  CSV data. Filling replaces text only: markup, pictures and tables stay, and an unknown field is
  left in place.

| Option | Default | Meaning |
| --- | --- | --- |
| `data` | `null` | Default data text for the dialog, as JSON or CSV. |
| `sample` | a small JSON object | The example shown with the data field. |

Commands: **Merge fields** (insert a field) and **Fill fields**. `getPlugin('merge-fields')`
  exposes `fields(data)`, `insert(key)`, `fill(data)`, `preview(data)`, `rows(text)` and
  `fillAll(list)`; `fill()` returns `{ filled, missing }`. One fill is one undo step, so Undo brings
  every placeholder back.

`rows(text)` returns every row of the sheet: one object per CSV data row, or one per object of a
  JSON array. When the sheet has more than one data row the fill dialog offers **Add one copy per
  row**, and the primary button then runs `fillAll(rows)`: one filled copy per row, each after a
  page break, in one undo step. The reference list and the glossary are not copied, so a mail merge
  does not repeat them for every copy.

## Ebook export plugin

`plugins/ebook-export/aurora-ebook-export.js` writes an EPUB 3 book or an OpenDocument text file.
  The ZIP writer is part of the plugin, so it has no dependency. Headings become chapters, and
  pictures are added to the package. Pictures from the page or a cover, fetched or decoded from a
  `data:` URL, must be PNG, JPEG, GIF, WebP, BMP or SVG and at most 8 MiB. Remote pictures are
  fetched without cookies. A picture that cannot be read is skipped and reported.

| Option | Default | Meaning |
| --- | --- | --- |
| `title` | first heading, page title or properties table | The book title. |
| `author` | `''` or the properties table | The creator in the book metadata. |
| `lang` | `'en'` | The book language. |
| `styles` | `''` | Extra CSS for the EPUB. |
| `cover` | `null` | A web address or `data:` URL for the book cover; it becomes `cover.xhtml` and a `cover-image` manifest item. A cover that cannot be read is left out, and the export says so. |
| `description` | `null` | Book description; the Content metadata excerpt is the fallback. |
| `identifier` | `null` | EPUB identifier; the Content metadata canonical URL is the fallback, else a UUID. |
| `subjects` | `null` | Subject tags; the Content metadata tags are the fallback. |
| `chapterLevel` | `1` | Heading level 1–6 that starts a new EPUB chapter. |
| `tocDepth` | `1` | Heading depth 1–6 included in the EPUB navigation document. |

Commands: **Export EPUB**, **Export ODT** and **Check before export**. The third lists the pictures
  without alt text, pictures without a source, skipped heading levels and links that are not
  http(s), mailto, tel or a section, then offers the two exports or Cancel.
  `getPlugin('ebook-export')` exposes `buildEpub()` and `buildOdt()`, which resolve with the
  bytes, `download('epub' | 'odt')` and `qa()` with that list of problems. An empty `title` or
  `author` option is filled from the document properties table when that plugin is loaded, and the
  table's date and version become `dc:date` and the version field of the package. Table header
  cells keep their `scope` in the export.

With the Content metadata plugin, export reads `cms.meta`: `excerpt` becomes the description,
  `canonical` the identifier, `tags` the subjects, and `socialImage` the cover fallback when no cover
  is set. These metadata fields also go into the ODT meta document. `chapterLevel` splits EPUB
  chapters and `tocDepth` adds heading entries to the EPUB navigation document.

## Callouts plugin

`plugins/callouts/aurora-callouts.js` inserts a note, tip, warning or danger box. The colours are
  inline as well as on a class, so the email profile keeps them when it strips classes.

Option: `defaultType` (`'note'`) is the type the dialog starts with. Commands: **Note** inserts a
  note at the caret, and **Callout** opens the dialog with type, title and text. The API
  `insert(type, title, body)` and `types()` is available through `getPlugin('callouts')`.

## Collapsible sections plugin

`plugins/collapsible/aurora-collapsible.js` wraps the selected blocks, or the block at the caret and
  the blocks up to the next heading, in `<details class="ad-collapsible">`. The saved page opens and
  closes it without a script; the editor keeps it open for editing. Several email clients ignore
  `<details>` and show the block open, or drop it, so do not hide text that must be read in an email.
  The ODT export writes the hidden blocks as normal body text, because the format has no fold.

Option: `summary` is the summary text when the wrapped blocks do not start with a heading. Command:
  **Collapsible section**. `getPlugin('collapsible')` exposes `wrap(summary)` and `unwrap(el)`.

## Chart plugin

`plugins/chart/aurora-chart.js` draws a bar, stacked bar, line, pie, doughnut or scatter chart from a
  table or typed rows. The chart is a PNG or SVG picture stored as an image data URL, so the sanitiser
  keeps it and it looks the same in the editor, a saved page and an export; SVG stays sharp when
  printed or zoomed. The data, type and format are kept in the picture's `title`, and its alt text
  names every value. Charts may have several series, optional X/Y axis titles or units, and data
  labels. Old single-series `rows` charts stay editable. Pie and doughnut charts draw one chart per
  series side by side; scatter with three or more series uses the first series as X and every other
  series as Y. Each new chart gets its numbers in a data table beside the picture by default, which
  keeps the values readable when the image is not shown; the picture is capped to the width of its
  column. Standalone SVG output has `role="img"` and a `<title>` with the chart title or generated
  description.

| Option | Default | Meaning |
| --- | --- | --- |
| `type` | `'bar'` | The default chart type: `bar`, `stacked`, `line`, `pie`, `doughnut` or `scatter`. |
| `format` | `'png'` | Picture format: `'png'` or `'svg'`. |
| `dataTable` | `true` | Add the data table beside each new chart; `false` inserts the picture alone. |
| `width` / `height` | `640` / `360` | The size of the inserted picture. |
| `maxRows` | `20` | The rows the dialog accepts. |
| `colors` | five colours with 4.5:1 contrast | Series colours; the default set keeps 4.5:1 against white. |
| `alt` | `''` | Alt text; empty writes the generated description. |

Command: **Chart**. Enter a label and numbers per line, for example `Q1, 120`; the separator can be
  a comma, semicolon or tab. Add more number columns for more series, and a header row names them.
  The data box also reads quoted labels, and a **CSV file** button loads a `.csv` file. The dialog has
  a chart type selector, an Image format selector (PNG or SVG), a colour set or single colour, X/Y
  axis title or unit fields, a **Show values on the chart** checkbox, the data-table checkbox (on by
  default) and an alt text field. With the caret on a chart picture the same command opens that
  chart filled from its saved data, and the primary button becomes **Update chart**: the picture,
  its alt text and its data table are replaced in place, in one undo step. `getPlugin('chart')`
  exposes `fromTable(table)` (first two columns), `fromTableSeries(table)` (labels and every numeric
  column), `draw(rows, type, title, colorsOrOptions?, format?)` (rows or `{ labels, series }` chart
  data; the fourth argument is a colours array or `{ colors, format }`; returns the data URL, format,
  alt text and saved chart data), `insert()` and `edit(img)`.

## Glossary plugin

`plugins/glossary/aurora-glossary.js` marks a term with its definition in the standard `title`
  attribute, and builds a glossary section from every marked term. The term is
  `<span class="ad-term" title="…">…</span>`; the section is rebuilt from the terms, so the two
  cannot disagree.

Option: `heading` (`'Glossary'`) is the heading of the built section. Commands: **Glossary** (mark a
  term) and **Build glossary**; the dialog adds **Link terms** for the first use of each term, and
  **Mark all uses**, which wraps every whole-word use of the typed term in plain text with the same
  definition, in one undo step.
  `getPlugin('glossary')` exposes `mark(term, definition)`, `markAll(term, definition)`, `terms()`,
  `build()` and `linkAll()`.

## Lorem ipsum plugin

`plugins/lorem-ipsum/aurora-lorem-ipsum.js` inserts placeholder paragraphs, as many as the reader
  chooses. The words are generated from a fixed seed, so the same count gives the same text on every
  page; the first paragraph starts with the classic “Lorem ipsum dolor sit amet…”. The insert is
  plain `<p>` markup, so a class or a theme cannot change how it saves.

Option: `paragraphs` (`3`) is the count the dialog opens with. The dialog accepts 1 to 30.
  Command: **Lorem ipsum**. `getPlugin('lorem-ipsum')` exposes `paragraphs(count)`, `html(count)`
  and `insert(count)`.

## Code highlight plugin

`plugins/code-highlight/aurora-code-highlight.js` colours code blocks in JavaScript, JSON, HTML, CSS,
  Python, SQL and shell. The language comes from a `language-*` or `lang-*` class, or from a small
  guess; any other block stays plain instead of being half-coloured. A token is a span with a class
  (`ad-tok-keyword`, `ad-tok-string`, and so on), never an inline colour.

Commands: **Highlight code** and **Clear highlighting**. `getPlugin('code-highlight')` exposes
  `highlight()`, `clear()` and `languages()`.

## Document properties plugin

`plugins/document-properties/aurora-document-properties.js` inserts a table with the title, author,
  date and version of the document, and refreshes it. The values are stored as JSON in the table's
  `title`, so the table can be refreshed after a save and reload.

| Option | Default | Meaning |
| --- | --- | --- |
| `title` | page title | The document title. |
| `author` | `''` | The author. |
| `date` | today | The date, as `YYYY-MM-DD`. |
| `version` | `'1.0'` | The document version. |

Commands: **Document properties** and **Refresh properties**. `getPlugin('document-properties')`
  exposes `insert(values)`, `refresh()` and `values()`.

## Style check plugin

`plugins/style-check/aurora-style-check.js` finds long sentences, likely passive voice, wordy
  phrases, weasel words and double spaces. With `endpoint` set it also asks a LanguageTool-compatible
  server and merges the answer; a server failure keeps the local report. Local word lists ship for
  English (`en`) and German (`de`); another language can use a custom pack or falls back to English,
  so a small local yield is not a pass.

| Option | Default | Meaning |
| --- | --- | --- |
| `endpoint` | `null` | A LanguageTool URL; the plugin POSTs `{ text, language }`. |
| `language` | `'en'` | The language sent to the server and the local rule pack (`en` or `de`). |
| `maxSentence` | `25` | The longest sentence in words before it is reported. |
| `passive` / `wordy` / `weasel` | `true` | Which local checks run. |
| `profile` | `'default'` | `'ste'` applies the ASD-STE100 limits: 20 words a sentence, active voice, no wordy phrases. It does not apply the STE dictionary, so it is not a full STE check. |
| `also` | `['a11y-check', 'link-check']` | Plugins whose checks join the report; `[]` turns the merge off. |
| `persistIgnores` | `true` | Save ignored wordings in `localStorage` for this editor and page. `false` keeps them only for the open page. |
| `ignoreStorageKey` | `null` | Override the `localStorage` key for ignored wordings. |
| `rules` | `null` | Custom additions: `{ maxSentence, wordy: [[phrase, better]], passive: [patterns], weasel: [words] }`. |
| `languagePacks` | `null` | Extra language packs keyed by language code, with `label`, `wordy`, `weasel` and `passive` lists. |

Command: **Style check**. The report lists each finding with a **Go to** button that selects its
  text, and a source label when the finding comes from another check. **Check all** also runs the
  accessibility and link checks that are loaded, when `also` names them, and shows one list.
  `getPlugin('style-check')` exposes `check()`, `checkAll()`, `issues()`, `goTo(index)`,
  `ignore(index)` and `clearIgnores()`.

Each finding also has an **Ignore** button. An ignored wording leaves the report and later runs,
  including **Check all**; it is keyed by the rule and the wording, so the same words elsewhere are
  skipped too. By default ignores are saved in `localStorage` for this editor and page, so they
  survive a reload; set `persistIgnores: false` to keep them only for the open page, or set
  `ignoreStorageKey` to use another key. **Restore ignored** and `clearIgnores()` put them back.

## Special chars plugin

`plugins/special-chars/aurora-special-chars.js` adds a searchable **Special characters** dialog
  with currency signs, math symbols, arrows, punctuation and common symbols. The search matches
  the character, its English or German name and the group. Choosing a character inserts it as plain
  text at the caret, so it works in rich HTML and email content. The plugin has no options under
  `pluginOptions`. `getPlugin('special-chars')` exposes `groups()`, `search(query)` and
  `insert(char)`.

## Tabs plugin

`plugins/tabs/aurora-tabs.js` adds **Tabs**, which inserts a tabbed block with up to six editable
  panels. Each tab uses a native radio input, a label and a panel, so the browser provides the
  keyboard radio-group operation and selected state; the saved page switches tabs with no
  script when `plugins/tabs/aurora-tabs.css` is loaded. Inside the editor the core stylesheet
  carries the same rules. The block has no
  options under `pluginOptions`. `getPlugin('tabs')` exposes `insert(tabs)` (each item is
  `{ title, body }`) and `maxTabs`, which is 6.

## Document index plugin

`plugins/document-index/aurora-document-index.js` marks terms and builds a sorted back-of-book
  index at the end of the document. A marked term is a `span.ad-index-term` with an id, so each
  index link jumps back to that occurrence; repeated terms are grouped without regard to case and
  each occurrence gets its own link. The **Document index** dialog marks a term or builds the
  index, and **Mark all uses** wraps every whole-word plain-text occurrence. Option: `heading`
  changes the section heading; the default is the localized **Index**. There are no options under
  `pluginOptions` beyond the heading. `getPlugin('document-index')` exposes `mark(term)`,
  `markAll(term)`, `entries()`, `build()` and `stale()`. `stale()` returns true when a built index
  no longer matches the marked terms; the **Document index** dialog then shows a hint to build it
  again.

## Table of figures plugin

`plugins/table-of-figures/aurora-table-of-figures.js` adds **Table of figures**, which builds a
  linked list of the figures and captioned tables in the document, in document order. Existing ids
  are kept and missing ids are added as `ad-fig-N` or `ad-tab-N`, so the list can be rebuilt
  without breaking references. Options under `pluginOptions`: `includeFigures` and `includeTables`
  (both `true`), `figuresHeading` and `tablesHeading` (the localized **Figures** and **Tables**).
  `getPlugin('table-of-figures')` exposes `entries()`, `build()` and `stale()`. `stale()` returns
  true when the built lists no longer match the figures and tables in the document, so a host can
  prompt the writer to rebuild them.

## Gallery plugin

`plugins/gallery/aurora-gallery.js` adds **Gallery**, a media picker that accepts several entries
  from the media index and inserts them as a captioned gallery. Each picture opens its full file in
  a new tab, and the overall caption is optional. The saved markup uses `ad-gallery`,
  `ad-gallery-grid` and `ad-gallery-item`; load `plugins/gallery/aurora-gallery.css` wherever the
  saved page is shown without the editor. The plugin needs `content-index`, so load that module
  before it or let `loadPlugins('gallery')` resolve the order. Options under `pluginOptions`:
  `index` (defaults to the media library index), `items` for an inline entry list and `layout`
  (`'grid'` by default, or `'cols-2'`, `'cols-3'`, `'cols-4'` or `'masonry'`). The picker edits alt
  text and captions per selected item and has a layout selector. Column layouts add
  `ad-gallery-cols-2`, `ad-gallery-cols-3` or `ad-gallery-cols-4`; masonry adds
  `ad-gallery-masonry`. `getPlugin('gallery')` exposes `items()`, `insert(ids, caption?, opts?)`
  and `refresh()`; an entry in `ids` may be an id or `{ id, alt, caption }`, and `opts` accepts
  `{ layout }`. If the index cannot be loaded, the dialog shows an error and a **Try again** button
  that reads the index again. An insert emits `gallery:insert` with `{ ids, layout }`.

## Anchors plugin

`plugins/anchors/aurora-anchors.js` adds **Anchors**, a list of every id target in the document.
  The dialog inserts an anchor marker at the caret, links selected text to an existing anchor,
  scrolls to a target and removes an id without deleting the heading or block around it. Markers
  are `span.ad-anchor`; a jump link is an ordinary `a[href="#id"]`. The plugin has no options under
  `pluginOptions`. `getPlugin('anchors')` exposes `anchors()`, `insert(name)`, `link(name, text)`,
  `goTo(name)` and `remove(name)`.

## Print layout plugin

`plugins/print-layout/aurora-print-layout.js` adds **Print layout**, a dialog for the editor's
  print settings: page size (browser default, A4, Letter, Legal or A5), four margins, running
  header and footer slots with `{title}`, `{date}`, `{url}` and `{author}`, page numbers, custom
  page-number format and start, first-page and even-page overrides, author metadata and the title
  in the header. Auto page size stays the browser default only when no page decoration is set.
  The settings are applied to the core `print()` and `printPreview()` commands and stored in the
  editor data under `printLayout`, so a host can save them with the document. Restore them with
  `editor.setData('printLayout', saved)` or `set(saved)`. Options under `pluginOptions['print-layout']`
  (also accepted as `pluginOptions.printLayout`) use the same fields as the core `print` option.
  `set(values)` merges the given fields with the current settings, stores them and marks the
  document changed so the host saves them; it emits `print-layout:change` with `{ config }`.
  `getPlugin('print-layout')` exposes `options()`, `set(values)`, `preview()` and `print()`.
  `preview()` and `print()` apply the current settings before they call the core commands.

## Watermark plugin

`plugins/watermark/aurora-watermark.js` adds **Watermark**, which places a text, logo or combined
  mark such as DRAFT over the editor and the saved document. The mark is one element at the top of
  the document, with `contenteditable="false"` and `aria-hidden="true"`; load
  `plugins/watermark/aurora-watermark.css` where a saved page is shown outside the editor. Options
  under `pluginOptions.watermark`: `text` (empty by default, so loading the plugin adds no mark),
  `color` (`#111111`), `size` (72), `angle` (-30), `opacity` (0.14, from 0.03 to 0.8), `repeat`
  (`false`, a 3x3 grid) and `image` (`null`, a logo URL or raster `data:image` URL; SVG data URLs
  are refused). Text may be empty when
  a logo is set. Inline opacity is kept by the sanitiser, and the published stylesheet and the
  print preview repeat the fixed mark on printed pages. `getPlugin('watermark')` exposes
  `set(text, opts)`, `get()` and `clear()`; `set` with an empty text and no image removes the mark,
  and the state is stored in editor data under `watermark`. The data stays in step after undo,
  redo, `setHTML()` and other content changes. The dialog also has an opacity field, a repeat
  checkbox and a logo file picker.

## QR code plugin

`plugins/qr-code/aurora-qr-code.js` adds **QR code**, which turns a link or short text into a QR
  picture inserted at the caret. The encoder is built in: byte mode, error correction levels L,
  M, Q and H, versions 1 to 12, and the best of the eight masks picked by the standard penalty
  rules. Non-ASCII text is marked as UTF-8 with ECI. Level L holds up to 367 bytes of ASCII text
  (366 bytes when the UTF-8 ECI marker is needed). The picture is a `data:image/svg+xml;base64`
  URL with compact horizontal-run paths, so it needs no network and survives sanitising. The saved
  source and level live in `data-ad-qr` and `data-ad-qr-level` so the code can be edited in place
  with a double-click, the QR command at the caret or `edit(target?)`. The plugin has no options
  under `pluginOptions`. `getPlugin('qr-code')` exposes `matrix(text, opts)`, `svg(text, opts)`,
  `dataUrl(text, opts)`, `insert(text, opts)`, `edit(target?)`, `maxBytes` and `maxBytesFor(level)`.
  `opts` accepts `{ level }` for the encoder functions and `{ caption, size, level }` for `insert`;
  `svg` also accepts `margin`. `insert` returns the inserted figure or `null` when the text is
  empty or too long. The API also exposes `encodePreset(type, fields)` and `parsePreset(text)` for
  structured payloads. In the dialog, the payload type selector offers **Link or text**, **Wi-Fi**
  (`WIFI:` with SSID, password, security and hidden fields), **vCard** (name, organisation, title,
  phone, email and URL in a `BEGIN:VCARD` v3.0 payload), **Email** (`mailto:` with optional subject
  and body), **SMS** (`SMSTO:` with phone and message) and **Phone** (`tel:`). Required fields are
  validated, values are escaped for their payload format, the saved source remains in `data-ad-qr`,
  and editing detects the preset type from the saved payload. The dialog still has an
  error-correction selector.

## Timeline plugin

`plugins/timeline/aurora-timeline.js` adds **Timeline**, which inserts an ordered list of dated
  events in a vertical, horizontal or milestone style. The dialog takes one event per line as
  `Date | Title | Description | Link`; description and link are optional, and a variant selector
  chooses the style. Links must be `http(s)`, `mailto`, `tel` or a relative path; the event title
  becomes the link. The saved block uses `ol.ad-timeline` (plus `ad-timeline-horizontal` or
  `ad-timeline-milestone` for those variants), `ad-timeline-heading`, `ad-timeline-title`,
  `ad-timeline-item`, `ad-timeline-marker`, `ad-timeline-date`, `ad-timeline-event-title`,
  `ad-timeline-link` and `ad-timeline-text` with no inline styles and no list markers. The editor
  styles it through `css/auroradocs.css`; a published page outside the editor loads
  `plugins/timeline/aurora-timeline.css`, which carries the same rules with theme variable fallbacks
  and print rules that keep items from splitting across pages. The plugin has no options under
  `pluginOptions`. `getPlugin('timeline')` exposes `parse(text)`,
  `insert(events, opts)` and `edit(target?)`; `events` is an array of `{ date, title, body, link }`
  objects or strings in the line format, and `opts` accepts `{ heading, sort, variant }`
  (`'vertical'`, `'horizontal'` or `'milestone'`). With `sort: true`, or the dialog's **Sort by
  date** checkbox, events sort ascending by date and blank dates stay last. A double-click, the
  Timeline command at the caret or `edit()` opens an existing timeline for in-place editing in one
  undo step. Up to 50 events are kept.

## Reading time plugin

`plugins/reading-time/aurora-reading-time.js` adds **Reading time**, which shows a badge under the
  editor with the estimated minutes and word count. The badge is editor chrome and is never saved
  into the document; the command toggles it. Word counting handles Latin words and CJK characters,
  reads the document directly without cloning it, debounces badge updates during typing by 150 ms
  and updates immediately on `refresh()` and content load. Singular and plural word counts are
  localised. Options under `pluginOptions['reading-time']`: `wordsPerMinute` (200) and `stopAt`
  (a CSS selector; counting stops before the first matching element and ignores it and later
  content). `getPlugin('reading-time')` exposes `stats()`, `show()`, `hide()`, `toggle()`,
  `visible()` and `refresh()`. `stats()` returns `{ words, characters, minutes, seconds }` for the
  current document.

## Text to speech plugin

`plugins/text-to-speech/aurora-text-to-speech.js` adds **Read aloud**, which opens a small control
  panel under the editor with Play, Pause/Resume, Stop, Close, a speed selector and a voice selector.
  The panel closes with its Close button or Escape.
  Speech uses the browser Web Speech API; the selection inside the editor is read when there is
  one, otherwise the whole document. Long text is split into sentence-sized chunks and read in
  order. The panel shows the current sentence and the editor highlights it with the CSS Custom
  Highlight API where supported. Voices refresh when the browser reports `voiceschanged`, and the
  selected voice can be set through the dialog or API. When another editor on the same page starts
  speaking, the previous editor stops cleanly and shows the idle state. The panel is editor chrome
  and is never saved. Option under `pluginOptions['text-to-speech']`: `rate` (1, from 0.5 to 2).
  `getPlugin('text-to-speech')` exposes `open()`, `close()`, `speak(text?)`, `pause()`, `resume()`,
  `stop()`, `supported()`, `voices()`, `chunks(text)`, `current()`, `voice()`, `setVoice(name)`,
  `rate()`, `setRate(value)` and `state()`.

## Sign-off plugin

`plugins/sign-off/aurora-sign-off.js` adds **Sign-off**, which inserts a signature block at the
  caret with a signature line, name, role, date, optional note and optional signature image. The
  name is required. The block uses `ad-signoff` and inline sanitised styles with theme
  variables and light fallbacks, so it follows a dark or high-contrast editor and still holds its
  light shape in saved HTML and email output. An ISO `YYYY-MM-DD` date is a `time.ad-signoff-date` element
  shown in the editor language with `datetime`; free text is a plain `span.ad-signoff-date` that
  stays as written without `datetime`. The dialog starts with today's date and has a signature pad
  to draw a signature or a text box to type one; the signature is saved as a PNG data URL above
  the line with descriptive alt text. API callers may pass a PNG, JPEG or WebP data URL as
  `signature` (up to 512 KB); without one the markup is unchanged. A signed block also gets a
  `<time class="ad-signoff-signed-at" datetime="ISO">` timestamp, removed when the signature is
  cleared and kept when the block is edited without changing the signature. An older signed block
  that has no timestamp keeps none when edited without a new signature, or gets one from the edit
  dialog's **Use current time** button. API callers may pass an
  ISO `signedAt` string; it must be a full date-time with seconds and a time zone (`Z` or `±hh:mm`)
  and a valid calendar date, and it is stored in `datetime` as ISO while shown in the editor
  language. Invalid timestamps are refused with a notice. Without `signedAt` the current time is
  used. A double-click, the Sign-off command at the caret or `edit(target?)` opens an existing block
  for in-place editing in one undo step.
  The plugin has no options under `pluginOptions`. `getPlugin('sign-off')` exposes
  `insert({ name, role, date, note, signature, signedAt })` and `edit(target?)`; `insert` returns
  the inserted element or `null` when the name, signature or timestamp is invalid.

## Table of authorities plugin

`plugins/table-of-authorities/aurora-table-of-authorities.js` adds **Table of authorities**, which
  collects authorities from marked `span.ad-authority` terms and citations stored on
  `sup.ad-cite > a[title]`, then builds a sorted linked list at the end of the document. The dialog
  marks every whole-word use of a term or builds the list. When a built list no longer matches the
  document, the dialog shows a visible stale warning and a **Rebuild table** button that updates the
  list in place. Option under `pluginOptions['table-of-authorities']`: `heading` (default: the
  localized **Table of Authorities**). `getPlugin('table-of-authorities')` exposes `entries()`,
  `markAll(term)`, `build()` and `stale()`. Rebuilding replaces the previous list, and `stale()`
  is true when the document no longer matches the built list.

## Dictation plugin

`plugins/dictation/aurora-dictation.js` adds **Dictation**, which turns speech into text with the
  browser's Web Speech API (`SpeechRecognition` or `webkitSpeechRecognition`). A small control panel
  under the editor has Start, Stop, Insert and Close controls, a status line and a live preview; the
  panel is editor chrome and is never saved; its colours follow the editor theme variables with
  light fallbacks. The recognition language follows the editor language
  (`en-US` or `de-DE`, or the editor tag). Final phrases are collected in order and interim words
  show in the preview; pending interim words move into the transcript when Stop runs or the speech
  engine ends. The result readers accept both array-like and `item()` list shapes and ignore a
  missing or negative `resultIndex`. **Insert** puts the transcript (or text passed to
  `insert(text?)`) at the caret as plain text in one undo step, clears the transcript and returns
  `true`; it returns `false` when there is nothing to insert. The plugin has no options under
  `pluginOptions`.
  `getPlugin('dictation')` exposes `open()`, `close()`, `start()`, `stop()`, `supported()`,
  `state()` (`'idle'` or `'listening'`), `transcript()`, `clearTranscript()` and `insert(text?)`.

## Data table plugin

`plugins/data-table/aurora-data-table.js` adds **Data table**, which imports CSV or JSON text or a
  `.csv`/`.json` file and inserts an accessible table. CSV input accepts quoted fields, escaped
  quotes and comma, semicolon or tab delimiters (detected automatically or set with `delimiter`).
  JSON input accepts an array of objects (columns from the keys) or an array of arrays. The table
  has an optional caption, a `<thead>` with `<th scope="col">` cells when the header option is on,
  and `<tbody>` cells; all cell text is escaped. Options under `pluginOptions['data-table']`:
  `header` (`true`), `delimiter` (`'auto'`, `','`, `';'` or `'\t'`), `maxRows` (`200`),
  `maxColumns` (`20`) and `maxCellLength` (`1000`).
  The dialog has a row filter, a sort-column selector and ascending/descending order, so the imported
  rows can be filtered and sorted before insertion. When the caret is inside a table, it also offers
  to replace that table in place in one undo step instead of inserting a new one.
  Inserted tables have the `ad-data-table` class; a double-click, the command at the caret or
  `edit(target?)` opens the dialog prefilled for in-place editing in one undo step. A table with
  merged cells, rich cell content, a footer, multiple header or body rows, multiple or rich
  captions, or extra styling/attributes on the table, rows or cells opens a safe fallback dialog
  instead of being flattened silently. **Copy CSV** copies its rows as CSV text; **Replace with
  plain table** explicitly replaces it with a flat accessible table built from its text, caption
  and header in one undo step; **Cancel** or closing the dialog leaves the original table
  unchanged. `toCSV(target?)` returns the table's rows as CSV text without changing the document,
  and `flatten(target?)` replaces a table with a plain `.ad-data-table` in one undo step. File
  reading uses the shared `AuroraDocs.dialog.readTextFile` helper (backed by `FileReader`).
  `getPlugin('data-table')` exposes
  `parseCSV(text, opts)`, `parseJSON(text, opts)`, `parse(text, opts)`, `build(data, opts)`,
  `insert(data, opts)`, `importText(text, opts)`, `filterRows(data, query)`,
  `sortRows(data, column, direction)`, `toCSV(target?)`, `flatten(target?)`, `edit(target?)` and
  `open()`. Parse results are `{ columns, rows, header }` or `{ error: true, code }`.

## Image annotation plugin

`plugins/image-annotate/aurora-image-annotate.js` adds **Image annotations**, which places numbered
  callouts on a picture. The dialog takes an image address or data URL, alternative text
  (required), labels as one `x,y,text` line each with `x` and `y` from 0 to 100 (up to 20), and an
  optional caption. The source row also has **Upload** (the editor's image upload to the AuroraFM
  backend) and **Files** (`editor.openFileManager({ mode: 'image', ... })`, the AuroraFM picker
  when AuroraFM is loaded). A chosen or uploaded image fills the source field, refreshes the
  preview and, when alternative text is empty, takes the asset's `alt` or `title`. A
  preview shows the image with numbered pins: click the image to add a pin, drag a pin to move it,
  focus a pin and use the arrow keys to move it (Shift moves 5%), press Delete or Backspace to remove
  it, or edit the `x,y,text` list directly. Each pin's accessible label includes its current
  position, and a polite live region announces a pin added, moved or removed with its label and
  percentage position. The plugin draws the image and numbered pins into a new
  PNG with a canvas at up to 800 pixels wide, so the saved `<figure class="ad-annotate">` keeps its
  pins in saved pages, print and email without position styles. Its figure, image and caption
  carry inline styles, and the demo sample uses the same layout. The figure also has an accessible
  `<figcaption>` with the caption and a linked callout legend, plus hidden spans with the original
  image address and geometry so the command, a double-click or `edit(target?)` can edit the figure
  in place in one undo step. The figure, image, caption and legend get stable unique ids; the image's
  `aria-describedby` points at its caption and legend, and each legend link jumps back to the image. Data URLs must be raster images (`png`, `jpeg`, `gif`, `webp` or
  `bmp`); `data:image/svg+xml` is refused, and relative or `http(s)` URLs still work. Cross-origin
  http(s) images are loaded with CORS enabled, so their server must send CORS headers; pictures
  that cannot load are refused with a notice. The plugin has no options under `pluginOptions`. `getPlugin('image-annotate')` exposes `parseLabels(text)`,
  `build(fields)`, `insert(fields)`, `edit(target?)` and `open(target?)`, where `fields` is
  `{ src, alt, labels, caption }`.

## Audio note plugin

`plugins/audio-note/aurora-audio-note.js` adds **Audio note**, which records a short voice note with
  `getUserMedia` and `MediaRecorder` and inserts it as a saved `<figure class="ad-audio-note">`
  with an `<audio controls>` player and optional caption and transcript. The recording is saved as a
  `data:audio/...` URL so the page needs no server; recordings larger than about 1.5 MB are refused,
  and a live capture that reaches the size limit stops automatically and stays ready to insert.
  The dialog has Record/Stop, Clear, a preview player, Caption and Transcript fields, an audio
  address field and an audio file chooser, so a note can also use a URL or uploaded file instead of
  a data URL. A live timer shows the recording length and a size warning appears when the capture
  nears the limit. A document-size line shows the embedded audio and warns when the document nears
  or passes the warning limit; the limit defaults to 3 MB and can be set with
  `pluginOptions['audio-note'].documentLimitBytes`. Inserting or updating a data-URL note over the
  limit still succeeds and shows a warning notice about autosave and browser storage. Insert is
  enabled once a recording, address or file is ready. A double-click,
  the command at the caret or `edit(target?)` edits an existing note in place in one undo step; the
  edit dialog also shows Record and has the prefilled audio address field and file picker, so a
  note can replace its source by recording, address or file. The plugin notifies when recording is unsupported, when the microphone cannot be opened,
  when the recording is too large, or when the audio source is not a `data:audio/`, HTTP(S) or
  relative address. `getPlugin('audio-note')` exposes
  `supported()`, `start()`, `stop()`, `state()`, `recorded()`, `clear()`, `open()`, `close()`,
  `edit(target?)`, `insert(dataUrl?, opts?)` and `documentSize()`, which returns `{ bytes,
  audioBytes, limit, over }`; `stop()` resolves to `{ dataUrl, bytes }` or `null`, and `insert`
  accepts `{ caption, transcript }` as options.
