/*!
 * AuroraDocs 1.0.0 — plain JavaScript WYSIWYG editor, MIT licensed (see LICENSE).
 * No document.execCommand(): every edit is a DOM/Range operation. This file holds the
 * class and lifecycle; the other core files are listed in build-core.js.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';
  var instanceCounter = 0;
  var pluginRegistry = Object.create(null);
  var iconCache = Object.create(null);

  // Icons are external SVG files (icons/<name>.svg). Override any of them with
  // options.icons = { bold: 'my/bold.svg' } or options.icons = { bold: '<svg ...>' }.
  var ICON_NAMES = [
    'bold', 'italic', 'underline', 'strike', 'clear', 'font', 'font-size', 'fore-color',
    'back-color', 'block', 'align-left', 'align-center', 'align-right', 'ul', 'ol', 'indent',
    'outdent', 'table', 'image', 'link', 'unlink', 'video', 'audio', 'code', 'save',
    'undo', 'redo', 'find', 'help', 'about', 'mention', 'class', 'word-count', 'paste',
    'file-manager', 'color-picker', 'justify', 'fullscreen',
    'sub', 'sup', 'hr', 'code-block', 'quote', 'print', 'read-only', 'emoji', 'search', 'blocks',
    // Plugin toolbar icons. Each was shipped in icons/ but never requested, so its button showed text.
    'a11y', 'dir-auto', 'dir-clear', 'dir-ltr', 'dir-rtl', 'footnote', 'linkcheck', 'templates', 'map',
    // Plugin icons added with the toolbar cleanup, one per plugin command.
    'snippets', 'toc', 'revisions', 'comment', 'comment-list', 'markdown', 'spellcheck',
    'google-fonts', 'seo', 'cell-style', 'track', 'theme-select'
  ];

  // Built-in English strings. lang/<code>.json files override these. Keeping the
  // English set inline means the editor still works when lang files can't be fetched.
  var DEFAULT_STRINGS = {
    // Keys below were previously only in lang/en.json, which English never loaded.
    characters: 'Characters', searchTitle: 'Find and replace',
    altPromptLabel: 'Describe this image', altPromptSave: 'Save description', altPromptDecorative: 'Decorative',
    altPromptTitle: 'Image needs alt text', altPromptOn: 'Alt-text prompts',
    altPromptHint: 'Say what the image shows, or mark it decorative if it adds nothing.',
    imageResize: 'Resize and rotate', imageResizeHandle: 'Resize image', imageRotateHandle: 'Rotate image',
    imageResizeOn: 'Image resize is on', imageResizeOff: 'Image resize is off',
    imageSlotsLabel: 'Choose image', imageSlotsTitle: 'Image slots', imageSlotsOn: 'Image slots',
    imageSlotsHint: 'Click a marked image to choose a different picture.',
    imageSlotsBadFile: 'That file cannot be used as an image.',
    editLink: 'Edit link', selectedWords: 'Selected', selected: 'Selected', words: 'Words', next: 'Next', prev: 'Previous', replace: 'Replace', replaceAll: 'All', searchClose: 'Close search', findPlaceholder: 'Find…', replacePlaceholder: 'Replace…', matchCase: 'Match case', matches: '{n} matches', noMatches: 'No matches', find: 'Find', preloadNone: 'None', preloadMetadata: 'Metadata only', preloadAuto: 'Automatic',
    bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough',
    clear: 'Remove formatting', font: 'Font', fontSize: 'Font size', blockType: 'Paragraph style',
    foreColor: 'Text colour', backColor: 'Background colour', alignLeft: 'Align left',
    alignCenter: 'Align centre', alignRight: 'Align right', ul: 'Bullet list', ol: 'Numbered list',
    indent: 'Indent', outdent: 'Outdent', table: 'Insert table', image: 'Insert / edit image',
    link: 'Insert / edit link', video: 'Insert / edit video', audio: 'Insert / edit audio',
    code: 'Code view', save: 'Save', undo: 'Undo', redo: 'Redo', help: 'Keyboard shortcuts',
    about: 'About AuroraDocs', more: 'More…', customColor: 'Custom colour', moreColours: 'Pick a colour…',
    noFont: 'Default font', current: 'Current', saved: 'Saved', unsaved: 'Unsaved changes',
    saveFailed: 'Save failed', saveNoForm: 'No enclosing form to submit',
    saveInvalid: 'The form has invalid fields', saveFieldClash: 'The save field is used by radio buttons',
    notInCodeView: 'This command is not available in code view.',
    toolbar: 'Editor toolbar', editorArea: 'Editor content', wordCount: 'Words: {words} · Characters: {chars}',
    shortcuts: 'Keyboard shortcuts', command: 'Command', keys: 'Keys', close: 'Close',
    menuBarOpen: 'Text menu: open the menu', menuBarMove: 'Text menu: next or previous menu', menuBarLetter: 'Text menu: open the menu with its letter',
    apply: 'Apply', cancel: 'Cancel', insert: 'Insert', update: 'Update', remove: 'Remove',
    src: 'Source URL', alt: 'Alt text', title: 'Title', width: 'Width', height: 'Height',
    menus: 'Menus', ribbon: 'Ribbon', ribbonHome: 'Home',
    ribbonQuickAccess: 'Quick access toolbar', ribbonMoreGroups: 'More groups',
    ribbonMinimize: 'Minimize ribbon', ribbonExpand: 'Expand ribbon', ribbonOverflow: 'More',
    customizeRibbon: 'Customize ribbon', customizeRibbonHint: 'Choose the Quick Access buttons and the tabs shown on this ribbon. Changes apply immediately and are remembered for this editor.',
    customizeTabs: 'Visible tabs', quickAccess: 'Quick Access', addQuickAccess: 'Add a command…', moveUp: 'Move up', moveDown: 'Move down', reset: 'Reset',
    outline: 'Document outline', outlineEmpty: 'Add headings to see the outline.',
    printPreview: 'Print preview', printNow: 'Print', pageBreak: 'Page break',
    commandPalette: 'Search commands', commandPalettePlaceholder: 'Search commands…',
    commandPaletteEmpty: 'No matching commands', commandPaletteHint: 'Type to search. Enter runs the selected command.',
    groupHistory: 'History', groupText: 'Paragraph', groupFont: 'Font', groupInline: 'Format',
    groupColour: 'Colour', groupAlign: 'Align', groupLists: 'Lists', groupInsert: 'Insert',
    groupView: 'View', groupFile: 'File', groupAbout: 'Help', groupPlugins: 'Plugins', groupReview: 'Review',
    groupTableRows: 'Rows', groupTableCells: 'Cells', groupTableData: 'Table', groupImage: 'Image', groupLink: 'Link',
    tableTab: 'Table', imageTab: 'Image', linkTab: 'Link',
    tableCaption: 'Table caption', tableCaptionPlaceholder: 'Describe the table',
    tableScope: 'Header scope', tableScopeAuto: 'Automatic', tableScopeCol: 'Column header',
    tableScopeRow: 'Row header', tableScopeBoth: 'Row and column header', cellPosition: 'Row {row}, column {col}',
    align: 'Alignment', none: 'None', left: 'Left', center: 'Centre', right: 'Right',
    figure: 'Wrap in figure', caption: 'Caption', text: 'Text', url: 'URL', target: 'Open in',
    decorative: 'Decorative image', imageTooLarge: 'That image is too large to embed. Choose it from the file manager instead.',
    sources: 'Responsive sources', addSource: 'Add source', srcset: 'Srcset', mediaQuery: 'Media condition', mimeType: 'Type',
    sameWindow: 'Same window', newWindow: 'New window', chooseLink: 'Choose a saved link…',
    poster: 'Poster image', controls: 'Show controls', autoplay: 'Autoplay', loop: 'Loop',
    muted: 'Muted', preload: 'Preload', rows: 'Rows', cols: 'Columns', header: 'Header row',
    footer: 'Footer row', browse: 'Browse…', files: 'Files', upload: 'Upload', uploading: 'Uploading…', uploaded: 'Uploaded', fileManager: 'File manager', imageTitle: 'Image', linkTitle: 'Link',
    videoTitle: 'Video', audioTitle: 'Audio', tableTitle: 'Table', helpTitle: 'Keyboard shortcuts',
    aboutTitle: 'About AuroraDocs', version: 'Version', plugins: 'Plugins', language: 'Language',
    insertRowAbove: 'Insert row above', insertRowBelow: 'Insert row below',
    insertColLeft: 'Insert column left', insertColRight: 'Insert column right',
    deleteRow: 'Delete row', deleteCol: 'Delete column', deleteTable: 'Delete table',
    mergeRight: 'Merge with cell right', mergeDown: 'Merge with cell below',
    mergeSelection: 'Merge selected cells', splitCell: 'Split cell', toggleHead: 'Header row (thead)',
    toggleFoot: 'Footer row (tfoot)', tableTools: 'Table', cellTools: 'Cell', textTools: 'Text',
    mediaTools: 'Media', linkTools: 'Link', imageTools: 'Image', openLink: 'Open link',
    unlink: 'Remove link', editImage: 'Edit image', editVideo: 'Edit video', editAudio: 'Edit audio',
    removeMedia: 'Remove element', fontStyle: 'Style', fontUnit: 'Unit', applyFont: 'Apply font',
    normal: 'Normal', italicStyle: 'Italic', oblique: 'Oblique', weight: 'Weight', size: 'Size',
    paragraph: 'Paragraph', heading1: 'Heading 1', heading2: 'Heading 2', heading3: 'Heading 3',
    quote: 'Quote', preformatted: 'Preformatted', selectLink: 'Choose a link',
    specialChars: 'Special characters',
    emoji: 'Emoji',
    justifyAlign: 'Justify',
    printBlocked: 'Pop-up blocked. Allow pop-ups to print.',
    autosaveFailed: 'Autosave failed',
    draftFound: 'Unsaved draft',
    draftRestore: 'Restore',
    draftDiscard: 'Discard',
    draftRestored: 'Draft restored',
    draftDiscarded: 'Draft discarded',
    draftTooLarge: 'Draft not saved: the document is larger than the draft limit. Save your work to keep it.',
    draftStorageFull: 'Draft not saved: browser storage is full. Save your work to keep it.',
    draftOtherTab: 'Another tab saved a draft for this document. Saving here will replace it.',
    sub: 'Subscript',
    sup: 'Superscript',
    codeBlock: 'Code block',
    fullscreen: 'Fullscreen',
    print: 'Print',
    hr: 'Horizontal rule',
    justify: 'Justify',
    readOnly: 'Read-only'
  };

  var DEFAULT_FONTS = [
    { name: 'System UI', family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    { name: 'Arial', family: 'Arial, Helvetica, sans-serif' },
    { name: 'Georgia', family: 'Georgia, "Times New Roman", serif' },
    { name: 'Times New Roman', family: '"Times New Roman", Times, serif' },
    { name: 'Courier New', family: '"Courier New", Courier, monospace' },
    { name: 'Verdana', family: 'Verdana, Geneva, sans-serif' },
    { name: 'Monospace', family: 'ui-monospace, Menlo, Consolas, monospace' }
  ];

  var DEFAULT_OPTIONS = {
    id: null,
    lang: 'en',                 // loads <langPath><lang>.json
    langPath: 'lang/',
    strings: null,              // inline string overrides {key: text}
    theme: 'light',             // 'light' | 'dark' | 'hc' (high contrast) | 'custom' | 'auto' (follows data-theme on <body>)
    styles: null,              // CSS variables for the custom theme, e.g. {'--aurora-accent': '#0a0'}
    placement: 'top',           // toolbar: 'top' | 'bottom' | 'left' | 'right'
    autoHideToolbar: false,     // hide the toolbar until the editor is focused or hovered; a pin button keeps it open
    sideToolbar: 'expanded',    // left or right toolbar only: 'expanded' shows every button beside the text; 'collapsed' shows a narrow rail with a Tools button that opens the full toolbar as a panel over the page
    ribbon: false,             // true, or {tabs, quickAccess, minimized}: Office-style tabbed toolbar. Requires placement: 'top'; takes precedence over toolbarMenus and toolbarStyle.
    toolbar: null,              // null: every command in its built-in order. An array of command names, with nested arrays as groups: [['save'], ['bold', 'italic']] separates the groups with a divider.
    toolbarMenus: false,        // group related commands under dropdowns: Insert, Review, View, More. Off: a flat bar of every command. Ignored when toolbar is an array.
    toolbarOverflow: 'auto',    // 'auto' folds trailing flat-bar commands into a More menu when the bar would wrap too far; 'wrap' never folds.
    selectionToolbar: true,     // a small floating format bar above a text selection on a fine pointer
    contextualTools: true,      // a small table/link bar above the caret while it is inside one
    persistUI: false,           // remember the active ribbon tab, minimized state, pinned toolbar and toolbar layout per editor id
    mobileToolbar: 'top',       // 'top' | 'bottom' | 'auto': on phones, auto moves the toolbar below the text
    touchSelection: true,       // on a coarse pointer, a floating Format action above a selection opens the context menu as a bottom sheet
    toolbarStyle: 'icons',      // with toolbarMenus: 'icons' shows each menu as an icon button; 'text' shows a text menu row (underlined access key, Alt+key opens it).
    locked: false,              // view only: no editing, no toolbar (it cannot be shown), and the context menu offers only print and fullscreen. Set at init or with setLocked().
    features: {},               // feature toggles, e.g. {strike: false, video: false}. Default: all on.
    shortcuts: { enabled: true, keys: {} }, // keys overrides, e.g. {bold: 'Mod+Alt+B'}
    colors: ['#000000', '#434343', '#666666', '#999999', '#ffffff', '#e11d48', '#f97316', '#eab308',
      '#22c55e', '#0ea5e9', '#6366f1', '#a855f7', '#fbcfe8', '#fef08a', '#bbf7d0', '#bae6fd'],
    fonts: DEFAULT_FONTS,
    externalFonts: [],         // [{ name, family, href }]: extra fonts added to the menu, loaded from href (a stylesheet URL, e.g. Google Fonts)
    fontSizes: [10, 12, 14, 16, 18, 24, 32],
    fontUnits: ['px', 'pt', 'em', 'rem', '%'],
    blockTypes: ['p', 'h1', 'h2', 'h3', 'blockquote', 'pre'],
    classes: [],                // used by the context-menu class plugin
    links: [],                  // [{label, url}] shown in the link modal dropdown
    icons: {},
    iconPath: 'icons/',
    placeholder: '',
    label: null,               // accessible name for this editor's group; defaults to the container's aria-label/aria-labelledby
    initOnVisible: false,      // create(): build this editor when it first scrolls into view instead of immediately
    minHeight: '200px',
    maxHeight: null,           // set to scroll the editing area, e.g. '60vh'
    initialContent: null,      // overrides the container's HTML
    sanitize: {},              // overrides for the sanitiser whitelist (see aurora-sanitize.js)
    codeView: { codeMirror: false, codeMirrorSrc: null, codeMirrorCss: null, mode: 'htmlmixed' },
    // submitBy: 'ajax' posts to url with fetch; 'button' fills field and submits the enclosing form instead.
    save: { url: null, method: 'POST', field: 'content', submitBy: 'ajax', onSave: null },
    autosave: null,            // null: off. { interval: ms } saves changed content every interval
    print: null,               // null: browser defaults. { pageSize, margin, header, footer, pageNumbers, title } for print and print preview
    title: null,               // document title used by print headers/bookmarks; falls back to options.id
    drafts: null,              // null: off. true or { storage: 'local'|'session', key, interval, restore: 'prompt'|'auto'|false } keeps a local copy so a reload can recover unsaved work
    dialog: {                   // dialog animation: fade | zoom | slide-up | slide-down | slide-left | slide-right | flip | drop | none
      engine: 'auto',          // 'auto' (AuroraBox when it is loaded), 'aurorabox' or 'native'
      openTransition: 'fade-zoom',
      closeTransition: 'fade-zoom',
      duration: 180            // ms for the open animation; the close uses the same value
    },
    fileManager: { url: null, options: {} },  // AuroraFM: endpoint and options passed through to it
    // Built-in text and image tools. Every editor gets them; each can be turned off here.
    search: { enabled: true },                          // find and replace: Mod+F and Mod+H
    wordcount: { enabled: true, chars: true, selection: true, onCount: null },
    imageResize: { enabled: true, minSize: 24, step: 15 },
    imageSlots: { enabled: true, onPick: null },
    altPrompt: { enabled: true, fileName: true },
    history: 100,
    contextMenu: true,
    warnUnsaved: false,
    plugins: [],               // registered names or plugin objects
    pluginOptions: {},         // {mention: {users: [...]}}
    onReady: null, onChange: null, onSave: null, onFocus: null, onBlur: null
  };

  var FEATURE_DEFAULTS = {
    bold: true, italic: true, underline: true, strike: true, clear: true,
    blockType: true, font: true, fontSize: true, foreColor: true, backColor: true,
    alignLeft: false, alignCenter: false, alignRight: false, // covered by the justify dropdown
    ul: true, ol: true, indent: true, outdent: true,
    table: true, image: true, link: true, video: true, audio: true,
    undo: true, redo: true, code: true, save: true, help: true, about: true,
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, search: true
  };

  /* ---------- small helpers ---------- */

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Node);
  }

  function merge(base, extra) {
    var out = {};
    Object.keys(base).forEach(function (k) {
      out[k] = Array.isArray(base[k]) ? base[k].slice()
        : isPlainObject(base[k]) ? merge(base[k], {}) : base[k];
    });
    if (isPlainObject(extra)) {
      Object.keys(extra).forEach(function (k) {
        if (isPlainObject(extra[k]) && isPlainObject(out[k])) out[k] = merge(out[k], extra[k]);
        else if (Array.isArray(extra[k])) out[k] = extra[k].slice();
        else out[k] = extra[k];
      });
    }
    return out;
  }

  // make('div', {class: 'x', '@click': fn, text: 'hi', style: {...}}, [children])
  function make(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k === 'style' && isPlainObject(v)) {
          // Style keys may be camelCase (maxHeight) or CSS names (max-height). setProperty only
          // takes the CSS form, so convert, or the camelCase declarations are silently dropped.
          Object.keys(v).forEach(function (p) {
            var name = p.indexOf('-') === -1 && /[A-Z]/.test(p) ? p.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }) : p;
            node.style.setProperty(name, v[p]);
          });
        } else if (k.charAt(0) === '@') node.addEventListener(k.slice(1), v);
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  function isBlockTag(name) {
    return /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|FIGURE|HR)$/.test(name);
  }

  function unwrap(el) {
    var parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  /* ---------- the class ---------- */

  function AuroraDocs(target, options) {
    if (!(this instanceof AuroraDocs)) throw new TypeError('Use new AuroraDocs(target, options)');
    this.container = typeof target === 'string' ? firstMatch(target, 'new AuroraDocs') : target;
    if (!this.container || this.container.nodeType !== 1) {
      throw new Error('AuroraDocs: container element not found');
    }
    this.uid = ++instanceCounter;
    this.ns = 'aurora-' + this.uid;
    this._hostEl = this.container;
    // A <textarea> is the usual way a form hands its stored HTML to a rich editor, but it cannot
    // host editable elements. Mount the editor beside it, seed it from the textarea's value and
    // keep the textarea (hidden) as the form's field, so a plain submit still posts the document.
    this._mountTextarea = this.container.nodeName === 'TEXTAREA' ? this.container : null;
    if (this._mountTextarea) {
      var mountHost = document.createElement('div');
      this._taDisplay = this._mountTextarea.style.display;
      if (this._mountTextarea.parentNode) this._mountTextarea.parentNode.insertBefore(mountHost, this._mountTextarea);
      mountHost.appendChild(this._mountTextarea);
      this._mountTextarea.hidden = true;
      this._mountTextarea.style.display = 'none';
      this.container = mountHost;
    }
    // A stable name for this editor's container, before options.id defaults to the instance name.
    // Draft storage keys off it, so a reload finds the same editor even though uid restarts at 1.
    this._hostId = (this._mountTextarea || this.container).id || '';
    // A host with no id may still name its draft explicitly, and otherwise gets a key from where
    // it sits in the page. The instance counter is the last resort: it shifts when an editor is
    // created conditionally, which would hide the draft written by the previous load.
    this._draftId = (options && options.id)
      || (this._mountTextarea || this.container).getAttribute('data-draft-id')
      || this._hostId || hostPathKey(this._mountTextarea || this.container) || this.ns;
    this.version = VERSION;
    this.options = merge(DEFAULT_OPTIONS, options || {});
    this.options.id = this.options.id || this.ns;
    this.features = merge(FEATURE_DEFAULTS, this.options.features);
    this.commands = new Map();
    this.mode = 'wysiwyg';
    this.plugins = {};
    this._pluginApi = Object.create(null);
    this._pluginCommands = Object.create(null);
    this._listeners = Object.create(null);
    this._strings = {};
    this._icons = Object.create(null);
    this._history = [];
    this._historyIndex = -1;
    this._savedRange = null;
    this._savedHTML = null;
    this._dirty = false;
    this._pasteHandlers = [];
    this._contextHooks = [];
    this._extraKeys = [];
    this._data = Object.create(null);
    this._openPopover = null;
    this._openMenu = null;
    this._modals = [];
    this._destroyed = false;
    this._ready = false;
    this._tableAnchor = null;
    this._toolbarCustom = null;
    this._saveState = 'idle';
    this._sourceAdapter = null;
    this._dirtyTimer = null;
    registerEditor(this);
  }

  AuroraDocs.VERSION = VERSION;
  AuroraDocs.DEFAULT_OPTIONS = DEFAULT_OPTIONS;
  AuroraDocs.ICON_NAMES = ICON_NAMES;

  /* ---------- themes ---------- */

  /** Normalises a theme name. Unknown values fall back to light. */
  function normalizeTheme(value) {
    var v = value === null || value === undefined ? '' : String(value).trim().toLowerCase();
    if (v === 'dark' || v === 'dk') return 'dark';
    if (v === 'hc' || v === 'high-contrast') return 'hc';
    if (v === 'custom') return 'custom';
    return 'light';                 // '', 'light' and anything unknown
  }

  /** The page theme from data-theme on <body>; an empty or missing value is light. */
  AuroraDocs.pageTheme = function () {
    var b = global.document && global.document.body;
    return normalizePageAttr(b ? b.getAttribute('data-theme') : '');
  };
  function normalizePageAttr(v) {
    v = v === null || v === undefined ? '' : String(v).trim().toLowerCase();
    if (v === 'dark' || v === 'dk') return 'dark';
    if (v === 'hc' || v === 'high-contrast') return 'hc';
    return 'light';                 // '', 'light' and anything unknown
  }

  /** The theme class currently on this editor's root ('light' | 'dark' | 'hc'; custom counts as light). */
  AuroraDocs.prototype.themeName = function () {
    var c = this.root && this.root.classList;
    if (!c) return 'light';
    if (c.contains('aurora-theme-hc')) return 'hc';
    if (c.contains('aurora-theme-dark')) return 'dark';
    return 'light';
  };

  /** Register a plugin once; every instance can then use it by name. */
  AuroraDocs.registerPlugin = function (plugin) {
    if (!plugin || !plugin.name || typeof plugin.init !== 'function') {
      throw new Error('AuroraDocs.registerPlugin: a plugin needs name and init()');
    }
    pluginRegistry[plugin.name] = plugin;
    return plugin;
  };
  AuroraDocs.getPlugin = function (name) { return pluginRegistry[name] || null; };

  /* ---------- live editors ---------- */

  // Host element -> editor. create() reads this so a second call never builds a second editor over
  // an existing one (whose toolbar would be swallowed as document content), and get() lets a page
  // reach an editor after create() has resolved with only the first one.
  var editorsByHost = typeof WeakMap === 'function' ? new WeakMap() : null;
  var liveEditors = typeof Set === 'function' ? new Set() : null;
  var lazyTargets = typeof Map === 'function' ? new Map() : null;
  var lazyObserver = null;

  function registerEditor(editor) {
    if (editorsByHost) {
      editorsByHost.set(editor._hostEl, editor);
      if (editor.container !== editor._hostEl) editorsByHost.set(editor.container, editor);
    }
    if (liveEditors) liveEditors.add(editor);
  }

  function unregisterEditor(editor) {
    if (editorsByHost) {
      if (editorsByHost.get(editor._hostEl) === editor) editorsByHost.delete(editor._hostEl);
      if (editorsByHost.get(editor.container) === editor) editorsByHost.delete(editor.container);
    }
    if (liveEditors) liveEditors.delete(editor);
  }

  function editorFor(target) {
    // get() with no argument is the editor built most recently, which is what a page that builds
    // editors one at a time usually means by "the current one".
    if (target === null || target === undefined) {
      return liveEditors && liveEditors.size ? Array.from(liveEditors).pop() : null;
    }
    if (typeof target === 'string') target = firstMatch(target, 'AuroraDocs.get');
    if (!target || target.nodeType !== 1) return null;
    return (editorsByHost && editorsByHost.get(target)) || null;
  }

  /**
   * The first element a selector names, warning once when it names several.
   *
   * The constructor and get() build or find one editor, so a class selector silently mounting only
   * its first match is a page-length bug that looks like a working page. create() and createAll()
   * take every match, and the warning says so.
   */
  var warnedMulti = Object.create(null);
  function firstMatch(selector, api) {
    var found = document.querySelectorAll(selector);
    if (found.length > 1 && !warnedMulti[api + ' ' + selector]) {
      warnedMulti[api + ' ' + selector] = true;
      var host = found[0];
      console.warn('AuroraDocs: "' + selector + '" matches ' + found.length + ' elements, and ' + api
        + ' uses only the first (<' + host.nodeName.toLowerCase() + (host.id ? '#' + host.id : '') + '>). '
        + 'Use AuroraDocs.create() or AuroraDocs.createAll() to mount every match.');
    }
    return found[0] || null;
  }

  /**
   * A stable name for a host with no id: its tag names and positions from <body> down.
   *
   * Draft storage keys off it, so a class of containers keeps its drafts across a reload even
   * though the instance counter starts again at 1 and creation order may differ.
   */
  function hostPathKey(host) {
    var parts = [];
    var node = host;
    while (node && node.nodeType === 1 && parts.length < 40) {
      var index = 1;
      for (var sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) {
        if (sib.nodeName === node.nodeName) index++;
      }
      parts.unshift(node.nodeName.toLowerCase() + ':nth-of-type(' + index + ')');
      if (node === document.body || node === document.documentElement) break;
      node = node.parentNode;
    }
    return parts.length ? parts.join('>') : '';
  }

  function forgetLazy(editor) {
    if (lazyTargets && lazyTargets.get(editor._hostEl) === editor) {
      lazyTargets.delete(editor._hostEl);
      if (lazyObserver) lazyObserver.unobserve(editor._hostEl);
    }
  }

  // Build an editor the first time it is about to enter the viewport. create() only defers the
  // editors after the first, so its promise always has an editor to carry.
  function observeEditor(editor) {
    if (!lazyTargets || typeof IntersectionObserver !== 'function') {
      editor.init();
      return;
    }
    if (!lazyObserver) {
      lazyObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var pending = lazyTargets.get(entry.target);
          if (!pending) return;
          lazyTargets.delete(entry.target);
          lazyObserver.unobserve(entry.target);
          pending.init().catch(function (err) {
            console.error('AuroraDocs: could not initialise a deferred editor (' + (err && err.message) + ')');
          });
        });
      }, { rootMargin: '200px' });
    }
    lazyTargets.set(editor._hostEl, editor);
    lazyObserver.observe(editor._hostEl);
  }

  /**
   * The elements a create() target names: every match of a selector, or the elements in a list.
   *
   * Strings inside a list are selectors too, so `['#a', '.editors']` works. An element named twice
   * still gets one editor, and a target that names none is the same error the constructor raises.
   * A host inside another host is skipped: the outer editor's build moves its content into the
   * outer document, so a nested editor cannot work; the page is told which element was skipped.
   */
  var warnedReuse = typeof WeakSet === 'function' ? new WeakSet() : null;

  /** Tells a page once that options were passed for a host that already has an editor. */
  function warnReuse(host) {
    if (!warnedReuse || warnedReuse.has(host)) return;
    warnedReuse.add(host);
    console.warn('AuroraDocs.create: <' + host.nodeName.toLowerCase() +
      (host.id ? '#' + host.id : '') + '> already has an editor, so the options passed now are ignored. '
      + 'Configure the editor when it is created, or destroy() it first.');
  }

  // A host skipped for sitting inside another host is a fact about the page, not an event: a second
  // create() call over the same selector should not repeat it. firstMatch() and warnReuse() warn
  // once for the same reason.
  var warnedNested = typeof WeakSet === 'function' ? new WeakSet() : null;

  /** Tells a page once that a matched host sits inside another one. */
  function warnNested(host) {
    if (!warnedNested || warnedNested.has(host)) return;
    warnedNested.add(host);
    console.warn('AuroraDocs.create: <' + host.nodeName.toLowerCase() +
      (host.id ? '#' + host.id : '') + '> is inside another editor host and was skipped.');
  }

  function createHosts(target) {
    var hosts = [];
    (function add(item) {
      if (typeof item === 'string') {
        var found = document.querySelectorAll(item);
        if (!found.length) throw new Error('AuroraDocs: container element not found');
        Array.prototype.forEach.call(found, add);
      } else if (item && item.nodeType === 1) {
        if (hosts.indexOf(item) < 0) hosts.push(item);
      } else if (item && typeof item.length === 'number' && !item.nodeName) {
        Array.prototype.forEach.call(item, add);   // arrays, NodeLists and HTMLCollections
      } else {
        throw new Error('AuroraDocs: container element not found');
      }
    })(target);
    if (!hosts.length) throw new Error('AuroraDocs: container element not found');
    var outer = hosts.filter(function (host) {
      var nested = hosts.some(function (other) {
        return other !== host && other.contains(host);
      });
      if (nested) warnNested(host);
      return !nested;
    });
    if (!outer.length) throw new Error('AuroraDocs: container element not found');
    return outer;
  }

  /** The options for one host: the same object for all, an array by position, or a function. */
  function optionsFor(host, index, options) {
    if (typeof options === 'function') return options(host, index);
    if (Array.isArray(options)) return options[index];
    return options;
  }

  /**
   * Create and initialise an editor for every element the target names. Returns a Promise of the
   * first editor.
   *
   * `target` is a selector, an element, or an array or NodeList of elements. Every element a
   * selector matches, and every element in a list, gets its own editor, built in document order.
   * Elements that already have an editor are reused, never initialised twice; options passed for a
   * reused element are ignored, and create() warns once so the page can see why. `options` may be
   * one object for all of them, an array by position, or a function `(element, index)`.
   * With `initOnVisible`, the editors after the first are built when they scroll into view.
   * The promise carries the first editor: the return type stays one editor, so a page that needs
   * every instance reads them with AuroraDocs.get(element) or AuroraDocs.instances().
   */
  AuroraDocs.create = function (target, options) {
    return mount(target, options).then(function (editors) { return editors[0]; });
  };

  /**
   * Like create(), but resolves with every editor the call mounted or reused, in document order.
   *
   * The array is this call's editors only: it may hold editors built now and editors that were
   * already on those elements, so it is never a page-wide list. Use AuroraDocs.instances() for
   * every editor on the page, or create() when only the first one is wanted.
   */
  AuroraDocs.createAll = function (target, options) {
    return mount(target, options);
  };

  /** Builds or reuses one editor per host, initialises them, and resolves with the array. */
  function mount(target, options) {
    var hosts = createHosts(target);
    var created = [];
    var createdIds = Object.create(null);
    var editors = hosts.map(function (host, index) {
      var existing = editorFor(host);
      if (existing) {
        if (options !== undefined && options !== null) warnReuse(host);
        return existing;
      }
      var editor = new AuroraDocs(host, optionsFor(host, index, options));
      created.push(editor);
      createdIds[editor.uid] = true;
      return editor;
    });
    var eager = [];
    editors.forEach(function (editor, index) {
      // The first editor is always built now: the promise needs something to carry. The set is
      // keyed by uid so a page with many hosts does not scan the created list per editor.
      if (index > 0 && createdIds[editor.uid] && editor.options.initOnVisible) observeEditor(editor);
      else eager.push(editor);
    });
    return Promise.all(eager.map(function (editor) { return editor.init(); })).then(function () {
      return editors;
    }).catch(function (err) {
      // A failed create() leaves nothing behind: no half-built editors, no stale handles.
      created.forEach(function (editor) {
        try { editor.destroy(); } catch (ignored) {}
        unregisterEditor(editor);
      });
      throw err;
    });
  }

  /**
   * The editor mounted on an element (or on the first match of a selector), or null.
   *
   * This is how a page reaches the editors create() built beyond the first one.
   */
  AuroraDocs.get = function (target) { return editorFor(target); };

  /** Every editor still mounted on the page, in creation order. */
  AuroraDocs.instances = function () {
    return liveEditors ? Array.from(liveEditors) : [];
  };

  /** Destroys every mounted editor and returns how many there were. */
  AuroraDocs.destroyAll = function () {
    var all = AuroraDocs.instances();
    all.forEach(function (editor) { try { editor.destroy(); } catch (ignored) {} });
    return all.length;
  };

  /**
   * Renders stored HTML for reading: sanitised, styled, and without the editor.
   *
   *   AuroraDocs.render('#post', savedHtml);
   *   AuroraDocs.render(el, savedHtml, { className: 'prose', sanitize: { removeTags: ['iframe'] } });
   *
   * No icons, strings or plugins are loaded, so this works on a page that never creates an editor.
   * Returns the element it made. The target accepts a selector or an element.
   */
  AuroraDocs.render = function (target, html, options) {
    var o = options || {};
    var host = typeof target === 'string' ? document.querySelector(target) : target;
    if (!host) throw new Error('AuroraDocs.render: target not found');
    if (typeof AuroraDocs.sanitize !== 'function') throw new Error('AuroraDocs.render: load js/aurora-sanitize.js first');
    var el = document.createElement('div');
    el.className = 'aurora-render' + (o.className ? ' ' + o.className : '');
    if (o.id) el.id = o.id;
    el.setAttribute('data-aurora-render', '');
    AuroraDocs.setHTML(el, AuroraDocs.sanitize(html == null ? '' : String(html), o.sanitize));
    host.appendChild(el);
    return el;
  };

  /* ---------- lifecycle ---------- */

  AuroraDocs.prototype.init = function () {
    if (this._initPromise) return this._initPromise;
    var self = this;
    this._initPromise = Promise.all([this._loadStrings(), this._loadIcons(), this._loadExternalFonts()]).then(function () {
      if (self._destroyed) return self;   // a failed create() rolled this editor back mid-init
      self._build();              // builds everything; moves the container's content in
      self._registerCoreCommands();
      if (typeof self._registerExtraCommands === 'function') self._registerExtraCommands();
      if (typeof self._registerTableCommands === 'function') self._registerTableCommands();
      if (typeof self._loadPersistedUI === 'function') self._loadPersistedUI();
      if (typeof self._startAutosave === 'function') self._startAutosave();
      if (typeof self._startDrafts === 'function') self._startDrafts();
      self._bindEvents();
      self._renderToolbar();
      // Plugins and the built-in tools add commands and flip features while _ready is still false, so
      // none of that re-renders. Rendering the bar again after them is only needed when a command
      // actually appeared: an editor with no plugins used to build the whole bar twice for nothing.
      var commandsBeforePlugins = self.commands.size;
      self._initPlugins();
      // Counted here, not after the built-ins: those always add commands (search), and a count taken
      // later would ask for the second render on every editor.
      var commandsAfterPlugins = self.commands.size;
      // Built-in tools run after plugins: a plugin may add the content they act on (snippets,
      // templates), and their commands still exist before _ready is set.
      if (typeof self._initSearch === 'function') self._initSearch();
      if (typeof self._initWordCount === 'function') self._initWordCount();
      if (typeof self._initImageResize === 'function') self._initImageResize();
      if (typeof self._initImageSlots === 'function') self._initImageSlots();
      if (typeof self._initAltPrompt === 'function') self._initAltPrompt();
      if (self.options.lazyPlugins && self.options.lazyPlugins.length) {
        self.loadPlugins(self.options.lazyPlugins).catch(function (err) {
          console.warn('AuroraDocs: lazy plugin load failed: ' + (err && err.message));
        });
      }
      // An explicit toolbar layout owns the bar, so grouped menus would hide its commands.
      if (self.options.toolbarMenus && !self._ribbonOn() && !self._toolbarGroups()) self._groupToolbar();
      // Plugins add commands during init, before _ready is set, so addCommand did not re-render
      // the toolbar. Render it once more so their buttons appear.
      if (commandsAfterPlugins !== commandsBeforePlugins) self._renderToolbar();
      self._ready = true;
      if (self.options.locked) self.setLocked(true);   // a locked editor starts locked, before onReady
      self.emit('ready', self);
      if (typeof self.options.onReady === 'function') self.options.onReady.call(self, self);
      return self;
    });
    // ready() may be called before init(): a rejected init has to settle that promise too, or it
    // waits for a build that will never happen.
    if (this._readyResolve) this._initPromise.then(this._readyResolve, this._readyResolve);
    return this._initPromise;
  };

  /**
   * Resolves once the editor is built, or at once when it already is.
   *
   * createAll() settles when its eager editors are built, so with `initOnVisible` the editors after
   * the first are still unbuilt at that moment. This is how a page waits for one of those before
   * reading its `root` or setting content. An editor destroyed before it was ever built resolves
   * too: there is nothing left to wait for.
   */
  AuroraDocs.prototype.ready = function () {
    var self = this;
    if (this._readyPromise) return this._readyPromise;
    if (this._ready || this._destroyed) return Promise.resolve(this);
    this._readyPromise = new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        self.off('ready', finish);
        self.off('destroy', finish);
        resolve(self);
      }
      self._readyResolve = finish;
      self.on('ready', finish);
      self.on('destroy', finish);
      // A rejected init() is a third settled state: the editor will never build, so a waiter must
      // not hang. The mount() rollback destroys it as well, which finishes the same way.
      if (self._initPromise) self._initPromise.then(finish, finish);
    });
    return this._readyPromise;
  };

  /** Removes the editor. Returns the document HTML; destroy({ restore: true }) puts it back in the container. */
  AuroraDocs.prototype.destroy = function (options) {
    if (this._destroyed) return null;
    forgetLazy(this);
    if (!this.root) {              // created but never built: nothing to remove
      this._destroyed = true;
      // Listeners still hear it: a ready() waiting on an editor that will never be built would
      // otherwise wait forever, and this is the only signal such an editor produces.
      this.emit('destroy', this);
      unregisterEditor(this);
      return null;
    }
    var html = this.getHTML();
    this._destroyed = true;
    this.emit('destroy', this);
    var self = this;
    Object.keys(this.plugins).forEach(function (name) {
      var p = self.plugins[name];
      if (p && typeof p.destroy === 'function') p.destroy.call(self);
    });
    // The registry and the per-instance APIs outlive the DOM: clear them so a destroyed editor
    // keeps no plugin state, and a later instance cannot see a stale command.
    this.plugins = {};
    this._pluginApi = Object.create(null);
    this._pluginCommands = Object.create(null);
    this.closeModals();
    this._closePopover();
    this._closeContextMenu();
    document.removeEventListener('selectionchange', this._onSelectionChange);
    if (this._pageThemeObserver) { this._pageThemeObserver.disconnect(); this._pageThemeObserver = null; }
    // The resize listener is on window and the notice/history timers outlive the root element,
    // so both have to be released here or a destroyed editor keeps running in the page.
    if (this._resizeHandler) { window.removeEventListener('resize', this._resizeHandler); this._resizeHandler = null; }
    if (this._ribbonResizeObs) { this._ribbonResizeObs.disconnect(); this._ribbonResizeObs = null; }
    if (this._ribbonLayoutFrame) { cancelAnimationFrame(this._ribbonLayoutFrame); this._ribbonLayoutFrame = null; }
    clearTimeout(this._notifyTimer);
    clearTimeout(this._dirtyTimer);
    if (this._sourceAdapter && this._sourceAdapter.destroy) this._sourceAdapter.destroy();
    if (this._form) {
      if (this._formClick) this._form.removeEventListener('click', this._formClick, true);
      if (this._formSubmit) this._form.removeEventListener('submit', this._formSubmit, true);
      if (this._formReset) this._form.removeEventListener('reset', this._formReset);
      this._form = null;
    }
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (!this._mountTextarea && this._dataTextarea) {
      // A textarea from inside the mount target goes back to its form with the current document.
      // A restore keeps it hidden under the rendered document; a plain destroy shows it again.
      this._dataTextarea.value = html;
      if (!(options && options.restore)) {
        this._dataTextarea.hidden = !!this._taHidden;
        if (this._taDisplay) this._dataTextarea.style.display = this._taDisplay;
        else this._dataTextarea.style.removeProperty('display');
      }
    }
    if (this._mountTextarea) {
      // The textarea is the page's data field: give it back, visible and holding the current
      // document, in the place the editor occupied.
      var ta = this._mountTextarea;
      ta.value = html;
      ta.hidden = false;
      if (this._taDisplay) ta.style.display = this._taDisplay; else ta.style.removeProperty('display');
      if (this.container && this.container.parentNode) this.container.parentNode.replaceChild(ta, this.container);
      this.container = ta;
    } else if (options && options.restore && this.container) {
      // Put the document back where the editor was, but keep the form controls that lived there:
      // they are the page's fields, not part of the document being edited.
      var kept = (this._keptFields || []).filter(function (el) { return el.parentNode === self.container; });
      kept.forEach(function (el) { self.container.removeChild(el); });
      this.container.innerHTML = html;
      kept.forEach(function (el) { self.container.appendChild(el); });
      this.container.classList.remove('aurora-host');
    }
    this._listeners = Object.create(null);
    this.commands.clear();
    unregisterEditor(this);
    return html;
  };

  // One fetch and parse per language file for the whole page, keyed by langPath + lang. Every editor
  // that asks for the same file shares the request; the per-instance options.strings and the plugin
  // strings are applied afterwards, so an editor still gets its own copy of the strings.
  var langFiles = Object.create(null);
  var warnedLang = Object.create(null);

  /** Forget loaded language files (and the once-per-URL warnings), so the next editor fetches again. */
  AuroraDocs.clearLanguageCache = function () {
    langFiles = Object.create(null);
    warnedLang = Object.create(null);
  };

  AuroraDocs.prototype._loadStrings = function () {
    var self = this;
    var lang = this.options.lang;
    var url = this.options.langPath + lang + '.json';
    // Keys the page chose explicitly: the language file and options.strings. Plugins register
    // their own English/German defaults later, and these have to win over them, so a
    // translation can live in the language file alone.
    var overrides = {};
    if (!langFiles[url]) {
      langFiles[url] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).catch(function (err) {
        // A failure is not memoised: the next editor retries, so a page that comes back online
        // still gets its translation instead of English for the rest of the session.
        delete langFiles[url];
        throw err;
      });
    }
    return langFiles[url].then(function (data) {
      self._strings = Object.assign({}, DEFAULT_STRINGS, data);
      overrides = Object.assign({}, data);
    }).catch(function (err) {
      if (!warnedLang[url]) {
        warnedLang[url] = true;      // one warning per file, however many editors are on the page
        console.warn('AuroraDocs: could not load ' + url + ' (' + err.message + '), using English.');
      }
      self._strings = Object.assign({}, DEFAULT_STRINGS);
    }).then(function () {
      if (isPlainObject(self.options.strings)) {
        Object.assign(self._strings, self.options.strings);
        Object.assign(overrides, self.options.strings);
      }
      self._langOverrides = overrides;
    });
  };

  /* ---------- external fonts (Google Fonts or self-hosted) ---------- */

  // Stylesheets already added to the page, by URL, so a font is never loaded twice.
  var fontSheets = {};

  /** Loads one font stylesheet once. Resolves true when it loaded, false when it failed. */
  function loadFontSheet(href) {
    if (fontSheets[href]) return fontSheets[href];
    fontSheets[href] = new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = function () { resolve(true); };
      link.onerror = function () { resolve(false); };
      document.head.appendChild(link);
    });
    return fontSheets[href];
  }

  /** Adds a font to the menu from its name, family and stylesheet. Public so plugins can add fonts too. */
  AuroraDocs.prototype.addFont = function (font) {
    // Returns a Promise in every case, so a bad entry is a rejection the caller can handle.
    if (!font || !font.name || !font.family) return Promise.reject(new Error('addFont needs name and family'));
    var list = this.options.fonts = (this.options.fonts || []).slice();
    var existing = list.findIndex(function (f) { return f.name === font.name; });
    var entry = { name: font.name, family: font.family, href: font.href || null };
    if (existing >= 0) list[existing] = entry; else list.push(entry);
    if (entry.href) return loadFontSheet(entry.href).then(function () { return entry; });
    return Promise.resolve(entry);
  };

  /** Loads the fonts listed in the externalFonts option, then adds them to the font menu. */
  AuroraDocs.prototype._loadExternalFonts = function () {
    var self = this;
    var list = this.options.externalFonts || [];
    return Promise.all(list.map(function (font) {
      return self.addFont(font).catch(function () {
        // A bad entry is skipped; the editor still starts.
        return null;
      });
    }));
  };

  AuroraDocs.prototype._loadIcons = function () {
    var self = this;
    var jobs = ICON_NAMES.map(function (name) {
      var src = self.options.icons[name] || (self.options.iconPath + name + '.svg');
      if (/^\s*<svg/i.test(src)) { self._icons[name] = src; return Promise.resolve(); }
      if (iconCache[src] !== undefined) { self._icons[name] = iconCache[src]; return Promise.resolve(); }
      return fetch(src).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      }).then(function (text) {
        iconCache[src] = text;
        self._icons[name] = text;
      }).catch(function () {
        // Missing or blocked icon: the button falls back to its text label.
        iconCache[src] = null;
        self._icons[name] = null;
      });
    });
    return Promise.all(jobs);
  };

  /** Builds the whole editor, moves the container's content into the editing area, then clears the container. */
  AuroraDocs.prototype._build = function () {
    if (this._modalBuildersInit) this._modalBuildersInit();
    var o = this.options;
    // A textarea is the page's data field when it is the target, when it sits inside the mount
    // target (a CMS template often wraps it), or when it is beside the editor in the same form.
    // It seeds the editor from its value and stays hidden; its markup is never content.
    var wantedField = (o.save || {}).field || 'content';
    // Prefer the field the form names; a form with one unclaimed textarea is using it for the
    // document even when its name differs from save.field (the save path then mirrors into it).
    var pickArea = function (list) {
      var only = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].closest('.aurora-host')) continue;
        if (list[i].name === wantedField) return list[i];
        if (only === null) only = list[i]; else only = false;
      }
      return only || null;
    };
    // Mounting on the <form> itself must not turn its labels, buttons and hidden fields into
    // document content: put the editor where the form's data textarea is and leave the form whole.
    if (this.container.nodeName === 'FORM') {
      var formField = pickArea(this.container.querySelectorAll('textarea'));
      if (formField) {
        var formHost = document.createElement('div');
        this._taHidden = formField.hidden;
        this._taDisplay = formField.style.display;
        formField.hidden = true;
        formField.style.display = 'none';
        formField.parentNode.insertBefore(formHost, formField);
        formHost.appendChild(formField);
        this._mountTextarea = formField;
        this.container = formHost;
      }
    }
    var dataArea = this._mountTextarea;
    var formArea = false;
    if (!dataArea && this.container.querySelectorAll) {
      dataArea = pickArea(this.container.querySelectorAll('textarea'));
    }
    if (!dataArea && this.container.closest) {
      var ownForm = this.container.closest('form');
      dataArea = pickArea(ownForm ? ownForm.querySelectorAll('textarea') : []);
      formArea = !!dataArea;
    }
    this._dataTextarea = dataArea;
    if (dataArea && !this._mountTextarea) {
      this._taHidden = dataArea.hidden;
      this._taDisplay = dataArea.style.display;
      dataArea.hidden = true;
      dataArea.style.display = 'none';
    }
    // An empty field beside the editor does not erase content already in the mount target;
    // on reload it is the non-empty saved value that seeds the editor.
    var original = o.initialContent !== null ? String(o.initialContent)
      : this._mountTextarea ? this._mountTextarea.value
      : formArea && !String(dataArea.value).trim() ? this.container.innerHTML
      : dataArea ? dataArea.value
      : this.container.innerHTML;
    var placement = ['top', 'bottom', 'left', 'right'].indexOf(o.placement) >= 0 ? o.placement : 'top';
    var self = this;

    this.root = make('div', {
      class: 'aurora aurora-tb-' + placement + ' aurora-theme-' + (o.theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(o.theme)),
      id: this.ns,
      'data-aurora-instance': this.uid
    });
    // A page with several editors needs to tell them apart: name this editor's group from the
    // option, or from the container's own aria-label / aria-labelledby.
    var labelHost = this._hostEl || this.container;
    var hostLabel = (labelHost.getAttribute && labelHost.getAttribute('aria-label')) || '';
    var hostLabelId = (labelHost.getAttribute && labelHost.getAttribute('aria-labelledby')) || '';
    var editorLabel = o.label || hostLabel;
    if (editorLabel) {
      this.root.setAttribute('role', 'group');
      this.root.setAttribute('aria-label', editorLabel);
    } else if (hostLabelId) {
      this.root.setAttribute('role', 'group');
      this.root.setAttribute('aria-labelledby', hostLabelId);
    }
    if (o.theme === 'auto') this._watchPageTheme();
    var styleVars = { '--aurora-min-height': o.minHeight, '--aurora-max-height': o.maxHeight };
    if (o.maxHeight === null) delete styleVars['--aurora-max-height'];
    Object.keys(styleVars).forEach(function (k) { if (styleVars[k]) self.root.style.setProperty(k, styleVars[k]); });
    if (isPlainObject(o.styles)) {
      Object.keys(o.styles).forEach(function (k) { self.root.style.setProperty(k, o.styles[k]); });
    }

    this.main = make('div', { class: 'aurora-main' });
    this.toolbar = make('div', { class: 'aurora-toolbar', role: 'toolbar', 'aria-label': this.t('toolbar') });
    if (o.autoHideToolbar) this._setupAutoHide();
    // A collapsed side toolbar sits in a narrow rail; the full toolbar opens from it as a panel over the page.
    var sideCollapsed = (placement === 'left' || placement === 'right') && o.sideToolbar === 'collapsed';
    this._sideCollapsed = sideCollapsed;
    if (sideCollapsed) this._setupCollapsedSide();
    this.body = make('div', { class: 'aurora-body' });
    this.editable = make('div', {
      class: 'aurora-editable', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true',
      'aria-label': this.t('editorArea'), 'data-placeholder': o.placeholder, spellcheck: 'true'
    });
    this.sourceArea = make('textarea', {
      class: 'aurora-codeview', hidden: true, spellcheck: 'false', 'aria-label': this.t('code'), wrap: 'off'
    });
    this.cmHost = make('div', { class: 'aurora-cm-host', hidden: true });
    this.colorInput = make('input', { type: 'color', style: { position: 'absolute', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' }, tabindex: '-1', 'aria-hidden': 'true' });
    this.statusLeft = make('output', { class: 'aurora-left', 'aria-live': 'polite' });
    this.statusDirty = make('span', { class: 'aurora-dirty' });
    this.statusExtra = make('span', { class: 'aurora-extra' });
    this.statusRight = make('output', { class: 'aurora-right' }, [this.statusDirty, this.statusExtra]);
    // A full-width slot above the notice cells. Plugins such as search use it so their bar can span
    // the whole status row without taking the room that notices need.
    this.statusWide = make('div', { class: 'aurora-wide', hidden: 'hidden' });
    this.status = make('footer', { class: 'aurora-status' }, [this.statusWide, this.statusLeft, this.statusRight]);

    this.body.appendChild(this.editable);
    this.body.appendChild(this.sourceArea);
    this.body.appendChild(this.cmHost);
    // Toolbar first for top/left, last for bottom/right.
    var toolbarFirst = placement === 'top' || placement === 'left';
    this.main.appendChild(toolbarFirst ? this.toolbar : this.body);
    this.main.appendChild(toolbarFirst ? this.body : this.toolbar);
    // A collapsed side toolbar keeps its rail on the toolbar's own side, in the layout.
    if (this._sideCollapsed && this.railButton) {
      this.main.insertBefore(this.railButton, toolbarFirst ? this.toolbar : this.body);
    }
    this.root.appendChild(this.main);
    this.root.appendChild(this.colorInput);
    this.root.appendChild(this.status);

    // Controls that sit in the container belong to the page's form, not to the document being
    // edited. The sanitiser drops them and the next step removes the rest of the container, which
    // would delete the hidden fields a form posts. Keep them, in place, in any save mode.
    var keptFields = [];
    // A hidden field is form state wherever it sits, including inside a wrapper element.
    Array.prototype.forEach.call(this.container.querySelectorAll('input[type="hidden"]'), function (el) {
      keptFields.push(el);
    });
    Array.prototype.forEach.call(this.container.children, function (el) {
      if (/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.nodeName) && keptFields.indexOf(el) < 0) keptFields.push(el);
    });
    this._keptFields = keptFields;
    // Editing area gets the original content, sanitised. Then the original is removed.
    this._setEditableHTML(original);
    this._savedHTML = this.getHTML();
    while (this.container.firstChild) this.container.removeChild(this.container.firstChild);
    this.container.appendChild(this.root);
    keptFields.forEach(function (el) { this.container.appendChild(el); }, this);
    this.container.classList.add('aurora-host');
    this._updateState();
    this._initialHTML = this.getHTML();
    this._bindForm();
  };

  /** Caches the enclosing form and keeps the document field ready for every submit path. */
  AuroraDocs.prototype._saveForm = function () {
    if (this._form && this._form.isConnected) return this._form;
    this._form = (this.root && this.root.closest && this.root.closest('form'))
      || (this.editable && this.editable.closest('form')) || null;
    return this._form;
  };

  AuroraDocs.prototype._bindForm = function () {
    var form = this._saveForm();
    if (!form) return;
    var self = this;
    // Remember which button submitted (a CMS may have "Save draft" and "Publish" side by side).
    this._formClick = function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button, input') : null;
      // The toolbar's own Save button is type=button and is not a submitter; requestSubmit()
      // throws for anything that is not a submit button in this form.
      var isSubmit = t && ((t.tagName === 'BUTTON' && t.type === 'submit')
        || (t.tagName === 'INPUT' && /^(submit|image)$/.test(t.type)));
      if (isSubmit && form.contains(t)) self._lastSubmitter = t;
    };
    // Any submit path (the toolbar, a button that was in the container, Enter, a script calling
    // form.requestSubmit()) writes the current document first, so a native post is never stale.
    this._formSubmit = function (e) {
      // Button mode always syncs. In any mode a textarea data field is the editor's storage, so a
      // native submit must carry the current document too.
      if (self._destroyed) return;
      if (self._saveVia() !== 'button' && !self._dataTextarea) return;
      try {
        self._syncSaveField(self.getHTML());
      } catch (err) {
        e.preventDefault();
      }
    };
    this._formReset = function () {
      if (!self._destroyed) self._resetFromForm();
    };
    form.addEventListener('click', this._formClick, true);
    // Capture: the page's own submit handler must see the current document in the field.
    form.addEventListener('submit', this._formSubmit, true);
    form.addEventListener('reset', this._formReset);
  };

  /** Writes the document into the form's named field, adding a hidden one only when it is needed. */
  AuroraDocs.prototype._syncSaveField = function (html) {
    var form = this._saveForm();
    if (!form) return null;
    var field = (this.options.save || {}).field || 'content';
    var found = form.elements ? form.elements.namedItem(field) : null;
    // A radio group answers with a RadioNodeList, not an element: only a text-carrying member can
    // hold the document, and adding a second field with the same name would post both values.
    if (found && !found.tagName && typeof found.length === 'number') {
      var list = Array.prototype.filter.call(found, function (el) {
        return el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(hidden|text|search)$/.test(el.type));
      });
      if (!list.length) {
        var clash = new Error(this.t('saveFieldClash'));
        this.notify(this.t('saveFailed') + ': ' + clash.message, 'error');
        throw clash;
      }
      found = list[0];
    }
    // One radio or checkbox with the field's name is not a group yet, but it still cannot hold
    // the document, and a hidden field beside it would post two values.
    if (found && found.tagName === 'INPUT' && /^(radio|checkbox)$/.test(found.type)) {
      var single = new Error(this.t('saveFieldClash'));
      this.notify(this.t('saveFailed') + ': ' + single.message, 'error');
      throw single;
    }
    var usable = found && (found.tagName === 'TEXTAREA'
      || (found.tagName === 'INPUT' && /^(hidden|text|search)$/.test(found.type)));
    if (!usable) {
      found = make('input', { type: 'hidden', name: field });
      form.appendChild(found);
    }
    found.value = html;
    // A textarea under another name is still the page's visible copy of the document: keep it in
    // step without dropping the field the server already reads.
    if (this._dataTextarea && this._dataTextarea !== found && this._dataTextarea.isConnected) {
      this._dataTextarea.value = html;
    }
    this._saveField = found;
    return found;
  };

  /** form.reset(): discard edits, put the content the editor started with back, and start clean. */
  AuroraDocs.prototype._resetFromForm = function () {
    this._setEditableHTML(this._initialHTML || '');
    // A textarea mount starts from the textarea's value; keep the field in step with what the
    // browser has just put back, including when initialContent overrode it.
    if (this._dataTextarea) this._syncSaveField(this._initialHTML || '');
    this._imgCount = this.editable.querySelectorAll('img').length;
    this._history = [this._contentHTML()];
    this._historyIndex = 0;
    this._savedHTML = this.getHTML();
    this._lastSubmitter = null;
    this._setDirty(false);
    if (typeof this._clearDraft === 'function') this._clearDraft();
    this.afterEdit();
  };

  // The four camelCase plugin names from before 1.0. A page that still uses one keeps working, but
  // the manifest's aliases are the source the loader reads; this copy covers a direct `plugins`
  // option, which never fetches the manifest.
  var LEGACY_PLUGIN_NAMES = {
    themeSelect: 'theme-select',
    codeLang: 'code-lang',
    cellStyle: 'cell-style',
    googleFonts: 'google-fonts'
  };

  AuroraDocs.prototype._initPlugins = function () {
    var self = this;
    var pluginOpts = this.options.pluginOptions || {};
    this.options.plugins.forEach(function (entry) {
      var wanted = typeof entry === 'string' ? entry : entry && entry.name;
      var resolved = typeof wanted === 'string' ? (LEGACY_PLUGIN_NAMES[wanted] || wanted) : wanted;
      if (resolved !== wanted) {
        console.warn('AuroraDocs: plugin "' + wanted + '" was renamed to "' + resolved + '"');
      }
      var plugin = typeof entry === 'string' ? pluginRegistry[resolved] : entry;
      if (!plugin) { console.warn('AuroraDocs: unknown plugin "' + wanted + '"'); return; }
      var name = plugin.name;
      if (self.plugins[name]) return;
      // A plugin ships en/de; another language uses its English defaults until the language
      // file translates the keys (which happens just below).
      var pluginStrings = plugin.strings && (plugin.strings[self.options.lang] || plugin.strings.en);
      if (pluginStrings) Object.assign(self._strings, pluginStrings);
      // A language file may translate plugin strings too; it wins over the plugin's defaults.
      if (self._langOverrides) Object.assign(self._strings, self._langOverrides);
      self.plugins[name] = plugin;
      // Commands a plugin registers are recorded here, so unloading it removes exactly those and
      // leaves the core commands (and another plugin's) alone.
      var known = Object.create(null);
      self.commands.forEach(function (cmd, key) { known[key] = true; });
      // Per-instance API: stored on this editor only, so instances never share state.
      var api = plugin.init.call(plugin, self, pluginOpts[name] || {});
      self._pluginApi[name] = api && typeof api === 'object' ? api : {};
      self._pluginCommands[name] = [];
      self.commands.forEach(function (cmd, key) {
        if (!known[key]) self._pluginCommands[name].push(key);
      });
    });
  };

  /* ---------- content ---------- */

  AuroraDocs.prototype._setEditableHTML = function (html) {
    var clean = this.sanitize(html || '');
    AuroraDocs.setHTML(this.editable, clean);
    this._normaliseRoot();
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /** Returns sanitised HTML. Pass pretty=true to indent it for code view. */
  AuroraDocs.prototype.getHTML = function (pretty) {
    if (this.mode === 'code') return this.sanitize(this._sourceGet());
    // Column-resize handles are editor chrome: strip them from a copy before saving.
    // The caret anchor that live inline conversion leaves after a converted element is editor chrome too.
    var html = this.sanitize(this._contentHTML()).replace(/\u200B/g, '');
    if (pretty) html = html.replace(/></g, '>\n<');
    return html;
  };

  AuroraDocs.prototype.setHTML = function (html) {
    this._pushHistory();
    if (this.mode === 'code') this._sourceSet(this.sanitize(html));
    else this._setEditableHTML(html);
    // Keep the picture count in step with replaced content, so the next edit still sweeps frames.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
    return this;
  };

  AuroraDocs.prototype.getText = function () {
    return this.mode === 'code' ? this.sanitize(this._sourceGet()).replace(/<[^>]+>/g, '') : this.editable.innerText;
  };

  AuroraDocs.prototype.getData = function (key) {
    return key === undefined ? Object.assign({}, this._data) : this._data[key];
  };
  AuroraDocs.prototype.setData = function (key, value) {
    this._data[key] = value;
    this.emit('data', { key: key, value: value });
    return this;
  };

  AuroraDocs.prototype.sanitize = function (html) { return AuroraDocs.sanitize(html, this.options.sanitize); };

  AuroraDocs.prototype.isDirty = function () { return this._dirty; };

  AuroraDocs.prototype.focus = function () {
    if (this.mode === 'code') { this._sourceFocus(); return this; }
    this.editable.focus({ preventScroll: true });
    return this;
  };

  /** 'ajax' (the default) posts to save.url; 'button' lets an enclosing form submit itself. */
  AuroraDocs.prototype._saveVia = function () {
    var cfg = this.options.save || {};
    return cfg.submitBy === 'button' || cfg.submitby === 'button' ? 'button' : 'ajax';
  };

  /** Save: POSTs to options.save.url if set, else calls options.save.onSave. */
  AuroraDocs.prototype.save = function (options) {
    var self = this;
    var html = this.getHTML();
    var cfg = this.options.save || {};
    function done() {
      if (self._setSaveState) self._setSaveState('saved');
      self._savedHTML = html;
      self._setDirty(false);
      if (typeof self._clearDraft === 'function') self._clearDraft();
      self.emit('save', { html: html });
      if (typeof cfg.onSave === 'function') cfg.onSave.call(self, html, self);
      if (typeof self.options.onSave === 'function') self.options.onSave.call(self, html, self);
      self.notify(self.t('saved'), 'ok');
      return html;
    }
    if (self._setSaveState) self._setSaveState('saving');
    if (this._saveVia() === 'button') {
      // A plain form post: write the sanitised HTML into the form's field and let the browser
      // submit it, so a server-rendered page needs no endpoint of its own.
      var form = this._saveForm();
      if (!form) {
        var missing = new Error(this.t('saveNoForm'));
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + missing.message, 'error');
        return Promise.reject(missing);
      }
      // Constraint validation runs before the submit event. report it, and stay dirty: calling
      // done() here used to claim "Saved" for a post the browser never sent.
      var invalid = form.checkValidity && !form.checkValidity() ? form.querySelector(':invalid') : null;
      if (invalid) {
        var bad = new Error(invalid.validationMessage || this.t('saveInvalid'));
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + bad.message, 'error');
        if (typeof invalid.focus === 'function') invalid.focus();
        return Promise.reject(bad);
      }
      try {
        this._syncSaveField(html);
      } catch (fieldError) {
        if (self._setSaveState) self._setSaveState('error');
        return Promise.reject(fieldError);
      }
      var submitter = (options && options.submitter) || this._lastSubmitter;
      var validSubmitter = submitter && submitter.form === form
        && ((submitter.tagName === 'BUTTON' && submitter.type === 'submit')
          || (submitter.tagName === 'INPUT' && /^(submit|image)$/.test(submitter.type)));
      if (!validSubmitter) submitter = null;
      // requestSubmit runs the form's own submit handlers and validation; submit() is the fallback.
      try {
        if (typeof form.requestSubmit === 'function') {
          if (submitter) form.requestSubmit(submitter);
          else form.requestSubmit();
        } else {
          HTMLFormElement.prototype.submit.call(form);
        }
      } catch (submitError) {
        if (self._setSaveState) self._setSaveState('error');
        this.notify(this.t('saveFailed') + ': ' + submitError.message, 'error');
        return Promise.reject(submitError);
      }
      return Promise.resolve(done());
    }
    if (cfg.url) {
      var body = new FormData();
      body.append(cfg.field || 'content', html);
      body.append('id', this.options.id);
      return fetch(cfg.url, { method: cfg.method || 'POST', body: body, credentials: 'same-origin' })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return done();
        }).catch(function (err) {
          if (self._setSaveState) self._setSaveState('error');
          self.notify(self.t('saveFailed') + ': ' + err.message, 'error');
          throw err;
        });
    }
    return Promise.resolve(done());
  };

  AuroraDocs.prototype.undo = function () {
    this._pushHistory();
    if (this._historyIndex > 0) {
      this._historyIndex--;
      this._applySnapshot(this._history[this._historyIndex]);
    }
    this.afterEdit();
  };
  AuroraDocs.prototype.redo = function () {
    if (this._historyIndex < this._history.length - 1) {
      this._historyIndex++;
      this._applySnapshot(this._history[this._historyIndex]);
      this.afterEdit();
    }
  };

  /** The editable's HTML without editor chrome (column-resize handles), as it is saved. */
  AuroraDocs.prototype._contentHTML = function () {
    var copy = this.editable.cloneNode(true);
    copy.querySelectorAll('.aurora-col-handle').forEach(function (h) { h.remove(); });
    // Editor UI (for example the alt-text prompts) is marked with data-aurora-ui and never saved.
    copy.querySelectorAll('[data-aurora-ui]').forEach(function (n) { n.remove(); });
    return copy.innerHTML;
  };

  AuroraDocs.prototype._pushHistory = function () {
    if (this.mode !== 'wysiwyg') return;
    var current = this._contentHTML();
    if (this._history[this._historyIndex] === current) return;
    this._history.splice(this._historyIndex + 1);
    this._history.push(current);
    if (this._history.length > this.options.history) this._history.shift();
    this._historyIndex = this._history.length - 1;
  };
  AuroraDocs.prototype._applySnapshot = function (html) {
    AuroraDocs.setHTML(this.editable, html);
    this._imgCount = this.editable.querySelectorAll('img').length;
    // Restored content has no handles yet: rebuild them for the restored tables.
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /* ---------- state, events and plugin-facing API ---------- */

  AuroraDocs.prototype.on = function (evt, fn) {
    (this._listeners[evt] = this._listeners[evt] || []).push(fn);
    return this;
  };
  AuroraDocs.prototype.off = function (evt, fn) {
    var list = this._listeners[evt];
    if (list) this._listeners[evt] = list.filter(function (f) { return f !== fn; });
    return this;
  };
  AuroraDocs.prototype.emit = function (evt, data) {
    var list = (this._listeners[evt] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { if (list[i].call(this, data, this) === false) return false; }
      catch (err) { console.error('AuroraDocs listener "' + evt + '" failed:', err); }
    }
    return true;
  };

  AuroraDocs.prototype.t = function (key, vars) {
    var s = this._strings[key] !== undefined ? this._strings[key] : (DEFAULT_STRINGS[key] || key);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  };

  /** Watches data-theme on <body> so a theme: 'auto' editor follows the page live. */
  AuroraDocs.prototype._watchPageTheme = function () {
    if (this._pageThemeObserver || !global.MutationObserver || !global.document || !global.document.body) return;
    var self = this;
    this._pageThemeObserver = new global.MutationObserver(function () {
      // Only while the editor still follows the page; setTheme(<name>) opts out.
      if (self.options.theme === 'auto') self.setTheme('auto');
    });
    this._pageThemeObserver.observe(global.document.body, { attributes: true, attributeFilter: ['data-theme'] });
  };

  AuroraDocs.prototype.setTheme = function (theme, styles) {
    var resolved = theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(theme);
    this.options.theme = theme;
    this.root.classList.remove('aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-theme-custom');
    this.root.classList.add('aurora-theme-' + resolved);
    if (theme === 'auto') this._watchPageTheme();
    if (isPlainObject(styles)) {
      Object.keys(styles).forEach(function (k) { this.root.style.setProperty(k, styles[k]); }, this);
    }
    if (this._saveUIState) this._saveUIState();
    return this;
  };

  AuroraDocs.prototype.setMode = function (mode) {
    if (mode === this.mode) return this;
    var self = this;
    if (mode === 'code') {
      var html = this.getHTML(true);
      return this._ensureSource().then(function () {
        self.mode = 'code';
        self.editable.hidden = true;
        self._sourceShow(true);
        self._sourceSet(html);
        self.root.classList.add('aurora-is-code');
        self._updateState();
        if (self._updateToolbarMode) self._updateToolbarMode();
        self.emit('modechange', 'code');
        self._sourceFocus();
        return self;
      });
    }
    var source = this._sourceGet();
    this._sourceShow(false);
    this.mode = 'wysiwyg';
    this.editable.hidden = false;
    this._setEditableHTML(source);
    this.root.classList.remove('aurora-is-code');
    this.afterEdit();
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('modechange', 'wysiwyg');
    return Promise.resolve(this);
  };

  /** Insert sanitised HTML at the caret (or into the source in code view). */
  AuroraDocs.prototype.insertHTML = function (html) {
    if (this.mode === 'code') { this._sourceReplaceSelection(html); this.afterEdit(); return; }
    var tpl = make('template');
    AuroraDocs.setHTML(tpl, this.sanitize(html));
    this.insertNode(tpl.content);
  };

  /** Insert a DOM node or DocumentFragment at the caret. Blocks go after the current block. */
  AuroraDocs.prototype.insertNode = function (node) {
    var range = this._ensureRange();
    if (!range) return;
    this._pushHistory();
    var isBlock = node.nodeType === 1 && /^(TABLE|FIGURE|UL|OL|BLOCKQUOTE|PRE|DIV|P|H[1-6])$/.test(node.nodeName);
    if (node.nodeType === 11) isBlock = node.firstChild && node.firstChild.nodeType === 1 && isBlockTag(node.firstChild.nodeName);
    if (isBlock) {
      this._insertBlock(node);
    } else {
      // Take the caret anchor BEFORE inserting: inserting a DocumentFragment empties it,
      // so afterwards its lastChild is gone and setStartAfter() would throw.
      var anchor = node.nodeType === 11 ? node.lastChild : node;
      range.deleteContents();
      range.insertNode(node);
      var sel = window.getSelection();
      var r = document.createRange();
      if (anchor && anchor.parentNode) r.setStartAfter(anchor);
      else r.setStart(range.endContainer, range.endOffset);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
      this._savedRange = r.cloneRange();
    }
    // A pasted or dropped picture changes the count without an input event; record it so a later
    // deletion is still detected by the sweep guard.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
  };

  /** Adds a toolbar command, or a context menu hook, from a plugin. */
  AuroraDocs.prototype.addCommand = function (def) {
    if (!def || !def.name) throw new Error('addCommand needs a name');
    var cmd = Object.assign({ group: 'plugin', type: 'button' }, def);
    this.commands.set(cmd.name, cmd);
    if (this._ready) this._renderToolbar();
    return cmd;
  };
  AuroraDocs.prototype.addButton = AuroraDocs.prototype.addCommand;

  AuroraDocs.prototype.removeCommand = function (name) {
    this.commands.delete(name);
    if (this._ready) this._renderToolbar();
  };

  AuroraDocs.prototype.hasCommand = function (name) { return this.commands.has(name) && this.features[name] !== false; };

  /** Turns a feature on or off at runtime (toolbar button and shortcut). */
  AuroraDocs.prototype.setFeature = function (name, enabled) {
    this.features[name] = !!enabled;
    // Built-in tools call this while they initialise, before the bar exists in its final form; the
    // render at the end of init already reflects the change.
    if (this._ready) this._renderToolbar();
    return this;
  };

  AuroraDocs.prototype.registerShortcut = function (combo, fn) {
    this._extraKeys.push({ combo: normaliseCombo(combo), fn: fn });
  };

  AuroraDocs.prototype.addPasteHandler = function (fn) { this._pasteHandlers.push(fn); };

  /** Writes into the left notification slot, or the right slot (after the dirty indicator). */
  AuroraDocs.prototype.setStatus = function (side, content) {
    if (side === 'wide') {
      this.statusWide.textContent = '';
      this.statusWide.hidden = content === null || content === undefined;
      if (typeof content === 'string') this.statusWide.textContent = content;
      else if (content) this.statusWide.appendChild(content);
      return;
    }
    var out = side === 'right' ? this.statusExtra : this.statusLeft;
    out.textContent = '';
    if (content === null || content === undefined) return;
    if (typeof content === 'string') out.textContent = content;
    else out.appendChild(content);
  };

  /** Lock the left slot (e.g. for the search bar). While locked, notify() messages are not shown. */
  AuroraDocs.prototype.lockStatus = function (owner) { this._statusLock = owner || null; };

  /** Shows a message in the left status slot. type: 'info' | 'ok' | 'error'. */
  AuroraDocs.prototype.notify = function (message, type, timeout) {
    var self = this;
    if (this._statusLock) { return; }
    this.setStatus('left', message);
    this.statusLeft.className = 'aurora-left' + (type === 'error' ? ' aurora-notice-error' : type === 'ok' ? ' aurora-notice-ok' : '');
    clearTimeout(this._notifyTimer);
    this._notifyTimer = setTimeout(function () {
      self.statusLeft.className = 'aurora-left';
      if (!self._destroyed) self.setStatus('left', '');
    }, timeout || 4000);
  };

  AuroraDocs.prototype.afterEdit = function () {
    if (this._destroyed) return;
    // Build the sanitised HTML once and reuse it: the dirty check and the change payload both need
    // it, and sanitising is the expensive part of an edit in a long document.
    var html = this.getHTML();
    this._checkDirty(html);
    this.emit('change', { html: html });
    if (typeof this.options.onChange === 'function') this.options.onChange.call(this, this);
    this._updateState();
  };

  /** Sets the dirty state. `html` is the already-sanitised content when the caller has it. */
  AuroraDocs.prototype._checkDirty = function (html) {
    var dirty = (html === undefined ? this.getHTML() : html) !== this._savedHTML;
    if (dirty !== this._dirty) this._setDirty(dirty);
  };

  AuroraDocs.prototype._setDirty = function (flag) {
    this._dirty = flag;
    this._updateState();
  };

  /** Refreshes the save button colour and the right-hand status slot. */
  AuroraDocs.prototype._updateState = function () {
    if (!this.root) return;
    var saveBtn = this.toolbar && this.toolbar.querySelector('[data-cmd="save"]');
    if (saveBtn) {
      saveBtn.classList.toggle('aurora-save-dirty', this._dirty);
      saveBtn.classList.toggle('aurora-save-clean', !this._dirty);
    }
    if (this._syncSaveButton) this._syncSaveButton();
    this.root.classList.toggle('aurora-is-dirty', this._dirty);
    this.statusDirty.textContent = this._dirty ? this.t('unsaved') + (this.statusExtra.textContent ? ' · ' : '') : '';
    this.emit('state', { dirty: this._dirty });
  };

  AuroraDocs.prototype.hasFocus = function () { return document.activeElement === this.editable; };

  /* ---------- events (set up in init) ---------- */

  AuroraDocs.prototype._bindEvents = function () {
    var self = this;
    var ed = this.editable;
    this._imgCount = ed.querySelectorAll('img').length;

    ed.addEventListener('input', function () {
      clearTimeout(self._dirtyTimer);
      self._dirtyTimer = setTimeout(function () { self._pushHistory(); }, 400);
      // Deleting a picture (Backspace, cut, undo) leaves its frame behind. Sweeping only when the
      // number of pictures changed keeps an ordinary keystroke from rewriting every figure.
      if (self.editable.querySelectorAll('img').length !== self._imgCount) self._sweepFigures();
      self.afterEdit();
    });
    // A picture whose source cannot load gets a dashed outline, so a dead image is visible while
    // editing. The class carries the editor prefix, so the sanitiser drops it from saved HTML.
    ed.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.nodeName === 'IMG') t.classList.add('aurora-img-broken');
    }, true);
    ed.addEventListener('load', function (e) {
      var t = e.target;
      if (t && t.nodeName === 'IMG') t.classList.remove('aurora-img-broken');
    }, true);
    ed.addEventListener('focus', function () {
      self.emit('focus', self);
      if (typeof self.options.onFocus === 'function') self.options.onFocus.call(self, self);
    });
    ed.addEventListener('blur', function () {
      self.emit('blur', self);
      if (typeof self.options.onBlur === 'function') self.options.onBlur.call(self, self);
    });
    ed.addEventListener('paste', function (e) { self._onPaste(e); });
    ed.addEventListener('keydown', function (e) {
      // Ctrl/Cmd+Shift+V: the browser fires paste next, so flag it as plain text.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'v' || e.key === 'V')) self._pastePlain = true;
    });
    ed.addEventListener('drop', function (e) { self._onDrop(e); });
    ed.addEventListener('keydown', function (e) { self._onEditorKeydown(e); });
    ed.addEventListener('mousedown', function (e) { self._onCellMouseDown(e); });
    // Column-width handles are optional: the module adds them only when it is loaded.
    if (typeof self._initColumnResize === 'function') self._initColumnResize();
    ed.addEventListener('contextmenu', function (e) { self._onContextMenu(e); });
    this.sourceArea.addEventListener('input', function () { self.afterEdit(); });

    // Shortcuts are handled at root level so they work in code view as well.
    this.root.addEventListener('keydown', function (e) { self._onRootKeydown(e); });

    this._onSelectionChange = function () {
      if (self._destroyed || self.mode !== 'wysiwyg') return;
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      var r = sel.getRangeAt(0);
      if (self.editable.contains(r.commonAncestorContainer)) {
        self._savedRange = r.cloneRange();
        self._scheduleStateUpdate();
      }
    };
    document.addEventListener('selectionchange', this._onSelectionChange);

    // Keep the status bar placement in sync with content and viewport changes.
    this._resizeHandler = function () {
      self._closePopover();
      if (self._markTooltipEdges) self._markTooltipEdges();
      if (self._applyMobileToolbar) self._applyMobileToolbar();
      if (self._layoutRibbonPanels) self._layoutRibbonPanels();
      if (self._layoutFlatToolbar) self._layoutFlatToolbar();
    };
    window.addEventListener('resize', this._resizeHandler);
  };

  AuroraDocs.prototype._scheduleStateUpdate = function () {
    if (this._stateFrame) return;
    var self = this;
    this._stateFrame = requestAnimationFrame(function () {
      self._stateFrame = null;
      self._updateButtonStates();
      self._updateFontIndicator();
      if (self._syncRibbonContext) self._syncRibbonContext();
    });
  };

  /* ---------- range helpers ---------- */

  AuroraDocs.prototype._currentRange = function () {
    var sel = window.getSelection();
    if (sel && sel.rangeCount) {
      var r = sel.getRangeAt(0);
      if (this.editable.contains(r.commonAncestorContainer)) return r.cloneRange();
    }
    if (this._savedRange && this.editable.contains(this._savedRange.commonAncestorContainer)) {
      return this._savedRange.cloneRange();
    }
    return null;
  };

  /** Returns a Range inside the editable. Creates one at the end if there is no selection. */
  AuroraDocs.prototype._ensureRange = function () {
    var r = this._currentRange();
    if (r) return r;
    this.editable.focus({ preventScroll: true });
    r = document.createRange();
    r.selectNodeContents(this.editable);
    r.collapse(false);
    return r;
  };

  AuroraDocs.prototype._setSelectionRange = function (range) {
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    this._savedRange = range.cloneRange();
  };

  AuroraDocs.prototype._restoreRange = function () {
    if (!this._savedRange) return;
    if (!this.editable.contains(this._savedRange.commonAncestorContainer)) return;
    this.editable.focus({ preventScroll: true });
    this._setSelectionRange(this._savedRange.cloneRange());
  };

  AuroraDocs.prototype._insertBlock = function (node) {
    var range = this._ensureRange();
    var anchor = range.startContainer;
    if (anchor.nodeType === 3) anchor = anchor.parentNode;
    while (anchor && anchor.parentNode !== this.editable && anchor !== this.editable) anchor = anchor.parentNode;
    var after = document.createElement('p');
    after.appendChild(document.createElement('br'));
    if (anchor && anchor !== this.editable) {
      if (anchor.nextSibling) this.editable.insertBefore(node, anchor.nextSibling);
      else this.editable.appendChild(node);
    } else {
      this.editable.appendChild(node);
    }
    var last = node.nodeType === 11 ? node.lastChild : node;
    if (last && last.parentNode === this.editable) {
      this.editable.insertBefore(after, last.nextSibling);
    } else {
      this.editable.appendChild(after);
    }
    var r = document.createRange();
    r.setStart(after, 0);
    r.collapse(true);
    this._setSelectionRange(r);
    this.afterEdit();
  };

  /** Puts loose text and inline nodes at the top level into paragraphs. */
  AuroraDocs.prototype._normaliseRoot = function () {
    var ed = this.editable;
    var child = ed.firstChild;
    var run = null;
    while (child) {
      var next = child.nextSibling;
      var inline = child.nodeType === 3 || (child.nodeType === 1 && !isBlockTag(child.nodeName) && child.nodeName !== 'BR' && child.nodeName !== 'VIDEO' && child.nodeName !== 'AUDIO' && child.nodeName !== 'IFRAME' && child.nodeName !== 'SCRIPT');
      if (inline) {
        if (!run) { run = make('p'); ed.insertBefore(run, child); }
        run.appendChild(child);
      } else if (child.nodeName === 'BR' || child.nodeName === 'VIDEO' || child.nodeName === 'AUDIO' || child.nodeName === 'IFRAME') {
        if (!run) { run = make('p'); ed.insertBefore(run, child); }
        run.appendChild(child);
      } else {
        run = null;
      }
      child = next;
    }
    if (!ed.firstChild) ed.appendChild(make('p', null, [make('br')]));
  };

  // Used by commands that need leaf-level blocks.
  AuroraDocs.prototype._wrapLoose = function () { this._normaliseRoot(); };

  /**
   * The caption that belongs to one picture: the one right after the picture (or after the link or
   * wrapper around it), or a lone leading caption in front of it. A caption is never matched by
   * position in the figure alone, so a shared figure keeps every picture's own caption.
   */
  AuroraDocs.prototype._figureCaptionOf = function (figure, img) {
    if (!figure || !img) return null;
    var holder = img;
    while (holder.parentNode && holder.parentNode !== figure) holder = holder.parentNode;
    if (holder.parentNode === figure) {
      var after = holder.nextElementSibling;
      if (after && after.nodeName === 'FIGCAPTION') return after;
    }
    var first = figure.firstElementChild;
    if (first && first.nodeName === 'FIGCAPTION') {
      var next = first.nextElementSibling;
      if (next && (next === img || (next.contains && next.contains(img)))) return first;
    }
    return null;
  };

  /**
   * Cleans up after a deleted picture. A figure left holding nothing but captions and empty
   * markup was that picture's frame, so it goes whole. When other images remain, each caption
   * is kept only beside its own image, so deleting one picture of several takes its caption too.
   * A figure whose text is still there (a quoted passage, for example) is never removed.
   */
  AuroraDocs.prototype._sweepFigures = function () {
    var editable = this.editable;
    if (!editable || this.mode === 'code') return;
    var self = this;
    editable.querySelectorAll('figure').forEach(function (figure) {
      var imgs = figure.querySelectorAll('img');
      if (!imgs.length) {
        // The caption is the picture's, so it goes too. Empty wrappers (a <p><br></p> left by
        // the browser) are part of the frame, but text or another block is content worth keeping.
        var rest = figure.cloneNode(true);
        rest.querySelectorAll('figcaption').forEach(function (cap) { cap.remove(); });
        var content = rest.textContent.trim() ||
          rest.querySelector('video,audio,iframe,table,hr,pre,code,ul,ol,h1,h2,h3,h4,h5,h6,blockquote');
        if (!content) figure.remove();
        return;
      }
      // Keep the caption that belongs to each remaining picture. A caption that belongs to no
      // picture in the figure (for example the one that belonged to the removed image) goes.
      var keep = [];
      Array.prototype.forEach.call(imgs, function (img) {
        var own = self._figureCaptionOf(figure, img);
        if (own && keep.indexOf(own) < 0) keep.push(own);
      });
      figure.querySelectorAll('figcaption').forEach(function (cap) {
        if (keep.indexOf(cap) < 0) cap.remove();
      });
    });
    this._imgCount = editable.querySelectorAll('img').length;
  };

  /** The figure that holds this picture, creating one around it when asked. Never rewrites it. */
  AuroraDocs.prototype._imageFigure = function (img, create) {
    // A responsive <picture> is the block that moves; wrapping its <img> would put a figure
    // inside the picture, where its sources no longer apply.
    var node = img.closest && img.closest('picture') ? img.closest('picture') : img;
    var fig = node.closest ? node.closest('figure') : null;
    if (fig || !create) return fig;
    fig = make('figure');
    var parent = node.parentNode;
    if (!parent) return fig.appendChild(node), fig;
    // A figure is a block and cannot live inside a paragraph or a heading. When the picture sits
    // in one (directly or through an inline wrapper), the figure goes after that top-level block
    // and the picture moves into it, so the live DOM and the saved HTML are both valid.
    var top = parent;
    while (top.parentNode && top.parentNode !== this.editable) top = top.parentNode;
    var inParagraph = /^(P|H[1-6])$/.test(parent.nodeName) || /^(P|H[1-6])$/.test(top.nodeName);
    if (inParagraph && top.parentNode === this.editable) {
      top.parentNode.insertBefore(fig, top.nextSibling);
      fig.appendChild(node);
      if (!top.textContent.trim() && !top.querySelector('img,video,audio,iframe,table,hr,pre')) top.remove();
      return fig;
    }
    parent.insertBefore(fig, node);
    fig.appendChild(node);
    return fig;
  };

  /**
   * Applies the image dialog's figure choice to one picture. Other pictures and captions in a
   * shared figure are left exactly as they are; only this picture's own caption is added, changed
   * or removed. Unwrapping moves just this picture out of the figure.
   */
  AuroraDocs.prototype._updateImageFigure = function (img, wrap, captionText) {
    var node = img.closest && img.closest('picture') ? img.closest('picture') : img;
    var fig = node.closest ? node.closest('figure') : null;
    var cap = fig ? this._figureCaptionOf(fig, img) : null;
    if (wrap) {
      fig = fig || this._imageFigure(img, true);
      cap = this._figureCaptionOf(fig, img);
      if (captionText) {
        if (cap) {
          if (cap.textContent !== captionText) cap.textContent = captionText;
        } else {
          cap = make('figcaption', null, [document.createTextNode(captionText)]);
          var holder = node;
          while (holder.parentNode && holder.parentNode !== fig) holder = holder.parentNode;
          if (holder.nextSibling) fig.insertBefore(cap, holder.nextSibling); else fig.appendChild(cap);
        }
      } else if (cap) {
        cap.remove();
      }
    } else if (fig) {
      if (cap) cap.remove();
      fig.parentNode.insertBefore(node, fig);
      this._sweepFigures();
    }
    this._imgCount = this.editable.querySelectorAll('img').length;
  };

  /** Puts the caret where a removed picture was, so typing continues in place. */
  AuroraDocs.prototype._caretAtRemoval = function (host, next) {
    if (!host || !this.editable.contains(host)) return;
    var target = host, before = next;
    if (host === this.editable) {
      // A caret at the root would make loose text: give it an empty paragraph.
      var p = make('p', null, [make('br')]);
      if (next && next.parentNode === host) host.insertBefore(p, next); else host.appendChild(p);
      target = p; before = null;
    }
    if (!target) return;
    var r = document.createRange();
    if (before && before.parentNode === target) r.setStartBefore(before); else r.selectNodeContents(target);
    r.collapse(true);
    var sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(r);
    this._savedRange = r.cloneRange();
    if (this.focus) this.focus();
  };

  /** Removes one picture, its now-empty frame and its caption, then restores the caret. */
  AuroraDocs.prototype._removeImage = function (img) {
    if (!img || img.nodeName !== 'IMG' || !this.editable.contains(img)) return false;
    var fig = img.closest ? img.closest('figure') : null;
    var host = fig ? fig.parentNode : img.parentNode;
    var next = fig ? fig.nextSibling : img.nextSibling;
    this._pushHistory();
    img.parentNode.removeChild(img);
    this._sweepFigures();
    this._caretAtRemoval(host, next);
    this.afterEdit();
    return true;
  };

  /* ---------- plugin-facing helpers for paste and drop ---------- */

  AuroraDocs.prototype._onPaste = function (e) {
    var cd = e.clipboardData || window.clipboardData;
    if (!cd) return;
    if (this._locked) { e.preventDefault(); return; }   // a locked editor takes no paste
    // A screenshot or an image copied from the file system arrives as a file, not as markup.
    var files = cd.files && cd.files.length ? Array.prototype.slice.call(cd.files) : [];
    if (!files.length && cd.items) {
      Array.prototype.forEach.call(cd.items, function (item) {
        if (item.kind !== 'file') return;
        var f = item.getAsFile && item.getAsFile();
        if (f) files.push(f);
      });
    }
    var images = files.filter(function (f) { return /^image\//.test(f.type); });
    if (images.length) {
      e.preventDefault();
      this._insertImageFiles(images);
      return;
    }
    var html = cd.getData('text/html');
    var text = cd.getData('text/plain');
    var plain = !!this._pastePlain;
    this._pastePlain = false;
    var ctx = { html: plain ? '' : html, text: text, event: e, handled: false, plain: plain };
    for (var i = 0; i < this._pasteHandlers.length; i++) {
      var r = this._pasteHandlers[i].call(this, ctx, this);
      if (r === true || ctx.handled) { e.preventDefault(); return; }
    }
    e.preventDefault();
    if (ctx.html) {
      this.insertHTML(ctx.html);
    } else if (text) {
      var lines = text.replace(/\r\n?/g, '\n').split('\n');
      var frag = document.createDocumentFragment();
      lines.forEach(function (line, idx) {
        if (idx) frag.appendChild(make('br'));
        frag.appendChild(document.createTextNode(line));
      });
      this.insertNode(frag);
    }
  };

  // A dropped picture becomes a data: URL inside the document. Past a few megabytes that makes
  // every save and change payload huge, so such files are sent to the file manager instead.
  var MAX_EMBED_BYTES = 4 * 1024 * 1024;

  /** Inserts image files at the caret; past a few megabytes they go to the file manager instead. */
  AuroraDocs.prototype._insertImageFiles = function (files) {
    var self = this;
    Array.prototype.forEach.call(files, function (file) {
      if (!/^image\//.test(file.type)) return;
      if (file.size > MAX_EMBED_BYTES) {
        self.notify(self.t('imageTooLarge'), 'error');
        var fm = self.options.fileManager;
        if (fm && fm.url && typeof self.openFileManager === 'function') {
          self.openFileManager({ mode: 'image', onPick: function (url) {
            if (url) { self._restoreRange(); self.insertNode(make('img', { src: url, alt: file.name })); }
          } });
        }
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        var img = make('img', { src: reader.result, alt: file.name });
        self.insertNode(img);
      };
      reader.readAsDataURL(file);
    });
  };

  AuroraDocs.prototype._onDrop = function (e) {
    var files = e.dataTransfer && e.dataTransfer.files;
    if (!files || !files.length) return;
    if (this._locked) { e.preventDefault(); return; }   // a locked editor takes no drops
    e.preventDefault();
    this._insertImageFiles(files);
  };

  /* ---------- plugin loading helpers ---------- */

  var manifestCache = Object.create(null);
  var registryCache = Object.create(null);
  var scriptLoads = Object.create(null);

  function fetchJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('AuroraDocs.loadPlugins: ' + url + ' answered HTTP ' + r.status);
      return r.json();
    });
  }

  /** SHA-256 is stored as hex in the registry; Subresource Integrity wants base64. */
  function hexToBase64(hex) {
    var bytes = '';
    for (var i = 0; i < hex.length; i += 2) bytes += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    return btoa(bytes);
  }

  /**
   * Fetches plugins/registry.json once per base. `verify: 'off'` skips it; the default (`'auto'`)
   * warns and continues when it is missing, and `'strict'` refuses to load an unpinned script.
   */
  function registryFor(base, o) {
    if (o.verify === 'off' || o.verify === false) return Promise.resolve(null);
    var url = o.registry || (base + 'registry.json');
    if (!registryCache[url]) {
      registryCache[url] = fetchJSON(url).catch(function (err) {
        if (o.verify === 'strict') {
          throw new Error('AuroraDocs.loadPlugins: no integrity registry at ' + url + ' (' + err.message + ')');
        }
        console.warn('AuroraDocs.loadPlugins: could not read ' + url + ' (' + err.message + '); loading plugins without an integrity pin');
        return null;
      });
    }
    return registryCache[url];
  }

  /** The SRI value for a registry entry, or null when the file is not pinned. */
  function integrityFor(registry, name, strict) {
    if (!registry) return null;
    var entry = (registry.entries || []).filter(function (e) { return e.name === name; })[0];
    if (!entry || !entry.source || !entry.source.sha256) {
      if (strict) throw new Error('AuroraDocs.loadPlugins: "' + name + '" is not in the integrity registry');
      return null;
    }
    return 'sha256-' + hexToBase64(entry.source.sha256);
  }

  /** Loads one plugin script once, pinning it to the registry hash when one is available. */
  function loadPluginScript(url, integrity) {
    var key = url + '|' + (integrity || '');
    if (scriptLoads[key]) return scriptLoads[key];
    scriptLoads[key] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url;
      s.async = false;
      if (integrity) s.integrity = integrity;
      s.onload = function () { resolve(url); };
      s.onerror = function () {
        reject(new Error('AuroraDocs.loadPlugins: could not load ' + url +
          (integrity ? ' (integrity check failed; expected ' + integrity + ')' : '')));
      };
      document.head.appendChild(s);
    });
    return scriptLoads[key];
  }

  /**
   * Loads plugin scripts by name and resolves when they are registered. File names and
   * dependencies come from plugins/manifest.json, so the page needs no hand-written
   * <script> order. The page must be served over HTTP (the manifest is fetched).
   *
   *   await AuroraDocs.loadPlugins(['search', 'markdown']);
   *   await AuroraDocs.loadPlugins(['toc'], { base: '/vendor/aurora/plugins/' });
   *   await AuroraDocs.loadPlugins(['search'], { verify: 'strict' });
   *
   * Every script is pinned to the SHA-256 in plugins/registry.json (Subresource Integrity), so a
   * swapped file is refused by the browser instead of being run. `verify: 'off'` skips the registry;
   * `'strict'` fails when a plugin is not pinned; the default `'auto'` warns and continues.
   */
  AuroraDocs.loadPlugins = function (names, opts) {
    var o = opts || {};
    var base = o.base || 'plugins/';
    if (base.charAt(base.length - 1) !== '/') base += '/';
    var wanted = (typeof names === 'string' ? [names] : (names || [])).slice();
    if (!wanted.length) return Promise.resolve([]);
    var manifestUrl = o.manifest || (base + 'manifest.json');
    var manifest = manifestCache[manifestUrl] || (manifestCache[manifestUrl] = fetchJSON(manifestUrl));
    return Promise.all([manifest, registryFor(base, o)]).then(function (both) {
      var m = both[0], registry = both[1];
      var aliases = Object.assign({}, LEGACY_PLUGIN_NAMES, m.aliases || {});
      // Resolve old names before anything else, so `requires`, `pluginOptions` and the returned
      // list all use the modern name.
      wanted = wanted.map(function (name) {
        var resolved = aliases[name] || name;
        if (resolved !== name) console.warn('AuroraDocs.loadPlugins: "' + name + '" was renamed to "' + resolved + '"');
        return resolved;
      }).filter(function (name, i, list) { return list.indexOf(name) === i; });
      var entries = (m.modules || []).concat(m.plugins || []);
      var byName = Object.create(null);
      entries.forEach(function (e) { byName[e.name] = e; });
      // The requested plugins plus their dependencies, in manifest order (dependencies first).
      var needs = Object.create(null);
      function want(name) {
        if (needs[name]) return;
        var entry = byName[name];
        if (!entry) throw new Error('AuroraDocs.loadPlugins: unknown plugin "' + name + '" in ' + manifestUrl);
        needs[name] = true;
        (entry.requires || []).forEach(want);
      }
      wanted.forEach(want);
      return entries
        .filter(function (e) { return needs[e.name]; })
        .reduce(function (chain, entry) {
          return chain.then(function () {
            if (pluginRegistry[entry.name]) return null;
            var integrity = integrityFor(registry, entry.name, o.verify === 'strict');
            return loadPluginScript(base + entry.file, integrity);
          });
        }, Promise.resolve())
        .then(function () { return wanted; });
    });
  };

  /**
   * Loads plugin scripts after the editor is running, then initialises them on this editor.
   * Use it for features that are not needed on first paint; the promise resolves with the names.
   *
   *   await editor.loadPlugins(['wordcount', 'outline']);
   */
  AuroraDocs.prototype.loadPlugins = function (names, opts) {
    var self = this;
    var wanted = typeof names === 'string' ? [names] : (names || []).slice();
    return AuroraDocs.loadPlugins(wanted, opts).then(function (loaded) {
      // Loading a plugin the editor already has is a no-op: it must not run init() twice, which
      // would register its commands and listeners a second time.
      var fresh = loaded.filter(function (name) { return !self.plugins[name]; });
      loaded.forEach(function (name) {
        if (self.options.plugins.indexOf(name) < 0) self.options.plugins.push(name);
      });
      if (!fresh.length) return [];
      self._initPlugins();
      self._renderToolbar();
      self.emit('pluginsloaded', { names: fresh });
      return fresh;
    });
  };

  /**
   * Removes one plugin from this editor: its destroy() runs, the commands it added are deleted and
   * its per-instance API is dropped. The script stays registered, so loadPlugins() can add it back.
   */
  AuroraDocs.prototype.unloadPlugin = function (name) {
    var plugin = this.plugins[name];
    if (!plugin) return false;
    if (typeof plugin.destroy === 'function') plugin.destroy.call(this);
    var self = this;
    (this._pluginCommands[name] || []).forEach(function (command) { self.commands.delete(command); });
    delete this._pluginCommands[name];
    delete this.plugins[name];
    delete this._pluginApi[name];
    this.options.plugins = this.options.plugins.filter(function (entry) {
      var entryName = typeof entry === 'string' ? entry : entry && entry.name;
      // A page may have listed a plugin under its pre-1.0 name.
      return (LEGACY_PLUGIN_NAMES[entryName] || entryName) !== name;
    });
    if (this._ready) this._renderToolbar();
    this.emit('pluginunloaded', { name: name });
    return true;
  };

  /** Unloads several plugins; returns the names that were actually removed. */
  AuroraDocs.prototype.unloadPlugins = function (names) {
    var self = this;
    var removed = [];
    (typeof names === 'string' ? [names] : (names || [])).forEach(function (name) {
      if (self.unloadPlugin(name)) removed.push(name);
    });
    return removed;
  };

  /** Returns the plugin's per-instance API object (what its init() returned), or null. */
  AuroraDocs.prototype.getPlugin = function (name) {
    name = LEGACY_PLUGIN_NAMES[name] || name;
    if (!this.plugins[name]) return null;
    return this._pluginApi[name] || {};
  };

  AuroraDocs.prototype.getVersion = function () { return VERSION; };

  /* ---------- key normalisation (shared by keyboard code) ---------- */

  var IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

  function normaliseCombo(combo) {
    var parts = String(combo).split('+').map(function (p) { return p.trim(); });
    var key = parts.pop().toLowerCase();
    var mods = { mod: false, shift: false, alt: false };
    parts.forEach(function (p) {
      var m = p.toLowerCase();
      if (m === 'mod' || m === 'ctrl' || m === 'cmd' || m === 'meta' || m === 'control') mods.mod = true;
      else if (m === 'shift') mods.shift = true;
      else if (m === 'alt' || m === 'option') mods.alt = true;
    });
    if (key === 'space') key = ' ';
    return (mods.mod ? 'mod+' : '') + (mods.alt ? 'alt+' : '') + (mods.shift ? 'shift+' : '') + key;
  }

  function eventCombo(e) {
    var key = e.key;
    if (!key || key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') return null;
    var mods = (e.ctrlKey || e.metaKey ? 'mod+' : '') + (e.altKey ? 'alt+' : '') + (e.shiftKey ? 'shift+' : '');
    return mods + key.toLowerCase();
  }

  AuroraDocs.normaliseCombo = normaliseCombo;
  AuroraDocs.eventCombo = eventCombo;
  AuroraDocs.isMac = IS_MAC;
  AuroraDocs.DEFAULT_STRINGS = DEFAULT_STRINGS;

  /* ---------- Trusted Types ---------- */

  // Every HTML write in the editor goes through setHTML(). A page with
  // require-trusted-types-for 'script' needs the policy created here; it does not sanitise, so
  // sanitize() still runs first wherever content is untrusted.
  var htmlPolicy;                     // undefined until the first write; null when unavailable
  AuroraDocs.trustedTypes = true;     // set false before creating an editor to skip the policy

  /** A TrustedHTML value under Trusted Types, or the same string when the API is absent. */
  AuroraDocs.html = function (value) {
    var s = value == null ? '' : String(value);
    if (!AuroraDocs.trustedTypes) return s;
    if (htmlPolicy === undefined) {
      var tt = global.trustedTypes;
      try {
        htmlPolicy = tt ? tt.createPolicy('auroradocs', { createHTML: String }) : null;
      } catch (e) {
        // The name exists already (a host policy, or a second copy of the bundle): reuse it.
        htmlPolicy = (tt && tt.getPolicy && tt.getPolicy('auroradocs')) || null;
      }
    }
    return htmlPolicy ? htmlPolicy.createHTML(s) : s;
  };

  /** The editor's only HTML sink. */
  AuroraDocs.setHTML = function (el, value) { el.innerHTML = AuroraDocs.html(value); };

  AuroraDocs.make = make;
  AuroraDocs.isBlockTag = isBlockTag;
  AuroraDocs.unwrap = unwrap;
  AuroraDocs.merge = merge;
  AuroraDocs.isPlainObject = isPlainObject;

  global.AuroraDocs = AuroraDocs;
})(typeof window !== 'undefined' ? window : this);
