// Shared lazy-chunk loader: one core helper loads both the forms builder and the email export
// dialog, removes a failed script tag so a later attempt retries, resolves beside the plugin from
// an ES module twin through import.meta.url, and stays cached by the offline worker.
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launchBrowser, createChecker } from './lib/browser.mjs';

const BASE_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { check, finish } = createChecker();
const core = fs.readFileSync(path.join(BASE_DIR, 'js/aurora-extras.js'), 'utf8');
const forms = fs.readFileSync(path.join(BASE_DIR, 'plugins/forms/aurora-forms.js'), 'utf8');
const templates = fs.readFileSync(path.join(BASE_DIR, 'plugins/templates/aurora-templates.js'), 'utf8');
/* ---------- source checks ---------- */
check('the core exports one shared lazy-chunk loader and both lazy plugins use it',
  /AuroraDocs\.loadChunk\s*=\s*loadChunk\s*;/.test(core)
    && /AuroraDocs\.loadChunk\(/.test(forms) && /AuroraDocs\.loadChunk\(/.test(templates)
    && !/document\.createElement\('script'\)/.test(forms)
    && !/document\.createElement\('script'\)/.test(templates));

/* ---------- browser pages ---------- */
const probeFile = path.join(BASE_DIR, '_chunks-test.html');
const coreScripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>lazy chunks</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="tpl-host"></div><div id="esm-host"></div>' +
  coreScripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/templates/aurora-templates.js"></script>' +
  '<script>window.ed = null;' +
  'AuroraDocs.create("#tpl-host", { id: "chunks-classic", plugins: ["templates"],' +
  ' initialContent: "<div class=\\"ad-email\\"><p>Hello</p></div>" }).then(function (ed) {' +
  '  window.ed = ed; return true; });</script>' +
  '<script src="/plugins/forms-runtime/aurora-forms-runtime.js"></script>' +
  '<script type="module">' +
  'import AuroraDocs from "/dist/auroradocs.esm.js";' +
  'import "/plugins/forms/aurora-forms.esm.js";' +
  'import "/plugins/templates/aurora-templates.esm.js";' +
  'window.esmReady = AuroraDocs.create("#esm-host", { id: "chunks-esm",' +
  '  plugins: ["forms", "templates"], initialContent: "<div class=\\"ad-email\\"><p>Mail</p></div><p>Tail</p>" })' +
  '  .then(function (ed) { window.esmEd = ed; return true; });' +
  '</script></body></html>');

const server = await startServer();
const browser = await launchBrowser();
try {
  // Templates email chunk: fail once, then retry from the same command.
  const classic = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const classicErrors = [];
  classic.on('pageerror', (e) => classicErrors.push(e.message));
  let emailFailures = 1;
  await classic.route('**/templates-email*', (route) => {
    if (emailFailures > 0) { emailFailures -= 1; return route.abort(); }
    return route.continue();
  });
  await classic.goto(server.base + '/_chunks-test.html', { waitUntil: 'load' });
  await classic.waitForFunction(() => window.ed && window.ed.getPlugin('templates'), null, { timeout: 15000 });
  const failed = await classic.evaluate(async () => {
    window.ed.exec('templatesEmailExport');
    await new Promise((r) => setTimeout(r, 120));
    return {
      dialog: !!document.querySelector('.aurora-dialog[data-modal="templates-email"]'),
      global: !!window.AuroraTemplatesEmail,
      scripts: document.querySelectorAll('script[src*="templates-email"]').length
    };
  });
  check('a failed email chunk request removes its script tag and opens no dialog',
    !failed.dialog && !failed.global && failed.scripts === 0, JSON.stringify(failed));
  const retried = await classic.evaluate(async () => {
    window.ed.exec('templatesEmailExport');
    await new Promise((r) => setTimeout(r, 200));
    return {
      dialog: !!document.querySelector('.aurora-dialog[data-modal="templates-email"] .aurora-tpl-email-options'),
      global: !!window.AuroraTemplatesEmail,
      scripts: document.querySelectorAll('script[src*="templates-email"]').length
    };
  });
  check('retrying after a failed email chunk request loads the chunk and opens the dialog',
    retried.dialog && retried.global && retried.scripts === 1, JSON.stringify(retried));
  check('no page errors on the classic chunk page', classicErrors.length === 0,
    classicErrors.slice(0, 3).join(' | '));
  await classic.close();

  // ES module twins: document.currentScript is null, so the chunk URL comes from import.meta.url.
  const esm = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const esmErrors = [];
  esm.on('pageerror', (e) => esmErrors.push(e.message));
  await esm.goto(server.base + '/_chunks-test.html', { waitUntil: 'load' });
  await esm.waitForFunction(() => window.esmEd && window.esmEd.getPlugin('forms'), null, { timeout: 15000 });
  const esmResult = await esm.evaluate(async () => {
    const ed = window.esmEd;
    const formsPlugin = ed.getPlugin('forms');
    const opened = await formsPlugin.openBuilder();
    await new Promise((r) => setTimeout(r, 180));
    const builder = document.querySelector('.aurora-dialog[data-modal="forms"] .ad-form-builder');
    const builderSrc = [...document.querySelectorAll('script[src]')]
      .map((s) => s.getAttribute('src')).filter((s) => /forms-builder/.test(s));
    ed.closeModals();
    await new Promise((r) => setTimeout(r, 100));
    ed.exec('templatesEmailExport');
    await new Promise((r) => setTimeout(r, 250));
    const email = document.querySelector('.aurora-dialog[data-modal="templates-email"] .aurora-tpl-email-options');
    const emailSrc = [...document.querySelectorAll('script[src]')]
      .map((s) => s.getAttribute('src')).filter((s) => /templates-email/.test(s));
    return { opened, builder: !!builder, builderSrc, email: !!email, emailSrc };
  });
  check('an ES module twin loads both chunks beside the module URL',
    esmResult.opened === true && esmResult.builder && esmResult.email
      && esmResult.builderSrc.length === 1 && esmResult.emailSrc.length === 1
      && /\/plugins\/forms\/forms-builder\.js\?v=/.test(esmResult.builderSrc[0])
      && /\/plugins\/templates\/templates-email\.js\?v=/.test(esmResult.emailSrc[0]),
    JSON.stringify(esmResult));
  check('no page errors on the ES module chunk page', esmErrors.length === 0,
    esmErrors.slice(0, 3).join(' | '));
  await esm.close();
} finally {
  await browser.close();
  await server.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* already gone */ }
}

process.exit(finish('lazy chunk checks') ? 0 : 1);
