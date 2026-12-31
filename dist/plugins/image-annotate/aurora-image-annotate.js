/* Plugin: image annotations. Adds numbered callouts on a picture. The callouts are baked into a
 * new PNG with a canvas, so saved pages, email and print keep the pins without CSS position
 * rules or sanitiser changes.
 *
 * Saved markup:
 *   <figure class="ad-annotate" style="margin:12px 0;">
 *     <img class="ad-annotate-img" src="data:image/png;base64,..." alt="..." width="640" height="360"
 *          style="display:block;max-width:100%;height:auto;">
 *     <figcaption style="margin-top:6px;font-size:13px;">
 *       <span class="ad-annotate-source" aria-hidden="true" style="display:none;">ORIGINAL_SRC</span>
 *       <span class="ad-annotate-geometry" aria-hidden="true" style="display:none;">x,y
 *       x,y</span>
 *       <span class="ad-annotate-caption">Optional caption</span>
 *       <ol class="ad-annotate-labels"><li>Label</li></ol>
 *     </figcaption>
 *   </figure>
 *
 * The hidden source and geometry spans keep the original image address and the label positions,
 * so the command or a double-click edits the figure in place. The picture is scaled down to at most
 * 800 pixels wide; labels are given as percentages, from 0 to 100. The dialog shows a preview of
 * the image with numbered pins: click the image to add a pin, drag a pin to move it, use the
 * arrow keys on a focused pin (Shift moves 5%) and Delete or Backspace to remove it, or edit the
 * x,y,text list directly. Each pin names its position, and a polite live region announces pins
 * that are added, moved or removed. Cross-origin http(s) images are loaded with
 * crossOrigin='anonymous', so their server must send CORS headers or the image cannot be used.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('image-annotate')):
 *   parseLabels(text)     lines of "x,y,text" as [{ x, y, text }]; invalid lines are skipped
 *   build(fields)         Promise<figure|null>; fields: { src, alt, labels, caption }
 *   insert(fields)        Promise<figure|null>; inserts at the caret in one undo step
 *   edit(target?)         opens an existing .ad-annotate for editing; returns true or false
 *   open(target?)         edits the annotated figure at the caret, or opens an insert dialog
 */
(function (AuroraDocs) {
  'use strict';

  var D = AuroraDocs.dialog;
  var MAX_LABELS = 20;
  var MAX_WIDTH = 800;

  var strings = {
    en: {
      imageAnnotate: 'Image annotations',
      annotateTitle: 'Annotate image',
      annotateEditTitle: 'Edit image annotations',
      annotateSrc: 'Image address',
      annotateSrcHint: 'Upload a local image, choose one with Files, or enter an image address, a relative path or a data URL. Remote images must allow CORS.',
      annotateAlt: 'Alternative text',
      annotateAltHint: 'Say what the picture shows for readers who cannot see it.',
      annotateLabels: 'Labels',
      annotateLabelsHint: 'One label per line as x,y,text with x and y from 0 to 100. For example: 50,40,Engine. Click the image to add a pin, drag a pin to move it, or focus a pin and use the arrow keys (Shift moves 5%). Press Delete to remove a pin.',
      annotateNewLabel: 'Label %1',
      annotatePinLabel: 'Label %1: %2',
      annotatePinPosition: 'at %1%, %2%',
      annotatePinMoved: 'Label %1: %2 moved to %3%, %4%.',
      annotatePinAdded: 'Label %1: %2 added at %3%, %4%.',
      annotatePinRemoved: 'Label %1: %2 removed.',
      annotateCaption: 'Caption (optional)',
      annotateInsert: 'Insert annotations',
      annotateUpdate: 'Save annotations',
      annotateInserted: 'Image annotations inserted',
      annotateUpdated: 'Image annotations updated',
      annotateNeedSrc: 'Enter an image address first.',
      annotateBadSrc: 'That image address cannot be used.',
      annotateNeedAlt: 'Enter alternative text for the image.',
      annotateNeedLabels: 'Add at least one label as x,y,text.',
      annotateBadImage: 'This image could not be loaded.',
      annotateLegend: 'Callout legend',
      annotateLegendLink: 'Callout %1: %2',
      annotateNotFound: 'There is no annotated image here to edit.'
    },
    de: {
      imageAnnotate: 'Bildbeschriftungen',
      annotateTitle: 'Bild beschriften',
      annotateEditTitle: 'Bildbeschriftungen bearbeiten',
      annotateSrc: 'Bildadresse',
      annotateSrcHint: 'Laden Sie ein lokales Bild hoch, wählen Sie eines über die Schaltfläche „Dateien“ oder geben Sie eine Bildadresse, einen relativen Pfad oder eine Daten-URL ein. Bilder von anderen Servern müssen CORS erlauben.',
      annotateAlt: 'Alternativtext',
      annotateAltHint: 'Beschreiben Sie, was das Bild zeigt, für Leser, die es nicht sehen können.',
      annotateLabels: 'Beschriftungen',
      annotateLabelsHint: 'Eine Beschriftung pro Zeile als x,y,Text mit x und y von 0 bis 100. Zum Beispiel: 50,40,Motor. Klicken Sie auf das Bild, um eine Beschriftung hinzuzufügen, ziehen Sie eine Beschriftung, oder wählen Sie eine Beschriftung und verwenden Sie die Pfeiltasten (Umschalt verschiebt um 5 %). Drücken Sie Entf, um eine Beschriftung zu entfernen.',
      annotateNewLabel: 'Beschriftung %1',
      annotatePinLabel: 'Beschriftung %1: %2',
      annotatePinPosition: 'bei %1 %, %2 %',
      annotatePinMoved: 'Beschriftung %1: %2 verschoben auf %3 %, %4 %.',
      annotatePinAdded: 'Beschriftung %1: %2 hinzugefügt bei %3 %, %4 %.',
      annotatePinRemoved: 'Beschriftung %1: %2 entfernt.',
      annotateCaption: 'Bildunterschrift (optional)',
      annotateInsert: 'Beschriftungen einfügen',
      annotateUpdate: 'Beschriftungen speichern',
      annotateInserted: 'Bildbeschriftungen eingefügt',
      annotateUpdated: 'Bildbeschriftungen aktualisiert',
      annotateNeedSrc: 'Bitte zuerst eine Bildadresse eingeben.',
      annotateBadSrc: 'Diese Bildadresse kann nicht verwendet werden.',
      annotateNeedAlt: 'Bitte Alternativtext für das Bild eingeben.',
      annotateNeedLabels: 'Bitte mindestens eine Beschriftung als x,y,Text eingeben.',
      annotateBadImage: 'Dieses Bild konnte nicht geladen werden.',
      annotateLegend: 'Legende der Beschriftungen',
      annotateLegendLink: 'Beschriftung %1: %2',
      annotateNotFound: 'Hier gibt es kein beschriftetes Bild zum Bearbeiten.'
    }
  };

  function allowedSrc(value) {
    if (!value || /[\u0000-\u001f]/.test(value)) return false;
    if (/^data:/i.test(value)) return /^data:image\/(png|jpe?g|gif|webp|bmp);/i.test(value);
    if (typeof AuroraDocs.isSafeUrl === 'function' && !AuroraDocs.isSafeUrl(value)) return false;
    if (/^https?:\/\//i.test(value)) return true;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return false;
    return true;
  }

  function validPoint(x, y) {
    return isFinite(x) && isFinite(y) && x >= 0 && x <= 100 && y >= 0 && y <= 100;
  }

  /** Parses label lines ("x,y,text") into points; blank and invalid lines are skipped. */
  function parseLabels(text) {
    var out = [];
    D.lines(text).forEach(function (raw) {
      if (out.length >= MAX_LABELS) return;
      var line = D.trim(raw);
      if (!line) return;
      var first = line.indexOf(',');
      var second = first < 0 ? -1 : line.indexOf(',', first + 1);
      if (first < 0 || second < 0) return;
      var xs = line.slice(0, first).trim();
      var ys = line.slice(first + 1, second).trim();
      var label = line.slice(second + 1).trim().slice(0, 200);
      if (!xs || !ys || !label) return;
      var x = Number(xs);
      var y = Number(ys);
      if (!validPoint(x, y)) return;
      out.push({ x: x, y: y, text: label });
    });
    return out;
  }

  function labelList(value) {
    if (typeof value === 'string') return parseLabels(value);
    if (!Array.isArray(value)) return [];
    var out = [];
    value.forEach(function (item) {
      if (out.length >= MAX_LABELS) return;
      if (typeof item === 'string') {
        parseLabels(item).forEach(function (entry) {
          if (out.length < MAX_LABELS) out.push(entry);
        });
        return;
      }
      if (!item || typeof item !== 'object') return;
      var x = Number(item.x);
      var y = Number(item.y);
      var text = D.trim(item.text).slice(0, 200);
      if (!validPoint(x, y) || !text) return;
      out.push({ x: x, y: y, text: text });
    });
    return out;
  }

  function needsCors(src) {
    if (!/^https?:\/\//i.test(src)) return false;
    try {
      return new URL(src, window.location.href).origin !== window.location.origin;
    } catch (e) {
      return false;
    }
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      var image = new Image();
      if (needsCors(src)) image.crossOrigin = 'anonymous';
      image.onload = function () { resolve(image); };
      image.onerror = function () { resolve(null); };
      try {
        image.src = src;
      } catch (e) {
        resolve(null);
      }
    });
  }

  function drawPin(ctx, label, number, width, height) {
    var radius = Math.max(10, Math.min(22, Math.round(Math.min(width, height) / 10)));
    var cx = Math.max(radius, Math.min(width - radius, (label.x / 100) * width));
    var cy = Math.max(radius, Math.min(height - radius, (label.y / 100) * height));
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#c92a2a';
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(radius / 5));
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 ' + Math.round(radius * 1.15) + 'px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), cx, cy);
  }

  function uniqueFigureId() {
    var n = 1;
    while (document.getElementById('ad-annotate-' + n)) n++;
    return 'ad-annotate-' + n;
  }

  function createFigure(src, alt, caption, labels, dataUrl, width, height, t) {
    var figure = document.createElement('figure');
    figure.className = 'ad-annotate';
    var figureId = uniqueFigureId();
    figure.id = figureId;
    figure.setAttribute('style', 'margin:12px 0;');
    var img = document.createElement('img');
    img.className = 'ad-annotate-img';
    img.id = figureId + '-img';
    img.setAttribute('src', dataUrl);
    img.setAttribute('alt', alt);
    img.setAttribute('width', String(width));
    img.setAttribute('height', String(height));
    img.setAttribute('style', 'display:block;max-width:100%;height:auto;');
    figure.appendChild(img);
    var figcap = document.createElement('figcaption');
    figcap.setAttribute('style', 'margin-top:6px;font-size:13px;');
    var source = document.createElement('span');
    source.className = 'ad-annotate-source';
    source.setAttribute('aria-hidden', 'true');
    source.setAttribute('style', 'display:none;');
    source.textContent = src;
    figcap.appendChild(source);
    var geometry = document.createElement('span');
    geometry.className = 'ad-annotate-geometry';
    geometry.setAttribute('aria-hidden', 'true');
    geometry.setAttribute('style', 'display:none;');
    geometry.textContent = labels.map(function (label) { return label.x + ',' + label.y; }).join('\n');
    figcap.appendChild(geometry);
    var described = [];
    var cap = document.createElement('span');
    cap.className = 'ad-annotate-caption';
    cap.textContent = caption;
    if (caption) {
      cap.id = figureId + '-caption';
      described.push(cap.id);
    }
    figcap.appendChild(cap);
    var list = document.createElement('ol');
    list.className = 'ad-annotate-labels';
    list.id = figureId + '-legend';
    list.setAttribute('aria-label', t('annotateLegend'));
    described.push(list.id);
    labels.forEach(function (label, i) {
      var li = document.createElement('li');
      var link = document.createElement('a');
      link.href = '#' + img.id;
      link.textContent = label.text;
      link.setAttribute('aria-label', t('annotateLegendLink')
        .replace('%1', String(i + 1)).replace('%2', label.text));
      li.appendChild(link);
      list.appendChild(li);
    });
    figcap.appendChild(list);
    img.setAttribute('aria-describedby', described.join(' '));
    figure.appendChild(figcap);
    return figure;
  }

  AuroraDocs.registerPlugin({
    name: 'image-annotate',
    displayName: 'Image annotations',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);

      function findFigure(node) {
        return D.at(ed.editable, '.ad-annotate', node);
      }

      function figureAtCaret() {
        return D.atCaret(ed, '.ad-annotate');
      }

      function imageAtCaret() {
        var img = D.atCaret(ed, 'img');
        return img && !img.closest('.ad-annotate') ? img : null;
      }

      function readFigure(figure) {
        var img = figure.querySelector('img');
        var srcEl = figure.querySelector('.ad-annotate-source');
        var geomEl = figure.querySelector('.ad-annotate-geometry');
        var capEl = figure.querySelector('.ad-annotate-caption');
        var lines = D.lines(geomEl ? geomEl.textContent : '');
        var labels = [];
        Array.prototype.forEach.call(figure.querySelectorAll('.ad-annotate-labels li'), function (li, i) {
          var text = D.trim(li.textContent);
          if (!text) return;
          var point = D.trim(lines[i] || '').split(',');
          var x = Number(point[0]);
          var y = Number(point[1]);
          if (!validPoint(x, y)) { x = 50; y = 50; }
          labels.push({ x: x, y: y, text: text.slice(0, 200) });
        });
        return {
          src: D.text(srcEl ? srcEl.textContent : (img ? img.getAttribute('src') : '')),
          alt: img ? D.text(img.getAttribute('alt')) : '',
          caption: capEl ? D.text(capEl.textContent) : '',
          labels: labels.slice(0, MAX_LABELS)
        };
      }

      function build(fields) {
        var data = fields && typeof fields === 'object' ? fields : {};
        var src = D.trim(data.src);
        if (!src) {
          ed.notify(t('annotateNeedSrc'), 'error');
          return Promise.resolve(null);
        }
        if (!allowedSrc(src)) {
          ed.notify(t('annotateBadSrc'), 'error');
          return Promise.resolve(null);
        }
        var alt = D.trim(data.alt).slice(0, 500);
        if (!alt) {
          ed.notify(t('annotateNeedAlt'), 'error');
          return Promise.resolve(null);
        }
        var labels = labelList(data.labels);
        if (!labels.length) {
          ed.notify(t('annotateNeedLabels'), 'error');
          return Promise.resolve(null);
        }
        var caption = D.trim(data.caption).slice(0, 300);
        return loadImage(src).then(function (image) {
          if (!image || !image.naturalWidth || !image.naturalHeight) {
            ed.notify(t('annotateBadImage'), 'error');
            return null;
          }
          var scale = Math.min(1, MAX_WIDTH / image.naturalWidth);
          var width = Math.max(1, Math.round(image.naturalWidth * scale));
          var height = Math.max(1, Math.round(image.naturalHeight * scale));
          var canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          var ctx = canvas.getContext('2d');
          if (!ctx) {
            ed.notify(t('annotateBadImage'), 'error');
            return null;
          }
          var dataUrl;
          try {
            ctx.drawImage(image, 0, 0, width, height);
            labels.forEach(function (label, i) {
              drawPin(ctx, label, i + 1, width, height);
            });
            dataUrl = canvas.toDataURL('image/png');
          } catch (e) {
            ed.notify(t('annotateBadImage'), 'error');
            return null;
          }
          if (!dataUrl || dataUrl.indexOf('data:image/png') !== 0) {
            ed.notify(t('annotateBadImage'), 'error');
            return null;
          }
          return createFigure(src, alt, caption, labels, dataUrl, width, height, t);
        });
      }

      function place(figure, oldFigure) {
        if (oldFigure && findFigure(oldFigure) === oldFigure && ed.editable.contains(oldFigure)) {
          if (ed._pushHistory) ed._pushHistory();
          oldFigure.parentNode.replaceChild(figure, oldFigure);
          ed.afterEdit();
          ed.notify(t('annotateUpdated'), 'ok', 1500);
          return figure;
        }
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(figure);
        ed.notify(t('annotateInserted'), 'ok', 1500);
        return figure;
      }

      function insert(fields) {
        return build(fields).then(function (figure) { return figure ? place(figure, null) : null; });
      }

      function edit(target) {
        var figure = target ? findFigure(target) : figureAtCaret();
        if (!figure) {
          ed.notify(t('annotateNotFound'), 'error');
          return false;
        }
        ed.openModal('image-annotate', { title: 'annotateEditTitle', figure: figure });
        return true;
      }

      function open(target) {
        var figure = target ? findFigure(target) : figureAtCaret();
        if (figure) return edit(figure);
        var image = imageAtCaret();
        ed.openModal('image-annotate', { title: 'annotateTitle', image: image });
        return true;
      }

      ed.registerModal('image-annotate', function (api, opts) {
        var kit = D;
        var oldFigure = opts && opts.figure ? findFigure(opts.figure) : null;
        var initial = oldFigure ? readFigure(oldFigure) : null;
        if (!initial) {
          var picked = opts && opts.image ? opts.image : null;
          initial = picked
            ? { src: D.text(picked.getAttribute('src')), alt: D.text(picked.getAttribute('alt')), caption: '', labels: [] }
            : { src: '', alt: '', caption: '', labels: [] };
        }
        var src = kit.input('text', initial.src, { 'aria-label': t('annotateSrc'), placeholder: 'https://…' });
        var alt = kit.input('text', initial.alt, { 'aria-label': t('annotateAlt') });
        function applyPickedSource(url, asset) {
          var value = D.trim(url);
          if (!value) return;
          src.value = value;
          if (!D.trim(alt.value) && asset && typeof asset === 'object') {
            var pickedAlt = D.clean(asset.alt || asset.title || '', 500);
            if (pickedAlt) alt.value = pickedAlt;
          }
          clearTimeout(previewTimer);
          loadPreview();
        }
        var sourceRow = document.createElement('div');
        sourceRow.className = 'aurora-field-row';
        sourceRow.appendChild(src);
        sourceRow.appendChild(ed.fileUploadButton('image', function (url, asset) {
          applyPickedSource(url, asset);
        }));
        var filesBtn = document.createElement('button');
        filesBtn.type = 'button';
        filesBtn.textContent = t('files');
        filesBtn.addEventListener('click', function () {
          ed.openFileManager({
            mode: 'image',
            onPick: function (url, asset) { applyPickedSource(url, asset); }
          });
        });
        sourceRow.appendChild(filesBtn);
        var labels = document.createElement('textarea');
        labels.rows = 4;
        labels.setAttribute('aria-label', t('annotateLabels'));
        labels.setAttribute('placeholder', '50,40,Engine');
        labels.value = initial.labels.map(function (label) {
          return label.x + ',' + label.y + ',' + label.text;
        }).join('\n');
        var caption = kit.input('text', initial.caption, { 'aria-label': t('annotateCaption') });

        var previewWrap = document.createElement('div');
        previewWrap.className = 'ad-annotate-preview';
        previewWrap.setAttribute('style', 'position:relative;display:none;max-width:100%;margin:6px 0;line-height:0;user-select:none;touch-action:none;');
        var previewImg = document.createElement('img');
        previewImg.className = 'ad-annotate-preview-img';
        previewImg.setAttribute('alt', '');
        previewImg.setAttribute('style', 'display:block;max-width:100%;max-height:220px;width:auto;height:auto;');
        previewImg.hidden = true;
        var pinLayer = document.createElement('div');
        pinLayer.className = 'ad-annotate-pins';
        pinLayer.setAttribute('style', 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;');
        previewWrap.appendChild(previewImg);
        previewWrap.appendChild(pinLayer);
        var liveEl = document.createElement('p');
        liveEl.className = 'ad-annotate-live';
        liveEl.setAttribute('role', 'status');
        liveEl.setAttribute('aria-live', 'polite');
        liveEl.setAttribute('aria-atomic', 'true');
        liveEl.setAttribute('style', 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0;');

        api.body.appendChild(kit.field(t('annotateSrc'), sourceRow));
        api.body.appendChild(kit.hint(t('annotateSrcHint')));
        api.body.appendChild(kit.field(t('annotateAlt'), alt));
        api.body.appendChild(kit.hint(t('annotateAltHint')));
        api.body.appendChild(kit.field(t('annotateLabels'), labels));
        api.body.appendChild(kit.hint(t('annotateLabelsHint')));
        api.body.appendChild(previewWrap);
        api.body.appendChild(kit.field(t('annotateCaption'), caption));
        api.body.appendChild(liveEl);

        var currentLabels = parseLabels(labels.value);
        var previewLoaded = false;
        var previewSeq = 0;
        var previewTimer = null;

        function roundCoord(value) {
          return Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
        }

        function labelsText(list) {
          return list.map(function (label) { return label.x + ',' + label.y + ',' + label.text; }).join('\n');
        }

        function fillPin(key, label, index) {
          var values = [String(index + 1), label.text, String(label.x), String(label.y)];
          return t(key).replace(/%([1-4])/g, function (match, n) { return values[Number(n) - 1]; });
        }

        function pinDescription(label, index) {
          return t('annotatePinLabel').replace('%1', String(index + 1)).replace('%2', label.text)
            + ' ' + t('annotatePinPosition').replace('%1', String(label.x)).replace('%2', String(label.y));
        }

        function announcePin(key, label, index) {
          liveEl.textContent = fillPin(key, label, index);
        }

        function pointFromEvent(e) {
          var rect = previewImg.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          return {
            x: roundCoord(((e.clientX - rect.left) / rect.width) * 100),
            y: roundCoord(((e.clientY - rect.top) / rect.height) * 100)
          };
        }

        function renderPins() {
          while (pinLayer.firstChild) pinLayer.removeChild(pinLayer.firstChild);
          if (!previewLoaded) return;
          currentLabels.forEach(function (label, i) {
            var pin = document.createElement('button');
            pin.type = 'button';
            pin.className = 'ad-annotate-pin';
            pin.textContent = String(i + 1);
            pin.setAttribute('style', 'position:absolute;left:' + label.x + '%;top:' + label.y + '%;transform:translate(-50%,-50%);width:24px;height:24px;border-radius:50%;border:2px solid #ffffff;background-color:#c92a2a;color:#ffffff;font:700 12px/20px Arial,sans-serif;padding:0;text-align:center;cursor:grab;pointer-events:auto;');
            pin.setAttribute('aria-label', pinDescription(label, i));
            pin.addEventListener('pointerdown', function (e) { beginDrag(e, i); });
            pin.addEventListener('keydown', function (e) { movePin(e, i); });
            pin.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });
            pinLayer.appendChild(pin);
          });
        }

        function movePin(e, index) {
          var label = currentLabels[index];
          if (!label) return;
          var key = e.key;
          if (key === 'Delete' || key === 'Backspace') {
            e.preventDefault();
            e.stopPropagation();
            var removed = currentLabels.splice(index, 1)[0];
            labels.value = labelsText(currentLabels);
            renderPins();
            if (removed) announcePin('annotatePinRemoved', removed, index);
            var pins = pinLayer.children;
            if (!pins.length) labels.focus();
            else (pins[index] || pins[pins.length - 1]).focus();
            return;
          }
          var step = e.shiftKey ? 5 : 1;
          var dx = 0;
          var dy = 0;
          if (key === 'ArrowLeft') dx = -step;
          else if (key === 'ArrowRight') dx = step;
          else if (key === 'ArrowUp') dy = -step;
          else if (key === 'ArrowDown') dy = step;
          else return;
          e.preventDefault();
          e.stopPropagation();
          label.x = roundCoord(label.x + dx);
          label.y = roundCoord(label.y + dy);
          var pin = pinLayer.children[index];
          if (pin) {
            pin.style.left = label.x + '%';
            pin.style.top = label.y + '%';
            pin.setAttribute('aria-label', pinDescription(label, index));
          }
          labels.value = labelsText(currentLabels);
          announcePin('annotatePinMoved', label, index);
        }

        function beginDrag(e, index) {
          if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
          e.preventDefault();
          e.stopPropagation();
          if (e.currentTarget && typeof e.currentTarget.focus === 'function') e.currentTarget.focus();
          var pointerId = e.pointerId;
          var moved = false;
          function move(ev) {
            if (pointerId !== undefined && ev.pointerId !== undefined && ev.pointerId !== pointerId) return;
            var point = pointFromEvent(ev);
            var label = currentLabels[index];
            if (!point || !label) return;
            label.x = point.x;
            label.y = point.y;
            moved = true;
            var pin = pinLayer.children[index];
            if (pin) {
              pin.style.left = point.x + '%';
              pin.style.top = point.y + '%';
              pin.setAttribute('aria-label', pinDescription(label, index));
            }
            labels.value = labelsText(currentLabels);
          }
          function end() {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', end);
            document.removeEventListener('pointercancel', end);
            if (moved && currentLabels[index]) announcePin('annotatePinMoved', currentLabels[index], index);
          }
          document.addEventListener('pointermove', move);
          document.addEventListener('pointerup', end);
          document.addEventListener('pointercancel', end);
        }

        function loadPreview() {
          var value = D.trim(src.value);
          var seq = ++previewSeq;
          previewLoaded = false;
          previewWrap.style.display = 'none';
          previewImg.hidden = true;
          previewImg.removeAttribute('src');
          renderPins();
          if (!value || !allowedSrc(value)) return;
          loadImage(value).then(function (image) {
            if (seq !== previewSeq || !image) return;
            previewImg.src = value;
            previewImg.hidden = false;
            previewWrap.style.display = 'inline-block';
            previewLoaded = true;
            renderPins();
          });
        }

        previewImg.addEventListener('click', function (e) {
          if (!previewLoaded || currentLabels.length >= MAX_LABELS) return;
          var point = pointFromEvent(e);
          if (!point) return;
          var added = {
            x: point.x,
            y: point.y,
            text: t('annotateNewLabel').replace('%1', String(currentLabels.length + 1))
          };
          currentLabels.push(added);
          labels.value = labelsText(currentLabels);
          renderPins();
          announcePin('annotatePinAdded', added, currentLabels.length - 1);
        });

        labels.addEventListener('input', function () {
          currentLabels = parseLabels(labels.value);
          renderPins();
        });
        src.addEventListener('input', function () {
          clearTimeout(previewTimer);
          previewTimer = setTimeout(loadPreview, 180);
        });
        src.addEventListener('change', function () {
          clearTimeout(previewTimer);
          loadPreview();
        });

        var submitting = false;
        kit.foot(api, oldFigure ? t('annotateUpdate') : t('annotateInsert'), function () {
          if (submitting) return;
          var srcValue = D.trim(src.value);
          if (!srcValue) {
            ed.notify(t('annotateNeedSrc'), 'error');
            src.focus();
            return;
          }
          var altValue = D.trim(alt.value);
          if (!altValue) {
            ed.notify(t('annotateNeedAlt'), 'error');
            alt.focus();
            return;
          }
          var parsed = parseLabels(labels.value);
          if (!parsed.length) {
            ed.notify(t('annotateNeedLabels'), 'error');
            labels.focus();
            return;
          }
          submitting = true;
          build({ src: srcValue, alt: altValue, labels: parsed, caption: caption.value }).then(function (figure) {
            submitting = false;
            if (!figure) return;
            api.close();
            place(figure, oldFigure);
          });
        });
        loadPreview();
        kit.focus(src);
      });

      D.dblclick(ed, '.ad-annotate', edit);

      ed.addCommand({
        name: 'imageAnnotate',
        group: 'insert',
        type: 'button',
        label: 'imageAnnotate',
        icon: 'image-annotate',
        run: function () {
          open();
        }
      });

      return {
        parseLabels: parseLabels,
        build: build,
        insert: insert,
        edit: edit,
        open: open
      };
    }
  });
})(window.AuroraDocs);
