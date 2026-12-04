// The changelog splitter decides what one release's page contains, so its boundaries are checked
// against a fixture: the preamble, each `##` heading, a `##` inside a fenced block (which must not
// split), and the real file's slugs and versions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { splitReleases } from '../scripts/changelog-pages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};

const FIXTURE = [
  '# Changelog',
  '',
  'What changed, newest first.',
  '',
  '## 1.2.0 (2025-03-01)',
  '',
  '### Added',
  '- A feature.',
  '',
  '```md',
  '## not a release',
  '```',
  '',
  '## 1.1.0 (2025-02-01)',
  '',
  '- A fix.',
  '',
  '## 1.0.0 (2025-01-01)',
  '',
  '- First release.',
  '',
].join('\n');

const split = splitReleases(FIXTURE);
check('the preamble is kept separately', /What changed/.test(split.preamble) && !/## 1\.2\.0/.test(split.preamble));
check('every release heading is a boundary', split.releases.length === 3, String(split.releases.length));
check('releases keep their titles', split.releases.map((r) => r.title).join(' | ') ===
  '1.2.0 (2025-03-01) | 1.1.0 (2025-02-01) | 1.0.0 (2025-01-01)');
check('versions are read from the headings', split.releases.map((r) => r.version).join(',') === '1.2.0,1.1.0,1.0.0');
check('slugs are the versions', split.releases.map((r) => r.slug).join(',') === '1.2.0,1.1.0,1.0.0');
check('a heading inside a fence does not split', split.releases[0].markdown.includes('## not a release'));
check('a release ends where the next begins', !split.releases[0].markdown.includes('## 1.1.0'));
check('a release keeps its own body', /A fix/.test(split.releases[1].markdown) && !/A feature/.test(split.releases[1].markdown));

const REAL = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const real = splitReleases(REAL);
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
check('the real changelog has at least one release', real.releases.length >= 1, String(real.releases.length));
check('the newest release is the package version', real.releases[0].version === pkg.version,
  real.releases[0].version + ' vs ' + pkg.version);
check('release slugs are unique', new Set(real.releases.map((r) => r.slug)).size === real.releases.length);
check('every release carries its heading', real.releases.every((r) => /^##\s/.test(r.markdown.trim())));
check('the preamble does not repeat a release', real.releases.every((r) => !split.preamble.includes(r.title)));
check('nothing is lost between the preamble and the releases',
  real.preamble.trim().split('\n').length + real.releases.reduce((n, r) => n + r.markdown.trim().split('\n').length, 0)
    >= REAL.trim().split('\n').length - real.releases.length * 2,
  'source lines ' + REAL.trim().split('\n').length);

console.log('\n' + ok + '/' + total + ' changelog-pages checks pass');
process.exit(ok === total ? 0 : 1);
