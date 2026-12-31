/* Safe server-side fetch for untrusted addresses.
 *
 * The browser URL policy blocks dangerous schemes; it does not stop server-side request forgery.
 * A server that fetches a URL supplied by a user must allow only named hosts, reject private and
 * special network addresses after name lookup, recheck every redirect, and cap the response.
 *
 *   import { fetchSafe } from './server/safe-fetch.mjs';
 *   const result = await fetchSafe(userUrl, {
 *     allowedHosts: ['example.com', '*.trusted.example'],
 *     allowedMimeTypes: ['text/html', 'application/json']
 *   });
 *
 * The lookup result is pinned to the connection so a second DNS answer cannot move the request
 * to another address. Cookies and credentials are not sent. Every failure is a SafeFetchError
 * with a stable `code`.
 */
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 10000;
const DEFAULT_MIME_TYPES = Object.freeze(['text/html', 'text/plain', 'application/json']);

export class SafeFetchError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'SafeFetchError';
    this.code = code;
    if (details.status !== undefined) this.status = details.status;
    if (details.url !== undefined) this.url = details.url;
  }
}

const MAX_V4 = 0xffffffffn;

const IPV4_BLOCKED = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
].map(([base, prefix]) => ({ base: parseIPv4(base), prefix }));

const IPV6_BLOCKED = [
  ['::', 96],
  ['::ffff:0:0', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32],
  ['2001:2::', 48],
  ['2001:10::', 28],
  ['2001:20::', 28],
  ['2001:db8::', 32],
  ['3fff::', 20],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8]
].map(([base, prefix]) => ({ base: parseIPv6(base), prefix }));

function parseIPv4(ip) {
  if (typeof ip !== 'string' || !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) return null;
  const parts = ip.split('.').map(Number);
  if (parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return ((BigInt(parts[0]) << 24n) | (BigInt(parts[1]) << 16n)
    | (BigInt(parts[2]) << 8n) | BigInt(parts[3])) & MAX_V4;
}

function parseIPv6(input) {
  if (typeof input !== 'string' || !input || input.includes('%')) return null;
  let ip = input.trim().toLowerCase();
  if (!ip.includes(':')) return null;
  if (ip.includes('.')) {
    const lastColon = ip.lastIndexOf(':');
    const v4 = parseIPv4(ip.slice(lastColon + 1));
    if (v4 === null) return null;
    const high = Number((v4 >> 16n) & 0xffffn).toString(16);
    const low = Number(v4 & 0xffffn).toString(16);
    ip = ip.slice(0, lastColon + 1) + high + ':' + low;
  }
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const parts = [];
  if (halves.length === 2) {
    const zeros = 8 - left.length - right.length;
    if (zeros < 1) return null;
    parts.push(...left, ...Array(zeros).fill('0'), ...right);
  } else {
    parts.push(...left);
  }
  if (parts.length !== 8) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    value = (value << 16n) | BigInt(parseInt(part, 16));
  }
  return value;
}

function inPrefixV4(value, base, prefix) {
  if (prefix === 0) return true;
  const mask = (MAX_V4 << BigInt(32 - prefix)) & MAX_V4;
  return (value & mask) === (base & mask);
}

function inPrefixV6(value, base, prefix) {
  if (value === null || base === null || prefix < 0 || prefix > 128) return false;
  if (prefix === 0) return true;
  const shift = BigInt(128 - prefix);
  return (value >> shift) === (base >> shift);
}

function isBlockedV4Number(value) {
  return IPV4_BLOCKED.some(({ base, prefix }) => inPrefixV4(value, base, prefix));
}

function isBlockedV6Number(value) {
  if (IPV6_BLOCKED.some(({ base, prefix }) => inPrefixV6(value, base, prefix))) return true;
  // NAT64 and 6to4 carry an IPv4 address in the low or middle bits. Block them when that
  // address is private, even though the IPv6 prefix itself is public.
  const nat64 = parseIPv6('64:ff9b::');
  if (inPrefixV6(value, nat64, 96)) {
    return isBlockedV4Number(value & MAX_V4);
  }
  const sixToFour = parseIPv6('2002::');
  if (inPrefixV6(value, sixToFour, 16)) {
    return isBlockedV4Number((value >> 80n) & MAX_V4);
  }
  return false;
}

/** True when the address is unsafe to connect to. Invalid input is blocked. */
export function isPrivateIp(address) {
  let ip = String(address == null ? '' : address).trim();
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1);
  if (!ip || ip.includes('%')) return true;
  const v4 = parseIPv4(ip);
  if (v4 !== null) return isBlockedV4Number(v4);
  const v6 = parseIPv6(ip);
  if (v6 !== null) return isBlockedV6Number(v6);
  return true;
}

function normalizeHost(hostname) {
  let host = String(hostname == null ? '' : hostname).trim().toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  host = host.replace(/\.$/, '');
  if (!host || /[\s/\\%]/.test(host) || /[\u0000-\u001F\u007F]/.test(host)) return '';
  return host;
}

/** True when the host matches the allowlist. Wildcards are only `*.example.com`. */
export function hostAllowed(hostname, allowedHosts) {
  const host = normalizeHost(hostname);
  if (!host) return false;
  const entries = Array.isArray(allowedHosts)
    ? allowedHosts
    : allowedHosts instanceof Set
      ? [...allowedHosts]
      : typeof allowedHosts === 'string'
        ? allowedHosts.split(',')
        : [];
  if (!entries.length) return false;
  return entries.some((raw) => {
    const entry = String(raw == null ? '' : raw).trim().toLowerCase().replace(/\.$/, '');
    if (!entry) return false;
    if (entry.startsWith('*.')) {
      const suffix = entry.slice(1);
      return host.length > suffix.length && host.endsWith(suffix);
    }
    return host === entry;
  });
}

function normalizeMime(value) {
  return String(value == null ? '' : value).split(';', 1)[0].trim().toLowerCase();
}

/** True when a Content-Type value matches one exact type, a type/* wildcard or a RegExp. */
export function mimeAllowed(contentType, allowedMimeTypes = DEFAULT_MIME_TYPES) {
  const type = normalizeMime(contentType);
  if (!type) return false;
  const entries = Array.isArray(allowedMimeTypes) ? allowedMimeTypes : [allowedMimeTypes];
  if (!entries.length) return false;
  return entries.some((entry) => {
    if (entry instanceof RegExp) return entry.test(type);
    const pattern = normalizeMime(entry);
    if (!pattern) return false;
    if (pattern === '*/*') return true;
    if (pattern.endsWith('/*')) return type.startsWith(pattern.slice(0, -1));
    return type === pattern;
  });
}

/** Validate scheme, credentials and allowlist before any DNS lookup or connection. */
export function validateUrl(rawUrl, options = {}) {
  const raw = String(rawUrl == null ? '' : rawUrl).trim();
  if (!raw || /[\u0000-\u001F\u007F]/.test(raw) || raw.includes('\\')) {
    throw new SafeFetchError('INVALID_URL', 'URL contains invalid characters');
  }
  const authority = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/, 1)[0];
  if (authority.includes('@')) {
    throw new SafeFetchError('CREDENTIALS', 'URLs with credentials are not allowed');
  }
  let url;
  try {
    url = new URL(raw);
  } catch (err) {
    throw new SafeFetchError('INVALID_URL', 'URL could not be parsed');
  }
  if (!/^https?:$/.test(url.protocol)) {
    throw new SafeFetchError('BAD_SCHEME', 'Only http and https URLs are allowed');
  }
  if (url.username || url.password) {
    throw new SafeFetchError('CREDENTIALS', 'URLs with credentials are not allowed');
  }
  const host = normalizeHost(url.hostname);
  if (!host) throw new SafeFetchError('INVALID_URL', 'URL has no valid host');
  if (!hostAllowed(host, options.allowedHosts)) {
    throw new SafeFetchError('HOST_NOT_ALLOWED', 'Host is not allowed: ' + host);
  }
  return url;
}

async function defaultLookup(hostname) {
  const rows = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return rows.map((row) => row.address);
}

function normalizeLookupResult(result) {
  if (result == null) return [];
  const list = Array.isArray(result) ? result : [result];
  return list.map((entry) => {
    if (typeof entry === 'string') return entry;
    if (entry && typeof entry.address === 'string') return entry.address;
    return '';
  }).filter(Boolean);
}

/** Resolve a validated URL and refuse the request when any answer is a blocked address. */
export async function resolveAllowedAddress(url, options = {}) {
  const host = normalizeHost(url.hostname);
  if (!host) throw new SafeFetchError('INVALID_URL', 'URL has no valid host');
  const literal = parseIPv4(host) !== null || parseIPv6(host) !== null;
  let addresses;
  if (literal) {
    addresses = [host];
  } else {
    const lookup = typeof options.lookup === 'function' ? options.lookup : defaultLookup;
    try {
      addresses = normalizeLookupResult(await lookup(host));
    } catch (err) {
      throw new SafeFetchError('DNS_FAILED', 'Host lookup failed: ' + host);
    }
  }
  if (!addresses.length) throw new SafeFetchError('DNS_FAILED', 'Host has no addresses: ' + host);
  const check = typeof options.addressCheck === 'function'
    ? options.addressCheck
    : (address) => !isPrivateIp(address);
  const blocked = addresses.find((address) => {
    try {
      return !check(address);
    } catch (err) {
      return true;
    }
  });
  if (blocked !== undefined) {
    throw new SafeFetchError('PRIVATE_ADDRESS', 'Address is not allowed: ' + blocked);
  }
  return { address: addresses[0], addresses };
}

const FORBIDDEN_HEADERS = new Set([
  'cookie', 'cookie2', 'authorization', 'proxy-authorization', 'host', 'connection',
  'content-length', 'transfer-encoding', 'upgrade', 'keep-alive', 'te', 'trailer'
]);

function cleanRequestHeaders(input) {
  const out = {};
  if (input && typeof input === 'object') {
    for (const [rawName, rawValue] of Object.entries(input)) {
      const name = String(rawName).toLowerCase();
      if (!/^[a-z0-9!#$%&'*+.^_`|~-]+$/.test(name)) continue;
      if (FORBIDDEN_HEADERS.has(name) || name.startsWith('proxy-')) continue;
      if (rawValue === undefined || rawValue === null) continue;
      const value = Array.isArray(rawValue) ? rawValue.join(', ') : String(rawValue);
      if (/[\r\n]/.test(value)) continue;
      out[name] = value;
    }
  }
  if (!out.accept) out.accept = '*/*';
  if (!out['user-agent']) out['user-agent'] = 'AuroraDocs-safe-fetch/1.0';
  return out;
}

function timeoutError() {
  return new SafeFetchError('TIMEOUT', 'Request timed out');
}

async function raceAbort(promise, signal) {
  if (signal.aborted) throw timeoutError();
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(timeoutError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

function requestOnce(url, address, headers, options, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(timeoutError());
      return;
    }
    const transport = url.protocol === 'https:' ? https : http;
    const host = normalizeHost(url.hostname);
    const requestHeaders = { ...headers, host: url.host };
    const reqOptions = {
      hostname: address,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: options.method || 'GET',
      headers: requestHeaders,
      agent: false,
      rejectUnauthorized: true
    };
    if (url.protocol === 'https:' && net.isIP(host) === 0) reqOptions.servername = host;

    let done = false;
    let response = null;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      signal.removeEventListener('abort', onAbort);
      fn(value);
    };
    const fail = (err) => finish(reject, err instanceof SafeFetchError
      ? err
      : new SafeFetchError('FETCH_FAILED', err && err.message ? err.message : 'Request failed'));
    const onAbort = () => {
      try { if (response) response.destroy(); } catch (err) { /* already closed */ }
      try { req.destroy(); } catch (err) { /* already closed */ }
      finish(reject, timeoutError());
    };
    signal.addEventListener('abort', onAbort, { once: true });

    const req = transport.request(reqOptions, (res) => {
      response = res;
      res.on('error', fail);
      res.on('aborted', () => fail(new SafeFetchError('FETCH_FAILED', 'Response was aborted')));
      const status = res.statusCode || 0;
      const responseHeaders = res.headers;
      if (status >= 300 && status < 400) {
        finish(resolve, { status, headers: responseHeaders, body: null, bytes: 0 });
        res.destroy();
        return;
      }
      if (status < 200 || status >= 300) {
        finish(reject, new SafeFetchError('HTTP_ERROR', 'HTTP status ' + status, { status, url: url.href }));
        res.destroy();
        return;
      }
      const declared = Number(responseHeaders['content-length']);
      if (Number.isFinite(declared) && declared > options.maxBytes) {
        finish(reject, new SafeFetchError('TOO_LARGE', 'Response is larger than ' + options.maxBytes + ' bytes'));
        res.destroy();
        return;
      }
      const contentType = responseHeaders['content-type'] || '';
      if (!mimeAllowed(contentType, options.allowedMimeTypes)) {
        finish(reject, new SafeFetchError('BAD_CONTENT_TYPE', 'Content-Type is not allowed: ' + (contentType || '(none)')));
        res.destroy();
        return;
      }
      const chunks = [];
      let bytes = 0;
      res.on('data', (chunk) => {
        if (done) return;
        bytes += chunk.length;
        if (bytes > options.maxBytes) {
          finish(reject, new SafeFetchError('TOO_LARGE', 'Response is larger than ' + options.maxBytes + ' bytes'));
          res.destroy();
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => finish(resolve, {
        status,
        headers: responseHeaders,
        contentType,
        body: Buffer.concat(chunks, bytes),
        bytes
      }));
    });
    req.on('error', fail);
    req.end();
  });
}

/**
 * Fetch a URL with SSRF protection.
 *
 * Options: `allowedHosts` (required), `allowedMimeTypes`, `maxBytes`, `maxRedirects`,
 * `timeoutMs`, `headers` (cookies and credentials are stripped), `method` (GET or HEAD),
 * `lookup` and `addressCheck` (seams for tests and controlled deployments).
 */
export async function fetchSafe(rawUrl, options = {}) {
  const opts = {
    allowedHosts: options.allowedHosts,
    allowedMimeTypes: options.allowedMimeTypes === undefined ? DEFAULT_MIME_TYPES : options.allowedMimeTypes,
    maxBytes: options.maxBytes === undefined ? DEFAULT_MAX_BYTES : Number(options.maxBytes),
    maxRedirects: options.maxRedirects === undefined ? DEFAULT_MAX_REDIRECTS : Number(options.maxRedirects),
    timeoutMs: options.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : Number(options.timeoutMs),
    method: String(options.method || 'GET').toUpperCase(),
    headers: options.headers,
    lookup: options.lookup,
    addressCheck: options.addressCheck
  };
  if (!Array.isArray(opts.allowedHosts) && !(opts.allowedHosts instanceof Set) && typeof opts.allowedHosts !== 'string') {
    throw new SafeFetchError('HOST_NOT_ALLOWED', 'An allowedHosts list is required');
  }
  if (!Number.isFinite(opts.maxBytes) || opts.maxBytes < 0) {
    throw new SafeFetchError('INVALID_OPTION', 'maxBytes must be a non-negative number');
  }
  if (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs <= 0) {
    throw new SafeFetchError('INVALID_OPTION', 'timeoutMs must be a positive number');
  }
  if (!Number.isInteger(opts.maxRedirects) || opts.maxRedirects < 0) {
    throw new SafeFetchError('INVALID_OPTION', 'maxRedirects must be a non-negative integer');
  }
  if (opts.method !== 'GET' && opts.method !== 'HEAD') {
    throw new SafeFetchError('BAD_METHOD', 'Only GET and HEAD are allowed');
  }

  let current = validateUrl(rawUrl, opts);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  const headers = cleanRequestHeaders(opts.headers);
  let redirects = 0;
  try {
    for (;;) {
      const resolved = await raceAbort(resolveAllowedAddress(current, opts), controller.signal);
      const result = await requestOnce(current, resolved.address, headers, opts, controller.signal);
      if (result.status >= 300 && result.status < 400) {
        const location = result.headers.location;
        if (!location) {
          throw new SafeFetchError('HTTP_ERROR', 'Redirect response has no Location header', { status: result.status, url: current.href });
        }
        if (redirects >= opts.maxRedirects) {
          throw new SafeFetchError('REDIRECT_LIMIT', 'Too many redirects');
        }
        redirects++;
        let next;
        try {
          next = new URL(location, current);
        } catch (err) {
          throw new SafeFetchError('INVALID_URL', 'Redirect location could not be parsed');
        }
        current = validateUrl(next.href, opts);
        continue;
      }
      return {
        url: current.href,
        status: result.status,
        contentType: result.contentType || result.headers['content-type'] || '',
        headers: result.headers,
        body: result.body,
        bytes: result.bytes
      };
    }
  } finally {
    clearTimeout(timer);
  }
}
