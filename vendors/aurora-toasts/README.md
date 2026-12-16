# AuroraToasts

Standalone corner toast cards in the Toastr style. No dependencies and no jQuery. Use it on any
page; AuroraDocs uses the same project for its `toasts` option and bundles it in `dist/`.

## Use in a page

Add the stylesheet and the script, then make a manager:

```html
<link rel="stylesheet" href="aurora-toasts.css">
<script src="aurora-toasts.js"></script>
<script>
  var toasts = AuroraToasts.create({ position: 'top-right', max: 4, timeOut: 4000 });
  toasts.show('Draft saved', 'ok');
</script>
```

With a bundler:

```js
import AuroraToasts from 'aurora-toasts';
import 'aurora-toasts/style.css';

const toasts = AuroraToasts.create({
  position: 'top-right',   // 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left'
  max: 4,                  // most cards in one corner, 1 to 6
  timeOut: 4000            // milliseconds, a per-kind object, or 0 to keep a card until close
});
toasts.show('Saved', 'ok');
```

Minified page files are `aurora-toasts.min.js` (with `aurora-toasts.min.js.map`) and
`aurora-toasts.min.css`. The Toastr compatibility facade is `aurora-toastr.js`, with minified
`aurora-toastr.min.js` and the ES module entry `aurora-toastr.mjs`. The package.json exports map
exposes all of them. The source and shipped minified files are checked with
`node build.mjs --check`; `node build.mjs` rebuilds them with the pinned minifiers.

## API

`AuroraToasts.create(options)` returns a manager. The options are `position`, `max`, `timeOut`,
`compact` (`true` uses smaller type and padding and moves the actions under the message, for narrow
screens), `newestAtEdge` (put each new card at the corner edge and shift older cards inward; the
default adds it on the inner side), `theme` (`'dark'` or `'hc'` selects a card theme), `direction`
(`'rtl'` makes each card right-to-left), `closeLabel` (the accessible label of the close button,
default `'Close'`), `container` (an element, selector, function that returns one, or shadow root
that receives the stacks and live regions; the page body by default), `focusTarget` (where focus
returns after a card button removes a card when no previous element is known), `cardVars` (CSS
custom properties set on each card, such as `--aurora-toast-bg-ok` or `--aurora-font`), `onShow(card)`
and `onClose(card, reason)`. A close reason is `timeout`, `close`, `escape`, `action`, `api`,
`clear`, `trim` or `destroy`.

`timeOut` is a number for every kind, or an object with `ok`, `info`, `warning` and `error`.
Omitted kinds use 4000 ms, except `error`, which stays until closed by default. A timeout passed to
`show()` overrides the option for that card.

| Method | What it does |
| --- | --- |
| `show(message, type?, timeout?, tag?, action?)` | Shows a card and returns its element, or `null` when there is no document. `type` is `'ok'`, `'info'`, `'warning'` or `'error'`. `timeout` overrides the manager timeout; `0` keeps the card. A repeat of the same message in the same corner updates one card and adds a count without a second announcement; a `tag` replaces the card with that tag, its action and its timeout. `action` is `{ label, onClick }` or a list of them: each adds a button before Close, and a press dismisses the card and then calls `onClick(event, card)`. |
| `configure(options)` | Updates the manager options. Position, cap, timeout, order, card variables and container changes reach the cards already on the page: cards move, a full corner trims, and a new timeout restarts the countdown. Theme, direction and close label repaint. Focus stays in a card that moves. |
| `close(tag)` | Takes away the card with this tag or the element `show()` returned and returns `true` when one went. |
| `clear()` | Takes away every card of this manager and returns how many went. |
| `hold()` | Pauses every card of this manager, like a dialog or a page control that wants to stop the timer. |
| `resume()` | Lets the cards of this manager run again with the time that was left. |
| `destroy()` | Takes away every card of this manager and leaves the toast layer. |

The action, Close and Escape remove a focused card and return focus to the element that held it before, or to `focusTarget` when there was none. Pressing Escape on a focused card closes it.

Several actions on one card wrap under the message instead of running past the card edge. When a
modal dialog opens, each stack moves into the topmost dialog so its buttons keep pointer and
keyboard focus, and returns to the page when the dialog closes.

Managers that use the same corner share its stack. The cap of a shared corner is the smallest `max`
of the managers that have cards there. A full corner drops the oldest card of the manager that holds
the most there. The newest card stays, and so does a focused card; a hovered card goes only when
every other card is held. A touch does not hold a card. Message line breaks are kept. Two visually
hidden live regions speak each message once: a polite `role="status"` region for normal messages and
an assertive `role="alert"` region for errors. Cards are inserted as text, never as HTML. The stack
is a manual popover where the browser supports one, so its cards sit in the top layer above an open
modal dialog; a new card raises the stack again. Old browsers keep the fixed position and its
z-index.

## Toastr facade

Load `aurora-toastr.js` after `aurora-toasts.js` to get a global `toastr` with the common Toastr
calls: `success`, `info`, `warning`, `error`, `clear`, `close` and `destroy`. Its `options` object
takes `positionClass` (`toast-top-right`, `toast-bottom-right`, `toast-top-left`,
`toast-bottom-left`), `maxOpened` (or `max`), `timeOut`, `closeLabel` and `newestAtEdge`. A `title`
argument is put before the message as `title: message`. A third `override` argument sets `timeOut`
(a number or a per-kind object) for that call only.

```js
toastr.options.positionClass = 'toast-bottom-right';
toastr.success('Saved', 'Draft');
toastr.error('Save failed');
```

The module is also exported as `aurora-toasts/toastr` for CommonJS and ES modules
(`aurora-toastr.mjs`); its types are in `toastr.d.ts`.

## Styles

Set these custom properties on `:root`, on a card's theme selector, or on a container:

| Variable | Default | What it controls |
| --- | --- | --- |
| `--aurora-toast-radius` | `6px` | Corner radius |
| `--aurora-toast-fg` | `#ffffff` | Text, icon and close button on success, information and error cards |
| `--aurora-toast-bg-ok` | `#2f7d32` | Success card fill |
| `--aurora-toast-bg-info` | `#1c6f88` | Information card fill |
| `--aurora-toast-bg-warning` | `#f0a020` | Warning card fill |
| `--aurora-toast-fg-warning` | `#1d1f23` | Text on a warning card |
| `--aurora-toast-bg-error` | `#a32a24` | Error card fill |
| `--aurora-toast-width` | `360px` | Widest card stack |
| `--aurora-toast-offset` | `12px` (`8px` at phone width) | Gap from the window edges |
| `--aurora-toast-gap` | `8px` | Space between cards |
| `--aurora-toast-shadow` | `0 6px 20px rgba(0, 0, 0, .25)` | Card shadow |
| `--aurora-toast-z` | `10050` | Layer of the stacks |
| `--aurora-font` | system UI font | Font family fallback |
| `--aurora-toast-duration` | `0ms` | Time the countdown line of a timed card runs; the library sets it on each card |

The dark theme (`.aurora-toast.aurora-theme-dark`) sets deeper fills. The high-contrast theme
(`.aurora-toast.aurora-theme-hc`) sets darker fills and square corners. A coarse pointer gets 44 px
close and action buttons, forced colours keep an edge on each card, and printed pages hide the
toasts. A card with a timeout draws a thin countdown line in `currentColor` at its
bottom edge; the line pauses with the timer and hides under reduced motion. A phone width moves the
second stack on an edge below the first, and the shift follows a resize.

A custom `container` that lives in a shadow root needs the stylesheet inside that shadow root too,
because page stylesheets do not cross the shadow boundary.
