const { JSDOM } = require('jsdom');
const M = require(require('path').resolve(__dirname, '../plugins/markdown-core/aurora-markdown-core.js'));
const dom = new JSDOM('<!doctype html><body></body>');
const doc = dom.window.document;
const md = [
 '# Plan',
 '',
 '- one',
 '    - one-a',
 '        - one-a-i',
 '- two',
 '',
 '| Name | Qty |',
 '| :--- | ---: |',
 '| Apple | 3 |',
 '',
 '```js',
 'let a = 1;',
 '```',
 '',
 'Some **bold** and *em* text.'
].join('\n');
const html = M.toHtml(md);
const root = doc.createElement('div'); root.innerHTML = html;
const back = M.toMarkdown(root);
console.log('--- exported Markdown ---\n' + back);
// check structural preservation
const check = (label, ok) => console.log((ok ? 'PASS ' : 'FAIL ') + label);
check('three list levels kept', root.querySelectorAll('ul ul ul li').length === 1);
check('table kept', root.querySelectorAll('table').length === 1);
check('alignment kept on export', /---:/.test(back));
check('code language kept', /```js/.test(back));
check('bold/em kept', /\*\*bold\*\*/.test(back) && /\*em\*/.test(back));
check('nested indent 4 spaces on level 2', /\n {4}- one-a/.test(back));
