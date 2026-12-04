// The raise guard is the only thing between a budget decision and a hand-edited number, so it is
// tested at its edges: the room, one tenth over it, and the `--force` escape.
import { lowerProblem, raiseProblem, raiseRoomKB, reasonProblem, relaxState } from '../scripts/raise-rule.mjs';

let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + detail : ''));
};

check('the allowed raise is the measured size plus the floor and 1 KB',
  raiseRoomKB({ measuredKB: 45.8, floor: 1.5 }) === 48.3, String(raiseRoomKB({ measuredKB: 45.8, floor: 1.5 })));
check('the floor is included in the room', raiseRoomKB({ measuredKB: 10, floor: 2 }) === 13,
  String(raiseRoomKB({ measuredKB: 10, floor: 2 })));

check('a raise at the allowed room is accepted', raiseProblem({ ceiling: 48.3, measuredKB: 45.8, floor: 1.5 }) === null,
  String(raiseProblem({ ceiling: 48.3, measuredKB: 45.8, floor: 1.5 })));
check('a raise above the allowed room is refused',
  /more than its floor and 1 KB above the measured 45.8 KB/.test(raiseProblem({ ceiling: 49, measuredKB: 45.8, floor: 1.5 }) || ''));
check('--force allows deliberately reserved room',
  raiseProblem({ ceiling: 70, measuredKB: 45.8, floor: 1.5, force: true }) === null);
check('a non-positive ceiling is refused even with --force',
  raiseProblem({ ceiling: 0, measuredKB: 45.8, floor: 1.5, force: true }) !== null);
check('a NaN ceiling is refused',
  raiseProblem({ ceiling: Number.NaN, measuredKB: 45.8, floor: 1.5 }) !== null);

// A reason has to say what the room is for. The CHANGELOG half of the check passes for "the",
// because every changelog contains it, so the word rule is the half that can fail on a truncation.
check('a one-word reason is refused from the rule date',
  /at least 4 words/.test(reasonProblem({ date: '2026-12-04', reason: 'the' }) || ''));
check('a reason written before the rule keeps its wording',
  reasonProblem({ date: '2026-12-03', reason: 'the' }) === null);
check('a four-word reason is accepted',
  reasonProblem({ date: '2026-12-04', reason: 'the Files page split' }) === null);
check('an empty reason is refused',
  /needs a reason/.test(reasonProblem({ date: '2026-12-04', reason: '   ' }) || ''));
check('a missing reason is refused', /needs a reason/.test(reasonProblem({ date: '2026-12-04' }) || ''));

check('a lowering must go down', lowerProblem({ ceiling: 62, current: 62, measuredKB: 60.3 }) !== null);
check('a lowering above the measurement is allowed', lowerProblem({ ceiling: 61, current: 62, measuredKB: 60.3 }) === null);
check('a lowering below the measurement is refused',
  /below the measured 60.3 KB/.test(lowerProblem({ ceiling: 59, current: 62, measuredKB: 60.3 }) || ''));

const repair = relaxState({ ceiling: 62, floor: 1.5, measuredKB: 60.6 });
check('a measurement inside the floor is a floor repair that restores the whole floor',
  repair.due === true && repair.next === 62.1, JSON.stringify(repair));
check('a measurement below the floor needs nothing', relaxState({ ceiling: 62, floor: 1.5, measuredKB: 60.2 }).due === false);
check('a measurement past the ceiling is growth, not a floor repair',
  relaxState({ ceiling: 62, floor: 1.5, measuredKB: 63 }).due === false);

console.log(ok + '/' + total + ' raise rule checks pass');
process.exit(ok === total ? 0 : 1);
