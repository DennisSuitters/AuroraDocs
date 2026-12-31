// CMS metadata validation and output encoding: Node/PHP parity and hostile input checks.
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as meta from '../scripts/cms-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PHP_HELPER = path.join(ROOT, 'examples/cms/cms-meta.php');
let passed = 0, total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) passed++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || detail === undefined ? '' : '  ' + String(detail).slice(0, 400)));
};

function runPhp(fn, args) {
  const code = 'require getenv("CMS_HELPER"); $fn = getenv("CMS_FN"); '
    + '$args = json_decode(stream_get_contents(STDIN), true); '
    + 'echo json_encode($fn(...$args), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);';
  const out = execFileSync('php', ['-r', code], {
    input: JSON.stringify(args),
    encoding: 'utf8',
    env: { ...process.env, CMS_HELPER: PHP_HELPER, CMS_FN: fn }
  });
  return JSON.parse(out);
}

function parity(name, nodeFn, phpFn, cases) {
  for (const [label, args] of cases) {
    let nodeResult;
    let threw = '';
    try { nodeResult = nodeFn(...args); } catch (e) { threw = e.message; }
    if (threw) {
      let phpThrew = false;
      try { runPhp(phpFn, args); } catch (e) { phpThrew = true; }
      check(name + ' rejects ' + label + ' on both sides', phpThrew, 'Node threw: ' + threw);
      continue;
    }
    const expected = JSON.parse(JSON.stringify(nodeResult));
    let actual;
    try { actual = runPhp(phpFn, args); } catch (e) {
      check(name + ' matches PHP for ' + label, false, (e.stderr || e.message || String(e)).slice(0, 300));
      continue;
    }
    let same = true, detail = '';
    try { assert.deepStrictEqual(actual, expected); } catch (e) {
      same = false;
      detail = 'node=' + JSON.stringify(expected) + ' php=' + JSON.stringify(actual);
    }
    check(name + ' matches PHP for ' + label, same, detail);
  }
}

parity('slug', meta.validateSlug, 'aurora_cms_validate_slug', [
  ['normalised words', ['Hello_World', {}]],
  ['trimmed mixed case', ['  Mixed   Case  ', {}]],
  ['existing slug', ['about-the-team', {}]],
  ['traversal', ['../secret', {}]],
  ['dot', ['.', {}]],
  ['double dot inside', ['a..b', {}]],
  ['empty allowed', ['', {}]],
  ['empty required', ['', { allowEmpty: false }]],
  ['too long', ['a'.repeat(201), {}]],
  ['non-ascii', ['Café', {}]],
  ['zero width', ['x\u200by', {}]],
  ['control', ['hello\u0000world', {}]],
  ['not a string', [123, {}]]
]);

parity('text', meta.validateText, 'aurora_cms_validate_text', [
  ['collapsed title', ['  Hello   world  ', { label: 'title', max: 200 }]],
  ['empty excerpt', ['', { max: 500 }]],
  ['empty required title', ['', { label: 'title', min: 1 }]],
  ['too long', ['a'.repeat(501), {}]],
  ['bidi character', ['a\u202eb', {}]],
  ['control character', ['a\nb', {}]],
  ['markup stays text', ['<script>alert(1)</script>', {}]],
  ['not a string', [null, {}]]
]);

parity('URL', meta.validateUrl, 'aurora_cms_validate_url', [
  ['https URL', ['https://example.com/a?b=1&c=2', {}]],
  ['relative path', ['/relative/path', {}]],
  ['email link', ['mailto:a@example.com', {}]],
  ['tel link', ['tel:+1234', {}]],
  ['fragment', ['#section', {}]],
  ['javascript URL', ['javascript:alert(1)', {}]],
  ['data URL', ['data:image/png;base64,AA', {}]],
  ['vbscript URL', ['vbscript:x', {}]],
  ['space inside', ['https://exa mple.com', {}]],
  ['backslash', ['https://example.com\\evil', {}]],
  ['quote', ['https://example.com/"><script>', {}]],
  ['empty allowed', ['', {}]],
  ['empty required', ['', { allowEmpty: false, label: 'canonical' }]],
  ['absolute URL', ['http://example.com/a', { absolute: true }]],
  ['absolute credentials', ['https://user:pass@example.com/x', { absolute: true }]],
  ['absolute ftp', ['ftp://example.com/x', { absolute: true }]],
  ['absolute missing host', ['https://', { absolute: true }]],
  ['trailing newline', ['https://example.com/a\n', {}]],
  ['not a string', [42, {}]]
]);

parity('site path', meta.validateSitePath, 'aurora_cms_validate_site_path', [
  ['rooted path', ['/de/ueber-uns/', {}]],
  ['absolute URL', ['https://example.com/x', {}]],
  ['empty', ['', {}]],
  ['protocol relative', ['//evil.example/x', {}]],
  ['root traversal', ['/../secret', {}]],
  ['inner traversal', ['/a/../b', {}]],
  ['encoded traversal', ['/%2e%2e/x', {}]],
  ['relative path', ['relative/x', {}]],
  ['query stays', ['/ok?x=1&y=2', {}]],
  ['quote', ['/ok"><script>', {}]],
  ['backslash', ['/a\\b', {}]],
  ['control', ['/ok\u0000', {}]],
  ['not a string', [null, {}]]
]);

parity('tags', meta.validateTags, 'aurora_cms_validate_tags', [
  ['trim and deduplicate', [['  News  ', 'news', 'Guide'], {}]],
  ['unicode', [['Über uns', 'C++', 'R&D'], {}]],
  ['empty list', [[], {}]],
  ['hostile markup', [['<script>alert(1)</script>'], {}]],
  ['quote', [['a"b'], {}]],
  ['slash', [['a/b'], {}]],
  ['empty item', [['   '], {}]],
  ['too long', [['a'.repeat(65)], {}]],
  ['old control', [['a\u0007b'], {}]],
  ['bidi', [['a\u202eb'], {}]],
  ['count cap', [Array.from({ length: 51 }, (_, i) => 'tag' + i), {}]],
  ['non-string item', [[1], {}]],
  ['not an array', ['news', {}]]
]);

parity('terms', meta.validateTerms, 'aurora_cms_validate_terms', [
  ['normal terms', [['Company', 'Guide', 'company'], {}]],
  ['hostile term', [['<b>x</b>'], {}]],
  ['count cap', [Array.from({ length: 501 }, (_, i) => 'term' + i), {}]],
  ['too long', [['x'.repeat(65)], {}]],
  ['not an array', [{ terms: [] }, {}]]
]);

parity('date', meta.validateDate, 'aurora_cms_validate_date', [
  ['date only', ['2026-01-31', {}]],
  ['UTC midnight', ['2026-01-01T00:00:00Z', {}]],
  ['offset to UTC', ['2026-01-01T12:34:56+01:00', {}]],
  ['milliseconds', ['2026-01-01T00:00:00.1Z', {}]],
  ['invalid calendar day', ['2026-02-30', {}]],
  ['missing timezone', ['2026-01-01T00:00:00', {}]],
  ['hour 24', ['2026-01-01T24:00:00Z', {}]],
  ['empty allowed', ['', {}]],
  ['empty required', ['', { allowEmpty: false }]],
  ['trailing newline', ['2026-01-01\n', {}]],
  ['not a string', [20260101, {}]]
]);

parity('id', meta.validateId, 'aurora_cms_validate_id', [
  ['lower-case normalise', ['  Page-1  ', {}]],
  ['underscore allowed', ['team_1', { allowUnderscore: true }]],
  ['underscore refused', ['team_1', {}]],
  ['traversal', ['../x', {}]],
  ['empty refused', ['', {}]],
  ['empty allowed', ['', { allowEmpty: true }]],
  ['too long', ['a'.repeat(65), {}]],
  ['control', ['a\u0000b', {}]],
  ['not a string', [5, {}]]
]);

parity('locale', meta.validateLocale, 'aurora_cms_validate_locale', [
  ['lower-case normalise', ['EN', {}]],
  ['region', ['pt-BR', {}]],
  ['script and region', ['zh-Hant-TW', {}]],
  ['underscore', ['en_US', {}]],
  ['too short', ['x', {}]],
  ['empty', ['', {}]],
  ['control', ['de\u0000', {}]],
  ['not a string', [null, {}]]
]);

parity('status', meta.validateStatus, 'aurora_cms_validate_status', [
  ['draft', ['draft', {}]],
  ['all published', ['published', {}]],
  ['normalise case and space', [' Published ', {}]],
  ['in review', ['in-review', {}]],
  ['scheduled', ['scheduled', {}]],
  ['unknown', ['archived', {}]],
  ['control', ['draft\u0000', {}]],
  ['not a string', [null, {}]]
]);

parity('boolean', meta.validateBoolean, 'aurora_cms_validate_boolean', [
  ['true', [true, {}]],
  ['false', [false, {}]],
  ['one', [1, {}]],
  ['zero', [0, {}]],
  ['word true', ['TRUE', {}]],
  ['word false', [' false ', {}]],
  ['two', [2, {}]],
  ['yes', ['yes', {}]],
  ['empty refused', ['', {}]],
  ['empty allowed', ['', { allowEmpty: true }]]
]);

const fullData = {
  'cms.meta': { slug: 'about-the-team', excerpt: 'Who we are', canonical: 'https://example.com/about', socialImage: 'https://example.com/og.png', tags: ['Company', 'Guide'] },
  'cms.workflow': { status: 'in-review', publishAt: '2026-12-09T10:00:00Z', reviewer: 'Ada', note: '', audit: [{ at: '2026-12-09T09:00:00Z', from: 'draft', to: 'in-review', note: 'ready' }] },
  'cms.slugHistory': { current: 'about-the-team', entries: [{ from: 'team', to: 'about-the-team', at: '2026-12-09T10:00:00Z' }] },
  'cms.translations': { source: 'en', versions: [{ locale: 'de', id: 'team-de', title: 'Über uns', url: '/de/ueber-uns/' }] },
  'cms.relations': [{ id: 'careers', title: 'Careers', path: '/careers/' }],
  'cms.taxonomy': { terms: ['Company', 'Guide'] }
};
const badMeta = JSON.parse(JSON.stringify(fullData));
badMeta['cms.meta'].slug = '../escape';
const badTag = JSON.parse(JSON.stringify(fullData));
badTag['cms.meta'].tags = ['<script>'];
const badUrl = JSON.parse(JSON.stringify(fullData));
badUrl['cms.meta'].canonical = 'javascript:alert(1)';
const badWorkflow = JSON.parse(JSON.stringify(fullData));
badWorkflow['cms.workflow'].status = 'archived';
const badAudit = JSON.parse(JSON.stringify(fullData));
badAudit['cms.workflow'].audit[0].at = 'not a date';
const badHistory = JSON.parse(JSON.stringify(fullData));
badHistory['cms.slugHistory'].entries[0].to = '../x';
const badTranslation = JSON.parse(JSON.stringify(fullData));
badTranslation['cms.translations'].versions[0].locale = 'en_US';
const badRelation = JSON.parse(JSON.stringify(fullData));
badRelation['cms.relations'][0].path = '//evil.example/x';
const badTaxonomy = JSON.parse(JSON.stringify(fullData));
badTaxonomy['cms.taxonomy'].terms = Array.from({ length: 501 }, (_, i) => 'term' + i);
const unsafeKey = JSON.parse('{"__proto__":{"x":1}}');

parity('CMS data', meta.validateCmsData, 'aurora_cms_validate_cms_data', [
  ['full valid data', [fullData, {}]],
  ['partial valid data', [{ 'cms.meta': fullData['cms.meta'] }, {}]],
  ['bad slug', [badMeta, {}]],
  ['bad tag', [badTag, {}]],
  ['bad canonical URL', [badUrl, {}]],
  ['bad workflow status', [badWorkflow, {}]],
  ['bad audit date', [badAudit, {}]],
  ['bad slug history', [badHistory, {}]],
  ['bad translation locale', [badTranslation, {}]],
  ['bad relation path', [badRelation, {}]],
  ['too many taxonomy terms', [badTaxonomy, {}]],
  ['unknown key refused', [{ 'cms.evil': { bad: true } }, {}]],
  ['unknown key allowed', [{ 'cms.evil': { bad: true } }, { allowUnknown: true }]],
  ['unsafe key refused', [unsafeKey, { allowUnknown: true }]],
  ['not an object', ['hello', {}]],
  ['null', [null, {}]]
]);

parity('HTML encoding', meta.encodeHtml, 'aurora_cms_encode_html', [
  ['markup and quotes', ['<script>"\'&</script>', []]],
  ['null', [null, []]],
  ['plain text', ['Hello world', []]]
].map(([name, args]) => [name, [args[0]]]));

parity('attribute encoding', meta.encodeAttr, 'aurora_cms_encode_attr', [
  ['double quote break out', ['" onmouseover="alert(1)']],
  ['single quote', ["' onmouseover='x"]],
  ['ampersand', ['a&b']]
]);

parity('URL encoding', meta.encodeUrl, 'aurora_cms_encode_url', [
  ['safe URL escapes ampersand', ['https://example.com/a?b=1&c=2', {}]],
  ['relative URL', ['/path/x', {}]],
  ['javascript URL becomes empty', ['javascript:alert(1)', {}]],
  ['data URL becomes empty', ['data:text/html,<script>', {}]],
  ['absolute only', ['https://example.com/x', { absolute: true, label: 'canonical' }]],
  ['empty', ['', {}]]
]);

const jsonLd = { '@context': 'https://schema.org', name: 'A & B </script><script>alert(1)</script>', tags: ['x', 'y'] };
const nodeJsonLd = meta.encodeJsonLd(jsonLd);
let phpJsonLd = '';
try { phpJsonLd = runPhp('aurora_cms_encode_json_ld', [jsonLd]); } catch (e) { phpJsonLd = 'ERROR: ' + (e.stderr || e.message); }
check('JSON-LD encoding matches PHP', nodeJsonLd === phpJsonLd, 'node=' + nodeJsonLd + ' php=' + phpJsonLd);
check('JSON-LD encoding removes raw markup characters', !/[<>&\u2028\u2029]/.test(nodeJsonLd), nodeJsonLd);
let parsedJsonLd = null;
try { parsedJsonLd = JSON.parse(nodeJsonLd); } catch (e) { /* reported below */ }
check('JSON-LD encoding stays valid JSON', JSON.stringify(parsedJsonLd) === JSON.stringify(jsonLd), nodeJsonLd);

const headMeta = {
  title: 'About <script>alert(1)</script> & team',
  excerpt: 'We write "safe" metadata & more',
  canonical: 'https://example.com/about?a=1&b=2',
  socialImage: 'https://example.com/og.png',
  tags: ['Company', 'Guide'],
  jsonLd
};
parity('meta head', meta.renderMetaHead, 'aurora_cms_render_meta_head', [
  ['safe fields', [headMeta]],
  ['hostile title and excerpt', [{ title: '<img src=x onerror=alert(1)>', excerpt: '"><script>alert(2)</script>' }]],
  ['unsafe URLs omitted', [{ title: 'Page', canonical: 'javascript:alert(1)', socialImage: 'data:image/png;base64,AA' }]],
  ['bad tags omitted', [{ title: 'Page', tags: ['<script>'] }]],
  ['invalid title omitted', [{ title: 'Bad\u0000title', excerpt: 'ok' }]],
  ['null meta', [null]]
]);

const hostileHead = meta.renderMetaHead(headMeta);
check('meta head escapes markup in title', hostileHead.includes('<title>About &lt;script&gt;alert(1)&lt;/script&gt; &amp; team</title>'), hostileHead);
check('meta head escapes quotes in description', hostileHead.includes('content="We write &quot;safe&quot; metadata &amp; more"'), hostileHead);
check('meta head escapes ampersand in URL', hostileHead.includes('href="https://example.com/about?a=1&amp;b=2"'), hostileHead);
check('meta head has no raw injected script', !/<script>alert/i.test(hostileHead), hostileHead);

const unsafeHead = meta.renderMetaHead({
  title: '<script>alert(1)</script>',
  excerpt: '"><img src=x onerror=alert(2)>',
  tags: ['<script>'],
  jsonLd: { name: '</script><script>alert(3)</script>' }
});
const rawScriptTags = unsafeHead.match(/<script\b[^>]*>/gi) || [];
check('unsafe metadata values cannot create raw tags',
  rawScriptTags.length === 1 && rawScriptTags[0] === '<script type="application/ld+json">'
  && !/<img\b/i.test(unsafeHead) && !/<\/script\s*>\s*<script/i.test(unsafeHead), unsafeHead);
check('unsafe metadata URL is omitted', meta.renderMetaHead({ title: 'Page', canonical: 'javascript:alert(1)', socialImage: 'data:image/png;base64,AA' })
  .includes('javascript:') === false, 'unsafe URL remained');

const badDataChecks = [
  ['bad slug refused', meta.validateCmsData(badMeta, {}).ok === false],
  ['bad tag refused', meta.validateCmsData(badTag, {}).ok === false],
  ['bad URL refused', meta.validateCmsData(badUrl, {}).ok === false],
  ['bad workflow refused', meta.validateCmsData(badWorkflow, {}).ok === false],
  ['bad audit date refused', meta.validateCmsData(badAudit, {}).ok === false],
  ['bad history refused', meta.validateCmsData(badHistory, {}).ok === false],
  ['bad translation refused', meta.validateCmsData(badTranslation, {}).ok === false],
  ['bad relation refused', meta.validateCmsData(badRelation, {}).ok === false],
  ['bad taxonomy refused', meta.validateCmsData(badTaxonomy, {}).ok === false],
  ['unknown key refused', meta.validateCmsData({ 'cms.evil': 1 }, {}).ok === false],
  ['unsafe key refused', meta.validateCmsData(unsafeKey, { allowUnknown: true }).ok === false],
  ['full data accepted', meta.validateCmsData(fullData, {}).ok === true]
];
for (const [name, pass] of badDataChecks) check(name, pass);

console.log(passed + '/' + total + ' CMS metadata checks pass');
if (passed !== total) process.exit(1);
