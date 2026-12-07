/* AuroraDocs custom element: <aurora-docs> for pages that do not use React.
 *
 *   <script src="/dist/auroradocs.min.js"></script>
 *   <script src="/adapters/element.js"></script>
 *   <aurora-docs id="doc" content="<p>Hello</p>" placeholder="Start writing"></aurora-docs>
 *
 *   const el = document.querySelector('#doc');
 *   await el.ready;
 *   el.value = '<p>Changed</p>';
 *   el.addEventListener('aurora-change', (e) => console.log(e.detail.html));
 *
 * Attributes: content, placeholder, lang, theme, ribbon, readonly, min-height, icon-path,
 *             lang-path, dialog-form-styles, dialog-engine, id (also used for drafts and
 *             persistence keys).
 * Properties: value, editor, ready (a Promise).
 * Methods: getHTML(), setHTML(html), save().
 * Events: aurora-ready, aurora-change and aurora-save (all bubble).
 */
(function (global) {
  'use strict';

  var AuroraDocs = global.AuroraDocs;
  if (!AuroraDocs) throw new Error('aurora element: load dist/auroradocs.js first');

  var attr = function (el, name) { return el.getAttribute(name); };
  // A boolean attribute counts as off only when it says so: readonly="false" is not read-only.
  var enabled = function (el, name) { return el.hasAttribute(name) && attr(el, name) !== 'false'; };

  // Dialog options set as attributes. Both are optional, and an empty object is not passed on.
  function dialogOptions(el) {
    var dialog = {};
    if (attr(el, 'dialog-form-styles')) dialog.formStyles = attr(el, 'dialog-form-styles');
    if (attr(el, 'dialog-engine')) dialog.engine = attr(el, 'dialog-engine');
    return dialog.formStyles || dialog.engine ? dialog : null;
  }

  // Icons and language files sit beside adapters/ in this project, so the defaults are resolved
  // from this file's own URL: an element on a page in any folder still finds them. The icon-path
  // and lang-path attributes override both.
  var self = document.currentScript && document.currentScript.src;
  var assets = self ? new URL('../', self).href : '';
  var defaultIconPath = assets + 'icons/';
  var defaultLangPath = assets + 'lang/';

  var AuroraDocsElement = class extends HTMLElement {
    static get observedAttributes() { return ['content', 'readonly', 'theme', 'dialog-form-styles', 'dialog-engine']; }

    constructor() {
      super();
      this._editor = null;
      this._ready = null;
      this._content = null;   // kept so a removed and re-added element gets its text back
    }

    connectedCallback() {
      if (this._editor) return;
      var mount = document.createElement('div');
      mount.className = 'aurora-docs-element';
      while (this.firstChild) mount.appendChild(this.firstChild);   // existing children are the start
      this.appendChild(mount);
      this._ready = AuroraDocs.create(mount, this._options(mount)).then((editor) => {
        this._editor = editor;
        if (enabled(this, 'readonly')) editor.setReadOnly(true);
        editor.on('change', (e) => this._emit('aurora-change', { html: e.html }));
        editor.on('save', (e) => this._emit('aurora-save', { html: e.html }));
        this._emit('aurora-ready', { editor });
        return editor;
      });
    }

    disconnectedCallback() {
      if (this.isConnected) return;   // a moved node is disconnected and reconnected
      if (this._editor) {
        this._content = this._editor.getHTML();
        this._editor.destroy();
        this._editor = null;
        this.replaceChildren();       // the editor's chrome goes with it
      }
      this._ready = null;
    }

    attributeChangedCallback(name, oldValue, newValue) {
      if (!this._editor || oldValue === newValue) return;
      if (name === 'content') this._editor.setHTML(newValue || '');
      else if (name === 'readonly') this._editor.setReadOnly(enabled(this, 'readonly'));
      else if (name === 'theme') this._editor.setTheme(newValue || 'light');
      else if (name === 'dialog-form-styles' || name === 'dialog-engine') {
        // Applies to dialogs opened from now on; one already open keeps the options it was built with.
        var key = name === 'dialog-form-styles' ? 'formStyles' : 'engine';
        var next = Object.assign({}, this._editor.options.dialog);
        if (newValue == null) delete next[key]; else next[key] = newValue;
        this._editor.options.dialog = next;
      }
    }

    _options(mount) {
      var opts = {
        initialContent: attr(this, 'content') || this._content || mount.innerHTML,
        placeholder: attr(this, 'placeholder') || '',
        lang: attr(this, 'lang') || 'en',
        theme: attr(this, 'theme') || 'light',
        ribbon: enabled(this, 'ribbon'),
        iconPath: attr(this, 'icon-path') || defaultIconPath,
        langPath: attr(this, 'lang-path') || defaultLangPath
      };
      if (attr(this, 'id')) opts.id = attr(this, 'id');
      if (attr(this, 'min-height')) opts.minHeight = attr(this, 'min-height');
      var dialog = dialogOptions(this);
      if (dialog) opts.dialog = dialog;
      return opts;
    }

    _emit(type, detail) {
      this.dispatchEvent(new CustomEvent(type, { bubbles: true, detail: detail }));
    }

    get ready() { return this._ready || Promise.resolve(this._editor); }
    get editor() { return this._editor; }

    get value() { return this._editor ? this._editor.getHTML() : attr(this, 'content') || this._content || ''; }
    set value(html) {
      var next = String(html == null ? '' : html);
      if (this._editor) this._editor.setHTML(next);
      else this.setAttribute('content', next);
    }

    getHTML() { return this.value; }
    setHTML(html) { this.value = html; return this; }
    save() { return this._editor ? this._editor.save() : Promise.reject(new Error('aurora-docs: not ready')); }
  };

  AuroraDocs.AuroraDocsElement = AuroraDocsElement;

  // A custom element constructor can only be registered once, so a second tag name gets a subclass.
  AuroraDocs.defineElement = function (name) {
    var tag = name || 'aurora-docs';
    if (!global.customElements || global.customElements.get(tag)) return tag;
    var Ctor = tag === 'aurora-docs' ? AuroraDocsElement : class extends AuroraDocsElement {};
    global.customElements.define(tag, Ctor);
    return tag;
  };

  if (global.customElements && !global.customElements.get('aurora-docs')) AuroraDocs.defineElement('aurora-docs');
})(window);
