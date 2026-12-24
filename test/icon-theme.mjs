// Browser checks for toolbar icon visibility in the three built-in themes and for right-to-left
// mirroring of directional action icons. Runs standalone: it starts a local static server when
// AD_BASE is not set.
import fs from 'node:fs';
import { launchBrowser, startServer } from './lib/browser.mjs';

const mirrorIcons = JSON.parse(fs.readFileSync(new URL('../icons/names.json', import.meta.url), 'utf8')).mirror || [];

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 1800) : ''));
};

let browser = null;
let server = null;
try {
  server = await startServer();
  browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.base + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });
  await page.waitForFunction(() => {
    const root = document.querySelector('#editor-top .aurora');
    if (!root) return false;
    const bold = root.querySelector('.aurora-toolbar [data-cmd="bold"] .aurora-icon svg');
    const undo = root.querySelector('.aurora-toolbar [data-cmd="undo"] .aurora-icon svg');
    return !!(bold && undo);
  }, null, { timeout: 15000 });

  for (const theme of ['light', 'dark', 'hc']) {
    await page.evaluate((t) => window.auroraEditors.top.setTheme(t), theme);
    await page.waitForTimeout(180);
    const report = await page.evaluate(() => {
      const root = document.querySelector('#editor-top .aurora');
      const parse = (value) => {
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(String(value || ''));
        return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
      };
      const over = (fg, bg) => ({
        r: fg.r * fg.a + bg.r * (1 - fg.a),
        g: fg.g * fg.a + bg.g * (1 - fg.a),
        b: fg.b * fg.a + bg.b * (1 - fg.a),
        a: 1
      });
      const lum = (c) => {
        const channel = (v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
      };
      const ratio = (a, b) => {
        const la = lum(a), lb = lum(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
      };
      const backgroundOf = (el) => {
        const layers = [];
        let node = el;
        while (node && node.nodeType === 1) {
          const color = parse(getComputedStyle(node).backgroundColor);
          if (color && color.a > 0) layers.push(color);
          node = node.parentElement;
        }
        let bg = { r: 255, g: 255, b: 255, a: 1 };
        for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
        return bg;
      };
      const items = [];
      const buttons = Array.from(root.querySelectorAll('.aurora-toolbar .aurora-btn.has-icon'));
      for (const btn of buttons) {
        const svg = btn.querySelector('.aurora-icon svg');
        if (!svg) continue;
        const rect = btn.getBoundingClientRect();
        if (!(rect.width > 0 && rect.height > 0) || btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
        const bg = backgroundOf(btn);
        const colors = [];
        const shapes = Array.from(svg.querySelectorAll('path,circle,rect,line,polyline,polygon,ellipse'));
        for (const shape of shapes) {
          for (const prop of ['fill', 'stroke']) {
            const value = getComputedStyle(shape)[prop];
            if (!value || value === 'none' || /rgba\([^)]*,\s*0\)$/.test(value)) continue;
            // SVG's default fill is black; a stroked open path with no fill attribute paints no
            // fill area, so it must not be counted as a black toolbar icon colour.
            if (prop === 'fill' && value === 'rgb(0, 0, 0)' && shape.tagName.toLowerCase() === 'path'
              && !shape.hasAttribute('fill') && !shape.hasAttribute('style')
              && !/z/i.test(shape.getAttribute('d') || '')) continue;
            const color = parse(value);
            if (!color || color.a === 0) continue;
            const painted = over(color, bg);
            colors.push({ prop, value, ratio: ratio(painted, bg) });
          }
        }
        if (!colors.length) continue;
        const worst = colors.reduce((a, b) => (b.ratio < a.ratio ? b : a));
        items.push({
          cmd: btn.getAttribute('data-cmd') || btn.getAttribute('aria-label') || '?',
          ratio: Math.round(worst.ratio * 100) / 100,
          color: worst.value,
          bg: 'rgb(' + Math.round(bg.r) + ', ' + Math.round(bg.g) + ', ' + Math.round(bg.b) + ')'
        });
      }
      return { count: items.length, failures: items.filter((it) => it.ratio < 3) };
    });
    check('toolbar icons keep 3:1 contrast in the ' + theme + ' theme',
      report.count >= 20 && report.failures.length === 0,
      JSON.stringify({ count: report.count, failures: report.failures.slice(0, 10) }));
  }

  // Every icon flagged in icons/names.json mirrors for right-to-left pages and editors;
  // unflagged icons do not.
  const mirroredCommands = mirrorIcons.length ? mirrorIcons : ['undo', 'redo', 'indent', 'outdent'];
  const rtl = await page.evaluate(async (flagged) => {
    const ed = window.auroraEditors.top;
    ed.setTheme('light');
    await new Promise((resolve) => setTimeout(resolve, 120));
    const read = (cmd) => {
      const svg = document.querySelector('#editor-top .aurora-toolbar [data-cmd="' + cmd + '"] .aurora-icon svg');
      if (!svg) return null;
      return { mirror: svg.getAttribute('data-mirror'), transform: getComputedStyle(svg).transform };
    };
    const readAll = () => {
      const out = {};
      flagged.forEach((cmd) => { out[cmd] = read(cmd); });
      out.bold = read('bold');
      return out;
    };
    const ltr = readAll();
    ed.root.setAttribute('dir', 'rtl');
    await new Promise((resolve) => setTimeout(resolve, 80));
    const editorRtl = readAll();
    ed.root.removeAttribute('dir');
    document.documentElement.setAttribute('dir', 'rtl');
    await new Promise((resolve) => setTimeout(resolve, 80));
    const pageRtl = readAll();
    document.documentElement.removeAttribute('dir');
    return { ltr, editorRtl, pageRtl, flagged };
  }, mirroredCommands);
  const flipped = (item) => item && item.mirror === 'true' && /^matrix\(-1,\s*0,\s*0,\s*1,\s*0,\s*0\)$/.test(item.transform);
  const upright = (item) => item && item.mirror === 'true' && item.transform === 'none';
  const allFound = (map) => rtl.flagged.every((cmd) => map[cmd]);
  check('directional icons do not mirror in a left-to-right editor',
    allFound(rtl.ltr) && rtl.flagged.every((cmd) => upright(rtl.ltr[cmd]))
      && rtl.ltr.bold && rtl.ltr.bold.mirror === null && rtl.ltr.bold.transform === 'none',
    JSON.stringify(rtl.ltr));
  check('every icon in the mirror manifest mirrors in a right-to-left editor while bold stays upright',
    allFound(rtl.editorRtl) && rtl.flagged.every((cmd) => flipped(rtl.editorRtl[cmd]))
      && rtl.editorRtl.bold && rtl.editorRtl.bold.mirror === null && rtl.editorRtl.bold.transform === 'none',
    JSON.stringify({ flagged: rtl.flagged, editorRtl: rtl.editorRtl }));
  check('every icon in the mirror manifest mirrors when the page is right-to-left',
    allFound(rtl.pageRtl) && rtl.flagged.every((cmd) => flipped(rtl.pageRtl[cmd]))
      && rtl.pageRtl.bold && rtl.pageRtl.bold.mirror === null && rtl.pageRtl.bold.transform === 'none',
    JSON.stringify({ flagged: rtl.flagged, pageRtl: rtl.pageRtl }));
  check('the theme and mirroring checks raise no page error', errors.length === 0, errors.join(' | '));
} finally {
  if (browser) await browser.close();
  if (server) await server.close();
}
console.log(ok + '/' + total + ' icon theme checks pass');
process.exit(ok === total ? 0 : 1);
