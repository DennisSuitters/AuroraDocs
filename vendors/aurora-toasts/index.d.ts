export type AuroraToastPosition = 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
export type AuroraToastType = 'ok' | 'info' | 'warning' | 'error';

export interface AuroraToastAction {
  /** Text of the action button. */
  label: string;
  /** Runs when the action is pressed. The card dismisses itself first. */
  onClick?: (event: MouseEvent, card: HTMLElement) => void;
}

export interface AuroraToastOptions {
  /** Corner of the window that holds the stack. Defaults to 'top-right'. */
  position?: AuroraToastPosition;
  /** Most cards in one corner, from 1 to 6. Defaults to 4. A shared corner keeps the smallest cap in use. */
  max?: number;
  /** Milliseconds a card stays, or 0 to keep it until it is closed. Defaults to 4000. */
  timeOut?: number;
  /** Theme class suffix: 'dark' or 'hc' adds `aurora-theme-dark` or `aurora-theme-hc`. */
  theme?: string;
  /** 'rtl' makes each card right-to-left. */
  direction?: 'ltr' | 'rtl' | '';
  /** Accessible label of the close button. Defaults to 'Close'. */
  closeLabel?: string;
}

export interface AuroraToastManager {
  /** Update the corner, cap, timeout and optional theme, direction and close label. Existing cards repaint for a new theme, direction or close label. */
  configure(options?: AuroraToastOptions): AuroraToastManager;
  /** Show or update a card and return it, or null when there is no document to draw on. A repeat adds a count; a `tag` replaces that card; an `action` adds a button before Close. */
  show(message: unknown, type?: AuroraToastType, timeout?: number, tag?: string, action?: AuroraToastAction): HTMLElement | null;
  /** Take away the card with this tag and return true when one went. */
  close(tag: string): boolean;
  /** Take away every card of this manager and return how many went. */
  clear(): number;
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
