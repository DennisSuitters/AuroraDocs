# Troubleshooting

Start with three things: the browser console, the network panel, and `editor.getHTML()`. The editor
logs a warning for a language file or plugin it could not load, and `create()` throws at once when its
container is missing. If you are not sure whether the fault is yours, open
[`index.html`](../index.html) or an example page from the same server: if that works, the difference
is in your page, and if it does not, the cause is usually the server or the script order.

All paths below are relative to the folder you serve. The documentation assumes the project root is
the document root; if you serve it from a subfolder, prefix relative options such as `langPath`,
`iconPath` and `save.url` to match.

## The editor does not appear at all

**Usually because** the mount target was missing when `create()` ran, or the core script never
executed.

`new AuroraDocs(target)` throws `AuroraDocs: container element not found` when the selector matches
nothing. The same happens if you call `create()` in `<head>` before the container exists: run it after
the element, on `DOMContentLoaded`, or in the framework's mount hook. In React, Vue and Svelte the
element has to exist before the effect runs — see [framework integration](FRAMEWORKS.md).

If nothing is thrown, check the network panel for a 404 on `js/auroradocs.js` or on
`dist/auroradocs.min.js`, and confirm the element you mounted into is visible. A container with
`display: none` or no height still builds an editor you cannot see; give it a height or rely on
`minHeight`.

## The toolbar is missing, empty or in the wrong place

**Usually because** an option that hides it is on, or a command list removed its buttons.

| What you see | Cause | Fix |
|---|---|---|
| No toolbar at all | `locked: true` | `setLocked(false)` |
| An empty bar | `toolbar: []` | Drop the empty array, or list the commands you want |
| Only a thin bar with a pin | `autoHideToolbar: true` at rest | Hover or focus the editor, or click the pin |
| A narrow rail with a **Tools** button | `sideToolbar: 'collapsed'` | Set `'expanded'`, or click **Tools** |
| Flat bar although `ribbon: true` | `placement` is not `'top'` | `ribbon` requires `placement: 'top'` |
| Menus missing | `toolbar` is an array | An explicit `toolbar` takes precedence over `toolbarMenus` |
| One button missing | `features: { name: false }`, a contextual command, or the plugin is not loaded | Re-enable the feature, or load the plugin before `create()` |
| Bar at the bottom on a phone | `mobileToolbar: 'auto'` or `'bottom'` | Use `'top'` to keep it at the top |

An unknown name in `toolbar` is skipped silently by design, as are duplicates, hidden and contextual
commands: `'table'` commands only appear with the caret in a table, `'image'` and `'link'` ones only
inside those elements. Compare your list with the [command names](API.md#commands) and the
[options reference](OPTIONS.md#toolbar-and-interface).

## The page is unstyled, or the icons are words

**Usually because** the stylesheet is missing, a host stylesheet overrides the editor, or the icon
files are not reachable.

Load `css/auroradocs.css` (or `dist/auroradocs.min.css`) before creating the editor. The stylesheet
is scoped to `.aurora`, but a page-wide rule such as `button { … }` can still win on specificity; the
stylesheet re-asserts its own form controls at the end, so load it after your site CSS. See
[embedding in a host page](API.md#security) for the isolation layer.

Icons are fetched from `iconPath` when a control that uses one is first drawn, and a missing icon is
not an error: the button falls back to its text label. That is why a wrong `iconPath` shows a toolbar
of words; see [the toolbar shows text instead of icons](#the-toolbar-shows-text-instead-of-icons).

## The toolbar shows text instead of icons

**Usually because** the icon files are not where the editor looks, a policy blocks the fetch, or the
page has no network yet.

The editor resolves an icon as `icons[name]`, then `AuroraDocs.inlineIcons`, then
`<iconPath>/sprite.svg`, then `<iconPath>/<name>.svg`. At its default, `iconPath` follows the folder
the editor script was loaded from (with `dist/` or `js/` removed), so a CDN or `node_modules` import
finds the package's own `icons/`; an explicit `iconPath` is page-relative, and that is the one to check
when the folder lives somewhere else. Watch the network panel for `icons/sprite.svg`: a 404 means the
path, a request that never leaves the page means the policy.

Icons are fetched with `fetch()`, so a Content-Security-Policy needs `connect-src 'self'` for the
sprite and for any per-icon file; `img-src` does not apply.

A set that cannot be fetched emits `iconsfailed` with `{ names }` and switches the toolbar to the
buttons' text labels (`.aurora-icons-failed`) instead of empty boxes. `refreshIcons()` retries it, and
so do the `online` event and returning to the tab. To skip the requests altogether — the usual fix for
a `file://` page, a bundler that ships only `dist/`, or a policy you cannot change — load the generated
map after the editor script: `<script src="icons/inline.js"></script>`. `iconSprite: false` asks for one
file per icon, which is easier to reason about behind a CDN that rewrites paths.

## A dialog does not open, or opens unstyled

**Usually because** the dialog type has no builder, the vendor script is missing, or the browser has
no native `<dialog>`.

AuroraBox is used when `vendor/aurorabox.min.js` was loaded before `js/aurora-modals.js`; without it
the editor falls back to its built-in `<dialog>` engine and should look the same. Forcing
`dialog: { engine: 'aurorabox' }` does not conjure the library: with it missing the dialog still
opens, in the native engine, without AuroraBox's panel. A browser with no
`HTMLDialogElement.showModal` needs AuroraBox (or a polyfill), because the native engine has nothing
to open.

`openModal('<type>')` for a type nobody registered notifies `Unknown modal: <type>` and returns
`null`; register it with `registerModal()` first, and check the spelling of the built-in types.
Plugin dialogs exist only after their plugin has loaded.

Stacked dialogs (the file manager opened from the image dialog) always use a native `<dialog>` above
the AuroraBox session. If the second dialog appears behind the first, a host `z-index` is beating the
top layer; remove it rather than raising the editor's own values.

## Images, audio or video do not show

**Usually because** the Content-Security-Policy blocks the source, or the sanitiser removed it.

Dropped and pasted pictures are `data:` URLs until they are uploaded, so the policy needs
`img-src 'self' data: https:` (and `media-src` if you embed audio or video). The full policy is in
the [security section](API.md#security) and the README. Remote images need their own host in
`img-src`.

The sanitiser allows `data:` for images, video and audio only. A `data:` URL of another type is
removed on load and on save, and so is any attribute outside the allowlist — `data-id` needs
`sanitize: { addAttrs: { a: ['data-id'] } }`. See the [security notes](API.md#security).

If pictures vanish only after a save and reload, the server-side sanitiser is stripping them: it must
use the same `sanitizer/rules.json` policy. Do not replace it with a narrower hand-written filter.

## Saving fails, or the page reloads instead of saving

**Usually because** the save mode does not match the page, or the endpoint answers with something
other than a success status.

- `save: { url: null }` posts nothing. `save()` resolves with the HTML and calls `onSave` if you set
  one; that is the intended local path, not a failure.
- With a `url`, the editor POSTs `multipart/form-data` with `content` and `id`, and treats **any 2xx**
  response as success. A login redirect or a 200 error page therefore looks like a save: check the
  server log and the response body, not just the status.
- A 4xx/5xx, a network error or a CORS refusal rejects the promise, shows **Save failed** and leaves
  the document dirty. The draft, if enabled, stays in place.
- `save.submitBy: 'button'` submits the enclosing `<form>` instead of posting with `fetch`. With no
  form it rejects with the translated "no form" message; a form field named `content` that is a
  radio, checkbox or a group also rejects, because it cannot hold the document. Constraint validation
  runs first and focuses the invalid field.
- `autosave` needs `save.url` and is ignored in `submitBy: 'button'` mode. `drafts` is off by
  default, so unsaved work has no local copy unless you turn it on.
- The request carries cookies (`credentials: 'same-origin'`) but no CSRF token of its own. If your
  endpoint requires one, add it in a `fetch` wrapper around your own save or use button mode with a
  hidden field.

The request contract, both reference endpoints and the deployment checklist are on
[saving and serving](SAVE-ENDPOINTS.md).

## Pasted or dropped images disappear immediately

**Usually because** the image never reached the page, or the upload path is not configured.

A pasted or dropped image is inserted as a `data:` URL, so `img-src` must allow `data:`. If it
appears and then disappears on the next keystroke, the sanitiser is configured too tightly
(`removeTags: ['img']`, or an `addAttrs` entry that replaced the default image attributes).

Uploading instead of embedding needs `fileManager.url` (or AuroraFM's default `fm.php` beside the
page) and an endpoint whose upload action accepts the file and returns a URL. A failed upload is
shown as an editor notice; the image is not inserted. Check the endpoint's own size limit and that
`connect-src` allows the endpoint. See the
[file manager section](API.md#file-manager-aurorafm) and the
[image slots section](API.md#image-slots) if the slot never accepts a picture.

## Language files 404 and the interface stays English

**Usually because** the page is opened from disk, or `langPath` does not point at the JSON files.

Translations are fetched, so `file://` pages cannot load them: serve the folder over HTTP. The
editor logs `AuroraDocs: could not load <path> (HTTP 404), using English.` — read the path in that
message, because it is the exact URL it asked for. `lang` is the file name without `.json`
(`'de'` loads `lang/de.json`), and `langPath` must end with `/`. Inline `strings` overrides still
apply on top of the fallback. See [translating](TRANSLATING.md).

## A plugin does nothing, loads twice, or is reported as unknown

**Usually because** the plugin script was missing, loaded after `create()`, or loaded alongside a
bundle that already contains it.

`plugins: ['toc']` only instantiates a plugin that is already registered; otherwise the console says
`AuroraDocs: unknown plugin "toc"` and the editor continues without it. Load
`plugins/toc/aurora-toc.js` before `create()`, or let `loadPlugins()` fetch it — that helper reads
`plugins/manifest.json`, so it needs HTTP and the manifest beside the page. `lazyPlugins` loads after
the editor is ready and adds its buttons when it arrives.

Loading `dist/auroradocs.full.min.js` and then an individual plugin script registers the same name
twice; the later registration wins, and the editor still creates one instance per name. Pick the full
bundle or the individual scripts, not both. `AuroraDocs.loadPlugins()` skips a script that is
already on the page, so mixing tags and the helper is safe.

Calling `create()` twice on the same container builds a second editor inside the first one's markup:
create once per container and call `destroy()` before mounting again. Multiple editors need separate
containers.

## A keyboard shortcut does nothing

**Usually because** focus is outside the editor, the shortcut is disabled, or the browser claimed the
combination first.

Shortcuts are handled by the editor root, so focus must be inside the editor or its toolbar; a global
`document` listener of your own is a different thing. `shortcuts.enabled: false` disables them all,
and `shortcuts.keys` overrides a command by its name: `{ bold: 'Mod+Alt+B' }`. An unknown command name
in `keys` is ignored, so check the spelling against the [commands list](API.md#commands).

`Mod` is Control on Windows and Linux and Command on macOS. Combinations the browser or the operating
system already owns (for example `Mod+W`, `Mod+N`, or a screen reader's own keys) never reach the
page. In source view, commands without a code fallback are deliberately skipped. A locked or
read-only editor refuses editing shortcuts but keeps Print and Full screen. Plugin shortcuts exist
only after that plugin has loaded; `getShortcuts()` lists what the editor actually has.

## Find, replace or the contents list is out of date

**Usually because** the cached list was built before the document changed.

The find bar searches the editor's text as it is now, so it sees new content without a refresh; if
it reports no matches, check that the `search` option is not `{ enabled: false }` and that the text is
in the document rather than in a collapsed embed. `Mod+F` opens find and `Mod+H` opens replace; both
are part of the core, so no plugin is needed.

The table of contents and the outline cache their headings. After replacing the document with
`setHTML()` or importing content, call `editor.getPlugin('toc').refresh()` (or the outline plugin's
`refresh()`) before opening the list. The TOC plugin
assigns heading `id`s the first time the list is opened, so links to `#heading` only exist after it
has run at least once. See the [TOC plugin](PLUGIN-REFERENCE.md#table-of-contents-plugin) and the
[outline plugin](PLUGIN-REFERENCE.md#document-outline-and-offline-drafts).

## Edits are lost on reload or navigation

**Usually because** nothing stored them: the editor does not save on its own.

`drafts` is off by default and `autosave` needs `save.url`; without either, the document exists only
in the page. Turn on `drafts: true` for the browser copy and `warnUnsaved: true` for the
before-unload prompt, and check `isDirty()` if your own UI decides when to save. A rejected save
leaves the draft in place, so a reload after a failed save can still offer it back. See
[draft recovery](API.md#draft-recovery) and the [save options](OPTIONS.md#saving-and-drafts).

## The console reports a Trusted Types or CSP violation

**Usually because** the policy does not allow what the editor writes.

Under `require-trusted-types-for 'script'`, the policy name `auroradocs` has to be allowed:
`trusted-types auroradocs`. Without it the first HTML write throws. If your host installs its own
policy under that name, reuse it or set `AuroraDocs.trustedTypes = false` before creating the editor.
Both are described under [Trusted Types](API.md#trusted-types).

For styles, the editor's own chrome uses CSSOM and needs no `'unsafe-inline'`. Saved content that
carries `style="…"` does need `style-src 'self' 'unsafe-inline'` (or `style-src-attr`), and blocks
such as the map plugin may add their own sources; the table in the
[security section](API.md#security) lists them. A `securitypolicyviolation` event names the blocked
directive, which is faster to read than the console summary.

## Still stuck

Reduce the page to the shortest reproduction: the CSS link, the core scripts in the documented
order, one container, and `create()` with only the options involved. If it fails there, the
[examples folder](../examples/) has a working page for nearly every feature, and comparing its
script list and options with yours usually names the difference. When you report a problem, include
the browser and version, the console output, the exact options object and whether the page is served
over HTTP.
