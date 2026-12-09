import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
let ok = true;
const note = (n, pass, x = '') => { if (!pass) ok = false; console.log((pass ? 'PASS' : 'FAIL') + '  ' + n + (x ? '  ' + x : '')); };

await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, null, { timeout: 10000 });
await p.addScriptTag({ url: `${BASE}/plugins/preview/aurora-preview.js` });

const created = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'pv-test';
  host.style.margin = '1rem';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'pv-test',
    plugins: ['preview'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<h2>Published heading</h2><p>Body copy for the preview.</p>'
      + '<table><tbody><tr><td>One</td><td>Two</td></tr></tbody></table>'
      + '<p><img src="' + base + '/favicon.svg" alt="Logo" width="32" height="32"></p>',
    pluginOptions: { preview: { title: 'Preview the page' } }
  });
  window.pvEd = ed;
  window.pv = ed.getPlugin('preview');
  return { html: window.pv.html() };
}, BASE);

note('html() builds a full document that starts with a doctype', /^<!doctype html>/i.test(created.html),
  created.html.slice(0, 40));
note('the preview document carries a title and the reading styles',
  created.html.includes('<title>Preview the page</title>') && created.html.includes('<style>')
  && created.html.includes('max-width:46rem'), created.html.slice(0, 200));
note('the saved content is included unchanged', created.html.includes('<h2>Published heading</h2>')
  && created.html.includes('<table>') && created.html.includes('<img'), 'content missing');
note('the default preview has no base tag', !created.html.includes('<base '), created.html.slice(0, 200));

await p.evaluate(() => window.pvEd.runCommand('preview'));
await p.waitForSelector('.aurora-preview-frame', { timeout: 5000 });
const frame = await p.evaluate(() => {
  const f = document.querySelector('.aurora-preview-frame');
  return {
    tag: f && f.tagName,
    sandbox: f && f.getAttribute('sandbox'),
    srcdoc: f && f.srcdoc,
    title: f && f.getAttribute('title'),
    note: (document.querySelector('.aurora-preview-note') || {}).textContent || '',
    buttons: Array.from(document.querySelectorAll('.aurora-dialog-foot button')).map((x) => x.textContent)
  };
});
note('the dialog shows the preview in an iframe', frame.tag === 'IFRAME' && !!frame.title, JSON.stringify({ tag: frame.tag, title: frame.title }));
note('the iframe is sandboxed with no permissions', frame.sandbox === '', JSON.stringify(frame.sandbox));
note('the iframe document is the full preview', /^<!doctype html>/i.test(frame.srcdoc)
  && frame.srcdoc.includes('Published heading'), (frame.srcdoc || '').slice(0, 60));
note('the dialog explains that this is the saved HTML', /saved HTML/i.test(frame.note), frame.note);
note('no Open in new tab button without previewUrl',
  !frame.buttons.some((text) => /new tab|neuem tab/i.test(text)), JSON.stringify(frame.buttons));
await p.click('.aurora-dialog-foot .aurora-secondary');

// With a preview URL the extra button appears.
const withUrl = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'pv-url';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'pv-url',
    plugins: ['preview'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p>Live preview page.</p>',
    pluginOptions: { preview: { previewUrl: base + '/index.html' } }
  });
  ed.getPlugin('preview').open();
  await new Promise((resolve) => setTimeout(resolve, 150));
  return Array.from(document.querySelectorAll('.aurora-dialog-foot button')).map((x) => x.textContent);
}, BASE);
note('previewUrl adds the Open in new tab button',
  withUrl.some((text) => /new tab|neuem tab/i.test(text)), JSON.stringify(withUrl));

// A base URL makes relative images and links resolve against the page, not the editor.
const withBase = await p.evaluate(async (base) => {
  const host = document.createElement('div');
  host.id = 'pv-base';
  document.body.appendChild(host);
  const ed = await AuroraDocs.create(host, {
    id: 'pv-base',
    plugins: ['preview'],
    iconPath: base + '/icons/',
    langPath: base + '/lang/',
    initialContent: '<p><img src="pic.png" alt="Picture"></p>',
    pluginOptions: { preview: { baseUrl: base + '/docs/' } }
  });
  return { html: ed.getPlugin('preview').html() };
}, BASE);
note('baseUrl adds a base tag for relative links',
  withBase.html.includes('<base href="' + BASE + '/docs/">'), withBase.html.slice(0, 200));

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS preview' : 'FAIL preview');
await b.close();
process.exit(ok ? 0 : 1);
