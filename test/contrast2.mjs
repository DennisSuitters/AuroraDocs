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
  exitCode = okLight && okDark && noticesOk ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
