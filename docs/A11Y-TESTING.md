# Accessibility testing

Automated checks run in the suite; screen-reader passes do not. This page is the manual script to
run before a release, and the record of what the automation does and does not prove.

## What the suite covers

| Check | File | Proves |
|---|---|---|
| Toolbar and dialog semantics with axe | `test/menubar-axe.mjs`, `test/a11y-dialogs.mjs` | No axe rule violations in the toolbar, menus and dialogs; dialogs are named and modal. |
| Every toolbar button is exposed | `test/a11y-live.mjs`, `test/a11y-dialogs.mjs` | Buttons have an accessible name, `aria-disabled` follows state, and the limit warning is announced once through a polite status region. |
| Popup names and state | `test/a11y-names.mjs` | Toolbar controls are named, menu triggers declare `aria-haspopup="menu"`, grouped panels omit a popup role, and `aria-expanded` follows a menu opening and closing. |
| Keyboard-only operation | `test/cross-browser.mjs`, `test/a11y-dialogs.mjs` | Tab order reaches the toolbar and content, Escape closes a dialog, focus returns to the trigger, shortcuts work without a mouse. |
| Live-region behaviour | `test/drafts.mjs`, `test/a11y-live.mjs` | The draft banner is `role="status"`, and status messages do not steal focus. |
| Toast announcements | `test/toasts.mjs` | A polite status region holds normal messages and an assertive alert region holds errors, each with a line per message, so two in the same moment are both there; a repeat adds a count without a second announcement; the close and action buttons are named, the close button sits before the editor in the page, a focused card pauses its timer and is never dropped by a cap, and a card never moves the focus. History keeps recent cards so a missed card can be restored without relying on a timer. |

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

## Known gaps

- No full NVDA, VoiceOver or TalkBack pass has been recorded against a release yet. Treat the
  table above as what is automated, not as proof of screen-reader behaviour.
- The table editing surface is a `contenteditable` grid; screen-reader table navigation in edit mode
  is the weakest area and the first thing to check in a manual pass.
- Physical iOS Safari and Android Chrome were not available for the cross-browser run; the WebKit
  and Chromium runs approximate them.

File issues with the screen reader, browser, OS and the step from the script above.
