#!/usr/bin/env node
// Records and audits the browser capabilities each plugin entry declares in plugins/manifest.json.
//
//   node scripts/plugin-permissions.mjs --check   exit 1 when a declaration and its source disagree
//   node scripts/plugin-permissions.mjs --write   fill permissions from the scanned sources
//   node scripts/plugin-permissions.mjs --json    print the audit result as JSON
//   node scripts/plugin-permissions.mjs --table   print a Markdown table of declarations
//
// The audit reads every readable script in the entry's plugin folder (including lazy chunks) and
// matches the capability APIs: fetch/XMLHttpRequest/WebSocket/EventSource/AuroraDocs network
// helpers, stylesheet link creation, localStorage/sessionStorage/IndexedDB, Clipboard API and
// copy/paste commands, file downloads, camera and microphone capture, speech recognition or
// synthesis, service workers, notifications and geolocation. Comments are stripped before the
// scan. A declared network source must also be allowed by the entry's effective CSP policy.
//
// This is a build-time audit and CSP contract, not a runtime sandbox: a classic plugin still runs
// in the page origin. Use an iframe or a strict CSP when a plugin is not trusted.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { policyForPlugin, validSource } from './plugin-csp.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST = join(ROOT, 'plugins/manifest.json');
export const PLUGINS_DIR = join(ROOT, 'plugins');

export const PERMISSION_FIELDS = [
  'network', 'storage', 'clipboard', 'download', 'media', 'serviceWorker', 'notifications', 'geolocation'
];
export const ARRAY_ENUMS = {
  storage: ['local', 'session', 'indexeddb'],
  clipboard: ['read', 'write'],
  media: ['camera', 'microphone', 'speech']
};
export const BOOLEAN_FIELDS = ['download', 'serviceWorker', 'notifications', 'geolocation'];

// Some plugins declare a capability that the static scan cannot see, for example a helper that
// only forwards an option or a future lazy chunk. Each exception needs a reason and is kept small.
export const UNUSED_EXCEPTIONS = {};

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** True when a slash at the end of `out` starts a regex literal, not a division. */
function regexCanStart(out) {
  const match = /([A-Za-z0-9_$]+|[^\s])\s*$/.exec(out);
  if (!match) return true;
  const token = match[1];
  if (/^[A-Za-z0-9_$]+$/.test(token)) {
    return /^(?:return|case|throw|typeof|instanceof|in|of|delete|void|yield|await|new|else|do)$/.test(token);
  }
  return /^[({[,;:=!&|?+\-*%^~<>]$/.test(token);
}

/** Removes JavaScript line and block comments, keeping strings, template literals and regex
 *  literals intact. A regex such as /https?:\/\// must not look like a line comment. */
export function stripComments(source) {
  let out = '';
  let i = 0;
  let quote = null;
  const text = String(source || '');
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\') {
        if (i + 1 < text.length) out += text[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === '/' && regexCanStart(out)) {
      out += ch;
      i++;
      let inClass = false;
      while (i < text.length) {
        const c = text[i];
        if (c === '\n') break;
        out += c;
        if (c === '\\') {
          if (i + 1 < text.length) out += text[i + 1];
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { i++; break; }
        i++;
      }
      while (i < text.length && /[a-z]/i.test(text[i])) { out += text[i]; i++; }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function ordered(values, order) {
  return order.filter((value) => values.includes(value));
}

/** Finds the capabilities a source text uses. */
export function scanSource(source) {
  const text = stripComments(source);
  const used = {
    network: false,
    storage: [],
    clipboard: [],
    download: false,
    media: [],
    serviceWorker: false,
    notifications: false,
    geolocation: false
  };

  if (/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\s*\(/.test(text)
      || /AuroraDocs\s*\.\s*(?:request|fetchJson|fetchText|fetchImage|readResponse)\b/.test(text)
      || /createElement\s*\(\s*['"]link['"]\s*\)/.test(text)) {
    used.network = true;
  }

  const storage = [];
  if (/\blocalStorage\b/.test(text)) storage.push('local');
  if (/\bsessionStorage\b/.test(text)) storage.push('session');
  if (/\bindexedDB\b/.test(text)) storage.push('indexeddb');
  used.storage = ordered(storage, ARRAY_ENUMS.storage);

  const clipboard = [];
  if (/navigator\s*\.\s*clipboard\s*\.\s*(?:writeText|write)\b/.test(text)
      || /execCommand\s*\(\s*['"]copy['"]\s*\)/.test(text)) clipboard.push('write');
  if (/navigator\s*\.\s*clipboard\s*\.\s*(?:readText|read)\b/.test(text)
      || /execCommand\s*\(\s*['"]paste['"]\s*\)/.test(text)) clipboard.push('read');
  used.clipboard = ordered(clipboard, ARRAY_ENUMS.clipboard);

  used.download = /\.download\s*=|URL\s*\.\s*createObjectURL\s*\(|\bmsSaveBlob\b|\bshowSaveFilePicker\b/.test(text);

  const media = [];
  if (/\bgetUserMedia\s*\(/.test(text)) {
    let audio = false;
    let video = false;
    for (const match of text.matchAll(/getUserMedia\s*\(([\s\S]{0,240}?)\)/g)) {
      const args = match[1];
      if (/\baudio\s*:\s*true\b/.test(args)) audio = true;
      if (/\bvideo\s*:\s*(?:true|\{)/.test(args)) video = true;
    }
    if (!audio && !video) {
      // A constraints variable or wrapper: assume both capture directions.
      audio = true;
      video = true;
    }
    if (audio) media.push('microphone');
    if (video) media.push('camera');
  }
  if (/\bMediaRecorder\b/.test(text) && !media.includes('microphone')) media.push('microphone');
  if (/\b(?:SpeechRecognition|webkitSpeechRecognition|speechSynthesis|SpeechSynthesisUtterance)\b/.test(text)) {
    media.push('speech');
  }
  used.media = ordered(media, ARRAY_ENUMS.media);

  used.serviceWorker = /\bnavigator\s*\.\s*serviceWorker\b|\bserviceWorker\s*\.\s*register\b/.test(text);
  used.notifications = /new\s+Notification\s*\(|Notification\s*\.\s*requestPermission\b/.test(text);
  used.geolocation = /navigator\s*\.\s*geolocation\b/.test(text);
  return used;
}

function mergeUsed(target, source) {
  target.network = target.network || source.network;
  target.storage = ordered([...new Set([...target.storage, ...source.storage])], ARRAY_ENUMS.storage);
  target.clipboard = ordered([...new Set([...target.clipboard, ...source.clipboard])], ARRAY_ENUMS.clipboard);
  target.download = target.download || source.download;
  target.media = ordered([...new Set([...target.media, ...source.media])], ARRAY_ENUMS.media);
  target.serviceWorker = target.serviceWorker || source.serviceWorker;
  target.notifications = target.notifications || source.notifications;
  target.geolocation = target.geolocation || source.geolocation;
  return target;
}

/** Every readable script in the entry's folder: the main file and its lazy chunks. */
export function entryFiles(entry, root = ROOT) {
  const pluginsDir = join(root, 'plugins');
  const main = resolve(pluginsDir, entry.file);
  if (!main.startsWith(resolve(pluginsDir) + sep)) return [];
  const folder = dirname(main);
  const found = [];
  const walk = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      if (item.isDirectory()) {
        walk(full);
        continue;
      }
      const name = item.name;
      if (extname(name) !== '.js' || name.endsWith('.esm.js') || name.endsWith('.min.js')) continue;
      found.push(full);
    }
  };
  walk(folder);
  return found.sort();
}

export function scanEntry(entry, root = ROOT) {
  const used = scanSource('');
  for (const file of entryFiles(entry, root)) {
    mergeUsed(used, scanSource(readFileSync(file, 'utf8')));
  }
  return used;
}

/** Shape problems for one entry's `permissions` object. */
export function validatePermissions(permissions, label = 'entry') {
  const problems = [];
  if (!isPlainObject(permissions)) {
    return [label + ': permissions must be an object'];
  }
  for (const key of Object.keys(permissions)) {
    if (!PERMISSION_FIELDS.includes(key)) problems.push(label + ': unknown permission ' + key);
  }
  for (const field of ['network', 'storage', 'clipboard', 'media']) {
    if (permissions[field] === undefined) continue;
    const value = permissions[field];
    if (!Array.isArray(value) || !value.length) {
      problems.push(label + ': ' + field + ' must be a non-empty array');
      continue;
    }
    if (value.some((item) => typeof item !== 'string' || !item)) {
      problems.push(label + ': ' + field + ' must contain strings');
      continue;
    }
    if (new Set(value).size !== value.length) problems.push(label + ': ' + field + ' repeats a value');
    if (ARRAY_ENUMS[field]) {
      for (const item of value) {
        if (!ARRAY_ENUMS[field].includes(item)) {
          problems.push(label + ': ' + field + ' has unknown value ' + JSON.stringify(item));
        }
      }
    } else {
      for (const item of value) {
        if (item === "'none'" || item === "'strict-dynamic'" || !validSource(item)) {
          problems.push(label + ': network has an unsafe or invalid source ' + JSON.stringify(item));
        }
      }
    }
  }
  for (const field of BOOLEAN_FIELDS) {
    if (permissions[field] !== undefined && typeof permissions[field] !== 'boolean') {
      problems.push(label + ': ' + field + ' must be true or false');
    }
  }
  return problems;
}

function defaultPort(protocol) {
  return protocol === 'https:' || protocol === 'wss:' ? '443'
    : protocol === 'http:' || protocol === 'ws:' ? '80' : '';
}

/** True when one CSP source allows another source expression from the manifest. */
export function sourceCovers(allowed, wanted) {
  if (allowed === wanted) return true;
  if (allowed === "'self'" || wanted === "'self'") return false;
  if (/^(?:https?|wss?|data|blob):$/.test(allowed)) return wanted.startsWith(allowed);
  let a;
  let w;
  try {
    a = new URL(allowed);
    w = new URL(wanted);
  } catch (error) {
    return false;
  }
  if (a.protocol !== w.protocol || a.hostname.toLowerCase() !== w.hostname.toLowerCase()) return false;
  if ((a.port || defaultPort(a.protocol)) !== (w.port || defaultPort(w.protocol))) return false;
  const aPath = a.pathname && a.pathname !== '/' ? a.pathname : '';
  if (!aPath) return true;
  return w.pathname.startsWith(aPath);
}

/** True when the entry's effective policy (base + its own csp + its required entries) allows a source. */
export function policyAllowsSource(manifest, entry, source) {
  const policy = policyForPlugin(entry.name, manifest);
  for (const part of policy.split(';')) {
    const pieces = part.trim().split(/\s+/);
    const sources = pieces.slice(1);
    if (sources.some((item) => sourceCovers(item, source))) return true;
  }
  return false;
}

/** Builds the permissions object that matches the scanned source, keeping a declared network list. */
export function derivePermissions(entry, used, existing) {
  const out = {};
  if (used.network) {
    const old = isPlainObject(existing) && Array.isArray(existing.network) && existing.network.length
      ? existing.network.slice() : null;
    if (old) {
      out.network = old;
    } else {
      const csp = entry.csp || {};
      if (Array.isArray(csp['connect-src']) && csp['connect-src'].length) {
        out.network = csp['connect-src'].slice();
      } else {
        const hosts = [];
        for (const directive of ['style-src', 'font-src']) {
          for (const source of csp[directive] || []) {
            if (/^https?:\/\//.test(source) && !hosts.includes(source)) hosts.push(source);
          }
        }
        out.network = hosts.length ? hosts : ["'self'"];
      }
    }
  }
  for (const field of ['storage', 'clipboard', 'media']) {
    if (used[field].length) out[field] = ordered(used[field], ARRAY_ENUMS[field]);
  }
  for (const field of BOOLEAN_FIELDS) {
    if (used[field]) out[field] = true;
  }
  return out;
}

const KEY_ORDER = PERMISSION_FIELDS;

function orderedPermissions(permissions) {
  const out = {};
  for (const key of KEY_ORDER) if (permissions[key] !== undefined) out[key] = permissions[key];
  return out;
}

/** Audits every manifest entry against its source files. */
export function auditManifest(manifest, root = ROOT, options = {}) {
  const requireDeclared = options.requireDeclared !== false;
  const entries = [...(manifest.modules || []), ...(manifest.plugins || [])];
  const problems = [];
  const reports = [];
  const moduleNames = new Set((manifest.modules || []).map((entry) => entry.name));
  for (const entry of entries) {
    if (entry.permissions === undefined) {
      if (requireDeclared) problems.push(entry.name + ': missing permissions object');
    } else {
      problems.push(...validatePermissions(entry.permissions, entry.name));
    }
    const declared = isPlainObject(entry.permissions) ? entry.permissions : {};
    const used = scanEntry(entry, root);
    if (used.network && !(Array.isArray(declared.network) && declared.network.length)) {
      problems.push(entry.name + ': uses network APIs but declares no network permission');
    }
    for (const field of ['storage', 'clipboard', 'media']) {
      const listed = Array.isArray(declared[field]) ? declared[field] : [];
      for (const value of used[field]) {
        if (!listed.includes(value)) problems.push(entry.name + ': uses ' + field + ' ' + value + ' but does not declare it');
      }
    }
    for (const field of BOOLEAN_FIELDS) {
      if (used[field] && declared[field] !== true) {
        problems.push(entry.name + ': uses ' + field + ' but does not declare it');
      }
    }
    if (!used.network && Array.isArray(declared.network) && declared.network.length
        && !UNUSED_EXCEPTIONS[entry.name + '.network']) {
      problems.push(entry.name + ': declares network permission but no network use was found');
    }
    for (const field of ['storage', 'clipboard', 'media']) {
      const listed = Array.isArray(declared[field]) ? declared[field] : [];
      for (const value of listed) {
        if (!used[field].includes(value) && !UNUSED_EXCEPTIONS[entry.name + '.' + field + '.' + value]) {
          problems.push(entry.name + ': declares ' + field + ' ' + value + ' but no such use was found');
        }
      }
    }
    for (const field of BOOLEAN_FIELDS) {
      if (declared[field] === true && !used[field] && !UNUSED_EXCEPTIONS[entry.name + '.' + field]) {
        problems.push(entry.name + ': declares ' + field + ' but no such use was found');
      }
    }
    for (const source of Array.isArray(declared.network) ? declared.network : []) {
      if (!policyAllowsSource(manifest, entry, source)) {
        problems.push(entry.name + ': network source ' + JSON.stringify(source)
          + ' is not allowed by its effective CSP; add it to csp or the base policy');
      }
    }
    reports.push({
      name: entry.name,
      kind: moduleNames.has(entry.name) ? 'module' : 'plugin',
      permissions: declared,
      used,
      file: entry.file
    });
  }
  return { problems, reports };
}

/** Markdown table of every entry's permissions and scanned use. */
export function markdownTable(report) {
  const rows = report.reports.map((row) => {
    const cell = (permissions) => {
      const parts = [];
      if (permissions.network && permissions.network.length) parts.push('network ' + permissions.network.join(', '));
      for (const field of ['storage', 'clipboard', 'media']) {
        if (permissions[field] && permissions[field].length) parts.push(field + ' ' + permissions[field].join(', '));
      }
      for (const field of BOOLEAN_FIELDS) if (permissions[field] === true) parts.push(field);
      return parts.length ? parts.join('; ') : 'None';
    };
    return '| `' + row.name + '` | ' + row.kind + ' | ' + cell(row.permissions) + ' |';
  });
  return ['| Entry | Kind | Permissions |', '| --- | --- | --- |', ...rows].join('\n');
}

function writeManifest(manifest, path) {
  const clean = { ...manifest };
  for (const list of ['modules', 'plugins']) {
    if (!Array.isArray(clean[list])) continue;
    clean[list] = clean[list].map((entry) => {
      const next = {};
      for (const key of Object.keys(entry)) {
        if (key === 'permissions') continue;
        next[key] = entry[key];
      }
      next.permissions = orderedPermissions(entry.permissions || {});
      return next;
    });
  }
  writeFileSync(path, JSON.stringify(clean, null, 2) + '\n');
}

function main() {
  const args = process.argv.slice(2);
  const manifestPath = process.env.AURORA_MANIFEST ? resolve(process.env.AURORA_MANIFEST) : MANIFEST;
  const root = process.env.AURORA_PLUGIN_ROOT ? resolve(process.env.AURORA_PLUGIN_ROOT) : ROOT;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (args.includes('--write')) {
    for (const entry of [...(manifest.modules || []), ...(manifest.plugins || [])]) {
      const used = scanEntry(entry, root);
      const next = derivePermissions(entry, used, entry.permissions);
      entry.permissions = orderedPermissions(next);
    }
    writeManifest(manifest, manifestPath);
    console.log('plugin-permissions: wrote permissions for '
      + ((manifest.modules || []).length + (manifest.plugins || []).length) + ' entries');
    const result = auditManifest(manifest, root);
    if (result.problems.length) {
      for (const problem of result.problems) console.error('plugin-permissions: ' + problem);
      process.exit(1);
    }
    console.log('plugin-permissions: every declaration matches its source use');
    return;
  }
  const result = auditManifest(manifest, root);
  if (args.includes('--json')) {
    console.log(JSON.stringify(result, null, 2));
    if (result.problems.length) process.exit(1);
    return;
  }
  if (args.includes('--table')) {
    console.log(markdownTable(result));
    return;
  }
  if (result.problems.length) {
    for (const problem of result.problems) console.error('plugin-permissions: ' + problem);
    process.exit(1);
  }
  console.log('plugin-permissions: ' + result.reports.length
    + ' entries checked; every declared permission matches its source use and CSP policy');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
