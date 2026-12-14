/* Plugin: cross-references. Numbers the figures and tables of a document and inserts
 * references such as "Figure 2" that keep their number when the text moves.
 *
 * Saved markup (only sanitised elements and attributes):
 *   target:     <figure id="ad-fig-1">…<figcaption>…</figcaption></figure>
 *   reference:  <a class="ad-xref" href="#ad-fig-1">Figure 1</a>
 *
 * The number is not stored: it is read from the order of the figures and tables on every
 * pass, so inserting, moving or deleting one renumbers the rest. A target keeps the id it
 * already has, so a reference never points at a renamed element.
 *
 * A reference whose target is gone keeps its address, so the author can see what it pointed at,
 * and is reported through broken(). The change pass tells the author once when the count rises,
 * instead of on every keystroke. link-check reports the same link as a missing section, with its
 * own wording for a figure or table reference.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('cross-references')):
 *   targets()        [{ kind, n, id, caption, label }] in document order
 *   insert(index)    inserts the reference to that target at the caret
 *   renumber()       rewrites every reference from the current order
 *   broken()         [{ href, text }] for references whose target is gone
 *
 * The "All references" command lists every figure and table with the number of references
 * that point at it, and every reference whose target is gone, each with a "Go to" button.
 * That is the one place where the author sees a reference that no text uses and a target that
 * no reference reaches.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      crossReferences: 'Cross-reference',
      crossRefInsert: 'Insert reference',
      crossRefNone: 'There are no figures or tables to reference.',
      crossRefFigure: 'Figure',
      crossRefTable: 'Table',
      crossRefHint: 'Pick a figure or table to reference.',
      crossRefPanel: 'All references',
      crossRefUses: '{count} references',
      crossRefUsesOne: '1 reference',
      crossRefUnused: 'No reference yet',
      crossRefBrokenList: 'References whose target is gone',
      crossRefGoTo: 'Go to',
      crossRefBroken: '{count} figure or table reference(s) point to something that is gone.'
    },
    de: {
      crossReferences: 'Querverweis',
      crossRefInsert: 'Verweis einfügen',
      crossRefNone: 'Es gibt keine Abbildungen oder Tabellen zum Verweisen.',
      crossRefFigure: 'Abbildung',
      crossRefTable: 'Tabelle',
      crossRefHint: 'Wählen Sie eine Abbildung oder Tabelle für den Verweis.',
      crossRefPanel: 'Alle Verweise',
      crossRefUses: '{count} Verweise',
      crossRefUsesOne: 'Ein Verweis',
      crossRefUnused: 'Noch kein Verweis',
      crossRefBrokenList: 'Verweise ohne Ziel',
      crossRefGoTo: 'Dorthin',
      crossRefBroken: '{count} Abbildungs- oder Tabellenverweis(e) zeigen auf ein Element, das nicht mehr vorhanden ist.'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'cross-references',
    displayName: 'Cross-references',
    strings: strings,

    init: function (ed) {
      var t = function (key, vars) { return ed.t(key, vars); };

      function figureList() {
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('figure'), function (fig) {
          if (fig.querySelector('img, figcaption')) out.push(fig);
        });
        return out;
      }

      function tableList() {
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('table'), function (table) {
          if (table.querySelector('caption')) out.push(table);
        });
        return out;
      }

      function captionOf(el) {
        var cap = el.querySelector('figcaption') || el.querySelector('caption');
        var text = cap && cap.textContent;
        if (!text) {
          var img = el.querySelector('img');
          text = img && img.getAttribute('alt');
        }
        return String(text || '').replace(/\s+/g, ' ').trim();
      }

      /** Keeps an existing id; gives a new target one that no other element uses. */
      function ensureId(el, prefix, n) {
        if (el.id) return el.id;
        var id = prefix + '-' + n;
        var used = ed.editable.querySelector('[id="' + id.replace(/"/g, '\\"') + '"]');
        while (used && used !== el) {
          n += 1;
          id = prefix + '-' + n;
          used = ed.editable.querySelector('[id="' + id.replace(/"/g, '\\"') + '"]');
        }
        el.id = id;
        return id;
      }

      function targets() {
        var out = [];
        figureList().forEach(function (fig, i) {
          var n = i + 1;
          var caption = captionOf(fig);
          out.push({
            kind: 'figure', n: n, id: ensureId(fig, 'ad-fig', n), caption: caption,
            label: t('crossRefFigure') + ' ' + n + (caption ? ' — ' + caption : '')
          });
        });
        tableList().forEach(function (table, i) {
          var n = i + 1;
          var caption = captionOf(table);
          out.push({
            kind: 'table', n: n, id: ensureId(table, 'ad-tab', n), caption: caption,
            label: t('crossRefTable') + ' ' + n + (caption ? ' — ' + caption : '')
          });
        });
        return out;
      }

      /** Rewrites the text of every reference from the current order. Returns true on a change. */
      function renumber() {
        var list = targets();
        var byId = {};
        list.forEach(function (item) { byId[item.id] = item; });
        var changed = false;
        Array.prototype.forEach.call(ed.editable.querySelectorAll('a.ad-xref'), function (link) {
          var href = link.getAttribute('href') || '';
          if (href.charAt(0) !== '#') return;
          var item = byId[href.slice(1)];
          if (!item) return;
          var text = (item.kind === 'figure' ? t('crossRefFigure') : t('crossRefTable')) + ' ' + item.n;
          if (link.textContent !== text) {
            link.textContent = text;
            changed = true;
          }
        });
        return changed;
      }

      /** References whose target id is not in the content, in document order. */
      function broken() {
        var byId = {};
        targets().forEach(function (item) { byId[item.id] = item; });
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('a.ad-xref'), function (link) {
          var href = link.getAttribute('href') || '';
          if (href.charAt(0) !== '#' || byId[href.slice(1)]) return;
          out.push({ href: href, text: (link.textContent || '').replace(/\s+/g, ' ').trim() });
        });
        return out;
      }

      /** The reference links that point at one target id. */
      function usesOf(id) {
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('a.ad-xref'), function (link) {
          if ((link.getAttribute('href') || '') === '#' + id) out.push(link);
        });
        return out;
      }

      /** Builds a selection over one element and closes the dialogs. */
      function selectElement(el) {
        if (!el) return false;
        var range = document.createRange();
        range.selectNode(el);
        ed.editable.focus();
        ed._setSelectionRange(range);
        if (typeof el.scrollIntoView === 'function') {
          try { el.scrollIntoView({ block: 'center' }); } catch (err) { el.scrollIntoView(); }
        }
        if (typeof ed.closeModals === 'function') ed.closeModals();
        return true;
      }

      /** Selects the target with this id, so the author can see where the reference points. */
      function goTo(id) {
        return selectElement(ed.editable.querySelector('[id="' + String(id).replace(/"/g, '\\"') + '"]'));
      }

      /** Selects the reference link with this address, for a target that is gone. */
      function goToRef(href) {
        var links = ed.editable.querySelectorAll('a.ad-xref'), i;
        for (i = 0; i < links.length; i++) {
          if ((links[i].getAttribute('href') || '') === href) return selectElement(links[i]);
        }
        return false;
      }

      /** The count of references, in words: "1 reference", "2 references", "No reference yet". */
      function usesText(count) {
        if (!count) return t('crossRefUnused');
        return count === 1 ? t('crossRefUsesOne') : t('crossRefUses', { count: count });
      }

      function insert(index) {
        var list = targets();
        var item = list[index];
        if (!item) return false;
        ed._restoreRange();
        var link = document.createElement('a');
        link.className = 'ad-xref';
        link.setAttribute('href', '#' + item.id);
        link.textContent = (item.kind === 'figure' ? t('crossRefFigure') : t('crossRefTable')) + ' ' + item.n;
        if (ed._pushHistory) ed._pushHistory();
        var range = ed._currentRange();
        if (range) {
          range.deleteContents();
          range.insertNode(link);
          var after = document.createRange();
          after.setStartAfter(link);
          after.collapse(true);
          ed._setSelectionRange(after);
        } else {
          ed.editable.appendChild(link);
        }
        ed.afterEdit();
        return true;
      }

      ed.registerModal('cross-references', function (api) {
        var kit = AuroraDocs.dialog;
        var list = targets();
        if (!list.length) {
          api.body.appendChild(AuroraDocs.make('p', { text: t('crossRefNone') }));
          return;
        }
        api.body.appendChild(AuroraDocs.make('p', { text: t('crossRefHint') }));
        list.forEach(function (item, index) {
          var button = kit.button('secondary', item.label);
          button.setAttribute('aria-label', t('crossRefInsert') + ': ' + item.label);
          button.addEventListener('click', function () {
            api.close();
            insert(index);
          });
          // One row each, so a long list of figures reads as a list and not a row of buttons.
          api.body.appendChild(AuroraDocs.make('div', null, [button]));
        });
      });

      ed.addCommand({
        name: 'crossReferences',
        group: 'insert',
        type: 'button',
        label: 'crossReferences',
        icon: 'xref',
        run: function () {
          ed.openModal('cross-references', { title: 'crossReferences' });
        }
      });

      ed.registerModal('cross-reference-panel', function (api) {
        var kit = AuroraDocs.dialog;
        var list = targets();
        if (!list.length) {
          api.body.appendChild(AuroraDocs.make('p', { text: t('crossRefNone') }));
          return;
        }
        var ul = document.createElement('ul');
        ul.className = 'ad-xref-panel';
        list.forEach(function (item) {
          var li = document.createElement('li');
          var label = document.createElement('span');
          label.textContent = item.label;
          li.appendChild(label);
          var count = document.createElement('span');
          count.className = 'aurora-field-hint';
          count.textContent = usesText(usesOf(item.id).length);
          li.appendChild(count);
          var go = kit.button('secondary', t('crossRefGoTo'));
          go.setAttribute('aria-label', t('crossRefGoTo') + ': ' + item.label);
          go.addEventListener('click', function () { goTo(item.id); });
          li.appendChild(go);
          ul.appendChild(li);
        });
        api.body.appendChild(ul);

        var dead = broken();
        if (!dead.length) return;
        var heading = document.createElement('p');
        heading.textContent = t('crossRefBrokenList');
        api.body.appendChild(heading);
        var box = document.createElement('ul');
        box.className = 'ad-xref-panel';
        dead.forEach(function (item) {
          var li = document.createElement('li');
          var label = document.createElement('span');
          label.textContent = item.text || item.href;
          li.appendChild(label);
          var go = kit.button('secondary', t('crossRefGoTo'));
          go.setAttribute('aria-label', t('crossRefGoTo') + ': ' + (item.text || item.href));
          go.addEventListener('click', function () { goToRef(item.href); });
          li.appendChild(go);
          box.appendChild(li);
        });
        api.body.appendChild(box);
      });

      ed.addCommand({
        name: 'crossReferencePanel',
        group: 'insert',
        type: 'button',
        label: 'crossRefPanel',
        icon: 'xref',
        run: function () {
          ed.openModal('cross-reference-panel', { title: 'crossRefPanel' });
        }
      });

      // Keep numbers right after any edit. The pass changes only link text, so it does not
      // call afterEdit() and cannot feed itself.
      var pending = false;
      // The last count the author was told about, so a held key does not repeat the notice.
      var told = 0;
      ed.on('change', function () {
        if (pending) return;
        pending = true;
        setTimeout(function () {
          pending = false;
          renumber();
          var count = broken().length;
          if (count && count !== told) ed.notify(t('crossRefBroken', { count: count }), 'error');
          told = count;
        }, 0);
      });

      return { targets: targets, insert: insert, renumber: renumber, broken: broken, goTo: goTo };
    }
  });
})(window.AuroraDocs);
