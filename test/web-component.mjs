// The <aurora-docs> custom element: attributes, properties, events and teardown.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const pageFile = path.join(ROOT, '_element-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>element</title>
<link rel="stylesheet" href="/css/auroradocs.css"></head><body>
<aurora-docs id="el" content="<p>Hello element</p>" placeholder="Start writing" theme="light"></aurora-docs>
<aurora-docs id="el2" readonly data-kind="second" dialog-form-styles="editor" dialog-engine="native"><p>Second</p></aurora-docs>
<script src="/js/auroradocs.js"></script>
<script src="/js/aurora-format.js"></script>
<script src="/js/aurora-sanitize.js"></script>
<script src="/js/aurora-tables.js"></script>
<script src="/js/aurora-col-resize.js"></script>
<script src="/js/aurora-ui.js"></script>

<script src="/js/aurorabox.min.js"></script>
<script src="/js/aurora-modals.js"></script>
<script src="/js/aurora-commands.js"></script>
<script src="/js/aurora-extras.js"></script>
<script src="/adapters/element.js"></script>
<script>
window.changes = [];
document.getElementById('el').addEventListener('aurora-change', function (e) { window.changes.push(e.detail.html); });
window.ready = Promise.all([
  document.getElementById('el').ready,
  document.getElementById('el2').ready
]).then(function (eds) { window.el = document.getElementById('el'); window.el2 = document.getElementById('el2'); return true; });
</script></body></html>`);

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/_element-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  await p.waitForFunction(() => document.querySelector('#el .aurora-icon svg'), null, { timeout: 5000 }).catch(() => {});
  const initial = await p.evaluate(() => ({
    defined: !!customElements.get('aurora-docs'),
    editor: !!window.el.editor,
    value: window.el.value,
    placeholder: window.el.editor.options.placeholder,
    iconPath: window.el.editor.options.iconPath,
    origin: location.origin,
    icons: document.querySelectorAll('#el .aurora-icon svg').length,
    readOnly: window.el2.editor.isReadOnly(),
    second: window.el2.value,
    dialog: window.el2.editor.options.dialog
  }));
  check('the element is defined and builds an editor', initial.defined && initial.editor, JSON.stringify(initial));
  check('content and placeholder attributes reach the editor', /Hello element/.test(initial.value) && initial.placeholder === 'Start writing', JSON.stringify(initial));
  check('icons default to the adapter\'s own folder', initial.iconPath === initial.origin + '/icons/' && initial.icons > 0, JSON.stringify(initial));
  check('a boolean attribute configures the second element', initial.readOnly === true && /Second/.test(initial.second), JSON.stringify(initial));
  check('dialog attributes reach the editor options', initial.dialog && initial.dialog.formStyles === 'editor' && initial.dialog.engine === 'native', JSON.stringify(initial.dialog));
  const dialogToggle = await p.evaluate(async () => {
    window.el2.removeAttribute('dialog-form-styles');
    const released = window.el2.editor.options.dialog.formStyles === undefined;
    window.el2.setAttribute('dialog-form-styles', 'editor');
    const pinned = window.el2.editor.options.dialog.formStyles === 'editor';
    // The engine option set as an attribute must survive the formStyles change.
    const kept = window.el2.editor.options.dialog.engine === 'native';
    return { released, pinned, kept };
  });
  check('changing a dialog attribute updates the option for later dialogs', dialogToggle.released && dialogToggle.pinned && dialogToggle.kept, JSON.stringify(dialogToggle));

  const behaviour = await p.evaluate(async () => {
    window.el.value = '<p>Changed by property</p>';
    await new Promise((r) => setTimeout(r, 60));
    window.el.setAttribute('readonly', '');
    const readOnly = window.el.editor.isReadOnly();
    window.el.removeAttribute('readonly');
    const editable = window.el.editor.editable.getAttribute('contenteditable');
    // A second tag can use the same class.
    AuroraDocs.defineElement('aurora-docs-alt');
    const alt = document.createElement('aurora-docs-alt');
    alt.setAttribute('content', '<p>Alt</p>');
    document.body.appendChild(alt);
    await alt.ready;
    const altValue = alt.value;
    alt.remove();
    return { value: window.el.value, changes: window.changes.slice(-1), readOnly, editable, altValue, altDefined: !!customElements.get('aurora-docs-alt') };
  });
  check('setting value updates the editor and emits aurora-change', /Changed by property/.test(behaviour.value) && /Changed by property/.test((behaviour.changes[0] || '')), JSON.stringify(behaviour));
  check('readonly can be toggled through the attribute', behaviour.readOnly === true && behaviour.editable === 'true', JSON.stringify(behaviour));
  check('the same class can be defined under another tag', behaviour.altDefined && /Alt/.test(behaviour.altValue || ''), JSON.stringify(behaviour));

  const teardown = await p.evaluate(async () => {
    const before = window.el.querySelectorAll('.aurora').length;
    window.el.remove();
    await new Promise((r) => setTimeout(r, 60));
    return { before, inside: window.el.querySelectorAll('.aurora').length, remaining: document.querySelectorAll('.aurora').length, editor: window.el.editor };
  });
  check('removing the element destroys its editor', teardown.before === 1 && teardown.inside === 0 && teardown.remaining === 1 && teardown.editor === null, JSON.stringify(teardown));

  const readded = await p.evaluate(async () => {
    const el = window.el;
    document.body.appendChild(el);
    await el.ready;
    return { value: el.value, editors: el.querySelectorAll('.aurora').length };
  });
  check('a re-added element gets its content and one editor back', /Hello element/.test(readded.value) && readded.editors === 1, JSON.stringify(readded));

  check('no page errors', errs.length === 0, errs.join('; '));
} finally {
  await b.close();
  fs.unlinkSync(pageFile);
}

console.log(`${ok}/${total} custom element checks pass`);
process.exit(ok === total ? 0 : 1);
