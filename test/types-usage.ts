// Type-level usage of the public API. `npm run typecheck` compiles this with tsc --strict.
import AuroraDocs, {
  AuroraDocs as Named, AuroraCitationStyle, AuroraDocumentIndexEntry, AuroraFigureEntry,
  AuroraFormsPluginApi, AuroraPasteContext, AuroraPlugin, AuroraPrintLayoutState
} from '../index';
import AuroraToasts, { AuroraToastManager } from 'aurora-toasts';
import toastr, { AuroraToastr } from 'aurora-toasts/toastr';

const editor: AuroraDocs = await AuroraDocs.create('#editor', {
  theme: 'dark',
  placement: 'top',
  toolbarMenus: true,
  toolbarStyle: 'text',
  lang: 'de',
  plugins: ['markdown'],
  pluginOptions: {
    markdown: { liveConvert: true, allowHtml: false },
    limit: { mode: 'words', max: 500 },
    'document-index': { heading: 'Index' },
    'table-of-figures': { includeFigures: true, includeTables: true, figuresHeading: null, tablesHeading: 'Tables' },
    gallery: {
      index: 'plugins/media-library/content/index.json',
      items: [{ id: 'one', name: 'One', src: 'one.jpg', alt: 'One', caption: 'First', width: 640, height: 480 }]
    },
    'print-layout': { pageSize: 'A4', margin: '18mm', header: '{title}', footer: null, pageNumbers: true, title: true },
    printLayout: { margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' } },
    'section-numbers': { maxLevel: 3, separator: '.', prefix: '', suffix: ' ' },
    sectionNumbers: { maxLevel: 2 },
    citations: { style: 'apa' },
    forms: { builderUrl: '/chunks/forms-builder.js', submit: 'event', privacy: 'strict' },
    templates: { emailUrl: '/chunks/templates-email.js', brandColor: '#0a7f5a' }
  },
  search: { enabled: true },
  wordcount: { chars: true, selection: false, onCount: (stats) => stats.words },
  imageResize: { minSize: 32, step: 15 },
  imageSlots: { onPick: (name, url, ref) => name + url + ref },
  altPrompt: { fileName: false },
  save: { url: '/save', method: 'POST', field: 'content' },
  dialog: { engine: 'auto', openTransition: 'slide-up', duration: 200 }
});

// @ts-expect-error an unknown theme is a mistake the types should catch
AuroraDocs.create('#editor', { theme: 'neon' });


const created: Named = new AuroraDocs('#host', { initialContent: '<p>Hi</p>' }) as Named;
const many: AuroraDocs = await AuroraDocs.create(document.querySelectorAll('.editor') as NodeListOf<HTMLElement>);
const listed: AuroraDocs = await AuroraDocs.create(['#a', document.createElement('div')], [
  { theme: 'dark' },
  { initOnVisible: true, label: 'Second' }
]);
const byElement: AuroraDocs = await AuroraDocs.create('.editor', (element, index) => ({
  label: element.id + ':' + index,
  initOnVisible: true
}));
const named: AuroraDocs | null = AuroraDocs.get('#a');
const all: AuroraDocs[] = AuroraDocs.instances();
const thisCall: AuroraDocs[] = await AuroraDocs.createAll('#a, #b', { theme: 'dark' });
const perElement: AuroraDocs[] = await AuroraDocs.createAll(
  document.querySelectorAll('.editor') as NodeListOf<HTMLElement>,
  (element, index) => ({ label: element.id + ':' + index })
);
const newest: AuroraDocs | null = AuroraDocs.get();
const destroyed: number = AuroraDocs.destroyAll();
AuroraDocs.clearLanguageCache();
many.focus(); listed.focus(); byElement.focus();
named?.focus(); all.forEach((ed) => ed.focus());
thisCall.forEach((ed) => ed.focus());
perElement.forEach((ed) => ed.focus());
newest?.focus(); destroyed.toFixed(0);
created.init().then((ed) => ed.focus());

const html: string = editor.getHTML(true);
const text: string = editor.getText();
editor.setHTML(html).setData('id', 42);
const stored: any = editor.getData('id');

editor.on('change', ({ html }) => html.length > 0);
editor.on('save', ({ html }, ed) => { ed.notify(String(html.length)); });
const card = editor.notify('Saved.', 'ok', 2000, 'save', {
  label: 'Undo',
  onClick: (event, element) => element.tagName.length + (event.defaultPrevented ? 1 : 0)
});
if (card) card.setAttribute('data-seen', '1');
const closed: boolean = editor.closeToast('save');
editor.configureToasts({
  newestAtEdge: true, compact: true, max: 3, history: 10, container: null, hub: 'docs-hub',
  labels: { close: 'Dismiss', count: '{count} times' },
  onClose: (card, reason) => { card.id = reason; }
});
editor.notify('Updated', 'ok', 0, undefined,
  [{ label: 'Undo' }, { label: 'Docs', href: 'https://example.com/docs', target: '_blank' }],
  { position: 'bottom-left', compact: true, pinned: true, priority: 'high', dismissible: false });
const history = editor.toastHistory();
const replayCard = editor.replayToast(0);
if (replayCard || history[0]?.text) replayCard?.setAttribute('data-history', '1');
const historyCleared: number = editor.clearToastHistory();
historyCleared.toFixed(0);
const runResult: Promise<number> = editor.runWithToast(Promise.resolve(2), {
  loading: 'Working', success: (value) => value.toFixed(0), undo: (value) => value.toFixed(0),
  card: { priority: 'low' }
});
runResult.then((value) => value.toFixed(0));
const sharedToasts: AuroraToastManager = AuroraToasts.hub({
  hub: 'page', history: 5, closeLabel: 'Dismiss', labels: { retry: 'Again' }
});
const sharedPromise: Promise<number> = sharedToasts.promise(Promise.resolve(3), {
  success: (value) => value.toFixed(0), error: (err) => String(err), undo: (value) => value.toFixed(0),
  card: { position: 'bottom-left', pinned: true }
});
sharedPromise.then((value) => value.toFixed(0));
sharedToasts.show('Saved', 'ok', 0, 'save', { label: 'Docs', href: 'https://example.com/docs' }, { priority: 'high' });
sharedToasts.history()[0]?.text?.toUpperCase();
sharedToasts.release();
const toastrClient: AuroraToastr = toastr;
toastrClient.options.history = 4;
toastrClient.options.labels = { close: 'Dismiss', retry: 'Again' };
toastrClient.options.onShown = (card) => { card.setAttribute('data-shown', '1'); };
toastrClient.options.onHidden = (card, reason) => { card.setAttribute('data-hidden', reason || ''); };
toastrClient.options.onClick = (event) => { event.preventDefault(); };
toastrClient.success('Saved', 'Draft', {
  onShown: (card) => { card.setAttribute('data-per-call', '1'); },
  onHidden: (card, reason) => { card.setAttribute('data-reason', reason || ''); },
  onClick: (event) => { event.stopPropagation(); }
});
closed.valueOf();
const cleared: number = editor.clearToasts();
cleared.toFixed(0);
const paused: boolean = editor.pauseToasts();
paused.valueOf();
const resumed: boolean = editor.resumeToasts();
resumed.valueOf();
editor.on('locked', ({ on }) => on);
editor.on('gallery:insert', ({ ids }) => { ids.join(','); });
editor.on('print-layout:change', ({ config }) => { config.pageSize; });

editor.toggleInline('bold');
editor.setAlign('justify');
editor.insertTable({ rows: 3, cols: 2, header: true });
editor.tableSetColumnWidth(0, 120);
editor.applyInlineStyle('color', '#e11d48');

editor.addCommand({
  name: 'today',
  group: 'insert',
  shortcut: 'Mod+Shift+D',
  run: (ed) => ed.insertText(new Date().toISOString().slice(0, 10))
});
editor.addPasteHandler((ctx: AuroraPasteContext, ed) => {
  if (!ctx.html) return false;
  ed.insertText(ctx.text);
  return true;
});
editor.addContextMenuHook((target) => [{ label: 'Inspect', run: () => console.log(target) }]);

editor.registerModal('mine', (api) => {
  const button = document.createElement('button');
  button.textContent = 'Insert';
  button.addEventListener('click', () => {
    api.editor.insertText('x');
    api.close();
  });
  api.foot.appendChild(button);
});

const plugin: AuroraPlugin = {
  name: 'mine',
  strings: { en: { mine: 'Mine' }, de: { mine: 'Meins' } },
  init(ed, opts) {
    return { greet: () => ed.insertText(String(opts.greeting || 'hello')) };
  }
};
AuroraDocs.registerPlugin(plugin);
AuroraDocs.loadPlugins('search').then((names: string[]) => names.join(','));
AuroraDocs.sanitize('<p onclick="x()">ok</p>');
AuroraDocs.pageTheme();
AuroraDocs.VERSION;
AuroraDocs.hasTables;

editor.on('destroy', () => { text.trim(); });

// The five built-in tools are methods on the editor, not plugin APIs.
editor.openSearch('word', true);
editor.searchCount().toFixed(0);
editor.closeSearch();
editor.wordCount().words;
editor.refreshWordCount();
editor.imageSlots().map((name) => name.toUpperCase());
editor.checkAltText().map((src) => src.length);

// Plugin APIs are typed per plugin, not `any`.
editor.getPlugin('revisions').compare('before', 'current').then(({ segments, added }) => segments.length + added);
editor.getPlugin('toc').entries().map((entry) => entry.level + entry.text);
editor.getPlugin('toc').insert();
editor.getPlugin('toc').remove();
editor.getPlugin('citations').styles();
editor.getPlugin('section-numbers').apply();
editor.getPlugin('section-numbers').numbers().map((item) => item.number + item.text);
editor.getPlugin('section-numbers').insertReference(0);
editor.getPlugin('section-numbers').broken().map((link) => link.href);
editor.getPlugin('limit').remaining();
editor.getPlugin('link-check').run({ remote: false }).then((report) => report.ok);
editor.getPlugin('a11y-check').run().then((report) => report.errors.length);
editor.getPlugin('map').search('Berlin').then((places) => places[0]?.lat);
editor.getPlugin('spreadsheet-paste').detect('<table></table>');
editor.getPlugin('themeSelect').set('dark');
const citationStyles: AuroraCitationStyle[] = ['numbered', 'author-date', 'apa', 'mla', 'chicago', 'vancouver'];
const citationStyleOk: AuroraCitationStyle = 'chicago';
editor.getPlugin('citations').styles().map((style) => style.toUpperCase());
// @ts-expect-error an unknown citation style is refused by the types
const citationStyleBad: AuroraCitationStyle = 'harvard';
AuroraDocs.create('#editor', { pluginOptions: { citations: { style: 'mla' } } });
// @ts-expect-error an unknown citation style is refused in plugin options
AuroraDocs.create('#editor', { pluginOptions: { citations: { style: 'harvard' } } });
editor.getPlugin('section-numbers').targets().map((item) => item.label + item.number);
const formsApi: AuroraFormsPluginApi = editor.getPlugin('forms');
const openedBuilder: Promise<boolean> = formsApi.openBuilder();
openedBuilder.then((ok) => ok.valueOf());
formsApi.openBuilder(document.createElement('form')).then((ok: boolean) => ok);
formsApi.editForm(document.createElement('form')).then((ok: boolean) => ok);
AuroraDocs.loadChunk('/plugins/forms/forms-builder.js', 'AuroraFormsBuilder').then((mod) => mod);
AuroraDocs.loadChunk('/plugins/forms/forms-builder.js', 'AuroraFormsBuilder', 5000).then((mod) => mod);
AuroraDocs.walkText(document.body, { block: (el, edge) => (el.tagName + edge).length, text: (node, a, b) => (node.data + a + b).length });
const trigger = AuroraDocs.triggerQuery(openedBuilder as any, '@');
trigger ? trigger.query.length : 0;
citationStyles.length + (citationStyleOk ? 1 : 0) + (citationStyleBad ? 1 : 0);
editor.getPlugin('track-changes').acceptAll();

// The seven authoring plugin APIs are typed per plugin, with their options.
editor.getPlugin('special-chars').groups().join('|');
editor.getPlugin('special-chars').search('arrow').map((item) => item.char + item.name + item.group);
editor.getPlugin('special-chars').insert('€');
const tabBlock: HTMLElement = editor.getPlugin('tabs').insert([{ title: 'One', body: 'First' }]);
tabBlock.dataset.tabCount = String(editor.getPlugin('tabs').maxTabs);
const indexEntry: AuroraDocumentIndexEntry | undefined = editor.getPlugin('document-index').entries()[0];
if (indexEntry) indexEntry.ids.join(',');
editor.getPlugin('document-index').mark('term');
editor.getPlugin('document-index').markAll('term').toFixed(0);
editor.getPlugin('document-index').build();
editor.getPlugin('document-index').stale();
const figureEntry: AuroraFigureEntry | undefined = editor.getPlugin('table-of-figures').entries()[0];
if (figureEntry && figureEntry.kind === 'figure') figureEntry.label.length + figureEntry.n;
editor.getPlugin('table-of-figures').build();
editor.getPlugin('table-of-figures').stale();
const galleryItems = await editor.getPlugin('gallery').items();
galleryItems[0]?.caption?.toUpperCase();
editor.getPlugin('gallery').insert(['one', 'two'], 'Caption').then((ok: boolean) => ok);
editor.getPlugin('gallery').insert('one');
const refreshedGallery = await editor.getPlugin('gallery').refresh();
refreshedGallery?.length.toFixed(0);
editor.getPlugin('anchors').anchors().map((anchor) => anchor.id + anchor.tag + anchor.label);
editor.getPlugin('anchors').insert('intro');
editor.getPlugin('anchors').link('intro', 'Intro');
editor.getPlugin('anchors').goTo('intro');
editor.getPlugin('anchors').remove('intro');
const layout = editor.getPlugin('print-layout');
const layoutState: AuroraPrintLayoutState = layout.options();
layoutState.margin.top.trim();
const savedLayout: AuroraPrintLayoutState = layout.set({
  pageSize: 'A4', margin: { top: '20mm' }, header: { left: 'Left', center: '{title}', right: '{author}' },
  footer: { left: 'Foot', center: '{date}', right: '{url}' }, pageNumbers: true, title: false,
  pageNumberFormat: 'Page {page} of {pages}', pageNumberStart: 1, author: 'Ada Lovelace',
  firstPage: { header: 'First', footer: 'First footer', pageNumbers: false },
  evenPage: { header: 'Even', footer: 'Even footer' }
});
savedLayout.pageNumberFormat.trim();
savedLayout.pageNumberStart.toFixed(0);
savedLayout.firstPage?.pageNumbers;
if (typeof savedLayout.footer === 'string') savedLayout.footer.trim(); else savedLayout.footer.right?.trim();
const layoutWindow: Window | null = layout.preview();
if (layoutWindow) layoutWindow.focus();
layout.print();
// @ts-expect-error gallery insert takes ids, not a number
editor.getPlugin('gallery').insert(1);
// @ts-expect-error openSearch() takes text, not a number
editor.openSearch(1);

// Draft recovery.
const draft = editor.draft();
if (draft) draft.at.toFixed(0);
editor.saveDraft();
editor.restoreDraft();
editor.discardDraft();
AuroraDocs.create('#editor', { drafts: { storage: 'session', interval: 1200, restore: 'auto' } });
AuroraDocs.create('#editor', { drafts: true });

// The remaining manifest plugins are typed per plugin, including their runtime helpers.
editor.getPlugin('callouts').types().join(',');
editor.getPlugin('chart').fromTable(document.createElement('table'))[0]?.value.toFixed(0);
editor.getPlugin('chart').draw({ labels: ['Q1'], series: [{ name: 'Sales', values: [1] }] }, 'bar', 'T', { format: 'svg' })?.dataUrl.length;
editor.getPlugin('checklist').items()[0]?.checked;
editor.getPlugin('class-menu').classes[0]?.value;
editor.getPlugin('code-highlight').languages().join(',');
editor.getPlugin('collapsible').wrap('Details');
editor.getPlugin('cross-references').targets()[0]?.label;
editor.getPlugin('document-properties').values()?.title;
editor.getPlugin('ebook-export').qa().map((item) => item.kind + item.message);
editor.getPlugin('example').version.length;
editor.getPlugin('glossary').terms()[0]?.term;
editor.getPlugin('lorem-ipsum').paragraphs(2);
editor.getPlugin('math').render('\\frac{1}{2}');
editor.getPlugin('merge-fields').rows('[{"name":"Ada"}]')[0]?.name;
editor.getPlugin('style-check').issues()[0]?.message;
editor.getPlugin('version-compare').versions()[0]?.label;
editor.getPlugin('templates').customTemplates()[0]?.required;
editor.getPlugin('templates').emailReport('<p>x</p>').bytes;
editor.getPlugin('track-changes').authors()[0]?.count;
editor.getPlugin('seo').preview()?.title;
editor.getPlugin('qr-code').parsePreset('WIFI:T:WPA;S:x;;').type;
const parsedTable = editor.getPlugin('data-table').parseCSV('a\n1');
editor.getPlugin('data-table').sortRows(parsedTable, 0, 'desc').rows?.length;
editor.getPlugin('offline').conflict();
editor.getPlugin('collab').status() === 'connected';
editor.getPlugin('docx').exportReport().issues.length;
editor.getPlugin('footnotes').edit(1);
editor.getPlugin('comments').reply('c1', 'Hi')?.text;
// @ts-expect-error an unknown chart format is refused
editor.getPlugin('chart').draw([], 'bar', 'T', { format: 'gif' });
