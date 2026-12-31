/* AuroraDocs server-side rendering.
 *
 * The editor sanitises in the browser with a DOM. A server (Node, Cloudflare Workers, Deno,
 * Bun) has no DOM, so this module implements the same policy with a small tokenizer instead:
 * an allowlist of tags and attributes, URL scheme checks, a CSS property allowlist and a depth
 * limit. It is deliberately conservative — anything it does not recognise is dropped, and a
 * disallowed tag keeps its text but loses its markup.
 *
 *   import { render, sanitize, toText } from 'auroradocs/server/render.mjs';
 *   const { html, issues } = render(storedHtml, { lang: 'de' });
 *
 * The tag and attribute allowlists mirror sanitizer/rules.json; test/server-render.mjs fails if
 * they drift. iframe is absent by default: only the browser editor's YouTube check may keep an
 * embed. A host that stores editor HTML can pass { allowYouTube: true } to sanitize() to keep the
 * same bare youtube-nocookie embed, with fixed attributes and no children; render() keeps it only
 * for the html profile and drops it from email and plain output.
 */
import { isSafeUrl as sharedIsSafeUrl, linkTypesFor, typeOfHref } from '../scripts/link-policy.mjs';

export const ALLOWED_TAGS = [
  'p', 'br', 'span', 'div', 'section', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'ins', 'sub', 'sup',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'hr', 'ul', 'ol', 'li',
  'a', 'img', 'picture', 'figure', 'figcaption', 'video', 'audio', 'source', 'table', 'caption', 'thead',
  'tbody', 'tfoot', 'tr', 'td', 'th', 'colgroup', 'col',
  'form', 'fieldset', 'legend', 'label', 'input', 'select', 'option', 'optgroup', 'textarea', 'button', 'datalist',
  'details', 'summary', 'time'
];

export const ALLOWED_ATTRS = {
  '*': ['class', 'style', 'id', 'title', 'dir', 'lang', 'aria-label', 'aria-describedby', 'aria-hidden', 'contenteditable'],
  a: ['href', 'target', 'rel'],
  img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding', 'data-decorative', 'data-aurora-slot', 'data-aurora-no-resize', 'data-rotate'],
  video: ['src', 'poster', 'controls', 'autoplay', 'loop', 'muted', 'preload', 'width', 'height', 'playsinline'],
  audio: ['src', 'controls', 'autoplay', 'loop', 'muted', 'preload'],
  source: ['src', 'srcset', 'sizes', 'type', 'media'],
  ol: ['start', 'type'],
  li: ['value'],
  td: ['colspan', 'rowspan', 'scope'],
  th: ['colspan', 'rowspan', 'scope'],
  col: ['span'],
  colgroup: ['span'],
  form: ['action', 'method', 'target', 'enctype', 'autocomplete', 'novalidate', 'name', 'rel'],
  fieldset: ['disabled', 'name'],
  legend: [],
  label: ['for'],
  input: ['type', 'name', 'value', 'placeholder', 'required', 'disabled', 'readonly', 'checked', 'min', 'max', 'step', 'pattern', 'autocomplete', 'minlength', 'maxlength', 'size', 'multiple', 'accept', 'list'],
  select: ['name', 'required', 'disabled', 'multiple', 'size', 'autocomplete'],
  option: ['value', 'selected', 'disabled', 'label'],
  optgroup: ['label', 'disabled'],
  textarea: ['name', 'rows', 'cols', 'placeholder', 'required', 'disabled', 'readonly', 'minlength', 'maxlength', 'autocomplete', 'wrap'],
  button: ['type', 'name', 'value', 'disabled', 'formmethod', 'formtarget', 'formenctype', 'formnovalidate'],
  datalist: ['id'],
  time: ['datetime']
};

export const ALLOWED_STYLES = [
  'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style',
  'line-height', 'letter-spacing', 'word-spacing', 'text-indent',
  'text-decoration', 'text-align', 'text-decoration-line', 'width', 'height', 'max-width',
  'margin', 'margin-left', 'margin-right', 'margin-top', 'margin-bottom', 'padding',
  'padding-left', 'border', 'vertical-align', 'display', 'float', 'transform', 'left', 'top',
  'break-before', 'break-after', 'break-inside', 'page-break-before', 'page-break-after', 'page-break-inside',
  'list-style', 'opacity'
];

const VOID = new Set(['br', 'hr', 'img', 'col', 'source', 'input']);
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template',
  'frame', 'frameset', 'applet', 'svg', 'math', 'link', 'meta', 'base']);
const URL_ATTRS = new Set(['href', 'src', 'poster', 'action']);
const STYLE_SET = new Set(ALLOWED_STYLES);
const DATA_ATTR = /^data-(mention|mention-id|figure-caption|note|page-break|ad-show-if|ad-(?:name|subject|preheader|lang|qr(?:-level)?))$/;
const CLASS_PATTERN = /^[\w-]{1,64}$/;
// Property-aware CSS value allowlists, mirrored from sanitizer/rules.json and checked by
// test/server-render.mjs and test/sanitize-rules.mjs so the three runtimes cannot drift.
export const STYLE_VALUE_SOURCES = {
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
  };
const STYLE_VALUE_PATTERNS = {};
Object.keys(STYLE_VALUE_SOURCES).forEach((prop) => {
  STYLE_VALUE_PATTERNS[prop] = new RegExp(STYLE_VALUE_SOURCES[prop], 'i');
});
const YOUTUBE_EMBED = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}$/;
const YOUTUBE_ATTRS = ['src', 'width', 'height', 'title', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy'];
const INPUT_TYPES = new Set(['text', 'email', 'search', 'tel', 'url', 'number', 'range', 'date', 'time',
  'datetime-local', 'month', 'week', 'color', 'checkbox', 'radio', 'submit', 'reset', 'button']);
const FORM_ENCTYPES = new Set(['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain']);
const FORM_NAME = /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$/;

const MAX_DEPTH = 200;
const MAX_LENGTH = 5 * 1024 * 1024;
const MARKUP_MODES = ['html', 'plain', 'email'];
/** The shared policy version and digest from sanitizer/rules.json, checked by test/sanitize-report.mjs. */
export const POLICY_VERSION = 1;
export const POLICY_HASH = 'sha256:321d26b18bc0b573ce925ec91e413feb89f0772bc15974314627b67348a303f2';

function newReport() {
  return {
    policyVersion: POLICY_VERSION,
    policyHash: POLICY_HASH,
    changed: false,
    counts: { tags: 0, unwrapped: 0, attributes: 0, styles: 0, urls: 0, values: 0 },
    reasons: []
  };
}
function note(report, kind, target, reason) {
  if (!report) return;
  report.counts[kind] += 1;
  report.reasons.push({ kind, target: String(target), reason });
  report.changed = true;
}

/** The profile in a render call. Unknown or missing values keep the rich-HTML default. */
export function normalizeMarkup(value) {
  const v = value == null ? '' : String(value).trim().toLowerCase();
  return MARKUP_MODES.includes(v) ? v : 'html';
}

function escapeText(value) {
  return String(value).replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;'));
}
function escapeAttr(value) {
  return String(value).replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[c]));
}

// Attribute values arrive with character references intact, while a DOM parser decodes them before
// sanitizing and re-escapes them on output. Decode the common named and numeric references so
// attribute sanitizing and serialisation match the browser and PHP engines.
const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0', colon: ':',
  sol: '/', period: '.', percnt: '%', lpar: '(', rpar: ')', excl: '!', tab: '\t', newline: '\n'
};
function decodeEntities(value) {
  return String(value).replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]+));/g, (match, dec, hex, name) => {
    if (dec !== undefined || hex !== undefined) {
      const code = dec !== undefined ? Number(dec) : parseInt(hex, 16);
      if (Number.isFinite(code) && code > 0 && code <= 0x10FFFF) return String.fromCodePoint(code);
      return match;
    }
    const key = String(name).toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : match;
  });
}

// srcset holds several URLs, so it cannot go through isSafeUrl. Each candidate's URL must be
// relative or http(s); data:, javascript: and every other scheme are refused. Descriptors must
// be a positive number with w or x, each used once, and the list is bounded.
export const MAX_SRCSET_CANDIDATES = 12;
export function isSafeSrcset(value) {
  const parts = String(value || '').split(',');
  if (parts.length > MAX_SRCSET_CANDIDATES) return false;
  const seen = new Set();
  for (const part of parts) {
    const tokens = part.trim().split(/\s+/);
    if (!tokens.length || tokens.length > 2) return false;
    const url = tokens[0];
    if (!url || /[\u0000-\u001F\u007F]/.test(url)) return false;
    if (/^data:/i.test(url)) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^https?:/i.test(url)) return false;
    if (tokens.length === 2) {
      const d = tokens[1];
      if (!/^\d+(?:\.\d+)?[wx]$/.test(d) || parseFloat(d) <= 0 || seen.has(d)) return false;
      seen.add(d);
    }
  }
  return true;
}

export function isSafeUrl(value, opts = {}) {
  // Default export is strict (no data:); the sanitizer passes allowData: true for content.
  return sharedIsSafeUrl(value, opts);
}

// The same conditional expression grammar as the browser and PHP sanitizers.
function safeShowIf(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text || text.length > 500 || /[\u0000-\u001F\u007F<>]/.test(text)) return false;
  return text.split('|').every((group) => group.split('&').every((term) =>
    /^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\^=|\$=|=)[^&|]{0,160})?$/.test(term.trim())));
}

function cleanStyle(css, styles = STYLE_SET, report = null, tag = '') {
  const kept = [];
  for (const decl of String(css || '').split(';')) {
    if (!decl.trim()) continue;
    const idx = decl.indexOf(':');
    if (idx < 0) {
      note(report, 'styles', tag + '@' + (decl.trim().slice(0, 40) || 'style'), 'malformed style declaration');
      continue;
    }
    const prop = decl.slice(0, idx).trim().toLowerCase();
    let val = decl.slice(idx + 1).trim();
    if (!styles.has(prop)) {
      note(report, 'styles', tag + '@' + (prop || 'style'), 'style property not allowed');
      continue;
    }
    if (!val) {
      note(report, 'styles', tag + '@' + prop, 'unsafe style value');
      continue;
    }
    if (/[\u0000-\u001F\u007F<>]/.test(val)) {
      note(report, 'styles', tag + '@' + prop, 'unsafe style value');
      continue;
    }
    val = val.replace(/\s+/g, ' ');
    const pattern = STYLE_VALUE_PATTERNS[prop] || STYLE_VALUE_PATTERNS.default;
    if (!pattern || !pattern.test(val)) {
      note(report, 'styles', tag + '@' + prop, 'unsafe style value');
      continue;
    }
    kept.push(prop + ': ' + val);
  }
  return kept.join('; ');
}

function cleanClass(value, report = null, tag = '') {
  return String(value || '').split(/\s+/)
    .filter((c) => {
      if (!c) return false;
      const ok = CLASS_PATTERN.test(c) && !c.startsWith('aurora-');
      if (!ok) note(report, 'values', tag + '@class', 'unsafe class token');
      return ok;
    })
    .join(' ');
}

function ensureRelAttrs(attrs) {
  let at = -1;
  let tokens = [];
  const lower = new Set();
  for (let i = 0; i < attrs.length; i++) {
    if (attrs[i][0] !== 'rel') continue;
    if (at < 0) {
      at = i;
      tokens = String(attrs[i][1]).split(/\s+/).filter(Boolean);
      for (const token of tokens) lower.add(token.toLowerCase());
    } else {
      attrs.splice(i, 1);
      i -= 1;
    }
  }
  if (!lower.has('noopener')) tokens.push('noopener');
  if (!lower.has('noreferrer')) tokens.push('noreferrer');
  if (at < 0) attrs.push(['rel', tokens.join(' ')]);
  else attrs[at] = ['rel', tokens.join(' ')];
}

function cleanAttrs(tag, rawAttrs, issues, opts = {}, report = null) {
  const allowed = (ALLOWED_ATTRS['*'] || []).concat(ALLOWED_ATTRS[tag] || []);
  const out = [];
  for (const [name, value] of rawAttrs) {
    const an = name.toLowerCase();
    const at = tag + '@' + an;
    if (an.indexOf('on') === 0) {
      note(report, 'attributes', at, 'event handler not allowed');
      issues.push({ level: 'warning', message: 'dropped event handler ' + an });
      continue;
    }
    if (!allowed.includes(an) && !DATA_ATTR.test(an)) {
      note(report, 'attributes', at, 'attribute not allowed');
      continue;
    }
    if (an === 'data-ad-show-if' && !safeShowIf(value)) {
      note(report, 'values', at, 'invalid conditional expression');
      issues.push({ level: 'warning', message: 'dropped invalid ' + an });
      continue;
    }
    if (an === 'contenteditable' && String(value).toLowerCase() !== 'false') {
      note(report, 'values', at, 'invalid contenteditable value');
      issues.push({ level: 'warning', message: 'dropped unsafe ' + an });
      continue;
    }
    if (an === 'aria-hidden' && !/^(true|false)$/i.test(String(value).trim())) {
      note(report, 'values', at, 'invalid aria-hidden value');
      issues.push({ level: 'warning', message: 'dropped unsafe ' + an });
      continue;
    }
    if (an === 'style') {
      if (!String(value).trim()) {
        note(report, 'attributes', at, 'empty style');
        continue;
      }
      const st = cleanStyle(value, STYLE_SET, report, tag);
      if (st) out.push(['style', st]);
      continue;
    }
    if (URL_ATTRS.has(an) && !isSafeUrl(value, { allowData: true, allowSvg: an === 'src' && tag === 'img' })) {
      note(report, 'urls', at, 'unsafe URL');
      issues.push({ level: 'warning', message: 'dropped unsafe ' + an });
      continue;
    }
    if (an === 'href' && tag === 'a' && opts.markup) {
      const type = typeOfHref(value);
      if (type && !linkTypesFor(opts.markup).includes(type)) {
        note(report, 'urls', at, 'link type not allowed in ' + opts.markup + ' profile');
        issues.push({ level: 'warning', message: 'dropped ' + type + ' link outside the ' + opts.markup + ' profile' });
        continue;
      }
    }
    if (an === 'srcset' && !isSafeSrcset(value)) {
      note(report, 'urls', at, 'unsafe srcset');
      issues.push({ level: 'warning', message: 'dropped unsafe srcset' });
      continue;
    }
    if (an === 'class') {
      const cls = cleanClass(value, report, tag);
      if (cls) out.push(['class', cls]);
      continue;
    }
    out.push([an, value]);
  }
  if (tag === 'a') {
    for (let i = out.length - 1; i >= 0; i--) {
      const value = out[i][1];
      if (out[i][0] === 'target' && value !== '' && value !== '_blank' && value !== '_self') {
        note(report, 'values', 'a@target', 'target not allowed');
        out.splice(i, 1);
      }
    }
    if (allowed.includes('rel') && out.some(([name]) => name === 'target')) ensureRelAttrs(out);
  }
  const isForm = tag === 'form' || tag === 'fieldset' || tag === 'legend' || tag === 'label'
    || tag === 'input' || tag === 'select' || tag === 'option' || tag === 'optgroup'
    || tag === 'textarea' || tag === 'button' || tag === 'datalist';
  if (!isForm) return out;
  const kept = [];
  for (const [name, value] of out) {
    const at = tag + '@' + name;
    const drop = (reason) => note(report, 'values', at, reason);
    if (name === 'method' && tag === 'form' && !/^(get|post)$/i.test(value)) { drop('invalid form value'); continue; }
    if (name === 'method' && tag !== 'form') { drop('invalid form value'); continue; }
    if (name === 'target' && (tag === 'form' || tag === 'button') && !['_self', '_blank', '_parent', '_top'].includes(value)) { drop('target not allowed'); continue; }
    if (name === 'enctype' && tag === 'form' && !FORM_ENCTYPES.has(value.toLowerCase())) { drop('invalid form value'); continue; }
    if (name === 'enctype' && tag !== 'form') { drop('invalid form value'); continue; }
    if (name === 'formmethod' && !/^(get|post)$/i.test(value)) { drop('invalid form value'); continue; }
    if (name === 'formtarget' && !['_self', '_blank', '_parent', '_top'].includes(value)) { drop('target not allowed'); continue; }
    if (name === 'formenctype' && !FORM_ENCTYPES.has(value.toLowerCase())) { drop('invalid form value'); continue; }
    if (name === 'type' && tag === 'input' && !INPUT_TYPES.has(value.toLowerCase())) { drop('invalid form value'); continue; }
    if (name === 'type' && tag === 'input') { kept.push([name, value.toLowerCase()]); continue; }
    if (name === 'type' && tag === 'button' && !/^(submit|reset|button)$/i.test(value)) { drop('invalid form value'); continue; }
    if (name === 'name' && (tag === 'input' || tag === 'select' || tag === 'textarea' || tag === 'button') && !FORM_NAME.test(value)) { drop('invalid form value'); continue; }
    if (name === 'for' && tag === 'label' && !FORM_NAME.test(value)) { drop('invalid form value'); continue; }
    if (name === 'list' && tag === 'input' && !FORM_NAME.test(value)) { drop('invalid form value'); continue; }
    if (['rows', 'cols', 'size', 'minlength', 'maxlength'].includes(name)) {
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0 || n > 10000) { drop('invalid form value'); continue; }
      kept.push([name, String(Math.floor(n))]); continue;
    }
    if (['min', 'max', 'step'].includes(name) && (value.length > 40 || /[\u0000-\u001F\u007F<>]/.test(value))) { drop('invalid form value'); continue; }
    if (name === 'pattern' && (value.length > 200 || /[\u0000-\u001F\u007F]/.test(value))) { drop('invalid form value'); continue; }
    kept.push([name, value]);
  }
  if (tag === 'form' && kept.some(([n, v]) => n === 'target' && v === '_blank') && allowed.includes('rel')) {
    ensureRelAttrs(kept);
  }
  return kept;
}

/** Parses a start tag at `i` (just after '<'). Returns null when it is not a tag. */
function parseTag(input, i) {
  let j = i, quote = null;
  while (j < input.length) {
    const ch = input.charAt(j);
    if (quote) { if (ch === quote) quote = null; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '>') break;
    j += 1;
  }
  if (j >= input.length) return null;
  let body = input.slice(i, j);
  const selfClosing = /\/\s*$/.test(body);
  if (selfClosing) body = body.replace(/\/\s*$/, '');
  const nameMatch = /^([a-zA-Z][a-zA-Z0-9:-]*)/.exec(body);
  if (!nameMatch) return null;
  const name = nameMatch[1].toLowerCase();
  const attrs = [];
  const attrRe = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  const rest = body.slice(nameMatch[0].length);
  let m;
  while ((m = attrRe.exec(rest))) {
    if (!m[1]) continue;
    const raw = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
    attrs.push([m[1], decodeEntities(raw)]);
  }
  return { name, attrs, selfClosing, end: j + 1 };
}

/** Keeps only a bare YouTube embed, with the allowed attributes fixed and no children. */
function youtubeEmbed(rawAttrs) {
  const allowed = new Set(YOUTUBE_ATTRS);
  const attrs = new Map();
  for (const [rawName, rawValue] of rawAttrs) {
    const name = rawName.toLowerCase();
    if (!allowed.has(name) || attrs.has(name)) continue;
    attrs.set(name, rawValue);
  }
  const src = String(attrs.get('src') || '').trim();
  if (!YOUTUBE_EMBED.test(src)) return '';
  attrs.set('src', src);
  attrs.set('loading', 'lazy');
  attrs.set('referrerpolicy', 'strict-origin-when-cross-origin');
  attrs.set('allowfullscreen', '');
  return '<iframe' + YOUTUBE_ATTRS.filter((name) => attrs.has(name))
    .map((name) => ' ' + name + '="' + escapeAttr(attrs.get(name)) + '"').join('') + '></iframe>';
}

/**
 * Sanitises an HTML string with no DOM. Returns the cleaned markup.
 * `issues` collects what was dropped (untrusted input diagnostics).
 * `allowYouTube` keeps only the bare YouTube embed the browser editor accepts; false by default.
 */
function sanitizeInternal(html, opts, report) {
  const input = String(html == null ? '' : html).slice(0, MAX_LENGTH);
  const issues = opts.issues || [];
  const allow = new Set(ALLOWED_TAGS);
  const dropWithContent = opts.dropWithContent || DROP_WITH_CONTENT;
  let out = '';
  const stack = [];
  let skippedForms = 0;

  const closeTo = (name) => {
    const at = stack.lastIndexOf(name);
    if (at < 0) return;
    while (stack.length > at) out += '</' + stack.pop() + '>';
  };

  let i = 0;
  while (i < input.length) {
    const lt = input.indexOf('<', i);
    if (lt < 0) { out += escapeText(input.slice(i)); break; }
    if (lt > i) out += escapeText(input.slice(i, lt));

    if (input.startsWith('<!--', lt)) {
      const end = input.indexOf('-->', lt + 4);
      i = end < 0 ? input.length : end + 3;
      continue;
    }
    if (input.startsWith('<!', lt) || input.startsWith('<?', lt)) {
      const end = input.indexOf('>', lt);
      i = end < 0 ? input.length : end + 1;
      continue;
    }

    if (input.charAt(lt + 1) === '/') {
      const end = input.indexOf('>', lt);
      if (end < 0) break;
      const name = input.slice(lt + 2, end).trim().toLowerCase();
      if (name === 'form' && skippedForms > 0) { skippedForms -= 1; i = end + 1; continue; }
      closeTo(name);
      i = end + 1;
      continue;
    }

    const tag = parseTag(input, lt + 1);
    if (!tag) { out += '&lt;'; i = lt + 1; continue; }
    i = tag.end;

    // Nested forms are invalid; keep the outer form and fold the inner one's controls into it.
    if (tag.name === 'form' && stack.includes('form')) {
      skippedForms += 1;
      note(report, 'tags', 'form', 'nested form removed');
      issues.push({ level: 'warning', message: 'dropped nested <form>' });
      continue;
    }

    if (tag.name === 'iframe' && opts.allowYouTube === true) {
      const embed = youtubeEmbed(tag.attrs);
      if (embed) {
        out += embed;
        // An iframe is an empty frame: drop all fallback content up to its closing tag.
        const close = /<\/iframe\b[^>]*>/i.exec(input.slice(i));
        i = close ? i + close.index + close[0].length : input.length;
        continue;
      }
    }

    if (dropWithContent.has(tag.name)) {
      note(report, 'tags', tag.name, tag.name === 'iframe'
        ? (opts.allowYouTube === true ? 'unsafe iframe removed' : 'iframe not allowed')
        : 'element removed with content');
      // Skip the whole element, including nesting of the same name, so its body cannot leak out.
      const re = new RegExp('<\\s*/?\\s*' + tag.name + '\\b', 'gi');
      re.lastIndex = i;
      let depth = 1, m;
      while ((m = re.exec(input))) {
        const closing = input.charAt(m.index + 1) === '/';
        if (closing) depth -= 1; else depth += 1;
        if (depth === 0) { i = input.indexOf('>', m.index) + 1 || input.length; break; }
      }
      if (depth !== 0) i = input.length;
      issues.push({ level: 'warning', message: 'dropped <' + tag.name + '> and its content' });
      continue;
    }

    if (!allow.has(tag.name)) {
      // Unknown wrapper: keep its text, drop the tag itself.
      note(report, 'unwrapped', tag.name, 'unknown element unwrapped');
      issues.push({ level: 'warning', message: 'dropped <' + tag.name + '>' });
      continue;
    }

    if (stack.length >= MAX_DEPTH) {
      note(report, 'tags', tag.name, 'nesting limit');
      issues.push({ level: 'error', message: 'nesting deeper than ' + MAX_DEPTH + ' was dropped' });
      i = input.length;
      break;
    }

    const attrs = cleanAttrs(tag.name, tag.attrs, issues, opts, report);
    out += '<' + tag.name + attrs.map(([n, v]) => ' ' + n + '="' + escapeAttr(v) + '"').join('') + '>';
    // A void element never opens a level, whether or not the source wrote a trailing slash.
    if (!VOID.has(tag.name) && !tag.selfClosing) stack.push(tag.name);
  }

  while (stack.length) out += '</' + stack.pop() + '>';
  return out;
}

/**
 * Sanitises an HTML string with no DOM. Returns the cleaned markup.
 * `issues` collects what was dropped (untrusted input diagnostics).
 * `allowYouTube` keeps only the bare YouTube embed the browser editor accepts; false by default.
 */
export function sanitize(html, opts = {}) {
  return sanitizeInternal(html, opts, null);
}

/** Same as sanitize(), plus structured counts and reasons for every dropped item. */
export function sanitizeReport(html, opts = {}) {
  const report = newReport();
  const clean = sanitizeInternal(html, opts, report);
  return { html: clean, report };
}

/** Plain text of sanitised markup, for search indexes and previews. */
export function toText(html) {
  return sanitize(html)
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Reads the attributes of a start tag without a DOM. Values are the sanitised, escaped text. */
function tagAttrs(text) {
  const out = {};
  const re = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(text))) out[m[1].toLowerCase()] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : '';
  return out;
}

/** A removed player becomes a link to what it held, with the video poster kept as its image. */
function emailPlayerFallback(tag, attrsText, inner) {
  const attrs = tagAttrs(attrsText);
  let src = attrs.src || attrs['data-src'] || attrs.data;
  if (!src) {
    const source = /<source\b([^>]*)>/i.exec(inner || '');
    if (source) src = tagAttrs(source[1]).src;
  }
  if (!src) return '';
  const label = attrs.title || attrs['aria-label'] || '';
  const poster = tag === 'video' ? attrs.poster : '';
  if (poster) {
    return '<a href="' + src + '"><img src="' + poster + '" alt="' + label + '" style="max-width: 100%; border: 0;"></a>';
  }
  return '<a href="' + src + '">' + (label || src) + '</a>';
}

/** Removes the markup an email client drops, leaving inline styles and ordinary blocks. */
export function emailMarkup(clean) {
  return String(clean)
    .replace(/<\/?picture\b[^>]*>/gi, '')
    .replace(/<source\b[^>]*\/?>/gi, '')
    .replace(/<(video|audio)\b([^>]*)>[\s\S]*?<\/\1>/gi, (m, tag, attrs) => emailPlayerFallback(tag.toLowerCase(), attrs, m))
    .replace(/<(video|audio)\b([^>]*)\/?>/gi, (m, tag, attrs) => emailPlayerFallback(tag.toLowerCase(), attrs, ''))
    .replace(/<(input|option|optgroup|datalist)\b[^>]*\/?>/gi, '')
    .replace(/<(select|textarea|button)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/?(?:form|fieldset|legend|label)\b[^>]*>/gi, '')
    .replace(/\s(?:class|id|srcset|sizes|data-[\w-]+)="[^"]*"/gi, '')
    .replace(/\s(?:class|id|srcset|sizes|data-[\w-]+)='[^']*'/gi, '')
    .replace(/\s(?:class|id|srcset|sizes|data-[\w-]+)=[^\s>]+/gi, '');
}

/** The stored markup written in one profile, matching the browser's formatMarkup(). */
export function formatMarkup(html, markup, opts = {}) {
  const mode = normalizeMarkup(markup);
  const clean = sanitize(html, Object.assign({}, opts, {
    markup: mode,
    allowYouTube: mode === 'html' && opts.allowYouTube === true
  }));
  if (mode === 'plain') {
    return toText(clean).split(/\n/).map((line) => '<p>' + escapeText(line) + '</p>').join('');
  }
  return mode === 'email' ? emailMarkup(clean) : clean;
}

/**
 * Renders stored editor HTML for reading. `className` is the wrapper's class, `lang` sets the
 * language of the content, `markup` renders the saved profile ('html', 'plain' or 'email'), and
 * `issues` reports what the sanitiser removed.
 */
export function render(html, opts = {}) {
  const issues = [];
  const markup = normalizeMarkup(opts.markup);
  const clean = formatMarkup(html, markup, Object.assign({}, opts, { issues }));
  const lang = opts.lang ? ' lang="' + escapeAttr(opts.lang) + '"' : '';
  const dir = opts.dir ? ' dir="' + escapeAttr(opts.dir) + '"' : '';
  const cls = ['aurora-render'].concat(opts.className ? String(opts.className).split(/\s+/) : []).join(' ');
  return {
    html: '<article class="' + escapeAttr(cls) + '" data-markup="' + markup + '"' + lang + dir + '>' + clean + '</article>',
    markup,
    issues
  };
}

