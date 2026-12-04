// Code view: each configured CodeMirror mode loads its dependencies and registers; token colour variables apply.
import { chromium } from 'playwright-core';
const base = process.env.AD_BASE || process.env.AURORA_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : '')); };
// Each mode is requested through codeView.mode, which is the only path that loads it (the loader runs for the configured mode).
for (const mode of ['htmlmixed', 'markdown', 'python', 'sql', 'php']) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/examples/codemirror.html?mode=' + mode, { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.setMode, null, { timeout: 15000 });
  await p.evaluate(() => window.ed.setMode('code'));
  const registered = await p.waitForFunction((m) => window.CodeMirror && window.CodeMirror.modes && window.CodeMirror.modes[m], mode, { timeout: 15000 }).then(() => true).catch(() => false);
  check('mode "' + mode + '" registers', registered, errors.length ? 'errors: ' + errors.join(' | ') : '');
  await p.close();
}
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(base + '/examples/codemirror.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.ed.setMode, null, { timeout: 15000 });
  await p.evaluate(() => window.ed.setMode('code'));
  await p.waitForFunction(() => window.CodeMirror && window.CodeMirror.modes && window.CodeMirror.modes.htmlmixed, null, { timeout: 15000 }).catch(() => {});
  const colours = await p.evaluate(() => {
    const root = document.querySelector('.aurora');
    const host = document.querySelector('.aurora-cm-host');
    if (!root || !host) return null;
    const probe = document.createElement('span');
    probe.className = 'cm-tag';
    host.appendChild(probe);
    const before = getComputedStyle(probe).color;
    root.style.setProperty('--aurora-cm-tag', '#ff0000');
    const after = getComputedStyle(probe).color;
    root.style.removeProperty('--aurora-cm-tag');
    probe.remove();
    return { before, after };
  });
  check('a token colour variable overrides the tag colour', !!colours && colours.before !== colours.after && colours.after === 'rgb(255, 0, 0)', colours ? JSON.stringify(colours) : 'no code-view host found');
  await p.close();
}
await b.close();
const ok = results.every(Boolean);
console.log(ok ? 'CODE VIEW MODES CHECK PASSED (' + results.length + ')' : 'CODE VIEW MODES CHECK FAILED');
process.exit(ok ? 0 : 1);
