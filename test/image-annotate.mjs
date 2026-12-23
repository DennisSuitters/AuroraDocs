// Focused checks for the image-annotate plugin: label parsing, canvas-baked pins, saved markup,
// edit in place, undo and the dialog. The test serves the project and an in-memory page itself.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name
    + (detail && !pass ? '  ' + String(detail).slice(0, 1200) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Image annotations</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/image-annotate/aurora-image-annotate.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", { id: "annotate-test", iconPath: "/icons/",'
  + ' langPath: "/lang/", plugins: ["image-annotate"], initialContent: "<p>Start here.</p>" })'
  + '.then(function (ed) { window.ed = ed; return true; });</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch (e) {
    res.writeHead(400, { 'content-type': 'text/plain' });
    res.end('bad request');
    return;
  }
  if (pathname === '/__annotate.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__annotate.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.editable, null, { timeout: 15000 });

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100">'
    + '<rect width="200" height="100" fill="#3366cc"/></svg>';
  const src = 'data:image/svg+xml;base64,' + Buffer.from(svg, 'utf8').toString('base64');

  const setup = await p.evaluate(() => {
    const ed = window.ed;
    return {
      api: !!ed.getPlugin('image-annotate'),
      command: ed.hasCommand('imageAnnotate'),
      icon: !!window.AuroraDocs && !!document.querySelector('[data-cmd="imageAnnotate"]')
    };
  });
  check('the plugin exposes its API and toolbar command',
    setup.api && setup.command, JSON.stringify(setup));

  const parsed = await p.evaluate(() => {
    const api = window.ed.getPlugin('image-annotate');
    const simple = api.parseLabels(' 10,20,Alpha\n\n30, 40, Beta, with comma\n101,5,Out\nfoo,1,No\n-1,2,Neg\n15,25,\n');
    const many = api.parseLabels(Array.from({ length: 25 }, (_, i) => (i + 1) + ',' + (i + 2) + ', L' + i).join('\n'));
    const fromArray = api.parseLabels('');
    return { simple, many, fromArray };
  });
  check('parseLabels reads x,y,text and skips blank, out-of-range and malformed lines',
    JSON.stringify(parsed.simple) === JSON.stringify([
      { x: 10, y: 20, text: 'Alpha' }, { x: 30, y: 40, text: 'Beta, with comma' }
    ]), JSON.stringify(parsed.simple));
  check('parseLabels caps labels at 20 and returns an array',
    Array.isArray(parsed.fromArray) && parsed.fromArray.length === 0
      && parsed.many.length === 20 && parsed.many[19].text === 'L19',
    JSON.stringify({ count: parsed.many.length, last: parsed.many[19] }));

  const inserted = await p.evaluate(async (imageSrc) => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    ed.setHTML('<p>Start here.</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    const figure = await api.insert({
      src: imageSrc, alt: 'Blue rectangle', caption: 'Figure 1',
      labels: '50,50,Centre\n20,30,Left side'
    });
    const live = ed.editable.querySelector('.ad-annotate');
    const connected = !!(figure && figure.isConnected && figure === live);
    const img = live && live.querySelector('img');
    const pixels = await new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = probe.naturalWidth;
        canvas.height = probe.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(probe, 0, 0);
        const center = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
        const corner = ctx.getImageData(2, 2, 1, 1).data;
        resolve({ width: canvas.width, height: canvas.height,
          center: [center[0], center[1], center[2]], corner: [corner[0], corner[1], corner[2]] });
      };
      probe.onerror = () => resolve(null);
      probe.src = img ? img.src : '';
    });
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    ed.setHTML(saved);
    const roundTrip = ed.editable.querySelector('.ad-annotate');
    return {
      returned: !!figure,
      connected,
      className: live && live.className,
      png: !!(img && /^data:image\/png;base64,/.test(img.getAttribute('src') || '')),
      alt: img && img.getAttribute('alt'),
      width: img && img.getAttribute('width'),
      height: img && img.getAttribute('height'),
      hidden: live && live.querySelector('.ad-annotate-source') && {
        text: live.querySelector('.ad-annotate-source').textContent,
        aria: live.querySelector('.ad-annotate-source').getAttribute('aria-hidden'),
        style: live.querySelector('.ad-annotate-source').getAttribute('style')
      },
      caption: live && live.querySelector('.ad-annotate-caption') && live.querySelector('.ad-annotate-caption').textContent,
      labels: live ? Array.from(live.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent) : [],
      pixels,
      savedOk: /class="ad-annotate"/.test(saved) && /ad-annotate-labels/.test(saved)
        && /ad-annotate-source/.test(saved) && /data:image\/png;base64,/.test(saved),
      cleanOk: /class="ad-annotate"/.test(clean) && /ad-annotate-labels/.test(clean)
        && /ad-annotate-source/.test(clean) && /data:image\/png;base64,/.test(clean),
      roundTrip: roundTrip ? {
        png: /^data:image\/png;base64,/.test((roundTrip.querySelector('img') || {}).getAttribute('src') || ''),
        src: roundTrip.querySelector('.ad-annotate-source') && roundTrip.querySelector('.ad-annotate-source').textContent,
        labels: Array.from(roundTrip.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent),
        width: (roundTrip.querySelector('img') || {}).getAttribute('width')
      } : null
    };
  }, src);
  check('insert bakes a PNG with numbered pins and inserts a connected figure',
    inserted.returned && inserted.connected && /ad-annotate/.test(inserted.className || '')
      && inserted.png && inserted.alt === 'Blue rectangle'
      && inserted.width === '200' && inserted.height === '100'
      && inserted.pixels && inserted.pixels.width === 200 && inserted.pixels.height === 100
      && inserted.pixels.corner.join(',') === '51,102,204'
      && inserted.pixels.center.join(',') !== '51,102,204',
    JSON.stringify(inserted));
  check('the figure keeps its hidden source, caption and label list',
    inserted.hidden && inserted.hidden.text === src && inserted.hidden.aria === 'true'
      && /display:\s*none/.test(inserted.hidden.style || '')
      && inserted.caption === 'Figure 1'
      && JSON.stringify(inserted.labels) === JSON.stringify(['Centre', 'Left side']),
    JSON.stringify({ hidden: inserted.hidden && { aria: inserted.hidden.aria, style: inserted.hidden.style }, caption: inserted.caption, labels: inserted.labels }));
  check('saved and sanitised HTML keeps the figure and survives a round trip',
    inserted.savedOk && inserted.cleanOk && inserted.roundTrip
      && inserted.roundTrip.png && inserted.roundTrip.src === src
      && JSON.stringify(inserted.roundTrip.labels) === JSON.stringify(['Centre', 'Left side'])
      && inserted.roundTrip.width === '200',
    JSON.stringify({ savedOk: inserted.savedOk, cleanOk: inserted.cleanOk, roundTrip: inserted.roundTrip }));

  // The dialog edits an existing figure in place, in one undo step.
  const edited = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    const original = ed.editable.querySelector('.ad-annotate');
    const opened = api.edit(original);
    await new Promise((r) => setTimeout(r, 80));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { opened, error: 'no dialog' };
    const inputs = dlg.querySelectorAll('.aurora-dialog-body input');
    const area = dlg.querySelector('.aurora-dialog-body textarea');
    const before = {
      src: inputs[0] ? inputs[0].value : '',
      alt: inputs[1] ? inputs[1].value : '',
      labels: area ? area.value : '',
      caption: inputs[2] ? inputs[2].value : ''
    };
    area.value = '70,30,New label';
    inputs[2].value = 'Figure 2';
    dlg.querySelector('.aurora-dialog-foot .aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const list = ed.editable.querySelectorAll('.ad-annotate-labels li');
      if (list.length === 1 && list[0].textContent === 'New label') break;
    }
    await new Promise((r) => setTimeout(r, 400));
    const live = ed.editable.querySelector('.ad-annotate');
    const after = {
      count: ed.editable.querySelectorAll('.ad-annotate').length,
      labels: live ? Array.from(live.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent) : [],
      caption: live && live.querySelector('.ad-annotate-caption') && live.querySelector('.ad-annotate-caption').textContent,
      alt: live && live.querySelector('img') && live.querySelector('img').getAttribute('alt'),
      source: live && live.querySelector('.ad-annotate-source') && live.querySelector('.ad-annotate-source').textContent,
      dialogClosed: !document.querySelector('dialog[open]')
    };
    ed.undo();
    const undone = ed.editable.querySelector('.ad-annotate');
    const undo = {
      count: ed.editable.querySelectorAll('.ad-annotate').length,
      labels: undone ? Array.from(undone.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent) : [],
      caption: undone && undone.querySelector('.ad-annotate-caption') && undone.querySelector('.ad-annotate-caption').textContent
    };
    ed.redo();
    const redone = ed.editable.querySelector('.ad-annotate');
    const redo = {
      labels: redone ? Array.from(redone.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent) : []
    };
    return { opened, before, after, undo, redo };
  });
  check('edit prefills the dialog, replaces one figure in place and keeps its source and alt',
    edited.opened && edited.before && edited.before.src === src
      && edited.before.alt === 'Blue rectangle'
      && edited.before.labels === '50,50,Centre\n20,30,Left side'
      && edited.before.caption === 'Figure 1'
      && edited.after.count === 1
      && JSON.stringify(edited.after.labels) === JSON.stringify(['New label'])
      && edited.after.caption === 'Figure 2' && edited.after.alt === 'Blue rectangle'
      && edited.after.source === src && edited.after.dialogClosed,
    JSON.stringify(edited));
  check('an edit is one undo step and redo brings it back',
    edited.undo && edited.undo.count === 1
      && JSON.stringify(edited.undo.labels) === JSON.stringify(['Centre', 'Left side'])
      && edited.undo.caption === 'Figure 1'
      && edited.redo && JSON.stringify(edited.redo.labels) === JSON.stringify(['New label']),
    JSON.stringify({ undo: edited.undo, redo: edited.redo }));

  const dbl = await p.evaluate(async () => {
    const ed = window.ed;
    const fig = ed.editable.querySelector('.ad-annotate');
    fig.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 80));
    const dlg = document.querySelector('dialog[open]');
    const area = dlg ? dlg.querySelector('.aurora-dialog-body textarea') : null;
    const value = area ? area.value : '';
    if (dlg) dlg.querySelector('.aurora-close').click();
    await new Promise((r) => setTimeout(r, 250));
    ed.closeModals();
    return { opened: !!dlg, value };
  });
  check('double-click opens the edit dialog with the saved labels',
    dbl.opened && dbl.value === '70,30,New label', JSON.stringify(dbl));

  // Invalid input and failed images are refused without adding a figure.
  const rejected = await p.evaluate(async (imageSrc) => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    const before = ed.editable.querySelectorAll('.ad-annotate').length;
    const noAlt = await api.build({ src: imageSrc, alt: '', labels: '10,10,X' });
    const badSrc = await api.insert({ src: 'javascript:alert(1)', alt: 'Bad', labels: '10,10,X' });
    const missing = await api.insert({ src: '/definitely-missing-image.png', alt: 'Missing', labels: '10,10,X' });
    const noLabels = await api.build({ src: imageSrc, alt: 'No labels', labels: 'bad lines' });
    const badTarget = api.edit(document.createElement('p'));
    const after = ed.editable.querySelectorAll('.ad-annotate').length;
    return { noAlt: noAlt === null, badSrc: badSrc === null, missing: missing === null,
      noLabels: noLabels === null, badTarget: badTarget === false, before, after };
  }, src);
  check('empty alt, unsafe or missing images and a missing label list are refused',
    rejected.noAlt && rejected.badSrc && rejected.missing && rejected.noLabels
      && rejected.badTarget && rejected.before === rejected.after,
    JSON.stringify(rejected));

  const modalInsert = await p.evaluate(async (imageSrc) => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    ed.setHTML('<p>Modal start</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    api.open();
    await new Promise((r) => setTimeout(r, 80));
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const inputs = dlg.querySelectorAll('.aurora-dialog-body input');
    const area = dlg.querySelector('.aurora-dialog-body textarea');
    inputs[0].value = imageSrc;
    inputs[1].value = 'Second picture';
    area.value = '40,60,Marker';
    inputs[2].value = 'From dialog';
    dlg.querySelector('.aurora-dialog-foot .aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      if (ed.editable.querySelector('.ad-annotate-labels li') &&
        ed.editable.querySelector('.ad-annotate-labels li').textContent === 'Marker') break;
    }
    await new Promise((r) => setTimeout(r, 400));
    const fig = ed.editable.querySelector('.ad-annotate');
    return {
      count: ed.editable.querySelectorAll('.ad-annotate').length,
      labels: fig ? Array.from(fig.querySelectorAll('.ad-annotate-labels li')).map((li) => li.textContent) : [],
      caption: fig && fig.querySelector('.ad-annotate-caption') && fig.querySelector('.ad-annotate-caption').textContent,
      alt: fig && fig.querySelector('img') && fig.querySelector('img').getAttribute('alt'),
      png: !!(fig && /^data:image\/png;base64,/.test((fig.querySelector('img') || {}).getAttribute('src') || '')),
      dialogClosed: !document.querySelector('dialog[open]')
    };
  }, src);
  check('the dialog can insert a new annotated figure at the caret',
    modalInsert.count === 1 && JSON.stringify(modalInsert.labels) === JSON.stringify(['Marker'])
      && modalInsert.caption === 'From dialog' && modalInsert.alt === 'Second picture'
      && modalInsert.png && modalInsert.dialogClosed,
    JSON.stringify(modalInsert));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(ok + '/' + total + ' image-annotate checks pass');
process.exit(ok === total ? 0 : 1);
