#!/usr/bin/env node
// Deployment security preflight for a live AuroraDocs site.
//
// It checks the controls in SECURITY.md that can be seen from outside: HTTPS, response headers,
// content security policy, cookie flags, dangerous methods, demo endpoint gates, dot-file and
// traversal blocking, upload response types and endpoint body caps. It needs no dependencies.
//
//   node scripts/security-preflight.mjs --base https://docs.example.com/
//   node scripts/security-preflight.mjs https://docs.example.com/ --json --strict
//   node scripts/security-preflight.mjs --base http://127.0.0.1:8080/ \
//     --save-url /api/save --forms-url /api/forms --revisions-url /api/revisions \
//     --upload-url /uploads/sample.svg
//
// Exit codes: 0 no failures, 1 a failure (or a warning with --strict), 2 bad arguments.
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_TIMEOUT = 10000;
const DEFAULT_OVERSIZE = 3 * 1024 * 1024;
const DEMO_PROBES = [
  { path: '/filemanager/save.php', post: true },
  { path: '/examples/save-php/save.php', post: true },
  { path: '/examples/save-php/load.php', post: false },
  { path: '/revisions/index.php', post: true }
];
const TRAVERSAL_PROBES = [
  { path: '/.git/config', label: 'dot file .git' },
  { path: '/.env', label: 'dot file .env' },
  { path: '/node_modules/', label: 'node_modules path' },
  { path: '/..%2f..%2fetc/passwd', label: 'encoded path traversal' },
  { path: '/%2e%2e%5cpackage.json', label: 'encoded backslash traversal' }
];
const SAFE_REFERRERS = new Set([
  'no-referrer', 'no-referrer-when-downgrade', 'origin', 'origin-when-cross-origin',
  'same-origin', 'strict-origin', 'strict-origin-when-cross-origin', 'unsafe-url'
]);
const CAP_STATUSES = new Set([400, 401, 403, 413]);

export function usage() {
  return [
    'Usage: node scripts/security-preflight.mjs [options] [base-url ...]',
    '',
    'Checks a live site for the deployment security controls listed in SECURITY.md.',
    '',
    'Options:',
    '  --base URL             Base URL to inspect (may be repeated)',
    '  --save-url URL         Save endpoint for the oversized POST check',
    '  --forms-url URL        Forms endpoint for the oversized POST check',
    '  --revisions-url URL    Revisions endpoint for the oversized POST check',
    '  --upload-url URL       Stored or uploaded file URL to check its response type',
    '  --oversize-bytes N     POST body size for the cap check (default 3145728)',
    '  --timeout MS           Request timeout in milliseconds (default 10000)',
    '  --json                 Print one JSON report instead of text lines',
    '  --strict               Treat warnings as failures',
    '  --help, -h             Show this help',
    '',
    'Relative endpoint URLs resolve against the first base URL.'
  ].join('\n');
}

export function parseArgs(argv) {
  const options = {
    bases: [], saveUrls: [], formsUrls: [], revisionsUrls: [], uploadUrls: [],
    json: false, strict: false, timeout: DEFAULT_TIMEOUT, oversizeBytes: DEFAULT_OVERSIZE
  };
  const needValue = (flag, value) => {
    if (value === undefined || value === '') throw new Error(flag + ' needs a value');
    return value;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--strict') {
      options.strict = true;
    } else if (arg === '--base') {
      options.bases.push(needValue('--base', argv[++i]));
    } else if (arg.startsWith('--base=')) {
      options.bases.push(needValue('--base', arg.slice('--base='.length)));
    } else if (arg === '--save-url') {
      options.saveUrls.push(needValue('--save-url', argv[++i]));
    } else if (arg.startsWith('--save-url=')) {
      options.saveUrls.push(needValue('--save-url', arg.slice('--save-url='.length)));
    } else if (arg === '--forms-url') {
      options.formsUrls.push(needValue('--forms-url', argv[++i]));
    } else if (arg.startsWith('--forms-url=')) {
      options.formsUrls.push(needValue('--forms-url', arg.slice('--forms-url='.length)));
    } else if (arg === '--revisions-url') {
      options.revisionsUrls.push(needValue('--revisions-url', argv[++i]));
    } else if (arg.startsWith('--revisions-url=')) {
      options.revisionsUrls.push(needValue('--revisions-url', arg.slice('--revisions-url='.length)));
    } else if (arg === '--upload-url') {
      options.uploadUrls.push(needValue('--upload-url', argv[++i]));
    } else if (arg.startsWith('--upload-url=')) {
      options.uploadUrls.push(needValue('--upload-url', arg.slice('--upload-url='.length)));
    } else if (arg === '--timeout') {
      options.timeout = Number(needValue('--timeout', argv[++i]));
    } else if (arg.startsWith('--timeout=')) {
      options.timeout = Number(needValue('--timeout', arg.slice('--timeout='.length)));
    } else if (arg === '--oversize-bytes') {
      options.oversizeBytes = Number(needValue('--oversize-bytes', argv[++i]));
    } else if (arg.startsWith('--oversize-bytes=')) {
      options.oversizeBytes = Number(needValue('--oversize-bytes', arg.slice('--oversize-bytes='.length)));
    } else if (arg.startsWith('-')) {
      throw new Error('unknown option: ' + arg);
    } else {
      options.bases.push(arg);
    }
  }
  if (options.help) return options;
  if (!options.bases.length) throw new Error('give at least one base URL with --base or as an argument');
  if (!Number.isFinite(options.timeout) || options.timeout < 100) throw new Error('--timeout must be a number of at least 100');
  if (!Number.isInteger(options.oversizeBytes) || options.oversizeBytes < 1024) {
    throw new Error('--oversize-bytes must be a whole number of at least 1024');
  }
  return options;
}

function parseUrl(value, flag, base) {
  let url;
  try {
    url = base ? new URL(value, base) : new URL(value);
  } catch {
    throw new Error((flag || 'URL') + ' is not a valid URL: ' + value);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error((flag || 'URL') + ' must use http or https: ' + value);
  }
  return url.href;
}

function parseCsp(value) {
  const directives = {};
  for (const part of String(value || '').split(';')) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) continue;
    const name = tokens.shift().toLowerCase();
    if (!directives[name]) directives[name] = [];
    directives[name].push(...tokens);
  }
  return directives;
}

function getSetCookies(headers) {
  if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
  const raw = headers.get('set-cookie');
  return raw ? [raw] : [];
}

async function request(url, options, timeout) {
  const response = await fetch(url, {
    redirect: 'follow',
    ...options,
    signal: AbortSignal.timeout(timeout)
  });
  const body = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body,
    url: response.url || url
  };
}

// Built-in fetch refuses TRACE before the request leaves Node. A raw built-in http/https request
// is the only way to check how the server handles it.
function traceRequest(url, timeout) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const transport = target.protocol === 'https:' ? https : http;
    const req = transport.request(target, {
      method: 'TRACE',
      headers: { 'User-Agent': 'auroradocs-security-preflight' }
    }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers }));
    });
    req.setTimeout(timeout, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

async function runPreflight(options) {
  const results = [];
  const cookies = new Map();
  const firstBase = parseUrl(options.bases[0], '--base');
  const bases = options.bases.map((value) => parseUrl(value, '--base'));
  const resolveOne = (value, flag) => parseUrl(value, flag, firstBase);
  const targets = {
    save: options.saveUrls.map((value) => resolveOne(value, '--save-url')),
    forms: options.formsUrls.map((value) => resolveOne(value, '--forms-url')),
    revisions: options.revisionsUrls.map((value) => resolveOne(value, '--revisions-url')),
    upload: options.uploadUrls.map((value) => resolveOne(value, '--upload-url'))
  };
  const add = (level, check, detail, url) => {
    const item = { level, check, detail: detail || '', url: url || '' };
    results.push(item);
    return item;
  };
  const noteCookies = (response, url) => {
    for (const raw of getSetCookies(response.headers)) {
      if (!cookies.has(raw)) cookies.set(raw, url);
    }
  };
  const call = async (url, opts = {}, checkName = '') => {
    const response = await request(url, opts, options.timeout);
    noteCookies(response, url);
    return response;
  };

  const checkHeaders = (response, url) => {
    const h = response.headers;
    const nosniff = String(h.get('x-content-type-options') || '').trim();
    add(/^nosniff$/i.test(nosniff) ? 'pass' : 'fail', 'header X-Content-Type-Options',
      nosniff ? 'value ' + nosniff : 'missing', url);

    const referrer = String(h.get('referrer-policy') || '').trim().toLowerCase();
    if (!referrer) add('fail', 'header Referrer-Policy', 'missing', url);
    else if (!SAFE_REFERRERS.has(referrer) || referrer === 'unsafe-url') {
      add('fail', 'header Referrer-Policy', 'unsafe value ' + referrer, url);
    } else if (referrer === 'no-referrer-when-downgrade') {
      add('warn', 'header Referrer-Policy', 'prefer strict-origin-when-cross-origin', url);
    } else add('pass', 'header Referrer-Policy', referrer, url);

    const permissions = String(h.get('permissions-policy') || '').trim();
    if (!permissions || permissions === '*') {
      add('fail', 'header Permissions-Policy', permissions ? 'wildcard value' : 'missing', url);
    } else add('pass', 'header Permissions-Policy', 'present', url);

    const cspHeader = String(h.get('content-security-policy') || '').trim();
    if (!cspHeader) {
      add('fail', 'header Content-Security-Policy', 'missing', url);
      return;
    }
    add('pass', 'header Content-Security-Policy', 'present', url);
    const csp = parseCsp(cspHeader);
    const object = csp['object-src'] || (csp['default-src'] && !csp['object-src'] ? csp['default-src'] : null);
    const objectNone = object && object.length === 1 && object[0].toLowerCase() === "'none'";
    add(objectNone ? 'pass' : 'fail', 'CSP object-src', objectNone
      ? "object-src 'none'"
      : object ? object.join(' ') : 'missing object-src', url);

    const baseUri = csp['base-uri'];
    const baseOkay = baseUri && baseUri.length > 0
      && baseUri.every((value) => value.toLowerCase() === "'none'" || value.toLowerCase() === "'self'");
    add(baseOkay ? 'pass' : 'fail', 'CSP base-uri', baseOkay
      ? baseUri.join(' ')
      : baseUri ? baseUri.join(' ') : 'missing base-uri', url);

    const script = csp['script-src'] || csp['default-src'];
    if (!script || !script.length) {
      add('fail', 'CSP script-src', 'missing script-src and default-src', url);
    } else {
      const lower = script.map((value) => value.toLowerCase());
      add(lower.includes("'unsafe-eval'") ? 'fail' : 'pass', 'CSP script-src unsafe-eval',
        lower.includes("'unsafe-eval'") ? "'unsafe-eval' is allowed" : 'not allowed', url);
      const data = lower.some((value) => value.startsWith('data:'));
      add(data ? 'fail' : 'pass', 'CSP script-src data:', data ? 'data: is allowed' : 'not allowed', url);
      if (lower.includes("'unsafe-inline'")) add('warn', 'CSP script-src unsafe-inline',
        "'unsafe-inline' is allowed", url);
      else add('pass', 'CSP script-src unsafe-inline', 'not allowed', url);
    }
  };

  const checkMethods = async (url, label, includePost) => {
    for (const method of ['PUT', 'DELETE']) {
      try {
        const response = await call(url, {
          method,
          headers: method === 'PUT' ? { 'Content-Type': 'text/plain' } : undefined,
          body: method === 'PUT' ? 'preflight' : undefined
        });
        add(response.status >= 400 ? 'pass' : 'fail', method + ' ' + label,
          'status ' + response.status, url);
      } catch (error) {
        add('fail', method + ' ' + label, error.message, url);
      }
    }
    try {
      const response = await call(url, { method: 'OPTIONS' });
      const allow = String(response.headers.get('allow') || '').trim();
      if (response.status >= 400) {
        add('pass', 'OPTIONS ' + label, 'status ' + response.status, url);
      } else if (response.status >= 200 && response.status < 300) {
        const badAllow = /\b(?:PUT|DELETE|TRACE)\b/i.test(allow);
        const wildcardCreds = response.headers.get('access-control-allow-origin') === '*'
          && /^true$/i.test(String(response.headers.get('access-control-allow-credentials') || ''));
        if (!allow) add('fail', 'OPTIONS ' + label, '2xx without an Allow header', url);
        else if (badAllow || wildcardCreds) add('fail', 'OPTIONS ' + label,
          'permissive handling: Allow ' + allow, url);
        else add('pass', 'OPTIONS ' + label, 'Allow ' + allow, url);
      } else {
        add('warn', 'OPTIONS ' + label, 'status ' + response.status, url);
      }
    } catch (error) {
      add('fail', 'OPTIONS ' + label, error.message, url);
    }
    try {
      const response = await traceRequest(url, options.timeout);
      add(response.status >= 400 ? 'pass' : 'fail', 'TRACE ' + label,
        'status ' + response.status, url);
    } catch (error) {
      add('warn', 'TRACE ' + label, 'request failed: ' + error.message, url);
    }
    if (includePost) {
      try {
        const response = await call(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'preflight=1'
        });
        add(response.status >= 400 ? 'pass' : 'fail', 'POST refused on static base',
          'status ' + response.status, url);
      } catch (error) {
        add('fail', 'POST refused on static base', error.message, url);
      }
    }
  };

  const checkTraversal = async (base) => {
    const origin = new URL(base).origin;
    for (const probe of TRAVERSAL_PROBES) {
      const url = origin + probe.path;
      try {
        const response = await call(url, { method: 'GET' });
        if (response.status >= 200 && response.status < 300) {
          add('fail', 'blocked ' + probe.label, 'status ' + response.status, url);
        } else if (response.status >= 500) {
          add('warn', 'blocked ' + probe.label, 'server error ' + response.status, url);
        } else {
          add('pass', 'blocked ' + probe.label, 'status ' + response.status, url);
        }
      } catch (error) {
        add('fail', 'blocked ' + probe.label, error.message, url);
      }
    }
  };

  const checkDemoGuards = async (base) => {
    for (const probe of DEMO_PROBES) {
      const url = new URL(probe.path, base).href;
      let getResult = null;
      let postResult = null;
      let warning = '';
      try {
        const get = await call(url, { method: 'GET' });
        getResult = get.status;
        if (get.status >= 200 && get.status < 300) {
          const contentType = String(get.headers.get('content-type') || '').toLowerCase();
          if (contentType.startsWith('text/plain') && /<\?php\b/i.test(get.body)) {
            warning = 'PHP source is served as text/plain';
          }
        }
      } catch (error) {
        add('fail', 'demo guard ' + probe.path, 'GET failed: ' + error.message, url);
        continue;
      }
      if (probe.post) {
        try {
          const form = new FormData();
          form.append('id', 'preflight-probe');
          form.append('content', '<p>preflight</p>');
          form.append('t', 'preflight');
          form.append('c', 'preflight');
          const post = await call(url, { method: 'POST', body: form });
          postResult = post.status;
        } catch (error) {
          add('fail', 'demo guard ' + probe.path, 'POST failed: ' + error.message, url);
          continue;
        }
      }
      const getOk = getResult !== null && getResult >= 400 && getResult < 500;
      const postOk = postResult === null || (postResult >= 400 && postResult < 500);
      const getSuccess = getResult >= 200 && getResult < 300;
      const postSuccess = postResult !== null && postResult >= 200 && postResult < 300;
      const detail = 'GET ' + getResult + (postResult === null ? '' : ', POST ' + postResult);
      if (postSuccess || (getSuccess && !warning)) {
        add('fail', 'demo guard ' + probe.path, detail, url);
      } else if (warning) {
        add('warn', 'demo guard ' + probe.path, detail + '; ' + warning, url);
      } else if (!getOk) {
        add('fail', 'demo guard ' + probe.path, detail, url);
      } else if (!postOk) {
        add('fail', 'demo guard ' + probe.path, detail, url);
      } else {
        add('pass', 'demo guard ' + probe.path, detail, url);
      }
    }
  };

  const checkEndpointCap = async (url, kind) => {
    const form = new FormData();
    if (kind === 'forms') {
      form.append('payload', 'x'.repeat(options.oversizeBytes));
    } else if (kind === 'revisions') {
      form.append('id', 'preflight-probe');
      form.append('t', 'preflight');
      form.append('c', 'preflight');
      form.append('content', 'x'.repeat(options.oversizeBytes));
    } else {
      form.append('id', 'preflight-probe');
      form.append('content', '<p>' + 'x'.repeat(options.oversizeBytes) + '</p>');
    }
    try {
      const response = await call(url, { method: 'POST', body: form });
      add(CAP_STATUSES.has(response.status) ? 'pass' : 'fail', 'body cap ' + kind,
        'status ' + response.status + ' for ' + options.oversizeBytes + ' bytes', url);
    } catch (error) {
      add('fail', 'body cap ' + kind, error.message, url);
    }
  };

  const checkUpload = async (url) => {
    try {
      const response = await call(url, { method: 'GET' });
      if (response.status >= 200 && response.status < 300) {
        const type = String(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const disposition = String(response.headers.get('content-disposition') || '').toLowerCase();
        const csp = String(response.headers.get('content-security-policy') || '').toLowerCase();
        const attachment = disposition.includes('attachment');
        const sandbox = /(?:^|;)\s*sandbox(?:\s|;|$)/.test(csp);
        const active = type === 'text/html' || type === 'application/xhtml+xml' || type === 'image/svg+xml';
        if (active && !attachment && !sandbox) {
          add('fail', 'upload response type', type + ' without attachment or sandbox', url);
        } else {
          add('pass', 'upload response type', (type || '(no content-type)')
            + (active ? ' with ' + (attachment ? 'attachment' : 'sandbox') : ''), url);
        }
      } else if (response.status >= 500) {
        add('fail', 'upload response type', 'status ' + response.status, url);
      } else {
        add('warn', 'upload response type', 'status ' + response.status, url);
      }
    } catch (error) {
      add('fail', 'upload response type', error.message, url);
    }
  };

  for (const base of bases) {
    const parsed = new URL(base);
    if (parsed.protocol !== 'https:') {
      add('warn', 'HTTPS', 'base URL uses ' + parsed.protocol + ' not https:', base);
    } else {
      add('pass', 'HTTPS', 'base URL uses https:', base);
    }
    let response;
    try {
      response = await call(base, { method: 'GET' });
    } catch (error) {
      add('fail', 'base reachable', error.message, base);
      continue;
    }
    const finalUrl = new URL(response.url);
    if (parsed.protocol === 'https:' && finalUrl.protocol !== 'https:') {
      add('fail', 'HTTPS redirect', 'redirected to ' + response.url, base);
    }
    checkHeaders(response, base);
    await checkMethods(base, 'static base', true);
    await checkTraversal(base);
    await checkDemoGuards(base);
  }

  const endpointList = [
    ...targets.save.map((url) => ({ url, kind: 'save' })),
    ...targets.forms.map((url) => ({ url, kind: 'forms' })),
    ...targets.revisions.map((url) => ({ url, kind: 'revisions' }))
  ];
  for (const endpoint of endpointList) {
    await checkEndpointCap(endpoint.url, endpoint.kind);
    await checkMethods(endpoint.url, endpoint.kind + ' endpoint', false);
  }
  for (const url of targets.upload) await checkUpload(url);

  if (!cookies.size) {
    add('pass', 'cookies', 'no Set-Cookie headers on probed responses');
  } else {
    for (const [raw, source] of cookies) {
      const parts = raw.split(';').map((part) => part.trim()).filter(Boolean);
      const name = String(parts.shift() || 'cookie').split('=')[0].trim() || 'cookie';
      const lower = parts.map((part) => part.toLowerCase());
      const httpsSource = new URL(source).protocol === 'https:';
      const httpOnly = lower.includes('httponly');
      add(httpOnly ? 'pass' : 'fail', 'cookie ' + name + ' HttpOnly',
        httpOnly ? 'present' : 'missing', source);
      const sameSitePart = parts.find((part) => /^samesite\s*=/i.test(part));
      const sameSite = sameSitePart ? sameSitePart.split('=')[1].trim().toLowerCase() : '';
      const secure = lower.includes('secure');
      if (!sameSitePart) add('fail', 'cookie ' + name + ' SameSite', 'missing', source);
      else if (!['lax', 'strict', 'none'].includes(sameSite)) {
        add('fail', 'cookie ' + name + ' SameSite', 'invalid value ' + sameSite, source);
      } else if (sameSite === 'none' && !secure) {
        add('fail', 'cookie ' + name + ' SameSite', 'SameSite=None needs Secure', source);
      } else add('pass', 'cookie ' + name + ' SameSite', sameSite, source);
      if (secure) add('pass', 'cookie ' + name + ' Secure', 'present', source);
      else add(httpsSource ? 'fail' : 'warn', 'cookie ' + name + ' Secure',
        httpsSource ? 'missing on HTTPS' : 'missing on HTTP', source);
    }
  }

  const summary = { pass: 0, fail: 0, warn: 0 };
  for (const item of results) summary[item.level]++;
  const ok = summary.fail === 0 && (!options.strict || summary.warn === 0);
  return { ok, strict: options.strict, bases, targets, summary, results };
}

async function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error('security-preflight: ' + error.message + '\n\n' + usage());
    process.exit(2);
  }
  if (options.help) {
    console.log(usage());
    return;
  }
  let report;
  try {
    report = await runPreflight(options);
  } catch (error) {
    console.error('security-preflight: ' + error.message);
    process.exit(2);
  }
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const item of report.results) {
      console.log(item.level.toUpperCase().padEnd(4) + ' ' + item.check
        + (item.detail ? '  ' + item.detail : ''));
    }
    console.log('Security preflight: ' + report.summary.pass + ' passed, '
      + report.summary.fail + ' failed, ' + report.summary.warn + ' warnings'
      + (report.strict ? ' (strict)' : ''));
  }
  process.exit(report.ok ? 0 : 1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) await main();
