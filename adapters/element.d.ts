// Types for adapters/element.js. Loaded after dist/auroradocs.js.
import type AuroraDocs from '../index';

export type AuroraDocsInstance = InstanceType<typeof AuroraDocs>;

export declare class AuroraDocsElement extends HTMLElement {
  constructor();
  /** Resolves with the editor once it is built. */
  readonly ready: Promise<AuroraDocsInstance>;
  readonly editor: AuroraDocsInstance | null;
  /** The document HTML. Setting it replaces the content. */
  value: string;
  getHTML(): string;
  setHTML(html: string): this;
  save(): Promise<string>;
}

export interface AuroraDocsElementEvents {
  'aurora-ready': CustomEvent<{ editor: AuroraDocsInstance }>;
  'aurora-change': CustomEvent<{ html: string }>;
  'aurora-save': CustomEvent<{ html: string }>;
}

declare global {
  interface HTMLElementTagNameMap {
    'aurora-docs': AuroraDocsElement;
  }
}

/** Defines <aurora-docs> (or another tag name). Returns the tag it defined. */
export declare function defineElement(name?: string): string;
