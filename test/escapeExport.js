const { JSDOM } = require('jsdom');
const M = require(require('path').resolve(__dirname, '../plugins/markdown-core/aurora-markdown-core.js'));
const dom = new JSDOM('<!doctype html><body></body>');
const doc = dom.window.document;
const check = (label, ok) => console.log((ok ? 'PASS ' : 'FAIL ') + label);

// 1. Typed text containing HTML and Markdown markers, as plain text nodes.
const root = doc.createElement('div');
const p = doc.createElement('p');
p.appendChild(doc.createTextNode('<script>alert(1)</script> and *star* and [x](y) & more'));
root.appendChild(p);
const md = M.toMarkdown(root);
console.log('exported:', JSON.stringify(md));
check('no unescaped < in export', !/(^|[^\\])<[a-zA-Z/!]/.test(md));
check('angle brackets escaped', md.includes('\\<script\\>'));
check('ampersand escaped', md.includes('\\&'));
check('star escaped', md.includes('\\*star\\*'));
check('link syntax escaped', md.includes('\\[x\\]'));

// 2. Reading the export back gives the typed text again (no lost or added characters).
const back = M.toHtml(md, { allowHtml: false });
const div = doc.createElement('div'); div.innerHTML = back;
check('round trip keeps the typed text', div.textContent.trim() === '<script>alert(1)</script> and *star* and [x](y) & more');

// 3. A typed line that starts like a heading or list must not become one after export.
const r2 = doc.createElement('div');
const p2 = doc.createElement('p'); p2.appendChild(doc.createTextNode('# not a heading')); r2.appendChild(p2);
const md2 = M.toMarkdown(r2);
check('line-start # escaped', md2.trim().startsWith('\\#') || md2.trim().startsWith('\\# '));
check('re-import stays a paragraph', M.toHtml(md2).indexOf('<h1>') === -1);

// 4. Real markup from the editor still exports as Markdown, not escaped.
const r3 = doc.createElement('div'); r3.innerHTML = '<p><strong>bold</strong> and <a href="https://x.test">link</a></p>';
const md3 = M.toMarkdown(r3);
check('bold still exports as **', md3.includes('**bold**'));
check('link still exports as [..](..)', md3.includes('[link](https://x.test)'));
console.log('md3:', JSON.stringify(md3));
