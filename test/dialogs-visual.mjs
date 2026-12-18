// The five new authoring dialogs beyond the 360 px German pass: desktop geometry, right-to-left,
// dark and high-contrast themes, keyboard use and an axe scan of each open dialog.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const AXE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../node_modules/axe-core/axe.min.js');
const NEW_DIALOGS = ['specialChars', 'documentIndex', 'gallery', 'anchors', 'printLayout'];
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const errs = [];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(e.message));

  async function openPage(lang) {
    await p.goto(BASE + '/examples/dialogs.html?lang=' + lang, { waitUntil: 'load' });
    await p.waitForFunction(() => window.ed && document.documentElement.getAttribute('data-ready') === '1',
      null, { timeout: 15000 });
    await p.addScriptTag({ path: AXE });
  }

  async function inspect(cmd) {
    return p.evaluate(async (name) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      window.ed.closeModals();
      for (let i = 0; i < 15 && document.querySelector('dialog[open]'); i++) await sleep(20);
      const button = document.querySelector('#dialogs [data-cmd="' + name + '"]');
      if (!button) return { error: 'no button' };
      button.click();
      const started = Date.now();
      while (!document.querySelector('dialog[open]') && Date.now() - started < 1500) await sleep(10);
      if (name === 'gallery') {
        while (Date.now() - started < 2500 && !document.querySelectorAll('.ad-gallery-pick').length) await sleep(20);
      }
      await sleep(40);
      const dlg = document.querySelector('dialog[open]');
      if (!dlg) return { error: 'no dialog opened' };
      const box = dlg.querySelector('.aurora-dialog-box') || dlg;
      const rect = box.getBoundingClientRect();
      const head = dlg.querySelector('.aurora-dialog-title, h1, h2, h3');
      const body = dlg.querySelector('.aurora-dialog-body');
      const foot = dlg.querySelector('.aurora-dialog-foot');
      const visible = (el) => {
        const style = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      };
      const fields = body
        ? [...body.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter(visible) : [];
      const unlabeled = fields.filter((el) => {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
        if (el.closest('label')) return false;
        if (el.id && dlg.querySelector('label[for="' + CSS.escape(el.id) + '"]')) return false;
        return true;
      }).map((el) => el.tagName.toLowerCase() + (el.type ? ':' + el.type : ''));
      const clipped = fields.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < rect.left - 1 || r.right > rect.right + 1;
      }).length;
      const buttons = foot ? [...foot.querySelectorAll('button')].filter(visible).map((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: r.left, right: r.right,
          name: (el.textContent || '').trim() || el.getAttribute('aria-label') || ''
        };
      }) : [];
      const closes = [...dlg.querySelectorAll('.ab-close, .aurora-close')].filter(visible).length;
      return {
        title: head ? (head.textContent || '').trim() : '',
        left: Math.round(rect.left), right: Math.round(rect.right), vw: window.innerWidth,
        boxOverflow: box.scrollWidth - box.clientWidth,
        bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
        footOverflow: foot ? foot.scrollWidth - foot.clientWidth : 0,
        unlabeled, clipped,
        buttonsInside: buttons.every((b) => b.left >= rect.left - 1 && b.right <= rect.right + 1),
        unnamedButtons: buttons.filter((b) => !b.name).length,
        closes,
        direction: getComputedStyle(dlg).direction,
        classes: dlg.className,
        focusInside: dlg.contains(document.activeElement)
      };
    }, cmd);
  }

  async function scan() {
    // Let the fade-zoom finish; an element mid-fade has partial opacity and axe reads its contrast
    // against the wrong background.
    await p.waitForTimeout(300);
    return p.evaluate(async () => {
      const dlg = document.querySelector('dialog[open]');
      if (!dlg) return { error: 'no open dialog' };
      const res = await axe.run(dlg, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
      return {
        violations: res.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))
      };
    });
  }

  const geometryOk = (r) => !!r && !r.error && !!r.title
    && r.left >= -1 && r.right <= r.vw + 1
    && r.boxOverflow <= 1 && r.bodyOverflow <= 1 && r.footOverflow <= 1
    && r.unlabeled.length === 0 && r.clipped === 0
    && r.buttonsInside && r.unnamedButtons === 0 && r.closes === 1 && r.focusInside;

  // Desktop width in English and German.
  for (const lang of ['en', 'de']) {
    await openPage(lang);
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.evaluate(() => { document.documentElement.removeAttribute('dir'); window.ed.setTheme('light'); });
    for (const cmd of NEW_DIALOGS) {
      const r = await inspect(cmd);
      check(lang + ' desktop ' + cmd, geometryOk(r), JSON.stringify(r));
      await p.evaluate(() => window.ed.closeModals());
    }
  }

  // Dark and high-contrast themes, with an axe scan of each open dialog.
  await openPage('en');
  await p.setViewportSize({ width: 1280, height: 900 });
  for (const theme of ['dark', 'hc']) {
    await p.evaluate((t) => window.ed.setTheme(t), theme);
    for (const cmd of NEW_DIALOGS) {
      const r = await inspect(cmd);
      const themed = !!r && !r.error && String(r.classes).split(/\s+/).includes('aurora-theme-' + theme);
      check(theme + ' desktop ' + cmd, geometryOk(r) && themed, JSON.stringify(r));
      const res = await scan();
      const bad = res.error ? [{ id: res.error, impact: 'critical', nodes: 1 }] : res.violations;
      check(theme + ' ' + cmd + ' has no serious axe violations', bad.length === 0,
        bad.map((x) => x.id + '×' + x.nodes).join(', '));
      await p.evaluate(() => window.ed.closeModals());
    }
  }
  await p.evaluate(() => window.ed.setTheme('light'));

  // Right-to-left pages in German at phone and desktop width.
  await openPage('de');
  await p.evaluate(() => { document.documentElement.setAttribute('dir', 'rtl'); });
  for (const width of [360, 1280]) {
    await p.setViewportSize({ width, height: width === 360 ? 640 : 900 });
    for (const cmd of NEW_DIALOGS) {
      const r = await inspect(cmd);
      const rtl = !!r && r.direction === 'rtl';
      check('de rtl ' + width + ' ' + cmd, geometryOk(r) && rtl, JSON.stringify(r));
      await p.evaluate(() => window.ed.closeModals());
    }
  }

  // Keyboard: focus enters the dialog, Tab stays inside, Escape closes it and returns the focus
  // to the editor.
  await openPage('en');
  await p.evaluate(() => document.documentElement.removeAttribute('dir'));
  await p.setViewportSize({ width: 1280, height: 900 });
  for (const cmd of NEW_DIALOGS) {
    const opened = await p.evaluate(async (name) => {
      window.ed.closeModals();
      await new Promise((r) => setTimeout(r, 40));
      document.querySelector('#dialogs [data-cmd="' + name + '"]').focus();
      document.querySelector('#dialogs [data-cmd="' + name + '"]').click();
      const started = Date.now();
      while (!document.querySelector('dialog[open]') && Date.now() - started < 1500) {
        await new Promise((r) => setTimeout(r, 10));
      }
      if (name === 'gallery') {
        while (!document.querySelectorAll('.ad-gallery-pick').length && Date.now() - started < 2500) {
          await new Promise((r) => setTimeout(r, 20));
        }
      }
      await new Promise((r) => setTimeout(r, 40));
      const dlg = document.querySelector('dialog[open]');
      return { open: !!dlg, inside: !!dlg && dlg.contains(document.activeElement) };
    }, cmd);
    await p.keyboard.press('Tab');
    const afterTab = await p.evaluate(() => {
      const dlg = document.querySelector('dialog[open]');
      return !!dlg && dlg.contains(document.activeElement);
    });
    await p.keyboard.press('Escape');
    const closed = await p.waitForFunction(() => !document.querySelector('dialog[open]'),
      null, { timeout: 3000 }).then(() => true).catch(() => false);
    const returned = await p.evaluate(() => window.ed.root.contains(document.activeElement));
    check('keyboard ' + cmd + ' opens with focus, Tabs inside and Escape returns focus to the editor',
      opened.open && opened.inside && afterTab && closed && returned,
      JSON.stringify({ opened, afterTab, closed, returned }));
  }

  // An axe scan in the light theme too, so a contrast or naming problem in the default look shows.
  for (const cmd of NEW_DIALOGS) {
    await inspect(cmd);
    const res = await scan();
    const bad = res.error ? [{ id: res.error, impact: 'critical', nodes: 1 }] : res.violations;
    check('light ' + cmd + ' has no serious axe violations', bad.length === 0,
      bad.map((x) => x.id + '×' + x.nodes).join(', '));
    await p.evaluate(() => window.ed.closeModals());
  }

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
}

console.log(ok + '/' + total + ' dialog visual checks pass');
process.exit(ok === total ? 0 : 1);
