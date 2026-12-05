/* AuroraDocs — full bundle: the core plus every shipped plugin. Built by build-core.js; do not edit by hand.
 * One file for a page that wants the whole editor. For a smaller page load the core and
 * only the plugins it uses, or use AuroraDocs.loadPlugins([...]).
 * Minified twin: dist/auroradocs.full.min.js */

/* ===== auroradocs.js ===== */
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
    'back-color', 'block-type', 'align-left', 'align-center', 'align-right', 'ul', 'ol', 'indent',
    'outdent', 'table', 'image', 'link', 'unlink', 'video', 'audio', 'code', 'save',
    'undo', 'redo', 'find', 'help', 'about', 'mention', 'class', 'word-count', 'paste',
    'file-manager', 'color-picker', 'justify', 'fullscreen',
    'sub', 'sup', 'hr', 'code-block', 'quote', 'print', 'read-only', 'emoji', 'search', 'blocks',
    // Plugin toolbar icons. Each was shipped in icons/ but never requested, so its button showed text.
    'a11y', 'dir-auto', 'dir-clear', 'dir-ltr', 'dir-rtl', 'footnote', 'linkcheck', 'templates', 'map',
    // Plugin icons added with the toolbar cleanup, one per plugin command.
    'snippets', 'toc', 'revisions', 'comment', 'comment-list', 'markdown', 'spellcheck',
    'google-fonts', 'seo', 'cell-style', 'track', 'theme-select', 'forms'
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
    link: 'Insert / edit link', linkType: 'Link type', linkTypeWeb: 'Web address', linkTypeEmail: 'Email address',
    linkTypePhone: 'Phone number', linkTypeSms: 'SMS number', linkInvalid: 'Enter a valid {type}.',
    video: 'Insert / edit video', audio: 'Insert / edit audio',
    code: 'Code view', save: 'Save', undo: 'Undo', redo: 'Redo', help: 'Keyboard shortcuts',
    about: 'About AuroraDocs', more: 'More…', customColor: 'Custom colour', moreColours: 'Pick a colour…',
    noFont: 'Default font', current: 'Current', saved: 'Saved', unsaved: 'Unsaved changes',
    saveFailed: 'Save failed', saveNoForm: 'No enclosing form to submit',
    markupConfirm: 'Switching to plain text or email markup rewrites the document and cannot be undone. Continue?',
    markupPersistWarn: 'Formatting was removed by the markup switch; autosave and saved drafts now hold the converted document.',
    profileBadgeTitle: 'Document profile: {markup}. Open for link types and plugins.',
    profileTitle: 'Document profile',
    profileCurrent: 'Current profile', profileHtml: 'HTML', profileEmail: 'Email', profilePlain: 'Plain text',
    profileLinks: 'Allowed link types', profilePlugins: 'Active plugins',
    profileSkipped: 'Plugins off in this profile', profileMetadata: 'Save metadata version', profileNone: 'None',
    profileHint: 'Switching profile may convert or remove formatting. The editor asks before a lossy switch when confirmMarkup is enabled.',
    markupContentLossWarn: 'Content added through {source} lost formatting the current markup profile cannot keep.',
    markupContinue: 'Continue',
    draftMarkupWarn: 'This draft has formatting the current markup profile cannot keep; restoring it drops that formatting.',
    draftMarkupConfirm: 'Restoring this draft will drop formatting the current markup profile cannot keep. Restore it anyway?',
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
    markupLinkTypes: null,      // per-profile link types, e.g. { email: ['web', 'email'] }; null keeps the built-in policy
    autolink: true,             // turn a pasted or typed URL, email address or phone number into a typed link
    icons: {},
    iconPath: 'icons/',
    placeholder: '',
    label: null,               // accessible name for this editor's group; defaults to the container's aria-label/aria-labelledby
    initOnVisible: false,      // create(): build this editor when it first scrolls into view instead of immediately
    minHeight: '200px',
    maxHeight: null,           // set to scroll the editing area, e.g. '60vh'
    initialContent: null,      // overrides the container's HTML
    markup: 'html',             // 'html' (rich HTML), 'plain' (text only: formatting commands are off and the output is one <p> per line) or 'email' (newsletter HTML: inline styles only, no picture, video, audio or iframe; a removed player becomes a link to its URL, or its poster image linked there). Change at run time with setMarkup().
    sanitize: {},              // overrides for the sanitiser whitelist (see aurora-sanitize.js)
    codeView: { codeMirror: false, codeMirrorSrc: null, codeMirrorCss: null, mode: 'htmlmixed' },
    // submitBy: 'ajax' posts to url with fetch; 'button' fills field and submits the enclosing form instead.
    save: { url: null, method: 'POST', field: 'content', markupField: null, submitBy: 'ajax', onSave: null },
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
    confirmMarkup: false,      // ask before a setMarkup() switch that discards formatting
    onMarkupChange: null,      // function(change, editor): return false to cancel the switch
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

  /* ---------- markup profiles ---------- */

  // `markup` names the document language the editor works in. It is not a viewer mode: it decides
  // which commands the toolbar offers and how getHTML() writes the document out.
  //   'html'  rich HTML, the default and the editor's native format
  //   'plain' plain text: formatting commands are off and the document is text in <p> elements
  //   'email' HTML a newsletter can carry: inline styles only, nothing a client refuses to render
  var MARKUP_MODES = ['html', 'plain', 'email'];

  // A link is one of the HTML link kinds the dialog offers. The kind decides which scheme a written
  // value gets and how it is checked before it reaches an <a href>; the sanitiser then allows only
  // the schemes below, so a hand-written javascript: link never survives either path.
  var LINK_TYPES = ['web', 'email', 'tel', 'sms'];
  // Which link kinds each document profile can carry. Email drops SMS because most clients do not
  // support an sms: body, and plain text has no links at all. A host can widen one profile with
  // options.markupLinkTypes; the sanitiser still allows only the four schemes.
  var MARKUP_LINK_TYPES = {
    html: ['web', 'email', 'tel', 'sms'],
    email: ['web', 'email'],
    plain: []
  };

  function cleanLinkValue(value) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]+/g, '').trim();
  }

  /** The scheme family of a stored href, for preselecting the link dialog's type. */
  function linkTypeOf(href) {
    var v = cleanLinkValue(href);
    if (/^mailto:/i.test(v)) return 'email';
    if (/^tel:/i.test(v)) return 'tel';
    if (/^sms:/i.test(v)) return 'sms';
    return 'web';
  }

  /**
   * Turns what a writer typed into a safe href of `type`, or null when it cannot be one. A web
   * value without a scheme gets https://; email, phone and SMS values accept their own scheme and
   * lose it so the dialog can show the bare address or number. Every result is one the sanitiser
   * keeps, so the dialog and a pasted document agree about what a link may be.
   */
  function normalizeLink(type, value, markup, overrides) {
    var kind = LINK_TYPES.indexOf(type) >= 0 ? type : 'web';
    if (markup && linkTypesFor(markup, overrides).indexOf(kind) < 0) return null;
    var v = cleanLinkValue(value);
    if (!v) return null;
    if (kind === 'email') {
      v = v.replace(/^mailto:/i, '');
      var at = v.indexOf('?');
      var address = at < 0 ? v : v.slice(0, at);
      var query = at < 0 ? '' : v.slice(at + 1);
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) return null;
      if (query && /[\r\n]/.test(query)) return null;
      return 'mailto:' + address + (query ? '?' + query : '');
    }
    if (kind === 'tel' || kind === 'sms') {
      var prefix = kind === 'tel' ? /^tel:/i : /^sms:/i;
      v = v.replace(prefix, '');
      var q = v.indexOf('?');
      var number = q < 0 ? v : v.slice(0, q);
      var extra = q < 0 ? '' : v.slice(q + 1);
      if (!/^[+()\d.\-\s]+$/.test(number)) return null;
      if (number.replace(/\D/g, '').length < 3 || number.replace(/\D/g, '').length > 15) return null;
      if (extra && (kind === 'tel' || !/^body=[^&\r\n]*$/i.test(extra))) return null;
      return kind + ':' + number.replace(/\s+/g, '') + (extra ? '?' + extra : '');
    }
    if (/^(?:javascript|vbscript|data|file|blob):/i.test(v)) return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:/i.test(v)) return null;
    if (!/^https?:\/\//i.test(v) && !/^[\/#.?]/.test(v)) v = 'https://' + v;
    return v;
  }

  /** The link types a profile can carry; an unknown profile gets the rich-HTML set. */
  function linkTypesFor(markup, overrides) {
    var mode = normalizeMarkup(markup);
    var custom = overrides && overrides[mode];
    // A malformed override must not make every link unusable: a non-array falls back to the
    // profile's policy. An empty array is intentional and means the host allows no link types.
    var list = Array.isArray(custom) ? custom : (MARKUP_LINK_TYPES[mode] || MARKUP_LINK_TYPES.html);
    var out = [];
    list.forEach(function (type) {
      if (LINK_TYPES.indexOf(type) >= 0 && out.indexOf(type) < 0) out.push(type);
    });
    return out;
  }

  /**
   * Finds a typed link in plain text, for autolinking pasted or typed values. Returns
   * `{ type, href, text }` or null. A bare number is a telephone link; an address is email; a
   * scheme or a host name is web. SMS is only recognised from an explicit sms: scheme.
   */
  function detectLink(text) {
    var v = cleanLinkValue(text);
    if (!v || /[\r\n]/.test(v)) return null;
    if (/^sms:/i.test(v)) {
      var sms = normalizeLink('sms', v);
      return sms ? { type: 'sms', href: sms, text: v } : null;
    }
    if (/^mailto:/i.test(v) || /^[^@<>\s]+@[^@<>\s]+\.[^@<>\s]+$/.test(v)) {
      var email = normalizeLink('email', v);
      return email ? { type: 'email', href: email, text: v.replace(/^mailto:/i, '') } : null;
    }
    if (/^tel:/i.test(v) || (/^\+?[\d().\-\s]{7,}$/.test(v) && !/^\d{4}-\d{2}-\d{2}$/.test(v))) {
      var tel = normalizeLink('tel', v);
      return tel ? { type: 'tel', href: tel, text: v.replace(/^tel:/i, '') } : null;
    }
    if (/^(?:https?:\/\/|www\.)/i.test(v) || /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?:[/:?#]|$)/.test(v)) {
      // A bare host has no scheme to tell a domain from prose. Reject capitals and malformed
      // labels so a typed sentence fragment such as "length.Typing" is not linked; an explicit
      // http(s):// or www. address keeps the browser's own host validation.
      if (!/^(?:https?:\/\/|www\.)/i.test(v)) {
        if (/[A-Z]/.test(v)) return null;
        if (/^\.|\.$|\.\.|^[0-9.]+$/.test(v)) return null;
      }
      var web = normalizeLink('web', v);
      if (!web) return null;
      if (!/^(?:https?:\/\/|www\.)/i.test(v)) {
        try {
          var host = new URL(web).hostname;
          if (!host || host.indexOf('.') < 0 || /^\.|\.$/.test(host)) return null;
        } catch (err) { return null; }
      }
      return { type: 'web', href: web, text: v };
    }
    return null;
  }

  /** Unknown or missing values are the default, so an upgrade cannot silently change a host. */
  function normalizeMarkup(value) {
    var v = value === null || value === undefined ? '' : String(value).trim().toLowerCase();
    return MARKUP_MODES.indexOf(v) >= 0 ? v : 'html';
  }

  // Commands each profile turns off before the toolbar is built. options.features is merged after,
  // so a host can turn one back on (`markup: 'email', features: { video: true }`).
  var MARKUP_OFF = {
    html: [],
    plain: ['bold', 'italic', 'underline', 'strike', 'sub', 'sup', 'blockType', 'font', 'fontSize',
      'foreColor', 'backColor', 'clear', 'alignLeft', 'alignCenter', 'alignRight', 'justify',
      'ul', 'ol', 'indent', 'outdent', 'table', 'image', 'link', 'video', 'audio', 'codeBlock',
      'quote', 'hr', 'pageBreak', 'code'],
    email: ['video', 'audio', 'pageBreak']
  };

  // Commands plain text keeps: the file, history, find and view actions. A command registered later
  // (a plugin's) opts in with its own `plainSafe: true`. docs/OPTIONS.md lists both, and
  // test/docs-markup-lists.mjs keeps the documentation and these tables in step.
  var PLAIN_SAFE = ['save', 'undo', 'redo', 'search', 'print', 'readOnly', 'fullscreen',
    'commandPalette', 'help', 'about', 'customizeToolbar', 'customizeRibbon'];

  function markupFeatures(mode) {
    var out = {};
    (MARKUP_OFF[mode] || []).forEach(function (name) { out[name] = false; });
    return out;
  }

  // Block elements that separate lines in the plain-text document.
  var PLAIN_BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|FIGURE|FIGCAPTION|CAPTION|SECTION|ARTICLE|HEADER|FOOTER|ADDRESS|SUMMARY|DETAILS)$/;
  var MARKUP_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

  function escapeMarkup(text) {
    return String(text).replace(/[&<>]/g, function (c) { return MARKUP_ESCAPES[c]; });
  }

  /** The text of an HTML string, with a newline at every block boundary and every <br>. */
  function plainTextFrom(html, doc) {
    var tpl = (doc || document).createElement('template');
    AuroraDocs.setHTML(tpl, String(html == null ? '' : html));
    var out = '';
    (function walk(node) {
      for (var child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3) { out += child.nodeValue; continue; }
        if (child.nodeType !== 1) continue;
        if (child.nodeName === 'BR') { out += '\n'; continue; }
        var block = PLAIN_BLOCK.test(child.nodeName);
        if (block) out += '\n';
        walk(child);
        if (block) out += '\n';
      }
    })(tpl.content);
    return out;
  }

  /** Plain text as the document: one <p> per non-empty line, nothing else. */
  function plainMarkup(html, doc) {
    return plainTextFrom(html, doc).replace(/\u200B/g, '').split('\n').map(function (line) {
      return line.replace(/[ \t\u00A0]+/g, ' ').trim();
    }).filter(function (line) { return line; }).map(function (line) {
      return '<p>' + escapeMarkup(line) + '</p>';
    }).join('');
  }

  // Properties an email client keeps in a style attribute. Everything else is layout the editor
  // uses while editing (transform, position, display, float) and would be dropped by the client.
  var EMAIL_STYLES = ['color', 'background-color', 'font-family', 'font-size', 'font-weight',
    'font-style', 'text-decoration', 'text-align', 'line-height', 'width', 'height', 'max-width',
    'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'padding',
    'padding-left', 'padding-right', 'padding-top', 'padding-bottom', 'border', 'border-collapse',
    'border-spacing', 'border-radius', 'vertical-align', 'white-space'];

  function emailStyle(css) {
    return String(css || '').split(';').map(function (decl) {
      var at = decl.indexOf(':');
      if (at < 0) return '';
      var prop = decl.slice(0, at).trim().toLowerCase();
      var value = decl.slice(at + 1).trim();
      if (!value || EMAIL_STYLES.indexOf(prop) < 0) return '';
      if (/var\s*\(/i.test(value)) return '';      // a custom property never resolves in an email
      return prop + ': ' + value;
    }).filter(Boolean).join('; ');
  }

  /**
   * An address a newsletter can follow. A relative path would resolve against the inbox, not the
   * site, so it is made absolute against the page the markup is written from.
   */
  function emailAbsolute(url, doc) {
    var raw = String(url || '').trim();
    if (!raw) return '';
    try { return new URL(raw, (doc || document).baseURI || 'about:blank').href; }
    catch (e) { return raw; }
  }

  /**
   * What stands in for a player the email cannot carry: a link to the address it played, or its
   * poster frame as an image inside that link. Null when the element has no address at all.
   */
  function emailEmbedFallback(el, doc) {
    var d = doc || document;
    var src = el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('data');
    if (!src) {
      var source = el.querySelector('source[src]');
      if (source) src = source.getAttribute('src');
    }
    src = emailAbsolute(src, d);
    if (!src) return null;
    var a = d.createElement('a');
    a.setAttribute('href', src);
    var label = el.getAttribute('title') || el.getAttribute('aria-label') || '';
    var poster = el.nodeName === 'VIDEO' ? emailAbsolute(el.getAttribute('poster'), d) : '';
    if (poster) {
      var img = d.createElement('img');
      img.setAttribute('src', poster);
      img.setAttribute('alt', label);
      img.setAttribute('style', 'max-width: 100%; border: 0;');
      a.appendChild(img);
    } else {
      a.textContent = label || src;
    }
    return a;
  }

  /**
   * HTML a newsletter can carry: no <picture>, <video>, <audio> or iframe, no classes or ids (an
   * email client strips the stylesheet that would define them), and only the inline style
   * properties that survive the common clients. Tables, links, images and text stay as they are.
   * A removed player is replaced by a link to what it held, so the clip stays reachable.
   */
  function emailMarkup(html, doc) {
    var d = doc || document;
    var tpl = d.createElement('template');
    AuroraDocs.setHTML(tpl, String(html == null ? '' : html));
    // The fragment becomes a div: a DocumentFragment has no innerHTML to read back.
    var content = d.createElement('div');
    content.appendChild(tpl.content);
    // A <picture> is a browser feature; the email keeps the <img> it falls back to.
    Array.prototype.forEach.call(content.querySelectorAll('picture'), function (pic) {
      var img = pic.querySelector('img');
      if (img) pic.parentNode.replaceChild(img, pic);
      else if (pic.parentNode) pic.parentNode.removeChild(pic);
    });
    Array.prototype.forEach.call(content.querySelectorAll('video, audio, iframe, object, embed'), function (el) {
      if (!el.parentNode) return;               // already went with an outer element
      var link = emailEmbedFallback(el, d);
      if (link) el.parentNode.replaceChild(link, el);
      else el.parentNode.removeChild(el);       // no address to point at
    });
    // An inbox has no form handling. Control and choice text is kept where it reads as content,
    // but the controls and the form/fieldset wrappers go; a saved newsletter cannot post anywhere.
    Array.prototype.forEach.call(content.querySelectorAll('input, select, textarea, button, option, optgroup, datalist, output'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    Array.prototype.forEach.call(content.querySelectorAll('form, fieldset, legend, label'), function (el) {
      if (el.parentNode) AuroraDocs.unwrap(el);
    });
    // A link kind the email profile cannot carry loses its anchor but keeps its words. This is the
    // same policy the dialog and the linter use, so an sms: or tel: link cannot slip through
    // formatMarkup() just because it was typed before the profile changed.
    var emailLinkTypes = linkTypesFor('email');
    Array.prototype.forEach.call(content.querySelectorAll('a[href]'), function (a) {
      var type = linkTypeOf(a.getAttribute('href'));
      if (emailLinkTypes.indexOf(type) < 0) AuroraDocs.unwrap(a);
    });
    // An inbox has no site origin: a relative picture or link would resolve against the mail
    // client, so both are made absolute against the page the markup is written from.
    Array.prototype.forEach.call(content.querySelectorAll('a[href], img[src]'), function (el) {
      var attr = el.nodeName === 'IMG' ? 'src' : 'href';
      var value = el.getAttribute(attr) || '';
      if (value && !/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(value)) {
        el.setAttribute(attr, emailAbsolute(value, d));
      }
    });
    // A caption is styled by the editor's stylesheet, which an email has no access to.
    Array.prototype.forEach.call(content.querySelectorAll('figcaption'), function (cap) {
      var p = d.createElement('p');
      p.setAttribute('style', 'margin: 4px 0 0; font-size: 13px; color: #555555;');
      while (cap.firstChild) p.appendChild(cap.firstChild);
      if (cap.parentNode) cap.parentNode.replaceChild(p, cap);
    });
    Array.prototype.forEach.call(content.querySelectorAll('*'), function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (name === 'style') {
          var style = emailStyle(attr.value);
          if (style) el.setAttribute('style', style); else el.removeAttribute('style');
        } else if (name === 'srcset' || name === 'sizes' || name === 'loading' || name === 'decoding'
          || name === 'class' || name === 'id' || name.indexOf('data-') === 0) {
          el.removeAttribute(attr.name);
        }
      });
      if (el.nodeName === 'IMG') {
        // Outlook sizes an image from the attribute, not from the style alone.
        var style = el.getAttribute('style') || '';
        var w = /(?:^|;)\s*width\s*:\s*(\d+)px/i.exec(style);
        var h = /(?:^|;)\s*height\s*:\s*(\d+)px/i.exec(style);
        if (w && !el.getAttribute('width')) el.setAttribute('width', w[1]);
        if (h && !el.getAttribute('height')) el.setAttribute('height', h[1]);
      }
    });
    return content.innerHTML;
  }

  /** True where the browser enforces a text-only editing surface by itself. */
  var plainTextOnly = null;
  function supportsPlainTextOnly() {
    if (plainTextOnly === null) {
      var probe = document.createElement('div');
      probe.setAttribute('contenteditable', 'plaintext-only');
      plainTextOnly = probe.contentEditable === 'plaintext-only';
    }
    return plainTextOnly;
  }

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
    var explicitMarkup = options && options.markup;
    this.options = merge(DEFAULT_OPTIONS, options || {});
    // A saved document can carry its profile on the host. An explicit option still wins; without
    // one, data-markup is what stops an email or plain document reopening as rich HTML.
    if (!explicitMarkup) {
      var hostMarkup = this._mountTextarea || this.container;
      var savedMarkup = hostMarkup.getAttribute && hostMarkup.getAttribute('data-markup');
      if (savedMarkup) this.options.markup = savedMarkup;
    }
    this.options.id = this.options.id || this.ns;
    this.options.markup = normalizeMarkup(this.options.markup);
    this.markup = this.options.markup;
    // The profile's defaults first, then the host's own features: an explicit flag still wins.
    this.features = merge(merge(FEATURE_DEFAULTS, markupFeatures(this.markup)), this.options.features);
    this.commands = new Map();
    this.mode = 'wysiwyg';
    this.plugins = {};
    this._pluginApi = Object.create(null);
    this._pluginCommands = Object.create(null);
    this._pluginSkipped = Object.create(null);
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
  AuroraDocs.MARKUP_MODES = MARKUP_MODES.slice();
  AuroraDocs.LINK_TYPES = LINK_TYPES.slice();
  /** A safe href of `type` ('web', 'email', 'tel', 'sms'), or null when the value is not one. */
  AuroraDocs.normalizeLink = normalizeLink;
  /** The type a stored href belongs to, for preselecting the link dialog. */
  AuroraDocs.linkTypeOf = linkTypeOf;
  /** The link types a markup profile can carry; host overrides may be passed as the second value. */
  AuroraDocs.linkTypesFor = linkTypesFor;
  /** A typed link found in plain text, or null. Used by paste and typing autolink. */
  AuroraDocs.detectLink = detectLink;

  /**
   * Writes stored HTML in one of the markup profiles without an editor: the same pipeline
   * `getHTML()` uses. 'plain' returns one <p> per line of text, 'email' newsletter-safe markup
   * (with relative media addresses resolved against the page), and anything else the sanitised
   * rich HTML. Uses the default sanitiser, so a host's own `sanitize` overrides do not apply.
   */
  AuroraDocs.formatMarkup = function (html, markup, opts) {
    if (typeof AuroraDocs.sanitize !== 'function') {
      throw new Error('AuroraDocs.formatMarkup: load js/aurora-sanitize.js first');
    }
    var mode = normalizeMarkup(markup);
    // Nodes and workers have no global document: a host can pass a DOM (jsdom, linkedom) instead.
    var doc = (opts && opts.document) || null;
    var clean = AuroraDocs.sanitize(html == null ? '' : String(html), null, doc);
    if (mode === 'plain') return plainMarkup(clean, doc);
    if (mode === 'email') return emailMarkup(clean, doc);
    return clean;
  };

  /**
   * Checks markup against the email profile's contract without rewriting it. Returns a list of
   * `{ code, detail }` issues (empty when the markup is ready for a newsletter): classes and ids,
   * responsive-picture attributes, players and embeds, data attributes, relative addresses and
   * inline declarations a mail client drops. `opts.document` lets a Node host pass a DOM.
   */
  AuroraDocs.lintEmailMarkup = function (html, opts) {
    if (typeof AuroraDocs.sanitize !== 'function') {
      throw new Error('AuroraDocs.lintEmailMarkup: load js/aurora-sanitize.js first');
    }
    var doc = (opts && opts.document) || global.document;
    if (!doc) throw new Error('AuroraDocs.lintEmailMarkup: pass { document } outside a browser');
    var tpl = doc.createElement('template');
    AuroraDocs.setHTML(tpl, AuroraDocs.sanitize(html == null ? '' : String(html), null, doc));
    var issues = [];
    var add = function (code, el, detail) {
      issues.push({ code: code, tag: el.nodeName.toLowerCase(), detail: detail || '' });
    };
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[class]'), function (el) {
      add('class', el, el.getAttribute('class'));
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[id]'), function (el) { add('id', el); });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('[srcset],[sizes]'), function (el) {
      add('responsive-picture', el);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('picture,video,audio,iframe,object,embed'), function (el) {
      add('media', el);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (el) {
      Array.prototype.forEach.call(el.attributes, function (attr) {
        if (/^data-/i.test(attr.name)) add('data-attribute', el, attr.name);
      });
      if (!el.hasAttribute('style')) return;
      var raw = el.getAttribute('style') || '';
      var declared = raw.split(';').filter(function (d) { return d.indexOf(':') > 0; }).length;
      var kept = emailStyle(raw);
      var keptCount = kept ? kept.split(';').length : 0;
      if (keptCount < declared) add('style', el, raw);
    });
    var absolute = function (value) {
      var v = cleanLinkValue(value);
      return !v || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(v);
    };
    var emailTypes = linkTypesFor('email');
    Array.prototype.forEach.call(tpl.content.querySelectorAll('a[href]'), function (el) {
      if (!absolute(el.getAttribute('href'))) add('relative-href', el, el.getAttribute('href'));
      var type = linkTypeOf(el.getAttribute('href'));
      if (emailTypes.indexOf(type) < 0) add('link-type', el, type);
    });
    Array.prototype.forEach.call(tpl.content.querySelectorAll('img[src]'), function (el) {
      if (!absolute(el.getAttribute('src'))) add('relative-src', el, el.getAttribute('src'));
    });
    return issues;
  };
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
    var mode = normalizeMarkup(o.markup);
    el.setAttribute('data-markup', mode);
    var clean = AuroraDocs.sanitize(html == null ? '' : String(html), o.sanitize);
    // Format the already-sanitised HTML directly, so render()'s own sanitize overrides still apply.
    AuroraDocs.setHTML(el, mode === 'plain' ? plainMarkup(clean) : mode === 'email' ? emailMarkup(clean) : clean);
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
      // The core and the extra commands register themselves directly, and plugins have just added
      // theirs, so this is the one place that sees all of them before the bar is built.
      self._applyPlainProfile();
      if (self.options.lazyPlugins && self.options.lazyPlugins.length) {
        self.loadPlugins(self.options.lazyPlugins).catch(function (err) {
          console.warn('AuroraDocs: lazy plugin load failed: ' + (err && err.message));
        });
      }
      // An explicit toolbar layout owns the bar, so grouped menus would hide its commands.
      // Grouping registers the menu commands and hides their members, so the bar has to be drawn
      // again to show them. Without this an editor whose plugins add no commands grouped after its
      // last render and showed no menus at all.
      if (self.options.toolbarMenus && !self._ribbonOn() && !self._toolbarGroups()
        && self._groupToolbar()) self._renderToolbar();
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
      // Leave the profile with the restored document, so mounting it again reads the same language
      // instead of reopening an email or plain document as rich HTML.
      this.container.setAttribute('data-markup', this.markup);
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
      'data-aurora-instance': this.uid,
      'data-markup': this.markup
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
    // A plain-text profile asks the browser for a text-only surface and hides the formatting
    // commands, so text stays text even where plaintext-only is not supported.
    this._applyEditingSurface();
    this.sourceArea = make('textarea', {
      class: 'aurora-codeview', hidden: true, spellcheck: 'false', 'aria-label': this.t('code'), wrap: 'off'
    });
    this.cmHost = make('div', { class: 'aurora-cm-host', hidden: true });
    this.colorInput = make('input', { type: 'color', style: { position: 'absolute', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' }, tabindex: '-1', 'aria-hidden': 'true' });
    this.statusLeft = make('output', { class: 'aurora-left', 'aria-live': 'polite' });
    this.profileBtn = make('button', { type: 'button', class: 'aurora-profile-badge', 'aria-haspopup': 'dialog' });
    this.statusDirty = make('span', { class: 'aurora-dirty' });
    this.statusExtra = make('span', { class: 'aurora-extra' });
    this.statusRight = make('output', { class: 'aurora-right' }, [this.profileBtn, this.statusDirty, this.statusExtra]);
    this.profileBtn.addEventListener('click', function () { this.openModal('profile'); }.bind(this));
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
    // The same controls are also present in the container's HTML. Remove them from the content
    // copy before it becomes editable, so a posts-once field is not duplicated inside the editor
    // (and does not become a second form control with the same name).
    var contentHolder = make('template');
    AuroraDocs.setHTML(contentHolder, original);
    Array.prototype.forEach.call(contentHolder.content.querySelectorAll('input[type="hidden"]'), function (el) {
      el.parentNode.removeChild(el);
    });
    Array.prototype.forEach.call(contentHolder.content.children, function (el) {
      if (/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(el.nodeName)) el.parentNode.removeChild(el);
    });
    original = contentHolder.innerHTML;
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
    // A hidden field beside the content, so a native form post names the profile too.
    if ((this.options.save || {}).markupField) {
      var mf = this._saveMarkupField && this._saveMarkupField.isConnected
        ? this._saveMarkupField : make('input', { type: 'hidden', name: this.options.save.markupField });
      mf.value = this.markup;
      if (!mf.isConnected) form.appendChild(mf);
      this._saveMarkupField = mf;
    }
    return found;
  };

  /** form.reset(): discard edits, put the content the editor started with back, and start clean. */
  AuroraDocs.prototype._resetFromForm = function () {
    this._setEditableHTML(this._initialHTML || '');
    // A textarea mount starts from the textarea's value; keep the field in step with what the
    // browser has just put back, including when initialContent overrode it.
    if (this._dataTextarea) this._syncSaveField(this._initialHTML || '');
    this._imgCount = this.editable.querySelectorAll('img').length;
    this._history = [this._snapshot()];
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
    this._pluginEntries = Object.create(null);
    this.options.plugins.forEach(function (entry) {
      var wanted = typeof entry === 'string' ? entry : entry && entry.name;
      var resolved = typeof wanted === 'string' ? (LEGACY_PLUGIN_NAMES[wanted] || wanted) : wanted;
      if (resolved !== wanted) {
        console.warn('AuroraDocs: plugin "' + wanted + '" was renamed to "' + resolved + '"');
      }
      var plugin = typeof entry === 'string' ? pluginRegistry[resolved] : entry;
      if (!plugin) { console.warn('AuroraDocs: unknown plugin "' + wanted + '"'); return; }
      // Keep the definition, not just the instance: a later profile switch may need to initialize
      // this plugin again. Inline plugin objects are kept as they were passed.
      self._pluginEntries[plugin.name] = plugin;
    });
    this._syncPluginsForMarkup();
    this._syncSkippedPlugins();
  };

  /** The profiles a plugin declares, or null when it works in every profile. */
  function pluginProfiles(plugin) {
    var profiles = plugin.profiles || plugin.markup;
    return Array.isArray(profiles) ? profiles : null;
  }

  /** Initializes one plugin for this editor, exactly once. */
  AuroraDocs.prototype._activatePlugin = function (name) {
    var self = this;
    var plugin = this._pluginEntries && this._pluginEntries[name];
    if (!plugin || this.plugins[name]) return false;
    var profiles = pluginProfiles(plugin);
    if (profiles && profiles.indexOf(this.markup) < 0) return false;
    var pluginStrings = plugin.strings && (plugin.strings[this.options.lang] || plugin.strings.en);
    if (pluginStrings) Object.assign(this._strings, pluginStrings);
    if (this._langOverrides) Object.assign(this._strings, this._langOverrides);
    this.plugins[name] = plugin;
    delete this._pluginSkipped[name];
    var known = Object.create(null);
    this.commands.forEach(function (cmd, key) { known[key] = true; });
    var opts = (this.options.pluginOptions || {})[name] || {};
    var api = plugin.init.call(plugin, this, opts);
    this._pluginApi[name] = api && typeof api === 'object' ? api : {};
    this._pluginCommands[name] = [];
    this.commands.forEach(function (cmd, key) {
      if (!known[key]) self._pluginCommands[name].push(key);
    });
    this.emit('plugin-active', { name: name, api: this._pluginApi[name] });
    this._syncSkippedPlugins();
    return true;
  };

  /**
   * Removes a plugin's commands and API when the document profile no longer supports it. The
   * plugin's editor-scoped listeners are its own to release on the 'plugin-inactive' event; the
   * global destroy hook is not called because it may belong to another editor instance.
   */
  AuroraDocs.prototype._deactivatePlugin = function (name) {
    var plugin = this.plugins[name];
    if (!plugin) return false;
    var commands = this._pluginCommands[name] || [];
    commands.forEach(function (key) { this.commands.delete(key); }, this);
    var api = this._pluginApi[name];
    if (api && typeof api.destroy === 'function') {
      try { api.destroy.call(api, this); } catch (err) { console.error('AuroraDocs plugin cleanup failed:', err); }
    }
    delete this.plugins[name];
    delete this._pluginApi[name];
    delete this._pluginCommands[name];
    this.emit('plugin-inactive', { name: name });
    this._syncSkippedPlugins();
    return true;
  };

  /** Activates plugins the new profile supports and unloads those it does not. */
  AuroraDocs.prototype._syncPluginsForMarkup = function () {
    if (!this._pluginEntries) return;
    var self = this;
    Object.keys(this._pluginEntries).forEach(function (name) {
      var plugin = self._pluginEntries[name];
      var profiles = pluginProfiles(plugin);
      var supported = !profiles || profiles.indexOf(self.markup) >= 0;
      if (supported) {
        if (self.plugins[name]) return;
        self._activatePlugin(name);
      } else {
        if (self.plugins[name]) self._deactivatePlugin(name);
        if (!self._pluginSkipped[name]) self._pluginSkipped[name] = profiles.slice();
      }
    });
    this._syncSkippedPlugins();
  };

  /** Publishes the profile-skipped plugins on the root, so a host and its CSS can explain them. */
  AuroraDocs.prototype._syncSkippedPlugins = function () {
    if (!this.root) return;
    var names = Object.keys(this._pluginSkipped || {});
    if (names.length) this.root.setAttribute('data-plugin-skipped', names.join(' '));
    else this.root.removeAttribute('data-plugin-skipped');
    if (typeof this._syncProfileBadge === 'function') this._syncProfileBadge();
  };

  /** Active and profile-skipped plugins, with the profiles each skipped plugin supports. */
  AuroraDocs.prototype.pluginStatus = function () {
    var skipped = {};
    Object.keys(this._pluginSkipped || {}).forEach(function (name) {
      skipped[name] = (this._pluginSkipped[name] || []).slice();
    }, this);
    return { active: Object.keys(this.plugins), skipped: skipped, markup: this.markup };
  };
  AuroraDocs.prototype.getSkippedPlugins = function () { return this.pluginStatus().skipped; };


  /**
   * The document contract a host can show to a writer: profile, allowed link types, active and
   * skipped plugins, and the save-metadata schema the reference endpoints understand.
   */
  AuroraDocs.prototype.profileInfo = function () {
    var status = this.pluginStatus();
    return {
      markup: this.markup,
      linkTypes: linkTypesFor(this.markup, this.options.markupLinkTypes),
      activePlugins: status.active,
      skippedPlugins: status.skipped,
      metadataVersion: 1
    };
  };

  /** Keeps the small status-bar profile button in step with the document contract. */
  AuroraDocs.prototype._syncProfileBadge = function () {
    if (!this.profileBtn) return;
    var info = this.profileInfo();
    var skipped = Object.keys(info.skippedPlugins).length;
    var name = this.markup === 'plain' ? this.t('profilePlain') : this.markup === 'email' ? this.t('profileEmail') : this.t('profileHtml');
    this.profileBtn.textContent = name + (skipped ? ' · ' + skipped : '');
    this.profileBtn.title = this.t('profileBadgeTitle', { markup: name })
      + (skipped ? ' ' + this.t('pluginsSkipped') + ': ' + skipped : '');
    this.profileBtn.setAttribute('aria-label', this.profileBtn.title);
    this.profileBtn.setAttribute('data-markup', this.markup);
  };

  /* ---------- content ---------- */

  AuroraDocs.prototype._setEditableHTML = function (html) {
    var clean = this._markupOut(html || '');
    AuroraDocs.setHTML(this.editable, clean);
    this._normaliseRoot();
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /** Returns sanitised HTML. Pass pretty=true to indent it for code view. */
  AuroraDocs.prototype.getHTML = function (pretty) {
    if (this.mode === 'code') return this._markupOut(this._sourceGet());
    // Column-resize handles are editor chrome: strip them from a copy before saving.
    // The caret anchor that live inline conversion leaves after a converted element is editor chrome too.
    var html = this._markupOut(this._contentHTML().replace(/\u200B/g, ''));
    if (pretty) html = html.replace(/></g, '>\n<');
    return html;
  };

  AuroraDocs.prototype.setHTML = function (html, opts) {
    if (!(opts && opts.quiet)) this._warnContentLoss(html, 'setHTML');
    this._pushHistory();
    if (this.mode === 'code') this._sourceSet(this._markupOut(html));
    else this._setEditableHTML(html);
    // Keep the picture count in step with replaced content, so the next edit still sweeps frames.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
    return this;
  };

  /**
   * The serialisation pipeline: sanitise, then write the document in the editor's markup profile.
   * 'plain' reduces it to text in <p> elements, 'email' to markup a newsletter client can render.
   */
  AuroraDocs.prototype._markupOut = function (html) {
    var clean = this.sanitize(html);
    if (this.markup === 'plain') return plainMarkup(clean);
    if (this.markup === 'email') return emailMarkup(clean);
    return clean;
  };

  /**
   * Puts the editing surface in the profile's shape: text-only for 'plain', the normal rich area
   * for the rest. A locked or read-only editor keeps its non-editable surface.
   */
  AuroraDocs.prototype._applyEditingSurface = function () {
    if (!this.editable) return;
    var plain = this.markup === 'plain';
    this.editable.classList.toggle('aurora-plain-text', plain);
    if (this.editable.getAttribute('contenteditable') === 'false') return;
    this.editable.setAttribute('contenteditable', plain && supportsPlainTextOnly() ? 'plaintext-only' : 'true');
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
      // The server cannot tell plain or email HTML from rich HTML by looking at it: name the profile.
      if (cfg.markupField) body.append(cfg.markupField, this.markup);
      body.append('id', this.options.id);
      // Always name the profile in a header, even when the host has not configured a second field:
      // an endpoint can then reject content that does not match, and older endpoints ignore it.
      return fetch(cfg.url, {
        method: cfg.method || 'POST',
        body: body,
        credentials: 'same-origin',
        headers: { 'X-Aurora-Markup': this.markup, 'X-Aurora-Markup-Version': '1' }
      })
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

  /** A history entry: the content and the profile it was written in, so undoing a switch
   *  restores the profile as well as the words. */
  AuroraDocs.prototype._snapshot = function () {
    return { html: this._contentHTML(), markup: this.markup };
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
    var current = this._snapshot();
    var top = this._history[this._historyIndex];
    if (top && top.html === current.html && top.markup === current.markup) return;
    this._history.splice(this._historyIndex + 1);
    this._history.push(current);
    if (this._history.length > this.options.history) this._history.shift();
    this._historyIndex = this._history.length - 1;
  };
  AuroraDocs.prototype._applySnapshot = function (entry) {
    // Entries from before this change were the HTML string alone.
    var html = typeof entry === 'string' ? entry : entry.html;
    if (entry && entry.markup && entry.markup !== this.markup) this._applyMarkupProfile(entry.markup);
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
  AuroraDocs.prototype.insertHTML = function (html, opts) {
    if (!(opts && opts.quiet)) this._warnContentLoss(html, 'insertHTML');
    if (this.mode === 'code') { this._sourceReplaceSelection(html); this.afterEdit(); return; }
    // A plain-text document takes text, not markup: the paste is read for its words and its lines.
    if (this.markup === 'plain') { this._insertPlainText(plainTextFrom(html)); return; }
    var tpl = make('template');
    AuroraDocs.setHTML(tpl, this._markupOut(html));
    this.insertNode(tpl.content);
  };

  /** Inserts text as text: lines separated by <br>, never markup. */
  AuroraDocs.prototype._insertPlainText = function (text) {
    var lines = String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/\u200B/g, '').split('\n');
    var frag = document.createDocumentFragment();
    lines.forEach(function (line, idx) {
      if (idx) frag.appendChild(make('br'));
      frag.appendChild(document.createTextNode(line));
    });
    this.insertNode(frag);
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

  /**
   * Whether a command survives `markup: 'plain'`. Plain text is a whitelist: a command stays only
   * by declaring `plainSafe: true` (the file, history and view commands do), so a plugin that
   * registers a markup-inserting button after init cannot put it back on the plain bar. An explicit
   * `features` flag in the options still wins, as it does over the rest of the profile.
   */
  AuroraDocs.prototype._plainAllowed = function (cmd) {
    if (this.markup !== 'plain') return true;
    if (!cmd) return false;
    return !!cmd.plainSafe || PLAIN_SAFE.indexOf(cmd.name) >= 0 || this.options.features[cmd.name] === true;
  };

  /** Turns off every registered command the plain profile did not keep. */
  AuroraDocs.prototype._applyPlainProfile = function () {
    var self = this;
    if (this.markup !== 'plain') return;
    this.commands.forEach(function (cmd) {
      if (!self._plainAllowed(cmd)) self.features[cmd.name] = false;
    });
  };

  /** Adds a toolbar command, or a context menu hook, from a plugin. */
  AuroraDocs.prototype.addCommand = function (def) {
    if (!def || !def.name) throw new Error('addCommand needs a name');
    var cmd = Object.assign({ group: 'plugin', type: 'button' }, def);
    this.commands.set(cmd.name, cmd);
    // A command registered after init (a lazy plugin, a host script) follows the profile too.
    if (!this._plainAllowed(cmd)) this.features[cmd.name] = false;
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

  /**
   * Switches the document language at run time: 'html', 'plain' or 'email'.
   *
   * The toolbar is rebuilt for the new profile and the document is rewritten in it: a switch to
   * 'plain' drops the formatting, and switching back cannot bring it back. Options passed to
   * create() still win, so an explicit `features` flag is kept across the switch.
   */
  /**
   * What a switch to `next` would discard, or null when it discards nothing. Reported before the
   * document is rewritten, so a guard can cancel the switch: plain text flattens formatting and
   * blocks, email drops media and the class, id, srcset and sizes attributes.
   */
  /** The formatting, media and attributes `html` would lose if it were written as `next`, or null. */
  AuroraDocs.prototype._lossesIn = function (html, next) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html || '');
    var count = function (selector) { return tpl.content.querySelectorAll(selector).length; };
    var change = { formatting: 0, media: 0, attributes: 0 };
    if (next === 'plain') {
      change.formatting = count('b,strong,i,em,u,s,strike,sub,sup,code,a,table,ul,ol,li,blockquote,pre,h1,h2,h3,h4,h5,h6,hr');
      change.media = count('img,picture,video,audio,iframe,object,embed');
    } else if (next === 'email') {
      change.media = count('picture,video,audio,iframe,object,embed');
      change.attributes = count('[class],[id],[srcset],[sizes]');
      // Inline declarations an email client would drop: positioning, transforms, flex/grid and
      // anything else outside the kept set. Counting them makes the report name styling loss.
      var styling = 0;
      Array.prototype.forEach.call(tpl.content.querySelectorAll('[style]'), function (el) {
        var raw = el.getAttribute('style') || '';
        var declared = raw.split(';').filter(function (d) { return d.indexOf(':') > 0; }).length;
        var kept = emailStyle(raw);
        var keptCount = kept ? kept.split(';').length : 0;
        if (keptCount < declared) styling += declared - keptCount;
      });
      change.styling = styling;
    }
    return change.formatting || change.media || change.attributes || (change.styling || 0) ? change : null;
  };

  /**
   * Reports content handed to setHTML()/insertHTML() that the current profile cannot keep. The
   * 'markuploss' event carries { source, change } so a host can refuse the content itself.
   */
  /**
   * Browsers without contenteditable="plaintext-only" (Firefox, for example) can still add
   * formatting through their own shortcuts. When they do, flatten the edit at once and keep the
   * caret where it was, so the plain profile is a property of the document on every engine.
   */
  AuroraDocs.prototype._enforcePlainMarkup = function () {
    if (this.markup !== 'plain' || !this.editable || this._plainSweeping) return;
    // A DOM query avoids serialising the whole document on every keystroke; only the flattening
    // path below needs the HTML string.
    if (!this.editable.querySelector('b,strong,i,em,u,s,strike,sub,sup,code,span,div,table,img,h1,h2,h3,h4,h5,h6,a,ul,ol,li,blockquote,pre')) return;
    var sel = window.getSelection();
    var offset = null, node, seen = 0;
    if (sel && sel.rangeCount && this.editable.contains(sel.getRangeAt(0).startContainer)) {
      var range = sel.getRangeAt(0);
      var walker = document.createTreeWalker(this.editable, NodeFilter.SHOW_TEXT, null);
      offset = 0;
      while ((node = walker.nextNode())) {
        if (node === range.startContainer) { offset = seen + range.startOffset; break; }
        seen += node.nodeValue.length;
      }
      if (offset === null) offset = seen;
    }
    this._plainSweeping = true;
    try {
      AuroraDocs.setHTML(this.editable, plainMarkup(this._contentHTML()));
      this._imgCount = 0;
      this._normaliseRoot();
      if (offset != null) {
        var r = document.createRange(), acc = 0, placed = false;
        var texts = document.createTreeWalker(this.editable, NodeFilter.SHOW_TEXT, null), t;
        while ((t = texts.nextNode())) {
          if (acc + t.nodeValue.length >= offset) { r.setStart(t, Math.max(0, offset - acc)); r.collapse(true); placed = true; break; }
          acc += t.nodeValue.length;
        }
        if (!placed) { r.selectNodeContents(this.editable); r.collapse(false); }
        sel.removeAllRanges();
        sel.addRange(r);
        this._savedRange = r.cloneRange();
      }
    } finally {
      this._plainSweeping = false;
    }
  };

  AuroraDocs.prototype._warnContentLoss = function (html, source) {
    if (!this.editable || !html) return null;
    var change = this._lossesIn(html, this.markup);
    if (!change) return null;
    change.from = this.markup;
    change.to = this.markup;
    change.autosave = !!this.options.autosave;
    change.drafts = !!this.options.drafts;
    this.emit('markuploss', { source: source, change: change });
    // Every event carries the report; a repeated identical toast is throttled so a host that
    // writes content in a loop does not bury the page in warnings.
    var key = source + ':' + JSON.stringify(change);
    var now = Date.now();
    this._lossNotice = this._lossNotice || { key: '', at: 0 };
    if (this._lossNotice.key !== key || now - this._lossNotice.at > 4000) {
      this._lossNotice = { key: key, at: now };
      this.notify(this.t('markupContentLossWarn', { source: source }), 'error', 8000);
    }
    return change;
  };

  AuroraDocs.prototype._markupLosses = function (next) {
    if (next === this.markup || !this.editable) return null;
    var source = this.mode === 'code' ? this._sourceGet() : this._contentHTML();
    var change = this._lossesIn(source, next);
    if (!change) return null;
    change.from = this.markup;
    change.to = next;
    // Autosave and drafts write the converted document on the next tick, so a guard can tell the
    // host which stored copies will lose the formatting too.
    change.autosave = !!this.options.autosave;
    change.drafts = !!this.options.drafts;
    return change;
  };

  /** Sets the profile, its features and the UI around it, without touching the content. */
  AuroraDocs.prototype._applyMarkupProfile = function (next) {
    var previous = this.markup;
    this.markup = next;
    this.options.markup = next;
    this.features = merge(merge(FEATURE_DEFAULTS, markupFeatures(next)), this.options.features);
    // Plain text keeps only the commands that opted in, not just the core ones the profile lists.
    this._applyPlainProfile();
    if (!this.editable || !this.root) return this;
    this.root.setAttribute('data-markup', next);
    this._applyEditingSurface();
    // A plugin may exist only in some profiles (forms in HTML, for example). Initialize or unload
    // it before the core commands are refreshed, so the new bar reflects the new profile.
    this._syncPluginsForMarkup();
    // Re-registering the core commands is what brings a command the profile turned off back.
    if (typeof this._refreshCoreCommands === 'function') {
      this._refreshCoreCommands();
      // Re-registration gives a grouped command back its place on the bar. Grouping again hides the
      // members the menus own, so switching profiles cannot leave Image or Table on the bar beside
      // the Insert menu that also lists them.
      if (this.options.toolbarMenus && !this._ribbonOn() && !this._toolbarGroups()
        && this._groupToolbar()) this._renderToolbar();
    }
    if (previous && previous !== next) this.emit('markup', { from: previous, to: next });
  };

  /**
   * Rewrites the content for `next` and records both sides in history, so the switch can be undone.
   * `opts.quiet` skips the persistence warning (used once the caller has already warned).
   */
  AuroraDocs.prototype._commitMarkup = function (next, change, opts) {
    if (next === this.markup) return this;
    // Capture the document and the profile it is in before anything is rewritten: undo restores both.
    this._pushHistory();
    this._applyMarkupProfile(next);
    if (!this.editable || !this.root) return this;
    // In source view the source owns the document, including edits the WYSIWYG copy behind it has
    // not seen. Rewriting the editable there would leave the visible HTML in the old profile and
    // discard what was typed, so the source is rewritten and the hidden copy is brought into step.
    var rewritten = this.mode === 'code' ? this._markupOut(this._sourceGet()) : this._markupOut(this._contentHTML());
    if (this.mode === 'code') {
      this._sourceSet(rewritten);
      this._setEditableHTML(rewritten);
      this._imgCount = this.editable.querySelectorAll('img').length;
    } else {
      AuroraDocs.setHTML(this.editable, rewritten);
      this._normaliseRoot();
      if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
    }
    this._pushHistory();
    this.afterEdit();
    // An unguarded switch that autosave or a draft will write out leaves the writer with no report
    // at all, so say once that the stored copies now hold the converted document.
    if (change && !(opts && opts.quiet) && !(change.guarded)
      && (change.autosave || change.drafts)) {
      this.notify(this.t('markupPersistWarn'), 'error', 8000);
    }
    return this;
  };

  AuroraDocs.prototype.setMarkup = function (mode) {
    var next = normalizeMarkup(mode);
    if (next === this.markup) return this;
    var change = this._markupLosses(next);
    // A switch that would discard formatting asks first when the host opted in, and a callback that
    // returns false cancels it. Both run before anything is rewritten, so cancelling changes nothing.
    // With confirmMarkup: 'dialog' the editor's own dialog is async; requestMarkup() owns that path.
    if (change && this.options.confirmMarkup === 'dialog') {
      if (typeof this.requestMarkup === 'function') this.requestMarkup(next);
      return this;
    }
    if (change && this.options.confirmMarkup && typeof window.confirm === 'function'
      && !window.confirm(this.t('markupConfirm'))) return this;
    if (change && typeof this.options.onMarkupChange === 'function'
      && this.options.onMarkupChange.call(this, change, this) === false) return this;
    if (change) change.guarded = !!(this.options.confirmMarkup
      || typeof this.options.onMarkupChange === 'function');
    return this._commitMarkup(next, change);
  };

  /**
   * The awaitable form of setMarkup(): with confirmMarkup: 'dialog' it asks in the editor's own
   * dialog; a function value may return a promise. Resolves true when the switch was applied.
   */
  AuroraDocs.prototype.requestMarkup = function (mode) {
    var self = this;
    var next = normalizeMarkup(mode);
    if (next === this.markup) return Promise.resolve(true);
    var change = this._markupLosses(next);
    if (!change) { this._commitMarkup(next, null); return Promise.resolve(true); }
    var ask = this.options.confirmMarkup;
    var decided;
    if (typeof ask === 'function') decided = ask.call(this, change, this);
    else if (ask === 'dialog' && typeof this.openModal === 'function' && this.getModalBuilder('markupconfirm')) {
      decided = new Promise(function (resolve) {
        self.openModal('markupconfirm', { message: self.t('markupConfirm'), onClose: function (result) { resolve(result === true); } });
      });
    } else if (typeof window.confirm === 'function') decided = window.confirm(this.t('markupConfirm'));
    else decided = true;
    return Promise.resolve(decided).then(function (ok) {
      if (ok === false) return false;
      if (typeof self.options.onMarkupChange === 'function'
        && self.options.onMarkupChange.call(self, change, self) === false) return false;
      change.guarded = true;
      self._commitMarkup(next, change);
      return true;
    });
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

    ed.addEventListener('input', function (e) {
      clearTimeout(self._dirtyTimer);
      self._dirtyTimer = setTimeout(function () { self._pushHistory(); }, 400);
      // Deleting a picture (Backspace, cut, undo) leaves its frame behind. Sweeping only when the
      // number of pictures changed keeps an ordinary keystroke from rewriting every figure.
      if (self.editable.querySelectorAll('img').length !== self._imgCount) self._sweepFigures();
      // Plain typing does not need a DOM scan: only an input that formats, pastes or drops can
      // introduce markup, and an event without an inputType (a script dispatching one) is checked
      // as before. This keeps the plain hot path free of per-keystroke serialisation.
      if (self.markup === 'plain' && (!e || !e.inputType || /^format|^insertFrom(?:Paste|Drop|Composition)/i.test(e.inputType))) {
        self._enforcePlainMarkup();
      }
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
    ed.addEventListener('copy', function (e) { self._onCopy(e); });
    ed.addEventListener('keydown', function (e) {
      // Ctrl/Cmd+Shift+V: the browser fires paste next, so flag it as plain text.
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'v' || e.key === 'V')) self._pastePlain = true;
      // Space and Enter end a typed value; autolink it before the character is inserted so the
      // caret stays after the new anchor. Modifier combinations are left to shortcuts.
      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === ' ' || e.key === 'Enter')) {
        if (self._autolinkBeforeCaret()) setTimeout(function () { self.afterEdit(); }, 0);
      }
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

  /* ---------- typed-link autolink and clipboard profile ---------- */

  /** The link types this document can carry, including a host's per-profile override. */
  AuroraDocs.prototype.linkTypes = function () {
    return linkTypesFor(this.markup, this.options.markupLinkTypes);
  };

  /** Makes a typed anchor, or null when the profile does not allow that link type. */
  AuroraDocs.prototype._typedAnchor = function (found) {
    if (!found || this.linkTypes().indexOf(found.type) < 0) return null;
    var a = make('a');
    a.setAttribute('href', found.href);
    a.textContent = found.text;
    return a;
  };

  /**
   * Converts the word just before the caret into a typed link when Space or Enter ends it. Runs
   * only in the visible editor, outside an existing link or code, and only when `autolink` is on.
   * Returns true when the caret is now after a new anchor.
   */
  AuroraDocs.prototype._autolinkBeforeCaret = function () {
    if (this.options.autolink === false || this.markup === 'plain' || this._readOnly || this._locked) return false;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    var range = sel.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== 3) return false;
    var node = range.startContainer;
    var parent = node.parentNode;
    while (parent && parent !== this.editable) {
      if (/^(A|CODE|PRE)$/.test(parent.nodeName)) return false;
      parent = parent.parentNode;
    }
    var before = node.nodeValue.slice(0, range.startOffset);
    var match = /([^\s]+)$/.exec(before);
    if (!match) return false;
    // Only a value that is the whole block becomes a link. A URL inside a sentence is left alone;
    // otherwise ordinary prose such as "length.Typing" is mistaken for a host name as it is typed.
    if (before.slice(0, before.length - match[1].length).trim()) return false;
    var found = detectLink(match[1]);
    var anchor = this._typedAnchor(found);
    if (!anchor) return false;
    this._pushHistory();
    var r = document.createRange();
    r.setStart(node, before.length - match[1].length);
    r.setEnd(node, range.startOffset);
    r.deleteContents();
    r.insertNode(anchor);
    var after = document.createRange();
    after.setStartAfter(anchor);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    this._savedRange = after.cloneRange();
    return true;
  };

  /**
   * Copies the selection with the source profile attached. A paste from another profile is then
   * a known conversion rather than an unexplained loss: it is announced (and converted by the
   * target's own insertHTML path) instead of silently changing the document's contract.
   */
  AuroraDocs.prototype._onCopy = function (e) {
    if (!this.editable || !e.clipboardData) return;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    var range = sel.getRangeAt(0);
    if (range.collapsed || !this.editable.contains(range.commonAncestorContainer)) return;
    var holder = make('div');
    holder.setAttribute('data-aurora-markup', this.markup);
    holder.appendChild(range.cloneContents());
    e.clipboardData.setData('text/html', holder.outerHTML);
    e.clipboardData.setData('text/plain', sel.toString());
    e.preventDefault();
  };

  /** Reads the profile wrapper a copy wrote, returning { html, markup } with the wrapper removed. */
  function clipboardMarkup(html) {
    if (!html) return { html: html, markup: null };
    var tpl = make('template');
    AuroraDocs.setHTML(tpl, html);
    var first = tpl.content.firstElementChild;
    if (!first || !first.hasAttribute || !first.hasAttribute('data-aurora-markup')) return { html: html, markup: null };
    var markup = normalizeMarkup(first.getAttribute('data-aurora-markup'));
    var out = '';
    Array.prototype.forEach.call(first.childNodes, function (n) { out += n.nodeType === 1 ? n.outerHTML : (n.nodeValue || ''); });
    return { html: out, markup: markup };
  }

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
    // A plain-text document takes no markup, and no pasted picture either.
    if (this.markup === 'plain') {
      html = '';
      if (images.length) { e.preventDefault(); return; }
    }
    var plain = !!this._pastePlain;
    this._pastePlain = false;
    var source = clipboardMarkup(plain ? '' : html);
    if (source.markup && source.markup !== this.markup) {
      // Name what the conversion costs as well as the two profiles. The status slot is an
      // aria-live output, so the same report is announced to a screen reader.
      var clipboardChange = this._lossesIn(source.html, this.markup);
      if (clipboardChange) {
        clipboardChange.from = source.markup;
        clipboardChange.to = this.markup;
      }
      this.emit('markupclipboard', { from: source.markup, to: this.markup, change: clipboardChange });
      this.notify(this.t('markupClipboard', { from: source.markup, to: this.markup }), 'info', 3500);
    }
    html = source.html;
    var ctx = { html: html, text: text, event: e, handled: false, plain: plain };
    for (var i = 0; i < this._pasteHandlers.length; i++) {
      var r = this._pasteHandlers[i].call(this, ctx, this);
      if (r === true || ctx.handled) { e.preventDefault(); return; }
    }
    e.preventDefault();
    if (ctx.html) {
      // A paste is a user conversion, not a host API call: the profile's own paste handling is
      // the report, so this does not add a second warning on every rich paste.
      this.insertHTML(ctx.html, { quiet: true });
    } else if (text) {
      var single = /\r\n?|\n/.test(text.trim()) ? null : detectLink(text.trim());
      var anchor = this.options.autolink === false ? null : this._typedAnchor(single);
      if (anchor) { this.insertNode(anchor); return; }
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
    if (this.markup === 'plain') return;      // a plain-text document holds no pictures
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
    if (!files || !files.length) {
      // A dragged selection carries HTML, not a file. Inserting it natively would skip the
      // sanitiser and the markup profile, so take it through insertHTML() at the drop point.
      var types = e.dataTransfer && e.dataTransfer.types;
      if (!types || Array.prototype.indexOf.call(types, 'text/html') < 0) return;
      if (this._locked) { e.preventDefault(); return; }
      e.preventDefault();
      var dropped = e.dataTransfer.getData('text/html');
      if (!dropped) return;
      var range = null;
      if (typeof document.caretRangeFromPoint === 'function') {
        range = document.caretRangeFromPoint(e.clientX, e.clientY);
      } else if (typeof document.caretPositionFromPoint === 'function') {
        var pos = document.caretPositionFromPoint(e.clientX, e.clientY);
        if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); range.collapse(true); }
      }
      if (range && this.editable.contains(range.startContainer)) {
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        this._savedRange = range.cloneRange();
      }
      this.insertHTML(dropped);
      return;
    }
    if (this._locked) { e.preventDefault(); return; }   // a locked editor takes no drops
    if (this.markup === 'plain') { e.preventDefault(); return; }   // nor does a text-only document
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


/* ===== aurora-sanitize.js ===== */
/* AuroraDocs — sanitiser.
 * Parses HTML in an inert <template> (scripts do not run, images do not load),
 * keeps only allowlisted tags and attributes, and rejects dangerous URLs and CSS.
 * Applied to: initial content, setHTML, insertHTML, paste, save output and code view.
 *
 * The policy (tags, attributes, styles, URL schemes, limits) lives in sanitizer/rules.json.
 * build-sanitize.js writes it into the generated block below and into sanitizer/rules.php;
 * edit the JSON and run npm run build, never the block.
 */
(function (AuroraDocs) {
  'use strict';

  /* >>> generated from sanitizer/rules.json by build-sanitize.js — do not edit <<< */
  var RULES = {
    "tags": [
      "p",
      "br",
      "span",
      "div",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "del",
      "ins",
      "sub",
      "sup",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "pre",
      "code",
      "hr",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "picture",
      "figure",
      "figcaption",
      "video",
      "audio",
      "source",
      "table",
      "caption",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "colgroup",
      "col",
      "form",
      "fieldset",
      "legend",
      "label",
      "input",
      "select",
      "option",
      "optgroup",
      "textarea",
      "button",
      "datalist"
    ],
    "attrs": {
      "*": [
        "class",
        "style",
        "id",
        "title",
        "dir",
        "lang",
        "aria-describedby"
      ],
      "a": [
        "href",
        "target",
        "rel"
      ],
      "img": [
        "src",
        "srcset",
        "sizes",
        "alt",
        "width",
        "height",
        "loading",
        "decoding",
        "data-decorative",
        "data-aurora-slot",
        "data-aurora-no-resize",
        "data-rotate"
      ],
      "video": [
        "src",
        "poster",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload",
        "width",
        "height",
        "playsinline"
      ],
      "audio": [
        "src",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload"
      ],
      "source": [
        "src",
        "srcset",
        "sizes",
        "type",
        "media"
      ],
      "ol": [
        "start",
        "type"
      ],
      "li": [
        "value"
      ],
      "td": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "th": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "col": [
        "span"
      ],
      "colgroup": [
        "span"
      ],
      "form": [
        "action",
        "method",
        "target",
        "enctype",
        "autocomplete",
        "novalidate",
        "name",
        "rel"
      ],
      "fieldset": [
        "disabled",
        "name"
      ],
      "legend": [],
      "label": [
        "for"
      ],
      "input": [
        "type",
        "name",
        "value",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "checked",
        "min",
        "max",
        "step",
        "pattern",
        "autocomplete",
        "minlength",
        "maxlength",
        "size",
        "multiple",
        "accept",
        "list"
      ],
      "select": [
        "name",
        "required",
        "disabled",
        "multiple",
        "size",
        "autocomplete"
      ],
      "option": [
        "value",
        "selected",
        "disabled",
        "label"
      ],
      "optgroup": [
        "label",
        "disabled"
      ],
      "textarea": [
        "name",
        "rows",
        "cols",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "minlength",
        "maxlength",
        "autocomplete",
        "wrap"
      ],
      "button": [
        "type",
        "name",
        "value",
        "disabled",
        "formmethod",
        "formtarget",
        "formenctype",
        "formnovalidate"
      ],
      "datalist": [
        "id"
      ]
    },
    "styles": [
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "text-decoration",
      "text-align",
      "text-decoration-line",
      "width",
      "height",
      "max-width",
      "margin",
      "margin-left",
      "margin-right",
      "margin-top",
      "margin-bottom",
      "padding",
      "padding-left",
      "border",
      "vertical-align",
      "display",
      "float",
      "transform",
      "left",
      "top"
    ],
    "urlAttrs": [
      "href",
      "src",
      "poster",
      "action"
    ],
    "schemes": {
      "href": "^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)",
      "default": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|bmp)|video/|audio/))",
      "img": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|svg\\+xml|bmp)|video/|audio/))"
    },
    "dropWithContent": "^(script|style|iframe|object|embed|noscript|template|frame|frameset|applet|svg|math|link|meta|base)$",
    "dataAttrPattern": "^data-(mention|mention-id|figure-caption|note|ad-show-if)$",
    "classPattern": "^[\\w-]{1,64}$",
    "classPrefixDeny": "aurora-",
    "styleValueDeny": "url\\s*\\(|expression\\s*\\(|javascript:|@import|\\\\",
    "transformPattern": "^rotate\\(\\s*-?\\d{1,3}(\\.\\d+)?deg\\s*\\)$",
    "youtubeEmbed": "^https://www.youtube-nocookie.com/embed/[A-Za-z0-9_-]{11}$",
    "youtubeAttrs": [
      "src",
      "width",
      "height",
      "title",
      "allow",
      "allowfullscreen",
      "frameborder",
      "loading",
      "referrerpolicy"
    ]
  };
  /* <<< generated <<< */

  // A deep copy, so one instance's sanitize overrides cannot change the shared policy.
  var DEFAULT_ALLOWED = {
    tags: RULES.tags.slice(),
    attrs: (function () {
      var out = {};
      Object.keys(RULES.attrs).forEach(function (k) { out[k] = RULES.attrs[k].slice(); });
      return out;
    })(),
    styles: RULES.styles.slice()
  };

  var URL_ATTRS = {};
  RULES.urlAttrs.forEach(function (a) { URL_ATTRS[a] = 1; });

  // data: is limited to image, video and audio. SVG is allowed only as an <img> source: it cannot
  // run in an image, and shipped templates carry an inline SVG logo. A link to an SVG data: URL is
  // refused, because a URL that can be navigated to is the form that matters. Inline <svg> markup is
  // dropped as an active-content vector in every case.
  var SAFE_SCHEME = new RegExp(RULES.schemes.default, 'i');
  var SAFE_SCHEME_IMG = new RegExp(RULES.schemes.img, 'i');
  var DROP_WITH_CONTENT = new RegExp(RULES.dropWithContent, 'i');
  var DATA_ATTR = new RegExp(RULES.dataAttrPattern);
  var CLASS_PATTERN = new RegExp(RULES.classPattern);
  var CLASS_PREFIX_DENY = RULES.classPrefixDeny;
  var STYLE_VALUE_DENY = new RegExp(RULES.styleValueDeny, 'i');
  var TRANSFORM_OK = new RegExp(RULES.transformPattern, 'i');

  function mergeAllowed(custom) {
    if (!custom) return DEFAULT_ALLOWED;
    var out = { tags: DEFAULT_ALLOWED.tags.slice(), attrs: {}, styles: DEFAULT_ALLOWED.styles.slice() };
    Object.keys(DEFAULT_ALLOWED.attrs).forEach(function (k) { out.attrs[k] = DEFAULT_ALLOWED.attrs[k].slice(); });
    if (custom.addTags) out.tags = out.tags.concat(custom.addTags);
    if (custom.removeTags) {
      out.tags = out.tags.filter(function (t) { return custom.removeTags.indexOf(t) < 0; });
      // iframe is special-cased rather than listed, so removing it has to be recorded separately.
      out.noIframes = custom.removeTags.indexOf('iframe') >= 0;
    }
    if (custom.addAttrs) Object.keys(custom.addAttrs).forEach(function (k) {
      out.attrs[k] = (out.attrs[k] || []).concat(custom.addAttrs[k]);
    });
    if (custom.addStyles) out.styles = out.styles.concat(custom.addStyles);
    return out;
  }

  /** True when the URL is safe. allowSvgData is set only for an <img> source (see SAFE_SCHEME_IMG). */
  function safeUrl(value, allowSvgData) {
    var v = String(value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!v) return false;
    if (/^(javascript|vbscript|livescript):/i.test(v)) return false;
    var scheme = allowSvgData ? SAFE_SCHEME_IMG : SAFE_SCHEME;
    if (/^data:/i.test(v)) return scheme.test(v);
    return /^(https?:|mailto:|tel:|sms:|#|\/|\.|[^:]*$)/i.test(v) || scheme.test(v);
  }

  // srcset is a comma-separated list of URLs with descriptors, so safeUrl cannot check it as one
  // string. Each candidate's URL must be relative or http(s): never data:, javascript: or another
  // scheme. A descriptor must be a positive number with w or x, and each may appear once; a list
  // with no useful bound is refused so a pasted attribute cannot make the browser guess.
  // (A data: image still travels through the single src attribute, which safeUrl checks.)
  var MAX_SRCSET_CANDIDATES = 12;
  function safeSrcset(value) {
    var parts = String(value || '').split(',');
    if (parts.length > MAX_SRCSET_CANDIDATES) return false;
    var seen = Object.create(null);
    for (var i = 0; i < parts.length; i++) {
      var tokens = parts[i].trim().split(/\s+/);
      if (!tokens.length || tokens.length > 2) return false;
      var url = tokens[0];
      if (!url || /[\u0000-\u001F\u007F]/.test(url)) return false;
      if (/^data:/i.test(url)) return false;
      if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:/i.test(url)) return false;
      if (tokens.length === 2) {
        var d = tokens[1];
        if (!/^\d+(?:\.\d+)?[wx]$/.test(d) || parseFloat(d) <= 0 || seen[d]) return false;
        seen[d] = true;
      }
    }
    return true;
  }

  function filterStyle(css, allowedProps) {
    var kept = [];
    String(css || '').split(';').forEach(function (decl) {
      var idx = decl.indexOf(':');
      if (idx < 0) return;
      var prop = decl.slice(0, idx).trim().toLowerCase();
      var val = decl.slice(idx + 1).trim();
      if (allowedProps.indexOf(prop) < 0) return;
      // no url(), expression(), or escapes that could hide them
      if (STYLE_VALUE_DENY.test(val)) return;
      if (!val) return;
      // transform is kept only as one rotate(<angle>) with a plain number and deg, nothing else.
      if (prop === 'transform' && !TRANSFORM_OK.test(val)) return;
      kept.push(prop + ': ' + val);
    });
    return kept.join('; ');
  }

  // The only iframe that may pass: a YouTube embed, with its own host and a bare 11-character video ID.
  // Any other iframe is still removed. The attributes an embed may keep are fixed here as well.
  var YT_EMBED = new RegExp(RULES.youtubeEmbed);
  var YT_ATTRS = RULES.youtubeAttrs;

  function cleanYouTubeIframe(el) {
    var src = (el.getAttribute('src') || '').trim();
    if (!YT_EMBED.test(src)) return false;
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      if (YT_ATTRS.indexOf(attr.name.toLowerCase()) < 0) el.removeAttribute(attr.name);
    });
    el.setAttribute('src', src);
    el.setAttribute('loading', 'lazy');
    el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    el.setAttribute('allowfullscreen', '');
    el.removeAttribute('srcdoc');
    return true;
  }

  function cleanNode(node, cfg, allowTags, depth) {
    if (depth > 200) { node.parentNode && node.parentNode.removeChild(node); return; }
    var child = node.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child.nodeType === 8) { // comment
        node.removeChild(child);
      } else if (child.nodeType === 1) {
        var name = child.nodeName.toLowerCase();
        if (name === 'iframe') {
          // Only a YouTube embed is kept, with its attributes fixed. Any other iframe is removed,
          // and a host that removes iframe from the allowlist removes embeds with them.
          if (cfg.noIframes || !cleanYouTubeIframe(child)) node.removeChild(child);
        } else if (DROP_WITH_CONTENT.test(name)) {
          node.removeChild(child);
        } else if (allowTags.indexOf(name) < 0) {
          // unknown wrapper: keep its text, drop the tag
          cleanNode(child, cfg, allowTags, depth + 1);
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
        } else {
          cleanAttributes(child, name, cfg);
          cleanNode(child, cfg, allowTags, depth + 1);
        }
      } else if (child.nodeType !== 3) {
        node.removeChild(child);
      }
      child = next;
    }
  }

  function cleanAttributes(el, name, cfg) {
    var allowed = (cfg.attrs['*'] || []).concat(cfg.attrs[name] || []);
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      var an = attr.name.toLowerCase();
      if (an.indexOf('on') === 0 || allowed.indexOf(an) < 0 && !DATA_ATTR.test(an)) {
        el.removeAttribute(attr.name);
        return;
      }
      // The conditional selector decides behaviour later, so pin it to a field name and value.
      if (an === 'data-ad-show-if' &&
          !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}=[^\u0000-\u001F\u007F<>]{0,160}$/.test(attr.value)) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'style') {
        var st = filterStyle(attr.value, cfg.styles);
        if (st) el.setAttribute('style', st); else el.removeAttribute('style');
        return;
      }
      if (URL_ATTRS[an] && !safeUrl(attr.value, an === 'src' && name === 'img')) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'srcset' && !safeSrcset(attr.value)) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'target' && attr.value === '_blank') el.setAttribute('rel', 'noopener noreferrer');
      if (an === 'class') {
        var cls = attr.value.split(/\s+/).filter(function (c) {
          return CLASS_PATTERN.test(c) && c.indexOf(CLASS_PREFIX_DENY) !== 0;
        });
        if (cls.length) el.setAttribute('class', cls.join(' ')); else el.removeAttribute('class');
      }
    });
    if (name === 'a' && el.getAttribute('target') && el.getAttribute('target') !== '_blank' && el.getAttribute('target') !== '_self') {
      el.removeAttribute('target');
    }
    cleanFormAttributes(el, name);
  }

  // Form controls are allowed so the forms plugin can save a real form. The attributes that decide
  // where data goes or what a control does are pinned to a short safe set; everything else is just
  // text. Form controls never execute script, and a URL-valued action still goes through safeUrl().
  var FORM_TAGS = { form: 1, fieldset: 1, legend: 1, label: 1, input: 1, select: 1, option: 1,
    optgroup: 1, textarea: 1, button: 1, datalist: 1 };
  var INPUT_TYPES = { text: 1, email: 1, search: 1, tel: 1, url: 1, number: 1, range: 1, date: 1,
    time: 1, 'datetime-local': 1, month: 1, week: 1, color: 1, checkbox: 1, radio: 1, submit: 1,
    reset: 1, button: 1 };
  var FORM_ENCTYPES = { 'application/x-www-form-urlencoded': 1, 'multipart/form-data': 1, 'text/plain': 1 };
  var FORM_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/;
  function dropInvalid(el, attr, ok) { if (!ok) el.removeAttribute(attr); }
  function cleanFormAttributes(el, name) {
    if (!FORM_TAGS[name]) return;
    if (name === 'form') {
      var method = String(el.getAttribute('method') || '').toLowerCase();
      if (method && method !== 'get' && method !== 'post') el.removeAttribute('method');
      var target = el.getAttribute('target');
      if (target && ['_self', '_blank', '_parent', '_top'].indexOf(target) < 0) el.removeAttribute('target');
      var enctype = String(el.getAttribute('enctype') || '').toLowerCase();
      if (enctype && !FORM_ENCTYPES[enctype]) el.removeAttribute('enctype');
      if (el.getAttribute('target') === '_blank') el.setAttribute('rel', 'noopener noreferrer');
    }
    if (name === 'input') {
      var type = String(el.getAttribute('type') || 'text').toLowerCase();
      if (!INPUT_TYPES[type]) el.removeAttribute('type');
      else if (type !== 'text') el.setAttribute('type', type);
    }
    if (name === 'button') {
      var btype = String(el.getAttribute('type') || 'submit').toLowerCase();
      if (btype !== 'submit' && btype !== 'reset' && btype !== 'button') el.removeAttribute('type');
      var bmethod = String(el.getAttribute('formmethod') || '').toLowerCase();
      if (bmethod && bmethod !== 'get' && bmethod !== 'post') el.removeAttribute('formmethod');
      var btarget = el.getAttribute('formtarget');
      if (btarget && ['_self', '_blank', '_parent', '_top'].indexOf(btarget) < 0) el.removeAttribute('formtarget');
    }
    if (name === 'input' || name === 'select' || name === 'textarea' || name === 'button') {
      var fieldName = el.getAttribute('name');
      if (fieldName !== null) dropInvalid(el, 'name', FORM_NAME.test(fieldName));
    }
    ['rows', 'cols', 'size', 'minlength', 'maxlength', 'span'].forEach(function (attr) {
      if (!el.hasAttribute(attr)) return;
      var n = Number(el.getAttribute(attr));
      if (!isFinite(n) || n < 0 || n > 10000) el.removeAttribute(attr);
      else el.setAttribute(attr, String(Math.floor(n)));
    });
    ['min', 'max', 'step'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v !== null && (v.length > 40 || /[\u0000-\u001F\u007F<>]/.test(v))) el.removeAttribute(attr);
    });
    var pattern = el.getAttribute('pattern');
    if (pattern !== null && (pattern.length > 200 || /[\u0000-\u001F\u007F]/.test(pattern))) el.removeAttribute('pattern');
    var list = el.getAttribute('list');
    if (list !== null && !FORM_NAME.test(list)) el.removeAttribute('list');
    var forId = el.getAttribute('for');
    if (forId !== null && !FORM_NAME.test(forId)) el.removeAttribute('for');
  }

  /**
   * Sanitises an HTML string. Reuses the instance config through options.sanitize. Pass a DOM
   * document as the third argument to run without a browser (Node with jsdom or linkedom).
   */
  AuroraDocs.sanitize = function (html, custom, doc) {
    var cfg = mergeAllowed(custom);
    var d = doc || document;
    var tpl = d.createElement('template');
    // The sink used to parse untrusted markup; under Trusted Types it needs the editor's policy.
    // The sanitiser also runs on its own (server tests, jsdom), where the helper may not exist.
    var markup = String(html == null ? '' : html);
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(tpl, markup);
    else tpl.innerHTML = markup;
    var frag = tpl.content;
    cleanNode(frag, cfg, cfg.tags, 0);
    // Editing area roots that are not blocks would break layout; keep the rest.
    var wrap = d.createElement('div');
    wrap.appendChild(frag);
    return wrap.innerHTML;
  };

  AuroraDocs.DEFAULT_ALLOWED = DEFAULT_ALLOWED;
})(window.AuroraDocs);


/* ===== aurora-format.js ===== */
/* AuroraDocs — formatting engine.
 * All edits are DOM operations on Ranges. Nothing here calls document.execCommand().
 *   - inline tags (bold, italic, ...) and style spans (colour, font, size) are
 *     applied by wrapping text nodes; removal splits ancestors around the text.
 *   - block types, alignment, nested lists and indentation work on the nearest block.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var ZWSP = '\u200B';

  var TAG_FOR = { bold: 'strong', italic: 'em', underline: 'u', strike: 's', sub: 'sub', sup: 'sup', code: 'code' };
  var BLOCK_NAMES = ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'PRE', 'TD', 'TH', 'FIGCAPTION', 'DIV', 'DT', 'DD'];
  var STRIP_TAGS = ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'INS', 'SUB', 'SUP', 'CODE', 'SPAN', 'FONT', 'MARK', 'A'];

  /* ---------- DOM helpers ---------- */

  function tagPred(names) {
    return function (el) { return el.nodeType === 1 && names.indexOf(el.nodeName) >= 0; };
  }
  function stylePred(prop) {
    return function (el) { return el.nodeType === 1 && el.nodeName === 'SPAN' && el.style.getPropertyValue(prop) !== ''; };
  }

  function findAncestor(node, pred, stop) {
    var n = node.parentNode;
    while (n && n !== stop) {
      if (pred(n)) return n;
      n = n.parentNode;
    }
    return null;
  }

  // Splits `stop` so that everything after `node` (within stop) moves to a clone placed after stop.
  function splitAfter(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.nextSibling) {
        var clone = parent.cloneNode(false);
        while (cur.nextSibling) clone.appendChild(cur.nextSibling);
        parent.parentNode.insertBefore(clone, parent.nextSibling);
      }
      cur = parent;
    }
  }
  // Mirror of splitAfter: everything before `node` moves to a clone placed before stop.
  function splitBefore(node, stop) {
    var cur = node;
    while (cur !== stop) {
      var parent = cur.parentNode;
      if (cur.previousSibling) {
        var clone = parent.cloneNode(false);
        while (cur.previousSibling) clone.insertBefore(cur.previousSibling, clone.firstChild);
        parent.parentNode.insertBefore(clone, parent);
      }
      cur = parent;
    }
  }
  // After this, `stop` contains only the ancestry of `node`.
  function isolate(node, stop) {
    splitAfter(node, stop);
    splitBefore(node, stop);
    return stop;
  }

  function unwrap(el) {
    var parent = el.parentNode;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  function onlyStyleLeft(el) {
    if (el.getAttribute('style') === '') el.removeAttribute('style');
    return el.attributes.length === 0;
  }

  function sameAttrs(a, b) {
    if (a.attributes.length !== b.attributes.length) return false;
    for (var i = 0; i < a.attributes.length; i++) {
      var at = a.attributes[i];
      if (b.getAttribute(at.name) !== at.value) return false;
    }
    return true;
  }

  function wrapNodes(nodes, makeEl) {
    var last = null;
    nodes.forEach(function (n) {
      var prev = n.previousSibling;
      var proto = makeEl();
      if (last && last.parentNode === n.parentNode && last.nextSibling === n) {
        last.appendChild(n);
        return;
      }
      if (prev && prev.nodeType === 1 && prev.nodeName === proto.nodeName && sameAttrs(prev, proto)) {
        prev.appendChild(n);
        last = prev;
        return;
      }
      n.parentNode.insertBefore(proto, n);
      proto.appendChild(n);
      last = proto;
    });
  }

  // Text nodes wholly inside range, with boundary text nodes split so each node is fully in or out.
  function textNodesInRange(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) root = root.parentNode;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var candidates = [];
    var n;
    while ((n = walker.nextNode())) {
      if (range.intersectsNode(n)) candidates.push(n);
    }
    var out = [];
    candidates.forEach(function (node) {
      var s = node === range.startContainer ? range.startOffset : 0;
      var e = node === range.endContainer ? range.endOffset : node.length;
      if (e <= s || e === 0 || s >= node.length) return;
      if (e < node.length) node.splitText(e);
      var target = s > 0 ? node.splitText(s) : node;
      if (target.length) out.push(target);
    });
    return out;
  }

  function nearestBlock(editable, node) {
    var n = node.nodeType === 3 ? node.parentNode : node;
    while (n && n !== editable) {
      if (n.nodeType === 1 && BLOCK_NAMES.indexOf(n.nodeName) >= 0) return n;
      n = n.parentNode;
    }
    return null;
  }

  function sameSelectedLines(a, b) { return a === b; }

  /* ---------- selection helpers (used by the formatter) ---------- */

  P._rangeForFormat = function () {
    var r = this._currentRange();
    if (!r) r = this._ensureRange();
    return r;
  };

  /** Collapsed carets get a zero-width marker so formatting can apply to the next typed text. */
  P._prepareInlineTargets = function (range) {
    if (range.collapsed) {
      var marker = document.createTextNode(ZWSP);
      range.insertNode(marker);
      var r = document.createRange();
      r.selectNodeContents(marker);
      this._setSelectionRange(r);
      return { nodes: [marker], collapsed: true };
    }
    return { nodes: textNodesInRange(range), collapsed: false };
  };

  P._finishInlineTargets = function (info) {
    if (!info.nodes.length) return;
    var first = info.nodes[0], last = info.nodes[info.nodes.length - 1];
    var r = document.createRange();
    if (info.collapsed) {
      r.setStart(last, last.length);
      r.collapse(true);
    } else {
      r.setStart(first, 0);
      r.setEnd(last, last.length);
    }
    this._setSelectionRange(r);
  };

  /* ---------- inline formatting ---------- */

  /** Toggles bold/italic/underline/strike/sub/sup/code on the selection. */
  P.toggleInline = function (name) {
    var tag = TAG_FOR[name];
    if (!tag) return;
    this._pushHistory();
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = tagPred([tag.toUpperCase()]);
    var ed = this.editable;
    var allActive = info.nodes.length > 0 && info.nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
    if (allActive) {
      info.nodes.forEach(function (n) { removeWrapper(n, pred, ed, function () { return true; }); });
    } else {
      info.nodes.forEach(function (n) {
        if (!findAncestor(n, pred, ed)) wrapNodes([n], function () { return document.createElement(tag); });
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  // Isolates `node` from each matching ancestor, then unwraps that ancestor.
  function removeWrapper(node, pred, stop, unwrapIt) {
    var guard = 0, a;
    while ((a = findAncestor(node, pred, stop)) && guard++ < 200) {
      isolate(node, a);
      if (unwrapIt(a)) unwrap(a);
    }
  }

  /** Applies a CSS property as an inline span over the selection. value=null removes it. */
  P.applyInlineStyle = function (prop, value) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._rangeForFormat();
    var info = this._prepareInlineTargets(range);
    var pred = stylePred(prop);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function (el) {
        el.style.removeProperty(prop);
        return onlyStyleLeft(el);
      });
    });
    if (value) {
      wrapNodes(info.nodes, function () {
        var s = document.createElement('span');
        s.style.setProperty(prop, value);
        return s;
      });
    }
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Removes all inline formatting (and links) from the selection; block styles are kept. */
  P.clearFormatting = function () {
    this._pushHistory();
    var ed = this.editable;
    var info = this._prepareInlineTargets(this._rangeForFormat());
    var pred = tagPred(STRIP_TAGS);
    info.nodes.forEach(function (n) {
      removeWrapper(n, pred, ed, function () { return true; });
    });
    this._finishInlineTargets(info);
    this.afterEdit();
  };

  /** Reports whether an inline format is active at the caret or across the whole selection. */
  P.isInlineActive = function (name) {
    var range = this._currentRange();
    if (!range) return false;
    var pred = name === 'font-family' ? null : tagPred([TAG_FOR[name].toUpperCase()]);
    if (!pred) return false;
    var ed = this.editable;
    if (range.collapsed) {
      var node = range.startContainer.nodeType === 3 ? range.startContainer : range.startContainer;
      return !!(node && node !== ed && findAncestor(node.nodeType === 3 ? node : node, pred, ed));
    }
    var nodes = textNodesProbe(range);
    return nodes.length > 0 && nodes.every(function (n) { return !!findAncestor(n, pred, ed); });
  };

  // Like textNodesInRange but without splitting, so it can be used for state checks.
  function textNodesProbe(range) {
    var root = range.commonAncestorContainer;
    if (root.nodeType === 3) return range.toString() ? [root] : [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var out = [], n;
    while ((n = walker.nextNode())) if (range.intersectsNode(n) && n.length) out.push(n);
    return out;
  }

  /* ---------- block formatting ---------- */

  /** Blocks touched by the current selection (nearest block of each text node). */
  P._selectedBlocks = function () {
    var range = this._currentRange() || this._ensureRange();
    var ed = this.editable;
    var blocks = [];
    function add(b) { if (b && blocks.indexOf(b) < 0) blocks.push(b); }
    if (range.collapsed) { add(nearestBlock(ed, range.startContainer)); return blocks; }
    textNodesProbe(range).forEach(function (n) { add(nearestBlock(ed, n)); });
    if (!blocks.length) add(nearestBlock(ed, range.startContainer));
    return blocks;
  };

  /** Sets block type: p, h1, h2, h3, h4, h5, h6, pre, or blockquote (wraps the block). */
  P.setBlockType = function (tag) {
    this._pushHistory();
    var ed = this.editable;
    this._selectedBlocks().forEach(function (block) {
      if (/^(LI|TD|TH|FIGCAPTION|DT|DD)$/.test(block.nodeName)) return;
      if (tag === 'blockquote') {
        if (block.parentNode.nodeName === 'BLOCKQUOTE') {
          unwrap(block.parentNode);
          return;
        }
        var bq = document.createElement('blockquote');
        block.parentNode.insertBefore(bq, block);
        bq.appendChild(block);
        return;
      }
      tag = tag.toLowerCase();
      if (block.nodeName.toLowerCase() === tag) return;
      var el = document.createElement(tag);
      Array.prototype.slice.call(block.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
      while (block.firstChild) el.appendChild(block.firstChild);
      block.parentNode.replaceChild(el, block);
    });
    // restore a valid selection after block replacement
    this.afterEdit();
  };

  /** Current block-type value for the toolbar: p, h1..h6, pre, blockquote. */
  P.getBlockType = function () {
    var ed = this.editable;
    var sel = this._currentRange();
    if (!sel) return 'p';
    var b = nearestBlock(ed, sel.startContainer);
    if (!b) return 'p';
    if (b.parentNode && b.parentNode.nodeName === 'BLOCKQUOTE') return 'blockquote';
    var n = b.nodeName.toLowerCase();
    return /^(h[1-6]|pre)$/.test(n) ? n : 'p';
  };

  /** text-align on each selected block. value: left | center | right | justify | '' */
  P.setAlign = function (value) {
    this._pushHistory();
    this._selectedBlocks().forEach(function (b) {
      if (value) b.style.textAlign = value; else b.style.removeProperty('text-align');
      if (b.getAttribute('style') === '') b.removeAttribute('style');
    });
    this.afterEdit();
  };

  /** Adds a CSS class to the nearest block (used by the class context-menu plugin). */
  P.setBlockClass = function (className) {
    this._pushHistory();
    var ed = this.editable;
    var range = this._currentRange();
    var target = range ? (nearestBlock(ed, range.startContainer) || null) : null;
    if (!target) return false;
    var classes = (target.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    if (className && classes.indexOf(className) < 0) classes.push(className);
    if (!className) classes = [];
    if (classes.length) target.setAttribute('class', classes.join(' ')); else target.removeAttribute('class');
    this.afterEdit();
    return true;
  };

  /* ---------- lists (nested) ---------- */

  function listParent(li) {
    var p = li.parentNode;
    return p && (p.nodeName === 'UL' || p.nodeName === 'OL') ? p : null;
  }

  // Converts one list item into a paragraph, isolating it from its list first.
  function liToParagraph(li) {
    var list = listParent(li);
    if (!list) return;
    isolate(li, list);
    var p = document.createElement('p');
    var nested = [];
    while (li.firstChild) {
      var c = li.firstChild;
      if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested.push(li.removeChild(c));
      else p.appendChild(li.removeChild(c));
    }
    if (!p.firstChild) p.appendChild(document.createElement('br'));
    // A list nested in a list item stays nested under the paragraph's position.
    var parent = list.parentNode;
    parent.insertBefore(p, list);
    nested.forEach(function (n) { parent.insertBefore(n, list); });
    parent.removeChild(list);
  }

  function replaceListTag(list, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(list.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (list.firstChild) el.appendChild(list.firstChild);
    list.parentNode.replaceChild(el, list);
    return el;
  }

  /** Toggles a bullet (UL) or numbered (OL) list over the selected blocks. */
  P.toggleList = function (type) {
    this._pushHistory();
    var tag = type === 'ol' ? 'OL' : 'UL';
    var blocks = this._selectedBlocks();
    var allSame = blocks.length > 0 && blocks.every(function (b) {
      return b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag;
    });
    if (allSame) {
      blocks.forEach(liToParagraph);
      this.afterEdit();
      return;
    }
    // Convert list items of the other type first.
    blocks.forEach(function (b) {
      var lp = b.nodeName === 'LI' && listParent(b);
      if (lp && lp.nodeName !== tag && lp.parentNode) {
        // only convert a list once, and only if it is wholly selected or the item is alone
        replaceListTag(lp, tag);
      }
    });
    var pending = this._selectedBlocks().filter(function (b) {
      return !(b.nodeName === 'LI' && listParent(b) && listParent(b).nodeName === tag);
    });
    var groups = [];
    pending.forEach(function (b) {
      if (!b.parentNode || /^(TD|TH)$/.test(b.nodeName)) return;
      var last = groups[groups.length - 1];
      if (last && last.parent === b.parentNode && last.end === b.previousElementSibling) {
        last.items.push(b);
        last.end = b;
      } else {
        groups.push({ parent: b.parentNode, items: [b], end: b });
      }
    });
    groups.forEach(function (g) {
      var list = document.createElement(tag === 'OL' ? 'ol' : 'ul');
      g.parent.insertBefore(list, g.items[0]);
      g.items.forEach(function (b) {
        if (b.nodeName === 'LI') {
          list.appendChild(b);
          return;
        }
        var li = document.createElement('li');
        while (b.firstChild) li.appendChild(b.firstChild);
        if (!li.firstChild) li.appendChild(document.createElement('br'));
        list.appendChild(li);
        b.parentNode && b.parentNode.removeChild(b);
      });
    });
    this.afterEdit();
  };

  /** Indents selected list items under the previous item, or blocks by a margin. */
  P.indent = function () { this._changeIndent(1); };
  P.outdent = function () { this._changeIndent(-1); };

  P._changeIndent = function (dir) {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    blocks.forEach(function (b) {
      if (b.nodeName === 'LI') {
        if (dir > 0) indentItem(b); else outdentItem(b);
      } else if (!/^(TD|TH)$/.test(b.nodeName)) {
        var cur = parseFloat(b.style.marginLeft) || 0;
        var next = Math.max(0, cur + dir * 40);
        if (next) b.style.marginLeft = next + 'px'; else b.style.removeProperty('margin-left');
        if (b.getAttribute('style') === '') b.removeAttribute('style');
      }
    });
    this.afterEdit();
  };

  function indentItem(li) {
    var list = listParent(li);
    var prev = li.previousElementSibling;
    if (!list || !prev || prev.nodeName !== 'LI') return;
    var subTag = list.nodeName;
    var sub = null;
    for (var c = prev.lastElementChild; c; c = c.previousElementSibling) {
      if (c.nodeName === subTag) { sub = c; break; }
    }
    if (!sub) {
      sub = document.createElement(subTag.toLowerCase());
      prev.appendChild(sub);
    }
    sub.appendChild(li);
  }

  function outdentItem(li) {
    var list = listParent(li);
    if (!list) return;
    var parentLi = list.parentNode;
    if (!parentLi || parentLi.nodeName !== 'LI') {
      liToParagraph(li);
      return;
    }
    // items after li stay nested under li, so they keep their position in the tree
    var trailing = [];
    for (var n = li.nextElementSibling; n; n = n.nextElementSibling) trailing.push(n);
    if (trailing.length) {
      var sub = document.createElement(list.nodeName.toLowerCase());
      trailing.forEach(function (t) { sub.appendChild(t); });
      li.appendChild(sub);
    }
    parentLi.parentNode.insertBefore(li, parentLi.nextSibling);
    if (!list.firstElementChild) list.parentNode.removeChild(list);
  }

  /** Class name of the block at the caret (first class), or null. */
  P.getBlockClassName = function () {
    var r = this._currentRange();
    if (!r) return null;
    var b = nearestBlock(this.editable, r.startContainer);
    if (!b) return null;
    var c = (b.getAttribute('class') || '').split(/\s+/).filter(Boolean)[0];
    return c || null;
  };

  /** True while the code view is showing. */
  P.isCodeView = function () { return this.mode === 'code'; };

  /* ---------- font helper for the toolbar indicator ---------- */

  /** Returns the computed font-family of the element at the caret (or the editable). */
  P.getFontAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    return {
      element: el.nodeName.toLowerCase(),
      family: window.getComputedStyle(el).fontFamily,
      size: window.getComputedStyle(el).fontSize
    };
  };

  /** Converts a computed colour ("rgb(r, g, b)" or "rgba(...)") to "#rrggbb", or null when transparent. */
  function rgbToHex(c) {
    if (!c) return null;
    var m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)(?:[ ,\/]+([\d.]+%?))?/i.exec(c);
    if (!m) return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null;
    if (m[4] !== undefined) {
      var a = m[4].charAt(m[4].length - 1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      if (a === 0) return null;
    }
    return '#' + [m[1], m[2], m[3]].map(function (n) { return ('0' + parseInt(n, 10).toString(16)).slice(-2); }).join('');
  }
  AuroraDocs.rgbToHex = rgbToHex;

  /** Returns the text and background colours at the caret as "#rrggbb" (null when none is set). */
  P.getColorAtCaret = function () {
    var r = this._currentRange();
    var node = r ? r.startContainer : this.editable;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !this.editable.contains(el)) el = this.editable;
    var cs = window.getComputedStyle(el);
    // Only a background set on the text itself counts; the editor surface is not a highlight.
    var bg = null, node2 = el;
    while (node2 && node2 !== this.editable && node2.nodeType === 1) {
      bg = rgbToHex(window.getComputedStyle(node2).backgroundColor);
      if (bg) break;
      node2 = node2.parentNode;
    }
    return { text: rgbToHex(cs.color) || '#000000', background: bg };
  };

  AuroraDocs.textNodesInRange = textNodesInRange;
  AuroraDocs.ZWSP = ZWSP;
})(window.AuroraDocs);


/* ===== aurora-tables.js ===== */
/* AuroraDocs — table editing.
 * Works on a grid model built from the DOM so rowspan/colspan are respected.
 * Operations: insert/delete row and column, merge across, merge down, merge a
 * rectangular selection, split a merged cell, toggle thead / tfoot, delete table.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  // The lite build leaves this file out; the table command, the table dialog and the
  // table context menu check this flag and stay out of the UI when it is not set.
  AuroraDocs.hasTables = true;

  /** Builds a grid: grid[r][c] = cell element (merged cells repeat the same element). */
  function buildGrid(table) {
    var rows = Array.prototype.slice.call(table.rows);
    var grid = [];
    rows.forEach(function (tr, r) {
      grid[r] = grid[r] || [];
      var c = 0;
      Array.prototype.slice.call(tr.cells).forEach(function (cell) {
        while (grid[r][c]) c++;
        var rs = Math.max(1, cell.rowSpan | 0), cs = Math.max(1, cell.colSpan | 0);
        for (var i = 0; i < rs; i++) {
          grid[r + i] = grid[r + i] || [];
          for (var j = 0; j < cs; j++) grid[r + i][c + j] = cell;
        }
        c += cs;
      });
    });
    var width = 0;
    grid.forEach(function (row) { width = Math.max(width, row.length); });
    for (var i = 0; i < grid.length; i++) {
      for (var j = 0; j < width; j++) if (!grid[i][j]) grid[i][j] = null;
    }
    return { grid: grid, rows: rows.length, cols: width };
  }

  function cellPos(table, cell) {
    var g = buildGrid(table).grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (g[r][c] === cell) return { r: r, c: c };
    }
    return null;
  }

  function newCell(sectionTag) {
    var td = document.createElement(sectionTag === 'TH' ? 'th' : 'td');
    td.appendChild(document.createElement('br'));
    return td;
  }

  function tableOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TABLE') return n;
      n = n.parentNode;
    }
    return null;
  }

  function cellOf(node, editable) {
    var n = node && node.nodeType === 1 ? node : node && node.parentNode;
    while (n && n !== editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') return n;
      n = n.parentNode;
    }
    return null;
  }

  function sectionOf(table, name) {
    return Array.prototype.find.call(table.children, function (el) { return el.nodeName === name; }) || null;
  }

  // Returns a rectangle {r1,c1,r2,c2} covering `cells` in the grid.
  function bounding(model, cells) {
    var r1 = Infinity, c1 = Infinity, r2 = -1, c2 = -1;
    var g = model.grid;
    for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) {
      if (cells.indexOf(g[r][c]) >= 0) {
        r1 = Math.min(r1, r); c1 = Math.min(c1, c); r2 = Math.max(r2, r); c2 = Math.max(c2, c);
      }
    }
    return { r1: r1, c1: c1, r2: r2, c2: c2 };
  }

  P._tableAt = function () {
    var r = this._currentRange();
    if (!r) return null;
    return tableOf(r.startContainer, this.editable);
  };

  /** Cells selected by a rectangle, or the current cell when there is no selection. */
  P._selectedCells = function () {
    var table = this._tableAt();
    if (!table) return [];
    var sel = window.getSelection();
    var cells = [];
    if (this._cellSelection && this._cellSelection.table === table) return this._cellSelection.cells.slice();
    if (sel && sel.rangeCount) {
      var cell = cellOf(sel.getRangeAt(0).startContainer, this.editable);
      if (cell) cells.push(cell);
    }
    return cells;
  };

  /* ---------- insert ---------- */

  /** Inserts a new table at the caret. opts: {rows, cols, header, footer, caption} */
  P.insertTable = function (opts) {
    opts = opts || {};
    var rows = Math.max(1, Math.min(50, opts.rows | 0 || 3));
    var cols = Math.max(1, Math.min(30, opts.cols | 0 || 3));
    var table = document.createElement('table');
    if (opts.caption) {
      var cap = document.createElement('caption');
      cap.textContent = opts.caption;
      table.appendChild(cap);
    }
    var thead = null, tfoot = null;
    if (opts.header) { thead = document.createElement('thead'); table.appendChild(thead); }
    var tbody = document.createElement('tbody');
    table.appendChild(tbody);
    for (var r = 0; r < rows; r++) {
      var tr = document.createElement('tr');
      for (var c = 0; c < cols; c++) {
        tr.appendChild(newCell(opts.header && r === 0 ? 'TH' : 'TD'));
      }
      if (opts.header && r === 0) thead.appendChild(tr); else tbody.appendChild(tr);
    }
    if (opts.footer) {
      tfoot = document.createElement('tfoot');
      var ft = document.createElement('tr');
      for (var k = 0; k < cols; k++) ft.appendChild(newCell('TD'));
      tfoot.appendChild(ft);
      table.appendChild(tfoot);
    }
    this._pushHistory();
    this.insertNode(table);
    return table;
  };

  /* ---------- rows and columns ---------- */

  P._withTable = function (fn) {
    var table = this._tableAt();
    if (!table) { this.notify(this.t('tableTitle') + ': place the caret in a table first.', 'error'); return false; }
    this._pushHistory();
    fn(table);
    this.afterEdit();
    return true;
  };

  /** Adds a row before or after the current row. */
  P.tableInsertRow = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var refRow = table.rows[pos.r];
      var tr = document.createElement('tr');
      var sectionName = refRow.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD';
      for (var c = 0; c < model.cols; c++) tr.appendChild(newCell(sectionName === 'TH' ? 'TH' : 'TD'));
      if (where === 'above') refRow.parentNode.insertBefore(tr, refRow);
      else refRow.parentNode.insertBefore(tr, refRow.nextSibling);
    });
  };

  /** Adds a column left or right of the current cell. Merged cells crossing the insertion point widen instead. */
  P.tableInsertColumn = function (where) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell) || { r: 0, c: 0 };
      var model = buildGrid(table);
      var g = model.grid;
      var idx = where === 'left' ? pos.c : pos.c + 1; // grid column the new column occupies
      var widened = [];
      for (var r = 0; r < model.rows; r++) {
        var left = idx > 0 ? g[r][idx - 1] : null;
        var right = idx < model.cols ? g[r][idx] : null;
        if (left && left === right) {
          if (widened.indexOf(left) < 0) { left.colSpan = (left.colSpan | 0 || 1) + 1; widened.push(left); }
          continue;
        }
        var tr = table.rows[r];
        if (!tr) continue;
        var fresh = newCell(tr.parentNode.nodeName === 'THEAD' ? 'TH' : 'TD');
        var anchor = null;
        for (var i = 0; i < tr.cells.length && !anchor; i++) {
          if (g[r].indexOf(tr.cells[i]) >= idx) anchor = tr.cells[i];
        }
        tr.insertBefore(fresh, anchor);
      }
    });
  };

  /** Deletes the row containing the caret. Cells that span into the next row are moved down. */
  P.tableDeleteRow = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var model = buildGrid(table);
      var g = model.grid;
      var tr = table.rows[pos.r];
      var nextTr = table.rows[pos.r + 1];
      var cells = Array.prototype.slice.call(tr.cells);
      cells.forEach(function (td) {
        var span = td.rowSpan | 0 || 1;
        if (span > 1 && nextTr) {
          // move the cell into the next row, keeping its column order
          var startCol = g[pos.r].indexOf(td);
          td.rowSpan = span - 1;
          var anchor = null;
          for (var i = 0; i < nextTr.cells.length && !anchor; i++) {
            if (g[pos.r + 1].indexOf(nextTr.cells[i]) > startCol) anchor = nextTr.cells[i];
          }
          nextTr.insertBefore(td, anchor);
        }
      });
      tr.parentNode.removeChild(tr);
      ['THEAD', 'TBODY', 'TFOOT'].forEach(function (n) {
        var sec = sectionOf(table, n);
        if (sec && !sec.rows.length) table.removeChild(sec);
      });
      if (!table.rows.length) table.parentNode.removeChild(table);
    });
  };

  /** Deletes the column containing the caret. */
  P.tableDeleteColumn = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var model = buildGrid(table);
      var pos = cellPos(table, cell);
      if (!pos) return;
      var seen = [];
      for (var r = 0; r < model.rows; r++) {
        var td = model.grid[r][pos.c];
        if (td && seen.indexOf(td) < 0) seen.push(td);
      }
      seen.forEach(function (td) {
        if (td.colSpan > 1) td.colSpan = td.colSpan - 1;
        else if (td.parentNode) td.parentNode.removeChild(td);
      });
      if (!table.rows[0] || !table.rows[0].cells.length) table.parentNode && table.parentNode.removeChild(table);
    });
  };

  P.tableDelete = function () {
    return this._withTable(function (table) { table.parentNode.removeChild(table); });
  };

  /* ---------- merge and split ---------- */

  /** Merges cells in a rectangle into the top-left cell. Content joins with <br>. */
  function mergeRect(table, rect) {
    var model = buildGrid(table);
    var g = model.grid;
    var keep = g[rect.r1][rect.c1];
    var seen = [];
    var dropped = [];
    for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
      var td = g[r][c];
      if (td && seen.indexOf(td) < 0) seen.push(td);
    }
    seen.forEach(function (td) {
      if (td === keep) return;
      if (td.textContent.trim() || td.querySelector('img,video,audio,figure')) {
        if (keep.childNodes.length && !(keep.childNodes.length === 1 && keep.firstChild.nodeName === 'BR')) keep.appendChild(document.createElement('br'));
        while (td.firstChild) {
          if (td.firstChild.nodeName === 'BR' && !td.firstChild.nextSibling) { td.removeChild(td.firstChild); break; }
          keep.appendChild(td.firstChild);
        }
      }
      dropped.push(td);
    });
    // a leftover <br> placeholder in the kept cell is removed when real content exists
    if (keep.textContent.trim() && keep.firstChild && keep.firstChild.nodeName === 'BR') keep.removeChild(keep.firstChild);
    keep.colSpan = rect.c2 - rect.c1 + 1;
    keep.rowSpan = rect.r2 - rect.r1 + 1;
    if (keep.colSpan === 1) keep.removeAttribute('colspan');
    if (keep.rowSpan === 1) keep.removeAttribute('rowspan');
    dropped.forEach(function (td) { if (td.parentNode) td.parentNode.removeChild(td); });
    return keep;
  }

  /** Merges the rectangle covering the selected cells (or two adjacent cells in one direction). */
  P.tableMerge = function (direction) {
    var self = this;
    return this._withTable(function (table) {
      var cells = self._selectedCells();
      var model = buildGrid(table);
      var rect;
      if (direction === 'selection' || direction === undefined) {
        if (cells.length < 2) { self.notify('Select two or more cells to merge.', 'error'); return; }
        rect = bounding(model, cells);
      } else {
        var cell = cells[0] || cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
        var pos = cellPos(table, cell);
        if (!pos) return;
        var span = model.grid[pos.r][pos.c];
        rect = { r1: pos.r, c1: pos.c, r2: pos.r + (span.rowSpan | 0 || 1) - 1, c2: pos.c + (span.colSpan | 0 || 1) - 1 };
        if (direction === 'right') {
          var right = pos.c + (span.colSpan | 0 || 1);
          if (right >= model.cols) { self.notify('No cell to the right.', 'error'); return; }
          rect.c2 = (model.grid[pos.r][right] && model.grid[pos.r][right].colSpan | 0 || 1) + right - 1;
        } else if (direction === 'down') {
          var below = pos.r + (span.rowSpan | 0 || 1);
          if (below >= model.rows) { self.notify('No cell below.', 'error'); return; }
          rect.r2 = below + (model.grid[below][pos.c] && model.grid[below][pos.c].rowSpan | 0 || 1) - 1;
        }
      }
      // Expand the rectangle so no merged cell is split.
      var changed = true;
      while (changed) {
        changed = false;
        for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
          var td = model.grid[r][c];
          if (!td) continue;
          var tr1 = cellPos(table, td);
          var r2 = tr1.r + (td.rowSpan | 0 || 1) - 1, c2 = tr1.c + (td.colSpan | 0 || 1) - 1;
          if (tr1.r < rect.r1) { rect.r1 = tr1.r; changed = true; }
          if (tr1.c < rect.c1) { rect.c1 = tr1.c; changed = true; }
          if (r2 > rect.r2) { rect.r2 = r2; changed = true; }
          if (c2 > rect.c2) { rect.c2 = c2; changed = true; }
        }
      }
      var keep = mergeRect(table, rect);
      self._cellSelection = null;
      var rr = document.createRange();
      rr.selectNodeContents(keep);
      rr.collapse(true);
      self._setSelectionRange(rr);
    });
  };

  /** Splits a merged cell back to 1x1 (leaves the extra cells empty). */
  P.tableSplit = function () {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell || (cell.colSpan <= 1 && cell.rowSpan <= 1)) { self.notify('This cell is not merged.', 'error'); return; }
      var pos = cellPos(table, cell);
      var rs = cell.rowSpan | 0 || 1, cs = cell.colSpan | 0 || 1;
      cell.removeAttribute('rowspan');
      cell.removeAttribute('colspan');
      var model = buildGrid(table);
      for (var r = pos.r; r < pos.r + rs; r++) {
        for (var c = pos.c; c < pos.c + cs; c++) {
          if (r === pos.r && c === pos.c) continue;
          var tr = table.rows[r];
          if (!tr) continue;
          // find the insertion point: the first cell starting after column c in row r
          var anchor = null;
          var fresh = newCell(cell.nodeName);
          Array.prototype.forEach.call(tr.cells, function (td) {
            if (anchor) return;
            var start = -1;
            for (var cc = 0; cc < model.cols; cc++) if (model.grid[r][cc] === td) { start = cc; break; }
            if (start > c) anchor = td;
          });
          tr.insertBefore(fresh, anchor);
        }
      }
    });
  };

  /** Toggles a row (default first row) into thead / tfoot. */
  P.tableToggleSection = function (section) {
    var self = this;
    return this._withTable(function (table) {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      var tr = cell && cell.parentNode;
      if (!tr) return;
      var current = tr.parentNode;
      var name = section === 'thead' ? 'THEAD' : 'TFOOT';
      if (current.nodeName === name) {
        var body = sectionOf(table, 'TBODY') || table.insertBefore(document.createElement('tbody'), sectionOf(table, 'TFOOT'));
        body.insertBefore(tr, body.firstChild);
        if (!current.rows.length) table.removeChild(current);
        return;
      }
      var target = sectionOf(table, name) || document.createElement(name.toLowerCase());
      if (name === 'THEAD') table.insertBefore(target, table.firstChild);
      else table.appendChild(target);
      target.appendChild(tr);
      var cellsInRow = tr.cells;
      for (var i = 0; i < cellsInRow.length; i++) {
        var td = cellsInRow[i];
        if (name === 'THEAD' && td.nodeName === 'TD') td = swapCellTag(td, 'th');
        else if (name === 'TFOOT' && td.nodeName === 'TH') td = swapCellTag(td, 'td');
        cellsInRow[i] = td;
      }
      if (!current.rows.length) table.removeChild(current);
    });
  };

  function swapCellTag(td, tag) {
    var el = document.createElement(tag);
    Array.prototype.slice.call(td.attributes).forEach(function (a) { el.setAttribute(a.name, a.value); });
    while (td.firstChild) el.appendChild(td.firstChild);
    td.parentNode.replaceChild(el, td);
    return el;
  }

  /** Commands shown in the contextual Table ribbon tab. They stay out of Home and the flat bar. */
  P._registerTableCommands = function () {
    var self = this;
    var run = function (fn, arg) {
      return function (ed) { fn.call(ed, arg); };
    };
    var defs = [
      { name: 'tableRowAbove', group: 'tableRows', label: 'insertRowAbove', icon: 'table', contextual: 'table', ribbonOrder: 10, run: run(this.tableInsertRow, 'above') },
      { name: 'tableRowBelow', group: 'tableRows', label: 'insertRowBelow', icon: 'table', contextual: 'table', ribbonOrder: 20, run: run(this.tableInsertRow, 'below') },
      { name: 'tableColLeft', group: 'tableRows', label: 'insertColLeft', icon: 'table', contextual: 'table', ribbonOrder: 30, run: run(this.tableInsertColumn, 'left') },
      { name: 'tableColRight', group: 'tableRows', label: 'insertColRight', icon: 'table', contextual: 'table', ribbonOrder: 40, run: run(this.tableInsertColumn, 'right') },
      { name: 'tableRowDelete', group: 'tableRows', label: 'deleteRow', icon: 'table', contextual: 'table', ribbonOrder: 50, run: run(this.tableDeleteRow) },
      { name: 'tableColDelete', group: 'tableRows', label: 'deleteCol', icon: 'table', contextual: 'table', ribbonOrder: 60, run: run(this.tableDeleteColumn) },
      { name: 'tableMergeRight', group: 'tableCells', label: 'mergeRight', icon: 'table', contextual: 'table', ribbonOrder: 70, run: run(this.tableMerge, 'right') },
      { name: 'tableMergeDown', group: 'tableCells', label: 'mergeDown', icon: 'table', contextual: 'table', ribbonOrder: 80, run: run(this.tableMerge, 'down') },
      { name: 'tableMergeSelection', group: 'tableCells', label: 'mergeSelection', icon: 'table', contextual: 'table', ribbonOrder: 90, run: run(this.tableMerge, 'selection') },
      { name: 'tableSplitCell', group: 'tableCells', label: 'splitCell', icon: 'table', contextual: 'table', ribbonOrder: 100, run: run(this.tableSplit) },
      { name: 'tableHeaderRow', group: 'tableData', label: 'toggleHead', icon: 'table', contextual: 'table', ribbonOrder: 110, run: run(this.tableToggleSection, 'thead') },
      { name: 'tableCaption', group: 'tableData', label: 'tableCaption', icon: 'table', contextual: 'table', ribbonOrder: 120,
        popover: function (ed) {
          var table = ed._tableAt();
          var input = AuroraDocs.make('input', { type: 'text', value: table && table.caption ? table.caption.textContent : '',
            placeholder: ed.t('tableCaptionPlaceholder'), 'aria-label': ed.t('tableCaption') });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('apply') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed.tableSetCaption(input.value);
          });
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); apply.click(); } });
          return AuroraDocs.make('div', { class: 'aurora-ribbon-form' }, [input, apply]);
        } },
      { name: 'tableScope', group: 'tableData', label: 'tableScope', icon: 'table', contextual: 'table', ribbonOrder: 130,
        popover: function (ed) { return ed._tableScopePopover(); } },
      { name: 'tableDeleteTable', group: 'tableData', label: 'deleteTable', icon: 'table', contextual: 'table', ribbonOrder: 140, run: run(this.tableDelete) }
    ];
    defs.forEach(function (def) {
      if (self.features[def.name] === false) return;
      self.commands.set(def.name, Object.assign({ type: 'button', handlesCode: false }, def));
    });
  };

  /** A table caption, or null, through a small accessible form. */
  P.tableSetCaption = function (text) {
    var value = String(text == null ? '' : text).trim();
    return this._withTable(function (table) {
      var cap = table.querySelector(':scope > caption');
      if (!value) { if (cap) table.removeChild(cap); return; }
      if (!cap) { cap = document.createElement('caption'); table.insertBefore(cap, table.firstChild); }
      cap.textContent = value;
    });
  };

  /** Scope for the current header cell; converting a body cell to a header when a scope is chosen. */
  P.tableSetScope = function (scope) {
    var self = this;
    return this._withTable(function () {
      var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, self.editable);
      if (!cell) return;
      if (scope && cell.nodeName !== 'TH') cell = swapCellTag(cell, 'th');
      if (scope) cell.setAttribute('scope', scope); else cell.removeAttribute('scope');
      var r = document.createRange(); r.selectNodeContents(cell); r.collapse(true); self._setSelectionRange(r);
    });
  };

  P._tableScopePopover = function () {
    var ed = this;
    var table = this._tableAt();
    var cell = table && window.getSelection().rangeCount ? cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable) : null;
    var current = cell && cell.getAttribute('scope') || '';
    var items = [
      { label: ed.t('tableScopeAuto'), value: '', checked: !current },
      { label: ed.t('tableScopeCol'), value: 'col', checked: current === 'col' },
      { label: ed.t('tableScopeRow'), value: 'row', checked: current === 'row' },
      { label: ed.t('tableScopeBoth'), value: 'both', checked: current === 'both' }
    ];
    return ed._listPopover(items, function (value) { ed.tableSetScope(value); });
  };

  /** Moves between cells with Alt+Arrow keys and announces the new row and column. */
  P._tableMoveCell = function (key) {
    var table = this._tableAt();
    if (!table) return false;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    if (!cell) return false;
    var model = buildGrid(table);
    var pos = cellPos(table, cell);
    if (!pos) return false;
    var next = null;
    if (key === 'ArrowLeft' && pos.c > 0) next = model.grid[pos.r][pos.c - 1];
    else if (key === 'ArrowRight' && pos.c < model.cols - 1) next = model.grid[pos.r][pos.c + 1];
    else if (key === 'ArrowUp' && pos.r > 0) next = model.grid[pos.r - 1][pos.c];
    else if (key === 'ArrowDown' && pos.r < model.rows - 1) next = model.grid[pos.r + 1][pos.c];
    if (!next) return false;
    var target = cellPos(table, next);
    var r = document.createRange();
    r.selectNodeContents(next); r.collapse(true);
    this._setSelectionRange(r);
    if (target) this.notify(this.t('cellPosition').replace('{row}', target.r + 1).replace('{col}', target.c + 1));
    return true;
  };

  /** State for the context menu: which section the current row belongs to. */
  P._tableState = function () {
    var table = this._tableAt();
    if (!table) return null;
    var cell = cellOf(window.getSelection().getRangeAt(0).startContainer, this.editable);
    var sec = cell && cell.parentNode && cell.parentNode.parentNode ? cell.parentNode.parentNode.nodeName : null;
    return {
      table: table,
      inThead: sec === 'THEAD',
      inTfoot: sec === 'TFOOT',
      hasThead: !!sectionOf(table, 'THEAD'),
      hasTfoot: !!sectionOf(table, 'TFOOT'),
      hasMerged: Array.prototype.some.call(table.querySelectorAll('td,th'), function (c) { return c.colSpan > 1 || c.rowSpan > 1; })
    };
  };

  /** Used by the editor when the user drags across cells: remember the rectangle. */
  P._onCellMouseDown = function (e) {
    var cell = cellOf(e.target, this.editable);
    if (!cell) { this._cellSelection = null; return; }
    var table = tableOf(cell, this.editable);
    var self = this;
    var start = cell;
    var move = function (ev) {
      var over = cellOf(document.elementFromPoint(ev.clientX, ev.clientY), self.editable);
      if (!over || tableOf(over, self.editable) !== table) return;
      var model = buildGrid(table);
      var a = cellPos(table, start), b = cellPos(table, over);
      if (!a || !b) return;
      var rect = { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
      var cells = [];
      for (var r = rect.r1; r <= rect.r2; r++) for (var c = rect.c1; c <= rect.c2; c++) {
        if (model.grid[r][c] && cells.indexOf(model.grid[r][c]) < 0) cells.push(model.grid[r][c]);
      }
      self._cellSelection = { table: table, cells: cells };
      cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
    };
    var up = function () {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      self.editable.querySelectorAll('[data-aurora-selected]').forEach(function (td) { td.removeAttribute('data-aurora-selected'); });
      if (self._cellSelection && self._cellSelection.cells.length > 1) {
        self.editable.querySelectorAll('td,th').forEach(function () {});
        self._cellSelection.cells.forEach(function (td) { td.setAttribute('data-aurora-selected', ''); });
      }
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  AuroraDocs.tableGrid = buildGrid;
})(window.AuroraDocs);


/* ===== aurora-col-resize.js ===== */
/* AuroraDocs — table column widths.
 * Drag the right edge of a column in the header row to resize it. The width is stored
 * on a <col style="width:…"> inside a <colgroup>, so it is saved with the content and
 * survives sanitising. The handles are not part of the content: they are removed before
 * getHTML() and are never saved.
 *
 * Public: tableSetColumnWidth(index, px) on the editor, applying to the table at the caret.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var MIN_WIDTH = 40;      // px: a column never shrinks below this
  var HANDLE_CLASS = 'aurora-col-handle';

  /** Number of grid columns in a table, counting colspan and rowspan (the model's width). */
  function gridColumns(table) {
    var model = tableModel(table);
    if (model && model.cols) return model.cols;
    var n = 0;
    Array.prototype.forEach.call(table.rows[0] ? table.rows[0].cells : [], function (c) { n += Math.max(1, c.colSpan | 0); });
    return n;
  }

  /** The table model, when the table module is loaded; null in the lite build. */
  function tableModel(table) {
    return AuroraDocs.tableGrid ? AuroraDocs.tableGrid(table) : null;
  }

  /** One <col> per grid column, no more and no fewer. */
  function syncCols(group, cols) {
    while (group.children.length < cols) group.appendChild(document.createElement('col'));
    while (group.children.length > cols) group.removeChild(group.lastChild);
  }

  /** Returns the colgroup of a table, creating one as the first child if it has none. */
  function colgroupOf(table, cols) {
    var group = table.querySelector(':scope > colgroup');
    if (!group) {
      group = document.createElement('colgroup');
      table.insertBefore(group, table.firstChild);
    }
    syncCols(group, cols);
    return group;
  }

  /** Sets the width of one column. Width 0 or less clears the explicit width. */
  function setWidth(table, index, px) {
    var cols = Math.max(1, gridColumns(table));
    var group = colgroupOf(table, cols);
    var col = group.children[index];
    if (!col) return;
    if (px <= 0) { col.style.removeProperty('width'); return; }
    // Measure every column once, before anything changes, and pin each one to that width.
    // Then only the dragged column moves: the others keep the size they had.
    var widths = [];
    for (var i = 0; i < cols; i++) widths.push(columnWidth(table, i));
    for (var k = 0; k < cols; k++) {
      if (group.children[k].style.width) continue;
      if (widths[k] > 0) group.children[k].style.width = Math.round(widths[k]) + 'px';
    }
    col.style.width = Math.max(MIN_WIDTH, Math.round(px)) + 'px';
    // A fixed layout with the table as wide as its columns keeps each column at its width.
    table.style.tableLayout = 'fixed';
    var total = 0;
    for (var j = 0; j < cols; j++) total += parseFloat(group.children[j].style.width) || 0;
    if (total > 0) table.style.width = Math.round(total) + 'px';
  }

  /**
   * Width of one grid column, measured from a cell that spans only that column. With `merged`,
   * a merged cell's full width is used when no single-column cell exists (the drag start case).
   */
  function columnWidth(table, index, merged) {
    var model = tableModel(table);
    if (model && model.grid) {
      for (var r = 0; r < model.grid.length; r++) {
        var cell = model.grid[r][index];
        if (cell && (cell.colSpan | 0 || 1) === 1) return cell.getBoundingClientRect().width;
      }
      var first = merged && model.grid[0] && model.grid[0][index];
      return first ? first.getBoundingClientRect().width : 0;
    }
    var row = table.rows[table.rows.length > 1 ? 1 : 0];
    return row && row.cells[index] ? row.cells[index].getBoundingClientRect().width : 0;
  }

  /** Index of the column whose right edge the handle sits on: the last column a cell covers. */
  function columnIndex(cell) {
    var idx = 0;
    var sib = cell.previousElementSibling;
    while (sib) { idx += Math.max(1, sib.colSpan | 0); sib = sib.previousElementSibling; }
    return idx + Math.max(1, cell.colSpan | 0) - 1;
  }

  /** Adds a handle on the right edge of each header cell in the first row. */
  function addHandles(editor) {
    removeHandles(editor);
    editor.editable.querySelectorAll('table').forEach(function (table) {
      var firstRow = table.rows[0];
      if (!firstRow) return;
      Array.prototype.forEach.call(firstRow.cells, function (cell) {
        // A handle needs the table's position, so tables are positioned relative to the editor.
        var handle = document.createElement('div');
        handle.className = HANDLE_CLASS;
        handle.setAttribute('contenteditable', 'false');
        handle.setAttribute('aria-hidden', 'true');
        handle._cell = cell;
        handle._table = table;
        placeHandle(handle, cell, table);
        table.appendChild(handle);
      });
    });
  }

  /** Positions a handle on the right edge of its cell, relative to the table's box. */
  function placeHandle(handle, cell, table) {
    var tr = table.getBoundingClientRect();
    var cr = cell.getBoundingClientRect();
    handle.style.left = (cr.right - tr.left - 3) + 'px';
    handle.style.top = '0px';
    handle.style.height = tr.height + 'px';
  }

  function removeHandles(editor) {
    editor.editable.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) { h.remove(); });
  }

  P._initColumnResize = function () {
    var self = this;
    var drag = null;

    // A mousedown on a handle starts a resize and stops the table's cell selection from starting.
    this.editable.addEventListener('mousedown', function (e) {
      var handle = e.target.closest && e.target.closest('.' + HANDLE_CLASS);
      if (!handle) return;
      e.preventDefault();
      e.stopPropagation();
      var cell = handle._cell;
      var index = columnIndex(cell);
      drag = { handle: handle, table: handle._table, index: index, startX: e.clientX, startW: columnWidth(handle._table, index, true) };
      document.body.style.cursor = 'col-resize';
    }, true);

    document.addEventListener('mousemove', function (e) {
      if (!drag) return;
      var want = drag.startW + (e.clientX - drag.startX);
      // Leave room for the other columns: the table cannot grow past the editor's width,
      // so a column never squeezes the rest below the minimum.
      var others = drag.table.rows[0] ? drag.table.rows[0].cells.length - 1 : 0;
      var room = Math.max(MIN_WIDTH, self.editable.clientWidth - 24 - others * MIN_WIDTH);
      setWidth(drag.table, drag.index, Math.min(want, room));
      // Widening a column moves every edge to its right, so move all of this table's handles
      // with the drag. They are rebuilt on mouseup as well, which keeps them correct after a drop.
      drag.table.querySelectorAll('.' + HANDLE_CLASS).forEach(function (h) {
        if (h._cell) placeHandle(h, h._cell, drag.table);
      });
    });

    document.addEventListener('mouseup', function () {
      if (!drag) return;
      var table = drag.table;
      drag = null;
      document.body.style.cursor = '';
      self.afterEdit();
      addHandles(self);
    });

    // Keep the handles in place when the content or the window changes, and keep each
    // table's <col> count in step with its columns after an insert or delete.
    var refresh = function () {
      self.editable.querySelectorAll('table').forEach(function (table) {
        var cols = gridColumns(table);
        var group = table.querySelector(':scope > colgroup');
        if (group && cols > 0) syncCols(group, cols);
      });
      addHandles(self);
    };
    this.on('change', refresh);
    window.addEventListener('resize', refresh);
    // The window listener outlives the editor, so it is removed when the editor is destroyed.
    this.on('destroy', function () { window.removeEventListener('resize', refresh); });
    addHandles(this);
  };

  /** Sets a column's width on the table at the caret. index is 0-based; px 0 clears it. */
  P.tableSetColumnWidth = function (index, px) {
    var self = this;
    return this._withTable(function (table) {
      setWidth(table, index, px);
      addHandles(self);
    });
  };

  /** Rebuilds the handles for every table in the editable. Call after the content is replaced. */
  P._refreshColumnHandles = function () { addHandles(this); };

  AuroraDocs.colResizeHandleClass = HANDLE_CLASS;
})(window.AuroraDocs);


/* ===== aurora-search.js ===== */
/* AuroraDocs — built-in find and replace.
 *
 * The bar lives in the full-width status slot, so it never takes the room that notices need.
 * Matches are painted with the CSS Custom Highlight API (CSS.highlights), so the DOM is never
 * modified; a browser without the API still finds matches and moves the caret to them.
 *
 * Option:
 *   search: { enabled: true }   set false to start with the button and both shortcuts off
 *
 * Public methods:
 *   openSearch(needle?, caseSensitive?)  open the bar, optionally with a search already run
 *   closeSearch()                        close the bar and clear the highlights
 *   searchEnabled(), setSearchEnabled(on)
 *   searchCount()                        the number of matches in the bar
 *
 * Shortcut: Mod+F opens find, Mod+H opens it with the replace field focused.
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  // Highlight names are document-wide, and the ::highlight() rules must live in the stylesheet (a
  // <style> element breaks a strict `style-src 'self'` policy), so the names come from a fixed pool
  // matched by the rules in css/auroradocs.css. A slot is claimed when an editor builds its search
  // UI and released when it is destroyed, so two live editors never share names even after a page
  // has created and destroyed many of them.
  var HIGHLIGHT_SLOTS = 32;
  var slotUse = [];
  var warnedSlots = false;

  function takeSlot() {
    for (var i = 0; i < HIGHLIGHT_SLOTS; i++) {
      if (!slotUse[i]) { slotUse[i] = true; return i + 1; }
    }
    if (!warnedSlots) {
      warnedSlots = true;
      console.warn('AuroraDocs: more than ' + HIGHLIGHT_SLOTS + ' editors are open; search highlights may overlap.');
    }
    return 0;                       // no free slot: the uid fallback may collide with another editor
  }

  function releaseSlot(slot) {
    if (slot > 0) slotUse[slot - 1] = false;
  }

  function textWalk(root) {
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (p && p.nodeName === 'SCRIPT') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], n;
    while ((n = w.nextNode())) nodes.push(n);
    return nodes;
  }

  // Finds all matches as Range objects over the editable's text nodes.
  // Works across text nodes, so a phrase split by bold/italic is still found.
  function findRanges(root, needle, caseSensitive) {
    if (!needle) return [];
    var nodes = textWalk(root);
    var full = '', map = [];
    nodes.forEach(function (n) {
      for (var i = 0; i < n.data.length; i++) map.push({ node: n, offset: i });
      full += n.data;
    });
    var hay = caseSensitive ? full : full.toLowerCase();
    var nd = caseSensitive ? needle : needle.toLowerCase();
    var ranges = [];
    var idx = hay.indexOf(nd);
    while (idx !== -1) {
      var s = map[idx], e = map[idx + nd.length - 1];
      var r = document.createRange();
      r.setStart(s.node, s.offset);
      r.setEnd(e.node, e.offset + 1);
      ranges.push(r);
      idx = hay.indexOf(nd, idx + Math.max(1, nd.length));
    }
    return ranges;
  }

  P._initSearch = function () {
    var ed = this;
    var t = function (k, v) { return ed.t(k, v); };
    var cfg = this.options.search || {};
    var enabled = cfg.enabled !== false;
    var hasHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
    var state = { ranges: [], current: -1, needle: '', caseSensitive: false };
    var hlAll = null, hlCur = null;

    // Per-instance highlight names from the pool: the ::highlight() rules live in the stylesheet,
    // because a <style> element would break under a strict `style-src 'self'` policy.
    var slot = takeSlot();
    var ownsSlot = slot > 0;
    if (!slot) slot = ((ed.uid - 1) % HIGHLIGHT_SLOTS) + 1;
    var hlName = 'aurora-search-' + slot;
    var hlCurName = 'aurora-search-current-' + slot;
    if (hasHighlights) {
      hlAll = new Highlight();
      hlCur = new Highlight();
      CSS.highlights.set(hlName, hlAll);
      CSS.highlights.set(hlCurName, hlCur);
    }

    var input = document.createElement('input');
    input.type = 'search';
    input.placeholder = t('findPlaceholder');
    input.setAttribute('aria-label', t('find'));
    var rep = document.createElement('input');
    rep.type = 'text';
    rep.placeholder = t('replacePlaceholder');
    rep.setAttribute('aria-label', t('replace'));
    var count = document.createElement('span');
    count.className = 'aurora-search-count';
    count.setAttribute('aria-live', 'polite');
    function btn(label, fn, title) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.title = title || label;
      b.addEventListener('click', fn);
      return b;
    }
    var cs = document.createElement('label');
    var csBox = document.createElement('input'); csBox.type = 'checkbox';
    cs.appendChild(csBox); cs.appendChild(document.createTextNode(' ' + t('matchCase')));

    var bar = document.createElement('div');
    bar.className = 'aurora-search-bar';
    bar.setAttribute('role', 'search');
    var prev = btn('‹', function () { step(-1); }, t('prev'));
    var next = btn('›', function () { step(1); }, t('next'));
    var repOne = btn(t('replace'), function () { replaceCurrent(); }, t('replace'));
    var repAll = btn(t('replaceAll'), function () { replaceAll(); }, t('replaceAll'));
    var close = btn('×', function () { closeBar(); }, t('searchClose'));
    close.setAttribute('aria-label', t('searchClose'));
    [input, rep, prev, next, repOne, repAll, cs, close, count].forEach(function (el) { bar.appendChild(el); });
    ed.root.classList.add('aurora-has-search');

    function paintAll() {
      if (!hasHighlights) return;
      hlAll.clear(); hlCur.clear();
      state.ranges.forEach(function (r) { hlAll.add(r); });
      if (state.current >= 0 && state.ranges[state.current]) hlCur.add(state.ranges[state.current]);
    }

    function run() {
      state.needle = input.value;
      state.caseSensitive = csBox.checked;
      state.ranges = findRanges(ed.editable, state.needle, state.caseSensitive);
      state.current = state.ranges.length ? 0 : -1;
      paintAll();
      updateCount();
      revealCurrent();
    }

    function updateCount() {
      if (!state.needle) { count.textContent = ''; return; }
      count.textContent = state.ranges.length
        ? t('matches', { n: state.ranges.length }) + ' · ' + (state.current + 1) + '/' + state.ranges.length
        : t('noMatches');
    }

    function revealCurrent() {
      var r = state.ranges[state.current];
      if (!r) return;
      var el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      // Focus stays in the search input on purpose.
    }

    function step(dir) {
      if (!state.ranges.length) return;
      state.current = (state.current + dir + state.ranges.length) % state.ranges.length;
      paintAll(); updateCount(); revealCurrent();
    }

    function replaceCurrent() {
      var r = state.ranges[state.current];
      if (!r || ed.isLocked()) return;
      var replacement = rep.value;
      ed._pushHistory();
      r.deleteContents();
      r.insertNode(document.createTextNode(replacement));
      ed.afterEdit();
      run();
    }

    function replaceAll() {
      if (!state.needle || ed.isLocked()) return;
      ed._pushHistory();
      // Replace from last to first so earlier ranges stay valid.
      var ranges = findRanges(ed.editable, state.needle, state.caseSensitive);
      for (var i = ranges.length - 1; i >= 0; i--) {
        ranges[i].deleteContents();
        ranges[i].insertNode(document.createTextNode(rep.value));
      }
      ed.afterEdit();
      ed.notify(t('matches', { n: ranges.length }), 'ok');
      run();
    }

    function openBar() {
      var sel = ed._currentRange();
      if (sel && !sel.collapsed) input.value = sel.toString().slice(0, 200);
      ed.lockStatus('search');
      ed.setStatus('wide', bar);
      ed.root.classList.add('aurora-search-open');
      input.focus();
      input.select();
      if (input.value) run();
    }

    function closeBar() {
      state.ranges = []; state.current = -1;
      paintAll();
      ed.lockStatus(null);
      ed.setStatus('wide', null);
      ed.root.classList.remove('aurora-search-open');
      ed.focus();
    }

    input.addEventListener('input', run);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); closeBar(); }
    });
    rep.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeBar(); });
    csBox.addEventListener('change', run);

    ed.addCommand({
      name: 'search',
      group: 'insert',
      icon: 'find',
      text: null,
      label: 'searchTitle',
      shortcut: 'Mod+f',
      run: function () { if (enabled) openBar(); }
    });
    ed.setFeature('search', enabled);

    ed.registerShortcut('mod+f', function () { if (enabled) openBar(); });
    ed.registerShortcut('mod+h', function () { if (enabled) { openBar(); rep.focus(); } });

    // Keep the highlights valid when the document changes. Our own replaces call run() directly.
    var busy = false;
    ed.on('change', function () {
      if (busy || !state.needle || !bar.isConnected) return;
      busy = true; run(); busy = false;
    });

    ed.on('destroy', function () {
      if (hasHighlights) {
        CSS.highlights.delete(hlName);
        CSS.highlights.delete(hlCurName);
      }
      if (ownsSlot) releaseSlot(slot);
    });

    this._search = {
      open: openBar,
      close: closeBar,
      count: function () { return state.ranges.length; },
      enabled: function () { return enabled; },
      setEnabled: function (on) {
        enabled = !!on;
        ed.setFeature('search', enabled);
        if (!enabled && bar.isConnected) closeBar();
        return enabled;
      }
    };
  };

  /** Opens the find bar, optionally searching for `needle` at once. */
  P.openSearch = function (needle, caseSensitive) {
    if (!this._search) return this;
    this._search.open();
    if (needle !== undefined) {
      var bar = this.statusWide.querySelector('.aurora-search-bar');
      if (bar) {
        var box = bar.querySelector('input[type="search"]');
        var cs = bar.querySelector('input[type="checkbox"]');
        if (box) { box.value = String(needle); box.dispatchEvent(new Event('input', { bubbles: true })); }
        if (cs) { cs.checked = !!caseSensitive; cs.dispatchEvent(new Event('change', { bubbles: true })); }
      }
    }
    return this;
  };

  /** Closes the find bar and clears its highlights. */
  P.closeSearch = function () {
    if (this._search) this._search.close();
    return this;
  };

  /** Whether the find button and both shortcuts are on. */
  P.searchEnabled = function () { return this._search ? this._search.enabled() : false; };

  /** Turns the find button and both shortcuts on or off at run time. */
  P.setSearchEnabled = function (on) {
    if (this._search) this._search.setEnabled(on);
    return this;
  };

  /** The number of matches in the open find bar; 0 when it is closed. */
  P.searchCount = function () { return this._search ? this._search.count() : 0; };
})(window.AuroraDocs);


/* ===== aurora-wordcount.js ===== */
/* AuroraDocs — built-in word count.
 *
 * Shows "Words: n · Characters: n" in the right status slot, with the selected word count
 * appended while a selection is inside the editing area.
 *
 * Option:
 *   wordcount: { enabled: true, chars: true, selection: true, onCount: null }
 *     enabled    false hides the counter entirely
 *     chars      false shows words only
 *     selection  false never appends the selected count
 *     onCount    function(stats) called after every count
 *
 * Public methods: wordCount() returns { words, characters, selectedWords }; refreshWordCount().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function stats(ed) {
    var text = ed.getText().replace(/\u200B/g, '');
    var trimmed = text.trim();
    var words = trimmed ? trimmed.split(/\s+/).length : 0;
    var chars = text.replace(/\s/g, '').length;
    var sel = window.getSelection();
    var selWords = 0;
    if (sel && sel.rangeCount && !sel.isCollapsed && ed.editable.contains(sel.anchorNode)) {
      var st = sel.toString().trim();
      selWords = st ? st.split(/\s+/).length : 0;
    }
    return { words: words, characters: chars, selectedWords: selWords };
  }

  P._initWordCount = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, chars: true, selection: true, onCount: null }, this.options.wordcount || {});
    var on = cfg.enabled !== false;
    var el = document.createElement('span');
    el.className = 'aurora-wordcount';
    el.setAttribute('aria-live', 'off');
    el.hidden = !on;
    ed.statusExtra.parentNode.insertBefore(el, ed.statusExtra);

    function update() {
      if (!on) return;
      var s = stats(ed);
      var text = cfg.chars
        ? ed.t('wordCount', { words: s.words, chars: s.characters })
        : ed.t('words') + ': ' + s.words;
      if (cfg.selection && s.selectedWords) text += ' · ' + ed.t('selected') + ': ' + s.selectedWords;
      el.textContent = text + ' · ';
      if (typeof cfg.onCount === 'function') cfg.onCount.call(ed, s);
      ed.emit('wordcount', s);
    }

    ed.on('change', update);
    ed.on('ready', update);
    document.addEventListener('selectionchange', update);
    ed.on('destroy', function () { document.removeEventListener('selectionchange', update); });
    update();

    this._wordcount = {
      stats: function () { return stats(ed); },
      refresh: update,
      enabled: function () { return on; },
      setEnabled: function (value) {
        on = !!value;
        el.hidden = !on;
        if (on) update();
        return on;
      }
    };
  };

  /** Current counts: words, characters without spaces, and words in the selection. */
  P.wordCount = function () {
    return this._wordcount ? this._wordcount.stats() : stats(this);
  };

  /** Recomputes the status counter now; a no-op when the counter is off. */
  P.refreshWordCount = function () {
    if (this._wordcount) this._wordcount.refresh();
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-image-resize.js ===== */
/* AuroraDocs — built-in image resize and rotate.
 *
 * Click an image in the editing area to select it. A dashed overlay appears over the picture
 * with two handles:
 *   - the square handle at the bottom-right resizes the image, keeping its proportions;
 *   - the round handle above the picture rotates it, in steps of 15 degrees.
 * Click outside the image, or press Escape, to deselect.
 *
 * The new width and height go into the image's attributes, and the rotation is saved as a
 * rotate() transform with a data-rotate attribute, so both survive save and reload. The overlay
 * and handles are editor UI (data-aurora-ui) and are never saved.
 *
 * An image with data-aurora-no-resize is not selectable and cannot be resized or rotated, even by
 * the public methods: plugins use it for pictures that are part of a larger widget, such as the
 * tiles of the map plugin's static map.
 *
 * Option:
 *   imageResize: { enabled: true, minSize: 24, step: 15 }
 *
 * Public methods: selectImage(img), deselectImage(), focusImageHandle(), rotateImage(img, deg),
 * resizeImage(img, width), imageResizeEnabled(), setImageResizeEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  function normaliseAngle(deg) {
    var a = ((Number(deg) || 0) % 360 + 360) % 360;
    if (a > 180) a -= 360;
    return Math.round(a * 1000) / 1000;
  }

  P._initImageResize = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, minSize: 24, step: 15 }, this.options.imageResize || {});
    var on = cfg.enabled !== false;
    var current = null;      // the selected <img>
    var overlay = null;      // the editor-UI box over it
    var drag = null;         // the active drag, if any

    function rotationOf(img) {
      var d = parseFloat(img.getAttribute('data-rotate'));
      if (!isNaN(d)) return normaliseAngle(d);
      var m = /rotate\(\s*(-?[\d.]+)deg\s*\)/i.exec(img.getAttribute('style') || '');
      return m ? normaliseAngle(parseFloat(m[1])) : 0;
    }

    function applyRotation(img, deg) {
      var a = normaliseAngle(deg);
      if (a === 0) {
        img.removeAttribute('data-rotate');
        var st = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        if (st) img.setAttribute('style', st); else img.removeAttribute('style');
      } else {
        img.setAttribute('data-rotate', String(a));
        var rest = (img.getAttribute('style') || '').replace(/transform\s*:[^;]*;?\s*/i, '').trim();
        img.setAttribute('style', (rest ? rest + '; ' : '') + 'transform: rotate(' + a + 'deg)');
      }
      return a;
    }

    function build() {
      overlay = document.createElement('div');
      overlay.className = 'aurora-img-overlay';
      overlay.setAttribute('data-aurora-ui', '');
      // The handles are keyboard reachable, so the overlay is a labelled group, not hidden.
      overlay.setAttribute('role', 'group');
      overlay.setAttribute('aria-label', ed.t('imageResize'));
      // Structural styles are inline as well as in the stylesheet: a host stylesheet that
      // targets bare divs (a CMS, for example) must not stop the handles from appearing.
      overlay.style.position = 'absolute';
      overlay.style.boxSizing = 'border-box';
      overlay.style.zIndex = '3';
      overlay.style.pointerEvents = 'none';
      overlay.style.transformOrigin = 'center center';
      var rot = document.createElement('div');
      rot.className = 'aurora-img-rotate';
      rot.setAttribute('role', 'button');
      rot.setAttribute('tabindex', '0');
      rot.setAttribute('title', ed.t('imageRotateHandle') + ' (↑ ↓)');
      rot.setAttribute('aria-label', ed.t('imageRotateHandle'));
      var res = document.createElement('div');
      res.className = 'aurora-img-resize';
      res.setAttribute('role', 'button');
      res.setAttribute('tabindex', '0');
      res.setAttribute('title', ed.t('imageResizeHandle') + ' (← →)');
      res.setAttribute('aria-label', ed.t('imageResizeHandle'));
      [rot, res].forEach(function (handle) {
        handle.style.position = 'absolute';
        handle.style.display = 'block';
        handle.style.boxSizing = 'border-box';
        handle.style.pointerEvents = 'auto';
      });
      overlay.appendChild(rot);
      overlay.appendChild(res);
      // Mount inside the editor root, not on document.body: the root holds the sticky toolbar, so
      // the overlay shares its stacking context and the toolbar stays above it when content scrolls.
      ed.root.appendChild(overlay);
      rot.addEventListener('pointerdown', startRotate);
      res.addEventListener('pointerdown', startResize);
      rot.addEventListener('keydown', onRotateKey);
      res.addEventListener('keydown', onResizeKey);
    }

    /** Arrow keys resize (−/+ 10 px, Shift for 1 px) and rotate (± the step). */
    function onResizeKey(e) {
      if (!current || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); e.stopPropagation();
      var delta = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 10);
      resize(current, layoutSize(current).w + delta);
      afterKeyboardEdit();
    }
    function onRotateKey(e) {
      if (!current) return;
      var rad = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!rad) return;
      e.preventDefault(); e.stopPropagation();
      applyRotation(current, rotationOf(current) + rad * cfg.step);
      afterKeyboardEdit();
    }
    function afterKeyboardEdit() {
      position();
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      ed._pushHistory && ed._pushHistory();
    }

    /** The image's size before any rotation. getBoundingClientRect() would return the
     *  bounding box of a rotated picture, so the overlay is sized from offset values. */
    function layoutSize(img) {
      return { w: img.offsetWidth || img.getBoundingClientRect().width, h: img.offsetHeight || img.getBoundingClientRect().height };
    }

    function position() {
      if (!overlay || !current) return;
      var r = current.getBoundingClientRect();
      var rootBox = ed.root.getBoundingClientRect();
      var size = layoutSize(current);
      // The overlay sits inside the editor root, so measure the centre from the root's top-left.
      var cx = r.left + r.width / 2 - rootBox.left;
      var cy = r.top + r.height / 2 - rootBox.top;
      overlay.style.width = size.w + 'px';
      overlay.style.height = size.h + 'px';
      overlay.style.left = (cx - size.w / 2) + 'px';
      overlay.style.top = (cy - size.h / 2) + 'px';
      overlay.style.transform = 'rotate(' + rotationOf(current) + 'deg)';
    }

    function select(img) {
      if (!on || !img || img.tagName !== 'IMG') return;
      if (noResize(img)) { deselect(); return; }
      if (!overlay) build();
      current = img;
      overlay.hidden = false;
      overlay.style.display = 'block';   // a host's div rule must not beat the visible state
      position();
    }

    function deselect() {
      current = null;
      if (overlay) { overlay.hidden = true; overlay.style.display = 'none'; }
    }

    function startResize(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      drag = { kind: 'resize', startX: e.clientX, startW: layoutSize(current).w, ratio: r.height ? r.width / r.height : 1, img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function startRotate(e) {
      if (!current) return;
      e.preventDefault(); e.stopPropagation();
      var r = current.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      drag = { kind: 'rotate', cx: cx, cy: cy, start: rotationOf(current), a0: Math.atan2(e.clientY - cy, e.clientX - cx), img: current };
      e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', endDrag);
    }

    function onMove(e) {
      if (!drag) return;
      if (drag.kind === 'resize') {
        var w = Math.max(cfg.minSize, drag.startW + (e.clientX - drag.startX));
        resize(drag.img, w);
      } else {
        var a = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
        var deg = drag.start + (a - drag.a0) * 180 / Math.PI;
        applyRotation(drag.img, Math.round(deg / cfg.step) * cfg.step);
      }
      position();
    }

    function endDrag() {
      if (!drag) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', endDrag);
      drag = null;
      ed.emit('change');
      ed._setDirty && ed._setDirty(true);
      if (ed._pushHistory) ed._pushHistory();
      position();
    }

    // Public methods accept only an <img>; anything else returns null instead of throwing.
    function isImage(img) { return !!img && img.nodeName === 'IMG'; }
    /** Pictures that belong to a widget (a map's tiles, for example) opt out of the overlay. */
    function noResize(img) { return isImage(img) && img.hasAttribute('data-aurora-no-resize'); }

    /** Sets the width (height follows the picture's proportions). Returns the new size. */
    function resize(img, w) {
      var ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : null;
      var curr = layoutSize(img);
      var aspect = ratio || (curr.h ? curr.w / curr.h : 1);
      var width = Math.max(cfg.minSize, Math.round(w));
      var height = Math.max(cfg.minSize, Math.round(width / aspect));
      img.setAttribute('width', String(width));
      img.setAttribute('height', String(height));
      // An inline style size (for example style="width:300px") overrides the attributes.
      img.style.width = width + 'px';
      img.style.height = height + 'px';
      return { width: width, height: height };
    }

    // Selecting an image on click; clicking elsewhere clears the selection.
    var host = ed.editable;
    function onClick(e) {
      var target = e.target;
      if (target && target.tagName === 'IMG' && host.contains(target)) select(target);
      else deselect();
    }
    function onEscape(e) { if (e.key === 'Escape') deselect(); }
    // A click anywhere outside the image and its handles clears the selection.
    function onOutside(e) {
      if (!current) return;
      var target = e.target;
      if (target === current || (overlay && overlay.contains(target))) return;
      deselect();
    }
    host.addEventListener('click', onClick);
    document.addEventListener('keydown', onEscape);
    document.addEventListener('pointerdown', onOutside);
    window.addEventListener('resize', position);
    host.addEventListener('scroll', position);
    document.addEventListener('scroll', position, true);
    // The page-level listeners outlive the editor, so they are removed with it.
    ed.on('destroy', function () {
      host.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('resize', position);
      host.removeEventListener('scroll', position);
      document.removeEventListener('scroll', position, true);
    });

    this._imageResize = {
      enabled: function () { return on; },
      /** Focuses the resize handle, so a keyboard user can adjust a selected image. */
      focusHandle: function () {
        var handle = overlay && overlay.querySelector('.aurora-img-resize');
        if (handle) { handle.focus(); return true; }
        return false;
      },
      setEnabled: function (value) { on = !!value; if (!on) deselect(); return this; },
      select: select,
      deselect: deselect,
      rotate: function (img, deg) {
        if (!isImage(img) || noResize(img)) return null;
        var a = applyRotation(img, deg); if (current === img) position(); return a;
      },
      resize: function (img, w) {
        if (!isImage(img) || noResize(img)) return null;
        var s = resize(img, w); if (current === img) position(); return s;
      }
    };
  };

  /** Selects an image and shows the resize/rotate overlay over it. */
  P.selectImage = function (img) {
    if (this._imageResize && img && img.hasAttribute && img.hasAttribute('data-aurora-no-resize')) {
      this._imageResize.deselect();
      return this;
    }
    if (this._imageResize) this._imageResize.select(img);
    return this;
  };

  /** Removes the overlay. */
  P.deselectImage = function () {
    if (this._imageResize) this._imageResize.deselect();
    return this;
  };

  /** Focuses the resize handle. Returns false when no image is selected. */
  P.focusImageHandle = function () {
    return this._imageResize ? this._imageResize.focusHandle() : false;
  };

  /** Sets an image's rotation in degrees, normalised to -180..180. Returns the angle. */
  P.rotateImage = function (img, deg) {
    return this._imageResize ? this._imageResize.rotate(img, deg) : null;
  };

  /** Sets an image's width, keeping its proportions. Returns { width, height }. */
  P.resizeImage = function (img, width) {
    return this._imageResize ? this._imageResize.resize(img, width) : null;
  };

  P.imageResizeEnabled = function () { return this._imageResize ? this._imageResize.enabled() : false; };

  P.setImageResizeEnabled = function (on) {
    if (this._imageResize) this._imageResize.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-image-slots.js ===== */
/* AuroraDocs — built-in image slots.
 *
 * A snippet or template can mark an image as a slot: <img data-aurora-slot="hero" src="...">.
 * Clicking a slot opens the file manager in image mode; the picked file replaces the slot's
 * picture, and the editor is marked changed.
 *
 * Slots show a dashed outline while the feature is on. The outline is a UI marker and is removed
 * from the saved HTML, so the content stays clean.
 *
 * Option:
 *   imageSlots: { enabled: true, onPick: null }
 *     enabled  false turns the outline and the click picker off
 *     onPick   function(slotName, url, ref) called after a pick
 *
 * Public methods: imageSlots() lists the slot names; pickImageSlot(name) opens the picker for one;
 * imageSlotsEnabled(), setImageSlotsEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var SLOT_ATTR = 'data-aurora-slot';
  var MARK_CLASS = 'aurora-slot-mark';

  P._initImageSlots = function () {
    var ed = this;
    var opts = this.options.imageSlots || {};
    var on = opts.enabled !== false;

    function editable() { return ed.editable; }

    function slotImages() {
      var root = editable();
      return root ? Array.prototype.slice.call(root.querySelectorAll('img[' + SLOT_ATTR + ']')) : [];
    }

    function markSlots() {
      slotImages().forEach(function (img) {
        if (on) {
          img.classList.add(MARK_CLASS);
          img.setAttribute('title', ed.t('imageSlotsHint'));
        } else {
          img.classList.remove(MARK_CLASS);
          img.removeAttribute('title');
        }
      });
    }

    // Pick a file for one slot. Resolves to the URL, or null if the writer cancelled.
    function pick() {
      return new Promise(function (resolve) {
        var done = false;
        ed.openFileManager({
          mode: 'image',
          onPick: function (url) {
            if (done) return;
            done = true;
            resolve(url);
          },
          // The picker closed without a pick.
          onCancel: function () { if (!done) { done = true; resolve(null); } }
        });
      });
    }

    function applyUrl(slotName, img, url, ref) {
      // Accept only a URL the sanitiser keeps: parse it as an image and read the src back.
      // A script scheme or other unsafe address comes back without a src, so it is refused.
      var probe = document.createElement('div');
      AuroraDocs.setHTML(probe, ed.sanitize('<img>'));
      probe.firstChild.setAttribute('src', url);
      var kept = ed.sanitize(probe.innerHTML);
      var keptDom = document.createElement('div');
      AuroraDocs.setHTML(keptDom, kept);
      var keptSrc = keptDom.querySelector('img') && keptDom.querySelector('img').getAttribute('src');
      if (!keptSrc || keptSrc !== url) {
        ed.notify(ed.t('imageSlotsBadFile') || 'That file cannot be used as an image.', 'error');
        return false;
      }
      img.setAttribute('src', url);
      if (ref && ref.name && !img.getAttribute('alt')) img.setAttribute('alt', ref.name.replace(/\.[a-z0-9]+$/i, ''));
      ed._setDirty(true);
      ed.emit('change');
      if (typeof opts.onPick === 'function') opts.onPick(slotName, url, ref);
      return true;
    }

    function findSlot(name) {
      return slotImages().filter(function (img) { return img.getAttribute(SLOT_ATTR) === name; })[0] || null;
    }

    function openSlot(img) {
      var name = img.getAttribute(SLOT_ATTR);
      pick(name).then(function (url) {
        if (url == null) return;
        var target = findSlot(name) || img;
        applyUrl(name, target, url, null);
      });
    }

    // Clicking a slot image opens the picker for that slot.
    editable() && editable().addEventListener('click', function (e) {
      var img = e.target && e.target.closest ? e.target.closest('img[' + SLOT_ATTR + ']') : null;
      if (!img || !on) return;
      e.preventDefault();
      openSlot(img);
    });

    // Keyboard access: a slot image takes focus with Tab, and Enter or Space opens its picker.
    // The browser moves focus out of a focused image before Enter is handled, so Enter is matched
    // on the caret instead: when the caret sits right next to a slot, Enter opens it.
    function slotNextToCaret() {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return null;
      var r = sel.getRangeAt(0), node = r.startContainer, off = r.startOffset;
      var el = node.nodeType === 1 ? node : node.parentNode;
      if (!el || !editable() || !editable().contains(el)) return null;
      var before = node.nodeType === 1 ? node.childNodes[off - 1] : (off === 0 ? node.previousSibling : null);
      var after = node.nodeType === 1 ? node.childNodes[off] : (off === node.textContent.length ? node.nextSibling : null);
      var cand = [before, after];
      for (var i = 0; i < cand.length; i++) {
        var c = cand[i];
        if (c && c.nodeType === 1 && c.matches && c.matches('img[' + SLOT_ATTR + ']')) return c;
      }
      return null;
    }

    function keyboardSlot(e) {
      if (!on) return;
      var target = e.target;
      var focusedSlot = target && target.nodeType === 1 && target.matches && target.matches('img[' + SLOT_ATTR + ']') ? target : null;
      if (e.key === ' ' || e.key === 'Spacebar') {
        if (!focusedSlot) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(focusedSlot);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        var next = focusedSlot || slotNextToCaret();
        if (!next) return;
        e.preventDefault(); e.stopPropagation();
        openSlot(next);
      }
    }
    editable() && editable().addEventListener('keydown', keyboardSlot, true);

    function markFocusable() {
      slotImages().forEach(function (img) {
        if (on) {
          img.setAttribute('tabindex', '0');
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', (img.getAttribute('alt') || img.getAttribute(SLOT_ATTR)) + ' – change image');
        } else {
          img.removeAttribute('tabindex');
          img.removeAttribute('role');
          img.removeAttribute('aria-label');
        }
      });
    }

    ed.on('change', function () { markSlots(); markFocusable(); });
    ed.on('ready', function () { markSlots(); markFocusable(); });

    this._imageSlots = {
      slots: function () {
        return slotImages().map(function (img) { return img.getAttribute(SLOT_ATTR); });
      },
      pick: function (name) {
        return pick(name).then(function (url) {
          if (url == null) return null;
          var img = findSlot(name);
          // Resolve null for a refused address, so the caller never receives an unsafe URL.
          if (!img || !applyUrl(name, img, url, null)) return null;
          return url;
        });
      },
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; markSlots(); markFocusable(); return this; }
    };
  };

  /** The slot names found in the document, in order. */
  P.imageSlots = function () { return this._imageSlots ? this._imageSlots.slots() : []; };

  /** Opens the file manager for a named slot. Resolves to the URL, or null. */
  P.pickImageSlot = function (name) {
    return this._imageSlots ? this._imageSlots.pick(name) : Promise.resolve(null);
  };

  P.imageSlotsEnabled = function () { return this._imageSlots ? this._imageSlots.enabled() : false; };

  P.setImageSlotsEnabled = function (on) {
    if (this._imageSlots) this._imageSlots.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-alt-prompt.js ===== */
/* AuroraDocs — built-in alt-text prompt.
 *
 * After an edit, any image with no useful alt text gets a small prompt: type a description, or
 * mark the image decorative. The prompt is removed from the saved HTML, so it never leaks into
 * content.
 *
 * "No useful alt" means: no alt attribute, a blank alt (unless it is marked decorative), or an
 * alt that is only a file name such as IMG_2041.jpg or photo-1.png.
 *
 * Option:
 *   altPrompt: { enabled: true, fileName: true }
 *     enabled   false starts with the prompts off
 *     fileName  false does not treat file-name-like alt text as missing
 *
 * Public methods: checkAltText() lists the sources of the images that need text;
 * altPromptEnabled(), setAltPromptEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var FILE_NAME = /\.(jpe?g|png|gif|webp|svg|avif|bmp|tiff?|heic)$/i;
  var PROMPT_ATTR = 'data-aurora-alt-prompt';

  function needsText(img, fileNameCheck) {
    if (img.getAttribute('role') === 'presentation' || img.getAttribute('aria-hidden') === 'true') return false;
    if (!img.hasAttribute('alt')) return true;
    var alt = img.getAttribute('alt').trim();
    if (alt === '') return img.getAttribute('data-decorative') !== 'true';
    return fileNameCheck && FILE_NAME.test(alt);
  }

  P._initAltPrompt = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, fileName: true }, this.options.altPrompt || {});
    var on = cfg.enabled !== false;
    var t = function (k) { return ed.t(k); };
    var scheduled = false;

    function imagesNeedingText() {
      return Array.prototype.filter.call(ed.editable.querySelectorAll('img'), function (img) {
        return needsText(img, cfg.fileName);
      });
    }

    /** Removes any prompts we added. Nothing else is touched. */
    function clearPrompts() {
      Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'), function (n) { n.parentNode.removeChild(n); });
    }

    function describe(img, prompt) {
      var input = prompt.querySelector('input');
      var value = input.value.trim();
      if (!value) { input.focus(); return; }
      img.setAttribute('alt', value);
      img.removeAttribute('data-decorative');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function markDecorative(img, prompt) {
      img.setAttribute('alt', '');
      img.setAttribute('data-decorative', 'true');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function promptFor(img) {
      var box = document.createElement('div');
      box.setAttribute(PROMPT_ATTR, '');
      box.setAttribute('data-aurora-ui', '');
      box.setAttribute('contenteditable', 'false');
      box.className = 'aurora-alt-prompt';
      var label = document.createElement('label');
      label.textContent = t('altPromptLabel');
      var input = document.createElement('input');
      input.type = 'text';
      input.placeholder = t('altPromptHint');
      input.setAttribute('aria-label', t('altPromptLabel'));
      label.appendChild(input);
      var save = document.createElement('button');
      save.type = 'button';
      save.textContent = t('altPromptSave');
      save.addEventListener('click', function () { describe(img, box); });
      var deco = document.createElement('button');
      deco.type = 'button';
      deco.textContent = t('altPromptDecorative');
      deco.addEventListener('click', function () { markDecorative(img, box); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); describe(img, box); }
      });
      box.appendChild(label);
      box.appendChild(save);
      box.appendChild(deco);
      return box;
    }

    /**
     * Brings the prompts in line with the images. A prompt that already belongs to an image
     * still needing text is kept as it is, so typing in it is not lost when the editor re-runs
     * this after each keystroke. Prompts for images that no longer need text are removed, and
     * new ones are added.
     */
    function refresh() {
      if (!on) { clearPrompts(); return; }
      var wanted = imagesNeedingText();
      var existing = Array.prototype.slice.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'));
      existing.forEach(function (box) {
        var img = box.previousElementSibling;
        if (!img || wanted.indexOf(img) < 0) box.parentNode.removeChild(box);
      });
      wanted.forEach(function (img) {
        var next = img.nextElementSibling;
        if (next && next.hasAttribute && next.hasAttribute(PROMPT_ATTR)) return;
        img.parentNode.insertBefore(promptFor(img), img.nextSibling);
      });
    }

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () { scheduled = false; refresh(); }, 0);
    }

    ed.on('change', schedule);
    ed.on('ready', refresh);

    this._altPrompt = {
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; refresh(); return this; },
      check: function () { return imagesNeedingText().map(function (img) { return img.getAttribute('src'); }); }
    };
  };

  /** The sources of the images that still need alt text. */
  P.checkAltText = function () { return this._altPrompt ? this._altPrompt.check() : []; };

  P.altPromptEnabled = function () { return this._altPrompt ? this._altPrompt.enabled() : false; };

  P.setAltPromptEnabled = function (on) {
    if (this._altPrompt) this._altPrompt.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);


/* ===== aurora-ui.js ===== */
/* AuroraDocs — UI: toolbar, popovers, colour, fonts, context menu, keyboard and code view. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  /* ---------- icons ---------- */

  // Active SVG elements are dropped from an icon before it is shown. Matching on the DOM rather
  // than on the text matters: an attribute split by a "/" or a newline slips past a regex.
  var SVG_DROP = /^(script|foreignObject|iframe|object|embed|audio|video|animate|animateMotion|animateTransform|set)$/i;

  function cleanSVG(text) {
    if (!text) return null;
    // Parsed in an inert <template>: nothing in an icon can run while it is being cleaned.
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, String(text)
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, ''));
    var svg = tpl.content.querySelector('svg');
    if (!svg) return null;
    Array.prototype.slice.call(svg.querySelectorAll('*')).forEach(function (el) {
      if (SVG_DROP.test(el.localName || el.nodeName)) el.parentNode.removeChild(el);
    });
    // Check the root as well as every remaining node: the root can carry handlers too.
    [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*'))).forEach(function (el) {
      Array.prototype.slice.call(el.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var value = String(attr.value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
        if (name.indexOf('on') === 0) { el.removeAttribute(attr.name); return; }
        if ((name === 'href' || name === 'xlink:href' || name === 'src') && /^(javascript|vbscript|data):/i.test(value)) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return svg.outerHTML;
  }

  /** Command names are camelCase (alignLeft); icon files and keys are kebab-case (align-left). */
  function iconKey(name) {
    return String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  P._iconNode = function (name) {
    var svg = cleanSVG(this._icons[iconKey(name)]);
    var span = make('span', { class: 'aurora-icon', 'aria-hidden': 'true' });
    if (svg) {
      var tpl = document.createElement('template');
      AuroraDocs.setHTML(tpl, svg);
      var el = tpl.content.querySelector('svg');
      if (el) {
        el.setAttribute('focusable', 'false');
        span.appendChild(document.importNode(el, true));
        return span;
      }
    }
    return null;
  };

  /* ---------- shortcut labels ---------- */

  P._shortcutFor = function (cmd) {
    var keys = this.options.shortcuts && this.options.shortcuts.keys || {};
    var combo = keys[cmd.name] || cmd.shortcut;
    return combo || null;
  };

  // The shortcut of a command looked up by name, or null. Menu items use it so the key they show
  // always matches the command they run, including any custom key set in the options.
  P._cmdShortcut = function (name) {
    var cmd = this.commands && this.commands.get(name);
    return cmd ? this._shortcutFor(cmd) : null;
  };

  // The ARIA form of a combo (aria-keyshortcuts): Mod becomes Meta on Mac and Control elsewhere.
  P._ariaKeys = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? 'Meta' : 'Control';
      if (/^alt$/i.test(k)) return 'Alt';
      if (/^shift$/i.test(k)) return 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join('+');
  };

  P._shortcutLabel = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? '⌘' : 'Ctrl';
      if (/^alt$/i.test(k)) return AuroraDocs.isMac ? '⌥' : 'Alt';
      if (/^shift$/i.test(k)) return AuroraDocs.isMac ? '⇧' : 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join(AuroraDocs.isMac ? '' : '+');
  };

  /* ---------- toolbar rendering ---------- */

  /** Keeps the save button's dirty or clean class in step with the editor's dirty flag. */
  P._syncSaveButton = function () {
    var saveBtn = this.toolbar && this.toolbar.querySelector('[data-cmd="save"]');
    if (!saveBtn) return;
    var state = this._saveState || 'idle';
    saveBtn.classList.toggle('aurora-save-dirty', !!this._dirty);
    saveBtn.classList.toggle('aurora-save-clean', !this._dirty);
    saveBtn.classList.toggle('aurora-save-saving', state === 'saving');
    saveBtn.classList.toggle('aurora-save-saved', state === 'saved');
    saveBtn.classList.toggle('aurora-save-error', state === 'error');
    saveBtn.setAttribute('aria-busy', state === 'saving' ? 'true' : 'false');
    var suffix = state === 'saving' ? this.t('saving') : state === 'saved' ? this.t('saved') : state === 'error' ? this.t('saveFailed') : '';
    saveBtn.setAttribute('aria-label', this.t('save') + (suffix ? ' — ' + suffix : ''));
  };

  /** Ribbon mode: a tabbed Office-style bar. It needs a horizontal toolbar, so side placements keep the flat bar. */
  P._ribbonOn = function () {
    return !!this.options.ribbon && this.options.placement === 'top' && !this._ribbonEmpty;
  };

  /** true or a layout object; callers always see an object. */
  P._ribbonConfig = function () {
    var r = this.options.ribbon;
    return r && typeof r === 'object' ? r : {};
  };

  /** The contextual tab for the caret: table, image or link, or null in ordinary text. */
  P._ribbonContext = function () {
    if (!this._ribbonOn() || this._locked || this.mode !== 'wysiwyg') return null;
    var r = this._currentRange();
    if (!r || !this.editable.contains(r.startContainer)) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var found = {};
    if (n && n.nodeName === 'IMG') found.image = true;
    var at = r.startContainer.nodeType === 1 && r.startContainer.childNodes[r.startOffset];
    if (at && at.nodeName === 'IMG') found.image = true;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') found.image = true;
      else if (n.nodeName === 'A') found.link = true;
      else if (n.nodeName === 'TABLE') found.table = true;
      n = n.parentNode;
    }
    if (found.image) return 'image';
    if (found.link) return 'link';
    if (found.table) return 'table';
    return null;
  };

  /**
   * Rebuilding only when the caret crosses into or out of a table, image or link keeps selection
   * cheap. Entering a context activates its tab and remembers the tab to return to; leaving goes
   * back to that tab, unless the user has already picked another tab while inside the context.
   */
  P._syncRibbonContext = function () {
    if (!this._ribbonOn()) return;
    var next = this._ribbonContext();
    if (next === this._ribbonContextId || this._openPopover) return;
    var prevContext = this._ribbonContextId;
    this._ribbonContextId = next;
    if (next) {
      // Only a real tab is remembered; a context switch keeps the tab from before the first one.
      if (this._ribbonTab !== prevContext) this._ribbonPrevTab = this._ribbonTab;
      this._ribbonTab = next;
    } else {
      if (this._ribbonTab === prevContext) this._ribbonTab = this._ribbonPrevTab || 'home';
      this._ribbonPrevTab = null;
    }
    this._renderToolbar();
  };

  /** On phones, "auto" puts the toolbar below the text; explicit bottom does so at every width. */
  P._applyMobileToolbar = function () {
    if (!this.root || this.options.placement !== 'top') return;
    var mode = this.options.mobileToolbar || 'top';
    var narrow = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    var on = mode === 'bottom' || (mode === 'auto' && narrow);
    this.root.classList.toggle('aurora-mobile-bottom', !!on);
  };

  /**
   * The four command menus. Grouped menus register them as dropdowns and the ribbon uses the same
   * member lists as tabs, so adding a command to Insert cannot add it in one mode and miss it in the other.
   */
  P._menuGroups = function () {
    return [
      { name: 'insertMenu', icon: 'image', accessKey: 'i', members: ['link', 'image', 'video', 'audio', 'map', 'table', 'hr', 'codeBlock', 'footnote', 'comment', 'emoji', 'templates', 'snippets'] },
      { name: 'reviewMenu', icon: 'revisions', accessKey: 'r', members: ['trackChanges', 'revisions', 'commentList', 'spellcheck', 'linkCheck', 'a11yCheck'] },
      { name: 'viewMenu', icon: 'fullscreen', accessKey: 'v', handlesCode: true, members: ['readOnly', 'theme-select', 'blocks'] },
      { name: 'moreMenu', icon: 'help', accessKey: 'm', members: ['print', 'markdown', 'seo', 'google-fonts', 'help', 'about'] }
    ];
  };

  var GROUP_LABELS = {
    history: 'groupHistory', text: 'groupText', font: 'groupFont', inline: 'groupInline',
    colour: 'groupColour', align: 'groupAlign', lists: 'groupLists', insert: 'groupInsert',
    view: 'groupView', file: 'groupFile', about: 'groupAbout', plugin: 'groupPlugins', review: 'groupReview',
    tableRows: 'groupTableRows', tableCells: 'groupTableCells', tableData: 'groupTableData',
    image: 'groupImage', link: 'groupLink'
  };

  /** The caption under a ribbon group. Unknown plugin groups fall back to the group name. */
  P._groupLabel = function (group) {
    var key = GROUP_LABELS[group];
    if (key) return this.t(key);
    var name = String(group || '');
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  /**
   * The tabs and their commands. Default tabs are Home plus the four menu tabs; a `ribbon.tabs`
   * array replaces them. Commands may name a tab/group/order with `ribbonTab`, `ribbonGroup` and
   * `ribbonOrder`, so plugins and applications can place their work without touching this map.
   */
  P._ribbonTabs = function () {
    var self = this;
    var cfg = this._ribbonConfig();
    var custom = !!(cfg.tabs && cfg.tabs.length);
    var menu = this._menuGroups();
    var inMenu = {};
    menu.forEach(function (g) {
      var tab = g.name.replace(/Menu$/, '');
      g.members.forEach(function (m) { inMenu[m] = tab; });
    });
    // Tabs in strip order, with their command names.
    var tabs = [];
    if (custom) {
      cfg.tabs.forEach(function (tab) { tabs.push({ id: String(tab.id), label: tab.label || tab.id, members: (tab.members || []).slice() }); });
    } else {
      tabs.push({ id: 'home', label: 'ribbonHome', members: [] });
      menu.forEach(function (g) { tabs.push({ id: g.name.replace(/Menu$/, ''), label: g.name, members: g.members.slice() }); });
    }
    var byId = {};
    var inTab = {};
    tabs.forEach(function (t) {
      byId[t.id] = t;
      t.members.forEach(function (m) { inTab[m] = t.id; });
    });
    var extra = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false || cmd.hidden || cmd.contextual || inTab[cmd.name]) return;
      // A custom layout is exact: only its members and commands that explicitly name one of its tabs appear.
      var target = cmd.ribbonTab && byId[cmd.ribbonTab] ? cmd.ribbonTab
        : custom ? null
        : inMenu[cmd.name] || (byId.home ? 'home' : null);
      if (target) extra.push({ cmd: cmd, tab: target });
    });
    extra.sort(function (a, b) {
      var ao = a.cmd.ribbonOrder, bo = b.cmd.ribbonOrder;
      return ao == null ? (bo == null ? 0 : 1) : bo == null ? -1 : ao - bo;
    });
    extra.forEach(function (item) { byId[item.tab].members.push(item.cmd.name); });
    var out = tabs.map(function (tab) {
      return {
        id: tab.id, label: tab.label,
        commands: tab.members.map(function (m) { return self.commands.get(m); })
          .filter(function (cmd) { return !!cmd && self.features[cmd.name] !== false && !cmd.hidden; })
      };
    }).filter(function (tab) { return tab.commands.length; });
    var hiddenTabs = (this._ribbonCustom && this._ribbonCustom.hiddenTabs) || [];
    if (hiddenTabs.length) out = out.filter(function (tab) { return hiddenTabs.indexOf(tab.id) < 0; });
    var context = this._ribbonContext();
    if (context) {
      var contextual = [];
      this.commands.forEach(function (cmd) {
        if (cmd.contextual === context && self.features[cmd.name] !== false) contextual.push(cmd);
      });
      contextual.sort(function (a, b) { return (a.ribbonOrder || 0) - (b.ribbonOrder || 0); });
      if (contextual.length) out.push({ id: context, label: context + 'Tab', commands: contextual, contextual: true });
    }
    return out;
  };

  /** Renders the tab strip, Quick Access, the overflow controls and every panel. */
  P._renderRibbon = function (tabs) {
    var self = this;
    var cfg = this._ribbonConfig();
    if (this._ribbonMinimized === undefined) this._ribbonMinimized = !!cfg.minimized;
    tabs = tabs || this._ribbonTabs();
    if (!tabs.length) return;
    var active = this._ribbonTab;
    if (!tabs.some(function (t) { return t.id === active; })) active = tabs[0].id;
    this._ribbonTab = active;
    var prefix = 'aurora-rb-' + this.uid + '-';
    var qat = this._buildRibbonQat(cfg);
    if (qat) this.toolbar.appendChild(qat);
    // The pin is not a tab, so the tablist sits inside a strip that can also hold it.
    var tabbar = make('div', { class: 'aurora-ribbon-tabs' });
    var tablist = make('div', { class: 'aurora-ribbon-tablist', role: 'tablist', 'aria-label': this.t('ribbon') });
    var panels = make('div', { class: 'aurora-ribbon-panels' });
    tabs.forEach(function (tab) {
      var selected = tab.id === active;
      var tabId = prefix + 'tab-' + tab.id;
      var panelId = prefix + 'panel-' + tab.id;
      var btn = make('button', {
        type: 'button', role: 'tab', class: 'aurora-ribbon-tab' + (tab.contextual ? ' aurora-ribbon-tab-contextual' : ''), id: tabId, 'data-ribbon-tab': tab.id,
        'aria-controls': panelId, 'aria-selected': String(selected), tabindex: selected ? '0' : '-1',
        text: self.t(tab.label)
      });
      // No mousedown guard here: a tab is navigation, so a click should also move focus to it.
      btn.addEventListener('click', function () { self._selectRibbonTab(tab.id, false); });
      btn.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(tab), next = -1;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        self._selectRibbonTab(tabs[next].id, true);
      });
      tablist.appendChild(btn);

      var panel = make('div', {
        class: 'aurora-ribbon-panel', role: 'tabpanel', id: panelId, 'aria-labelledby': tabId,
        'data-ribbon-panel': tab.id
      });
      panel.hidden = !selected;
      var lastGroup = null, body = null;
      tab.commands.forEach(function (cmd) {
        var group = cmd.ribbonGroup || cmd.group;
        if (group !== lastGroup) {
          lastGroup = group;
          var label = self._groupLabel(group);
          body = make('div', { class: 'aurora-ribbon-group-body' });
          panel.appendChild(make('div', { class: 'aurora-ribbon-group', role: 'group', 'aria-label': label }, [
            body, make('span', { class: 'aurora-ribbon-group-label', text: label })
          ]));
        }
        var control = self._buildControl(cmd);
        if (control) body.appendChild(control);
      });
      // A group that does not fit on the first row moves into this button's flyout as a unit.
      var overflow = make('button', {
        type: 'button', class: 'aurora-btn aurora-ribbon-overflow', hidden: true,
        'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': self.t('ribbonMoreGroups')
      }, [make('span', { class: 'aurora-ribbon-overflow-label', text: self.t('ribbonOverflow') })]);
      overflow.addEventListener('mousedown', function (e) { e.preventDefault(); });
      overflow.addEventListener('click', function () { self._openRibbonOverflow(overflow); });
      panel.appendChild(overflow);
      panels.appendChild(panel);
    });
    tabbar.appendChild(tablist);
    var min = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-min',
      'aria-label': this.t('ribbonMinimize'), 'aria-expanded': String(!this._ribbonMinimized), 'data-tooltip': this.t('ribbonMinimize')
    }, [make('span', { class: 'aurora-ribbon-min-glyph', text: '▴' })]);
    min.addEventListener('mousedown', function (e) { e.preventDefault(); });
    min.addEventListener('click', function () { self._setRibbonMinimized(!self._ribbonMinimized); });
    tabbar.appendChild(min);
    var customize = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-customize',
      'aria-label': this.t('customizeRibbon'), 'data-tooltip': this.t('customizeRibbon'), 'aria-haspopup': 'dialog'
    }, [make('span', { class: 'aurora-ribbon-customize-glyph', text: '\u2699', 'aria-hidden': 'true' })]);
    customize.addEventListener('mousedown', function (e) { e.preventDefault(); });
    customize.addEventListener('click', function () { self.openRibbonCustomize(); });
    tabbar.appendChild(customize);
    this.toolbar.appendChild(tabbar);
    this.toolbar.appendChild(panels);
    this._setRibbonMinimized(!!this._ribbonMinimized, false);
    this._setupRibbonOverflow();
  };

  /** Small always-visible buttons above the tabs, like Office's Quick Access Toolbar. */
  P._buildRibbonQat = function (cfg) {
    var self = this;
    var custom = this._ribbonCustom && this._ribbonCustom.quickAccess;
    var names = Array.isArray(custom) ? custom.slice() : (cfg.quickAccess === false ? [] : (cfg.quickAccess || ['commandPalette', 'save', 'undo', 'redo']));
    if (!names.length) return null;
    var wrap = make('div', { class: 'aurora-ribbon-qat', role: 'toolbar', 'aria-label': this.t('ribbonQuickAccess') });
    names.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd || self.features[name] === false || (!cmd.run && !cmd.popover)) return;
      var label = self.t(cmd.label || cmd.name);
      var icon = self._iconNode(cmd.icon || cmd.name);
      var btn = make('button', {
        type: 'button', class: 'aurora-btn aurora-qat-btn' + (icon ? ' has-icon' : ''), 'data-cmd': name,
        'aria-label': label, 'data-tooltip': label, title: label
      }, icon ? [icon] : [make('span', { class: 'aurora-qat-text', text: label })]);
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () { self._runCommand(cmd, btn); });
      wrap.appendChild(btn);
    });
    return wrap.children.length ? wrap : null;
  };

  /** Minimized ribbons keep the tabs and Quick Access but collapse every panel. */
  P._setRibbonMinimized = function (on, focus) {
    this._ribbonMinimized = !!on;
    if (this.toolbar) this.toolbar.classList.toggle('aurora-ribbon-minimized', this._ribbonMinimized);
    var btn = this.toolbar && this.toolbar.querySelector('.aurora-ribbon-min');
    if (btn) {
      var label = this.t(this._ribbonMinimized ? 'ribbonExpand' : 'ribbonMinimize');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-expanded', String(!this._ribbonMinimized));
      btn.setAttribute('data-tooltip', label);
      var glyph = btn.querySelector('.aurora-ribbon-min-glyph');
      if (glyph) glyph.textContent = this._ribbonMinimized ? '▾' : '▴';
    }
    if (focus && btn) btn.focus();
    this._saveUIState();
  };

  /**
   * Measures the actual rendered rows, not estimated widths: the last group moves to overflow
   * until the panel and its overflow button fit the row budget for this width. This is stable
   * through font loading, zoom and flex reflow, which a one-pass width estimate was not.
   */
  P._layoutRibbonPanel = function (panel) {
    if (!panel || panel.hidden || !panel.getBoundingClientRect().width) return;
    var groups = Array.prototype.slice.call(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
    var overflow = panel.querySelector(':scope > .aurora-ribbon-overflow');
    if (!groups.length || !overflow) return;
    var id = panel.getAttribute('data-ribbon-panel');
    var store = this._ribbonHiddenGroups || (this._ribbonHiddenGroups = {});
    groups.forEach(function (g) { g.hidden = false; });
    overflow.hidden = true;
    var maxRows = window.matchMedia && window.matchMedia('(max-width: 640px)').matches ? 1 : 2;
    var rowCount = function (includeOverflow) {
      var tops = {};
      groups.forEach(function (g) { if (!g.hidden) tops[Math.round(g.getBoundingClientRect().top)] = true; });
      if (includeOverflow && !overflow.hidden) tops[Math.round(overflow.getBoundingClientRect().top)] = true;
      return Object.keys(tops).length;
    };
    if (rowCount(false) <= maxRows) {
      overflow.hidden = true;
      store[id] = [];
      return;
    }
    overflow.hidden = false;
    var hidden = [];
    for (var guard = 0; guard <= groups.length + 1; guard++) {
      if (rowCount(true) <= maxRows) break;
      var visible = groups.filter(function (g) { return !g.hidden; });
      if (!visible.length) break;
      // Hide the last group on the lowest row. If only the overflow button is on that row,
      // hide the last group on the row above so the button can move up.
      var tops = visible.map(function (g) { return Math.round(g.getBoundingClientRect().top); });
      var lowest = Math.max.apply(null, tops.concat([Math.round(overflow.getBoundingClientRect().top)]));
      var target = null;
      visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === lowest) target = g; });
      if (!target) {
        var below = tops.filter(function (t) { return t < lowest; });
        var next = below.length ? Math.max.apply(null, below) : lowest;
        visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === next) target = g; });
      }
      if (!target) break;
      target.hidden = true;
      hidden.push(target);
    }
    if (hidden.length) {
      // Keep the stored groups in document order for the flyout.
      hidden = groups.filter(function (g) { return g.hidden; });
      overflow.setAttribute('aria-label', this.t('ribbonMoreGroups') + ' (' + hidden.length + ')');
    } else {
      overflow.hidden = true;
    }
    store[id] = hidden;
    this._markTooltipEdges();
  };

  P._layoutRibbonPanels = function () {
    var self = this;
    this.toolbar.querySelectorAll('.aurora-ribbon-panel').forEach(function (panel) { self._layoutRibbonPanel(panel); });
  };

  P._setupRibbonOverflow = function () {
    if (typeof ResizeObserver !== 'function') return;
    if (this._ribbonResizeObs) this._ribbonResizeObs.disconnect();
    var self = this;
    this._ribbonResizeObs = new ResizeObserver(function () {
      if (self._ribbonLayoutFrame) cancelAnimationFrame(self._ribbonLayoutFrame);
      self._ribbonLayoutFrame = requestAnimationFrame(function () {
        self._ribbonLayoutFrame = null;
        self._layoutRibbonPanels();
      });
    });
    this._ribbonResizeObs.observe(this.toolbar);
    this._ribbonResizeObs.observe(this.toolbar.querySelector('.aurora-ribbon-panels'));
  };

  /** Opens the hidden groups in a flyout; they move back to the panel when it closes. */
  P._openRibbonOverflow = function (btn) {
    var panel = btn.parentNode;
    var id = panel.getAttribute('data-ribbon-panel');
    var groups = (this._ribbonHiddenGroups && this._ribbonHiddenGroups[id]) || [];
    if (!groups.length) return;
    var wrap = make('div', { class: 'aurora-ribbon-overflow-panel' });
    groups.forEach(function (group) { group.hidden = false; wrap.appendChild(group); });
    var self = this;
    var owner = { label: 'ribbonMoreGroups', panelRole: 'group', onClose: function () {
      groups.forEach(function (group) { group.hidden = true; panel.insertBefore(group, btn); });
      self._ribbonHiddenGroups[id] = groups;
    } };
    this._openPopover_(btn, wrap, owner);
  };

  P._loadPersistedUI = function () {
    var cfg = this._ribbonConfig();
    this._ribbonMinimized = !!cfg.minimized;
    this._ribbonContextId = this._ribbonContext ? this._ribbonContext() : null;
    this._ribbonCustom = null;
    if (this.options.persistUI) {
      try {
        var raw = window.localStorage.getItem(this._prefsKey());
        var stored = raw ? JSON.parse(raw) : null;
        if (stored && stored.tab) this._ribbonTab = stored.tab;
        if (stored && stored.minimized !== undefined) this._ribbonMinimized = !!stored.minimized;
        if (stored && stored.pinned !== undefined) this._tbPinned = !!stored.pinned;
        if (stored && stored.theme) this.setTheme(stored.theme);
        if (stored && (Array.isArray(stored.quickAccess) || Array.isArray(stored.hiddenTabs))) {
          this._ribbonCustom = {
            quickAccess: Array.isArray(stored.quickAccess) ? stored.quickAccess.slice() : null,
            hiddenTabs: (stored.hiddenTabs || []).slice()
          };
        }
        if (stored && (Array.isArray(stored.toolbarOrder) || Array.isArray(stored.toolbarHidden))) {
          this._toolbarCustom = { order: stored.toolbarOrder || [], hidden: stored.toolbarHidden || [] };
        }
      } catch (e) { /* storage can be disabled; the editor still works */ }
    }
    if (cfg.autoMinimize && this._ribbonOn() && window.matchMedia && window.matchMedia('(max-width: 640px)').matches && !(this._ribbonCustom && this._ribbonCustom.expanded)) this._ribbonMinimized = true;
  };

  P._prefsKey = function () {
    return 'aurora-docs:ui:' + (this.options.id || this.container.id || 'editor');
  };

  P.getUIState = function () {
    var custom = this._ribbonCustom || {};
    // A contextual tab only exists while its context does, so it is never the tab to restore.
    var tab = this._ribbonContextId && this._ribbonTab === this._ribbonContextId ? this._ribbonPrevTab : this._ribbonTab;
    var toolbarCustom = this._toolbarCustom || {};
    return { tab: tab || null, minimized: !!this._ribbonMinimized, pinned: !!this._tbPinned, theme: this.options.theme || 'light', quickAccess: Array.isArray(custom.quickAccess) ? custom.quickAccess.slice() : null, hiddenTabs: custom.hiddenTabs || [], toolbarOrder: toolbarCustom.order || [], toolbarHidden: toolbarCustom.hidden || [] };
  };

  P.setUIState = function (state) {
    if (!state) return this;
    if (state.tab) this._ribbonTab = state.tab;
    if (Array.isArray(state.quickAccess)) this._ribbonCustom = { quickAccess: state.quickAccess.slice(), hiddenTabs: (state.hiddenTabs || []).slice() };
    else if (Array.isArray(state.hiddenTabs)) this._ribbonCustom = { quickAccess: (this._ribbonCustom && this._ribbonCustom.quickAccess) || null, hiddenTabs: state.hiddenTabs.slice() };
    if (state.theme) this.setTheme(state.theme);
    if (Array.isArray(state.toolbarOrder) || Array.isArray(state.toolbarHidden)) {
      this._toolbarCustom = { order: state.toolbarOrder || [], hidden: state.toolbarHidden || [] };
      this._renderToolbar();
    }
    if (state.minimized !== undefined) this._setRibbonMinimized(!!state.minimized);
    if (state.pinned !== undefined && this.toolbar) {
      this._tbPinned = !!state.pinned;
      this.toolbar.classList.toggle('aurora-tb-pinned', this._tbPinned);
      this.toolbar.classList.toggle('aurora-tb-show', this._tbPinned);
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (pin) pin.setAttribute('aria-pressed', String(this._tbPinned));
    }
    if (this._ribbonOn()) this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._saveUIState = function () {
    if (!this.options.persistUI) return;
    try { window.localStorage.setItem(this._prefsKey(), JSON.stringify(this.getUIState())); } catch (e) { /* ignore */ }
  };

  /** Switches tabs. Called by a click or an arrow key; focus follows only for keyboard use. */
  P._selectRibbonTab = function (id, focus) {
    this._ribbonTab = id;
    if (this._ribbonMinimized) this._setRibbonMinimized(false);
    this._saveUIState();
    var tabs = this.toolbar.querySelectorAll('.aurora-ribbon-tab');
    var panels = this.toolbar.querySelectorAll('.aurora-ribbon-panel');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-ribbon-tab') === id;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].tabIndex = on ? 0 : -1;
      if (on && focus) tabs[i].focus();
    }
    for (var j = 0; j < panels.length; j++) panels[j].hidden = panels[j].getAttribute('data-ribbon-panel') !== id;
    this._layoutRibbonPanel(this.toolbar.querySelector('[data-ribbon-panel="' + id + '"]'));
  };

  /** Office-style Alt key tips: badges over tabs and the active panel; type the letter to run. */
  P._setupKeyTips = function () {
    if (!this._ribbonOn()) return;
    var self = this;
    this._keyTipHandler = function (e) {
      var inside = self.root && (self.root.contains(document.activeElement) || self.toolbar.contains(document.activeElement));
      if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && !e.shiftKey && inside) {
        e.preventDefault();
        self._toggleKeyTips();
        return;
      }
      if (!self._keyTipsOn) return;
      if (e.key === 'Escape') { e.preventDefault(); self._hideKeyTips(); return; }
      if (e.key && e.key.length === 1 && self._keyTipMap[e.key.toUpperCase()]) {
        e.preventDefault();
        var run = self._keyTipMap[e.key.toUpperCase()];
        self._hideKeyTips();
        run();
      }
    };
    document.addEventListener('keydown', this._keyTipHandler, true);
    this.on('destroy', function () { document.removeEventListener('keydown', self._keyTipHandler, true); });
  };

  P._uniqueKey = function (text, used) {
    var letters = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (var i = 0; i < letters.length; i++) if (!used[letters.charAt(i)]) return letters.charAt(i);
    for (var n = 1; n < 36; n++) { var c = n < 10 ? String(n) : String.fromCharCode(55 + n); if (!used[c]) return c; }
    return '';
  };

  P._toggleKeyTips = function () { if (this._keyTipsOn) this._hideKeyTips(); else this._showKeyTips(); };

  P._showKeyTips = function () {
    this._hideKeyTips();
    var self = this;
    var used = {}, map = {};
    var tip = function (el, text, run) {
      var key = self._uniqueKey(text, used);
      if (!key) return;
      used[key] = true;
      el.appendChild(make('span', { class: 'aurora-keytip', 'aria-hidden': 'true', text: key }));
      map[key] = run;
    };
    this.toolbar.querySelectorAll('.aurora-ribbon-tab').forEach(function (tab) {
      if (!tab.hidden) tip(tab, tab.textContent, function () { self._selectRibbonTab(tab.getAttribute('data-ribbon-tab'), true); self._showKeyTips(); });
    });
    this.toolbar.querySelectorAll('.aurora-ribbon-panel:not([hidden]) [data-cmd]').forEach(function (btn) {
      var cmd = btn.hidden || btn.disabled ? null : self.commands.get(btn.getAttribute('data-cmd'));
      if (cmd) tip(btn, self.t(btn.getAttribute('aria-label') || cmd.label || cmd.name), function () { self._runCommand(cmd, btn); });
    });
    this._keyTipMap = map;
    this._keyTipsOn = true;
    this.toolbar.classList.add('aurora-keytips-on');
  };

  P._hideKeyTips = function () {
    this._keyTipsOn = false;
    this._keyTipMap = {};
    if (!this.toolbar) return;
    this.toolbar.classList.remove('aurora-keytips-on');
    this.toolbar.querySelectorAll('.aurora-keytip').forEach(function (b) { b.remove(); });
  };

  /** End-user ribbon customization: Quick Access membership/order and visible tabs. */
  P.openRibbonCustomize = function () {
    this._setupRibbonCustomize();   // registers the dialog once; later calls are a no-op
    this.openModal('ribbon-customize', { title: 'customizeRibbon' });
  };

  P._setupRibbonCustomize = function () {
    if (!this._ribbonOn() || this._ribbonCustomizeModal) return;
    this._ribbonCustomizeModal = true;
    var self = this;
    this.registerModal('ribbon-customize', function (api) {
      var cfg = self._ribbonConfig();
      var allTabs;
      var savedCustom = self._ribbonCustom;
      self._ribbonCustom = null;
      allTabs = self._ribbonTabs().filter(function (t) { return !t.contextual; });
      self._ribbonCustom = savedCustom;
      var allCommands = [];
      self.commands.forEach(function (cmd) {
        if (self.features[cmd.name] === false || cmd.contextual || (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function')) return;
        allCommands.push(cmd);
      });
      var defaults = Array.isArray(cfg.quickAccess) ? cfg.quickAccess.slice() : ['commandPalette', 'save', 'undo', 'redo'];
      var state = {
        qat: ((self._ribbonCustom && self._ribbonCustom.quickAccess) || defaults).slice(),
        hidden: ((self._ribbonCustom && self._ribbonCustom.hiddenTabs) || []).slice()
      };
      var qatList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('quickAccess') });
      var tabsList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('customizeTabs') });
      function draw() {
        qatList.textContent = '';
        state.qat.forEach(function (name, i) {
          var cmd = self.commands.get(name);
          if (!cmd) return;
          var row = make('div', { class: 'aurora-custom-row' }, [
            make('span', { class: 'aurora-custom-name', text: self.t(cmd.label || cmd.name) }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: i === 0 }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: i === state.qat.length - 1 }),
            make('button', { type: 'button', class: 'aurora-custom-remove', 'aria-label': self.t('remove'), text: '×' })
          ]);
          row.querySelectorAll('button')[0].addEventListener('click', function () { state.qat.splice(i - 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[1].addEventListener('click', function () { state.qat.splice(i + 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[2].addEventListener('click', function () { state.qat.splice(i, 1); draw(); });
          qatList.appendChild(row);
        });
        tabsList.textContent = '';
        allTabs.forEach(function (tab) {
          var cb = make('input', { type: 'checkbox' });
          cb.checked = state.hidden.indexOf(tab.id) < 0;
          cb.addEventListener('change', function () {
            var at = state.hidden.indexOf(tab.id);
            if (!cb.checked && at < 0) state.hidden.push(tab.id);
            if (cb.checked && at >= 0) state.hidden.splice(at, 1);
          });
          tabsList.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(tab.label) })]));
        });
      }
      var add = make('select', { class: 'aurora-custom-add', 'aria-label': self.t('addQuickAccess') });
      var fillAdd = function () {
        AuroraDocs.setHTML(add, '');
        add.appendChild(make('option', { value: '', text: self.t('addQuickAccess') }));
        allCommands.forEach(function (cmd) {
          if (state.qat.indexOf(cmd.name) < 0) add.appendChild(make('option', { value: cmd.name, text: self.t(cmd.label || cmd.name) }));
        });
      };
      fillAdd();
      add.addEventListener('change', function () { if (add.value) { state.qat.push(add.value); draw(); } });
      draw();
      api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeRibbonHint') }));
      api.body.appendChild(make('h4', { text: self.t('quickAccess') }));
      api.body.appendChild(qatList);
      api.body.appendChild(add);
      api.body.appendChild(make('h4', { text: self.t('customizeTabs') }));
      api.body.appendChild(tabsList);
      var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
      var reset = make('button', { type: 'button', text: self.t('reset') });
      apply.addEventListener('click', function () {
        self._ribbonCustom = { quickAccess: state.qat.slice(), hiddenTabs: state.hidden.slice() };
        self._renderToolbar(); self._saveUIState(); api.close();
      });
      reset.addEventListener('click', function () {
        self._ribbonCustom = null;
        state.qat = defaults.slice(); state.hidden = [];
        fillAdd();
        draw();
      });
      api.foot.appendChild(reset); api.foot.appendChild(apply);
    });
  };

  /** The toolbar option as groups of command names, or null for the default bar order. */
  P._toolbarGroups = function () {
    var def = this.options.toolbar;
    if (!Array.isArray(def)) return null;
    var groups = [];
    var flat = null;
    def.forEach(function (entry) {
      if (Array.isArray(entry)) {
        flat = null;
        if (entry.length) groups.push(entry.slice());
      } else if (typeof entry === 'string' && entry) {
        // Top-level names sit together in one group; a nested array starts a new group.
        if (!flat) { flat = []; groups.push(flat); }
        flat.push(entry);
      }
    });
    return groups;
  };

  // The flat bar's built-in order. Commands are registered in shortcut/ribbon order, which is not
  // the order a reader scans a toolbar in, so the default bar names its groups explicitly. A command
  // added by a plugin (not listed here) is appended after these groups. `defaultToolbar: false`
  // keeps a core command out of the flat bar while leaving it in the ribbon, menus and shortcuts.
  var DEFAULT_TOOLBAR = [
    ['save'],
    ['undo', 'redo'],
    ['bold', 'italic', 'underline', 'strike', 'sub', 'hr', 'pageBreak', 'sup', 'blockType',
      'codeBlock', 'quote', 'font', 'fontSize', 'foreColor', 'backColor', 'clear'],
    ['ul', 'ol', 'indent', 'outdent', 'justify'],
    ['table', 'image', 'link', 'video', 'audio'],
    ['code', 'fullscreen', 'print', 'readOnly'],
    ['commandPalette', 'help', 'about']
  ];

  var FLAT_GROUP_LABELS = {
    save: 'groupFile', undo: 'groupHistory', bold: 'groupInline', ul: 'groupLists',
    table: 'groupInsert', code: 'groupView', commandPalette: 'groupAbout', plugin: 'groupPlugins'
  };

  /** The group caption for a flat group; the first command names an unknown group. */
  P._flatGroupLabel = function (id) {
    var key = FLAT_GROUP_LABELS[id];
    if (key) return this.t(key);
    var cmd = this.commands.get(id);
    return this._groupLabel(cmd && cmd.group || id);
  };

  /** The built-in groups after the user's saved order and hidden commands, with plugin placement applied. */
  P._flatLayout = function (ignoreCustom) {
    var self = this;
    var groups = DEFAULT_TOOLBAR.map(function (names) { return { id: names[0], names: names.slice() }; });
    var custom = ignoreCustom ? null : this._toolbarCustom;
    if (custom && Array.isArray(custom.order) && custom.order.length) {
      var byId = {};
      groups.forEach(function (g) { byId[g.id] = g; });
      var ordered = [];
      custom.order.forEach(function (id) { if (byId[id]) { ordered.push(byId[id]); delete byId[id]; } });
      groups.forEach(function (g) { if (byId[g.id]) ordered.push(g); });
      groups = ordered;
    }
    var hidden = custom && Array.isArray(custom.hidden) ? custom.hidden : [];
    var builtIn = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { builtIn[n] = true; }); });
    groups = groups.map(function (g) {
      return { id: g.id, names: g.names.filter(function (n) {
        var c = self.commands.get(n);
        return hidden.indexOf(n) < 0 && (!c || c.defaultToolbar !== false);
      }) };
    });
    var listed = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { listed[n] = true; }); });
    // With icons the grouped menus are not drawn as a text menubar, so the bar has to carry them
    // itself; a text toolbar renders them in its own row and they are left out here.
    if (this.options.toolbarStyle !== 'text') {
      var menus = [];
      this.commands.forEach(function (cmd) {
        if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false || !self._menuHasItems(cmd)) return;
        menus.push(cmd.name);
        listed[cmd.name] = true;
      });
      if (menus.length) groups.unshift({ id: 'menus', names: menus });
    }
    var extras = [];
    var find = function (name) {
      for (var i = 0; i < groups.length; i++) if (groups[i].names.indexOf(name) >= 0) return groups[i];
      return null;
    };
    this.commands.forEach(function (cmd) {
      if (listed[cmd.name] || builtIn[cmd.name] || hidden.indexOf(cmd.name) >= 0 || cmd.group === 'menus'
        || cmd.defaultToolbar === false || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
      var target = null, at = -1;
      if (cmd.toolbarAfter) { target = find(cmd.toolbarAfter); if (target) at = target.names.indexOf(cmd.toolbarAfter) + 1; }
      else if (cmd.toolbarBefore) { target = find(cmd.toolbarBefore); if (target) at = target.names.indexOf(cmd.toolbarBefore); }
      else if (cmd.toolbarGroup) {
        target = groups.filter(function (g) {
          return g.names.some(function (n) { var c = self.commands.get(n); return c && (c.group === cmd.toolbarGroup || n === cmd.toolbarGroup); });
        })[0] || null;
        if (target) {
          at = target.names.length;
          var order = cmd.toolbarOrder === undefined ? 50 : cmd.toolbarOrder;
          target.names.forEach(function (n, i) {
            var c = self.commands.get(n);
            if (c && (c.toolbarOrder === undefined ? 50 : c.toolbarOrder) > order && at === target.names.length) at = i;
          });
        }
      }
      if (!target) { extras.push(cmd.name); listed[cmd.name] = true; return; }
      if (target.names.indexOf(cmd.name) < 0) target.names.splice(at < 0 ? target.names.length : at, 0, cmd.name);
      listed[cmd.name] = true;
    });
    if (extras.length) groups.push({ id: 'plugin', names: extras });
    return groups.filter(function (g) { return g.names.length; });
  };

  /** Visible controls in visual order, used by the roving tab stop and the overflow measurer. */
  P._visibleToolbarButtons = function () {
    if (!this.toolbar) return [];
    return Array.prototype.filter.call(this.toolbar.querySelectorAll('[data-cmd], .aurora-toolbar-more'), function (b) {
      return !b.hidden && !b.closest('[hidden]') && !b.disabled && b.getClientRects().length > 0;
    });
  };

  P._initRoving = function () {
    if (!this._flatGroups || this._ribbonOn()) return;
    var list = this._visibleToolbarButtons().filter(function (b) { return !b.classList.contains('aurora-menubtn'); });
    list.forEach(function (b, i) { b.tabIndex = i === 0 ? 0 : -1; });
  };

  P._initToolbarKeys = function () {
    if (this._toolbarKeysBound) return;
    this._toolbarKeysBound = true;
    var self = this;
    this.toolbar.addEventListener('focusin', function (e) {
      var b = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!b) return;
      self._visibleToolbarButtons().forEach(function (x) { x.tabIndex = x === b ? 0 : -1; });
    });
    this.toolbar.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest && e.target.closest('.aurora-menubtn')) return;   // the menu bar has its own keys
      var btn = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!btn) return;
      var keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      var list = self._visibleToolbarButtons();
      var i = list.indexOf(btn);
      if (i < 0) return;
      var next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
        : (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? (i + 1) % list.length
          : (i - 1 + list.length) % list.length;
      e.preventDefault();
      list.forEach(function (b, j) { b.tabIndex = j === next ? 0 : -1; });
      list[next].focus();
    });
  };

  /** Folds trailing commands into a More menu when the flat bar would take too many rows. */
  P._layoutFlatToolbar = function () {
    if (this._ribbonOn() || !this._flatGroups || !this._flatMore || this._toolbarGroups() || this.options.toolbarOverflow === 'wrap') return;
    var width = this.toolbar.clientWidth;
    var maxRows = width && width <= 520 ? 1 : width && width <= 900 ? 2 : 0;
    this._flatGroups.forEach(function (g) {
      g.el.hidden = false;
      g.nodes.forEach(function (n) { n.hidden = false; });
      if (g.sep) g.sep.hidden = false;
    });
    this._flatMore.hidden = true;
    this._flatHidden = [];
    if (!maxRows) { this._initRoving(); return; }
    var rows = function () {
      var tops = {};
      self._visibleToolbarButtons().forEach(function (b) { tops[Math.round(b.getBoundingClientRect().top)] = true; });
      return Object.keys(tops).length;
    };
    var self = this;
    while (rows() > maxRows) {
      var list = this._visibleToolbarButtons().filter(function (b) { return b !== self._flatMore; });
      if (!list.length) break;
      var last = list[list.length - 1];
      last.hidden = true;
      this._flatHidden.unshift(last.getAttribute('data-cmd'));
      var seen = false;
      this._flatGroups.forEach(function (g) {
        var any = g.nodes.some(function (n) { return !n.hidden; });
        g.el.hidden = !any;
        if (g.sep) g.sep.hidden = !any || !seen;
        if (any) seen = true;
      });
    }
    this._flatMore.hidden = !this._flatHidden.length;
    if (this._flatHidden.length) {
      this._flatMore.setAttribute('aria-label', this.t('toolbarMore') + ' (' + this._flatHidden.length + ')');
      this.toolbar.appendChild(this._flatMore);
    }
    this._initRoving();
  };

  P._openToolbarMore = function () {
    var self = this;
    var box = make('div', { class: 'aurora-more-menu', role: 'menu', 'aria-label': this.t('toolbarMore') });
    this._flatHidden.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var sc = self._shortcutFor(cmd);
      var b = make('button', { type: 'button', class: 'aurora-more-item', role: 'menuitem' }, [
        make('span', { text: self.t(cmd.label || cmd.name) })
      ]);
      if (sc) b.appendChild(make('kbd', { text: self._shortcutLabel(sc) }));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { self._closePopover(); self._runCommand(cmd, self._flatMore); });
      box.appendChild(b);
    });
    this._openPopover_(this._flatMore, box, { name: 'toolbarMore', panelRole: 'menu' });
  };

  P.openToolbarCustomize = function () {
    if (!this._modalBuildersInit && !this._modalBuilders) { this.notify('Customize toolbar is unavailable', 'error'); return null; }
    if (this._modalBuildersInit) this._modalBuildersInit();
    var self = this;
    if (!this._modalBuilders.toolbarCustomize) {
      this.registerModal('toolbarCustomize', function (api) {
        var base = self._flatLayout(true).map(function (g) {
          return { id: g.id, names: g.names.filter(function (n) { var c = self.commands.get(n); return !!c && !c.hidden && c.defaultToolbar !== false && self.features[n] !== false; }) };
        }).filter(function (g) { return g.names.length; });
        var saved = self._toolbarCustom || {};
        var order = Array.isArray(saved.order) && saved.order.length ? saved.order.slice() : base.map(function (g) { return g.id; });
        base.forEach(function (g) { if (order.indexOf(g.id) < 0) order.push(g.id); });
        var hidden = Array.isArray(saved.hidden) ? saved.hidden.slice() : [];
        var list = make('div', { class: 'aurora-custom-groups' });
        api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeToolbarHint') }));
        api.body.appendChild(list);
        var draw = function () {
          list.textContent = '';
          order.forEach(function (id, gi) {
            var group = base.filter(function (g) { return g.id === id; })[0];
            if (!group) return;
            var head = make('div', { class: 'aurora-custom-head' }, [
              make('strong', { text: self._flatGroupLabel(id) }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: gi === 0 }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: gi === order.length - 1 })
            ]);
            head.querySelectorAll('button')[0].addEventListener('click', function () { order.splice(gi - 1, 0, order.splice(gi, 1)[0]); draw(); });
            head.querySelectorAll('button')[1].addEventListener('click', function () { order.splice(gi + 1, 0, order.splice(gi, 1)[0]); draw(); });
            var section = make('section', { class: 'aurora-custom-group' }, [head]);
            group.names.forEach(function (name) {
              var cmd = self.commands.get(name);
              if (!cmd) return;
              var cb = make('input', { type: 'checkbox' });
              cb.checked = hidden.indexOf(name) < 0;
              cb.addEventListener('change', function () {
                var at = hidden.indexOf(name);
                if (cb.checked && at >= 0) hidden.splice(at, 1);
                if (!cb.checked && at < 0) hidden.push(name);
              });
              section.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(cmd.label || cmd.name) })]));
            });
            list.appendChild(section);
          });
        };
        draw();
        var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
        apply.addEventListener('click', function () {
          self._toolbarCustom = { order: order.slice(), hidden: hidden.slice() };
          self._renderToolbar(); self._saveUIState(); api.close();
        });
        var reset = make('button', { type: 'button', text: self.t('reset') });
        reset.addEventListener('click', function () {
          self._toolbarCustom = null; self._renderToolbar(); self._saveUIState(); api.close();
        });
        api.foot.appendChild(reset); api.foot.appendChild(apply);
      });
    }
    return this.openModal('toolbarCustomize');
  };

  P._resetToolbar = function () {
    this._toolbarCustom = null;
    this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._setupToolbarContext = function () {
    if (this._toolbarContextBound) return;
    this._toolbarContextBound = true;
    var self = this;
    this.toolbar.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest('[data-cmd]')) return;
      e.preventDefault();
      self.openContextMenu(e.clientX, e.clientY, [
        { label: self.t('customizeToolbar'), run: function () { self.openToolbarCustomize(); } },
        { label: self.t('resetToolbar'), run: function () { self._resetToolbar(); } }
      ]);
    });
  };

  /** The source/read-only chip and the code button's mode label. */
  P._updateToolbarMode = function () {
    if (!this.toolbar) return;
    var code = this.mode === 'code', ro = !!this._readOnly;
    this.toolbar.classList.toggle('aurora-mode-code', code);
    this.root.classList.toggle('aurora-readonly', ro);
    var chip = this.toolbar.querySelector('.aurora-mode-chip');
    if (!chip) {
      chip = make('span', { class: 'aurora-mode-chip', 'aria-live': 'polite' });
      this.toolbar.insertBefore(chip, this.toolbar.firstChild);
    }
    chip.hidden = !(code || ro);
    chip.textContent = code ? this.t('code') : ro ? this.t('readOnly') : '';
    var btn = this.toolbar.querySelector('[data-cmd="code"]');
    if (btn) {
      var label = code ? this.t('visualView') : this.t('code');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('data-tooltip', label);
    }
    this._updateButtonStates();
  };

  P._setSaveState = function (state) {
    this._saveState = state;
    this._syncSaveButton();
    clearTimeout(this._saveStateTimer);
    if (state === 'saved' || state === 'error') {
      var self = this;
      this._saveStateTimer = setTimeout(function () {
        if (self._saveState === state) { self._saveState = 'idle'; self._syncSaveButton(); }
      }, 2500);
    }
  };

  P._flashCommandError = function (btn) {
    if (!btn) return;
    btn.classList.add('aurora-cmd-error');
    setTimeout(function () { btn.classList.remove('aurora-cmd-error'); }, 1200);
  };

  P._returnToolbarFocus = function () {
    var self = this;
    setTimeout(function () {
      if (self._destroyed || self._modals.length || self._openPopover || self._openMenu) return;
      if (self.mode === 'code') self._sourceFocus(); else self.editable.focus();
    }, 0);
  };

  P._renderToolbar = function () {
    if (!this.toolbar) return;
    this._hideKeyTips();
    var self = this;
    // A markup profile can leave every ribbon tab empty (plain text turns the formatting commands
    // off). A ribbon with no tabs is chrome around nothing, so the surviving commands fall back to
    // the flat bar; `_ribbonEmpty` makes the checks below agree that this render is not a ribbon.
    this._ribbonEmpty = false;
    var ribbon = this._ribbonOn();
    var ribbonTabs = ribbon ? this._ribbonTabs() : null;
    if (ribbon && (!ribbonTabs || !ribbonTabs.length)) {
      this._ribbonEmpty = true;
      ribbon = false;
      ribbonTabs = null;
    }
    this.toolbar.textContent = '';
    this.toolbar.classList.toggle('aurora-ribbon', ribbon);
    this._flatGroups = null;
    this._flatMore = null;
    this._flatHidden = [];
    this._fontBtn = null;
    // Text menus (toolbarStyle: 'text') form one menu bar across the top. Everything else follows it.
    // The ribbon has its own tabs, so it ignores that style.
    var textMenus = !ribbon && this.options.toolbarMenus && this.options.toolbarStyle === 'text' ? make('div', { class: 'aurora-menubar', role: 'group', 'aria-label': this.t('menus') || 'Menus' }) : null;
    var textMenuCount = 0;
    if (ribbon) {
      this._renderRibbon(ribbonTabs);
    } else {
      var groups = this._toolbarGroups();
      if (groups) {
        var shown = 0;
        var seen = Object.create(null);
        groups.forEach(function (names) {
          var nodes = [];
          names.forEach(function (name) {
            var cmd = self.commands.get(name);
            // Unknown, hidden, contextual and disabled commands are skipped, and a name listed
            // twice keeps its first place only.
            if (!cmd || seen[name] || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            seen[name] = true;
            var node = self._buildControl(cmd);
            if (node) nodes.push(node);
          });
          if (!nodes.length) return;
          if (shown++) self.toolbar.appendChild(make('span', { class: 'aurora-sep', role: 'separator' }));
          nodes.forEach(function (node) { self.toolbar.appendChild(node); });
        });
      } else {
        shown = 0;
        this._flatGroups = [];
        var layout = this._flatLayout();
        layout.forEach(function (entry) {
          var group = make('div', { class: 'aurora-toolbar-group', role: 'group' });
          group.setAttribute('aria-label', self._flatGroupLabel(entry.id));
          var nodes = [];
          entry.names.forEach(function (name) {
            var cmd = self.commands.get(name);
            if (!cmd || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            var node = self._buildControl(cmd);
            if (node) { group.appendChild(node); nodes.push(node); }
          });
          if (!nodes.length) return;
          var sep = null;
          if (shown++) {
            sep = make('span', { class: 'aurora-sep', role: 'separator' });
            self.toolbar.appendChild(sep);
          }
          self.toolbar.appendChild(group);
          self._flatGroups.push({ el: group, nodes: nodes, sep: sep });
        });
        // Text menus are a separate row; their commands must not also appear as icon buttons.
        if (textMenus) {
          this.commands.forEach(function (cmd) {
            if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false) return;
            // A menu whose members the profile turned off would open onto nothing: leave it out.
            if (!self._menuHasItems(cmd)) return;
            var mb = self._buildControl(cmd);
            if (mb) { textMenus.appendChild(mb); textMenuCount++; }
          });
          if (textMenuCount) self.toolbar.insertBefore(textMenus, self.toolbar.firstChild);
        }
        if (!this._toolbarGroups()) {
          this._flatMore = make('button', {
            type: 'button', class: 'aurora-btn aurora-toolbar-more', hidden: true,
            'data-tooltip': this.t('toolbarMore'), 'aria-label': this.t('toolbarMore'),
            'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-disabled': 'false'
          }, [make('span', { class: 'aurora-btn-text', text: '⋯' })]);
          this._flatMore.addEventListener('mousedown', function (e) { e.preventDefault(); });
          this._flatMore.addEventListener('click', function (e) { e.stopPropagation(); self._openToolbarMore(); });
          this.toolbar.appendChild(this._flatMore);
        }
      }
    }
    // The auto-hide pin is rebuilt with the toolbar, since rendering clears it. A locked editor
    // has no pin: its toolbar stays hidden and cannot be opened.
    if (this.options.autoHideToolbar && !this._locked) this._appendAutoHidePin();
    this._applyMobileToolbar();
    this._updateButtonStates();
    this._updateFontIndicator();
    this._syncSaveButton();
    this._markTooltipEdges();
    this._initToolbarKeys();
    this._updateToolbarMode();
    this._layoutFlatToolbar();
    this._initRoving();
    this._setupToolbarContext();
  };

  /** Buttons in the right half of the toolbar get tooltips anchored to their right edge, so they stay on screen. */
  P._markTooltipEdges = function () {
    if (!this.toolbar) return;
    var tb = this.toolbar.getBoundingClientRect();
    var mid = tb.left + tb.width / 2;
    this.toolbar.querySelectorAll('[data-tooltip]').forEach(function (btn) {
      var r = btn.getBoundingClientRect();
      btn.classList.toggle('aurora-tip-end', r.width > 0 && r.left > mid);
    });
  };

  P._buildControl = function (cmd) {
    var self = this;
    var label = this.t(cmd.label || cmd.name);
    var ribbon = this._ribbonOn();
    if (!ribbon && this.options.toolbarStyle === 'text' && cmd.accessKey && cmd.type === 'popover') return this._buildTextMenu(cmd, label);
    var sc = this._shortcutFor(cmd);
    var tip = sc ? label + ' (' + this._shortcutLabel(sc) + ')' : label;
    // A command may name its icon file with an `icon` field; otherwise the command's own name is used.
    var icon = this._iconNode(cmd.icon || cmd.name);
    var content = [];
    if (icon) content.push(icon);
    if (cmd.text || !icon) content.push(make('span', { class: 'aurora-btn-text', text: cmd.text ? this.t(cmd.text) : label }));

    if (cmd.type === 'button' || !cmd.type) {
      // Ribbon buttons are large: icon above a short label, as in Office 2007.
      if (ribbon && icon && !cmd.text) content.push(make('span', { class: 'aurora-btn-label', text: label }));
      var btn = make('button', {
        type: 'button', class: 'aurora-btn' + (icon ? ' has-icon' : '') + (ribbon ? ' aurora-ribbon-big' : ''), 'data-cmd': cmd.name,
        'data-tooltip': tip, 'aria-label': label, 'aria-disabled': 'false', tabindex: '0'
      }, content);
      if (sc) btn.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
      if (cmd.active) btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep the selection
      btn.addEventListener('click', function (e) {
        self._runCommand(cmd, btn);
        if (e.detail === 0) self._returnToolbarFocus();
      });
      return btn;
    }

    // popover-backed controls: font, size, block, colours, and plugin menus. In the ribbon the
    // document-level controls are large fields too: their icon sits above the current value, as on
    // the other ribbon buttons, instead of shrinking into a compact row.
    var ribbonField = ribbon && (cmd.type === 'block' || cmd.type === 'font' || cmd.type === 'color' || cmd.name === 'justify');
    if (ribbonField && !cmd.text) content.push(make('span', { class: 'aurora-btn-text', text: label }));
    var pop = make('button', {
      type: 'button', class: 'aurora-btn' + (cmd.type === 'color' ? ' aurora-btn-color' : '') + (ribbon ? (ribbonField ? ' aurora-ribbon-field' : ' aurora-ribbon-compact') : ''), 'data-cmd': cmd.name,
      'data-tooltip': tip, 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-disabled': 'false'
    }, content.concat(cmd.type === 'color' ? [make('span', { class: 'aurora-swatch-bar', style: { background: cmd.swatch || 'currentColor' } })] : []));
    pop.setAttribute('aria-label', label);
    if (sc) pop.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
    if (cmd.type === 'font') {
      pop.classList.add('aurora-btn-wide');
      // The font-name and font-size controls each follow the caret. Track both.
      if (cmd.name === 'font') this._fontBtn = pop;
      if (cmd.name === 'fontSize') this._fontSizeBtn = pop;
    }
    if (cmd.name === 'blockType') this._blockBtn = pop;
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, pop); });
    return pop;
  };

  /** The theme class for a panel on <body>, outside the editor root, which no longer inherits it. */
  P._panelTheme = function () {
    if (this.themeName) return 'aurora-theme-' + this.themeName();
    return this.root && this.root.classList.contains('aurora-theme-dark') ? 'aurora-theme-dark' : 'aurora-theme-light';
  };

  /** Opens a control's popover, or closes it when that same control already has it open. */
  P._togglePopover = function (cmd, btn) {
    this._saveSelectionForUI();
    if (this._openPopover && this._openPopover.owner === btn) { this._closePopover(); return; }
    this._closePopover();
    var content = cmd.popover ? cmd.popover.call(cmd, this, btn) : null;
    if (content) this._openPopover_(btn, content, cmd);
  };

  /** A menu shown as text across the toolbar: its icon, the label, and the access key underlined. */
  P._buildTextMenu = function (cmd, label) {
    var self = this;
    var key = String(cmd.accessKey).toLowerCase();
    var idx = label.toLowerCase().indexOf(key);
    var text = idx >= 0
      ? [document.createTextNode(label.slice(0, idx)), make('u', { class: 'aurora-mnemonic', text: label.charAt(idx) }), document.createTextNode(label.slice(idx + 1))]
      : [document.createTextNode(label)];
    var content = [];
    var icon = this._iconNode(cmd.icon || cmd.name);
    if (icon) content.push(icon);
    content.push(make('span', { class: 'aurora-menu-label' }, text));
    var btn = make('button', {
      type: 'button', class: 'aurora-menubtn', 'data-cmd': cmd.name, 'data-access-key': key,
      // The menu opens with its underlined letter while the bar has focus (see _onMenuBarKey).
      'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-keyshortcuts': key.toUpperCase(),
      'aria-label': label, title: label + ' (' + key.toUpperCase() + ')'
    }, content);
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, btn); });
    // With a text menu open, moving the pointer onto another menu opens that menu and closes the
    // previous one, like a menu bar. Keyboard movement is handled separately (_onMenuBarKey).
    btn.addEventListener('mouseenter', function () {
      if (!self._openPopover || self._openPopover.owner === btn) return;
      if (!btn.closest('.aurora-toolbar') || self._openPopover.owner.closest('.aurora-toolbar') !== btn.closest('.aurora-toolbar')) return;
      btn.focus({ preventScroll: true });
      self._togglePopover(cmd, btn);
    });
    return btn;
  };

  /**
   * Keys for the text menu bar. They work only while a menu button has keyboard focus, so they
   * never run while the user is typing in the document, and they add no global shortcut that
   * could clash with editor or browser shortcuts. Left/Right move to the next or previous menu;
   * while a menu is open they also open the neighbouring menu and close the current one.
   * A menu's underlined letter moves focus to that menu and opens it.
   */
  P._onMenuBarKey = function (e) {
    if (this.options.toolbarStyle !== 'text' || this._locked) return false;
    var btn = e.target && e.target.closest ? e.target.closest('.aurora-menubtn') : null;
    if (!btn || !this.toolbar || !this.toolbar.contains(btn)) return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    var self = this;
    var menus = Array.prototype.slice.call(this.toolbar.querySelectorAll('.aurora-menubtn'));
    var idx = menus.indexOf(btn);
    var openHere = !!(this._openPopover && this._openPopover.owner === btn);
    var go = function (target) {
      target.focus();
      self._closePopover();
      self._saveSelectionForUI();
      var cmd = self.commands.get ? self.commands.get(target.getAttribute('data-cmd')) : null;
      var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, target) : null;
      if (content) self._openPopover_(target, content, cmd);
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      var step = e.key === 'ArrowRight' ? 1 : -1;
      var next = menus[(idx + step + menus.length) % menus.length];
      e.preventDefault();
      if (this._openPopover || openHere) go(next); else next.focus();
      return true;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      if (openHere) return false;   // already open: let the click or key handling of the menu proceed
      e.preventDefault();
      btn.click();
      return true;
    }
    if (/^[a-z]$/i.test(e.key || '') && !openHere) {
      var letter = e.key.toLowerCase();
      var match = menus.filter(function (m) { return m.getAttribute('data-access-key') === letter; })[0];
      if (match) { e.preventDefault(); match.focus(); match.click(); return true; }
    }
    return false;
  };

  // Auto-hide the toolbar: it stays out of the way until the editor is focused or hovered.
  // A pin button keeps it open. The pin state is kept on the editor, not in the saved content.
  P._setupAutoHide = function () {
    var self = this, tb = this.toolbar;
    tb.classList.add('aurora-tb-autohide');
    this._tbPinned = false;   // pin state lives on the editor, so it survives toolbar rebuilds
    var show = function () { if (self._locked) return; tb.classList.add('aurora-tb-show'); };
    var hide = function () { if (!self._tbPinned) tb.classList.remove('aurora-tb-show'); };
    this.main.addEventListener('mouseenter', show);
    this.main.addEventListener('mouseleave', hide);
    this.main.addEventListener('focusin', show);
    this.main.addEventListener('focusout', function () { setTimeout(function () {
      if (!self.main.contains(document.activeElement)) hide();
    }, 0); });
  };

  // Builds the pin button for the toolbar. It is called on every render, because rendering clears the bar.
  P._appendAutoHidePin = function () {
    var self = this, tb = this.toolbar;
    var pinned = !!this._tbPinned;
    var pin = make('button', {
      type: 'button', class: 'aurora-btn aurora-tb-pin', 'aria-pressed': String(pinned),
      'aria-label': this.t('pinToolbar'), 'data-tooltip': this.t('pinToolbar')
    }, [make('span', { text: '📌' })]);
    pin.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pin.addEventListener('click', function () {
      if (self._locked) return;   // a locked editor has no toolbar to pin
      self._tbPinned = !self._tbPinned;
      tb.classList.toggle('aurora-tb-pinned', self._tbPinned);
      tb.classList.toggle('aurora-tb-show', self._tbPinned);
      pin.setAttribute('aria-pressed', String(self._tbPinned));
    });
    tb.classList.toggle('aurora-tb-pinned', pinned);
    // In ribbon mode the pin belongs in the tab strip, not under the panels.
    (tb.querySelector('.aurora-ribbon-tabs') || tb).appendChild(pin);
  };

  // Collapsed side toolbar: the editor keeps only a narrow rail with a Tools button. The full toolbar opens from
  // it as a panel on <body>, beside the rail, so the text does not move. Escape, a click outside the panel, or
  // choosing a command closes it, and focus returns to the rail button.
  P._setupCollapsedSide = function () {
    var self = this;
    this.railButton = make('button', {
      type: 'button', class: 'aurora-btn aurora-side-rail', 'aria-haspopup': 'true', 'aria-expanded': 'false',
      'aria-label': this.t('tools') || 'Tools', 'data-tooltip': this.t('tools') || 'Tools'
    }, [make('span', { class: 'aurora-btn-text', text: this.t('tools') || 'Tools' })]);
    this.railButton.addEventListener('mousedown', function (e) { e.preventDefault(); });
    this.railButton.addEventListener('click', function () { self._toggleSidePanel(); });
    this.toolbar.classList.add('aurora-tb-collapsed');
    this._sidePanelOpen = false;
  };

  /** Opens the collapsed side toolbar's panel (sideToolbar: 'collapsed'). Does nothing for other toolbars or when locked. */
  P.openToolbar = function () { if (this._sideCollapsed) this._openSidePanel(); };
  /** Closes the collapsed side toolbar's panel. Focus returns to its Tools button. */
  P.closeToolbar = function () { if (this._sideCollapsed) this._closeSidePanel(true); };

  P._toggleSidePanel = function () {
    if (this._sidePanelOpen) this._closeSidePanel(true);
    else this._openSidePanel();
  };

  P._openSidePanel = function () {
    if (this._sidePanelOpen || this._locked) return;
    var self = this, tb = this.toolbar;
    this._sidePanelOpen = true;
    this.railButton.setAttribute('aria-expanded', 'true');
    // Panel: the toolbar itself, moved to <body> with fixed positioning beside the rail, so the editor's
    // overflow:clip cannot cut it off. Its theme class is copied from the editor.
    this._sidePanelHome = { parent: tb.parentNode, next: tb.nextSibling };
    // The side-toolbar rules are scoped to .aurora.aurora-tb-left (or -right), and the panel is no longer inside
    // the editor root, so the panel carries those classes and the editor's CSS variables itself.
    var placement = this.options.placement === 'right' ? 'right' : 'left';
    tb.classList.add('aurora', 'aurora-tb-' + placement, 'aurora-side-panel', this._panelTheme(), 'aurora-tb-show');
    if (this.root && this.root.style.cssText) tb.setAttribute('style', this.root.style.cssText);
    tb.setAttribute('role', 'toolbar');
    document.body.appendChild(tb);
    // The panel is 46px wide and clips its own overflow, so a host tooltip drawn inside it is cut
    // off. A native title escapes that box; the buttons keep their aria-label and data-tooltip.
    var tips = tb.querySelectorAll('[data-tooltip]:not([title])');
    for (var i = 0; i < tips.length; i++) tips[i].setAttribute('title', tips[i].getAttribute('data-tooltip'));
    this._placeSidePanel();
    this._sidePanelOutside = function (e) {
      if (tb.contains(e.target) || self.railButton.contains(e.target)) return;
      self._closeSidePanel(false);
    };
    this._sidePanelKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); self._closeSidePanel(true); }
    };
    // A command chosen from the panel closes it; the command then runs as usual.
    this._sidePanelPick = function (e) {
      if (e.target.closest && e.target.closest('.aurora-btn, .aurora-popover-item') && !e.target.closest('.aurora-tb-pin')) {
        if (!e.target.closest('[aria-haspopup="true"], [aria-expanded]')) self._closeSidePanel(false);
      }
    };
    setTimeout(function () {
      document.addEventListener('mousedown', self._sidePanelOutside, true);
      document.addEventListener('keydown', self._sidePanelKey, true);
      tb.addEventListener('click', self._sidePanelPick);
    }, 0);
    var first = tb.querySelector('button');
    if (first) first.focus();
  };

  // Places the panel right of the rail (left toolbar) or left of it (right toolbar), kept inside the viewport.
  P._placeSidePanel = function () {
    var tb = this.toolbar, r = this.railButton.getBoundingClientRect();
    var MARGIN = 8, vw = window.innerWidth, vh = window.innerHeight;
    var w = tb.offsetWidth || 46, h = Math.min(tb.scrollHeight, vh - 2 * MARGIN);
    var onLeft = this.options.placement === 'left';
    var left = onLeft ? r.right + 4 : r.left - w - 4;
    left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
    var top = Math.max(MARGIN, Math.min(r.top, vh - h - MARGIN));
    tb.style.position = 'fixed';
    tb.style.left = left + 'px';
    tb.style.top = top + 'px';
    tb.style.maxHeight = (vh - top - MARGIN) + 'px';
  };

  P._closeSidePanel = function (returnFocus) {
    if (!this._sidePanelOpen) return;
    var tb = this.toolbar, home = this._sidePanelHome;
    this._sidePanelOpen = false;
    document.removeEventListener('mousedown', this._sidePanelOutside, true);
    document.removeEventListener('keydown', this._sidePanelKey, true);
    tb.removeEventListener('click', this._sidePanelPick);
    tb.classList.remove('aurora', 'aurora-tb-left', 'aurora-tb-right', 'aurora-side-panel', 'aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-tb-show');
    tb.removeAttribute('style');
    if (home && home.parent) home.parent.insertBefore(tb, home.next && home.next.parentNode === home.parent ? home.next : null);
    this.railButton.setAttribute('aria-expanded', 'false');
    if (returnFocus && this.railButton.focus) this.railButton.focus();
  };

  P._saveSelectionForUI = function () {
    var r = this._currentRange();
    if (r) this._savedRange = r;
  };

  // While locked, only print and fullscreen may run. Every other command, from the toolbar, a menu
  // or a shortcut, is refused here, so no path can change the content.
  var LOCK_ALLOWED = { print: true, fullscreen: true };
  P._lockBlocks = function (cmd) { return !!this._locked && !LOCK_ALLOWED[cmd.name]; };

  P._runCommand = function (cmd, btn) {
    if (this._destroyed) return;
    if (this._lockBlocks(cmd)) return;
    if (this.mode === 'code' && cmd.codeView !== true && !cmd.handlesCode) {
      if (cmd.codeFallback) { cmd.codeFallback.call(cmd, this, btn); return; }
      this.notify(this.t('notInCodeView'), 'error');
      return;
    }
    this._restoreRange();
    // A command that only has a popover (such as Emoji) opens it, anchored to the button that
    // triggered it. Without this, choosing it from a menu did nothing.
    if (typeof cmd.run !== 'function' && typeof cmd.popover === 'function') {
      var anchor = btn || this.toolbar.querySelector('[data-cmd="' + cmd.name + '"]') || this.toolbar.querySelector('[data-cmd="insertMenu"]') || this.toolbar;
      var content = cmd.popover.call(cmd, this, anchor);
      if (content) this._openPopover_(anchor, content, cmd);
      this._updateButtonStates();
      return;
    }
    try {
      if (typeof cmd.run === 'function') cmd.run.call(cmd, this, btn);
    } catch (err) {
      console.error('AuroraDocs command "' + cmd.name + '" failed:', err);
      this._flashCommandError(btn);
      this.notify(String(err && err.message || err), 'error');
    }
    this._updateButtonStates();
  };

  P._updateButtonStates = function () {
    if (!this.toolbar) return;
    var self = this;
    this._updateColourBars();
    this.toolbar.querySelectorAll('[data-cmd]').forEach(function (btn) {
      var cmd = self.commands.get(btn.getAttribute('data-cmd'));
      if (!cmd) return;
      if (cmd.active) {
        var on = false;
        try { on = !!cmd.active.call(cmd, self); } catch (e) { on = false; }
        if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        else btn.classList.toggle('aurora-on', on);
      }
      var blocked = self.mode === 'code' && !cmd.handlesCode && !cmd.codeFallback;
      var keep = cmd.name === 'readOnly' || cmd.name === 'print' || cmd.name === 'fullscreen' || cmd.name === 'save';
      if (blocked || (self._readOnly && !keep)) btn.disabled = true;
      else if (cmd.enabled) {
        var ok = true;
        try { ok = !!cmd.enabled.call(cmd, self); } catch (e) { ok = true; }
        btn.disabled = !ok;
      } else btn.disabled = false;
      // Every button reports its disabled state to assistive technology, including the ones no
      // command gates: a disabled native button cannot be focused, so aria-disabled is the only
      // state a screen reader can announce from outside it.
      btn.setAttribute('aria-disabled', btn.disabled ? 'true' : 'false');
      if (btn.disabled && (blocked || self._readOnly)) { btn.title = self.t(blocked ? 'notInCodeView' : 'readOnly'); btn._auroraReasonTitle = true; }
      else if (btn.disabled && cmd.enabled) { btn.title = self.t('unavailable') || ''; btn._auroraReasonTitle = true; }
      else if (btn._auroraReasonTitle) { btn.removeAttribute('title'); btn._auroraReasonTitle = false; }
    });
  };

  P._updateFontIndicator = function () {
    if (!this._fontBtn) return;
    var info = this.getFontAtCaret();
    var name = this._fontNameFor(info.family);
    var label = this._fontBtn.querySelector('.aurora-btn-text');
    if (label) label.textContent = name;
    this._fontBtn.setAttribute('title', name + ' · ' + info.element);
    // The accessible name must contain the visible text, so it is the command label plus the current value.
    this._fontBtn.setAttribute('aria-label', this.t('font') + ': ' + name);
    if (this._fontSizeBtn) {
      var size = info.size || '';
      var sizeText = this._fontSizeBtn.querySelector('.aurora-btn-text');
      if (sizeText && size) sizeText.textContent = size;
      this._fontSizeBtn.setAttribute('aria-label', this.t('fontSize') + ': ' + (size || ''));
    }
    if (this._blockBtn) {
      var block = this.getBlockType();
      var blockNames = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
      var blockLabel = this.t(blockNames[block] || 'paragraph');
      var blockText = this._blockBtn.querySelector('.aurora-btn-text');
      if (blockText) blockText.textContent = blockLabel;
      this._blockBtn.setAttribute('aria-label', this.t('blockType') + ': ' + blockLabel);
    }
  };

  P._fontNameFor = function (family) {
    var list = this.options.fonts || [];
    var norm = function (s) { return String(s || '').replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase(); };
    for (var i = 0; i < list.length; i++) {
      var first = norm(list[i].family.split(',')[0]);
      if (norm(family).indexOf(first) === 0) return list[i].name;
    }
    return family ? family.split(',')[0].replace(/["']/g, '').trim() : this.t('noFont');
  };

  /* ---------- popovers ---------- */

  P._openPopover_ = function (anchor, content, cmd) {
    this._closePopover();
    // Menus hold menu items. A command whose panel holds free-form content (a list of notes,
    // a form) sets panelRole: 'group' so it isn't announced as a menu.
    var role = cmd && cmd.panelRole ? cmd.panelRole : 'menu';
    var pop = make('div', { class: 'aurora-popover', role: role, 'aria-label': this.t(cmd && cmd.label || 'more') });
    pop.appendChild(content);
    // Like the context menu, the panel sits on <body> with fixed positioning, so the editor's
    // overflow:clip can't cut it off. It carries the editor's theme class to get the same colours.
    pop.classList.add(this._panelTheme());
    pop.style.position = 'fixed';
    document.body.appendChild(pop);
    this._positionPopover(pop, anchor);
    anchor.setAttribute('aria-expanded', 'true');
    var self = this;
    this._openPopover = { el: pop, owner: anchor, cmd: cmd, onClose: cmd && cmd.onClose };
    var out = function (e) {
      if (pop.contains(e.target) || anchor.contains(e.target)) return;
      self._closePopover();
      document.removeEventListener('mousedown', out, true);
    };
    this._popoverOutside = out;
    // The panel is outside the editor, so the editor's Escape handler does not see keys pressed in it.
    this._popoverKey = function (e) {
      if (e.key === 'Escape') { self._closePopover(); anchor.focus && anchor.focus(); return; }
      // In a text menu bar, Left and Right move to the neighbouring menu from inside an open menu too.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && anchor.classList.contains('aurora-menubtn') && self.options.toolbarStyle === 'text') {
        var menus = Array.prototype.slice.call(self.toolbar.querySelectorAll('.aurora-menubtn'));
        var step = e.key === 'ArrowRight' ? 1 : -1;
        var next = menus[(menus.indexOf(anchor) + step + menus.length) % menus.length];
        e.preventDefault();
        e.stopPropagation();
        self._closePopover();
        next.focus();
        var cmd = self.commands.get(next.getAttribute('data-cmd'));
        var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, next) : null;
        if (content) self._openPopover_(next, content, cmd);
      }
    };
    setTimeout(function () {
      document.addEventListener('mousedown', out, true);
      document.addEventListener('keydown', self._popoverKey, true);
    }, 0);
    var first = pop.querySelector('button,input,select');
    if (first) first.focus();
    return pop;
  };

  /**
   * Places a toolbar panel directly under its button (or above it on a bottom toolbar), aligned
   * to the button's left edge. If the panel doesn't fit on the chosen side it flips to the other
   * side; it is then clamped to the viewport, and capped in height so a long list scrolls.
   */
  P._positionPopover = function (pop, anchor) {
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    // Every toolbar dropdown opens from its own button: directly below it, or above it on a bottom
    // toolbar. Measuring the whole bar instead put panels far from their buttons (see the placement check).
    var ar = anchor.getBoundingClientRect();
    var wantAbove = this.options.placement === 'bottom';
    // Cap height to the space on the preferred side first, so a long list still fits there.
    var roomBelow = vh - ar.bottom - GAP - MARGIN;
    var roomAbove = ar.top - GAP - MARGIN;
    var roomSide = wantAbove ? roomAbove : roomBelow;
    if (roomSide > 0 && pop.offsetHeight > roomSide) pop.style.maxHeight = Math.max(120, roomSide) + 'px';
    var h = pop.offsetHeight;
    var below = ar.bottom + GAP;
    var above = ar.top - GAP - h;
    var top = wantAbove ? ((above >= MARGIN || roomBelow < h) ? above : below)
      : ((below + h <= vh - MARGIN || roomAbove < h) ? below : above);
    pop.style.top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN)) + 'px';
    pop.style.left = Math.max(MARGIN, Math.min(ar.left, vw - pop.offsetWidth - MARGIN)) + 'px';
  };

  /**
   * Attaches an inline popup (slash or mention list) to the page body, fixed, so the editor's
   * overflow:clip cannot cut it off, and copies the editor's theme class. Call placeAtCaret()
   * with the caret rectangle each time the popup is redrawn.
   */
  P._attachInlinePopup = function (popup) {
    popup.classList.add(this._panelTheme());
    popup.style.position = 'fixed';
    if (popup.parentNode !== document.body) document.body.appendChild(popup);
    return popup;
  };

  /** Places an inline popup just under the caret rectangle, flipping above it when there is no room below. */
  P._placeAtCaret = function (popup, caret) {
    if (!caret) return;
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    var h = popup.offsetHeight, w = popup.offsetWidth;
    var below = caret.bottom + GAP;
    var above = caret.top - GAP - h;
    var top = (below + h <= vh - MARGIN || above < MARGIN) ? below : above;
    top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
    var left = Math.max(MARGIN, Math.min(caret.left, vw - w - MARGIN));
    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
  };

  /** Removes an inline popup from the page body. */
  P._detachInlinePopup = function (popup) {
    if (popup && popup.parentNode) popup.parentNode.removeChild(popup);
  };

  P._closePopover = function () {
    if (!this._openPopover) return;
    var o = this._openPopover;
    this._openPopover = null;
    if (o.owner) o.owner.setAttribute('aria-expanded', 'false');
    if (typeof o.onClose === 'function') o.onClose();
    if (this._popoverOutside) document.removeEventListener('mousedown', this._popoverOutside, true);
    if (this._popoverKey) document.removeEventListener('keydown', this._popoverKey, true);
    this._popoverKey = null;
    if (o.el.parentNode) o.el.parentNode.removeChild(o.el);
  };

  /** Builds a list popover of items: [{label, value, style, checked, onPick}] */
  P._listPopover = function (items, onPick) {
    var self = this;
    // The items are menu items, so they sit in their own menu. A panel may hold other controls around it.
    var list = make('div', { class: 'aurora-popover-list', role: 'menu' });
    items.forEach(function (it) {
      var content = [];
      // An optional icon name shows the same icon as the matching toolbar button.
      if (it.icon) { var ic = self._iconNode(it.icon); if (ic) content.push(ic); }
      content.push(make('span', { class: 'aurora-popover-label', text: it.label, style: it.style || null }));
      // A menu item shows its keyboard shortcut on the right, so the key can be learnt from the menu.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      if (keys) content.push(make('kbd', { class: 'aurora-popover-kbd', text: keys }));
      var btn = make('button', {
        type: 'button', class: 'aurora-popover-item' + (it.icon ? ' has-icon' : ''), role: 'menuitemradio',
        'aria-checked': it.checked ? 'true' : 'false'
      }, content);
      // aria-keyshortcuts takes the raw combo in ARIA form, e.g. "Control+Shift+8", so screen readers announce it.
      if (it.shortcut) btn.setAttribute('aria-keyshortcuts', self._ariaKeys(it.shortcut));
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        self._closePopover();
        self._restoreRange();
        onPick(it.value, it);
      });
      list.appendChild(btn);
    });
    return list;
  };

  /**
   * A dropdown that groups existing commands. Each item runs its command through the same path
   * as its toolbar button (selection, code view and errors are handled there), shows its icon,
   * and is marked when the command is active. Missing or hidden commands are skipped.
   * Returns a popover command definition; the caller registers it with addCommand().
   */
  P.commandMenu = function (def) {
    var members = def.members || [];
    return {
      name: def.name, group: def.group || 'more', type: 'popover', label: def.label, icon: def.icon || null,
      handlesCode: !!def.handlesCode, accessKey: def.accessKey || null,
      // Kept on the command so the bar can tell a menu with something to open from an empty one.
      members: members.slice(),
      popover: function (ed) {
        var items = [];
        members.forEach(function (memberName) {
          var cmd = ed.commands.get(memberName);
          if (!cmd || ed.features[memberName] === false) return;
          var active = false;
          if (typeof cmd.active === 'function') { try { active = !!cmd.active.call(cmd, ed); } catch (e) { active = false; } }
          items.push({
            label: ed.t(cmd.label || cmd.name), value: memberName, icon: cmd.icon || cmd.name, checked: active,
            cmd: cmd, shortcut: ed._shortcutFor(cmd)
          });
        });
        if (!items.length) return null;
        return ed._listPopover(items, function (value) {
          var target = ed.commands.get(value);
          // Anchor a popover-only item to the menu's own button, so its panel opens where the menu was.
          if (target) ed._runCommand(target, ed.toolbar.querySelector('[data-cmd="' + def.name + '"]'));
        });
      }
    };
  };

  // Commands that collapse into a menu when toolbarMenus is on, beyond the menu's own member list.
  // They stay in their group on the ribbon, so this only changes the grouped toolbar.
  var EXTRA_MENU_MEMBERS = {
    insertMenu: ['pageBreak', 'code-lang', 'cell-style'],
    moreMenu: ['save']
  };

  /**
   * Groups related commands under four dropdowns: Insert, Review, View and More. Used when the
   * toolbarMenus option is on, so the bar carries text-level actions plus a few one-click tools
   * (Code view, Fullscreen, Find, Table of contents). Insert, Save and plugin buttons collapse into
   * a menu, so image, link, table-cell and plugin commands never sit on the bar.
   * Each grouped command stays registered, so its shortcut and API keep working.
   */
  P._groupToolbar = function () {
    if (this._ribbonOn()) return;   // the ribbon shows every command in a tab; nothing is hidden in a menu
    var groups = this._menuGroups();
    var self = this;
    var byName = {};
    var listed = {};
    groups.forEach(function (g) {
      byName[g.name] = g;
      g.members.forEach(function (m) { listed[m] = true; });   // never list a command twice
    });
    Object.keys(EXTRA_MENU_MEMBERS).forEach(function (menu) {
      var g = byName[menu];
      if (!g) return;
      EXTRA_MENU_MEMBERS[menu].forEach(function (m) { if (!listed[m]) g.members.push(m); });
    });
    this.commands.forEach(function (cmd) {
      var g = cmd.group === 'plugin' && byName.moreMenu;
      if (!g || listed[cmd.name] || cmd.contextual || cmd.hidden || self.features[cmd.name] === false) return;
      g.members.push(cmd.name);
    });
    var registered = 0;
    groups.forEach(function (g) {
      var present = g.members.filter(function (m) { return self.commands.has(m); });
      if (!present.length) return;
      self.addCommand(self.commandMenu({ name: g.name, label: g.name, icon: g.icon, accessKey: g.accessKey, group: 'menus', handlesCode: !!g.handlesCode, members: present }));
      present.forEach(function (m) { var cmd = self.commands.get(m); if (cmd) cmd.hidden = true; });
      registered++;
    });
    return registered;
  };

  /**
   * True when a menu has at least one member the editor would run now. A grouped menu is built
   * once, so a profile switch afterwards can disable every member of one; the button then leads to
   * an empty panel and is not worth the space.
   */
  P._menuHasItems = function (cmd) {
    var self = this;
    return (cmd.members || []).some(function (name) {
      return self.commands.has(name) && self.features[name] !== false;
    });
  };

  /** A colour palette: presets from options.colors + data-aurora-colors on the container + native picker. */
  P._paletteContent = function (apply, title) {
    var start = null;
    try { var cc = this.getColorAtCaret(); start = title === 'backColor' ? cc.background : cc.text; } catch (e) { start = null; }
    var self = this;
    var wrap = make('div', { class: 'aurora-palette' });
    wrap.appendChild(make('div', { class: 'aurora-palette-title', text: this.t(title || 'foreColor') }));
    this._customColors().forEach(function (c) {
      var sw = make('button', { type: 'button', class: 'aurora-swatch', style: { background: c }, title: c, 'aria-label': c });
      sw.addEventListener('mousedown', function (e) { e.preventDefault(); });
      sw.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(c); });
      wrap.appendChild(sw);
    });
    var more = make('div', { class: 'aurora-palette-custom' }, [
      make('button', { type: 'button', text: this.t('moreColours') })
    ]);
    more.firstChild.addEventListener('mousedown', function (e) { e.preventDefault(); });
    more.firstChild.addEventListener('click', function () {
      self._pickColorNative(function (c) { self._closePopover(); self._restoreRange(); apply(c); }, start);
    });
    wrap.appendChild(more);
    var clear = make('button', { type: 'button', text: this.t('clear') });
    clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
    clear.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(null); });
    more.appendChild(clear);
    return wrap;
  };

  /** Colours from the options array and from data-aurora-colors on the host (comma or JSON list). */
  P._customColors = function () {
    var out = (this.options.colors || []).slice();
    var raw = this.container.getAttribute('data-aurora-colors');
    if (raw) {
      var extra = [];
      try { extra = JSON.parse(raw); } catch (e) { extra = raw.split(','); }
      extra.forEach(function (c) { c = String(c).trim(); if (c && out.indexOf(c) < 0) out.push(c); });
    }
    return out;
  };

  /** Native colour picker: a hidden <input type=color> is clicked and its change event is passed on. */
  /** Shows the colour at the caret on the text and background colour buttons; the tooltip still names the function. */
  P._updateColourBars = function () {
    if (!this.toolbar || !this.getColorAtCaret) return;
    var c;
    try { c = this.getColorAtCaret(); } catch (e) { return; }
    var self = this;
    this.toolbar.querySelectorAll('.aurora-btn-color').forEach(function (btn) {
      var bar = btn.querySelector('.aurora-swatch-bar');
      if (!bar) return;
      var name = btn.getAttribute('data-cmd');
      var cmd = self.commands.get(name);
      var fallback = (cmd && cmd.swatch) || '#888888';
      var colour = name === 'foreColor' ? (c.text || fallback) : (c.background || fallback);
      if (bar.getAttribute('data-colour') !== colour) {
        bar.setAttribute('data-colour', colour);
        bar.style.background = colour;
      }
    });
  };

  P._pickColorNative = function (cb, start) {
    var input = this.colorInput;
    input.value = start || '#000000';
    input.onchange = null;
    input.oninput = null;
    input.addEventListener('change', function onChange() {
      input.removeEventListener('change', onChange);
      cb(input.value);
    });
    input.click();
  };

  /* ---------- context menu ---------- */

  P._closeContextMenu = function () {
    if (this._openMenu) {
      if (this._openMenu.parentNode) this._openMenu.parentNode.removeChild(this._openMenu);
      this._openMenu = null;
    }
    document.removeEventListener('mousedown', this._menuOutside, true);
    document.removeEventListener('keydown', this._menuKey, true);
  };

  /** Opens a context menu at x,y. items: [{label, run, disabled} | {sep:true} | {title} | {node}] */
  P.openContextMenu = function (x, y, items) {
    this._closeContextMenu();
    var self = this;
    // A menu may only hold menu items. A menu that also holds controls (font, size, colour inputs)
    // is a group of controls, so it gets role=group rather than role=menu.
    var hasControls = items.some(function (it) { return !!it.node; });
    var menu = make('div', { class: 'aurora-contextmenu', role: hasControls ? 'region' : 'menu', 'aria-label': 'Editor menu', 'data-aurora-menu': this.uid });
    // The menu sits on <body>, outside the editor, so it carries the editor's theme class to get the same colours.
    menu.classList.add(this._panelTheme());
    items.forEach(function (it) {
      // A separator only divides two items: skip one at the start or end, or next to another separator.
      if (it.sep) { if (menu.children.length && menu.lastChild.tagName !== 'HR') menu.appendChild(make('hr')); return; }
      if (it.title) { menu.appendChild(make('div', { class: 'aurora-cm-title', role: 'presentation', text: self.t(it.title) })); return; }
      if (it.node) { menu.appendChild(make('div', { class: 'aurora-cm-row', role: 'group', 'aria-label': it.label ? self.t(it.label) : undefined }, [it.node])); return; }
      // role=menuitem only inside a real menu; in a control group these are plain buttons.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      var attrs = hasControls ? { type: 'button' } : { type: 'button', role: 'menuitem' };
      if (it.shortcut) attrs['aria-keyshortcuts'] = self._ariaKeys(it.shortcut);
      var btn = make('button', attrs, [make('span', { class: 'aurora-cm-label', text: it.label })].concat(keys ? [make('kbd', { class: 'aurora-cm-kbd', text: keys })] : []));
      if (it.disabled) btn.disabled = true;
      btn.addEventListener('click', function () {
        self._closeContextMenu();
        if (typeof it.run === 'function') it.run.call(self, self);
        self.afterEdit();
      });
      menu.appendChild(btn);
    });
    // The menu lives on <body> with fixed positioning: the editor root is position:relative,
    // and a menu inside it would be clipped by overflow and offset by the root's position.
    menu.style.position = 'fixed';
    document.body.appendChild(menu);
    this._openMenu = menu;
    var rr = menu.getBoundingClientRect();
    var left = Math.min(x, window.innerWidth - rr.width - 8);
    var top = Math.min(y, window.innerHeight - rr.height - 8);
    menu.style.left = Math.max(4, left) + 'px';
    menu.style.top = Math.max(4, top) + 'px';
    this._menuOutside = function (e) { if (!menu.contains(e.target)) self._closeContextMenu(); };
    // Arrow keys, Home and End move focus between the menu's enabled buttons, the same way the
    // mention and slash lists move their selection. Focus wraps at the ends. Escape closes the menu.
    this._menuKey = function (e) {
      if (e.key === 'Escape') { self._closeContextMenu(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
      var btns = Array.prototype.filter.call(menu.querySelectorAll('button'), function (b) { return !b.disabled; });
      if (!btns.length) return;
      e.preventDefault();
      var i = btns.indexOf(document.activeElement);
      var next;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      else if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % btns.length;
      else next = i < 0 ? btns.length - 1 : (i - 1 + btns.length) % btns.length;
      btns[next].focus();
    };
    setTimeout(function () {
      document.addEventListener('mousedown', self._menuOutside, true);
      document.addEventListener('keydown', self._menuKey, true);
    }, 0);
    var firstBtn = menu.querySelector('button:not([disabled])');
    if (firstBtn) firstBtn.focus();
    return menu;
  };

  /** Plugins add context-menu entries: fn(target, editor) => items array. */
  P.addContextMenuHook = function (fn) { this._contextHooks.push(fn); };

  P._onContextMenu = function (e) {
    if (!this.options.contextMenu || this.mode !== 'wysiwyg') return;
    e.preventDefault();
    // Locked: only print and fullscreen. No edit, table, font, colour or plugin entries.
    if (this._locked) { this._contextMenuLocked(e); return; }
    var self = this;
    var target = e.target;
    var items = [];
    var media = target.closest ? target.closest('img,video,audio,a,td,th') : null;
    if (media && !this.editable.contains(media)) media = null;
    this._ctxTarget = media;
    if (media) {
      // Put the caret in the element so commands act on it.
      var r = document.createRange();
      r.selectNode(media);
      this._savedRange = r;
    }
    var tag = media ? media.nodeName : null;
    var removeMedia = { label: this.t('removeMedia'), run: function () {
      // An image goes through the shared removal path: its frame, its caption and the caret.
      if (tag === 'IMG' && self._removeImage(media)) return;
      media.parentNode && media.parentNode.removeChild(media);
      if (tag === 'VIDEO' || tag === 'AUDIO') self._sweepFigures();
    } };
    if (tag === 'IMG') {
      items.push({ title: 'imageTools' });
      items.push({ label: this.t('editImage'), run: function () { this.openModal('image', { target: media }); } });
      items.push(removeMedia, { node: this._imageAltRow(media) });
    } else if (tag === 'A') {
      items.push({ title: 'linkTools' });
      items.push({ label: this.t('editLink') || this.t('link'), shortcut: this._cmdShortcut('link'), run: function () { this.openModal('link', { target: media }); } });
      items.push({ label: this.t('openLink'), run: function () { window.open(media.getAttribute('href'), '_blank', 'noopener'); } });
      items.push({ label: this.t('unlink'), run: function () { unwrapEl(media); } });
    } else if (tag === 'VIDEO' || tag === 'AUDIO') {
      var kind = tag === 'VIDEO' ? 'video' : 'audio';
      items.push({ title: 'mediaTools' });
      items.push({ label: this.t(kind === 'video' ? 'editVideo' : 'editAudio'), run: function () { this.openModal(kind, { target: media }); } });
      items.push(removeMedia);
    }
    if (tag === 'TD' || tag === 'TH' || (this._tableAt && this._tableAt())) {
      var st = (this._setCaretFromEvent(e), this._tableState());
      if (st) items = items.concat(this._tableMenuItems(st));
    }
    // Text formatting group: only for clicks on text. An image, video, audio or link
    // menu shows just its own items, so font and colour controls are left out.
    var onMedia = tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || tag === 'A';
    var isTableCell = tag === 'TD' || tag === 'TH';
    if (!onMedia && !isTableCell) {
      items.push({ sep: true });
      items.push({ title: 'textTools' });
      items.push({ node: this._fontRow() });
      items.push({ label: this.t('foreColor'), run: function () { this._pickColorNative(function (c) { self.applyInlineStyle('color', c); }); } });
      items.push({ label: this.t('clear'), shortcut: this._cmdShortcut('clear'), run: function () { this.clearFormatting(); } });
    }
    // plugin entries
    this._contextHooks.forEach(function (fn) {
      try {
        var extra = fn.call(self, media || target, self);
        if (extra && extra.length) { items.push({ sep: true }); items = items.concat(extra); }
      } catch (err) { console.error('AuroraDocs context hook failed:', err); }
    });
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  /** The context menu for a locked editor: print and full screen, and nothing that edits. */
  P._contextMenuLocked = function (e) {
    var self = this;
    var items = [
      { label: this.t('print'), shortcut: self._cmdShortcut('print'), run: function () { self.print(); } },
      { label: this.t('fullscreen'), shortcut: self._cmdShortcut('fullscreen'), run: function () { self._runCommand(self.commands.get('fullscreen'), null); } }
    ];
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  function unwrapEl(el) {
    var p = el.parentNode;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  P._setCaretFromEvent = function (e) {
    var range = null;
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(e.clientX, e.clientY);
    if (range && this.editable.contains(range.startContainer)) this._savedRange = range;
  };

  P._imageAltRow = function (img) {
    var self = this;
    var box = make('div');
    var row = make('div', { class: 'aurora-cm-row' }, [make('span', { text: this.t('alt') })]);
    var input = make('input', { type: 'text', value: img.getAttribute('alt') || '', 'aria-label': this.t('alt'), style: { width: '120px' } });
    input.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    input.addEventListener('keydown', function (e) { e.stopPropagation(); });
    input.addEventListener('change', function () {
      img.setAttribute('alt', input.value.trim());
      img.removeAttribute('data-decorative');   // a description makes it no longer decorative
      self.afterEdit();
    });
    row.appendChild(input);
    // Decorative pictures carry alt="" and the flag the accessibility check reads; the dialog
    // offers the same switch, so the two surfaces agree.
    var dec = make('input', { type: 'checkbox' });
    dec.checked = img.getAttribute('data-decorative') === 'true';
    dec.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    dec.addEventListener('keydown', function (e) { e.stopPropagation(); });
    dec.addEventListener('change', function () {
      if (dec.checked) {
        img.setAttribute('alt', '');
        img.setAttribute('data-decorative', 'true');
        input.value = '';
        input.disabled = true;
      } else {
        img.removeAttribute('data-decorative');
        input.disabled = false;
      }
      self.afterEdit();
    });
    input.disabled = dec.checked;
    box.appendChild(row);
    box.appendChild(make('div', { class: 'aurora-cm-row' }, [
      make('label', { class: 'aurora-cm-check' }, [dec, document.createTextNode(this.t('decorative'))])
    ]));
    return box;
  };

  /** Font style, size and unit row for the context menu and the toolbar popover. */
  P._fontRow = function () {
    var self = this;
    var row = make('div', { class: 'aurora-cm-row' });
    var fam = make('select', { 'aria-label': this.t('fontStyle') });
    (this.options.fonts || []).forEach(function (f) { fam.appendChild(make('option', { value: f.family, text: f.name })); });
    var size = make('input', { type: 'number', min: '1', step: '1', value: '16', 'aria-label': this.t('size') });
    var unit = make('select', { 'aria-label': this.t('fontUnit') });
    (this.options.fontUnits || ['px']).forEach(function (u) { unit.appendChild(make('option', { value: u, text: u })); });
    var apply = make('button', { type: 'button', text: this.t('applyFont') });
    [fam, size, unit].forEach(function (c) {
      c.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      c.addEventListener('keydown', function (e) { e.stopPropagation(); });
    });
    apply.addEventListener('click', function () {
      self._closeContextMenu();
      self._restoreRange();
      if (fam.value) self.applyInlineStyle('font-family', fam.value);
      if (size.value) self.applyInlineStyle('font-size', size.value + unit.value);
    });
    row.appendChild(fam); row.appendChild(size); row.appendChild(unit); row.appendChild(apply);
    return row;
  };

  P._tableMenuItems = function (st) {
    if (!AuroraDocs.hasTables) return [];   // lite build: no table operations
    var self = this;
    var run = function (fn, arg) { return function () { fn.call(self, arg); }; };
    return [
      { title: 'tableTools' },
      { label: this.t('insertRowAbove'), run: run(this.tableInsertRow, 'above') },
      { label: this.t('insertRowBelow'), run: run(this.tableInsertRow, 'below') },
      { label: this.t('insertColLeft'), run: run(this.tableInsertColumn, 'left') },
      { label: this.t('insertColRight'), run: run(this.tableInsertColumn, 'right') },
      { label: this.t('deleteRow'), run: run(this.tableDeleteRow) },
      { label: this.t('deleteCol'), run: run(this.tableDeleteColumn) },
      { sep: true },
      { title: 'cellTools' },
      { label: this.t('mergeRight'), run: run(this.tableMerge, 'right') },
      { label: this.t('mergeDown'), run: run(this.tableMerge, 'down') },
      { label: this.t('mergeSelection'), run: run(this.tableMerge, 'selection') },
      { label: this.t('splitCell'), run: run(this.tableSplit) },
      { sep: true },
      { label: (st.hasThead && st.inThead ? '✓ ' : '') + this.t('toggleHead'), run: run(this.tableToggleSection, 'thead') },
      { label: (st.hasTfoot && st.inTfoot ? '✓ ' : '') + this.t('toggleFoot'), run: run(this.tableToggleSection, 'tfoot') },
      { label: this.t('deleteTable'), run: run(this.tableDelete) },
      { sep: true }
    ];
  };

  /* ---------- keyboard ---------- */

  P._onRootKeydown = function (e) {
    if (this._destroyed) return;
    if (e.key === 'Escape') { this._closePopover(); this._closeContextMenu(); }
    if (this._onMenuBarKey(e)) return;
    if (!this.options.shortcuts || this.options.shortcuts.enabled === false) return;
    var combo = AuroraDocs.eventCombo(e);
    if (!combo) return;
    var self = this;
    var keys = (this.options.shortcuts && this.options.shortcuts.keys) || {};
    var hit = null;
    this.commands.forEach(function (cmd) {
      if (hit || self.features[cmd.name] === false || cmd.disabledShortcut) return;
      var sc = keys[cmd.name] || cmd.shortcut;
      if (sc && AuroraDocs.normaliseCombo(sc) === combo) hit = cmd;
    });
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      if (this.mode === 'code' && !hit.handlesCode && !hit.codeFallback) return;
      if (this._lockBlocks(hit)) return;
      this._runCommand(hit, null);
      return;
    }
    for (var i = 0; i < this._extraKeys.length; i++) {
      if (this._extraKeys[i].combo === combo) {
        e.preventDefault();
        this._extraKeys[i].fn.call(this, e, this);
        return;
      }
    }
  };

  P._onEditorKeydown = function (e) {
    // Alt+Arrow moves between table cells without leaving the keyboard or changing the text.
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      if (this._tableMoveCell && this._tableMoveCell(e.key)) { e.preventDefault(); return; }
    }
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    // A slash or mention list is open: Tab picks its highlighted item (the plugin handles it), so do not indent.
    if (document.querySelector('.aurora-slash-list, .aurora-mention-list')) return;
    var cell = null, node = this._currentRange() && this._currentRange().startContainer;
    var n = node && (node.nodeType === 1 ? node : node.parentNode);
    while (n && n !== this.editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') { cell = n; break; }
      n = n.parentNode;
    }
    if (cell) {
      e.preventDefault();
      var table = cell.parentNode.parentNode.nodeName === 'TABLE' ? cell.parentNode.parentNode : cell.parentNode.parentNode.parentNode;
      var cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
      var idx = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (idx < 0) return;
      if (idx >= cells.length) {
        this._closePopover();
        this.tableInsertRow('below');
        cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
        idx = cells.length - table.rows[table.rows.length - 1].cells.length;
      }
      var target = cells[idx];
      var r = document.createRange();
      r.selectNodeContents(target);
      r.collapse(true);
      this._setSelectionRange(r);
      return;
    }
    var block = this._selectedBlocks()[0];
    if (block && block.nodeName === 'LI') {
      e.preventDefault();
      this._changeIndent(e.shiftKey ? -1 : 1);
      return;
    }
    if (!e.shiftKey) {
      e.preventDefault();
      this.insertNode(document.createTextNode('\u00A0\u00A0\u00A0\u00A0'));
    }
  };

  /* ---------- command palette ---------- */

  /** Every runnable command, including ones hidden from a toolbar, with its group and shortcut. */
  P._paletteCommands = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'commandPalette' || self.features[cmd.name] === false) return;
      if (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function') return;
      if (typeof cmd.enabled === 'function') {
        try { if (!cmd.enabled.call(cmd, self)) return; } catch (e) { /* an enabled check must not break search */ }
      }
      out.push(cmd);
    });
    return out;
  };

  P.openCommandPalette = function () {
    if (this._destroyed) return;
    if (this._palette) { this._palette.input.focus(); return; }
    this._saveSelectionForUI();
    var self = this;
    var returnFocus = document.activeElement;
    var commands = this._paletteCommands();
    var recent = this._paletteRecent || [];
    var overlay = make('div', { class: 'aurora-palette-overlay' });
    var panel = make('div', { class: 'aurora-command-palette ' + this._panelTheme(),
      role: 'dialog', 'aria-modal': 'true', 'aria-label': this.t('commandPalette') });
    var input = make('input', { type: 'search', class: 'aurora-command-search', placeholder: this.t('commandPalettePlaceholder'),
      'aria-label': this.t('commandPalette'), role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list',
      'aria-controls': 'aurora-command-list-' + this.uid });
    var hint = make('div', { class: 'aurora-command-hint', text: this.t('commandPaletteHint') });
    var list = make('div', { class: 'aurora-command-list', role: 'listbox', id: 'aurora-command-list-' + this.uid });
    var empty = make('div', { class: 'aurora-command-empty', text: this.t('commandPaletteEmpty'), hidden: true });
    panel.appendChild(input); panel.appendChild(hint); panel.appendChild(list); panel.appendChild(empty);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    this._palette = { overlay: overlay, panel: panel, input: input, list: list, empty: empty, items: [], active: 0 };
    var close = function (restore) {
      if (!self._palette) return;
      document.removeEventListener('mousedown', outside, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      self._palette = null;
      if (restore && returnFocus && returnFocus.focus) returnFocus.focus();
    };
    var outside = function (e) { if (!panel.contains(e.target)) close(true); };
    var run = function (cmd) {
      if (!cmd) return;
      close(false);
      self._paletteRecent = ([cmd.name].concat(self._paletteRecent || [])).filter(function (n, i, a) { return a.indexOf(n) === i; }).slice(0, 6);
      self._runCommand(cmd, null);
    };
    var draw = function () {
      var q = String(input.value || '').toLowerCase().trim();
      var all = commands.slice();
      if (!q) all.sort(function (a, b) {
        var ai = recent.indexOf(a.name), bi = recent.indexOf(b.name);
        if (ai < 0 && bi < 0) return 0;
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      });
      var shown = all.filter(function (cmd) {
        if (!q) return true;
        var label = self.t(cmd.label || cmd.name);
        var group = self._groupLabel(cmd.ribbonGroup || cmd.group);
        var sc = self._shortcutFor(cmd);
        return (label + ' ' + cmd.name + ' ' + group + ' ' + (sc ? self._shortcutLabel(sc) : '')).toLowerCase().indexOf(q) >= 0;
      });
      list.textContent = '';
      self._palette.items = shown;
      empty.hidden = shown.length > 0;
      list.hidden = !shown.length;
      if (self._palette.active >= shown.length) self._palette.active = 0;
      shown.forEach(function (cmd, i) {
        var label = self.t(cmd.label || cmd.name);
        var sc = self._shortcutFor(cmd);
        var row = make('div', { class: 'aurora-command-row', role: 'option', id: 'aurora-command-' + self.uid + '-' + i,
          'aria-selected': String(i === self._palette.active), 'data-cmd': cmd.name });
        var ic = self._iconNode(cmd.icon || cmd.name);
        if (ic) row.appendChild(ic);
        row.appendChild(make('span', { class: 'aurora-command-label', text: label }));
        row.appendChild(make('span', { class: 'aurora-command-group', text: self._groupLabel(cmd.ribbonGroup || cmd.group) }));
        if (sc) row.appendChild(make('kbd', { class: 'aurora-command-kbd', text: self._shortcutLabel(sc) }));
        row.addEventListener('mouseenter', function () { self._palette.active = i; syncActive(); });
        row.addEventListener('mousedown', function (e) { e.preventDefault(); });
        row.addEventListener('click', function () { run(cmd); });
        list.appendChild(row);
      });
      syncActive();
    };
    var syncActive = function () {
      if (!self._palette) return;
      var rows = list.querySelectorAll('.aurora-command-row');
      for (var i = 0; i < rows.length; i++) rows[i].setAttribute('aria-selected', String(i === self._palette.active));
      var active = rows[self._palette.active];
      if (active) {
        input.setAttribute('aria-activedescendant', active.id);
        if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', function (e) {
      var items = self._palette ? self._palette.items : [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        self._palette.active = (self._palette.active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        syncActive();
      } else if (e.key === 'Enter') {
        e.preventDefault(); run(items[self._palette ? self._palette.active : 0]);
      } else if (e.key === 'Escape') {
        e.preventDefault(); close(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
      }
    });
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    draw();
    input.focus();
  };

  /* ---------- code view ---------- */

  // Mode files that a CodeMirror mode needs before it can register. Each file loads after the ones before it.
  var MODE_DEPS = {
    htmlmixed: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js'],
    xml: ['xml/xml.js'],
    javascript: ['javascript/javascript.js'],
    css: ['css/css.js'],
    markdown: ['markdown/markdown.js'],
    python: ['python/python.js'],
    sql: ['sql/sql.js'],
    clike: ['clike/clike.js'],
    php: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js', 'clike/clike.js', 'php/php.js']
  };
  var modeLoads = Object.create(null);

  /** Load a CodeMirror mode (and its dependencies) from the same folder as codemirror.js. */
  function loadCodeMirrorMode(cfg, mode) {
    var files = MODE_DEPS[mode];
    if (!files) {
      console.warn('AuroraDocs: no loader entry for CodeMirror mode "' + mode + '"; add it to MODE_DEPS in js/aurora-ui.js.');
      return Promise.resolve();
    }
    if (!cfg.codeMirrorSrc) return Promise.resolve();
    if (modeLoads[mode]) return modeLoads[mode];
    // codemirror.js lives in .../lib/; the modes live in .../mode/<name>/.
    var base = String(cfg.codeMirrorSrc).replace(/\/lib\/codemirror(\.min)?\.js([?#].*)?$/, '/mode/');
    modeLoads[mode] = files.reduce(function (chain, file) {
      return chain.then(function () {
        return new Promise(function (resolve) {
          var s = document.createElement('script');
          s.src = base + file;
          s.onload = resolve;
          s.onerror = function () { console.warn('AuroraDocs: CodeMirror mode failed to load: ' + file); resolve(); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return modeLoads[mode];
  }

  P._ensureSource = function () {
    var self = this;
    var cfg = this.options.codeView || {};
    if (!cfg.codeMirror || this._sourceAdapter) return Promise.resolve();
    return loadCodeMirror(cfg).then(function (CM) {
      if (!CM) { console.warn('AuroraDocs: CodeMirror not available, using textarea.'); return null; }
      return loadCodeMirrorMode(cfg, cfg.mode || 'htmlmixed').then(function () { return CM; });
    }).then(function (CM) {
      if (!CM) return;
      var cm = CM(self.cmHost, {
        value: '', mode: cfg.mode || 'htmlmixed', lineNumbers: true, lineWrapping: true,
        tabSize: 2, indentUnit: 2
      });
      // Sizing (fill the code area, wrap, no sideways scroll) is set in css/auroradocs.css.
      self._sourceAdapter = {
        kind: 'codemirror', instance: cm,
        get: function () { return cm.getValue(); },
        // Loading text into the source view is not an edit, so it must not mark the document dirty.
        set: function (v) { self._sourceWriting = true; try { cm.setValue(v); } finally { self._sourceWriting = false; } },
        replace: function (v) { cm.replaceSelection(v); },
        focus: function () { cm.focus(); },
        // CodeMirror measures its gutter and text while hidden, which gives a 0px gutter, so
        // the line numbers sit under the text. Refresh once the host is visible again.
        show: function (on) {
          self.cmHost.hidden = !on;
          if (on) cm.refresh();
        },
        destroy: function () { cm.toTextArea && cm.toTextArea(); }
      };
      cm.on('change', function () { if (!self._sourceWriting) self.afterEdit(); });
    });
  };

  function loadCodeMirror(cfg) {
    if (window.CodeMirror) return Promise.resolve(window.CodeMirror);
    if (!cfg.codeMirrorSrc) return Promise.resolve(null);
    return new Promise(function (resolve) {
      if (cfg.codeMirrorCss) {
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = cfg.codeMirrorCss;
        document.head.appendChild(link);
      }
      var s = document.createElement('script');
      s.src = cfg.codeMirrorSrc;
      s.onload = function () { resolve(window.CodeMirror || null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    }).then(function (CM) {
      if (CM && !CM.defineMode) return CM;
      return CM;
    });
  }

  P._sourceGet = function () {
    if (this._sourceAdapter && this.mode === 'code') return this._sourceAdapter.get();
    return this.sourceArea.value;
  };
  P._sourceSet = function (v) {
    if (this._sourceAdapter) this._sourceAdapter.set(v);
    else this.sourceArea.value = v;
  };
  P._sourceShow = function (on) {
    this.sourceArea.hidden = !on || !!this._sourceAdapter;
    if (this._sourceAdapter) this._sourceAdapter.show(on);
    else this.sourceArea.hidden = !on;
  };
  P._sourceFocus = function () {
    if (this._sourceAdapter) this._sourceAdapter.focus();
    else this.sourceArea.focus();
  };
  P._sourceReplaceSelection = function (html) {
    if (this._sourceAdapter) { this._sourceAdapter.replace(html); return; }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + html + ta.value.slice(e);
    ta.selectionStart = ta.selectionEnd = s + html.length;
  };
  /** Code-view helpers: wrap the selected source text in open/close tags. */
  P._sourceWrap = function (open, close) {
    if (this._sourceAdapter) {
      var cm = this._sourceAdapter.instance;
      cm.replaceSelection(open + cm.getSelection() + close);
      return;
    }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    var sel = ta.value.slice(s, e);
    ta.value = ta.value.slice(0, s) + open + sel + close + ta.value.slice(e);
    ta.selectionStart = s + open.length;
    ta.selectionEnd = s + open.length + sel.length;
    ta.focus();
    this.afterEdit();
  };

  // Code view: Tab inserts spaces (and Shift+Tab does nothing special)
  P._bindSourceKeys = function () {
    var self = this;
    this.sourceArea.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var ta = self.sourceArea, s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + 2;
        self.afterEdit();
      }
    });
  };
  var _origBind = P._bindEvents;
  P._bindEvents = function () { _origBind.call(this); this._bindSourceKeys(); this._setupTouchSelection(); this._setupRibbonCustomize(); this._setupKeyTips(); };

  /** A small Format button above a touch selection opens the existing context menu as a bottom sheet. */
  P._setupTouchSelection = function () {
    if (this.options.touchSelection === false || !window.matchMedia) return;
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    var self = this;
    var button = make('button', { type: 'button', class: 'aurora-touch-selection', text: this.t('groupInline') });
    button.hidden = true;
    button.addEventListener('mousedown', function (e) { e.preventDefault(); });
    button.addEventListener('click', function () {
      // The button can take focus on touch, collapsing the live selection; use the range saved
      // when the button was placed so formatting still targets the text the writer selected.
      var range = self._touchSelectionRange;
      if (!range || range.collapsed) {
        var sel = window.getSelection();
        range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      }
      if (!range || range.collapsed) return;
      self._savedRange = range.cloneRange();
      var rect = range.getBoundingClientRect();
      var items = [
        { label: self.t('bold'), run: function () { self._restoreRange(); self.exec('bold'); } },
        { label: self.t('italic'), run: function () { self._restoreRange(); self.exec('italic'); } },
        { label: self.t('underline'), run: function () { self._restoreRange(); self.exec('underline'); } },
        { label: self.t('clear'), run: function () { self._restoreRange(); self.exec('clear'); } },
        { label: self.t('link'), run: function () { self._restoreRange(); self.openModal('link'); } }
      ];
      self.openContextMenu(rect.left, rect.bottom + 6, items);
      button.hidden = true;
    });
    this.root.appendChild(button);
    this._touchFormatButton = button;
    var place = function () {
      if (self._destroyed || self._locked) { button.hidden = true; return; }
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        button.hidden = true; return;
      }
      var rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) { button.hidden = true; return; }
      self._touchSelectionRange = sel.getRangeAt(0).cloneRange();
      var box = self.root.getBoundingClientRect();
      button.hidden = false;
      button.style.left = Math.max(4, Math.min(rect.left - box.left + self.root.scrollLeft, self.root.clientWidth - 70)) + 'px';
      button.style.top = Math.max(4, rect.top - box.top + self.root.scrollTop - 38) + 'px';
    };
    document.addEventListener('selectionchange', place);
    this.on('destroy', function () { document.removeEventListener('selectionchange', place); });
  };

  /** The table or link under the caret, for the contextual mini bar. */
  P._contextAtCaret = function () {
    if (this.mode !== 'wysiwyg' || this._readOnly || this._locked) return null;
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var table = n && n.closest ? n.closest('table') : null;
    if (table && this.editable.contains(table)) return { type: 'table', node: table };
    var link = this._linkAtCaret && this._linkAtCaret();
    if (link && this.editable.contains(link)) return { type: 'link', node: link };
    return null;
  };

  P._placeFloating = function (el, rect) {
    if (!rect || (!rect.width && !rect.height)) { el.hidden = true; return; }
    var box = this.root.getBoundingClientRect();
    el.hidden = false;
    el.style.left = Math.max(4, Math.min(rect.left - box.left + this.root.scrollLeft, this.root.clientWidth - el.offsetWidth - 4)) + 'px';
    el.style.top = Math.max(4, rect.top - box.top + this.root.scrollTop - el.offsetHeight - 8) + 'px';
  };

  /** A desktop selection bar: the formatting actions most often needed without leaving the text. */
  P._setupSelectionToolbar = function () {
    if (this.options.selectionToolbar === false || !window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    var self = this;
    var bar = make('div', { class: 'aurora-selection-toolbar', role: 'toolbar', 'aria-label': this.t('groupInline') });
    bar.hidden = true;
    ['bold', 'italic', 'underline', 'link', 'clear'].forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var btn = self._buildControl(cmd);
      if (btn) bar.appendChild(btn);
    });
    this.root.appendChild(bar);
    this._selectionBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._locked || self._readOnly || self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) { bar.hidden = true; return; }
        self._placeFloating(bar, sel.getRangeAt(0).getBoundingClientRect());
      });
    };
    var hide = function () { bar.hidden = true; };
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });
  };

  /** A caret mini bar for table cells and links, using the commands already registered for both. */
  P._setupContextTools = function () {
    if (this.options.contextualTools === false || !window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    var self = this;
    var bar = make('div', { class: 'aurora-context-tools', role: 'toolbar', 'aria-label': this.t('contextTools') });
    bar.hidden = true;
    this.root.appendChild(bar);
    this._contextBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var context = self._contextAtCaret();
        if (!context) { bar.hidden = true; return; }
        var names = context.type === 'link' ? ['linkEdit', 'unlink']
          : ['tableRowAbove', 'tableRowBelow', 'tableColLeft', 'tableColRight', 'tableRowDelete', 'tableColDelete'];
        var wanted = names.map(function (n) { return self.commands.get(n); }).filter(Boolean);
        if (!wanted.length) { bar.hidden = true; return; }
        if (bar.getAttribute('data-context') !== context.type || bar.children.length !== wanted.length) {
          bar.textContent = '';
          bar.setAttribute('data-context', context.type);
          wanted.forEach(function (cmd) { var btn = self._buildControl(cmd); if (btn) bar.appendChild(btn); });
        }
        var r = context.type === 'link' ? context.node.getBoundingClientRect()
          : (context.node.querySelector('td,th') || context.node).getBoundingClientRect();
        self._placeFloating(bar, r);
      });
    };
    var hide = function () { bar.hidden = true; };
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });
  };

  /** Wrap clicks on code view for toolbar commands are routed by _runCommand. */
  var _origBind2 = P._bindEvents;
  P._bindEvents = function () {
    _origBind2.call(this);
    this._setupSelectionToolbar();
    this._setupContextTools();
  };
  AuroraDocs.loadCodeMirror = loadCodeMirror;
})(window.AuroraDocs);




/* ===== aurora-modals.js ===== */
/* AuroraDocs — modal system.
 * Two engines build the same dialog markup:
 *   aurorabox  — the dialog runs in AuroraBox's inline panel (needs window.AuroraBox);
 *   native     — a built <dialog> with showModal(); also the automatic fallback
 *                when AuroraBox is not loaded, or options.dialog.engine is 'native'.
 * Dialogs are created on demand and removed on close. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;
  var global = window;
  var seq = 0;   // unique ids across editors on one page, for titles and AuroraBox templates

  /** Which engine a dialog uses: 'aurorabox' when AuroraBox is loaded and not forced off. */
  function useAuroraBox(self, dcfg) {
    var engine = (dcfg && dcfg.engine) || (self.options.dialog && self.options.dialog.engine) || 'auto';
    if (engine === 'native') return false;
    if (engine !== 'auto' && engine !== 'aurorabox') return false;
    return !!(global.AuroraBox && typeof global.AuroraBox.open === 'function');
  }

  /** Builds the shared dialog markup: shell, head (title + X), body and foot. */
  function buildShell(self, type, opts, dcfg, tag, extraAttrs) {
    var attrs = Object.assign({
      class: 'aurora-dialog aurora-theme-' + (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light')),
      'data-modal': type
    }, extraAttrs || {});
    var dlg = make(tag, attrs);
    // Animation: per-dialog options win over the editor's dialog options.
    var openT = DIALOG_TRANSITIONS.indexOf(dcfg.openTransition) >= 0 ? dcfg.openTransition : 'fade-zoom';
    var closeT = DIALOG_TRANSITIONS.indexOf(dcfg.closeTransition) >= 0 ? dcfg.closeTransition : openT;
    dlg.setAttribute('data-open-transition', openT);
    dlg.setAttribute('data-close-transition', closeT);
    dlg.style.setProperty('--aurora-dlg-duration', Math.max(0, +dcfg.duration || 180) + 'ms');
    var titleId = self.ns + '-modal-' + (++seq) + '-title';
    var head = make('div', { class: 'aurora-dialog-head' });
    var title = make('h3', { id: titleId, text: self.t(opts.title || type + 'Title') });
    var close = make('button', { type: 'button', class: 'aurora-close', 'aria-label': self.t('close'), text: '×' });
    head.appendChild(title);
    head.appendChild(close);
    var body = make('div', { class: 'aurora-dialog-body', tabindex: '0', role: 'region', 'aria-labelledby': titleId });
    var foot = make('div', { class: 'aurora-dialog-foot' });
    var box = make('div', { class: 'aurora-dialog-box' });
    box.appendChild(head); box.appendChild(body); box.appendChild(foot);
    dlg.appendChild(box);
    dlg.setAttribute('aria-labelledby', titleId);
    return { dlg: dlg, head: head, body: body, foot: foot, close: close, box: box };
  }

  /**
   * Opens a dialog. Built-in types: image | link | video | audio | table | help | about | filemanager.
   * Plugins can register more with editor.registerModal(type, builder).
   */
  P.openModal = function (type, opts) {
    opts = opts || {};
    var builder = this._modalBuilders && this._modalBuilders[type];
    if (!builder) { this.notify('Unknown modal: ' + type, 'error'); return null; }
    var dcfg = Object.assign({}, this.options.dialog || {}, opts.dialog || {});
    if (useAuroraBox(this, dcfg)) return this._openModalInAuroraBox(type, opts, builder, dcfg);
    return this._openNativeModal(type, opts, builder, dcfg);
  };

  /** Native engine: a <dialog> under document.body, opened with showModal(). */
  P._openNativeModal = function (type, opts, builder, dcfg) {
    var self = this;
    var saved = this._currentRange();
    // Dialogs live under document.body, outside the editor root, so they carry the
    // editor's theme class themselves; otherwise the theme variables are undefined.
    var dlg = buildShell(this, type, opts, dcfg, 'dialog', { 'aria-modal': 'true' });
    var body = dlg.body, foot = dlg.foot;

    var api = {
      dialog: dlg.dlg, body: body, foot: foot, editor: this, opts: opts,
      close: function () { self._closeModal(dlg.dlg); },
      setResult: function (v) { dlg.dlg._result = v; }
    };
    dlg.close.addEventListener('click', api.close);
    // Close on backdrop click: a click whose target is the dialog itself (outside the box).
    dlg.dlg.addEventListener('mousedown', function (e) { dlg.dlg._downOnBackdrop = e.target === dlg.dlg; });
    dlg.dlg.addEventListener('click', function (e) {
      if (e.target === dlg.dlg && dlg.dlg._downOnBackdrop) self._closeModal(dlg.dlg);
    });
    // Esc: stop the browser closing it at once, so it closes through the same animated path as the X.
    dlg.dlg.addEventListener('cancel', function (e) { e.preventDefault(); self._closeModal(dlg.dlg); });
    dlg.dlg.addEventListener('close', function () { self._removeModal(dlg.dlg); });

    builder.call(this, api, opts);
    document.body.appendChild(dlg.dlg);
    this._modals.push({ kind: 'native', dlg: dlg.dlg, close: api.close, range: saved ? saved.cloneRange() : null, opts: opts });
    dlg.dlg.showModal();
    var focusTarget = body.querySelector('input,select,textarea,button');
    if (focusTarget) focusTarget.focus();
    return api;
  };

  /**
   * AuroraBox engine. The same dialog markup goes into a <template>; AuroraBox.open('#id')
   * clones it into its inline panel. cloneNode does not copy event listeners, so once the
   * aurorabox:content event says the clone is in, the clone is swapped for the original
   * element (moving a node keeps its listeners). Closing goes through AuroraBox.close();
   * the aurorabox:closed event then runs the same cleanup the native engine does.
   */
  P._openModalInAuroraBox = function (type, opts, builder, dcfg) {
    var self = this;
    var AB = global.AuroraBox;
    var saved = this._currentRange();
    var shellId = this.ns + '-abmodal-' + (++seq);
    var shell = buildShell(this, type, opts, dcfg, 'div', { id: shellId, role: 'dialog', 'aria-modal': 'true' });
    var dlg = shell.dlg, body = shell.body, foot = shell.foot;
    var entry = { kind: 'box', dlg: dlg, levelDlg: null, close: null, range: saved ? saved.cloneRange() : null, opts: opts, opened: false, done: false };
    var result;
    // AuroraBox writes its deep-link hash for inline panels (its current build does not
    // honour hash: '' for inline opens), so the page's own hash is remembered and restored.
    var preHash = location.hash;

    function cleanup() {
      if (entry.done) return;
      entry.done = true;
      document.removeEventListener('aurorabox:content', onContent);
      document.removeEventListener('aurorabox:closed', onOurLevelClosed);
      // Parity with the native engine, where the dialog fires a close event on teardown.
      try { dlg.dispatchEvent(new global.Event('close')); } catch (e) { /* very old engines */ }
      // Restore the page's own URL hash (replaceState does not fire hashchange).
      try {
        if (location.hash !== preHash && /#aurorabox=/.test(location.hash))
          history.replaceState(null, '', location.pathname + location.search + preHash);
      } catch (e) { /* ignore */ }
      if (entry.tpl && entry.tpl.parentNode) entry.tpl.parentNode.removeChild(entry.tpl);
      if (dlg.parentNode) dlg.parentNode.removeChild(dlg);
      var i = self._modals.indexOf(entry);
      if (i >= 0) self._modals.splice(i, 1);
      if (entry.range) self._savedRange = entry.range;
      if (opts && typeof opts.onClose === 'function') opts.onClose.call(self, result);
      if (self.editable && !self._destroyed) self.editable.focus({ preventScroll: true });
    }
    // AuroraBox v1.2 stacks dialogs — one <dialog> element per stack level — and
    // dispatches aurorabox:closed on the dialog element that closed, AFTER emptying
    // that level's content (so our shell is no longer inside it). A dialog closing
    // in another level (for example AuroraFM's help modal, opened from a stacked
    // manager) must NOT tear this session down; only our own level may.
    function onOurLevelClosed(e) {
      var t = e && e.target;
      if (t && t.nodeType === 1) {          // the closing <dialog>
        if (t !== entry.levelDlg) return;   // another AuroraBox level closed
      } else if (AB.isOpen && AB.isOpen()) {
        return;                             // not attributed to a dialog, session still open
      }
      cleanup();
    }
    function onContent() {
      var clone = document.getElementById(shellId);
      if (!clone || clone === dlg || !clone.parentNode) return;
      // Swap AuroraBox's listener-less clone for the original element.
      clone.parentNode.replaceChild(dlg, clone);
      entry.opened = true;
      // Remember the AuroraBox stack level that hosts this dialog, so the
      // aurorabox:closed handler can tell our level's close from another's.
      entry.levelDlg = dlg.closest('dialog');
      var focusTarget = body.querySelector('input,select,textarea,button');
      if (focusTarget) focusTarget.focus();
    }
    entry.close = function () {
      if (entry.done) return;
      if (entry.opened) { AB.close(); return; }   // cleanup runs on aurorabox:closed
      cleanup();
    };

    var api = {
      dialog: dlg, body: body, foot: foot, editor: self, opts: opts,
      close: entry.close,
      setResult: function (v) { result = v; }
    };
    shell.close.addEventListener('click', api.close);

    builder.call(self, api, opts);
    var tpl = make('template', { id: shellId + '-tpl' });
    tpl.content.appendChild(dlg);
    document.body.appendChild(tpl);
    entry.tpl = tpl;
    this._modals.push(entry);
    document.addEventListener('aurorabox:content', onContent);
    document.addEventListener('aurorabox:closed', onOurLevelClosed);
    try {
      // hash: '' keeps AuroraBox from writing its own #aurorabox= deep link.
      AB.open('#' + tpl.id, { theme: this.themeName ? this.themeName() : (this.options.theme === 'dark' ? 'dark' : 'light'), hash: '' });
    } catch (e) {
      cleanup();
      throw e;
    }
    // Safety net: if AuroraBox never reports injected content, undo the open.
    setTimeout(function () { if (!entry.opened) cleanup(); }, 600);
    return api;
  };

  P.registerModal = function (type, builder) {
    this._modalBuilders = this._modalBuilders || Object.create(null);
    this._modalBuilders[type] = builder;
  };

  /** Dialog transitions, selectable with options.dialog.openTransition / closeTransition. */
  var DIALOG_TRANSITIONS = ['fade-zoom', 'fade', 'zoom', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'flip', 'drop', 'none'];
  P.dialogTransitions = function () { return DIALOG_TRANSITIONS.slice(); };

  /** Reduced motion: skip the animation and close straight away. */
  function prefersNoMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /**
   * Closes a dialog with its exit animation. The dialog is closed (and removed) once the
   * animation ends, or after a short fallback timer if the animation never fires.
   */
  P._closeModal = function (dlg) {
    if (!dlg || dlg._closing) return;
    if (!dlg.open) { this._removeModal(dlg); return; }
    dlg._closing = true;
    var self = this;
    var finish = function () {
      if (dlg._finished) return;
      dlg._finished = true;
      if (dlg.open) dlg.close();
      self._removeModal(dlg);
    };
    if (prefersNoMotion()) { finish(); return; }
    dlg.classList.add('aurora-closing');
    var box = dlg.querySelector('.aurora-dialog-box');
    if (box) box.addEventListener('animationend', function (e) { if (e.target === box) finish(); });
    var ms = parseFloat(dlg.style.getPropertyValue('--aurora-dlg-duration')) || 180;
    setTimeout(finish, ms + 80);
  };

  P._removeModal = function (dlg) {
    if (dlg) dlg._finished = true;
    var idx = -1;
    for (var i = 0; i < this._modals.length; i++) if (this._modals[i].dlg === dlg) idx = i;
    if (idx >= 0) {
      var entry = this._modals.splice(idx, 1)[0];
      if (entry.range) this._savedRange = entry.range;
      if (entry.opts && typeof entry.opts.onClose === 'function') entry.opts.onClose.call(this, dlg._result);
    }
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    if (this.editable && !this._destroyed) this.editable.focus({ preventScroll: true });
  };

  P.closeModals = function () {
    this._modals.slice().forEach(function (m) { m.close(); });
  };

  /* ---------- small form helpers ---------- */

  function field(label, control) {
    return make('div', { class: 'aurora-field' }, [make('label', { text: label }), control]);
  }
  function input(type, value, attrs) {
    return make('input', Object.assign({ type: type, value: value == null ? '' : value }, attrs || {}));
  }
  function checkbox(label, checked) {
    var c = make('input', { type: 'checkbox' });
    c.checked = !!checked;
    return { el: make('label', { class: 'aurora-field-check' }, [c, label]), input: c };
  }
  function footButtons(api, primaryText, onPrimary) {
    var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: api.editor.t('cancel') });
    cancel.addEventListener('click', api.close);
    var ok = make('button', { type: 'button', class: 'aurora-primary', text: primaryText });
    ok.addEventListener('click', onPrimary);
    api.foot.appendChild(cancel);
    api.foot.appendChild(ok);
    return ok;
  }

  /* ---------- image modal (figure + figcaption) ---------- */

  P._modalBuildersInit = function () {
    var self = this;
    if (this._modalBuilders) return;
    this._modalBuilders = Object.create(null);

    this.registerModal('image', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'IMG' ? opts.target : null;
      var fig = target && target.closest ? target.closest('figure') : null;
      // The caption that belongs to this picture, not simply the first caption in the figure.
      var cap = fig ? ed._figureCaptionOf(fig, target) : null;
      function pxSize(v) { var m = /^([\d.]+)px$/i.exec(String(v || '').trim()); return m ? m[1] : ''; }
      var src = input('text', target ? target.getAttribute('src') : '', { placeholder: 'https://… or data:image/…', 'aria-label': t('src') });
      var alt = input('text', target ? target.getAttribute('alt') : '', { 'aria-label': t('alt') });
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      // The resizer keeps sizes in inline styles, so seed from those when the attributes are absent.
      var w = input('number', target ? (target.getAttribute('width') || pxSize(target.style.width)) : '', { min: '0', 'aria-label': t('width') });
      var h = input('number', target ? (target.getAttribute('height') || pxSize(target.style.height)) : '', { min: '0', 'aria-label': t('height') });
      var align = make('select', { 'aria-label': t('align') }, [
        make('option', { value: '', text: t('none') }),
        make('option', { value: 'left', text: t('left') }),
        make('option', { value: 'center', text: t('center') }),
        make('option', { value: 'right', text: t('right') })
      ]);
      align.value = target ? (target.style.float || target.getAttribute('data-align') || '') : '';
      var caption = input('text', cap ? cap.textContent : '', { 'aria-label': t('caption') });
      // A new picture is only wrapped when it has a caption; an existing figure always stays.
      var figureChk = checkbox(t('figure'), !!fig);
      var keepFig = figureChk.input;
      var decorative = checkbox(t('decorative'), !!target && target.getAttribute('data-decorative') === 'true');
      var dec = decorative.input;
      function syncCaption() {
        caption.disabled = !keepFig.checked;
        if (!keepFig.checked) caption.value = '';
      }
      keepFig.addEventListener('change', syncCaption);
      syncCaption();
      dec.addEventListener('change', function () {
        alt.disabled = dec.checked;
        if (dec.checked) alt.value = '';
      });
      alt.disabled = dec.checked;
      var upBtn = ed.fileUploadButton('image', function (url) { src.value = url; });
      var filesBtn = make('button', { type: 'button', text: t('files') });
      filesBtn.addEventListener('click', function () { ed.openFileManager({ mode: 'image', onPick: function (url) { src.value = url; } }); });

      api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
      api.body.appendChild(field(t('alt'), alt));
      api.body.appendChild(field(t('title'), title));
      // Lock aspect ratio: while on, changing one size sets the other to keep the picture's ratio.
      // The ratio is the picture's own shape, read from the preview once it has loaded.
      var lock = checkbox(t('lockRatio'), true);
      var ratio = 0;   // width / height of the picture; 0 until it is known
      function follow(from) {
        if (!lock.input.checked || !ratio) return;
        if (from === 'w' && w.value) h.value = String(Math.round(Number(w.value) / ratio));
        if (from === 'h' && h.value) w.value = String(Math.round(Number(h.value) * ratio));
      }
      w.addEventListener('input', function () { follow('w'); });
      h.addEventListener('input', function () { follow('h'); });
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
      api.body.appendChild(field('', lock.el));
      api.body.appendChild(field(t('align'), align));
      api.body.appendChild(field(t('figure'), figureChk.el));
      api.body.appendChild(field(t('caption'), caption));
      api.body.appendChild(field('', decorative.el));
      // Responsive sources: a <picture> can hold several <source> elements, and the dialog used to
      // edit only the <img>, leaving them unreachable. Empty rows are ignored on save.
      var sourceList = make('div', { class: 'aurora-img-sources' });
      var sourceRows = [];
      function addSourceRow(data) {
        var d = data || {};
        var row = make('div', { class: 'aurora-img-source' });
        var url = input('text', d.srcset || '', { placeholder: 'a-2x.jpg 2x', 'aria-label': t('srcset') });
        var media = input('text', d.media || '', { placeholder: '(min-width: 800px)', 'aria-label': t('mediaQuery') });
        var mime = input('text', d.type || '', { placeholder: 'image/webp', 'aria-label': t('mimeType') });
        var del = make('button', { type: 'button', class: 'aurora-img-source-remove', text: '×', 'aria-label': t('removeMedia') });
        var entry = { row: row, srcset: url, media: media, type: mime };
        del.addEventListener('click', function () {
          sourceRows = sourceRows.filter(function (r) { return r !== entry; });
          row.remove();
        });
        row.appendChild(url);
        row.appendChild(media);
        row.appendChild(mime);
        row.appendChild(del);
        sourceList.appendChild(row);
        sourceRows.push(entry);
      }
      if (target && target.closest) {
        var pic = target.closest('picture');
        if (pic) Array.prototype.forEach.call(pic.querySelectorAll('source'), function (s) {
          addSourceRow({ srcset: s.getAttribute('srcset') || '', media: s.getAttribute('media') || '', type: s.getAttribute('type') || '' });
        });
      }
      var addSourceBtn = make('button', { type: 'button', text: t('addSource') });
      addSourceBtn.addEventListener('click', function () { addSourceRow({}); });
      api.body.appendChild(field(t('sources') + ' · ' + t('mediaQuery') + ' · ' + t('mimeType'), make('div', null, [sourceList, addSourceBtn])));

      // Preview
      var preview = make('img', { alt: '', style: { maxWidth: '100%', maxHeight: '160px', display: 'block', margin: '8px auto' } });
      // The picture's own shape sets the ratio the lock keeps. It is read when the preview loads.
      preview.addEventListener('load', function () {
        if (preview.naturalWidth && preview.naturalHeight) ratio = preview.naturalWidth / preview.naturalHeight;
      });
      src.addEventListener('input', function () { preview.src = src.value; });
      preview.src = src.value;
      api.body.appendChild(make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), preview]));

      if (target) {
        var removeBtn = make('button', { type: 'button', class: 'aurora-img-remove', text: t('removeMedia') });
        removeBtn.addEventListener('click', function () {
          api.editor._removeImage(target);
          api.close();
        });
        api.foot.appendChild(removeBtn);
      }
      footButtons(api, target ? t('update') : t('insert'), function () {
        var url = src.value.trim();
        if (!url) { api.editor.notify(t('src') + ' is required', 'error'); return; }
        var sourceData = [], badSource = false;
        sourceRows.forEach(function (row) {
          var s = row.srcset.value.trim();
          if (!s) return;
          if (!AuroraDocs.sanitize('<img src="/x.jpg" srcset="' + escapeAttr(s) + '">', {}).includes('srcset=')) { badSource = true; return; }
          sourceData.push({ srcset: s, media: row.media.value.trim(), type: row.type.value.trim() });
        });
        if (badSource) { api.editor.notify('Unsafe image URL', 'error'); return; }
        // Final URL check: the sanitiser drops the src attribute if the scheme is unsafe.
        if (!AuroraDocs.sanitize('<img src="' + escapeAttr(url) + '">', {}).includes('src="')) {
          api.editor.notify('Unsafe image URL', 'error'); return;
        }
        var img = target || make('img');
        img.setAttribute('src', url);
        if (dec.checked) {
          // A decorative picture needs an empty alt, not a missing one: screen readers then skip it.
          img.setAttribute('alt', '');
          img.setAttribute('data-decorative', 'true');
        } else {
          setOrRemove(img, 'alt', alt.value.trim());
          img.removeAttribute('data-decorative');
        }
        setOrRemove(img, 'title', title.value);
        var wv = String(w.value || '').trim();
        var hv = String(h.value || '').trim();
        setOrRemove(img, 'width', wv);
        setOrRemove(img, 'height', hv);
        // The resizer writes inline styles, which win over the attributes. The dialog is the authority
        // here, so it writes both and clears a stale size rather than leaving the old one in place.
        if (wv) img.style.width = wv + 'px'; else img.style.removeProperty('width');
        if (hv) img.style.height = hv + 'px'; else img.style.removeProperty('height');
        if (align.value) { img.style.float = align.value; img.setAttribute('data-align', align.value); }
        else { img.style.removeProperty('float'); img.removeAttribute('data-align'); }
        if (img.getAttribute('style') === '') img.removeAttribute('style');
        // Apply the source rows: build a picture when there are sources, update it when there is
        // one, and unwrap it when every source was removed.
        var picNow = img.closest ? img.closest('picture') : null;
        if (sourceData.length) {
          if (!picNow) {
            picNow = make('picture');
            if (img.parentNode) img.parentNode.insertBefore(picNow, img);
            picNow.appendChild(img);
          }
          Array.prototype.slice.call(picNow.querySelectorAll('source')).forEach(function (s) { s.remove(); });
          sourceData.forEach(function (s) {
            var so = make('source', { srcset: s.srcset });
            if (s.media) so.setAttribute('media', s.media);
            if (s.type) so.setAttribute('type', s.type);
            picNow.insertBefore(so, img);
          });
        } else if (picNow) {
          picNow.parentNode.insertBefore(img, picNow);
          picNow.remove();
        }
        var text = caption.value.trim();
        if (!target) {
          api.editor._restoreRange();
          api.editor._pushHistory();
          var out = img;
          if (keepFig.checked) {
            out = make('figure');
            out.appendChild(img);
            if (text) out.appendChild(make('figcaption', { text: text }));
          }
          api.editor.insertNode(out);
        } else {
          // Only this picture's own frame and caption change: siblings in a shared figure stay.
          api.editor._updateImageFigure(img, keepFig.checked, text);
        }
        api.editor.afterEdit();
        api.close();
      });
    });

    this.registerModal('link', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var target = opts.target && opts.target.nodeName === 'A' ? opts.target : null;
      var selText = target ? target.textContent : (ed._currentRange() ? ed._currentRange().toString() : '');
      var text = input('text', selText, { 'aria-label': t('text') });
      var hrefNow = target ? target.getAttribute('href') || '' : '';
      var url = input('url', hrefNow, { 'aria-label': t('url'), placeholder: 'https://' });
      var types = AuroraDocs.LINK_TYPES || ['web', 'email', 'tel', 'sms'];
      var allowed = AuroraDocs.linkTypesFor ? AuroraDocs.linkTypesFor(ed.markup, ed.options.markupLinkTypes) : types;
      var typeNames = { web: 'linkTypeWeb', email: 'linkTypeEmail', tel: 'linkTypePhone', sms: 'linkTypeSms' };
      var typeSel = make('select', { 'aria-label': t('linkType') }, types.map(function (kind) {
        var option = make('option', { value: kind, text: t(typeNames[kind]) });
        if (allowed.indexOf(kind) < 0) option.disabled = true;
        return option;
      }));
      var hintId = 'aurora-link-hint-' + ed.uid;
      var hint = make('p', { class: 'aurora-link-hint', id: hintId, role: 'status' });
      var useHttps = checkbox(t('linkUseHttps'), false);
      useHttps.el.hidden = true;
      var bare = function (kind, value) {
        var v = String(value == null ? '' : value).trim();
        if (kind === 'email') return v.replace(/^mailto:/i, '');
        if (kind === 'tel') return v.replace(/^tel:/i, '');
        if (kind === 'sms') return v.replace(/^sms:/i, '');
        return v;
      };
      var syncPlaceholder = function () {
        var kind = typeSel.value;
        url.setAttribute('placeholder', kind === 'email' ? 'name@example.com'
          : kind === 'tel' || kind === 'sms' ? '+1 555 0100' : 'https://');
      };
      typeSel.value = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(hrefNow) : 'web';
      if (allowed.indexOf(typeSel.value) < 0) typeSel.value = allowed[0] || 'web';
      url.value = bare(typeSel.value, hrefNow);
      syncPlaceholder();
      var title = input('text', target ? target.getAttribute('title') : '', { 'aria-label': t('title') });
      var targetSel = make('select', { 'aria-label': t('target') }, [
        make('option', { value: '_self', text: t('sameWindow') }),
        make('option', { value: '_blank', text: t('newWindow') })
      ]);
      targetSel.value = target && target.getAttribute('target') === '_blank' ? '_blank' : '_self';
      var saved = (ed.options.links || []);
      var pick = make('select', { 'aria-label': t('chooseLink') }, [make('option', { value: '', text: t('chooseLink') })]);
      saved.forEach(function (l, i) { pick.appendChild(make('option', { value: String(i), text: l.label || l.url })); });
      pick.addEventListener('change', function () {
        var l = saved[+pick.value];
        if (l) {
          typeSel.value = AuroraDocs.linkTypeOf ? AuroraDocs.linkTypeOf(l.url) : 'web';
          url.value = bare(typeSel.value, l.url);
          syncPlaceholder();
          if (!text.value && l.label) text.value = l.label;
        }
      });
      typeSel.addEventListener('change', function () {
        url.value = bare(typeSel.value, url.value);
        syncPlaceholder();
        url.focus();
        updateHint();
      });
      var updateHint = function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        hint.textContent = '';
        hint.className = 'aurora-link-hint';
        url.removeAttribute('aria-invalid');
        useHttps.el.hidden = true;
        useHttps.input.checked = false;
        if (!url.value.trim()) return;
        if (!href) {
          hint.textContent = t('linkInvalid').replace('{type}', t(typeNames[kind] || 'linkTypeWeb'));
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.setAttribute('aria-invalid', 'true');
          return;
        }
        if (href !== url.value.trim()) {
          hint.textContent = t('linkNormalised').replace('{href}', href);
        }
        if (kind === 'web' && /^http:\/\//i.test(href)) {
          useHttps.el.hidden = false;
          if (!hint.textContent) hint.textContent = t('linkInsecure');
        }
        var shown = kind === 'web' ? href : bare(kind, href);
        var typed = text.value.trim();
        if (typed && shown && typed !== shown && /^(?:https?:\/\/|www\.|[^\s@]+@[^\s@]+$|\+?[\d().\-\s]{7,}$)/i.test(typed)) {
          hint.textContent = t('linkTextMismatch');
          hint.className = 'aurora-link-hint aurora-link-hint-warn';
        }
      };
      text.addEventListener('input', updateHint);
      url.addEventListener('input', updateHint);
      useHttps.input.addEventListener('change', function () {
        if (useHttps.input.checked && /^http:\/\//i.test(url.value.trim())) url.value = url.value.trim().replace(/^http:/i, 'https:');
        updateHint();
      });
      api.body.appendChild(field(t('text'), text));
      api.body.appendChild(field(t('linkType'), typeSel));
      api.body.appendChild(field(t('url'), url));
      api.body.appendChild(hint);
      api.body.appendChild(useHttps.el);
      if (saved.length) api.body.appendChild(field(t('selectLink'), pick));
      api.body.appendChild(field(t('title'), title));
      api.body.appendChild(field(t('target'), targetSel));
      updateHint();
      url.setAttribute('aria-describedby', hintId);
      footButtons(api, target ? t('update') : t('insert'), function () {
        var kind = typeSel.value;
        var href = AuroraDocs.normalizeLink ? AuroraDocs.normalizeLink(kind, url.value, ed.markup, ed.options.markupLinkTypes) : null;
        if (!href) {
          var label = t(typeNames[kind] || 'linkTypeWeb');
          api.editor.notify(t('linkInvalid').replace('{type}', label), 'error');
          url.setAttribute('aria-invalid', 'true');
          hint.textContent = t('linkInvalid').replace('{type}', label);
          hint.className = 'aurora-link-hint aurora-link-hint-error';
          url.focus();
          return;
        }
        var a = target || make('a');
        a.setAttribute('href', href);
        if (text.value.trim() && (!target || target.textContent !== text.value)) a.textContent = text.value;
        if (!a.textContent) a.textContent = kind === 'web' ? href : bare(kind, href);
        setOrRemove(a, 'title', title.value);
        if (targetSel.value === '_blank') { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); }
        else { a.removeAttribute('target'); a.removeAttribute('rel'); }
        if (!target) {
          api.editor._restoreRange();
          api.editor.insertNode(a);
        }
        api.editor.afterEdit();
        api.close();
      });
    });

    this.registerModal('video', function (api, opts) { buildMediaModal.call(this, api, opts, 'video'); });
    this.registerModal('audio', function (api, opts) { buildMediaModal.call(this, api, opts, 'audio'); });

    if (AuroraDocs.hasTables) this.registerModal('table', function (api, opts) {
      var ed = this, t = function (k) { return ed.t(k); };
      var rows = input('number', 3, { min: '1', max: '50', 'aria-label': t('rows') });
      var cols = input('number', 3, { min: '1', max: '30', 'aria-label': t('cols') });
      var hdr = checkbox(t('header'), true);
      var ftr = checkbox(t('footer'), false);
      var cap = input('text', '', { 'aria-label': t('caption') });
      api.body.appendChild(field(t('rows'), rows));
      api.body.appendChild(field(t('cols'), cols));
      api.body.appendChild(field(t('header'), hdr.el));
      api.body.appendChild(field(t('footer'), ftr.el));
      api.body.appendChild(field(t('caption'), cap));
      footButtons(api, t('insert'), function () {
        api.editor._restoreRange();
        api.editor.insertTable({ rows: +rows.value, cols: +cols.value, header: hdr.input.checked, footer: ftr.input.checked, caption: cap.value.trim() });
        api.close();
      });
    });

    this.registerModal('help', function (api) {
      var ed = this;
      var rows = [];
      var list = ed.getShortcuts();
      list.forEach(function (s) {
        rows.push(make('tr', null, [
          make('td', { text: s.label }),
          make('td', null, [make('kbd', { text: s.keys })])
        ]));
      });
      api.body.appendChild(make('table', { class: 'aurora-help-table' }, [make('tbody', null, rows)]));
      footButtons(api, ed.t('close'), api.close);
    });

    // Readable names for the About list: a plugin's displayName, else its ID split into words.
    function pluginNames(editor) {
      return Object.keys(editor.plugins).map(function (id) {
        var p = editor.plugins[id] || {};
        if (p.displayName) return p.displayName;
        var words = String(id).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').trim();
        return words.charAt(0).toUpperCase() + words.slice(1);
      }).join(', ');
    }
    this.registerModal('about', function (api) {
      var ed = this;
      var status = ed.pluginStatus ? ed.pluginStatus() : { skipped: {} };
      var skipped = Object.keys(status.skipped || {});
      var body = make('div', null, [
        make('p', { text: 'AuroraDocs ' + AuroraDocs.VERSION }),
        make('p', { text: ed.t('version') + ': ' + AuroraDocs.VERSION + ' · ' + ed.t('plugins') + ': ' + pluginNames(ed) }),
        skipped.length ? make('p', { class: 'aurora-plugin-skipped', text: ed.t('pluginsSkipped') + ': ' + skipped.map(function (name) { return name + ' (' + (status.skipped[name] || []).join(', ') + ')'; }).join(', ') }) : null,
        make('p', { text: 'Plain JavaScript · no document.execCommand()' })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    // The editor's own confirmation for a lossy markup switch, so the ask is themed, translated and
    // async-capable instead of a native window.confirm(). `requestMarkup()` waits for onClose.
    this.registerModal('markupconfirm', function (api, opts) {
      var ed = this;
      api.body.appendChild(make('p', { text: (opts && opts.message) || ed.t('markupConfirm') }));
      function answer(value) { api.setResult(value); api.close(); }
      var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: ed.t('cancel') });
      cancel.addEventListener('click', function () { answer(false); });
      var ok = make('button', { type: 'button', class: 'aurora-primary', text: ed.t('markupContinue') });
      ok.addEventListener('click', function () { answer(true); });
      api.foot.appendChild(cancel);
      api.foot.appendChild(ok);
      ok.focus();
    });

    // A writer-facing view of the document contract: why a link cannot be inserted, why a plugin
    // is off, and which save-metadata version the reference endpoints will write.
    this.registerModal('profile', function (api) {
      var ed = this;
      var info = ed.profileInfo ? ed.profileInfo() : { markup: ed.markup, linkTypes: [], activePlugins: [], skippedPlugins: {}, metadataVersion: 1 };
      var labels = {
        html: ed.t('profileHtml'), email: ed.t('profileEmail'), plain: ed.t('profilePlain')
      };
      function row(label, value) {
        return make('div', { class: 'aurora-profile-row' }, [
          make('span', { class: 'aurora-profile-key', text: label }),
          make('span', { class: 'aurora-profile-value', text: value })
        ]);
      }
      var skipped = Object.keys(info.skippedPlugins);
      var body = make('div', { class: 'aurora-profile-dialog' }, [
        row(ed.t('profileCurrent'), labels[info.markup] || info.markup),
        row(ed.t('profileLinks'), info.linkTypes.length ? info.linkTypes.join(', ') : ed.t('profileNone')),
        row(ed.t('profilePlugins'), info.activePlugins.length ? info.activePlugins.join(', ') : ed.t('profileNone')),
        skipped.length ? row(ed.t('profileSkipped'), skipped.map(function (name) {
          return name + ' (' + (info.skippedPlugins[name] || []).join(', ') + ')';
        }).join(', ')) : null,
        row(ed.t('profileMetadata'), String(info.metadataVersion)),
        make('p', { class: 'aurora-hint', text: ed.t('profileHint') })
      ]);
      api.body.appendChild(body);
      footButtons(api, ed.t('close'), api.close);
    });

    this.registerModal('filemanager', function (api, opts) {
      // AuroraFM (vendor/fm.min.js) is mounted into the dialog body. Used by
      // openFileManager when the dialog must stack above an AuroraBox session.
      // It mounts in AuroraFM's modal mode (_modal), the same build AuroraFM.open()
      // uses, so the manager brings its full styling: tab header, close button and
      // its own Insert control. The editor shell stays invisible around it.
      var ed = this;
      var host = make('div', { class: 'aurora-fm-host' });
      api.body.appendChild(host);
      // The manager's completion: Insert resolves with the selection (one asset
      // object in single-pick mode, an array in multiple mode), the close button
      // resolves with null. Both close this dialog.
      var fmOpts = Object.assign({}, opts.fmOptions || {}, {
        _modal: true,
        onSelect: function (value) {
          var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
          api.setResult(assets);
          api.close();
        }
      });
      var fm = global.AuroraFM.mount(host, fmOpts);
      // The manager carries its own head and foot; drop the editor's chrome and
      // name the dialog for screen readers directly. (api has no head handle, so
      // the head is found in the dialog.)
      var shellHead = api.dialog.querySelector('.aurora-dialog-head');
      if (shellHead && shellHead.parentNode) shellHead.parentNode.removeChild(shellHead);
      if (api.foot && api.foot.parentNode) api.foot.parentNode.removeChild(api.foot);
      api.dialog.removeAttribute('aria-labelledby');
      api.dialog.setAttribute('aria-label', this.t('fileManager'));
      // When the dialog is removed, tear the manager down and then run the caller's handler.
      var prevOnClose = opts.onClose;
      opts.onClose = function (result) {
        fm.destroy();
        if (typeof prevOnClose === 'function') prevOnClose.call(this, result);
      };
    });
  };

  function setOrRemove(el, name, value) {
    if (value === '' || value === null || value === undefined) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }

  function escapeAttr(v) { return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function buildMediaModal(api, opts, kind) {
    var ed = this, t = function (k) { return ed.t(k); };
    var target = opts.target && opts.target.nodeName === (kind === 'video' ? 'VIDEO' : 'AUDIO') ? opts.target : null;
    var src = input('text', target ? target.getAttribute('src') : '', { 'aria-label': t('src') });
    var poster = input('text', target ? target.getAttribute('poster') : '', { 'aria-label': t('poster') });
    var w = input('number', target ? (target.getAttribute('width') || '') : '', { min: '0', 'aria-label': t('width') });
    var h = input('number', target ? (target.getAttribute('height') || '') : '', { min: '0', 'aria-label': t('height') });
    var controls = checkbox(t('controls'), target ? target.hasAttribute('controls') : true);
    var autoplay = checkbox(t('autoplay'), target && target.hasAttribute('autoplay'));
    var loop = checkbox(t('loop'), target && target.hasAttribute('loop'));
    var muted = checkbox(t('muted'), target && target.hasAttribute('muted'));
    var preload = make('select', { 'aria-label': t('preload') }, ['none', 'metadata', 'auto'].map(function (v) {
      // The value is the HTML attribute; the label is the text the user reads.
      var labels = { none: t('preloadNone'), metadata: t('preloadMetadata'), auto: t('preloadAuto') };
      return make('option', { value: v, text: labels[v] });
    }));
    preload.value = target ? (target.getAttribute('preload') || 'metadata') : 'metadata';
    var upBtn = ed.fileUploadButton(kind, function (url) { src.value = url; });
    var filesBtn = make('button', { type: 'button', text: t('files') });
    filesBtn.addEventListener('click', function () {
      ed.openFileManager({ mode: kind, onPick: function (url) { src.value = url; } });
    });
    api.body.appendChild(field(t('src'), make('div', { class: 'aurora-field-row' }, [src, upBtn, filesBtn])));
    if (kind === 'video') {
      api.body.appendChild(field(t('poster'), poster));
      api.body.appendChild(field(t('width') + ' / ' + t('height'), make('div', { class: 'aurora-field-row' }, [w, h])));
    }
    api.body.appendChild(field(t('preload'), preload));
    var flags = make('div', { class: 'aurora-field' }, [make('span', { class: 'aurora-label', text: '' }), make('div', null, [
      controls.el, autoplay.el, loop.el, muted.el
    ])]);
    api.body.appendChild(flags);

    footButtons(api, target ? t('update') : t('insert'), function () {
      var url = src.value.trim();
      if (!url) { ed.notify(t('src') + ' is required', 'error'); return; }
      var el = target || make(kind);
      el.setAttribute('src', url);
      setOrRemove(el, 'poster', kind === 'video' ? poster.value.trim() : '');
      if (kind === 'video') { setOrRemove(el, 'width', w.value); setOrRemove(el, 'height', h.value); }
      el.setAttribute('preload', preload.value);
      if (controls.input.checked) el.setAttribute('controls', ''); else el.removeAttribute('controls');
      if (autoplay.input.checked) el.setAttribute('autoplay', ''); else el.removeAttribute('autoplay');
      if (loop.input.checked) el.setAttribute('loop', ''); else el.removeAttribute('loop');
      if (muted.input.checked) el.setAttribute('muted', ''); else el.removeAttribute('muted');
      if (!target) {
        ed._restoreRange();
        ed.insertNode(el);
      }
      ed.afterEdit();
      api.close();
    });
  }

  /* ---------- keyboard shortcut list for the help modal ---------- */

  P.getShortcuts = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false) return;
      var sc = self._shortcutFor(cmd);
      if (!sc) return;
      out.push({ name: cmd.name, label: self.t(cmd.label || cmd.name), keys: self._shortcutLabel(sc) });
    });
    // The text menu bar has keys of its own. They are listed only when the bar is shown, and they
    // work only while a menu button has focus, so they never clash with the editor shortcuts above.
    if (this.options.toolbarStyle === 'text') {
      out.push({ name: 'menuBarOpen', label: this.t('menuBarOpen'), keys: this._keyLabel('Enter / Space / ↓') });
      out.push({ name: 'menuBarMove', label: this.t('menuBarMove'), keys: this._keyLabel('← / →') });
      out.push({ name: 'menuBarLetter', label: this.t('menuBarLetter'), keys: this._keyLabel('Underlined letter') });
    }
    return out;
  };

  // A key label for a row that is not a command shortcut, formatted like the others.
  P._keyLabel = function (text) { return text; };

  /* ---------- file manager bridge (AuroraFM) ---------- */

  /**
   * Maps the editor's fileManager options and a mode to AuroraFM mount options.
   * cfg.options passes anything straight through to AuroraFM (see its typings).
   */
  function buildFmOptions(self, cfg, opts) {
    var fmOpts = Object.assign({}, cfg.options || {});
    if (cfg.url) fmOpts.endpoint = cfg.url;
    if (cfg.token) fmOpts.token = cfg.token;
    var mode = opts.mode || 'any';
    if (!fmOpts.accept) {
      if (mode === 'image') fmOpts.accept = 'image/*';
      else if (mode === 'video') fmOpts.accept = 'video/*';
      else if (mode === 'audio') fmOpts.accept = 'audio/*';
    }
    // No tabs override: AuroraFM decides which provider tabs to show from the
    // backend's config and the accept filter, so pages keep the tabs their
    // backend actually offers (e.g. the keyless Commons tab).
    if (!fmOpts.theme) fmOpts.theme = (self.themeName ? self.themeName() : (self.options.theme === 'dark' ? 'dark' : 'light')) === 'dark' ? 'dark' : 'light';
    if (!fmOpts.lang && self.options.lang) fmOpts.lang = self.options.lang;
    return fmOpts;
  }

  /**
   * Opens the file manager (AuroraFM). Normal flow: AuroraFM.open(), its own modal
   * picker (AuroraBox when that is loaded, otherwise a native fm-dialog), resolving
   * with the selected assets. When an editor dialog is already open in the AuroraBox
   * engine, AuroraBox cannot host a second dialog, so the manager is mounted into a
   * native <dialog> stacked above the AuroraBox session instead.
   *
   * opts: { mode: 'any'|'image'|'video'|'audio', onPick(url, asset), onCancel() }.
   * onPick is called once per selected asset with its full-size URL; the second
   * argument is the AuroraFM asset object ({src, alt, title, filename, …}).
   */
  P.openFileManager = function (opts) {
    opts = opts || {};
    var self = this;
    var cfg = this.options.fileManager || {};
    if (!(global.AuroraFM && typeof global.AuroraFM.open === 'function')) {
      this.notify('The file manager (AuroraFM) is not loaded. Add vendor/fm.min.js to the page.', 'error');
      return;
    }
    var fmOpts = buildFmOptions(this, cfg, opts);
    function emit(value) {
      // open() resolves with one asset object in single-pick mode and an array in
      // multiple mode (the typings only mention the array); normalise to an array.
      var assets = Array.isArray(value) ? value : (value && typeof value === 'object' ? [value] : []);
      if (assets.length && typeof opts.onPick === 'function') {
        assets.forEach(function (a) {
          opts.onPick.call(self, (a && (a.src || a.url)) || '', a);
        });
      } else if (typeof opts.onCancel === 'function') {
        opts.onCancel.call(self);
      }
    }
    var overBox = !!(global.AuroraBox && this._modals.some(function (m) { return m.kind === 'box'; }));
    if (overBox) {
      this.openModal('filemanager', {
        title: 'fileManager',
        dialog: { engine: 'native' },
        fmOptions: fmOpts,
        onClose: function (sel) { emit(sel); }
      });
    } else {
      global.AuroraFM.open(fmOpts).then(emit, function () { emit(null); });
    }
  };

  /**
   * A plain "Upload" button: a native file input that posts the file to the AuroraFM
   * server backend (fm.php's upload action) and passes the stored file's URL to onDone.
   * Nothing is opened in a dialog.
   */
  P.fileUploadButton = function (mode, onDone) {
    var self = this;
    var cfg = this.options.fileManager || {};
    var endpoint = cfg.url || 'fm.php';
    var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
    var input = make('input', { type: 'file', class: 'aurora-hidden-file', accept: mode === 'any' ? '' : mode + '/*', 'aria-label': this.t('upload') });
    var btn = make('button', { type: 'button', text: this.t('upload') });
    btn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var fd = new FormData();
      // Field names follow AuroraFM's server contract (fm.php): file, name, dir.
      fd.append('file', f);
      fd.append('name', f.name);
      fd.append('dir', '');
      // fm.php checks the CSRF token as a token field on the POST body.
      if (cfg.token) fd.append('token', cfg.token);
      btn.disabled = true;
      self.notify(self.t('uploading') || 'Uploading…');
      // fm.php refuses writes without its CSRF token. When the page does not supply
      // one, read it from the backend's config action (same origin, session cookie)
      // and cache it per endpoint for the next uploads.
      var ready = cfg.token ? Promise.resolve() : fmConfigToken(endpoint).then(function (token) { if (token) fd.append('token', token); });
      ready.then(function () {
        return fetch(endpoint + sep + 'action=upload', { method: 'POST', body: fd, credentials: 'same-origin' })
          .then(function (r) { return r.text().then(function (t) {
            var j; try { j = JSON.parse(t); } catch (e) { throw new Error('Upload failed: server did not return JSON (is the fm.php backend running?)'); }
            if (!j.ok) throw new Error(j.error || 'Upload failed');
            return j;
          }); });
      })
        .then(function (j) {
          var a = j.result || {};
          var name = a.title || a.filename || f.name;
          var url = a.src || a.url;
          if (!url) throw new Error('Upload response had no file URL');
          self.notify((self.t('uploaded') || 'Uploaded') + ': ' + name + ' → ' + url);
          if (typeof onDone === 'function') onDone(url, a);
        })
        .catch(function (e) { self.notify(e.message, 'error'); })
        .then(function () { btn.disabled = false; input.value = ''; });
    });
    var wrap = make('span', null, [btn, input]);
    return wrap;
  };

  // The CSRF token of an fm.php endpoint, read from its config action and cached
  // for the browser session. Resolves '' when the backend does not answer.
  var fmTokenCache = {};
  function fmConfigToken(endpoint) {
    if (!fmTokenCache[endpoint]) {
      var sep = endpoint.indexOf('?') >= 0 ? '&' : '?';
      fmTokenCache[endpoint] = fetch(endpoint + sep + 'action=config', { credentials: 'same-origin', headers: { 'Accept': 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (j) { return (j && j.ok && j.csrf) ? j.csrf : ''; })
        .catch(function () { return ''; });
    }
    return fmTokenCache[endpoint];
  }

  P.getModalBuilder = function (type) { return this._modalBuilders && this._modalBuilders[type]; };
})(window.AuroraDocs);


/* ===== aurora-commands.js ===== */
/* AuroraDocs — built-in commands (toolbar buttons + shortcut keys).
 * Each command: {name, group, label, type, shortcut, run, active, enabled, popover, handlesCode}
 * Feature toggles: options.features = {bold:false, table:false, ...}
 * Shortcuts can be changed: options.shortcuts.keys = {bold: 'Mod+Alt+B'}
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;

  var FONT_SIZE_PX = null;

  P._registerCoreCommands = function () {
    var self = this;
    var cmds = [
      { name: 'undo', group: 'history', shortcut: 'Mod+z', run: function (ed) { ed.undo(); }, codeFallback: null },
      { name: 'redo', group: 'history', shortcut: 'Mod+Shift+z', run: function (ed) { ed.redo(); } },

      { name: 'blockType', group: 'text', type: 'block', label: 'blockType', text: 'paragraph',
        popover: function (ed) {
          var names = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
          return ed._listPopover((ed.options.blockTypes || ['p']).map(function (b) {
            return { label: ed.t(names[b] || b), value: b, checked: ed.getBlockType() === b, style: b === 'p' ? null : null };
          }), function (v) { ed.setBlockType(v); });
        },
        active: function (ed) { return ed.getBlockType() !== 'p'; } },

      { name: 'font', group: 'font', type: 'font', label: 'font', text: 'noFont',
        popover: function (ed) {
          var cur = ed.getFontAtCaret();
          return ed._listPopover((ed.options.fonts || []).map(function (f) {
            return { label: f.name, value: f.family, checked: ed._fontNameFor(cur.family) === f.name, style: { fontFamily: f.family } };
          }), function (v) { ed.applyInlineStyle('font-family', v); });
        } },

      { name: 'fontSize', group: 'font', type: 'font', label: 'fontSize', text: '16px', panelRole: 'group',
        popover: function (ed) {
          var sizes = ed.options.fontSizes || [];
          var units = ed.options.fontUnits || ['px'];
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(sizes.map(function (s) {
            return { label: s + 'px', value: s + 'px', checked: false };
          }), function (v) { ed.applyInlineStyle('font-size', v); });
          var unitSel = AuroraDocs.make('select', { 'aria-label': ed.t('fontUnit') }, units.map(function (u) {
            return AuroraDocs.make('option', { value: u, text: u });
          }));
          var custom = AuroraDocs.make('input', { type: 'number', min: '1', step: '1', value: '16', 'aria-label': ed.t('size'), style: { width: '64px' } });
          var apply = AuroraDocs.make('button', { type: 'button', text: ed.t('applyFont') });
          apply.addEventListener('click', function () {
            ed._closePopover(); ed._restoreRange();
            if (custom.value) ed.applyInlineStyle('font-size', custom.value + unitSel.value);
          });
          wrap.appendChild(list);
          var row = AuroraDocs.make('div', { class: 'aurora-cm-row', style: { padding: '6px 4px', display: 'flex', gap: '4px', alignItems: 'center' } }, [custom, unitSel, apply]);
          wrap.appendChild(row);
          return wrap;
        } },

      { name: 'bold', group: 'inline', shortcut: 'Mod+b', run: function (ed) { ed.toggleInline('bold'); },
        active: function (ed) { return ed.isInlineActive('bold'); } },
      { name: 'italic', group: 'inline', shortcut: 'Mod+i', run: function (ed) { ed.toggleInline('italic'); },
        active: function (ed) { return ed.isInlineActive('italic'); } },
      { name: 'underline', group: 'inline', shortcut: 'Mod+u', run: function (ed) { ed.toggleInline('underline'); },
        active: function (ed) { return ed.isInlineActive('underline'); } },
      { name: 'strike', group: 'inline', shortcut: 'Mod+Shift+x', run: function (ed) { ed.toggleInline('strike'); },
        active: function (ed) { return ed.isInlineActive('strike'); } },
      { name: 'clear', group: 'inline', shortcut: 'Mod+\\', run: function (ed) { ed.clearFormatting(); } },

      { name: 'foreColor', group: 'colour', type: 'color', label: 'foreColor', panelRole: 'group', swatch: '#e11d48',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('color', c); }, 'foreColor'); } },
      { name: 'backColor', group: 'colour', type: 'color', label: 'backColor', panelRole: 'group', swatch: '#fef08a',
        popover: function (ed) { return ed._paletteContent(function (c) { ed.applyInlineStyle('background-color', c); }, 'backColor'); } },

      { name: 'alignLeft', group: 'align', label: 'alignLeft', shortcut: 'Mod+Shift+l', run: function (ed) { ed.setAlign('left'); } },
      { name: 'alignCenter', group: 'align', label: 'alignCenter', shortcut: 'Mod+Shift+e', run: function (ed) { ed.setAlign('center'); } },
      { name: 'alignRight', group: 'align', label: 'alignRight', shortcut: 'Mod+Shift+r', run: function (ed) { ed.setAlign('right'); } },

      { name: 'ul', group: 'lists', shortcut: 'Mod+Shift+8', run: function (ed) { ed.toggleList('ul'); },
        active: function (ed) { return ed._inList('UL'); } },
      { name: 'ol', group: 'lists', shortcut: 'Mod+Shift+7', run: function (ed) { ed.toggleList('ol'); },
        active: function (ed) { return ed._inList('OL'); } },
      { name: 'indent', group: 'lists', shortcut: 'Mod+]', run: function (ed) { ed.indent(); } },
      { name: 'outdent', group: 'lists', shortcut: 'Mod+[', run: function (ed) { ed.outdent(); } },

      { name: 'table', group: 'insert', shortcut: 'Mod+Alt+t', run: function (ed) { ed.openModal('table'); } },
      { name: 'image', group: 'insert', shortcut: 'Mod+Alt+i', run: function (ed) { ed.openModal('image', { target: ed._ctxTarget && ed._ctxTarget.nodeName === 'IMG' ? ed._ctxTarget : null }); } },
      { name: 'link', group: 'insert', shortcut: 'Mod+k', run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); },
        active: function (ed) { return !!ed._linkAtCaret(); } },
      { name: 'video', group: 'insert', shortcut: 'Mod+Alt+v', run: function (ed) { ed.openModal('video'); } },
      { name: 'audio', group: 'insert', shortcut: 'Mod+Alt+a', run: function (ed) { ed.openModal('audio'); } },

      { name: 'code', group: 'view', type: 'button', shortcut: 'Mod+Alt+c', handlesCode: true,
        run: function (ed) { ed.setMode(ed.mode === 'code' ? 'wysiwyg' : 'code'); },
        active: function (ed) { return ed.mode === 'code'; } },

      { name: 'save', group: 'file', shortcut: 'Mod+s', handlesCode: true,
        run: function (ed) { ed.save().catch(function () {}); } },

      { name: 'help', group: 'about', shortcut: 'F1', handlesCode: true, run: function (ed) { ed.openModal('help'); } },
      { name: 'about', group: 'about', handlesCode: true, run: function (ed) { ed.openModal('about'); } }
    ];

    cmds.forEach(function (c) {
      if (c.name === 'table' && !AuroraDocs.hasTables) { return; }   // lite build
      if (c.name === 'undo' || c.name === 'redo') { c.handlesCode = false; }
      if (self.features[c.name] === false) { return; }
      self.commands.set(c.name, Object.assign({ type: 'button', label: c.name }, c));
    });
    // Commands that should not be shown in the toolbar (their shortcuts still work).
    // Handled by the 'hidden' flag set through features / addCommand.
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'clear' && !cmd.label) cmd.label = 'clear';
    });
  };

  /** True when the caret is inside a list of the given tag (UL or OL). */
  P._inList = function (tag) {
    var r = this._currentRange();
    if (!r) return false;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === tag) return true;
      n = n.parentNode;
    }
    return false;
  };

  /** The <img> around the caret, if any. */
  P._imageAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    if (r.startContainer.nodeName === 'IMG') return r.startContainer;
    if (r.startContainer.nodeType === 1) {
      var at = r.startContainer.childNodes[r.startOffset];
      if (at && at.nodeName === 'IMG') return at;
    }
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') return n;
      n = n.parentNode;
    }
    return null;
  };

  /** The <a> around the caret, if any. */
  P._linkAtCaret = function () {
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    while (n && n !== this.editable) {
      if (n.nodeName === 'A') return n;
      n = n.parentNode;
    }
    return null;
  };

  /** Run a registered command by name (for plugins and external callers). */
  P.exec = function (name, arg) {
    var cmd = this.commands.get(name);
    if (!cmd) throw new Error('AuroraDocs: no command "' + name + '"');
    if (typeof cmd.run === 'function') return cmd.run.call(cmd, this, null, arg);
  };

  /** Rebuilds the core command list when a feature flag changes after init. */
  P._refreshCoreCommands = function () {
    this._registerCoreCommands();
    this._renderToolbar();
  };
})(window.AuroraDocs);


/* ===== aurora-extras.js ===== */
/* AuroraDocs — extra commands: subscript/superscript, horizontal rule, code block,
 * block quote, justify, fullscreen, print, read-only, autosave and special characters.
 * Loaded after the core, before the UI is built. Nothing here uses document.execCommand().
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  var EXTRA_FEATURES = {
    sub: true, sup: true, hr: true, codeBlock: true, quote: true, justify: true,
    fullscreen: true, print: true, readOnly: true, emoji: true, commandPalette: true, unlink: true
  };

  var EMOJI = ['😀', '😂', '😍', '🤔', '👍', '👏', '🎉', '🔥', '✅', '❌', '⚠️', 'ℹ️', '💡', '📌', '📎', '🔗', '📷', '📝', '⭐', '❤️'];
  var SPECIAL = ['—', '–', '…', '©', '®', '™', '€', '£', '¥', '§', '¶', '•', '←', '→', '↑', '↓', '≈', '≠', '≤', '≥', '±', '×', '÷', '°', '½', '¼', '¾', '“', '”', '‘', '’'];

  /* ---------- commands (added to the core command registry) ---------- */

  P._registerExtraCommands = function () {
    var self = this;
    var extra = [
      { name: 'sub', group: 'inline', shortcut: 'Mod+,', label: 'sub', run: function (ed) { ed.toggleInline('sub'); },
        active: function (ed) { return ed.isInlineActive('sub'); } },
      { name: 'sup', group: 'inline', shortcut: 'Mod+.', label: 'sup', run: function (ed) { ed.toggleInline('sup'); },
        active: function (ed) { return ed.isInlineActive('sup'); } },
      { name: 'hr', group: 'insert', label: 'hr', run: function (ed) { ed.insertHorizontalRule(); } },
      { name: 'pageBreak', group: 'insert', label: 'pageBreak', icon: 'hr', handlesCode: false,
        run: function (ed) { ed.insertPageBreak(); } },
      { name: 'codeBlock', group: 'insert', label: 'codeBlock', shortcut: 'Mod+Alt+p', run: function (ed) { ed.toggleCodeBlock(); },
        active: function (ed) { return ed.getBlockType() === 'pre'; } },
      { name: 'quote', group: 'text', label: 'quote', shortcut: 'Mod+Shift+q', run: function (ed) { ed.toggleBlockQuote(); },
        active: function (ed) { return ed.getBlockType() === 'blockquote'; } },
      { name: 'justify', group: 'align', type: 'popover', label: 'justify', handlesCode: false,
        popover: function (ed) {
          var self = ed;
          var items = [
            { label: self.t('alignLeft') || 'Left', value: 'left' },
            { label: self.t('alignCenter') || 'Centre', value: 'center' },
            { label: self.t('alignRight') || 'Right', value: 'right' },
            { label: self.t('justifyAlign') || 'Justify', value: 'justify' }
          ];
          return self._listPopover(items, function (value) { self.setAlign(value); });
        } },
      { name: 'fullscreen', group: 'view', type: 'button', label: 'fullscreen', shortcut: 'F11', handlesCode: true,
        run: function (ed) { ed.toggleFullscreen(); },
        active: function (ed) { return !!ed._fullscreen; } },
      { name: 'print', group: 'file', label: 'print', shortcut: 'Mod+p', handlesCode: true, run: function (ed) { ed.print(); } },
      { name: 'commandPalette', group: 'view', label: 'commandPalette', icon: 'search', shortcut: 'Mod+Shift+p', handlesCode: true,
        run: function (ed) { ed.openCommandPalette(); } },
      { name: 'customizeToolbar', group: 'view', label: 'customizeToolbar', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openToolbarCustomize(); } },
      { name: 'customizeRibbon', group: 'view', label: 'customizeRibbon', icon: 'theme-select', hidden: true, handlesCode: true,
        run: function (ed) { ed.openRibbonCustomize(); } },
      { name: 'linkEdit', group: 'link', label: 'link', icon: 'link', hidden: true, contextual: 'link', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) { ed.openModal('link', { target: ed._linkAtCaret() }); } },
      { name: 'unlink', group: 'link', label: 'unlink', icon: 'unlink', hidden: true, contextual: 'link', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._linkAtCaret(); },
        run: function (ed) {
          var a = ed._linkAtCaret();
          if (a) { ed._pushHistory(); AuroraDocs.unwrap(a); ed.afterEdit(); }
        } },
      { name: 'imageEdit', group: 'image', label: 'editImage', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 10,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) { var img = ed._imageAtCaret(); if (img) ed.openModal('image', { target: img }); } },
      { name: 'imageRemove', group: 'image', label: 'removeMedia', icon: 'image', hidden: true, contextual: 'image', ribbonOrder: 20,
        enabled: function (ed) { return !!ed._imageAtCaret(); },
        run: function (ed) {
          var img = ed._imageAtCaret();
          if (img) ed._removeImage(img);
        } },
      { name: 'readOnly', group: 'view', type: 'button', label: 'readOnly', handlesCode: true,
        run: function (ed) { ed.setReadOnly(!ed.isReadOnly()); },
        active: function (ed) { return ed.isReadOnly(); } },
      { name: 'emoji', group: 'insert', type: 'popover', label: 'emoji', handlesCode: false,
        defaultToolbar: false,
        popover: function (ed) { return ed._charPopover(); } }
    ];
    extra.forEach(function (c) {
      if (self.features[c.name] === false) return;
      self.commands.set(c.name, Object.assign({ type: 'button' }, c));
    });
  };

  /**
   * Print settings, shared by print() and printPreview():
   *
   *   pageSize   'auto' (the browser's default), 'A4', 'Letter', 'Legal', …
   *   margin     any CSS length, or { top, right, bottom, left }
   *   header     running header text; {title}, {date}, {url} are replaced
   *   footer     running footer text
   *   pageNumbers  adds "Page X of Y" through @page margin boxes
   *   title      prints the document title in the page header when no header is set
   */
  P._printConfig = function () {
    var cfg = this.options.print === true ? {} : (this.options.print || {});
    var margin = cfg.margin === undefined ? '18mm' : cfg.margin;
    if (margin && typeof margin === 'object') {
      margin = [margin.top || '18mm', margin.right || '18mm', margin.bottom || '18mm', margin.left || '18mm'].join(' ');
    }
    return {
      pageSize: cfg.pageSize || 'auto',
      margin: margin || '18mm',
      header: cfg.header === undefined ? '' : String(cfg.header),
      footer: cfg.footer === undefined ? '' : String(cfg.footer),
      pageNumbers: cfg.pageNumbers !== false,
      title: cfg.title !== false
    };
  };

  /** Fills {title}, {date}, {url} and {page} in running header/footer text. */
  P._printTokens = function (text) {
    var title = this.options.title || this.options.id || document.title || 'AuroraDocs';
    var date = '';
    try { date = new Date().toLocaleDateString(this.options.lang || undefined); } catch (e) { date = new Date().toDateString(); }
    var url = '';
    try { url = location.href; } catch (e) { url = ''; }
    return String(text)
      .replace(/\{title\}/g, title)
      .replace(/\{date\}/g, date)
      .replace(/\{url\}/g, url)
      .replace(/\{page\}/g, '');
  };

  /* ---------- block operations ---------- */

  /** Inserts a page break at the caret. It prints (and exports to .docx) as a page break. */
  P.insertPageBreak = function () {
    this._pushHistory();
    var block = this._selectedBlocks()[0];
    var hr = document.createElement('hr');
    hr.className = 'page-break';
    hr.setAttribute('aria-label', this.t('pageBreak') || 'Page break');
    var p = document.createElement('p');
    p.appendChild(document.createElement('br'));
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      hr.parentNode.insertBefore(p, hr.nextSibling);
    } else {
      this.editable.appendChild(hr);
      this.editable.appendChild(p);
    }
    this._placeCaret(p);
    this.afterEdit();
  };

  P.insertHorizontalRule = function () {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    var hr = document.createElement('hr');
    var block = this._selectedBlocks()[0];
    if (block && block.parentNode) {
      block.parentNode.insertBefore(hr, block.nextSibling);
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      hr.parentNode.insertBefore(p, hr.nextSibling);
      this._placeCaret(p);
    } else {
      this.editable.appendChild(hr);
    }
    this.afterEdit();
  };

  /** Toggles a <pre> block. Lines inside a code block keep their line breaks. */
  P.toggleCodeBlock = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    var isPre = blocks.length && blocks.every(function (b) { return b.nodeName === 'PRE'; });
    var ed = this.editable;
    if (isPre) {
      blocks.forEach(function (b) {
        var p = document.createElement('p');
        p.textContent = b.textContent;
        b.parentNode.replaceChild(p, b);
        selectNode(p);
      });
    } else {
      blocks.forEach(function (b) {
        if (b.nodeName === 'PRE' || b.parentNode === ed && b.nodeName === 'LI') return;
        var pre = document.createElement('pre');
        pre.textContent = b.textContent;
        b.parentNode.replaceChild(pre, b);
        selectNode(pre);
      });
    }
    this.afterEdit();
  };

  /** Toggles a blockquote around the selected blocks. */
  P.toggleBlockQuote = function () {
    this._pushHistory();
    var blocks = this._selectedBlocks();
    // A quote is a blockquote that wraps the selected paragraphs, so look up the enclosing one too.
    var quotes = [];
    blocks.forEach(function (b) {
      var q = b.nodeName === 'BLOCKQUOTE' ? b : enclosing(b, 'BLOCKQUOTE', this.editable);
      if (q && quotes.indexOf(q) < 0) quotes.push(q);
    }, this);
    var isQuote = blocks.length && quotes.length && blocks.every(function (b) {
      return b.nodeName === 'BLOCKQUOTE' || enclosing(b, 'BLOCKQUOTE', this.editable);
    }, this);
    if (isQuote) {
      quotes.forEach(function (q) {
        var parent = q.parentNode;
        while (q.firstChild) parent.insertBefore(q.firstChild, q);
        parent.removeChild(q);
      });
    } else {
      var first = blocks[0];
      if (!first) return;
      var bq = document.createElement('blockquote');
      first.parentNode.insertBefore(bq, first);
      blocks.forEach(function (b) { bq.appendChild(b); });
      selectNode(bq);
    }
    this.afterEdit();
  };

  /* ---------- editor modes ---------- */

  P.toggleFullscreen = function () {
    var on = !this._fullscreen;
    this._fullscreen = on;
    this.root.classList.toggle('aurora-fullscreen', on);
    this.emit('fullscreen', { on: on });
    this._updateState && this._updateState();
  };

  /**
   * The lock is a view-only state for publishing: no editing, no toolbar, and a context menu with
   * only print and fullscreen. Unlike Read-only it cannot be undone from the page; the caller
   * unlocks it with setLocked(false). Print and fullscreen stay available while locked.
   */
  P.isLocked = function () { return !!this._locked; };

  P.setLocked = function (on) {
    this._locked = !!on;
    var locked = this._locked;
    this.root.classList.toggle('aurora-locked', locked);
    this.editable.setAttribute('contenteditable', locked ? 'false' : 'true');
    // The toolbar is hidden and stays hidden: auto-hide and the pin cannot show it while locked.
    // The pin is removed too, so a locked editor has no control for opening the toolbar.
    if (this.toolbar) {
      this.toolbar.hidden = locked;
      this.toolbar.setAttribute('aria-hidden', locked ? 'true' : 'false');
      if (locked) this.toolbar.classList.remove('aurora-tb-show', 'aurora-tb-pinned');
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (locked && pin) pin.parentNode.removeChild(pin);
      if (!locked && this.options.autoHideToolbar && !this.toolbar.querySelector('.aurora-tb-pin')) {
        if (typeof this._appendAutoHidePin === 'function') this._appendAutoHidePin();
      }
    }
    this.emit('locked', { on: locked });
    if (typeof this._updateState === 'function') this._updateState();
  };

  P.isReadOnly = function () { return !!this._readOnly; };

  P.setReadOnly = function (on) {
    // A locked editor stays locked: read-only cannot release it, and releasing read-only does not unlock it.
    if (this._locked) return;
    this._readOnly = !!on;
    this.editable.setAttribute('contenteditable', on ? 'false' : 'true');
    this.root.classList.toggle('aurora-readonly', !!on);
    if (this._updateToolbarMode) this._updateToolbarMode();
    this.emit('readonly', { on: !!on });
    this._updateState && this._updateState();
  };

  /** The paged document shared by print and print preview. */
  P._printDocument = function (preview) {
    var cfg = this._printConfig();
    var title = escapeText(this.options.title || this.options.id || 'AuroraDocs');
    var html = this.getHTML();
    var header = cfg.header || (cfg.title ? '{title}' : '');
    var top = header ? escapeText(this._printTokens(header)) : '';
    var bottom = escapeText(this._printTokens(cfg.footer));
    // Margin boxes are the only place a page counter is defined in print CSS. Browsers that do
    // not implement them (Chrome) ignore these rules; the running header/footer below still
    // repeats on every printed page there because it is position:fixed.
    var marginBoxes = '@page{' + (cfg.pageNumbers ? '@bottom-center{content:"Page " counter(page) " of " counter(pages);font:10px system-ui,sans-serif;color:#555}' : '') +
      (top ? '@top-center{content:"' + top.replace(/"/g, '\\"') + '";font:10px system-ui,sans-serif;color:#555}' : '') + '}';
    var css = '@page{size:' + cfg.pageSize + ';margin:' + cfg.margin + '}' + marginBoxes +
      'body{font:16px/1.5 system-ui,sans-serif;margin:0;color:#000}' +
      'table{border-collapse:collapse}td,th{border:1px solid #888;padding:4px}th{text-align:start}' +
      'img{max-width:100%}hr{border:0;border-top:1px solid #888}hr.page-break{border:0;break-after:page;page-break-after:always;height:0;margin:0}' +
      'pre{white-space:pre-wrap;background:#f3f4f6;padding:8px;break-inside:avoid}' +
      'blockquote{border-left:3px solid #888;margin-left:0;padding-left:1em}h1,h2,h3{break-after:avoid}' +
      // PDF bookmarks, so a printed PDF keeps a navigable outline (Chrome and Firefox read these).
      'h1{bookmark-level:1}h2{bookmark-level:2}h3{bookmark-level:3}h4{bookmark-level:4}h5{bookmark-level:5}h6{bookmark-level:6}' +
      'tr,img{break-inside:avoid}thead{display:table-header-group}' +
      '.footnotes{break-inside:avoid;border-top:1px solid #888;margin-top:1.5em;font-size:.9em}' +
      '.footnote-ref a{text-decoration:none;color:inherit}' +
      '.docx-header,.docx-footer{border:1px solid #bbb;padding:.5em;margin:.5em 0;font-size:.9em}' +
      '.docx-comment{background:#fff3b0}.docx-del{text-decoration:line-through;color:#b00}.docx-ins{text-decoration:underline}' +
      '.running{position:fixed;left:0;right:0;color:#555;font:10px system-ui,sans-serif;display:none}' +
      '.running-top{top:0}.running-bottom{bottom:0}' +
      '.preview-bar{display:flex;gap:8px;align-items:center;padding:10px 16px;background:#f3f4f6;border-bottom:1px solid #ccc;font:13px system-ui,sans-serif}' +
      '.preview-bar button{padding:6px 14px;border:1px solid #888;border-radius:5px;background:#fff;cursor:pointer}' +
      '@media print{.preview-bar{display:none}body{margin:0}.running{display:block}}';
    var bar = preview ? '<div class="preview-bar"><strong>' + escapeText(this.t('printPreview')) + '</strong><button type="button" onclick="window.print()">' + escapeText(this.t('printNow')) + '</button></div>' : '';
    var running = '<div class="running running-top" aria-hidden="true">' + top + '</div>' +
      '<div class="running running-bottom" aria-hidden="true">' + bottom + '</div>';
    var lang = escapeText(this.options.lang || 'en');
    return '<!doctype html><html lang="' + lang + '"><head><meta charset="utf-8"><title>' + title + '</title><style>' + css + '</style></head><body>' + bar + running + html + '</body></html>';
  };

  /** Prints only the editor content in a clean window. options.preview opens the preview instead. */
  P.print = function (opts) {
    if (opts && opts.preview) return this.printPreview();
    var w = window.open('', '_blank', 'width=800,height=900');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(false))); doc.close();
    w.focus(); w.print();
  };

  /** A page-aware preview in a clean window; the Print button there opens the browser dialog. */
  P.printPreview = function () {
    var w = window.open('', '_blank', 'width=900,height=1000');
    if (w) w.opener = null;
    if (!w) { this.notify(this.t('printBlocked') || 'Pop-up blocked', 'error'); return null; }
    var doc = w.document;
    doc.open(); doc.write(AuroraDocs.html(this._printDocument(true))); doc.close();
    w.focus();
    return w;
  };

  function escapeText(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- autosave ---------- */

  /**
   * options.autosave = { interval } in milliseconds (default 30000), or a truthy value for the default.
   * The save goes to the editor's own save option (save.url), not to a URL in this object.
   * Saves only when the content changed since the last save. Uses save() so the dirty state
   * and save events behave as for a manual save.
   */
  P._startAutosave = function () {
    // A form submit saves and leaves the page: an interval would reload it over and over.
    if (this._saveVia && this._saveVia() === 'button') return;
    var cfg = this.options.autosave;
    if (!cfg) return;
    var self = this;
    var base = (cfg && cfg.interval) || 30000;
    var failures = 0;
    var inFlight = false;
    // Each tick checks the editor and saves only when it changed. A tick is skipped while a save
    // is still in flight, and after a failure the wait doubles (up to 5 minutes), so a server that
    // is down is not hit every interval.
    function tick() {
      if (inFlight || !self._dirty || self._readOnly || self.mode === 'code') { schedule(); return; }
      inFlight = true;
      self.save().then(function () { failures = 0; }, function () {
        failures++;
        self.notify(self.t('autosaveFailed') || 'Autosave failed', 'error');
      }).then(function () { inFlight = false; schedule(); });
    }
    function schedule() {
      if (self._destroyed) return;
      var wait = failures ? Math.min(base * Math.pow(2, failures), 300000) : base;
      self._autosaveTimer = setTimeout(tick, wait);
    }
    schedule();
    this.on && this.on('destroy', function () { clearTimeout(self._autosaveTimer); });
  };

  /* ---------- draft recovery ---------- */

  /**
   * options.drafts keeps a local copy of unsaved content, so a reload, crash or closed tab does
   * not lose work. null (the default) is off. true turns it on with the defaults below.
   *
   *   storage  'local' (localStorage, survives a browser restart) or 'session' (this tab only)
   *   key      storage key; default 'auroradocs:draft:' + options.id, the container's
   *            data-draft-id, its id, or (for a container with no id) its position in the page
   *   interval milliseconds after the last edit before the copy is written (default 800)
   *   restore  'prompt' shows a Restore / Discard banner on load, 'auto' restores at once,
   *            false only records the draft (use draft() and restoreDraft() yourself)
   *   maxBytes largest copy to store, in characters (default 2 MB). Above it the write is refused
   *            before it can hit the browser quota, so a huge document cannot fill storage with
   *            a copy that would fail to save silently.
   *
   * The copy is the sanitised HTML, and restoring it runs it through the sanitiser again, so a
   * draft cannot introduce markup the editor would refuse. A successful save clears it.
   */
  P._draftConfig = function () {
    var cfg = this.options.drafts;
    if (!cfg) return null;
    var o = cfg === true ? {} : cfg;
    return {
      storage: o.storage === 'session' ? 'session' : 'local',
      key: o.key || null,
      interval: o.interval > 0 ? o.interval : 800,
      restore: o.restore === undefined ? 'prompt' : o.restore,
      maxBytes: o.maxBytes > 0 ? o.maxBytes : 2 * 1024 * 1024
    };
  };

  P._draftKey = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    if (cfg.key) return cfg.key;
    // options.id defaults to the generated instance name (aurora-1, aurora-2, …), which is stable
    // within a page but shifts if editors are created conditionally. The container's own id, the
    // data-draft-id the page gave it, or (for a host with neither) its position in the page, is
    // the stable name a reload can find again.
    return 'auroradocs:draft:' + (this._draftId || this.ns);
  };

  /** The storage object, or null when storage is unavailable (private mode, a blocked cookie jar). */
  P._draftStore = function () {
    var cfg = this._draftConfig();
    if (!cfg) return null;
    try {
      return cfg.storage === 'session' ? window.sessionStorage : window.localStorage;
    } catch (e) {
      return null;
    }
  };

  /** The stored draft as { html, at }, or null. Never throws: unreadable storage reads as no draft. */
  P.draft = function () {
    var store = this._draftStore();
    if (!store) return null;
    try {
      var raw = store.getItem(this._draftKey());
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.html !== 'string' || typeof data.at !== 'number') return null;
      return { html: data.html, at: data.at, markup: typeof data.markup === 'string' ? data.markup : null };
    } catch (e) {
      return null;
    }
  };

  /**
   * Writes the draft now. Returns false when drafts are off, the document is over maxBytes, or
   * storage refuses the write. draftError() says which, so a host can tell a full quota from a
   * document that is simply too large for a copy to be worth keeping.
   */
  P.saveDraft = function () {
    var cfg = this._draftConfig();
    if (!cfg) return false;   // drafts are off: not a failure, so draftError() stays null
    var store = this._draftStore();
    if (!store) { this._draftError = 'unavailable'; return false; }
    // The profile is part of the copy: restoring it later can tell a draft written as rich HTML
    // from one written in the profile the editor is in now, instead of guessing from the content.
    var payload = JSON.stringify({ html: this.getHTML(), at: Date.now(), markup: this.markup, version: AuroraDocs.VERSION });
    // Measured in characters rather than bytes: the limit is a guard against filling the origin's
    // storage, and this is the cheapest conservative approximation available synchronously.
    if (payload.length > cfg.maxBytes) {
      this._draftError = 'too-large';
      this._warnDraft('too-large');
      return false;
    }
    try {
      store.setItem(this._draftKey(), payload);
      this._draftError = null;
      this._draftWarned = null;
      return true;
    } catch (e) {
      this._draftError = 'quota';
      this._warnDraft('quota');
      return false;
    }
  };

  /** Why the last saveDraft() failed: 'too-large' | 'quota' | 'unavailable', or null. */
  P.draftError = function () { return this._draftError || null; };

  /** Tells the writer once per cause, instead of on every debounced retry. */
  P._warnDraft = function (reason) {
    if (this._draftWarned === reason) return;
    this._draftWarned = reason;
    this.notify(this.t(reason === 'too-large' ? 'draftTooLarge' : 'draftStorageFull'), 'error', 8000);
  };

  /** Removes the stored draft. */
  P._clearDraft = function () {
    var store = this._draftStore();
    this._dismissDraftNotice();
    if (!store) return;
    try { store.removeItem(this._draftKey()); } catch (e) { /* storage may be read-only */ }
  };

  P._dismissDraftNotice = function () {
    if (this._draftNotice && this._draftNotice.parentNode) this._draftNotice.parentNode.removeChild(this._draftNotice);
    this._draftNotice = null;
  };

  /**
   * Applies the stored draft. Returns false when there is none, or when the restore was refused.
   * The content is sanitised again and written in the current profile.
   */
  P.restoreDraft = function (opts) {
    var d = this.draft();
    if (!d) return false;
    var quiet = !!(opts && opts.quiet);
    // A draft can be richer than the profile the editor is in now (the host changed `markup`
    // between sessions, or the draft predates a switch). Writing it converts the copy, and the
    // debounced save then replaces the stored draft with the converted one, so ask first or say
    // what the restore drops instead of flattening the draft silently.
    if (!quiet && this._lossesIn(d.html, this.markup)) {
      if (this.options.confirmMarkup === 'dialog' && typeof this.requestMarkup === 'function') {
        // The switch dialog is the place to ask: it names both profiles and can switch back.
        this.requestMarkup(d.markup || 'html').then(function (ok) {
          if (ok) this.restoreDraft({ quiet: true });
        }.bind(this));
        return true;
      }
      if (this.options.confirmMarkup) {
        if (typeof window.confirm === 'function' && !window.confirm(this.t('draftMarkupConfirm'))) return false;
      } else {
        this.notify(this.t('draftMarkupWarn'), 'error', 10000);
      }
    }
    this.setHTML(d.html, { quiet: true });
    this._dismissDraftNotice();
    this.notify(this.t('draftRestored'), 'ok');
    return true;
  };

  /** Forgets the stored draft. */
  P.discardDraft = function () {
    this._clearDraft();
    this.notify(this.t('draftDiscarded'), 'ok');
  };

  P._showDraftNotice = function (d) {
    if (this._draftNotice || !this.root) return;
    var self = this;
    var when = '';
    try { when = new Date(d.at).toLocaleString(); } catch (e) { when = ''; }
    var text = this.t('draftFound') + (when ? ' \u00b7 ' + when : '');
    var restore = make('button', { type: 'button', class: 'aurora-draft-restore', text: this.t('draftRestore') });
    var discard = make('button', { type: 'button', class: 'aurora-draft-discard', text: this.t('draftDiscard') });
    restore.addEventListener('click', function () { self.restoreDraft(); });
    discard.addEventListener('click', function () { self.discardDraft(); });
    var box = make('div', { class: 'aurora-draft', role: 'status' }, [
      make('span', { class: 'aurora-draft-text', text: text }), restore, discard
    ]);
    this._draftNotice = box;
    this.root.insertBefore(box, this.root.firstChild);
  };

  /** Called once at init: starts the debounced writes and offers an existing draft. */
  P._startDrafts = function () {
    var cfg = this._draftConfig();
    if (!cfg) return;
    var self = this;
    var timer = null;
    this.on('change', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { if (!self._destroyed) self.saveDraft(); }, cfg.interval);
    });
    this.on('destroy', function () { clearTimeout(timer); });

    // Another tab writing this document's draft would be silently overwritten by the next autosave
    // here. Only local storage is shared between tabs, and only unsaved work is worth warning about.
    if (cfg.storage === 'local' && typeof window !== 'undefined') {
      var draftKey = this._draftKey();
      var onStorage = function (e) {
        if (self._destroyed || e.key !== draftKey || !self.isDirty()) return;
        self.notify(self.t('draftOtherTab'), 'error', 8000);
      };
      window.addEventListener('storage', onStorage);
      this.on('destroy', function () { window.removeEventListener('storage', onStorage); });
    }

    var d = this.draft();
    if (!d) return;
    // A copy that matches the content on the page is not worth offering, and restoring it would
    // mark an unchanged document dirty. Drop it and move on.
    if (d.html === this.getHTML()) { this._clearDraft(); return; }
    if (cfg.restore === 'auto') { this.restoreDraft(); return; }
    if (cfg.restore === 'prompt') this._showDraftNotice(d);
  };

  /* ---------- special characters and emoji ---------- */

  P._charPopover = function () {
    var self = this;
    var wrap = make('div', { class: 'aurora-chars' });
    function grid(items, label) {
      var g = make('div', { class: 'aurora-chars-grid', role: 'group', 'aria-label': label });
      items.forEach(function (ch) {
        g.appendChild(make('button', { type: 'button', class: 'aurora-char', text: ch, 'aria-label': ch, '@click': function () {
          self._closePopover(); self._restoreRange(); self.insertText(ch);
        } }));
      });
      return g;
    }
    wrap.appendChild(grid(EMOJI, this.t('emoji') || 'Emoji'));
    wrap.appendChild(grid(SPECIAL, this.t('specialChars') || 'Special characters'));
    return wrap;
  };

  /** Inserts plain text at the caret (as a text node, never as HTML). */
  P.insertText = function (text) {
    this._pushHistory();
    var r = this._currentRange() || this._restoreRange();
    if (!r) { this.editable.appendChild(document.createTextNode(text)); this.afterEdit(); return; }
    r.deleteContents();
    var node = document.createTextNode(text);
    r.insertNode(node);
    var after = document.createRange();
    after.setStartAfter(node); after.collapse(true);
    var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(after);
    this.afterEdit();
  };

  function enclosing(node, name, stop) {
    var n = node.parentNode;
    while (n && n !== stop) { if (n.nodeName === name) return n; n = n.parentNode; }
    return null;
  }

  /** Selects the contents of a node (keeps the editor's selection on the block we just made). */
  function selectNode(node) {
    var r = document.createRange();
    r.selectNodeContents(node);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  }

  /** Puts the caret at the start of an element. */
  P._placeCaret = function (el) {
    var r = document.createRange();
    r.selectNodeContents(el); r.collapse(true);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  };

  AuroraDocs.EXTRA_FEATURES = EXTRA_FEATURES;
})(window.AuroraDocs);


/* ===== aurora-field.js ===== */
/* Shared form-field helper for the template and snippet forms.
 *
 * A placeholder name picks the input type:
 *   {{date}}       a date picker        value: YYYY-MM-DD
 *   {{date_time}}  a date-and-time picker value: YYYY-MM-DD HH:MM
 *   anything else  a text box
 *
 * The browser's own picker is used, so there is no date library to load. The value is read
 * back as text and escaped like any other field, so it is safe in the saved HTML.
 *
 * Exposes AuroraFields.build(name, labelText) -> { label, input }, and
 * AuroraFields.valueOf(input) -> the value in the stored format.
 */
(function (global) {
  'use strict';

  var DATE_NAMES = { date: 'date' };
  var DATETIME_NAMES = { date_time: 'datetime-local' };

  // Date formats offered in the dropdown. The picker always reads YYYY-MM-DD; the chosen format is
  // applied when the value is stored. The first entry is the default.
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  var FORMATS = {
    'month-name': { label: '14 November 2026', fmt: function (y, m, d) { return d + ' ' + MONTHS[m - 1] + ' ' + y; } },
    'day-first':  { label: '14/11/2026', fmt: function (y, m, d) { return pad(d) + '/' + pad(m) + '/' + y; } },
    'iso':        { label: '2026-11-14', fmt: function (y, m, d) { return y + '-' + pad(m) + '-' + pad(d); } }
  };
  var DEFAULT_FORMAT = 'month-name';

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Turn a picker value (YYYY-MM-DD, optional " HH:MM") into the chosen format. Empty stays empty.
  function formatDate(value, formatKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/.exec(value || '');
    if (!m) return value || '';
    var f = FORMATS[formatKey] || FORMATS[DEFAULT_FORMAT];
    var date = f.fmt(Number(m[1]), Number(m[2]), Number(m[3]));
    return m[4] ? date + ' ' + m[4] + ':' + m[5] : date;
  }

  // The native datetime-local control reports "YYYY-MM-DDTHH:MM"; store it as "YYYY-MM-DD HH:MM".
  // Date-only and date-time inputs then go through the chosen format.
  function valueOf(input) {
    var v = input.value || '';
    if (input.type === 'datetime-local') v = v.replace('T', ' ');
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = input.parentNode && input.parentNode.querySelector('select[data-date-format]');
      return formatDate(v, sel ? sel.value : DEFAULT_FORMAT);
    }
    return v;
  }

  // Build the label and input for one placeholder. The caller places them in its own form.
  function build(name, labelText) {
    var input;
    var label = document.createElement('label');
    label.className = 'aurora-field';
    var span = document.createElement('span');
    span.textContent = labelText;
    label.appendChild(span);
    if (Object.prototype.hasOwnProperty.call(DATE_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'date';
    } else if (Object.prototype.hasOwnProperty.call(DATETIME_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'datetime-local';
    } else {
      input = document.createElement('input');
      input.type = 'text';
    }
    input.setAttribute('data-placeholder', name);
    input.setAttribute('aria-label', labelText);
    // The picker and its format dropdown share one container, so the field grid sees two children
    // (label text and control) and the pair stays on one row.
    var control = document.createElement('span');
    control.className = 'aurora-field-control';
    control.appendChild(input);
    label.appendChild(control);
    // Date and date-time fields get a format dropdown beside the picker.
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = document.createElement('select');
      sel.setAttribute('data-date-format', '');
      sel.setAttribute('aria-label', labelText + ' format');
      Object.keys(FORMATS).forEach(function (key) {
        var o = document.createElement('option');
        o.value = key;
        o.textContent = FORMATS[key].label;
        if (key === DEFAULT_FORMAT) o.selected = true;
        sel.appendChild(o);
      });
      control.appendChild(sel);
    }
    return { label: label, input: input };
  }

  global.AuroraFields = { build: build, valueOf: valueOf, formats: FORMATS, formatDate: formatDate };
})(window);


/* ===== aurora-diff.js ===== */
/* Word-level diff for revisions. Compares two pieces of editor HTML by their text, word by word,
 * and returns a list of segments: { type: 'same' | 'add' | 'del', text }.
 *
 * The output is plain data. Render it with textContent (never innerHTML), so a revision's
 * contents can never run as markup when it is shown.
 *
 * The diff compares text only. A change that is only formatting (bold, italic, a link's
 * address) is not shown, because the words are the same. Use the revision itself to
 * see those.
 *
 * AuroraDocs.diffHTML(oldHTML, newHTML) -> { segments, added, removed }
 */
(function (AuroraDocs) {
  'use strict';

  /** Plain text of an HTML string, with block boundaries kept as spaces. */
  function textOf(html) {
    // Parsed in an inert document, so no script or image runs while we read the text.
    var doc = document.implementation.createHTMLDocument('');
    var markup = String(html || '');
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(doc.body, markup);
    else doc.body.innerHTML = markup;
    var out = [];
    (function walk(node) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) out.push(n.nodeValue);
        else if (n.nodeType === 1) {
          var tag = n.nodeName;
          if (tag === 'SCRIPT' || tag === 'STYLE') continue;
          var block = /^(P|LI|H[1-6]|DIV|BLOCKQUOTE|PRE|TR|TD|TH|TABLE|SECTION|UL|OL)$/.test(tag);
          if (block) out.push(' ');
          walk(n);
          if (block) out.push(' ');
        }
      }
    })(doc.body);
    return out.join('').replace(/\s+/g, ' ').trim();
  }

  /** Longest-common-subsequence over word arrays. Fine for documents up to a few thousand words. */
  function lcsTable(a, b) {
    var n = a.length, m = b.length;
    var rows = [];
    for (var i = 0; i <= n; i++) rows.push(new Array(m + 1).fill(0));
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
      }
    }
    return rows;
  }

  function diffWords(a, b) {
    // Very large inputs fall back to a whole-text replacement rather than a huge table.
    if (a.length * b.length > 4000000) {
      return [{ type: 'del', text: a.join(' ') }, { type: 'add', text: b.join(' ') }];
    }
    var rows = lcsTable(a, b);
    var out = [], i = 0, j = 0;
    function push(type, text) {
      var last = out[out.length - 1];
      if (last && last.type === type) last.text += ' ' + text;
      else out.push({ type: type, text: text });
    }
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
      else if (rows[i + 1][j] >= rows[i][j + 1]) { push('del', a[i]); i++; }
      else { push('add', b[j]); j++; }
    }
    while (i < a.length) { push('del', a[i++]); }
    while (j < b.length) { push('add', b[j++]); }
    return out;
  }

  AuroraDocs.diffHTML = function (oldHTML, newHTML) {
    var a = textOf(oldHTML).split(' ').filter(Boolean);
    var b = textOf(newHTML).split(' ').filter(Boolean);
    var segments = diffWords(a, b);
    var added = 0, removed = 0;
    segments.forEach(function (s) {
      var count = s.text.split(' ').length;
      if (s.type === 'add') added += count;
      if (s.type === 'del') removed += count;
    });
    return { segments: segments, added: added, removed: removed };
  };
})(window.AuroraDocs);


/* ===== plugins/markdown-core/aurora-markdown-core.js ===== */
/*!
 * AuroraDocs Markdown core: a dependency-free Markdown <-> HTML converter.
 *
 * Supports headings, paragraphs, emphasis, strikethrough (~~ or --), links, bare URLs,
 * task lists, footnotes, images, code
 * spans and fenced code, blockquotes, horizontal rules, nested ordered and
 * unordered lists (indentation based), GitHub-style pipe tables with alignment,
 * and raw HTML when the caller opts in. The output is an HTML string. Callers
 * must pass it through the editor's sanitizer before inserting it.
 *
 * Exposed as window.AuroraMarkdown (and CommonJS, so it can be tested in Node).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AuroraMarkdown = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Bold, italic, underscore emphasis and strikethrough. Shared by the text and by link labels.
  function formatEmphasis(text) {
    text = text.replace(/\*\*((?:[^*\n]|\*(?!\*)[^*\n]+\*)+?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    text = text.replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
    text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
    // --text-- is also strikethrough. It needs a word edge before the opening dashes and no space just
    // inside them, so "wait -- then -- go" and "a--b--c" stay as text.
    text = text.replace(/(^|[^\w-])--(?=\S)([^\n]*?\S)--(?![\w-])/g, '$1<del>$2</del>');
    return text;
  }

  // Inline formatting. Code spans are protected first so their contents stay literal.
  // When allowHtml is true, inline tags are passed through unescaped; the sanitizer then decides what survives.
  function inline(src, opts) {
    var allowHtml = !!(opts && opts.allowHtml);
    var text = String(src);
    var store = [];
    var keep = function (html) { store.push(html); return '\u0000' + (store.length - 1) + '\u0000'; };

    // 1. Code spans: literal, escaped, and untouched by later rules.
    text = text.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, function (_, ticks, c) {
      return keep('<code>' + escapeHtml(c) + '</code>');
    });

    // 1b. Backslash escapes: "\" before ASCII punctuation is that character, literally.
    // Stored now so no later rule can format or split it.
    text = text.replace(/\\([!-\/:-@\[-`{-~])/g, function (_, ch) {
      return keep(escapeHtml(ch));
    });

    // 2. Raw inline HTML (opt-in). Stored so the escaping below does not touch it.
    if (allowHtml) {
      text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^<>]*)?\/?>/g, function (tag) { return keep(tag); });
    }

    // 3. Escape everything that is left, so typed "<" and "&" stay as text.
    text = escapeHtml(text);

    // 3b. Footnote references [^label] (only when a definition exists; see toHtml). Stored so the
    // link and emphasis rules cannot touch the label. Numbered in order of first use.
    if (opts && opts.footnotes) {
      text = text.replace(/\[\^([^\]\s]+)\]/g, function (whole, label) {
        var f = opts.footnotes;
        if (!f.defs.hasOwnProperty(label)) return whole;
        if (!f.nums.hasOwnProperty(label)) { f.order.push(label); f.nums[label] = f.order.length; }
        var n = f.nums[label];
        return keep('<sup class="fnref"><a href="#fn-' + n + '" id="fnref-' + n + '">' + n + '</a></sup>');
      });
    }

    // 4. Images and links. The URL may contain one level of balanced parentheses.
    // An image is stored as a placeholder, so a link whose label is an image keeps the image
    // inside the label. The label is restored in step 6, which expands nested placeholders.
    text = text.replace(/!\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;([^&]*)&quot;)?\)/g, function (_, alt, src2, title) {
      return keep('<img alt="' + alt + '" src="' + src2 + '"' + (title ? ' title="' + title + '"' : '') + '>');
    });
    text = text.replace(/\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g, function (_, label, href) {
      // Emphasis inside the label is formatted now, before the link is stored, so *b* in [a *b* c](url) is italic.
      return keep('<a href="' + href + '">' + formatEmphasis(label) + '</a>');
    });

    // 4b. Bare URLs. A typed http:// or https:// address becomes a link. It stops at whitespace and at
    // trailing punctuation, and it is not linked inside an existing link or tag (the text before it is
    // checked). Stored like the other links, so emphasis and the sanitiser do not change it.
    text = text.replace(/(^|[\s(])(https?:\/\/[^\s<>"'\u0000]+[^\s<>"'\u0000.,;:!?)\]])/g, function (_, lead, url) {
      return lead + keep('<a href="' + url + '">' + url + '</a>');
    });

    // 5. Emphasis. Bold first, and bold may contain single-asterisk italic (**a *b* c**), so the
    // bold pattern accepts a lone '*' inside it but not a '**' that would close early.
    // Underscores need a word boundary to avoid snake_case.
    text = formatEmphasis(text);

    // 6. Put the protected pieces back. A stored piece can contain another stored piece (an image
    // inside a link label), so keep restoring until none are left.
    var PLACE = /\u0000(\d+)\u0000/g;
    while (PLACE.test(text)) {
      PLACE.lastIndex = 0;
      text = text.replace(PLACE, function (_, i) { return store[+i]; });
    }
    return text;
  }

  // ----- block parsing -----

  var RE = {
    fence: /^(\s*)(```+|~~~+)\s*([\w+#.-]*)\s*$/,
    heading: /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/,
    hr: /^ {0,3}([-*_])(\s*\1){2,}\s*$/,
    quote: /^ {0,3}>\s?/,
    bullet: /^(\s*)[-*+]\s+(.*)$/,
    ordered: /^(\s*)(\d+)[.)]\s+(.*)$/,
    tableSep: /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/,
    htmlBlock: /^\s*<\/?[a-zA-Z][a-zA-Z0-9-]*[\s>\/]/
  };

  function indentOf(s) {
    var m = /^(\s*)/.exec(s);
    return m[1].replace(/\t/g, '    ').length;
  }

  function isTableStart(lines, i) {
    if (i + 1 >= lines.length) return false;
    var head = lines[i], sep = lines[i + 1];
    return head.indexOf('|') !== -1 && sep.indexOf('|') !== -1 || (head.indexOf('|') !== -1 && RE.tableSep.test(sep));
  }

  function splitRow(line) {
    var s = line.trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|' && s.charAt(s.length - 2) !== '\\') s = s.slice(0, -1);
    var cells = [], cur = '', code = false;
    for (var k = 0; k < s.length; k++) {
      var ch = s.charAt(k);
      if (ch === '`') code = !code;
      if (ch === '\\' && s.charAt(k + 1) === '|') { cur += '|'; k++; continue; }
      if (ch === '|' && !code) { cells.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function alignments(sepLine) {
    return splitRow(sepLine).map(function (c) {
      var l = c.charAt(0) === ':', r = c.charAt(c.length - 1) === ':';
      return l && r ? 'center' : r ? 'right' : l ? 'left' : '';
    });
  }

  function renderTable(lines, opts) {
    var head = splitRow(lines[0]);
    var aligns = alignments(lines[1]);
    var cell = function (tag, text, idx) {
      var a = aligns[idx] ? ' style="text-align:' + aligns[idx] + '"' : '';
      return '<' + tag + a + '>' + inline(text, opts) + '</' + tag + '>';
    };
    var out = '<table><thead><tr>' + head.map(function (c, idx) { return cell('th', c, idx); }).join('') + '</tr></thead><tbody>';
    for (var r = 2; r < lines.length; r++) {
      var cells = splitRow(lines[r]);
      out += '<tr>' + head.map(function (_, idx) { return cell('td', cells[idx] || '', idx); }).join('') + '</tr>';
    }
    return out + '</tbody></table>';
  }

  // Parse a list starting at lines[i]. Nesting is decided by indentation: a deeper
  // indented item becomes a child of the previous item. Returns {html, next}.
  function parseList(lines, i, opts) {
    var baseIndent = indentOf(lines[i]);
    var ordered = RE.ordered.test(lines[i]);
    var tag = ordered ? 'ol' : 'ul';
    var items = [];
    var j = i;

    while (j < lines.length) {
      var line = lines[j];
      if (line.trim() === '') {
        // A blank line ends the list unless the next item continues it.
        var k = j + 1;
        while (k < lines.length && lines[k].trim() === '') k++;
        if (k < lines.length && indentOf(lines[k]) >= baseIndent && (RE.bullet.test(lines[k]) || RE.ordered.test(lines[k]))) { j = k; continue; }
        break;
      }
      var ind = indentOf(line);
      var m = ordered ? RE.ordered.exec(line) : RE.bullet.exec(line);
      var isItem = (ordered ? RE.ordered : RE.bullet).test(line);
      if (ind < baseIndent) break;
      if (ind === baseIndent && isItem && ((ordered && RE.ordered.test(line)) || (!ordered && RE.bullet.test(line)))) {
        items.push({ text: m[ordered ? 3 : 2], children: '' });
        j++;
        continue;
      }
      if (ind === baseIndent) break; // a different list type at the same level ends this one
      // Deeper line: continuation text or a nested list under the last item.
      var last = items[items.length - 1];
      if (!last) break;
      if (RE.bullet.test(line) || RE.ordered.test(line)) {
        var sub = parseList(lines, j, opts);
        last.children += sub.html;
        j = sub.next;
      } else {
        last.text += ' ' + line.trim();
        j++;
      }
    }

    var html = '<' + tag + '>' + items.map(function (it) {
      // Task item: "- [ ] text" or "- [x] text" in a bullet list. The sanitiser keeps class names,
      // so the checked state is a class and the box is drawn with CSS.
      var task = !ordered && /^\[( |x|X)\](?:\s+|$)/.exec(it.text);
      if (task) {
        var done = task[1] !== ' ';
        var body = it.text.slice(task[0].length);
        return '<li class="task-item' + (done ? ' task-done' : '') + '"><span class="task-box" aria-hidden="true"></span>' +
          inline(body, opts) + it.children + '</li>';
      }
      return '<li>' + inline(it.text, opts) + it.children + '</li>';
    }).join('') + '</' + tag + '>';
    return { html: html, next: j };
  }

  function parseBlocks(lines, opts) {
    var html = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var m;

      if ((m = RE.fence.exec(line))) {
        var fence = m[2], lang = m[3], code = [];
        i++;
        while (i < lines.length && lines[i].trim().indexOf(fence) !== 0) { code.push(lines[i]); i++; }
        i++; // closing fence
        html.push('<pre' + (lang ? ' data-lang="' + escapeHtml(lang) + '"' : '') + '>' + escapeHtml(code.join('\n')) + '</pre>');
        continue;
      }

      if ((m = RE.heading.exec(line))) {
        html.push('<h' + m[1].length + '>' + inline(m[2], opts) + '</h' + m[1].length + '>');
        i++; continue;
      }

      if (RE.hr.test(line)) { html.push('<hr>'); i++; continue; }

      if (RE.quote.test(line)) {
        var q = [];
        while (i < lines.length && RE.quote.test(lines[i])) { q.push(lines[i].replace(RE.quote, '')); i++; }
        html.push('<blockquote>' + parseBlocks(q, opts).join('') + '</blockquote>');
        continue;
      }

      if (isTableStart(lines, i) && RE.tableSep.test(lines[i + 1])) {
        var t = [lines[i], lines[i + 1]];
        i += 2;
        while (i < lines.length && lines[i].trim() !== '' && lines[i].indexOf('|') !== -1) { t.push(lines[i]); i++; }
        html.push(renderTable(t, opts));
        continue;
      }

      if (RE.bullet.test(line) || RE.ordered.test(line)) {
        var list = parseList(lines, i, opts);
        html.push(list.html);
        i = list.next;
        continue;
      }

      if (opts && opts.allowHtml && RE.htmlBlock.test(line)) {
        // Raw HTML block: keep lines until a blank line. The caller's sanitizer decides what survives.
        var h = [];
        while (i < lines.length && lines[i].trim() !== '') { h.push(lines[i]); i++; }
        html.push(h.join('\n'));
        continue;
      }

      if (line.trim() === '') { i++; continue; }

      // Paragraph: consecutive lines until a blank line or another block starts.
      var para = [];
      while (i < lines.length && lines[i].trim() !== '' &&
             !RE.fence.test(lines[i]) && !RE.heading.test(lines[i]) && !RE.quote.test(lines[i]) &&
             !RE.bullet.test(lines[i]) && !RE.ordered.test(lines[i]) && !RE.hr.test(lines[i])) {
        para.push(lines[i]); i++;
      }
      html.push('<p>' + inline(para.join(' '), opts) + '</p>');
    }
    return html;
  }

  /** Markdown -> HTML string. Options: allowHtml (default false). */
  function toHtml(md, opts) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    // Footnote definitions: "[^label]: text" lines. Their text is kept for the notes list; the lines are removed.
    var footnotes = { defs: {}, nums: {}, order: [] };
    var kept = [];
    lines.forEach(function (ln) {
      var d = /^\[\^([^\]\s]+)\]:\s*(.*)$/.exec(ln);
      if (d) footnotes.defs[d[1]] = d[2];
      else kept.push(ln);
    });
    var o = Object.assign({ allowHtml: false }, opts || {});
    o.footnotes = footnotes;
    var body = parseBlocks(kept, o).join('');
    if (!footnotes.order.length) return body;
    // Only definitions that are referenced appear, in the order of first reference.
    var notes = footnotes.order.map(function (label, idx) {
      var n = idx + 1;
      return '<li id="fn-' + n + '">' + inline(footnotes.defs[label], Object.assign({}, o, { footnotes: null })) +
        ' <a href="#fnref-' + n + '" class="fnback">&#8617;</a></li>';
    }).join('');
    return body + '<section class="footnotes"><hr><ol>' + notes + '</ol></section>';
  }

  // ----- HTML -> Markdown -----

  // Escape typed text so it comes back out as text. Markdown markers and the characters that
  // can open HTML or an entity get a backslash. Line-start markers (#, -, +, >, digits+.) are
  // escaped too, so a typed "# not a heading" stays a paragraph.
  function escapeMd(text) {
    var out = String(text).replace(/[\\`*_\[\]<>&~|]/g, '\\$&');
    out = out.replace(/^(\s*)([#>+-])(?=\s)/, '$1\\$2');
    out = out.replace(/^(\s*)(\d+)\.(?=\s)/, '$1$2\\.');
    return out;
  }


  // Nested lists are indented by four spaces per level, which both CommonMark and this parser accept.
  function listToMd(node, depth) {
    var ordered = node.nodeName === 'OL';
    var n = 0, out = [];
    Array.prototype.forEach.call(node.children, function (li) {
      if (li.nodeName !== 'LI') return;
      n++;
      var bullet = ordered ? n + '. ' : '- ';
      var pad = new Array(depth * 4 + 1).join(' ');
      var body = '', nested = '';
      Array.prototype.forEach.call(li.childNodes, function (c) {
        if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')) nested += listToMd(c, depth + 1);
        else body += blockOrInline(c, depth);
      });
      out.push(pad + bullet + body.replace(/\s+/g, ' ').trim() + '\n' + nested);
    });
    return out.join('');
  }

  function cellText(cell) {
    return Array.prototype.map.call(cell.childNodes, function (c) { return inlineMd(c); }).join('')
      .replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
  }

  function tableToMd(table) {
    var rows = Array.prototype.slice.call(table.rows);
    if (!rows.length) return '';
    var cols = Math.max.apply(null, rows.map(function (r) { return r.cells.length; }));
    var line = function (cells) {
      var out = [];
      for (var c = 0; c < cols; c++) out.push(cells[c] !== undefined ? cells[c] : '');
      return '| ' + out.join(' | ') + ' |';
    };
    var head = Array.prototype.map.call(rows[0].cells, cellText);
    // Column alignment comes from the header cell's text-align, written as : markers in the separator row.
    var sep = [];
    for (var c = 0; c < cols; c++) {
      var hc = rows[0].cells[c];
      var al = hc ? (hc.style.textAlign || hc.getAttribute('align') || '') : '';
      sep.push(al === 'center' ? ':---:' : al === 'right' ? '---:' : al === 'left' ? ':---' : '---');
    }
    var lines = [line(head), line(sep)];
    rows.slice(1).forEach(function (r) { lines.push(line(Array.prototype.map.call(r.cells, cellText))); });
    return '\n\n' + lines.join('\n') + '\n\n';
  }

  function inlineMd(node) {
    if (node.nodeType === 3) return escapeMd(node.textContent.replace(/\u200B/g, ''));
    if (node.nodeType !== 1) return '';
    var kids = function () { return Array.prototype.map.call(node.childNodes, inlineMd).join(''); };
    switch (node.nodeName) {
      case 'STRONG': case 'B': return '**' + kids() + '**';
      case 'EM': case 'I': return '*' + kids() + '*';
      case 'DEL': case 'S': case 'STRIKE': return '~~' + kids() + '~~';
      case 'CODE': return node.parentNode && node.parentNode.nodeName === 'PRE' ? node.textContent : '`' + node.textContent + '`';
      case 'A': return '[' + kids() + '](' + (node.getAttribute('href') || '') + ')';
      case 'IMG': return '![' + (node.getAttribute('alt') || '') + '](' + (node.getAttribute('src') || '') + ')';
      case 'BR': return '  \n';
      case 'SCRIPT': case 'STYLE': return '';
      default: return kids();
    }
  }

  // Block-level conversion. Unknown elements that hold block content are walked; unknown inline ones keep their text.
  function blockOrInline(node, depth) {
    if (node.nodeType === 3) return escapeMd(node.textContent.replace(/\u200B/g, ''));
    if (node.nodeType !== 1) return '';
    var tag = node.nodeName;
    var kids = function () { return Array.prototype.map.call(node.childNodes, function (c) { return blockOrInline(c, depth); }).join(''); };
    switch (tag) {
      case 'H1': case 'H2': case 'H3': case 'H4': case 'H5': case 'H6':
        return '\n\n' + new Array(+tag.charAt(1) + 1).join('#') + ' ' + kids().trim() + '\n\n';
      case 'P': return '\n\n' + Array.prototype.map.call(node.childNodes, inlineMd).join('').trim() + '\n\n';
      case 'DIV': return '\n\n' + kids().trim() + '\n\n';
      case 'PRE': return '\n\n```' + (node.getAttribute('data-lang') || '') + '\n' + node.textContent.replace(/\n$/, '') + '\n```\n\n';
      case 'HR': return '\n\n---\n\n';
      case 'BLOCKQUOTE':
        return '\n\n' + blockOrInline(node.cloneNode(true), depth).trim().split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      case 'UL': case 'OL': return '\n\n' + listToMd(node, 0) + '\n';
      case 'TABLE': return tableToMd(node);
      // A figure keeps its picture and puts the caption on its own, italic line; running the two
      // together would turn the caption into part of the image line on re-import.
      case 'FIGURE':
        var fig = '';
        Array.prototype.forEach.call(node.childNodes, function (c) {
          if (c.nodeType !== 1) return;
          if (c.nodeName === 'FIGCAPTION') fig += '\n\n*' + inlineMd(c).trim() + '*';
          else fig += '\n\n' + inlineMd(c);
        });
        return fig + '\n\n';
      case 'SCRIPT': case 'STYLE': return '';
      default: return inlineMd(node);
    }
  }

  /** HTML -> Markdown string. Pass the editable root. */
  function toMarkdown(root) {
    var out = Array.prototype.map.call(root.childNodes, function (c) { return blockOrInline(c, 0); }).join('');
    return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  return { toHtml: toHtml, toMarkdown: toMarkdown, inline: inline, escapeHtml: escapeHtml };
});


/* ===== plugins/spreadsheet-paste/aurora-spreadsheet-paste.js ===== */
/* Plugin: paste from spreadsheets. When you copy cells from Microsoft Excel, LibreOffice
 * Calc, Google Sheets or Apple Numbers and paste into the editor, the grid is inserted as a
 * real table: rows, columns, merged cells (colspan/rowspan), column widths and cell
 * alignment are kept. Office styling classes, cell-only attributes and inline sheet
 * formatting are dropped, so the table looks like the rest of the document.
 *
 * It runs before the word-processor paste plugin, so a spreadsheet is never sent to the
 * Word/Docs options dialog. Content that is not a spreadsheet is left to the other plugins.
 *
 * Options:
 *   enabled:   true     set false to leave spreadsheet paste to the default handling
 *   keepWidths: true    keep the column widths the sheet used
 *   headerRow: true     make the first row header cells (th) when it looks like a heading row
 *
 * Public API (editor.getPlugin('spreadsheet-paste')):
 *   enabled(), setEnabled(on)
 *   detect(html)        returns the source app name ('Microsoft Excel', 'LibreOffice Calc',
 *                       'Google Sheets', 'Apple Numbers') or null
 *   convert(html)       returns the cleaned table HTML, or '' if the input is not a grid
 *
 * The clipboard is read as data only: cell text is copied with text nodes, never run as HTML,
 * and the result passes through the editor's sanitiser before it is inserted.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { spreadsheetPaste: 'Spreadsheet paste', spreadsheetOn: 'Spreadsheet paste is on', spreadsheetOff: 'Spreadsheet paste is off' },
    de: { spreadsheetPaste: 'Tabellenkalkulation einfügen', spreadsheetOn: 'Einfügen aus Tabellen ist an', spreadsheetOff: 'Einfügen aus Tabellen ist aus' }
  };

  /** Which spreadsheet produced the clipboard HTML, from the markers each one writes. */
  function detect(html) {
    var h = String(html || '');
    if (/urn:schemas-microsoft-com:office:excel|ProgId content="?Excel\.Sheet|x:str|x:num|x:fmla/i.test(h)) return 'Microsoft Excel';
    if (/<meta[^>]+generator[^>]+LibreOffice[^>]*>/i.test(h) && /<table[\s>]/i.test(h) && /<col\b/i.test(h) && !/<!--\s*StartFragment/i.test(h) && !/sdfootnote|sdfield|mso-/i.test(h)) return 'LibreOffice Calc';
    if (/<google-sheets-html-origin/i.test(h) || /docs-internal-guid/i.test(h) && /<google-sheets/i.test(h)) return 'Google Sheets';
    if (/<meta[^>]+Numbers|apple-numbers|numbers-clipboard/i.test(h)) return 'Apple Numbers';
    return null;
  }

  /** Attributes a cell or table may keep. Everything else from the sheet is dropped. */
  var KEEP_CELL = { colspan: 1, rowspan: 1 };
  var KEEP_STYLE = ['text-align', 'font-weight', 'font-style', 'color', 'background-color', 'width', 'vertical-align', 'border'];

  function cleanStyle(style) {
    var out = [];
    String(style || '').split(';').forEach(function (decl) {
      var i = decl.indexOf(':');
      if (i < 0) return;
      var prop = decl.slice(0, i).trim().toLowerCase();
      var val = decl.slice(i + 1).trim();
      if (KEEP_STYLE.indexOf(prop) < 0) return;
      if (/url\(|expression|javascript:/i.test(val)) return;
      if (prop === 'text-align' && !/^(left|right|center|justify|start|end)$/i.test(val)) return;
      out.push(prop + ': ' + val);
    });
    return out.join('; ');
  }

  /** Reads a spreadsheet's grid into plain data, so nothing from the sheet runs as markup. */
  function readGrid(html) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, String(html || '').replace(/<!--[\s\S]*?-->/g, ''));
    var table = tpl.content.querySelector('table');
    if (!table) return null;
    var colWidths = Array.prototype.map.call(table.querySelectorAll('col'), function (c) {
      var w = c.getAttribute('width') || (c.style && c.style.width) || '';
      return w;
    });
    var rows = [];
    Array.prototype.forEach.call(table.querySelectorAll('tr'), function (tr) {
      var cells = [];
      Array.prototype.forEach.call(tr.children, function (c) {
        var tag = c.tagName.toLowerCase();
        if (tag !== 'td' && tag !== 'th') return;
        var st = cleanStyle(c.getAttribute('style'));
        // Alignment can sit on the cell or on its inner paragraph (LibreOffice writes it there).
        var align = '';
        var holders = [c].concat(Array.prototype.slice.call(c.querySelectorAll('p,div,span')));
        for (var h = 0; h < holders.length && !align; h++) {
          var el = holders[h];
          align = (el.getAttribute('align') || '').toLowerCase();
          if (!align) {
            var m = /text-align:\s*(\w+)/i.exec(el.getAttribute('style') || '');
            if (m) align = m[1].toLowerCase();
          }
        }
        cells.push({
          text: (c.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+$/, ''),
          colspan: parseInt(c.getAttribute('colspan'), 10) || 1,
          rowspan: parseInt(c.getAttribute('rowspan'), 10) || 1,
          align: /^(left|right|center|justify)$/.test(align) ? align : '',
          style: st,
          th: tag === 'th'
        });
      });
      if (cells.length) rows.push(cells);
    });
    return rows.length ? { rows: rows, colWidths: colWidths } : null;
  }

  function convert(html, opts) {
    var grid = readGrid(html);
    if (!grid) return '';
    var keepWidths = !opts || opts.keepWidths !== false;
    var headerRow = !opts || opts.headerRow !== false;

    var out = ['<table>'];
    if (keepWidths && grid.colWidths.length) {
      out.push('<colgroup>');
      grid.colWidths.forEach(function (w) {
        var px = /^\d+(\.\d+)?$/.test(w) ? w + 'px' : (/^\d+(\.\d+)?(px|pt|%|em)$/.test(w) ? w : '');
        out.push(px ? '<col style="width: ' + px + '">' : '<col>');
      });
      out.push('</colgroup>');
    }
    grid.rows.forEach(function (cells, r) {
      out.push('<tr>');
      cells.forEach(function (c) {
        var tag = (headerRow && r === 0) || c.th ? 'th' : 'td';
        var attrs = '';
        if (c.colspan > 1) attrs += ' colspan="' + c.colspan + '"';
        if (c.rowspan > 1) attrs += ' rowspan="' + c.rowspan + '"';
        var style = c.style;
        if (c.align) style = (style ? style + '; ' : '') + 'text-align: ' + c.align;
        if (style) attrs += ' style="' + escAttr(style) + '"';
        out.push('<' + tag + attrs + '>' + escText(c.text) + '</' + tag + '>');
      });
      out.push('</tr>');
    });
    out.push('</table>');
    return out.join('');
  }

  function escText(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return escText(s).replace(/"/g, '&quot;');
  }

  AuroraDocs.registerPlugin({
    name: 'spreadsheet-paste',
    displayName: 'Spreadsheet paste',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: true, keepWidths: true, headerRow: true }, opts || {});
      var on = !!cfg.enabled;

      ed.addPasteHandler(function (ctx) {
        if (!on || ctx.plain) return false;
        var html = ctx.html || '';
        if (!detect(html)) return false;
        var table = convert(html, cfg);
        if (!table) return false;
        ed.insertHTML(ed.sanitize(table));
        ctx.handled = true;
        return true;
      });

      return {
        enabled: function () { return on; },
        setEnabled: function (v) { on = !!v; return this; },
        detect: detect,
        convert: function (html) { return convert(html, cfg); }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/office-paste/aurora-office-paste.js ===== */
/* Plugin: paste from Word, Google Docs, LibreOffice and OpenOffice.
 * On paste of Office HTML, a modal lets the user choose what to keep (headings,
 * lists, tables, inline styles, links, images) and how images are imported:
 * as data URIs (embedded) or kept as references to the original sources.
 * Output is plain HTML5 that then goes through the sanitiser.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { officeTitle: 'Paste from Office', officeDetected: 'Detected {app} content',
      officeOpts: 'Conversion options', keepHeadings: 'Headings', keepLists: 'Lists',
      keepTables: 'Tables', keepStyles: 'Inline styles (bold, colour, size)', keepLinks: 'Links',
      keepImages: 'Images', imgMode: 'Image import', imgData: 'Embed as data URI',
      imgRef: 'Keep as references (external URL / file path)', imgSkip: 'Skip images',
      stripFonts: 'Remove font-family declarations', previewLabel: 'Preview',
      pasteConverted: 'Pasted and converted', pasteNothing: 'Nothing to paste' },
    de: {
      officeTitle: 'Aus Office einfügen',
      officeDetected: 'Inhalt aus {app} erkannt',
      officeOpts: 'Konvertierungsoptionen',
      keepHeadings: 'Überschriften',
      keepLists: 'Listen',
      keepTables: 'Tabellen',
      keepStyles: 'Inline-Formate (fett, Farbe, Größe)',
      keepLinks: 'Links',
      keepImages: 'Bilder',
      imgMode: 'Bildimport',
      imgData: 'Als Data-URI einbetten',
      imgRef: 'Als Verweise behalten (externe URL / Dateipfad)',
      imgSkip: 'Bilder überspringen',
      stripFonts: 'Schriftfamilien-Angaben entfernen',
      previewLabel: 'Vorschau',
      pasteConverted: 'Eingefügt und konvertiert',
      pasteNothing: 'Nichts zum Einfügen'
    }
  };

  function detectApp(html) {
    if (/urn:schemas-microsoft-com:office:word|ProgId content="Word\.Document"|class="?Mso/i.test(html)) return 'Microsoft Word';
    if (/docs-internal-guid|id="docs-internal-guid/i.test(html)) return 'Google Docs';
    if (/LibreOffice|OpenOffice|sdfootnote|sdfield/i.test(html)) return 'LibreOffice/OpenOffice';
    return null;
  }

  function convert(html, o) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '').replace(/<\?xml[\s\S]*?\?>/gi, ''));
    var root = tpl.content;

    // Drop office-only nodes.
    root.querySelectorAll('style,meta,link,xml,o\\:p,script,title').forEach(function (n) { n.remove(); });
    root.querySelectorAll('*').forEach(function (el) {
      var nn = el.nodeName.toLowerCase();
      if (/^(o|v|w|m):/.test(nn)) { el.remove(); return; }
    });

    // Map Office styles to semantic tags.
    root.querySelectorAll('p,span,div').forEach(function (el) {
      var cls = el.getAttribute('class') || '';
      var style = el.getAttribute('style') || '';
      if (o.headings) {
        var h = /mso-style-name:\s*"?Heading\s*([1-6])/i.exec(style) || /MsoHeading([1-6])|Heading([1-6])/i.exec(cls);
        var lvl = h && (h[1] || h[2]);
        if (h && el.nodeName === 'P') {
          var hn = document.createElement('h' + lvl);
          while (el.firstChild) hn.appendChild(el.firstChild);
          el.parentNode.replaceChild(hn, el);
          return;
        }
      }
      if (el.nodeName === 'SPAN' && !o.styles) { unwrapEl(el); return; }
    });

    // Lists: Word uses <p class=MsoListParagraph> with a bullet; convert those to lists.
    if (o.lists) {
      root.querySelectorAll('p.MsoListParagraph, p[style*="mso-list"]').forEach(function (p) {
        var li = document.createElement('li');
        while (p.firstChild) li.appendChild(p.firstChild);
        var ul = p.previousElementSibling && p.previousElementSibling.nodeName === 'UL' ? p.previousElementSibling : null;
        if (!ul) { ul = document.createElement('ul'); p.parentNode.insertBefore(ul, p); }
        ul.appendChild(li);
        p.remove();
      });
      root.querySelectorAll('ul > li').forEach(function (li) { /* keep */ });
    } else {
      root.querySelectorAll('ul,ol,li').forEach(function (el) { unwrapEl(el); });
    }

    // Tables: flatten spans to real attributes, drop Office table styling.
    if (!o.tables) {
      root.querySelectorAll('table').forEach(function (t) {
        var wrap = document.createElement('div');
        t.parentNode.insertBefore(wrap, t);
        Array.prototype.slice.call(t.querySelectorAll('tr')).forEach(function (tr) {
          var p = document.createElement('p');
          Array.prototype.slice.call(tr.querySelectorAll('td,th')).forEach(function (c) {
            p.appendChild(document.createTextNode(c.textContent.trim() + '  '));
          });
          wrap.appendChild(p);
        });
        t.remove();
      });
    }

    // Images.
    var imgs = root.querySelectorAll('img');
    imgs.forEach(function (img) {
      if (!o.images || o.imageMode === 'skip') { img.remove(); return; }
      var src = img.getAttribute('src') || '';
      if (o.imageMode === 'reference') {
        // keep as reference: leave src as is (external URL or file:// path converted to a relative name)
        if (/^file:/i.test(src)) img.setAttribute('src', src.replace(/^file:\/\/\/?/, '').split('/').pop());
      }
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.removeAttribute('style');
      img.removeAttribute('class');
      img.setAttribute('loading', 'lazy');
    });

    // Office inline styles: keep only colour/bold/italic/size if chosen.
    root.querySelectorAll('[style]').forEach(function (el) {
      var keep = [];
      (el.getAttribute('style') || '').split(';').forEach(function (d) {
        var p = d.split(':');
        if (p.length < 2) return;
        var prop = p[0].trim().toLowerCase(), val = p.slice(1).join(':').trim();
        if (prop === 'font-weight' && /bold|700|800|900/i.test(val) && o.styles) keep.push(['font-weight', val]);
        if (prop === 'font-style' && /italic/i.test(val) && o.styles) keep.push(['font-style', val]);
        if (prop === 'color' && o.styles && !/^#?(000000|auto)$/i.test(val)) keep.push(['color', val]);
        if (prop === 'text-align' && o.styles) keep.push(['text-align', val]);
        if (prop === 'text-decoration' && /underline/i.test(val) && o.styles) keep.push(['text-decoration', 'underline']);
        if (prop === 'font-family' && o.styles && !o.stripFonts) keep.push(['font-family', val.replace(/"/g, "'")]);
        if (prop === 'font-size' && o.styles) keep.push(['font-size', val]);
      });
      el.removeAttribute('style');
      el.removeAttribute('class');
      if (keep.length) el.setAttribute('style', keep.map(function (k) { return k[0] + ': ' + k[1]; }).join('; '));
    });

    // Links: keep if chosen, else text only.
    if (!o.links) {
      root.querySelectorAll('a').forEach(function (a) { unwrapEl(a); });
    }

    // Office class names (MsoNormal, MsoListParagraph, Mso*) carry no meaning in HTML5: drop them.
    root.querySelectorAll('[class]').forEach(function (el) {
      var keep = (el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
        return c && !/^Mso/i.test(c);
      });
      if (keep.length) el.setAttribute('class', keep.join(' ')); else el.removeAttribute('class');
    });

    // Word bookmarks and page markers.
    root.querySelectorAll('a[name],a[id]').forEach(function (a) { if (!a.getAttribute('href')) unwrapEl(a); });
    root.querySelectorAll('span:empty,font').forEach(function (el) { unwrapEl(el); });

    // Empty paragraphs from Word are kept as line breaks; collapse runs of them.
    root.querySelectorAll('p').forEach(function (p) {
      if (!p.textContent.replace(/\u00a0/g, ' ').trim() && !p.querySelector('img,table,br')) AuroraDocs.setHTML(p, '<br>');
    });

    var out = document.createElement('div');
    out.appendChild(root);
    return out.innerHTML;
  }

  function unwrapEl(el) {
    var p = el.parentNode;
    if (!p) return;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  var plugin = {
    name: 'office-paste',
    displayName: 'Office paste',
    strings: strings,
    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var defaults = { headings: true, lists: true, tables: true, styles: true, links: true, images: true,
        imageMode: 'data', stripFonts: false, threshold: 20000 };
      var cfg = Object.assign({}, defaults, opts || {});

      ed.addPasteHandler(function (ctx) {
        if (ctx.plain) return false;
        var html = ctx.html || '';
        var app = detectApp(html);
        if (!app) return false;
        var edit = Object.assign({}, cfg);
        openOptions(ed, html, app, edit);
        ctx.handled = true;
        return true;
      });

      // The modal's content is built per paste from the pending HTML (stored in opts.payload).
      ed.registerModal('office', function (api, opts) {
        buildOptions(ed, api, opts.payload.html, opts.payload.app, opts.payload.edit);
      });

      function openOptions(ed, html, app, o) {
        ed.openModal('office', { title: 'officeTitle', payload: { html: html, app: app, edit: o } });
      }

      function buildOptions(ed, dlgApi, html, app, o) {
        var body = dlgApi.body;
        var h = document.createElement('p');
        h.textContent = t('officeDetected', { app: app });
        body.appendChild(h);
        var state = Object.assign({}, o);
        var controls = {};

        function box(key, label) {
          var c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!state[key];
          c.addEventListener('change', function () { state[key] = c.checked; refresh(); });
          var l = document.createElement('label'); l.className = 'aurora-field-check';
          l.appendChild(c); l.appendChild(document.createTextNode(t(label)));
          controls[key] = c;
          body.appendChild(l);
        }
        box('headings', 'keepHeadings');
        box('lists', 'keepLists');
        box('tables', 'keepTables');
        box('styles', 'keepStyles');
        box('links', 'keepLinks');
        box('images', 'keepImages');
        box('stripFonts', 'stripFonts');

        var modeWrap = document.createElement('div');
        modeWrap.className = 'aurora-field';
        var modeLabel = document.createElement('label'); modeLabel.textContent = t('imgMode');
        var mode = document.createElement('select');
        mode.id = 'aurora-office-mode-' + Math.random().toString(36).slice(2, 8);
        modeLabel.htmlFor = mode.id;
        [['data', 'imgData'], ['reference', 'imgRef'], ['skip', 'imgSkip']].forEach(function (pair) {
          var opt = document.createElement('option'); opt.value = pair[0]; opt.textContent = t(pair[1]);
          mode.appendChild(opt);
        });
        mode.value = state.imageMode;
        mode.addEventListener('change', function () { state.imageMode = mode.value; refresh(); });
        modeWrap.appendChild(modeLabel); modeWrap.appendChild(mode);
        body.appendChild(modeWrap);

        var preview = document.createElement('div');
        preview.className = 'aurora-editable';
        preview.style.maxHeight = '200px';
        preview.style.overflow = 'auto';
        preview.style.border = '1px solid currentColor';
        preview.style.borderRadius = '4px';
        preview.style.padding = '8px';
        body.appendChild(preview);

        function refresh() {
          AuroraDocs.setHTML(preview, ed.sanitize(convert(html, state)));
        }
        refresh();

        var insertBtn = document.createElement('button');
        insertBtn.type = 'button'; insertBtn.className = 'aurora-primary';
        insertBtn.textContent = t('insert');
        insertBtn.addEventListener('click', function () {
          var finish = function () {
            ed._restoreRange();
            ed.insertHTML(preview.innerHTML);
            ed.notify(t('pasteConverted'), 'ok');
            dlgApi.close();
          };
          if (state.imageMode === 'data') embedImages(preview, finish, state.threshold); else finish();
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = t('cancel');
        cancel.addEventListener('click', dlgApi.close);
        dlgApi.foot.appendChild(cancel);
        dlgApi.foot.appendChild(insertBtn);
      }

      // Converts <img src="file:..."> or blob: URLs to data URIs when the image mode is 'data'.
      function embedImages(container, done, threshold) {
        var limit = typeof threshold === 'number' ? threshold : cfg.threshold;
        var imgs = container.querySelectorAll('img[src]');
        var pending = imgs.length;
        if (!pending) return done();
        Array.prototype.forEach.call(imgs, function (img) {
          var src = img.getAttribute('src');
          if (/^data:/i.test(src)) { if (--pending === 0) done(); return; }
          fetch(src).then(function (r) { return r.blob(); }).then(function (blob) {
            // Images over the threshold stay as references, so one large paste cannot bloat the document.
            if (limit > 0 && blob.size > limit) return null;
            return new Promise(function (resolve) {
              var fr = new FileReader();
              fr.onload = function () { resolve(fr.result); };
              fr.readAsDataURL(blob);
            });
          }).then(function (uri) {
            if (uri) img.setAttribute('src', uri);
          }).catch(function () {
            // Unreachable image: drop it and tell the user.
            img.remove();
          }).then(function () { if (--pending === 0) done(); });
        });
      }

      return { convert: function (html, o2) { return convert(html, Object.assign({}, cfg, o2 || {})); } };
    }
  };

  AuroraDocs.registerPlugin(plugin);
  AuroraDocs.officeConvert = convert;
})(window.AuroraDocs);


/* ===== plugins/class-menu/aurora-class-menu.js ===== */
/* Plugin: context menu entry to change the class of the selected block (or the element
 * under the pointer) from an option list.
 * Options: {classes: [{label:'Note', value:'note'}, ...], removeLabel: 'No class'}
 * Also reads the list from ed.options.classes when none is given here.
 */
(function (AuroraDocs) {
  'use strict';
  var strings = { en: { classMenu: 'Set class', noClass: 'No class', classTitle: 'Class' },
    de: {
      classMenu: 'Klasse festlegen',
      noClass: 'Keine Klasse',
      classTitle: 'Klasse'
    } };

  AuroraDocs.registerPlugin({
    name: 'class-menu',
    displayName: 'Class menu',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ classes: null }, opts || {});
      var list = cfg.classes || ed.options.classes || [];
      list = list.map(function (c) {
        return typeof c === 'string' ? { label: c, value: c } : c;
      });

      ed.addContextMenuHook(function (target) {
        var el = target && target.nodeType === 1 ? target : target && target.parentNode;
        // Images, links, media and table cells are not text blocks. Check the clicked element
        // itself first: its paragraph would otherwise be found by closest() and offered classes.
        if (!el || !el.closest || el.closest('img,video,audio,a,td,th')) return [];
        var block = el.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,figure');
        if (!block || !ed.editable.contains(block) || block === ed.editable) return [];
        var current = (block.getAttribute('class') || '').split(/\s+/).filter(Boolean);
        var items = [{ title: 'classMenu' }];
        list.forEach(function (c) {
          var has = current.indexOf(c.value) >= 0;
          items.push({ label: (has ? '✓ ' : '') + c.label, run: function () {
            var cls = current.slice();
            if (has) cls = cls.filter(function (x) { return x !== c.value; });
            else cls.push(c.value);
            if (cls.length) block.setAttribute('class', cls.join(' ')); else block.removeAttribute('class');
            ed.afterEdit();
          } });
        });
        items.push({ label: ed.t('noClass') || 'No class', run: function () {
          block.removeAttribute('class');
          ed.afterEdit();
        } });
        return items;
      });
      return { classes: list };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/mention/aurora-mention.js ===== */
/* Plugin: @mention. Typing "@" opens a list of names from an option list.
 * Picking one inserts <span class="aurora-mention" data-mention="id">@Name</span>.
 * Options: {users: [{id, name, url?}], trigger: '@', max: 8, onMention(item),
 *   endpoint: null, minChars: 1}
 *
 * With endpoint set (for example 'api/people.php'), each query is sent as GET ?q=<text>, and the
 * response must be a JSON array of {id, name}. Results are validated (a name and an id are
 * required, lengths are limited) and shown as plain text, so a bad entry cannot insert markup.
 * Requests wait 200 ms after typing stops, and an older reply never overwrites a newer one.
 */
(function (AuroraDocs) {
  'use strict';
  var strings = { en: { mentionHint: 'Mention someone', noMention: 'No matches', mentionLabel: 'Mention suggestions' },
    de: {
      mentionHint: 'Person erwähnen',
      noMention: 'Keine Treffer',
      mentionLabel: 'Erwähnungsvorschläge'
    } };

  AuroraDocs.registerPlugin({
    name: 'mention',
    displayName: 'Mentions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ users: [], trigger: '@', max: 8, onMention: null, endpoint: null, minChars: 1 }, opts || {});
      var popup = null, active = 0, items = [], query = '', anchorRange = null;

      function close() {
        ed._detachInlinePopup(popup);
        popup = null; anchorRange = null; items = [];
      }

      function filter(q) {
        q = q.toLowerCase();
        return cfg.users.filter(function (u) { return u.name.toLowerCase().indexOf(q) >= 0; }).slice(0, cfg.max);
      }

      /** Keeps only well-formed people from a server reply. Anything else is dropped. */
      function validPerson(u) {
        if (!u || typeof u !== 'object') return null;
        var name = typeof u.name === 'string' ? u.name.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
        if (!name) return null;
        if (u.id === undefined || u.id === null || String(u.id) === '' || String(u.id).length > 64) return null;
        return { id: String(u.id), name: name };
      }

      /** Asks the server for matches. Resolves to a list, which is empty on any failure. */
      function searchServer(q) {
        var url = cfg.endpoint + (cfg.endpoint.indexOf('?') < 0 ? '?' : '&') + 'q=' + encodeURIComponent(q);
        return fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) { return (Array.isArray(list) ? list : []).map(validPerson).filter(Boolean).slice(0, cfg.max); })
          .catch(function () { return []; });
      }

      function render() {
        if (!popup) {
          popup = document.createElement('div');
          popup.className = 'aurora-popover aurora-mention-list';
          popup.setAttribute('role', 'listbox');
          popup.setAttribute('aria-label', ed.t('mentionLabel'));
          // On the page body, fixed, so the editor's overflow cannot clip it.
          ed._attachInlinePopup(popup);
        }
        popup.textContent = '';
        if (!items.length) {
          popup.appendChild(Object.assign(document.createElement('div'), { className: 'aurora-cm-title', textContent: ed.t('noMention') }));
          return;
        }
        items.forEach(function (u, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'aurora-popover-item';
          b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', i === active ? 'true' : 'false');
          b.textContent = u.name;
          b.addEventListener('mousedown', function (e) { e.preventDefault(); insert(u); });
          popup.appendChild(b);
        });
        positionPopup();
      }

      function positionPopup() {
        var r = anchorRange && anchorRange.getBoundingClientRect ? anchorRange.getBoundingClientRect() : null;
        if (!r || !popup) return;
        ed._placeAtCaret(popup, r);
      }

      // Finds the trigger and the typed query before the caret, within the current text node.
      function currentQuery() {
        var sel = ed._currentRange();
        if (!sel || !sel.collapsed) return null;
        var node = sel.startContainer;
        if (node.nodeType !== 3) return null;
        var before = node.data.slice(0, sel.startOffset);
        var idx = before.lastIndexOf(cfg.trigger);
        if (idx < 0) return null;
        var q = before.slice(idx + cfg.trigger.length);
        if (/\s/.test(q)) return null;
        if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
        return { node: node, start: idx, end: sel.startOffset, query: q };
      }

      // Escape cancels the mention: the typed trigger and its query are removed, so the text is clean and a
      // following / can open the slash menu (it needs whitespace or a line start before it).
      function cancelTrigger() {
        var q = currentQuery();
        if (q) {
          var range = document.createRange();
          range.setStart(q.node, q.start);
          range.setEnd(q.node, q.end);
          range.deleteContents();
          var r = document.createRange();
          r.setStart(q.node, q.start); r.collapse(true);
          ed._setSelectionRange(r);
          ed.afterEdit();
        }
        close();
      }

      function insert(u) {
        var q = currentQuery();
        if (!q) return;
        var range = document.createRange();
        range.setStart(q.node, q.start);
        range.setEnd(q.node, q.end);
        range.deleteContents();
        var span = document.createElement('span');
        span.className = 'aurora-mention';
        span.setAttribute('data-mention', String(u.id));
        span.setAttribute('contenteditable', 'false');
        span.textContent = cfg.trigger + u.name;
        range.insertNode(span);
        var sp = document.createTextNode('\u00A0');
        span.parentNode.insertBefore(sp, span.nextSibling);
        var r2 = document.createRange();
        r2.setStart(sp, 1); r2.collapse(true);
        ed._setSelectionRange(r2);
        close();
        ed.afterEdit();
        if (typeof cfg.onMention === 'function') cfg.onMention.call(ed, u);
        ed.emit('mention', u);
      }

      var timer = null, latest = 0;

      function showFor(q, list) {
        items = list;
        active = Math.min(active, Math.max(0, items.length - 1));
        var rng = document.createRange();
        rng.setStart(q.node, q.start); rng.setEnd(q.node, q.end);
        anchorRange = rng;
        render();
      }

      ed.on('change', function () {
        var q = currentQuery();
        if (!q) { close(); clearTimeout(timer); return; }
        query = q.query;
        if (!cfg.endpoint) { showFor(q, filter(query)); return; }
        // Server mode: wait for typing to pause, then ask. An older reply is ignored.
        clearTimeout(timer);
        if (query.length < cfg.minChars) { close(); return; }
        timer = setTimeout(function () {
          var mine = ++latest;
          searchServer(query).then(function (list) {
            if (mine !== latest) return;
            var now = currentQuery();
            if (!now || now.query !== query) return;
            showFor(now, list);
          });
        }, 200);
      });

      ed.editable.addEventListener('keydown', function (e) {
        if (!popup || !items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insert(items[active]); }
        else if (e.key === 'Escape') { e.preventDefault(); cancelTrigger(); }
      });
      ed.on('blur', close);
      ed.addContextMenuHook(function () { return []; });

      return {
        users: cfg.users,
        setUsers: function (u) { cfg.users = u; },
        close: close
      };
    },
    destroy: function () {}
  });
})(window.AuroraDocs);


/* ===== plugins/templates/aurora-templates.js ===== */
/* Templates plugin for AuroraDocs.
 *
 * Adds a toolbar button that opens a picker of HTML templates. Each template is shown as
 * a thumbnail. Choosing one switches the same dialog to a form with one field per
 * {{placeholder}} in the template. The filled template is inserted at the caret.
 *
 * Templates are listed in plugins/templates/content/index.json:
 *   [ { "id": "invoice", "name": "Invoice", "thumb": "invoice.svg", "file": "invoice.html" } ]
 *
 * Options:
 *   index:   URL of the template index (default 'plugins/templates/content/index.json')
 *   base:    folder the index's relative paths are resolved against (default: the index's folder)
 *   templates: an inline array in the same shape, used instead of fetching the index
 *
 * Placeholders are written {{name}}. Each unique name gets one field. Values are
 * HTML-escaped when filled, and the result is sanitised by insertHTML.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      templatesBtn: 'Templates', templatesTitle: 'Insert template', templatesFill: 'Fill in template',
      templatesEmpty: 'No templates are available.', templatesLoadError: 'Could not load the template list.',
      templatesFileError: 'Could not load this template.', templatesBack: 'Back',
      templatesNoPlaceholders: 'This template has no fields. It will be inserted as it is.',
      templatesInsert: 'Insert', templatesInserted: 'Template inserted',
      templatesActionLabel: 'When inserting', templatesModeInsert: 'Insert at the cursor', templatesModeReplace: 'Replace the whole document'
    },
    de: {
      templatesBtn: 'Vorlagen',
      templatesTitle: 'Vorlage einfügen',
      templatesFill: 'Vorlage ausfüllen',
      templatesEmpty: 'Keine Vorlagen verfügbar.',
      templatesLoadError: 'Die Vorlagenliste konnte nicht geladen werden.',
      templatesFileError: 'Diese Vorlage konnte nicht geladen werden.',
      templatesBack: 'Zurück',
      templatesNoPlaceholders: 'Diese Vorlage hat keine Felder. Sie wird unverändert eingefügt.',
      templatesInsert: 'Einfügen',
      templatesInserted: 'Vorlage eingefügt', templatesActionLabel: 'Beim Einfügen', templatesModeInsert: 'An der Schreibmarke einfügen', templatesModeReplace: 'Gesamtes Dokument ersetzen',
      fieldLabel_invoice_number: 'Rechnungsnummer',
      fieldLabel_customer_name: 'Kundenname',
      fieldLabel_customer_address: 'Kundenadresse',
      fieldLabel_item: 'Position',
      fieldLabel_amount: 'Betrag',
      fieldLabel_due_date: 'Fälligkeitsdatum',
      fieldLabel_date: 'Datum',
      fieldLabel_date_time: 'Datum und Uhrzeit',
      fieldLabel_sender_name: 'Absendername',
      fieldLabel_recipient_name: 'Empfängername',
      fieldLabel_subject: 'Betreff',
      fieldLabel_meeting_title: 'Besprechungstitel',
      fieldLabel_attendees: 'Teilnehmende',
      fieldLabel_decision: 'Entscheidung',
      fieldLabel_action: 'Maßnahme',
      fieldLabel_action_owner: 'Verantwortliche Person'
    }
  };

  // A placeholder is {{name}} with a name of letters, digits, underscores, hyphens or dots.
  var PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g;

  function escapeHTML(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** The unique placeholder names in a template, in the order they first appear. */
  function placeholdersOf(html) {
    var seen = Object.create(null), names = [], m;
    PLACEHOLDER.lastIndex = 0;
    while ((m = PLACEHOLDER.exec(html)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); }
    }
    return names;
  }

  /** Replaces each {{name}} with the escaped value for that name. Unknown names become ''. */
  function fill(html, values) {
    PLACEHOLDER.lastIndex = 0;
    return html.replace(PLACEHOLDER, function (_, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? escapeHTML(values[name]) : '';
    });
  }

  function resolveUrl(base, path) {
    if (/^(https?:|\/|data:)/i.test(path)) return path;
    return base.replace(/[^\/]*$/, '') + path;
  }

  AuroraDocs.registerPlugin({
    name: 'templates',
    displayName: 'Templates',
    strings: strings,

    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var cfg = Object.assign({ index: 'plugins/templates/content/index.json', base: null, templates: null, mode: 'insert' }, opts || {});
      if (cfg.mode !== 'insert' && cfg.mode !== 'replace') {
        throw new Error('templates.mode must be "insert" or "replace"');
      }
      var indexUrl = cfg.index;
      var templates = null;   // loaded list
      var loading = null;     // the in-flight load, so the list is fetched once

      /** Loads the template list once, from an inline array or the index file. */
      function loadTemplates() {
        if (templates) return Promise.resolve(templates);
        if (loading) return loading;
        if (Array.isArray(cfg.templates)) {
          templates = cfg.templates.slice();
          return Promise.resolve(templates);
        }
        loading = fetch(indexUrl, { credentials: 'same-origin' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) {
            if (!Array.isArray(list)) throw new Error('index is not a list');
            var base = cfg.base || indexUrl;
            templates = list.filter(function (x) { return x && x.file && x.name; }).map(function (x) {
              return { id: x.id || x.name, name: x.name, thumb: x.thumb ? resolveUrl(base, x.thumb) : '',
                       file: resolveUrl(base, x.file) };
            });
            return templates;
          })
          .catch(function (e) { loading = null; throw e; });
        return loading;
      }

      /** Fetches one template's HTML. */
      function loadFile(tpl) {
        return fetch(tpl.file, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        });
      }

      ed.addCommand({
        name: 'templates', label: 'templatesBtn', group: 'plugin',
        run: function (editor) { editor.openModal('templates', { title: 'templatesTitle' }); }
      });

      // Modal: a thumbnail picker first, then a form for the chosen template's placeholders.
      ed.registerModal('templates', function (api) {
        var body = api.body, foot = api.foot, editor = api.editor;
        var status = make('p', { class: 'aurora-tpl-status', role: 'status' });
        var grid = make('div', { class: 'aurora-tpl-grid' });
        var form = make('div', { class: 'aurora-tpl-form', hidden: 'hidden' });
        body.appendChild(status);
        body.appendChild(grid);
        body.appendChild(form);

        var back = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesBack') });
        back.hidden = true;
        var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t('cancel') });
        var primary = make('button', { type: 'button', class: 'aurora-primary', text: t('templatesInsert') });
        primary.hidden = true;
        cancel.addEventListener('click', api.close);
        back.addEventListener('click', showPicker);
        primary.addEventListener('click', insertFilled);
        foot.appendChild(back); foot.appendChild(cancel); foot.appendChild(primary);

        var current = null;     // the chosen template
        var currentHTML = '';   // its source, held while the form is open
        var fields = {};        // placeholder name -> input

        function showPicker() {
          current = null; form.hidden = true; form.textContent = ''; fields = {};
          grid.hidden = false; back.hidden = true; primary.hidden = true;
          status.textContent = '';
          loadTemplates().then(function (list) {
            grid.textContent = '';
            if (!list.length) { status.textContent = t('templatesEmpty'); return; }
            list.forEach(function (tpl) { grid.appendChild(tile(tpl)); });
          }).catch(function () { status.textContent = t('templatesLoadError'); });
        }

        function tile(tpl) {
          var btn = make('button', { type: 'button', class: 'aurora-tpl-tile', 'aria-label': tpl.name, title: tpl.name });
          var img = tpl.thumb ? make('img', { src: tpl.thumb, alt: '', loading: 'lazy' })
                              : make('span', { class: 'aurora-tpl-noimg', 'aria-hidden': 'true', text: '📄' });
          btn.appendChild(img);
          btn.appendChild(make('span', { class: 'aurora-tpl-name', text: tpl.name }));
          btn.addEventListener('click', function () { choose(tpl); });
          return btn;
        }

        /** Loads the chosen template and switches the dialog to its placeholder form. */
        function choose(tpl) {
          status.textContent = '';
          loadFile(tpl).then(function (html) {
            current = tpl; currentHTML = html;
            showForm(placeholdersOf(html));
          }).catch(function () { status.textContent = t('templatesFileError'); });
        }

        function showForm(names) {
          grid.hidden = true; grid.textContent = ''; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          fields = {};
          if (!names.length) {
            status.textContent = t('templatesNoPlaceholders');
            return;
          }
          form.appendChild(modeChoice());
          names.forEach(function (name) {
            // Date and date-time names get a native picker; other names get a text box.
            var fieldKey = 'fieldLabel_' + name;
            var labelText = ed.t(fieldKey) !== fieldKey ? ed.t(fieldKey) : humanize(name);
            var built = window.AuroraFields.build(name, labelText);
            form.appendChild(built.label);
            fields[name] = built.input;
          });
          var first = form.querySelector('input'); if (first) first.focus();
        }

        /** Insert or Replace, as two radio buttons. The plugin's configured mode is the default. */
        var chosenMode = cfg.mode;
        function modeChoice() {
          var group = make('fieldset', { class: 'aurora-tpl-mode' });
          group.appendChild(make('legend', { text: t('templatesActionLabel') }));
          // One number for the whole group, so both radios share a name and only one can be selected.
          var n = ++modeCount;
          [['insert', 'templatesModeInsert'], ['replace', 'templatesModeReplace']].forEach(function (pair) {
            var id = 'aurora-tpl-mode-' + pair[0] + '-' + n;
            var input = make('input', { type: 'radio', name: 'aurora-tpl-mode-' + n, id: id, value: pair[0] });
            if (chosenMode === pair[0]) input.checked = true;
            input.addEventListener('change', function () { if (input.checked) chosenMode = pair[0]; });
            var label = make('label', { 'for': id, text: t(pair[1]) });
            group.appendChild(make('div', { class: 'aurora-tpl-mode-opt' }, [input, label]));
          });
          return group;
        }
        var modeCount = 0;

        /** Fills the template from the form and inserts it at the caret. */
        function insertFilled() {
          if (!current) return;
          var values = {};
          Object.keys(fields).forEach(function (name) { values[name] = window.AuroraFields.valueOf(fields[name]); });
          var html = fill(currentHTML, values);
          if (chosenMode === 'replace') {
            // Replace the whole document. setHTML keeps it undoable and marks it dirty.
            editor.setHTML(editor.sanitize(html));
          } else {
            editor._restoreRange();
            editor.insertHTML(html);
          }
          editor.notify(t('templatesInserted'), 'ok');
          api.close();
        }

        showPicker();
      });

      return {
        /** Public: opens the picker, or inserts a template directly by its id. */
        open: function () { ed.openModal('templates', { title: 'templatesTitle' }); },
        list: function () { return loadTemplates(); },
        /** Fills a template string from values without opening the dialog. */
        fill: fill,
        placeholders: placeholdersOf
      };
    }
  });

  /** "customer_name" -> "Customer name". */
  function humanize(name) {
    var s = name.replace(/[._\-]+/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : name;
  }

  /** Small element builder, the same shape as the core's. */
  function make(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) n.hidden = true; }
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
})(window.AuroraDocs);


/* ===== plugins/example/aurora-example-full.js ===== */
/* Complete example plugin for AuroraDocs.
 * Shows every extension point a plugin can use:
 *   1. plugin metadata + language strings          (name, strings)
 *   2. init(editor, options) with lifecycle         (init / destroy)
 *   3. toolbar buttons                               (addCommand: run, active, enabled, popover)
 *   4. keyboard shortcuts                            (registerShortcut, shortcut on a command)
 *   5. modals (native <dialog>)                      (registerModal + openModal)
 *   6. context menu entries                          (addContextMenuHook, openContextMenu)
 *   7. reading and changing editor data              (getHTML, setHTML, getText, insertHTML,
 *                                                     insertNode, getData/setData, toggleInline,
 *                                                     applyInlineStyle, setBlockType, toggleList,
 *                                                     insertTable, setStatus/notify, save)
 *   8. events                                        (on/off/emit: ready, change, focus, blur, save, data)
 *   9. paste handling                                (addPasteHandler)
 *  10. feature toggles                               (setFeature, hasCommand, setTheme, setMode)
 *
 * Load after auroradocs.js and its modules, then pass 'example' in options.plugins.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      exampleBtn: 'Highlight note', exampleTitle: 'Example plugin', exampleInfo: 'This is the example plugin.',
      exampleNote: 'Note', exampleCount: 'Example: {n} blocks', exampleSaved: 'Example saved',
      exampleAdd: 'Insert a greeting', exampleGreeting: 'Hello from the example plugin!',
      exampleShowData: 'Show stored data', exampleDataShown: 'Stored: {v}',
      exampleMenu: 'Example plugin', exampleModalFields: 'Greeting text', exampleTableBtn: 'Insert 2×2 table',
      exampleDescribe: 'Describe image…'
    },
    de: {
      exampleBtn: 'Hervorhebung',
      exampleTitle: 'Beispiel-Plugin',
      exampleInfo: 'Dies ist das Beispiel-Plugin.',
      exampleNote: 'Hinweis',
      exampleCount: 'Beispiel: {n} Blöcke',
      exampleSaved: 'Beispiel gespeichert',
      exampleAdd: 'Begrüßung einfügen',
      exampleGreeting: 'Hallo vom Beispiel-Plugin!',
      exampleShowData: 'Gespeicherte Daten anzeigen',
      exampleDataShown: 'Gespeichert: {v}',
      exampleMenu: 'Beispiel-Plugin',
      exampleDescribe: 'Bild beschreiben…',
      exampleModalFields: 'Begrüßungstext',
      exampleTableBtn: '2×2-Tabelle einfügen'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'example',
    displayName: 'Example',
    strings: strings,

    init: function (ed, opts) {
      var self = this;
      var cfg = Object.assign({ noteClass: 'aurora-note', greeting: 'Hello', onSaved: null }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };

      /* 3. Toolbar buttons with an icon name (falls back to text), a shortcut and
            live state: active() drives aria-pressed, enabled() disables the button. */
      ed.addCommand({
        name: 'exampleNote', label: 'exampleBtn', group: 'plugin', shortcut: 'Mod+Alt+n', icon: 'footnote',
        active: function (editor) { return !!editor.getBlockClassName && editor.getBlockClassName() === cfg.noteClass; },
        enabled: function (editor) { return !editor.isCodeView || !editor.isCodeView(); },
        run: function (editor) {
          var sel = editor._currentRange();
          var block = sel && sel.startContainer;
          var cur = editor.getBlockClassName ? editor.getBlockClassName() : null;
          editor.setBlockClass(cur === cfg.noteClass ? null : cfg.noteClass);
          editor.notify(t('exampleNote') + ' toggled', 'ok', 1500);
        }
      });

      /* 3b. Popover button: a menu popover built from a list (sizes, colours, etc.). */
      ed.addCommand({
        name: 'exampleStyle', label: 'exampleTitle', text: 'exampleTitle', group: 'plugin', type: 'font', icon: 'font',
        popover: function (editor) {
          return editor._listPopover([
            { label: t('exampleAdd'), value: 'add' },
            { label: t('exampleTableBtn'), value: 'table' },
            { label: t('exampleShowData'), value: 'show' }
          ], function (v) {
            if (v === 'add') editor.insertHTML('<p><strong>' + cfg.greeting + '</strong>, ' + t('exampleGreeting') + '</p>');
            if (v === 'table') editor.insertTable({ rows: 2, cols: 2, header: true });
            if (v === 'show') editor.notify(t('exampleDataShown', { v: JSON.stringify(editor.getData('example') || {}) }), 'info');
          });
        }
      });

      /* 4. Keyboard shortcut that is not a toolbar button. */
      ed.registerShortcut('mod+alt+g', function (e, editor) {
        editor.insertHTML('<p>' + cfg.greeting + ' (shortcut)</p>');
      });

      /* 5. A plugin-defined modal (native dialog) with a form, opened from a context menu entry. */
      ed.registerModal('example', function (api) {
        var ed2 = api.editor;
        var input = document.createElement('input');
        input.type = 'text';
        input.value = cfg.greeting;
        input.setAttribute('aria-label', t('exampleModalFields'));
        var field = document.createElement('div');
        field.className = 'aurora-field';
        var lab = document.createElement('label'); lab.textContent = t('exampleModalFields');
        field.appendChild(lab); field.appendChild(input);
        api.body.appendChild(field);
        var ok = document.createElement('button');
        ok.type = 'button'; ok.className = 'aurora-primary'; ok.textContent = t('insert');
        ok.addEventListener('click', function () {
          ed2._restoreRange();
          ed2.insertHTML('<p>' + escape(input.value) + '</p>');
          api.close();
        });
        api.foot.appendChild(ok);
      });

      /* 6. Context menu entries. A hook returns items for the current target. */
      ed.addContextMenuHook(function (target, editor) {
        var el = target && target.nodeType === 1 ? target : target && target.parentNode;
        var onImage = el && el.nodeName === 'IMG';
        var onLink = el && el.closest && el.closest('a,video,audio');
        // Images get their own entry; links, media and table cells get nothing from this demo.
        // Table cells already have their own table menu, so these entries do not belong there.
        var onTable = el && el.closest && el.closest('td,th,table');
        if (onLink || onTable) return [];
        if (onImage) {
          return [{ title: 'exampleMenu' },
            { label: t('exampleDescribe'), run: function () { editor.notify('Image: ' + target.getAttribute('src'), 'info'); } }];
        }
        // Text: the demo's generic entry.
        return [{ title: 'exampleMenu' }, { label: t('exampleAdd'), run: function () { this.openModal('example'); } }];
      });

      /* 7 + 8. Events: count blocks on change, and remember the last save in plugin data. */
      ed.on('change', function () {
        var n = ed.editable.children.length;
        ed.setStatus('right', null);
        ed.setData('lastBlocks', n);
      });
      ed.on('save', function (data) {
        ed.setData('lastSave', new Date().toISOString());
        ed.notify(t('exampleSaved'), 'ok');
        if (typeof cfg.onSaved === 'function') cfg.onSaved.call(ed, data);
      });
      ed.on('focus', function () { /* focus analytics would go here */ });

      /* 9. Paste: plain text that looks like a URL becomes a link (only when pasting plain text). */
      ed.addPasteHandler(function (ctx) {
        if (ctx.html || !/^https?:\/\/\S+$/i.test(ctx.text)) return false;
        var a = document.createElement('a');
        a.href = ctx.text.trim();
        a.textContent = ctx.text.trim();
        ed.insertNode(a);
        return true;
      });

      /* 10. Expose a small API on the plugin for other code. */
      return {
        greet: function () { ed.insertHTML('<p>' + cfg.greeting + '</p>'); },
        blockCount: function () { return ed.editable.children.length; },
        version: '1.0.0'
      };

      function escape(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    },

    destroy: function () { /* remove timers, global listeners, and highlight objects here */ }
  });
})(window.AuroraDocs);


/* ===== plugins/theme-select/aurora-theme-select.js ===== */
/* Plugin: live theme selector. A toolbar control that switches the editor's theme
 * on the fly, without reloading. The themes come from options.themes, so you can
 * add your own; each entry is {id, label, vars} where vars are CSS custom
 * properties applied to the editor root (for example {'--aurora-bg': '#fff8e7'}).
 *
 * Options: {themes: [...] (default light, dark, sepia), current: 'light',
 *           onChange: fn(themeId, theme)}
 * Also exposes api.themes(), api.current(), api.set(id).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      themeLabel: 'Theme', themeDefault: 'Light', themeDark: 'Dark', themeHC: 'High contrast', themeSepia: 'Sepia',
      themeCurrent: 'Current theme'
    },
    de: {
      themeLabel: 'Design',
      themeDefault: 'Hell',
      themeDark: 'Dunkel',
      themeHC: 'Kontrastreich',
      themeSepia: 'Sepia',
      themeCurrent: 'Aktuelles Design'
    }
  };

  // Built-in themes. 'light', 'dark' and 'hc' map to the stylesheet's own themes; 'sepia' is a
  // custom-variable theme so it shows the variable path works end to end.
  var BUILTIN = [
    { id: 'light', labelKey: 'themeDefault' },
    { id: 'dark', labelKey: 'themeDark' },
    { id: 'hc', labelKey: 'themeHC' },
    { id: 'sepia', labelKey: 'themeSepia', vars: {
      '--aurora-bg': '#fbf4e4', '--aurora-fg': '#4a3b26', '--aurora-muted': '#7d6a4c',
      '--aurora-border': '#dccfb0', '--aurora-tb-bg': '#f3e9d2', '--aurora-status-bg': '#efe4c8'
    } }
  ];

  AuroraDocs.registerPlugin({
    name: 'theme-select',
    displayName: 'Theme',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ themes: null, current: null, onChange: null }, opts || {});
      var themes = (cfg.themes || BUILTIN).map(function (t) {
        return { id: t.id, label: t.label || (t.labelKey ? ed.t(t.labelKey) : t.id), vars: t.vars || null };
      });
      var byId = {};
      themes.forEach(function (t) { byId[t.id] = t; });

      var currentId = cfg.current || ed.options.theme || 'light';

      // Apply a theme. A theme with vars sets them on the root; the stylesheet's own
      // light/dark themes are selected by class, with any vars cleared.
      function apply(id) {
        var t = byId[id];
        if (!t) return false;
        var root = ed.root;
        // Clear variables set by a previous custom theme so themes never leak into each other.
        Array.prototype.slice.call(root.style).forEach(function (prop) {
          if (prop.indexOf('--aurora-') === 0) root.style.removeProperty(prop);
        });
        var base = t.vars ? 'custom' : (id === 'dark' ? 'dark' : id === 'hc' ? 'hc' : 'light');
        ed.setTheme(base, t.vars || null);
        currentId = id;
        ed.root.setAttribute('data-theme-name', id);
        ed.emit('themechange', { id: id, label: t.label });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, id, t);
        return true;
      }

      ed.addCommand({
        name: 'theme-select', group: 'view', type: 'font', label: 'themeLabel', icon: 'theme-select',
        text: 'themeDefault',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          var list = ed._listPopover(themes.map(function (t) {
            return { label: t.label, value: t.id, checked: t.id === currentId };
          }), function (id) { apply(id); refreshLabel(); });
          wrap.appendChild(list);
          return wrap;
        }
      });

      function refreshLabel() {
        var el = ed.root.querySelector('button[data-cmd="theme-select"] .aurora-btn-text');
        var btn = ed.root.querySelector('button[data-cmd="theme-select"]');
        var t = byId[currentId];
        if (el && t) el.textContent = t.label;
        if (btn && t) btn.setAttribute('aria-label', ed.t('themeLabel') + ': ' + t.label);
      }

      ed.on('ready', function () {
        // Re-apply the starting theme once the toolbar exists, so the label matches.
        apply(currentId);
        refreshLabel();
      });

      return {
        themes: function () { return themes.map(function (t) { return { id: t.id, label: t.label }; }); },
        current: function () { return currentId; },
        set: function (id) { var ok = apply(id); if (ok) refreshLabel(); return ok; }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/code-lang/aurora-code-lang.js ===== */
/* Plugin: code-block language. When the caret is in a code block (<pre>), a
 * toolbar control sets its language. The language is stored as data-lang and a
 * class language-<name> (the usual Prism/highlight.js convention), and the block
 * shows its language name in a small label.
 *
 * Options: {languages: [{id, label}, ...] (default common set), onChange: fn(id)}
 * Also exposes api.languages(), api.setLanguage(id), api.getLanguage().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { 'code-lang': 'Code language', codeLangPlain: 'Plain text', codeLangNone: 'No code block' },
    de: {
      'code-lang': 'Programmiersprache',
      codeLangPlain: 'Nur Text',
      codeLangNone: 'Kein Codeblock'
    }
  };

  var DEFAULT_LANGS = [
    { id: 'plain', label: 'Plain text' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'typescript', label: 'TypeScript' },
    { id: 'python', label: 'Python' },
    { id: 'php', label: 'PHP' },
    { id: 'html', label: 'HTML' },
    { id: 'css', label: 'CSS' },
    { id: 'json', label: 'JSON' },
    { id: 'bash', label: 'Bash' },
    { id: 'sql', label: 'SQL' }
  ];

  function codeBlockAt(ed) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var node = sel.getRangeAt(0).startContainer;
    if (node.nodeType === 3) node = node.parentNode;
    var pre = node && node.closest ? node.closest('pre') : null;
    return pre && ed.editable.contains(pre) ? pre : null;
  }

  function setLang(pre, id) {
    // Remove any previous language class, then set the new one.
    Array.prototype.slice.call(pre.classList).forEach(function (c) {
      if (c.indexOf('language-') === 0) pre.classList.remove(c);
    });
    if (id && id !== 'plain') {
      pre.classList.add('language-' + id);
      pre.setAttribute('data-lang', id);
    } else {
      pre.removeAttribute('data-lang');
    }
  }

  AuroraDocs.registerPlugin({
    name: 'code-lang',
    displayName: 'Code language',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ languages: null, onChange: null }, opts || {});
      var langs = (cfg.languages || DEFAULT_LANGS).map(function (l) {
        return { id: l.id, label: l.label || l.id };
      });

      ed.addCommand({
        name: 'code-lang', group: 'insert', type: 'font', label: 'code-lang', text: 'codeLangNone',
        active: function (ed2) { return !!codeBlockAt(ed2); },
        enabled: function (ed2) { return !!codeBlockAt(ed2); },
        popover: function (ed2) {
          var pre = codeBlockAt(ed2);
          if (!pre) return null;
          var current = pre.getAttribute('data-lang') || 'plain';
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          wrap.appendChild(ed2._listPopover(langs.map(function (l) {
            return { label: l.label, value: l.id, checked: l.id === current };
          }), function (id) {
            var target = codeBlockAt(ed2);
            if (!target) return;
            ed2._pushHistory();
            setLang(target, id);
            label(target);
            ed2.afterEdit();
            if (typeof cfg.onChange === 'function') cfg.onChange.call(ed2, id);
          }));
          return wrap;
        }
      });

      // Show the language name in the block's corner.
      function label(pre) {
        var id = pre.getAttribute('data-lang');
        var found = langs.filter(function (l) { return l.id === id; })[0];
        if (id && found) pre.setAttribute('data-lang-label', found.label);
        else pre.removeAttribute('data-lang-label');
      }

      function refreshButton() {
        var button = ed.root.querySelector('button[data-cmd="code-lang"]');
        if (!button) return;
        var text = button.querySelector('.aurora-btn-text');
        var pre = codeBlockAt(ed);
        var shown;
        if (!pre) shown = ed.t('codeLangNone');
        else {
          var id = pre.getAttribute('data-lang') || 'plain';
          var found = langs.filter(function (l) { return l.id === id; })[0];
          shown = found ? found.label : ed.t('codeLangPlain');
        }
        if (text) text.textContent = shown;
        // The accessible name contains the visible text: command label plus the current value.
        button.setAttribute('aria-label', ed.t('code-lang') + ': ' + shown);
      }

      ed.on('change', function () {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('pre'), label);
        refreshButton();
      });
      document.addEventListener('selectionchange', refreshButton);
      ed.on('ready', function () {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('pre'), label);
        refreshButton();
      });

      return {
        languages: function () { return langs.slice(); },
        getLanguage: function () {
          var pre = codeBlockAt(ed);
          return pre ? (pre.getAttribute('data-lang') || 'plain') : null;
        },
        setLanguage: function (id) {
          var pre = codeBlockAt(ed);
          if (!pre) return false;
          setLang(pre, id); label(pre); ed.afterEdit(); refreshButton();
          return true;
        }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/cell-style/aurora-cell-style.js ===== */
/* Plugin: table cell styling. A toolbar control that styles the selected table
 * cells: background colour, border colour, border width, and text alignment.
 * The styles are inline (style attributes on the <td>/<th>), so they survive
 * copy and paste and round-trip through getHTML()/setHTML().
 *
 * Select cells (click and drag, or place the caret in a cell), then pick a style.
 * Options: {colors: [...] palette, borders: [...] widths, onChange: fn(styles)}
 * Also exposes api.apply(styles), api.clear().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      'cell-style': 'Cell style', cellBg: 'Cell background', cellBorder: 'Border colour',
      cellBorderWidth: 'Border width', cellAlign: 'Cell alignment', cellClear: 'Clear cell style',
      cellNoTable: 'Place the caret in a table first.', cellAlignTop: 'Top', cellAlignMiddle: 'Middle',
      cellAlignBottom: 'Bottom', cellNone: 'None'
    },
    de: {
      'cell-style': 'Zellenformat',
      cellBg: 'Zellhintergrund',
      cellBorder: 'Rahmenfarbe',
      cellBorderWidth: 'Rahmenbreite',
      cellAlign: 'Zellausrichtung',
      cellClear: 'Zellformat entfernen',
      cellNoTable: 'Setzen Sie den Cursor zuerst in eine Tabelle.',
      cellAlignTop: 'Oben',
      cellAlignMiddle: 'Mitte',
      cellAlignBottom: 'Unten',
      cellNone: 'Keine'
    }
  };

  var DEFAULT_COLORS = ['#ffffff', '#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#e5e7eb', '#1f2937'];
  var DEFAULT_BORDERS = [1, 2, 3];

  function selectedCells(ed) {
    return ed._selectedCells ? ed._selectedCells() : [];
  }

  function styleCells(ed, cells, styles) {
    cells.forEach(function (td) {
      Object.keys(styles).forEach(function (prop) {
        if (styles[prop] === null) td.style.removeProperty(prop);
        else td.style.setProperty(prop, styles[prop]);
      });
    });
  }

  AuroraDocs.registerPlugin({
    name: 'cell-style',
    displayName: 'Table cell style',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ colors: DEFAULT_COLORS, borders: DEFAULT_BORDERS, onChange: null }, opts || {});

      // Apply styles to the selected cells, with undo and change events.
      function apply(styles) {
        var cells = selectedCells(ed);
        if (!cells.length) { ed.notify(ed.t('cellNoTable'), 'error'); return false; }
        ed._pushHistory();
        styleCells(ed, cells, styles);
        ed.afterEdit();
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, styles, cells.length);
        return true;
      }

      // A list of plain buttons. Used inside a group panel, where menu items would be invalid.
      function plainList(items, onPick) {
        var list = AuroraDocs.make('div', { class: 'aurora-popover-list' });
        items.forEach(function (it) {
          var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: it.label });
          b.addEventListener('mousedown', function (e) { e.preventDefault(); });
          b.addEventListener('click', function () { ed._closePopover(); ed._restoreRange(); onPick(it.value); });
          list.appendChild(b);
        });
        return list;
      }

      function swatch(hex, title, onPick) {
        var b = AuroraDocs.make('button', {
          type: 'button', class: 'aurora-swatch', title: title, 'aria-label': title,
          style: { background: hex }
        });
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () { ed._closePopover(); ed._restoreRange(); onPick(hex); });
        return b;
      }

      function section(titleKey, body) {
        return AuroraDocs.make('div', { class: 'aurora-cell-section' }, [
          AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t(titleKey) }),
          body
        ]);
      }

      ed.addCommand({
        name: 'cell-style', group: 'insert', type: 'popover', label: 'cell-style', panelRole: 'group',
        active: function (ed2) { return selectedCells(ed2).length > 0; },
        enabled: function (ed2) { return !!ed2._tableAt(); },
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap aurora-cell-style' });

          var bg = AuroraDocs.make('div', { class: 'aurora-swatch-row' });
          cfg.colors.forEach(function (c) {
            bg.appendChild(swatch(c, ed.t('cellBg') + ' ' + c, function (hex) { apply({ 'background-color': hex }); }));
          });
          wrap.appendChild(section('cellBg', bg));

          var border = AuroraDocs.make('div', { class: 'aurora-swatch-row' });
          cfg.colors.forEach(function (c) {
            border.appendChild(swatch(c, ed.t('cellBorder') + ' ' + c, function (hex) {
              apply({ 'border-color': hex, 'border-style': 'solid' });
            }));
          });
          wrap.appendChild(section('cellBorder', border));

          var widths = plainList(cfg.borders.map(function (w) {
            return { label: w + 'px', value: w };
          }), function (w) { apply({ 'border-width': w + 'px', 'border-style': 'solid' }); });
          wrap.appendChild(section('cellBorderWidth', widths));

          var align = plainList([
            { label: ed.t('alignLeft'), value: 'left' },
            { label: ed.t('alignCenter'), value: 'center' },
            { label: ed.t('alignRight'), value: 'right' }
          ], function (v) { apply({ 'text-align': v }); });
          wrap.appendChild(section('cellAlign', align));

          var clear = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('cellClear') });
          clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
          clear.addEventListener('click', function () {
            ed._closePopover(); ed._restoreRange();
            apply({ 'background-color': null, 'border-color': null, 'border-style': null, 'border-width': null, 'text-align': null });
          });
          wrap.appendChild(clear);
          return wrap;
        }
      });

      return {
        apply: apply,
        clear: function () {
          return apply({ 'background-color': null, 'border-color': null, 'border-style': null, 'border-width': null, 'text-align': null });
        }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/toc/aurora-toc.js ===== */
/* Plugin: table of contents. Builds a list of the document's headings (h1 to h6)
 * and shows it in a popover. Choosing an entry scrolls to that heading.
 *
 * Options: {minLevel: 1, maxLevel: 3, numbered: false}
 * Also exposes api.entries() (returns [{level, text, id}]) and api.refresh().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { toc: 'Table of contents', tocEmpty: 'No headings yet.', tocNumbered: 'Numbered' },
    de: {
      toc: 'Inhaltsverzeichnis',
      tocEmpty: 'Noch keine Überschriften.',
      tocNumbered: 'Nummeriert'
    }
  };

  function slug(text, used) {
    var base = String(text || 'heading').toLowerCase().replace(/[^a-z0-9\u00C0-\uFFFF]+/g, '-').replace(/^-+|-+$/g, '') || 'heading';
    var id = base, n = 2;
    while (used[id]) { id = base + '-' + n++; }
    used[id] = true;
    return id;
  }

  AuroraDocs.registerPlugin({
    name: 'toc',
    displayName: 'Table of contents',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ minLevel: 1, maxLevel: 3, numbered: false }, opts || {});

      // Collect headings, giving each one a stable id so the TOC can jump to it.
      function entries() {
        var used = {};
        var out = [];
        var counters = [0, 0, 0, 0, 0, 0];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
          var level = parseInt(h.nodeName.charAt(1), 10);
          if (level < cfg.minLevel || level > cfg.maxLevel) return;
          if (!h.id) h.id = slug(h.textContent, used); else used[h.id] = true;
          counters[level - 1]++;
          for (var i = level; i < 6; i++) counters[i] = 0;
          var num = counters.slice(0, level).filter(function (n) { return n > 0; }).join('.');
          out.push({ level: level, text: h.textContent.trim(), id: h.id, number: num, element: h });
        });
        return out;
      }

      function jump(id) {
        var target = ed.editable.querySelector('#' + (window.CSS && CSS.escape ? CSS.escape(id) : id));
        if (!target) return;
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        ed._restoreRange && ed._restoreRange();
      }

      ed.addCommand({
        name: 'toc', group: 'insert', type: 'popover', label: 'toc', panelRole: 'group',
        popover: function () {
          var list = entries();
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap aurora-toc' });
          if (!list.length) {
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('tocEmpty') }));
            return wrap;
          }
          var items = list.map(function (e) {
            var prefix = cfg.numbered ? e.number + ' ' : '';
            return { label: prefix + e.text, value: e.id, checked: false, style: { paddingLeft: ((e.level - cfg.minLevel) * 12) + 'px' } };
          });
          var list = AuroraDocs.make('div', { class: 'aurora-popover-list' });
          items.forEach(function (it) {
            var b = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: it.label, style: it.style });
            b.addEventListener('mousedown', function (e) { e.preventDefault(); });
            b.addEventListener('click', function () { ed._closePopover(); jump(it.value); });
            list.appendChild(b);
          });
          wrap.appendChild(list);
          return wrap;
        }
      });

      return {
        entries: function () {
          return entries().map(function (e) { return { level: e.level, text: e.text, id: e.id, number: e.number }; });
        },
        refresh: function () { entries(); return this; }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/outline/aurora-outline.js ===== */
/* Plugin: document outline.
 *
 * A live heading tree beside the editor. Each entry scrolls to its heading and places the caret
 * there, so long documents can be navigated without searching. The panel is part of the editor
 * shell, not saved content.
 *
 * API: editor.getPlugin('outline') => { open(), close(), toggle(), refresh(), headings() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { outline: 'Document outline', outlineEmpty: 'Add headings to see the outline.', outlineClose: 'Close outline' },
    de: { outline: 'Dokumentgliederung', outlineEmpty: 'Fügen Sie Überschriften hinzu, um die Gliederung zu sehen.', outlineClose: 'Gliederung schließen' }
  };

  AuroraDocs.registerPlugin({
    name: 'outline',
    displayName: 'Document outline',
    strings: strings,

    init: function (ed, options) {
      var opts = Object.assign({ levels: '123456', startOpen: false }, options || {});
      var panel = AuroraDocs.make('aside', { class: 'aurora-outline', 'aria-label': ed.t('outline') });
      var head = AuroraDocs.make('div', { class: 'aurora-outline-head' });
      var closeBtn = AuroraDocs.make('button', { type: 'button', class: 'aurora-outline-close', 'aria-label': ed.t('outlineClose'), text: '×' });
      var title = AuroraDocs.make('strong', { text: ed.t('outline') });
      var list = AuroraDocs.make('nav', { class: 'aurora-outline-list', 'aria-label': ed.t('outline') });
      head.appendChild(title); head.appendChild(closeBtn); panel.appendChild(head); panel.appendChild(list);
      ed.root.appendChild(panel);

      function refresh() {
        var headings = Array.prototype.slice.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter(function (h) {
          return opts.levels.indexOf(h.nodeName.charAt(1)) >= 0;
        });
        list.textContent = '';
        if (!headings.length) {
          list.appendChild(AuroraDocs.make('p', { class: 'aurora-outline-empty', text: ed.t('outlineEmpty') }));
          return;
        }
        headings.forEach(function (h) {
          var item = AuroraDocs.make('button', { type: 'button', class: 'aurora-outline-item', 'data-level': h.nodeName.charAt(1), text: h.textContent || h.nodeName.toLowerCase() });
          item.style.paddingLeft = (8 + (Number(h.nodeName.charAt(1)) - 1) * 14) + 'px';
          item.addEventListener('click', function () {
            h.scrollIntoView({ block: 'center', behavior: 'smooth' });
            var r = document.createRange(); r.selectNodeContents(h); r.collapse(true);
            var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            ed._savedRange = r.cloneRange();
            ed.editable.focus();
          });
          list.appendChild(item);
        });
      }

      function open() {
        panel.hidden = false;
        ed.root.classList.add('aurora-outline-open');
        refresh();
      }
      function close() {
        panel.hidden = true;
        panel.setAttribute('hidden', '');
        ed.root.classList.remove('aurora-outline-open');
      }
      closeBtn.addEventListener('click', close);
      var timer = null;
      ed.on('change', function () { clearTimeout(timer); timer = setTimeout(refresh, 250); });
      ed.on('destroy', function () { clearTimeout(timer); panel.remove(); });
      if (opts.startOpen) open(); else panel.hidden = true;

      ed.addCommand({
        name: 'outline', group: 'view', label: 'outline', icon: 'toc', ribbonTab: 'view',
        run: function () { panel.hidden ? open() : close(); }
      });

      return {
        open: open, close: close,
        toggle: function () { panel.hidden ? open() : close(); },
        refresh: refresh,
        headings: function () { return Array.prototype.map.call(list.querySelectorAll('.aurora-outline-item'), function (b) { return b.textContent; }); }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/offline/aurora-offline.js ===== */
/* Plugin: durable local drafts, an offline save queue, and an optional service worker.
 *
 * IndexedDB holds a copy that is larger and more durable than localStorage. With an endpoint,
 * every edit is also queued for POST; failures stay pending and retry when the browser comes
 * back online. The editor remains usable with no server at all.
 *
 * Options:
 *   key        IndexedDB key (default: per editor)
 *   endpoint   POST target for the draft; a 409 is treated as a conflict, not a failure
 *   interval   ms of quiet before a draft is written
 *   passphrase when set, drafts are encrypted with AES-GCM before they are stored
 *   serviceWorker  { url, scope } — register a worker that caches the app shell
 *
 * API: editor.getPlugin('offline') =>
 *   { status(), pending(), save(), load(), clear(), sync(), conflict(), resolveSync(),
 *     registerWorker(), encrypted(), locked() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      offlineSaved: 'Saved on this device', offlinePending: 'Saved on this device · waiting to sync',
      offlineSynced: 'Saved and synced', offlineFound: 'An offline copy of this document was found.',
      offlineRestore: 'Restore', offlineDiscard: 'Discard', offlineRestored: 'Offline copy restored',
      offlineEncrypted: 'Saved encrypted on this device', offlineLocked: 'The offline copy cannot be read with this passphrase',
      offlineConflict: 'This document changed on the server; your copy was kept'
    },
    de: {
      offlineSaved: 'Auf diesem Gerät gespeichert', offlinePending: 'Auf diesem Gerät gespeichert · Synchronisierung ausstehend',
      offlineSynced: 'Gespeichert und synchronisiert', offlineFound: 'Eine Offline-Kopie dieses Dokuments wurde gefunden.',
      offlineRestore: 'Wiederherstellen', offlineDiscard: 'Verwerfen', offlineRestored: 'Offline-Kopie wiederhergestellt',
      offlineEncrypted: 'Verschlüsselt auf diesem Gerät gespeichert', offlineLocked: 'Die Offline-Kopie lässt sich mit dieser Passphrase nicht lesen',
      offlineConflict: 'Das Dokument wurde auf dem Server geändert; Ihre Kopie wurde behalten'
    }
  };

  var enc = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function toBase64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromBase64(text) {
    var raw = atob(text), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function randomBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }

  /** PBKDF2 → AES-GCM. The salt travels with the record; the passphrase never does. */
  function deriveKey(passphrase, salt) {
    var subtle = window.crypto && window.crypto.subtle;
    if (!subtle) return Promise.reject(new Error('WebCrypto is unavailable'));
    return subtle.importKey('raw', enc.encode(String(passphrase)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, base,
          { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  AuroraDocs.registerPlugin({
    name: 'offline',
    displayName: 'Offline drafts',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({ key: null, endpoint: null, interval: 600, passphrase: null, serviceWorker: null }, options || {});
      var key = opts.key || 'auroradocs:offline:' + (ed.options.id || 'editor');
      var db = null, timer = null, pending = false, record = null, conflictOpen = false, locked = false;
      var bar = AuroraDocs.make('div', { class: 'aurora-offline-status', role: 'status', 'aria-live': 'polite', hidden: true });
      ed.root.appendChild(bar);
      function say(text, kind) { bar.hidden = false; bar.textContent = text; bar.className = 'aurora-offline-status ' + (kind || ''); }

      function open() {
        return new Promise(function (resolve) {
          if (!window.indexedDB) return resolve(null);
          var req = indexedDB.open('auroradocs-offline', 2);
          req.onupgradeneeded = function () {
            if (!req.result.objectStoreNames.contains('docs')) req.result.createObjectStore('docs');
          };
          req.onsuccess = function () { db = req.result; resolve(db); };
          req.onerror = function () { resolve(null); };
        });
      }
      function put(data) {
        if (!db) return Promise.resolve(false);
        return new Promise(function (resolve) {
          var tx = db.transaction('docs', 'readwrite');
          tx.objectStore('docs').put(data, key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        });
      }
      function read() {
        if (!db) return Promise.resolve(null);
        return new Promise(function (resolve) {
          var req = db.transaction('docs', 'readonly').objectStore('docs').get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
      }
      function remove() {
        if (!db) return Promise.resolve();
        return new Promise(function (resolve) {
          var tx = db.transaction('docs', 'readwrite'); tx.objectStore('docs').delete(key);
          tx.oncomplete = function () { resolve(); }; tx.onerror = function () { resolve(); };
        });
      }

      /** The record with its html decrypted, or with html left undefined when it is locked. */
      function unlock(data) {
        if (!data) return Promise.resolve(null);
        if (!data.enc) return Promise.resolve(data);
        locked = false;
        if (!opts.passphrase) { locked = true; return Promise.resolve(data); }
        var salt = fromBase64(data.salt), iv = fromBase64(data.iv);
        return deriveKey(opts.passphrase, salt).then(function (k) {
          return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, k, fromBase64(data.enc));
        }).then(function (buf) {
          var out = Object.assign({}, data);
          out.html = new TextDecoder().decode(new Uint8Array(buf));
          locked = false;
          return out;
        }).catch(function () { locked = true; return data; });
      }

      function encrypt(html) {
        if (!opts.passphrase) return Promise.resolve({ v: 2, html: html });
        var salt = randomBytes(16), iv = randomBytes(12);
        return deriveKey(opts.passphrase, salt).then(function (k) {
          return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, enc.encode(html));
        }).then(function (buf) {
          return { v: 2, salt: toBase64(salt), iv: toBase64(iv), enc: toBase64(new Uint8Array(buf)) };
        });
      }

      function sync() {
        if (!opts.endpoint || !record) return Promise.resolve(false);
        var payload = { html: record.html, at: record.at, id: ed.options.id, baseRev: record.rev || 0 };
        return fetch(opts.endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
          .then(function (r) {
            if (r.status === 409) {
              // The server moved on. Keep this copy (never discard the writer's text), record
              // the new revision and let the caller decide with resolveSync().
              return r.json().catch(function () { return {}; }).then(function (data) {
                conflictOpen = true;
                record.rev = typeof data.rev === 'number' ? data.rev + 1 : (record.rev || 0) + 1;
                record.pending = true; pending = true;
                ed.emit('offline-conflict', { server: data, local: record.html });
                say(ed.t('offlineConflict'), 'conflict');
                return false;
              });
            }
            if (!r.ok) throw new Error('HTTP ' + r.status);
            conflictOpen = false;
            record.pending = false; pending = false;
            return put(record).then(function () { say(ed.t('offlineSynced'), 'ok'); return true; });
          })
          .catch(function () { pending = true; say(ed.t('offlinePending'), 'pending'); return false; });
      }

      function save() {
        var html = ed.getHTML();
        return encrypt(html).then(function (data) {
          record = Object.assign({ at: Date.now(), pending: !!opts.endpoint, rev: (record && record.rev) || 0 }, data);
          pending = !!opts.endpoint;
          return put(record).then(function (ok) {
            if (!ok) return false;
            if (opts.endpoint) return sync();
            say(ed.t(opts.passphrase ? 'offlineEncrypted' : 'offlineSaved'), 'ok');
            return true;
          });
        });
      }

      function notice(data) {
        if (!data || !data.html || data.html === ed.getHTML()) return;
        var box = AuroraDocs.make('div', { class: 'aurora-offline-notice', role: 'status' }, [
          AuroraDocs.make('span', { text: ed.t('offlineFound') }),
          AuroraDocs.make('button', { type: 'button', text: ed.t('offlineRestore') }),
          AuroraDocs.make('button', { type: 'button', text: ed.t('offlineDiscard') })
        ]);
        var buttons = box.querySelectorAll('button');
        buttons[0].addEventListener('click', function () { ed.setHTML(data.html); box.remove(); say(ed.t('offlineRestored'), 'ok'); });
        buttons[1].addEventListener('click', function () { remove(); box.remove(); });
        ed.root.insertBefore(box, ed.root.firstChild);
      }

      function registerWorker(cfg) {
        var conf = cfg || opts.serviceWorker;
        if (!conf) return Promise.resolve(false);
        var url = typeof conf === 'string' ? conf : conf.url;
        if (!url) return Promise.reject(new Error('registerWorker needs a url'));
        if (!navigator.serviceWorker) return Promise.resolve(false);
        // No scope means the worker's own directory, which every server allows. A wider scope
        // needs the file served from that path or a Service-Worker-Allowed response header.
        var options = conf && conf.scope ? { scope: conf.scope } : undefined;
        return navigator.serviceWorker.register(url, options)
          .then(function () { return true; })
          .catch(function () { return false; });
      }

      open().then(read).then(unlock).then(function (data) {
        record = data;
        if (!data) return;
        if (locked) { say(ed.t('offlineLocked'), 'locked'); return; }
        notice(data);
      });

      ed.on('change', function () {
        clearTimeout(timer);
        timer = setTimeout(function () { save(); }, opts.interval);
      });
      var online = function () { if (pending) sync(); };
      window.addEventListener('online', online);
      ed.on('destroy', function () { clearTimeout(timer); window.removeEventListener('online', online); bar.remove(); });
      if (opts.serviceWorker) registerWorker();

      return {
        status: function () {
          if (locked) return 'locked';
          if (conflictOpen) return 'conflict';
          return pending ? 'pending' : 'saved';
        },
        pending: function () { return pending; },
        conflict: function () { return conflictOpen; },
        /** 'local' keeps this copy and writes it, 'server' discards it and reloads the server copy. */
        resolveSync: function (strategy) {
          if (strategy === 'server') {
            conflictOpen = false; pending = false;
            record = null;
            return remove().then(function () { return 'server'; });
          }
          conflictOpen = false;
          return sync().then(function () { return 'local'; });
        },
        save: save,
        load: function () { return read().then(unlock); },
        clear: remove,
        sync: sync,
        registerWorker: registerWorker,
        encrypted: function () { return !!opts.passphrase; },
        locked: function () { return locked; }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/revisions/aurora-revisions.js ===== */
/* Plugin: revision history. Keeps named snapshots of the document and lets the
 * user restore one. Snapshots live in memory by default. Pass a storage adapter to
 * persist them in the page, or a server to keep them in a database.
 *
 * Options:
 *   max: 20                    snapshots kept (oldest dropped first)
 *   autoSnapshotMs: 0          take a snapshot automatically every N ms when the document changed (0 = off)
 *   storage: null              {load(docId) -> [], save(docId, list)} adapter (synchronous, page-only)
 *   docId: 'default'           key for the storage adapter
 *   server: null               database-backed revisions. Set when the page loads:
 *                                { url, id, table, column, token?, headers? }
 *                              url: the PHP endpoint (revisions/index.php)
 *                              id: the row id in the content table
 *                              table, column: the content table and column (must be in the endpoint's allowlist)
 *                              token: sent as X-Revisions-Token when the endpoint requires one
 *                              headers: extra request headers
 *
 * Server requests are POSTs with four fields: id (row id), t (table), c (column) and
 * da (for save: the revision HTML; for get and remove: the revision's id). The action goes
 * in a fifth field, a: list, get, save or remove.
 *
 * Also exposes api.snapshot(label), api.list(), api.restore(id), api.remove(id),
 * api.refresh() (server mode: reload the list) and api.ready (a Promise, resolved once the
 * list has loaded; resolved at once without a server).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { revisions: 'Revision history', revSnap: 'Save revision', revRestore: 'Restore', revRemove: 'Delete',
          revEmpty: 'No revisions yet.', revLabel: 'Revision', revRestored: 'Revision restored.',
          revLoading: 'Loading revisions...', revServerFail: 'Revision server error',
          revBadServer: 'Revisions need id, table and column in the server option',
          revCompare: 'Compare', revAdded: 'Added', revRemoved: 'Removed', revNoDiff: 'The two versions have the same text.' },
    de: {
      revisions: 'Versionsverlauf',
      revSnap: 'Version speichern',
      revRestore: 'Wiederherstellen',
      revRemove: 'Löschen',
      revCompare: 'Vergleichen',
      revAdded: 'Hinzugefügt',
      revRemoved: 'Entfernt',
      revNoDiff: 'Die beiden Versionen haben den gleichen Text.',
      revEmpty: 'Noch keine Versionen.',
      revLabel: 'Version',
      revRestored: 'Version wiederhergestellt.',
      revLoading: 'Versionen werden geladen…',
      revServerFail: 'Fehler beim Versionsserver',
      revBadServer: 'Der Server benötigt id, table und column in der Option server'
    }
  };

  function nowLabel() {
    var d = new Date();
    return d.toISOString().replace('T', ' ').slice(0, 16);
  }

  /**
   * Checks the server option and returns a complete config, or throws an Error that names
   * what is missing. Called once, when the plugin starts, so a bad page fails at load.
   */
  function serverConfig(server) {
    if (!server) return null;
    if (typeof server !== 'object' || !server.url) {
      throw new Error('revisions.server needs a url');
    }
    var missing = ['id', 'table', 'column'].filter(function (k) {
      return server[k] === undefined || server[k] === null || String(server[k]) === '';
    });
    if (missing.length) throw new Error('revisions.server is missing: ' + missing.join(', '));
    return {
      url: String(server.url),
      id: String(server.id),
      table: String(server.table),
      column: String(server.column),
      token: server.token || '',
      headers: server.headers || {}
    };
  }

  AuroraDocs.registerPlugin({
    name: 'revisions',
    displayName: 'Revisions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ max: 20, autoSnapshotMs: 0, storage: null, docId: 'default', server: null }, opts || {});
      var srv;
      try {
        srv = serverConfig(cfg.server);
      } catch (err) {
        // A misconfigured page should not stop the editor from starting. Show the problem instead.
        ed.notify(err.message, 'error');
        srv = null;
      }
      var list = [];
      var lastSaved = null;
      var seq = 0;
      var loading = false;

      function setList(items) {
        list = items;
        seq = list.reduce(function (m, r) { return Math.max(m, r.id); }, seq);
      }

      // Posts id, t, c, da and the action a to the server. Resolves with the parsed JSON, or rejects.
      // da is the revision HTML for save, the revision id for get and remove, and empty for list.
      function call(action, da) {
        var body = new FormData();
        body.append('id', srv.id);
        body.append('t', srv.table);
        body.append('c', srv.column);
        body.append('da', da === undefined || da === null ? '' : String(da));
        body.append('a', action);
        var headers = Object.assign({}, srv.headers);
        if (srv.token) headers['X-Revisions-Token'] = srv.token;
        return fetch(srv.url, { method: 'POST', body: body, credentials: 'same-origin', headers: headers })
          .then(function (r) {
            return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; })
              .then(function (data) {
                if (!r.ok || !data.ok) throw new Error(data.error || ('HTTP ' + r.status));
                return data;
              });
          });
      }

      function failed(err) {
        ed.notify(ed.t('revServerFail') + ': ' + err.message, 'error');
        return null;
      }

      // Server mode: reload the list. Local mode: read the storage adapter.
      function refresh() {
        if (!srv) return Promise.resolve(list);
        loading = true;
        return call('list', '').then(function (data) {
          loading = false;
          setList(data.revisions || []);
          return list;
        }, function (err) { loading = false; failed(err); return list; });
      }

      function persist() {
        if (cfg.storage && typeof cfg.storage.save === 'function') cfg.storage.save(cfg.docId, list.slice());
      }

      if (!srv && cfg.storage && typeof cfg.storage.load === 'function') {
        setList(cfg.storage.load(cfg.docId) || []);
      }

      function snapshot(label) {
        var html = ed.getHTML();
        if (lastSaved === html && !label) return null;
        var text = label || nowLabel();
        if (srv) {
          // The server sets the label from the save time and applies the revision limit.
          // Reload the list after saving so the page shows what the database holds.
          call('save', html).then(function (data) {
            lastSaved = html;
            setList(data.revisions || list);
            ed.emit('revision', { id: data.id, label: data.label });
          }).catch(failed);
          return { id: null, label: text, pending: true };
        }
        var rev = { id: ++seq, label: text, at: Date.now(), html: html };
        list.unshift(rev);
        if (list.length > cfg.max) list.length = cfg.max;
        lastSaved = html;
        persist();
        ed.emit('revision', { id: rev.id, label: rev.label });
        return rev;
      }

      /** The HTML of a revision, or of the current content when id is 'current'. Works in local and server mode. */
      function htmlOf(id) {
        if (id === 'current') return Promise.resolve(ed.getHTML());
        if (srv) return call('get', id).then(function (data) { return data.da || ''; });
        var rev = list.filter(function (r) { return r.id === id; })[0];
        return Promise.resolve(rev ? rev.html : '');
      }

      /** Compares two revisions (or a revision and 'current'). Shows the result in a panel. */
      function compare(aId, bId) {
        return Promise.all([htmlOf(aId), htmlOf(bId)]).then(function (pair) {
          if (!AuroraDocs.diffHTML) throw new Error('diff module not loaded');
          var d = AuroraDocs.diffHTML(pair[0], pair[1]);
          showDiff(d, aId, bId);
          return d;
        }).catch(failed);
      }

      /** Renders a diff with text nodes only, so revision content never runs as markup. */
      function showDiff(d, aId, bId) {
        var old = document.querySelector('.aurora-rev-diff');
        if (old) old.parentNode.removeChild(old);
        var box = AuroraDocs.make('div', { class: 'aurora-rev-diff', role: 'dialog', 'aria-label': ed.t('revCompare') });
        var head = AuroraDocs.make('div', { class: 'aurora-rev-diff-head', text: ed.t('revCompare') + ': +' + d.added + ' / -' + d.removed });
        var body = AuroraDocs.make('div', { class: 'aurora-rev-diff-body' });
        d.segments.forEach(function (seg) {
          var el = document.createElement(seg.type === 'same' ? 'span' : seg.type === 'add' ? 'ins' : 'del');
          if (seg.type !== 'same') el.setAttribute('aria-label', (seg.type === 'add' ? ed.t('revAdded') : ed.t('revRemoved')) + ': ');
          el.textContent = seg.text + ' ';
          body.appendChild(el);
        });
        if (!d.segments.length) body.textContent = ed.t('revNoDiff');
        var close = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('close') });
        close.addEventListener('click', function () { box.parentNode.removeChild(box); });
        box.appendChild(head); box.appendChild(body); box.appendChild(close);
        ed.root.appendChild(box);
        close.focus();
      }

      function restore(id) {
        if (srv) {
          return call('get', id).then(function (data) {
            ed._pushHistory();
            ed.setHTML(data.da || '');
            ed.afterEdit();
            ed.notify(ed.t('revRestored'), 'info');
            return true;
          }).catch(function (err) { failed(err); return false; });
        }
        var rev = list.filter(function (r) { return r.id === id; })[0];
        if (!rev) return false;
        ed._pushHistory();
        ed.setHTML(rev.html);
        ed.afterEdit();
        ed.notify(ed.t('revRestored'), 'info');
        return true;
      }

      function remove(id) {
        if (srv) {
          return call('remove', id).then(function (data) {
            setList(data.revisions || []);
            return !!data.removed;
          }).catch(function (err) { failed(err); return false; });
        }
        var i = list.findIndex(function (r) { return r.id === id; });
        if (i < 0) return false;
        list.splice(i, 1);
        persist();
        return true;
      }

      function openPanel() {
        var wrap = AuroraDocs.make('div', { class: 'aurora-revisions aurora-palette-title-wrap' });
        var save = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revSnap') });
        save.addEventListener('mousedown', function (e) { e.preventDefault(); });
        save.addEventListener('click', function () {
          ed._closePopover();
          var rev = snapshot(null);
          ed.notify(rev ? ed.t('revSnap') + ': ' + rev.label : ed.t('revSnap'), 'info');
        });
        wrap.appendChild(save);
        if (loading) {
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('revLoading') }));
          return wrap;
        }
        if (!list.length) {
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('revEmpty') }));
          return wrap;
        }
        list.forEach(function (r) {
          var row = AuroraDocs.make('div', { class: 'aurora-rev-row' });
          var when = AuroraDocs.make('span', { class: 'aurora-rev-label', text: r.label });
          var rs = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRestore') });
          var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revRemove') });
          rs.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
          rs.addEventListener('click', function () { ed._closePopover(); restore(r.id); });
          rm.addEventListener('click', function () { remove(r.id); ed._closePopover(); });
          var cmp = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('revCompare') });
          cmp.addEventListener('mousedown', function (e) { e.preventDefault(); });
          cmp.addEventListener('click', function () { ed._closePopover(); compare(r.id, 'current'); });
          row.appendChild(when); row.appendChild(cmp); row.appendChild(rs); row.appendChild(rm);
          wrap.appendChild(row);
        });
        return wrap;
      }

      ed.addCommand({
        name: 'revisions', group: 'view', type: 'popover', label: 'revisions', panelRole: 'group',
        popover: function () {
          // Server mode: refresh the list each time the panel opens, so other editors' saves show up.
          if (srv) refresh();
          return openPanel();
        }
      });

      if (cfg.autoSnapshotMs > 0) {
        var timer = setInterval(function () { if (ed.isDirty && ed.isDirty()) snapshot(null); }, cfg.autoSnapshotMs);
        ed.on('destroy', function () { clearInterval(timer); });
      }

      var ready = srv ? refresh() : Promise.resolve(list);

      return {
        snapshot: snapshot,
        list: function () { return list.map(function (r) { return { id: r.id, label: r.label, at: r.at }; }); },
        restore: restore,
        compare: compare,
        remove: remove,
        refresh: refresh,
        ready: ready
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/track-changes/aurora-track-changes.js ===== */
/* Plugin: tracked changes. While it is on, typed text is marked as an insertion (<ins>) and
 * deleted text stays in the document as a deletion (<del>), so a reviewer can accept or reject
 * each change. It is off by default: with it off, the editor behaves exactly as before.
 *
 * Options: {enabled: false, author: '', onChange: fn(on)}
 * Methods: enabled(), setEnabled(on), toggle(), changes(), accept(el), reject(el),
 *          acceptAll(), rejectAll(), next(), prev(), clearEmptyMarks()
 * Command: 'trackChanges' (toolbar button; also reachable through the plugin API).
 *
 * Saved HTML keeps <ins> and <del> while tracking is on, because they are the record of changes.
 * Accept all removes the deletions and keeps the insertions as plain text.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      trackChanges: 'Track changes', trackOn: 'Track changes on', trackOff: 'Track changes off',
      trackAccept: 'Accept', trackReject: 'Reject', trackAcceptAll: 'Accept all', trackRejectAll: 'Reject all',
      trackNext: 'Next change', trackPrev: 'Previous change', trackNone: 'No changes to review.',
      trackInserted: 'Inserted', trackDeleted: 'Deleted'
    },
    de: {
      trackChanges: 'Änderungen verfolgen', trackOn: 'Änderungen verfolgen an', trackOff: 'Änderungen verfolgen aus',
      trackAccept: 'Annehmen', trackReject: 'Ablehnen', trackAcceptAll: 'Alle annehmen', trackRejectAll: 'Alle ablehnen',
      trackNext: 'Nächste Änderung', trackPrev: 'Vorherige Änderung', trackNone: 'Keine Änderungen zu prüfen.',
      trackInserted: 'Eingefügt', trackDeleted: 'Gelöscht'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'track-changes',
    displayName: 'Track changes',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: false, author: '', onChange: null }, opts || {});
      var on = !!cfg.enabled;
      var editable = ed.editable;

      // ---- recording -------------------------------------------------------------------------
      // beforeinput fires before the browser changes the DOM. Typed text is wrapped after the
      // browser inserts it; deletions are wrapped instead of being removed.
      var insertMark = null; // { node, offset } where the typed run starts

      editable.addEventListener('beforeinput', function (e) {
        if (!on) return;
        var type = e.inputType || '';
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var range = sel.getRangeAt(0);
        if (!editable.contains(range.startContainer)) return;

        if (type.indexOf('insert') === 0) {
          // Record where the typed text will start, then let the browser insert it.
          insertMark = { node: range.startContainer, offset: range.startOffset };
          // Typing inside a deletion would put new text inside it: step past the deletion first.
          var del = closestMark(range.startContainer, 'DEL');
          if (del) {
            // Typing inside a deletion: cancel the browser insert and add the typed text as one tracked
            // insertion just after the whole deletion run, with the caret after it. This covers a single
            // character, several characters, and paste, so the text lands in the same place each time.
            var text = e.data != null ? e.data : (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
            if (text) {
              e.preventDefault();
              var after = endOfDeletionRun(del);
              var ins = document.createElement('ins');
              if (author()) ins.setAttribute('data-author', author());
              ins.appendChild(document.createTextNode(text));
              var pos = document.createRange(); pos.setStartAfter(after); pos.collapse(true);
              sel.removeAllRanges(); sel.addRange(pos);
              ed.insertNode(ins);
              placeCaretAfter(ins);
              ed.afterEdit();
              insertMark = null;
            } else {
              // Nothing to insert as text (for example a paste of non-text data): move the caret past the deletion.
              var past = document.createRange(); past.setStartAfter(endOfDeletionRun(del)); past.collapse(true);
              sel.removeAllRanges(); sel.addRange(past);
              insertMark = { node: past.startContainer, offset: past.startOffset };
            }
          }
          return;
        }

        if (type.indexOf('delete') === 0) {
          // Keep the text: wrap what the delete would remove in <del>, then move past it.
          e.preventDefault();
          markDeletion(range, type);
        }
      });

      // A paste does not go through beforeinput (the core paste handler inserts the text itself), so the
      // typing branch above never sees it. Handle a paste that lands inside a deletion here: insert the
      // pasted text as one tracked <ins> after the deletion run, the same as typing does.
      if (ed.addPasteHandler) {
        ed.addPasteHandler(function (ctx) {
          if (!on || !ctx.text) return false;
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount) return false;
          var range = sel.getRangeAt(0);
          if (!editable.contains(range.startContainer)) return false;
          var del = closestMark(range.startContainer, 'DEL');
          if (!del) return false;
          var after = endOfDeletionRun(del);
          var ins = document.createElement('ins');
          if (author()) ins.setAttribute('data-author', author());
          // Keep line breaks as they are in plain text, as the core paste does.
          var lines = ctx.text.replace(/\r\n?/g, '\n').split('\n');
          lines.forEach(function (line, idx) {
            if (idx) ins.appendChild(document.createElement('br'));
            ins.appendChild(document.createTextNode(line));
          });
          var pos = document.createRange(); pos.setStartAfter(after); pos.collapse(true);
          sel.removeAllRanges(); sel.addRange(pos);
          ed.insertNode(ins);
          placeCaretAfter(ins);
          ed.afterEdit();
          return true;
        });
      }

      // After the browser has inserted the typed text, wrap exactly that text in <ins>.
      editable.addEventListener('input', function (e) {
        if (!on || !insertMark) return;
        var mark = insertMark; insertMark = null;
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        var end = sel.getRangeAt(0);
        // The typed run is the text between the recorded start and the caret now.
        var r = document.createRange();
        try {
          r.setStart(mark.node, mark.offset);
          r.setEnd(end.startContainer, end.startOffset);
        } catch (err) { return; }
        if (r.collapsed && e.data && end.startContainer.nodeType === 3 && end.startOffset >= e.data.length) {
          // Typing into an empty block replaces the placeholder <br> and can leave the caret in a
          // new text node, so the recorded mark no longer spans the typed text. Wrap the characters
          // that were just typed instead, ending at the caret.
          r.setStart(end.startContainer, end.startOffset - e.data.length);
          r.setEnd(end.startContainer, end.startOffset);
        }
        if (r.collapsed) return;
        if (closestMark(r.commonAncestorContainer, 'INS')) return;
        // Engines differ in how they insert typed text: Chromium and WebKit extend one text node,
        // Firefox starts a new one per keystroke. Without this, a word typed in Firefox becomes one
        // <ins> per character. Join the run into the insertion immediately before it.
        var firstNode = r.startContainer.nodeType === 3
          ? r.startContainer
          : r.startContainer.childNodes[r.startOffset];
        var before = firstNode ? firstNode.previousSibling : null;
        if (before && before.nodeName === 'INS' && (before.getAttribute('data-author') || '') === author() && !before.querySelector('ins')) {
          before.appendChild(r.extractContents());
          // extractContents can leave an empty text node between the marks; drop it.
          if (firstNode && firstNode.nodeType === 3 && firstNode.data === '' && firstNode.parentNode) firstNode.parentNode.removeChild(firstNode);
          placeCaretAfter(before);
          ed.afterEdit();
          return;
        }
        wrapRange(r, 'ins');
        placeCaretAfter(editable.querySelector('ins:last-of-type') || editable);
        ed.afterEdit();
      });

      // ---- marking helpers -------------------------------------------------------------------
      function author() { return cfg.author || ''; }

      // The last <del> of a run of adjacent deletions that starts at `del` (only whitespace-free siblings
      // are joined, so a deletion followed by a normal word stops the run there).
      function endOfDeletionRun(del) {
        var last = del;
        while (last.nextSibling && last.nextSibling.nodeName === 'DEL' && sameAuthor(last.nextSibling, del)) {
          last = last.nextSibling;
        }
        return last;
      }

      function sameAuthor(a, b) {
        return (a.getAttribute('data-author') || '') === (b.getAttribute('data-author') || '');
      }

      // Join a new deletion into the deletion just before or after it, so one deleted word is one mark.
      function joinDeletion(el) {
        // Splitting a text node leaves empty text nodes between marks; drop them so the marks are siblings.
        var parent = el.parentNode;
        if (parent) {
          Array.prototype.slice.call(parent.childNodes).forEach(function (n) {
            if (n.nodeType === 3 && n.data === '') parent.removeChild(n);
          });
        }
        var prev = el.previousSibling;
        if (prev && prev.nodeName === 'DEL' && sameAuthor(prev, el)) {
          while (el.firstChild) prev.appendChild(el.firstChild);
          el.parentNode.removeChild(el);
          el = prev;
        }
        var next = el.nextSibling;
        if (next && next.nodeName === 'DEL' && sameAuthor(next, el)) {
          while (next.firstChild) el.appendChild(next.firstChild);
          next.parentNode.removeChild(next);
        }
        // Merging moves the characters over as separate text nodes; one node keeps the text simple to edit.
        el.normalize();
        return el;
      }

      function closestMark(node, tag) {
        var n = node && node.nodeType === 3 ? node.parentNode : node;
        while (n && n !== editable) { if (n.nodeName === tag) return n; n = n.parentNode; }
        return null;
      }

      function placeCaretAfter(el) {
        var r = document.createRange();
        r.setStartAfter(el); r.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      }

      // Mark the characters a delete would remove as <del>, and move the caret past them, so
      // the text stays visible and can be accepted or rejected later.
      function markDeletion(range, type) {
        var forward = type === 'deleteContentForward' || type === 'deleteWordForward';
        var r = range.cloneRange();
        if (!r.collapsed) {
          // A selection: mark the whole selection.
          wrapRange(r, 'del');
          return;
        }
        var node = range.startContainer;
        if (node.nodeType !== 3) return;
        var len = 1;
        var start = forward ? range.startOffset : Math.max(0, range.startOffset - len);
        var end = forward ? Math.min(node.length, range.startOffset + len) : range.startOffset;
        if (end <= start) return;
        var target = document.createRange();
        target.setStart(node, start); target.setEnd(node, end);
        // Joining merges this character into the deletion beside it (one word, one mark).
        var mark = joinDeletion(wrapRange(target, 'del'));
        // Put the caret inside a text node next to the mark, so the next keystroke is handled on text.
        // Setting it on the parent element instead left the following Backspace with nothing to act on.
        var caret = document.createRange();
        if (forward) {
          var nextText = mark.nextSibling;
          if (nextText && nextText.nodeType === 3) caret.setStart(nextText, 0);
          else caret.setStartAfter(mark);
        } else {
          var prevText = mark.previousSibling;
          if (prevText && prevText.nodeType === 3) caret.setStart(prevText, prevText.length);
          else caret.setStartBefore(mark);
        }
        caret.collapse(true);
        var s = window.getSelection(); if (s) { s.removeAllRanges(); s.addRange(caret); }
        ed.afterEdit();
      }

      function wrapRange(range, tag) {
        var el = document.createElement(tag);
        if (author()) el.setAttribute('data-author', author());
        try {
          range.surroundContents(el);
        } catch (err) {
          // The range splits elements: wrap the text nodes one by one.
          var walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
          var nodes = []; var n;
          while ((n = walker.nextNode())) if (range.intersectsNode(n)) nodes.push(n);
          nodes.forEach(function (t) {
            var sub = document.createRange();
            sub.selectNodeContents(t);
            if (t === range.startContainer) sub.setStart(t, range.startOffset);
            if (t === range.endContainer) sub.setEnd(t, range.endOffset);
            var w = document.createElement(tag);
            if (author()) w.setAttribute('data-author', author());
            sub.surroundContents(w);
          });
        }
        return el;
      }

      // ---- review ----------------------------------------------------------------------------
      function changes() {
        return Array.prototype.slice.call(editable.querySelectorAll('ins, del'));
      }

      function accept(el) {
        if (!el) return;
        if (el.nodeName === 'DEL') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function reject(el) {
        if (!el) return;
        if (el.nodeName === 'INS') el.parentNode.removeChild(el);
        else unwrap(el);
        ed.afterEdit();
      }

      function unwrap(el) {
        var parent = el.parentNode;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
        parent.normalize();
      }

      function acceptAll() {
        changes().forEach(function (el) { if (el.parentNode) accept(el); });
      }

      function rejectAll() {
        changes().forEach(function (el) { if (el.parentNode) reject(el); });
      }

      function clearEmptyMarks() {
        editable.querySelectorAll('ins, del').forEach(function (el) {
          if (!el.textContent) el.parentNode.removeChild(el);
        });
      }

      function step(direction) {
        var list = changes();
        if (!list.length) return null;
        var sel = window.getSelection();
        var anchor = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
        var idx = -1;
        for (var i = 0; i < list.length; i++) {
          if (anchor && list[i].contains(anchor)) { idx = i; break; }
        }
        var next = direction > 0 ? (idx + 1) % list.length : (idx <= 0 ? list.length - 1 : idx - 1);
        if (idx === -1 && direction > 0) next = 0;
        var target = list[next];
        target.scrollIntoView({ block: 'nearest' });
        var r = document.createRange(); r.selectNodeContents(target);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        return target;
      }

      // ---- on / off --------------------------------------------------------------------------
      function setEnabled(value) {
        on = !!value;
        editable.classList.toggle('aurora-tracking-on', on);
        // Refresh the toolbar so the button shows the current state (aria-pressed) at once.
        if (ed._updateButtonStates) ed._updateButtonStates();
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        ed.emit('trackchanges', { enabled: on });
        return on;
      }

      ed.addCommand({
        name: 'trackChanges', group: 'review', icon: 'track', text: 'trackChanges',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); },
        changes: changes,
        accept: accept,
        reject: reject,
        acceptAll: acceptAll,
        rejectAll: rejectAll,
        next: function () { return step(1); },
        prev: function () { return step(-1); },
        clearEmptyMarks: clearEmptyMarks
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/comments/aurora-comments.js ===== */
/* Plugin: comments. Attach a note to the selected text. The anchor is a <span>
 * with an id of the form "aurora-c-<n>", so it survives the sanitizer and
 * getHTML()/setHTML(). The notes themselves are kept in the plugin's store, keyed
 * by that id, and can be saved with a storage adapter.
 *
 * Options:
 *   storage: null          {load(docId) -> {id: {text, author, at}}, save(docId, map)}
 *   docId: 'default'
 *   author: 'You'          name recorded on new comments
 *   onChange: fn(list)
 * Also exposes api.add(text), api.list(), api.remove(id), api.resolve(id), api.count().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { comments: 'Comments', commentAdd: 'Add comment', commentPrompt: 'Comment on the selected text',
          commentNone: 'Select text to comment on.', commentEmpty: 'No comments yet.',
          commentRemove: 'Remove', commentResolve: 'Resolve', commentAdded: 'Comment added.' },
    de: {
      comments: 'Kommentare',
      commentAdd: 'Kommentar hinzufügen',
      commentPrompt: 'Kommentar zum markierten Text',
      commentNone: 'Markieren Sie Text, den Sie kommentieren möchten.',
      commentEmpty: 'Noch keine Kommentare.',
      commentRemove: 'Entfernen',
      commentResolve: 'Erledigt',
      commentAdded: 'Kommentar hinzugefügt.'
    }
  };

  var PREFIX = 'aurora-c-';

  AuroraDocs.registerPlugin({
    name: 'comments',
    displayName: 'Comments',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ storage: null, docId: 'default', author: 'You', onChange: null }, opts || {});
      var store = cfg.storage && typeof cfg.storage.load === 'function' ? (cfg.storage.load(cfg.docId) || {}) : {};
      var seq = Object.keys(store).reduce(function (m, k) {
        var n = parseInt(k.slice(PREFIX.length), 10); return isNaN(n) ? m : Math.max(m, n);
      }, 0);

      function persist() {
        if (cfg.storage && typeof cfg.storage.save === 'function') cfg.storage.save(cfg.docId, Object.assign({}, store));
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, list());
      }

      function list() {
        return Object.keys(store).map(function (id) { return Object.assign({ id: id }, store[id]); });
      }

      // Wrap the current selection in a comment span, then store its note.
      // The dialog takes focus, so read the editor's own range (saved when the user selected),
      // not the live selection, which is inside the dialog by now.
      function add(text) {
        var range = ed._currentRange ? ed._currentRange() : null;
        if (!range || range.collapsed) {
          ed.notify(ed.t('commentNone'), 'error');
          return null;
        }
        var id = PREFIX + (++seq);
        ed._pushHistory();
        var span = document.createElement('span');
        span.id = id;
        span.className = 'aurora-comment';
        try {
          range.surroundContents(span);
        } catch (e) {
          // A selection that crosses element boundaries can't be wrapped directly; wrap its contents.
          span.appendChild(range.extractContents());
          range.insertNode(span);
        }
        store[id] = { text: String(text || '').trim(), author: cfg.author, at: Date.now(), resolved: false };
        ed.afterEdit();
        persist();
        ed.notify(ed.t('commentAdded'), 'info');
        return id;
      }

      function remove(id) {
        if (!store[id]) return false;
        delete store[id];
        var span = ed.editable.querySelector('#' + id);
        if (span) {
          while (span.firstChild) span.parentNode.insertBefore(span.firstChild, span);
          span.parentNode.removeChild(span);
        }
        ed.afterEdit();
        persist();
        return true;
      }

      function resolve(id) {
        if (!store[id]) return false;
        store[id].resolved = !store[id].resolved;
        persist();
        return true;
      }

      // The note is entered in a dialog, not window.prompt, so it matches the editor's
      // look, is keyboard accessible, and does not block the page.
      ed.registerModal('comment', function (dlg) {
        var field = document.createElement('textarea');
        field.className = 'aurora-comment-field';
        field.rows = 3;
        field.setAttribute('aria-label', ed.t('commentPrompt'));
        // Wrap the label and field in the shared field layout, so the textarea lines up with
        // its label and fills the dialog like the other dialog fields.
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = ed.t('commentPrompt');
        label.htmlFor = 'aurora-comment-' + Math.random().toString(36).slice(2, 8);
        field.id = label.htmlFor;
        wrap.appendChild(label);
        wrap.appendChild(field);
        dlg.body.appendChild(wrap);
        var addBtn = document.createElement('button');
        addBtn.type = 'button'; addBtn.className = 'aurora-primary'; addBtn.textContent = ed.t('commentAdd');
        addBtn.addEventListener('click', function () {
          var text = field.value.trim();
          if (!text) { field.focus(); return; }
          dlg.close();
          add(text);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(addBtn);
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'comment', group: 'insert', label: 'commentAdd', type: 'button',
        run: function () {
          var sel = window.getSelection();
          if (!sel || !sel.rangeCount || sel.isCollapsed || !ed.editable.contains(sel.anchorNode)) {
            ed.notify(ed.t('commentNone'), 'error');
            return;
          }
          ed._saveSelectionForUI && ed._saveSelectionForUI();
          ed.openModal('comment', { title: 'commentAdd' });
        }
      });

      ed.addCommand({
        name: 'commentList', group: 'view', type: 'popover', label: 'comments', panelRole: 'group',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-comments aurora-palette-title-wrap' });
          var items = list();
          if (!items.length) {
            wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: ed.t('commentEmpty') }));
            return wrap;
          }
          items.forEach(function (c) {
            var row = AuroraDocs.make('div', { class: 'aurora-comment-row' + (c.resolved ? ' is-resolved' : '') });
            row.appendChild(AuroraDocs.make('div', { class: 'aurora-comment-text', text: c.text }));
            row.appendChild(AuroraDocs.make('div', { class: 'aurora-cm-title', text: c.author + (c.resolved ? ' · ✓' : '') }));
            var res = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentResolve') });
            var rm = AuroraDocs.make('button', { type: 'button', class: 'aurora-popover-item', text: ed.t('commentRemove') });
            res.addEventListener('mousedown', function (e) { e.preventDefault(); });
            rm.addEventListener('mousedown', function (e) { e.preventDefault(); });
            res.addEventListener('click', function () { resolve(c.id); ed._closePopover(); });
            rm.addEventListener('click', function () { remove(c.id); ed._closePopover(); });
            row.appendChild(res); row.appendChild(rm);
            wrap.appendChild(row);
          });
          return wrap;
        }
      });

      return {
        add: add,
        list: list,
        remove: remove,
        resolve: resolve,
        count: function () { return Object.keys(store).length; }
      };
    },
    destroy: function () { /* the toolbar buttons are removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/limit/aurora-limit.js ===== */
/* Plugin: character or word limit. Caps how long the document may be and shows
 * the count against the limit. Input that would go over the limit is refused
 * and the user is told why, so the editor never holds more than the cap.
 *
 * Options:
 *   mode: 'characters' | 'words'   what to count (default 'characters')
 *   max: 500                       the limit
 *   warnAt: 0.9                    show a warning at this fraction of the limit
 *   onLimit: fn(stats)             called when input is refused
 * Also exposes api.count(), api.remaining(), api.max().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { limitChars: 'Characters', limitWords: 'Words', limitOf: '{count} of {max} {unit}',
          limitReached: 'Limit reached: the document is at {max} {unit}.' },
    de: {
      limitChars: 'Zeichen',
      limitWords: 'Wörter',
      limitOf: '{count} von {max} {unit}',
      limitReached: 'Grenze erreicht: Das Dokument hat {max} {unit}.'
    }
  };

  function countOf(ed, mode) {
    // Count the characters in the content, not the layout: innerText adds line breaks
    // between blocks that the user never typed. Code view has no contenteditable, so it
    // falls back to the source text.
    var text = ed.mode === 'code' ? ed.getText() : ed.editable.textContent;
    text = text.replace(/\u200B/g, '');
    if (mode === 'words') {
      var t = text.trim();
      return t ? t.split(/\s+/).length : 0;
    }
    return text.length;
  }

  AuroraDocs.registerPlugin({
    name: 'limit',
    displayName: 'Character limit',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ mode: 'characters', max: 500, warnAt: 0.9, onLimit: null }, opts || {});
      var unit = cfg.mode === 'words' ? ed.t('limitWords') : ed.t('limitChars');

      var el = document.createElement('span');
      el.className = 'aurora-limit';
      el.setAttribute('aria-live', 'off');
      ed.statusExtra.parentNode.insertBefore(el, ed.statusExtra);

      var warned = false;

      function current() { return countOf(ed, cfg.mode); }

      function paint() {
        var n = current();
        var text = ed.t('limitOf', { count: n, max: cfg.max, unit: unit });
        el.textContent = text + ' · ';
        var atWarn = n >= cfg.max * cfg.warnAt && n < cfg.max;
        el.classList.toggle('is-warning', atWarn);
        el.classList.toggle('is-full', n >= cfg.max);
        // The counter is aria-live off because it changes on every keystroke. Announce the warning
        // threshold once instead, through the editor's polite status slot.
        if (atWarn && !warned) { warned = true; ed.notify(text, 'info'); }
        else if (!atWarn) warned = false;
      }

      function selectedLength() {
        var sel = window.getSelection && window.getSelection();
        if (!sel || sel.isCollapsed || !ed.editable.contains(sel.anchorNode)) return 0;
        var t = sel.toString();
        return cfg.mode === 'words' ? (t.trim() ? t.trim().split(/\s+/).length : 0) : t.length;
      }

      // Refuse an edit that would go over the limit. Checked on beforeinput for typing
      // and on paste, so the document never exceeds the cap.
      function wouldExceed(extra) {
        return current() + extra > cfg.max;
      }

      ed.editable.addEventListener('beforeinput', function (e) {
        if (!e.data && e.inputType !== 'insertFromPaste' && e.inputType !== 'insertFromDrop') return;
        var added = e.data ? (cfg.mode === 'words' ? 1 : e.data.length) : 0;
        // Typing over a selection replaces it, so only the net growth counts against the limit.
        var replaced = selectedLength();
        if (added && wouldExceed(Math.max(0, added - replaced))) {
          e.preventDefault();
          refuse();
        }
      });

      // Paste goes through the editor's paste pipeline, which inserts the text unless a
      // handler returns true. Returning true here refuses an over-limit paste before insertion.
      ed.addPasteHandler(function (ctx) {
        var clip = ctx.text || '';
        if (!clip) return false;
        var added = cfg.mode === 'words' ? clip.trim().split(/\s+/).filter(Boolean).length : clip.length;
        if (wouldExceed(Math.max(0, added - selectedLength()))) {
          refuse();
          return true;
        }
        return false;
      });

      function refuse() {
        var stats = { count: current(), max: cfg.max, mode: cfg.mode };
        ed.notify(ed.t('limitReached', { max: cfg.max, unit: unit }), 'error');
        if (typeof cfg.onLimit === 'function') cfg.onLimit.call(ed, stats);
        ed.emit('limit', stats);
      }

      ed.on('change', paint);
      ed.on('ready', paint);
      paint();

      return {
        count: current,
        remaining: function () { return Math.max(0, cfg.max - current()); },
        max: function () { return cfg.max; }
      };
    },
    destroy: function () { /* the status element is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/markdown/aurora-markdown.js ===== */
/* Plugin: Markdown import and export. Converts the document to Markdown, or
 * replaces it with Markdown text. Covers the common subset: headings, paragraphs,
 * bold, italic, strikethrough (~~text~~ or --text--), inline code, code blocks, links, bare URLs,
 * task lists, footnotes, images, bullet
 * and numbered lists, blockquotes and horizontal rules.
 *
 * Imported HTML goes through the editor's sanitizer before it is inserted, so a
 * Markdown file cannot inject script or unsafe links.
 *
 * Options: {onExport: fn(markdown)}
 * Also exposes api.toMarkdown(), api.fromMarkdown(md), api.importMarkdown(md).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { mdTitle: 'Markdown', mdExport: 'Export Markdown', mdImport: 'Import Markdown',
          mdImportHint: 'Paste Markdown below. It replaces the current content.',
          mdDone: 'Markdown imported.', mdExported: 'Markdown copied to the clipboard.',
          mdApply: 'Import', mdCancel: 'Cancel',
          mdRef: 'Markdown syntax', mdRefTitle: 'Markdown syntax reference',
          mdRefHint: 'Type the Markdown in the first column. The second column shows what it becomes. Bold, italic, strikethrough and code convert as you type the closing marker. Some elements convert on Enter; others when the block is complete.',
          mdRefType: 'You type', mdRefGet: 'You get', mdRefLive: 'Converts', mdRefLiveYes: 'On Enter', mdRefLiveInline: 'As you type', mdRefLiveBlock: 'When complete', mdRefLiveNo: 'Not converted',
          mdRefLimits: 'Limits', mdRefLimitsList: 'Footnotes are converted on import and export, not while typing. Task boxes can be ticked in the editor. HTML tags are shown as text unless HTML is allowed.',
          mdRefClose: 'Close' },
    de: {
      mdTitle: 'Markdown',
      mdExport: 'Markdown exportieren',
      mdImport: 'Markdown importieren',
      mdImportHint: 'Fügen Sie unten Markdown ein. Der aktuelle Inhalt wird ersetzt.',
      mdDone: 'Markdown importiert.',
      mdExported: 'Markdown in die Zwischenablage kopiert.',
      mdApply: 'Importieren',
      mdCancel: 'Abbrechen',
      mdRef: 'Markdown-Syntax',
      mdRefTitle: 'Markdown-Syntax-Übersicht',
      mdRefHint: 'Geben Sie das Markdown in der ersten Spalte ein. Die zweite Spalte zeigt, was daraus wird. Fett, kursiv, durchgestrichen und Code werden umgewandelt, sobald Sie das schließende Zeichen tippen. Manche Elemente werden mit Enter umgewandelt, andere, sobald der Block vollständig ist.',
      mdRefType: 'Sie tippen', mdRefGet: 'Sie erhalten', mdRefLive: 'Umwandlung', mdRefLiveYes: 'Mit Enter', mdRefLiveInline: 'Beim Tippen', mdRefLiveBlock: 'Wenn vollständig', mdRefLiveNo: 'Nicht umgewandelt',
      mdRefLimits: 'Einschränkungen', mdRefLimitsList: 'Fußnoten werden beim Import und Export umgewandelt, nicht beim Tippen. Aufgabenkästchen lassen sich im Editor anklicken. HTML-Tags werden als Text angezeigt, sofern HTML nicht erlaubt ist.',
      mdRefClose: 'Schließen'
    }
  };

  var core = window.AuroraMarkdown;

  function fromMarkdown(md, opts) { return core.toHtml(md, opts); }
  function toMarkdown(root) { return core.toMarkdown(root); }

  // ---------- Live conversion on Enter ----------
  // Only a line that completes a construct is converted, so typing mid-line is never touched.
  // The trigger set is deliberately small: a heading, a rule, a table row, a closed fence, or a blank bullet.
  function completeBlockText(text, opts) {
    var t = text.replace(/\u200B/g, '');
    if (/^ {0,3}#{1,6}\s+\S/.test(t)) return 'heading';
    if (/^ {0,3}([-*_])(\s*\1){2,}\s*$/.test(t)) return 'rule';
    if (/^\s*\|.*\|\s*$/.test(t) && t.indexOf('|', 1) !== -1) return 'table';
    if (/^\s*```\s*$/.test(t)) return 'fence-close';
    // A blank line ends a list. So does an empty bullet (`- ` with no text): Enter on it means
    // "I am done", so the list converts. Enter on an item with text starts the next item instead.
    if (opts && opts.listEnd && (/^\s*$/.test(t) || /^\s*(?:[-*+]|\d+[.)])\s*$/.test(t))) return 'list-end';
    // A line that is one whole link, image, quote or bare URL converts on Enter. The whole line must be
    // the construct, so a sentence that merely contains a link stays as typed.
    if (/^\s*>\s+\S/.test(t)) return 'inline-line';
    if (/^\s*\[[^\]\n]+\]\((?:[^()\s]|\([^()\s]*\))+\)\s*$/.test(t)) return 'inline-line';
    if (/^\s*!\[[^\]\n]*\]\((?:[^()\s]|\([^()\s]*\))+\)\s*$/.test(t)) return 'inline-line';
    if (/^\s*https?:\/\/\S+\s*$/.test(t)) return 'inline-line';
    // A line that is one complete element (<div ...>text</div>), or a lone void tag such as <hr>.
    if (opts && opts.allowHtml && (/^\s*<([a-zA-Z][a-zA-Z0-9-]*)(\s[^<>]*)?>[^<]*<\/\1\s*>\s*$/.test(t) || /^\s*<(hr|br|img)(\s[^<>]*)?\/?>\s*$/i.test(t))) return 'html';
    return null;
  }

  // Live inline conversion. When a closing marker is typed (** * _ ~~ `), the text it closes is converted
  // to bold, italic, underscore emphasis, strikethrough or code, with the caret kept after it. Only the
  // text node in the current paragraph is changed. Undo restores the typed text.
  var INLINE_RULES = [
    { re: /\*\*([^*\n]+?)\*\*$/, tag: 'strong' },
    { re: /~~([^~\n]+?)~~$/, tag: 'del' },
    { re: /(^|[^\w-])--(?=\S)([^\n]*?\S)--$/, tag: 'del', group: 2, lead: 1 },
    { re: /`([^`\n]+?)`$/, tag: 'code' },
    // A marker that is backslash-escaped (\*) is literal, so the lead character must not be a backslash.
    { re: /(^|[^*\w\\])\*([^*\n]+?)\*$/, tag: 'em', group: 2, lead: 1 }
  ];
  function enableInlineLive(ed) {
    ed.editable.addEventListener('input', function (e) {
      if (e.inputType !== 'insertText' || !e.data) return;
      if (ed.mode !== 'wysiwyg') return;
      if (e.data !== '*' && e.data !== '~' && e.data !== '`' && e.data !== '-') return;
      var r = ed._currentRange();
      if (!r || !r.collapsed) return;
      var node = r.startContainer;
      if (node.nodeType !== 3) return;
      var block = node.parentNode;
      while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|BLOCKQUOTE|TD|TH)$/.test(block.nodeName)) block = block.parentNode;
      if (!block || block === ed.editable || block.closest('pre,code')) return;
      // Only convert when the caret is at the end of the typed text, so nothing after it is disturbed.
      if (node.textContent.length !== r.startOffset) return;
      var before = node.textContent.slice(0, r.startOffset);
      for (var i = 0; i < INLINE_RULES.length; i++) {
        var rule = INLINE_RULES[i];
        var m = rule.re.exec(before);
        if (!m) continue;
        var inner = m[rule.group || 1];
        var lead = rule.lead ? m[rule.lead] : '';
        var start = m.index + lead.length;
        // Do not convert an empty marker pair such as "**" or a lone marker.
        if (!inner || /^\s|\s$/.test(inner)) continue;
        var el = document.createElement(rule.tag);
        el.textContent = inner;
        var pre = node.textContent.slice(0, start);
        ed._pushHistory();
        var parent = node.parentNode;
        var after = document.createTextNode('\u200B');
        var before2 = document.createTextNode(pre);
        parent.replaceChild(after, node);
        parent.insertBefore(el, after);
        parent.insertBefore(before2, el);
        if (!before2.textContent) parent.removeChild(before2);
        var caret = document.createRange();
        caret.setStart(after, 1);
        caret.collapse(true);
        ed._setSelectionRange(caret);
        ed.afterEdit();
        return;
      }
    });
  }

  // Clicking a task box ticks or unticks it. The change is a normal edit, so it marks the document dirty.
  function enableTaskToggle(ed) {
    ed.editable.addEventListener('click', function (e) {
      var box = e.target;
      if (!box || !box.classList || !box.classList.contains('task-box')) return;
      var li = box.parentNode;
      if (!li || li.nodeName !== 'LI') return;
      ed._pushHistory();
      li.classList.toggle('task-done');
      ed.afterEdit();
    });
  }

  function enableLiveConvert(ed, opts) {
    ed.editable.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (ed.mode !== 'wysiwyg') return;
      var r = ed._currentRange();
      if (!r || !r.collapsed) return;

      // The block the caret is in (a paragraph, heading, list item, table cell or code block).
      var block = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
      while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|PRE|BLOCKQUOTE)$/.test(block.nodeName)) block = block.parentNode;
      if (!block || block === ed.editable) return;
      if (block.nodeName === 'PRE' || block.closest('pre')) return; // code is never converted

      // Text of the block up to the caret, as typed.
      var before = document.createRange();
      before.selectNodeContents(block);
      before.setEnd(r.startContainer, r.startOffset);
      // Only convert when the caret is at the end of the block. Enter in the middle of a line
      // must keep its normal behaviour, or the text after the caret would be left behind.
      var after = document.createRange();
      after.setStart(r.startContainer, r.startOffset);
      after.setEnd(block, block.childNodes.length);
      if (after.toString().replace(/\u200B/g, '').length > 0) return;
      var typed = before.toString().replace(/\u200B/g, '');

      // Enter on a list item with text starts the next item: a new line that begins with the
      // same bullet, with the caret after it. The list stays open until an empty bullet or a blank line.
      var item = /^(\s*)([-*+]|\d+[.)])\s+\S/.exec(typed);
      if (item && block.nodeName === 'P') {
        var bullet = /^\d/.test(item[2]) ? (parseInt(item[2], 10) + 1) + item[2].slice(String(parseInt(item[2], 10)).length) : item[2];
        e.preventDefault();
        ed._pushHistory();
        var next = document.createElement('p');
        // A non-breaking space after the bullet: a normal trailing space collapses when the next
        // character is typed, so "- " would become "-two". It is still a space in the Markdown.
        next.textContent = item[1] + bullet + '\u00A0';
        block.parentNode.insertBefore(next, block.nextSibling);
        var caretNext = document.createRange();
        caretNext.setStart(next.firstChild, next.firstChild.length);
        caretNext.collapse(true);
        ed._setSelectionRange(caretNext);
        ed.afterEdit();
        return;
      }
      var kind = completeBlockText(typed, Object.assign({}, opts, { listEnd: true }));
      if (!kind) return;

      var html = null;
      if (kind === 'heading' || kind === 'rule' || kind === 'inline-line') {
        html = fromMarkdown(typed, opts);
      } else if (kind === 'html') {
        // A single HTML block line. Without allowHtml the line stays text, so this branch only runs when enabled.
        html = fromMarkdown(typed, opts);
      } else if (kind === 'list-end') {
        // The list ends on an empty line. Convert the run of list items above the caret, nested by indentation.
        var LIST = /^\s*(?:[-*+]|\d+[.)])\s+\S/;
        var items = [];
        var pv = block.previousElementSibling;
        while (pv && pv.nodeName === 'P' && LIST.test(pv.textContent.replace(/\u200B/g, ''))) {
          items.unshift(pv);
          pv = pv.previousElementSibling;
        }
        if (!items.length) return;
        // Typed indentation comes back as alternating non-breaking and normal spaces. Treat a
        // non-breaking space as a normal one so an indented "- item" nests under its parent.
        // A list item keeps only its text. Drop a bullet typed twice ("- - item") so the converter sees one marker.
        var itemLines = items.map(function (n) {
          return n.textContent.replace(/\u200B/g, '').replace(/\u00A0/g, ' ').replace(/^(\s*)(?:[-*+]|\d+[.)])\s+(?=(?:[-*+]|\d+[.)])\s)/, '$1');
        });
        html = fromMarkdown(itemLines.join('\n'), opts);
        // The converted list replaces the items. Keep the first item as the anchor for the swap below,
        // and remove only the rest. The swap then removes the anchor with replaceChild.
        block = items[0];
        items.slice(1).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        // An empty bullet under the caret is the Enter that ends the list. It is not part of the
        // converted list, so remove its line as well.
        if (/^\s*(?:[-*+]|\d+[.)])\s*$/.test(typed) && r.startContainer && block !== r.startContainer) {
          var emptyLine = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
          while (emptyLine && emptyLine.parentNode !== ed.editable) emptyLine = emptyLine.parentNode;
          if (emptyLine && emptyLine !== items[0] && emptyLine.parentNode) emptyLine.parentNode.removeChild(emptyLine);
        }
      } else if (kind === 'fence-close') {
        // Convert the code block the closing fence completes: the lines above it, back to the opening fence.
        var fence = [block];
        var fp = block.previousElementSibling;
        var opened = false;
        while (fp && fp.nodeName === 'P') {
          var ft = fp.textContent.replace(/\u200B/g, '');
          fence.unshift(fp);
          if (/^\s*```/.test(ft)) { opened = true; break; }
          fp = fp.previousElementSibling;
        }
        if (!opened || fence.length < 2) return;
        var fenceLines = fence.map(function (n, idx) {
          return idx === fence.length - 1 ? typed : n.textContent.replace(/\u200B/g, '');
        });
        html = fromMarkdown(fenceLines.join('\n'), opts);
        block = fence[0];
        fence.slice(1).forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      } else if (kind === 'table') {
        // Convert the whole pipe table the caret is in. The rows are the consecutive
        // paragraphs above and including this one, and the table must have a separator row.
        // Collect the header, separator and body rows as typed paragraphs above the caret.
        var rows = [block];
        var prev = block.previousElementSibling;
        while (prev && prev.nodeName === 'P' && /^\s*\|.*\|\s*$/.test(prev.textContent.replace(/\u200B/g, ''))) {
          rows.unshift(prev);
          prev = prev.previousElementSibling;
        }
        // Need a header and a separator row. The separator row must be the second row.
        if (rows.length < 3) return;
        var sepRow = rows[1].textContent.replace(/\u200B/g, '');
        if (!/^\s*\|?\s*:?-{3,}/.test(sepRow) || !/\|/.test(sepRow)) return;
        // Use the text of each row as typed, not the caret's partial line.
        var lines = rows.map(function (n, idx) {
          return idx === rows.length - 1 ? typed : n.textContent.replace(/\u200B/g, '');
        });
        html = fromMarkdown(lines.join('\n'), opts);
        // Remove every row of the group; the converted table goes where the first row was.
        block = rows[0];
        rows.slice(1).forEach(function (row) { if (row.parentNode) row.parentNode.removeChild(row); });
      } else {
        return;
      }
      if (html === null) return;

      e.preventDefault();
      ed._pushHistory();
      var tpl = document.createElement('template');
      AuroraDocs.setHTML(tpl, ed.sanitize(html));
      var frag = tpl.content;
      var lastNode = frag.lastChild;
      block.parentNode.replaceChild(frag, block);

      // The caret goes into a new paragraph after the converted block, so the user can keep typing.
      var p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      if (lastNode && lastNode.parentNode) lastNode.parentNode.insertBefore(p, lastNode.nextSibling);
      else ed.editable.appendChild(p);
      var caret = document.createRange();
      caret.setStart(p, 0);
      caret.collapse(true);
      ed._setSelectionRange(caret);
      ed.afterEdit();
    });
  }

  // The reference lists each element with an example. The "you get" column is produced by the
  // converter when the dialog opens, so it always matches the code. "live" says how the element
  // is converted while typing: 'enter' (on Enter), 'block' (when the block is complete), or null.
  var REFERENCE = [
    { md: '# Title', name: 'heading', live: 'enter' },
    { md: '---', name: 'rule', live: 'enter' },
    { md: '**bold**', name: 'bold', live: 'inline' },
    { md: '*italic*', name: 'italic', live: 'inline' },
    { md: '~~strike~~ or --strike--', name: 'strikethrough', live: 'inline' },
    { md: '`code`', name: 'inline code', live: 'inline' },
    { md: '[link](https://example.com)', name: 'link', live: 'enter' },
    { md: 'https://example.com', name: 'bare URL', live: 'enter' },
    { md: '![alt text](https://example.com/image.png)', name: 'image', live: 'enter' },
    { md: '> quote', name: 'blockquote', live: 'enter' },
    { md: '- item one\n- item two', name: 'bullet list', live: 'enter' },
    { md: '- [ ] todo\n- [x] done', name: 'task list (converts when the list ends)', live: 'enter' },
    { md: 'Text[^1]\n\n[^1]: A note.', name: 'footnote (converts as a whole text, not while typing)', live: null },
    { md: '1. first\n2. second', name: 'numbered list', live: 'enter' },
    { md: '- outer\n    - inner', name: 'nested list (four spaces)', live: 'enter' },
    { md: '| Name | Qty |\n|:--|--:|\n| Pen | 2 |', name: 'table with alignment', live: 'block' },
    { md: '```js\nlet a = 1;\n```', name: 'code block with language', live: 'block' },
    { md: 'Use \\*stars\\* here', name: 'escaped character', live: null }
  ];

  function refRow(ed, item) {
    var tr = AuroraDocs.make('tr');
    var typed = AuroraDocs.make('td', null, [AuroraDocs.make('pre', { class: 'aurora-md-ref-src', text: item.md })]);
    var got = AuroraDocs.make('td');
    // The converter's output, sanitized as an insertion would be. Shown in a box, not the editor.
    var html = fromMarkdown(item.md, {});
    var box = AuroraDocs.make('div', { class: 'aurora-md-ref-out' });
    AuroraDocs.setHTML(box, ed.sanitize(html));
    got.appendChild(box);
    var liveText = item.live === 'enter' ? ed.t('mdRefLiveYes') : item.live === 'inline' ? ed.t('mdRefLiveInline') : item.live === 'block' ? ed.t('mdRefLiveBlock') : ed.t('mdRefLiveNo');
    var live = AuroraDocs.make('td', { text: liveText });
    tr.appendChild(typed); tr.appendChild(got); tr.appendChild(live);
    return tr;
  }

  function openReference(ed) {
    ed.registerModal('markdown-ref', function (dlg) {
      var hint = AuroraDocs.make('p', { text: ed.t('mdRefHint') });
      dlg.body.appendChild(hint);
      var head = AuroraDocs.make('tr', null, [
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefType') }),
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefGet') }),
        AuroraDocs.make('th', { scope: 'col', text: ed.t('mdRefLive') })
      ]);
      var rows = REFERENCE.map(function (item) { return refRow(ed, item); });
      var table = AuroraDocs.make('table', { class: 'aurora-md-ref' }, [
        AuroraDocs.make('thead', null, [head]),
        AuroraDocs.make('tbody', null, rows)
      ]);
      dlg.body.appendChild(table);
      var lim = AuroraDocs.make('p', { class: 'aurora-md-ref-limits' }, [
        AuroraDocs.make('strong', { text: ed.t('mdRefLimits') + ': ' }),
        document.createTextNode(ed.t('mdRefLimitsList'))
      ]);
      dlg.body.appendChild(lim);
      var close = AuroraDocs.make('button', { type: 'button', class: 'aurora-primary', text: ed.t('mdRefClose') });
      close.addEventListener('click', dlg.close);
      dlg.foot.appendChild(close);
      setTimeout(function () { close.focus(); }, 0);
    });
    ed.openModal('markdown-ref', { title: 'mdRefTitle' });
  }

  AuroraDocs.registerPlugin({
    name: 'markdown',
    displayName: 'Markdown',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ onExport: null, liveConvert: true, allowHtml: false }, opts || {});
      if (cfg.liveConvert) { enableLiveConvert(ed, { allowHtml: cfg.allowHtml }); enableInlineLive(ed); }
      enableTaskToggle(ed);

      // Export the document as the current profile writes it, not the live DOM: email loses its
      // classes and players, plain is text, and both match what save() would have stored.
      function profileRoot() {
        var probe = document.createElement('div');
        AuroraDocs.setHTML(probe, ed.getHTML());
        return probe;
      }
      function exportMd() {
        var md = toMarkdown(profileRoot());
        if (typeof cfg.onExport === 'function') cfg.onExport.call(ed, md);
        ed.emit('markdown:export', { markdown: md, markup: ed.markup });
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(md).then(function () { ed.notify(ed.t('mdExported'), 'info'); }, function () {});
        }
        return md;
      }

      function importMd(md) {
        ed._pushHistory();
        var html = fromMarkdown(md, { allowHtml: cfg.allowHtml });
        ed.setHTML(html);
        ed.afterEdit();
        ed.notify(ed.t('mdDone'), 'info');
      }

      ed.registerModal('markdown', function (dlg) {
        var hint = document.createElement('p');
        hint.textContent = ed.t('mdImportHint');
        var field = document.createElement('textarea');
        field.rows = 10;
        field.className = 'aurora-md-field';
        field.setAttribute('aria-label', ed.t('mdImport'));
        dlg.body.appendChild(hint);
        dlg.body.appendChild(field);
        var apply = document.createElement('button');
        apply.type = 'button'; apply.className = 'aurora-primary'; apply.textContent = ed.t('mdApply');
        apply.addEventListener('click', function () {
          var md = field.value;
          if (!md.trim()) { field.focus(); return; }
          dlg.close();
          importMd(md);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = ed.t('mdCancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(apply);
        setTimeout(function () { field.focus(); }, 0);
      });

      ed.addCommand({
        name: 'markdown', group: 'view', type: 'popover', label: 'mdTitle',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          wrap.appendChild(ed._listPopover([
            { label: ed.t('mdExport'), value: 'export' },
            { label: ed.t('mdImport'), value: 'import' },
            { label: ed.t('mdRef'), value: 'reference' }
          ], function (v) {
            if (v === 'export') exportMd();
            else if (v === 'reference') openReference(ed);
            else ed.openModal('markdown', { title: 'mdImport' });
          }));
          return wrap;
        }
      });

      return {
        toMarkdown: function () { return toMarkdown(profileRoot()); },
        fromMarkdown: fromMarkdown,
        importMarkdown: importMd
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/docx/aurora-docx.js ===== */
/* Plugin: Word .docx import and export.
 *
 * Reads the Open Packaging Convention ZIP directly and converts the WordprocessingML
 * document to sanitised editor HTML. Export writes a small but valid OOXML package with
 * headings, lists, tables, links and embedded images. No external library is used.
 *
 * API (editor.getPlugin('docx')):
 *   importBuffer(arrayBuffer)  replaces the document with the .docx content
 *   importFile(file)           reads and imports a File
 *   exportBuffer()             resolves with a Uint8Array .docx package
 *   exportFile(name)           downloads the current document as .docx
 */
(function (AuroraDocs) {
  'use strict';

  var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  var strings = {
    en: {
      docx: 'Word document', docxImport: 'Import .docx…', docxExport: 'Export .docx', docxPdf: 'Print preview',
      docxImportFailed: 'Could not read that Word document', docxExportFailed: 'Could not export the Word document',
      docxReplace: 'Importing replaces the current document.', docxImported: 'Word document imported',
      docxA11yBlocked: 'Export stopped: fix these accessibility problems first',
      docxA11yIssues: 'The document has accessibility problems', docxExportAnyway: 'Export anyway'
    },
    de: {
      docx: 'Word-Dokument', docxImport: '.docx importieren…', docxExport: '.docx exportieren', docxPdf: 'Druckvorschau',
      docxImportFailed: 'Das Word-Dokument konnte nicht gelesen werden', docxExportFailed: 'Das Word-Dokument konnte nicht exportiert werden',
      docxReplace: 'Der Import ersetzt das aktuelle Dokument.', docxImported: 'Word-Dokument importiert',
      docxA11yBlocked: 'Export gestoppt: Beheben Sie zuerst diese Barrierefreiheitsprobleme',
      docxA11yIssues: 'Das Dokument hat Barrierefreiheitsprobleme', docxExportAnyway: 'Trotzdem exportieren'
    }
  };

  var enc = new TextEncoder();
  var dec = new TextDecoder('utf-8');
  // A .docx is an untrusted archive. These caps stop a tiny upload from expanding into a
  // memory or CPU denial of service before any XML is parsed.
  var LIMITS = { files: 512, entry: 32 * 1024 * 1024, total: 64 * 1024 * 1024, ratio: 1000 };

  function bytes(text) { return enc.encode(text); }
  function textOf(b) { return dec.decode(b); }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function escapeXml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- ZIP (stored write, stored/deflate read) ---------- */

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(data) {
    var c = 0xffffffff;
    for (var i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosTime() {
    var d = new Date();
    var time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time, date: date };
  }

  function zip(files) {
    var chunks = [], central = [], offset = 0, stamp = dosTime();
    files.forEach(function (file) {
      var name = bytes(file.name), data = file.data instanceof Uint8Array ? file.data : bytes(file.data);
      var crc = crc32(data);
      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); lv.setUint16(10, stamp.time, true); lv.setUint16(12, stamp.date, true);
      lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
      local.set(name, 30);
      chunks.push(local, data);
      var cen = new Uint8Array(46 + name.length);
      var cv = new DataView(cen.buffer);
      cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, stamp.time, true); cv.setUint16(14, stamp.date, true);
      cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      cen.set(name, 46);
      central.push(cen);
      offset += local.length + data.length;
    });
    var centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
    var total = offset + centralSize + 22;
    var out = new Uint8Array(total);
    var at = 0;
    chunks.forEach(function (c) { out.set(c, at); at += c.length; });
    central.forEach(function (c) { out.set(c, at); at += c.length; });
    out.set(end, at);
    return out;
  }

  function inflateRaw(data) {
    if (typeof DecompressionStream !== 'function') return Promise.reject(new Error('This browser cannot decompress .docx files'));
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
      .then(function (b) { return new Uint8Array(b); });
  }

  function unzip(buffer) {
    var data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    var eocd = -1;
    for (var i = data.length - 22; i >= Math.max(0, data.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('Not a .docx zip package'));
    var count = view.getUint16(eocd + 10, true), cd = view.getUint32(eocd + 16, true);
    if (count > LIMITS.files) return Promise.reject(new Error('The .docx has too many files'));
    var files = {}, pending = [], expanded = 0;
    for (var n = 0; n < count; n++) {
      if (view.getUint32(cd, true) !== 0x02014b50) break;
      var method = view.getUint16(cd + 10, true);
      var compSize = view.getUint32(cd + 20, true);
      var rawSize = view.getUint32(cd + 24, true);
      var nameLen = view.getUint16(cd + 28, true), extraLen = view.getUint16(cd + 30, true), commentLen = view.getUint16(cd + 32, true);
      var local = view.getUint32(cd + 42, true);
      var name = textOf(data.slice(cd + 46, cd + 46 + nameLen));
      if (!name || name.charAt(0) === '/' || /(^|\/)\.\.(\/|$)/.test(name)) return Promise.reject(new Error('The .docx contains an unsafe path'));
      expanded += rawSize;
      if (rawSize > LIMITS.entry || expanded > LIMITS.total || (compSize && rawSize / compSize > LIMITS.ratio)) {
        return Promise.reject(new Error('The .docx expands beyond the safe import limit'));
      }
      var localName = view.getUint16(local + 26, true), localExtra = view.getUint16(local + 28, true);
      var start = local + 30 + localName + localExtra;
      var payload = data.slice(start, start + compSize);
      if (method === 0) files[name] = payload;
      else if (method === 8) pending.push(inflateRaw(payload).then(function (nm) { return function (raw) { files[nm] = raw; }; }(name)));
      else return Promise.reject(new Error('Unsupported .docx compression'));
      cd += 46 + nameLen + extraLen + commentLen;
    }
    return Promise.all(pending).then(function () { return files; });
  }

  /* ---------- XML helpers ---------- */

  function parseXml(text) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('Invalid XML in .docx');
    return doc;
  }

  function kids(node, name) {
    var out = [];
    if (!node) return out;
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType === 1 && n.localName === name) out.push(n);
    });
    return out;
  }

  function first(node, name) { return kids(node, name)[0] || null; }

  function all(node, name) {
    return node ? Array.prototype.slice.call(node.getElementsByTagNameNS('*', name)) : [];
  }

  function attr(node, name) {
    if (!node) return null;
    for (var i = 0; i < node.attributes.length; i++) if (node.attributes[i].localName === name) return node.attributes[i].value;
    return null;
  }

  function relsOf(files, path) {
    var raw = files[path];
    var map = {};
    if (!raw) return map;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return map; }
    all(doc, 'Relationship').forEach(function (rel) {
      map[attr(rel, 'Id')] = { target: attr(rel, 'Target'), type: attr(rel, 'Type'), external: attr(rel, 'TargetMode') === 'External' };
    });
    return map;
  }

  function resolvePath(base, target) {
    if (!target) return '';
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = (base + '/' + target).split('/'), out = [];
    parts.forEach(function (p) {
      if (!p || p === '.') return;
      if (p === '..') out.pop(); else out.push(p);
    });
    return out.join('/');
  }

  function mimeFor(path) {
    var ext = String(path).split('.').pop().toLowerCase();
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }[ext] || 'application/octet-stream';
  }

  function toBase64(bytesIn) {
    var s = '';
    for (var i = 0; i < bytesIn.length; i += 0x8000) s += String.fromCharCode.apply(null, bytesIn.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function dataUrl(bytesIn, mime) { return 'data:' + mime + ';base64,' + toBase64(bytesIn); }

  function fromDataUrl(url) {
    var m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(url || '');
    if (!m) return null;
    var mime = m[1] || 'application/octet-stream';
    var binary = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var out = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return { bytes: out, mime: mime };
  }

  /* ---------- numbering ---------- */

  function numberingMap(files) {
    var out = { types: {} };
    var raw = files['word/numbering.xml'];
    if (!raw) return out;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return out; }
    var abstracts = {};
    all(doc, 'abstractNum').forEach(function (a) {
      var id = attr(a, 'abstractNumId'), levels = {};
      kids(a, 'lvl').forEach(function (l) {
        var ilvl = attr(l, 'ilvl') || '0';
        var fmt = first(l, 'numFmt'), start = first(l, 'start');
        levels[ilvl] = {
          fmt: fmt ? attr(fmt, 'val') : 'decimal',
          start: start ? parseInt(attr(start, 'val'), 10) || 1 : 1
        };
      });
      abstracts[id] = levels;
    });
    all(doc, 'num').forEach(function (n) {
      var id = attr(n, 'numId'), a = first(n, 'abstractNumId');
      if (!a) return;
      var levels = abstracts[attr(a, 'val')] || {};
      // A numbering instance may override the start of any level.
      kids(n, 'lvlOverride').forEach(function (o) {
        var ilvl = attr(o, 'ilvl') || '0', st = first(o, 'startOverride');
        if (st) {
          levels[ilvl] = Object.assign({ fmt: 'decimal', start: 1 }, levels[ilvl] || {}, { start: parseInt(attr(st, 'val'), 10) || 1 });
        }
      });
      out.types[id] = levels;
    });
    return out;
  }

  /* ---------- comments and footnotes ---------- */

  var NOTE_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

  /** Plain text of a note part, in document order, keyed by its w:id. */
  function noteTextMap(files, part, tag) {
    var out = {};
    var raw = files[part];
    if (!raw) return out;
    var doc;
    try { doc = parseXml(textOf(raw)); } catch (e) { return out; }
    all(doc, tag).forEach(function (note) {
      var id = attr(note, 'id');
      if (!id || id === '-1' || id === '0') return;
      var pieces = [];
      all(note, 't').forEach(function (t) { pieces.push(t.textContent); });
      all(note, 'delText').forEach(function (t) { pieces.push(t.textContent); });
      var text = pieces.join(' ').replace(/\s+/g, ' ').trim();
      if (text) out[id] = { text: text, author: attr(note, 'author') || '' };
    });
    return out;
  }

  /* ---------- DOCX to HTML ---------- */

  function headingTag(style) {
    var s = String(style || '');
    var m = /^Heading\s*([1-6])$/i.exec(s) || /^Heading([1-6])$/i.exec(s);
    if (m) return 'h' + m[1];
    if (/^Title$/i.test(s)) return 'h1';
    if (/^Subtitle$/i.test(s)) return 'h2';
    return 'p';
  }

  function has(rPr, name) {
    var el = first(rPr, name);
    if (!el) return false;
    var v = attr(el, 'val');
    return v !== '0' && v !== 'false';
  }

  function runHtml(run, ctx) {
    var rPr = first(run, 'rPr');
    var out = '';
    kids(run, 't').forEach(function (t) { out += escapeHtml(t.textContent); });
    kids(run, 'delText').forEach(function (t) { out += escapeHtml(t.textContent); });
    kids(run, 'tab').forEach(function () { out += '\t'; });
    kids(run, 'br').forEach(function (b) { if (attr(b, 'type') !== 'page') out += '<br>'; });
    kids(run, 'footnoteReference').forEach(function (ref) {
      var id = attr(ref, 'id');
      var note = id && ctx.footnotes ? ctx.footnotes[id] : null;
      var n = ctx.noteOrder.length + 1;
      ctx.noteOrder.push({ id: id, n: n, text: note ? note.text : '' });
      if (ctx.report) ctx.report.footnotes += 1;
      out += '<sup class="footnote-ref"><a href="#fn-' + n + '" id="fnref-' + n + '" data-note="' +
        escapeHtml(note ? note.text : '') + '">' + n + '</a></sup>';
    });
    kids(run, 'cr').forEach(function () { out += '<br>'; });
    kids(run, 'drawing').forEach(function (d) { out += imageHtml(d, ctx); });
    kids(run, 'pict').forEach(function (d) { out += imageHtml(d, ctx); });
    kids(run, 'oMath').forEach(function (m) { out += mathHtml(m, ctx); });
    if (!out) return '';
    if (has(rPr, 'b')) out = '<strong>' + out + '</strong>';
    if (has(rPr, 'i')) out = '<em>' + out + '</em>';
    if (has(rPr, 'u')) out = '<u>' + out + '</u>';
    if (has(rPr, 'strike') || has(rPr, 'dstrike')) out = '<s>' + out + '</s>';
    var vert = first(rPr, 'vertAlign');
    if (vert && attr(vert, 'val') === 'superscript') out = '<sup>' + out + '</sup>';
    if (vert && attr(vert, 'val') === 'subscript') out = '<sub>' + out + '</sub>';
    var colour = first(rPr, 'color'), size = first(rPr, 'sz'), fonts = first(rPr, 'rFonts');
    var style = '';
    if (colour && attr(colour, 'val') && attr(colour, 'val') !== 'auto') style += 'color:#' + attr(colour, 'val') + ';';
    if (size && attr(size, 'val')) style += 'font-size:' + (parseInt(attr(size, 'val'), 10) / 2) + 'pt;';
    if (fonts && attr(fonts, 'ascii')) style += 'font-family:' + attr(fonts, 'ascii') + ';';
    if (style) out = '<span style="' + style + '">' + out + '</span>';
    return out;
  }

  function imageHtml(node, ctx) {
    if (ctx.report) ctx.report.images += 1;
    var blip = all(node, 'blip')[0];
    if (!blip) return '';
    var id = attr(blip, 'embed') || attr(blip, 'link');
    var rel = ctx.rels[id];
    if (!rel) return '';
    var path = rel.external ? null : resolvePath('word', rel.target);
    var raw = path && ctx.files[path];
    var src = raw ? dataUrl(raw, mimeFor(path)) : rel.target;
    var extent = all(node, 'extent')[0];
    var w = extent ? Math.max(1, Math.round(parseInt(attr(extent, 'cx'), 10) / 9525)) : 0;
    var h = extent ? Math.max(1, Math.round(parseInt(attr(extent, 'cy'), 10) / 9525)) : 0;
    var docPr = all(node, 'docPr')[0];
    var alt = docPr ? attr(docPr, 'descr') || attr(docPr, 'title') || '' : '';
    return '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(alt) + '"' + (w ? ' width="' + w + '"' : '') + (h ? ' height="' + h + '"' : '') + '>';
  }

  /** Word equation → editable maths, through the maths plugin when it is loaded. */
  function mathHtml(node, ctx) {
    var maths = window.AuroraDocs && window.AuroraDocs.math;
    var tex = maths ? maths.fromOmml(node) : all(node, 't').map(function (x) { return x.textContent; }).join('');
    if (!tex) return '';
    if (ctx.report) ctx.report.equations = (ctx.report.equations || 0) + 1;
    return '<span class="math" title="' + escapeHtml(tex) + '">' + (maths ? maths.render(tex) : escapeHtml(tex)) + '</span>';
  }

  function inlineHtml(node, ctx) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType !== 1) return;
      if (n.localName === 'r') out += runHtml(n, ctx);
      else if (n.localName === 'hyperlink') {
        var rel = ctx.rels[attr(n, 'id')];
        var link = rel ? '<a href="' + escapeHtml(rel.target) + '">' + inlineHtml(n, ctx) + '</a>' : inlineHtml(n, ctx);
        out += link;
      } else if (n.localName === 'oMath' || n.localName === 'oMathPara') {
        // In OOXML an equation is a child of the paragraph, not of a run.
        out += mathHtml(n, ctx);
      } else if (n.localName === 'commentRangeStart') {
        var note = ctx.comments ? ctx.comments[attr(n, 'id')] : null;
        if (ctx.report) ctx.report.comments += 1;
        out += '<span class="docx-comment" title="' + escapeHtml(note ? note.text : '') + '">';
      } else if (n.localName === 'commentRangeEnd') {
        out += '</span>';
      } else if (n.localName === 'ins') {
        var insAuthor = attr(n, 'author');
        out += '<ins class="docx-ins"' + (insAuthor ? ' title="' + escapeHtml(insAuthor) + '"' : '') + '>' + inlineHtml(n, ctx) + '</ins>';
      } else if (n.localName === 'del') {
        var delAuthor = attr(n, 'author');
        out += '<del class="docx-del"' + (delAuthor ? ' title="' + escapeHtml(delAuthor) + '"' : '') + '>' + inlineHtml(n, ctx) + '</del>';
      } else if (n.localName === 'smartTag' || n.localName === 'sdt' || n.localName === 'sdtContent') {
        out += inlineHtml(n, ctx);
      }
    });
    return out;
  }

  function paragraphInfo(p, ctx) {
    var pPr = first(p, 'pPr');
    var style = first(pPr, 'pStyle');
    var numPr = first(pPr, 'numPr');
    var numId = numPr && first(numPr, 'numId') ? attr(first(numPr, 'numId'), 'val') : null;
    var ilvl = numPr && first(numPr, 'ilvl') ? parseInt(attr(first(numPr, 'ilvl'), 'val'), 10) || 0 : 0;
    var align = first(pPr, 'jc');
    var levels = ctx.numbering.types[numId] || {};
    var levelInfo = levels[String(ilvl)] || levels['0'] || { fmt: 'decimal', start: 1 };
    var pageBreak = all(p, 'br').some(function (b) { return attr(b, 'type') === 'page'; });
    return {
      tag: headingTag(style ? attr(style, 'val') : ''),
      html: inlineHtml(p, ctx),
      numId: numId,
      level: ilvl,
      fmt: levelInfo.fmt,
      start: levelInfo.start,
      pageBreak: pageBreak,
      align: align ? attr(align, 'val') : null
    };
  }

  function listTagFor(fmt) { return /bullet/i.test(fmt) ? 'ul' : 'ol'; }

  /** OOXML number formats that have an HTML list equivalent. */
  var LIST_TYPES = { lowerLetter: 'a', upperLetter: 'A', lowerRoman: 'i', upperRoman: 'I' };

  function blocksHtml(elements, ctx) {
    var host = document.createElement('div');
    var stack = []; // { el, li, level, numId }
    function closeLists() { stack = []; }
    function newList(numId, level, info) {
      var parent = host;
      if (stack.length) {
        var top = stack[stack.length - 1];
        if (!top.li) { top.li = document.createElement('li'); top.el.appendChild(top.li); }
        parent = top.li;
      }
      var list = document.createElement(listTagFor(info.fmt));
      if (info.start > 1) list.setAttribute('start', String(info.start));
      if (LIST_TYPES[info.fmt]) list.setAttribute('type', LIST_TYPES[info.fmt]);
      parent.appendChild(list);
      stack.push({ el: list, li: null, level: level, numId: numId });
    }
    elements.forEach(function (el) {
      if (el.localName === 'sdt') { el = first(el, 'sdtContent') || el; }
      if (el.localName === 'p') {
        var info = paragraphInfo(el, ctx);
        if (info.numId) {
          if (ctx.report) ctx.report.lists += 1;
          var level = Math.max(0, Math.min(8, info.level));
          while (stack.length && stack.length - 1 > level) stack.pop();
          if (!stack.length || (level === 0 && stack[0].numId !== info.numId)) { closeLists(); newList(info.numId, 0, info); }
          while (stack.length <= level) newList(info.numId, stack.length, info);
          while (stack.length - 1 > level) stack.pop();
          var li = document.createElement('li');
          AuroraDocs.setHTML(li, info.html || '<br>');
          stack[level].li = li;
          stack[level].el.appendChild(li);
        } else {
          closeLists();
          if (ctx.report) { if (/^h[1-6]$/.test(info.tag)) ctx.report.headings += 1; else ctx.report.paragraphs += 1; }
          var p = document.createElement(info.tag);
          if (info.align) p.style.textAlign = info.align;
          AuroraDocs.setHTML(p, info.html || '<br>');
          host.appendChild(p);
        }
        if (info.pageBreak) {
          closeLists();
          host.appendChild(document.createElement('hr')).className = 'page-break';
        }
      } else if (el.localName === 'tbl') {
        closeLists();
        host.appendChild(tableHtml(el, ctx));
      }
    });
    return host.innerHTML;
  }

  function tableHtml(tbl, ctx) {
    if (ctx.report) ctx.report.tables += 1;
    var table = document.createElement('table');
    var body = document.createElement('tbody');
    table.appendChild(body);
    kids(tbl, 'tr').forEach(function (tr) {
      var row = document.createElement('tr');
      var header = !!first(first(tr, 'trPr'), 'tblHeader');
      kids(tr, 'tc').forEach(function (tc) {
        var cell = document.createElement(header ? 'th' : 'td');
        var span = first(first(tc, 'tcPr'), 'gridSpan');
        if (span) cell.colSpan = parseInt(attr(span, 'val'), 10) || 1;
        var blocks = [];
        Array.prototype.forEach.call(tc.childNodes, function (n) {
          if (n.nodeType === 1 && (n.localName === 'p' || n.localName === 'tbl')) blocks.push(n);
        });
        AuroraDocs.setHTML(cell, blocks.length ? blocksHtml(blocks, ctx) : '<br>');
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    return table;
  }

  /** Imports header (or footer) parts as a labelled, editable block before or after the body. */
  function pagePartHtml(ctx, kind) {
    var rels = ctx.rels || {}, html = '', seen = 0;
    Object.keys(rels).forEach(function (id) {
      var rel = rels[id];
      if (!rel || !rel.type || rel.type.indexOf('/' + kind) !== rel.type.length - kind.length - 1) return;
      var path = rel.target && resolvePath('word', rel.target);
      var raw = path && ctx.files[path];
      if (!raw) return;
      var doc;
      try { doc = parseXml(textOf(raw)); } catch (e) { return; }
      // The part's root element is w:hdr / w:ftr, not w:header / w:footer.
      var root = all(doc, kind === 'header' ? 'hdr' : 'ftr')[0];
      if (!root) return;
      var blocks = [];
      Array.prototype.forEach.call(root.childNodes, function (n) {
        if (n.nodeType === 1 && (n.localName === 'p' || n.localName === 'tbl')) blocks.push(n);
      });
      if (!blocks.length) return;
      seen += 1;
      if (ctx.report) ctx.report[kind === 'header' ? 'headers' : 'footers'] = seen;
      html += '<div class="docx-' + kind + '">' + blocksHtml(blocks, ctx) + '</div>';
    });
    return { html: html, count: seen };
  }

  function docxToHtml(buffer) {
    return unzip(buffer).then(function (files) {
      var main = files['word/document.xml'];
      if (!main) throw new Error('The .docx has no document.xml');
      var doc = parseXml(textOf(main));
      var body = all(doc, 'body')[0];
      if (!body) throw new Error('The .docx has no body');
      var report = { headings: 0, paragraphs: 0, lists: 0, tables: 0, images: 0, footnotes: 0, comments: 0, headers: 0, footers: 0, dropped: [] };
      var ctx = {
        files: files,
        rels: relsOf(files, 'word/_rels/document.xml.rels'),
        numbering: numberingMap(files),
        footnotes: noteTextMap(files, 'word/footnotes.xml', 'footnote'),
        comments: noteTextMap(files, 'word/comments.xml', 'comment'),
        noteOrder: [],
        report: report
      };
      var elements = [];
      Array.prototype.forEach.call(body.childNodes, function (n) {
        if (n.nodeType === 1 && n.localName !== 'sectPr') elements.push(n);
      });
      // Headers and footers are page furniture, not body content: they import as a labelled block
      // at the start and end of the document, which is what a round trip can preserve and a writer
      // can edit. Other parts that cannot be represented are still reported as dropped.
      var parts = pagePartHtml(ctx, 'header');
      var foots = pagePartHtml(ctx, 'footer');
      var html = parts.html + blocksHtml(elements, ctx) + foots.html;
      if (ctx.noteOrder.length) {
        // A div, not a section: the sanitiser keeps div and drops section, and the notes must
        // survive setHTML() for the round trip to work.
        html += '<div class="footnotes"><h2>' + escapeHtml('Notes') + '</h2><ol>' + ctx.noteOrder.map(function (note) {
          return '<li id="fn-' + note.n + '">' + escapeHtml(note.text) + '</li>';
        }).join('') + '</ol></div>';
      }
      if (files['word/endnotes.xml'] && !report.dropped.length) report.dropped.push('endnotes');
      return { html: html, report: report };
    });
  }

  /* ---------- HTML to DOCX ---------- */

  function propXml(style) {
    var x = '';
    if (style.bold) x += '<w:b/>';
    if (style.italic) x += '<w:i/>';
    if (style.underline) x += '<w:u w:val="single"/>';
    if (style.strike) x += '<w:strike/>';
    if (style.sub) x += '<w:vertAlign w:val="subscript"/>';
    if (style.sup) x += '<w:vertAlign w:val="superscript"/>';
    if (style.color) x += '<w:color w:val="' + style.color.replace('#', '') + '"/>';
    if (style.font) x += '<w:rFonts w:ascii="' + escapeXml(style.font) + '" w:hAnsi="' + escapeXml(style.font) + '"/>';
    if (style.size) x += '<w:sz w:val="' + Math.round(style.size * 2) + '"/><w:szCs w:val="' + Math.round(style.size * 2) + '"/>';
    return x ? '<w:rPr>' + x + '</w:rPr>' : '';
  }

  function runXml(text, style) {
    if (!text) return '';
    return '<w:r>' + propXml(style) + '<w:t xml:space="preserve">' + escapeXml(text) + '</w:t></w:r>';
  }

  function parseStyle(css) {
    var out = {};
    String(css || '').split(';').forEach(function (p) {
      var i = p.indexOf(':');
      if (i < 0) return;
      var k = p.slice(0, i).trim().toLowerCase(), v = p.slice(i + 1).trim();
      if (!v) return;
      if (k === 'color') out.color = v;
      else if (k === 'font-weight' && (v === 'bold' || parseInt(v, 10) >= 600)) out.bold = true;
      else if (k === 'font-style' && v === 'italic') out.italic = true;
      else if (k === 'text-decoration' && /underline/.test(v)) out.underline = true;
      else if (k === 'font-family') out.font = v.split(',')[0].replace(/["']/g, '').trim();
      else if (k === 'font-size') {
        var n = parseFloat(v);
        if (!isNaN(n)) out.size = /pt$/.test(v) ? n : n * 0.75;
      }
    });
    return out;
  }

  function mergeStyle(a, b) {
    var out = {};
    Object.keys(a || {}).forEach(function (k) { out[k] = a[k]; });
    Object.keys(b || {}).forEach(function (k) { out[k] = b[k]; });
    return out;
  }

  function inlineXml(node, ctx, style) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (n) {
      if (n.nodeType === 3) { out += runXml(n.nodeValue, style); return; }
      if (n.nodeType !== 1) return;
      var tag = n.nodeName;
      if (tag === 'BR') { out += '<w:r><w:br/></w:r>'; return; }
      if (tag === 'IMG') { out += imageXml(n, ctx); return; }
      if (tag === 'A') {
        var id = ctx.addLink(n.getAttribute('href') || '');
        out += '<w:hyperlink r:id="' + id + '">' + inlineXml(n, ctx, style) + '</w:hyperlink>';
        return;
      }
      // Footnote references become a real Word footnote, and its text travels in footnotes.xml.
      if (tag === 'SUP' && n.classList && n.classList.contains('footnote-ref')) {
        var ref = n.querySelector('a[data-note]');
        var noteText = ref ? (ref.getAttribute('data-note') || '') : n.textContent;
        var noteId = ctx.footnotes.length + 1;
        ctx.footnotes.push({ id: noteId, text: noteText });
        out += '<w:r><w:footnoteReference w:id="' + noteId + '"/></w:r>';
        return;
      }
      // An equation becomes real OMML, so Word shows an editable equation, not a picture.
      if (tag === 'SPAN' && n.classList && n.classList.contains('math')) {
        var tex = n.getAttribute('title') || n.textContent || '';
        var maths = window.AuroraDocs && window.AuroraDocs.math;
        out += maths ? maths.toOmml(tex) : '<m:oMath><m:r><m:t xml:space="preserve">' + escapeXml(tex) + '</m:t></m:r></m:oMath>';
        return;
      }
      // A comment anchor keeps its text, so Word opens the same note after a round trip.
      if (tag === 'SPAN' && n.classList && n.classList.contains('docx-comment')) {
        var cid = ++ctx.commentSeq;
        ctx.comments.push({ id: cid, text: n.getAttribute('title') || '' });
        out += '<w:commentRangeStart w:id="' + cid + '"/>' + inlineXml(n, ctx, style) +
          '<w:commentRangeEnd w:id="' + cid + '"/><w:r><w:commentReference w:id="' + cid + '"/></w:r>';
        return;
      }
      // Tracked changes keep their ins/del element and author.
      if (tag === 'INS' && n.classList && n.classList.contains('docx-ins')) {
        var insAuthor = n.getAttribute('title') || 'AuroraDocs';
        out += '<w:ins w:id="' + (++ctx.changeSeq) + '" w:author="' + escapeXml(insAuthor) + '" w:date="' + new Date().toISOString() + '">' + inlineXml(n, ctx, style) + '</w:ins>';
        return;
      }
      if (tag === 'DEL' && n.classList && n.classList.contains('docx-del')) {
        var delAuthor = n.getAttribute('title') || 'AuroraDocs';
        var inner = inlineXml(n, ctx, style).replace(/<w:t /g, '<w:delText ').replace(/<\/w:t>/g, '</w:delText>');
        out += '<w:del w:id="' + (++ctx.changeSeq) + '" w:author="' + escapeXml(delAuthor) + '" w:date="' + new Date().toISOString() + '">' + inner + '</w:del>';
        return;
      }
      var next = style;
      if (tag === 'STRONG' || tag === 'B') next = mergeStyle(style, { bold: true });
      else if (tag === 'EM' || tag === 'I') next = mergeStyle(style, { italic: true });
      else if (tag === 'U') next = mergeStyle(style, { underline: true });
      else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next = mergeStyle(style, { strike: true });
      else if (tag === 'SUB') next = mergeStyle(style, { sub: true });
      else if (tag === 'SUP') next = mergeStyle(style, { sup: true });
      else if (tag === 'UL' || tag === 'OL') return; // handled by the block walker
      else if (n.getAttribute('style')) next = mergeStyle(style, parseStyle(n.getAttribute('style')));
      out += inlineXml(n, ctx, next);
    });
    return out;
  }

  function alignXml(el) {
    var a = (el.style && el.style.textAlign) || el.getAttribute('align') || '';
    return a ? '<w:jc w:val="' + ({ left: 'left', right: 'right', center: 'center', justify: 'both' }[a] || a) + '"/>' : '';
  }

  function paragraphXml(el, ctx, style, numId, level) {
    var pPr = '<w:pPr>';
    if (style) pPr += '<w:pStyle w:val="' + style + '"/>';
    if (numId) pPr += '<w:numPr><w:ilvl w:val="' + Math.min(8, level || 0) + '"/><w:numId w:val="' + numId + '"/></w:numPr>';
    var jc = alignXml(el);
    if (jc) pPr += jc;
    pPr += '</w:pPr>';
    return '<w:p>' + pPr + inlineXml(el, ctx, {}) + '</w:p>';
  }

  function listFormat(list) {
    if (list.nodeName === 'UL') return 'bullet';
    var type = list.getAttribute('type') || '';
    return { a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman', I: 'upperRoman' }[type] || 'decimal';
  }

  /** One numbering instance per list kind and start value, so <ol start>/type survive Word. */
  function numberingId(list, ctx) {
    var fmt = listFormat(list);
    var start = parseInt(list.getAttribute('start') || '', 10) || 1;
    var key = fmt + ':' + start;
    if (!ctx.numberingIds[key]) {
      var id = ++ctx.numberingSeq;
      ctx.numberingIds[key] = id;
      ctx.numberingDefs.push({ id: id, fmt: fmt, start: start });
    }
    return ctx.numberingIds[key];
  }

  function listXml(list, ctx, level) {
    var numId = numberingId(list, ctx), out = '';
    Array.prototype.forEach.call(list.children, function (li) {
      if (li.nodeName !== 'LI') return;
      out += paragraphXml(li, ctx, null, numId, level || 0);
      Array.prototype.forEach.call(li.children, function (child) {
        if (child.nodeName === 'UL' || child.nodeName === 'OL') out += listXml(child, ctx, (level || 0) + 1);
      });
    });
    return out;
  }

  function tableXml(table, ctx) {
    var border = '<w:tblBorders><w:top w:val="single" w:sz="4" w:color="BFBFBF"/><w:left w:val="single" w:sz="4" w:color="BFBFBF"/><w:bottom w:val="single" w:sz="4" w:color="BFBFBF"/><w:right w:val="single" w:sz="4" w:color="BFBFBF"/><w:insideH w:val="single" w:sz="4" w:color="BFBFBF"/><w:insideV w:val="single" w:sz="4" w:color="BFBFBF"/></w:tblBorders>';
    var out = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>' + border + '</w:tblPr>';
    Array.prototype.forEach.call(table.rows, function (row) {
      var header = row.parentNode && row.parentNode.nodeName === 'THEAD';
      out += '<w:tr>' + (header ? '<w:trPr><w:tblHeader/></w:trPr>' : '');
      Array.prototype.forEach.call(row.cells, function (cell) {
        out += '<w:tc><w:tcPr>';
        if (cell.colSpan > 1) out += '<w:gridSpan w:val="' + cell.colSpan + '"/>';
        out += '</w:tcPr>';
        var blocks = Array.prototype.filter.call(cell.children, function (c) { return /^(P|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE)$/.test(c.nodeName); });
        if (!blocks.length) out += paragraphXml(cell, ctx);
        else blocks.forEach(function (b) { out += blockXml(b, ctx); });
        out += '</w:tc>';
      });
      out += '</w:tr>';
    });
    return out + '</w:tbl>';
  }

  function blockXml(el, ctx) {
    if (el.nodeName === 'UL' || el.nodeName === 'OL') return listXml(el, ctx, 0);
    if (el.nodeName === 'TABLE') return tableXml(el, ctx);
    // A picture is one drawing in a paragraph; a figure adds its caption as its own paragraph so
    // Word does not run the two together, and the caption keeps the Caption style on a round trip.
    if (el.nodeName === 'PICTURE') return '<w:p>' + inlineXml(el, ctx, {}) + '</w:p>';
    if (el.nodeName === 'FIGURE') {
      var out = '';
      Array.prototype.forEach.call(el.children, function (child) {
        if (child.nodeName === 'FIGCAPTION') { out += paragraphXml(child, ctx, 'Caption'); return; }
        if (child.nodeName === 'IMG') { out += '<w:p>' + imageXml(child, ctx) + '</w:p>'; return; }
        if (child.nodeName === 'PICTURE') { out += '<w:p>' + inlineXml(child, ctx, {}) + '</w:p>'; return; }
        out += blockXml(child, ctx) || (child.textContent.trim() ? '<w:p>' + inlineXml(child, ctx, {}) + '</w:p>' : '');
      });
      return out;
    }
    if (el.nodeName === 'HR') {
      if (el.classList && el.classList.contains('page-break')) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr></w:pPr></w:p>';
    }
    if (/^(P|H[1-6]|BLOCKQUOTE|PRE|DIV|LI)$/.test(el.nodeName)) {
      var tag = el.nodeName;
      var style = null;
      if (/^H[1-6]$/.test(tag)) style = 'Heading' + tag.slice(1);
      else if (tag === 'BLOCKQUOTE') style = 'Quote';
      return paragraphXml(el, ctx, style);
    }
    return '';
  }

  function bodyXml(root, ctx) {
    var out = '';
    Array.prototype.forEach.call(root.childNodes, function (node) {
      if (node.nodeType === 3) { if (node.nodeValue.trim()) out += paragraphXml({ childNodes: [node], style: {}, getAttribute: function () { return null; } }, ctx, null); return; }
      if (node.nodeType !== 1) return;
      // Page furniture and the notes section are written to their own package parts.
      if (node.classList && (node.classList.contains('docx-header') || node.classList.contains('docx-footer') || node.classList.contains('footnotes'))) return;
      if (/^(UL|OL|TABLE|P|H[1-6]|BLOCKQUOTE|PRE|DIV|SECTION|ARTICLE|HEADER|FOOTER|HR|FIGURE|PICTURE)$/.test(node.nodeName)) out += blockXml(node, ctx);
      else if (node.textContent.trim()) out += '<w:p>' + inlineXml(node, ctx, {}) + '</w:p>';
    });
    return out;
  }

  function imageExt(mime) {
    return ({ 'image/jpeg': 'jpeg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' })[mime] || 'png';
  }

  function imageXml(img, ctx) {
    var item = ctx.imageMap[img.getAttribute('src') || ''];
    if (!item) return runXml(img.getAttribute('alt') || '', {});
    var w = parseInt(img.getAttribute('width') || '', 10) || 240;
    var h = parseInt(img.getAttribute('height') || '', 10) || 160;
    var cx = Math.round(w * 9525), cy = Math.round(h * 9525);
    // alt text goes into docPr/@descr, which is where Word stores the description screen
    // readers and PDF export use. Without it an exported document fails WCAG 1.1.1.
    var alt = img.getAttribute('alt') || '';
    var descr = alt ? ' descr="' + escapeXml(alt) + '"' : '';
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + item.id + '" name="Picture ' + item.id + '"' + descr + '/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + item.id + '" name="' + escapeXml(item.name) + '"' + descr + '/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + item.rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }

  function imageBytes(src) {
    if (!src) return Promise.resolve(null);
    var inline = fromDataUrl(src);
    if (inline) return Promise.resolve(inline);
    return fetch(src, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer().then(function (b) { return { bytes: new Uint8Array(b), mime: r.headers.get('content-type') || mimeFor(src) }; });
    });
  }

  /** Accessibility problems an exported document would carry. Mirrors the a11y-check plugin. */
  function exportIssues(root) {
    var issues = [], prev = 0;
    Array.prototype.forEach.call(root.querySelectorAll('img'), function (img) {
      if (img.getAttribute('role') === 'presentation' || img.getAttribute('data-decorative') === 'true') return;
      var alt = (img.getAttribute('alt') || '').trim();
      if (!alt) issues.push({ level: 'error', where: 'img', message: 'Image has no alt text' });
      else if (/^[^\s\\/]+\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(alt)) issues.push({ level: 'warning', where: 'img', message: 'Alt text is only a file name' });
    });
    Array.prototype.forEach.call(root.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
      var level = +h.tagName.charAt(1);
      if (!h.textContent.trim() && !h.querySelector('img')) issues.push({ level: 'warning', where: h.tagName.toLowerCase(), message: 'Empty heading' });
      if (prev && level > prev + 1) issues.push({ level: 'warning', where: h.tagName.toLowerCase(), message: 'Heading level skips from H' + prev + ' to H' + level });
      prev = level;
    });
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (tbl) {
      if (!tbl.querySelector('th')) issues.push({ level: 'warning', where: 'table', message: 'Table has no header cells' });
    });
    Array.prototype.forEach.call(root.querySelectorAll('a[href]'), function (a) {
      var named = a.textContent.trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]:not([alt=""])');
      if (!named) issues.push({ level: 'error', where: 'a', message: 'Link has no accessible name' });
    });
    return issues;
  }

  /** A styles part whose language matches the editor's, so screen readers and spell check agree. */
  function languageTag(lang) {
    return ({ en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', pt: 'pt-PT', nl: 'nl-NL', pl: 'pl-PL' })[String(lang || '').toLowerCase()] || 'en-GB';
  }

  function numberingXml(defs) {
    var abstracts = '', nums = '';
    defs.forEach(function (d, i) {
      var levels = '';
      for (var l = 0; l < 9; l++) {
        var text = d.fmt === 'bullet' ? '•' : '%' + (l + 1) + '.';
        levels += '<w:lvl w:ilvl="' + l + '"><w:start w:val="' + (l === 0 ? d.start : 1) + '"/><w:numFmt w:val="' + d.fmt + '"/><w:lvlText w:val="' + text + '"/>' +
          '<w:pPr><w:ind w:left="' + (720 + l * 360) + '" w:hanging="360"/></w:pPr></w:lvl>';
      }
      abstracts += '<w:abstractNum w:abstractNumId="' + i + '">' + levels + '</w:abstractNum>';
      nums += '<w:num w:numId="' + d.id + '"><w:abstractNumId w:val="' + i + '"/></w:num>';
    });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="' + W + '">' + abstracts + nums + '</w:numbering>';
  }

  function buildDocx(html, options) {
    var o = options || {};
    var root = document.createElement('div');
    AuroraDocs.setHTML(root, html || '<p></p>');
    var ctx = {
      linkMap: {}, links: [], images: [], imageMap: {}, nextRid: 3,
      footnotes: [], comments: [], commentSeq: 0, changeSeq: 0,
      numberingIds: {}, numberingSeq: 0, numberingDefs: [],
      addLink: function (href) {
        if (!href) return '';
        if (this.linkMap[href]) return this.linkMap[href];
        var id = 'rId' + this.nextRid++;
        this.linkMap[href] = id;
        this.links.push({ id: id, href: href });
        return id;
      }
    };
    var imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
    return Promise.all(imgs.map(function (img) {
      return imageBytes(img.getAttribute('src')).then(function (data) {
        if (!data) return null;
        ctx.imageSeq = (ctx.imageSeq || 0) + 1;
        var name = 'image' + ctx.imageSeq + '.' + imageExt(data.mime);
        var rid = 'rId' + ctx.nextRid++;
        var item = { id: ctx.imageSeq, name: name, rid: rid, bytes: data.bytes, mime: data.mime };
        ctx.images.push(item);
        ctx.imageMap[img.getAttribute('src')] = item;
        return item;
      }).catch(function () { return null; });
    })).then(function () {
      var headers = Array.prototype.slice.call(root.querySelectorAll('.docx-header'));
      var footers = Array.prototype.slice.call(root.querySelectorAll('.docx-footer'));
      var headerBody = headers.map(function (n) { return bodyXml(n, ctx); }).join('');
      var footerBody = footers.map(function (n) { return bodyXml(n, ctx); }).join('');
      var body = bodyXml(root, ctx);
      var partFiles = [], partRels = '', partTypes = '', sectRefs = '';
      if (headerBody) {
        partFiles.push({ name: 'word/header1.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="' + W + '">' + headerBody + '</w:hdr>' });
        partRels += '<Relationship Id="rIdHeader1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>';
        partTypes += '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>';
        sectRefs += '<w:headerReference w:type="default" r:id="rIdHeader1"/>';
      }
      if (footerBody) {
        partFiles.push({ name: 'word/footer1.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="' + W + '">' + footerBody + '</w:ftr>' });
        partRels += '<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>';
        partTypes += '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>';
        sectRefs += '<w:footerReference w:type="default" r:id="rIdFooter1"/>';
      }
      if (ctx.footnotes.length) {
        var fn = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes xmlns:w="' + W + '">' +
          '<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>' +
          '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>' +
          ctx.footnotes.map(function (note) {
            return '<w:footnote w:id="' + note.id + '"><w:p><w:r><w:footnoteRef/><w:t xml:space="preserve"> ' + escapeXml(note.text) + '</w:t></w:r></w:p></w:footnote>';
          }).join('') + '</w:footnotes>';
        partFiles.push({ name: 'word/footnotes.xml', data: fn });
        partRels += '<Relationship Id="rIdFootnotes" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>';
        partTypes += '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>';
      }
      if (ctx.comments.length) {
        var cm = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="' + W + '">' +
          ctx.comments.map(function (c) {
            return '<w:comment w:id="' + c.id + '" w:author="AuroraDocs" w:date="' + new Date().toISOString() + '"><w:p><w:r><w:t xml:space="preserve">' + escapeXml(c.text) + '</w:t></w:r></w:p></w:comment>';
          }).join('') + '</w:comments>';
        partFiles.push({ name: 'word/comments.xml', data: cm });
        partRels += '<Relationship Id="rIdComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>';
        partTypes += '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>';
      }
      var sect = '<w:sectPr>' + sectRefs + '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
      var documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:document xmlns:w="' + W + '" xmlns:r="' + R + '" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<w:body>' + body + sect + '</w:body></w:document>';
      var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<w:styles xmlns:w="' + W + '"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Aptos" w:hAnsi="Aptos"/><w:sz w:val="22"/><w:lang w:val="' + languageTag(o.lang) + '"/></w:rPr></w:rPrDefault></w:docDefaults>' +
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="30"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:i/><w:sz w:val="18"/><w:color w:val="595959"/></w:rPr></w:style>' +
        '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/></w:style></w:styles>';
      var numbering = numberingXml(ctx.numberingDefs);
      var documentRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
        partRels +
        ctx.links.map(function (l) { return '<Relationship Id="' + l.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + escapeXml(l.href) + '" TargetMode="External"/>'; }).join('') +
        ctx.images.map(function (im) { return '<Relationship Id="' + im.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + im.name + '"/>'; }).join('') +
        '</Relationships>';
      var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
      var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="webp" ContentType="image/webp"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' + partTypes + '</Types>';
      var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>AuroraDocs document</dc:title><dc:creator>AuroraDocs</dc:creator></cp:coreProperties>';
      var files = [
        { name: '[Content_Types].xml', data: contentTypes },
        { name: '_rels/.rels', data: rootRels },
        { name: 'docProps/core.xml', data: core },
        { name: 'word/document.xml', data: documentXml },
        { name: 'word/styles.xml', data: styles },
        { name: 'word/numbering.xml', data: numbering },
        { name: 'word/_rels/document.xml.rels', data: documentRels }
      ].concat(partFiles);
      ctx.images.forEach(function (im) { files.push({ name: 'word/media/' + im.name, data: im.bytes }); });
      return zip(files);
    });
  }

  /* ---------- plugin ---------- */

  AuroraDocs.registerPlugin({
    name: 'docx',
    displayName: 'Word documents',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({ mode: 'replace', filename: 'document.docx', a11yGate: 'warn' }, options || {});
      var lastReport = null;
      function importBuffer(buffer) {
        return docxToHtml(buffer).then(function (result) {
          lastReport = result.report;
          ed.setHTML(result.html);
          ed.notify(ed.t('docxImported'), 'ok', 1800);
          return result.html;
        }).catch(function (err) {
          ed.notify(ed.t('docxImportFailed') + ': ' + (err && err.message || err), 'error');
          throw err;
        });
      }
      function importFile(file) {
        return file.arrayBuffer().then(importBuffer);
      }
      /** Issues an export would carry. Empty when the document passes the basic checks. */
      function exportReport(html) {
        var probe = document.createElement('div');
        AuroraDocs.setHTML(probe, html == null ? ed.getHTML() : String(html));
        return { lang: languageTag(ed.options.lang), issues: exportIssues(probe) };
      }
      /** gate: 'off' | 'warn' (default) | 'block'. A block refuses to write an inaccessible file. */
      function exportBuffer(exportOpts) {
        var eo = exportOpts || {};
        var gate = eo.gate || opts.a11yGate;
        var html = ed.getHTML();
        var report = exportReport(html);
        var errors = report.issues.filter(function (i) { return i.level === 'error'; });
        if (gate === 'block' && errors.length) {
          ed.notify(ed.t('docxA11yBlocked') + ': ' + errors[0].message, 'error', 6000);
          return Promise.reject(new Error(ed.t('docxA11yBlocked') + ': ' + errors[0].message));
        }
        if (gate === 'warn' && errors.length) {
          ed.notify(ed.t('docxA11yIssues') + ': ' + errors[0].message, 'error', 5000);
        }
        return buildDocx(html, { lang: ed.options.lang });
      }
      function exportFile(name) {
        return exportBuffer().then(function (data) {
          var url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
          var a = document.createElement('a');
          a.href = url; a.download = name || opts.filename;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          return data;
        }).catch(function (err) {
          ed.notify(ed.t('docxExportFailed') + ': ' + (err && err.message || err), 'error');
          throw err;
        });
      }
      ed.addCommand({
        name: 'docx', group: 'file', type: 'popover', label: 'docx', icon: 'save', panelRole: 'group',
        popover: function () {
          var wrap = AuroraDocs.make('div', { class: 'aurora-docx-menu' });
          var file = AuroraDocs.make('input', { type: 'file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', style: { display: 'none' } });
          file.addEventListener('change', function () {
            if (!file.files[0]) return;
            ed._closePopover();
            importFile(file.files[0]).catch(function () {});
          });
          var imp = AuroraDocs.make('button', { type: 'button', text: ed.t('docxImport') });
          imp.addEventListener('click', function () { file.click(); });
          var exp = AuroraDocs.make('button', { type: 'button', text: ed.t('docxExport') });
          exp.addEventListener('click', function () { ed._closePopover(); exportFile().catch(function () {}); });
          var pdf = AuroraDocs.make('button', { type: 'button', text: ed.t('docxPdf') });
          pdf.addEventListener('click', function () { ed._closePopover(); ed.printPreview(); });
          wrap.appendChild(file); wrap.appendChild(imp); wrap.appendChild(exp); wrap.appendChild(pdf);
          wrap.appendChild(AuroraDocs.make('div', { class: 'aurora-docx-hint', text: ed.t('docxReplace') }));
          return wrap;
        }
      });
      return {
        importBuffer: importBuffer, importFile: importFile,
        exportBuffer: exportBuffer, exportFile: exportFile,
        importReport: function () { return lastReport; },
        exportReport: exportReport
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/collab/aurora-collab.js ===== */
/* Plugin: optional real-time collaboration.
 *
 * Transport: a WebSocket endpoint that relays JSON messages to everyone in a room, or a
 * BroadcastChannel for same-origin tabs when no URL is given. The server contract is deliberately
 * small: every message is JSON; broadcast it unchanged to every other socket in the same room.
 *
 *   { type: 'hello', room, client, user, markup }
 *   { type: 'presence', client, user, offset }
 *   { type: 'patch', client, baseRev, rev, start, remove, insert, markup }
 *   { type: 'request', client }
 *   { type: 'snapshot', client, rev, html, markup }
 *
 * `markup` is the editor's profile ('html', 'plain' or 'email'). A patch or snapshot from a peer
 * in another profile is not applied, because converting it here would flatten it silently; the
 * mismatch is reported through the 'collab-markup' event and a notification instead.
 *
 * Patches are one splice against the previous revision. A client that cannot apply a patch asks
 * for a snapshot; the newest snapshot wins. This is intentionally a small adapter, not a CRDT:
 * simultaneous edits converge after resync, and the plugin reports the resync instead of silently
 * losing a change. Store the authoritative document on the server as well as in the editor.
 *
 * API: editor.getPlugin('collab') => { connected(), peers(), close() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { collabSynced: 'Document synced', collabConflict: 'Document changed elsewhere; your changes were kept on top', collabPeers: 'People editing',       collabOffline: 'Offline; changes will sync when the connection returns',
      collabMarkupMismatch: 'Another editor is using {remote} markup while this one is {local}; its changes were not applied.',
      collabMarkupMatch: 'Both editors use {markup} markup again; changes are applied.',
        collabMarkupKept: 'Kept {markup} markup; the other profile was not adopted.' },
    de: { collabSynced: 'Dokument abgeglichen', collabConflict: 'Dokument wurde anderswo geändert; Ihre Änderungen wurden darübergelegt', collabPeers: 'Personen bearbeiten', collabOffline: 'Offline; Änderungen werden bei Verbindung abgeglichen',
      collabMarkupMismatch: 'Ein anderes Fenster verwendet {remote}-Markup, dieses {local}; seine Änderungen wurden nicht übernommen.',
      collabMarkupMatch: 'Beide Fenster verwenden wieder {markup}-Markup; Änderungen werden übernommen.',
        collabMarkupKept: '{markup}-Markup beibehalten; das andere Profil wurde nicht übernommen.' }
  };

  function id() {
    return 'c-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  function offsetOf(root, node, offset) {
    if (!root.contains(node)) return 0;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var count = 0, n;
    while ((n = walker.nextNode())) {
      if (n === node) return count + Math.min(offset, n.nodeValue.length);
      count += n.nodeValue.length;
    }
    return count;
  }

  function rangeAtOffset(root, offset) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var count = 0, n;
    while ((n = walker.nextNode())) {
      var len = n.nodeValue.length;
      if (count + len >= offset) {
        var r = document.createRange();
        r.setStart(n, Math.max(0, Math.min(len, offset - count)));
        r.collapse(true);
        return r;
      }
      count += len;
    }
    return null;
  }

  function diff(a, b) {
    var start = 0, endA = a.length, endB = b.length;
    while (start < endA && start < endB && a.charAt(start) === b.charAt(start)) start++;
    while (endA > start && endB > start && a.charAt(endA - 1) === b.charAt(endB - 1)) { endA--; endB--; }
    return { start: start, remove: endA - start, insert: b.slice(start, endB) };
  }

  function createTransport(cfg, onMessage, onStatus) {
    var closed = false, socket = null, channel = null, retry = null;
    function send(msg) {
      var text = JSON.stringify(msg);
            if (socket && socket.readyState === 1) socket.send(text);
      else if (channel) channel.postMessage(msg);
    }
    if (cfg.url && typeof WebSocket === 'function') {
      var connect = function () {
        if (closed) return;
        var url = cfg.url;
        if (cfg.token) url += (url.indexOf('?') >= 0 ? '&' : '?') + 'token=' + encodeURIComponent(cfg.token);
        socket = new WebSocket(url);
        socket.onopen = function () { onStatus(true); };
        socket.onmessage = function (e) { try { onMessage(JSON.parse(e.data)); } catch (err) { /* ignore malformed relays */ } };
        socket.onclose = function () {
          onStatus(false);
          if (!closed) retry = setTimeout(connect, Math.min(30000, (retry && retry.delay || 1000) * 2));
        };
        socket.onerror = function () { try { socket.close(); } catch (e) { /* already closed */ } };
      };
      connect();
    } else if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel('aurora-collab:' + cfg.room);
      channel.onmessage = function (e) { onMessage(e.data); };
      setTimeout(function () { onStatus(true); }, 0);
    }
    return {
      send: send,
      close: function () {
        closed = true;
        clearTimeout(retry);
        if (socket) { try { socket.close(); } catch (e) { /* ignore */ } }
        if (channel) { try { channel.close(); } catch (e) { /* ignore */ } }
      }
    };
  }

  // A peer's colour comes from the host, so nothing may assume a dark background. The name gets
  // whichever ink reads better on it: white above the WCAG luminance where the two cross, the
  // theme's near-black below it. A colour that is not a hex triplet keeps the CSS fallback.
  function ink(color) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(color || ''));
    if (!m) return '#fff';
    var hex = m[1];
    if (hex.length === 3) hex = hex.charAt(0) + hex.charAt(0) + hex.charAt(1) + hex.charAt(1) + hex.charAt(2) + hex.charAt(2);
    var lum = function (start) {
      var v = parseInt(hex.slice(start, start + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    var l = 0.2126 * lum(0) + 0.7152 * lum(2) + 0.0722 * lum(4);
    return l > 0.179 ? '#111827' : '#fff';
  }

  AuroraDocs.registerPlugin({
    name: 'collab',
    displayName: 'Collaboration',
    strings: strings,
    init: function (ed, options) {
      var opts = Object.assign({
        room: 'default', url: null, name: 'Guest', client: id(), color: null,
        debounce: 180, endpoint: null, token: null, saveDebounce: 1000, onStatus: null,
        // A peer that switched profile while this client also switched can be resolved by the host.
        // Return 'remote' to follow that peer (through requestMarkup, so a lossy switch still asks)
        // or 'local' to keep this document's profile. The default keeps the local profile and reports
        // the conflict, so a remote peer can never silently rewrite the document contract.
        resolveMarkupConflict: null
      }, options || {});
      var tokenValue = typeof opts.token === 'function' ? opts.token({ room: opts.room }) : opts.token;
      opts.user = { id: opts.client, name: opts.name, color: opts.color || '#4f46e5' };
      var rev = 0, lastHtml = ed.getHTML(), suppress = false, timer = null, connected = false;
      var peers = {};
      // Local patches that a snapshot has not confirmed yet. They are replayed on top of any
      // newer snapshot instead of being dropped, which is what stops a resync losing an edit.
      var journal = [];
      var conflictOpen = false;
      // Peers can be in different markup profiles. Applying their HTML here would run it through
      // this editor's profile and flatten it, so mismatched peers are reported and not applied.
      var markupPeers = {};
      var resolvingMarkup = false;
      var remoteAttempts = Object.create(null);
      function sameMarkup(msg) {
        if (!msg.markup || msg.markup === ed.markup) {
          // A peer that switched back (or whose host reloaded with the same profile) can be applied
          // again; say so once instead of leaving the room looking permanently blocked.
          var blockedKey = String(msg.client) + '!blocked';
          if (markupPeers[blockedKey]) {
            delete markupPeers[blockedKey];
            ed.emit('collab-markup', { client: msg.client, local: ed.markup, remote: msg.markup, blocked: false });
            ed.notify(ed.t('collabMarkupMatch', { markup: ed.markup }), 'ok', 3000);
          }
          return true;
        }
        var key = String(msg.client) + ':' + String(msg.markup);
        if (!markupPeers[key]) {
          markupPeers[key] = true;
          markupPeers[String(msg.client) + '!blocked'] = true;
          var detail = { client: msg.client, local: ed.markup, remote: msg.markup, blocked: true, resolved: false };
          ed.emit('collab-markup', detail);
          ed.emit('collab-markup-conflict', detail);
          ed.notify(ed.t('collabMarkupMismatch', { remote: msg.markup, local: ed.markup }), 'error', 5000);
          // A host can decide which profile wins. The switch goes through requestMarkup(), so a
          // switch that would lose formatting still asks or calls onMarkupChange first.
          var attemptKey = String(msg.client) + ':' + String(msg.markup);
          if (resolvingMarkup || remoteAttempts[attemptKey]) return false;
          var choice = typeof opts.resolveMarkupConflict === 'function'
            ? opts.resolveMarkupConflict.call(ed, detail, ed) : 'local';
          if (choice === 'remote' && typeof ed.requestMarkup === 'function') {
            resolvingMarkup = true;
            remoteAttempts[attemptKey] = true;
            ed.requestMarkup(msg.markup).then(function (ok) {
              resolvingMarkup = false;
              detail.resolved = !!ok;
              ed.emit('collab-markup-resolved', detail);
              if (!ok) {
                // Keep the conflict reported, but do not retry in a loop if the writer declined.
                ed.notify(ed.t('collabMarkupKept', { markup: ed.markup }), 'info', 4000);
                return;
              }
              transport.send({ type: 'markup', client: opts.client, markup: ed.markup });
              // The peer's last patch was ignored while the profiles differed; ask for a fresh
              // snapshot now that both sides can accept one.
              transport.send({ type: 'request', client: opts.client });
              setTimeout(function () { delete remoteAttempts[attemptKey]; }, 10000);
            }, function () {
              resolvingMarkup = false;
              delete remoteAttempts[attemptKey];
              ed.emit('collab-markup-resolved', detail);
            });
          }
        }
        return false;
      }
      var layer = document.createElement('div');
      layer.className = 'aurora-collab-layer';
      layer.setAttribute('aria-hidden', 'true');
      ed.root.appendChild(layer);
      var status = document.createElement('div');
      status.className = 'aurora-collab-peers';
      status.setAttribute('aria-label', ed.t('collabPeers'));
      ed.root.appendChild(status);

      function caretOffset() {
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount || !ed.editable.contains(sel.getRangeAt(0).startContainer)) return 0;
        return offsetOf(ed.editable, sel.getRangeAt(0).startContainer, sel.getRangeAt(0).startOffset);
      }

      function renderPresence() {
        layer.textContent = '';
        status.textContent = '';
        var list = Object.keys(peers).map(function (k) { return peers[k]; });
        list.forEach(function (peer) {
          var color = peer.user.color || '#4f46e5';
          var chip = document.createElement('span');
          chip.className = 'aurora-collab-chip';
          chip.style.background = color;
          chip.style.color = ink(color);
          chip.textContent = peer.user.name || 'Guest';
          status.appendChild(chip);
          if (peer.offset == null) return;
          var r = rangeAtOffset(ed.editable, peer.offset);
          if (!r) return;
          var rect = r.getBoundingClientRect(), box = ed.editable.getBoundingClientRect();
          if (!rect || (!rect.width && !rect.height)) return;
          var caret = document.createElement('span');
          caret.className = 'aurora-collab-caret';
          caret.style.left = (rect.left - box.left + ed.editable.scrollLeft) + 'px';
          caret.style.top = (rect.top - box.top + ed.editable.scrollTop) + 'px';
          caret.style.background = color;
          var label = document.createElement('span');
          label.className = 'aurora-collab-caret-label';
          label.textContent = peer.user.name || 'Guest';
          label.style.background = color;
          label.style.color = ink(color);
          caret.appendChild(label);
          layer.appendChild(caret);
        });
        status.hidden = !list.length;
      }

      function applyRemote(html, selection, meta) {
        if (html === lastHtml) return;
        if (meta && !sameMarkup(meta)) return;
        suppress = true;
        var focus = document.activeElement === ed.editable;
        var offset = focus ? caretOffset() : null;
        try {
          ed._setEditableHTML(html);
          if (focus && offset != null) {
            var r = rangeAtOffset(ed.editable, offset);
            if (r) ed._setSelectionRange(r);
          }
          lastHtml = ed.getHTML();
          if (ed._setDirty) ed._setDirty(true);
          if (ed._scheduleStateUpdate) ed._scheduleStateUpdate();
        } finally {
          suppress = false;
        }
      }

      var transport, persistTimer = null;
      function endpointUrl() {
        if (!opts.endpoint) return null;
        var base = String(opts.endpoint).replace(/\/$/, '');
        return base + (base.indexOf('?') >= 0 ? '&' : '?') + 'room=' + encodeURIComponent(opts.room);
      }
      function headers() {
        var h = { 'Content-Type': 'application/json' };
        if (tokenValue) h.Authorization = 'Bearer ' + tokenValue;
        return h;
      }
      /** Applies recorded local splices to a snapshot, so neither side's text disappears. */
      function replay(baseHtml, entries) {
        var html = baseHtml;
        entries.forEach(function (e) {
          var start = Math.max(0, Math.min(html.length, e.start));
          var remove = Math.max(0, Math.min(html.length - start, e.remove));
          html = html.slice(0, start) + e.insert + html.slice(start + remove);
        });
        return html;
      }

      /** Drops journal entries the incoming snapshot already contains and replays the rest. */
      function mergeInto(remoteHtml, remoteRev) {
        journal = journal.filter(function (e) { return e.rev > remoteRev; });
        return journal.length ? replay(remoteHtml, journal) : remoteHtml;
      }

      function noteConflict(kept, serverHtml) {
        conflictOpen = true;
        var detail = { kept: kept, server: serverHtml, local: lastHtml, rev: rev };
        ed.emit('collab-conflict', detail);
        if (typeof opts.onConflict === 'function') opts.onConflict(detail);
        ed.notify(ed.t('collabConflict'), 'error', 2600);
      }

      function loadSnapshot() {
        var url = endpointUrl();
        if (!url || typeof fetch !== 'function') return Promise.resolve();
        return fetch(url, { credentials: 'same-origin', headers: headers() }).then(function (r) {
          if (r.status === 404) return null;
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).then(function (data) {
          if (!data || typeof data.html !== 'string' || data.html === lastHtml) return;
          if (typeof data.rev !== 'number' || data.rev < rev) return;
          var merged = mergeInto(data.html, data.rev);
          var hadLocal = merged !== data.html;
          applyRemote(merged, null, { client: 'server', markup: data.markup });
          rev = data.rev;
          journal = [];
          if (hadLocal) {
            var change = diff(data.html, merged);
            var next = rev + 1;
            transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            lastHtml = merged;
            rev = next;
            noteConflict('local', data.html);
          }
        }).catch(function () { /* the relay remains usable without durable snapshots */ });
      }
      function postSnapshot(url, baseRev, html, nextRev) {
        return fetch(url, {
          method: 'POST', credentials: 'same-origin', headers: headers(),
          body: JSON.stringify({ room: opts.room, rev: nextRev, baseRev: baseRev, html: html, markup: ed.markup, client: opts.client })
        });
      }
      function persistSnapshot() {
        if (!opts.endpoint || typeof fetch !== 'function') return;
        var url = endpointUrl();
        clearTimeout(persistTimer);
        persistTimer = setTimeout(function () {
          postSnapshot(url, rev - 1, lastHtml, rev).then(function (r) {
            if (r.status !== 409) return null;
            // The server has a newer revision: keep both sides by replaying local patches on
            // top of the server copy, then write that merged document with a fresh base revision.
            return r.json().catch(function () { return null; }).then(function (data) {
              if (!data || typeof data.html !== 'string') return null;
              var serverRev = typeof data.rev === 'number' ? data.rev : rev;
              // The server rejected the write, so every journalled local splice is still
              // unsaved. Replaying them keeps the writer's text; the server copy that was
              // replaced is reported to onConflict. Server revisions are not comparable to
              // this client's counter, so they are not used to filter the journal here.
              var merged = journal.length ? replay(data.html, journal) : data.html;
              journal = [];
              var change = diff(data.html, merged);
              var next = serverRev + (merged === data.html ? 0 : 1);
              rev = next;
              lastHtml = merged;
              applyRemote(merged, null, { client: 'server', markup: data.markup });
              if (merged !== data.html) {
                journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
                noteConflict('local', data.html);
              }
              return postSnapshot(url, serverRev, merged, next);
            });
          }).catch(function () { /* retry on the next edit or reconnect */ });
        }, opts.saveDebounce);
      }
      function onSubmit() {
        if (suppress) return;
        var html = ed.getHTML();
        if (html === lastHtml) return;
        var change = diff(lastHtml, html);
        var next = rev + 1;
        transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
        journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
        rev = next;
        lastHtml = html;
        persistSnapshot();
      }

      function onMessage(msg) {
        if (!msg || msg.client === opts.client) return;
        if (msg.type === 'hello') {
          transport.send({ type: 'presence', client: opts.client, user: opts.user, offset: caretOffset() });
          // A brand-new blank peer must not overwrite an established document. A peer with
          // changes offers its snapshot; a peer that joins later asks for one when it edits.
          if (rev > 0) transport.send({ type: 'snapshot', client: opts.client, rev: rev, html: lastHtml, markup: ed.markup });
        } else if (msg.type === 'markup') {
          // A profile switch is announced at once, before the next patch, so a peer can show the
          // mismatch (or the recovery) without waiting for an edit that would be ignored.
          sameMarkup(msg);
        } else if (msg.type === 'presence') {
          peers[msg.client] = { user: msg.user || { name: 'Guest', color: '#4f46e5' }, offset: msg.offset };
          renderPresence();
        } else if (msg.type === 'patch') {
          if (msg.baseRev !== rev) {
            // A patch based on an older revision cannot be applied here. Ask for the snapshot;
            // the answer merges any local changes still waiting on top of it.
            transport.send({ type: 'request', client: opts.client });
            return;
          }
          var html = lastHtml.slice(0, msg.start) + msg.insert + lastHtml.slice(msg.start + msg.remove);
          applyRemote(html, null, { client: msg.client, markup: msg.markup });
          rev = msg.rev;
          persistSnapshot();
        } else if (msg.type === 'request') {
          transport.send({ type: 'snapshot', client: opts.client, rev: rev, html: lastHtml, markup: ed.markup });
        } else if (msg.type === 'snapshot') {
          if (msg.rev < rev) return;
          var merged = mergeInto(msg.html, msg.rev);
          var kept = merged !== msg.html;
          if (merged !== lastHtml) applyRemote(merged, null, { client: msg.client, markup: msg.markup });
          journal = [];
          rev = msg.rev;
          if (kept) {
            var change = diff(msg.html, merged);
            var next = rev + 1;
            transport.send({ type: 'patch', client: opts.client, baseRev: rev, rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            journal.push({ rev: next, start: change.start, remove: change.remove, insert: change.insert, markup: ed.markup });
            lastHtml = merged;
            rev = next;
            noteConflict('local', msg.html);
          } else {
            ed.notify(ed.t('collabSynced'), 'ok', 1400);
          }
          persistSnapshot();
        }
      }

      transport = createTransport({ room: opts.room, url: opts.url, client: opts.client, user: opts.user, token: tokenValue }, onMessage, function (on) {
        connected = on;
        if (!on && rev > 0) ed.notify(ed.t('collabOffline'), 'error', 2600);
        if (on) {
          transport.send({ type: 'hello', room: opts.room, client: opts.client, user: opts.user, markup: ed.markup });
          transport.send({ type: 'presence', client: opts.client, user: opts.user, offset: caretOffset() });
          transport.send({ type: 'request', client: opts.client });
          loadSnapshot();
        }
        if (typeof opts.onStatus === 'function') opts.onStatus(on, { room: opts.room, client: opts.client });
      });

      var onChange = function () {
        if (suppress) return;
        clearTimeout(timer);
        timer = setTimeout(onSubmit, opts.debounce);
      };
      var onSelection = function () {
        clearTimeout(ed._collabPresenceTimer);
        ed._collabPresenceTimer = setTimeout(function () {
          transport.send({ type: 'presence', client: opts.client, user: opts.user, offset: caretOffset() });
        }, 80);
      };
      var onScroll = function () { renderPresence(); };
      var onMarkup = function () {
        // The local profile is part of the room's contract. Tell peers now; patches carry the
        // profile too, so an older peer still gets the mismatch. The blocked flags stay, so a
        // switch back to a peer's profile can report the recovery instead of staying silent.
        transport.send({ type: 'markup', markup: ed.markup });
      };
      ed.on('change', onChange);
      ed.on('markup', onMarkup);
      ed.editable.addEventListener('keyup', onSelection);
      ed.editable.addEventListener('mouseup', onSelection);
      ed.editable.addEventListener('scroll', onScroll);
      window.addEventListener('resize', onScroll);
      transport.send({ type: 'hello', room: opts.room, client: opts.client, user: opts.user, markup: ed.markup });
      ed.on('destroy', function () {
        clearTimeout(timer);
        clearTimeout(persistTimer);
        clearTimeout(ed._collabPresenceTimer);
        transport.close();
        window.removeEventListener('resize', onScroll);
        ed.editable.removeEventListener('scroll', onScroll);
        layer.remove(); status.remove();
      });

      return {
        connected: function () { return connected; },
        peers: function () { return Object.keys(peers).map(function (k) { return peers[k]; }); },
        snapshot: function () { return { rev: rev, html: lastHtml, markup: ed.markup }; },
        rev: function () { return rev; },
        pending: function () { return journal.length; },
        conflict: function () { return conflictOpen; },
        /** Clears the conflict flag after the merged document is written. */
        resolve: function () { conflictOpen = false; persistSnapshot(); return true; },
        /** 'connected' | 'offline' | 'conflict'. */
        status: function () { return !connected ? 'offline' : (conflictOpen ? 'conflict' : 'connected'); },
        close: function () { clearTimeout(persistTimer); transport.close(); }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/slash/aurora-slash.js ===== */
/* Plugin: slash commands. Typing "/" at the start of a line, or after a space, opens a
 * menu of block commands. Type to filter, use the arrow keys to move, then Enter or Tab to
 * run the command. Escape closes the menu. The "/" and the filter text are removed before
 * the command runs, so the command does not leave them behind.
 *
 * Options:
 *   trigger: '/'                 character that opens the menu
 *   commands: null               replace the default list: [{id, label, keywords?, run(ed)}]
 *   max: 10                      items shown at once
 *
 * Also exposes api.commands(), api.add(cmd), api.remove(id), api.close().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = { en: { slashLabel: 'Insert block', slashEmpty: 'No commands', slashP: 'Paragraph', slashH1: 'Heading 1', slashH2: 'Heading 2', slashH3: 'Heading 3', slashUl: 'Bulleted list', slashOl: 'Numbered list', slashQuote: 'Quote', slashCode: 'Code block', slashHr: 'Divider', slashTable: 'Table (3 × 3)' },
    de: { slashLabel: 'Block einfügen', slashEmpty: 'Keine Befehle', slashP: 'Absatz', slashH1: 'Überschrift 1', slashH2: 'Überschrift 2', slashH3: 'Überschrift 3', slashUl: 'Aufzählungsliste', slashOl: 'Nummerierte Liste', slashQuote: 'Zitat', slashCode: 'Codeblock', slashHr: 'Trennlinie', slashTable: 'Tabelle (3 × 3)' } };

  // The default commands call the editor's own methods, so they behave like the toolbar.
  var DEFAULTS = [
    { key: 'slashP', id: 'p',       label: 'Paragraph',       keywords: 'text normal absatz',  run: function (ed) { ed.setBlockType('p'); } },
    { key: 'slashH1', id: 'h1',      label: 'Heading 1',       keywords: 'title h1 überschrift 1',     run: function (ed) { ed.setBlockType('h1'); } },
    { key: 'slashH2', id: 'h2',      label: 'Heading 2',       keywords: 'subtitle h2 überschrift 2',  run: function (ed) { ed.setBlockType('h2'); } },
    { key: 'slashH3', id: 'h3',      label: 'Heading 3',       keywords: 'h3 überschrift 3',           run: function (ed) { ed.setBlockType('h3'); } },
    { key: 'slashUl', id: 'ul',      label: 'Bulleted list',   keywords: 'bullet list aufzählungsliste',  run: function (ed) { ed.toggleList('ul'); } },
    { key: 'slashOl', id: 'ol',      label: 'Numbered list',   keywords: 'number list nummerierte liste',  run: function (ed) { ed.toggleList('ol'); } },
    { key: 'slashQuote', id: 'quote',   label: 'Quote',           keywords: 'blockquote zitat',   run: function (ed) { ed.setBlockType('blockquote'); } },
    { key: 'slashCode', id: 'code',    label: 'Code block',      keywords: 'pre code codeblock',     run: function (ed) { ed.toggleCodeBlock(); } },
    { key: 'slashHr', id: 'hr',      label: 'Divider',         keywords: 'rule line hr trennlinie', run: function (ed) { ed.insertHorizontalRule(); } },
    { key: 'slashTable', id: 'table',   label: 'Table (3 × 3)',   keywords: 'grid tabelle (3 × 3)',         run: function (ed) { ed.insertTable({ rows: 3, cols: 3 }); } }
  ];

  AuroraDocs.registerPlugin({
    name: 'slash',
    displayName: 'Slash commands',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ trigger: '/', commands: null, max: 10 }, opts || {});
      var list = (cfg.commands || DEFAULTS).slice();
      var popup = null, items = [], active = 0, anchorRange = null;

      function close() {
        ed._detachInlinePopup(popup);
        popup = null; items = []; anchorRange = null;
      }

      function filter(q) {
        q = q.toLowerCase();
        return list.filter(function (c) {
          return (c.label + ' ' + (c.keywords || '')).toLowerCase().indexOf(q) >= 0;
        }).slice(0, cfg.max);
      }

      // The "/" must start the line or follow a space, so a URL or a fraction such as 1/2 does not open the menu.
      function currentQuery() {
        var sel = ed._currentRange();
        if (!sel || !sel.collapsed) return null;
        var node = sel.startContainer;
        if (node.nodeType !== 3) return null;
        var before = node.data.slice(0, sel.startOffset);
        var idx = before.lastIndexOf(cfg.trigger);
        if (idx < 0) return null;
        if (idx > 0 && !/\s/.test(before.charAt(idx - 1))) return null;
        var q = before.slice(idx + cfg.trigger.length);
        if (/\s/.test(q)) return null;
        return { node: node, start: idx, end: sel.startOffset, query: q };
      }

      function positionPopup() {
        var r = anchorRange && anchorRange.getBoundingClientRect ? anchorRange.getBoundingClientRect() : null;
        if (!r || !popup) return;
        ed._placeAtCaret(popup, r);
      }

      function render() {
        if (!popup) {
          popup = document.createElement('div');
          popup.className = 'aurora-popover aurora-slash-list';
          popup.setAttribute('role', 'listbox');
          popup.setAttribute('aria-label', ed.t('slashLabel'));
          // On the page body, fixed, so the editor's overflow cannot clip it.
          ed._attachInlinePopup(popup);
        }
        popup.textContent = '';
        if (!items.length) {
          popup.appendChild(Object.assign(document.createElement('div'), { className: 'aurora-cm-title', textContent: ed.t('slashEmpty') }));
          return;
        }
        items.forEach(function (c, i) {
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'aurora-popover-item';
          b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', i === active ? 'true' : 'false');
          b.textContent = c.key ? ed.t(c.key) : c.label;
          b.addEventListener('mousedown', function (e) { e.preventDefault(); run(c); });
          popup.appendChild(b);
        });
        positionPopup();
      }

      // Remove "/" and the filter text, then run the command at the caret.
      // Find the block that now holds the caret's position, and put the caret at its start.
      function placeCaretInBlock(anchor) {
        var node = anchor && anchor.isConnected ? anchor : ed.editable;
        var block = node.nodeType === 1 ? node : node.parentNode;
        while (block && block !== ed.editable && !/^(P|DIV|H[1-6]|LI|PRE|BLOCKQUOTE)$/.test(block.nodeName)) block = block.parentNode;
        if (!block || block === ed.editable) block = ed.editable.lastElementChild || ed.editable;
        // An empty block gets a <br> so the browser has a place to put typed text inside it.
        // Without it, the first character lands outside the block.
        var text = (block.textContent || '').replace(/\u200B/g, '');
        if (!text && !block.querySelector('br')) block.appendChild(document.createElement('br'));
        var r = document.createRange();
        var first = block.firstChild;
        if (first && first.nodeType === 3) r.setStart(first, 0);
        else r.setStart(block, 0);
        r.collapse(true);
        ed._setSelectionRange(r);
      }

      function run(c) {
        var q = currentQuery();
        if (!q) { close(); return; }
        var range = document.createRange();
        range.setStart(q.node, q.start);
        range.setEnd(q.node, q.end);
        range.deleteContents();
        var caret = document.createRange();
        caret.setStart(q.node, q.start);
        caret.collapse(true);
        ed._setSelectionRange(caret);
        close();
        try { c.run(ed); } catch (err) { ed.notify(String(err && err.message || err), 'error'); return; }
        // Commands that change the block (heading, list, quote) can leave the caret on the old container.
        // Put it at the start of the block the command produced, so typing continues there.
        placeCaretInBlock(caret.startContainer);
        ed.afterEdit();
        ed.emit('slash', { id: c.id });
      }

      ed.on('change', function () {
        var q = currentQuery();
        if (!q) { close(); return; }
        items = filter(q.query);
        active = Math.min(active, Math.max(0, items.length - 1));
        var rng = document.createRange();
        rng.setStart(q.node, q.start); rng.setEnd(q.node, q.end);
        anchorRange = rng;
        render();
      });

      ed.editable.addEventListener('keydown', function (e) {
        if (!popup) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); return; }
        if (!items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % items.length; render(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + items.length) % items.length; render(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); run(items[active]); }
      });
      ed.on('blur', close);

      return {
        commands: function () { return list.map(function (c) { return { id: c.id, label: c.label }; }); },
        add: function (c) { list.push(c); },
        remove: function (id) { list = list.filter(function (c) { return c.id !== id; }); },
        close: close
      };
    },
    destroy: function () {}
  });
})(window.AuroraDocs);


/* ===== plugins/spellcheck/aurora-spellcheck.js ===== */
/* Plugin: spell-check toggle. A toolbar button that turns the browser's own spell
 * checker on or off for the editor. The state is saved per editor and restored
 * on load. It uses the native spellcheck attribute, so the browser does the
 * checking and offers its own suggestions.
 *
 * Options: {enabled: true, lang: null (sets the lang attribute when given), onChange: fn(on)}
 * Also exposes api.enabled(), api.setEnabled(on), api.toggle().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { spellOn: 'Spell check on', spellOff: 'Spell check off', spellcheck: 'Spell check' },
    de: {
      spellOn: 'Rechtschreibprüfung an',
      spellOff: 'Rechtschreibprüfung aus',
      spellcheck: 'Rechtschreibprüfung'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'spellcheck',
    displayName: 'Spell check',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: true, lang: null, onChange: null }, opts || {});
      var key = 'aurora-spellcheck-' + (ed.root.id || 'default');
      var on = cfg.enabled;
      try {
        var saved = window.localStorage && localStorage.getItem(key);
        if (saved === 'on' || saved === 'off') on = saved === 'on';
      } catch (e) { /* storage may be blocked; keep the option value */ }

      function paint() {
        ed.editable.setAttribute('spellcheck', on ? 'true' : 'false');
        if (cfg.lang) ed.editable.setAttribute('lang', cfg.lang);
        // The toolbar button's pressed state comes from the command's active() hook; the core owns it.
        ed._updateButtonStates && ed._updateButtonStates();
      }

      function setEnabled(value) {
        on = !!value;
        try { if (window.localStorage) localStorage.setItem(key, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
        paint();
        ed.emit('spellcheck', { enabled: on });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        return on;
      }

      ed.addCommand({
        name: 'spellcheck', group: 'view', label: 'spellcheck', type: 'button',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      ed.on('ready', paint);
      paint();

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/blocks/aurora-blocks.js ===== */
/* Plugin: block outlines. A toolbar toggle that shows each content block in the
 * editor with a dotted outline, a colour for its element type and a small tag in
 * its top-left corner naming the type (Paragraph, Heading 1, List, Table, and so on).
 *
 * The outline and tag are CSS ::before and outline rules that apply only while
 * the editable has the class aurora-blocks-on. The type name comes from a
 * data-aurora-block attribute that the plugin sets while the outlines are shown and
 * removes when they are hidden, so neither the attribute nor the class ever reaches
 * the saved HTML.
 *
 * Options: {enabled: false, onChange: fn(on)}
 * Also exposes api.enabled(), api.setEnabled(on), api.toggle().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { blocksOn: 'Hide block outlines', blocksOff: 'Show block outlines', blocks: 'Block outlines' },
    de: { blocksOn: 'Blockrahmen ausblenden', blocksOff: 'Blockrahmen anzeigen', blocks: 'Blockrahmen' }
  };

  // Block-level elements that get an outline. Anything not listed here is left alone.
  var BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, table, figure, hr, div';

  AuroraDocs.registerPlugin({
    name: 'blocks',
    displayName: 'Block outlines',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ enabled: false, onChange: null }, opts || {});
      var on = !!cfg.enabled;

      // The label each element type shows in its tag. Keys are the element names.
      var TYPE_NAMES = {
        p: 'Paragraph', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', h4: 'Heading 4',
        h5: 'Heading 5', h6: 'Heading 6', ul: 'Bulleted list', ol: 'Numbered list', li: 'List item',
        blockquote: 'Quote', pre: 'Code block', table: 'Table', figure: 'Figure', hr: 'Divider', div: 'Container'
      };

      // Mark every block with its type. Blocks inside a table cell or a list item
      // are marked too, so nested content shows its own outline.
      function mark() {
        var blocks = ed.editable.querySelectorAll(BLOCK_SELECTOR);
        for (var i = 0; i < blocks.length; i++) {
          var el = blocks[i];
          // Skip the editor's own wrappers and anything that is not part of the content.
          if (el.closest('.aurora-dialog, .aurora-popover, .aurora-menu')) continue;
          var name = el.tagName.toLowerCase();
          el.setAttribute('data-aurora-block', TYPE_NAMES[name] || name);
          el.setAttribute('data-aurora-type', name);
        }
      }

      // Remove every marker, so none of them is left in the content after the outlines are hidden.
      function unmark() {
        var marked = ed.editable.querySelectorAll('[data-aurora-block], [data-aurora-type]');
        for (var i = 0; i < marked.length; i++) {
          marked[i].removeAttribute('data-aurora-block');
          marked[i].removeAttribute('data-aurora-type');
        }
      }

      function paint() {
        ed.editable.classList.toggle('aurora-blocks-on', on);
        if (on) mark(); else unmark();
        ed._updateButtonStates && ed._updateButtonStates();
      }

      function setEnabled(value) {
        on = !!value;
        paint();
        ed.emit('blocks', { enabled: on });
        if (typeof cfg.onChange === 'function') cfg.onChange.call(ed, on);
        return on;
      }

      // Keep the markers on blocks that are added while the outlines are shown.
      ed.on('change', function () { if (on) mark(); });

      ed.addCommand({
        name: 'blocks', group: 'view', label: 'blocks', type: 'button',
        active: function () { return on; },
        run: function () { setEnabled(!on); }
      });

      ed.on('ready', paint);
      paint();

      return {
        enabled: function () { return on; },
        setEnabled: setEnabled,
        toggle: function () { return setEnabled(!on); }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/snippets/aurora-snippets.js ===== */
/* Snippets plugin for AuroraDocs: reusable CMS blocks (cards, footers, author boxes, adverts).
 *
 * A toolbar button opens a picker of block icons. Each block is one HTML file on the server,
 * described in an index:
 *   [ { "id": "card", "name": "Card", "icon": "blocks/card.svg", "file": "blocks/card.html",
 *       "mode": "locked" } ]
 *
 * Modes (per block, default "locked"):
 *   locked  the snippet is wrapped in a single unit that cannot be split by typing. Only its
 *           inner content is editable. Deleting the unit removes it whole.
 *   inline  the snippet's markup is inserted as ordinary content.
 *
 * The CMS tags (for example <slider>, <cover>, <author>) are allowed through the sanitiser.
 * They are kept only with the attributes listed below. Event handler attributes are never kept.
 *
 * Options:
 *   index:    URL of the block index (default 'plugins/blocks/content/index.json')
 *   blocks:   an inline array in the same shape, used instead of fetching the index
 *   tags:     extra CMS tag names to allow (default: the CMS tags listed in DEFAULT_TAGS)
 *   attrs:    extra attributes to allow on those tags, as { tag: [names] }
 *
 * Methods: blocks(), insert(id), refresh().
 */
(function (AuroraDocs) {
  'use strict';

  // The CMS tags your site parses. Extend with the tags option; never list a tag here that runs script.
  var DEFAULT_TAGS = ['cover', 'slider', 'breadcrumb', 'item', 'items', 'print', 'pagenotes', 'author'];

  // Attributes a CMS tag may keep. Data attributes are the usual way a CMS passes settings.
  // The sanitiser matches whole attribute names, so a prefix such as 'data-' never matches.
  // List the data attributes your CMS uses here, or add more with the attrs option.
  var TAG_ATTRS = ['class', 'id', 'title', 'aria-label', 'role', 'href', 'src', 'alt',
    'data-speed', 'data-autoplay', 'data-interval', 'data-loop', 'data-id', 'data-type',
    'data-title', 'data-caption', 'data-url', 'data-href', 'data-label', 'data-name', 'data-role',
    'data-image', 'data-position', 'data-width', 'data-height', 'data-columns', 'data-size'];

  var strings = {
    en: {
      snippetsBtn: 'Blocks', snippetsTitle: 'Insert block', snippetsEmpty: 'No blocks are available.',
      snippetsLoadError: 'Could not load the block list.', snippetsFileError: 'Could not load this block.',
      snippetsLocked: 'Locked block', snippetsFill: 'Fill in block', snippetsBack: 'Back',
      snippetsActionLabel: 'When inserting', snippetsModeInsert: 'Insert at the cursor', snippetsModeReplace: 'Replace the whole document',
      snippetsInsert: 'Insert', snippetsCancel: 'Cancel'
    },
    de: {
      snippetsBtn: 'Blöcke', snippetsTitle: 'Block einfügen', snippetsEmpty: 'Keine Blöcke verfügbar.',
      snippetsLoadError: 'Die Blockliste konnte nicht geladen werden.',
      snippetsFileError: 'Dieser Block konnte nicht geladen werden.', snippetsLocked: 'Gesperrter Block',
      snippetsFill: 'Block ausfüllen', snippetsBack: 'Zurück', snippetsInsert: 'Einfügen', snippetsCancel: 'Abbrechen',
      fieldLabel_author_name: 'Name der Autorin / des Autors',
      fieldLabel_author_bio: 'Kurzbiografie',
      fieldLabel_author_url: 'Link zum Profil',
      fieldLabel_date: 'Datum',
      fieldLabel_date_time: 'Datum und Uhrzeit',
      fieldLabel_caption: 'Bildunterschrift',
      fieldLabel_privacy_url: 'Link zur Datenschutzerklärung',
      fieldLabel_contact_url: 'Link zu den Kontaktdaten',
      fieldLabel_item: 'Position',
      fieldLabel_headline: 'Überschrift',
      fieldLabel_text: 'Text',
      snippetsActionLabel: 'Beim Einfügen', snippetsModeInsert: 'An der Schreibmarke einfügen', snippetsModeReplace: 'Gesamtes Dokument ersetzen'
    }
  };

  function t(ed, key) {
    var lang = (ed.options.lang || 'en').slice(0, 2);
    return (strings[lang] && strings[lang][key]) || strings.en[key] || key;
  }

  function make(tag, attrs, text) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) el.hidden = true; }
      else el.setAttribute(k, attrs[k]);
    });
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // Only a plain id is accepted, so a block id cannot escape the markup it is written into.
  function safeId(id) { return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id); }

  function safeFile(path) {
    // Relative paths only, under the blocks folder; no scheme, no parent traversal.
    return typeof path === 'string' && !/^[a-z]+:/i.test(path) && !/^\/\//.test(path) && path.indexOf('..') < 0;
  }

  // A placeholder is {{name}} with a name of letters, digits, underscores, hyphens or dots.
  var PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g;

  function escapeHTML(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** The unique placeholder names in a block, in the order they first appear. */
  function placeholdersOf(html) {
    var seen = Object.create(null), names = [], m;
    PLACEHOLDER.lastIndex = 0;
    while ((m = PLACEHOLDER.exec(html)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); }
    }
    return names;
  }

  /** Replaces each {{name}} with the escaped value. A name with no value becomes ''. */
  function fill(html, values) {
    PLACEHOLDER.lastIndex = 0;
    return html.replace(PLACEHOLDER, function (_, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? escapeHTML(values[name]) : '';
    });
  }

  function humanize(name) {
    return name.replace(/[_.\-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  AuroraDocs.registerPlugin({
    name: 'snippets',
    displayName: 'Blocks',
    version: '1.0.0',
    strings: strings,   // merged into the editor's translation table, so toolbar labels resolve
    init: function (ed) {
      var cfg = Object.assign({ index: 'plugins/blocks/content/index.json', blocks: null, tags: [], attrs: {} }, ed.options.pluginOptions && ed.options.pluginOptions.snippets || {});
      var list = null, loading = null, fileCache = {};

      // The sanitiser keeps the CMS tags only when they are added here.
      var cmsTags = DEFAULT_TAGS.concat(cfg.tags || []).filter(function (x) { return /^[a-z][a-z0-9-]*$/.test(x); });
      var addAttrs = {};
      cmsTags.forEach(function (tag) { addAttrs[tag] = TAG_ATTRS.slice(); });
      Object.keys(cfg.attrs || {}).forEach(function (tag) {
        addAttrs[tag] = (addAttrs[tag] || []).concat(cfg.attrs[tag]);
      });
      ed.options.sanitize = Object.assign({}, ed.options.sanitize || {}, {
        addTags: (ed.options.sanitize && ed.options.sanitize.addTags || []).concat(cmsTags),
        addAttrs: Object.assign({}, ed.options.sanitize && ed.options.sanitize.addAttrs || {}, addAttrs, { div: ['data-aurora-snippet', 'contenteditable'] })
      });

      // Paths in the index are relative to the index's folder, as the templates plugin does.
      function folderOf(url) { var i = url.lastIndexOf('/'); return i < 0 ? '' : url.slice(0, i + 1); }

      function loadBlocks() {
        if (list) return Promise.resolve(list);
        if (cfg.blocks) { list = normalise(cfg.blocks, ''); return Promise.resolve(list); }
        if (loading) return loading;
        loading = fetch(cfg.index, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).then(function (data) {
          list = normalise(data, folderOf(cfg.index));
          return list;
        }).catch(function () {
          loading = null;
          return null;
        });
        return loading;
      }

      /** Keeps only entries with a valid id, a name and a safe file path. */
      function normalise(data, base) {
        if (!Array.isArray(data)) return [];
        return data.filter(function (b) {
          return b && safeId(b.id) && typeof b.name === 'string' && b.name.trim() && safeFile(b.file);
        }).map(function (b) {
          return {
            id: b.id, name: String(b.name).slice(0, 80), file: base + b.file,
            icon: b.icon && safeFile(b.icon) ? base + b.icon : null,
            mode: b.mode === 'inline' ? 'inline' : 'locked'
          };
        });
      }

      function loadFile(b) {
        if (fileCache[b.id] !== undefined) return Promise.resolve(fileCache[b.id]);
        return fetch(b.file, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        }).then(function (html) {
          fileCache[b.id] = html;
          return html;
        });
      }

      /** Builds the locked unit: a non-editable wrapper with one editable inner area. */
      function lockedMarkup(b, html) {
        var clean = ed.sanitize(html);
        return '<div data-aurora-snippet="' + b.id + '" contenteditable="false">' +
          '<div class="snippet-body" contenteditable="true">' + clean + '</div></div>';
      }

      /** Inserts a block's HTML at the caret the user had before the dialog opened. */
      function insertMarkup(b, html, action) {
        var markup = b.mode === 'inline' ? html : lockedMarkup(b, html);
        if (action === 'replace') {
          // Replace the whole document. setHTML keeps it undoable and marks it dirty.
          ed.setHTML(ed.sanitize(markup));
        } else {
          ed._restoreRange();
          ed.insertHTML(markup);
        }
        ed.emit('snippets:insert', { id: b.id, mode: b.mode, action: action || 'insert' });
      }

      /**
       * Loads a block. A block with {{placeholders}} resolves to { placeholders: [...], html }
       * so the dialog can ask for values. A block without any resolves to { placeholders: [], html }.
       */
      function prepareBlock(b) {
        return loadFile(b).then(function (html) {
          return { block: b, html: html, placeholders: placeholdersOf(html) };
        });
      }

      /** Insert at the cursor, or replace the whole document: two radio buttons. */
      var modeCount = 0;
      function actionChoice(initial) {
        var n = ++modeCount;
        var group = make('fieldset', { class: 'aurora-snippets-mode' });
        group.appendChild(make('legend', { text: t(ed, 'snippetsActionLabel') }));
        var picked = initial || 'insert';
        [['insert', 'snippetsModeInsert'], ['replace', 'snippetsModeReplace']].forEach(function (pair) {
          var id = 'aurora-snip-mode-' + pair[0] + '-' + n;
          var input = make('input', { type: 'radio', name: 'aurora-snip-mode-' + n, id: id, value: pair[0] });
          if (picked === pair[0]) input.checked = true;
          input.addEventListener('change', function () { if (input.checked) picked = pair[0]; });
          var row = make('div', { class: 'aurora-snippets-mode-opt' });
          row.appendChild(input);
          row.appendChild(make('label', { 'for': id, text: t(ed, pair[1]) }));
          group.appendChild(row);
        });
        group.getChoice = function () { return picked; };
        return group;
      }

      function insertBlock(b) {
        return prepareBlock(b).then(function (p) {
          insertMarkup(b, p.html);
          return true;
        }).catch(function () {
          ed.notify(t(ed, 'snippetsFileError'), 'error');
          return false;
        });
      }

      ed.addCommand({
        name: 'snippets', label: 'snippetsBtn', group: 'plugin', type: 'button',
        run: function (editor) { editor.openModal('snippets', { title: 'snippetsTitle' }); }
      });

      ed.registerModal('snippets', function (api) {
        // The builder fills api.body, as the other modals do. It does not return a value.
        var msg = make('p', { class: 'aurora-snippets-msg', role: 'status' });
        var grid = make('div', { class: 'aurora-snippets-grid', role: 'list' });
        var form = make('div', { class: 'aurora-snippets-form', hidden: 'hidden' });
        api.body.appendChild(msg);
        api.body.appendChild(grid);
        api.body.appendChild(form);

        var back = make('button', { type: 'button', class: 'aurora-secondary', text: t(ed, 'snippetsBack') });
        var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t(ed, 'snippetsCancel') });
        var primary = make('button', { type: 'button', class: 'aurora-primary', text: t(ed, 'snippetsInsert') });
        back.hidden = true; primary.hidden = true;
        api.foot.appendChild(back); api.foot.appendChild(cancel); api.foot.appendChild(primary);
        cancel.addEventListener('click', api.close);

        var current = null;      // the prepared block being filled in
        var fields = {};         // placeholder name -> input
        var modeGroup = null;    // the Insert / Replace choice in the open form

        function showPicker() {
          current = null; fields = {};
          form.hidden = true; form.textContent = '';
          grid.hidden = false; back.hidden = true; primary.hidden = true;
          msg.textContent = '';
          var first = grid.querySelector('button');
          if (first) first.focus();
        }

        function showForm(p) {
          grid.hidden = true; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          fields = {};
          var heading = make('h3', { class: 'aurora-snippets-title', text: t(ed, 'snippetsFill') + ': ' + p.block.name });
          form.appendChild(heading);
          modeGroup = actionChoice('insert');
          form.appendChild(modeGroup);
          p.placeholders.forEach(function (name) {
            // Date and date-time names get a native picker; other names get a text box.
            var fieldKey = 'fieldLabel_' + name;
            var labelText = ed.t(fieldKey) !== fieldKey ? ed.t(fieldKey) : humanize(name);
            var built = window.AuroraFields.build(name, labelText);
            form.appendChild(built.label);
            fields[name] = built.input;
          });
          var first = form.querySelector('input'); if (first) first.focus();
        }

        function insertFilled() {
          if (!current) return;
          var values = {};
          Object.keys(fields).forEach(function (name) { values[name] = window.AuroraFields.valueOf(fields[name]); });
          insertMarkup(current.block, fill(current.html, values), modeGroup.getChoice());
          api.close();
        }

        primary.addEventListener('click', insertFilled);

        /** A block with no placeholders: show the Insert or Replace choice before inserting. */
        function showConfirm(p) {
          current = p; fields = {};
          grid.hidden = true; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          form.appendChild(make('h3', { class: 'aurora-snippets-title', text: p.block.name }));
          modeGroup = actionChoice('insert');
          form.appendChild(modeGroup);
          primary.focus();
        }
        back.addEventListener('click', showPicker);

        /** Choosing a block: insert it straight away when it has no placeholders, else show the form. */
        function choose(b) {
          msg.textContent = '';
          prepareBlock(b).then(function (p) {
            if (!p.placeholders.length) {
              showConfirm(p);
              return;
            }
            current = p;
            showForm(p);
          }).catch(function () {
            msg.textContent = t(ed, 'snippetsFileError');
          });
        }

        loadBlocks().then(function (blocks) {
          if (blocks === null) { msg.textContent = t(ed, 'snippetsLoadError'); return; }
          if (!blocks.length) { msg.textContent = t(ed, 'snippetsEmpty'); return; }
          blocks.forEach(function (b) {
            var btn = make('button', { type: 'button', class: 'aurora-snippet-tile', role: 'listitem', 'data-id': b.id, 'aria-label': b.name + (b.mode === 'locked' ? ' (' + t(ed, 'snippetsLocked') + ')' : '') });
            if (b.icon) btn.appendChild(make('img', { src: b.icon, alt: '', width: 48, height: 48 }));
            btn.appendChild(make('span', { class: 'aurora-snippet-name', text: b.name }));
            btn.addEventListener('click', function () { choose(b); });
            grid.appendChild(btn);
          });
          var first = grid.querySelector('button');
          if (first) first.focus();
        });

        showPicker();
      });

      return {
        blocks: function () { return loadBlocks().then(function (l) { return l || []; }); },
        insert: function (id) {
          return loadBlocks().then(function (l) {
            var b = (l || []).filter(function (x) { return x.id === id; })[0];
            return b ? insertBlock(b) : false;
          });
        },
        refresh: function () { list = null; loading = null; fileCache = {}; return loadBlocks(); }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/map/aurora-map.js ===== */
/* Plugin: OpenStreetMap location picker. A toolbar button opens a dialog where the writer
 * finds a place by name, or clicks the map, or types latitude and longitude. Confirming
 * inserts a static map image at those coordinates, with the OpenStreetMap credit and a link
 * to the location on openstreetmap.org.
 *
 * Tiles come from tile.openstreetmap.org and place search from nominatim.openstreetmap.org.
 * Both are used under the OSMF policies: search is limited to one request per second, the
 * credit is always shown, and the sandbox or page must be able to reach those hosts.
 *
 * The map is drawn from plain tile images with no map library. The static map is inserted
 * as an image, so the saved content does not depend on the live tile server.
 *
 * Options:
 *   zoom:        14            starting zoom (1-18)
 *   width:       480           width of the inserted map in pixels
 *   height:      300           height of the inserted map in pixels
 *   tileUrl:     'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
 *   searchUrl:   'https://nominatim.openstreetmap.org/search'
 *   language:    ''            optional Accept-Language value for place names, e.g. 'de'
 *   searchDelay: 1000          milliseconds between search requests (the policy allows one a second)
 *
 * Public API (editor.getPlugin('map')):
 *   insertMap(lat, lon, opts)  insert a map at the given position without the dialog
 *   search(text)               resolves to [{ name, lat, lon }] (throttled)
 *   tileUrl(lat, lon, zoom)    the static tile URL the map is built from
 *   mapUrl(lat, lon, zoom)     the openstreetmap.org link for a position
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mapTitle: 'Insert map', mapInsert: 'Insert map', mapFind: 'Find a place', mapFindBtn: 'Search',
      mapLat: 'Latitude', mapLon: 'Longitude', mapZoom: 'Zoom', mapNone: 'No places found',
      mapHint: 'Click the map to place the marker', mapCredit: '© OpenStreetMap contributors',
      mapBadCoords: 'Enter a latitude between -90 and 90 and a longitude between -180 and 180.',
      mapSearchFailed: 'The place search is unavailable. Enter the coordinates instead.',
      mapTooFast: 'Please wait a moment before searching again.', mapLabel: 'Map', mapCommand: 'Map',
      mapTileLoad: 'Loading map', mapViewLabel: 'Map. Drag to move, scroll or use + and − to zoom.', mapZoomIn: 'Zoom in', mapZoomOut: 'Zoom out'
    },
    de: {
      mapTitle: 'Karte einfügen', mapInsert: 'Karte einfügen', mapFind: 'Ort suchen', mapFindBtn: 'Suchen',
      mapLat: 'Breitengrad', mapLon: 'Längengrad', mapZoom: 'Zoom', mapNone: 'Keine Orte gefunden',
      mapHint: 'Auf die Karte klicken, um die Markierung zu setzen', mapCredit: '© OpenStreetMap-Mitwirkende',
      mapBadCoords: 'Breitengrad zwischen -90 und 90 und Längengrad zwischen -180 und 180 eingeben.',
      mapSearchFailed: 'Die Ortssuche ist nicht verfügbar. Bitte die Koordinaten eingeben.',
      mapTooFast: 'Bitte kurz warten, bevor erneut gesucht wird.', mapLabel: 'Karte', mapCommand: 'Karte',
      mapTileLoad: 'Karte wird geladen', mapViewLabel: 'Karte. Ziehen zum Verschieben, Scrollen oder + und − zum Zoomen.', mapZoomIn: 'Vergrößern', mapZoomOut: 'Verkleinern'
    }
  };

  // Web Mercator (EPSG:3857) maths, as used by OpenStreetMap's slippy tiles.
  function lonToX(lon, z) { return (lon + 180) / 360 * Math.pow(2, z); }
  function latToY(lat, z) {
    var r = lat * Math.PI / 180;
    return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z);
  }
  function validCoords(lat, lon) {
    return isFinite(lat) && isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  }
  function clampZoom(z) { return Math.max(1, Math.min(18, Math.round(Number(z) || 14))); }

  /** Attributes safe to put in a URL or text: numbers only, so no markup can come from a coordinate. */
  function num(v, digits) { return Number(v).toFixed(digits == null ? 6 : digits); }

  AuroraDocs.registerPlugin({
    name: 'map',
    displayName: 'Map',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({
        zoom: 14, width: 480, height: 300,
        tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        searchUrl: 'https://nominatim.openstreetmap.org/search',
        language: '', searchDelay: 1000
      }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };

      function tileUrl(lat, lon, zoom) {
        var z = clampZoom(zoom);
        var x = Math.floor(lonToX(lon, z)), y = Math.floor(latToY(lat, z));
        return cfg.tileUrl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
      }
      function mapUrl(lat, lon, zoom) {
        return 'https://www.openstreetmap.org/?mlat=' + num(lat) + '&mlon=' + num(lon) + '#map=' + clampZoom(zoom) + '/' + num(lat) + '/' + num(lon);
      }

      // Search is throttled to the policy's limit: at most one request per cfg.searchDelay.
      var lastSearch = 0;
      function search(text) {
        var q = String(text || '').trim();
        if (!q) return Promise.resolve([]);
        var wait = lastSearch + cfg.searchDelay - Date.now();
        if (wait > 0) return Promise.reject(new Error('throttled'));
        lastSearch = Date.now();
        var url = cfg.searchUrl + '?format=json&limit=6&q=' + encodeURIComponent(q);
        var headers = { Accept: 'application/json' };
        if (cfg.language) headers['Accept-Language'] = cfg.language;
        return fetch(url, { headers: headers, credentials: 'omit' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) {
            return (Array.isArray(list) ? list : []).map(function (p) {
              return { name: String(p.display_name || '').slice(0, 200), lat: parseFloat(p.lat), lon: parseFloat(p.lon) };
            }).filter(function (p) { return validCoords(p.lat, p.lon) && p.name; });
          });
      }

      /** Builds the static map figure: a grid of tiles, a centre marker and the credit line. */
      function buildFigure(lat, lon, zoom, size) {
        var z = clampZoom(zoom);
        var w = Math.max(120, Math.min(1200, Math.round(size.width || cfg.width)));
        var h = Math.max(90, Math.min(900, Math.round(size.height || cfg.height)));
        var cx = lonToX(lon, z), cy = latToY(lat, z);
        // The tile grid covers the figure, centred on the point.
        var left = cx * 256 - w / 2, top = cy * 256 - h / 2;
        var figure = document.createElement('figure');
        figure.className = 'osm-map';
        var frame = document.createElement('div');
        frame.className = 'osm-map-frame';
        frame.style.width = w + 'px';
        frame.style.height = h + 'px';
        var x0 = Math.floor(left / 256), y0 = Math.floor(top / 256);
        var x1 = Math.floor((left + w) / 256), y1 = Math.floor((top + h) / 256);
        var max = Math.pow(2, z);
        for (var ty = y0; ty <= y1; ty++) {
          for (var tx = x0; tx <= x1; tx++) {
            if (ty < 0 || ty >= max) continue;
            var wrapX = ((tx % max) + max) % max;
            var img = document.createElement('img');
            img.src = cfg.tileUrl.replace('{z}', z).replace('{x}', wrapX).replace('{y}', ty);
            img.alt = '';
            img.width = 256; img.height = 256;
            img.style.left = (tx * 256 - left) + 'px';
            img.style.top = (ty * 256 - top) + 'px';
            img.className = 'osm-map-tile';
            // A tile is part of the map widget, not a picture the writer can resize or rotate.
            img.setAttribute('data-aurora-no-resize', '');
            frame.appendChild(img);
          }
        }
        var pin = document.createElement('span');
        pin.className = 'osm-map-pin';
        pin.setAttribute('aria-hidden', 'true');
        frame.appendChild(pin);
        figure.appendChild(frame);
        var cap = document.createElement('figcaption');
        var link = document.createElement('a');
        link.href = mapUrl(lat, lon, z);
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        link.textContent = t('mapCredit');
        cap.appendChild(link);
        figure.appendChild(cap);
        return figure;
      }

      /**
       * Interactive map view. Drag pans, the mouse wheel and the + / - buttons zoom, and every
       * change rebuilds the tile grid from the new centre and zoom. onChange receives the centre
       * and zoom, so the caller can keep its coordinate fields in step. The saved map is still the
       * static figure from buildFigure; this view is only the editing surface.
       */
      function buildView(lat, lon, zoom, size, onChange) {
        var z = clampZoom(zoom);
        var w = Math.max(120, Math.min(1200, Math.round(size.width || cfg.width)));
        var h = Math.max(90, Math.min(900, Math.round(size.height || cfg.height)));
        var c = { lat: lat, lon: lon, zoom: z };
        var wrap = document.createElement('div');
        wrap.className = 'osm-map-view';
        var frame = document.createElement('div');
        frame.className = 'osm-map-frame osm-map-live';
        frame.style.width = w + 'px';
        frame.style.height = h + 'px';
        frame.tabIndex = 0;
        frame.setAttribute('role', 'application');
        frame.setAttribute('aria-label', t('mapViewLabel'));
        var pin = document.createElement('span');
        pin.className = 'osm-map-pin';
        pin.setAttribute('aria-hidden', 'true');
        frame.appendChild(pin);
        wrap.appendChild(frame);

        var bar = document.createElement('div');
        bar.className = 'osm-map-zoombar';
        var zin = document.createElement('button');
        zin.type = 'button'; zin.className = 'aurora-secondary osm-map-zin';
        zin.textContent = '+'; zin.setAttribute('aria-label', t('mapZoomIn'));
        var zout = document.createElement('button');
        zout.type = 'button'; zout.className = 'aurora-secondary osm-map-zout';
        zout.textContent = '\u2212'; zout.setAttribute('aria-label', t('mapZoomOut'));
        bar.appendChild(zin); bar.appendChild(zout);
        wrap.appendChild(bar);

        function centreXY() { return { x: lonToX(c.lon, c.zoom), y: latToY(c.lat, c.zoom) }; }

        function draw() {
          // Clear only the tiles, keep the pin.
          Array.prototype.slice.call(frame.querySelectorAll('img.osm-map-tile')).forEach(function (n) { n.remove(); });
          var cen = centreXY();
          var left = cen.x * 256 - w / 2, top = cen.y * 256 - h / 2;
          var x0 = Math.floor(left / 256), y0 = Math.floor(top / 256);
          var x1 = Math.floor((left + w) / 256), y1 = Math.floor((top + h) / 256);
          var max = Math.pow(2, c.zoom);
          for (var ty = y0; ty <= y1; ty++) {
            for (var tx = x0; tx <= x1; tx++) {
              if (ty < 0 || ty >= max) continue;
              var wrapX = ((tx % max) + max) % max;
              var img = document.createElement('img');
              img.src = cfg.tileUrl.replace('{z}', c.zoom).replace('{x}', wrapX).replace('{y}', ty);
              img.alt = '';
              img.width = 256; img.height = 256;
              img.className = 'osm-map-tile';
              img.draggable = false;
              img.style.left = (tx * 256 - left) + 'px';
              img.style.top = (ty * 256 - top) + 'px';
              frame.insertBefore(img, pin);
            }
          }
          if (onChange) onChange({ lat: c.lat, lon: c.lon, zoom: c.zoom });
        }

        // Pan by moving the centre in tile-pixel units, then convert back to lat/lon.
        function panBy(dx, dy) {
          var cen = centreXY();
          var x = cen.x - dx / 256, y = cen.y - dy / 256;
          var n = Math.PI - 2 * Math.PI * y / Math.pow(2, c.zoom);
          c.lat = 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
          c.lon = x / Math.pow(2, c.zoom) * 360 - 180;
          c.lat = Math.max(-85, Math.min(85, c.lat));
          c.lon = ((c.lon + 540) % 360) - 180;
          draw();
        }

        function setZoom(z2) {
          var nz = clampZoom(z2);
          if (nz === c.zoom) return;
          c.zoom = nz;
          draw();
        }

        // Drag to pan.
        var drag = null;
        frame.addEventListener('pointerdown', function (e) {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          drag = { x: e.clientX, y: e.clientY };
          frame.classList.add('osm-map-dragging');
          frame.setPointerCapture && frame.setPointerCapture(e.pointerId);
          e.preventDefault();
        });
        frame.addEventListener('pointermove', function (e) {
          if (!drag) return;
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          drag = { x: e.clientX, y: e.clientY };
          panBy(dx, dy);
        });
        function endDrag() { drag = null; frame.classList.remove('osm-map-dragging'); }
        frame.addEventListener('pointerup', endDrag);
        frame.addEventListener('pointercancel', endDrag);

        // Wheel to zoom one level per notch.
        frame.addEventListener('wheel', function (e) {
          e.preventDefault();
          setZoom(c.zoom + (e.deltaY < 0 ? 1 : -1));
        }, { passive: false });

        // Keyboard: arrows pan, + and - zoom.
        frame.addEventListener('keydown', function (e) {
          var step = 64;
          if (e.key === 'ArrowLeft') panBy(step, 0);
          else if (e.key === 'ArrowRight') panBy(-step, 0);
          else if (e.key === 'ArrowUp') panBy(0, step);
          else if (e.key === 'ArrowDown') panBy(0, -step);
          else if (e.key === '+' || e.key === '=') setZoom(c.zoom + 1);
          else if (e.key === '-' || e.key === '_') setZoom(c.zoom - 1);
          else return;
          e.preventDefault();
        });

        zin.addEventListener('click', function () { setZoom(c.zoom + 1); });
        zout.addEventListener('click', function () { setZoom(c.zoom - 1); });

        draw();
        return {
          el: wrap,
          frame: frame,
          centre: function () { return { lat: c.lat, lon: c.lon, zoom: c.zoom }; },
          set: function (lat2, lon2, zoom2) {
            c.lat = lat2; c.lon = lon2; c.zoom = clampZoom(zoom2 || c.zoom); draw();
          }
        };
      }

      /** Inserts the map at a position. Returns the inserted figure. */
      function insertMap(lat, lon, o) {
        o = o || {};
        lat = Number(lat); lon = Number(lon);
        if (!validCoords(lat, lon)) throw new Error('invalid coordinates');
        var fig = buildFigure(lat, lon, o.zoom || cfg.zoom, { width: o.width || cfg.width, height: o.height || cfg.height });
        // Serialise through the sanitiser so the saved markup matches what every other content path produces.
        ed.insertHTML(ed.sanitize(fig.outerHTML));
        return fig;
      }

      ed.registerModal('map', function (api) {
        var state = { lat: 51.5072, lon: -0.1276, zoom: clampZoom(cfg.zoom) };
        var body = api.body;
        body.classList.add('osm-map-dialog');

        var findRow = document.createElement('div');
        findRow.className = 'aurora-field';
        var findLabel = document.createElement('label');
        findLabel.textContent = t('mapFind');
        var findInput = document.createElement('input');
        findInput.type = 'search';
        findInput.id = 'osm-map-find';
        findLabel.htmlFor = findInput.id;
        var findBtn = document.createElement('button');
        findBtn.type = 'button';
        findBtn.className = 'aurora-secondary';
        findBtn.textContent = t('mapFindBtn');
        var findBox = document.createElement('div');
        findBox.className = 'osm-map-find-box';
        findBox.appendChild(findInput);
        findBox.appendChild(findBtn);
        findRow.appendChild(findLabel);
        findRow.appendChild(findBox);
        body.appendChild(findRow);

        var results = document.createElement('ul');
        results.className = 'osm-map-results';
        results.setAttribute('role', 'listbox');
        results.hidden = true;
        body.appendChild(results);

        var preview = document.createElement('div');
        preview.className = 'osm-map-preview';
        preview.setAttribute('role', 'group');
        preview.setAttribute('aria-label', t('mapHint'));
        var hint = document.createElement('p');
        hint.className = 'osm-map-hint';
        hint.textContent = t('mapHint');
        body.appendChild(hint);
        body.appendChild(preview);

        var coords = document.createElement('div');
        coords.className = 'osm-map-coords';
        var latIn = inputRow(coords, t('mapLat'), 'number', state.lat, 'osm-map-lat');
        var lonIn = inputRow(coords, t('mapLon'), 'number', state.lon, 'osm-map-lon');
        var zoomIn = inputRow(coords, t('mapZoom'), 'number', state.zoom, 'osm-map-zoom');
        latIn.min = '-90'; latIn.max = '90'; latIn.step = 'any';
        lonIn.min = '-180'; lonIn.max = '180'; lonIn.step = 'any';
        zoomIn.min = '1'; zoomIn.max = '18'; zoomIn.step = '1';
        body.appendChild(coords);

        var err = document.createElement('p');
        err.className = 'osm-map-error';
        err.setAttribute('role', 'alert');
        body.appendChild(err);

        function inputRow(parent, label, type, value, id) {
          var row = document.createElement('div');
          row.className = 'aurora-field';
          var l = document.createElement('label');
          l.textContent = label;
          var i = document.createElement('input');
          i.type = type; i.value = String(value); i.id = id;
          l.htmlFor = id;
          row.appendChild(l); row.appendChild(i);
          parent.appendChild(row);
          return i;
        }

        var live = null;
        // Keeps the coordinate fields in step with the view. The view calls back on every pan or zoom.
        function syncFields() {
          latIn.value = num(state.lat, 5);
          lonIn.value = num(state.lon, 5);
          zoomIn.value = String(state.zoom);
        }
        function draw() {
          if (!live) {
            preview.textContent = '';
            live = buildView(state.lat, state.lon, state.zoom, { width: 440, height: 260 }, function (c) {
              state.lat = c.lat; state.lon = c.lon; state.zoom = c.zoom;
              syncFields();
            });
            preview.appendChild(live.el);
          } else {
            live.set(state.lat, state.lon, state.zoom);
          }
          syncFields();
        }

        function setPosition(lat, lon, zoom) {
          state.lat = lat; state.lon = lon;
          if (zoom) state.zoom = clampZoom(zoom);
          err.textContent = '';
          draw();
        }

        function fromInputs() {
          var lat = parseFloat(latIn.value), lon = parseFloat(lonIn.value), zoom = parseInt(zoomIn.value, 10);
          if (!validCoords(lat, lon)) { err.textContent = t('mapBadCoords'); return false; }
          state.lat = lat; state.lon = lon; state.zoom = clampZoom(zoom);
          err.textContent = '';
          draw();
          return true;
        }

        function showResults(list) {
          results.textContent = '';
          if (!list.length) {
            var none = document.createElement('li');
            none.className = 'osm-map-none';
            none.textContent = t('mapNone');
            results.appendChild(none);
          } else {
            list.forEach(function (p) {
              var li = document.createElement('li');
              li.setAttribute('role', 'option');
              li.tabIndex = 0;
              li.className = 'osm-map-result';
              li.textContent = p.name;
              var pick = function () { setPosition(p.lat, p.lon, state.zoom); results.hidden = true; };
              li.addEventListener('click', pick);
              li.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pick(); } });
              results.appendChild(li);
            });
          }
          results.hidden = false;
        }

        function runSearch() {
          err.textContent = '';
          search(findInput.value).then(showResults).catch(function (e) {
            if (e && e.message === 'throttled') {
              err.textContent = t('mapTooFast');
            } else if (!findInput.value.trim()) {
              results.hidden = true;
            } else {
              err.textContent = t('mapSearchFailed');
            }
          });
        }

        findBtn.addEventListener('click', runSearch);
        findInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } });

        [latIn, lonIn, zoomIn].forEach(function (i) {
          i.addEventListener('change', fromInputs);
        });

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel') || 'Cancel';
        cancel.addEventListener('click', api.close);
        var insert = document.createElement('button');
        insert.type = 'button';
        insert.className = 'aurora-primary';
        insert.textContent = t('mapInsert');
        insert.addEventListener('click', function () {
          if (!fromInputs()) return;
          insertMap(state.lat, state.lon, { zoom: state.zoom });
          api.close();
        });
        api.foot.appendChild(cancel);
        api.foot.appendChild(insert);

        draw();
      });

      ed.addCommand({
        name: 'map', group: 'insert', type: 'button', label: 'mapCommand', icon: 'map',
        run: function () { ed.openModal('map', { title: 'mapTitle' }); }
      });

      return {
        insertMap: insertMap,
        search: search,
        tileUrl: tileUrl,
        mapUrl: mapUrl
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/seo/aurora-seo.js ===== */
/* Plugin: SEO check. A toolbar button that checks the editor's content against
 * Google's published guidance. It shows a busy overlay while the check runs, locks
 * the editable during that time, then marks each problem in place: an outline and a
 * tinted background coloured by severity. Hovering a marked element shows its
 * description in a small tip beside it. No dialog is opened.
 *
 * Severity: 'error' (red) must be fixed. 'warning' (amber) is a suggestion.
 * The marks are removed when the button is pressed again, and they are never saved:
 * getHTML() returns the content without them.
 *
 * Checks (guidance from Google Search Central):
 *   - H1 use: with warnH1 on, flags an H1 in the editor (your CMS adds the page H1)
 *   - heading order: no level skipped, such as H2 straight to H4
 *   - a descriptive first heading, not a vague word such as "Home"
 *   - images have alt text that describes the image (not missing, a file name or repeated keywords)
 *   - links have descriptive text (not empty or "click here")
 *   - content length (minWords) and paragraph length
 *
 * Options:
 *   warnH1: false  flag an H1 in the editor (default off)
 *   checks: {}     turn individual checks off, for example {headingOrder: false}
 *   minWords: 300  content below this many words gets a notice (0 turns it off)
 *   onReport: fn(report)  called with the report after each check
 *
 * Also exposes api.run() (checks now and returns the report), api.clear(),
 * api.visible(), api.setVisible(on) and api.setOption(name, value).
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      seo: 'SEO check',
      seoChecking: 'Checking content…',
      seoClear: 'Clear SEO marks',
      seoNone: 'No SEO problems found.',
      seoErrorTag: 'Fix',
      seoWarningTag: 'Suggestion',
      seoH1Used: 'This content has an H1 heading. Your CMS adds the page H1, so use H2 or lower here.',
      seoHeadingSkip: 'The heading level jumps from H{from} to H{to}. Use the levels in order.',
      seoHeadingVague: 'This first heading is vague. Use a descriptive title.',
      seoImgNoAlt: 'This image has no alt text. Describe what it shows.',
      seoImgFileName: 'This alt text looks like a file name. Describe the image instead.',
      seoImgStuffed: 'This alt text repeats words. Describe the image in plain words.',
      seoLinkEmpty: 'This link has no text. Add text that says where it goes.',
      seoLinkVague: 'This link says "{text}". Use text that describes where it goes.',
      seoShort: 'The content is {n} words. Consider adding more useful detail.',
      seoLongPara: 'This paragraph has {n} words. Shorter paragraphs are easier to read.'
    },
    de: {
      seo: 'SEO-Prüfung',
      seoChecking: 'Inhalt wird geprüft…',
      seoClear: 'SEO-Markierungen entfernen',
      seoNone: 'Keine SEO-Probleme gefunden.',
      seoErrorTag: 'Beheben',
      seoWarningTag: 'Hinweis',
      seoH1Used: 'Dieser Inhalt hat eine H1-Überschrift. Ihr CMS setzt die Seiten-H1, daher hier H2 oder niedriger verwenden.',
      seoHeadingSkip: 'Die Überschriftenebene springt von H{from} auf H{to}. Nutzen Sie die Ebenen in Reihenfolge.',
      seoHeadingVague: 'Diese erste Überschrift ist unklar. Verwenden Sie einen aussagekräftigen Titel.',
      seoImgNoAlt: 'Dieses Bild hat keinen Alternativtext. Beschreiben Sie, was es zeigt.',
      seoImgFileName: 'Dieser Alternativtext sieht aus wie ein Dateiname. Beschreiben Sie das Bild stattdessen.',
      seoImgStuffed: 'Dieser Alternativtext wiederholt Wörter. Beschreiben Sie das Bild in einfachen Worten.',
      seoLinkEmpty: 'Dieser Link hat keinen Text. Fügen Sie einen Text hinzu, der das Ziel beschreibt.',
      seoLinkVague: 'Dieser Link sagt „{text}“. Verwenden Sie einen Text, der das Ziel beschreibt.',
      seoShort: 'Der Inhalt hat {n} Wörter. Ergänzen Sie nützliche Details.',
      seoLongPara: 'Dieser Absatz hat {n} Wörter. Kürzere Absätze sind leichter zu lesen.'
    }
  };

  // Phrases Google advises against for link text, compared in lower case.
  var VAGUE_LINKS = ['click here', 'here', 'read more', 'learn more', 'more', 'this', 'link', 'more info', 'details'];
  // Vague first headings. Google advises a descriptive title over words like these.
  var VAGUE_HEADINGS = ['home', 'welcome', 'untitled', 'new page', 'profile', 'page', 'title', 'heading', 'start'];

  // Marker attributes the plugin adds to the content while marks are shown. They are
  // removed on clear and are never part of the saved HTML.
  var ATTR_SEVERITY = 'data-aurora-seo';
  var ATTR_MESSAGE = 'data-aurora-seo-msg';

  function words(text) {
    var t = String(text || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }

  AuroraDocs.registerPlugin({
    name: 'seo',
    displayName: 'SEO check',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ warnH1: false, checks: {}, minWords: 300, onReport: null }, opts || {});
      var visible = true;     // whether the marks are shown
      var marked = [];        // elements currently carrying a mark
      var checking = false;
      var overlay = null;     // the busy overlay, while a check runs

      function on(name) { return cfg.checks[name] !== false; }

      // Collect the problems in the editor's current content. Returns findings with
      // {level, message, el}; the content itself is not changed here.
      function analyse() {
        var root = ed.editable;
        var findings = [];
        function add(level, message, el) { findings.push({ level: level, message: message, el: el || null }); }

        // H1 use. The editor never requires an H1; with warnH1 on, an H1 is flagged.
        var h1s = root.querySelectorAll('h1');
        if (on('h1') && cfg.warnH1 && h1s.length > 0) add('warning', ed.t('seoH1Used'), h1s[0]);

        // Heading order: a level must be at most one more than the level before it.
        if (on('headingOrder')) {
          var prev = 0;
          var heads = root.querySelectorAll('h1,h2,h3,h4,h5,h6');
          for (var i = 0; i < heads.length; i++) {
            var lvl = parseInt(heads[i].nodeName.charAt(1), 10);
            if (prev && lvl > prev + 1) add('warning', ed.t('seoHeadingSkip', { from: prev, to: lvl }), heads[i]);
            prev = lvl;
          }
        }

        // The first heading should be descriptive.
        if (on('headingText')) {
          var first = root.querySelector('h1, h2');
          if (first) {
            var ft = first.textContent.trim().toLowerCase().replace(/[.:!]+$/, '');
            if (VAGUE_HEADINGS.indexOf(ft) >= 0) add('warning', ed.t('seoHeadingVague'), first);
          }
        }

        // Images need alt text that describes them.
        if (on('images')) {
          var imgs = root.querySelectorAll('img');
          for (var j = 0; j < imgs.length; j++) {
            var alt = (imgs[j].getAttribute('alt') || '').trim();
            if (!alt) add('error', ed.t('seoImgNoAlt'), imgs[j]);
            else if (/\.(jpe?g|png|gif|svg|webp|avif)$/i.test(alt) || /^(img|image|photo|pic|dsc)[-_ ]?\d*$/i.test(alt)) add('warning', ed.t('seoImgFileName'), imgs[j]);
            else {
              // A word repeated in a long alt text suggests keyword stuffing.
              var ws = alt.toLowerCase().split(/\W+/).filter(Boolean);
              var seen = {}, dup = false;
              for (var k = 0; k < ws.length; k++) { if (ws[k].length > 3) { if (seen[ws[k]]) dup = true; seen[ws[k]] = true; } }
              if (dup) add('warning', ed.t('seoImgStuffed'), imgs[j]);
            }
          }
        }

        // Links need text that says where they go.
        if (on('links')) {
          var links = root.querySelectorAll('a[href]');
          for (var m = 0; m < links.length; m++) {
            var lt = links[m].textContent.replace(/\s+/g, ' ').trim();
            if (!lt && !links[m].querySelector('img[alt]')) add('error', ed.t('seoLinkEmpty'), links[m]);
            else if (VAGUE_LINKS.indexOf(lt.toLowerCase().replace(/[.!:]+$/, '')) >= 0) add('warning', ed.t('seoLinkVague', { text: lt }), links[m]);
          }
        }

        // Length. A very short page is a weak signal; very long paragraphs are hard to read.
        var total = words(root.textContent);
        if (on('length') && cfg.minWords > 0 && total > 0 && total < cfg.minWords) add('warning', ed.t('seoShort', { n: total }), null);
        if (on('readability')) {
          var ps = root.querySelectorAll('p');
          for (var q = 0; q < ps.length; q++) {
            var pw = words(ps[q].textContent);
            if (pw > 120) add('warning', ed.t('seoLongPara', { n: pw }), ps[q]);
          }
        }

        var report = {
          errors: findings.filter(function (f) { return f.level === 'error'; }),
          warnings: findings.filter(function (f) { return f.level === 'warning'; }),
          words: total,
          h1Count: h1s.length
        };
        return report;
      }

      // Mark each finding's element with its severity and message. Findings with no
      // element (for example, a short-content notice) are not marked in place.
      function mark(report) {
        clear();
        report.errors.concat(report.warnings).forEach(function (f) {
          if (!f.el || !f.el.setAttribute) return;
          // A severity is kept at its highest level: an error wins over a warning on the same element.
          var prior = f.el.getAttribute(ATTR_SEVERITY);
          if (prior === 'error' && f.level === 'warning') { f.el.setAttribute(ATTR_MESSAGE, f.el.getAttribute(ATTR_MESSAGE) + ' ' + f.message); return; }
          f.el.setAttribute(ATTR_SEVERITY, f.level);
          f.el.setAttribute(ATTR_MESSAGE, f.message);
          if (marked.indexOf(f.el) < 0) marked.push(f.el);
        });
        ed.editable.classList.toggle('aurora-seo-on', visible);
      }

      // Remove every mark. Called before a new check and when the marks are cleared.
      function clear() {
        hideTip();
        marked.forEach(function (el) {
          el.removeAttribute(ATTR_SEVERITY);
          el.removeAttribute(ATTR_MESSAGE);
        });
        marked = [];
        // Turn the editor's marks-on state off too, so visible() and the styling agree after clear().
        ed.editable.classList.remove('aurora-seo-on');
        // Also sweep the content, in case an element was replaced since it was marked.
        var stray = ed.editable.querySelectorAll('[' + ATTR_SEVERITY + '], [' + ATTR_MESSAGE + ']');
        for (var i = 0; i < stray.length; i++) { stray[i].removeAttribute(ATTR_SEVERITY); stray[i].removeAttribute(ATTR_MESSAGE); }
      }

      // Hover tip. A single tip element is reused. It is placed beside the marked element,
      // at its right edge when there is room and its left edge otherwise, so it never covers
      // the text being described. It is shown on hover or keyboard focus and removed on leave.
      var tip = null;
      function showTip(el) {
        if (!visible || !el || !el.getAttribute) return;
        var sev = el.getAttribute(ATTR_SEVERITY);
        var msg = el.getAttribute(ATTR_MESSAGE);
        if (!sev || !msg) return;
        if (!tip) {
          tip = AuroraDocs.make('div', { class: 'aurora-seo-tip', role: 'tooltip' });
          ed.root.appendChild(tip);
        }
        tip.className = 'aurora-seo-tip is-' + sev;
        tip.textContent = '';
        tip.appendChild(AuroraDocs.make('strong', { text: ed.t(sev === 'error' ? 'seoErrorTag' : 'seoWarningTag') }));
        tip.appendChild(document.createTextNode(msg));
        tip.style.display = 'block';
        var rr = ed.root.getBoundingClientRect();
        var er = el.getBoundingClientRect();
        var tw = tip.offsetWidth, th = tip.offsetHeight;
        var left = er.right - rr.left + 8;
        if (left + tw > rr.width - 4) left = Math.max(4, er.left - rr.left - tw - 8);
        var top = Math.max(4, er.top - rr.top);
        if (top + th > rr.height - 4) top = Math.max(4, rr.height - th - 4);
        tip.style.left = left + 'px';
        tip.style.top = top + 'px';
      }
      function hideTip() { if (tip) tip.style.display = 'none'; }

      // Listen on the editable so the handlers survive re-marking. Hover and focus both
      // find the nearest marked element.
      function markedTarget(e) {
        var t = e.target;
        return t && t.closest ? t.closest('[' + ATTR_SEVERITY + ']') : null;
      }
      ed.editable.addEventListener('mouseover', function (e) {
        var el = markedTarget(e);
        if (el) showTip(el); else hideTip();
      });
      ed.editable.addEventListener('mouseleave', hideTip);
      ed.editable.addEventListener('focusin', function (e) {
        var el = markedTarget(e);
        if (el) showTip(el);
      });
      ed.editable.addEventListener('focusout', hideTip);

      // The busy overlay sits over the editor and blocks typing while a check runs.
      function showBusy() {
        if (overlay) return;
        overlay = AuroraDocs.make('div', { class: 'aurora-seo-busy', role: 'status', 'aria-live': 'polite' });
        overlay.appendChild(AuroraDocs.make('span', { class: 'aurora-seo-spinner', 'aria-hidden': 'true' }));
        overlay.appendChild(AuroraDocs.make('span', { class: 'aurora-seo-busy-text', text: ed.t('seoChecking') }));
        ed.root.appendChild(overlay);
        ed.editable.setAttribute('contenteditable', 'false');
        ed.editable.setAttribute('aria-busy', 'true');
      }

      function hideBusy() {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        overlay = null;
        if (!ed._destroyed) {
          ed.editable.setAttribute('contenteditable', 'true');
          ed.editable.removeAttribute('aria-busy');
          // The toolbar button had focus, and the overlay took it away. Return focus to the
          // editable so the user can keep typing without clicking back in.
          if (ed.editable.focus) ed.editable.focus({ preventScroll: true });
        }
      }

      // Run a check: show the overlay, let it paint, analyse, mark, then remove the overlay.
      // The check runs after a frame so the spinner is visible before the work starts.
      // The overlay stays up for at least MIN_BUSY_MS so a fast check still shows its spinner;
      // otherwise a check that finishes within a frame would flash and disappear unseen.
      var MIN_BUSY_MS = 350;
      function run() {
        if (checking) return null;
        checking = true;
        var shownAt = Date.now();
        showBusy();
        var done = null;
        var p = new Promise(function (resolve) { done = resolve; });
        // Wait two frames so the overlay has painted before the analysis blocks the page.
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            var report;
            try {
              report = analyse();
              mark(report);
              if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
            } catch (err) {
              report = { errors: [], warnings: [], words: 0, h1Count: 0, failed: true };
            }
            // Hold the overlay until the minimum time has passed, then remove it and unlock.
            var wait = Math.max(0, MIN_BUSY_MS - (Date.now() - shownAt));
            setTimeout(function () {
              hideBusy();
              checking = false;
              done(report);
            }, wait);
          });
        });
        return p;
      }

      // The toolbar button runs a check when pressed; pressing it again clears the marks.
      ed.addCommand({
        name: 'seo', group: 'view', type: 'button', label: 'seo',
        run: function () {
          // Decide from the DOM, not from the marked list: replacing the content removes the
          // marks but leaves stale entries in the list, which would make the next press clear.
          if (ed.editable.querySelector('[' + ATTR_SEVERITY + ']')) { clear(); return; }
          run();
        }
      });

      return {
        run: function () { return run(); },
        clear: function () { clear(); return this; },
        visible: function () { return visible; },
        setVisible: function (on) {
          visible = !!on;
          ed.editable.classList.toggle('aurora-seo-on', visible);
          return this;
        },
        setOption: function (name, value) { cfg[name] = value; return this; }
      };
    },
    destroy: function () { /* the button and marks are removed with the editor */ }
  });
})(window.AuroraDocs);


/* ===== plugins/link-suggest/aurora-link-suggest.js ===== */
/* Plugin: internal-link suggestions. Adds a "Find a page" search box to the link
 * dialog. Typing filters an index of your site's pages; picking one fills the URL and,
 * if the link text is empty, the page title.
 *
 * Options:
 *   pages:    [{ title, url }]        a static index (used when no endpoint is set)
 *   endpoint: 'api/pages.php'         optional: GET ?q=<text> returns a JSON array of { title, url }
 *   max:      8                       suggestions shown at once
 *   minChars: 1                       characters needed before the list appears
 *
 * Public API (editor.getPlugin('link-suggest')):
 *   setPages(pages)   replace the static index
 *   search(text)      returns a Promise resolving to matching pages
 *
 * With an endpoint, each keystroke is sent as a GET request, so the server decides what
 * matches. The results are used only as data: titles are shown as text, and only http(s)
 * or site-relative URLs are accepted, so a bad entry cannot insert a script link.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { linkSuggestLabel: 'Find a page', linkSuggestNone: 'No pages found', linkSuggestHint: 'Type to search your pages' },
    de: { linkSuggestLabel: 'Seite suchen', linkSuggestNone: 'Keine Seiten gefunden', linkSuggestHint: 'Zum Suchen Text eingeben' }
  };

  /** Only http(s) and site-relative addresses are accepted from the index. */
  function safePage(p) {
    if (!p || typeof p.url !== 'string' || typeof p.title !== 'string') return null;
    var u = p.url.trim();
    if (!/^(https?:\/\/|\/(?!\/)|#|\.\.?\/)/i.test(u)) return null;
    if (/^(javascript|data|vbscript):/i.test(u)) return null;
    return { title: p.title.trim().slice(0, 200), url: u };
  }

  AuroraDocs.registerPlugin({
    name: 'link-suggest',
    displayName: 'Link suggestions',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ pages: [], endpoint: null, max: 8, minChars: 1 }, opts || {});
      var pages = (cfg.pages || []).map(safePage).filter(Boolean);
      var t = function (k) { return ed.t(k); };
      var seq = 0;

      /** Searches the static index, or asks the endpoint. Always resolves to a list. */
      function search(text) {
        var q = String(text || '').trim().toLowerCase();
        if (!cfg.endpoint) {
          return Promise.resolve(pages.filter(function (p) {
            return !q || p.title.toLowerCase().indexOf(q) >= 0 || p.url.toLowerCase().indexOf(q) >= 0;
          }).slice(0, cfg.max));
        }
        var url = cfg.endpoint + (cfg.endpoint.indexOf('?') < 0 ? '?' : '&') + 'q=' + encodeURIComponent(q);
        return fetch(url, { credentials: 'same-origin', headers: { Accept: 'application/json' } })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) { return (Array.isArray(list) ? list : []).map(safePage).filter(Boolean).slice(0, cfg.max); })
          .catch(function () { return []; });
      }

      // Wrap the built-in link dialog: run the original builder, then add the search box.
      var original = ed.getModalBuilder('link');
      if (typeof original === 'function') {
        ed.registerModal('link', function (api, opts) {
          original.call(this, api, opts);
          addSearch(this, api);
        });
      }

      function addSearch(editor, api) {
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field aurora-link-suggest';
        var label = document.createElement('label');
        label.textContent = t('linkSuggestLabel');
        label.htmlFor = 'aurora-link-suggest-input-' + (seq + 1);
        var input = document.createElement('input');
        input.type = 'search';
        input.id = 'aurora-link-suggest-input-' + (seq + 1);
        input.setAttribute('aria-label', t('linkSuggestLabel'));
        input.placeholder = t('linkSuggestHint');
        var list = document.createElement('ul');
        list.className = 'aurora-link-suggest-list';
        list.setAttribute('role', 'listbox');
        list.hidden = true;
        var id = 'aurora-link-suggest-' + (++seq);
        list.id = id;
        input.setAttribute('aria-controls', id);
        input.setAttribute('aria-autocomplete', 'list');
        wrap.appendChild(label);
        var holder = document.createElement('div');
        holder.className = 'aurora-link-suggest-box';
        holder.appendChild(input);
        holder.appendChild(list);
        wrap.appendChild(holder);

        var urlField = api.body.querySelector('input[type="url"]');
        var textField = api.body.querySelector('input[type="text"]');

        function choose(page) {
          if (urlField) urlField.value = page.url;
          if (textField && !textField.value.trim()) textField.value = page.title;
          list.hidden = true;
          input.value = '';
          if (urlField) urlField.focus();
        }

        function render(items) {
          list.textContent = '';
          if (!items.length) {
            var none = document.createElement('li');
            none.className = 'aurora-link-suggest-none';
            none.textContent = t('linkSuggestNone');
            list.appendChild(none);
          } else {
            items.forEach(function (page) {
              var li = document.createElement('li');
              li.setAttribute('role', 'option');
              li.tabIndex = -1;
              li.className = 'aurora-link-suggest-item';
              var title = document.createElement('strong');
              title.textContent = page.title || page.url;
              var where = document.createElement('span');
              where.textContent = ' ' + page.url;
              li.appendChild(title);
              li.appendChild(where);
              li.addEventListener('click', function () { choose(page); });
              li.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') { e.preventDefault(); choose(page); }
              });
              list.appendChild(li);
            });
          }
          list.hidden = false;
        }

        var timer = null, latest = 0;
        input.addEventListener('input', function () {
          clearTimeout(timer);
          var text = input.value;
          if (text.trim().length < cfg.minChars) { list.hidden = true; return; }
          timer = setTimeout(function () {
            var mine = ++latest;
            search(text).then(function (items) { if (mine === latest) render(items); });
          }, cfg.endpoint ? 200 : 0);
        });
        input.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') { list.hidden = true; }
          if (e.key === 'ArrowDown') { var first = list.querySelector('[role="option"]'); if (first) { e.preventDefault(); first.focus(); } }
        });

        // Put the search box before the URL field, where a person looks first.
        var firstField = api.body.firstChild;
        api.body.insertBefore(wrap, firstField);
      }

      return {
        search: search,
        setPages: function (list) { pages = (list || []).map(safePage).filter(Boolean); return this; }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/footnotes/aurora-footnotes.js ===== */
/* Plugin: footnotes. Insert a numbered footnote at the caret. The note text is stored on
 * the reference itself, so the notes stay with the text when it is saved, reloaded or
 * exported. Numbers follow document order, so adding or moving a note renumbers the rest.
 *
 * Saved markup (only standard, sanitised elements and attributes):
 *   in the text:   <sup class="footnote-ref"><a href="#fn-1" id="fnref-1" data-note="...">1</a></sup>
 *   at the end:    <section class="footnotes"><ol><li id="fn-1">...text <a href="#fnref-1">↩</a></li></ol></section>
 *
 * Options:
 *   heading: 'Notes'        the heading above the notes
 *   maxLength: 500          longest note accepted
 *
 * Public API (editor.getPlugin('footnotes')):
 *   notes()                 returns [{ n, text }] in document order
 *   insert(text)            adds a footnote with the given text at the caret
 *   renumber()              rebuilds numbering and the notes section
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { footnoteInsert: 'Footnote', footnoteAsk: 'Footnote text', footnoteAdd: 'Insert footnote', footnoteHeading: 'Notes', footnoteBack: 'Back to text', footnoteEmpty: 'Type the note text first' },
    de: { footnoteInsert: 'Fußnote', footnoteAsk: 'Fußnotentext', footnoteAdd: 'Fußnote einfügen', footnoteHeading: 'Anmerkungen', footnoteBack: 'Zurück zum Text', footnoteEmpty: 'Bitte zuerst den Fußnotentext eingeben' }
  };

  AuroraDocs.registerPlugin({
    name: 'footnotes',
    displayName: 'Footnotes',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ heading: null, maxLength: 500 }, opts || {});
      var t = function (k) { return ed.t(k); };
      var heading = cfg.heading || t('footnoteHeading');

      /** Every footnote reference in the editable, in document order. */
      function refs() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('sup.footnote-ref > a'));
      }

      function notes() {
        return refs().map(function (a, i) {
          return { n: i + 1, text: a.getAttribute('data-note') || '' };
        });
      }

      /** Rebuilds the numbering and the notes section from the references. */
      function renumber() {
        var list = refs();
        list.forEach(function (a, i) {
          var n = i + 1;
          a.textContent = String(n);
          a.id = 'fnref-' + n;
          a.setAttribute('href', '#fn-' + n);
          a.setAttribute('aria-label', 'Footnote ' + n);
        });
        var old = ed.editable.querySelector('section.footnotes');
        if (old) old.parentNode.removeChild(old);
        if (!list.length) return;
        var section = document.createElement('section');
        section.className = 'footnotes';
        var h = document.createElement('h2');
        h.textContent = heading;
        var ol = document.createElement('ol');
        list.forEach(function (a, i) {
          var n = i + 1;
          var li = document.createElement('li');
          li.id = 'fn-' + n;
          li.textContent = (a.getAttribute('data-note') || '') + ' ';
          var back = document.createElement('a');
          back.href = '#fnref-' + n;
          back.textContent = '↩';
          back.setAttribute('aria-label', t('footnoteBack'));
          li.appendChild(back);
          ol.appendChild(li);
        });
        section.appendChild(h);
        section.appendChild(ol);
        ed.editable.appendChild(section);
      }

      /** Inserts a reference at the caret. The text is trimmed and length-limited. */
      function insert(text) {
        var note = String(text || '').replace(/\s+/g, ' ').trim().slice(0, cfg.maxLength);
        if (!note) { ed.notify(t('footnoteEmpty'), 'error'); return false; }
        ed._restoreRange();
        var sup = document.createElement('sup');
        sup.className = 'footnote-ref';
        var a = document.createElement('a');
        a.setAttribute('data-note', note);
        a.textContent = '0';
        a.id = 'fnref-new-' + Date.now();
        sup.appendChild(a);
        var r = ed._currentRange();
        if (!r) return false;
        r.collapse(false);
        r.insertNode(sup);
        // Put the caret after the reference, not inside it.
        var after = document.createRange();
        after.setStartAfter(sup);
        after.collapse(true);
        ed._setSelectionRange(after);
        renumber();
        ed.afterEdit();
        return true;
      }

      ed.addCommand({
        name: 'footnote', group: 'insert', type: 'button', label: 'footnoteInsert', icon: 'footnote',
        run: function () {
          // The toolbar calls run with the editor as its first argument.
          var text = window.prompt(t('footnoteAsk'), '');
          if (text === null) return;
          insert(text);
        }
      });

      // Keep numbering right after any edit, including edits made elsewhere in the text.
      var pending = false;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; renumber(); }, 0);
      });

      return {
        notes: notes,
        insert: insert,
        renumber: renumber
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/math/aurora-math.js ===== */
/* Plugin: maths. Inserts inline equations written in a small LaTeX subset.
 *
 * The equation is stored in the markup, not in a hidden script, so it survives saving,
 * sanitising and export:
 *
 *   <span class="math" title="\\frac{a+b}{2}"><span class="math-frac">…</span></span>
 *
 * The title holds the TeX source, which is what the editor and the .docx exporter read back.
 * Supported syntax: \\frac{}{}, \\sqrt{}, ^ and _ with a group or one character, \\text{},
 * Greek letters and the common operators. Anything else is kept as plain text, never dropped.
 *
 * API: editor.getPlugin('math') => { insert(tex), render(tex), edit(el) }
 * and the shared converters: AuroraDocs.math.{ parse, render, toOmml, fromOmml, texFrom }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { math: 'Equation', mathTitle: 'Equation (LaTeX)', mathHint: 'For example \\frac{a+b}{2} or \\sqrt{x^2+y^2}',
      mathInsert: 'Insert equation', mathEmpty: 'Type an equation first', mathInvalid: 'That equation could not be read' },
    de: { math: 'Formel', mathTitle: 'Formel (LaTeX)', mathHint: 'Zum Beispiel \\frac{a+b}{2} oder \\sqrt{x^2+y^2}',
      mathInsert: 'Formel einfügen', mathEmpty: 'Bitte zuerst eine Formel eingeben', mathInvalid: 'Diese Formel konnte nicht gelesen werden' }
  };

  var GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
    tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
  };
  var SYMBOLS = {
    times: '×', div: '÷', pm: '±', mp: '∓', cdot: '·', le: '≤', ge: '≥', ne: '≠', approx: '≈',
    infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇', to: '→', rightarrow: '→',
    leftarrow: '←', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃'
  };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- parser ---------- */

  function parse(src) {
    var s = String(src || ''), i = 0;

    function skipSpace() { while (i < s.length && /\s/.test(s.charAt(i))) i++; }

    function readGroup() {
      skipSpace();
      if (s.charAt(i) === '{') {
        i += 1;
        var depth = 1, start = i;
        while (i < s.length && depth) {
          if (s.charAt(i) === '{') depth += 1;
          else if (s.charAt(i) === '}') depth -= 1;
          if (depth) i += 1;
        }
        var inner = s.slice(start, i);
        i += 1;
        return parse(inner);
      }
      if (s.charAt(i) === '\\') {
        var save = i;
        i += 1;
        while (i < s.length && /[a-zA-Z]/.test(s.charAt(i))) i += 1;
        return [{ type: 'token', value: s.slice(save, i) }];
      }
      var ch = s.charAt(i);
      i += 1;
      return ch ? [{ type: 'token', value: ch }] : [];
    }

    function readRawGroup() {
      skipSpace();
      if (s.charAt(i) !== '{') return '';
      i += 1;
      var depth = 1, start = i;
      while (i < s.length && depth) {
        if (s.charAt(i) === '{') depth += 1;
        else if (s.charAt(i) === '}') depth -= 1;
        if (depth) i += 1;
      }
      var out = s.slice(start, i);
      i += 1;
      return out;
    }

    function sequence(stopAtBrace) {
      var nodes = [];
      while (i < s.length) {
        skipSpace();
        if (i >= s.length) break;
        var ch = s.charAt(i);
        if (ch === '}' && stopAtBrace) break;
        if (ch === '^' || ch === '_') {
          i += 1;
          var arg = readGroup();
          var last = nodes[nodes.length - 1];
          if (last && (last.type === 'atom' || last.type === 'text' || last.type === 'symbol')) {
            var script = { type: 'script', base: last, sup: null, sub: null };
            if (ch === '^') script.sup = arg; else script.sub = arg;
            nodes[nodes.length - 1] = script;
            // A second script on the same base (x_i^2) joins the first.
            skipSpace();
            if (s.charAt(i) === '^' || s.charAt(i) === '_') {
              var which = s.charAt(i) === '^' ? 'sup' : 'sub';
              i += 1;
              var arg2 = readGroup();
              if (!script[which]) script[which] = arg2;
            }
          } else {
            nodes.push({ type: 'script', base: { type: 'atom', value: '' }, sup: ch === '^' ? arg : null, sub: ch === '_' ? arg : null });
          }
          continue;
        }
        if (ch === '\\') {
          i += 1;
          var name = '';
          while (i < s.length && /[a-zA-Z]/.test(s.charAt(i))) { name += s.charAt(i); i += 1; }
          if (name === 'frac') {
            var num = readGroup(), den = readGroup();
            nodes.push({ type: 'frac', num: num, den: den });
          } else if (name === 'sqrt') {
            var body = readGroup();
            nodes.push({ type: 'sqrt', body: body });
          } else if (name === 'text') {
            nodes.push({ type: 'text', value: readRawGroup() });
          } else if (name === 'left' || name === 'right') {
            skipSpace();
            i += 1; // the delimiter itself
          } else if (GREEK[name] || SYMBOLS[name]) {
            nodes.push({ type: 'symbol', value: GREEK[name] || SYMBOLS[name] });
          } else if (name === 'quad' || name === ',' || name === ';') {
            nodes.push({ type: 'space' });
          } else if (name) {
            // An unknown command stays visible as text instead of vanishing.
            nodes.push({ type: 'text', value: '\\' + name });
          }
          continue;
        }
        if (/[0-9]/.test(ch)) {
          var num2 = '';
          while (i < s.length && /[0-9.]/.test(s.charAt(i))) { num2 += s.charAt(i); i += 1; }
          nodes.push({ type: 'atom', value: num2 });
          continue;
        }
        if (/[a-zA-Z]/.test(ch)) { i += 1; nodes.push({ type: 'atom', value: ch }); continue; }
        i += 1;
        nodes.push({ type: 'operator', value: ch });
      }
      return nodes;
    }

    return sequence(false);
  }

  /* ---------- HTML rendering ---------- */

  function html(nodes) {
    return (nodes || []).map(function (n) {
      switch (n.type) {
        case 'frac':
          return '<span class="math-frac"><span class="math-num">' + html(n.num) + '</span>' +
            '<span class="math-den">' + html(n.den) + '</span></span>';
        case 'sqrt':
          return '<span class="math-sqrt"><span class="math-radicand">' + html(n.body) + '</span></span>';
        case 'script': {
          var base = html([n.base]);
          var out = '<span class="math-script">' + (base || '&nbsp;');
          if (n.sup) out += '<sup>' + html(n.sup) + '</sup>';
          if (n.sub) out += '<sub>' + html(n.sub) + '</sub>';
          return out + '</span>';
        }
        case 'symbol': return '<span class="math-sym">' + esc(n.value) + '</span>';
        case 'text': return '<span class="math-text">' + esc(n.value) + '</span>';
        case 'space': return '<span class="math-space">&nbsp;</span>';
        case 'operator': return '<span class="math-op">' + esc(n.value) + '</span>';
        case 'token': return esc(n.value);
        default: return '<i class="math-var">' + esc(n.value) + '</i>';
      }
    }).join('');
  }

  function render(tex) { return html(parse(tex)); }

  /* ---------- OMML (Word) ---------- */

  function omml(nodes) {
    return (nodes || []).map(function (n) {
      switch (n.type) {
        case 'frac':
          return '<m:f><m:num>' + omml(n.num) + '</m:num><m:den>' + omml(n.den) + '</m:den></m:f>';
        case 'sqrt':
          return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + omml(n.body) + '</m:e></m:rad>';
        case 'script':
          if (n.sup && n.sub) {
            return '<m:sSubSup><m:e>' + omml([n.base]) + '</m:e><m:sub>' + omml(n.sub) + '</m:sub><m:sup>' + omml(n.sup) + '</m:sup></m:sSubSup>';
          }
          if (n.sup) return '<m:sSup><m:e>' + omml([n.base]) + '</m:e><m:sup>' + omml(n.sup) + '</m:sup></m:sSup>';
          return '<m:sSub><m:e>' + omml([n.base]) + '</m:e><m:sub>' + omml(n.sub) + '</m:sub></m:sSub>';
        case 'space':
          return '<m:r><m:t xml:space="preserve"> </m:t></m:r>';
        default:
          return '<m:r><m:t xml:space="preserve">' + esc(n.value) + '</m:t></m:r>';
      }
    }).join('');
  }

  function toOmml(tex) {
    return '<m:oMath>' + omml(parse(tex)) + '</m:oMath>';
  }

  /** OMML → the same TeX subset, so an imported Word equation stays editable. */
  function fromOmml(node) {
    if (!node) return '';
    function kids(n, name) {
      return Array.prototype.filter.call(n.childNodes, function (c) { return c.nodeType === 1 && c.localName === name; });
    }
    function textOf(n) {
      var out = '';
      Array.prototype.forEach.call(n.getElementsByTagNameNS('*', 't'), function (t) { out += t.textContent; });
      return out;
    }
    function group(tex) { return tex.length > 1 ? '{' + tex + '}' : tex; }
    function walk(n) {
      var out = '';
      Array.prototype.forEach.call(n.childNodes, function (c) {
        if (c.nodeType !== 1) return;
        var name = c.localName;
        if (name === 'r') { out += textOf(c); return; }
        if (name === 'f') {
          var num = kids(c, 'num')[0], den = kids(c, 'den')[0];
          out += '\\frac{' + (num ? walk(num) : '') + '}{' + (den ? walk(den) : '') + '}';
          return;
        }
        if (name === 'rad') {
          var e = kids(c, 'e')[0];
          out += '\\sqrt{' + (e ? walk(e) : '') + '}';
          return;
        }
        if (name === 'sSup' || name === 'sSub' || name === 'sSubSup') {
          var base = kids(c, 'e')[0], sup = kids(c, 'sup')[0], sub = kids(c, 'sub')[0];
          out += group(base ? walk(base) : '');
          if (sub) out += '_' + group(walk(sub));
          if (sup) out += '^' + group(walk(sup));
          return;
        }
        out += walk(c);
      });
      return out;
    }
    return walk(node);
  }

  /** The TeX stored on an equation element, or its text when it has none. */
  function texFrom(el) {
    if (!el) return '';
    return el.getAttribute('title') || el.textContent || '';
  }

  AuroraDocs.math = { parse: parse, render: render, toOmml: toOmml, fromOmml: fromOmml, texFrom: texFrom };

  AuroraDocs.registerPlugin({
    name: 'math',
    displayName: 'Equations',
    strings: strings,
    init: function (ed) {
      var t = function (k) { return ed.t(k); };

      function makeEquation(tex) {
        var span = document.createElement('span');
        span.className = 'math';
        span.setAttribute('title', tex);
        AuroraDocs.setHTML(span, render(tex));
        return span;
      }

      function insert(tex) {
        var source = String(tex || '').trim();
        if (!source) { ed.notify(t('mathEmpty'), 'error'); return false; }
        ed._pushHistory();
        var el = makeEquation(source);
        var r = ed._currentRange() || ed._restoreRange();
        if (!r) { ed.editable.appendChild(el); ed.afterEdit(); return true; }
        r.deleteContents();
        r.insertNode(el);
        var after = document.createRange();
        after.setStartAfter(el);
        after.collapse(true);
        ed._setSelectionRange(after);
        ed.afterEdit();
        return true;
      }

      function edit(el) {
        var target = el || ed._mathAtCaret && ed._mathAtCaret();
        if (!target) { insert(''); return false; }
        ed.openModal('math', { tex: texFrom(target), target: target });
        return true;
      }

      ed._mathAtCaret = function () {
        var r = ed._currentRange();
        if (!r) return null;
        var node = r.startContainer;
        while (node && node !== ed.editable) {
          if (node.nodeType === 1 && node.classList && node.classList.contains('math')) return node;
          node = node.parentNode;
        }
        return null;
      };

      ed.registerModal('math', function (dlg, opts) {
        var target = opts && opts.target;
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = t('mathTitle');
        label.htmlFor = 'aurora-math-' + Math.random().toString(36).slice(2, 8);
        var field = document.createElement('textarea');
        field.id = label.htmlFor;
        field.rows = 2;
        field.className = 'aurora-math-field';
        field.setAttribute('placeholder', t('mathHint'));
        field.value = (opts && opts.tex) || '';
        var preview = document.createElement('div');
        preview.className = 'math aurora-math-preview';
        function refresh() {
          try { AuroraDocs.setHTML(preview, render(field.value) || '&nbsp;'); } catch (e) { preview.textContent = ''; }
        }
        field.addEventListener('input', refresh);
        refresh();
        wrap.appendChild(label); wrap.appendChild(field); wrap.appendChild(preview);
        dlg.body.appendChild(wrap);
        var add = document.createElement('button');
        add.type = 'button'; add.className = 'aurora-primary'; add.textContent = t('mathInsert');
        add.addEventListener('click', function () {
          var tex = field.value.trim();
          if (!tex) { field.focus(); return; }
          dlg.close();
          if (target) {
            ed._pushHistory();
            target.setAttribute('title', tex);
            AuroraDocs.setHTML(target, render(tex));
            ed.afterEdit();
          } else {
            insert(tex);
          }
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(add);
        setTimeout(function () { field.focus(); field.select(); }, 0);
      });

      ed.addCommand({
        name: 'math', group: 'insert', type: 'button', label: 'math', icon: 'code',
        run: function () { ed.openModal('math', { tex: '' }); }
      });

      return { insert: insert, render: render, edit: edit, toOmml: toOmml, fromOmml: fromOmml };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/link-check/aurora-link-check.js ===== */
/* Plugin: link checker. Finds every link in the editor and reports the broken and unsafe ones.
 *
 * Checks, all local and immediate:
 *   - empty: a link with no address. The editor removes unsafe javascript:, vbscript:
 *     and data: addresses when content loads, so those links also appear here as empty.
 *   - malformed: an address that is not http(s), mailto, tel, a site path or an in-page anchor,
 *     including a typed link with no usable host, address or digits
 *   - missing section: a "#name" link whose target id is not in the content
 *   - policy: a valid link type the current markup profile will not carry, such as tel: or
 *     sms: in email markup. This is reported separately from broken links.
 *
 * Optional, when online: with checkRemote on, each http(s) link is requested (HEAD, then
 * GET if HEAD is refused). A link is broken on 404 or 410, or when the request fails. Remote
 * checks run one at a time with a timeout and a cap on the number of links, and they only run
 * when you press the button. They are never run automatically, so opening a document sends no
 * requests. Browsers block most cross-site requests, so a remote result of "unknown" means the
 * site did not allow the check, not that the link works.
 *
 * Problems are marked in place with an outline and a tip, the same way the SEO plugin marks
 * its findings. The marks are never saved: getHTML() returns the content without them.
 *
 * Options:
 *   checkRemote: false   also request http(s) links (off by default)
 *   maxRemote: 25        most links requested in one run
 *   timeoutMs: 6000      how long each request may take
 *   checkPolicy: true    report links the current markup profile cannot carry
 *   onReport: fn(report) called with { broken, unsafe, unknown, policy, ok } after each run
 *
 * Public API (editor.getPlugin('link-check')):
 *   run(options)  checks now; options.remote overrides checkRemote; resolves to the report
 *   clear()       removes the marks
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      linkCheckButton: 'Check links',
      linkCheckBroken: 'Broken link',
      linkCheckUnsafe: 'Unsafe link',
      linkCheckEmpty: 'Link has no address',
      linkCheckMalformed: 'Address is not a valid link',
      linkCheckMissingAnchor: 'No section with this id exists in the content',
      linkCheckUnknown: 'Could not confirm this link (the site did not allow the check)',
      linkCheckChecking: 'Checking links…',
      linkCheckDone: 'Link check finished',
      linkCheckNone: 'No problems found',
      linkCheckPolicy: 'This {type} link is not available in {markup} markup'
    },
    de: {
      linkCheckButton: 'Links prüfen',
      linkCheckBroken: 'Defekter Link',
      linkCheckUnsafe: 'Unsicherer Link',
      linkCheckEmpty: 'Link hat keine Adresse',
      linkCheckMalformed: 'Adresse ist kein gültiger Link',
      linkCheckMissingAnchor: 'Kein Abschnitt mit dieser ID im Inhalt',
      linkCheckUnknown: 'Link nicht bestätigbar (die Seite hat die Prüfung nicht erlaubt)',
      linkCheckChecking: 'Links werden geprüft…',
      linkCheckDone: 'Linkprüfung abgeschlossen',
      linkCheckNone: 'Keine Probleme gefunden',
      linkCheckPolicy: 'Dieser Linktyp ({type}) ist in {markup}-Markup nicht verfügbar'
    }
  };

  var ATTR = 'data-aurora-link';
  var MSG = 'data-aurora-link-msg';

  /** The visible label for a link type, using the editor's own link dialog strings. */
  function typeLabel(type, t) {
    var key = { web: 'linkTypeWeb', email: 'linkTypeEmail', tel: 'linkTypePhone', sms: 'linkTypeSms' }[type];
    return key ? t(key) : type;
  }

  /** A web address must have a host; a relative path or an anchor is handled before this. */
  function webProblem(href) {
    if (/^\//.test(href) || /^\.\.?\//.test(href)) return null;
    if (!/^https?:\/\//i.test(href)) return 'malformed';
    try {
      var url = new URL(href);
      if (!/^https?:$/.test(url.protocol) || !url.hostname || /[\s<>]/.test(url.hostname)) return 'malformed';
    } catch (e) {
      return 'malformed';
    }
    return null;
  }

  /** Classifies a link without touching the network. Returns null when the link is fine locally. */
  function localProblem(a, ids) {
    var href = (a.getAttribute('href') || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!href) return 'empty';
    if (/^(javascript|vbscript|data):/i.test(href)) return 'unsafe';
    if (href.charAt(0) === '#') {
      var target = decodeURIComponent(href.slice(1));
      return target && ids.indexOf(target) < 0 ? 'anchor' : null;
    }
    // Typed links are validated by the same normaliser the dialog uses. They are never sent to the
    // network: a phone number or an SMS body is not an HTTP resource, and fetching it would leak it.
    if (/^mailto:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('email', href) ? null : 'malformed';
    if (/^tel:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('tel', href) ? null : 'malformed';
    if (/^sms:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('sms', href) ? null : 'malformed';
    if (/^https?:\/\//i.test(href)) return webProblem(href);
    if (/^\/(?!\/)/.test(href) || /^\.\.?\//.test(href)) return null;
    return 'malformed';
  }

  /** A valid link whose type the current profile cannot carry, or null. */
  function policyProblem(href, ed) {
    var type = AuroraDocs.linkTypeOf(href);
    var allowed = AuroraDocs.linkTypesFor(ed.markup, ed.options.markupLinkTypes);
    return allowed.indexOf(type) < 0 ? type : null;
  }

  AuroraDocs.registerPlugin({
    name: 'link-check',
    displayName: 'Link checker',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ checkRemote: false, maxRemote: 25, timeoutMs: 6000, checkPolicy: true, onReport: null }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };
      var running = false;

      function links() { return Array.prototype.slice.call(ed.editable.querySelectorAll('a')); }
      function idList() {
        return Array.prototype.map.call(ed.editable.querySelectorAll('[id]'), function (n) { return n.id; });
      }

      function clear() {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + ATTR + ']'), function (a) {
          a.removeAttribute(ATTR);
          a.removeAttribute(MSG);
        });
        ed.editable.classList.remove('aurora-link-marks-on');
      }

      function mark(a, kind, message) {
        a.setAttribute(ATTR, kind);
        a.setAttribute(MSG, message);
      }

      /** One request with a timeout. Resolves to 'ok', 'broken', or 'unknown'. */
      function probe(url) {
        function attempt(method) {
          var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timer = setTimeout(function () { if (ctl) ctl.abort(); }, cfg.timeoutMs);
          return fetch(url, { method: method, mode: 'cors', redirect: 'follow', signal: ctl ? ctl.signal : undefined })
            .then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
        }
        // HEAD is tried first. GET is used once if HEAD fails on the network or the server refuses HEAD.
        return attempt('HEAD')
          .then(function (r) {
            if (r.status === 405 || r.status === 501) return attempt('GET');
            return r;
          }, function () { return attempt('GET'); })
          .then(function (r) {
            if (r.status === 404 || r.status === 410) return 'broken';
            if (r.ok) return 'ok';
            return 'unknown';
          })
          .catch(function () {
            // A CORS block looks the same as a dead site from the browser, so report it as unknown.
            return 'unknown';
          });
      }

      /** Runs the local checks, and optionally the remote ones, and returns the report. */
      function run(options) {
        if (running) return Promise.resolve(null);
        running = true;
        clear();
        var remote = options && typeof options.remote === 'boolean' ? options.remote : cfg.checkRemote;
        var report = { broken: [], unsafe: [], unknown: [], policy: [], ok: 0 };
        var ids = idList();
        var all = links();

        all.forEach(function (a) {
          var p = localProblem(a, ids);
          if (!p) return;
          var text = p === 'unsafe' ? t('linkCheckUnsafe') : p === 'empty' ? t('linkCheckEmpty')
            : p === 'anchor' ? t('linkCheckMissingAnchor') : t('linkCheckMalformed');
          mark(a, p === 'unsafe' ? 'error' : 'broken', text);
          (p === 'unsafe' ? report.unsafe : report.broken).push({ text: a.textContent.trim().slice(0, 80), href: a.getAttribute('href') || '', reason: p });
        });
        // Note: after sanitising, a javascript: link has no href, so it is reported as "empty" here.

        if (cfg.checkPolicy) {
          all.forEach(function (a) {
            var href = (a.getAttribute('href') || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
            if (!href || localProblem(a, ids)) return;
            var type = policyProblem(href, ed);
            if (!type) return;
            var message = t('linkCheckPolicy', { type: typeLabel(type, t), markup: ed.markup });
            mark(a, 'policy', message);
            report.policy.push({ text: a.textContent.trim().slice(0, 80), href: href, reason: 'policy', type: type });
          });
        }

        var remoteLinks = remote ? all.filter(function (a) {
          return /^https?:\/\//i.test((a.getAttribute('href') || '').trim()) && !localProblem(a, ids)
            && !(cfg.checkPolicy && policyProblem((a.getAttribute('href') || '').trim(), ed));
        }).slice(0, cfg.maxRemote) : [];

        // Remote checks run one at a time, so a slow site cannot flood the page with requests.
        var chain = Promise.resolve();
        remoteLinks.forEach(function (a) {
          chain = chain.then(function () {
            return probe(a.getAttribute('href').trim()).then(function (state) {
              var href = a.getAttribute('href') || '';
              if (state === 'broken') {
                mark(a, 'broken', t('linkCheckBroken'));
                report.broken.push({ text: a.textContent.trim().slice(0, 80), href: href, reason: 'http' });
              } else if (state === 'unknown') {
                mark(a, 'unknown', t('linkCheckUnknown'));
                report.unknown.push({ text: a.textContent.trim().slice(0, 80), href: href });
              } else {
                report.ok++;
              }
            });
          });
        });

        return chain.then(function () {
          if (remoteLinks.length || all.length) ed.editable.classList.add('aurora-link-marks-on');
          running = false;
          if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
          return report;
        }, function () { running = false; return report; });
      }

      ed.addCommand({
        name: 'linkCheck', group: 'tools', type: 'button', label: 'linkCheckButton', icon: 'linkcheck',
        run: function () {
          if (running) return;
          // Pressing the button again clears the marks, as the SEO check does.
          if (ed.editable.querySelector('[' + ATTR + ']')) { clear(); return; }
          run();
        }
      });

      // A profile switch changes which types are valid; old policy marks must not linger.
      ed.on('markup', clear);

      return {
        run: run,
        clear: clear
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/a11y-check/aurora-a11y-check.js ===== */
/* Plugin: accessibility checker. A toolbar button that checks the content for common
 * accessibility problems a writer can fix, and marks each one in place (the same way the
 * SEO and link checks mark theirs). It does not open a dialog, and the marks are never saved.
 *
 * Checks (based on WCAG 2.2 success criteria, see the README):
 *   - images without alt text (1.1.1). A decorative image is exempt when marked so.
 *   - heading order: a level is skipped, such as H2 straight to H4 (1.3.1)
 *   - an empty heading (1.3.1, 2.4.6)
 *   - a link with no text, which a screen reader cannot announce (2.4.4, 4.1.2)
 *   - a table without a header row or header cells (1.3.1)
 *   - text that is too small to read comfortably: below minFontPx (1.4.4)
 *
 * Severity: 'error' for problems that block a user, 'warning' for ones to review.
 *
 * Options:
 *   minFontPx: 12     text smaller than this is flagged (0 turns the check off)
 *   checks: {}        turn individual checks off, for example {tableHeaders: false}
 *   onReport: fn(report)  called with { errors: [...], warnings: [...] } after each run
 *
 * Public API (editor.getPlugin('a11y-check')):
 *   run()      checks now and returns the report
 *   clear()    removes the marks
 *
 * Contrast is measured by the axe audit used during development, not here: computing it
 * correctly needs the rendered colours, which this checker does not read.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      a11yButton: 'Accessibility check',
      a11yAltMissing: 'Image has no alt text. Describe it, or mark it decorative.',
      a11yAltFilename: 'Alt text is only a file name. Describe what the picture shows.',
      a11yHeadingSkip: 'Heading level skips from %1 to %2. Use the next level down.',
      a11yHeadingEmpty: 'This heading is empty.',
      a11yLinkEmpty: 'This link has no text a screen reader can read.',
      a11yTableHeaders: 'This table has no header cells. Mark the first row as headers.',
      a11yFontSmall: 'Text is %1px. Use at least %2px for body text.',
      a11yNone: 'No accessibility problems found.'
    },
    de: {
      a11yButton: 'Barrierefreiheit prüfen',
      a11yAltMissing: 'Bild hat keinen Alternativtext. Beschreibe es oder markiere es als dekorativ.',
      a11yAltFilename: 'Der Alternativtext ist nur ein Dateiname. Beschreibe, was das Bild zeigt.',
      a11yHeadingSkip: 'Überschriftenebene springt von %1 auf %2. Verwende die nächste Ebene.',
      a11yHeadingEmpty: 'Diese Überschrift ist leer.',
      a11yLinkEmpty: 'Dieser Link hat keinen Text, den ein Screenreader vorlesen kann.',
      a11yTableHeaders: 'Diese Tabelle hat keine Kopfzellen. Markiere die erste Zeile als Kopfzeile.',
      a11yFontSmall: 'Text ist %1px. Verwende für Fließtext mindestens %2px.',
      a11yNone: 'Keine Barrierefreiheitsprobleme gefunden.'
    }
  };

  var ATTR = 'data-aurora-a11y';
  var MSG = 'data-aurora-a11y-msg';

  function fill(s, a, b) { return s.replace('%1', a).replace('%2', b); }

  AuroraDocs.registerPlugin({
    name: 'a11y-check',
    displayName: 'Accessibility checker',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ minFontPx: 12, checks: {}, onReport: null }, opts || {});
      var t = function (k) { return ed.t(k); };
      var on = function (name) { return cfg.checks[name] !== false; };

      function clear() {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + ATTR + ']'), function (n) {
          n.removeAttribute(ATTR);
          n.removeAttribute(MSG);
        });
        ed.editable.classList.remove('aurora-a11y-on');
      }

      function mark(el, severity, message) {
        // Keep the first, most serious mark if an element is hit twice.
        if (el.getAttribute(ATTR) === 'error') return;
        el.setAttribute(ATTR, severity);
        el.setAttribute(MSG, message);
      }

      /** Runs the checks and returns the report. */
      function run() {
        clear();
        var report = { errors: [], warnings: [] };
        function add(el, severity, message) {
          mark(el, severity, message);
          (severity === 'error' ? report.errors : report.warnings).push({ message: message, text: (el.textContent || '').trim().slice(0, 80) });
        }

        if (on('altMissing')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('img'), function (img) {
            var alt = img.getAttribute('alt');
            if (img.getAttribute('data-decorative') === 'true' || img.getAttribute('role') === 'presentation') return;
            if (alt === null || alt.trim() === '') add(img, 'error', t('a11yAltMissing'));
            else if (/^[^\s\\/]+\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(alt.trim())) add(img, 'warning', t('a11yAltFilename'));
          });
        }

        if (on('headingOrder') || on('headingEmpty')) {
          var prev = 0;
          Array.prototype.forEach.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
            var level = +h.tagName.charAt(1);
            if (on('headingEmpty') && !h.textContent.trim() && !h.querySelector('img,svg')) {
              add(h, 'error', t('a11yHeadingEmpty'));
            }
            if (on('headingOrder') && prev && level > prev + 1) {
              add(h, 'warning', fill(t('a11yHeadingSkip'), 'H' + prev, 'H' + level));
            }
            prev = level;
          });
        }

        if (on('linkEmpty')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('a[href]'), function (a) {
            var named = a.textContent.trim() || a.getAttribute('aria-label') || a.getAttribute('title') || a.querySelector('img[alt]:not([alt=""])');
            if (!named) add(a, 'error', t('a11yLinkEmpty'));
          });
        }

        if (on('tableHeaders')) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('table'), function (tbl) {
            if (!tbl.querySelector('th')) add(tbl, 'warning', t('a11yTableHeaders'));
          });
        }

        if (cfg.minFontPx > 0) {
          // Only the editor's own text blocks are measured, so headings and captions are not penalised.
          Array.prototype.forEach.call(ed.editable.querySelectorAll('p,li'), function (el) {
            if (!el.textContent.trim()) return;
            var size = parseFloat(window.getComputedStyle(el).fontSize);
            if (size && size < cfg.minFontPx) add(el, 'warning', fill(t('a11yFontSmall'), Math.round(size), cfg.minFontPx));
          });
        }

        ed.editable.classList.add('aurora-a11y-on');
        if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
        return report;
      }

      ed.addCommand({
        name: 'a11yCheck', group: 'tools', type: 'button', label: 'a11yButton', icon: 'a11y',
        run: function () {
          // Pressing again clears the marks, as the SEO and link checks do.
          if (ed.editable.querySelector('[' + ATTR + ']')) { clear(); return; }
          run();
        }
      });

      return {
        // Resolves to the report, the same as the link and SEO checks. The report is also
        // passed to onReport synchronously, so the existing callback keeps working.
        run: function () { return Promise.resolve(run()); },
        clear: clear,
        setOption: function (name, value) { cfg[name] = value; return this; }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/direction/aurora-direction.js ===== */
/* Plugin: text direction. Sets right-to-left or left-to-right for the selected blocks, or for
 * the whole document, so Arabic, Hebrew, Persian and Urdu text lays out correctly.
 *
 * It writes a real dir attribute (dir="rtl", dir="ltr" or dir="auto"), which browsers and screen
 * readers use. The sanitiser already keeps dir on every element, so the direction is saved and reloaded.
 *
 * Options:
 *   defaultDir: 'ltr'   direction of the whole document: 'ltr', 'rtl' or 'auto'
 *   blockControls: true  show the block direction buttons in the toolbar
 *
 * Public API (editor.getPlugin('direction')):
 *   setBlockDir(dir)    'ltr' | 'rtl' | 'auto' | null (clears it) for the selected blocks
 *   setDocumentDir(dir) sets the direction of the whole document
 *   blockDir()          the direction of the block at the caret, or null
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      dirLtr: 'Left to right',
      dirRtl: 'Right to left',
      dirAuto: 'Detect from text',
      dirClear: 'Default direction',
      dirLabel: 'Text direction'
    },
    de: {
      dirLtr: 'Von links nach rechts',
      dirRtl: 'Von rechts nach links',
      dirAuto: 'Aus dem Text erkennen',
      dirClear: 'Standardrichtung',
      dirLabel: 'Textrichtung'
    }
  };

  var VALID = { ltr: 1, rtl: 1, auto: 1 };

  AuroraDocs.registerPlugin({
    name: 'direction',
    displayName: 'Text direction',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ defaultDir: null, blockControls: true }, opts || {});
      var t = function (k) { return ed.t(k); };

      function normalise(dir) {
        if (dir === null || dir === undefined || dir === '') return null;
        var v = String(dir).toLowerCase();
        return VALID[v] ? v : null;
      }

      /** Sets dir on the blocks in the selection (or clears it). Records history like the other formatting commands. */
      function setBlockDir(dir) {
        var value = normalise(dir);
        ed._pushHistory();
        ed._selectedBlocks().forEach(function (b) {
          if (value) b.setAttribute('dir', value); else b.removeAttribute('dir');
        });
        ed.afterEdit();
        return true;
      }

      /**
       * The document direction is kept in the editor's data store (key 'dir'), not in the content,
       * so saved HTML is unchanged. Save ed.getData('dir') with your document to keep it.
       */
      function setDocumentDir(dir) {
        var value = normalise(dir) || 'ltr';
        ed.setData('dir', value);
        applyDocumentDir();
        return true;
      }

      function applyDocumentDir() {
        var value = normalise(ed.getData('dir')) || 'ltr';
        ed.editable.setAttribute('dir', value);
      }

      function blockDir() {
        var block = ed._selectedBlocks()[0];
        if (!block) return null;
        var own = block.getAttribute('dir');
        if (own) return own;
        var inherited = block.closest ? block.closest('[dir]') : null;
        return inherited ? inherited.getAttribute('dir') : null;
      }

      // Keep the editable in step with the stored direction, whenever it changes (including on load).
      ed.on('data', function (e) { if (e && e.key === 'dir') applyDocumentDir(); });
      // Document default, applied on load so the editable starts in the right direction.
      if (cfg.defaultDir && !ed.getData('dir')) setDocumentDir(cfg.defaultDir);
      else applyDocumentDir();

      // One toolbar button opens a list of the four block directions. The current direction of the
      // block at the caret is marked, so the reader can see which one applies.
      if (cfg.blockControls) {
        var options = [
          { value: 'ltr', label: 'dirLtr', icon: 'dir-ltr' },
          { value: 'rtl', label: 'dirRtl', icon: 'dir-rtl' },
          { value: 'auto', label: 'dirAuto', icon: 'dir-auto' },
          { value: null, label: 'dirClear', icon: 'dir-clear' }
        ];
        ed.addCommand({
          name: 'direction',
          group: 'format',
          type: 'popover',
          label: 'dirLabel',
          icon: 'dir-ltr',
          handlesCode: false,
          popover: function (editor) {
            var current = blockDir();
            var items = options.map(function (o) {
              return {
                label: t(o.label),
                value: o.value,
                icon: o.icon,
                checked: (o.value === null) ? current === null : current === o.value
              };
            });
            return editor._listPopover(items, function (value) { setBlockDir(value); });
          }
        });
      }

      return {
        setBlockDir: setBlockDir,
        setDocumentDir: setDocumentDir,
        blockDir: blockDir
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/google-fonts/aurora-google-fonts.js ===== */
/* Google Fonts plugin for AuroraDocs.
 *
 * Adds a toolbar button that opens a dialog to choose a Google font. The dialog lists families
 * from a built-in catalogue, with a search box and a category filter. Each name is shown in its
 * own typeface. Choosing a font loads its stylesheet from fonts.googleapis.com, adds it to the
 * editor's font menu, and applies it to the selected text.
 *
 * The catalogue is a fixed list of common families. Each name was checked against the Google
 * Fonts CSS endpoint. Categories are assigned by hand for filtering; they are not Google's data.
 * To offer other families, pass `catalogue` (see below), or call api.addFont() directly.
 *
 * Options:
 *   catalogue: [{ name, category }] used instead of the built-in list (default: null)
 *   weights:   weights requested from Google, e.g. '400;700' (default '400;700')
 *   italic:    also request italics (default false)
 *   apply:     apply the font to the selection when it is chosen (default true)
 *   preload:   names of families to add to the font menu at init, without the dialog (default [])
 *
 * Public API (on the plugin): addFamily(name), families(), urlFor(name).
 *
 * Fonts are loaded from Google, so the page's Content-Security-Policy must allow
 * fonts.googleapis.com (styles) and fonts.gstatic.com (font files).
 */
(function (AuroraDocs) {
  'use strict';

  var GOOGLE_CSS = 'https://fonts.googleapis.com/css2';

  // [name, category]. Every name here returned a stylesheet from the Google Fonts CSS endpoint.
  var CATALOGUE = [
    ['Roboto', 'sans'], ['Open Sans', 'sans'], ['Lato', 'sans'], ['Montserrat', 'sans'],
    ['Poppins', 'sans'], ['Inter', 'sans'], ['Raleway', 'sans'], ['Nunito', 'sans'],
    ['Work Sans', 'sans'], ['Rubik', 'sans'], ['Ubuntu', 'sans'], ['Noto Sans', 'sans'],
    ['Fira Sans', 'sans'], ['Quicksand', 'sans'], ['Source Sans 3', 'sans'],
    ['Oswald', 'display'], ['Bebas Neue', 'display'], ['Anton', 'display'], ['Righteous', 'display'],
    ['Abril Fatface', 'display'], ['Playfair Display', 'serif'], ['Merriweather', 'serif'],
    ['Lora', 'serif'], ['PT Serif', 'serif'], ['EB Garamond', 'serif'], ['Libre Baskerville', 'serif'],
    ['Crimson Text', 'serif'], ['Source Serif 4', 'serif'], ['Cormorant Garamond', 'serif'],
    ['Dancing Script', 'handwriting'], ['Pacifico', 'handwriting'], ['Caveat', 'handwriting'],
    ['Lobster', 'handwriting'], ['Kalam', 'handwriting'], ['Shadows Into Light', 'handwriting'],
    ['Indie Flower', 'handwriting'],
    ['Source Code Pro', 'mono'], ['Fira Code', 'mono'], ['JetBrains Mono', 'mono'],
    ['Roboto Mono', 'mono'], ['Inconsolata', 'mono'], ['Space Mono', 'mono']
  ];

  var CATEGORIES = ['all', 'sans', 'serif', 'display', 'handwriting', 'mono'];

  var strings = {
    en: {
      gfBtn: 'Google Fonts', gfTitle: 'Google Fonts', gfSearch: 'Search fonts', gfCategory: 'Category',
      gfAll: 'All', gfSans: 'Sans serif', gfSerif: 'Serif', gfDisplay: 'Display',
      gfHandwriting: 'Handwriting', gfMono: 'Monospace', gfNone: 'No fonts match.',
      gfChoose: 'Use font', gfAdded: 'Added {name} to the font menu', gfError: 'Could not load {name}.',
      gfEmpty: 'Select text first to apply a font. It will still be added to the font menu.',
      gfClose: 'Close', gfCount: '{n} fonts'
    },
    de: {
      gfBtn: 'Google-Schriften', gfTitle: 'Google-Schriften', gfSearch: 'Schriften suchen', gfCategory: 'Kategorie',
      gfAll: 'Alle', gfSans: 'Serifenlos', gfSerif: 'Serife', gfDisplay: 'Display',
      gfHandwriting: 'Handschrift', gfMono: 'Nichtproportional', gfNone: 'Keine Schriften gefunden.',
      gfChoose: 'Schrift verwenden', gfAdded: '{name} zur Schriftliste hinzugefügt', gfError: '{name} konnte nicht geladen werden.',
      gfEmpty: 'Markieren Sie zuerst Text, um eine Schrift anzuwenden. Sie wird trotzdem zur Schriftliste hinzugefügt.',
      gfClose: 'Schließen', gfCount: '{n} Schriften'
    }
  };

  // attrs.text becomes the element's text; the third argument does the same for a label.
  function make(tag, attrs, label) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) el.hidden = true; }
      else el.setAttribute(k, attrs[k]);
    });
    if (label !== undefined) el.textContent = label;
    return el;
  }

  /** The stylesheet URL for one family: its weights, and optionally its italics. */
  function urlFor(name, cfg) {
    var family = encodeURIComponent(name).replace(/%20/g, '+');
    var weights = String(cfg.weights || '400;700').replace(/\s+/g, '');
    var axis = cfg.italic
      ? 'ital,wght@' + weights.split(';').map(function (w) { return '0,' + w; })
          .concat(weights.split(';').map(function (w) { return '1,' + w; })).join(';')
      : 'wght@' + weights;
    return GOOGLE_CSS + '?family=' + family + ':' + axis + '&display=swap';
  }

  // Stylesheets loaded for previews or choices, by URL, so each is requested once.
  var sheets = Object.create(null);

  /** Loads a family's stylesheet once. Resolves when it loaded or failed (never rejects). */
  function loadSheet(href) {
    if (sheets[href]) return sheets[href];
    sheets[href] = new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = function () { resolve(true); };
      link.onerror = function () { resolve(false); };
      document.head.appendChild(link);
    });
    return sheets[href];
  }

  /** The family string for the font menu: the name quoted, with a generic fallback. */
  function familyFor(name, category) {
    var generic = category === 'mono' ? 'monospace' : category === 'handwriting' ? 'cursive'
      : category === 'serif' ? 'serif' : category === 'display' ? 'sans-serif' : 'sans-serif';
    return "'" + name.replace(/'/g, "\\'") + "', " + generic;
  }

  AuroraDocs.registerPlugin({
    name: 'google-fonts',
    displayName: 'Google Fonts',
    strings: strings,

    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var cfg = Object.assign({ catalogue: null, weights: '400;700', italic: false, apply: true, preload: [] }, opts || {});
      var list = (Array.isArray(cfg.catalogue) && cfg.catalogue.length)
        ? cfg.catalogue.map(function (x) { return [x.name, x.category || 'sans']; })
        : CATALOGUE;
      var byName = Object.create(null);
      list.forEach(function (row) { byName[row[0]] = row[1]; });

      /** Adds one family to the editor's font menu and loads its stylesheet. */
      function addFamily(name) {
        var category = byName[name] || 'sans';
        return ed.addFont({
          name: name,
          family: familyFor(name, category),
          href: urlFor(name, cfg)
        });
      }

      // Families named in `preload` go into the font menu at init, without opening the dialog.
      (cfg.preload || []).forEach(function (name) {
        if (byName[name] !== undefined) addFamily(name).catch(function () { /* stays in the list */ });
      });

      ed.addCommand({
        name: 'google-fonts', label: 'gfBtn', group: 'font', type: 'button',
        run: function (editor) { editor.openModal('google-fonts', { title: 'gfTitle' }); }
      });

      ed.registerModal('google-fonts', function (api) {
        var body = api.body, foot = api.foot, editor = api.editor;

        var search = make('input', { type: 'search', class: 'aurora-gf-search', id: 'aurora-gf-search',
          placeholder: t('gfSearch') });
        var label = make('label', { for: 'aurora-gf-search', class: 'aurora-gf-label' }, t('gfSearch'));
        var catLabel = make('label', { for: 'aurora-gf-cat', class: 'aurora-gf-label' }, t('gfCategory'));
        var cat = make('select', { id: 'aurora-gf-cat', class: 'aurora-gf-cat' });
        CATEGORIES.forEach(function (c) {
          var key = { all: 'gfAll', sans: 'gfSans', serif: 'gfSerif', display: 'gfDisplay',
                      handwriting: 'gfHandwriting', mono: 'gfMono' }[c];
          cat.appendChild(make('option', { value: c }, t(key)));
        });
        var controls = make('div', { class: 'aurora-gf-controls' });
        controls.appendChild(label); controls.appendChild(search);
        controls.appendChild(catLabel); controls.appendChild(cat);
        var status = make('p', { class: 'aurora-gf-status', role: 'status' });
        var grid = make('div', { class: 'aurora-gf-grid', role: 'list' });
        body.appendChild(controls);
        body.appendChild(status);
        body.appendChild(grid);

        var close = make('button', { type: 'button', class: 'aurora-secondary', text: t('gfClose') });
        close.addEventListener('click', api.close);
        foot.appendChild(close);

        var selectedRange = null;

        function visible() {
          var q = search.value.trim().toLowerCase();
          var c = cat.value;
          return list.filter(function (row) {
            if (c !== 'all' && row[1] !== c) return false;
            return !q || row[0].toLowerCase().indexOf(q) !== -1;
          });
        }

        function render() {
          grid.textContent = '';
          var rows = visible();
          status.textContent = rows.length ? t('gfCount', { n: rows.length }) : t('gfNone');
          rows.forEach(function (row) {
            var name = row[0];
            var item = make('div', { class: 'aurora-gf-item', role: 'listitem' });
            var sample = make('span', { class: 'aurora-gf-sample' }, name);
            // Each name is shown in its own font. The stylesheet loads when its row is drawn.
            sample.style.fontFamily = familyFor(name, row[1]);
            var btn = make('button', { type: 'button', class: 'aurora-gf-choose', 'aria-label': t('gfChoose') + ': ' + name });
            btn.appendChild(sample);
            btn.addEventListener('click', function () { choose(name); });
            item.appendChild(btn);
            grid.appendChild(item);
            // Load the stylesheet so the sample shows in its face. This does not add a menu entry.
            loadSheet(urlFor(name, cfg));
          });
        }

        function choose(name) {
          status.textContent = '';
          addFamily(name).then(function (entry) {
            var hasText = !!editor._currentRange() && !editor._currentRange().collapsed;
            if (cfg.apply && hasText) {
              editor.applyInlineStyle('font-family', entry.family);
              editor.notify(t('gfAdded', { name: name }), 'ok');
              api.close();
              return;
            }
            status.textContent = t('gfAdded', { name: name });
            if (cfg.apply) editor.notify(t('gfEmpty'), 'ok');
          }).catch(function () {
            status.textContent = t('gfError', { name: name });
          });
        }

        search.addEventListener('input', render);
        cat.addEventListener('change', render);
        render();
        search.focus();
      });

      return {
        /** Public: adds a family by name from the built-in list, and loads it. */
        addFamily: addFamily,
        /** Public: the families offered by the dialog, as [name, category] pairs. */
        families: function () { return list.map(function (r) { return r.slice(); }); },
        /** Public: the stylesheet URL for a family, using this plugin's weights. */
        urlFor: function (name) { return urlFor(name, cfg); }
      };
    }
  });
})(window.AuroraDocs);


/* ===== plugins/forms/aurora-forms.js ===== */
/* Plugin: forms. Builds a real, accessible HTML form in the document, then lets the writer
 * edit the whole form or one field from the context menu.
 *
 * The saved markup is ordinary form HTML (form, label, input, select, option, textarea, button)
 * inside a div.ad-form-block wrapper, so it can be posted by the page that renders the document.
 * The editor blocks submission while the document is being edited.
 *
 * Options:
 *   defaultAction: ''        action used by a new form (empty posts to the current page)
 *   allowedTypes: null       override the element types offered by the builder
 *   submit: 'block'          'block' cancels a submit in the editor, 'event' cancels it and
 *                            emits formsubmit with the values
 *   privacy: 'standard'      'strict' refuses other origins, sensitive field names and autofill
 *   allowExternal: false     let strict privacy keep a form that posts to another site
 *   drafts: true             keep an unsaved new form on this device and offer it again
 *   templates: true          offer the shipped starting points in the builder
 *
 * Public API (editor.getPlugin('forms')):
 *   openBuilder(form?)       open the builder, optionally prefilled from a form element
 *   insertForm(config)       insert a form and return its <form> element
 *   editForm(form)           open the builder for an existing form
 *   elementAt(node)          the .ad-form-field or .ad-form-actions around a node
 *   readForm(form)           the serialisable config of a form
 *   forms()                  every form this plugin inserted in the document
 *   actionInfo(url)          where an action sends data: empty, internal, external or invalid
 *   validate(form, opts)     accessible validation; returns { valid, errors }
 *   serialize(form)          the values and destination a submit would send
 *   submit(form)             validate, then emit formsubmit and return the payload
 *   applyConditions(form)    show or hide fields whose data-ad-show-if no longer matches
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      forms: 'Forms',
      formsAction: 'Action URL',
      formsActionHint: 'Where the form is sent. Leave empty to post to this page.',
      formsMethod: 'Method',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Open in',
      formsSameWindow: 'Same window',
      formsNewWindow: 'New window',
      formsDirection: 'Text direction',
      formsDirInherit: 'Same as the page',
      formsDirLtr: 'Left to right',
      formsDirRtl: 'Right to left',
      formsName: 'Form name (optional)',
      formsSubmitLabel: 'Submit button label',
      formsPrivacy: 'Privacy',
      formsPrivacyStandard: 'Standard',
      formsPrivacyStrict: 'Strict',
      formsPrivacyHint: 'Strict refuses other sites and sensitive field names, and turns autofill off by default.',
      formsStartFrom: 'Start from',
      formsTemplateBlank: 'Blank form',
      formsTemplateContact: 'Contact form',
      formsTemplateSignup: 'Sign-up form',
      formsTemplateSurvey: 'Survey',
      formsApplyTemplate: 'Apply template',
      formsDraft: 'Unsaved draft',
      formsDraftHint: 'An unsaved form draft was found on this device.',
      formsRestoreDraft: 'Restore draft',
      formsDiscardDraft: 'Discard',
      formsDraftRestored: 'Draft restored',
      formsElements: 'Form elements',
      formsNoElements: 'No elements yet. Add a field below.',
      formsAdd: 'Add element',
      formsAddType: 'Element type',
      formsEdit: 'Edit',
      formsDuplicate: 'Duplicate',
      formsRemove: 'Remove',
      formsMoveUp: 'Move up',
      formsMoveDown: 'Move down',
      formsEditElement: 'Edit element',
      formsInsertElement: 'Add element',
      formsType: 'Type',
      formsLabel: 'Label',
      formsFieldName: 'Field name',
      formsPlaceholder: 'Placeholder',
      formsHelp: 'Help text',
      formsDefaultValue: 'Default value',
      formsRequired: 'Required',
      formsAutocomplete: 'Autofill',
      formsAutoDefault: 'Browser default',
      formsAutoOff: 'Off',
      formsAutoName: 'Full name',
      formsAutoEmail: 'Email address',
      formsAutoTel: 'Telephone',
      formsAutoUrl: 'Web address',
      formsOptions: 'Options',
      formsOptionsHint: 'One option per line.',
      formsMin: 'Minimum',
      formsMax: 'Maximum',
      formsStep: 'Step',
      formsPattern: 'Pattern',
      formsPatternHint: 'A regular expression the value must match.',
      formsRows: 'Rows',
      formsConditional: 'Show this field only when',
      formsConditionalField: 'Field',
      formsConditionalValue: 'Value',
      formsConditionalAlways: 'Always show',
      formsConditionalInvalid: 'Choose a field for the condition.',
      formsSave: 'Save',
      formsInsert: 'Insert form',
      formsUpdate: 'Update form',
      formsCancel: 'Cancel',
      formsInvalidAction: 'Enter an http(s), root-relative or relative action URL.',
      formsInvalidLabel: 'Give every element a label.',
      formsInvalidName: 'Use a name with letters, numbers, dots, dashes or underscores.',
      formsInvalidOptions: 'A select or radio group needs at least one option.',
      formsPrivateField: 'Strict privacy refuses a field named “{name}”. Rename it or use the standard mode.',
      formsExternalBlocked: 'Strict privacy refuses a form that posts to another site.',
      formsTrustTitle: 'Destination',
      formsTrustExternal: 'This form sends its data to {host}, which is not this site.',
      formsTrustInternal: 'This form sends its data to this site ({host}).',
      formsTrustEmpty: 'This form sends its data to this page.',
      formsTrustConfirm: 'I trust this destination with the form data',
      formsTrustRequired: 'Confirm the destination before inserting the form.',
      formsRequiredMessage: '“{label}” is required.',
      formsEmailMessage: '“{label}” needs a valid email address.',
      formsUrlMessage: '“{label}” needs a valid web address.',
      formsPatternMessage: '“{label}” does not match the expected format.',
      formsRangeMessage: '“{label}” is outside the allowed range.',
      formsInvalidMessage: '“{label}” has an invalid value.',
      formsErrorSummary: 'Check these fields before sending:',
      formsSubmitBlocked: 'Submitting is blocked while editing. Save the document and open the published page to send the form.',
      formsSubmitEvent: 'The form values were handed to the page.',
      formsInserted: 'Form inserted',
      formsUpdated: 'Form updated',
      formsNoForms: 'The selection is not inside a form.',
      formsTools: 'Form tools',
      formsAddAfter: 'Add element after',
      formsEditForm: 'Edit form',
      formsText: 'Text',
      formsEmail: 'Email',
      formsNumber: 'Number',
      formsTel: 'Telephone',
      formsUrl: 'Web address',
      formsDate: 'Date',
      formsTextarea: 'Multiline text',
      formsSelect: 'Select list',
      formsCheckbox: 'Checkbox',
      formsRadio: 'Radio group',
      formsSubmit: 'Submit button'
    },
    de: {
      forms: 'Formulare',
      formsAction: 'Ziel-URL',
      formsActionHint: 'Wohin das Formular gesendet wird. Leer lassen, um an diese Seite zu senden.',
      formsMethod: 'Methode',
      formsMethodGet: 'GET',
      formsMethodPost: 'POST',
      formsTarget: 'Öffnen in',
      formsSameWindow: 'Demselben Fenster',
      formsNewWindow: 'Neuem Fenster',
      formsDirection: 'Textrichtung',
      formsDirInherit: 'Wie die Seite',
      formsDirLtr: 'Links nach rechts',
      formsDirRtl: 'Rechts nach links',
      formsName: 'Formularname (optional)',
      formsSubmitLabel: 'Beschriftung der Senden-Schaltfläche',
      formsPrivacy: 'Datenschutz',
      formsPrivacyStandard: 'Standard',
      formsPrivacyStrict: 'Streng',
      formsPrivacyHint: '„Streng“ lehnt andere Websites und sensible Feldnamen ab und schaltet die Autovervollständigung standardmäßig aus.',
      formsStartFrom: 'Vorlage',
      formsTemplateBlank: 'Leeres Formular',
      formsTemplateContact: 'Kontaktformular',
      formsTemplateSignup: 'Anmeldeformular',
      formsTemplateSurvey: 'Umfrage',
      formsApplyTemplate: 'Vorlage anwenden',
      formsDraft: 'Ungespeicherter Entwurf',
      formsDraftHint: 'Auf diesem Gerät wurde ein ungespeicherter Formularentwurf gefunden.',
      formsRestoreDraft: 'Entwurf wiederherstellen',
      formsDiscardDraft: 'Verwerfen',
      formsDraftRestored: 'Entwurf wiederhergestellt',
      formsElements: 'Formularelemente',
      formsNoElements: 'Noch keine Elemente. Fügen Sie unten eines hinzu.',
      formsAdd: 'Element hinzufügen',
      formsAddType: 'Elementtyp',
      formsEdit: 'Bearbeiten',
      formsDuplicate: 'Duplizieren',
      formsRemove: 'Entfernen',
      formsMoveUp: 'Nach oben',
      formsMoveDown: 'Nach unten',
      formsEditElement: 'Element bearbeiten',
      formsInsertElement: 'Element hinzufügen',
      formsType: 'Typ',
      formsLabel: 'Beschriftung',
      formsFieldName: 'Feldname',
      formsPlaceholder: 'Platzhalter',
      formsHelp: 'Hilfetext',
      formsDefaultValue: 'Standardwert',
      formsRequired: 'Pflichtfeld',
      formsAutocomplete: 'Autovervollständigung',
      formsAutoDefault: 'Browserstandard',
      formsAutoOff: 'Aus',
      formsAutoName: 'Vollständiger Name',
      formsAutoEmail: 'E-Mail-Adresse',
      formsAutoTel: 'Telefon',
      formsAutoUrl: 'Webadresse',
      formsOptions: 'Optionen',
      formsOptionsHint: 'Eine Option pro Zeile.',
      formsMin: 'Minimum',
      formsMax: 'Maximum',
      formsStep: 'Schritt',
      formsPattern: 'Muster',
      formsPatternHint: 'Ein regulärer Ausdruck, dem der Wert entsprechen muss.',
      formsRows: 'Zeilen',
      formsConditional: 'Feld nur anzeigen, wenn',
      formsConditionalField: 'Feld',
      formsConditionalValue: 'Wert',
      formsConditionalAlways: 'Immer anzeigen',
      formsConditionalInvalid: 'Wählen Sie ein Feld für die Bedingung.',
      formsSave: 'Speichern',
      formsInsert: 'Formular einfügen',
      formsUpdate: 'Formular aktualisieren',
      formsCancel: 'Abbrechen',
      formsInvalidAction: 'Geben Sie eine http(s)-, absolute oder relative Ziel-URL ein.',
      formsInvalidLabel: 'Geben Sie jedem Element eine Beschriftung.',
      formsInvalidName: 'Verwenden Sie Buchstaben, Zahlen, Punkte, Bindestriche oder Unterstriche.',
      formsInvalidOptions: 'Eine Auswahlliste oder Radiogruppe braucht mindestens eine Option.',
      formsPrivateField: 'Der strenge Datenschutz lehnt ein Feld namens „{name}“ ab. Benennen Sie es um oder verwenden Sie den Standardmodus.',
      formsExternalBlocked: 'Der strenge Datenschutz lehnt ein Formular ab, das an eine andere Website sendet.',
      formsTrustTitle: 'Ziel',
      formsTrustExternal: 'Dieses Formular sendet seine Daten an {host}, nicht an diese Website.',
      formsTrustInternal: 'Dieses Formular sendet seine Daten an diese Website ({host}).',
      formsTrustEmpty: 'Dieses Formular sendet seine Daten an diese Seite.',
      formsTrustConfirm: 'Ich vertraue diesem Ziel mit den Formulardaten',
      formsTrustRequired: 'Bestätigen Sie das Ziel, bevor Sie das Formular einfügen.',
      formsRequiredMessage: '„{label}“ ist ein Pflichtfeld.',
      formsEmailMessage: '„{label}“ braucht eine gültige E-Mail-Adresse.',
      formsUrlMessage: '„{label}“ braucht eine gültige Webadresse.',
      formsPatternMessage: '„{label}“ entspricht nicht dem erwarteten Format.',
      formsRangeMessage: '„{label}“ liegt außerhalb des erlaubten Bereichs.',
      formsInvalidMessage: '„{label}“ hat einen ungültigen Wert.',
      formsErrorSummary: 'Prüfen Sie diese Felder vor dem Senden:',
      formsSubmitBlocked: 'Das Senden ist während der Bearbeitung gesperrt. Speichern Sie das Dokument und öffnen Sie die veröffentlichte Seite, um das Formular zu senden.',
      formsSubmitEvent: 'Die Formularwerte wurden an die Seite übergeben.',
      formsInserted: 'Formular eingefügt',
      formsUpdated: 'Formular aktualisiert',
      formsNoForms: 'Die Auswahl befindet sich nicht in einem Formular.',
      formsTools: 'Formularwerkzeuge',
      formsAddAfter: 'Element danach hinzufügen',
      formsEditForm: 'Formular bearbeiten',
      formsText: 'Text',
      formsEmail: 'E-Mail',
      formsNumber: 'Zahl',
      formsTel: 'Telefon',
      formsUrl: 'Webadresse',
      formsDate: 'Datum',
      formsTextarea: 'Mehrzeiliger Text',
      formsSelect: 'Auswahlliste',
      formsCheckbox: 'Kontrollkästchen',
      formsRadio: 'Radiogruppe',
      formsSubmit: 'Senden-Schaltfläche'
    }
  };

  var TYPES = [
    { type: 'text', label: 'formsText' },
    { type: 'email', label: 'formsEmail' },
    { type: 'number', label: 'formsNumber' },
    { type: 'tel', label: 'formsTel' },
    { type: 'url', label: 'formsUrl' },
    { type: 'date', label: 'formsDate' },
    { type: 'textarea', label: 'formsTextarea' },
    { type: 'select', label: 'formsSelect' },
    { type: 'checkbox', label: 'formsCheckbox' },
    { type: 'radio', label: 'formsRadio' },
    { type: 'submit', label: 'formsSubmit' }
  ];
  var TYPE_SET = {};
  TYPES.forEach(function (item) { TYPE_SET[item.type] = item; });
  var TEXTUAL = { text: 1, email: 1, number: 1, tel: 1, url: 1, date: 1 };
  var LENGTH_TYPES = { text: 1, email: 1, tel: 1, url: 1, textarea: 1 };
  var RANGE_TYPES = { number: 1, date: 1 };
  var AUTOCOMPLETE = [
    { value: '', label: 'formsAutoDefault' },
    { value: 'off', label: 'formsAutoOff' },
    { value: 'name', label: 'formsAutoName' },
    { value: 'email', label: 'formsAutoEmail' },
    { value: 'tel', label: 'formsAutoTel' },
    { value: 'url', label: 'formsAutoUrl' }
  ];
  var AUTOCOMPLETE_SET = { off: 1, name: 1, email: 1, tel: 1, url: 1 };
  // A strict form never asks for credentials, payment or identity numbers through a text field.
  var PRIVATE_NAME = /(pass(word|wd)?|pwd|secret|ssn|social|credit|card(number)?|cvv|cvc|iban|account|routing|pin)([_.\[\]-]|$)/i;
  var TEMPLATES = [
    { id: 'blank', label: 'formsTemplateBlank', submitLabel: 'Send', elements: null },
    {
      id: 'contact', label: 'formsTemplateContact', submitLabel: 'Send message',
      elements: [
        { type: 'text', label: 'Name', name: 'name', required: true, autocomplete: 'name' },
        { type: 'email', label: 'Email', name: 'email', required: true, autocomplete: 'email' },
        { type: 'textarea', label: 'Message', name: 'message', required: true, rows: 5 },
        { type: 'submit', label: 'Send message', name: 'submit' }
      ]
    },
    {
      id: 'signup', label: 'formsTemplateSignup', submitLabel: 'Create account',
      elements: [
        { type: 'email', label: 'Email', name: 'email', required: true, autocomplete: 'email' },
        { type: 'text', label: 'Display name', name: 'display_name', required: true, autocomplete: 'name' },
        { type: 'checkbox', label: 'I agree to the terms', name: 'terms', required: true },
        { type: 'submit', label: 'Create account', name: 'submit' }
      ]
    },
    {
      id: 'survey', label: 'formsTemplateSurvey', submitLabel: 'Send survey',
      elements: [
        { type: 'select', label: 'How did you hear about us?', name: 'source', required: false,
          options: ['Search', 'Social', 'Friend', 'Other'] },
        { type: 'text', label: 'Where did you hear about us?', name: 'source_other', required: false,
          showIf: 'source', showIfValue: 'Other' },
        { type: 'number', label: 'Rating (1–5)', name: 'rating', required: true, min: '1', max: '5', step: '1' },
        { type: 'textarea', label: 'Comments', name: 'comments', required: false, rows: 4 },
        { type: 'submit', label: 'Send survey', name: 'submit' }
      ]
    }
  ];

  function make(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) return;
      if (key === 'class') el.className = value;
      else if (key === 'text') el.textContent = value;
      else if (key === 'value') el.value = value;
      else if (key === 'checked') el.checked = !!value;
      else if (key === 'disabled') el.disabled = !!value;
      else el.setAttribute(key, value === true ? '' : value);
    });
    (children || []).forEach(function (child) { if (child) el.appendChild(child); });
    return el;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function cleanText(value) { return String(value == null ? '' : value).replace(/\s+/g, ' ').trim(); }

  function cleanValue(value, max) {
    return String(value == null ? '' : value)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .slice(0, max || 500);
  }

  function validAction(value) {
    var v = String(value == null ? '' : value).trim();
    if (!v) return { ok: true, value: '' };
    if (/[\u0000-\u001F\u007F]/.test(v)) return { ok: false };
    if (/^\/\//.test(v)) return { ok: false };
    var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(v);
    if (scheme && !/^https?$/i.test(scheme[1])) return { ok: false };
    return { ok: true, value: v };
  }

  function validName(value) {
    var v = String(value == null ? '' : value).trim();
    return /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(v) ? v : null;
  }

  function slug(value, fallback) {
    var v = cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
    if (!v) v = fallback || 'field';
    if (!/^[a-z_]/.test(v)) v = 'f_' + v;
    return v;
  }

  function uniqueName(base, used) {
    var name = base, i = 2;
    while (used[name]) name = base + '_' + i++;
    used[name] = true;
    return name;
  }

  function uniqueId(base, usedIds) {
    var id = base, i = 2;
    while (usedIds[id]) id = base + '_' + i++;
    usedIds[id] = true;
    return id;
  }

  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); }
    catch (e) { return null; }
  }

  /** Where an action sends data. A relative action is internal; http(s) may leave the site. */
  function actionInfo(value) {
    var v = String(value == null ? '' : value).trim();
    if (!v) return { kind: 'empty', host: '', origin: '', https: true, url: '' };
    try {
      var base = (window.location && window.location.href) || 'http://localhost/';
      var url = new URL(v, base);
      var page = new URL(base);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return { kind: 'invalid', host: '', origin: '', https: false, url: v };
      return {
        kind: url.origin === page.origin ? 'internal' : 'external',
        host: url.host,
        origin: url.origin,
        https: url.protocol === 'https:',
        url: url.href
      };
    } catch (e) {
      return { kind: 'invalid', host: '', origin: '', https: false, url: v };
    }
  }

  function defaultElements() {
    return [
      Object.assign(blankElement('text'), { label: 'Name', name: 'name', required: true }),
      Object.assign(blankElement('submit'), { label: 'Send', name: 'submit' })
    ];
  }

  function defaultConfig(action) {
    return {
      action: action || '',
      method: 'post',
      target: '_self',
      dir: '',
      autocomplete: 'on',
      privacy: 'standard',
      name: '',
      submitLabel: 'Send',
      elements: defaultElements()
    };
  }

  function blankElement(type) {
    return {
      type: type || 'text', label: '', name: '', placeholder: '', help: '', value: '',
      required: false, options: [], autocomplete: '', min: '', max: '', step: '',
      pattern: '', rows: '', showIf: '', showIfValue: ''
    };
  }

  function normaliseElement(item, cfg, used) {
    var source = item || {};
    var type = TYPE_SET[source.type] ? source.type : 'text';
    var label = cleanText(source.label);
    if (!label) return { ok: false, error: 'formsInvalidLabel' };
    var name = source.name ? validName(source.name) : null;
    if (type === 'submit') {
      if (!name) name = uniqueName('submit', used); else used[name] = true;
      return { ok: true, value: Object.assign(blankElement('submit'), { label: label, name: name }) };
    }
    if (!name) name = uniqueName(slug(label, 'field'), used); else used[name] = true;
    if (cfg.privacy === 'strict' && PRIVATE_NAME.test(name)) {
      return { ok: false, error: 'formsPrivateField', vars: { name: name } };
    }
    var options = [];
    if (type === 'select' || type === 'radio') {
      options = (Array.isArray(source.options) ? source.options : String(source.options || '').split(/\r?\n/))
        .map(cleanText).filter(Boolean);
      if (!options.length) return { ok: false, error: 'formsInvalidOptions' };
    }
    var autocomplete = String(source.autocomplete || '').trim();
    if (autocomplete && !AUTOCOMPLETE_SET[autocomplete]) autocomplete = '';
    if (!autocomplete && cfg.privacy === 'strict') autocomplete = 'off';
    var showIf = source.showIf ? validName(source.showIf) : null;
    if (source.showIf && !showIf) return { ok: false, error: 'formsConditionalInvalid' };
    var value = cleanValue(source.value, 500);
    if (type === 'select') {
      if (value && options.indexOf(value) < 0) value = '';
    } else if (!TEXTUAL[type] && type !== 'textarea') {
      value = '';
    }
    var min = cleanValue(source.min, 40).trim();
    var max = cleanValue(source.max, 40).trim();
    var step = cleanValue(source.step, 40).trim();
    if (!RANGE_TYPES[type]) { min = ''; max = ''; step = ''; }
    var pattern = cleanValue(source.pattern, 200).trim();
    if (!LENGTH_TYPES[type]) pattern = '';
    var rows = String(source.rows == null ? '' : source.rows).trim();
    if (type !== 'textarea') rows = '';
    else if (!/^\d{1,2}$/.test(rows) || Number(rows) < 1 || Number(rows) > 50) rows = '4';
    return {
      ok: true,
      value: {
        type: type,
        label: label,
        name: name,
        placeholder: cleanText(source.placeholder).slice(0, 160),
        help: cleanText(source.help).slice(0, 240),
        value: value,
        required: !!source.required,
        options: options,
        autocomplete: autocomplete,
        min: min,
        max: max,
        step: step,
        pattern: pattern,
        rows: rows,
        showIf: showIf || '',
        showIfValue: showIf ? cleanText(source.showIfValue).slice(0, 160) : ''
      }
    };
  }

  function normaliseConfig(input, fallbackAction, settings) {
    settings = settings || {};
    var cfg = Object.assign({}, defaultConfig(fallbackAction), clone(input) || {});
    var action = validAction(cfg.action);
    if (!action.ok) return { ok: false, error: 'formsInvalidAction' };
    cfg.action = action.value;
    cfg.method = /^get$/i.test(cfg.method) ? 'get' : 'post';
    cfg.target = cfg.target === '_blank' ? '_blank' : '_self';
    cfg.dir = cfg.dir === 'rtl' ? 'rtl' : cfg.dir === 'ltr' ? 'ltr' : '';
    cfg.autocomplete = cfg.autocomplete === 'off' ? 'off' : 'on';
    cfg.privacy = cfg.privacy === 'strict' ? 'strict' : 'standard';
    cfg.name = cleanText(cfg.name).slice(0, 80);
    cfg.submitLabel = cleanText(cfg.submitLabel) || 'Send';
    if (cfg.privacy === 'strict' && actionInfo(cfg.action).kind === 'external' && !settings.allowExternal) {
      return { ok: false, error: 'formsExternalBlocked' };
    }
    if (!Array.isArray(cfg.elements)) cfg.elements = [];
    var used = Object.create(null);
    for (var i = 0; i < cfg.elements.length; i++) {
      var checked = normaliseElement(cfg.elements[i] || {}, cfg, used);
      if (!checked.ok) return checked;
      cfg.elements[i] = checked.value;
    }
    if (!cfg.elements.length) return { ok: false, error: 'formsInvalidLabel' };
    if (cfg.elements.some(function (el) { return el.type === 'submit'; })) {
      cfg.elements.forEach(function (el) {
        if (el.type === 'submit') el.label = cfg.submitLabel;
      });
    }
    return { ok: true, value: cfg };
  }

  function attr(name, value) {
    if (value === null || value === undefined || value === '') return '';
    return ' ' + name + '="' + escapeHtml(value) + '"';
  }

  function renderElement(item, id, submitLabel) {
    var label = escapeHtml(item.label);
    var name = escapeHtml(item.name);
    var required = item.required ? ' required' : '';
    var placeholder = item.placeholder ? ' placeholder="' + escapeHtml(item.placeholder) + '"' : '';
    var helpId = id + '_help';
    var help = item.help
      ? '<div class="ad-form-help" id="' + helpId + '">' + escapeHtml(item.help) + '</div>'
      : '';
    var described = item.help ? ' aria-describedby="' + helpId + '"' : '';
    var auto = item.autocomplete ? ' autocomplete="' + escapeHtml(item.autocomplete) + '"' : '';
    var showIf = item.showIf
      ? ' data-ad-show-if="' + escapeHtml(item.showIf + '=' + item.showIfValue) + '"'
      : '';
    if (item.type === 'submit') {
      return '<div class="ad-form-actions">' +
        '<button type="submit" class="ad-form-submit" name="' + name + '">' +
        escapeHtml(submitLabel || item.label) + '</button></div>';
    }
    if (item.type === 'textarea') {
      return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
        '<textarea id="' + id + '" name="' + name + '" rows="' + escapeHtml(item.rows || '4') + '"' +
        placeholder + auto + required + described + '>' + escapeHtml(item.value || '') + '</textarea>' + help + '</div>';
    }
    if (item.type === 'select') {
      var opts = item.options.map(function (option) {
        var selected = item.value && option === item.value ? ' selected' : '';
        return '<option value="' + escapeHtml(option) + '"' + selected + '>' + escapeHtml(option) + '</option>';
      }).join('');
      return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
        '<select id="' + id + '" name="' + name + '"' + auto + required + described + '>' + opts + '</select>' + help + '</div>';
    }
    if (item.type === 'checkbox') {
      return '<div class="ad-form-field"' + showIf + '><label class="ad-form-choice">' +
        '<input type="checkbox" id="' + id + '" name="' + name + '" value="' +
        escapeHtml(item.value || 'yes') + '"' + auto + required + described + '> ' + label + '</label>' + help + '</div>';
    }
    if (item.type === 'radio') {
      var choices = item.options.map(function (option, index) {
        var optId = id + '_' + (index + 1);
        return '<label class="ad-form-choice" for="' + optId + '"><input type="radio" id="' + optId +
          '" name="' + name + '" value="' + escapeHtml(option) + '"' + required + '> ' + escapeHtml(option) + '</label>';
      }).join('');
      return '<fieldset class="ad-form-field ad-form-group"' + showIf +
        (item.help ? ' aria-describedby="' + helpId + '"' : '') + '><legend>' + label + '</legend>' +
        choices + help + '</fieldset>';
    }
    var extra = '';
    if (RANGE_TYPES[item.type]) {
      extra += attr('min', item.min) + attr('max', item.max) + attr('step', item.step);
    }
    if (LENGTH_TYPES[item.type] && item.pattern) extra += ' pattern="' + escapeHtml(item.pattern) + '"';
    return '<div class="ad-form-field"' + showIf + '><label for="' + id + '">' + label + '</label>' +
      '<input type="' + escapeHtml(item.type) + '" id="' + id + '" name="' + name + '"' +
      (item.value ? ' value="' + escapeHtml(item.value) + '"' : '') + placeholder + auto + required +
      described + extra + '>' + help + '</div>';
  }

  function renderForm(config) {
    var usedIds = Object.create(null);
    var formId = config.name ? uniqueId(slug(config.name, 'form'), usedIds) : null;
    var attrs = ['class="ad-form"', 'method="' + config.method + '"', 'target="' + config.target + '"'];
    if (config.action) attrs.push('action="' + escapeHtml(config.action) + '"');
    if (config.dir) attrs.push('dir="' + config.dir + '"');
    if (config.autocomplete === 'off') attrs.push('autocomplete="off"');
    if (config.target === '_blank') attrs.push('rel="noopener noreferrer"');
    if (formId) attrs.push('id="' + escapeHtml(formId) + '"', 'name="' + escapeHtml(config.name) + '"');
    var prefix = formId || 'ad_form';
    var fields = config.elements.map(function (item, index) {
      return renderElement(item, uniqueId(prefix + '_' + (index + 1), usedIds), config.submitLabel);
    }).join('');
    return '<div class="ad-form-block"><form ' + attrs.join(' ') + '>' + fields + '</form></div>';
  }

  function fieldLabel(field) {
    if (!field) return '';
    var legend = field.querySelector('legend');
    if (legend) return cleanText(legend.textContent);
    var label = field.querySelector('label');
    if (!label) return '';
    var copy = label.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('input,select,textarea,button'), function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    return cleanText(copy.textContent);
  }

  function readElement(field) {
    if (!field) return null;
    var input = field.querySelector('input,select,textarea,button');
    if (!input) return null;
    if (field.classList.contains('ad-form-actions') && input.type === 'submit') {
      return Object.assign(blankElement('submit'), {
        label: cleanText(input.textContent), name: input.getAttribute('name') || 'submit'
      });
    }
    if (!input) return null;
    var type = input.getAttribute('type') || 'text';
    if (input.nodeName === 'TEXTAREA') type = 'textarea';
    else if (input.nodeName === 'SELECT') type = 'select';
    else if (type === 'radio') type = 'radio';
    else if (type === 'checkbox') type = 'checkbox';
    var options = [];
    if (type === 'select') {
      options = Array.prototype.map.call(field.querySelectorAll('option'), function (o) { return cleanText(o.textContent); });
    } else if (type === 'radio') {
      options = Array.prototype.map.call(field.querySelectorAll('input[type="radio"]'), function (o) { return o.getAttribute('value') || ''; });
    }
    var value = '';
    if (type === 'select') {
      Array.prototype.some.call(field.querySelectorAll('option'), function (o) {
        if (o.hasAttribute('selected')) { value = o.getAttribute('value') || cleanText(o.textContent); return true; }
        return false;
      });
    } else if (type === 'textarea') {
      value = input.defaultValue || '';
    } else if (TEXTUAL[type]) {
      value = input.getAttribute('value') || '';
    }
    var show = parseCondition(field.getAttribute('data-ad-show-if')) || { field: '', value: '' };
    var help = field.querySelector('.ad-form-help');
    return {
      type: type,
      label: fieldLabel(field),
      name: input.getAttribute('name') || '',
      placeholder: input.getAttribute('placeholder') || '',
      help: help ? cleanText(help.textContent) : '',
      value: value,
      required: input.hasAttribute('required'),
      options: options,
      autocomplete: input.getAttribute('autocomplete') || '',
      min: input.getAttribute('min') || '',
      max: input.getAttribute('max') || '',
      step: input.getAttribute('step') || '',
      pattern: input.getAttribute('pattern') || '',
      rows: input.getAttribute('rows') || '',
      showIf: show.field,
      showIfValue: show.value
    };
  }

  function readForm(form) {
    if (!form) return null;
    var elements = [];
    Array.prototype.forEach.call(form.querySelectorAll(':scope > .ad-form-field, :scope > .ad-form-actions'), function (field) {
      var item = readElement(field);
      if (item) elements.push(item);
    });
    var submit = form.querySelector('.ad-form-actions button[type="submit"], button[type="submit"]');
    var dir = form.getAttribute('dir');
    return {
      action: form.getAttribute('action') || '',
      method: (form.getAttribute('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post',
      target: form.getAttribute('target') === '_blank' ? '_blank' : '_self',
      dir: dir === 'rtl' || dir === 'ltr' ? dir : '',
      autocomplete: form.getAttribute('autocomplete') === 'off' ? 'off' : 'on',
      name: form.getAttribute('name') || form.getAttribute('id') || '',
      submitLabel: submit ? cleanText(submit.textContent) : 'Send',
      elements: elements.length ? elements : defaultElements()
    };
  }

  function parseCondition(raw) {
    var at = String(raw || '').indexOf('=');
    if (at < 1) return null;
    return { field: raw.slice(0, at), value: raw.slice(at + 1) };
  }

  function fieldValue(form, name) {
    var control = form.querySelector('[name="' + name.replace(/["\\]/g, '\\$&') + '"]');
    if (!control) return null;
    if (control.type === 'checkbox') return control.checked ? (control.value || 'yes') : '';
    if (control.type === 'radio') {
      var picked = form.querySelector('[name="' + name.replace(/["\\]/g, '\\$&') + '"]:checked');
      return picked ? picked.value : '';
    }
    return control.value;
  }

  function conditionHolds(form, spec) {
    var value = fieldValue(form, spec.field);
    return value !== null && value === spec.value;
  }

  // Toggle only the wrapper's hidden state: `disabled` survives in saved HTML, so using it would
  // keep a saved conditional field disabled after its controller made it visible again.
  function applyConditions(form) {
    if (!form || form.nodeName !== 'FORM') return;
    Array.prototype.forEach.call(form.querySelectorAll('[data-ad-show-if]'), function (wrapper) {
      var spec = parseCondition(wrapper.getAttribute('data-ad-show-if'));
      var show = spec ? conditionHolds(form, spec) : true;
      if (show) wrapper.removeAttribute('hidden'); else wrapper.hidden = true;
    });
  }

  function validityMessage(control, label, t) {
    var v = control.validity || {};
    if (v.valueMissing) return t('formsRequiredMessage', { label: label });
    if (v.typeMismatch) {
      return control.type === 'email'
        ? t('formsEmailMessage', { label: label })
        : t('formsUrlMessage', { label: label });
    }
    if (v.patternMismatch) return t('formsPatternMessage', { label: label });
    if (v.rangeUnderflow || v.rangeOverflow || v.stepMismatch || v.badInput) return t('formsRangeMessage', { label: label });
    return t('formsInvalidMessage', { label: label });
  }

  AuroraDocs.registerPlugin({
    name: 'forms',
    displayName: 'Forms',
    profiles: ['html'],
    strings: strings,

    init: function (ed, opts) {
      var settings = Object.assign({
        defaultAction: '', allowedTypes: null, submit: 'block',
        privacy: 'standard', allowExternal: false, drafts: true, templates: true
      }, opts || {});
      if (['block', 'event'].indexOf(settings.submit) < 0) settings.submit = 'block';
      var t = function (key, vars) { return ed.t(key, vars); };
      var allowed = TYPES.filter(function (item) {
        return !settings.allowedTypes || settings.allowedTypes.indexOf(item.type) >= 0;
      });
      var elementDone = null;     // callback for the element modal
      var submitHandler = null;
      var inputHandler = null;

      function typeLabel(type) {
        var item = TYPE_SET[type] || TYPE_SET.text;
        return t(item.label);
      }

      function fieldRow(text, control) {
        var row = make('div', { class: 'aurora-field' });
        row.appendChild(make('label', { text: text }));
        row.appendChild(control);
        return row;
      }

      function textInput(name, value, label, extra) {
        return make('input', Object.assign({
          class: 'ad-form-input', type: 'text', 'data-forms-field': name,
          value: value == null ? '' : value, 'aria-label': label, dir: 'auto'
        }, extra || {}));
      }

      function openElement(item, done) {
        elementDone = done || null;
        ed.openModal('forms-element', {
          item: item || null,
          title: item ? 'formsEditElement' : 'formsInsertElement',
          onClose: function (result) {
            var callback = elementDone;
            elementDone = null;
            if (callback) callback(result === true ? null : result);
          }
        });
      }

      ed.registerModal('forms-element', function (api) {
        var item = Object.assign(blankElement('text'), clone(api.opts.item) || {});
        if (!TYPE_SET[item.type]) item.type = 'text';
        var body = api.body;
        body.classList.add('ad-form-element-modal');
        var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
        body.appendChild(error);

        var type = make('select', { class: 'ad-form-input', 'data-forms-field': 'type', 'aria-label': t('formsType') });
        allowed.forEach(function (choice) {
          type.appendChild(make('option', { value: choice.type, text: t(choice.label), selected: choice.type === item.type }));
        });
        body.appendChild(fieldRow(t('formsType'), type));

        var label = textInput('label', item.label || '', t('formsLabel'));
        body.appendChild(fieldRow(t('formsLabel'), label));
        var name = textInput('name', item.name || '', t('formsFieldName'));
        body.appendChild(fieldRow(t('formsFieldName'), name));
        var placeholder = textInput('placeholder', item.placeholder || '', t('formsPlaceholder'));
        var placeholderRow = fieldRow(t('formsPlaceholder'), placeholder);
        body.appendChild(placeholderRow);

        var help = textInput('help', item.help || '', t('formsHelp'));
        var helpRow = fieldRow(t('formsHelp'), help);
        body.appendChild(helpRow);

        var value = textInput('value', item.value || '', t('formsDefaultValue'));
        var valueRow = fieldRow(t('formsDefaultValue'), value);
        body.appendChild(valueRow);

        var auto = make('select', { class: 'ad-form-input', 'data-forms-field': 'autocomplete', 'aria-label': t('formsAutocomplete') });
        AUTOCOMPLETE.forEach(function (choice) {
          auto.appendChild(make('option', {
            value: choice.value, text: t(choice.label), selected: choice.value === (item.autocomplete || '')
          }));
        });
        var autoRow = fieldRow(t('formsAutocomplete'), auto);
        body.appendChild(autoRow);

        var required = make('input', { type: 'checkbox', 'data-forms-field': 'required', checked: !!item.required, 'aria-label': t('formsRequired') });
        var requiredRow = make('label', { class: 'aurora-field-check' }, [required, make('span', { text: t('formsRequired') })]);
        body.appendChild(requiredRow);

        var options = make('textarea', { class: 'ad-form-input', rows: '4', 'data-forms-field': 'options', 'aria-label': t('formsOptions') });
        options.value = (item.options || []).join('\n');
        var optionsRow = fieldRow(t('formsOptions'), options);
        optionsRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsOptionsHint') }));
        body.appendChild(optionsRow);

        var rows = textInput('rows', item.rows || '', t('formsRows'), { type: 'number', min: '1', max: '50', step: '1' });
        var rowsRow = fieldRow(t('formsRows'), rows);
        body.appendChild(rowsRow);

        var range = make('div', { class: 'ad-form-grid3' }, [
          textInput('min', item.min || '', t('formsMin'), { type: 'number', inputmode: 'decimal' }),
          textInput('max', item.max || '', t('formsMax'), { type: 'number', inputmode: 'decimal' }),
          textInput('step', item.step || '', t('formsStep'), { type: 'number', inputmode: 'decimal' })
        ]);
        var rangeRow = fieldRow(t('formsMin') + ' / ' + t('formsMax') + ' / ' + t('formsStep'), range);
        body.appendChild(rangeRow);

        var pattern = textInput('pattern', item.pattern || '', t('formsPattern'));
        var patternRow = fieldRow(t('formsPattern'), pattern);
        patternRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsPatternHint') }));
        body.appendChild(patternRow);

        var conditionField = textInput('showIf', item.showIf || '', t('formsConditionalField'));
        var conditionValue = textInput('showIfValue', item.showIfValue || '', t('formsConditionalValue'));
        var condition = make('div', { class: 'ad-form-grid2' }, [conditionField, conditionValue]);
        var conditionRow = fieldRow(t('formsConditional'), condition);
        conditionRow.appendChild(make('div', { class: 'aurora-hint', text: t('formsConditionalAlways') }));
        body.appendChild(conditionRow);

        function sync() {
          var kind = type.value;
          var isField = kind !== 'submit';
          placeholderRow.hidden = !isField;
          helpRow.hidden = !isField;
          valueRow.hidden = !isField;
          autoRow.hidden = !isField;
          requiredRow.hidden = !isField;
          rowsRow.hidden = kind !== 'textarea';
          optionsRow.hidden = !(kind === 'select' || kind === 'radio');
          rangeRow.hidden = !RANGE_TYPES[kind];
          patternRow.hidden = !LENGTH_TYPES[kind];
          conditionRow.hidden = !isField;
        }
        type.addEventListener('change', sync);
        sync();

        var save = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'save-element', text: t('formsSave') });
        var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
        var foot = make('div', { class: 'ad-form-modal-foot' }, [cancel, save]);
        api.foot.appendChild(foot);
        cancel.addEventListener('click', api.close);
        save.addEventListener('click', function () {
          var next = {
            type: type.value,
            label: cleanText(label.value),
            name: cleanText(name.value),
            placeholder: cleanText(placeholder.value),
            help: cleanText(help.value),
            value: value.value,
            required: !!required.checked,
            options: options.value.split(/\r?\n/).map(cleanText).filter(Boolean),
            autocomplete: auto.value,
            min: range.querySelector('[data-forms-field="min"]').value,
            max: range.querySelector('[data-forms-field="max"]').value,
            step: range.querySelector('[data-forms-field="step"]').value,
            pattern: pattern.value,
            rows: rows.value,
            showIf: cleanText(conditionField.value),
            showIfValue: conditionValue.value
          };
          if (!next.label) { error.textContent = t('formsInvalidLabel'); error.hidden = false; label.focus(); return; }
          if (next.type !== 'submit' && !next.name) next.name = slug(next.label, 'field');
          if (next.type !== 'submit' && !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(next.name || '')) {
            error.textContent = t('formsInvalidName'); error.hidden = false; name.focus(); return;
          }
          if (next.showIf && !/^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/.test(next.showIf)) {
            error.textContent = t('formsConditionalInvalid'); error.hidden = false; conditionField.focus(); return;
          }
          if ((next.type === 'select' || next.type === 'radio') && !next.options.length) {
            error.textContent = t('formsInvalidOptions'); error.hidden = false; options.focus(); return;
          }
          api.setResult(next);
          api.close();
        });
        setTimeout(function () { label.focus(); }, 0);
      });

      function builderConfig(source) {
        if (source) return readForm(source);
        var cfg = defaultConfig(settings.defaultAction);
        cfg.privacy = settings.privacy === 'strict' ? 'strict' : 'standard';
        return cfg;
      }

      function draftKey() {
        return 'aurora-forms-draft:' + ((ed.options && ed.options.id) || ed.root.id || 'default');
      }

      function loadDraft() {
        if (!settings.drafts) return null;
        try {
          var raw = window.localStorage.getItem(draftKey());
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          if (!parsed || !parsed.state || !Array.isArray(parsed.state.elements)) return null;
          return parsed;
        } catch (e) { return null; }
      }

      function saveDraft(state) {
        if (!settings.drafts) return;
        try {
          var meaningful = state.elements.length > 1 || state.action || state.name;
          if (!meaningful) { window.localStorage.removeItem(draftKey()); return; }
          window.localStorage.setItem(draftKey(), JSON.stringify({ saved: Date.now(), state: state }));
        } catch (e) { /* storage may be unavailable or full */ }
      }

      function clearDraft() {
        try { window.localStorage.removeItem(draftKey()); } catch (e) { /* nothing to clear */ }
      }

      function editForm(form) {
        if (!form || form.nodeName !== 'FORM' || !ed.editable.contains(form)) {
          ed.notify(t('formsNoForms'), 'error');
          return null;
        }
        ed.openModal('forms', { form: form });
        return form;
      }

      ed.registerModal('forms', function (api) {
        var original = api.opts.form || null;
        var state = builderConfig(original);
        var selected = 0;
        var body = api.body;
        body.classList.add('ad-form-builder');
        var error = make('div', { class: 'aurora-notice aurora-notice-error ad-form-error', role: 'alert', hidden: true });
        body.appendChild(error);

        var draft = original ? null : loadDraft();
        var draftDiscarded = false;
        if (draft) {
          var draftBox = make('div', { class: 'aurora-notice ad-form-draft', role: 'status' });
          draftBox.appendChild(make('strong', { text: t('formsDraft') }));
          draftBox.appendChild(make('div', { class: 'aurora-hint', text: t('formsDraftHint') }));
          var restore = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'restore-draft', text: t('formsRestoreDraft') });
          var discard = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'discard-draft', text: t('formsDiscardDraft') });
          draftBox.appendChild(make('div', { class: 'ad-form-draft-actions' }, [restore, discard]));
          body.appendChild(draftBox);
          discard.addEventListener('click', function () {
            draftDiscarded = true;
            clearDraft();
            body.removeChild(draftBox);
          });
          restore.addEventListener('click', function () {
            var checked = normaliseConfig(draft.state, settings.defaultAction, settings);
            if (!checked.ok) {
              error.textContent = t(checked.error, checked.vars); error.hidden = false; return;
            }
            state = checked.value;
            fillInputs();
            draw();
            body.removeChild(draftBox);
            ed.notify(t('formsDraftRestored'), 'ok');
          });
        }

        if (!original && settings.templates) {
          var templateSelect = make('select', { class: 'ad-form-input', 'data-forms-field': 'template', 'aria-label': t('formsStartFrom') });
          TEMPLATES.forEach(function (template) {
            templateSelect.appendChild(make('option', { value: template.id, text: t(template.label) }));
          });
          var apply = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'apply-template', text: t('formsApplyTemplate') });
          body.appendChild(make('div', { class: 'ad-form-template' }, [
            make('label', { text: t('formsStartFrom') }), templateSelect, apply
          ]));
          apply.addEventListener('click', function () {
            var chosen = null;
            TEMPLATES.some(function (template) { if (template.id === templateSelect.value) { chosen = template; return true; } return false; });
            if (!chosen) return;
            var elements = chosen.elements ? clone(chosen.elements) : defaultElements();
            var checked = normaliseConfig(Object.assign({}, captureState(), {
              submitLabel: chosen.submitLabel, elements: elements
            }), settings.defaultAction, settings);
            if (!checked.ok) { error.textContent = t(checked.error, checked.vars); error.hidden = false; return; }
            state = checked.value;
            fillInputs();
            draw();
          });
        }

        var action = textInput('action', state.action || '', t('formsAction'), { inputmode: 'url' });
        body.appendChild(fieldRow(t('formsAction'), action));
        body.appendChild(make('div', { class: 'aurora-hint', text: t('formsActionHint') }));

        var trust = make('div', { class: 'ad-form-trust' });
        var trustText = make('div', { class: 'aurora-hint' });
        var trustCheck = make('input', { type: 'checkbox', 'data-forms-field': 'trust' });
        var trustLabel = make('label', { class: 'aurora-field-check' }, [trustCheck, make('span', { text: t('formsTrustConfirm') })]);
        trust.appendChild(make('div', { class: 'ad-form-trust-title', text: t('formsTrustTitle') }));
        trust.appendChild(trustText);
        trust.appendChild(trustLabel);
        body.appendChild(trust);

        var method = make('select', { class: 'ad-form-input', 'data-forms-field': 'method', 'aria-label': t('formsMethod') }, [
          make('option', { value: 'post', text: t('formsMethodPost'), selected: state.method !== 'get' }),
          make('option', { value: 'get', text: t('formsMethodGet'), selected: state.method === 'get' })
        ]);
        body.appendChild(fieldRow(t('formsMethod'), method));

        var target = make('select', { class: 'ad-form-input', 'data-forms-field': 'target', 'aria-label': t('formsTarget') }, [
          make('option', { value: '_self', text: t('formsSameWindow'), selected: state.target !== '_blank' }),
          make('option', { value: '_blank', text: t('formsNewWindow'), selected: state.target === '_blank' })
        ]);
        body.appendChild(fieldRow(t('formsTarget'), target));

        var direction = make('select', { class: 'ad-form-input', 'data-forms-field': 'direction', 'aria-label': t('formsDirection') }, [
          make('option', { value: '', text: t('formsDirInherit'), selected: !state.dir }),
          make('option', { value: 'ltr', text: t('formsDirLtr'), selected: state.dir === 'ltr' }),
          make('option', { value: 'rtl', text: t('formsDirRtl'), selected: state.dir === 'rtl' })
        ]);
        body.appendChild(fieldRow(t('formsDirection'), direction));

        var privacy = make('select', { class: 'ad-form-input', 'data-forms-field': 'privacy', 'aria-label': t('formsPrivacy') }, [
          make('option', { value: 'standard', text: t('formsPrivacyStandard'), selected: state.privacy !== 'strict' }),
          make('option', { value: 'strict', text: t('formsPrivacyStrict'), selected: state.privacy === 'strict' })
        ]);
        body.appendChild(fieldRow(t('formsPrivacy'), privacy));
        body.appendChild(make('div', { class: 'aurora-hint', text: t('formsPrivacyHint') }));

        var formName = textInput('form-name', state.name || '', t('formsName'));
        body.appendChild(fieldRow(t('formsName'), formName));
        var submitLabel = textInput('submit-label', state.submitLabel || 'Send', t('formsSubmitLabel'));
        body.appendChild(fieldRow(t('formsSubmitLabel'), submitLabel));

        var list = make('div', { class: 'ad-form-elements', role: 'group', 'aria-label': t('formsElements') });
        body.appendChild(make('h4', { class: 'ad-form-elements-title', text: t('formsElements') }));
        body.appendChild(list);

        var addType = make('select', { class: 'ad-form-input', 'data-forms-field': 'add-type', 'aria-label': t('formsAddType') });
        allowed.forEach(function (choice) {
          addType.appendChild(make('option', { value: choice.type, text: t(choice.label) }));
        });
        var add = make('button', { type: 'button', class: 'aurora-btn', 'data-forms-action': 'add-element', text: t('formsAdd') });
        body.appendChild(make('div', { class: 'ad-form-add' }, [addType, add]));

        function updateTrust() {
          var info = actionInfo(action.value);
          trust.hidden = !action.value.trim();
          trustText.textContent = info.kind === 'external'
            ? t('formsTrustExternal', { host: info.host })
            : info.kind === 'internal' ? t('formsTrustInternal', { host: info.host }) : t('formsTrustEmpty');
          trustLabel.hidden = info.kind !== 'external';
          if (info.kind !== 'external') trustCheck.checked = false;
          trust.classList.toggle('is-external', info.kind === 'external');
        }
        action.addEventListener('input', updateTrust);
        updateTrust();
        if (original) {
          var originalInfo = actionInfo(state.action);
          trustCheck.checked = originalInfo.kind === 'external';
        }

        function fillInputs() {
          action.value = state.action || '';
          method.value = state.method === 'get' ? 'get' : 'post';
          target.value = state.target === '_blank' ? '_blank' : '_self';
          direction.value = state.dir || '';
          privacy.value = state.privacy === 'strict' ? 'strict' : 'standard';
          formName.value = state.name || '';
          submitLabel.value = state.submitLabel || 'Send';
          updateTrust();
        }

        function draw() {
          list.textContent = '';
          if (!state.elements.length) {
            list.appendChild(make('p', { class: 'aurora-hint', text: t('formsNoElements') }));
          }
          state.elements.forEach(function (item, index) {
            var row = make('div', { class: 'ad-form-element-row' + (index === selected ? ' is-selected' : '') });
            row.setAttribute('data-forms-element', String(index));
            var main = make('button', { type: 'button', class: 'ad-form-element-main' }, [
              make('span', { class: 'ad-form-element-type', text: typeLabel(item.type) }),
              make('span', { class: 'ad-form-element-label', text: item.label || '—' })
            ]);
            if (item.showIf) {
              main.appendChild(make('span', { class: 'ad-form-element-condition', text: t('formsConditionalField') + ': ' + item.showIf + ' = ' + item.showIfValue }));
            }
            main.addEventListener('click', function () { selected = index; draw(); });
            row.appendChild(main);
            var up = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '↑', title: t('formsMoveUp'), 'aria-label': t('formsMoveUp'), disabled: index === 0 });
            var down = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '↓', title: t('formsMoveDown'), 'aria-label': t('formsMoveDown'), disabled: index === state.elements.length - 1 });
            var edit = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '✎', title: t('formsEdit'), 'aria-label': t('formsEdit') });
            var dup = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '⧉', title: t('formsDuplicate'), 'aria-label': t('formsDuplicate') });
            var remove = make('button', { type: 'button', class: 'aurora-btn ad-form-icon', text: '×', title: t('formsRemove'), 'aria-label': t('formsRemove') });
            up.addEventListener('click', function () {
              var itemToMove = state.elements[index];
              state.elements[index] = state.elements[index - 1];
              state.elements[index - 1] = itemToMove;
              selected = index - 1; draw();
            });
            down.addEventListener('click', function () {
              var itemToMove = state.elements[index];
              state.elements[index] = state.elements[index + 1];
              state.elements[index + 1] = itemToMove;
              selected = index + 1; draw();
            });
            edit.addEventListener('click', function () {
              selected = index;
              openElement(item, function (next) { if (next) { state.elements[index] = next; draw(); } });
            });
            dup.addEventListener('click', function () {
              var copy = clone(item);
              copy.name = '';
              copy.label = copy.label + ' (copy)';
              state.elements.splice(index + 1, 0, copy);
              selected = index + 1; draw();
            });
            remove.addEventListener('click', function () {
              state.elements.splice(index, 1);
              if (selected >= state.elements.length) selected = Math.max(0, state.elements.length - 1);
              draw();
            });
            row.appendChild(make('span', { class: 'ad-form-row-actions' }, [up, down, edit, dup, remove]));
            list.appendChild(row);
          });
        }
        draw();

        add.addEventListener('click', function () {
          var item = blankElement(addType.value);
          item.label = addType.value === 'submit' ? t('formsSubmit') : typeLabel(addType.value);
          item.options = addType.value === 'select' || addType.value === 'radio' ? ['Option 1', 'Option 2'] : [];
          openElement(item, function (next) {
            if (!next) return;
            state.elements.push(next);
            selected = state.elements.length - 1;
            draw();
          });
        });

        function captureState() {
          state.action = action.value;
          state.method = method.value;
          state.target = target.value;
          state.dir = direction.value;
          state.privacy = privacy.value;
          state.name = formName.value;
          state.submitLabel = submitLabel.value;
          return state;
        }

        function collect() {
          captureState();
          var checked = normaliseConfig(state, settings.defaultAction, settings);
          if (!checked.ok) { error.textContent = t(checked.error, checked.vars); error.hidden = false; return null; }
          return checked.value;
        }

        function commit() {
          var value = collect();
          if (!value) return;
          var info = actionInfo(value.action);
          if (info.kind === 'external' && !trustCheck.checked) {
            error.textContent = t('formsTrustRequired'); error.hidden = false; trustCheck.focus(); return;
          }
          var html = renderForm(value);
          if (original) {
            var holder = document.createElement('div');
            AuroraDocs.setHTML(holder, html);
            var fresh = holder.firstChild;
            if (!fresh) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
            ed._pushHistory();
            original.parentNode.replaceChild(fresh, original);
            var nextForm = fresh.querySelector('form');
            applyConditions(nextForm);
            ed.afterEdit();
            ed.notify(t('formsUpdated'), 'ok');
            api.setResult(nextForm);
          } else {
            ed._restoreRange();
            var form = insertRendered(html);
            if (!form) { error.textContent = t('formsNoForms'); error.hidden = false; return; }
            clearDraft();
            ed.notify(t('formsInserted'), 'ok');
            api.setResult(form);
          }
          api.close();
        }

        if (!original) {
          api.opts.onClose = function (result) {
            if (!result && !draftDiscarded) { captureState(); saveDraft(state); }
          };
        }

        var insert = make('button', { type: 'button', class: 'aurora-primary', 'data-forms-action': 'insert-form', text: t(original ? 'formsUpdate' : 'formsInsert') });
        var cancel = make('button', { type: 'button', class: 'aurora-btn', text: t('formsCancel') });
        api.foot.appendChild(make('div', { class: 'ad-form-modal-foot' }, [cancel, insert]));
        cancel.addEventListener('click', api.close);
        insert.addEventListener('click', commit);
        setTimeout(function () { action.focus(); }, 0);
      });

      function forms() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('.ad-form-block > form.ad-form'));
      }

      // Insert one rendered form and return that form. Document order cannot identify it: a caret
      // above an existing form puts the new one first, so the previous "last form" was the old one.
      function insertRendered(html) {
        var before = forms();
        ed.insertHTML(html);
        var after = forms();
        var added = null;
        for (var i = 0; i < after.length; i++) {
          if (before.indexOf(after[i]) < 0) { added = after[i]; break; }
        }
        if (added) applyConditions(added);
        return added;
      }

      function applyAll() {
        forms().forEach(applyConditions);
      }

      function elementAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        if (!el || !el.closest) return null;
        var field = el.closest('.ad-form-field, .ad-form-actions');
        return field && ed.editable.contains(field) ? field : null;
      }

      function formAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        if (!el || !el.closest) return null;
        var form = el.closest('form.ad-form');
        return form && ed.editable.contains(form) ? form : null;
      }

      function renderField(value, form, except) {
        value = clone(value);
        var used = Object.create(null);
        if (form) {
          Array.prototype.forEach.call(form.querySelectorAll('[name]'), function (el) {
            if (el !== except && el.getAttribute('name')) used[el.getAttribute('name')] = true;
          });
        }
        value.name = validName(value.name) || uniqueName(slug(value.label, 'field'), used);
        var parent = form ? readForm(form) : defaultConfig('');
        var fake = {
          elements: [value], submitLabel: value.label, name: 'adfield' + Date.now().toString(36) + Math.floor(Math.random() * 1000),
          action: '', method: parent.method, target: parent.target, dir: parent.dir,
          autocomplete: parent.autocomplete, privacy: parent.privacy
        };
        var holder = document.createElement('div');
        AuroraDocs.setHTML(holder, renderForm(fake));
        return holder.querySelector('.ad-form-field, .ad-form-actions');
      }

      function replaceField(field, value) {
        if (!field || !value) return null;
        var form = field.closest('form.ad-form');
        if (!form) return null;
        var replacement = renderField(value, form, field);
        if (!replacement) return null;
        ed._pushHistory();
        field.parentNode.replaceChild(replacement, field);
        applyConditions(form);
        ed.afterEdit();
        return replacement;
      }

      function serialize(form) {
        var values = {};
        if (!form) return { action: '', method: 'post', target: '_self', dir: '', values: values };
        Array.prototype.forEach.call(form.elements, function (el) {
          if (!el.name || el.disabled) return;
          if (el.closest('[data-ad-show-if][hidden]')) return;
          if (el.type === 'submit' || el.type === 'button' || el.type === 'reset' || el.type === 'file') return;
          if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) return;
          var current = el.value;
          if (Object.prototype.hasOwnProperty.call(values, el.name)) {
            if (!Array.isArray(values[el.name])) values[el.name] = [values[el.name]];
            values[el.name].push(current);
          } else {
            values[el.name] = current;
          }
        });
        return {
          action: form.getAttribute('action') || '',
          method: (form.getAttribute('method') || 'post').toLowerCase() === 'get' ? 'get' : 'post',
          target: form.getAttribute('target') === '_blank' ? '_blank' : '_self',
          dir: form.getAttribute('dir') || '',
          values: values
        };
      }

      function clearFieldState(control) {
        if (!control || !control.setCustomValidity) return;
        control.setCustomValidity('');
        control.removeAttribute('aria-invalid');
      }

      function validate(form, options) {
        options = options || {};
        var errors = [];
        if (!form || form.nodeName !== 'FORM') return { valid: true, errors: errors };
        Array.prototype.forEach.call(form.elements, function (el) {
          if (el.setCustomValidity) el.setCustomValidity('');
        });
        Array.prototype.forEach.call(form.querySelectorAll('.ad-form-field'), function (field) {
          if (field.hidden) return;
          var control = field.querySelector('input,select,textarea');
          if (!control || control.disabled || control.type === 'hidden' || !control.willValidate) return;
          if (!control.checkValidity()) {
            var label = fieldLabel(field) || control.name || t('formsFieldName');
            var message = validityMessage(control, label, t);
            control.setCustomValidity(message);
            control.setAttribute('aria-invalid', 'true');
            errors.push({ name: control.name, label: label, message: message, control: control, field: field });
          } else {
            control.removeAttribute('aria-invalid');
          }
        });
        if (errors.length) {
          if (options.summary !== false) {
            ed.notify(t('formsErrorSummary') + ' ' + errors[0].message, 'error');
          }
          if (options.focus !== false) {
            try { errors[0].control.focus({ preventScroll: false }); }
            catch (e) { errors[0].control.focus(); }
          }
        }
        return { valid: !errors.length, errors: errors };
      }

      function submitForm(form) {
        if (!form || form.nodeName !== 'FORM') return { ok: false, errors: [] };
        var checked = validate(form);
        if (!checked.valid) return { ok: false, errors: checked.errors };
        var payload = serialize(form);
        ed.emit('formsubmit', payload);
        return { ok: true, payload: payload };
      }

      ed.addContextMenuHook(function (target) {
        var form = formAt(target);
        if (!form) return [];
        var field = elementAt(target);
        var items = [{ title: 'formsTools' }, { label: t('formsEditForm'), run: function () { editForm(form); } }];
        if (field) {
          items.push({ label: t('formsEditElement'), run: function () {
            var value = readElement(field);
            if (!value) return;
            openElement(value, function (next) { if (next) replaceField(field, next); });
          } });
          items.push({ label: t('formsDuplicate'), run: function () {
            var copy = field.cloneNode(true);
            if (copy.classList.contains('ad-form-actions')) {
              field.parentNode.insertBefore(copy, field.nextSibling);
            } else {
              var suffix = '_copy' + (Math.floor(Math.random() * 9000) + 1000);
              Array.prototype.forEach.call(copy.querySelectorAll('[name]'), function (el) { el.setAttribute('name', el.getAttribute('name') + suffix); });
              Array.prototype.forEach.call(copy.querySelectorAll('[id]'), function (el) { el.setAttribute('id', el.getAttribute('id') + suffix); });
              Array.prototype.forEach.call(copy.querySelectorAll('label[for]'), function (el) { el.setAttribute('for', el.getAttribute('for') + suffix); });
              field.parentNode.insertBefore(copy, field.nextSibling);
            }
            applyConditions(form);
            ed.afterEdit();
          } });
          items.push({ label: t('formsAddAfter'), run: function () {
            var item = blankElement('text');
            openElement(item, function (value) {
              if (!value) return;
              var next = renderField(value, form, null);
              if (!next) return;
              ed._pushHistory();
              field.parentNode.insertBefore(next, field.nextSibling);
              applyConditions(form);
              ed.afterEdit();
            });
          } });
          items.push({ label: t('formsRemove'), run: function () {
            ed._pushHistory();
            field.parentNode.removeChild(field);
            applyConditions(form);
            ed.afterEdit();
          } });
        }
        return items;
      });

      ed.addCommand({
        name: 'forms',
        group: 'insert',
        label: 'forms',
        icon: 'forms',
        run: function () { ed.openModal('forms'); }
      });

      submitHandler = function (event) {
        var form = event.target && event.target.closest ? event.target.closest('form.ad-form') : null;
        if (!form || !ed.editable.contains(form)) return;
        event.preventDefault();
        if (settings.submit === 'event') {
          var result = submitForm(form);
          if (result.ok) ed.notify(t('formsSubmitEvent'), 'ok');
          return;
        }
        if (validate(form).valid) ed.notify(t('formsSubmitBlocked'), 'error');
      };
      inputHandler = function (event) {
        var target = event.target;
        var form = target && target.closest ? target.closest('form.ad-form') : null;
        if (form && ed.editable.contains(form)) {
          applyConditions(form);
          clearFieldState(target);
        }
      };
      ed.root.addEventListener('submit', submitHandler, true);
      ed.root.addEventListener('input', inputHandler, true);
      ed.root.addEventListener('change', inputHandler, true);
      // A saved document arrives with the initial content (before init ends) or later through
      // setHTML()/insertHTML(), both of which emit change. Apply the saved conditions then too, so
      // a reader sees the fields their controlling values select without touching the controls.
      ed.on('ready', applyAll);
      ed.on('change', applyAll);
      applyAll();

      function release() {
        if (submitHandler) ed.root.removeEventListener('submit', submitHandler, true);
        if (inputHandler) {
          ed.root.removeEventListener('input', inputHandler, true);
          ed.root.removeEventListener('change', inputHandler, true);
        }
        ed.off('ready', applyAll);
        ed.off('change', applyAll);
        submitHandler = null;
        inputHandler = null;
      }
      ed.on('plugin-inactive', function (event) { if (event && event.name === 'forms') release(); });
      ed.on('destroy', release);

      function insertForm(input) {
        var config = Object.assign({ privacy: settings.privacy }, input || {});
        var checked = normaliseConfig(config, settings.defaultAction, settings);
        if (!checked.ok) { ed.notify(t(checked.error, checked.vars), 'error'); return null; }
        return insertRendered(renderForm(checked.value));
      }

      return {
        openBuilder: function (form) { return form ? editForm(form) : ed.openModal('forms'); },
        insertForm: insertForm,
        editForm: editForm,
        elementAt: elementAt,
        readForm: readForm,
        forms: forms,
        actionInfo: actionInfo,
        validate: validate,
        serialize: serialize,
        submit: submitForm,
        applyConditions: applyConditions
      };
    },

    destroy: function () { /* instance listeners are removed through ed.on('destroy') */ }
  });
})(window.AuroraDocs);

