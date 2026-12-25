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

/** The URL-scheme test every runtime uses for an href (rules.json `schemes.default`). */
export const SAFE_HREF_SOURCE = '^(https?:|mailto:|tel:|sms:|#|/|\\.|[^:]*$)';
export const SAFE_HREF = new RegExp(SAFE_HREF_SOURCE, 'i');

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
