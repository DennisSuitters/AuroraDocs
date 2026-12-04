/* AuroraDocs — built-in alt-text prompt.
 *
 * After an edit, any image with no useful alt text gets a small prompt: type a description, or
 * mark the image decorative. The prompt is removed from the saved HTML, so it never leaks into
 * content.
 *
 * "No useful alt" means: no alt attribute, a blank alt (unless it is marked decorative), or an
 * alt that is only a file name such as IMG_2041.jpg or photo-1.png.
 *
 * Option:
 *   altPrompt: { enabled: true, fileName: true }
 *     enabled   false starts with the prompts off
 *     fileName  false does not treat file-name-like alt text as missing
 *
 * Public methods: checkAltText() lists the sources of the images that need text;
 * altPromptEnabled(), setAltPromptEnabled(on).
 */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var FILE_NAME = /\.(jpe?g|png|gif|webp|svg|avif|bmp|tiff?|heic)$/i;
  var PROMPT_ATTR = 'data-aurora-alt-prompt';

  function needsText(img, fileNameCheck) {
    if (img.getAttribute('role') === 'presentation' || img.getAttribute('aria-hidden') === 'true') return false;
    if (!img.hasAttribute('alt')) return true;
    var alt = img.getAttribute('alt').trim();
    if (alt === '') return img.getAttribute('data-decorative') !== 'true';
    return fileNameCheck && FILE_NAME.test(alt);
  }

  P._initAltPrompt = function () {
    var ed = this;
    var cfg = Object.assign({ enabled: true, fileName: true }, this.options.altPrompt || {});
    var on = cfg.enabled !== false;
    var t = function (k) { return ed.t(k); };
    var scheduled = false;

    function imagesNeedingText() {
      return Array.prototype.filter.call(ed.editable.querySelectorAll('img'), function (img) {
        return needsText(img, cfg.fileName);
      });
    }

    /** Removes any prompts we added. Nothing else is touched. */
    function clearPrompts() {
      Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'), function (n) { n.parentNode.removeChild(n); });
    }

    function describe(img, prompt) {
      var input = prompt.querySelector('input');
      var value = input.value.trim();
      if (!value) { input.focus(); return; }
      img.setAttribute('alt', value);
      img.removeAttribute('data-decorative');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function markDecorative(img, prompt) {
      img.setAttribute('alt', '');
      img.setAttribute('data-decorative', 'true');
      prompt.parentNode.removeChild(prompt);
      ed.afterEdit();
    }

    function promptFor(img) {
      var box = document.createElement('div');
      box.setAttribute(PROMPT_ATTR, '');
      box.setAttribute('data-aurora-ui', '');
      box.setAttribute('contenteditable', 'false');
      box.className = 'aurora-alt-prompt';
      var label = document.createElement('label');
      label.textContent = t('altPromptLabel');
      var input = document.createElement('input');
      input.type = 'text';
      input.placeholder = t('altPromptHint');
      input.setAttribute('aria-label', t('altPromptLabel'));
      label.appendChild(input);
      var save = document.createElement('button');
      save.type = 'button';
      save.textContent = t('altPromptSave');
      save.addEventListener('click', function () { describe(img, box); });
      var deco = document.createElement('button');
      deco.type = 'button';
      deco.textContent = t('altPromptDecorative');
      deco.addEventListener('click', function () { markDecorative(img, box); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); describe(img, box); }
      });
      box.appendChild(label);
      box.appendChild(save);
      box.appendChild(deco);
      return box;
    }

    /**
     * Brings the prompts in line with the images. A prompt that already belongs to an image
     * still needing text is kept as it is, so typing in it is not lost when the editor re-runs
     * this after each keystroke. Prompts for images that no longer need text are removed, and
     * new ones are added.
     */
    function refresh() {
      if (!on) { clearPrompts(); return; }
      var wanted = imagesNeedingText();
      var existing = Array.prototype.slice.call(ed.editable.querySelectorAll('[' + PROMPT_ATTR + ']'));
      existing.forEach(function (box) {
        var img = box.previousElementSibling;
        if (!img || wanted.indexOf(img) < 0) box.parentNode.removeChild(box);
      });
      wanted.forEach(function (img) {
        var next = img.nextElementSibling;
        if (next && next.hasAttribute && next.hasAttribute(PROMPT_ATTR)) return;
        img.parentNode.insertBefore(promptFor(img), img.nextSibling);
      });
    }

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(function () { scheduled = false; refresh(); }, 0);
    }

    ed.on('change', schedule);
    ed.on('ready', refresh);

    this._altPrompt = {
      enabled: function () { return on; },
      setEnabled: function (value) { on = !!value; refresh(); return this; },
      check: function () { return imagesNeedingText().map(function (img) { return img.getAttribute('src'); }); }
    };
  };

  /** The sources of the images that still need alt text. */
  P.checkAltText = function () { return this._altPrompt ? this._altPrompt.check() : []; };

  P.altPromptEnabled = function () { return this._altPrompt ? this._altPrompt.enabled() : false; };

  P.setAltPromptEnabled = function (on) {
    if (this._altPrompt) this._altPrompt.setEnabled(on);
    return this;
  };
})(window.AuroraDocs);
