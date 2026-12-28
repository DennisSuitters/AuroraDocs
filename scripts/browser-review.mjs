#!/usr/bin/env node
/**
 * Is there a newer Playwright to review?
 *
 * Dependabot ignores `playwright-core`: the browser build CI installs must match the library, so
 * the two move by hand together. This compares the exact version in `package.json` with npm's
 * latest release and prints the commands to run after an update.
 *
 *   node scripts/browser-review.mjs              ask npm for the latest release
 *   node scripts/browser-review.mjs --latest X   compare with X without a network request
 *
 * Exit 0 when the pin is current, 1 when a review is due, 2 when the version cannot be read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGE = path.join(ROOT, 'package.json');
const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/** Compare two exact x.y.z versions: -1, 0 or 1. Throws on anything else. */
export function compareVersions(a, b) {
  const parse = (text) => {
    const match = VERSION.exec(text);
    if (!match) throw new Error('version "' + text + '" is not an x.y.z version');
    return match.slice(1, 4).map(Number);
  };
  const left = parse(a), right = parse(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}

/** The decision and the text a person reads for a pinned and a latest version. */
export function review({ pinned, latest }) {
  if (!latest || !VERSION.test(latest)) {
    throw new Error('latest version "' + latest + '" is not an x.y.z version');
  }
  const due = compareVersions(latest, pinned) > 0;
  if (!due) {
    return { due, text: 'browser-review: playwright-core ' + pinned + ' is current (npm latest is ' + latest + ').' };
  }
  const lines = [
    'browser-review: playwright-core ' + pinned + ' is behind npm latest ' + latest + '.',
    'Dependabot ignores playwright-core because CI installs browsers at the same version; bump it by hand:',
    '  npm install --save-dev --save-exact playwright-core@' + latest,
    '  npm run build:twice',
    '  npm run build:check',
    '  npm run check',
    '  npm test                      # full Chromium suite',
    '  npm run serve                 # keep it running in another terminal',
    '  AD_BROWSER=firefox node test/cross-browser.mjs',
    '  AD_BROWSER=webkit node test/cross-browser.mjs',
    'Then let the weekly cross-engine run pass, or dispatch .github/workflows/cross-engine.yml.',
  ];
  return { due, text: lines.join('\n') };
}

export function pinnedPlaywright() {
  const pkg = JSON.parse(fs.readFileSync(PACKAGE, 'utf8'));
  const pinned = pkg.devDependencies?.['playwright-core'];
  if (!pinned || !VERSION.test(pinned)) {
    throw new Error('package.json must pin playwright-core to an exact x.y.z version (got ' + JSON.stringify(pinned) + ')');
  }
  return pinned;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--latest');
  try {
    const pinned = pinnedPlaywright();
    let latest;
    if (at >= 0) {
      latest = args[at + 1];
      if (!latest || latest.startsWith('--')) throw new Error('--latest needs a version such as 1.66.0');
    } else {
      const response = await fetch('https://registry.npmjs.org/playwright-core/latest', {
        headers: { Accept: 'application/json', 'User-Agent': 'auroradocs-browser-review' },
      });
      if (!response.ok) throw new Error('npm registry answered HTTP ' + response.status);
      latest = (await response.json()).version;
    }
    const result = review({ pinned, latest });
    console.log(result.text);
    process.exit(result.due ? 1 : 0);
  } catch (error) {
    console.error('browser-review: ' + error.message);
    process.exit(2);
  }
}
