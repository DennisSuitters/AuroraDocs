import { openStandalone } from './lib/browser.mjs';

const opened = await openStandalone('/index.html', { viewport: { width: 1280, height: 800 } });
const p = opened.page;
try {
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
  await p.evaluate(() => window.auroraEditors.top.setHTML('<p>Original text</p>'));
  await p.locator('#editor-top button[data-cmd="moreMenu"]').click(); await p.locator('.aurora-popover-item', { hasText: /SEO/ }).first().click();;
  await p.waitForSelector('#editor-top .aurora-seo-busy', { state: 'detached', timeout: 4000 });
  await p.waitForTimeout(100);
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('aurora-editable'));
  console.log('focus on editable after check:', focused);
  await p.keyboard.type('!');
  const txt = await p.evaluate(() => window.auroraEditors.top.getText());
  console.log('typed straight after check, text =', JSON.stringify(txt));
  console.log(focused && txt.includes('!') ? 'PASS keeps focus, typing works without clicking' : 'FAIL');
} finally {
  await opened.close();
}
