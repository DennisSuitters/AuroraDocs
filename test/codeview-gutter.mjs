// The CodeMirror source view must give its line numbers a real gutter. It is created while hidden,
// so it has to be refreshed when shown; otherwise the gutter is 0px and the numbers sit under the text.
import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox', '--ignore-certificate-errors'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; p.on('pageerror', e => errors.push(e.message));
const results = [];
const check = (name, ok, detail) => { results.push(ok); console.log((ok ? 'PASS  ' : 'FAIL  ') + name + '  ' + (detail === undefined ? '' : JSON.stringify(detail))); };

await p.goto(`${BASE}/examples/codemirror.html`, { waitUntil: 'load' });
await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
await p.evaluate(() => { ed.setHTML('<ul>\n  <li>One</li>\n  <li>Two</li>\n</ul>'); ed.setMode('code'); });
await p.waitForSelector('.aurora-cm-host .CodeMirror', { timeout: 25000 });
await p.waitForTimeout(500);

const m = await p.evaluate(() => {
  const cm = document.querySelector('.CodeMirror'), cmr = cm.getBoundingClientRect();
  const g = cm.querySelector('.CodeMirror-gutters').getBoundingClientRect();
  const ln = cm.querySelector('.CodeMirror-linenumber').getBoundingClientRect();
  const pre = cm.querySelector('pre.CodeMirror-line').getBoundingClientRect();
  return { gutterWidth: Math.round(g.width), lineNumberInside: ln.left >= g.left - 0.5 && ln.right <= g.right + 0.5, textAfterGutter: pre.left >= g.right - 0.5, indent: cm.CodeMirror.getLine(1).match(/^\s*/)[0].length };
});
check('gutter has a real width', m.gutterWidth >= 20, { gutterWidth: m.gutterWidth });
check('line numbers sit inside the gutter', m.lineNumberInside);
check('text starts after the gutter', m.textAfterGutter);
check('indentation is kept in the source', m.indent === 2, { indent: m.indent });
check('no page errors', errors.length === 0, errors);
await b.close();
const failed = results.filter(x => !x).length;
console.log(failed ? 'CODE VIEW GUTTER CHECK FAILED' : 'CODE VIEW GUTTER CHECK PASSED (' + results.length + ' checks)');
process.exit(failed ? 1 : 0);
