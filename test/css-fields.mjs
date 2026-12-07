// The dialog field skin belongs to the host's form stylesheet.
//
// `css/auroradocs.css` leaves dialog form fields to the page: their defaults live in the
// low-priority `aurora.fields` cascade layer, so a CMS's own `input`/`select`/`textarea` rules win
// whatever the specificity or load order. Two things have to stay true for that promise to hold:
//
//   1. Every rule that skins a field control (the built-in `.aurora-field` fields and the plugin
//      dialogs that carry `.ad-form-input`, the map search and coordinate boxes, the font picker,
//      the template form) is inside that layer, or uses the `:where()` zero-specificity form. A
//      rule left unlayered does not just tie: it outranks every layered default and takes the
//      skin back.
//   2. No declaration carrying `!important` targets a field control, except under the opt-out
//      class `.aurora-form-styles-editor` (`dialog: { formStyles: 'editor' }`), which exists to
//      pin the editor's own skin on purpose.
//
// The same two checks run against `dist/auroradocs.min.css`, so the built CSS is held to the
// contract too (the minifier must keep the layer), and `dist/auroradocs.min.js` must carry the
// opt-out class the stylesheet keys on. This reads files and runs no browser.
//
//   node test/css-fields.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CSS_FILE = 'css/auroradocs.css';
const DIST_CSS = 'dist/auroradocs.min.css';
const DIST_JS = 'dist/auroradocs.min.js';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 600) : ''));
};

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The index just past the string starting at `i`, so braces inside a quoted value are ignored. */
const skipString = (text, i) => {
  const quote = text[i];
  i++;
  while (i < text.length && text[i] !== quote) {
    if (text[i] === '\\') i++;
    i++;
  }
  return i + 1;
};

/**
 * Style rules as `{ selector, body, layer }`, descending into grouping at-rules. Keyframe steps and
 * `@font-face` blocks are skipped: their "selectors" name nothing in the document. `layer` is the
 * innermost `@layer` name, or null when the rule is unlayered.
 */
function styleRules(css) {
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
const splitSelectors = (selector) => {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < selector.length; i++) {
    const c = selector[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) { parts.push(selector.slice(start, i)); start = i + 1; }
  }
  parts.push(selector.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
};

// `input`, `select` or `textarea` as a type selector, not the tail of `.ad-form-input`.
const FIELD_ELEMENT = /(?:^|[\s(,>+~])(?:input|select|textarea)(?![\w-])/i;
// The dialog itself, or any part of a field: `.aurora-field`, `-control`, `-row`, `-check`.
const FIELD_SCOPE = /\.aurora-(?:dialog|field)/i;
// Field skins outside `.aurora-field`: the plugin dialogs with their own control class or wrapper.
const PLUGIN_FIELD_SCOPE = /\.osm-map-find-box|\.osm-map-coords|\.aurora-gf-search|\.aurora-gf-cat|\.aurora-tpl-form|\.aurora-img-source|\.aurora-link-suggest-box/i;
const OPT_OUT = /\.aurora-form-styles-editor\b/;
// The no-layers fallback repeats the skin on purpose, and only for engines where the layer is inert.
const FALLBACK = /\.aurora-no-layers\b/;

const isFieldSelector = (selector) => FIELD_SCOPE.test(selector) && FIELD_ELEMENT.test(selector);
// `.ad-form-input` is the control itself (the type selector is hidden in the class name).
const isPluginFieldSelector = (selector) => /\.(?:ad-form-input|aurora-gf-search|aurora-gf-cat)\b/.test(selector)
  || (PLUGIN_FIELD_SCOPE.test(selector) && FIELD_ELEMENT.test(selector));
const isFieldSkinSelector = (selector) => !OPT_OUT.test(selector) && (isFieldSelector(selector) || isPluginFieldSelector(selector));

/** Field-scoped style rules whose declarations carry `!important`, outside the opt-out class. */
function offenders(css) {
  const found = [];
  for (const rule of styleRules(css)) {
    if (!/!\s*important/i.test(rule.body)) continue;
    for (const selector of splitSelectors(rule.selector)) {
      if (OPT_OUT.test(selector)) continue;
      if (isFieldSelector(selector) || isPluginFieldSelector(selector)) found.push(selector);
    }
  }
  return found;
}

/** Field skin rules that are not in the `aurora.fields` layer (and not `:where()`, which ties). */
function unlayered(css) {
  const found = [];
  for (const rule of styleRules(css)) {
    if (rule.layer === 'aurora.fields' || FALLBACK.test(rule.selector)) continue;
    for (const selector of splitSelectors(rule.selector)) {
      if (isFieldSkinSelector(selector) && !/^:where\(/.test(selector)) found.push(selector);
    }
  }
  return found;
}

const css = fs.readFileSync(path.join(ROOT, CSS_FILE), 'utf8');

/* ---------- 1. the scan reads the rules it is meant to guard ---------- */

const guarded = styleRules(css)
  .flatMap((rule) => splitSelectors(rule.selector))
  .filter(isFieldSelector);
// A `:where(a, b, c)` group counts once, so the file's field selectors are the floor; the number
// moving down would mean the scan stopped reading part of the sheet.
check('the scan finds the dialog and field rules it guards', guarded.length >= 8, guarded.length + ' selectors');

// The exact surfaces the scan is meant to see. A renamed class would otherwise drop out of the
// scan silently, and the rule that lost it would pass as "not a field rule".
const REQUIRED_FIELD_SCOPES = ['.aurora-field', '.aurora-dialog', '.ad-form-input', '.osm-map-find-box',
  '.osm-map-coords', '.aurora-gf-search', '.aurora-tpl-form', '.aurora-img-source', '.aurora-link-suggest-box'];
const seenScopes = styleRules(css).flatMap((rule) => splitSelectors(rule.selector))
  .filter((selector) => !OPT_OUT.test(selector) && (isFieldSelector(selector) || isPluginFieldSelector(selector)));
const missingScopes = REQUIRED_FIELD_SCOPES.filter((scope) => !seenScopes.some((selector) => selector.includes(scope)));
check('the guarded set still covers every field surface', missingScopes.length === 0, 'missing ' + missingScopes.join(', '));

// The opt-out exists to pin the same skin, so it must repeat the layer's declarations rather than
// drifting into a slightly different form. Sizing (height, min-height) is deliberately different.
function declarations(body) {
  const out = {};
  for (const part of String(body).split(';')) {
    const colon = part.indexOf(':');
    if (colon < 0) continue;
    out[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).replace(/!\s*important/gi, '').trim();
  }
  return out;
}
const layeredSkin = styleRules(css).find((rule) => rule.layer === 'aurora.fields' && /\.aurora-field input:not/.test(rule.selector));
const optOutSkin = styleRules(css).find((rule) => OPT_OUT.test(rule.selector) && /\.aurora-dialog-body/.test(rule.selector));
const SKIN_KEYS = ['box-sizing', 'padding', 'border', 'border-radius', 'background', 'color', 'font'];
const drift = SKIN_KEYS.filter((key) => !layeredSkin || !optOutSkin
  || declarations(layeredSkin.body)[key] !== declarations(optOutSkin.body)[key]);
check('the formStyles: editor opt-out repeats the layered skin exactly', drift.length === 0,
  'differs on ' + drift.join(', '));

// The layer has to be declared before the first rule fills it; a rule that creates the layer would
// fix its order at that point, and a host sheet loaded earlier could no longer win.
const declared = css.search(/@layer\s+aurora\.fields\s*;/);
const firstFilled = css.search(/@layer\s+aurora\.fields\s*\{/);
check('the aurora.fields layer is declared before its first rule', declared >= 0 && firstFilled > declared,
  'declared at ' + declared + ', first used at ' + firstFilled);
  check('the stylesheet carries a no-layers fallback for older engines', /\.aurora-no-layers \.aurora-field\b/.test(css));
  check('the coarse-pointer form minimum is 44px, not 40px',
    !/min-height:\s*40px/.test(css) && (css.match(/min-height:\s*44px/g) || []).length >= 2);

/* ---------- 2. the stylesheet keeps its hands off the field skin ---------- */

const found = offenders(css);
check('no !important declaration styles a dialog or field input, select or textarea',
  found.length === 0, found.join(' | '));

const loose = unlayered(css);
check('every dialog and plugin field skin rule is in the aurora.fields layer',
  loose.length === 0, loose.join(' | '));

/* ---------- 3. the scan itself catches a re-pin, including inside at-rule groups ---------- */

const plain = offenders('.aurora .aurora-field input { border: 0 !important; }');
check('it flags a field rule that re-pins the skin', plain.length === 1, JSON.stringify(plain));

const nested = offenders('@layer aurora.fields { @media (max-width: 640px) { :where(.aurora-dialog select) { font-size: 16px !important; } } }');
check('it flags a re-pin inside @layer and @media', nested.length === 1, JSON.stringify(nested));

const control = offenders(
  '.aurora-cm-check input { width: auto !important; }\n' +
  '.ad-form-element-main { padding: 0 !important; }\n' +
  '.aurora-dialog button { padding: 0 !important; }'
);
check('it leaves context-menu checks, plugin buttons and dialog buttons alone', control.length === 0, JSON.stringify(control));

const pluginPin = offenders('.ad-form-input { border: 0 !important; }');
check('it flags a plugin field that re-pins the skin with !important', pluginPin.length === 1, JSON.stringify(pluginPin));

const optOut = offenders('.aurora-dialog.aurora-form-styles-editor .aurora-field input { border: 0 !important; }');
check('it allows the formStyles: editor opt-out to pin the field skin', optOut.length === 0, JSON.stringify(optOut));

const unlayeredProbe = unlayered('.ad-form-add .ad-form-input { flex: 1 1 auto; }');
check('it flags a plugin field rule left outside the layer', unlayeredProbe.length === 1, JSON.stringify(unlayeredProbe));

const layeredProbe = unlayered('@layer aurora.fields { .ad-form-add .ad-form-input { flex: 1 1 auto; } }');
check('it accepts a plugin field rule inside the layer', layeredProbe.length === 0, JSON.stringify(layeredProbe));

const statementProbe = styleRules('@layer a, b; .x { color: red }');
check('a bare @layer statement does not swallow the rule after it',
  statementProbe.length === 1 && statementProbe[0].selector === '.x', JSON.stringify(statementProbe));

/* ---------- 4. the built stylesheet keeps the same contract ---------- */

const distCss = fs.readFileSync(path.join(ROOT, DIST_CSS), 'utf8');
const distRules = styleRules(distCss);
check('the minified stylesheet still carries the aurora.fields layer',
  distRules.some((rule) => rule.layer === 'aurora.fields'), 'no layered rule in ' + DIST_CSS);
check('the minified stylesheet has no !important field re-pin',
  offenders(distCss).length === 0, offenders(distCss).join(' | '));
check('the minified stylesheet keeps every field skin in the layer',
  unlayered(distCss).length === 0, unlayered(distCss).join(' | '));
check('the minified stylesheet carries the formStyles: editor skin',
  /aurora-form-styles-editor/.test(distCss), 'aurora-form-styles-editor missing from ' + DIST_CSS);

check('the minified stylesheet carries the no-layers fallback',
  /\.aurora-no-layers \.aurora-field\b/.test(distCss), 'aurora-no-layers missing from ' + DIST_CSS);

const distJs = fs.readFileSync(path.join(ROOT, DIST_JS), 'utf8');
check('the built script carries the formStyles: editor class',
  /aurora-form-styles-editor/.test(distJs), 'aurora-form-styles-editor missing from ' + DIST_JS);
check('the built script carries the no-layers detection',
  /aurora-no-layers/.test(distJs), 'aurora-no-layers missing from ' + DIST_JS);
check('the built script marks every dialog field control',
  /aurora-field-input/.test(distJs), 'aurora-field-input missing from ' + DIST_JS);

console.log(`${ok}/${total} css field checks pass`);
process.exit(ok === total ? 0 : 1);
