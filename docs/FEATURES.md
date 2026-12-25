# Features

A complete rundown of what AuroraDocs ships, grouped by area. Every feature below works in the core
unless it names a plugin; plugin files are optional and listed at the end.

## Editing

- WYSIWYG editing built on DOM ranges, with no `document.execCommand()` anywhere.
- Multiple isolated editors on one page, each with its own history, theme, plugins and drafts.
- Undo and redo with configurable depth (`history`, default 100).
- Paragraphs, headings 1–6, blockquotes and preformatted blocks.
- Font family, font size and custom size units.
- Bold, italic, underline, strike, inline code and clear formatting.
- Text colour and background colour with a 16-swatch palette (configurable).
- Left, centre, right and justified alignment; per-block text direction and a document direction.
- Bullet and numbered lists, nested lists, indent and outdent.
- Horizontal rules, sub/superscript, quote blocks and fenced code blocks.
- Find and replace, with match case, replace all and result count.
- Spell-check toggle and a language-aware editing surface.
- Word and character count with a selection count.
- Document outline, block outlines and a heading navigation panel.
- Three markup profiles: rich HTML (the default), plain text with the formatting commands hidden, and
  email HTML whose output is inline-styled and free of `<picture>`, video, audio and iframes, with
  each removed player left as a link to its URL (or its poster image) so the clip stays reachable.
- Read-only mode and a full view-only lock.
- Source view using CodeMirror or a plain textarea fallback, with HTML/XML/JS/CSS/Markdown/Python/SQL/PHP modes.

## Links, media and blocks

- Link dialog with typed web, email, phone and SMS links, quick links, edit, unlink, link suggestions and a link checker.
- Image insert, edit, replace, resize with locked proportions, rotation, alt-text prompts, decorative
  images and an image file manager.
- Responsive images: `<picture>`, `<source>`, `srcset`, `sizes`, `loading` and `decoding`.
- Image slots that make regions of an image or template clickable.
- Video and audio embeds, including YouTube rules in the sanitiser.
- OpenStreetMap location embeds through the map plugin.
- Searchable emoji and symbol picker with named, keyword-searchable, recent and skin-tone items. Search matches words in any order and ranks exact and prefix names first; it ignores accents and accepts shortcodes such as `:thumbs_up:`. Category filters narrow the list to Faces, Hands, Nature, Food, Objects or Symbols. Every control is reachable with Tab, the localized count uses singular and plural, and a live region announces removals and clears. Removing one recent item keeps focus on the next item, offers Undo at the old position, and has a Remove toggle for touch screens. Clear can be undone, Delete removes one recent item, and German search keywords work with the German language. Set `charStoragePrefix` to keep skin tones and recent items separate per editor, or set it to `''` or `false` to store nothing. Mentions (`@` suggestions) and slash commands are included.
- Reusable blocks and snippets, including locked and inline blocks and CMS-style tags.
- Templates with thumbnails, `{{placeholder}}` fields, date pickers and image slots.
- Footnotes and math formulas.
- Table of contents generation from headings.

## Tables

- Insert tables with a chosen row/column count.
- Add and delete rows and columns.
- Merge and split cells, including rectangular selections.
- Header row and column toggles, caption and scope controls.
- Column resizing saved in `<colgroup>`, with a reset.
- Cell styling: background, alignment, borders and classes.
- Table editing is absent from the lite bundle, but existing tables still load, sanitise and save.

## Toolbar and interface

- Toolbar on the top, bottom, left or right.
- Flat bar of every command, grouped dropdown menus, text menu bar or Office 2007-style ribbon.
- Declarative `toolbar` order with nested groups and dividers.
- Ribbon tabs, Quick Access strip, contextual Table/Image/Link tabs, KeyTips and a user customizer.
- Auto-hide toolbar with a pin, and a collapsed side rail with a Tools panel.
- Mobile bottom toolbar, safe-area handling and a touch selection Format sheet.
- Command palette (`Ctrl/Cmd+Shift+P`).
- Full screen, print preview and a print/PDF window.
- Light, dark, high-contrast, custom and live page-following themes.
- Context menu that changes with the clicked content.
- Status bar, notifications, dirty marker and custom status slots.

![The default flat toolbar above a document in the demo editor](images/toolbar-default.png)

The default bar keeps every text action one click away; `toolbarMenus` groups the same commands
under Insert, Review, View and More without changing their shortcuts or API.

![The ribbon above a document, with Home, Insert, View and More tabs](images/toolbar-ribbon.png)

The ribbon adds large labelled buttons, group captions and contextual Table, Image and Link tabs;
`toolbar: 'left'` or `'right'` gives the same commands as a rail.

## Documents and interchange

- Markdown import and export, with nested lists, GFM tables and optional sanitised raw HTML.
- Live Markdown conversion while typing.
- Word `.docx` import and export, including figures and captions.
- Print and page-aware print preview/PDF, with page size, margins, headers, footers and page numbers.
- Sanitised read-only rendering of saved HTML without editor chrome.
- HTML pretty-printing through `getHTML(true)`.
- Section numbering and "Section 2.1" references through the `section-numbers` plugin.
- Table of contents blocks whose entries show printed page numbers through the `toc` plugin.
- Citation styles: numbered, author-date, APA, MLA, Chicago and Vancouver through the `citations` plugin.

## Reviewing and collaboration

- Track changes: insertions and deletions, accept/reject, and merged deletion runs.
- Comments with threads, resolve/reopen and a comments list.
- Revisions: snapshots, labels, restore, local storage or a PHP/MySQL server.
- Real-time collaboration: revision patches, presence, remote carets, BroadcastChannel or WebSocket
  relay, snapshot resync and reconnect status.
- Document comparison through revision patches.

## Saving and storage

- AJAX save to a configurable endpoint, or native form submission with validation.
- `submitBy: 'button'` writes the document into a named field and submits an enclosing form; the
  clicked submit button is carried through, and every submit path updates the field first.
- A `<textarea>` can be the mount target, a field inside the target, a field beside it in the same
  form, or the form itself can be the target; the field stays hidden and in step.
- `form.reset()` and `destroy({ restore: true })` keep the field and container in step.
- Autosave with retry and backoff.
- Draft recovery in local or session storage, with Restore/Discard, automatic restore or record-only.
- Offline drafts in IndexedDB with a sync queue.
- Warn-before-leave for unsaved changes.
- Save callbacks and events.

## Security and integration

- One sanitiser policy shared by the browser, Node (`jsdom`) and PHP endpoints.
- Allowlist overrides for tags, attributes, styles and tags to remove.
- CSP-friendly output with no inline scripts, and Trusted Types support.
- Framework examples for React, Vue, Svelte and plain JavaScript, plus SSR notes.
- Web component wrapper and server-rendered HTML support.
- AuroraFM file manager integration.
- Plugin manifest and loader with dependency resolution, lazy loading and a plugin API.
- TypeScript definitions for options, methods, events and plugin APIs.

## Accessibility and languages

- Full keyboard operation for editing, toolbar, menus, dialogs, tables and image handles.
- Labelled controls, roles and states on the toolbar and dialogs.
- Managed dialog focus and focus return.
- Keyboard shortcuts for formatting, saving, find, code view, full screen and more.
- RTL layout support and per-block direction.
- High-contrast theme.
- Language packs, inline string overrides and a generated pseudo-locale for truncation/layout checks.
- Documented manual screen-reader script.

## Build and distribution

- Plain source scripts with no build step or runtime dependencies.
- Core, lite and full bundles, readable and minified, with source maps.
- Minified twins for every plugin.
- Bundle builder for choosing plugins and seeing real sizes.
- Size budgets, a ratchet, page payload budgets and a documented history.
- Browser suite (Chromium, plus Firefox/WebKit checks), Node tests, PHP endpoint tests, framework
  fixtures, accessibility checks and visual regression checks.

## Plugins

The [shipped plugin catalog](PLUGIN-REFERENCE.md#shipped-plugins) is generated from
`plugins/manifest.json`. It lists every plugin with its file, the modules it needs and the examples
that show it, so this page does not keep a second copy of that list.

## Options

Every option, including nested `save`, `toolbar`, `drafts`, `ribbon`, `dialog`, `codeView`,
`sanitize`, `print` and callback fields, is listed with its default in the
[options reference](OPTIONS.md).
