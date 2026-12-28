// The pull-request summary must stay readable and must report a budget failure without failing
// itself: the comment is the place a reviewer learns about it. The comparison must also be loud
// about a baseline it cannot read or one that no longer describes the build, and it must compare
// gzip as well as brotli, for every surface and every plugin.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { artifactSizes, pagePayload, pluginSizes, setPayload } from '../scripts/compressed-size.mjs';
import { leaveOneOut } from '../scripts/core-cost.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'size-baseline.json');
const SCRIPT = path.join(ROOT, 'scripts', 'size-summary.mjs');
const SNAPSHOT = path.join('/tmp', 'aurora-size-snapshot.json');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'size-budget.json'), 'utf8'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

// Every assertion below asks the same build a different question. Measuring it per question made
// this file the slowest check in the suite, so the build is measured once and reported many times.
const snapshotPages = {};
for (const file of Object.keys(MANIFEST.pages || {})) snapshotPages[file] = pagePayload(file);
const snapshotConfigs = {};
for (const [name, rule] of Object.entries(MANIFEST.configs || {})) snapshotConfigs[name] = setPayload(rule.files);
fs.writeFileSync(SNAPSHOT, JSON.stringify({
  sizes: artifactSizes(),
  plugins: pluginSizes(),
  pages: snapshotPages,
  configs: snapshotConfigs,
  modules: leaveOneOut().modules,
}));

const run = (...args) => execFileSync(process.execPath, [SCRIPT, '--snapshot', SNAPSHOT, ...args], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const status = (...args) => spawnSync(process.execPath, [SCRIPT, '--snapshot', SNAPSHOT, ...args], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const runMeasured = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], {
  cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
});
const readBase = () => JSON.parse(fs.readFileSync(BASE, 'utf8'));
const temp = (name, value) => {
  const file = path.join('/tmp', name);
  fs.writeFileSync(file, JSON.stringify(value));
  return file;
};

const data = JSON.parse(run('--json'));
const artifacts = ['auroradocs.min.js', 'auroradocs.lite.min.js', 'auroradocs.full.min.js', 'auroradocs.min.css',
  'auroradocs.js', 'auroradocs.esm.js', 'auroradocs.lite.js', 'auroradocs.full.js'];
check('the summary covers every artifact', artifacts.every((a) => data.rows.some((r) => r.surface === a)),
  data.rows.map((r) => r.surface).join(', '));
check('the summary includes the reference configurations',
  data.rows.some((r) => r.surface === 'config: core') && data.rows.some((r) => r.surface === 'config: common'));
check('every row carries bytes, wire bytes and a delta field',
  data.rows.every((r) => r.brotli > 0 && r.wire >= r.brotli && 'change' in r));
check('the environment names both minifiers and platform', /esbuild/.test(data.environment.minifier)
  && /terser/.test(data.environment.minifier) && /-/.test(data.environment.platform));
check('the summary reports the schema it compared with', data.schemaVersion === 1, String(data.schemaVersion));

// The snapshot is an optimisation, not a different report: a live measurement must agree with it.
const live = JSON.parse(runMeasured('--json'));
check('a live measurement agrees with the snapshot the other checks use',
  JSON.stringify(live.rows) === JSON.stringify(data.rows), live.rows.length + ' surfaces');
const badSnapshot = spawnSync(process.execPath, [SCRIPT, '--snapshot', path.join('/tmp', 'aurora-no-snapshot.json')], {
  cwd: ROOT, encoding: 'utf8',
});
check('an unreadable snapshot is an error rather than a silent re-measure', badSnapshot.status === 2
  && /cannot read the measurement snapshot/.test(badSnapshot.stderr), badSnapshot.stderr.split('\n')[0]);
// A partial snapshot must fail too: measuring the gap would hide a stale file and pay for the
// measurement the option exists to avoid.
const partial = JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
const droppedPage = Object.keys(partial.pages)[0];
delete partial.pages[droppedPage];
const partialFile = path.join('/tmp', 'aurora-partial-snapshot.json');
fs.writeFileSync(partialFile, JSON.stringify(partial));
const partialRun = spawnSync(process.execPath, [SCRIPT, '--snapshot', partialFile], { cwd: ROOT, encoding: 'utf8' });
check('a snapshot missing a budget surface is an error, not a partial re-measure', partialRun.status === 2
  && /does not describe this tree/.test(partialRun.stderr) && partialRun.stderr.includes(droppedPage),
  partialRun.stderr.split('\n')[0]);
const noSnapshotValue = spawnSync(process.execPath, [SCRIPT, '--snapshot'], { cwd: ROOT, encoding: 'utf8' });
check('--snapshot without a file is refused', noSnapshotValue.status === 2
  && /--snapshot needs a file/.test(noSnapshotValue.stderr), noSnapshotValue.stderr.trim());

// A baseline whose core is 1 KB smaller must show a positive change for it.
const baseline = readBase();
baseline.artifacts['dist/auroradocs.min.js'].brotli -= 1024;
const brotliFile = temp('aurora-base.json', baseline);
const moved = JSON.parse(run('--json', '--base', brotliFile));
const core = moved.rows.find((r) => r.surface === 'auroradocs.min.js');
check('a baseline change shows up as a delta', core.change === 1024, String(core.change));

// The scheduled newest-Node run compares with the committed baseline and fails only on source moves.
const unchanged = status('--fail-on-change');
check('--fail-on-change passes against the committed baseline',
  unchanged.status === 0 && !/Source bytes moved/.test(unchanged.stdout));

// A compressed-only difference is the compressor, not the code: reported, but not a regression.
// Same sources, same environment, different compressed bytes: the compressor cannot do that, so it
// is a broken baseline rather than a regression and the scheduled run has to say so.
const compressedOnly = status('--fail-on-change', '--base', brotliFile);
check('a compressed-only move in the same environment fails',
  compressedOnly.status === 2 && /Compressed bytes moved with identical sources \(1\)/.test(compressedOnly.stdout),
  'exit ' + compressedOnly.status);
check('the drift names the surface and asks for a re-measurement',
  /`dist\/auroradocs\.min\.js` brotli \+1\.0 KB/.test(compressedOnly.stdout)
    && /in the \*same\* environment/.test(compressedOnly.stdout)
    && /hand-edited or stale baseline/.test(compressedOnly.stdout),
  compressedOnly.stdout.split('\n').pop());

// The same bytes with a different Node is the expected case: report it, do not fail it.
const otherEnv = readBase();
otherEnv.environment = { ...otherEnv.environment, node: '24.9.0' };
const otherEnvFile = temp('aurora-env.json', otherEnv);
const envRun = status('--fail-on-change', '--base', otherEnvFile);
check('a compressed-only move with a different environment passes', envRun.status === 0
  && /The measuring environment changed/.test(envRun.stdout), 'exit ' + envRun.status);
check('the changed environment is named', /node 24\.9\.0 →/.test(envRun.stdout), envRun.stdout.split('\n').find((l) => /environment/.test(l)) || '');

// Raw bytes are compressor-independent, so they are what decides a real size change.
const rawBase = readBase();
rawBase.artifacts['dist/auroradocs.min.js'].raw -= 1024;
const rawFile = temp('aurora-raw.json', rawBase);
const rawRun = status('--fail-on-change', '--base', rawFile);
check('a raw move fails the comparison', rawRun.status === 1, 'exit ' + rawRun.status);
check('the raw move is named as a source change',
  /\*\*Source bytes moved \(1\):\*\* `dist\/auroradocs\.min\.js` raw \+1\.0 KB/.test(rawRun.stdout),
  rawRun.stdout.split('\n').pop());
const changedJson = JSON.parse(status('--json', '--fail-on-change', '--base', rawFile).stdout);
check('the JSON form carries the changed surfaces', changedJson.changed.includes('dist/auroradocs.min.js')
  && changedJson.sourceMoves.some((m) => m.kind === 'raw' && m.change === 1024));
check('the JSON form separates compressor drift',
  JSON.parse(status('--json', '--base', brotliFile).stdout).compressorMoves.length === 1);

// gzip moves on its own, and each plugin is compared rather than only their total.
const gzipBase = readBase();
gzipBase.artifacts['dist/auroradocs.min.js'].gzip -= 1024;
const gzipFile = temp('aurora-gzip.json', gzipBase);
const gzipRun = status('--fail-on-change', '--base', gzipFile);
check('a gzip-only move in the same environment fails too',
  gzipRun.status === 2 && /`dist\/auroradocs\.min\.js` gzip \+1\.0 KB/.test(gzipRun.stdout),
  'exit ' + gzipRun.status);

const pluginBase = readBase();
const pluginName = Object.keys(pluginBase.plugins)[0];
pluginBase.plugins[pluginName].brotli -= 512;
const pluginFile = temp('aurora-plugin.json', pluginBase);
const pluginRun = status('--fail-on-change', '--base', pluginFile);
check('a single plugin compressing differently is drift', pluginRun.status === 2
  && pluginRun.stdout.includes('`plugins/' + pluginName + '` brotli +512 B'), pluginRun.stdout.split('\n').pop());

const pluginSource = readBase();
pluginSource.plugins[pluginName].minified -= 512;
const pluginSourceFile = temp('aurora-plugin-source.json', pluginSource);
const pluginSourceRun = status('--fail-on-change', '--base', pluginSourceFile);
check('a plugin whose minified bytes moved fails the comparison', pluginSourceRun.status === 1, 'exit ' + pluginSourceRun.status);
check('the plugin minified move is named',
  pluginSourceRun.stdout.includes('`plugins/' + pluginName + '` minified +512 B'), pluginSourceRun.stdout.split('\n').pop());

// A ceiling is the one limit: growth against a base branch is shown and passes here, because
// `sizes:check` is the check that enforces `measured <= ceiling - floor`. A second growth rule in
// this report would either duplicate that or contradict it.
const lowerBase = readBase();
lowerBase.artifacts['dist/auroradocs.min.js'].brotli -= 8 * 1024;
const lowerFile = temp('aurora-lower-base.json', lowerBase);
const lowerRun = status('--base', lowerFile);
check('growth against a base is reported, not failed, by the comment', lowerRun.status === 0
  && /\+8\.0 KB/.test(lowerRun.stdout), 'exit ' + lowerRun.status);
check('the comment reports only the ceiling as the limit', /\*\*Every ceiling is met\.\*\*/.test(lowerRun.stdout)
  && !/growth allowance/i.test(lowerRun.stdout), lowerRun.stdout.split('\n').slice(-2).join(' '));
const noMoveRun = status('--base', brotliFile);
check('a report with a base and no move passes', noMoveRun.status === 0, 'exit ' + noMoveRun.status);

// The comment names the core file the bytes went to, not only the bundle.
const movedModule = readBase();
movedModule.modules['js/aurora-ui.js'] = (movedModule.modules['js/aurora-ui.js'] || 0) - 1024;
const moduleFile = temp('aurora-module.json', movedModule);
const moduleJson = JSON.parse(run('--json', '--modules', '--base', moduleFile));
check('the JSON form names the core file that moved',
  moduleJson.modules.some((m) => m.name === 'js/aurora-ui.js' && m.change === 1024),
  JSON.stringify(moduleJson.modules.slice(0, 2)));
const moduleText = run('--modules', '--base', moduleFile);
check('the comment names the core file that moved',
  /\*\*Core files that moved:\*\*/.test(moduleText) && /`js\/aurora-ui\.js` \+1\.0 KB/.test(moduleText));
check('the attribution is opt-in so the fast checks do not pay for it',
  JSON.parse(run('--json', '--base', moduleFile)).modules.length === 0);

// A page or configuration that grew says which of its files grew: "config: core is +1 KB" is not
// actionable on its own, and the files it loads are the ones with numbers.
const innerBase = readBase();
// The stored sums move with the file: a baseline is a snapshot, it is not recomputed from `dist/`.
innerBase.artifacts['dist/auroradocs.min.js'].brotli -= 1024;
innerBase.configs.core.brotli -= 1024;
innerBase.configs.common.brotli -= 1024;
const innerFile = temp('aurora-inner.json', innerBase);
const innerJson = JSON.parse(run('--json', '--base', innerFile));
const coreAttribution = innerJson.attribution.find((a) => a.surface === 'config: core');
check('a grown configuration names the file inside it that grew', Boolean(coreAttribution)
  && coreAttribution.parts.some((p) => p.file === 'dist/auroradocs.min.js' && p.change === 1024),
  JSON.stringify(innerJson.attribution));
check('the comment prints what moved inside the surface',
  /\*\*What moved inside them:\*\*/.test(run('--base', innerFile))
    && /`config: core` `dist\/auroradocs\.min\.js` \+1\.0 KB/.test(run('--base', innerFile)));

// A committed baseline that no longer describes the build is an error, not a blank delta.
const committedBytes = fs.readFileSync(BASE);
const withoutPage = JSON.parse(committedBytes);
delete withoutPage.pages['playground.html'];
let missingRun;
try {
  fs.writeFileSync(BASE, JSON.stringify(withoutPage) + '\n');
  missingRun = status('--fail-on-change');
} finally {
  fs.writeFileSync(BASE, committedBytes);
}
check('a surface missing from the committed baseline is an error', missingRun.status === 2, 'exit ' + missingRun.status);
check('the missing surface is named', /pages playground\.html/.test(missingRun.stderr), missingRun.stderr.split('\n')[0]);
check('the baseline was restored', fs.readFileSync(BASE).equals(committedBytes));

// A schema this tooling cannot read is an error; a base branch that predates the field is noted.
const futureBase = readBase();
futureBase.schemaVersion = 2;
const futureFile = temp('aurora-schema.json', futureBase);
const schemaRun = status('--json', '--base', futureFile);
check('an unreadable schemaVersion is an error', schemaRun.status === 2 && /schemaVersion/.test(schemaRun.stderr),
  schemaRun.stderr.split('\n')[0]);

const legacyBase = readBase();
delete legacyBase.schemaVersion;
const legacyFile = temp('aurora-legacy.json', legacyBase);
const legacyRun = status('--fail-on-change', '--base', legacyFile);
check('a base baseline without schemaVersion is compared with a note',
  legacyRun.status === 0 && /predates schemaVersion/.test(legacyRun.stderr), legacyRun.stderr.split('\n')[0]);

const markdown = run();
check('the comment starts with a heading and explains the environment',
  markdown.startsWith('## Size report') && /Measured with Node/.test(markdown));
check('the comment has a surface table and a budget verdict',
  /\| Surface \| Files \| gzip \| brotli \| wire \|/.test(markdown) && /(\*\*Every ceiling is met\.\*\*|\*\*Over budget)/.test(markdown));
check('the table is one Markdown row per line, not one comma-joined line',
  /\n\| --- \| --- \| --- \| --- \| --- \| --- \|\n/.test(markdown) && !/\|,\|/.test(markdown));
check('the comment names the tightest remaining headroom',
  /\*\*Tightest headroom:\*\* `[^`]+` (gzip|brotli|raw|brotli9) /.test(markdown));

// The pull-request comment also says whether a ceiling moved, and why.
// The base branch carried a lower ceiling; this change raised it, and the comment has to say so.
const raised = JSON.parse(JSON.stringify(MANIFEST));
const raisedRule = raised.artifacts['dist/auroradocs.min.js'].brotli;
const raisedTo = raisedRule.ceiling;
raisedRule.ceiling = raisedTo - 2;
raisedRule.history[raisedRule.history.length - 1].ceiling = raisedTo - 2;
const raisedReason = raisedRule.history[raisedRule.history.length - 1].reason;
const raisedFile = temp('aurora-budget-raised.json', raised);
const withRaise = run('--budget-base', raisedFile);
const raisedLine = new RegExp('`dist\\/auroradocs\\.min\\.js` brotli ' + (raisedTo - 2) + ' → ' + raisedTo
  + ' KB \\(' + raisedReason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\)');
check('a raised ceiling appears in the comment with its reason',
  /\*\*Budget changes against the base branch:\*\*/.test(withRaise) && raisedLine.test(withRaise),
  withRaise.split('\n').find((line) => line.includes('Budget changes')) || '');
const sameBudget = run('--budget-base', temp('aurora-budget-same.json', MANIFEST));
check('an unchanged budget says so instead of printing an empty section',
  /\*\*Budget:\*\* no ceiling moved against the base branch\./.test(sameBudget));
const budgetJson = JSON.parse(run('--json', '--budget-base', raisedFile));
check('the JSON form carries the budget diff and the tightest rows',
  budgetJson.budget.changes.some((c) => c.direction === 'raised' && c.from === raisedTo - 2 && c.to === raisedTo)
    && budgetJson.budget.tightest.length === 3,
  JSON.stringify(budgetJson.budget.changes));

for (const file of [brotliFile, gzipFile, pluginFile, pluginSourceFile, rawFile, futureFile, legacyFile, raisedFile,
  otherEnvFile, lowerFile, moduleFile, innerFile, SNAPSHOT, partialFile]) {
  fs.rmSync(file, { force: true });
}

console.log(ok + '/' + total + ' size summary checks pass');
process.exit(ok === total ? 0 : 1);
