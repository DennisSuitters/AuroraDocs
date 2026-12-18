// Read a stylesheet into style rules. Shared by the CSS checks so they read the same rules.
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The index just past the string starting at `i`, so braces inside a quoted value are ignored. */
export const skipString = (text, i) => {
  const quote = text[i];
  i++;
  while (i < text.length && text[i] !== quote) {
    if (text[i] === '\\') i++;
    i++;
  }
  return i + 1;
};

/**
 * Style rules as `{ selector, body, layer }`, descending into grouping at-rules. Keyframe steps
 * and `@font-face` blocks are skipped: their "selectors" name nothing in the document. `layer` is
 * the innermost `@layer` name, or null when the rule is unlayered.
 */
export function styleRules(css) {
  const out = [];
  const GROUP = /^@(media|supports|layer|container|scope|document)\b/i;
  const walk = (text, layer) => {
    let i = 0;
    while (i < text.length) {
      // `@layer a, b;` declares order without a block. Skip it whole, or the next rule's opening
      // brace would be read as its body.
      const decl = /^\s*@layer\s+[^;{]+;/i.exec(text.slice(i));
      if (decl) { i += decl[0].length; continue; }
      // Find the `{` that opens the next block, skipping quotes and parenthesised selectors.
      let j = i, paren = 0;
      while (j < text.length) {
        const c = text[j];
        if (c === '"' || c === "'") { j = skipString(text, j); continue; }
        if (c === '(') paren++;
        else if (c === ')') paren = Math.max(0, paren - 1);
        else if (c === '{' && paren === 0) break;
        else if (c === '}') { j++; continue; }
        j++;
      }
      if (j >= text.length) return;
      const prelude = text.slice(i, j).trim();
      // Matching close brace for this block.
      let depth = 0, k = j;
      while (k < text.length) {
        const c = text[k];
        if (c === '"' || c === "'") { k = skipString(text, k); continue; }
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) break; }
        k++;
      }
      const body = text.slice(j + 1, k);
      if (prelude.startsWith('@')) {
        if (GROUP.test(prelude)) {
          const named = /^@layer\s+([\w.-]+)/i.exec(prelude);
          // A nested layer is its own name; grouping at-rules keep the current layer.
          walk(body, named ? named[1] : layer);
        }
      } else if (prelude) {
        out.push({ selector: prelude, body, layer: layer || null });
      }
      i = k + 1;
    }
  };
  walk(stripComments(css), null);
  return out;
}

/** A selector's comma-separated parts, split only at the top level (`:where(a, b)` stays whole). */
export function splitSelectors(selector) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) { parts.push(selector.slice(start, i)); start = i + 1; }
  }
  parts.push(selector.slice(start));
  return parts.map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
