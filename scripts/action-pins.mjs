#!/usr/bin/env node
/**
 * Every pinned action must point at the commit its version comment names.
 *
 *   node scripts/action-pins.mjs
 *
 * A workflow line `uses: owner/action@<40-hex> # v1.2.3` is checked against the tag `v1.2.3`
 * through the GitHub API. An annotated tag is followed to its commit. The default run checks every
 * workflow and exits 1 on a mismatch or a missing tag, and 2 when GitHub cannot be asked.
 *
 * Set GITHUB_TOKEN or GH_TOKEN to use an authenticated request; the scheduled workflow does.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS = path.join(ROOT, '.github', 'workflows');
const USE = /^\s*(?:- )?uses:\s*([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_./-]+)?)@([0-9a-f]{40})\s*#\s*(\S+)\s*$/;
const repoOf = (action) => action.split('/').slice(0, 2).join('/');

/** Every pinned action line in the workflow files: `{ file, line, action, sha, version }`. */
export function parsePins(text, file = '') {
  const pins = [];
  text.split('\n').forEach((line, index) => {
    const match = USE.exec(line);
    if (!match) return;
    pins.push({ file, line: index + 1, action: match[1], sha: match[2].toLowerCase(), version: match[3] });
  });
  return pins;
}

function workflowFiles(dir = WORKFLOWS) {
  return fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort()
    .map((name) => path.join(dir, name));
}

export function pinsInWorkflows(dir = WORKFLOWS) {
  return workflowFiles(dir).flatMap((file) => parsePins(fs.readFileSync(file, 'utf8'), path.basename(file)));
}

/**
 * The commit a tag points to. A lightweight tag is the commit; an annotated tag is a tag object
 * whose `object` is followed until a commit is reached. Throws on a missing tag or API failure.
 */
export async function tagCommit(action, version, {
  fetchImpl = globalThis.fetch,
  api = process.env.GITHUB_API_URL || 'https://api.github.com',
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN,
} = {}) {
  const base = api.replace(/\/$/, '');
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'auroradocs-action-pins',
    ...(token ? { Authorization: 'Bearer ' + token } : {}),
  };
  const get = async (url) => {
    const response = await fetchImpl(url, { headers });
    if (!response.ok) {
      const remaining = response.headers?.get?.('x-ratelimit-remaining');
      throw new Error('GitHub API ' + response.status + ' for ' + url
        + (response.status === 403 || response.status === 429
          ? ' (rate limit' + (remaining !== null && remaining !== undefined ? ', ' + remaining + ' left' : '') + '; set GITHUB_TOKEN)'
          : ''));
    }
    return response.json();
  };
  const repo = repoOf(action);
  const ref = await get(base + '/repos/' + repo + '/git/ref/tags/' + encodeURIComponent(version));
  let object = ref.object;
  if (!object || !object.sha || !object.type) throw new Error(action + ' ' + version + ': the tag response has no object');
  for (let depth = 0; object.type === 'tag' && depth < 4; depth++) {
    const tag = await get(base + '/repos/' + repo + '/git/tags/' + object.sha);
    object = tag.object;
  }
  if (object.type !== 'commit') throw new Error(action + ' ' + version + ': the tag resolves to a ' + object.type + ', not a commit');
  return String(object.sha).toLowerCase();
}

/** Compare every pin with its tag. `resolve(action, version)` returns the commit SHA. */
export async function checkPins(pins, resolve) {
  const problems = [];
  const cache = new Map();
  for (const pin of pins) {
    const tag = pin.version;
    if (!/^v\d+(?:\.\d+)*$/.test(tag)) {
      problems.push(pin.file + ':' + pin.line + ' ' + pin.action + ' has a version comment "' + tag
        + '" that is not a v-prefixed version');
      continue;
    }
    const key = repoOf(pin.action) + '@' + tag;
    let expected;
    if (cache.has(key)) expected = cache.get(key);
    else {
      try {
        expected = (await resolve(pin.action, tag)).toLowerCase();
      } catch (error) {
        expected = error;
      }
      cache.set(key, expected);
    }
    if (expected instanceof Error) {
      problems.push(pin.file + ':' + pin.line + ' ' + pin.action + '@' + pin.sha + ' ' + tag
        + ': could not resolve the tag (' + expected.message + ')');
    } else if (expected !== pin.sha) {
      problems.push(pin.file + ':' + pin.line + ' ' + pin.action + ' says ' + tag + ' but ' + pin.sha
        + ' is not ' + tag + ' (' + expected + '); fix the commit or the comment');
    }
  }
  return { problems, uses: new Set(pins.map((pin) => pin.action + '@' + pin.version)).size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pins = pinsInWorkflows();
  if (!pins.length) {
    console.error('action-pins: no pinned action lines found in .github/workflows');
    process.exit(2);
  }
  const { problems, uses } = await checkPins(pins, tagCommit);
  if (problems.length) {
    console.error('action-pins: ' + problems.length + ' of ' + pins.length + ' pins do not match their version comment:');
    for (const problem of problems) console.error('  ' + problem);
    process.exit(1);
  }
  console.log('action-pins: ' + pins.length + ' pins in ' + uses + ' action versions match their tags');
}
