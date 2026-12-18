/* Plugin: anchors. Lists the id targets of a document, inserts an anchor marker at the caret,
 * inserts a jump link to a target and removes an id again.
 *
 * Saved markup:
 *   marker: <span id="intro" class="ad-anchor" title="Anchor: intro"></span>
 *   link:   <a href="#intro">Selected text</a>
 *
 * An anchor is a plain id, so headings and other blocks can be targets too. The dialog lists every
 * element with an id and lets the writer jump to, link to or remove it.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('anchors')):
 *   anchors()            [{ id, tag, label }] in document order
 *   insert(name)         inserts an anchor marker at the caret; returns true or false
 *   link(name, text?)    inserts a link to an existing anchor; returns true or false
 *   goTo(name)           scrolls to an anchor; returns true when found
 *   remove(name)         removes an id, or the marker; returns true or false
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      anchors: 'Anchors',
      anchorsTitle: 'Anchors',
      anchorsName: 'Anchor name',
      anchorsNameHint: 'Use letters, digits and hyphens. The name becomes a link target.',
      anchorsList: 'Document anchors',
      anchorsEmpty: 'There are no anchors yet.',
      anchorsInsert: 'Insert anchor',
      anchorsLink: 'Insert link',
      anchorsGoTo: 'Go to',
      anchorsRemove: 'Remove',
      anchorsExists: 'An anchor with this name already exists.',
      anchorsMissing: 'No anchor has that name.',
      anchorsAsk: 'Enter an anchor name first.',
      anchorsInserted: 'Anchor inserted',
      anchorsLinked: 'Link inserted',
      anchorsRemoved: 'Anchor removed'
    },
    de: {
      anchors: 'Sprungmarken',
      anchorsTitle: 'Sprungmarken',
      anchorsName: 'Name der Sprungmarke',
      anchorsNameHint: 'Buchstaben, Ziffern und Bindestriche verwenden. Der Name wird zum Linkziel.',
      anchorsList: 'Sprungmarken im Dokument',
      anchorsEmpty: 'Es gibt noch keine Sprungmarken.',
      anchorsInsert: 'Sprungmarke einfügen',
      anchorsLink: 'Link einfügen',
      anchorsGoTo: 'Dorthin',
      anchorsRemove: 'Entfernen',
      anchorsExists: 'Eine Sprungmarke mit diesem Namen gibt es bereits.',
      anchorsMissing: 'Keine Sprungmarke hat diesen Namen.',
      anchorsAsk: 'Bitte zuerst einen Namen eingeben.',
      anchorsInserted: 'Sprungmarke eingefügt',
      anchorsLinked: 'Link eingefügt',
      anchorsRemoved: 'Sprungmarke entfernt'
    }
  };

  function slug(text) {
    return String(text || '').toLowerCase().trim()
      .split(/[^a-z0-9\u00C0-\uFFFF]+/)
      .filter(function (part) { return !!part; })
      .join('-');
  }

  function labelOf(el, id) {
    var text = String(el.getAttribute('title') || el.textContent || '').trim().split(/\s+/).join(' ');
    return text ? text.slice(0, 80) : id;
  }

  AuroraDocs.registerPlugin({
    name: 'anchors',
    displayName: 'Anchors',
    strings: strings,

    init: function (ed) {
      var t = function (key) { return ed.t(key); };

      function find(id) {
        var all = ed.editable.querySelectorAll('[id]');
        for (var i = 0; i < all.length; i++) {
          if (all[i].id === id) return all[i];
        }
        return null;
      }

      function anchors() {
        var out = [];
        Array.prototype.forEach.call(ed.editable.querySelectorAll('[id]'), function (el) {
          var id = el.id;
          if (!id) return;
          out.push({ id: id, tag: el.nodeName.toLowerCase(), label: labelOf(el, id) });
        });
        return out;
      }

      function insert(name) {
        var id = slug(name);
        if (!id) {
          ed.notify(t('anchorsAsk'), 'error');
          return false;
        }
        if (find(id) || document.getElementById(id)) {
          ed.notify(t('anchorsExists'), 'error');
          return false;
        }
        if (ed._restoreRange) ed._restoreRange();
        var range = ed._currentRange();
        var span = document.createElement('span');
        span.id = id;
        span.className = 'ad-anchor';
        span.setAttribute('title', t('anchorsName') + ': ' + id);
        if (ed._pushHistory) ed._pushHistory();
        if (range && ed.editable.contains(range.startContainer)) {
          range.deleteContents();
          range.insertNode(span);
          var after = document.createRange();
          after.setStartAfter(span);
          after.collapse(true);
          ed._setSelectionRange(after);
        } else {
          var block = ed.editable.lastElementChild || ed.editable;
          block.appendChild(span);
        }
        ed.afterEdit();
        ed.notify(t('anchorsInserted'), 'ok', 1500);
        return true;
      }

      function link(name, text) {
        var id = slug(name);
        if (!find(id)) {
          ed.notify(t('anchorsMissing'), 'error');
          return false;
        }
        var sel = window.getSelection && window.getSelection();
        var label = String(text == null ? (sel && !sel.isCollapsed ? sel.toString() : id) : text)
          .trim().split(/\s+/).join(' ') || id;
        var a = document.createElement('a');
        a.href = '#' + id;
        a.textContent = label;
        if (ed._restoreRange) ed._restoreRange();
        ed.insertHTML(a.outerHTML);
        ed.notify(t('anchorsLinked'), 'ok', 1500);
        return true;
      }

      function goTo(name) {
        var el = find(slug(name));
        if (!el) {
          ed.notify(t('anchorsMissing'), 'error');
          return false;
        }
        if (typeof el.scrollIntoView === 'function') {
          try { el.scrollIntoView({ block: 'center' }); } catch (e) { el.scrollIntoView(); }
        }
        return true;
      }

      function remove(name) {
        var el = find(slug(name));
        if (!el) {
          ed.notify(t('anchorsMissing'), 'error');
          return false;
        }
        if (ed._pushHistory) ed._pushHistory();
        if (el.classList && el.classList.contains('ad-anchor') && !el.textContent.trim()) {
          if (el.parentNode) el.parentNode.removeChild(el);
        } else {
          el.removeAttribute('id');
        }
        ed.afterEdit();
        ed.notify(t('anchorsRemoved'), 'ok', 1500);
        return true;
      }

      ed.registerModal('anchors', function (api) {
        var kit = AuroraDocs.dialog;
        var nameInput = kit.input('text', '', { 'aria-label': t('anchorsName') });
        var hint = document.createElement('p');
        hint.textContent = t('anchorsNameHint');
        api.body.appendChild(kit.field(t('anchorsName'), nameInput));
        api.body.appendChild(hint);

        var list = anchors();
        var heading = document.createElement('h4');
        heading.textContent = t('anchorsList');
        api.body.appendChild(heading);
        if (!list.length) {
          var empty = document.createElement('p');
          empty.textContent = t('anchorsEmpty');
          api.body.appendChild(empty);
        } else {
          var ul = document.createElement('ul');
          ul.className = 'ad-anchor-list';
          list.forEach(function (item) {
            var label = document.createElement('span');
            label.textContent = item.label + ' (' + item.id + ')';
            var li = document.createElement('li');
            li.appendChild(label);
            var go = kit.button('secondary', t('anchorsGoTo'));
            go.setAttribute('aria-label', t('anchorsGoTo') + ': ' + item.id);
            go.addEventListener('click', function () { api.close(); goTo(item.id); });
            var linkBtn = kit.button('secondary', t('anchorsLink'));
            linkBtn.setAttribute('aria-label', t('anchorsLink') + ': ' + item.id);
            linkBtn.addEventListener('click', function () { api.close(); link(item.id); });
            var removeBtn = kit.button('secondary', t('anchorsRemove'));
            removeBtn.setAttribute('aria-label', t('anchorsRemove') + ': ' + item.id);
            removeBtn.addEventListener('click', function () { api.close(); remove(item.id); });
            li.appendChild(go);
            li.appendChild(linkBtn);
            li.appendChild(removeBtn);
            ul.appendChild(li);
          });
          api.body.appendChild(ul);
        }

        kit.foot(api, t('anchorsInsert'), function () {
          if (!nameInput.value.trim()) { nameInput.focus(); return; }
          api.close();
          insert(nameInput.value);
        });
        setTimeout(function () { nameInput.focus(); }, 0);
      });

      ed.addCommand({
        name: 'anchors', group: 'insert', type: 'button', label: 'anchors', icon: 'link',
        run: function () { ed.openModal('anchors', { title: 'anchorsTitle' }); }
      });

      return { anchors: anchors, insert: insert, link: link, goTo: goTo, remove: remove };
    }
  });
})(window.AuroraDocs);
