// A plugin dialog with no title option falls back to `t(type + 'Title')` in the core, and `t`
// returns the key itself when the key is missing: the heading then reads `citationsTitle`.
// Nothing else in the suite opens a plugin dialog, so that text shipped once and was found in a
// browser. This check reads the sources first (fast, every plugin) and then opens the dialogs of
// the plugins added in the authoring batch.
//
//   node test/dialog-titles.mjs --static    source scan only, no browser and no server
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginFiles } from '../scripts/plugin-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const STATIC_ONLY = process.argv.includes('--static');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + String(detail).slice(0, 300) : ''));
};

/** One language block, found by its opening brace and closed with a string-aware brace walk. */
function blockOf(src, lang) {
  const at = src.search(new RegExp('\\b' + lang + '\\s*:\\s*\\{'));
  if (at < 0) return null;
  const open = src.indexOf('{', at);
  let depth = 0, i = open, quote = '';
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = '';
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
  }
  return src.slice(open + 1, i);
}

/** The keys of a `{ key: 'value', ... }` object, read outside its quoted values. */
function keysOf(block) {
  const keys = new Set();
  if (!block) return keys;
  let quote = '', expectKey = true;
  for (let i = 0; i < block.length; i++) {
    const c = block[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) { quote = ''; expectKey = true; }
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === ',') { expectKey = true; continue; }
    if (!expectKey) continue;
    const m = /^([A-Za-z_]\w*)\s*:\s*/.exec(block.slice(i, i + 120));
    if (m) { keys.add(m[1]); i += m[0].length - 1; expectKey = false; continue; }
    if (/[,{}\s]/.test(c)) continue;
    expectKey = false;
  }
  return keys;
}

/** The modal types a plugin registers. */
function modalsOf(src) {
  return [...new Set([...src.matchAll(/registerModal\(\s*(['"])([\w-]+)\1/g)].map((m) => m[2]))];
}

/**
 * True when the source passes a title in an `openModal(type, ...)` call. The argument list is
 * walked to its closing parenthesis, so a title in a later call is never counted for this one.
 */
function titleOption(src, type) {
  const re = new RegExp('openModal\\(\\s*([\'"])' + type.replace(/[-]/g, '\\-') + '\\1', 'g');
  let m;
  while ((m = re.exec(src))) {
    const open = src.indexOf('(', m.index);
    let depth = 0, quote = '', i = open;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') { i++; continue; }
        if (c === quote) quote = '';
        continue;
      }
      if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) break; }
    }
    if (/\btitle\s*:/.test(src.slice(m.index, i))) return true;
  }
  return false;
}

// The core holds the shared keys every plugin can fall back to, such as linkTitle.
const coreKeys = new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(ROOT, 'lang/en.json'), 'utf8'))));
const chunkListing = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'plugin-chunks.json'), 'utf8'));
const chunksByMain = new Map();
for (const chunk of chunkListing) {
  if (!chunksByMain.has(chunk.main)) chunksByMain.set(chunk.main, []);
  chunksByMain.get(chunk.main).push(chunk.file);
}

const scanned = [];
for (const file of pluginFiles(ROOT)) {
  // A lazy chunk registers its dialogs with the main plugin's strings, so scan both together.
  const mainSrc = fs.readFileSync(path.join(ROOT, 'plugins', file), 'utf8');
  const chunkFiles = chunksByMain.get(file) || [];
  const src = [mainSrc].concat(chunkFiles.map((rel) =>
    fs.readFileSync(path.join(ROOT, 'plugins', rel), 'utf8'))).join('\n');
  const modals = modalsOf(src);
  if (!modals.length) continue;
  const keys = new Set([...coreKeys, ...keysOf(blockOf(src, 'en'))]);
  const commands = [...new Set([...src.matchAll(/addCommand\(\{\s*name:\s*(['"])([\w-]+)\1/g)].map((m) => m[2]))];
  const named = file.split('/')[0];
  const bad = [];
  for (const type of modals) {
    // The core asks for exactly `<type>Title`, so a hyphenated type needs a title option.
    const needed = type + 'Title';
    if (!keys.has(needed) && !titleOption(src, type)) bad.push(type + ' (needs ' + needed + ')');
  }
  scanned.push({ name: named, file, modals, bad, keys: [...keys], commands, chunks: chunkFiles });
}

check('the scan finds the plugin dialogs', scanned.length >= 20,
  scanned.length + ' plugins with a registered dialog');
for (const plugin of scanned) {
  check(plugin.name + ' names every dialog', plugin.bad.length === 0, plugin.bad.join(', '));
}

if (!STATIC_ONLY) {
  const { chromium } = await import('playwright-core');
  // Only the dialogs that open on a page with no state yet; the rest are covered above.
  const PAGES = ['chart', 'callouts', 'cross-references', 'citations', 'merge-fields', 'glossary',
    'document-properties', 'style-check', 'version-compare'];
  // A probe page of its own: index.html loads the full bundle, whose copy of a plugin can be older
  // than the file in the plugin folder, and the plugin demo pages do not expose their editor.
  const probeFile = path.join(ROOT, '_dialog-titles-test.html');
  const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
    'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
    'aurora-commands.js', 'aurora-extras.js'];
  fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<title>dialog titles</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
    scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
    PAGES.map((name) => '<script src="/dist/plugins/' + name + '/aurora-' + name + '.min.js"></script>').join('') +
    '<script>window.probes = {};' +
    'window.probe = function (name) {' +
    '  if (window.probes[name]) return Promise.resolve(window.probes[name]);' +
    '  var host = document.createElement("div"); host.id = "probe-" + name; document.body.appendChild(host);' +
    '  return AuroraDocs.create(host, { plugins: [name] }).then(function (ed) {' +
    '    window.probes[name] = ed; return ed; });' +
    '};</script></body></html>');
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE + '/_dialog-titles-test.html', { waitUntil: 'load' });
    for (const name of PAGES) {
      const plugin = scanned.find((entry) => entry.name === name);
      if (!plugin) { check(name + ' dialog heading is readable text', false, 'plugin not scanned'); continue; }
      const errsBefore = errs.length;
      // The command buttons, not openModal(): a bare openModal() skips the title option the plugin
      // passes at its own call site, so it would report the fallback as a bug on every plugin.
      const result = await p.evaluate(async ({ name, commands }) => {
        try {
          await window.probe(name);
          const buttons = commands
            .map((cmd) => document.querySelector('#probe-' + name + ' [data-cmd="' + cmd + '"]'))
            .filter((button) => button && !button.disabled);
          const out = [];
          for (const button of buttons) {
            button.click();
            await new Promise((r) => setTimeout(r, 250));
            const dlg = document.querySelector('dialog[open]');
            if (!dlg) continue;
            const el = dlg.querySelector('.aurora-dialog-head h3') || dlg.querySelector('h3');
            out.push({ cmd: button.getAttribute('data-cmd'), text: el ? el.textContent.trim() : '' });
            dlg.close();
            await new Promise((r) => setTimeout(r, 150));
          }
          return { out, buttons: buttons.length };
        } catch (e) {
          return { error: e.message };
        }
      }, { name, commands: plugin.commands });
      const opened = result.out || [];
      const raw = opened.filter((x) => !x.text || /^[A-Za-z][\w-]*Title$/.test(x.text) ||
        plugin.keys.includes(x.text));
      const bad = raw.map((x) => x.cmd + '="' + x.text + '"');
      if (result.error) bad.push(result.error);
      if (!result.error && !opened.length) bad.push('no dialog opened from ' + result.buttons + ' buttons');
      check(name + ' opens its dialog with a readable heading', bad.length === 0,
        bad.length ? bad.join(', ') : opened.map((x) => x.cmd + '="' + x.text + '"').join(', '));
      if (errs.length > errsBefore) check(name + ' page has no script errors', false, errs.slice(-2).join(' | '));
    }
    await p.close();
  } finally {
    await b.close();
    try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
  }
}

console.log(ok + '/' + total + ' dialog title checks pass');
process.exit(ok === total ? 0 : 1);
