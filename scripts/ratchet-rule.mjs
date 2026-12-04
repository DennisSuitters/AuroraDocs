/**
 * When a ceiling is worth lowering, and where a ratchet puts it.
 *
 * A surface has one limit: `measured <= ceiling - floor`. The floor is therefore the room the next
 * change gets, and a ratchet sets a ceiling to `measured + floor` so that room survives the ratchet
 * instead of shrinking to nothing. A second, separate growth number was tried and removed: with the
 * ceilings as tight as they are it could never bind, and loosening every ceiling to make it bind
 * would have handed back the headroom the tight ceilings exist to protect.
 *
 * A ceiling is due when a ratchet would lower it by at least `ratchet.minSlackKB`. That makes the
 * check idempotent (running the ratchet twice changes nothing) and keeps a 0.1 KB rounding
 * difference from turning into a weekly pull request. Requiring a percentage of the artifact
 * instead would never be met, because a ratchet leaves exactly one floor.
 *
 * Every section with a ceiling is ratcheted: the published artifacts, the pages, the reference
 * configurations and the documentation sources. They are what a visitor downloads, and a ceiling
 * nobody lowers drifts loose.
 */
const DEFAULT_MIN_SLACK_KB = 0.25;
const DEFAULT_MAX_PER_RUN = 10;

/**
 * Every ceiling in the budget, with the section it lives in.
 *
 *   [{ section: 'artifacts'|'pages'|'configs'|'sources'|'site', name, kind, rule }]
 *
 * Shared by `sizes:ratchet` and `ratchet:check` so the two cannot disagree about what a ceiling is.
 */
export function budgetCeilings(budget) {
  const out = [];
  for (const [section, entries] of [['artifacts', budget.artifacts], ['pages', budget.pages], ['configs', budget.configs], ['sources', budget.sources], ['site', budget.site?.pages]]) {
    for (const [name, rule] of Object.entries(entries || {})) {
      for (const [kind, metric] of Object.entries(rule)) {
        if (metric && typeof metric === 'object' && metric.ceiling !== undefined) out.push({ section, name, kind, rule: metric });
      }
    }
  }
  return out;
}

/** The measured bytes for one ceiling, from a snapshot of the same shape `size-report` builds. */
export function measuredBytes({ section, name, kind }, { sizes, pages, configs, sources, site }) {
  if (section === 'artifacts') return sizes?.[name]?.[kind];
  if (section === 'pages') return pages?.[name]?.[kind];
  if (section === 'sources') return sources?.[name]?.[kind];
  if (section === 'site') return site?.[name]?.[kind];
  return configs?.[name]?.[kind];
}

/** A label for messages: the configuration name reads better than the bare key. */
export function ceilingLabel({ section, name, kind }) {
  const prefix = section === 'configs' ? 'config: ' : section === 'sources' ? 'source: ' : '';
  return prefix + name + ' ' + kind;
}

/** Where a ratchet would put this ceiling, in KB: measured + floor, rounded up to 0.1 KB. */
export function ratchetTargetKB({ measuredKB, floor = 0 }) {
  // Round before the ceiling: 42.7 + 0.2 is 42.900000000000006 in floating point, which would round
  // up to 43.0 and hide a real 0.1 KB ratchet.
  const target = Number((measuredKB + floor).toFixed(3));
  return Math.ceil(target * 10) / 10;
}

/** The smallest drop, in KB, worth a ratchet. */
export function ratchetSlackKB(budget) {
  const configured = budget?.ratchet?.minSlackKB;
  return typeof configured === 'number' ? configured : DEFAULT_MIN_SLACK_KB;
}

/** How many ceilings one run may lower, so its pull request stays reviewable. */
export function ratchetMaxPerRun(budget) {
  const configured = budget?.ratchet?.maxPerRun;
  return Number.isInteger(configured) && configured > 0 ? configured : DEFAULT_MAX_PER_RUN;
}

/** What a ratchet would do to one ceiling, and whether that is worth doing. */
export function ratchetState(budget, { ceiling, floor = 0, measuredKB }) {
  const next = ratchetTargetKB({ measuredKB, floor });
  const drop = Number((ceiling - next).toFixed(2));
  const slack = ratchetSlackKB(budget);
  return { next, drop, slack, due: drop > 0 && drop >= slack };
}

/**
 * The ceilings to lower now: the ones with the most slack first, capped at `max`. The rest are
 * still due and are reported, so a wide drift is worked off over a few weekly runs instead of one
 * unreviewable pull request that moves thirty numbers.
 */
export function ratchetPlan(rows, max) {
  const due = rows.filter((row) => row.due)
    .sort((a, b) => b.drop - a.drop || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind));
  return { now: due.slice(0, max), later: due.slice(max) };
}
