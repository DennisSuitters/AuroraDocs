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
      "section",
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
      "col",
      "form",
      "fieldset",
      "legend",
      "label",
      "input",
      "select",
      "option",
      "optgroup",
      "textarea",
      "button",
      "datalist",
      "details",
      "summary",
      "time"
    ],
    "attrs": {
      "*": [
        "class",
        "style",
        "id",
        "title",
        "dir",
        "lang",
        "aria-label",
        "aria-describedby",
        "aria-hidden",
        "contenteditable"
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
      ],
      "form": [
        "action",
        "method",
        "target",
        "enctype",
        "autocomplete",
        "novalidate",
        "name",
        "rel"
      ],
      "fieldset": [
        "disabled",
        "name"
      ],
      "legend": [],
      "label": [
        "for"
      ],
      "input": [
        "type",
        "name",
        "value",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "checked",
        "min",
        "max",
        "step",
        "pattern",
        "autocomplete",
        "minlength",
        "maxlength",
        "size",
        "multiple",
        "accept",
        "list"
      ],
      "select": [
        "name",
        "required",
        "disabled",
        "multiple",
        "size",
        "autocomplete"
      ],
      "option": [
        "value",
        "selected",
        "disabled",
        "label"
      ],
      "optgroup": [
        "label",
        "disabled"
      ],
      "textarea": [
        "name",
        "rows",
        "cols",
        "placeholder",
        "required",
        "disabled",
        "readonly",
        "minlength",
        "maxlength",
        "autocomplete",
        "wrap"
      ],
      "button": [
        "type",
        "name",
        "value",
        "disabled",
        "formmethod",
        "formtarget",
        "formenctype",
        "formnovalidate"
      ],
      "datalist": [
        "id"
      ],
      "time": [
        "datetime"
      ]
    },
    "styles": [
      "color",
      "background-color",
      "font-family",
      "font-size",
      "font-weight",
      "font-style",
      "line-height",
      "letter-spacing",
      "word-spacing",
      "text-indent",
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
      "top",
      "break-before",
      "break-after",
      "break-inside",
      "page-break-before",
      "page-break-after",
      "page-break-inside",
      "list-style",
      "opacity"
    ],
    "urlAttrs": [
      "href",
      "src",
      "poster",
      "action"
    ],
    "schemes": {
      "href": "^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)",
      "default": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|bmp)|video/|audio/))",
      "img": "^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|svg\\+xml|bmp)|video/|audio/))"
    },
    "dropWithContent": "^(script|style|iframe|object|embed|noscript|template|frame|frameset|applet|svg|math|link|meta|base)$",
    "dataAttrPattern": "^data-(mention|mention-id|figure-caption|note|page-break|ad-show-if|ad-(?:name|subject|preheader|lang|qr(?:-level)?))$",
    "classPattern": "^[\\w-]{1,64}$",
    "classPrefixDeny": "aurora-",
    "styleValues": {
      "color": "^(?:(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "background-color": "^(?:(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-family": "^(?:(?:inherit|\"(?:[a-z0-9 ._-]{1,64})\"|'(?:[a-z0-9 ._-]{1,64})'|[a-z][a-z0-9 -]{1,63})(?: *, *(?:inherit|\"(?:[a-z0-9 ._-]{1,64})\"|'(?:[a-z0-9 ._-]{1,64})'|[a-z][a-z0-9 -]{1,63}))*)$",
      "font-size": "^(?:(?:xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-weight": "^(?:(?:normal|bold|bolder|lighter|inherit|[1-9]00|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "font-style": "^(?:(?:normal|italic|oblique|inherit))$",
      "line-height": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "letter-spacing": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "word-spacing": "^(?:(?:normal|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "text-indent": "^(?:(?:inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "text-decoration": "^(?:(?:none|underline|overline|line-through|inherit)(?: (?:underline|overline|line-through))*)$",
      "text-align": "^(?:(?:left|right|center|justify|start|end|inherit))$",
      "text-decoration-line": "^(?:(?:none|underline|overline|line-through|inherit)(?: (?:underline|overline|line-through))*)$",
      "width": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "height": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "max-width": "^(?:(?:auto|none|fit-content|min-content|max-content|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "margin": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-left": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-right": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-top": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "margin-bottom": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "padding": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "padding-left": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|auto|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "border": "^(?:(?:0|none|(?:thin|medium|thick|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)))|(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))(?: (?:(?:thin|medium|thick|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)))|(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))){0,3})$",
      "vertical-align": "^(?:(?:baseline|sub|super|top|middle|bottom|text-top|text-bottom|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "display": "^(?:(?:none|block|inline|inline-block|flex|inline-flex|grid|inline-grid|table|table-cell|table-row|contents|list-item|flow-root|inherit))$",
      "float": "^(?:(?:left|right|none|inline-start|inline-end|inherit))$",
      "transform": "^(?:rotate\\(\\s*-?\\d{1,3}(?:\\.\\d+)?deg\\s*\\))$",
      "left": "^(?:(?:auto|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "top": "^(?:(?:auto|inherit|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "break-before": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "break-after": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "break-inside": "^(?:(?:auto|avoid|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-before": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-after": "^(?:(?:auto|always|avoid|left|right|recto|verso|page|column|region|avoid-page|avoid-column|avoid-region|inherit))$",
      "page-break-inside": "^(?:(?:auto|avoid|avoid-page|avoid-column|avoid-region|inherit))$",
      "list-style": "^(?:(?:none|disc|circle|square|decimal|decimal-leading-zero|lower-roman|upper-roman|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-greek|inside|outside|inherit)(?: (?:disc|circle|square|decimal|decimal-leading-zero|lower-roman|upper-roman|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-greek|inside|outside)){0,2})$",
      "opacity": "^(?:(?:0(?:\\.\\d+)?|1(?:\\.0+)?|\\.\\d+|[0-9]{1,3}%|inherit|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)))$",
      "default": "^(?:(?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)|auto|none|inherit|normal)(?: (?:(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))|(?:0|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax))|(?:#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla)\\(\\s*[0-9.%+\\-, ]{1,80}\\)|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\))|var\\(\\s*--[a-z0-9-]{1,64}(?:\\s*,\\s*(?:#[0-9a-f]{3,8}|[a-z]{3,20}|-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:%|px|em|rem|pt|pc|cm|mm|in|ex|ch|vw|vh|vmin|vmax)?))?\\s*\\)|auto|none)){0,3})$"
    },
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
    ],
    "version": 1,
    "policyHash": "sha256:321d26b18bc0b573ce925ec91e413feb89f0772bc15974314627b67348a303f2"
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
  var SAFE_HREF = new RegExp(RULES.schemes.href, 'i');
  var SAFE_SCHEME = new RegExp(RULES.schemes.default, 'i');
  var SAFE_SCHEME_IMG = new RegExp(RULES.schemes.img, 'i');
  var DROP_WITH_CONTENT = new RegExp(RULES.dropWithContent, 'i');
  var DATA_ATTR = new RegExp(RULES.dataAttrPattern);
  var CLASS_PATTERN = new RegExp(RULES.classPattern);
  var CLASS_PREFIX_DENY = RULES.classPrefixDeny;
  var STYLE_VALUES = {};
  Object.keys(RULES.styleValues).forEach(function (prop) {
    STYLE_VALUES[prop] = new RegExp(RULES.styleValues[prop], 'i');
  });

  function newReport() {
    return {
      policyVersion: RULES.version,
      policyHash: RULES.policyHash,
      changed: false,
      counts: { tags: 0, unwrapped: 0, attributes: 0, styles: 0, urls: 0, values: 0 },
      reasons: []
    };
  }

  function note(report, kind, target, reason) {
    if (!report) return;
    report.counts[kind] += 1;
    report.reasons.push({ kind: kind, target: String(target), reason: reason });
    report.changed = true;
  }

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
  // The conditional expression grammar the forms runtime evaluates. Terms are field names with an
  // optional operator and value; `&` is AND, `|` is OR. Keep this in step with sanitize.php and
  // server/render.mjs: a saved form must not lose a valid expression during a round trip.
  function safeShowIf(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text || text.length > 500 || /[\u0000-\u001F\u007F<>]/.test(text)) return false;
    return text.split('|').every(function (group) {
      return group.split('&').every(function (term) {
        return /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\^=|\$=|=)[^&|]{0,160})?$/.test(term.trim());
      });
    });
  }

  /**
   * The one URL policy shared with scripts/link-policy.mjs, server/render.mjs and PHP.
   * Options: allowData (default false), allowSvg (only with allowData), allowContact (default true).
   * A data: URL never passes unless allowData is true. Backslashes are refused so a URL parser
   * cannot treat them as a path separator or a scheme escape.
   */
  function isSafeUrlPolicy(value, opts) {
    var o = opts || {};
    var v = String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!v || v.indexOf('\\') >= 0) return false;
    if (/^(javascript|vbscript|livescript):/i.test(v)) return false;
    if (/^data:/i.test(v)) {
      if (!o.allowData) return false;
      return (o.allowSvg ? SAFE_SCHEME_IMG : SAFE_SCHEME).test(v);
    }
    if (o.allowContact === false && /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:/i.test(v)) return false;
    return SAFE_HREF.test(v);
  }

  /** Content sanitising keeps data: images and media and adds SVG data for an <img> source. */
  function safeUrl(value, allowSvgData) {
    return isSafeUrlPolicy(value, { allowData: true, allowSvg: !!allowSvgData });
  }

  AuroraDocs.isSafeUrl = isSafeUrlPolicy;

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

  function filterStyle(css, allowedProps, report, tag) {
    var kept = [];
    String(css || '').split(';').forEach(function (decl) {
      if (!decl.trim()) return;
      var idx = decl.indexOf(':');
      if (idx < 0) {
        note(report, 'styles', tag + '@' + (decl.trim().slice(0, 40) || 'style'), 'malformed style declaration');
        return;
      }
      var prop = decl.slice(0, idx).trim().toLowerCase();
      var val = decl.slice(idx + 1).trim();
      if (allowedProps.indexOf(prop) < 0) {
        note(report, 'styles', tag + '@' + (prop || 'style'), 'style property not allowed');
        return;
      }
      if (!val || /[\u0000-\u001F\u007F<>]/.test(val)) {
        note(report, 'styles', tag + '@' + prop, 'unsafe style value');
        return;
      }
      val = val.replace(/\s+/g, ' ');
      // Each property has its own allowlist pattern in rules.json; custom properties use default.
      var pattern = STYLE_VALUES[prop] || STYLE_VALUES.default;
      if (!pattern || !pattern.test(val)) {
        note(report, 'styles', tag + '@' + prop, 'unsafe style value');
        return;
      }
      kept.push(prop + ': ' + val);
    });
    return kept.join('; ');
  }

  // The only iframe that may pass: a YouTube embed, with its own host and a bare 11-character video ID.
  // Any other iframe is still removed. The attributes an embed may keep are fixed here as well.
  var YT_EMBED = new RegExp(RULES.youtubeEmbed);
  var YT_ATTRS = RULES.youtubeAttrs;

  function cleanYouTubeIframe(el, report) {
    var src = (el.getAttribute('src') || '').trim();
    if (!YT_EMBED.test(src)) return false;
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      if (YT_ATTRS.indexOf(attr.name.toLowerCase()) < 0) {
        note(report, 'attributes', 'iframe@' + attr.name.toLowerCase(), 'attribute not allowed');
        el.removeAttribute(attr.name);
      }
    });
    el.setAttribute('src', src);
    el.setAttribute('loading', 'lazy');
    el.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    el.setAttribute('allowfullscreen', '');
    el.removeAttribute('srcdoc');
    // An iframe is an empty frame; any fallback children are untrusted markup that must not
    // become active if a downstream step unwraps the frame.
    while (el.firstChild) el.removeChild(el.firstChild);
    return true;
  }

  function cleanNode(node, cfg, allowTags, depth, report) {
    if (depth > 200) {
      if (node.nodeType === 1) note(report, 'tags', node.nodeName.toLowerCase(), 'nesting limit');
      node.parentNode && node.parentNode.removeChild(node);
      return;
    }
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
          if (cfg.noIframes) {
            note(report, 'tags', 'iframe', 'iframe not allowed');
            node.removeChild(child);
          } else if (!cleanYouTubeIframe(child, report)) {
            note(report, 'tags', 'iframe', 'unsafe iframe removed');
            node.removeChild(child);
          }
        } else if (DROP_WITH_CONTENT.test(name)) {
          note(report, 'tags', name, 'element removed with content');
          node.removeChild(child);
        } else if (allowTags.indexOf(name) < 0) {
          // unknown wrapper: keep its text, drop the tag
          note(report, 'unwrapped', name, 'unknown element unwrapped');
          cleanNode(child, cfg, allowTags, depth + 1, report);
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
        } else {
          cleanAttributes(child, name, cfg, report);
          cleanNode(child, cfg, allowTags, depth + 1, report);
        }
      } else if (child.nodeType !== 3) {
        node.removeChild(child);
      }
      child = next;
    }
  }

  function cleanAttributes(el, name, cfg, report) {
    var allowed = (cfg.attrs['*'] || []).concat(cfg.attrs[name] || []);
    Array.prototype.slice.call(el.attributes).forEach(function (attr) {
      var an = attr.name.toLowerCase();
      if (an.indexOf('on') === 0) {
        note(report, 'attributes', name + '@' + an, 'event handler not allowed');
        el.removeAttribute(attr.name);
        return;
      }
      if (allowed.indexOf(an) < 0 && !DATA_ATTR.test(an)) {
        note(report, 'attributes', name + '@' + an, 'attribute not allowed');
        el.removeAttribute(attr.name);
        return;
      }
      // The conditional selector decides behaviour later, so pin it to a field name and value.
      if (an === 'data-ad-show-if' && !safeShowIf(attr.value)) {
        note(report, 'values', name + '@' + an, 'invalid conditional expression');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'contenteditable' && String(attr.value).toLowerCase() !== 'false') {
        note(report, 'values', name + '@' + an, 'invalid contenteditable value');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'aria-hidden' && !/^(true|false)$/i.test(String(attr.value).trim())) {
        note(report, 'values', name + '@' + an, 'invalid aria-hidden value');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'style') {
        if (!String(attr.value).trim()) {
          note(report, 'attributes', name + '@style', 'empty style');
          el.removeAttribute('style');
          return;
        }
        var st = filterStyle(attr.value, cfg.styles, report, name);
        if (st) el.setAttribute('style', st); else el.removeAttribute('style');
        return;
      }
      if (URL_ATTRS[an] && !safeUrl(attr.value, an === 'src' && name === 'img')) {
        note(report, 'urls', name + '@' + an, 'unsafe URL');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'srcset' && !safeSrcset(attr.value)) {
        note(report, 'urls', name + '@' + an, 'unsafe srcset');
        el.removeAttribute(attr.name);
        return;
      }
      if (an === 'class') {
        var droppedClass = 0;
        var cls = attr.value.split(/\s+/).filter(function (c) {
          if (!c) return false;
          var ok = CLASS_PATTERN.test(c) && c.indexOf(CLASS_PREFIX_DENY) !== 0;
          if (!ok) droppedClass += 1;
          return ok;
        });
        for (var ci = 0; ci < droppedClass; ci++) note(report, 'values', name + '@class', 'unsafe class token');
        if (cls.length) el.setAttribute('class', cls.join(' ')); else el.removeAttribute('class');
      }
    });
    if (name === 'a') {
      var target = el.getAttribute('target');
      if (target && target !== '_blank' && target !== '_self') {
        note(report, 'values', 'a@target', 'target not allowed');
        el.removeAttribute('target');
      }
      if (el.hasAttribute('target') && allowed.indexOf('rel') >= 0) ensureRel(el);
    }
    cleanFormAttributes(el, name, allowed, report);
  }

  // A link with a target must also carry both noopener and noreferrer. Existing rel tokens stay
  // in order; only the missing ones are appended. sanitize.php and render.mjs apply the same rule.
  function ensureRel(el) {
    var tokens = (el.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
    var lower = tokens.map(function (token) { return token.toLowerCase(); });
    if (lower.indexOf('noopener') < 0) tokens.push('noopener');
    if (lower.indexOf('noreferrer') < 0) tokens.push('noreferrer');
    el.setAttribute('rel', tokens.join(' '));
  }

  // Form controls are allowed so the forms plugin can save a real form. The attributes that decide
  // where data goes or what a control does are pinned to a short safe set; everything else is just
  // text. Form controls never execute script, and a URL-valued action still goes through safeUrl().
  var FORM_TAGS = { form: 1, fieldset: 1, legend: 1, label: 1, input: 1, select: 1, option: 1,
    optgroup: 1, textarea: 1, button: 1, datalist: 1 };
  var INPUT_TYPES = { text: 1, email: 1, search: 1, tel: 1, url: 1, number: 1, range: 1, date: 1,
    time: 1, 'datetime-local': 1, month: 1, week: 1, color: 1, checkbox: 1, radio: 1, submit: 1,
    reset: 1, button: 1 };
  var FORM_ENCTYPES = { 'application/x-www-form-urlencoded': 1, 'multipart/form-data': 1, 'text/plain': 1 };
  var FORM_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/;
  function dropInvalid(el, attr, ok, report, tag) {
    if (!ok) {
      note(report, 'values', tag + '@' + attr, 'invalid form value');
      el.removeAttribute(attr);
    }
  }
  function cleanFormAttributes(el, name, allowed, report) {
    if (!FORM_TAGS[name]) return;
    if (name === 'form') {
      var method = String(el.getAttribute('method') || '').toLowerCase();
      if (method && method !== 'get' && method !== 'post') {
        note(report, 'values', 'form@method', 'invalid form value');
        el.removeAttribute('method');
      }
      var target = el.getAttribute('target');
      if (target && ['_self', '_blank', '_parent', '_top'].indexOf(target) < 0) {
        note(report, 'values', 'form@target', 'target not allowed');
        el.removeAttribute('target');
      }
      var enctype = String(el.getAttribute('enctype') || '').toLowerCase();
      if (enctype && !FORM_ENCTYPES[enctype]) {
        note(report, 'values', 'form@enctype', 'invalid form value');
        el.removeAttribute('enctype');
      }
      if (el.getAttribute('target') === '_blank' && allowed.indexOf('rel') >= 0) ensureRel(el);
    }
    if (name === 'input') {
      var type = String(el.getAttribute('type') || 'text').toLowerCase();
      if (!INPUT_TYPES[type]) {
        note(report, 'values', 'input@type', 'invalid form value');
        el.removeAttribute('type');
      } else if (type !== 'text') el.setAttribute('type', type);
    }
    if (name === 'button') {
      var btype = String(el.getAttribute('type') || 'submit').toLowerCase();
      if (btype !== 'submit' && btype !== 'reset' && btype !== 'button') {
        note(report, 'values', 'button@type', 'invalid form value');
        el.removeAttribute('type');
      }
      var bmethod = String(el.getAttribute('formmethod') || '').toLowerCase();
      if (bmethod && bmethod !== 'get' && bmethod !== 'post') {
        note(report, 'values', 'button@formmethod', 'invalid form value');
        el.removeAttribute('formmethod');
      }
      var btarget = el.getAttribute('formtarget');
      if (btarget && ['_self', '_blank', '_parent', '_top'].indexOf(btarget) < 0) {
        note(report, 'values', 'button@formtarget', 'target not allowed');
        el.removeAttribute('formtarget');
      }
    }
    if (name === 'input' || name === 'select' || name === 'textarea' || name === 'button') {
      var fieldName = el.getAttribute('name');
      if (fieldName !== null) dropInvalid(el, 'name', FORM_NAME.test(fieldName), report, name);
    }
    ['rows', 'cols', 'size', 'minlength', 'maxlength', 'span'].forEach(function (attr) {
      if (!el.hasAttribute(attr)) return;
      var n = Number(el.getAttribute(attr));
      if (!isFinite(n) || n < 0 || n > 10000) {
        note(report, 'values', name + '@' + attr, 'invalid form value');
        el.removeAttribute(attr);
      } else el.setAttribute(attr, String(Math.floor(n)));
    });
    ['min', 'max', 'step'].forEach(function (attr) {
      var v = el.getAttribute(attr);
      if (v !== null && (v.length > 40 || /[\u0000-\u001F\u007F<>]/.test(v))) {
        note(report, 'values', name + '@' + attr, 'invalid form value');
        el.removeAttribute(attr);
      }
    });
    var pattern = el.getAttribute('pattern');
    if (pattern !== null && (pattern.length > 200 || /[\u0000-\u001F\u007F]/.test(pattern))) {
      note(report, 'values', name + '@pattern', 'invalid form value');
      el.removeAttribute('pattern');
    }
    var list = el.getAttribute('list');
    if (list !== null && !FORM_NAME.test(list)) {
      note(report, 'values', name + '@list', 'invalid form value');
      el.removeAttribute('list');
    }
    var forId = el.getAttribute('for');
    if (forId !== null && !FORM_NAME.test(forId)) {
      note(report, 'values', name + '@for', 'invalid form value');
      el.removeAttribute('for');
    }
  }

  /**
   * Sanitises an HTML string. Reuses the instance config through options.sanitize. Pass a DOM
   * document as the third argument to run without a browser (Node with jsdom or linkedom).
   */
  function runSanitize(html, custom, doc, report) {
    var cfg = mergeAllowed(custom);
    var d = doc || document;
    var tpl = d.createElement('template');
    // The sink used to parse untrusted markup; under Trusted Types it needs the editor's policy.
    // The sanitiser also runs on its own (server tests, jsdom), where the helper may not exist.
    var markup = String(html == null ? '' : html);
    if (AuroraDocs && typeof AuroraDocs.setHTML === 'function') AuroraDocs.setHTML(tpl, markup);
    else if (AuroraDocs && typeof AuroraDocs.html === 'function') tpl.innerHTML = AuroraDocs.html(markup);
    else tpl.innerHTML = markup;
    var frag = tpl.content;
    cleanNode(frag, cfg, cfg.tags, 0, report);
    // Editing area roots that are not blocks would break layout; keep the rest.
    var wrap = d.createElement('div');
    wrap.appendChild(frag);
    return wrap.innerHTML;
  }

  AuroraDocs.sanitize = function (html, custom, doc) {
    return runSanitize(html, custom, doc, null);
  };

  /** Same as sanitize(), plus structured counts and reasons for every dropped item. */
  AuroraDocs.sanitizeReport = function (html, custom, doc) {
    var report = newReport();
    var clean = runSanitize(html, custom, doc, report);
    return { html: clean, report: report };
  };

  AuroraDocs.SANITIZE_POLICY = Object.freeze({ version: RULES.version, hash: RULES.policyHash });
  AuroraDocs.DEFAULT_ALLOWED = DEFAULT_ALLOWED;
})(window.AuroraDocs);
