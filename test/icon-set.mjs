// The icon set is artwork, so it needs the same contract checks as code: every icon the editor can
// name has a file, every file has the dimensions and colour contract the toolbar relies on, the
// generated sprite and inline map carry exactly that artwork, and no two icons are the same picture
// at toolbar size. The raster checks are what "draws something" and "hard to tell apart" actually
// mean: a valid, empty <path d=""> passes every structural check and fails these.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { ROOT_META } from '../scripts/build-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = path.join(ROOT, 'icons');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};
const normalise = (markup) => markup.replace(/\s+/g, ' ').trim();

// The name list is generated from ICON_NAMES (scripts/build-icons.mjs), so this test reads the
// manifest and proves it still matches the editor instead of parsing source on every run.
const manifest = JSON.parse(fs.readFileSync(path.join(ICONS, 'names.json'), 'utf8'));
const iconNames = manifest.names;
// Plugin commands draw an icon named after the command, so the sprite carries every file in icons/.
const extraIcons = manifest.extra || [];
const allIcons = iconNames.concat(extraIcons);
const tableIcons = iconNames.filter((name) => name.indexOf('table-') === 0);
const files = fs.readdirSync(ICONS).filter((f) => f.endsWith('.svg') && f !== 'sprite.svg').sort();

const core = fs.readFileSync(path.join(ROOT, 'js', 'auroradocs.js'), 'utf8');
const start = core.indexOf('var ICON_NAMES = [');
const end = core.indexOf('];', start);
const sourceNames = [...core.slice(start, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);

check('the generated name manifest matches the editor source',
  start > 0 && JSON.stringify(iconNames) === JSON.stringify(sourceNames),
  JSON.stringify(iconNames.filter((n) => !sourceNames.includes(n))));
check('the icon list is not empty and is generated',
  iconNames.length > 80 && manifest.named === iconNames.length && manifest.icons === allIcons.length,
  iconNames.length + ' names, ' + extraIcons.length + ' plugin icons');
check('every plugin icon is a file beside the named set',
  extraIcons.length > 0 && extraIcons.every((name) => !iconNames.includes(name) && fs.existsSync(path.join(ICONS, name + '.svg'))),
  extraIcons.join(', '));
check('every icon the editor can draw has a file',
  iconNames.every((name) => fs.existsSync(path.join(ICONS, name + '.svg'))),
  iconNames.filter((name) => !fs.existsSync(path.join(ICONS, name + '.svg'))).join(', '));
check('the table actions are the documented 14', tableIcons.length === 14 && manifest.table === 14, tableIcons.join(', '));

const attrsOf = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const paintOf = (attrs) => {
  const out = { ...attrs };
  for (const key of ROOT_META) delete out[key];
  return JSON.stringify(Object.keys(out).sort().map((key) => [key, out[key]]));
};
const iconBody = (name) => {
  const text = fs.readFileSync(path.join(ICONS, name + '.svg'), 'utf8');
  const open = text.slice(0, text.indexOf('>') + 1);
  return { text, open, body: normalise(text.slice(text.indexOf('>') + 1, text.lastIndexOf('</svg>'))), paint: paintOf(attrsOf(open)) };
};

const problems = [];
const fingerprints = new Map();
for (const file of files) {
  const text = fs.readFileSync(path.join(ICONS, file), 'utf8');
  const root = text.slice(0, text.indexOf('>') + 1);
  const where = file + ': ';
  if (!/viewBox="0 0 24 24"/.test(root)) problems.push(where + 'viewBox is not 0 0 24 24');
  const width = (root.match(/(?:^|\s)width="([^"]+)"/) || [])[1];
  const height = (root.match(/(?:^|\s)height="([^"]+)"/) || [])[1];
  if ((width && width !== '24') || (height && height !== '24')) problems.push(where + 'width/height is not 24');
  if (!/aria-hidden="true"/.test(root)) problems.push(where + 'missing aria-hidden');
  if (!/currentColor/.test(text)) problems.push(where + 'does not inherit currentColor');
  if (!/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(root)) problems.push(where + 'missing SVG namespace');
  const mirrorAttr = (root.match(/\sdata-mirror="([^"]*)"/) || [])[1];
  if (mirrorAttr !== undefined && mirrorAttr !== 'true') problems.push(where + 'data-mirror must be "true"');
  if (/<script\b/i.test(text) || /\son[a-z]+\s*=/i.test(root + text.slice(root.length))) problems.push(where + 'contains script or an event handler');
  // Two icons drawn from the same geometry are the same picture, whatever their file names say.
  const body = normalise(text.slice(text.indexOf('>') + 1, text.lastIndexOf('</svg>')));
  if (!body) problems.push(where + 'draws nothing');
  else if (fingerprints.has(body)) problems.push(where + 'duplicates ' + fingerprints.get(body));
  else fingerprints.set(body, file);
}
check('every icon file follows the 24 px, currentColor, script-free contract', problems.length === 0, problems.join(' | '));

const flaggedMirror = new Set(files.filter((file) => {
  const root = fs.readFileSync(path.join(ICONS, file), 'utf8').split('>')[0];
  return /\sdata-mirror="true"/.test(root);
}).map((file) => file.slice(0, -4)));
const sourceMirror = allIcons.filter((name) => flaggedMirror.has(name));
check('the mirror manifest lists every icon marked data-mirror in icon order',
  Array.isArray(manifest.mirror) && JSON.stringify(manifest.mirror) === JSON.stringify(sourceMirror)
    && ['undo', 'redo', 'indent', 'outdent', 'fm-next', 'fm-prev'].every((name) => sourceMirror.includes(name)),
  JSON.stringify({ manifest: manifest.mirror, source: sourceMirror }));

// Ownership: every icon is drawn by the editor, a plugin or the file manager, so an orphan file does
// not keep shipping in the sprite and the inline map, and the gallery names the real owner.
const pluginNames = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8')).plugins.map((p) => p.name));
const ownerKeys = manifest.owners && typeof manifest.owners === 'object' ? Object.keys(manifest.owners) : [];
const unknownOwners = ownerKeys.flatMap((name) => String(manifest.owners[name]).split(',').map((o) => o.trim()))
  .filter((o) => o !== 'editor' && o !== 'file-manager' && !pluginNames.has(o));
check('every icon has a known owner and no orphan file is unowned',
  ownerKeys.length === allIcons.length && allIcons.every((name) => typeof manifest.owners[name] === 'string' && manifest.owners[name])
    && unknownOwners.length === 0,
  JSON.stringify({ missing: allIcons.filter((name) => !ownerKeys.includes(name)), unknownOwners }));
check('the file manager icons name their own owner',
  allIcons.filter((name) => name.indexOf('fm-') === 0).every((name) => manifest.owners[name] === 'file-manager'));
const aliases = manifest.aliases && typeof manifest.aliases === 'object' ? manifest.aliases : {};
const aliasNames = Object.keys(aliases);
check('every alias maps a deprecated name to a current icon',
  aliasNames.length > 0 && aliasNames.every((old) => !allIcons.includes(old) && allIcons.includes(aliases[old])),
  JSON.stringify(aliases));

// The transports: the sprite must be the same artwork, the inline map the same again. A sprite
// built from stale files ships the wrong toolbar while every per-file check still passes.
const spriteText = fs.readFileSync(path.join(ICONS, 'sprite.svg'), 'utf8');
const symbols = new Map([...spriteText.matchAll(/<symbol id="ad-([^"]+)"([^>]*)>([\s\S]*?)<\/symbol>/g)]
  .map((m) => {
    const attrs = attrsOf(' ' + m[2]);
    return [m[1], { attrs, viewBox: attrs.viewBox || '', paint: paintOf(attrs), body: normalise(m[3]) }];
  }));
check('the sprite carries one symbol per icon and alias, and nothing else',
  symbols.size === allIcons.length + aliasNames.length && allIcons.every((name) => symbols.has(name))
    && aliasNames.every((old) => symbols.has(old)),
  JSON.stringify({ symbols: symbols.size, missing: allIcons.filter((n) => !symbols.has(n)).concat(aliasNames.filter((n) => !symbols.has(n))),
    extra: [...symbols.keys()].filter((n) => !allIcons.includes(n) && !aliasNames.includes(n)) }));
check('every icon file ships in the sprite',
  files.length === allIcons.length && files.every((file) => symbols.has(file.slice(0, -4))),
  JSON.stringify({ files: files.length, symbols: symbols.size }));

if (symbols.size) {
  const drifted = allIcons.filter((name) => {
    const symbol = symbols.get(name);
    const file = iconBody(name);
    if (!symbol) return false;
    const fileViewBox = (file.open.match(/viewBox="([^"]+)"/) || [])[1];
    return symbol.body !== file.body || symbol.viewBox !== fileViewBox || symbol.paint !== file.paint;
  });
  check('every sprite symbol draws exactly its icon file', drifted.length === 0,
    drifted.map((name) => name + ': sprite is stale').join(', '));
  const spriteMirrorProblems = allIcons.filter((name) => {
    const symbol = symbols.get(name);
    return ((symbol && symbol.attrs['data-mirror']) === 'true') !== sourceMirror.includes(name);
  });
  check('every mirror flag ships in the sprite and no other symbol carries it',
    spriteMirrorProblems.length === 0, spriteMirrorProblems.join(', '));
}

// The offline app shell precaches the sprite, so the first visit with no network still draws a bar.
const offlineSw = fs.readFileSync(path.join(ROOT, 'sw', 'aurora-offline-sw.js'), 'utf8');
check('the offline service worker precaches the icon sprite',
  /SHELL\s*=\s*\[[^\]]*icons\/sprite\.svg/.test(offlineSw));

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage();
  await p.setContent('<!doctype html><html lang="en"><body></body></html>');
  // icons/inline.js is what a host with no icons folder (file://, a strict CSP, a bundler shipping
  // only dist/) relies on, so it has to carry the same set.
  await p.evaluate(() => { window.AuroraDocs = {}; });
  await p.addScriptTag({ path: path.join(ICONS, 'inline.js') });
  const inline = await p.evaluate(() => {
    const map = window.AuroraDocs && window.AuroraDocs.inlineIcons;
    return map ? { ...map } : null;
  });
  check('the inline map is self-registering on AuroraDocs', !!inline, inline === null ? 'AuroraDocs.inlineIcons missing' : '');
  if (inline) {
    const inlineNames = Object.keys(inline);
    check('the inline map covers every icon with SVG markup',
      allIcons.every((name) => inlineNames.includes(name))
        && inlineNames.every((name) => /^<svg[\s>]/.test(inline[name]) && /<\/svg>$/.test(inline[name])),
      JSON.stringify(allIcons.filter((n) => !inlineNames.includes(n))));
    const inlineOpen = (name) => inline[name].slice(0, inline[name].indexOf('>') + 1);
    const inlineDrift = allIcons.filter((name) => {
      if (!inline[name]) return false;
      const file = iconBody(name);
      const markup = inline[name];
      const body = normalise(markup.slice(markup.indexOf('>') + 1).replace(/<\/svg>$/, ''));
      const viewBox = (inlineOpen(name).match(/viewBox="([^"]+)"/) || [])[1];
      return body !== file.body || viewBox !== (file.open.match(/viewBox="([^"]+)"/) || [])[1]
        || paintOf(attrsOf(inlineOpen(name))) !== file.paint;
    });
    check('every inline icon draws exactly its icon file, with its root paint', inlineDrift.length === 0, inlineDrift.join(', '));
    const inlineMirrorProblems = allIcons.filter((name) => {
      const marked = /\sdata-mirror="true"/.test(inlineOpen(name));
      return marked !== sourceMirror.includes(name);
    });
    check('the inline map keeps data-mirror only on the flagged icons',
      inlineMirrorProblems.length === 0, inlineMirrorProblems.join(', '));
    const aliasProblems = aliasNames.filter((old) => {
      const symbol = symbols.get(old), target = symbols.get(aliases[old]);
      return !symbol || !target || ['body', 'viewBox', 'paint'].some((key) => symbol[key] !== target[key])
        || inline[old] !== inline[aliases[old]] || !/^<svg[\s>]/.test(inline[old] || '');
    });
    check('every alias draws its current icon in the sprite and inline map',
      aliasNames.length > 0 && aliasProblems.length === 0, JSON.stringify(aliasProblems));
  }

  // Every icon file, not only the names the editor lists: the plugin icons now travel in the same
  // sprite, so a blank or duplicated one is as visible as a blank toolbar button.
  const sources = allIcons.map((name) => fs.readFileSync(path.join(ICONS, name + '.svg'), 'utf8'));

  // The toolbar styles the icon box, not its paint: setting fill/stroke on the <svg> root turns
  // outline icons that carry fill="none" there into solid blobs.
  const editorCss = fs.readFileSync(path.join(ROOT, 'css', 'auroradocs.css'), 'utf8').replace(/@import[^;]+;/g, '');
  await p.addStyleTag({ content: editorCss });
  const paintDrift = await p.evaluate(({ sources: list, names }) => {
    document.body.style.color = 'rgb(1, 2, 3)';
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shapes = 'path,circle,rect,line,polyline,polygon,ellipse';
    const out = [];
    for (let i = 0; i < list.length; i++) {
      host.innerHTML = '<div class="plain">' + list[i] + '</div>'
        + '<div class="aurora-btn"><span class="aurora-icon">' + list[i] + '</span></div>';
      const plain = Array.from(host.querySelector('.plain svg').querySelectorAll(shapes));
      const styled = Array.from(host.querySelector('.aurora-btn .aurora-icon svg').querySelectorAll(shapes));
      for (let k = 0; k < plain.length; k++) {
        const a = getComputedStyle(plain[k]), b = getComputedStyle(styled[k]);
        if (a.fill !== b.fill || a.stroke !== b.stroke) {
          out.push(names[i] + ': ' + a.fill + '/' + a.stroke + ' -> ' + b.fill + '/' + b.stroke);
          break;
        }
      }
    }
    return out;
  }, { sources, names: allIcons });
  check('toolbar button CSS keeps each icon\'s own fill and stroke',
    paintDrift.length === 0, paintDrift.slice(0, 8).join(' | '));

  const rendered = await p.evaluate(async ({ sources, sizes }) => {
    const out = [];
    for (const source of sources) {
      const paints = source.replace(/currentColor/g, '#000');
      const entry = { ink: {}, shape: '' };
      for (const size of sizes) {
        const img = new Image();
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(paints);
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        // The artwork is painted black, so every byte that differs between two icons is coverage:
        // the alpha channel is the picture. A signature of it (rather than a hash) makes a
        // comparison that does not lean on a mixing function to distinguish shapes.
        let ink = 0;
        const alpha = [];
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] > 8) ink++;
          alpha.push(String.fromCharCode(48 + (data[i] >> 5)));
        }
        entry.ink[size] = ink;
        // Distinctness is judged at toolbar size, where a reader has to tell two actions apart.
        if (size === 24) entry.shape = alpha.join('');
      }
      out.push(entry);
    }
    return out;
  }, { sources, sizes: [16, 24, 32] });

  const tableHashesDetail = (indexes) => indexes.map((i) => allIcons[i] + ':' + rendered[i].ink[24]).join(', ');
  const blank = allIcons.map((name, i) => ({ name, ...rendered[i].ink }))
    .filter((entry) => !(entry[16] > 0 && entry[24] > 0 && entry[32] > 0));
  check('every icon, named or plugin, draws ink at 16, 24 and 32 px', blank.length === 0, JSON.stringify(blank));

  const tableIndexes = tableIcons.map((name) => allIcons.indexOf(name));
  check('every table icon draws a full toolbar-sized picture',
    tableIndexes.every((i) => rendered[i] && rendered[i].ink[24] > 120),
    JSON.stringify(tableIcons.map((name, i) => name + ':' + (rendered[tableIndexes[i]] && rendered[tableIndexes[i]].ink[24]))));
  const tableShapes = new Set(tableIndexes.map((i) => rendered[i] && rendered[i].shape));
  check('all 14 table icons render as different pictures', tableShapes.size === 14, tableHashesDetail(tableIndexes));

  const byShape = new Map();
  allIcons.forEach((name, i) => {
    const shape = rendered[i].shape;
    if (byShape.has(shape)) byShape.set(shape, byShape.get(shape).concat(name));
    else byShape.set(shape, [name]);
  });
  const collisions = [...byShape.values()].filter((names) => names.length > 1);
  check('no two icons in the set render as the same picture at toolbar size',
    collisions.length === 0, collisions.map((names) => names.join(' = ')).join(' | '));
} finally {
  await b.close();
}

console.log(ok + '/' + total + ' icon set checks pass');
process.exit(ok === total ? 0 : 1);
