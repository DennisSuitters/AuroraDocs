/* Plugin: paste from Word, Google Docs, LibreOffice and OpenOffice.
 * On paste of Office HTML, a modal lets the user choose what to keep (headings,
 * lists, tables, inline styles, links, images) and how images are imported:
 * as data URIs (embedded) or kept as references to the original sources.
 * Output is plain HTML5 that then goes through the sanitiser.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { officeTitle: 'Paste from Office', officeDetected: 'Detected {app} content',
      officeOpts: 'Conversion options', keepHeadings: 'Headings', keepLists: 'Lists',
      keepTables: 'Tables', keepStyles: 'Inline styles (bold, colour, size)', keepLinks: 'Links',
      keepImages: 'Images', imgMode: 'Image import', imgData: 'Embed as data URI',
      imgRef: 'Keep as references (external URL / file path)', imgSkip: 'Skip images',
      stripFonts: 'Remove font-family declarations', previewLabel: 'Preview',
      pasteConverted: 'Pasted and converted', pasteNothing: 'Nothing to paste' },
    de: {
      officeTitle: 'Aus Office einfügen',
      officeDetected: 'Inhalt aus {app} erkannt',
      officeOpts: 'Konvertierungsoptionen',
      keepHeadings: 'Überschriften',
      keepLists: 'Listen',
      keepTables: 'Tabellen',
      keepStyles: 'Inline-Formate (fett, Farbe, Größe)',
      keepLinks: 'Links',
      keepImages: 'Bilder',
      imgMode: 'Bildimport',
      imgData: 'Als Data-URI einbetten',
      imgRef: 'Als Verweise behalten (externe URL / Dateipfad)',
      imgSkip: 'Bilder überspringen',
      stripFonts: 'Schriftfamilien-Angaben entfernen',
      previewLabel: 'Vorschau',
      pasteConverted: 'Eingefügt und konvertiert',
      pasteNothing: 'Nichts zum Einfügen'
    }
  };

  function detectApp(html) {
    if (/urn:schemas-microsoft-com:office:word|ProgId content="Word\.Document"|class="?Mso/i.test(html)) return 'Microsoft Word';
    if (/docs-internal-guid|id="docs-internal-guid/i.test(html)) return 'Google Docs';
    if (/LibreOffice|OpenOffice|sdfootnote|sdfield/i.test(html)) return 'LibreOffice/OpenOffice';
    return null;
  }

  function convert(html, o) {
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, html.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '').replace(/<\?xml[\s\S]*?\?>/gi, ''));
    var root = tpl.content;

    // Drop office-only nodes.
    root.querySelectorAll('style,meta,link,xml,o\\:p,script,title').forEach(function (n) { n.remove(); });
    root.querySelectorAll('*').forEach(function (el) {
      var nn = el.nodeName.toLowerCase();
      if (/^(o|v|w|m):/.test(nn)) { el.remove(); return; }
    });

    // Map Office styles to semantic tags.
    root.querySelectorAll('p,span,div').forEach(function (el) {
      var cls = el.getAttribute('class') || '';
      var style = el.getAttribute('style') || '';
      if (o.headings) {
        var h = /mso-style-name:\s*"?Heading\s*([1-6])/i.exec(style) || /MsoHeading([1-6])|Heading([1-6])/i.exec(cls);
        var lvl = h && (h[1] || h[2]);
        if (h && el.nodeName === 'P') {
          var hn = document.createElement('h' + lvl);
          while (el.firstChild) hn.appendChild(el.firstChild);
          el.parentNode.replaceChild(hn, el);
          return;
        }
      }
      if (el.nodeName === 'SPAN' && !o.styles) { unwrapEl(el); return; }
    });

    // Lists: Word uses <p class=MsoListParagraph> with a bullet; convert those to lists.
    if (o.lists) {
      root.querySelectorAll('p.MsoListParagraph, p[style*="mso-list"]').forEach(function (p) {
        var li = document.createElement('li');
        while (p.firstChild) li.appendChild(p.firstChild);
        var ul = p.previousElementSibling && p.previousElementSibling.nodeName === 'UL' ? p.previousElementSibling : null;
        if (!ul) { ul = document.createElement('ul'); p.parentNode.insertBefore(ul, p); }
        ul.appendChild(li);
        p.remove();
      });
      root.querySelectorAll('ul > li').forEach(function (li) { /* keep */ });
    } else {
      root.querySelectorAll('ul,ol,li').forEach(function (el) { unwrapEl(el); });
    }

    // Tables: flatten spans to real attributes, drop Office table styling.
    if (!o.tables) {
      root.querySelectorAll('table').forEach(function (t) {
        var wrap = document.createElement('div');
        t.parentNode.insertBefore(wrap, t);
        Array.prototype.slice.call(t.querySelectorAll('tr')).forEach(function (tr) {
          var p = document.createElement('p');
          Array.prototype.slice.call(tr.querySelectorAll('td,th')).forEach(function (c) {
            p.appendChild(document.createTextNode(c.textContent.trim() + '  '));
          });
          wrap.appendChild(p);
        });
        t.remove();
      });
    }

    // Images.
    var imgs = root.querySelectorAll('img');
    imgs.forEach(function (img) {
      if (!o.images || o.imageMode === 'skip') { img.remove(); return; }
      var src = img.getAttribute('src') || '';
      if (o.imageMode === 'reference') {
        // keep as reference: leave src as is (external URL or file:// path converted to a relative name)
        if (/^file:/i.test(src)) img.setAttribute('src', src.replace(/^file:\/\/\/?/, '').split('/').pop());
      }
      img.removeAttribute('width');
      img.removeAttribute('height');
      img.removeAttribute('style');
      img.removeAttribute('class');
      img.setAttribute('loading', 'lazy');
    });

    // Office inline styles: keep only colour/bold/italic/size if chosen.
    root.querySelectorAll('[style]').forEach(function (el) {
      var keep = [];
      (el.getAttribute('style') || '').split(';').forEach(function (d) {
        var p = d.split(':');
        if (p.length < 2) return;
        var prop = p[0].trim().toLowerCase(), val = p.slice(1).join(':').trim();
        if (prop === 'font-weight' && /bold|700|800|900/i.test(val) && o.styles) keep.push(['font-weight', val]);
        if (prop === 'font-style' && /italic/i.test(val) && o.styles) keep.push(['font-style', val]);
        if (prop === 'color' && o.styles && !/^#?(000000|auto)$/i.test(val)) keep.push(['color', val]);
        if (prop === 'text-align' && o.styles) keep.push(['text-align', val]);
        if (prop === 'text-decoration' && /underline/i.test(val) && o.styles) keep.push(['text-decoration', 'underline']);
        if (prop === 'font-family' && o.styles && !o.stripFonts) keep.push(['font-family', val.replace(/"/g, "'")]);
        if (prop === 'font-size' && o.styles) keep.push(['font-size', val]);
      });
      el.removeAttribute('style');
      el.removeAttribute('class');
      if (keep.length) el.setAttribute('style', keep.map(function (k) { return k[0] + ': ' + k[1]; }).join('; '));
    });

    // Links: keep if chosen, else text only.
    if (!o.links) {
      root.querySelectorAll('a').forEach(function (a) { unwrapEl(a); });
    }

    // Office class names (MsoNormal, MsoListParagraph, Mso*) carry no meaning in HTML5: drop them.
    root.querySelectorAll('[class]').forEach(function (el) {
      var keep = (el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
        return c && !/^Mso/i.test(c);
      });
      if (keep.length) el.setAttribute('class', keep.join(' ')); else el.removeAttribute('class');
    });

    // Word bookmarks and page markers.
    root.querySelectorAll('a[name],a[id]').forEach(function (a) { if (!a.getAttribute('href')) unwrapEl(a); });
    root.querySelectorAll('span:empty,font').forEach(function (el) { unwrapEl(el); });

    // Empty paragraphs from Word are kept as line breaks; collapse runs of them.
    root.querySelectorAll('p').forEach(function (p) {
      if (!p.textContent.replace(/\u00a0/g, ' ').trim() && !p.querySelector('img,table,br')) AuroraDocs.setHTML(p, '<br>');
    });

    var out = document.createElement('div');
    out.appendChild(root);
    return out.innerHTML;
  }

  function unwrapEl(el) {
    var p = el.parentNode;
    if (!p) return;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  var plugin = {
    name: 'office-paste',
    displayName: 'Office paste',
    strings: strings,
    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var defaults = { headings: true, lists: true, tables: true, styles: true, links: true, images: true,
        imageMode: 'data', stripFonts: false, threshold: 20000 };
      var cfg = Object.assign({}, defaults, opts || {});

      ed.addPasteHandler(function (ctx) {
        if (ctx.plain) return false;
        var html = ctx.html || '';
        var app = detectApp(html);
        if (!app) return false;
        var edit = Object.assign({}, cfg);
        openOptions(ed, html, app, edit);
        ctx.handled = true;
        return true;
      });

      // The modal's content is built per paste from the pending HTML (stored in opts.payload).
      ed.registerModal('office', function (api, opts) {
        buildOptions(ed, api, opts.payload.html, opts.payload.app, opts.payload.edit);
      });

      function openOptions(ed, html, app, o) {
        ed.openModal('office', { title: 'officeTitle', payload: { html: html, app: app, edit: o } });
      }

      function buildOptions(ed, dlgApi, html, app, o) {
        var body = dlgApi.body;
        var h = document.createElement('p');
        h.textContent = t('officeDetected', { app: app });
        body.appendChild(h);
        var state = Object.assign({}, o);
        var controls = {};

        function box(key, label) {
          var c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!state[key];
          c.addEventListener('change', function () { state[key] = c.checked; refresh(); });
          var l = document.createElement('label'); l.className = 'aurora-field-check';
          l.appendChild(c); l.appendChild(document.createTextNode(t(label)));
          controls[key] = c;
          body.appendChild(l);
        }
        box('headings', 'keepHeadings');
        box('lists', 'keepLists');
        box('tables', 'keepTables');
        box('styles', 'keepStyles');
        box('links', 'keepLinks');
        box('images', 'keepImages');
        box('stripFonts', 'stripFonts');

        var modeWrap = document.createElement('div');
        modeWrap.className = 'aurora-field';
        var modeLabel = document.createElement('label'); modeLabel.textContent = t('imgMode');
        var mode = document.createElement('select');
        mode.id = 'aurora-office-mode-' + Math.random().toString(36).slice(2, 8);
        modeLabel.htmlFor = mode.id;
        [['data', 'imgData'], ['reference', 'imgRef'], ['skip', 'imgSkip']].forEach(function (pair) {
          var opt = document.createElement('option'); opt.value = pair[0]; opt.textContent = t(pair[1]);
          mode.appendChild(opt);
        });
        mode.value = state.imageMode;
        mode.addEventListener('change', function () { state.imageMode = mode.value; refresh(); });
        modeWrap.appendChild(modeLabel); modeWrap.appendChild(mode);
        body.appendChild(modeWrap);

        var preview = document.createElement('div');
        preview.className = 'aurora-editable';
        preview.style.maxHeight = '200px';
        preview.style.overflow = 'auto';
        preview.style.border = '1px solid currentColor';
        preview.style.borderRadius = '4px';
        preview.style.padding = '8px';
        body.appendChild(preview);

        function refresh() {
          AuroraDocs.setHTML(preview, ed.sanitize(convert(html, state)));
        }
        refresh();

        var insertBtn = document.createElement('button');
        insertBtn.type = 'button'; insertBtn.className = 'aurora-primary';
        insertBtn.textContent = t('insert');
        insertBtn.addEventListener('click', function () {
          var finish = function () {
            ed._restoreRange();
            ed.insertHTML(preview.innerHTML);
            ed.notify(t('pasteConverted'), 'ok');
            dlgApi.close();
          };
          if (state.imageMode === 'data') embedImages(preview, finish, state.threshold); else finish();
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = t('cancel');
        cancel.addEventListener('click', dlgApi.close);
        dlgApi.foot.appendChild(cancel);
        dlgApi.foot.appendChild(insertBtn);
      }

      // Converts <img src="file:..."> or blob: URLs to data URIs when the image mode is 'data'.
      function embedImages(container, done, threshold) {
        var limit = typeof threshold === 'number' ? threshold : cfg.threshold;
        var imgs = container.querySelectorAll('img[src]');
        var pending = imgs.length;
        if (!pending) return done();
        Array.prototype.forEach.call(imgs, function (img) {
          var src = img.getAttribute('src');
          if (/^data:/i.test(src)) { if (--pending === 0) done(); return; }
          fetch(src).then(function (r) { return r.blob(); }).then(function (blob) {
            // Images over the threshold stay as references, so one large paste cannot bloat the document.
            if (limit > 0 && blob.size > limit) return null;
            return new Promise(function (resolve) {
              var fr = new FileReader();
              fr.onload = function () { resolve(fr.result); };
              fr.readAsDataURL(blob);
            });
          }).then(function (uri) {
            if (uri) img.setAttribute('src', uri);
          }).catch(function () {
            // Unreachable image: drop it and tell the user.
            img.remove();
          }).then(function () { if (--pending === 0) done(); });
        });
      }

      return { convert: function (html, o2) { return convert(html, Object.assign({}, cfg, o2 || {})); } };
    }
  };

  AuroraDocs.registerPlugin(plugin);
  AuroraDocs.officeConvert = convert;
})(window.AuroraDocs);
