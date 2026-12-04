#!/usr/bin/env node
/**
 * The one place `size-baseline.json` is read.
 *
 * Its shape is a promise between `npm run sizes:write`, which writes it, and every reader: the
 * check, the pull-request summary and the scheduled comparison. `schemaVersion` makes an
 * incompatible file a loud error instead of a comparison against fields that are no longer there.
 */
import fs from 'node:fs';

export const BASELINE_SCHEMA = 1;

export class BaselineError extends Error {}

/**
 * Parse a baseline and refuse a version this tooling cannot read. `allowLegacy` accepts a file
 * written before the field existed, which a pull request sees while its base branch is older.
 */
/**
 * The surfaces a baseline must describe: every artifact, reference configuration, page and plugin
 * that the budget and the build have. A baseline missing one cannot say "no change", and one that
 * still names a file the build dropped describes a build that no longer exists.
 */
export function baselineCoverage(base, { artifacts, configs, pages, plugins }) {
  const expected = [
    ...artifacts.map((key) => ['artifacts', key]),
    ...configs.map((key) => ['configs', key]),
    ...pages.map((key) => ['pages', key]),
    ...plugins.map((key) => ['plugins', key]),
  ];
  const wanted = new Set(expected.map(([section, key]) => section + '/' + key));
  const missing = [];
  for (const [section, key] of expected) {
    const entry = base?.[section]?.[key];
    if (!entry) {
      missing.push(section + ' ' + key);
      continue;
    }
    for (const kind of ['gzip', 'brotli']) {
      if (typeof entry[kind] !== 'number') missing.push(section + ' ' + key + ' ' + kind);
    }
  }
  const gone = [];
  for (const section of ['artifacts', 'configs', 'pages', 'plugins']) {
    for (const key of Object.keys(base?.[section] || {})) {
      if (!wanted.has(section + '/' + key)) gone.push(section + ' ' + key);
    }
  }
  return { missing, gone };
}

export function readBaseline(file, { allowLegacy = false } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new BaselineError(file + ': cannot read the baseline (' + error.message + ')');
  }
  if (parsed.schemaVersion === BASELINE_SCHEMA) return parsed;
  if (allowLegacy && parsed.schemaVersion === undefined) return parsed;
  throw new BaselineError(file + ': size-baseline schemaVersion is '
    + (parsed.schemaVersion === undefined ? 'missing' : parsed.schemaVersion)
    + ', this tooling reads ' + BASELINE_SCHEMA + '; run `npm run sizes:write` after reviewing the change');
}
