// Toast notifications (options.toasts): notify() messages appear as corner cards in the Toastr
// style when the option is on, and the status bar keeps them when it is off. The cards come from the
// standalone project in the sibling AuroraToasts folder, which also works on a page with no editor. Checks
// cover the four corners and their shared stacks, the smallest shared cap, theme and direction
// repaint, timeouts and the countdown line, hover, focus and hidden-tab pauses, touch, the close,
// action and closeToast paths, repeat counts, the polite status and assertive alert regions, theme
// contrast, live configure(), focus return, hold/resume, containers and shadow hosts, per-kind
// timeouts, shared hubs, history, late promises, mixed announcements, forced colours, reduced motion,
// rotation, Toastr callbacks through every entry, the minified files, axe and the standalone API.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { toastPath } from '../scripts/toasts-project.mjs';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const require = createRequire(import.meta.url);
const standaloneApi = require(toastPath('auroratoasts.js'));
const facadeApi = require(toastPath('aurora-toastr.js'));
const minApi = require(toastPath('dist', 'auroratoasts.min.js'));
const minFacade = require(toastPath('dist', 'aurora-toastr.min.js'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const probeFile = path.join(ROOT, '_toasts-test.html');
const standaloneFile = path.join(ROOT, '_toasts-standalone-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>toasts</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="plain"><p>Plain</p></div><div id="one"><p>One</p></div><div id="two"><p>Two</p></div>' +
  '<script src="/AuroraToasts/dist/auroratoasts.min.js"></script>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script>AuroraDocs.create(document.getElementById("plain"), { plugins: [] })' +
  '.then(function (ed) { window.plain = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("one"), { plugins: [], toasts: { max: 2, timeOut: 0 } })' +
  '.then(function (ed) { window.one = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("two"), { plugins: [], toasts: { position: "bottom-right", timeOut: 300 } })' +
  '.then(function (ed) { window.two = ed; });</script>' +
  '</body></html>');
fs.writeFileSync(standaloneFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>standalone toasts</title><link rel="stylesheet" href="/AuroraToasts/auroratoasts.css">' +
  '</head><body><script src="/AuroraToasts/auroratoasts.js"></script>' +
  '<script src="/AuroraToasts/aurora-toastr.js"></script></body></html>');

check('the standalone toast project exposes its API in CommonJS',
  !!standaloneApi && typeof standaloneApi.create === 'function' && typeof standaloneApi.hub === 'function' &&
  typeof standaloneApi.toast === 'function' &&
  standaloneApi.sides.join('|') === 'top-right|bottom-right|top-left|bottom-left' &&
  typeof standaloneApi.version === 'string', JSON.stringify(Object.keys(standaloneApi || {})));
check('the Toastr facade exposes the common calls',
  !!facadeApi && typeof facadeApi.success === 'function' && typeof facadeApi.info === 'function' &&
  typeof facadeApi.warning === 'function' && typeof facadeApi.error === 'function' &&
  typeof facadeApi.clear === 'function' && facadeApi.options &&
  facadeApi.options.positionClass === 'toast-top-right',
  JSON.stringify(facadeApi && Object.keys(facadeApi)));
const esmFacade = (await import(pathToFileURL(toastPath('aurora-toastr.mjs')).href)).default;
check('the Toastr facade has an ES module entry',
  !!esmFacade && typeof esmFacade.success === 'function' && typeof esmFacade.warning === 'function' &&
  typeof esmFacade.info === 'function' && typeof esmFacade.error === 'function' &&
  !!esmFacade.options && esmFacade.options.positionClass === 'toast-top-right',
  JSON.stringify(esmFacade && Object.keys(esmFacade)));
const minMapPath = toastPath('dist', 'auroratoasts.min.js.map');
const minCssPath = toastPath('dist', 'auroratoasts.min.css');
let minMap = null;
try { minMap = JSON.parse(fs.readFileSync(minMapPath, 'utf8')); } catch (e) { minMap = null; }
check('the standalone project ships minified files, a source map and the minified Toastr facade',
  !!minApi && typeof minApi.create === 'function' && typeof minApi.version === 'string' &&
  !!minFacade && typeof minFacade.success === 'function' &&
  fs.existsSync(minCssPath) && /\.aurora-toast/.test(fs.readFileSync(minCssPath, 'utf8')) &&
  !!minMap && minMap.version === 3 && minMap.sources && minMap.sources.length === 1 &&
    /(?:^|\/)auroratoasts\.js$/.test(minMap.sources[0]),
  JSON.stringify({ minApi: !!minApi, minFacade: !!minFacade, map: minMap && minMap.sources }));
const toastCss = fs.readFileSync(toastPath('auroratoasts.css'), 'utf8');
check('the toast stylesheet keeps all four safe-area insets',
  ['top', 'right', 'bottom', 'left'].every((edge) => toastCss.includes('env(safe-area-inset-' + edge + ')')));

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_toasts-test.html', { waitUntil: 'load' });
  // The container ids are also window names until the create() calls resolve, so wait for the
  // editor's own method, not only for the global.
  await p.waitForFunction(() => window.plain && window.plain.notify && window.one && window.one.notify &&
    window.two && window.two.notify, null, { timeout: 10000 });

  // Both live regions are created with the editor, so they are there before the first card.
  const live = await p.evaluate(() => {
    const nodes = [...document.querySelectorAll('.aurora-toasts-live')];
    const status = nodes.find((n) => n.getAttribute('role') === 'status');
    const alert = nodes.find((n) => n.getAttribute('role') === 'alert');
    const cs = status && getComputedStyle(status);
    return {
      count: nodes.length,
      role: status && status.getAttribute('role'),
      polite: status && status.getAttribute('aria-live'),
      alertRole: alert && alert.getAttribute('role'),
      alertLive: alert && alert.getAttribute('aria-live'),
      text: status && status.textContent,
      alertText: alert && alert.textContent,
      cards: document.querySelectorAll('.aurora-toast').length,
      size: cs && cs.width, display: cs && cs.display, clip: cs && cs.clipPath, overflow: cs && cs.overflow
    };
  });
  check('a polite status region and an assertive alert region are on the page before any card',
    live.count === 2 && live.cards === 0 && live.role === 'status' && live.polite === 'polite' &&
    live.alertRole === 'alert' && live.alertLive === 'assertive' && live.text === '' && live.alertText === '',
    JSON.stringify(live));
  check('the live regions are visually hidden but still rendered',
    live.size === '1px' && live.display !== 'none' && live.clip === 'inset(50%)' && live.overflow === 'hidden',
    JSON.stringify(live));

  // Default: the status bar keeps the message and no card is made.
  const off = await p.evaluate(async () => {
    window.plain.notify('Plain message', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    return {
      cards: document.querySelectorAll('.aurora-toast').length,
      status: window.plain.statusLeft.textContent,
      hosts: document.querySelectorAll('.aurora-toasts').length
    };
  });
  check('without the option the status bar keeps the message and no card appears',
    off.cards === 0 && off.status === 'Plain message' && off.hosts === 0, JSON.stringify(off));

  // With the option: one card in the corner, with the Toastr parts.
  const on = await p.evaluate(async () => {
    window.one.notify('Draft saved', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    const card = document.querySelector('.aurora-toast');
    const close = card && card.querySelector('.aurora-toast-close');
    return {
      count: document.querySelectorAll('.aurora-toast').length,
      success: !!card && card.classList.contains('aurora-toast-success'),
      text: card && card.querySelector('.aurora-toast-text').textContent,
      role: card && card.getAttribute('role'),
      icon: card && card.querySelector('.aurora-toast-icon') ? 1 : 0,
      closeLabel: close && close.getAttribute('aria-label'),
      closeText: close && close.textContent,
      status: window.one.statusLeft.textContent,
      fixed: card && getComputedStyle(document.querySelector('.aurora-toasts')).position,
      top: card && Math.round(card.getBoundingClientRect().top)
    };
  });
  check('a success message is one card with an icon, the text and a close button',
    on.count === 1 && on.success && on.text === 'Draft saved' && on.icon === 1 &&
    on.closeLabel === 'Close' && on.closeText === '×', JSON.stringify(on));
  check('the card is a plain box pinned to the top of the window',
    on.role === null && on.fixed === 'fixed' && on.top !== null && on.top < 60, JSON.stringify(on));
  check('the status bar stays out of it while the card shows', on.status === '', JSON.stringify(on));

  // The message lands in the region, a moment after the card is drawn.
  const spoken = await p.evaluate(() => {
    const l = [...document.querySelectorAll('.aurora-toasts-live')]
      .find((n) => n.getAttribute('role') === 'status');
    const t0 = Date.now();
    return new Promise((res) => (function poll() {
      if (l.textContent === 'Draft saved' || Date.now() - t0 > 800) return res(l.textContent);
      setTimeout(poll, 20);
    })());
  });
  check('the message is announced from the live region', spoken === 'Draft saved', JSON.stringify(spoken));

  // Two messages at once are two lines in the region, so neither one is lost.
  const burst = await p.evaluate(async () => {
    window.one.notify('First of two', 'info');
    window.one.notify('Second of two', 'warning');
    await new Promise((r) => setTimeout(r, 200));
    const l = [...document.querySelectorAll('.aurora-toasts-live')]
      .find((n) => n.getAttribute('role') === 'status');
    return { lines: [...l.children].map((n) => n.textContent), atomic: l.getAttribute('aria-atomic') };
  });
  check('two messages in the same moment are two lines in the region',
    burst.lines.slice(-2).join('|') === 'First of two|Second of two' && burst.atomic === null, JSON.stringify(burst));

  // An error is announced as an alert, and the types have their own colour.
  const err = await p.evaluate(async () => {
    window.one.notify('Save failed', 'error');
    await new Promise((r) => setTimeout(r, 120));
    const card = document.querySelector('.aurora-toast-error');
    const regions = [...document.querySelectorAll('.aurora-toasts-live')];
    const lines = (role) => [...regions.find((n) => n.getAttribute('role') === role).children]
      .map((n) => n.textContent);
    return {
      count: document.querySelectorAll('.aurora-toast').length,
      alert: card ? card.getAttribute('role') : 'missing',
      bg: card && getComputedStyle(card).backgroundColor,
      alertLines: lines('alert'), statusLines: lines('status')
    };
  });
  check('an error is a card in the error colour, spoken once through the alert region',
    err.count === 2 && err.alert === null && err.bg === 'rgb(163, 42, 36)' &&
    err.alertLines.join('|') === 'Save failed' && err.statusLines.indexOf('Save failed') < 0,
    JSON.stringify(err));

  const mixed = await p.evaluate(async () => {
    window.one.notify('Mixed normal one', 'info');
    window.one.notify('Mixed error', 'error');
    window.one.notify('Mixed normal two', 'warning');
    await new Promise((r) => setTimeout(r, 220));
    const region = (role) => [...document.querySelectorAll('.aurora-toasts-live')]
      .find((n) => n.getAttribute('role') === role);
    const lines = (role) => [...region(role).children].map((n) => n.textContent);
    return { status: lines('status'), alert: lines('alert') };
  });
  check('mixed normal and error announcements keep their own region and order',
    mixed.status.slice(-2).join('|') === 'Mixed normal one|Mixed normal two' &&
    mixed.alert.slice(-2).join('|') === 'Save failed|Mixed error' &&
    mixed.status.indexOf('Mixed error') < 0 && mixed.alert.indexOf('Mixed normal one') < 0,
    JSON.stringify(mixed));

  // max: 2 keeps the newest two.
  const cap = await p.evaluate(async () => {
    for (let i = 0; i < 4; i++) window.one.notify('Message ' + i, 'info');
    await new Promise((r) => setTimeout(r, 60));
    return {
      count: document.querySelectorAll('.aurora-toast').length,
      texts: [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent)
    };
  });
  check('the stack keeps at most the option\'s max, dropping the oldest card',
    cap.count === 2 && cap.texts.join('|') === 'Message 2|Message 3', JSON.stringify(cap));

  // The close button removes the card on its own, before any timeout.
  const closed = await p.evaluate(async () => {
    const card = document.querySelector('.aurora-toast');
    card.querySelector('.aurora-toast-close').click();
    await new Promise((r) => setTimeout(r, 300));
    return { count: document.querySelectorAll('.aurora-toast').length };
  });
  check('the close button removes its card', closed.count === 1, JSON.stringify(closed));

  // A message is text, never markup.
  const markup = await p.evaluate(async () => {
    window.one.notify('<b>not bold</b>', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const card = [...document.querySelectorAll('.aurora-toast')].pop();
    return { text: card.querySelector('.aurora-toast-text').textContent, tags: card.querySelectorAll('b').length };
  });
  check('a message is inserted as text, not HTML', markup.tags === 0 && markup.text === '<b>not bold</b>',
    JSON.stringify(markup));

  // Another editor in the other corner gets a stack of its own: the cards that were already in the
  // top corner stay there, and only the new corner takes the new card. timeOut: 300 then takes that
  // card away without touching the other corner.
  const split = await p.evaluate(async () => {
    const textsIn = (host) => host ? [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent) : null;
    const stackOf = (bottom) => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => h.classList.contains('aurora-toasts-bottom') === bottom) || null;
    const topBefore = textsIn(stackOf(false));
    window.two.notify('Other editor', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    const top = stackOf(false), bottom = stackOf(true);
    return {
      hosts: document.querySelectorAll('.aurora-toasts').length,
      topBefore, top: textsIn(top), bottom: textsIn(bottom),
      bottomBox: bottom ? bottom.getBoundingClientRect() : null
    };
  });
  check('a second editor in the other corner keeps its own stack, and the top cards do not move',
    split.hosts === 2 && split.topBefore && split.topBefore.join('|') === 'Message 3|<b>not bold</b>' &&
    split.top && split.top.join('|') === split.topBefore.join('|') && split.bottom &&
    split.bottom.join('|') === 'Other editor' && !!split.bottomBox && split.bottomBox.top > 100,
    JSON.stringify(split));
  await p.waitForTimeout(600);
  const timed = await p.evaluate(() => ({
    texts: [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent),
    hosts: document.querySelectorAll('.aurora-toasts').length
  }));
  check('a card goes away after its timeout, and its empty corner leaves with it',
    timed.texts.indexOf('Other editor') < 0 && timed.hosts === 1 &&
    timed.texts.join('|') === 'Message 3|<b>not bold</b>', JSON.stringify(timed));

  // Nothing is left behind by a destroyed editor.
  const gone = await p.evaluate(async () => {
    window.one.notify('One more', 'info');
    window.plain.destroy();
    window.one.destroy();
    window.two.destroy();
    await new Promise((r) => setTimeout(r, 60));
    window.one.notify('After destroy', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    return {
      cards: document.querySelectorAll('.aurora-toast').length,
      hosts: document.querySelectorAll('.aurora-toasts').length,
      status: window.one.statusLeft.textContent
    };
  });
  check('destroy() takes the stack off the page, and a later message draws nothing',
    gone.cards === 0 && gone.hosts === 0 && gone.status === '', JSON.stringify(gone));
  const still = await p.evaluate(() => ({
    regions: document.querySelectorAll('.aurora-toasts-live').length,
    text: document.querySelector('.aurora-toasts-live') && document.querySelector('.aurora-toasts-live').textContent
  }));
  check('the last editor with toasts takes the live regions away', still.regions === 0 && !still.text,
    JSON.stringify(still));

  // The four corners: the two on the left keep their cards at the left edge, and a new editor puts
  // the live region back.
  const corners = await p.evaluate(async () => {
    const out = {};
    for (const position of ['top-left', 'bottom-left']) {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, { plugins: [], toasts: { position, timeOut: 0 } });
      ed.notify('Left corner', 'info');
      await new Promise((r) => setTimeout(r, 80));
      const card = [...document.querySelectorAll('.aurora-toast')].pop();
      const sr = card.parentNode.getBoundingClientRect();
      out[position] = {
        leftGap: Math.round(sr.left), rightGap: Math.round(window.innerWidth - sr.right),
        topGap: Math.round(sr.top), bottomGap: Math.round(window.innerHeight - sr.bottom)
      };
      out.regions = document.querySelectorAll('.aurora-toasts-live').length;
      ed.destroy();
      host.parentNode.removeChild(host);
    }
    return out;
  });
  const low = corners['bottom-left'];
  const high = corners['top-left'];
  check('the left corners keep their cards at the left edge, high or low as asked',
    high.leftGap >= 10 && high.leftGap <= 14 && high.rightGap > 100 &&
    high.topGap >= 10 && high.topGap <= 14 &&
    low.leftGap >= 10 && low.leftGap <= 14 && low.rightGap > 100 &&
    low.bottomGap >= 10 && low.bottomGap <= 14 && corners.regions === 2, JSON.stringify(corners));

  // Two editors in the same corner, one light and one high contrast, with a shared limit of two.
  // Each card keeps its own theme, and the editor that holds the most cards loses its oldest, so
  // each editor keeps one card rather than the last sender taking the corner.
  const shared = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const light = await AuroraDocs.create(aHost, { plugins: [], theme: 'light', toasts: { max: 2, timeOut: 0 } });
    const hc = await AuroraDocs.create(bHost, { plugins: [], theme: 'hc', toasts: { max: 2, timeOut: 0 } });
    const stack = () => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => !h.classList.contains('aurora-toasts-bottom'));
    light.notify('Light one', 'error');
    light.notify('Light two', 'error');
    hc.notify('Contrast one', 'error');
    hc.notify('Contrast two', 'error');
    await new Promise((r) => setTimeout(r, 100));
    const cards = [...stack().children].map((c) => ({
      text: c.querySelector('.aurora-toast-text').textContent,
      theme: (c.className.match(/aurora-theme-\w+/) || [''])[0],
      radius: getComputedStyle(c).borderRadius,
      fill: getComputedStyle(c).backgroundColor
    }));
    const out = { cards, regions: document.querySelectorAll('.aurora-toasts-live').length };
    light.destroy();
    hc.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    return out;
  });
  const lightCard = shared.cards.find((c) => c.text === 'Light two');
  const hcCard = shared.cards.find((c) => c.text === 'Contrast two');
  check('a shared corner keeps one card per editor, and each card keeps its editor\'s theme',
    shared.cards.length === 2 && shared.cards.map((c) => c.text).join('|') === 'Light two|Contrast two' &&
    shared.regions === 2 &&
    !!lightCard && lightCard.theme === 'aurora-theme-light' && lightCard.radius === '6px' &&
    lightCard.fill === 'rgb(163, 42, 36)' &&
    !!hcCard && hcCard.theme === 'aurora-theme-hc' && hcCard.radius === '0px' &&
    hcCard.fill === 'rgb(127, 29, 29)', JSON.stringify(shared));

  // A card in a hidden tab waits: its countdown stops and starts again with the page.
  const hidden = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 200 } });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    ed.notify('Waits in the background', 'info');
    await new Promise((r) => setTimeout(r, 500));
    const whileHidden = document.querySelectorAll('.aurora-toast').length;
    const hiddenProgress = document.querySelector('.aurora-toast-progress');
    const hiddenPaused = !!hiddenProgress &&
      getComputedStyle(hiddenProgress).animationPlayState === 'paused' &&
      document.querySelector('.aurora-toast').classList.contains('aurora-toast-paused');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 500));
    const afterShow = document.querySelectorAll('.aurora-toast').length;
    delete document.hidden;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { whileHidden, hiddenPaused, afterShow };
  });
  check('a card in a hidden tab waits, then counts down when the page is shown',
    hidden.whileHidden === 1 && hidden.hiddenPaused && hidden.afterShow === 0, JSON.stringify(hidden));

  // A short screen gives each corner half the page and scrolls its own cards, so two full corners
  // do not meet in the middle.
  await p.setViewportSize({ width: 900, height: 400 });
  const short = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const top = await AuroraDocs.create(aHost, { plugins: [], toasts: { max: 4, timeOut: 0 } });
    const bottom = await AuroraDocs.create(bHost,
      { plugins: [], toasts: { position: 'bottom-right', max: 4, timeOut: 0 } });
    for (let i = 0; i < 4; i++) { top.notify('Top ' + i); bottom.notify('Bottom ' + i); }
    await new Promise((r) => setTimeout(r, 100));
    const stacks = [...document.querySelectorAll('.aurora-toasts')];
    const topStack = stacks.find((h) => !h.classList.contains('aurora-toasts-bottom'));
    const bottomStack = stacks.find((h) => h.classList.contains('aurora-toasts-bottom'));
    const t = topStack.getBoundingClientRect(), b = bottomStack.getBoundingClientRect();
    const out = {
      topBottom: Math.round(t.bottom), bottomTop: Math.round(b.top),
      topCards: topStack.querySelectorAll('.aurora-toast').length,
      bottomCards: bottomStack.querySelectorAll('.aurora-toast').length,
      scrolls: getComputedStyle(topStack).overflowY
    };
    top.destroy();
    bottom.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    return out;
  });
  await p.setViewportSize({ width: 900, height: 700 });
  check('on a short screen each corner stays in its half and scrolls its own cards',
    short.topBottom <= short.bottomTop && short.topCards === 4 && short.bottomCards === 4 &&
    short.scrolls === 'auto', JSON.stringify(short));

  // A phone width: both corners span the page, so a left card and a right card are the same size.
  await p.setViewportSize({ width: 390, height: 700 });
  const phone = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { position: 'top-left', timeOut: 0 } });
    ed.notify('A message long enough to need the full width of the phone.', 'info');
    await new Promise((r) => setTimeout(r, 80));
    const card = document.querySelector('.aurora-toast');
    const rect = card.getBoundingClientRect();
    const out = {
      leftGap: Math.round(rect.left),
      rightGap: Math.round(document.documentElement.clientWidth - rect.right)
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  await p.setViewportSize({ width: 900, height: 700 });
  check('at 390 px a left-corner card spans the page, as a right-corner card does',
    phone.leftGap === 8 && phone.rightGap === 8, JSON.stringify(phone));

  // A bottom stack follows rotation and stays inside the viewport.
  await p.setViewportSize({ width: 390, height: 700 });
  await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'orient-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], toasts: { position: 'bottom-right', timeOut: 0, container: host }
    });
    ed.notify('Orientation card', 'info');
    window.__orientEditor = ed;
  });
  await p.waitForTimeout(80);
  const beforeRotate = await p.evaluate(() => {
    const stack = document.getElementById('orient-host').querySelector('.aurora-toasts-bottom');
    const rect = stack.getBoundingClientRect();
    return { vvh: document.documentElement.style.getPropertyValue('--aurora-toast-vvh'),
      bottom: Math.round(rect.bottom), height: window.innerHeight };
  });
  await p.setViewportSize({ width: 700, height: 390 });
  await p.waitForTimeout(120);
  const afterRotate = await p.evaluate(() => {
    const host = document.getElementById('orient-host');
    const stack = host.querySelector('.aurora-toasts-bottom');
    const rect = stack.getBoundingClientRect();
    const out = { vvh: document.documentElement.style.getPropertyValue('--aurora-toast-vvh'),
      bottom: Math.round(rect.bottom), top: Math.round(rect.top), height: window.innerHeight };
    window.__orientEditor.destroy();
    delete window.__orientEditor;
    host.parentNode.removeChild(host);
    return out;
  });
  await p.setViewportSize({ width: 900, height: 700 });
  check('a bottom stack follows rotation and stays inside the viewport',
    beforeRotate.vvh === '700px' && beforeRotate.bottom <= beforeRotate.height &&
    afterRotate.vvh === '390px' && afterRotate.bottom <= afterRotate.height &&
    afterRotate.top >= 0, JSON.stringify({ beforeRotate, afterRotate }));

  // A right-to-left editor in each corner: the card sits at the right edge, which is the
  // reading-start corner of an RTL page, high or low as the position asks, and its parts run right
  // to left: icon, message, close button at the other end.
  for (const corner of ['top-right', 'bottom-right']) {
    const m = await p.evaluate(async (position) => {
      const host = document.createElement('div');
      host.setAttribute('dir', 'rtl');
      host.innerHTML = '<p>من اليمين إلى اليسار</p>';
      document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, { plugins: [], toasts: { position, timeOut: 0 } });
      ed.notify('من اليمين إلى اليسار', 'ok');
      await new Promise((r) => setTimeout(r, 120));
      const card = [...document.querySelectorAll('.aurora-toast')].pop();
      const stack = card.parentNode;
      const sr = stack.getBoundingClientRect();
      const box = (sel) => card.querySelector(sel).getBoundingClientRect();
      const icon = box('.aurora-toast-icon');
      const text = box('.aurora-toast-text');
      const close = box('.aurora-toast-close');
      const cs = getComputedStyle(card);
      const out = {
        dir: card.getAttribute('dir'),
        direction: cs.direction,
        align: cs.textAlign,
        bottomClass: stack.classList.contains('aurora-toasts-bottom'),
        topGap: Math.round(sr.top),
        bottomGap: Math.round(window.innerHeight - sr.bottom),
        rightGap: Math.round(window.innerWidth - sr.right),
        leftGap: Math.round(sr.left),
        lowOnScreen: card.getBoundingClientRect().top > window.innerHeight / 2,
        iconAfterText: Math.round(icon.left - text.left),
        closeBeforeText: Math.round(text.left - close.right)
      };
      ed.destroy();
      host.parentNode.removeChild(host);
      return out;
    }, corner);
    const place = corner === 'top-right'
      ? m.topGap >= 10 && m.topGap <= 14 && m.bottomGap > 100 && m.lowOnScreen === false
      : m.bottomGap >= 10 && m.bottomGap <= 14 && m.topGap > 100 && m.lowOnScreen === true;
    check('an RTL card in the ' + corner + ' corner sits at the right edge and reads right to left',
      m.dir === 'rtl' && m.direction === 'rtl' && (m.align === 'start' || m.align === 'right') &&
      m.rightGap >= 10 && m.rightGap <= 14 && m.leftGap > 100 &&
      m.iconAfterText > 0 && m.closeBeforeText > 0 &&
      m.bottomClass === (corner === 'bottom-right') && place, JSON.stringify({ corner, ...m }));
  }

  // Each theme can restyle the cards, and the text stays readable: measure the four types in each.
  const KINDS = ['success', 'info', 'warning', 'error'];
  const lum = (rgb) => {
    const [r, g, b] = rgb.match(/[\d.]+/g).map(Number).slice(0, 3)
      .map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, c) => { const l1 = lum(a), l2 = lum(c); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  for (const theme of ['light', 'dark', 'hc']) {
    const cards = await p.evaluate(async (t) => {
      const host = document.createElement('div');
      host.id = 'theme-' + t;
      document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, { plugins: [], theme: t, toasts: { timeOut: 0 } });
      for (const type of ['ok', 'info', 'warning', 'error']) ed.notify('message', type);
      await new Promise((r) => setTimeout(r, 60));
      const out = {
        cardCls: document.querySelector('.aurora-toast').className,
        radius: '', colours: {}
      };
      for (const card of document.querySelectorAll('.aurora-toast')) {
        const cs = getComputedStyle(card);
        const kind = (card.className.match(/aurora-toast-(success|info|warning|error)/) || [, ''])[1];
        out.colours[kind] = { fg: cs.color, bg: cs.backgroundColor };
        out.radius = cs.borderRadius;
      }
      ed.destroy();
      return out;
    }, theme);
    const bad = KINDS.filter((k) => !cards.colours[k] || ratio(cards.colours[k].fg, cards.colours[k].bg) < 4.5);
    const list = KINDS.map((k) => k + ' ' + (cards.colours[k] ? ratio(cards.colours[k].fg, cards.colours[k].bg).toFixed(2) : 'n/a')).join(', ');
    check('the ' + theme + ' theme cards keep 4.5:1 text contrast (' + list + ')', bad.length === 0,
      JSON.stringify(cards.colours));
    if (theme === 'hc') {
      check('the high-contrast theme marks each card and squares its corners',
        /(^| )aurora-theme-hc( |$)/.test(cards.cardCls) && cards.radius === '0px', JSON.stringify(cards));
    }
  }

  // The radius and the fills are custom properties, so a page can change them.
  const tokens = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'tokens';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('before', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    const first = getComputedStyle(document.querySelector('.aurora-toast'));
    const before = { radius: first.borderRadius, bg: first.backgroundColor };
    document.documentElement.style.setProperty('--aurora-toast-radius', '2px');
    document.documentElement.style.setProperty('--aurora-toast-bg-ok', 'rgb(15, 118, 110)');
    ed.notify('after', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    const last = getComputedStyle([...document.querySelectorAll('.aurora-toast')].pop());
    const after = { radius: last.borderRadius, bg: last.backgroundColor };
    ed.destroy();
    document.documentElement.style.removeProperty('--aurora-toast-radius');
    document.documentElement.style.removeProperty('--aurora-toast-bg-ok');
    return { before, after };
  });
  check('the card radius and fill come from the custom properties',
    tokens.before.radius === '6px' && tokens.after.radius === '2px' &&
    tokens.before.bg === 'rgb(47, 125, 50)' && tokens.after.bg === 'rgb(15, 118, 110)', JSON.stringify(tokens));

  // notify() hands back its card, and clearToasts() takes every card of one editor at once.
  const cleared = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    const card = ed.notify('First card', 'info');
    ed.notify('Second card', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    const out = {
      isCard: card instanceof HTMLElement && card.classList.contains('aurora-toast'),
      unpaused: ![...document.querySelectorAll('.aurora-toast')]
        .some((n) => n.classList.contains('aurora-toast-paused')),
      before: document.querySelectorAll('.aurora-toast').length,
      dropped: ed.clearToasts(),
      after: document.querySelectorAll('.aurora-toast').length,
      hosts: document.querySelectorAll('.aurora-toasts').length
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('notify() hands back its card, and clearToasts() drops them all',
    cleared.isCard && cleared.unpaused && cleared.before === 2 && cleared.dropped === 2 &&
    cleared.after === 0 && cleared.hosts === 0, JSON.stringify(cleared));

  // A repeat of the same message is one card, not a pile of the same card.
  const repeat = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    const first = ed.notify('Same message', 'info');
    const again = ed.notify('Same message', 'info');
    ed.notify('Other message', 'info');
    await new Promise((r) => setTimeout(r, 100));
    const card = document.querySelector('.aurora-toast');
    const status = [...document.querySelectorAll('.aurora-toasts-live')]
      .find((n) => n.getAttribute('role') === 'status');
    const progress = card.querySelector('.aurora-toast-progress');
    const out = {
      cards: [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent),
      same: first === again,
      count: card.querySelector('.aurora-toast-count').textContent,
      spoken: [...status.children].filter((n) => n.textContent === 'Same message').length,
      progressHidden: progress.hidden,
      progressDisplay: getComputedStyle(progress).display
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('the same message twice is one card with a count and one announcement, and a different message is a second',
    repeat.cards.length === 2 && repeat.cards.join('|') === 'Same message|Other message' &&
    repeat.same && repeat.count === '\u00d72' && repeat.spoken === 1 &&
    repeat.progressHidden === true && repeat.progressDisplay === 'none', JSON.stringify(repeat));

  // A tag turns its own card into the new message, so a working card becomes its result.
  const tagged = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('Saving…', 'info', 0, 'save');
    await new Promise((r) => setTimeout(r, 60));
    const first = document.querySelector('.aurora-toast');
    const textNode = first.querySelector('.aurora-toast-text');
    ed.notify('Draft saved.', 'ok', 0, 'save');
    await new Promise((r) => setTimeout(r, 60));
    const cards = document.querySelectorAll('.aurora-toast');
    const out = {
      count: cards.length, same: cards[0] === first, text: textNode.textContent,
      success: cards[0].classList.contains('aurora-toast-success'),
      icon: cards[0].querySelector('.aurora-toast-icon').textContent
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('a tag turns its card into the new message instead of adding one',
    tagged.count === 1 && tagged.same && tagged.text === 'Draft saved.' && tagged.success &&
    tagged.icon === '\u2713', JSON.stringify(tagged));

  // A shown tab resumes the time that was left, not a second full countdown.
  const resumed = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 600 } });
    ed.notify('Half a countdown', 'info');
    await new Promise((r) => setTimeout(r, 300));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 500));
    const whileHidden = document.querySelectorAll('.aurora-toast').length;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 150));
    const justShown = document.querySelectorAll('.aurora-toast').length;
    await new Promise((r) => setTimeout(r, 350));
    const later = document.querySelectorAll('.aurora-toast').length;
    delete document.hidden;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { whileHidden, justShown, later };
  });
  check('a shown tab resumes the time that was left, not a second full countdown',
    resumed.whileHidden === 1 && resumed.justShown === 1 && resumed.later === 0, JSON.stringify(resumed));

  // A long message gets more time to read than a short one.
  const long = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 200 } });
    ed.notify('A'.repeat(200), 'info');
    await new Promise((r) => setTimeout(r, 300));
    const at300 = document.querySelectorAll('.aurora-toast').length;
    await new Promise((r) => setTimeout(r, 300));
    const at600 = document.querySelectorAll('.aurora-toast').length;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { at300, at600 };
  });
  check('a long message keeps its card longer than a short one would',
    long.at300 === 1 && long.at600 === 0, JSON.stringify(long));

  // The length bonus stops at twice the option's timeout.
  const capped = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 200 } });
    ed.notify('B'.repeat(1000), 'info');
    await new Promise((r) => setTimeout(r, 300));
    const at300 = document.querySelectorAll('.aurora-toast').length;
    await new Promise((r) => setTimeout(r, 400));
    const at700 = document.querySelectorAll('.aurora-toast').length;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { at300, at700 };
  });
  check('a long message stops at twice the option timeout',
    capped.at300 === 1 && capped.at700 === 0, JSON.stringify(capped));

  // A very long message scrolls inside its card instead of filling the screen.
  const tall = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('word '.repeat(400), 'info');
    await new Promise((r) => setTimeout(r, 80));
    const card = document.querySelector('.aurora-toast');
    const text = card.querySelector('.aurora-toast-text');
    const out = {
      height: Math.round(card.getBoundingClientRect().height),
      overflow: getComputedStyle(text).overflowY,
      scrolls: text.scrollHeight > text.clientHeight + 1
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('a very long message scrolls inside a card instead of filling the screen',
    tall.height <= 321 && tall.overflow === 'auto' && tall.scrolls, JSON.stringify(tall));

  // A printed page has no toasts: the message was a moment, not part of the document.
  const printed = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('Not on paper', 'info');
    await new Promise((r) => setTimeout(r, 80));
    window.__printEditor = ed;
    return { cards: document.querySelectorAll('.aurora-toast').length };
  });
  await p.emulateMedia({ media: 'print' });
  const onPaper = await p.evaluate(() => ({
    stack: getComputedStyle(document.querySelector('.aurora-toasts')).display,
    live: getComputedStyle(document.querySelector('.aurora-toasts-live')).display
  }));
  await p.emulateMedia({ media: 'screen' });
  const onScreen = await p.evaluate(() => {
    const out = { stack: getComputedStyle(document.querySelector('.aurora-toasts')).display };
    window.__printEditor.destroy();
    delete window.__printEditor;
    return out;
  });
  check('a printed page leaves the cards out, and the screen keeps them',
    printed.cards === 1 && onPaper.stack === 'none' && onPaper.live === 'none' &&
    onScreen.stack === 'flex', JSON.stringify({ printed, onPaper, onScreen }));

  // A full corner leaves a focused card alone and drops the one beside it.
  const heldCard = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { max: 2, timeOut: 0 } });
    ed.notify('Oldest', 'info');
    ed.notify('Middle', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const first = document.querySelector('.aurora-toast');
    first.querySelector('.aurora-toast-close').focus();
    ed.notify('Newest', 'info');
    await new Promise((r) => setTimeout(r, 80));
    const out = {
      texts: [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent),
      focused: document.activeElement === first.querySelector('.aurora-toast-close')
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('a full corner leaves a focused card alone and drops the one beside it',
    heldCard.texts.join('|') === 'Oldest|Newest' && heldCard.focused, JSON.stringify(heldCard));

  // In forced colours the fills are gone, so a card keeps an edge of the system colour.
  await p.emulateMedia({ forcedColors: 'active' });
  const forcedPoint = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'forced-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0, container: host } });
    window.__forcedEditor = ed;
    ed.notify('System colours', 'ok', 0, undefined, { label: 'Undo' });
    await new Promise((r) => setTimeout(r, 80));
    const box = host.querySelector('.aurora-toast-action').getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await p.mouse.move(forcedPoint.x, forcedPoint.y);
  const forced = await p.evaluate(() => {
    const host = document.getElementById('forced-host');
    const card = host.querySelector('.aurora-toast');
    const cs = getComputedStyle(card);
    const action = card.querySelector('.aurora-toast-action');
    const acs = getComputedStyle(action);
    const probe = document.createElement('div');
    probe.style.backgroundColor = 'Highlight';
    probe.style.color = 'HighlightText';
    probe.style.border = '1px solid CanvasText';
    document.body.appendChild(probe);
    const pcs = getComputedStyle(probe);
    const out = {
      width: cs.borderTopWidth, style: cs.borderTopStyle, bg: cs.backgroundColor, fg: cs.color,
      border: cs.borderTopColor, probeBorder: pcs.borderTopColor,
      actionBg: acs.backgroundColor, highlightBg: pcs.backgroundColor,
      actionFg: acs.color, highlightFg: pcs.color
    };
    probe.remove();
    window.__forcedEditor.destroy();
    delete window.__forcedEditor;
    host.parentNode.removeChild(host);
    return out;
  });
  await p.mouse.move(5, 5);
  await p.emulateMedia({ forcedColors: 'none' });
  check('forced colours give a card an edge and highlight its actions',
    forced.width === '1px' && forced.style === 'solid' && forced.bg === 'rgb(255, 255, 255)' &&
    forced.fg === 'rgb(0, 0, 0)' && forced.border === forced.probeBorder &&
    forced.actionBg === forced.highlightBg && forced.actionFg === forced.highlightFg, JSON.stringify(forced));

  // On a phone two stacks on one edge no longer land on each other.
  await p.setViewportSize({ width: 390, height: 700 });
  const stackGap = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const right = await AuroraDocs.create(aHost, { plugins: [], toasts: { position: 'top-right', timeOut: 0 } });
    const left = await AuroraDocs.create(bHost, { plugins: [], toasts: { position: 'top-left', timeOut: 0 } });
    right.notify('Right card', 'info');
    left.notify('Left card', 'info');
    await new Promise((r) => setTimeout(r, 120));
    const hosts = [...document.querySelectorAll('.aurora-toasts')];
    const box = (h) => {
      const r = h.getBoundingClientRect();
      return { left: h.classList.contains('aurora-toasts-left'),
        top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) };
    };
    const boxes = hosts.map(box);
    const out = { right: boxes.find((b) => !b.left), left: boxes.find((b) => b.left) };
    out.separate = out.left.top >= out.right.bottom;
    right.destroy();
    left.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    return out;
  });
  const bottomGap = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const right = await AuroraDocs.create(aHost, { plugins: [], toasts: { position: 'bottom-right', timeOut: 0 } });
    const left = await AuroraDocs.create(bHost, { plugins: [], toasts: { position: 'bottom-left', timeOut: 0 } });
    right.notify('Right card', 'info');
    left.notify('Left card', 'info');
    await new Promise((r) => setTimeout(r, 120));
    const hosts = [...document.querySelectorAll('.aurora-toasts')];
    const box = (h) => {
      const r = h.getBoundingClientRect();
      return { left: h.classList.contains('aurora-toasts-left'),
        top: Math.round(r.top), bottom: Math.round(r.bottom) };
    };
    const boxes = hosts.map(box);
    const out = { right: boxes.find((b) => !b.left), left: boxes.find((b) => b.left) };
    out.separate = out.left.bottom <= out.right.top;
    right.destroy();
    left.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    return out;
  });
  await p.setViewportSize({ width: 900, height: 700 });
  check('at 390 px the two stacks on one edge sit below each other, not on each other',
    stackGap.separate && stackGap.right.width === 374 && stackGap.left.width === 374,
    JSON.stringify(stackGap));
  check('at 390 px the two bottom stacks sit above each other, not on each other',
    bottomGap.separate, JSON.stringify(bottomGap));

  // A finger needs a 44 px close button.
  const touchPage = await browser.newPage({ viewport: { width: 900, height: 700 }, hasTouch: true });
  await touchPage.goto(BASE + '/_toasts-test.html', { waitUntil: 'load' });
  await touchPage.waitForFunction(() => window.one && window.one.notify, null, { timeout: 10000 });
  const touch = await touchPage.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('Tap the close button', 'info', 0, undefined, { label: 'Undo' });
    await new Promise((r) => setTimeout(r, 80));
    const box = document.querySelector('.aurora-toast-close').getBoundingClientRect();
    const actionBox = document.querySelector('.aurora-toast-action').getBoundingClientRect();
    const closeBox = box;
    const overlap = actionBox.right > closeBox.left && actionBox.left < closeBox.right &&
      actionBox.bottom > closeBox.top && actionBox.top < closeBox.bottom;
    const out = {
      width: Math.round(box.width), height: Math.round(box.height),
      actionHeight: Math.round(actionBox.height), overlap,
      coarse: window.matchMedia('(pointer: coarse)').matches
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  // A tap on a card does not hold its countdown open.
  await touchPage.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'touch-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 300 } });
    ed.notify('Tap me', 'info');
    window.__touchEd = ed;
  });
  await touchPage.waitForTimeout(60);
  const tapBox = await touchPage.evaluate(() => {
    const b = document.querySelector('.aurora-toast').getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  await touchPage.touchscreen.tap(tapBox.x, tapBox.y);
  await touchPage.waitForTimeout(500);
  const afterTap = await touchPage.evaluate(() => {
    const ed = window.__touchEd;
    const out = { cards: document.querySelectorAll('.aurora-toast').length };
    delete window.__touchEd;
    ed.destroy();
    document.getElementById('touch-host').parentNode.removeChild(document.getElementById('touch-host'));
    return out;
  });
  check('a tap on a touch screen does not hold a card open', afterTap.cards === 0, JSON.stringify(afterTap));
  await touchPage.close();
  check('a touch screen gives the close and action buttons 44 px targets that do not overlap',
    touch.coarse && touch.width === 44 && touch.height === 44 && touch.actionHeight >= 44 &&
    !touch.overlap, JSON.stringify(touch));

  // closeToast() takes one tagged card away without a result.
  const closedByTag = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('Working…', 'info', 0, 'job');
    ed.notify('Other card', 'info', 0, 'other');
    await new Promise((r) => setTimeout(r, 60));
    const before = document.querySelectorAll('.aurora-toast').length;
    const hit = ed.closeToast('job');
    const miss = ed.closeToast('missing');
    const empty = ed.closeToast('');
    const after = document.querySelectorAll('.aurora-toast').length;
    const texts = [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    ed.destroy();
    host.parentNode.removeChild(host);
    return { before, hit, miss, empty, after, texts };
  });
  check('closeToast(tag) takes away only the card with that tag',
    closedByTag.before === 2 && closedByTag.hit === true && closedByTag.miss === false &&
    closedByTag.empty === false &&
    closedByTag.after === 1 && closedByTag.texts.join('|') === 'Other card', JSON.stringify(closedByTag));

  // An action button sits before Close, dismisses its card and calls back with the card.
  const acted = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    let seen = null;
    let cardRef = null;
    const card = ed.notify('Item deleted', 'error', 0, 'del', {
      label: 'Undo',
      onClick: (event, el) => { seen = { type: event.type, same: el === cardRef }; }
    });
    cardRef = card;
    await new Promise((r) => setTimeout(r, 60));
    const action = card.querySelector('.aurora-toast-action');
    const close = card.querySelector('.aurora-toast-close');
    const order = action.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING ? 'before' : 'after';
    const label = action && action.textContent;
    action.click();
    await new Promise((r) => setTimeout(r, 260));
    const out = {
      label, order, seen,
      cards: document.querySelectorAll('.aurora-toast').length,
      hosts: document.querySelectorAll('.aurora-toasts').length
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('an action button sits before Close, dismisses its card and calls back',
    acted.label === 'Undo' && acted.order === 'before' && acted.seen && acted.seen.type === 'click' &&
    acted.seen.same && acted.cards === 0 && acted.hosts === 0, JSON.stringify(acted));

  // Two managers in one corner with different caps: the corner keeps the smallest cap in use.
  const sharedMax = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const wide = await AuroraDocs.create(aHost, { plugins: [], toasts: { max: 4, timeOut: 0 } });
    const tight = await AuroraDocs.create(bHost, { plugins: [], toasts: { max: 2, timeOut: 0 } });
    const stack = () => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => !h.classList.contains('aurora-toasts-bottom'));
    for (let i = 1; i <= 4; i++) wide.notify('A' + i, 'info');
    await new Promise((r) => setTimeout(r, 60));
    const alone = stack().querySelectorAll('.aurora-toast').length;
    tight.notify('B1', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const both = [...stack().querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    const out = { alone, both, regions: document.querySelectorAll('.aurora-toasts-live').length };
    wide.destroy();
    tight.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    return out;
  });
  check('a shared corner keeps the smallest cap in use',
    sharedMax.alone === 4 && sharedMax.both.join('|') === 'A4|B1' && sharedMax.regions === 2,
    JSON.stringify(sharedMax));

  // configure() repaints live cards when the theme, direction or close label changes.
  const repainted = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], theme: 'light', toasts: { timeOut: 0 } });
    ed.notify('Before', 'info');
    await new Promise((r) => setTimeout(r, 60));
    ed.configureToasts({ closeLabel: 'Dismiss' });
    const relabeled = document.querySelector('.aurora-toast-close').getAttribute('aria-label');
    ed.setTheme('hc');
    host.setAttribute('dir', 'rtl');
    ed.notify('After', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const cards = [...document.querySelectorAll('.aurora-toast')];
    const hc = cards.length === 2 && cards.every((c) =>
      c.classList.contains('aurora-theme-hc') && c.getAttribute('dir') === 'rtl' &&
      getComputedStyle(c).borderRadius === '0px');
    host.setAttribute('dir', 'ltr');
    ed.notify('Third', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const cleared = [...document.querySelectorAll('.aurora-toast')].every((c) => !c.hasAttribute('dir') &&
      c.classList.contains('aurora-theme-hc'));
    const out = { count: cards.length, hc, cleared, relabeled };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('existing cards repaint on a theme, direction or close label change',
    repainted.count === 2 && repainted.hc && repainted.cleared && repainted.relabeled === 'Dismiss',
    JSON.stringify(repainted));

  // The phone stack shift follows a resize while cards are visible.
  const shifted = await p.evaluate(async () => {
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    const right = await AuroraDocs.create(aHost, { plugins: [], toasts: { position: 'top-right', timeOut: 0 } });
    const left = await AuroraDocs.create(bHost, { plugins: [], toasts: { position: 'top-left', timeOut: 0 } });
    right.notify('Right card', 'info');
    left.notify('Left card', 'info');
    await new Promise((r) => setTimeout(r, 80));
    const stackOf = (isLeft) => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => h.classList.contains('aurora-toasts-left') === isLeft);
    const r = stackOf(false).getBoundingClientRect(), l = stackOf(true).getBoundingClientRect();
    window.__resizeToasts = { right, left, aHost, bHost };
    return { wide: Math.abs(Math.round(l.top) - Math.round(r.top)) <= 1 };
  });
  await p.setViewportSize({ width: 390, height: 700 });
  await p.waitForTimeout(150);
  const narrowShift = await p.evaluate(() => {
    const stackOf = (isLeft) => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => h.classList.contains('aurora-toasts-left') === isLeft);
    const r = stackOf(false).getBoundingClientRect(), l = stackOf(true).getBoundingClientRect();
    return { apart: l.top >= r.bottom, separate: l.top > r.top };
  });
  await p.setViewportSize({ width: 900, height: 700 });
  await p.waitForTimeout(150);
  const backWide = await p.evaluate(() => {
    const { right, left, aHost, bHost } = window.__resizeToasts;
    const stackOf = (isLeft) => [...document.querySelectorAll('.aurora-toasts')]
      .find((h) => h.classList.contains('aurora-toasts-left') === isLeft);
    const r = stackOf(false).getBoundingClientRect(), l = stackOf(true).getBoundingClientRect();
    const out = { sameRow: Math.abs(Math.round(l.top) - Math.round(r.top)) <= 1 };
    right.destroy();
    left.destroy();
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    delete window.__resizeToasts;
    return out;
  });
  check('the phone stack shift follows a resize while cards are visible',
    shifted.wide && narrowShift.apart && narrowShift.separate && backWide.sameRow,
    JSON.stringify({ shifted, narrowShift, backWide }));

  // Hovering pauses the countdown and the progress line; moving away resumes the time left.
  await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'hover-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 300 } });
    ed.notify('Hover me', 'info');
    window.__hoverEditor = ed;
  });
  await p.waitForTimeout(60);
  const hoverBox = await p.evaluate(() => {
    const card = document.querySelector('.aurora-toast');
    const box = card.getBoundingClientRect();
    const progress = card.querySelector('.aurora-toast-progress');
    const cs = getComputedStyle(progress);
    return { x: box.left + box.width / 2, y: box.top + box.height / 2,
      hidden: progress.hidden, name: cs.animationName, duration: cs.animationDuration };
  });
  await p.mouse.move(hoverBox.x, hoverBox.y);
  await p.waitForTimeout(100);
  const hovered = await p.evaluate(() => {
    const card = document.querySelector('.aurora-toast');
    const progress = card && card.querySelector('.aurora-toast-progress');
    return { cards: document.querySelectorAll('.aurora-toast').length,
      paused: progress && getComputedStyle(progress).animationPlayState };
  });
  await p.waitForTimeout(450);
  const stillHeld = await p.evaluate(() => document.querySelectorAll('.aurora-toast').length);
  await p.mouse.move(5, 5);
  await p.waitForTimeout(450);
  const afterLeave = await p.evaluate(() => {
    const ed = window.__hoverEditor;
    const host = document.getElementById('hover-host');
    delete window.__hoverEditor;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { cards: document.querySelectorAll('.aurora-toast').length };
  });
  check('hovering pauses the countdown and the progress line, then the time left runs out',
    hoverBox.hidden === false && hoverBox.name === 'aurora-toast-countdown' &&
    hoverBox.duration === '0.3s' && hovered.cards === 1 && hovered.paused === 'paused' &&
    stillHeld === 1 && afterLeave.cards === 0,
    JSON.stringify({ hoverBox, hovered, stillHeld, afterLeave }));

  // Under reduced motion the countdown line is hidden and card animations are off.
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const calm = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 1000 } });
    ed.notify('Timed card', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const card = document.querySelector('.aurora-toast');
    const progress = card.querySelector('.aurora-toast-progress');
    const animation = getComputedStyle(card).animationName;
    card.classList.add('aurora-toast-out');
    const outAnimation = getComputedStyle(card).animationName;
    const out = {
      display: progress && getComputedStyle(progress).display,
      animation, outAnimation,
      cards: document.querySelectorAll('.aurora-toast').length
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  check('the countdown line and card animations hide under reduced motion',
    calm.display === 'none' && calm.animation === 'none' && calm.outAnimation === 'none' &&
    calm.cards === 1, JSON.stringify(calm));

  // A tagged update replaces the whole card state: action, count, timeout and paused class.
  const taggedFull = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    let clicked = 0;
    const card = ed.notify('Working…', 'info', 0, 'job', { label: 'Old', onClick: () => { clicked += 10; } });
    await new Promise((r) => setTimeout(r, 60));
    const before = {
      paused: card.classList.contains('aurora-toast-paused'),
      action: card.querySelector('.aurora-toast-action').textContent
    };
    ed.notify('Done.', 'ok', 0, 'job', { label: 'Undo', onClick: () => { clicked += 1; } });
    await new Promise((r) => setTimeout(r, 60));
    const action = card.querySelector('.aurora-toast-action');
    const close = card.querySelector('.aurora-toast-close');
    const mid = {
      paused: card.classList.contains('aurora-toast-paused'),
      action: action && action.textContent,
      beforeClose: action && action.compareDocumentPosition(close) & Node.DOCUMENT_POSITION_FOLLOWING ? 'before' : 'after'
    };
    action.click();
    await new Promise((r) => setTimeout(r, 260));
    ed.notify('Second job', 'info', 0, 'job2', { label: 'Hide' });
    await new Promise((r) => setTimeout(r, 40));
    ed.notify('Second done', 'ok', 0, 'job2');
    await new Promise((r) => setTimeout(r, 40));
    const last = document.querySelector('.aurora-toast');
    const noAction = !!last && !last.querySelector('.aurora-toast-action');
    const out = { before, mid, clicked, noAction, count: document.querySelectorAll('.aurora-toast').length };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('a tagged update replaces the action, keeps timeout 0 unpaused and removes an old action',
    taggedFull.before.paused === false && taggedFull.before.action === 'Old' &&
    taggedFull.mid.paused === false && taggedFull.mid.action === 'Undo' &&
    taggedFull.mid.beforeClose === 'before' && taggedFull.clicked === 1 &&
    taggedFull.noAction && taggedFull.count === 1, JSON.stringify(taggedFull));

  // configure() moves live cards, trims to a lower cap and starts a new timeout at once.
  const reconfigured = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { position: 'top-right', max: 3, timeOut: 0 } });
    ed.notify('A', 'info'); ed.notify('B', 'info'); ed.notify('C', 'info');
    await new Promise((r) => setTimeout(r, 70));
    const initial = document.querySelectorAll('.aurora-toast').length;
    ed.options.toasts.max = 1;
    ed.notify('D', 'info', 0);
    await new Promise((r) => setTimeout(r, 80));
    const trimmed = [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    ed.options.toasts.max = 3;
    ed.options.toasts.position = 'bottom-left';
    ed.notify('E', 'info', 0);
    await new Promise((r) => setTimeout(r, 80));
    const stacks = [...document.querySelectorAll('.aurora-toasts')];
    const moved = {
      stacks: stacks.length,
      bottomLeft: stacks.length === 1 && stacks[0].classList.contains('aurora-toasts-bottom') &&
        stacks[0].classList.contains('aurora-toasts-left'),
      texts: [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent)
    };
    ed.options.toasts.timeOut = { info: 600 };
    ed.notify('Timed', 'info');
    await new Promise((r) => setTimeout(r, 60));
    ed.options.toasts.timeOut.info = 80;
    ed._toastManager.configure(ed.options.toasts);
    await new Promise((r) => setTimeout(r, 300));
    const afterShort = [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    const out = { initial, trimmed, moved, afterShort };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('configure() moves live cards, trims a lower cap and restarts a changed timeout',
    reconfigured.initial === 3 && reconfigured.trimmed.join('|') === 'D' &&
    reconfigured.moved.stacks === 1 && reconfigured.moved.bottomLeft &&
    reconfigured.moved.texts.join('|') === 'D|E' &&
    reconfigured.afterShort.join('|') === 'D|E', JSON.stringify(reconfigured));

  // configureToasts() applies live editor changes, newestAtEdge orders cards and callbacks see closes.
  const editorLive = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], toasts: { position: 'top-right', max: 3, timeOut: 0, newestAtEdge: true, container: host }
    });
    ed.notify('First', 'info');
    ed.notify('Second', 'info');
    await wait(240);
    const stack = host.querySelector('.aurora-toasts');
    const order = [...stack.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent).join('|');
    const cards = [...stack.querySelectorAll('.aurora-toast')];
    const newestTop = cards.length === 2 && cards[0].getBoundingClientRect().top < cards[1].getBoundingClientRect().top;
    const shown = [], closed = [];
    ed.configureToasts({
      position: 'bottom-left', max: 1,
      onShow: (card) => shown.push(card.querySelector('.aurora-toast-text').textContent),
      onClose: (card, reason) => closed.push(reason)
    });
    await wait(80);
    const afterMove = {
      texts: [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent),
      bottomLeft: !!host.querySelector('.aurora-toasts-bottom.aurora-toasts-left'),
      max: ed.options.toasts.max
    };
    const third = ed.notify('Third', 'info');
    await wait(80);
    const closedByCard = ed.closeToast(third);
    await wait(40);
    const out = { order, newestTop, afterMove, shown, closed, closedByCard,
      cardsLeft: host.querySelectorAll('.aurora-toast').length };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('configureToasts() moves and trims live cards, newestAtEdge puts the newest card at the edge, and callbacks report closes',
    editorLive.order === 'Second|First' && editorLive.newestTop &&
    editorLive.afterMove.texts.join('|') === 'Second' && editorLive.afterMove.bottomLeft &&
    editorLive.afterMove.max === 1 && editorLive.shown.join('|') === 'Third' &&
    editorLive.closed.join('|') === 'trim|trim|api' && editorLive.closedByCard &&
    editorLive.cardsLeft === 0, JSON.stringify(editorLive));

  // pauseToasts() works before the first card, and configureToasts() can turn toasts on.
  const prePaused = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: false });
    const pausedBefore = ed.pauseToasts();
    ed.configureToasts({ position: 'bottom-left', max: 2, timeOut: 200 });
    const card = ed.notify('Held before show', 'info');
    await wait(70);
    const pausedClass = !!card && card.classList.contains('aurora-toast-paused');
    await wait(280);
    const stillThere = !!card && document.body.contains(card);
    ed.resumeToasts();
    await wait(380);
    const gone = !document.body.contains(card);
    ed.destroy();
    host.parentNode.removeChild(host);
    return { pausedBefore, pausedClass, stillThere, gone };
  });
  check('pauseToasts() holds a later first card until resumeToasts(), and configureToasts() turns toasts on',
    prePaused.pausedBefore && prePaused.pausedClass && prePaused.stillThere && prePaused.gone,
    JSON.stringify(prePaused));

  // A custom theme's toast variables reach its cards, and message line breaks are kept.
  const customTheme = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], theme: 'custom', styles: { '--aurora-toast-bg-ok': 'rgb(1, 2, 3)' },
      toasts: { timeOut: 0 }
    });
    const card = ed.notify('Line one\nLine two', 'ok');
    await wait(70);
    const text = card.querySelector('.aurora-toast-text');
    const initial = { bg: getComputedStyle(card).backgroundColor, whiteSpace: getComputedStyle(text).whiteSpace,
      text: text.textContent };
    ed.setTheme('custom', { '--aurora-toast-bg-ok': 'rgb(4, 5, 6)' });
    await wait(40);
    const liveBg = getComputedStyle(card).backgroundColor;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { initial, liveBg };
  });
  check('custom theme toast variables style the live cards and message line breaks are kept',
    customTheme.initial.bg === 'rgb(1, 2, 3)' && customTheme.initial.whiteSpace === 'pre-line' &&
    customTheme.initial.text === 'Line one\nLine two' && customTheme.liveBg === 'rgb(4, 5, 6)',
    JSON.stringify(customTheme));

  // The updated standalone project's compact card, action list and top-layer stack reach the editor.
  const projectUpdate = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], toasts: { container: host, compact: true, timeOut: 0 }
    });
    let clicked = '';
    const card = ed.notify('Updated card', 'warning', 0, undefined, [
      { label: 'One', onClick: () => { clicked = 'One'; } },
      { label: 'Two', onClick: () => { clicked = 'Two'; } }
    ]);
    await wait(80);
    const stack = card.parentNode;
    const compact = card.classList.contains('aurora-toast-compact');
    const display = getComputedStyle(card).display;
    const actions = [...card.querySelectorAll('.aurora-toast-action')].map((b) => b.textContent);
    const popover = stack.getAttribute('popover');
    ed.configureToasts({ compact: false });
    await wait(30);
    const compactOff = !card.classList.contains('aurora-toast-compact');
    card.querySelectorAll('.aurora-toast-action')[1].click();
    await wait(220);
    const out = { compact, display, actions, popover, compactOff, clicked,
      gone: !document.body.contains(card) };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('compact cards, action lists and the manual popover stack work through the editor',
    projectUpdate.compact && projectUpdate.display === 'grid' &&
    projectUpdate.actions.join('|') === 'One|Two' && projectUpdate.popover === 'manual' &&
    projectUpdate.compactOff && projectUpdate.clicked === 'Two' && projectUpdate.gone,
    JSON.stringify(projectUpdate));

  // Per-kind timeouts: errors stay by default, a map names each kind, and a number covers all.
  const kinds = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const defaults = await AuroraDocs.create(host, { plugins: [], toasts: true });
    defaults.notify('Default error', 'error');
    defaults.notify('Default ok', 'ok');
    await wait(80);
    const byText = (t) => [...document.querySelectorAll('.aurora-toast')]
      .find((c) => c.querySelector('.aurora-toast-text').textContent === t);
    const defaultError = byText('Default error'), defaultOk = byText('Default ok');
    const defaultOut = {
      errorProgressHidden: defaultError.querySelector('.aurora-toast-progress').hidden,
      errorPaused: defaultError.classList.contains('aurora-toast-paused'),
      okProgressHidden: defaultOk.querySelector('.aurora-toast-progress').hidden
    };
    defaults.destroy();
    await wait(200);
    const mapped = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: { ok: 120 } } });
    mapped.notify('Short ok', 'ok');
    mapped.notify('Stay error', 'error');
    await wait(380);
    const mappedTexts = [...document.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    mapped.destroy();
    await wait(200);
    const numbered = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 120 } });
    const errorCard = numbered.notify('Short error', 'error');
    await wait(380);
    const numberGone = !document.body.contains(errorCard);
    const out = { defaultOut, mappedTexts, numberGone };
    numbered.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('errors stay by default, per-kind timeOut works, and a number covers errors too',
    kinds.defaultOut.errorProgressHidden && !kinds.defaultOut.errorPaused &&
    !kinds.defaultOut.okProgressHidden && kinds.mappedTexts.join('|') === 'Stay error' &&
    kinds.numberGone, JSON.stringify(kinds));

  // A container option mounts stacks and live regions in an element, and configure can move them.
  const mounted = await p.evaluate(async () => {
    const wrap = document.createElement('div');
    const wrap2 = document.createElement('div');
    document.body.appendChild(wrap); document.body.appendChild(wrap2);
    wrap.id = 'toast-wrap'; wrap2.id = 'toast-wrap-2';
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], toasts: { position: 'bottom-left', timeOut: 0, container: '#toast-wrap' }
    });
    ed.notify('Inside box', 'info');
    await new Promise((r) => setTimeout(r, 70));
    const first = {
      stack: !!wrap.querySelector('.aurora-toasts'),
      lives: wrap.querySelectorAll('.aurora-toasts-live').length,
      stray: document.body.querySelectorAll(':scope > .aurora-toasts').length
    };
    ed.options.toasts.container = () => wrap2;
    ed.notify('Moved box', 'info');
    await new Promise((r) => setTimeout(r, 80));
    const second = {
      stack: !!wrap2.querySelector('.aurora-toasts'),
      lives: wrap2.querySelectorAll('.aurora-toasts-live').length,
      texts: [...wrap2.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent),
      oldLives: wrap.querySelectorAll('.aurora-toasts-live').length,
      oldStacks: wrap.querySelectorAll('.aurora-toasts').length
    };
    ed.destroy();
    await new Promise((r) => setTimeout(r, 40));
    const afterDestroy = {
      lives: wrap2.querySelectorAll('.aurora-toasts-live').length,
      stacks: wrap2.querySelectorAll('.aurora-toasts').length
    };
    host.parentNode.removeChild(host); wrap.parentNode.removeChild(wrap); wrap2.parentNode.removeChild(wrap2);
    return { first, second, afterDestroy };
  });
  check('a selector or function container receives the stacks and live regions, and configure moves them',
    mounted.first.stack && mounted.first.lives === 2 && mounted.first.stray === 0 &&
    mounted.second.stack && mounted.second.lives === 2 && mounted.second.oldLives === 0 &&
    mounted.second.oldStacks === 0 && mounted.second.texts.join('|') === 'Inside box|Moved box' &&
    mounted.afterDestroy.lives === 0 && mounted.afterDestroy.stacks === 0, JSON.stringify(mounted));

  const containerLifecycle = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const oldWrap = document.createElement('div');
    const newWrap = document.createElement('div');
    document.body.appendChild(oldWrap);
    document.body.appendChild(newWrap);
    const m = AuroraToasts.create({ container: oldWrap, position: 'bottom-left', timeOut: 0 });
    m.show('Move container', 'info');
    await wait(40);
    m.configure({ container: newWrap });
    await wait(40);
    const moved = {
      oldStacks: oldWrap.querySelectorAll('.aurora-toasts').length,
      oldLives: oldWrap.querySelectorAll('.aurora-toasts-live').length,
      newStacks: newWrap.querySelectorAll('.aurora-toasts').length,
      newLives: newWrap.querySelectorAll('.aurora-toasts-live').length,
      text: newWrap.querySelector('.aurora-toast-text') && newWrap.querySelector('.aurora-toast-text').textContent
    };
    const goneWrap = document.createElement('div');
    document.body.appendChild(goneWrap);
    m.configure({ container: goneWrap });
    m.show('Removed container', 'info');
    await wait(40);
    goneWrap.parentNode.removeChild(goneWrap);
    await wait(100);
    const removedContainer = {
      cards: goneWrap.querySelectorAll('.aurora-toast').length,
      stacks: goneWrap.querySelectorAll('.aurora-toasts').length,
      lives: goneWrap.querySelectorAll('.aurora-toasts-live').length
    };
    const fallback = m.show('Fallback body', 'info');
    await wait(40);
    const fallbackOk = !!fallback && fallback.isConnected && fallback.parentNode &&
      fallback.parentNode.classList.contains('aurora-toasts') && fallback.parentNode.parentNode === document.body;
    m.clear();
    m.destroy();
    newWrap.parentNode.removeChild(newWrap);
    oldWrap.parentNode.removeChild(oldWrap);

    const shadowHost = document.createElement('div');
    document.body.appendChild(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: 'open' });
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/AuroraToasts/auroratoasts.css';
    await new Promise((resolve) => {
      link.addEventListener('load', resolve, { once: true });
      link.addEventListener('error', resolve, { once: true });
      shadow.appendChild(link);
      setTimeout(resolve, 500);
    });
    const sm = AuroraToasts.create({ container: shadow, timeOut: 0 });
    const shadowCard = sm.show('Shadow styled', 'ok');
    await wait(80);
    const shadowStyle = {
      bg: shadowCard && getComputedStyle(shadowCard).backgroundColor,
      position: shadowCard && getComputedStyle(shadowCard).position,
      display: shadowCard && getComputedStyle(shadowCard).display
    };
    shadowHost.parentNode.removeChild(shadowHost);
    await wait(100);
    const shadowGone = {
      cards: shadow.querySelectorAll('.aurora-toast').length,
      stacks: shadow.querySelectorAll('.aurora-toasts').length,
      lives: shadow.querySelectorAll('.aurora-toasts-live').length
    };
    const shadowAfter = sm.show('Shadow fallback', 'info');
    await wait(40);
    const shadowFallback = !!shadowAfter && document.body.contains(shadowAfter);
    sm.clear();
    sm.destroy();

    const detached = document.createElement('div');
    const detachedManager = AuroraToasts.create({ container: detached, timeOut: 0 });
    const detachedCard = detachedManager.show('Detached works', 'info');
    await wait(40);
    const detachedStart = {
      card: !!detachedCard && detached.contains(detachedCard),
      stacks: detached.querySelectorAll('.aurora-toasts').length,
      lives: detached.querySelectorAll('.aurora-toasts-live').length
    };
    document.body.appendChild(detached);
    await wait(60);
    detached.parentNode.removeChild(detached);
    await wait(100);
    const detachedGone = {
      cards: detached.querySelectorAll('.aurora-toast').length,
      stacks: detached.querySelectorAll('.aurora-toasts').length,
      lives: detached.querySelectorAll('.aurora-toasts-live').length
    };
    const detachedFallbackCard = detachedManager.show('Detached fallback', 'info');
    await wait(40);
    const detachedFallback = !!detachedFallbackCard && document.body.contains(detachedFallbackCard);
    detachedManager.destroy();

    const earlyWrap = document.createElement('div');
    document.body.appendChild(earlyWrap);
    const early = AuroraToasts.create({ container: earlyWrap, timeOut: 0 });
    const earlyBefore = earlyWrap.querySelectorAll('.aurora-toasts-live').length;
    earlyWrap.parentNode.removeChild(earlyWrap);
    await wait(100);
    const earlyGone = earlyWrap.querySelectorAll('.aurora-toasts-live').length;
    const earlyCard = early.show('Early fallback', 'info');
    await wait(40);
    const earlyFallback = !!earlyCard && document.body.contains(earlyCard);
    early.destroy();

    const hubWrap = document.createElement('div');
    document.body.appendChild(hubWrap);
    const hubOne = AuroraToasts.hub({ hub: 'pruned-root', container: hubWrap, timeOut: 0 });
    hubOne.show('Hub in box', 'info');
    await wait(40);
    hubWrap.parentNode.removeChild(hubWrap);
    await wait(100);
    const hubAgain = AuroraToasts.hub({ hub: 'pruned-root', container: hubWrap, timeOut: 0 });
    const hubCard = hubAgain.show('Hub fallback', 'info');
    await wait(40);
    const hubPrune = {
      same: hubAgain === hubOne,
      lives: hubWrap.querySelectorAll('.aurora-toasts-live').length,
      fallback: !!hubCard && document.body.contains(hubCard)
    };
    hubAgain.release();
    hubOne.release();
    return { moved, removedContainer, fallbackOk, shadowStyle, shadowGone, shadowFallback,
      detachedStart, detachedGone, detachedFallback, earlyBefore, earlyGone, earlyFallback, hubPrune };
  });
  check('containers move cleanly and removed containers or shadow hosts leave no orphan cards',
    containerLifecycle.moved.oldStacks === 0 && containerLifecycle.moved.oldLives === 0 &&
    containerLifecycle.moved.newStacks === 1 && containerLifecycle.moved.newLives === 2 &&
    containerLifecycle.moved.text === 'Move container' &&
    containerLifecycle.removedContainer.cards === 0 && containerLifecycle.removedContainer.stacks === 0 &&
    containerLifecycle.removedContainer.lives === 0 && containerLifecycle.fallbackOk &&
    containerLifecycle.shadowStyle.bg === 'rgb(47, 125, 50)' &&
    containerLifecycle.shadowStyle.position === 'relative' &&
    containerLifecycle.shadowStyle.display === 'flex' &&
    containerLifecycle.shadowGone.cards === 0 && containerLifecycle.shadowGone.stacks === 0 &&
    containerLifecycle.shadowGone.lives === 0 && containerLifecycle.shadowFallback &&
    containerLifecycle.detachedStart.card && containerLifecycle.detachedStart.stacks === 1 &&
    containerLifecycle.detachedStart.lives === 2 && containerLifecycle.detachedGone.cards === 0 &&
    containerLifecycle.detachedGone.stacks === 0 && containerLifecycle.detachedGone.lives === 0 &&
    containerLifecycle.detachedFallback && containerLifecycle.earlyBefore === 2 &&
    containerLifecycle.earlyGone === 0 && containerLifecycle.earlyFallback &&
    containerLifecycle.hubPrune.same && containerLifecycle.hubPrune.lives === 0 &&
    containerLifecycle.hubPrune.fallback, JSON.stringify(containerLifecycle));

  // Action, Close and Escape return focus to the previous element or the editor, and Escape closes.
  const focus = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const anchor = document.createElement('button'); anchor.type = 'button'; anchor.textContent = 'Anchor';
    const host = document.createElement('div');
    document.body.appendChild(anchor); document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    anchor.focus();
    const card = ed.notify('Undo me', 'error', 0, 'undo', { label: 'Undo' });
    await wait(70);
    document.activeElement.blur();
    card.querySelector('.aurora-toast-action').focus();
    card.querySelector('.aurora-toast-action').click();
    await wait(260);
    const afterAction = document.activeElement === ed.editable || ed.root.contains(document.activeElement);
    const handoff = ed.notify('Dialog handoff', 'info', 0, 'handoff', { label: 'Open', onClick: () => anchor.focus() });
    await wait(60);
    anchor.focus();
    const handoffBtn = handoff.querySelector('.aurora-toast-action');
    handoffBtn.focus();
    handoffBtn.click();
    await wait(240);
    const callbackKeepsFocus = document.activeElement === anchor && !document.body.contains(handoff);
    const timed = ed.notify('Focus hold', 'info', 400);
    await wait(60);
    const close = timed.querySelector('.aurora-toast-close');
    anchor.focus();
    close.focus();
    await wait(500);
    const held = document.body.contains(timed) && timed.classList.contains('aurora-toast-paused');
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(230);
    const escaped = !document.body.contains(timed);
    const returned = document.activeElement === anchor || document.activeElement === ed.editable ||
      ed.root.contains(document.activeElement);
    const closing = ed.notify('Close me', 'info', 0);
    await wait(60);
    anchor.focus();
    const closingBtn = closing.querySelector('.aurora-toast-close');
    closingBtn.focus();
    closingBtn.click();
    await wait(230);
    const afterClose = document.activeElement === anchor && !document.body.contains(closing);
    const out = { afterAction, callbackKeepsFocus, afterClose, held, escaped, returned };
    ed.destroy();
    host.parentNode.removeChild(host); anchor.parentNode.removeChild(anchor);
    return out;
  });
  check('action, Close and Escape return focus, an action callback keeps new focus, and Escape closes a focused card',
    focus.afterAction && focus.callbackKeepsFocus && focus.afterClose && focus.held &&
    focus.escaped && focus.returned, JSON.stringify(focus));

  // An editor dialog holds its cards while it is open, and close lets the time left run out.
  const dialogHold = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 300 } });
    ed.notify('Wait for the dialog', 'ok');
    await new Promise((r) => setTimeout(r, 60));
    ed.openModal('about');
    await new Promise((r) => setTimeout(r, 480));
    const card = document.querySelector('.aurora-toast');
    const during = { exists: !!card, paused: !!card && card.classList.contains('aurora-toast-paused') };
    ed.closeModals();
    await new Promise((r) => setTimeout(r, 800));
    const after = { exists: !!document.querySelector('.aurora-toast') };
    ed.notify('Pause for the page', 'info', 400);
    await new Promise((r) => setTimeout(r, 60));
    const pausedByCall = ed.pauseToasts();
    await new Promise((r) => setTimeout(r, 450));
    const heldByCall = !!document.querySelector('.aurora-toast') &&
      document.querySelector('.aurora-toast').classList.contains('aurora-toast-paused');
    const resumedByCall = ed.resumeToasts();
    await new Promise((r) => setTimeout(r, 550));
    const afterResume = !!document.querySelector('.aurora-toast');
    ed.destroy();
    host.parentNode.removeChild(host);
    return { during, after, pausedByCall, heldByCall, resumedByCall, afterResume };
  });
  check('a dialog and pauseToasts() hold the editor cards, and close or resumeToasts() lets the time left run out',
    dialogHold.during.exists && dialogHold.during.paused && !dialogHold.after.exists &&
    dialogHold.pausedByCall && dialogHold.heldByCall && dialogHold.resumedByCall &&
    !dialogHold.afterResume, JSON.stringify(dialogHold));

  // The layout and layer tokens reach the stack and the card.
  const layoutTokens = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const props = {
      '--aurora-toast-width': '200px', '--aurora-toast-offset': '20px',
      '--aurora-toast-gap': '14px', '--aurora-toast-shadow': '0 0 0 1px rgb(1, 2, 3)',
      '--aurora-toast-z': '1234'
    };
    Object.keys(props).forEach((k) => document.documentElement.style.setProperty(k, props[k]));
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('Sized', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const stack = document.querySelector('.aurora-toasts');
    const card = document.querySelector('.aurora-toast');
    const ss = getComputedStyle(stack), cs = getComputedStyle(card);
    const out = { width: Math.round(stack.getBoundingClientRect().width), top: ss.top,
      gap: ss.columnGap || ss.gap, z: ss.zIndex, shadow: cs.boxShadow };
    ed.destroy();
    host.parentNode.removeChild(host);
    Object.keys(props).forEach((k) => document.documentElement.style.removeProperty(k));
    return out;
  });
  check('--aurora-toast-width, -offset, -gap, -shadow and -z style the stack and the card',
    layoutTokens.width === 200 && layoutTokens.top === '20px' && layoutTokens.gap === '14px' &&
    layoutTokens.z === '1234' && /rgb\(1, 2, 3\)/.test(layoutTokens.shadow), JSON.stringify(layoutTokens));

  // Standalone manager: cardVars, order, focus through a move, focused cap protection and close reasons.
  const standaloneExtras = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shown = [], closed = [];
    const m = AuroraToasts.create({
      container: host, position: 'top-right', max: 2, timeOut: 0, newestAtEdge: true,
      cardVars: { '--aurora-toast-bg-ok': 'rgb(1, 2, 3)' },
      onShow: (card) => shown.push(card.querySelector('.aurora-toast-text').textContent),
      onClose: (card, reason) => closed.push(reason)
    });
    const a = m.show('A', 'ok', 0, 'a');
    const b = m.show('B', 'ok', 0, 'b');
    await wait(240);
    const order = [...host.querySelector('.aurora-toasts').querySelectorAll('.aurora-toast-text')]
      .map((n) => n.textContent).join('|');
    const newestTop = b.getBoundingClientRect().top < a.getBoundingClientRect().top;
    const initialBg = getComputedStyle(a).backgroundColor;
    m.configure({
      container: host, position: 'top-right', max: 2, timeOut: 0, newestAtEdge: true,
      cardVars: { '--aurora-toast-bg-info': 'rgb(7, 8, 9)' }
    });
    const revertedBg = getComputedStyle(a).backgroundColor;
    const closeB = b.querySelector('.aurora-toast-close');
    closeB.focus();
    m.configure({ container: host, position: 'bottom-left', max: 1, timeOut: 0, newestAtEdge: true });
    const movedStack = host.querySelector('.aurora-toasts');
    const focusKept = document.activeElement === closeB && b.isConnected;
    const moved = !!movedStack && movedStack.classList.contains('aurora-toasts-bottom') &&
      movedStack.classList.contains('aurora-toasts-left');
    const c = m.show('C', 'info', 0);
    const focusedProtected = b.isConnected && c.isConnected &&
      host.querySelectorAll('.aurora-toast').length === 2;
    closeB.blur();
    m.configure({ container: host, position: 'bottom-left', max: 1, timeOut: 0, newestAtEdge: true });
    const afterBlur = [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    const closedByCard = m.close(c);
    const d = m.show('D', 'info', 0, 'd');
    m.destroy();
    const out = { order, newestTop, initialBg, revertedBg, moved, focusKept, focusedProtected,
      afterBlur, closedByCard, dGone: !document.body.contains(d), shown, closed };
    host.parentNode.removeChild(host);
    return out;
  });
  check('standalone cardVars, newestAtEdge, focus through moves, focused cap protection and close(element) work',
    standaloneExtras.order === 'B|A' && standaloneExtras.newestTop &&
    standaloneExtras.initialBg === 'rgb(1, 2, 3)' && standaloneExtras.revertedBg === 'rgb(47, 125, 50)' &&
    standaloneExtras.moved && standaloneExtras.focusKept && standaloneExtras.focusedProtected &&
    standaloneExtras.afterBlur.join('|') === 'C' && standaloneExtras.closedByCard &&
    standaloneExtras.dGone && standaloneExtras.shown.join('|') === 'A|B|C|D' &&
    standaloneExtras.closed.join('|') === 'trim|trim|api|destroy', JSON.stringify(standaloneExtras));

  const editorRun = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      plugins: [], iconPath: '/icons/', langPath: '/lang/', toasts: { timeOut: 0, history: 3 }
    });
    const out = {};
    out.result = await ed.runWithToast(() => Promise.resolve(9), {
      tag: 'run', success: (v) => 'Ran ' + v, timeOut: 0
    });
    await wait(40);
    const card = document.querySelector('.aurora-toast');
    out.text = card && card.querySelector('.aurora-toast-text').textContent;
    ed.closeToast('run');
    out.history = ed.toastHistory().map((r) => r.text + '/' + r.reason).join('|');
    const replay = ed.replayToast(0);
    await wait(30);
    out.replayText = replay && replay.querySelector('.aurora-toast-text').textContent;
    out.historyCleared = ed.clearToastHistory();
    let rejected = false;
    try { await ed.runWithToast(() => Promise.reject(new Error('x')), { tag: 'runerr', error: 'Boom' }); }
    catch (e) { rejected = true; }
    await wait(40);
    const errCard = [...document.querySelectorAll('.aurora-toast')]
      .find((c) => c.querySelector('.aurora-toast-text').textContent === 'Boom');
    out.errorCard = !!errCard && errCard.classList.contains('aurora-toast-error');
    out.retryLabel = errCard && errCard.querySelector('.aurora-toast-action') &&
      errCard.querySelector('.aurora-toast-action').textContent;
    out.rejected = rejected;
    ed.clearToasts();
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('runWithToast, toastHistory, replayToast and clearToastHistory work through the editor',
    editorRun.result === 9 && editorRun.text === 'Ran 9' &&
    editorRun.history === 'Ran 9/api' && editorRun.replayText === 'Ran 9' &&
    editorRun.historyCleared === 1 && editorRun.errorCard && editorRun.retryLabel === 'Retry' &&
    editorRun.rejected, JSON.stringify(editorRun));

  const editorHubs = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const aHost = document.createElement('div');
    const bHost = document.createElement('div');
    const sharedWrap = document.createElement('div');
    document.body.appendChild(aHost);
    document.body.appendChild(bHost);
    document.body.appendChild(sharedWrap);
    const a = await AuroraDocs.create(aHost, {
      plugins: [], toasts: { hub: 'editor-shared', container: sharedWrap, timeOut: 0, history: 3 }
    });
    const b = await AuroraDocs.create(bHost, {
      plugins: [], toasts: { hub: 'editor-shared', container: sharedWrap, timeOut: 0, history: 3 }
    });
    a.notify('From A', 'info', 0, 'a');
    b.notify('From B', 'info', 0, 'b');
    await wait(60);
    const sharedStart = {
      stacks: sharedWrap.querySelectorAll('.aurora-toasts').length,
      lives: sharedWrap.querySelectorAll('.aurora-toasts-live').length
    };
    a.closeToast('a');
    await wait(30);
    const histBefore = b.toastHistory().length;
    const bCard = [...sharedWrap.querySelectorAll('.aurora-toast')]
      .find((c) => c.querySelector('.aurora-toast-text').textContent === 'From B');
    a.destroy();
    await wait(40);
    const afterOneDestroy = {
      bCardStays: !!bCard && bCard.isConnected,
      bCanNotify: !!b.notify('After A destroy', 'info', 0, 'c'),
      bHistory: b.toastHistory().length,
      aHistory: a.toastHistory().length
    };
    b.configureToasts({ hub: 'editor-switch' });
    b.notify('New hub', 'info', 0, 'switch');
    await wait(40);
    const switched = {
      oldCardGone: !bCard || !bCard.isConnected,
      newCard: [...sharedWrap.querySelectorAll('.aurora-toast-text')]
        .some((n) => n.textContent === 'New hub'),
      lives: sharedWrap.querySelectorAll('.aurora-toasts-live').length
    };
    b.clearToasts();
    b.destroy();
    await wait(40);
    const cleanup = {
      cards: sharedWrap.querySelectorAll('.aurora-toast').length,
      stacks: sharedWrap.querySelectorAll('.aurora-toasts').length,
      lives: sharedWrap.querySelectorAll('.aurora-toasts-live').length
    };
    aHost.parentNode.removeChild(aHost);
    bHost.parentNode.removeChild(bHost);
    sharedWrap.parentNode.removeChild(sharedWrap);
    return { sharedStart, histBefore, afterOneDestroy, switched, cleanup };
  });
  check('editors sharing a hub survive one destroy and release cleanly on hub change',
    editorHubs.sharedStart.stacks === 1 && editorHubs.sharedStart.lives === 2 &&
    editorHubs.histBefore === 1 && editorHubs.afterOneDestroy.bCardStays &&
    editorHubs.afterOneDestroy.bCanNotify && editorHubs.afterOneDestroy.bHistory === 1 &&
    editorHubs.afterOneDestroy.aHistory === 0 && editorHubs.switched.oldCardGone &&
    editorHubs.switched.newCard && editorHubs.switched.lives === 2 &&
    editorHubs.cleanup.cards === 0 && editorHubs.cleanup.stacks === 0 && editorHubs.cleanup.lives === 0,
    JSON.stringify(editorHubs));

  const closeReasons = await p.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const host = document.createElement('div');
    document.body.appendChild(host);
    const reasons = [];
    const m = AuroraToasts.create({ container: host, timeOut: 0, onClose: (card, reason) => reasons.push(reason) });
    const closeCard = m.show('Close me', 'info');
    closeCard.querySelector('.aurora-toast-close').click();
    await wait(230);
    const escCard = m.show('Escape me', 'info');
    const escClose = escCard.querySelector('.aurora-toast-close');
    escClose.focus();
    escClose.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(230);
    const actCard = m.show('Act me', 'info', 0, undefined, { label: 'Undo' });
    actCard.querySelector('.aurora-toast-action').click();
    await wait(230);
    m.show('Clear one', 'info');
    m.show('Clear two', 'info');
    const cleared = m.clear();
    const timed = m.show('Timed out', 'info', 80);
    await wait(300);
    const out = { reasons, cleared, timedGone: !document.body.contains(timed) };
    m.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('onClose reports close, escape, action, clear and timeout reasons',
    closeReasons.cleared === 2 && closeReasons.timedGone &&
    closeReasons.reasons.join('|') === 'close|escape|action|clear|clear|timeout',
    JSON.stringify(closeReasons));

  // axe finds no violations on a warning card with an action in light, dark or high contrast.
  await p.addScriptTag({ path: path.join(ROOT, 'node_modules/axe-core/axe.min.js') });
  const axeResults = await p.evaluate(async () => {
    const out = {};
    for (const theme of ['light', 'dark', 'hc']) {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const ed = await AuroraDocs.create(host, { plugins: [], theme, toasts: { timeOut: 0 } });
      const card = ed.notify('Audit card', 'warning', 0, 'axe', { label: 'Undo' });
      await new Promise((r) => setTimeout(r, 300));
      const res = await window.axe.run(card, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] }
      });
      out[theme] = res.violations.map((v) => v.id);
      ed.destroy();
      host.parentNode.removeChild(host);
    }
    return out;
  });
  check('the cards pass axe in the light, dark and high-contrast themes',
    axeResults.light.length === 0 && axeResults.dark.length === 0 && axeResults.hc.length === 0,
    JSON.stringify(axeResults));

  // The toast project is standalone: a page with no AuroraDocs uses the same cards and live regions.
  const standalonePage = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const standaloneErrs = [];
  standalonePage.on('pageerror', (e) => standaloneErrs.push(e.message));
  await standalonePage.goto(BASE + '/_toasts-standalone-test.html', { waitUntil: 'load' });
  const standalone = await standalonePage.evaluate(async () => {
    const hasEditor = typeof window.AuroraDocs !== 'undefined';
    const manager = AuroraToasts.create({
      position: 'bottom-left', timeOut: 0, theme: 'dark', closeLabel: 'Dismiss'
    });
    const card = manager.show('Standalone message', 'ok');
    await new Promise((r) => setTimeout(r, 140));
    const host = document.querySelector('.aurora-toasts');
    const regions = [...document.querySelectorAll('.aurora-toasts-live')];
    const live = regions.find((n) => n.getAttribute('role') === 'status');
    const alert = regions.find((n) => n.getAttribute('role') === 'alert');
    const out = {
      hasEditor,
      cardClass: card && card.className,
      text: card && card.querySelector('.aurora-toast-text').textContent,
      closeLabel: card && card.querySelector('.aurora-toast-close').getAttribute('aria-label'),
      hostClass: host && host.className,
      live: live && live.textContent,
      alertRole: alert && alert.getAttribute('role'),
      closeMiss: manager.close('nope'),
      clear: manager.clear(),
      cards: document.querySelectorAll('.aurora-toast').length,
      regions: regions.length
    };
    manager.destroy();
    out.regionsAfter = document.querySelectorAll('.aurora-toasts-live').length;
    return out;
  });
  const standaloneMore = await standalonePage.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const holdManager = AuroraToasts.create({ timeOut: 300 });
    const heldCard = holdManager.show('Hold me', 'info');
    await wait(50);
    holdManager.hold();
    const paused = heldCard.classList.contains('aurora-toast-paused');
    await wait(420);
    const stillThere = document.body.contains(heldCard);
    holdManager.resume();
    await wait(520);
    const gone = !document.body.contains(heldCard);
    holdManager.destroy();

    const anchor = document.createElement('button');
    anchor.type = 'button'; anchor.textContent = 'Return here';
    document.body.appendChild(anchor);
    const focusManager = AuroraToasts.create({ timeOut: 0, focusTarget: anchor });
    const focusCard = focusManager.show('Escape me', 'info');
    await wait(40);
    const close = focusCard.querySelector('.aurora-toast-close');
    close.focus();
    close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(230);
    const escaped = !document.body.contains(focusCard);
    const focusBack = document.activeElement === anchor;
    focusManager.destroy();
    anchor.parentNode.removeChild(anchor);

    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const shadowManager = AuroraToasts.create({ container: shadow, timeOut: 0 });
    const shadowCard = shadowManager.show('In shadow', 'ok');
    await wait(60);
    const shadowOut = {
      stack: !!shadow.querySelector('.aurora-toasts'),
      lives: shadow.querySelectorAll('.aurora-toasts-live').length,
      card: !!shadowCard && shadowCard.parentNode.parentNode === shadow
    };
    shadowManager.destroy();
    await wait(40);
    shadowOut.after = shadow.querySelectorAll('.aurora-toasts-live').length + shadow.querySelectorAll('.aurora-toasts').length;
    host.parentNode.removeChild(host);

    const facade = {
      has: typeof window.toastr === 'object' && typeof window.toastr.success === 'function'
    };
    if (facade.has) {
      window.toastr.options.positionClass = 'toast-bottom-left';
      window.toastr.options.timeOut = { ok: 0, error: 0 };
      window.toastr.options.closeLabel = 'Dismiss';
      const card = window.toastr.success('Saved', 'Draft');
      await wait(70);
      facade.text = card && card.querySelector('.aurora-toast-text').textContent;
      facade.success = !!card && card.classList.contains('aurora-toast-success');
      facade.bottom = !!card && card.parentNode.classList.contains('aurora-toasts-bottom');
      facade.left = !!card && card.parentNode.classList.contains('aurora-toasts-left');
      facade.closeLabel = card && card.querySelector('.aurora-toast-close').getAttribute('aria-label');
      const err = window.toastr.error('Boom', null, { timeOut: { error: 120 } });
      await wait(380);
      facade.errorGone = !document.body.contains(err);
      delete window.toastr.options.closeLabel;
      const next = window.toastr.info('Next');
      await wait(70);
      facade.labelReset = next &&
        next.querySelector('.aurora-toast-close').getAttribute('aria-label') === 'Close';
      facade.cleared = window.toastr.clear();
      await wait(40);
      facade.cards = document.querySelectorAll('.aurora-toast').length;
      window.toastr.destroy();
    }
    return { paused, stillThere, gone, escaped, focusBack, shadowOut, facade };
  });
  const advanced = await standalonePage.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let unhandled = 0;
    const onUnhandled = () => { unhandled++; };
    window.addEventListener('unhandledrejection', onUnhandled);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const out = {};

    const m = AuroraToasts.create({
      container: host, timeOut: 120, history: 2,
      labels: { close: 'Dismiss', count: '{count} repeats' }
    });
    const focusCard = m.show('Focus stays', 'info');
    const focusClose = focusCard.querySelector('.aurora-toast-close');
    focusClose.focus();
    await wait(320);
    out.focusPause = document.body.contains(focusCard) && document.activeElement === focusClose;
    focusClose.blur();
    await wait(360);
    out.focusGone = !document.body.contains(focusCard);
    const repeatCard = m.show('Repeat', 'info', 0);
    m.show('Repeat', 'info', 0);
    out.countText = repeatCard.querySelector('.aurora-toast-count').textContent;
    out.countLabel = repeatCard.querySelector('.aurora-toast-count').getAttribute('aria-label');
    out.closeLabel = repeatCard.querySelector('.aurora-toast-close').getAttribute('aria-label');
    m.clear();
    out.history = m.history().map((r) => r.text + '/' + r.reason).join('|');
    const replay = m.replay(m.history().length - 1);
    await wait(30);
    out.replayText = replay && replay.querySelector('.aurora-toast-text').textContent;
    out.historyCleared = m.clearHistory();
    m.destroy();

    const p2 = AuroraToasts.create({ container: host, max: 2, timeOut: 0 });
    const low = p2.show('Low', 'info', 0, null, null, { priority: 'low' });
    p2.show('Normal', 'info', 0, null, null, { priority: 'normal' });
    const errorCard = p2.show('Error', 'error', 0);
    await wait(40);
    out.priority = [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent).join('|');
    out.lowGone = !low.isConnected && errorCard.isConnected;
    p2.clear();
    const pinned = p2.show('Pinned', 'info', 0, null, null, { pinned: true });
    p2.show('Pinned', 'info', 0);
    const normalOne = p2.show('N1', 'info');
    const normalTwo = p2.show('N2', 'info');
    await wait(40);
    out.pinned = pinned.isConnected && normalTwo.isConnected && !normalOne.isConnected &&
      [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent).join('|') === 'Pinned|N2';
    out.pinnedRepeat = pinned.querySelector('.aurora-toast-count').textContent === '\u00d72';
    p2.clear();
    const special = p2.show('Special', 'info', 0, 'special', null, {
      position: 'bottom-left', compact: true, dismissible: false
    });
    await wait(40);
    const specialStack = host.querySelector('.aurora-toasts-left.aurora-toasts-bottom');
    out.special = !!specialStack && specialStack.contains(special) &&
      special.classList.contains('aurora-toast-compact');
    const specialClose = special.querySelector('.aurora-toast-close');
    out.closeHidden = specialClose.hidden && getComputedStyle(specialClose).display === 'none';
    specialClose.click();
    await wait(30);
    out.closeIgnored = special.isConnected;
    special.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(30);
    out.escapeIgnored = special.isConnected;
    out.apiClosed = p2.close('special');
    p2.clear();

    const linkCard = p2.show('Links', 'info', 0, null, [
      { label: 'Docs', href: 'https://example.com/docs', target: '_blank' },
      { label: 'Bad', href: 'javascript:alert(1)' },
      { label: 'Newline', href: 'java\nscript:alert(1)' },
      { label: 'Tab', href: 'java\tscript:alert(1)' },
      { label: 'Control', href: '\u0001javascript:alert(1)' },
      { label: 'Mail', href: 'mailto:help@example.com' }
    ]);
    const actionNodes = [...linkCard.querySelectorAll('.aurora-toast-action')];
    out.link = actionNodes[0].tagName === 'A' &&
      actionNodes[0].getAttribute('href') === 'https://example.com/docs' &&
      actionNodes[0].getAttribute('target') === '_blank' &&
      actionNodes[0].getAttribute('rel') === 'noopener noreferrer' &&
      actionNodes[1].tagName === 'BUTTON' && actionNodes[2].tagName === 'BUTTON' &&
      actionNodes[3].tagName === 'BUTTON' && actionNodes[4].tagName === 'BUTTON' &&
      actionNodes[5].tagName === 'A' &&
      actionNodes[5].getAttribute('href') === 'mailto:help@example.com';
    actionNodes[0].addEventListener('click', (e) => e.preventDefault());
    actionNodes[0].click();
    await wait(220);
    out.linkDismissed = !linkCard.isConnected;

    const tagged = p2.show('Tagged old', 'info', 0, 'tagged');
    p2.show('Tagged new', 'ok', 0, 'tagged', null, { position: 'top-left' });
    await wait(40);
    const movedStack = [...host.querySelectorAll('.aurora-toasts')].find((s) =>
      s.classList.contains('aurora-toasts-left') && !s.classList.contains('aurora-toasts-bottom'));
    const movedTexts = [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    out.taggedMoved = !!movedStack && movedStack.contains(tagged) && movedTexts.length === 1 &&
      movedTexts[0] === 'Tagged new' && host.querySelectorAll('.aurora-toasts').length === 1;
    p2.clear();
    const toggle = p2.show('Toggle close', 'info', 0, 'toggle', null, { dismissible: false });
    p2.show('Toggle close', 'info', 0, 'toggle', null, { dismissible: true });
    const toggleClose = toggle.querySelector('.aurora-toast-close');
    out.dismissibleRestored = !toggleClose.hidden;
    toggleClose.click();
    await wait(200);
    out.dismissibleClosed = !toggle.isConnected;
    p2.destroy();

    let undone = null;
    let attempts = 0;
    const pm = AuroraToasts.create({
      container: host, timeOut: 0,
      labels: { loading: 'Please wait', success: 'All good', error: 'It broke', retry: 'Again', undo: 'Take it back' }
    });
    let release;
    const pending = new Promise((r) => { release = r; });
    const loaded = pm.promise(pending, {
      tag: 'task', success: (v) => 'Saved ' + v, undo: (v) => { undone = v; }, timeOut: 0
    });
    await wait(30);
    out.loadingText = [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent).join('|');
    release('value');
    out.result = await loaded;
    await wait(30);
    const successCard = host.querySelector('.aurora-toast');
    out.successText = successCard.querySelector('.aurora-toast-text').textContent;
    out.undoLabel = successCard.querySelector('.aurora-toast-action').textContent;
    successCard.querySelector('.aurora-toast-action').click();
    await wait(200);
    out.undone = undone;
    let rejected = false;
    try {
      await pm.promise(() => {
        attempts++;
        return attempts === 1 ? Promise.reject(new Error('no')) : Promise.resolve('yes');
      }, { tag: 'retry', success: 'Fixed', timeOut: 0 });
    } catch (e) { rejected = true; }
    await wait(30);
    const retryCard = host.querySelector('.aurora-toast');
    out.retryLabel = retryCard.querySelector('.aurora-toast-action').textContent;
    retryCard.querySelector('.aurora-toast-action').click();
    await wait(250);
    out.retried = attempts === 2 && rejected &&
      [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent).join('|') === 'Fixed';
    out.retryTagged = pm.close('retry');
    await wait(30);
    out.retryClosed = !host.querySelector('.aurora-toast');
    let failAttempts = 0;
    let failed = false;
    try {
      await pm.promise(() => {
        failAttempts++;
        return Promise.reject(new Error('still'));
      }, { tag: 'retryfail', error: 'Still bad', timeOut: 0 });
    } catch (e) { failed = true; }
    await wait(30);
    const retryFailCard = [...host.querySelectorAll('.aurora-toast')]
      .find((c) => c.querySelector('.aurora-toast-text').textContent === 'Still bad');
    if (retryFailCard) retryFailCard.querySelector('.aurora-toast-action').click();
    await wait(260);
    const retryFailTexts = [...host.querySelectorAll('.aurora-toast-text')].map((n) => n.textContent);
    out.retryFailed = failed && failAttempts === 2 && !!retryFailCard &&
      !retryFailTexts.includes('Please wait') && retryFailTexts.includes('Still bad');
    pm.clear();
    await wait(20);
    let formatRejected = false;
    try {
      await pm.promise(() => Promise.resolve('ok'), {
        tag: 'fmt', success: () => { throw new Error('fmt'); }, error: 'Format failed', timeOut: 0
      });
    } catch (e) { formatRejected = true; }
    await wait(30);
    out.formatterFailure = formatRejected &&
      [...host.querySelectorAll('.aurora-toast-text')].some((n) => n.textContent === 'Format failed') &&
      ![...host.querySelectorAll('.aurora-toast-text')].some((n) => n.textContent === 'Please wait');
    pm.clear();
    await wait(20);
    let errorFormatRejected = false;
    try {
      await pm.promise(Promise.reject(new Error('x')), {
        tag: 'efmt', error: () => { throw new Error('bad formatter'); }, timeOut: 0
      });
    } catch (e) { errorFormatRejected = true; }
    await wait(30);
    out.errorFormatterFailure = errorFormatRejected &&
      [...host.querySelectorAll('.aurora-toast-text')].some((n) => n.textContent === 'It broke');
    pm.clear();
    pm.destroy();

    const lateResolve = AuroraToasts.create({ container: host, timeOut: 0 });
    let releaseLate;
    let lateSuccess = 0;
    const lateRun = lateResolve.promise(new Promise((resolve) => { releaseLate = resolve; }), {
      tag: 'late', success: () => { lateSuccess++; return 'Late result'; }
    });
    await wait(20);
    lateResolve.close('late');
    await wait(20);
    releaseLate('value');
    await lateRun;
    await wait(30);
    out.lateAfterClose = lateSuccess === 0 && !host.querySelector('.aurora-toast') &&
      !lateResolve.history().some((r) => r.text === 'Late result');
    lateResolve.destroy();

    const lateReject = AuroraToasts.create({ container: host, timeOut: 0 });
    let rejectLate;
    let lateError = 0;
    const lateRejected = lateReject.promise(new Promise((resolve, reject) => { rejectLate = reject; }), {
      tag: 'late-error', error: () => { lateError++; return 'Late error'; }
    }).catch(() => {});
    await wait(20);
    lateReject.close('late-error');
    await wait(20);
    rejectLate(new Error('late'));
    await lateRejected;
    await wait(30);
    out.lateErrorSkipped = lateError === 0 && !host.querySelector('.aurora-toast');
    lateReject.destroy();

    const reuse = AuroraToasts.create({ container: host, timeOut: 0 });
    let resolveOld, rejectNew, oldFormats = 0, newErrors = 0;
    const oldRun = reuse.promise(new Promise((resolve) => { resolveOld = resolve; }), {
      tag: 'reuse', success: () => { oldFormats++; return 'Old result'; }
    });
    const newRun = reuse.promise(new Promise((resolve, reject) => { rejectNew = reject; }), {
      tag: 'reuse', error: () => { newErrors++; return 'New error'; }
    }).catch(() => {});
    await wait(20);
    resolveOld('old');
    await oldRun;
    await wait(20);
    out.reuseOldSkipped = oldFormats === 0 &&
      ![...host.querySelectorAll('.aurora-toast-text')].some((n) => n.textContent === 'Old result');
    rejectNew(new Error('new'));
    await newRun;
    await wait(30);
    out.reuseNewShown = newErrors === 1 &&
      [...host.querySelectorAll('.aurora-toast-text')].some((n) => n.textContent === 'New error');
    reuse.destroy();

    const destroyed = AuroraToasts.create({ container: host, timeOut: 0 });
    let releaseDestroyed, destroyedFormats = 0;
    const destroyedRun = destroyed.promise(new Promise((resolve) => { releaseDestroyed = resolve; }), {
      tag: 'destroyed', success: () => { destroyedFormats++; return 'Destroyed result'; }
    });
    await wait(20);
    destroyed.destroy();
    releaseDestroyed('gone');
    await destroyedRun;
    await wait(20);
    out.destroyedPromiseSkipped = destroyedFormats === 0 && destroyed.history().length === 0 &&
      !host.querySelector('.aurora-toast');

    const formatter = AuroraToasts.create({ container: host, timeOut: 0 });
    await formatter.promise(Promise.resolve(1), {
      tag: 'fmt-close',
      success: () => { formatter.close('fmt-close'); return 'Nope'; }
    });
    await wait(30);
    out.successCloseSkipped = !host.querySelector('.aurora-toast') &&
      !formatter.history().some((r) => r.text === 'Nope');
    await formatter.promise(Promise.reject(new Error('fmt')), {
      tag: 'fmt-err',
      error: () => { formatter.close('fmt-err'); return 'No error'; }
    }).catch(() => {});
    await wait(30);
    out.errorCloseSkipped = !host.querySelector('.aurora-toast') &&
      !formatter.history().some((r) => r.text === 'No error');
    formatter.destroy();

    const hub1 = AuroraToasts.hub({
      hub: 'page', container: host, timeOut: 0, position: 'bottom-left', history: 1
    });
    const hub2 = AuroraToasts.hub({ hub: 'page', container: host });
    out.hubSame = hub1 === hub2;
    const big = hub1.show('Many actions', 'info', 0, null,
      Array.from({ length: 40 }, (_, i) => ({ label: 'Action ' + (i + 1) })));
    await wait(40);
    const bigActions = big.querySelectorAll('.aurora-toast-action');
    const cardRect = big.getBoundingClientRect();
    const actionBox = big.querySelector('.aurora-toast-actions');
    out.bigActions = bigActions.length === 40 &&
      [...bigActions].every((a) => a.getBoundingClientRect().right <= cardRect.right + 1) &&
      actionBox.scrollHeight > actionBox.clientHeight + 1 &&
      getComputedStyle(actionBox).overflowY === 'auto';
    const hubStack = host.querySelector('.aurora-toasts-left.aurora-toasts-bottom');
    out.hubPosition = !!hubStack && hubStack.contains(big);
    hub1.clear();
    hub1.show('History one', 'info', 0);
    hub1.show('History two', 'info', 0);
    hub1.clear();
    const hubHist = hub1.history();
    out.hubHistory = hubHist.length === 1 && hubHist[0].text === 'History two' &&
      hubHist[0].reason === 'clear';
    hub1.destroy();

    const hm = AuroraToasts.create({ container: host, timeOut: 0, history: 5 });
    let staleClicks = 0;
    hm.show('History action', 'info', 0, 'hist', { label: 'Old', onClick: () => { staleClicks++; } });
    hm.clear();
    const hist = hm.history();
    const hasFnOrNode = (value) => {
      if (typeof value === 'function') return true;
      if (value && value.nodeType) return true;
      if (Array.isArray(value)) return value.some(hasFnOrNode);
      if (value && typeof value === 'object') return Object.keys(value).some((k) => hasFnOrNode(value[k]));
      return false;
    };
    out.historyPlain = hist.length === 1 && !hasFnOrNode(hist) && hist[0].reason === 'clear' &&
      !!hist[0].action && hist[0].action.label === 'Old' && !('onClick' in hist[0].action);
    hist[0].text = 'Changed';
    hist[0].action.label = 'Changed';
    const histAgain = hm.history();
    out.historyImmune = histAgain[0].text === 'History action' && histAgain[0].action.label === 'Old';
    const replayed = hm.replay(0);
    await wait(30);
    const replayAction = replayed && replayed.querySelector('.aurora-toast-action');
    if (replayAction) replayAction.click();
    await wait(220);
    out.historyReplayPlain = !!replayed && staleClicks === 0 && !host.querySelector('.aurora-toast');
    out.historyBeforeDestroy = hm.history().length > 0;
    hm.destroy();
    out.historyAfterDestroy = hm.history().length === 0 && hm.replay(0) === null;

    const hubA = AuroraToasts.hub({ hub: 'owned', container: host, timeOut: 0, history: 5 });
    const hubB = AuroraToasts.hub({ hub: 'owned', container: host });
    hubA.show('Shared owned', 'info', 0);
    hubA.clear();
    hubA.release();
    const afterRelease = hubA.show('Still alive', 'info', 0);
    out.hubReleaseAlive = !!afterRelease && afterRelease.isConnected && hubB.history().length === 1;
    hubB.release();
    out.hubReleaseGone = hubB.history().length === 0 && hubB.show('Gone', 'info', 0) === null;

    const sepA = AuroraToasts.create({ container: host, timeOut: 0, history: 3 });
    const sepB = AuroraToasts.create({ container: host, timeOut: 0, history: 3 });
    sepA.show('Only A', 'info', 0);
    sepA.clear();
    sepB.show('Only B', 'info', 0);
    sepB.clear();
    sepA.destroy();
    out.onlyBHistory = sepB.history().length === 1 && sepB.history()[0].text === 'Only B';
    sepB.destroy();

    host.textContent = '';
    const actualVV = window.visualViewport;
    let fakeOk = false;
    try {
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: { height: 400, offsetTop: 0, addEventListener() {}, removeEventListener() {} }
      });
      fakeOk = !!window.visualViewport && window.visualViewport.height === 400;
    } catch (e) { fakeOk = false; }
    const vm = AuroraToasts.create({ container: host, position: 'bottom-right', timeOut: 0 });
    out.viewportCard = !!vm.show('Bottom', 'info');
    await wait(40);
    if (fakeOk) window.dispatchEvent(new Event('resize'));
    await wait(20);
    out.fakeOk = fakeOk;
    out.keyboard = document.documentElement.style.getPropertyValue('--aurora-toast-keyboard');
    out.vvh = document.documentElement.style.getPropertyValue('--aurora-toast-vvh');
    out.bottomOffset = getComputedStyle(host.querySelector('.aurora-toasts-bottom')).bottom;
    vm.destroy();
    host.parentNode.removeChild(host);
    if (fakeOk) {
      try { Object.defineProperty(window, 'visualViewport', { configurable: true, value: actualVV }); } catch (e) {}
    }
    out.clearedKeyboard = document.documentElement.style.getPropertyValue('--aurora-toast-keyboard');
    out.clearedVvh = document.documentElement.style.getPropertyValue('--aurora-toast-vvh');
    window.removeEventListener('unhandledrejection', onUnhandled);
    out.unhandled = unhandled;
    return out;
  });

  check('per-card priority protects pinned and error cards and low cards trim first',
    advanced.priority === 'Normal|Error' && advanced.lowGone && advanced.pinned && advanced.pinnedRepeat,
    JSON.stringify(advanced));
  check('per-card corner, compact mode and a hidden close button work; links are safe',
    advanced.special && advanced.closeHidden && advanced.closeIgnored && advanced.escapeIgnored &&
    advanced.apiClosed && advanced.link && advanced.linkDismissed, JSON.stringify(advanced));
  check('a tagged update moves one card and explicit card options override the old ones',
    advanced.taggedMoved && advanced.dismissibleRestored && advanced.dismissibleClosed,
    JSON.stringify(advanced));
  check('the promise helper shows loading, success with undo, error with retry and localised labels',
    advanced.loadingText === 'Please wait' && advanced.result === 'value' &&
    advanced.successText === 'Saved value' && advanced.undoLabel === 'Take it back' &&
    advanced.undone === 'value' && advanced.retryLabel === 'Again' && advanced.retried &&
    advanced.retryTagged && advanced.retryClosed, JSON.stringify(advanced));
  check('promise retry and formatter failures stay handled and show an error card',
    advanced.retryFailed && advanced.formatterFailure && advanced.errorFormatterFailure &&
    advanced.unhandled === 0, JSON.stringify(advanced));
  check('late promise results and reused tags do not revive or overwrite cards',
    advanced.lateAfterClose && advanced.lateErrorSkipped && advanced.reuseOldSkipped &&
    advanced.reuseNewShown && advanced.destroyedPromiseSkipped &&
    advanced.successCloseSkipped && advanced.errorCloseSkipped, JSON.stringify(advanced));
  check('history keeps plain snapshots, clears on destroy, and hubs stay separate',
    advanced.historyPlain && advanced.historyImmune && advanced.historyReplayPlain &&
    advanced.historyBeforeDestroy && advanced.historyAfterDestroy &&
    advanced.hubReleaseAlive && advanced.hubReleaseGone && advanced.onlyBHistory,
    JSON.stringify(advanced));
  check('the shared hub keeps its first options, wraps big action lists and tracks the visual keyboard',
    advanced.hubSame && advanced.hubPosition && advanced.hubHistory && advanced.bigActions &&
    advanced.viewportCard &&
    (advanced.fakeOk ? advanced.keyboard === '300px' && advanced.vvh === '400px' &&
      advanced.bottomOffset === '312px' : advanced.vvh === '700px') &&
    advanced.clearedKeyboard === '' && advanced.clearedVvh === '', JSON.stringify(advanced));

  const toastrEntries = await standalonePage.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const run = async (api) => {
      const seen = [];
      let clicks = 0, hiddenCount = 0;
      api.options.timeOut = 0;
      api.options.onShown = (card) => seen.push('shown:' + card.querySelector('.aurora-toast-text').textContent);
      api.options.onHidden = (card, reason) => { hiddenCount++; seen.push('hidden:' + reason); };
      api.options.onClick = () => { clicks++; };
      const card = api.success('Callback card');
      await wait(70);
      card.click();
      await wait(20);
      const closed = api.close(card);
      await wait(220);
      const other = api.info('Clear me');
      await wait(40);
      const cleared = api.clear();
      await wait(40);
      let repeatA = 0, repeatB = 0, repeatHidden = 0;
      const repeatCard = api.info('Repeat');
      api.info('Repeat', null, { onClick: () => { repeatA++; } });
      api.info('Repeat', null, { onClick: () => { repeatB++; }, onHidden: () => { repeatHidden++; } });
      repeatCard.click();
      await wait(20);
      const repeatClickOk = repeatA === 0 && repeatB === 1;
      const repeatClosed = api.close(repeatCard);
      await wait(20);
      const repeatHiddenOk = repeatHidden === 1;
      const beforeDisabled = clicks;
      const disabled = api.info('No callbacks', null, { onClick: null, onHidden: null });
      disabled.click();
      await wait(20);
      const disabledClickOk = clicks === beforeDisabled;
      const disabledClosed = api.close(disabled);
      await wait(20);
      const disabledHiddenOk = hiddenCount === 2;
      delete api.options.onShown;
      delete api.options.onHidden;
      delete api.options.onClick;
      api.destroy();
      return {
        shown: seen.filter((x) => x.startsWith('shown:')).length,
        hidden: seen.filter((x) => x === 'hidden:api').length,
        clearHidden: seen.filter((x) => x === 'hidden:clear').length,
        textOk: seen.includes('shown:Callback card'),
        clicks, closed, cleared, otherGone: !document.body.contains(other),
        repeatClickOk, repeatClosed, repeatHiddenOk, disabledClickOk, disabledClosed, disabledHiddenOk
      };
    };
    const globalResult = await run(window.toastr);
    delete window.toastr;
    const mod = await import('/AuroraToasts/aurora-toastr.mjs?cb=' + Date.now());
    const moduleResult = await run(mod.default);
    delete window.toastr;
    return { globalResult, moduleResult };
  });
  const toastrResultOk = (r) => r.shown >= 4 && r.hidden === 1 && r.clearHidden === 1 && r.textOk &&
    r.clicks === 1 && r.closed === true && r.cleared === 1 && r.otherGone &&
    r.repeatClickOk && r.repeatClosed === true && r.repeatHiddenOk &&
    r.disabledClickOk && r.disabledClosed === true && r.disabledHiddenOk;
  check('Toastr callbacks and close/clear returns work through the global and module entries',
    toastrResultOk(toastrEntries.globalResult) && toastrResultOk(toastrEntries.moduleResult),
    JSON.stringify(toastrEntries));

  const minPage = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const minErrs = [];
  minPage.on('pageerror', (e) => minErrs.push(e.message));
  await minPage.setContent('<!doctype html><html><head><link rel="stylesheet" href="' + BASE +
    '/AuroraToasts/dist/auroratoasts.min.css"></head><body></body></html>');
  await minPage.addScriptTag({ url: BASE + '/AuroraToasts/dist/auroratoasts.min.js' });
  await minPage.addScriptTag({ url: BASE + '/AuroraToasts/dist/aurora-toastr.min.js' });
  const minBrowser = await minPage.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const seen = [];
    let clicks = 0;
    window.toastr.options.timeOut = 0;
    window.toastr.options.onShown = () => seen.push('shown');
    window.toastr.options.onHidden = (card, reason) => seen.push('hidden:' + reason);
    window.toastr.options.onClick = () => { clicks++; };
    const card = window.toastr.success('Minified card');
    await wait(80);
    const bg = card && getComputedStyle(card).backgroundColor;
    card.click();
    await wait(20);
    const closed = window.toastr.close(card);
    await wait(220);
    const other = window.toastr.info('Clear min');
    await wait(40);
    const cleared = window.toastr.clear();
    const out = {
      bg, card: !!card && card.classList.contains('aurora-toast'),
      toastr: typeof window.toastr.info, seen: seen.join('|'), clicks, closed, cleared,
      otherGone: !document.body.contains(other)
    };
    window.toastr.destroy();
    return out;
  });
  await minPage.close();
  check('the minified scripts and stylesheet render a card in a browser and run callbacks',
    minErrs.length === 0 && minBrowser.card && minBrowser.toastr === 'function' &&
    minBrowser.bg === 'rgb(47, 125, 50)' &&
    minBrowser.seen === 'shown|hidden:api|shown|hidden:clear' &&
    minBrowser.clicks === 1 && minBrowser.closed === true && minBrowser.cleared === 1 &&
    minBrowser.otherGone, JSON.stringify({ minBrowser, minErrs }));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
  try { fs.unlinkSync(standaloneFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' toast checks pass');
process.exit(ok === total ? 0 : 1);
