import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html');
const p = opened.page;
let exitCode = 0;
try {
  await p.waitForFunction(() => window.AuroraDocs && window.AuroraDocs.sanitize, null, { timeout: 10000 });
  const out = await p.evaluate(() => ({
    slot: window.AuroraDocs.sanitize('<img src="https://example.com/a.jpg" alt="Hero" data-aurora-slot="hero">'),
    handler: window.AuroraDocs.sanitize('<img src="https://example.com/a.jpg" data-aurora-slot="hero" onerror="alert(1)">'),
    badSrc: window.AuroraDocs.sanitize('<img src="javascript:alert(1)" data-aurora-slot="hero">'),
  }));
  console.log(JSON.stringify(out, null, 1));
  const slotKept = /data-aurora-slot="hero"/.test(out.slot);
  const handlerGone = !/onerror/i.test(out.handler) && /data-aurora-slot/.test(out.handler);
  const badSrcGone = !/javascript:/i.test(out.badSrc);
  console.log(slotKept ? 'PASS slot marker kept on an image' : 'FAIL slot marker');
  console.log(handlerGone ? 'PASS event handler still stripped from a slot image' : 'FAIL handler');
  console.log(badSrcGone ? 'PASS javascript: source still removed' : 'FAIL source');
  exitCode = slotKept && handlerGone && badSrcGone ? 0 : 1;
} finally {
  await opened.close();
}
process.exit(exitCode);
