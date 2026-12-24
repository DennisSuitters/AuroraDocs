/* Plugin: audio note. Records a short voice note with the browser microphone and inserts it at the
 * caret as a saved figure with a player, an optional caption and an optional transcript. The
 * recording is stored as a data URL so the saved HTML has no server beside it. Recordings and data
 * URLs larger than about 1.5 MB are refused. A live capture that reaches the size limit stops
 * automatically and stays ready to insert. An existing note can be edited: record a replacement or
 * use a new audio address or file in the edit dialog.
 *
 * Dialog: Record/Stop, Clear, a small player preview, Caption and Transcript fields, and an audio
 * address or file upload field for a note that lives on a server or as a file. A live timer shows
 * the recording length and warns near the size limit. Insert is enabled once a recording, address
 * or file is ready. The dialog is editor chrome and is never saved.
 *
 * Saved markup:
 *   <figure class="ad-audio-note">
 *     <audio controls src="data:audio/webm;base64,..."></audio>
 *     <figcaption>Optional caption</figcaption>
 *     <div class="ad-audio-transcript">Optional transcript</div>
 *   </figure>
 *
 * Options (pluginOptions['audio-note']):
 *   documentLimitBytes       warning threshold for the whole document HTML (default 3 MB)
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
 *   edit(target?)             opens an existing .ad-audio-note for editing; returns true or false
 *   insert(dataUrl?, opts?)   inserts a figure at the caret; opts: { caption, transcript };
 *                             returns the figure or null
 *   documentSize()            approximate document size: { bytes, audioBytes, limit, over }
 */
(function (AuroraDocs) {
  'use strict';

  var MAX_DATA_URL = 1536 * 1024;
  var MAX_CAPTION = 200;
  var MAX_TRANSCRIPT = 5000;
  var LIMIT_BYTES = Math.floor((MAX_DATA_URL - 128) * 3 / 4);
  var NEAR_LIMIT_BYTES = Math.floor(LIMIT_BYTES * 0.8);
  var DEFAULT_DOCUMENT_LIMIT = 3 * 1024 * 1024;

  var strings = {
    en: {
      audioNote: 'Audio note',
      audioTitle: 'Insert audio note',
      audioEditTitle: 'Edit audio note',
      audioHint: 'Record a short voice note with your microphone, or use an audio address or file below. A recording is saved as a data URL in the document.',
      audioEditHint: 'Record a replacement, or change the audio address, file, caption or transcript, then save the audio note.',
      audioSource: 'Audio address (optional)',
      audioSourceHint: 'Paste an audio address, or choose an audio file below. A chosen file replaces the address.',
      audioFile: 'Choose an audio file',
      audioFileReady: 'Audio file ready. Add a caption or insert it.',
      audioRecord: 'Record',
      audioStop: 'Stop',
      audioClear: 'Clear',
      audioInsert: 'Insert audio note',
      audioUpdate: 'Save audio note',
      audioUpdated: 'Audio note updated.',
      audioNotFound: 'There is no audio note here to edit.',
      audioNearLimit: 'The recording is near the size limit. Stop soon.',
      audioLimitReached: 'The size limit was reached. Recording stopped and is ready to insert.',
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
      audioInvalid: 'That audio address is not allowed.',
      audioSizeLine: 'Audio in this document: {size} of {limit}.',
      audioSizeNear: 'Audio in this document: {size}, near the {limit} warning limit.',
      audioSizeOver: 'Audio in this document: {size}, over the {limit} warning limit. Use an audio address or a shorter recording.',
      audioDocumentLarge: 'Audio note saved, but this document is about {size} and is over the {limit} size warning limit. Large data URLs can make autosave or browser storage fail.'
    },
    de: {
      audioNote: 'Audionotiz',
      audioTitle: 'Audionotiz einfügen',
      audioEditTitle: 'Audionotiz bearbeiten',
      audioHint: 'Nimm eine kurze Sprachnotiz mit dem Mikrofon auf oder verwende unten eine Audio-Adresse oder Datei. Eine Aufnahme wird als Daten-URL im Dokument gespeichert.',
      audioEditHint: 'Neue Aufnahme erstellen oder Audio-Adresse, Datei, Beschriftung oder Transkript ändern und die Audionotiz speichern.',
      audioSource: 'Audio-Adresse (optional)',
      audioSourceHint: 'Audio-Adresse einfügen oder unten eine Audiodatei wählen. Eine gewählte Datei ersetzt die Adresse.',
      audioFile: 'Audiodatei wählen',
      audioFileReady: 'Audiodatei fertig. Beschrifte sie oder füge sie ein.',
      audioRecord: 'Aufnehmen',
      audioStop: 'Stopp',
      audioClear: 'Leeren',
      audioInsert: 'Audionotiz einfügen',
      audioUpdate: 'Audionotiz speichern',
      audioUpdated: 'Audionotiz aktualisiert.',
      audioNotFound: 'Hier gibt es keine Audionotiz zum Bearbeiten.',
      audioNearLimit: 'Die Aufnahme nähert sich der Größenbegrenzung. Bald stoppen.',
      audioLimitReached: 'Die Größenbegrenzung wurde erreicht. Die Aufnahme wurde gestoppt und ist bereit zum Einfügen.',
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
      audioInvalid: 'Diese Audio-Adresse ist nicht erlaubt.',
      audioSizeLine: 'Audio in diesem Dokument: {size} von {limit}.',
      audioSizeNear: 'Audio in diesem Dokument: {size}, nahe der Warnschwelle von {limit}.',
      audioSizeOver: 'Audio in diesem Dokument: {size}, über der Warnschwelle von {limit}. Verwenden Sie eine Audio-Adresse oder eine kürzere Aufnahme.',
      audioDocumentLarge: 'Audionotiz gespeichert, aber dieses Dokument ist etwa {size} groß und überschreitet die Größenschwelle von {limit}. Große Daten-URLs können automatisches Speichern oder Browserspeicher scheitern lassen.'
    }
  };

  function byteLength(text) {
    var value = String(text == null ? '' : text);
    return typeof TextEncoder === 'function' ? new TextEncoder().encode(value).length : value.length;
  }

  function formatBytes(bytes) {
    var n = Math.max(0, Number(bytes) || 0);
    if (n >= 1024 * 1024) return (Math.round(n / (1024 * 1024) * 10) / 10) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function audioDataBytes(src) {
    return /^data:audio\//i.test(String(src || '')) ? byteLength(src) : 0;
  }

  function readDocumentLimit(options) {
    var opts = options && typeof options === 'object' ? options : {};
    var value = Number(opts.documentLimitBytes);
    if (!isFinite(value) || value <= 0) return DEFAULT_DOCUMENT_LIMIT;
    return Math.floor(value);
  }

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

    init: function (ed, options) {
      var t = function (key, vars) { return ed.t(key, vars); };
      var kit = AuroraDocs.dialog;
      var documentLimitBytes = readDocumentLimit(options);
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
      var sourceEl = null;
      var fileEl = null;
      var timerId = null;
      var recordStart = 0;
      var capturedBytes = 0;
      var lastReadyKey = 'audioReady';
      var limitReached = false;
      var sizeEl = null;
      var editingOldFigure = null;

      function formatTime(ms) {
        var total = Math.max(0, Math.floor(ms / 1000));
        var minutes = Math.floor(total / 60);
        var seconds = total % 60;
        return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
      }

      function stopTimer() {
        if (timerId !== null) {
          clearInterval(timerId);
          timerId = null;
        }
      }

      function startTimer() {
        stopTimer();
        recordStart = Date.now();
        timerId = setInterval(updateUI, 1000);
      }

      function currentSource() {
        return (sourceEl ? String(sourceEl.value || '').trim() : '') || recordedDataUrl || '';
      }

      function findNote(node) {
        return kit.at(ed.editable, '.ad-audio-note', node);
      }

      function noteAtCaret() {
        return kit.atCaret(ed, '.ad-audio-note');
      }

      function readFigure(figure) {
        var audio = figure.querySelector('audio');
        var cap = figure.querySelector('figcaption');
        var tr = figure.querySelector('.ad-audio-transcript');
        return {
          src: audio ? String(audio.getAttribute('src') || '').trim() : '',
          caption: cap ? clean(cap.textContent, MAX_CAPTION) : '',
          transcript: tr ? String(tr.textContent || '').trim() : ''
        };
      }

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
        stopTimer();
        recordStart = 0;
        capturedBytes = 0;
        stopStream(mediaStream);
        mediaStream = null;
        chunks = [];
        stopping = false;
        limitReached = false;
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

      function documentSize() {
        var html = ed.editable ? String(ed.editable.innerHTML || '') : '';
        var audioBytes = 0;
        if (ed.editable) {
          Array.prototype.forEach.call(ed.editable.querySelectorAll('audio'), function (audio) {
            audioBytes += audioDataBytes(audio.getAttribute('src') || '');
          });
        }
        var bytes = byteLength(html);
        return { bytes: bytes, audioBytes: audioBytes, limit: documentLimitBytes, over: bytes > documentLimitBytes };
      }

      function estimateDocumentSize(src) {
        var info = documentSize();
        var oldSrc = editingOldFigure ? readFigure(editingOldFigure).src : '';
        var audioBytes = Math.max(0, info.audioBytes - audioDataBytes(oldSrc)) + audioDataBytes(src);
        var bytes = Math.max(0, info.bytes - info.audioBytes) + audioBytes;
        return { bytes: bytes, audioBytes: audioBytes, limit: info.limit, over: bytes > info.limit };
      }

      function updateDocumentSize(src) {
        if (!sizeEl) return;
        var estimate = estimateDocumentSize(src);
        if (!estimate.audioBytes) {
          sizeEl.hidden = true;
          sizeEl.textContent = '';
          sizeEl.removeAttribute('data-state');
          return;
        }
        var near = !estimate.over && estimate.bytes >= estimate.limit * 0.8;
        var vars = { size: formatBytes(estimate.bytes), limit: formatBytes(estimate.limit) };
        sizeEl.hidden = false;
        sizeEl.setAttribute('data-state', estimate.over ? 'over' : near ? 'near' : 'ok');
        sizeEl.textContent = t(estimate.over ? 'audioSizeOver' : near ? 'audioSizeNear' : 'audioSizeLine', vars);
      }

      function updateUI() {
        var recording = stateName === 'recording';
        var src = currentSource();
        if (recordBtn) {
          recordBtn.textContent = recording ? t('audioStop') : t('audioRecord');
          recordBtn.disabled = !supported() || stopping;
        }
        if (sourceEl) sourceEl.disabled = recording || stopping;
        if (fileEl) fileEl.disabled = recording || stopping;
        if (statusEl) {
          if (recording) {
            var elapsed = recordStart ? Date.now() - recordStart : 0;
            var line = t('audioRecording') + ' ' + formatTime(elapsed);
            if (capturedBytes > 0 && capturedBytes >= NEAR_LIMIT_BYTES) line += ' ' + t('audioNearLimit');
            statusEl.textContent = line;
          } else {
            var key = stateName === 'ready' ? lastReadyKey
              : stateName === 'error' ? lastError : 'audioIdle';
            if (stateName === 'idle' && !supported()) key = 'audioUnsupported';
            statusEl.textContent = key ? t(key) : '';
          }
        }
        if (insertBtn) insertBtn.disabled = !src;
        if (clearBtn) clearBtn.disabled = !src && !recording;
        if (previewEl) {
          if (src) {
            if (previewEl.getAttribute('src') !== src) previewEl.setAttribute('src', src);
            previewEl.hidden = false;
          } else {
            previewEl.removeAttribute('src');
            previewEl.hidden = true;
          }
        }
        updateDocumentSize(src);
      }

      function setState(name, errorKey) {
        stateName = name;
        if (errorKey) lastError = errorKey;
        if (name !== 'error') lastError = 'audioFailed';
        if (name !== 'recording') stopTimer();
        updateUI();
      }

      function finishRecording() {
        stopTimer();
        recordStart = 0;
        capturedBytes = 0;
        var limitWasHit = limitReached;
        limitReached = false;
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
          lastReadyKey = limitWasHit ? 'audioLimitReached' : 'audioReady';
          setState('ready');
          if (resolve) resolve({ dataUrl: dataUrl, bytes: blob.size });
        }, function () {
          clearStored();
          setState('error', 'audioFailed');
          ed.notify(t('audioFailed'), 'error');
          if (resolve) resolve(null);
        });
      }

      /** Stops capture when the size limit is reached and keeps the accepted data ready. */
      function stopAtLimit() {
        limitReached = true;
        lastReadyKey = 'audioLimitReached';
        if (stopping) {
          updateUI();
          return;
        }
        stopping = true;
        updateUI();
        var rec = recorder;
        if (!rec) {
          finishRecording();
          return;
        }
        try {
          if (rec.state !== 'inactive' && typeof rec.stop === 'function') rec.stop();
          else finishRecording();
        } catch (e) {
          finishRecording();
        }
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
          capturedBytes = 0;
          limitReached = false;
          if (sourceEl) sourceEl.value = '';
          if (fileEl) fileEl.value = '';
          stopPromise = new Promise(function (resolve) { stopResolve = resolve; });
          recorder.ondataavailable = function (event) {
            if (limitReached || !event || !event.data) return;
            var data = event.data;
            var size = data.size;
            if (typeof size !== 'number') {
              if (size > 0) {
                chunks.push(data);
                updateUI();
              }
              return;
            }
            if (size <= 0) return;
            var room = LIMIT_BYTES - capturedBytes;
            if (size <= room) {
              chunks.push(data);
              capturedBytes += size;
            } else if (room > 0 && typeof data.slice === 'function') {
              chunks.push(data.slice(0, room));
              capturedBytes += room;
            }
            updateUI();
            if (capturedBytes >= LIMIT_BYTES || size > room) stopAtLimit();
          };
          recorder.onstop = finishRecording;
          recorder.onerror = function () {
            dropCapture();
            clearStored();
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
          };
          try {
            recorder.start(1000);
          } catch (e) {
            dropCapture();
            clearStored();
            setState('error', 'audioFailed');
            ed.notify(t('audioFailed'), 'error');
            return false;
          }
          startTimer();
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
        if (sourceEl) sourceEl.value = '';
        if (fileEl) fileEl.value = '';
        lastReadyKey = 'audioReady';
        setState('idle');
        return true;
      }

      function figureValue(src, options) {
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
        return figure;
      }

      function warnIfDocumentLarge(figure) {
        var audio = figure && figure.querySelector('audio');
        if (!audio || !/^data:audio\//i.test(audio.getAttribute('src') || '')) return;
        var info = documentSize();
        if (!info.over) return;
        ed.notify(t('audioDocumentLarge', {
          size: formatBytes(info.bytes),
          limit: formatBytes(info.limit)
        }), 'error', 6000);
      }

      function place(figure, oldFigure) {
        if (oldFigure && findNote(oldFigure) === oldFigure && ed.editable.contains(oldFigure)) {
          if (ed._pushHistory) ed._pushHistory();
          oldFigure.parentNode.replaceChild(figure, oldFigure);
          ed.afterEdit();
          ed.notify(t('audioUpdated'), 'ok', 1500);
          warnIfDocumentLarge(figure);
          return figure;
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(figure);
        ed.notify(t('audioAdded'), 'ok', 1500);
        warnIfDocumentLarge(figure);
        return figure;
      }

      function insert(dataUrl, opts) {
        var options = opts && typeof opts === 'object' ? opts : {};
        var src = dataUrl == null ? recordedDataUrl : String(dataUrl);
        var figure = figureValue(src, options);
        return figure ? place(figure, null) : null;
      }

      function edit(target) {
        var figure = target ? findNote(target) : noteAtCaret();
        if (!figure) {
          ed.notify(t('audioNotFound'), 'error');
          return false;
        }
        return openModalFor(figure);
      }

      function reset() {
        runSeq++;
        dropCapture();
        clearStored();
        lastError = 'audioFailed';
        stateName = 'idle';
        lastReadyKey = 'audioReady';
        editingOldFigure = null;
        if (sourceEl) sourceEl.value = '';
        if (fileEl) fileEl.value = '';
        recordBtn = null;
        statusEl = null;
        sizeEl = null;
        insertBtn = null;
        clearBtn = null;
        previewEl = null;
        captionEl = null;
        transcriptEl = null;
        sourceEl = null;
        fileEl = null;
      }

      function onModalClose() {
        modalOpen = false;
        openApi = null;
        reset();
      }

      function openModalFor(figure) {
        if (modalOpen) return true;
        var api = ed.openModal('audio-note', figure
          ? { title: 'audioEditTitle', onClose: onModalClose, figure: figure }
          : { title: 'audioTitle', onClose: onModalClose });
        if (!api) return false;
        modalOpen = true;
        openApi = api;
        updateUI();
        return true;
      }

      function open() {
        return openModalFor(null);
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

      ed.registerModal('audio-note', function (dlg, opts) {
        var oldFigure = opts && opts.figure ? findNote(opts.figure) : null;
        editingOldFigure = oldFigure;
        var initial = oldFigure ? readFigure(oldFigure) : null;
        lastReadyKey = initial ? '' : 'audioReady';
        stateName = initial ? 'ready' : 'idle';
        dlg.body.appendChild(kit.hint(t(initial ? 'audioEditHint' : 'audioHint')));
        statusEl = document.createElement('p');
        statusEl.className = 'aurora-field-hint ad-audio-status';
        statusEl.setAttribute('role', 'status');
        dlg.body.appendChild(statusEl);

        sizeEl = document.createElement('p');
        sizeEl.className = 'aurora-field-hint ad-audio-size';
        sizeEl.setAttribute('aria-live', 'polite');
        sizeEl.hidden = true;
        dlg.body.appendChild(sizeEl);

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

        captionEl = kit.input('text', initial ? initial.caption : '', { 'aria-label': t('audioCaption') });
        dlg.body.appendChild(kit.field(t('audioCaption'), captionEl));

        transcriptEl = document.createElement('textarea');
        transcriptEl.rows = 3;
        transcriptEl.setAttribute('aria-label', t('audioTranscript'));
        if (initial) transcriptEl.value = initial.transcript;
        dlg.body.appendChild(kit.field(t('audioTranscript'), transcriptEl));

        sourceEl = kit.input('text', initial ? initial.src : '', { 'aria-label': t('audioSource'), placeholder: 'https://…' });
        dlg.body.appendChild(kit.field(t('audioSource'), sourceEl));
        dlg.body.appendChild(kit.hint(t('audioSourceHint')));
        sourceEl.addEventListener('input', function () { updateUI(); });

        fileEl = document.createElement('input');
        fileEl.type = 'file';
        fileEl.accept = 'audio/*';
        fileEl.setAttribute('aria-label', t('audioFile'));
        dlg.body.appendChild(kit.field(t('audioFile'), fileEl));
        fileEl.addEventListener('change', function () {
          var chosen = fileEl.files && fileEl.files[0];
          if (!chosen || stateName === 'recording') return;
          if (typeof chosen.size === 'number' && chosen.size > LIMIT_BYTES) {
            ed.notify(t('audioTooLong'), 'error');
            fileEl.value = '';
            return;
          }
          readBlob(chosen).then(function (dataUrl) {
            if (!dataUrl || dataUrl.length > MAX_DATA_URL) {
              ed.notify(t('audioTooLong'), 'error');
              fileEl.value = '';
              return;
            }
            recordedDataUrl = dataUrl;
            recordedBytes = typeof chosen.size === 'number' ? chosen.size : 0;
            if (sourceEl) sourceEl.value = '';
            lastReadyKey = 'audioFileReady';
            setState('ready');
          }, function () {
            ed.notify(t('audioFailed'), 'error');
            fileEl.value = '';
          });
        });

        insertBtn = kit.foot(dlg, initial ? t('audioUpdate') : t('audioInsert'), function () {
          var src = currentSource();
          if (!src) {
            ed.notify(t('audioEmpty'), 'error');
            return;
          }
          var options = { caption: captionEl.value, transcript: transcriptEl.value };
          if (initial) {
            var figure = figureValue(src, options);
            if (!figure) return;
            dlg.close();
            place(figure, oldFigure);
          } else {
            var added = insert(src, options);
            if (added) dlg.close();
          }
        });
        updateUI();
      });

      ed.addCommand({
        name: 'audioNote', group: 'insert', type: 'button', label: 'audioNote', icon: 'audio-note',
        run: function () {
          var figure = noteAtCaret();
          if (figure) edit(figure);
          else open();
        }
      });

      kit.dblclick(ed, '.ad-audio-note', edit);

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
        edit: edit,
        insert: insert,
        documentSize: documentSize
      };
    }
  });
})(window.AuroraDocs);
