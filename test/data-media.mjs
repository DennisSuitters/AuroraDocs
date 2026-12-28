// Focused checks for the chart, data-table, image-annotate, QR preset, media-library, gallery
// and timeline additions. Self-contained: it serves the readable sources and a probe page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 800) : ''));
};

const core = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurora-modals.js', 'aurora-commands.js', 'aurora-extras.js'];
const plugins = [
  'content-index/aurora-content-index.js', 'chart/aurora-chart.js', 'data-table/aurora-data-table.js',
  'image-annotate/aurora-image-annotate.js', 'qr-code/aurora-qr-code.js',
  'media-library/aurora-media-library.js', 'gallery/aurora-gallery.js', 'timeline/aurora-timeline.js'
];
const PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>data media</title>'
  + '<link rel="stylesheet" href="/dist/auroradocs.min.css"><link rel="stylesheet" href="/plugins/gallery/aurora-gallery.css"></head><body>'
  + '<div id="host"></div>'
  + core.map((f) => '<script src="/js/' + f + '"></script>').join('')
  + '<script src="/vendor/aurorabox.min.js"></script>'
  + plugins.map((f) => '<script src="/plugins/' + f + '"></script>').join('')
  + '<script>window.ready = AuroraDocs.create("#host", { id: "data-media", iconPath: "/icons/", langPath: "/lang/",'
  + ' plugins: ["chart","data-table","image-annotate","qr-code","media-library","gallery","timeline"],'
  + ' pluginOptions: { mediaLibrary: { index: "/media-fixture/index.json" }, gallery: { items: ['
  + ' { id: "a", name: "A", src: "a.svg", alt: "Alt A" }, { id: "b", name: "B", src: "b.svg", alt: "Alt B" } ] } },'
  + ' initialContent: "<p>Start.</p>" }).then(function (ed) { window.ed = ed; return true; });</script></body></html>';

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  if (pathname === '/__data-media.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(PAGE);
    return;
  }
  if (pathname === '/media-fixture/index.json') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify([{ id: 'ok', name: 'Ok image', src: 'ok.svg', alt: 'A valid image', caption: 'A caption', width: 320, height: 200 }]));
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return;
  }
  const ext = path.extname(file);
  const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
});

let browser = null;
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(base + '/__data-media.html', { waitUntil: 'load' });
  await page.evaluate(() => window.ready);

  const result = await page.evaluate(async () => {
    const ed = window.ed;
    const out = {};
    const chart = ed.getPlugin('chart');
    const multi = { type: 'bar', title: 'Sales', labels: ['Q1', 'Q2'], series: [
      { name: 'North', values: [10, 20] }, { name: 'South', values: [15, 25] }],
      xTitle: 'Quarter', yTitle: 'Units', dataLabels: true };
    out.charts = ['bar', 'stacked', 'line', 'pie', 'doughnut', 'scatter'].map((type) => {
      const drawn = chart.draw({ ...multi, type });
      return { type, png: !!drawn && drawn.dataUrl.indexOf('data:image/png;base64,') === 0,
        series: drawn && drawn.series.length, labels: drawn && drawn.dataLabels,
        xTitle: drawn && drawn.xTitle };
    });
    const table = document.createElement('table');
    table.innerHTML = '<thead><tr><th>Month</th><th>Sales</th><th>Costs</th></tr></thead>'
      + '<tbody><tr><td>Jan</td><td>10</td><td>4</td></tr><tr><td>Feb</td><td>20</td><td>8</td></tr></tbody>';
    out.chartTable = chart.fromTableSeries(table);

    const dt = ed.getPlugin('data-table');
    const parsed = dt.parse('Name,Score\nAda,10\nBob,2\nCara,30');
    out.sort = dt.sortRows(parsed, 1, 'desc').rows.map((r) => r.join(':'));
    out.filter = dt.filterRows(parsed, 'bo').rows;
    ed.setHTML('<table class="plain"><tbody><tr><td>Old</td></tr></tbody></table>');
    const cell = ed.editable.querySelector('td');
    const range = document.createRange();
    range.setStart(cell.firstChild, 0);
    range.collapse(true);
    ed._setSelectionRange(range);
    ed.getPlugin('data-table').open();
    await new Promise((r) => setTimeout(r, 80));
    const dlg = document.querySelector('dialog[open]');
    const replace = dlg && [...dlg.querySelectorAll('label')].find((l) => /Replace the table/.test(l.textContent));
    if (dlg) {
      dlg.querySelector('textarea').value = 'Name;Score\nAda;10\nBob;20';
      dlg.querySelector('input[type="search"]').value = 'bob';
      dlg.querySelector('input[type="search"]').dispatchEvent(new Event('input', { bubbles: true }));
      if (replace) replace.querySelector('input').click();
      dlg.querySelector('.aurora-primary').click();
      await new Promise((r) => setTimeout(r, 200));
    }
    out.replaceTable = {
      replaceOffered: !!replace,
      tables: ed.editable.querySelectorAll('table').length,
      cls: ed.editable.querySelector('table') && ed.editable.querySelector('table').className,
      rows: [...ed.editable.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent).join(':'))
    };

    const qr = ed.getPlugin('qr-code');
    const wifi = qr.encodePreset('wifi', { ssid: 'Cafe;Guest', password: 'p:a"ss', security: 'WPA', hidden: true });
    out.qr = {
      wifi: qr.parsePreset(wifi),
      vcard: qr.parsePreset(qr.encodePreset('vcard', { name: 'Ada', org: 'Engines', email: 'ada@example.com', url: 'https://example.com' })),
      email: qr.parsePreset(qr.encodePreset('email', { to: 'ada@example.com', subject: 'Hi there', body: 'Body & more' })),
      sms: qr.encodePreset('sms', { phone: '+15551234', message: 'Hello' }),
      phone: qr.encodePreset('phone', { phone: '+15551234' })
    };

    ed.setHTML('<p>Media.</p>');
    ed.runCommand('mediaLibrary');
    await new Promise((r) => setTimeout(r, 120));
    const md = document.querySelector('dialog[open]');
    const item = md && md.querySelector('.aurora-media-item');
    if (item) item.click();
    const altInput = md && md.querySelector('input[aria-label="Alternative text"]');
    const capInput = md && md.querySelector('input[aria-label="Caption (optional)"]');
    if (altInput) altInput.value = 'Edited alt';
    if (capInput) capInput.value = 'Edited caption';
    if (md) md.querySelector('.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 180));
    out.media = (() => {
      const fig = ed.editable.querySelector('figure.ad-media');
      return fig ? { alt: fig.querySelector('img').alt, caption: (fig.querySelector('figcaption') || {}).textContent } : null;
    })();

    ed.setHTML('<p>Gallery.</p>');
    await ed.getPlugin('gallery').insert([{ id: 'a', alt: 'Edited A', caption: 'Cap A' }, 'b'], 'Overall', { layout: 'cols-2' });
    out.gallery = (() => {
      const fig = ed.editable.querySelector('figure.ad-gallery');
      return fig ? { cls: fig.className, attrs: [...fig.querySelectorAll('.ad-gallery-item')].map((c) => ({ alt: c.querySelector('img').alt, cap: (c.querySelector('figcaption') || {}).textContent || '' })) } : null;
    })();

    ed.setHTML('<p>Timeline.</p>');
    const tl = ed.getPlugin('timeline');
    const events = tl.parse('2024 | Launch | First | https://example.com/x\n2025 | Bad | Desc | javascript:alert(1)');
    const linked = tl.insert(events, { heading: 'Roadmap', variant: 'horizontal' });
    tl.insert([{ date: '2024', title: 'Milestone', body: 'Done', link: '/docs/launch.html' }], { variant: 'milestone' });
    const milestone = ed.editable.querySelector('.ad-timeline-milestone');
    out.timeline = {
      parsed: events,
      cls: linked.className,
      href: linked.querySelector('a.ad-timeline-link') && linked.querySelector('a.ad-timeline-link').getAttribute('href'),
      unsafe: !!linked.querySelector('a[href^="javascript"]'),
      marker: !!(milestone && milestone.querySelector('.ad-timeline-marker')),
      relative: milestone && milestone.querySelector('a.ad-timeline-link').getAttribute('href')
    };

    const ann = ed.getPlugin('image-annotate');
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+Xw7qWQAAAABJRU5ErkJggg==';
    const fig = await ann.build({ src: png, alt: 'One pixel', labels: [{ x: 50, y: 50, text: 'Centre' }], caption: 'Fig' });
    if (fig) document.body.appendChild(fig);
    out.annotate = fig ? {
      described: fig.querySelector('img').getAttribute('aria-describedby'),
      legendId: fig.querySelector('.ad-annotate-labels').id,
      href: fig.querySelector('.ad-annotate-labels a').getAttribute('href'),
      text: fig.querySelector('.ad-annotate-labels li').textContent,
      saved: ed.sanitize(fig.outerHTML)
    } : null;
    if (fig) fig.remove();
    return out;
  });

  check('chart draws grouped, stacked, line, pie, doughnut and scatter PNGs with series and labels',
    result.charts.every((c) => c.png && c.series === 2 && c.labels === true && c.xTitle === 'Quarter'),
    JSON.stringify(result.charts));
  check('chart reads multiple numeric series from a table',
    result.chartTable.labels.join(',') === 'Jan,Feb'
      && result.chartTable.series.map((s) => s.name).join(',') === 'Sales,Costs'
      && result.chartTable.series[1].values.join(',') === '4,8', JSON.stringify(result.chartTable));
  check('data-table sorts, filters and replaces an existing table from the dialog',
    result.sort.join(',') === 'Cara:30,Ada:10,Bob:2' && result.filter.length === 1
      && result.replaceTable.replaceOffered && result.replaceTable.tables === 1
      && result.replaceTable.cls === 'ad-data-table'
      && result.replaceTable.rows.join('/') === 'Bob:20', JSON.stringify({ sort: result.sort, filter: result.filter, replace: result.replaceTable }));
  check('QR presets encode and parse Wi-Fi, vCard, email, SMS and phone payloads',
    result.qr.wifi.type === 'wifi' && result.qr.wifi.ssid === 'Cafe;Guest'
      && result.qr.wifi.password === 'p:a"ss' && result.qr.wifi.hidden === true
      && result.qr.vcard.name === 'Ada' && result.qr.vcard.org === 'Engines'
      && result.qr.email.to === 'ada@example.com' && result.qr.email.body === 'Body & more'
      && result.qr.sms === 'SMSTO:+15551234:Hello' && result.qr.phone === 'tel:+15551234',
    JSON.stringify(result.qr));
  check('media-library picker edits alt text and caption before inserting',
    result.media && result.media.alt === 'Edited alt' && result.media.caption === 'Edited caption',
    JSON.stringify(result.media));
  check('gallery applies layout and per-item alt/caption overrides',
    result.gallery && /ad-gallery-cols-2/.test(result.gallery.cls)
      && result.gallery.attrs[0].alt === 'Edited A' && result.gallery.attrs[0].cap === 'Cap A'
      && result.gallery.attrs[1].alt === 'Alt B', JSON.stringify(result.gallery));
  check('timeline supports horizontal and milestone styles with safe event links',
    /ad-timeline-horizontal/.test(result.timeline.cls) && result.timeline.href === 'https://example.com/x'
      && result.timeline.unsafe === false && result.timeline.marker && result.timeline.relative === '/docs/launch.html'
      && result.timeline.parsed[0].link === 'https://example.com/x', JSON.stringify(result.timeline));
  check('annotation legend links to the image and survives sanitising',
    result.annotate && result.annotate.described.indexOf(result.annotate.legendId) >= 0
      && result.annotate.href === '#' + result.annotate.legendId.replace(/-legend$/, '-img')
      && result.annotate.text === 'Centre' && /aria-describedby/.test(result.annotate.saved),
    JSON.stringify(result.annotate));
  check('no page errors', errors.length === 0, errors.join('; '));
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
console.log(ok + '/' + total + ' data and media plugin checks pass');
process.exit(ok === total ? 0 : 1);
