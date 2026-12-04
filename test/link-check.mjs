import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
// Count any request leaving the page, so we can prove remote checks did not run by default.
const external = []; p.on('request', r => { if (/^https?:\/\//.test(r.url()) && !/127\.0\.0\.1/.test(r.url())) external.push(r.url()); });
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await p.evaluate(() => window.auroraEditors.top.setHTML(
  '<h1>Links</h1>' +
  '<p><a href="/about">Good local page</a></p>' +
  '<p><a href="#intro">Jump to intro</a></p>' +
  '<p><a href="#nowhere">Missing section</a></p>' +
  '<p><a href="javascript:alert(1)">Unsafe</a></p>' +
  '<p><a>No address</a></p>' +
  '<p><a href="ftp:weird">Malformed</a></p>' +
  '<h2 id="intro">Intro</h2>'));
await p.waitForTimeout(200);
const r = await p.evaluate(() => window.auroraEditors.top.getPlugin('link-check').run({ remote: false }));
// Six links are on the page. Two are fine (a local page and a valid in-page link).
// Four are problems: a missing section, an empty link, a link the sanitiser emptied (javascript:), and a malformed address.
const reasons = r.broken.map(x => x.reason).sort().join(',');
// The ftp: address is also removed by the sanitiser (it is not on the safe list), so it arrives empty too.
note('the four problem links are reported (sanitiser empties unsafe and unlisted schemes)', reasons === 'anchor,empty,empty,empty', reasons);
note('the javascript: link is not kept as a live link', await p.evaluate(() => ![...window.auroraEditors.top.editable.querySelectorAll('a')].some(a => /javascript:/i.test(a.getAttribute('href') || ''))));
note('the valid local link and the valid in-page link are not reported as problems', !r.broken.some(x => /Good local page|Jump to intro/.test(x.text)), r.broken.map(x => x.text).join(' | '));
const marks = await p.evaluate(() => [...window.auroraEditors.top.editable.querySelectorAll('[data-aurora-link]')].map(a => a.getAttribute('data-aurora-link')));
note('each of the four problem links is marked in place', marks.length === 4, marks.join(','));
const saved = await p.evaluate(() => window.auroraEditors.top.getHTML());
note('saved HTML contains no link-check marks', !/data-aurora-link/.test(saved), saved.slice(0, 120));
note('no request left the page for a local-only check', external.length === 0, external.join(' '));

// Pressing the button again clears the marks.
await p.evaluate(() => window.auroraEditors.top.getPlugin('link-check').clear());
note('clear removes the marks', (await p.locator('[data-aurora-link]').count()) === 0);

// Remote checks are off by default and must not run without a request.
const defaultRun = await p.evaluate(() => window.auroraEditors.top.getPlugin('link-check').run());
note('default run does not send remote requests', defaultRun.unknown.length === 0 && external.length === 0, external.join(' '));

// Remote check on a link to our own server: a 200 counts as ok, and a 404 as broken.
await p.evaluate((base) => window.auroraEditors.top.setHTML('<p><a href="' + base + '/index.html">Live page</a> <a href="' + base + '/no-such-page-xyz">Gone page</a></p>'), BASE);
await p.waitForTimeout(150);
const rem = await p.evaluate(() => window.auroraEditors.top.getPlugin('link-check').run({ remote: true }));
note('remote check: a live page is ok and a 404 is broken', rem.ok === 1 && rem.broken.length === 1 && rem.broken[0].reason === 'http', JSON.stringify(rem));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS link checker' : 'FAIL link checker');
await b.close(); process.exit(ok ? 0 : 1);
