// Python sanitiser parity. sanitizer/sanitize.py reads the shared policy from
// sanitizer/rules.json, so its decisions must match the Node renderer (and the shared URL policy)
// on the corpus, the CSS cases, the URL corpus, the YouTube embed rule and the loss report.
//
// One python3 process runs every case through JSON stdin/stdout, so the whole check is quick.
// It skips only when python3 is missing (and fails in CI, where it is required, as PHP does).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import {
  sanitize as nodeSanitize,
  sanitizeReport as nodeSanitizeReport,
  POLICY_VERSION as NODE_POLICY_VERSION,
  POLICY_HASH as NODE_POLICY_HASH
} from '../server/render.mjs';
import { isSafeUrl as policySafeUrl } from '../scripts/link-policy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 500)));
};

const pythonVersion = spawnSync('python3', ['--version'], { encoding: 'utf8' });
if (pythonVersion.error || pythonVersion.status !== 0) {
  if (process.env.CI) {
    check('python3 is available for the Python sanitiser checks', false,
      'python3 is not installed; install python3 in the workflow');
    console.log(`${ok}/${total} python sanitiser checks pass`);
    process.exit(1);
  }
  console.log('SKIP python sanitiser checks: python3 is not installed');
  process.exit(0);
}

/** Reads an array literal from another test file without running that file. */
function extractArray(rel, startMarker, endMarker) {
  const source = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error('could not find ' + startMarker + ' in ' + rel);
  const literal = source.slice(start + startMarker.length, end + 2);
  return vm.runInNewContext('(' + literal + ')');
}

const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sanitizer/rules.json'), 'utf8'));
const CORPUS = extractArray('test/sanitize-corpus.mjs', 'const CASES = ', '\n];');
const CSS_CASES = extractArray('test/css-sanitize.mjs', 'const CASES = ', '\n];');
const URL_CORPUS = extractArray('test/url-policy.mjs', 'const CORPUS = ', '\n];');

// ----- build one payload ------------------------------------------------------------------
const mixed = '<p onclick="x" style="color: red; background-image: url(x); transform: rotate(2deg)" title="ok">'
  + '<mark>hi</mark></p><script>x</script><a href="javascript:alert(1)">x</a>'
  + '<img src="javascript:alert(1)"><span class="ok aurora-bad">y</span>';
const clean = '<p>Hello <strong>world</strong> <a href="https://example.com">link</a></p>';
const cssHtml = (css) => '<p style="' + css.replace(/"/g, '&quot;') + '">x</p>';
const nested = '<div>'.repeat(210) + 'deep' + '</div>'.repeat(210);
const youtube = '<iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"></iframe>';
const URL_OPTION_SETS = [
  {},
  { allowData: true },
  { allowData: true, allowSvg: true },
  { allowContact: false },
  { allowData: true, allowContact: false }
];
const urlOps = [];
for (const options of URL_OPTION_SETS) {
  for (const [value] of URL_CORPUS) urlOps.push({ op: 'is_safe_url', value, options });
}

const ops = [
  { op: 'policy_info' },
  // corpus cases (sanitize + report)
  ...CORPUS.map((c) => ({ op: 'sanitize_report', html: c.html, options: c.custom || {} })),
  // report and option cases
  { op: 'sanitize_report', html: mixed },
  { op: 'sanitize_report', html: clean },
  { op: 'sanitize_report', html: '<p><mark>keep</mark></p>', options: { addTags: ['mark'] } },
  { op: 'sanitize_report', html: '<p style="z-index:3;width:url(x);color:red">x</p>', options: { addStyles: ['z-index'] } },
  { op: 'sanitize_report', html: '<p style="z-index:expression(1);color:red">x</p>', options: { addStyles: ['z-index'] } },
  { op: 'sanitize_report', html: nested },
  // CSS cases, escaped exactly as test/css-sanitize.mjs does
  ...CSS_CASES.map((c) => ({ op: 'sanitize_report', html: cssHtml(c.css) })),
  // URL decisions
  ...urlOps,
  // YouTube rule: default keeps it, allowYoutube false drops it
  { op: 'sanitize_report', html: youtube },
  { op: 'sanitize_report', html: youtube, options: { allowYoutube: false } },
  // markup profiles from rules.markupLinkTypes
  { op: 'sanitize_report', html: '<a href="tel:+15550100">t</a><a href="mailto:a@b.example">m</a><a href="https://example.com">w</a>', options: { markup: 'email' } },
  { op: 'sanitize_report', html: '<a href="https://example.com">w</a><a href="#part">a</a>', options: { markup: 'plain' } },
  // explicit marker for a bad payload exit code (separate process below)
];

const run = spawnSync('python3', [path.join(ROOT, 'sanitizer/sanitize.py')], {
  input: JSON.stringify({ ops }),
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024
});
check('the Python runtime runs and prints JSON', run.status === 0 && !!run.stdout,
  run.stderr || run.stdout || ('exit ' + run.status));
if (run.status !== 0) {
  console.log(`${ok}/${total} python sanitiser checks pass`);
  process.exit(1);
}
const results = JSON.parse(run.stdout).results;
let at = 0;
const next = () => results[at++];

// ----- policy stamp -----------------------------------------------------------------------
const info = next();
check('policy_info matches rules.json and the Node policy stamp',
  info.version === rules.version && info.hash === rules.policyHash
    && info.version === NODE_POLICY_VERSION && info.hash === NODE_POLICY_HASH,
  JSON.stringify({ info, rules: { version: rules.version, hash: rules.policyHash } }));

// ----- shared corpus ----------------------------------------------------------------------
const corpusResults = [];
for (const c of CORPUS) corpusResults.push(next());

let exact = true, reportSame = true, corpusProblems = [];
const firstReportDiff = [];
const reportKey = (r) => r.kind + '|' + r.target + '|' + r.reason;
CORPUS.forEach((c, i) => {
  const out = corpusResults[i].html;
  const report = corpusResults[i].report;
  // Option cases (addTags/removeTags) exercise Python's custom policy; Node sanitize() has no
  // custom options, so compare those against the case's own present/absent verdicts only.
  const custom = !!c.custom;
  if (!custom) {
    const nodeOut = nodeSanitize(c.html, { allowYouTube: true });
    if (out !== nodeOut) {
      exact = false;
      if (corpusProblems.length < 4) corpusProblems.push(c.name + ': node ' + JSON.stringify(nodeOut) + ' py ' + JSON.stringify(out));
    }
    const nodeReport = nodeSanitizeReport(c.html, { allowYouTube: true }).report;
    const same = JSON.stringify(nodeReport.counts) === JSON.stringify(report.counts)
      && JSON.stringify(nodeReport.reasons.map(reportKey)) === JSON.stringify(report.reasons.map(reportKey));
    if (!same) {
      reportSame = false;
      if (firstReportDiff.length < 3) firstReportDiff.push(c.name + ': node ' + JSON.stringify(nodeReport) + ' py ' + JSON.stringify(report));
    }
  }
  const missing = (c.present || []).filter((re) => !re.test(out));
  const leaking = (c.absent || []).filter((re) => re.test(out));
  if (missing.length || leaking.length) {
    corpusProblems.push(c.name + (missing.length ? ' missing ' + missing.map(String).join(',') : '')
      + (leaking.length ? ' leaked ' + leaking.map(String).join(',') : ''));
  }
  if (custom && !report.policyHash) corpusProblems.push(c.name + ': report has no policy hash');
});
check('every shared corpus payload is harmless in the Python runtime', corpusProblems.length === 0,
  corpusProblems.slice(0, 5).join(' | '));
check('the Python sanitizer returns the same HTML as the Node renderer for all default corpus cases',
  exact, corpusProblems.slice(0, 2).join(' | '));
check('the Python loss report matches the Node report for all default corpus cases',
  reportSame, firstReportDiff.join(' | '));

// structural check over every corpus output: no handler, forbidden element or script URL
const forbidden = /<(?:script|style|object|embed|noscript|svg|math|link|meta|base)\b/i;
const badOutputs = [];
corpusResults.forEach((r, i) => {
  const html = r.html;
  const problems = [];
  if (/\son[a-z0-9_-]+\s*=/i.test(html)) problems.push('handler');
  if (forbidden.test(html)) problems.push('forbidden element');
  let m;
  const attrRe = /\s(?:href|src|poster|action)\s*=\s*"([^"]*)"/gi;
  while ((m = attrRe.exec(html))) {
    const v = m[1].replace(/&amp;/g, '&').replace(/[\s\u0000-\u001F]/g, '').toLowerCase();
    if (/^(?:javascript|vbscript|livescript):/.test(v) || /^data:text\/html/.test(v)) problems.push('bad url ' + v.slice(0, 24));
  }
  if (problems.length) badOutputs.push(CORPUS[i].name + ' (' + problems.join(', ') + ')');
});
check('no corpus output carries a handler, forbidden element or script URL', badOutputs.length === 0,
  badOutputs.slice(0, 4).join(' | '));

// ----- reports ----------------------------------------------------------------------------
const mixedResult = next();
const nodeMixed = nodeSanitizeReport(mixed);
check('the mixed report has the same HTML and counts as Node',
  mixedResult.html === nodeMixed.html
    && JSON.stringify(mixedResult.report.counts) === JSON.stringify(nodeMixed.report.counts),
  JSON.stringify({ html: mixedResult.html, counts: mixedResult.report.counts }));
check('the mixed report has the same reasons as Node, and changed is true',
  mixedResult.report.changed === true
    && JSON.stringify(mixedResult.report.reasons.map(reportKey)) === JSON.stringify(nodeMixed.report.reasons.map(reportKey)),
  JSON.stringify(mixedResult.report.reasons));
check('the mixed report carries the shared policy version and hash',
  mixedResult.report.policyVersion === rules.version && mixedResult.report.policyHash === rules.policyHash);
check('the mixed output drops dangerous items and keeps safe style values',
  !/onclick|script|javascript:|background-image|aurora-bad/i.test(mixedResult.html)
    && /color: red/.test(mixedResult.html) && /transform: rotate\(2deg\)/.test(mixedResult.html),
  mixedResult.html);

const cleanResult = next();
const nodeClean = nodeSanitizeReport(clean);
check('clean markup has an unchanged report',
  cleanResult.html === nodeClean.html && cleanResult.report.changed === false
    && cleanResult.report.reasons.length === 0
    && Object.values(cleanResult.report.counts).every((n) => n === 0),
  JSON.stringify(cleanResult.report));

const markResult = next();
check('addTags extends the allowlist for one call and the report stays clean',
  markResult.html === '<p><mark>keep</mark></p>' && markResult.report.changed === false,
  markResult.html + ' ' + JSON.stringify(markResult.report));

const customStyle = next();
check('addStyles allows a custom property with a safe value',
  /style="z-index: 3; color: red"/.test(customStyle.html)
    && customStyle.report.changed === true && customStyle.report.counts.styles === 1
    && customStyle.report.counts.urls === 0,
  customStyle.html + ' ' + JSON.stringify(customStyle.report));
const customBadStyle = next();
check('a custom property still drops a dangerous value',
  /style="color: red"/.test(customBadStyle.html) && !/z-index/.test(customBadStyle.html),
  customBadStyle.html);
const nestedResult = next();
check('nesting deeper than 200 is cut with a report reason',
  nestedResult.report.reasons.some((r) => r.reason === 'nesting limit' && r.kind === 'tags')
    && nestedResult.report.counts.tags >= 1,
  JSON.stringify(nestedResult.report.reasons.slice(-2)));

// ----- CSS cases --------------------------------------------------------------------------
const cssResults = CSS_CASES.map(() => next());
const cssProblems = [];
CSS_CASES.forEach((item, i) => {
  const html = cssHtml(item.css);
  const nodeOut = nodeSanitize(html);
  if (cssResults[i].html !== nodeOut) {
    cssProblems.push(item.name + ': node ' + nodeOut + ' py ' + cssResults[i].html);
  }
  const styleAttr = ((/style="([^"]*)"/.exec(cssResults[i].html) || [])[1] || '')
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const decls = styleAttr ? styleAttr.split(';').map((d) => d.trim()).filter(Boolean) : [];
  const missing = item.kept.filter((want) => !decls.includes(want));
  if (missing.length) cssProblems.push(item.name + ': missing ' + missing.join(' | ') + '; got ' + styleAttr);
});
check('CSS value allowlists match the Node renderer on every CSS case', cssProblems.length === 0,
  cssProblems.slice(0, 4).join(' | '));

// ----- URL policy -------------------------------------------------------------------------
const pyUrls = urlOps.map(() => next());
let urlIndex = 0, urlMismatch = 0, urlDetail = [];
for (const options of URL_OPTION_SETS) {
  for (const [value] of URL_CORPUS) {
    const expected = policySafeUrl(value, options);
    const got = pyUrls[urlIndex++].allowed;
    if (expected !== got) {
      urlMismatch++;
      if (urlDetail.length < 5) urlDetail.push(JSON.stringify(options) + ' ' + JSON.stringify(value) + ' expected ' + expected + ' got ' + got);
    }
  }
}
check('the Python URL policy agrees with the shared policy on the whole URL corpus', urlMismatch === 0,
  urlDetail.join('; '));

// ----- YouTube and profiles ---------------------------------------------------------------
const ytKeep = next();
const ytDrop = next();
check('a bare youtube-nocookie embed is kept by default with fixed attributes',
  ytKeep.html === nodeSanitize(youtube, { allowYouTube: true }) && /loading="lazy"/.test(ytKeep.html)
    && !/srcdoc/i.test(ytKeep.html),
  ytKeep.html);
check('allowYoutube false drops every iframe, matching the Node sanitize() default',
  ytDrop.html === nodeSanitize(youtube) && ytDrop.html === ''
    && ytDrop.report.reasons.some((r) => r.kind === 'tags' && r.target === 'iframe'),
  ytDrop.html + ' ' + JSON.stringify(ytDrop.report.reasons));

const emailLinks = next();
const emailHtml = '<a href="tel:+15550100">t</a><a href="mailto:a@b.example">m</a><a href="https://example.com">w</a>';
check('the email profile keeps web and mail links and drops tel, matching Node',
  emailLinks.html === nodeSanitize(emailHtml, { markup: 'email' })
    && /href="https:\/\/example.com"/.test(emailLinks.html) && /href="mailto:a@b.example"/.test(emailLinks.html)
    && !/tel:/.test(emailLinks.html) && emailLinks.report.counts.urls === 1,
  emailLinks.html + ' ' + JSON.stringify(emailLinks.report.reasons));
const plainLinks = next();
check('the plain profile drops every typed link target, matching Node',
  plainLinks.html === nodeSanitize('<a href="https://example.com">w</a><a href="#part">a</a>', { markup: 'plain' })
    && !/href="https:/.test(plainLinks.html) && /href="#part"/.test(plainLinks.html),
  plainLinks.html);

// ----- CLI error handling -----------------------------------------------------------------
const bad = spawnSync('python3', [path.join(ROOT, 'sanitizer/sanitize.py')], {
  input: '{}', encoding: 'utf8'
});
check('the CLI refuses a payload with no cases or ops', bad.status === 2 && /expected/.test(bad.stderr),
  'exit ' + bad.status + ': ' + bad.stderr.trim());

console.log(`${ok}/${total} python sanitiser checks pass`);
process.exit(ok === total ? 0 : 1);
