// Code view: CodeMirror text and token colours are readable on the dark code background, the
// htmlmixed mode loads (so tags are highlighted), and the plain textarea wraps long lines with no sideways scrollbar.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

// Build the same page as the scratch repro, with CodeMirror on and off. It is written into the project so the test is self-contained.
const cdn = 'https://cdn.jsdelivr.net/npm/codemirror@5.65.16';
const html = '<p>Hello code view.</p><p>' + 'word '.repeat(80) + '</p>';
await p.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="${BASE}/css/auroradocs.css"></head><body><main>
<div id="cm" style="height:420px;max-width:900px;margin:20px auto"></div><div id="ta" style="height:420px;max-width:900px;margin:20px auto"></div></main>
${['auroradocs.js', 'aurora-sanitize.js', 'aurora-format.js', 'aurora-tables.js', 'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'].map(f => `<script src="${BASE}/js/${f}"><\/script>`).join('')}
<script>
var html = ${JSON.stringify(html)};
AuroraDocs.create(document.getElementById('cm'), { id: 'cm1', theme: 'dark', initialContent: html, plugins: [], codeView: { codeMirror: true, codeMirrorSrc: '${cdn}/lib/codemirror.js', codeMirrorCss: '${cdn}/lib/codemirror.css', mode: 'htmlmixed' }, fileManager: { url: null }, save: { url: 'filemanager/save.php' } });
AuroraDocs.create(document.getElementById('ta'), { id: 'ta1', theme: 'light', initialContent: html, plugins: [], codeView: { codeMirror: false }, fileManager: { url: null }, save: { url: 'filemanager/save.php' } });
</script></body></html>`, { waitUntil: 'load' });
await p.waitForTimeout(1200);

// A narrow editor folds trailing commands into More, so open that menu when Code view is folded.
const clickCode = async (scope) => {
  const button = p.locator(`${scope} .aurora-btn[data-cmd="code"]`).first();
  if (await button.isVisible()) return button.click();
  await p.locator(`${scope} .aurora-toolbar-more`).click();
  await p.locator('.aurora-more-item[data-cmd="code"]').click();
};
await clickCode('#cm');
await p.waitForSelector('#cm .CodeMirror .cm-tag', { timeout: 25000 }).catch(() => {});
await p.waitForTimeout(400);

const cm = await p.evaluate(() => {
  const c = document.querySelector('#cm .CodeMirror');
  if (!c) return null;
  const line = c.querySelector('pre.CodeMirror-line');
  const tag = c.querySelector('.cm-tag');
  const attr = c.querySelector('.cm-attribute');
  return { bg: getComputedStyle(c).backgroundColor, text: getComputedStyle(line).color, tag: tag ? getComputedStyle(tag).color : null, tagCount: c.querySelectorAll('.cm-tag').length, attr: attr ? getComputedStyle(attr).color : null };
});
check('CodeMirror loaded', !!cm);
if (cm) {
  check('plain text readable on the code background (>= 7:1)', ratio(cm.text, cm.bg) >= 7, { text: cm.text, bg: cm.bg, ratio: +ratio(cm.text, cm.bg).toFixed(2) });
  check('htmlmixed mode loaded: tags are highlighted', cm.tagCount > 0, { tagTokens: cm.tagCount });
  check('tag colour readable on the code background (>= 4.5:1)', cm.tag && ratio(cm.tag, cm.bg) >= 4.5, { tag: cm.tag, ratio: cm.tag ? +ratio(cm.tag, cm.bg).toFixed(2) : null });
}

// Textarea fallback: open its code view and measure wrapping and sideways scrolling.
await clickCode('#ta'); await p.waitForTimeout(400);
const t = await p.evaluate(() => { const x = document.querySelector('#ta .aurora-codeview'); if (!x) return null; const cs = getComputedStyle(x); return { whiteSpace: cs.whiteSpace, overflowX: cs.overflowX, sideways: x.scrollWidth > x.clientWidth, colour: cs.color, bg: cs.backgroundColor }; });
check('textarea fallback is present', !!t);
if (t) {
  check('textarea wraps long lines (pre-wrap)', t.whiteSpace === 'pre-wrap', { whiteSpace: t.whiteSpace });
  check('textarea has no sideways scrollbar', t.overflowX === 'hidden' && !t.sideways, { overflowX: t.overflowX, sideways: t.sideways });
  check('textarea text readable (>= 7:1)', ratio(t.colour, t.bg) >= 7, { ratio: +ratio(t.colour, t.bg).toFixed(2) });
}

check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'CODE VIEW COLOURS CHECK FAILED' : 'CODE VIEW COLOURS CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
