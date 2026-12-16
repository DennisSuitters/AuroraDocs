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
exposes all of them. In AuroraDocs, `node build-min.mjs` rebuilds them and `node build-min.mjs --check`
checks them; the package has no separate build script.

## API

`AuroraToasts.create(options)` returns a manager. The options are `position`, `max`, `timeOut`,
`compact` (`true` uses smaller type and padding and moves the actions under the message, for narrow
screens), `newestAtEdge` (put each new card at the corner edge and shift older cards inward; the
default adds it on the inner side), `history` (recent cards kept for `history()`, 0 to 100, default
20, 0 turns history off), `theme` (`'dark'` or `'hc'` selects a card theme), `direction`
(`'rtl'` makes each card right-to-left), `closeLabel` (the accessible label of the close button,
default `'Close'`), `labels` (built-in text for `close`, `retry`, `undo`, `loading`, `success`,
`error` and `count`; `{count}` is replaced by the repeat count), `container` (an element, selector,
function that returns one, or shadow root that receives the stacks and live regions; the page body
by default), `focusTarget` (where focus returns after a card button removes a card when no previous
element is known), `cardVars` (CSS custom properties set on each card, such as
`--aurora-toast-bg-ok` or `--aurora-font`), `onShow(card)` and `onClose(card, reason)`. A close
reason is `timeout`, `close`, `escape`, `action`, `api`, `clear`, `trim` or `destroy`.

`AuroraToasts.hub(options)` returns one shared manager for a name and container. A page can use it
for page-level messages that share the corner stacks and live regions with editor managers. `hub`
selects the name; the default is `'default'`. The first call makes and configures the manager;
later calls for the same name and container return it unchanged, so one caller cannot reset
another caller's options.

`timeOut` is a number for every kind, or an object with `ok`, `info`, `warning` and `error`.
Omitted kinds use 4000 ms, except `error`, which stays until closed by default. A timeout passed to
`show()` overrides the option for that card.

| Method | What it does |
| --- | --- |
| `show(message, type?, timeout?, tag?, action?, cardOptions?)` | Shows a card and returns its element, or `null` when there is no document. `type` is `'ok'`, `'info'`, `'warning'` or `'error'`. `timeout` overrides the manager timeout; `0` keeps the card. A repeat of the same message in the same corner updates one card and adds a count without a second announcement; a `tag` replaces the card with that tag, its action and its timeout, and can move it to another corner. `action` is `{ label, onClick }`, `{ label, href }` or a list of them: each adds a button or safe link before Close, and a press dismisses the card and then calls `onClick(event, card)`. `cardOptions` overrides `position`, `compact`, `dismissible`, `pinned` and `priority` (`'low'`, `'normal'` or `'high'`) for that card; a repeat or tagged update keeps options the new call leaves out. |
| `configure(options)` | Updates the manager options. Position, cap, timeout, order, history, labels, card variables and container changes reach the cards already on the page: cards move, a full corner trims, and a new timeout restarts the countdown. Theme, direction, close label and repeat counts repaint; other label changes apply to new cards. Focus stays in a card that moves. |
| `close(tag)` | Takes away the card with this tag or the element `show()` returned and returns `true` when one went. |
| `clear()` | Takes away every card of this manager and returns how many went. |
| `hold()` | Pauses every card of this manager, like a dialog or a page control that wants to stop the timer. |
| `resume()` | Lets the cards of this manager run again with the time that was left. |
| `history()` | Returns recent cards that left this manager, newest last: `text`, `type`, `tag`, `reason`, `at`, `timeout` and `action`. |
| `clearHistory()` | Forgets the history list and returns how many records went. |
| `replay(index)` | Shows a card again from the history list at that index and returns it. |
| `promise(work, options?)` | Runs a promise or function with a pinned loading card, then the same tagged card shows success or error. Options: `tag`, `loading`, `success`, `error` (strings or functions), `type`, `timeOut`, `errorTimeOut`, `undo`, `undoLabel`, `retry`, `retryLabel` and `card`. An error card gets a Retry action when `work` is a function; a success card gets Undo when `undo` is given. |
| `destroy()` | Takes away every card of this manager and leaves the toast layer. |

The action, Close and Escape remove a focused card and return focus to the element that held it before, or to `focusTarget` when there was none. Pressing Escape on a focused card closes it. A focused card pauses its timer, and a timer that fires while focus is inside the card waits. A pinned card stays out of cap trimming, and `priority` drops low cards before normal cards, then normal before high. A card with `dismissible: false` hides its close button and ignores Escape; actions and API calls still close it. An action with an unsafe `href` stays a button. The history list keeps recent cards from all close reasons so a page can show them again.

Several actions on one card wrap under the message instead of running past the card edge; a long
list scrolls inside the card. When a modal dialog opens, each stack moves into the topmost dialog
so its buttons keep pointer and keyboard focus, and returns to the page when the dialog closes.
The stacks use the safe-area insets for notches and home bars, and follow the visual viewport so a
bottom stack moves above an on-screen keyboard.

Managers that use the same corner share its stack. The cap of a shared corner is the smallest `max`
of the managers that have cards there. A full corner drops the oldest card of the manager that holds
the most there. The newest card stays, and so does a focused card; a hovered card goes only when
every other card is held. A touch does not hold a card. Message line breaks are kept. Two visually
hidden live regions speak each message once: a polite `role="status"` region for normal messages and
an assertive `role="alert"` region for errors. Cards are inserted as text, never as HTML. The stack
is a manual popover where the browser supports one, so its cards sit in the top layer above an open
modal dialog; a new card raises the stack again. Old browsers keep the fixed position and its
z-index. `history` is scoped to one manager; use `labels` to localise its count and helper actions.

## Toastr facade

Load `aurora-toastr.js` after `aurora-toasts.js` to get a global `toastr` with the common Toastr
calls: `success`, `info`, `warning`, `error`, `clear`, `close` and `destroy`. Its `options` object
takes `positionClass` (`toast-top-right`, `toast-bottom-right`, `toast-top-left`,
`toast-bottom-left`), `maxOpened` (or `max`), `timeOut`, `closeLabel`, `newestAtEdge`, `history`
and `labels`. A `title`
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
