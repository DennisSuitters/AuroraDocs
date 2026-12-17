// The standalone AuroraToasts project lives beside AuroraDocs in the workspace. Set AURORA_TOASTS
// to point at another folder, such as from a temporary copy of the tree. One helper keeps scripts,
// tests and the dev server pointing at the same files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOASTS_MOUNT = '/AuroraToasts';

function findToastsRoot() {
  const candidates = [
    process.env.AURORA_TOASTS,
    path.resolve(ROOT, '..', 'AuroraToasts')
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const dir = path.resolve(candidate);
    if (fs.existsSync(path.join(dir, 'auroratoasts.js'))) return dir;
  }
  return path.resolve(ROOT, '..', 'AuroraToasts');
}

export const TOASTS_ROOT = findToastsRoot();

export function toastPath(...parts) {
  return path.join(TOASTS_ROOT, ...parts);
}

/** A project-relative POSIX path for the toast project, normally `../AuroraToasts`. */
export function toastRel(...parts) {
  return path.relative(ROOT, toastPath(...parts)).split(path.sep).join('/');
}
