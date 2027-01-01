// The documentation's page set, shared by the build and the checks.
//
// `DOC_PAGES` is the single order the navigation, the previous/next links and the search index are
// generated from. A page either has a Markdown `source` (rendered) or a `from` that says what the
// build generates it from (the plugin catalog, the examples gallery, the builder and search). A
// `menu` draws its navigation link inside that menu instead of in the bar; `oldTargets` keeps an
// address a renamed page used to answer on. `note` is the short aside the README page list puts in
// brackets after a page name, and `tableNote` the one the developer guide's table puts after its
// source, so both lists read like prose and still come from this one file.
export const DOC_PAGES = [
  { target: 'docs.html', source: 'README.md', title: 'Guide', label: 'Guide', note: 'this guide' },
  { target: 'features.html', source: 'docs/FEATURES.md', title: 'Features', label: 'Features' },
  { target: 'options.html', source: 'docs/OPTIONS.md', title: 'Options reference', label: 'Options' },
  { target: 'api.html', source: 'docs/API.md', title: 'API reference', label: 'API' },
  { target: 'files.html', source: 'docs/FILES.md', title: 'Files and sizes', label: 'Files', menu: 'More' },
  { target: 'theming.html', source: 'docs/THEMING.md', title: 'Theming', label: 'Theming', menu: 'More' },
  { target: 'shortcuts.html', source: 'docs/SHORTCUTS.md', title: 'Keyboard shortcuts', label: 'Shortcuts', menu: 'More' },
  { target: 'recipes.html', source: 'docs/RECIPES.md', title: 'Recipes', label: 'Recipes', menu: 'More' },
  { target: 'plugins.html', title: 'Plugins', label: 'Plugins', menu: 'Plugins', from: '`plugins/manifest.json` and the files on disk', note: 'with a page per plugin' },
  { target: 'plugin-guide.html', source: 'docs/PLUGINS.md', title: 'Plugin guide', label: 'Plugin guide', menu: 'Plugins' },
  { target: 'plugin-reference.html', source: 'docs/PLUGIN-REFERENCE.md', title: 'Plugin reference', label: 'Plugin reference', menu: 'Plugins' },
  { target: 'cms.html', source: 'docs/CMS.md', title: 'Build a CMS', label: 'CMS', menu: 'CMS', note: 'the CMS guide' },
  { target: 'cms-operations.html', source: 'docs/CMS-OPERATIONS.md', title: 'Run a CMS', label: 'CMS jobs', menu: 'CMS', note: 'the run and publish jobs' },
  { target: 'examples.html', title: 'Examples', label: 'Examples', from: 'the curated example list in `index.html`', note: 'the gallery of the example pages' },
  { target: 'builder.html', title: 'Build a bundle', label: 'Build', from: '`scripts/build-builder.mjs`',
    description: 'Pick the AuroraDocs plugins a page needs, see the real minified and compressed size, and copy the script tags.' },
  { target: 'save.html', source: 'docs/SAVE-ENDPOINTS.md', title: 'Saving and serving', label: 'Saving' },
  { target: 'frameworks.html', source: 'docs/FRAMEWORKS.md', title: 'Framework integration', label: 'Frameworks' },
  { target: 'compatibility.html', source: 'docs/COMPATIBILITY.md', title: 'Compatibility', label: 'Compatibility', menu: 'More' },
  { target: 'troubleshooting.html', source: 'docs/TROUBLESHOOTING.md', title: 'Troubleshooting', label: 'Troubleshooting', menu: 'More' },
  { target: 'a11y.html', source: 'docs/A11Y-TESTING.md', title: 'Accessibility testing', label: 'Accessibility', menu: 'More' },
  { target: 'a11y-statement.html', source: 'docs/A11Y-STATEMENT.md', title: 'Accessibility statement', label: 'Statement', menu: 'More' },
  { target: 'migrating.html', source: 'docs/MIGRATING.md', title: 'Migrating to 1.0', label: 'Migrating', menu: 'More' },
  { target: 'translating.html', source: 'docs/TRANSLATING.md', title: 'Translating', label: 'Translating', menu: 'More' },
  { target: 'quickstart-es.html', source: 'docs/QUICKSTART-ES.md', title: 'Guía rápida (español)', label: 'Español', menu: 'More' },
  { target: 'quickstart-ar.html', source: 'docs/QUICKSTART-AR.md', title: 'دليل البدء (العربية)', label: 'العربية', menu: 'More' },
  { target: 'changelog.html', source: 'CHANGELOG.md', title: 'Changelog', label: 'Changelog', menu: 'More' },
  { target: 'security.html', source: 'SECURITY-NOTES.md', title: 'Security notes', label: 'Security', menu: 'More' },
  { target: 'security-deployment.html', source: 'SECURITY.md', title: 'Security policy and deployment', label: 'Deployment security', menu: 'More' },
  { target: 'developing.html', source: 'docs/DEVELOPING.md', title: 'Developing AuroraDocs', label: 'Developing', menu: 'More', tableNote: 'this page' },
  { target: 'icons.html', title: 'Icons', label: 'Icons', menu: 'More', from: '`icons/names.json` and `icons/*.svg`', note: 'the full icon set',
    description: 'Browse every editor and plugin icon, its name, owner and right-to-left mirror flag.' },
  { target: 'search.html', title: 'Search', label: 'Search', from: 'the page manifest and the headings of each source page',
    description: 'Search every section of the AuroraDocs documentation in the browser, with no request.' }
];

const escapeText = (text) => String(text).replace(/[&<>"]/g, (ch) => '&#' + ch.charCodeAt(0) + ';');

/**
 * The navigation bar's links, in drawing order, with the current page and its menu marked. The
 * caller adds the brand and any extra links. Every page target in the manifest appears once.
 */
export function navigation(current) {
  const link = (page) => '<a href="' + page.target + '"' +
    (page.target === current ? ' aria-current="page"' : '') + '>' + escapeText(page.label) + '</a>';
  const currentPage = DOC_PAGES.find((page) => page.target === current);
  const items = [];
  for (const page of DOC_PAGES) {
    if (!page.menu) { items.push(link(page)); continue; }
    const members = DOC_PAGES.filter((other) => other.menu === page.menu);
    if (page !== members[members.length - 1]) continue;
    items.push('<details><summary' +
      (currentPage && page.menu === currentPage.menu ? ' aria-current="true"' : '') + '>' +
      escapeText(page.menu) + '</summary><div>' + members.map(link).join('') + '</div></details>');
  }
  return items.join('');
}

/**
 * Problems with the page set that a build must refuse: a target that is not a page name, a repeated
 * target, a missing title, label or source, and an old address that is repeated or still a page.
 * A missing source file is the caller's check, because this module does not read the disk.
 */
// Root files the docs build must not name as a page target: the editor demo and the playground page
// are hand-written, and the not-found page is written by the same build.
const RESERVED = new Set(['index.html', 'playground.html', '404.html']);

/** The problems in a page list; the default is the one the build uses. */
export function pageProblems(pages = DOC_PAGES) {
  const problems = [];
  const targets = new Set();
  const old = new Map();
  for (const page of pages) {
    if (!/^[a-z0-9-]+\.html$/.test(page.target)) {
      problems.push(String(page.target) + ': the target must be a .html file name at the root');
    }
    // A page target that matches a file the project ships, or that another build writes, would
    // replace it: the demo and the not-found page are not documentation pages.
    if (RESERVED.has(page.target)) {
      problems.push(page.target + ': the project ships this file, or another build writes it');
    }
    if (targets.has(page.target)) problems.push(page.target + ': the target appears twice');
    targets.add(page.target);
    if (!page.title) problems.push(page.target + ': no title');
    if (!page.label) problems.push(page.target + ': no navigation label');
    if (!page.source && !page.from) problems.push(page.target + ': no source or from');
    if (page.menu !== undefined && !page.menu.trim()) problems.push(page.target + ': an empty menu name');
    for (const target of page.oldTargets || []) {
      if (!/^[a-z0-9-]+\.html$/.test(target)) {
        problems.push(page.target + ': old target ' + target + ' is not a .html file name');
      }
      if (old.has(target)) problems.push(target + ': an old target of ' + old.get(target) + ' and ' + page.target);
      old.set(target, page.target);
    }
  }
  for (const target of old.keys()) if (targets.has(target)) problems.push(target + ': an old target is still a page');
  return problems;
}

/** Plugin pages are generated from the manifest into the plugin's own folder. */
export const pluginPage = (name) => 'plugins/' + name + '/index.html';

// Where each plugin's documentation lives in docs/API.md is the manifest's `api` field, so the
// plugin page and the manifest cannot disagree about it.
