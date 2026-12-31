/* The one link policy shared by the project's runtimes.
 *
 * `sanitizer/rules.json` is the source of truth. The browser gets its copy through the generated
 * `js/aurora-sanitize.js`, PHP reads `sanitizer/rules.php`, and the Node renderer and the tests
 * read this module. `test/link-policy.mjs` fails if these constants and rules.json drift, so adding
 * a link type cannot make the browser accept a URL that the server or a save endpoint then drops.
 *
 * Kept free of Node built-ins: a Worker can import the renderer without pulling in `fs`.
 */
export const LINK_TYPES = Object.freeze(['web', 'email', 'tel', 'sms']);

export const LINK_SCHEMES = Object.freeze({
  web: Object.freeze(['http', 'https']),
  email: Object.freeze(['mailto']),
  tel: Object.freeze(['tel']),
  sms: Object.freeze(['sms'])
});

export const MARKUP_LINK_TYPES = Object.freeze({
  html: Object.freeze(['web', 'email', 'tel', 'sms']),
  email: Object.freeze(['web', 'email']),
  plain: Object.freeze([])
});

/** The URL-scheme test every runtime uses for an href (rules.json `schemes.href`). */
export const SAFE_HREF_SOURCE = '^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)';
export const SAFE_HREF = new RegExp(SAFE_HREF_SOURCE, 'i');

/** The content URL sources in rules.json: data: media is allowed only when opted in. */
export const SAFE_URL_SOURCES = Object.freeze({
  href: SAFE_HREF_SOURCE,
  default: '^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|bmp)|video/|audio/))',
  img: '^(https?:|mailto:|tel:|sms:|#|/|\\.|data:(image/(png|jpe?g|gif|webp|svg\\+xml|bmp)|video/|audio/))'
});
const SAFE_URL_DEFAULT = new RegExp(SAFE_URL_SOURCES.default, 'i');
const SAFE_URL_IMG = new RegExp(SAFE_URL_SOURCES.img, 'i');

/**
 * The one URL policy for plugin fields, previews, link checks and sanitising runtimes.
 * Options: `allowData` (default false), `allowSvg` (only with allowData), `allowContact` (default true).
 * Backslashes are refused so a URL parser cannot treat one as a path separator or scheme escape.
 */
export function isSafeUrl(value, opts = {}) {
  const v = String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!v || v.includes('\\')) return false;
  if (/^(javascript|vbscript|livescript):/i.test(v)) return false;
  if (/^data:/i.test(v)) {
    if (!opts.allowData) return false;
    return (opts.allowSvg ? SAFE_URL_IMG : SAFE_URL_DEFAULT).test(v);
  }
  if (opts.allowContact === false && /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:/i.test(v)) return false;
  return SAFE_HREF.test(v);
}

/** The link types a markup profile allows. An unknown profile gets the rich-HTML set. */
export function linkTypesFor(markup) {
  const list = MARKUP_LINK_TYPES[String(markup || 'html')] || MARKUP_LINK_TYPES.html;
  return [...new Set(list.filter((type) => LINK_TYPES.includes(type)))];
}

const SCHEME_TESTS = LINK_TYPES.map((type) =>
  [type, new RegExp('^(?:' + (LINK_SCHEMES[type] || []).join('|') + '):', 'i')]);

/** The scheme family of a stored href, or null when it is not one of the typed links. */
export function typeOfHref(href) {
  const value = String(href == null ? '' : href).replace(/[\u0000-\u001F\u007F\s]+/g, '').trim();
  for (const [type, re] of SCHEME_TESTS) {
    if (re.test(value)) return type;
  }
  return null;
}
