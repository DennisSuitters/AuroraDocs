/* Plugin: context menu entry to change the class of the selected block (or the element
 * under the pointer) from an option list.
 * Options: {classes: [{label:'Note', value:'note'}, ...], removeLabel: 'No class'}
 * Also reads the list from ed.options.classes when none is given here.
 */
(function (AuroraDocs) {
  'use strict';
  var strings = { en: { classMenu: 'Set class', noClass: 'No class', classTitle: 'Class' },
    de: {
      classMenu: 'Klasse festlegen',
      noClass: 'Keine Klasse',
      classTitle: 'Klasse'
    } };

  AuroraDocs.registerPlugin({
    name: 'class-menu',
    displayName: 'Class menu',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ classes: null }, opts || {});
      var list = cfg.classes || ed.options.classes || [];
      list = list.map(function (c) {
        return typeof c === 'string' ? { label: c, value: c } : c;
      });

      ed.addContextMenuHook(function (target) {
        var el = target && target.nodeType === 1 ? target : target && target.parentNode;
        // Images, links, media and table cells are not text blocks. Check the clicked element
        // itself first: its paragraph would otherwise be found by closest() and offered classes.
        if (!el || !el.closest || el.closest('img,video,audio,a,td,th')) return [];
        var block = el.closest('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,div,figure');
        if (!block || !ed.editable.contains(block) || block === ed.editable) return [];
        var current = (block.getAttribute('class') || '').split(/\s+/).filter(Boolean);
        var items = [{ title: 'classMenu' }];
        list.forEach(function (c) {
          var has = current.indexOf(c.value) >= 0;
          items.push({ label: (has ? '✓ ' : '') + c.label, run: function () {
            var cls = current.slice();
            if (has) cls = cls.filter(function (x) { return x !== c.value; });
            else cls.push(c.value);
            if (cls.length) block.setAttribute('class', cls.join(' ')); else block.removeAttribute('class');
            ed.afterEdit();
          } });
        });
        items.push({ label: ed.t('noClass') || 'No class', run: function () {
          block.removeAttribute('class');
          ed.afterEdit();
        } });
        return items;
      });
      return { classes: list };
    }
  });
})(window.AuroraDocs);
