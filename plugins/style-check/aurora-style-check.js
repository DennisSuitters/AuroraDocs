/* Plugin: style check.
 *
 * Finds long sentences, passive voice, wordy phrases, weasel words and double spaces in the
 * document. With the `endpoint` option it also asks a LanguageTool server and merges the answer.
 * Every finding points at its text: the report has a "Go to" button that selects it.
 *
 * The `profile: 'ste'` option applies the measurable limits of ASD-STE100: 20 words per sentence
 * and the active voice. It is not a full STE check: the approved dictionary and the approved
 * terminology are not applied.
 *
 * The report also has a "Check all" button. It runs this plugin, then the accessibility checker
 * and the link checker when those plugins are loaded, and shows one list from all of them. The
 * `also` option names the extra plugins; an empty array turns the button off.
 *
 * Options:
 *   endpoint: null          a LanguageTool-compatible URL, or null for local checks only
 *   language: 'en'          the language sent to the server
 *   maxSentence: 25         the longest sentence in words before it is reported
 *   passive: true           report likely passive voice
 *   wordy: true             report wordy phrases
 *   weasel: true            report weakening words
 *   profile: 'default'      'ste' applies the STE limits above, whatever the options say
 *   also: ['a11y-check', 'link-check']  plugins the "Check all" button also runs
 *
 * Every finding can be ignored. An ignored wording is keyed by its rule and its text, so the
 * same words at another place are skipped too, and the count drops with it. The list lives for
 * the session only; `clearIgnores()` brings the findings back.
 *
 * Public API (editor.getPlugin('style-check')):
 *   check()                 runs the checks, resolves with the findings
 *   checkAll()              runs the checks and the `also` plugins, resolves with one list
 *   issues()                the findings from the last check, without the ignored ones
 *   goTo(index)             selects the text of one finding
 *   ignore(index)           ignores one finding and everything with the same wording
 *   clearIgnores()          drops the ignore list; returns how many wordings came back
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      styleCheck: 'Style check', styleCheckRunning: 'Checking style…',
      styleCheckNone: 'No style problems found.', styleCheckIssuesOne: '1 style issue',
      styleCheckIssues: '{count} style issues',
      styleCheckLong: 'This sentence has {count} words. Aim for {max} or fewer.',
      styleCheckPassive: 'This sentence may use the passive voice. Consider the active voice.',
      styleCheckWordy: 'This phrase is wordy: “{phrase}”. Use “{better}”.',
      styleCheckWeasel: 'This word weakens the sentence: “{word}”.',
      styleCheckDoubleSpace: 'There are two spaces here.',
      styleCheckGoTo: 'Go to', styleCheckClose: 'Close',
      styleCheckLabel: 'Style report',
      styleCheckCheckAll: 'Check all',
      styleCheckSourceA11y: 'Accessibility',
      styleCheckSourceLinks: 'Links',
      styleCheckSte: 'STE limits: 20 words per sentence and the active voice. This is not a full ASD-STE100 check; the approved dictionary is not applied.',
      styleCheckLinkBroken: 'This link is broken, or it points at a section that is gone.',
      styleCheckLinkUnsafe: 'This link has an unsafe address.',
      styleCheckLinkPolicy: 'This markup profile cannot carry this link type.',
      styleCheckLinkMissing: 'This link points at a page that is not in the site index.',
      styleEnglishOnly: 'The rules check English text.',
      styleCheckServerFailed: 'The LanguageTool server did not answer: {message}',
      styleCheckIgnore: 'Ignore',
      styleCheckIgnoreAria: 'Ignore this wording everywhere: {message}',
      styleCheckRestoreIgnores: 'Restore ignored',
      styleCheckIgnoredNote: 'Ignored wordings are skipped until the page reloads.',
      styleCheckIgnoredRestored: 'Ignored wordings restored'
    },
    de: {
      styleCheck: 'Stilprüfung', styleCheckRunning: 'Stil wird geprüft…',
      styleCheckNone: 'Keine Stilprobleme gefunden.', styleCheckIssuesOne: '1 Stilproblem',
      styleCheckIssues: '{count} Stilprobleme',
      styleCheckLong: 'Dieser Satz hat {count} Wörter. Streben Sie {max} oder weniger an.',
      styleCheckPassive: 'Dieser Satz verwendet möglicherweise das Passiv. Verwenden Sie das Aktiv.',
      styleCheckWordy: 'Diese Wendung ist weitschweifig: „{phrase}“. Nutzen Sie „{better}“.',
      styleCheckWeasel: 'Dieses Wort schwächt den Satz: „{word}“.',
      styleCheckDoubleSpace: 'Hier stehen zwei Leerzeichen.',
      styleCheckGoTo: 'Dorthin', styleCheckClose: 'Schließen',
      styleCheckLabel: 'Stilbericht',
      styleCheckCheckAll: 'Alles prüfen',
      styleCheckSourceA11y: 'Barrierefreiheit',
      styleCheckSourceLinks: 'Links',
      styleCheckSte: 'STE-Grenzen: 20 Wörter pro Satz und Aktiv. Das ist keine vollständige ASD-STE100-Prüfung; das zugelassene Wörterbuch wird nicht angewendet.',
      styleCheckLinkBroken: 'Dieser Link ist defekt oder zeigt auf einen Abschnitt, der nicht mehr da ist.',
      styleCheckLinkUnsafe: 'Dieser Link hat eine unsichere Adresse.',
      styleCheckLinkPolicy: 'Dieses Markup-Profil kann diesen Linktyp nicht übernehmen.',
      styleCheckLinkMissing: 'Dieser Link zeigt auf eine Seite, die nicht im Seitenindex ist.',
      styleEnglishOnly: 'Die Regeln prüfen englischen Text.',
      styleCheckServerFailed: 'Der LanguageTool-Server hat nicht geantwortet: {message}',
      styleCheckIgnore: 'Ignorieren',
      styleCheckIgnoreAria: 'Diese Formulierung überall ignorieren: {message}',
      styleCheckRestoreIgnores: 'Ignorierte Formulierungen wiederherstellen',
      styleCheckIgnoredNote: 'Ignorierte Formulierungen werden bis zum Neuladen der Seite übersprungen.',
      styleCheckIgnoredRestored: 'Ignorierte Formulierungen wiederhergestellt'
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
        endpoint: null, language: 'en', maxSentence: 25, passive: true, wordy: true, weasel: true,
        profile: 'default', also: ['a11y-check', 'link-check']
      }, options || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var findings = [];
      // Rule and wording of every finding the author asked to skip, for this session.
      var ignoredKeys = {};
      var renderReport = null;
      var serverNote = '';
      var running = false;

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
        // The STE profile fixes the limit and the rules, so a page cannot half-apply it.
        var ste = opts.profile === 'ste';
        var limit = ste ? 20 : opts.maxSentence;
        var wantPassive = ste || opts.passive;
        var wantWordy = ste || opts.wordy;
        var wantWeasel = ste || opts.weasel;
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
            if (words > limit) {
              out.push({
                kind: 'long', message: t('styleCheckLong', { count: words, max: limit }),
                text: sentence, block: block, start: start, end: end
              });
            }
          }

          if (wantPassive) {
            PASSIVE.lastIndex = 0;
            while ((match = PASSIVE.exec(text)) !== null) {
              out.push({
                kind: 'passive', message: t('styleCheckPassive'),
                text: match[0], block: block, start: match.index, end: match.index + match[0].length
              });
            }
          }

          if (wantWordy) {
            var lower = text.toLowerCase(), w;
            for (w = 0; w < WORDY.length; w++) {
              var phrase = WORDY[w][0], at = lower.indexOf(phrase);
              while (at !== -1) {
                out.push({
                  kind: 'wordy', message: t('styleCheckWordy', { phrase: text.substr(at, phrase.length), better: WORDY[w][1] }),
                  text: text.substr(at, phrase.length), block: block, start: at, end: at + phrase.length
                });
                at = lower.indexOf(phrase, at + phrase.length);
              }
            }
          }

          if (wantWeasel) {
            WEASEL.lastIndex = 0;
            while ((match = WEASEL.exec(text)) !== null) {
              out.push({
                kind: 'weasel', message: t('styleCheckWeasel', { word: match[0] }),
                text: match[0], block: block, start: match.index, end: match.index + match[0].length
              });
            }
          }

          var spaces = /  +/g;
          while ((match = spaces.exec(text)) !== null) {
            out.push({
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
        return AuroraDocs.fetchJson(opts.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: map.text, language: opts.language || 'en' })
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

      /** The rule and the wording, so the same words at another place are skipped too. */
      function keyOf(finding) {
        return String(finding.kind || '') + '|' +
          String(finding.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
      }

      /** True for a finding the author did not ignore. */
      function visible(finding) {
        return !ignoredKeys[keyOf(finding)];
      }

      function ignore(index) {
        var finding = findings[index];
        if (!finding || !String(finding.text || '').trim()) return false;
        var key = keyOf(finding);
        ignoredKeys[key] = 1;
        // The same wording at another place goes with it, so the report matches the next run.
        findings = findings.filter(function (item) { return keyOf(item) !== key; });
        if (renderReport) renderReport();
        return true;
      }

      /** Drops the ignore list and runs the local checks again, so the findings come back. */
      function clearIgnores() {
        var count = Object.keys(ignoredKeys).length;
        if (!count) return 0;
        ignoredKeys = {};
        run(false);
        return count;
      }

      function statusText() {
        if (running) return t('styleCheckRunning');
        if (!findings.length) return t('styleCheckNone');
        if (findings.length === 1) return t('styleCheckIssuesOne');
        return t('styleCheckIssues', { count: findings.length });
      }

      /** The first place in the text that holds `snippet`, or null. Used for another plugin's
       * finding, which names its text but not the node it sits in. */
      function textRange(snippet) {
        var needle = String(snippet || '').replace(/\s+/g, ' ').trim();
        if (!needle) return null;
        var tries = [needle], walker, node;
        if (needle.length > 40) tries.push(needle.slice(0, 40));
        var n;
        for (n = 0; n < tries.length; n++) {
          walker = document.createTreeWalker(ed.editable, 4, null, false);
          while ((node = walker.nextNode())) {
            var at = (node.nodeValue || '').indexOf(tries[n]);
            if (at < 0) continue;
            try {
              var range = document.createRange();
              range.setStart(node, at);
              range.setEnd(node, at + tries[n].length);
              return range;
            } catch (err) { return null; }
          }
        }
        return null;
      }

      function goTo(index) {
        var finding = findings[index];
        if (!finding) return false;
        var range;
        if (finding.foreign) {
          range = textRange(finding.text);
        } else {
          range = finding.global
            ? globalRange(globalMap(), finding.start, finding.end)
            : blockRange(finding.block, finding.start, finding.end);
        }
        if (!range) return false;
        ed.editable.focus();
        ed._setSelectionRange(range);
        if (typeof ed.closeModals === 'function') ed.closeModals();
        return true;
      }

      function sourceKey(finding) {
        return finding.source === 'link' ? 'styleCheckSourceLinks' : 'styleCheckSourceA11y';
      }

      function addA11y(report) {
        if (!report) return;
        ['errors', 'warnings'].forEach(function (key) {
          (report[key] || []).forEach(function (item) {
            var finding = {
              kind: 'a11y-' + key, message: String(item && item.message || ''),
              text: String(item && item.text || ''), source: 'a11y', foreign: true
            };
            if (visible(finding)) findings.push(finding);
          });
        });
      }

      function addLink(report) {
        if (!report) return;
        [
          ['broken', 'styleCheckLinkBroken'],
          ['unsafe', 'styleCheckLinkUnsafe'],
          ['policy', 'styleCheckLinkPolicy'],
          ['missing', 'styleCheckLinkMissing']
        ].forEach(function (pair) {
          (report[pair[0]] || []).forEach(function (item) {
            var finding = {
              kind: 'link-' + pair[0], message: t(pair[1]),
              text: String(item && item.text || ''), href: String(item && item.href || ''),
              source: 'link', foreign: true
            };
            if (visible(finding)) findings.push(finding);
          });
        });
      }

      /** Runs the `also` plugins and merges their findings. A missing plugin is skipped. */
      function foreignFindings() {
        var names = Array.isArray(opts.also) ? opts.also : [], jobs = [];
        names.forEach(function (name) {
          if (typeof ed.getPlugin !== 'function') return;
          var plugin = null;
          try { plugin = ed.getPlugin(name); } catch (err) { plugin = null; }
          if (!plugin || typeof plugin.run !== 'function') return;
          if (name === 'a11y-check') {
            jobs.push(Promise.resolve(plugin.run()).then(addA11y, function () {}));
          } else if (name === 'link-check') {
            jobs.push(Promise.resolve(plugin.run()).then(addLink, function () {}));
          }
        });
        return Promise.all(jobs);
      }

      /** `open` is false for a run that starts inside the report, so the report is not replaced. */
      function run(open) {
        findings = localFindings().filter(visible);
        serverNote = '';
        running = !!opts.endpoint;
        if (open) ed.openModal('style-check', { title: 'styleCheckLabel' });
        if (opts.endpoint) {
          serverFindings().then(function (list) {
            findings = findings.concat(list.filter(visible));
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

      /** `open` is false when the button is used inside the open report. */
      function startAll(open) {
        return run(open).then(function () {
          return foreignFindings();
        }).then(function () {
          if (renderReport) renderReport();
          return findings.slice();
        });
      }

      ed.registerModal('style-check', function (api) {
        // The word lists are English, so a German report is empty rather than clean.
        var english = document.createElement('p');
        english.className = 'aurora-field-hint';
        english.textContent = t('styleEnglishOnly');
        api.body.appendChild(english);
        if (opts.profile === 'ste') {
          var ste = document.createElement('p');
          ste.className = 'aurora-field-hint';
          ste.textContent = t('styleCheckSte');
          api.body.appendChild(ste);
        }
        var status = document.createElement('p');
        var ignoredNote = document.createElement('p');
        var note = document.createElement('p');
        var list = document.createElement('ol');
        status.setAttribute('role', 'status');
        note.setAttribute('role', 'alert');
        note.hidden = true;
        list.className = 'ad-style-list';
        ignoredNote.className = 'aurora-field-hint';
        ignoredNote.hidden = true;
        api.body.appendChild(status);
        api.body.appendChild(ignoredNote);
        api.body.appendChild(note);
        api.body.appendChild(list);

        // Shown only while there is an ignore list to restore.
        var restore = AuroraDocs.dialog.button('secondary', t('styleCheckRestoreIgnores'));
        restore.hidden = true;
        restore.addEventListener('click', function () {
          if (clearIgnores()) ed.notify(t('styleCheckIgnoredRestored'), 'info');
        });
        api.foot.appendChild(restore);

        if (Array.isArray(opts.also) && opts.also.length) {
          var all = AuroraDocs.dialog.button('secondary', t('styleCheckCheckAll'));
          all.addEventListener('click', function () { startAll(false); });
          api.foot.appendChild(all);
        }

        var close = AuroraDocs.dialog.button('secondary', t('styleCheckClose'));
        close.addEventListener('click', api.close);
        api.foot.appendChild(close);

        renderReport = function () {
          status.textContent = statusText();
          note.textContent = serverNote;
          note.hidden = !serverNote;
          var ignoredCount = Object.keys(ignoredKeys).length;
          ignoredNote.textContent = ignoredCount ? t('styleCheckIgnoredNote') : '';
          ignoredNote.hidden = !ignoredCount;
          restore.hidden = !ignoredCount;
          list.textContent = '';
          var i;
          for (i = 0; i < findings.length; i++) {
            (function (finding, index) {
              var item = document.createElement('li');
              var text = document.createElement('p');
              var message = document.createElement('p');
              var msg = finding.message ? finding.message : String(finding.text || '');
              message.className = 'aurora-field-hint';
              message.textContent = msg;
              text.textContent = finding.text ? '“' + finding.text + '”' : '';
              if (finding.foreign) {
                var source = document.createElement('p');
                source.className = 'aurora-field-hint';
                source.textContent = t(sourceKey(finding));
                item.appendChild(source);
              }
              item.appendChild(text);
              item.appendChild(message);
              if (finding.text) {
                var go = document.createElement('button');
                go.type = 'button';
                go.textContent = t('styleCheckGoTo');
                go.setAttribute('aria-label', t('styleCheckGoTo') + ': ' + msg);
                go.addEventListener('click', function () { goTo(index); });
                item.appendChild(go);
                var skip = document.createElement('button');
                skip.type = 'button';
                skip.textContent = t('styleCheckIgnore');
                skip.setAttribute('aria-label', t('styleCheckIgnoreAria', { message: msg }));
                skip.addEventListener('click', function () { ignore(index); });
                item.appendChild(skip);
              }
              list.appendChild(item);
            })(findings[i], i);
          }
        };
        renderReport();
      });

      ed.addCommand({
        name: 'styleCheck', group: 'tools', type: 'button', label: 'styleCheck', icon: 'style-check',
        run: function () { run(true); }
      });

      return {
        check: function () { return run(true); },
        checkAll: function () { return startAll(true); },
        issues: function () { return findings.slice(); },
        goTo: goTo,
        ignore: ignore,
        clearIgnores: clearIgnores
      };
    },

    destroy: function () { /* no page-level listeners */ }
  });
})(window.AuroraDocs);
