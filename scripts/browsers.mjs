#!/usr/bin/env node
/**
 * Which browsers the suite runs for this event.
 *
 * Firefox and WebKit each run one check, and pay a full checkout, install and `npm ci` for it. That
 * is worth it on the mainline and on a change that touches browser behaviour, and not on every
 * pull request. The rule used to be an `if` in the workflow, where it had never been executed and
 * could only be reasoned about; here it is a function with a test for each event it can see.
 *
 *   push to the default branch   all three
 *   push to any other branch     chromium
 *   push of a tag                chromium
 *   pull request                 chromium, plus all three when it carries the `cross-browser` label
 *   workflow_dispatch            all three: a manual run is a deliberate request
 *
 * Anything else is a mistake in the workflow rather than a policy question: the script exits 2 and
 * says which combination it could not place, so a renamed event or label shows up as a failed step
 * instead of silently running less than intended.
 *
 * The workflow calls it with the event as environment variables and appends `browsers=[...]` to
 * `$GITHUB_OUTPUT`, which `strategy.matrix` reads with `fromJSON`.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ALL = Object.freeze(['chromium', 'firefox', 'webkit']);
const CHROMIUM = Object.freeze(['chromium']);

export function browsersFor({ event, ref = '', defaultBranch = '', labels = [] } = {}) {
  if (!Array.isArray(labels)) throw new Error('labels must be a list, not ' + JSON.stringify(labels));
  const wantsAll = labels.some((label) => String(label).trim().toLowerCase() === 'cross-browser');
  switch (event) {
    case 'push':
      if (!defaultBranch) throw new Error('a push needs the default branch name (DEFAULT_BRANCH)');
      if (!ref) throw new Error('a push needs a ref (REF)');
      if (ref === 'refs/heads/' + defaultBranch) return ALL;
      if (ref.startsWith('refs/heads/') || ref.startsWith('refs/tags/')) return CHROMIUM;
      throw new Error('unexpected ref ' + JSON.stringify(ref)
        + '; expected refs/heads/<branch> or refs/tags/<tag>');
    case 'pull_request':
      // A label can be added after the run starts; that run keeps the matrix it began with.
      return wantsAll ? ALL : CHROMIUM;
    case 'workflow_dispatch':
      return ALL;
    default:
      throw new Error('unexpected event ' + JSON.stringify(event)
        + '; this workflow runs on push, pull_request and workflow_dispatch');
  }
}

// Imported by test/browsers.mjs; only the command line reads the environment and prints.
const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const { EVENT_NAME, REF, DEFAULT_BRANCH } = process.env;
  let labels = [];
  try {
    // `toJSON(null)` from a push is the string "null"; anything else must parse to a list.
    const raw = process.env.LABELS;
    if (raw && raw !== 'null') {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error('LABELS is not a JSON list: ' + raw);
      }
      if (!Array.isArray(parsed)) throw new Error('LABELS is not a JSON list: ' + raw);
      labels = parsed;
    }
  } catch (error) {
    console.error('browsers: ' + error.message);
    process.exit(2);
  }
  try {
    console.log('browsers=' + JSON.stringify(browsersFor({
      event: EVENT_NAME, ref: REF, defaultBranch: DEFAULT_BRANCH, labels,
    })));
  } catch (error) {
    console.error('browsers: ' + error.message);
    process.exit(2);
  }
}
