import type {
  AuroraToastContainer,
  AuroraToastLabels,
  AuroraToastManager,
  AuroraToastTimeOuts,
  AuroraToastType
} from './index.js';

export interface AuroraToastrOptions {
  /** Toastr corner class: `toast-top-right`, `toast-bottom-right`, `toast-top-left` or `toast-bottom-left`. */
  positionClass?: string;
  /** Milliseconds a card stays, or a per-kind map, or 0 to keep it until closed. */
  timeOut?: number | AuroraToastTimeOuts;
  /** Most cards in one corner, from 1 to 6. */
  maxOpened?: number;
  /** Another name for `maxOpened`. */
  max?: number;
  /** Accessible label of the close button. */
  closeLabel?: string;
  /** Spoken and visible wording for close, repeat count and the two live regions. */
  labels?: AuroraToastLabels;
  /** Put each new card at the corner edge. */
  newestAtEdge?: boolean;
  /** Compact layout: smaller type and padding. */
  compact?: boolean;
  /** Theme class suffix: 'dark' or 'hc'. */
  theme?: string;
  /** 'rtl' makes each card right-to-left. */
  direction?: 'ltr' | 'rtl' | '';
  /** Draw the countdown line on a timed card. Defaults to true. */
  progressBar?: boolean;
  /** Show the close button on each card. Defaults to true. */
  closeButton?: boolean;
  /** Merge a repeat of the same message into one card instead of a second card. Defaults to false. */
  preventDuplicates?: boolean;
  /** Element, selector, function or shadow root that receives the stacks and live regions. */
  target?: AuroraToastContainer;
  /** Engine to use when both scripts are on the page. Defaults to 'toasts'. */
  engine?: 'toasts' | 'compat';
  /** Runs after a card appears, with its element. */
  onShown?: (card: HTMLElement) => void;
  /** Runs after a card leaves, with its element and close reason. */
  onHidden?: (card: HTMLElement, reason: string) => void;
  /** Runs when a card action throws or rejects; scope is 'toastAction'. */
  onError?: (scope: string, error: unknown) => void;
  /** Runs when a card is clicked. */
  onclick?: (event: MouseEvent) => void;
}

/** Per-call options: `timeOut` applies to that card only, and `tag` lets `close()` find it. */
export interface AuroraToastrCallOptions {
  timeOut?: number | AuroraToastTimeOuts;
  tag?: string;
}

export interface AuroraToastr {
  options: AuroraToastrOptions;
  success(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  info(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  warning(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  error(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  /** Remove every card. Arguments are ignored. */
  clear(...args: unknown[]): number;
  close(target: string | HTMLElement): boolean;
  destroy(): void;
}

declare const toastr: AuroraToastr;
export { toastr };
export default toastr;
export type { AuroraToastManager, AuroraToastType };
