// Type definitions for AuroraDocs 1.0
// Project: https://github.com/auroradocs (repository URL to be added with the first release)
// Definitions written against docs/API.md; `npm run typecheck` checks this file with tsc.

export type AuroraTheme = 'light' | 'dark' | 'hc' | 'custom' | 'auto';
export type AuroraPlacement = 'top' | 'bottom' | 'left' | 'right';
export type AuroraToolbarStyle = 'icons' | 'text';
export type AuroraMode = 'wysiwyg' | 'code';
/** The document language: `'html'` (default), `'plain'` text or client-safe `'email'` HTML. */
export type AuroraMarkup = 'html' | 'plain' | 'email';
export type AuroraLinkType = 'web' | 'email' | 'tel' | 'sms';
export type AuroraLinkPolicy = Partial<Record<AuroraMarkup, AuroraLinkType[]>>;

/** Button or link on a corner toast card; `onClick` runs after the card dismisses. */
export interface AuroraToastAction {
  label: string;
  onClick?: (event: MouseEvent, card: HTMLElement) => void;
  href?: string;
  target?: string;
  rel?: string;
}

/** Why a corner toast card left the page. */
export type AuroraToastCloseReason = 'timeout' | 'close' | 'escape' | 'action' | 'api' | 'clear' | 'trim' | 'destroy';

/** Per-card overrides for corner, layout, close button, pin and trim priority. */
export interface AuroraToastCardOptions {
  position?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
  compact?: boolean;
  dismissible?: boolean;
  pinned?: boolean;
  priority?: 'low' | 'normal' | 'high';
}

/** Built-in text that a page can localise. */
export interface AuroraToastLabels {
  close?: string;
  retry?: string;
  undo?: string;
  loading?: string;
  success?: string;
  error?: string;
  count?: string;
}

/** One record in the toast history list. */
export interface AuroraToastHistoryEntry {
  text: string;
  type: 'ok' | 'info' | 'warning' | 'error';
  tag: string;
  reason: AuroraToastCloseReason;
  at: number;
  timeout?: number;
  action?: AuroraToastAction | AuroraToastAction[] | null;
}

/** Options for `runWithToast()`. */
export interface AuroraToastPromiseOptions<T = unknown> {
  tag?: string;
  loading?: string;
  success?: string | ((result: T) => string);
  error?: string | ((error: unknown) => string);
  type?: 'ok' | 'info' | 'warning' | 'error';
  timeOut?: number;
  errorTimeOut?: number;
  undo?: (result: T) => void;
  undoLabel?: string;
  retry?: boolean;
  retryLabel?: string;
  card?: AuroraToastCardOptions;
}

/** Options for the corner toast cards that `notify()` draws. */
export interface AuroraToastOptions {
  position?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
  max?: number;
  timeOut?: number | { ok?: number; info?: number; warning?: number; error?: number };
  compact?: boolean;
  newestAtEdge?: boolean;
  history?: number;
  labels?: AuroraToastLabels;
  closeLabel?: string;
  container?: Element | DocumentFragment | string | (() => Element | DocumentFragment | string | null) | null;
  /** Shared hub name; editors with the same hub and container share cards, and the first call configures it. */
  hub?: string;
  onShow?: ((card: HTMLElement) => void) | null;
  onClose?: ((card: HTMLElement, reason: AuroraToastCloseReason) => void) | null;
}

/** One problem `lintEmailMarkup()` found in markup intended for the email profile. */
export interface AuroraEmailIssue {
  code: 'class' | 'id' | 'responsive-picture' | 'media' | 'data-attribute' | 'style' | 'relative-href' | 'relative-src' | 'link-type' | string;
  tag: string;
  detail: string;
}

export type AuroraDialogTransition =
  | 'fade-zoom' | 'fade' | 'zoom' | 'slide-up' | 'slide-down'
  | 'slide-left' | 'slide-right' | 'flip' | 'drop' | 'none';

export interface AuroraFont {
  name: string;
  family: string;
}

export interface AuroraExternalFont extends AuroraFont {
  href: string;
}

export interface AuroraSaveOptions {
  url?: string | null;
  method?: string;
  field?: string;
  /** A second form field carrying the markup profile (`'html'`, `'plain'` or `'email'`). */
  markupField?: string | null;
  /** CMS data sent as a JSON `data` field, or a function `(html, editor)` returning it. */
  data?: Record<string, any> | ((html: string, editor: AuroraDocs) => Record<string, any> | null) | null;
  /** Form field that carries `data` in button mode. Default `'data'`. */
  dataField?: string | null;
  /** `'ajax'` (the default) posts to `url`; `'button'` writes `field` and submits the enclosing form. */
  submitBy?: 'ajax' | 'button';
  /** Extra request headers, or a function returning them. A host `If-Match` wins. */
  headers?: Record<string, string> | ((html: string, editor: AuroraDocs) => Record<string, string>) | null;
  /** The version token to send as `If-Match`; a successful response replaces it from `ETag`. */
  etag?: string | null;
  /** Send `If-None-Match` (usually `'*'`) for a create-only save. */
  ifNoneMatch?: string | null;
  /** `'prompt'` opens the built-in conflict panel on 412; the default only emits `saveconflict`. */
  conflict?: 'prompt' | false | null;
  /** GET route for the conflict panel. Default `url`. */
  conflictUrl?: string | null;
  /** Abort the in-flight request; `destroy()` aborts it too. */
  signal?: AbortSignal | null;
  /** Warn this tab when another tab saves the same id. */
  crossTab?: boolean;
  /** Called on a 412 beside the `saveconflict` event. */
  onConflict?: ((info: AuroraSaveConflict, editor: AuroraDocs) => void) | null;
  onSave?: ((html: string, editor: AuroraDocs) => void) | null;
}

export interface AuroraSaveConflict {
  status: number;
  etag: string | null;
  html: string;
  response?: any;
}

export interface AuroraAutosaveOptions {
  interval: number;
}

export interface AuroraDraftsOptions {
  /** `local` survives a browser restart; `session` keeps the draft to this tab. Default `local`. */
  storage?: 'local' | 'session';
  /** Storage key. Default `auroradocs:draft:` plus `id` or the page path and container. */
  key?: string;
  /** Milliseconds after the last edit before the draft is written. Default 800. */
  interval?: number;
  /** `prompt` offers a Restore/Discard banner, `auto` restores at once, `false` only records. */
  restore?: 'prompt' | 'auto' | false;
  /** Largest copy to store, in characters. Default 2 MB; above it the write is refused. */
  maxBytes?: number;
}

export interface AuroraDialogOptions {
  engine?: 'auto' | 'aurorabox' | 'native';
  /** `host` (default) leaves dialog fields to the page's form stylesheet; `editor` keeps the editor's own skin. */
  formStyles?: 'host' | 'editor';
  openTransition?: AuroraDialogTransition;
  closeTransition?: AuroraDialogTransition;
  duration?: number;
}

export interface AuroraFileManagerOptions {
  url?: string | null;
  options?: Record<string, any>;
}

export interface AuroraShortcutOptions {
  enabled?: boolean;
  keys?: Record<string, string>;
}

export interface AuroraCodeViewOptions {
  codeMirror?: boolean;
  codeMirrorSrc?: string | null;
  codeMirrorCss?: string | null;
  mode?: 'htmlmixed' | 'xml' | 'javascript' | 'css' | 'markdown' | 'python' | 'sql' | 'clike' | 'php';
}

export interface AuroraSanitizeOverrides {
  addTags?: string[];
  removeTags?: string[];
  addAttrs?: Record<string, string[]>;
  addStyles?: string[];
}

export interface AuroraSanitizeReason {
  /** The category of dropped content. */
  kind: 'tags' | 'unwrapped' | 'attributes' | 'styles' | 'urls' | 'values';
  /** The element, attribute or CSS property the reason refers to. */
  target: string;
  /** Why it was removed. */
  reason: string;
}

export interface AuroraSanitizeReport {
  policyVersion: number;
  policyHash: string;
  changed: boolean;
  counts: { tags: number; unwrapped: number; attributes: number; styles: number; urls: number; values: number };
  reasons: AuroraSanitizeReason[];
}

export interface AuroraSanitizeResult {
  html: string;
  report: AuroraSanitizeReport;
}

export interface AuroraCallbacks {
  onReady?: ((editor: AuroraDocs) => void) | null;
  onChange?: ((editor: AuroraDocs) => void) | null;
  onSave?: ((html: string, editor: AuroraDocs) => void) | null;
  onFocus?: ((editor: AuroraDocs) => void) | null;
  onBlur?: ((editor: AuroraDocs) => void) | null;
  /**
   * Called before `setMarkup()` rewrites the document, with what the new profile would discard.
   * Return `false` to cancel the switch. `change` is null when nothing would be lost.
   */
  onMarkupChange?: ((change: AuroraMarkupChange | null, editor: AuroraDocs) => boolean | void) | null;
}

/** What a `setMarkup()` switch would discard. Counts are 0 for a profile that keeps that content. */
export interface AuroraMarkupChange {
  from: AuroraMarkup;
  to: AuroraMarkup;
  /** Inline formatting, links, lists, tables and headings that plain text flattens. */
  formatting: number;
  /** Images, pictures, video, audio and embeds the profile does not keep as media. */
  media: number;
  /** `class`, `id`, `srcset` and `sizes` attributes the email profile strips. */
  attributes: number;
  /** Inline style declarations an email client would drop. Only set for the email profile. */
  styling?: number;
  /** Autosave is on and will write the converted document after the switch. */
  autosave: boolean;
  /** Drafts are on and will keep the converted document instead of the formatting. */
  drafts: boolean;
}

export interface AuroraStorage<T> {
  load(docId: string): T;
  save(docId: string, value: T): void;
}

export interface AuroraRevision {
  id: string;
  label: string;
  at: number;
}

export interface AuroraRevisionsServer {
  url: string;
  id: number | string;
  table: string;
  column: string;
  token?: string;
  headers?: Record<string, string>;
}

export interface AuroraCommentReply {
  id: string;
  text: string;
  author?: string;
  at?: number;
}

export interface AuroraComment {
  id: string;
  text: string;
  author?: string;
  /** Epoch milliseconds. Import also accepts ISO 8601 strings with a time zone; stored data is validated on load. */
  at?: number;
  resolved?: boolean;
  replies?: AuroraCommentReply[];
}

export interface AuroraSearchPluginOptions {
  enabled?: boolean;
}

export interface AuroraLimitPluginOptions {
  mode?: 'characters' | 'words';
  max?: number;
  warnAt?: number;
  onLimit?: (stats: { count: number; max: number }) => void;
}

export interface AuroraRevisionsPluginOptions {
  max?: number;
  autoSnapshotMs?: number;
  docId?: string;
  storage?: AuroraStorage<AuroraRevision[]>;
  server?: AuroraRevisionsServer;
}

export interface AuroraCommentsPluginOptions {
  author?: string;
  docId?: string;
  storage?: AuroraStorage<AuroraComment[]>;
  onChange?: (list: AuroraComment[]) => void;
}

export type AuroraCitationStyle = 'numbered' | 'author-date' | 'apa' | 'mla' | 'chicago' | 'vancouver';

export interface AuroraCitationsPluginOptions {
  heading?: string | null;
  maxLength?: number;
  style?: AuroraCitationStyle;
}

export interface AuroraA11yCheckPluginOptions {
  minFontPx?: number;
  checks?: Record<string, boolean>;
  onReport?: ((report: AuroraA11yReport) => void) | null;
}

export interface AuroraDataTableOptions {
  header?: boolean;
  delimiter?: 'auto' | ',' | ';' | '\t';
  maxRows?: number;
  maxColumns?: number;
  maxCellLength?: number;
}

export interface AuroraAudioNoteOptions {
  documentLimitBytes?: number;
}

export interface AuroraMarkdownPluginOptions {
  liveConvert?: boolean;
  allowHtml?: boolean;
}

export interface AuroraTocPluginOptions {
  minLevel?: number;
  maxLevel?: number;
  numbered?: boolean;
}

export interface AuroraSectionNumbersPluginOptions {
  maxLevel?: number;
  separator?: string;
  prefix?: string;
  suffix?: string;
}

export interface AuroraTemplatesPluginOptions {
  index?: string;
  templates?: Array<{ id: string; name: string; thumb?: string; file: string }>;
  mode?: 'insert' | 'replace';
  base?: string | null;
  brandColor?: string;
  emailFrom?: string;
  emailTo?: string;
  /** Explicit URL for the lazy email export chunk, for a bundled or ESM page. */
  emailUrl?: string;
}

export interface AuroraFormsPluginOptions {
  defaultAction?: string;
  allowedTypes?: string[] | null;
  submit?: 'block' | 'event';
  privacy?: 'standard' | 'strict';
  allowExternal?: boolean;
  drafts?: boolean;
  templates?: boolean;
  /** Explicit URL for the lazy builder chunk, for a bundled or ESM page. */
  builderUrl?: string;
}

export interface AuroraFormsPluginApi {
  /** Resolves true when the builder opens; false for an invalid form or a chunk failure. */
  openBuilder(form?: HTMLFormElement): Promise<boolean>;
  insertForm(config?: any): HTMLFormElement | null;
  /** Resolves true when the builder opens for this form; false when it is not in the document. */
  editForm(form: HTMLFormElement): Promise<boolean>;
  elementAt(node: Node): HTMLElement | null;
  readForm(form: HTMLFormElement): any;
  forms(): HTMLFormElement[];
  actionInfo(url: string): any;
  validate(form: HTMLFormElement, opts?: { focus?: boolean; summary?: boolean }): any;
  serialize(form: HTMLFormElement): any;
  submit(form: HTMLFormElement): any;
  applyConditions(form: HTMLFormElement): void;
  schema(form: HTMLFormElement): any;
}

/** The standalone `forms-runtime` global that applies conditions and validates published forms. */
export interface AuroraFormsRuntime {
  attributes(form: HTMLFormElement | null): { action: string; method: 'get' | 'post'; target: '_self' | '_blank'; dir: '' | 'ltr' | 'rtl' | 'auto' };
  serialize(form: HTMLFormElement): ReturnType<AuroraFormsRuntime['attributes']> & { values: Record<string, string | string[]> };
  attach(root?: Document | Element): Document | Element | undefined;
  detach(root?: Document | Element): Document | Element | undefined;
  apply(root?: Document | Element): void;
  validate(form: HTMLFormElement, opts?: { focus?: boolean | 'summary'; summary?: boolean; container?: Element }): { valid: boolean; errors: any[] };
  submit(form: HTMLFormElement, opts?: any): any;
  pending(form: HTMLFormElement, on?: boolean, message?: string | boolean): void;
  settle(form: HTMLFormElement, ok?: boolean, message?: string): HTMLFormElement | null;
  parseCondition(raw: string): any;
  conditionHolds(form: HTMLFormElement, condition: any): boolean;
  setStrings(strings: Record<string, string>): void;
}

export interface AuroraBlocksPluginOptions {
  index?: string;
  blocks?: Array<{ id: string; name: string; file: string; icon?: string; mode?: 'locked' | 'inline' }>;
  tags?: string[];
  attrs?: Record<string, string[]>;
}

export interface AuroraMentionPluginOptions {
  users?: Array<{ id?: string | number; name: string; [key: string]: any }>;
  url?: string;
  minChars?: number;
  max?: number;
}

export interface AuroraDocumentIndexPluginOptions {
  /** Heading for the built index section; the localized "Index" by default. */
  heading?: string | null;
}

export interface AuroraTableOfFiguresPluginOptions {
  includeFigures?: boolean;
  includeTables?: boolean;
  /** Heading for the figure list; the localized "Figures" by default. */
  figuresHeading?: string | null;
  /** Heading for the table list; the localized "Tables" by default. */
  tablesHeading?: string | null;
}

/** One entry in the gallery media index, before or after normalisation. */
export interface AuroraGalleryItem {
  id: string;
  name: string;
  src: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface AuroraGalleryPluginOptions {
  /** Media index URL. Default `'plugins/media-library/content/index.json'`. */
  index?: string;
  /** Inline entries to use instead of fetching the index. */
  items?: AuroraGalleryItem[] | null;
}

export interface AuroraPrintMargin {
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
}

/** Three-column running header or footer slots. */
export interface AuroraPrintSlots {
  left?: string | null;
  center?: string | null;
  right?: string | null;
}

/** Per-page overrides for the first page or even pages. */
export interface AuroraPrintPageOverride {
  header?: string | AuroraPrintSlots | null;
  footer?: string | AuroraPrintSlots | null;
  pageNumbers?: boolean;
}

/** Print layout settings; the same shape as the editor's `print` option. */
export type AuroraPrintLayoutOptions = AuroraPrintOptions;

/** The resolved print layout that `options()` and `set()` return. */
export interface AuroraPrintLayoutState {
  pageSize: string;
  margin: Required<AuroraPrintMargin>;
  header: string | AuroraPrintSlots;
  footer: string | AuroraPrintSlots;
  pageNumbers: boolean;
  title: boolean;
  pageNumberFormat: string;
  pageNumberStart: number;
  firstPage: AuroraPrintPageOverride | null;
  evenPage: AuroraPrintPageOverride | null;
  author: string;
}

export interface AuroraPluginOptions {
  search?: AuroraSearchPluginOptions;
  limit?: AuroraLimitPluginOptions;
  revisions?: AuroraRevisionsPluginOptions;
  comments?: AuroraCommentsPluginOptions;
  citations?: AuroraCitationsPluginOptions;
  'a11y-check'?: AuroraA11yCheckPluginOptions;
  'data-table'?: AuroraDataTableOptions;
  'audio-note'?: AuroraAudioNoteOptions;
  markdown?: AuroraMarkdownPluginOptions;
  docx?: AuroraDocxPluginOptions;
  collab?: AuroraCollabPluginOptions;
  toc?: AuroraTocPluginOptions;
  'section-numbers'?: AuroraSectionNumbersPluginOptions;
  /** Alias of `'section-numbers'`; the named option wins when both are set. */
  sectionNumbers?: AuroraSectionNumbersPluginOptions;
  templates?: AuroraTemplatesPluginOptions;
  forms?: AuroraFormsPluginOptions;
  snippets?: AuroraBlocksPluginOptions;
  mention?: AuroraMentionPluginOptions;
  'document-index'?: AuroraDocumentIndexPluginOptions;
  'table-of-figures'?: AuroraTableOfFiguresPluginOptions;
  gallery?: AuroraGalleryPluginOptions;
  watermark?: AuroraWatermarkPluginOptions;
  'reading-time'?: AuroraReadingTimePluginOptions;
  'text-to-speech'?: AuroraTextToSpeechPluginOptions;
  'table-of-authorities'?: AuroraTableOfAuthoritiesPluginOptions;
  'print-layout'?: AuroraPrintLayoutOptions;
  /** Alias of `'print-layout'`; the named option wins when both are set. */
  printLayout?: AuroraPrintLayoutOptions;
  [name: string]: any;
}

export interface AuroraSearchOptions {
  /** Show the find button and bind Mod+F and Mod+H. Defaults to true. */
  enabled?: boolean;
}

export interface AuroraSearchFlags {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  regex?: boolean;
  selectionOnly?: boolean;
}

export interface AuroraSmartTypographyOptions {
  quotes?: boolean;
  dashes?: boolean;
  ellipsis?: boolean;
}

export type AuroraListNumbering = 'decimal' | 'lower-alpha' | 'upper-alpha' | 'lower-roman' | 'upper-roman';
export type AuroraListBullet = 'disc' | 'circle' | 'square' | 'none';

export interface AuroraListStyleOptions {
  start?: number | string;
  numbering?: AuroraListNumbering | '1' | 'a' | 'A' | 'i' | 'I';
  bullet?: AuroraListBullet;
  continue?: boolean;
}

export interface AuroraListStyleState {
  tag: 'ul' | 'ol';
  start?: number;
  numbering?: AuroraListNumbering;
  bullet?: AuroraListBullet;
}

export interface AuroraSpacingOptions {
  lineHeight?: string | number;
  letterSpacing?: string;
  wordSpacing?: string;
  marginBefore?: string;
  marginAfter?: string;
  firstLineIndent?: string;
}

export interface AuroraSpacingState {
  lineHeight: string;
  letterSpacing: string;
  wordSpacing: string;
  marginBefore: string;
  marginAfter: string;
  firstLineIndent: string;
}

export interface AuroraDateTimeOptions {
  mode?: 'date' | 'time' | 'datetime';
  date?: string;
  time?: string;
  value?: Date;
  locale?: string;
}

export interface AuroraWordcountOptions {
  /** Show the counter in the status bar. Defaults to true. */
  enabled?: boolean;
  /** Show the character count as well as the word count. Defaults to true. */
  chars?: boolean;
  /** Append the word count of the current selection. Defaults to true. */
  selection?: boolean;
  /** Called with the counts after every update. */
  onCount?: ((stats: AuroraWordcountStats) => void) | null;
}

export interface AuroraImageResizeOptions {
  /** Turn the overlay and its handles on or off. Defaults to true. */
  enabled?: boolean;
  /** Smallest width or height in pixels a resize can reach. Defaults to 24. */
  minSize?: number;
  /** Rotation step in degrees. Defaults to 15. */
  step?: number;
}

export interface AuroraImageSlotsOptions {
  /** Turn the slot outline and the click picker on or off. Defaults to true. */
  enabled?: boolean;
  /** Called with (slotName, url, ref) after a slot is replaced. */
  onPick?: ((slotName: string, url: string, ref: any) => void) | null;
}

export interface AuroraAltPromptOptions {
  /** Show the alt-text prompts. Defaults to true. */
  enabled?: boolean;
  /** Treat file-name-like alt text as missing. Defaults to true. */
  fileName?: boolean;
}

export interface AuroraDocsOptions extends AuroraCallbacks {
  /** Defaults to the container's id, or an instance name such as `aurora-1`. */
  id?: string | null;
  lang?: string;
  langPath?: string;
  /** Interface and document direction: 'ltr', 'rtl' or 'auto'. Default null follows lang: right-to-left languages such as ar, he, fa and ur get 'rtl'; an explicit value wins. */
  direction?: 'ltr' | 'rtl' | 'auto' | null;
  strings?: Record<string, string> | null;
  theme?: AuroraTheme;
  styles?: Record<string, string> | null;
  placement?: AuroraPlacement;
  autoHideToolbar?: boolean;
  sideToolbar?: 'expanded' | 'collapsed';
  /** Office-style tabbed toolbar: Home, Insert, Review, View, More. Requires placement: 'top'; overrides toolbarMenus and toolbarStyle. */
  ribbon?: boolean | AuroraRibbonOptions;
  /** Remember the active ribbon tab, minimized state, pinned toolbar, theme and toolbar layout per editor id. */
  persistUI?: boolean;
  /** Emoji tone and recent storage key prefix. An empty string, `false` or `null` keeps them in memory only. */
  charStoragePrefix?: string | false | null;
  /** On phones, auto moves the toolbar below the text. Defaults to 'top'. */
  mobileToolbar?: 'top' | 'bottom' | 'auto';
  /** Show the floating Format action above touch selections. Defaults to true on coarse pointers. */
  touchSelection?: boolean;
  /**
   * Show `notify()` messages as corner toasts in the Toastr style instead of in the status bar.
   * `true`, or `{ position, max, timeOut, container }`; `position` is `'top-right'` (the default),
   * `'bottom-right'`, `'top-left'` or `'bottom-left'`; `max` counts the cards in one corner and
   * stops at 6; `timeOut` is milliseconds or `{ ok, info, warning, error }`, and 0 keeps a card
   * until it is closed (errors stay by default); `container` is an element, selector, function or
   * shadow root for the stacks instead of the page body; `compact` uses the small two-row card;
   * `newestAtEdge` puts each new card at the corner edge; `history` keeps plain copies of recent
   * cards; `hub` shares a named manager and releases it on destroy or change; `onShow(card)` and
   * `onClose(card, reason)` run when a card enters or leaves. CSS variables in a custom theme's `styles` (such as
   * `--aurora-toast-bg-ok`) also style its cards. Defaults to false.
   */
  toasts?: boolean | AuroraToastOptions;
  /** Show a small floating format bar above a selection, on a touch or a fine pointer. Defaults to true. */
  selectionToolbar?: boolean;
  /** Show a small table/link toolbar above the caret. Defaults to true. */
  contextualTools?: boolean;
  /** `auto` folds trailing flat-bar commands into a More menu on narrow widths; `wrap` never folds. */
  toolbarOverflow?: 'auto' | 'wrap';
  /**
   * Exact toolbar order. Nested arrays are groups, separated by a divider:
   * `[['save'], ['bold', 'italic']]`. Strings at the top level share one group.
   */
  toolbar?: Array<string | string[]> | null;
  toolbarMenus?: boolean;
  toolbarStyle?: AuroraToolbarStyle;
  locked?: boolean;
  /**
   * The document language. `'plain'` turns the formatting, insert and code-view commands off and
   * writes one paragraph per line; `'email'` writes inline-styled markup a newsletter client can
   * render (no classes, ids, picture, video, audio or iframe; a removed player becomes a link to
   * its URL, or its poster image linked there, with a relative address resolved against the page).
   * Default `'html'`.
   */
  markup?: AuroraMarkup;
  features?: Record<string, boolean>;
  shortcuts?: AuroraShortcutOptions;
  colors?: string[];
  fonts?: AuroraFont[];
  externalFonts?: AuroraExternalFont[];
  fontSizes?: number[];
  fontUnits?: string[];
  blockTypes?: string[];
  classes?: string[];
  /**
   * Quick links offered in the link dialog. A pick fills the type, URL and label, and the entry's
   * `title` and `target` when it has them; an entry whose type the profile forbids is disabled.
   */
  links?: Array<{ label: string; url: string; title?: string; target?: '_self' | '_blank' }>;
  /** Link types each profile can carry. Defaults: HTML all four, email web and email, plain none. */
  markupLinkTypes?: AuroraLinkPolicy | null;
  /** Turn a pasted or typed URL, email address or phone number into a typed link. Default true. */
  autolink?: boolean;
  icons?: Record<string, string>;
  /**
   * Folder the icon files are fetched from. The shipped default `'icons/'` is resolved against the
   * editor's own script (so a CDN or node_modules import still finds it); an explicit path stays
   * page-relative.
   */
  iconPath?: string;
  /**
   * Where the icon set comes from. `null` (default) loads `<iconPath>/sprite.svg` — one request for
   * the whole set; `false` loads one file per icon; a string points at another sprite. A name the
   * sprite does not carry falls back to its own file.
   */
  iconSprite?: string | false | null;
  /**
   * `ready()` waits at most this long (ms) for the first bar's icons, then fills them in when they
   * arrive. Default 2000; 0 waits indefinitely.
   */
  iconPreloadMs?: number;
  /** Warm the icons of commands the current bar does not draw, when the page is idle. Default true. */
  iconPrefetch?: boolean;
  /** How many of those icons to warm. Default 24. */
  iconPrefetchMax?: number;
  placeholder?: string;
  /**
   * Accessible name for this editor's group, so a page with several editors can tell them apart.
   * Defaults to the container's `aria-label` or `aria-labelledby`.
   */
  label?: string | null;
  /**
   * `create()` only: build this editor the first time it scrolls into view instead of immediately.
   * The first editor in a call is always built now, because the promise carries it.
   */
  initOnVisible?: boolean;
  minHeight?: string;
  maxHeight?: string | null;
  initialContent?: string | null;
  sanitize?: AuroraSanitizeOverrides;
  /** Opt-in: report content dropped by the sanitiser on load, setHTML, save and sanitize(). Default false. */
  warnSanitizeLoss?: boolean;
  history?: number;
  contextMenu?: boolean;
  warnUnsaved?: boolean;
  /**
   * Ask before a `setMarkup()` switch that would discard formatting. `true` uses a native
   * `window.confirm()`; `'dialog'` uses the editor's own dialog and makes `requestMarkup()` the
   * awaitable path. A function may return a boolean or a promise (use `requestMarkup()` for a
   * promise). Defaults to false.
   */
  confirmMarkup?: boolean | 'dialog' | ((change: AuroraMarkupChange, editor: AuroraDocs) => boolean | Promise<boolean>);
  plugins?: Array<string | AuroraPlugin>;
  /** Plugin scripts to load after the editor is running (for features not needed on first paint). */
  lazyPlugins?: string[];
  pluginOptions?: AuroraPluginOptions;
  /** Find and replace, with Mod+F and Mod+H. Built into the core; on unless disabled. */
  search?: AuroraSearchOptions;
  /** Opt-in smart typography while typing: curly quotes, en/em dashes and ellipsis. Off by default. */
  smartTypography?: boolean | AuroraSmartTypographyOptions;
  /** The word and character counter in the status bar. */
  wordcount?: AuroraWordcountOptions;
  /** Click an image to resize and rotate it. */
  imageResize?: AuroraImageResizeOptions;
  /** Replace an image marked with data-aurora-slot from the file manager. */
  imageSlots?: AuroraImageSlotsOptions;
  /** Ask for alt text on images that have none. */
  altPrompt?: AuroraAltPromptOptions;
  codeView?: AuroraCodeViewOptions;
  save?: AuroraSaveOptions;
  autosave?: AuroraAutosaveOptions | null;
  drafts?: boolean | AuroraDraftsOptions | null;
  dialog?: AuroraDialogOptions;
  fileManager?: AuroraFileManagerOptions;
  /** Page setup for print() and printPreview(). Null uses the browser defaults. */
  print?: AuroraPrintOptions | null;
  /** Document title used by print headers and PDF bookmarks; falls back to `id`. */
  title?: string | null;
}

export interface AuroraPrintOptions {
  /** A CSS page size: 'A4', 'letter', '210mm 297mm'… */
  pageSize?: string;
  margin?: string | AuroraPrintMargin;
  /** Running header text or slots. {title}, {date}, {url} and {author} are replaced. */
  header?: string | AuroraPrintSlots | null;
  /** Running footer text or slots. */
  footer?: string | AuroraPrintSlots | null;
  /** Print page numbers on every page. */
  pageNumbers?: boolean;
  /** Page number template with {page}, {pages} and {total}; default 'Page {page} of {pages}'. */
  pageNumberFormat?: string;
  /** Number on the first page; default 1. */
  pageNumberStart?: number;
  /** Overrides for page 1, including whether its page number shows. */
  firstPage?: AuroraPrintPageOverride | null;
  /** Header, footer and page number overrides for even pages. */
  evenPage?: AuroraPrintPageOverride | null;
  /** PDF author metadata and the {author} token. */
  author?: string | null;
  /** Print the document title in the header when no header is set. */
  title?: boolean;
}

export interface AuroraRibbonTab {
  id: string;
  label: string;
  /** Command names in display order. */
  members: string[];
}

export interface AuroraRibbonOptions {
  /** Replaces the default Home/Insert/Review/View/More tabs. */
  tabs?: AuroraRibbonTab[];
  /** Commands kept in the always-visible Quick Access strip. Defaults to search, save, undo, redo. */
  quickAccess?: string[] | false;
  /** Start with only the tab strip and Quick Access visible. */
  minimized?: boolean;
  /** On phone widths, start with panels collapsed until a tab is chosen. Defaults to false. */
  autoMinimize?: boolean;
}

export interface AuroraCommand {
  name: string;
  label?: string;
  text?: string;
  icon?: string;
  group?: string;
  type?: 'button' | 'font' | 'block' | string;
  shortcut?: string;
  hidden?: boolean;
  handlesCode?: boolean;
  /**
   * Keep this command on while the editor is read-only. Use it for a panel that can move the
   * document out of the locked state, such as the workflow commands. Off by default: read-only
   * disables every command except the view-only ones.
   */
  keepWhenReadOnly?: boolean;
  /**
   * Keep this command available in `markup: 'plain'`. Plain text runs only commands that opt in
   * this way, so a plugin command that inserts markup stays off unless it says otherwise.
   */
  plainSafe?: boolean;
  /** Put a plugin command on this ribbon tab instead of Home. */
  ribbonTab?: string;
  /** Override the caption group on the ribbon. */
  ribbonGroup?: string;
  /** Sort position inside the ribbon tab. Lower comes first. */
  ribbonOrder?: number;
  /** Put a plugin command in this flat-toolbar command group, for example `'view'`. */
  toolbarGroup?: string;
  /** Place a plugin command directly before this command on the flat toolbar. */
  toolbarBefore?: string;
  /** Place a plugin command directly after this command on the flat toolbar. */
  toolbarAfter?: string;
  /** Sort position inside `toolbarGroup`. Lower comes first. */
  toolbarOrder?: number;
  /** Keep this command off the built-in flat toolbar while leaving it in the ribbon and menus. */
  defaultToolbar?: boolean;
  /** Show only in a contextual ribbon tab: 'table', 'image' or 'link'. */
  contextual?: 'table' | 'image' | 'link';
  run?: (editor: AuroraDocs, event?: Event | null, arg?: any) => void;
  active?: (editor: AuroraDocs) => boolean;
  enabled?: (editor: AuroraDocs) => boolean;
  popover?: (editor: AuroraDocs) => HTMLElement;
}

export type AuroraContextMenuItem =
  | { label: string; run: () => void; disabled?: boolean; icon?: string }
  | { sep: true }
  | { title: string }
  | { node: Node };

export interface AuroraPasteContext {
  html: string;
  text: string;
  event: ClipboardEvent;
  plain: boolean;
  handled?: boolean;
}

export interface AuroraModalApi {
  body: HTMLElement;
  foot: HTMLElement;
  editor: AuroraDocs;
  close: (result?: any) => void;
}

export type AuroraModalBuilder = (api: AuroraModalApi, opts?: any) => void;

export interface AuroraFileAsset {
  src: string;
  url?: string;
  filename?: string;
  title?: string;
  alt?: string;
  type?: string;
  [key: string]: any;
}

export interface AuroraUser {
  id?: string | number;
  name: string;
  [key: string]: any;
}

/** Payloads of the built-in events. Plugins may emit any other name. */
export interface AuroraEventMap {
  ready: AuroraDocs;
  change: { html: string };
  contentload: { html: string };
  state: { dirty: boolean };
  save: { html: string; response?: any };
  sanitizeloss: { source: string; report: AuroraSanitizeReport };
  saveconflict: AuroraSaveConflict;
  savereload: { html: string; etag: string | null };
  savecopy: { id: string; html: string; response?: any };
  remotesave: { etag: string | null; html: string; id: string };
  data: { key: string; value: any };
  focus: AuroraDocs;
  blur: AuroraDocs;
  modechange: AuroraMode;
  fullscreen: { on: boolean };
  readonly: { on: boolean };
  locked: { on: boolean };
  wordcount: string;
  mention: AuroraUser;
  pluginsloaded: { names: string[] };
  /** Icons could not be fetched: the toolbar shows its text labels instead of empty boxes. */
  iconsfailed: { names: string[] };
  pluginunloaded: { name: string };
  'plugin-active': { name: string; api?: any };
  'plugin-inactive': { name: string };
  'gallery:insert': { ids: string[] };
  'print-layout:change': { config: AuroraPrintLayoutState };
  markupclipboard: { from: AuroraMarkup; to: AuroraMarkup; change: AuroraMarkupChange | null };
  destroy: AuroraDocs;
  [name: string]: any;
}

/* ---------------------------------------------------------------------------------------------
 * Plugin APIs: `getPlugin(name)` returns the object the plugin's init() returned, typed by one
 * interface per shipped plugin. Shapes follow docs/API.md; `npm run typecheck` checks them.
 * -------------------------------------------------------------------------------------------*/

export interface AuroraSnippetBlock {
  id: string;
  name: string;
  file: string;
  icon?: string;
  mode?: string;
}

export interface AuroraSnippetsPluginApi {
  blocks(): Promise<AuroraSnippetBlock[]>;
  insert(id: string): Promise<boolean>;
  refresh(): void;
}

export interface AuroraCollabPluginOptions {
  room?: string;
  /** WebSocket relay URL. Omit to use BroadcastChannel between same-origin tabs. */
  url?: string | null;
  name?: string;
  client?: string;
  color?: string;
  debounce?: number;
  /** Optional REST snapshot endpoint; GET loads the latest, POST stores it. */
  endpoint?: string | null;
  /** Bearer token or a function returning one; also appended to the WebSocket URL. */
  token?: string | null | ((context: { room: string }) => string | null);
  /** CSRF token (or a function returning one) sent as X-Aurora-CSRF for cookie-session snapshots. */
  csrf?: string | null | (() => string | null);
  saveDebounce?: number;
  onStatus?: (connected: boolean, context: { room: string; client: string }) => void;
}

/** Optional real-time collaboration adapter. */
export interface AuroraCollabPluginApi {
  connected(): boolean;
  observer(): boolean;
  peers(): Array<{ user: { name: string; color: string }; offset: number | null }>;
  snapshot(): { rev: number; html: string; markup?: AuroraMarkup };
  rev(): number;
  pending(): number;
  conflict(): boolean;
  resolve(): boolean;
  status(): 'connected' | 'offline' | 'conflict';
  close(): void;
}

export interface AuroraOutlinePluginApi {
  open(): void;
  close(): void;
  toggle(): void;
  refresh(): void;
  headings(): string[];
}

export interface AuroraOfflineConflictInfo {
  server: Record<string, unknown>;
  local: string;
  rev: number;
  baseRev: number;
  key: string;
}

export interface AuroraOfflineOutboxEntry {
  id: string;
  key: string;
  endpoint: string;
  body: string;
  origins: string[];
  rev: number;
  baseRev: number;
  attempts: number;
  maxAttempts: number;
  at: number;
}

export interface AuroraOfflineStorageInfo {
  usage: number | null;
  quota: number | null;
  share: number | null;
  quotaShare: number;
  persisted: boolean;
  evicted: boolean;
  full: boolean;
}

export interface AuroraOfflinePluginApi {
  status(): 'saved' | 'pending' | 'locked' | 'conflict' | 'quota' | 'evicted';
  pending(): boolean;
  conflict(): boolean;
  conflictInfo(): AuroraOfflineConflictInfo | null;
  attempts(): number;
  outbox(): Promise<AuroraOfflineOutboxEntry | null>;
  storageInfo(): Promise<AuroraOfflineStorageInfo>;
  resolveSync(strategy: 'local' | 'server' | 'merge'): Promise<'local' | 'server' | 'merge'>;
  save(): Promise<boolean>;
  load(): Promise<{ html: string; at: number; pending: boolean } | null>;
  clear(): Promise<void>;
  sync(): Promise<boolean>;
  registerWorker(cfg?: string | { url: string; scope?: string }): Promise<boolean>;
  registerBackgroundSync(): Promise<boolean>;
  encrypted(): boolean;
  locked(): boolean;
}

export interface AuroraDocxPluginOptions {
  /** 'replace' (default) replaces the document on import; 'insert' keeps it and inserts below. */
  mode?: 'replace' | 'insert';
  filename?: string;
}

/** Word .docx import and export. */
export interface AuroraDocxImportReport {
  headings: number;
  paragraphs: number;
  lists: number;
  tables: number;
  images: number;
  dropped: string[];
}

export interface AuroraDocxExportIssue {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

export interface AuroraDocxExportReport {
  lang: string;
  issues: AuroraDocxExportIssue[];
}

export interface AuroraDocxPluginApi {
  importBuffer(buffer: ArrayBuffer | Uint8Array): Promise<string>;
  importFile(file: File): Promise<string>;
  exportBuffer(exportOpts?: { gate?: 'off' | 'warn' | 'block' }): Promise<Uint8Array>;
  exportFile(name?: string, exportOpts?: { gate?: 'off' | 'warn' | 'block' }): Promise<Uint8Array>;
  importReport(): AuroraDocxImportReport | null;
  exportReport(html?: string): AuroraDocxExportReport;
}

export interface AuroraMarkdownPluginApi {
  toMarkdown(html?: string): string;
  fromMarkdown(markdown: string): string;
  importMarkdown(markdown: string): void;
}

export interface AuroraTocEntry {
  level: number;
  text: string;
  id: string;
  number: string;
}

export interface AuroraTocPluginApi {
  entries(): AuroraTocEntry[];
  refresh(): AuroraTocPluginApi;
  insert(): boolean;
  remove(): number;
}

export interface AuroraSectionNumber {
  level: number;
  text: string;
  id: string;
  number: string;
}

export interface AuroraSectionTarget extends AuroraSectionNumber {
  label: string;
}

export interface AuroraBrokenReference {
  href: string;
  text: string;
}

export interface AuroraSectionNumbersPluginApi {
  enabled(): boolean;
  numbers(): AuroraSectionNumber[];
  targets(): AuroraSectionTarget[];
  apply(): boolean;
  clear(): boolean;
  renumber(): boolean;
  insertReference(indexOrId: number | string): boolean;
  broken(): AuroraBrokenReference[];
}

export interface AuroraRevisionStructureChange {
  tag: string;
  before: number;
  after: number;
}

export interface AuroraRevisionAttributeChange {
  tag: string;
  attribute: string;
  before: string | null;
  after: string | null;
}

export interface AuroraRevisionStructure {
  blocks: AuroraRevisionStructureChange[];
  formatting: AuroraRevisionStructureChange[];
  attributes: AuroraRevisionAttributeChange[];
}

export interface AuroraRevisionsPluginApi {
  snapshot(label?: string | null): Promise<any>;
  list(): AuroraRevision[];
  restore(id: string): Promise<any>;
  compare(a: string, b: string): Promise<{ segments: any[]; added: number; removed: number; structure: AuroraRevisionStructure }>;
  remove(id: string): Promise<any>;
  refresh(): Promise<AuroraRevision[]>;
  ready: Promise<AuroraRevision[]>;
}

export interface AuroraCommentSummaryEntry {
  id: string;
  text: string;
  author: string;
  at: number;
  resolved: boolean;
  quote: string;
}

export interface AuroraCommentSummary {
  docId: string;
  total: number;
  open: number;
  resolved: number;
  comments: AuroraCommentSummaryEntry[];
}

export interface AuroraCommentsPluginApi {
  add(text: string, opts?: { author?: string }): string | null;
  reply(id: string, text: string, replyAuthor?: string): AuroraCommentReply | null;
  removeReply(id: string, replyId: string): boolean;
  list(): AuroraComment[];
  remove(id: string): boolean;
  resolve(id: string): boolean;
  count(): number;
  summary(): AuroraCommentSummary;
  exportMarkdown(): string;
  exportJSON(): string;
  download(filename?: string): string | false;
}

export interface AuroraLimitPluginApi {
  count(): number;
  remaining(): number;
  max(): number;
}

export interface AuroraSpellcheckPluginApi {
  enabled(): boolean;
  setEnabled(on: boolean): void;
  toggle(): void;
}

export interface AuroraBlockOutlinesPluginApi {
  enabled(): boolean;
  setEnabled(on: boolean): void;
  toggle(): void;
}

export interface AuroraSpreadsheetPastePluginApi {
  enabled(): boolean;
  setEnabled(on: boolean): void;
  detect(html: string): 'Microsoft Excel' | 'LibreOffice Calc' | 'Google Sheets' | 'Apple Numbers' | null;
  convert(html: string): string;
}

export interface AuroraMapPlace {
  name: string;
  lat: number;
  lon: number;
}

export interface AuroraMapPluginApi {
  insertMap(lat: number, lon: number, opts?: { zoom?: number; width?: number; height?: number }): void;
  search(text: string): Promise<AuroraMapPlace[]>;
  tileUrl(lat: number, lon: number, zoom: number): string;
  mapUrl(lat: number, lon: number, zoom: number): string;
}

export interface AuroraSeoPreview {
  title: string;
  url: string;
  description: string;
}

export interface AuroraSeoIssue {
  level: string;
  message: string;
  el?: Element | null;
}

export interface AuroraSeoReport {
  errors: AuroraSeoIssue[];
  warnings: AuroraSeoIssue[];
  words: number;
  h1Count: number;
  metadata?: any;
  preview?: AuroraSeoPreview | null;
  failed?: boolean;
}

export interface AuroraSeoPluginApi {
  run(): Promise<AuroraSeoReport>;
  clear(): void;
  visible(): boolean;
  setVisible(on: boolean): void;
  preview(): AuroraSeoPreview | null;
  setOption(name: string, value: any): void;
}

export interface AuroraSlashCommand {
  id: string;
  label: string;
  keywords?: string;
  run?(editor: AuroraDocs): void;
}

export interface AuroraSlashPluginApi {
  commands(): Array<{ id: string; label: string }>;
  add(command: AuroraSlashCommand): void;
  remove(id: string): void;
  close(): void;
}

export interface AuroraLinkSuggestion {
  title: string;
  url: string;
}

export interface AuroraLinkSuggestPluginApi {
  setPages(pages: AuroraLinkSuggestion[]): void;
  search(text: string): Promise<AuroraLinkSuggestion[]>;
}

export interface AuroraFootnote {
  n: number;
  text: string;
}

export interface AuroraFootnotesPluginApi {
  notes(): AuroraFootnote[];
  insert(text: string): boolean;
  edit(n: number): boolean;
  remove(n: number): boolean;
  renumber(): void;
}

export interface AuroraLinkCheckReport {
  broken: any[];
  unsafe: any[];
  unknown: any[];
  /** Links whose type the markup profile cannot carry. */
  policy: any[];
  /** Site links to a page the index shows as not published. */
  draft: any[];
  /** Site links whose address has no page in the index. */
  missing: any[];
  /** How many links passed. */
  ok: number;
}

export interface AuroraLinkCheckPluginApi {
  run(options?: { remote?: boolean }): Promise<AuroraLinkCheckReport>;
  clear(): void;
}

export interface AuroraA11yReport {
  errors: any[];
  warnings: any[];
}

export interface AuroraA11yCheckPluginApi {
  run(): Promise<AuroraA11yReport>;
  clear(): void;
  setOption(name: string, value: any): void;
}

export interface AuroraDirectionPluginApi {
  setBlockDir(dir: 'ltr' | 'rtl' | 'auto' | null): void;
  setDocumentDir(dir: 'ltr' | 'rtl' | null): void;
  blockDir(): 'ltr' | 'rtl' | 'auto' | '';
}

export interface AuroraCodeLangPluginApi {
  languages(): Array<{ id: string; label: string }>;
  getLanguage(): string;
  setLanguage(id: string): void;
}

export interface AuroraCellStylePluginApi {
  apply(styles: Record<string, string>): void;
  clear(): void;
}

export interface AuroraGoogleFontsPluginApi {
  addFamily(name: string): void;
  families(): string[];
  urlFor(name: string): string;
}

export interface AuroraContentMeta {
  slug: string;
  excerpt: string;
  canonical: string;
  socialImage: string;
  tags: string[];
}

export interface AuroraContentMetaPluginApi {
  get(): AuroraContentMeta;
  set(values: Partial<AuroraContentMeta>): boolean;
  asJSON(): AuroraContentMeta;
  /** The shared term list from cms.taxonomy, merged with the configured terms. */
  terms(): string[];
  /** Replaces cms.taxonomy.terms; false for a value that is not a list of up to 100 strings. */
  setTerms(values: string[]): boolean;
}

export interface AuroraMediaLibraryItem {
  id: string;
  name: string;
  src: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
}

export interface AuroraMediaLibraryPluginApi {
  items(): Promise<AuroraMediaLibraryItem[]>;
  insert(id: string): Promise<boolean>;
  refresh(): Promise<AuroraMediaLibraryItem[]>;
}

export interface AuroraWorkflowEntry {
  at: string;
  from: string;
  to: string;
  note: string;
}

export interface AuroraWorkflowState {
  status: 'draft' | 'in-review' | 'scheduled' | 'published';
  publishAt: string;
  reviewer: string;
  note: string;
  audit: AuroraWorkflowEntry[];
}

export interface AuroraWorkflowPluginApi {
  get(): AuroraWorkflowState;
  set(patch: Partial<AuroraWorkflowState>): boolean;
  status(): AuroraWorkflowState['status'];
  publish(): boolean;
  history(): AuroraWorkflowEntry[];
  /** True while the workflow holds the editor read-only for a status such as in-review. */
  locked(): boolean;
}

export interface AuroraContentLinksPage {
  id: string;
  title: string;
  path: string;
  status?: string;
  summary?: string;
}

export interface AuroraContentLinksPluginApi {
  pages(): Promise<AuroraContentLinksPage[]>;
  insert(id: string): Promise<boolean>;
  refresh(): Promise<AuroraContentLinksPage[]>;
}

export interface AuroraSlugHistoryEntry {
  from: string;
  to: string;
  at: string;
}

export interface AuroraSlugHistoryPluginApi {
  current(): string;
  history(): AuroraSlugHistoryEntry[];
  redirects(): Array<{ from: string; to: string }>;
  /** Server redirect rules in the given format; 'htaccess' is the default. */
  rules(format?: 'htaccess' | 'nginx' | 'json'): string;
  reset(): void;
}

export interface AuroraTranslationVersion {
  locale: string;
  id: string;
  title: string;
  url: string;
}

export interface AuroraTranslationsState {
  source: string;
  versions: AuroraTranslationVersion[];
}

export interface AuroraTranslationsPluginApi {
  get(): AuroraTranslationsState;
  set(value: Partial<AuroraTranslationsState>): boolean;
  link(entry: Partial<AuroraTranslationVersion>): boolean;
  unlink(locale: string): boolean;
  locales(): string[];
}

export interface AuroraRelationsItem {
  id: string;
  title: string;
  path: string;
}

export interface AuroraRelationsPluginApi {
  get(): AuroraRelationsItem[];
  set(list: AuroraRelationsItem[]): boolean;
  add(id: string): Promise<boolean>;
  remove(id: string): boolean;
  items(): Promise<AuroraRelationsItem[]>;
}

export interface AuroraPublishQueueEntry {
  id: string;
  title: string;
  publishAt: string;
  status: 'draft' | 'in-review' | 'scheduled' | 'published';
  /** Set by the worker with `--update-queue`, or by the host: when the page went out. */
  publishedAt?: string;
  url?: string;
}

export interface AuroraPublishQueuePluginApi {
  list(): Promise<AuroraPublishQueueEntry[] | null>;
  due(now?: Date): Promise<AuroraPublishQueueEntry[] | null>;
  refresh(): Promise<AuroraPublishQueueEntry[] | null>;
  notify(): Promise<boolean>;
}

export interface AuroraPreviewPluginApi {
  html(): string;
  open(): void;
}

export interface AuroraMediaFile {
  id: string;
  name: string;
  src: string;
  kind: 'pdf' | 'video' | 'audio';
  description?: string;
}

export interface AuroraMediaFilesPluginApi {
  items(): Promise<AuroraMediaFile[]>;
  insert(id: string): Promise<boolean>;
  refresh(): Promise<AuroraMediaFile[]>;
}

export interface AuroraSitemapRow {
  path: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
  title?: string;
}

export interface AuroraSitemapPluginApi {
  pages(): Promise<AuroraSitemapRow[]>;
  xml(siteUrl?: string): string;
  rss(siteUrl?: string): string;
  refresh(): Promise<AuroraSitemapRow[]>;
}

export interface AuroraMentionPluginApi {
  users: AuroraUser[];
  setUsers(users: AuroraUser[]): void;
  close(): void;
}

export interface AuroraTemplateCustom {
  id: string;
  name: string;
  required: string[];
}

export interface AuroraTemplateCustomExport {
  version: number;
  exportedAt: string;
  templates: Array<{ id: string; name: string; html: string; required: string[] }>;
}

export interface AuroraTemplateImportResult {
  imported: number;
  skipped: number;
  error?: string;
}

export interface AuroraTemplateEmailOptions {
  subject?: string;
  preheader?: string;
  dark?: boolean;
  lang?: string;
  palette?: Record<string, string>;
  stack?: boolean;
}

export interface AuroraTemplateEmailReport {
  merges: number;
  images: number;
  links: number;
  data: number;
  local: number;
  bytes: number;
}

export interface AuroraTemplatesPluginApi {
  open(): void;
  list(): Promise<any[]>;
  customTemplates(): AuroraTemplateCustom[];
  saveSelection(name?: string, required?: string[], html?: string): AuroraTemplateCustom | null;
  removeCustom(id: string): boolean;
  exportCustom(): AuroraTemplateCustomExport;
  importCustom(data: string | AuroraTemplateCustomExport): AuroraTemplateImportResult;
  fill(html: string, values: Record<string, string>): string;
  placeholders(html: string): string[];
  emailHTML(html: string, name?: string, opts?: AuroraTemplateEmailOptions): string;
  emailStyles(theme: boolean | 'light' | 'dark', overrides?: Record<string, string>): Record<string, Record<string, string>>;
  emailText(html: string): string;
  emailEML(html: string, subject?: string, text?: string): string;
  emailTags(html: string, values?: Record<string, string>): string;
  emailReport(html: string): AuroraTemplateEmailReport;
  emailClasses: string[];
}

export interface AuroraThemeSelectPluginApi {
  themes(): Array<{ id: string; label: string }>;
  current(): string;
  set(id: string): boolean;
}

export interface AuroraWordcountStats {
  words: number;
  characters: number;
  selectedWords: number;
}

export interface AuroraOfficePastePluginApi {
  convert(html: string, opts?: Record<string, any>): string;
}

export interface AuroraTrackChangeOptions {
  author?: string;
}

export interface AuroraTrackChangesPluginApi {
  enabled(): boolean;
  setEnabled(on: boolean): boolean;
  toggle(): boolean;
  changes(options?: string | AuroraTrackChangeOptions): Element[];
  authors(): Array<{ author: string; count: number }>;
  accept(el: Element): void;
  reject(el: Element): void;
  acceptAll(options?: string | AuroraTrackChangeOptions): void;
  rejectAll(options?: string | AuroraTrackChangeOptions): void;
  next(options?: string | AuroraTrackChangeOptions): Element | null;
  prev(options?: string | AuroraTrackChangeOptions): Element | null;
  clearEmptyMarks(): void;
}

export interface AuroraSpecialChar {
  char: string;
  name: string;
  group: string;
}

export interface AuroraSpecialCharsPluginApi {
  groups(): string[];
  search(query?: string): AuroraSpecialChar[];
  insert(char: string): boolean;
}

export interface AuroraTab {
  title?: string;
  body?: string;
}

export interface AuroraTabsPluginApi {
  insert(tabs?: AuroraTab[]): HTMLElement;
  readonly maxTabs: number;
}

export interface AuroraDocumentIndexEntry {
  term: string;
  count: number;
  ids: string[];
}

export interface AuroraDocumentIndexPluginApi {
  mark(term?: string): boolean;
  markAll(term?: string): number;
  entries(): AuroraDocumentIndexEntry[];
  build(): boolean;
  /** True when a built index no longer matches the marked terms. */
  stale(): boolean;
}

export interface AuroraFigureEntry {
  kind: 'figure' | 'table';
  n: number;
  id: string;
  caption: string;
  label: string;
}

export interface AuroraTableOfFiguresPluginApi {
  entries(): AuroraFigureEntry[];
  build(): boolean;
  /** True when built lists no longer match the figures and tables. */
  stale(): boolean;
}

export interface AuroraGalleryPluginApi {
  items(): Promise<AuroraGalleryItem[]>;
  insert(ids: string | string[], caption?: string): Promise<boolean>;
  refresh(): Promise<AuroraGalleryItem[] | null>;
}

export interface AuroraAnchor {
  id: string;
  tag: string;
  label: string;
}

export interface AuroraAnchorsPluginApi {
  anchors(): AuroraAnchor[];
  insert(name: string): boolean;
  link(name: string, text?: string): boolean;
  goTo(name: string): boolean;
  remove(name: string): boolean;
}

export interface AuroraPrintLayoutPluginApi {
  options(): AuroraPrintLayoutState;
  /** Validates, stores and applies new settings; returns the full settings. */
  set(values: Partial<AuroraPrintLayoutOptions>): AuroraPrintLayoutState;
  preview(): Window | null;
  print(): void;
}


export interface AuroraWatermarkState {
  text: string;
  color: string;
  size: number;
  angle: number;
  /** Whole-mark opacity, 0.03 to 0.8; default 0.14. */
  opacity: number;
  /** Repeat the mark in a 3x3 grid across the page. */
  repeat: boolean;
  /** Optional logo URL or data:image URL, or null for a text-only mark. */
  image: string | null;
}

export interface AuroraWatermarkPluginOptions {
  text?: string;
  color?: string;
  size?: number;
  angle?: number;
  opacity?: number;
  repeat?: boolean;
  image?: string | null;
}

export interface AuroraWatermarkPluginApi {
  set(text: string, options?: Partial<AuroraWatermarkState>): AuroraWatermarkState | null;
  get(): AuroraWatermarkState | null;
  clear(): AuroraWatermarkState | null;
}

export type AuroraQrCodeLevel = 'L' | 'M' | 'Q' | 'H';

export interface AuroraQrCodeOptions {
  caption?: string;
  size?: number;
  level?: AuroraQrCodeLevel;
}

export interface AuroraQrCodePluginApi {
  matrix(text: string, options?: { level?: AuroraQrCodeLevel }): boolean[][];
  svg(text: string, options?: { margin?: number; level?: AuroraQrCodeLevel }): string;
  dataUrl(text: string, options?: { level?: AuroraQrCodeLevel }): string;
  insert(text: string, options?: AuroraQrCodeOptions): HTMLElement | null;
  edit(target?: Element): boolean;
  encodePreset(type: string, fields?: Record<string, any>): string | null;
  parsePreset(text: string): { type: string; text: string; [key: string]: any };
  readonly maxBytes: number;
  maxBytesFor(level?: AuroraQrCodeLevel): number;
}

export interface AuroraTimelineEvent {
  date?: string;
  title?: string;
  body?: string;
}

export interface AuroraTimelineOptions {
  heading?: string;
  /** Sort events ascending by date; blank dates stay last. */
  sort?: boolean;
}

export interface AuroraTimelinePluginApi {
  parse(text: string): AuroraTimelineEvent[];
  insert(events: Array<AuroraTimelineEvent | string> | string, options?: AuroraTimelineOptions): HTMLElement | null;
  edit(target?: Element): boolean;
}

export interface AuroraReadingTimePluginOptions {
  wordsPerMinute?: number;
  /** CSS selector where counting stops; content at and after the first match is ignored. */
  stopAt?: string | null;
}

export interface AuroraReadingTimeStats {
  words: number;
  characters: number;
  minutes: number;
  seconds: number;
}

export interface AuroraReadingTimePluginApi {
  stats(): AuroraReadingTimeStats;
  show(): AuroraReadingTimePluginApi;
  hide(): AuroraReadingTimePluginApi;
  toggle(): boolean;
  visible(): boolean;
  refresh(): void;
}

export interface AuroraTextToSpeechVoice {
  name: string;
  lang: string;
}

export interface AuroraTextToSpeechPluginApi {
  open(): boolean;
  close(): boolean;
  speak(text?: string): boolean;
  pause(): boolean;
  resume(): boolean;
  stop(): boolean;
  supported(): boolean;
  voices(): AuroraTextToSpeechVoice[];
  chunks(text: string): string[];
  current(): string;
  voice(): string | null;
  setVoice(name: string | null): string | null;
  rate(): number;
  setRate(value: number): number;
  state(): 'idle' | 'speaking' | 'paused';
}

export interface AuroraTextToSpeechPluginOptions {
  /** Speaking rate, 0.5 to 2; default 1. */
  rate?: number;
}

export interface AuroraSignOffFields {
  name: string;
  role?: string;
  date?: string;
  note?: string;
  signature?: string;
  /** Full ISO date-time with seconds and a time zone (`Z` or `±hh:mm`); defaults to now when a signature is given. */
  signedAt?: string;
}

export interface AuroraSignOffPluginApi {
  insert(fields: AuroraSignOffFields): HTMLElement | null;
  edit(target?: Element): boolean;
}

export interface AuroraCitationSource {
  n: number;
  text: string;
}

export interface AuroraCitationsPluginApi {
  /** Imported BibTeX/RIS metadata persists in localStorage across reloads. */
  parse(text: string): { source?: string; error?: true };
  parseBibTeX(text: string): string[];
  parseRIS(text: string): string[];
  parseMany(text: string): { sources?: string[]; error?: true };
  sources(): AuroraCitationSource[];
  cite(source: string, locator?: string): boolean;
  citeMany(sources: string[], locator?: string): number;
  importMany(text: string, locator?: string): number;
  exportBibTeX(): string;
  exportRIS(): string;
  clearSavedMetadata(): number;
  styles(): AuroraCitationStyle[];
  rebuild(): void;
}

export interface AuroraDictationPluginApi {
  open(): boolean;
  close(): boolean;
  start(): boolean;
  stop(): boolean;
  supported(): boolean;
  state(): 'idle' | 'listening';
  transcript(): string;
  clearTranscript(): boolean;
  insert(text?: string): boolean;
}

export interface AuroraDataTableData {
  columns: string[];
  rows: string[][];
  header: boolean;
}

export interface AuroraDataTableParseResult extends Partial<AuroraDataTableData> {
  error?: true;
  code?: string;
}

export interface AuroraDataTableInsertOptions extends AuroraDataTableOptions {
  caption?: string;
}

export interface AuroraDataTablePluginApi {
  parseCSV(text: string, opts?: AuroraDataTableOptions): AuroraDataTableParseResult;
  parseJSON(text: string, opts?: AuroraDataTableOptions): AuroraDataTableParseResult;
  parse(text: string, opts?: AuroraDataTableOptions): AuroraDataTableParseResult;
  build(data: AuroraDataTableData, opts?: AuroraDataTableInsertOptions): HTMLTableElement | null;
  insert(data: string | AuroraDataTableData, opts?: AuroraDataTableInsertOptions): HTMLTableElement | null;
  importText(text: string, opts?: AuroraDataTableInsertOptions): HTMLTableElement | null;
  filterRows(data: AuroraDataTableParseResult, query?: string): AuroraDataTableParseResult;
  sortRows(data: AuroraDataTableParseResult, column: number, direction?: 'asc' | 'desc'): AuroraDataTableParseResult;
  toCSV(target?: Element): string;
  flatten(target?: Element): HTMLTableElement | null;
  edit(target?: Element): boolean;
  open(): void;
}

export interface AuroraImageAnnotateLabel {
  x: number;
  y: number;
  text: string;
}

export interface AuroraImageAnnotateFields {
  src: string;
  alt: string;
  labels: string | AuroraImageAnnotateLabel[];
  caption?: string;
}

export interface AuroraImageAnnotatePluginApi {
  parseLabels(text: string): AuroraImageAnnotateLabel[];
  /** Cross-origin http(s) sources require CORS headers because the canvas is read back. */
  build(fields: AuroraImageAnnotateFields): Promise<HTMLElement | null>;
  insert(fields: AuroraImageAnnotateFields): Promise<HTMLElement | null>;
  edit(target?: Element): boolean;
  open(target?: Element): boolean;
}

export interface AuroraAudioNoteInsertOptions {
  caption?: string;
  transcript?: string;
}

export interface AuroraAudioNoteRecording {
  dataUrl: string;
  bytes: number;
}

export interface AuroraAudioNoteDocumentSize {
  bytes: number;
  audioBytes: number;
  limit: number;
  over: boolean;
}

export interface AuroraAudioNotePluginApi {
  supported(): boolean;
  start(): Promise<boolean>;
  stop(): Promise<AuroraAudioNoteRecording | null>;
  state(): 'idle' | 'recording' | 'ready' | 'error';
  recorded(): string | null;
  clear(): boolean;
  open(): boolean;
  close(): boolean;
  edit(target?: Element): boolean;
  insert(dataUrl?: string | null, opts?: AuroraAudioNoteInsertOptions): HTMLElement | null;
  documentSize(): AuroraAudioNoteDocumentSize;
}

export interface AuroraAuthorityEntry {
  authority: string;
  count: number;
  ids: string[];
}

export interface AuroraTableOfAuthoritiesPluginOptions {
  heading?: string | null;
}

export interface AuroraTableOfAuthoritiesPluginApi {
  entries(): AuroraAuthorityEntry[];
  markAll(term: string): number;
  build(): boolean;
  stale(): boolean;
}

export interface AuroraCalloutsPluginApi {
  insert(type?: string, title?: string, body?: string): HTMLElement | null;
  types(): string[];
}

export interface AuroraChecklistItemState {
  checked: boolean;
}

export interface AuroraChecklistPluginApi {
  insert(): void;
  addItem(after?: Element | null): void;
  items(): AuroraChecklistItemState[];
}

export interface AuroraClassMenuEntry {
  label: string;
  value: string;
}

export interface AuroraClassMenuPluginApi {
  classes: AuroraClassMenuEntry[];
}

export interface AuroraCodeHighlightPluginApi {
  highlight(): number;
  clear(): number;
  languages(): string[];
}

export interface AuroraCollapsiblePluginApi {
  wrap(summary?: string): HTMLElement | null;
  unwrap(el: Element): boolean;
}

export interface AuroraCrossReferenceTarget {
  kind: 'figure' | 'table';
  n: number;
  id: string;
  caption: string;
  label: string;
}

export interface AuroraCrossReferencesPluginApi {
  targets(): AuroraCrossReferenceTarget[];
  insert(index: number): boolean;
  renumber(): boolean;
  broken(): AuroraBrokenReference[];
  goTo(id: string): boolean;
}

export interface AuroraDocumentProperties {
  title: string;
  author: string;
  date: string;
  version: string;
}

export interface AuroraDocumentPropertiesPluginApi {
  insert(values?: Partial<AuroraDocumentProperties>): HTMLTableElement | null;
  refresh(): boolean;
  values(): AuroraDocumentProperties | null;
}

export interface AuroraEbookExportIssue {
  kind: string;
  text: string;
  message: string;
}

export interface AuroraEbookExportPluginApi {
  buildEpub(): Promise<Uint8Array>;
  buildOdt(): Promise<Uint8Array>;
  download(kind: 'epub' | 'odt'): Promise<Uint8Array | null>;
  qa(): AuroraEbookExportIssue[];
}

export interface AuroraExamplePluginApi {
  greet(): void;
  blockCount(): number;
  readonly version: string;
}

export interface AuroraGlossaryTerm {
  term: string;
  definition: string;
  count: number;
}

export interface AuroraGlossaryPluginApi {
  mark(term?: string, definition?: string): boolean;
  terms(): AuroraGlossaryTerm[];
  build(): boolean;
  linkAll(quiet?: boolean): number;
  markAll(term: string, definition?: string): number;
}

export interface AuroraLoremIpsumPluginApi {
  paragraphs(count?: number): string[];
  html(count?: number): string;
  insert(count?: number): number;
}

export interface AuroraMathPluginApi {
  insert(tex: string): boolean;
  render(tex: string): string;
  edit(el?: Element): boolean;
  toOmml(tex: string): string;
  fromOmml(node: Element): string;
}

export interface AuroraMergeFieldsFillResult {
  filled: number;
  missing: number;
}

export interface AuroraMergeFieldsFillAllResult {
  copies: number;
  filled: number;
  missing: number;
}

export interface AuroraMergeFieldsPluginApi {
  fields(data?: string): string[];
  rows(data?: string): Array<Record<string, string>>;
  insert(key: string): boolean;
  fill(data?: string | Record<string, string>): AuroraMergeFieldsFillResult;
  fillAll(list: Array<Record<string, string>>): AuroraMergeFieldsFillAllResult;
  preview(data?: Record<string, string>): string;
}

export interface AuroraStyleCheckFinding {
  kind: string;
  message: string;
  text: string;
  block?: Element | null;
  start?: number;
  end?: number;
  source?: string;
  foreign?: boolean;
}

export interface AuroraStyleCheckPluginApi {
  check(): Promise<AuroraStyleCheckFinding[]>;
  checkAll(): Promise<AuroraStyleCheckFinding[]>;
  issues(): AuroraStyleCheckFinding[];
  goTo(index: number): boolean;
  ignore(index: number): boolean;
  clearIgnores(): number;
}

export interface AuroraTextDiffSegment {
  type: 'same' | 'add' | 'del';
  text: string;
}

export interface AuroraTextDiff {
  segments: AuroraTextDiffSegment[];
  added: number;
  removed: number;
}

export interface AuroraVersionCompareEntry {
  id: string;
  label: string;
  at: number;
  html: string;
}

export interface AuroraVersionComparePluginApi {
  versions(): AuroraVersionCompareEntry[];
  save(label?: string): AuroraVersionCompareEntry;
  compare(): void;
  diff(fromId: string, toId: string): AuroraTextDiff | null;
  restore(id: string): boolean;
  remove(id: string): boolean;
}

export interface AuroraChartRow {
  label: string;
  value: number;
}

export interface AuroraChartSeries {
  name: string;
  values: number[];
}

export interface AuroraChartData {
  labels: string[];
  series: AuroraChartSeries[];
  type?: string;
  title?: string;
  xTitle?: string;
  yTitle?: string;
  dataLabels?: boolean;
}

export type AuroraChartType = 'bar' | 'stacked' | 'line' | 'pie' | 'doughnut' | 'scatter';
export type AuroraChartFormat = 'png' | 'svg';

export interface AuroraChartDrawOptions {
  colors?: string[];
  format?: AuroraChartFormat;
}

export interface AuroraChartDrawResult {
  dataUrl: string;
  format: AuroraChartFormat;
  alt: string;
  rows: AuroraChartRow[];
  labels: string[];
  series: AuroraChartSeries[];
  title: string;
  type: AuroraChartType;
  xTitle: string;
  yTitle: string;
  dataLabels: boolean;
}

export interface AuroraChartPluginApi {
  fromTable(table: Element): AuroraChartRow[];
  fromTableSeries(table: Element): { labels: string[]; series: AuroraChartSeries[] };
  draw(input: AuroraChartRow[] | AuroraChartData, type?: AuroraChartType, title?: string, colorsOrOptions?: string[] | AuroraChartDrawOptions, format?: AuroraChartFormat): AuroraChartDrawResult | null;
  insert(): void;
  edit(img?: Element | null): boolean;
}

export interface AuroraEditor {
  readonly options: AuroraDocsOptions;
  readonly root: HTMLElement;
  readonly editable: HTMLElement;
  readonly toolbar: HTMLElement | null;
  readonly plugins: Record<string, AuroraPlugin>;

  init(): Promise<AuroraDocs>;
  /**
   * Resolves once the editor is built. With `initOnVisible` the editors after the first build
   * later, so this is how a page waits for one before reading `root` or setting content; an
   * editor already built (or destroyed before it was built) resolves at once.
   */
  ready(): Promise<this>;
  /**
   * Retries icons that failed, and picks up icons changed in `options.icons` after init. Resolves
   * true when a control was filled in.
   */
  refreshIcons(): Promise<boolean>;
  /** Removes the editor and returns its HTML. `restore` writes it back into the container. */
  destroy(options?: { restore?: boolean }): string | null;
  getVersion(): string;

  getHTML(pretty?: boolean): string;
  /** Replaces the content. `quiet` skips the content-loss warning (for an internal restore). */
  setHTML(html: string, options?: { quiet?: boolean }): this;
  getText(): string;
  insertHTML(html: string, options?: { quiet?: boolean }): void;
  /** Runs a registered command by name; throws when no command has that name. */
  runCommand(name: string): this;
  insertNode(node: Node): void;
  insertText(text: string): void;
  sanitize(html: string, source?: string): string;
  sanitizeReport(html: string): AuroraSanitizeResult;
  getData(key?: string): any;
  setData(key: string, value: any): this;

  /** In button mode, `submitter` is the action button passed to form.requestSubmit(). */
  save(options?: { submitter?: HTMLElement | null }): Promise<string | void>;
  isDirty(): boolean;

  draft(): { html: string; at: number; markup: AuroraMarkup | null } | null;
  saveDraft(): boolean;
  /** Why the last saveDraft() failed, or null. */
  draftError(): 'too-large' | 'quota' | 'unavailable' | null;
  /** `quiet` skips the profile-mismatch ask on a second pass after `requestMarkup()`. */
  restoreDraft(options?: { quiet?: boolean }): boolean;
  discardDraft(): void;
  undo(): void;
  redo(): void;
  focus(): void;
  hasFocus(): boolean;
  setTheme(theme: AuroraTheme, styles?: Record<string, string> | null): void;
  /** Opens the searchable command palette (also Mod+Shift+P). */
  openCommandPalette(): void;
  /** Returns the remembered ribbon tab, minimized and pinned state. */
  getUIState(): { tab: string | null; minimized: boolean; pinned: boolean; theme: AuroraTheme; quickAccess: string[] | null; hiddenTabs: string[]; toolbarOrder: string[]; toolbarHidden: string[] };
  /** Applies a UI state saved by getUIState(). */
  setUIState(state: { tab?: string | null; minimized?: boolean; pinned?: boolean; theme?: AuroraTheme; quickAccess?: string[]; hiddenTabs?: string[]; toolbarOrder?: string[]; toolbarHidden?: string[] }): void;
  /** Opens the end-user ribbon customizer. */
  openRibbonCustomize(): void;
  /** Opens the flat-toolbar customizer. */
  openToolbarCustomize(): void;
  /** Opens a page-aware print preview in a clean window. */
  printPreview(): Window | null;
  themeName(): 'light' | 'dark' | 'hc';
  setMode(mode: AuroraMode): void;
  /** Adds a font to the menu from its name, family and stylesheet. Returns the entry. */
  addFont(font: AuroraFont): Promise<AuroraFont>;
  /** The link types the current document profile allows, including a host override. */
  linkTypes(): AuroraLinkType[];
  /** Active plugins, plus the plugins this profile skipped and the profiles each supports. */
  pluginStatus(): { active: string[]; skipped: Record<string, AuroraMarkup[]>; markup: AuroraMarkup };
  profileInfo(): { markup: AuroraMarkup; linkTypes: string[]; activePlugins: string[]; skippedPlugins: Record<string, AuroraMarkup[]>; metadataVersion: number };
  getSkippedPlugins(): Record<string, AuroraMarkup[]>;
  /** The editor's post-edit hook; public so plugins can trigger the same bookkeeping. */
  afterEdit(): void;
  /** A translated string for the editor's current language. */
  t(key: string, vars?: Record<string, string | number>): string;
  /** The computed colour at the caret, as a CSS colour string. */
  getColorAtCaret(): { text: string; background: string | null };
  /** The dialog transitions this build supports. */
  dialogTransitions(): AuroraDialogTransition[];
  tableSetCaption(text: string): void;
  tableSetScope(scope: 'row' | 'col' | null): void;
  /** Opens or closes the collapsed side toolbar. */
  openToolbar(): void;
  closeToolbar(): void;
  /** Builds a popover menu for a plugin command. */
  commandMenu(def: Record<string, any>): Record<string, any>;
  isCodeView(): boolean;
  /** Shows a message in the status bar, or as a corner card when `toasts` is on, and returns that card. A `tag` replaces the card with the same tag, so a working card becomes its result; a repeat adds a count; an `action` (one or a list) adds buttons or safe links before Close; `cardOptions` overrides corner, compact mode, close button, pin and priority for that card. */
  notify(message: string, type?: 'ok' | 'info' | 'warning' | 'error', timeout?: number, tag?: string, action?: AuroraToastAction | AuroraToastAction[], cardOptions?: AuroraToastCardOptions): HTMLElement | void;
  /** Changes the toast options at run time and applies them to the cards already on the page. */
  configureToasts(options?: AuroraToastOptions): void;
  /** Shows recent cards that left this editor, newest last. */
  toastHistory(): AuroraToastHistoryEntry[];
  /** Clears the history list and returns how many records went. */
  clearToastHistory(): number;
  /** Shows a card from the history list again and returns it. */
  replayToast(index: number): HTMLElement | null;
  /** Runs a promise or function with a loading card, then a success or error card. */
  runWithToast<T>(work: Promise<T> | (() => Promise<T> | T), options?: AuroraToastPromiseOptions<T>): Promise<T>;
  /** Takes away the card with this tag or element and returns true when one went. */
  closeToast(tag: string | HTMLElement): boolean;
  /** Takes away every toast of this editor at once and returns how many went. */
  clearToasts(): number;
  /** Pauses every toast of this editor, including cards that come later, and returns true. */
  pauseToasts(): boolean;
  /** Lets the toasts of this editor run again and returns true. */
  resumeToasts(): boolean;
  setStatus(side: 'left' | 'right', content: string | null): void;
  lockStatus(owner: string): void;
  setReadOnly(on: boolean): void;
  isReadOnly(): boolean;
  setLocked(on: boolean): void;
  isLocked(): boolean;
  toggleFullscreen(): void;
  print(options?: { preview?: boolean }): void;

  /** Opens find and replace, optionally searching for `needle`. */
  openSearch(needle?: string, caseSensitive?: boolean | AuroraSearchFlags, options?: AuroraSearchFlags): this;
  closeSearch(): this;
  searchEnabled(): boolean;
  setSearchEnabled(on: boolean): this;
  /** Matches in the open find bar, or 0. */
  searchCount(): number;
  /** Current find/replace flags. */
  searchOptions(): AuroraSearchFlags;
  /** Sets find/replace flags: caseSensitive, wholeWord, regex and selectionOnly. */
  setSearchOptions(options: AuroraSearchFlags): this;

  /** Current word, character and selected-word counts. */
  wordCount(): AuroraWordcountStats;
  refreshWordCount(): this;

  selectImage(img: HTMLImageElement): this;
  deselectImage(): this;
  /** Focuses the resize handle; false when no image is selected. */
  focusImageHandle(): boolean;
  /** Sets an image's rotation, normalised to -180..180. Returns the angle. */
  rotateImage(img: HTMLImageElement, deg: number): number | null;
  /** Sets an image's width, keeping its proportions. */
  resizeImage(img: HTMLImageElement, width: number): { width: number; height: number } | null;
  imageResizeEnabled(): boolean;
  setImageResizeEnabled(on: boolean): this;

  /** The slot names in the document, in order. */
  imageSlots(): string[];
  /** Opens the file manager for a slot; resolves to the URL or null. */
  pickImageSlot(name: string): Promise<string | null>;
  imageSlotsEnabled(): boolean;
  setImageSlotsEnabled(on: boolean): this;

  /** The sources of the images that still need alt text. */
  checkAltText(): string[];
  altPromptEnabled(): boolean;
  setAltPromptEnabled(on: boolean): this;

  exec(name: string, arg?: any): any;
  toggleInline(name: 'bold' | 'italic' | 'underline' | 'strike' | 'sub' | 'sup' | 'code'): void;
  applyInlineStyle(prop: string, value: string): void;
  clearFormatting(): void;
  isInlineActive(tag: string): boolean;
  setBlockType(tag: string): void;
  getBlockType(): string;
  setAlign(value: 'left' | 'center' | 'right' | 'justify'): void;
  toggleList(type: 'ul' | 'ol'): void;
  indent(): void;
  outdent(): void;
  toggleCodeBlock(): void;
  toggleBlockQuote(): void;
  insertHorizontalRule(): void;
  /** Inserts a page break (hr.page-break) at the caret; it prints as a page break. */
  insertPageBreak(): void;
  getFontAtCaret(): { family?: string; size?: string; [key: string]: any };
  setBlockClass(className: string | null): void;
  getBlockClassName(): string | null;
  /** Changes the case of the selected text or the word at the caret. */
  setTextCase(mode: 'upper' | 'lower' | 'title' | 'sentence'): boolean;
  /** Current paragraph and text spacing values on the first selected block. */
  getSpacing(): AuroraSpacingState;
  /** Sets line height, letter/word spacing, paragraph margins and first-line indent. */
  setSpacing(values: AuroraSpacingOptions): boolean;
  /** Current list style at the caret, or null when the caret is not in a list. */
  getListStyle(): AuroraListStyleState | null;
  /** Sets list start, numbering, bullet style, or continues numbering from a previous list. */
  setListStyle(options: AuroraListStyleOptions): boolean;
  /** Inserts a localized <time datetime> for a date, a time or both. */
  insertDateTime(options?: AuroraDateTimeOptions | Date): boolean;

  insertTable(options?: { rows?: number; cols?: number; header?: boolean; footer?: boolean; caption?: string }): void;
  tableInsertRow(where: 'above' | 'below'): void;
  tableDeleteRow(): void;
  tableInsertColumn(where: 'left' | 'right'): void;
  tableDeleteColumn(): void;
  tableMerge(where?: 'right' | 'down' | 'selection'): void;
  tableSplit(): void;
  tableToggleSection(section: 'thead' | 'tfoot'): void;
  tableDelete(): void;
  tableSetColumnWidth(index: number, px: number): void;
  /** Sorts body rows by the current column (or columnIndex), ascending or descending. */
  tableSort(direction: 'asc' | 'desc', columnIndex?: number): boolean;

  openModal(type: string, opts?: any): void;
  closeModals(): void;
  /** Changes dialog.formStyles and restyles dialogs already open. */
  setDialogFormStyles(mode: 'host' | 'editor'): void;
  fileUploadButton(mode: string, onDone: (url: string, asset?: AuroraFileAsset) => void): void;
  openFileManager(opts?: {
    mode?: 'any' | 'image' | 'video' | 'audio';
    onPick?: (url: string, asset: AuroraFileAsset) => void;
    onCancel?: () => void;
  }): void;
  registerModal(type: string, builder: AuroraModalBuilder): void;
  getModalBuilder(type: string): AuroraModalBuilder | undefined;
  addCommand(definition: AuroraCommand): void;
  addButton(definition: AuroraCommand): void;
  removeCommand(name: string): void;
  hasCommand(name: string): boolean;
  setFeature(name: string, enabled: boolean): void;
  /**
   * Switches the document language, rewriting the content; `onMarkupChange` and `confirmMarkup` can
   * guard it. The switch is a history step, so undo() restores the profile as well as the content.
   */
  setMarkup(mode: AuroraMarkup): this;
  /** The awaitable form: asks in the editor's dialog with `confirmMarkup: 'dialog'`. Resolves true when applied. */
  requestMarkup(mode: AuroraMarkup): Promise<boolean>;
  registerShortcut(combo: string, fn: (editor: AuroraDocs) => void): void;
  getShortcuts(): Array<{ name: string; label: string; keys: string }>;
  addContextMenuHook(fn: (target: Node, editor: AuroraDocs) => AuroraContextMenuItem[]): void;
  addPasteHandler(fn: (ctx: AuroraPasteContext, editor: AuroraDocs) => boolean | void): void;
  openContextMenu(x: number, y: number, items: AuroraContextMenuItem[]): void;
  getPlugin(name: 'docx'): AuroraDocxPluginApi;
  getPlugin(name: 'collab'): AuroraCollabPluginApi;
  getPlugin(name: 'outline'): AuroraOutlinePluginApi;
  getPlugin(name: 'offline'): AuroraOfflinePluginApi;
  getPlugin(name: 'snippets'): AuroraSnippetsPluginApi;
  getPlugin(name: 'markdown'): AuroraMarkdownPluginApi;
  getPlugin(name: 'toc'): AuroraTocPluginApi;
  getPlugin(name: 'section-numbers'): AuroraSectionNumbersPluginApi;
  getPlugin(name: 'revisions'): AuroraRevisionsPluginApi;
  getPlugin(name: 'comments'): AuroraCommentsPluginApi;
  getPlugin(name: 'limit'): AuroraLimitPluginApi;
  getPlugin(name: 'spellcheck'): AuroraSpellcheckPluginApi;
  getPlugin(name: 'blocks'): AuroraBlockOutlinesPluginApi;
  getPlugin(name: 'spreadsheet-paste'): AuroraSpreadsheetPastePluginApi;
  getPlugin(name: 'map'): AuroraMapPluginApi;
  getPlugin(name: 'seo'): AuroraSeoPluginApi;
  getPlugin(name: 'slash'): AuroraSlashPluginApi;
  getPlugin(name: 'link-suggest'): AuroraLinkSuggestPluginApi;
  getPlugin(name: 'footnotes'): AuroraFootnotesPluginApi;
  getPlugin(name: 'link-check'): AuroraLinkCheckPluginApi;
  getPlugin(name: 'a11y-check'): AuroraA11yCheckPluginApi;
  getPlugin(name: 'direction'): AuroraDirectionPluginApi;
  getPlugin(name: 'code-lang'): AuroraCodeLangPluginApi;
  getPlugin(name: 'cell-style'): AuroraCellStylePluginApi;
  getPlugin(name: 'google-fonts'): AuroraGoogleFontsPluginApi;
  getPlugin(name: 'mention'): AuroraMentionPluginApi;
  getPlugin(name: 'templates'): AuroraTemplatesPluginApi;
  getPlugin(name: 'forms'): AuroraFormsPluginApi;
  getPlugin(name: 'content-meta'): AuroraContentMetaPluginApi;
  getPlugin(name: 'media-library'): AuroraMediaLibraryPluginApi;
  getPlugin(name: 'workflow'): AuroraWorkflowPluginApi;
  getPlugin(name: 'content-links'): AuroraContentLinksPluginApi;
  getPlugin(name: 'slug-history'): AuroraSlugHistoryPluginApi;
  getPlugin(name: 'translations'): AuroraTranslationsPluginApi;
  getPlugin(name: 'relations'): AuroraRelationsPluginApi;
  getPlugin(name: 'publish-queue'): AuroraPublishQueuePluginApi;
  getPlugin(name: 'preview'): AuroraPreviewPluginApi;
  getPlugin(name: 'media-files'): AuroraMediaFilesPluginApi;
  getPlugin(name: 'sitemap'): AuroraSitemapPluginApi;
  getPlugin(name: 'theme-select'): AuroraThemeSelectPluginApi;
  getPlugin(name: 'office-paste'): AuroraOfficePastePluginApi;
  getPlugin(name: 'track-changes'): AuroraTrackChangesPluginApi;
  getPlugin(name: 'special-chars'): AuroraSpecialCharsPluginApi;
  getPlugin(name: 'tabs'): AuroraTabsPluginApi;
  getPlugin(name: 'document-index'): AuroraDocumentIndexPluginApi;
  getPlugin(name: 'table-of-figures'): AuroraTableOfFiguresPluginApi;
  getPlugin(name: 'gallery'): AuroraGalleryPluginApi;
  getPlugin(name: 'anchors'): AuroraAnchorsPluginApi;
  getPlugin(name: 'print-layout'): AuroraPrintLayoutPluginApi;
  getPlugin(name: 'watermark'): AuroraWatermarkPluginApi;
  getPlugin(name: 'qr-code'): AuroraQrCodePluginApi;
  getPlugin(name: 'timeline'): AuroraTimelinePluginApi;
  getPlugin(name: 'reading-time'): AuroraReadingTimePluginApi;
  getPlugin(name: 'text-to-speech'): AuroraTextToSpeechPluginApi;
  getPlugin(name: 'sign-off'): AuroraSignOffPluginApi;
  getPlugin(name: 'table-of-authorities'): AuroraTableOfAuthoritiesPluginApi;
  getPlugin(name: 'citations'): AuroraCitationsPluginApi;
  getPlugin(name: 'dictation'): AuroraDictationPluginApi;
  getPlugin(name: 'data-table'): AuroraDataTablePluginApi;
  getPlugin(name: 'image-annotate'): AuroraImageAnnotatePluginApi;
  getPlugin(name: 'audio-note'): AuroraAudioNotePluginApi;
  getPlugin(name: 'callouts'): AuroraCalloutsPluginApi;
  getPlugin(name: 'chart'): AuroraChartPluginApi;
  getPlugin(name: 'checklist'): AuroraChecklistPluginApi;
  getPlugin(name: 'class-menu'): AuroraClassMenuPluginApi;
  getPlugin(name: 'code-highlight'): AuroraCodeHighlightPluginApi;
  getPlugin(name: 'collapsible'): AuroraCollapsiblePluginApi;
  getPlugin(name: 'cross-references'): AuroraCrossReferencesPluginApi;
  getPlugin(name: 'document-properties'): AuroraDocumentPropertiesPluginApi;
  getPlugin(name: 'ebook-export'): AuroraEbookExportPluginApi;
  getPlugin(name: 'example'): AuroraExamplePluginApi;
  getPlugin(name: 'glossary'): AuroraGlossaryPluginApi;
  getPlugin(name: 'lorem-ipsum'): AuroraLoremIpsumPluginApi;
  getPlugin(name: 'math'): AuroraMathPluginApi;
  getPlugin(name: 'merge-fields'): AuroraMergeFieldsPluginApi;
  getPlugin(name: 'style-check'): AuroraStyleCheckPluginApi;
  getPlugin(name: 'version-compare'): AuroraVersionComparePluginApi;
  /** Any other plugin: the object its init() returned. */
  getPlugin(name: string): any;
  /** Loads plugin scripts on demand and initialises them on this editor. */
  loadPlugins(names: string | string[], options?: { base?: string; manifest?: string; registry?: string; verify?: 'auto' | 'strict' | 'off' | false }): Promise<string[]>;
  /** Runs a plugin's destroy(), removes the commands it added and drops its API. */
  unloadPlugin(name: string): boolean;
  /** Unloads several plugins; returns the names that were removed. */
  unloadPlugins(names: string | string[]): string[];

  on<K extends keyof AuroraEventMap>(name: K, fn: (data: AuroraEventMap[K], editor: AuroraDocs) => void | boolean): this;
  on(name: string, fn: (data: any, editor: AuroraDocs) => void | boolean): this;
  off<K extends keyof AuroraEventMap>(name: K, fn: (data: AuroraEventMap[K], editor: AuroraDocs) => void | boolean): this;
  off(name: string, fn: (data: any, editor: AuroraDocs) => void | boolean): this;
  emit(name: string, data?: any): boolean;
}

export interface AuroraPlugin {
  name: string;
  displayName?: string;
  strings?: Record<string, Record<string, string>>;
  init(this: AuroraPlugin, editor: AuroraDocs, options: any): any;
  /** Profiles this plugin can work in. Omit to load in every profile. */
  profiles?: AuroraMarkup[];
  /** Alias of `profiles`, for plugins that already call the setting `markup`. */
  markup?: AuroraMarkup[];
  destroy?(this: AuroraPlugin): void;
}

/** Options for the shared network helpers. `types` checks the response MIME type, `ok: false`
 * returns non-2xx responses instead of rejecting, and `maxBytes` caps a read body. Cookies are
 * sent only when `credentials` asks for them (`'same-origin'` or `'include'`). */
export interface AuroraRequestOptions extends RequestInit {
  types?: RegExp;
  ok?: boolean;
  maxBytes?: number;
  allowData?: boolean;
}

export interface AuroraDocsStatic {
  new (target: string | HTMLElement, options?: AuroraDocsOptions): AuroraDocs;
  /**
   * Creates an editor in every element `target` names: every match of a selector, or every element
   * in an array or NodeList. Elements that already have an editor are reused, never initialised
   * twice. `options` is one object for all of them, an array by position, or a function
   * `(element, index)`. Resolves with the first editor, so the return type stays one editor; read
   * the others with `AuroraDocs.get(element)` or `AuroraDocs.instances()`.
   */
  create(
    target: string | HTMLElement | ArrayLike<string | HTMLElement>,
    options?: AuroraDocsOptions
      | ReadonlyArray<AuroraDocsOptions | undefined>
      | ((element: HTMLElement, index: number) => AuroraDocsOptions | undefined)
  ): Promise<AuroraDocs>;
  /**
   * Like `create()`, but resolves with every editor this call mounted or reused, in document
   * order — built now and already present alike, never the whole page. With `initOnVisible` the
   * editors after the first are still unbuilt when it resolves; await their `ready()` to wait.
   */
  createAll(
    target: string | HTMLElement | ArrayLike<string | HTMLElement>,
    options?: AuroraDocsOptions
      | ReadonlyArray<AuroraDocsOptions | undefined>
      | ((element: HTMLElement, index: number) => AuroraDocsOptions | undefined)
  ): Promise<AuroraDocs[]>;
  /**
   * The editor mounted on an element (or on the first match of a selector), or null. With no
   * argument, the editor created most recently.
   */
  get(target?: string | HTMLElement): AuroraDocs | null;
  /** Every editor still mounted on the page, in creation order. */
  instances(): AuroraDocs[];
  /** Destroys every mounted editor and returns how many there were. */
  destroyAll(): number;
  /** Forget loaded language files (and their once-per-URL warnings) so the next editor fetches again. */
  clearLanguageCache(): void;
  /** Renders sanitised HTML for reading, without the editor. Returns the element it made. */
  render(target: string | HTMLElement, html: string, options?: { className?: string; id?: string; markup?: AuroraMarkup; sanitize?: AuroraSanitizeOverrides }): HTMLElement;
  registerPlugin(plugin: AuroraPlugin): AuroraPlugin;
  getPlugin(name: string): AuroraPlugin | null;
  loadPlugins(names: string | string[], opts?: { base?: string; manifest?: string; registry?: string; verify?: 'auto' | 'strict' | 'off' | false }): Promise<string[]>;
  sanitize(html: string, overrides?: AuroraSanitizeOverrides): string;
  /** Same as sanitize(), plus structured counts and reasons for every dropped item. */
  sanitizeReport(html: string, overrides?: AuroraSanitizeOverrides, document?: Document): AuroraSanitizeResult;
  /**
   * Converts stored HTML to a markup profile without creating an editor: `'plain'` returns text in
   * paragraphs, `'email'` newsletter-safe markup, and anything else the sanitised rich HTML.
   */
  /** `options.document` runs the conversion against another DOM, for Node with jsdom or linkedom. */
  formatMarkup(html: string, markup?: AuroraMarkup, options?: { document?: Document }): string;
  /**
   * A safe href of `type`, or null when the value is not one; accepts a bare address or the scheme.
   * Pass a profile to enforce its link policy, and an optional policy map to override the defaults.
   */
  normalizeLink(type: AuroraLinkType, value: string, markup?: AuroraMarkup, policy?: AuroraLinkPolicy | null): string | null;
  /** The type of a stored href, for preselecting the link dialog. */
  linkTypeOf(href: string): AuroraLinkType;
  /** The link types a profile allows; an unknown profile gets the HTML set. */
  linkTypesFor(markup?: AuroraMarkup, policy?: AuroraLinkPolicy | null): AuroraLinkType[];
  /** A typed link found in one plain-text token, or null. */
  detectLink(text: string): { type: AuroraLinkType; href: string; text: string } | null;
  /** Problems in markup intended for the email profile; empty when it is ready for a newsletter. */
  lintEmailMarkup(html: string, options?: { document?: Document }): AuroraEmailIssue[];
  pageTheme(): 'light' | 'dark' | 'hc';
  normaliseCombo(combo: string): string;
  eventCombo(event: KeyboardEvent): string | null;
  isMac: boolean;
  VERSION: string;
  SANITIZE_POLICY: { version: number; hash: string };
  MARKUP_MODES: AuroraMarkup[];
  LINK_TYPES: AuroraLinkType[];
  DEFAULT_STRINGS: Record<string, string>;
  ICON_NAMES: string[];
  /** A TrustedHTML value under Trusted Types, or the same string without the API. */
  html(value: string): any;
  /** A TrustedScriptURL value under Trusted Types, for lazy plugin chunks. */
  scriptURL(value: string): any;
  /** The sink every editor HTML write uses. */
  setHTML(el: Element, value: string): Element;
  /** Set false before creating an editor to skip the 'auroradocs' policy. */
  trustedTypes: boolean;
  /** The shared URL policy: relative and http(s) by default, contact schemes optional, data: only on request. */
  isSafeUrl(value: any, opts?: { allowData?: boolean; allowSvg?: boolean; allowContact?: boolean }): boolean;
  /** Defines <aurora-docs> (or another tag) from adapters/element.js. */
  defineElement?(name?: string): string;
  make(tag: string, attrs?: Record<string, any> | null, children?: Node[]): HTMLElement;
  /**
   * The shared plugin request: checks the URL (relative or http(s)), sends no cookies unless
   * `credentials` asks for them, checks `types` when given, and rejects with `HTTP <status>` on a
   * non-2xx reply unless `ok: false` returns the response. */
  request(url: string, opts?: AuroraRequestOptions): Promise<Response>;
  /** MIME matcher for plugin JSON replies. */
  JSON_TYPES: RegExp;
  /** MIME matcher for plugin HTML and plain-text files. */
  HTML_TYPES: RegExp;
  /** Reads a response as bytes (default), text or JSON, streaming at most `maxBytes`; rejects over the cap. */
  readResponse(response: Response, opts?: { as?: 'bytes' | 'text' | 'json'; maxBytes?: number }): Promise<any>;
  /** Reads text with the shared request rules; rejects with 'response too large' over `maxBytes`. */
  fetchText(url: string, opts?: AuroraRequestOptions): Promise<string>;
  /** Reads JSON with the shared request rules; rejects with `HTTP <status>` or over `maxBytes`. */
  fetchJson(url: string, opts?: AuroraRequestOptions): Promise<any>;
  /** Fetches an image without cookies; resolves null over `maxBytes`, rejects on a bad response. */
  fetchImage(url: string, opts?: { maxBytes?: number; types?: RegExp; signal?: AbortSignal }): Promise<{ bytes: Uint8Array; mime: string } | null>;
  /** Escapes `&`, `<`, `>` and `"` for an HTML attribute or a text node. */
  escapeText(value: any): string;
  /** Loads one lazy plugin chunk once and resolves the global it registers; failed or timed-out loads can retry. */
  loadChunk(url: string, globalName: string, timeout?: number): Promise<any>;
  /** Finds `trigger` before the caret in its text node; returns the span and query after it, or null. */
  triggerQuery(editor: AuroraDocs, trigger: string): { node: Text; start: number; end: number; query: string } | null;
  /** Walks a subtree for text; options: `range`, `skip`, `stop`, `text`, `br` and `block`. Returns false when `stop` ended the walk early. */
  walkText(root: Node, opts?: {
    range?: Range | null;
    skip?: (el: Element) => boolean;
    stop?: (el: Element) => boolean;
    text?: (node: Text, start: number, end: number) => void;
    br?: (el: Element) => void;
    block?: (el: Element, edge: 'start' | 'end') => void;
  }): boolean;
  /** Returns the non-empty text nodes a range touches, without splitting them. */
  textNodesProbe(range: Range): Text[];
  /** Splits text nodes at the range edges and returns the text nodes inside the range. */
  textNodesInRange(range: Range): Text[];
  /**
   * The helpers a plugin dialog shares, so a plugin does not copy the field markup or the escaping:
   * `escape` (also `'`), `field` (a labelled field), `input`, `checkbox`, `option`, `select`,
   * `button`, `foot` (the cancel and primary buttons), `clean` (collapsed and trimmed text),
   * `readTextFile` (read a chosen file as text), `hint` (a field hint paragraph) and `focus`
   * (focus a control after the dialog opens).
   */
  dialog: {
    escape(value: any): string;
    field(label: string, control: HTMLElement): HTMLElement;
    input(type: string, value?: any, attrs?: Record<string, any>): HTMLInputElement;
    checkbox(label: string, checked?: boolean): { el: HTMLElement; input: HTMLInputElement };
    option(value: string, text: string): HTMLOptionElement;
    select(options: Array<[string, string]>, attrs?: Record<string, any>, value?: string): HTMLSelectElement;
    button(kind: 'primary' | 'secondary', text: string): HTMLButtonElement;
    foot(api: any, text: string, run: () => void): HTMLButtonElement;
    clean(value: any, limit?: number): string;
    readTextFile(file: Blob): Promise<string>;
    hint(text: string): HTMLElement;
    focus(control: HTMLElement | null, select?: boolean): void;
  };
  isBlockTag(node: Node | string): boolean;
  unwrap(node: Node): void;
  merge(from: Node, to: Node): void;
  isPlainObject(value: any): boolean;
  hasTables?: boolean;
}

/** An editor instance (the value `AuroraDocs.create()` resolves with). */
export interface AuroraDocs extends AuroraEditor {}

export declare const AuroraDocs: AuroraDocsStatic;
export default AuroraDocs;

declare global {
  interface Window {
    AuroraDocs: AuroraDocsStatic;
    AuroraFormsRuntime?: AuroraFormsRuntime;

    AuroraFM?: Record<string, any>;
    AuroraBox?: Record<string, any>;
    auroraEditors?: Record<string, AuroraDocs>;
  }
}
