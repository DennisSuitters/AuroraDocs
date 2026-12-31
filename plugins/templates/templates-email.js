/* Email export dialog for the Templates plugin.
 *
 * The picker in aurora-templates.js does not need this code to show thumbnails or insert a
 * template, and the email export is a smaller share of the visits. Keeping the dialog here means a
 * Templates page downloads it only when a reader asks for Email HTML; the standalone file is
 * appended to dist/auroradocs.full.js by build-core.js, so a full-bundle page already has it.
 *
 * Loaded by aurora-templates.js, which calls AuroraTemplatesEmail.register(editor, helpers) before
 * opening the modal. Not a plugin: it registers no command and no strings of its own.
 */
(function (AuroraDocs) {
  'use strict';

  function register(ed, deps) {
    var t = function (k, v) { return ed.t(k, v); };
    var make = deps.make;
    var pageLang = deps.pageLang;
    var emailDocument = deps.emailDocument;
    var emailText = deps.emailText;
    var emailTags = deps.emailTags;
    var emailReport = deps.emailReport;
    var emlDocument = deps.emlDocument;
    var contrastRatio = deps.contrastRatio;

  // shown once and copied, downloaded or previewed, never inserted back into the page.
  ed.registerModal('templates-email', function (api, opts) {
    var o = opts || {};
    // One layout from the picker, or every layout in the document when the command looked them
    // up; the select below only appears when there is a choice.
    var layouts = Array.isArray(o.layouts) && o.layouts.length ? o.layouts : null;
    var first = layouts ? layouts[0] : null;
    var fragment = String(first ? first.html || '' : o.html || '');
    var name = String(first ? first.name || '' : o.name || '');
    // The block the dialog was opened for, when the command found it in the document. Edits to the
    // subject and preview text are written back to it, so reopening does not forget them.
    var currentEl = first && first.el ? first.el : null;
    var palette = null;
    // The note runs long and a sender reads it once. It folds away, so the subject and the
    // preview text sit at the top of the dialog where the eye starts.
    var note = make('details', { class: 'aurora-tpl-email-note' }, [
      make('summary', { text: t('templatesEmailAbout') }),
      make('p', { text: t('templatesEmailNote') })
    ]);
    var options = make('div', { class: 'aurora-tpl-email-options' });
    var subject = make('input', { type: 'text', class: 'aurora-tpl-email-subject',
      placeholder: t('templatesEmailSubject'), 'aria-label': t('templatesEmailSubject') });
    // The picker's template copy wins over the layout's own name; a document block carries the
    // copy it was inserted with.
    subject.value = o.subject || (first && first.subject) || name;
    var preheader = make('input', { type: 'text', class: 'aurora-tpl-email-preheader',
      placeholder: t('templatesEmailPreheader'), 'aria-label': t('templatesEmailPreheader') });
    preheader.value = o.preheader || (first && first.preheader) || '';
    var layoutPick = null;
    if (layouts && layouts.length > 1) {
      layoutPick = make('select', { class: 'aurora-tpl-email-layout',
        'aria-label': t('templatesEmailLayout') });
      layouts.forEach(function (l, i) {
        layoutPick.appendChild(make('option', { value: String(i), text: l.name }));
      });
      layoutPick.addEventListener('change', function () {
        var chosen = layouts[Number(layoutPick.value)] || layouts[0];
        remember();
        fragment = String(chosen.html || '');
        name = String(chosen.name || '');
        currentEl = chosen.el || null;
        // Each layout carries its own subject and preview text, so switching does not send two
        // messages under one heading.
        subject.value = chosen.subject || chosen.name || '';
        preheader.value = chosen.preheader || '';
        render();
      });
    }
    var dark = make('input', { type: 'checkbox', class: 'aurora-tpl-email-dark' });
    var darkWrap = make('label', { class: 'aurora-tpl-email-check' },
      [dark, make('span', { text: t('templatesEmailDark') })]);
    var brand = make('input', { type: 'color', class: 'aurora-tpl-email-brand',
      'aria-label': t('templatesEmailBrand') });
    // A newsletter keeps its colour between sends; retyping the brand hex every week is how a
    // message goes out in two different indigos. Storage may be unavailable (private mode).
    var BRAND_KEY = 'aurora.templates.brand.v1';
    var storedBrand = '';
    try { storedBrand = window.localStorage.getItem(BRAND_KEY) || ''; } catch (e) { storedBrand = ''; }
    var fallbackBrand = /^#[0-9a-f]{6}$/i.test(String(deps.brandColor || '')) ? deps.brandColor : '#4f46e5';
    brand.value = /^#[0-9a-f]{6}$/i.test(storedBrand) ? storedBrand : fallbackBrand;
    if (brand.value.toLowerCase() !== fallbackBrand.toLowerCase()) palette = { accent: brand.value, strong: brand.value };
    var brandWrap = make('label', { class: 'aurora-tpl-email-check' },
      [brand, make('span', { text: t('templatesEmailBrand') })]);
    var brandReset = make('button', { type: 'button', class: 'aurora-tpl-email-brandreset',
      text: t('templatesEmailBrandReset') });
    // A preview must not tell the sender's server that the message was opened: remote images
    // stay blocked until the reader asks for them.
    var loadImages = make('input', { type: 'checkbox', class: 'aurora-tpl-email-images' });
    var imagesWrap = make('label', { class: 'aurora-tpl-email-check' },
      [loadImages, make('span', { text: t('templatesEmailLoadImages') })]);
    if (layoutPick) options.appendChild(layoutPick);
    options.appendChild(subject); options.appendChild(preheader);
    options.appendChild(darkWrap); options.appendChild(brandWrap); options.appendChild(brandReset);
    options.appendChild(imagesWrap);
    var area = make('textarea', { class: 'aurora-tpl-email', readonly: 'readonly', rows: '14',
      spellcheck: 'false', 'aria-label': t('templatesEmailTitle') });
    var meta = make('p', { class: 'aurora-tpl-email-meta', role: 'status' });
    var status = make('p', { class: 'aurora-tpl-status', role: 'status' });
    // The preview sits inside the dialog at a chosen width, so the narrow rules can be seen
    // without opening a mail client; the textarea keeps the source for a manual paste.
    var phone = make('button', { type: 'button', class: 'aurora-tpl-email-width',
      text: t('templatesEmailPhone'), 'aria-pressed': 'false' });
    var desktop = make('button', { type: 'button', class: 'aurora-tpl-email-width',
      text: t('templatesEmailDesktop'), 'aria-pressed': 'true' });
    var frame = make('iframe', { class: 'aurora-tpl-email-frame',
      title: t('templatesEmailPreview'), sandbox: '' });
    frame.style.width = '640px';
    // The dark rules only run in a client that reports dark mode; the toggle puts the same
    // marker a Gmail-style client uses on the preview document, so they can be seen here.
    var darkPreview = make('input', { type: 'checkbox', class: 'aurora-tpl-email-darkpreview' });
    var darkPreviewWrap = make('label', { class: 'aurora-tpl-email-check' },
      [darkPreview, make('span', { text: t('templatesEmailPreviewDark') })]);
    var previewPane = make('div', { class: 'aurora-tpl-email-preview', hidden: 'hidden' },
      [phone, desktop, darkPreviewWrap, frame]);
    var actions = make('div', { class: 'aurora-tpl-email-actions' });
    api.body.appendChild(note); api.body.appendChild(options); api.body.appendChild(actions);
    api.body.appendChild(previewPane); api.body.appendChild(area);
    api.body.appendChild(meta); api.body.appendChild(status);

    /** A translated message with its {placeholders} filled in. */
    function msg(key, vars) {
      return t(key).replace(/\{(\w+)\}/g, function (all, k) {
        return vars && vars[k] !== undefined ? String(vars[k]) : all;
      });
    }

    /** Rebuilds the document from the options, and reports what a sender should know. */
    function render() {
      area.value = emailDocument(fragment, name, { lang: pageLang(), dark: dark.checked, palette: palette,
        subject: subject.value.trim(), preheader: preheader.value.trim() });
      if (!previewPane.hidden) frame.srcdoc = AuroraDocs.html(previewDoc(area.value));
      var report = emailReport(area.value);
      var bits = [msg('templatesEmailSize', { kb: (report.bytes / 1024).toFixed(1) })];
      if (report.merges) bits.push(msg('templatesEmailMerge', { n: report.merges }));
      if (report.images) bits.push(msg('templatesEmailImages', { n: report.images }));
      if (report.data) bits.push(msg('templatesEmailData', { n: report.data }));
      if (report.links) bits.push(msg('templatesEmailLinks', { n: report.links }));
      if (report.local) bits.push(msg('templatesEmailLocal', { n: report.local }));
      // A brand colour can be chosen that no reader can read; the palette's own shell decides
      // the background the links and button sit on.
      var brandContrast = palette ? contrastRatio(palette.accent, dark.checked ? '#1b1e24' : '#ffffff') : 0;
      if (palette && brandContrast < 4.5) {
        bits.push(msg('templatesEmailContrast', { ratio: brandContrast.toFixed(1) }));
      }
      // Mobile inboxes cut the subject and preview text long before the client does.
      if (subject.value.trim().length > 60) bits.push(t('templatesEmailSubjectLong'));
      if (preheader.value.trim().length > 100) bits.push(t('templatesEmailPreheaderLong'));
      if (report.bytes > 102400) bits.push(t('templatesEmailOver'));
      meta.textContent = bits.join(' · ');
      meta.classList.toggle('aurora-tpl-email-warn',
        report.merges > 0 || report.images > 0 || report.data > 0 || report.links > 0
          || report.local > 0 || report.bytes > 102400 || (palette && brandContrast < 4.5));
    }

    /**
     * The preview with every remote image blocked, so opening it does not tell the sender's
     * server that the message was read; the checkbox lifts the block.
     */
    function previewDoc(html) {
      var doc = String(html);
      if (!loadImages.checked) {
        doc = doc.replace(/<head>/i,
          '<head><meta http-equiv="Content-Security-Policy" content="img-src data:">');
      }
      // The Gmail-style marker the dark rules are written against; the media query handles
      // Apple Mail without help.
      if (darkPreview.checked) doc = doc.replace(/<html\b([^>]*)>/i, '<html$1 data-ogsc="" data-ogsb="">');
      return doc;
    }

    /** Writes the dialog's copy back to the block it came from, so a second export keeps it. */
    var rememberTimer = null;
    function remember() {
      if (!currentEl || !currentEl.isConnected) return;
      var sub = subject.value.trim(), pre = preheader.value.trim();
      if (sub) currentEl.setAttribute('data-ad-subject', sub);
      else currentEl.removeAttribute('data-ad-subject');
      if (pre) currentEl.setAttribute('data-ad-preheader', pre);
      else currentEl.removeAttribute('data-ad-preheader');
      if (ed._setDirty) ed._setDirty(true);
    }
    function rememberSoon() {
      clearTimeout(rememberTimer);
      rememberTimer = setTimeout(remember, 400);
    }

    subject.addEventListener('input', function () { render(); rememberSoon(); });
    preheader.addEventListener('input', function () { render(); rememberSoon(); });
    brandReset.addEventListener('click', function () {
      try { window.localStorage.removeItem(BRAND_KEY); } catch (e) { /* storage off */ }
      brand.value = '#4f46e5';
      palette = null;
      render();
    });
    dark.addEventListener('change', render);
    brand.addEventListener('input', function () {
      // The brand colour moves the accent and the emphasis together, so a dark export keeps its
      // contrast instead of pairing a light brand with inherited text.
      palette = { accent: brand.value, strong: brand.value };
      try { window.localStorage.setItem(BRAND_KEY, brand.value); } catch (e) { /* storage off */ }
      render();
    });
    loadImages.addEventListener('change', function () {
      if (!previewPane.hidden) frame.srcdoc = AuroraDocs.html(previewDoc(area.value));
    });
    darkPreview.addEventListener('change', function () {
      if (!previewPane.hidden) frame.srcdoc = AuroraDocs.html(previewDoc(area.value));
    });

    var close = make('button', { type: 'button', class: 'aurora-secondary', text: t('close') });
    close.addEventListener('click', function () { clearTimeout(rememberTimer); remember(); api.close(); });
    function clip(text, done) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { status.textContent = t('templatesEmailSelect'); });
      } else {
        status.textContent = t('templatesEmailSelect');
      }
    }
    var copy = make('button', { type: 'button', class: 'aurora-primary', text: t('templatesEmailCopy') });
    copy.addEventListener('click', function () {
      area.select();
      clip(area.value, function () { status.textContent = t('templatesEmailCopied'); });
    });
    var copyText = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailCopyText') });
    copyText.addEventListener('click', function () {
      clip(emailText(area.value), function () { status.textContent = t('templatesEmailTextCopied'); });
    });
    function save(blob, extension) {
      var slug = (name || 'email').replace(/[^\w.-]+/g, '-').toLowerCase();
      var url = URL.createObjectURL(blob);
      var link = make('a', { href: url, download: slug + extension });
      api.body.appendChild(link);
      link.click();
      api.body.removeChild(link);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
    var download = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailDownload') });
    download.addEventListener('click', function () {
      save(new Blob([area.value], { type: 'text/html;charset=utf-8' }), '.html');
    });
    // A .eml opens in a mail client with a double click, which is the only way to see what
    // Outlook, Apple Mail or Thunderbird will actually draw.
    var eml = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailEml') });
    eml.addEventListener('click', function () {
      // The text part is the same one Copy text offers, so a client that prefers plain text
      // still shows a readable message while the HTML part keeps the layout.
      var message = emlDocument(subject.value.trim(), name, emailText(area.value), area.value,
        { from: deps.emailFrom, to: deps.emailTo, lang: pageLang() });
      save(new Blob([message], { type: 'message/rfc822' }), '.eml');
    });
    // The plain-text part as its own file, for a sending tool that wants both parts as files.
    var textFile = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailTxtFile') });
    textFile.addEventListener('click', function () {
      save(new Blob([emailText(area.value)], { type: 'text/plain;charset=utf-8' }), '.txt');
    });
    // The names still have to be entered in the sending tool, so the list is copyable here.
    var tags = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailTags') });
    tags.addEventListener('click', function () {
      clip(emailTags(o.source || fragment, o.values), function () { status.textContent = t('templatesEmailTagsCopied'); });
    });
    // The same rows as a file, for a sending tool that imports a recipient list rather than a
    // paste.
    var tagsFile = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailTagsFile') });
    tagsFile.addEventListener('click', function () {
      save(new Blob([emailTags(o.source || fragment, o.values)], { type: 'text/csv;charset=utf-8' }), '.csv');
    });
    actions.appendChild(download); actions.appendChild(eml); actions.appendChild(textFile);
    actions.appendChild(tags); actions.appendChild(tagsFile);
    var preview = make('button', { type: 'button', class: 'aurora-secondary', text: t('templatesEmailPreview') });
    preview.addEventListener('click', function () {
      previewPane.hidden = !previewPane.hidden;
      preview.setAttribute('aria-pressed', previewPane.hidden ? 'false' : 'true');
      if (previewPane.hidden) return;
      frame.srcdoc = AuroraDocs.html(previewDoc(area.value));
    });
    phone.addEventListener('click', function () {
      frame.style.width = '320px';
      phone.setAttribute('aria-pressed', 'true');
      desktop.setAttribute('aria-pressed', 'false');
    });
    desktop.addEventListener('click', function () {
      frame.style.width = '640px';
      phone.setAttribute('aria-pressed', 'false');
      desktop.setAttribute('aria-pressed', 'true');
    });
    api.foot.appendChild(close);
    api.foot.appendChild(copyText);
    api.foot.appendChild(preview);
    api.foot.appendChild(copy);
    render();
    area.focus(); area.select();
  });
  }

  window.AuroraTemplatesEmail = { register: register };
})(window.AuroraDocs);
