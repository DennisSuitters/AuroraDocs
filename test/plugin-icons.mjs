// Every toolbar command names an icon, and the icon loader asks for icons/<key>.svg when the
// sprite, the inline map and the host overrides do not answer. A command added without its
// artwork therefore costs every page a 404 that only a browser run would notice — which is how
// templatesEmailExport shipped for a day. This check resolves each command's icon key against the
// icons folder, from the source plugins, before any browser starts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginFiles } from '../scripts/plugin-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = path.join(ROOT, 'icons');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

/** The same key the editor derives for a command: `templatesEmailExport` -> `templates-email-export`. */
const iconKey = (name) => String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

const files = pluginFiles(ROOT).sort();
const commands = [];
for (const file of files) {
  const src = fs.readFileSync(path.join(ROOT, 'plugins', file), 'utf8');
  // Each registration is a flat object literal; the slice stops at the first `run:` so an icon
  // named inside a later command's body cannot stand in for this one.
  const re = /addCommand\(\{/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const slice = src.slice(m.index, m.index + 2000);
    const runAt = slice.indexOf('run:');
    const head = runAt > 0 ? slice.slice(0, runAt) : slice;
    const name = (head.match(/name:\s*'([^']+)'/) || [])[1];
    if (!name) continue;
    const icon = (head.match(/icon:\s*'([^']+)'/) || [])[1] || name;
    commands.push({ file, name, key: iconKey(icon) });
  }
}

check('the scan finds the toolbar commands', commands.length >= 20, commands.length + ' commands in ' + files.length + ' plugin files');

const missing = commands.filter((c) => !fs.existsSync(path.join(ICONS, c.key + '.svg')));
check('every plugin command has the icon file its name resolves to', missing.length === 0,
  missing.slice(0, 8).map((c) => c.file + ': ' + c.name + ' -> icons/' + c.key + '.svg').join('; '));

// The command name is also the toolbar fallback (the editor uses `cmd.icon || cmd.name`), so a
// registration without an explicit icon is exactly the case that produced the missing file.
const named = commands.filter((c) => c.key === iconKey(c.name));
check('commands without an explicit icon resolve through their name', named.length > 0,
  named.length + ' of ' + commands.length + ' commands');

// The sprite is generated from the folder; a stale sprite still resolves every name, so this only
// proves the generated transport mentions what the folder holds.
const names = JSON.parse(fs.readFileSync(path.join(ICONS, 'names.json'), 'utf8'));
check('the generated icon list covers every command icon',
  commands.every((c) => names.names.includes(c.key) || names.extra.includes(c.key)),
  commands.filter((c) => !names.names.includes(c.key) && !names.extra.includes(c.key))
    .slice(0, 5).map((c) => c.key).join(', '));

console.log(ok + '/' + total + ' plugin icon checks pass');
process.exit(ok === total ? 0 : 1);
