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
 *   language: 'en'          the language sent to the server and the local rule pack ('en', 'de')
 *   maxSentence: 25         the longest sentence in words before it is reported
 *   passive: true           report likely passive voice
 *   wordy: true             report wordy phrases
 *   weasel: true            report weakening words
 *   profile: 'default'      'ste' applies the STE limits above, whatever the options say
 *   also: ['a11y-check', 'link-check']  plugins the "Check all" button also runs
 *   persistIgnores: true    keep ignored wordings in localStorage for this editor and page
 *   ignoreStorageKey: null  override the localStorage key for ignored wordings
 *   rules: null             custom additions: { maxSentence, wordy: [[phrase, better]], passive: [patterns], weasel: [words] }
 *   languagePacks: null     extra language packs keyed by language code, with wordy/weasel/passive
 *
 * Every finding can be ignored. An ignored wording is keyed by its rule and its text, so the
 * same words at another place are skipped too, and the count drops with it. Ignored wordings are
 * saved for this editor and page unless persistIgnores is false; `clearIgnores()` removes them.
 * Existing in-session ignores use the same key shape and stay valid.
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
      styleCheckServerFailed: 'The LanguageTool server did not answer: {message}',
      styleCheckIgnore: 'Ignore',
      styleCheckIgnoreAria: 'Ignore this wording everywhere: {message}',
      styleCheckRestoreIgnores: 'Restore ignored',
      styleCheckIgnoredNote: 'Ignored wordings are skipped until the page reloads.',
      styleCheckIgnoredSaved: 'Ignored wordings are saved for this editor and page.',
      styleCheckLanguageNote: 'Local rules use the {language} language pack.',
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
      styleCheckServerFailed: 'Der LanguageTool-Server hat nicht geantwortet: {message}',
      styleCheckIgnore: 'Ignorieren',
      styleCheckIgnoreAria: 'Diese Formulierung überall ignorieren: {message}',
      styleCheckRestoreIgnores: 'Ignorierte Formulierungen wiederherstellen',
      styleCheckIgnoredNote: 'Ignorierte Formulierungen werden bis zum Neuladen der Seite übersprungen.',
      styleCheckIgnoredSaved: 'Ignorierte Formulierungen werden für diesen Editor und diese Seite gespeichert.',
      styleCheckLanguageNote: 'Die lokalen Regeln verwenden das Sprachpaket {language}.',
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

  var DEFAULT_LANGUAGE_PACKS = {
    en: { label: 'English', wordy: WORDY, weasel: [WEASEL], passive: [PASSIVE] },
    de: {
      label: 'Deutsch',
      wordy: [
        ['aufgrund der tatsache, dass', 'weil'],
        ['wegen der tatsache, dass', 'weil'],
        ['in der lage sein', 'können'],
        ['zum jetzigen zeitpunkt', 'jetzt'],
        ['im hinblick auf', 'zu'],
        ['eine entscheidung treffen', 'entscheiden'],
        ['hilfe leisten', 'helfen'],
        ['mit bezug auf', 'zu'],
        ['vor kurzem', 'kürzlich']
      ],
      weasel: [/\b(sehr|wirklich|ziemlich|eigentlich|grundsätzlich|einfach nur)\b/gi],
      passive: [/\b(wird|werden|wurde|wurden|worden)\b(?:\s+\S+){0,3}\s+(gemacht|geschrieben|gebaut|gezeigt|gesendet|gefunden|genutzt|verwendet|gegeben|genommen|gesehen|erkannt|bezeichnet)\b/gi]
    }
  };

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function patternList(value, asWords) {
    var items = Array.isArray(value) ? value : (value ? [value] : []);
    var out = [];
    items.forEach(function (item) {
      if (item instanceof RegExp) {
        var flags = item.flags.indexOf('g') >= 0 ? item.flags : item.flags + 'g';
        out.push(new RegExp(item.source, flags));
      } else if (typeof item === 'string' && item.trim()) {
        try { out.push(new RegExp(asWords ? '\\b' + escapeRegExp(item.trim()) + '\\b' : item, 'gi')); }
        catch (e) { /* an invalid custom pattern is ignored */ }
      }
    });
    return out;
  }

  function wordyList(entries) {
    var out = [];
    (Array.isArray(entries) ? entries : []).forEach(function (entry) {
      if (Array.isArray(entry) && entry.length >= 2) out.push([String(entry[0]).toLowerCase(), String(entry[1])]);
    });
    return out;
  }

  var BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, blockquote, figcaption, td, th';

  AuroraDocs.registerPlugin({
    name: 'style-check',
    displayName: 'Style check',
    strings: strings,

    init: function (ed, options) {
      var opts = Object.assign({
        endpoint: null, language: 'en', maxSentence: 25, passive: true, wordy: true, weasel: true,
        profile: 'default', also: ['a11y-check', 'link-check'],
        persistIgnores: true, ignoreStorageKey: null, rules: null, languagePacks: null
      }, options || {});
      var t = function (key, vars) { return ed.t(key, vars); };
      var findings = [];
      var persistIgnores = opts.persistIgnores !== false;
      var ignoredKeys = {};
      var renderReport = null;
      var serverNote = '';
      var running = false;

      function ignoreStorageKey() {
        if (typeof opts.ignoreStorageKey === 'string' && opts.ignoreStorageKey) return opts.ignoreStorageKey;
        var id = (ed.options && ed.options.id) || (ed.root && ed.root.id) || 'editor';
        var page = (window.location && window.location.pathname) || '';
        return 'aurora-style-ignores:' + id + ':' + page;
      }

      function readIgnoreKeys(raw) {
        var out = {};
        if (!raw) return out;
        try {
          var keys = JSON.parse(raw);
          if (!Array.isArray(keys)) return out;
          for (var i = 0; i < keys.length && i < 500; i++) {
            if (typeof keys[i] === 'string' && keys[i].length <= 300) out[keys[i]] = 1;
          }
        } catch (e) { /* bad stored data is ignored */ }
        return out;
      }

      function loadIgnores() {
        if (!persistIgnores) return {};
        try { return readIgnoreKeys(window.localStorage.getItem(ignoreStorageKey())); }
        catch (e) { return {}; }
      }

      function saveIgnores() {
        if (!persistIgnores) return;
        try {
          var keys = Object.keys(ignoredKeys);
          if (keys.length) window.localStorage.setItem(ignoreStorageKey(), JSON.stringify(keys));
          else window.localStorage.removeItem(ignoreStorageKey());
        } catch (e) { /* storage may be blocked or full */ }
      }

      function buildRules() {
        var code = String(opts.language || 'en').toLowerCase().split('-')[0];
        var packs = Object.assign({}, DEFAULT_LANGUAGE_PACKS, opts.languagePacks || {});
        var pack = packs[code] || packs.en;
        var custom = opts.rules && typeof opts.rules === 'object' ? opts.rules : {};
        var wordy = (Array.isArray(pack.wordy) ? pack.wordy : []).map(function (pair) {
          return [String(pair[0]).toLowerCase(), String(pair[1] || '')];
        });
        wordy = wordy.concat(wordyList(custom.wordy));
        var weasel = patternList(pack.weasel, true);
        if (custom.weasel !== undefined && custom.weasel !== null) weasel = weasel.concat(patternList(custom.weasel, true));
        var passive = patternList(pack.passive, false);
        if (custom.passive !== undefined && custom.passive !== null) passive = passive.concat(patternList(custom.passive, false));
        var limit = Number(opts.maxSentence);
        if (custom.maxSentence !== undefined && isFinite(Number(custom.maxSentence)) && Number(custom.maxSentence) > 0) limit = Number(custom.maxSentence);
        return { code: code, label: pack.label || code, limit: limit, wordy: wordy, weasel: weasel, passive: passive };
      }

      ignoredKeys = loadIgnores();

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
        var rules = buildRules();
        // The STE profile fixes the limit and the rules, so a page cannot half-apply it.
        var ste = opts.profile === 'ste';
        var limit = ste ? 20 : rules.limit;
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
            rules.passive.forEach(function (pattern) {
              pattern.lastIndex = 0;
              var m;
              while ((m = pattern.exec(text)) !== null) {
                if (!m[0].length) { pattern.lastIndex += 1; continue; }
                out.push({
                  kind: 'passive', message: t('styleCheckPassive'),
                  text: m[0], block: block, start: m.index, end: m.index + m[0].length
                });
              }
            });
          }

          if (wantWordy) {
            var lower = text.toLowerCase(), w;
            for (w = 0; w < rules.wordy.length; w++) {
              var phrase = rules.wordy[w][0], at = phrase ? lower.indexOf(phrase) : -1;
              while (at !== -1) {
                out.push({
                  kind: 'wordy', message: t('styleCheckWordy', { phrase: text.substr(at, phrase.length), better: rules.wordy[w][1] }),
                  text: text.substr(at, phrase.length), block: block, start: at, end: at + phrase.length
                });
                at = lower.indexOf(phrase, at + phrase.length);
              }
            }
          }

          if (wantWeasel) {
            rules.weasel.forEach(function (pattern) {
              pattern.lastIndex = 0;
              var m;
              while ((m = pattern.exec(text)) !== null) {
                if (!m[0].length) { pattern.lastIndex += 1; continue; }
                out.push({
                  kind: 'weasel', message: t('styleCheckWeasel', { word: m[0] }),
                  text: m[0], block: block, start: m.index, end: m.index + m[0].length
                });
              }
            });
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
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: map.text, language: opts.language || 'en' }),
          types: AuroraDocs.JSON_TYPES,
          maxBytes: 2 * 1024 * 1024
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
        saveIgnores();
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
        saveIgnores();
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
        var localRules = buildRules();
        var languageNote = document.createElement('p');
        languageNote.className = 'aurora-field-hint';
        languageNote.textContent = t('styleCheckLanguageNote', { language: localRules.label });
        api.body.appendChild(languageNote);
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
          ignoredNote.textContent = ignoredCount ? t(persistIgnores ? 'styleCheckIgnoredSaved' : 'styleCheckIgnoredNote') : '';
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
