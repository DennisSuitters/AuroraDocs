// The generated documentation's transfer budgets, without a browser.
//
// The pages are written into the project root by `build-docs.mjs`, beside the files they
// describe. These are the checks a page-weight regression should fail first, so they run in
// `npm run check` instead of waiting for the browser suite. `test/docs-site.mjs` imports the same
// function, so the numbers are asserted once and the browser file only owns rendering and linking.
//
//   node test/site-payload.mjs        builds the pages the way `npm run docs` does, then checks
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pagePayload } from '../scripts/compressed-size.mjs';
import { DOC_PAGES, pluginPage } from '../scripts/docs-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Build the documentation pages from the current sources, as `npm run docs` does. */
export function buildDocs() {
  execFileSync(process.execPath, ['build-docs.mjs'], { cwd: ROOT, stdio: 'pipe' });
}

/** Every HTML page the docs build writes at the root: the page manifest plus every plugin page. */
export function docPages() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
  const entries = (manifest.modules || []).concat(manifest.plugins || []);
  const pages = DOC_PAGES.map((page) => page.target);
  for (const entry of entries) pages.push(pluginPage(entry.name));
  return [...new Set(pages)];
}

/** Kept for the callers that name the old build step. */
export const buildSite = buildDocs;

/**
 * Every browser-free documentation budget as `{ name, pass, detail }`. The caller decides how to
 * print them; none of these reads a page in a browser.
 */
export function siteBudgetChecks() {
  const results = [];
  const check = (name, pass, detail) => results.push({ name, pass, detail });
  const budget = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
  const siteBudget = budget.site;
  const overhead = budget.requestOverheadBytes || 0;
  const pages = docPages();

  const missing = pages.filter((page) => !fs.existsSync(path.join(ROOT, page)));
  check('the documentation build writes every page into the project root', missing.length === 0,
    missing.slice(0, 8).join(', '));

  const present = pages.filter((page) => fs.existsSync(path.join(ROOT, page)));
  const totalBytes = present.reduce((n, page) => n + fs.statSync(path.join(ROOT, page)).size, 0);
  check('the documentation pages stay inside their file and size budget',
    present.length <= siteBudget.maxFiles && totalBytes <= siteBudget.maxMB * 1024 * 1024,
    present.length + ' files, ' + (totalBytes / 1024 / 1024).toFixed(2) + ' MB (budget '
      + siteBudget.maxFiles + ' files, ' + siteBudget.maxMB + ' MB)');

  // A page still pointing at the old site/ output would 404 through Apache.
  const staleLinks = present.filter((page) => /(?:href|src)="(?:\.\/)?site\//.test(fs.readFileSync(path.join(ROOT, page), 'utf8')));
  check('no generated page links the old site/ output', staleLinks.length === 0, staleLinks.join(', '));

  // A ceiling is either the older plain KB number or the `{ ceiling, floor, history }` shape the
  // ratchet uses; both mean the same thing to this test.
  const ceilingOf = (value) => (value && typeof value === 'object' ? value.ceiling : value);
  for (const [page, rule] of Object.entries(siteBudget.pages || {})) {
    const file = path.join(ROOT, page);
    if (rule.htmlKB) {
      const html = fs.statSync(file).size / 1024;
      check(page + ' stays under ' + ceilingOf(rule.htmlKB) + ' KB of HTML', html <= ceilingOf(rule.htmlKB), html.toFixed(1) + ' KB');
    }
    if (rule.gzip || rule.brotli || rule.maxFiles || rule.wireKB) {
      const payload = pagePayload(page);
      // A page whose references are all absolute or unknown measures zero files, and every payload
      // ceiling would then pass trivially. A declared payload budget needs a measurement behind it.
      check(page + ' declares payload ceilings only for a page whose files it can measure',
        (rule.gzip || rule.brotli) ? payload.files > 0 : true, payload.files + ' files');
      if (rule.gzip) check(page + ' gzip payload stays inside its budget', payload.gzip / 1024 <= ceilingOf(rule.gzip),
        (payload.gzip / 1024).toFixed(1) + ' KB');
      if (rule.brotli) check(page + ' brotli payload stays inside its budget', payload.brotli / 1024 <= ceilingOf(rule.brotli),
        (payload.brotli / 1024).toFixed(1) + ' KB');
      if (rule.maxFiles) check(page + ' stays under ' + rule.maxFiles + ' requests', payload.files <= rule.maxFiles, payload.files + ' files');
      if (rule.wireKB) {
        const wire = (payload.gzip + payload.files * overhead) / 1024;
        check(page + ' stays under ' + ceilingOf(rule.wireKB) + ' KB on the wire', wire <= ceilingOf(rule.wireKB),
          wire.toFixed(1) + ' KB including ' + overhead + ' B per request');
      }
    }
  }

  // Plugin demo pages are generated too, and every one loads the whole editor. A per-root-page
  // ceiling never covered them, so the family gets its own: the heaviest page, the total and one
  // page's requests and wire size.
  const demoPages = pages.filter((page) => page.startsWith('plugins/'));
  if (siteBudget.pluginPages && demoPages.length) {
    const limit = siteBudget.pluginPages;
    const fileSizes = demoPages.map((page) => fs.statSync(path.join(ROOT, page)).size);
    const heaviest = demoPages[fileSizes.indexOf(Math.max(...fileSizes))];
    const pageKB = Math.max(...fileSizes) / 1024;
    const totalKB = fileSizes.reduce((n, bytes) => n + bytes, 0) / 1024;
    check('every plugin demo page stays under ' + limit.maxPageKB + ' KB of HTML', pageKB <= limit.maxPageKB,
      heaviest + ' is ' + pageKB.toFixed(1) + ' KB');
    check('the plugin demo pages stay under ' + limit.maxTotalKB + ' KB together', totalKB <= limit.maxTotalKB,
      demoPages.length + ' pages, ' + totalKB.toFixed(1) + ' KB');
    let worstFiles = 0;
    let worstWire = 0;
    for (const page of demoPages) {
      const payload = pagePayload(page);
      worstFiles = Math.max(worstFiles, payload.files);
      worstWire = Math.max(worstWire, (payload.gzip + payload.files * overhead) / 1024);
    }
    check('a plugin demo page stays under ' + limit.maxFiles + ' requests and ' + limit.wireKB + ' KB on the wire',
      worstFiles <= limit.maxFiles && worstWire <= limit.wireKB,
      worstFiles + ' files, ' + worstWire.toFixed(1) + ' KB');
  }

  const examples = fs.existsSync(path.join(ROOT, 'examples'))
    ? fs.readdirSync(path.join(ROOT, 'examples')).filter((f) => f.endsWith('.html')) : [];
  for (const file of examples) {
    const payload = pagePayload('examples/' + file);
    check('example ' + file + ' stays under ' + siteBudget.exampleMaxKB + ' KB brotli and '
      + siteBudget.exampleMaxFiles + ' requests',
    payload.brotli / 1024 <= siteBudget.exampleMaxKB && payload.files <= siteBudget.exampleMaxFiles,
    payload.files + ' files, ' + (payload.brotli / 1024).toFixed(1) + ' KB brotli');
  }

  return results;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildDocs();
  const results = siteBudgetChecks();
  let ok = 0;
  for (const result of results) {
    if (result.pass) ok++;
    console.log((result.pass ? 'PASS ' : 'FAIL ') + result.name
      + (result.detail && !result.pass ? '  ' + String(result.detail).slice(0, 200) : ''));
  }
  console.log(ok + '/' + results.length + ' documentation payload checks pass');
  process.exit(ok === results.length ? 0 : 1);
}
