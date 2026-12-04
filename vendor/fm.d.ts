/**
 * AuroraFM — TypeScript definitions for the embeddable file/asset manager.
 *
 * Load fm.js (or dist/fm.min.js) as a plain script; this declaration file
 * describes the resulting global `AuroraFM` API (reference it with a
 * triple-slash `/// <reference path="fm.d.ts" />` or via tsconfig files).
 *
 * The manager itself stays vanilla JS (no build step) — these typings
 * describe the runtime contract only and are shipped as-is.
 */

declare namespace AuroraFM {
  /** A file/asset in the normalized payload shape every selection/insert
   *  path uses — the same object `onSelect`, the `select` event, the
   *  resolve value of open() and `getSelection()` return. */
  interface FmAsset {
    /** 'image' | 'video' | 'audio' | 'pdf' | 'doc' | 'dir' — server-derived */
    type: string;
    /** 'local' | 'unsplash' | 'pixabay' | 'youtube' | 'commons' | 'google' | 'url' */
    provider: string;
    /** original or derived file name (may be null for URL assets) */
    filename: string | null;
    /** human title (file name without extension by default) */
    title: string;
    /** alt text for images */
    alt: string;
    /** full-size source URL */
    src: string;
    /** thumbnail URL (local thumbs, provider CDN URL, or undefined) */
    thumb?: string;
    /** embed URL (YouTube) */
    embed?: string | null;
    /** image width in px, when known */
    width?: number;
    /** image height in px, when known */
    height?: number;
    /** relative folder path (local files) */
    dir?: string;
    [key: string]: unknown;
  }

  /** A selection value. With `multiple: false` (the default) AuroraFM resolves a single
   *  asset, so this is one asset; with `multiple: true` it is an array. It is `null` when
   *  nothing is selected and when the picker is dismissed. */
  type FmSelection = FmAsset | FmAsset[] | null;

  /** Host-defined context-menu / Actions-menu entry (options.menuItems). */
  interface FmMenuItem {
    label: string;
    icon?: string;
    /** shown only when this predicate over the current selection holds */
    when?: (assets: FmAsset[]) => boolean;
    /** entry is rendered disabled when this returns false */
    disabled?: (assets: FmAsset[]) => boolean;
    /** called with the selection in the Insert payload shape */
    act: (assets: FmAsset[]) => void;
  }

  /** Event payload map for the `on()` feed (the fm:* DOM events and the
   *  postMessage bridge carry the same data). */
  interface FmEvents {
    select: FmSelection;
    change: { dir: string; count: number; bytes: number };
    upload: { done: number; failed: number; files: string[] };
    error: { action: string; message: string };
  }

  type FmEventName = keyof FmEvents;

  /** Live upload progress reported to options.hooks.upload. */
  interface FmUploadProgress {
    /** 0–100 for the running job, or -1 between jobs */
    percent: number;
    name: string;
  }

  interface FmMountOptions {
    /** fm.php URL (same origin or CORS-enabled). Default 'fm.php'. */
    endpoint?: string;
    /** visible tabs: 'files' | 'url' | 'unsplash' | 'pixabay' | 'youtube' | 'commons' | 'google' */
    tabs?: string[];
    /** allow multiple selection (Insert returns an array) */
    multiple?: boolean;
    /** 'auto' (follow body[data-theme]) | 'light' | 'dark' | 'hc' */
    theme?: 'auto' | 'light' | 'dark' | 'hc';
    /** UI language key; extended by lang/fm-lang-*.js packs */
    lang?: string;
    /** accept attribute for the upload input */
    accept?: string;
    /** show the folder-tree sidebar */
    tree?: boolean;
    /** show the Diagnostics entry in the options menu */
    diagnostics?: boolean;
    /** shared secret for fm.php config 'auth' (?token=… + X-FM-Token header) */
    token?: string;
    /** browser-side downscale before upload, e.g. { width: 1600, height: 1600, quality: 0.85 } */
    maxUpload?: { width?: number; height?: number; quality?: number } | null;
    /** host menu entries for the card context menu and the Actions menu */
    menuItems?: FmMenuItem[] | ((assets: FmAsset[]) => FmMenuItem[]);
    /** event feed registered at mount time — same as handle.on() */
    hooks?: {
      select?: (a: FmSelection) => void;
      change?: (d: FmEvents['change']) => void;
      upload?: (d: FmUploadProgress) => void;
      error?: (d: FmEvents['error']) => void;
    } | null;
    /** offer the dual-pane toggle in the toolbar */
    dualBtn?: boolean;
    /** prefs key for the last-opened folder ('dir' / 'dir2' in dual mode) */
    dirPrefKey?: string;
    /** called live on every selection change (embedded mode only) */
    onSelect?: (assets: FmSelection) => void;
    /** called when the user triggers "Edit image" (AuroraFM.editor wires this) */
    onEdit?: (asset: FmAsset) => void;
    /** per-instance string overrides (also settable globally via setStrings) */
    strings?: Record<string, string>;
    /** override the server page size for the first listing (0 = server default) */
    pageSize?: number;

    /* ---------- internal options (used by AuroraFM itself) ---------- */

    /** internal: the manager runs inside a modal built by open() */
    _modal?: boolean;
    /** internal: the manager is dual-pane pane 2 (owns reduced chrome) */
    _pane?: boolean;
    /** internal: iframe bridge — postMessage({source:'aurorafm',event,data})
     *  to the parent window on every event; a string restricts the origin */
    postMessage?: string | boolean;
    /** internal: pane 2 reports its selection count/bytes to the shared footer */
    selNotify?: (count: number, bytes: number) => void;
    /** internal: pane 2 mirrors its selection to the host page (onSelect + bus) */
    selForward?: (assets: FmAsset[]) => void;
    /** internal: pane 2 shares the host's status bar */
    msgSink?: (msg: string, kind?: string, action?: unknown) => void;
    /** internal: the element pane 2's details drawer covers (the whole manager) */
    drawerHost?: HTMLElement;
    /** internal: pane 2 may show an Insert button (modal mode only) */
    insertBtn?: boolean;
    /** internal: pane 1 may show a per-pane Link dialog in dual mode */
    linkBtn?: boolean;
    /** internal: cards below this count are never virtualized */
    virtualMin?: number;
  }

  /** Controller returned by mount(). */
  interface FmManagerHandle {
    /** the host element the manager was mounted into */
    el: HTMLElement;
    /** subscribe to an event; returns an unsubscribe function */
    on<E extends FmEventName>(event: E, fn: (data: FmEvents[E]) => void): () => void;
    /** reload the current view (folder listing or active search) */
    refresh(): void;
    /** open a folder ('' = root); an active global search moves with it */
    navigateTo(dir: string): Promise<unknown>;
    /** current selection in the Insert payload shape: one asset, an array with
     *  `multiple: true`, or null when nothing is selected */
    getSelection(): FmSelection;
    /** set the filter box to q (empty string clears); re-runs an open search */
    filter(q: string): void;
    /** queue a File / File[] / FileList exactly like the dropzone does */
    upload(files: File | File[] | FileList): void;
    /** remove the manager's DOM (and thereby its handlers) */
    destroy(): void;
  }

  /** Controller returned by editor(). */
  interface FmEditorHandle {
    el: HTMLElement;
    on<E extends FmEventName>(event: E, fn: (data: FmEvents[E]) => void): () => void;
    /** open the editor on an asset ({src, filename, dir} is enough);
     *  false when the file is not editable */
    open(asset: Partial<FmAsset>): boolean;
    /** leave the editor (standalone mode: the container goes empty and
     *  options.onClose fires; picker mode: the manager shows again) */
    close(): void;
    destroy(): void;
  }

  /** e.g. '3.83.0' */
  const version: string;
  /** modal picker: resolves with the selection when the host inserts — one asset in
   *  single-pick mode, an array with `multiple: true` — or null when the dialog is
   *  dismissed. Pass `multiple: true` to receive an array. */
  function open(options?: FmMountOptions): Promise<FmSelection>;
  /** embed the manager into an element (selector or element) */
  function mount(target: string | HTMLElement, options?: FmMountOptions): FmManagerHandle;
  /** embed the image editor into an element. With only options the manager
   *  acts as the picker; with `src` the editor opens right away; with
   *  `picker: false` + `src` it is a standalone editor (no picker ever
   *  shows — annotation-tool mode, close() empties the container). */
  function editor(
    target: string | HTMLElement,
    options?: FmMountOptions & { src?: string; dir?: string; picker?: boolean; onClose?: () => void }
  ): FmEditorHandle;
  /** encode a QR code: { m, size, mask } matrix, or null when too long */
  function qr(text: string): { m: number[][]; size: number; mask: number } | null;
  /** register a custom stock-photo provider shown as its own tab */
  function addProvider(
    key: string,
    def: {
      label: string;
      icon?: string;
      search(q: string, page: number): Promise<{ results: FmAsset[]; next?: unknown }>;
    }
  ): void;
  /** change UI strings globally (per-instance via options.strings) */
  function setStrings(obj: Record<string, string>): void;
}

interface Window {
  /** the global AuroraFM namespace (set by fm.js / dist/fm.min.js) */
  AuroraFM: typeof AuroraFM;
  /** back-compat alias for the same namespace */
  FileManager: typeof AuroraFM;
}
