// The forms builder is the plugin's densest interactive surface: labelled controls, a keyboard-
// reachable element editor, focus restoration and explicit error/status output.
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

const browser = await launchBrowser();
const { page: p } = await freshPage(browser, { width: 1280, height: 900 });
const errors = [];
p.on('pageerror', (error) => errors.push(error.message));

const builder = p.locator('.aurora-dialog[data-modal="forms"]');
const elementDialog = p.locator('.aurora-dialog[data-modal="forms-element"]');

try {
  // The plugin demo page loads the minified core and the forms plugin, so this checks the
  // shipped artifacts rather than a special test harness.
  await p.goto(BASE + '/plugins/forms/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => {
    const ed = window.AuroraDocs && window.AuroraDocs.get('#ad-demo-editor');
    return !!(ed && ed.getPlugin && ed.getPlugin('forms'));
  }, null, { timeout: 15000 });
  await p.evaluate(() => window.AuroraDocs.get('#ad-demo-editor').exec('forms'));
  await builder.waitFor({ state: 'visible', timeout: 5000 });

  const unnamed = await p.evaluate(() => {
    const dialog = document.querySelector('.aurora-dialog[data-modal="forms"]');
    const controls = Array.from(dialog.querySelectorAll('input,select,textarea,button'))
      .filter((el) => el.getClientRects().length > 0);
    const nameOf = (el) => {
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy.split(/\s+/).map((id) => {
          const node = document.getElementById(id);
          return node ? node.textContent : '';
        }).join(' ').trim();
        if (text) return text;
      }
      if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
      if (el.labels && el.labels.length) {
        return Array.from(el.labels).map((label) => label.textContent).join(' ').trim();
      }
      return (el.textContent || '').trim() || el.getAttribute('title') || '';
    };
    return controls.filter((el) => !nameOf(el)).map((el) =>
      el.getAttribute('data-forms-field') || el.tagName.toLowerCase() + ':' + el.type);
  });
  check('every builder control has an accessible name', unnamed.length === 0, unnamed.join(', '));

  const regions = await p.evaluate(() => {
    const dialog = document.querySelector('.aurora-dialog[data-modal="forms"]');
    return {
      alert: !!dialog.querySelector('[role="alert"]'),
      status: !!document.querySelector('[role="status"]')
    };
  });
  check('the builder has an error alert region', regions.alert);
  check('the page exposes a status region', regions.status);

  // Edit the first field from the keyboard, not with a pointer.
  const trigger = builder.getByRole('button', { name: 'Edit', exact: true }).first();
  await trigger.focus();
  await p.keyboard.press('Enter');
  await elementDialog.waitFor({ state: 'visible', timeout: 5000 });
  const focused = await p.evaluate(() => {
    const el = document.activeElement;
    if (!el || !document.querySelector('.aurora-dialog[data-modal="forms-element"]').contains(el)) return null;
    const label = el.getAttribute('aria-label')
      || (el.labels && el.labels.length ? el.labels[0].textContent : '')
      || (el.textContent || '');
    return { field: el.getAttribute('data-forms-field'), tag: el.tagName, label: String(label).trim() };
  });
  check('the element editor focuses a labelled control',
    !!focused && !!focused.label && ['INPUT', 'SELECT', 'TEXTAREA'].includes(focused.tag),
    JSON.stringify(focused));

  await p.keyboard.press('Escape');
  await elementDialog.waitFor({ state: 'hidden', timeout: 5000 });
  await p.waitForTimeout(200);
  const returned = await p.evaluate(() =>
    !!document.activeElement && document.activeElement.getAttribute('aria-label') === 'Edit'
      && !!document.activeElement.closest('.aurora-dialog[data-modal="forms"]'));
  check('Escape returns focus to the element trigger', returned);

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} finally {
  await browser.close();
}

console.log(ok + '/' + total + ' forms builder accessibility checks pass');
process.exit(ok === total ? 0 : 1);
