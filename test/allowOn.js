const { JSDOM } = require('jsdom');
const M = require(require('path').resolve(__dirname, '../plugins/markdown-core/aurora-markdown-core.js'));
const dom = new JSDOM('<!doctype html><body></body>');
const doc = dom.window.document;
// Typed text is text, whatever the importer option is: the exporter never reads the option.
const root = doc.createElement('div');
root.appendChild(doc.createTextNode('<b>typed</b>'));
const md = M.toMarkdown(root);
console.log('typed text exports as:', JSON.stringify(md));
console.log((md.indexOf('<b>') === -1 ? 'PASS' : 'FAIL') + ' typed <b> stays escaped');
// Real markup in the document, e.g. from a paste or the bold button, still exports as Markdown.
const r2 = doc.createElement('div'); r2.innerHTML = '<p><b>real</b> bold</p>';
console.log((M.toMarkdown(r2).includes('**real**') ? 'PASS' : 'FAIL') + ' real <b> exports as **');
// Importing real HTML with allowHtml on keeps the tag; the sanitizer (tested separately) removes unsafe parts.
console.log((M.toHtml('x <b>y</b>', { allowHtml: true }).includes('<b>y</b>') ? 'PASS' : 'FAIL') + ' allowHtml import keeps inline HTML');
