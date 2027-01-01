# Options reference

Every option `AuroraDocs.create()` accepts, including the fields inside `save`, `drafts`, `toolbar`,
`ribbon`, `dialog`, `codeView`, `sanitize`, `print` and the callbacks. Options not listed here do not
exist. Defaults are the values used when the option is omitted.

```js
const editor = await AuroraDocs.create('#editor', {
  theme: 'auto',
  toolbar: [['undo', 'redo'], ['save'], ['bold', 'italic']],
  save: { submitBy: 'button', field: 'content' }
});
```

## General

| Option | Default | Description |
| --- | --- | --- |
| `id` | container id, else `aurora-N` | Identifier used for the editor namespace, draft key and the `id` sent with a save. |
| `lang` | `'en'` | Language code. Loads `<langPath><lang>.json`; English is built in. The file is fetched once per `langPath` + `lang` on the page and shared by every editor that asks for it. |
| `langPath` | `'lang/'` | Folder containing language JSON files. |
| `direction` | `null` | Interface and document direction: `'ltr'`, `'rtl'` or `'auto'`. `null` follows `lang`: right-to-left languages (`ar`, `he`, `fa`, `ur`, and base tags such as `ar-EG`) get `'rtl'`; an explicit value wins. The direction is set on the editor root and copied to dialogs, menus and popups. |
| `strings` | `null` | Inline string overrides, `{ key: 'text' }`. |
| `theme` | `'light'` | `'light'`, `'dark'`, `'hc'`, `'custom'` or `'auto'` (follows `data-theme` on `<body>` live, or the system colour scheme when `data-theme` is absent). |
| `styles` | `null` | CSS variables for the custom theme, e.g. `{ '--aurora-accent': '#0a0' }`. |
| `initialContent` | `null` | HTML used instead of the container's own content. Wins over a textarea value. |
| `title` | `null` | Document title for print headers, PDF metadata and PDF bookmarks; falls back to `id`. |
| `placeholder` | `''` | Text shown while the document is empty. |
| `label` | `null` | Accessible name for this editor's group, so a page with several editors can tell them apart. Defaults to the container's `aria-label` or `aria-labelledby`. |
| `initOnVisible` | `false` | `create()` only: build this editor when it first scrolls into view instead of immediately. The first editor in a call is always built now, because the promise carries it. |
| `minHeight` | `'200px'` | Minimum height of the editing area. |
| `maxHeight` | `null` | Maximum height; set a value such as `'60vh'` to scroll the editing area. |

## Toolbar and interface

| Option | Default | Description |
| --- | --- | --- |
| `placement` | `'top'` | Toolbar position: `'top'`, `'bottom'`, `'left'` or `'right'`. |
| `toolbar` | `null` | Exact flat-bar order. Nested arrays are groups separated by a divider; top-level strings share one group. `null` keeps the built-in order of every command. Unknown, hidden, contextual, disabled and duplicate names are skipped; `[]` shows no buttons. Takes precedence over `toolbarMenus`. Ignored by the ribbon. |
| `toolbarMenus` | `false` | Group commands under Insert, Review, View and More dropdowns. Ignored when `toolbar` is an array or the ribbon is active. |
| `toolbarStyle` | `'icons'` | With `toolbarMenus`: `'icons'` shows menu buttons; `'text'` shows a text menu bar with access keys. |
| `toolbarOverflow` | `'auto'` | `'auto'` folds trailing flat-bar commands into a More menu when the bar would wrap too far on a narrow editor; `'wrap'` always keeps every button on wrapped rows. |
| `ribbon` | `false` | Office-style tabbed toolbar. `true`, or the object described below. Requires `placement: 'top'`; takes precedence over `toolbarMenus` and `toolbarStyle`. |
| `sideToolbar` | `'expanded'` | Left/right toolbar only: `'expanded'` shows every button; `'collapsed'` shows a Tools rail that opens the full bar as a panel. |
| `autoHideToolbar` | `false` | Hide the toolbar until the editor is focused or hovered; a pin keeps it open. |
| `persistUI` | `false` | Remember the ribbon tab, minimized state, pinned toolbar, theme, Quick Access list, hidden tabs and flat-toolbar layout per editor id. |
| `charStoragePrefix` | `'auroradocs'` | Prefix for the emoji picker's skin-tone and recent-character local-storage keys (`<prefix>.emoji-tone` and `<prefix>.recent-chars`). Set a different prefix per editor to keep those lists separate. Set `''`, `false` or `null` to keep the tone and recent list in memory only and write no storage keys. |
| `mobileToolbar` | `'top'` | On phones: `'auto'` moves a top/bottom toolbar to a fixed bottom bar; `'bottom'` forces that; `'top'` keeps it. |
| `touchSelection` | `true` on coarse pointers | Show the floating Format action above a touch selection. `false` leaves only the context menu. |
| `toasts` | `false` | Show `notify()` messages as corner toasts in the Toastr style instead of in the status bar. `true`, or `{ position: 'bottom-right', max: 4, timeOut: 4000, compact, newestAtEdge, history, labels, closeLabel, container, onShow, onClose }`. `timeOut` is a number or `{ ok, info, warning, error }`; errors stay until closed by default. `compact` uses the small two-row card. `newestAtEdge` puts each new card at the corner edge. `history` keeps recent cards for `toastHistory()`, `replayToast()` and `clearToastHistory()`; `labels` and `closeLabel` localise close, counts and helper text. `container` takes an element, selector, function or shadow root for the stacks. `onShow(card)` and `onClose(card, reason)` run when a card enters or leaves. Message line breaks are kept. A repeat of the same message in one corner is one card with a count, a long message keeps its card longer, an error is spoken assertively, stacks respect safe-area insets and the visual viewport, and `notify()` returns the card (`configureToasts()`, `closeToast(tag or card)`, `clearToasts()`, `pauseToasts()`, `resumeToasts()`, `runWithToast()`, `toastHistory()`, `replayToast()` and `clearToastHistory()` control cards). Per-card options and link actions are described in the API reference. |
| `selectionToolbar` | `true` | Show a small floating format bar above a non-collapsed selection, on a touch screen or a fine pointer. |
| `contextualTools` | `true` | Show a small table or link toolbar above the caret while it is inside one. |
| `locked` | `false` | View-only lock: editing and the toolbar are disabled. Change at runtime with `setLocked()`. |
| `contextMenu` | `true` | Enable the right-click menu. It only lists items for the clicked content. |

### `ribbon` object

| Field | Default | Description |
| --- | --- | --- |
| `tabs` | built-in Home/Insert/Review/View/More | Replaces the tabs: `[{ id, label, members: ['bold', 'italic'] }]`. |
| `quickAccess` | `['search', 'save', 'undo', 'redo']` | Commands in the always-visible Quick Access strip; `false` hides it. |
| `minimized` | `false` | Start with only the tab strip and Quick Access visible. |
| `autoMinimize` | `false` | On phone widths, start with the panels collapsed until a tab is chosen. |

## Editing and content

| Option | Default | Description |
| --- | --- | --- |
| `markup` | `'html'` | The document language: `'html'`, `'plain'` or `'email'`. It hides the commands the profile cannot use and changes what `getHTML()`, `save()` and drafts write out; see [Markup profiles](#markup-profiles). Change at run time with `setMarkup()`. |
| `markupLinkTypes` | `null` | Per-profile link types, for example `{ email: ['web', 'email', 'tel'] }`. `null` uses the built-in policy (HTML all four, email web/email, plain none); a value is merged over it. |
| `autolink` | `true` | Turn a pasted or typed URL, email address or phone number into a typed link. `false` leaves pasted text literal. |
| `smartTypography` | `false` | Convert straight quotes, `--`/`---` dashes and `...` while typing, outside `code` and `pre`. `true` enables all three; an object chooses rules. Quotes follow the editor `lang` (English “ ”, German „ “, French « »). |
| `features` | `{}` | Turn commands on or off, e.g. `{ strike: false, video: false }`. Alignment buttons are off by default because Justify covers them. |
| `shortcuts` | `{ enabled: true, keys: {} }` | Keyboard shortcuts. `enabled: false` disables them; `keys: { bold: 'Mod+Alt+B' }` overrides individual keys. |
| `colors` | 16 swatches | Colour palette used by the text and background colour pickers. |
| `fonts` | 7 font families | `[{ name, family }]` entries for the font menu. |
| `externalFonts` | `[]` | Extra `{ name, family, href }` fonts. The stylesheet at `href` is loaded before the editor starts; a failed load is skipped. |
| `fontSizes` | `[10, 12, 14, 16, 18, 24, 32]` | Sizes offered by the font-size menu. The current size, such as a CSS or custom size, is also listed and ticked when it is not in this list. |
| `fontUnits` | `['px', 'pt', 'em', 'rem', '%']` | Units offered beside a custom font size. |
| `blockTypes` | `['p', 'h1', 'h2', 'h3', 'blockquote', 'pre']` | Paragraph styles offered by the block-type menu. |
| `classes` | `[]` | Classes offered by the class-menu plugin. |
| `links` | `[]` | `[{ label, url, title?, target? }]` quick links shown in the link dialog. A pick fills the type, URL and label, and the entry's `title`/`target` when it has them; an entry whose link type the document profile cannot carry is disabled. |
| `icons` | `{}` | Override an icon by name with SVG markup or a URL. |
| `iconPath` | `'icons/'` | Folder used to load SVG icons by command name. At its default it resolves against the editor script's own folder; an explicit path is page-relative. |
| `iconSprite` | `null` | `null` loads `<iconPath>/sprite.svg`, the generated sheet with every icon as a `<symbol>`; `false` loads one file per icon; a URL points at another sprite. |
| `iconPreloadMs` | `2000` | `ready` waits at most this long for the first bar's icons, then fills them in as they arrive. `0` never waits. |
| `iconPrefetch` | `true` | Warm the icons of commands the current bar does not draw, after the first click or key press in the editor and while the page is idle. Skipped when the connection reports `saveData` or 2g. |
| `iconPrefetchMax` | `24` | Most icons one idle prefetch requests. |
| `history` | `100` | Number of undo steps kept. |
| `warnUnsaved` | `false` | Warn before leaving the page with unsaved changes. |
| `confirmMarkup` | `false` | Ask before a `setMarkup()` switch that would rewrite the document and discard formatting. `true` uses a native confirm; `'dialog'` uses the editor's own dialog, which makes `requestMarkup(mode)` the awaitable path; a function may return a boolean or a promise. |
| `onMarkupChange` | `null` | `function(change, editor)` before that switch, with what would be lost (`from`, `to` and `formatting`, `media`, `attributes` counts); return `false` to cancel. |
| `codeView` | see below | Source-view settings. |
| `sanitize` | `{}` | Sanitiser allowlist overrides; see below. |
| `warnSanitizeLoss` | `false` | Opt-in: report content dropped by the sanitiser on load, `setHTML`, save and `sanitize()` through a notice and the `sanitizeloss` event. |

### Icons

An icon is named after its command (`bold`, `table-row-above`). `icons` overrides one with SVG markup
or a URL; the rest come from the generated sprite (one request for the whole set) or from one SVG file
per command with `iconSprite: false`. An icon is fetched the first time a control that draws it is
built, so start-up requests only what the current bar shows: a flat toolbar does not fetch icons for
commands a plugin has not added, a ribbon fetches the icons of its panels, and the 14 contextual table
actions wait until the caret enters a table (hovering **Insert table** preloads them).

Every shipped icon uses a 24 px viewBox with `currentColor`, so it follows the toolbar's text colour
in the light, dark and high-contrast themes.

### Serving icons

The resolution order for one icon is `icons[name]`, then `AuroraDocs.inlineIcons`, then the sprite,
then `iconPath + name + '.svg'`. Each step is a fallback, so a name the sprite does not carry (a plugin
icon newer than the sheet) still arrives from its own file.

`iconPath` defaults to `'icons/'`, and at that default it resolves against the folder the editor
script was loaded from with the `dist/` or `js/` segment removed: importing
`https://cdn.example/dist/auroradocs.min.js` reads `https://cdn.example/icons/sprite.svg`, and a page
in a sub-folder still finds the package's artwork. An explicitly passed `iconPath` is used as written,
relative to the page, so a host that copied the folder elsewhere keeps its own path.

`iconSprite` picks the transport: `null` (the default) loads `<iconPath>/sprite.svg`, `false` loads one
file per icon, and a URL points at another sprite. With the sprite a default editor makes one icon
request at start-up instead of one per button.

`icons/inline.js` is generated beside the icons and sets `AuroraDocs.inlineIcons` (or queues the map on
`window.__auroraInlineIcons` when it loads before the core). Loading it after the editor script removes
icon requests entirely, which is the answer for a `file://` page, a bundler that ships only `dist/`, and
a policy that blocks the fetches:

```html
<script src="dist/auroradocs.min.js"></script>
<script src="icons/inline.js"></script>
```

Icons are runtime files, so serve `icons/` with a long-lived `Cache-Control` and rely on
`dist-hashes.json` to see artwork changes; the offline service worker precaches `icons/sprite.svg`, so
a first visit with no network still draws a bar.

`ready` waits at most `iconPreloadMs` (2000 ms) for the first bar's icons, then hands the editor over
and fills them in when they arrive, so a slow or unreachable icon never delays the first edit. A
control drawn before its icon reserves the icon's box, so the bar and the ribbon fold do not move when
the artwork lands.

Once the user has first clicked or typed in the editor, `iconPrefetch` warms up to `iconPrefetchMax`
icons (24) for commands the current bar does not draw when the page is idle, skipping a connection
that reports `saveData` or 2g. Prefetching waits for that first click or key press because an idle
callback runs almost immediately after `ready`, and a `focusin` is not that contact: an `autofocus`
field or a scripted `focus()` fires it with nobody reaching for a command, so warming artwork then
spends a reader's data on icons they may never see.

A marked set that cannot be fetched emits `iconsfailed` with `{ names }` and the toolbar adds
`.aurora-icons-failed`, which shows the controls' text labels rather than empty boxes. `refreshIcons()`
retries them, and so does regaining the network (`online`) or returning to the tab; it is also the call
that picks up `options.icons` entries changed after init.

Icons are fetched with `fetch()`, so a Content-Security-Policy needs `connect-src 'self'` for the
sprite and its files — `img-src` does not cover them. The inline map needs neither.

`node scripts/build-icons.mjs` regenerates `icons/sprite.svg`, `icons/names.json` and `icons/inline.js`
after artwork changes; `npm run check` fails when they are out of date, and `dist-hashes.json` covers
the icon files, so a changed picture is a reviewed diff like any other.

### Markup profiles

`markup` names the document language. It is not a viewer mode: it decides which commands the toolbar
offers and what `getHTML()`, `save()` and the drafts write out.

| Profile | Toolbar | Output |
| --- | --- | --- |
| `'html'` (default) | Every enabled command. | The sanitised rich HTML. |
| `'plain'` | Formatting, insert, table, block-type, alignment, list, code-block and source-view commands are off, and so is every other command that is not on the plain keep list or a plugin command that opted in with `plainSafe: true` — including commands registered after init. Save, undo and redo, find and replace, print, read-only, fullscreen, the command palette, help and about stay. | Text only: one `<p>` per line and no inline markup. Markup handed to `setHTML()` or pasted is read for its words and its lines. The editing surface asks for `contenteditable="plaintext-only"` where the browser supports it. |
| `'email'` | Video, audio and page-break commands are off; the rest stay, because a newsletter is written in the same editor. | Markup a client can render: inline `style` only (no `class`, `id`, `srcset`, `sizes` or `data-*`), `<picture>` reduced to its `<img>`, `video`, `audio` and iframes replaced by a link to what they played (a video's poster image when it has one, otherwise the URL, or the element's `title` as the link text; a relative address is resolved against the page), a `<figcaption>` turned into a styled `<p>`. |

### Link types by profile

Links are typed (`web`, `email`, `tel`, `sms`) as well as sanitised. A profile can carry only the
types its output can keep; the dialog disables the others and `normalizeLink(type, value, markup)`
returns `null` for them.

| Profile | Link types | Why |
| --- | --- | --- |
| `'html'` | `web`, `email`, `tel`, `sms` | The full editor supports every scheme the sanitiser allows. |
| `'email'` | `web`, `email` | Most mail clients drop `sms:` bodies and many do not handle `tel:`; `lintEmailMarkup()` reports `link-type` for either. |
| `'plain'` | none | Plain output is text: the link command is off and a typed value is written as text. |

Set `markupLinkTypes` to widen or narrow a profile, for example
`markupLinkTypes: { email: ['web', 'email', 'tel'] }`. The value is merged over the defaults, not
replacing the whole table. `editor.linkTypes()` reports the current set and
`AuroraDocs.linkTypesFor(markup)` reports the built-in one. Email linting uses the same table, so a
host override changes both the dialog and the report.

The exact lists, kept in step with `MARKUP_OFF` and `PLAIN_SAFE` by `test/docs-markup-lists.mjs`:

- `'plain'` turns off: `bold`, `italic`, `underline`, `strike`, `sub`, `sup`, `blockType`, `font`, `fontSize`, `foreColor`, `backColor`, `clear`, `alignLeft`, `alignCenter`, `alignRight`, `justify`, `ul`, `ol`, `indent`, `outdent`, `table`, `image`, `link`, `video`, `audio`, `codeBlock`, `quote`, `hr`, `pageBreak`, `code`.
- `'plain'` keeps: `save`, `undo`, `redo`, `search`, `print`, `readOnly`, `fullscreen`, `commandPalette`, `help`, `about`, `customizeToolbar`, `customizeRibbon`.
- `'email'` turns off: `video`, `audio`, `pageBreak`.

`options.features` is merged after the profile, so a host can turn one command back on
(`markup: 'email', features: { video: true }`). The profile is readable and changeable at run time:
`editor.markup`, `editor.setMarkup('plain')` and `AuroraDocs.MARKUP_MODES`. The editor root carries
`data-markup="<profile>"` for host styling. A switch is recorded in history, so `undo()` restores the
previous profile together with its formatting. Before rewriting, `setMarkup()` reports what it would
discard: `onMarkupChange(change, editor)` receives the old and new profile with counts of the
formatting, media, attributes and (for email) inline styling the new one drops (null when it drops
nothing), and returning `false` cancels the switch. `setHTML()` and `insertHTML()` run the same count
for host-supplied content: they emit `markuploss` with `{ source, change }` and show a warning instead
of flattening silently. `confirmMarkup: true` asks with a native confirm and cancels on Cancel; `confirmMarkup: 'dialog'` uses
the editor's own dialog instead, and `requestMarkup(mode)` returns a promise for that ask. A function
may return a boolean or a promise. The report also has `autosave` and `drafts` flags: both write the
converted document shortly after the switch, so a host can ask before the stored copy loses the
formatting as well. A lossy switch that is allowed without either guard shows a warning when one of
them is on. Restoring a draft the current profile cannot keep asks when `confirmMarkup` is set and
warns otherwise, because the debounced draft write would replace the stored rich copy with the
converted one. A draft now records the profile it was written in; `draft()` returns it as `markup`.
Browsers without `contenteditable="plaintext-only"` (Firefox) are still held to plain text: formatting
the engine injects through its own shortcuts is flattened on input with the caret kept. Switching to `'plain'` rewrites the document as text, and
switching back does not restore the formatting. In source view the source is what gets rewritten, so
edits typed there are carried over rather than replaced by the WYSIWYG copy behind it. The same rule
reaches the toolbar layouts: a ribbon tab or a grouped menu with nothing left to run is not
rendered, and a ribbon whose tabs are all empty falls back to the flat bar rather than an empty
strip.

Plugins can declare the profiles they work in. A skipped plugin is not initialised; `editor.pluginStatus()`
returns `{ active, skipped }`, `getSkippedPlugins()` returns just the map, and the root carries
`data-plugin-skipped="name …"` so a host can show the reason. The About dialog lists the same names and
the profiles each supports.

A saved page can carry the profile on its host as `data-markup="plain"` (or `email`). When no
`markup` option is passed, the editor reads it; an explicit option still wins, and
`destroy({ restore: true })` writes the current profile back beside the restored document. This is
what stops a stored newsletter reopening as rich HTML and regaining the formatting commands.

`save()` names the profile in an `X-Aurora-Markup` request header even when `save.markupField` is
not configured, so an endpoint can validate the content; the optional field remains for a native
form post. A plugin can declare `profiles: ['html', 'email']` (or the `markup` alias) in its
registration: in any other profile it is not initialised, instead of injecting markup the profile
would have to strip.

### `codeView` object

| Field | Default | Description |
| --- | --- | --- |
| `codeMirror` | `false` | Use CodeMirror instead of the plain textarea source view. |
| `codeMirrorSrc` | `null` | CodeMirror script URL when it is not already on the page. |
| `codeMirrorCss` | `null` | CodeMirror stylesheet URL. |
| `mode` | `'htmlmixed'` | `htmlmixed`, `xml`, `javascript`, `css`, `markdown`, `python`, `sql`, `clike` or `php`. |

### `sanitize` object

| Field | Default | Description |
| --- | --- | --- |
| `addTags` | `[]` | Extra allowed tag names. |
| `removeTags` | `[]` | Tags removed from the default allowlist. |
| `addAttrs` | `{}` | Extra allowed attributes per tag, e.g. `{ a: ['data-id'] }`. |
| `addStyles` | `[]` | Extra allowed CSS properties in inline styles. |

## Saving and drafts

| Option | Default | Description |
| --- | --- | --- |
| `save` | see below | AJAX save or native form submit. |
| `autosave` | `null` | `null` is off. `true` or `{ interval }` saves changed content periodically. Needs `save.url`; ignored in `submitBy: 'button'` mode. A failed save retries with a growing delay up to five minutes. |
| `drafts` | `null` | `null` is off. `true` or the object below keeps unsaved content locally and offers it back after a reload. A successful save clears it. |

### `save` object

| Field | Default | Description |
| --- | --- | --- |
| `url` | `null` | Endpoint for AJAX saves. `null` resolves `save()` with the HTML and posts nothing. |
| `method` | `'POST'` | HTTP method used for the AJAX request. |
| `field` | `'content'` | Form-data field name for the HTML, and the form field name in button mode. The editor prefers a field with this name when it finds a `<textarea>` target, and labels the generated hidden input. |
| `markupField` | `null` | A second form field (hidden input in button mode, form-data entry in ajax mode) carrying `'html'`, `'plain'` or `'email'`, so the server knows which profile the content is in. |
| `markupField` | `null` | A second form field (hidden input in button mode, form-data entry in ajax mode) carrying `'html'`, `'plain'` or `'email'`, so the server knows which profile the content is in. |
| `data` | `null` | CMS data sent as a JSON `data` form field in ajax mode and a hidden form field in button mode, from an object or `function(html, editor)`. The reference CMS host stores it beside the HTML. |
| `dataField` | `'data'` | Form field that carries `data` in button mode. The editor reuses a text field the form already has with that name. |
| `submitBy` | `'ajax'` | `'ajax'` posts to `url`; `'button'` writes the sanitised HTML into the form field and submits the enclosing `<form>` with `requestSubmit()`. Button mode validates the form, carries the clicked submitter, and writes the current document on every submit path (toolbar, native submit, Enter or script). No `url` and no autosave in this mode. |
| `onSave` | `null` | `function(html, editor)` called after a successful save, in addition to the editor-level `onSave`. |
| `headers` | `null` | An object or `function(html, editor)` adding request headers. A host `If-Match`/`If-None-Match` wins over the editor's precondition. |
| `etag` | `null` | Initial version token sent as `If-Match`; a successful response replaces it from `ETag`. |
| `ifNoneMatch` | `null` | Send `If-None-Match` (normally `'*'`) instead of `If-Match`, for a create-only save. |
| `onConflict` | `null` | `function(info, editor)` called on `412` beside the `saveconflict` event; `info` carries `status`, `etag`, `html` and the parsed response. |
| `conflict` | `null` | Set `'prompt'` for the built-in Reload / Overwrite / Save a copy / Keep panel on `412`. The default leaves the decision to the host. |
| `conflictUrl` | `null` | GET route for the panel's Reload action; defaults to `url` with `?id=`. |
| `crossTab` | `false` | Use a `BroadcastChannel` to warn when another tab saves the same id and emit `remotesave`. It never silently adopts the other tab's token. |
| `signal` | `null` | Optional `AbortSignal` for an AJAX save; `destroy()` also aborts in-flight saves. |

### `autosave` object

| Field | Default | Description |
| --- | --- | --- |
| `interval` | `30000` | Milliseconds between autosaves. Only changed documents are sent. |

### `drafts` object

| Field | Default | Description |
| --- | --- | --- |
| `storage` | `'local'` | `'local'` survives a browser restart; `'session'` keeps the draft to this tab. |
| `key` | `auroradocs:draft:` + id/path | Local-storage key. |
| `interval` | `800` | Debounce in milliseconds after the last edit before writing. |
| `restore` | `'prompt'` | `'prompt'` shows Restore/Discard, `'auto'` restores immediately, `false` only records. |
| `maxBytes` | `2 MB` | Largest draft to store, in characters. Above it the write is refused and `draftError()` reports `too-large`. |

## Dialogs and files

| Option | Default | Description |
| --- | --- | --- |
| `dialog` | see below | Dialog engine and animations. |
| `fileManager` | see below | AuroraFM file-manager endpoint and options. |

### `dialog` object

| Field | Default | Description |
| --- | --- | --- |
| `engine` | `'auto'` | `'auto'` uses AuroraBox when loaded and the native `<dialog>` otherwise; `'aurorabox'` or `'native'` forces one. |
| `formStyles` | `'host'` | `'host'` leaves dialog form fields to the page's stylesheet. `'editor'` keeps the editor's own field skin, for a page whose form CSS should not reach the dialog. `setDialogFormStyles(mode)` changes it and restyles open dialogs. |
| `openTransition` | `'fade-zoom'` | `fade-zoom`, `fade`, `zoom`, `slide-up`, `slide-down`, `slide-left`, `slide-right`, `flip`, `drop` or `none`. |
| `closeTransition` | `'fade-zoom'` | Same values as `openTransition`. |
| `duration` | `180` | Animation length in milliseconds. |

### `fileManager` object

| Field | Default | Description |
| --- | --- | --- |
| `url` | `null` | AuroraFM endpoint. `null` uses AuroraFM's default (`fm.php` beside the page). |
| `options` | `{}` | Options passed to AuroraFM unchanged; see its own `fm.d.ts`. |

## Print

| Option | Default | Description |
| --- | --- | --- |
| `print` | `null` | Page setup for `print()`, `printPreview()` and the print dialog. `null` uses browser defaults. |

### `print` object

| Field | Default | Description |
| --- | --- | --- |
| `pageSize` | browser default | CSS page size such as `'A4'`, `'letter'` or `'210mm 297mm'`. With no header, footer or page numbers, `'auto'` keeps the browser default. When the paginator creates page boxes, `'auto'` uses A4. |
| `margin` | browser default | CSS margin string, or `{ top, right, bottom, left }`. |
| `header` | browser default | Running header text or `{ left, center, right }`; `{title}`, `{date}`, `{url}` and `{author}` are replaced. |
| `footer` | browser default | Running footer text or `{ left, center, right }` with the same placeholders. |
| `pageNumbers` | browser default | Print page numbers on every page. |
| `pageNumberFormat` | `'Page {page} of {pages}'` | Page number template; `{page}`, `{pages}` and `{total}` are replaced. `{pages}` and `{total}` both show the last page number, including `pageNumberStart`. |
| `pageNumberStart` | `1` | Number printed on the first page. |
| `firstPage` | `null` | Overrides for page 1: `{ header, footer, pageNumbers }`. |
| `evenPage` | `null` | Overrides for even pages: `{ header, footer, pageNumbers }`. |
| `author` | `''` | PDF author metadata and the `{author}` token. |
| `title` | `true` | Print the document title in the header when no header is set. |

When page numbers, a header, a footer, `firstPage` or `evenPage` asks for page decoration, the print
document lays the content into page boxes and draws page numbers and placed headers and footers in
every browser. The editor lays out the document itself with no inline script, so the preview works
under the documented Content Security Policy, follows the editor's text direction, and scales the
pages to a narrow window on screen while print keeps the paper size. The paginator splits long paragraphs,
lists, code blocks, block quotes and tables, keeps headings with the next block, keeps figures
and small blocks together where they fit, scales oversized images and media to the page, preserves
ordered-list numbering, keeps IDs unique on cloned fragments and honors page-break controls:
`hr.page-break`, `.page-break-before`, `.page-break-after`, `.break-before`, `.break-after`,
`data-page-break="before|after|both"` and inline `break-before` / `break-after` styles. The
sanitizer accepts those inline styles and the `data-page-break` attribute.

Browsers do not expose their default paper size, so the paginator uses A4 when `pageSize` is
`'auto'` or unset. Set `pageSize` to the paper size you print on, for example `'A4'`, `'Letter'`
or `'A4 landscape'`. With no page decoration, `pageNumbers: false` and `'auto'` keep the plain
`@page` path and the browser's default page size. The print document also sets the title, language,
generator and author metadata, marks each page box for assistive tools, and keeps PDF bookmark
levels on headings.

## Text and image tools

These five tools are part of the core: they load with `dist/auroradocs.js`, need no entry in
`plugins` and each has one option object. See
[the API reference](API.md#built-in-text-and-image-tools) for what each one does.

| Option | Default | Description |
| --- | --- | --- |
| `search` | `{ enabled: true }` | Find and replace on the toolbar, `Ctrl+F` and `Ctrl+H`. |
| `wordcount` | `{ enabled: true, chars: true, selection: true, onCount: null }` | Word and character counter in the status bar. |
| `imageResize` | `{ enabled: true, minSize: 24, step: 15 }` | Resize and rotate the clicked image, keeping its proportions. |
| `imageSlots` | `{ enabled: true, onPick: null }` | Replace an image marked `data-aurora-slot` from the file manager. |
| `altPrompt` | `{ enabled: true, fileName: true }` | Ask for alt text on images that have none. |

### `search` object

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | `false` hides the Find button and disables both shortcuts. |

### `smartTypography` object

Set `smartTypography: true` for all three rules, or pass an object to choose them.

| Field | Default | Description |
| --- | --- | --- |
| `quotes` | `true` | Convert straight single and double quotes to curly quotes, including apostrophes. |
| `dashes` | `true` | Convert `--` to an en dash and `---` to an em dash. |
| `ellipsis` | `true` | Convert `...` to an ellipsis. |

Typing inside `code` or `pre`, in code view, or while read-only is left unchanged. Quote characters follow the editor `lang` option: English uses “ ” and ‘ ’, German uses „ “ and ‚ ‘, French uses « » with narrow no-break spaces, and other languages fall back to English. A typing run is one undo step, so undo returns past the whole run instead of stopping at each converted quote or dash.

### `wordcount` object

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Show the counter in the status bar. |
| `chars` | `true` | Show the character count as well as the word count. |
| `selection` | `true` | Append the word count of the selection while it is inside the editor. |
| `onCount` | `null` | `function(stats)` called with `{ words, characters, selectedWords }` after every count. |

### `imageResize` object

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Turn the overlay and both handles off or on. |
| `minSize` | `24` | Smallest width or height in pixels a resize can reach. |
| `step` | `15` | Rotation step in degrees; a drag snaps to multiples of it. |

### `imageSlots` object

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Turn the slot outline and the click picker off or on. |
| `onPick` | `null` | `function(slotName, url, ref)` called after a slot is replaced. |

### `altPrompt` object

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Show the prompts. |
| `fileName` | `true` | Treat file-name-like alt text (`IMG_2041.jpg`) as missing. |

## Plugins

| Option | Default | Description |
| --- | --- | --- |
| `plugins` | `[]` | Plugin names or plugin objects to initialise with the editor. Scripts must already be loaded, or use `loadPlugins()`. |
| `lazyPlugins` | `[]` | Plugin names whose scripts load after the editor is ready. |
| `pluginOptions` | `{}` | Per-plugin options keyed by plugin name, e.g. `{ mention: { users: [...] } }`. |

## Callbacks

All callbacks are optional and are also emitted as events.

| Option | Default | Description |
| --- | --- | --- |
| `onReady` | `null` | `function(editor)` after the editor has initialised. |
| `onChange` | `null` | `function(editor)` when the document changes. |
| `onSave` | `null` | `function(html, editor)` after a successful save. |
| `onFocus` | `null` | `function(editor)` when the editing area gains focus. |
| `onBlur` | `null` | `function(editor)` when the editing area loses focus. |
