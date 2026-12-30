// Every minified script an HTML page loads must come from the built tree. Plugin minified copies
// live only under dist/plugins/<name>/ now, so a page that still names plugins/<name>/*.min.js
// (or a path with no built file behind it) would fail with a 404 in the browser. This scans the
// root documentation pages, builder/playground, the examples and the plugin demo pages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const SKIP = new Set(['node_modules', '.git', 'dist', 'vendor']);
const pages = [];
const walk = (dir, base) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? base + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (!base && SKIP.has(entry.name)) continue;
      walk(path.join(dir, entry.name), rel);
    } else if (/\.html$/.test(entry.name)) {
      pages.push(rel);
    }
  }
};
walk(ROOT, '');

const problems = [];
const missing = [];
const seen = new Set();
const refs = [];
const addRef = (rel, src) => {
  const clean = String(src || '').trim().split(/[?#]/)[0];
  if (!/\.min\.js$/i.test(clean) || /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(clean)) return;
  seen.add(rel);
  refs.push({ rel, src: String(src).trim(), raw: clean });
};
for (const rel of pages) {
  const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of html.matchAll(/<script\b[^>]*?\bsrc\s*=\s*(?:(["'])(.*?)\1|([^\s>]+))/gi)) {
    addRef(rel, m[2] ?? m[3] ?? '');
  }
  // builder.html writes its <script> tags from the bundle data block rather than in markup.
  if (rel === 'builder.html') {
    const data = html.match(/<script id="bundle-data" type="application\/json">([\s\S]*?)<\/script>/);
    if (data) {
      try {
        const bundle = JSON.parse(data[1]);
        addRef(rel, bundle.core && bundle.core.file);
        for (const entry of bundle.entries || []) addRef(rel, entry.min);
      } catch { /* the builder check owns the data block itself */ }
    }
  }
}

for (const { rel, src, raw } of refs) {
  const normalized = raw.startsWith('/')
    ? raw.replace(/^\/+/, '')
    : path.posix.normalize(path.posix.join(path.posix.dirname(rel), raw));
  const isCore = /^dist\/auroradocs(?:\.lite|\.full)?\.min\.js$/.test(normalized);
  const isThirdParty = /^(?:vendor|AuroraToasts)\//.test(normalized);
  const isPlugin = /^dist\/plugins\/[^/]+\/[^/]+\.min\.js$/.test(normalized);
  if (isCore || isPlugin || isThirdParty) {
    if (normalized.startsWith('AuroraToasts/')) continue;
    if (!fs.existsSync(path.join(ROOT, normalized))) missing.push(rel + ' -> ' + src);
    continue;
  }
  const why = /(^|\/)plugins\//.test(normalized) && !/^dist\/plugins\//.test(normalized)
    ? 'plugin minified copy outside dist/plugins/'
    : 'unexpected minified script path';
  problems.push(rel + ' -> ' + src + ' (' + why + ')');
}

check('the scan reads builder.html and the examples',
  seen.has('builder.html') && [...seen].some((f) => f.startsWith('examples/')) && refs.length > 0,
  seen.size + ' pages, ' + refs.length + ' minified script refs');
check('every minified script path in an HTML page points to dist/plugins/ or a shipped core/vendor file',
  problems.length === 0, problems.slice(0, 8).join('; '));
check('every referenced minified script file exists', missing.length === 0, missing.slice(0, 8).join('; '));

console.log(ok + '/' + total + ' HTML minified script path checks pass');
process.exit(ok === total ? 0 : 1);
