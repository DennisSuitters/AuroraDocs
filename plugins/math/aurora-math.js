/* Plugin: maths. Inserts inline equations written in a small LaTeX subset.
 *
 * The equation is stored in the markup, not in a hidden script, so it survives saving,
 * sanitising and export:
 *
 *   <span class="math" title="\\frac{a+b}{2}"><span class="math-frac">…</span></span>
 *
 * The title holds the TeX source, which is what the editor and the .docx exporter read back.
 * Supported syntax: \\frac{}{}, \\sqrt{}, ^ and _ with a group or one character, \\text{},
 * Greek letters and the common operators. Anything else is kept as plain text, never dropped.
 *
 * API: editor.getPlugin('math') => { insert(tex), render(tex), edit(el) }
 * and the shared converters: AuroraDocs.math.{ parse, render, toOmml, fromOmml, texFrom }
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: { math: 'Equation', mathTitle: 'Equation (LaTeX)', mathHint: 'For example \\frac{a+b}{2} or \\sqrt{x^2+y^2}',
      mathInsert: 'Insert equation', mathEmpty: 'Type an equation first', mathInvalid: 'That equation could not be read' },
    de: { math: 'Formel', mathTitle: 'Formel (LaTeX)', mathHint: 'Zum Beispiel \\frac{a+b}{2} oder \\sqrt{x^2+y^2}',
      mathInsert: 'Formel einfügen', mathEmpty: 'Bitte zuerst eine Formel eingeben', mathInvalid: 'Diese Formel konnte nicht gelesen werden' }
  };

  var GREEK = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
    iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
    tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
  };
  var SYMBOLS = {
    times: '×', div: '÷', pm: '±', mp: '∓', cdot: '·', le: '≤', ge: '≥', ne: '≠', approx: '≈',
    infty: '∞', sum: '∑', prod: '∏', int: '∫', partial: '∂', nabla: '∇', to: '→', rightarrow: '→',
    leftarrow: '←', in: '∈', notin: '∉', subset: '⊂', cup: '∪', cap: '∩', forall: '∀', exists: '∃'
  };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- parser ---------- */

  function parse(src) {
    var s = String(src || ''), i = 0;

    function skipSpace() { while (i < s.length && /\s/.test(s.charAt(i))) i++; }

    function readGroup() {
      skipSpace();
      if (s.charAt(i) === '{') {
        i += 1;
        var depth = 1, start = i;
        while (i < s.length && depth) {
          if (s.charAt(i) === '{') depth += 1;
          else if (s.charAt(i) === '}') depth -= 1;
          if (depth) i += 1;
        }
        var inner = s.slice(start, i);
        i += 1;
        return parse(inner);
      }
      if (s.charAt(i) === '\\') {
        var save = i;
        i += 1;
        while (i < s.length && /[a-zA-Z]/.test(s.charAt(i))) i += 1;
        return [{ type: 'token', value: s.slice(save, i) }];
      }
      var ch = s.charAt(i);
      i += 1;
      return ch ? [{ type: 'token', value: ch }] : [];
    }

    function readRawGroup() {
      skipSpace();
      if (s.charAt(i) !== '{') return '';
      i += 1;
      var depth = 1, start = i;
      while (i < s.length && depth) {
        if (s.charAt(i) === '{') depth += 1;
        else if (s.charAt(i) === '}') depth -= 1;
        if (depth) i += 1;
      }
      var out = s.slice(start, i);
      i += 1;
      return out;
    }

    function sequence(stopAtBrace) {
      var nodes = [];
      while (i < s.length) {
        skipSpace();
        if (i >= s.length) break;
        var ch = s.charAt(i);
        if (ch === '}' && stopAtBrace) break;
        if (ch === '^' || ch === '_') {
          i += 1;
          var arg = readGroup();
          var last = nodes[nodes.length - 1];
          if (last && (last.type === 'atom' || last.type === 'text' || last.type === 'symbol')) {
            var script = { type: 'script', base: last, sup: null, sub: null };
            if (ch === '^') script.sup = arg; else script.sub = arg;
            nodes[nodes.length - 1] = script;
            // A second script on the same base (x_i^2) joins the first.
            skipSpace();
            if (s.charAt(i) === '^' || s.charAt(i) === '_') {
              var which = s.charAt(i) === '^' ? 'sup' : 'sub';
              i += 1;
              var arg2 = readGroup();
              if (!script[which]) script[which] = arg2;
            }
          } else {
            nodes.push({ type: 'script', base: { type: 'atom', value: '' }, sup: ch === '^' ? arg : null, sub: ch === '_' ? arg : null });
          }
          continue;
        }
        if (ch === '\\') {
          i += 1;
          var name = '';
          while (i < s.length && /[a-zA-Z]/.test(s.charAt(i))) { name += s.charAt(i); i += 1; }
          if (name === 'frac') {
            var num = readGroup(), den = readGroup();
            nodes.push({ type: 'frac', num: num, den: den });
          } else if (name === 'sqrt') {
            var body = readGroup();
            nodes.push({ type: 'sqrt', body: body });
          } else if (name === 'text') {
            nodes.push({ type: 'text', value: readRawGroup() });
          } else if (name === 'left' || name === 'right') {
            skipSpace();
            i += 1; // the delimiter itself
          } else if (GREEK[name] || SYMBOLS[name]) {
            nodes.push({ type: 'symbol', value: GREEK[name] || SYMBOLS[name] });
          } else if (name === 'quad' || name === ',' || name === ';') {
            nodes.push({ type: 'space' });
          } else if (name) {
            // An unknown command stays visible as text instead of vanishing.
            nodes.push({ type: 'text', value: '\\' + name });
          }
          continue;
        }
        if (/[0-9]/.test(ch)) {
          var num2 = '';
          while (i < s.length && /[0-9.]/.test(s.charAt(i))) { num2 += s.charAt(i); i += 1; }
          nodes.push({ type: 'atom', value: num2 });
          continue;
        }
        if (/[a-zA-Z]/.test(ch)) { i += 1; nodes.push({ type: 'atom', value: ch }); continue; }
        i += 1;
        nodes.push({ type: 'operator', value: ch });
      }
      return nodes;
    }

    return sequence(false);
  }

  /* ---------- HTML rendering ---------- */

  function html(nodes) {
    return (nodes || []).map(function (n) {
      switch (n.type) {
        case 'frac':
          return '<span class="math-frac"><span class="math-num">' + html(n.num) + '</span>' +
            '<span class="math-den">' + html(n.den) + '</span></span>';
        case 'sqrt':
          return '<span class="math-sqrt"><span class="math-radicand">' + html(n.body) + '</span></span>';
        case 'script': {
          var base = html([n.base]);
          var out = '<span class="math-script">' + (base || '&nbsp;');
          if (n.sup) out += '<sup>' + html(n.sup) + '</sup>';
          if (n.sub) out += '<sub>' + html(n.sub) + '</sub>';
          return out + '</span>';
        }
        case 'symbol': return '<span class="math-sym">' + esc(n.value) + '</span>';
        case 'text': return '<span class="math-text">' + esc(n.value) + '</span>';
        case 'space': return '<span class="math-space">&nbsp;</span>';
        case 'operator': return '<span class="math-op">' + esc(n.value) + '</span>';
        case 'token': return esc(n.value);
        default: return '<i class="math-var">' + esc(n.value) + '</i>';
      }
    }).join('');
  }

  function render(tex) { return html(parse(tex)); }

  /* ---------- OMML (Word) ---------- */

  function omml(nodes) {
    return (nodes || []).map(function (n) {
      switch (n.type) {
        case 'frac':
          return '<m:f><m:num>' + omml(n.num) + '</m:num><m:den>' + omml(n.den) + '</m:den></m:f>';
        case 'sqrt':
          return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + omml(n.body) + '</m:e></m:rad>';
        case 'script':
          if (n.sup && n.sub) {
            return '<m:sSubSup><m:e>' + omml([n.base]) + '</m:e><m:sub>' + omml(n.sub) + '</m:sub><m:sup>' + omml(n.sup) + '</m:sup></m:sSubSup>';
          }
          if (n.sup) return '<m:sSup><m:e>' + omml([n.base]) + '</m:e><m:sup>' + omml(n.sup) + '</m:sup></m:sSup>';
          return '<m:sSub><m:e>' + omml([n.base]) + '</m:e><m:sub>' + omml(n.sub) + '</m:sub></m:sSub>';
        case 'space':
          return '<m:r><m:t xml:space="preserve"> </m:t></m:r>';
        default:
          return '<m:r><m:t xml:space="preserve">' + esc(n.value) + '</m:t></m:r>';
      }
    }).join('');
  }

  function toOmml(tex) {
    return '<m:oMath>' + omml(parse(tex)) + '</m:oMath>';
  }

  /** OMML → the same TeX subset, so an imported Word equation stays editable. */
  function fromOmml(node) {
    if (!node) return '';
    function kids(n, name) {
      return Array.prototype.filter.call(n.childNodes, function (c) { return c.nodeType === 1 && c.localName === name; });
    }
    function textOf(n) {
      var out = '';
      Array.prototype.forEach.call(n.getElementsByTagNameNS('*', 't'), function (t) { out += t.textContent; });
      return out;
    }
    function group(tex) { return tex.length > 1 ? '{' + tex + '}' : tex; }
    function walk(n) {
      var out = '';
      Array.prototype.forEach.call(n.childNodes, function (c) {
        if (c.nodeType !== 1) return;
        var name = c.localName;
        if (name === 'r') { out += textOf(c); return; }
        if (name === 'f') {
          var num = kids(c, 'num')[0], den = kids(c, 'den')[0];
          out += '\\frac{' + (num ? walk(num) : '') + '}{' + (den ? walk(den) : '') + '}';
          return;
        }
        if (name === 'rad') {
          var e = kids(c, 'e')[0];
          out += '\\sqrt{' + (e ? walk(e) : '') + '}';
          return;
        }
        if (name === 'sSup' || name === 'sSub' || name === 'sSubSup') {
          var base = kids(c, 'e')[0], sup = kids(c, 'sup')[0], sub = kids(c, 'sub')[0];
          out += group(base ? walk(base) : '');
          if (sub) out += '_' + group(walk(sub));
          if (sup) out += '^' + group(walk(sup));
          return;
        }
        out += walk(c);
      });
      return out;
    }
    return walk(node);
  }

  /** The TeX stored on an equation element, or its text when it has none. */
  function texFrom(el) {
    if (!el) return '';
    return el.getAttribute('title') || el.textContent || '';
  }

  AuroraDocs.math = { parse: parse, render: render, toOmml: toOmml, fromOmml: fromOmml, texFrom: texFrom };

  AuroraDocs.registerPlugin({
    name: 'math',
    displayName: 'Equations',
    strings: strings,
    init: function (ed) {
      var t = function (k) { return ed.t(k); };

      function makeEquation(tex) {
        var span = document.createElement('span');
        span.className = 'math';
        span.setAttribute('title', tex);
        AuroraDocs.setHTML(span, render(tex));
        return span;
      }

      function insert(tex) {
        var source = String(tex || '').trim();
        if (!source) { ed.notify(t('mathEmpty'), 'error'); return false; }
        ed._pushHistory();
        var el = makeEquation(source);
        var r = ed._currentRange() || ed._restoreRange();
        if (!r) { ed.editable.appendChild(el); ed.afterEdit(); return true; }
        r.deleteContents();
        r.insertNode(el);
        var after = document.createRange();
        after.setStartAfter(el);
        after.collapse(true);
        ed._setSelectionRange(after);
        ed.afterEdit();
        return true;
      }

      function edit(el) {
        var target = el || ed._mathAtCaret && ed._mathAtCaret();
        if (!target) { insert(''); return false; }
        ed.openModal('math', { tex: texFrom(target), target: target });
        return true;
      }

      ed._mathAtCaret = function () {
        var r = ed._currentRange();
        if (!r) return null;
        var node = r.startContainer;
        while (node && node !== ed.editable) {
          if (node.nodeType === 1 && node.classList && node.classList.contains('math')) return node;
          node = node.parentNode;
        }
        return null;
      };

      ed.registerModal('math', function (dlg, opts) {
        var target = opts && opts.target;
        var wrap = document.createElement('div');
        wrap.className = 'aurora-field';
        var label = document.createElement('label');
        label.textContent = t('mathTitle');
        label.htmlFor = 'aurora-math-' + Math.random().toString(36).slice(2, 8);
        var field = document.createElement('textarea');
        field.id = label.htmlFor;
        field.rows = 2;
        field.className = 'aurora-math-field';
        field.setAttribute('placeholder', t('mathHint'));
        field.value = (opts && opts.tex) || '';
        var preview = document.createElement('div');
        preview.className = 'math aurora-math-preview';
        function refresh() {
          try { AuroraDocs.setHTML(preview, render(field.value) || '&nbsp;'); } catch (e) { preview.textContent = ''; }
        }
        field.addEventListener('input', refresh);
        refresh();
        wrap.appendChild(label); wrap.appendChild(field); wrap.appendChild(preview);
        dlg.body.appendChild(wrap);
        var add = document.createElement('button');
        add.type = 'button'; add.className = 'aurora-primary'; add.textContent = t('mathInsert');
        add.addEventListener('click', function () {
          var tex = field.value.trim();
          if (!tex) { field.focus(); return; }
          dlg.close();
          if (target) {
            ed._pushHistory();
            target.setAttribute('title', tex);
            AuroraDocs.setHTML(target, render(tex));
            ed.afterEdit();
          } else {
            insert(tex);
          }
        });
        var cancel = document.createElement('button');
        cancel.type = 'button'; cancel.className = 'aurora-secondary'; cancel.textContent = ed.t('cancel');
        cancel.addEventListener('click', dlg.close);
        dlg.foot.appendChild(cancel); dlg.foot.appendChild(add);
        setTimeout(function () { field.focus(); field.select(); }, 0);
      });

      ed.addCommand({
        name: 'math', group: 'insert', type: 'button', label: 'math', icon: 'code',
        run: function () { ed.openModal('math', { tex: '' }); }
      });

      return { insert: insert, render: render, edit: edit, toOmml: toOmml, fromOmml: fromOmml };
    }
  });
})(window.AuroraDocs);
