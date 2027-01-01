# Accessibility statement

AuroraDocs aims to meet **WCAG 2.2 level AA** for the editor interface — toolbar, menus, dialogs and
the editing surface — and for these documentation pages. This is a target, not a claim of
conformance: no independent audit or certification has been carried out, and the gaps below are
real. Where something is verified, the check that verifies it is named.

## Scope

In scope: the editor's own controls, the dialogs it opens, the keyboard paths through them, and the
generated documentation pages.

Out of scope: the accessibility of content written in the editor (alt text, heading order, link text
and colour choices belong to the author), pages that embed the editor, and plugins written outside
this repository.

## What is verified automatically

| Area | Check | What it proves |
| --- | --- | --- |
| Toolbar and menus | `test/menubar-axe.mjs`, `test/ribbon.mjs`, `test/ribbon-advanced.mjs` | axe-core finds no violations of its WCAG 2.0/2.1/2.2 A and AA rules in the toolbar, menu bar and ribbon variants. |
| Dialogs | `test/a11y-dialogs.mjs` | Each dialog has a role, an accessible name and focus on open; serious and critical axe violations are absent; Escape closes it and focus returns to the editor. |
| Editing surface | `test/a11y-blocks.mjs` | The rendered content and its controls pass the WCAG 2.0 A and AA axe rules. |
| Names and state | `test/a11y-names.mjs` | Every toolbar control has an accessible name, the toolbar and editing area are labelled, the status slot is a polite live region, menu triggers expose `aria-haspopup="menu"`, grouped panels are plain disclosures, and opening or closing a menu updates `aria-expanded`. |
| Status messages | `test/a11y-live.mjs`, `test/drafts.mjs` | The draft banner is a polite status region, and announcements are made once without stealing focus. |
| Keyboard operation | `test/cross-browser.mjs`, `test/a11y-dialogs.mjs`, `test/a11y-wcag22.mjs` | Typing, shortcuts, Tab order, Escape and focus return work in the Chromium, Firefox and WebKit jobs; dialog Tab order keeps focus inside and in view. |
| WCAG 2.2 additions | `test/a11y-wcag22.mjs` | Axe WCAG 2.2 A/AA rules over the editor, popovers, command palette, context menu, core dialogs, all 24 authoring dialogs and the forms builder; editor chrome controls are at least 24x24 CSS px (2.5.8); focused toolbar controls and menu items show a visible ring (2.4.7); a dialog keeps focus inside the viewport and uncovered (2.4.11); table column widths and images resize from the keyboard (2.5.7); the editor reflows at 320 CSS px (1.4.10). |
| Documentation pages | `test/docs-site.mjs` | Every generated page passes an axe scan of its WCAG 2.0/2.1/2.2 A and AA rules, uses a skip link and a `main` landmark, a labelled navigation, table headers with `scope`, keyboard-focusable table wrappers, closed navigation menus that stay hidden, main documentation pages that reflow at 320 CSS px and print rules; every link and anchor resolves. The shared shell also defines visible focus rings. |

axe-core checks a subset of WCAG: it catches missing names, roles and some contrast failures, but it
cannot judge whether an announcement is understandable, whether reading order makes sense to a
screen-reader user, or whether a control is usable at 200% zoom. A green axe run is not conformance.

## What relies on manual review

The script in [accessibility testing](A11Y-TESTING.md) covers the rest: a five-minute keyboard pass, a
200% zoom pass, high-contrast themes, and walkthroughs for NVDA with Firefox and Chrome, VoiceOver
with Safari on macOS and iOS, and TalkBack with Chrome on Android.

**One partial screen-reader pass is recorded (1 January 2027).** Orca 46.1 with Chromium on Linux
was run over the editor, all plugin demo pages and the documentation pages. Speech was logged to a
file, so audible timing and urgency were not judged; the 200% check used a 640x450 viewport
instead of real browser zoom; and 45 interactive plugin commands were activated, not every plugin
command. NVDA, VoiceOver (macOS and iOS), TalkBack and physical mobile devices were not available
and remain unverified. [Accessibility testing](A11Y-TESTING.md) records what was checked, what was
fixed and the remaining gaps. A release still needs the manual pass repeated with those screen
readers.

## Known limitations

- **Table editing** is a `contenteditable` grid. Screen-reader table navigation inside edit mode is
  the weakest area and the first thing the manual script checks. Column widths can be changed
  without dragging: focus a column handle and press Left/Right (Shift for 1 px). Image resize and
  rotate handles answer the arrow keys too.
- **WCAG 2.2 coverage is partial.** The automated check covers target size (2.5.8), focus visible
  (2.4.7), focus not obscured inside dialogs (2.4.11), dragging alternatives (2.5.7) and reflow
  at 320 CSS px (1.4.10). Target-size check exemptions follow the standard: links inside sentences,
  controls whose size comes from the user agent and hidden decoration are not measured. Consistent
  help (3.2.6), redundant entry (3.3.7), accessible authentication (3.3.8) and focus appearance
  (2.4.13, AAA) are not claimed or tested. A host page's own sticky header is outside the dialog
  focus check.
- **No formal certification.** There is no VPAT, no third-party audit and no claim of full
  conformance with WCAG 2.2 AA.
- **Assistive-technology combinations are not covered** by the automated suite: NVDA, VoiceOver and
  TalkBack are manual checks only.
- **Physical mobile devices** are not part of the cross-browser run; WebKit and Chromium approximate
  iOS Safari and Android Chrome.
- **Colour contrast** is checked only for the specific colour pairs the tests name, such as the
  unsaved indicator in the light and dark themes. Neither every theme nor every custom colour is
  covered; a theme you define with `styles` is yours to check.

- **Plugins you write** are outside this statement. The shipped plugins use the same shared controls
  that the checks cover; their checks cover the forms builder, chart labels and SVG titles, the
  collaboration peer group and the native-radio tabs, but no per-plugin accessibility audit exists.
- **Author-created content** can be inaccessible regardless of the editor: images without alt text,
  skipped heading levels and low-contrast text are the author's responsibility. The optional
  accessibility checker plugin flags missing alt text, empty headings and skipped heading levels
  while writing, but it does not measure colour contrast.

## Reporting an accessibility problem

Open an issue in the tracker you obtained the project from, and include:

- the browser and operating system, with versions;
- the assistive technology and its version, if one was involved;
- the page or example, and whether the problem is in the toolbar, a dialog or document content;
- the steps to reproduce, and what happened instead of what you expected.

Please do not include private document content in a report. A minimal reproduction in
`examples/` or a code snippet is more useful.

## Verifying it locally

- `npm test` runs the whole suite (Node 22, Chromium and, where installed, PHP).
- `bash test/run-all.sh --only a11y` runs the checks whose names contain `a11y`, including the
  WCAG 2.2 check `test/a11y-wcag22.mjs`; `menubar-axe`, `ribbon` and `axe-check-marks` are the
  remaining axe runs.
- For the documentation pages, `bash test/run-all.sh --only docs-site` re-renders every page and
  validates its structure, links, anchors and axe results.

Neither command replaces the manual script: run [accessibility testing](A11Y-TESTING.md) before a
release if accessibility is part of what you are shipping.
