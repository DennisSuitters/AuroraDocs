import { chromium } from 'playwright-core';
// The `markup` option picks the document language: 'html' (default), 'plain' or 'email'. It changes
// which commands the toolbar offers and what getHTML() writes out, so both are checked here.
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : '  ' + detail}`);
  if (!ok) failures++;
};

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await page.waitForFunction(() => window.AuroraDocs && window.auroraEditors, null, { timeout: 15000 });

const r = await page.evaluate(async () => {
  const A = window.AuroraDocs;
  const mount = (html) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    host.innerHTML = html;
    return host;
  };
  const has = (ed, name) => !!ed.toolbar && !!ed.toolbar.querySelector('[data-cmd="' + name + '"]');

  // Plain: no formatting commands, no rich content, text-only surface where the browser has one.
  const host = mount('<p><strong>Bold</strong> and <em>italic</em></p><ul><li>One</li><li>Two</li></ul>'
    + '<p><img src="x.png" alt="x"></p>');
  const plainEd = await A.create(host, { markup: 'plain' });
  const plain = {
    mode: plainEd.markup,
    html: plainEd.getHTML(),
    bold: has(plainEd, 'bold'), italic: has(plainEd, 'italic'), table: has(plainEd, 'table'),
    link: has(plainEd, 'link'), image: has(plainEd, 'image'),
    emoji: has(plainEd, 'emoji'), emojiCommand: plainEd.hasCommand('emoji'),
    save: has(plainEd, 'save'), undo: has(plainEd, 'undo'),
    // Find and replace is a shortcut and Quick Access command, never a flat-bar button.
    search: plainEd.hasCommand('search'),
    editable: plainEd.editable.getAttribute('contenteditable'),
    text: plainEd.getText()
  };
  plainEd.setHTML('<p>a <b>b</b></p><p></p><p>c &amp; d</p>');
  plain.afterSet = plainEd.getHTML();
  plainEd.insertHTML('<p><strong>pasted</strong> markup</p>');
  plain.afterInsert = plainEd.getHTML();
  plainEd.destroy();
  host.remove();

  // Email: client-safe markup and the commands that would emit something else.
  const host2 = mount('<p style="text-align:center; transform: rotate(2deg); color:#c00">Hi</p>'
    + '<picture><source srcset="a.webp" type="image/webp"><img src="a.jpg" alt="A" class="hero" width="200"></picture>'
    + '<figure><img src="b.jpg" alt="B"><figcaption>A caption</figcaption></figure>'
    + '<video src="v.mp4"></video><table><tbody><tr><td style="background-color:#eee">cell</td></tr></tbody></table>'
    + '<p><video src="clip.mp4" poster="poster.jpg" title="Launch clip"><source src="clip.webm"></video>'
    + '<audio src="talk.mp3" title="Interview"></audio>'
    + '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe><video></video></p>');
  const emailEd = await A.create(host2, { markup: 'email' });
  const email = {
    mode: emailEd.markup,
    html: emailEd.getHTML(),
    video: has(emailEd, 'video'), audio: has(emailEd, 'audio'),
    table: has(emailEd, 'table'), image: has(emailEd, 'image'), bold: has(emailEd, 'bold')
  };
  emailEd.destroy();
  host2.remove();

  // Default, runtime switch and an unknown value.
  const host3 = mount('<p><strong>Keep?</strong></p>');
  const defEd = await A.create(host3, {});
  const dflt = { mode: defEd.markup, bold: has(defEd, 'bold'), html: defEd.getHTML() };
  defEd.setMarkup('plain');
  const switched = {
    mode: defEd.markup, bold: has(defEd, 'bold'),
    html: defEd.getHTML(), editable: defEd.editable.getAttribute('contenteditable')
  };
  defEd.setMarkup('nonsense');
  const fallback = { mode: defEd.markup, bold: has(defEd, 'bold') };
  defEd.setMarkup('email');
  const toEmail = { mode: defEd.markup, video: has(defEd, 'video'), html: defEd.getHTML() };
  defEd.destroy();
  host3.remove();

  // A switch that would discard formatting can be refused, reported, or confirmed first.
  const guard = { calls: 0, change: null, cancel: false };
  const hostG1 = mount('<p><strong>Bold</strong> <a href="x">link</a></p>'
    + '<p><img src="x.png" alt="x"><video src="v.mp4"></video></p>');
  const guardEd = await A.create(hostG1, {
    onMarkupChange: function (change) {
      guard.calls++;
      guard.change = change;
      return guard.cancel ? false : undefined;
    }
  });
  guard.cancel = true;
  guardEd.setMarkup('plain');
  const guarded = { mode: guardEd.markup, html: guardEd.getHTML(), reported: guard.change, calls: guard.calls };
  guard.cancel = false;
  guardEd.setMarkup('plain');
  const guardApplied = { mode: guardEd.markup, html: guardEd.getHTML(), change: guard.change, calls: guard.calls };
  guardEd.destroy(); hostG1.remove();

  const quiet = { called: false };
  const hostG2 = mount('<p>plain words</p>');
  const quietEd = await A.create(hostG2, { onMarkupChange: function () { quiet.called = true; } });
  quietEd.setMarkup('email');
  const noLoss = { mode: quietEd.markup, called: quiet.called };
  quietEd.destroy(); hostG2.remove();

  const hostG3 = mount('<p><strong>Asked</strong></p>');
  const confirmEd = await A.create(hostG3, { confirmMarkup: true });
  const realConfirm = window.confirm;
  window.confirm = function () { return false; };
  confirmEd.setMarkup('plain');
  const refused = { mode: confirmEd.markup };
  window.confirm = function () { return true; };
  confirmEd.setMarkup('plain');
  const accepted = { mode: confirmEd.markup };
  window.confirm = realConfirm;
  confirmEd.destroy(); hostG3.remove();

  // Autosave and drafts write whatever the switch left behind, so a cancelled switch must not
  // hand them a flattened document.
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const hostD1 = mount('<p><strong>Drafted</strong></p>');
  const draftEd = await A.create(hostD1, {
    drafts: { key: 'guard-cancel-draft', interval: 30 },
    onMarkupChange: function () { return false; }
  });
  draftEd.setHTML('<p><strong>Drafted</strong></p>');
  await sleep(90);
  const draftBefore = localStorage.getItem('guard-cancel-draft');
  draftEd.setMarkup('plain');
  await sleep(90);
  const cancelDraft = {
    mode: draftEd.markup, kept: localStorage.getItem('guard-cancel-draft') === draftBefore,
    rich: /<strong>/.test(draftBefore || '')
  };
  draftEd.destroy(); hostD1.remove();

  const autoGuard = { allow: false, saved: [] };
  const hostD2 = mount('<p><strong>Saved</strong></p>');
  const autoEd = await A.create(hostD2, {
    autosave: { interval: 40 },
    save: { url: null, onSave: function (html) { autoGuard.saved.push(html); } },
    onMarkupChange: function (change) {
      autoGuard.change = change;
      return autoGuard.allow ? undefined : false;
    }
  });
  autoEd.setHTML('<p><strong>Saved</strong></p>');
  await sleep(140);
  const autoBefore = autoGuard.saved.length;
  autoEd.setMarkup('plain');
  await sleep(140);
  const cancelAuto = { mode: autoEd.markup, kept: autoGuard.saved.length === autoBefore };
  autoGuard.allow = true;
  autoEd.setMarkup('plain');
  await sleep(140);
  const allowedAuto = {
    mode: autoEd.markup, wrote: autoGuard.saved.length > autoBefore,
    flat: !/<strong>/.test(autoGuard.saved[autoGuard.saved.length - 1] || ''),
    reported: autoGuard.change && autoGuard.change.autosave === true && autoGuard.change.drafts === false
  };
  autoEd.destroy(); hostD2.remove();

  // An unguarded lossy switch with drafts on says that the stored copy is now the converted one.
  const warnedNotes = [];
  const hostD3 = mount('<p><strong>Quiet</strong></p>');
  const quietDrafts = await A.create(hostD3, { drafts: { key: 'guard-warn-draft-write', interval: 30 } });
  const quietNotify = quietDrafts.notify;
  quietDrafts.notify = function (message, type) {
    warnedNotes.push(message);
    return quietNotify.apply(this, arguments);
  };
  quietDrafts.setMarkup('plain');
  await sleep(90);
  const switchWarn = {
    mode: quietDrafts.markup, warned: warnedNotes.some((m) => /autosave and saved drafts/.test(m)),
    flatDraft: !/<strong>/.test(localStorage.getItem('guard-warn-draft-write') || '')
  };
  quietDrafts.destroy(); hostD3.remove();

  // A draft richer than the current profile: with confirmMarkup it asks and can be refused even
  // after a profile change; without it, the restore warns instead of flattening silently.
  const seededDraft = JSON.stringify({ html: '<p><strong>Rich</strong></p><ul><li>one</li></ul>', at: Date.now() });
  localStorage.setItem('guard-restore-draft', seededDraft);
  const hostD4 = mount('<p>Current</p>');
  const restoreEd = await A.create(hostD4, {
    markup: 'plain', confirmMarkup: true, drafts: { key: 'guard-restore-draft', interval: 30, restore: false }
  });
  const realConfirm2 = window.confirm;
  window.confirm = function () { return false; };
  const refusedRestore = restoreEd.restoreDraft();
  const restoreRefused = {
    returned: refusedRestore, html: restoreEd.getHTML(),
    stored: localStorage.getItem('guard-restore-draft') === seededDraft
  };
  window.confirm = function () { return true; };
  const acceptedRestore = restoreEd.restoreDraft();
  await sleep(90);
  const restoreAccepted = {
    returned: acceptedRestore, html: restoreEd.getHTML(),
    flattenedDraft: !/<strong>/.test(localStorage.getItem('guard-restore-draft') || '')
  };
  window.confirm = realConfirm2;
  restoreEd.destroy(); hostD4.remove();

  const restoreNotes = [];
  localStorage.setItem('guard-restore-warn', seededDraft);
  const hostD5 = mount('<p>Current</p>');
  const warnEd = await A.create(hostD5, {
    markup: 'plain', drafts: { key: 'guard-restore-warn', interval: 30, restore: false }
  });
  const warnNotify = warnEd.notify;
  warnEd.notify = function (message) { restoreNotes.push(message); return warnNotify.apply(this, arguments); };
  const warnedRestore = warnEd.restoreDraft();
  const restoreWarn = {
    returned: warnedRestore, warned: restoreNotes.some((m) => /draft has formatting/.test(m)),
    flat: !/<strong>/.test(warnEd.getHTML())
  };
  warnEd.destroy(); hostD5.remove();
  ['guard-cancel-draft', 'guard-restore-draft', 'guard-restore-warn', 'guard-warn-draft-write']
    .forEach((k) => localStorage.removeItem(k));

  // A profile switch is a history step: undo restores the profile and the formatting with it.
  const hostN1 = mount('<p><strong>History</strong></p>');
  const historyEd = await A.create(hostN1, {});
  historyEd.setMarkup('plain');
  const historyPlain = { mode: historyEd.markup, html: historyEd.getHTML() };
  historyEd.undo();
  const historyUndo = { mode: historyEd.markup, html: historyEd.getHTML() };
  historyEd.redo();
  const historyRedo = { mode: historyEd.markup, html: historyEd.getHTML() };
  historyEd.destroy(); hostN1.remove();

  // Host content APIs report what the current profile will drop.
  const apiNotes = [];
  const hostN2 = mount('<p>Plain</p>');
  const apiEd = await A.create(hostN2, { markup: 'plain' });
  const apiNotify = apiEd.notify;
  apiEd.notify = function (message) { apiNotes.push(message); return apiNotify.apply(this, arguments); };
  const lossEvents = [];
  apiEd.on('markuploss', function (e) { lossEvents.push(e); });
  apiEd.setHTML('<p><strong>Bold</strong><img src="x.png"></p>');
  const setLoss = {
    html: apiEd.getHTML(), events: lossEvents.length, source: lossEvents[0] && lossEvents[0].source,
    formatting: lossEvents[0] && lossEvents[0].change.formatting,
    warned: apiNotes.some(function (m) { return /setHTML/.test(m); })
  };
  apiEd.insertHTML('<table><tbody><tr><td>cell</td></tr></tbody></table>');
  const insertLoss = {
    events: lossEvents.length,
    source: lossEvents[lossEvents.length - 1] && lossEvents[lossEvents.length - 1].source
  };
  apiEd.destroy(); hostN2.remove();

  // The ask can be the editor's own dialog, and requestMarkup() waits for it.
  const hostN3 = mount('<p><strong>Ask</strong></p>');
  const dialogEd = await A.create(hostN3, { confirmMarkup: 'dialog', dialog: { engine: 'native' } });
  const pendingMarkup = dialogEd.requestMarkup('plain');
  let dialogShown = false;
  for (let i = 0; i < 60 && !dialogShown; i++) {
    await sleep(25);
    dialogShown = !!document.querySelector('dialog[data-modal="markupconfirm"]');
  }
  const dialogEl = document.querySelector('dialog[data-modal="markupconfirm"]');
  if (dialogEl) dialogEl.querySelector('.aurora-primary').click();
  const dialogApplied = await pendingMarkup;
  await sleep(450);
  const dialogAsk = { shown: dialogShown, applied: dialogApplied, mode: dialogEd.markup, html: dialogEd.getHTML() };
  dialogEd.destroy(); hostN3.remove();

  // A draft records the profile it was written in; the email report counts dropped styling.
  let styledChange = null;
  const hostN4 = mount('<p>Styled</p>');
  const styledEd = await A.create(hostN4, {
    drafts: { key: 'guard-markup-draft', interval: 20 },
    onMarkupChange: function (change) { styledChange = change; }
  });
  styledEd.setHTML('<p style="display:flex; color:#c00"><strong>Styled</strong></p>');
  await sleep(90);
  const draftMarkup = (JSON.parse(localStorage.getItem('guard-markup-draft') || '{}') || {}).markup;
  styledEd.setMarkup('email');
  const styled = { draftMarkup: draftMarkup, styling: styledChange && styledChange.styling };
  styledEd.destroy(); hostN4.remove();

  // An ajax save names the profile in the second field.
  const hostN5 = mount('<p>Save</p>');
  const saveFieldEd = await A.create(hostN5, { save: { url: '/save', markupField: 'markup' } });
  const realFetch2 = window.fetch;
  let postedBody = null;
  window.fetch = function (url, opts) { postedBody = opts && opts.body; return Promise.resolve({ ok: true, status: 200 }); };
  await saveFieldEd.save();
  window.fetch = realFetch2;
  const saveFields = postedBody && postedBody.get
    ? { content: postedBody.get('content'), markup: postedBody.get('markup') } : null;
  saveFieldEd.destroy(); hostN5.remove();
  localStorage.removeItem('guard-markup-draft');

  // A host's own features win over the profile's defaults.
  const host4 = mount('<p>x</p>');
  const overrideEd = await A.create(host4, { markup: 'plain', features: { bold: true } });
  const override = { bold: has(overrideEd, 'bold'), html: overrideEd.getHTML() };
  overrideEd.destroy();
  host4.remove();

  // Source view owns the document: a profile switch must rewrite what was typed there, not the
  // WYSIWYG copy behind it, which still holds the content from before that edit.
  const host5 = mount('<p>original</p>');
  const codeEd = await A.create(host5, { markup: 'html' });
  await codeEd.setMode('code');
  codeEd.sourceArea.value = '<p><strong>typed</strong> in source</p><p><img src="x.png" alt="x"></p>';
  codeEd.setMarkup('plain');
  const codePlain = { mode: codeEd.mode, source: codeEd.sourceArea.value, html: codeEd.getHTML() };
  await codeEd.setMode('wysiwyg');
  codePlain.wysiwyg = codeEd.getHTML();
  await codeEd.setMode('code');
  codeEd.sourceArea.value = '<p>x</p><picture><source srcset="a.webp" type="image/webp">'
    + '<img src="a.jpg" alt="A"></picture><video src="v.mp4"></video>';
  codeEd.setMarkup('email');
  const codeEmail = { mode: codeEd.mode, source: codeEd.sourceArea.value };
  codeEd.destroy();
  host5.remove();

  // Ribbon tabs and grouped menus must not survive a profile as empty chrome.
  const barSnap = (ed) => {
    const tabs = Array.from(ed.toolbar.querySelectorAll('[data-ribbon-tab]')).map((t) => {
      const panel = ed.toolbar.querySelector('[data-ribbon-panel="' + t.getAttribute('data-ribbon-tab') + '"]');
      return { id: t.getAttribute('data-ribbon-tab'), commands: panel ? panel.querySelectorAll('[data-cmd]').length : 0 };
    });
    const menus = [];
    ed.commands.forEach((cmd) => {
      if (cmd.group !== 'menus' || cmd.hidden || ed.features[cmd.name] === false) return;
      if (!ed.toolbar.querySelector('[data-cmd="' + cmd.name + '"]')) return;
      const node = typeof cmd.popover === 'function' ? cmd.popover(ed) : null;
      menus.push({ name: cmd.name, items: node ? node.querySelectorAll('button').length : 0 });
    });
    return { ribbon: ed.toolbar.classList.contains('aurora-ribbon'), tabs, menus,
      buttons: ed.toolbar.querySelectorAll('[data-cmd]').length };
  };

  const host6 = mount('<p>x</p>');
  const plainRibbonEd = await A.create(host6, { markup: 'plain', ribbon: true });
  const plainRibbon = barSnap(plainRibbonEd);
  plainRibbonEd.destroy(); host6.remove();

  const host7 = mount('<p>x</p>');
  const plainCustomEd = await A.create(host7, { markup: 'plain',
    ribbon: { tabs: [{ id: 'format', label: 'Format', members: ['bold', 'italic'] }] } });
  const plainCustomRibbon = barSnap(plainCustomEd);
  plainCustomEd.destroy(); host7.remove();

  const host8 = mount('<p>x</p>');
  const emailRibbonEd = await A.create(host8, { markup: 'email', ribbon: true });
  const emailRibbon = barSnap(emailRibbonEd);
  emailRibbonEd.destroy(); host8.remove();

  const host9 = mount('<p><strong>x</strong></p>');
  const menuEd = await A.create(host9, { toolbarMenus: true, toolbarStyle: 'text' });
  const menusHtml = barSnap(menuEd);
  menuEd.setMarkup('plain');
  const menusPlain = barSnap(menuEd);
  menuEd.setMarkup('html');
  const menusBack = Object.assign(barSnap(menuEd), {
    imageOnBar: !!menuEd.toolbar.querySelector('[data-cmd="image"]'),
    linkOnBar: !!menuEd.toolbar.querySelector('[data-cmd="link"]')
  });
  menuEd.destroy(); host9.remove();

  const host10 = mount('<p>x</p>');
  const emailMenusEd = await A.create(host10, { markup: 'email', toolbarMenus: true });
  const emailMenus = barSnap(emailMenusEd);
  emailMenusEd.destroy(); host10.remove();

  // A synthetic plugin, and a command added after init: only the one that opts in with plainSafe
  // survives plain text, and an explicit setFeature() can still turn a command back on.
  A.registerPlugin({
    name: 'markup-probe',
    init: function (ed) {
      ed.addCommand({ name: 'markupProbe', label: 'markupProbe', run: function () {} });
      ed.addCommand({ name: 'textProbe', label: 'textProbe', plainSafe: true, run: function () {} });
    }
  });
  const hostP1 = mount('<p>probe</p>');
  const probePlainEd = await A.create(hostP1, { markup: 'plain', plugins: ['markup-probe'] });
  const pluginPlain = {
    markup: has(probePlainEd, 'markupProbe'), markupCommand: probePlainEd.hasCommand('markupProbe'),
    text: has(probePlainEd, 'textProbe')
  };
  probePlainEd.addCommand({ name: 'lateProbe', label: 'lateProbe', run: function () {} });
  probePlainEd.addCommand({ name: 'lateText', label: 'lateText', plainSafe: true, run: function () {} });
  pluginPlain.late = has(probePlainEd, 'lateProbe');
  pluginPlain.lateText = has(probePlainEd, 'lateText');
  probePlainEd.setFeature('markupProbe', true);
  pluginPlain.opted = has(probePlainEd, 'markupProbe');
  probePlainEd.destroy(); hostP1.remove();

  const hostP2 = mount('<p>probe</p>');
  const probeHtmlEd = await A.create(hostP2, { plugins: ['markup-probe'] });
  const pluginHtml = { markup: has(probeHtmlEd, 'markupProbe'), text: has(probeHtmlEd, 'textProbe') };
  probeHtmlEd.destroy(); hostP2.remove();

  // The serialisers without an editor, for a document stored somewhere else.
  const editorsBefore = document.querySelectorAll('[data-aurora-instance]').length;
  const staticMarkup = {
    plain: A.formatMarkup('<p>One <strong>bold</strong></p><p></p><p>Two</p>', 'plain'),
    email: A.formatMarkup('<p>x</p><video src="v.mp4"></video>', 'email'),
    html: A.formatMarkup('<p onclick="alert(1)">safe</p>', 'html'),
    fallback: A.formatMarkup('<p>hi</p>', 'nonsense'),
    fallbackHtml: A.formatMarkup('<p>hi</p>', 'html'),
    empty: A.formatMarkup(null, 'email'),
    editorsBefore: editorsBefore,
    editorsAfter: document.querySelectorAll('[data-aurora-instance]').length
  };

  return { base: document.baseURI, modes: A.MARKUP_MODES, defaults: A.DEFAULT_OPTIONS.markup, plain, email, dflt, switched, fallback, toEmail, override, codePlain, codeEmail,
    guarded, guardApplied, noLoss, refused, accepted,
    cancelDraft, cancelAuto, allowedAuto, switchWarn, restoreRefused, restoreAccepted, restoreWarn,
    historyPlain, historyUndo, historyRedo, setLoss, insertLoss, dialogAsk, styled, saveFields,
    plainRibbon, plainCustomRibbon, emailRibbon, menusHtml, menusPlain, menusBack, emailMenus, pluginPlain, pluginHtml, staticMarkup };
});

check('the three profiles are exported', Array.isArray(r.modes) && r.modes.join(',') === 'html,plain,email', String(r.modes));
check('html is the default profile', r.defaults === 'html');
check('the default editor keeps rich markup and the formatting bar',
  r.dflt.mode === 'html' && r.dflt.bold && /<strong>/.test(r.dflt.html), r.dflt.html);

check('plain hides formatting, insert and code-view commands',
  !r.plain.bold && !r.plain.italic && !r.plain.table && !r.plain.link && !r.plain.image);
check('plain keeps save, undo and search', r.plain.save && r.plain.undo && r.plain.search);
check('plain turns off an extra command that inserts markup', !r.plain.emoji && !r.plain.emojiCommand);
check('plain hides every plugin command that did not opt in, even one added after init',
  !r.pluginPlain.markup && !r.pluginPlain.markupCommand && !r.pluginPlain.late
  && r.pluginPlain.text && r.pluginPlain.lateText,
  JSON.stringify(r.pluginPlain));
check('an explicit setFeature turns a plain-text command back on', r.pluginPlain.opted, JSON.stringify(r.pluginPlain));
check('the same plugin commands are all on in html mode', r.pluginHtml.markup && r.pluginHtml.text, JSON.stringify(r.pluginHtml));
check('plain writes text in paragraphs and nothing else',
  !/<strong|<em|<ul|<li|<img/i.test(r.plain.html) && /Bold and italic/.test(r.plain.html) && /One/.test(r.plain.html), r.plain.html);
check('plain asks for a text-only editing surface', r.plain.editable === 'plaintext-only' || r.plain.editable === 'true', r.plain.editable);
check('plain strips markup handed to setHTML',
  !/<b>|<strong>|<p><\/p>/.test(r.plain.afterSet) && /a b<\/p>/.test(r.plain.afterSet) && /c &amp; d/.test(r.plain.afterSet), r.plain.afterSet);
check('plain inserts pasted markup as text',
  !/<strong>/.test(r.plain.afterInsert) && /pasted markup/.test(r.plain.afterInsert), r.plain.afterInsert);
check('plain getText returns the words', /Bold and italic/.test(r.plain.text), r.plain.text);

check('email drops video and audio from the bar but keeps tables and images',
  !r.email.video && !r.email.audio && r.email.table && r.email.image && r.email.bold);
check('email output has no picture, video or iframe', !/<picture|<source|<video|<iframe/i.test(r.email.html), r.email.html);
const abs = (path) => new URL(path, r.base).href;
check('email turns a removed video into a link to its file',
  r.email.html.includes('<a href="' + abs('v.mp4') + '">' + abs('v.mp4') + '</a>'), r.email.html);
check('email links a video poster instead of dropping the clip, both addresses absolute',
  r.email.html.includes('<a href="' + abs('clip.mp4') + '"><img src="' + abs('poster.jpg') + '" alt="Launch clip"'),
  r.email.html);
check('email links audio and an embed by its own label or address',
  r.email.html.includes('<a href="' + abs('talk.mp3') + '">Interview</a>')
  && /<a href="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ">/.test(r.email.html), r.email.html);
check('a relative player address is absolute in the rewritten source too',
  r.codeEmail.source.includes('href="' + abs('v.mp4') + '"'), r.codeEmail.source);
check('a player with no address leaves no empty link behind',
  !/<a href=""/.test(r.email.html), r.email.html);
check('email output keeps the image and its width', /<img[^>]+a\.jpg|<img src="a\.jpg"/.test(r.email.html) && /width="200"/.test(r.email.html), r.email.html);
check('email output has no classes, ids or unsupported style properties',
  !/class=|id=/.test(r.email.html) && !/transform|display\s*:/i.test(r.email.html), r.email.html);
check('email keeps the inline styles a client understands and the table',
  /text-align: center/.test(r.email.html) && /background-color: #eee/.test(r.email.html) && /<table/.test(r.email.html), r.email.html);
check('email turns a figure caption into a styled paragraph', /<figcaption/.test(r.email.html) === false && /font-size: 13px/.test(r.email.html), r.email.html);

check('an unknown profile falls back to html', r.fallback.mode === 'html' && r.fallback.bold, JSON.stringify(r.fallback));
check('setMarkup rewrites the document in the new profile',
  r.switched.mode === 'plain' && !r.switched.bold && !/<strong>/.test(r.switched.html), JSON.stringify(r.switched));
check('setMarkup to email hides video again', r.toEmail.mode === 'email' && !r.toEmail.video);
check('an explicit feature flag wins over the profile', r.override.bold);
check('a guard that returns false cancels a switch that would discard formatting',
  r.guarded.mode === 'html' && /<strong/.test(r.guarded.html) && r.guarded.calls === 1
  && r.guarded.reported && r.guarded.reported.from === 'html' && r.guarded.reported.to === 'plain'
  && r.guarded.reported.formatting === 2 && r.guarded.reported.media === 2,
  JSON.stringify(r.guarded));
check('the switch goes ahead when the guard allows it',
  r.guardApplied.mode === 'plain' && !/<strong/.test(r.guardApplied.html) && r.guardApplied.calls === 2,
  JSON.stringify(r.guardApplied));
check('the guard is not called when nothing would be lost', r.noLoss.mode === 'email' && !r.noLoss.called, JSON.stringify(r.noLoss));
check('confirmMarkup asks and cancels on Cancel, then applies on OK',
  r.refused.mode === 'html' && r.accepted.mode === 'plain', JSON.stringify({ refused: r.refused, accepted: r.accepted }));
check('a cancelled switch does not let the draft write the flattened document',
  r.cancelDraft.mode === 'html' && r.cancelDraft.rich && r.cancelDraft.kept, JSON.stringify(r.cancelDraft));
check('a cancelled switch does not let autosave persist the flattened document',
  r.cancelAuto.mode === 'html' && r.cancelAuto.kept, JSON.stringify(r.cancelAuto));
check('an allowed switch is persisted by autosave and the report names it',
  r.allowedAuto.mode === 'plain' && r.allowedAuto.wrote && r.allowedAuto.flat && r.allowedAuto.reported,
  JSON.stringify(r.allowedAuto));
check('an unguarded lossy switch with drafts warns that the stored copy is converted',
  r.switchWarn.mode === 'plain' && r.switchWarn.warned && r.switchWarn.flatDraft, JSON.stringify(r.switchWarn));
check('restoring a richer draft in a plain editor asks, and Cancel keeps document and draft',
  r.restoreRefused.returned === false && /Current/.test(r.restoreRefused.html) && r.restoreRefused.stored,
  JSON.stringify(r.restoreRefused));
check('an accepted restore writes the flattened copy and the stored draft follows it',
  r.restoreAccepted.returned === true && !/<strong>/.test(r.restoreAccepted.html) && r.restoreAccepted.flattenedDraft,
  JSON.stringify(r.restoreAccepted));
check('without confirmMarkup a lossy draft restore warns instead of flattening silently',
  r.restoreWarn.returned === true && r.restoreWarn.warned && r.restoreWarn.flat, JSON.stringify(r.restoreWarn));
check('undo restores the profile with the content, and redo applies the switch again',
  r.historyUndo.mode === 'html' && /<strong/.test(r.historyUndo.html)
  && r.historyRedo.mode === 'plain' && !/<strong/.test(r.historyRedo.html), JSON.stringify({ plain: r.historyPlain, undo: r.historyUndo, redo: r.historyRedo }));
check('setHTML reports content the profile cannot keep',
  r.setLoss.events === 1 && r.setLoss.source === 'setHTML' && r.setLoss.formatting === 1 && r.setLoss.warned
  && !/<strong/.test(r.setLoss.html), JSON.stringify(r.setLoss));
check('insertHTML reports its own loss',
  r.insertLoss.events === 2 && r.insertLoss.source === 'insertHTML', JSON.stringify(r.insertLoss));
check('the editor dialog asks and requestMarkup applies the switch',
  r.dialogAsk.shown && r.dialogAsk.applied === true && r.dialogAsk.mode === 'plain' && !/<strong/.test(r.dialogAsk.html),
  JSON.stringify(r.dialogAsk));
check('a draft stores the profile it was written in', r.styled.draftMarkup === 'html', JSON.stringify(r.styled));
check('the email report counts styling the client would drop', r.styled.styling >= 1, JSON.stringify(r.styled));
check('an ajax save posts the markup field',
  r.saveFields && /Styled|Save/.test(r.saveFields.content || '') && r.saveFields.markup === 'html', JSON.stringify(r.saveFields));

check('a profile switch in source view rewrites the source itself',
  r.codePlain.mode === 'code' && !/<strong|<img/i.test(r.codePlain.source) && /typed in source/.test(r.codePlain.source),
  r.codePlain.source);
check('the code-view edit survives the switch into the rich editor',
  !/<strong>/.test(r.codePlain.wysiwyg) && /typed in source/.test(r.codePlain.wysiwyg)
  && !/original/.test(r.codePlain.wysiwyg), r.codePlain.wysiwyg);
check('the source-view switch applies the email profile too',
  r.codeEmail.mode === 'code' && !/<picture|<video/i.test(r.codeEmail.source) && /a\.jpg/.test(r.codeEmail.source),
  r.codeEmail.source);

check('plain keeps a ribbon only with tabs that still hold a command',
  r.plainRibbon.ribbon === true && r.plainRibbon.tabs.length > 0
  && r.plainRibbon.tabs.every((tab) => tab.commands > 0) && r.plainRibbon.buttons > 0,
  JSON.stringify(r.plainRibbon));
check('a ribbon whose tabs a profile emptied falls back to the flat bar',
  r.plainCustomRibbon.ribbon === false && r.plainCustomRibbon.tabs.length === 0 && r.plainCustomRibbon.buttons > 0,
  JSON.stringify(r.plainCustomRibbon));
check('email keeps a ribbon with at least one command in every tab',
  r.emailRibbon.ribbon === true && r.emailRibbon.tabs.length > 0
  && r.emailRibbon.tabs.every((tab) => tab.commands > 0), JSON.stringify(r.emailRibbon.tabs));
check('grouped menus render, and no rendered menu opens empty',
  r.menusHtml.menus.length > 0 && r.menusHtml.menus.every((menu) => menu.items > 0)
  && r.menusPlain.menus.every((menu) => menu.items > 0),
  JSON.stringify({ html: r.menusHtml.menus, plain: r.menusPlain.menus }));
check('a profile switch back restores the menus without leaking their members onto the bar',
  r.menusBack.menus.some((menu) => menu.name === 'insertMenu')
  && r.menusBack.menus.every((menu) => menu.items > 0)
  && !r.menusBack.imageOnBar && !r.menusBack.linkOnBar,
  JSON.stringify({ menus: r.menusBack.menus, image: r.menusBack.imageOnBar, link: r.menusBack.linkOnBar }));
check('email keeps its insert menu in the icon toolbar, where table and image live',
  r.emailMenus.menus.some((menu) => menu.name === 'insertMenu' && menu.items > 0)
  && r.emailMenus.menus.every((menu) => menu.items > 0),
  JSON.stringify(r.emailMenus.menus));
check('a menu with nothing left to run is not rendered',
  r.menusHtml.menus.some((menu) => menu.name === 'insertMenu')
  && !r.menusPlain.menus.some((menu) => menu.name === 'insertMenu')
  && r.menusPlain.menus.every((menu) => menu.items > 0),
  JSON.stringify(r.menusPlain.menus));

check('formatMarkup writes plain text without an editor',
  !/<strong|<p><\/p>/.test(r.staticMarkup.plain) && /One bold<\/p>/.test(r.staticMarkup.plain)
  && /Two/.test(r.staticMarkup.plain), r.staticMarkup.plain);
check('formatMarkup writes newsletter markup, links and all',
  !/<video/i.test(r.staticMarkup.email)
  && r.staticMarkup.email.includes('<a href="' + abs('v.mp4') + '">' + abs('v.mp4') + '</a>'),
  r.staticMarkup.email);
check('formatMarkup sanitises the rich profile and falls back for an unknown mode',
  !/onclick/.test(r.staticMarkup.html) && /safe/.test(r.staticMarkup.html)
  && !/onclick/.test(r.staticMarkup.fallback) && r.staticMarkup.fallback === r.staticMarkup.fallbackHtml
  && r.staticMarkup.empty === '', JSON.stringify(r.staticMarkup));
check('formatMarkup builds no editor',
  r.staticMarkup.editorsBefore === r.staticMarkup.editorsAfter, JSON.stringify(r.staticMarkup));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
if (failures) {
  console.log(`${failures} markup-profile check(s) failed`);
  process.exit(1);
}
console.log('markup profiles: html, plain and email behave as documented');
