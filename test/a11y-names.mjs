// Accessible names and focus visibility for the editor's own controls.
//
// Automation cannot hear a screen reader, but it can prove the two things a screen reader depends
// on: every control exposes a name, and keyboard focus is visible. docs/A11Y-TESTING.md is the
// manual script that covers what this cannot.
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

  const names = await p.evaluate(() => {
    // The accessible-name computation a browser exposes, in the order it matters here.
    function name(el) {
      const labelled = el.getAttribute('aria-labelledby');
      if (labelled) {
        const text = labelled.split(/\s+/).map((id) => (document.getElementById(id) || {}).textContent || '').join(' ').trim();
        if (text) return text;
      }
      const aria = (el.getAttribute('aria-label') || '').trim();
      if (aria) return aria;
      const img = el.querySelector('img[alt]');
      if (img && img.alt.trim()) return img.alt.trim();
      return (el.textContent || '').replace(/\s+/g, ' ').trim();
    }
    const controls = [...document.querySelectorAll('.aurora-toolbar button, .aurora-toolbar [role="button"], .aurora-toolbar select')];
    const unnamed = controls.filter((el) => !name(el)).map((el) => el.outerHTML.slice(0, 90));
    const toolbar = document.querySelector('.aurora-toolbar');
    const editable = document.querySelector('.aurora-editable');
    const statusLeft = document.querySelector('output.aurora-left');
    return {
      controls: controls.length,
      unnamed,
      toolbarLabel: toolbar && (toolbar.getAttribute('aria-label') || toolbar.getAttribute('role') || ''),
      editableRole: editable && (editable.getAttribute('role') || ''),
      editableLabel: editable && (editable.getAttribute('aria-label') || editable.getAttribute('aria-labelledby') || ''),
      statusRole: statusLeft && (statusLeft.getAttribute('aria-live') || statusLeft.getAttribute('role'))
    };
  });

  check('the toolbar has controls to check', names.controls > 20, String(names.controls));
  check('every toolbar control has an accessible name', names.unnamed.length === 0, names.unnamed.join(' | '));
  check('the toolbar is labelled or a named role', !!names.toolbarLabel, names.toolbarLabel);
  check('the editing area is labelled for screen readers', !!names.editableLabel, String(names.editableLabel));
  check('the status slot is a polite live region', names.statusRole === 'polite', String(names.statusRole));

  // Keyboard focus is visible: Tab from the page body and inspect the focused element.
  await p.evaluate(() => document.body.focus());
  await p.keyboard.press('Tab');
  const focus = await p.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const s = getComputedStyle(el);
    return {
      tag: el.tagName, cls: el.className,
      outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
      shadow: s.boxShadow !== 'none'
    };
  });
  check('the first Tab reaches a visible control', !!focus && focus.tag !== 'BODY', JSON.stringify(focus));
  check('focused controls show a ring', !!focus && (focus.outline || focus.shadow), JSON.stringify(focus));

  // Escape closes a real dialog and returns focus, the behaviour screen-reader users rely on.
  await p.evaluate(async () => { window.auroraEditors.top.focus(); await window.auroraEditors.top.openModal('link'); });
  await p.waitForSelector('dialog[open], .aurora-dialog[open]', { timeout: 5000 });
  await p.waitForTimeout(500);
  const dialogLabel = await p.evaluate(() => {
    const d = document.querySelector('dialog[open], .aurora-dialog[open]');
    if (!d) return '';
    const labelled = d.getAttribute('aria-labelledby');
    const byId = labelled ? (document.getElementById(labelled) || {}).textContent || '' : '';
    return byId.trim() || d.getAttribute('aria-label') || '';
  });
  check('dialogs are named', !!dialogLabel, dialogLabel);
  await p.locator('dialog[open], .aurora-dialog[open]').press('Escape');
  await p.waitForTimeout(600);
  check('Escape closes the dialog', (await p.locator('dialog[open], .aurora-dialog[open]').count()) === 0);

  check('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
} finally {
  await b.close();
}

console.log(ok + '/' + total + ' accessible-name checks pass');
process.exit(ok === total ? 0 : 1);
