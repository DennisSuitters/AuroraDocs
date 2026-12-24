import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html', { viewport: { width: 1280, height: 800 } });
const p = opened.page;
try {
  await p.waitForSelector('#editor-top .aurora-editable', { timeout: 15000 }); await p.waitForTimeout(50);
  await p.evaluate(() => { document.querySelector('#editor-top .aurora-editable').innerHTML = '<h1>Home</h1><h2>Intro</h2><h4>Deep</h4><p>x</p>'; });
  await p.locator('#editor-top button[aria-label="Table of contents"]').first().click(); await p.waitForTimeout(300);
  console.log(JSON.stringify(await p.evaluate(() => { const pop = document.querySelector('.aurora-popover'); if (!pop) return 'NO POPOVER'; const rr = document.getElementById('editor-top').getBoundingClientRect(), pr = pop.getBoundingClientRect(); return { inside: pr.bottom <= rr.bottom + 1, items: pop.querySelectorAll('button').length }; })));
  console.log('page errors:', opened.errors.length);
} finally {
  await opened.close();
}
