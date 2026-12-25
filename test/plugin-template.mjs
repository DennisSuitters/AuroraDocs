// The skeleton every plugin is copied from has to keep working against the current API.
//
// plugins/_template/plugin.js is shipped and documented, but it is not a plugin: no aurora- prefix,
// no manifest entry, no minified twin. This loads it in jsdom with a stand-in AuroraDocs, checks
// that it registers the plugin the guide promises, and drives the command, the modal and the API
// object it returns.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATE = path.join(ROOT, 'plugins/_template/plugin.js');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 200) : ''));
};

const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
let registered = null;
dom.window.AuroraDocs = {
  registerPlugin: (plugin) => { registered = plugin; },
  escapeText: (value) => String(value).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
};
dom.window.eval(fs.readFileSync(TEMPLATE, 'utf8'));

check('the skeleton registers one plugin', Boolean(registered));
check('the registration names itself and ships en and de strings',
  registered.name === 'my-feature' && registered.displayName === 'My feature' &&
  Boolean(registered.strings && registered.strings.en && registered.strings.de),
  registered && Object.keys(registered));
check('the registration has init and destroy', typeof registered.init === 'function' && typeof registered.destroy === 'function');

// A stand-in editor that records what the skeleton does instead of needing the whole core.
const inserted = [];
const commands = [];
const modals = {};
const listeners = [];
const editor = {
  t: (key) => key,
  insertHTML: (html) => inserted.push(html),
  notify: () => {},
  addCommand: (command) => commands.push(command),
  registerModal: (type, render) => { modals[type] = render; },
  on: (event, fn) => listeners.push(event),
  openModal: (type) => { modals.opened = type; },
  _restoreRange: () => {}
};
let api;
try { api = registered.init(editor, { greeting: 'Hi' }); } catch (err) { check('init runs against the documented editor API', false, err.message); }
check('init adds a command with a label, shortcut and run',
  commands.length === 1 && commands[0].name === 'myFeature' && commands[0].shortcut &&
  typeof commands[0].run === 'function', commands.map((c) => c.name).join(', '));
check('init registers its modal', typeof modals['my-feature'] === 'function');
check('init listens for a change and returns an API object',
  listeners.includes('change') && api && typeof api.greet === 'function' && typeof api.open === 'function');

// The command inserts the option value and notifies; the API object inserts too.
inserted.length = 0;
commands[0].run(editor);
api.greet('Ada');
check('the command and the API insert HTML', inserted.length === 2 && /Hi/.test(inserted[0]) && /Ada/.test(inserted[1]),
  JSON.stringify(inserted));
api.open();
check('the API opens the registered modal', modals.opened === 'my-feature');

// The modal builds a field and an insert button, and inserting closes it.
let modalBody = null;
let closed = false;
modals['my-feature']({
  body: { appendChild: (node) => { modalBody = node; } },
  foot: { appendChild: () => {} },
  close: () => { closed = true; }
});
check('the modal has a labelled field', Boolean(modalBody) && /input|label/.test(modalBody.tagName.toLowerCase()));

// The skeleton must not look like a shipped plugin to the build or the manifest.
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'plugins/manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);
check('the skeleton is not a manifest entry and has no aurora- prefix',
  !entries.some((e) => e.file.startsWith('_template/')) && !/aurora-/.test(path.basename(TEMPLATE)));

console.log(ok + '/' + total + ' plugin template checks pass');
process.exit(ok === total ? 0 : 1);
