// Plugin × markup matrix: the plugin guide must document the plainSafe opt-in and name every
// shipped plugin in its profile table, so adding a plugin cannot leave the matrix behind.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const names = manifest.plugins.map((p) => p.name);
const doc = fs.readFileSync(path.join(ROOT, 'docs/PLUGINS.md'), 'utf8');
const start = doc.indexOf('## Markup profiles');
const next = doc.indexOf('\n## ', start + 4);
const section = start < 0 ? '' : doc.slice(start, next < 0 ? undefined : next);

check('the plugin guide has a markup profiles section', !!section);
check('the section documents plainSafe: true', /plainSafe:\s*true/.test(section));
check('the section documents the plugin profiles declaration', /profiles:\s*\[/.test(section));
check('the section explains the editor-only picture attribute', /data-aurora-no-resize/.test(section));

const missing = names.filter((n) => !new RegExp('`' + n + '`').test(section));
check(`the profile matrix names all ${names.length} shipped plugins`, missing.length === 0, missing.join(', '));

// Every plugin that declares a plain-safe command must be a plugin command, not a core one, and
// the flag must appear only on definitions that do not insert markup. This is a sanity scan of
// the flag's spelling in sources: a misspelt key is silently ignored by addCommand().
const misspelt = [];
for (const p of manifest.plugins) {
  const file = path.join(ROOT, 'plugins', p.file);
  if (!fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, 'utf8');
  if (/\bplain_safe\b|\bplainSafe\s*:\s*false\b/.test(src)) misspelt.push(p.name);
}
check('plugin sources use the plainSafe flag as documented', misspelt.length === 0, misspelt.join(', '));

console.log(`${ok}/${total} checks pass`);
if (ok !== total) process.exitCode = 1;
