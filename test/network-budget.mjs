// Bytes and requests are proxies; this measures the user-facing result on a slow connection.
// A 1.6 Mbps, 150 ms profile is the slow-4G shape the request and wire budgets approximate.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8')).runtime || {};
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage();
const cdp = await p.context().newCDPSession(p);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
});

const started = Date.now();
await p.goto(BASE + '/playground.html', { waitUntil: 'load' });
await p.waitForFunction(() => document.querySelector('#editor [data-aurora-instance]') !== null, null, { timeout: 90000 });
const readyMs = Date.now() - started;
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

check('the playground is interactive within ' + budget.coldLoadMs + 'ms on slow 4G', readyMs <= budget.coldLoadMs,
  readyMs + 'ms');

await b.close();
console.log(ok + '/' + total + ' network checks pass');
process.exit(ok === total ? 0 : 1);
