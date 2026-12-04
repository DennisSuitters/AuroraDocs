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
```

`destroy()` removes an editor from the registry. If one editor fails to initialise, `create()`
destroys the editors that call built and rejects, so the page is left as it was.

### Refreshing language files

A language file is fetched once per `langPath` + `lang` for the page. If the files change at
runtime, `AuroraDocs.clearLanguageCache()` clears that cache (and the once-per-file warnings), and
the next editor fetches them again.

## Public methods

These are the methods on an editor instance.

### Content

| Method | Returns | Description |
| --- | --- | --- |
| `getHTML(pretty?)` | string | The sanitised HTML. `pretty` adds line breaks. |
| `setHTML(html)` |  | Replaces the content. The HTML is sanitised first. |
| `getText()` | string | The plain text. |
| `insertHTML(html)` |  | Inserts HTML at the caret. The HTML is sanitised first. |
| `insertNode(node)` |  | Inserts a DOM node at the caret. |
| `insertText(text)` |  | Inserts plain text at the caret. |
| `sanitize(html)` | string | Runs the sanitiser on a string without changing the editor. |
| `getData(key)` | any | Reads a value stored with `setData`. |
| `setData(key, value)` |  | Stores a value on the editor. It is not saved into the HTML. |

### Saving and state

| Method | Returns | Description |
| --- | --- | --- |
| `save(options?)` | Promise | Saves the HTML: it POSTs `content` and `id` to `save.url` when set, else resolves with the HTML. With `save.submitBy: 'button'` it submits the enclosing form instead, after validation; `{ submitter }` carries an action button. See below. |
| `isDirty()` | boolean | True when there are unsaved changes. |
| `draft()` | object or null | The stored draft as `{ html, at }`, or `null`. See [Draft recovery](#draft-recovery). |
| `saveDraft()` | boolean | Writes the draft now. `false` when drafts are off, the copy is over `maxBytes`, or storage refuses the write. |
| `draftError()` | string or null | Why the last `saveDraft()` failed: `'too-large'`, `'quota'`, `'unavailable'`, or `null`. |
| `restoreDraft()` | boolean | Replaces the content with the stored draft. `false` when there is none. |
| `discardDraft()` |  | Forgets the stored draft. |
| `undo()` / `redo()` |  | Steps through history. |
| `focus()` |  | Focuses the editing area. |
| `hasFocus()` | boolean | True when the editing area has focus. |
| `setTheme(theme, styles?)` |  | Changes the theme at run time. |
| `setMode(mode)` |  | `'wysiwyg'` or `'code'`. |
| `isCodeView()` | boolean | True while the code view is showing. |
| `notify(message, type?, timeout?)` |  | Shows a message in the status bar. `type` is `'ok'` or `'error'`. |
| `setStatus(side, content)` |  | Sets the left or right status slot. |
| `lockStatus(owner)` |  | Stops notifications overwriting a plugin's status output. |
| `setReadOnly(on)` / `isReadOnly()` |  | Read-only mode. |
| `setLocked(on)` / `isLocked()` |  | The lock: view only, with the toolbar hidden. See the `locked` option. |
| `toggleFullscreen()` |  | Fills the browser window. |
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

**Column widths.** Drag the right edge of a header cell to resize its column. The width is saved
  with the table, so it is kept after a reload. The drag handles are editor chrome and are never
  saved. A merged header cell has a handle on its right edge, and it resizes the column that edge
  belongs to. Other columns keep their widths while you drag. The handle follows the column edge
  while you drag, and it stays on the edge after you release the mouse.

A demo of all the table commands and the column drag is in `examples/tables.html`.

### Text and image tools

| Method | Returns | Description |
| --- | --- | --- |
| `openSearch(needle?, caseSensitive?)` |  | Opens find and replace, optionally searching at once. |
| `closeSearch()` |  | Closes the bar and clears the highlights. |
| `searchCount()` | number | Matches in the open bar. |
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
| `openModal(type, opts?)` | Opens a dialog. Built-in types: `image`, `link`, `video`, `audio`, `table`, `help`, `about`, `filemanager`. |
| `closeModals()` | Closes every open dialog. |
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
| `registerShortcut(combo, fn)` | Binds a keyboard shortcut, for example `'Mod+Shift+K'`. |
| `getShortcuts()` | Lists the shortcuts in use. |
| `addContextMenuHook(fn)` | Adds items to the right-click menu. `fn(target, editor)` returns an array of items. |
| `addPasteHandler(fn)` | Runs before the default paste. `fn(ctx, editor)` gets the paste context: `ctx.html`, `ctx.text`, `ctx.event`, and `ctx.plain` (true for Ctrl+Shift+V). Return `true` (or set `ctx.handled`) to stop the default paste. |
| `getPlugin(name)` | Returns a plugin that is loaded in this editor. `AuroraDocs.getPlugin(name)` returns a registered plugin. |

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
  `<body>` (dialogs, menus, popovers) are scoped to their own `aurora-` classes. A host stylesheet
  that targets bare `input`, `button`, `dialog` or `div` elements can still override those surfaces,
  so the stylesheet ends with a small isolation layer that re-asserts the editor's form controls,
  menu chrome and image resize handles, using extra specificity and `!important` on layout. Include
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
| `state` | `{ dirty }` | The dirty state changes. |
| `save` | `{ html }` | A save succeeds. Fired from `save()`, after the POST or the immediate resolve. |
| `data` | `{ key, value }` | `setData` is called. |
| `focus` / `blur` | editor | The editing area gains or loses focus. |
| `modechange` | `'wysiwyg'` or `'code'` | The mode changes. |
| `fullscreen` | `{ on }` | Fullscreen is toggled. |
| `readonly` | `{ on }` | Read-only mode is toggled. |
| `locked` | `{ on }` | The lock is set or cleared. |
| `wordcount` | counts object | The built-in word count updates: `{ words, characters, selectedWords }`. |
| `mention` | user object | A mention is inserted. |
| `pluginsloaded` | `{ names }` | `loadPlugins()` initialised plugins that were not already loaded. |
| `pluginunloaded` | `{ name }` | `unloadPlugin()` removed a plugin. |
| `destroy` | editor | The editor is being destroyed, before its plugins and modals are removed. |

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

A button shows the icon named by its `icon` field, from `iconPath`, when one is given. Otherwise it
  uses the command's own name, so a command called `templates` shows `icons/templates.svg`. A
  command with no matching file shows its text label instead. Icons named by a command are loaded at
  start-up, so a new icon must be listed in `AuroraDocs.ICON_NAMES` (or given by the `icons` option)
  to be found.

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
  On a fine pointer, `selectionToolbar: true` (the default) shows a compact
  bold/italic/underline/link/clear bar above a non-collapsed selection, and `contextualTools: true`
  shows row and column actions over a table cell or edit/unlink actions over a link. Set either to
  `false` to turn it off. The bottom bar respects `env(safe-area-inset-bottom)`. Set
  `ribbon: { autoMinimize: true }` to start a ribbon collapsed on a phone-width viewport, leaving
  the tab strip visible.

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
| `exportBuffer({ gate })` | Resolves with a `Uint8Array` DOCX package. `gate` is `'off'` (default), `'warn'` or `'block'`; a blocking gate rejects when the accessibility report has an error. |
| `exportFile(name, { gate })` | Downloads the current document as `<name>.docx`. |
| `exportReport()` | The accessibility report for the current document: `{ issues, lang }`, each issue with `level`, `message` and the element it concerns. |
| `importReport()` | Counts and dropped parts from the last import. |

The import is sanitised like any other content and is one undoable change. The document is replaced,
  so keep a copy or prompt the writer first; the menu item says so.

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
| Footnote / endnote | `sup.footnote-ref` pointing at a notes `div`, with `id` and `href` between them. |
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

`editor.printPreview()` opens the same paged document in a clean window with a **Print** button;
  `editor.print({ preview: true })` does the same. Both hide the preview bar when the browser
  prints.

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
| `pageSize` | browser default | Any CSS page size, for example `'A4'`, `'letter'` or `'210mm 297mm'`. |
| `margin` | browser default | A CSS margin string, or `{ top, right, bottom, left }`. |
| `header` | `null` | Running header. `{title}`, `{date}` and `{url}` are replaced. |
| `footer` | `null` | Running footer, same tokens. |
| `pageNumbers` | `false` | Prints `Page N of M` in the bottom margin box. |

The generated document also gives headings `bookmark-level`, so a PDF has an outline, prints a
  running header and footer on every page, keeps table headers with `thead`, and prints
  `hr.page-break` as a page break.

## Collaboration

`plugins/collab/aurora-collab.js` is an optional adapter for two or more editors in one room. It
  sends revision patches, presence names and caret offsets, and falls back to a snapshot when a
  client cannot apply a patch. With no `url` it uses `BroadcastChannel`, which synchronises tabs of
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
  server should attach the authenticated user and ignore a client-supplied one. The adapter is not a
  CRDT: simultaneous edits are reconciled by asking for the newest snapshot, and the editor reports
  "Document changed elsewhere; synced to the latest version" rather than losing a change silently.
  Store the authoritative document on the server as well; a snapshot is not durable storage.

| Option | Default | Meaning |
| --- | --- | --- |
| `room` | `'default'` | Room name. BroadcastChannel prefixes it; a relay uses it for membership. |
| `url` | `null` | WebSocket relay. Omit for same-origin tabs. |
| `name` | `'Guest'` | Presence label. |
| `client` | random | Stable client id for this editor. |
| `color` | `'#4f46e5'` | Caret and chip colour. |
| `debounce` | `180` | Milliseconds between patch sends. |
| `endpoint` | `null` | Optional REST snapshot URL. A GET with `?room=` loads `{ rev, html }`; a debounced POST stores the same shape. |
| `token` | `null` | A bearer token or a function returning one. It is sent as `Authorization: Bearer …` and appended to the WebSocket URL as `token=`. |
| `saveDebounce` | `1000` | Milliseconds between snapshot POSTs. |
| `onStatus` | `null` | Called with `(connected, { room, client })` when the transport opens or closes, for a connection badge in the host UI. |

With an `endpoint`, a reconnect also reloads the newest durable snapshot, so a client that was away
  does not depend on another tab still being open. The endpoint must authenticate the request and
  derive the room and user from the session; never trust the client-supplied `client` field.
  `editor.getPlugin('collab')` returns `connected()`, `peers()`, `snapshot()` and `close()`.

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
  queues a JSON POST for each edit. Failed POSTs stay marked pending and retry on the browser's
  `online` event; the editor works normally with no server. On load, a differing copy offers
  **Restore** or **Discard**. `getPlugin('offline')` exposes `save()`, `load()`, `clear()`,
  `sync()`, `pending()` and `status()`.

```js
const editor = await AuroraDocs.create('#editor', {
  plugins: ['outline', 'offline'],
  pluginOptions: { offline: { endpoint: '/api/drafts/42' } }
});
```

| Option | Default | Meaning |
| --- | --- | --- |
| `endpoint` | `null` | URL that receives the draft as JSON. Without it the copy stays local. |
| `key` | editor id | IndexedDB record name. |
| `passphrase` | `null` | Encrypts the stored draft with AES-GCM (WebCrypto). The key is derived with PBKDF2 and never stored. |
| `worker` | `null` | App-shell service worker URL; `registerWorker()` uses it. |

With a `passphrase`, `locked()` is true until `unlock(passphrase)` succeeds; `encrypted()` reports
  whether the stored copy is encrypted. A wrong passphrase rejects `unlock()` and leaves the draft
  locked.

A sync that comes back `409 Conflict` keeps the local copy and records the server copy rather than
  overwriting the writer's work; `conflict()` describes it and `resolveSync('local' | 'server')`
  picks which copy wins. `registerWorker({ url, scope })` registers the shipped service worker
  (`sw/aurora-offline-sw.js`, copy it beside your page); without a `scope` it takes the worker's own
  directory, so a page in a subfolder works without extra configuration.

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
| `id` | `id`, also used for drafts and UI state. |

The element exposes `ready` (a Promise of the editor), `editor`, `value` (get or set the HTML),
  `getHTML()`, `setHTML(html)` and `save()`. It emits `aurora-ready`, `aurora-change`
  (`detail.html`) and `aurora-save`, all bubbling, so a framework can bind one listener on a parent.
  `AuroraDocs.defineElement(name)` defines the same class under another tag; a second registration
  gets a thin subclass because a custom element constructor can only be used once. Removing the
  element destroys its editor and moving it in the DOM does not; a removed element that is put back
  restores its text and builds one editor again.

### Trusted Types

Every HTML write goes through `AuroraDocs.setHTML(element, html)`, which uses a policy named
  `auroradocs`. On a page with `require-trusted-types-for 'script'`, allow that name:

```
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types auroradocs
```

The policy does not sanitise: untrusted content still goes through `sanitize()` first. Use
  `AuroraDocs.html(html)` for a `TrustedHTML` value of your own, and set
  `AuroraDocs.trustedTypes = false` before creating an editor to skip the policy (for a host that
  installs its own). Without the API both helpers return the plain string, so the same code runs on
  older browsers.

### Rendering on a server

`server/render.mjs` renders stored editor HTML without a DOM, for RSS, email or a server-rendered
  page:

```js
import { sanitize, render, toText, isSafeUrl } from 'auroradocs/server/render.mjs';

const clean = sanitize(storedHtml);
const { html, issues } = render(storedHtml, { lang: 'de', dir: 'rtl' });
const summary = toText(storedHtml);
```

It reads the same allowlists as `sanitizer/rules.json` minus `iframe`, which it always removes, and
  `test/server-render.mjs` compares both policies so they cannot drift. `render()` reports what it
  removed; `toText()` returns readable plain text.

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

Methods: `openSearch(needle?, caseSensitive?)` opens the bar and optionally searches at once;
  `closeSearch()` closes it and clears the highlights; `searchCount()` returns the matches in the
  open bar; `searchEnabled()` and `setSearchEnabled(on)` read or change the button and shortcuts.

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
  proportions; `imageResizeEnabled()` and `setImageResizeEnabled(on)`.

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
| `example` | `plugins/example/aurora-example-full.js` | — | `markdown-reference-de` |
| `theme-select` | `plugins/theme-select/aurora-theme-select.js` | — | `markdown-reference-de`, `new-plugins` |
| `code-lang` | `plugins/code-lang/aurora-code-lang.js` | — | `markdown-reference-de`, `new-plugins` |
| `cell-style` | `plugins/cell-style/aurora-cell-style.js` | — | `markdown-reference-de`, `new-plugins` |
| `toc` | `plugins/toc/aurora-toc.js` | — | `markdown-reference-de`, `new-plugins` |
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
| `link-check` | `plugins/link-check/aurora-link-check.js` | — | `markdown-reference-de`, `new-features` |
| `a11y-check` | `plugins/a11y-check/aurora-a11y-check.js` | — | `markdown-reference-de`, `new-features` |
| `direction` | `plugins/direction/aurora-direction.js` | — | `markdown-reference-de`, `new-features` |
| `google-fonts` | `plugins/google-fonts/aurora-google-fonts.js` | — | `google-fonts`, `markdown-reference-de` |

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
  { "id": "invoice", "name": "Invoice", "thumb": "invoice.svg", "file": "invoice.html" }
]
```

Paths are relative to the index. Placeholder names may contain letters, digits, `_`, `-` and `.`. An
  empty field inserts an empty string. The templates load over HTTP, so serve the page rather than
  opening it from disk.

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
  templates as well as snippets; see [Image slots](#image-slots).

```js
AuroraDocs.create('#editor', {
  plugins: ['templates'],
  pluginOptions: { templates: { index: 'plugins/templates/content/index.json' } }
  // or pass templates: [...] inline, in the same shape as the index
});
```

By default the filled template is inserted at the caret and the existing content stays. Set
  `mode: 'replace'` to replace the whole document instead. The change is undoable, and the document
  is marked dirty. Any other value throws an error when the editor starts.

```js
pluginOptions: { templates: { index: 'plugins/templates/content/index.json', mode: 'replace' } }   // 'insert' is the default
```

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
- Footnotes: `Text[^label]` with `[^label]: note` converts on import or with `fromMarkdown()`.
  References are numbered by first use and listed at the end with back-links. Footnotes do not
  convert while you type.
- Bold, italic, strikethrough (`~~text~~` or `--text--`) and code convert as soon as the closing
  marker is typed.
- A blockquote's consecutive lines form one paragraph, as in standard Markdown.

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

### Table of contents plugin

The `toc` plugin adds a **Contents** button that lists the document's headings and scrolls to the
  one you choose. It gives each heading an `id` the first time the list is opened.

```js
AuroraDocs.create('#editor', { plugins: ['toc'], pluginOptions: { toc: { minLevel: 1, maxLevel: 3, numbered: false } } });
```

Options: `minLevel` (default 1), `maxLevel` (default 3), `numbered` (default false). Methods on the
  plugin API: `entries()` returns `[{ level, text, id, number }]`, and `refresh()` recomputes the
  list.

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

Methods: `snapshot(label)`, `list()` (returns `[{ id, label, at }]`), `restore(id)` and
  `remove(id)`.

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
| `a` | The action: `list`, `get`, `save` or `remove`. |

Responses are JSON. Success is `{"ok": true, ...}`. Failure is `{"ok": false, "error": "..."}` with
  an HTTP status of 400 (bad field, unknown table, column or action), 403 (wrong or missing token),
  404 (content row or revision not found), 405 (not POST), 413 (content too large) or 500 (database
  or config error).

`list` and `save` return `revisions` (newest first, without the HTML). `save` also returns `id` and
  `label`. `get` returns `da`, the sanitised HTML to restore. `remove` returns `removed`.

The server generates each label from the save time (`YYYY-MM-DD HH:MM`, UTC).

Server-side, the endpoint sanitises the HTML before it stores it (removes scripts, styles, embedded
  objects, forms, event-handler attributes and unsafe `javascript:`, `vbscript:` and non-image
  `data:` URLs). It keeps only the newest `max` revisions for each content cell, set in
  `revisions/config.php`. The editor's `max` option is not sent to the server.

**Setup**

1. Copy `revisions/index.php` and `revisions/config.php` next to your editor page.
2. In `config.php`, list each content table and its editable columns under `tables`. Only these can
  be read or written. Example: `'articles' => ['body', 'summary']`.
3. Set the database connection with `dsn`, `dbUser` and `dbPass`, or with the environment variables
  `AURORA_DB_DSN`, `AURORA_DB_USER` and `AURORA_DB_PASS`. The default is a SQLite file next to the
  script. Set `AURORA_REVISIONS_TOKEN` (or `token` in `config.php`) to require a token, then put the
  same value in `server.token`.
4. The revisions table (`aurora_revisions`, named by `revisionTable` in `config.php`) is created on
  first use, using the MySQL or SQLite schema for your driver. It stores `id` (the revision's own
  id), `rid` (the content row's id), `t`, `c`, `label`, `da` and `created_at`. Your content tables
  must have an `id` column.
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
    storage: null,                       // same synchronous adapter shape as revisions
    onChange: function (list) { console.log(list.length + ' comments'); }
  }
}
```

Methods: `add(text)`, `list()`, `remove(id)`, `resolve(id)` and `count()`. Removing a comment
  removes its anchor and keeps the text it marked.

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

### OpenStreetMap plugin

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
  names are `h1`, `headingOrder`, `headingText`, `images`, `links`, `length` and `readability`.
- `onReport(report)`: called after each check with the report. A report has `errors` and `warnings`
  (each an array of `{ level, message, el }`), plus `words` and `h1Count`.

Methods on the plugin API, from `editor.getPlugin('seo')`:

- `run()`: runs a check and returns a Promise that resolves to the report.
- `clear()`: removes all marks and tips.
- `visible()` and `setVisible(on)`: show or hide the marks without removing them.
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
  Divider and Table (3 × 3).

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

The `footnotes` plugin adds a **Footnote** button. It asks for the note text and inserts a numbered
  reference at the caret. The notes are listed at the end of the content in a section generated from
  the references.

The note text is stored on the reference itself, so the notes save, reload and export with the
  content. Numbers follow document order: adding a note earlier in the text renumbers the later
  ones. Each note has a link back to its reference.

The saved markup uses standard elements (`sup`, `a`, `ol`, `li`) and the classes `footnote-ref` and
  `footnotes`. Methods: `notes()` (returns `[{ n, text }]`), `insert(text)`, `renumber()`. Empty
  notes are refused.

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
- an in-page link (`#name`) whose target id is not in the content.

With `checkRemote: true`, each `http(s)` link is also requested: a 404 or 410, or a failed request,
  is reported as broken. Remote checks run only when you press the button or call
  `run({ remote: true })`, one at a time, with a timeout and a cap (`maxRemote`, default 25). A
  browser blocks most cross-site requests, so a link the site will not let the browser check is
  reported as **unknown**, not broken. Opening a document never sends a request.

Methods: `run(options)` and `clear()`. `run()` resolves to a report where `broken`, `unsafe` and
  `unknown` are arrays of links, and `ok` is a **count** of the links that passed.

### Accessibility checker plugin

The `a11y-check` plugin adds an **Accessibility check** button. It marks problems a writer can fix,
  with the same in-place marks the SEO check uses. Problems are either errors (red) or warnings
  (amber):

- an image with no alt text (error). A decorative image is exempt.
- an empty heading (error),
- a link with no text a screen reader can read (error),
- a skipped heading level, such as H2 straight to H4 (warning),
- a table with no header cells (warning),
- text below `minFontPx` (default 12) in paragraphs and list items (warning).

Each check can be turned off with `checks: { headingOrder: false }`, and `minFontPx: 0` turns the
  font check off. The checks follow WCAG 2.2. This checker does **not** measure colour contrast:
  that needs the rendered colours, so use a full audit (such as axe) for it.

Methods: `run()`, `clear()`, and `setOption(name, value)`. `run()` resolves to a report where
  `errors` and `warnings` are **arrays** of findings (use `.length` for a count).

### Revision diff

The revisions panel has a **Compare** button on each revision. It compares that revision with the
  current content and shows a panel with the added words (underlined in green) and the removed words
  (struck through in red), with the counts in the header.

The comparison is word by word on the text. A change that is only formatting (bold, italic, a link's
  address) does not appear, because the words are the same. Use the revision itself to see it. The
  panel is built with text nodes only, so a revision's contents are never run as markup.

Programmatic use: `editor.getPlugin('revisions').compare(aId, bId)`, where either id can be
  `'current'`. It works in local mode and in server mode (it uses the same `get` request as
  Restore). Each comparison is shown in the panel and resolves to `{ segments, added, removed }`.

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

Options: `enabled: false`, `author: ''`, `onChange: fn(on)` (called when tracking is switched on or
  off). Methods: `enabled()`, `setEnabled(on)`, `toggle()`, `changes()` (the list of marked
  changes), `accept(el)`, `reject(el)`, `acceptAll()`, `rejectAll()`, `next()`, `prev()` (move to
  the next or previous change), and `clearEmptyMarks()`.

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

The example `examples/office-paste.html` shows both features, with a drop target and a working
  Office paste.

### Phones and small screens

Below 640px the side toolbars become a wrapping row above the content, and the toolbar's icon
  buttons hide their text labels; each button keeps its accessible name. The status bar stacks, with
  the notice above the counts, both spanning the full width. The search bar spans the full width.
  Dialogs fit the screen and scroll within it. On touch devices (`pointer: coarse`) buttons and
  dialog controls are at least 40px tall.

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
| `examples/auto-hide-toolbar.html` | A toolbar that appears on hover or focus, its pin, and an always-visible one beside it. |
| `examples/collapsed-side-toolbar.html` | A left or right toolbar as a Tools rail, beside the expanded toolbar. |
| `examples/csp.html` | The editor on a page with a Content-Security-Policy in a meta tag. |
| `examples/dialog-engine.html` | AuroraBox dialogs beside the native `<dialog>` engine. |
| `examples/dialog-transitions.html` | Choosing and previewing the open and close animations. |
| `examples/codemirror.html` | CodeMirror in the source view, with the plain textarea as the fallback. |
| `examples/markdown-reference-de.html` | A German Markdown syntax reference, with `lang: 'de'` and the grouped text menu bar. |
| `examples/web-component.html` | The `<aurora-docs>` custom element, its attributes, properties and events, and use from Vue, Svelte and Angular. |
| `examples/save-endpoint/` | A reference Node save endpoint that re-sanitises with the project's sanitiser in jsdom. |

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
| `css/auroradocs.css` | Styles, including the three themes. |
| `sanitizer/` | The sanitiser policy (`rules.json`, generated into `rules.php`) and `sanitize.php`, the reference server-side sanitiser. |
| `docs/API.md` | This reference. The guide is `README.md`. |
| `docs/DEVELOPING.md` | The developer guide: build, tests, how the documentation pages are generated, and the size-budget tools. |
| `docs/MIGRATING.md` | What changed for 1.0: Trusted Types, print setup, DOCX parts, conflicts, offline encryption, the math plugin, server rendering and the web component. |
| `adapters/element.js` | The `<aurora-docs>` custom element, with its types in `element.d.ts`. |
| `server/render.mjs` | DOM-free sanitiser and renderer for stored HTML. |
| `sw/aurora-offline-sw.js` | App-shell service worker for the offline plugin. Copy it beside your page. |
| `build-docs.mjs`, `scripts/docs-pages.mjs` | The documentation build and its page manifest (page order, navigation labels, plugin-to-API anchors). |
| `.nvmrc` | The Node version the build and checks need: 22.23.5, the version `size-baseline.json` was measured with. |
| `lang/` | Language files, `en.json` and `de.json`. A language file may also translate plugin strings; see [Translations](#translations). |
| `icons/` | SVG icons for the editor. |
| `favicon.svg` | Icon for the demo and example pages. |
| `vendor/` | The two integrated libraries: AuroraBox (`aurorabox.min.js`/`.css`) and AuroraFM (`fm.min.js`/`.css`, with its TypeScript definitions in `fm.d.ts`), plus AuroraFM's `fm.php` backend with its `uploads/` folder (sample files; uploads and thumbnails land here). |
| `filemanager/` | The demo save endpoint (`save.php`). Needs PHP. |
| `revisions/` | Database-backed revisions endpoint (`index.php`) and its settings (`config.php`). Needs PHP and a database. |
| `templates/` | Template index (`index.json`), the template HTML files and their thumbnails, used by the templates plugin. |
| `examples/` | Example pages, one per feature: every page ends with the options it sets and the functions it calls. The README's [Examples](../README.md#examples) table lists them all; `npm run docs` renders the same list at `examples.html` in the project root. |
| `SECURITY-NOTES.md` | Known gaps and production cautions. Read it before going live. |
| `playground.html` | A local demo: all 33 plugins, no backend. Open it with `npm run serve`; it is not part of the documentation pages. |
| Generated pages | `npm run docs` writes the documentation HTML into the project root: the guide (`docs.html`), the features and options pages, the API reference (`api.html`), the examples gallery (`examples.html`), the plugin catalog (`plugins.html` plus one page per plugin), `builder.html`, `changelog.html`, `security.html`, `developing.html`, `search.html` and the framework, saving, accessibility, migrating and translating pages. They reference the project's own files and share one navigation, an "On this page" list and previous/next links; `search.html` filters an inline index of every heading. Not tracked in git and never published. |

### Bundle sizes

<!-- size-report:start -->
`npm run sizes` prints this section from the files on disk; `npm run sizes:write` rewrites it,
and `npm run sizes:check` (part of `npm run check`) fails when any figure here, in the README
or in the CHANGELOG is stale. Minified, before compression:

| File | Size |
| --- | --- |
| `dist/auroradocs.min.js` | 225.5 KB (62.3 KB gzip, 52.5 KB brotli) |
| `dist/auroradocs.lite.min.js` | 208.1 KB (57.7 KB gzip, 48.8 KB brotli) |
| `dist/auroradocs.full.min.js` | 418.4 KB (120.8 KB gzip, 99.1 KB brotli) |
| `dist/auroradocs.min.css` | 76.4 KB (12.5 KB gzip, 10.8 KB brotli) |
| `dist/auroradocs.js` | 425.5 KB (111.3 KB gzip, 91.1 KB brotli) |
| `dist/auroradocs.esm.js` | 425.4 KB (111.3 KB gzip, 91.0 KB brotli) |
| `dist/auroradocs.lite.js` | 392.0 KB (103.6 KB gzip, 84.8 KB brotli) |
| `dist/auroradocs.full.js` | 802.1 KB (212.2 KB gzip, 168.1 KB brotli) |
| all 33 plugin files | 375.0 KB (193.2 KB minified) |

**Lower-effort encodings.** Quality 11 is the like-for-like baseline; a host that does not spend
maximum effort serves more. `gzip -6` and brotli quality 9 are what those users download:

| File | gzip 6 | brotli q9 |
| --- | --- | --- |
| `dist/auroradocs.min.js` | 62.5 KB | 56.5 KB |
| `dist/auroradocs.lite.min.js` | 57.9 KB | 52.4 KB |
| `dist/auroradocs.full.min.js` | 121.2 KB | 106.6 KB |
| `dist/auroradocs.min.css` | 12.6 KB | 11.6 KB |
| `dist/auroradocs.js` | 111.8 KB | 99.5 KB |
| `dist/auroradocs.esm.js` | 111.8 KB | 99.5 KB |
| `dist/auroradocs.lite.js` | 104.0 KB | 92.6 KB |
| `dist/auroradocs.full.js` | 213.1 KB | 183.9 KB |

**Budgets.** `size-budget.json` holds a gzip and a brotli ceiling for every published file and
page. Each ceiling carries a floor: a build passes only while it stays that far below the
ceiling, so passing always leaves room for the next change. A ceiling only moves through
`npm run sizes:ratchet` (down, to the measured size plus its floor, so the room the next change is
allowed is not given back) or `npm run sizes:raise` (up, with a reason),
which record the change in this table and in `CHANGELOG.md`. The plugin and package caps are in
the same file.

| File | Metric | Ceiling | Floor | Headroom | Since |
| --- | --- | --- | --- | --- | --- |
| `dist/auroradocs.min.js` | gzip | 64.6 KB | 1.5 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.min.js` | brotli | 53.5 KB | 0.2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.min.js` | raw | 228.3 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.min.js` | brotli9 | 58.3 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.min.js` | gzip | 59.5 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.min.js` | brotli | 50.0 KB | 0.5 KB | 0.7 KB | 2026-12-03 |
| `dist/auroradocs.lite.min.js` | raw | 210.5 KB | 1.5 KB | 0.9 KB | 2026-12-03 |
| `dist/auroradocs.lite.min.js` | brotli9 | 54.0 KB | 0.75 KB | 0.9 KB | 2026-12-03 |
| `dist/auroradocs.full.min.js` | gzip | 123.6 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.full.min.js` | brotli | 102.1 KB | 2 KB | 1.0 KB | 2026-12-03 |
| `dist/auroradocs.full.min.js` | raw | 423.3 KB | 4 KB | 0.9 KB | 2026-12-03 |
| `dist/auroradocs.full.min.js` | brotli9 | 108.7 KB | 2 KB | 0.1 KB | 2026-12-03 |
| `dist/auroradocs.min.css` | gzip | 13.2 KB | 0.5 KB | 0.2 KB | 2026-12-02 |
| `dist/auroradocs.min.css` | brotli | 11.4 KB | 0.5 KB | 0.1 KB | 2026-12-03 |
| `dist/auroradocs.min.css` | raw | 77.5 KB | 1 KB | 0.1 KB | 2026-12-03 |
| `dist/auroradocs.min.css` | brotli9 | 12.0 KB | 0.4 KB | 0.0 KB | 2026-12-03 |
| `dist/auroradocs.js` | gzip | 113.1 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.js` | brotli | 92.9 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.js` | raw | 428.3 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.js` | brotli9 | 101.3 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.esm.js` | gzip | 113.1 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.esm.js` | brotli | 92.8 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.esm.js` | raw | 428.2 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.esm.js` | brotli9 | 101.3 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.js` | gzip | 105.4 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.js` | brotli | 86.6 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.js` | raw | 394.8 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.lite.js` | brotli9 | 94.4 KB | 1 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.full.js` | gzip | 215.0 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.full.js` | brotli | 170.9 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.full.js` | raw | 806.9 KB | 4 KB | 0.8 KB | 2026-12-03 |
| `dist/auroradocs.full.js` | brotli9 | 186.7 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `playground.html` | gzip | 143.2 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `playground.html` | brotli | 123.9 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `core` | gzip | 77.1 KB | 1.5 KB | 0.8 KB | 2026-12-03 |
| `core` | brotli | 65.6 KB | 1.5 KB | 0.8 KB | 2026-12-03 |
| `common` | gzip | 105.9 KB | 2 KB | 0.8 KB | 2026-12-03 |
| `common` | brotli | 91.4 KB | 2 KB | 0.9 KB | 2026-12-03 |

Ceilings raised since the budgets were introduced:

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
| `dist/auroradocs.min.js` | brotli | 43 KB | 43.5 KB | 2026-12-01 | the save.submitBy form-submit branch is new code in the core bundle |
| `dist/auroradocs.min.js` | brotli | 43.5 KB | 44.5 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.min.js` | brotli | 44.5 KB | 46 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.min.js` | brotli | 46 KB | 47 KB | 2026-12-02 | the textarea mount and wrapped data field |
| `dist/auroradocs.min.js` | brotli | 47 KB | 49.8 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.js` | brotli | 49.8 KB | 54.5 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.min.js` | brotli | 54.5 KB | 55.4 KB | 2026-12-03 | AuroraDocs.create() initialises every element its target names |
| `dist/auroradocs.min.js` | brotli | 52.6 KB | 53.6 KB | 2026-12-03 | reuse warning and panel tooltip add source bytes; the terser switch pays for them and leaves 1 KB of room |
| `dist/auroradocs.min.js` | brotli | 52.6 KB | 53.5 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.min.js` | gzip | 47 KB | 48 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.min.js` | gzip | 48 KB | 50 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.min.js` | gzip | 50 KB | 51 KB | 2026-12-02 | declarative toolbar order and groups |
| `dist/auroradocs.lite.min.js` | gzip | 51 KB | 54.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.min.js` | gzip | 54.1 KB | 59.9 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | gzip | 59.9 KB | 60.8 KB | 2026-12-03 | AuroraDocs.create() initialises every element its target names |
| `dist/auroradocs.lite.min.js` | gzip | 60.8 KB | 61.8 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.min.js` | gzip | 58.7 KB | 59.5 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.lite.min.js` | brotli | 40.5 KB | 41 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.lite.min.js` | brotli | 41 KB | 43 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.lite.min.js` | brotli | 43 KB | 46 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.lite.min.js` | brotli | 46 KB | 50.7 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | brotli | 50.7 KB | 51 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.lite.min.js` | brotli | 51 KB | 52.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.lite.min.js` | brotli | 49.2 KB | 50 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.min.js` | gzip | 122 KB | 123 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.min.js` | gzip | 123 KB | 124 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `dist/auroradocs.full.min.js` | gzip | 124 KB | 127.4 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.min.js` | gzip | 127.4 KB | 127.6 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | gzip | 127.6 KB | 127.9 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | gzip | 127.9 KB | 129.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.min.js` | gzip | 122.7 KB | 123.6 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.full.min.js` | brotli | 102 KB | 103 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.min.js` | brotli | 103 KB | 103.3 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.full.min.js` | brotli | 103.3 KB | 106.4 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.min.js` | brotli | 106.4 KB | 106.5 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | brotli | 106.5 KB | 106.8 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.full.min.js` | brotli | 106.8 KB | 108.4 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.min.js` | brotli | 101.1 KB | 102.1 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `dist/auroradocs.min.css` | gzip | 12 KB | 12.5 KB | 2026-12-01 | host-isolation layer for CMS embedding, including image resize chrome |
| `dist/auroradocs.min.css` | gzip | 12.5 KB | 13.2 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.min.css` | brotli | 10.5 KB | 11 KB | 2026-12-01 | host-isolation layer for CMS embedding, including image resize chrome |
| `dist/auroradocs.min.css` | brotli | 11 KB | 11.7 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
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
| `dist/auroradocs.esm.js` | brotli | 71 KB | 73 KB | 2026-12-01 | image dialog rewrite, figure/caption ownership and caret handling |
| `dist/auroradocs.esm.js` | brotli | 73 KB | 76 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.esm.js` | brotli | 76 KB | 77 KB | 2026-12-02 | form textareas beside the editor seed and sync the document |
| `dist/auroradocs.esm.js` | brotli | 77 KB | 77.3 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.esm.js` | brotli | 77.3 KB | 81.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.esm.js` | brotli | 81.1 KB | 89.4 KB | 2026-12-03 | five tools (search, word count, image resize, image slots, alt prompt) moved from plugins into the core |
| `dist/auroradocs.esm.js` | brotli | 89.4 KB | 90.6 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.esm.js` | brotli | 90.6 KB | 92.5 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.esm.js` | brotli | 91.9 KB | 92.8 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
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
| `dist/auroradocs.full.js` | gzip | 200 KB | 203 KB | 2026-12-02 | the follow-up batch: form lifecycle, responsive sources, clipboard paste and CSP tests |
| `dist/auroradocs.full.js` | gzip | 203 KB | 204 KB | 2026-12-02 | textarea targets are mounted beside the hidden form field |
| `dist/auroradocs.full.js` | gzip | 204 KB | 205 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `dist/auroradocs.full.js` | gzip | 205 KB | 205.2 KB | 2026-12-02 | the built-in toolbar now declares its group order |
| `dist/auroradocs.full.js` | gzip | 205.2 KB | 210 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `dist/auroradocs.full.js` | gzip | 210 KB | 211.3 KB | 2026-12-03 | the packaging and documentation follow-up batch |
| `dist/auroradocs.full.js` | gzip | 211.3 KB | 212.3 KB | 2026-12-03 | search highlight slots widened to 32 and the language file is fetched once per langPath and lang |
| `dist/auroradocs.full.js` | gzip | 212.3 KB | 214.6 KB | 2026-12-03 | create() can reuse, defer and address editors, with per-element options, rollback, a named group and one warning per language file |
| `dist/auroradocs.full.js` | gzip | 214.1 KB | 215 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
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
| `playground.html` | gzip | 142 KB | 143 KB | 2026-12-02 | mount on a form target beside its data textarea |
| `playground.html` | gzip | 143 KB | 146.9 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `playground.html` | gzip | 142.3 KB | 143.2 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |
| `playground.html` | brotli | 124 KB | 125 KB | 2026-12-02 | textarea field detection beside and under another name |
| `playground.html` | brotli | 125 KB | 128.1 KB | 2026-12-02 | flat toolbar groups, narrow-width More overflow, customizer, mode and save feedback, and desktop selection/context tools |
| `playground.html` | brotli | 123 KB | 123.9 KB | 2026-12-03 | the cross-tab draft warning and its documentation grew this build; raised to the measured size plus its floor |

**File caps.** Two downloads are capped with a single number rather than a ceiling and a floor:
the declarations a TypeScript user gets, and the example pages' shared chrome, which a reader
downloads with every demo. A floor would be most of what either file may grow by, so the cap
is the whole limit.

| File | Used | Cap | Free |
| --- | --- | --- | --- |
| `index.d.ts` | 35.3 KB | 36.3 KB | 1.0 KB |
| `examples/options.css` | 1.0 KB | 1.5 KB | 0.5 KB |
| `examples/shell.css` | 3.3 KB | 3.4 KB | 0.1 KB |

**Reference configurations.** Most integrations load the core and a handful of plugins, not the
full bundle. These named sets are budgeted so the common choice cannot drift unnoticed:

| Configuration | Files | gzip | brotli |
| --- | --- | --- | --- |
| `core` | 2 | 74.8 KB (0.8 KB free) | 63.3 KB (0.8 KB free) |
| `common` | 9 | 103.1 KB (0.8 KB free) | 88.5 KB (0.9 KB free) |

**Page payloads.** A page pays for every script and stylesheet it references, compressed, and
those files are fetched separately, so the sum is the real transfer cost. `playground.html`
loads the core, the stylesheet, every plugin and AuroraBox.

| Page | Files | gzip | brotli |
| --- | --- | --- | --- |
| `playground.html` | 32 | 140.4 KB (143.2 KB ceiling) | 121.1 KB (123.9 KB ceiling) |

**Asset payloads.** These folders ship and load at run time without being scripts:

| Folder | Files | Size | Cap |
| --- | --- | --- | --- |
| `lang/` | 4 | 41.1 KB | 44 KB |
| `plugins/blocks/content/` | 16 | 5.7 KB | 10 KB |
| `plugins/templates/content/` | 9 | 3.6 KB | 8 KB |
| `vendor/` | 8 | 861.0 KB | 900 KB |
| `sw/` | 1 | 2.1 KB | 4 KB |

**Where the core's bytes come from.** The core is a concatenation rather than a module graph, so
there is nothing for esbuild's metafile to attribute. `node scripts/feature-cost.mjs` measures
each file by leaving it out of a full build and comparing brotli sizes (`--without a,b` asks the
same question about a group). The files share one compression dictionary, so the column does not
add up exactly, but it ranks them honestly:

| Source file | Compressed cost | Share of the core |
| --- | --- | --- |
| `js/aurora-ui.js` | 15.6 KB | 28% |
| `js/auroradocs.js` | 12.9 KB | 23% |
| `js/aurora-modals.js` | 5.4 KB | 10% |
| `js/aurora-extras.js` | 3.7 KB | 7% |
| `js/aurora-tables.js` | 3.1 KB | 6% |
| `js/aurora-format.js` | 2.5 KB | 4% |

**Where the stylesheet's bytes go.** The same leave-one-out measurement over the sections the
stylesheet already marks with comments:

| Section | Compressed cost | Share of the CSS |
| --- | --- | --- |
| Dialogs (native <dialog>, created and removed on demand) | 2.4 KB | 22% |
| Revision diff | 1.4 KB | 13% |
| Ribbon (options.ribbon: true): a tabbed Office-style bar | 1.2 KB | 11% |
| Editing area | 1.0 KB | 9% |
| Command palette (search every command) | 0.9 KB | 8% |
| page breaks, imported Word parts and equations | 0.9 KB | 8% |

**Every plugin.** Source, minified, and what a page downloads for that script alone. A plugin
over 40 KB minified or 12 KB brotli fails the budget, and so
does the set over 230 KB minified or 75 KB brotli.

| Plugin | Source | Minified | gzip | brotli |
| --- | --- | --- | --- | --- |
| `a11y-check/aurora-a11y-check.js` | 7.3 KB | 3.7 KB | 1.6 KB | 1.4 KB |
| `blocks/aurora-blocks.js` | 3.9 KB | 1.7 KB | 0.8 KB | 0.7 KB |
| `cell-style/aurora-cell-style.js` | 6.3 KB | 3.6 KB | 1.3 KB | 1.1 KB |
| `class-menu/aurora-class-menu.js` | 2.3 KB | 1.2 KB | 0.6 KB | 0.5 KB |
| `code-lang/aurora-code-lang.js` | 5.2 KB | 2.7 KB | 1.1 KB | 1.0 KB |
| `collab/aurora-collab.js` | 19.3 KB | 8.9 KB | 3.3 KB | 3.0 KB |
| `comments/aurora-comments.js` | 7.9 KB | 4.2 KB | 1.6 KB | 1.4 KB |
| `direction/aurora-direction.js` | 4.7 KB | 1.7 KB | 0.8 KB | 0.7 KB |
| `docx/aurora-docx.js` | 55.9 KB | 34.6 KB | 10.9 KB | 9.7 KB |
| `example/aurora-example-full.js` | 8.3 KB | 4.0 KB | 1.7 KB | 1.4 KB |
| `footnotes/aurora-footnotes.js` | 5.1 KB | 2.4 KB | 1.0 KB | 0.9 KB |
| `google-fonts/aurora-google-fonts.js` | 11.3 KB | 5.7 KB | 2.3 KB | 2.1 KB |
| `limit/aurora-limit.js` | 4.9 KB | 2.1 KB | 1.0 KB | 0.9 KB |
| `link-check/aurora-link-check.js` | 8.5 KB | 3.8 KB | 1.6 KB | 1.4 KB |
| `link-suggest/aurora-link-suggest.js` | 7.1 KB | 3.5 KB | 1.5 KB | 1.3 KB |
| `map/aurora-map.js` | 21.4 KB | 11.0 KB | 4.0 KB | 3.5 KB |
| `markdown-core/aurora-markdown-core.js` | 19.1 KB | 8.8 KB | 3.5 KB | 3.2 KB |
| `markdown/aurora-markdown.js` | 22.5 KB | 11.8 KB | 4.3 KB | 3.9 KB |
| `math/aurora-math.js` | 14.2 KB | 7.7 KB | 3.1 KB | 2.7 KB |
| `mention/aurora-mention.js` | 8.0 KB | 3.9 KB | 1.7 KB | 1.5 KB |
| `office-paste/aurora-office-paste.js` | 13.6 KB | 8.2 KB | 3.0 KB | 2.7 KB |
| `offline/aurora-offline.js` | 11.9 KB | 6.4 KB | 2.4 KB | 2.2 KB |
| `outline/aurora-outline.js` | 3.8 KB | 2.3 KB | 1.0 KB | 0.9 KB |
| `revisions/aurora-revisions.js` | 13.6 KB | 6.7 KB | 2.4 KB | 2.1 KB |
| `seo/aurora-seo.js` | 16.2 KB | 7.2 KB | 3.1 KB | 2.8 KB |
| `slash/aurora-slash.js` | 8.8 KB | 4.8 KB | 1.9 KB | 1.7 KB |
| `snippets/aurora-snippets.js` | 16.8 KB | 8.2 KB | 3.1 KB | 2.7 KB |
| `spellcheck/aurora-spellcheck.js` | 2.4 KB | 1.1 KB | 0.5 KB | 0.5 KB |
| `spreadsheet-paste/aurora-spreadsheet-paste.js` | 7.4 KB | 3.6 KB | 1.6 KB | 1.4 KB |
| `templates/aurora-templates.js` | 12.8 KB | 6.4 KB | 2.5 KB | 2.2 KB |
| `theme-select/aurora-theme-select.js` | 4.4 KB | 2.2 KB | 1.0 KB | 0.9 KB |
| `toc/aurora-toc.js` | 3.7 KB | 2.1 KB | 1.1 KB | 0.9 KB |
| `track-changes/aurora-track-changes.js` | 16.5 KB | 6.9 KB | 2.4 KB | 2.1 KB |

**Largest downloads.** The plugin set sorted by what it costs to fetch, rather than by source:

| Plugin | brotli | gzip |
| --- | --- | --- |
| `docx/aurora-docx.js` | 9.7 KB | 10.9 KB |
| `markdown/aurora-markdown.js` | 3.9 KB | 4.3 KB |
| `map/aurora-map.js` | 3.5 KB | 4.0 KB |
| `markdown-core/aurora-markdown-core.js` | 3.2 KB | 3.5 KB |
| `collab/aurora-collab.js` | 3.0 KB | 3.3 KB |
| `seo/aurora-seo.js` | 2.8 KB | 3.1 KB |

Inside the full bundle a plugin costs something different: `npm run cost -- --plugins` drops one
already-minified plugin at a time from the full bundle and recompresses (about twenty seconds),
so it is on demand rather than part of the check.

**Size history.** `npm run sizes:write` appends a row when the shipped numbers change
(`size-history.jsonl`), so slow growth is visible instead of remembered. Each row names the
version and commit that produced it, and the tarball it packed.

| Date | Version | Node | Core brotli | Lite brotli | Full brotli | CSS brotli | Playground brotli | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-03 | 1.0.0 | 22.23.5 | 54.3 KB | 50.2 KB | 104.5 KB | 10.7 KB | 124.1 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 54.3 KB | 50.2 KB | 104.6 KB | 10.8 KB | 124.2 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 54.3 KB | 50.3 KB | 104.6 KB | 10.8 KB | 124.3 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 54.3 KB | 50.3 KB | 104.6 KB | 10.8 KB | 124.3 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 55.2 KB | 51.1 KB | 105.5 KB | 10.8 KB | 125.1 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 52.4 KB | 48.6 KB | 99.0 KB | 10.8 KB | 121.0 KB | — |
| 2026-12-03 | 1.0.0 | 22.23.5 | 52.5 KB | 48.7 KB | 99.3 KB | 10.8 KB | 121.1 KB | — |
| 2026-12-04 | 1.0.0 | 22.23.5 | 52.5 KB | 48.8 KB | 99.1 KB | 10.8 KB | 121.1 KB | — |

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
  the documentation sources (`README.md`, `docs/API.md`) and the generated site pages all carry a
  ceiling, a floor and a history, and all of them are ratcheted. A site page is rebuilt before it is
  measured, so a budget never describes yesterday's HTML.

**Changing a ceiling.** `npm run sizes:raise` may sit at most its floor plus 1 KB above the measured
  size, records the measurement with the reason, and refuses a ceiling that stores room for prose
  nobody has written; `--force` is for deliberately reserved room. `npm run sizes:lower` goes the
  other way and refuses to set a ceiling below the current size. `npm run sizes:relax` is neither:
  it restores the floor when a measurement lands inside it without passing the ceiling, which is
  compressor or rounding noise, not a decision.

**What else can move.** A plugin more than `plugins.growthKB` above its baseline fails even under
  the per-plugin cap. `dist-hashes.json` (`npm run build:hashes`) pins `dist/` and the generated
  pages, so a different runner, zlib, esbuild or renderer is re-recorded deliberately; the weekly
  job checks it. `npm run ratchet:check` reports the ceilings a ratchet would lower and by how much,
  decided per ceiling so one tight artifact cannot hold the rest back; `-- --apply` performs it when
  any is due, `-- --slack <KB>` sets the smallest drop worth a pull request and `-- --max <n>` the
  most it lowers.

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
| `key` | derived | Storage key. The default is `auroradocs:draft:` plus `options.id`, or the page path and container id. |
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
| `options.sanitize` | The same overrides the editor's `sanitize` option takes (`addTags`, `removeTags`, `addAttrs`, `addStyles`). |

It returns the element it made, so repeated renders can be cleared with `host.replaceChildren()`
  before the next call. The sanitiser's policy is the same one the editor uses, so a document that
  displays here is exactly the document the editor would keep.

`examples/render.html` renders a saved document, a hostile one, and the same content with
  `AuroraDocs.render` beside the editor that produced it.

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
  either one. `SECURITY-NOTES.md` records the remaining review points, including the unverified PHP
  ones.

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
