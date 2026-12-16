import type { AuroraToastLabels, AuroraToastManager, AuroraToastTimeOuts, AuroraToastType } from './index';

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
  /** Put each new card at the corner edge. */
  newestAtEdge?: boolean;
  /** Recent cards kept for history, 0 to 100. */
  history?: number;
  /** Built-in text for close, counts and helper actions. */
  labels?: AuroraToastLabels;
}

/** Per-call options: `timeOut` applies to that card only. */
export interface AuroraToastrCallOptions {
  timeOut?: number | AuroraToastTimeOuts;
}

export interface AuroraToastr {
  options: AuroraToastrOptions;
  success(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  info(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  warning(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  error(message: unknown, title?: string, override?: AuroraToastrCallOptions): HTMLElement | null;
  clear(): number;
  close(target: string | HTMLElement): boolean;
  destroy(): void;
}

declare const toastr: AuroraToastr;
export { toastr };
export default toastr;
export type { AuroraToastManager, AuroraToastType };
