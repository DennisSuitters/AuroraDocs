// Focused checks for the comments review summary and export helpers.
// Runs against its own in-process server and page, so it needs no AD_BASE server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 800)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const send = (res, status, body, type) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};

const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Comments summary</title><link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
  + '<body><div id="host"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/comments/aurora-comments.js"></script>'
  + '<script>'
  + 'window.ready = AuroraDocs.create(document.getElementById("host"), {'
  + ' id: "comments-summary-test", iconPath: "/icons/", langPath: "/lang/",'
  + ' plugins: ["comments"],'
  + ' initialContent: "<p>Hello <span id=\\"aurora-c-1\\" class=\\"aurora-comment\\">first quoted</span>'
  + ' and <span id=\\"aurora-c-2\\" class=\\"aurora-comment\\">second quoted</span>.</p>",'
  + ' pluginOptions: { comments: { docId: "article-42", author: "Ada", storage: {'
  + ' load: function () { return {'
  + ' "aurora-c-2": { text: "Resolved note", author: "Grace", at: 200, resolved: true },'
  + ' "aurora-c-1": { text: "Needs *work*\\n- item [link](x)", author: "Ada", at: 100, resolved: false },'
  + ' "aurora-c-3": { text: "Detached note", author: "Linus", at: 300, resolved: false }'
  + ' }; },'
  + ' save: function () {}'
  + ' } } }'
  + ' }).then(function (ed) { window.ed = ed; return true; });'
  + '</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { return send(res, 400, 'bad request', 'text/plain'); }
  if (pathname === '/__comments.html') return send(res, 200, pageHtml, MIME['.html']);
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    return send(res, 404, 'not found', 'text/plain');
  }
  return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || 'application/octet-stream');
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__comments.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ready, null, { timeout: 15000 });
  await p.evaluate(() => window.ready);

  const summary = await p.evaluate(() => {
    const ed = window.ed;
    const api = ed.getPlugin('comments');
    return { summary: api.summary(), count: api.count(), listLength: api.list().length };
  });
  const s = summary.summary;
  check('summary has document id, counts and three comments in number order',
    s.docId === 'article-42' && s.total === 3 && s.open === 2 && s.resolved === 1
      && s.comments.map((c) => c.id).join(',') === 'aurora-c-1,aurora-c-2,aurora-c-3',
    JSON.stringify(s));
  check('summary keeps author, time, text and resolved flag',
    s.comments[0].author === 'Ada' && s.comments[0].at === 100 && s.comments[0].resolved === false
      && s.comments[1].author === 'Grace' && s.comments[1].resolved === true
      && s.comments[0].text === 'Needs *work*\n- item [link](x)',
    JSON.stringify(s.comments));
  check('summary quotes the live anchor text and leaves a detached note empty',
    s.comments[0].quote === 'first quoted' && s.comments[1].quote === 'second quoted'
      && s.comments[2].quote === '',
    JSON.stringify(s.comments.map((c) => c.quote)));
  check('existing list() and count() still work', summary.count === 3 && summary.listLength === 3,
    JSON.stringify({ count: summary.count, list: summary.listLength }));

  const changedQuote = await p.evaluate(() => {
    const ed = window.ed;
    ed.editable.querySelector('#aurora-c-1').textContent = 'edited anchor';
    return ed.getPlugin('comments').summary().comments[0].quote;
  });
  check('the summary quote follows edits to the anchored text', changedQuote === 'edited anchor',
    String(changedQuote));

  const exports = await p.evaluate(() => {
    const api = window.ed.getPlugin('comments');
    return { markdown: api.exportMarkdown(), json: api.exportJSON(), summary: api.summary() };
  });
  const md = exports.markdown;
  check('Markdown export has a heading, document metadata and both states',
    md.startsWith('# Comment summary\n\nDocument: article-42. Open: 2. Resolved: 1.\n')
      && md.indexOf('- **Ada** (Open, 1970-01-01T00:00:00.100Z): Needs \\*work\\* - item \\[link\\](x)') >= 0
      && md.indexOf('- **Grace** (Resolved, 1970-01-01T00:00:00.200Z): Resolved note') >= 0
      && md.indexOf('- **Linus** (Open, 1970-01-01T00:00:00.300Z): Detached note') >= 0,
    md);
  check('Markdown export quotes anchors and keeps note newlines out of the list',
    md.indexOf('  > edited anchor') >= 0 && md.indexOf('  > second quoted') >= 0
      && md.indexOf('\n- item') < 0 && (md.match(/^  > /gm) || []).length === 2,
    md);
  check('JSON export parses to the same summary',
    JSON.stringify(JSON.parse(exports.json)) === JSON.stringify(exports.summary),
    exports.json.slice(0, 400));

  // Stored comments are validated on load.
  const storedRules = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'comments-bad-storage';
    document.body.appendChild(host);
    const nowBefore = Date.now();
    const ed = await AuroraDocs.create(host, {
      id: 'comments-bad-storage', iconPath: '/icons/', langPath: '/lang/',
      plugins: ['comments'],
      initialContent: '<p>Stored <span id="aurora-c-4" class="aurora-comment">quoted</span>.</p>',
      pluginOptions: { comments: { docId: 'bad', author: 'Ada', storage: {
        load: function () {
          return {
            'aurora-c-0': { text: 'skip zero' },
            'bad': { text: 'skip bad' },
            'aurora-c-2': 'not an object',
            'aurora-c-4': { text: '  Stored note  ', author: '  Grace  ', at: 'not-a-date', resolved: 1 },
            'aurora-c-7': { text: '   ' },
            'aurora-c-12': { text: 'Numeric stored', at: 987654, resolved: false }
          };
        },
        save: function () {}
      } } }
    });
    const nowAfter = Date.now();
    const api = ed.getPlugin('comments');
    const summary = api.summary();
    const p = ed.editable.querySelector('p');
    const range = document.createRange();
    range.setStart(p.firstChild, 0);
    range.setEnd(p.firstChild, 6);
    ed._setSelectionRange(range);
    const newId = api.add('After stored load');
    if (newId) api.remove(newId);
    const result = {
      ids: summary.comments.map((c) => c.id),
      total: summary.total,
      four: summary.comments.find((c) => c.id === 'aurora-c-4'),
      twelve: summary.comments.find((c) => c.id === 'aurora-c-12'),
      newId: newId,
      nowBefore: nowBefore,
      nowAfter: nowAfter
    };
    ed.destroy();
    host.remove();
    return result;
  });
  check('stored comments drop invalid ids and normalize fields',
    storedRules.total === 2 && JSON.stringify(storedRules.ids) === JSON.stringify(['aurora-c-4', 'aurora-c-12'])
      && storedRules.four && storedRules.four.text === 'Stored note'
      && storedRules.four.author === 'Grace' && storedRules.four.resolved === true
      && typeof storedRules.four.at === 'number' && storedRules.four.at >= storedRules.nowBefore
      && storedRules.four.at <= storedRules.nowAfter + 1000
      && storedRules.twelve && storedRules.twelve.at === 987654,
    JSON.stringify(storedRules));
  check('stored comment validation advances the next id past valid stored ids only',
    storedRules.newId === 'aurora-c-13', JSON.stringify(storedRules));

  const downloaded = await p.evaluate(async () => {
    const api = window.ed.getPlugin('comments');
    window.__dl = { blobs: [], clicks: [], revoked: [] };
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (blob) {
      const url = 'blob:comments-test-' + window.__dl.blobs.length;
      window.__dl.blobs.push({ url: url, size: blob.size, type: blob.type });
      return url;
    };
    URL.revokeObjectURL = function (url) { window.__dl.revoked.push(url); };
    HTMLAnchorElement.prototype.click = function () {
      window.__dl.clicks.push({ download: this.download, href: this.getAttribute('href') });
    };
    const name = api.download();
    const custom = api.download('../bad:name');
    const plain = api.download('report');
    await new Promise((resolve) => setTimeout(resolve, 250));
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
    HTMLAnchorElement.prototype.click = realClick;
    return { name: name, custom: custom, plain: plain, dl: window.__dl };
  });
  check('download returns the default .md filename and triggers one blob link',
    downloaded.name === 'comments-article-42.md'
      && downloaded.dl.clicks[0] && downloaded.dl.clicks[0].download === 'comments-article-42.md'
      && downloaded.dl.clicks[0].href === downloaded.dl.blobs[0].url
      && downloaded.dl.blobs[0].type.indexOf('text/markdown') === 0 && downloaded.dl.blobs[0].size > 0,
    JSON.stringify(downloaded));
  check('download sanitises a path-like filename and adds .md when missing',
    downloaded.custom === 'bad-name.md' && downloaded.plain === 'report.md'
      && downloaded.dl.clicks[1].download === 'bad-name.md'
      && downloaded.dl.clicks[2].download === 'report.md',
    JSON.stringify(downloaded.dl.clicks));
  check('download revokes each object URL after a short delay',
    downloaded.dl.revoked.length === 3
      && downloaded.dl.blobs.every((b) => downloaded.dl.revoked.indexOf(b.url) >= 0),
    JSON.stringify(downloaded.dl.revoked));

  const popover = await p.evaluate(async () => {
    const ed = window.ed;
    window.__copied = null;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: function (text) { window.__copied = text; return Promise.resolve(); } }
    });
    const cmd = ed.commands.get('commentList');
    ed._runCommand(cmd, ed.toolbar);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const pop = document.querySelector('.aurora-popover');
    const rows = pop ? pop.querySelectorAll('.aurora-comment-row').length : 0;
    const buttons = pop ? Array.from(pop.querySelectorAll('.aurora-comments-actions button')) : [];
    const labels = buttons.map((b) => b.textContent.trim());
    const copy = buttons.find((b) => /copy summary/i.test(b.textContent));
    const exp = buttons.find((b) => /export \.md/i.test(b.textContent));
    if (copy) copy.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const copied = window.__copied;
    const realCreate = URL.createObjectURL;
    const realRevoke = URL.revokeObjectURL;
    const realClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = function (blob) {
      const url = 'blob:comments-test-' + window.__dl.blobs.length;
      window.__dl.blobs.push({ url: url, size: blob.size, type: blob.type });
      return url;
    };
    URL.revokeObjectURL = function (url) { window.__dl.revoked.push(url); };
    HTMLAnchorElement.prototype.click = function () {
      window.__dl.clicks.push({ download: this.download, href: this.getAttribute('href') });
    };
    const beforeClicks = window.__dl ? window.__dl.clicks.length : 0;
    if (exp) exp.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const afterClicks = window.__dl ? window.__dl.clicks.length : 0;
    URL.createObjectURL = realCreate;
    URL.revokeObjectURL = realRevoke;
    HTMLAnchorElement.prototype.click = realClick;
    ed._closePopover();
    return { rows: rows, labels: labels, copied: copied, beforeClicks: beforeClicks, afterClicks: afterClicks,
      expected: ed.getPlugin('comments').exportMarkdown() };
  });
  check('the comments popover keeps its rows and adds Copy and Export buttons',
    popover.rows === 3 && popover.labels.length === 2
      && /copy summary/i.test(popover.labels[0]) && /export \.md/i.test(popover.labels[1]),
    JSON.stringify(popover));
  check('Copy summary sends the Markdown export to the clipboard',
    typeof popover.copied === 'string' && popover.copied === popover.expected,
    JSON.stringify({ copied: popover.copied, expected: popover.expected }));
  check('Export .md triggers a download', popover.afterClicks === popover.beforeClicks + 1,
    JSON.stringify({ before: popover.beforeClicks, after: popover.afterClicks }));

  const empty = await p.evaluate(async () => {
    const ed = window.ed;
    const api = ed.getPlugin('comments');
    api.remove('aurora-c-1');
    api.remove('aurora-c-2');
    api.remove('aurora-c-3');
    const summary = api.summary();
    const markdown = api.exportMarkdown();
    const json = JSON.parse(api.exportJSON());
    const download = api.download();
    window.__copied = null;
    ed._runCommand(ed.commands.get('commentList'), ed.toolbar);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const pop = document.querySelector('.aurora-popover');
    const buttons = pop ? Array.from(pop.querySelectorAll('.aurora-comments-actions button')) : [];
    const emptyText = pop ? pop.querySelector('.aurora-cm-title') : null;
    const result = {
      summary: summary,
      markdown: markdown,
      json: json,
      download: download,
      emptyText: emptyText ? emptyText.textContent : '',
      buttons: buttons.map((b) => ({ text: b.textContent.trim(), disabled: b.disabled })),
      copied: window.__copied
    };
    ed._closePopover();
    return result;
  });
  check('an empty list has no Markdown export and no download',
    empty.summary.total === 0 && empty.summary.open === 0 && empty.summary.resolved === 0
      && empty.markdown === '' && empty.json.comments.length === 0 && empty.download === false,
    JSON.stringify(empty));
  check('the empty popover shows the empty message and disabled export buttons',
    /No comments yet/.test(empty.emptyText) && empty.buttons.length === 2
      && empty.buttons[0].disabled === true && empty.buttons[1].disabled === true
      && empty.copied === null,
    JSON.stringify({ text: empty.emptyText, buttons: empty.buttons }));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log('\n' + ok + '/' + total + ' comments summary checks pass');
process.exit(ok === total ? 0 : 1);
