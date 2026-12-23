/* Plugin: audio note. Records a short voice note with the browser microphone and inserts it at the
 * caret as a saved figure with a player, an optional caption and an optional transcript. The
 * recording is stored as a data URL so the saved HTML has no server beside it. Recordings and data
 * URLs larger than about 1.5 MB are refused.
 *
 * Dialog: Record/Stop, Clear, a small player preview, Caption and Transcript fields. Insert is
 * enabled once a recording is ready. The dialog is editor chrome and is never saved.
 *
 * Saved markup:
 *   <figure class="ad-audio-note">
 *     <audio controls src="data:audio/webm;base64,..."></audio>
 *     <figcaption>Optional caption</figcaption>
 *     <div class="ad-audio-transcript">Optional transcript</div>
 *   </figure>
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('audio-note')):
 *   supported()               true when getUserMedia and MediaRecorder exist
 *   start()                   asks for the microphone and starts recording; Promise<boolean>
 *   stop()                    stops recording; Promise<{ dataUrl, bytes } | null>
 *   state()                   'idle' | 'recording' | 'ready' | 'error'
 *   recorded()                the ready data URL, or null
 *   clear()                   drops the recording and cancels an active one
 *   open()                    opens the record dialog
 *   close()                   closes the dialog, cancels capture and drops the recording
 *   insert(dataUrl?, opts?)   inserts a figure at the caret; opts: { caption, transcript };
 *                             returns the figure or null
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_DATA_URL = 1536 * 1024;
  var MAX_CAPTION = 200;
  var MAX_TRANSCRIPT = 5000;

  var strings = {
    en: {
      audioNote: 'Audio note',
      audioTitle: 'Insert audio note',
      audioHint: 'Record a short voice note with your microphone. The recording is saved as a data URL in the document.',
      audioRecord: 'Record',
      audioStop: 'Stop',
      audioClear: 'Clear',
      audioInsert: 'Insert audio note',
      audioCaption: 'Caption (optional)',
      audioTranscript: 'Transcript (optional)',
      audioIdle: 'Ready to record.',
      audioRecording: 'Recording...',
      audioReady: 'Recording ready. Add a caption or insert it.',
      audioUnsupported: 'This browser cannot record audio.',
      audioFailed: 'The microphone could not be opened.',
      audioTooLong: 'The recording is too large to insert.',
      audioEmpty: 'Record a voice note first.',
      audioAdded: 'Audio note inserted.',
      audioInvalid: 'That audio address is not allowed.'
    },
    de: {
      audioNote: 'Audionotiz',
      audioTitle: 'Audionotiz einfügen',
      audioHint: 'Nimm eine kurze Sprachnotiz mit dem Mikrofon auf. Die Aufnahme wird als Daten-URL im Dokument gespeichert.',
      audioRecord: 'Aufnehmen',
      audioStop: 'Stopp',
      audioClear: 'Leeren',
      audioInsert: 'Audionotiz einfügen',
      audioCaption: 'Beschriftung (optional)',
      audioTranscript: 'Transkript (optional)',
      audioIdle: 'Bereit zur Aufnahme.',
      audioRecording: 'Aufnahme läuft...',
      audioReady: 'Aufnahme fertig. Beschrifte sie oder füge sie ein.',
      audioUnsupported: 'Dieser Browser kann kein Audio aufnehmen.',
      audioFailed: 'Das Mikrofon konnte nicht geöffnet werden.',
      audioTooLong: 'Die Aufnahme ist zu groß zum Einfügen.',
      audioEmpty: 'Bitte zuerst eine Sprachnotiz aufnehmen.',
      audioAdded: 'Audionotiz eingefügt.',
      audioInvalid: 'Diese Audio-Adresse ist nicht erlaubt.'
    }
  };

  function clean(value, limit) {
    var out = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return limit ? out.slice(0, limit) : out;
  }

  function transcriptText(value) {
    return String(value == null ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, MAX_TRANSCRIPT);
  }

  /** Only a data:audio URL, an http(s) URL or a relative path is allowed. */
  function allowedSrc(src) {
    if (!src || typeof src !== 'string') return false;
    if (/[\u0000-\u001f\u007f"'<>\\]/.test(src)) return false;
    if (/^\/\//.test(src)) return false;
    if (/^data:audio\/[a-z0-9.+-]+(?:;[a-z0-9=.+-]+)*,/i.test(src)) return true;
    if (/^https?:\/\//i.test(src)) return true;
    if (/^\.{0,2}\//.test(src)) return true;
    return /^[^:]+$/.test(src);
  }

  function readBlob(blob) {
    return new Promise(function (resolve, reject) {
      if (typeof FileReader !== 'function') {
        reject(new Error('FileReader is not available'));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('The recording could not be read')); };
      reader.readAsDataURL(blob);
    });
  }

  AuroraDocs.registerPlugin({
    name: 'audio-note',
    displayName: 'Audio note',
    strings: strings,

    init: function (ed) {
      var t = function (key) { return ed.t(key); };
      var kit = AuroraDocs.dialog;
      var stateName = 'idle';
      var lastError = 'audioFailed';
      var recordedDataUrl = null;
      var recordedBytes = 0;
      var mediaStream = null;
      var recorder = null;
      var chunks = [];
      var stopping = false;
      var stopResolve = null;
      var stopPromise = null;
      var runSeq = 0;
      var destroyed = false;
      var modalOpen = false;
      var openApi = null;
      var recordBtn = null;
      var statusEl = null;
      var insertBtn = null;
      var clearBtn = null;
      var previewEl = null;
      var captionEl = null;
      var transcriptEl = null;

      function supported() {
        return !!(typeof navigator !== 'undefined' && navigator.mediaDevices
          && typeof navigator.mediaDevices.getUserMedia === 'function'
          && typeof window !== 'undefined' && typeof window.MediaRecorder === 'function');
      }

      function stopStream(stream) {
        var list = stream && typeof stream.getTracks === 'function' ? stream.getTracks() || [] : [];
        for (var i = 0; i < list.length; i++) {
          try { if (typeof list[i].stop === 'function') list[i].stop(); } catch (e) { /* a track can be gone */ }
        }
      }

      /** Stops an active recorder without keeping its data, and stops the microphone tracks. */
      function dropCapture() {
        var rec = recorder;
        recorder = null;
        if (rec) {
          rec.ondataavailable = null;
          rec.onstop = null;
          rec.onerror = null;
          try {
            if (rec.state !== 'inactive' && typeof rec.stop === 'function') rec.stop();
          } catch (e) { /* already stopped */ }
        }
        stopStream(mediaStream);
        mediaStream = null;
        chunks = [];
        stopping = false;
        if (stopResolve) {
          var resolve = stopResolve;
          stopResolve = null;
          stopPromise = null;
          resolve(null);
        }
      }

      function clearStored() {
        recordedDataUrl = null;
        recordedBytes = 0;
      }

      function updateUI() {
        var recording = stateName === 'recording';
        if (recordBtn) {
          recordBtn.textContent = recording ? t('audioStop') : t('audioRecord');
          recordBtn.disabled = !supported() || stopping;
        }
        if (statusEl) {
          var key = stateName === 'recording' ? 'audioRecording'
            : stateName === 'ready' ? 'audioReady'
              : stateName === 'error' ? lastError : 'audioIdle';
          if (stateName === 'idle' && !supported()) key = 'audioUnsupported';
          statusEl.textContent = t(key);
        }
        if (insertBtn) insertBtn.disabled = !recordedDataUrl;
        if (clearBtn) clearBtn.disabled = !recordedDataUrl && !recording;
        if (previewEl) {
          if (recordedDataUrl) {
            if (previewEl.getAttribute('src') !== recordedDataUrl) previewEl.setAttribute('src', recordedDataUrl);
            previewEl.hidden = false;
          } else {
            previewEl.removeAttribute('src');
            previewEl.hidden = true;
          }
        }
      }

      function setState(name, errorKey) {
        stateName = name;
        if (errorKey) lastError = errorKey;
        if (name !== 'error') lastError = 'audioFailed';
        updateUI();
      }

      function finishRecording() {
        var mime = (recorder && recorder.mimeType) || (chunks[0] && chunks[0].type) || 'audio/webm';
        var list = chunks;
        chunks = [];
        stopStream(mediaStream);
        mediaStream = null;
        recorder = null;
        stopping = false;
        var resolve = stopResolve;
        stopResolve = null;
        stopPromise = null;
        var blob = null;
        try { blob = new Blob(list, { type: mime }); } catch (e) { blob = null; }
        if (!blob || !blob.size) {
          clearStored();
          setState('error', 'audioFailed');
          ed.notify(t('audioFailed'), 'error');
          if (resolve) resolve(null);
          return;
        }
        readBlob(blob).then(function (dataUrl) {
          if (destroyed) {
            if (resolve) resolve(null);
            return;
          }
          if (!dataUrl || dataUrl.length > MAX_DATA_URL) {
            clearStored();
            setState('error', 'audioTooLong');
            ed.notify(t('audioTooLong'), 'error');
            if (resolve) resolve(null);
            return;
          }
          recordedDataUrl = dataUrl;
          recordedBytes = blob.size;
          setState('ready');
          if (resolve) resolve({ dataUrl: dataUrl, bytes: blob.size });
        }, function () {
          clearStored();
          setState('error', 'audioFailed');
          ed.notify(t('audioFailed'), 'error');
          if (resolve) resolve(null);
        });
      }

      function start() {
        if (stateName === 'recording' && recorder) return Promise.resolve(true);
        if (!supported()) {
          setState('error', 'audioUnsupported');
          ed.notify(t('audioUnsupported'), 'error');
          return Promise.resolve(false);
        }
        dropCapture();
        clearStored();
        runSeq++;
        var myRun = runSeq;
        return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          if (destroyed || myRun !== runSeq) {
            stopStream(stream);
            return false;
          }
          mediaStream = stream;
          try {
            recorder = new window.MediaRecorder(stream);
          } catch (e) {
            recorder = null;
            stopStream(mediaStream);
            mediaStream = null;
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
            return false;
          }
          chunks = [];
          stopPromise = new Promise(function (resolve) { stopResolve = resolve; });
          recorder.ondataavailable = function (event) {
            if (event && event.data && (typeof event.data.size !== 'number' || event.data.size > 0)) chunks.push(event.data);
          };
          recorder.onstop = finishRecording;
          recorder.onerror = function () {
            dropCapture();
            clearStored();
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
          };
          try {
            recorder.start();
          } catch (e) {
            dropCapture();
            clearStored();
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
            return false;
          }
          setState('recording');
          return true;
        }, function () {
          if (destroyed || myRun !== runSeq) return false;
          setState('error', 'audioFailed');
          ed.notify(t('audioFailed'), 'error');
          return false;
        });
      }

      function stop() {
        if (stateName === 'recording' && recorder) {
          if (stopping) return stopPromise || Promise.resolve(null);
          stopping = true;
          updateUI();
          var pending = stopPromise;
          var rec = recorder;
          try {
            rec.stop();
          } catch (e) {
            dropCapture();
            clearStored();
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
            return Promise.resolve(null);
          }
          return pending || Promise.resolve(null);
        }
        if (recordedDataUrl) return Promise.resolve({ dataUrl: recordedDataUrl, bytes: recordedBytes });
        return Promise.resolve(null);
      }

      function clear() {
        runSeq++;
        dropCapture();
        clearStored();
        setState('idle');
        return true;
      }

      function insert(dataUrl, opts) {
        var options = opts && typeof opts === 'object' ? opts : {};
        var src = dataUrl == null ? recordedDataUrl : String(dataUrl);
        if (!src) {
          ed.notify(t('audioEmpty'), 'error');
          return null;
        }
        if (src.length > MAX_DATA_URL || !allowedSrc(src)) {
          ed.notify(t('audioInvalid'), 'error');
          return null;
        }
        var figure = document.createElement('figure');
        figure.className = 'ad-audio-note';
        var audio = document.createElement('audio');
        audio.setAttribute('controls', '');
        audio.setAttribute('src', src);
        figure.appendChild(audio);
        var caption = clean(options.caption, MAX_CAPTION);
        if (caption) {
          var fc = document.createElement('figcaption');
          fc.textContent = caption;
          figure.appendChild(fc);
        }
        var transcript = transcriptText(options.transcript);
        if (transcript) {
          var body = document.createElement('div');
          body.className = 'ad-audio-transcript';
          body.textContent = transcript;
          figure.appendChild(body);
        }
        ed._restoreRange();
        ed.insertNode(figure);
        ed.notify(t('audioAdded'), 'ok', 1500);
        return figure;
      }

      function reset() {
        runSeq++;
        dropCapture();
        clearStored();
        stopping = false;
        lastError = 'audioFailed';
        stateName = 'idle';
        recordBtn = null;
        statusEl = null;
        insertBtn = null;
        clearBtn = null;
        previewEl = null;
        captionEl = null;
        transcriptEl = null;
      }

      function onModalClose() {
        modalOpen = false;
        openApi = null;
        reset();
      }

      function open() {
        if (modalOpen) return true;
        var api = ed.openModal('audio-note', { title: 'audioTitle', onClose: onModalClose });
        if (!api) return false;
        modalOpen = true;
        openApi = api;
        updateUI();
        return true;
      }

      function close() {
        var api = openApi;
        openApi = null;
        modalOpen = false;
        reset();
        if (api && typeof api.close === 'function') {
          try { api.close(); } catch (e) { /* dialog can already be closed */ }
        }
        return true;
      }

      ed.registerModal('audio-note', function (dlg) {
        dlg.body.appendChild(kit.hint(t('audioHint')));
        statusEl = document.createElement('p');
        statusEl.className = 'aurora-field-hint ad-audio-status';
        statusEl.setAttribute('role', 'status');
        dlg.body.appendChild(statusEl);

        var row = document.createElement('div');
        row.className = 'aurora-field-row';
        recordBtn = kit.button('secondary', t('audioRecord'));
        recordBtn.addEventListener('click', function () {
          if (stateName === 'recording') stop();
          else start();
        });
        clearBtn = kit.button('secondary', t('audioClear'));
        clearBtn.addEventListener('click', function () { clear(); });
        row.appendChild(recordBtn);
        row.appendChild(clearBtn);
        dlg.body.appendChild(row);

        previewEl = document.createElement('audio');
        previewEl.className = 'ad-audio-preview';
        previewEl.setAttribute('controls', '');
        previewEl.setAttribute('style', 'display:block;width:100%;margin:6px 0;');
        dlg.body.appendChild(previewEl);

        captionEl = kit.input('text', '', { 'aria-label': t('audioCaption') });
        dlg.body.appendChild(kit.field(t('audioCaption'), captionEl));

        transcriptEl = document.createElement('textarea');
        transcriptEl.rows = 3;
        transcriptEl.setAttribute('aria-label', t('audioTranscript'));
        dlg.body.appendChild(kit.field(t('audioTranscript'), transcriptEl));

        insertBtn = kit.foot(dlg, t('audioInsert'), function () {
          if (!recordedDataUrl) {
            ed.notify(t('audioEmpty'), 'error');
            return;
          }
          var figure = insert(recordedDataUrl, { caption: captionEl.value, transcript: transcriptEl.value });
          if (figure) dlg.close();
        });
        updateUI();
      });

      ed.addCommand({
        name: 'audioNote', group: 'insert', type: 'button', label: 'audioNote', icon: 'audio',
        run: function () { open(); }
      });

      ed.on('destroy', function () {
        destroyed = true;
        modalOpen = false;
        openApi = null;
        reset();
      });

      return {
        supported: supported,
        start: start,
        stop: stop,
        state: function () { return stateName; },
        recorded: function () { return recordedDataUrl; },
        clear: clear,
        open: open,
        close: close,
        insert: insert
      };
    }
  });
})(window.AuroraDocs);
