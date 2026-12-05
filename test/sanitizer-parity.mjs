// The browser, the Node reference server and the PHP endpoint all read sanitizer/rules.json.
// They are separate implementations, so the same corpus has to come out safe in all of them.
// Each case lists markers that must survive and patterns that must not, rather than an exact
// string: attribute order and serialisation differ between DOM implementations.
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { sanitize } from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};

const cases = [
  { name: 'script and event handlers', html: '<p onclick="x()">ok<script>alert(1)</script></p>', must: ['ok'], mustNot: [/<script/i, /onclick/i] },
  { name: 'javascript URL', html: '<a href="javascript:alert(1)">x</a>', must: ['x'], mustNot: [/javascript:/i, /href=/i] },
  { name: 'typed links', html: '<a href="mailto:a@b.example">m</a><a href="tel:+15550100">t</a><a href="sms:+15550100?body=Hi">s</a>', must: [/mailto:/, /tel:/, /sms:/], mustNot: [] },
  { name: 'file URL', html: '<a href="file:///etc/passwd">x</a>', must: ['x'], mustNot: [/file:/i, /href=/i] },
  { name: 'data URL image', html: '<img src="data:image/png;base64,iVBORw0KGgo=" alt="ok">', must: ['alt="ok"', /src="data:image\/png/], mustNot: [] },
  { name: 'unsafe style', html: '<p style="color:red;background:url(javascript:x)">t</p>', must: [/color:\s*red/, '>t<'], mustNot: [/url\s*\(/i] },
  { name: 'safe srcset', html: '<img src="/a.jpg" alt="a" srcset="/a-1x.jpg 1x, https://cdn.example/a-2x.jpg 2x">', must: [/srcset="\/a-1x\.jpg 1x/], mustNot: [] },
  { name: 'srcset with a script scheme', html: '<img src="/a.jpg" alt="a" srcset="javascript:alert(1) 1x">', must: ['alt="a"'], mustNot: [/srcset=/i, /javascript:/i] },
  { name: 'srcset with a bad descriptor', html: '<img src="/a.jpg" alt="a" srcset="/a.jpg 0w">', must: ['alt="a"'], mustNot: [/srcset=/i] },
  { name: 'srcset duplicate descriptor', html: '<img src="/a.jpg" alt="a" srcset="/a.jpg 1x, /b.jpg 1x">', must: ['alt="a"'], mustNot: [/srcset=/i] },
  { name: 'picture with a source', html: '<picture><source srcset="/a.webp 1x" type="image/webp"><img src="/a.jpg" alt="a"></picture>', must: [/<picture>/, /<source /, /srcset=/], mustNot: [] },
  { name: 'figure caption', html: '<figure><img src="/a.jpg" alt="a"><figcaption>A caption</figcaption></figure>', must: [/<figure>/, /<figcaption>A caption<\/figcaption>/], mustNot: [] },
  { name: 'form control in content', html: '<p>x<input name="csrf" value="y" onfocus="alert(1)"></p>', must: [/<input name="csrf" value="y">/], mustNot: [/onfocus/i] }
];

const phpCode = `
require ${JSON.stringify(path.join(ROOT, 'sanitizer', 'sanitize.php'))};
$html = file_get_contents('php://stdin');
echo json_encode(['out' => aurora_sanitize_html($html)]);
`;
const havePhp = spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;

for (const c of cases) {
  const nodeOut = sanitize(c.html);
  const nodeOk = c.must.every((m) => (m instanceof RegExp ? m.test(nodeOut) : nodeOut.includes(m)))
    && c.mustNot.every((m) => !m.test(nodeOut));
  check('node: ' + c.name, nodeOk, nodeOut);
  if (!havePhp) continue;
  const run = spawnSync('php', ['-r', phpCode], { input: c.html, encoding: 'utf8' });
  if (run.status !== 0) {
    check('php: ' + c.name, false, run.stderr);
    continue;
  }
  const phpOut = JSON.parse(run.stdout).out;
  const phpOk = c.must.every((m) => (m instanceof RegExp ? m.test(phpOut) : phpOut.includes(m)))
    && c.mustNot.every((m) => !m.test(phpOut));
  check('php: ' + c.name, phpOk, phpOut);
}
if (!havePhp) console.log('SKIP  php CLI not available; the PHP side of this parity check did not run');

console.log(`${ok}/${total} sanitizer parity checks pass`);
process.exit(ok === total ? 0 : 1);
