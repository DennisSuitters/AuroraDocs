/* Node-only check for scripts/media-usage.mjs: used, unused and missing media files. */
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SCRIPT = new URL('../scripts/media-usage.mjs', import.meta.url).pathname;
let ok = true;
function note(name, pass, extra = '') {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : ''));
}

const dir = await mkdtemp(path.join(tmpdir(), 'ad-media-usage-'));
const site = path.join(dir, 'site');
await mkdir(path.join(site, 'sub'), { recursive: true });
await writeFile(path.join(site, 'a.html'), [
  '<p><a href="/media/guide.pdf">Guide</a></p>',
  '<p><img src="media/logo.png" alt="Logo"></p>',
  '<p><img src="media/missing.pdf" alt="Gone"></p>',
  '<p><a href="/about/">Not a media link</a></p>'
].join('\n'));
await writeFile(path.join(site, 'sub', 'b.html'), [
  '<video src="tone.wav" poster="poster.jpg" controls></video>',
  '<div style="background:url(\'media/logo.png\')"></div>'
].join('\n'));
const media = path.join(dir, 'media.json');
await writeFile(media, JSON.stringify({
  items: [
    { id: 'guide', name: 'Guide', src: 'guide.pdf', kind: 'pdf' },
    { id: 'logo', name: 'Logo', src: 'logo.png', kind: 'image' },
    { id: 'tone', name: 'Tone', src: 'tone.wav', kind: 'audio' },
    { id: 'spare', name: 'Spare', src: 'spare.webp', kind: 'image' }
  ]
}));

const reportFile = path.join(dir, 'report.json');
let result;
try {
  result = await run(process.execPath, [SCRIPT, '--root', site, '--media', media, '--json', reportFile]);
} catch (err) {
  note('the script exits 0 when nothing is missing', false, String(err.stderr || err.message));
}
if (result) {
  note('the script exits 0 when nothing is missing', true);
  note('it prints one summary line', /used/.test(result.stdout) && /missing/.test(result.stdout),
    JSON.stringify(result.stdout.trim()));
}

const report = JSON.parse(await readFile(reportFile, 'utf8'));
const srcs = (rows) => rows.map((row) => row.src);
note('used files keep their index src and pages', srcs(report.used).join('|') === 'guide.pdf|logo.png|tone.wav',
  JSON.stringify(report.used));
const logo = report.used.find((row) => row.src === 'logo.png') || { pages: [] };
note('a prefixed src still matches the index', logo.pages.join('|') === 'a.html|sub/b.html', logo.pages.join('|'));
note('an unused file is reported once', report.unused.length === 1 && report.unused[0] === 'spare.webp',
  JSON.stringify(report.unused));
note('missing files keep the page that references them',
  report.missing.length === 2 && srcs(report.missing).join('|') === 'media/missing.pdf|poster.jpg',
  JSON.stringify(report.missing));
note('the missing file names its page', report.missing[0].pages.join('|') === 'a.html',
  JSON.stringify(report.missing[0]));
note('ordinary page links are ignored', !srcs(report.used).includes('about'), JSON.stringify(report.used));

let failed = false;
try {
  await run(process.execPath, [SCRIPT, '--root', site, '--media', media, '--fail-on-missing']);
} catch (err) {
  failed = err.code === 1;
}
note('--fail-on-missing exits 1 when a file is absent', failed);

let clean = false;
const cleanSite = path.join(dir, 'clean');
await mkdir(cleanSite, { recursive: true });
await writeFile(path.join(cleanSite, 'page.html'), '<img src="logo.png" alt="Logo">');
const only = path.join(dir, 'only.json');
await writeFile(only, JSON.stringify({ items: [{ id: 'logo', name: 'Logo', src: 'logo.png', kind: 'image' }] }));
try {
  await run(process.execPath, [SCRIPT, '--root', cleanSite, '--media', only, '--fail-on-missing']);
  clean = true;
} catch (err) {
  clean = false;
}
note('--fail-on-missing exits 0 when every file exists', clean);

await rm(dir, { recursive: true, force: true });
console.log(ok ? 'PASS media usage' : 'FAIL media usage');
process.exit(ok ? 0 : 1);
