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
      'as the text moves.</p>',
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
      'finds in the document, the way the tests report them.</p><p><img src="../../favicon.svg" ' +
      'width="32" height="32" alt="The AuroraDocs logo"></p>',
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
};

/**
 * Plugins whose page mounts its demo through `AuroraDocs.loadPlugins(name)` rather than with
 * <script> tags, so the loader the pages advertise is exercised by a real page.
 */
export const LOAD_BY_NAME = new Set(['toc', 'snippets', 'outline']);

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
