/**
 * The generated pages, measured for their ceilings.
 *
 * `size-report` and `ratchet-check` both need the same numbers, and both used to carry their own
 * copy of the build-then-measure loop. Rebuilding is opt-in: a read-only command must not rewrite
 * the tree to answer a question, so only the callers that assert a measurement pass `build`.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, pagePayload } from './compressed-size.mjs';

/** The site pages that carry a ratcheted ceiling (the others only have plain caps). */
function budgetedSitePages(budget) {
  return Object.keys(budget.site?.pages || {}).filter((page) => Object.values(budget.site.pages[page])
    .some((metric) => metric && typeof metric === 'object' && metric.ceiling !== undefined));
}

/** `{ page: { htmlKB, gzip, brotli } }` in bytes; empty when no page is budgeted. */
export function measureSitePages(budget, { build = false } = {}) {
  const pages = Object.keys(budget.site?.pages || {});
  if (!budgetedSitePages(budget).length) return {};
  if (build) execFileSync(process.execPath, ['build-docs.mjs'], { cwd: ROOT, stdio: 'pipe' });
  const out = {};
  for (const page of pages) {
    if (!fs.existsSync(path.join(ROOT, page))) continue;
    const payload = pagePayload(page);
    out[page] = { htmlKB: fs.statSync(path.join(ROOT, page)).size, gzip: payload.gzip, brotli: payload.brotli };
  }
  return out;
}
