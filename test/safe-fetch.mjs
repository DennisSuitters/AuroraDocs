// Server-side fetch protection for Node and PHP: allowlist, address rules, redirect checks,
// streaming cap, MIME, header stripping and timeout.
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  SafeFetchError, fetchSafe, hostAllowed, isPrivateIp, mimeAllowed, validateUrl
} from '../server/safe-fetch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PHP_FILE = path.join(ROOT, 'server/safe-fetch.php');
let ok = 0;
let total = 0;
const check = (name, pass, detail) => {
  total++;
  if (pass) ok++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? '  ' + String(detail).slice(0, 500) : ''));
};

async function expectCode(fn, code, label) {
  try {
    await fn();
    check(label, false, 'no error was thrown');
  } catch (err) {
    const got = err && err.code;
    check(label, err instanceof SafeFetchError && got === code, got + ': ' + (err && err.message));
  }
}

const privateAddresses = [
  '0.0.0.0', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.169.254',
  '172.16.0.1', '172.31.255.255', '192.0.0.192', '192.0.2.1', '192.168.1.1',
  '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '240.0.0.1',
  '255.255.255.255', '::', '::1', '::ffff:127.0.0.1', '::ffff:169.254.169.254',
  '::ffff:10.0.0.1', '::ffff:8.8.8.8', 'fc00::1', 'fd00:ec2::254', 'fe80::1',
  'fec0::1', 'ff02::1', '2001:db8::1', '2001::1', '64:ff9b::7f00:1',
  '64:ff9b:1::1', '100::1', '2002:7f00:1::1', 'not-an-ip', '127.0.0.1%lo'
];
const publicAddresses = [
  '8.8.8.8', '1.1.1.1', '93.184.216.34', '172.32.0.1', '100.128.0.1',
  '2606:4700:4700::1111', '2001:4860:4860::8888', '64:ff9b::808:808',
  '2002:808:808::1'
];
for (const address of privateAddresses) {
  check('Node blocks ' + address, isPrivateIp(address) === true, 'accepted');
}
for (const address of publicAddresses) {
  check('Node accepts public address ' + address, isPrivateIp(address) === false, 'blocked');
}

check('host allowlist matches exact host', hostAllowed('example.com', ['example.com']));
check('host allowlist ignores case and a trailing dot', hostAllowed('EXAMPLE.com.', ['example.com']));
check('host allowlist wildcard matches a subdomain', hostAllowed('cdn.example.com', ['*.example.com']));
check('host allowlist wildcard does not match the apex', !hostAllowed('example.com', ['*.example.com']));
check('host allowlist rejects a lookalike suffix', !hostAllowed('evil-example.com', ['*.example.com']));
check('host allowlist rejects an empty list', !hostAllowed('example.com', []));
check('MIME exact type with parameters matches', mimeAllowed('text/plain; charset=utf-8', ['text/plain']));
check('MIME wildcard matches a subtype', mimeAllowed('image/png', ['image/*']));
check('MIME rejects an unlisted type', !mimeAllowed('text/html', ['text/plain']));
check('MIME rejects a missing type', !mimeAllowed('', ['text/plain']));

function directCode(fn) {
  try {
    fn();
    return 'OK';
  } catch (err) {
    return err && err.code;
  }
}
check('URL validation rejects a bad scheme', directCode(() => validateUrl('ftp://example.com/a', { allowedHosts: ['example.com'] })) === 'BAD_SCHEME');
check('URL validation rejects credentials', directCode(() => validateUrl('http://user:pass@example.com/a', { allowedHosts: ['example.com'] })) === 'CREDENTIALS');
check('URL validation rejects empty credentials', directCode(() => validateUrl('http://@example.com/a', { allowedHosts: ['example.com'] })) === 'CREDENTIALS');
check('URL validation rejects an unlisted host', directCode(() => validateUrl('https://evil.test/a', { allowedHosts: ['example.com'] })) === 'HOST_NOT_ALLOWED');
check('URL validation rejects a backslash', directCode(() => validateUrl('http://example.com\\@evil.test/', { allowedHosts: ['example.com'] })) === 'INVALID_URL');
check('URL validation accepts an allowed https URL', validateUrl('https://example.com/a?b=1', { allowedHosts: ['example.com'] }).hostname === 'example.com');

const requests = [];
let slowTimer = null;
const server = http.createServer((req, res) => {
  const port = server.address().port;
  requests.push({ url: req.url, headers: req.headers });
  res.on('error', () => {});
  const route = req.url.split('?')[0];
  if (route === '/ok') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('hello');
  } else if (route === '/json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"a":1}');
  } else if (route === '/big') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.write('123456');
    res.write('789012');
    res.end();
  } else if (route === '/big-length') {
    res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '100' });
    res.end('x'.repeat(100));
  } else if (route === '/redirect') {
    res.writeHead(302, { location: 'http://safe.test:' + port + '/ok' });
    res.end();
  } else if (route === '/redirect-evil') {
    res.writeHead(302, { location: 'http://evil.test:' + port + '/ok' });
    res.end();
  } else if (route === '/redirect-bad-scheme') {
    res.writeHead(302, { location: 'file:///etc/passwd' });
    res.end();
  } else if (route === '/redirect-credentials') {
    res.writeHead(302, { location: 'http://user:pass@safe.test:' + port + '/ok' });
    res.end();
  } else if (route === '/redirect-private') {
    res.writeHead(302, { location: 'http://private.test:' + port + '/ok' });
    res.end();
  } else if (route === '/loop') {
    res.writeHead(302, { location: '/loop' });
    res.end();
  } else if (route === '/slow') {
    slowTimer = setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200, { 'content-type': 'text/plain' });
        res.end('late');
      }
    }, 600);
  } else {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('missing');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = 'http://safe.test:' + port;

const localOptions = (extra = {}) => ({
  allowedHosts: ['safe.test', 'private.test'],
  allowedMimeTypes: ['text/plain'],
  lookup: async (host) => (host === 'private.test' ? ['10.0.0.1'] : ['127.0.0.1']),
  addressCheck: (ip) => ip === '127.0.0.1',
  maxBytes: 10,
  timeoutMs: 300,
  ...extra
});

try {
  const result = await fetchSafe(base + '/ok', localOptions({
    headers: { Cookie: 'session=1', Authorization: 'Bearer secret', 'X-Test': 'yes' }
  }));
  check('Node fetch returns status, type, body and size',
    result.status === 200 && result.body.toString() === 'hello' && result.bytes === 5
      && result.contentType === 'text/plain; charset=utf-8' && result.url === base + '/ok',
    JSON.stringify({ status: result.status, type: result.contentType, bytes: result.bytes }));
  const seen = requests.find((item) => item.url === '/ok');
  check('Node fetch strips Cookie and Authorization and keeps other headers',
    seen && seen.headers.cookie === undefined && seen.headers.authorization === undefined
      && seen.headers['x-test'] === 'yes', seen && JSON.stringify(seen.headers));

  await expectCode(() => fetchSafe('http://127.0.0.1:' + port + '/ok', {
    allowedHosts: ['127.0.0.1'], allowedMimeTypes: ['text/plain']
  }), 'PRIVATE_ADDRESS', 'Node refuses a loopback IP literal');
  await expectCode(() => fetchSafe('http://localhost:' + port + '/ok', {
    allowedHosts: ['localhost'], allowedMimeTypes: ['text/plain']
  }), 'PRIVATE_ADDRESS', 'Node refuses localhost after lookup');
  await expectCode(() => fetchSafe(base + '/ok', {
    allowedHosts: ['safe.test'], allowedMimeTypes: ['text/plain'],
    lookup: async () => ['93.184.216.34', '10.0.0.1']
  }), 'PRIVATE_ADDRESS', 'Node refuses when any DNS answer is private');
  await expectCode(() => fetchSafe(base + '/ok', {
    allowedHosts: ['safe.test'], allowedMimeTypes: ['text/plain'], lookup: async () => []
  }), 'DNS_FAILED', 'Node reports an empty lookup');
  await expectCode(() => fetchSafe('http://evil.test:' + port + '/ok', localOptions()),
    'HOST_NOT_ALLOWED', 'Node refuses a host outside the allowlist');
  await expectCode(() => fetchSafe('ftp://safe.test:' + port + '/ok', localOptions()),
    'BAD_SCHEME', 'Node refuses a non-http scheme');
  await expectCode(() => fetchSafe('http://user:pass@safe.test:' + port + '/ok', localOptions()),
    'CREDENTIALS', 'Node refuses URL credentials');
  await expectCode(() => fetchSafe(base + '/json', localOptions()),
    'BAD_CONTENT_TYPE', 'Node refuses an unlisted MIME type');
  const json = await fetchSafe(base + '/json', localOptions({ allowedMimeTypes: ['application/json'] }));
  check('Node accepts a listed MIME type', json.body.toString() === '{"a":1}');
  await expectCode(() => fetchSafe(base + '/big', localOptions()),
    'TOO_LARGE', 'Node stops a chunked body at the byte cap');
  await expectCode(() => fetchSafe(base + '/big-length', localOptions()),
    'TOO_LARGE', 'Node refuses declared Content-Length over the cap');
  await expectCode(() => fetchSafe(base + '/notfound', localOptions()),
    'HTTP_ERROR', 'Node rejects a non-2xx response');
  await expectCode(() => fetchSafe(base + '/ok', localOptions({ method: 'POST' })),
    'BAD_METHOD', 'Node allows only GET and HEAD');
  await expectCode(() => fetchSafe(base + '/slow', localOptions({ timeoutMs: 60 })),
    'TIMEOUT', 'Node enforces the timeout');

  const redirected = await fetchSafe(base + '/redirect', localOptions());
  check('Node revalidates and follows an allowed redirect',
    redirected.body.toString() === 'hello' && redirected.url === base + '/ok', redirected.url);
  await expectCode(() => fetchSafe(base + '/redirect-evil', localOptions()),
    'HOST_NOT_ALLOWED', 'Node refuses a redirect to an unlisted host');
  await expectCode(() => fetchSafe(base + '/redirect-bad-scheme', localOptions()),
    'BAD_SCHEME', 'Node refuses a redirect to a bad scheme');
  await expectCode(() => fetchSafe(base + '/redirect-credentials', localOptions()),
    'CREDENTIALS', 'Node refuses a redirect with credentials');
  await expectCode(() => fetchSafe(base + '/redirect-private', localOptions()),
    'PRIVATE_ADDRESS', 'Node refuses a redirect to a private answer');
  await expectCode(() => fetchSafe(base + '/loop', localOptions({ maxRedirects: 2 })),
    'REDIRECT_LIMIT', 'Node caps redirects');

  // PHP predicates and URL checks need no network.
  const phpPredicateScript = `<?php
ini_set('display_errors', '0');
require getenv('SAFE_FETCH_PHP');
$out = ['private' => [], 'hosts' => [], 'urls' => [], 'mimes' => []];
$ips = ${JSON.stringify(privateAddresses.concat(publicAddresses))};
foreach ($ips as $ip) { $out['private'][$ip] = aurora_safe_fetch_is_private_ip($ip); }
foreach ([
  ['example.com', ['example.com']], ['EXAMPLE.com.', ['example.com']],
  ['cdn.example.com', ['*.example.com']], ['example.com', ['*.example.com']],
  ['evil-example.com', ['*.example.com']], ['example.com', []]
] as $i => $case) { $out['hosts'][(string)$i] = aurora_safe_fetch_host_allowed($case[0], $case[1]); }
foreach ([
  ['ftp://example.com/a', ['example.com']],
  ['http://user:pass@example.com/a', ['example.com']],
  ['https://evil.test/a', ['example.com']],
  ['http://example.com\\\\@evil.test/', ['example.com']],
  ['https://example.com/a', ['example.com']]
] as $i => $case) {
  try {
    aurora_safe_fetch_validate_url($case[0], ['allowedHosts' => $case[1]]);
    $out['urls'][(string)$i] = 'OK';
  } catch (AuroraSafeFetchException $err) {
    $out['urls'][(string)$i] = $err->errorCode;
  }
}
$out['mimes'][] = aurora_safe_fetch_mime_allowed('text/plain; charset=utf-8', ['text/plain']);
$out['mimes'][] = aurora_safe_fetch_mime_allowed('image/png', ['image/*']);
$out['mimes'][] = aurora_safe_fetch_mime_allowed('text/html', ['text/plain']);
$out['mimes'][] = aurora_safe_fetch_mime_allowed('', ['text/plain']);
echo json_encode($out);
`;
  const phpPredicates = spawnSync('php', [], {
    input: phpPredicateScript, encoding: 'utf8',
    env: { ...process.env, SAFE_FETCH_PHP: PHP_FILE }
  });
  check('PHP predicate script runs', phpPredicates.status === 0, phpPredicates.stderr || phpPredicates.stdout);
  let parsed = null;
  try { parsed = JSON.parse(phpPredicates.stdout || 'null'); } catch (err) { parsed = null; }
  check('PHP predicate script returns JSON', parsed && typeof parsed === 'object', phpPredicates.stdout);
  if (parsed) {
    for (const address of privateAddresses) {
      check('PHP blocks ' + address, parsed.private[address] === true, String(parsed.private[address]));
    }
    for (const address of publicAddresses) {
      check('PHP accepts public address ' + address, parsed.private[address] === false, String(parsed.private[address]));
    }
    const expectedHosts = [true, true, true, false, false, false];
    expectedHosts.forEach((want, index) => {
      check('PHP host allowlist check ' + index, parsed.hosts[String(index)] === want, String(parsed.hosts[String(index)]));
    });
    const expectedUrls = ['BAD_SCHEME', 'CREDENTIALS', 'HOST_NOT_ALLOWED', 'INVALID_URL', 'OK'];
    expectedUrls.forEach((want, index) => {
      check('PHP URL validation check ' + index, parsed.urls[String(index)] === want, String(parsed.urls[String(index)]));
    });
    check('PHP MIME checks match Node',
      parsed.mimes[0] === true && parsed.mimes[1] === true
        && parsed.mimes[2] === false && parsed.mimes[3] === false, JSON.stringify(parsed.mimes));
  }

  // PHP fetch against the local server, with the resolver and address check injected for tests.
  const phpFetchScript = `<?php
ini_set('display_errors', '0');
require getenv('SAFE_FETCH_PHP');
$base = getenv('SAFE_FETCH_BASE');
$opts = [
  'allowedHosts' => ['safe.test', 'private.test'],
  'allowedMimeTypes' => ['text/plain'],
  'maxBytes' => 10,
  'timeoutMs' => 300,
  'maxRedirects' => 2,
  'resolver' => function ($host) { return $host === 'private.test' ? ['10.0.0.1'] : ['127.0.0.1']; },
  'addressCheck' => function ($ip) { return $ip === '127.0.0.1'; },
  'headers' => ['Cookie' => 'session=1', 'Authorization' => 'Bearer secret', 'X-Test' => 'yes']
];
$out = [];
$expect = function (callable $fn) {
  try { $fn(); return 'OK'; }
  catch (AuroraSafeFetchException $err) { return $err->errorCode; }
};
$okResult = aurora_safe_fetch($base . '/ok', $opts);
$out['ok'] = [
  'status' => $okResult['status'], 'body' => $okResult['body'], 'bytes' => $okResult['bytes'],
  'url' => $okResult['url'], 'contentType' => $okResult['contentType']
];
$out['json'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/json', $opts); });
$out['big'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/big', $opts); });
$out['bigLength'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/big-length', $opts); });
$out['notFound'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/notfound', $opts); });
$out['badMethod'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/ok', ['method' => 'POST'] + $opts); });
$out['badContent'] = $expect(function () use ($base, $opts) {
  return aurora_safe_fetch($base . '/json', $opts);
});
$out['redirect'] = aurora_safe_fetch($base . '/redirect', $opts)['body'];
$out['redirectEvil'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/redirect-evil', $opts); });
$out['redirectScheme'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/redirect-bad-scheme', $opts); });
$out['redirectCredentials'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/redirect-credentials', $opts); });
$out['redirectPrivate'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/redirect-private', $opts); });
$out['loop'] = $expect(function () use ($base, $opts) { return aurora_safe_fetch($base . '/loop', $opts); });
$out['slow'] = $expect(function () use ($base, $opts) {
  $custom = $opts; $custom['timeoutMs'] = 80;
  return aurora_safe_fetch($base . '/slow', $custom);
});
$out['privateLiteral'] = $expect(function () use ($opts) {
  return aurora_safe_fetch('http://127.0.0.1:1/', ['allowedHosts' => ['127.0.0.1'], 'allowedMimeTypes' => ['text/plain']]);
});
try {
  aurora_safe_fetch($base . '/notfound', $opts);
} catch (AuroraSafeFetchException $err) {
  $out['notFoundStatus'] = $err->httpStatus;
}
echo json_encode($out);
`;
  const runPhp = (script) => new Promise((resolve, reject) => {
    const child = spawn('php', [], {
      env: { ...process.env, SAFE_FETCH_PHP: PHP_FILE, SAFE_FETCH_BASE: base }
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(script);
  });
  const phpResult = await runPhp(phpFetchScript);
  check('PHP fetch script runs', phpResult.code === 0, phpResult.stderr || phpResult.stdout);
  let fetched = null;
  try { fetched = JSON.parse(phpResult.stdout || 'null'); } catch (err) { fetched = null; }
  check('PHP fetch script returns JSON', fetched && typeof fetched === 'object', phpResult.stdout);
  if (fetched) {
    check('PHP fetch returns status, body and size',
      fetched.ok && fetched.ok.status === 200 && fetched.ok.body === 'hello'
        && fetched.ok.bytes === 5 && fetched.ok.url === base + '/ok',
      JSON.stringify(fetched.ok));
    const phpSeen = requests.filter((item) => item.url === '/ok').pop();
    check('PHP fetch strips Cookie and Authorization and keeps other headers',
      phpSeen && phpSeen.headers.cookie === undefined && phpSeen.headers.authorization === undefined
        && phpSeen.headers['x-test'] === 'yes', phpSeen && JSON.stringify(phpSeen.headers));
    check('PHP refuses an unlisted MIME type', fetched.badContent === 'BAD_CONTENT_TYPE', fetched.badContent);
    check('PHP stops a chunked body at the byte cap', fetched.big === 'TOO_LARGE', fetched.big);
    check('PHP refuses declared Content-Length over the cap', fetched.bigLength === 'TOO_LARGE', fetched.bigLength);
    check('PHP rejects a non-2xx response', fetched.notFound === 'HTTP_ERROR' && fetched.notFoundStatus === 404,
      fetched.notFound + '/' + fetched.notFoundStatus);
    check('PHP allows only GET and HEAD', fetched.badMethod === 'BAD_METHOD', fetched.badMethod);
    check('PHP revalidates and follows an allowed redirect', fetched.redirect === 'hello', fetched.redirect);
    check('PHP refuses a redirect to an unlisted host', fetched.redirectEvil === 'HOST_NOT_ALLOWED', fetched.redirectEvil);
    check('PHP refuses a redirect to a bad scheme', fetched.redirectScheme === 'BAD_SCHEME', fetched.redirectScheme);
    check('PHP refuses a redirect with credentials', fetched.redirectCredentials === 'CREDENTIALS', fetched.redirectCredentials);
    check('PHP refuses a redirect to a private answer', fetched.redirectPrivate === 'PRIVATE_ADDRESS', fetched.redirectPrivate);
    check('PHP caps redirects', fetched.loop === 'REDIRECT_LIMIT', fetched.loop);
    check('PHP enforces the timeout', fetched.slow === 'TIMEOUT', fetched.slow);
    check('PHP refuses a loopback IP literal', fetched.privateLiteral === 'PRIVATE_ADDRESS', fetched.privateLiteral);
  }
} finally {
  if (slowTimer) clearTimeout(slowTimer);
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

console.log(`${ok}/${total} safe-fetch checks pass`);
process.exit(ok === total ? 0 : 1);
