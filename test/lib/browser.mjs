// Shared helpers for focused browser checks: one Chromium path, one launcher, and one local static
// server. Tests that run under run-all.sh use its AD_BASE; tests run directly start their own
// server on a free loopback port so they work on a fresh machine with no setup.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');

/** The Chromium executable: CHROME when set, then the usual Linux locations. */
export function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const candidates = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome-stable'];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch (e) { /* try the next path */ }
  }
  return candidates[0];
}

/** Launches headless Chromium with --no-sandbox, the flags every check uses. */
export async function launchBrowser(options = {}) {
  const { args = [], ...rest } = options;
  return chromium.launch({
    executablePath: chromePath(),
    args: ['--no-sandbox', ...args],
    ...rest
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer();
    socket.unref();
    socket.once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const port = socket.address().port;
      socket.close(() => resolve(port));
    });
  });
}

const children = new Set();
process.once('exit', () => {
  for (const child of children) {
    try { child.kill('SIGTERM'); } catch (e) { /* already gone */ }
  }
});

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Returns { base, close } for the project's static server. With AD_BASE set it uses that URL and
 * close is a no-op; otherwise it starts scripts/serve.mjs on a free 127.0.0.1 port.
 */
export async function startServer() {
  if (process.env.AD_BASE) {
    return { base: process.env.AD_BASE.replace(/\/+$/, ''), close: async () => {} };
  }
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs'), '--port', String(port), '--host', '127.0.0.1'], {
    cwd: ROOT,
    stdio: 'ignore'
  });
  children.add(child);
  let exited = false;
  child.once('exit', () => { exited = true; children.delete(child); });
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (exited) break;
    try {
      const res = await fetch(base + '/package.json');
      if (res.ok) { ready = true; break; }
    } catch (e) { /* server is still starting */ }
    await wait(100);
  }
  if (!ready) {
    try { child.kill('SIGKILL'); } catch (e) { /* already gone */ }
    children.delete(child);
    throw new Error('The local test server did not answer on ' + base);
  }
  let closing = null;
  const close = () => {
    if (closing) return closing;
    closing = new Promise((resolve) => {
      if (exited) { resolve(); return; }
      child.once('exit', () => resolve());
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!exited) { try { child.kill('SIGKILL'); } catch (e) { /* already gone */ } }
        resolve();
      }, 1500).unref();
    });
    return closing;
  };
  return { base, close };
}

/** Opens one page in a fresh context, collects runtime errors and failed local requests. */
export async function openPage(browser, base, pathname, options = {}) {
  const context = await browser.newContext({
    viewport: options.viewport || { width: 1280, height: 800 },
    colorScheme: options.colorScheme,
    reducedMotion: options.reducedMotion || 'reduce'
  });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(base)) failed.push(req.url());
  });
  await page.goto(base + pathname, { waitUntil: 'load' });
  return { context, page, errors, failed };
}

/** Starts a server and browser for one standalone check, opens the page and returns close(). */
export async function openStandalone(pathname, options = {}) {
  const server = await startServer();
  const browser = await launchBrowser();
  let context;
  const shutdown = async () => {
    try { if (context) await context.close(); } finally {
      try { await browser.close(); } finally { await server.close(); }
    }
  };
  try {
    const opened = await openPage(browser, server.base, pathname, options);
    context = opened.context;
    let closing = null;
    return {
      page: opened.page, errors: opened.errors, failed: opened.failed, base: server.base,
      close: () => closing || (closing = shutdown())
    };
  } catch (err) {
    await shutdown();
    throw err;
  }
}

/** A small PASS/FAIL counter with an exit-code-friendly summary. */
export function createChecker() {
  let passed = 0;
  let total = 0;
  const check = (name, pass, detail) => {
    total++;
    if (pass) passed++;
    console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail != null ? '  ' + String(detail).slice(0, 1000) : ''));
  };
  const finish = (label) => {
    console.log((passed === total ? 'PASS ' : 'FAIL ') + label + ' (' + passed + '/' + total + ')');
    return passed === total;
  };
  return { check, finish };
}
