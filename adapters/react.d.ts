import type { AuroraDocsOptions, AuroraEditor as AuroraEditorInstance } from '../index';

export function useAuroraDocs(options?: AuroraDocsOptions): [
  React.RefObject<HTMLDivElement | null>,
  AuroraEditorInstance | null
];

export interface AuroraReactEditorProps {
  value?: string;
  onChange?: (html: string, editor: AuroraEditorInstance) => void;
  options?: AuroraDocsOptions;
  editorRef?: React.MutableRefObject<AuroraEditorInstance | null>;
  className?: string;
  style?: React.CSSProperties;
}

export const AuroraEditor: React.ForwardRefExoticComponent<
  AuroraReactEditorProps & React.RefAttributes<AuroraEditorInstance | null>
>;

export default AuroraEditor;
