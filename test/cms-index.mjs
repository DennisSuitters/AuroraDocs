/* Node-only check for scripts/cms-index.mjs: pages from HTML and sidecars, and a media index. */
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const SCRIPT = new URL('../scripts/cms-index.mjs', import.meta.url).pathname;
const USAGE = new URL('../scripts/media-usage.mjs', import.meta.url).pathname;
let ok = true;
function note(name, pass, extra = '') {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  ' + extra : ''));
}

const dir = await mkdtemp(path.join(tmpdir(), 'ad-cms-index-'));
const pages = path.join(dir, 'pages');
const media = path.join(dir, 'media');
await mkdir(path.join(pages, 'nested'), { recursive: true });
await mkdir(media, { recursive: true });

await writeFile(path.join(pages, 'about-the-team.html'),
  '<!doctype html><html><head><title>About the team</title></head><body><h1>Our team</h1><p>Who we are.</p></body></html>');
await writeFile(path.join(pages, 'guide.html'),
  '<!doctype html><html><head><title>Ignored title</title></head><body><p>Ignored paragraph.</p></body></html>');
await writeFile(path.join(pages, 'guide.json'), JSON.stringify({
  slug: 'docs-guide', title: 'Guide', excerpt: 'How to use it.', status: 'published',
  lang: 'en', updatedAt: '2026-12-01T10:00:00Z'
}));
await writeFile(path.join(pages, 'Bad Page.html'), '<p>x</p>');
await writeFile(path.join(pages, 'guide-copy.html'), '<p>Copy</p>');
await writeFile(path.join(pages, 'guide-copy.json'), JSON.stringify({ id: 'about-the-team' }));
await writeFile(path.join(pages, 'nested', 'deep.html'), '<h1>Deep page</h1>');
await writeFile(path.join(pages, 'meta.html'),
  '<!doctype html><html><head><title>Meta page</title>'
  + '<meta name="description" content="From the meta tag."></head>'
  + '<body><p>From the paragraph.</p></body></html>');

await writeFile(path.join(media, 'guide.pdf'), 'PDF');
await writeFile(path.join(media, 'Site Logo.png'), 'PNG!');
await writeFile(path.join(media, 'Notiz #1 Über.pdf'), 'PDF2');
await writeFile(path.join(media, 'tone.wav'), 'WAV');
await writeFile(path.join(media, 'notes.txt'), 'ignored');

const out = path.join(dir, 'index.json');
const mediaOut = path.join(dir, 'media.json');
let result;
try {
  result = await run(process.execPath, [SCRIPT, '--root', pages, '--out', out,
    '--base', '/de/', '--media', media, '--media-out', mediaOut]);
} catch (err) {
  note('the script exits 0 on good input', false, String(err.stderr || err.message));
}
if (result) {
  note('the script exits 0 on good input', true);
  note('one summary line per output', /page/.test(result.stdout) && /media item/.test(result.stdout),
    JSON.stringify(result.stdout.trim()));
  note('bad pages are warned about, not fatal', /warn:/.test(result.stderr)
    && /Bad Page/.test(result.stderr) && /duplicate/.test(result.stderr), JSON.stringify(result.stderr.trim()));
}

const data = JSON.parse(await readFile(out, 'utf8'));
const rows = data.pages || [];
const about = rows.find((row) => row.id === 'about-the-team') || {};
const guide = rows.find((row) => row.id === 'guide') || {};
note('every valid page is listed once', rows.length === 4, 'rows=' + rows.length);
note('pages are sorted by title', rows.map((row) => row.title).join('|')
  === 'About the team|Deep page|Guide|Meta page', rows.map((row) => row.title).join('|'));
note('a page without a sidecar gets safe defaults',
  about.slug === 'about-the-team' && about.status === 'draft' && about.lang === ''
  && about.title === 'About the team' && about.excerpt === 'Who we are.', JSON.stringify(about));
note('the base path joins each slug with one slash',
  about.url === '/de/about-the-team' && guide.url === '/de/docs-guide', about.url + ' ' + guide.url);
note('page rows also carry the keys the page-index plugins read',
  about.path === about.url && about.summary === about.excerpt, JSON.stringify({ path: about.path, summary: about.summary }));
note('a page without a sidecar date has no lastmod', about.updatedAt === '' && !('lastmod' in about),
  JSON.stringify({ updatedAt: about.updatedAt, lastmod: about.lastmod }));
note('a meta description wins over the first paragraph',
  rows.find((row) => row.id === 'meta')?.excerpt === 'From the meta tag.',
  JSON.stringify(rows.find((row) => row.id === 'meta')));
note('a sidecar wins over the HTML and keeps its status and date',
  guide.title === 'Guide' && guide.excerpt === 'How to use it.' && guide.status === 'published'
  && guide.lang === 'en' && guide.lastmod === '2026-12-01', JSON.stringify(guide));
note('the title falls back to the first heading', rows.find((row) => row.id === 'deep')?.title === 'Deep page',
  JSON.stringify(rows.find((row) => row.id === 'deep')));

const mediaData = JSON.parse(await readFile(mediaOut, 'utf8'));
const items = mediaData.items || [];
const pdf = items.find((item) => item.src === 'media/guide.pdf') || {};
const png = items.find((item) => item.src === 'media/Site%20Logo.png') || {};
const wav = items.find((item) => item.src === 'media/tone.wav') || {};
const odd = items.find((item) => item.name === 'Notiz #1 Über') || {};
note('media keeps only known file types', items.length === 4, items.map((item) => item.src).join('|'));
note('a space, # and umlaut in a file name are URL-encoded per segment',
  odd.src === 'media/Notiz%20%231%20%C3%9Cber.pdf', String(odd.src));
note('an encoded src decodes back to the relative path',
  items.every((item) => decodeURIComponent(item.src) === item.src.replace(/%20/g, ' ').replace(/%23/g, '#')
    .replace(/%C3%9C/g, 'Ü')) && decodeURIComponent(odd.src) === 'media/Notiz #1 Über.pdf',
  String(odd.src));
note('media src is relative to the index file, not the media folder',
  items.every((item) => item.src.startsWith('media/')), items.map((item) => item.src).join('|'));
note('media kinds match the media-files index', pdf.kind === 'pdf' && png.kind === 'image' && wav.kind === 'audio',
  items.map((item) => item.kind).join('|'));
note('media rows carry a name, label and byte size', pdf.name === 'guide' && pdf.label === 'PDF'
  && png.label === 'Image' && png.size === 4 && wav.name === 'tone', JSON.stringify(png));
note('media is sorted by title', items.map((item) => item.title).join('|') === 'Notiz #1 Über|Site Logo|guide|tone',
  items.map((item) => item.title).join('|'));
note('a file name becomes a safe media id', png.id === 'site-logo', png.id);

// The encoded src is what a page writes, so the media index must match it back.
await writeFile(path.join(pages, 'round-trip.html'),
  '<img src="media/Notiz%20%231%20%C3%9Cber.pdf" alt="Odd">'
  + '<img src="media/Site%20Logo.png" alt="Logo">');
const usageFile = path.join(dir, 'usage.json');
await run(process.execPath, [USAGE, '--root', pages, '--media', mediaOut, '--json', usageFile]);
const usage = JSON.parse(await readFile(usageFile, 'utf8'));
note('the encoded media index still matches the pages that use it',
  usage.missing.length === 0 && usage.used.length === 2, JSON.stringify(usage));

let missingArg = false;
try {
  await run(process.execPath, [SCRIPT, '--out', out]);
} catch (err) {
  missingArg = err.code === 1 && /--root is required/.test(err.stderr);
}
note('missing arguments exit 1 with a message', missingArg);

let badBase = false;
try {
  await run(process.execPath, [SCRIPT, '--root', pages, '--out', out,
    '--media', media, '--media-out', path.join(dir, 'elsewhere', 'media.json')]);
} catch (err) {
  badBase = err.code === 1 && /media-out/.test(err.stderr || '');
}
note('a media index outside the media folder is refused', badBase);

await rm(dir, { recursive: true, force: true });
console.log(ok ? 'PASS cms index' : 'FAIL cms index');
process.exit(ok ? 0 : 1);
