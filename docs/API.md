# AuroraDocs — API reference

Methods, events, commands, plugins and integrations. The guide (install, options, build, dialog
  engine) is in [README.md](../README.md).

## Creating editors

`AuroraDocs.create(target, options?)` resolves with an editor. `target` is a selector, an element,
or an array or `NodeList` of elements, and **every element it names gets its own editor**, built in
document order. The container's HTML becomes that editor's content.

```js
await AuroraDocs.create('#editor');

// both elements get an editor; the promise carries the first one
await AuroraDocs.create('#first, #second');
await AuroraDocs.create(document.querySelectorAll('.editor'));
await AuroraDocs.create(['#first', '.editor']);
```

An element named twice still gets one editor, and an element that already has one is reused: a
second `create()` on the same elements never builds a second editor over the first (whose toolbar
would otherwise become document content). Options passed for an element that already has an editor
are ignored, and `create()` warns once per element so the page can see why; call `destroy()` first
when the configuration has to change. A selector that matches nothing (or a list with no
elements in it) throws `AuroraDocs: container element not found` before any editor is built.

A host inside another matched host is skipped with a warning: the outer editor's build moves its
content into the outer document, so a nested editor cannot work.

`AuroraDocs.createAll(target, options?)` is the same one-call mount carried as an array: it
resolves with every editor the call mounted or reused, in document order. `new AuroraDocs(target,
options)` and `AuroraDocs.get(selector)` build or find **one** editor, so they use only the first
element a selector matches and warn once when it matches several; reach for `create()` or
`createAll()` when a class should cover the page.

### Options for several editors

`options` is one object for every element, an array by position, or a function
`(element, index)`. Arrays inside it are copied per editor, so instances do not share them.

```js
await AuroraDocs.create('.editor', (element, index) => ({
  label: element.dataset.title,
  theme: index === 0 ? 'light' : 'dark'
}));

// or, by position
await AuroraDocs.create('.editor', [{ label: 'First' }, { label: 'Second' }]);
```

`initOnVisible: true` builds the editors after the first only when they scroll into view (the
first is always built now, because the promise carries it). Deferred editors still appear in
`AuroraDocs.get()`/`AuroraDocs.instances()` from the moment `create()` is called; their DOM is
built on first intersection.

### Reaching every editor

The promise resolves with the **first** editor only, so the return type stays one `AuroraDocs`.
Read the others from the registry:

```js
await AuroraDocs.create('.editor');
const editors = AuroraDocs.instances();          // every mounted editor, in creation order
const second = AuroraDocs.get('#second');        // the editor on one element, or null
const newest = AuroraDocs.get();                 // the editor created most recently
const mine = await AuroraDocs.createAll('.editor');  // this call's editors, in document order
```

`createAll()` resolves with this call's editors and nothing else: editors it reused are in the
array too, so it is not a page-wide list. `destroy()` removes an editor from the registry, and
`AuroraDocs.destroyAll()` destroys every editor on the page and returns the count. If one editor
fails to initialise, `create()` destroys the editors that call built and rejects, so the page is
left as it was.

With `initOnVisible: true`, `createAll()` settles as soon as its eager editors are built: the
others are registered and build when they scroll into view. `ready()` is how a page waits for one
of those before reading its `root` or setting content; it resolves at once for an editor that is
already built.

```js
const editors = await AuroraDocs.createAll('.editor', { initOnVisible: true });
await Promise.all(editors.map((editor) => editor.ready()));   // every editor is now built
```

### Worked example: one class, several editors

Two containers share a class, and one `create()` call mounts both with options that differ per
element.

```html
<div class="doc-editor" id="report" data-title="Report"></div>
<div class="doc-editor" id="notes" data-title="Meeting notes"></div>
```

```js
await AuroraDocs.create('.doc-editor', (element) => ({
  label: element.dataset.title,
  theme: element.id === 'notes' ? 'dark' : 'light'
}));

const editors = AuroraDocs.instances();      // both, in document order
const notes = AuroraDocs.get('#notes');      // the editor on one element
```

`createAll()` in place of `create()` resolves with the same two editors as an array, which is
useful when the page wants to wire something to each one:

```js
const [report, notes] = await AuroraDocs.createAll('.doc-editor', { theme: 'light' });
AuroraDocs.get('#notes') === notes;          // true
```

`new AuroraDocs(target, options)` mounts only the element `querySelector` returns, so
`new AuroraDocs('.doc-editor')` builds one editor, on the first match. Use `create()`, or pass each
element to the constructor, when the class should mount every match.

### Mounting from markup

`adapters/auto.js` mounts every `[data-aurora-docs]` element when the document is parsed, so a page
rendered by a CMS or a template needs no per-host script. Options come from
`data-aurora-options` as JSON, and the host's `data-draft-id` names its draft.

```html
<script src="dist/auroradocs.js"></script>
<script src="adapters/auto.js"></script>
<div data-aurora-docs data-aurora-options='{"theme":"dark"}' data-draft-id="report">
  <p>Editable on load.</p>
</div>
```

`AuroraAuto.init(root)` mounts the hosts inside `root` (the document by default) and resolves with
the editors, reusing the ones already mounted; `AuroraAuto.ready` is the promise of the automatic
mount. A `data-aurora-options` value that is not a JSON object is reported once and that element
gets the defaults.

### Refreshing language files

A language file is fetched once per `langPath` + `lang` for the page. If the files change at
runtime, `AuroraDocs.clearLanguageCache()` clears that cache (and the once-per-file warnings), and
the next editor fetches them again.

## Public methods

These are the methods on an editor instance, grouped by what they act on:
[Content](#content) · [Saving and state](#saving-and-state) · [Formatting](#formatting) ·
[Tables](#tables) · [Text and image tools](#text-and-image-tools) ·
[Modals and commands](#modals-and-commands) · [Lifecycle](#lifecycle).

### Content

| Method | Returns | Description |
| --- | --- | --- |
| `getHTML(pretty?)` | string | The document in the editor's `markup` profile: sanitised rich HTML by default, text in `<p>` elements for `'plain'`, and inline-styled client-safe markup for `'email'`. `pretty` adds line breaks. Content with no visible text and no image or embedded content returns `''`. |
| `setHTML(html, options?)` |  | Replaces the content. The HTML is sanitised first and written in the current profile; content that profile would drop emits `markuploss` and shows a warning. `{ quiet: true }` skips the warning for an internal restore. |
| `getText()` | string | The plain text. |
| `linkTypes()` | string[] | The link types the current profile can carry, including a `markupLinkTypes` override. |
| `pluginStatus()` | object | `{ active, skipped, markup }`; each skipped plugin names the profiles it supports. |
| `profileInfo()` | object | `{ markup, linkTypes, activePlugins, skippedPlugins, metadataVersion }`; the document contract behind the status-bar profile badge. |
| `getSkippedPlugins()` | object | Just the profile-skipped plugin map. |
| `insertHTML(html, options?)` |  | Inserts HTML at the caret. The HTML is sanitised first and written in the current profile; content it would drop emits `markuploss`. |
| `insertNode(node)` |  | Inserts a DOM node at the caret. |
| `insertText(text)` |  | Inserts plain text at the caret. |
| `sanitize(html, source?)` | string | Runs the sanitiser on a string without changing the editor. With `warnSanitizeLoss: true` it emits `sanitizeloss` and shows a notice when content is dropped; `source` labels that event (default `'sanitize'`). |
| `sanitizeReport(html)` | `{ html, report }` | Runs the sanitiser with the editor's `sanitize` overrides and returns the same structured counts and reasons as `AuroraDocs.sanitizeReport()`. |
| `getData(key)` | any | Reads a value stored with `setData`. |
| `setData(key, value)` |  | Stores a value on the editor. It is not saved into the HTML. |

### Saving and state

| Method | Returns | Description |
| --- | --- | --- |
| `save(options?)` | Promise | Saves the HTML: it POSTs `content`, `id`, with `save.markupField` the profile and with `save.data` the CMS data as JSON to `save.url` when set, else resolves with the HTML. With `save.submitBy: 'button'` it submits the enclosing form instead, after validation; `{ submitter }` carries an action button. See below. |
| `isDirty()` | boolean | True when there are unsaved changes. |
| `draft()` | object or null | The stored draft as `{ html, at }`, or `null`. See [Draft recovery](#draft-recovery). |
| `saveDraft()` | boolean | Writes the draft now. `false` when drafts are off, the copy is over `maxBytes`, or storage refuses the write. |
| `draftError()` | string or null | Why the last `saveDraft()` failed: `'too-large'`, `'quota'`, `'unavailable'`, or `null`. |
| `restoreDraft()` | boolean | Replaces the content with the stored draft. `false` when there is none, or when a restore that would drop formatting the current profile cannot keep was refused. With `confirmMarkup` it asks first; without it, it warns that the formatting and the stored rich draft are replaced by the converted copy. |
| `discardDraft()` |  | Forgets the stored draft. |
| `undo()` / `redo()` |  | Steps through history. |
| `focus()` |  | Focuses the editing area. |
| `hasFocus()` | boolean | True when the editing area has focus. |
| `setTheme(theme, styles?)` |  | Changes the theme at run time. |
| `setMode(mode)` |  | `'wysiwyg'` or `'code'`. |
| `isCodeView()` | boolean | True while the code view is showing. |
| `notify(message, type?, timeout?, tag?, action?, cardOptions?)` | element or nothing | Shows a message in the status bar, or as a corner card when `toasts` is on, and returns that card. `type` is `'ok'`, `'info'`, `'warning'` or `'error'`. A `tag` replaces the card with the same tag, so a working card becomes its result. A repeat adds a count on the card. `action` is `{ label, onClick, href, target, rel }` or a list of them: each adds a button or safe link before Close, and a press dismisses the card and then calls `onClick(event, card)`. `cardOptions` overrides `position`, `compact`, `dismissible`, `pinned` and `priority` (`'low'`, `'normal'` or `'high'`) for that card. |
| `configureToasts(options?)` |  | Changes the toast options at run time and applies them to the cards already on the page. Accepts `position`, `max`, `timeOut`, `compact`, `newestAtEdge`, `history`, `labels`, `closeLabel`, `container` (`null` returns to the body), `hub`, `onShow` and `onClose` (`null` clears a callback). A hub change releases the old hub use and adopts the new one. |
| `closeToast(tag)` | boolean | Takes away the card with this tag or the card element returned by `notify()` and returns `true` when one went. |
| `clearToasts()` | number | Takes away every toast of this editor at once and returns how many went. |
| `pauseToasts()` | boolean | Pauses every toast of this editor, including cards that come later, and returns `true`. |
| `resumeToasts()` | boolean | Lets the toasts of this editor run again with the time that was left and returns `true`. A dialog that is still open keeps them held. |
| `toastHistory()` | array | Returns copies of recent cards that left this editor, newest last. Each record has `text`, `type`, `tag`, `reason`, `at`, `timeout` and plain `action` data (`label`, `href`, `target`, `rel`; no callbacks). `destroy()` clears the list. |
| `clearToastHistory()` | number | Clears the history list and returns how many records went. |
| `replayToast(index)` | element or null | Shows a card again from the history list at that index and returns it. |
| `runWithToast(work, options?)` | Promise | Runs a promise or function with a pinned loading card, then the same tagged card shows a success or error card. Options: `tag`, `loading`, `success`, `error`, `type`, `timeOut`, `errorTimeOut`, `undo`, `undoLabel`, `retry`, `retryLabel` and `card` (per-card options). An error card gets Retry when `work` is a function; a success card gets Undo when `undo` is given. Without `toasts`, runs `work` and skips cards. A late result is ignored after the card closes, clears, is destroyed or its tag changes. |
| `setStatus(side, content)` |  | Sets the left or right status slot. |
| `lockStatus(owner)` |  | Stops notifications overwriting a plugin's status output. |
| `setReadOnly(on)` / `isReadOnly()` |  | Read-only mode. |
| `setLocked(on)` / `isLocked()` |  | The lock: view only, with the toolbar hidden. See the `locked` option. |
| `toggleFullscreen()` |  | Fills the browser window. If an ancestor's transform, filter or containment would make it the containing block for the fixed editor, the root moves to `<body>` for the duration and returns on exit. The move carries the ancestors' custom properties through a `display:contents` host and re-applies any computed root, chrome and content styles the move changed, so host variables and ancestor-scoped rules keep their effect while fullscreen. |
| `print(options?)` |  | Prints the content in a clean window; `{ preview: true }` opens the preview instead. |
| `printPreview()` |  | Opens a page-aware print preview and returns its window. |
| `afterEdit()` |  | Runs the editor's post-edit bookkeeping after a direct DOM change: recomputes the dirty state, emits `change` and calls `onChange`. Plugins that change the content without a command use this. |

**Saving through a form.** In `save: { submitBy: 'button' }` mode the editor sits in a `<form>`:
  `save()` writes the sanitised HTML into the field named `field` (adding it when missing) and
  submits the form with `requestSubmit()`; `save.url` and `autosave` do not apply. Outside a form it
  rejects with “No enclosing form to submit”. Before submitting it runs the form's constraint
  validation and rejects without submitting when a field is invalid, so “Saved” is never shown for a
  post the browser refused. `save({ submitter })` passes a submit button through `requestSubmit()`,
  so a form with “Save draft” and “Publish” buttons receives which one was used; a submit button
  clicked inside the container is remembered automatically. Every submit path — the toolbar, a
  button kept in the container, Enter or a script — writes the current document into the field
  first.

`save.markupField` writes the profile (`'html'`, `'plain'` or `'email'`) into a second hidden form
  field, and the ajax save posts it beside the content, so a server can tell what it received.
  `save.data` adds a `data` field holding JSON, from an object or `function(html, editor)`; use it
  to save the `cms.*` keys with the body in one request. The reference CMS host stores that field.
  In button mode the same JSON goes into a hidden form field named by `save.dataField` (default
  `data`), so a native post carries the page and its metadata together.

**Optimistic concurrency.** `save.etag` seeds the version token, for example the `ETag` from the
  initial `GET`. A successful ajax save adopts the response's `ETag`, and the next save sends it as
  `If-Match`; `save.headers` (an object or `function(html, editor)`) adds other headers, and a host
  `If-Match` wins. A `412` is a conflict, not a generic failure: `save()` rejects with
  `status: 412`, `etag` and `conflict: true`, emits `saveconflict` with `{ status, etag, html }`, and
  calls `save.onConflict(info, editor)`. The draft is left in place, so the host can fetch the
  current document and let the writer reload, compare or overwrite deliberately. A 2xx response
  with JSON `{ ok: false }` is also a rejection: it does not clear the draft or claim “Saved”.

  Identical `save()` calls while one request is in flight share that promise; a call with newer
  HTML queues behind it. The earlier response cannot clear newer content or replace a newer ETag.
  `save.ifNoneMatch` sends a create-only precondition, `save.signal` and `destroy()` abort a
  request, and `save.crossTab` warns this tab when another tab saves the same id (`remotesave`).

  With `save.conflict: 'prompt'`, a `412` opens a built-in accessible panel: **Reload current**
  GETs `save.conflictUrl` (or `save.url` with `?id=`) and adopts the server document and ETag;
  **Overwrite with mine** adopts the server token and saves the current draft; **Save a copy**
  posts the draft under a fresh id without a precondition; **Keep my draft** closes the panel.
  `savereload` reports a reload without emitting a false `save`, and `savecopy` carries the copy id.

Form controls that live inside the editor's container — hidden fields such as a CSRF token, and
  buttons — are form state, not document content: they stay in the container through initialisation,
  in every save mode. `form.reset()` puts the content the editor started with back and marks it
  clean, and `destroy({ restore: true })` writes the document back into the container while keeping
  those fields.

```html
<form method="post" action="/save">
  <div id="editor"></div>
  <button type="submit">Save</button>
</form>
```

A `<textarea>` is also accepted as the target, or found inside the target or beside it in the same
  form, which is how many forms already hold the stored HTML: `new AuroraDocs('#content')` reads the
  textarea's value into the editor, hides the textarea, keeps it in the form as the field, and
  writes the current document into it on every submit — including a native form submit in the
  default save mode. Mounting on the `<form>` itself works the same way: the editor takes the
  textarea's place and the form's other labels, buttons and hidden fields stay untouched. A field
  named `save.field` (default `content`) is preferred; if the form has no such field but only one
  unclaimed textarea, that textarea is used even under another name, and saving writes both the
  configured field and that textarea. `form.reset()` restores the starting value, and `destroy()`
  returns the textarea, visible, holding the current document. An explicit `initialContent` wins
  over the textarea's value.

### Formatting

| Method | Description |
| --- | --- |
| `exec(name, arg?)` | Runs a command by name, for example `exec('bold')`. Throws if the command doesn't exist. |
| `toggleInline(name)` | Toggles an inline style: `bold`, `italic`, `underline`, `strike`, `sub`, `sup` or `code`. |
| `applyInlineStyle(prop, value)` | Applies a CSS property to the selection, for example `('color', '#e11d48')`. |
| `clearFormatting()` | Removes inline formatting from the selection. |
| `isInlineActive(tag)` | True when the selection is inside that inline tag. |
| `setBlockType(tag)` | Changes the block type, for example `'h2'` or `'blockquote'`. |
| `getBlockType()` | Returns the current block type. |
| `setAlign(value)` | `'left'`, `'center'`, `'right'` or `'justify'`. This is what the Justify dropdown calls. The three align-only buttons are off by default, so use the dropdown or this method. |
| `toggleList(type)` | Toggles a list. `'ul'` for bullets, `'ol'` for numbers. |
| `setTextCase(mode)` | Changes the case of the selected text, or the word at the caret, to `'upper'`, `'lower'`, `'title'` or `'sentence'`. Returns `true` when text changed. Works in the rich, plain and email profiles and is one undo step. Sentence and title state continues across bold, italic and link boundaries; case mapping is Unicode- and locale-aware using the editor `lang`. |
| `getListStyle()` | Returns `{ tag, start?, numbering?, bullet? }` for the list at the caret, or `null`. `numbering` is `'decimal'`, `'lower-alpha'`, `'upper-alpha'`, `'lower-roman'` or `'upper-roman'`; `bullet` is `'disc'`, `'circle'`, `'square'` or `'none'`. |
| `setListStyle(options)` | Sets list style: `start` (a number), `numbering` (the names above or `'1'`, `'a'`, `'A'`, `'i'`, `'I'`), `bullet`, or `continue: true` to continue numbering from the previous adjacent list. Saves `ol` `start`/`type` and `ul` `list-style`; returns `true` when a list changed. |
| `getSpacing()` | Returns `{ lineHeight, letterSpacing, wordSpacing, marginBefore, marginAfter, firstLineIndent }`; unset values are `''`. Letter and word spacing come from the inline style at the caret or selection when present, otherwise from the first selected block. |
| `setSpacing(values)` | Sets line height, letter/word spacing, paragraph margins and first-line indent. With a non-collapsed selection, letter and word spacing apply to the selected text only as an inline span while the other properties apply to the selected blocks; with a collapsed caret all six apply to the blocks. Empty values clear that style; invalid values return `false` and change nothing. One undo step. |
| `insertDateTime(options?)` | Inserts a localized `<time datetime>` for `{ mode: 'date' \| 'time' \| 'datetime', date, time, value, locale }` or a `Date`. Values use the editor language unless `locale` is set; invalid values return `false`. Works in all profiles. |
| `indent()` / `outdent()` | Changes list or block indent. |
| `toggleCodeBlock()` | Toggles a `pre` block. |
| `toggleBlockQuote()` | Toggles a blockquote. |
| `insertHorizontalRule()` | Inserts a horizontal rule. |
| `getFontAtCaret()` | Returns the font at the caret. |
| `getColorAtCaret()` | The computed text colour and the nearest background colour set on the text, as `{ text, background }` in `#rrggbb`; `background` is `null` when nothing sets one. |
| `setBlockClass(className)` / `getBlockClassName()` | Sets the class of the current block, or reads it. |

### Tables

| Method | Description |
| --- | --- |
| `insertTable({ rows, cols, header, footer })` | Inserts a table. `rows` (1–50) and `cols` (1–30) default to 3. `header` adds a header row. |
| `tableInsertRow('above' \| 'below')` / `tableDeleteRow()` | Inserts a row above or below the selected cell, or deletes the row. |
| `tableInsertColumn('left' \| 'right')` / `tableDeleteColumn()` | Inserts a column left or right of the selected cell, or deletes the column. |
| `tableMerge()` / `tableSplit()` | Merges selected cells, or splits a merged cell. |
| `tableToggleSection('thead' \| 'tfoot')` | Toggles the header or footer section. |
| `tableSetCaption(text)` | Sets the table's `<caption>`, replacing an existing one; an empty value removes it. |
| `tableSetScope(scope)` | Sets `scope` on the header cell at the caret: `'row'`, `'col'` or `null` to clear it. A body cell is converted to a `<th>` when a scope is set. |
| `tableDelete()` | Deletes the table. |
| `tableSetColumnWidth(index, px)` | Sets the width of a column in the table at the caret. `index` is 0-based; `px` of 0 or less clears the width. Widths are stored in a `<colgroup>`, so they are saved with the content. |
| `tableSort(direction, columnIndex?)` | Sorts body rows by the current column, or the 0-based `columnIndex`, ascending (`'asc'`) or descending (`'desc'`). Numeric cells sort as numbers and other cells use locale comparison. Keeps the caption, `thead` and `tfoot`, restores the caret cell and returns `true`. A table with merged cells is refused with a warning and returns `false`. |

**Column widths.** Drag the right edge of a header cell to resize its column. The width is saved
  with the table, so it is kept after a reload. The drag handles are editor chrome and are never
  saved. A merged header cell has a handle on its right edge, and it resizes the column that edge
  belongs to. Other columns keep their widths while you drag. The handle follows the column edge
  while you drag, and it stays on the edge after you release the mouse.

A demo of all the table commands and the column drag is in `examples/tables.html`.

### Text and image tools

| Method | Returns | Description |
| --- | --- | --- |
| `openSearch(needle?, caseSensitive?, options?)` |  | Opens find and replace, optionally searching at once. The second argument is a boolean or a flags object; `options` accepts `{ caseSensitive, wholeWord, regex, selectionOnly }`. |
| `closeSearch()` |  | Closes the bar and clears the highlights. |
| `searchCount()` | number | Matches in the open bar. |
| `searchOptions()` | object | Current flags: `{ caseSensitive, wholeWord, regex, selectionOnly }`. |
| `setSearchOptions(options)` |  | Sets one or more find/replace flags. Changing search options restarts the search. |
| `searchEnabled()` / `setSearchEnabled(on)` | boolean | Reads or changes the Find button and both shortcuts. |
| `wordCount()` | object | `{ words, characters, selectedWords }`. |
| `refreshWordCount()` |  | Recounts after a change made outside the editor. |
| `selectImage(img)` / `deselectImage()` |  | Shows or removes the resize and rotate overlay. |
| `focusImageHandle()` | boolean | Focuses the resize handle; `false` when no image is selected. |
| `rotateImage(img, deg)` | number or null | Sets the rotation, normalised to -180 to 180. |
| `resizeImage(img, width)` | object or null | Sets the width and keeps the proportions; returns `{ width, height }`. |
| `imageResizeEnabled()` / `setImageResizeEnabled(on)` | boolean | Reads or changes the overlay. |
| `imageSlots()` | string[] | The slot names in document order. |
| `pickImageSlot(name)` | Promise | Opens the file manager for a slot; resolves to the URL or `null`. |
| `imageSlotsEnabled()` / `setImageSlotsEnabled(on)` | boolean | Reads or changes the slot picker. |
| `checkAltText()` | string[] | Sources of the images that still need alt text. |
| `altPromptEnabled()` / `setAltPromptEnabled(on)` | boolean | Reads or changes the alt-text prompts. |

### Modals and commands

| Method | Description |
| --- | --- |
| `openModal(type, opts?)` | Opens a dialog. Built-in types: `image`, `link`, `video`, `audio`, `table`, `help`, `about`, `profile`, `filemanager`. |
| `closeModals()` | Closes every open dialog. |
| `setDialogFormStyles(mode)` | Sets `dialog.formStyles` (`'host'` or `'editor'`) and restyles the dialogs already open, so a page that learns its form CSS late does not reopen them. |
| `fileUploadButton(mode, onDone)` | Opens the file picker and posts the chosen file to the server (`action=upload`, AuroraFM's field contract). `onDone(url, asset)` runs with the uploaded file's URL. |
| `openFileManager(opts)` | Opens the file manager picker (AuroraFM). `opts`: `{ mode: 'any'\|'image'\|'video'\|'audio', onPick(url, asset), onCancel() }`. `onPick` is called once per selected asset with its full-size URL and the AuroraFM asset object; `onCancel` runs when the picker is dismissed. |
| `registerModal(type, builder)` | Adds a dialog type. `builder(api, opts)` fills `api.body` and `api.foot`. |
| `addCommand(def)` | Adds a toolbar command. See [Commands](#commands). `addButton()` is an alias. |
| `openToolbarCustomize()` | Opens the flat-toolbar customizer, where groups can be reordered and commands shown or hidden. `persistUI: true` remembers the result. |
| `openContextMenu(x, y, items)` | Opens the context menu at a screen position. Each item is `{ label, run, disabled }`, `{ sep: true }`, `{ title }` or `{ node }`. |
| `getModalBuilder(type)` | Returns the builder registered for a dialog type, or `undefined`. |
| `removeCommand(name)` | Removes a command. |
| `hasCommand(name)` | True when a command is registered and enabled. |
| `setFeature(name, enabled)` | Turns a feature on or off at run time. |
| `setMarkup(mode)` | Switches the document language (`'html'`, `'plain'` or `'email'`), rebuilds the toolbar for it and rewrites the content in it. A switch to `'plain'` drops the formatting, but the switch is a history step, so `undo()` restores the previous profile and its content. Before rewriting, `onMarkupChange(change, editor)` receives what would be lost (null when nothing would be), including `autosave` and `drafts` flags for stored copies that will receive the converted document, and returning `false` cancels the switch; `confirmMarkup: true` asks with a confirm instead. An unguarded lossy switch warns when autosave or drafts are on. `confirmMarkup: 'dialog'` asks in the editor's own dialog; `requestMarkup(mode)` is the awaitable form and resolves true when applied. Unknown values fall back to `'html'`. |
| `registerShortcut(combo, fn)` | Binds a keyboard shortcut, for example `'Mod+Shift+K'`. |
| `getShortcuts()` | Lists the shortcuts in use. |
| `addContextMenuHook(fn)` | Adds items to the right-click menu. `fn(target, editor)` returns an array of items. |
| `addPasteHandler(fn)` | Runs before the default paste. `fn(ctx, editor)` gets the paste context: `ctx.html`, `ctx.text`, `ctx.event`, and `ctx.plain` (true for Ctrl+Shift+V). Return `true` (or set `ctx.handled`) to stop the default paste. |
| `getPlugin(name)` | Returns a plugin that is loaded in this editor. `AuroraDocs.getPlugin(name)` returns a registered plugin. Every shipped editor plugin API has a typed `getPlugin` overload in `index.d.ts`, checked against the runtime API by `test/plugin-api-types.mjs`. |
| `runCommand(name)` | Runs a registered command by name and returns the editor; throws when the name is unknown. A button that calls a plugin command can use it instead of reaching into the plugin's own API. |

**Image size and aspect lock.** The image dialog has width and height fields and a **Lock aspect
  ratio** checkbox, on by default. While it is on, typing a width sets the height (and the reverse)
  so the picture keeps its own shape, measured from the preview once it has loaded. Switch the lock
  off to set the two sizes independently. The dialog's sizes are authoritative: they also replace a
  size the resize plugin stored in the picture's inline style.

**One picture at a time.** The dialog edits the picture it was opened for. In a `<figure>` that
  holds several pictures, updating one leaves the other pictures, their captions and the figure
  itself alone; clearing **Wrap in figure** moves only that picture (and its own caption) out.
  **Decorative image** sets `alt=""` and `data-decorative="true"`, so screen readers skip the
  picture; the alt field is disabled while it is on. **Remove element** deletes the picture and,
  when its frame held nothing else, the frame and its caption, and puts the caret where the picture
  was. A new picture is only wrapped in a `<figure>` when **Wrap in figure** is ticked, and the
  caption field follows that box.

**Responsive and dropped images.** `picture`, `source`, `srcset`, `sizes`, `loading` and `decoding`
  survive the sanitiser, and the image dialog edits a `<picture>`'s `<source>` rows (srcset, media
  condition, type) as well as the picture itself: adding a source wraps the picture in a
  `<picture>`, removing every source unwraps it. Each `srcset` candidate must be relative or
  `http(s)`, with an optional positive `w`/`x` descriptor used once; an unsafe candidate, a bad
  descriptor or more than 12 candidates drops the whole attribute. A dropped or pasted file over 4
  MB is not embedded as a `data:` URL: the editor says so, and opens the file manager when one is
  configured. Pasting a screenshot or an image copied from the file system inserts it just like a
  drop.

**Embedding in a host page.** The stylesheet is scoped to `.aurora`, and the panels mounted on
  `<body>` (dialogs, menus, popovers) are scoped to their own `aurora-` classes. Dialog form
  controls are deliberately left to the host: they get a plain default at zero specificity
  (`:where(…)`) inside the low-priority `aurora.fields` cascade layer, so a CMS form stylesheet —
  typically bare `input`/`select`/`textarea` rules — is what its dialog forms look like, whatever
  its specificity and whether it loads before or after this file. The exception is a host that wraps
  its own form rules in a cascade layer: a layer declared before `aurora.fields` loses to it, so
  declare the host's layer after the editor's, in one line: `@layer aurora.fields, cms;` before the
  host's own `@layer cms { … }`. The stylesheet declares `@layer aurora.fields;` before any rule
  fills it, so that order is fixed. This holds for a dialog rendered inside the `.aurora` root as
  well as one mounted on `<body>`, and it covers the plugin dialogs (forms builder, map, Google
  Fonts, templates) too: the mobile and coarse-pointer field sizes are in that layer, so a host
  rule that sets `font-size` or `min-height` replaces them (keep touch targets at 44px in the host's
  own rule), and the isolation layer leaves form fields alone. The built-in dialogs mark every field control with
  the `aurora-field-input` class, including controls a plugin adds after its builder returns (the
  Templates form is built when a tile is chosen), so a CMS can target `input.aurora-field-input`
  rather than a bare element selector and keep the rule inside the dialog. When the page's form CSS should not reach
  a dialog at all, `dialog: { formStyles: 'editor' }` pins the editor's own skin for that editor or
  that dialog, and `setDialogFormStyles(mode)` changes it on the dialogs already open. An engine
  without CSS cascade layers gets the same default skin from the `.aurora-no-layers` fallback, so a
  dialog is usable there too even though the host can no longer outrank it by layering.
  for one `openModal()` call. A host stylesheet that targets bare
  `button`, `dialog` or `div` elements can still break the editor's chrome, so the stylesheet ends
  with a small isolation layer that re-asserts the menus, dialog buttons and image resize handles
  (not their form fields), using extra specificity and `!important` on layout. Include
  `css/auroradocs.css` as it ships rather than stripping that section.

Dialogs, menus and popovers are mounted on `<body>` with fixed positioning, so an `overflow: hidden`
  or transformed CMS panel cannot clip them. A strict `style-src 'self'` policy does not hide the
  editor's own chrome: its structural styles are set through CSSOM, which CSP does not police, and
  the isolation layer has class rules for the same properties. Content that carries inline styles
  (text colours, image sizes) still needs `style-src-attr 'unsafe-inline'` (or the policy will drop
  those declarations). `test/csp.mjs` runs both policies, including the image handles under
  `style-src 'self'`.

### Lifecycle

| Method | Description |
| --- | --- |
| `init()` | Builds the editor and returns a Promise that resolves with the editor. `AuroraDocs.create` calls it for you. |
| `ready()` | Resolves once the editor is built, or at once when it already is. Use it for an editor `initOnVisible` has deferred before reading its `root` or setting content; it also settles for an editor destroyed before it was built. Icons are not a precondition: `ready()` waits at most `iconPreloadMs` for them. |
| `refreshIcons()` | Retries the icons that failed, and picks up `options.icons` entries changed after init. Resolves `true` when a control was filled in. The same retry runs by itself when the browser comes back online or the tab becomes visible. |
| `destroy(options?)` | Removes the editor and returns the document HTML. `{ restore: true }` also writes it back into the container, keeping the form fields that live there. |
| `unloadPlugin(name)` | Removes one plugin from this editor: its `destroy()` runs, the commands it added are deleted and its per-instance API is dropped. Returns `false` when it was not loaded. The script stays registered, so `loadPlugins()` can add it back. |
| `unloadPlugins(names)` | Unloads several plugins and returns the names that were actually removed. |
| `getVersion()` | Returns the version string. |

## Events

Subscribe with `editor.on(name, fn)` and remove with `editor.off(name, fn)`. Listeners receive
  `(data, editor)`. Returning `false` from a listener stops the remaining listeners for that event.

`editor.emit(name, data)` fires an event yourself, which is how plugins publish their own events. It
  returns `false` when a listener stopped the chain, and `true` otherwise. An error thrown by a
  listener is logged to the console and does not stop the others.

| Event | Data | Fired when |
| --- | --- | --- |
| `ready` | editor | The editor has been built. |
| `change` | `{ html }` | The content changes. |
| `contentload` | `{ html }` | `setHTML()` replaces the document content. History undo and redo do not fire it. |
| `state` | `{ dirty }` | The dirty state changes. |
| `save` | `{ html, response? }` | A save succeeds. Fired from `save()`, after the POST or the immediate resolve. |
| `sanitizeloss` | `{ source, report }` | The opt-in `warnSanitizeLoss` option is on and the sanitiser dropped content during load, `setHTML`, `save` or `sanitize()`. `report` has `changed`, `counts`, `reasons`, `policyVersion` and `policyHash`. |
| `saveconflict` | `{ status, etag, html, response? }` | A save lost its `If-Match` precondition (`412`). |
| `savereload` | `{ html, etag }` | The conflict panel's Reload action adopted the server document. |
| `savecopy` | `{ id, html, response? }` | The conflict panel saved the draft under a fresh id. |
| `remotesave` | `{ etag, html, id }` | Another tab announced a successful save for this editor id. |
| `data` | `{ key, value }` | `setData` is called. |
| `focus` / `blur` | editor | The editing area gains or loses focus. |
| `modechange` | `'wysiwyg'` or `'code'` | The mode changes. |
| `fullscreen` | `{ on }` | Fullscreen is toggled. |
| `readonly` | `{ on }` | Read-only mode is toggled. |
| `locked` | `{ on }` | The lock is set or cleared. |
| `wordcount` | counts object | The built-in word count updates: `{ words, characters, selectedWords }`. |
| `mention` | user object | A mention is inserted. |
| `pluginsloaded` | `{ names }` | `loadPlugins()` initialised plugins that were not already loaded. |
| `iconsfailed` | `{ names }` | A set of icons could not be fetched. The bar adds `.aurora-icons-failed` and shows its text labels instead of empty icon boxes; `refreshIcons()` retries. |
| `plugin-active` / `plugin-inactive` | `{ name, api? }` | A plugin was activated or deactivated for the current markup profile. |
| `markupclipboard` | `{ from, to, change }` | A paste crossed markup profiles; `change` is the loss report from `onMarkupChange`, or `null`. |
| `pluginunloaded` | `{ name }` | `unloadPlugin()` removed a plugin. |
| `destroy` | editor | The editor is being destroyed, before its plugins and modals are removed. |

## Core helpers

These static helpers live on `AuroraDocs` so plugins and host pages share one copy:

| Helper | Description |
| --- | --- |
| `AuroraDocs.make(tag, attrs?, children?)` | Builds a DOM element from a tag name, an attribute map (`class`, `text`, `style`, `@event` handlers) and child nodes. |
| `AuroraDocs.escapeText(value)` | Escapes `&`, `<`, `>` and `"` for an HTML text node or attribute value. |
| `AuroraDocs.triggerQuery(editor, trigger)` | Finds `trigger` before the caret in its text node. Returns `{ node, start, end, query }`, where `query` is the text after the trigger, or `null` when the trigger is missing, inside a word, or followed by whitespace. |
| `AuroraDocs.walkText(root, options?)` | Walks a subtree for text. Options: `range`, `skip(el)`, `stop(el)`, `text(node, start, end)`, `br(el)` and `block(el, edge)`. Returns `false` when `stop` ended the walk early. |
| `AuroraDocs.textNodesProbe(range)` | Returns the non-empty text nodes a range touches, without splitting them. |
| `AuroraDocs.textNodesInRange(range)` | Splits text nodes at the range edges and returns the text nodes inside the range. |
| `AuroraDocs.loadChunk(url, globalName, timeout?)` | Loads one lazy plugin chunk once and resolves the global it registers. Concurrent calls for the same URL share one script. A failed load, a missing global or no reply within `timeout` milliseconds (default `15000`) removes the script, rejects, and lets a later call retry the same URL. An existing global fetches nothing. |
| `AuroraDocs.dialog` | The dialog helpers plugins share: `escape`, `field`, `input`, `checkbox`, `option`, `select`, `button`, `foot`, `clean`, `readTextFile`, `hint` and `focus`. |
| `AuroraDocs.isSafeUrl(value, opts?)` | Checks a URL against the shared scheme policy: relative and `http(s)` links pass; script schemes, backslashes and control characters fail. `data:` passes only with `allowData: true` (SVG data only with `allowData` and `allowSvg`), and `allowContact: false` rejects `mailto:`, `tel:` and `sms:`. The same policy is exported by `server/render.mjs` and `scripts/link-policy.mjs`. |
| `AuroraDocs.sanitizeReport(html, overrides?, document?)` | Runs the sanitiser and returns `{ html, report }` without changing the return type of `AuroraDocs.sanitize()`. `report` contains `policyVersion`, `policyHash`, `changed`, `counts` (`tags`, `unwrapped`, `attributes`, `styles`, `urls`, `values`) and `reasons` (`{ kind, target, reason }` per dropped item). The same shape and decisions come from `sanitizeReport()` in `server/render.mjs` and `aurora_sanitize_html_report()` in PHP. |
| `AuroraDocs.SANITIZE_POLICY` | Frozen `{ version, hash }` for the loaded policy, matching `sanitizer/rules.json` and the Node `POLICY_VERSION` / `POLICY_HASH` exports. |
| `AuroraDocs.html(value)` / `AuroraDocs.scriptURL(value)` | Return a TrustedHTML or TrustedScriptURL value under the `auroradocs` policy when Trusted Types are enforced, or the unchanged string when they are not. `scriptURL()` is used for lazy plugin chunks. |
| `AuroraDocs.request(url, opts?)` | Shared plugin request. Validates the URL, omits cookies by default (`credentials: 'same-origin'` or `'include'` opts in), checks `types` when given, supports the usual fetch options and rejects with `HTTP <status>` unless `ok: false`. `maxBytes` is used by `readResponse()`. |
| `AuroraDocs.readResponse(response, opts?)` | Reads a response as `bytes` (default), `text` or `json`, streaming the body and rejecting with `response too large` over `maxBytes`. |
| `AuroraDocs.fetchText(url, opts?)` | Reads text with the shared request rules; supports `types` and `maxBytes` and rejects over the cap. |
| `AuroraDocs.fetchJson(url, opts?)` | Reads JSON with the shared request rules; supports `types` and `maxBytes` and rejects over the cap. `AuroraDocs.JSON_TYPES` and `AuroraDocs.HTML_TYPES` are the shared MIME matchers for plugin files. |
| `AuroraDocs.fetchImage(url, opts?)` | Fetches an image without cookies, streams the body and cancels at `maxBytes`; resolves `{ bytes, mime }` or `null` over the cap and rejects a failed response, disallowed MIME type or empty image. |

## Commands

A command is a toolbar button and, optionally, a shortcut:

```js
editor.addCommand({
  name: 'todayDate',
  group: 'insert',
  text: 'Today',
  shortcut: 'Mod+Shift+D',
  run: function (ed) { ed.insertText(new Date().toISOString().slice(0, 10)); }
});
```

In `markup: 'plain'` only commands that opt in with `plainSafe: true` run; every other command, including
  one a plugin adds after init, is turned off. The file, history, find and view commands opt in, so a
  plugin that inserts markup must leave the flag out (or the host must pass `features: { name: true }`
  to turn it back on):

```js
editor.addCommand({
  name: 'todayDate',
  plainSafe: true,          // plain text can still insert the date
  text: 'Today',
  run: function (ed) { ed.insertText(new Date().toISOString().slice(0, 10)); }
});
```

Read-only mode turns off every toolbar command except the view-only ones (`readOnly`, `print`,
  `fullscreen`, `save`). A command that must still open, for example a review panel that can move a
  page out of a locked state, opts in with `keepWhenReadOnly: true`:

```js
editor.addCommand({
  name: 'review',
  keepWhenReadOnly: true,   // still available while the page is read-only
  run: function (ed) { ed.openModal('workflow'); }
});
```

A button shows the icon named by its `icon` field, from `iconPath`, when one is given. Otherwise it
  uses the command's own name, so a command called `templates` shows `icons/templates.svg`. A
  command with no matching file shows its text label instead. An icon is fetched the first time a
  control that draws it is built, and a command added after the editor started loads its icon then,
  so a new icon must be listed in `AuroraDocs.ICON_NAMES` (or given by the `icons` option) to be
  found. A request that fails is retried later rather than remembered as missing.

## Toolbar order

`toolbar` sets the exact flat-toolbar order. Each nested array is a group, and the bar puts its
  usual divider between non-empty groups; strings at the top level share one group:

```js
new AuroraDocs('#editor', {
  toolbar: [['undo', 'redo'], ['save'], ['bold', 'italic', 'underline']]
});
```

Names are command names, including commands added by plugins (`toolbar: [['bold'], ['snippets']]`).
  Unknown names, hidden commands, commands marked contextual (table, image and link editing
  actions), commands whose feature is off, and a name listed twice are skipped. An empty group
  leaves no divider. `toolbar: []` shows no buttons.

Without `toolbar`, the built-in bar runs: save; undo, redo; bold through remove formatting; lists,
  indent and justify; table, image, link, video, audio; code view, fullscreen, print, read-only;
  command palette, help and about. Plugin commands follow these groups. `emoji` is not on the
  built-in bar, but stays in the ribbon and menus.

Each group is a labelled `role="group"`, with one divider between non-empty groups. Tab enters the
  bar once; Left/Right (and Up/Down) move between buttons, Home/End jump to the ends, and Tab leaves
  the bar. Every button carries its shortcut in `aria-keyshortcuts`. This works in the flat bar and
  beside the text menus; the ribbon keeps its own tab and KeyTip navigation.

On a narrow editor (`toolbarOverflow: 'auto'`, the default) the bar keeps one row at ≤ 520 px and
  two rows at ≤ 900 px, folding trailing commands into a **More** menu instead of wrapping
  endlessly. The More menu runs the same commands and shows their shortcuts.
  `toolbarOverflow: 'wrap'` keeps every button on wrapped rows. `openToolbarCustomize()` (also on
  the toolbar's right-click menu and in the command palette) reorders groups and hides or shows
  individual commands; `persistUI: true` keeps the layout. The command palette is itself a default
  toolbar button.

A plugin command can place itself on the flat bar with `toolbarGroup` (a command group such as
  `'view'`), `toolbarBefore`, `toolbarAfter` and `toolbarOrder` (lower comes first). Commands with
  none of these join the trailing **Plugins** group; `defaultToolbar: false` keeps a command off the
  built-in bar while leaving it in the ribbon and menus.

An explicit layout replaces the built-in order and takes precedence over `toolbarMenus`; it does not
  hide shortcuts or API methods. The ribbon has its own tabs and ignores `toolbar`, and
  `addCommand()` still re-renders the bar so a listed command appears when it is registered.

### Every button name

The `toolbar` option takes these names. They are case-sensitive, and a plugin button only exists
  when its plugin is loaded. A name that is not in the list is skipped without a message.

**Core buttons, with only the core loaded**

| Name | Button | Notes |
| --- | --- | --- |
| `undo` | Undo | — |
| `redo` | Redo | — |
| `blockType` | Paragraph style | — |
| `font` | Font | — |
| `fontSize` | Font size | — |
| `bold` | Bold | — |
| `italic` | Italic | — |
| `underline` | Underline | — |
| `strike` | Strikethrough | — |
| `clear` | Remove formatting | — |
| `foreColor` | Text colour | — |
| `backColor` | Background colour | — |
| `ul` | Bullet list | — |
| `ol` | Numbered list | — |
| `indent` | Indent | — |
| `outdent` | Outdent | — |
| `table` | Insert table | — |
| `image` | Insert / edit image | — |
| `link` | Insert / edit link | — |
| `video` | Insert / edit video | — |
| `audio` | Insert / edit audio | — |
| `code` | Code view | — |
| `save` | Save | — |
| `help` | Keyboard shortcuts | — |
| `about` | About AuroraDocs | — |
| `sub` | Subscript | — |
| `sup` | Superscript | — |
| `hr` | Horizontal rule | — |
| `pageBreak` | Page break | — |
| `codeBlock` | Code block | — |
| `quote` | Quote | — |
| `justify` | Justify | — |
| `fullscreen` | Fullscreen | — |
| `print` | Print | — |
| `commandPalette` | Search commands | — |
| `customizeToolbar` | — | not on the bar by default |
| `customizeRibbon` | Customize ribbon | not on the bar by default |
| `linkEdit` | Insert / edit link | context menu only (link); not on the bar by default |
| `unlink` | Remove link | context menu only (link); not on the bar by default |
| `imageEdit` | Edit image | context menu only (image); not on the bar by default |
| `imageRemove` | Remove element | context menu only (image); not on the bar by default |
| `readOnly` | Read-only | — |
| `emoji` | Emoji | — |
| `tableRowAbove` | Insert row above | context menu only (table) |
| `tableRowBelow` | Insert row below | context menu only (table) |
| `tableColLeft` | Insert column left | context menu only (table) |
| `tableColRight` | Insert column right | context menu only (table) |
| `tableRowDelete` | Delete row | context menu only (table) |
| `tableColDelete` | Delete column | context menu only (table) |
| `tableMergeRight` | Merge with cell right | context menu only (table) |
| `tableMergeDown` | Merge with cell below | context menu only (table) |
| `tableMergeSelection` | Merge selected cells | context menu only (table) |
| `tableSplitCell` | Split cell | context menu only (table) |
| `tableHeaderRow` | Header row (thead) | context menu only (table) |
| `tableCaption` | Table caption | context menu only (table) |
| `tableScope` | Header scope | context menu only (table) |
| `tableDeleteTable` | Delete table | context menu only (table) |
| `search` | Find and replace | — |
| `textCase` | Text case | popover with the four case commands; not on the bar by default |
| `textCaseUpper`, `textCaseLower`, `textCaseTitle`, `textCaseSentence` | UPPERCASE, lowercase, Title Case, Sentence case | not on the bar by default; also in the command palette |
| `spacing` | Spacing | line height, letter/word spacing, paragraph margins and first-line indent; not on the bar by default |
| `listStyle` | List style | start number, numbering/bullet style and continue numbering; not on the bar by default |
| `dateTime` | Date and time | not on the bar by default; also in the Insert text menu |
| `tableSortAsc`, `tableSortDesc` | Sort ascending, Sort descending | contextual table menu and ribbon Table tab; not on the bar by default |

**Plugin buttons**

| Name | Plugin | Button | Notes |
| --- | --- | --- | --- |
| `templates` | templates | Templates | — |
| `templatesEmailExport` | templates | Email HTML | — |
| `exampleNote` | example | Highlight note | — |
| `exampleStyle` | example | Example plugin | — |
| `theme-select` | theme-select | Theme | — |
| `code-lang` | code-lang | Code language | — |
| `cell-style` | cell-style | Cell style | — |
| `toc` | toc | Table of contents | — |
| `checklist` | checklist | Checklist | — |
| `outline` | outline | Document outline | — |
| `revisions` | revisions | Revision history | — |
| `trackChanges` | track-changes | Track changes | — |
| `comment` | comments | Add comment | — |
| `commentList` | comments | Comments | — |
| `markdown` | markdown | Markdown | — |
| `docx` | docx | Word document | — |
| `spellcheck` | spellcheck | Spell check | — |
| `blocks` | blocks | Block outlines | — |
| `snippets` | snippets | Blocks | — |
| `map` | map | Map | — |
| `seo` | seo | SEO check | — |
| `footnote` | footnotes | Footnote | — |
| `math` | math | Equation | — |
| `linkCheck` | link-check | Check links | — |
| `a11yCheck` | a11y-check | Accessibility check | — |
| `direction` | direction | Text direction | — |
| `google-fonts` | google-fonts | Google Fonts | — |
| `forms` | forms | Forms | — |
| `contentMeta` | content-meta | Page metadata | — |
| `mediaLibrary` | media-library | Media library | — |
| `workflow` | workflow | Workflow | stays on while read-only |
| `contentLinks` | content-links | Link to page | — |
| `slugHistory` | slug-history | Slug history | — |
| `translations` | translations | Language versions | — |
| `relations` | relations | Related pages | — |
| `publishQueue` | publish-queue | Publish queue | — |
| `preview` | preview | Preview | — |
| `mediaFiles` | media-files | Media files | — |
| `sitemap` | sitemap | Sitemap | — |

A plugin command joins the trailing **Plugins** group unless it sets `toolbarGroup`. The
  [plugin reference](PLUGIN-REFERENCE.md) names the button each plugin adds.

### Side toolbar

With `sideToolbar: 'collapsed'` on a left or right toolbar, the bar is a narrow Tools rail and the
  full bar opens as a panel. These methods drive that panel; for any other placement they do
  nothing.

| Method | Description |
| --- | --- |
| `openToolbar()` | Opens the collapsed side toolbar's panel. |
| `closeToolbar()` | Closes it and returns focus to the Tools button. |

## Grouped menus

A toolbar can group related commands under one dropdown.
  `editor.commandMenu({ name, label, icon, members })` returns a popover command; register it with
  `addCommand()`. Each member is an existing command name. Choosing an item runs that command
  through the same path as its button and shortcut, so it acts on the saved selection. An item shows
  the member's icon and is marked as checked when the command is active. Missing commands are
  skipped, and a menu with no items is not shown.

`toolbarMenus: true` builds the Insert, Review, View and More menus from `_menuGroups()` and hides
  their members from the bar while leaving them registered, so their shortcuts and API keep working.
  Beyond a menu's own member list, Page break, Code language and Cell style collapse into Insert and
  Save into More, and a command whose group is `plugin` joins More: a plugin button never stretches
  the bar, and no command appears in two menus. The bar itself keeps the text-level groups (history,
  text, font, inline, colour, lists, align, format) plus the one-click Code view, Fullscreen, Find
  and Table of contents buttons. Contextual commands (`contextual: 'table'`, `'image'` or `'link'`)
  are never on the bar: they appear in the right-click menu and, with the ribbon, on their
  contextual tab. For a manual arrangement, use the `toolbar` option; setting `hidden: true` on a
  command and calling `editor._renderToolbar()` also works.

Toolbar dropdowns open directly under their button on a top toolbar, or directly above it on a
  bottom toolbar. They float over the page, like the context menu, so the editor's edges never clip
  them. A dropdown that does not fit on its preferred side flips to the other side, and it always
  stays inside the window. Pressing Escape or clicking outside closes it, and focus returns to the
  button. The slash and mention lists also float over the page, next to the caret.

Each item in a dropdown or context menu shows its keyboard shortcut on the right, when its command
  has one. Items without a shortcut show none. The shortcut is read from the command, so it follows
  any custom key set in `shortcuts.keys`, and screen readers announce it through
  `aria-keyshortcuts`. Toolbar icon buttons expose their shortcut as their `data-tooltip` label, for
  example `Bold (Ctrl+B)`, alongside the same `aria-label`.

**Tooltips belong to the host page.** The editor draws no tooltip element and ships no tooltip
  rules: each toolbar button carries `data-tooltip="…"` and the same text as its `aria-label`, so a
  CMS's own tooltip CSS (`[data-tooltip]:hover::after`, or its JavaScript) is the only tooltip a
  reader sees. Embedding the editor therefore does not start a second tooltip system, and the two
  cannot overlap. A standalone page that wants tooltips adds the same small rule for
  `[data-tooltip]` that its design already uses; the demo pages here do exactly that, in
  `examples/shell.css` for the example pages and inline in `index.html` and `playground.html`.

Popover lists also accept an optional `icon` on each item, named like a command icon, for example
  `{ label: 'Right to left', value: 'rtl', icon: 'dir-rtl' }`. The Text direction dropdown uses
  this.

## Ribbon

`ribbon: true` renders the toolbar as a tabbed ribbon in the Office 2007 style: a tab strip over one
  panel at a time. **Home** holds the everyday commands; **Insert**, **Review**, **View** and
  **More** hold the same commands as the grouped menus, from the same member lists, so a command
  cannot appear in one mode and be missing from the other. Review appears once a review plugin is
  loaded.

Each command is a large button: icon above a short label. Commands are separated into groups with a
  caption underneath (History, Paragraph, Font, Format, Colour, Align, Lists, Insert, View, File,
  Help, Plugins, Review). A plugin command joins its command's group on Home; an unknown group gets
  its name capitalized. Group captions are translated through the language files.

Tabs are a `tablist`. Left and Right (and Home/End) move between them and activate immediately;
  `aria-selected` and `aria-controls` stay in step, and inactive panels are `hidden`, so their
  buttons leave the tab order. The selected tab survives toolbar rebuilds, including commands added
  after init.

`ribbon` needs `placement: 'top'`. A left, right or bottom toolbar keeps the flat bar (with
  `toolbarMenus` if that is on), and the ribbon ignores `toolbarStyle: 'text'` because it has its
  own tabs. `autoHideToolbar` works: the pin sits at the right of the tab strip. Every command,
  shortcut and API method is unchanged; the ribbon only changes presentation.

```js
AuroraDocs.create('#editor', { ribbon: true });
```

See [ribbon.html](../examples/ribbon.html) for a working page.

### Ribbon layout, Quick Access and contextual tabs

The ribbon also takes an object, so an application can declare its own tabs instead of using the
  built-in member lists:

```js
AuroraDocs.create('#editor', {
  ribbon: {
    minimized: false,
    quickAccess: ['undo', 'redo', 'save'],
    tabs: [
      { id: 'home', label: 'Home', members: ['undo', 'redo', 'bold', 'italic', 'underline'] },
      { id: 'insert', label: 'Insert', members: ['link', 'image', 'table'] },
      { id: 'review', label: 'Review', members: ['comments', 'revisions'] }
    ]
  }
});
```

A custom `tabs` array is exact: only the named commands are placed, in each tab's order, and nothing
  is added to Home automatically. A tab is omitted when none of its commands exists. (The built-in
  tabs use the same shape, but fill their members from the grouped-menu lists.) `quickAccess` names
  commands shown in the small bar above the tabs; `minimized: true` starts with the panels collapsed
  while the tab strip stays visible. The minimize button and the tab choice are part of the editor's
  UI state, not the saved document.

Commands carry `ribbonTab`, `ribbonGroup`, `ribbonOrder` and `contextual` metadata. A plugin command
  with no group joins Home; an unknown group uses its name as the caption. Set `contextual: 'table'`
  (or `image`, `link`) to show it on a tab that only appears while that kind of content is selected:

```js
editor.addCommand({
  name: 'highlightCell', label: 'Highlight cell', icon: 'brush',
  ribbonGroup: 'Table', contextual: 'table',
  run: function (ed) { /* … */ }
});
```

Entering that content activates the contextual tab, and leaving it returns to the tab that was
  active before, unless the user picked another tab while inside the context. `getUIState()` and
  `persistUI` keep the remembered real tab, never the contextual one, so a saved layout restores to
  a tab that exists without a table, image or link.

Built-in table editing lives on the contextual **Table** tab: insert and delete rows and columns,
  merge and split cells, toggle the header row, add a caption, set a header cell's scope, and delete
  the table. It joins the normal flow of Tab/Shift+Tab cell navigation, and Alt+Arrow moves the
  caret between cells while announcing the new position ("Row 2, column 3") through the live region.

When the panel runs out of width, whole groups move into a **More** flyout rather than buttons
  wrapping mid-group. The layout budget is one row on phone widths (≤ 640 px) and two rows
  otherwise; closing the flyout restores the groups. Icons stay 24 px with labels beneath them and
  captions stay attached to their group at every breakpoint and at 200% zoom. `persistUI: true`
  remembers the active tab, minimized state, pinned toolbar and theme under `aurora-docs:ui:<id>`;
  `getUIState()` and `setUIState()` read and write the same shape for an application that stores it
  elsewhere.

`mobileToolbar: 'auto'` moves a top or bottom toolbar to a fixed bottom bar on phones; `'bottom'`
  forces it and `'top'` keeps it in place. On a coarse pointer a floating **Format** action appears
  over a non-collapsed selection and opens the same menu as a full-width bottom sheet, with 44 px
  targets and 16 px dialog inputs. Set `touchSelection: false` to keep only the normal context menu.
  On a touch screen and on a fine pointer, `selectionToolbar: true` (the default) shows a compact
  bold/italic/underline/link/clear bar above a non-collapsed selection, with 44 px targets on a touch
  screen, and `contextualTools: true` shows row and column actions over a table cell or edit/unlink
  actions over a link on a fine pointer. Set either to `false` to turn it off. The bottom bar respects
  `env(safe-area-inset-bottom)`. Set `ribbon: { autoMinimize: true }` to start a ribbon collapsed on
  a phone-width viewport, leaving the tab strip visible. With `toasts: true` (or
  `{ position, max, timeOut, compact, container, hub, newestAtEdge, history, labels, closeLabel, onShow, onClose }`)
  the messages from `notify()` appear as corner cards in the Toastr style instead of in the status
  bar: a coloured card with an icon, a close button and a timeout, up to `max` at a time, and `max`
  stops at 6 so a loop cannot bury the page. `position` is `'top-right'` (the default),
  `'bottom-right'`, `'top-left'` or `'bottom-left'`; `compact` uses the small two-row card.
  `newestAtEdge` puts each new card at the corner edge and shifts older cards inward; by default the
  new card goes on the inner side. `history` keeps recent cards (`toastHistory()`, `replayToast()`
  and `clearToastHistory()`); `labels` and `closeLabel` localise built-in text and counts.
  `onShow(card)` runs after a new card is added, and `onClose(card, reason)` runs when one leaves
  (`timeout`, `close`, `escape`, `action`, `api`, `clear`, `trim` or `destroy`). History keeps plain
action data and returns copies; `destroy()` clears it. A late `runWithToast()` result is ignored
after close, clear, destroy or a replaced tag.
  `configureToasts(options)` applies option changes to live cards. The stack is a manual popover
  where supported, so cards sit above an open modal dialog. Message line breaks are kept, and
  custom theme variables for toast cards also style them. The cards come from the standalone
  AuroraToasts project beside this one, so the page needs no jQuery. A page that loads the separate `js/`
  files adds `/AuroraToasts/dist/auroratoasts.min.js` before `js/aurora-ui.js`; `npm run serve` maps that path to the sibling project, and `npm run toasts:export -- --out <folder>` prepares the same mount for a static host. Each corner has its own stack, and editors that
  use the same corner share it: an editor in another corner cannot move or drop another editor's
  cards, and `max` counts the cards in one corner; a shared corner keeps the smallest `max` of the
  editors that have cards there. When that corner is full, the editor that holds the most cards in
  it loses its oldest card first, so a burst takes its own cards off before a quiet editor's, and
  the new card always stays. A pinned card stays out of cap trimming; a low-priority card goes
  before a normal one, and normal before high. Each card carries its
  editor's theme, so a dark or high-contrast card keeps its colours in a corner another editor
  shares, and existing cards repaint when the theme, direction, close label or repeat count
  changes; other label changes apply to new cards. A changed corner, cap or timeout moves or
  re-arms them. `container` puts the stacks and live regions in a chosen element,
  selector, function that returns one, or shadow root instead of the page body; removing that
  container or shadow host clears its cards, stacks and live regions, and the next card uses the
  page body. The stacks respect safe-area insets, follow the visual viewport so a bottom stack
  moves above an on-screen keyboard, and follow rotation or resize. The countdown stops while the tab is hidden, while the pointer hovers the card or the
  keyboard is on it, and while one of the editor's dialogs is open (a tap on a touch screen does
  not hold it), and `pauseToasts()` and `resumeToasts()` give a page control the same hold. A
  focused card never times out or leaves through a cap. A message that arrives in the background
  is still there on return; the thin line at the bottom of a timed card shows the time that is
  left and pauses with it, and it hides under reduced motion. On a short screen each corner gets
  half the visible page and scrolls its own cards so two full corners never meet. A screen reader
  hears each message once: a polite status region holds normal messages and an assertive alert
  region holds errors, each with a line per message so two in the same moment are both spoken and
  neither interrupts a message already being read; mixed normal and error messages keep their own
  region and order. The stack is the first element of its container
  (`<body>` by default), so a keyboard reaches the close button before the editor, which keeps Tab
  for indentation; a message never takes focus. An action button, safe link, Close or Escape on a
  focused card removes it and returns focus to the element that held it before, or to the editor.
  `destroy()` takes an editor's cards, then the stack, and the last editor with toasts takes both
  live regions away. An editor with `dir="rtl"` gets right-to-left cards: the icon starts the line
  at the right and the close button ends it at the left, whatever direction the page around it has.
  `AuroraToasts.hub(options)` returns one shared manager for a name and container, so a page can
  send page-level messages through the same stacks and live regions as the editors. The first call
  configures it; later calls with the same name and container return it unchanged. Editors with
  the same `hub` and container share it: `destroy()` releases only that editor's use, and the hub
  goes away on the last release or hub change. An editor that joins an existing hub keeps its
  first-call options; only a hub change gives it a fresh manager, and separate hubs keep separate
  history. The Toastr
  facade (`aurora-toastr.js`) accepts `onShown`, `onHidden` and `onClick` globally or per call
  through all four entries (global, CommonJS, ES module and minified).

  A repeat of the same message from the same editor in the same corner is one card: it restarts its
  own countdown, shows a small count now and does not speak again instead of stacking. A `tag`
  replaces the card that carries it, so `notify('Saving…', 'info', 0, 'save')` becomes
  `notify('Saved.', 'ok', undefined, 'save')` on the same card; `closeToast('save')` or
  `closeToast(card)` takes the card
  away without a result. An optional `action` (`{ label, onClick, href, target, rel }`) adds a button
  or safe link before Close, a list adds several, and a tagged update replaces the card's action
  too. A sixth `cardOptions` argument (`{ position, compact, dismissible, pinned, priority }`)
  overrides that card; `dismissible: false` hides Close and ignores Escape. `notify()` returns the
  card, `clearToasts()` takes every card of one editor at once, and `runWithToast(work, options)`
  wraps a promise with a loading card and a success or error card, with Retry and Undo actions.
  `timeOut` is a number or an object with
  `ok`, `info`, `warning` and `error`; an error stays until it is closed by default. A long message
  gets more time (40 ms for each character past 40, up to twice the option), so a reader gets time
  to finish it; a timeout you pass is used as it is. A card the
  reader is on is not the one dropped when the corner is full, a very long message scrolls inside
  its card instead of filling the screen, and a touch screen gets a 44 px close button. At a phone
  width both corners of one edge span the page, so the second stack on that edge moves below the
  first, and the shift follows a resize. A printed page shows no cards at all, and in forced colours
  a card keeps an edge of the system colour.

Code view and read-only states are visible on the bar: a mode chip names the state, the code
  button's label becomes **Visual view** while code is active, and commands that cannot run are
  disabled with an **Unavailable** explanation. Save reports **Saving…**, **Saved** or a failure on
  the save button itself, including `aria-busy` while the request is in flight.

### KeyTips and user customization

Press **Alt** while the editor has focus to show Office-style KeyTips: a letter badge appears on
  every ribbon tab and on the active tab's commands. Typing a tab's letter selects that tab and
  shows its command keys; typing a command's letter runs it. Escape, a click, or focusing away hides
  the badges. Keys are unique within their scope and are exposed as `aria-keyshortcuts` where the
  platform reports them.

The gear at the end of the tab strip opens **Customize ribbon**. A writer can add or remove Quick
  Access commands, reorder them, hide tabs, or reset the ribbon to its configured defaults. Changes
  apply immediately and are stored in the same `persistUI` state as the active tab; they never alter
  the document. `editor.openRibbonCustomize()` opens the same dialog, and the hidden
  `customizeRibbon` command makes it available in the command palette.

### Command palette

`editor.openCommandPalette()` opens a searchable list of every available command (Ctrl/Cmd+Shift+P
  by default). Type to filter by label or group; Up/Down move, Enter runs, Escape closes. It uses
  the same commands as the ribbon, so a plugin command is present without extra registration.

## React adapter

`adapters/react.js` is an optional ES module. It imports React and the ESM core, and adds no runtime
  dependency to the core or to a plugin bundle. `useAuroraDocs(options)` returns
  `[hostRef, editor]`; `<AuroraEditor value={html} onChange={setHtml} options={…} />` writes `value`
  only when it differs from the editor, so typing is not interrupted. A ref receives the editor
  instance.

```jsx
import { AuroraEditor } from 'auroradocs/adapters/react.js';

<AuroraEditor value={html} onChange={setHtml} options={{ ribbon: true }} />;
```

## Web component, Trusted Types and server rendering

### `<aurora-docs>` element

`adapters/element.js` defines a custom element for pages that use neither React nor the class API:

```html
<script src="/dist/auroradocs.min.js"></script>
<script src="/adapters/element.js"></script>
<aurora-docs id="doc" content="<p>Hello</p>" placeholder="Start writing"></aurora-docs>
```

| Attribute | Option it sets |
| --- | --- |
| `content` | `initialContent`, and later updates replace the document. |
| `placeholder` | `placeholder`. |
| `lang`, `theme` | `lang`, `theme`. |
| `ribbon` | `ribbon` (presence is true). |
| `readonly` | `setReadOnly()`; toggling the attribute toggles it. |
| `min-height` | `minHeight`. |
| `icon-path`, `lang-path` | `iconPath`, `langPath`; they default to `icons/` and `lang/` beside the adapter file, so a page in a subfolder needs no extra setup. |
| `dialog-form-styles` | `dialog.formStyles` (`'host'` or `'editor'`); it applies to dialogs opened from then on. |
| `dialog-engine` | `dialog.engine` (`'auto'`, `'aurorabox'` or `'native'`). |
| `id` | `id`, also used for drafts and UI state. |

The element exposes `ready` (a Promise of the editor), `editor`, `value` (get or set the HTML),
  `getHTML()`, `setHTML(html)` and `save()`. It emits `aurora-ready`, `aurora-change`
  (`detail.html`) and `aurora-save`, all bubbling, so a framework can bind one listener on a parent.
  `AuroraDocs.defineElement(name)` defines the same class under another tag; a second registration
  gets a thin subclass because a custom element constructor can only be used once. Removing the
  element destroys its editor and moving it in the DOM does not; a removed element that is put back
  restores its text and builds one editor again.

### Trusted Types

Every HTML write goes through `AuroraDocs.setHTML(element, html)`, and lazy plugin chunks go
  through `AuroraDocs.scriptURL(url)`, both using a policy named `auroradocs`. On a page with
  `require-trusted-types-for 'script'`, allow that name:

```
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types auroradocs
```

The policy does not sanitise: untrusted content still goes through `sanitize()` first. The
  `auroradocs` policy allows `createHTML` and `createScriptURL`. Use
  `AuroraDocs.html(html)` for a `TrustedHTML` value or `AuroraDocs.scriptURL(url)` for a script
  address of your own, and set `AuroraDocs.trustedTypes = false` before creating an editor to skip
  the policy (for a host that installs its own). Without the API the helpers return the plain
  string, so the same code runs on older browsers. `test/trusted-types.mjs` covers the basic paths;
  `test/trusted-types-full.mjs` runs editing, save, preview, print, plugin and restore flows under
  enforcement.

### Rendering on a server

`server/render.mjs` renders stored editor HTML without a DOM, for RSS, email or a server-rendered
  page:

```js
import {
  sanitize, sanitizeReport, render, toText, isSafeUrl, POLICY_VERSION, POLICY_HASH
} from 'auroradocs/server/render.mjs';

const clean = sanitize(storedHtml);
const { html: cleaned, report } = sanitizeReport(storedHtml);
const { html, issues } = render(storedHtml, { lang: 'de', dir: 'rtl' });
const summary = toText(storedHtml);
console.log(POLICY_VERSION, POLICY_HASH, report.counts, report.reasons);
```

It reads the same allowlists as `sanitizer/rules.json` minus `iframe`, which it removes by default.
  Pass `{ allowYouTube: true }` to `sanitize()` to keep a bare youtube-nocookie embed, with fixed
  attributes and no children, when storing editor HTML; `render()` keeps that embed only for the
  `html` profile. `isSafeUrl(value, opts?)` applies the same URL policy as the browser and PHP
  sanitisers. `sanitizeReport()` returns the cleaned HTML with the same `counts` and `reasons` as
  the browser and PHP report APIs; `POLICY_VERSION` and `POLICY_HASH` match `AuroraDocs.SANITIZE_POLICY`
  and `sanitizer/rules.json`. `test/sanitize-report.mjs` checks all three runtimes agree, and
  `test/server-render.mjs` compares the policies so they cannot drift. `render()` reports what it
  removed; `toText()` returns readable plain text. Do not import the editor or its plugin ES module
  entries in server code: they need `window` and a DOM. The saving guide lists
  [what the sanitiser removes](SAVE-ENDPOINTS.md#what-the-sanitiser-removes), with before-and-after
  examples, and [lost-content reports and migration](SAVE-ENDPOINTS.md#lost-content-reports-and-migration).

## Built-in text and image tools

Five tools are part of the core rather than plugins: find and replace, the word count, image resize
  and rotate, image slots and the alt-text prompt. They load with the core script, need no `plugins`
  entry, and each is controlled by one top-level option. Their options are also listed in the
  [options reference](OPTIONS.md#text-and-image-tools).

#### Find and replace

**Find** on the toolbar, `Ctrl+F` or `Ctrl+H` opens the bar in the full-width status slot, with
  `Ctrl+H` focusing the replace field. Matches are painted with the CSS Custom Highlight API, so the
  document is never modified; a browser without the API still finds matches and scrolls to them.

```js
AuroraDocs.create('#editor', { search: { enabled: true } });
```

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | `false` hides the Find button and disables both shortcuts. |

Methods: `openSearch(needle?, caseSensitive?, options?)` opens the bar and optionally searches at once;
  `closeSearch()` closes it and clears the highlights; `searchCount()` returns the matches in the
  open bar; `searchEnabled()` and `setSearchEnabled(on)` read or change the button and shortcuts.

The bar has checkboxes for **Whole word**, **Regex** and **Selection only** beside **Match case**.
  `searchOptions()` returns `{ caseSensitive, wholeWord, regex, selectionOnly }`, and
  `setSearchOptions(options)` changes any of them and runs the search again. A regular expression
  that is invalid, too long, too complex (nested quantifiers that can backtrack) or past its matching
  step limit shows a message and finds no matches. An invalid or unsafe pattern never changes the
  document. In regex mode the replacement text expands capture references such as `$1`, `$&`, `$$`
  and `$<name>`; plain replacement text is inserted literally. Search stops at 10,000 matches and
  the count says so. Whole-word search uses Unicode word characters, so Cyrillic, Greek and accented
  letters count as letters.

#### Word count

The counter sits in the right status slot: words and characters, plus the selected-word count while
  a selection is inside the editing area. It follows typing, deletion, paste and `setHTML()`.

```js
AuroraDocs.create('#editor', {
  wordcount: { chars: true, selection: true, onCount: function (stats) {} }
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Show the counter. |
| `chars` | `true` | Show characters as well as words. |
| `selection` | `true` | Append the selected word count. |
| `onCount` | `null` | Called with `{ words, characters, selectedWords }` after every count. |

Methods: `wordCount()` returns `{ words, characters, selectedWords }`; `refreshWordCount()` recounts
  after a change made outside the editor. The `wordcount` event carries the same object. There is no
  toolbar command.

#### Image resize and rotate

Click an image to select it. A dashed overlay appears over the picture with two handles: the square
  handle at the bottom-right resizes it, keeping its proportions, and the round handle above it
  rotates it in steps of 15 degrees. Click outside the image, or press Escape, to deselect.

```js
AuroraDocs.create('#editor', { imageResize: { enabled: true, minSize: 24, step: 15 } });
```

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Turn the overlay off; images can still be edited in the image dialog. |
| `minSize` | `24` | Smallest width or height in pixels a resize can reach. |
| `step` | `15` | Rotation step in degrees; a drag snaps to multiples of it. |

Methods: `selectImage(img)` and `deselectImage()`; `focusImageHandle()` moves focus to the resize
  handle and returns `true`, or `false` when no image is selected; `rotateImage(img, deg)` sets the
  rotation (normalised to -180 to 180); `resizeImage(img, w)` sets the width and keeps the
  proportions; `imageResizeEnabled()` and `setImageResizeEnabled(on)`. An image carrying
  `data-aurora-no-resize` is part of a widget (the map plugin's tiles, or a host's chart or
  signature picture): it is never selected, resized or rotated, and the attribute survives
  `getHTML()` so the editor still knows it after a reload. Add it to any picture the editor should
  leave at its own size.

The new width and height are written to the image's attributes, and the rotation is saved as a
  `rotate()` transform with a `data-rotate` attribute, so both survive save and reload. The overlay
  and handles are editor UI and are never saved.

The handles are in the keyboard tab order and labelled. With the resize handle focused, Left and
  Right resize by 10 px (Shift: 1 px); with the rotate handle focused, the arrow keys rotate by the
  `step`. The overlay is a labelled group, so a screen reader announces the controls.

#### Alt-text prompt

After each edit, an image with no alt text, an empty alt, or an alt that is only a file name (such
  as `IMG_2041.jpg`) gets a small prompt beside it. A writer can type a description, or press
  **Decorative**, which sets an empty alt that screen readers skip. Images that already have a good
  description are left alone. The prompts are editor UI and are removed from the saved HTML; the
  decorative flag is kept in the saved HTML (`data-decorative`), so it survives a reload.

```js
AuroraDocs.create('#editor', { altPrompt: { enabled: true, fileName: true } });
```

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Start with the prompts on. |
| `fileName` | `true` | Treat file-name-like alt text as missing. |

Methods: `checkAltText()` returns the sources of the images that need text; `altPromptEnabled()` and
  `setAltPromptEnabled(on)`.

## Plugins

### Forms runtime

The `forms-runtime` module applies a saved form's conditional fields without an editor. It is in
  `dist/auroradocs.full.js` and as `plugins/forms-runtime/aurora-forms-runtime.js`; the `forms`
  plugin loads it before itself, and a published page can load it alone:

```html
<script src="plugins/forms-runtime/aurora-forms-runtime.js"></script>
```

It auto-attaches once, applies `data-ad-show-if` on load and on input, and listens for submit. The
  `AuroraFormsRuntime` global exposes `attach(root)`, `detach(root)`, `apply(root)`,
  `attributes(form)`, `serialize(form)`, `validate(form, { focus, summary })`, `submit(form)`,
  `pending(form, on, message)`, `settle(form, ok, message)`, `parseCondition`, `conditionHolds` and
  `setStrings`. `attributes(form)` returns the normalized `{ action, method, target, dir }`; `dir`
  keeps `ltr`, `rtl` or `auto` and is empty otherwise. `serialize(form)` returns the same shape plus
  `values` as the forms plugin and matches `FormData` for visible controls. A submit emits
  `aurora:formsubmit` with `{ form, payload, idempotency, settle }`; a listener that calls
  `event.preventDefault()` takes over the request, while a valid form with no listener keeps its
  native submit. `settle()` clears the pending state and announces success or failure. Validation
  adds a linked `role="alert"` summary, `aria-describedby` error text and localized messages from
  the document language. The runtime re-applies conditions on reset and `pageshow`.

  Condition expressions support `field=value`, `&` (AND), `|` (OR), `!=`, `~=` (contains), `^=`
  (starts with), `$=` (ends with) and a bare field (truthy). `test/forms-runtime.mjs` exercises the
  published-page path, `aurora-forms-runtime.css` supplies the standalone layout, and
  `examples/forms-endpoint/server.mjs` is a guarded, schema-aware receiver.

The plugin reference — every shipped plugin, its options and its API — has its own page:
[Plugin reference](PLUGIN-REFERENCE.md). The sections that used to live here are listed below in the
order they appear there, so a link to one of their anchors still lands on this page — each row
carries that section's original anchor.

## File manager (AuroraFM)

The file manager is **AuroraFM** — the embeddable manager with local files, URL, Unsplash and
  further stock tabs, uploads with progress, an image editor and a dual-pane mode. AuroraDocs ships
  no file manager of its own any more; it integrates AuroraFM:

- `vendor/fm.min.js` and `vendor/fm.min.css` on the page (feature-detected; without them the editor
  shows a status-bar error when file features are used).
- `openFileManager(opts)` opens AuroraFM's own modal picker. It resolves with the selected assets,
  which are handed to `opts.onPick(url, asset)` — `url` is the asset's full-size `src`, `asset` is
  AuroraFM's payload (`{ type, provider, filename, title, alt, src, … }`). `opts.onCancel()` runs
  when the picker is dismissed. `mode` maps to AuroraFM's `accept` and the Files/Unsplash tabs
  (`image` allows `image/*`, `video`/`audio` restrict to files).
- `fileUploadButton(mode, onDone)` posts to the server's `action=upload` with AuroraFM's field names
  (`file`, `name`, `dir`) and fm.php's CSRF `token` field. When the page does not set
  `fileManager.token`, the button reads the token from the endpoint's `action=config` once (same
  origin, session cookie) and reuses it for the next uploads.
- The editor passes `fileManager.url` as the endpoint, `fileManager.token`, the editor language, and
  its theme (dark editors get a dark manager). Put anything else in `fileManager.options`, which is
  passed to AuroraFM as-is — see AuroraFM's typings (`endpoint`, `tabs`, `multiple`, `maxUpload`,
  `menuItems`, `hooks`, …).

### The server backend

AuroraFM's server backend ships in this project as `vendor/fm.php` (part of the AuroraFM
  distribution). The demo pages point at it explicitly — `index.html` and the demo editors use
  `fileManager: { url: 'vendor/fm.php' }`, the standalone examples pass
  `endpoint: '../vendor/fm.php'` — because fm.js's own default is `fm.php` beside the page. It needs
  the PHP CLI or a PHP-capable server, and a writable `vendor/uploads/` folder (the demo ships one
  with two sample files; uploads and generated thumbnails land there and in
  `vendor/uploads/thumbs/`). Without a reachable backend the manager shows its connection error, and
  the editor's status bar reports failed uploads. `vendor/fm-config.php` (optional) carries the
  backend's settings — API keys for the stock tabs, `auth` (shared secret), upload limits and more;
  see fm.php's header for the full list.

The old `filemanager/index.php` backend has been removed with the old client. `test/fm-backend.mjs`
  runs the whole stack (PHP's built-in server, fm.php, the picker) when the php CLI is available.

`AuroraFM.open()` resolves with **one asset object** in single-pick mode and an array in multiple
  mode (`multiple: true`). The editor bridge and the examples accept both shapes; `getSelection()`
  and the `select` event always deliver arrays.

### The editor's dialog and AuroraBox

`AuroraFM.open()` hosts itself in AuroraBox when that is loaded, otherwise in its own native
  `<dialog>`. Inside the editor the same rule applies, with one addition: AuroraBox hosts one dialog
  at a time, so when an editor dialog is already open there, the manager is mounted into a native
  `<dialog>` stacked above the AuroraBox session instead. There the manager mounts in AuroraFM's own
  modal mode, so it carries its full picker styling (provider tab header, close button, Insert
  control) and the editor shell stays invisible around it (see [Dialog
  engine](../README.md#dialog-engine)).

### Standalone use

AuroraFM also works without the editor:

```html
<link rel="stylesheet" href="vendor/fm.min.css">
<div id="box" style="height:420px"></div>
<script src="vendor/fm.min.js"></script>
<script>
  var fm = AuroraFM.mount(document.getElementById('box'), {
    theme: 'light',
    onSelect: function (assets) { console.log(assets.map(a => a.src)); }
  });
  // or the modal picker:
  AuroraFM.open({ multiple: true }).then(function (assets) { /* assets or null */ });
</script>
```

`fm.getSelection()` returns the current selection in the asset shape — one asset, an array with
  `multiple: true`, or `null` — and `fm.destroy()` removes the manager. The full contract — options,
  events, `editor()`, custom stock providers — is in AuroraFM's `fm.d.ts`.

### Examples

Each page shows the setup source it uses and ends with the options it sets; the generated
examples gallery repeats that source beside each description.

| File | Shows |
| --- | --- |
| `examples/fm-embed.html` | AuroraFM embedded in the page, reporting the selected assets. |
| `examples/fm-dialog.html` | AuroraFM's own modal picker (`AuroraFM.open()`), resolving with the assets. |
| `examples/page-theme.html` | `data-theme` on `<body>`: an `theme: 'auto'` editor follows the page live while a fixed-theme editor ignores it. |
| `examples/track-changes.html` | The track changes plugin: record, accept and reject edits. |
| `examples/blocks.html` | The Blocks plugin: insert reusable blocks, locked or inline. |
| `examples/image-resize.html` | Resize and rotate an image in the editor. |
| `examples/image-slots.html` | Image slots: a picture the writer can replace. |
| `examples/new-features.html` | Link suggestions, alt-text prompts, footnotes, link and accessibility checks in one editor. |
| `examples/seo.html` | The SEO check plugin, marking problems in place. |
| `examples/spreadsheet-map.html` | Spreadsheet paste and the OpenStreetMap picker. |
| `examples/templates.html` | Templates with fields, Insert or Replace, and image slots. |
| `examples/new-plugins.html` | The newer plugins (TOC, revisions, comments, limits, spell-check, theme, code language, cell styling, Markdown, slash commands) and their APIs. |
| `examples/google-fonts.html` | The Google Fonts plugin and the `externalFonts` option. |
| `examples/office-paste.html` | Office paste (with its options) and dropping images into the editor. |
| `examples/tables.html` | Table commands, merged cells, column widths and the header drag handle. |
| `examples/multiple-editors.html` | One class selector mounting an editor in every match, options per element, and `createAll()`, `get()` and `destroyAll()`. |
| `examples/auto-hide-toolbar.html` | A toolbar that appears on hover or focus, its pin, and an always-visible one beside it. |
| `examples/collapsed-side-toolbar.html` | A left or right toolbar as a Tools rail, beside the expanded toolbar. |
| `examples/csp.html` | The editor on a page with a Content-Security-Policy in a meta tag. |
| `examples/dialog-engine.html` | AuroraBox dialogs beside the native `<dialog>` engine. |
| `examples/dialog-transitions.html` | Choosing and previewing the open and close animations. |
| `examples/cms-form-styles.html` | A CMS form stylesheet styling dialog fields, and `formStyles: 'editor'` pinning the editor's skin. |
| `examples/codemirror.html` | CodeMirror in the source view, with the plain textarea as the fallback. |
| `examples/markdown-reference-de.html` | A German Markdown syntax reference, with `lang: 'de'` and the grouped text menu bar. |
| `examples/web-component.html` | The `<aurora-docs>` custom element, its attributes, properties and events, and use from Vue, Svelte and Angular. |
| `examples/save-endpoint/` | A reference Node save endpoint that re-sanitises with the project's sanitiser in jsdom. |

## Files

The file layout, the bundle sizes and every size table have their own page:
[Files and sizes](FILES.md).

## Size report, drift and the ratchet

The size tools, their exit codes and how a ceiling changes are documented beside the tables they
produce: [Size report, drift and the ratchet](FILES.md#size-report-drift-and-the-ratchet).

## Draft recovery

`autosave` needs a server (`save.url`). `drafts` is the local safety net: while the writer types,
  the editor keeps a copy of the sanitised content in the browser's storage, so a reload, a crash or
  a closed tab does not lose the work. It is off by default.

```js
AuroraDocs.create('#editor', {
  drafts: { storage: 'local', interval: 800, restore: 'prompt' }
});
```

| Field | Default | Meaning |
| --- | --- | --- |
| `storage` | `'local'` | `'local'` (localStorage, survives a browser restart) or `'session'` (this tab only). |
| `key` | derived | Storage key. The default is `auroradocs:draft:` plus `options.id`, the container's `data-draft-id`, its `id`, or (for a container with no id) its position in the page, so a class of editors keeps its drafts when they are created in a different order. |
| `interval` | `800` | Milliseconds after the last edit before the copy is written. |
| `restore` | `'prompt'` | `'prompt'` shows a Restore / Discard banner above the toolbar on load; `'auto'` restores at once; `false` only records, for `draft()` and `restoreDraft()` in your own UI. |
| `maxBytes` | `2097152` | Largest copy to store, in characters. A document above it is not written, so a huge paste cannot fill the origin's storage with a copy that would fail anyway. |

`true` is the same as `{ restore: 'prompt' }`. The draft is cleared by a successful `save()`, and
  `discardDraft()` removes it by hand. A copy that matches the content already on the page is
  dropped rather than offered, so a saved document does not look unsaved after a reload.

Restoring runs the stored HTML through the sanitiser again, so a draft cannot bring in markup the
  editor would refuse. Storage can fail (private mode, a full quota), and a very large document may
  be over `maxBytes`; `saveDraft()` then returns `false`, the editor keeps working, and the status
  bar says once why the copy was not kept. `draftError()` is the same information for your own UI:
  `'too-large'`, `'quota'` or `'unavailable'`.

With `storage: 'local'`, another tab writing the same key while this document has unsaved changes is
reported in the status bar (`draftOtherTab`): the next autosave here would replace that copy.

The copy is readable by any script on the page, so use server-side saving for confidential content.

A host with no id and no `data-draft-id` is named by its position in the page, so inserting a new
element of the same tag above it changes the key and leaves the older copy behind. A list of
editors that can be reordered, or that gains items, should give each host a `data-draft-id`;
[examples/multiple-editors.html](../examples/multiple-editors.html) does that for its three
containers.

[examples/drafts.html](../examples/drafts.html) shows the whole path: type, reload, restore from the
  banner, and the `saveDraft()` / `draft()` / `restoreDraft()` / `discardDraft()` calls beside it.

## Read-only rendering

A saved document often needs to be shown without an editor: a public article page, an email view, a
  preview pane. `AuroraDocs.render()` sanitises the stored HTML, puts it in a `div.aurora-render`
  with the reading styles, and builds no toolbar, dialogs, icons or strings. It needs only
  `js/auroradocs.js` and `js/aurora-sanitize.js`; no editor is created.

```html
<link rel="stylesheet" href="dist/auroradocs.min.css">
<article id="post"></article>
<script src="js/auroradocs.js"></script>
<script src="js/aurora-sanitize.js"></script>
<script>
  AuroraDocs.render('#post', savedHtml);
  // or: AuroraDocs.render(el, savedHtml, { className: 'prose', sanitize: { removeTags: ['iframe'] } });
</script>
```

| Argument | Meaning |
| --- | --- |
| `target` | A selector or an element. It receives the rendered child. A missing target throws. |
| `html` | The stored HTML. It is sanitised first; `null` renders an empty element. |
| `options.className` | Added after `aurora-render`, for your own typography. |
| `options.id` | Sets the rendered element's id. |
| `options.markup` | Writes the stored HTML in `'html'`, `'plain'` or `'email'` and sets `data-markup` on the rendered element. Omit it for rich HTML. |
| `options.sanitize` | The same overrides the editor's `sanitize` option takes (`addTags`, `removeTags`, `addAttrs`, `addStyles`). |

It returns the element it made, so repeated renders can be cleared with `host.replaceChildren()`
  before the next call. The sanitiser's policy is the same one the editor uses, so a document that
  displays here is exactly the document the editor would keep.

`examples/render.html` renders a saved document, a hostile one, and the same content with
  `AuroraDocs.render` beside the editor that produced it.

## Markup conversion without an editor

A document saved as rich HTML can be rewritten in another profile without building an editor, for
  example turning a stored post into newsletter HTML before sending it:

```js
var email = AuroraDocs.formatMarkup(savedHtml, 'email');
var text = AuroraDocs.formatMarkup(savedHtml, 'plain');
```

The result is what `editor.getHTML()` would return in that profile: the input is sanitised first,
  `'plain'` gives one `<p>` per line of text, and `'email'` gives inline-styled markup with a removed
  player left as a link to its URL (a relative address is resolved against the current page). Any
  other value, or no value, returns the sanitised rich HTML. Email output also makes relative picture
  and link addresses absolute, because an inbox has no site origin.

It uses the default sanitiser and a DOM, so call it in the browser after `js/aurora-sanitize.js` has
  loaded; a host's `sanitize` option overrides are not applied. For a server, pass a DOM instead of
  the browser one after loading the same scripts into it:

```js
const { JSDOM } = require('jsdom'); // or linkedom
const dom = new JSDOM('');
const email = AuroraDocs.formatMarkup(savedHtml, 'email', { document: dom.window.document });
```

### Checking email output

`AuroraDocs.lintEmailMarkup(html, { document }?)` reads markup intended for the email profile and
returns a list of `{ code, tag, detail }` issues instead of rewriting it. It reports classes, ids,
`srcset`/`sizes`, players and embeds, `data-*` attributes, relative `href`/`src` values and inline
declarations a mail client drops. An empty list means the markup passes the same contract the
formatter enforces:

```js
var issues = AuroraDocs.lintEmailMarkup(AuroraDocs.formatMarkup(savedHtml, 'email'));
// [] — no class, id, srcset, player, data attribute, relative address or dropped declaration.
var bad = AuroraDocs.lintEmailMarkup('<p class="lead">Hi</p>');
// [{ code: 'class', tag: 'p', detail: 'lead' }]
```

The check runs on the sanitised markup, so an unsafe attribute is already gone before it is counted.
Pass `{ document }` to run it in Node or a test without a browser.

## Typed links

The link dialog asks for a **link type** as well as an address: **Web address**, **Email address**,
**Phone number** or **SMS number**. The type decides the scheme written to the `href` and the check
the value must pass. A web value without a scheme gets `https://`; a relative path, a `#anchor` and
an existing `http(s)` address stay as they are. Email becomes `mailto:`, a phone number `tel:` and an
SMS number `sms:` (optionally with `?body=`). A value that is not valid for the chosen type is
refused and the dialog stays open instead of writing a half-valid link.

| API | Result |
|---|---|
| `AuroraDocs.LINK_TYPES` | `['web', 'email', 'tel', 'sms']`. |
| `AuroraDocs.linkTypeOf(href)` | The type of a stored link, for preselecting the dialog. |
| `AuroraDocs.normalizeLink(type, value, markup?)` | A safe `href`, or `null` when the value is not one or the profile does not allow its type. |
| `AuroraDocs.linkTypesFor(markup)` | The types a profile allows (HTML all four, email web/email, plain none). |
| `AuroraDocs.detectLink(text)` | A typed link found in one plain-text token, or `null`. |
| `editor.linkTypes()` | The current profile's types, including `markupLinkTypes`. |
| `editor.pluginStatus()` | `{ active, skipped, markup }`; skipped plugins keep the profiles they support. |
| `editor.profileInfo()` | The profile, allowed link types, active and skipped plugins, and save-metadata version. |

The link dialog also reviews the value before writing it: a normalised address is shown, an
`http://` address offers **Use HTTPS**, and text that looks like a different address from the
destination gets a warning. The error and hint are connected to the field with `aria-describedby`
and `aria-invalid`, so the check is announced rather than only coloured. Pasted or typed URLs,
email addresses and phone numbers become typed links when `autolink` is on (the default), and a
link copied from an editor carries its profile so a cross-profile paste is reported as a
conversion instead of an unexplained loss. Set `autolink: false` to keep pasted text literal.

```js
AuroraDocs.normalizeLink('web', 'example.com/page');      // 'https://example.com/page'
AuroraDocs.normalizeLink('email', 'writer@example.com');  // 'mailto:writer@example.com'
AuroraDocs.normalizeLink('tel', '+1 (555) 010-0100');     // 'tel:+1(555)010-0100'
AuroraDocs.normalizeLink('sms', '+15550100?body=Hello');  // 'sms:+15550100?body=Hello'
AuroraDocs.normalizeLink('web', 'javascript:alert(1)');   // null
```

The sanitiser keeps exactly these schemes on an `<a href>` — `http`, `https`, `mailto`, `tel` and
`sms` — along with relative paths and anchors. It removes `javascript:`, `vbscript:`, `data:`,
`file:`, `blob:` and every other scheme, including one split with tabs or control characters. The
same list is used by the browser sanitiser, the Node renderer and `sanitizer/sanitize.php`.

## Translations

A language is a JSON file of key/value strings in `lang/`, named after the `lang` option
  (`lang/de.json` for `lang: 'de'`). Missing keys fall back to the built-in English strings, so a
  partial file still works. The English set is in `js/auroradocs.js` (`AuroraDocs.DEFAULT_STRINGS`)
  and mirrors `lang/en.json`.

Plugins ship their own English and German tables in their source files. A language file can
  translate those keys too, without touching the plugin. Precedence, highest first:

1. `options.strings` (inline overrides for one editor)
2. the language file (`lang/<code>.json`)
3. the plugin's own table
4. the built-in English strings

So adding a language is one JSON file: copy `lang/_template.json` (the English key set with a note
  for translators), translate it, and add any plugin keys you want translated (the keys are the ones
  a plugin passes to `editor.t()`, or the `strings.en` table near the top of its file). Then create
  the editor with `lang: '<code>'`. [TRANSLATING.md](TRANSLATING.md) is the short guide;
  `test/lang-template.mjs` checks the template still carries every key.

```js
AuroraDocs.create('#editor', { lang: 'fr', langPath: '/lang/' });
```

`test/i18n-keys.mjs` checks key parity and placeholders across the language files and every plugin
  table; `test/i18n-override.mjs` checks the precedence above.

## Security

Content is sanitised on load and on save, but the sanitiser runs in the browser. A browser sanitiser
  cannot protect against a request sent straight to the server, so server-side saving must check and
  clean the HTML again.

**Backend sanitising is the integrator's responsibility.** AuroraDocs sanitises content for the page
  it runs in; it cannot protect a database, an API or another client. Whatever receives saved HTML —
  PHP, Node, Python or a hosted CMS — must re-sanitise it against its own allowlist before storing
  or serving it. `sanitizer/sanitize.php` and its policy in `sanitizer/rules.json` are a reference
  for PHP, not a required or complete backend.

The shipped endpoints do this with the reference sanitiser rather than regular expressions:
  `filemanager/save.php` requires `sanitizer/sanitize.php`, and `examples/save-endpoint/server.mjs`
  runs `js/aurora-sanitize.js` in jsdom so both sides share `sanitizer/rules.json`.
  `test/save-endpoints.mjs` posts the payloads that defeated the old regex step
  (`<img/src=x/onerror=...>`, unquoted and space-prefixed `javascript:` links) to both and fails if
  any survives.

Neither endpoint is a complete application: they have no authentication, no authorisation and no
  CSRF protection. Add those (or put the editor behind your existing session layer) before exposing
  either one. `examples/production-backend/` shows a fuller Node and PHP shape with session login,
  ownership checks, CSRF tokens, rate limits, uploads and private storage. For a host deployment,
  `node scripts/security-preflight.mjs` checks live headers, CSP, cookies, demo gates and caps,
  and `node scripts/endpoint-contract.mjs` checks your save, revisions and forms routes against
  the contract. For server-side fetches of untrusted addresses, use `server/safe-fetch.mjs` or
  `server/safe-fetch.php`; the shared URL policy is not a guard against server-side request
  forgery. CMS metadata needs its own validation and encoding helpers (`scripts/cms-meta.mjs` and
  `examples/cms/cms-meta.php`); the body sanitiser does not clean `cms.*` fields.
  `SECURITY-NOTES.md` records the remaining review points, including the unverified PHP
  ones; [SECURITY.md](../SECURITY.md) holds the reporting policy and the deployment checklist.

## Browser support

Current versions of Chrome, Edge, Firefox and Safari. `test/cross-browser.mjs` runs the same eleven
  checks on Chromium, Firefox and WebKit; the suite runs Chromium, and CI runs all three. The CSS
  Custom Highlight API used by search needs a recent browser; without it the search still works
  without highlighting.

## Image slots

A snippet or template can mark a picture the writer should choose, with `data-aurora-slot`:

```html
<img data-aurora-slot="hero" src="placeholder.svg" alt="{{caption}}">
```

Image slots are built into the core. Slot pictures show a dashed outline and a tooltip. Clicking one
  opens the file manager in image mode. The chosen file replaces the picture's `src`, the editor is
  marked changed, and the outline is removed from saved HTML. The `data-aurora-slot` name is kept on
  save, so the slot can be changed again later.

```html
<div id="editor">
  <p>Our new office, from the street.</p>
  <img data-aurora-slot="hero" src="placeholder.svg" alt="Office exterior">
</div>
```

```js
AuroraDocs.create('#editor', { imageSlots: { enabled: true, onPick: function (name, url, ref) {} } });
```

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Set `false` to turn slots off: no outline, and clicking a slot does not open the picker. |
| `onPick` | `null` | Called as `onPick(slotName, url, ref)` after a pick. |

Methods: `imageSlots()` lists the slot names in order; `pickImageSlot(name)` opens the picker for
  one slot and resolves to the URL or `null`; `imageSlotsEnabled()` and `setImageSlotsEnabled(on)`.

A picked address is applied only if the sanitiser keeps it. A `javascript:` or other unsafe address
  is refused, the picture is unchanged, and `pickImageSlot()` resolves to `null`.

The demo block `hero-card` has a slot named `hero` with a self-contained placeholder picture.
