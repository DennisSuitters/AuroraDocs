/* Plugin: dictation. Turns speech into text with the browser's speech recognition engine. It
 * shows a small control panel under the editor with Start, Stop, Insert and Close buttons, a status
 * line and a live preview. The panel is editor chrome and is never saved into the document; Insert
 * puts the final transcript into the document as plain text. Words still in progress are kept when
 * listening stops or the speech engine ends.
 *
 * The speech engine is resolved when Start runs, so a host or test page can provide
 * window.SpeechRecognition or window.webkitSpeechRecognition after the plugin loads. Headless
 * browsers have no engine, so supported() returns false there. The recognition language follows the
 * editor language: English reads as en-US, German as de-DE, and any other tag is passed through.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('dictation')):
 *   open()               opens the control panel; true when it is open
 *   close()              closes the panel and stops listening; returns false
 *   start()              starts listening; false when the browser has no engine
 *   stop()               stops listening and keeps the words collected so far
 *   supported()          true when the browser has a speech recognition engine
 *   state()              'idle' or 'listening'
 *   transcript()         the final words collected since the last clear or insert
 *   clearTranscript()    drops the collected words and the live preview
 *   insert(text?)        inserts text, or the transcript, at the caret as plain text; clears the
 *                        transcript and returns true, or false when there is nothing to insert
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      dictation: 'Dictation',
      dictationPanel: 'Dictation controls',
      dictationStart: 'Start',
      dictationStop: 'Stop',
      dictationInsert: 'Insert text',
      dictationClose: 'Close',
      dictationTranscript: 'Dictation preview',
      dictationStatusIdle: 'Ready',
      dictationStatusListening: 'Listening…',
      dictationStatusUnsupported: 'This browser has no speech recognition.',
      dictationEmpty: 'There is no text to insert.',
      dictationInserted: 'Dictation inserted',
      dictationError: 'Speech recognition error',
      dictationDenied: 'Microphone access was denied.',
      dictationNoSpeech: 'No speech was heard.'
    },
    de: {
      dictation: 'Diktat',
      dictationPanel: 'Diktat-Steuerung',
      dictationStart: 'Starten',
      dictationStop: 'Stopp',
      dictationInsert: 'Text einfügen',
      dictationClose: 'Schließen',
      dictationTranscript: 'Diktatvorschau',
      dictationStatusIdle: 'Bereit',
      dictationStatusListening: 'Hört zu…',
      dictationStatusUnsupported: 'Dieser Browser hat keine Spracherkennung.',
      dictationEmpty: 'Es gibt keinen Text zum Einfügen.',
      dictationInserted: 'Diktat eingefügt',
      dictationError: 'Fehler der Spracherkennung',
      dictationDenied: 'Der Zugriff auf das Mikrofon wurde verweigert.',
      dictationNoSpeech: 'Es wurde keine Sprache gehört.'
    }
  };

  AuroraDocs.registerPlugin({
    name: 'dictation',
    displayName: 'Dictation',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);
      var panel = null;
      var statusEl = null;
      var previewEl = null;
      var startBtn = null;
      var stopBtn = null;
      var insertBtn = null;
      var closeBtn = null;
      var opener = null;
      var chunks = [];
      var interimText = '';
      var lastError = '';
      var stateName = 'idle';
      var active = null;

      function recognitionCtor() {
        if (typeof window === 'undefined') return null;
        return window.SpeechRecognition || window.webkitSpeechRecognition || null;
      }

      function supported() {
        return typeof recognitionCtor() === 'function';
      }

      function recognitionLang() {
        var lang = String(ed.options.lang || 'en');
        var lower = lang.toLowerCase();
        if (lower.indexOf('en') === 0) return 'en-US';
        if (lower.indexOf('de') === 0) return 'de-DE';
        return lang;
      }

      function transcript() {
        return chunks.join(' ').replace(/\s+/g, ' ').trim();
      }

      function previewText() {
        var finalText = transcript();
        var interim = String(interimText || '').trim();
        if (finalText && interim) return finalText + ' ' + interim;
        return finalText || interim;
      }

      /** Moves the words still in progress into the finished transcript. */
      function commitInterim() {
        var interim = String(interimText || '').replace(/\s+/g, ' ').trim();
        if (interim) chunks.push(interim);
        interimText = '';
      }

      function updatePanel() {
        if (!panel) return;
        var live = previewText();
        previewEl.textContent = live;
        previewEl.hidden = !live;
        if (stateName === 'listening') statusEl.textContent = t('dictationStatusListening');
        else if (lastError) statusEl.textContent = lastError;
        else if (!supported()) statusEl.textContent = t('dictationStatusUnsupported');
        else statusEl.textContent = t('dictationStatusIdle');
        startBtn.disabled = stateName === 'listening' || !supported();
        stopBtn.disabled = stateName !== 'listening';
        insertBtn.disabled = !transcript();
      }

      function stop() {
        var rec = active;
        active = null;
        var was = stateName === 'listening';
        commitInterim();
        if (rec) {
          try {
            rec.stop();
          } catch (err) {
            try { if (typeof rec.abort === 'function') rec.abort(); } catch (err2) { /* already closed */ }
          }
        }
        if (was) {
          stateName = 'idle';
          updatePanel();
        }
        return true;
      }

      function start() {
        if (!supported()) {
          lastError = t('dictationStatusUnsupported');
          updatePanel();
          ed.notify(lastError, 'error');
          return false;
        }
        if (stateName === 'listening' && active) return true;
        var Ctor = recognitionCtor();
        var rec;
        try {
          rec = new Ctor();
        } catch (err) {
          lastError = t('dictationStatusUnsupported');
          updatePanel();
          ed.notify(lastError, 'error');
          return false;
        }
        try {
          rec.lang = recognitionLang();
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 1;
        } catch (errProps) { /* optional engine properties */ }

        rec.onresult = function (event) {
          if (active !== rec) return;
          var results = event && event.results ? event.results : [];
          var from = event && typeof event.resultIndex === 'number' ? event.resultIndex : 0;
          if (from < 0) from = 0;
          var interim = '';
          for (var i = from; i < results.length; i++) {
            var result = results[i];
            if (!result) continue;
            var first = result[0] || (typeof result.item === 'function' ? result.item(0) : null);
            var text = first && first.transcript != null ? String(first.transcript).trim() : '';
            if (!text) continue;
            if (result.isFinal) chunks.push(text);
            else interim += (interim ? ' ' : '') + text;
          }
          interimText = interim;
          lastError = '';
          updatePanel();
        };

        rec.onerror = function (event) {
          if (active !== rec) return;
          var code = event && event.error ? String(event.error) : '';
          var message;
          if (code === 'not-allowed' || code === 'service-not-allowed') message = t('dictationDenied');
          else if (code === 'no-speech') message = t('dictationNoSpeech');
          else message = t('dictationError') + (code ? ': ' + code : '');
          active = null;
          stateName = 'idle';
          lastError = message;
          commitInterim();
          updatePanel();
          ed.notify(message, 'error');
        };

        rec.onend = function () {
          if (active !== rec) return;
          active = null;
          stateName = 'idle';
          commitInterim();
          updatePanel();
        };

        active = rec;
        interimText = '';
        lastError = '';
        stateName = 'listening';
        updatePanel();
        try {
          rec.start();
        } catch (errStart) {
          if (active === rec) active = null;
          stateName = 'idle';
          lastError = t('dictationError') + (errStart && errStart.message ? ': ' + errStart.message : '');
          updatePanel();
          ed.notify(lastError, 'error');
          return false;
        }
        return true;
      }

      function clearTranscript() {
        chunks = [];
        interimText = '';
        lastError = '';
        updatePanel();
        return true;
      }

      function insert(text) {
        if (stateName === 'listening') stop();
        var explicit = text !== undefined && text !== null;
        var value = explicit ? String(text) : transcript();
        value = value.replace(/\s+/g, ' ').trim();
        if (!value) {
          ed.notify(t('dictationEmpty'), 'error');
          return false;
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertText(value);
        chunks = [];
        interimText = '';
        lastError = '';
        updatePanel();
        ed.notify(t('dictationInserted'), 'ok', 1500);
        return true;
      }

      function open() {
        if (panel) return true;
        var kit = AuroraDocs.dialog;
        panel = document.createElement('div');
        panel.className = 'ad-dictation-panel';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', t('dictationPanel'));
        panel.setAttribute('style', 'margin:8px 0 0;padding:8px 10px;border:1px solid var(--aurora-border, #d0d5dd);background-color:var(--aurora-bg, #ffffff);color:var(--aurora-fg, #1d1f23);font-size:13px;');

        var row = document.createElement('div');
        row.setAttribute('style', 'display:inline-block;');

        startBtn = kit.button('secondary', t('dictationStart'));
        startBtn.classList.add('ad-dictation-start');
        startBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        startBtn.addEventListener('click', function () { start(); });
        row.appendChild(startBtn);

        stopBtn = kit.button('secondary', t('dictationStop'));
        stopBtn.classList.add('ad-dictation-stop');
        stopBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        stopBtn.addEventListener('click', function () { stop(); });
        row.appendChild(stopBtn);

        insertBtn = kit.button('secondary', t('dictationInsert'));
        insertBtn.classList.add('ad-dictation-insert');
        insertBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        insertBtn.addEventListener('click', function () { insert(); });
        row.appendChild(insertBtn);

        closeBtn = kit.button('secondary', t('dictationClose'));
        closeBtn.classList.add('ad-dictation-close');
        closeBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        closeBtn.addEventListener('click', closeFromPanel);
        row.appendChild(closeBtn);
        panel.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFromPanel(); }
        });
        panel.appendChild(row);

        statusEl = document.createElement('span');
        statusEl.className = 'ad-dictation-status';
        statusEl.setAttribute('role', 'status');
        statusEl.setAttribute('style', 'display:inline-block;margin-left:10px;color:var(--aurora-muted, #555555);');
        panel.appendChild(statusEl);

        previewEl = document.createElement('div');
        previewEl.className = 'ad-dictation-preview';
        previewEl.setAttribute('aria-label', t('dictationTranscript'));
        previewEl.setAttribute('style', 'margin-top:6px;color:var(--aurora-fg, #333333);white-space:pre-wrap;');
        previewEl.hidden = true;
        panel.appendChild(previewEl);

        ed.root.appendChild(panel);
        updatePanel();
        return true;
      }

      function close() {
        stop();
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
        statusEl = null;
        previewEl = null;
        startBtn = null;
        stopBtn = null;
        insertBtn = null;
        closeBtn = null;
        opener = null;
        return false;
      }

      function closeFromPanel() {
        var target = opener;
        opener = null;
        close();
        if (target && target.isConnected && target.focus) {
          try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
        }
      }

      ed.addCommand({
        name: 'dictate', group: 'insert', type: 'button', label: 'dictation', icon: 'microphone',
        active: function () { return !!panel; },
        run: function (editor, btn) { if (panel) close(); else { opener = btn || null; open(); } }
      });

      ed.on('destroy', close);

      return {
        open: open,
        close: close,
        start: start,
        stop: stop,
        supported: supported,
        state: function () { return stateName; },
        transcript: transcript,
        clearTranscript: clearTranscript,
        insert: insert
      };
    }
  });
})(window.AuroraDocs);
