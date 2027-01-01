/* Plugin: document outline.
 *
 * A live heading tree beside the editor. Each entry scrolls to its heading and places the caret
 * there, so long documents can be navigated without searching. The panel is part of the editor
 * shell, not saved content.
 *
 * API: editor.getPlugin('outline') => { open(), close(), toggle(), refresh(), headings() }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { outline: 'Document outline', outlineEmpty: 'Add headings to see the outline.', outlineClose: 'Close outline' },
    de: { outline: 'Dokumentgliederung', outlineEmpty: 'Fügen Sie Überschriften hinzu, um die Gliederung zu sehen.', outlineClose: 'Gliederung schließen' }
  };

  AuroraDocs.registerPlugin({
    name: 'outline',
    displayName: 'Document outline',
    strings: strings,

    init: function (ed, options) {
      var opts = Object.assign({ levels: '123456', startOpen: false }, options || {});
      var panel = AuroraDocs.make('aside', { class: 'aurora-outline', 'aria-label': ed.t('outline') });
      var opener = null;
      var head = AuroraDocs.make('div', { class: 'aurora-outline-head' });
      var closeBtn = AuroraDocs.make('button', { type: 'button', class: 'aurora-outline-close', 'aria-label': ed.t('outlineClose'), text: '×' });
      var title = AuroraDocs.make('strong', { text: ed.t('outline') });
      var list = AuroraDocs.make('nav', { class: 'aurora-outline-list', 'aria-label': ed.t('outline') });
      head.appendChild(title); head.appendChild(closeBtn); panel.appendChild(head); panel.appendChild(list);
      ed.root.appendChild(panel);

      function refresh() {
        var headings = Array.prototype.slice.call(ed.editable.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter(function (h) {
          return opts.levels.indexOf(h.nodeName.charAt(1)) >= 0;
        });
        list.textContent = '';
        if (!headings.length) {
          list.appendChild(AuroraDocs.make('p', { class: 'aurora-outline-empty', text: ed.t('outlineEmpty') }));
          return;
        }
        headings.forEach(function (h) {
          var item = AuroraDocs.make('button', { type: 'button', class: 'aurora-outline-item', 'data-level': h.nodeName.charAt(1), text: h.textContent || h.nodeName.toLowerCase() });
          item.style.paddingLeft = (8 + (Number(h.nodeName.charAt(1)) - 1) * 14) + 'px';
          item.addEventListener('click', function () {
            h.scrollIntoView({ block: 'center', behavior: 'smooth' });
            var r = document.createRange(); r.selectNodeContents(h); r.collapse(true);
            var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
            ed._savedRange = r.cloneRange();
            ed.editable.focus();
          });
          list.appendChild(item);
        });
      }

      function open(btn) {
        opener = btn || null;
        panel.hidden = false;
        ed.root.classList.add('aurora-outline-open');
        refresh();
      }
      function close() {
        panel.hidden = true;
        panel.setAttribute('hidden', '');
        ed.root.classList.remove('aurora-outline-open');
        opener = null;
      }
      function closeFromPanel() {
        var target = opener;
        opener = null;
        close();
        if (target && target.isConnected && target.focus) {
          try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
        }
      }
      closeBtn.addEventListener('click', closeFromPanel);
      panel.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFromPanel(); }
      });
      var timer = null;
      ed.on('change', function () { clearTimeout(timer); timer = setTimeout(refresh, 250); });
      ed.on('destroy', function () { clearTimeout(timer); panel.remove(); });
      if (opts.startOpen) open(); else panel.hidden = true;

      ed.addCommand({
        name: 'outline', group: 'view', label: 'outline', icon: 'toc', ribbonTab: 'view',
        run: function (editor, btn) { if (panel.hidden) open(btn); else close(); }
      });

      return {
        open: open, close: close,
        toggle: function () { panel.hidden ? open() : close(); },
        refresh: refresh,
        headings: function () { return Array.prototype.map.call(list.querySelectorAll('.aurora-outline-item'), function (b) { return b.textContent; }); }
      };
    }
  });
})(window.AuroraDocs);
