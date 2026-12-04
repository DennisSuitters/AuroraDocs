// Code view layout on the left-toolbar demo: the CodeMirror source view fills the editing area's box,
// a hidden source view takes no space, the status bar sits directly under the editor, and every side toolbar
// button stays at least 24px so the capped toolbar does not squeeze them.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs, null, { timeout: 15000 });
// Create the left-toolbar + CodeMirror editor in the page (the demo page itself keeps one editor).
await p.evaluate(async () => {
  const host = document.createElement('div'); host.id = 'editor-left'; document.body.appendChild(host);
  host.innerHTML = '<p>Left toolbar with custom colours. Click the code button to open code view with CodeMirror.</p>';
  window.auroraEditors = window.auroraEditors || {};
  window.auroraEditors.left = await AuroraDocs.create(host, {
    id: 'left', placement: 'left', theme: 'custom',
    // A side toolbar stretches to the height of the page, so cap the editing area: the editing area and
    // the CodeMirror source view then share one bounded box, and the status bar stays below both.
    maxHeight: '480px',
    styles: { '--aurora-accent': '#0f766e', '--aurora-tb-bg': '#ecfdf5', '--aurora-bg': '#fffef9', '--aurora-border': '#99f6e4' },
    codeView: { codeMirror: true, codeMirrorSrc: 'https://cdn.jsdelivr.net/npm/codemirror@5.65.16/lib/codemirror.js',
      codeMirrorCss: 'https://cdn.jsdelivr.net/npm/codemirror@5.65.16/lib/codemirror.css', mode: 'htmlmixed' },
    shortcuts: { enabled: true, keys: { bold: 'Mod+Alt+b' } }
  });
});
await p.waitForTimeout(400);

const measure = () => p.evaluate(() => {
  const s = '#editor-left';
  const h = (sel) => { const e = document.querySelector(s + ' ' + sel); if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; };
  return { editable: h('.aurora-editable'), host: h('.aurora-cm-host'), cm: h('.aurora-cm-host .CodeMirror'), status: h('.aurora-status') };
});

const before = await measure();
check('editing area has a height before code view', before.editable && before.editable.h > 100, { h: before.editable && Math.round(before.editable.h) });
check('hidden source view takes no space', before.host && before.host.h === 0, { hostH: before.host && Math.round(before.host.h) });

await p.locator('#editor-left .aurora-btn[data-cmd="code"]').first().click();
await p.waitForSelector('#editor-left .aurora-cm-host .CodeMirror', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(500);
const code = await measure();
check('CodeMirror loaded', !!code.cm);
if (code.cm && before.editable) {
  check('CodeMirror fills the editing area height', Math.abs(code.cm.h - before.editable.h) <= 2, { cm: Math.round(code.cm.h), editing: Math.round(before.editable.h) });
  check('source view does not stretch past the editor', code.host && code.host.h <= before.editable.h + 2, { host: Math.round(code.host.h) });
}
if (code.cm && code.status) {
  check('status bar sits directly under the code view (no empty space)', Math.abs(code.status.top - code.cm.bottom) <= 2, { gap: Math.round(code.status.top - code.cm.bottom) });
}

const sizes = await p.evaluate(() => [...document.querySelectorAll('#editor-left .aurora-toolbar .aurora-btn')].filter(x => x.offsetParent !== null).map(x => { const r = x.getBoundingClientRect(); return { cmd: x.dataset.cmd || '', w: Math.round(r.width), h: Math.round(r.height) }; }));
const small = sizes.filter(s => s.h < 24 || s.w < 24);
check('every side toolbar button is at least 24px', sizes.length > 0 && small.length === 0, { buttons: sizes.length, small: small.slice(0, 3) });

check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'CODE VIEW LAYOUT CHECK FAILED' : 'CODE VIEW LAYOUT CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
