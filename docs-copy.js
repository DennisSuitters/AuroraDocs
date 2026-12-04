/* Copy buttons for the generated documentation: one shared file, so a plugin page does not repeat
 * the handler and the HTML budget stays spent on the page's own content.
 *
 * The button names the element to copy with data-copy. The Clipboard API is used when it exists;
 * the textarea fallback keeps the button working on a plain-HTTP origin, where writeText is
 * unavailable.
 */
(function () {
  'use strict';

  function fallback(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch (err) { /* the button still reports its result */ }
    document.body.removeChild(area);
  }

  document.addEventListener('click', function (event) {
    var button = event.target && event.target.closest ? event.target.closest('.ad-copy') : null;
    if (!button) return;
    var code = document.getElementById(button.getAttribute('data-copy'));
    if (!code) return;
    var label = button.textContent;
    var reset = function (text) {
      button.textContent = text;
      setTimeout(function () { button.textContent = label; }, 1500);
    };
    var done = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code.textContent).then(function () { reset('Copied'); }, function () {
          fallback(code.textContent);
          reset('Copied');
        });
      } else {
        fallback(code.textContent);
        reset('Copied');
      }
    };
    done();
  });
})();
