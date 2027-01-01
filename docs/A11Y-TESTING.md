# Accessibility testing

Automated checks run in the suite; screen-reader passes do not. This page is the manual script to
run before a release, and the record of what the automation does and does not prove.

## What the suite covers

| Check | File | Proves |
|---|---|---|
| Toolbar and dialog semantics with axe | `test/menubar-axe.mjs`, `test/a11y-dialogs.mjs` | No axe rule violations in the toolbar, menus and dialogs; dialogs are named and modal. |
| Every toolbar button is exposed | `test/a11y-live.mjs`, `test/a11y-dialogs.mjs` | Buttons have an accessible name, `aria-disabled` follows state, and the limit warning is announced once through a polite status region. |
| Popup names and state | `test/a11y-names.mjs` | Toolbar controls are named, menu triggers declare `aria-haspopup="menu"`, grouped panels omit a popup role, `aria-expanded` follows a menu opening and closing, and the first Tab stop draws a visible focus ring. |
| Keyboard-only operation | `test/cross-browser.mjs`, `test/a11y-dialogs.mjs` | Tab order reaches the toolbar and content, Escape closes a dialog, focus returns to the trigger, shortcuts work without a mouse. |
| Live-region behaviour | `test/drafts.mjs`, `test/a11y-live.mjs` | The draft banner is `role="status"`, and status messages do not steal focus. |
| Toast announcements | `test/toasts.mjs` | A polite status region holds normal messages and an assertive alert region holds errors, each with a line per message, so two in the same moment are both there; a repeat adds a count without a second announcement; the close and action buttons are named, the close button sits before the editor in the page, a focused card pauses its timer and is never dropped by a cap, and a card never moves the focus. History keeps recent cards so a missed card can be restored without relying on a timer. |
| WCAG 2.2 additions | `test/a11y-wcag22.mjs` | Editor chrome controls, menu items, colour swatches, command palette rows, side-panel buttons, dialogs and the forms builder run under axe's WCAG 2.2 A/AA rules; visible targets are at least 24x24 CSS px; focused toolbar controls and menu items show a visible ring; Tab inside a dialog stays inside the viewport and uncovered; table column and image resizes work from the keyboard; the editor reflows at 320 CSS px; a dialog fits at 320 px. |
| Documentation pages | `test/docs-site.mjs` | Main generated pages render at 320 CSS px without horizontal overflow, hide closed navigation menus, make scrollable table wrappers keyboard focusable, and pass axe with landmarks and skip links. |

Automation cannot hear what a screen reader actually says, cannot judge whether announcements arrive
in a useful order, and cannot test a virtual cursor. The pass below covers that.

## Keyboard matrix (five minutes, any browser)

Run with the mouse unplugged, at 200% zoom.

1. Tab from the page start: the skip target (if the host has one), then the toolbar. Every focused
   button shows a visible ring.
2. Arrow through the toolbar menus: focus moves, Escape closes an open menu and returns focus.
3. Activate Bold, then type. The button reports its pressed state to a screen reader.
4. Open Insert → Table. Tab stays inside the dialog; Escape closes it and focus returns to the
   Insert button.
5. Open the draft banner with the keyboard after reloading an unsaved page: both buttons are
   reachable and the banner is announced.
6. In the content, select text and press `Mod+B`, `Mod+I`, `Mod+K`. The link dialog opens with focus
   in the URL field.
7. With `toasts: true`, trigger a message and press Shift+Tab from the first control on the page:
   focus reaches the card's button, named Close, and Enter closes the card.

## Screen readers

### NVDA with Firefox or Chrome (Windows)

1. Start NVDA, open the demo page, press `H` to walk headings.
2. `B` to the toolbar: NVDA should say each button's name, role and pressed/disabled state.
3. Open a dialog: the dialog's name is announced, and Tab stays inside it.
4. Type a sentence; NVDA should read the text as it is typed, without reading toolbar labels.
5. Trigger the character limit (paste a large document) and confirm the warning is announced once,
   not on every keystroke.
6. With `toasts: true`, save the document: the confirmation is spoken once, and a second message
   right after it is spoken too, without cutting the first one off. A save failure is spoken with
   urgency as an alert. Repeat the same message: it is spoken once and the card shows a count.

### VoiceOver with Safari (macOS)

1. `VO+U`, rotate to Form Controls: the toolbar is a group of buttons, each named.
2. `VO+Right` through the editor: text is read in order; embeds and images announce their alt text.
3. Open the link dialog: VoiceOver announces it as a dialog and the field's label.
4. `Escape` closes the dialog and focus returns to the toolbar.

### VoiceOver with Safari (iOS) and TalkBack with Chrome (Android)

1. Swipe through the toolbar; each stop announces a name, not "button".
2. Double-tap Bold, type, and confirm the state change is announced.
3. Rotate to the text area and confirm the caret can be placed by touch and by swipe.

Pass criteria: every interactive control is announced with a name and role; dialog names and state
changes are announced; no focus trap outside a modal; nothing is reachable by mouse only; the page is
usable at 200% zoom and with a high-contrast theme (`theme: 'hc'`).

Run the WCAG 2.2 check alone with `node test/a11y-wcag22.mjs` (or `bash test/run-all.sh --only a11y`
for every accessibility check). It needs only Chromium and the local static server.

## Recorded pass: Orca 46.1 with Chromium on Linux (1 January 2027)

This pass ran on Linux with Orca 46.1 and Google Chrome 159.0.8154.112 (Chromium) with
`--force-renderer-accessibility`, in an isolated Xvfb display with a private D-Bus/AT-SPI session.
Orca speech was written to a debug log; no audio device or speech server was present, so speech
timing and urgency were not judged. Real X keys were sent with XTEST for typing and heading
navigation; other steps used Chromium automation keys. NVDA, VoiceOver (macOS and iOS), TalkBack
and physical mobile devices were not available and are not covered by this record.

Fixes made during or after this pass:

- Popover menus move with Arrow keys, Home and End and wrap at the ends; an inner menu role inside
  a popover is removed so Orca says "menu" once.
- Dialogs put initial focus on the first body control (the Link dialog on its URL field), nested
  AuroraBox dialogs carry no second dialog role, and Tab/Shift+Tab wrap inside the dialog shell.
- The More menu and grouped list popovers return focus to their button when the command does not
  move focus itself. The Read aloud panel gained a Close button and Escape handling, and the
  Outline, Dictation and Read aloud panels return focus to the More button on close.
- Documentation navigation summaries and the bundle builder use the same 3 px focus ring.

### Editor (`index.html`)

- Orca announced the frame, page title and summary (3 landmarks, 5 headings, 56 unvisited links)
  and walked headings with the real `H` key in order: h1 AuroraDocs, h2 Features, h2 Quick start,
  h3 Loading plugins without script tags, h3 Quick options. The demo content has an h2 before its
  h1; that is author-created content.
- Tab from the page start reached 24 stops with a visible ring on each; the host has no skip link.
- Menus: Left/Right moved between Insert and Review, Enter opened Insert with one menu role, Arrow
  keys, Home and End moved through items, and Escape closed it and returned focus to Insert ("Insert
  collapsed push button opens menu").
- Table dialog: Orca said "Table dialog", focus stayed inside, and Escape closed it and returned
  focus to Insert. Link dialog: Orca said "Link dialog", focus was in "URL entry" (not the link
  suggest search box), and Escape returned focus to the editor; opening from Insert returned focus
  to Insert. Tab past the last control or Shift+Tab before the first now wraps inside the dialog.
- Bold: focus said "Bold toggle button not pressed."; Enter set `aria-pressed=true`, returned focus
  to the editor, and typing echoed only the typed letters with no toolbar labels. Refocusing Bold
  with the caret in bold text said "Bold toggle button pressed." Orca did not announce the state
  change at the moment of activation.
- Draft banner: the status was spoken, both Restore and Discard were reachable with 3 px rings, and
  Enter restored or discarded it. Toasts: two rapid messages were both spoken, a repeat added a
  count without a second announcement, and the error used the alert role. Shift+Tab reached the
  card's Close button and Enter closed the card and returned focus to the control before it.
- Character limit: at 252 of 280 the warning was spoken once; further refused keys produced one
  "Limit reached" message and the count stayed at 280.
- High-contrast theme and forced colours still exposed names, states and rings. At a 640x450
  viewport (an approximation of 200% zoom) there were no ringless stops, no horizontal overflow,
  and dialogs and menus stayed in the viewport.
- Gaps: Bold state change announcement at activation; table navigation inside the editable grid was
  not checked in Orca; real browser zoom and audible timing were not tested.

### Plugins (80 pages)

- All 80 `plugins/*/index.html` pages loaded with no page error or failed request. The 77 demo pages
  announced "Loading the plugin…" and "The editor above is live…" through `role="status"`; the 3
  skip pages have no editor. Page summaries and AX checks found one h1, no skipped levels outside
  the editor, a labelled `main` and navigation, and no unnamed interactive control.
- All 45 interactive demo commands from `scripts/plugin-demos.mjs` were opened by keyboard from
  the More menu: Enter opened "More… menu", ArrowDown reached the target item in 18 or 19 steps,
  and Enter ran it. Orca spoke the menu name and item labels.
- 24 dialogs opened with focus inside, one dialog role, no nested dialog role, a spoken name such as
  "Insert template dialog" or "Equation (LaTeX) dialog", and Escape closed them and returned focus
  to the More button. The six panels (Theme, Table of contents, Text direction, Document outline,
  Dictation controls, Read aloud controls) were named and closed; focus returned to the More button
  after a Close button or Escape. Outline, Dictation and Read aloud are non-modal and do not move
  focus into the panel; their Close controls are named. The 15 inline or status commands left focus
  on the More button or the editor.
- Gaps: the 29 non-interactive plugin commands were not activated one by one in Orca; their pages
  passed the page scan and the existing automated demo checks. Content editing inside plugin demos
  shares the editor table-editing gap above.

### Documentation (36 root pages and 80 plugin pages)

- All 116 pages loaded with no page error, no failed request, and no empty accessible name on an
  interactive role in the AX tree. Orca gave a page summary on 109 pages; 7 pages gave load/focus
  speech without a summary line after a longer recheck. All generated documentation pages have a
  title, `lang`, a labelled `main#main`, a labelled navigation and a skip link whose target exists.
  `index.html`, `playground.html` and `builder.html` have no skip link and no `main` id; they are
  hand-written host pages outside the generated shell.
- On `docs.html`, the skip link was the first Tab stop ("Skip to documentation content link", 3 px
  solid ring); Enter moved to `main` at the top of the viewport and the next Tab stop was inside
  `main`. Navigation summaries spoke as "Plugins toggle button collapsed." and announced "expanded"
  and "collapsed" after Enter. Search: the input was named "Search the documentation"; typing
  "table" produced 54 results and Orca spoke "54 results" once through the polite status region.
  Options had 26 tables with `scope="col"` headers; its two `pre` blocks are focusable Tab stops and
  Orca read the code text, but they have no explicit role or label.
- Reading order sample (`docs.html`, first 35 seconds of say-all): skip link, navigation, `main`
  content, h1 AuroraDocs, the "On this page" list, then headings in order; image alt text
  "AuroraDocs: the editor with its toolbar and an open dialog" and tables ("table with 12 rows 2
  columns" and others) were spoken. The sample was cut at 35 seconds after 13 of 23 heading lines;
  heading order in the DOM and AX tree was checked on all pages.
- Forced colours: skip link and navigation links showed a 3 px solid ring, summaries now show the
  same 3 px ring, and editor toolbar buttons showed a 2 px ring; names and states were still read.
  At 640x450 there was no horizontal overflow (`scrollWidth` = `clientWidth` = 625), and the
  navigation summary stayed in the viewport and opened in view. Real browser zoom was not used.
- Gaps: no full say-all to the end of `docs.html`; no NVDA, VoiceOver or TalkBack check; no audible
  speech timing or urgency; no real 200% browser zoom; visual appearance was not reviewed; host
  pages without skip links above.

## Known gaps

- No full NVDA, VoiceOver or TalkBack pass has been recorded against a release yet. The recorded
  Orca pass above covers one Orca 46.1 / Chromium / Linux combination with logged speech and a
  viewport approximation of 200% zoom; treat the table above as automation evidence and the record
  above as one partial manual check, not proof of screen-reader behaviour everywhere.
- The table editing surface is a `contenteditable` grid; screen-reader table navigation in edit mode
  is the weakest area and the first thing to check in a manual pass. Column resizing now has a
  keyboard path (focus a column handle and use Left/Right, Shift for 1 px).
- `test/a11y-wcag22.mjs` checks the 2.5.7 dragging alternative for table columns and images, and the
  2.4.11 focus-not-obscured rule inside dialogs. It does not measure every host page's sticky
  header or custom layout, and it does not replace the manual screen-reader passes above.
- Physical iOS Safari and Android Chrome were not available for the cross-browser run; the WebKit
  and Chromium runs approximate them.

File issues with the screen reader, browser, OS and the step from the script above.
