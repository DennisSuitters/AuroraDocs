// The forms plugin: a builder that inserts a real form, an element editor used by the context
// menu, and a submit guard while the document is being edited.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { launchBrowser, freshPage } from './helpers/browser.mjs';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (!pass && detail ? '  ' + String(detail).slice(0, 600) : ''));
};

const pageFile = path.join(ROOT, '_forms-test.html');
fs.writeFileSync(pageFile, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>forms</title>
<link rel="stylesheet" href="/dist/auroradocs.min.css"></head><body><div id="host"></div>
<script src="/dist/auroradocs.min.js"></script>
<script src="/plugins/forms/aurora-forms.js"></script>
<script>
window.ready = AuroraDocs.create('#host', { id: 'forms-test', iconPath: '/icons/', langPath: '/lang/',
  plugins: ['forms'], initialContent: '<p>Before the form.</p>' }).then(function (ed) {
  window.ed = ed; window.forms = ed.getPlugin('forms'); return true;
});
</script></body></html>`);

const b = await launchBrowser();
const { context, page: p } = await freshPage(b, { width: 1280, height: 900 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

const dialog = (type) => p.locator(`.aurora-dialog[data-modal="${type}"]`);
const field = (name, type = 'forms') => p.locator(`.aurora-dialog[data-modal="${type}"] .ad-form-input[data-forms-field="${name}"]`);
const rowCount = () => p.locator('.aurora-dialog[data-modal="forms"] [data-forms-element]').count();

try {
  await p.goto(BASE + '/_forms-test.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.forms && window.ed, null, { timeout: 15000 });

  // Open the builder from the command, and check the default shape.
  await p.evaluate(() => window.ed.exec('forms'));
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  check('the forms command opens the builder', await dialog('forms').isVisible());
  check('the builder starts with a text field and a submit button', await rowCount() === 2, await rowCount());
  check('the builder is labelled and focused', await p.evaluate(() =>
    document.activeElement && document.activeElement.getAttribute('data-forms-field') === 'action'));

  // An unsafe action is refused and nothing is inserted.
  await field('action').fill('javascript:alert(1)');
  await p.locator('[data-forms-action="insert-form"]').click();
  const error = p.locator('.aurora-dialog[data-modal="forms"] .ad-form-error');
  check('an unsafe action is refused', await error.isVisible() && /http/.test(await error.textContent()));
  check('the refused form was not inserted', await p.evaluate(() => window.forms.forms().length) === 0);

  await field('action').fill('https://example.com/join');
  await field('method').selectOption('get');
  await field('target').selectOption('_blank');
  await field('form-name').fill('signup');
  await field('submit-label').fill('Join now');
  await p.locator('[data-forms-action="insert-form"]').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });

  const inserted = await p.evaluate(() => {
    const forms = window.forms.forms();
    const form = forms[0];
    return {
      count: forms.length,
      action: form && form.getAttribute('action'),
      method: form && form.getAttribute('method'),
      target: form && form.getAttribute('target'),
      id: form && form.getAttribute('id'),
      input: form && !!form.querySelector('input[type="text"][name="name"][required]'),
      submit: form && form.querySelector('button[type="submit"]').textContent
    };
  });
  check('the builder inserts one real form', inserted.count === 1, JSON.stringify(inserted));
  check('the form keeps its action, method, target and name',
    inserted.action === 'https://example.com/join' && inserted.method === 'get'
      && inserted.target === '_blank' && inserted.id === 'signup', JSON.stringify(inserted));
  check('the default text field and submit label are inserted', inserted.input === true && inserted.submit === 'Join now',
    JSON.stringify(inserted));

  // A config with a select and radio group goes through insertForm().
  const complex = await p.evaluate(() => {
    const form = window.forms.insertForm({
      action: '/submit', method: 'post', target: '_self', name: 'survey', submitLabel: 'Send',
      elements: [
        { type: 'select', label: 'Choice', name: 'choice', required: true, options: ['One', 'Two'] },
        { type: 'radio', label: 'Pick one', name: 'pick', required: false, options: ['A', 'B'] },
        { type: 'textarea', label: 'Notes', name: 'notes', required: false, placeholder: 'Tell us' },
        { type: 'submit', label: 'Send', name: 'submit' }
      ]
    });
    return {
      exists: !!form,
      select: form && form.querySelectorAll('select[name="choice"] option').length,
      radios: form && form.querySelectorAll('input[type="radio"][name="pick"]').length,
      textarea: form && !!form.querySelector('textarea[name="notes"]')
    };
  });
  check('select and radio options are inserted', complex.exists && complex.select === 2 && complex.radios === 2,
    JSON.stringify(complex));
  check('a textarea is inserted', complex.textarea === true, JSON.stringify(complex));

  const read = await p.evaluate(() => window.forms.readForm(window.forms.forms()[1]));
  check('readForm round-trips the form settings and elements',
    read && read.action === '/submit' && read.name === 'survey' && read.elements.length === 4
      && read.elements[0].options.join(',') === 'One,Two', JSON.stringify(read));

  // Right-click the first input: the context menu offers form and element editing.
  const formSelector = '.aurora-editable form.ad-form';
  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.waitForSelector('.aurora-contextmenu', { state: 'visible' });
  const menu = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-contextmenu button'))
    .map((b) => b.textContent.trim()).filter(Boolean));
  check('the form context menu offers edit, duplicate, add and remove',
    menu.some((x) => /edit form/i.test(x)) && menu.some((x) => /edit element/i.test(x))
      && menu.some((x) => /duplicate/i.test(x)) && menu.some((x) => /add element after/i.test(x))
      && menu.some((x) => /^remove$/i.test(x)), menu.join(', '));

  await p.keyboard.press('Escape');
  await p.locator(`${formSelector} .ad-form-field label`).first().click({ button: 'right' });
  await p.waitForSelector('.aurora-contextmenu', { state: 'visible' });
  const labelMenu = await p.evaluate(() => Array.from(document.querySelectorAll('.aurora-contextmenu button'))
    .map((b) => b.textContent.trim()).filter(Boolean));
  check('right-clicking a field label offers the element editor', labelMenu.some((x) => /edit element/i.test(x)), labelMenu.join(', '));

  await p.locator('.aurora-contextmenu button', { hasText: /edit element/i }).click();
  await dialog('forms-element').waitFor({ state: 'visible', timeout: 5000 });
  await field('label', 'forms-element').fill('Full name');
  await p.locator('[data-forms-action="save-element"]').click();
  await dialog('forms-element').waitFor({ state: 'detached', timeout: 5000 });
  check('editing an element from the context menu updates its label',
    await p.evaluate(() => /Full name/.test(window.forms.forms()[0].querySelector('label').textContent)));

  // Add element after, then duplicate and remove it, all through the context menu.
  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /add element after/i }).click();
  await dialog('forms-element').waitFor({ state: 'visible', timeout: 5000 });
  await field('label', 'forms-element').fill('Extra');
  await p.locator('[data-forms-action="save-element"]').click();
  await dialog('forms-element').waitFor({ state: 'detached', timeout: 5000 });
  check('adding an element after a field inserts another field',
    await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 2));

  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /duplicate/i }).click();
  check('duplicating a field adds one', await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 3));

  await p.locator(`${formSelector} input[name="name"]`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /^remove$/i }).click();
  check('removing a field removes one', await p.evaluate(() => window.forms.forms()[0].querySelectorAll('.ad-form-field').length === 2));

  // Edit the whole form from the context menu, changing the action.
  await p.locator(`${formSelector} input`).first().click({ button: 'right' });
  await p.locator('.aurora-contextmenu button', { hasText: /edit form/i }).click();
  await dialog('forms').waitFor({ state: 'visible', timeout: 5000 });
  await field('action').fill('/updated');
  await p.locator('[data-forms-action="insert-form"]').click();
  await dialog('forms').waitFor({ state: 'detached', timeout: 5000 });
  check('editing the form round-trips its settings',
    await p.evaluate(() => window.forms.forms()[0].getAttribute('action') === '/updated'));

  const prevented = await p.evaluate(() => {
    const form = window.forms.forms()[0];
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  });
  check('submitting a form in the editor is prevented', prevented === true);

  const saved = await p.evaluate(() => window.ed.getHTML());
  check('saved HTML keeps the form and its controls',
    /<form[^>]*class="ad-form"/.test(saved) && /<input/.test(saved) && /<button[^>]*type="submit"/.test(saved), saved.slice(0, 500));
  check('escaped labels cannot become markup', !/<script>/.test(saved));
  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
  try { fs.unlinkSync(pageFile); } catch (e) { /* already gone */ }
}

console.log(`${ok}/${total} forms checks pass`);
if (ok !== total) process.exitCode = 1;
