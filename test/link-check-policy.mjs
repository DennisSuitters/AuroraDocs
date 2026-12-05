import { chromium } from 'playwright-core';

const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const external = [];
page.on('request', (r) => {
  if (/^https?:\/\//.test(r.url()) && !/127\.0\.0\.1/.test(r.url())) external.push(r.url());
});
let ok = true;
const note = (name, pass, detail = '') => {
  if (!pass) ok = false;
  console.log((pass ? 'PASS' : 'FAIL') + '  ' + name + (detail ? '  ' + detail : ''));
};

try {
  await page.goto(BASE + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.AuroraDocs && window.auroraEditors && window.auroraEditors.top, null, { timeout: 15000 });

  const result = await page.evaluate(async () => {
    const host = document.createElement('div');
    host.id = 'link-policy-host';
    document.body.appendChild(host);
    const ed = await AuroraDocs.create(host, {
      id: 'link-policy-test',
      markup: 'email',
      iconPath: '/icons/',
      langPath: '/lang/',
      plugins: ['link-check']
    });
    window.linkPolicyEditor = ed;
    ed.editable.innerHTML = [
      '<p><a href="https://example.com/ok">Web link</a></p>',
      '<p><a href="/local">Local link</a></p>',
      '<p><a href="tel:+15550100">Phone link</a></p>',
      '<p><a href="sms:+15550100?body=Hi">SMS link</a></p>',
      '<p><a href="mailto:">No email address</a></p>',
      '<p><a href="https://">No host</a></p>',
      '<p><a href="mailto:writer@example.com?subject=Hi">Email link</a></p>'
    ].join('');

    const first = await ed.getPlugin('link-check').run({ remote: false });
    const firstMarks = Array.from(ed.editable.querySelectorAll('[data-aurora-link]')).map((a) => ({
      href: a.getAttribute('href'),
      kind: a.getAttribute('data-aurora-link'),
      message: a.getAttribute('data-aurora-link-msg')
    }));

    ed.setMarkup('html');
    const marksAfterSwitch = ed.editable.querySelectorAll('[data-aurora-link]').length;
    const second = await ed.getPlugin('link-check').run({ remote: false });
    const secondMarks = Array.from(ed.editable.querySelectorAll('[data-aurora-link]')).map((a) => ({
      href: a.getAttribute('href'),
      kind: a.getAttribute('data-aurora-link')
    }));

    return { first, firstMarks, marksAfterSwitch, second, secondMarks, markup: ed.markup };
  });

  note('email profile reports tel: and sms: as policy issues',
    result.first.policy.length === 2 && result.first.policy.every((x) => x.type === 'tel' || x.type === 'sms'),
    JSON.stringify(result.first.policy));
  note('policy issues are not counted as broken links',
    !result.first.broken.some((x) => /Phone link|SMS link/.test(x.text)), JSON.stringify(result.first.broken));
  note('malformed typed links are still reported as broken',
    result.first.broken.some((x) => x.reason === 'malformed' && /No email address/.test(x.text))
      && result.first.broken.some((x) => x.reason === 'malformed' && /No host/.test(x.text)),
    JSON.stringify(result.first.broken));
  note('the local and valid typed links are not reported',
    !result.first.policy.some((x) => /Web link|Local link|Email link/.test(x.text))
      && !result.first.broken.some((x) => /Web link|Local link|Email link/.test(x.text)),
    JSON.stringify(result.first));
  note('each policy issue has an explicit policy mark and an explained message',
    result.firstMarks.filter((m) => m.kind === 'policy').length === 2
      && result.firstMarks.filter((m) => m.kind === 'policy').every((m) => /email/i.test(m.message) && /phone|SMS/i.test(m.message)),
    JSON.stringify(result.firstMarks));
  note('switching to HTML clears the old policy marks before the next run',
    result.marksAfterSwitch === 0, String(result.marksAfterSwitch));
  note('HTML markup has no policy issues for the same links', result.second.policy.length === 0,
    JSON.stringify(result.second.policy));
  note('valid tel: and sms: links remain unmarked in HTML',
    !result.secondMarks.some((m) => /tel:|sms:/.test(m.href || '')), JSON.stringify(result.secondMarks));
  note('the policy run sends no remote requests', result.first.unknown.length === 0 && external.length === 0,
    external.join(' '));
  note('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await page.evaluate(() => {
    if (window.linkPolicyEditor) window.linkPolicyEditor.destroy();
    const host = document.getElementById('link-policy-host');
    if (host) host.remove();
  }).catch(() => {});
  await browser.close();
}

console.log(ok ? 'PASS link-check policy' : 'FAIL link-check policy');
process.exit(ok ? 0 : 1);
