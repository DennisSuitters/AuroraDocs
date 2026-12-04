// The plugin content folders are data the editor inserts into a document: the Blocks picker's
// library (plugins/blocks/content/) and the template thumbnails and bodies in
// plugins/templates/content/. They are shipped, documented as an extension point, and read from a
// static folder, so they are checked like code rather than trusted because they are in the repo.
//
// The rule is "self-contained markup":
//   - no executable elements: <script>, <iframe>, <object>, <embed>, <form>
//   - no document metadata or redirection: <meta>, <base>, <link>
//   - no inline event handlers (onclick=, onerror=, …)
//   - URL attributes (href, src, action, poster, srcset, xlink:href) may be relative, a fragment,
//     a {{template}} placeholder, or a data: image (png, jpeg, gif, webp, svg+xml). Every other
//     scheme — http(s), protocol-relative //host, javascript:, vbscript:, file:, blob:, mailto: —
//     is rejected, so a content file cannot fetch or run anything from outside the package.
//   - icons and thumbnails are SVG, where <script>, on* handlers and external href/src are rejected
//     the same way. The `xmlns` attribute is a namespace name, not a resource, so it stays allowed.
//   - CSS `url()` with an absolute http(s) address is rejected in style attributes and <style>.
//
// Every .html and .svg file under a declared content folder is scanned, not only the ones today's
// index.json references: a file added to the folder is one edit away from being referenced.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(ROOT, 'plugins');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 300) : ''));
};

const manifest = JSON.parse(fs.readFileSync(path.join(PLUGINS, 'manifest.json'), 'utf8'));
const entries = (manifest.modules || []).concat(manifest.plugins || []);
const contentEntries = entries.filter((entry) => entry.content);

const FORBIDDEN_TAGS = ['script', 'iframe', 'object', 'embed', 'form', 'meta', 'base', 'link'];
const URL_ATTRS = /(?:^|\s)(href|src|action|poster|srcset|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** Everything under a content folder, as paths relative to it. */
const filesUnder = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
  const rel = base ? base + '/' + item.name : item.name;
  return item.isDirectory() ? filesUnder(path.join(dir, item.name), rel) : [rel];
});

/** Why a URL is not self-contained, or null when it is. */
const urlProblem = (value) => {
  const url = String(value).trim();
  if (!url || url.startsWith('#')) return null;
  if (/^\{\{[\w-]+\}\}$/.test(url)) return null; // a template placeholder, filled in later
  if (/^data:/i.test(url)) {
    return /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml)(?:[;,]|$)/i.test(url)
      ? null : 'only data: image URLs are allowed';
  }
  if (url.startsWith('//')) return 'a protocol-relative URL fetches an external host';
  const scheme = /^[a-z][a-z0-9+.-]*:/i.exec(url);
  return scheme ? 'external or unsafe scheme ' + scheme[0] : null;
};

const forbiddenElementProblems = [];
const handlerProblems = [];
const urlProblems = [];
const cssUrlProblems = [];
let scanned = 0;

for (const entry of contentEntries) {
  const dir = path.join(PLUGINS, entry.content);
  const files = filesUnder(dir).filter((name) => /\.(?:html?|svg)$/i.test(name)).sort();
  for (const name of files) {
    scanned++;
    const where = 'plugins/' + entry.content + '/' + name;
    const raw = fs.readFileSync(path.join(dir, name), 'utf8');
    // Comments are prose, not markup: a commented-out example must not trip the scan.
    const text = raw.replace(/<!--[\s\S]*?-->/g, '');
    for (const tag of FORBIDDEN_TAGS) {
      if (new RegExp('<' + tag + '(?:\\s|/|>)', 'i').test(text)) forbiddenElementProblems.push(where + ': <' + tag + '>');
    }
    for (const m of text.matchAll(/(?:^|\s)(on[a-z]+)\s*=/gi)) handlerProblems.push(where + ': ' + m[1] + '=');
    for (const m of text.matchAll(URL_ATTRS)) {
      const attr = m[1].toLowerCase();
      const value = m[2] ?? m[3] ?? m[4] ?? '';
      const targets = attr === 'srcset' ? value.split(',').map((part) => part.trim().split(/\s+/)[0]) : [value];
      for (const target of targets) {
        const problem = urlProblem(target);
        if (problem) urlProblems.push(where + ': ' + attr + '="' + target.slice(0, 60) + '" — ' + problem);
      }
    }
    // CSS can fetch too; only an absolute address is rejected, so a relative url() still works.
    for (const m of text.matchAll(/url\(\s*['"]?((?:https?:)?\/\/[^)'"]+)/gi)) {
      cssUrlProblems.push(where + ': url(' + m[1].slice(0, 60) + ')');
    }
  }
}

check('every content folder was found and scanned', contentEntries.length > 0 && scanned > 0,
  contentEntries.map((entry) => entry.content).join(', ') + ' / ' + scanned + ' files');
check('content markup has no executable elements or document metadata', forbiddenElementProblems.length === 0,
  forbiddenElementProblems.slice(0, 6).join('; '));
check('content markup has no inline event handlers', handlerProblems.length === 0, handlerProblems.slice(0, 6).join('; '));
check('content markup only links self-contained URLs', urlProblems.length === 0, urlProblems.slice(0, 6).join('; '));
check('content markup loads no external stylesheet resources', cssUrlProblems.length === 0, cssUrlProblems.slice(0, 6).join('; '));

// The index's own shape (unique ids, known keys, referenced files) belongs to
// test/plugin-manifest.mjs; this check is about what the files themselves contain.
const referenced = [];
for (const entry of contentEntries) {
  const indexPath = path.join(PLUGINS, entry.content, 'index.json');
  const list = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  for (const item of list) {
    for (const key of ['file', 'icon', 'thumb']) if (typeof item[key] === 'string') referenced.push(entry.content + '/' + item[key]);
  }
}
const missing = referenced.filter((rel) => !fs.existsSync(path.join(PLUGINS, rel)));
check('every file the index names was scanned', missing.length === 0 && referenced.length > 0, missing.join(', '));

console.log(ok + '/' + total + ' content checks pass');
process.exit(ok === total ? 0 : 1);
