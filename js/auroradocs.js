/*!
 * AuroraDocs 1.0.3 — plain JavaScript WYSIWYG editor, MIT licensed (see LICENSE).
 * No document.execCommand(): every edit is a DOM/Range operation. This file holds the
 * class and lifecycle; the other core files are listed in build-core.js.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.3';
  var instanceCounter = 0;
  var pluginRegistry = Object.create(null);
  // Icon markup by source. Only successful fetches are cached, so a failure can be retried.
  var iconCache = Object.create(null);
  // One request per source, shared by every editor and every call while it is in flight.
  var iconFetches = Object.create(null);
  // When a source failed, so a burst of renders does not hammer a missing file.
  var iconMisses = Object.create(null);
  var ICON_RETRY_MS = 30000;

  /**
   * Where the editor's own files came from. A default iconPath resolves against this, not the page:
   * dist/ and icons/ ship side by side, so a page that loads the editor from a CDN or node_modules
   * still finds its artwork. An explicit iconPath stays page-relative, as documented.
   */
  var SCRIPT_ROOT = null;
  function scriptRoot() {
    if (SCRIPT_ROOT !== null) return SCRIPT_ROOT;
    var base = '';
    if (typeof document !== 'undefined') {
      var el = document.currentScript;
      if (!el || !el.src) {
        // A module script has no currentScript, so look for the editor's own tag instead.
        var scripts = document.getElementsByTagName('script');
        for (var i = scripts.length - 1; i >= 0; i--) {
          if (/\/auroradocs[^/]*\.js(?:\?|#|$)/i.test(scripts[i].src || '')) { el = scripts[i]; break; }
        }
      }
      if (el && el.src) {
        // dist/ and js/ hold the editor; icons/ sits one level up, beside them.
        base = el.src.replace(/[?#].*$/, '').replace(/\/(?:dist|js)\/[^/]*$/, '/').replace(/\/[^/]*$/, '/');
      }
    }
    SCRIPT_ROOT = base;
    return base;
  }

  // Icons/sprite.svg is one transport for the whole set: fetched once, parsed into name -> markup.
  var spriteSymbols = Object.create(null);   // url -> { name: '<svg …>' } on success
  var spriteFetches = Object.create(null);   // url -> Promise while a request is in flight
  var spriteMisses = Object.create(null);    // url -> time of the last failure

  function parseSprite(text) {
    var out = Object.create(null);
    if (typeof DOMParser === 'undefined' || !text) return out;
    // Through the editor's HTML policy: parsing a plain string here is a Trusted Types violation,
    // and the sprite arrives from the network like any other HTML-ish input.
    var doc = new DOMParser().parseFromString(AuroraDocs.html(text), 'image/svg+xml');
    if (!doc || doc.getElementsByTagName('parsererror').length) return out;
    var symbols = doc.getElementsByTagName('symbol');
    for (var i = 0; i < symbols.length; i++) {
      var id = (symbols[i].getAttribute('id') || '').replace(/^ad-/, '');
      if (!id) continue;
      // Carry the symbol's root presentation attributes (fill, stroke, stroke-width …) onto the
      // inline <svg>. Stroke-only icons put fill="none" stroke="currentColor" on their root,
      // so omitting them makes every line a zero-area filled shape: a blank toolbar icon.
      var rootAttrs = ['xmlns="http://www.w3.org/2000/svg"', 'viewBox="'
        + (symbols[i].getAttribute('viewBox') || '0 0 24 24') + '"', 'aria-hidden="true"'];
      for (var a = 0; a < symbols[i].attributes.length; a++) {
        var attr = symbols[i].attributes[a];
        if (/^(?:id|viewBox|xmlns|aria-hidden|focusable)$/i.test(attr.name)) continue;
        rootAttrs.push(attr.name + '="' + String(attr.value).replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;').replace(/</g, '&lt;') + '"');
      }
      out[id] = '<svg ' + rootAttrs.join(' ') + '>' + symbols[i].innerHTML + '</svg>';
    }
    return out;
  }

  /** One request per sprite, shared by every editor and every icon that wants it. */
  function loadSprite(url) {
    if (spriteSymbols[url] !== undefined) return Promise.resolve(spriteSymbols[url]);
    if (spriteFetches[url]) return spriteFetches[url];
    if (spriteMisses[url] && Date.now() - spriteMisses[url] < ICON_RETRY_MS) return Promise.resolve(null);
    var job = fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      var symbols = parseSprite(text);
      if (!Object.keys(symbols).length) throw new Error('no symbols');
      spriteSymbols[url] = symbols;
      delete spriteMisses[url];
      return symbols;
    }).catch(function () {
      // A failed sprite is retried after the cooldown; until then the per-file path serves icons.
      spriteMisses[url] = Date.now();
      return null;
    }).then(function (result) {
      delete spriteFetches[url];
      return result;
    });
    spriteFetches[url] = job;
    return job;
  }

  // Icons are external SVG files (icons/<name>.svg). Override any of them with
  // options.icons = { bold: 'my/bold.svg' } or options.icons = { bold: '<svg ...>' }.
  var ICON_NAMES = [
    'bold', 'italic', 'underline', 'strike', 'clear', 'font', 'font-size', 'fore-color',
    'back-color', 'block-type', 'align-left', 'align-center', 'align-right', 'ul', 'ol', 'indent',
    'outdent', 'table',
    // One icon per contextual table action, so the Table ribbon is readable at a glance.
    'table-row-above', 'table-row-below', 'table-col-left', 'table-col-right',
    'table-row-delete', 'table-col-delete', 'table-merge-right', 'table-merge-down',
    'table-merge', 'table-split', 'table-header', 'table-caption', 'table-scope', 'table-delete',
    'image', 'link', 'unlink', 'video', 'audio', 'code', 'save',
    'undo', 'redo', 'find', 'help', 'about', 'mention', 'class', 'word-count', 'paste',
    'file-manager', 'color-picker', 'justify', 'fullscreen',
    'sub', 'sup', 'hr', 'code-block', 'quote', 'print', 'read-only', 'emoji', 'search', 'blocks',
    // Plugin toolbar icons. Each was shipped in icons/ but never requested, so its button showed text.
    'a11y', 'dir-auto', 'dir-clear', 'dir-ltr', 'dir-rtl', 'footnote', 'linkcheck', 'templates', 'map',
    // Plugin icons added with the toolbar cleanup, one per plugin command.
    'snippets', 'toc', 'checklist', 'revisions', 'comment', 'comment-list', 'markdown', 'spellcheck',
    'google-fonts', 'seo', 'cell-style', 'track', 'theme-select', 'forms'
  ];

  // Contextual table action icons: a full build fetches them the first time a table command is
  // drawn (see _ensureTableIcons), not at startup. The lite build has no table editor.
  var TABLE_ICON_PREFIX = 'table-';

  // Built-in English strings. lang/<code>.json files override these. Keeping the
  // English set inline means the editor still works when lang files can't be fetched.
  var DEFAULT_STRINGS = {
    // Keys below were previously only in lang/en.json, which English never loaded.
    characters: 'Characters', searchTitle: 'Find and replace',
    altPromptLabel: 'Describe this image', altPromptSave: 'Save description', altPromptDecorative: 'Decorative',
    altPromptTitle: 'Image needs alt text', altPromptOn: 'Alt-text prompts',
    altPromptHint: 'Say what the image shows, or mark it decorative if it adds nothing.',
    imageResize: 'Resize and rotate', imageResizeHandle: 'Resize image', imageRotateHandle: 'Rotate image', resizeColumn: 'Resize column',
    imageResizeOn: 'Image resize is on', imageResizeOff: 'Image resize is off',
    imageSlotsLabel: 'Choose image', imageSlotsTitle: 'Image slots', imageSlotsOn: 'Image slots',
    imageSlotsHint: 'Click a marked image to choose a different picture.',
    imageSlotsBadFile: 'That file cannot be used as an image.',
    editLink: 'Edit link', selectedWords: 'Selected', selected: 'Selected', words: 'Words', next: 'Next', prev: 'Previous', replace: 'Replace', replaceAll: 'All', searchClose: 'Close search', findPlaceholder: 'Find…', replacePlaceholder: 'Replace…', matchCase: 'Match case', matches: '{n} matches', noMatches: 'No matches', find: 'Find', preloadNone: 'None', preloadMetadata: 'Metadata only', preloadAuto: 'Automatic',
    wholeWord: 'Whole word', regex: 'Regex', selectionOnly: 'Selection only',
    invalidRegex: 'Invalid regular expression', regexTooLong: 'Regular expression is too long',
    searchTooLarge: 'Document is too large for a regular expression',
    matchesCapped: 'First {n} matches shown', regexTooSlow: 'Regular expression took too long and was stopped',
    regexUnsafe: 'Regular expression is too complex and was stopped',
    textCase: 'Text case', textCaseUpper: 'UPPERCASE', textCaseLower: 'lowercase', textCaseTitle: 'Title Case', textCaseSentence: 'Sentence case',
    spacing: 'Spacing', lineHeight: 'Line height', letterSpacing: 'Letter spacing', wordSpacing: 'Word spacing',
    spaceBefore: 'Space before', spaceAfter: 'Space after', firstLineIndent: 'First-line indent', spacingInvalid: 'Enter a valid spacing value.',
    listStyle: 'List style', listStyleNone: 'Place the caret in a list first.', listStart: 'Start number', listNumbering: 'Numbering',
    listDecimal: '1, 2, 3', listLowerAlpha: 'a, b, c', listUpperAlpha: 'A, B, C', listLowerRoman: 'i, ii, iii', listUpperRoman: 'I, II, III',
    listBullet: 'Bullet style', listDisc: 'Disc', listCircle: 'Circle', listSquare: 'Square', listNone: 'None', continueNumbering: 'Continue numbering',
    dateTime: 'Date and time', dateOnly: 'Date', timeOnly: 'Time', dateTimeBoth: 'Date and time', dateTimeInvalid: 'Enter a valid date or time.',
    sortAscending: 'Sort ascending', sortDescending: 'Sort descending', tableSortMerged: 'Tables with merged cells cannot be sorted.',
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
    toastLoading: 'Working…', toastSuccess: 'Done.', toastError: 'Something went wrong.',
    toastRetry: 'Retry', toastUndo: 'Undo', toastCount: '{count} times',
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
    unavailableLinks: 'Not available in this document',
    specialChars: 'Special characters',
    emoji: 'Emoji',
    emojiSearch: 'Search emoji and symbols',
    emojiSearchPlaceholder: 'Type to search…',
    emojiRecent: 'Recently used',
    emojiClear: 'Clear',
    emojiNoResults: 'No matches',
    matchOne: '{n} match',
    emojiAll: 'All', emojiFaces: 'Faces', emojiHands: 'Hands', emojiNature: 'Nature',
    emojiFood: 'Food', emojiObjects: 'Objects', emojiSymbols: 'Symbols',
    emojiCategories: 'Categories', emojiRemoved: '{name} removed', emojiCleared: 'Recent characters cleared',
    emojiTone: 'Skin tone',
    emojiToneDefault: 'Default',
    emojiToneLight: 'Light',
    emojiToneMediumLight: 'Medium-light',
    emojiToneMedium: 'Medium',
    emojiToneMediumDark: 'Medium-dark',
    emojiToneDark: 'Dark',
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
    direction: null,            // null follows lang (rtl for ar, he, fa, ur, ...); or 'ltr' | 'rtl' | 'auto'
    strings: null,              // inline string overrides {key: text}
    theme: 'light',             // 'light' | 'dark' | 'hc' (high contrast) | 'custom' | 'auto' (follows data-theme on <body>, or the system colour scheme when absent)
    styles: null,              // CSS variables for the custom theme, e.g. {'--aurora-accent': '#0a0'}
    placement: 'top',           // toolbar: 'top' | 'bottom' | 'left' | 'right'
    autoHideToolbar: false,     // hide the toolbar until the editor is focused or hovered; a pin button keeps it open
    sideToolbar: 'expanded',    // left or right toolbar only: 'expanded' shows every button beside the text; 'collapsed' shows a narrow rail with a Tools button that opens the full toolbar as a panel over the page
    ribbon: false,             // true, or {tabs, quickAccess, minimized}: Office-style tabbed toolbar. Requires placement: 'top'; takes precedence over toolbarMenus and toolbarStyle.
    toolbar: null,              // null: every command in its built-in order. An array of command names, with nested arrays as groups: [['save'], ['bold', 'italic']] separates the groups with a divider.
    toolbarMenus: false,        // group related commands under dropdowns: Insert, Review, View, More. Off: a flat bar of every command. Ignored when toolbar is an array.
    toolbarOverflow: 'auto',    // 'auto' folds trailing flat-bar commands into a More menu when the bar would wrap too far; 'wrap' never folds.
    selectionToolbar: true,     // a small floating format bar above a text selection, on a touch or a fine pointer
    contextualTools: true,      // a small table/link bar above the caret while it is inside one
    persistUI: false,           // remember the active ribbon tab, minimized state, pinned toolbar and toolbar layout per editor id
    charStoragePrefix: 'auroradocs', // prefix for the emoji skin-tone and recent-character storage keys; '' or false keeps them in memory only
    mobileToolbar: 'top',       // 'top' | 'bottom' | 'auto': on phones, auto moves the toolbar below the text
    touchSelection: true,       // on a coarse pointer, a floating Format action above a selection opens the context menu as a bottom sheet
    toasts: false,              // true, or { position: 'bottom-right', max: 4, timeOut: 4000 }: notify() messages appear as corner toasts (the Toastr style) instead of the status bar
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
    // The generated sprite is one request for the whole set; false asks for one file per icon, and a
    // URL points somewhere else. A sprite missing icons falls back to their own files.
    iconSprite: null,
    // ready() waits at most this long for the first bar's icons, then fills them in when they land.
    iconPreloadMs: 2000,
    // Warm the icons of commands the current bar does not draw, when the page is idle.
    iconPrefetch: true,
    iconPrefetchMax: 24,
    placeholder: '',
    label: null,               // accessible name for this editor's group; defaults to the container's aria-label/aria-labelledby
    initOnVisible: false,      // create(): build this editor when it first scrolls into view instead of immediately
    minHeight: '200px',
    maxHeight: null,           // set to scroll the editing area, e.g. '60vh'
    initialContent: null,      // overrides the container's HTML
    markup: 'html',             // 'html' (rich HTML), 'plain' (text only: formatting commands are off and the output is one <p> per line) or 'email' (newsletter HTML: inline styles only, no picture, video, audio or iframe; a removed player becomes a link to its URL, or its poster image linked there). Change at run time with setMarkup().
    sanitize: {},              // overrides for the sanitiser whitelist (see aurora-sanitize.js)
    warnSanitizeLoss: false,   // opt-in: report content the sanitiser drops on load, save and sanitize()
    codeView: { codeMirror: false, codeMirrorSrc: null, codeMirrorCss: null, mode: 'htmlmixed' },
    // submitBy: 'ajax' posts to url with fetch; 'button' fills field and submits the enclosing form instead.
    save: { url: null, method: 'POST', field: 'content', markupField: null, data: null, dataField: 'data', submitBy: 'ajax', onSave: null, headers: null, etag: null, onConflict: null, ifNoneMatch: null, conflict: null, conflictUrl: null, crossTab: false, signal: null },
    autosave: null,            // null: off. { interval: ms } saves changed content every interval
    print: null,               // null: browser defaults. { pageSize, margin, header, footer, pageNumbers, pageNumberFormat, pageNumberStart, firstPage, evenPage, author, title } for print and print preview
    title: null,               // document title used by print headers/bookmarks; falls back to options.id
    drafts: null,              // null: off. true or { storage: 'local'|'session', key, interval, restore: 'prompt'|'auto'|false } keeps a local copy so a reload can recover unsaved work
    dialog: {                   // dialog animation: fade | zoom | slide-up | slide-down | slide-left | slide-right | flip | drop | none
      engine: 'auto',          // 'auto' (AuroraBox when it is loaded), 'aurorabox' or 'native'
      formStyles: 'host',      // 'host': the page's form CSS styles dialog fields; 'editor': keep the editor's own skin
      openTransition: 'fade-zoom',
      closeTransition: 'fade-zoom',
      duration: 180            // ms for the open animation; the close uses the same value
    },
    fileManager: { url: null, options: {} },  // AuroraFM: endpoint and options passed through to it
    // Built-in text and image tools. Every editor gets them; each can be turned off here.
    search: { enabled: true },                          // find and replace: Mod+F and Mod+H
    smartTypography: false,                             // opt-in curly quotes, dashes and ellipsis while typing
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
    fullscreen: true, print: true, readOnly: true, emoji: true, search: true,
    textCase: true, spacing: true, listStyle: true, dateTime: true,
    tableSortAsc: true, tableSortDesc: true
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

  // Interface languages written right to left. A base tag such as ar-EG or he-IL matches too.
  var RTL_LANGS = { ar: 1, he: 1, fa: 1, ur: 1, yi: 1, ps: 1, sd: 1, ug: 1, dv: 1, ckb: 1, ks: 1 };

  /** 'rtl' for a right-to-left interface language, otherwise 'ltr'. */
  function languageDirection(lang) {
    var base = String(lang == null ? '' : lang).toLowerCase().replace(/_/g, '-').split('-')[0];
    return RTL_LANGS[base] ? 'rtl' : 'ltr';
  }

  /** An explicit direction option, or null when the host lets the language decide. */
  function optionDirection(value) {
    var v = value === null || value === undefined ? '' : String(value).toLowerCase().trim();
    return v === 'ltr' || v === 'rtl' || v === 'auto' ? v : null;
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
    'font-style', 'text-decoration', 'text-align', 'line-height', 'letter-spacing', 'word-spacing',
    'text-indent', 'width', 'height', 'max-width',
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
    this._saveETag = (this.options.save && this.options.save.etag) || null;
    // Saves are single-flight per editor: a second save of the same HTML joins the first, and a
    // save of newer HTML waits for it so responses cannot arrive out of order and rewind the ETag.
    this._saveInFlight = null;
    this._saveTail = Promise.resolve();
    this._saveControllers = [];
    this._saveConflictPanel = null;
    this._saveChannel = null;
    this._sourceAdapter = null;
    this._dirtyTimer = null;
    registerEditor(this);
  }

  AuroraDocs.VERSION = VERSION;
  AuroraDocs.DEFAULT_OPTIONS = DEFAULT_OPTIONS;
  // icons/inline.js, if the page loaded one: it may have assigned this after loading (the map is
  // self-registering) or queued it on the global before the core (adopted here).
  AuroraDocs.inlineIcons = (global && global.__auroraInlineIcons) || AuroraDocs.inlineIcons || null;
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

  /** The custom theme variables that also style corner toast cards on <body>. */
  function toastStyleVars(styles) {
    var vars = {};
    if (!styles || typeof styles !== 'object') return vars;
    var toastPrefix = '--aurora-' + 'toast-';
    Object.keys(styles).forEach(function (k) {
      if (k === '--aurora-font' || k.indexOf(toastPrefix) === 0) vars[k] = String(styles[k]);
    });
    return vars;
  }

  /** Normalises a theme name. Unknown values fall back to light. */
  function normalizeTheme(value) {
    var v = value === null || value === undefined ? '' : String(value).trim().toLowerCase();
    if (v === 'dark' || v === 'dk') return 'dark';
    if (v === 'hc' || v === 'high-contrast') return 'hc';
    if (v === 'custom') return 'custom';
    return 'light';                 // '', 'light' and anything unknown
  }

  /** The page theme from data-theme on <body>; without it, the system colour scheme decides. */
  AuroraDocs.pageTheme = function () {
    var b = global.document && global.document.body;
    var attr = b ? b.getAttribute('data-theme') : '';
    if (attr !== null && attr !== undefined && String(attr).trim() !== '') return normalizePageAttr(attr);
    return global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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
      self._initSaveChannel();
      self._registerCoreCommands();
      if (typeof self._registerExtraCommands === 'function') self._registerExtraCommands();
      if (typeof self._registerTableCommands === 'function') self._registerTableCommands();
      if (typeof self._loadPersistedUI === 'function') self._loadPersistedUI();
      if (typeof self._startAutosave === 'function') self._startAutosave();
      if (typeof self._startDrafts === 'function') self._startDrafts();
      self._bindEvents();
      // Fetch the icons this bar will draw, then render once with them in place. Later renders
      // (a contextual tab, a plugin command) fetch only their own missing icons and patch those
      // controls in place, so the bar is never rebuilt just because an icon arrived.
      return self._preloadToolbarIcons().then(function () {
        if (self._destroyed) return self;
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
        // The last render can have marked icons from plugin commands. Wait for them briefly, then
        // hand the editor over: a slow icon must not delay the first edit.
        return self._withIconDeadline(
          self._hydrateIcons([self.toolbar, self._contextBar, self._selectionBar])
        ).then(function () {
          if (self._destroyed) return self;
          self._ready = true;
          if (self.options.locked) self.setLocked(true);   // a locked editor starts locked, before onReady
          self.emit('ready', self);
          if (typeof self.options.onReady === 'function') self.options.onReady.call(self, self);
          // A slow or timed-out load still fills the bar in when it lands, and the icons a bar does
          // not draw yet are warmed when the page is idle.
          self._hydrateIcons([self.toolbar, self._contextBar, self._selectionBar]).catch(function () {});
          if (typeof self._prefetchIconsIdle === 'function') self._prefetchIconsIdle();
          return self;
        });
      });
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
    if (this._pageThemeMedia) {
      var media = this._pageThemeMedia;
      this._pageThemeMedia = null;
      if (media.mq.removeEventListener) media.mq.removeEventListener('change', media.fn);
      else if (media.mq.removeListener) media.mq.removeListener(media.fn);
    }
    // The resize listener is on window and the notice/history timers outlive the root element,
    // so both have to be released here or a destroyed editor keeps running in the page.
    if (this._resizeHandler) { window.removeEventListener('resize', this._resizeHandler); this._resizeHandler = null; }
    // Fullscreen (extras) locks the page and listens for a print: a destroyed editor must leave
    // neither behind.
    if (this._fsResize) {
      window.removeEventListener('resize', this._fsResize);
      if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._fsResize);
      this._fsResize = null;
    }
    if (this._fsKey) { document.removeEventListener('keydown', this._fsKey, true); this._fsKey = null; }
    if (this._onBeforePrint) {
      window.removeEventListener('beforeprint', this._onBeforePrint);
      window.removeEventListener('afterprint', this._onAfterPrint);
      this._onBeforePrint = null;
      this._onAfterPrint = null;
    }
    if (typeof this._lockPageScroll === 'function') this._lockPageScroll(false);
    if (this._iconRecovery) { this._iconRecovery(); this._iconRecovery = null; }
    // The prefetch waits for the first click or key press; a destroyed editor must not keep those
    // listeners on a root that outlives it.
    if (this._prefetchCleanup) { this._prefetchCleanup(); this._prefetchCleanup = null; }
    if (this._ribbonResizeObs) { this._ribbonResizeObs.disconnect(); this._ribbonResizeObs = null; }
    if (this._ribbonLayoutFrame) { cancelAnimationFrame(this._ribbonLayoutFrame); this._ribbonLayoutFrame = null; }
    clearTimeout(this._notifyTimer);
    clearTimeout(this._dirtyTimer);
    this._closeSaveConflict();
    this._saveControllers.forEach(function (controller) {
      try { controller.abort(); } catch (e) { /* already aborted */ }
    });
    this._saveControllers = [];
    if (this._saveChannel) {
      try { this._saveChannel.close(); } catch (e) { /* already closed */ }
      this._saveChannel = null;
    }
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
      AuroraDocs.setHTML(this.container, html);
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

  /** Gives a dialog, menu or popup mounted under <body> the editor's direction. */
  AuroraDocs.prototype._panelDirection = function (el) {
    if (!el || !el.setAttribute) return el;
    if (this._explicitDirection || this._direction === 'rtl' || this._direction === 'auto') {
      el.setAttribute('dir', this._direction);
    }
    return el;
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

  /** The URL one icon file is fetched from. */
  AuroraDocs.prototype._iconUrl = function (name) {
    var folder = this.options.iconPath || 'icons/';
    // The shipped default follows the editor's own folder. An explicit path is the host's, and
    // stays page-relative so moving the editor does not move the host's artwork.
    if (folder === DEFAULT_OPTIONS.iconPath) folder = scriptRoot() + folder;
    return folder + name + '.svg';
  };

  /** Where the sprite lives, or null when one-file-per-icon was asked for. */
  AuroraDocs.prototype._spriteUrl = function () {
    var sprite = this.options.iconSprite;
    if (sprite === false) return null;
    if (typeof sprite === 'string' && sprite) return sprite;
    return this._iconUrl('sprite');
  };

  /**
   * Fetches one icon into _icons and resolves true when it is available. The transports in order are
   * options.icons, the inline map, the sprite, then the icon's own file; a failure is not cached, so
   * the next demand after the cooldown tries again. `force` skips that cooldown for an explicit retry.
   */
  AuroraDocs.prototype._loadIcon = function (name, force) {
    var self = this;
    var override = this.options.icons && this.options.icons[name];
    if (override && /^\s*<svg/i.test(override)) { this._icons[name] = override; return Promise.resolve(true); }
    // A host-supplied URL beats every built-in transport.
    if (override) return this._fetchIconFile(name, override, force);
    var inline = AuroraDocs.inlineIcons;
    if (inline && inline[name]) { this._icons[name] = inline[name]; return Promise.resolve(true); }
    var sprite = this._spriteUrl();
    if (!sprite) return this._fetchIconFile(name, this._iconUrl(name), force);
    return loadSprite(sprite).then(function (symbols) {
      if (symbols && symbols[name]) { self._icons[name] = symbols[name]; return true; }
      // An older sprite, a gap in it, or a failed fetch: the file is still the truth.
      return self._fetchIconFile(name, self._iconUrl(name), force);
    });
  };

  /**
   * One file per icon. Concurrent calls for the same file share one request, and a failure is
   * remembered only until the cooldown ends, so a later render can try the file again.
   */
  AuroraDocs.prototype._fetchIconFile = function (name, src, force) {
    var self = this;
    if (iconCache[src] !== undefined) { this._icons[name] = iconCache[src]; return Promise.resolve(true); }
    if (iconFetches[src]) {
      return iconFetches[src].then(function (ok) {
        if (ok) self._icons[name] = iconCache[src];
        return ok;
      });
    }
    if (!force && iconMisses[src] && Date.now() - iconMisses[src] < ICON_RETRY_MS) {
      this._icons[name] = null;
      return Promise.resolve(false);
    }
    var job = fetch(src).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    }).then(function (text) {
      iconCache[src] = text;
      delete iconMisses[src];
      self._icons[name] = text;
      return true;
    }).catch(function () {
      iconMisses[src] = Date.now();
      self._icons[name] = null;
      return false;
    }).then(function (ok) {
      delete iconFetches[src];
      return ok;
    });
    iconFetches[src] = job;
    return job;
  };

  /**
   * Loads a set of icons, skipping the ones already in _icons. Resolves true when at least one
   * was fetched successfully, so the caller knows whether anything is worth drawing again.
   */
  AuroraDocs.prototype._ensureIcons = function (names, force) {
    var self = this;
    var wanted = [];
    (names || []).forEach(function (name) {
      if (name && !self._icons[name] && wanted.indexOf(name) < 0) wanted.push(name);
    });
    if (!wanted.length) return Promise.resolve(false);
    return Promise.all(wanted.map(function (name) { return self._loadIcon(name, force); }))
      .then(function (results) { return results.indexOf(true) >= 0; });
  };

  /**
   * Icons are fetched when something first draws them, not at start-up: the toolbar, the caret
   * bars and Quick Access mark the icons they need, and _hydrateIcons fills them in. This hook
   * stays in the init chain so an overridden loader can still fail the build, as before.
   */
  AuroraDocs.prototype._loadIcons = function () {
    return Promise.resolve();
  };

  /**
   * Loads the icons the current bar layout will draw, before its first render, so the bar is not
   * painted as text and then replaced. Later renders only fetch their own new icons.
   */
  AuroraDocs.prototype._preloadToolbarIcons = function () {
    if (typeof this._toolbarIconNames !== 'function') return Promise.resolve(false);
    return this._withIconDeadline(this._ensureIcons(this._toolbarIconNames()));
  };

  /**
   * Resolves with the promise's value, or false once `ms` passes. Artwork is not a precondition for
   * editing: a stalled icon request must not hold ready() (or onReady) hostage.
   */
  AuroraDocs.prototype._withIconDeadline = function (promise, ms) {
    var limit = typeof ms === 'number' ? ms : this.options.iconPreloadMs;
    if (!limit || limit <= 0) return promise;
    return new Promise(function (resolve) {
      var settled = false;
      var finish = function (value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      var timer = setTimeout(function () { if (!settled) { settled = true; resolve(false); } }, limit);
      promise.then(finish, function () { finish(false); });
    });
  };

  /**
   * Loads the contextual table icons the first time a table command is drawn or the table command
   * is hovered. Resolves true when this call fetched them; false when they were already loaded,
   * were supplied through options.icons, or the build has no tables.
   */
  AuroraDocs.prototype._ensureTableIcons = function (force) {
    if (!AuroraDocs.hasTables || this._tableIconsLoaded) return Promise.resolve(false);
    if (this._tableIconsPromise) return this._tableIconsPromise;
    var self = this;
    var names = ICON_NAMES.filter(function (name) {
      return name.indexOf(TABLE_ICON_PREFIX) === 0 && !self._icons[name];
    });
    if (!names.length) { this._tableIconsLoaded = true; return Promise.resolve(false); }
    this._tableIconsPromise = this._ensureIcons(names, force).then(function (loaded) {
      // A failed set stays unloaded, so the next use after the cooldown retries it.
      self._tableIconsLoaded = !!loaded;
      self._tableIconsPromise = null;
      return !!loaded;
    });
    return this._tableIconsPromise;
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
    var explicitDirection = optionDirection(o.direction);
    this._direction = explicitDirection || languageDirection(o.lang);
    this._explicitDirection = !!explicitDirection;
    var self = this;

    this.root = make('div', {
      class: 'aurora aurora-tb-' + placement + ' aurora-theme-' + (o.theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(o.theme)),
      id: this.ns,
      'data-aurora-instance': this.uid,
      'data-markup': this.markup
    });
    // A right-to-left interface language (or an explicit direction) sets dir on the root, so the
    // toolbar and content inherit it. Dialogs and body-level panels copy it through _panelDirection.
    if (this._explicitDirection || this._direction === 'rtl' || this._direction === 'auto') {
      this.root.setAttribute('dir', this._direction);
    }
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
      this._toastVars = toastStyleVars(o.styles);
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
    // A native post carries the whole form, so the CMS data needs a field of its own. It follows
    // the same rule as the document field: reuse a field the page already reads, and refuse a
    // name that cannot hold the value instead of posting it twice.
    var saveCfg = this.options.save || {};
    if (saveCfg.data !== undefined) {
      var payload = typeof saveCfg.data === 'function' ? saveCfg.data.call(this, html, this) : saveCfg.data;
      var dataName = saveCfg.dataField || 'data';
      var holder = form.elements ? form.elements.namedItem(dataName) : null;
      var holdsText = holder && (holder.tagName === 'TEXTAREA'
        || (holder.tagName === 'INPUT' && /^(hidden|text|search)$/.test(holder.type)));
      if (holder && !holdsText) {
        var dataClash = new Error(this.t('saveFieldClash'));
        this.notify(this.t('saveFailed') + ': ' + dataClash.message, 'error');
        throw dataClash;
      }
      if (!holder) {
        holder = make('input', { type: 'hidden', name: dataName });
        form.appendChild(holder);
      }
      holder.value = payload === undefined || payload === null ? '' : JSON.stringify(payload);
      this._saveDataField = holder;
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

  /** True when saved markup has visible text or content such as an image. */
  function markupHasContent(html) {
    if (!html) return false;
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html);
    var root = tpl.content;
    if (root.querySelector('img,picture,video,audio,iframe,hr,canvas,form,input,select,textarea,button')) return true;
    return root.textContent.replace(/[\s\u200B-\u200D\uFEFF]+/g, '').length > 0;
  }

  AuroraDocs.prototype._setEditableHTML = function (html, source) {
    var clean = this._markupOut(html || '', source || 'load');
    AuroraDocs.setHTML(this.editable, clean);
    this._normaliseRoot();
    if (typeof this._refreshColumnHandles === 'function') this._refreshColumnHandles();
  };

  /** Returns sanitised HTML. Pass pretty=true to indent it for code view. */
  AuroraDocs.prototype.getHTML = function (pretty, source) {
    var html;
    if (this.mode === 'code') html = this._markupOut(this._sourceGet(), source);
    else {
      // Column-resize handles are editor chrome: strip them from a copy before saving.
      // The caret anchor that live inline conversion leaves after a converted element is editor chrome too.
      html = this._markupOut(this._contentHTML().replace(/\u200B/g, ''), source);
    }
    // Empty wrappers such as <p><br></p> are not content: save them as an empty string.
    // Images and other embedded content are kept even when they carry no text.
    if (!markupHasContent(html)) html = '';
    if (pretty) html = html.replace(/></g, '>\n<');
    return html;
  };

  AuroraDocs.prototype.setHTML = function (html, opts) {
    if (!(opts && opts.quiet)) this._warnContentLoss(html, 'setHTML');
    this._pushHistory();
    if (this.mode === 'code') this._sourceSet(this._markupOut(html, 'setHTML'));
    else this._setEditableHTML(html, 'setHTML');
    // Keep the picture count in step with replaced content, so the next edit still sweeps frames.
    this._imgCount = this.editable.querySelectorAll('img').length;
    this.afterEdit();
    this.emit('contentload', { html: html });
    return this;
  };

  /**
   * The serialisation pipeline: sanitise, then write the document in the editor's markup profile.
   * 'plain' reduces it to text in <p> elements, 'email' to markup a newsletter client can render.
   */
  AuroraDocs.prototype._markupOut = function (html, source) {
    var clean = this.sanitize(html, source);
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

  AuroraDocs.prototype.sanitize = function (html, source) {
    if (!this.options || !this.options.warnSanitizeLoss || typeof AuroraDocs.sanitizeReport !== 'function') {
      return AuroraDocs.sanitize(html, this.options && this.options.sanitize);
    }
    var result = AuroraDocs.sanitizeReport(html, this.options.sanitize);
    this._warnSanitizeLoss(result.report, source || 'sanitize');
    return result.html;
  };

  AuroraDocs.prototype.sanitizeReport = function (html) {
    if (typeof AuroraDocs.sanitizeReport !== 'function') {
      throw new Error('AuroraDocs.sanitizeReport: load js/aurora-sanitize.js first');
    }
    return AuroraDocs.sanitizeReport(html, this.options && this.options.sanitize);
  };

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
    var html = this.getHTML(false, 'save');
    var cfg = this.options.save || {};
    function complete(response) {
      if (self._setSaveState) self._setSaveState('saved');
      self._savedHTML = html;
      // A queued save may have been captured before the writer typed again. The server now holds
      // the older HTML, so keep the newer content dirty and keep its draft until that save lands.
      var stillCurrent = self.getHTML() === html;
      self._setDirty(!stillCurrent);
      if (stillCurrent && typeof self._clearDraft === 'function') self._clearDraft();
      self.emit('save', { html: html, response: response && response.data ? response.data : null });
      var current = self.options.save || {};
      if (typeof current.onSave === 'function') current.onSave.call(self, html, self);
      if (typeof self.options.onSave === 'function') self.options.onSave.call(self, html, self);
      self.notify(self.t('saved'), 'ok');
      self._announceSave(response);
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
      return Promise.resolve(complete());
    }
    if (cfg.url) {
      // Identical calls join the request already in flight. A call with newer HTML queues behind
      // it, so the earlier response cannot replace the ETag the newer save has already adopted.
      if (this._saveInFlight && this._saveInFlight.html === html) return this._saveInFlight.promise;
      var previous = this._saveTail || Promise.resolve();
      var run = previous.catch(function () {}).then(function () { return self._ajaxSave(html, complete); });
      var entry = { html: html, promise: run };
      this._saveInFlight = entry;
      this._saveTail = run.catch(function () {});
      var clear = function () { if (self._saveInFlight === entry) self._saveInFlight = null; };
      run.then(clear, clear);
      return run;
    }
    return Promise.resolve(complete());
  };

  /** The AJAX save itself. Call save(), not this, so the queue and conflict handling apply. */
  AuroraDocs.prototype._ajaxSave = function (html, complete) {
    var self = this;
    var cfg = this.options.save || {};
    var body = new FormData();
    body.append(cfg.field || 'content', html);
    // The server cannot tell plain or email HTML from rich HTML by looking at it: name the profile.
    if (cfg.markupField) body.append(cfg.markupField, this.markup);
    body.append('id', this.options.id);
    // CMS data travels as JSON so one save carries the body and the `cms.*` keys.
    if (cfg.data !== undefined) {
      var payloadData = typeof cfg.data === 'function' ? cfg.data.call(self, html, self) : cfg.data;
      if (payloadData !== undefined && payloadData !== null) body.append('data', JSON.stringify(payloadData));
    }
    // Always name the profile in a header, even when the host has not configured a second field:
    // an endpoint can then reject content that does not match, and older endpoints ignore it.
    var headers = { 'X-Aurora-Markup': this.markup, 'X-Aurora-Markup-Version': '1' };
    var extraHeaders = typeof cfg.headers === 'function' ? cfg.headers.call(self, html, self) : cfg.headers;
    if (extraHeaders) {
      Object.keys(extraHeaders).forEach(function (name) { headers[name] = extraHeaders[name]; });
    }
    var hasHeader = function (name) {
      return Object.keys(headers).some(function (key) { return key.toLowerCase() === name; });
    };
    // The version token comes from the last GET or save. A host-provided If-Match wins, so an
    // application can manage its own preconditions without this option. Create-only saves send
    // If-None-Match instead: If-Match would make a create impossible when nothing is stored yet.
    var etag = self._saveETag || cfg.etag;
    var createOnly = cfg.ifNoneMatch;
    if (createOnly && !hasHeader('if-none-match') && !hasHeader('if-match')) {
      headers['If-None-Match'] = String(createOnly);
    }
    if (etag && !createOnly && !hasHeader('if-match') && !hasHeader('if-none-match')) {
      headers['If-Match'] = etag;
    }
    // One controller covers the request plus a host signal. destroy() aborts it, so a page that
    // removes the editor does not keep writing a draft in a response no one can see.
    var controller = null;
    var signal = cfg.signal;
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      self._saveControllers.push(controller);
      if (cfg.signal) {
        if (cfg.signal.aborted) controller.abort();
        else if (cfg.signal.addEventListener) {
          cfg.signal.addEventListener('abort', function () { controller.abort(); }, { once: true });
        }
      }
      signal = (cfg.signal && typeof AbortSignal !== 'undefined' && AbortSignal.any)
        ? AbortSignal.any([cfg.signal, controller.signal]) : controller.signal;
    }
    var release = function () {
      if (controller) self._saveControllers = self._saveControllers.filter(function (c) { return c !== controller; });
    };
    return fetch(cfg.url, {
      method: cfg.method || 'POST',
      body: body,
      credentials: 'same-origin',
      headers: headers,
      signal: signal
    })
      .then(function (r) {
        // A test double or an older fetch wrapper may expose only status/ok; an empty body is a
        // successful save unless the status or JSON says otherwise.
        var readBody = typeof r.text === 'function' ? r.text() : Promise.resolve('');
        return readBody.then(function (text) {
          var data = null;
          if (text) { try { data = JSON.parse(text); } catch (e) { /* HTML or an empty body is fine */ } }
          var responseETag = r.headers && typeof r.headers.get === 'function' ? r.headers.get('ETag') : null;
          if (r.status === 412) {
            // The reference endpoints put the current token in the body as well as in ETag; use it
            // when a proxy strips the header so the host still has something to resolve against.
            var currentETag = responseETag || (data && (data.current || data.etag)) || self._saveETag;
            if (currentETag && currentETag !== '*' && !/^W?\"/.test(currentETag)) {
              currentETag = '"' + currentETag + '"';
            }
            var info = { status: 412, etag: currentETag, html: html, response: data };
            var conflict = new Error('HTTP 412');
            conflict.status = 412;
            conflict.etag = currentETag;
            conflict.conflict = true;
            conflict.body = data;
            if (self._setSaveState) self._setSaveState('error');
            self.emit('saveconflict', info);
            if (typeof cfg.onConflict === 'function') cfg.onConflict.call(self, info, self);
            self.notify(self.t('saveConflict'), 'error');
            if (cfg.conflict === 'prompt') self._showSaveConflict(info);
            throw conflict;
          }
          if (!r.ok || (data && data.ok === false)) {
            var rejected = new Error((data && data.error) || ('HTTP ' + r.status));
            rejected.status = r.status;
            rejected.body = data;
            throw rejected;
          }
          // Only a successful save may replace the token. Adopting one from a rejected response
          // would let a later save skip the precondition that just failed.
          if (responseETag) self._saveETag = responseETag;
          return { data: data, etag: responseETag };
        });
      })
      .then(function (response) {
        return complete(response);
      }).catch(function (err) {
        release();
        if (err && err.conflict) throw err;
        if (err && (err.name === 'AbortError' || (cfg.signal && cfg.signal.aborted))) {
          if (self._setSaveState) self._setSaveState('idle');
          throw err;
        }
        if (self._setSaveState) self._setSaveState('error');
        self.notify(self.t('saveFailed') + ': ' + err.message, 'error');
        throw err;
      }).then(function (value) { release(); return value; }, function (err) { release(); throw err; });
  };

  /** Opens the opt-in conflict panel. The event/onConflict path still runs first, so a host can
   *  replace this UI by setting save.conflict to anything other than 'prompt'. */
  AuroraDocs.prototype._showSaveConflict = function (info) {
    if (this._destroyed || this._saveConflictPanel) return;
    var self = this;
    var host = (typeof document !== 'undefined' && document.body) || this.root;
    if (!host) return;
    this._conflictFocus = document.activeElement;
    var overlay = document.createElement('div');
    overlay.className = 'aurora-save-conflict';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'aurora-save-conflict-title');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;'
      + 'justify-content:center;padding:16px;background:rgba(0,0,0,.38);';
    var card = document.createElement('div');
    card.style.cssText = 'box-sizing:border-box;width:min(460px,100%);padding:18px;border-radius:10px;'
      + 'background:#fff;color:#111;box-shadow:0 18px 48px rgba(0,0,0,.3);font:14px/1.45 system-ui,sans-serif;';
    var title = document.createElement('h2');
    title.id = 'aurora-save-conflict-title';
    title.textContent = this.t('saveConflictTitle');
    title.style.cssText = 'margin:0 0 8px;font-size:18px;';
    var body = document.createElement('p');
    body.textContent = this.t('saveConflictBody');
    body.style.cssText = 'margin:0 0 14px;';
    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;';
    var reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = this.t('saveConflictReload');
    var overwrite = document.createElement('button');
    overwrite.type = 'button';
    overwrite.textContent = this.t('saveConflictOverwrite');
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = this.t('saveConflictCopy');
    var keep = document.createElement('button');
    keep.type = 'button';
    keep.textContent = this.t('saveConflictKeep');
    [reload, overwrite, copy, keep].forEach(function (button) {
      button.style.cssText = 'min-height:36px;padding:6px 12px;border:1px solid #bbb;border-radius:6px;'
        + 'background:#f6f6f6;color:inherit;font:inherit;cursor:pointer;';
    });
    actions.appendChild(reload);
    actions.appendChild(overwrite);
    actions.appendChild(copy);
    actions.appendChild(keep);
    card.appendChild(title);
    card.appendChild(body);
    card.appendChild(actions);
    overlay.appendChild(card);
    overlay.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); self._closeSaveConflict(true); }
    });
    keep.addEventListener('click', function () { self._closeSaveConflict(true); });
    overwrite.addEventListener('click', function () {
      // The server told us the current token; adopt only that token, then send the latest editor
      // contents. The old local token is intentionally replaced before the retry.
      self._saveETag = info.etag || self._saveETag;
      self._closeSaveConflict(false);
      self.save().catch(function () {});
    });
    copy.addEventListener('click', function () {
      copy.disabled = true;
      self._saveCopy().then(function () {
        self._closeSaveConflict(false);
      }).catch(function (err) {
        copy.disabled = false;
        self.notify(self.t('saveCopyFailed') + ': ' + err.message, 'error');
      });
    });
    reload.addEventListener('click', function () {
      reload.disabled = true;
      self._reloadSaveConflict(info).then(function () {
        self._closeSaveConflict(false);
      }).catch(function (err) {
        reload.disabled = false;
        self.notify(self.t('saveConflictReloadFailed') + ': ' + err.message, 'error');
      });
    });
    host.appendChild(overlay);
    this._saveConflictPanel = overlay;
    try { reload.focus(); } catch (e) { /* focus is best effort */ }
  };

  /** Saves the current draft under a fresh id, so choosing not to overwrite the server copy still
   *  keeps the writer's work. A copy never carries the original If-Match/If-None-Match. */
  AuroraDocs.prototype._saveCopy = function () {
    var self = this;
    var cfg = this.options.save || {};
    var html = this.getHTML();
    var copyId = String(this.options.id || 'document') + '-copy-' + Date.now().toString(36);
    var body = new FormData();
    body.append(cfg.field || 'content', html);
    if (cfg.markupField) body.append(cfg.markupField, this.markup);
    body.append('id', copyId);
    var headers = { 'X-Aurora-Markup': this.markup, 'X-Aurora-Markup-Version': '1' };
    var extra = typeof cfg.headers === 'function' ? cfg.headers.call(self, html, self) : cfg.headers;
    if (extra) Object.keys(extra).forEach(function (name) { headers[name] = extra[name]; });
    Object.keys(headers).forEach(function (name) {
      if (/^(if-match|if-none-match)$/i.test(name)) delete headers[name];
    });
    return fetch(cfg.url, {
      method: cfg.method || 'POST', body: body, credentials: 'same-origin', headers: headers
    }).then(function (response) {
      return (typeof response.text === 'function' ? response.text() : Promise.resolve('')).then(function (text) {
        var data = null;
        if (text) { try { data = JSON.parse(text); } catch (e) {} }
        if (!response.ok || (data && data.ok === false)) {
          throw new Error((data && data.error) || ('HTTP ' + response.status));
        }
        self.emit('savecopy', { id: copyId, html: html, response: data });
        self.notify(self.t('saveCopySaved'), 'ok');
        return copyId;
      });
    });
  };

  /** Closes the panel, optionally returning focus to the element that opened it. */
  AuroraDocs.prototype._closeSaveConflict = function (restoreFocus) {
    var panel = this._saveConflictPanel;
    this._saveConflictPanel = null;
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    if (restoreFocus && this._conflictFocus && this._conflictFocus.focus) {
      try { this._conflictFocus.focus(); } catch (e) { /* the element may be gone */ }
    }
    this._conflictFocus = null;
  };

  /** GETs the server copy for the conflict panel's Reload action. */
  AuroraDocs.prototype._reloadSaveConflict = function (info) {
    var self = this;
    var cfg = this.options.save || {};
    var url = cfg.conflictUrl || cfg.url;
    if (!url) return Promise.reject(new Error('No conflict URL'));
    var target = new URL(url, (typeof location !== 'undefined' && location.href) || 'http://localhost/');
    target.searchParams.set('id', this.options.id);
    var headers = {};
    if (cfg.headers && typeof cfg.headers === 'object') {
      Object.keys(cfg.headers).forEach(function (name) {
        if (!/^(if-match|if-none-match|content-type)$/i.test(name)) headers[name] = cfg.headers[name];
      });
    }
    return fetch(target.toString(), { credentials: 'same-origin', cache: 'no-store', headers: headers })
      .then(function (r) {
        return r.text().then(function (text) {
          var data = null;
          if (text) { try { data = JSON.parse(text); } catch (e) { /* plain HTML response */ } }
          if (!r.ok || (data && data.ok === false)) {
            throw new Error((data && data.error) || ('HTTP ' + r.status));
          }
          var html = data && typeof data.html === 'string' ? data.html : text;
          if (!html) throw new Error('Empty document');
          var etag = (r.headers && r.headers.get('ETag'))
            || (data && (data.checksum || data.etag)) || info.etag || self._saveETag;
          if (etag && etag !== '*' && !/^W?\"/.test(etag)) etag = '"' + etag + '"';
          self.setHTML(html);
          self._savedHTML = self.getHTML();
          self._saveETag = etag || null;
          if (self._setSaveState) self._setSaveState('saved');
          self._setDirty(false);
          if (typeof self._clearDraft === 'function') self._clearDraft();
          self.emit('savereload', { html: self._savedHTML, etag: self._saveETag });
          self.notify(self.t('saveReloaded'), 'ok');
          return self._savedHTML;
        });
      });
  };

  /** Opt-in BroadcastChannel notice: other tabs can warn, but never silently change this tab's
   *  ETag. A dirty tab keeps its draft and discovers the newer version at its next 412. */
  AuroraDocs.prototype._initSaveChannel = function () {
    var self = this;
    var cfg = this.options.save || {};
    if (!cfg.crossTab || this._saveChannel || typeof BroadcastChannel === 'undefined') return;
    try {
      this._saveChannel = new BroadcastChannel('auroradocs-save:' + this.options.id);
      this._saveChannel.onmessage = function (event) {
        var data = event && event.data;
        if (!data || data.type !== 'saved' || data.source === self.uid || self._destroyed) return;
        self._remoteETag = data.etag || null;
        self.emit('remotesave', { etag: self._remoteETag, html: data.html || '', id: self.options.id });
        self.notify(self.t(self._dirty ? 'saveRemoteDirty' : 'saveRemote'), self._dirty ? 'error' : 'info', 7000);
      };
    } catch (e) {
      this._saveChannel = null;
    }
  };

  AuroraDocs.prototype._announceSave = function (response) {
    if (!this._saveChannel || !response || !response.etag) return;
    try {
      this._saveChannel.postMessage({
        type: 'saved', id: this.options.id, source: this.uid,
        etag: response.etag, html: this._savedHTML || ''
      });
    } catch (e) { /* a closing channel must not make the save fail */ }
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

  /** Watches data-theme on <body> and the system colour scheme so a theme: 'auto' editor follows live. */
  AuroraDocs.prototype._watchPageTheme = function () {
    if (!global.document || !global.document.body) return;
    var self = this;
    function follow() {
      // Only while the editor still follows the page; setTheme(<name>) opts out.
      if (self.options.theme === 'auto') self.setTheme('auto');
    }
    if (!this._pageThemeObserver && global.MutationObserver) {
      this._pageThemeObserver = new global.MutationObserver(follow);
      this._pageThemeObserver.observe(global.document.body, { attributes: true, attributeFilter: ['data-theme'] });
    }
    if (!this._pageThemeMedia && global.matchMedia) {
      var mq = global.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', follow);
      else if (mq.addListener) mq.addListener(follow);
      this._pageThemeMedia = { mq: mq, fn: follow };
    }
  };

  AuroraDocs.prototype.setTheme = function (theme, styles) {
    var resolved = theme === 'auto' ? AuroraDocs.pageTheme() : normalizeTheme(theme);
    this.options.theme = theme;
    this.root.classList.remove('aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-theme-custom');
    this.root.classList.add('aurora-theme-' + resolved);
    if (theme === 'auto') this._watchPageTheme();
    if (isPlainObject(styles)) {
      Object.keys(styles).forEach(function (k) { this.root.style.setProperty(k, styles[k]); }, this);
      this._toastVars = Object.assign({}, this._toastVars || {}, toastStyleVars(styles));
    }
    if (this._syncToastLook) this._syncToastLook();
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

  /**
   * Runs a command by name, as a toolbar button would: focus, enablement and the code-view rule
   * are the same, so a host page can open a plugin dialog or trigger an editor action without
   * reaching into the private command map.
   *
   *   editor.runCommand('templates');
   *
   * Throws for an unknown name, because a typo should fail loudly rather than do nothing.
   */
  AuroraDocs.prototype.runCommand = function (name) {
    var cmd = this.commands.get(name);
    if (!cmd) throw new Error('AuroraDocs: unknown command "' + name + '"');
    this._runCommand(cmd, null);
    return this;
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

  AuroraDocs.prototype._warnSanitizeLoss = function (report, source) {
    if (!report || !report.changed) return null;
    this.emit('sanitizeloss', { source: source, report: report });
    var key = source + ':' + JSON.stringify(report.counts);
    var now = Date.now();
    this._sanitizeNotice = this._sanitizeNotice || { key: '', at: 0 };
    if (this._sanitizeNotice.key !== key || now - this._sanitizeNotice.at > 4000) {
      this._sanitizeNotice = { key: key, at: now };
      var total = 0;
      Object.keys(report.counts).forEach(function (k) { total += report.counts[k]; });
      this.notify('Sanitizer removed ' + total + ' item(s) from ' + source + '.', 'error', 8000);
    }
    return report;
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
      self._dirtyTimer = setTimeout(function () { self._dirtyTimer = null; self._pushHistory(); }, 400);
      // Deleting a picture (Backspace, cut, undo) leaves its frame behind. Sweeping only when the
      // number of pictures changed keeps an ordinary keystroke from rewriting every figure.
      if (self.editable.querySelectorAll('img').length !== self._imgCount) self._sweepFigures();
      // Plain typing does not need a DOM scan: only an input that formats, pastes or drops can
      // introduce markup, and an event without an inputType (a script dispatching one) is checked
      // as before. This keeps the plain hot path free of per-keystroke serialisation.
      if (self.markup === 'plain' && (!e || !e.inputType || /^format|^insertFrom(?:Paste|Drop|Composition)/i.test(e.inputType))) {
        self._enforcePlainMarkup();
      }
      if (self.options.smartTypography && e && e.inputType === 'insertText' && !e.isComposing
        && typeof e.data === 'string' && e.data.length === 1) {
        self._applySmartTypography(e.data);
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
    // While a typing run is waiting for the idle debounce, the debounce records the whole run,
    // so autolink adds no separate undo step. A programmatic call outside typing needs its own
    // snapshot, so undo can return to the plain word.
    if (!this._dirtyTimer) this._pushHistory();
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

  var QUOTE_STYLES = {
    en: { dOpen: '\u201C', dClose: '\u201D', sOpen: '\u2018', sClose: '\u2019' },
    de: { dOpen: '\u201E', dClose: '\u201C', sOpen: '\u201A', sClose: '\u2018' },
    // Narrow no-break spaces: Chromium turns a typed U+00A0 next to a letter into a plain space.
    fr: { dOpen: '\u00AB\u202F', dClose: '\u202F\u00BB', sOpen: '\u2039\u202F', sClose: '\u202F\u203A' }
  };
  var SMART_WORD;
  try { SMART_WORD = new RegExp('[\\p{L}\\p{N}\\p{M}_]', 'u'); }
  catch (e) { SMART_WORD = /[A-Za-z0-9_\u00C0-\u024F]/; }

  /** Applies opt-in smart typography to the character just typed outside code and preformatted text. */
  AuroraDocs.prototype._applySmartTypography = function (char) {
    if (this.mode !== 'wysiwyg' || this._readOnly || this._locked) return false;
    var cfg = this.options.smartTypography;
    if (!cfg) return false;
    var flags = cfg === true ? { quotes: true, dashes: true, ellipsis: true }
      : { quotes: cfg.quotes !== false, dashes: cfg.dashes !== false, ellipsis: cfg.ellipsis !== false };
    var base = AuroraDocs.contentLocale(this).split('-')[0];
    var qs = QUOTE_STYLES[base] || QUOTE_STYLES.en;
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    var range = sel.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== 3) return false;
    var node = range.startContainer, offset = range.startOffset;
    if (!this.editable.contains(node)) return false;
    var parent = node.parentNode;
    while (parent && parent !== this.editable) {
      if (/^(PRE|CODE)$/.test(parent.nodeName)) return false;
      parent = parent.parentNode;
    }
    var text = node.nodeValue || '';
    if (offset < 1 || text.charAt(offset - 1) !== char) return false;
    var start = offset - 1, replacement = '';
    if (char === '"' && flags.quotes) {
      var prev = offset >= 2 ? text.charAt(offset - 2) : '';
      var opening = !prev || /[\s([{<\u2013\u2014\-/\u00AB\u00BB\u2039\u203A\u201E\u201A]/.test(prev);
      replacement = opening ? qs.dOpen : qs.dClose;
    } else if (char === "'" && flags.quotes) {
      var before = offset >= 2 ? text.charAt(offset - 2) : '';
      var next = text.charAt(offset);
      if (before && next && SMART_WORD.test(before) && SMART_WORD.test(next)) replacement = '\u2019';
      else if (!before || /[\s([{<\u2013\u2014\-/\u00AB\u00BB\u2039\u203A\u201E\u201A]/.test(before)) replacement = qs.sOpen;
      else replacement = qs.sClose;
    } else if (char === '-' && flags.dashes) {
      if (offset >= 2 && text.charAt(offset - 2) === '\u2013') { start = offset - 2; replacement = '\u2014'; }
      else if (offset >= 2 && text.charAt(offset - 2) === '-') { start = offset - 2; replacement = '\u2013'; }
    } else if (char === '.' && flags.ellipsis) {
      if (offset >= 3 && text.slice(offset - 3, offset) === '...') { start = offset - 3; replacement = '\u2026'; }
    }
    if (!replacement) return false;
    // The idle input debounce records the typing run, so typography adds no separate undo step.
    node.nodeValue = text.slice(0, start) + replacement + text.slice(offset);
    var after = document.createRange();
    after.setStart(node, start + replacement.length);
    after.collapse(true);
    this._setSelectionRange(after);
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

  /** The content language tag for locale-aware text tools: editor option, then page lang. */
  AuroraDocs.contentLocale = function (ed) {
    var raw = (ed && ed.options && ed.options.lang)
      || (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) || 'en';
    return String(raw).toLowerCase().replace(/_/g, '-');
  };

  function writePolicy() {
    if (htmlPolicy === undefined) {
      var tt = global.trustedTypes;
      try {
        htmlPolicy = tt ? tt.createPolicy('auroradocs', {
          createHTML: String,
          createScriptURL: String
        }) : null;
      } catch (e) {
        // The name exists already (a host policy, or a second copy of the bundle): reuse it.
        htmlPolicy = (tt && tt.getPolicy && tt.getPolicy('auroradocs')) || null;
      }
    }
    return htmlPolicy;
  }

  /** A TrustedHTML value under Trusted Types, or the same string when the API is absent. */
  AuroraDocs.html = function (value) {
    var s = value == null ? '' : String(value);
    if (!AuroraDocs.trustedTypes) return s;
    var policy = writePolicy();
    return policy ? policy.createHTML(s) : s;
  };

  /** A TrustedScriptURL value under Trusted Types, for lazy plugin chunks. */
  AuroraDocs.scriptURL = function (value) {
    var s = value == null ? '' : String(value);
    if (!AuroraDocs.trustedTypes) return s;
    var policy = writePolicy();
    return policy && typeof policy.createScriptURL === 'function' ? policy.createScriptURL(s) : s;
  };

  /** The editor's only HTML sink. */
  AuroraDocs.setHTML = function (el, value) { el.innerHTML = AuroraDocs.html(value); };

  /* ---------- network helpers ---------- */

  // A request URL must be relative or http(s). Data, blob, file and script schemes are never
  // fetched by the shared helper; callers that accept an embedded data: image decode it first.
  // When the sanitiser defines AuroraDocs.isSafeUrl (the one shared URL policy), it is consulted
  // as well, so a URL the sanitiser rejects cannot reach a plugin request.
  function safeRequestUrl(value, opts) {
    var o = opts || {};
    var text = String(value == null ? '' : value).trim();
    if (!text || /[\u0000-\u001F\u007F]/.test(text)) return false;
    var compact = text.replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!compact) return false;
    if (typeof AuroraDocs.isSafeUrl === 'function'
        && !AuroraDocs.isSafeUrl(text, { allowData: !!o.allowData })) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) {
      return /^https?:/i.test(compact) || (!!o.allowData && /^data:/i.test(compact));
    }
    return true;
  }

  function responseMime(response) {
    var headers = response && response.headers;
    if (!headers || typeof headers.get !== 'function') return '';
    return String(headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  }

  function cancelResponseBody(response) {
    try {
      if (response && response.body && typeof response.body.cancel === 'function') {
        var job = response.body.cancel();
        if (job && typeof job.catch === 'function') job.catch(function () {});
      }
    } catch (e) { /* a locked or already-read body cannot be cancelled */ }
  }

  function utf8Encode(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var c = text.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
      else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < text.length) {
        var c2 = text.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
      } else {
        out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
      }
    }
    return new Uint8Array(out);
  }

  function utf8Decode(bytes) {
    var decoder = typeof TextDecoder !== 'undefined' ? TextDecoder
      : (typeof global.TextDecoder === 'function' ? global.TextDecoder : null);
    if (decoder) {
      try { return new decoder('utf-8').decode(bytes); } catch (e) { /* use the reader below */ }
    }
    var out = '';
    for (var i = 0; i < bytes.length;) {
      var b = bytes[i++];
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b >= 0xC0 && b < 0xE0 && i < bytes.length) {
        out += String.fromCharCode(((b & 0x1F) << 6) | (bytes[i++] & 0x3F));
      } else if (b >= 0xE0 && b < 0xF0 && i + 1 < bytes.length) {
        var c1 = bytes[i++], c2 = bytes[i++];
        out += String.fromCharCode(((b & 0x0F) << 12) | ((c1 & 0x3F) << 6) | (c2 & 0x3F));
      } else if (b >= 0xF0 && i + 2 < bytes.length) {
        var d1 = bytes[i++], d2 = bytes[i++], d3 = bytes[i++];
        var cp = (((b & 0x07) << 18) | ((d1 & 0x3F) << 12) | ((d2 & 0x3F) << 6) | (d3 & 0x3F)) - 0x10000;
        out += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
      } else {
        out += String.fromCharCode(0xFFFD);
      }
    }
    return out;
  }

  function joinChunks(chunks, total) {
    if (chunks.length === 1) return chunks[0];
    var out = new Uint8Array(total);
    var at = 0;
    for (var i = 0; i < chunks.length; i++) {
      out.set(chunks[i], at);
      at += chunks[i].length;
    }
    return out;
  }

  /**
   * Reads a response body with a byte ceiling. Streams are read chunk by chunk, so a false or
   * missing Content-Length cannot make the page buffer a huge reply: the reader is cancelled as
   * soon as the next chunk would pass `maxBytes` and the promise resolves to null. A response
   * without a browser stream falls back to arrayBuffer() with the same final size check.
   */
  function readCapped(response, maxBytes) {
    var max = maxBytes > 0 ? maxBytes : 0;
    if (!response) return Promise.reject(new Error('no response'));
    if (response.body && typeof response.body.getReader === 'function') {
      var reader = response.body.getReader();
      var chunks = [];
      var total = 0;
      function cancel() {
        try {
          var job = reader.cancel();
          return job && typeof job.then === 'function' ? job.catch(function () {}) : Promise.resolve();
        } catch (e) { return Promise.resolve(); }
      }
      return new Promise(function (resolve, reject) {
        function step() {
          reader.read().then(function (part) {
            if (part && part.done) { resolve(joinChunks(chunks, total)); return; }
            var raw = part ? part.value : null;
            if (!raw) { step(); return; }
            var chunk = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
            if (!chunk.length) { step(); return; }
            if (max > 0 && total + chunk.length > max) {
              cancel().then(function () { resolve(null); });
              return;
            }
            chunks.push(chunk);
            total += chunk.length;
            step();
          }, function (err) {
            cancel().then(function () { reject(err); });
          });
        }
        step();
      });
    }
    if (typeof response.arrayBuffer === 'function') {
      return response.arrayBuffer().then(function (buffer) {
        var bytes = new Uint8Array(buffer);
        if (max > 0 && bytes.length > max) return null;
        return bytes;
      });
    }
    return Promise.reject(new Error('response has no readable body'));
  }

  /**
   * The one network request helper plugins use. It validates the URL (relative or http(s)), sends
   * no cookies unless `credentials` asks for them ('same-origin' or 'include'), checks the
   * response type when `types` is given, and throws 'HTTP <status>' on a non-2xx reply unless
   * `ok: false` asks for the raw response. Recognised options: the fetch init fields, plus `types`,
   * `ok` and `maxBytes` (used by readResponse()).
   */
  AuroraDocs.request = function (url, opts) {
    var o = opts || {};
    if (!safeRequestUrl(url, o)) return Promise.reject(new Error('unsafe URL'));
    if (typeof global.fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
    var init = { credentials: o.credentials || 'omit' };
    ['method', 'headers', 'body', 'mode', 'redirect', 'cache', 'referrerPolicy', 'integrity', 'keepalive', 'signal']
      .forEach(function (key) { if (o[key] !== undefined) init[key] = o[key]; });
    return global.fetch(url, init).then(function (response) {
      if (!response) throw new Error('no response');
      if (o.ok !== false && !response.ok) {
        cancelResponseBody(response);
        throw new Error('HTTP ' + response.status);
      }
      if (o.types) {
        var mime = responseMime(response);
        var ok = false;
        try { o.types.lastIndex = 0; ok = o.types.test(mime); } catch (e) { ok = false; }
        if (!ok) {
          cancelResponseBody(response);
          throw new Error('unsupported response type');
        }
      }
      return response;
    });
  };

  /**
   * Reads a response as 'bytes' (default), 'text' or 'json', with a streaming byte ceiling.
   * Rejects with 'response too large' when the body is over `maxBytes`; an HTTP error must be
   * handled before this call (request() throws by default). Mocks without a stream fall back to
   * json()/text().
   */
  AuroraDocs.readResponse = function (response, opts) {
    var o = opts || {};
    var as = o.as || 'bytes';
    var max = o.maxBytes === undefined ? 0 : Number(o.maxBytes);
    if (!(max > 0)) max = 0;
    if (!response) return Promise.reject(new Error('no response'));
    var stream = !!(response.body && typeof response.body.getReader === 'function');
    if (as === 'json' && !stream && typeof response.arrayBuffer !== 'function'
        && typeof response.json === 'function') {
      return response.json();
    }
    if (as === 'text' && !stream && typeof response.arrayBuffer !== 'function'
        && typeof response.text === 'function') {
      return response.text().then(function (text) {
        if (max > 0 && utf8Encode(text).length > max) throw new Error('response too large');
        return text;
      });
    }
    return readCapped(response, max).then(function (bytes) {
      if (bytes === null) throw new Error('response too large');
      if (as === 'bytes') return bytes;
      var text = utf8Decode(bytes);
      if (as === 'text') return text;
      if (as === 'json') return JSON.parse(text);
      throw new Error('unknown response mode');
    });
  };

  /**
   * One text read with the shared request rules. Rejects with 'response too large' when the
   * response is over `maxBytes`; a bad URL, HTTP error or missing allowed type also rejects.
   */
  AuroraDocs.fetchText = function (url, opts) {
    var o = opts || {};
    return AuroraDocs.request(url, o).then(function (response) {
      return AuroraDocs.readResponse(response, { as: 'text', maxBytes: o.maxBytes });
    });
  };

  /**
   * One JSON read with the shared request rules: a reply that is not ok rejects with 'HTTP ' +
   * status, and a bad, malformed or over-cap reply rejects. Plugins that read a JSON file share
   * this read. Existing callers pass RequestInit options; `types` and `maxBytes` are optional.
   */
  /** Shared MIME matchers for plugin JSON and HTML reads. */
  AuroraDocs.JSON_TYPES = /^(?:application|text)\/(?:[\w.+-]+\+)?json$/i;
  AuroraDocs.HTML_TYPES = /^(?:text\/(?:html|plain)|application\/xhtml\+xml)$/i;

  AuroraDocs.fetchJson = function (url, opts) {
    var o = opts || {};
    return AuroraDocs.request(url, o).then(function (response) {
      return AuroraDocs.readResponse(response, { as: 'json', maxBytes: o.maxBytes });
    });
  };

  /**
   * One image read without cookies: resolves { bytes, mime }, or null when the image is over
   * `maxBytes`. A failed request, a non-image response or an empty image rejects. The body is
   * streamed, so a chunked or mislabelled length cannot bypass the cap.
   */
  AuroraDocs.fetchImage = function (url, opts) {
    var o = opts || {};
    var max = o.maxBytes === undefined ? 0 : Number(o.maxBytes);
    if (!(max > 0)) max = 0;
    var types = o.types || /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml)$/i;
    return AuroraDocs.request(url, { credentials: 'omit', signal: o.signal }).then(function (response) {
      var mime = responseMime(response);
      var matched = false;
      try { types.lastIndex = 0; matched = types.test(mime); } catch (e) { matched = false; }
      if (!matched) {
        cancelResponseBody(response);
        throw new Error('unsupported image type');
      }
      var headers = response.headers;
      var lengthHeader = headers && typeof headers.get === 'function' ? headers.get('content-length') : null;
      var length = Number(lengthHeader);
      if (max > 0 && lengthHeader !== null && lengthHeader !== undefined && lengthHeader !== ''
          && Number.isFinite(length) && length > max) {
        cancelResponseBody(response);
        return null;
      }
      return readCapped(response, max).then(function (bytes) {
        if (bytes === null) return null;
        if (!bytes.length) throw new Error('empty image');
        return { bytes: bytes, mime: mime };
      });
    });
  };

  AuroraDocs.make = make;
  AuroraDocs.isBlockTag = isBlockTag;
  AuroraDocs.unwrap = unwrap;
  AuroraDocs.merge = merge;
  AuroraDocs.isPlainObject = isPlainObject;

  global.AuroraDocs = AuroraDocs;
})(typeof window !== 'undefined' ? window : this);
