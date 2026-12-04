#!/usr/bin/env node
/**
 * Dependency minimality for the plugin manifest.
 *
 * A platform module ships only so plugins can use it. Three things can go wrong silently: a plugin
 * declares a module that does not exist, a module is shipped but nothing requires it, or a plugin
 * declares a module and never touches its global (so the module rides along for nothing). This
 * checks the static half of that contract; the browser check proves the files load and register.
 *
 *   node scripts/plugin-deps.mjs
 *   node scripts/plugin-deps.mjs --json
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './compressed-size.mjs';

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins', 'manifest.json'), 'utf8'));
const modules = Object.fromEntries(manifest.modules.map((m) => [m.name, m]));
const problems = [];

for (const mod of manifest.modules) {
  const file = path.join(ROOT, 'plugins', mod.file);
  if (!fs.existsSync(file)) problems.push(mod.name + ': plugin file is missing');
  else if (!fs.readFileSync(file, 'utf8').includes(mod.global)) {
    problems.push(mod.name + ': source never defines ' + mod.global);
  }
}

const required = new Map(manifest.modules.map((m) => [m.name, 0]));
for (const plugin of manifest.plugins) {
  const file = path.join(ROOT, 'plugins', plugin.file);
  const source = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  for (const name of plugin.requires || []) {
    const mod = modules[name];
    if (!mod) { problems.push(plugin.name + ': requires unknown module ' + name); continue; }
    required.set(name, (required.get(name) || 0) + 1);
    if (!source.includes(mod.global)) {
      problems.push(plugin.name + ': requires ' + name + ' but never references ' + mod.global);
    }
  }
}
for (const [name, count] of required) {
  if (!count) problems.push(name + ': shipped but no plugin requires it');
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ problems, modules: [...required].map(([name, count]) => ({ name, requiredBy: count })) }));
} else if (problems.length) {
  console.error('plugin-deps: the manifest has unused or broken dependencies:');
  for (const p of problems) console.error('  ' + p);
} else {
  console.log('plugin-deps: ' + manifest.modules.length + ' module(s), ' + manifest.plugins.length
    + ' plugins; every dependency exists, is used, and is required');
}
process.exit(problems.length ? 1 : 0);
