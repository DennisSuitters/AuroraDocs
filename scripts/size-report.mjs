#!/usr/bin/env node
/**
 * Size report and documentation sync.
 *
 *   node scripts/size-report.mjs            print sizes, budgets, deltas and where the bytes go
 *   node scripts/size-report.mjs --diff     the same, with the change since the baseline first
 *   node scripts/size-report.mjs --write    rewrite the documented numbers, baseline and history
 *   node scripts/size-report.mjs --write --dry-run
 *                                           say what would change, and write nothing
 *   node scripts/size-report.mjs --check    fail if documentation, budgets or baseline are stale
 *   node scripts/size-report.mjs --ratchet  lower a ceiling to measured size + its floor
 *   node scripts/size-report.mjs --raise <file> <gzip|brotli|raw|maxKB|wire> <ceilingKB> <reason>
 *                                           raise a ceiling (or a cap) deliberately; the reason is
 *                                           recorded in the budget history, the docs and CHANGELOG.md
 *
 * Everything is measured through scripts/compressed-size.mjs, so the report, the budget check and
 * the documentation check cannot use different compression settings. `--write` owns four places:
 * the generated block in docs/API.md, the size sentences in README.md and CHANGELOG.md, the
 * committed baseline in size-baseline.json, and the history in size-history.jsonl.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  ROOT, ARTIFACTS, ENVIRONMENT, ENVIRONMENT_KEYS, artifactSizes, assetSizes, describe, kb, measure, pagePayload, pluginSizes, setPayload,
} from './compressed-size.mjs';
import { leaveOneOut } from './core-cost.mjs';
import { cssCosts } from './css-cost.mjs';
import { checkStamp } from './build-stamp.mjs';
import { BASELINE_SCHEMA, BaselineError, baselineCoverage, readBaseline } from './size-baseline.mjs';
import {
  budgetCeilings, ceilingLabel, measuredBytes, ratchetMaxPerRun, ratchetPlan, ratchetState, ratchetTargetKB,
} from './ratchet-rule.mjs';
import { lowerProblem, raiseProblem, reasonProblem, relaxState } from './raise-rule.mjs';
import { measureSitePages } from './site-measure.mjs';
import { pluginGrowthProblems } from './plugin-growth.mjs';
import { CAP_SECTIONS, fileCapProblems, fileCaps } from './file-caps.mjs';
import { DOC_PAGES } from './docs-pages.mjs';
import { annotateError, fileIn } from './gh-annotate.mjs';

const START = '<!-- size-report:start -->';
const END = '<!-- size-report:end -->';
const API_DOC = 'docs/API.md';
// The generated size block has its own page: the API reference carries the methods and plugins,
// docs/FILES.md the file layout and every size table.
const SIZE_DOC = 'docs/FILES.md';
const BASELINE = 'size-baseline.json';
const HISTORY = 'size-history.jsonl';
// `AURORA_BUDGET` exists so the gate can be exercised against a doctored budget without editing
// the real one; everything else still resolves against the project root.
const BUDGET_FILE = process.env.AURORA_BUDGET || 'size-budget.json';
const MODULE_ROWS = 6;
const PLUGIN_ROWS = 6;

const resolve = (rel) => (path.isAbsolute(rel) ? rel : path.join(ROOT, rel));
const read = (rel) => fs.readFileSync(resolve(rel), 'utf8');
const write = (rel, text) => fs.writeFileSync(resolve(rel), text);
const writeJSON = (rel, value) => write(rel, JSON.stringify(value, null, 2) + '\n');
const today = () => new Date().toISOString().slice(0, 10);
const PACKAGE_VERSION = JSON.parse(read('package.json')).version;

const args = process.argv.slice(2);
// `--max <n>` overrides `ratchet.maxPerRun`, for working off a wide drift in one run on purpose.
const maxAt = args.indexOf('--max');
const maxArg = maxAt >= 0 ? Number(args[maxAt + 1]) : null;
if (maxArg !== null && (!Number.isInteger(maxArg) || maxArg < 1)) {
  console.error('size-report: --max needs a positive whole number of ceilings');
  process.exit(2);
}
const raiseAt = args.indexOf('--raise');
const lowerAt = args.indexOf('--lower');
const mode = raiseAt >= 0 ? 'raise'
  : lowerAt >= 0 ? 'lower'
    : args.includes('--relax') ? 'relax'
      : args.includes('--write') ? 'write'
    : args.includes('--check') ? 'check'
      : args.includes('--ratchet') ? 'ratchet'
                    : args.includes('--explain') ? 'explain'
              : 'report';

function budgets() {
  return JSON.parse(fs.readFileSync(resolve(BUDGET_FILE), 'utf8'));
}

/** The allowed size is the ceiling minus its floor: passing always leaves that much room. */
function allowed(rule) {
  return rule.ceiling - rule.floor;
}

function headroom(rule, measuredBytes) {
  return allowed(rule) - measuredBytes / 1024;
}

function table(headers, rows) {
  return [
    '| ' + headers.join(' | ') + ' |',
    '| ' + headers.map(() => '---').join(' | ') + ' |',
    ...rows.map((r) => '| ' + r.join(' | ') + ' |'),
  ].join('\n');
}

/** Every ceiling must match the last history entry, and every raise must name a reason. */
function budgetProblems(budget, changelog) {
  const problems = [];
  for (const entry of budgetCeilings(budget)) {
    const { name, kind, rule } = entry;
    const label = ceilingLabel(entry);
    const history = rule.history;
    if (!Array.isArray(history) || !history.length) {
      problems.push(label + ': no budget history');
      continue;
    }
    const last = history[history.length - 1];
    if (last.ceiling !== rule.ceiling) {
      problems.push(label + ': ceiling is ' + rule.ceiling + ' KB but the last history entry says '
        + last.ceiling + ' KB; use `npm run sizes:raise` or `npm run sizes:ratchet`');
    }
    for (const entry of history) {
      if (!entry.date || !entry.reason) problems.push(label + ': a history entry needs a date and a reason');
    }
    for (let i = 1; i < history.length; i++) {
      if (history[i].ceiling <= history[i - 1].ceiling) continue;
      // `changelog.includes("the")` is true of every CHANGELOG, so a truncated reason used to pass
      // the check that a raise is explained; raise-rule.reasonProblem() is that half of the rule.
      const badReason = reasonProblem({ date: history[i].date, reason: history[i].reason });
      if (badReason) {
        problems.push(label + ': ' + badReason + ' (the raise to ' + history[i].ceiling + ' KB)');
      }
      if (!changelog.toLowerCase().includes(String(history[i].reason).toLowerCase())) {
        problems.push(label + ': the raise to ' + history[i].ceiling
          + ' KB needs its reason in CHANGELOG.md: "' + history[i].reason + '"');
      }
    }
  }
  // The other direction: a CHANGELOG line that announces a raise the budget no longer records is
  // the residue of a hand edit or a revert, and both files are read as the record.
  const announced = [...changelog.matchAll(/^- Size budget: `([^`]+)` (\S+) (?:ceiling|cap) raised to ([\d.]+) KB/gm)];
  const ceilings = budgetCeilings(budget);
  for (const [, name, kind, kbText] of announced) {
    const rule = kind === 'maxKB'
      ? capRule(budget, name)?.rule
      : ceilings.find((entry) => entry.name === name && entry.kind === kind)?.rule;
    const known = rule && (kind === 'maxKB'
      ? rule.maxKB === Number(kbText) || (rule.history || []).some((row) => row.maxKB === Number(kbText))
      : (rule.history || []).some((row) => row.ceiling === Number(kbText)));
    if (!known) {
      problems.push('CHANGELOG.md announces raising ' + name + ' ' + kind + ' to ' + kbText
        + ' KB, which size-budget.json does not record');
    }
  }
  return problems;
}

function artifactRows(sizes, plugins) {
  const source = plugins.reduce((n, p) => n + p.source, 0);
  const min = plugins.reduce((n, p) => n + p.minified, 0);
  return ARTIFACTS.map((file) => ['`' + file + '`', describe(sizes[file])])
    .concat([['all ' + plugins.length + ' plugin files', kb(source) + ' KB (' + kb(min) + ' KB minified)']]);
}

function budgetRows(sizes, pages, configs, budget) {
  const rows = [];
  for (const [file, rule] of Object.entries(budget.artifacts)) {
    for (const kind of Object.keys(rule).filter((k) => rule[k].ceiling !== undefined)) {
      rows.push(budgetRow(file, kind, rule[kind], sizes[file][kind]));
    }
  }
  for (const [file, rule] of Object.entries(budget.pages || {})) {
    for (const kind of ['gzip', 'brotli']) rows.push(budgetRow(file, kind, rule[kind], pages[file][kind]));
  }
  for (const [name, rule] of Object.entries(budget.configs || {})) {
    for (const kind of ['gzip', 'brotli']) rows.push(budgetRow(name, kind, rule[kind], configs[name][kind]));
  }
  return rows;
}

function budgetRow(file, kind, rule, measured) {
  const free = headroom(rule, measured);
  const history = rule.history || [];
  return [
    '`' + file + '`', kind, kb(rule.ceiling * 1024) + ' KB', rule.floor + ' KB',
    (free < 0 ? '**over by ' + Math.abs(free).toFixed(1) : free.toFixed(1)) + ' KB',
    history.length ? history[history.length - 1].date : '—',
  ];
}

function budgetChangeRows(budget) {
  const rows = [];
  for (const [file, rule] of Object.entries(budget.artifacts)) {
    for (const kind of ['gzip', 'brotli']) rows.push(...changesFor(file, kind, rule[kind]));
  }
  for (const [file, rule] of Object.entries(budget.pages || {})) {
    for (const kind of ['gzip', 'brotli']) rows.push(...changesFor(file, kind, rule[kind]));
  }
  // A cap is one number, and its history is the only record that it moved. Without this the cap
  // audit kept a reason that the documentation promised and never showed.
  for (const { rule, label } of capRules(budget)) {
    const history = rule.history || [];
    for (let i = 1; i < history.length; i++) {
      if (!(history[i].maxKB > history[i - 1].maxKB)) continue;
      rows.push(['`' + label + '`', 'maxKB', history[i - 1].maxKB + ' KB', history[i].maxKB + ' KB',
        history[i].date, history[i].reason]);
    }
  }
  return rows;
}

function changesFor(file, kind, rule) {
  const history = rule.history || [];
  const rows = [];
  for (let i = 1; i < history.length; i++) {
    if (history[i].ceiling > history[i - 1].ceiling) {
      rows.push(['`' + file + '`', kind, history[i - 1].ceiling + ' KB', history[i].ceiling + ' KB',
        history[i].date, history[i].reason]);
    }
  }
  return rows;
}

function pageRows(pages, budget) {
  return Object.entries(pages).map(([file, p]) => {
    const rule = budget.pages[file];
    return ['`' + file + '`', String(p.files), kb(p.gzip) + ' KB (' + rule.gzip.ceiling + ' KB ceiling)',
      kb(p.brotli) + ' KB (' + rule.brotli.ceiling + ' KB ceiling)'];
  });
}

function assetRows(assets, budget) {
  return Object.entries(assets).map(([dir, a]) => [
    '`' + dir + '/`', String(a.files), kb(a.raw) + ' KB', budget.assets[dir].maxKB + ' KB',
  ]);
}

function moduleRows(modules, total) {
  return Object.entries(modules)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MODULE_ROWS)
    .map(([file, bytes]) => ['`' + file + '`', kb(bytes) + ' KB', Math.round((bytes / total) * 100) + '%']);
}

function cssRows(css) {
  return Object.entries(css.sections)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MODULE_ROWS)
    .map(([name, bytes]) => [name, kb(bytes) + ' KB', Math.round((bytes / css.total) * 100) + '%']);
}

function pluginRows(plugins) {
  return plugins.map((p) => [
    '`' + p.file + '`', kb(p.source) + ' KB', kb(p.minified) + ' KB', kb(p.gzip) + ' KB', kb(p.brotli) + ' KB',
  ]);
}

function largestPluginRows(plugins) {
  return [...plugins]
    .sort((a, b) => b.brotli - a.brotli)
    .slice(0, PLUGIN_ROWS)
    .map((p) => ['`' + p.file + '`', kb(p.brotli) + ' KB', kb(p.gzip) + ' KB']);
}

function historyRows(text) {
  if (!text) return [];
  const entry = (e, artifact) => {
    // The first rows were written before `artifacts` existed, with the core and the stylesheet
    // under their own keys. They still describe the build, so read them instead of printing dashes.
    const stored = e.artifacts?.[artifact]
      ?? (artifact === 'dist/auroradocs.min.js' ? e.core
        : artifact === 'dist/auroradocs.min.css' ? e.css : null);
    return stored ? kb(stored.brotli) + ' KB' : '—';
  };
  return text
    .split('\n')
    .filter(Boolean)
    .slice(-8)
    .map((line) => JSON.parse(line))
    .map((e) => [e.date, e.version || '—', e.environment?.node || '—',
      entry(e, 'dist/auroradocs.min.js'), entry(e, 'dist/auroradocs.lite.min.js'),
      entry(e, 'dist/auroradocs.full.min.js'), entry(e, 'dist/auroradocs.min.css'),
      e.pages?.['playground.html'] ? kb(e.pages['playground.html'].brotli) + ' KB' : '—',
      e.commit ? e.commit.slice(0, 7) : '—']);
}

function docsBlock(snap, historyText) {
  const { sizes, plugins, pages, assets, core, css, budget, configs } = snap;
  const changes = budgetChangeRows(budget);
  const history = historyRows(historyText ?? read(HISTORY));
  return [
    START,
    '### Bundle sizes',
    '',
    '`npm run sizes` prints this section from the files on disk; `npm run sizes:write` rewrites it,',
    'and `npm run sizes:check` (part of `npm run check`) fails when any figure here, in the README',
    'or in the CHANGELOG is stale. Minified, before compression:',
    '',
    table(['File', 'Size'], artifactRows(sizes, plugins)),
    '',
    '**Lower-effort encodings.** Quality 11 is the like-for-like baseline; a host that does not spend',
    'maximum effort serves more. `gzip -6` and brotli quality 9 are what those users download:',
    '',
    table(['File', 'gzip 6', 'brotli q9'], ARTIFACTS.map((file) => ['`' + file + '`', kb(sizes[file].gzip6) + ' KB', kb(sizes[file].brotli9) + ' KB'])),
    '',
    '### Ceilings and caps',
    '',
    '`size-budget.json` holds a gzip and a brotli ceiling for every published file and',
    'page. Each ceiling carries a floor: a build passes only while it stays that far below the',
    'ceiling, so passing always leaves room for the next change. A ceiling only moves through',
    '`npm run sizes:ratchet` (down, to the measured size plus its floor, so the room the next change is',
    'allowed is not given back) or `npm run sizes:raise` (up, with a reason),',
    'which record the change in this table and in `CHANGELOG.md`. The plugin and package caps are in',
    'the same file.',
    '',
    table(['File', 'Metric', 'Ceiling', 'Floor', 'Headroom', 'Since'], budgetRows(sizes, pages, configs, budget)),
    '',
    changes.length
      ? 'Ceilings and caps raised since the budgets were introduced:\n\n'
        + table(['File', 'Metric', 'From', 'To', 'Date', 'Reason'], changes)
      : 'No ceiling or cap has been raised since the budgets were introduced.',
    '',
    '#### File caps',
    '',
    'Two downloads are capped with a single number rather than a ceiling and a floor:',
    'the declarations a TypeScript user gets, and the example pages\' shared chrome, which a reader',
    'downloads with every demo. A floor would be most of what either file may grow by, so the cap',
    'is the whole limit.',
    '',
    table(['File', 'Used', 'Cap', 'Free'], capRows(budget)),
    '',
    '### Reference configurations',
    '',
    'Most integrations load the core and a handful of plugins, not the',
    'full bundle. These named sets are budgeted so the common choice cannot drift unnoticed:',
    '',
    table(['Configuration', 'Files', 'gzip', 'brotli'], Object.entries(configs).map(([name, payload]) => {
      const rule = budget.configs[name];
      const free = (r, m) => (r.ceiling - r.floor - m / 1024).toFixed(1);
      return ['`' + name + '`', String(payload.files),
        kb(payload.gzip) + ' KB (' + free(rule.gzip, payload.gzip) + ' KB free)',
        kb(payload.brotli) + ' KB (' + free(rule.brotli, payload.brotli) + ' KB free)'];
    })),
    '',
    '### Page payloads',
    '',
    'A page pays for every script and stylesheet it references, compressed, and',
    'those files are fetched separately, so the sum is the real transfer cost. `playground.html`',
    'loads the core, the stylesheet, every plugin and AuroraBox.',
    '',
    table(['Page', 'Files', 'gzip', 'brotli'], pageRows(pages, budget)),
    '',
    '### Asset payloads',
    '',
    'These folders ship and load at run time without being scripts:',
    '',
    table(['Folder', 'Files', 'Size', 'Cap'], assetRows(assets, budget)),
    '',
    '### Where the bytes come from',
    '',
    'The core is a concatenation rather than a module graph, so',
    'there is nothing for esbuild\'s metafile to attribute. `node scripts/feature-cost.mjs` measures',
    'each file by leaving it out of a full build and comparing brotli sizes (`--without a,b` asks the',
    'same question about a group). The files share one compression dictionary, so the column does not',
    'add up exactly, but it ranks them honestly:',
    '',
    table(['Source file', 'Compressed cost', 'Share of the core'], moduleRows(core.modules, core.total)),
    '',
    '#### Where the stylesheet\'s bytes go',
    '',
    'The same leave-one-out measurement over the sections the',
    'stylesheet already marks with comments:',
    '',
    table(['Section', 'Compressed cost', 'Share of the CSS'], cssRows(css)),
    '',
    '### Plugins',
    '',
    'Source, minified, and what a page downloads for that script alone. A plugin',
    'over ' + budget.plugins.maxEachKB + ' KB minified or ' + budget.plugins.maxEachBrotliKB + ' KB brotli fails the budget, and so',
    'does the set over ' + budget.plugins.totalMinifiedKB + ' KB minified or ' + budget.plugins.totalBrotliKB + ' KB brotli.',
    '',
    table(['Plugin', 'Source', 'Minified', 'gzip', 'brotli'], pluginRows(plugins)),
    '',
    '#### Largest downloads',
    '',
    'The plugin set sorted by what it costs to fetch, rather than by source:',
    '',
    table(['Plugin', 'brotli', 'gzip'], largestPluginRows(plugins)),
    '',
    'Inside the full bundle a plugin costs something different: `npm run cost -- --plugins` drops one',
    'already-minified plugin at a time from the full bundle and recompresses (about twenty seconds),',
    'so it is on demand rather than part of the check.',
    '',
    '### Size history',
    '',
    history.length
      ? '`npm run sizes:write` appends a row when the shipped numbers change\n(`size-history.jsonl`), so slow growth is visible instead of remembered. Each row names the\nversion and commit that produced it, and the tarball it packed.\n\n'
        + table(['Date', 'Version', 'Node', 'Core brotli', 'Lite brotli', 'Full brotli', 'CSS brotli', 'Playground brotli', 'Commit'], history)
      : '`npm run sizes:write` appends a row to `size-history.jsonl` when the shipped\nnumbers change, so slow growth is visible instead of remembered.',
    '',
    '`npm run sizes:check` also compares `size-baseline.json`, a committed snapshot of these numbers',
    'taken in the recorded environment (Node ' + ENVIRONMENT.node + ', zlib ' + ENVIRONMENT.zlib + ', ' + ENVIRONMENT.platform + ', ' + ENVIRONMENT.minifier + '), so a different zlib build',
    'asks for a deliberate re-measurement instead of reporting a phantom regression. `build-stamp.json`',
    'records which sources the distribution was built from, so sizes cannot describe a stale `dist/`.',
    END,
  ].join('\n');
}

/**
 * Which generated pages cannot be trusted for a measurement, and why.
 *
 * A budgeted page is only the page this tree renders if it was built after its sources; the
 * generated HTML is not tracked, so a stale copy is how a ceiling goes quietly wrong. This is the
 * structured answer — `[{ page, newer }]`, plus `missing` for a page that is not there — so a
 * caller that has a rule about one page and one source (the raise guard, for changelog.html and
 * CHANGELOG.md) reads the facts rather than matching `staleSite()`'s wording.
 */
function stalePages(budget = budgets()) {
  const pages = Object.keys(budget.site?.pages || {});
  // Which sources each generated page is rendered from. This asks the page set the build itself
  // renders from rather than a second list here: a hand-kept map covered seven pages, so a
  // ceiling on any of the other Markdown pages could be moved from HTML older than its source.
  // The builder has its own generator, which `npm run check` validates with `--check`.
  const sourcesOf = (page) => {
    if (page.endsWith('builder.html')) return ['scripts/build-builder.mjs'];
    const source = DOC_PAGES.find((entry) => entry.target === page)?.source;
    return source ? [source, 'build-docs.mjs'] : ['build-docs.mjs'];
  };
  const stale = [];
  for (const page of pages) {
    const file = path.join(ROOT, page);
    if (!fs.existsSync(file)) {
      stale.push({ page, newer: [], missing: true });
      continue;
    }
    const built = fs.statSync(file).mtimeMs;
    const newer = sourcesOf(page)
      .filter((rel) => fs.existsSync(path.join(ROOT, rel)) && fs.statSync(path.join(ROOT, rel)).mtimeMs > built);
    if (newer.length) stale.push({ page, newer, missing: false });
  }
  return stale;
}

/**
 * Why the generated pages cannot be trusted for a measurement, or null when they can: the first
 * stale page, as a sentence for a person. Decisions belong on `stalePages()`.
 */
function staleSite(budget = budgets()) {
  const first = stalePages(budget)[0];
  if (!first) return null;
  return first.missing
    ? first.page + ' is missing; run `npm run docs`'
    : first.page + ' is older than ' + first.newer.join(' and ') + '; run `npm run docs:build`';
}

/**
 * Everything a ceiling is compared with. `buildSite` is set only by the modes that assert a
 * measurement; a read-only command must not rewrite the tree to answer a question.
 */
function snapshot({ buildSite = false, only = null } = {}) {
  const budget = budgets();
  // `only` is one ceiling a guard is about to compare with: the same sections, measured the same
  // way, but without the leave-one-out build and the compression of every other page. A raise used
  // to run the whole report to read one number.
  const want = (section) => !only || only.section === section;
  const sizes = want('artifacts') ? (only ? { [only.name]: measure(only.name) } : artifactSizes()) : {};
  // Plugin sizes compress every plugin twice and no ceiling is measured from them.
  const plugins = only ? [] : pluginSizes();
  const pages = {};
  for (const file of Object.keys(budget.pages || {})) {
    if (want('pages') && (!only || file === only.name)) pages[file] = pagePayload(file);
  }
  const configs = {};
  for (const [name, rule] of Object.entries(budget.configs || {})) {
    if (want('configs') && (!only || name === only.name)) {
      const payload = setPayload(rule.files);
      // The wire size is the compressed bytes plus one request's framing per file: a ceiling in
      // the same shape as gzip and brotli, so it has a history, a measured value and a raise path.
      configs[name] = Object.assign({}, payload, { wire: payload.gzip + payload.files * (budget.requestOverheadBytes || 0) });
    }
  }
  const sources = {};
  for (const file of Object.keys(budget.sources || {})) {
    if (!want('sources') || (only && file !== only.name)) continue;
    sources[file] = { raw: fs.existsSync(path.join(ROOT, file)) ? fs.statSync(path.join(ROOT, file)).size : 0 };
  }
  // Pages are measured in bytes, like every other ceiling. Only `buildSite` rebuilds the generated
  // documentation; everywhere else the files are measured as they are and `staleSite()` decides
  // whether that is allowed to count.
  const site = want('site') ? measureSitePages(budget, { build: buildSite }) : {};
  return {
    budget, sizes, plugins, pages, configs, sources, site,
    assets: only ? null : assetSizes(),
    core: only ? null : leaveOneOut(),
    css: only ? null : cssCosts(),
  };
}

/** README has exactly two size sentences; both are prose, so replace the numbers in place. */
function syncReadme(text, sizes) {
  const problems = [];
  const core = sizes['dist/auroradocs.min.js'];
  const lite = sizes['dist/auroradocs.lite.min.js'];
  const full = sizes['dist/auroradocs.full.min.js'];

  const fullRe = /(full\.min\.js` is the core \*\*plus every shipped plugin\*\* in one file \()([\d.]+) KB,\s*([\d.]+) KB gzip\)/;
  if (fullRe.test(text)) {
    text = text.replace(fullRe, (m, head) => head + kb(full.raw) + ' KB, ' + kb(full.gzip) + ' KB gzip)');
  } else problems.push('README.md: full-bundle sentence not found');

  const liteRe = /(lite\.min\.js` leaves out table editing and column resizing \()([\d.]+) KB, ([\d.]+) KB\s*gzip, against ([\d.]+) KB/;
  if (liteRe.test(text)) {
    text = text.replace(liteRe, (m, head) => head + kb(lite.raw) + ' KB, ' + kb(lite.gzip) + ' KB gzip, against ' + kb(core.gzip) + ' KB');
  } else problems.push('README.md: lite-bundle sentence not found');

  return { text, problems };
}

/** The CHANGELOG's distribution bullet repeats the lite and full figures. */
function syncChangelog(text, sizes) {
  const problems = [];
  const core = sizes['dist/auroradocs.min.js'];
  const lite = sizes['dist/auroradocs.lite.min.js'];
  const full = sizes['dist/auroradocs.full.min.js'];

  const liteRe = /(column resizing \()([\d.]+)( KB\s*gzip against )([\d.]+)( KB)/;
  if (liteRe.test(text)) {
    text = text.replace(liteRe, (m, a, b, c, d, e) => a + kb(lite.gzip) + c + kb(core.gzip) + e);
  } else problems.push('CHANGELOG.md: lite/core sentence not found');

  const fullRe = /(full\.min\.js` is the core plus every plugin \()([\d.]+)( KB\s*gzip\))/;
  if (fullRe.test(text)) {
    text = text.replace(fullRe, (m, a, b, c) => a + kb(full.gzip) + c);
  } else problems.push('CHANGELOG.md: full-bundle sentence not found');

  return { text, problems };
}

function currentBlock(apiText) {
  const start = apiText.indexOf(START);
  const end = apiText.indexOf(END);
  if (start < 0 || end < 0 || end < start) return null;
  return apiText.slice(start, end + END.length);
}

function withBlock(apiText, block) {
  const existing = currentBlock(apiText);
  if (existing === null) {
    console.error('size-report: docs/API.md is missing ' + START + ' ... ' + END);
    process.exit(2);
  }
  return apiText.replace(existing, block);
}

// Deliberately no date: `--write` must be byte-for-byte deterministic, so running it twice
// produces no diff and a determinism check can prove it. The history carries the dates.
function baselineOf(snap) {
  return {
    schemaVersion: BASELINE_SCHEMA,
    environment: ENVIRONMENT,
    artifacts: snap.sizes,
    modules: snap.core.modules,
    plugins: Object.fromEntries(snap.plugins.map((p) => [p.file, { minified: p.minified, gzip: p.gzip, brotli: p.brotli }])),
    pages: snap.pages,
    configs: snap.configs,
  };
}

function fmtDelta(bytes) {
  const sign = bytes > 0 ? '+' : '';
  return Math.abs(bytes) >= 1024 ? sign + (bytes / 1024).toFixed(1) + ' KB' : sign + bytes + ' B';
}

/** Artifact and module changes against the committed baseline, for reports and failures. */
function deltas(snap) {
  const file = path.join(ROOT, BASELINE);
  if (!fs.existsSync(file)) return { rows: [], modules: [], missing: true };
  let saved;
  try {
    saved = readBaseline(file);
  } catch (error) {
    if (!(error instanceof BaselineError)) throw error;
    return { rows: [], modules: [], missing: true, error: error.message };
  }
  const rows = [];
  for (const artifact of ARTIFACTS) {
    const before = saved.artifacts?.[artifact];
    if (!before) continue;
    for (const kind of ['gzip', 'brotli']) {
      const change = snap.sizes[artifact][kind] - before[kind];
      if (change) rows.push({ artifact, kind, change });
    }
  }
  const modules = Object.entries(snap.core.modules)
    .map(([name, bytes]) => ({ name, change: bytes - (saved.modules?.[name] ?? bytes) }))
    .filter((m) => m.change)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 5);
  const plugins = snap.plugins
    .map((p) => ({ name: p.file, change: p.brotli - (saved.plugins?.[p.file]?.brotli ?? p.brotli) }))
    .filter((p) => p.change)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 5);
  const pages = Object.entries(snap.pages)
    .map(([name, p]) => ({ name, change: p.brotli - (saved.pages?.[name]?.brotli ?? p.brotli) }))
    .filter((p) => p.change);
  return { rows, modules, plugins, pages, missing: false };
}

function reportDeltas(snap) {
  const d = deltas(snap);
  if (d.missing) {
    console.log(d.error || 'No baseline yet: run `npm run sizes:write` to record one.');
    return;
  }
  if (!d.rows.length && !d.modules.length) {
    console.log('Change since baseline: none.');
    return;
  }
  console.log('Change since baseline:');
  for (const row of d.rows) console.log('  ' + fmtDelta(row.change).padStart(8) + '  ' + row.artifact + ' ' + row.kind);
  for (const row of d.modules) console.log('  ' + fmtDelta(row.change).padStart(8) + '  ' + row.name + ' (compressed)');
  for (const row of d.plugins) console.log('  ' + fmtDelta(row.change).padStart(8) + '  plugins/' + row.name + ' (brotli)');
  for (const row of d.pages) console.log('  ' + fmtDelta(row.change).padStart(8) + '  ' + row.name + ' (brotli payload)');
}

function syncCounts(text, count) {
  return text
    .replace(/all \d+ plugins/g, 'all ' + count + ' plugins')
    .replace(/all \d+ plugin files/g, 'all ' + count + ' plugin files')
    .replace(/\b\d+ optional plugins/g, count + ' optional plugins');
}

/** Growth against the committed baseline, which the per-plugin caps are too coarse to see. */
function growthProblems(snap) {
  const file = path.join(ROOT, BASELINE);
  if (!fs.existsSync(file)) return [];
  try {
    return pluginGrowthProblems(snap.plugins, readBaseline(file).plugins, snap.budget.plugins?.growthKB ?? 2);
  } catch {
    return [];
  }
}

function compareProblems(snap) {
  const problems = [];
  const add = (kind, text) => problems.push({ kind, text });
  const api = read(API_DOC);
  if (currentBlock(read(SIZE_DOC)) !== docsBlock(snap)) add('docs', SIZE_DOC + ': generated size block is stale (run `npm run sizes:write`)');

  const readmeText = read('README.md');
  const readme = syncReadme(readmeText, snap.sizes);
  for (const p of readme.problems) add('docs', p);
  if (readme.text !== readmeText) add('docs', 'README.md: size sentences are stale');
  if (syncCounts(readmeText, snap.plugins.length) !== readmeText) add('docs', 'README.md: plugin counts are stale');
  if (syncCounts(api, snap.plugins.length) !== api) add('docs', 'docs/API.md: plugin counts are stale');

  const changelogText = read('CHANGELOG.md');
  const changelog = syncChangelog(changelogText, snap.sizes);
  for (const p of changelog.problems) add('docs', p);
  if (changelog.text !== changelogText) add('docs', 'CHANGELOG.md: distribution figures are stale');

  for (const p of budgetProblems(snap.budget, changelogText)) add('budget', p);
  for (const p of growthProblems(snap)) add('budget', p);
  // The caps that are one number: the declarations and the example pages' shared stylesheets.
  for (const p of fileCapProblems(snap.budget, ROOT)) add('budget', p);
  for (const p of capProblems(snap.budget, changelogText)) add('budget', p);
  // The one gate: every ceiling in every section — artifacts, pages, configurations, documentation
  // sources and generated site pages — is compared with `ceiling - floor` here, not only in the
  // fast unit test.
  for (const entry of budgetCeilings(snap.budget)) {
    const measured = measuredBytes(entry, snap);
    if (measured === undefined) continue;
    const free = headroom(entry.rule, measured);
    if (free < 0) {
      add('budget', ceilingLabel(entry) + ' is ' + Math.abs(free).toFixed(1) + ' KB over its '
        + entry.rule.ceiling + ' KB ceiling minus the ' + entry.rule.floor + ' KB floor (measured '
        + (measured / 1024).toFixed(1) + ' KB)');
    }
  }

  const stamp = checkStamp();
  if (!stamp.ok) {
    add('environment', stamp.stamped === null
      ? 'build-stamp.json: missing; run `npm run build`'
      : 'build-stamp.json does not match js/, css/ or plugins/: the documented sizes describe a stale dist; run `npm run build`');
  }

  const file = path.join(ROOT, BASELINE);
  if (!fs.existsSync(file)) add('baseline', BASELINE + ': missing');
  else {
    let saved = null;
    try {
      saved = readBaseline(file);
    } catch (error) {
      if (!(error instanceof BaselineError)) throw error;
      add('baseline', error.message);
    }
    if (saved?.environment) {
      const changed = ENVIRONMENT_KEYS.filter((k) => saved.environment[k] !== ENVIRONMENT[k]);
      if (changed.length) {
        add('environment', 'measurement environment changed ('
          + changed.map((k) => k + ' ' + saved.environment[k] + ' → ' + ENVIRONMENT[k]).join(', ')
          + '); the baseline and the documented sizes were measured with the old one — run `npm run sizes:write` to re-measure');
      } else {
        const coverage = baselineCoverage(saved, {
          artifacts: ARTIFACTS,
          configs: Object.keys(snap.budget.configs || {}),
          pages: Object.keys(snap.budget.pages || {}),
          plugins: snap.plugins.map((p) => p.file),
        });
        if (coverage.missing.length || coverage.gone.length) {
          add('baseline', BASELINE + ': does not describe this build ('
            + [...coverage.missing, ...coverage.gone].join(', ') + '); run `npm run sizes:write` after reviewing the change');
        }
        // Name the files that moved: "core grew 1.2 KB" is not actionable without this.
        const movers = Object.entries(baselineOf(snap).modules)
          .map(([name, bytes]) => ({ name, change: bytes - (saved.modules?.[name] ?? bytes) }))
          .filter((m) => m.change)
          .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
        if (movers.length) {
          add('baseline', BASELINE + ': compressed core modules moved: '
            + movers.slice(0, 5).map((m) => m.name + ' ' + fmtDelta(m.change)).join(', ')
            + ' — run `npm run sizes:write` after reviewing them');
        }
        for (const name of Object.keys(saved.modules || {})) {
          if (!(name in snap.core.modules)) add('baseline', BASELINE + ': ' + name + ' no longer exists');
        }
      }
    }
  }
  return problems;
}

function capRows(budget) {
  return fileCaps(budget, ROOT).map((cap) => ['`' + cap.file + '`', kb(cap.measuredKB * 1024) + ' KB',
    cap.maxKB + ' KB', (cap.maxKB - cap.measuredKB).toFixed(1) + ' KB']);
}

/** What `npm pack` would ship, recorded with the row so the download is tracked with the bytes. */
function packInfo() {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['pack', '--dry-run', '--json', '--ignore-scripts'], {
        cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 16 * 1024 * 1024,
      });
    const info = JSON.parse(out)[0];
    return { packedBytes: info.size, unpackedBytes: info.unpackedSize, files: info.files.length };
  } catch {
    return null;
  }
}

/** The row for this measurement, with the provenance that makes a number traceable. */
function historyEntry(snap, measured) {
  return {
    ...measured,
    version: PACKAGE_VERSION,
    commit: process.env.GITHUB_SHA || null,
    pack: packInfo(),
  };
}

/**
 * The history file after this measurement. The shipped numbers are compared before `npm pack` is
 * run, so a current tree costs nothing and `--write` stays deterministic.
 */
function nextHistory(snap) {
  const file = path.join(ROOT, HISTORY);
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const compact = (m) => ({ gzip: m.gzip, brotli: m.brotli });
  const measured = {
    date: today(),
    environment: { node: ENVIRONMENT.node, zlib: ENVIRONMENT.zlib },
    artifacts: Object.fromEntries(ARTIFACTS.map((f) => [f, compact(snap.sizes[f])])),
    pages: Object.fromEntries(Object.entries(snap.pages).map(([f, p]) => [f, { gzip: p.gzip, brotli: p.brotli }])),
    plugins: {
      minified: snap.plugins.reduce((n, p) => n + p.minified, 0),
      brotli: snap.plugins.reduce((n, p) => n + p.brotli, 0),
    },
    core: {
      raw: snap.sizes['dist/auroradocs.min.js'].raw,
      gzip: snap.sizes['dist/auroradocs.min.js'].gzip,
      brotli: snap.sizes['dist/auroradocs.min.js'].brotli,
    },
    css: { gzip: snap.sizes['dist/auroradocs.min.css'].gzip, brotli: snap.sizes['dist/auroradocs.min.css'].brotli },
  };
  const lines = current.split('\n').filter(Boolean);
  const last = lines.length ? JSON.parse(lines[lines.length - 1]) : null;
  if (last && JSON.stringify(last.artifacts) === JSON.stringify(measured.artifacts)
    && JSON.stringify(last.pages) === JSON.stringify(measured.pages)
    && JSON.stringify(last.plugins) === JSON.stringify(measured.plugins)) {
    return { text: current, added: false, entry: last };
  }
  const entry = historyEntry(snap, measured);
  lines.push(JSON.stringify(entry));
  return { text: lines.join('\n') + '\n', added: true, entry };
}

function report(snap) {
  const budget = snap.budget;
  console.log('Size report (' + today() + ', Node ' + ENVIRONMENT.node + ', zlib ' + ENVIRONMENT.zlib + ', ' + ENVIRONMENT.platform + ')');
  const diffFirst = args.includes('--diff');
  if (diffFirst) {
    reportDeltas(snap);
    console.log('');
  }
  console.log(table(['File', 'Size'], ARTIFACTS.map((file) => [file, describe(snap.sizes[file])])));
  console.log('');
  console.log('Headroom against size-budget.json (allowed = ceiling - floor):');
  let over = 0;
  for (const entry of budgetCeilings(budget)) {
    const measured = measuredBytes(entry, snap);
    if (measured === undefined) continue;
    const free = headroom(entry.rule, measured);
    if (free < 0) {
      over++;
      annotateError(ceilingLabel(entry) + ' is ' + Math.abs(free).toFixed(1) + ' KB over its ceiling',
        { file: /\.[a-z]+$/.test(entry.name) ? entry.name : undefined, title: 'Size budget' });
    }
    console.log('  ' + (free < 0 ? 'OVER ' : 'ok   ') + ceilingLabel(entry) + ': ' + free.toFixed(1) + ' KB free');
  }
  const pluginMin = snap.plugins.reduce((n, p) => n + p.minified, 0) / 1024;
  const pluginBrotli = snap.plugins.reduce((n, p) => n + p.brotli, 0) / 1024;
  const worst = [...snap.plugins].sort((a, b) => b.minified - a.minified)[0];
  const pluginOver = worst.minified / 1024 > budget.plugins.maxEachKB
    || pluginMin > budget.plugins.totalMinifiedKB
    || snap.plugins.some((p) => p.brotli / 1024 > budget.plugins.maxEachBrotliKB)
    || pluginBrotli > budget.plugins.totalBrotliKB;
  console.log('  ' + (pluginOver ? 'OVER' : 'ok  ') + ' plugins: largest ' + worst.file + ' ' + kb(worst.minified)
    + ' KB (cap ' + budget.plugins.maxEachKB + '), total ' + pluginMin.toFixed(1) + ' KB minified / '
    + pluginBrotli.toFixed(1) + ' KB brotli');
  console.log('');
  if (!diffFirst) {
    reportDeltas(snap);
    console.log('');
  }
  console.log('Largest compressed costs (leave-one-out, brotli):');
  for (const [file, bytes] of Object.entries(snap.core.modules).sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    console.log('  ' + kb(bytes) + ' KB  ' + file);
  }
  console.log('Stylesheet sections:');
  for (const [name, bytes] of Object.entries(snap.css.sections).sort((a, b) => b[1] - a[1]).slice(0, 5)) {
    console.log('  ' + kb(bytes) + ' KB  ' + name);
  }
  process.exitCode = over || pluginOver ? 1 : 0;
}

/** The ceiling a command names, refusing a stale generated page before anything is measured. */
function namedCeiling(target, metric, usage) {
  const budget = budgets();
  const entry = budgetCeilings(budget).find((candidate) => candidate.name === target && candidate.kind === metric);
  if (!entry) {
    console.error(usage);
    process.exit(2);
  }
  if (entry.section === 'site') {
    const stale = staleSite(budget);
    if (stale) {
      console.error('size-report: ' + stale + '; a page ceiling cannot be moved from a stale page.');
      process.exit(2);
    }
  }
  return { budget, entry };
}

/** The measured size of a named ceiling, in KB, for the guards that compare against it. */
function measuredKBOf(entry) {
  return measuredBytes(entry, snapshot({ only: entry })) / 1024;
}

/** The budget rule for a `maxKB` cap, from the one place the caps are declared. */
function capRule(budget, file) {
  if (file === 'index.d.ts' && typeof budget.types?.maxKB === 'number') {
    return { section: 'types', name: file, kind: 'maxKB', rule: budget.types };
  }
  for (const section of CAP_SECTIONS) {
    const rule = budget[section]?.[file];
    if (rule && typeof rule.maxKB === 'number') return { section, name: file, kind: 'maxKB', rule };
  }
  return null;
}

/** Every cap that carries a history row, with the label its messages use. */
function capRules(budget) {
  const rules = [];
  if (typeof budget.types?.maxKB === 'number') rules.push({ rule: budget.types, label: 'index.d.ts' });
  for (const section of CAP_SECTIONS) {
    for (const [file, rule] of Object.entries(budget[section] || {})) {
      if (file.startsWith('$') || !rule || typeof rule.maxKB !== 'number') continue;
      rules.push({ rule, label: file });
    }
  }
  return rules;
}

/** The cap histories the check reads: a cap move records its reason like a ceiling does. */
function capProblems(budget, changelog) {
  const problems = [];
  for (const { rule, label } of capRules(budget)) {
    const history = Array.isArray(rule.history) ? rule.history : [];
    for (const [i, row] of history.entries()) {
      if (!row.date || !row.reason) {
        problems.push(label + ': a cap history entry needs a date and a reason');
      }
      if (i === history.length - 1 && row.maxKB !== rule.maxKB) {
        problems.push(label + ': the last cap history entry (' + row.maxKB
          + ' KB) does not match the ' + rule.maxKB + ' KB cap; run the raise tool rather than editing the budget');
      }
      if (typeof row.maxKB !== 'number' || !Number.isFinite(row.maxKB)) {
        problems.push(label + ': a cap history entry needs the maxKB it recorded');
      } else if (i > 0 && row.maxKB < history[i - 1].maxKB) {
        // A cap only moves up through the raise tool, so a lower row is a hand edit or a revert.
        problems.push(label + ': the cap went down from ' + history[i - 1].maxKB + ' KB to '
          + row.maxKB + ' KB; `sizes:raise` only moves a cap up, so a lower entry is a hand edit');
      }
      const badReason = reasonProblem(row);
      if (badReason) problems.push(label + ': ' + badReason + ' (the cap raise to ' + row.maxKB + ' KB)');
      if (row.reason && !changelog.toLowerCase().includes(String(row.reason).toLowerCase())) {
        problems.push(label + ': the cap raise to ' + row.maxKB
          + ' KB needs its reason in CHANGELOG.md: "' + row.reason + '"');
      }
    }
  }
  return problems;
}

/** Record a deliberate move with the measurement behind it. */
function recordCeiling(budget, entry, ceiling, measuredKB, reason) {
  entry.rule.ceiling = ceiling;
  entry.rule.history.push({ date: today(), ceiling, measured: Number(measuredKB.toFixed(2)), reason });
  writeJSON(BUDGET_FILE, budget);
}

/** Rebuild the generated documentation pages, so a page ceiling is measured against this tree. */
function buildDocs() {
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'build-docs.mjs')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    console.error('size-report: the documentation build failed:\n'
      + String(err.stdout || err.stderr || err.message).slice(0, 2000));
    process.exit(1);
  }
}

/**
 * Raise a `maxKB` cap deliberately. The caps have no floor and no measured page behind them, so the
 * room rule is the same one the ceilings use with a floor of zero; the move and its reason are
 * recorded in the cap's own history so the check can audit it.
 */
function raiseCap(target, ceilingText, reason) {
  const budget = budgets();
  const entry = capRule(budget, target);
  if (!entry) {
    console.error('size-report: ' + target + ' is not a capped file; the caps are index.d.ts and the\n'
      + '  files in the `styles` and `icons` sections of size-budget.json.');
    process.exit(2);
  }
  const { rule } = entry;
  const ceiling = Number(ceilingText);
  if (!Number.isFinite(ceiling) || ceiling <= rule.maxKB) {
    console.error('size-report: the new cap must be a number above the current ' + rule.maxKB + ' KB');
    process.exit(2);
  }
  if (reasonProblem({ date: today(), reason })) {
    console.error('size-report: ' + reasonProblem({ date: today(), reason }));
    process.exit(2);
  }
  const measured = fileCaps(budget, ROOT).find((cap) => cap.file === target);
  const measuredKB = measured ? measured.measuredKB : Infinity;
  if (!Number.isFinite(measuredKB)) {
    console.error('size-report: ' + target + ' does not exist, so its cap cannot be measured');
    process.exit(2);
  }
  const problem = raiseProblem({
    ceiling, measuredKB, floor: 0, force: args.includes('--force'),
  });
  if (problem) {
    console.error('size-report: ' + problem);
    process.exit(2);
  }
  const line = '- Size budget: `' + target + '` maxKB cap raised to ' + ceiling + ' KB (' + reason + ').';
  const previous = read('CHANGELOG.md');
  if (!previous.includes(line)) {
    const marker = '### Build and tests\n';
    const at = previous.indexOf(marker);
    write('CHANGELOG.md', at < 0
      ? previous.trimEnd() + '\n' + line + '\n'
      : previous.slice(0, at + marker.length) + line + '\n' + previous.slice(at + marker.length));
  }
  rule.maxKB = ceiling;
  if (!Array.isArray(rule.history)) rule.history = [];
  rule.history.push({ date: today(), maxKB: ceiling, measured: Number(measuredKB.toFixed(2)), reason });
  writeJSON(BUDGET_FILE, budget);
  console.log('raised ' + target + ' maxKB cap to ' + ceiling + ' KB');
  console.log('recorded in size-budget.json and CHANGELOG.md');
  console.log('next: npm run sizes:write');
  process.exit(0);
}

function raise() {
  const [target, metric, ceilingText, ...reasonWords] = args.slice(raiseAt + 1).filter((arg) => arg !== '--force');
  const reason = reasonWords.join(' ').trim();
  if (metric === 'maxKB') return raiseCap(target, ceilingText, reason);
  // Every raise writes a line into CHANGELOG.md, and changelog.html is rendered from it. Rebuild
  // that page first, so staleness the raise is about to create cannot make the guard refuse the
  // raise itself; build it again after the line, so the ceiling is measured against the page that
  // ships. This reads the structured staleness, not `staleSite()`'s wording. A page stale for any
  // other source keeps the guard's refusal.
  const pageRaise = Object.prototype.hasOwnProperty.call(budgets().site?.pages || {}, target);
  const changelogStale = () => stalePages()
    .some((entry) => entry.page === 'changelog.html' && entry.newer.includes('CHANGELOG.md'));
  if (pageRaise && changelogStale()) buildDocs();
  const { budget, entry: ceilingEntry } = namedCeiling(target, metric,
    'usage: npm run sizes:raise -- <file> <gzip|brotli|raw|maxKB|wire> <ceilingKB> <reason> [--force]\n'
    + '  <file> is a key from size-budget.json (artifacts, pages, configs, sources or site), or a\n'
    + '  capped file with <maxKB> (index.d.ts and the `styles` and `icons` sections).');
  const { rule } = ceilingEntry;
  const ceiling = Number(ceilingText);
  if (!Number.isFinite(ceiling) || ceiling <= rule.ceiling) {
    console.error('size-report: the new ceiling must be a number above the current ' + rule.ceiling + ' KB');
    process.exit(2);
  }
  if (reasonProblem({ date: today(), reason })) {
    console.error('size-report: ' + reasonProblem({ date: today(), reason }));
    process.exit(2);
  }
  // A raise is for bytes that exist, not for prose nobody has written yet: the ceiling may not sit
  // more than its floor plus 1 KB above what the tree measures now. `--force` is for a surface that
  // is deliberately being given room, and says so in the history.
  // The line goes in before the measurement, so a page that carries it is measured with it.
  const previousChangelog = read('CHANGELOG.md');
  const line = '- Size budget: `' + target + '` ' + metric + ' ceiling raised to ' + ceiling + ' KB (' + reason + ').';
  const wroteLine = !previousChangelog.includes(line);
  if (wroteLine) {
    const marker = '### Build and tests\n';
    const at = previousChangelog.indexOf(marker);
    write('CHANGELOG.md', at < 0
      ? previousChangelog.trimEnd() + '\n' + line + '\n'
      : previousChangelog.slice(0, at + marker.length) + line + '\n' + previousChangelog.slice(at + marker.length));
  }
  if (pageRaise && changelogStale()) buildDocs();

  const measuredKB = measuredKBOf(ceilingEntry);
  const problem = raiseProblem({
    ceiling, measuredKB, floor: rule.floor || 0, force: args.includes('--force'),
  });
  if (problem) {
    // Nothing is recorded, so the line this attempt wrote comes out again, and a page raise must
    // rebuild the page it just built with that line: a refused raise leaves the tree as it found it.
    if (wroteLine) {
      write('CHANGELOG.md', previousChangelog);
      if (pageRaise) buildDocs();
    }
    console.error('size-report: ' + problem);
    process.exit(2);
  }
  recordCeiling(budget, ceilingEntry, ceiling, measuredKB, reason);

  console.log('raised ' + target + ' ' + metric + ' to ' + ceiling + ' KB');
  console.log('recorded in size-budget.json and CHANGELOG.md');
  console.log('next: npm run sizes:write');
  process.exit(0);
}

/** A deliberate lowering that is not the ratchet's `measured + floor`, e.g. after a wrong raise. */
function lower() {
  const [target, metric, ceilingText, ...reasonWords] = args.slice(lowerAt + 1);
  const reason = reasonWords.join(' ').trim();
  const { budget, entry: ceilingEntry } = namedCeiling(target, metric,
    'usage: npm run sizes:lower -- <file> <gzip|brotli|raw> <ceilingKB> <reason>');
  const ceiling = Number(ceilingText);
  const measuredKB = measuredKBOf(ceilingEntry);
  const problem = lowerProblem({ ceiling, current: ceilingEntry.rule.ceiling, measuredKB });
  if (problem) {
    console.error('size-report: ' + problem);
    process.exit(2);
  }
  if (!reason) {
    console.error('size-report: a lowering needs a reason; it is recorded in the budget history');
    process.exit(2);
  }
  recordCeiling(budget, ceilingEntry, ceiling, measuredKB, reason);
  console.log('lowered ' + ceilingLabel(ceilingEntry) + ' to ' + ceiling + ' KB');
  console.log('next: npm run sizes:write');
  process.exit(0);
}

/**
 * Restore the floor where the measurement moved inside it without passing the ceiling. Nothing grew
 * and nothing was decided, so this records a floor repair rather than a raise.
 */
function relax(snap) {
  const budget = budgets();
  const rows = [];
  for (const entry of budgetCeilings(budget)) {
    const measured = measuredBytes(entry, snap);
    if (measured === undefined) continue;
    const state = relaxState({ ceiling: entry.rule.ceiling, floor: entry.rule.floor, measuredKB: measured / 1024 });
    if (state.due) rows.push({ ...entry, next: state.next, measuredKB: measured / 1024 });
  }
  if (!rows.length) {
    console.log('size-report: no ceiling is inside its floor; nothing to relax.');
    return;
  }
  for (const row of rows) {
    console.log('relax  ' + ceilingLabel(row) + ': ' + row.rule.ceiling + ' -> ' + row.next + ' KB');
    row.rule.ceiling = row.next;
    row.rule.history.push({
      date: today(), ceiling: row.next, measured: Number(row.measuredKB.toFixed(2)),
      reason: 'floor repair: the measurement moved inside the floor, not past the ceiling',
    });
  }
  writeJSON(BUDGET_FILE, budget);
  console.log('next: npm run sizes:write');
}

function explain(snap) {
  const stampFile = path.join(ROOT, 'build-stamp.json');
  const stamp = fs.existsSync(stampFile) ? JSON.parse(fs.readFileSync(stampFile, 'utf8')) : null;
  console.log('Explain (' + today() + ', Node ' + ENVIRONMENT.node + ', zlib ' + ENVIRONMENT.zlib + ', ' + ENVIRONMENT.platform + ')');
  console.log('Build stamp: ' + (stamp ? stamp.built : 'missing'));
  if (stamp) {
    const built = Date.parse(stamp.built);
    const newer = [];
    const walk = (dir, re) => {
      const root = path.join(ROOT, dir);
      if (!fs.existsSync(root)) return;
      for (const f of fs.readdirSync(root).filter((n) => re.test(n))) {
        if (fs.statSync(path.join(root, f)).mtimeMs > built) newer.push(dir + '/' + f);
      }
    };
    walk('js', /\.js$/);
    walk('css', /\.css$/);
    walk('plugins', /^aurora-[\w-]+\.js$/);
    console.log('Sources changed since that build: ' + (newer.length ? newer.join(', ') : 'none'));
  }
  reportDeltas(snap);
  const histFile = path.join(ROOT, HISTORY);
  if (fs.existsSync(histFile)) {
    const rows = fs.readFileSync(histFile, 'utf8').split('\n').filter(Boolean);
    if (rows.length) {
      const last = JSON.parse(rows[rows.length - 1]);
      console.log('Last recorded change: ' + last.date + ', core ' + kb(last.core.brotli) + ' KB brotli, CSS '
        + kb(last.css.brotli) + ' KB' + (last.plugins ? ', plugins ' + kb(last.plugins.brotli) + ' KB' : ''));
    }
  }
}

function ratchet(snap) {
  const budget = budgets();
  const rows = [];
  for (const entry of budgetCeilings(budget)) {
    const measured = measuredBytes(entry, snap);
    if (measured === undefined) continue;
    const state = ratchetState(budget, { ceiling: entry.rule.ceiling, floor: entry.rule.floor, measuredKB: measured / 1024 });
    if (state.due) rows.push({ ...entry, ...state });
  }
  // A wide drift is worked off over several weekly runs: one pull request that lowers thirty
  // numbers cannot be reviewed, and nobody reads it before merging.
  const max = maxArg ?? ratchetMaxPerRun(budget);
  const { now, later } = ratchetPlan(rows, max);
  if (!now.length) {
    console.log('size-report: no ceiling has slack above its floor; nothing to ratchet.');
    return;
  }
  for (const row of now) {
    console.log('ratchet  ' + ceilingLabel(row) + ': ' + row.rule.ceiling + ' -> ' + row.next + ' KB');
    row.rule.ceiling = row.next;
    row.rule.history.push({
      date: today(), ceiling: row.next, measured: Number((row.next - (row.rule.floor || 0)).toFixed(2)),
      reason: 'ratcheted to measured size plus the floor',
    });
  }
  writeJSON(BUDGET_FILE, budget);
  if (later.length) {
    console.log('ratchet: ' + later.length + ' more ceiling(s) are due; the next run lowers them'
      + ' (`ratchet.maxPerRun` is ' + max + ')');
  }
  console.log('next: npm run sizes:write');
}

if (mode === 'raise') {
  raise();
} else if (mode === 'lower') {
  lower();
} else {
  // Rebuilding the generated pages is a write, and only the modes that assert a measurement may do
  // it: `--raise`, `--lower` and `--explain` must not rewrite the tree to answer a question.
  const FRESH_SITE = new Set(['check', 'write', 'ratchet', 'relax']);
  const freshSite = FRESH_SITE.has(mode);
  const snap = snapshot({ buildSite: freshSite });
  if (!freshSite && mode === 'report') {
    const stale = staleSite();
    if (stale) console.log('note: ' + stale + '; measuring the files on disk.');
  }
  if (mode === 'report') {
    report(snap);
  } else if (mode === 'ratchet') {
    ratchet(snap);
  } else if (mode === 'relax') {
    relax(snap);
  } else if (mode === 'explain') {
    explain(snap);
  } else if (mode === 'write') {
    const stamp = checkStamp();
    if (!stamp.ok) {
      console.error('size-report: build-stamp.json does not match js/, css/ or plugins/; run `npm run build` first.');
      process.exit(2);
    }
    const changelogText = read('CHANGELOG.md');
    const budgetIssues = budgetProblems(snap.budget, changelogText);
    if (budgetIssues.length) {
      console.error(budgetIssues.join('\n'));
      process.exit(2);
    }
    // The history row is part of the generated block, so the block is rendered with the prospective
    // row and everything is written from those computed strings, not one file at a time.
    const history = nextHistory(snap);
    const api = read(API_DOC);
    const sizeDoc = read(SIZE_DOC);
    const readme = syncReadme(read('README.md'), snap.sizes);
    if (readme.problems.length) { console.error(readme.problems.join('\n')); process.exit(2); }
    const changelog = syncChangelog(changelogText, snap.sizes);
    if (changelog.problems.length) { console.error(changelog.problems.join('\n')); process.exit(2); }

    const outputs = [
      { file: API_DOC, text: syncCounts(api, snap.plugins.length) },
      { file: SIZE_DOC, text: withBlock(sizeDoc, docsBlock(snap, history.text)) },
      { file: 'README.md', text: syncCounts(readme.text, snap.plugins.length) },
      { file: 'CHANGELOG.md', text: changelog.text },
      { file: BASELINE, text: JSON.stringify(baselineOf(snap), null, 2) + '\n' },
    ];
    const currentHistory = fs.existsSync(path.join(ROOT, HISTORY)) ? read(HISTORY) : '';
    if (history.text !== currentHistory) outputs.push({ file: HISTORY, text: history.text });

    const changed = outputs.filter((out) => !fs.existsSync(path.join(ROOT, out.file))
      || read(out.file) !== out.text);

    if (args.includes('--dry-run')) {
      console.log('size-report: dry run; nothing written.');
      for (const out of outputs) console.log('  ' + (changed.includes(out) ? 'would write  ' : 'unchanged    ') + out.file);
      if (history.added) {
        console.log('  would append a history row (version ' + history.entry.version
          + ', commit ' + (history.entry.commit || 'not in CI') + ', tarball ' + (history.entry.pack
            ? (history.entry.pack.packedBytes / 1024).toFixed(0) + ' KB' : 'not measured') + ')');
      }
      reportDeltas(snap);
      process.exit(0);
    }

    for (const out of changed) write(out.file, out.text);
    console.log('size-report: ' + (changed.length
      ? 'wrote ' + changed.map((out) => out.file).join(', ')
      : 'wrote nothing; the tree was current')
      + (history.added ? ' and one history row' : ' (history unchanged)'));
  } else {
    const problems = compareProblems(snap);
    if (problems.length) {
      const kinds = new Set(problems.map((p) => p.kind));
      console.error('size-report: size state is stale:');
      for (const p of problems) console.error('  [' + p.kind + '] ' + p.text);
      for (const p of problems) annotateError(p.text, { title: 'Size state (' + p.kind + ')', file: fileIn(p.text) });
      console.error('');
      reportDeltas(snap);
      console.error(kinds.has('budget')
        ? 'Move a ceiling with `npm run sizes:ratchet` or `npm run sizes:raise`, then `npm run sizes:write`.'
        : 'Run `npm run sizes:write` and review the result.');
      process.exit(kinds.has('environment') ? 3 : kinds.has('budget') ? 4 : 1);
    }
    console.log('size-report: documented sizes, budgets and ' + BASELINE + ' match the files');
  }
}
