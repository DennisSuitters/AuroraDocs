import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html');
const p = opened.page;
let exitCode = 0;
try {
  await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.create, { timeout: 10000 });
  const results = await p.evaluate(async () => {
    const themes = ['light', 'dark', 'hc'];
    const out = {};
    for (const theme of themes) {
      const host = document.createElement('div');
      host.id = 'contrast-' + theme;
      document.body.appendChild(host);
      const ed = await window.AuroraDocs.create('#' + host.id, { toolbar: ['bold'], theme });
      const status = ed.root.querySelector('.aurora-status');
      const bg = getComputedStyle(status).backgroundColor;
      const base = getComputedStyle(status).color;
      const dirtyEl = ed.root.querySelector('.aurora-dirty');
      dirtyEl.textContent = 'Unsaved';
      const dirty = getComputedStyle(dirtyEl).color;
      ed.notify('Saved', 'ok', 60000);
      const noticeOk = getComputedStyle(ed.statusLeft).color;
      ed.notify('Failed', 'error', 60000);
      const noticeError = getComputedStyle(ed.statusLeft).color;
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
        dirty: dirtyEl,
        limit: mk('aurora-limit', '12 of 500 Characters'),
        limitWarn: mk('aurora-limit is-warning', '450 of 500 Characters'),
        limitFull: mk('aurora-limit is-full', '500 of 500 Characters'),
        workflow: mk('aurora-workflow-badge', 'Draft', badgeCss),
        publishQueue: mk('aurora-pq-badge', '2', badgeCss),
        publishQueueStale: mk('aurora-pq-badge', '!', badgeCss + 'color:var(--aurora-dirty, #9a5200);')
      };
      const bgWalker = (el) => {
        let node = el;
        while (node && node.nodeType === 1) {
          const bgColor = getComputedStyle(node).backgroundColor;
          if (bgColor && bgColor !== 'transparent' && bgColor !== 'rgba(0, 0, 0, 0)') return bgColor;
          node = node.parentElement;
        }
        return 'rgb(255, 255, 255)';
      };
      const controls = {};
      for (const [name, el] of Object.entries(items)) {
        controls[name] = { fg: getComputedStyle(el).color, bg: bgWalker(el) };
      }
      controls.placeholder = { fg: getComputedStyle(input, '::placeholder').color, bg: getComputedStyle(input).backgroundColor };
      out[theme] = { bg, base, dirty, noticeOk, noticeError, controls };
    }
    return out;
  });
  const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const [r,g,bb] = m.slice(0,3).map(v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*r+0.7152*g+0.0722*bb; };
  const ratio = (a, c) => { const l1 = lum(a), l2 = lum(c); return ((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2); };
  let allOk = true;
  for (const [theme, data] of Object.entries(results)) {
    let themeOk = true;
    const check = (label, fg, bg) => {
      const r = +ratio(fg, bg);
      const ok = r >= 4.5;
      if (!ok) { themeOk = false; allOk = false; }
      console.log((ok ? 'PASS' : 'FAIL') + ' ' + theme + ' ' + label + ' ' + fg + ' on ' + bg + ' => ratio ' + r);
    };
    check('dirty colour', data.dirty, data.bg);
    check('status bar text', data.base, data.bg);
    check('notice ok', data.noticeOk, data.bg);
    check('notice error', data.noticeError, data.bg);
    for (const [name, pair] of Object.entries(data.controls)) check('status bar ' + name, pair.fg, pair.bg);
    console.log(themeOk ? 'PASS ' + theme + ' search and status controls meet 4.5:1' : 'FAIL ' + theme + ' status control contrast');
  }
  exitCode = allOk ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
