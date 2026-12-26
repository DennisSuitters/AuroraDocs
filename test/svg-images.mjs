// Focused checks for SVG data URL rejection in image plugins and the templates safe preview.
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
    + (detail && !pass ? '  ' + String(detail).slice(0, 1400) : ''));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const EVIL = '<p>Hello {{name}}</p>'
  + '<img src="/__missing-signal.png" onerror="window.top.__tplPwn = 1">'
  + '<script>window.top.__tplPwn = 2;</script>';
const BENIGN = '<p>Default {{name}}</p>';

const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SVG and preview checks</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/templates/aurora-templates.js"></script>'
  + '<script src="/plugins/image-annotate/aurora-image-annotate.js"></script>'
  + '<script src="/plugins/watermark/aurora-watermark.js"></script>'
  + '</body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch (e) {
    res.writeHead(400, { 'content-type': 'text/plain' }); res.end('bad request'); return;
  }
  if (pathname === '/__svg.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  if (pathname === '/evil-template.html' || pathname === '/benign-template.html') {
    res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
    res.end(pathname === '/evil-template.html' ? EVIL : BENIGN);
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__svg.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });

  const safe = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    host.id = 'safe-preview-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      id: 'safe-preview-test', iconPath: '/icons/', langPath: '/lang/', plugins: ['templates'],
      pluginOptions: {
        templates: {
          safePreview: true,
          templates: [{ id: 'evil', name: 'Evil template', file: '/evil-template.html' }]
        }
      }
    });
    ed.openModal('templates');
    for (let i = 0; i < 80 && !document.querySelector('.aurora-tpl-tile'); i++) await wait(50);
    const tiles = document.querySelectorAll('.aurora-tpl-tile');
    const tile = tiles[tiles.length - 1];
    if (tile) tile.click();
    for (let i = 0; i < 80 && !document.querySelector('.aurora-tpl-form .aurora-field input'); i++) await wait(50);
    const input = document.querySelector('.aurora-tpl-form .aurora-field input');
    if (input) {
      input.value = '<b>Safe</b> & Co';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    await wait(300);
    const lives = document.querySelectorAll('.aurora-tpl-live');
    const live = lives[lives.length - 1];
    const srcdoc = live ? live.getAttribute('srcdoc') || live.srcdoc || '' : '';
    const out = {
      found: !!live,
      tag: live ? live.tagName : '',
      sandbox: live ? live.getAttribute('sandbox') : null,
      hasSandbox: !!(live && live.hasAttribute('sandbox')),
      className: live ? live.className : '',
      title: live ? live.getAttribute('title') : '',
      aria: live ? live.getAttribute('aria-label') : '',
      srcdoc,
      width: live ? live.getBoundingClientRect().width : 0,
      height: live ? live.getBoundingClientRect().height : 0,
      pwn: window.__tplPwn,
      value: input ? input.value : ''
    };
    const dlg = live ? live.closest('dialog') : null;
    ed.closeModals();
    if (ed.destroy) ed.destroy();
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    return out;
  });
  check('templates safePreview renders the filled layout in a sandboxed iframe',
    safe.found && safe.tag === 'IFRAME' && safe.hasSandbox && safe.sandbox === ''
      && /aurora-tpl-live-safe/.test(safe.className)
      && safe.title !== '' && safe.aria !== ''
      && safe.width > 0 && safe.height >= 160,
    JSON.stringify({ ...safe, srcdoc: safe.srcdoc.slice(0, 160) }));
  check('templates safePreview escapes field values in srcdoc',
    /<p>Hello &lt;b&gt;Safe&lt;\/b&gt; &amp; Co<\/p>/.test(safe.srcdoc)
      && !/<b>Safe<\/b>/.test(safe.srcdoc),
    JSON.stringify({ value: safe.value, body: safe.srcdoc.slice(-260) }));
  check('templates safePreview blocks script and handler execution',
    safe.pwn === undefined && !safe.srcdoc.includes('__tplPwn = 2;window'),
    JSON.stringify({ pwn: safe.pwn }));

  const normal = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    host.id = 'default-preview-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      id: 'default-preview-test', iconPath: '/icons/', langPath: '/lang/', plugins: ['templates'],
      pluginOptions: {
        templates: { templates: [{ id: 'benign', name: 'Benign template', file: '/benign-template.html' }] }
      }
    });
    ed.openModal('templates');
    for (let i = 0; i < 80 && !document.querySelector('.aurora-tpl-tile'); i++) await wait(50);
    const tiles2 = document.querySelectorAll('.aurora-tpl-tile');
    const tile = tiles2[tiles2.length - 1];
    if (tile) tile.click();
    for (let i = 0; i < 80 && !document.querySelector('.aurora-tpl-live'); i++) await wait(50);
    const lives2 = host.querySelectorAll('.aurora-tpl-live');
    const live = lives2.length ? lives2[lives2.length - 1]
      : document.querySelectorAll('.aurora-tpl-live')[document.querySelectorAll('.aurora-tpl-live').length - 1];
    const liveForm = live ? live.closest('.aurora-tpl-form') : null;
    const input = liveForm ? liveForm.querySelector('.aurora-field input') : null;
    if (input) {
      input.value = 'Trusted';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await wait(80);
    const out = { tag: live ? live.tagName : '', html: live ? live.innerHTML : '', text: live ? live.textContent : '' };
    const dlg = live ? live.closest('dialog') : null;
    ed.closeModals();
    if (ed.destroy) ed.destroy();
    if (dlg && dlg.parentNode) dlg.parentNode.removeChild(dlg);
    return out;
  });
  check('templates default preview still renders trusted markup in a div',
    normal.tag === 'DIV' && /Default Trusted/.test(normal.text), JSON.stringify(normal));

  const images = await p.evaluate(async () => {
    const drawPng = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 80; canvas.height = 40;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#cc3366';
      ctx.fillRect(0, 0, 80, 40);
      return canvas.toDataURL('image/png');
    };
    const svg = 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#3366cc"/></svg>');
    const png = drawPng();
    const host = document.createElement('div');
    host.id = 'annotate-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      id: 'svg-annotate-test', iconPath: '/icons/', langPath: '/lang/', plugins: ['image-annotate', 'watermark'],
      initialContent: '<p>Start</p>'
    });
    const api = ed.getPlugin('image-annotate');
    const svgBuilt = await api.build({ src: svg, alt: 'SVG', labels: '50,50,Point' });
    const pngBuilt = await api.build({ src: png, alt: 'PNG', labels: '50,50,Point' });
    const relBuilt = await api.build({ src: '/favicon.svg', alt: 'Relative', labels: '50,50,Point' });
    const wm = ed.getPlugin('watermark');
    const wmSvg = wm ? wm.set('DRAFT', { image: svg }) : null;
    const wmPng = wm ? wm.set('DRAFT', { image: png }) : null;
    const out = {
      svgRejected: svgBuilt === null,
      pngAccepted: !!pngBuilt && pngBuilt.tagName === 'FIGURE',
      relativeAccepted: !!relBuilt && relBuilt.tagName === 'FIGURE',
      wmSvgImage: wmSvg ? wmSvg.image : 'no-api',
      wmPngAccepted: !!(wmPng && /^data:image\/png/.test(wmPng.image || ''))
    };
    if (ed.destroy) ed.destroy();
    return out;
  });
  check('image-annotate rejects data:image/svg+xml sources',
    images.svgRejected === true, JSON.stringify(images));
  check('image-annotate still accepts raster data URLs and relative URLs',
    images.pngAccepted && images.relativeAccepted, JSON.stringify(images));
  check('watermark rejects SVG data URLs and keeps raster data URLs',
    images.wmSvgImage === null && images.wmPngAccepted, JSON.stringify(images));

  check('no page errors', errs.length === 0, errs.join(' | '));
} catch (err) {
  check('the SVG and preview test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log(ok + '/' + total + ' SVG and preview checks pass');
process.exit(ok === total ? 0 : 1);
