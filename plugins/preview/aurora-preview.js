/* Plugin: page preview. Shows the saved HTML in an iframe with a plain reading style, so an
 * author sees the page without the editor toolbar, handles and field outlines.
 *
 * The preview is the sanitised `editor.getHTML()` inside a document with its own styles. It runs
 * in a sandboxed iframe with no permissions, so the preview cannot script the editor page.
 *
 * Options (pluginOptions.preview):
 *   title: 'Preview'     the command and dialog label; also the preview document's title
 *   previewUrl: ''       when set, the dialog offers to open this URL in a new tab
 *   baseUrl: ''          when set, relative links and images resolve against this URL
 *   styles: ''           extra CSS appended after the built-in reading styles
 *
 * Public API (editor.getPlugin('preview')):
 *   html()   the full preview document as a string
 *   open()   opens the preview dialog
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      previewBtn: 'Preview',
      previewTitle: 'Preview',
      previewNote: 'This is the saved HTML without the editor. Links are not followed and scripts do not run.',
      previewOpenTab: 'Open in new tab',
      previewClose: 'Close',
      previewFrame: 'Page preview'
    },
    de: {
      previewBtn: 'Vorschau',
      previewTitle: 'Vorschau',
      previewNote: 'Das ist das gespeicherte HTML ohne den Editor. Links werden nicht geöffnet, Skripte laufen nicht.',
      previewOpenTab: 'In neuem Tab öffnen',
      previewClose: 'Schließen',
      previewFrame: 'Seitenvorschau'
    }
  };

  var BASE_CSS = 'html{color-scheme:light dark}'
    + 'body{font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;'
    + 'max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1d1f23;background:#fff}'
    + 'h1,h2,h3,h4{line-height:1.25;margin:1.4em 0 .5em}'
    + 'img,video{max-width:100%;height:auto}'
    + 'table{border-collapse:collapse;width:100%;margin:1rem 0}'
    + 'th,td{border:1px solid #d0d5dd;padding:.4rem .6rem;text-align:left}'
    + 'pre{background:#f4f6f9;padding:.75rem;overflow:auto}'
    + 'blockquote{margin:1rem 0;padding-left:1rem;border-left:3px solid #d0d5dd;color:#5f6673}'
    + 'a{color:#4f46e5}'
    + '@media (prefers-color-scheme:dark){body{color:#e6e8ec;background:#1b1e24}'
    + 'th,td{border-color:#3a4150}pre,blockquote{background:#242932;border-color:#3a4150}}';

  function make(tag, attrs) { return AuroraContentIndex.make(tag, attrs); }
  function escapeHtml(value) { return AuroraDocs.dialog.escape(value); }
  function safeUrl(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text) return '';
    if (typeof AuroraDocs.isSafeUrl === 'function' && !AuroraDocs.isSafeUrl(text)) return '';
    var compact = text.replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!compact) return '';
    if (/^[a-z][a-z0-9+.-]*:/i.test(compact) && !/^https?:/i.test(compact)) return '';
    return text;
  }

  AuroraDocs.registerPlugin({
    name: 'preview',
    displayName: 'Page preview',
    strings: strings,
    init: function (ed, opts) {
      var configured = (ed.options.pluginOptions && ed.options.pluginOptions.preview) || {};
      var cfg = Object.assign({ title: '', previewUrl: '', baseUrl: '', styles: '' }, configured, opts || {});
      var t = function (key) { return ed.t(key); };

      function documentHTML() {
        var lang = 'en';
        if (typeof document !== 'undefined' && document.documentElement) {
          lang = String(document.documentElement.getAttribute('lang') || 'en')
            .replace(/[^a-z0-9-]/gi, '') || 'en';
        }
        var title = cfg.title || t('previewTitle');
        var base = safeUrl(cfg.baseUrl);
        return '<!doctype html><html lang="' + lang + '"><head>'
          + (base ? '<base href="' + escapeHtml(base) + '">' : '')
          + '<meta charset="utf-8">'
          + '<meta name="viewport" content="width=device-width, initial-scale=1">'
          + '<title>' + escapeHtml(title) + '</title>'
          + '<style>' + BASE_CSS + String(cfg.styles || '') + '</style>'
          + '</head><body>' + ed.getHTML() + '</body></html>';
      }

      ed.addCommand({
        name: 'preview',
        group: 'plugin',
        type: 'button',
        label: 'previewBtn',
        icon: 'print',
        run: function (editor) { editor.openModal('preview', { title: 'previewTitle' }); }
      });

      ed.registerModal('preview', function (api) {
        var note = make('p', { class: 'aurora-preview-note', text: t('previewNote') });
        note.style.fontSize = '13px';
        note.style.color = 'var(--aurora-muted)';
        var frame = make('iframe', {
          class: 'aurora-preview-frame',
          sandbox: '',
          title: t('previewFrame')
        });
        frame.style.width = '100%';
        frame.style.height = '60vh';
        frame.style.minHeight = '320px';
        frame.style.border = '1px solid var(--aurora-border)';
        frame.style.borderRadius = 'var(--aurora-radius)';
        frame.style.background = '#fff';
        frame.srcdoc = AuroraDocs.html(documentHTML());

        var close = AuroraDocs.dialog.button('secondary', t('previewClose'));
        close.addEventListener('click', api.close);
        api.body.appendChild(note);
        api.body.appendChild(frame);
        api.foot.appendChild(close);

        var openUrl = safeUrl(cfg.previewUrl);
        if (openUrl) {
          var open = AuroraDocs.dialog.button('primary', t('previewOpenTab'));
          open.addEventListener('click', function () {
            window.open(openUrl, '_blank', 'noopener');
          });
          api.foot.appendChild(open);
        }
      });

      return {
        html: documentHTML,
        open: function () { ed.openModal('preview', { title: 'previewTitle' }); }
      };
    }
  });
})(window.AuroraDocs);
