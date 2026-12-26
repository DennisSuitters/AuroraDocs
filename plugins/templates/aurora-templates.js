/* Templates plugin for AuroraDocs.
 *
 * Adds a toolbar button that opens a picker of HTML templates. Each template is shown as
 * a thumbnail. Choosing one switches the same dialog to a form with one field per
 * {{placeholder}} in the template. The filled template is inserted at the caret.
 *
 * Templates are listed in plugins/templates/content/index.json:
 *   [ { "id": "invoice", "name": "Invoice", "thumb": "invoice.svg", "file": "invoice.html" } ]
 *
 * Options:
 *   index:   URL of the template index (default 'plugins/templates/content/index.json')
 *   base:    folder the index's relative paths are resolved against (default: the index's folder)
 *   templates: an inline array in the same shape, used instead of fetching the index
 *
 * Placeholders are written {{name}}. Each unique name gets one field. Values are
 * HTML-escaped when filled, and the result is sanitised by insertHTML.
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      templatesBtn: 'Templates', templatesTitle: 'Insert template', templatesFill: 'Fill in template',
      templatesEmpty: 'No templates are available.', templatesLoadError: 'Could not load the template list.',
      templatesFileError: 'Could not load this template.', templatesBack: 'Back',
      templatesNoPlaceholders: 'This template has no fields. It will be inserted as it is.',
      templatesInsert: 'Insert', templatesInserted: 'Template inserted',
      templatesChooseImage: 'Choose image', templatesRemoveImage: 'Clear image',
      templatesSearch: 'Search templates', templatesNoMatches: 'No template matches that search.',
      templatesExternalImage: 'That image is hosted elsewhere. Copy it to your own files so the link keeps working.',
      templatesEmail: 'Email HTML', templatesEmailTitle: 'Email-ready HTML', templatesEmailCopy: 'Copy',
      templatesEmailCopied: 'Copied.', templatesEmailSelect: 'Select the text and copy it.',
      templatesEmailNote: 'Most email clients strip classes, so the card, media and button styles sit on the elements themselves. A small style block keeps the narrow-screen order and stops a dark client from inverting the palette; the shell and the button are tables, links are absolute and images carry their width. Check it in the client you send with.',
      templatesEmailAbout: 'About email clients',
      templatesEmailSubject: 'Subject', templatesEmailPreheader: 'Preview text',
      templatesEmailDark: 'Dark palette',
      templatesEmailEml: 'Download .eml', templatesEmailTags: 'Merge tags',
      templatesEmailTagsCopied: 'Merge tag list copied.',
      templatesEmailPhone: 'Phone', templatesEmailDesktop: 'Desktop',
      templatesEmailData: '{n} inline images (data:) that Gmail blocks',
      templatesGroupEmail: 'Email layouts', templatesGroupDocs: 'Documents',
      templatesEnglishNote: 'Template text is in English; the field labels follow your language.',
      templatesEmailSize: '{kb} KB', templatesEmailMerge: '{n} merge tags left for your email tool',
      templatesEmailImages: '{n} images without a source or description',
      templatesEmailLinks: '{n} links that are not http(s), mailto or tel',
      templatesEmailOver: 'over 100 KB: Gmail clips the end of a message',
      templatesEmailCopyText: 'Copy text', templatesEmailTextCopied: 'Plain text copied.',
      templatesEmailDownload: 'Download', templatesEmailPreview: 'Preview',
      templatesEmailNone: 'There is no email layout here. Insert an email template first.',
      templatesEmailBrand: 'Brand colour', templatesEmailLayout: 'Email layout',
      templatesEmailLoadImages: 'Load images',
      templatesEmailLocal: '{n} links or images that point at this computer or a local network',
      templatesEmailTagsFile: 'Merge tags (CSV)', templatesEmailTxtFile: 'Download .txt',
      templatesEmailPreviewDark: 'Dark preview',
      templatesEmailContrast: 'the brand colour is {ratio}:1 against the background; text may be hard to read',
      templatesEmailLoadError: 'The email export could not be loaded. Check the connection and try again.',
      templatesEmailSubjectLong: 'the subject is over 60 characters; a phone inbox may cut it',
      templatesEmailPreheaderLong: 'the preview text is over 100 characters; most inboxes cut it',
      templatesEmailBrandReset: 'Reset colour',
      templatesActionLabel: 'When inserting', templatesModeInsert: 'Insert at the cursor', templatesModeReplace: 'Replace the whole document',
      fieldLabel_invoice_number: 'Invoice number', fieldLabel_customer_name: 'Customer name',
      fieldLabel_customer_address: 'Customer address', fieldLabel_item: 'Item',
      fieldLabel_amount: 'Amount', fieldLabel_due_date: 'Due date',
      fieldLabel_date: 'Date', fieldLabel_date_time: 'Date and time',
      fieldLabel_sender_name: 'Sender name', fieldLabel_recipient_name: 'Recipient name',
      fieldLabel_subject: 'Subject', fieldLabel_meeting_title: 'Meeting title',
      fieldLabel_attendees: 'Attendees', fieldLabel_decision: 'Decision',
      fieldLabel_action: 'Action', fieldLabel_action_owner: 'Action owner',
      fieldLabel_headline: 'Headline', fieldLabel_intro: 'Intro text',
      fieldLabel_product_image: 'Product image (URL)', fieldLabel_product_image_alt: 'Product image description',
      fieldLabel_product_name: 'Product name', fieldLabel_product_text: 'Product description',
      fieldLabel_product_price: 'Product price',
      fieldLabel_cta_label: 'Call-to-action label', fieldLabel_cta_url: 'Call-to-action link',
      fieldLabel_signature: 'Signature', fieldLabel_newsletter_name: 'Newsletter name',
      fieldLabel_issue_date: 'Issue date', fieldLabel_lead_title: 'Lead story title',
      fieldLabel_lead_text: 'Lead story text',
      fieldLabel_story_one_title: 'First story title', fieldLabel_story_one_text: 'First story text',
      fieldLabel_story_two_title: 'Second story title', fieldLabel_story_two_text: 'Second story text',
      fieldLabel_product_one_image: 'First product image (URL)', fieldLabel_product_one_alt: 'First product image description',
      fieldLabel_product_one_name: 'First product name', fieldLabel_product_one_price: 'First product price',
      fieldLabel_product_two_image: 'Second product image (URL)', fieldLabel_product_two_alt: 'Second product image description',
      fieldLabel_product_two_name: 'Second product name', fieldLabel_product_two_price: 'Second product price',
      fieldLabel_product_three_image: 'Third product image (URL)', fieldLabel_product_three_alt: 'Third product image description',
      fieldLabel_product_three_name: 'Third product name', fieldLabel_product_three_price: 'Third product price',
      fieldLabel_announcement_title: 'Announcement title', fieldLabel_announcement_text: 'Announcement text',
      fieldLabel_event_date: 'Event date', fieldLabel_event_location: 'Event location',
      fieldLabel_footer_note: 'Footer note', fieldLabel_unsubscribe: 'Unsubscribe link text',
      fieldLabel_unsubscribe_url: 'Unsubscribe link', fieldLabel_receipt_title: 'Receipt title',
      fieldLabel_order_number: 'Order number', fieldLabel_payment_method: 'Payment method',
      fieldLabel_browser_url: 'View-in-browser link', fieldLabel_browser: 'View-in-browser text',
      fieldLabel_address: 'Postal address', fieldLabel_currency: 'Currency',
      fieldLabel_item_one: 'First item', fieldLabel_item_one_price: 'First item price',
      fieldLabel_item_two: 'Second item', fieldLabel_item_two_price: 'Second item price',
      fieldLabel_subtotal: 'Subtotal', fieldLabel_tax: 'Tax', fieldLabel_total: 'Total',
      fieldLabel_pdf_url: 'PDF link', fieldLabel_pdf_label: 'PDF link text'
    },
    de: {
      templatesBtn: 'Vorlagen',
      templatesTitle: 'Vorlage einfügen',
      templatesFill: 'Vorlage ausfüllen',
      templatesEmpty: 'Keine Vorlagen verfügbar.',
      templatesLoadError: 'Die Vorlagenliste konnte nicht geladen werden.',
      templatesFileError: 'Diese Vorlage konnte nicht geladen werden.',
      templatesBack: 'Zurück',
      templatesNoPlaceholders: 'Diese Vorlage hat keine Felder. Sie wird unverändert eingefügt.',
      templatesInsert: 'Einfügen',
      templatesInserted: 'Vorlage eingefügt',
      templatesChooseImage: 'Bild auswählen',
      templatesRemoveImage: 'Bild entfernen',
      templatesSearch: 'Vorlagen durchsuchen',
      templatesNoMatches: 'Keine Vorlage passt zu dieser Suche.',
      templatesExternalImage: 'Dieses Bild liegt auf einem anderen Server. Kopieren Sie es in Ihre eigenen Dateien, damit der Link bestehen bleibt.',
      templatesEmail: 'E-Mail-HTML', templatesEmailTitle: 'E-Mail-fähiges HTML', templatesEmailCopy: 'Kopieren',
      templatesEmailCopied: 'Kopiert.', templatesEmailSelect: 'Text markieren und kopieren.',
      templatesEmailNote: 'Die meisten E-Mail-Programme entfernen Klassen; diese Fassung trägt die Stile für Karten, Medien und Schaltfläche direkt an den Elementen. Ein kleines Stilpaket hält die Reihenfolge auf schmalen Bildschirmen und verhindert, dass ein dunkles Programm die Farben umkehrt; Rahmen und Schaltfläche sind Tabellen, Links absolut und Bilder tragen ihre Breite. Prüfen Sie sie im Versandprogramm.',
      templatesEmailAbout: 'Über E-Mail-Programme',
      templatesEmailSubject: 'Betreff', templatesEmailPreheader: 'Vorschautext',
      templatesEmailDark: 'Dunkle Farben',
      templatesEmailEml: '.eml herunterladen', templatesEmailTags: 'Platzhalter',
      templatesEmailTagsCopied: 'Platzhalterliste kopiert.',
      templatesEmailPhone: 'Telefon', templatesEmailDesktop: 'Desktop',
      templatesEmailData: '{n} eingebettete Bilder (data:), die Gmail blockiert',
      templatesGroupEmail: 'E-Mail-Layouts', templatesGroupDocs: 'Dokumente',
      templatesEnglishNote: 'Der Vorlagentext ist englisch; die Feldnamen folgen Ihrer Sprache.',
      templatesEmailSize: '{kb} KB', templatesEmailMerge: '{n} Platzhalter bleiben für Ihr E-Mail-Werkzeug',
      templatesEmailImages: '{n} Bilder ohne Quelle oder Beschreibung',
      templatesEmailLinks: '{n} Links, die nicht http(s), mailto oder tel sind',
      templatesEmailOver: 'über 100 KB: Gmail schneidet das Ende ab',
      templatesEmailCopyText: 'Text kopieren', templatesEmailTextCopied: 'Reiner Text kopiert.',
      templatesEmailDownload: 'Herunterladen', templatesEmailPreview: 'Vorschau',
      templatesEmailNone: 'Hier ist kein E-Mail-Layout. Fügen Sie zuerst eine E-Mail-Vorlage ein.',
      templatesEmailBrand: 'Markenfarbe', templatesEmailLayout: 'E-Mail-Layout',
      templatesEmailLoadImages: 'Bilder laden',
      templatesEmailLocal: '{n} Links oder Bilder, die auf diesen Rechner oder ein lokales Netzwerk zeigen',
      templatesEmailTagsFile: 'Platzhalter (CSV)', templatesEmailTxtFile: 'Textdatei (.txt)',
      templatesEmailPreviewDark: 'Dunkle Vorschau',
      templatesEmailContrast: 'die Markenfarbe hat {ratio}:1 Kontrast zum Hintergrund; Text kann schwer lesbar sein',
      templatesEmailLoadError: 'Der E-Mail-Export konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.',
      templatesEmailSubjectLong: 'der Betreff ist länger als 60 Zeichen; ein Posteingang am Telefon schneidet ihn ab',
      templatesEmailPreheaderLong: 'der Vorschautext ist länger als 100 Zeichen; die meisten Posteingänge schneiden ihn ab',
      templatesEmailBrandReset: 'Farbe zurücksetzen',
      templatesActionLabel: 'Beim Einfügen', templatesModeInsert: 'An der Schreibmarke einfügen', templatesModeReplace: 'Gesamtes Dokument ersetzen',
      fieldLabel_product_image_alt: 'Alternativtext des Produktbilds',
      fieldLabel_product_one_alt: 'Alternativtext des ersten Produktbilds',
      fieldLabel_product_two_alt: 'Alternativtext des zweiten Produktbilds',
      fieldLabel_product_three_alt: 'Alternativtext des dritten Produktbilds',
      fieldLabel_invoice_number: 'Rechnungsnummer',
      fieldLabel_customer_name: 'Kundenname',
      fieldLabel_customer_address: 'Kundenadresse',
      fieldLabel_item: 'Position',
      fieldLabel_amount: 'Betrag',
      fieldLabel_due_date: 'Fälligkeitsdatum',
      fieldLabel_date: 'Datum',
      fieldLabel_date_time: 'Datum und Uhrzeit',
      fieldLabel_sender_name: 'Absendername',
      fieldLabel_recipient_name: 'Empfängername',
      fieldLabel_subject: 'Betreff',
      fieldLabel_meeting_title: 'Besprechungstitel',
      fieldLabel_attendees: 'Teilnehmende',
      fieldLabel_decision: 'Entscheidung',
      fieldLabel_action: 'Maßnahme',
      fieldLabel_action_owner: 'Verantwortliche Person',
      fieldLabel_headline: 'Überschrift',
      fieldLabel_intro: 'Einleitungstext',
      fieldLabel_product_image: 'Produktbild (URL)',
      fieldLabel_product_name: 'Produktname',
      fieldLabel_product_text: 'Produktbeschreibung',
      fieldLabel_product_price: 'Produktpreis',
      fieldLabel_cta_label: 'Schaltflächentext',
      fieldLabel_cta_url: 'Schaltflächen-Link',
      fieldLabel_signature: 'Unterschrift',
      fieldLabel_newsletter_name: 'Newsletter-Name',
      fieldLabel_issue_date: 'Ausgabedatum',
      fieldLabel_lead_title: 'Titelgeschichte',
      fieldLabel_lead_text: 'Text der Titelgeschichte',
      fieldLabel_story_one_title: 'Erste Meldung: Titel',
      fieldLabel_story_one_text: 'Erste Meldung: Text',
      fieldLabel_story_two_title: 'Zweite Meldung: Titel',
      fieldLabel_story_two_text: 'Zweite Meldung: Text',
      fieldLabel_product_one_image: 'Erstes Produktbild (URL)',
      fieldLabel_product_one_name: 'Erster Produktname',
      fieldLabel_product_one_price: 'Erster Produktpreis',
      fieldLabel_product_two_image: 'Zweites Produktbild (URL)',
      fieldLabel_product_two_name: 'Zweiter Produktname',
      fieldLabel_product_two_price: 'Zweiter Produktpreis',
      fieldLabel_product_three_image: 'Drittes Produktbild (URL)',
      fieldLabel_product_three_name: 'Dritter Produktname',
      fieldLabel_product_three_price: 'Dritter Produktpreis',
      fieldLabel_announcement_title: 'Ankündigungstitel',
      fieldLabel_announcement_text: 'Ankündigungstext',
      fieldLabel_event_date: 'Veranstaltungsdatum',
      fieldLabel_event_location: 'Veranstaltungsort',
      fieldLabel_footer_note: 'Fußzeilentext',
      fieldLabel_unsubscribe: 'Text des Abmeldelinks',
      fieldLabel_unsubscribe_url: 'Abmeldelink',
      fieldLabel_receipt_title: 'Belegüberschrift',
      fieldLabel_order_number: 'Bestellnummer',
      fieldLabel_payment_method: 'Zahlungsart',
      fieldLabel_browser_url: 'Link zum Browser-Aufrufen', fieldLabel_browser: 'Text für Browser-Aufruf',
      fieldLabel_address: 'Postanschrift', fieldLabel_currency: 'Währung',
      fieldLabel_item_one: 'Erste Position', fieldLabel_item_one_price: 'Preis der ersten Position',
      fieldLabel_item_two: 'Zweite Position', fieldLabel_item_two_price: 'Preis der zweiten Position',
      fieldLabel_subtotal: 'Zwischensumme', fieldLabel_tax: 'Steuer', fieldLabel_total: 'Gesamt',
      fieldLabel_pdf_url: 'PDF-Link', fieldLabel_pdf_label: 'Text des PDF-Links'
    }
  };

  // A placeholder is {{name}} with a name of letters, digits, underscores, hyphens or dots.
  var PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}/g;
  // Image placeholders take a file instead of a pasted URL: a whole name or its last word.
  var IMAGE_FIELD = /(^|_)(image|photo|logo|cover|hero|banner|avatar|picture)$/i;

  // The core's escaping helper, so this file carries no copy of the replace chain. It covers the
  // quotes too, because values also land in attributes.
  function escapeHTML(v) {
    return AuroraDocs.dialog.escape(v);
  }

  /** The unique placeholder names in a template, in the order they first appear. */
  function placeholdersOf(html) {
    var seen = Object.create(null), names = [], m;
    PLACEHOLDER.lastIndex = 0;
    while ((m = PLACEHOLDER.exec(html)) !== null) {
      if (!seen[m[1]]) { seen[m[1]] = true; names.push(m[1]); }
    }
    return names;
  }

  /** Replaces each {{name}} with the escaped value for that name. Unknown names become ''. */
  function fill(html, values) {
    PLACEHOLDER.lastIndex = 0;
    return html.replace(PLACEHOLDER, function (_, name) {
      return Object.prototype.hasOwnProperty.call(values, name) ? escapeHTML(values[name]) : '';
    });
  }

  /**
   * Writes what the picker knows onto the inserted layout, so the Email HTML command can start from
   * the same name, subject, preview text and language after the dialog has closed. Without it a
   * German receipt re-exported from the document became the page title with no preview text.
   */
  function stampIdentity(html, meta) {
    if (!meta || !meta.name) return html;
    var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    var wrap = doc.body.firstElementChild;
    if (!wrap) return html;
    var lang = meta.lang || 'en';
    var blocks = wrap.querySelectorAll('.ad-email');
    Array.prototype.forEach.call(blocks, function (block) {
      block.setAttribute('data-ad-name', meta.name);
      block.setAttribute('data-ad-lang', lang);
      // The block is read in the template's language even when the page is in another one.
      if (lang && lang !== 'en') block.setAttribute('lang', lang); else block.removeAttribute('lang');
      if (meta.subject) block.setAttribute('data-ad-subject', meta.subject);
      else block.removeAttribute('data-ad-subject');
      if (meta.preheader) block.setAttribute('data-ad-preheader', meta.preheader);
      else block.removeAttribute('data-ad-preheader');
    });
    if (!blocks.length && lang && lang !== 'en') {
      Array.prototype.forEach.call(wrap.children, function (el) { el.setAttribute('lang', lang); });
    }
    return wrap.innerHTML;
  }

  function resolveUrl(base, path) {
    if (/^(https?:|\/|data:)/i.test(path)) return path;
    return base.replace(/[^\/]*$/, '') + path;
  }

  // An email client strips <style> and class names, so the email export carries the card, media and
  // call-to-action styles on the elements themselves. These declarations mirror the .ad-email rules
  // in css/auroradocs.css that style the editor and rendered documents; test/templates-regress.mjs
  // fails when a template uses a class this export does not cover, when the stylesheet has no rule
  // for it, or when a background, border, padding, radius or colour here no longer matches the
  // value that stylesheet computes.
  var EMAIL_CLASSES = ['ad-email', 'ad-email-card', 'ad-email-media', 'ad-email-grid',
    'ad-email-columns', 'ad-email-details', 'ad-email-footer'];
  // Serialised in this order, so the output is stable and a shorthand never overwrites a longhand.
  var EMAIL_ORDER = ['margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
    'padding', 'padding-right', 'padding-bottom', 'padding-left',
    'width', 'max-width', 'height', 'border', 'border-top', 'border-bottom', 'border-left',
    'border-collapse', 'border-spacing', 'border-radius', 'background-color', 'color',
    'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'text-decoration',
    'vertical-align', 'display', 'box-sizing', 'object-fit', 'overflow'];

  // Two palettes. The light one mirrors the light .ad-email rules; the dark one mirrors the
  // editor's own dark theme, so a dark export reads like the same document in that theme.
  var PALETTES = {
    light: { body: '#f6f7f9', shell: '#ffffff', fg: '#111111', line: '#cbd5e1',
      card: '#f3f4f6', accent: '#4f46e5', strong: '#4f46e5', muted: '#5f6673', ctaFg: '#ffffff' },
    dark: { body: '#14171c', shell: '#1b1e24', fg: '#e6e8ec', line: '#3a4150',
      card: '#323945', accent: '#818cf8', strong: '#a5b4fc', muted: '#9aa3b2', ctaFg: '#111111' }
  };

  /** Black or white, whichever stays readable on a colour. */
  function inkOn(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    var lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    return lum > 150 ? '#111111' : '#ffffff';
  }

  /**
   * A palette with the caller's brand overrides applied. Only plain hex values are taken: a palette
   * ends up in attributes, so an arbitrary string from a page would become a broken declaration.
   */
  function paletteOf(dark, overrides) {
    var base = PALETTES[dark ? 'dark' : 'light'];
    var out = {};
    Object.keys(base).forEach(function (k) { out[k] = base[k]; });
    if (overrides && typeof overrides === 'object') {
      Object.keys(base).forEach(function (k) {
        var v = overrides[k];
        if (typeof v === 'string' && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(v.trim())) out[k] = v.trim();
      });
      // A brand colour moves the call to action's background, so its text has to move with it.
      if (!overrides.ctaFg && out.accent !== base.accent) out.ctaFg = inkOn(out.accent);
    }
    return out;
  }

  /** The inline declarations for one palette, keyed by the part of a layout they dress. */
  function styleMaps(p) {
    return {
      line: p.line,
      font: { 'font-family': 'Arial, Helvetica, sans-serif', 'font-size': '16px', 'line-height': '1.5', color: p.fg },
      shell: { 'max-width': '640px', margin: '0 auto', padding: '24px', 'background-color': p.shell,
        border: '1px solid ' + p.line, 'border-radius': '12px', 'box-sizing': 'border-box' },
      cell: { border: '0', padding: '0', 'vertical-align': 'top' },
      cardCell: { padding: '16px' },
      table: { width: '100%', margin: '16px 0', 'border-collapse': 'collapse' },
      card: { 'background-color': p.card, border: '1px solid ' + p.line, 'border-radius': '10px' },
      media: { width: '42%', padding: '16px', 'background-color': p.card, 'text-align': 'center', 'vertical-align': 'middle' },
      mediaImg: { display: 'block', width: '100%', 'max-width': '220px', height: 'auto', margin: '0 auto', 'border-radius': '8px' },
      gridTable: { 'border-collapse': 'separate', 'border-spacing': '12px', margin: '12px 0' },
      gridCard: { width: '33.33%', padding: '12px' },
      gridImg: { display: 'block', width: '100%', 'max-width': '240px', height: 'auto', margin: '0 0 8px', 'border-radius': '8px' },
      gridH3: { margin: '0 0 6px', 'font-size': '16px' },
      column: { width: '50%', 'padding-right': '16px' },
      columnLast: { padding: '0 0 0 16px', 'padding-right': '0', 'border-left': '1px solid ' + p.line },
      detailsTh: { width: '30%', padding: '8px 12px 8px 0', color: p.muted, 'font-weight': '600', 'text-align': 'left' },
      detailsTd: { padding: '8px 0', 'border-bottom': '1px solid ' + p.line },
      cta: { display: 'inline-block', margin: '4px 0', padding: '9px 16px', 'border-radius': '6px',
        'background-color': p.accent, color: p.ctaFg, 'font-weight': '600', 'text-decoration': 'none' },
      link: { color: p.accent, 'text-decoration': 'underline' },
      strong: { color: p.strong },
      rule: { border: '0', 'border-top': '1px solid ' + p.line, margin: '20px 0' },
      img: { border: '0', 'max-width': '100%' },
      footer: { margin: '24px 0 0', padding: '16px 0 0', 'border-top': '1px solid ' + p.line,
        color: p.muted, 'font-size': '13px', 'line-height': '1.5' },
      footerLink: { display: 'inline', margin: '0', padding: '0', 'border-radius': '0',
        'background-color': 'transparent', color: p.muted, 'font-weight': '400', 'text-decoration': 'underline' }
    };
  }

  function assignStyle(target, source) {
    Object.keys(source).forEach(function (k) { target[k] = source[k]; });
    return target;
  }

  /** The style attribute of an element as a property map, so a transform can move declarations. */
  function styleOf(el) {
    var out = Object.create(null);
    (el.getAttribute('style') || '').split(';').forEach(function (part) {
      var c = part.indexOf(':');
      if (c > 0) out[part.slice(0, c).trim()] = part.slice(c + 1).trim();
    });
    return out;
  }

  /** Resolves a relative image or link against the page, which an inbox cannot do itself. */
  function fixUrls(root) {
    var base = (typeof document !== 'undefined' && document.baseURI) || (typeof location !== 'undefined' ? location.href : '');
    Array.prototype.forEach.call(root.querySelectorAll('img[src], a[href]'), function (el) {
      var attr = el.tagName === 'IMG' ? 'src' : 'href';
      var value = el.getAttribute(attr);
      // A merge tag is not a URL yet; an absolute one, a fragment and data: need no base.
      if (!value || value.indexOf('{{') !== -1 || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.charAt(0) === '#') return;
      try { el.setAttribute(attr, new URL(value, base).href); } catch (e) { /* leave the value alone */ }
    });
  }

  /** Gives every cell of a side-by-side table its own row, for a narrow-screen export. */
  function stackTables(root) {
    var tables = root.querySelectorAll('table.ad-email-grid, table.ad-email-columns, table.ad-email-card');
    Array.prototype.forEach.call(tables, function (table) {
      var body = table.tBodies[0];
      if (!body) return;
      Array.prototype.slice.call(body.rows).forEach(function (row) {
        var cells = Array.prototype.slice.call(row.children);
        if (cells.length < 2) return;
        var last = row;
        cells.slice(1).forEach(function (cell) {
          var tr = table.ownerDocument.createElement('tr');
          tr.appendChild(cell);
          body.insertBefore(tr, last.nextSibling);
          last = tr;
        });
      });
    });
  }

  /** The inline declarations for one element of an email layout, in cascade order. */
  function emailStyle(el, maps, stack) {
    var style = Object.create(null);
    if (!el.closest || !el.closest('.ad-email')) return style;
    var tag = el.tagName.toLowerCase(), classes = el.classList, table = el.closest('table');
    if (classes.contains('ad-email')) { assignStyle(style, maps.font); assignStyle(style, maps.shell); }
    if (tag === 'td' || tag === 'th') { assignStyle(style, maps.font); assignStyle(style, maps.cell); }
    if (tag === 'table') assignStyle(style, maps.table);
    if (tag === 'p') style.margin = '0 0 16px';
    if (tag === 'h1') { style.margin = '0 0 16px'; style['line-height'] = '1.25'; style['font-size'] = '26px'; }
    if (tag === 'h2') { style.margin = '0 0 12px'; style['line-height'] = '1.3'; style['font-size'] = '20px'; }
    if (tag === 'h3') { style.margin = '0 0 8px'; style['font-size'] = '17px'; }
    if (tag === 'strong') assignStyle(style, maps.strong);
    if (tag === 'a') {
      // Only a paragraph that is just the link becomes a button; a link inside a sentence stays a
      // link, so the words around it keep their line.
      var footer = el.closest('.ad-email-footer');
      // A paragraph whose text is only the link (not merely whose only element child is it).
      var alone = !footer && el.parentElement && el.parentElement.tagName === 'P'
        && el.parentElement.children.length === 1
        && el.parentElement.textContent.trim() === el.textContent.trim();
      assignStyle(style, footer ? maps.footerLink : (alone ? maps.cta : maps.link));
    }
    if (tag === 'hr') assignStyle(style, maps.rule);
    if (tag === 'img') assignStyle(style, maps.img);
    // The card, media cell, grid, columns and details table override the table and cell defaults.
    if (classes.contains('ad-email-card')) assignStyle(style, maps.card);
    if (tag === 'table' && classes.contains('ad-email-card')) assignStyle(style, { 'border-collapse': 'separate', 'border-spacing': '0' });
    if ((tag === 'td' || tag === 'th') && table && table.classList.contains('ad-email-card') && !table.classList.contains('ad-email-grid')) assignStyle(style, maps.cardCell);
    if (tag === 'td' && classes.contains('ad-email-media')) assignStyle(style, maps.media);
    if (tag === 'img' && el.closest('.ad-email-media')) assignStyle(style, maps.mediaImg);
    if (tag === 'table' && classes.contains('ad-email-grid')) assignStyle(style, maps.gridTable);
    if (tag === 'td' && classes.contains('ad-email-card') && table && table.classList.contains('ad-email-grid')) assignStyle(style, maps.gridCard);
    if (tag === 'img' && el.closest('table.ad-email-grid')) assignStyle(style, maps.gridImg);
    if (tag === 'h3' && el.closest('table.ad-email-grid')) assignStyle(style, maps.gridH3);
    if (tag === 'td' && table && table.classList.contains('ad-email-columns')) {
      assignStyle(style, maps.column);
      if (Array.prototype.indexOf.call(el.parentElement.children, el) > 0) assignStyle(style, maps.columnLast);
    }
    if ((tag === 'th' || tag === 'td') && el.closest('table.ad-email-details')) {
      assignStyle(style, tag === 'th' ? maps.detailsTh : maps.detailsTd);
      var row = el.parentElement;
      if (row && row.parentElement && row.parentElement.lastElementChild === row) style['border-bottom'] = '0';
    }
    if (tag === 'p' && classes.contains('ad-email-footer')) assignStyle(style, maps.footer);
    // Narrow panes: the export has no media queries, so the cells are stacked in the markup instead.
    if (stack) {
      if (tag === 'table' && (classes.contains('ad-email-grid') || classes.contains('ad-email-columns'))) {
        style['border-spacing'] = '0';
      }
      if (tag === 'td' && classes.contains('ad-email-card') && table && table.classList.contains('ad-email-grid')) {
        var gridRow = el.parentElement;
        style.width = '100%';
        style.padding = '12px 0';
        // After stacking every cell is alone in its row, so the last row, not the last child, decides.
        if (gridRow && gridRow.parentElement && gridRow.parentElement.lastElementChild === gridRow) {
          style['padding-bottom'] = '0';
        }
      }
      if (tag === 'td' && table && table.classList.contains('ad-email-columns')) {
        var colRow = el.parentElement, colBody = colRow && colRow.parentElement;
        style.width = '100%';
        style.padding = '0 0 12px';
        style['padding-right'] = '0';
        if (colBody && colBody.rows && colBody.rows[0] !== colRow) {
          style.padding = '12px 0 0';
          style['border-left'] = '0';
          style['border-top'] = '1px solid ' + maps.line;
        }
      }
      if (tag === 'td' && classes.contains('ad-email-media')) {
        style.width = '100%';
        style.padding = '16px 16px 0';
      }
    }
    // The stylesheet drops the first and last child's outer margin inside the shell.
    if (el.parentElement && el.parentElement.classList.contains('ad-email')) {
      if (el.parentElement.firstElementChild === el) style['margin-top'] = '0';
      if (el.parentElement.lastElementChild === el) style['margin-bottom'] = '0';
    }
    return style;
  }

  function styleString(style) {
    return EMAIL_ORDER.filter(function (k) { return style[k] != null; })
      .map(function (k) { return k + ':' + style[k]; }).join(';');
  }

  /**
   * Wraps each call to action in a table cell that carries its background and radius. Outlook's Word
   * engine ignores padding on an inline link, so the box comes from the cell there and from the
   * link everywhere else.
   */
  function buttonise(root) {
    Array.prototype.slice.call(root.querySelectorAll('a')).forEach(function (a) {
      var holder = a.parentElement;
      // Only a paragraph that is just the link becomes a button; a link in a sentence must keep the
      // words around it, and a table inside a paragraph is not markup any client accepts.
      if (a.closest('.ad-email-footer') || !holder || holder.tagName !== 'P'
        || holder.children.length !== 1 || holder.textContent.trim() !== a.textContent.trim()) return;
      var style = styleOf(a);
      var doc = a.ownerDocument;
      var table = doc.createElement('table'), tbody = doc.createElement('tbody');
      var tr = doc.createElement('tr'), td = doc.createElement('td');
      table.setAttribute('role', 'presentation');
      table.setAttribute('cellpadding', '0'); table.setAttribute('cellspacing', '0'); table.setAttribute('border', '0');
      table.setAttribute('style', styleString({ 'border-collapse': 'separate', 'border-spacing': '0',
        margin: style.margin || '4px 0' }));
      // mso-padding-alt is the padding Outlook's Word engine reads instead of the link's, so the
      // button keeps its size there.
      td.setAttribute('style', styleString({ padding: '0', border: '0',
        'background-color': style['background-color'] || '#4f46e5',
        'border-radius': style['border-radius'] || '6px' })
        + ';mso-padding-alt:' + (style.padding || '9px 16px'));
      // The link keeps its padding (a larger target where that is honoured); the outer margin moves
      // to the table, and the paragraph that held only the link becomes that table.
      style.margin = '0';
      a.setAttribute('style', styleString(style));
      if (holder.parentNode) holder.parentNode.replaceChild(table, holder);
      td.appendChild(a);
      tr.appendChild(td); tbody.appendChild(tr); table.appendChild(tbody);
    });
  }

  /**
   * The shell as a fixed-width table. Outlook ignores max-width on a block, but it honours the
   * table's width attribute, so the email keeps its 640px column there and centres everywhere else.
   */
  function shellTable(root, maps) {
    var doc = root.ownerDocument;
    var table = doc.createElement('table'), tbody = doc.createElement('tbody');
    var tr = doc.createElement('tr'), td = doc.createElement('td');
    var shell = maps.shell;
    var cell = { padding: shell.padding, border: '0', 'background-color': shell['background-color'] };
    assignStyle(cell, maps.font);
    table.setAttribute('role', 'presentation');
    table.setAttribute('cellpadding', '0'); table.setAttribute('cellspacing', '0'); table.setAttribute('border', '0');
    table.setAttribute('width', String(parseInt(shell['max-width'], 10) || 640));
    table.setAttribute('align', 'center');
    table.setAttribute('style', styleString({ width: shell['max-width'], 'max-width': shell['max-width'],
      margin: shell.margin, 'border-collapse': 'collapse', 'background-color': shell['background-color'],
      border: shell.border, 'border-radius': shell['border-radius'] }));
    td.setAttribute('class', 'ad-mail');
    td.setAttribute('style', styleString(cell));
    while (root.firstChild) td.appendChild(root.firstChild);
    tr.appendChild(td); tbody.appendChild(tr); table.appendChild(tbody);
    root.parentNode.replaceChild(table, root);
    return table;
  }

  /** The filled template with its styles inline, its classes gone and its tables set up for email. */
  function emailSafe(html, opts) {
    var o = opts || {};
    var maps = styleMaps(paletteOf(o.dark, o.palette));
    var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    var root = doc.body.firstElementChild;
    if (!root) return '';
    var stack = !!o.stack;
    // The tables are restructured first, so the stacking rules shape cells that already exist.
    if (stack) stackTables(root);
    fixUrls(root);
    var els = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    // Every style is read before any class is removed: the walk needs `.ad-email` on the ancestors.
    els.forEach(function (el) {
      // The writer's own declarations win: the palette only fills what the element does not set, so
      // alignment, colour and size applied in the editor survive the trip.
      var decls = emailStyle(el, maps, stack);
      var author = styleOf(el);
      Object.keys(author).forEach(function (k) { decls[k] = author[k]; });
      var text = styleString(decls);
      if (text) el.setAttribute('style', text);
      // Outlook reads the table attributes where it ignores CSS, and drops image borders only
      // with border="0" on the image itself.
      if (el.tagName === 'TABLE') {
        el.setAttribute('cellpadding', '0'); el.setAttribute('cellspacing', '0'); el.setAttribute('border', '0');
        // A table used for layout is presentational; the details table carries the reader's data
        // and keeps its header cells announced as such.
        if (el.classList.contains('ad-email-details')) el.removeAttribute('role');
        else el.setAttribute('role', 'presentation');
      }
      if (el.tagName === 'IMG') {
        el.setAttribute('border', '0');
        // Outlook sizes an image from these attributes rather than from max-width, so each slot
        // reserves the width it has in the editor.
        var box = el.closest('.ad-email-media') ? 220 : (el.closest('table.ad-email-grid') ? 180 : 0);
        if (box) el.setAttribute('width', String(box));
      }
    });
    // The button cells need the filled link's own inline style, so they are built before the classes go.
    buttonise(root);
    // The layout's own hooks stay: the style block needs them for the narrow and dark rules, and
    // with no other class left there is nothing else for a client to strip.
    els.forEach(function (el) {
      // Empty blocks the editor adds for spacing are not content and mean nothing to a reader.
      if (el.tagName === 'DIV' && el.getAttribute('contenteditable') === 'false'
          && el.getAttribute('aria-hidden') === 'true' && !el.children.length
          && !el.textContent.trim()) {
        el.parentNode.removeChild(el);
        return;
      }
      var keep = EMAIL_CLASSES.filter(function (c) { return el.classList.contains(c); });
      if (keep.length) el.setAttribute('class', keep.join(' '));
      else el.removeAttribute('class');
      // The template's identity is editor bookkeeping; a sent message does not need it.
      ['data-ad-name', 'data-ad-subject', 'data-ad-preheader', 'data-ad-lang'].forEach(function (name) {
        el.removeAttribute(name);
      });
    });
    return shellTable(root, maps).outerHTML;
  }

  /** The text-only part of an email, so a tool can send both forms. */
  function emailText(html) {
    // The input is either a full document or the fragment itself; parsing it directly puts both in
    // the body, where the walk starts.
    var doc = new DOMParser().parseFromString(String(html), 'text/html');
    var out = [];
    var BLOCK = /^(p|h1|h2|h3|h4|h5|h6|li|tr|table|div|blockquote|hr)$/i;
    (function walk(node) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { out.push(n.nodeValue.replace(/\s+/g, ' ')); continue; }
        if (n.nodeType !== 1) continue;
        // The preheader is hidden in the message and does not belong in its text part.
        if (n.style && n.style.display === 'none') continue;
        var tag = n.tagName.toLowerCase();
        if (tag === 'br') { out.push('\n'); continue; }
        if (tag === 'hr') { out.push('\n---\n'); continue; }
        if (tag === 'img') { out.push(n.getAttribute('alt') || ''); continue; }
        if (tag === 'a') {
          var label = n.textContent.replace(/\s+/g, ' ').trim();
          var href = n.getAttribute('href') || '';
          out.push(label + (href && href !== label ? ' <' + href + '>' : ''));
          continue;
        }
        // A details row reads as "Order: A-1041" rather than "Order A-1041".
        if (tag === 'th' || tag === 'td') {
          var prevCell = n.previousElementSibling;
          out.push(prevCell ? (prevCell.tagName === 'TH' ? ': ' : ' · ') : ' ');
        }
        if (BLOCK.test(tag)) out.push('\n');
        walk(n);
        if (BLOCK.test(tag)) out.push('\n');
      }
    })(doc.body);
    return out.join('').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // A host a recipient cannot reach: this machine, a private range or a name that only resolves
  // on the sender's own network. An export is for someone else's inbox, so these are dead links.
  var LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[?::1\]?|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|[^/]+\.local)$/i;

  /** True for a URL that only works where it was written. */
  function isLocalUrl(value) {
    var v = String(value || '').trim();
    if (!v || v.indexOf('{{') !== -1 || v.charAt(0) === '#' || /^data:/i.test(v)) return false;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) return true;   // relative: resolved against wherever it was exported
    try { return LOCAL_HOST.test(new URL(v).hostname); } catch (e) { return false; }
  }

  /** What a sender needs to know before pasting: leftovers, unsafe links and the size that clips. */
  function emailReport(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var merges = (String(html).match(/\{\{\s*[A-Za-z0-9_.\-]+\s*\}\}/g) || []).length;
    var images = 0, links = 0, data = 0, local = 0;
    Array.prototype.forEach.call(doc.querySelectorAll('img'), function (img) {
      if (!img.getAttribute('src') || !img.getAttribute('alt')) images++;
      // Gmail blocks a data: image outright, so it is reported even when it has a description.
      if (/^data:/i.test(img.getAttribute('src') || '')) data++;
      if (isLocalUrl(img.getAttribute('src'))) local++;
    });
    Array.prototype.forEach.call(doc.querySelectorAll('a'), function (a) {
      var href = a.getAttribute('href') || '';
      // A merge tag is reported as one above, not as a link with an unusable scheme.
      if (href.indexOf('{{') !== -1) return;
      if (!/^(https?:|mailto:|tel:)/i.test(href)) links++;
      if (isLocalUrl(href)) local++;
    });
    var bytes = typeof Blob === 'function' ? new Blob([html]).size : String(html).length;
    return { merges: merges, images: images, links: links, data: data, local: local, bytes: bytes };
  }

  /**
   * The declarations that cannot be inline: the narrow screen's order and the dark override. The
   * layout classes survive the export for exactly these rules; a client that drops the block still
   * has the desktop inline styles, so the message degrades to the wide layout rather than to nothing.
   */
  /** The dark-client declarations, once per selector a client of that kind understands. */
  function darkRules(p, scope, body) {
    return body + '{background-color:' + p.body + '!important;}'
      + scope + '.ad-mail{background-color:' + p.shell + '!important;border-color:' + p.line + '!important;color:' + p.fg + '!important;}'
      + scope + '.ad-email-card,' + scope + '.ad-email-media{background-color:' + p.card + '!important;border-color:' + p.line + '!important;}'
      + scope + '.ad-mail strong{color:' + p.strong + '!important;}'
      + scope + '.ad-email-footer{color:' + p.muted + '!important;border-top-color:' + p.line + '!important;}';
  }

  function emailCSS(p, withDark) {
    var css = '@media (max-width:600px){'
      + '.ad-email-grid>tbody>tr>td,.ad-email-columns>tbody>tr>td,.ad-email-media{display:block!important;width:100%!important;box-sizing:border-box!important;}'
      + '.ad-email-grid{border-spacing:0!important;}'
      + '.ad-email-grid>tbody>tr>td{padding:12px 0!important;}'
      + '.ad-email-columns>tbody>tr>td{padding:0 0 12px!important;}'
      + '.ad-email-columns>tbody>tr>td+td{padding:12px 0 0!important;border-left:0!important;border-top:1px solid ' + p.line + '!important;}'
      + '.ad-email-media{padding:16px 16px 0!important;}'
      + '}';
    if (withDark) {
      // Three transports: the media query for Apple Mail and clients that follow it, the attribute
      // Outlook.com and the Gmail app add to <html>, and the marker the Gmail app puts before the
      // body. A client that reads none of them keeps the light inline styles.
      var d = paletteOf(true);
      css += '@media (prefers-color-scheme:dark){' + darkRules(d, '', 'body') + '}'
        + darkRules(d, '[data-ogsc] ', '[data-ogsc] body')
        + darkRules(d, 'u + .body ', 'u + .body');
    }
    return css;
  }

  /** A CSV cell, with the spreadsheet formula markers neutralised so a typed value cannot run. */
  function csvCell(value) {
    var v = String(value == null ? '' : value);
    // Excel and Sheets execute a cell that starts with = + - @ (or a tab/CR), even inside quotes,
    // and they trim leading spaces, a BOM and other invisible characters before deciding. The
    // apostrophe has to come before that whitespace, or the value still reaches the formula parser.
    if (/^[\s\uFEFF\u200B-\u200D]*[=+\-@\t\r]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }

  /**
   * The merge tags an email tool needs, with the value typed for each, as CSV rows. After the export
   * the names have to be entered in the sending tool by hand, and this is the list it needs.
   */
  function emailTags(html, values) {
    var v = values || {};
    return placeholdersOf(html).map(function (name) {
      var value = Object.prototype.hasOwnProperty.call(v, name) ? String(v[name]).trim() : '';
      if (!value) value = '{{' + name + '}}';
      return name + ',' + csvCell(value);
    }).join('\n');
  }

  /** RFC 2047, because a header is not UTF-8 even when the body is. */
  function headerValue(text) {
    // A header cannot hold a line break, and a non-ASCII one has to be encoded as a word.
    var value = String(text || 'Email').replace(/[\r\n]+/g, ' ');
    if (!/^[\x20-\x7e]*$/.test(value)) {
      var bytes = new TextEncoder().encode(value), bin = '';
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return '=?UTF-8?B?' + btoa(bin) + '?=';
    }
    return value;
  }

  /** UTF-8 to base64, wrapped at 76 characters as a mail body expects. */
  function base64Body(text) {
    var bytes = new TextEncoder().encode(String(text == null ? '' : text)), bin = '';
    for (var i = 0; i < bytes.length; i += 8192) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(bin).replace(/.{76}/g, '$&\r\n');
  }

  /**
   * A multipart/alternative message. Both parts are base64 so a long inline style cannot push a
   * line past RFC 5322's 998-octet limit, which strict parsers wrap and clients then garble.
   */
  function emlDocument(subjectValue, fallbackName, text, html, meta) {
    var m = meta || {};
    var boundary = 'aurora-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
    function part(type, body) {
      return '--' + boundary + '\r\nContent-Type: ' + type + '; charset=utf-8\r\n'
        + 'Content-Transfer-Encoding: base64\r\n\r\n' + base64Body(body) + '\r\n';
    }
    // A Message-ID lets a client thread the copy that arrives back; From and To are only written
    // when the host configured them, because a wrong sender is worse than an absent one.
    var from = String(m.from || '').trim();
    var domain = (from.split('@')[1] || 'auroradocs.local').replace(/[^A-Za-z0-9.-]/g, '') || 'auroradocs.local';
    var headers = [];
    if (from) headers.push('From: ' + headerValue(from));
    if (m.to) headers.push('To: ' + headerValue(String(m.to)));
    headers.push('Subject: ' + headerValue(subjectValue || fallbackName || 'Email'));
    headers.push('Date: ' + new Date().toUTCString());
    headers.push('Message-ID: <' + boundary + '@' + domain + '>');
    headers.push('MIME-Version: 1.0');
    if (m.lang) headers.push('Content-Language: ' + String(m.lang).replace(/[^A-Za-z-]/g, '').toLowerCase());
    headers.push('Content-Type: multipart/alternative; boundary="' + boundary + '"');
    return headers.join('\r\n') + '\r\n\r\n'
      + part('text/plain', text) + part('text/html', html)
      + '--' + boundary + '--\r\n';
  }

  /** Perceived brightness of a hex colour, for the contrast ratio below. */
  function luminance(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return 0;
    function channel(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  }

  /** WCAG contrast between two hex colours, 1 to 21. */
  function contrastRatio(a, b) {
    var hi = Math.max(luminance(a), luminance(b)), lo = Math.min(luminance(a), luminance(b));
    return (hi + 0.05) / (lo + 0.05);
  }

  /** A complete document to paste into a newsletter tool, not an editor insertion. */
  function emailDocument(html, name, opts) {
    var o = opts || {};
    var pal = paletteOf(o.dark, o.palette);
    // A German editor on an English page still writes a German message, so the editor's language
    // wins over the page's when the dialog passes it.
    var lang = o.lang || (document.documentElement && document.documentElement.lang) || 'en';
    var title = o.subject ? String(o.subject) : (name || 'Email');
    // The invisible filler after the preview text stops the client from pulling the first body line
    // into the inbox list beside it.
    var preheader = o.preheader ? '<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">'
      + escapeHTML(o.preheader) + new Array(61).join('&#8203;&nbsp;') + '</div>\n' : '';
    return '<!doctype html>\n<html lang="' + escapeHTML(lang) + '">\n<head>\n'
      + '<meta charset="utf-8">\n'
      + '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
      + '<meta name="color-scheme" content="light dark">\n'
      + '<meta name="supported-color-schemes" content="light dark">\n'
      + '<meta name="x-apple-disable-message-reformatting">\n'
      + '<title>' + escapeHTML(title) + '</title>\n'
      + '<style>\n' + emailCSS(pal, !o.dark) + '\n</style>\n'
      + '</head>\n<body class="body" style="margin:0;padding:0;background-color:' + pal.body + ';">\n'
      + preheader + emailSafe(html, o) + '\n</body>\n</html>\n';
  }

  /** Only the four email/newsletter layouts have card, media and call-to-action styles to inline. */
  function isEmailLayout(html) {
    return /class="[^"]*\bad-email\b/.test(String(html || ''));
  }

  var SELF_SRC = (document.currentScript && document.currentScript.src) || '';

  AuroraDocs.registerPlugin({
    name: 'templates',
    displayName: 'Templates',
    strings: strings,

    init: function (ed, opts) {
      var t = function (k, v) { return ed.t(k, v); };
      var cfg = Object.assign({ index: 'plugins/templates/content/index.json', base: null, templates: null, mode: 'insert',
        safePreview: false, brandColor: '', emailFrom: '', emailTo: '', emailUrl: '' }, opts || {});
      if (cfg.mode !== 'insert' && cfg.mode !== 'replace') {
        throw new Error('templates.mode must be "insert" or "replace"');
      }
      var indexUrl = cfg.index;
      var templates = null;   // loaded list
      var loading = null;     // the in-flight load, so the list is fetched once

      /**
       * One index entry in the shape the picker uses: the group it belongs to and the subject and
       * preview text its export starts from. An entry without them keeps only the basics.
       */
      /** One language override, with the entry's English values filling anything it leaves out. */
      function langValue(v, base, fallback) {
        return {
          name: v.name || fallback.name,
          subject: v.subject != null ? v.subject : fallback.subject,
          preheader: v.preheader != null ? v.preheader : fallback.preheader,
          file: v.file ? (base ? resolveUrl(base, v.file) : v.file) : fallback.file,
          thumb: v.thumb ? (base ? resolveUrl(base, v.thumb) : v.thumb) : fallback.thumb
        };
      }

      function normalise(x, base, thumb) {
        var file = base ? resolveUrl(base, x.file) : x.file;
        // A language may rename the tile, translate its subject and preview text, and name its own
        // body and thumbnail. A field it leaves out falls back to the English entry, not to a blank.
        var tpl = { id: x.id || x.name, name: x.name, kind: x.kind === 'email' ? 'email' : 'document',
          subject: x.subject || '', preheader: x.preheader || '', lang: {},
          thumb: thumb || '', file: file };
        Object.keys(x.lang || {}).forEach(function (code) {
          var v = x.lang[code];
          if (v && typeof v === 'object') tpl.lang[String(code).toLowerCase()] = langValue(v, base, tpl);
        });
        return tpl;
      }

      /** The editor's own language, which decides which entry and body the picker uses. */
      function pageLang() {
        var lang = (ed.options && ed.options.lang) ||
          (document.documentElement && document.documentElement.lang) || 'en';
        return String(lang).toLowerCase().replace(/_/g, '-');
      }

      /** The override for a language, trying the full tag before its base (de-AT, then de). */
      function langEntry(tpl, tag) {
        var map = tpl.lang || {}, keys = [tag, tag.split('-')[0]];
        for (var i = 0; i < keys.length; i++) {
          if (Object.prototype.hasOwnProperty.call(map, keys[i])) {
            return { code: keys[i], value: map[keys[i]] };
          }
        }
        return null;
      }

      /**
       * One entry resolved for the editor's language: its name, body, thumbnail and starting subject.
       * A template without an override for that language keeps English, and `localised` says so, so
       * the picker can warn instead of letting the English body look like a bug.
       */
      function forLang(tpl) {
        var tag = pageLang(), hit = langEntry(tpl, tag), v = hit && hit.value;
        return {
          id: tpl.id, kind: tpl.kind, thumb: v ? v.thumb : tpl.thumb,
          name: v ? v.name : tpl.name,
          file: v ? v.file : tpl.file,
          subject: v ? v.subject : tpl.subject,
          preheader: v ? v.preheader : tpl.preheader,
          code: hit ? hit.code : 'en',
          localised: !!v || tag.split('-')[0] === 'en'
        };
      }

      var langFiles = Object.create(null);   // languages whose sibling index was already read

      /**
       * Merges `index.<lang>.json` beside the index, where a content folder keeps its translations,
       * so the list German readers see does not make the English index grow with every language.
       * A folder without the file keeps the English entries; an inline `lang` map still works.
       */
      function withLanguage(list) {
        var code = pageLang().split('-')[0];
        if (code === 'en' || langFiles[code]) return Promise.resolve(list);
        var url = indexUrl.replace(/index\.json(\?.*)?$/i, 'index.' + code + '.json');
        if (url === indexUrl) { langFiles[code] = true; return Promise.resolve(list); }
        return fetch(url, { credentials: 'same-origin', cache: 'no-cache' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .catch(function () { return null; })
          .then(function (map) {
            langFiles[code] = true;
            if (!map || typeof map !== 'object' || Array.isArray(map)) return list;
            var base = cfg.base || indexUrl;
            list.forEach(function (tpl) {
              var v = map[tpl.id];
              if (v && typeof v === 'object') tpl.lang[code] = langValue(v, base, tpl);
            });
            return list;
          });
      }

      /** Loads the template list once, from an inline array or the index file. */
      function loadTemplates(force) {
        if (templates && !force) return Promise.resolve(templates);
        if (loading && !force) return loading;
        if (Array.isArray(cfg.templates)) {
          templates = cfg.templates.map(function (x) { return normalise(x, '', x.thumb); });
          return Promise.resolve(templates);
        }
        // Revalidate rather than trust an HTTP cache entry: a template added to the list since
        // the last visit must be there the next time the picker opens.
        loading = fetch(indexUrl, { credentials: 'same-origin', cache: 'no-cache' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) {
            if (!Array.isArray(list)) throw new Error('index is not a list');
            var base = cfg.base || indexUrl;
            templates = list.filter(function (x) { return x && x.file && x.name; }).map(function (x) {
              return normalise(x, base, x.thumb ? resolveUrl(base, x.thumb) : '');
            });
            return withLanguage(templates);
          })
          .catch(function (e) { loading = null; throw e; });
        return loading;
      }

      /** Fetches one template's HTML, in the editor's language when the entry carries one. */
      function loadFile(tpl) {
        return fetch(forLang(tpl).file, { credentials: 'same-origin', cache: 'no-cache' }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        });
      }

      /** The email block under the caret, or the first one in the document. */
      function emailBlock(editor) {
        var range = editor._currentRange && editor._currentRange();
        var node = range && range.commonAncestorContainer;
        if (node && node.nodeType !== 1) node = node.parentElement;
        var hit = node && node.closest ? node.closest('.ad-email') : null;
        return hit || editor.editable.querySelector('.ad-email');
      }

      ed.addCommand({
        name: 'templates', label: 'templatesBtn', group: 'plugin',
        run: function (editor) { editor.openModal('templates', { title: 'templatesTitle' }); }
      });

      // An email layout can be exported after it has been edited in the document, not only from the
      // picker: the picker knows the placeholders, the editor knows the final words.
      ed.addCommand({
        name: 'templatesEmailExport', label: 'templatesEmail', group: 'plugin',
        enabled: function (editor) { return !!emailBlock(editor); },
        run: function (editor) {
          var blocks = Array.prototype.slice.call(editor.editable.querySelectorAll('.ad-email'));
          if (!blocks.length) { editor.notify(t('templatesEmailNone'), 'error'); return; }
          var title = document.title || t('templatesTitle');
          // A document can hold more than one layout; exporting the first without saying so is how
          // the wrong newsletter gets sent, so every block is offered by name. A block inserted
          // from a template keeps its own name and copy, so a German receipt stays "Beleg".
          var seen = {};
          var layouts = blocks.map(function (block, i) {
            var own = block.getAttribute('data-ad-name') || '';
            var base = own || title;
            seen[base] = (seen[base] || 0) + 1;
            var name = seen[base] > 1 ? base + ' ' + seen[base]
              : (own || blocks.length === 1 ? base : base + ' ' + (i + 1));
            return {
              name: name, html: block.outerHTML, el: block,
              subject: block.getAttribute('data-ad-subject') || '',
              preheader: block.getAttribute('data-ad-preheader') || ''
            };
          });
          openEmailModal({ title: 'templatesEmailTitle', layouts: layouts });
        }
      });

      // Modal: a thumbnail picker first, then a form for the chosen template's placeholders.
      ed.registerModal('templates', function (api) {
        var body = api.body, foot = api.foot, editor = api.editor;
        var status = make('p', { class: 'aurora-tpl-status', role: 'status' });
        var langNote = make('p', { class: 'aurora-tpl-note', text: t('templatesEnglishNote'), hidden: 'hidden' });
        var grid = make('div', { class: 'aurora-tpl-grid' });
        var form = make('div', { class: 'aurora-tpl-form', hidden: 'hidden' });
        var search = make('input', { type: 'search', class: 'aurora-tpl-search',
          'aria-label': t('templatesSearch'), placeholder: t('templatesSearch'), hidden: 'hidden' });
        body.appendChild(status);
        body.appendChild(search);
        body.appendChild(langNote);
        body.appendChild(grid);
        body.appendChild(form);

        var kit = AuroraDocs.dialog;
        var back = kit.button('secondary', t('templatesBack'));
        back.hidden = true;
        var cancel = kit.button('secondary', t('cancel'));
        var primary = kit.button('primary', t('templatesInsert'));
        primary.hidden = true;
        // The email layouts can also leave the editor: a newsletter tool wants their styles inline.
        var emailBtn = kit.button('secondary', t('templatesEmail'));
        emailBtn.hidden = true;
        cancel.addEventListener('click', api.close);
        back.addEventListener('click', showPicker);
        primary.addEventListener('click', insertFilled);
        emailBtn.addEventListener('click', openEmailExport);
        foot.appendChild(back); foot.appendChild(cancel); foot.appendChild(emailBtn); foot.appendChild(primary);

        var current = null;     // the chosen template
        var currentHTML = '';   // its source, held while the form is open
        var fields = {};        // placeholder name -> input
        // The filled layout is drawn under the fields, so a wrong image path or link is visible
        // before Insert rather than after it. With safePreview the layout is isolated in a
        // sandboxed iframe: untrusted template markup cannot run script in the editor's origin.
        var live = cfg.safePreview
          ? make('iframe', {
            class: 'aurora-tpl-live aurora-tpl-live-safe', sandbox: true,
            title: t('templatesEmailPreview'), 'aria-label': t('templatesEmailPreview'),
            style: { display: 'block', width: '100%', height: '240px', minHeight: '160px', padding: '0',
              maxHeight: 'none', border: '1px solid var(--aurora-border)', borderRadius: '8px',
              background: 'var(--aurora-bg)' }
          })
          : make('div', { class: 'aurora-tpl-live aurora-render', 'aria-live': 'off' });
        function syncLive() {
          if (form.hidden || !currentHTML) return;
          var filled = fill(currentHTML, valuesOf());
          if (cfg.safePreview) {
            live.srcdoc = '<!doctype html><html><head><meta charset="utf-8">'
              + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: https: http:; style-src \'unsafe-inline\'; font-src data: https:;">'
              + '<style>body{margin:12px;font:14px/1.5 system-ui,sans-serif;color:#1d1f23;background:#fff;}img{max-width:100%;height:auto;}</style>'
              + '</head><body>' + filled + '</body></html>';
          } else {
            live.innerHTML = filled;
          }
        }
        form.addEventListener('input', syncLive);
        form.addEventListener('change', syncLive);

        function visibleTiles() {
          return Array.prototype.slice.call(grid.querySelectorAll('.aurora-tpl-tile'))
            .filter(function (el) { return !el.hidden; });
        }

        /** Filters the tiles by the search box and announces an empty result in the status line. */
        function filterTiles() {
          var q = search.value.trim().toLowerCase(), shown = 0;
          Array.prototype.forEach.call(grid.querySelectorAll('.aurora-tpl-tile'), function (el) {
            var hit = !q || (el.getAttribute('aria-label') || '').toLowerCase().indexOf(q) !== -1;
            el.hidden = !hit;
            if (hit) shown++;
          });
          if (q && !shown) status.textContent = t('templatesNoMatches');
          else if (status.textContent === t('templatesNoMatches')) status.textContent = '';
          // A heading with nothing under it is noise, so a group disappears with its last tile.
          Array.prototype.forEach.call(grid.querySelectorAll('.aurora-tpl-section'), function (box) {
            box.hidden = !box.querySelector('.aurora-tpl-tile:not([hidden])');
          });
        }

        search.addEventListener('input', filterTiles);
        // Arrow keys walk the thumbnail grid: left/right by one tile, up/down by a row.
        grid.addEventListener('keydown', function (e) {
          var keys = ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'];
          if (keys.indexOf(e.key) === -1) return;
          var tiles = visibleTiles();
          if (!tiles.length) return;
          var i = tiles.indexOf(document.activeElement);
          if (i === -1) i = 0;
          var cols = tiles.filter(function (el) { return el.offsetTop === tiles[0].offsetTop; }).length || 1;
          var next = i;
          if (e.key === 'ArrowRight') next = i + 1;
          else if (e.key === 'ArrowLeft') next = i - 1;
          else if (e.key === 'ArrowDown') next = i + cols;
          else if (e.key === 'ArrowUp') next = i - cols;
          else if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = tiles.length - 1;
          e.preventDefault();
          tiles[Math.max(0, Math.min(tiles.length - 1, next))].focus();
        });

        function showPicker() {
          current = null; form.hidden = true; form.textContent = ''; fields = {};
          grid.hidden = false; back.hidden = true; primary.hidden = true; emailBtn.hidden = true;
          status.textContent = ''; search.value = ''; search.hidden = true;
          // Re-read the index on every open (force), so a template added since the last visit is
          // in the list instead of the copy the plugin loaded earlier in this page.
          loadTemplates(true).then(function (list) {
            grid.textContent = '';
            if (!list.length) { status.textContent = t('templatesEmpty'); return; }
            var email = list.filter(function (tpl) { return tpl.kind === 'email'; });
            var docs = list.filter(function (tpl) { return tpl.kind !== 'email'; });
            if (docs.length) grid.appendChild(section(t('templatesGroupDocs'), docs));
            if (email.length) grid.appendChild(section(t('templatesGroupEmail'), email));
            search.hidden = list.length < 4;
            // The list itself says nothing about language: the chosen entry does, once it is open.
            langNote.hidden = true;
            filterTiles();
          }).catch(function () { status.textContent = t('templatesLoadError'); });
        }

        function tile(tpl) {
          var local = forLang(tpl);
          var label = local.name + (local.code !== 'en' ? ' (' + local.code.toUpperCase() + ')' : '');
          var btn = make('button', { type: 'button', class: 'aurora-tpl-tile', 'aria-label': label, title: local.name });
          var img = local.thumb ? make('img', { src: local.thumb, alt: '', loading: 'lazy' })
                              : make('span', { class: 'aurora-tpl-noimg', 'aria-hidden': 'true', text: '📄' });
          btn.appendChild(img);
          btn.appendChild(make('span', { class: 'aurora-tpl-name', text: local.name }));
          // A localised tile says so on its face; a mixed custom index otherwise gives no clue
          // which body a click will insert.
          if (local.code !== 'en') {
            btn.appendChild(make('span', { class: 'aurora-tpl-lang', 'aria-hidden': 'true', text: local.code.toUpperCase() }));
          }
          btn.addEventListener('click', function () { choose(tpl); });
          return btn;
        }

        /** One heading and its tiles; display:contents keeps the grid columns intact. */
        function section(label, items) {
          var box = make('div', { class: 'aurora-tpl-section' });
          box.appendChild(make('h3', { class: 'aurora-tpl-group', text: label }));
          items.forEach(function (tpl) { box.appendChild(tile(tpl)); });
          return box;
        }

        /** Loads the chosen template and switches the dialog to its placeholder form. */
        function choose(tpl) {
          status.textContent = '';
          loadFile(tpl).then(function (html) {
            current = forLang(tpl); currentHTML = html;
            // A template with no body for this language (a custom index entry, or a document
            // layout nobody translated) says so here, where it is about to be inserted.
            langNote.hidden = current.localised;
            showForm(placeholdersOf(html));
          }).catch(function () { status.textContent = t('templatesFileError'); });
        }

        function showForm(names) {
          grid.hidden = true; grid.textContent = ''; form.hidden = false; form.textContent = '';
          search.hidden = true;
          back.hidden = false; primary.hidden = false;
          emailBtn.hidden = !isEmailLayout(currentHTML);
          fields = {};
          if (!names.length) {
            status.textContent = t('templatesNoPlaceholders');
            return;
          }
          form.appendChild(modeChoice());
          names.forEach(function (name) {
            // Date and date-time names get a native picker; other names get a text box.
            var fieldKey = 'fieldLabel_' + name;
            var labelText = ed.t(fieldKey) !== fieldKey ? ed.t(fieldKey) : humanize(name);
            var built = window.AuroraFields.build(name, labelText);
            // Image placeholders can take a path from the file manager instead of a typed URL.
            // Without AuroraFM the text box stays, so a page without the manager still works.
            if (IMAGE_FIELD.test(name) && window.AuroraFM && typeof window.AuroraFM.open === 'function') {
              var control = built.label.querySelector('.aurora-field-control') || built.label;
              control.classList.add('aurora-tpl-image');
              var preview = make('img', { class: 'aurora-tpl-preview', alt: '', hidden: 'hidden' });
              var clear = make('button', { type: 'button', class: 'aurora-tpl-clear', text: '×',
                'aria-label': t('templatesRemoveImage'), title: t('templatesRemoveImage'), hidden: 'hidden' });
              var pick = AuroraDocs.dialog.button('secondary', t('templatesChooseImage'));
              // Show what the path points at, so a wrong pick is visible before Insert rather than
              // after. Only the URL shapes an image can safely take are previewed.
              function syncPreview() {
                var v = built.input.value.trim();
                var show = /^(https?:|\/|data:image\/)/i.test(v);
                preview.hidden = !show;
                clear.hidden = !show;
                if (show) preview.src = v; else preview.removeAttribute('src');
              }
              function setImage(url) {
                built.input.value = url;
                built.input.dispatchEvent(new Event('input', { bubbles: true }));
                built.input.focus();
                syncPreview();
              }
              built.input.addEventListener('input', syncPreview);
              clear.addEventListener('click', function () { setImage(''); });
              pick.addEventListener('click', function () {
                ed.openFileManager({ mode: 'image', onPick: function (url, asset) {
                  if (!url) return;
                  setImage(url);
                  // The picked asset carries its own description, and the template has a matching
                  // alt field when it wants one: fill it rather than asking for it twice.
                  var alt = fields[name + '_alt'] || fields[name.replace(IMAGE_FIELD, '$1alt')];
                  if (alt && asset && asset.alt) {
                    alt.value = asset.alt;
                    alt.dispatchEvent(new Event('input', { bubbles: true }));
                  }
                  // An email image should be an asset the author owns: a stock or Commons URL can
                  // be rate-limited, rewritten or blocked by the client that renders the mail.
                  if (asset && asset.provider && asset.provider !== 'local') ed.notify(t('templatesExternalImage'));
                } });
              });
              control.appendChild(preview);
              control.appendChild(pick);
              control.appendChild(clear);
              syncPreview();
            }
            form.appendChild(built.label);
            fields[name] = built.input;
          });
          form.appendChild(live);
          syncLive();
          var first = form.querySelector('input'); if (first) first.focus();
        }

        /** Insert or Replace, as two radio buttons. The plugin's configured mode is the default. */
        var chosenMode = cfg.mode;
        function modeChoice() {
          var group = make('fieldset', { class: 'aurora-tpl-mode' });
          group.appendChild(make('legend', { text: t('templatesActionLabel') }));
          // One number for the whole group, so both radios share a name and only one can be selected.
          var n = ++modeCount;
          [['insert', 'templatesModeInsert'], ['replace', 'templatesModeReplace']].forEach(function (pair) {
            var id = 'aurora-tpl-mode-' + pair[0] + '-' + n;
            var input = make('input', { type: 'radio', name: 'aurora-tpl-mode-' + n, id: id, value: pair[0] });
            if (chosenMode === pair[0]) input.checked = true;
            input.addEventListener('change', function () { if (input.checked) chosenMode = pair[0]; });
            var label = make('label', { 'for': id, text: t(pair[1]) });
            group.appendChild(make('div', { class: 'aurora-tpl-mode-opt' }, [input, label]));
          });
          return group;
        }
        var modeCount = 0;

        /** What the form holds, by placeholder name. */
        function valuesOf() {
          var values = {};
          Object.keys(fields).forEach(function (name) {
            values[name] = window.AuroraFields.valueOf(fields[name]);
          });
          return values;
        }

        /** The chosen template with the form's values filled in, escaped. */
        function filledHTML(keepEmpty) {
          var values = valuesOf();
          // An empty field keeps its merge tag on the way out, so a blank image source or link
          // never ships and the newsletter tool can fill it per recipient.
          if (keepEmpty) Object.keys(values).forEach(function (name) {
            if (!String(values[name]).trim()) values[name] = '{{' + name + '}}';
          });
          return fill(currentHTML, values);
        }

        /** Shows the filled layout as an inline-styled document to copy into a newsletter tool. */
        function openEmailExport() {
          if (!current) return;
          openEmailModal({ title: 'templatesEmailTitle',
            html: filledHTML(true), name: current.name, subject: current.subject,
            preheader: current.preheader, values: valuesOf(), source: currentHTML });
        }

        /** Fills the template from the form and inserts it at the caret. */
        function insertFilled() {
          if (!current) return;
          // The layout carries its template's name, subject, preview text and language, so the
          // toolbar export after insertion is as localised as the picker that inserted it.
          var html = stampIdentity(filledHTML(), {
            name: current.name, lang: current.code, subject: current.subject, preheader: current.preheader
          });
          if (chosenMode === 'replace') {
            // Replace the whole document. setHTML keeps it undoable and marks it dirty.
            editor.setHTML(editor.sanitize(html));
          } else {
            editor._restoreRange();
            editor.insertHTML(html);
          }
          editor.notify(t('templatesInserted'), 'ok');
          api.close();
        }

        showPicker();
      });

      // Identity attributes are trusted by the export command. Strip them from pasted markup, so
      // a page copied from elsewhere cannot choose this document's subject or layout name.
      if (typeof ed.addPasteHandler === 'function') {
        ed.addPasteHandler(function (ctx) {
          if (!ctx || !ctx.html) return;
          var doc = new DOMParser().parseFromString('<div>' + ctx.html + '</div>', 'text/html');
          Array.prototype.forEach.call(doc.querySelectorAll('[data-ad-name], [data-ad-subject], [data-ad-preheader], [data-ad-lang]'), function (el) {
            ['data-ad-name', 'data-ad-subject', 'data-ad-preheader', 'data-ad-lang'].forEach(function (name) {
              el.removeAttribute(name);
            });
          });
          ctx.html = doc.body.firstElementChild ? doc.body.firstElementChild.innerHTML : '';
        });
      }

      var emailDialog = false;   // the dialog is registered once per editor

      function withVersion(url) {
        var version = AuroraDocs.VERSION || '';
        if (!version || /[?&]v=/.test(url)) return url;
        return url + (url.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(version);
      }

      /** The configured chunk URL, or the chunk beside this plugin file. */
      function emailModuleUrl() {
        if (cfg.emailUrl) return withVersion(String(cfg.emailUrl));
        if (!SELF_SRC) return '';
        var minified = /\.min\.js(?:[?#]|$)/i.test(SELF_SRC);
        var file = minified ? 'templates-email.min.js' : 'templates-email.js';
        var url = SELF_SRC.replace(/aurora-templates(?:\.min)?(?:\.esm)?\.js(?:[?#].*)?$/i, file);
        return url === SELF_SRC ? '' : withVersion(url);
      }

      /** Loads the export dialog the first time someone asks for Email HTML. */
      function loadEmailModule() {
        return AuroraDocs.loadChunk(emailModuleUrl(), 'AuroraTemplatesEmail');
      }

      /** Opens the export dialog, loading and registering its code on first use. */
      function openEmailModal(opts) {
        loadEmailModule().then(function (mod) {
          if (!emailDialog) {
            mod.register(ed, { make: make, pageLang: pageLang,
              emailDocument: emailDocument, emailText: emailText, emailTags: emailTags,
              emailReport: emailReport, emlDocument: emlDocument, contrastRatio: contrastRatio,
              emailFrom: cfg.emailFrom || '', emailTo: cfg.emailTo || '', brandColor: cfg.brandColor || '' });
            emailDialog = true;
          }
          ed.openModal('templates-email', Object.assign({ title: 'templatesEmailTitle' }, opts || {}));
        }).catch(function () { ed.notify(t('templatesEmailLoadError'), 'error'); });
      }

      return {
        /** Public: opens the picker, or inserts a template directly by its id. */
        open: function () { ed.openModal('templates', { title: 'templatesTitle' }); },
        list: function () { return loadTemplates(); },
        /** Fills a template string from values without opening the dialog. */
        fill: fill,
        placeholders: placeholdersOf,
        /** A filled layout as a complete document with its styles inline, for an email tool. */
        emailHTML: emailDocument,
        /**
         * The palette a theme's export uses, as the declarations each part of a layout receives.
         * A caller can pass its own brand colours; only plain hex values are taken.
         */
        emailStyles: function (theme, overrides) {
          return styleMaps(paletteOf(theme === 'dark', overrides));
        },
        /** The text-only part of an email, for the plain-text copy. */
        emailText: emailText,
        /** A complete .eml message, with both parts base64-encoded. */
        emailEML: function (html, subject, text) {
          return emlDocument(subject, 'Email', text || emailText(html), html);
        },
        /** The merge tags in a template as CSV rows, with the value typed for each. */
        emailTags: emailTags,
        /** Leftover merge tags, unsafe links and the byte size of an exported document. */
        emailReport: emailReport,
        /** The `ad-` classes the email export styles; a check keeps this in step with the CSS. */
        emailClasses: EMAIL_CLASSES
      };
    }
  });

  /** "customer_name" -> "Customer name". */
  function humanize(name) {
    var s = name.replace(/[._\-]+/g, ' ').trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : name;
  }

  /** The core's element builder; the export chunk receives it as `make`. */
  function make(tag, attrs, children) {
    return AuroraDocs.make(tag, attrs, children);
  }
})(window.AuroraDocs);
