// The hash file only earns its place if a moved byte is always visible: changed, added and removed
// files, and the generated pages that a renderer change would alter without moving a ceiling.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { diffHashes, hashTree } from '../scripts/dist-hashes.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aurora-hashes-'));
fs.mkdirSync(path.join(root, 'dist', 'nested'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'a.js'), 'one');
fs.writeFileSync(path.join(root, 'dist', 'nested', 'b.css'), 'two');
fs.mkdirSync(path.join(root, 'icons'), { recursive: true });
fs.writeFileSync(path.join(root, 'icons', 'bold.svg'), '<svg><path d="M0 0"/></svg>');
fs.writeFileSync(path.join(root, 'docs.html'), '<p>one</p>');
fs.mkdirSync(path.join(root, 'plugins', 'markdown'), { recursive: true });
fs.writeFileSync(path.join(root, 'plugins', 'markdown', 'index.html'), '<p>plugin</p>');
fs.writeFileSync(path.join(root, 'index.html'), '<p>the demo is a source page</p>');
fs.writeFileSync(path.join(root, 'notes.txt'), 'not generated');

const first = hashTree(root);
check('every built, generated and icon file is hashed', Object.keys(first).length === 5, Object.keys(first).join(', '));
check('artwork is hashed beside the code', Boolean(first['icons/bold.svg']), Object.keys(first).join(', '));
check('paths are project-relative with forward slashes',
  Boolean(first['dist/nested/b.css']) && Boolean(first['docs.html']), Object.keys(first).join(', '));
check('only generated pages are taken from the root',
  !first['index.html'] && !first['notes.txt'], Object.keys(first).join(', '));
check('a fresh tree has no differences', diffHashes(first, hashTree(root)).length === 0);

fs.writeFileSync(path.join(root, 'dist', 'a.js'), 'one!');
check('a changed file is a difference', diffHashes(first, hashTree(root)).join(',') === 'dist/a.js');
fs.writeFileSync(path.join(root, 'dist', 'a.js'), 'one');

fs.writeFileSync(path.join(root, 'icons', 'bold.svg'), '<svg><path d="M1 1"/></svg>');
check('a changed icon is a difference', diffHashes(first, hashTree(root)).join(',') === 'icons/bold.svg');
fs.writeFileSync(path.join(root, 'icons', 'bold.svg'), '<svg><path d="M0 0"/></svg>');

fs.writeFileSync(path.join(root, 'dist', 'c.js'), 'three');
check('a new file is a difference', diffHashes(first, hashTree(root)).join(',') === 'dist/c.js');
fs.rmSync(path.join(root, 'dist', 'c.js'));

fs.writeFileSync(path.join(root, 'docs.html'), '<p>two</p>');
check('a regenerated page is a difference', diffHashes(first, hashTree(root)).join(',') === 'docs.html');
fs.rmSync(path.join(root, 'docs.html'));
fs.rmSync(path.join(root, 'plugins', 'markdown', 'index.html'));

check('a tree without generated pages hashes only dist',
  !Object.keys(hashTree(root)).some((name) => name.endsWith('.html')));
check('a missing file on either side is a difference',
  diffHashes({ 'dist/x.js': 'a' }, {}).join(',') === 'dist/x.js');
check('an empty saved file makes everything new', diffHashes({}, first).length === 5);

fs.rmSync(root, { recursive: true, force: true });
console.log(ok + '/' + total + ' hash checks pass');
process.exit(ok === total ? 0 : 1);
