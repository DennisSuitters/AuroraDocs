// Every shipped plugin has to register a complete language table.
//
// The guide tells authors to ship `en` and `de` strings and to route every visible word through
// editor.t(). A plugin that adds a new English string without translating it leaves a German reader
// with an English label, and nothing else in the suite loads plugin string tables.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const modules = (manifest.modules || []);
const plugins = (manifest.plugins || []);
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const noRegistration = [];
const noEnglish = [];
const missingKeys = [];
const coverage = [];
for (const entry of plugins) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
  let registered = null;
  dom.window.AuroraDocs = {
    registerPlugin: (plugin) => { registered = plugin; },
    make: () => ({}),
    t: (key) => key,
    pageTheme: () => 'light'
  };
  let problem = null;
  try {
    dom.window.eval(fs.readFileSync(path.join(ROOT, 'plugins', entry.file), 'utf8'));
  } catch (err) {
    problem = err.message;
  }
  if (problem || !registered) { noRegistration.push(entry.name + (problem ? ': ' + problem.slice(0, 60) : '')); continue; }
  const strings = registered.strings;
  if (!strings || !strings.en || !Object.keys(strings.en).length) { noEnglish.push(entry.name); continue; }
  const english = new Set(Object.keys(strings.en));
  const locales = Object.keys(strings).filter((locale) => locale !== 'en');
  coverage.push(entry.name + ':' + ['en'].concat(locales).join('+'));
  if (!strings.de) missingKeys.push(entry.name + ': no de table');
  for (const locale of locales) {
    const keys = new Set(Object.keys(strings[locale] || {}));
    const missing = [...english].filter((key) => !keys.has(key));
    if (missing.length) missingKeys.push(entry.name + '/' + locale + ': ' + missing.slice(0, 4).join(', '));
  }
}

check('every shipped plugin registers itself and its strings', noRegistration.length === 0, noRegistration.slice(0, 5).join('; '));
check('every plugin ships an English string table', noEnglish.length === 0, noEnglish.join(', '));
check('every other locale translates every English key', missingKeys.length === 0, missingKeys.slice(0, 6).join('; '));

// The manifest and the code are the only lists: a module is a base file, not a plugin.
check('modules are not expected to register plugin strings',
  modules.every((m) => !plugins.some((p) => p.name === m.name)));

console.log(coverage.length + ' plugins with language tables');
console.log(ok + '/' + total + ' plugin language checks pass');
process.exit(ok === total ? 0 : 1);
