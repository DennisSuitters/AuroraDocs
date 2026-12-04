/**
 * How far above the measurement a ceiling may be raised.
 *
 * A ceiling used to be any number a maintainer typed, and the page budget was raised four times in
 * a row because each raise was checked only against the previous ceiling. The guard is the missing
 * comparison: a ceiling is a limit, so it may sit at most one floor plus `guardKB` above what the
 * tree measures now. `--force` exists for a surface that is deliberately being given room, and it
 * says so in the budget history.
 */
import { ratchetTargetKB } from './ratchet-rule.mjs';

/** How much room above the floor a raise may reserve. */
const GUARD_KB = 1;

/** The highest ceiling a raise may set, in KB. */
export function raiseRoomKB({ measuredKB, floor = 0 }) {
  return Number((measuredKB + floor + GUARD_KB).toFixed(1));
}

/**
 * Raises recorded from this date must explain themselves in a phrase.
 *
 * The other half of the check is that the reason appears in CHANGELOG.md, and `"the"` appears in
 * every changelog: a raise whose text a shell dropped used to pass both the record and the review.
 * Earlier entries keep the wording they were recorded with; rewriting old history to satisfy a new
 * rule would make the history say something nobody decided.
 */
export const REASON_RULE_DATE = '2026-12-04';
const MIN_REASON_WORDS = 4;

/** Why a raise reason is refused, or null. */
export function reasonProblem({ date, reason, ruleDate = REASON_RULE_DATE }) {
  if (!reason || !String(reason).trim()) {
    return 'a raise needs a reason; it is recorded in the budget history and CHANGELOG.md';
  }
  if (String(date) < ruleDate) return null;
  const words = String(reason).trim().split(/\s+/).length;
  if (words < MIN_REASON_WORDS) {
    return 'the reason "' + reason + '" is ' + words + ' word' + (words === 1 ? '' : 's')
      + '; a raise needs at least ' + MIN_REASON_WORDS + ' words';
  }
  return null;
}

/** Why a raise is refused, or null when it is allowed. */
export function raiseProblem({ ceiling, measuredKB, floor = 0, force = false }) {
  if (!Number.isFinite(ceiling) || ceiling <= 0) return 'the new ceiling must be a positive number';
  if (force) return null;
  const roomKB = raiseRoomKB({ measuredKB, floor });
  if (ceiling > roomKB) {
    return ceiling + ' KB is more than its floor and ' + GUARD_KB + ' KB above the measured '
      + measuredKB.toFixed(1) + ' KB (at most ' + roomKB + ' KB); a ceiling is a limit, not storage for'
      + ' future prose. Use --force and a reason if the room is deliberate.';
  }
  return null;
}

/** Why a manual lowering is refused, or null. A ceiling may not be lowered below what it measures. */
export function lowerProblem({ ceiling, current, measuredKB }) {
  if (!Number.isFinite(ceiling) || ceiling <= 0) return 'the new ceiling must be a positive number';
  if (ceiling >= current) return 'the new ceiling must be below the current ' + current + ' KB';
  if (ceiling < measuredKB) {
    return 'the new ceiling ' + ceiling + ' KB is below the measured ' + measuredKB.toFixed(1)
      + ' KB; a ceiling under the current size fails immediately';
  }
  return null;
}

/**
 * A floor repair: the measurement sits inside the floor but not past the ceiling. Nothing grew, so
 * this is compressor or rounding noise — restoring `measured + floor` keeps the invariant without
 * recording a raise nobody decided.
 */
export function relaxState({ ceiling, floor, measuredKB }) {
  const inside = measuredKB > ceiling - floor && measuredKB <= ceiling;
  return { due: inside, next: inside ? ratchetTargetKB({ measuredKB, floor }) : ceiling };
}
