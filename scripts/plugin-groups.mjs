// The plugin picker is one list of 36 names, which makes the related ones hard to compare.
// This is the UI grouping only: each plugin stays its own file, manifest entry and API. The
// builder shows a heading per group, and the coverage check in test/plugin-manifest.mjs fails if a
// plugin is missing here or listed twice.
export const GROUPS = [
  {
    name: 'CMS content',
    about: 'Templates, reusable blocks, media, metadata, language versions and publishing state.',
    plugins: ['templates', 'snippets', 'content-meta', 'media-library', 'media-files',
      'content-links', 'translations', 'relations', 'workflow', 'publish-queue', 'slug-history',
      'gallery'],
  },
  {
    name: 'Structure and review',
    about: 'Navigate, outline and annotate the document.',
    plugins: ['toc', 'outline', 'blocks', 'comments', 'track-changes', 'revisions',
      'version-compare', 'cross-references', 'section-numbers', 'citations', 'document-index',
      'table-of-figures', 'table-of-authorities'],
  },
  {
    name: 'Links and quality',
    about: 'Checks that run on the content before it is published.',
    plugins: ['seo', 'a11y-check', 'link-check', 'link-suggest', 'spellcheck', 'limit', 'sitemap',
      'style-check'],
  },
  {
    name: 'Editing tools',
    about: 'Formatting, pasting and small authoring helpers.',
    plugins: ['office-paste', 'spreadsheet-paste', 'class-menu', 'cell-style', 'direction',
      'google-fonts', 'code-lang', 'footnotes', 'math', 'mention', 'markdown', 'docx', 'checklist',
      'merge-fields', 'callouts', 'collapsible', 'chart', 'glossary', 'lorem-ipsum',
      'code-highlight', 'document-properties', 'special-chars', 'tabs', 'anchors',
      'watermark', 'qr-code', 'timeline', 'reading-time', 'text-to-speech', 'sign-off',
      'dictation', 'data-table', 'image-annotate', 'audio-note'],
  },
  {
    name: 'Publishing and collaboration',
    about: 'Server-backed or stateful features around the document.',
    plugins: ['collab', 'offline', 'forms', 'preview', 'ebook-export', 'print-layout'],
  },
  {
    name: 'Utilities and examples',
    about: 'Theme, map, slash menu and the reference plugin.',
    plugins: ['theme-select', 'map', 'slash', 'example'],
  },
];

const BY_NAME = new Map();
for (const group of GROUPS) {
  for (const name of group.plugins) {
    if (BY_NAME.has(name)) throw new Error('plugin-groups: ' + name + ' is listed twice');
    BY_NAME.set(name, group);
  }
}

/**
 * Presets for the bundle builder. The authoring plugins were added as a set, but the picker is a
 * flat list of groups, so nothing there says which ones go together. A preset selects exactly its
 * plugins (and what they need) and clears the rest, so the size it reports is the set's size.
 */
export const PRESETS = [
  {
    id: 'authoring',
    label: 'Authoring set',
    about: 'Compare, cite, chart and export one document: the authoring plugins added together.',
    plugins: ['version-compare', 'cross-references', 'citations', 'merge-fields', 'callouts',
      'collapsible', 'chart', 'glossary', 'code-highlight', 'document-properties', 'style-check',
      'ebook-export', 'lorem-ipsum'],
  },
];

export function groupOf(name) {
  const group = BY_NAME.get(name);
  if (!group) throw new Error('plugin-groups: ' + name + ' has no UI group');
  return group;
}

/** Group names in display order, each with the plugin names that belong to it. */
export function grouped(names) {
  const wanted = new Set(names);
  for (const name of wanted) groupOf(name);
  return GROUPS.map((group) => ({
    name: group.name,
    about: group.about,
    plugins: group.plugins.filter((name) => wanted.has(name)),
  })).filter((group) => group.plugins.length);
}
