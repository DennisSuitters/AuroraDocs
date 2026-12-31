# Migrating to AuroraDocs 1.0

1.0 keeps the API that earlier snapshots documented: `AuroraDocs.create()`, the option names, the
`AuroraDocs.registerPlugin({ name, init })` plugin shape and the `AuroraDocs.` namespace all still
work. What changed is behaviour at the edges, and a few new APIs that replace workarounds. This page
lists what to check when you upgrade.

## Plugin names are kebab-case

Four plugins were camelCase and are now kebab-case, matching every other plugin: `themeSelect` →
`theme-select`, `codeLang` → `code-lang`, `cellStyle` → `cell-style` and `googleFonts` →
`google-fonts`. The new name is used everywhere one appears: the folder, the manifest, the
`./plugins/<name>` export, the `plugins` array, the `pluginOptions` key, `editor.getPlugin()` and the
command names. Quote the option key when it contains a dash:

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['theme-select', 'code-lang'],
  pluginOptions: { 'theme-select': { current: 'dark' } }
});
```

Old names still resolve through `plugins/manifest.json` (`aliases`): `loadPlugins(['codeLang'])`
logs a deprecation warning and loads `code-lang`, and `editor.getPlugin('codeLang')` returns the same
API. Update the names when you can; the alias is there so an upgrade does not break a page. The old
pages under `plugins/themeSelect/`, `plugins/codeLang/`, `plugins/cellStyle/` and
`plugins/googleFonts/` are redirect stubs to the new pages, so an old bookmark still lands.

## If your page enforces Trusted Types

Every HTML write in the editor now goes through one policy, named `auroradocs`. A page with

```
Content-Security-Policy: require-trusted-types-for 'script'
```

must allow that policy by name, or the editor cannot build its toolbar and panels:

```
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types auroradocs
```

The policy does not sanitise anything; the sanitiser still runs first wherever content is untrusted.
If you manage the policy yourself, `AuroraDocs.html(html)` returns a `TrustedHTML` from it and
`AuroraDocs.setHTML(element, html)` is the sink the editor uses. Set `AuroraDocs.trustedTypes = false`
before creating an editor to keep the old string assignments (for a page that installs its own
global policy and does not want this one).

## Printing

`print()` and `printPreview()` now honour an editor-level `print` option:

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

`{title}`, `{date}` and `{url}` are replaced in the header and footer. Headings get PDF bookmark
levels, the print stylesheet keeps table headers on each page, and `editor.insertPageBreak()` (or the
`pageBreak` command) inserts `hr.page-break`, which prints as a page break. A page that styled the
print output itself should check the generated `@page` rule before overriding it.

## Word documents

The DOCX plugin now keeps more of a document instead of flattening it:

- Headers and footers import as `.docx-header` / `.docx-footer` blocks and export again.
- Footnotes and endnotes import as `sup.footnote-ref` plus a notes `section.footnotes`; comments import as
  `span.docx-comment` with the comment text in `title`.
- `ins` and `del` export as tracked changes when tracked changes are on.
- List numbering keeps `type` and `start`.
- Image alt text is written to `descr`.

`importReport()` reports counts and the parts that were dropped. `exportReport()` lists
accessibility problems, and `exportBuffer({ gate: 'warn' | 'block' | 'off' })` decides what a failing
report does. A page that called `exportBuffer()` with no arguments keeps working: the default gate is
`'off'`.

## Collaboration conflicts

When a save comes back `409 Conflict`, the plugin no longer overwrites the writer's text. It replays
the local changes onto the server copy, keeps the merged result, and reports the server copy it
replaced through `editor.getPlugin('collab').conflict()` and the `collab-conflict` event (or the
`onConflict` option). If you handled 409 yourself before, remove that handler: `resolve()` is now the
place to choose the server copy or the merged one.

## Offline drafts

The offline plugin can encrypt what it stores:

```js
AuroraDocs.create('#editor', { plugins: ['offline'], pluginOptions: { offline: { passphrase: '…' } } });
```

`locked()` and `encrypted()` report the state. A page that supplies its own service worker can keep
it, but the shipped one is `sw/aurora-offline-sw.js`; copy it beside your page and call
`registerWorker({ url: 'sw/aurora-offline-sw.js', scope: './' })`. Without a `scope` the worker
registers with its own directory, which is what a page served from a subfolder needs.

`sync()` no longer resolves a conflict by overwriting the local copy. Use
`resolveSync('local' | 'server')` after `conflict()` reports one.

## Equations

`plugins/math/aurora-math.js` is new and optional. Load it, add `'math'` to `plugins`, and the Insert tab
gets an equation dialog; `AuroraDocs.math.toHTML(tex)`, `toOmml(tex)` and `fromOmml(xml)` are
available for your own UI. Math is rendered as sanitised HTML with the TeX kept in `title`, so it
survives the sanitiser and exports to Word as OMML. Nothing changes for pages that do not load it.

## Rendering on a server

`server/render.mjs` is a DOM-free sanitiser and renderer for pages that store editor HTML:

```js
import { sanitize, render, toText } from 'auroradocs/server/render.mjs';
```

`render()` returns `{ html, issues }`: the wrapped markup and what the sanitiser dropped. It reads
the same rules as `sanitizer/rules.json` and removes iframes by default. Pass
`{ allowYouTube: true }` to `sanitize()` when storing editor HTML to keep only a bare YouTube embed
with fixed attributes and no children; `test/server-render.mjs` keeps the policies in step. Use it
for RSS, email or a server-rendered page; the browser keeps using `AuroraDocs.sanitize()`.

## Web component

`adapters/element.js` defines `<aurora-docs>` for pages without a framework:

```html
<script src="/dist/auroradocs.min.js"></script>
<script src="/adapters/element.js"></script>
<aurora-docs content="<p>Hello</p>" placeholder="Start writing"></aurora-docs>
```

`element.ready` resolves with the editor; `value`, `getHTML()`, `setHTML()` and `save()` are the
document API; `aurora-ready`, `aurora-change` and `aurora-save` are the events. The React adapter is
unchanged.

## Plugin paths and pages

Plugins moved into one folder each. A script that loaded a plugin by its old flat path needs the new
one:

| Before | After |
| --- | --- |
| `plugins/aurora-markdown.js` | `plugins/markdown/aurora-markdown.js` |
| `plugins/aurora-markdown.min.js` | `dist/plugins/markdown/aurora-markdown.min.js` |
| `plugins/markdown/aurora-markdown.min.js` | `dist/plugins/markdown/aurora-markdown.min.js` |
| `plugin-markdown.html` | `plugins/markdown/index.html` |

The same rule covers a lazy chunk: `plugins/<name>/<chunk>.min.js` is now
`dist/plugins/<name>/<chunk>.min.js`. No minified copy stays beside its readable source in a plugin
folder; `plugins/<name>/` keeps the readable script, its browser ES module entry, CSS, content and
demo page.
Copy runtime files from `dist/`, or import the package subpath, rather than from `plugins/`: only
`dist/` holds both the readable and the minified scripts, the lazy chunks, the plugin assets,
`manifest.json` and `registry.json`, so a page whose `loadPlugins()` base is `dist/plugins/` works
from that folder alone. The JSON Schema files stay in `plugins/` because no page fetches them.

Nothing else changed: the file names, the globals, `AuroraDocs.loadPlugins('markdown')` and the plugin
options are the same. The Blocks picker's library is unchanged at `plugins/blocks/content/`; it was
never in the picker's own folder. A bundler that imported a plugin file by path can use
`auroradocs/plugins/<name>` instead — see the [plugin guide](PLUGINS.md).

## Sanitiser and strings

- Two new string keys: `pageBreak`, `upload`, `uploading`, `uploaded` and `tools`. A custom language
  file that lacks them falls back to English for those labels.
- The sanitiser's rules gained the attributes the DOCX parts and equations need (`title` on spans,
  `class` names starting `docx-`, `math`, `footnotes`). A site that pins its own copy of
  `sanitizer/rules.json` should take the new file.
- `test/i18n-coverage.mjs` now checks that every key the core uses exists in every shipped language
  and that translations keep the same `{placeholders}`.

## Sanitiser content loss and security defaults

The sanitiser now filters CSS per property: each allowed property has its own safe-value allowlist
in `sanitizer/rules.json`, shared by the browser, Node and PHP sanitisers. CSS comments, escapes,
vendor-prefixed values and image-loading functions such as `url()`, `image-set()` and `image()` are
removed while safe declarations stay. URL validation now uses one shared policy across the
sanitisers and plugins, and `AuroraDocs.isSafeUrl(value, opts)` exposes it to host code. Plugin
network reads share `AuroraDocs.request()`, `readResponse()` and `fetchText()` with cookie-free
defaults, explicit credential opt-in, MIME regex checks and streaming size caps; `fetchImage()`
streams and cancels at `maxBytes`.

If a migration or import relies on markup the default policy does not allow, check
[what the sanitiser removes](SAVE-ENDPOINTS.md#what-the-sanitiser-removes) for before-and-after
examples. The main removals are:

- Active containers dropped with their content: `script`, `style`, non-YouTube `iframe`, `object`,
  `embed`, `svg`, `math`, `template`, `noscript`, `link`, `meta` and `base`.
- Unknown or disallowed tags unwrapped, keeping their text but losing attributes.
- Event handlers always dropped; blocked URL schemes lose the URL attribute while the link text
  stays. `data:` media is allowed only on the attributes that can safely load it.
- CSS declarations outside the per-property allowlist dropped; `transform` is still limited to
  `rotate(<angle>)`.
- Email markup removes form controls, `<picture>`, `<source>`, classes, ids and most `data-*`
  attributes; plain text keeps only readable text.

For trusted markup, add the exact tags, attributes or styles with `sanitize: { addTags, addAttrs,
addStyles }` in the browser or PHP policy rather than weakening the default. `server/render.mjs`
applies the default policy without per-call browser-style overrides. On the client side,
evidence of a removal is visible through `render()` issues in Node. See the
[security policy](../SECURITY.md) for the deployment checklist covering CSP, Trusted Types, demo
flags, authentication, CSRF, server sanitising and stored SVG.
