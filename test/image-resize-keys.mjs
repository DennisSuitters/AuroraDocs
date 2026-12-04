// The image overlay's handles are keyboard reachable: arrows resize and rotate the selected
// image, and Shift narrows the resize step to 1 px. The overlay is UI and is never saved.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

const pageFile = path.join(ROOT, '_image-keys-test.html');
fs.writeFileSync(pageFile, '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>image keys</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="host"><p>Before</p><img id="pic" src="/favicon.svg" width="120" height="120" alt="logo"></div>'
  + '<script src="/dist/auroradocs.min.js"></script>'
  + '</body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
try {
  await p.goto(BASE + '/_image-keys-test.html', { waitUntil: 'load' });
  const setup = await p.evaluate(async () => {
    window.ed = await AuroraDocs.create('#host', {
      initialContent: '<p>Before</p><img id="pic" src="/favicon.svg" width="120" height="120" alt="logo">',
      iconPath: '/icons/', langPath: '/lang/'
    });
    ed.selectImage(document.getElementById('pic'));
    document.getElementById('pic').scrollIntoView({ block: 'center' });
    return {
      role: ed.root.querySelector('.aurora-img-overlay').getAttribute('role'),
      hidden: ed.root.querySelector('.aurora-img-overlay').getAttribute('aria-hidden'),
      resizeTab: ed.root.querySelector('.aurora-img-resize').getAttribute('tabindex'),
      rotateTab: ed.root.querySelector('.aurora-img-rotate').getAttribute('tabindex'),
      focused: ed.focusImageHandle()
    };
  });
  check('the overlay is a labelled group, not aria-hidden', setup.role === 'group' && setup.hidden === null, String(setup.role) + '/' + String(setup.hidden));
  check('both handles are in the tab order', setup.resizeTab === '0' && setup.rotateTab === '0');
  check('the API can focus the resize handle', setup.focused === true);

  const start = await p.evaluate(() => document.getElementById('pic').getAttribute('width'));
  await p.keyboard.press('ArrowRight');
  const wider = await p.evaluate(() => document.getElementById('pic').getAttribute('width'));
  check('ArrowRight widens the image by 10px', Number(start) > 0 && Number(wider) === Number(start) + 10, start + ' -> ' + wider);

  await p.keyboard.press('Shift+ArrowLeft');
  const narrower = await p.evaluate(() => document.getElementById('pic').getAttribute('width'));
  check('Shift+ArrowLeft changes it by 1px', Number(narrower) === Number(wider) - 1, wider + ' -> ' + narrower);

  await p.evaluate(() => document.querySelector('.aurora-img-rotate').focus());
  await p.keyboard.press('ArrowDown');
  const rot = await p.evaluate(() => document.getElementById('pic').getAttribute('data-rotate'));
  check('ArrowDown rotates by the 15° step', rot === '15', String(rot));

  await p.keyboard.press('Escape');
  const gone = await p.evaluate(() => document.querySelector('.aurora-img-overlay').hidden);
  check('Escape deselects the image', gone === true);

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('the overlay is never saved', !/aurora-img-overlay|aurora-img-resize/.test(saved), saved.slice(0, 100));
  check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  try { fs.unlinkSync(pageFile); } catch (e) {}
  await b.close();
}

console.log(ok + '/' + total + ' image keyboard checks pass');
process.exit(ok === total ? 0 : 1);
