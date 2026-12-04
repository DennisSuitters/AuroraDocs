/* Google Fonts plugin for AuroraDocs.
 *
 * Adds a toolbar button that opens a dialog to choose a Google font. The dialog lists families
 * from a built-in catalogue, with a search box and a category filter. Each name is shown in its
 * own typeface. Choosing a font loads its stylesheet from fonts.googleapis.com, adds it to the
 * editor's font menu, and applies it to the selected text.
 *
 * The catalogue is a fixed list of common families. Each name was checked against the Google
 * Fonts CSS endpoint. Categories are assigned by hand for filtering; they are not Google's data.
 * To offer other families, pass `catalogue` (see below), or call api.addFont() directly.
 *
 * Options:
 *   catalogue: [{ name, category }] used instead of the built-in list (default: null)
 *   weights:   weights requested from Google, e.g. '400;700' (default '400;700')
 *   italic:    also request italics (default false)
 *   apply:     apply the font to the selection when it is chosen (default true)
 *   preload:   names of families to add to the font menu at init, without the dialog (default [])
 *
 * Public API (on the plugin): addFamily(name), families(), urlFor(name).
 *
 * Fonts are loaded from Google, so the page's Content-Security-Policy must allow
 * fonts.googleapis.com (styles) and fonts.gstatic.com (font files).
 */
(function (AuroraDocs) {
  'use strict';

  var GOOGLE_CSS = 'https://fonts.googleapis.com/css2';

  // [name, category]. Every name here returned a stylesheet from the Google Fonts CSS endpoint.
  var CATALOGUE = [
    ['Roboto', 'sans'], ['Open Sans', 'sans'], ['Lato', 'sans'], ['Montserrat', 'sans'],
    ['Poppins', 'sans'], ['Inter', 'sans'], ['Raleway', 'sans'], ['Nunito', 'sans'],
    ['Work Sans', 'sans'], ['Rubik', 'sans'], ['Ubuntu', 'sans'], ['Noto Sans', 'sans'],
    ['Fira Sans', 'sans'], ['Quicksand', 'sans'], ['Source Sans 3', 'sans'],
    ['Oswald', 'display'], ['Bebas Neue', 'display'], ['Anton', 'display'], ['Righteous', 'display'],
    ['Abril Fatface', 'display'], ['Playfair Display', 'serif'], ['Merriweather', 'serif'],
    ['Lora', 'serif'], ['PT Serif', 'serif'], ['EB Garamond', 'serif'], ['Libre Baskerville', 'serif'],
    ['Crimson Text', 'serif'], ['Source Serif 4', 'serif'], ['Cormorant Garamond', 'serif'],
    ['Dancing Script', 'handwriting'], ['Pacifico', 'handwriting'], ['Caveat', 'handwriting'],
    ['Lobster', 'handwriting'], ['Kalam', 'handwriting'], ['Shadows Into Light', 'handwriting'],
    ['Indie Flower', 'handwriting'],
    ['Source Code Pro', 'mono'], ['Fira Code', 'mono'], ['JetBrains Mono', 'mono'],
    ['Roboto Mono', 'mono'], ['Inconsolata', 'mono'], ['Space Mono', 'mono']
  ];

  var CATEGORIES = ['all', 'sans', 'serif', 'display', 'handwriting', 'mono'];

  var strings = {
    en: {
      gfBtn: 'Google Fonts', gfTitle: 'Google Fonts', gfSearch: 'Search fonts', gfCategory: 'Category',
      gfAll: 'All', gfSans: 'Sans serif', gfSerif: 'Serif', gfDisplay: 'Display',
      gfHandwriting: 'Handwriting', gfMono: 'Monospace', gfNone: 'No fonts match.',
      gfChoose: 'Use font', gfAdded: 'Added {name} to the font menu', gfError: 'Could not load {name}.',
      gfEmpty: 'Select text first to apply a font. It will still be added to the font menu.',
      gfClose: 'Close', gfCount: '{n} fonts'
    },
    de: {
      gfBtn: 'Google-Schriften', gfTitle: 'Google-Schriften', gfSearch: 'Schriften suchen', gfCategory: 'Kategorie',
      gfAll: 'Alle', gfSans: 'Serifenlos', gfSerif: 'Serife', gfDisplay: 'Display',
      gfHandwriting: 'Handschrift', gfMono: 'Nichtproportional', gfNone: 'Keine Schriften gefunden.',
      gfChoose: 'Schrift verwenden', gfAdded: '{name} zur Schriftliste hinzugefügt', gfError: '{name} konnte nicht geladen werden.',
      gfEmpty: 'Markieren Sie zuerst Text, um eine Schrift anzuwenden. Sie wird trotzdem zur Schriftliste hinzugefügt.',
      gfClose: 'Schließen', gfCount: '{n} Schriften'
    }
  };

  // attrs.text becomes the element's text; the third argument does the same for a label.
  function make(tag, attrs, label) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'class') el.className = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) el.hidden = true; }
      else el.setAttribute(k, attrs[k]);
    });
    if (label !== undefined) el.textContent = label;
    return el;
  }

  /** The stylesheet URL for one family: its weights, and optionally its italics. */
  function urlFor(name, cfg) {
    var family = encodeURIComponent(name).replace(/%20/g, '+');
    var weights = String(cfg.weights || '400;700').replace(/\s+/g, '');
    var axis = cfg.italic
      ? 'ital,wght@' + weights.split(';').map(function (w) { return '0,' + w; })
          .concat(weights.split(';').map(function (w) { return '1,' + w; })).join(';')
      : 'wght@' + weights;
    return GOOGLE_CSS + '?family=' + family + ':' + axis + '&display=swap';
  }

  // Stylesheets loaded for previews or choices, by URL, so each is requested once.
  var sheets = Object.create(null);

  /** Loads a family's stylesheet once. Resolves when it loaded or failed (never rejects). */
  function loadSheet(href) {
    if (sheets[href]) return sheets[href];
    sheets[href] = new Promise(function (resolve) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = function () { resolve(true); };
      link.onerror = function () { resolve(false); };
      document.head.appendChild(link);
    });
    return sheets[href];
  }

  /** The family string for the font menu: the name quoted, with a generic fallback. */
  function familyFor(name, category) {
    var generic = category === 'mono' ? 'monospace' : category === 'handwriting' ? 'cursive'
      : category === 'serif' ? 'serif' : category === 'display' ? 'sans-serif' : 'sans-serif';
    return "'" + name.replace(/'/g, "\\'") + "', " + generic;
  }

  AuroraDocs.registerPlugin({
    name: 'google-fonts',
    displayName: 'Google Fonts',
    strings: strings,

    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var cfg = Object.assign({ catalogue: null, weights: '400;700', italic: false, apply: true, preload: [] }, opts || {});
      var list = (Array.isArray(cfg.catalogue) && cfg.catalogue.length)
        ? cfg.catalogue.map(function (x) { return [x.name, x.category || 'sans']; })
        : CATALOGUE;
      var byName = Object.create(null);
      list.forEach(function (row) { byName[row[0]] = row[1]; });

      /** Adds one family to the editor's font menu and loads its stylesheet. */
      function addFamily(name) {
        var category = byName[name] || 'sans';
        return ed.addFont({
          name: name,
          family: familyFor(name, category),
          href: urlFor(name, cfg)
        });
      }

      // Families named in `preload` go into the font menu at init, without opening the dialog.
      (cfg.preload || []).forEach(function (name) {
        if (byName[name] !== undefined) addFamily(name).catch(function () { /* stays in the list */ });
      });

      ed.addCommand({
        name: 'google-fonts', label: 'gfBtn', group: 'font', type: 'button',
        run: function (editor) { editor.openModal('google-fonts', { title: 'gfTitle' }); }
      });

      ed.registerModal('google-fonts', function (api) {
        var body = api.body, foot = api.foot, editor = api.editor;

        var search = make('input', { type: 'search', class: 'aurora-gf-search', id: 'aurora-gf-search',
          placeholder: t('gfSearch') });
        var label = make('label', { for: 'aurora-gf-search', class: 'aurora-gf-label' }, t('gfSearch'));
        var catLabel = make('label', { for: 'aurora-gf-cat', class: 'aurora-gf-label' }, t('gfCategory'));
        var cat = make('select', { id: 'aurora-gf-cat', class: 'aurora-gf-cat' });
        CATEGORIES.forEach(function (c) {
          var key = { all: 'gfAll', sans: 'gfSans', serif: 'gfSerif', display: 'gfDisplay',
                      handwriting: 'gfHandwriting', mono: 'gfMono' }[c];
          cat.appendChild(make('option', { value: c }, t(key)));
        });
        var controls = make('div', { class: 'aurora-gf-controls' });
        controls.appendChild(label); controls.appendChild(search);
        controls.appendChild(catLabel); controls.appendChild(cat);
        var status = make('p', { class: 'aurora-gf-status', role: 'status' });
        var grid = make('div', { class: 'aurora-gf-grid', role: 'list' });
        body.appendChild(controls);
        body.appendChild(status);
        body.appendChild(grid);

        var close = make('button', { type: 'button', class: 'aurora-secondary', text: t('gfClose') });
        close.addEventListener('click', api.close);
        foot.appendChild(close);

        var selectedRange = null;

        function visible() {
          var q = search.value.trim().toLowerCase();
          var c = cat.value;
          return list.filter(function (row) {
            if (c !== 'all' && row[1] !== c) return false;
            return !q || row[0].toLowerCase().indexOf(q) !== -1;
          });
        }

        function render() {
          grid.textContent = '';
          var rows = visible();
          status.textContent = rows.length ? t('gfCount', { n: rows.length }) : t('gfNone');
          rows.forEach(function (row) {
            var name = row[0];
            var item = make('div', { class: 'aurora-gf-item', role: 'listitem' });
            var sample = make('span', { class: 'aurora-gf-sample' }, name);
            // Each name is shown in its own font. The stylesheet loads when its row is drawn.
            sample.style.fontFamily = familyFor(name, row[1]);
            var btn = make('button', { type: 'button', class: 'aurora-gf-choose', 'aria-label': t('gfChoose') + ': ' + name });
            btn.appendChild(sample);
            btn.addEventListener('click', function () { choose(name); });
            item.appendChild(btn);
            grid.appendChild(item);
            // Load the stylesheet so the sample shows in its face. This does not add a menu entry.
            loadSheet(urlFor(name, cfg));
          });
        }

        function choose(name) {
          status.textContent = '';
          addFamily(name).then(function (entry) {
            var hasText = !!editor._currentRange() && !editor._currentRange().collapsed;
            if (cfg.apply && hasText) {
              editor.applyInlineStyle('font-family', entry.family);
              editor.notify(t('gfAdded', { name: name }), 'ok');
              api.close();
              return;
            }
            status.textContent = t('gfAdded', { name: name });
            if (cfg.apply) editor.notify(t('gfEmpty'), 'ok');
          }).catch(function () {
            status.textContent = t('gfError', { name: name });
          });
        }

        search.addEventListener('input', render);
        cat.addEventListener('change', render);
        render();
        search.focus();
      });

      return {
        /** Public: adds a family by name from the built-in list, and loads it. */
        addFamily: addFamily,
        /** Public: the families offered by the dialog, as [name, category] pairs. */
        families: function () { return list.map(function (r) { return r.slice(); }); },
        /** Public: the stylesheet URL for a family, using this plugin's weights. */
        urlFor: function (name) { return urlFor(name, cfg); }
      };
    }
  });
})(window.AuroraDocs);
