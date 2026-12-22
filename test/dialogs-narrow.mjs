// Every authoring dialog at 360 px: the box stays on the screen, the body does not scroll sideways,
// every field and footer button stays inside the box, every field has a label, and the dialog shows
// one close button. The German page is checked too, because its words are longer than the English
// ones.
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 360, height: 640 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const NEW_DIALOGS = ['specialChars', 'documentIndex', 'gallery', 'anchors', 'printLayout',
    'watermark', 'qrCode', 'timeline', 'signOff', 'tableOfAuthorities'];

  for (const lang of ['en', 'de']) {
    await p.goto(BASE + '/examples/dialogs.html?lang=' + lang, { waitUntil: 'load' });
    await p.waitForFunction(() => window.ed && document.documentElement.getAttribute('data-ready') === '1',
      null, { timeout: 15000 });
    const buttons = await p.$$eval('#dialogs [data-cmd]', (els) => els.map((el) => el.getAttribute('data-cmd')));
    check(lang + ': the page offers the whole authoring dialog set',
      buttons.length >= 24 && NEW_DIALOGS.every((name) => buttons.includes(name)), buttons.join(','));

    for (const cmd of buttons) {
      const result = await p.evaluate(async (name) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        window.ed.closeModals();
        for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await sleep(20);
        const button = document.querySelector('#dialogs [data-cmd="' + name + '"]');
        button.click();
        const started = Date.now();
        while (!document.querySelector('dialog[open]') && Date.now() - started < 1500) await sleep(10);
        if (name === 'gallery') {
          while (Date.now() - started < 2500 && !document.querySelectorAll('.ad-gallery-pick').length) await sleep(20);
        }
        await sleep(50);
        const dlg = document.querySelector('dialog[open]');
        if (!dlg) return { error: 'no dialog opened' };
        const box = dlg.querySelector('.aurora-dialog-box') || dlg;
        const rect = box.getBoundingClientRect();
        const head = dlg.querySelector('.aurora-dialog-title, h1, h2, h3');
        const foot = dlg.querySelector('.aurora-dialog-foot');
        const footButtons = foot ? [...foot.querySelectorAll('button')].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: (el.textContent || '').trim().slice(0, 20), left: Math.round(r.left), right: Math.round(r.right), shown: r.width > 0 };
        }) : [];
        const body = dlg.querySelector('.aurora-dialog-body');
        const visible = (el) => {
          const style = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        const fields = body ? [...body.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter(visible) : [];
        const unlabeled = fields.filter((el) => {
          if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
          if (el.closest('label')) return false;
          if (el.id && dlg.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return false;
          return true;
        }).map((el) => el.tagName.toLowerCase() + (el.type ? ':' + el.type : ''));
        const clipped = fields.filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < rect.left - 1 || r.right > rect.right + 1;
        }).map((el) => (el.id || el.name || el.tagName.toLowerCase()));
        const visibleCloses = [...dlg.querySelectorAll('.ab-close, .aurora-close')].filter(visible)
          .map((el) => (el.textContent || '').trim() || el.className);
        const out = {
          title: head ? (head.textContent || '').trim() : '',
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          vw: window.innerWidth,
          boxOverflow: box.scrollWidth - box.clientWidth,
          footOverflow: foot ? foot.scrollWidth - foot.clientWidth : 0,
          footButtons: footButtons,
          bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
          unlabeled,
          clipped,
          closes: visibleCloses
        };
        window.ed.closeModals();
        for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await sleep(20);
        return out;
      }, cmd);

      const name = lang + ' ' + cmd;
      if (result.error) { check(name, false, result.error); continue; }
      const inside = result.left >= -1 && result.right <= result.vw + 1;
      // A button that is hidden (an action with nothing to do yet) has no place to check.
      const buttonsInside = result.footButtons.filter((b2) => b2.shown)
        .every((b2) => b2.left >= result.left - 1 && b2.right <= result.right + 1);
      check(name, !!result.title && inside && result.boxOverflow <= 1 && result.bodyOverflow <= 1 &&
        result.footOverflow <= 1 && buttonsInside && result.unlabeled.length === 0 &&
        result.clipped.length === 0 && result.closes.length === 1,
      JSON.stringify(result));
    }
  }

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
}

console.log(ok + '/' + total + ' narrow dialog checks pass');
process.exit(ok === total ? 0 : 1);
