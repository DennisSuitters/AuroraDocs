import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html', { viewport: { width: 1280, height: 800 } });
const p = opened.page;
try {
  await p.waitForSelector('#editor-top .aurora-editable', { timeout: 15000 }); await p.waitForTimeout(50);
  await p.locator('#editor-top button[aria-label="Font: System UI"]').first().click(); await p.waitForTimeout(300);
  console.log(JSON.stringify(await p.evaluate(() => {
    const pop = document.querySelector('.aurora-popover'); if (!pop) return 'NO POPOVER';
    const rr = document.getElementById('editor-top').getBoundingClientRect(); const pr = pop.getBoundingClientRect();
    return { inside: pr.bottom <= rr.bottom + 1 && pr.top >= rr.top - 1, panelH: Math.round(pr.height), items: pop.querySelectorAll('button').length };
  })));
  console.log('page errors:', opened.errors.length);
} finally {
  await opened.close();
}
