// Types for adapters/auto.js. Loaded after dist/auroradocs.js.
import type AuroraDocs from '../index';

export type AuroraDocsInstance = InstanceType<typeof AuroraDocs>;

/** Mounts every [data-aurora-docs] element inside `root` (the document by default). */
export declare function init(root?: ParentNode | Element): Promise<AuroraDocsInstance[]>;
/** Resolves with the editors the automatic mount created, or an empty array when there are none. */
export declare const ready: Promise<AuroraDocsInstance[]>;
/** The attribute that marks a host, `data-aurora-docs`. */
export declare const attribute: string;
/** The attribute its JSON options are read from, `data-aurora-options`. */
export declare const optionsAttribute: string;
