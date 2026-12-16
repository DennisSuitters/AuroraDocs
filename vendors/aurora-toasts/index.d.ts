export type AuroraToastPosition = 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
export type AuroraToastType = 'ok' | 'info' | 'warning' | 'error';
export type AuroraToastPriority = 'low' | 'normal' | 'high';
export type AuroraToastCloseReason = 'timeout' | 'close' | 'escape' | 'action' | 'api' | 'clear' | 'trim' | 'destroy';

export interface AuroraToastAction {
  /** Text of the action button or link. */
  label: string;
  /** Runs when the action is pressed. The card dismisses itself first. */
  onClick?: (event: MouseEvent, card: HTMLElement) => void;
  /** Makes the action a safe link instead of a button. */
  href?: string;
  /** Link target, for example `_blank`. */
  target?: string;
  /** Link relation; a blank target gets `noopener noreferrer` by default. */
  rel?: string;
}

/** Per-card overrides for corner, layout, close button, pin and trim priority. */
export interface AuroraToastCardOptions {
  position?: AuroraToastPosition;
  compact?: boolean;
  /** False hides the close button and ignores Escape. */
  dismissible?: boolean;
  /** A pinned card stays out of cap trimming. */
  pinned?: boolean;
  /** Low cards leave first, then normal, then high. Pinned cards are never trimmed. */
  priority?: AuroraToastPriority;
}

/** Built-in text that a page can localise. `{count}` is replaced by the repeat count. */
export interface AuroraToastLabels {
  close?: string;
  retry?: string;
  undo?: string;
  loading?: string;
  success?: string;
  error?: string;
  count?: string;
}

/** Per-kind timeouts. An omitted kind uses 4000 ms, except `error`, which stays until closed. */
export interface AuroraToastTimeOuts {
  ok?: number;
  info?: number;
  warning?: number;
  error?: number;
}

export type AuroraToastContainer = Element | DocumentFragment | string |
  (() => Element | DocumentFragment | string | null);

export interface AuroraToastHistoryEntry {
  text: string;
  type: AuroraToastType;
  tag: string;
  reason: AuroraToastCloseReason;
  at: number;
  timeout?: number;
  action?: AuroraToastAction | AuroraToastAction[] | null;
}

/** Options for the async helper `promise()`. */
export interface AuroraToastPromiseOptions<T = unknown> {
  tag?: string;
  loading?: string;
  success?: string | ((result: T) => string);
  error?: string | ((error: unknown) => string);
  type?: AuroraToastType;
  timeOut?: number;
  errorTimeOut?: number;
  undo?: (result: T) => void;
  undoLabel?: string;
  retry?: boolean;
  retryLabel?: string;
  card?: AuroraToastCardOptions;
}

export interface AuroraToastOptions {
  /** Corner of the window that holds the stack. Defaults to 'top-right'. */
  position?: AuroraToastPosition;
  /** Most cards in one corner, from 1 to 6. Defaults to 4. A shared corner keeps the smallest cap in use. */
  max?: number;
  /** Milliseconds a card stays, a per-kind object, or 0 to keep it until closed. Defaults to 4000, and 0 for errors. */
  timeOut?: number | AuroraToastTimeOuts;
  /** Compact layout: smaller type and padding, with the actions under the message. Defaults to false. */
  compact?: boolean;
  /** Put each new card at the corner edge and shift older cards inward. Defaults to false. */
  newestAtEdge?: boolean;
  /** Recent cards kept for `history()`, from 0 to 100. Defaults to 20; 0 turns history off. */
  history?: number;
  /** Theme class suffix: 'dark' or 'hc' adds `aurora-theme-dark` or `aurora-theme-hc`. */
  theme?: string;
  /** 'rtl' makes each card right-to-left. */
  direction?: 'ltr' | 'rtl' | '';
  /** Accessible label of the close button. Defaults to 'Close'. */
  closeLabel?: string;
  /** Built-in text for close, count and async helper actions. */
  labels?: AuroraToastLabels;
  /** Element, selector, function or shadow root that receives the stacks and live regions. Defaults to the page body. */
  container?: AuroraToastContainer;
  /** Where focus goes after an action, Close or Escape removes a card, when no previous element is known. */
  focusTarget?: Element | string | ((card: HTMLElement) => Element | string | null) | null;
  /** CSS custom properties set on each card, such as `--aurora-toast-bg-ok` or `--aurora-font`. */
  cardVars?: Record<string, string>;
  /** Runs after a new card is added to its stack. */
  onShow?: (card: HTMLElement) => void;
  /** Runs when a card leaves, with the reason it left. */
  onClose?: (card: HTMLElement, reason: AuroraToastCloseReason) => void;
  /** Name of a shared hub for `AuroraToasts.hub()`. */
  hub?: string;
}

export interface AuroraToastManager {
  /** Update the manager options. Position, cap, timeout, order, close label, repeat count, card variables and container changes reach live cards too. */
  configure(options?: AuroraToastOptions): AuroraToastManager;
  /** Show or update a card and return it, or null when there is no document to draw on. A repeat adds a count; a `tag` replaces that card and its action; an `action` (one or a list) adds buttons before Close. */
  show(message: unknown, type?: AuroraToastType, timeout?: number, tag?: string, action?: AuroraToastAction | AuroraToastAction[], cardOptions?: AuroraToastCardOptions): HTMLElement | null;
  /** Take away the card with this tag or element and return true when one went. */
  close(target: string | HTMLElement): boolean;
  /** Take away every card of this manager and return how many went. */
  clear(): number;
  /** Pause every card of this manager until resume(). */
  hold(): AuroraToastManager;
  /** Let the cards of this manager run again with the time that was left. */
  resume(): AuroraToastManager;
  /** The recent cards that left this manager, newest last. */
  history(): AuroraToastHistoryEntry[];
  /** Forget the history list and return how many records went. */
  clearHistory(): number;
  /** Show a card again from the history list at its index. */
  replay(index: number): HTMLElement | null;
  /** Run a promise or function with a loading card, then a success or error card. */
  promise<T>(work: Promise<T> | (() => Promise<T> | T), options?: AuroraToastPromiseOptions<T>): Promise<T>;
  /** Take away every card of this manager and leave the toast layer. */
  destroy(): void;
}

export interface AuroraToastsStatic {
  /** Make a toast manager with its own cards and corner settings. */
  create(options?: AuroraToastOptions): AuroraToastManager;
  /** Return one shared manager for a name and container, so page messages join the same stacks. The first call configures it; later calls return it unchanged. */
  hub(options?: AuroraToastOptions): AuroraToastManager;
  readonly sides: AuroraToastPosition[];
  readonly version: string;
}

export const AuroraToasts: AuroraToastsStatic;
export default AuroraToasts;
