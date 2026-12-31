// Forms must survive the same allowlist in every runtime that can write saved markup.
//
// The browser sanitiser (js/aurora-sanitize.js), the Node renderer (server/render.mjs) and the
// PHP endpoint (sanitizer/sanitize.php) are separate implementations of sanitizer/rules.json.
// They may serialise attributes in a different order, quote them differently, or move text around
// when a malformed tree is repaired. They may not disagree about the security-relevant decisions:
// which form elements and attributes survive, which input types are refused, which URLs and event
// handlers are removed, and whether a conditional selector or privacy marker is allowed.
//
// Each case lists the decisions every runtime must make, and the same decision extractor is run
// over all three outputs so a disagreement is reported as a readable field-by-field diff.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { sanitize as nodeSanitize, formatMarkup as nodeFormatMarkup } from '../server/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTROL_TAGS = ['form', 'fieldset', 'label', 'input', 'select', 'option', 'textarea', 'button'];
const SHOW_IF = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\^=|\$=|=)[^&|]{0,160})?$/;
const showIfValid = (value) => {
  const text = String(value || '').trim();
  if (!text || text.length > 500 || /[\u0000-\u001F\u007F<>]/.test(text)) return false;
  return text.split('|').every((group) => group.split('&').every((term) => SHOW_IF.test(term.trim())));
};

let ok = 0, total = 0, skipped = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass || !detail ? '' : '  ' + detail));
};
const skip = (name, why) => {
  skipped++;
  console.log('SKIP ' + name + (why ? '  ' + why : ''));
};

// --- the browser sanitiser ---------------------------------------------------------------
// Load the core first, exactly as a page does: the sanitiser attaches to window.AuroraDocs, and
// formatMarkup() (used for the email check) lives in the core.
const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/auroradocs.js'), 'utf8'));
dom.window.eval(fs.readFileSync(path.join(ROOT, 'js/aurora-sanitize.js'), 'utf8'));
const browser = {
  sanitize: (html) => dom.window.AuroraDocs.sanitize(html),
  formatMarkup: (html, markup) => dom.window.AuroraDocs.formatMarkup(html, markup)
};

// --- the PHP sanitiser -------------------------------------------------------------------
// sanitizer/sanitize.php has a CLI mode for this corpus: {"cases": [{"html": "..."}]} on stdin.
function phpAvailable() {
  return spawnSync('php', ['-v'], { encoding: 'utf8' }).status === 0;
}
function phpSanitizeAll(html) {
  const run = spawnSync('php', [path.join(ROOT, 'sanitizer/sanitize.php')], {
    input: JSON.stringify({ cases: html.map((h) => ({ html: h })) }),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || '').trim() || 'php exited ' + run.status);
  return JSON.parse(run.stdout).results.map((r) => r.html);
}

// --- the corpus --------------------------------------------------------------------------
// The `must` functions receive one runtime's decision object. `parity` names the fields the three
// runtimes must agree on. The checks deliberately do not compare exact HTML.
const cases = [
  {
    name: 'all safe form elements survive',
    html: '<form action="/send" method="post"><fieldset><legend>L</legend>'
      + '<label for="n">Name</label><input id="n" name="name" type="text" aria-describedby="h">'
      + '<select name="s"><option value="a">A</option></select>'
      + '<textarea name="t" rows="3"></textarea><button type="submit" name="go">Go</button>'
      + '</fieldset></form>',
    must: (d) => CONTROL_TAGS.every((tag) => d.tags[tag]) && d.aria === true && d.forms === 1,
    why: 'every form control the plugin writes must survive'
  },
  {
    name: 'password and file inputs are refused',
    html: '<form action="/send"><input type="password" name="pw">'
      + '<input type="file" name="upload"><input type="text" name="ok"></form>',
    must: (d) => d.password === false && d.file === false && d.tags.input === true,
    why: 'credential and file inputs are outside the form policy'
  },
  {
    name: 'event handler attributes are removed',
    html: '<form action="/send" onsubmit="alert(1)"><input name="a" onclick="alert(1)">'
      + '<button name="b" ONMOUSEOVER = "alert(1)">Go</button></form>',
    must: (d) => d.handlers === false,
    why: 'no on* attribute may reach saved markup'
  },
  {
    name: 'javascript actions and hrefs are removed',
    html: '<form action="javascript:alert(1)"><a href="javascript:alert(1)">x</a>'
      + '<a href=javascript:alert(1)>y</a></form>',
    must: (d) => d.javascript === false && d.action === false && d.href === false,
    why: 'the form action and links must not carry a script URL'
  },
  {
    name: 'a valid conditional selector survives and malformed ones do not',
    html: '<form><input name="a" data-ad-show-if="source=Other">'
      + '<input name="b" data-ad-show-if="plan=pro&seats!=1"><input name="c" data-ad-show-if="a<b">'
      + '<input name="d" data-ad-show-if="  bad value  "></form>',
    must: (d) => d.showIfValid === true && d.showIfInvalid === false,
    why: 'only field=value conditional selectors are meaningful'
  },
  {
    name: 'the retired privacy marker is not allowed',
    html: '<form data-ad-privacy="strict"><input name="a" data-ad-privacy="standard"></form>',
    must: (d) => d.privacy === false,
    why: 'privacy is an editor setting, not saved form metadata'
  },
  {
    name: 'aria-describedby survives for help text',
    html: '<form><input name="a" aria-describedby="help1"><div id="help1">Help</div></form>',
    must: (d) => d.aria === true,
    why: 'the plugin links help text to its control with this attribute'
  },
  {
    name: 'nested forms are normalised to one form',
    html: '<form action="/outer"><input name="a"><form action="/inner"><input name="b"></form></form>',
    must: (d) => d.forms <= 1,
    why: 'nested form elements are invalid and can change which action submits'
  },
  {
    name: 'class, id, name and label-for constraints are applied',
    html: '<form class="ok aurora-secret bad!"><input class="ok" id="x y" name="bad name">'
      + '<input name="ok.name" id="ok"><label for="bad for">X</label><label for="ok">Y</label></form>',
    must: (d) => d.classes.join(' ') === 'ok'
      && d.names.includes('ok.name') && !d.names.includes('bad name')
      && d.fors.includes('ok') && !d.fors.includes('bad for'),
    why: 'class prefixes and form field names are constrained; ids are kept as written'
  },
  {
    name: 'watermark attributes survive with safe values only',
    html: '<div class="ad-watermark" contenteditable="false" aria-hidden="true">A</div>'
      + '<div contenteditable="true" aria-hidden="maybe">B</div>',
    must: (d) => d.watermark === true && d.watermarkBad === false,
    why: 'the watermark keeps contenteditable="false" and aria-hidden="true"; unsafe values are removed'
  },
  {
    name: 'unquoted, spaced and missing attribute values are handled',
    html: '<form action=/send onsubmit=alert(1)><input name=ok value="a b" type=text required>'
      + '<select name=s><option selected>A</select><textarea name=t>X</textarea>'
      + '<button name=go type=submit disabled>Go</button></form>',
    must: (d) => d.handlers === false && d.tags.form && d.tags.input && d.tags.select
      && d.tags.textarea && d.tags.button && d.forms === 1,
    why: 'the tokenizer and DOM parser must agree on malformed source'
  },
  {
    name: 'image-set() in a style is dropped in every runtime',
    html: '<p style="color:red;list-style:image-set(\'https://evil.example/a.png\' 1x)">x</p>',
    must: (d) => d.styleImageSet === false && d.styleKept === true,
    why: 'CSS image-set() can load a remote URL just like url()'
  },
  {
    name: 'vendor-prefixed image-set(), cross-fade() and image() are dropped',
    html: '<p style="color:red;list-style:-webkit-image-set(url(https://evil.example/a.png) 1x)">a</p>'
      + '<p style="color:red;list-style:cross-fade(url(https://evil.example/a.png), red, 50%)">b</p>'
      + '<p style="color:red;list-style:image(url(https://evil.example/a.png))">c</p>',
    must: (d) => d.styleSafe === true && d.styleKept === true,
    why: 'new CSS image functions must not load a remote URL'
  },
  {
    name: 'CSS comments, escapes and mixed case do not hide url() or expression()',
    html: '<p style="color:red;width:url(/**/https://evil.example/a.png)">a</p>'
      + '<p style="color:red;width:\\75rl(https://evil.example/a.png)">b</p>'
      + '<p style="color:red;width:EXPRESSION(alert(1))">c</p>',
    must: (d) => d.styleSafe === true && d.styleKept === true,
    why: 'CSS tokenisation hides functions behind comments, escapes and case'
  }
];

const php = phpAvailable();
let phpOut = [];
if (php) {
  try {
    phpOut = phpSanitizeAll(cases.map((c) => c.html));
  } catch (err) {
    check('php sanitiser corpus ran', false, err.message);
    phpOut = [];
    php = false;
  }
} else if (process.env.CI) {
  check('PHP CLI is available in CI for the sanitiser corpus', false,
    'php CLI is not installed; install php-cli in the workflow');
} else {
  skip('PHP sanitiser corpus', 'php CLI is not installed (required in CI)');
}

// --- decisions ---------------------------------------------------------------------------
function attrValues(html, name) {
  const out = [];
  const re = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'gi');
  let m;
  while ((m = re.exec(html))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
  return out;
}
function decodedCss(value) {
  return String(value)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-fA-F]{1,6}\s?|.)/g, (m, body) => {
      const hex = /^[0-9a-fA-F]/.test(body) ? body.trim() : '';
      if (hex) {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : '';
      }
      return body || '';
    });
}
function decisions(html) {
  const tags = {};
  const styleText = attrValues(html, 'style').map(decodedCss).join(';');
  const styleSafe = !/(?:^|[^a-z-])(?:url|image-set|expression)\s*\(|@import|javascript:|vbscript:/.test(styleText.toLowerCase());
  CONTROL_TAGS.forEach((tag) => { tags[tag] = new RegExp('<' + tag + '(?=[\\s>/])', 'i').test(html); });
  const show = attrValues(html, 'data-ad-show-if').map((v) => v.trim().replace(/&amp;/g, '&'));
  const classes = [];
  attrValues(html, 'class').forEach((v) => v.split(/\s+/).filter(Boolean).forEach((c) => classes.push(c)));
  return {
    tags,
    password: /<input\b[^>]*\btype\s*=\s*["']?password\b/i.test(html),
    file: /<input\b[^>]*\btype\s*=\s*["']?file\b/i.test(html),
    handlers: /\son[a-z0-9_-]+\s*=/i.test(html),
    javascript: /(?:javascript|vbscript)\s*:/i.test(html),
    action: attrValues(html, 'action').length > 0,
    href: attrValues(html, 'href').length > 0,
    showIfValid: show.includes('source=Other') && show.includes('plan=pro&seats!=1'),
    showIfInvalid: show.some((v) => !showIfValid(v)),
    privacy: /data-ad-privacy\s*=/i.test(html),
    aria: /aria-describedby\s*=/i.test(html),
    watermark: /contenteditable="false"/i.test(html) && /aria-hidden="true"/i.test(html),
    watermarkBad: /contenteditable="true"/i.test(html) || /aria-hidden="maybe"/i.test(html),
    styleImageSet: /image-set\s*\(/i.test(html),
    styleSafe,
    styleKept: /color:\s*red/i.test(html),
    forms: (html.match(/<form\b/gi) || []).length,
    classes: [...new Set(classes)].sort(),
    names: [...new Set(attrValues(html, 'name'))].sort(),
    fors: [...new Set(attrValues(html, 'for'))].sort()
  };
}

const PARITY = ['tags', 'password', 'file', 'handlers', 'javascript', 'showIfValid',
  'showIfInvalid', 'privacy', 'aria', 'watermark', 'watermarkBad', 'styleImageSet', 'styleSafe', 'styleKept', 'forms', 'classes', 'names', 'fors'];

function diff(a, b, label, other) {
  const lines = [];
  for (const key of PARITY) {
    const av = JSON.stringify(a[key]);
    const bv = JSON.stringify(b[key]);
    if (av !== bv) lines.push(key + ': ' + label + '=' + av + ' ' + other + '=' + bv);
  }
  return lines.join('; ');
}

cases.forEach((test, index) => {
  const outputs = { browser: browser.sanitize(test.html), node: nodeSanitize(test.html) };
  if (php) outputs.php = phpOut[index];

  for (const [runtime, html] of Object.entries(outputs)) {
    const d = decisions(html);
    check(runtime + ': ' + test.name, test.must(d), (test.why ? test.why + '; ' : '') + html);
  }

  const bd = decisions(outputs.browser);
  const nd = decisions(outputs.node);
  check('parity browser/node: ' + test.name, PARITY.every((k) => JSON.stringify(bd[k]) === JSON.stringify(nd[k])),
    diff(bd, nd, 'browser', 'node'));
  if (php) {
    const pd = decisions(outputs.php);
    check('parity browser/php: ' + test.name, PARITY.every((k) => JSON.stringify(bd[k]) === JSON.stringify(pd[k])),
      diff(bd, pd, 'browser', 'php'));
    check('parity node/php: ' + test.name, PARITY.every((k) => JSON.stringify(nd[k]) === JSON.stringify(pd[k])),
      diff(nd, pd, 'node', 'php'));
  }
});

// --- profile behaviour --------------------------------------------------------------------
// PHP has no email formatter, so this compares the two runtimes that write stored profiles.
const emailFixture = '<form action="/send"><label for="n">N</label><input id="n" name="name">'
  + '<select name="s"><option>A</option></select><textarea name="t"></textarea>'
  + '<button type="submit">Go</button></form>';
const email = { browser: browser.formatMarkup(emailFixture, 'email'), node: nodeFormatMarkup(emailFixture, 'email') };
for (const [runtime, html] of Object.entries(email)) {
  check(runtime + ': email strips form controls', !/<(?:form|fieldset|label|input|select|option|textarea|button)\b/i.test(html), html);
}
check('parity browser/node: email strips forms',
  !/<(?:form|fieldset|label|input|select|option|textarea|button)\b/i.test(email.browser)
  && !/<(?:form|fieldset|label|input|select|option|textarea|button)\b/i.test(email.node),
  'browser=' + email.browser + ' node=' + email.node);

console.log(`${ok}/${total} sanitizer parity checks pass` + (skipped ? ` (${skipped} skipped)` : ''));
process.exit(ok === total ? 0 : 1);
