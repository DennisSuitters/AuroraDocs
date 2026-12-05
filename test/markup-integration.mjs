// The markup profile follows the document in and out: a host's data-markup reopens it, render()
// can write a profile, a dropped selection goes through insertHTML(), a plugin can declare the
// profiles it supports, email output can be linted, Markdown export follows the profile, and a
// save names the profile in a header even when no second form field is configured.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const pageFile = path.join(ROOT, '_markup-integration-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>markup integration</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body>
<div id="reload" data-markup="email"><p class="saved">Saved</p></div>
<div id="explicit" data-markup="email"><p>Explicit</p></div>
<div id="render"></div>
<div id="dropEmail"></div>
<div id="dropPlain"></div>
<div id="pluginPlain"></div>
<div id="pluginEmail"></div>
<div id="mdEmail"></div>
<div id="mdPlain"></div>
<div id="saver"></div>
<div id="clip"></div>
<div id="clipEmail"></div>
<div id="clipSource"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/markdown-core/aurora-markdown-core.js"></script>
<script src="/plugins/markdown/aurora-markdown.js"></script>
</body></html>`);

const b = await launchBrowser();
const { page: p } = await freshPage(b, { width: 1100, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
try {
  await p.goto(BASE + '/_markup-integration-test.html', { waitUntil: 'load' });

  const out = await p.evaluate(async () => {
    const base = { iconPath: '/icons/', langPath: '/lang/' };
    const make = (sel, opts) => AuroraDocs.create(sel, Object.assign({}, base, opts || {}));
    const reload = await make('#reload');
    const explicit = await make('#explicit', { markup: 'plain' });
    AuroraDocs.render('#render', '<p class="x"><strong>Bold</strong> text</p>', { markup: 'plain' });
    const renderEl = document.querySelector('#render [data-aurora-render]');

    const email = await make('#dropEmail', { markup: 'email', initialContent: '<p>Start</p>' });
    const plain = await make('#dropPlain', { markup: 'plain', initialContent: 'Start' });
    const dropInto = async (ed, html) => {
      const dt = new DataTransfer();
      dt.setData('text/html', html);
      ed.editable.focus();
      const range = document.createRange();
      range.selectNodeContents(ed.editable);
      range.collapse(false);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      ed.editable.dispatchEvent(new DragEvent('drop', {
        bubbles: true, cancelable: true, dataTransfer: dt, clientX: 20, clientY: 20
      }));
      await new Promise((r) => setTimeout(r, 120));
    };
    await dropInto(email, '<p class="dropped"><strong>Dropped</strong> words</p>');
    await dropInto(plain, '<p class="dropped"><strong>Dropped</strong> words</p>');
    const emailDropHtml = email.getHTML();

    let ran = 0;
    const probePlugin = { name: 'profile-probe', profiles: ['email'], init: function () { ran++; return {}; } };
    const plainPlugin = await make('#pluginPlain', { markup: 'plain', plugins: [probePlugin] });
    const emailPlugin = await make('#pluginEmail', { markup: 'email', plugins: [probePlugin] });

    const mdEmail = await make('#mdEmail', { markup: 'email', plugins: ['markdown'],
      initialContent: '<p class="lead"><strong>Bold</strong> <a href="/local">link</a></p>' });
    const mdPlain = await make('#mdPlain', { markup: 'plain', plugins: ['markdown'],
      initialContent: '<p><strong>Bold</strong> text</p>' });

    const clip = await make('#clip');
    let clipEvent = null;
    clip.on('markupclipboard', function (e) { clipEvent = e; });
    email.setHTML('<p><strong>Copied</strong> words</p>');
    const copyRange = document.createRange();
    copyRange.selectNodeContents(email.editable);
    const copySel = window.getSelection();
    copySel.removeAllRanges();
    copySel.addRange(copyRange);
    const dt = new DataTransfer();
    email._onCopy({ clipboardData: dt, preventDefault: function () {} });
    clip.editable.focus();
    const pasteRange = document.createRange();
    pasteRange.selectNodeContents(clip.editable);
    pasteRange.collapse(false);
    copySel.removeAllRanges();
    copySel.addRange(pasteRange);
    clip._onPaste({ clipboardData: dt, preventDefault: function () {} });
    await new Promise((r) => setTimeout(r, 80));

    const clipEmail = await make('#clipEmail', { markup: 'email' });
    const clipSource = await make('#clipSource', { markup: 'html', initialContent: '<p class="lead" style="position:absolute"><strong>Converted</strong> words</p>' });
    let conversion = null;
    clipEmail.on('markupclipboard', function (e) { conversion = e; });
    const sourceRange = document.createRange();
    sourceRange.selectNodeContents(clipSource.editable);
    copySel.removeAllRanges();
    copySel.addRange(sourceRange);
    const conversionClip = new DataTransfer();
    clipSource._onCopy({ clipboardData: conversionClip, preventDefault: function () {} });
    clipEmail.editable.focus();
    const emailRange = document.createRange();
    emailRange.selectNodeContents(clipEmail.editable);
    emailRange.collapse(false);
    copySel.removeAllRanges();
    copySel.addRange(emailRange);
    clipEmail._onPaste({ clipboardData: conversionClip, preventDefault: function () {} });
    await new Promise((r) => setTimeout(r, 80));

    const emailForm = AuroraDocs.formatMarkup('<form action="/contact"><label>Email</label><input name="email" type="email"></form>', 'email');
    const lint = AuroraDocs.lintEmailMarkup('<p class="x" data-note="1">Hi</p><a href="/rel">x</a><a href="tel:+15550100">Call</a><video src="/v.mp4"></video>');
    const lintClean = AuroraDocs.lintEmailMarkup(AuroraDocs.formatMarkup('<p class="x"><strong>Hi</strong></p>', 'email'));

    let captured = null;
    const realFetch = window.fetch;
    window.fetch = function (url, init) {
      captured = { url: String(url), headers: Object.assign({}, init && init.headers), fields: {} };
      if (init && init.body && typeof init.body.forEach === 'function') {
        init.body.forEach((value, key) => { captured.fields[key] = value; });
      }
      return Promise.resolve(new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    };
    const saver = await make('#saver', { save: { url: '/capture' } });
    saver.setHTML('<p>Save me</p>');
    await saver.save();
    window.fetch = realFetch;

    return {
      reload: { markup: reload.markup, html: reload.getHTML() },
      explicit: explicit.markup,
      render: { markup: renderEl && renderEl.getAttribute('data-markup'), html: renderEl && renderEl.innerHTML },
      emailDrop: emailDropHtml,
      plainDrop: plain.getHTML(),
      plugin: { ran, plainSkipped: Object.keys(plainPlugin._pluginSkipped), emailLoaded: !!emailPlugin.plugins['profile-probe'], status: plainPlugin.pluginStatus(), attr: plainPlugin.root.getAttribute('data-plugin-skipped'), badge: plainPlugin.profileBtn && plainPlugin.profileBtn.textContent, badgeTitle: plainPlugin.profileBtn && plainPlugin.profileBtn.title, info: plainPlugin.profileInfo() },
      clipboard: { html: clip.getHTML(), wrapper: dt.getData('text/html'), event: clipEvent, conversion: conversion, converted: clipEmail.getHTML() },
      markdownEmail: mdEmail.getPlugin('markdown').toMarkdown(),
      markdownPlain: mdPlain.getPlugin('markdown').toMarkdown(),
      emailForm,
      lint: lint.map((i) => i.code).sort(),
      lintClean,
      save: captured
    };
  });

  check('a saved data-markup reopens the editor in that profile', out.reload.markup === 'email', out.reload.markup);
  check('the saved email document loses its classes on reload', out.reload.html === '<p>Saved</p>', out.reload.html);
  check('an explicit markup option still wins over data-markup', out.explicit === 'plain', out.explicit);
  check('render() writes the requested plain profile', out.render.markup === 'plain' && out.render.html === '<p>Bold text</p>',
    JSON.stringify(out.render));

  check('a dropped selection goes through the email profile', /Dropped/.test(out.emailDrop) && /words/.test(out.emailDrop) && !/class=/.test(out.emailDrop),
    out.emailDrop);
  check('email keeps semantic emphasis but removes the dropped class', /<strong>Dropped<\/strong>/.test(out.emailDrop), out.emailDrop);
  check('a dropped selection goes through the plain profile', /Dropped words/.test(out.plainDrop) && !/<strong|class=/.test(out.plainDrop),
    out.plainDrop);

  check('a plugin that only supports email is not initialised in plain', out.plugin.ran === 1 && out.plugin.plainSkipped.includes('profile-probe'),
    JSON.stringify(out.plugin));
  check('the same plugin is initialised in email', out.plugin.emailLoaded === true, JSON.stringify(out.plugin));
  check('the skipped plugin is visible on the root and in pluginStatus()', out.plugin.attr === 'profile-probe'
    && out.plugin.status.skipped['profile-probe'].join(',') === 'email', JSON.stringify(out.plugin));
  check('the profile badge and profileInfo() explain the skipped plugin',
    /Plain text/.test(out.plugin.badge) && /· 1$/.test(out.plugin.badge)
      && /profile/i.test(out.plugin.badgeTitle) && /skipped/i.test(out.plugin.badgeTitle)
      && out.plugin.info.markup === 'plain' && out.plugin.info.linkTypes.length === 0
      && out.plugin.info.skippedPlugins['profile-probe'].join(',') === 'email',
    JSON.stringify({ badge: out.plugin.badge, title: out.plugin.badgeTitle, info: out.plugin.info }));

  check('a copy carries its source profile', /data-aurora-markup="email"/.test(out.clipboard.wrapper), out.clipboard.wrapper);
  check('a cross-profile paste is reported and converted', out.clipboard.event && out.clipboard.event.from === 'email'
    && /Copied/.test(out.clipboard.html) && !/data-aurora-markup|class=/.test(out.clipboard.html), JSON.stringify(out.clipboard));
  check('the paste report carries the conversion counts', out.clipboard.conversion
    && out.clipboard.conversion.from === 'html' && out.clipboard.conversion.to === 'email'
    && out.clipboard.conversion.change && out.clipboard.conversion.change.attributes > 0
    && !/class=|position:\s*absolute/.test(out.clipboard.converted), JSON.stringify(out.clipboard));

  check('email output strips forms and their controls', !/<form|<input|action=/i.test(out.emailForm) && /Email/.test(out.emailForm), out.emailForm);
  check('lintEmailMarkup reports classes, data attributes, media, relative links and unsupported link types',
    ['class', 'data-attribute', 'media', 'relative-href', 'link-type'].every((code) => out.lint.includes(code)), JSON.stringify(out.lint));
  check('formatted email output has no lint issues', out.lintClean.length === 0, JSON.stringify(out.lintClean));

  check('Markdown export follows the email profile', /Bold/.test(out.markdownEmail) && /link/.test(out.markdownEmail),
    out.markdownEmail);
  check('Markdown export follows the plain profile', /Bold text/.test(out.markdownPlain) && !/\*\*/.test(out.markdownPlain),
    out.markdownPlain);

  check('save() always sends the profile header', out.save && out.save.headers['X-Aurora-Markup'] === 'html',
    JSON.stringify(out.save && out.save.headers));
  check('save() names the markup metadata version', out.save && out.save.headers['X-Aurora-Markup-Version'] === '1',
    JSON.stringify(out.save && out.save.headers));
  check('save() still posts the content and id fields', out.save && /Save me/.test(out.save.fields.content) && !!out.save.fields.id,
    JSON.stringify(out.save && out.save.fields));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(`${ok}/${total} markup integration checks pass`);
if (ok !== total) process.exitCode = 1;
