/* Plugin: text to speech. Reads the selection, or the whole document, aloud with the browser's
 * speech engine. A small control panel opens under the editor; it is editor chrome and is never
 * saved into the document.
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
 *   rate()               the current speaking rate
 *   setRate(value)       changes the rate (0.5 to 2); returns the stored rate
 *   state()              'idle', 'speaking' or 'paused'
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      textToSpeech: 'Read aloud',
      ttsPanel: 'Read aloud controls',
      ttsPlay: 'Play',
      ttsPause: 'Pause',
      ttsResume: 'Resume',
      ttsStop: 'Stop',
      ttsRate: 'Speed',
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
      var pauseBtn = null;
      var rateSelect = null;
      var stateName = 'idle';
      var utterance = null;

      function synth() { return typeof window !== 'undefined' ? window.speechSynthesis : null; }

      function supported() {
        var engine = synth();
        return !!(engine && typeof engine.speak === 'function'
          && typeof window.SpeechSynthesisUtterance !== 'undefined');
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

      function close() {
        stop();
        if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
        panel = null;
        statusEl = null;
        pauseBtn = null;
        rateSelect = null;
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
        panel.appendChild(row);

        statusEl = document.createElement('span');
        statusEl.className = 'ad-tts-status';
        statusEl.setAttribute('role', 'status');
        statusEl.setAttribute('style', 'display:inline-block;margin-left:10px;color:#555555;');
        panel.appendChild(statusEl);
        ed.root.appendChild(panel);
        setState('idle');
        return true;
      }

      function readText() {
        var sel = window.getSelection && window.getSelection();
        if (sel && !sel.isCollapsed && ed.editable.contains(sel.anchorNode)) {
          var picked = String(sel.toString() || '').trim();
          if (picked) return picked;
        }
        return AuroraDocs.dialog.clean(ed.getText());
      }

      function voices() {
        var engine = synth();
        var list = engine && typeof engine.getVoices === 'function' ? engine.getVoices() : [];
        var out = [];
        for (var i = 0; i < (list ? list.length : 0); i++) {
          out.push({ name: list[i].name, lang: list[i].lang });
        }
        return out;
      }

      function speak(text) {
        if (!supported()) {
          ed.notify(t('ttsUnsupported'), 'error');
          return false;
        }
        var value = text != null ? String(text).trim() : readText();
        if (!value) {
          ed.notify(t('ttsEmpty'), 'error');
          return false;
        }
        var engine = synth();
        engine.cancel();
        var lang = String(ed.options.lang || 'en').toLowerCase();
        var tag = lang.indexOf('de') === 0 ? 'de-DE' : lang.indexOf('en') === 0 ? 'en-US' : lang;
        utterance = new window.SpeechSynthesisUtterance(value);
        utterance.rate = speed;
        utterance.lang = tag;
        var all = typeof engine.getVoices === 'function' ? engine.getVoices() : [];
        for (var i = 0; i < (all ? all.length : 0); i++) {
          if (String(all[i].lang || '').toLowerCase().indexOf(lang.toLowerCase()) === 0) {
            utterance.voice = all[i];
            break;
          }
        }
        var mine = utterance;
        utterance.onstart = function () { if (utterance === mine) setState('speaking'); };
        utterance.onend = function () { if (utterance === mine) { utterance = null; setState('idle'); } };
        utterance.onerror = function () { if (utterance === mine) { utterance = null; setState('idle'); } };
        setState('speaking');
        engine.speak(utterance);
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
        var engine = synth();
        utterance = null;
        if (engine && typeof engine.cancel === 'function') engine.cancel();
        setState('idle');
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
        rate: function () { return speed; },
        setRate: setRate,
        state: function () { return stateName; }
      };
    }
  });
})(window.AuroraDocs);
