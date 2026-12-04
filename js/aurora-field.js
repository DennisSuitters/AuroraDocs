/* Shared form-field helper for the template and snippet forms.
 *
 * A placeholder name picks the input type:
 *   {{date}}       a date picker        value: YYYY-MM-DD
 *   {{date_time}}  a date-and-time picker value: YYYY-MM-DD HH:MM
 *   anything else  a text box
 *
 * The browser's own picker is used, so there is no date library to load. The value is read
 * back as text and escaped like any other field, so it is safe in the saved HTML.
 *
 * Exposes AuroraFields.build(name, labelText) -> { label, input }, and
 * AuroraFields.valueOf(input) -> the value in the stored format.
 */
(function (global) {
  'use strict';

  var DATE_NAMES = { date: 'date' };
  var DATETIME_NAMES = { date_time: 'datetime-local' };

  // Date formats offered in the dropdown. The picker always reads YYYY-MM-DD; the chosen format is
  // applied when the value is stored. The first entry is the default.
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  var FORMATS = {
    'month-name': { label: '14 November 2026', fmt: function (y, m, d) { return d + ' ' + MONTHS[m - 1] + ' ' + y; } },
    'day-first':  { label: '14/11/2026', fmt: function (y, m, d) { return pad(d) + '/' + pad(m) + '/' + y; } },
    'iso':        { label: '2026-11-14', fmt: function (y, m, d) { return y + '-' + pad(m) + '-' + pad(d); } }
  };
  var DEFAULT_FORMAT = 'month-name';

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Turn a picker value (YYYY-MM-DD, optional " HH:MM") into the chosen format. Empty stays empty.
  function formatDate(value, formatKey) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?$/.exec(value || '');
    if (!m) return value || '';
    var f = FORMATS[formatKey] || FORMATS[DEFAULT_FORMAT];
    var date = f.fmt(Number(m[1]), Number(m[2]), Number(m[3]));
    return m[4] ? date + ' ' + m[4] + ':' + m[5] : date;
  }

  // The native datetime-local control reports "YYYY-MM-DDTHH:MM"; store it as "YYYY-MM-DD HH:MM".
  // Date-only and date-time inputs then go through the chosen format.
  function valueOf(input) {
    var v = input.value || '';
    if (input.type === 'datetime-local') v = v.replace('T', ' ');
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = input.parentNode && input.parentNode.querySelector('select[data-date-format]');
      return formatDate(v, sel ? sel.value : DEFAULT_FORMAT);
    }
    return v;
  }

  // Build the label and input for one placeholder. The caller places them in its own form.
  function build(name, labelText) {
    var input;
    var label = document.createElement('label');
    label.className = 'aurora-field';
    var span = document.createElement('span');
    span.textContent = labelText;
    label.appendChild(span);
    if (Object.prototype.hasOwnProperty.call(DATE_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'date';
    } else if (Object.prototype.hasOwnProperty.call(DATETIME_NAMES, name)) {
      input = document.createElement('input');
      input.type = 'datetime-local';
    } else {
      input = document.createElement('input');
      input.type = 'text';
    }
    input.setAttribute('data-placeholder', name);
    input.setAttribute('aria-label', labelText);
    // The picker and its format dropdown share one container, so the field grid sees two children
    // (label text and control) and the pair stays on one row.
    var control = document.createElement('span');
    control.className = 'aurora-field-control';
    control.appendChild(input);
    label.appendChild(control);
    // Date and date-time fields get a format dropdown beside the picker.
    if (input.type === 'date' || input.type === 'datetime-local') {
      var sel = document.createElement('select');
      sel.setAttribute('data-date-format', '');
      sel.setAttribute('aria-label', labelText + ' format');
      Object.keys(FORMATS).forEach(function (key) {
        var o = document.createElement('option');
        o.value = key;
        o.textContent = FORMATS[key].label;
        if (key === DEFAULT_FORMAT) o.selected = true;
        sel.appendChild(o);
      });
      control.appendChild(sel);
    }
    return { label: label, input: input };
  }

  global.AuroraFields = { build: build, valueOf: valueOf, formats: FORMATS, formatDate: formatDate };
})(window);
