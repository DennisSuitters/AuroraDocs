/* AuroraDocs — sanitiser.
 * Parses HTML in an inert <template> (scripts do not run, images do not load),
 * keeps only allowlisted tags and attributes, and rejects dangerous URLs and CSS.
 * Applied to: initial content, setHTML, insertHTML, paste, save output and code view.
 *
 * The policy (tags, attributes, styles, URL schemes, limits) lives in sanitizer/rules.json.
 * build-sanitize.js writes it into the generated block below and into sanitizer/rules.php;
 * edit the JSON and run npm run build, never the block.
 */
(function (AuroraDocs) {
  'use strict';

  /* >>> generated from sanitizer/rules.json by build-sanitize.js — do not edit <<< */
  var RULES = {
    "tags": [
      "p",
      "br",
      "span",
      "div",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "del",
      "ins",
      "sub",
      "sup",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "pre",
      "code",
      "hr",
      "ul",
      "ol",
      "li",
      "a",
      "img",
      "picture",
      "figure",
      "figcaption",
      "video",
      "audio",
      "source",
      "table",
      "caption",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "td",
      "th",
      "colgroup",
      "col"
    ],
    "attrs": {
      "*": [
        "class",
        "style",
        "id",
        "title",
        "dir",
        "lang"
      ],
      "a": [
        "href",
        "target",
        "rel"
      ],
      "img": [
        "src",
        "srcset",
        "sizes",
        "alt",
        "width",
        "height",
        "loading",
        "decoding",
        "data-decorative",
        "data-aurora-slot",
        "data-aurora-no-resize",
        "data-rotate"
      ],
      "video": [
        "src",
        "poster",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload",
        "width",
        "height",
        "playsinline"
      ],
      "audio": [
        "src",
        "controls",
        "autoplay",
        "loop",
        "muted",
        "preload"
      ],
      "source": [
        "src",
        "srcset",
        "sizes",
        "type",
        "media"
      ],
      "ol": [
        "start",
        "type"
      ],
      "li": [
        "value"
      ],
      "td": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "th": [
        "colspan",
        "rowspan",
        "scope"
      ],
      "col": [
        "span"
      ],
      "colgroup": [
        "span"
      ]
    },
    "styles": [
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "text-decoration",
      "text-align",
      "text-decoration-line",
      "width",
      "height",
      "max-width",
      "margin",
      "margin-left",
      "margin-right",
      "margin-top",
      "margin-bottom",
      "padding",
      "padding-left",
      "border",
      "vertical-align",
      "display",
      "float",
      "transform",
      "left",
      "top"
    ],
    "urlAttrs": [
      "href",
      "src",
      "poster"
    ],
    "schemes": {
      "href": "^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)",
      "default": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|bmp)|video/|audio/))",
      "img": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|svg\\+xml|bmp)|video/|audio/))"
    },
    "dropWithContent": "^(script|style|iframe|object|embed|noscript|template|frame|frameset|applet|form|input|button|select|textarea|svg|math|link|meta|base)$",
    "dataAttrPattern": "^data-(mention|mention-id|figure-caption|note)$",
    "classPattern": "^[\\w-]{1,64}$",
    "classPrefixDeny": "aurora-",
    "styleValueDeny": "url\\s*\\(|expression\\s*\\(|javascript:|@import|\\\\",
    "transformPattern": "^rotate\\(\\s*-?\\d{1,3}(\\.\\d+)?deg\\s*\\)$",
    "youtubeEmbed": "^https://www.youtube-nocookie.com/embed/[A-Za-z0-9_-]{11}$",
    "youtubeAttrs": [
      "src",
      "width",
      "height",
      "title",
      "allow",
      "allowfullscreen",
      "frameborder",
      "loading",
      "referrerpolicy"
    ]
  };
  /* <<< generated <<< */

  // A deep copy, so one instance's sanitize overrides cannot change the shared policy.
  var DEFAULT_ALLOWED = {
    tags: RULES.tags.slice(),
    attrs: (function () {
      var out = {};
      Object.keys(RULES.attrs).forEach(function (k) { out[k] = RULES.attrs[k].slice(); });
      return out;
    })(),
    styles: RULES.styles.slice()
  };

  var URL_ATTRS = {};
  RULES.urlAttrs.forEach(function (a) { URL_ATTRS[a] = 1; });

  // data: is limited to image, video and audio. SVG is allowed only as an <img> source: it cannot
  // run in an image, and shipped templates carry an inline SVG logo. A link to an SVG data: URL is
  // refused, because a URL that can be navigated to is the form that matters. Inline <svg> markup is
  // dropped as an active-content vector in every case.
  var SAFE_SCHEME = new RegExp(RULES.schemes.default, 'i');
  var SAFE_SCHEME_IMG = new RegExp(RULES.schemes.img, 'i');
  var DROP_WITH_CONTENT = new RegExp(RULES.dropWithContent, 'i');
  var DATA_ATTR = new RegExp(RULES.dataAttrPattern);
  var CLASS_PATTERN = new RegExp(RULES.classPattern);
  var CLASS_PREFIX_DENY = RULES.classPrefixDeny;
  var STYLE_VALUE_DENY = new RegExp(RULES.styleValueDeny, 'i');
  var TRANSFORM_OK = new RegExp(RULES.transformPattern, 'i');

  function mergeAllowed(custom) {
    if (!custom) return DEFAULT_ALLOWED;
    var out = { tags: DEFAULT_ALLOWED.tags.slice(), attrs: {}, styles: DEFAULT_ALLOWED.styles.slice() };
    Object.keys(DEFAULT_ALLOWED.attrs).forEach(function (k) { out.attrs[k] = DEFAULT_ALLOWED.attrs[k].slice(); });
    if (custom.addTags) out.tags = out.tags.concat(custom.addTags);
    if (custom.removeTags) {
      out.tags = out.tags.filter(function (t) { return custom.removeTags.indexOf(t) < 0; });
      // iframe is special-cased rather than listed, so removing it has to be recorded separately.
      out.noIframes = custom.removeTags.indexOf('iframe') >= 0;
    }
    if (custom.addAttrs) Object.keys(custom.addAttrs).forEach(function (k) {
      out.attrs[k] = (out.attrs[k] || []).concat(custom.addAttrs[k]);
    });
    if (custom.addStyles) out.styles = out.styles.concat(custom.addStyles);
    return out;
  }

  /** True when the URL is safe. allowSvgData is set only for an <img> source (see SAFE_SCHEME_IMG). */
  function safeUrl(value, allowSvgData) {
    var v = String(value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!v) return false;
    if (/^(javascript|vbscript|livescript):/i.test(v)) return false;
    var scheme = allowSvgData ? SAFE_SCHEME_IMG : SAFE_SCHEME;
    if (/^data:/i.test(v)) return scheme.test(v);
    return /^(https?:|mailto:|tel:|sms:|#|\/|\.|[^:]*$)/i.test(v) || scheme.test(v);
  }

  // srcset is a comma-separated list of URLs with descriptors, so safeUrl cannot check it as one
  // string. Each candidate's URL must be relative or http(s): never data:, javascript: or another
  // scheme. A descriptor must be a positive number with w or x, and each may appear once; a list
  // with no useful bound is refused so a pasted attribute cannot make the browser guess.
  // (A data: image still travels through the single src attribute, which safeUrl checks.)
  var MAX_SRCSET_CANDIDATES = 12;
  function safeSrcset(value) {
    var parts = String(value || '').split(',');
    if (parts.length > MAX_SRCSET_CANDIDATES) return false;
    var seen = Object.create(null);
    for (var i = 0; i < parts.length; i++) {
      var tokens = parts[i].trim().split(/\s+/);
      if (!tokens.length || tokens.length > 2) return false;
      var url = tokens[0];
      if (!url || /[\u0000-\u001F\u007F]/.test(url)) return false;
      if (/^data:/i.test(url)) return false;
      if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:/i.test(url)) return false;
      if (tokens.length === 2) {
        var d = tokens[1];
        if (!/^\d+(?:\.\d+)?[wx]$/.test(d) || parseFloat(d) <= 0 || seen[d]) return false;
        seen[d] = true;
      }
    }
    return true;
  }

  function filterStyle(css, allowedProps) {
    var kept = [];
    String(css || '').split(';').forEach(function (decl) {
      var idx = decl.indexOf(':');
      if (idx < 0) return;
      var prop = decl.slice(0, idx).trim().toLowerCase();
      var val = decl.slice(idx + 1).trim();
      if (allowedProps.indexOf(prop) < 0) return;
      // no url(), expression(), or escapes that could hide them
      if (STYLE_VALUE_DENY.test(val)) return;
      if (!val) return;
      // transform is kept only as one rotate(<angle>) with a plain number and deg, nothing else.
      if (prop === 'transform' && !TRANSFORM_OK.test(val)) return;
      kept.push(prop + ': ' + val);
    });
    return kept.join('; ');
  }

  // The only iframe that may pass: a YouTube embed, with its own host and a bare 11-character video ID.
  // Any other iframe is still removed. The attributes an embed may keep are fixed here as well.
  var YT_EMBED = new RegExp(RULES.youtubeEmbed);
  var YT_ATTRS = RULES.youtubeAttrs;

  function cleanYouTubeIframe(el) {
    var src = (el.getAttribute('src') || '').trim();
    if (!YT_EMBED.test(src)) return false;
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      if (YT_ATTRS.indexOf(attr.name.toLowerCase()) < 0) el.removeAttribute(attr.name);
    });
    el.setAttribute('src', src);
    el.setAttribute('loading', 'lazy');
    el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    el.setAttribute('allowfullscreen', '');
    el.removeAttribute('srcdoc');
    return true;
  }

  function cleanNode(node, cfg, allowTags, depth) {
    if (depth > 200) { node.parentNode && node.parentNode.removeChild(node); return; }
    var child = node.firstChild;
    while (child) {
      var next = child.nextSibling;
      if (child.nodeType === 8) { // comment
        node.removeChild(child);
      } else if (child.nodeType === 1) {
        var name = child.nodeName.toLowerCase();
        if (name === 'iframe') {
          // Only a YouTube embed is kept, with its attributes fixed. Any other iframe is removed,
          // and a host that removes iframe from the allowlist removes embeds with them.
          if (cfg.noIframes || !cleanYouTubeIframe(child)) node.removeChild(child);
        } else if (DROP_WITH_CONTENT.test(name)) {
          node.removeChild(child);
        } else if (allowTags.indexOf(name) < 0) {
          // unknown wrapper: keep its text, drop the tag
          cleanNode(child, cfg, allowTags, depth + 1);
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
        } else {
          cleanAttributes(child, name, cfg);
          cleanNode(child, cfg, allowTags, depth + 1);
        }
      } else if (child.nodeType !== 3) {
        node.removeChild(child);
      }
      child = next;
    }
  }

  function cleanAttributes(el, name, cfg) {
    var allowed = (cfg.attrs['*'] || []).concat(cfg.attrs[name] || []);
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      var an = attr.name.toLowerCase();
      if (an.indexOf('on') === 0 || allowed.indexOf(an) < 0 && !DATA_ATTR.test(an)) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'style') {
        var st = filterStyle(attr.value, cfg.styles);
        if (st) el.setAttribute('style', st); else el.removeAttribute('style');
        return;
      }
      if (URL_ATTRS[an] && !safeUrl(attr.value, an === 'src' && name === 'img')) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'srcset' && !safeSrcset(attr.value)) {
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'target' && attr.value === '_blank') el.setAttribute('rel', 'noopener noreferrer');
      if (an === 'class') {
        var cls = attr.value.split(/\s+/).filter(function (c) {
          return CLASS_PATTERN.test(c) && c.indexOf(CLASS_PREFIX_DENY) !== 0;
        });
        if (cls.length) el.setAttribute('class', cls.join(' ')); else el.removeAttribute('class');
      }
    });
    if (name === 'a' && el.getAttribute('target') && el.getAttribute('target') !== '_blank' && el.getAttribute('target') !== '_self') {
      el.removeAttribute('target');
    }
  }

  /**
   * Sanitises an HTML string. Reuses the instance config through options.sanitize. Pass a DOM
   * document as the third argument to run without a browser (Node with jsdom or linkedom).
   */
  AuroraDocs.sanitize = function (html, custom, doc) {
    var cfg = mergeAllowed(custom);
    var d = doc || document;
    var tpl = d.createElement('template');
    // The sink used to parse untrusted markup; under Trusted Types it needs the editor's policy.
    // The sanitiser also runs on its own (server tests, jsdom), where the helper may not exist.
    var markup = String(html == null ? '' : html);
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(tpl, markup);
    else tpl.innerHTML = markup;
    var frag = tpl.content;
    cleanNode(frag, cfg, cfg.tags, 0);
    // Editing area roots that are not blocks would break layout; keep the rest.
    var wrap = d.createElement('div');
    wrap.appendChild(frag);
    return wrap.innerHTML;
  };

  AuroraDocs.DEFAULT_ALLOWED = DEFAULT_ALLOWED;
})(window.AuroraDocs);
