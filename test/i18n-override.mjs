// Translation precedence: options.strings > the language file > the plugin's own defaults >
// the built-in English strings. The middle one is what makes a new language a JSON file:
// before this, every plugin merged its own table over the language file.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANG_FILE = path.join(ROOT, 'lang', '_override-test.json');
let ok = 0, total = 0;
const check = (name, pass, detail) => { total++; if (pass) ok++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };

// Remove any fixture left by an interrupted run, then write this one. The cleanup below runs
// even when the browser cannot start, so a failed check cannot poison i18n-keys.
try { fs.unlinkSync(LANG_FILE); } catch (e) {}
fs.writeFileSync(LANG_FILE, JSON.stringify({
  bold: 'Bold from the language file',
  probeLabel: 'Plugin label from the language file'
}));

let b;
const errs = [];
try {
  b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/index.html', { waitUntil: 'load' });
  const result = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'i18n-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      lang: '_override-test',
      langPath: '/lang/',
      iconPath: '/icons/',
      plugins: [{
        name: 'probe',
        strings: { en: { probeLabel: 'Plugin default', pluginOnly: 'Plugin only' } },
        init: function () {}
      }],
      strings: { probeOnly: 'Inline option wins' }
    });
    return {
      pluginByLang: ed.t('probeLabel'),
      pluginOnly: ed.t('pluginOnly'),
      coreByLang: ed.t('bold'),
      inline: ed.t('probeOnly')
    };
  });
  check('a language file translates a plugin string', result.pluginByLang === 'Plugin label from the language file', result.pluginByLang);
  check('plugin defaults still apply for untranslated keys', result.pluginOnly === 'Plugin only', result.pluginOnly);
  check('a language file translates a core string', result.coreByLang === 'Bold from the language file', result.coreByLang);
  check('options.strings wins over the language file and the plugin', result.inline === 'Inline option wins', result.inline);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} finally {
  try { fs.unlinkSync(LANG_FILE); } catch (e) {}
  if (b) await b.close();
}
console.log(ok + '/' + total + ' translation precedence checks pass');
process.exit(ok === total ? 0 : 1);
