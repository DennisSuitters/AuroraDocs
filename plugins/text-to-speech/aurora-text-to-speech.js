/* Plugin: text to speech. Reads the selection, or the whole document, aloud with the browser's
 * speech engine. Long text is split into sentence-sized chunks and read in order. The current
 * sentence is shown in the control panel and highlighted in the editor when the browser supports
 * the CSS Custom Highlight API. The panel is editor chrome and is never saved into the document.
 *
 * Options:
 *   rate: 1              speaking rate (0.5 to 2)
 *
 * Public API (editor.getPlugin('text-to-speech')):
 *   open()               opens the control panel
 *   close()              closes the panel and stops speech
 *   speak(text?)         reads text, or the selection, or the whole document; returns true/false
 *   pause()              pauses speech
 *   resume()             resumes speech
 *   stop()               stops speech
 *   supported()          true when the browser has the Web Speech API
 *   voices()             [{ name, lang }] for the voices the browser reports
 *   chunks(text)         the ordered sentence-sized pieces speak() would read
 *   current()            the current chunk text, or ''
 *   voice()              the selected voice name, or null for automatic
 *   setVoice(name)       selects a voice by name or URI, or null for automatic
 *   rate()               the current speaking rate
 *   setRate(value)       changes the rate (0.5 to 2); returns the stored rate
 *   state()              'idle', 'speaking' or 'paused'
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_CHUNK = 180;
  var BLOCK = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|DD|DIV|DL|DT|FIGCAPTION|FIGURE|FOOTER|H[1-6]|HEADER|HR|LI|MAIN|NAV|OL|P|PRE|SECTION|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL)$/;
  var SKIP = '.ad-watermark,script,style,textarea,button,[data-aurora-ui]';
  var HIGHLIGHT_NAME = 'ad-tts-current';
  // The browser speech engine is shared by every editor on the page. The active owner is the one
  // instance whose queue controls it; a new speaker resets that owner before taking over.
  var activeOwner = null;

  var strings = {
    en: {
      textToSpeech: 'Read aloud',
      ttsPanel: 'Read aloud controls',
      ttsPlay: 'Play',
      ttsPause: 'Pause',
      ttsResume: 'Resume',
      ttsStop: 'Stop',
      ttsRate: 'Speed',
      ttsVoice: 'Voice',
      ttsVoiceAuto: 'Automatic',
      ttsCurrent: 'Now reading',
      ttsEmpty: 'There is no text to read.',
      ttsUnsupported: 'This browser has no speech engine.',
      ttsIdle: 'Ready',
      ttsSpeaking: 'Reading aloud',
      ttsPaused: 'Paused'
    },
    de: {
      textToSpeech: 'Vorlesen',
      ttsPanel: 'Steuerung für das Vorlesen',
      ttsPlay: 'Abspielen',
      ttsPause: 'Pause',
      ttsResume: 'Weiter',
      ttsStop: 'Stopp',
      ttsRate: 'Tempo',
      ttsVoice: 'Stimme',
      ttsVoiceAuto: 'Automatisch',
      ttsCurrent: 'Wird gerade gelesen',
      ttsEmpty: 'Es gibt keinen Text zum Vorlesen.',
      ttsUnsupported: 'Dieser Browser hat keine Sprachausgabe.',
      ttsIdle: 'Bereit',
      ttsSpeaking: 'Wird vorgelesen',
      ttsPaused: 'Pausiert'
    }
  };

  function clampRate(value, fallback) {
    var n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.round(Math.max(0.5, Math.min(2, n)) * 100) / 100;
  }

  function splitText(input) {
    var text = String(input == null ? '' : input).replace(/\r\n?/g, '\n');
    var chunks = [];
    var start = 0;
    while (start < text.length) {
      while (start < text.length && text.charAt(start) === '\n') start++;
      if (start >= text.length) break;
      var end = text.indexOf('\n', start);
      if (end < 0) end = text.length;
      var pStart = start;
      var pEnd = end;
      while (pStart < pEnd && /\s/.test(text.charAt(pStart))) pStart++;
      while (pEnd > pStart && /\s/.test(text.charAt(pEnd - 1))) pEnd--;
      while (pStart < pEnd) {
        while (pStart < pEnd && /\s/.test(text.charAt(pStart))) pStart++;
        if (pStart >= pEnd) break;
        if (pEnd - pStart <= MAX_CHUNK) {
          var whole = text.slice(pStart, pEnd).trim();
          if (whole) chunks.push(whole);
          break;
        }
        var windowEnd = pStart + MAX_CHUNK;
        var windowText = text.slice(pStart, windowEnd);
        var rx = /[.!?]["'”’)\]]*\s+|[。！？]\s*/g;
        var match;
        var lastMatch = null;
        while ((match = rx.exec(windowText))) lastMatch = match;
        var cut = -1;
        if (lastMatch) {
          var sentenceCut = pStart + lastMatch.index + lastMatch[0].length;
          if (sentenceCut > pStart + Math.floor(MAX_CHUNK * 0.25)) cut = sentenceCut;
        }
        if (cut < 0) {
          for (var i = windowEnd - 1; i > pStart; i--) {
            if (/\s/.test(text.charAt(i))) { cut = i + 1; break; }
          }
        }
        if (cut <= pStart) cut = windowEnd;
        var chunk = text.slice(pStart, cut).trim();
        if (chunk) chunks.push(chunk);
        pStart = cut;
      }
      start = end + 1;
    }
    return chunks;
  }

  /** Walk the editable (or a selection range) into one normalized text with a source map. */
  function collectSource(root, range) {
    var chars = [];
    var map = [];
    function lastChar() { return chars.length ? chars[chars.length - 1] : ''; }
    function emit(ch, entry) {
      if (ch === '\n') {
        if (lastChar() === '' || lastChar() === '\n') return;
        chars.push('\n');
        map.push(entry || null);
        return;
      }
      if (/\s/.test(ch)) {
        if (lastChar() === '' || lastChar() === '\n' || lastChar() === ' ') return;
        chars.push(' ');
        map.push(entry || null);
        return;
      }
      chars.push(ch);
      map.push(entry || null);
    }
    function emitNewline() {
      if (lastChar() !== '' && lastChar() !== '\n') {
        chars.push('\n');
        map.push(null);
      }
    }
    function walk(node) {
      if (node.nodeType === 3) {
        var value = node.nodeValue || '';
        var start = 0;
        var end = value.length;
        if (range) {
          if (typeof range.intersectsNode === 'function' && !range.intersectsNode(node)) return;
          if (node === range.startContainer) start = range.startOffset;
          if (node === range.endContainer) end = range.endOffset;
          if (end <= start) return;
        }
        for (var i = start; i < end; i++) {
          var ch = value.charAt(i);
          if (/\s/.test(ch)) emit(' ', { node: node, offset: i });
          else emit(ch, { node: node, offset: i });
        }
        return;
      }
      if (node.nodeType !== 1) return;
      var tag = node.nodeName.toUpperCase();
      if (node !== root && node.matches && node.matches(SKIP)) return;
      if (tag === 'BR') { emitNewline(); return; }
      var block = node !== root && BLOCK.test(tag);
      if (block) emitNewline();
      for (var child = node.firstChild; child; child = child.nextSibling) walk(child);
      if (block) emitNewline();
    }
    walk(root);
    var from = 0;
    var to = chars.length;
    while (from < to && /\s/.test(chars[from])) from++;
    while (to > from && /\s/.test(chars[to - 1])) to--;
    return { text: chars.slice(from, to).join(''), map: map.slice(from, to) };
  }

  function locateChunks(text, list) {
    var out = [];
    var cursor = 0;
    for (var i = 0; i < list.length; i++) {
      var at = text.indexOf(list[i], cursor);
      if (at < 0) at = text.indexOf(list[i]);
      if (at < 0) {
        out.push(null);
        continue;
      }
      out.push({ start: at, end: at + list[i].length });
      cursor = at + list[i].length;
    }
    return out;
  }

  function clearHighlight() {
    try {
      if (typeof window !== 'undefined' && window.CSS && window.CSS.highlights
        && typeof window.CSS.highlights.delete === 'function') {
        window.CSS.highlights.delete(HIGHLIGHT_NAME);
      }
    } catch (e) { /* highlight support can be absent or partial */ }
  }

  AuroraDocs.registerPlugin({
    name: 'text-to-speech',
    displayName: 'Text to speech',
    strings: strings,

    init: function (ed, options) {
      var cfg = Object.assign({ rate: 1 }, options || {});
      var t = ed.t.bind(ed);
      var speed = clampRate(cfg.rate, 1);
      var panel = null;
      var statusEl = null;
      var currentEl = null;
      var pauseBtn = null;
      var rateSelect = null;
      var voiceSelect = null;
      var stateName = 'idle';
      var utterance = null;
      var queue = [];
      var queueIndex = 0;
      var runId = 0;
      var activeChunk = '';
      var source = null;
      var sourceOffsets = [];
      var selectedVoiceName = null;
      var voiceListening = false;
      var self = {};

      function synth() { return typeof window !== 'undefined' ? window.speechSynthesis : null; }

      function supported() {
        var engine = synth();
        return !!(engine && typeof engine.speak === 'function'
          && typeof window.SpeechSynthesisUtterance !== 'undefined');
      }

      function editorLang() {
        return String(ed.options.lang || 'en').toLowerCase();
      }

      function langTag() {
        var lang = editorLang();
        return lang.indexOf('de') === 0 ? 'de-DE' : lang.indexOf('en') === 0 ? 'en-US' : lang;
      }

      function rawVoices() {
        var engine = synth();
        var list = engine && typeof engine.getVoices === 'function' ? engine.getVoices() : [];
        var out = [];
        for (var i = 0; i < (list ? list.length : 0); i++) {
          out.push({ name: list[i].name, lang: list[i].lang, voiceURI: list[i].voiceURI });
        }
        return out;
      }

      function voices() {
        var list = rawVoices();
        var out = [];
        for (var i = 0; i < list.length; i++) out.push({ name: list[i].name, lang: list[i].lang });
        return out;
      }

      function sortedVoices() {
        var list = rawVoices();
        var lang = editorLang();
        var wrapped = [];
        for (var i = 0; i < list.length; i++) {
          wrapped.push({
            voice: list[i],
            index: i,
            rank: String(list[i].lang || '').toLowerCase().indexOf(lang) === 0 ? 0 : 1
          });
        }
        wrapped.sort(function (a, b) {
          return a.rank !== b.rank ? a.rank - b.rank : a.index - b.index;
        });
        return wrapped.map(function (item) { return item.voice; });
      }

      function voiceOptionPairs() {
        var list = sortedVoices();
        var pairs = [['', t('ttsVoiceAuto')]];
        var seen = false;
        for (var i = 0; i < list.length; i++) {
          pairs.push([list[i].name, list[i].name + (list[i].lang ? ' (' + list[i].lang + ')' : '')]);
          if (selectedVoiceName && list[i].name === selectedVoiceName) seen = true;
        }
        if (selectedVoiceName && !seen) pairs.push([selectedVoiceName, selectedVoiceName]);
        return pairs;
      }

      function fillVoiceSelect() {
        if (!voiceSelect) return;
        var value = selectedVoiceName || '';
        while (voiceSelect.firstChild) voiceSelect.removeChild(voiceSelect.firstChild);
        var pairs = voiceOptionPairs();
        for (var i = 0; i < pairs.length; i++) {
          var opt = document.createElement('option');
          opt.value = pairs[i][0];
          opt.textContent = pairs[i][1];
          voiceSelect.appendChild(opt);
        }
        voiceSelect.value = value;
      }

      function voice() { return selectedVoiceName || null; }

      function setVoice(name) {
        if (name == null || String(name).trim() === '') {
          selectedVoiceName = null;
        } else {
          var wanted = String(name).trim();
          var list = rawVoices();
          var found = null;
          for (var i = 0; i < list.length; i++) {
            if (list[i].name === wanted || list[i].voiceURI === wanted) { found = list[i]; break; }
          }
          selectedVoiceName = found ? found.name : wanted;
        }
        if (voiceSelect) fillVoiceSelect();
        return selectedVoiceName;
      }

      function applyVoice(target, engine) {
        var list = engine && typeof engine.getVoices === 'function' ? engine.getVoices() : [];
        var chosen = null;
        var i;
        if (selectedVoiceName && list) {
          for (i = 0; i < list.length; i++) {
            if (list[i].name === selectedVoiceName || list[i].voiceURI === selectedVoiceName) {
              chosen = list[i];
              break;
            }
          }
        }
        if (!chosen && list) {
          var lang = editorLang();
          for (i = 0; i < list.length; i++) {
            if (String(list[i].lang || '').toLowerCase().indexOf(lang) === 0) {
              chosen = list[i];
              break;
            }
          }
        }
        if (chosen) target.voice = chosen;
      }

      function winSelection() {
        return typeof window.getSelection === 'function' ? window.getSelection() : null;
      }

      function selectionSource() {
        var sel = winSelection();
        if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
        var range = sel.getRangeAt(0);
        if (range.commonAncestorContainer !== ed.editable
          && !ed.editable.contains(range.commonAncestorContainer)) return null;
        var collected = collectSource(ed.editable, range);
        return collected.text ? collected : null;
      }

      function documentSource() {
        var collected = collectSource(ed.editable, null);
        if (!collected.text) {
          var fallback = AuroraDocs.dialog.clean(ed.getText());
          if (fallback) return { text: fallback, map: [] };
        }
        return collected;
      }

      function setState(next) {
        stateName = next;
        if (statusEl) {
          statusEl.textContent = t(next === 'speaking' ? 'ttsSpeaking' : next === 'paused' ? 'ttsPaused' : 'ttsIdle');
        }
        if (pauseBtn) {
          pauseBtn.textContent = t(stateName === 'paused' ? 'ttsResume' : 'ttsPause');
          pauseBtn.disabled = stateName === 'idle';
        }
      }

      function setCurrent(text) {
        activeChunk = text || '';
        if (currentEl) {
          if (activeChunk) {
            currentEl.textContent = t('ttsCurrent') + ': ' + activeChunk;
            currentEl.hidden = false;
          } else {
            currentEl.textContent = '';
            currentEl.hidden = true;
          }
        }
      }

      function rangeForSpan(span) {
        if (!span || !source || !source.map || !source.map.length) return null;
        var first = null;
        var last = null;
        for (var i = span.start; i < span.end; i++) {
          var entry = source.map[i];
          if (entry && entry.node && entry.node.parentNode) {
            if (!first) first = entry;
            last = entry;
          }
        }
        if (!first || !last) return null;
        try {
          var firstText = first.node.nodeValue || '';
          var lastText = last.node.nodeValue || '';
          var startOffset = Math.min(first.offset, firstText.length);
          var endOffset = Math.min(last.offset + 1, lastText.length);
          if (endOffset <= startOffset && first.node === last.node) return null;
          var range = document.createRange();
          range.setStart(first.node, startOffset);
          range.setEnd(last.node, endOffset);
          return range;
        } catch (e) {
          return null;
        }
      }

      function highlightChunk(run, index) {
        clearHighlight();
        if (run !== runId) return;
        if (typeof window.Highlight === 'undefined' || !window.CSS || !window.CSS.highlights
          || typeof window.CSS.highlights.set !== 'function') return;
        var span = sourceOffsets[index];
        var range = rangeForSpan(span);
        if (!range) return;
        try {
          var highlight = new window.Highlight(range);
          window.CSS.highlights.set(HIGHLIGHT_NAME, highlight);
        } catch (e) { /* highlight support can be absent or partial */ }
      }

      function finish(run) {
        if (run !== runId) return;
        utterance = null;
        queue = [];
        queueIndex = 0;
        source = null;
        sourceOffsets = [];
        clearHighlight();
        setCurrent('');
        setState('idle');
        if (activeOwner === self) activeOwner = null;
      }

      function speakNext(run) {
        if (run !== runId) return;
        if (queueIndex >= queue.length) { finish(run); return; }
        var engine = synth();
        if (!engine) { finish(run); return; }
        var text = queue[queueIndex];
        setCurrent(text);
        highlightChunk(run, queueIndex);
        var item = new window.SpeechSynthesisUtterance(text);
        item.rate = speed;
        item.lang = langTag();
        applyVoice(item, engine);
        utterance = item;
        item.onstart = function () {
          if (run !== runId || utterance !== item) return;
          setState('speaking');
        };
        item.onend = function () {
          if (run !== runId || utterance !== item) return;
          utterance = null;
          queueIndex++;
          if (queueIndex >= queue.length) { finish(run); return; }
          speakNext(run);
        };
        item.onerror = function () {
          if (run !== runId || utterance !== item) return;
          finish(run);
        };
        setState('speaking');
        try {
          engine.speak(item);
        } catch (e) {
          finish(run);
        }
      }

      function resetFromPeer() {
        runId++;
        utterance = null;
        queue = [];
        queueIndex = 0;
        source = null;
        sourceOffsets = [];
        clearHighlight();
        setCurrent('');
        setState('idle');
      }

      self.resetFromPeer = resetFromPeer;

      function voicesChanged() {
        fillVoiceSelect();
      }

      function stopVoiceListener() {
        if (!voiceListening) return;
        voiceListening = false;
        var engine = synth();
        if (engine && typeof engine.removeEventListener === 'function') {
          engine.removeEventListener('voiceschanged', voicesChanged);
        }
      }

      function startVoiceListener() {
        if (voiceListening) return;
        var engine = synth();
        if (engine && typeof engine.addEventListener === 'function') {
          voiceListening = true;
          engine.addEventListener('voiceschanged', voicesChanged);
        }
      }

      function close() {
        stop();
        stopVoiceListener();
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
        statusEl = null;
        currentEl = null;
        pauseBtn = null;
        rateSelect = null;
        voiceSelect = null;
        return false;
      }

      function open() {
        if (panel) return true;
        var kit = AuroraDocs.dialog;
        panel = document.createElement('div');
        panel.className = 'ad-tts-panel';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', t('ttsPanel'));
        panel.setAttribute('style', 'margin:8px 0 0;padding:8px 10px;border:1px solid #d0d5dd;background-color:#ffffff;font-size:13px;');
        var row = document.createElement('div');
        row.setAttribute('style', 'display:inline-block;');

        var play = kit.button('secondary', t('ttsPlay'));
        play.addEventListener('click', function () { speak(); });
        row.appendChild(play);

        pauseBtn = kit.button('secondary', t('ttsPause'));
        pauseBtn.addEventListener('click', function () {
          if (stateName === 'paused') resume(); else pause();
        });
        row.appendChild(pauseBtn);

        var stopBtn = kit.button('secondary', t('ttsStop'));
        stopBtn.addEventListener('click', function () { stop(); });
        row.appendChild(stopBtn);

        var label = document.createElement('label');
        label.textContent = ' ' + t('ttsRate') + ' ';
        var rates = [0.75, 1, 1.25, 1.5, 2];
        if (rates.indexOf(speed) < 0) rates.push(speed);
        rates.sort(function (a, b) { return a - b; });
        rateSelect = kit.select(rates.map(function (value) {
          return [String(value), value + '×'];
        }), { 'aria-label': t('ttsRate') }, String(speed));
        rateSelect.addEventListener('change', function () { setRate(rateSelect.value); });
        label.appendChild(rateSelect);
        row.appendChild(label);

        var voiceLabel = document.createElement('label');
        voiceLabel.textContent = ' ' + t('ttsVoice') + ' ';
        voiceSelect = kit.select([['', t('ttsVoiceAuto')]], { 'aria-label': t('ttsVoice') }, '');
        fillVoiceSelect();
        voiceSelect.addEventListener('change', function () { setVoice(voiceSelect.value); });
        voiceLabel.appendChild(voiceSelect);
        row.appendChild(voiceLabel);
        panel.appendChild(row);

        statusEl = document.createElement('span');
        statusEl.className = 'ad-tts-status';
        statusEl.setAttribute('role', 'status');
        statusEl.setAttribute('style', 'display:inline-block;margin-left:10px;color:#555555;');
        panel.appendChild(statusEl);

        currentEl = document.createElement('div');
        currentEl.className = 'ad-tts-current';
        currentEl.setAttribute('aria-label', t('ttsCurrent'));
        currentEl.setAttribute('style', 'margin-top:6px;color:#333333;');
        currentEl.hidden = true;
        panel.appendChild(currentEl);

        ed.root.appendChild(panel);
        startVoiceListener();
        setState(stateName);
        if (activeChunk) {
          currentEl.textContent = t('ttsCurrent') + ': ' + activeChunk;
          currentEl.hidden = false;
        }
        return true;
      }

      function readSource() {
        var picked = selectionSource();
        if (picked) return picked;
        return documentSource();
      }

      function speak(text) {
        if (!supported()) {
          ed.notify(t('ttsUnsupported'), 'error');
          return false;
        }
        var explicit = text != null;
        var value = explicit ? String(text).trim() : '';
        if (explicit && !value) {
          ed.notify(t('ttsEmpty'), 'error');
          return false;
        }
        var picked = null;
        if (!explicit) {
          picked = readSource();
          if (!picked || !picked.text.trim()) {
            ed.notify(t('ttsEmpty'), 'error');
            return false;
          }
          value = picked.text;
        }
        var list = splitText(value);
        if (!list.length) {
          ed.notify(t('ttsEmpty'), 'error');
          return false;
        }
        if (activeOwner && activeOwner !== self) activeOwner.resetFromPeer();
        var engine = synth();
        if (engine && typeof engine.cancel === 'function') engine.cancel();
        runId++;
        var myRun = runId;
        activeOwner = self;
        queue = list;
        queueIndex = 0;
        utterance = null;
        source = picked ? { text: picked.text, map: picked.map } : null;
        sourceOffsets = source ? locateChunks(source.text, list) : [];
        speakNext(myRun);
        return true;
      }

      function pause() {
        var engine = synth();
        if (!engine || stateName !== 'speaking' || typeof engine.pause !== 'function') return false;
        engine.pause();
        setState('paused');
        return true;
      }

      function resume() {
        var engine = synth();
        if (!engine || stateName !== 'paused' || typeof engine.resume !== 'function') return false;
        engine.resume();
        setState('speaking');
        return true;
      }

      function stop() {
        var hadSpeech = activeOwner === self || !!utterance || queue.length > 0;
        if (!hadSpeech) return true;
        runId++;
        utterance = null;
        queue = [];
        queueIndex = 0;
        source = null;
        sourceOffsets = [];
        clearHighlight();
        setCurrent('');
        var engine = synth();
        if (engine && typeof engine.cancel === 'function') engine.cancel();
        setState('idle');
        if (activeOwner === self) activeOwner = null;
        return true;
      }

      function setRate(value) {
        speed = clampRate(value, speed);
        if (rateSelect) rateSelect.value = String(speed);
        return speed;
      }

      ed.addCommand({
        name: 'readAloud', group: 'view', type: 'button', label: 'textToSpeech', icon: 'audio', plainSafe: true,
        active: function () { return !!panel; },
        run: function () { if (panel) close(); else open(); }
      });

      ed.on('destroy', close);

      return {
        open: open,
        close: close,
        speak: speak,
        pause: pause,
        resume: resume,
        stop: stop,
        supported: supported,
        voices: voices,
        chunks: splitText,
        current: function () { return activeChunk; },
        voice: voice,
        setVoice: setVoice,
        rate: function () { return speed; },
        setRate: setRate,
        state: function () { return stateName; }
      };
    }
  });
})(window.AuroraDocs);
