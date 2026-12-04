/* AuroraDocs React adapter (optional).
 *
 * This file is not part of the editor core and has no runtime dependency beyond React and the
 * AuroraDocs ES module. Import it from a React app:
 *
 *   import { AuroraEditor, useAuroraDocs } from 'auroradocs/adapters/react.js';
 */
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import AuroraDocs from '../dist/auroradocs.esm.js';

/** Creates an editor on mount, destroys it on unmount, and exposes the editor instance. */
export function useAuroraDocs(options = {}) {
  const hostRef = useRef(null);
  const [editor, setEditor] = useState(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    let alive = true;
    const host = hostRef.current;
    if (!host) return undefined;
    const opts = Object.assign({}, optionsRef.current);
    delete opts.onReady;
    let created = null;
    AuroraDocs.create(host, opts).then((ed) => {
      created = ed;
      if (alive) setEditor(ed);
    });
    return () => {
      alive = false;
      if (created) created.destroy();
    };
  }, []);

  return [hostRef, editor];
}

/**
 * A controlled/uncontrolled React field.
 *
 *   <AuroraEditor value={html} onChange={setHtml} options={{ ribbon: true }} />
 *
 * `value` is written only when it differs from the editor, so typing does not replace the DOM
 * under the caret. `editorRef` receives the instance (or use a callback ref).
 */
export const AuroraEditor = React.forwardRef(function AuroraEditor(props, ref) {
  const { value, onChange, options, editorRef, className, style, ...rest } = props;
  const [hostRef, editor] = useAuroraDocs(options || {});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!editor) return undefined;
    const listener = () => { if (onChangeRef.current) onChangeRef.current(editor.getHTML(), editor); };
    editor.on('change', listener);
    return () => editor.off('change', listener);
  }, [editor]);

  useEffect(() => {
    if (editor && value != null && value !== editor.getHTML()) editor.setHTML(value);
  }, [editor, value]);

  useImperativeHandle(ref, () => editor, [editor]);
  useEffect(() => { if (editorRef) editorRef.current = editor; }, [editor, editorRef]);

  return React.createElement('div', Object.assign({ ref: hostRef, className, style }, rest));
});

export default AuroraEditor;
