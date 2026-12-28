// Focused checks for review features: comment replies/mentions, tracked-change metadata and
// per-author filters, and collaboration selection highlights plus observer mode.
// Self-contained: serves the project from its own in-process HTTP server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + String(detail).slice(0, 800)));
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const send = (res, status, body, type) => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<title>Review features</title><link rel="stylesheet" href="/dist/auroradocs.min.css"></head>'
  + '<body><div id="comments"></div><div id="track"></div><div id="collab-a"></div><div id="collab-o"></div>'
  + '<script src="/dist/auroradocs.js"></script>'
  + '<script src="/plugins/comments/aurora-comments.js"></script>'
  + '<script src="/plugins/track-changes/aurora-track-changes.js"></script>'
  + '<script src="/plugins/collab/aurora-collab.js"></script>'
  + '<script>window.AuroraDocs.ready = true;</script></body></html>';

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch (e) { return send(res, 400, 'bad request', 'text/plain'); }
  if (pathname === '/__review.html') return send(res, 200, pageHtml, MIME['.html']);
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
    executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox']
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/__review.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.AuroraDocs);

  // ---------- Comments: replies, migration, mention picker ----------
  const comments = await p.evaluate(async () => {
    const ed = await AuroraDocs.create(document.getElementById('comments'), {
      id: 'review-comments', iconPath: '/icons/', langPath: '/lang/', plugins: ['comments'],
      initialContent: '<p>Hello <span id="aurora-c-1" class="aurora-comment">quoted</span>.</p>',
      pluginOptions: {
        comments: {
          author: 'You',
          users: [{ id: 'u1', name: 'Grace Hopper' }, { id: 'u2', name: 'Ada' }],
          storage: {
            load: function () {
              return {
                'aurora-c-1': {
                  text: 'Top note', author: 'Ada', at: 100, resolved: false,
                  replies: [
                    { id: 'r-1', text: 'Old reply', author: 'Grace', at: 50 },
                    { id: 'bad', text: 'drop me' },
                    { id: 'r-2', text: '   ', author: 'X' },
                    { id: 'r-2', text: '  Second reply  ', author: '', at: 'bad' }
                  ]
                }
              };
            },
            save: function () {}
          }
        }
      }
    });
    const api = ed.getPlugin('comments');
    const before = api.summary();
    const reply = api.reply('aurora-c-1', 'New reply');
    const after = api.summary();
    const md = api.exportMarkdown();
    const json = JSON.parse(api.exportJSON());
    const removed = api.removeReply('aurora-c-1', reply.id);
    const final = api.summary();
    ed.openModal('commentReply', { title: 'commentReply', commentId: 'aurora-c-1' });
    await new Promise((r) => setTimeout(r, 20));
    const field = document.querySelector('.aurora-comment-field');
    const buttons = Array.from(document.querySelectorAll('.aurora-comment-mentions button'));
    const mentions = buttons.map((b) => b.textContent);
    const ada = buttons.find((b) => b.textContent === '@Ada');
    if (ada) ada.click();
    const picked = field ? field.value : '';
    if (ed.closeModals) ed.closeModals();
    return {
      before, reply, after, md, json, removed, final, mentions, picked
    };
  });
  const repliesBefore = comments.before.comments[0].replies;
  check('comments migrate old records with replies and drop invalid replies',
    repliesBefore.length === 2 && repliesBefore[0].id === 'r-1' && repliesBefore[0].text === 'Old reply'
      && repliesBefore[1].id === 'r-2' && repliesBefore[1].text === 'Second reply'
      && repliesBefore[1].author === 'You' && typeof repliesBefore[1].at === 'number',
    JSON.stringify(repliesBefore));
  check('reply() appends a reply and removeReply() removes it',
    comments.reply && comments.reply.id === 'r-3' && comments.reply.text === 'New reply'
      && comments.after.comments[0].replies.length === 3
      && comments.after.comments[0].replies[2].id === 'r-3'
      && comments.removed === true && comments.final.comments[0].replies.length === 2,
    JSON.stringify({ reply: comments.reply, removed: comments.removed, final: comments.final }));
  check('Markdown and JSON exports include replies',
    comments.md.indexOf('  - **Grace**') >= 0 && comments.md.indexOf('Old reply') >= 0
      && comments.md.indexOf('New reply') >= 0
      && comments.json.comments[0].replies.length === 3
      && comments.json.comments[0].replies[2].text === 'New reply',
    comments.md);
  check('the reply dialog offers configured @mention users and inserts a name',
    comments.mentions.indexOf('@Grace Hopper') >= 0 && comments.mentions.indexOf('@Ada') >= 0
      && comments.picked === '@Ada ',
    JSON.stringify({ mentions: comments.mentions, picked: comments.picked }));

  // ---------- Track changes: title metadata, persistence and author filters ----------
  await p.evaluate(async () => {
    const ed = await AuroraDocs.create(document.getElementById('track'), {
      id: 'review-track', iconPath: '/icons/', langPath: '/lang/', plugins: ['track-changes'],
      initialContent: '<p>Hello</p>',
      pluginOptions: { 'track-changes': { enabled: true, author: 'Ada' } }
    });
    window.__trackEd = ed;
    window.__trackApi = ed.getPlugin('track-changes');
    ed.editable.focus();
  });
  await p.locator('#track .aurora-editable').click();
  await p.evaluate(() => {
    const ed = window.__trackEd;
    const text = ed.editable.querySelector('p').firstChild;
    const r = document.createRange();
    r.setStart(text, text.length); r.collapse(true);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  await p.keyboard.type(' World');
  await p.keyboard.press('Backspace');
  const track = await p.evaluate(() => {
    const ed = window.__trackEd;
    const api = window.__trackApi;
    const saved = ed.getHTML();
    const direct = {
      count: api.changes().length,
      authors: api.authors(),
      ada: api.changes({ author: 'Ada' }).length,
      none: api.changes('Nobody').length
    };
    ed.setHTML(saved);
    const reloaded = {
      html: ed.getHTML(),
      authors: api.authors(),
      ada: api.changes({ author: 'Ada' }).length
    };
    const next = api.next('Ada');
    api.acceptAll({ author: 'Nobody' });
    const afterOther = api.changes().length;
    api.acceptAll('Ada');
    const afterAda = api.changes().length;
    return { saved, direct, reloaded, next: !!next, afterOther, afterAda };
  });
  check('tracked changes store author and timestamp in the allowed title attribute',
    /<ins[^>]*title="Ada · \d{4}-\d{2}-\d{2}T[^"]+"/.test(track.saved)
      && /<del[^>]*title="Ada · \d{4}-\d{2}-\d{2}T[^"]+"/.test(track.saved),
    track.saved);
  check('track changes expose per-author counts and filters',
    track.direct.count === 2 && track.direct.authors.length === 1
      && track.direct.authors[0].author === 'Ada' && track.direct.authors[0].count === 2
      && track.direct.ada === 2 && track.direct.none === 0,
    JSON.stringify(track.direct));
  check('author metadata survives a sanitised save and reload',
    track.reloaded.authors.length === 1 && track.reloaded.authors[0].author === 'Ada'
      && track.reloaded.ada === 2,
    JSON.stringify(track.reloaded));
  check('acceptAll filters by author and leaves other authors alone',
    track.next === true && track.afterOther === 2 && track.afterAda === 0,
    JSON.stringify({ next: track.next, afterOther: track.afterOther, afterAda: track.afterAda }));

  // ---------- Collaboration: selection ranges, validation and observer mode ----------
  const collab = await p.evaluate(async () => {
    window.__sockets = [];
    window.WebSocket = function MockWebSocket(url, protocols) {
      this.url = url; this.protocols = protocols; this.sent = []; this.readyState = 0;
      this.onopen = null; this.onmessage = null; this.onclose = null; this.onerror = null;
      window.__sockets.push(this);
    };
    window.WebSocket.prototype.send = function (text) { this.sent.push(String(text)); };
    window.WebSocket.prototype.close = function () { this.readyState = 3; };
    window.__open = function (sock) {
      sock.readyState = 1;
      if (sock.onopen) sock.onopen();
    };
    window.__recv = function (sock, value) {
      if (sock.onmessage) sock.onmessage({ data: JSON.stringify(value) });
    };

    const edA = await AuroraDocs.create(document.getElementById('collab-a'), {
      id: 'review-collab-a', iconPath: '/icons/', langPath: '/lang/', plugins: ['collab'],
      initialContent: '<p>Hello world</p>',
      pluginOptions: { collab: { room: 'review', client: 'a', name: 'Ada', color: '#123456', url: 'ws://relay.test/ws' } }
    });
    const sockA = window.__sockets[window.__sockets.length - 1];
    window.__open(sockA);
    window.__recv(sockA, {
      type: 'presence', client: 'peer', user: { name: 'Peer', color: '#112233' },
      offset: 1, from: 1, to: 5, markup: 'html'
    });
    window.__recv(sockA, {
      type: 'presence', client: 'bad', user: { name: 'Bad' },
      offset: 2, from: 5, to: 2, markup: 'html'
    });
    const peer = edA.getPlugin('collab').peers();
    const selectionMarks = document.querySelectorAll('#collab-a .aurora-collab-selection').length;
    const carets = document.querySelectorAll('#collab-a .aurora-collab-caret').length;

    const text = edA.editable.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, 0); range.setEnd(text, 5);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    sockA.sent.length = 0;
    edA.editable.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 140));
    const sentOut = sockA.sent.map((s) => JSON.parse(s));
    const presenceOut = sentOut.filter((m) => m.type === 'presence').pop();

    const edO = await AuroraDocs.create(document.getElementById('collab-o'), {
      id: 'review-collab-o', iconPath: '/icons/', langPath: '/lang/', plugins: ['collab'],
      initialContent: '<p>Start</p>',
      pluginOptions: { collab: { room: 'review', client: 'observer', name: 'Watcher', url: 'ws://relay.test/ws', observer: true } }
    });
    const sockO = window.__sockets[window.__sockets.length - 1];
    window.__open(sockO);
    window.__recv(sockO, {
      type: 'snapshot', client: 'peer', rev: 2, html: '<p>Remote text</p>', markup: 'html'
    });
    const remoteApplied = edO.getText();
    const readOnly = edO.isReadOnly();
    sockO.sent.length = 0;
    window.__recv(sockO, { type: 'hello', client: 'peer', markup: 'html' });
    window.__recv(sockO, { type: 'request', client: 'peer' });
    edO.setHTML('<p>Local attempt</p>');
    edO.afterEdit();
    await new Promise((r) => setTimeout(r, 220));
    const observerSent = sockO.sent.map((s) => JSON.parse(s));
    return {
      peers: peer, selectionMarks, carets, presenceOut,
      observer: { api: edO.getPlugin('collab').observer(), readOnly, remoteApplied,
        types: observerSent.map((m) => m.type) }
    };
  });
  check('presence accepts a valid selection range and rejects an inverted range',
    collab.peers.length === 1 && collab.peers[0].offset === 1
      && collab.peers[0].from === 1 && collab.peers[0].to === 5,
    JSON.stringify(collab.peers));
  check('remote peers with a selection range draw a highlight and a caret',
    collab.selectionMarks > 0 && collab.carets === 1,
    JSON.stringify({ selectionMarks: collab.selectionMarks, carets: collab.carets }));
  check('outbound presence sends the full selection range',
    collab.presenceOut && collab.presenceOut.offset === 0
      && collab.presenceOut.from === 0 && collab.presenceOut.to === 5,
    JSON.stringify(collab.presenceOut));
  check('observer mode is read-only, applies snapshots, and sends no snapshots or patches',
    collab.observer.api === true && collab.observer.readOnly === true
      && collab.observer.remoteApplied === 'Remote text'
      && collab.observer.types.indexOf('snapshot') < 0
      && collab.observer.types.indexOf('patch') < 0
      && collab.observer.types.indexOf('markup') < 0,
    JSON.stringify(collab.observer));
  check('no page errors', errs.length === 0, errs.join('; '));
} catch (err) {
  check('the review feature test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(ok + '/' + total + ' review feature checks pass');
process.exit(ok === total ? 0 : 1);
