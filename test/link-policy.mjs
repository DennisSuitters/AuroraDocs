// One link policy, checked in every runtime that has a copy: the browser constants, the shared
// Node policy, the sanitizer rules and the server renderer's profile output.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  LINK_TYPES, LINK_SCHEMES, MARKUP_LINK_TYPES, SAFE_HREF_SOURCE, SAFE_URL_SOURCES,
  isSafeUrl, linkTypesFor, typeOfHref
} from '../scripts/link-policy.mjs';
import { render, formatMarkup } from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sanitizer', 'rules.json'), 'utf8'));
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + String(detail).slice(0, 400)));
};

check('the shared policy lists the four link types', LINK_TYPES.join(',') === 'web,email,tel,sms', LINK_TYPES.join(','));
check('the rules file carries the same types', Object.keys(rules.linkTypes || {}).join(',') === LINK_TYPES.join(','), JSON.stringify(rules.linkTypes));
check('every scheme list matches rules.json', LINK_TYPES.every((t) => (rules.linkTypes[t] || []).join(',') === (LINK_SCHEMES[t] || []).join(',')), JSON.stringify(LINK_SCHEMES));
check('the profile sets match rules.json', Object.keys(MARKUP_LINK_TYPES).every((p) => rules.markupLinkTypes[p].join(',') === MARKUP_LINK_TYPES[p].join(',')), JSON.stringify(MARKUP_LINK_TYPES));
check('the href scheme source matches rules.json', SAFE_HREF_SOURCE === rules.schemes.href, SAFE_HREF_SOURCE);
check('every content URL source matches rules.json',
  ['href', 'default', 'img'].every((key) => SAFE_URL_SOURCES[key] === rules.schemes[key]),
  JSON.stringify(SAFE_URL_SOURCES));
check('the shared URL policy rejects scripts, unknown schemes and backslashes',
  isSafeUrl('javascript:alert(1)') === false && isSafeUrl('ftp://example.com') === false
    && isSafeUrl('file:///etc/passwd') === false && isSafeUrl('\\\\evil.example/x') === false
    && isSafeUrl('java\tscript:alert(1)') === false);
check('the shared URL policy allows web, mail, phone, anchors and relative paths',
  isSafeUrl('https://example.com/x') && isSafeUrl('mailto:a@b.example') && isSafeUrl('tel:+15550100')
    && isSafeUrl('sms:+15550100') && isSafeUrl('#part') && isSafeUrl('/local/page')
    && isSafeUrl('./page') && isSafeUrl('//cdn.example/x'));
check('the shared URL policy keeps data URLs opt-in and SVG image-only',
  isSafeUrl('data:image/png;base64,AAAA') === false
    && isSafeUrl('data:image/png;base64,AAAA', { allowData: true }) === true
    && isSafeUrl('data:image/svg+xml,%3Csvg/%3E', { allowData: true }) === false
    && isSafeUrl('data:image/svg+xml,%3Csvg/%3E', { allowData: true, allowSvg: true }) === true
    && isSafeUrl('data:text/html,<script>alert(1)</script>', { allowData: true }) === false);
check('the shared URL policy can refuse contact schemes for preview and base URLs',
  isSafeUrl('mailto:a@b.example', { allowContact: false }) === false
    && isSafeUrl('tel:+15550100', { allowContact: false }) === false
    && isSafeUrl('https://example.com/x', { allowContact: false }) === true
    && isSafeUrl('/local/page', { allowContact: false }) === true);

check('email allows web and email links only', linkTypesFor('email').join(',') === 'web,email', linkTypesFor('email').join(','));
check('plain allows no links', linkTypesFor('plain').length === 0, linkTypesFor('plain').join(','));
check('unknown profiles fall back to html', linkTypesFor('nope').join(',') === 'web,email,tel,sms');
check('a stored href maps to its type', typeOfHref('SMS:+15550100') === 'sms' && typeOfHref('mailto:a@b.example') === 'email' && typeOfHref('https://example.com') === 'web', typeOfHref('SMS:+15550100'));

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/', runScripts: 'dangerously' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js', 'auroradocs.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js', 'aurora-sanitize.js'), 'utf8'));
const browser = dom.window.AuroraDocs;
check('the browser exposes the same URL policy', typeof browser.isSafeUrl === 'function'
  && browser.isSafeUrl('https://example.com/x') === true
  && browser.isSafeUrl('javascript:alert(1)') === false
  && browser.isSafeUrl('data:image/png;base64,AAAA') === false
  && browser.isSafeUrl('data:image/png;base64,AAAA', { allowData: true }) === true
  && browser.isSafeUrl('mailto:a@b.example', { allowContact: false }) === false);
check('the browser exposes the same link types', browser.LINK_TYPES.join(',') === LINK_TYPES.join(','), browser.LINK_TYPES.join(','));
check('the browser profile policy matches', ['html', 'email', 'plain'].every((m) => browser.linkTypesFor(m).join(',') === linkTypesFor(m).join(',')),
  ['html', 'email', 'plain'].map((m) => browser.linkTypesFor(m).join(',')).join(' / '));
check('browser normalizeLink enforces the profile', browser.normalizeLink('sms', '+15550100', 'email') === null
  && browser.normalizeLink('web', 'example.com', 'email') === 'https://example.com', browser.normalizeLink('sms', '+15550100', 'email'));
check('browser normalizeLink accepts a host override', browser.normalizeLink('tel', '+15550100', 'email', { email: ['web', 'email', 'tel'] }) === 'tel:+15550100');
check('detectLink finds an email, phone and web token',
  browser.detectLink('writer@example.com').type === 'email'
  && browser.detectLink('+1 555 010 0100').type === 'tel'
  && browser.detectLink('example.com/x').type === 'web'
  && browser.detectLink('2026-12-05') === null,
  JSON.stringify([browser.detectLink('writer@example.com'), browser.detectLink('+1 555 010 0100'), browser.detectLink('2026-12-05')]));

const plain = render('<h2>Title</h2><p>Hello <strong>there</strong></p>', { markup: 'plain' });
check('server render writes the plain profile', /<p>Title<\/p>/.test(plain.html) && !/<h2|<strong/.test(plain.html) && plain.markup === 'plain', plain.html);
const email = render('<p class="lead" id="x" data-note="n">Hi</p><picture><source srcset="/a.webp"><img src="/a.jpg" alt="a"></picture><a href="tel:+15550100">Call</a>', { markup: 'email' });
check('server render strips email profile attributes and keeps the img', !/class="lead"|id="x"|data-note|<picture|<source|srcset/.test(email.html) && /<img src="\/a.jpg" alt="a">/.test(email.html), email.html);
check('server render drops a link type the email profile cannot carry', !/tel:/.test(email.html) && />Call</.test(email.html), email.html);
const formatted = formatMarkup('<p><a href="sms:+15550100">Text</a></p>', 'email');
check('server formatMarkup enforces profile links', !/sms:/.test(formatted) && /Text/.test(formatted), formatted);

console.log(`${ok}/${total} link policy checks pass`);
if (ok !== total) process.exitCode = 1;
