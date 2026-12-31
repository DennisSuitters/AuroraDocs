// Sanitiser loss reports: browser, Node and PHP return the same structured reasons for dropped
// content, and the opt-in editor warning emits the same report without changing default behaviour.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  sanitize as nodeSanitize,
  sanitizeReport as nodeSanitizeReport,
  POLICY_VERSION as NODE_POLICY_VERSION,
  POLICY_HASH as NODE_POLICY_HASH
} from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 400)));
};

const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sanitizer/rules.json'), 'utf8'));
const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8'));
const AD = dom.window.AuroraDocs;

function phpReport(html, custom) {
  const payload = { report: true, cases: [{ html, ...(custom ? { custom } : {}) }] };
  const run = spawnSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify(payload), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || '').trim() || 'php exited ' + run.status);
  return JSON.parse(run.stdout).results[0];
}

// 1. One version and digest for every runtime.
check('rules.json carries a numeric policy version', rules.version === 1, String(rules.version));
check('rules.json carries a sha256 policy digest', /^sha256:[0-9a-f]{64}$/.test(rules.policyHash || ''), rules.policyHash);
check('build-sanitize --check agrees with rules.json', (() => {
  const run = spawnSync(process.execPath, [path.join(ROOT, 'build-sanitize.js'), '--check'], { encoding: 'utf8' });
  return run.status === 0;
})());
check('browser exposes the shared policy version and hash',
  AD.SANITIZE_POLICY && AD.SANITIZE_POLICY.version === rules.version && AD.SANITIZE_POLICY.hash === rules.policyHash,
  JSON.stringify(AD.SANITIZE_POLICY));
check('Node exposes the shared policy version and hash',
  NODE_POLICY_VERSION === rules.version && NODE_POLICY_HASH === rules.policyHash,
  NODE_POLICY_VERSION + ' ' + NODE_POLICY_HASH);
let phpInfo = null;
try {
  const out = execFileSync('php', ['-r',
    'require "' + path.join(ROOT, 'sanitizer/sanitize.php').replace(/"/g, '\\"') + '"; echo json_encode(aurora_sanitize_policy_info());'
  ], { encoding: 'utf8' });
  phpInfo = JSON.parse(out);
} catch (err) { phpInfo = null; }
check('PHP exposes the shared policy version and hash',
  !!phpInfo && phpInfo.version === rules.version && phpInfo.hash === rules.policyHash,
  JSON.stringify(phpInfo));

// 2. Clean markup has a clean report and default sanitize() stays a string.
const clean = '<p>Hello <strong>world</strong> <a href="https://example.com">link</a></p>';
const browserClean = AD.sanitizeReport(clean);
check('browser sanitizeReport leaves clean markup unchanged',
  browserClean.html === AD.sanitize(clean) && browserClean.report.changed === false
    && browserClean.report.reasons.length === 0
    && Object.values(browserClean.report.counts).every((n) => n === 0));
const nodeClean = nodeSanitizeReport(clean);
check('Node sanitizeReport leaves clean markup unchanged',
  nodeClean.html === nodeSanitize(clean) && nodeClean.report.changed === false && nodeClean.report.reasons.length === 0);
const phpClean = phpReport(clean);
check('PHP sanitize_report leaves clean markup unchanged',
  phpClean.report.changed === false && phpClean.report.reasons.length === 0);
check('default sanitize APIs keep their old return types',
  typeof AD.sanitize(clean) === 'string' && typeof nodeSanitize(clean) === 'string');

// 3. Every runtime records the same reasons for one mixed document.
const mixed = '<p onclick="x" style="color: red; background-image: url(x); transform: rotate(2deg)" title="ok">'
  + '<mark>hi</mark></p><script>x</script><a href="javascript:alert(1)">x</a>'
  + '<img src="javascript:alert(1)"><span class="ok aurora-bad">y</span>';
const b = AD.sanitizeReport(mixed);
const n = nodeSanitizeReport(mixed);
const p = phpReport(mixed);
const expectedCounts = { tags: 1, unwrapped: 1, attributes: 1, styles: 1, urls: 2, values: 1 };
const sameCounts = (report) => JSON.stringify(report.counts) === JSON.stringify(expectedCounts);
const key = (r) => r.kind + '|' + r.target + '|' + r.reason;
const bKeys = b.report.reasons.map(key).sort();
const nKeys = n.report.reasons.map(key).sort();
const pKeys = p.report.reasons.map(key).sort();
check('browser report counts each removed category', sameCounts(b.report), JSON.stringify(b.report.counts));
check('Node report counts each removed category', sameCounts(n.report), JSON.stringify(n.report.counts));
check('PHP report counts each removed category', sameCounts(p.report), JSON.stringify(p.report.counts));
check('reports cover every removed item', b.report.reasons.length === 7 && b.report.changed === true);
check('browser and Node reports give the same reasons', JSON.stringify(bKeys) === JSON.stringify(nKeys),
  JSON.stringify({ browser: bKeys, node: nKeys }));
check('browser and PHP reports give the same reasons', JSON.stringify(bKeys) === JSON.stringify(pKeys),
  JSON.stringify({ browser: bKeys, php: pKeys }));
check('cleaned markup drops the dangerous items and keeps safe style values',
  !/onclick|script|javascript:|background-image|aurora-bad/i.test(b.html)
    && /color: red/.test(b.html) && /transform: rotate\(2deg\)/.test(b.html) && /title="ok"/.test(b.html),
  b.html);
check('all runtimes return the same sanitised markup for the mixed document',
  b.html === n.html && b.html === p.html, JSON.stringify({ browser: b.html, node: n.html, php: p.html }));

// 4. Custom overrides are visible to the report.
const custom = '<p><mark>keep</mark></p>';
const bCustom = AD.sanitizeReport(custom, { addTags: ['mark'] });
const pCustom = phpReport(custom, { addTags: ['mark'] });
check('browser report sees a custom tag allowance', bCustom.html.includes('<mark>') && bCustom.report.changed === false);
check('PHP report sees a custom tag allowance', pCustom.html.includes('<mark>') && pCustom.report.changed === false);

// 5. Opt-in editor warning and instance report helper.
const events = [];
const fake = {
  options: { sanitize: {}, warnSanitizeLoss: true },
  emit: (name, data) => events.push({ name, data }),
  notify: (message) => events.push({ name: 'notify', data: message })
};
fake._warnSanitizeLoss = AD.prototype._warnSanitizeLoss;
const warnedHtml = AD.prototype.sanitize.call(fake, '<p onclick="x">ok</p><script>bad</script>', 'save');
check('opt-in warning still returns the sanitised HTML', warnedHtml === '<p>ok</p>', warnedHtml);
const lossEvent = events.find((e) => e.name === 'sanitizeloss');
check('opt-in warning emits sanitizeloss with source and report',
  !!lossEvent && lossEvent.data.source === 'save' && lossEvent.data.report.changed === true
    && lossEvent.data.report.counts.attributes === 1 && lossEvent.data.report.counts.tags === 1,
  JSON.stringify(lossEvent));
check('opt-in warning shows one notice', events.some((e) => e.name === 'notify' && /Sanitizer removed 2/.test(String(e.data))));
const quietEvents = [];
const quiet = {
  options: { sanitize: {}, warnSanitizeLoss: false },
  emit: (name, data) => quietEvents.push({ name, data }),
  notify: (message) => quietEvents.push({ name: 'notify', data: message })
};
quiet._warnSanitizeLoss = AD.prototype._warnSanitizeLoss;
const quietHtml = AD.prototype.sanitize.call(quiet, '<p onclick="x">ok</p>');
check('default editor sanitize emits no warning', quietHtml === '<p>ok</p>' && quietEvents.length === 0);
const instanceReport = AD.prototype.sanitizeReport.call(fake, '<p onclick="x">ok</p>');
check('editor sanitizeReport returns html and report', instanceReport.html === '<p>ok</p>'
  && instanceReport.report.counts.attributes === 1);

console.log(ok + '/' + total + ' sanitiser report checks pass');
process.exit(ok === total ? 0 : 1);
