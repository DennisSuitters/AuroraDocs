/* Plugin: callouts. Inserts a note, tip, warning or danger box at the caret.
 *
 * Saved markup (sanitised elements and attributes only):
 *   <div class="ad-callout ad-callout-note" style="background-color:#eef4ff;border:1px solid #9db8e8;padding:8px 12px">
 *     <p class="ad-callout-title">Note</p><p>The text.</p>
 *   </div>
 *
 * The colours are inline as well as on the class, because the email profile strips classes but
 * keeps the allowed inline declarations. A saved page keeps both.
 *
 * Options:
 *   defaultType: 'note'    the type the dialog starts with
 *
 * Public API (editor.getPlugin('callouts')):
 *   insert(type, title, body)   adds a box at the caret
 *   types()                     the type names, in toolbar order
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      callouts: 'Callout',
      calloutNote: 'Note',
      calloutTip: 'Tip',
      calloutWarning: 'Warning',
      calloutDanger: 'Danger',
      calloutTitle: 'Callout title',
      calloutType: 'Type',
      calloutBody: 'Text',
      calloutInsert: 'Insert callout',
      calloutInserted: 'Callout inserted'
    },
    de: {
      callouts: 'Hinweisbox',
      calloutNote: 'Notiz',
      calloutTip: 'Tipp',
      calloutWarning: 'Warnung',
      calloutDanger: 'Gefahr',
      calloutTitle: 'Titel der Box',
      calloutType: 'Art',
      calloutBody: 'Text',
      calloutInsert: 'Box einfügen',
      calloutInserted: 'Box eingefügt'
    }
  };

  var TYPES = {
    note: { label: 'calloutNote', cls: 'ad-callout-note', bg: '#eef4ff', border: '#9db8e8' },
    tip: { label: 'calloutTip', cls: 'ad-callout-tip', bg: '#eefaf1', border: '#8cc9a0' },
    warning: { label: 'calloutWarning', cls: 'ad-callout-warning', bg: '#fff7e6', border: '#e0b25c' },
    danger: { label: 'calloutDanger', cls: 'ad-callout-danger', bg: '#fdeeee', border: '#e09a9a' }
  };

  AuroraDocs.registerPlugin({
    name: 'callouts',
    displayName: 'Callouts',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ defaultType: 'note' }, options || {});
      var t = function (k) { return ed.t(k); };
      var seq = 0;

      function typeOf(name) {
        return TYPES[name] ? name : 'note';
      }

      /** The block-level element around a node, or null at the editable root. */
      function blockAt(node) {
        var el = node && node.nodeType === 1 ? node : node && node.parentNode;
        while (el && el !== ed.editable) {
          if (/^(P|DIV|H[1-6]|LI|BLOCKQUOTE|PRE|TABLE|FIGURE|UL|OL|DETAILS|FORM)$/.test(el.nodeName)) return el;
          el = el.parentNode;
        }
        return null;
      }

      function bodyParagraphs(body) {
        var text = String(body == null ? '' : body);
        var lines = text.split(/\r?\n/);
        var out = [];
        for (var i = 0; i < lines.length; i++) {
          var p = document.createElement('p');
          if (lines[i]) p.textContent = lines[i];
          else p.appendChild(document.createElement('br'));
          out.push(p);
        }
        return out;
      }

      function make(type, title, body) {
        var kind = TYPES[typeOf(type)];
        var box = document.createElement('div');
        box.className = 'ad-callout ' + kind.cls;
        box.style.backgroundColor = kind.bg;
        box.style.border = '1px solid ' + kind.border;
        box.style.padding = '8px 12px';
        var head = document.createElement('p');
        head.className = 'ad-callout-title';
        head.textContent = String(title || '').trim() || t(kind.label);
        box.appendChild(head);
        var paras = bodyParagraphs(body);
        for (var i = 0; i < paras.length; i++) box.appendChild(paras[i]);
        return box;
      }

      /** Puts the caret in the first body paragraph of a box. */
      function focusBody(box) {
        var p = box.querySelector('p:not(.ad-callout-title)');
        if (!p) return;
        var r = document.createRange();
        r.selectNodeContents(p);
        r.collapse(true);
        ed._setSelectionRange(r);
      }

      function insert(type, title, body) {
        var box = make(type, title, body);
        if (ed._pushHistory) ed._pushHistory();
        var range = ed._currentRange() || ed._restoreRange();
        var block = range ? blockAt(range.startContainer) : null;
        if (block && block.parentNode) {
          block.parentNode.insertBefore(box, block.nextSibling);
        } else if (range && ed.editable.contains(range.startContainer)) {
          range.collapse(false);
          range.insertNode(box);
        } else {
          ed.editable.appendChild(box);
        }
        focusBody(box);
        ed.afterEdit();
        ed.notify(t('calloutInserted'), 'ok', 1500);
        return box;
      }

      function field(id, labelText, control) {
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.setAttribute('for', id);
        label.textContent = labelText;
        control.id = id;
        wrap.appendChild(label);
        wrap.appendChild(control);
        return wrap;
      }

      ed.registerModal('callouts', function (api) {
        var n = ++seq;
        var select = document.createElement('select');
        var names = Object.keys(TYPES);
        for (var i = 0; i < names.length; i++) {
          var opt = document.createElement('option');
          opt.value = names[i];
          opt.textContent = t(TYPES[names[i]].label);
          if (names[i] === typeOf(cfg.defaultType)) opt.selected = true;
          select.appendChild(opt);
        }
        var title = document.createElement('input');
        title.type = 'text';
        title.setAttribute('aria-label', t('calloutTitle'));
        var body = document.createElement('textarea');
        body.rows = 3;
        body.setAttribute('aria-label', t('calloutBody'));

        api.body.appendChild(field('ad-callout-type-' + n, t('calloutType'), select));
        api.body.appendChild(field('ad-callout-title-' + n, t('calloutTitle'), title));
        api.body.appendChild(field('ad-callout-body-' + n, t('calloutBody'), body));

        var add = document.createElement('button');
        add.type = 'button';
        add.className = 'aurora-primary';
        add.textContent = t('calloutInsert');
        add.addEventListener('click', function () {
          api.close();
          insert(select.value, title.value, body.value);
        });
        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', api.close);
        api.foot.appendChild(cancel);
        api.foot.appendChild(add);
        setTimeout(function () { select.focus(); }, 0);
      });

      // A direct note for the demo and for a host that has the text on the clipboard.
      ed.addCommand({
        name: 'calloutNote', group: 'insert', type: 'button', label: 'calloutNote', icon: 'callouts',
        run: function () { insert('note', '', ''); }
      });

      ed.addCommand({
        name: 'callouts', group: 'insert', type: 'button', label: 'callouts', icon: 'callouts',
        run: function () { ed.openModal('callouts'); }
      });

      return {
        insert: insert,
        types: function () { return Object.keys(TYPES); }
      };
    }
  });
})(window.AuroraDocs);
