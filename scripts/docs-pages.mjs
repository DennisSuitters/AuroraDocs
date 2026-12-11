// The documentation's page set, shared by the build and the checks.
//
// `DOC_PAGES` is the single order the navigation, the previous/next links and the search index are
// generated from. A page either has a Markdown `source` (rendered) or is built by `build-docs.mjs`
// (the plugin catalog, the examples gallery, the builder and search).
export const DOC_PAGES = [
  { target: 'docs.html', source: 'README.md', title: 'Guide', label: 'Guide' },
  { target: 'features.html', source: 'docs/FEATURES.md', title: 'Features', label: 'Features' },
  { target: 'options.html', source: 'docs/OPTIONS.md', title: 'Options reference', label: 'Options' },
  { target: 'api.html', source: 'docs/API.md', title: 'API reference', label: 'API' },
  { target: 'files.html', source: 'docs/FILES.md', title: 'Files and sizes', label: 'Files' },
  { target: 'theming.html', source: 'docs/THEMING.md', title: 'Theming', label: 'Theming' },
  { target: 'shortcuts.html', source: 'docs/SHORTCUTS.md', title: 'Keyboard shortcuts', label: 'Shortcuts' },
  { target: 'recipes.html', source: 'docs/RECIPES.md', title: 'Recipes', label: 'Recipes' },
  { target: 'plugins.html', title: 'Plugins', label: 'Plugins' },
  { target: 'plugin-guide.html', source: 'docs/PLUGINS.md', title: 'Plugin guide', label: 'Plugin guide' },
  { target: 'plugin-reference.html', source: 'docs/PLUGIN-REFERENCE.md', title: 'Plugin reference', label: 'Plugin reference' },
  { target: 'cms.html', source: 'docs/CMS.md', title: 'Build a CMS', label: 'CMS' },
  { target: 'cms-operations.html', source: 'docs/CMS-OPERATIONS.md', title: 'Run a CMS', label: 'CMS jobs' },
  { target: 'examples.html', title: 'Examples', label: 'Examples' },
  { target: 'builder.html', title: 'Build a bundle', label: 'Build' },
  { target: 'save.html', source: 'docs/SAVE-ENDPOINTS.md', title: 'Saving and serving', label: 'Saving' },
  { target: 'frameworks.html', source: 'docs/FRAMEWORKS.md', title: 'Framework integration', label: 'Frameworks' },
  { target: 'compatibility.html', source: 'docs/COMPATIBILITY.md', title: 'Compatibility', label: 'Compatibility' },
  { target: 'troubleshooting.html', source: 'docs/TROUBLESHOOTING.md', title: 'Troubleshooting', label: 'Troubleshooting' },
  { target: 'a11y.html', source: 'docs/A11Y-TESTING.md', title: 'Accessibility testing', label: 'Accessibility' },
  { target: 'a11y-statement.html', source: 'docs/A11Y-STATEMENT.md', title: 'Accessibility statement', label: 'Statement' },
  { target: 'migrating.html', source: 'docs/MIGRATING.md', title: 'Migrating to 1.0', label: 'Migrating' },
  { target: 'translating.html', source: 'docs/TRANSLATING.md', title: 'Translating', label: 'Translating' },
  { target: 'changelog.html', source: 'CHANGELOG.md', title: 'Changelog', label: 'Changelog' },
  { target: 'security.html', source: 'SECURITY-NOTES.md', title: 'Security notes', label: 'Security' },
  { target: 'developing.html', source: 'docs/DEVELOPING.md', title: 'Developing AuroraDocs', label: 'Developing' },
  { target: 'search.html', title: 'Search', label: 'Search' }
];

// The navigation bar groups these pages behind menus, so the row stays short on a phone. A group is
// drawn at the position of its last page in the list above, so "More" sits near the end. A page that
// is not named here is a plain link.
export const NAV_GROUPS = [
  { label: 'Plugins', targets: ['plugins.html', 'plugin-guide.html', 'plugin-reference.html'] },
  { label: 'CMS', targets: ['cms.html', 'cms-operations.html'] },
  { label: 'More', targets: ['files.html', 'theming.html', 'shortcuts.html', 'recipes.html',
    'compatibility.html', 'troubleshooting.html', 'a11y.html', 'a11y-statement.html',
    'migrating.html', 'translating.html', 'changelog.html', 'security.html', 'developing.html'] }
];

/** The navigation group that holds a page target, or undefined for a plain link. */
export const navGroupOf = (target) => NAV_GROUPS.find((group) => group.targets.includes(target));

const escapeText = (text) => String(text).replace(/[&<>"]/g, (ch) => '&#' + ch.charCodeAt(0) + ';');

/**
 * The navigation bar's links, in drawing order, with the current page and its menu marked. The
 * caller adds the brand and any extra links. Every page target in the manifest appears once.
 */
export function navigation(current) {
  const link = (page) => '<a href="' + page.target + '"' +
    (page.target === current ? ' aria-current="page"' : '') + '>' + escapeText(page.label) + '</a>';
  const groupOfCurrent = navGroupOf(current);
  const items = [];
  for (const page of DOC_PAGES) {
    const group = navGroupOf(page.target);
    if (!group) { items.push(link(page)); continue; }
    const members = DOC_PAGES.filter((other) => navGroupOf(other.target) === group);
    if (page !== members[members.length - 1]) continue;
    items.push('<details><summary' + (group === groupOfCurrent ? ' aria-current="true"' : '') + '>' +
      escapeText(group.label) + '</summary><div>' + members.map(link).join('') + '</div></details>');
  }
  return items.join('');
}

/** Plugin pages are generated from the manifest into the plugin's own folder. */
export const pluginPage = (name) => 'plugins/' + name + '/index.html';

// Where each plugin's documentation lives in docs/API.md is the manifest's `api` field, so the
// plugin page and the manifest cannot disagree about it.
