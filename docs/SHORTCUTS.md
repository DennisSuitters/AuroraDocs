# Keyboard shortcuts

Every command with a default key is listed here. A shortcut works while focus is inside the editor
itself — the text, the toolbar, a menu or the find bar — and the browser's own action is suppressed
while the editor handles the key. Dialogs and the command palette live outside that root and have
their own keys; they trap focus and close on Escape. `Mod` is ⌘ on macOS and Ctrl on Windows
and Linux; matching ignores case and the order of modifiers, so `Mod+Shift+Z` and `shift+mod+z` are
the same shortcut.

Call `getShortcuts()` to read the command shortcuts in use at runtime, with the current labels and
the keys formatted for the platform. The F1 help dialog lists the same set, and the command palette
shows each command's key. It covers commands only: a key bound with `registerShortcut()` is not a command and is not included,
though the keys the shipped plugins add are listed under [Search and example plugins](#search-and-example-plugins).

To change a key, name its command in `shortcuts.keys`; the command keeps every other binding:

```js
var editor = new AuroraDocs({
  target: '#editor',
  shortcuts: { keys: { bold: 'Mod+Alt+B' } }
});
```

Set `shortcuts: { enabled: false }` to turn command shortcuts and registered keys off; Escape and the
text menu bar's own keys keep working. The option is in the [options reference](OPTIONS.md);
`registerShortcut()` and `getShortcuts()` are in the [API reference](API.md).

## History, files and help

| Action | Shortcut |
| --- | --- |
| Undo | `Mod+Z` |
| Redo | `Mod+Shift+Z` |
| Save | `Mod+S` |
| Print | `Mod+P` |
| Keyboard shortcuts (this list, in the editor) | `F1` |
| Search commands | `Mod+Shift+P` |

## Text formatting

| Action | Shortcut |
| --- | --- |
| Bold | `Mod+B` |
| Italic | `Mod+I` |
| Underline | `Mod+U` |
| Strikethrough | `Mod+Shift+X` |
| Subscript | `Mod+,` |
| Superscript | `Mod+.` |
| Remove formatting | `Mod+\` |

## Paragraphs and alignment

| Action | Shortcut |
| --- | --- |
| Quote | `Mod+Shift+Q` |
| Code block | `Mod+Alt+P` |

The three single-alignment commands (`Mod+Shift+L`, `Mod+Shift+E` and `Mod+Shift+R`) are off by
default because the **Justify** dropdown covers them. Turn one on with
`features: { alignLeft: true }` (or `alignCenter`, `alignRight`) and its key starts working.

## Lists

| Action | Shortcut |
| --- | --- |
| Bullet list | `Mod+Shift+8` |
| Numbered list | `Mod+Shift+7` |
| Indent | `Mod+]` |
| Outdent | `Mod+[` |

## Insert

| Action | Shortcut |
| --- | --- |
| Insert or edit a link | `Mod+K` |
| Insert or edit an image | `Mod+Alt+I` |
| Insert or edit a video | `Mod+Alt+V` |
| Insert or edit audio | `Mod+Alt+A` |
| Insert a table | `Mod+Alt+T` |

The table key exists only in a build that includes tables; a plugin's insert command works the same
way whether or not it has a default key.

## View

| Action | Shortcut |
| --- | --- |
| Code view | `Mod+Alt+C` |
| Fullscreen | `F11` |

## Search and example plugins

| Action | Shortcut |
| --- | --- |
| Find (built in) | `Mod+F` |
| Find and replace (built in) | `Mod+H` |
| Toggle a note (example plugin) | `Mod+Alt+N` |
| Insert a greeting (example plugin) | `Mod+Alt+G` |

The review plugins — track changes, revisions, comments, spell check, link check and the
accessibility checker — add toolbar commands without default keys. Use their buttons or the command
palette, or bind a key with `registerShortcut()`.

## Keys that are not command shortcuts

These are handled by the editor's own key handling rather than the command registry:

| Key | Where | Effect |
| --- | --- | --- |
| `Tab` | In a list item | Indent the item |
| `Shift+Tab` | In a list item | Outdent the item |
| `Tab` | In a table cell | Move to the next cell, adding a row at the end |
| `Alt+Arrow` | In a table | Move between cells without leaving the keyboard |
| `Tab` | Plain text | Insert four non-breaking spaces |
| `Escape` | Anywhere in the editor | Close a popover, context menu, side panel or dialog |

With `toolbarStyle: 'text'`, the menu bar has keys of its own while one of its buttons has focus:
Enter, Space or ↓ opens the menu, ← and → move between menus, and the menu's underlined letter opens
it directly. With `ribbon: true`, Alt shows the ribbon's KeyTips, a letter runs the matching command,
and Escape hides them. In the find bar, Enter and Shift+Enter step through matches and Escape closes
it. Dialogs trap focus while open, close on Escape and return focus to the control that opened them,
or to the editor when content opened them by double-click.

## Conflicts and overrides

- `shortcuts.keys` replaces the named command's default. It has no effect on other keys, and the
  value still has to be a combination the browser reports, such as `Mod+Alt+B`.
- Commands are checked in registration order and the first match wins. Core commands register before
  the extra commands, and plugins after both, so a plugin cannot take over a core key; override the
  core command's entry instead.
- Keys bound with `registerShortcut()` are checked only after no command matched. A plugin that both
  adds a command with a shortcut and registers the same combination — as the built-in search does for
  `Mod+F` — therefore runs the command.
- Two plugins that bind the same combination: the first one loaded wins. Give one of them a different
  key through `shortcuts.keys`, or leave its feature off.
- Setting a command's feature to `false` removes its button and its shortcut. A read-only or locked
  editor refuses editing shortcuts, and a shortcut that does not run still suppresses the browser's
  default action for that key.
- In code view only the commands that work there run: save, print, fullscreen, code view, help and the
  command palette. Other shortcuts are ignored until the editor is back in the visual view.
- `Mod+S`, `Mod+P`, `F1` and `F11` are browser keys. While focus is inside the editor and the editor
  handles them, the browser's action is suppressed; focus elsewhere on the page is unaffected.
