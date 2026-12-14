// Toast notifications (options.toasts): notify() messages appear as corner cards in the Toastr
// style when the option is on, the status bar keeps them when it is off, and the cards respect
// their timeout, their count limit, the close button, HTML in a message and destroy(). Each of the
// four corners keeps its own stack, an editor keeps its own theme on its cards, a hidden tab stops
// the countdown, a short screen gives each corner half the page, a phone width gives each corner the
// whole page, and the last toasts editor takes the live region away. The fills and the corner radius are custom properties, and each theme's
// four cards keep 4.5:1 text contrast.
// The announcement goes into one live region that is on the page before any card, so a screen reader
// sees a changed region rather than a region that arrived with its text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const probeFile = path.join(ROOT, '_toasts-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>toasts</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="plain"><p>Plain</p></div><div id="one"><p>One</p></div><div id="two"><p>Two</p></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script>AuroraDocs.create(document.getElementById("plain"), { plugins: [] })' +
  '.then(function (ed) { window.plain = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("one"), { plugins: [], toasts: { max: 2, timeOut: 0 } })' +
  '.then(function (ed) { window.one = ed; });</script>' +
  '<script>AuroraDocs.create(document.getElementById("two"), { plugins: [], toasts: { position: "bottom-right", timeOut: 300 } })' +
  '.then(function (ed) { window.two = ed; });</script>' +
  '</body></html>');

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

  // The live region is created with the editor, so it is there before the first card.
  const live = await p.evaluate(() => {
    const nodes = document.querySelectorAll('.aurora-toasts-live');
    const l = nodes[0];
    const cs = l && getComputedStyle(l);
    return {
      count: nodes.length,
      role: l && l.getAttribute('role'),
      polite: l && l.getAttribute('aria-live'),
      text: l && l.textContent,
      cards: document.querySelectorAll('.aurora-toast').length,
      size: cs && cs.width, display: cs && cs.display, clip: cs && cs.clipPath, overflow: cs && cs.overflow
    };
  });
  check('one live region is on the page before any card appears',
    live.count === 1 && live.cards === 0 && live.role === 'status' && live.polite === 'polite' &&
    live.text === '', JSON.stringify(live));
  check('the live region is visually hidden but still rendered',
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
    const l = document.querySelector('.aurora-toasts-live');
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
    window.one.notify('Second of two', 'error');
    await new Promise((r) => setTimeout(r, 200));
    const l = document.querySelector('.aurora-toasts-live');
    return { lines: [...l.children].map((n) => n.textContent), atomic: l.getAttribute('aria-atomic') };
  });
  check('two messages in the same moment are two lines in the region',
    burst.lines.slice(-2).join('|') === 'First of two|Second of two' && burst.atomic === null, JSON.stringify(burst));

  // An error is announced as an alert, and the types have their own colour.
  const err = await p.evaluate(async () => {
    window.one.notify('Save failed', 'error');
    await new Promise((r) => setTimeout(r, 60));
    const card = document.querySelector('.aurora-toast-error');
    return {
      count: document.querySelectorAll('.aurora-toast').length,
      alert: card ? card.getAttribute('role') : 'missing',
      bg: card && getComputedStyle(card).backgroundColor
    };
  });
  check('an error is a card in the error colour, with no live role of its own',
    err.count === 2 && err.alert === null && err.bg === 'rgb(163, 42, 36)', JSON.stringify(err));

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
  check('the last editor with toasts takes the live region away', still.regions === 0 && !still.text,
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
    low.bottomGap >= 10 && low.bottomGap <= 14 && corners.regions === 1, JSON.stringify(corners));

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
    shared.regions === 1 &&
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

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* a failed run may have removed it */ }
}

console.log(ok + '/' + total + ' toast checks pass');
process.exit(ok === total ? 0 : 1);
