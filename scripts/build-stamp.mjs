/**
 * A stamp of the files a build consumed, so size checks can tell "the distribution is current"
 * from "these numbers describe yesterday's dist". build-min writes it after a real build; size
 * checks compare it without rebuilding.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT } from './compressed-size.mjs';
import { pluginFiles, pluginChunkFiles, pluginAssetFiles } from './plugin-files.mjs';
import { TOASTS_ROOT, toastPath } from './toasts-project.mjs';

export const STAMP = 'build-stamp.json';

function hash(files) {
  const h = crypto.createHash('sha256');
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    const label = rel.startsWith('..')
      ? 'AuroraToasts/' + path.relative(TOASTS_ROOT, file).split(path.sep).join('/')
      : rel.split(path.sep).join('/');
    h.update(label);
    h.update('\0');
    h.update(fs.readFileSync(file));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 16);
}

function list(dir, re) {
  const root = path.join(ROOT, dir);
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).filter((f) => re.test(f)).sort().map((f) => path.join(root, f));
}

function filesUnder(dir) {
  const root = path.join(ROOT, dir);
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const abs = path.join(root, entry.name);
    return entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [abs];
  }).sort();
}

/** Every input build-core, build-min, build-icons and build-sanitize read for this distribution. */
export function sourceFingerprint() {
  const toastsJs = toastPath('dist', 'auroratoasts.min.js');
  const toastsCss = toastPath('dist', 'auroratoasts.min.css');
  const pluginInputs = pluginFiles(ROOT)
    .concat(pluginChunkFiles(ROOT), pluginAssetFiles(ROOT))
    .map((f) => path.join(ROOT, 'plugins', f));
  return {
    core: hash(list('js', /\.js$/).concat([toastsJs])),
    plugins: hash(pluginInputs),
    css: hash([path.join(ROOT, 'css', 'auroradocs.css'), path.join(ROOT, 'css', 'auroratoasts.min.css'), toastsCss]),
    icons: hash(filesUnder('icons')),
    lang: hash(filesUnder('lang')),
  };
}

export function sameFingerprint(a, b) {
  return !!a && !!b && a.core === b.core && a.plugins === b.plugins && a.css === b.css
    && a.icons === b.icons && a.lang === b.lang;
}

export function writeStamp() {
  const stamp = { built: new Date().toISOString(), sources: sourceFingerprint() };
  fs.writeFileSync(path.join(ROOT, STAMP), JSON.stringify(stamp, null, 2) + '\n');
  return stamp;
}

/** @returns {{ ok: boolean, current: object, stamped: object|null }} */
export function checkStamp() {
  const file = path.join(ROOT, STAMP);
  const current = sourceFingerprint();
  if (!fs.existsSync(file)) return { ok: false, current, stamped: null };
  const stamped = JSON.parse(fs.readFileSync(file, 'utf8')).sources;
  return { ok: sameFingerprint(current, stamped), current, stamped };
}
