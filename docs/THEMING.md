# Theming

AuroraDocs is themed entirely through CSS custom properties on its root element, so a theme is a
set of property values rather than a second stylesheet. The `styles` option applies such a set to the
editor instance, and the three built-in themes set the same properties through a class.

Set properties at init:

```js
const editor = await AuroraDocs.create('#editor', {
  styles: {
    '--aurora-accent': '#0f766e',
    '--aurora-radius': '4px',
    '--aurora-font': '"Inter", system-ui, sans-serif'
  }
});
```

`styles` takes CSS property names — `'--aurora-accent'`, not `accent` or `accentColor` — and passes
each value to `setProperty` on the editor root, so values must be strings or numbers the browser
accepts. The same object can be passed to `setTheme()` to change a running editor.

## Where the variables live

- `css/auroradocs.css` defines the light theme on `.aurora`, the dark theme on
  `.aurora.aurora-theme-dark`, and the high-contrast theme on `.aurora.aurora-theme-hc`. The
  command palette, popovers and context menus repeat the same values on their own roots because they
  are mounted outside the editor.
- `theme: 'light' | 'dark' | 'hc' | 'custom' | 'auto'` chooses a class; `auto` follows `data-theme`
  on `<body>` and updates live. See [the page theme example](../examples/page-theme.html).
- `css/auroradocs.css` also styles the CodeMirror source view and the plain code view, which is where
  the syntax-token palette is used. The CodeMirror stylesheet itself is loaded only when the source
  view is opened.
- Dialogs, AuroraBox panels and the toast stack are appended to `<body>`, outside the editor root.
  They carry the theme class themselves, but they do not inherit custom properties set inline on the
  editor. The toast defaults sit on `:root` for that reason (see below).

In the tables below, a value under **Default** is the light theme's value, with the dark and
high-contrast overrides where they differ. A value marked *fallback* is not defined by any theme: the
rule reads `var(--aurora-<name>, <fallback>)`, so the fallback applies until you set the property
yourself.

## Surfaces and text

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-bg` | Editor background, including the toolbar and dialog box surfaces that use it | `#ffffff` (dark `#1b1e24`, HC `#ffffff`) |
| `--aurora-fg` | Body text | `#1d1f23` (dark `#e6e8ec`, HC `#000000`) |
| `--aurora-muted` | Secondary text: toolbar hints, counts, status text, table captions | `#5f6673` (dark `#9aa3b2`, HC `#1f2328`) |
| `--aurora-border` | Borders and separators on buttons, panels, tables and dialogs | `#d0d5dd` (dark `#3a4150`, HC `#000000`) |
| `--aurora-accent` | Links, focus rings, active tab underlines, KeyTips and other active accents | `#4f46e5` (HC `#000000`) |
| `--aurora-highlight` | Comment background, `mark`, and the current search-highlight colour | `#fde68a` (dark `#854d0e`, HC `#ffe600`) |
| `--aurora-surface` | Background of floating suggestion lists (link suggestions, map results) | *fallback* `#fff` |
| `--aurora-text` | Text colour inside those suggestion lists | *fallback* `inherit` |
| `--aurora-accent-soft` | Active toolbar button and open menu background, and hover and focus background of items in suggestion lists | `#eef2ff` (dark `#312e81`, HC `#000000`); list *fallback* `#eef2ff` |
| `--aurora-accent-fg` | Text and icon colour on accent-soft toolbar buttons, fields and mode chips | `#3730a3` (dark `#c7d2fe`, HC `#ffffff`) |
| `--aurora-line` | Horizontal-rule border and the equations preview border | *fallback* `#d1d5db` |

The fallback-only properties (`--aurora-surface`, `--aurora-text`, `--aurora-line`) have light
values, so a dark theme should set them if those lists are used: nothing in the theme classes does
it for you.

## Status and feedback

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-status-bg` | Status bar background | `#eef1f5` (dark `#20242c`, HC `#f2f2f2`) |
| `--aurora-dirty` | The unsaved-changes marker in the status bar | `#9a5200` (dark `#fcd34d`; chosen for AA contrast on each status bar) |
| `--aurora-saved` | Reserved for save-state styling | `#10b981` |
| `--aurora-note-bg` | Background of the offline/draft notice above the editor | *fallback* `#fef3c7` |

`--aurora-saved` is defined but no rule in the stylesheet consumes it yet, so changing it has no
visible effect today. The notice's text colour is fixed (`#78350f`), so a dark `--aurora-note-bg`
needs a matching rule of your own to stay readable.

## Toast notifications

`options.toasts` draws its cards on `<body>`, outside the editor root, the same way dialogs are. The
defaults therefore sit on `:root`, and each card copies its editor's theme class
(`aurora-theme-dark`, `-hc`), so each theme can set its own values and two editors can share a
corner. CSS variables passed to `setTheme('custom', styles)` whose names match the card tokens in
the table below (for example `--aurora-toast-bg-ok`) or name `--aurora-font` are also set on that
editor's cards, so a custom theme can colour them without a page stylesheet. The card styles live in
the sibling `AuroraToasts` project at `../AuroraToasts/dist/auroratoasts.min.css`. `build-min` copies
that file to `css/auroratoasts.min.css`, which `css/auroradocs.css` imports, so the unminified
stylesheet works in the published package and on a static host; the minified stylesheet carries it
inline.

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-toast-radius` | Corner radius of a card | `6px` (HC `0`) |
| `--aurora-toast-fg` | Text, icon and close button on the success, information and error cards | `#ffffff` |
| `--aurora-toast-bg-ok` | Fill of a success card (type `ok`) | `#2f7d32` (dark `#256c29`, HC `#14532d`) |
| `--aurora-toast-bg-info` | Fill of an information card | `#1c6f88` (dark `#165a70`, HC `#0c4a6e`) |
| `--aurora-toast-bg-warning` | Fill of a warning card | `#f0a020` (dark `#d6921a`, HC `#ffe600`) |
| `--aurora-toast-fg-warning` | Text on a warning card | `#1d1f23` (HC `#000000`) |
| `--aurora-toast-bg-error` | Fill of an error card | `#a32a24` (dark `#8a221d`, HC `#7f1d1d`) |
| `--aurora-toast-close-hover-bg` | Close button fill on hover or focus | `rgba(255, 255, 255, .18)` |
| `--aurora-toast-close-hover-bg-warning` | Close button fill on hover or focus of a warning card | `rgba(0, 0, 0, .12)` |
| `--aurora-toast-progress-color` | Countdown line colour | `currentColor` |
| `--aurora-toast-progress-opacity` | Countdown line opacity | `.35` |
| `--aurora-toast-font-size` | Card text size | `15px` |
| `--aurora-toast-line-height` | Card line height | `1.5` |
| `--aurora-toast-padding-block` | Card top and bottom padding | `14px` |
| `--aurora-toast-padding-inline-start` | Card start padding, on the icon side | `16px` |
| `--aurora-toast-padding-inline-end` | Card end padding, on the close side | `44px` |
| `--aurora-toast-compact-font-size` | Compact card text size | `14px` |
| `--aurora-toast-compact-line-height` | Compact card line height | `1.45` |
| `--aurora-toast-compact-padding-block` | Compact card top and bottom padding | `11px` |
| `--aurora-toast-compact-padding-inline-start` | Compact card start padding | `14px` |
| `--aurora-toast-compact-padding-inline-end` | Compact card end padding | `40px` |
| `--aurora-toast-touch-padding-inline-end` | Card end padding on a coarse pointer | `50px` |
| `--aurora-toast-compact-touch-padding-inline-end` | Compact card end padding on a coarse pointer | `52px` |
| `--aurora-toast-width` | Widest card stack | `360px` |
| `--aurora-toast-offset` | Gap of each stack from the window edges | `12px` (`8px` at phone width) |
| `--aurora-toast-gap` | Space between cards in a stack | `8px` |
| `--aurora-toast-shadow` | Shadow under a card | `0 6px 20px rgba(0, 0, 0, .25)` |
| `--aurora-toast-z` | Stacking layer of the card stacks | `10050` |
| `--aurora-toast-shift` | Distance one stack moves from its edge; the toast library sets it on a phone width, where two stacks share an edge | `0px` |
| `--aurora-toast-keyboard` | Extra bottom offset while an on-screen keyboard shrinks the visual viewport; the toast library sets it on the root | `0px` |
| `--aurora-toast-vvh` | Height of the visual viewport for short-screen limits; the toast library sets it on the root | `100dvh` |
| `--aurora-toast-duration` | Time the countdown line of a timed card runs; the toast library sets it on each card | `0ms` |

The dark theme uses deeper fills, each at 6.3:1 or better with its text. The high-contrast theme
darkens the fills again and turns the warning yellow, for a much larger margin:

| Theme | success | information | warning | error |
| --- | --- | --- | --- | --- |
| light | 5.1:1 | 5.7:1 | 7.7:1 | 7.2:1 |
| dark | 6.4:1 | 7.7:1 | 6.3:1 | 9.0:1 |
| high contrast | 9.1:1 | 9.5:1 | 16.6:1 | 10.0:1 |

`test/toasts.mjs` measures these ratios from the computed colours of the four cards in each theme, so
a change that drops a card below 4.5:1 fails the gate. A card with a timeout draws a thin countdown
line at its bottom edge in `currentColor`, so it follows the card's text colour; the line pauses
with the timer and hides under reduced motion.

## Toolbar, buttons and chrome

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-tb-bg` | Table headers, inline code blocks, offline status and other inset surfaces | `#f4f6f9` (dark `#242932`, HC `#ffffff`) |
| `--aurora-toolbar-bg` | Toolbar, menubar, ribbon tab strip, Quick Access and side panel background | `#ffffff` (dark `#20252d`, HC `#ffffff`) |
| `--aurora-toolbar-rule` | Rule under the text menu bar | `#e5e9f0` (dark `#343b48`, HC `#000000`) |
| `--aurora-tb-shadow` | Bottom shadow of the toolbar | `0 1px 2px rgba(16, 24, 40, .06)` (dark `0 1px 2px rgba(0, 0, 0, .35)`, HC `none`) |
| `--aurora-btn-hover` | Hover background of toolbar buttons, menu items and outline rows | `#eef1f6` (dark `#323945`, HC `#e6e6e6`) |
| `--aurora-btn-active` | Pressed button background | `#cdd6e3` (dark `#3f4858`, HC `#bfbfbf`) |
| `--aurora-icon-size` | Width and height of toolbar, menubar and ribbon icons | `18px` |
| `--aurora-radius` | Corner radius of buttons, panels and the dialog box | `6px` |
| `--aurora-fs-tap` | Height of the folded fullscreen strip on a phone, and the width of its grip and exit button | `44px` |
| `--aurora-block-color` | Outline and label colour for block outlines | per element type when outlines are on; *fallback* `#64748b` |
| `--aurora-primary` | Completed-task checkbox in the document body | *fallback* `#4f46e5` |
| `--aurora-save-primary` | Save button background while there are unsaved changes | *fallback* `#2563eb` |
| `--aurora-save-primary-hover` | Hover background of that Save button | *fallback* `#1d4ed8` |
| `--aurora-chars-head-h` | Height of the sticky search and tone header in the emoji picker; the editor sets it so group labels stick below the header | *fallback* `28px` |

`--aurora-block-color` is set on each block element while outlines are on
(`[data-aurora-type="p"]`, headings, lists, tables and the rest), so setting it on the root or through
`styles` does not beat those per-type rules. To recolour outlines, target the same selectors in your
own stylesheet.

## Revisions diff

These tokens colour the added and removed words in the Revisions compare view.

| Token | Controls | Default |
| --- | --- | --- |
| `--aurora-diff-add-bg` | Background of added words | `#dcfce7` (dark `#14351f`, HC `#e6ffe6`) |
| `--aurora-diff-add-fg` | Text of added words | `#14532d` (dark `#b7f7c8`, HC `#000000`) |
| `--aurora-diff-del-bg` | Background of removed words | `#fee2e2` (dark `#421b1b`, HC `#ffe6e6`) |
| `--aurora-diff-del-fg` | Text of removed words | `#7f1d1d` (dark `#ffc7c7`, HC `#000000`) |

## Typography and layout

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-font` | Editor UI font, and document text that does not set its own family | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` |
| `--aurora-min-height` | Minimum height of the editing area, code view and host | `200px` (from the `minHeight` option) |
| `--aurora-max-height` | Maximum height before the editing area scrolls | `none` (from the `maxHeight` option; `null` removes it) |

`--aurora-min-height` and `--aurora-max-height` are written by the `minHeight` and `maxHeight`
options when the editor starts. Setting them through `styles` works too, and is applied after the
options, so it wins. Prefer the options unless the value is part of a theme.

## Dialog motion

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-dlg-duration` | Open and close animation duration, set from `dialog.duration` | `180ms` |
| `--aurora-dlg-in` | Open animation name | `aurora-in-fade-zoom` |
| `--aurora-dlg-out` | Close animation name | `aurora-out-fade-zoom` |

The animations are chosen by `dialog.openTransition` and `dialog.closeTransition`; the variables are
how those choices reach the CSS. Set `--aurora-dlg-duration` directly only if you want a duration
that differs from `dialog.duration` (for example `0ms` under a reduced-motion rule).

## Source view

| Variable | What it controls | Default |
| --- | --- | --- |
| `--aurora-code-bg` | Code view and CodeMirror background | `#0f172a` (HC `#000000`) |
| `--aurora-code-fg` | Code view text, CodeMirror text and caret | `#e2e8f0` (HC `#ffffff`) |
| `--aurora-cm-tag` | Tag names in the source view | `#7dd3fc` |
| `--aurora-cm-attr` | Attribute names | `#fcd34d` |
| `--aurora-cm-string` | Strings | `#86efac` |
| `--aurora-cm-bracket` | Brackets and punctuation | `#cbd5e1` |
| `--aurora-cm-comment` | Comments | `#94a3b8` |
| `--aurora-cm-gutter` | Line numbers | `#94a3b8` |
| `--aurora-cm-rule` | CSS rule selectors and similar structural tokens | `#334155` |

The code view is dark in the light and dark themes alike, and the CodeMirror palette is defined once
on `.aurora` rather than per theme. If you set `--aurora-code-bg` to a light colour, set the seven syntax-token
colours and `--aurora-code-fg` as well, or the syntax colours will disappear into the
background. See the [options reference](OPTIONS.md) for the `codeView` option that loads
CodeMirror.

## Recipes

**Brand accent.** One property covers links, focus rings and active states:

```js
{ styles: { '--aurora-accent': '#0f766e' } }
```

**Dark editor on a light page.** Choose the built-in dark theme first, then adjust only what you
need. The page itself is not themed by the editor:

```js
{ theme: 'dark', styles: { '--aurora-bg': '#111827', '--aurora-toolbar-bg': '#1f2937', '--aurora-tb-bg': '#1f2937' } }
```

For an editor that follows the page's own light/dark switch, use `theme: 'auto'` and set
`data-theme` on `<body>`; see [the page theme example](../examples/page-theme.html).

**High contrast.** `theme: 'hc'` gives black on white with hard borders and a yellow highlight. It is
a colour theme, not a substitute for testing with a screen reader or forced-colours mode.

**Compact chrome.** Smaller icons and tighter corners without touching layout:

```js
{ styles: { '--aurora-icon-size': '16px', '--aurora-radius': '3px' } }
```

**Ribbon density.** The ribbon's layout comes from the `ribbon` option (`minimized`, `autoMinimize`,
`quickAccess`), not from custom properties. `--aurora-toolbar-bg`, `--aurora-accent`,
`--aurora-icon-size` and `--aurora-radius` still apply to it.

**Custom source-view palette.** Keep the background dark and replace the token colours:

```js
{ styles: {
  '--aurora-code-bg': '#0b1020',
  '--aurora-cm-tag': '#93c5fd',
  '--aurora-cm-attr': '#fde68a',
  '--aurora-cm-string': '#a7f3d0',
  '--aurora-cm-comment': '#94a3b8'
} }
```

**Colours shared with dialogs.** Because dialogs are mounted under `<body>`, properties set through
`styles` on the editor root do not reach them. Set the shared values on an ancestor both use, usually
`:root`, and let the editor's own inline values override them where needed:

```css
:root { --aurora-accent: #0f766e; --aurora-radius: 4px; }
```

**Toast colours.** The cards sit on `<body>`, so `styles` on the editor root does not reach them. Set
the properties on `:root` to restyle every editor's cards, and keep the text at 4.5:1 or better on
the new fill:

```css
:root { --aurora-toast-bg-ok: #0f766e; --aurora-toast-bg-info: #1e40af; --aurora-toast-radius: 4px; }
```

**Right to left.** Nothing in the theme is direction-specific: set `dir="rtl"` on the host (or a
parent) and the toolbar, menus and dialogs mirror with the document. No variable changes are needed.

## Pitfalls

- Inline properties from `styles` beat every theme class, so calling `setTheme('dark')` later does not
  remove them. Pass the new set to `setTheme('dark', styles)` or clear the properties yourself.
- Custom properties inherit, so setting `--aurora-accent` on `:root` themes every editor and dialog
  on the page; setting it on one editor's root themes that editor only.
- Dialog form fields follow the host's form styles: the editor gives them only a zero-specificity
  default in the low-priority `aurora.fields` cascade layer, in the editor's `.aurora` root as well,
  so an unlayered CMS `input`/`select`/`textarea` rule wins whatever its specificity and whether it
  loads before or after this file. The plugin dialogs (forms builder, map, Google Fonts, templates)
  are in that layer too. A CMS that wraps its form CSS in a cascade layer of its own must declare
  that layer after the editor's (`@layer aurora.fields, cms;` before its `@layer cms { … }`),
  because a layer declared first loses to one declared later. The stylesheet declares
  `@layer aurora.fields;` before any rule fills it, so that order is fixed rather than an accident
  of where the first field rule sits. Only the menu, dialog-button and image-handle chrome is
  re-asserted against bare element rules, and a host rule with `!important` can still override
  that. Prefer styling the host over editing `css/auroradocs.css`.
- The mobile 16px field size and the coarse-pointer 44px minimum are in `aurora.fields` as well, so
  a host rule that sets `font-size` or `min-height` replaces them. On a touch layout, keep form
  controls at least 44px tall in the host's own rule. A host can target `input.aurora-field-input`
  (every dialog body marks controls as they are added, including a form a plugin builds after its
  builder returns) instead of a bare element selector, so the CMS rule is scoped to the dialog and
  does not restyle the rest of the page.
- An engine too old for CSS cascade layers cannot apply the low-priority `aurora.fields` block.
  `buildShell` detects that (`CSS.supports('background', 'revert-layer')`) and adds
  `.aurora-no-layers`; the stylesheet repeats the default field skin under that class, still at
  field-selector specificity and without `!important`. Those engines keep a usable default form
  but do not get the host's layered precedence, so scope the host rules to the dialog there.
- `.aurora-form-styles-editor`, `.aurora-no-layers` and `.aurora-field-input` are public class
  names: a host may target them, but they are how the opt-out and the fallback work, so changing
  their meaning is a breaking change.
- `dialog: { formStyles: 'editor' }` opts a dialog back into the editor's skin when the host form
  CSS is not meant for it (an admin screen inside a CMS, say). It is per editor, or per dialog
  through `openModal(type, { dialog: { formStyles: 'editor' } })`, and it is the only supported
  place a field declaration carries `!important`.
- `theme: 'custom'` only sets the `aurora-theme-custom` class; it defines no values, so supply the
  tokens you need through `styles`, `:root` or your own stylesheet.
- The high-contrast theme sets its own toast values on each card
  (`.aurora-toast.aurora-theme-hc`), so a value you set on `:root` does not reach a high-contrast
  card. For a custom high-contrast look, add a rule for that selector after this stylesheet.
- The stylesheet has no `prefers-color-scheme` or `forced-colors` block of its own. Use `theme: 'auto'`
  for a page-driven dark mode, and check Windows high contrast with the `hc` theme or with
  forced-colours emulation in the browser.
