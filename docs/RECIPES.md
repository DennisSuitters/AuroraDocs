# Recipes

Short, complete answers to the jobs the reference pages describe one option at a time. Each snippet
is a whole fragment that `npm run check` parses, and each recipe links to the page with the full
list. The [options reference](OPTIONS.md) is the exhaustive table; this page is the order to read it
in.

Every recipe starts from the same two files: `dist/auroradocs.min.css` and one of the bundles in
`dist/`. The container can be a selector, an element, a `<textarea>` or its form; see
[Framework integration](FRAMEWORKS.md) for the mount shapes.

## Create an editor

```js
const editor = await AuroraDocs.create('#editor', {
  initialContent: '<p>Write here.</p>',
  minHeight: '240px'
});
```

`create()` resolves after the editor is built. Keep the returned object: every recipe below uses it.
For a bare page instead of a bundle, load `js/auroradocs.js` and the modules it needs; the
[guide](../README.md) lists the order.

## Build a toolbar

```js
const editor = await AuroraDocs.create('#editor', {
  toolbar: [
    ['undo', 'redo'],
    ['bold', 'italic', 'underline'],
    ['table', 'image', 'link'],
    ['save']
  ]
});
```

Nested arrays are groups separated by a divider. A flat array puts every command in one group, and
`toolbar: null` keeps the built-in order. Commands that do not exist, are hidden or are disabled are
skipped, so a stale name never leaves an empty button. The [API reference](API.md#toolbar-order) has
the whole command registry and the grouped-menu and ribbon variants.

## Save to an endpoint

```js
const editor = await AuroraDocs.create('#editor', {
  save: {
    url: '/api/documents/42',
    method: 'PUT',
    field: 'html'
  },
  autosave: { interval: 10000 }
});
```

`save()` posts the sanitised HTML, resolves with the response and fires the `save` event. Autosave
needs `save.url`; a failed request retries with a growing delay. The endpoint contract, including the
JSON and form bodies, is in [Saving and serving](SAVE-ENDPOINTS.md).

## Submit an ordinary form

```js
const editor = await AuroraDocs.create('#editor', {
  save: { submitBy: 'button', field: 'body' }
});
```

Button mode writes the document into the named field and submits the enclosing `<form>` with
`requestSubmit()`. The form validates first, carries the clicked submit button, and writes the field
on every submit path. Use this when the page already has a server-rendered form and no fetch
endpoint.

## Recover unsaved work

```js
const editor = await AuroraDocs.create('#editor', {
  drafts: { storage: 'session', restore: 'prompt', interval: 500 }
});
```

Drafts are local only. `session` keeps the copy to this tab, `prompt` offers the Restore/Discard
banner after a reload, and a successful save clears the copy. Do not use drafts for confidential
documents; any script on the page can read the storage.

## Theme it

```js
const editor = await AuroraDocs.create('#editor', {
  theme: 'custom',
  styles: { '--aurora-accent': '#0a7f5a' }
});
```

`theme: 'auto'` follows `data-theme` on `<body>`; `custom` reads the variables in `styles`. The
[theming page](THEMING.md) lists every `--aurora-*` property, what it controls and the recipe for a
dark or high-contrast variant.

## Style dialog fields like your CMS

```css
/* The page's own form rules already style the dialog fields. */
input, select, textarea {
  min-height: 40px;
  padding: 8px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font: inherit;
}
```

Dialog fields are left to the page by default: the editor's own skin is a zero-specificity default
in the low-priority `aurora.fields` cascade layer, so the rules above win whatever their specificity
and whether this stylesheet loads before or after the editor's. If the form CSS is wrapped in a
layer, declare the host layer after the editor's: `@layer aurora.fields, cms;`. The mobile 16px
field size and the coarse-pointer 44px minimum are in that layer too, so keep touch targets at
44px in the host rule. Target `input.aurora-field-input` when the rule must not reach the rest of
the page: every dialog field control carries that class.

```js
const editor = await AuroraDocs.create('#editor', {
  dialog: { formStyles: 'editor' }
});
```

`formStyles: 'editor'` is the opt-out for a page whose form CSS is not meant for the dialog (an
admin screen inside a CMS, say): it keeps the editor's own skin. Use it per editor, or for one
dialog with `editor.openModal('link', { dialog: { formStyles: 'editor' } })`. The full contract is in
[Theming](THEMING.md#pitfalls).

## Print or save a PDF

```js
const editor = await AuroraDocs.create('#editor', {
  print: { pageSize: 'A4', pageNumbers: true, header: '{title}' }
});

editor.print();
```

Printing is the PDF path: the browser dialog offers **Save as PDF**. Page size, margins, running
header and footer belong to the `print` option, so a print setup can be part of the editor
configuration instead of a stylesheet; `print({ preview: true })` or `printPreview()` shows it
before the browser dialog.

## Import and export Word documents

```js
const docx = editor.getPlugin('docx');
await docx.importFile(file);
await docx.exportFile('report');
```

The DOCX plugin adds the commands, the ribbon entries and the two methods. An import replaces the
document and reports dropped parts through `importReport()`; an export downloads a real `.docx`
package. See the [DOCX section](PLUGIN-REFERENCE.md#word-documents-printing-and-pdf) for the supported constructs.

## Collaborate in one room

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['collab'],
  pluginOptions: {
    collab: { room: 'design-review', name: 'Ada', color: '#4f46e5' }
  }
});
```

With no `url`, same-origin tabs use BroadcastChannel; pass a WebSocket URL for a relay. The
[collaboration section](PLUGIN-REFERENCE.md#collaboration) covers snapshots, presence and the optional REST
endpoint.

## Render stored HTML on a server

```js
import { render } from 'auroradocs/server/render.mjs';

const { html, issues } = render(storedHtml, { lang: 'de' });
response.type('html').send(html);
```

The editor sanitises in the browser with a DOM. `server/render.mjs` applies the same allowlist with a
small tokenizer, so a page can render stored content with no browser and no DOM. It returns the
wrapper and the list of what it dropped; log `issues` if you need to see why stored markup changed.
The allowlist mirrors `sanitizer/rules.json`, and `test/server-render.mjs` fails if the two drift.
Iframes are removed by default; pass `{ allowYouTube: true }` to `sanitize()` when storing editor
HTML to keep only the bare YouTube embed the editor allows.

## Build a table from code

```js
editor.insertTable({ rows: 3, cols: 3, header: true });
editor.tableSetCaption('Quarterly figures');
editor.tableSetScope('col');
```

Table editing is on by default. Column widths are saved with the content in a `<colgroup>`, and the
caption and header scope are part of the document, not editor chrome. The
[API reference](API.md#tables) lists the row, column and cell methods.

## Load the twelve authoring plugins together

The authoring set is one call: comparison, cross-references, citations, merge fields, callouts,
collapsible sections, charts, a glossary, code highlighting, document properties, a style check and
the EPUB/ODT export. Load the core, then one script per plugin, then name them in `plugins`:

```js
AuroraDocs.create('#editor', {
  plugins: ['version-compare', 'cross-references', 'citations', 'merge-fields', 'callouts',
    'collapsible', 'chart', 'glossary', 'code-highlight', 'document-properties', 'style-check',
    'ebook-export']
});
```

The [authoring example](../examples/authoring.html) runs exactly that call on a report that uses the whole set, and
the [bundle builder](../builder.html) has an **Authoring set** button that ticks the same twelve and
reports what they cost.

## Number sections and reference them

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['section-numbers'],
  pluginOptions: { 'section-numbers': { maxLevel: 3, separator: '.', prefix: '', suffix: ' ' } }
});
const sections = editor.getPlugin('section-numbers');
sections.apply();
sections.insertReference(0);
sections.renumber();
```

`apply()` turns heading numbers on; `pluginOptions.sectionNumbers` is an alias for the
`section-numbers` options. `insertReference(indexOrId)` inserts a reference such as “Section 2.1”
that follows the heading when sections move or new headings appear, and `renumber()` rewrites every
reference from the current order. `targets()` lists the numbered sections with their spoken labels,
and `broken()` reports references whose heading is gone. The
[reference](PLUGIN-REFERENCE.md#section-numbers-plugin) lists the options and commands.

## Cite sources in a chosen style

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['citations'],
  pluginOptions: { citations: { style: 'apa' } }
});
const citations = editor.getPlugin('citations');
citations.importMany('@article{lovelace1843, author = {Lovelace, Ada}, year = {1843}, title = {Notes}}');
citations.cite('Lovelace, Ada (1843). Notes');
citations.styles();
```

`style` takes `'numbered'`, `'author-date'`, `'apa'`, `'mla'`, `'chicago'` or `'vancouver'`;
`styles()` lists them. Alongside `cite()` and `importMany()`, `parse()` reads a DOI, URL or BibTeX
entry, `exportBibTeX()` and `exportRIS()` write the cited sources, and `rebuild()` refreshes the
list. Two authors use “&” in APA and “and” in MLA and Chicago; APA and Chicago add `a`, `b`, … to
the year when the full author list and year match, in title order. Imported metadata stays in
`localStorage`; `clearSavedMetadata()` removes it. See the
[citations section](PLUGIN-REFERENCE.md#citations-plugin).

## Add printed page numbers to a table of contents

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['toc'],
  pluginOptions: { toc: { minLevel: 1, maxLevel: 3, numbered: false } },
  print: { pageNumbers: false }
});
const toc = editor.getPlugin('toc');
toc.insert();
const preview = editor.printPreview();
```

`insert()` adds the contents block at a block boundary near the caret; `remove()` removes every
contents block and `insertToc` is the toolbar command. Entries are indented by heading level
relative to `minLevel` and follow heading edits. In print and print preview the core pager fills
each `.ad-toc-page` span with the page its heading lands on, using `pageNumberStart`, and this
happens even when footer page numbers are turned off; the editor document keeps empty spans until
print. `preview` is the preview window, or `null` when the browser blocks pop-ups. The
[table of contents section](PLUGIN-REFERENCE.md#table-of-contents-plugin) covers the options and
commands.

## Host the lazy plugin chunks yourself

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['forms', 'templates'],
  pluginOptions: {
    forms: { builderUrl: '/assets/aurora/forms-builder.js' },
    templates: { emailUrl: '/assets/aurora/email-export.js' }
  }
});
```

The forms builder and the email export dialog load only on first use. Copy
`plugins/forms/forms-builder.js` and `plugins/templates/templates-email.js` (or their minified copies
`dist/plugins/forms/forms-builder.min.js` and `dist/plugins/templates/templates-email.min.js`) to
your own server or CDN and point `builderUrl` and `emailUrl` at them; the URL is resolved
as given from the page, and a version query is added unless the URL already contains `v=`. Without
these options, the chunk is found beside the plugin file, and the `forms` or `templates` ES module
entry finds it beside `import.meta.url`. A failed or stalled load shows an error notice and the next open retries the
same URL. See the [forms section](PLUGIN-REFERENCE.md#forms-plugin) and the
[templates section](PLUGIN-REFERENCE.md#templates-plugin).

## See also

- [Keyboard shortcuts](SHORTCUTS.md) for the default keys and how to override one.
- [Troubleshooting](TROUBLESHOOTING.md) when a recipe works in the examples but not in your page.
- [Compatibility](COMPATIBILITY.md) for the browsers, PHP endpoints and CSP rules the recipes assume.
