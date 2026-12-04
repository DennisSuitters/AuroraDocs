/* Plugin: code-block language. When the caret is in a code block (<pre>), a
 * toolbar control sets its language. The language is stored as data-lang and a
 * class language-<name> (the usual Prism/highlight.js convention), and the block
 * shows its language name in a small label.
 *
 * Options: {languages: [{id, label}, ...] (default common set), onChange: fn(id)}
 * Also exposes api.languages(), api.setLanguage(id), api.getLanguage().
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { 'code-lang': 'Code language', codeLangPlain: 'Plain text', codeLangNone: 'No code block' },
    de: {
      'code-lang': 'Programmiersprache',
      codeLangPlain: 'Nur Text',
      codeLangNone: 'Kein Codeblock'
    }
  };

  var DEFAULT_LANGS = [
    { id: 'plain', label: 'Plain text' },
    { id: 'javascript', label: 'JavaScript' },
    { id: 'typescript', label: 'TypeScript' },
    { id: 'python', label: 'Python' },
    { id: 'php', label: 'PHP' },
    { id: 'html', label: 'HTML' },
    { id: 'css', label: 'CSS' },
    { id: 'json', label: 'JSON' },
    { id: 'bash', label: 'Bash' },
    { id: 'sql', label: 'SQL' }
  ];

  function codeBlockAt(ed) {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var node = sel.getRangeAt(0).startContainer;
    if (node.nodeType === 3) node = node.parentNode;
    var pre = node && node.closest ? node.closest('pre') : null;
    return pre && ed.editable.contains(pre) ? pre : null;
  }

  function setLang(pre, id) {
    // Remove any previous language class, then set the new one.
    Array.prototype.slice.call(pre.classList).forEach(function (c) {
      if (c.indexOf('language-') === 0) pre.classList.remove(c);
    });
    if (id && id !== 'plain') {
      pre.classList.add('language-' + id);
      pre.setAttribute('data-lang', id);
    } else {
      pre.removeAttribute('data-lang');
    }
  }

  AuroraDocs.registerPlugin({
    name: 'code-lang',
    displayName: 'Code language',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ languages: null, onChange: null }, opts || {});
      var langs = (cfg.languages || DEFAULT_LANGS).map(function (l) {
        return { id: l.id, label: l.label || l.id };
      });

      ed.addCommand({
        name: 'code-lang', group: 'insert', type: 'font', label: 'code-lang', text: 'codeLangNone',
        active: function (ed2) { return !!codeBlockAt(ed2); },
        enabled: function (ed2) { return !!codeBlockAt(ed2); },
        popover: function (ed2) {
          var pre = codeBlockAt(ed2);
          if (!pre) return null;
          var current = pre.getAttribute('data-lang') || 'plain';
          var wrap = AuroraDocs.make('div', { class: 'aurora-palette-title-wrap' });
          wrap.appendChild(ed2._listPopover(langs.map(function (l) {
            return { label: l.label, value: l.id, checked: l.id === current };
          }), function (id) {
            var target = codeBlockAt(ed2);
            if (!target) return;
            ed2._pushHistory();
            setLang(target, id);
            label(target);
            ed2.afterEdit();
            if (typeof cfg.onChange === 'function') cfg.onChange.call(ed2, id);
          }));
          return wrap;
        }
      });

      // Show the language name in the block's corner.
      function label(pre) {
        var id = pre.getAttribute('data-lang');
        var found = langs.filter(function (l) { return l.id === id; })[0];
        if (id && found) pre.setAttribute('data-lang-label', found.label);
        else pre.removeAttribute('data-lang-label');
      }

      function refreshButton() {
        var button = ed.root.querySelector('button[data-cmd="code-lang"]');
        if (!button) return;
        var text = button.querySelector('.aurora-btn-text');
        var pre = codeBlockAt(ed);
        var shown;
        if (!pre) shown = ed.t('codeLangNone');
        else {
          var id = pre.getAttribute('data-lang') || 'plain';
          var found = langs.filter(function (l) { return l.id === id; })[0];
          shown = found ? found.label : ed.t('codeLangPlain');
        }
        if (text) text.textContent = shown;
        // The accessible name contains the visible text: command label plus the current value.
        button.setAttribute('aria-label', ed.t('code-lang') + ': ' + shown);
      }

      ed.on('change', function () {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('pre'), label);
        refreshButton();
      });
      document.addEventListener('selectionchange', refreshButton);
      ed.on('ready', function () {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('pre'), label);
        refreshButton();
      });

      return {
        languages: function () { return langs.slice(); },
        getLanguage: function () {
          var pre = codeBlockAt(ed);
          return pre ? (pre.getAttribute('data-lang') || 'plain') : null;
        },
        setLanguage: function (id) {
          var pre = codeBlockAt(ed);
          if (!pre) return false;
          setLang(pre, id); label(pre); ed.afterEdit(); refreshButton();
          return true;
        }
      };
    },
    destroy: function () { /* the toolbar button is removed with the editor */ }
  });
})(window.AuroraDocs);
