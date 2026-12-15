// Toast notifications (options.toasts): notify() messages appear as corner cards in the Toastr
// style when the option is on, and the status bar keeps them when it is off. The cards come from the
// standalone project in vendors/aurora-toasts, which also works on a page with no editor. Checks
// cover the four corners and their shared stacks, the smallest shared cap, theme and direction
// repaint, timeouts and the countdown line, hover, focus and hidden-tab pauses, touch, the close,
// action and closeToast paths, repeat counts, the polite status and assertive alert regions, theme
// contrast, and the standalone manager API.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const require = createRequire(import.meta.url);
const standaloneApi = require('../vendors/aurora-toasts/aurora-toasts.js');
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
  '<script src="/vendors/aurora-toasts/aurora-toasts.js"></script>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script>AuroraDocs.create(document.getElementById("plain"), { plugins: [] })' +
  '.then(function (ed) { window.plain = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("one"), { plugins: [], toasts: { max: 2, timeOut: 0 } })' +
  '.then(function (ed) { window.one = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("two"), { plugins: [], toasts: { position: "bottom-right", timeOut: 300 } })' +
  '.then(function (ed) { window.two = ed; });</script>' +
  '</body></html>');
fs.writeFileSync(standaloneFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>standalone toasts</title><link rel="stylesheet" href="/vendors/aurora-toasts/aurora-toasts.css">' +
  '</head><body><script src="/vendors/aurora-toasts/aurora-toasts.js"></script></body></html>');

check('the standalone toast project exposes its API in CommonJS',
  !!standaloneApi && typeof standaloneApi.create === 'function' &&
  standaloneApi.sides.join('|') === 'top-right|bottom-right|top-left|bottom-left' &&
  typeof standaloneApi.version === 'string', JSON.stringify(Object.keys(standaloneApi || {})));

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
    !!lightCard && lightCard.theme === '' && lightCard.radius === '6px' &&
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
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r, 500));
    const afterShow = document.querySelectorAll('.aurora-toast').length;
    delete document.hidden;
    ed.destroy();
    host.parentNode.removeChild(host);
    return { whileHidden, afterShow };
  });
  check('a card in a hidden tab waits, then counts down when the page is shown',
    hidden.whileHidden === 1 && hidden.afterShow === 0, JSON.stringify(hidden));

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
    cleared.isCard && cleared.before === 2 && cleared.dropped === 2 && cleared.after === 0 &&
    cleared.hosts === 0, JSON.stringify(cleared));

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
  const forced = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 0 } });
    ed.notify('System colours', 'ok');
    await new Promise((r) => setTimeout(r, 80));
    const cs = getComputedStyle(document.querySelector('.aurora-toast'));
    const out = { width: cs.borderTopWidth, style: cs.borderTopStyle, bg: cs.backgroundColor, fg: cs.color };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  await p.emulateMedia({ forcedColors: 'none' });
  check('forced colours give a card an edge and the system colours',
    forced.width === '1px' && forced.style === 'solid' && forced.bg === 'rgb(255, 255, 255)' &&
    forced.fg === 'rgb(0, 0, 0)', JSON.stringify(forced));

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
    ed.notify('Tap the close button', 'info');
    await new Promise((r) => setTimeout(r, 80));
    const box = document.querySelector('.aurora-toast-close').getBoundingClientRect();
    const out = {
      width: Math.round(box.width), height: Math.round(box.height),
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
  check('a touch screen gives the close button a 44 px target',
    touch.coarse && touch.width === 44 && touch.height === 44, JSON.stringify(touch));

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
    const out = { count: cards.length, hc, cleared };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  check('existing cards repaint on a theme or direction change',
    repainted.count === 2 && repainted.hc && repainted.cleared, JSON.stringify(repainted));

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

  // Under reduced motion the countdown line is hidden.
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const calm = await p.evaluate(async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { plugins: [], toasts: { timeOut: 1000 } });
    ed.notify('Timed card', 'info');
    await new Promise((r) => setTimeout(r, 60));
    const progress = document.querySelector('.aurora-toast-progress');
    const out = {
      display: progress && getComputedStyle(progress).display,
      cards: document.querySelectorAll('.aurora-toast').length
    };
    ed.destroy();
    host.parentNode.removeChild(host);
    return out;
  });
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  check('the countdown line hides under reduced motion',
    calm.display === 'none' && calm.cards === 1, JSON.stringify(calm));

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
  await standalonePage.close();
  check('the standalone toast project works without the editor',
    !standalone.hasEditor && standaloneErrs.length === 0 &&
    /(^| )aurora-toast-success( |$)/.test(standalone.cardClass || '') &&
    /(^| )aurora-theme-dark( |$)/.test(standalone.cardClass || '') &&
    standalone.text === 'Standalone message' && standalone.closeLabel === 'Dismiss' &&
    /aurora-toasts-bottom/.test(standalone.hostClass || '') &&
    /aurora-toasts-left/.test(standalone.hostClass || '') &&
    standalone.live === 'Standalone message' && standalone.alertRole === 'alert' &&
    standalone.closeMiss === false && standalone.clear === 1 &&
    standalone.cards === 0 && standalone.regions === 2 && standalone.regionsAfter === 0,
    JSON.stringify({ ...standalone, errors: standaloneErrs }));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
  try { fs.unlinkSync(standaloneFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' toast checks pass');
process.exit(ok === total ? 0 : 1);
