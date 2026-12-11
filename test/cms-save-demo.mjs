// The browser save page: the reference host serves examples/cms/save.html and its API from one
// origin, the page writes the editor HTML and its cms.* data in one request, and a second save
// replaces the stored copy without losing the data. Run from the project root with Chromium.
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startServer } from '../examples/cms/server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aurora-cms-demo-'));
const host = await startServer({ root: dataDir, port: 0, site: ROOT });
const pageUrl = host.url + '/examples/cms/save.html';
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));

const stored = async () => {
  const res = await fetch(host.url + '/api/pages/demo-page');
  return { status: res.status, body: res.ok ? await res.json() : null };
};
const status = () => page.evaluate(() => document.getElementById('status').textContent);

try {
  await page.goto(pageUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.editor, null, { timeout: 20000 });
  check('the host serves the save page and the editor starts',
    /Ready/.test(await status()), await status());

  await page.evaluate(() => {
    window.editor.setHTML('<h2>Browser save</h2><p>Written in the page.</p>');
    window.editor.getPlugin('content-meta').set({
      slug: 'demo-page', excerpt: 'Saved from the browser', tags: ['Example', 'CMS']
    });
  });
  await page.click('#save');
  await page.waitForFunction(() => /^Saved at/.test(document.getElementById('status').textContent),
    null, { timeout: 15000 });

  const first = await stored();
  check('the save stores the editor HTML',
    first.status === 200 && /Written in the page/.test(first.body.page.html),
    JSON.stringify(first).slice(0, 300));
  check('the same save stores the cms.* data',
    first.body.page.data && first.body.page.data['cms.meta']
      && first.body.page.data['cms.meta'].slug === 'demo-page'
      && first.body.page.data['cms.meta'].excerpt === 'Saved from the browser'
      && first.body.page.data['cms.meta'].tags.join(',') === 'Example,CMS',
    JSON.stringify(first.body.page.data));

  await page.waitForTimeout(1100);
  await page.evaluate(() => window.editor.setHTML('<h2>Second body</h2><p>Saved again.</p>'));
  const [savedAgain] = await Promise.all([
    page.waitForResponse((res) => /\/api\/pages\/demo-page$/.test(res.url())
      && res.request().method() === 'POST'),
    page.click('#save')
  ]);
  const savedPage = (await savedAgain.json()).page;
  await page.waitForFunction((at) => document.getElementById('status').textContent.indexOf(at) >= 0,
    savedPage.updatedAt, { timeout: 15000 });

  const second = await stored();
  check('a second save replaces the body and keeps the data',
    second.status === 200 && /Second body/.test(second.body.page.html)
      && second.body.page.data['cms.meta'].excerpt === 'Saved from the browser'
      && second.body.page.updatedAt !== first.body.page.updatedAt,
    JSON.stringify(second).slice(0, 300));

  await page.click('#stored');
  await page.waitForSelector('#stored-view table');
  const shown = await page.evaluate(() => ({
    text: document.getElementById('stored-view').textContent,
    rows: document.querySelectorAll('#stored-view table tbody tr').length
  }));
  const storedKeys = Object.keys(second.body.page.data || {});
  check('the page shows the stored body and cms.* keys as a table',
    shown.rows === 2 + storedKeys.length && storedKeys.every((key) => shown.text.includes(key))
      && /characters/.test(shown.text),
    JSON.stringify(shown));

  const reload = await page.goto(pageUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.editor, null, { timeout: 20000 });
  check('the page loads the stored body on the next visit',
    reload.status() === 200
      && /Second body/.test(await page.evaluate(() => window.editor.getHTML()))
      && (await page.evaluate(() => window.editor.getData('cms.meta').excerpt)) === 'Saved from the browser',
    await page.evaluate(() => window.editor.getHTML()));

  // A raw request keeps the encoded dot segments in the path. A plain `/%2e%2e/...` is normalized
  // by the URL parser before this check, so the encoded slash is what reaches the file guard.
  const port = Number(new URL(host.url).port);
  const rawStatus = (target) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: target }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end();
  });
  const outside = await rawStatus('/%2e%2e%2fpackage.json');
  check('a path outside the site folder is not served', outside === 404 || outside === 403,
    String(outside));
  const dotFile = await rawStatus('/.env');
  const dependency = await rawStatus('/node_modules/axe-core/package.json');
  check('dot files and node_modules are not served', dotFile === 404 && dependency === 404,
    dotFile + ', ' + dependency);
  check('the page made no script error', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  await host.close();
  await fs.rm(dataDir, { recursive: true, force: true });
}

console.log(ok + '/' + total + ' browser CMS save checks pass');
process.exit(ok === total ? 0 : 1);
