/**
 * The caps that are a single ceiling rather than a ceiling and a floor.
 *
 * A floor exists so that passing always leaves room for the next change. These files are too
 * small for one: a 0.2 KB floor on a 3 KB stylesheet is most of what the file may grow by, and
 * stating it as `maxKB` says the same thing without pretending to a measurement resolution the
 * content does not have.
 *
 *   - `types.maxKB` — index.d.ts, the declarations a TypeScript user downloads;
 *   - `styles` — the example pages' shared chrome, which a reader downloads with every demo;
 *   - `icons` — the sprite and the inline map, which every page downloads in place of one file
 *     per icon and which now carry the plugin icons too.
 *
 * All of them are measured as bytes on disk. `fileCapProblems` is shared by `npm run sizes:check` (the
 * gate) and `test/size-budget.mjs` (the fast check in `npm run check`), so the two cannot disagree
 * about which files are capped or by how much.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The budget sections that cap a file by raw size, one `maxKB` per file. */
export const CAP_SECTIONS = ['styles', 'icons'];

/** The caps in effect, with what each file measures now: [{ label, file, maxKB, measuredKB }]. */
export function fileCaps(budget, root) {
  const caps = [];
  if (budget?.types && typeof budget.types.maxKB === 'number') {
    caps.push({ label: 'index.d.ts', file: 'index.d.ts', maxKB: budget.types.maxKB });
  }
  for (const section of CAP_SECTIONS) {
    for (const [file, rule] of Object.entries(budget?.[section] || {})) {
      if (file.startsWith('$') || !rule || typeof rule.maxKB !== 'number') continue;
      caps.push({ label: file, file, maxKB: rule.maxKB });
    }
  }
  return caps.map((cap) => ({
    ...cap,
    measuredKB: fs.existsSync(path.join(root, cap.file)) ? fs.statSync(path.join(root, cap.file)).size / 1024 : Infinity,
  }));
}

/** One line per file over its cap, empty when every cap holds. */
export function fileCapProblems(budget, root) {
  return fileCaps(budget, root)
    .filter((cap) => cap.measuredKB > cap.maxKB)
    .map((cap) => cap.label + ' is ' + cap.measuredKB.toFixed(1) + ' KB, over its ' + cap.maxKB + ' KB cap');
}
