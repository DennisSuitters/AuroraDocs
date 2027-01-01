// What each plugin's page shows in its live demo.
//
// The editor is real: the page loads the core, the plugin's dependencies and the minified plugin,
// then calls `AuroraDocs.create` on a div. The initial content and options below exist because a
// plugin is only visible with something to act on — a heading for the outline, a word twice for
// find and replace, a block folder for the picker. Everything else falls back to the manifest's
// one-line description, so the demo text never becomes a second copy of the docs.
//
// A plugin that cannot run on a static page (a server, a service worker, a second client) is listed
// in SKIPS: its page explains what it needs instead of mounting an editor that would fail.

/** Plugins that need more than a browser tab, and what to tell the reader instead. */
export const SKIPS = {
  collab: 'Real-time collaboration needs a WebSocket server and a second client. The demo page ' +
    '<a href="../../examples/collab.html">examples/collab.html</a> runs one locally.',
  mention: '@mentions fetch their suggestions from your own server endpoint. The option is ' +
    '<code>pluginOptions.mention.url</code>; see the API reference.',
  revisions: 'Revisions are written by a server endpoint or to local storage, so this page would ' +
    'show an empty history. <a href="../../examples/revisions-server.html">examples/revisions-server.html</a> ' +
    'wires one up.',
};

/** Per-plugin demo content and options. A missing entry gets the generic paragraph. */
export const DEMOS = {
  outline: {
    html: '<h2>Document outline</h2><p>The outline panel lists the headings on this page. Add a ' +
      'heading and it appears there.</p><h3>A subheading</h3><p>So the panel has more than one level.</p>',
    interact: 'outline',
  },
  toc: {
    html: '<h2>Table of contents</h2><p>Insert one from the toolbar and it is built from the ' +
      'headings below.</p><h3>Second heading</h3><p>Text.</p><h3>Third heading</h3><p>Text.</p>',
    interact: 'toc',
  },
  math: {
    html: '<h2>Equations</h2><p>Insert an equation from the toolbar, or select <code>E = mc^2</code> ' +
      'and turn it into one. Math is stored as Word-compatible markup.</p>',
    interact: 'math',
  },
  blocks: {
    html: '<h2>Block outlines</h2><p>Every block in this document is labelled with its type: ' +
      'heading, paragraph, list. Toggle the outlines from the toolbar.</p>' +
      '<ul><li>One item</li><li>Another item</li></ul>',
    interact: 'blocks',
  },
  snippets: {
    html: '<h2>The Blocks picker</h2><p>Use the <strong>Blocks</strong> button to insert a card, ' +
      'footer or slider. The library on this page is the real one: ' +
      '<code>plugins/blocks/content/</code>.</p>',
    options: { snippets: { index: '../blocks/content/index.json' } },
  },
  'content-meta': {
    html: '<h2>Page metadata</h2><p>Open the metadata panel from the toolbar and fill in the slug, ' +
      'excerpt, canonical URL and tags. Nothing is inserted into the document: the values are available ' +
      'to a CMS through <code>getPlugin(\'content-meta\').asJSON()</code>.</p>',
    options: { contentMeta: { suggestions: ['news', 'guides', 'release'] } },
  },
  'media-library': {
    html: '<h2>Media library</h2><p>Open the media picker and choose one of the sample images. It is ' +
      'inserted with its alt text and caption; the index is <code>plugins/media-library/content/index.json</code>.</p>',
    options: { mediaLibrary: { index: '../media-library/content/index.json' } },
  },
  workflow: {
    html: '<h2>Publishing workflow</h2><p>Open the workflow panel to move this page from draft to ' +
      'review, schedule a publish time, or publish it. The status badge beside the toolbar follows the state.</p>',
  },
  'content-links': {
    html: '<h2>Link to a page</h2><p>Open the page picker and choose a page: it inserts a link to that ' +
      'page\'s current path, so nobody has to paste a URL.</p>',
    options: { contentLinks: { url: '../content-links/content/index.json' } },
  },
  'slug-history': {
    html: '<h2>Slug history</h2><p>With the Page metadata plugin on the same page, set a slug and then ' +
      'change it. Every change is recorded, and this panel lists the redirects a host has to write.</p>',
  },
  translations: {
    html: '<h2>Language versions</h2><p>Link the German, French or Spanish version of this page. The ' +
      'links live beside the body, not inside it.</p>',
  },
  relations: {
    html: '<h2>Related pages</h2><p>Pick the pages that belong beside this one. The choice is saved in ' +
      'the document data for the host, not inserted into the body.</p>',
    options: { relations: { url: '../relations/content/index.json' } },
  },
  'publish-queue': {
    html: '<h2>Publish queue</h2><p>The queue lists scheduled pages and marks the ones that are due. ' +
      'The plugin tells a host endpoint about them; the host runs the publishing job.</p>',
    options: { publishQueue: { index: '../publish-queue/content/index.json' } },
  },
  preview: {
    html: '<h2>Preview</h2><p>Open the preview to see this page as saved, without the toolbar, in a ' +
      'sandboxed frame.</p>',
  },
  'media-files': {
    html: '<h2>Media files</h2><p>Insert a PDF, a video or an audio file from the asset index. The ' +
      'PDF becomes a link; video and audio become a player.</p>',
    options: { mediaFiles: { index: '../media-files/content/index.json' } },
  },
  sitemap: {
    html: '<h2>Sitemap</h2><p>Preview the sitemap built from the page index, then copy it or download ' +
      '<code>sitemap.xml</code>. An RSS feed is available from the plugin API.</p>',
    options: { sitemap: { index: '../sitemap/content/index.json' } },
  },
  templates: {
    html: '<h2>Templates</h2><p>Pick a template from the thumbnails and it replaces the document ' +
      'with filled HTML. The folder behind it is <code>plugins/templates/content/</code>.</p>' +
      // The email export command only applies to an email layout, so the demo carries one; without
      // it the More menu shows a permanently greyed-out item.
      '<div class="ad-email"><p><strong>Email layout.</strong> With one in the document, ' +
      '<strong>Email HTML</strong> copies it out ready for a newsletter tool.</p></div>',
    options: { templates: { index: '../templates/content/index.json' } },
    interact: 'templates',
  },
  comments: {
    html: '<h2>Comments</h2><p>Select a sentence, add a comment, and it stays attached to that range ' +
      'as the text moves. The comments panel copies a Markdown summary or exports it to a file.</p>',
    interact: 'comment',
  },
  'track-changes': {
    html: '<h2>Track changes</h2><p>Turn it on, then edit: insertions and deletions are marked until ' +
      'you accept or reject them.</p>',
    interact: 'trackChanges',
  },
  limit: {
    html: '<h2>Character limit</h2><p>This demo allows 280 characters. Type past the end of this ' +
      'sentence and the limit stops you.</p>',
    options: { limit: { max: 280 } },
  },
  spellcheck: {
    html: '<h2>Spell check</h2><p>Type a mispelled word (this one) and use the spell-check button to ' +
      'jump to it. The browser does the checking.</p>',
  },
  slash: {
    html: '<h2>Slash commands</h2><p>Put the caret on a new line and type <code>/</code> to open the ' +
      'block menu.</p>',
  },
  offline: {
    html: '<h2>Offline drafts</h2><p>Drafts are saved in IndexedDB without a server, so this page ' +
      'works offline once loaded. A service worker is what makes the page itself open with no network: ' +
      'it has to be served from the root (or with a <code>Service-Worker-Allowed</code> header) to ' +
      'control a page this deep in the site.</p>',
    setup: {
      label: 'Register the service worker',
      // The worker lives in sw/, so its default scope is /sw/ and it would cache nothing this page
      // uses. A wider scope needs the server's Service-Worker-Allowed header; the failure message
      // says so instead of pretending the registration covered the page.
      code: `navigator.serviceWorker.register('../../sw/aurora-offline-sw.js', { scope: '../../' })
        .then(function () {
          set('Service worker registered for the site: reload with the network off and the editor still opens.');
        }, function (err) {
          set('Registration failed: ' + err.message + '. A worker can only control a wider scope when it is ' +
            'served with a Service-Worker-Allowed header; copy sw/ to the site root instead.');
        });`,
    },
  },
  seo: {
    html: '<h2>SEO check</h2><p>Run the check to see the findings for this page: title, heading ' +
      'order, link text and length.</p><p><img src="../../favicon.svg" width="32" height="32" ' +
      'alt="The AuroraDocs logo"></p>',
    interact: 'seo',
  },
  'a11y-check': {
    html: '<h2>Accessibility check</h2><p>Run the check on this page. It reports the problems it ' +
      'finds in the document, the way the tests report them.</p><p><img ' +
      'src="../../favicon.svg" width="32" height="32" alt="The AuroraDocs logo"></p>',
    interact: 'a11yCheck',
  },
  footnotes: {
    html: '<h2>Footnotes</h2><p>Insert a footnote and it is numbered and collected at the end of the ' +
      'document.</p>',
    // The command inserts at the caret, so the demo puts the caret in the first paragraph.
    focus: 'text',
    interact: 'footnote',
  },
  'link-suggest': {
    html: '<h2>Link suggestions</h2><p>Select a word, start a link, and the plugin suggests headings ' +
      'from this document and pages from the site.</p>',
  },
  'link-check': {
    html: '<h2>Link checker</h2><p>Check the links in this document: the external one is not fetched ' +
      'in the demo.</p><p><a href="https://example.com/">An external link</a></p>',
    interact: 'linkCheck',
  },
  map: {
    html: '<h2>Map</h2><p>Insert a location from the toolbar. The map is an OpenStreetMap embed and ' +
      'is only fetched once you place one.</p>',
  },
  'theme-select': {
    html: '<h2>Theme</h2><p>Pick a theme from the toolbar. It applies to the editor, not the page ' +
      'around it.</p>',
    interact: 'theme-select',
  },
  'code-lang': {
    html: '<h2>Code block language</h2><p>Click the code block and choose a language.</p>' +
      '<pre><code>const ready = true;</code></pre>',
    // The command is disabled until the caret is inside a code block, so the demo puts it there:
    // a button that is permanently greyed out is not a demo of anything.
    focus: 'code',
  },
  'cell-style': {
    html: '<h2>Cell styling</h2><p>Put the caret in a cell and use the cell menu.</p>' +
      '<table><tbody><tr><td>One</td><td>Two</td></tr><tr><td>Three</td><td>Four</td></tr></tbody></table>',
    // Same precondition as 'code-lang': the cell menu needs a caret inside a cell.
    focus: 'cell',
  },
  docx: {
    html: '<h2>Word documents</h2><p>Import a .docx from the toolbar, or export this document as one.</p>',
  },
  'spreadsheet-paste': {
    html: '<h2>Paste a spreadsheet</h2><p>Copy a range from a spreadsheet and paste it here: the ' +
      'grid becomes a table.</p><table><tbody><tr><td>Q1</td><td>120</td></tr>' +
      '<tr><td>Q2</td><td>140</td></tr></tbody></table>',
  },
  'office-paste': {
    html: '<h2>Office paste</h2><p>Paste from Word or Google Docs and the styling is cleaned up ' +
      'instead of arriving as inline styles.</p>',
  },
  direction: {
    html: '<h2>Text direction</h2><p dir="rtl">هذا نص عربي. Put the caret in it and switch the ' +
      'direction to see the block flip.</p>',
    interact: 'direction',
  },
  'google-fonts': {
    html: '<h2>Google Fonts</h2><p>Select text and pick a font from the toolbar. The font is loaded ' +
      'from Google when you choose it.</p>',
  },
  example: {
    html: '<h2>The example plugin</h2><p>It adds a toolbar button, a dialog and a settings panel: ' +
      'the smallest complete plugin.</p>',
  },
  'class-menu': {
    html: '<h2>CSS classes</h2><p>Select this paragraph and assign a class. The menu lists the ' +
      'classes your stylesheet defines.</p>',
  },
  forms: {
    html: '<h2>Forms</h2><p>Use the <strong>Forms</strong> button to build a form: choose its action, ' +
      'method and target, then add fields. Right-click a field to edit, duplicate or remove it.</p>',
  },
  checklist: {
    html: '<h2>Checklist</h2><p>Use the <strong>Checklist</strong> button to start a task list. ' +
      'Click a box to tick it; Enter adds the next item and Backspace removes an empty one. ' +
      'One item below starts ticked, so the strike-through is visible straight away.</p>' +
      '<ul class="ad-checklist">' +
      '<li class="ad-checklist-item"><label><input type="checkbox" checked> Write the release notes</label></li>' +
      '<li class="ad-checklist-item"><label><input type="checkbox"> Publish the page</label></li>' +
      '</ul>',
    interact: 'checklist',
    setup: { label: 'Show saved HTML', code: "set(window.adDemoEditor.getHTML());" },
  },
  'version-compare': {
    html: '<h2>Compare versions</h2><p>Save a version, edit the text, then compare the two. ' +
      'A version is stored in this browser, not on a server.</p>',
    interact: 'compareVersions',
  },
  'cross-references': {
    html: '<h2>Cross-references</h2><p>The figure below is number 1. Insert a reference and it ' +
      'keeps that number when the text moves.</p>' +
      '<figure><img src="../../favicon.svg" width="48" height="48" alt="The AuroraDocs logo">' +
      '<figcaption>A sample figure</figcaption></figure>',
    interact: 'crossReferences',
  },
  'section-numbers': {
    html: '<h2>Section numbering</h2><p>Turn on numbering to add 1, 1.1 and 2 in front of the ' +
      'headings. Insert a section reference and it follows its heading when the text moves.</p>' +
      '<h3>Details</h3><p>Text.</p><h3>More details</h3><p>Text.</p>',
    interact: 'sectionNumbers',
  },
  citations: {
    html: '<h2>Citations</h2><p>Add a source, then cite it. The reference list at the end of the ' +
      'document follows the citations. Paste BibTeX or RIS to import several sources, copy them back ' +
      'out as BibTeX or RIS, and keep imported metadata across a reload.</p>',
    interact: 'citations',
  },
  'merge-fields': {
    html: '<h2>Merge fields</h2><p>Hello {{first_name}}, your order {{order_id}} is ready.</p>' +
      '<p>Insert a field, or fill the fields from JSON or CSV data.</p>',
    interact: 'mergeFields',
  },
  'ebook-export': {
    html: '<h2>EPUB and ODT</h2><p>Export this page as an EPUB book or an OpenDocument text ' +
      'file. Headings become chapters and pictures travel with the file.</p>',
    // The toolbar commands download a file, which a check cannot click: this button builds the
    // same EPUB and only reports its size, so the export path runs on the page.
    setup: { label: 'Build the EPUB', code: "window.adDemoEditor.getPlugin('ebook-export').buildEpub().then(\n      function (bytes) { set('EPUB built: ' + Math.round(bytes.length / 1024) + ' KB'); },\n      function (err) { set('EPUB failed: ' + ((err && err.message) || err)); });\n" },
  },
  callouts: {
    html: '<h2>Callouts</h2><p>Put the caret on a line and add a note, tip, warning or danger box. ' +
      'The colour is inline, so a saved page keeps it.</p>',
    focus: 'text',
    interact: 'calloutNote',
  },
  collapsible: {
    html: '<h2>Collapsible sections</h2><p>Select a heading and its text, then wrap them in a ' +
      'details block. The saved page opens and closes it without a script.</p>',
    focus: 'text',
    interact: 'collapsible',
  },
  chart: {
    html: '<h2>Chart</h2><p>Put the caret in the table and draw a bar chart. The chart is saved ' +
      'as a picture, so every reader sees it.</p>' +
      '<table><tbody><tr><td>Q1</td><td>120</td></tr><tr><td>Q2</td><td>140</td></tr>' +
      '<tr><td>Q3</td><td>110</td></tr></tbody></table>',
    interact: 'chart',
  },
  glossary: {
    html: '<h2>Glossary</h2><p>Mark a term with its definition, then generate the glossary. ' +
      '<span class="ad-term" title="A plain JavaScript editor with no dependencies.">' +
      'AuroraDocs</span> is the editor on this page.</p>',
    interact: 'glossary',
  },
  'lorem-ipsum': {
    html: '<h2>Lorem ipsum</h2><p>Use the <strong>Lorem ipsum</strong> button to insert ' +
      'placeholder paragraphs. Set the count in the dialog; one undo removes them again.</p>',
    interact: 'loremIpsum',
  },
  'code-highlight': {
    html: '<h2>Code highlighting</h2><p>Highlight the code blocks in this document. The colours ' +
      'are classes, so a theme can repaint them.</p>' +
      '<pre><code>const ready = true;\nif (ready) {\n  console.log("go");\n}</code></pre>',
    interact: 'highlightCode',
  },
  'document-properties': {
    html: '<h2>Document properties</h2><p>Insert the title, author, date and version, then ' +
      'refresh them when the document changes.</p>',
    interact: 'documentProperties',
  },
  'style-check': {
    html: '<h2>Style check</h2><p>Run the check on this page. It looks for long sentences, passive ' +
      'voice and wordy phrases. A LanguageTool server can be used as well.</p>' +
      '<p>The report is provided by the team and was signed off after a long review that was ' +
      'completed by the committee and the final decision was taken.</p>',
    interact: 'styleCheck',
  },
  'special-chars': {
    html: '<h2>Special characters</h2><p>Open the picker and search for a currency sign, an arrow, ' +
      'a math symbol or punctuation. The chosen character is inserted as plain text.</p>',
    interact: 'specialChars',
  },
  tabs: {
    html: '<h2>Tabs</h2><p>Use the Tabs button to insert a tabbed block. Each panel is editable, ' +
      'and the saved page switches tabs without a script.</p>',
    focus: 'text',
    interact: 'tabs',
  },
  'document-index': {
    html: '<h2>Document index</h2><p>Mark a <span class="ad-index-term" id="ad-idx-1">term</span> ' +
      'in the text, then build the index. Another <span class="ad-index-term" id="ad-idx-2">term</span> ' +
      'links to the same entry.</p>',
    interact: 'buildDocumentIndex',
  },
  'table-of-figures': {
    html: '<h2>Table of figures</h2><p>Build a linked list from the captions of the figures and ' +
      'tables below.</p>' +
      '<figure><img src="../../favicon.svg" width="48" height="48" alt="The AuroraDocs logo">' +
      '<figcaption>The AuroraDocs logo</figcaption></figure>' +
      '<table><caption>Quarterly totals</caption><tbody><tr><td>Q1</td><td>120</td></tr>' +
      '<tr><td>Q2</td><td>140</td></tr></tbody></table>',
    interact: 'tableOfFigures',
  },
  gallery: {
    html: '<h2>Image gallery</h2><p>Open the gallery picker and select several pictures. They are ' +
      'inserted with their alt text and captions, and each picture opens its full file.</p>',
    options: { gallery: { index: '../media-library/content/index.json' } },
    interact: 'gallery',
  },
  anchors: {
    html: '<h2>Anchors</h2><p>The headings below have ids. Open the anchor manager to jump to ' +
      'one, insert a link or add a new anchor.</p>' +
      '<h3 id="ad-demo-anchor-intro">Introduction</h3><p>Add a marker at the caret, or link to ' +
      'an existing target.</p><h3 id="ad-demo-anchor-details">Details</h3><p>Anchors are plain ids, ' +
      'so they survive saving wherever a link can point.</p>',
    interact: 'anchors',
  },
  'print-layout': {
    html: '<h2>Print layout</h2><p>Set the page size, margins, running header and footer, page numbers ' +
      'and title. The settings apply to the print and print preview commands.</p>',
    interact: 'printLayout',
  },
  watermark: {
    html: '<h2>Watermark</h2><p>Add a mark such as DRAFT or CONFIDENTIAL over the page. It stays in ' +
      'the saved document and repeats when the page is printed.</p>',
    interact: 'watermark',
  },
  'qr-code': {
    html: '<h2>QR code</h2><p>Open the QR code dialog and enter a link or short text. The code is ' +
      'made in the browser as a saved picture, with no network request.</p>',
    interact: 'qrCode',
  },
  timeline: {
    html: '<h2>Timeline</h2><p>Open the timeline dialog and add dated events, one per line as ' +
      'Date | Title | Description. The timeline is saved with inline styles.</p>',
    interact: 'timeline',
  },
  'reading-time': {
    html: '<h2>Reading time</h2><p>This paragraph has enough words to show the reading-time badge. ' +
      'Use the Reading time button to show or hide the estimate under the editor.</p>',
    interact: 'readingTime',
  },
  'text-to-speech': {
    html: '<h2>Read aloud</h2><p>Use the Read aloud button to open the speech controls. Play reads the ' +
      'selected text or the whole document with the browser speech engine.</p>',
    interact: 'readAloud',
  },
  'sign-off': {
    html: '<h2>Sign-off</h2><p>Open the Sign-off dialog to add a signature line, name, role, date, ' +
      'optional note and signed timestamp at the caret. A full ISO timestamp is validated and shown ' +
      'in the editor language while its machine-readable datetime stays ISO.</p>',
    interact: 'signOff',
  },
  'table-of-authorities': {
    html: '<h2>Table of authorities</h2><p>Mark an authority or add a citation, then build a sorted ' +
      'linked table at the end of the document.</p>' +
      '<p><span class="ad-authority">Miranda v. Arizona, 384 U.S. 436 (1966)</span> is one ' +
      'example authority.</p>',
    interact: 'tableOfAuthorities',
  },
  dictation: {
    html: '<h2>Dictation</h2><p>Use the Dictation button to open a small control panel under the editor. ' +
      'Start listening, speak, and put the transcript at the caret as plain text in one undo step. ' +
      'Undo removes the whole inserted phrase and Redo puts it back. The browser must provide a ' +
      'speech recognition engine.</p>',
    interact: 'dictate',
  },
  'data-table': {
    html:       '<h2>Data tables</h2><p>Open the Data table dialog to paste CSV or JSON, or choose a file. ' +
      'A double-click on an inserted table opens it for editing. Tables with merged cells, rich ' +
      'content or extra formatting open a fallback dialog where you can copy the rows as CSV or ' +
      'replace the table with a plain one. The original stays in place unless you choose to replace it.</p>' +
      '<table class="ad-data-table"><caption>Quarterly totals</caption>' +
      '<thead><tr><th scope="col">Quarter</th><th scope="col">Total</th></tr></thead>' +
      '<tbody><tr><td>Q1</td><td>120</td></tr><tr><td>Q2</td><td>140</td></tr></tbody></table>',
    interact: 'dataTable',
  },
  'image-annotate': {
    html:       '<h2>Image annotations</h2><p>Open the dialog to add numbered pins to a picture. Enter an ' +
      'image address or data URL, upload a local image, or choose one with Files when AuroraFM is ' +
      'loaded. Click the preview to add a pin or drag it to a new place, focus a pin and use the ' +
      'arrow keys to move it (Shift moves 5%), press Delete to remove it, or edit the label list. ' +
      'Remote images must allow CORS. Double-click the sample below to edit its pins.</p>' +
      '<figure class="ad-annotate" style="margin:12px 0;"><img class="ad-annotate-img" '
      + 'src="content/annotated-sample.svg" alt="The AuroraDocs logo" width="96" height="96" '
      + 'style="display:block;max-width:100%;height:auto;">' +
      '<figcaption style="margin-top:6px;font-size:13px;">'
      + '<span class="ad-annotate-source" aria-hidden="true" style="display:none;">' +
      '../../favicon.svg</span><span class="ad-annotate-geometry" aria-hidden="true" ' +
      'style="display:none;">50,50</span>' +
      '<span class="ad-annotate-caption">A sample annotation. Double-click it to edit its pins.</span>' +
      '<ol class="ad-annotate-labels"><li>Logo</li></ol></figcaption></figure>',
    interact: 'imageAnnotate',
  },
  'audio-note': {
    html:       '<h2>Audio notes</h2><p>Open the Audio note dialog to record a short voice note, or paste an ' +
      'audio address or choose a file. A live timer, size line and document-size warning help keep ' +
      'recordings small; capture stops automatically at the size limit. Double-click the sample ' +
      'below to edit it and replace its source with a new address or file.</p>' +
      '<figure class="ad-audio-note"><audio controls src="../media-files/content/tone.wav">' +
      '</audio><figcaption>Sample note. Double-click to edit and replace its source.</figcaption>' +
      '</figure>',
    interact: 'audioNote',
  },
};

/**
 * Plugins whose page mounts its demo through `AuroraDocs.loadPlugins(name)` rather than with
 * <script> tags, so the loader the pages advertise is exercised by a real page.
 */
export const LOAD_BY_NAME = new Set(['toc', 'snippets', 'outline']);

/**
 * The demo script: options as JSON, a status line, and a setup button when a plugin needs one.
 * `demo.loadByName` mounts through AuroraDocs.loadPlugins() instead of <script> tags;
 * `demo.focus` puts the caret where a selection-dependent command becomes enabled.
 */
export function demoScript(demo, options) {
  const name = options.plugins[0];
  const caretSelector = demo.focus === 'code' ? 'pre code' : demo.focus === 'cell' ? 'td'
    : demo.focus === 'text' ? 'p' : null;
  const caret = caretSelector
    ? "        var target = ed.editable && ed.editable.querySelector('" + caretSelector + "');\n" +
      '        if (target) {\n' +
      '          var range = document.createRange();\n' +
      '          range.setStart(target.firstChild || target, 0);\n' +
      '          range.collapse(true);\n' +
      '          var selection = window.getSelection();\n' +
      '          if (selection) { selection.removeAllRanges(); selection.addRange(range); }\n' +
      '          if (ed.focus) ed.focus();\n' +
      '        }\n'
    : '';
  const status = demo.loadByName
    ? 'The editor above is live, loaded by name from plugins/manifest.json.'
    : 'The editor above is live. The plugin is loaded and its button is in the toolbar.';
  return '(function () {\n' +
    "  var status = document.getElementById('ad-demo-status');\n" +
    '  function set(text) { status.textContent = text; }\n' +
    "  window.addEventListener('unhandledrejection', function (e) {\n" +
    "    set('The demo reported an error: ' + ((e.reason && e.reason.message) || e.reason));\n" +
    '  });\n' +
    '  try {\n' +
    (demo.loadByName
      ? "    AuroraDocs.loadPlugins(['" + name + "'], { base: '../../plugins/' })\n" +
        '      .then(function () {\n' +
        "        return AuroraDocs.create(document.getElementById('ad-demo-editor'), " + JSON.stringify(options) + ');\n' +
        '      })\n'
      : "    Promise.resolve(AuroraDocs.create(document.getElementById('ad-demo-editor'), " + JSON.stringify(options) + '))\n') +
    '      .then(function (ed) {\n' +
    '        window.adDemoEditor = ed;\n' +
    "        set('" + status + "');\n" +
    caret +
    '      })\n' +
    "      .catch(function (err) { set('The demo could not start: ' + (err && err.message ? err.message : err)); });\n" +
    "  } catch (err) { set('The demo could not start: ' + (err && err.message ? err.message : err)); }\n" +
    (demo.setup ? "  document.getElementById('ad-demo-setup').addEventListener('click', function () {\n" +
      demo.setup.code + '  });\n' : '') +
    '})();';
}

/** The generic demo body: the manifest's description, then one line on what to do. */
export function pluginDemo(entry) {
  if (SKIPS[entry.name]) return { skip: SKIPS[entry.name] };
  const demo = DEMOS[entry.name] || {};
  const html = demo.html || '<h2>Try it</h2><p>' + (entry.description || '') + '</p>' +
    '<p>Type in the editor and use the button this plugin adds.</p>';
  return {
    html,
    options: demo.options || null,
    setup: demo.setup || null,
    // Where the caret has to be for the plugin's command to become enabled.
    focus: demo.focus || null,
    loadByName: LOAD_BY_NAME.has(entry.name),
    // The toolbar command the demo check clicks: only commands that answer a click on this page
    // with no selection, so the test exercises the wiring without becoming flaky.
    interact: demo.interact || null
  };
}
