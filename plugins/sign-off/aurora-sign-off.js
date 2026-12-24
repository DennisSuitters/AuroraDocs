/* Plugin: sign-off block. Inserts a signature block with a signature line, name, role, date and
 * an optional note. The styles are inline and use only declarations the sanitiser keeps, so the
 * block holds its shape in saved HTML and in email output.
 *
 * Saved markup:
 *   <div class="ad-signoff" style="margin:16px 0;padding:12px 14px;border:1px solid var(--aurora-border, #d0d5dd);…">
 *     <img class="ad-signoff-signature" src="data:image/png;base64,..." alt="Signature of Ada Lovelace" style="…">
 *     <div class="ad-signoff-line" style="width:240px;max-width:100%;height:1px;border:1px solid var(--aurora-fg, #333333);…"></div>
 *     <p class="ad-signoff-name" style="…">Ada Lovelace</p>
 *     <p class="ad-signoff-role" style="…">Lead engineer</p>
 *     <time class="ad-signoff-date" datetime="2026-12-21" style="…">21 December 2026</time>
 *     <p class="ad-signoff-note" style="…">Signed for the release.</p>
 *   </div>
 *
 * The signature image is optional: without one the saved markup is unchanged and the line is kept.
 * The dialog draws or types a signature on a canvas and saves it as a PNG data URL. API callers
 * may pass a PNG, JPEG or WebP data URL; any other scheme or type is refused. A signed block also
 * gets a time.ad-signoff-signed-at with an ISO timestamp, kept on edit and removed with the signature.
 * An older signed block that has no timestamp keeps none when edited without a new signature; the
 * edit dialog offers **Use current time** so it can get one without re-signing. Saved colours use
 * AuroraDocs theme variables with light fallbacks, so a block follows a dark editor and still
 * holds its light look on a published page without the editor stylesheet.
 * Callers can pass signedAt to set the timestamp; an empty value keeps no timestamp. The timestamp
 * must be a full ISO date-time with seconds and a timezone (Z or ±hh:mm); it is stored in datetime
 * as ISO and shown in the editor language. Invalid timestamps are refused with a notice.
 *
 * An ISO date YYYY-MM-DD is shown in the editor language in a time element and kept in datetime.
 * Free text stays as written in a plain span and carries no datetime.
 *
 * Options: none.
 *
 * Public API (editor.getPlugin('sign-off')):
 *   insert(fields)     inserts a block at the caret; fields: { name, role, date, note, signature, signedAt };
 *                      name is required; signature is an optional png/jpeg/webp data URL;
 *                      signedAt is an optional ISO timestamp for a signed block;
 *                      returns the element or null
 *   edit(target?)      opens an existing .ad-signoff in the dialog; the one at the caret by default
 */
(function (AuroraDocs) {
  'use strict';

  var D = AuroraDocs.dialog;
  var MAX_SIGNATURE = 512 * 1024;

  var strings = {
    en: {
      signOff: 'Sign-off',
      signOffTitle: 'Insert sign-off block',
      signOffEditTitle: 'Edit sign-off block',
      signOffName: 'Name',
      signOffRole: 'Role or title',
      signOffDate: 'Date',
      signOffNote: 'Note (optional)',
      signOffSignature: 'Signature (optional)',
      signOffSignaturePad: 'Draw your signature',
      signOffSignatureType: 'Or type a signature',
      signOffSignatureTypeHint: 'Type your name',
      signOffSignatureClear: 'Clear signature',
      signOffSignatureAlt: 'Signature of {name}',
      signOffHint: 'The name is required. The other fields are optional.',
      signOffDateHint: 'Use YYYY-MM-DD for a dated block, or type a date as text.',
      signOffInsert: 'Insert sign-off',
      signOffInserted: 'Sign-off block inserted',
      signOffUpdate: 'Save changes',
      signOffUpdated: 'Sign-off block updated',
      signOffAsk: 'Enter a name for the sign-off.',
      signOffBadSignature: 'The signature image is not valid.',
      signOffBadSignedAt: 'The signed-at time is not valid.',
      signOffSignedAt: 'Signed at {time}',
      signOffUseNow: 'Use current time',
      signOffNotFound: 'There is no sign-off block here to edit.'
    },
    de: {
      signOff: 'Unterschriftsblock',
      signOffTitle: 'Unterschriftsblock einfügen',
      signOffEditTitle: 'Unterschriftsblock bearbeiten',
      signOffName: 'Name',
      signOffRole: 'Funktion oder Titel',
      signOffDate: 'Datum',
      signOffNote: 'Notiz (optional)',
      signOffSignature: 'Unterschrift (optional)',
      signOffSignaturePad: 'Unterschrift zeichnen',
      signOffSignatureType: 'Oder Unterschrift eingeben',
      signOffSignatureTypeHint: 'Namen eingeben',
      signOffSignatureClear: 'Unterschrift löschen',
      signOffSignatureAlt: 'Unterschrift von {name}',
      signOffHint: 'Der Name ist erforderlich. Die anderen Felder sind optional.',
      signOffDateHint: 'JJJJ-MM-TT für ein Datum mit Zeitangabe verwenden oder das Datum als Text eingeben.',
      signOffInsert: 'Unterschriftsblock einfügen',
      signOffInserted: 'Unterschriftsblock eingefügt',
      signOffUpdate: 'Änderungen speichern',
      signOffUpdated: 'Unterschriftsblock aktualisiert',
      signOffAsk: 'Bitte einen Namen für den Unterschriftsblock eingeben.',
      signOffBadSignature: 'Das Unterschriftsbild ist nicht gültig.',
      signOffBadSignedAt: 'Die Zeit der Unterschrift ist nicht gültig.',
      signOffSignedAt: 'Unterschrieben am {time}',
      signOffUseNow: 'Aktuelle Zeit verwenden',
      signOffNotFound: 'Hier gibt es keinen Unterschriftsblock zum Bearbeiten.'
    }
  };

  function paragraph(className, style, text) {
    var p = document.createElement('p');
    p.className = className;
    p.setAttribute('style', style);
    p.textContent = text;
    return p;
  }

  function signatureValue(value) {
    if (value == null) return '';
    var text = String(value).trim();
    if (!text) return '';
    if (text.length > MAX_SIGNATURE) return null;
    if (!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(text)) return null;
    return text.replace(/\s+/g, '');
  }

  function timestampValue(value) {
    if (value == null) return '';
    var text = String(value).trim();
    if (!text) return '';
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|([+-])(\d{2}):(\d{2}))$/.exec(text);
    if (!m) return null;
    var year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
    var hour = Number(m[4]), minute = Number(m[5]), second = Number(m[6]);
    var millis = m[7] ? Number((m[7] + '000').slice(0, 3)) : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
    var zoneHour = 0, zoneMinute = 0;
    if (m[8] !== 'Z') {
      zoneHour = Number(m[10]);
      zoneMinute = Number(m[11]);
      if (zoneHour > 23 || zoneMinute > 59) return null;
    }
    var date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, millis);
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    if (m[8] !== 'Z') {
      var offset = (zoneHour * 60 + zoneMinute) * (m[9] === '+' ? 1 : -1);
      date = new Date(date.getTime() - offset * 60000);
    }
    return date.toISOString();
  }

  function isoParts(value) {
    var text = D.trim(value);
    if (text.length !== 10 || text.charAt(4) !== '-' || text.charAt(7) !== '-') return null;
    if (!/^\d{8}$/.test(text.replace(/-/g, ''))) return null;
    var year = Number(text.slice(0, 4));
    var month = Number(text.slice(5, 7));
    var day = Number(text.slice(8));
    var date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
    return { iso: text, date: date };
  }

  function localeFor(lang) {
    var value = String(lang || 'en').toLowerCase();
    if (value.indexOf('en') === 0) return 'en-GB';
    if (value.indexOf('de') === 0) return 'de-DE';
    return String(lang || 'en');
  }

  function formatDate(value, lang) {
    var parsed = isoParts(value);
    if (!parsed) return null;
    try {
      return new Intl.DateTimeFormat(localeFor(lang), {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
      }).format(parsed.date);
    } catch (e) {
      return parsed.iso;
    }
  }

  function formatSignedAt(value, lang) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return String(value);
    try {
      return new Intl.DateTimeFormat(localeFor(lang), {
        dateStyle: 'medium', timeStyle: 'short'
      }).format(date);
    } catch (e) {
      return String(value);
    }
  }

  function todayISO() {
    var now = new Date();
    var month = now.getMonth() + 1;
    var day = now.getDate();
    return now.getFullYear() + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  AuroraDocs.registerPlugin({
    name: 'sign-off',
    displayName: 'Sign-off block',
    strings: strings,

    init: function (ed) {
      var t = ed.t.bind(ed);
      var clean = D.clean;

      function dateElement(value) {
        var raw = clean(value, 80);
        if (!raw) return null;
        var display = formatDate(raw, ed.options.lang);
        var date = document.createElement(display ? 'time' : 'span');
        date.className = 'ad-signoff-date';
        date.setAttribute('style', 'margin:0;color:var(--aurora-muted, #555555);font-size:13px;display:block;');
        if (display) {
          date.setAttribute('datetime', raw);
          date.textContent = display;
        } else {
          date.textContent = raw;
        }
        return date;
      }

      function createBox(fields) {
        var data = fields && typeof fields === 'object' ? fields : {};
        var name = clean(data.name, 120);
        if (!name) { ed.notify(t('signOffAsk'), 'error'); return null; }
        var signature = signatureValue(data.signature);
        if (signature === null) { ed.notify(t('signOffBadSignature'), 'error'); return null; }
        var signedAt = '';
        if (signature) {
          if (Object.prototype.hasOwnProperty.call(data, 'signedAt')) {
            var held = data.signedAt == null ? '' : String(data.signedAt).trim();
            signedAt = held ? timestampValue(held) : '';
          } else {
            signedAt = new Date().toISOString();
          }
          if (signedAt === null) { ed.notify(t('signOffBadSignedAt'), 'error'); return null; }
        }
        var box = document.createElement('div');
        box.classList.add('ad-signoff');
        box.setAttribute('style', 'margin:16px 0;padding:12px 14px;border:1px solid var(--aurora-border, #d0d5dd);background-color:var(--aurora-bg, #ffffff);color:var(--aurora-fg, #1d1f23);max-width:360px;');
        if (signature) {
          var img = document.createElement('img');
          img.className = 'ad-signoff-signature';
          img.setAttribute('src', signature);
          img.setAttribute('alt', t('signOffSignatureAlt', { name: name }));
          img.setAttribute('style', 'display:block;max-width:240px;height:auto;margin:0 0 4px;');
          box.appendChild(img);
        }
        var line = document.createElement('div');
        line.classList.add('ad-signoff-line');
        line.setAttribute('style', 'width:240px;max-width:100%;height:1px;border:1px solid var(--aurora-fg, #333333);margin:0 0 22px;');
        box.appendChild(line);
        box.appendChild(paragraph('ad-signoff-name', 'margin:0 0 2px;font-weight:700;font-size:16px;', name));
        var role = clean(data.role, 120);
        if (role) box.appendChild(paragraph('ad-signoff-role', 'margin:0 0 2px;color:var(--aurora-muted, #555555);', role));
        var date = dateElement(data.date);
        if (date) box.appendChild(date);
        var note = clean(data.note, 500);
        if (note) box.appendChild(paragraph('ad-signoff-note', 'margin:8px 0 0;font-size:13px;', note));
        if (signature && signedAt) {
          var stamp = document.createElement('time');
          stamp.className = 'ad-signoff-signed-at';
          stamp.setAttribute('datetime', signedAt);
          stamp.setAttribute('style', 'margin:8px 0 0;color:var(--aurora-muted, #555555);font-size:12px;display:block;');
          stamp.textContent = t('signOffSignedAt', { time: formatSignedAt(signedAt, ed.options.lang) });
          box.appendChild(stamp);
        }
        return box;
      }

      function insert(fields) {
        var box = createBox(fields);
        if (!box) return null;
        if (ed._restoreRange) ed._restoreRange();
        ed.insertNode(box);
        ed.notify(t('signOffInserted'), 'ok', 1500);
        return box;
      }

      function dataOf(box) {
        if (!box || !box.matches || !box.matches('.ad-signoff')) return null;
        var nameEl = box.querySelector('.ad-signoff-name');
        var roleEl = box.querySelector('.ad-signoff-role');
        var dateEl = box.querySelector('.ad-signoff-date');
        var noteEl = box.querySelector('.ad-signoff-note');
        var sigEl = box.querySelector('.ad-signoff-signature');
        var signedEl = box.querySelector('.ad-signoff-signed-at');
        return {
          name: nameEl ? D.trim(nameEl.textContent) : '',
          role: roleEl ? D.trim(roleEl.textContent) : '',
          date: dateEl ? D.trim(dateEl.getAttribute('datetime') || dateEl.textContent) : '',
          note: noteEl ? D.trim(noteEl.textContent) : '',
          signature: sigEl ? D.trim(sigEl.getAttribute('src')) : '',
          signedAt: signedEl ? D.trim(signedEl.getAttribute('datetime') || '') : ''
        };
      }

      function signOffAt(node) {
        return D.at(ed.editable, '.ad-signoff', node);
      }

      function signOffAtCaret(editor) {
        return D.atCaret(editor || ed, '.ad-signoff');
      }

      function openDialog(target) {
        if (target) ed.openModal('sign-off', { title: 'signOffEditTitle', target: target });
        else ed.openModal('sign-off', { title: 'signOffTitle' });
      }

      function edit(target) {
        var box = target ? signOffAt(target) : signOffAtCaret(ed);
        if (!box || !ed.editable.contains(box)) return D.fail(ed, t('signOffNotFound'));
        openDialog(box);
        return true;
      }

      function replace(target, fields) {
        var box = createBox(fields);
        if (!box) return null;
        if (!target || !target.parentNode || signOffAt(target) !== target) return insert(fields);
        if (ed._pushHistory) ed._pushHistory();
        target.parentNode.replaceChild(box, target);
        ed.afterEdit();
        ed.notify(t('signOffUpdated'), 'ok', 1500);
        return box;
      }

      ed.registerModal('sign-off', function (api, opts) {
        var kit = D;
        var target = opts && opts.target ? signOffAt(opts.target) : null;
        var initial = target ? dataOf(target) : null;
        var name = kit.input('text', initial ? initial.name : undefined, { 'aria-label': t('signOffName') });
        var role = kit.input('text', initial ? initial.role : undefined, { 'aria-label': t('signOffRole') });
        var date = kit.input('text', initial ? initial.date : todayISO(), {
          'aria-label': t('signOffDate'), placeholder: t('signOffDateHint')
        });
        var note = kit.input('text', initial ? initial.note : undefined, { 'aria-label': t('signOffNote') });
        var hint = kit.hint(t('signOffHint'));

        // The signature pad draws with pointer or mouse events, or types a name onto the canvas.
        // It starts with an existing signature image so saving without changes keeps it.
        var existingSig = initial && initial.signature ? initial.signature : '';
        var wrap = document.createElement('div');
        wrap.setAttribute('style', 'display:flex;flex-direction:column;gap:6px;align-items:flex-start;');
        var canvas = document.createElement('canvas');
        canvas.width = 300;
        canvas.height = 80;
        canvas.className = 'ad-signoff-signature-canvas';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', t('signOffSignaturePad'));
        canvas.setAttribute('style', 'display:block;width:300px;max-width:100%;height:auto;border:1px dashed var(--aurora-border, #b8c0cc);background-color:#ffffff;touch-action:none;cursor:crosshair;');
        var ctx = null;
        try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
        var pen = false;
        var lastPoint = null;
        var hasInk = false;
        var sigEdited = false;
        var typed = kit.input('text', '', {
          'aria-label': t('signOffSignatureType'), placeholder: t('signOffSignatureTypeHint')
        });
        var clearBtn = kit.button('secondary', t('signOffSignatureClear'));
        var useNow = false;
        var nowBtn = null;
        if (target && initial && initial.signature && !initial.signedAt) {
          nowBtn = kit.button('secondary', t('signOffUseNow'));
          nowBtn.classList.add('ad-signoff-use-now');
          nowBtn.addEventListener('click', function () { useNow = true; });
        }

        function pointOf(e) {
          var r = canvas.getBoundingClientRect();
          var sx = r.width ? canvas.width / r.width : 1;
          var sy = r.height ? canvas.height / r.height : 1;
          return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
        }

        function beginDraw(e) {
          if (!ctx || pen) return;
          if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
          e.preventDefault();
          if (typed.value) {
            typed.value = '';
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            hasInk = false;
          }
          sigEdited = true;
          pen = true;
          lastPoint = pointOf(e);
          ctx.strokeStyle = '#111111';
          ctx.fillStyle = '#111111';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(lastPoint.x, lastPoint.y);
          ctx.lineTo(lastPoint.x + 0.01, lastPoint.y + 0.01);
          ctx.stroke();
          hasInk = true;
        }

        function moveDraw(e) {
          if (!pen || !ctx) return;
          e.preventDefault();
          var p = pointOf(e);
          if (p.x === lastPoint.x && p.y === lastPoint.y) return;
          ctx.beginPath();
          ctx.moveTo(lastPoint.x, lastPoint.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          lastPoint = p;
          hasInk = true;
        }

        function endDraw(e) {
          if (!pen) return;
          if (e && e.preventDefault) e.preventDefault();
          pen = false;
          lastPoint = null;
        }

        if (window.PointerEvent) {
          canvas.addEventListener('pointerdown', function (e) {
            try {
              if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
            } catch (err) { /* capture can be absent in synthetic events */ }
            beginDraw(e);
          });
          canvas.addEventListener('pointermove', moveDraw);
          canvas.addEventListener('pointerup', endDraw);
          canvas.addEventListener('pointercancel', endDraw);
        } else {
          canvas.addEventListener('mousedown', beginDraw);
          canvas.addEventListener('mousemove', moveDraw);
          canvas.addEventListener('mouseup', endDraw);
          canvas.addEventListener('mouseleave', endDraw);
        }

        typed.addEventListener('input', function () {
          sigEdited = true;
          if (!ctx) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          var text = D.trim(typed.value);
          if (!text) {
            hasInk = false;
            return;
          }
          var size = 34;
          var family = 'Georgia, "Times New Roman", serif';
          do {
            ctx.font = 'italic ' + size + 'px ' + family;
            if (ctx.measureText(text).width <= canvas.width - 24 || size <= 10) break;
            size -= 2;
          } while (true);
          ctx.fillStyle = '#111111';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, canvas.width / 2, canvas.height / 2);
          hasInk = true;
        });

        clearBtn.addEventListener('click', function () {
          if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
          hasInk = false;
          sigEdited = true;
          typed.value = '';
        });

        if (existingSig && ctx) {
          var loaded = new Image();
          loaded.onload = function () {
            if (sigEdited || !loaded.width || !loaded.height) return;
            try {
              ctx.clearRect(0, 0, canvas.width, canvas.height);
              var scale = Math.min(canvas.width / loaded.width, canvas.height / loaded.height, 1);
              var w = loaded.width * scale;
              var h = loaded.height * scale;
              ctx.drawImage(loaded, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
              hasInk = true;
            } catch (e) { /* keep the saved signature when the image cannot be drawn */ }
          };
          loaded.src = existingSig;
        }

        function signatureForSubmit() {
          if (!sigEdited && existingSig) return existingSig;
          if (hasInk && ctx) {
            try { return canvas.toDataURL('image/png'); } catch (e) { return null; }
          }
          return '';
        }

        wrap.appendChild(canvas);
        wrap.appendChild(typed);
        wrap.appendChild(clearBtn);
        if (nowBtn) wrap.appendChild(nowBtn);
        api.body.appendChild(kit.field(t('signOffName'), name));
        api.body.appendChild(hint);
        api.body.appendChild(kit.field(t('signOffRole'), role));
        api.body.appendChild(kit.field(t('signOffDate'), date));
        api.body.appendChild(kit.field(t('signOffNote'), note));
        api.body.appendChild(kit.field(t('signOffSignature'), wrap));
        kit.foot(api, target ? t('signOffUpdate') : t('signOffInsert'), function () {
          if (!name.value.trim()) { ed.notify(t('signOffAsk'), 'error'); name.focus(); return; }
          var signature = signatureForSubmit();
          if (signature === null) { ed.notify(t('signOffBadSignature'), 'error'); return; }
          var sameSignature = !!(signature && initial && signature === initial.signature);
          var fields = { name: name.value, role: role.value, date: date.value, note: note.value, signature: signature };
          if (useNow) fields.signedAt = new Date().toISOString();
          else if (sameSignature) fields.signedAt = initial.signedAt;
          api.close();
          if (target && signOffAt(target) === target) replace(target, fields);
          else insert(fields);
        });
        kit.focus(name);
      });

      D.dblclick(ed, '.ad-signoff', openDialog);

      ed.addCommand({
        name: 'signOff', group: 'insert', type: 'button', label: 'signOff', icon: 'sign-off',
        run: function (editor) {
          var target = signOffAtCaret(editor || ed);
          if (target) openDialog(target);
          else openDialog(null);
        }
      });

      return { insert: insert, edit: edit };
    }
  });
})(window.AuroraDocs);
