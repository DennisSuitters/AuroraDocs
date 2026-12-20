import { chromium } from 'playwright-core';
const BASE = process.env.AD_BASE || 'http://127.0.0.1:8765';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = []; p.on('pageerror', e => errs.push(e.message));
let ok = true; const note = (n, pass, x='') => { if (!pass) ok = false; console.log((pass?'PASS':'FAIL')+'  '+n+(x?'  '+x:'')); };
await p.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await p.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
const openEmoji = () => p.evaluate(() => {
  const e = window.auroraEditors.top;
  e._saveSelectionForUI();
  e.runCommand('emoji');
});
const closeEmoji = async () => {
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
};
// A resize closes an open popover, so wait for its handler before opening one at the new size.
const setViewport = async (width, height) => {
  const resized = p.evaluate(() => new Promise((resolve) => {
    const done = () => requestAnimationFrame(() => requestAnimationFrame(resolve));
    window.addEventListener('resize', done, { once: true });
    setTimeout(resolve, 300);
  }));
  await p.setViewportSize({ width, height });
  await resized;
};

await p.evaluate(() => {
  localStorage.removeItem('auroradocs.recent-chars');
  const e = window.auroraEditors.top;
  e.setHTML('<p>Start.</p>');
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange();
  r.setStart(t, t.length);
  r.collapse(true);
  e._setSelectionRange(r);
});
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');

const openInfo = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const groups = [...pop.querySelectorAll('.aurora-chars-grid')].map((g) => ({
    label: g.getAttribute('aria-label'),
    count: g.querySelectorAll('.aurora-char').length,
    tabStops: [...g.querySelectorAll('.aurora-char')].filter((b) => b.tabIndex === 0).length
  }));
  const first = pop.querySelector('.aurora-char');
  const search = pop.querySelector('.aurora-chars-search');
  return {
    role: pop.getAttribute('role'),
    label: pop.getAttribute('aria-label'),
    searchFocused: document.activeElement === search,
    searchType: search && search.type,
    groups,
    buttons: pop.querySelectorAll('.aurora-char').length,
    firstLabel: first && first.getAttribute('aria-label'),
    firstTitle: first && first.title
  };
});
note('the emoji picker is a labelled group with two named groups and one tab stop each',
  openInfo.role === 'group' && openInfo.label === 'Emoji'
    && openInfo.searchFocused && openInfo.searchType === 'search'
    && openInfo.groups.length === 2
    && openInfo.groups[0].label === 'Emoji' && openInfo.groups[0].count === 20 && openInfo.groups[0].tabStops === 1
    && openInfo.groups[1].label === 'Special characters' && openInfo.groups[1].count === 31 && openInfo.groups[1].tabStops === 1
    && openInfo.buttons === 51,
  JSON.stringify(openInfo));
note('each character has a descriptive name and tooltip',
  openInfo.firstLabel === 'Grinning face' && openInfo.firstTitle === 'Grinning face',
  openInfo.firstLabel + ' / ' + openInfo.firstTitle);

await p.keyboard.type('arrow');
const filtered = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    visibleGroups: [...pop.querySelectorAll('.aurora-chars-grid')].filter((g) => !g.closest('.aurora-chars-group').hidden).map((g) => g.getAttribute('aria-label')),
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')),
    emptyHidden: pop.querySelector('.aurora-chars-empty').hidden
  };
});
note('search filters both groups by character name and hides empty groups',
  filtered.visibleGroups.join('|') === 'Special characters'
    && filtered.visible.join('|') === 'Left arrow|Right arrow|Up arrow|Down arrow'
    && filtered.emptyHidden,
  JSON.stringify(filtered));

await p.fill('.aurora-popover .aurora-chars-search', 'zzzz');
const noMatch = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const empty = pop.querySelector('.aurora-chars-empty');
  return {
    emptyVisible: !empty.hidden,
    text: empty.textContent.trim(),
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length
  };
});
note('a search with no match shows a status message', noMatch.emptyVisible && noMatch.text === 'No matches' && noMatch.visible === 0, JSON.stringify(noMatch));

await p.fill('.aurora-popover .aurora-chars-search', '');
const restored = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    groups: [...pop.querySelectorAll('.aurora-chars-grid')].filter((g) => !g.closest('.aurora-chars-group').hidden).length,
    buttons: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length,
    emptyHidden: pop.querySelector('.aurora-chars-empty').hidden
  };
});
note('clearing the search restores all characters', restored.groups === 2 && restored.buttons === 51 && restored.emptyHidden, JSON.stringify(restored));

const activeLabel = () => p.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));
await p.keyboard.press('ArrowDown');
const firstLabel = await activeLabel();
await p.keyboard.press('ArrowRight');
const rightLabel = await activeLabel();
await p.keyboard.press('ArrowDown');
const downLabel = await activeLabel();
await p.keyboard.press('Home');
const homeLabel = await activeLabel();
await p.keyboard.press('End');
const endLabel = await activeLabel();
await p.keyboard.press('ArrowDown');
const nextGroupLabel = await activeLabel();
await p.keyboard.press('ArrowUp');
const prevGroupLabel = await activeLabel();
await p.keyboard.press('ArrowDown');
await p.keyboard.press('Tab');
const tabState = await p.evaluate(() => ({
  open: !!document.querySelector('.aurora-popover'),
  focusButton: !!document.activeElement && document.activeElement.tagName === 'BUTTON'
    && document.activeElement.getAttribute('aria-expanded') === 'false'
}));
note('arrow keys move through the grid and across groups',
  firstLabel === 'Grinning face' && rightLabel === 'Face with tears of joy' && downLabel === 'Cross mark'
    && homeLabel === 'Grinning face' && endLabel === 'Red heart'
    && nextGroupLabel === 'Copyright sign' && prevGroupLabel === 'Red heart',
  [firstLabel, rightLabel, downLabel, homeLabel, endLabel, nextGroupLabel, prevGroupLabel].join(' | '));
note('Tab closes the picker and returns focus to its button',
  !tabState.open && tabState.focusButton, JSON.stringify(tabState));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.fill('.aurora-popover .aurora-chars-search', 'party');
await p.click('.aurora-popover .aurora-char[aria-label="Party popper"]');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const inserted = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return {
    text: e.editable.querySelector('p').textContent,
    editorFocused: document.activeElement === e.editable,
    recent: localStorage.getItem('auroradocs.recent-chars')
  };
});
note('choosing a search result inserts it at the caret and returns focus to the editor',
  inserted.text === 'Start.🎉' && inserted.editorFocused && inserted.recent === '["🎉"]',
  JSON.stringify(inserted));

await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const recent = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const groups = [...pop.querySelectorAll('.aurora-chars-grid')];
  const first = groups[0];
  return {
    labels: groups.map((g) => g.getAttribute('aria-label')),
    firstChar: first.querySelector('.aurora-char').textContent,
    firstLabel: first.querySelector('.aurora-char').getAttribute('aria-label'),
    firstTabStop: first.querySelector('.aurora-char').tabIndex
  };
});
note('the recently used group appears first on the next open',
  recent.labels.join('|') === 'Recently used|Emoji|Special characters'
    && recent.firstChar === '🎉' && recent.firstLabel === 'Party popper' && recent.firstTabStop === 0,
  JSON.stringify(recent));

await p.keyboard.press('ArrowDown');
const recentFirst = await activeLabel();
await p.keyboard.press('ArrowDown');
const emojiFirst = await activeLabel();
await p.keyboard.press('ArrowUp');
const recentBack = await activeLabel();
await p.keyboard.press('ArrowDown');
await p.keyboard.press('Tab');
const recentTabClosed = await p.evaluate(() => !document.querySelector('.aurora-popover'));
note('arrow keys cross the recently used, emoji and symbol groups',
  recentFirst === 'Party popper' && emojiFirst === 'Grinning face' && recentBack === 'Party popper' && recentTabClosed,
  [recentFirst, emojiFirst, recentBack, recentTabClosed].join(' | '));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.keyboard.press('Tab');
const searchTabClosed = await p.evaluate(() => !document.querySelector('.aurora-popover'));
note('Tab closes the picker from the search field', searchTabClosed, String(searchTabClosed));

await setViewport(1280, 360);
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const sticky = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const search = pop.querySelector('.aurora-chars-search');
  const labels = [...pop.querySelectorAll('.aurora-chars-label')];
  const labelFor = (name) => labels.find((l) => l.textContent.trim() === name);
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    return { top: Math.round(r.top - p.top), bottom: Math.round(r.bottom - p.top) };
  };
  const overflow = pop.scrollHeight - pop.clientHeight;
  pop.scrollTop = labelFor('Emoji').offsetTop + 40;
  const insideEmoji = { search: rect(search), label: rect(labelFor('Emoji')), scrollTop: pop.scrollTop };
  pop.scrollTop = pop.scrollHeight;
  const insideSpecial = { search: rect(search), label: rect(labels[labels.length - 1]), scrollTop: pop.scrollTop };
  return { overflow, height: pop.clientHeight, insideEmoji, insideSpecial };
});
const stickyShown = (part, h) => part.search.top >= 0 && part.label.top >= part.search.bottom
  && part.label.top - part.search.bottom <= 2 && part.label.bottom <= h;
note('the search field and group labels stay visible while the picker scrolls',
  sticky.overflow > 0 && sticky.insideEmoji.scrollTop > 0 && sticky.insideSpecial.scrollTop > sticky.insideEmoji.scrollTop
    && stickyShown(sticky.insideEmoji, sticky.height) && stickyShown(sticky.insideSpecial, sticky.height),
  JSON.stringify(sticky));
await closeEmoji();

async function narrowPick(width) {
  await setViewport(width, 640);
  await openEmoji();
  await p.waitForSelector('.aurora-popover .aurora-chars');
  return p.evaluate(() => {
    const pop = document.querySelector('.aurora-popover');
    const r = pop.getBoundingClientRect();
    const wrap = pop.querySelector('.aurora-chars').getBoundingClientRect();
    const input = pop.querySelector('.aurora-chars-search').getBoundingClientRect();
    const grid = pop.querySelector('.aurora-chars-grid');
    return {
      left: r.left, right: r.right, vw: innerWidth,
      wrapW: wrap.width, inputW: input.width,
      cols: getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
      overflow: pop.scrollWidth - pop.clientWidth
    };
  });
}
const narrow300 = await narrowPick(300);
await closeEmoji();
const narrow240 = await narrowPick(240);
await closeEmoji();
const fits = (r) => r.left >= 0 && r.right <= r.vw && r.overflow === 0 && Math.abs(r.wrapW - r.inputW) < 1;
note('the picker fits narrow screens with a full-width grid',
  fits(narrow300) && narrow300.cols === 8 && fits(narrow240) && narrow240.cols === 5,
  JSON.stringify({ narrow300, narrow240 }));
note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS emoji popup' : 'FAIL emoji popup');
await b.close(); process.exit(ok ? 0 : 1);
