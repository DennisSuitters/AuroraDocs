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
  localStorage.removeItem('auroradocs.emoji-tone');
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
    firstTitle: first && first.title,
    metaHidden: pop.querySelector('.aurora-chars-meta').hidden
  };
});
note('the emoji picker is a labelled group with two named groups and one tab stop each',
  openInfo.role === 'group' && openInfo.label === 'Emoji'
    && openInfo.searchFocused && openInfo.searchType === 'search'
    && openInfo.groups.length === 2
    && openInfo.groups[0].label === 'Emoji' && openInfo.groups[0].count === 218 && openInfo.groups[0].tabStops === 1
    && openInfo.groups[1].label === 'Special characters' && openInfo.groups[1].count === 31 && openInfo.groups[1].tabStops === 1
    && openInfo.buttons === 249 && openInfo.metaHidden,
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
    emptyHidden: pop.querySelector('.aurora-chars-empty').hidden,
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('search filters both groups by character name and hides empty groups',
  filtered.visibleGroups.join('|') === 'Special characters'
    && filtered.visible.join('|') === 'Left arrow|Right arrow|Up arrow|Down arrow'
    && filtered.emptyHidden && filtered.count === '4 matches',
  JSON.stringify(filtered));
const hiddenVisual = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const buttons = [...pop.querySelectorAll('.aurora-char')];
  const hidden = buttons.filter((b) => b.hidden);
  return {
    hiddenCount: hidden.length,
    hiddenShown: hidden.filter((b) => getComputedStyle(b).display !== 'none').length,
    visibleCount: buttons.filter((b) => getComputedStyle(b).display !== 'none').length
  };
});
note('search hides non-matching buttons in a group that still has matches',
  hiddenVisual.visibleCount === 4 && hiddenVisual.hiddenCount === 245 && hiddenVisual.hiddenShown === 0,
  JSON.stringify(hiddenVisual));

await p.fill('.aurora-popover .aurora-chars-search', 'zzzz');
const noMatch = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const empty = pop.querySelector('.aurora-chars-empty');
  return {
    emptyVisible: !empty.hidden,
    text: empty.textContent.trim(),
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length,
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('a search with no match shows a status message', noMatch.emptyVisible && noMatch.text === 'No matches' && noMatch.visible === 0 && noMatch.count === '0 matches', JSON.stringify(noMatch));

await p.fill('.aurora-popover .aurora-chars-search', '');
const restored = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    groups: [...pop.querySelectorAll('.aurora-chars-grid')].filter((g) => !g.closest('.aurora-chars-group').hidden).length,
    buttons: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length,
    emptyHidden: pop.querySelector('.aurora-chars-empty').hidden
  };
});
note('clearing the search restores all characters', restored.groups === 2 && restored.buttons === 249 && restored.emptyHidden, JSON.stringify(restored));

await p.fill('.aurora-popover .aurora-chars-search', 'happy');
const synced = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label'));
});
note('search matches extra keywords such as "happy"',
  synced.includes('Grinning face') && synced.includes('Smiling face with smiling eyes'), synced.join(' | '));
await p.fill('.aurora-popover .aurora-chars-search', 'up thumbs');
const multiWord = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')),
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('search matches words in any order and reports the singular count',
  multiWord.visible[0] === 'Thumbs up' && multiWord.count === '1 match',
  JSON.stringify(multiWord));
await p.fill('.aurora-popover .aurora-chars-search', 'star');
const ranked = await p.evaluate(() => [...document.querySelectorAll('.aurora-popover .aurora-char')]
  .filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')));
note('search ranks an exact name before partial names', ranked[0] === 'Star', ranked.slice(0, 5).join(' | '));
await p.fill('.aurora-popover .aurora-chars-search', '');

const activeLabel = () => p.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));
await p.keyboard.press('ArrowDown');
await p.keyboard.press('ArrowUp');
const backToSearch = await p.evaluate(() => !!document.activeElement && document.activeElement.classList.contains('aurora-chars-search'));
note('ArrowUp from the first row returns focus to the search field', backToSearch, String(backToSearch));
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
    && homeLabel === 'Grinning face' && endLabel === 'Window'
    && nextGroupLabel === 'En dash' && prevGroupLabel === 'Window',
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

// Enter in the search field picks the first visible match.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Enter.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange(); r.setStart(t, t.length); r.collapse(true); e._setSelectionRange(r);
});
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.fill('.aurora-popover .aurora-chars-search', 'party');
await p.keyboard.press('Enter');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const entered = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return { text: e.editable.querySelector('p').textContent, recent: localStorage.getItem('auroradocs.recent-chars') };
});
note('Enter in the search field inserts the first match',
  entered.text === 'Enter.🎉' && entered.recent === '["🎉"]', JSON.stringify(entered));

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
const recentTabMoved = await p.evaluate(() => ({
  open: !!document.querySelector('.aurora-popover'),
  label: document.activeElement && document.activeElement.getAttribute('aria-label')
}));
await p.keyboard.press('Tab');
const recentTabClosed = await p.evaluate(() => !document.querySelector('.aurora-popover'));
note('arrow keys cross the recently used, emoji and symbol groups',
  recentFirst === 'Party popper' && emojiFirst === 'Grinning face' && recentBack === 'Party popper'
    && recentTabMoved.open && recentTabMoved.label === 'Em dash' && recentTabClosed,
  [recentFirst, emojiFirst, recentBack, JSON.stringify(recentTabMoved), recentTabClosed].join(' | '));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.keyboard.press('Shift+Tab');
const shiftTabClosed = await p.evaluate(() => ({
  open: !!document.querySelector('.aurora-popover'),
  focusButton: !!document.activeElement && document.activeElement.tagName === 'BUTTON'
    && document.activeElement.getAttribute('aria-expanded') === 'false'
}));
note('Shift+Tab from the search field closes the picker and returns focus to its button',
  !shiftTabClosed.open && shiftTabClosed.focusButton, JSON.stringify(shiftTabClosed));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const catStops = [];
for (let i = 0; i < 7; i++) {
  await p.keyboard.press('Tab');
  catStops.push(await p.evaluate(() => (document.activeElement ? document.activeElement.textContent.trim() : '')));
}
const tabStops = [];
for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); tabStops.push(await activeLabel()); }
await p.keyboard.press('Tab');
const clearFocus = await p.evaluate(() => ({
  text: document.activeElement ? document.activeElement.textContent.trim() : '',
  cls: document.activeElement ? document.activeElement.className : ''
}));
note('Tab reaches every category chip, skin-tone button and the Clear button',
  catStops.join('|') === 'All|Faces|Hands|Nature|Food|Objects|Symbols'
    && tabStops[0] === 'Skin tone: Default' && tabStops[5] === 'Skin tone: Dark'
    && clearFocus.text === 'Clear' && /aurora-chars-clear/.test(clearFocus.cls),
  JSON.stringify({ catStops, tabStops, clearFocus }));
await closeEmoji();

await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.fill('.aurora-popover .aurora-chars-search', 'party');
await p.keyboard.press('Escape');
const escCleared = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    open: !!pop,
    value: pop ? pop.querySelector('.aurora-chars-search').value : null,
    visible: pop ? [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length : 0
  };
});
note('Escape in a non-empty search clears it and keeps the picker open',
  escCleared.open && escCleared.value === '' && escCleared.visible === 250, JSON.stringify(escCleared));
await p.keyboard.press('Escape');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const escClosed = await p.evaluate(() => !document.querySelector('.aurora-popover'));
note('Escape on an empty search closes the picker', escClosed, String(escClosed));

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
  const head = rect(pop.querySelector('.aurora-chars-head'));
  pop.scrollTop = labelFor('Emoji').offsetTop + 40;
  const insideEmoji = { search: rect(search), head: rect(pop.querySelector('.aurora-chars-head')), label: rect(labelFor('Emoji')), scrollTop: pop.scrollTop };
  pop.scrollTop = pop.scrollHeight;
  const insideSpecial = { search: rect(search), head: rect(pop.querySelector('.aurora-chars-head')), label: rect(labels[labels.length - 1]), scrollTop: pop.scrollTop };
  return { overflow, height: pop.clientHeight, head: head.height, insideEmoji, insideSpecial };
});
const stickyShown = (part, h, needsStick) => part.search.top >= 0 && part.head.top >= 0
  && part.label.top >= part.head.bottom - 1 && (!needsStick || part.label.top - part.head.bottom <= 2)
  && part.label.bottom <= h;
note('the search field and group labels stay visible while the picker scrolls',
  sticky.overflow > 0 && sticky.insideEmoji.scrollTop > 0 && sticky.insideSpecial.scrollTop > sticky.insideEmoji.scrollTop
    && stickyShown(sticky.insideEmoji, sticky.height, true) && stickyShown(sticky.insideSpecial, sticky.height, false),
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

// The panel follows its button inside a scrolling container and closes when the button leaves the view.
await setViewport(1280, 800);
await closeEmoji();
await p.evaluate(() => {
  const box = document.createElement('div');
  box.id = 'scroll-test';
  box.style.cssText = 'position:fixed;top:0;left:0;width:220px;height:300px;overflow:auto;z-index:99999;background:#fff;';
  const inner = document.createElement('div');
  inner.style.cssText = 'position:relative;height:900px;';
  const btn = document.createElement('button');
  btn.id = 'scroll-anchor';
  btn.textContent = 'anchor';
  btn.style.cssText = 'position:absolute;top:120px;left:10px;';
  inner.appendChild(btn);
  box.appendChild(inner);
  document.body.appendChild(box);
  const e = window.auroraEditors.top;
  const content = e._charPopover();
  e._openPopover_(btn, content, { label: 'emoji', panelRole: 'group' });
});
await p.waitForSelector('.aurora-popover .aurora-chars');
const gapNow = () => p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const btn = document.getElementById('scroll-anchor');
  if (!pop || !btn) return null;
  return Math.round(pop.getBoundingClientRect().top - btn.getBoundingClientRect().bottom);
});
const gapBefore = await gapNow();
await p.evaluate(() => { document.getElementById('scroll-test').scrollTop = 40; });
await p.waitForTimeout(120);
const gapAfter = await gapNow();
note('the picker follows its button when a container scrolls',
  gapBefore === 4 && gapAfter === 4, JSON.stringify({ gapBefore, gapAfter }));
await p.evaluate(() => { document.getElementById('scroll-test').scrollTop = 200; });
await p.waitForTimeout(120);
const scrolledAway = await p.evaluate(() => !document.querySelector('.aurora-popover'));
note('the picker closes when its button scrolls out of view', scrolledAway, String(scrolledAway));
await p.evaluate(() => { const box = document.getElementById('scroll-test'); if (box) box.remove(); });

// Typing a letter on a focused character jumps back to the search field.
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.keyboard.press('ArrowDown');
const gridFocus = await activeLabel();
await p.keyboard.press('p');
const typedSearch = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const search = pop.querySelector('.aurora-chars-search');
  return {
    searchFocused: document.activeElement === search,
    value: search.value,
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('typing a letter on a character moves focus to the search field with that letter',
  gridFocus === 'Party popper' && typedSearch.searchFocused && typedSearch.value === 'p'
    && /^\d+ matches$/.test(typedSearch.count), JSON.stringify({ gridFocus, typedSearch }));
await p.keyboard.press('Escape');
await closeEmoji();

// German search keywords and newer emoji.
await p.evaluate(() => { window.auroraEditors.top.options.lang = 'de'; });
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.fill('.aurora-popover .aurora-chars-search', 'glücklich');
const germanSearch = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    matches: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')),
    newer: ['Schmelzendes Gesicht', 'Discokugel', 'Qualle'].filter((name) => pop.querySelector('.aurora-char[aria-label="' + name + '"]'))
  };
});
note('German keywords find emoji and newer emoji are present',
  germanSearch.matches.includes('Grinsendes Gesicht') && germanSearch.newer.length === 3, JSON.stringify(germanSearch));
await p.fill('.aurora-popover .aurora-chars-search', 'lachelndes');
const accentSearch = await p.evaluate(() => [...document.querySelectorAll('.aurora-popover .aurora-char')]
  .filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')));
await p.fill('.aurora-popover .aurora-chars-search', 'lache\u0308lndes');
const decomposedSearch = await p.evaluate(() => [...document.querySelectorAll('.aurora-popover .aurora-char')]
  .filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')));
note('emoji search ignores accents in composed and decomposed input',
  accentSearch.includes('Lächelndes Gesicht mit Herzaugen') && decomposedSearch.includes('Lächelndes Gesicht mit Herzaugen'),
  JSON.stringify({ accentSearch: accentSearch.slice(0, 3), decomposedSearch: decomposedSearch.slice(0, 3) }));
await p.fill('.aurora-popover .aurora-chars-search', '');
await p.evaluate(() => { window.auroraEditors.top.options.lang = 'en'; });
await closeEmoji();

// Shortcodes and category filters narrow the emoji list.
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.fill('.aurora-popover .aurora-chars-search', ':thumbs_up:');
const shortcode = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')),
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('emoji search accepts shortcodes such as :thumbs_up:',
  shortcode.visible[0] === 'Thumbs up' && /^\d+ match(?:es)?$/.test(shortcode.count),
  JSON.stringify(shortcode));
await p.fill('.aurora-popover .aurora-chars-search', ':smile:');
const smileCode = await p.evaluate(() => [...document.querySelectorAll('.aurora-popover .aurora-char')]
  .filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')));
note('emoji shortcodes with words rank matching names and keywords',
  smileCode.includes('Grinning face') && smileCode.includes('Smiling face with smiling eyes'),
  smileCode.slice(0, 5).join(' | '));
await p.fill('.aurora-popover .aurora-chars-search', '');
const category = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const buttons = [...pop.querySelectorAll('.aurora-chars-cat')];
  const faces = buttons.find((b) => b.textContent.trim() === 'Faces');
  faces.click();
  return {
    labels: buttons.map((b) => b.textContent.trim()),
    pressed: buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim()),
    group: pop.querySelector('.aurora-chars-cats').getAttribute('aria-label'),
    visible: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).map((b) => b.getAttribute('aria-label')),
    specialHidden: [...pop.querySelectorAll('.aurora-chars-group')].some((g) => g.hidden && g.textContent.includes('Special characters')),
    count: pop.querySelector('.aurora-chars-count').textContent.trim(),
    searchFocused: document.activeElement === pop.querySelector('.aurora-chars-search')
  };
});
note('category filters show one emoji group and update the match count',
  category.labels.join('|') === 'All|Faces|Hands|Nature|Food|Objects|Symbols'
    && category.pressed.join('|') === 'Faces' && category.group === 'Categories'
    && category.visible.includes('Grinning face') && !category.visible.includes('Thumbs up')
    && category.specialHidden && /^\d+ match(?:es)?$/.test(category.count) && category.searchFocused,
  JSON.stringify(category));
const catReset = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const special = [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden)
    .filter((b) => b.getAttribute('aria-label') === 'En dash').length;
  pop.querySelector('.aurora-chars-cat[data-cat="all"]').click();
  return {
    buttons: [...pop.querySelectorAll('.aurora-char')].filter((b) => !b.hidden).length,
    special: special,
    count: pop.querySelector('.aurora-chars-count').textContent.trim(),
    allPressed: pop.querySelector('.aurora-chars-cat[data-cat="all"]').getAttribute('aria-pressed')
  };
});
note('All restores every emoji and symbol',
  catReset.buttons === 250 && catReset.special === 0 && catReset.count === '' && catReset.allPressed === 'true',
  JSON.stringify(catReset));
await closeEmoji();

// Skin tones: one labelled group of six choices; tone-capable emoji change, other characters stay.
await p.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Start.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange();
  r.setStart(t, t.length);
  r.collapse(true);
  e._setSelectionRange(r);
});
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const toneInfo = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const buttons = [...pop.querySelectorAll('.aurora-chars-tone button')];
  return {
    labels: buttons.map((b) => b.getAttribute('aria-label')),
    pressed: buttons.map((b) => b.getAttribute('aria-pressed')),
    group: pop.querySelector('.aurora-chars-tone').getAttribute('aria-label'),
    thumbs: pop.querySelector('.aurora-char[aria-label="Thumbs up"]').textContent,
    party: pop.querySelector('.aurora-char[aria-label="Party popper"]').textContent,
    heart: pop.querySelector('.aurora-char[aria-label="Heart hands"]').textContent,
    newerHands: ['Heart hands', 'Hand with index finger and thumb crossed', 'Rightwards hand',
      'Leftwards hand', 'Palm down hand', 'Palm up hand'].filter((name) => pop.querySelector('.aurora-char[aria-label="' + name + '"]')).length
  };
});
note('the picker offers six skin tones as a labelled group',
  toneInfo.labels.length === 6 && toneInfo.group === 'Skin tone'
    && toneInfo.labels[0] === 'Skin tone: Default' && toneInfo.labels[3] === 'Skin tone: Medium'
    && toneInfo.pressed[0] === 'true' && toneInfo.thumbs === '👍' && toneInfo.party === '🎉',
  JSON.stringify(toneInfo));
note('newer tone-capable hand emoji are in the picker', toneInfo.heart === '🫶' && toneInfo.newerHands === 6,
  JSON.stringify({ heart: toneInfo.heart, newerHands: toneInfo.newerHands }));
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Medium"]');
const toned = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const buttons = [...pop.querySelectorAll('.aurora-chars-tone button')];
  return {
    searchFocused: document.activeElement === pop.querySelector('.aurora-chars-search'),
    pressed: buttons.map((b) => b.getAttribute('aria-pressed')),
    thumbs: pop.querySelector('.aurora-char[aria-label="Thumbs up"]').textContent,
    party: pop.querySelector('.aurora-char[aria-label="Party popper"]').textContent,
    heart: pop.querySelector('.aurora-char[aria-label="Heart hands"]').textContent
  };
});
note('choosing a skin tone updates tone-capable emoji and keeps focus in the search field',
  toned.searchFocused && toned.pressed[3] === 'true' && toned.pressed[0] === 'false'
    && toned.thumbs === '👍🏽' && toned.party === '🎉' && toned.heart === '🫶🏽',
  JSON.stringify(toned));
await p.fill('.aurora-popover .aurora-chars-search', 'thumbs up');
await p.click('.aurora-popover .aurora-char[aria-label="Thumbs up"]');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const tonedInserted = await p.evaluate(() => {
  const e = window.auroraEditors.top;
  return { text: e.editable.querySelector('p').textContent, recent: localStorage.getItem('auroradocs.recent-chars') };
});
note('the toned character is inserted and remembered',
  tonedInserted.text === 'Start.👍🏽' && JSON.parse(tonedInserted.recent)[0] === '👍🏽', JSON.stringify(tonedInserted));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const tonedRecent = await p.evaluate(() => {
  const first = document.querySelector('.aurora-popover .aurora-char');
  return { text: first.textContent, label: first.getAttribute('aria-label') };
});
note('a recently used toned character shows in the recent group',
  tonedRecent.text === '👍🏽' && tonedRecent.label === 'Thumbs up', JSON.stringify(tonedRecent));
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Default"]');
const resetTone = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    recent: pop.querySelector('.aurora-char').textContent,
    thumbs: pop.querySelector('.aurora-char[aria-label="Thumbs up"]').textContent
  };
});
note('choosing Default resets a recently used toned character to its base',
  resetTone.recent === '👍' && resetTone.thumbs === '👍', JSON.stringify(resetTone));
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Light"]');
const vs16Tone = await p.evaluate(() => document.querySelector('.aurora-popover .aurora-char[aria-label="Victory hand"]').textContent);
note('a tone on a character with a variation selector adds no extra selector',
  vs16Tone === '✌🏻' && !vs16Tone.endsWith('\uFE0F'), JSON.stringify(vs16Tone));
await closeEmoji();
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const remembered = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const buttons = [...pop.querySelectorAll('.aurora-chars-tone button')];
  const marks = [...pop.querySelectorAll('.aurora-char[aria-label="Thumbs up"]')];
  return {
    pressed: buttons.map((b) => b.getAttribute('aria-pressed')),
    recentFirst: marks[0].textContent,
    thumbs: marks[marks.length - 1].textContent
  };
});
note('the chosen skin tone is remembered on the next open',
  remembered.pressed[1] === 'true' && remembered.recentFirst === '👍🏻' && remembered.thumbs === '👍🏻',
  JSON.stringify(remembered));
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Default"]');
await closeEmoji();
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const rememberedDefault = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const marks = [...pop.querySelectorAll('.aurora-char[aria-label="Thumbs up"]')];
  return {
    pressed: [...pop.querySelectorAll('.aurora-chars-tone button')].map((b) => b.getAttribute('aria-pressed')),
    thumbs: marks[marks.length - 1].textContent
  };
});
note('Default is remembered too', rememberedDefault.pressed[0] === 'true' && rememberedDefault.thumbs === '👍', JSON.stringify(rememberedDefault));
const cleared = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const btn = pop.querySelector('.aurora-chars-clear');
  const had = !!btn;
  if (btn) btn.click();
  const undo = pop.querySelector('.aurora-chars-undo');
  return {
    had,
    groups: [...pop.querySelectorAll('.aurora-chars-grid')].map((g) => g.getAttribute('aria-label')),
    stored: localStorage.getItem('auroradocs.recent-chars'),
    searchFocused: document.activeElement === pop.querySelector('.aurora-chars-search'),
    undoVisible: undo ? !undo.hidden : false,
    undoText: undo ? undo.textContent.trim() : ''
  };
});
note('Clear removes the recent group and the saved list',
  cleared.had && !cleared.groups.includes('Recently used') && cleared.stored === null && cleared.searchFocused
    && cleared.undoVisible && cleared.undoText === 'Undo',
  JSON.stringify(cleared));
await p.fill('.aurora-popover .aurora-chars-search', 'party');
const searchCount = await p.evaluate(() => document.querySelector('.aurora-popover .aurora-chars-count').textContent.trim());
const undone = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const undo = pop.querySelector('.aurora-chars-undo');
  if (undo) undo.click();
  return {
    groups: [...pop.querySelectorAll('.aurora-chars-grid')].map((g) => g.getAttribute('aria-label')),
    stored: localStorage.getItem('auroradocs.recent-chars'),
    undoHidden: undo ? undo.hidden : false,
    searchFocused: document.activeElement === pop.querySelector('.aurora-chars-search'),
    count: pop.querySelector('.aurora-chars-count').textContent.trim()
  };
});
note('Undo clear restores the recent group and keeps the active search count',
  undone.groups.includes('Recently used') && undone.stored !== null && undone.undoHidden
    && undone.searchFocused && undone.count === searchCount && /^\d+ match(?:es)?$/.test(undone.count),
  JSON.stringify({ searchCount, undone }));
await p.fill('.aurora-popover .aurora-chars-search', '');
await p.evaluate(() => {
  const b = [...document.querySelectorAll('.aurora-popover .aurora-char-recent')].pop();
  if (b) b.focus();
});
const recentBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('auroradocs.recent-chars') || '[]'));
await p.keyboard.press('Delete');
const oneRemoved = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const undo = pop.querySelector('.aurora-chars-undo');
  return {
    stored: JSON.parse(localStorage.getItem('auroradocs.recent-chars') || '[]'),
    recentCount: pop.querySelectorAll('.aurora-char-recent').length,
    focusedRecent: !!(document.activeElement && document.activeElement.classList.contains('aurora-char-recent')),
    focusedLabel: document.activeElement ? document.activeElement.getAttribute('aria-label') : '',
    status: pop.querySelector('.aurora-chars-status').textContent,
    undoVisible: undo ? !undo.hidden : false
  };
});
note('Delete removes one recent item, keeps focus on the next item and announces it',
  recentBefore.length === 2 && oneRemoved.stored.length === 1 && oneRemoved.recentCount === 1
    && oneRemoved.stored[0] === recentBefore[0] && oneRemoved.focusedRecent
    && oneRemoved.focusedLabel === 'Thumbs up' && /removed/.test(oneRemoved.status) && oneRemoved.undoVisible,
  JSON.stringify({ recentBefore, oneRemoved }));
const removeUndone = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  pop.querySelector('.aurora-chars-undo').click();
  return {
    stored: JSON.parse(localStorage.getItem('auroradocs.recent-chars') || '[]'),
    recent: [...pop.querySelectorAll('.aurora-char-recent')].map((b) => b.getAttribute('aria-label')),
    undoHidden: pop.querySelector('.aurora-chars-undo').hidden,
    searchFocused: document.activeElement === pop.querySelector('.aurora-chars-search')
  };
});
note('Undo restores a removed recent item at its old position',
  removeUndone.stored.join('|') === recentBefore.join('|')
    && removeUndone.recent.join('|') === 'Thumbs up|Party popper' && removeUndone.undoHidden && removeUndone.searchFocused,
  JSON.stringify({ recentBefore, removeUndone }));
const touchRemove = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const toggle = pop.querySelector('.aurora-chars-remove');
  toggle.click();
  const pressed = toggle.getAttribute('aria-pressed');
  const first = pop.querySelector('.aurora-char-recent');
  const label = first.getAttribute('aria-label');
  first.click();
  return {
    pressed,
    label,
    stored: JSON.parse(localStorage.getItem('auroradocs.recent-chars') || '[]'),
    recent: [...pop.querySelectorAll('.aurora-char-recent')].map((b) => b.getAttribute('aria-label')),
    stillMode: toggle.getAttribute('aria-pressed'),
    focusedRecent: !!(document.activeElement && document.activeElement.classList.contains('aurora-char-recent'))
  };
});
note('the Remove toggle lets a touch user remove one recent item and keeps focus',
  touchRemove.pressed === 'true' && touchRemove.label === 'Thumbs up'
    && touchRemove.stored.join('|') === '🎉' && touchRemove.recent.join('|') === 'Party popper'
    && touchRemove.stillMode === 'true' && touchRemove.focusedRecent,
  JSON.stringify(touchRemove));
await closeEmoji();

// A host can keep the tone and recent list under its own storage prefix.
await p.evaluate(() => {
  localStorage.removeItem('test-prefix.emoji-tone');
  localStorage.removeItem('test-prefix.recent-chars');
  window.auroraEditors.top.options.charStoragePrefix = 'test-prefix';
});
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Light"]');
await p.fill('.aurora-popover .aurora-chars-search', 'party');
await p.click('.aurora-popover .aurora-char[aria-label="Party popper"]');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const prefixed = await p.evaluate(() => ({
  tone: localStorage.getItem('test-prefix.emoji-tone'),
  recent: localStorage.getItem('test-prefix.recent-chars'),
  sharedTone: localStorage.getItem('auroradocs.emoji-tone')
}));
note('a storage prefix scopes the tone and recent keys',
  prefixed.tone === '🏻' && JSON.parse(prefixed.recent || '[]')[0] === '🎉' && prefixed.sharedTone !== '🏻',
  JSON.stringify(prefixed));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const prefixedRead = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const light = pop.querySelector('.aurora-chars-tone button[aria-label="Skin tone: Light"]');
  const recent = pop.querySelector('.aurora-char-recent');
  return { tone: light ? light.getAttribute('aria-pressed') : '', recent: recent ? recent.textContent : '' };
});
note('the picker reads the tone and recent list back from the custom prefix',
  prefixedRead.tone === 'true' && prefixedRead.recent === '🎉', JSON.stringify(prefixedRead));
await closeEmoji();
await p.evaluate(() => {
  localStorage.removeItem('test-prefix.emoji-tone');
  localStorage.removeItem('test-prefix.recent-chars');
  window.auroraEditors.top.options.charStoragePrefix = 'auroradocs';
});

// An empty or false prefix keeps the tone and recent list in memory and writes no storage keys.
await p.evaluate(() => {
  localStorage.removeItem('auroradocs.emoji-tone');
  localStorage.removeItem('auroradocs.recent-chars');
  const e = window.auroraEditors.top;
  e.options.charStoragePrefix = '';
  e._charRecent = [];
  e._charTone = undefined;
});
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
await p.click('.aurora-popover .aurora-chars-tone button[aria-label="Skin tone: Light"]');
await p.fill('.aurora-popover .aurora-chars-search', 'party');
await p.click('.aurora-popover .aurora-char:not(.aurora-char-recent)[aria-label="Party popper"]');
await p.waitForFunction(() => !document.querySelector('.aurora-popover'), null, { timeout: 3000 });
const noStore = await p.evaluate(() => ({
  tone: localStorage.getItem('auroradocs.emoji-tone'),
  recent: localStorage.getItem('auroradocs.recent-chars')
}));
await openEmoji();
await p.waitForSelector('.aurora-popover .aurora-chars');
const memoryOnly = await p.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  return {
    tone: pop.querySelector('.aurora-chars-tone button[aria-label="Skin tone: Light"]').getAttribute('aria-pressed'),
    recent: pop.querySelector('.aurora-char-recent') ? pop.querySelector('.aurora-char-recent').getAttribute('aria-label') : ''
  };
});
note('an empty storage prefix writes no keys and keeps tone and recent items in memory',
  noStore.tone === null && noStore.recent === null && memoryOnly.tone === 'true' && memoryOnly.recent === 'Party popper',
  JSON.stringify({ noStore, memoryOnly }));
await closeEmoji();
await p.evaluate(() => {
  window.auroraEditors.top.options.charStoragePrefix = 'auroradocs';
  window.auroraEditors.top._charRecent = [];
  window.auroraEditors.top._charTone = undefined;
});

// A touch screen gets 16px search text (no input zoom), six columns and 44px targets.
const touchCtx = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true });
const tp = await touchCtx.newPage();
const touchErrs = []; tp.on('pageerror', (e) => touchErrs.push(e.message));
await tp.goto(`${BASE}/index.html`, { waitUntil: 'load' });
await tp.waitForFunction(() => window.auroraEditors && window.auroraEditors.top, null, { timeout: 10000 });
await tp.evaluate(() => {
  const e = window.auroraEditors.top;
  e.setHTML('<p>Touch.</p>');
  e.focus();
  const t = e.editable.querySelector('p').firstChild;
  const r = document.createRange();
  r.setStart(t, t.length);
  r.collapse(true);
  e._setSelectionRange(r);
  e._saveSelectionForUI();
  e.runCommand('emoji');
});
await tp.waitForSelector('.aurora-popover .aurora-chars');
const touch = await tp.evaluate(() => {
  const pop = document.querySelector('.aurora-popover');
  const input = pop.querySelector('.aurora-chars-search');
  const chars = [...pop.querySelectorAll('.aurora-char')].slice(0, 3);
  const grid = pop.querySelector('.aurora-chars-grid');
  const rects = chars.map((b) => b.getBoundingClientRect());
  const pr = pop.getBoundingClientRect();
  return {
    coarse: matchMedia('(pointer: coarse)').matches,
    fontSize: getComputedStyle(input).fontSize,
    cols: getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length,
    minW: Math.min(...rects.map((r) => r.width)),
    minH: Math.min(...rects.map((r) => r.height)),
    fits: pr.left >= 0 && pr.right <= innerWidth && pop.scrollWidth <= pop.clientWidth
  };
});
note('on a touch screen the picker uses 16px search text, 44px targets and six columns',
  touch.coarse && touch.fontSize === '16px' && touch.cols === 6
    && touch.minW >= 44 && touch.minH >= 44 && touch.fits,
  JSON.stringify(touch));
note('no page errors on touch', touchErrs.length === 0, touchErrs.join(' | '));
await touchCtx.close();

note('no page errors', errs.length === 0, errs.join(' | '));
console.log(ok ? 'PASS emoji popup' : 'FAIL emoji popup');
await b.close(); process.exit(ok ? 0 : 1);
