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
  timeOut: 4000            // milliseconds; 0 keeps a card until it is closed
});
toasts.show('Saved', 'ok');
```

## API

`AuroraToasts.create(options)` returns a manager. The options are `position`, `max`, `timeOut`,
`theme` (`'dark'` or `'hc'` adds a theme class), `direction` (`'rtl'` makes each card right-to-left)
and `closeLabel` (the accessible label of the close button, default `'Close'`).

| Method | What it does |
| --- | --- |
| `show(message, type?, timeout?, tag?, action?)` | Shows a card and returns its element, or `null` when there is no document. `type` is `'ok'`, `'info'`, `'warning'` or `'error'`. `timeout` overrides the manager timeout; `0` keeps the card. A repeat of the same message in the same corner updates one card and adds a count without a second announcement; a `tag` replaces the card with that tag. `action` is `{ label, onClick }`: it adds a button before Close, and a press dismisses the card and then calls `onClick(event, card)`. |
| `configure(options)` | Updates the manager's corner, cap, timeout and optional theme, direction and close label. Existing cards repaint when the theme, direction or close label changes. |
| `close(tag)` | Takes away the card with this tag and returns `true` when one went. |
| `clear()` | Takes away every card of this manager and returns how many went. |
| `destroy()` | Takes away every card of this manager and leaves the toast layer. |

Managers that use the same corner share its stack. The cap of a shared corner is the smallest `max`
of the managers that have cards there. A full corner drops the oldest card of the manager that holds
the most there. The newest card stays, and so does a card the reader is on; a touch does not hold a
card. Two visually hidden live regions speak each message once: a polite `role="status"` region for
normal messages and an assertive `role="alert"` region for errors. Cards are inserted as text, never
as HTML.

## Styles

Set these custom properties on `:root` or on a card's theme selector:

| Variable | Default | What it controls |
| --- | --- | --- |
| `--aurora-toast-radius` | `6px` | Corner radius |
| `--aurora-toast-fg` | `#ffffff` | Text, icon and close button on success, information and error cards |
| `--aurora-toast-bg-ok` | `#2f7d32` | Success card fill |
| `--aurora-toast-bg-info` | `#1c6f88` | Information card fill |
| `--aurora-toast-bg-warning` | `#f0a020` | Warning card fill |
| `--aurora-toast-fg-warning` | `#1d1f23` | Text on a warning card |
| `--aurora-toast-bg-error` | `#a32a24` | Error card fill |
| `--aurora-font` | system UI font | Font family fallback |
| `--aurora-toast-duration` | `0ms` | Time the countdown line of a timed card runs; the library sets it on each card |

The high-contrast theme (`.aurora-toast.aurora-theme-hc`) sets darker fills and square corners. A
coarse pointer gets a 44 px close button, forced colours keep an edge on each card, and printed
pages hide the toasts. A card with a timeout draws a thin countdown line in `currentColor` at its
bottom edge; the line pauses with the timer and hides under reduced motion. A phone width moves the
second stack on an edge below the first, and the shift follows a resize.
