/**
 * Every ceiling and cap raise in the budget, with no metric left out.
 *
 * The generated size page used to list only gzip, brotli and cap raises, so a raw, brotli9, wire
 * or page htmlKB raise stayed in `size-budget.json` unseen. This module collects every raise from
 * every history and gives the generated page a compact view: one row per file and metric, with
 * every raise as `date from→to`. Reasons stay in `size-budget.json`, which the page links.
 */
import { CAP_SECTIONS } from './file-caps.mjs';

/**
 * Every raise as `{ file, kind, from, to, date, reason }`, in budget order.
 * `from` and `to` are the recorded values in KB.
 */
export function collectRaises(budget) {
  const raises = [];
  const pushMetric = (file, kind, rule) => {
    const history = Array.isArray(rule?.history) ? rule.history : [];
    for (let i = 1; i < history.length; i++) {
      const previous = history[i - 1];
      const current = history[i];
      if (typeof current.ceiling === 'number' && typeof previous.ceiling === 'number'
        && current.ceiling > previous.ceiling) {
        raises.push({ file, kind, from: previous.ceiling, to: current.ceiling, date: current.date, reason: current.reason });
      }
      if (typeof current.maxKB === 'number' && typeof previous.maxKB === 'number'
        && current.maxKB > previous.maxKB) {
        raises.push({ file, kind, from: previous.maxKB, to: current.maxKB, date: current.date, reason: current.reason });
      }
    }
  };

  for (const section of ['artifacts', 'pages', 'configs', 'sources']) {
    for (const [file, rule] of Object.entries(budget[section] || {})) {
      for (const kind of Object.keys(rule)) {
        pushMetric(file, kind, rule[kind]);
      }
    }
  }
  for (const [file, rule] of Object.entries(budget.site?.pages || {})) {
    for (const kind of Object.keys(rule)) pushMetric(file, kind, rule[kind]);
  }
  if (typeof budget.types?.maxKB === 'number') pushMetric('index.d.ts', 'maxKB', budget.types);
  for (const section of CAP_SECTIONS) {
    for (const [file, rule] of Object.entries(budget[section] || {})) {
      if (file.startsWith('$')) continue;
      pushMetric(file, 'maxKB', rule);
    }
  }
  return raises;
}

/**
 * Rows for the generated raise table: `[File, Metric, Raises]`. One row per file and metric; every
 * raise is listed as `date from→to` (KB). The order follows the budget, so it is stable.
 */
export function raiseRows(budget) {
  const groups = new Map();
  for (const raise of collectRaises(budget)) {
    const key = [raise.file, raise.kind].join('\u0000');
    if (!groups.has(key)) groups.set(key, { file: raise.file, kind: raise.kind, raises: [] });
    groups.get(key).raises.push(raise.date + ' ' + raise.from + '→' + raise.to);
  }
  return [...groups.values()]
    .map((row) => ['`' + row.file + '`', row.kind, row.raises.join(', ')]);
}
