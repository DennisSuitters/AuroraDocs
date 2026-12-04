// Shared setup for the browser checks.
//
// Two failures in one batch came from a test's own state rather than the editor: a panel measured
// while its first button held keyboard focus (so the host tooltip counted as button overflow), and
// several scenarios that built editors on one host and relied on the next create() replacing the
// previous one, which it deliberately does not. A check should say what it measured, so these
// helpers make the steady state explicit.
import { chromium } from 'playwright-core';

/** The Chromium binary the suite uses; CHROME overrides it, as run-all.sh documents. */
export const CHROME = process.env.CHROME || '/usr/bin/chromium';

/** Launch Chromium with the flags the headless checks need. */
export function launchBrowser() {
  return chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--ignore-certificate-errors'] });
}

/** A page in its own context, so storage and cookies from another scenario cannot leak in. */
export async function freshPage(browser, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport });
  return { context, page: await context.newPage() };
}

/**
 * Put the page in the state layout checks describe: no control holding focus, pointer off the
 * content, and one frame for the resulting styles to apply.
 */
export async function settle(page) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); });
  await page.waitForTimeout(50);
}
