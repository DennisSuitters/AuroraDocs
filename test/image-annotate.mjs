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

const corsSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60">'
  + '<rect width="120" height="60" fill="#cc3366"/></svg>';
const corsServer = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  if (pathname !== '/cors.svg' && pathname !== '/nocors.svg') {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
    return;
  }
  const headers = { 'content-type': MIME['.svg'], 'cache-control': 'no-store' };
  if (pathname === '/cors.svg') headers['access-control-allow-origin'] = '*';
  res.writeHead(200, headers);
  res.end(corsSvg);
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  await new Promise((resolve) => corsServer.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const corsBase = 'http://127.0.0.1:' + corsServer.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__annotate.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.editable, null, { timeout: 15000 });

  // Raster source: image-annotate bakes a PNG and refuses SVG data URLs.
  const src = await p.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 200; canvas.height = 100;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3366cc';
    ctx.fillRect(0, 0, 200, 100);
    return canvas.toDataURL('image/png');
  });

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
    const inputs = dlg.querySelectorAll('.aurora-dialog-body input[type="text"]');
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

  // The dialog preview places pins by clicks and drags and keeps the text list in sync.
  const interactive = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    const fig = ed.editable.querySelector('.ad-annotate');
    const opened = api.edit(fig);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let ready = false;
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const img = document.querySelector('dialog[open] .ad-annotate-preview-img');
      const wrap = document.querySelector('dialog[open] .ad-annotate-preview');
      if (img && img.complete && img.naturalWidth > 0 && wrap && wrap.getBoundingClientRect().width > 0) {
        ready = true;
        break;
      }
    }
    const dlg = document.querySelector('dialog[open]');
    if (!dlg || !ready) return { opened, ready, error: 'preview not ready', hasDialog: !!dlg };
    const img = dlg.querySelector('.ad-annotate-preview-img');
    const area = dlg.querySelector('textarea');
    const beforePins = dlg.querySelectorAll('.ad-annotate-pin').length;
    const rect = img.getBoundingClientRect();
    const pin = dlg.querySelector('.ad-annotate-pin');
    pin.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, button: 0, pointerId: 7, pointerType: 'mouse',
      clientX: rect.left + rect.width * 0.7, clientY: rect.top + rect.height * 0.3
    }));
    document.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse',
      clientX: rect.left + rect.width * 0.2, clientY: rect.top + rect.height * 0.8
    }));
    document.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse',
      clientX: rect.left + rect.width * 0.2, clientY: rect.top + rect.height * 0.8
    }));
    const afterDrag = area.value;
    img.dispatchEvent(new MouseEvent('click', {
      bubbles: true, cancelable: true,
      clientX: rect.left + rect.width * 0.5, clientY: rect.top + rect.height * 0.5
    }));
    const afterClick = area.value;
    const clickLines = afterClick.split('\n');
    const clickParts = (clickLines[1] || '').split(',');
    const clickX = Number(clickParts[0]);
    const clickY = Number(clickParts[1]);
    const clickText = clickParts[2] || '';
    const clickGeo = clickParts[0] + ',' + clickParts[1];
    const pinsAfterClick = dlg.querySelectorAll('.ad-annotate-pin').length;
    const secondPin = dlg.querySelectorAll('.ad-annotate-pin')[1] || null;
    const pinText = secondPin ? secondPin.textContent : '';
    const pinLabel = secondPin ? secondPin.getAttribute('aria-label') : '';
    dlg.querySelector('.aurora-dialog-foot .aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      if (ed.editable.querySelectorAll('.ad-annotate-labels li').length === 2) break;
    }
    await wait(350);
    const live = ed.editable.querySelector('.ad-annotate');
    return {
      opened, ready, beforePins, afterDrag, afterClick, clickX, clickY, clickText, clickGeo,
      firstClickLine: clickLines[0] || '', pinsAfterClick, pinText, pinLabel,
      count: ed.editable.querySelectorAll('.ad-annotate').length,
      labels: live ? [...live.querySelectorAll('.ad-annotate-labels li')].map((li) => li.textContent) : [],
      geometry: live && live.querySelector('.ad-annotate-geometry') ? live.querySelector('.ad-annotate-geometry').textContent : '',
      dialogClosed: !document.querySelector('dialog[open]')
    };
  });
  check('the dialog preview shows pins, drags a pin and adds a pin on click',
    interactive.opened && interactive.ready && interactive.beforePins === 1
      && interactive.afterDrag === '20,80,New label'
      && interactive.firstClickLine === '20,80,New label'
      && interactive.clickText === 'Label 2'
      && interactive.clickX >= 48 && interactive.clickX <= 52
      && interactive.clickY >= 47 && interactive.clickY <= 52
      && interactive.pinsAfterClick === 2 && interactive.pinText === '2'
      && /Label 2: Label 2/.test(interactive.pinLabel || ''),
    JSON.stringify(interactive));
  check('saving click and drag positions keeps both labels and their geometry',
    interactive.count === 1 && interactive.dialogClosed
      && JSON.stringify(interactive.labels) === JSON.stringify(['New label', 'Label 2'])
      && interactive.geometry.indexOf('20,80\n') === 0
      && interactive.geometry.split('\n')[1] === interactive.clickGeo,
    JSON.stringify(interactive));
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
    dbl.opened && dbl.value === interactive.afterClick, JSON.stringify(dbl));

  // Keyboard pins: arrows move, Shift moves by 5%, Delete/Backspace remove with focus restore.
  const keyboard = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const fig = ed.editable.querySelector('.ad-annotate');
    const opened = api.edit(fig);
    let ready = false;
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const img = document.querySelector('dialog[open] .ad-annotate-preview-img');
      if (img && img.complete && img.naturalWidth > 0
        && document.querySelectorAll('dialog[open] .ad-annotate-pin').length === 2) {
        ready = true;
        break;
      }
    }
    const dlg = document.querySelector('dialog[open]');
    if (!dlg || !ready) return { opened, ready, error: 'preview not ready', hasDialog: !!dlg };
    const area = dlg.querySelector('.aurora-dialog-body textarea');
    area.value = '10,20,A\n30,40,B\n50,60,C';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    const first = dlg.querySelector('.ad-annotate-pin');
    first.focus();
    const focusable = document.activeElement === first;
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true, cancelable: true }));
    const liveEl = dlg.querySelector('.ad-annotate-live');
    const afterMove = {
      value: area.value,
      left: first.style.left,
      top: first.style.top,
      focused: document.activeElement === first,
      aria: first.getAttribute('aria-label'),
      live: liveEl ? liveEl.textContent : '',
      liveRole: liveEl ? liveEl.getAttribute('role') : '',
      liveMode: liveEl ? liveEl.getAttribute('aria-live') : ''
    };
    dlg.querySelector('.aurora-dialog-foot .aurora-primary').click();
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const geo = ed.editable.querySelector('.ad-annotate-geometry');
      if (geo && geo.textContent.indexOf('11,25\n') === 0) break;
    }
    await wait(350);
    const live = ed.editable.querySelector('.ad-annotate');
    const saved = {
      geometry: live && live.querySelector('.ad-annotate-geometry') ? live.querySelector('.ad-annotate-geometry').textContent : '',
      labels: live ? [...live.querySelectorAll('.ad-annotate-labels li')].map((li) => li.textContent) : [],
      closed: !document.querySelector('dialog[open]')
    };

    api.edit(live);
    let ready2 = false;
    for (let i = 0; i < 40; i++) {
      await wait(50);
      const img = document.querySelector('dialog[open] .ad-annotate-preview-img');
      if (img && img.complete && img.naturalWidth > 0
        && document.querySelectorAll('dialog[open] .ad-annotate-pin').length === 3) {
        ready2 = true;
        break;
      }
    }
    const dlg2 = document.querySelector('dialog[open]');
    if (!dlg2 || !ready2) {
      if (dlg2) dlg2.querySelector('.aurora-close') && dlg2.querySelector('.aurora-close').click();
      ed.closeModals();
      return { opened, ready, focusable, afterMove, saved, ready2, error: 'second preview not ready' };
    }
    const area2 = dlg2.querySelector('.aurora-dialog-body textarea');
    const pins = () => [...dlg2.querySelectorAll('.ad-annotate-pin')];
    const press = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const last = pins()[2];
    last.focus();
    press(last, 'Delete');
    const liveEl2 = dlg2.querySelector('.ad-annotate-live');
    const afterLastDelete = {
      count: pins().length,
      value: area2.value,
      activeIndex: pins().indexOf(document.activeElement),
      live: liveEl2 ? liveEl2.textContent : ''
    };
    const firstPin = pins()[0];
    firstPin.focus();
    press(firstPin, 'Backspace');
    const afterFirstBackspace = {
      count: pins().length,
      value: area2.value,
      activeIndex: pins().indexOf(document.activeElement)
    };
    press(document.activeElement, 'Delete');
    const afterAllDeleted = {
      count: pins().length,
      value: area2.value,
      activeIsArea: document.activeElement === area2,
      activeTag: document.activeElement ? document.activeElement.tagName : ''
    };
    dlg2.querySelector('.aurora-close').click();
    await wait(250);
    ed.closeModals();
    return { opened, ready, focusable, afterMove, saved, afterLastDelete, afterFirstBackspace, afterAllDeleted };
  });
  check('focused pins move with arrow keys and Shift arrows and save their new position',
    keyboard.opened && keyboard.ready && keyboard.focusable
      && keyboard.afterMove && keyboard.afterMove.value === '11,25,A\n30,40,B\n50,60,C'
      && keyboard.afterMove.left === '11%' && keyboard.afterMove.top === '25%'
      && keyboard.afterMove.focused
      && keyboard.saved && keyboard.saved.closed
      && keyboard.saved.geometry.indexOf('11,25\n30,40\n50,60') === 0
      && JSON.stringify(keyboard.saved.labels) === JSON.stringify(['A', 'B', 'C']),
    JSON.stringify(keyboard));
  check('pin movement updates its aria-label and announces the new position in a polite live region',
    keyboard.afterMove && /Label 1: A at 11%, 25%/.test(keyboard.afterMove.aria || '')
      && keyboard.afterMove.liveRole === 'status' && keyboard.afterMove.liveMode === 'polite'
      && /Label 1: A moved to 11%, 25%\./.test(keyboard.afterMove.live || ''),
    JSON.stringify(keyboard.afterMove));
  check('deleting a pin announces its label in the live region',
    keyboard.afterLastDelete && /Label 3: C removed\./.test(keyboard.afterLastDelete.live || ''),
    JSON.stringify(keyboard.afterLastDelete));
  check('Delete and Backspace remove pins and restore focus to next, previous or the label field',
    keyboard.afterLastDelete && keyboard.afterLastDelete.count === 2
      && keyboard.afterLastDelete.value === '11,25,A\n30,40,B'
      && keyboard.afterLastDelete.activeIndex === 1
      && keyboard.afterFirstBackspace && keyboard.afterFirstBackspace.count === 1
      && keyboard.afterFirstBackspace.value === '30,40,B'
      && keyboard.afterFirstBackspace.activeIndex === 0
      && keyboard.afterAllDeleted && keyboard.afterAllDeleted.count === 0
      && keyboard.afterAllDeleted.value === ''
      && keyboard.afterAllDeleted.activeIsArea && keyboard.afterAllDeleted.activeTag === 'TEXTAREA',
    JSON.stringify(keyboard));

  // Cross-origin images need CORS headers; the same test serves one image with and one without.
  const cors = await p.evaluate(async ({ corsSrc, noCorsSrc }) => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    ed.setHTML('<p>CORS start</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    const before = ed.editable.querySelectorAll('.ad-annotate').length;
    const good = await api.insert({ src: corsSrc, alt: 'Cross origin image', labels: '50,50,Remote' });
    const afterGood = ed.editable.querySelectorAll('.ad-annotate').length;
    const bad = await api.insert({ src: noCorsSrc, alt: 'Blocked image', labels: '50,50,Blocked' });
    const afterBad = ed.editable.querySelectorAll('.ad-annotate').length;
    const notice = (document.querySelector('.aurora-left') || {}).textContent || '';
    const live = ed.editable.querySelector('.ad-annotate');
    return {
      before, good: !!good, afterGood,
      png: !!(live && /^data:image\/png;base64,/.test((live.querySelector('img') || {}).getAttribute('src') || '')),
      source: live && live.querySelector('.ad-annotate-source') ? live.querySelector('.ad-annotate-source').textContent : '',
      bad: bad === null, afterBad, notice
    };
  }, { corsSrc: corsBase + '/cors.svg', noCorsSrc: corsBase + '/nocors.svg' });
  check('a cross-origin image with CORS headers can be annotated and inserted',
    cors.before === 0 && cors.good && cors.afterGood === 1 && cors.png
      && cors.source === corsBase + '/cors.svg',
    JSON.stringify(cors));
  check('a cross-origin image without CORS headers fails cleanly with a notice',
    cors.bad && cors.afterBad === 1 && /could not be loaded/i.test(cors.notice || ''),
    JSON.stringify(cors));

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
    const inputs = dlg.querySelectorAll('.aurora-dialog-body input[type="text"]');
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

  // The source row matches the core image dialog: Upload and Files (AuroraFM).
  const picker = await p.evaluate(async (imageSrc) => {
    const ed = window.ed;
    const api = ed.getPlugin('image-annotate');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.setHTML('<p>Picker start</p>');
    const para = ed.editable.querySelector('p');
    const range = document.createRange();
    range.selectNodeContents(para);
    range.collapse(false);
    ed._setSelectionRange(range);
    api.open();
    await wait(80);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog' };
    const body = dlg.querySelector('.aurora-dialog-body');
    const srcInput = body.querySelector('input[type="text"][aria-label="Image address"]');
    const altInput = body.querySelector('input[type="text"][aria-label="Alternative text"]');
    const area = body.querySelector('textarea');
    const fileInput = body.querySelector('input[type="file"]');
    const buttons = [...body.querySelectorAll('button')];
    const upload = buttons.find((b) => b.textContent.trim() === 'Upload');
    const files = buttons.find((b) => b.textContent.trim() === 'Files');
    const row = srcInput ? srcInput.closest('.aurora-field-row') : null;
    const controls = {
      srcInput: !!srcInput, altInput: !!altInput, area: !!area,
      upload: !!upload, files: !!files,
      fileAccept: fileInput ? fileInput.getAttribute('accept') : '',
      rowHasAll: !!(row && srcInput && upload && files && row.contains(srcInput) && row.contains(upload) && row.contains(files))
    };
    const realFm = window.AuroraFM;
    const realOpenFm = ed.openFileManager;
    const calls = [];
    let fmMode = '';
    const pickedAsset = { type: 'image', provider: 'local', filename: 'picked.svg', title: 'Picked title', alt: 'Picked image alt', src: imageSrc };
    window.AuroraFM = {
      open: function (opts) {
        calls.push(opts || {});
        return Promise.resolve(pickedAsset);
      }
    };
    ed.openFileManager = function (opts) {
      fmMode = opts && opts.mode;
      return realOpenFm.call(ed, opts);
    };
    let picked;
    try {
      if (files) files.click();
      await wait(120);
      const preview = dlg.querySelector('.ad-annotate-preview-img');
      picked = {
        fmMode,
        openCalls: calls.length,
        accept: calls[0] ? calls[0].accept : '',
        source: srcInput ? srcInput.value : '',
        alt: altInput ? altInput.value : '',
        previewLoaded: !!(preview && !preview.hidden && preview.complete && preview.naturalWidth > 0),
        dialogOpen: !!document.querySelector('dialog[open]')
      };
      if (area) {
        area.value = '50,50,Picked pin';
        area.dispatchEvent(new Event('input', { bubbles: true }));
      }
      dlg.querySelector('.aurora-dialog-foot .aurora-primary').click();
      for (let i = 0; i < 40; i++) {
        await wait(50);
        if (ed.editable.querySelector('.ad-annotate-labels li') &&
          ed.editable.querySelector('.ad-annotate-labels li').textContent === 'Picked pin') break;
      }
      await wait(350);
    } finally {
      if (realFm === undefined) delete window.AuroraFM;
      else window.AuroraFM = realFm;
      ed.openFileManager = realOpenFm;
    }
    const fig = ed.editable.querySelector('.ad-annotate');
    return {
      controls, picked,
      inserted: {
        count: ed.editable.querySelectorAll('.ad-annotate').length,
        labels: fig ? [...fig.querySelectorAll('.ad-annotate-labels li')].map((li) => li.textContent) : [],
        alt: fig && fig.querySelector('img') ? fig.querySelector('img').getAttribute('alt') : '',
        source: fig && fig.querySelector('.ad-annotate-source') ? fig.querySelector('.ad-annotate-source').textContent : '',
        png: !!(fig && /^data:image\/png;base64,/.test((fig.querySelector('img') || {}).getAttribute('src') || '')),
        dialogClosed: !document.querySelector('dialog[open]')
      }
    };
  }, src);
  check('the source row has Upload and Files controls, and Files opens AuroraFM in image mode',
    picker.controls && picker.controls.rowHasAll && picker.controls.fileAccept === 'image/*'
      && picker.picked && picker.picked.fmMode === 'image' && picker.picked.openCalls === 1
      && picker.picked.accept === 'image/*' && picker.picked.source === src
      && picker.picked.alt === 'Picked image alt' && picker.picked.previewLoaded
      && picker.picked.dialogOpen,
    JSON.stringify({ controls: picker.controls, picked: picker.picked }));
  check('a figure inserted from the AuroraFM picker keeps the picked source and alt',
    picker.inserted && picker.inserted.count === 1
      && JSON.stringify(picker.inserted.labels) === JSON.stringify(['Picked pin'])
      && picker.inserted.alt === 'Picked image alt' && picker.inserted.source === src
      && picker.inserted.png && picker.inserted.dialogClosed,
    JSON.stringify(picker.inserted));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
  if (corsServer.listening) await new Promise((resolve) => corsServer.close(resolve));
}

console.log(ok + '/' + total + ' image-annotate checks pass');
process.exit(ok === total ? 0 : 1);
