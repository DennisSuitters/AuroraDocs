// Browser check for the generated Icons page filter: name, owner and alias searches update the
// visible cards and the live count message.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStandalone } from './lib/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'icons', 'names.json'), 'utf8'));
const allIcons = manifest.names.concat(manifest.extra || []);
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 400) : ''));
};
const sorted = (list) => [...list].sort();

const standalone = await openStandalone('/icons.html');
try {
  const p = standalone.page;
  await p.waitForSelector('#icon-filter');
  const state = () => p.evaluate(() => {
    const cards = [...document.querySelectorAll('.icon-grid .icon-card')];
    return {
      names: cards.filter((card) => !card.hidden).map((card) => card.querySelector('code').textContent),
      count: document.getElementById('icon-count').textContent.trim(),
      visibleSections: [...document.querySelectorAll('.icon-section')].filter((section) => !section.hidden).length,
      aliases: cards.filter((card) => !card.hidden)
        .flatMap((card) => [...card.querySelectorAll('.tag')].map((tag) => tag.textContent.trim()))
    };
  });
  const search = async (query) => {
    await p.fill('#icon-filter', query);
    return state();
  };
  const countMessage = (shown) => shown + ' of ' + allIcons.length + ' icons shown.';
  const sectionCount = await p.locator('.icon-section').count();

  const initial = await state();
  check('the gallery starts with every icon visible and the full count message',
    sorted(initial.names).join(',') === sorted(allIcons).join(',') && initial.count === countMessage(allIcons.length)
      && sectionCount > 1 && initial.visibleSections === sectionCount,
    JSON.stringify({ visible: initial.names.length, count: initial.count, sections: initial.visibleSections }));

  const nameQuery = 'table-row-';
  const nameExpected = allIcons.filter((name) => name.startsWith(nameQuery));
  const nameState = await search(nameQuery);
  check('a name search shows matching icons and updates the count',
    sorted(nameState.names).join(',') === sorted(nameExpected).join(',') && nameState.count === countMessage(nameExpected.length),
    JSON.stringify({ expected: nameExpected.length, got: nameState.names.length, count: nameState.count }));

  const ownerQuery = 'file manager';
  const ownerExpected = allIcons.filter((name) => String(manifest.owners[name] || '').split(',')
    .map((owner) => owner.trim()).includes('file-manager'));
  const ownerState = await search(ownerQuery);
  check('an owner search shows that owner\'s icons and hides the empty section',
    sorted(ownerState.names).join(',') === sorted(ownerExpected).join(',')
      && ownerState.count === countMessage(ownerExpected.length) && ownerState.visibleSections === 1,
    JSON.stringify({ expected: ownerExpected.length, got: ownerState.names.length, count: ownerState.count, sections: ownerState.visibleSections }));

  const alias = 'codeLang';
  const aliasTarget = manifest.aliases && manifest.aliases[alias];
  const aliasState = await search(alias);
  check('an alias search shows the current icon and its alias tag with the count',
    !!aliasTarget && JSON.stringify(aliasState.names) === JSON.stringify([aliasTarget])
      && aliasState.count === countMessage(1)
      && aliasState.aliases.some((tag) => /Alias: codeLang/.test(tag)),
    JSON.stringify({ target: aliasTarget, names: aliasState.names, count: aliasState.count, tags: aliasState.aliases }));

  const cleared = await search('');
  check('clearing the filter restores every icon and the full count',
    sorted(cleared.names).join(',') === sorted(allIcons).join(',') && cleared.count === countMessage(allIcons.length)
      && cleared.visibleSections === sectionCount,
    JSON.stringify({ visible: cleared.names.length, count: cleared.count, sections: cleared.visibleSections }));

  check('the icons page raises no page error', standalone.errors.length === 0, standalone.errors.join(' | '));
} finally {
  await standalone.close();
}

console.log(ok + '/' + total + ' icons page checks pass');
process.exit(ok === total ? 0 : 1);
