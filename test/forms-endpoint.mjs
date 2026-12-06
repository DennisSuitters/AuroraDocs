// The form-submission example enforces the checks the authoring-time trust guard cannot:
// opt-in, same-origin, CSRF, body/field limits, required fields, a schema, idempotency,
// a honeypot and a per-IP rate limit.
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0, total = 0;
const check = (name, pass, detail) => {
  total++; if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? '  ' + detail : ''));
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

async function waitFor(url) {
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); return; } catch (err) { await sleep(100); }
  }
  throw new Error('the forms endpoint did not start');
}

const disabledPort = await freePort();
const disabled = spawn(process.execPath, [path.join(ROOT, 'examples/forms-endpoint/server.mjs')], {
  cwd: ROOT,
  stdio: 'ignore',
  env: { ...process.env, PORT: String(disabledPort), AURORA_FORMS_ENABLED: '' }
});
try {
  await waitFor('http://127.0.0.1:' + disabledPort + '/');
  const response = await fetch('http://127.0.0.1:' + disabledPort + '/', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: 'name=Ada&email=ada%40example.com'
  });
  check('the forms endpoint refuses to run without AURORA_FORMS_ENABLED=1',
    response.status === 403, String(response.status));
} finally {
  try { disabled.kill(); } catch (err) { /* already gone */ }
}

const port = await freePort();
const origin = 'http://127.0.0.1:' + port;
const csrf = 'forms-secret';
const server = spawn(process.execPath, [path.join(ROOT, 'examples/forms-endpoint/server.mjs')], {
  cwd: ROOT,
  stdio: 'ignore',
  env: {
    ...process.env, PORT: String(port), ALLOWED_ORIGIN: origin, REQUIRED_FIELDS: 'name,email',
    AURORA_FORMS_ENABLED: '1', AURORA_FORMS_CSRF: csrf, RATE_LIMIT: '50'
  }
});

try {
  await waitFor(origin + '/');
  const url = origin + '/';
  const urlencoded = (body, headers) => fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded', origin,
      'x-aurora-csrf': csrf, ...(headers || {})
    },
    body
  });
  const multipart = (fields, headers) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.append(key, value);
    return fetch(url, {
      method: 'POST',
      headers: { origin, 'x-aurora-csrf': csrf, ...(headers || {}) },
      body
    });
  };

  const valid = await urlencoded('name=Ada&email=ada%40example.com&message=Hello');
  check('urlencoded submission is accepted', valid.status === 200 && (await valid.json()).ok === true,
    String(valid.status));

  const parts = await multipart({ name: 'Grace', email: 'grace@example.com', message: 'Hi' });
  check('multipart submission is accepted', parts.status === 200 && (await parts.json()).ok === true,
    String(parts.status));

  const missing = await urlencoded('name=Ada');
  const missingBody = await missing.json();
  check('a missing required field is refused', missing.status === 400
    && Array.isArray(missingBody.fields) && missingBody.fields.includes('email'),
    missing.status + ' ' + JSON.stringify(missingBody));

  const foreign = await urlencoded('name=Ada&email=ada%40example.com',
    { origin: 'https://elsewhere.example' });
  check('a foreign Origin is refused', foreign.status === 403, String(foreign.status));

  const noCsrf = await urlencoded('name=Ada&email=ada%40example.com', { 'x-aurora-csrf': '' });
  check('a missing CSRF token is refused', noCsrf.status === 403, String(noCsrf.status));

  const honeypot = await urlencoded('_gotcha=bot', { origin });
  check('a filled honeypot is accepted silently', honeypot.status === 200, String(honeypot.status));

  const shortName = await urlencoded('name=A&email=ada%40example.com');
  const shortBody = await shortName.json();
  check('a schema length violation is refused', shortName.status === 400
    && shortBody.fields.includes('name'), JSON.stringify(shortBody));

  const badPattern = await urlencoded('name=Ada&email=ada%40example.com&code=12');
  const badPatternBody = await badPattern.json();
  check('a schema pattern violation is refused', badPattern.status === 400
    && badPatternBody.fields.includes('code'), JSON.stringify(badPatternBody));

  const unknown = await urlencoded('name=Ada&email=ada%40example.com&extra=value');
  const unknownBody = await unknown.json();
  check('an unknown submitted field is refused', unknown.status === 400
    && unknownBody.fields.includes('extra'), JSON.stringify(unknownBody));

  const hiddenRequired = await urlencoded('name=Ada&email=ada%40example.com&topic=general');
  check('a conditionally hidden required field is skipped', hiddenRequired.status === 200,
    String(hiddenRequired.status));

  const shownRequired = await urlencoded('name=Ada&email=ada%40example.com&topic=other');
  const shownBody = await shownRequired.json();
  check('a conditionally visible required field is enforced', shownRequired.status === 400
    && shownBody.fields.includes('other'), JSON.stringify(shownBody));

  const shownFilled = await urlencoded('name=Ada&email=ada%40example.com&topic=other&other=Reason');
  check('a visible conditional field with a value is accepted', shownFilled.status === 200,
    String(shownFilled.status));

  const firstKey = await urlencoded('name=Ada&email=ada%40example.com&_idempotency=key-1');
  const firstKeyBody = await firstKey.json();
  const secondKey = await urlencoded('name=Ada&email=ada%40example.com&_idempotency=key-1');
  const secondKeyBody = await secondKey.json();
  check('a repeated idempotency key is acknowledged without processing twice',
    firstKey.status === 200 && firstKeyBody.duplicate !== true
      && secondKey.status === 200 && secondKeyBody.duplicate === true,
    JSON.stringify({ first: firstKeyBody, second: secondKeyBody }));

  let limited = null;
  for (let i = 0; i < 60 && !limited; i++) {
    const response = await urlencoded('name=Ada&email=ada%40example.com');
    if (response.status === 429) limited = response;
  }
  check('the per-IP rate limit answers 429', !!limited, limited ? String(limited.status) : 'never limited');
} finally {
  try { server.kill(); } catch (err) { /* already gone */ }
  await Promise.race([
    new Promise((resolve) => server.once('exit', resolve)),
    sleep(1000)
  ]);
}

console.log(ok + '/' + total + ' forms endpoint checks pass');
process.exit(ok === total ? 0 : 1);
