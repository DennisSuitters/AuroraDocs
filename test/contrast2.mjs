import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html');
const p = opened.page;
let exitCode = 0;
try {
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r,g,bb] = m.slice(0,3).map(v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*r+0.7152*g+0.0722*bb; };
  const ratio = (a, c) => { const l1 = lum(a), l2 = lum(c); return ((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2); };
  const light = await p.evaluate(() => { const ed = window.auroraEditors.top; return { fg: getComputedStyle(ed.root.querySelector('.aurora-dirty')).color, bg: getComputedStyle(ed.root.querySelector('.aurora-status')).backgroundColor }; });
  console.log('light theme   dirty', light.fg, 'on', light.bg, '=> ratio', ratio(light.fg, light.bg));
  const dark = await p.evaluate(() => { const host = document.createElement('div'); host.id = 'dk'; document.body.appendChild(host);
    return window.AuroraDocs.create('#dk', { toolbar: ['bold'], theme: 'dark' }).then(ed => { const f = getComputedStyle(ed.root.querySelector('.aurora-dirty')).color; const bg = getComputedStyle(ed.root.querySelector('.aurora-status')).backgroundColor; return { fg: f, bg }; }); });
  console.log('dark theme    dirty', dark.fg, 'on', dark.bg, '=> ratio', ratio(dark.fg, dark.bg));
  const okLight = +ratio(light.fg, light.bg) >= 4.5, okDark = +ratio(dark.fg, dark.bg) >= 4.5;
  console.log(okLight && okDark ? 'PASS dirty colour meets 4.5:1 in both themes' : 'FAIL dirty colour contrast');
  const darkNotice = await p.evaluate(() => { const ed = window.AuroraDocs.get('#dk');
    const bg = getComputedStyle(ed.root.querySelector('.aurora-status')).backgroundColor;
    ed.notify('Saved', 'ok', 60000); const ok = getComputedStyle(ed.statusLeft).color;
    ed.notify('Failed', 'error', 60000); const err = getComputedStyle(ed.statusLeft).color;
    return { bg, ok, err, text: getComputedStyle(ed.statusLeft.parentNode.querySelector('.aurora-extra')).color, base: getComputedStyle(ed.root.querySelector('.aurora-status')).color }; });
  const okRatio = +ratio(darkNotice.ok, darkNotice.bg), errRatio = +ratio(darkNotice.err, darkNotice.bg), baseRatio = +ratio(darkNotice.base, darkNotice.bg);
  console.log('dark theme    notice ok', darkNotice.ok, '=> ratio', okRatio, '| error', darkNotice.err, '=> ratio', errRatio, '| bar text => ratio', baseRatio);
  const noticesOk = okRatio >= 4.5 && errRatio >= 4.5 && baseRatio >= 4.5;
  console.log(noticesOk ? 'PASS dark notice and status text meet 4.5:1' : 'FAIL dark notice contrast');
  const darkBar = await p.evaluate(async () => {
    const ed = window.AuroraDocs.get('#dk');
    ed.openSearch('content');
    await new Promise((resolve) => setTimeout(resolve, 120));
    const bar = ed.root.querySelector('.aurora-search-bar');
    const input = bar.querySelector('input:not([type="checkbox"])');
    const mk = (cls, text, css) => {
      const el = document.createElement('span');
      el.className = cls;
      el.textContent = text;
      if (css) el.style.cssText = css;
      ed.statusExtra.appendChild(el);
      return el;
    };
    const badgeCss = 'font-size:12px;padding:0 .35rem;border-radius:999px;border:1px solid currentColor;';
    const items = {
      count: bar.querySelector('.aurora-search-count'),
      label: bar.querySelector('label'),
      button: bar.querySelector('button'),
      input,
      wordcount: ed.root.querySelector('.aurora-wordcount'),
      extra: ed.statusExtra,
      profile: ed.root.querySelector('.aurora-profile-badge'),
      dirty: ed.root.querySelector('.aurora-dirty'),
      limit: mk('aurora-limit', '12 of 500 Characters'),
      limitWarn: mk('aurora-limit is-warning', '450 of 500 Characters'),
      limitFull: mk('aurora-limit is-full', '500 of 500 Characters'),
      workflow: mk('aurora-workflow-badge', 'Draft', badgeCss),
      publishQueue: mk('aurora-pq-badge', '2', badgeCss),
      publishQueueStale: mk('aurora-pq-badge', '!', badgeCss + 'color:var(--aurora-dirty, #9a5200);')
    };
    ed.root.querySelector('.aurora-dirty').textContent = 'Unsaved';
    const out = {};
    const bgWalker = (el) => {
      let node = el;
      while (node && node.nodeType === 1) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') return bg;
        node = node.parentElement;
      }
      return 'rgb(255, 255, 255)';
    };
    for (const [name, el] of Object.entries(items)) {
      out[name] = { fg: getComputedStyle(el).color, bg: bgWalker(el) };
    }
    out.placeholder = { fg: getComputedStyle(input, '::placeholder').color, bg: getComputedStyle(input).backgroundColor };
    return out;
  });
  let barOk = true;
  for (const [name, pair] of Object.entries(darkBar)) {
    const r = +ratio(pair.fg, pair.bg);
    const ok = r >= 4.5;
    if (!ok) barOk = false;
    console.log((ok ? 'PASS' : 'FAIL') + ' dark status bar ' + name + ' ' + pair.fg + ' on ' + pair.bg + ' => ratio ' + r);
  }
  console.log(barOk ? 'PASS dark search and status controls meet 4.5:1' : 'FAIL dark status control contrast');
  exitCode = okLight && okDark && noticesOk && barOk ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
