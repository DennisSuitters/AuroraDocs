/* Snippets plugin for AuroraDocs: reusable CMS blocks (cards, footers, author boxes, adverts).
 *
 * A toolbar button opens a picker of block icons. Each block is one HTML file on the server,
 * described in an index:
 *   [ { "id": "card", "name": "Card", "icon": "blocks/card.svg", "file": "blocks/card.html",
 *       "mode": "locked" } ]
 *
 * Modes (per block, default "locked"):
 *   locked  the snippet is wrapped in a single unit that cannot be split by typing. Only its
 *           inner content is editable. Deleting the unit removes it whole.
 *   inline  the snippet's markup is inserted as ordinary content.
 *
 * The CMS tags (for example <slider>, <cover>, <author>) are allowed through the sanitiser.
 * They are kept only with the attributes listed below. Event handler attributes are never kept.
 *
 * Options:
 *   index:    URL of the block index (default 'plugins/blocks/content/index.json')
 *   blocks:   an inline array in the same shape, used instead of fetching the index
 *   tags:     extra CMS tag names to allow (default: the CMS tags listed in DEFAULT_TAGS)
 *   attrs:    extra attributes to allow on those tags, as { tag: [names] }
 *
 * Methods: blocks(), insert(id), refresh().
 */
(function (AuroraDocs) {
  'use strict';

  // The CMS tags your site parses. Extend with the tags option; never list a tag here that runs script.
  var DEFAULT_TAGS = ['cover', 'slider', 'breadcrumb', 'item', 'items', 'print', 'pagenotes', 'author'];

  // Attributes a CMS tag may keep. Data attributes are the usual way a CMS passes settings.
  // The sanitiser matches whole attribute names, so a prefix such as 'data-' never matches.
  // List the data attributes your CMS uses here, or add more with the attrs option.
  var TAG_ATTRS = ['class', 'id', 'title', 'aria-label', 'role', 'href', 'src', 'alt',
    'data-speed', 'data-autoplay', 'data-interval', 'data-loop', 'data-id', 'data-type',
    'data-title', 'data-caption', 'data-url', 'data-href', 'data-label', 'data-name', 'data-role',
    'data-image', 'data-position', 'data-width', 'data-height', 'data-columns', 'data-size'];

  var strings = {
    en: {
      snippetsBtn: 'Blocks', snippetsTitle: 'Insert block', snippetsEmpty: 'No blocks are available.',
      snippetsLoadError: 'Could not load the block list.', snippetsFileError: 'Could not load this block.',
      snippetsLocked: 'Locked block', snippetsFill: 'Fill in block', snippetsBack: 'Back',
      snippetsActionLabel: 'When inserting', snippetsModeInsert: 'Insert at the cursor', snippetsModeReplace: 'Replace the whole document',
      snippetsInsert: 'Insert', snippetsCancel: 'Cancel'
    },
    de: {
      snippetsBtn: 'Blöcke', snippetsTitle: 'Block einfügen', snippetsEmpty: 'Keine Blöcke verfügbar.',
      snippetsLoadError: 'Die Blockliste konnte nicht geladen werden.',
      snippetsFileError: 'Dieser Block konnte nicht geladen werden.', snippetsLocked: 'Gesperrter Block',
      snippetsFill: 'Block ausfüllen', snippetsBack: 'Zurück', snippetsInsert: 'Einfügen', snippetsCancel: 'Abbrechen',
      fieldLabel_author_name: 'Name der Autorin / des Autors',
      fieldLabel_author_bio: 'Kurzbiografie',
      fieldLabel_author_url: 'Link zum Profil',
      fieldLabel_date: 'Datum',
      fieldLabel_date_time: 'Datum und Uhrzeit',
      fieldLabel_caption: 'Bildunterschrift',
      fieldLabel_privacy_url: 'Link zur Datenschutzerklärung',
      fieldLabel_contact_url: 'Link zu den Kontaktdaten',
      fieldLabel_item: 'Position',
      fieldLabel_headline: 'Überschrift',
      fieldLabel_text: 'Text',
      snippetsActionLabel: 'Beim Einfügen', snippetsModeInsert: 'An der Schreibmarke einfügen', snippetsModeReplace: 'Gesamtes Dokument ersetzen'
    }
  };

  function t(ed, key) {
    var lang = (ed.options.lang || 'en').slice(0, 2);
    return (strings[lang] && strings[lang][key]) || strings.en[key] || key;
  }

  function make(tag, attrs, text) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'hidden') { if (attrs[k]) el.hidden = true; }
      else el.setAttribute(k, attrs[k]);
    });
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // Only a plain id is accepted, so a block id cannot escape the markup it is written into.
  function safeId(id) { return typeof id === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(id); }

  function safeFile(path) {
    // Relative paths only, under the blocks folder; no scheme, no parent traversal.
    return typeof path === 'string' && !/^[a-z]+:/i.test(path) && !/^\/\//.test(path) && path.indexOf('..') < 0;
  }

  // A placeholder is {{name}} with a name of letters, digits, underscores, hyphens or dots.
  var PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g;

  function escapeHTML(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** The unique placeholder names in a block, in the order they first appear. */
  function placeholdersOf(html) {
    var seen = Object.create(null), names = [], m;
    PLACEHOLDER.lastIndex = 0;
    while ((m = PLACEHOLDER.exec(html)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); }
    }
    return names;
  }

  /** Replaces each {{name}} with the escaped value. A name with no value becomes ''. */
  function fill(html, values) {
    PLACEHOLDER.lastIndex = 0;
    return html.replace(PLACEHOLDER, function (_, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? escapeHTML(values[name]) : '';
    });
  }

  function humanize(name) {
    return name.replace(/[_.\-]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  AuroraDocs.registerPlugin({
    name: 'snippets',
    displayName: 'Blocks',
    version: '1.0.0',
    strings: strings,   // merged into the editor's translation table, so toolbar labels resolve
    init: function (ed) {
      var cfg = Object.assign({ index: 'plugins/blocks/content/index.json', blocks: null, tags: [], attrs: {} }, ed.options.pluginOptions && ed.options.pluginOptions.snippets || {});
      var list = null, loading = null, fileCache = {};

      // The sanitiser keeps the CMS tags only when they are added here.
      var cmsTags = DEFAULT_TAGS.concat(cfg.tags || []).filter(function (x) { return /^[a-z][a-z0-9-]*$/.test(x); });
      var addAttrs = {};
      cmsTags.forEach(function (tag) { addAttrs[tag] = TAG_ATTRS.slice(); });
      Object.keys(cfg.attrs || {}).forEach(function (tag) {
        addAttrs[tag] = (addAttrs[tag] || []).concat(cfg.attrs[tag]);
      });
      ed.options.sanitize = Object.assign({}, ed.options.sanitize || {}, {
        addTags: (ed.options.sanitize && ed.options.sanitize.addTags || []).concat(cmsTags),
        addAttrs: Object.assign({}, ed.options.sanitize && ed.options.sanitize.addAttrs || {}, addAttrs, { div: ['data-aurora-snippet', 'contenteditable'] })
      });

      // Paths in the index are relative to the index's folder, as the templates plugin does.
      function folderOf(url) { var i = url.lastIndexOf('/'); return i < 0 ? '' : url.slice(0, i + 1); }

      function loadBlocks() {
        if (list) return Promise.resolve(list);
        if (cfg.blocks) { list = normalise(cfg.blocks, ''); return Promise.resolve(list); }
        if (loading) return loading;
        loading = fetch(cfg.index, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).then(function (data) {
          list = normalise(data, folderOf(cfg.index));
          return list;
        }).catch(function () {
          loading = null;
          return null;
        });
        return loading;
      }

      /** Keeps only entries with a valid id, a name and a safe file path. */
      function normalise(data, base) {
        if (!Array.isArray(data)) return [];
        return data.filter(function (b) {
          return b && safeId(b.id) && typeof b.name === 'string' && b.name.trim() && safeFile(b.file);
        }).map(function (b) {
          return {
            id: b.id, name: String(b.name).slice(0, 80), file: base + b.file,
            icon: b.icon && safeFile(b.icon) ? base + b.icon : null,
            mode: b.mode === 'inline' ? 'inline' : 'locked'
          };
        });
      }

      function loadFile(b) {
        if (fileCache[b.id] !== undefined) return Promise.resolve(fileCache[b.id]);
        return fetch(b.file, { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        }).then(function (html) {
          fileCache[b.id] = html;
          return html;
        });
      }

      /** Builds the locked unit: a non-editable wrapper with one editable inner area. */
      function lockedMarkup(b, html) {
        var clean = ed.sanitize(html);
        return '<div data-aurora-snippet="' + b.id + '" contenteditable="false">' +
          '<div class="snippet-body" contenteditable="true">' + clean + '</div></div>';
      }

      /** Inserts a block's HTML at the caret the user had before the dialog opened. */
      function insertMarkup(b, html, action) {
        var markup = b.mode === 'inline' ? html : lockedMarkup(b, html);
        if (action === 'replace') {
          // Replace the whole document. setHTML keeps it undoable and marks it dirty.
          ed.setHTML(ed.sanitize(markup));
        } else {
          ed._restoreRange();
          ed.insertHTML(markup);
        }
        ed.emit('snippets:insert', { id: b.id, mode: b.mode, action: action || 'insert' });
      }

      /**
       * Loads a block. A block with {{placeholders}} resolves to { placeholders: [...], html }
       * so the dialog can ask for values. A block without any resolves to { placeholders: [], html }.
       */
      function prepareBlock(b) {
        return loadFile(b).then(function (html) {
          return { block: b, html: html, placeholders: placeholdersOf(html) };
        });
      }

      /** Insert at the cursor, or replace the whole document: two radio buttons. */
      var modeCount = 0;
      function actionChoice(initial) {
        var n = ++modeCount;
        var group = make('fieldset', { class: 'aurora-snippets-mode' });
        group.appendChild(make('legend', { text: t(ed, 'snippetsActionLabel') }));
        var picked = initial || 'insert';
        [['insert', 'snippetsModeInsert'], ['replace', 'snippetsModeReplace']].forEach(function (pair) {
          var id = 'aurora-snip-mode-' + pair[0] + '-' + n;
          var input = make('input', { type: 'radio', name: 'aurora-snip-mode-' + n, id: id, value: pair[0] });
          if (picked === pair[0]) input.checked = true;
          input.addEventListener('change', function () { if (input.checked) picked = pair[0]; });
          var row = make('div', { class: 'aurora-snippets-mode-opt' });
          row.appendChild(input);
          row.appendChild(make('label', { 'for': id, text: t(ed, pair[1]) }));
          group.appendChild(row);
        });
        group.getChoice = function () { return picked; };
        return group;
      }

      function insertBlock(b) {
        return prepareBlock(b).then(function (p) {
          insertMarkup(b, p.html);
          return true;
        }).catch(function () {
          ed.notify(t(ed, 'snippetsFileError'), 'error');
          return false;
        });
      }

      ed.addCommand({
        name: 'snippets', label: 'snippetsBtn', group: 'plugin', type: 'button',
        run: function (editor) { editor.openModal('snippets', { title: 'snippetsTitle' }); }
      });

      ed.registerModal('snippets', function (api) {
        // The builder fills api.body, as the other modals do. It does not return a value.
        var msg = make('p', { class: 'aurora-snippets-msg', role: 'status' });
        var grid = make('div', { class: 'aurora-snippets-grid', role: 'list' });
        var form = make('div', { class: 'aurora-snippets-form', hidden: 'hidden' });
        api.body.appendChild(msg);
        api.body.appendChild(grid);
        api.body.appendChild(form);

        var back = make('button', { type: 'button', class: 'aurora-secondary', text: t(ed, 'snippetsBack') });
        var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t(ed, 'snippetsCancel') });
        var primary = make('button', { type: 'button', class: 'aurora-primary', text: t(ed, 'snippetsInsert') });
        back.hidden = true; primary.hidden = true;
        api.foot.appendChild(back); api.foot.appendChild(cancel); api.foot.appendChild(primary);
        cancel.addEventListener('click', api.close);

        var current = null;      // the prepared block being filled in
        var fields = {};         // placeholder name -> input
        var modeGroup = null;    // the Insert / Replace choice in the open form

        function showPicker() {
          current = null; fields = {};
          form.hidden = true; form.textContent = '';
          grid.hidden = false; back.hidden = true; primary.hidden = true;
          msg.textContent = '';
          var first = grid.querySelector('button');
          if (first) first.focus();
        }

        function showForm(p) {
          grid.hidden = true; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          fields = {};
          var heading = make('h3', { class: 'aurora-snippets-title', text: t(ed, 'snippetsFill') + ': ' + p.block.name });
          form.appendChild(heading);
          modeGroup = actionChoice('insert');
          form.appendChild(modeGroup);
          p.placeholders.forEach(function (name) {
            // Date and date-time names get a native picker; other names get a text box.
            var fieldKey = 'fieldLabel_' + name;
            var labelText = ed.t(fieldKey) !== fieldKey ? ed.t(fieldKey) : humanize(name);
            var built = window.AuroraFields.build(name, labelText);
            form.appendChild(built.label);
            fields[name] = built.input;
          });
          var first = form.querySelector('input'); if (first) first.focus();
        }

        function insertFilled() {
          if (!current) return;
          var values = {};
          Object.keys(fields).forEach(function (name) { values[name] = window.AuroraFields.valueOf(fields[name]); });
          insertMarkup(current.block, fill(current.html, values), modeGroup.getChoice());
          api.close();
        }

        primary.addEventListener('click', insertFilled);

        /** A block with no placeholders: show the Insert or Replace choice before inserting. */
        function showConfirm(p) {
          current = p; fields = {};
          grid.hidden = true; form.hidden = false; form.textContent = '';
          back.hidden = false; primary.hidden = false;
          form.appendChild(make('h3', { class: 'aurora-snippets-title', text: p.block.name }));
          modeGroup = actionChoice('insert');
          form.appendChild(modeGroup);
          primary.focus();
        }
        back.addEventListener('click', showPicker);

        /** Choosing a block: insert it straight away when it has no placeholders, else show the form. */
        function choose(b) {
          msg.textContent = '';
          prepareBlock(b).then(function (p) {
            if (!p.placeholders.length) {
              showConfirm(p);
              return;
            }
            current = p;
            showForm(p);
          }).catch(function () {
            msg.textContent = t(ed, 'snippetsFileError');
          });
        }

        loadBlocks().then(function (blocks) {
          if (blocks === null) { msg.textContent = t(ed, 'snippetsLoadError'); return; }
          if (!blocks.length) { msg.textContent = t(ed, 'snippetsEmpty'); return; }
          blocks.forEach(function (b) {
            var btn = make('button', { type: 'button', class: 'aurora-snippet-tile', role: 'listitem', 'data-id': b.id, 'aria-label': b.name + (b.mode === 'locked' ? ' (' + t(ed, 'snippetsLocked') + ')' : '') });
            if (b.icon) btn.appendChild(make('img', { src: b.icon, alt: '', width: 48, height: 48 }));
            btn.appendChild(make('span', { class: 'aurora-snippet-name', text: b.name }));
            btn.addEventListener('click', function () { choose(b); });
            grid.appendChild(btn);
          });
          var first = grid.querySelector('button');
          if (first) first.focus();
        });

        showPicker();
      });

      return {
        blocks: function () { return loadBlocks().then(function (l) { return l || []; }); },
        insert: function (id) {
          return loadBlocks().then(function (l) {
            var b = (l || []).filter(function (x) { return x.id === id; })[0];
            return b ? insertBlock(b) : false;
          });
        },
        refresh: function () { list = null; loading = null; fileCache = {}; return loadBlocks(); }
      };
    }
  });
})(window.AuroraDocs);
