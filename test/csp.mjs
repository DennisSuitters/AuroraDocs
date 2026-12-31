// The editor has to work under a Content-Security-Policy, and the docs have to state the
// parts a policy must allow. This serves the project with CSP headers, starts an editor and
// records securitypolicyviolation events, then repeats with style-src 'self' to prove that
// inline styles (used by the editor's own overlays) are the one thing a policy must allow.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';
import { policyForAll } from '../scripts/plugin-csp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
const POLICY = policyForAll(MANIFEST);
const STRICT = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'";

const pageFile = path.join(ROOT, '_csp-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>csp</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"><p>Start</p></div>'
  + '<script src="/dist/auroradocs.min.js"></script></body></html>');

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Content-Security-Policy': url.searchParams.get('strict') === '1' ? STRICT : POLICY
  });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const PORT = server.address().port;

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || ''));
    });
  });
  await p.goto('http://127.0.0.1:' + PORT + '/_csp-test.html', { waitUntil: 'load' });
  const example = fs.readFileSync(path.join(ROOT, 'examples', 'csp.html'), 'utf8');
const exampleMeta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(example);
check('examples/csp.html carries the policy generated from the plugin manifest',
  Boolean(exampleMeta) && exampleMeta[1] === POLICY, exampleMeta ? exampleMeta[1] : 'meta tag missing');
check('the core loads from the same origin', await p.evaluate(() => typeof AuroraDocs === 'function'));
  const ed = await p.evaluate(async () => {
    const e = await AuroraDocs.create('#host', {
      initialContent: '<p>Policy</p>', iconPath: '/icons/', langPath: '/lang/'
    });
    window.ed = e;
    e.focus();
    const range = document.createRange();
    range.selectNodeContents(e.editable.querySelector('p'));
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    e.toggleInline('bold');
    return { html: e.getHTML(), violations: window.__csp.slice() };
  });
  check('an editor starts under the documented CSP', /<strong>Policy<\/strong>|<b>Policy<\/b>/.test(ed.html), ed.html);
  check('the documented CSP produces no violations', ed.violations.length === 0, ed.violations.slice(0, 3).join(' | '));
  check('no page errors under CSP', errs.length === 0, errs.slice(0, 2).join(' | '));

  // The editor writes its own styles through CSSOM, which CSP does not police, so a policy
  // without 'unsafe-inline' must still boot the editor. Only inline styles in saved content
  // need 'unsafe-inline'; the docs say so.
  const strict = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await strict.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      window.__csp.push(e.violatedDirective + ' ' + (e.blockedURI || ''));
    });
  });
  await strict.goto('http://127.0.0.1:' + PORT + '/_csp-test.html?strict=1', { waitUntil: 'load' });
  await strict.evaluate(async () => {
    // A custom theme sets CSS variables as inline styles, which a strict style-src blocks.
    window.ed = await AuroraDocs.create('#host', {
      initialContent: '<p><img alt="CSP" src="/icons/bold.svg"></p>', iconPath: '/icons/', langPath: '/lang/',
      theme: 'custom', styles: { '--aurora-accent': '#0a0' }, minHeight: '300px'
    });
    window.ed.selectImage(window.ed.editable.querySelector('img'));
  });
  await strict.waitForTimeout(200);
  const strictResult = await strict.evaluate(() => {
    const overlay = document.querySelector('.aurora-img-overlay');
    const handles = document.querySelectorAll('.aurora-img-resize, .aurora-img-rotate');
    const box = overlay ? overlay.getBoundingClientRect() : null;
    return {
      violations: window.__csp.slice(),
      ready: !!(window.ed && window.ed.root),
      overlay: !!overlay,
      handles: handles.length,
      visible: !!(box && box.width > 0 && box.height > 0),
      display: overlay ? getComputedStyle(overlay).display : null
    };
  });
  check("the editor also boots with style-src 'self' alone", strictResult.ready);
  check("its own UI raises no style-src violation", strictResult.violations.length === 0, strictResult.violations.slice(0, 2).join(' | '));
  check("the image handles appear with style-src 'self' alone", strictResult.overlay && strictResult.handles === 2 && strictResult.visible && strictResult.display !== 'none', JSON.stringify(strictResult));

  // Print windows from a CSP page inherit the policy, so each document must carry no inline
  // script or handler and the opener lays out the pages itself.
  await p.evaluate(() => {
    window.ed.options.print = { pageSize: 'A4', margin: '15mm', header: 'Head {title}',
      footer: 'Foot', pageNumbers: true, title: false };
    window.ed.setHTML('<p>Policy page one</p><hr class="page-break"><p>Policy page two</p>');
    [['csp-preview', 'Preview', () => window.ed.printPreview()],
      ['csp-print', 'Print', () => window.ed.print()]].forEach((item) => {
      const btn = document.createElement('button');
      btn.id = item[0]; btn.type = 'button'; btn.textContent = item[1];
      btn.addEventListener('click', item[2]);
      document.body.appendChild(btn);
    });
  });
  const openCspWindow = async (id) => {
    const popupPromise = p.waitForEvent('popup');
    await p.click('#' + id);
    const win = await popupPromise;
    const errors = [];
    win.on('pageerror', (e) => errors.push(e.message));
    await win.waitForFunction(() => {
      const pages = document.querySelectorAll('.print-page').length;
      return pages >= 2 && document.querySelectorAll('.print-page-number').length === pages;
    }, null, { timeout: 8000 });
    const info = await win.evaluate(() => ({
      pages: document.querySelectorAll('.print-page').length,
      numbers: [...document.querySelectorAll('.print-page-number')].map((el) => el.textContent.trim()),
      headers: [...document.querySelectorAll('.print-page .running-top')].map((el) => el.textContent.trim()),
      inlineScripts: document.querySelectorAll('script').length,
      inlineHandlers: /onclick=/i.test(document.body.innerHTML),
      openerNull: window.opener === null,
      previewBar: !!document.querySelector('.preview-bar')
    }));
    return { win: win, info: info, errors: errors };
  };
  const cspPrintOk = (item) => item.info.pages >= 2 && item.info.inlineScripts === 0
    && !item.info.inlineHandlers && item.info.openerNull && item.errors.length === 0
    && item.info.numbers.every((label, i) => label === 'Page ' + (i + 1) + ' of ' + item.info.pages)
    && item.info.headers.every((text) => /^Head /.test(text));

  const preview = await openCspWindow('csp-preview');
  await preview.win.evaluate(() => { window.__printCalls = 0; window.print = function () { window.__printCalls++; }; });
  await preview.win.click('#print-preview-button');
  const printClicks = await preview.win.evaluate(() => window.__printCalls);
  await preview.win.close();
  check('print preview works under the documented CSP with no inline script',
    cspPrintOk(preview) && printClicks === 1,
    JSON.stringify({ preview: preview.info, clicks: printClicks, errors: preview.errors }));

  const printWin = await openCspWindow('csp-print');
  await printWin.win.close();
  check('print works under the documented CSP with no inline script',
    cspPrintOk(printWin) && !printWin.info.previewBar,
    JSON.stringify({ print: printWin.info, errors: printWin.errors }));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
  await b.close();
  server.close();
}

console.log(ok + '/' + total + ' CSP checks pass');
process.exit(ok === total ? 0 : 1);
