// Validation and output encoding for CMS metadata (`cms.*`) fields.
//
// The body sanitiser cleans saved HTML, not the metadata beside it. A theme that prints a title,
// slug, URL, tag or JSON-LD block must validate and encode those values too. The helpers here use
// the same rules as examples/cms/cms-meta.php, and test/cms-meta.mjs checks that both agree.
//
// Every validator returns { ok, value, error }. `value` is the normalised value on success and
// null on failure. `error` is null on success and a short message on failure.
import { isSafeUrl } from './link-policy.mjs';

export const LIMITS = Object.freeze({
  slug: 200,
  title: 200,
  excerpt: 500,
  url: 500,
  path: 500,
  tagLength: 64,
  tagCount: 50,
  termCount: 500,
  id: 64,
  locale: 32,
  date: 40
});

export const STATUSES = Object.freeze(['draft', 'in-review', 'published', 'scheduled']);
export const CMS_KEYS = Object.freeze([
  'cms.meta', 'cms.workflow', 'cms.slugHistory', 'cms.translations', 'cms.relations', 'cms.taxonomy'
]);
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const BAD_CHARS = /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCALE_RE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;
const TERM_RE = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.\-+&]{0,63}$/u;
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ID_UNDERSCORE_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const URL_UNSAFE = /[\s\\"'<>`]/;

const ok = (value) => ({ ok: true, value, error: null });
const fail = (error) => ({ ok: false, value: null, error });
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const charLength = (s) => Array.from(s).length;
const hasBadChars = (s) => BAD_CHARS.test(s);
const trimSpace = (s) => s.replace(/^ +| +$/g, '');

/** Trim and collapse runs of spaces in a validated metadata string. */
function cleanText(s) {
  return trimSpace(s.replace(/ +/g, ' '));
}

/** HTML-escape text or a quoted attribute value. Null and undefined become an empty string. */
export function encodeHtml(value) {
  if (value == null) return '';
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value).replace(/[&<>"']/g, (c) => map[c]);
}

/** Escape a value for a double-quoted HTML attribute. */
export function encodeAttr(value) {
  return encodeHtml(value);
}

/** Validate a metadata slug and normalise separators to lower-case single hyphens. */
export function validateSlug(value, opts = {}) {
  const label = opts.label || 'slug';
  const allowEmpty = opts.allowEmpty !== false;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value).toLowerCase().replace(/[ _]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  if (charLength(v) > LIMITS.slug) return fail(label + ' is too long');
  if (!v) return allowEmpty ? ok('') : fail(label + ' is required');
  if (v.includes('..') || !SLUG_RE.test(v)) {
    return fail(label + ' must use lower-case letters, digits and single hyphens');
  }
  return ok(v);
}

/** Trim, collapse spaces and cap a metadata text field. Control and bidi characters are refused. */
export function validateText(value, opts = {}) {
  const label = opts.label || 'value';
  const min = opts.min == null ? 0 : opts.min;
  const max = opts.max == null ? LIMITS.excerpt : opts.max;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = cleanText(value);
  if (charLength(v) > max) return fail(label + ' is too long');
  if (charLength(v) < min) return fail(label + ' is required');
  return ok(v);
}

/** Validate a URL with the shared link policy, or an absolute http(s) URL when opts.absolute is set. */
export function validateUrl(value, opts = {}) {
  const label = opts.label || 'url';
  const allowEmpty = opts.allowEmpty !== false;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value);
  if (!v) return allowEmpty ? ok('') : fail(label + ' is required');
  if (charLength(v) > LIMITS.url) return fail(label + ' is too long');
  if (URL_UNSAFE.test(v)) return fail(label + ' contains unsafe characters');
  if (opts.absolute) {
    if (!/^https?:\/\//i.test(v)) return fail(label + ' must be an absolute http(s) URL');
    let url;
    try { url = new URL(v); } catch (e) { return fail(label + ' is not a valid URL'); }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
      return fail(label + ' must be an absolute http(s) URL');
    }
    if (url.username || url.password) return fail(label + ' must not contain credentials');
    return ok(v);
  }
  if (!isSafeUrl(v, { allowData: false, allowContact: opts.allowContact !== false })) {
    return fail(label + ' uses an unsafe URL scheme');
  }
  return ok(v);
}

/** Validate a site path: a single-slash path without traversal, or an absolute http(s) URL. */
export function validateSitePath(value, opts = {}) {
  const label = opts.label || 'path';
  const allowEmpty = opts.allowEmpty !== false;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value);
  if (!v) return allowEmpty ? ok('') : fail(label + ' is required');
  if (charLength(v) > LIMITS.path) return fail(label + ' is too long');
  if (URL_UNSAFE.test(v)) return fail(label + ' contains unsafe characters');
  if (/^https?:\/\//i.test(v)) return validateUrl(v, { label, absolute: true, allowEmpty: false });
  if (v.startsWith('//')) return fail(label + ' must not start with //');
  if (v.charAt(0) !== '/') return fail(label + ' must start with / or be an absolute http(s) URL');
  if (v.includes('..') || /%2e/i.test(v)) return fail(label + ' must not contain traversal');
  return ok(v);
}

function validateTermList(value, opts = {}) {
  const label = opts.label || 'tags';
  const maxItems = opts.maxItems == null ? LIMITS.tagCount : opts.maxItems;
  if (!Array.isArray(value)) return fail(label + ' must be an array');
  if (value.length > maxItems) return fail(label + ' must have at most ' + maxItems + ' items');
  const seen = new Set();
  const out = [];
  for (let i = 0; i < value.length; i++) {
    const item = value[i];
    if (typeof item !== 'string') return fail(label + ' items must be strings');
    if (hasBadChars(item)) return fail(label + ' contains control or invisible characters');
    const v = cleanText(item);
    const len = charLength(v);
    if (len < 1) return fail(label + ' items must not be empty');
    if (len > LIMITS.tagLength) return fail(label + ' items must be at most ' + LIMITS.tagLength + ' characters');
    if (!TERM_RE.test(v)) return fail(label + ' item has unsupported characters');
    const key = v.toLowerCase();
    if (!seen.has(key)) { seen.add(key); out.push(v); }
  }
  return ok(out);
}

/** Validate and normalise up to 50 tags (1 to 64 characters each). */
export function validateTags(value, opts = {}) {
  return validateTermList(value, { label: opts.label || 'tags', maxItems: opts.maxItems == null ? LIMITS.tagCount : opts.maxItems });
}

/** Validate and normalise up to 500 taxonomy terms (1 to 64 characters each). */
export function validateTerms(value, opts = {}) {
  return validateTermList(value, { label: opts.label || 'terms', maxItems: opts.maxItems == null ? LIMITS.termCount : opts.maxItems });
}

function validYmd(y, m, d) {
  const year = Number(y), month = Number(m), day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

/** Validate an ISO date or date-time with a timezone. Date-times are normalised to UTC. */
export function validateDate(value, opts = {}) {
  const label = opts.label || 'date';
  const allowEmpty = opts.allowEmpty !== false;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value);
  if (!v) return allowEmpty ? ok('') : fail(label + ' is required');
  if (charLength(v) > LIMITS.date) return fail(label + ' is too long');
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-');
    if (!validYmd(y, m, d)) return fail(label + ' is not a valid date');
    return ok(v);
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(v);
  if (!m) return fail(label + ' must be an ISO date or date-time');
  if (!validYmd(m[1], m[2], m[3]) || Number(m[4]) > 23 || Number(m[5]) > 59 || (m[6] !== undefined && Number(m[6]) > 59)) {
    return fail(label + ' is not a valid date-time');
  }
  const off = m[8] === 'Z' ? null : /^([+-])(\d{2}):(\d{2})$/.exec(m[8]);
  if (off && (Number(off[2]) > 23 || Number(off[3]) > 59)) return fail(label + ' is not a valid date-time');
  const time = Date.parse(v);
  if (Number.isNaN(time)) return fail(label + ' is not a valid date-time');
  return ok(new Date(time).toISOString());
}

/** Validate and lower-case an id. Page ids refuse underscores unless opts.allowUnderscore is set. */
export function validateId(value, opts = {}) {
  const label = opts.label || 'id';
  const allowEmpty = opts.allowEmpty === true;
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value).toLowerCase();
  if (!v) return allowEmpty ? ok('') : fail(label + ' is required');
  const re = opts.allowUnderscore ? ID_UNDERSCORE_RE : ID_RE;
  if (!re.test(v)) return fail(label + ' must use lower-case letters, digits, hyphens' + (opts.allowUnderscore ? ' and underscores' : ''));
  return ok(v);
}

/** Validate and lower-case a language tag such as en, de or pt-br. */
export function validateLocale(value, opts = {}) {
  const label = opts.label || 'locale';
  if (typeof value !== 'string') return fail(label + ' must be a string');
  if (hasBadChars(value)) return fail(label + ' contains control or invisible characters');
  const v = trimSpace(value).toLowerCase();
  if (!v) return fail(label + ' is required');
  if (charLength(v) > LIMITS.locale || !LOCALE_RE.test(v)) return fail(label + ' is not a valid language tag');
  return ok(v);
}

/** Validate a workflow status. */
export function validateStatus(value, opts = {}) {
  const label = opts.label || 'status';
  if (typeof value !== 'string' || hasBadChars(value)) return fail(label + ' is unknown');
  const v = trimSpace(value).toLowerCase();
  if (!STATUSES.includes(v)) return fail(label + ' is unknown');
  return ok(v);
}

/** Validate and normalise a boolean from true/false, 1/0 or the words true/false. */
export function validateBoolean(value, opts = {}) {
  const label = opts.label || 'value';
  if (opts.allowEmpty && (value === '' || value == null)) return ok(null);
  if (value === true || value === 1 || value === '1') return ok(true);
  if (value === false || value === 0 || value === '0') return ok(false);
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true') return ok(true);
    if (v === 'false') return ok(false);
  }
  return fail(label + ' must be a boolean');
}

function checkKeys(obj, label, allowed) {
  for (const key of Object.keys(obj)) {
    if (UNSAFE_KEYS.has(key)) return label + ' has an unsafe key: ' + key;
    if (!allowed.includes(key)) return label + ' has an unknown field: ' + key;
  }
  return '';
}

function requireFields(obj, label, fields) {
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(obj, field)) return label + ' is missing field: ' + field;
  }
  return '';
}

function validateMetaObject(v) {
  if (!isObject(v)) return fail('cms.meta must be an object');
  const fields = ['slug', 'excerpt', 'canonical', 'socialImage', 'tags'];
  const problem = checkKeys(v, 'cms.meta', fields) || requireFields(v, 'cms.meta', fields);
  if (problem) return fail(problem);
  const slug = validateSlug(v.slug, { label: 'cms.meta.slug', allowEmpty: true });
  if (!slug.ok) return slug;
  const excerpt = validateText(v.excerpt, { label: 'cms.meta.excerpt', max: LIMITS.excerpt });
  if (!excerpt.ok) return excerpt;
  const canonical = validateUrl(v.canonical, { label: 'cms.meta.canonical', absolute: true, allowEmpty: true });
  if (!canonical.ok) return canonical;
  const socialImage = validateUrl(v.socialImage, { label: 'cms.meta.socialImage', absolute: true, allowEmpty: true });
  if (!socialImage.ok) return socialImage;
  const tags = validateTags(v.tags, { label: 'cms.meta.tags' });
  if (!tags.ok) return tags;
  return ok({ slug: slug.value, excerpt: excerpt.value, canonical: canonical.value, socialImage: socialImage.value, tags: tags.value });
}

function validateWorkflowObject(v) {
  if (!isObject(v)) return fail('cms.workflow must be an object');
  const fields = ['status', 'publishAt', 'reviewer', 'note', 'audit'];
  const problem = checkKeys(v, 'cms.workflow', fields) || requireFields(v, 'cms.workflow', fields);
  if (problem) return fail(problem);
  const status = validateStatus(v.status, { label: 'cms.workflow.status' });
  if (!status.ok) return status;
  const publishAt = validateDate(v.publishAt, { label: 'cms.workflow.publishAt', allowEmpty: true });
  if (!publishAt.ok) return publishAt;
  const reviewer = validateText(v.reviewer, { label: 'cms.workflow.reviewer', max: 120 });
  if (!reviewer.ok) return reviewer;
  const note = validateText(v.note, { label: 'cms.workflow.note', max: 1000 });
  if (!note.ok) return note;
  if (!Array.isArray(v.audit)) return fail('cms.workflow.audit must be an array');
  if (v.audit.length > 50) return fail('cms.workflow.audit must have at most 50 items');
  const audit = [];
  for (const row of v.audit) {
    if (!isObject(row)) return fail('cms.workflow.audit has a bad row');
    const bad = checkKeys(row, 'cms.workflow.audit', ['at', 'from', 'to', 'note'])
      || requireFields(row, 'cms.workflow.audit', ['at', 'from', 'to', 'note']);
    if (bad) return fail(bad);
    const at = validateDate(row.at, { label: 'cms.workflow.audit.at', allowEmpty: true });
    if (!at.ok) return at;
    const from = validateStatus(row.from, { label: 'cms.workflow.audit.from' });
    if (!from.ok) return from;
    const to = validateStatus(row.to, { label: 'cms.workflow.audit.to' });
    if (!to.ok) return to;
    const rowNote = validateText(row.note, { label: 'cms.workflow.audit.note', max: 500 });
    if (!rowNote.ok) return rowNote;
    audit.push({ at: at.value, from: from.value, to: to.value, note: rowNote.value });
  }
  return ok({ status: status.value, publishAt: publishAt.value, reviewer: reviewer.value, note: note.value, audit });
}

function validateSlugHistoryObject(v) {
  if (!isObject(v)) return fail('cms.slugHistory must be an object');
  const problem = checkKeys(v, 'cms.slugHistory', ['current', 'entries']) || requireFields(v, 'cms.slugHistory', ['current', 'entries']);
  if (problem) return fail(problem);
  const current = validateSlug(v.current, { label: 'cms.slugHistory.current', allowEmpty: true });
  if (!current.ok) return current;
  if (!Array.isArray(v.entries)) return fail('cms.slugHistory.entries must be an array');
  if (v.entries.length > 500) return fail('cms.slugHistory.entries must have at most 500 items');
  const entries = [];
  for (const row of v.entries) {
    if (!isObject(row)) return fail('cms.slugHistory.entries has a bad row');
    const bad = checkKeys(row, 'cms.slugHistory.entries', ['from', 'to', 'at'])
      || requireFields(row, 'cms.slugHistory.entries', ['from', 'to', 'at']);
    if (bad) return fail(bad);
    const from = validateSlug(row.from, { label: 'cms.slugHistory.entries.from', allowEmpty: false });
    if (!from.ok) return from;
    const to = validateSlug(row.to, { label: 'cms.slugHistory.entries.to', allowEmpty: false });
    if (!to.ok) return to;
    const at = validateDate(row.at, { label: 'cms.slugHistory.entries.at', allowEmpty: true });
    if (!at.ok) return at;
    entries.push({ from: from.value, to: to.value, at: at.value });
  }
  return ok({ current: current.value, entries });
}

function validateTranslationsObject(v) {
  if (!isObject(v)) return fail('cms.translations must be an object');
  const problem = checkKeys(v, 'cms.translations', ['source', 'versions']) || requireFields(v, 'cms.translations', ['source', 'versions']);
  if (problem) return fail(problem);
  const source = validateLocale(v.source, { label: 'cms.translations.source' });
  if (!source.ok) return source;
  if (!Array.isArray(v.versions)) return fail('cms.translations.versions must be an array');
  if (v.versions.length > 20) return fail('cms.translations.versions must have at most 20 items');
  const versions = [];
  for (const row of v.versions) {
    if (!isObject(row)) return fail('cms.translations.versions has a bad row');
    const bad = checkKeys(row, 'cms.translations.versions', ['locale', 'id', 'title', 'url'])
      || requireFields(row, 'cms.translations.versions', ['locale', 'id', 'title', 'url']);
    if (bad) return fail(bad);
    const locale = validateLocale(row.locale, { label: 'cms.translations.versions.locale' });
    if (!locale.ok) return locale;
    const id = validateId(row.id, { label: 'cms.translations.versions.id', allowEmpty: true, allowUnderscore: true });
    if (!id.ok) return id;
    const title = validateText(row.title, { label: 'cms.translations.versions.title', min: 1, max: 200 });
    if (!title.ok) return title;
    const url = validateSitePath(row.url, { label: 'cms.translations.versions.url', allowEmpty: true });
    if (!url.ok) return url;
    versions.push({ locale: locale.value, id: id.value, title: title.value, url: url.value });
  }
  return ok({ source: source.value, versions });
}

function validateRelationsList(v) {
  if (!Array.isArray(v)) return fail('cms.relations must be an array');
  if (v.length > 20) return fail('cms.relations must have at most 20 items');
  const rows = [];
  for (const row of v) {
    if (!isObject(row)) return fail('cms.relations has a bad row');
    const bad = checkKeys(row, 'cms.relations', ['id', 'title', 'path'])
      || requireFields(row, 'cms.relations', ['id', 'title', 'path']);
    if (bad) return fail(bad);
    const id = validateId(row.id, { label: 'cms.relations.id', allowUnderscore: true });
    if (!id.ok) return id;
    const title = validateText(row.title, { label: 'cms.relations.title', min: 1, max: 200 });
    if (!title.ok) return title;
    const path = validateSitePath(row.path, { label: 'cms.relations.path', allowEmpty: true });
    if (!path.ok) return path;
    rows.push({ id: id.value, title: title.value, path: path.value });
  }
  return ok(rows);
}

function validateTaxonomyObject(v) {
  if (!isObject(v)) return fail('cms.taxonomy must be an object');
  const problem = checkKeys(v, 'cms.taxonomy', ['terms']) || requireFields(v, 'cms.taxonomy', ['terms']);
  if (problem) return fail(problem);
  const terms = validateTerms(v.terms, { label: 'cms.taxonomy.terms' });
  if (!terms.ok) return terms;
  return ok({ terms: terms.value });
}

/**
 * Validate and normalise a `cms.*` data object. Unknown keys are refused unless opts.allowUnknown
 * is true. Prototype-polluting key names are always refused.
 */
export function validateCmsData(data, opts = {}) {
  const errors = [];
  if (!isObject(data)) return { ok: false, value: null, errors: ['data must be an object'] };
  const out = {};
  for (const key of Object.keys(data)) {
    if (UNSAFE_KEYS.has(key)) {
      errors.push('data has an unsafe key: ' + key);
      continue;
    }
    if (!CMS_KEYS.includes(key)) {
      if (opts.allowUnknown) { out[key] = data[key]; continue; }
      errors.push('unknown data key: ' + key);
      continue;
    }
    let result;
    if (key === 'cms.meta') result = validateMetaObject(data[key]);
    else if (key === 'cms.workflow') result = validateWorkflowObject(data[key]);
    else if (key === 'cms.slugHistory') result = validateSlugHistoryObject(data[key]);
    else if (key === 'cms.translations') result = validateTranslationsObject(data[key]);
    else if (key === 'cms.relations') result = validateRelationsList(data[key]);
    else result = validateTaxonomyObject(data[key]);
    if (result.ok) out[key] = result.value;
    else errors.push(result.error);
  }
  return errors.length
    ? { ok: false, value: null, errors }
    : { ok: true, value: out, errors: [] };
}

/** Validate a URL and return it escaped for a double-quoted attribute; invalid URLs become ''. */
export function encodeUrl(value, opts = {}) {
  const checked = validateUrl(value, opts);
  return checked.ok ? encodeAttr(checked.value) : '';
}

/** Encode a value for a JSON-LD script block, escaping markup and line separators. */
export function encodeJsonLd(value) {
  if (value === undefined) throw new TypeError('encodeJsonLd needs a JSON value');
  const json = JSON.stringify(value);
  if (json === undefined) throw new TypeError('encodeJsonLd needs a JSON value');
  const map = { '&': '\\u0026', '<': '\\u003c', '>': '\\u003e', '\u2028': '\\u2028', '\u2029': '\\u2029' };
  return json.replace(/[&<>\u2028\u2029]/g, (c) => map[c]);
}

/**
 * Render a small safe metadata head from validated fields. Invalid values are omitted; text is
 * escaped. `meta` may carry title, excerpt/description, canonical, socialImage, tags and jsonLd.
 */
export function renderMetaHead(meta) {
  if (!isObject(meta)) return '';
  const out = [];
  const title = validateText(meta.title, { label: 'title', min: 0, max: LIMITS.title });
  if (title.ok && title.value) out.push('<title>' + encodeHtml(title.value) + '</title>');
  const descValue = meta.description !== undefined ? meta.description : meta.excerpt;
  const description = validateText(descValue, { label: 'description', min: 0, max: 1000 });
  if (description.ok && description.value) {
    out.push('<meta name="description" content="' + encodeAttr(description.value) + '">');
  }
  const canonical = validateUrl(meta.canonical, { label: 'canonical', absolute: true, allowEmpty: true });
  if (canonical.ok && canonical.value) {
    out.push('<link rel="canonical" href="' + encodeUrl(canonical.value, { label: 'canonical', absolute: true }) + '">');
  }
  const image = validateUrl(meta.socialImage, { label: 'socialImage', absolute: true, allowEmpty: true });
  if (image.ok && image.value) {
    out.push('<meta property="og:image" content="' + encodeUrl(image.value, { label: 'socialImage', absolute: true }) + '">');
  }
  const tags = validateTags(meta.tags, { label: 'tags' });
  if (tags.ok && tags.value.length) {
    out.push('<meta name="keywords" content="' + encodeAttr(tags.value.join(', ')) + '">');
  }
  if (meta.jsonLd !== undefined && meta.jsonLd !== null) {
    try { out.push('<script type="application/ld+json">' + encodeJsonLd(meta.jsonLd) + '</script>'); }
    catch (e) { /* an unencodable value is omitted */ }
  }
  return out.join('\n');
}
