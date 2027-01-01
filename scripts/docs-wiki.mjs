// Shared naming for the GitHub Wiki build.
//
// GitHub Wiki keeps every page as one Markdown file in the wiki repository root. The page name
// is also the address, so this map is the one place a documentation target gets its wiki name.
export const WIKI_PAGE_NAMES = {
  'docs.html': 'Home',
  'features.html': 'Features',
  'options.html': 'Options-Reference',
  'api.html': 'API-Reference',
  'files.html': 'Files-and-Sizes',
  'theming.html': 'Theming',
  'shortcuts.html': 'Keyboard-Shortcuts',
  'recipes.html': 'Recipes',
  'plugins.html': 'Plugins',
  'plugin-guide.html': 'Plugin-Guide',
  'plugin-reference.html': 'Plugin-Reference',
  'cms.html': 'Build-a-CMS',
  'cms-operations.html': 'Run-a-CMS',
  'examples.html': 'Examples',
  'builder.html': 'Build-a-Bundle',
  'save.html': 'Saving-and-Serving',
  'frameworks.html': 'Framework-Integration',
  'compatibility.html': 'Compatibility',
  'troubleshooting.html': 'Troubleshooting',
  'a11y.html': 'Accessibility-Testing',
  'a11y-statement.html': 'Accessibility-Statement',
  'migrating.html': 'Migrating-to-1.0',
  'translating.html': 'Translating',
  'quickstart-es.html': 'Quickstart-es',
  'quickstart-ar.html': 'Quickstart-ar',
  'changelog.html': 'Changelog',
  'security.html': 'Security-Notes',
  'security-deployment.html': 'Security-Policy-and-Deployment',
  'developing.html': 'Developing',
  'icons.html': 'Icons',
  'search.html': 'Search'
};

/** The wiki page name for one plugin. */
export const pluginPageName = (name) => 'Plugin-' + name;

/** The wiki page name for a documentation target or a plugin page target. */
export function wikiPageName(target) {
  if (WIKI_PAGE_NAMES[target]) return WIKI_PAGE_NAMES[target];
  const plugin = /^plugins\/([A-Za-z0-9_-]+)\/index\.html$/.exec(String(target || ''));
  if (plugin) return pluginPageName(plugin[1]);
  return String(target || 'Page')
    .replace(/\.html$/, '')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'Page';
}

/** The Markdown file name in the wiki folder. */
export function wikiFileName(target) {
  return wikiPageName(target) + '.md';
}

/** The live plugin example path under examples/, openable in a browser. */
export function pluginExamplePath(name) {
  return 'examples/plugins/' + name + '.html';
}
