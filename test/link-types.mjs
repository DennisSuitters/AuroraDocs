// Links have a type in the dialog (web, email, phone, SMS). Each type writes its own scheme and
// checks the value before it reaches an href; the sanitiser keeps those four schemes and refuses
// every other one, whatever the dialog did.
import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));

try {
  await p.goto(BASE + '/index.html', { waitUntil: 'load' });
  await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

  const normal = await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    const n = (type, value) => AuroraDocs.normalizeLink(type, value);
    return {
      webBare: n('web', 'example.com/page'),
      webHttps: n('web', 'https://example.com/page'),
      webRelative: n('web', '/local/page'),
      webAnchor: n('web', '#part'),
      webUnsafe: n('web', 'javascript:alert(1)'),
      webMailto: n('web', 'mailto:a@b.example'),
      email: n('email', 'name@example.com'),
      emailScheme: n('email', 'mailto:name@example.com'),
      emailBad: n('email', 'not-an-address'),
      tel: n('tel', '+1 (555) 010-0000'),
      telBad: n('tel', 'call me'),
      sms: n('sms', '+15550100?body=Hello there'),
      smsBad: n('sms', '+15550100?subject=Hello'),
      typeEmail: AuroraDocs.linkTypeOf('MAILTO:a@b.example'),
      typeTel: AuroraDocs.linkTypeOf('tel:+15550100'),
      typeSms: AuroraDocs.linkTypeOf('sms:+15550100'),
      typeWeb: AuroraDocs.linkTypeOf('https://example.com')
    };
  });
  check('a bare web address becomes https', normal.webBare === 'https://example.com/page', normal.webBare);
  check('an explicit https address is kept', normal.webHttps === 'https://example.com/page', normal.webHttps);
  check('a relative path and an anchor stay web links', normal.webRelative === '/local/page' && normal.webAnchor === '#part', JSON.stringify(normal));
  check('javascript is refused as a web link', normal.webUnsafe === null, String(normal.webUnsafe));
  check('another scheme is refused as a web link', normal.webMailto === null, String(normal.webMailto));
  check('an email address gets mailto:', normal.email === 'mailto:name@example.com' && normal.emailScheme === 'mailto:name@example.com', JSON.stringify(normal));
  check('an invalid email is refused', normal.emailBad === null, String(normal.emailBad));
  check('a phone number gets tel: with visual separators removed', normal.tel === 'tel:+1(555)010-0000', String(normal.tel));
  check('an invalid phone number is refused', normal.telBad === null, String(normal.telBad));
  check('an SMS keeps its body and gets sms:', normal.sms === 'sms:+15550100?body=Hello there', String(normal.sms));
  check('an unsupported SMS parameter is refused', normal.smsBad === null, String(normal.smsBad));
  check('a stored href reports its type', normal.typeEmail === 'email' && normal.typeTel === 'tel'
    && normal.typeSms === 'sms' && normal.typeWeb === 'web', JSON.stringify(normal));

  const schemes = await p.evaluate(() => {
    const s = window.auroraEditors.top.sanitize.bind(window.auroraEditors.top);
    const href = (html) => {
      const tpl = document.createElement('template');
      tpl.innerHTML = s(html);
      const a = tpl.content.querySelector('a');
      return a ? a.getAttribute('href') : null;
    };
    return {
      https: href('<a href="https://example.com/x">x</a>'),
      mailto: href('<a href="mailto:a@b.example">x</a>'),
      tel: href('<a href="tel:+15550100">x</a>'),
      sms: href('<a href="sms:+15550100?body=Hi">x</a>'),
      upper: href('<a href="SMS:+15550100">x</a>'),
      js: href('<a href="javascript:alert(1)">x</a>'),
      data: href('<a href="data:text/html,x">x</a>'),
      file: href('<a href="file:///etc/passwd">x</a>'),
      blob: href('<a href="blob:https://example.com/x">x</a>'),
      credentials: href('<a href="https://user:pass@example.com/x">x</a>'),
      tab: href('<a href="java\tscript:alert(1)">x</a>'),
      newline: href('<a href="java\nscript:alert(1)">x</a>'),
      entity: href('<a href="&#106;avascript:alert(1)">x</a>')
    };
  });
  check('the sanitiser keeps https, mailto, tel and sms',
    schemes.https && schemes.mailto && schemes.tel && schemes.sms,
    JSON.stringify(schemes));
  check('the sanitiser matches a scheme case-insensitively', schemes.upper === 'SMS:+15550100', String(schemes.upper));
  check('the sanitiser drops javascript, data, file and blob links',
    schemes.js === null && schemes.data === null && schemes.file === null && schemes.blob === null, JSON.stringify(schemes));
  check('the sanitiser keeps credentials in an HTTPS URL for the browser to handle', schemes.credentials === 'https://user:pass@example.com/x', String(schemes.credentials));
  check('the sanitiser drops tab-, newline- and entity-split javascript links',
    schemes.tab === null && schemes.newline === null && schemes.entity === null, JSON.stringify(schemes));

  const modal = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const cases = [
      ['web', 'example.com/typed', 'https://example.com/typed'],
      ['email', 'writer@example.com', 'mailto:writer@example.com'],
      ['tel', '+1 555 010 9999', 'tel:+15550109999'],
      ['sms', '+1 555 010 1111?body=Hello', 'sms:+15550101111?body=Hello']
    ];
    const hrefs = [];
    let options = 0;
    for (const [kind, value] of cases) {
      ed.setHTML('<p>Pick this up</p>');
      const range = document.createRange();
      range.selectNodeContents(ed.editable);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      await ed.openModal('link', {});
      await wait(120);
      const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
      const type = dlg && dlg.querySelector('select[aria-label="Link type"]');
      const url = dlg && dlg.querySelector('input[aria-label="URL"]');
      if (type) options = type.options.length;
      if (type) { type.value = kind; type.dispatchEvent(new Event('change', { bubbles: true })); }
      if (url) url.value = value;
      const go = dlg && dlg.querySelector('.aurora-dialog-foot button.aurora-primary');
      if (go) go.click();
      await wait(180);
      hrefs.push({ kind, href: (ed.editable.querySelector('a') || {}).getAttribute && ed.editable.querySelector('a').getAttribute('href'), text: ed.editable.querySelector('a') && ed.editable.querySelector('a').textContent });
    }
    return { hrefs, options };
  });
  check('the dialog offers four link types', modal.options === 4, String(modal.options));
  for (const [i, expect] of [[0, 'https://example.com/typed'], [1, 'mailto:writer@example.com'], [2, 'tel:+15550109999'], [3, 'sms:+15550101111?body=Hello']]) {
    const got = modal.hrefs[i] || {};
    check('the ' + (got.kind || i) + ' type writes ' + expect, got.href === expect, JSON.stringify(got));
  }
  const bareText = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p>Contact</p>');
    const range = document.createRange();
    range.selectNodeContents(ed.editable);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    await ed.openModal('link', {});
    await new Promise((r) => setTimeout(r, 120));
    const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const type = dlg.querySelector('select[aria-label="Link type"]');
    type.value = 'email';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    dlg.querySelector('input[aria-label="URL"]').value = 'writer@example.com';
    dlg.querySelector('.aurora-dialog-foot button.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 150));
    const a = ed.editable.querySelector('a');
    return a ? { text: a.textContent, href: a.getAttribute('href') } : null;
  });
  check('a typed link with no selected text shows the bare address', bareText && bareText.text === 'writer@example.com' && bareText.href === 'mailto:writer@example.com', JSON.stringify(bareText));

  // The saved-link picker fills both fields on every pick, not only the first: the second pick used
  // to leave the text from the first one behind. Text the writer typed is never overwritten, and
  // the placeholder option is not an entry.
  const savedLinks = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { links: [
      { label: 'Docs', url: 'https://docs.example/' },
      { label: 'Blog', url: 'https://blog.example/' },
      { label: 'Write in', url: 'mailto:hi@example.com' }
    ] });
    ed.setHTML('<p>hello</p>');
    ed.focus();
    await ed.openModal('link', {});
    await new Promise((r) => setTimeout(r, 120));
    const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const selects = [...dlg.querySelectorAll('select')];
    const picker = selects.find((s) => s.options[0] && s.options[0].value === '');
    const type = selects.find((s) => s.getAttribute('aria-label') === 'Link type') || selects[0];
    const text = dlg.querySelector('input[aria-label="Text"]');
    const url = dlg.querySelector('input[aria-label="URL"]');
    const choose = (value) => {
      picker.value = value;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const state = () => ({ text: text.value, url: url.value, kind: type.value });
    const out = {};
    choose('1'); out.one = state();
    choose('2'); out.two = state();
    choose('0'); out.three = state();
    text.value = 'My own words';
    text.dispatchEvent(new Event('input', { bubbles: true }));
    choose('1'); out.typed = state();
    choose(''); out.placeholder = state();
    ed.closeModals();
    ed.destroy();
    host.remove();
    return out;
  });
  check('a saved link fills the text and URL on every pick',
    savedLinks.one.text === 'Blog' && savedLinks.two.text === 'Write in'
      && savedLinks.two.url === 'hi@example.com' && savedLinks.two.kind === 'email'
      && savedLinks.three.text === 'Docs' && savedLinks.three.url === 'https://docs.example/',
    JSON.stringify(savedLinks));
  check('a saved link does not overwrite text the writer typed',
    savedLinks.typed.text === 'My own words' && savedLinks.typed.url === 'https://blog.example/',
    JSON.stringify(savedLinks.typed));
  check('the picker placeholder applies no link',
    savedLinks.placeholder.url === 'https://blog.example/' && savedLinks.placeholder.text === 'My own words',
    JSON.stringify(savedLinks.placeholder));

  // What a saved entry may carry, that a pick is repeatable, and that the picker shows state: an
  // entry's own title and target, a title the writer's document already has, the same pick twice,
  // and the URL field selecting its entry when it is typed.
  const pickerRules = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
    document.body.appendChild(host);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ed = await AuroraDocs.create(host, { links: [
      { label: 'Docs', url: 'https://docs.example/', title: 'Read the docs', target: '_blank' },
      { label: 'Blog', url: 'https://blog.example/' },
      { label: 'Write in', url: 'mailto:hi@example.com' },
      { label: 'Text us', url: 'sms:+15550100' }
    ] });
    const ui = async () => {
      await ed.openModal('link', {});
      await wait(120);
      const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
      const selects = [...dlg.querySelectorAll('select')];
      return {
        picker: selects.find((s) => s.options[0] && s.options[0].value === ''),
        title: dlg.querySelector('input[aria-label="Title"]'),
        target: selects.find((s) => [...s.options].some((o) => o.value === '_blank')),
        text: dlg.querySelector('input[aria-label="Text"]'),
        url: dlg.querySelector('input[aria-label="URL"]')
      };
    };
    const choose = (d, value) => {
      d.picker.value = value;
      d.picker.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const out = {};
    ed.setHTML('<p>hello</p>');
    ed.focus();
    let d = await ui();
    out.order = [...d.picker.closest('.aurora-dialog').querySelectorAll('label')].map((l) => l.textContent.trim());
    choose(d, '0');
    out.docs = {
      text: d.text.value, url: d.url.value, title: d.title.value, target: d.target.value, picker: d.picker.value,
      hint: d.picker.closest('.aurora-dialog').querySelector('.aurora-link-hint').textContent
    };
    choose(d, '1');
    out.blog = { title: d.title.value, target: d.target.value, picker: d.picker.value };
    d.text.value = 'My own words';
    d.text.dispatchEvent(new Event('input', { bubbles: true }));
    choose(d, '1');
    choose(d, '1');
    out.repeat = { text: d.text.value, url: d.url.value, picker: d.picker.value };
    d.url.value = 'https://blog.example/';
    d.url.dispatchEvent(new Event('input', { bubbles: true }));
    out.typedMatch = d.picker.value;
    d.url.value = 'https://elsewhere.example/';
    d.url.dispatchEvent(new Event('input', { bubbles: true }));
    out.typedOther = d.picker.value;
    ed.closeModals();

    // Editing a link: the anchor's own text is what the pick replaces. A selection in the document
    // is the writer's text already, so a pick leaves it alone.
    ed.setHTML('<p><a href="https://old.example/">Old label</a></p>');
    const anchor = ed.editable.querySelector('a');
    await ed.openModal('link', { target: anchor });
    await wait(120);
    const editDlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const editSelects = [...editDlg.querySelectorAll('select')];
    const editPicker = editSelects.find((s) => s.options[0] && s.options[0].value === '');
    editPicker.value = '1';
    editPicker.dispatchEvent(new Event('change', { bubbles: true }));
    out.edit = {
      text: editDlg.querySelector('input[aria-label="Text"]').value,
      url: editDlg.querySelector('input[aria-label="URL"]').value
    };
    ed.closeModals();

    ed.setHTML('<p>Pick this up</p>');
    const range = document.createRange();
    range.selectNodeContents(ed.editable.querySelector('p'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    await ed.openModal('link', {});
    await wait(120);
    const selDlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const selSelects = [...selDlg.querySelectorAll('select')];
    const selPicker = selSelects.find((s) => s.options[0] && s.options[0].value === '');
    selPicker.value = '1';
    selPicker.dispatchEvent(new Event('change', { bubbles: true }));
    out.selection = {
      text: selDlg.querySelector('input[aria-label="Text"]').value,
      url: selDlg.querySelector('input[aria-label="URL"]').value
    };
    ed.closeModals();
    ed.destroy();
    host.remove();
    return out;
  });
  check('the picker is the dialog field that comes first, before the fields it fills',
    pickerRules.order[0] === 'Choose a link' && pickerRules.order.indexOf('Text') > 0,
    JSON.stringify(pickerRules.order));
  check('a pick announces the entry it applied through the dialog live region',
    pickerRules.docs.hint === 'Docs — https://docs.example/', JSON.stringify(pickerRules.docs.hint));
  check('a saved link applies its own title and window target',
    pickerRules.docs.title === 'Read the docs' && pickerRules.docs.target === '_blank'
      && pickerRules.docs.text === 'Docs', JSON.stringify(pickerRules.docs));
  check('an entry without a title or target leaves the dialog values alone',
    pickerRules.blog.title === 'Read the docs' && pickerRules.blog.target === '_blank',
    JSON.stringify(pickerRules.blog));
  check('the same saved link can be picked twice and the picker rests on its placeholder',
    pickerRules.docs.picker === '' && pickerRules.repeat.picker === ''
      && pickerRules.repeat.text === 'My own words' && pickerRules.repeat.url === 'https://blog.example/',
    JSON.stringify({ docs: pickerRules.docs.picker, repeat: pickerRules.repeat }));
  check('the picker selects the entry the URL field spells, and clears when it does not',
    pickerRules.typedMatch === '1' && pickerRules.typedOther === '',
    JSON.stringify({ typedMatch: pickerRules.typedMatch, typedOther: pickerRules.typedOther }));
  check('picking a saved link while editing replaces the anchor text',
    pickerRules.edit.text === 'Blog' && pickerRules.edit.url === 'https://blog.example/',
    JSON.stringify(pickerRules.edit));
  check('picking a saved link leaves selected document text alone',
    pickerRules.selection.text === 'Pick this up' && pickerRules.selection.url === 'https://blog.example/',
    JSON.stringify(pickerRules.selection));

  // A profile that cannot carry a link type disables that type, so a saved link of it must be
  // disabled too instead of posing as usable and then failing the hint.
  const savedProfile = await p.evaluate(async () => {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, { markup: 'email', links: [
      { label: 'Docs', url: 'https://docs.example/' },
      { label: 'Text us', url: 'sms:+15550100' }
    ] });
    ed.setHTML('<p>mail</p>');
    ed.focus();
    await ed.openModal('link', {});
    await new Promise((r) => setTimeout(r, 120));
    const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const picker = [...dlg.querySelectorAll('select')].find((s) => s.options[0] && s.options[0].value === '');
    const type = dlg.querySelector('select[aria-label="Link type"]');
    const sms = [...picker.options].find((o) => o.text === 'Text us');
    const group = picker.querySelector('optgroup');
    const out = {
      disabled: !!(sms && sms.disabled),
      types: [...type.options].filter((o) => o.disabled).map((o) => o.value),
      group: group ? group.label : '',
      grouped: !!(group && sms && group.contains(sms)),
      available: [...picker.options].filter((o) => !o.disabled && o.value !== '').map((o) => o.text)
    };
    picker.value = sms ? sms.value : '1';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    out.url = dlg.querySelector('input[aria-label="URL"]').value;
    out.kind = type.value;
    out.hint = dlg.querySelector('.aurora-link-hint').textContent;
    ed.closeModals();
    ed.destroy();
    host.remove();
    return out;
  });
  check('a saved link of a type the profile forbids is disabled and applies nothing',
    savedProfile.disabled && savedProfile.url === '' && savedProfile.kind === 'web' && !savedProfile.hint,
    JSON.stringify(savedProfile));
  check('a forbidden entry is grouped under a heading that says why it is missing',
    savedProfile.group === 'Not available in this document' && savedProfile.grouped
      && savedProfile.available.join(',') === 'Docs', JSON.stringify(savedProfile));
  check('the email profile still disables the phone and SMS types',
    savedProfile.types.join(',') === 'tel,sms', JSON.stringify(savedProfile.types));

  const rejected = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    ed.setHTML('<p>No link</p>');
    const range = document.createRange();
    range.selectNodeContents(ed.editable);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    await ed.openModal('link', {});
    await new Promise((r) => setTimeout(r, 120));
    const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const type = dlg.querySelector('select[aria-label="Link type"]');
    type.value = 'email';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    dlg.querySelector('input[aria-label="URL"]').value = 'not-an-email';
    dlg.querySelector('.aurora-dialog-foot button.aurora-primary').click();
    await new Promise((r) => setTimeout(r, 120));
    return {
      open: !!document.querySelector('.aurora-dialog[data-modal="link"]'),
      links: ed.editable.querySelectorAll('a').length,
      alert: (document.querySelector('.aurora-toast, .aurora-notice') || {}).textContent || ''
    };
  });
  check('an invalid typed link is refused and the dialog stays open', rejected.open && rejected.links === 0, JSON.stringify(rejected));

  const profiles = await p.evaluate(() => ({
    email: AuroraDocs.linkTypesFor('email'),
    plain: AuroraDocs.linkTypesFor('plain'),
    telBlocked: AuroraDocs.normalizeLink('tel', '+15550100', 'email'),
    telAllowed: AuroraDocs.normalizeLink('tel', '+15550100', 'html'),
    detected: AuroraDocs.detectLink('writer@example.com'),
    emailFormat: AuroraDocs.formatMarkup('<p><a href="sms:+15550100">Text me</a></p>', 'email')
  }));
  check('the email profile carries web and email links only', profiles.email.join(',') === 'web,email' && profiles.telBlocked === null && profiles.telAllowed === 'tel:+15550100', JSON.stringify(profiles));
  check('the plain profile carries no links and detection finds an email', profiles.plain.length === 0 && profiles.detected && profiles.detected.type === 'email', JSON.stringify(profiles));
  check('email formatting unwraps a link type the profile cannot carry', !/sms:/.test(profiles.emailFormat) && /Text me/.test(profiles.emailFormat), profiles.emailFormat);

  const autolink = await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    ed.setMarkup('html');
    ed.setHTML('<p>example.com</p>');
    const text = ed.editable.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, text.nodeValue.length);
    range.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const made = ed._autolinkBeforeCaret();
    const a = ed.editable.querySelector('a');
    return made && a && a.getAttribute('href') === 'https://example.com' && a.textContent === 'example.com';
  });
  check('typing a bare web address autolinks it', autolink === true, String(autolink));

  const autolinkGuard = await p.evaluate(() => {
    const ed = window.auroraEditors.top;
    ed.setMarkup('html');
    ed.setHTML('<p>length.Typing</p>');
    const text = ed.editable.querySelector('p').firstChild;
    const range = document.createRange();
    range.setStart(text, text.nodeValue.length);
    range.collapse(true);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const proseMade = ed._autolinkBeforeCaret();
    const proseLinks = ed.editable.querySelectorAll('a').length;
    ed.setHTML('<p>example.com</p>');
    const word = ed.editable.querySelector('p').firstChild;
    const at = document.createRange();
    at.setStart(word, word.nodeValue.length);
    at.collapse(true);
    sel.removeAllRanges();
    sel.addRange(at);
    const made = ed._autolinkBeforeCaret();
    const linked = ed.editable.querySelectorAll('a').length;
    ed.undo();
    return {
      proseMade, proseLinks, made, linked,
      afterUndo: ed.editable.querySelectorAll('a').length,
      text: ed.editable.textContent,
      detected: [AuroraDocs.detectLink('length.Typing'), AuroraDocs.detectLink('Example.com')]
    };
  });
  check('prose with a capitalised suffix is not autolinked',
    autolinkGuard.proseMade === false && autolinkGuard.proseLinks === 0
      && autolinkGuard.detected[0] === null && autolinkGuard.detected[1] === null,
    JSON.stringify(autolinkGuard));
  check('an autolink is one undo step back to plain text',
    autolinkGuard.made === true && autolinkGuard.linked === 1
      && autolinkGuard.afterUndo === 0 && autolinkGuard.text === 'example.com',
    JSON.stringify(autolinkGuard));

  const dialogA11y = await p.evaluate(async () => {
    const ed = window.auroraEditors.top;
    if (ed.closeModals) ed.closeModals();
    ed.setHTML('<p>Link text</p>');
    const range = document.createRange();
    range.selectNodeContents(ed.editable);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    await ed.openModal('link', {});
    await new Promise((r) => setTimeout(r, 120));
    const dlg = document.querySelector('.aurora-dialog[data-modal="link"]');
    const url = dlg && dlg.querySelector('input[aria-label="URL"]');
    const hint = dlg && dlg.querySelector('.aurora-link-hint');
    const described = url && url.getAttribute('aria-describedby');
    if (url) { url.value = 'http://example.com'; url.dispatchEvent(new Event('input', { bubbles: true })); }
    const https = dlg && dlg.querySelector('input[type="checkbox"]');
    return { described: described, hasHint: !!hint, httpsShown: !!(https && !https.closest('label')?.hidden), text: hint && hint.textContent };
  });
  check('the link dialog connects its hint and offers an HTTPS upgrade', dialogA11y.described && dialogA11y.hasHint && dialogA11y.httpsShown, JSON.stringify(dialogA11y));

  check('no page errors', errs.length === 0, errs.join(' | '));
} finally {
  await b.close();
}

console.log(`${ok}/${total} link type checks pass`);
if (ok !== total) process.exitCode = 1;
