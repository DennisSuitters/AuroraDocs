/* Plugin: style check.
 *
 * Finds long sentences, passive voice, wordy phrases, weasel words and double spaces in the
 * document. With the `endpoint` option it also asks a LanguageTool server and merges the answer.
 * Every finding points at its text: the report has a "Go to" button that selects it.
 *
 * Options:
 *   endpoint: null          a LanguageTool-compatible URL, or null for local checks only
 *   language: 'en'          the language sent to the server
 *   maxSentence: 25         the longest sentence in words before it is reported
 *   passive: true           report likely passive voice
 *   wordy: true             report wordy phrases
 *   weasel: true            report weakening words
 *
 * Public API (editor.getPlugin('style-check')):
 *   check()                 runs the checks, resolves with the findings
 *   issues()                the findings from the last check
 *   goTo(index)             selects the text of one finding
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      styleCheck: 'Style check', styleCheckRunning: 'Checking style…',
      styleCheckNone: 'No style problems found.', styleCheckIssues: '{count} style issue(s)',
      styleCheckLong: 'This sentence has {count} words. Aim for {max} or fewer.',
      styleCheckPassive: 'This sentence may use the passive voice. Consider the active voice.',
      styleCheckWordy: 'This phrase is wordy: “{phrase}”. Use “{better}”.',
      styleCheckWeasel: 'This word weakens the sentence: “{word}”.',
      styleCheckDoubleSpace: 'There are two spaces here.',
      styleCheckGoTo: 'Go to', styleCheckClose: 'Close', styleCheckAll: 'All',
      styleCheckLabel: 'Style report',
      styleCheckServerFailed: 'The LanguageTool server did not answer: {message}',
      styleCheckPassiveWord: 'passive voice', styleCheckWords: 'Words'
    },
    de: {
      styleCheck: 'Stilprüfung', styleCheckRunning: 'Stil wird geprüft…',
      styleCheckNone: 'Keine Stilprobleme gefunden.', styleCheckIssues: '{count} Stilproblem(e)',
      styleCheckLong: 'Dieser Satz hat {count} Wörter. Streben Sie {max} oder weniger an.',
      styleCheckPassive: 'Dieser Satz verwendet möglicherweise das Passiv. Verwenden Sie das Aktiv.',
      styleCheckWordy: 'Diese Wendung ist weitschweifig: „{phrase}“. Nutzen Sie „{better}“.',
      styleCheckWeasel: 'Dieses Wort schwächt den Satz: „{word}“.',
      styleCheckDoubleSpace: 'Hier stehen zwei Leerzeichen.',
      styleCheckGoTo: 'Dorthin', styleCheckClose: 'Schließen', styleCheckAll: 'Alle',
      styleCheckLabel: 'Stilbericht',
      styleCheckServerFailed: 'Der LanguageTool-Server hat nicht geantwortet: {message}',
      styleCheckPassiveWord: 'Passiv', styleCheckWords: 'Wörter'
    }
  };

  var WORDY = [
    ['due to the fact that', 'because'],
    ['in spite of the fact that', 'although'],
    ['it is important to note that', 'delete it'],
    ['in the event that', 'if'],
    ['for the purpose of', 'to'],
    ['in order to', 'to'],
    ['at this time', 'now'],
    ['on a daily basis', 'daily'],
    ['in the near future', 'soon'],
    ['a number of', 'some'],
    ['make a decision', 'decide'],
    ['provide assistance', 'help'],
    ['with regard to', 'about'],
    ['prior to', 'before'],
    ['subsequent to', 'after']
  ];

  var WEASEL = /\b(very|really|quite|somewhat|actually|basically|just)\b/gi;

  var PASSIVE = /\b(am|is|are|was|were|be|been|being)\b(?:\s+[a-z']+){0,3}\s+(made|done|given|taken|written|built|shown|held|sent|found|known|seen|used|called|based|set|put|kept|left|sold|told|asked)\b/gi;

  var BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, blockquote, figcaption, td, th';

  AuroraDocs.registerPlugin({
    name: 'style-check',
    displayName: 'Style check',
    strings: strings,

    init: function (ed, options) {
      var opts = Object.assign({
        endpoint: null, language: 'en', maxSentence: 25, passive: true, wordy: true, weasel: true
      }, options || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var findings = [];
      var renderReport = null;
      var serverNote = '';
      var running = false;

      function push(list, finding) { list.push(finding); }

      function blockRange(block, start, end) {
        var walker = document.createTreeWalker(block, 4, null, false);
        var node, pos = 0, startNode = null, startOffset = 0, endNode = null, endOffset = 0;
        while ((node = walker.nextNode())) {
          var size = node.nodeValue.length;
          if (!startNode && start >= pos && start <= pos + size) {
            startNode = node;
            startOffset = start - pos;
          }
          if (end >= pos && end <= pos + size) {
            endNode = node;
            endOffset = end - pos;
            break;
          }
          pos += size;
        }
        if (!startNode) return null;
        if (!endNode) { endNode = block; endOffset = block.childNodes.length; }
        try {
          var range = document.createRange();
          range.setStart(startNode, startOffset);
          range.setEnd(endNode, endOffset);
          return range;
        } catch (err) { return null; }
      }

      function globalMap() {
        var walker = document.createTreeWalker(ed.editable, 4, null, false);
        var nodes = [], text = '', node;
        while ((node = walker.nextNode())) {
          if (!node.nodeValue) continue;
          nodes.push({ node: node, start: text.length });
          text += node.nodeValue;
        }
        return { nodes: nodes, text: text };
      }

      function globalRange(map, start, end) {
        var i, item, endNode = null, endOffset = 0, startNode = null, startOffset = 0;
        for (i = 0; i < map.nodes.length; i++) {
          item = map.nodes[i];
          var size = item.node.nodeValue.length;
          if (!startNode && start >= item.start && start <= item.start + size) {
            startNode = item.node;
            startOffset = start - item.start;
          }
          if (end >= item.start && end <= item.start + size) {
            endNode = item.node;
            endOffset = end - item.start;
            break;
          }
        }
        if (!startNode) return null;
        if (!endNode) { endNode = startNode; endOffset = startNode.nodeValue.length; }
        try {
          var range = document.createRange();
          range.setStart(startNode, startOffset);
          range.setEnd(endNode, endOffset);
          return range;
        } catch (err) { return null; }
      }

      function localFindings() {
        var out = [], blocks = ed.editable.querySelectorAll(BLOCK_SELECTOR), i;
        for (i = 0; i < blocks.length; i++) {
          var block = blocks[i];
          if (block.parentNode && block.parentNode.closest && block.parentNode.closest(BLOCK_SELECTOR)) continue;
          if (block.closest && block.closest('pre, code')) continue;
          var text = block.textContent || '';
          if (!text.replace(/\s+/g, '')) continue;

          // Sentences, with their offsets in the block.
          var re = /[^.!?]+(?:[.!?]+|$)/g, match;
          while ((match = re.exec(text)) !== null) {
            var raw = match[0];
            var lead = raw.length - raw.replace(/^\s+/, '').length;
            var sentence = raw.replace(/^\s+|\s+$/g, '');
            if (!sentence) continue;
            var start = match.index + lead;
            var end = start + sentence.length;
            var words = sentence.split(/\s+/).length;
            if (words > opts.maxSentence) {
              push(out, {
                kind: 'long', message: t('styleCheckLong', { count: words, max: opts.maxSentence }),
                text: sentence, block: block, start: start, end: end
              });
            }
          }

          if (opts.passive) {
            PASSIVE.lastIndex = 0;
            while ((match = PASSIVE.exec(text)) !== null) {
              push(out, {
                kind: 'passive', message: t('styleCheckPassive'),
                text: match[0], block: block, start: match.index, end: match.index + match[0].length
              });
            }
          }

          if (opts.wordy) {
            var lower = text.toLowerCase(), w;
            for (w = 0; w < WORDY.length; w++) {
              var phrase = WORDY[w][0], at = lower.indexOf(phrase);
              while (at !== -1) {
                push(out, {
                  kind: 'wordy', message: t('styleCheckWordy', { phrase: text.substr(at, phrase.length), better: WORDY[w][1] }),
                  text: text.substr(at, phrase.length), block: block, start: at, end: at + phrase.length
                });
                at = lower.indexOf(phrase, at + phrase.length);
              }
            }
          }

          if (opts.weasel) {
            WEASEL.lastIndex = 0;
            while ((match = WEASEL.exec(text)) !== null) {
              push(out, {
                kind: 'weasel', message: t('styleCheckWeasel', { word: match[0] }),
                text: match[0], block: block, start: match.index, end: match.index + match[0].length
              });
            }
          }

          var spaces = /  +/g;
          while ((match = spaces.exec(text)) !== null) {
            push(out, {
              kind: 'space', message: t('styleCheckDoubleSpace'),
              text: match[0], block: block, start: match.index, end: match.index + match[0].length
            });
          }
        }
        out.sort(function (a, b) { return a.start - b.start; });
        return out;
      }

      function serverFindings() {
        if (!opts.endpoint) return Promise.resolve([]);
        var map = globalMap();
        return fetch(opts.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: map.text, language: opts.language || 'en' })
        }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        }).then(function (data) {
          var matches = data && data.matches || [], out = [], i;
          for (i = 0; i < matches.length; i++) {
            var match = matches[i];
            var start = Math.max(0, Number(match.offset) || 0);
            var length = Math.max(0, Number(match.length) || 0);
            out.push({
              kind: match.rule && match.rule.issueType || 'style',
              message: String(match.message || ''),
              text: map.text.substr(start, length),
              global: true, start: start, end: start + length
            });
          }
          return out;
        });
      }

      function messageFor(finding) {
        if (finding.message) return finding.message;
        return String(finding.text || '');
      }

      function statusText() {
        if (running) return t('styleCheckRunning');
        if (!findings.length) return t('styleCheckNone');
        return t('styleCheckIssues', { count: findings.length });
      }

      function goTo(index) {
        var finding = findings[index];
        if (!finding) return false;
        var range = finding.global
          ? globalRange(globalMap(), finding.start, finding.end)
          : blockRange(finding.block, finding.start, finding.end);
        if (!range) return false;
        ed.editable.focus();
        ed._setSelectionRange(range);
        if (typeof ed.closeModals === 'function') ed.closeModals();
        return true;
      }

      function run() {
        findings = localFindings();
        serverNote = '';
        running = !!opts.endpoint;
        ed.openModal('style-check', { title: 'styleCheckLabel' });
        if (opts.endpoint) {
          serverFindings().then(function (list) {
            findings = findings.concat(list);
            running = false;
            if (renderReport) renderReport();
          }).catch(function (err) {
            running = false;
            serverNote = t('styleCheckServerFailed', { message: err && err.message || String(err) });
            if (renderReport) renderReport();
          });
        }
        return Promise.resolve(findings);
      }

      ed.registerModal('style-check', function (api) {
        var wrap = document.createElement('div');
        var status = document.createElement('p');
        var note = document.createElement('p');
        var list = document.createElement('ol');
        status.setAttribute('role', 'status');
        note.setAttribute('role', 'alert');
        note.hidden = true;
        list.className = 'ad-style-list';
        wrap.appendChild(status);
        wrap.appendChild(note);
        wrap.appendChild(list);
        api.body.appendChild(wrap);

        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'aurora-secondary';
        close.textContent = t('styleCheckClose');
        close.addEventListener('click', api.close);
        api.foot.appendChild(close);

        renderReport = function () {
          status.textContent = statusText();
          note.textContent = serverNote;
          note.hidden = !serverNote;
          list.textContent = '';
          var i;
          for (i = 0; i < findings.length; i++) {
            (function (finding, index) {
              var item = document.createElement('li');
              var text = document.createElement('p');
              var message = document.createElement('p');
              message.className = 'aurora-field-hint';
              message.textContent = messageFor(finding);
              text.textContent = finding.text ? '“' + finding.text + '”' : '';
              item.appendChild(text);
              item.appendChild(message);
              if (finding.text) {
                var go = document.createElement('button');
                go.type = 'button';
                go.textContent = t('styleCheckGoTo');
                go.setAttribute('aria-label', t('styleCheckGoTo') + ': ' + messageFor(finding));
                go.addEventListener('click', function () { goTo(index); });
                item.appendChild(go);
              }
              list.appendChild(item);
            })(findings[i], i);
          }
        };
        renderReport();
      });

      ed.addCommand({
        name: 'styleCheck', group: 'tools', type: 'button', label: 'styleCheck', icon: 'style-check',
        run: function () { run(); }
      });

      return {
        check: function () { return run(); },
        issues: function () { return findings.slice(); },
        goTo: goTo
      };
    },

    destroy: function () { /* no page-level listeners */ }
  });
})(window.AuroraDocs);
