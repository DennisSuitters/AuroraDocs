/* Demo wiring for index.html: one editor that follows the page theme. */
(function () {
  'use strict';

  var MENTION_USERS = [
    { id: 1, name: 'Ada Lovelace' }, { id: 2, name: 'Alan Turing' }, { id: 3, name: 'Grace Hopper' },
    { id: 4, name: 'Linus Torvalds' }, { id: 5, name: 'Margaret Hamilton' }
  ];
  var LINKS = [
    { label: 'Example home', url: 'https://example.com/' },
    { label: 'MDN contenteditable', url: 'https://developer.mozilla.org/docs/Web/HTML/Global_attributes/contenteditable',
      title: 'MDN: the contenteditable attribute', target: '_blank' }
  ];
  var CLASSES = [
    { label: 'Callout', value: 'callout' }, { label: 'Warning', value: 'warning' }, { label: 'Muted', value: 'muted' }
  ];

  var sharedFonts = [
    { name: 'System UI', family: 'system-ui, sans-serif' },
    { name: 'Serif', family: 'Georgia, serif' },
    { name: 'Mono', family: 'ui-monospace, monospace' }
  ];

  var editors = {};

  // 1. Top toolbar; theme: 'auto' follows data-theme on <body> (the header button sets it).
  editors.top = new AuroraDocs(document.getElementById('editor-top'), {
    id: 'top', placement: 'top', theme: 'auto',
    fonts: sharedFonts,
    links: LINKS,
    classes: CLASSES,
    fileManager: { url: 'vendor/fm.php', options: {} },  // AuroraFM; fm.php is in vendor/ (needs a writable vendor/uploads/)
    save: { url: 'filemanager/save.php' },
    codeView: { codeMirror: false },
    plugins: ['mention', 'class-menu', 'spreadsheet-paste', 'office-paste', 'templates', 'snippets', 'track-changes', 'map', 'example', 'theme-select', 'code-lang', 'cell-style', 'toc', 'revisions', 'comments', 'limit', 'markdown', 'spellcheck', 'slash', 'google-fonts', 'blocks', 'seo', 'link-suggest', 'footnotes', 'link-check', 'a11y-check', 'direction', 'special-chars', 'tabs', 'document-index', 'table-of-figures', 'gallery', 'anchors', 'print-layout'],
    pluginOptions: {
      'link-suggest': { pages: [
        { title: 'Home', url: '/' },
        { title: 'About us', url: '/about' },
        { title: 'Contact', url: '/contact' },
        { title: 'Pricing', url: '/pricing' },
        { title: 'Documentation', url: '/docs' }
      ] },
      mention: { users: MENTION_USERS },
      'class-menu': { classes: CLASSES },
      limit: { mode: 'characters', max: 4000 },
      seo: { warnH1: true }
    },
    toolbarMenus: true,   // group the commands under Insert, Review, View and More
    toolbarStyle: 'text', // show those menus as a text menu bar; each menu opens with its underlined letter while the bar has focus (I, R, V, M)
    placeholder: 'Start typing…'
  });

  /* Page theme toggle: cycles light → dark → high contrast by writing data-theme on
     <body>. The editor follows because it was created with theme: 'auto'. */
  (function () {
    var THEMES = ['light', 'dark', 'hc'];
    var LABELS = { light: 'Light', dark: 'Dark', hc: 'High contrast' };
    var btn = document.getElementById('theme-toggle');
    function pageTheme() {
      var v = (document.body.getAttribute('data-theme') || '').trim().toLowerCase();
      return THEMES.indexOf(v) >= 0 ? v : 'light';   // empty or missing is light
    }
    function update() {
      var t = pageTheme();
      btn.textContent = 'Theme: ' + LABELS[t];
      btn.setAttribute('aria-label', 'Theme: ' + LABELS[t] + ' — click to change the page theme');
    }
    btn.addEventListener('click', function () {
      var next = THEMES[(THEMES.indexOf(pageTheme()) + 1) % THEMES.length];
      document.body.setAttribute('data-theme', next === 'light' ? '' : next);
      update();
    });
    update();
  })();

  Promise.all(Object.keys(editors).map(function (k) { return editors[k].init(); })).then(function () {
    window.auroraEditors = editors;
    var list = document.getElementById('api-list');
    var names = [
      'AuroraDocs.create(target, options) / new AuroraDocs(target, options).init()',
      'editor.getHTML(pretty?) · editor.setHTML(html) · editor.getText()',
      'editor.insertHTML(html) · editor.insertNode(node)',
      'editor.save() → Promise · editor.isDirty()',
      'editor.undo() · editor.redo()',
      'editor.focus() · editor.hasFocus()',
      'editor.setMode("wysiwyg"|"code") · editor.isCodeView()',
      'editor.setTheme(name, cssVars?) · AuroraDocs.pageTheme()',
      'editor.setFeature(name, on|off) · editor.hasCommand(name)',
      'editor.addCommand({name, label, run, active, enabled, popover, shortcut})',
      'editor.removeCommand(name) · editor.exec(name)',
      'editor.registerShortcut("mod+x", fn)',
      'editor.registerModal(type, builder) · editor.openModal(type, opts)',
      'editor.closeModals()',
      'editor.addContextMenuHook(fn) · editor.openContextMenu(x, y, items)',
      'editor.addPasteHandler(fn)',
      'editor.setStatus("left"|"right", text) · editor.notify(msg, type)',
      'editor.getData(key?) · editor.setData(key, value)',
      'editor.toggleInline(bold|italic|underline|strike|sub|sup|code)',
      'editor.applyInlineStyle(cssProp, value|null) · editor.clearFormatting()',
      'editor.setBlockType(p|h1..h6|pre|blockquote) · editor.setAlign(left|center|right|justify)',
      'editor.toggleList("ul"|"ol") · editor.indent() · editor.outdent()',
      'editor.insertTable({rows, cols, header, footer, caption})',
      'editor.tableInsertRow(above|below) · editor.tableInsertColumn(left|right)',
      'editor.tableDeleteRow() · editor.tableDeleteColumn() · editor.tableDelete()',
      'editor.tableMerge("right"|"down"|"selection") · editor.tableSplit()',
      'editor.tableToggleSection("thead"|"tfoot")',
      'editor.getBlockType() · editor.getBlockClassName() · editor.setBlockClass(name)',
      'editor.getFontAtCaret() → {element, family, size}',
      'editor.openFileManager({mode, onPick(url, asset), onCancel()})',
      'editor.on(evt, fn) · editor.off(evt, fn) · editor.emit(evt, data)',
      'editor.getPlugin(name) · AuroraDocs.registerPlugin(plugin)',
      'editor.destroy()',
      'AuroraDocs.sanitize(html, options) · AuroraDocs.VERSION'
    ];
    names.forEach(function (n) { var li = document.createElement('li'); var code = document.createElement('code'); code.textContent = n; li.appendChild(code); list.appendChild(li); });
  }).catch(function (err) { console.error(err); });
})();
