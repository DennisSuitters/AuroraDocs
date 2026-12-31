#!/usr/bin/env node
// Generates the sanitiser policy from sanitizer/rules.json into the two places that need it:
//
//   js/aurora-sanitize.js   the RULES block between the generated markers
//   sanitizer/rules.php     the same values as a PHP array, for server-side sanitising
//
// Edit sanitizer/rules.json, then run `node build-sanitize.js` (npm run build does it).
//
// Modes:
//   node build-sanitize.js          write both files
//   node build-sanitize.js --check  write nothing; exit 1 if either file is out of date
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const RULES = path.join(ROOT, 'sanitizer', 'rules.json');
const JS = path.join(ROOT, 'js', 'aurora-sanitize.js');
const PHP = path.join(ROOT, 'sanitizer', 'rules.php');

const START = '  /* >>> generated from sanitizer/rules.json by build-sanitize.js — do not edit <<< */';
const END = '  /* <<< generated <<< */';

const check = process.argv.includes('--check');
const rules = JSON.parse(fs.readFileSync(RULES, 'utf8'));

// The keys the sanitiser reads, and nothing else, so a typo in the JSON fails here.
const KEYS = ['tags', 'attrs', 'styles', 'urlAttrs', 'schemes', 'dropWithContent', 'dataAttrPattern',
  'classPattern', 'classPrefixDeny', 'styleValues', 'youtubeEmbed', 'youtubeAttrs', 'version', 'policyHash'];

/** Stable JSON for hashing: object keys sorted at every level. */
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}
function policyDigest(policy) {
  const content = {};
  Object.keys(policy).filter(k => k !== '_comment' && k !== 'policyHash')
    .forEach(k => { content[k] = policy[k]; });
  return 'sha256:' + crypto.createHash('sha256').update(canonical(content)).digest('hex');
}

if (!Number.isInteger(rules.version) || rules.version < 1) {
  console.error('build-sanitize: sanitizer/rules.json needs an integer version >= 1');
  process.exit(1);
}
const digest = policyDigest(rules);
if (rules.policyHash !== digest) {
  if (check) {
    console.error('build-sanitize: sanitizer/rules.json policyHash is out of date — run node build-sanitize.js');
    process.exit(1);
  }
  rules.policyHash = digest;
  fs.writeFileSync(RULES, JSON.stringify(rules, null, 2) + '\n');
}
const missing = KEYS.filter(k => rules[k] === undefined);
if (missing.length) {
  console.error('build-sanitize: sanitizer/rules.json is missing: ' + missing.join(', '));
  process.exit(1);
}

// Validate the regex sources now: a broken policy should fail the build, not the browser.
const REGEX_KEYS = ['dropWithContent', 'dataAttrPattern', 'classPattern', 'youtubeEmbed'];
try {
  REGEX_KEYS.forEach(k => new RegExp(rules[k]));
  new RegExp(rules.schemes.default); new RegExp(rules.schemes.img); new RegExp(rules.schemes.href);
  if (!rules.styleValues || typeof rules.styleValues !== 'object' || !rules.styleValues.default) {
    throw new Error('styleValues must map each allowed style property to a value pattern and include default');
  }
  rules.styles.forEach((prop) => {
    if (typeof rules.styleValues[prop] !== 'string') throw new Error('styleValues has no pattern for ' + prop);
  });
  Object.keys(rules.styleValues).forEach((prop) => new RegExp(rules.styleValues[prop]));
} catch (e) {
  console.error('build-sanitize: invalid regular expression in sanitizer/rules.json: ' + e.message);
  process.exit(1);
}

// ---- js/aurora-sanitize.js ---------------------------------------------------------------
const src = fs.readFileSync(JS, 'utf8');
const i = src.indexOf(START), j = src.indexOf(END);
if (i < 0 || j < 0) {
  console.error('build-sanitize: the generated block markers are missing from js/aurora-sanitize.js');
  process.exit(1);
}
const policy = {};
KEYS.forEach(k => { policy[k] = rules[k]; });
const block = START + '\n  var RULES = ' + JSON.stringify(policy, null, 2).replace(/\n/g, '\n  ') + ';\n' + END;
const nextJs = src.slice(0, i) + block + src.slice(j + END.length);

// ---- sanitizer/rules.php ------------------------------------------------------------------
function phpValue(v, indent) {
  const pad = '    '.repeat(indent);
  if (Array.isArray(v)) {
    if (!v.length) return 'array()';
    return 'array(\n' + v.map(x => pad + '    ' + phpValue(x, indent + 1) + ',').join('\n') + '\n' + pad + ')';
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    if (!keys.length) return 'array()';
    return 'array(\n' + keys.map(k =>
      pad + '    ' + JSON.stringify(k) + ' => ' + phpValue(v[k], indent + 1) + ','
    ).join('\n') + '\n' + pad + ')';
  }
  return JSON.stringify(v);
}
const nextPhp = '<?php\n'
  + '// Generated from sanitizer/rules.json by build-sanitize.js. Do not edit by hand;\n'
  + '// change sanitizer/rules.json and run npm run build.\n'
  + 'declare(strict_types=1);\n\n'
  + 'return ' + phpValue(policy, 0) + ';\n';

const stale = [];
if (fs.readFileSync(JS, 'utf8') !== nextJs) stale.push(path.relative(ROOT, JS));
if (!fs.existsSync(PHP) || fs.readFileSync(PHP, 'utf8') !== nextPhp) stale.push(path.relative(ROOT, PHP));

if (check) {
  if (stale.length) {
    console.error('build-sanitize: out of date: ' + stale.join(', ') + ' — run npm run build');
    process.exit(1);
  }
  console.log('build-sanitize: generated files are up to date');
  process.exit(0);
}

if (stale.includes(path.relative(ROOT, JS))) fs.writeFileSync(JS, nextJs);
fs.writeFileSync(PHP, nextPhp);
console.log('build-sanitize: wrote ' + (stale.length ? stale.join(', ') : 'nothing (already current)'));
