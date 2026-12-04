import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const URL = `${BASE}/index.html`;
// A key shows as raw text when it is an identifier like preloadNone or alignLeft.
const RAW = /\b(preload[A-Z]\w*|align[A-Z]\w*|none|left|center|right)\b/;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
let fail = 0;
for (const lang of ['en', 'de']) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
  // Create a fresh editor in the requested language, the same way the demo does.
  await p.evaluate(async (lang) => {
    const host = document.createElement('div'); host.id = 'probe-' + lang; document.body.appendChild(host);
    window.__probe = await AuroraDocs.create(host, { lang, toolbar: 'top', plugins: [] });
  }, lang);
  for (const type of ['image', 'video', 'audio']) {
    const texts = await p.evaluate(async (type) => {
      const ed = window.__probe;
      ed.openModal(type, {});
      await new Promise(r => setTimeout(r, 250));
      const dlg = document.querySelector('dialog[open]');
      const out = dlg ? [...dlg.querySelectorAll('label, option, button')].map(x => (x.textContent || '').trim()).filter(Boolean) : null;
      if (dlg) dlg.close();
      await new Promise(r => setTimeout(r, 300));
      return out;
    }, type);
    const raw = (texts || []).filter(t => RAW.test(t) && !/^(None|Left|Centre|Right|Alignment)$/.test(t) && !/^(Keine|Linksbündig|Zentriert|Rechtsbündig|Ausrichtung)$/.test(t));
    const bad = !texts || raw.length > 0 || errs.length > 0;
    if (bad) fail++;
    console.log(`${lang} ${type.padEnd(5)} ${bad ? 'FAIL' : 'ok  '} options=${JSON.stringify(texts && texts.filter(t => /None|Left|Centre|Right|Keine|Links|Zentr|Recht|Metadata|Automatic|Metadaten|Automatisch/.test(t)))} raw=${JSON.stringify(raw)} errors=${errs.length}`);
  }
  await p.close();
}
console.log(fail === 0 ? 'PASS English and German dialogs show readable labels' : `FAIL ${fail}`);
await b.close(); process.exit(fail ? 1 : 0);
