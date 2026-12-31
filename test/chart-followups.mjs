// Chart follow-ups: SVG output and format persistence, all series drawn for pie, doughnut and
// scatter, and the data table beside each new chart by default. Loads the readable plugin source.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 700) : ''));
};

const probeFile = path.join(ROOT, '_chart-followups-test.html');
const scripts = ['auroradocs.js', 'aurora-format.js', 'aurora-sanitize.js', 'aurora-tables.js',
  'aurora-col-resize.js', 'aurora-ui.js', 'aurorabox.min.js', 'aurora-modals.js',
  'aurora-commands.js', 'aurora-extras.js'];
fs.writeFileSync(probeFile, '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<title>chart followups</title><link rel="stylesheet" href="/css/auroradocs.css"></head><body>' +
  '<div id="host"><p>Chart.</p></div><div id="svg-host"></div><div id="notable-host"></div>' +
  scripts.map((f) => '<script src="/js/' + f + '"></script>').join('') +
  '<script src="/plugins/chart/aurora-chart.js"></script>' +
  '<script>Promise.all([' +
  'AuroraDocs.create(document.getElementById("host"), { plugins: ["chart"] }),' +
  'AuroraDocs.create(document.getElementById("svg-host"), { plugins: ["chart"], pluginOptions: { chart: { format: "svg" } } }),' +
  'AuroraDocs.create(document.getElementById("notable-host"), { plugins: ["chart"], pluginOptions: { chart: { dataTable: false } } })' +
  ']).then(function (eds) { window.ed = eds[0]; window.edSvg = eds[1]; window.edNoTable = eds[2]; return true; });</script></body></html>');

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/_chart-followups-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.ed && window.edSvg && window.edNoTable, null, { timeout: 10000 });

  const draws = await p.evaluate(() => {
    const decode = (url) => {
      const m = /^data:image\/svg\+xml;base64,(.*)$/.exec(String(url || ''));
      if (!m) return '';
      const bin = atob(m[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    };
    const rows = [{ label: 'Q1', value: 10 }, { label: 'Q2', value: 20 }];
    const chart = window.ed.getPlugin('chart');
    const png = chart.draw(rows, 'bar', 'Rows');
    const svg = chart.draw(rows, 'bar', 'Vector', { format: 'svg', colors: ['#123456', '#abcdef'] });
    const colours = chart.draw(rows, 'bar', 'Colours', ['#112233']);
    const fromOption = window.edSvg.getPlugin('chart').draw(rows, 'line', 'Option', { format: undefined });
    const svgText = decode(svg && svg.dataUrl);
    const tpl = document.createElement('template');
    tpl.innerHTML = svgText;
    const parsed = tpl.content.querySelector('svg');
    const broken = /parsererror/i.test(tpl.innerHTML);
    const escaped = chart.draw(rows, 'bar', 'A & <B>', { format: 'svg' });
    const escapedText = decode(escaped && escaped.dataUrl);
    const escapedTpl = document.createElement('template');
    escapedTpl.innerHTML = escapedText;
    const escapedSvg = escapedTpl.content.querySelector('svg');
    return {
      png: { prefix: png && png.dataUrl.slice(0, 22), format: png && png.format, alt: png && png.alt },
      svg: {
        prefix: svg && svg.dataUrl.slice(0, 26), format: svg && svg.format, alt: svg && svg.alt,
        text: svgText, parsed: !!parsed, broken,
        viewBox: parsed ? parsed.getAttribute('viewBox') : '',
        xmlns: parsed ? parsed.getAttribute('xmlns') : '',
        role: parsed ? parsed.getAttribute('role') : '',
        title: parsed && parsed.querySelector('title') ? parsed.querySelector('title').textContent : '',
        escapedTitle: escapedSvg && escapedSvg.querySelector('title') ? escapedSvg.querySelector('title').textContent : '',
        escapedMarkup: /<title>A &amp; &lt;B&gt;<\/title>/.test(escapedText)
      },
      colours: { prefix: colours && colours.dataUrl.slice(0, 22), format: colours && colours.format },
      optionSvg: { prefix: fromOption && fromOption.dataUrl.slice(0, 26), format: fromOption && fromOption.format }
    };
  });
  check('draw() still returns a PNG data URL by default',
    draws.png.prefix === 'data:image/png;base64,' && draws.png.format === 'png'
      && /Rows/.test(draws.png.alt || ''), JSON.stringify(draws.png));
  check('draw() with { format: "svg" } returns a decodable SVG image with its geometry and text',
    draws.svg.prefix === 'data:image/svg+xml;base64,' && draws.svg.format === 'svg'
      && draws.svg.parsed && !draws.svg.broken && draws.svg.xmlns === 'http://www.w3.org/2000/svg'
      && draws.svg.viewBox === '0 0 1280 720' && /<rect/.test(draws.svg.text)
      && />Vector</.test(draws.svg.text) && /#123456/.test(draws.svg.text),
    JSON.stringify({ prefix: draws.svg.prefix, format: draws.svg.format, parsed: draws.svg.parsed,
      broken: draws.svg.broken, viewBox: draws.svg.viewBox, start: draws.svg.text.slice(0, 200) }));
  check('SVG output exposes role img and an escaped title',
    draws.svg.role === 'img' && draws.svg.title === 'Vector'
      && draws.svg.escapedTitle === 'A & <B>' && draws.svg.escapedMarkup,
    JSON.stringify({ role: draws.svg.role, title: draws.svg.title,
      escapedTitle: draws.svg.escapedTitle, escapedMarkup: draws.svg.escapedMarkup }));
  check('draw() with a colours array as the 4th argument still returns PNG',
    draws.colours.prefix === 'data:image/png;base64,' && draws.colours.format === 'png',
    JSON.stringify(draws.colours));
  check('the chart format option defaults new charts to SVG',
    draws.optionSvg.prefix === 'data:image/svg+xml;base64,' && draws.optionSvg.format === 'svg',
    JSON.stringify(draws.optionSvg));

  const multi = await p.evaluate(() => {
    const decode = (url) => {
      const m = /^data:image\/svg\+xml;base64,(.*)$/.exec(String(url || ''));
      if (!m) return '';
      const bin = atob(m[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    };
    const chart = window.ed.getPlugin('chart');
    const base = { title: 'Share', labels: ['A', 'B', 'C'] };
    const pieSeries = [
      { name: 'North', values: [1, 2, 3] },
      { name: 'South', values: [3, 1, 2] }
    ];
    const pie = chart.draw({ ...base, type: 'pie', labels: base.labels, series: pieSeries },
      null, null, { format: 'svg' });
    const pieOne = chart.draw({ ...base, type: 'pie', labels: base.labels,
      series: [{ name: 'Only', values: [1, 2, 3] }] }, null, null, { format: 'svg' });
    const doughnut = chart.draw({ ...base, type: 'doughnut', labels: base.labels, series: pieSeries },
      null, null, { format: 'svg' });
    const scatter = chart.draw({
      title: 'Points', type: 'scatter', labels: ['P1', 'P2', 'P3'],
      series: [
        { name: 'X', values: [1, 2, 3] },
        { name: 'Alpha', values: [2, 4, 1] },
        { name: 'Beta', values: [5, 2, 6] }
      ]
    }, null, null, { format: 'svg' });
    const scatterTwo = chart.draw({
      title: 'Pair', type: 'scatter', labels: ['P1', 'P2'],
      series: [{ name: 'X', values: [1, 2] }, { name: 'Y', values: [4, 5] }]
    }, null, null, { format: 'svg' });
    const pieText = decode(pie && pie.dataUrl);
    const oneText = decode(pieOne && pieOne.dataUrl);
    const doughnutText = decode(doughnut && doughnut.dataUrl);
    const scatterText = decode(scatter && scatter.dataUrl);
    const twoText = decode(scatterTwo && scatterTwo.dataUrl);
    const fills = (text) => new Set((text.match(/fill="#[0-9a-f]{6}"/gi) || [])).size;
    const paths = (text) => (text.match(/<path /g) || []).length;
    return {
      pie: { format: pie && pie.format, series: pie && pie.series.length, text: pieText,
        alt: pie && pie.alt, oneText, pieFills: fills(pieText), oneFills: fills(oneText),
        piePaths: paths(pieText), onePaths: paths(oneText) },
      doughnut: { text: doughnutText, series: doughnut && doughnut.series.length },
      scatter: { text: scatterText, series: scatter && scatter.series.length, alt: scatter && scatter.alt },
      scatterTwo: { text: twoText, series: scatterTwo && scatterTwo.series.length }
    };
  });
  check('pie with several series draws one pie per series and names each one',
    multi.pie.format === 'svg' && multi.pie.series === 2 && /<svg/.test(multi.pie.text)
      && /North/.test(multi.pie.text) && /South/.test(multi.pie.text)
      && !/South/.test(multi.pie.oneText) && /Only/.test(multi.pie.text) === false
      && multi.pie.piePaths > multi.pie.onePaths
      && /North/.test(multi.pie.alt || '') && /South/.test(multi.pie.alt || ''),
    JSON.stringify({ series: multi.pie.series, paths: multi.pie.piePaths, one: multi.pie.onePaths,
      hasNorth: /North/.test(multi.pie.text), hasSouth: /South/.test(multi.pie.text),
      alt: multi.pie.alt }));
  check('doughnut with several series draws every series too',
    multi.doughnut.series === 2 && /North/.test(multi.doughnut.text) && /South/.test(multi.doughnut.text)
      && /<path/.test(multi.doughnut.text),
    JSON.stringify({ series: multi.doughnut.series, text: multi.doughnut.text.slice(0, 300) }));
  check('scatter with three series plots every Y series with its own legend and labels',
    multi.scatter.series === 3 && /Alpha/.test(multi.scatter.text) && /Beta/.test(multi.scatter.text)
      && /Alpha:/.test(multi.scatter.text) && /Beta:/.test(multi.scatter.text)
      && /Alpha/.test(multi.scatter.alt || '') && /Beta/.test(multi.scatter.alt || ''),
    JSON.stringify({ series: multi.scatter.series, text: multi.scatter.text.slice(0, 500) }));
  check('scatter with two series keeps its X/Y behaviour',
    multi.scatterTwo.series === 2 && /X/.test(multi.scatterTwo.text) && /Y/.test(multi.scatterTwo.text),
    JSON.stringify({ series: multi.scatterTwo.series, text: multi.scatterTwo.text.slice(0, 300) }));

  // The dialog: a multi-series pie in SVG, table box on by default, format and series saved.
  const inserted = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    ed.root.querySelector('[data-cmd="chart"]').click();
    await sleep(250);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog opened' };
    const data = dlg.querySelector('textarea');
    const format = dlg.querySelector('select[id$="-format"]');
    const type = dlg.querySelector('select[id$="-type"]');
    const boxes = dlg.querySelectorAll('.aurora-field-check input[type="checkbox"]');
    if (!data || !format || !type || !boxes.length) return { error: 'dialog fields missing' };
    const tableDefault = boxes[0].checked;
    data.value = 'Label,North,South\nA,1,3\nB,2,1';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    type.value = 'pie';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    format.value = 'svg';
    format.dispatchEvent(new Event('change', { bubbles: true }));
    dlg.querySelector('.aurora-primary').click();
    await sleep(500);
    const tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const img = tpl.content.querySelector('img.ad-chart-img');
    let payload = null;
    try { payload = img ? JSON.parse(img.getAttribute('title')) : null; } catch (e) { payload = null; }
    const table = tpl.content.querySelector('table.ad-chart-data');
    return {
      tableDefault,
      src: img ? img.getAttribute('src').slice(0, 26) : '',
      format: payload && payload.format,
      type: payload && payload.type,
      series: payload && payload.series.map((s) => s.name),
      values: payload && payload.series.map((s) => s.values.join(',')),
      labels: payload && payload.labels,
      table: !!table,
      headers: table ? [...table.querySelectorAll('thead th')].map((th) => th.textContent) : [],
      block: !!tpl.content.querySelector('div.ad-chart-block'),
      formatChoices: [...format.options].map((o) => o.value)
    };
  });
  check('the chart dialog has a PNG/SVG format select and the table box on by default',
    !inserted.error && inserted.tableDefault === true
      && inserted.formatChoices.join(',') === 'png,svg', JSON.stringify(inserted));
  check('inserting a multi-series pie as SVG keeps the SVG picture, all series and the table',
    inserted.src === 'data:image/svg+xml;base64,' && inserted.format === 'svg' && inserted.type === 'pie'
      && inserted.series.join(',') === 'North,South' && inserted.values.join('|') === '1,2|3,1'
      && inserted.labels.join(',') === 'A,B' && inserted.table && inserted.block
      && inserted.headers.join(',') === 'Label,North,South',
    JSON.stringify(inserted));

  const edited = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const img = ed.editable.querySelector('img.ad-chart-img');
    const range = document.createRange();
    range.selectNode(img);
    ed._setSelectionRange(range);
    ed.root.querySelector('[data-cmd="chart"]').click();
    await sleep(300);
    const dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'edit dialog did not open' };
    const format = dlg.querySelector('select[id$="-format"]');
    const type = dlg.querySelector('select[id$="-type"]');
    const data = dlg.querySelector('textarea');
    const box = dlg.querySelector('.aurora-field-check input[type="checkbox"]');
    const state = { format: format && format.value, type: type && type.value,
      first: data ? data.value.split('\n')[0] : '', checked: box && box.checked };
    if (format) { format.value = 'png'; format.dispatchEvent(new Event('change', { bubbles: true })); }
    dlg.querySelector('.aurora-primary').click();
    await sleep(500);
    const saved = document.createElement('template');
    saved.innerHTML = ed.getHTML();
    const savedImg = saved.content.querySelector('img.ad-chart-img');
    let payload = null;
    try { payload = savedImg ? JSON.parse(savedImg.getAttribute('title')) : null; } catch (e) { payload = null; }
    return { state, src: savedImg ? savedImg.getAttribute('src').slice(0, 22) : '',
      format: payload && payload.format, series: payload && payload.series.length };
  });
  check('editing a chart restores its SVG format and multi-series data, and can switch to PNG',
    !edited.error && edited.state.format === 'svg' && edited.state.type === 'pie'
      && /^Label, North, South/.test(edited.state.first) && edited.state.checked === true
      && edited.src === 'data:image/png;base64,' && edited.format === 'png' && edited.series === 2,
    JSON.stringify(edited));

  // Unchecking the table box omits the table on a new chart; the dataTable option does the same.
  const tables = await p.evaluate(async () => {
    const ed = window.ed;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const para = ed.editable.querySelector('p');
    const caret = document.createRange();
    caret.setStart(para.firstChild || para, 0);
    caret.collapse(true);
    ed._setSelectionRange(caret);
    ed.root.querySelector('[data-cmd="chart"]').click();
    await sleep(250);
    let dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog for the second chart' };
    let data = dlg.querySelector('textarea');
    let box = dlg.querySelector('.aurora-field-check input[type="checkbox"]');
    data.value = 'Q1, 1\nQ2, 2';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    box.click();
    dlg.querySelector('.aurora-primary').click();
    await sleep(450);
    let tpl = document.createElement('template');
    tpl.innerHTML = ed.getHTML();
    const unchecked = { images: tpl.content.querySelectorAll('img.ad-chart-img').length,
      tables: tpl.content.querySelectorAll('table.ad-chart-data').length,
      blocks: tpl.content.querySelectorAll('div.ad-chart-block').length };

    const noTable = window.edNoTable;
    noTable.root.querySelector('[data-cmd="chart"]').click();
    await sleep(250);
    dlg = document.querySelector('dialog[open]');
    if (!dlg) return { error: 'no dialog in the no-table editor', unchecked };
    data = dlg.querySelector('textarea');
    box = dlg.querySelector('.aurora-field-check input[type="checkbox"]');
    const optionDefault = box.checked;
    data.value = 'X, 3\nY, 4';
    data.dispatchEvent(new Event('input', { bubbles: true }));
    dlg.querySelector('.aurora-primary').click();
    await sleep(450);
    tpl = document.createElement('template');
    tpl.innerHTML = noTable.getHTML();
    return {
      unchecked,
      optionDefault,
      noTableImages: tpl.content.querySelectorAll('img.ad-chart-img').length,
      noTableTables: tpl.content.querySelectorAll('table.ad-chart-data').length,
      noTableBlocks: tpl.content.querySelectorAll('div.ad-chart-block').length
    };
  });
  check('clearing the table box inserts a chart without a data table',
    !tables.error && tables.unchecked.images === 2 && tables.unchecked.tables === 1,
    JSON.stringify(tables));
  check('the dataTable: false option starts the table box off and inserts no table',
    tables.optionDefault === false && tables.noTableImages === 1 && tables.noTableTables === 0
      && tables.noTableBlocks === 0, JSON.stringify(tables));

  check('no page errors', errs.length === 0, errs.join(' | '));
} catch (err) {
  check('the chart follow-ups test completes without throwing', false, err && err.stack ? err.stack : String(err));
} finally {
  await b.close();
  try { fs.unlinkSync(probeFile); } catch (e) { /* already removed */ }
}

console.log(ok + '/' + total + ' chart follow-up checks pass');
process.exit(ok === total ? 0 : 1);
