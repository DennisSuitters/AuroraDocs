// Focused browser checks for the sign-off signature image: API insertion and validation, the
// draw and typed signature pads, clearing, editing preservation and saved-HTML round trips.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};
const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sign-off signature</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + '<script src="/plugins/sign-off/aurora-sign-off.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#host", { id: "signoff-test", iconPath: "/icons/", '
  + 'langPath: "/lang/", plugins: ["sign-off"], initialContent: "<p>Start</p>" }).then(function (ed) { '
  + 'window.ed = ed; return true; });</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch (e) { res.writeHead(400, { 'content-type': 'text/plain' }); res.end('bad request'); return; }
  if (pathname === '/__signoff-test.html') {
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

const TINY_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 1800) : ''));
};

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
  await p.goto(base + '/__signoff-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const plain = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Plain.</p>');
    const box = api.insert({ name: 'Ada Lovelace', role: 'Lead engineer', date: '21 December 2026', note: 'Signed.' });
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    return {
      exists: !!box,
      line: !!(box && box.querySelector('.ad-signoff-line')),
      img: !!(box && box.querySelector('.ad-signoff-signature')),
      savedImg: /<img[^>]+ad-signoff-signature/.test(saved),
      cleanImg: /<img[^>]+ad-signoff-signature/.test(clean),
      stamp: !!(box && box.querySelector('.ad-signoff-signed-at'))
    };
  });
  check('a sign-off without a signature keeps the existing markup, line and no timestamp',
    plain.exists && plain.line && !plain.img && !plain.savedImg && !plain.cleanImg
      && !plain.stamp, JSON.stringify(plain));

  const signed = await p.evaluate((dataUrl) => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Signed.</p>');
    const box = api.insert({ name: 'Ada Lovelace', role: 'Lead engineer', date: '2026-12-21', note: 'Signed.', signature: dataUrl });
    const img = box && box.querySelector('.ad-signoff-signature');
    const stamp = box && box.querySelector('.ad-signoff-signed-at');
    const autoAt = stamp ? stamp.getAttribute('datetime') : '';
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    ed.setHTML(clean);
    const live = ed.editable.querySelector('.ad-signoff');
    const roundImg = live && live.querySelector('.ad-signoff-signature');
    const roundStamp = live && live.querySelector('.ad-signoff-signed-at');
    return {
      box: !!box,
      line: !!(box && box.querySelector('.ad-signoff-line')),
      srcOk: !!(img && img.getAttribute('src') === dataUrl),
      alt: img && img.getAttribute('alt'),
      style: img && img.getAttribute('style'),
      beforeLine: !!(img && box && img.nextElementSibling === box.querySelector('.ad-signoff-line')),
      clean: /<img[^>]+class="ad-signoff-signature"[^>]+src="data:image\/png;base64,/.test(clean),
      roundSrc: roundImg && roundImg.getAttribute('src') === dataUrl,
      roundAlt: roundImg && roundImg.getAttribute('alt'),
      roundClass: roundImg && roundImg.className,
      stamp: !!stamp, autoAt,
      autoValid: !!autoAt && !isNaN(new Date(autoAt).getTime()),
      stampText: stamp ? stamp.textContent : '',
      cleanStamp: /<time[^>]+class="ad-signoff-signed-at"[^>]+datetime="[^"]+"/.test(clean),
      roundSignedAt: roundStamp ? roundStamp.getAttribute('datetime') : ''
    };
  }, TINY_PNG);
  check('a signature image sits above the line with descriptive alt text',
    signed.box && signed.line && signed.srcOk && signed.alt === 'Signature of Ada Lovelace'
      && /max-width:\s*240px/.test(signed.style || '') && signed.beforeLine,
    JSON.stringify(signed));
  check('a signed block gets an ISO timestamp',
    signed.stamp && signed.autoValid && signed.autoAt
      && /Signed at /.test(signed.stampText || ''),
    JSON.stringify(signed));
  check('the signature image and timestamp survive saving, sanitising and loading again',
    signed.clean && signed.roundSrc && signed.roundAlt === 'Signature of Ada Lovelace'
      && signed.roundClass === 'ad-signoff-signature'
      && signed.cleanStamp && signed.roundSignedAt === signed.autoAt,
    JSON.stringify(signed));

  const themed = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setTheme('dark');
    ed.setHTML('<p>Themed.</p>');
    const api = ed.getPlugin('sign-off');
    const box = api.insert({ name: 'Dark User', role: 'Reviewer', date: '2026-12-21', signature: dataUrl });
    await wait(50);
    const rootStyle = getComputedStyle(ed.root);
    const boxStyle = getComputedStyle(box);
    const roleStyle = getComputedStyle(box.querySelector('.ad-signoff-role'));
    const stampStyle = getComputedStyle(box.querySelector('.ad-signoff-signed-at'));
    const lineStyle = getComputedStyle(box.querySelector('.ad-signoff-line'));
    const saved = ed.getHTML();
    const clean = AuroraDocs.sanitize(saved);
    const stand = document.createElement('div');
    document.body.appendChild(stand);
    stand.innerHTML = clean;
    const outside = stand.querySelector('.ad-signoff');
    const outsideStyle = getComputedStyle(outside);
    const result = {
      rootBg: rootStyle.backgroundColor, boxBg: boxStyle.backgroundColor,
      rootFg: rootStyle.color, boxFg: boxStyle.color,
      role: roleStyle.color, stamp: stampStyle.color, line: lineStyle.borderTopColor,
      savedVar: /var\(--aurora-bg, #ffffff\)/.test(saved),
      cleanVar: /var\(--aurora-bg, #ffffff\)/.test(clean),
      outsideBg: outsideStyle.backgroundColor, outsideFg: outsideStyle.color
    };
    stand.parentNode.removeChild(stand);
    ed.setTheme('light');
    return result;
  }, TINY_PNG);
  check('a sign-off block follows the dark editor theme and keeps light fallbacks outside it',
    themed.boxBg === themed.rootBg && themed.boxBg !== 'rgb(255, 255, 255)'
      && themed.boxFg === themed.rootFg
      && themed.role === themed.stamp && themed.role !== 'rgb(85, 85, 85)'
      && themed.line === themed.rootFg
      && themed.savedVar && themed.cleanVar
      && themed.outsideBg === 'rgb(255, 255, 255)' && themed.outsideFg === 'rgb(29, 31, 35)',
    JSON.stringify(themed));

  const explicit = await p.evaluate((dataUrl) => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Fixed.</p>');
    const box = api.insert({ name: 'Fixed', signature: dataUrl, signedAt: '2026-12-23T10:00:00.000Z' });
    const stamp = box && box.querySelector('.ad-signoff-signed-at');
    const invalid = api.insert({ name: 'Bad time', signature: dataUrl, signedAt: 'not a time' });
    return {
      stamp: stamp ? stamp.getAttribute('datetime') : '',
      invalid: invalid,
      count: ed.editable.querySelectorAll('.ad-signoff').length
    };
  }, TINY_PNG);
  check('an explicit ISO signedAt is kept and an invalid time is refused',
    explicit.stamp === '2026-12-23T10:00:00.000Z'
      && explicit.invalid === null && explicit.count === 1,
    JSON.stringify(explicit));

  const localized = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Localized.</p>');
    const box = api.insert({ name: 'Localized', signature: dataUrl, signedAt: '2026-12-23T12:30:45+02:00' });
    const stamp = box && box.querySelector('.ad-signoff-signed-at');
    const iso = stamp ? stamp.getAttribute('datetime') : '';
    const expectedEn = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date('2026-12-23T10:30:45.000Z'));

    const host = document.createElement('div');
    host.id = 'signoff-de-host';
    document.body.appendChild(host);
    const de = await AuroraDocs.create(host, {
      id: 'signoff-de', iconPath: '/icons/', langPath: '/lang/', lang: 'de',
      plugins: ['sign-off'], initialContent: '<p>Deutsch</p>', title: 'Unterschrift'
    });
    await de.ready();
    const deBox = de.getPlugin('sign-off').insert({
      name: 'Deutsch', signature: dataUrl, signedAt: '2026-12-23T12:30:45+02:00'
    });
    const deStamp = deBox && deBox.querySelector('.ad-signoff-signed-at');
    const expectedDe = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date('2026-12-23T10:30:45.000Z'));
    const result = {
      iso,
      enText: stamp ? stamp.textContent : '',
      expectedEn,
      deIso: deStamp ? deStamp.getAttribute('datetime') : '',
      deText: deStamp ? deStamp.textContent : '',
      expectedDe
    };
    de.destroy();
    host.remove();
    return result;
  }, TINY_PNG);
  check('signedAt is normalized to ISO, shown in the editor language and datetime stays ISO',
    localized.iso === '2026-12-23T10:30:45.000Z'
      && localized.enText === 'Signed at ' + localized.expectedEn
      && localized.deIso === '2026-12-23T10:30:45.000Z'
      && localized.deText === 'Unterschrieben am ' + localized.expectedDe,
    JSON.stringify(localized));

  const invalidStamps = await p.evaluate((dataUrl) => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Invalid stamps.</p>');
    const notices = [];
    const notify = ed.notify.bind(ed);
    ed.notify = function (message, kind) { notices.push({ message: String(message), kind: kind }); return notify(message, kind); };
    const values = [
      '2026-12-23',
      '2026-12-23T10:00:00',
      '2025-02-29T10:00:00Z',
      '2026-12-23T24:00:00Z',
      '2026-12-23T10:00:00+0200',
      'not a time'
    ];
    const results = values.map((signedAt) => api.insert({ name: 'Bad time', signature: dataUrl, signedAt: signedAt }));
    ed.notify = notify;
    return {
      allRefused: results.every((v) => v === null),
      count: ed.editable.querySelectorAll('.ad-signoff').length,
      expected: values.length,
      notices: notices.filter((n) => n.kind === 'error' && /signed-at time is not valid/i.test(n.message)).length
    };
  }, TINY_PNG);
  check('date-only, timezone-less, non-ISO and out-of-range timestamps are refused with a notice',
    invalidStamps.allRefused && invalidStamps.count === 0
      && invalidStamps.notices === invalidStamps.expected,
    JSON.stringify(invalidStamps));

  const bad = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('sign-off');
    ed.setHTML('<p>Bad.</p>');
    const values = [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zy8+',
      'data:text/html;base64,QQ==',
      'https://example.com/signature.png',
      'data:image/png;base64,'
    ];
    const results = values.map((signature) => api.insert({ name: 'Bad', signature: signature }));
    return {
      results: results.map((v) => v === null),
      count: ed.editable.querySelectorAll('.ad-signoff').length
    };
  });
  check('unsafe or unsupported signature values are refused without inserting a block',
    bad.results.every(Boolean) && bad.count === 0, JSON.stringify(bad));

  const drawn = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Draw.</p>');
    ed.openModal('sign-off', { title: 'signOffTitle' });
    await wait(60);
    const dlg = document.querySelector('.aurora-dialog-box');
    const canvas = dlg && dlg.querySelector('canvas');
    if (!canvas) return { error: 'no canvas' };
    const r = canvas.getBoundingClientRect();
    const pe = (type, x, y, buttons) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y,
      pointerId: 1, pointerType: 'mouse', button: 0, buttons: buttons
    }));
    pe('pointerdown', 20, 30, 1);
    pe('pointermove', 60, 45, 1);
    pe('pointermove', 110, 20, 1);
    pe('pointerup', 110, 20, 0);
    const before = canvas.toDataURL('image/png');
    const name = dlg.querySelector('input[aria-label="Name"]');
    if (name) name.value = 'Draw User';
    const primary = dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const box = ed.editable.querySelector('.ad-signoff');
    const img = box && box.querySelector('.ad-signoff-signature');
    const src = img && img.getAttribute('src');
    return {
      beforeChanged: before !== dataUrl,
      box: !!box,
      name: box && box.querySelector('.ad-signoff-name') && box.querySelector('.ad-signoff-name').textContent,
      imgSrc: src && src.slice(0, 22),
      alt: img && img.getAttribute('alt'),
      dialogClosed: !document.querySelector('.aurora-dialog-box'),
      line: !!(box && box.querySelector('.ad-signoff-line'))
    };
  }, TINY_PNG);
  check('drawing on the signature pad inserts a PNG signature image',
    !drawn.error && drawn.beforeChanged && drawn.box && drawn.name === 'Draw User'
      && drawn.imgSrc === 'data:image/png;base64,' && drawn.alt === 'Signature of Draw User'
      && drawn.dialogClosed && drawn.line,
    JSON.stringify(drawn));

  const typed = await p.evaluate(async () => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Type.</p>');
    ed.openModal('sign-off', { title: 'signOffTitle' });
    await wait(60);
    const dlg = document.querySelector('.aurora-dialog-box');
    const input = dlg && dlg.querySelector('input[aria-label="Or type a signature"]');
    if (!input) return { error: 'no typed signature input' };
    input.value = 'Ada Lovelace';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const name = dlg.querySelector('input[aria-label="Name"]');
    if (name) name.value = 'Typed User';
    const primary = dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const box = ed.editable.querySelector('.ad-signoff');
    const img = box && box.querySelector('.ad-signoff-signature');
    return {
      box: !!box,
      src: img && img.getAttribute('src') && img.getAttribute('src').slice(0, 22),
      alt: img && img.getAttribute('alt'),
      dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
  });
  check('typing a signature renders it to a PNG signature image',
    !typed.error && typed.box && typed.src === 'data:image/png;base64,'
      && typed.alt === 'Signature of Typed User' && typed.dialogClosed,
    JSON.stringify(typed));

  const preserved = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Preserve.</p>');
    const api = ed.getPlugin('sign-off');
    const box = api.insert({ name: 'Keep Name', signature: dataUrl });
    const stampBefore = box.querySelector('.ad-signoff-signed-at')
      ? box.querySelector('.ad-signoff-signed-at').getAttribute('datetime') : '';
    await wait(60);
    const opened = api.edit(box);
    await wait(80);
    const dlg = document.querySelector('.aurora-dialog-box');
    const name = dlg && dlg.querySelector('input[aria-label="Name"]');
    if (name) name.value = 'Kept Name';
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-signoff');
    const img = live && live.querySelector('.ad-signoff-signature');
    const stampAfter = live && live.querySelector('.ad-signoff-signed-at')
      ? live.querySelector('.ad-signoff-signed-at').getAttribute('datetime') : '';
    return {
      opened,
      name: live && live.querySelector('.ad-signoff-name') && live.querySelector('.ad-signoff-name').textContent,
      img: !!img,
      src: img && img.getAttribute('src') && img.getAttribute('src').slice(0, 22),
      alt: img && img.getAttribute('alt'),
      stampBefore, stampAfter,
      boxes: ed.editable.querySelectorAll('.ad-signoff').length,
      dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
  }, TINY_PNG);
  check('editing a signed block keeps its signature image and timestamp when the name changes',
    preserved.opened && preserved.name === 'Kept Name' && preserved.img && preserved.src === 'data:image/png;base64,'
      && preserved.alt === 'Signature of Kept Name' && preserved.boxes === 1 && preserved.dialogClosed
      && !!preserved.stampBefore && preserved.stampAfter === preserved.stampBefore,
    JSON.stringify(preserved));

  const legacy = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Legacy.</p><div class="ad-signoff">'
      + '<img class="ad-signoff-signature" src="' + dataUrl + '" alt="Signature of Old Signer">'
      + '<div class="ad-signoff-line"></div><p class="ad-signoff-name">Old Signer</p></div>');
    const box = ed.editable.querySelector('.ad-signoff');
    const api = ed.getPlugin('sign-off');
    const before = { stamp: !!box.querySelector('.ad-signoff-signed-at') };
    const opened = api.edit(box);
    await wait(80);
    const dlg = document.querySelector('.aurora-dialog-box');
    const name = dlg && dlg.querySelector('input[aria-label="Name"]');
    if (name) name.value = 'Renamed Signer';
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-signoff');
    return {
      opened, before,
      name: live && live.querySelector('.ad-signoff-name') && live.querySelector('.ad-signoff-name').textContent,
      img: !!(live && live.querySelector('.ad-signoff-signature')),
      stamp: !!(live && live.querySelector('.ad-signoff-signed-at')),
      savedStamp: /ad-signoff-signed-at/.test(ed.getHTML()),
      boxes: ed.editable.querySelectorAll('.ad-signoff').length
    };
  }, TINY_PNG);
  check('editing a legacy signed block with no timestamp keeps no timestamp',
    legacy.opened && legacy.before.stamp === false
      && legacy.name === 'Renamed Signer' && legacy.img && !legacy.stamp && !legacy.savedStamp
      && legacy.boxes === 1,
    JSON.stringify(legacy));

  const useNow = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Legacy time.</p><div class="ad-signoff">'
      + '<img class="ad-signoff-signature" src="' + dataUrl + '" alt="Signature of Old Signer">'
      + '<div class="ad-signoff-line"></div><p class="ad-signoff-name">Old Signer</p></div>');
    const box = ed.editable.querySelector('.ad-signoff');
    const api = ed.getPlugin('sign-off');
    const beforeStamp = !!box.querySelector('.ad-signoff-signed-at');
    const opened = api.edit(box);
    await wait(80);
    const dlg = document.querySelector('.aurora-dialog-box');
    const nowBtn = dlg && Array.from(dlg.querySelectorAll('button')).find((b) => /Use current time/.test(b.textContent));
    if (nowBtn) nowBtn.click();
    const primary = dlg && dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-signoff');
    const stamp = live && live.querySelector('.ad-signoff-signed-at');
    const iso = stamp ? stamp.getAttribute('datetime') : '';
    const dt = iso ? new Date(iso) : null;
    return {
      opened, beforeStamp,
      buttonFound: !!nowBtn,
      buttonClass: nowBtn ? nowBtn.className : '',
      dialogClosed: !document.querySelector('.aurora-dialog-box'),
      stampFound: !!stamp,
      iso,
      valid: !!dt && !isNaN(dt.getTime())
        && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(iso),
      text: stamp ? stamp.textContent : '',
      boxes: ed.editable.querySelectorAll('.ad-signoff').length
    };
  }, TINY_PNG);
  check('Use current time adds a timestamp to an older signed block without re-signing',
    useNow.opened && useNow.beforeStamp === false && useNow.buttonFound
      && /ad-signoff-use-now/.test(useNow.buttonClass) && useNow.dialogClosed
      && useNow.stampFound && useNow.valid && /^Signed at /.test(useNow.text || '')
      && useNow.boxes === 1,
    JSON.stringify(useNow));

  const cleared = await p.evaluate(async (dataUrl) => {
    const ed = window.ed;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    ed.setHTML('<p>Clear.</p>');
    const api = ed.getPlugin('sign-off');
    const box = api.insert({ name: 'Clear Me', signature: dataUrl });
    await wait(60);
    api.edit(box);
    await wait(80);
    const dlg = document.querySelector('.aurora-dialog-box');
    const clearBtn = dlg && Array.from(dlg.querySelectorAll('button')).find((b) => /Clear signature/.test(b.textContent));
    if (!clearBtn) return { error: 'no clear button' };
    clearBtn.click();
    const primary = dlg.querySelector('.aurora-primary');
    if (primary) primary.click();
    await wait(550);
    const live = ed.editable.querySelector('.ad-signoff');
    return {
      box: !!live,
      line: !!(live && live.querySelector('.ad-signoff-line')),
      img: !!(live && live.querySelector('.ad-signoff-signature')),
      savedImg: /ad-signoff-signature/.test(ed.getHTML()),
      stamp: !!(live && live.querySelector('.ad-signoff-signed-at')),
      savedStamp: /ad-signoff-signed-at/.test(ed.getHTML()),
      dialogClosed: !document.querySelector('.aurora-dialog-box')
    };
  }, TINY_PNG);
  check('clearing the signature removes the image and timestamp but keeps the signature line',
    !cleared.error && cleared.box && cleared.line && !cleared.img && !cleared.savedImg
      && !cleared.stamp && !cleared.savedStamp && cleared.dialogClosed,
    JSON.stringify(cleared));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(`${ok}/${total} sign-off signature checks pass`);
process.exit(ok === total ? 0 : 1);
