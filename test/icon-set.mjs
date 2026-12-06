// The icon set is artwork, so it needs the same contract checks as code: every icon the editor can
// name has a file, every file has the dimensions and colour contract the toolbar relies on, and the
// 14 contextual table actions stay visually distinct at toolbar size. The last check rasterises
// each table icon and compares pixels, which is what "hard to tell apart" actually means.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = path.join(ROOT, 'icons');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

// ICON_NAMES is the editor's own list: the contract is that every name in it resolves to a file.
const core = fs.readFileSync(path.join(ROOT, 'js', 'auroradocs.js'), 'utf8');
const start = core.indexOf('var ICON_NAMES = [');
const end = core.indexOf('];', start);
const iconNames = [...core.slice(start, end).matchAll(/'([^']+)'/g)].map((m) => m[1]);
const tableIcons = iconNames.filter((name) => name.indexOf('table-') === 0);
const files = fs.readdirSync(ICONS).filter((f) => f.endsWith('.svg')).sort();

check('the icon list is read from the editor source', iconNames.length > 80, iconNames.length + ' names');
check('every icon the editor can draw has a file',
  iconNames.every((name) => fs.existsSync(path.join(ICONS, name + '.svg'))),
  iconNames.filter((name) => !fs.existsSync(path.join(ICONS, name + '.svg'))).join(', '));
check('the table actions are the documented 14', tableIcons.length === 14, tableIcons.join(', '));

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
  if (/<script\b/i.test(text) || /\son[a-z]+\s*=/i.test(root + text.slice(root.length))) problems.push(where + 'contains script or an event handler');
  // Two icons drawn from the same geometry are the same picture, whatever their file names say.
  const body = text.slice(text.indexOf('>') + 1).replace(/\s+/g, ' ').trim();
  if (fingerprints.has(body)) problems.push(where + 'duplicates ' + fingerprints.get(body));
  else fingerprints.set(body, file);
}
check('every icon file follows the 24 px, currentColor, script-free contract', problems.length === 0, problems.join(' | '));

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage();
  await p.setContent('<!doctype html><html lang="en"><body></body></html>');
  const svgs = tableIcons.map((name) => fs.readFileSync(path.join(ICONS, name + '.svg'), 'utf8'));
  const rendered = await p.evaluate(async (sources) => {
    const out = [];
    for (const source of sources) {
      // currentColor has no meaning in a standalone image; paint it black so the geometry is what
      // is compared.
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source.replace(/currentColor/g, '#000'));
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 96; canvas.height = 96;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 96, 96);
      const data = ctx.getImageData(0, 0, 96, 96).data;
      let hash = 2166136261, ink = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 8) ink++;
        hash ^= data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24);
        hash = Math.imul(hash, 16777619);
      }
      out.push({ hash: (hash >>> 0).toString(16), ink });
    }
    return out;
  }, svgs);

  check('every table icon draws ink at toolbar size', rendered.every((r) => r.ink > 120),
    JSON.stringify(tableIcons.map((n, i) => n + ':' + (rendered[i] && rendered[i].ink))));
  const hashes = new Set(rendered.map((r) => r.hash));
  check('all 14 table icons render as different pictures', rendered.length === 14 && hashes.size === 14,
    tableIcons.map((n, i) => n + '=' + (rendered[i] && rendered[i].hash)).join(', '));
} finally {
  await b.close();
}

console.log(ok + '/' + total + ' icon set checks pass');
process.exit(ok === total ? 0 : 1);
