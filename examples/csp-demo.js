/* The CSP example page's own setup. It is an external file because the page's policy forbids
 * inline scripts. This is demo glue, not part of the editor, so build-core.js excludes it. */
(function () {
  'use strict';
  AuroraDocs.create('#editor', {
    iconPath: '../icons/',
    langPath: '../lang/',
    minHeight: '180px',
    placeholder: 'Write something under CSP…'
  }).then(function (editor) {
    editor.focus();
  });
})();
