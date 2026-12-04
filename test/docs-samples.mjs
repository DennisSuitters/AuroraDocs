// Documentation samples: the code in the guide and the reference has to stay valid.
//
// The docs carry 60+ JavaScript blocks and several PHP samples, and nothing else parses them. A
// renamed function or a dropped brace leaves a snippet that looks authoritative and fails the
// moment somebody copies it. This check parses every JavaScript block, lints every complete PHP
// sample and every endpoint under examples/, and accounts for the rest.
//
// How a JavaScript block is judged:
//   - a complete script (statements) must parse as a program;
//   - a complete module (import/export or top-level await) must pass `node --check` as .mjs;
//   - an options fragment (`pluginOptions: { ... }`, `{ styles: { ... } }`, `plugins: [...]`) is
//     wrapped as an object literal and parsed, which still catches unbalanced braces, quotes and
//     comments instead of waving the block through;
//   - any other JavaScript block fails. There is no skip list: a sample that is really TypeScript,
//     JSX or another language belongs behind that language's fence, where it is counted as markup.
//
// PHP blocks are linted only when they are a whole file (`<?php`); excerpts are counted as
// fragments. HTML, TS, JSON, JSX, Vue, Svelte, CSS, shell and HTTP blocks are counted and skipped:
// they are markup or framework snippets, not programs Node or PHP can check here.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let ok = 0, total = 0;
const problems = [];
function check(name, pass, detail) {
  total++;
  if (pass) ok++;
  else problems.push({ name, detail: detail || '' });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '\n      ' + String(detail).replace(/\n/g, '\n      ')));
}

/* ---------- collect fenced blocks ---------- */

const markdownFiles = [
  'README.md',
  'SECURITY-NOTES.md',
  ...fs.readdirSync(path.join(ROOT, 'docs')).filter((name) => name.endsWith('.md')).sort().map((name) => 'docs/' + name),
  ...fs.readdirSync(path.join(ROOT, 'examples'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => 'examples/' + entry.name + '/README.md')
    .filter((file) => fs.existsSync(path.join(ROOT, file)))
];

/** `{ file, line, lang, code }` for every fenced block, with the line of its opening fence. */
function fencedBlocks(file) {
  const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
  const blocks = [];
  let open = false, lang = '', start = 0, body = [];
  for (let i = 0; i < lines.length; i++) {
    const fence = /^```(\S*)\s*$/.exec(lines[i]);
    if (!open && fence) {
      open = true;
      lang = fence[1].toLowerCase();
      start = i + 1;
      body = [];
      continue;
    }
    if (open && /^```\s*$/.test(lines[i])) {
      blocks.push({ file, line: start, lang: lang || 'plain', code: body.join('\n') });
      open = false;
      continue;
    }
    if (open) body.push(lines[i]);
  }
  if (open) blocks.push({ file, line: start, lang: lang || 'plain', code: body.join('\n'), unclosed: true });
  return blocks;
}

const blocks = markdownFiles.flatMap(fencedBlocks);
const jsBlocks = blocks.filter((block) => ['js', 'javascript', 'mjs'].includes(block.lang));
const phpBlocks = blocks.filter((block) => block.lang === 'php');
const htmlBlocks = blocks.filter((block) => block.lang === 'html');
const otherBlocks = blocks.filter((block) => !['js', 'javascript', 'mjs', 'php', 'html'].includes(block.lang));

const firstLine = (block) => (block.code.split('\n').find((line) => line.trim()) || '').trim();

/* ---------- parse JavaScript ---------- */

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-docs-samples-'));
let tmpCount = 0;
function tmpFile(extension, contents) {
  const file = path.join(tmp, (tmpCount++) + extension);
  fs.writeFileSync(file, contents);
  return file;
}

function parsesAsScript(code) {
  try {
    new vm.Script(code, { filename: 'sample.js' });
    return true;
  } catch {
    return false;
  }
}

function parsesAsModule(code) {
  const result = spawnSync(process.execPath, ['--check', tmpFile('.mjs', code)], { encoding: 'utf8' });
  return result.status === 0;
}

/** Wrapped as an object literal, so an options fragment still gets a real syntax check. */
function parsesAsObjectFragment(code) {
  const wrapped = /^\{/.test(code.trim()) ? '(' + code + '\n)' : '({\n' + code + '\n})';
  try {
    new vm.Script(wrapped, { filename: 'fragment.js' });
    return true;
  } catch {
    return false;
  }
}

const jsKinds = { script: 0, module: 0, fragment: 0 };
const unreadable = [];
for (const block of jsBlocks) {
  if (block.unclosed) {
    unreadable.push({ block, why: 'the closing fence is missing' });
    continue;
  }
  if (parsesAsScript(block.code)) { jsKinds.script++; continue; }
  if (parsesAsModule(block.code)) { jsKinds.module++; continue; }
  if (parsesAsObjectFragment(block.code)) { jsKinds.fragment++; continue; }
  unreadable.push({ block, why: 'not a script, a module or an options object' });
}

check('every JavaScript sample parses as a script, module or options object',
  unreadable.length === 0,
  unreadable.map(({ block, why }) =>
    block.file + ':' + block.line + ' - ' + why + ': ' + firstLine(block).slice(0, 100)).join('\n'));

/* ---------- lint PHP ---------- */

const phpCli = spawnSync('php', ['--version'], { encoding: 'utf8' });
const hasPhp = phpCli.status === 0;

function lintPhp(contents, name) {
  const file = tmpFile('.php', contents);
  const result = spawnSync('php', ['-l', file], { encoding: 'utf8' });
  if (result.status === 0) return '';
  return name + ': ' + (result.stderr || result.stdout).trim().split('\n').slice(0, 3).join('\n      ');
}

const phpSamples = [];
for (const block of phpBlocks) {
  if (!block.code.includes('<?php')) continue; // an excerpt of a file, not a file
  phpSamples.push({ name: block.file + ':' + block.line, code: block.code });
}

function phpFilesUnder(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = dir + '/' + entry.name;
    return entry.isDirectory() ? phpFilesUnder(rel) : (entry.name.endsWith('.php') ? [rel] : []);
  });
}

const examplePhp = phpFilesUnder('examples');
for (const file of examplePhp) {
  phpSamples.push({ name: file, code: null, file });
}

let brokenPhp = [];
if (!hasPhp) {
  console.log('SKIP  PHP lint (' + phpSamples.length + ' samples): the php CLI is not installed');
} else {
  brokenPhp = phpSamples
    .map((sample) => lintPhp(sample.code !== null ? sample.code : fs.readFileSync(path.join(ROOT, sample.file), 'utf8'), sample.name))
    .filter(Boolean);
  check('every complete PHP sample and example endpoint lints', brokenPhp.length === 0, brokenPhp.join('\n'));
}

/* ---------- report ---------- */

const phpFragments = phpBlocks.length - phpSamples.filter((sample) => sample.code !== null).length;
const linted = hasPhp ? phpSamples.length : 0;
const verified = jsKinds.script + jsKinds.module + jsKinds.fragment + linted;
const sampleTotal = jsBlocks.length + linted;
const failed = unreadable.length + brokenPhp.length;
check(verified + '/' + sampleTotal + ' documentation samples check out',
  failed === 0,
  'see the failures above');

console.log('      ' + jsKinds.script + ' scripts, ' + jsKinds.module + ' modules, ' + jsKinds.fragment
  + ' option fragments'
  + (hasPhp ? ', ' + linted + ' PHP linted' : ', PHP not linted')
  + '; ' + htmlBlocks.length + ' HTML blocks and ' + phpFragments + ' PHP excerpts skipped'
  + (otherBlocks.length ? ', ' + otherBlocks.length + ' other markup blocks skipped' : ''));
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(problems.length === 0 ? 0 : 1);
