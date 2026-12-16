export type AuroraToastPosition = 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
export type AuroraToastType = 'ok' | 'info' | 'warning' | 'error';
export type AuroraToastCloseReason = 'timeout' | 'close' | 'escape' | 'action' | 'api' | 'clear' | 'trim' | 'destroy';

export interface AuroraToastAction {
  /** Stable identity used to keep keyboard focus when the action list changes. */
  id?: string;
  /** Text of the action button. */
  label: string;
  /** Runs when the action is pressed. A returned promise keeps the card open and busy until it settles. */
  onClick?: (event: MouseEvent, card: HTMLElement) => void | PromiseLike<unknown>;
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

/** Spoken and visible wording. English defaults are used for each omitted field. */
export interface AuroraToastLabels {
  /** Accessible label of the close button. Defaults to 'Close'. */
  close?: string;
  /** Wording for a repeat count; `{count}` is replaced by the number. Defaults to '{count} times'. */
  count?: string;
  /** Accessible name of the polite live region. Defaults to 'Notifications'. */
  region?: string;
  /** Accessible name of the assertive live region. Defaults to 'Errors'. */
  alert?: string;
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
  /** Theme class suffix: 'dark' or 'hc' adds `aurora-theme-dark` or `aurora-theme-hc`. */
  theme?: string;
  /** 'rtl' makes each card right-to-left. */
  direction?: 'ltr' | 'rtl' | '';
  /** Accessible label of the close button. Defaults to 'Close'. */
  closeLabel?: string;
  /** Spoken and visible wording for close, repeat count and the two live regions. */
  labels?: AuroraToastLabels;
  /** Show the close button on each card. Defaults to true. */
  closeButton?: boolean;
  /** Draw the countdown line on a timed card. Defaults to true. */
  progressBar?: boolean;
  /** Merge a repeat of the same message into one card with a count. Set false for a new card each time. Defaults to true. */
  dedupe?: boolean;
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
  /** Runs when an action throws or rejects; scope is 'toastAction'. */
  onError?: (scope: string, error: unknown) => void;
}

export interface AuroraToastManager {
  /** Update the manager options. Position, cap, timeout, order, card variables and container changes reach live cards too. */
  configure(options?: AuroraToastOptions): AuroraToastManager;
  /** Show or update a card and return it, or null when there is no document to draw on. A repeat adds a count; a `tag` replaces that card and its action; an `action` (one or a list) adds buttons before Close. */
  show(message: unknown, type?: AuroraToastType, timeout?: number, tag?: string, action?: AuroraToastAction | AuroraToastAction[]): HTMLElement | null;
  /** Change one card in place and return it, or null when it is gone. A new sentence is announced. */
  update(target: string | HTMLElement, message: unknown, type?: AuroraToastType, timeout?: number, action?: AuroraToastAction | AuroraToastAction[]): HTMLElement | null;
  /** Take away the card with this tag or element and return true when one went. */
  close(target: string | HTMLElement): boolean;
  /** Take away every card of this manager and return how many went. */
  clear(): number;
  /** Pause every card of this manager until resume(). */
  hold(): AuroraToastManager;
  /** Let the cards of this manager run again with the time that was left. */
  resume(): AuroraToastManager;
  /** Take away every card of this manager and leave the toast layer. */
  destroy(): void;
}

export interface AuroraToastsStatic {
  /** Make a toast manager with its own cards and corner settings. */
  create(options?: AuroraToastOptions): AuroraToastManager;
  readonly sides: AuroraToastPosition[];
  readonly version: string;
}

export const AuroraToasts: AuroraToastsStatic;
export default AuroraToasts;
