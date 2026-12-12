/* Plugin: code highlighting. Colours code blocks without a library. The colour is a class on a
 * span, never an inline colour, so a theme can repaint it and the saved HTML stays small:
 *
 *   <pre><code class="language-javascript"><span class="ad-tok-keyword">const</span> ready
 *     <span class="ad-tok-keyword">=</span> <span class="ad-tok-keyword">true</span>;</code></pre>
 *
 * The language comes from a class set by the code-lang plugin (`language-javascript`, `lang-js`)
 * or from a small guess. Only the common languages are read: javascript, json, html, css,
 * python, sql and shell. Any other block is left as plain text instead of being half-coloured.
 *
 * Options: none beyond the editor's pluginOptions entry.
 *
 * Public API (editor.getPlugin('code-highlight')):
 *   highlight()   colours every code block, and returns the number it changed
 *   clear()       removes the colour spans, and returns the number it changed
 *   languages()   the language ids it can read
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      codeHighlight: 'Highlight code', codeHighlightClear: 'Clear highlighting',
      codeHighlighted: 'Code highlighted', codeCleared: 'Highlighting cleared',
      codeNoBlocks: 'There are no code blocks on this page.', codeLanguage: 'Language',
      codeAuto: 'Detect'
    },
    de: {
      codeHighlight: 'Code hervorheben', codeHighlightClear: 'Hervorhebung entfernen',
      codeHighlighted: 'Code hervorgehoben', codeCleared: 'Hervorhebung entfernt',
      codeNoBlocks: 'Auf dieser Seite gibt es keine Codeblöcke.', codeLanguage: 'Sprache',
      codeAuto: 'Erkennen'
    }
  };

  var ALIASES = {
    js: 'javascript', mjs: 'javascript', cjs: 'javascript', jsx: 'javascript',
    ts: 'javascript', tsx: 'javascript', javascript: 'javascript',
    json: 'json',
    html: 'html', htm: 'html', xml: 'html', svg: 'html',
    css: 'css', scss: 'css', less: 'css',
    py: 'python', python: 'python',
    sql: 'sql',
    sh: 'shell', bash: 'shell', shell: 'shell', zsh: 'shell'
  };

  var KEYWORDS = {
    javascript: 'break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch this throw try typeof var void while with yield async await of static get set true false null undefined',
    python: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None',
    sql: 'select from where insert into values update set delete create table alter drop join left right inner outer on group by order having limit offset union all as and or not null is like between distinct case when then else end primary key foreign references default index view',
    shell: 'if then else elif fi for while do done case esac function in return exit export local readonly echo cd pwd test'
  };

  var BUILTINS = {
    javascript: 'console document window Math JSON Object Array String Number Boolean Promise Date RegExp Error Map Set Symbol parseInt parseFloat isNaN require module exports',
    python: 'print len range str int float list dict set tuple open enumerate zip map filter sum min max abs sorted type isinstance super self',
    shell: 'echo cd pwd export source read test printf'
  };

  /** One pass of anchored rules; the first match at the caret wins, everything else is plain. */
  function rulesFor(language) {
    var word = function (list, cls, flags) {
      return { re: new RegExp('^\\b(?:' + list.replace(/ /g, '|') + ')\\b', flags || ''), cls: cls };
    };
    var triple = /^(?:"""[\s\S]*?"""|'''[\s\S]*?''')/;
    if (language === 'javascript') {
      return [
        { re: /^\/\/[^\n]*/, cls: 'comment' },
        { re: /^\/\*[\s\S]*?\*\//, cls: 'comment' },
        { re: /^(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)/, cls: 'string' },
        word(KEYWORDS.javascript, 'keyword'),
        word(BUILTINS.javascript, 'builtin'),
        { re: /^(?:0x[\da-fA-F]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?)\b/, cls: 'number' }
      ];
    }
    if (language === 'json') {
      return [
        { re: /^"(?:[^"\\]|\\.)*"/, cls: 'string' },
        word('true false null', 'keyword'),
        { re: /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?\b/, cls: 'number' }
      ];
    }
    if (language === 'html') {
      return [
        { re: /^<!--[\s\S]*?-->/, cls: 'comment' },
        { re: /^<!DOCTYPE[^>]*>/i, cls: 'tag' },
        { re: /^<\/?[A-Za-z][\w:.-]*/, cls: 'tag' },
        { re: /^[A-Za-z_:][\w:.-]*(?=\s*=)/, cls: 'attr' },
        { re: /^(?:"(?:[^"]|&quot;)*"|'(?:[^']|&#39;)*')/, cls: 'string' }
      ];
    }
    if (language === 'css') {
      return [
        { re: /^\/\*[\s\S]*?\*\//, cls: 'comment' },
        { re: /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/, cls: 'string' },
        { re: /^@[\w-]+/, cls: 'keyword' },
        { re: /^--?[A-Za-z][\w-]*(?=\s*:)/, cls: 'attr' },
        { re: /^#[0-9a-fA-F]{3,8}\b/, cls: 'number' },
        { re: /^\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|fr|deg)?\b/, cls: 'number' }
      ];
    }
    if (language === 'python') {
      return [
        { re: /^#[^\n]*/, cls: 'comment' },
        { re: triple, cls: 'string' },
        { re: /^(?:[rRbBuUfF]{0,2})(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/, cls: 'string' },
        word(KEYWORDS.python, 'keyword'),
        word(BUILTINS.python, 'builtin'),
        { re: /^\d+(?:\.\d+)?\b/, cls: 'number' }
      ];
    }
    if (language === 'sql') {
      return [
        { re: /^--[^\n]*/, cls: 'comment' },
        { re: /^\/\*[\s\S]*?\*\//, cls: 'comment' },
        { re: /^'(?:[^']|'')*'/, cls: 'string' },
        word(KEYWORDS.sql, 'keyword', 'i'),
        { re: /^\d+(?:\.\d+)?\b/, cls: 'number' }
      ];
    }
    if (language === 'shell') {
      return [
        { re: /^#[^\n]*/, cls: 'comment' },
        { re: /^(?:"(?:[^"\\]|\\.)*"|'[^']*')/, cls: 'string' },
        { re: /^\$(?:\{[^}]*\}|[A-Za-z_]\w*|\d)/, cls: 'builtin' },
        word(KEYWORDS.shell, 'keyword'),
        word(BUILTINS.shell, 'builtin'),
        { re: /^\d+(?:\.\d+)?\b/, cls: 'number' }
      ];
    }
    return [];
  }

  /** Splits text into { text, cls } pieces. Characters are never dropped. */
  function tokenize(text, language) {
    var rules = rulesFor(language);
    var out = [], plain = '', i = 0;
    function flush() {
      if (plain) { out.push({ text: plain, cls: null }); plain = ''; }
    }
    while (i < text.length) {
      var rest = text.slice(i);
      var hit = null;
      for (var r = 0; r < rules.length; r++) {
        var m = rest.match(rules[r].re);
        if (m && m[0].length) { hit = { text: m[0], cls: rules[r].cls }; break; }
      }
      if (hit) {
        flush();
        out.push(hit);
        i += hit.text.length;
      } else {
        plain += text.charAt(i);
        i += 1;
      }
    }
    flush();
    return out;
  }

  var LANGUAGES = ['javascript', 'json', 'html', 'css', 'python', 'sql', 'shell'];

  function alias(name) {
    var id = String(name || '').toLowerCase();
    return ALIASES[id] || null;
  }

  /** The language named by a class, or a conservative guess from the first line. */
  function languageOf(code) {
    var pre = code.parentNode;
    var names = (code.className || '') + ' ' + (pre && pre.className ? pre.className : '');
    var m = /(?:^|\s)(?:language|lang)-([\w-]+)/.exec(String(names).toLowerCase());
    if (m) return alias(m[1]);
    var text = String(code.textContent || '').replace(/^\s+/, '');
    if (!text) return null;
    if (/^</.test(text)) return 'html';
    if (/^\{\s*"/.test(text)) return 'json';
    if (/^(?:select|insert|update|delete|create|alter|with)\b/i.test(text)) return 'sql';
    if (/^(?:def|class|import|from)\b/.test(text)) return 'python';
    if (/^(?:#!|\$ |echo |if \[)/.test(text)) return 'shell';
    return 'javascript';
  }

  /** The block's text with <br> read as a line break. */
  function textOf(node) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (child) {
      if (child.nodeType === 3) out += child.nodeValue;
      else if (child.nodeType === 1) out += child.nodeName === 'BR' ? '\n' : textOf(child);
    });
    return out;
  }

  function isHighlighted(code) {
    var spans = code.getElementsByTagName('span');
    for (var i = 0; i < spans.length; i++) {
      if (String(spans[i].className || '').indexOf('ad-tok-') === 0) return true;
    }
    return false;
  }

  AuroraDocs.registerPlugin({
    name: 'code-highlight',
    displayName: 'Code highlighting',
    strings: strings,
    init: function (ed) {
      var t = function (key) { return ed.t(key); };

      function blocks() {
        return Array.prototype.slice.call(ed.editable.querySelectorAll('pre > code'));
      }

      function highlight() {
        var list = blocks();
        if (!list.length) { ed.notify(t('codeNoBlocks'), 'info'); return 0; }
        var changed = 0;
        list.forEach(function (code) {
          if (isHighlighted(code)) return;
          var language = languageOf(code);
          if (!language) return;
          var tokens = tokenize(textOf(code), language);
          while (code.firstChild) code.removeChild(code.firstChild);
          tokens.forEach(function (token) {
            if (!token.cls) {
              code.appendChild(document.createTextNode(token.text));
              return;
            }
            var span = document.createElement('span');
            span.className = 'ad-tok-' + token.cls;
            span.textContent = token.text;
            code.appendChild(span);
          });
          changed += 1;
        });
        if (changed) {
          ed.afterEdit();
          ed.notify(t('codeHighlighted'), 'ok', 1500);
        }
        return changed;
      }

      function clear() {
        var changed = 0;
        blocks().forEach(function (code) {
          if (!isHighlighted(code)) return;
          code.textContent = textOf(code);
          changed += 1;
        });
        if (changed) {
          ed.afterEdit();
          ed.notify(t('codeCleared'), 'ok', 1500);
        }
        return changed;
      }

      ed.addCommand({
        name: 'highlightCode', group: 'insert', type: 'button', label: 'codeHighlight',
        icon: 'code-highlight', run: function () { highlight(); }
      });
      ed.addCommand({
        name: 'clearHighlight', group: 'insert', type: 'button', label: 'codeHighlightClear',
        icon: 'code-highlight', run: function () { clear(); }
      });

      return {
        highlight: highlight,
        clear: clear,
        languages: function () { return LANGUAGES.slice(); }
      };
    }
  });
})(window.AuroraDocs);
