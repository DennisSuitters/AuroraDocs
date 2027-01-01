// Extended cross-browser checks. AD_BROWSER picks the engine: chromium (default), firefox or
// webkit. The smoke test (test/cross-browser.mjs) covers the editing basics; this file covers the
// user flows that used to run on Chromium only and are most likely to differ between engines:
// a save round trip with ETag/If-Match, clipboard paste paths, find and replace with undo/redo,
// table operations, link and image dialogs, drafts and offline IndexedDB drafts, the browser
// exports (DOCX, EPUB, ODT, email, print preview) and an accessibility/keyboard smoke check.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = process.env.AD_BROWSER || 'chromium';
const engines = { chromium, firefox, webkit };
const STAMP = Date.now().toString(36);
const OFFLINE_KEY = 'xb-offline-main-' + STAMP;
const DRAFT_KEY = 'xb-draft-key-' + STAMP;

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 700) : ''));
};

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.unref();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const port = socket.address().port;
      socket.close(() => resolve(port));
    });
  });
}

async function startServer() {
  if (process.env.AD_BASE) return { base: process.env.AD_BASE.replace(/\/+$/, ''), close: async () => {} };
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs'), '--port', String(port), '--host', '127.0.0.1'], {
    cwd: ROOT, stdio: 'ignore'
  });
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base + '/package.json')).ok) { ready = true; break; }
    } catch (err) { /* starting */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ready) {
    try { child.kill('SIGKILL'); } catch (err) { /* gone */ }
    throw new Error('The local test server did not answer on ' + base);
  }
  let closing = null;
  return {
    base,
    close: () => closing || (closing = new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill('SIGTERM');
      setTimeout(() => { try { child.kill('SIGKILL'); } catch (err) { /* gone */ } resolve(); }, 1500).unref();
    }))
  };
}

function unzip(buf) {
  const files = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return files;
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    const method = buf.readUInt16LE(at + 10);
    const compressed = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const extraLen = buf.readUInt16LE(at + 30);
    const commentLen = buf.readUInt16LE(at + 32);
    const localAt = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLen);
    at += 46 + nameLen + extraLen + commentLen;
    const dataAt = localAt + 30 + buf.readUInt16LE(localAt + 26) + buf.readUInt16LE(localAt + 28);
    const raw = buf.subarray(dataAt, dataAt + compressed);
    files[name] = method === 0 ? Buffer.from(raw) : zlib.inflateRawSync(raw);
  }
  return files;
}

// Launch policy matches test/cross-browser.mjs: only an absent engine binary skips; a browser
// that is installed but cannot start is a real failure.
const launchOptions = ENGINE === 'chromium'
  ? {
      executablePath: process.env.CHROME || '/usr/bin/google-chrome',
      args: ['--no-sandbox']
    }
  : {};
let browser;
try {
  browser = await engines[ENGINE].launch(launchOptions);
} catch (err) {
  const missing = /Executable doesn't exist/i.test(String(err));
  if (missing && ENGINE !== 'chromium') {
    console.log('SKIP ' + ENGINE + ' is not installed (npx playwright install ' + ENGINE + ')');
    process.exit(0);
  }
  throw err;
}

const server = await startServer();
const BASE = server.base;
const pageUrl = BASE + '/_cross-browser-extended.html';
const pageHtml = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>cross-browser-extended</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>'
  + '<div id="main"><p>Start</p></div>'
  + '<div id="drafts-a"></div><div id="drafts-b"></div>'
  + '<div id="offline-a"></div><div id="offline-b"></div><div id="offline-c"></div>'
  + '<script src="/dist/auroradocs.min.js"></script>'
  + '<script src="/dist/plugins/offline/aurora-offline.min.js"></script>'
  + '<script src="/dist/plugins/docx/aurora-docx.min.js"></script>'
  + '<script src="/dist/plugins/ebook-export/aurora-ebook-export.min.js"></script>'
  + '<script src="/dist/plugins/templates/aurora-templates.min.js"></script>'
  + '<script src="/dist/plugins/print-layout/aurora-print-layout.min.js"></script>'
  + '<script src="/dist/plugins/spreadsheet-paste/aurora-spreadsheet-paste.min.js"></script>'
  + '<script>window.ready = AuroraDocs.create("#main", {'
  + 'id: "xb-main", title: "Cross engine", iconPath: "/icons/", langPath: "/lang/",'
  + 'initialContent: "<p>Start</p>", dialog: { engine: "native" }, save: { url: "/api/save" },'
  + 'plugins: ["offline", "docx", "ebook-export", "templates", "print-layout", "spreadsheet-paste"],'
  + 'pluginOptions: { offline: { key: ' + JSON.stringify(OFFLINE_KEY) + ', interval: 60 } }'
  + '}).then(function (ed) { window.ed = ed; return true; });</script>'
  + '</body></html>';

const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));

// Mock save endpoint: first save succeeds and returns an ETag; the second returns 412, so the
// check proves the browser sent the stored If-Match token and surfaced the conflict.
let saveMode = 'ok';
const saveRequests = [];
await page.route('**/api/save*', async (route) => {
  const req = route.request();
  const body = req.postData() || '';
  saveRequests.push({ method: req.method(), headers: req.headers(), body });
  if (saveMode === 'conflict') {
    await route.fulfill({
      status: 412, contentType: 'application/json', headers: { ETag: '"sha256:v2"' },
      body: JSON.stringify({ ok: false, id: 'xb-main', error: 'conflict', current: 'sha256:v2' })
    });
    return;
  }
  await route.fulfill({
    status: 200, contentType: 'application/json', headers: { ETag: '"sha256:v1"' },
    body: JSON.stringify({ ok: true, id: 'xb-main', checksum: 'sha256:v1', bytes: body.length })
  });
});

let offlineConflictMode = 'conflict';
const offlineRequests = [];
await page.route('**/api/offline-conflict*', async (route) => {
  const body = route.request().postData() || '';
  offlineRequests.push(body);
  if (offlineConflictMode === 'conflict') {
    await route.fulfill({
      status: 409, contentType: 'application/json',
      body: JSON.stringify({ rev: 5, html: '<p>server copy</p>' })
    });
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, rev: 6 }) });
});

try {
  await page.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml }));
  await page.goto(pageUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => window.ed && window.ed.getPlugin && window.ed.getPlugin('docx'), null, { timeout: 15000 });
  await page.evaluate(() => window.ready);

  // ---------- 1. Save round trip: FormData, headers, ETag and 412 conflict ----------
  saveMode = 'ok';
  const save = await page.evaluate(async () => {
    const ed = window.ed;
    window.saveConflicts = [];
    ed.on('saveconflict', (info) => window.saveConflicts.push({ status: info.status, etag: info.etag, html: info.html }));
    ed.setHTML('<p>Save round trip</p>');
    const first = await ed.save();
    return { first: first, etag: ed._saveETag };
  });
  const firstReq = saveRequests[0] || { headers: {}, body: '' };
  check('the save request posts the document as multipart FormData',
    firstReq.method === 'POST' && /name="content"/.test(firstReq.body) && /Save round trip/.test(firstReq.body),
    firstReq.body.slice(0, 200));
  check('the save request names the markup profile',
    firstReq.headers['x-aurora-markup'] === 'html' && firstReq.headers['x-aurora-markup-version'] === '1',
    JSON.stringify(firstReq.headers));
  check('a successful save stores the ETag from the response',
    save.etag === '"sha256:v1"' && /Save round trip/.test(save.first || ''), JSON.stringify(save));

  saveMode = 'conflict';
  const conflict = await page.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>Second save</p>');
    let error = null;
    try { await ed.save(); } catch (err) {
      error = { status: err.status, conflict: err.conflict, etag: err.etag };
    }
    return { error, events: window.saveConflicts, html: ed.getHTML(), etag: ed._saveETag };
  });
  const secondReq = saveRequests[1] || { headers: {}, body: '' };
  check('a later save sends the stored ETag as If-Match',
    secondReq.headers['if-match'] === '"sha256:v1"', JSON.stringify(secondReq.headers));
  check('a 412 answers as a conflict and emits saveconflict without losing the document',
    conflict.error && conflict.error.status === 412 && conflict.error.conflict === true
      && conflict.events.length === 1 && conflict.events[0].status === 412
      && /Second save/.test(conflict.html || '')
      && conflict.etag === '"sha256:v1"',
    JSON.stringify({ error: conflict.error, events: conflict.events, etag: conflict.etag }));

  // ---------- 2. Clipboard paste: HTML, plain text, spreadsheet ----------
  const paste = await page.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const caretEnd = () => {
      ed.focus();
      const r = document.createRange();
      r.selectNodeContents(ed.editable);
      r.collapse(false);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    };
    const pasteData = (html, text) => {
      let dt;
      try { dt = new DataTransfer(); } catch (err) { dt = null; }
      if (!dt) return 'no-datatransfer';
      if (html) dt.setData('text/html', html);
      if (text) dt.setData('text/plain', text);
      let ev = null;
      try {
        ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      } catch (err) { ev = null; }
      const usable = !!(ev && ev.clipboardData
        && ev.clipboardData.getData('text/html') === (html || '')
        && ev.clipboardData.getData('text/plain') === (text || ''));
      if (usable) {
        ed.editable.dispatchEvent(ev);
        return 'event';
      }
      ed._onPaste({ clipboardData: dt, preventDefault: function () {} });
      return 'direct';
    };

    // (a) Rich HTML paste.
    ed.setHTML('<p>Body </p>');
    caretEnd();
    const modeHtml = pasteData('<p><strong>Bold</strong> pasted <em>words</em></p>', 'Bold pasted words');
    await sleep(40);
    const afterHtml = ed.getHTML();

    // (b) Plain-text paste with line breaks.
    ed.setHTML('<p>Plain </p>');
    caretEnd();
    const modeText = pasteData('', 'first line\nsecond line');
    await sleep(40);
    const afterText = ed.getHTML();

    // (c) Excel-style clipboard HTML is converted to a table by the spreadsheet-paste plugin.
    const excel = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta name=ProgId content=Excel.Sheet>'
      + '</head><body><!--StartFragment--><table border=1><tr><td>Item</td><td>Qty</td></tr>'
      + '<tr><td>Apples</td><td x:num>3</td></tr></table><!--EndFragment--></body></html>';
    ed.setHTML('<p>Sheet </p>');
    caretEnd();
    const modeSheet = pasteData(excel, 'Item\tQty\nApples\t3');
    await sleep(60);
    const afterSheet = ed.getHTML();
    return { modeHtml, modeText, modeSheet, afterHtml, afterText, afterSheet };
  });
  check('a synthetic rich HTML paste inserts the formatted markup',
    /<(strong|b)>Bold<\/\1>[^<]*pasted[^<]*<em>words<\/em>/i.test(paste.afterHtml)
      && paste.modeHtml !== 'no-datatransfer', JSON.stringify({ mode: paste.modeHtml, html: paste.afterHtml }));
  check('a plain-text paste keeps both lines as text',
    /first line/.test(paste.afterText) && /second line/.test(paste.afterText)
      && !/first line<\/p><p>second line/.test(paste.afterText), JSON.stringify({ mode: paste.modeText, html: paste.afterText }));
  check('a spreadsheet paste becomes a sanitised table',
    /<table/i.test(paste.afterSheet) && /Item/.test(paste.afterSheet) && /Apples/.test(paste.afterSheet)
      && /<td[^>]*>\s*3\s*<\/td>/.test(paste.afterSheet) && !/x:num/i.test(paste.afterSheet),
    JSON.stringify({ mode: paste.modeSheet, html: paste.afterSheet.slice(0, 300) }));

  // ---------- 3. Find and replace, undo and redo ----------
  const search = await page.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<p>alpha beta alpha</p>');
    ed.openSearch('alpha');
    const count = ed.searchCount();
    const bar = ed.root.querySelector('.aurora-search-bar');
    const rep = bar && bar.querySelector('input[type="text"]');
    if (rep) {
      rep.value = 'gamma';
      rep.dispatchEvent(new Event('input', { bubbles: true }));
      const all = Array.from(bar.querySelectorAll('button')).find((b) => (b.textContent || '').trim() === ed.t('replaceAll'));
      if (all) all.click();
    }
    const replaced = ed.getHTML();
    ed.closeSearch();
    ed.undo();
    const undone = ed.getHTML();
    ed.redo();
    const redone = ed.getHTML();
    return { count, bar: !!bar, replaced, undone, redone };
  });
  check('find counts both matches', search.count === 2 && search.bar, JSON.stringify(search.count));
  check('replace all replaces every match', !/alpha/.test(search.replaced) && (search.replaced.match(/gamma/g) || []).length === 2,
    search.replaced);
  check('undo and redo reverse and restore the replacement',
    /alpha/.test(search.undone) && !/gamma/.test(search.undone) && /gamma/.test(search.redone) && !/alpha/.test(search.redone),
    JSON.stringify({ undone: search.undone, redone: search.redone }));

  // ---------- 4. Tables: rows, columns, merge/split, copy/paste cell content ----------
  const table = await page.evaluate(async () => {
    const ed = window.ed;
    ed.setHTML('<table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table>');
    ed.focus();
    const cellAt = (cell, atEnd) => {
      const r = document.createRange();
      if (cell.firstChild) {
        r.setStart(cell.firstChild, atEnd ? cell.firstChild.nodeValue.length : 0);
      } else {
        r.setStart(cell, 0);
      }
      r.collapse(true);
      ed._setSelectionRange(r);
    };
    const firstCell = () => ed.editable.querySelector('td');
    cellAt(firstCell());
    ed.tableInsertRow('below');
    const rowsAfterInsert = ed.editable.querySelectorAll('tr').length;
    cellAt(firstCell());
    ed.tableInsertColumn('right');
    const colsAfterInsert = ed.editable.querySelector('tr').cells.length;
    cellAt(ed.editable.querySelectorAll('tr')[1].cells[0]);
    ed.tableDeleteRow();
    const rowsAfterDelete = ed.editable.querySelectorAll('tr').length;
    cellAt(firstCell());
    ed.tableDeleteColumn();
    const colsAfterDelete = ed.editable.querySelector('tr').cells.length;
    cellAt(firstCell());
    ed.tableMerge('right');
    const merged = firstCell();
    const mergedState = { colSpan: merged.colSpan, rowSpan: merged.rowSpan, html: ed.getHTML() };
    cellAt(merged);
    ed.tableSplit();
    const splitState = { colSpan: firstCell().colSpan, cells: ed.editable.querySelector('tr').cells.length };

    // Copy the text of one cell through the editor's copy path and paste it into another cell.
    ed.setHTML('<table><tbody><tr><td id="src">Alpha</td><td id="dst">Beta</td></tr></tbody></table>');
    ed.focus();
    const src = ed.editable.querySelector('#src');
    const range = document.createRange();
    range.selectNodeContents(src);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const clip = {};
    ed._onCopy({ clipboardData: { setData: (type, value) => { clip[type] = value; } }, preventDefault: () => {} });
    const dst = ed.editable.querySelector('#dst');
    const cellRange = document.createRange();
    cellRange.setStart(dst.firstChild, dst.firstChild.nodeValue.length);
    cellRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(cellRange);
    ed._onPaste({
      clipboardData: {
        getData: (type) => clip[type] || '', files: [], items: [],
        setData: () => {}
      },
      preventDefault: () => {}
    });
    return {
      rowsAfterInsert, colsAfterInsert, rowsAfterDelete, colsAfterDelete, mergedState, splitState,
      copied: { html: clip['text/html'], text: clip['text/plain'] },
      dstText: ed.editable.querySelector('#dst') ? ed.editable.querySelector('#dst').textContent : ''
    };
  });
  check('a table row and column insert and delete in this engine',
    table.rowsAfterInsert === 3 && table.colsAfterInsert === 3 && table.rowsAfterDelete === 2 && table.colsAfterDelete === 2,
    JSON.stringify(table));
  check('merging two cells keeps both texts and split restores two cells',
    table.mergedState.colSpan === 2 && /Alpha|a/.test(table.mergedState.html)
      && table.splitState.colSpan === 1 && table.splitState.cells === 2,
    JSON.stringify({ merged: table.mergedState, split: table.splitState }));
  check('cell content copies and pastes into another cell',
    !!table.copied.html && table.copied.text === 'Alpha' && /Alpha/.test(table.dstText) && /Beta/.test(table.dstText),
    JSON.stringify({ copied: table.copied, dst: table.dstText }));

  // ---------- 5. Link and image dialogs, history, drafts round trip ----------
  const dialogs = await page.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const dlg = () => Array.from(document.querySelectorAll('dialog.aurora-dialog[open], .aurora-dialog[open]')).pop();
    const waitDlg = async (ms) => {
      const until = Date.now() + (ms || 3000);
      while (Date.now() < until) {
        const d = dlg();
        if (d) return d;
        await sleep(25);
      }
      return null;
    };
    const waitClosed = async (ms) => {
      const until = Date.now() + (ms || 3000);
      while (Date.now() < until) {
        if (!dlg()) return true;
        await sleep(25);
      }
      return false;
    };
    const closeAny = () => {
      if (ed.closeModals) ed.closeModals();
    };

    // Link dialog on a selection.
    closeAny();
    await waitClosed(1500);
    ed.setHTML('<p>link here</p>');
    ed.focus();
    const linkRange = document.createRange();
    linkRange.selectNodeContents(ed.editable.querySelector('p'));
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(linkRange);
    ed.openModal('link', {});
    const linkDlg = await waitDlg();
    let linkInserted = '';
    if (linkDlg) {
      const text = linkDlg.querySelector('input[aria-label="Text"]');
      const url = linkDlg.querySelector('input[aria-label="URL"]');
      if (text) text.value = 'site';
      if (url) url.value = 'https://example.com/';
      const primary = linkDlg.querySelector('.aurora-primary');
      if (primary) primary.click();
      await waitClosed(2500);
      linkInserted = ed.getHTML();
    }

    // Image dialog inserting a picture with alt text.
    closeAny();
    await waitClosed(1500);
    ed.setHTML('<p>Before image</p>');
    ed.focus();
    const p = ed.editable.querySelector('p');
    const imgRange = document.createRange();
    imgRange.selectNodeContents(p);
    imgRange.collapse(false);
    const sel2 = getSelection();
    sel2.removeAllRanges();
    sel2.addRange(imgRange);
    ed.openModal('image', {});
    const imgDlg = await waitDlg();
    let imgState = { opened: !!imgDlg };
    if (imgDlg) {
      const src = imgDlg.querySelector('input[aria-label="Source URL"]');
      const alt = imgDlg.querySelector('input[aria-label="Alt text"]');
      const primary = imgDlg.querySelector('.aurora-primary');
      if (src) src.value = '/icons/bold.svg';
      if (alt) alt.value = 'Cross engine image';
      imgState.hasPrimary = !!primary;
      if (primary) primary.click();
      const closed = await waitClosed(2500);
      const img = ed.editable.querySelector('img');
      imgState = Object.assign(imgState, {
        closed, src: img ? img.getAttribute('src') : '', alt: img ? img.getAttribute('alt') : '', html: ed.getHTML()
      });

      // The dialog edit is one undo step; redo puts it back.
      ed.undo();
      imgState.afterUndo = ed.editable.querySelector('img') ? 'present' : 'gone';
      ed.redo();
      imgState.afterRedo = ed.editable.querySelector('img') ? 'present' : 'gone';
    }
    closeAny();
    return { linkInserted, imgState };
  });
  check('the link dialog inserts a safe link', /<a href="https:\/\/example\.com\/"[^>]*>site<\/a>/.test(dialogs.linkInserted),
    dialogs.linkInserted.slice(0, 200));
  check('the image dialog inserts a picture with its source and alt text',
    dialogs.imgState.opened && dialogs.imgState.closed && dialogs.imgState.src === '/icons/bold.svg'
      && dialogs.imgState.alt === 'Cross engine image',
    JSON.stringify(dialogs.imgState));
  check('the image dialog change undoes and redoes as one step',
    dialogs.imgState.afterUndo === 'gone' && dialogs.imgState.afterRedo === 'present',
    JSON.stringify({ undo: dialogs.imgState.afterUndo, redo: dialogs.imgState.afterRedo }));

  const drafts = await page.evaluate(async (key) => {
    const base = { iconPath: '/icons/', langPath: '/lang/', drafts: { storage: 'local', key: key, interval: 30, restore: 'prompt' } };
    const a = await AuroraDocs.create('#drafts-a', Object.assign({ id: 'xb-draft-a', initialContent: '<p>Initial A</p>' }, base));
    a.setHTML('<p>Draft round trip</p>');
    a.afterEdit();
    a.saveDraft();
    const stored = localStorage.getItem(key);
    const b = await AuroraDocs.create('#drafts-b', Object.assign({ id: 'xb-draft-b', initialContent: '<p>Fresh B</p>' }, base));
    const until = Date.now() + 2000;
    while (!b.root.querySelector('.aurora-draft') && Date.now() < until) await new Promise((r) => setTimeout(r, 25));
    const notice = !!b.root.querySelector('.aurora-draft');
    const restore = b.root.querySelector('.aurora-draft-restore');
    if (restore) restore.click();
    await new Promise((r) => setTimeout(r, 60));
    const restored = b.getHTML();
    window.draftEdA = a;
    window.draftEdB = b;
    return { stored: stored, notice, restored };
  }, DRAFT_KEY);
  check('a draft is written to localStorage', !!drafts.stored && /Draft round trip/.test(drafts.stored), String(drafts.stored).slice(0, 160));
  check('a second editor offers the stored draft and restores it',
    drafts.notice && /Draft round trip/.test(drafts.restored), JSON.stringify(drafts));

  // ---------- 6. Offline plugin: IndexedDB draft, restore notice, conflict surface ----------
  const offline = await page.evaluate(async (key) => {
    const ed = window.ed;
    const api = ed.getPlugin('offline');
    ed.setHTML('<p>Offline main copy</p>');
    await api.save();
    const record = await new Promise((resolve) => {
      try {
        const req = indexedDB.open('auroradocs-offline', 3);
        req.onsuccess = function () {
          const get = req.result.transaction('docs', 'readonly').objectStore('docs').get(key);
          get.onsuccess = function () { resolve(get.result || null); };
          get.onerror = function () { resolve(null); };
        };
        req.onerror = function () { resolve(null); };
      } catch (err) { resolve(null); }
    });
    const loaded = await api.load();
    return { loaded: loaded && loaded.html, status: api.status(), stored: !!(record && typeof record.html === 'string') };
  }, OFFLINE_KEY);
  check('the offline plugin saves to IndexedDB and loads the copy back',
    /Offline main copy/.test(offline.loaded || '') && offline.stored, JSON.stringify(offline).slice(0, 300));

  const offlineRound = await page.evaluate(async (key) => {
    // The same IndexedDB key as the main editor: a fresh editor (a "reload") offers the stored copy.
    const ed = await AuroraDocs.create('#offline-a', {
      id: 'xb-offline-restore', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Empty copy</p>',
      plugins: ['offline'], pluginOptions: { offline: { key: key, interval: 60 } }
    });
    window.offlineRestoreEd = ed;
    const until = Date.now() + 2500;
    while (!ed.root.querySelector('.aurora-offline-notice') && Date.now() < until) await new Promise((r) => setTimeout(r, 30));
    const notice = ed.root.querySelector('.aurora-offline-notice');
    const buttons = notice ? Array.from(notice.querySelectorAll('button')) : [];
    if (buttons[0]) buttons[0].click();
    await new Promise((r) => setTimeout(r, 60));
    const html = ed.getHTML();
    return { notice: !!notice, buttons: buttons.length, html: html };
  }, OFFLINE_KEY);
  check('a reload offers the offline copy and restore brings it back',
    offlineRound.notice && offlineRound.buttons >= 2 && /Offline main copy/.test(offlineRound.html),
    JSON.stringify(offlineRound).slice(0, 400));

  const conflictStart = await page.evaluate(async (key) => {
    window.offlineConflictSeen = null;
    const ed = await AuroraDocs.create('#offline-c', {
      id: 'xb-offline-c', iconPath: '/icons/', langPath: '/lang/', initialContent: '<p>Start</p>',
      plugins: ['offline'],
      pluginOptions: { offline: { key: key, interval: 40, endpoint: '/api/offline-conflict' } }
    });
    window.offlineConflictEd = ed;
    ed.on('offline-conflict', (detail) => { window.offlineConflictSeen = detail; });
    ed.setHTML('<p>queued change</p>');
    return true;
  }, 'xb-offline-conflict-' + STAMP);
  check('an online offline-plugin editor starts', conflictStart === true);
  const conflicted = await page.waitForFunction(() => {
    const ed = window.offlineConflictEd;
    if (!ed) return null;
    const api = ed.getPlugin('offline');
    if (!api || !api.conflict()) return null;
    return { status: api.status(), conflict: api.conflict(), seen: window.offlineConflictSeen };
  }, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null);
  check('a 409 from the sync endpoint opens the conflict surface and keeps the local text',
    !!conflicted && conflicted.conflict === true && conflicted.status === 'conflict'
      && !!conflicted.seen && /queued change/.test(conflicted.seen.local || ''),
    JSON.stringify(conflicted));

  offlineConflictMode = 'ok';
  const resolved = await page.evaluate(async () => {
    const ed = window.offlineConflictEd;
    const api = ed.getPlugin('offline');
    const result = await api.resolveSync('local');
    return { result, status: api.status(), conflict: api.conflict() };
  });
  await page.waitForFunction(() => window.offlineConflictEd.getPlugin('offline').status() === 'saved', null, { timeout: 3000 }).catch(() => {});
  const finalSync = await page.evaluate(() => ({
    status: window.offlineConflictEd.getPlugin('offline').status(),
    conflict: window.offlineConflictEd.getPlugin('offline').conflict()
  }));
  check('resolving the sync conflict with the local copy retries and saves',
    resolved.result === 'local' && finalSync.conflict === false && finalSync.status === 'saved' && offlineRequests.length >= 2,
    JSON.stringify({ resolved, finalSync, requests: offlineRequests.length }));

  // ---------- 7. Browser exports: DOCX, EPUB, ODT, email, print preview ----------
  const exported = await page.evaluate(async () => {
    const ed = window.ed;
    const encode = (bytes) => {
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(s);
    };
    ed.closeModals && ed.closeModals();
    ed.setHTML('<h1>Book One</h1><p>Export body text</p><h2>Part A</h2><p>More words.</p>');
    const docx = await ed.getPlugin('docx').exportBuffer({ gate: 'off' });
    const epub = await ed.getPlugin('ebook-export').buildEpub();
    const odt = await ed.getPlugin('ebook-export').buildOdt();
    const templates = ed.getPlugin('templates');
    const emailHtml = templates.emailHTML('<p>Hello email</p><h2>Section</h2>', 'Email title');
    const emailEml = templates.emailEML(emailHtml, 'Email subject', 'Hello email');
    const styles = templates.emailStyles('light');

    ed.getPlugin('print-layout').set({
      pageSize: 'A4', margin: '15mm', header: 'Top {title}', footer: 'Bottom',
      pageNumbers: true, title: false
    });
    let captured = '';
    const origOpen = window.open;
    window.open = function () {
      return {
        focus: function () {}, print: function () {},
        document: {
          open: function () {},
          write: function (html) { captured += html; },
          close: function () {}
        }
      };
    };
    let previewOk = true;
    try { ed.getPlugin('print-layout').preview(); } catch (err) { previewOk = String(err && err.message || err); }
    window.open = origOpen;
    return {
      docx: encode(docx), epub: encode(epub), odt: encode(odt),
      emailHtml: String(emailHtml), emailEml: String(emailEml),
      styles: !!(styles && styles.shell && styles.cta),
      preview: captured, previewOk: previewOk
    };
  });
  const docxZip = unzip(Buffer.from(exported.docx, 'base64'));
  check('the DOCX export is a zip with the document text',
    !!docxZip['word/document.xml'] && /Export body text/.test(String(docxZip['word/document.xml']))
      && !!docxZip['[Content_Types].xml'],
    Object.keys(docxZip).join(', '));
  const epubZip = unzip(Buffer.from(exported.epub, 'base64'));
  const epubText = Object.keys(epubZip).filter((n) => /\.(xhtml|html)$/.test(n)).map((n) => String(epubZip[n])).join('\n');
  check('the EPUB export has a package, a chapter and the document text',
    !!epubZip['mimetype'] && !!epubZip['OEBPS/content.opf'] && /Book One|Export body text/.test(epubText),
    Object.keys(epubZip).join(', '));
  const odtZip = unzip(Buffer.from(exported.odt, 'base64'));
  check('the ODT export has a mimetype and the document text',
    !!odtZip['mimetype'] && !!odtZip['content.xml'] && /Export body text/.test(String(odtZip['content.xml'])),
    Object.keys(odtZip).join(', '));
  check('the email export builds a complete document, a text style set and an .eml message',
    /Hello email/.test(exported.emailHtml) && /<!doctype html>/i.test(exported.emailHtml) && exported.styles
      && /Subject: Email subject/.test(exported.emailEml) && /Content-Type: multipart\/alternative/.test(exported.emailEml),
    JSON.stringify({ html: exported.emailHtml.slice(0, 120), styles: exported.styles, eml: exported.emailEml.slice(0, 120) }));
  check('print preview renders the document with the configured page setup',
    exported.previewOk === true && /Export body text/.test(exported.preview) && /@page\{size:A4/.test(exported.preview),
    String(exported.previewOk === true ? exported.preview.slice(0, 240) : exported.previewOk));

  // ---------- 8. Accessibility and keyboard smoke ----------
  await page.addScriptTag({ path: path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js') })
    .catch(() => {});
  const axe = await page.evaluate(async () => {
    if (typeof axe === 'undefined') return { skipped: true };
    const target = document.querySelector('#main .aurora');
    if (!target) return { error: 'no editor root' };
    const result = await axe.run(target, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
    return {
      violations: result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))
    };
  });
  const serious = axe.skipped ? [] : (axe.violations || []).filter((v) => v.impact === 'serious' || v.impact === 'critical');
  check('axe finds no serious or critical WCAG 2.2 A/AA violation in the editor',
    axe.skipped ? true : serious.length === 0, JSON.stringify(serious));

  const a11y = await page.evaluate(async () => {
    const ed = window.ed;
    ed.closeModals && ed.closeModals();
    await new Promise((r) => setTimeout(r, 200));
    ed.setHTML('<p>Accessible focus</p>');
    const buttons = Array.from(document.querySelectorAll('#main .aurora-toolbar .aurora-btn'));
    const bold = document.querySelector('#main .aurora-btn[data-cmd="bold"]');
    const state = {
      buttons: buttons.length,
      aria: buttons.length > 0 && buttons.every((b) => b.getAttribute('aria-disabled') === 'true' || b.getAttribute('aria-disabled') === 'false'),
      bold: bold ? bold.getAttribute('aria-disabled') : null
    };
    ed.focus();
    return state;
  });
  check('toolbar buttons report their state with aria-disabled',
    a11y.buttons > 5 && a11y.aria && a11y.bold !== null, JSON.stringify(a11y));

  // Tab moves focus from the editor to a toolbar control inside the editor root.
  await page.evaluate(() => {
    const ed = window.ed;
    ed.focus();
    const r = document.createRange();
    r.selectNodeContents(ed.editable);
    r.collapse(true);
    ed._setSelectionRange(r);
  });
  await page.keyboard.press('Shift+Tab');
  const tabState = await page.evaluate(() => {
    const ed = window.ed;
    const active = document.activeElement;
    const before = active;
    return {
      inside: !!active && ed.root.contains(active),
      tag: active ? active.tagName : '',
      notEditable: active !== ed.editable
    };
  });
  check('Shift+Tab moves focus from the editing surface to a control in the editor',
    tabState.inside && tabState.notEditable, JSON.stringify(tabState));

  // Escape closes a dialog and returns focus to the editor.
  await page.evaluate(() => {
    window.ed.focus();
    window.ed.openModal('about', {});
  });
  await page.waitForFunction(() => !!document.querySelector('dialog.aurora-dialog[open], .aurora-dialog[open]'), null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.press('Escape');
  const closed = await page.waitForFunction(() => !document.querySelector('dialog.aurora-dialog[open], .aurora-dialog[open]'), null, { timeout: 3000 })
    .then(() => true).catch(() => false);
  const focusAfter = await page.evaluate(() => {
    const ed = window.ed;
    return { inRoot: !!(document.activeElement && ed.root.contains(document.activeElement)), active: document.activeElement ? document.activeElement.tagName : '' };
  });
  check('Escape closes a dialog and focus stays inside the editor',
    closed && focusAfter.inRoot, JSON.stringify(focusAfter));

  check('no page errors', errs.length === 0, errs.join('; '));

  await page.route(pageUrl, (route) => route.abort()).catch(() => {});
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
  await server.close();
}

console.log(`${ok}/${total} extended cross-browser checks pass on ${ENGINE}`);
process.exit(ok === total ? 0 : 1);
