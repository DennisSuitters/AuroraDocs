#!/usr/bin/env node
// Generates the two derived copies of plugins/watermark/aurora-watermark.css:
//
//   css/auroradocs.css   editor rules, scoped to .aurora-editable
//   js/aurora-extras.js  print preview and print window rules
//
// Edit the plugin stylesheet and run `node build-watermark-css.mjs` (npm run build does it).
//
// Modes:
//   node build-watermark-css.mjs          write both generated blocks
//   node build-watermark-css.mjs --check  write nothing; exit 1 if either block is stale

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitSelectors, skipString } from './scripts/css-rules.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const SOURCE = path.join(ROOT, 'plugins', 'watermark', 'aurora-watermark.css');
const CORE = path.join(ROOT, 'css', 'auroradocs.css');
const EXTRAS = path.join(ROOT, 'js', 'aurora-extras.js');

const CORE_START = '/* >>> generated from plugins/watermark/aurora-watermark.css by build-watermark-css.mjs — do not edit <<< */';
const CORE_END = '/* <<< generated <<< */';

const check = process.argv.includes('--check');

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** Top-level style and grouping blocks as `{ prelude, body }`. */
function parseBlocks(css) {
  const blocks = [];
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;
    let j = i;
    while (j < css.length && css[j] !== '{' && css[j] !== ';') {
      if (css[j] === '"' || css[j] === "'") j = skipString(css, j);
      else j++;
    }
    if (j >= css.length) break;
    const prelude = css.slice(i, j).trim();
    if (css[j] === ';') { i = j + 1; continue; }
    let depth = 0, k = j;
    while (k < css.length) {
      const c = css[k];
      if (c === '"' || c === "'") { k = skipString(css, k); continue; }
      if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) break; }
      k++;
    }
    blocks.push({ prelude, body: css.slice(j + 1, k) });
    i = k + 1;
  }
  return blocks;
}

function declarations(body) {
  return body.split(';').map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function scopeSelectors(prelude) {
  return splitSelectors(prelude).map((selector) => '.aurora-editable ' + selector).join(', ');
}

function scopedCss(blocks, indent = '') {
  const out = [];
  for (const block of blocks) {
    if (block.prelude.startsWith('@')) {
      const inner = scopedCss(parseBlocks(block.body), indent + '  ');
      out.push(indent + block.prelude.replace(/\s+/g, ' ') + ' {\n' + inner + '\n' + indent + '}');
    } else {
      const decls = declarations(block.body).map((decl) => indent + '  ' + decl + ';').join('\n');
      out.push(indent + scopeSelectors(block.prelude) + ' {\n' + decls + '\n' + indent + '}');
    }
  }
  return out.join('\n');
}

function minifiedCss(blocks) {
  return blocks.map((block) => {
    if (block.prelude.startsWith('@')) {
      return block.prelude.replace(/\s+/g, ' ') + '{' + minifiedCss(parseBlocks(block.body)) + '}';
    }
    const selectors = splitSelectors(block.prelude).join(',');
    const decls = declarations(block.body)
      .map((decl) => decl.replace(/\s*:\s*/, ':').replace(/,\s+/g, ',')).join(';');
    return selectors + '{' + decls + '}';
  }).join('');
}

function replaceBlock(text, file, block) {
  const i = text.indexOf(CORE_START), j = text.indexOf(CORE_END, i + CORE_START.length);
  if (i < 0 || j < 0) {
    console.error('build-watermark-css: the generated block markers are missing from ' + path.relative(ROOT, file));
    process.exit(1);
  }
  return text.slice(0, i) + block + text.slice(j + CORE_END.length);
}

function replaceAssignment(text, file, value) {
  const prefix = '    var wmCss = ';
  const i = text.indexOf(prefix);
  if (i < 0) {
    console.error('build-watermark-css: the generated assignment is missing from ' + path.relative(ROOT, file));
    process.exit(1);
  }
  const lineEnd = text.indexOf('\n', i);
  const assignment = prefix + JSON.stringify(value) + ';';
  return text.slice(0, i) + assignment + text.slice(lineEnd);
}

const blocks = parseBlocks(stripComments(fs.readFileSync(SOURCE, 'utf8')));
if (!blocks.length) {
  console.error('build-watermark-css: ' + path.relative(ROOT, SOURCE) + ' has no CSS rules');
  process.exit(1);
}

const coreBlock = CORE_START + '\n' + scopedCss(blocks) + '\n' + CORE_END;
const printCss = minifiedCss(blocks);

const files = [CORE, EXTRAS].map((file) => {
  const before = fs.readFileSync(file, 'utf8');
  const next = file === CORE
    ? replaceBlock(before, file, coreBlock)
    : replaceAssignment(before, file, printCss);
  return { file, before, next };
});
const stale = files.filter(({ before, next }) => before !== next);

if (check) {
  if (stale.length) {
    console.error('build-watermark-css: out of date: '
      + stale.map(({ file }) => path.relative(ROOT, file)).join(', ') + ' — run npm run build');
    process.exit(1);
  }
  console.log('build-watermark-css: generated blocks are up to date');
  process.exit(0);
}

for (const { file, next } of stale) fs.writeFileSync(file, next);
console.log('build-watermark-css: wrote '
  + (stale.length ? stale.map(({ file }) => path.relative(ROOT, file)).join(', ') : 'nothing (already current)'));
