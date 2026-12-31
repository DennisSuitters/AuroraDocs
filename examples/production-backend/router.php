<?php
/**
 * Production-shaped PHP example for AuroraDocs saves, revisions, form submissions and uploads.
 *
 * Run from the project root:
 *   AURORA_BACKEND_DIR=/var/lib/aurora-backend php -S 127.0.0.1:8111 examples/production-backend/router.php
 *
 * It has file-backed session login with fixture accounts, ownership and role checks, per-session
 * CSRF tokens, Origin and Sec-Fetch-Site checks, per-IP rate limits, private storage outside the
 * project web root, size caps and the shared security headers. Replace the fixture accounts and
 * file store with your identity provider and database before real use.
 */
declare(strict_types=1);
ini_set('display_errors', '0');
require_once __DIR__ . '/../../sanitizer/sanitize.php';

const PB_COOKIE_NAME = 'aurora_session';
const PB_SESSION_TTL = 43200; // seconds
const PB_ID_PATTERN = '/^[A-Za-z0-9_-]{1,64}$/';
const PB_RID_PATTERN = '/^[a-f0-9]{16}$/';
const PB_UPLOAD_NAME_PATTERN = '/^[a-f0-9]{32}\.(png|jpg|gif|webp|svg)$/';
const PB_MARKUP_PROFILES = ['html', 'plain', 'email'];
const PB_ACCOUNTS = [
    'alice' => ['password' => 'alice-pass', 'role' => 'editor'],
    'bob' => ['password' => 'bob-pass', 'role' => 'editor'],
    'admin' => ['password' => 'admin-pass', 'role' => 'admin'],
    'viewer' => ['password' => 'viewer-pass', 'role' => 'viewer'],
];
const PB_UPLOAD_TYPES = [
    'image/png' => ['ext' => 'png', 'type' => 'image/png'],
    'image/jpeg' => ['ext' => 'jpg', 'type' => 'image/jpeg'],
    'image/gif' => ['ext' => 'gif', 'type' => 'image/gif'],
    'image/webp' => ['ext' => 'webp', 'type' => 'image/webp'],
    'image/svg+xml' => ['ext' => 'svg', 'type' => 'image/svg+xml'],
];
const PB_MIME_BY_EXT = [
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'gif' => 'image/gif',
    'webp' => 'image/webp',
    'svg' => 'image/svg+xml',
];

function pb_int_env(string $name, int $fallback): int
{
    $raw = getenv($name);
    if (!is_string($raw) || trim($raw) === '' || !ctype_digit(trim($raw))) {
        return $fallback;
    }
    $value = (int)trim($raw);
    return $value > 0 ? $value : $fallback;
}

function pb_loopback_host(string $host): bool
{
    $value = strtolower(trim($host));
    return $value === 'localhost' || $value === '::1' || $value === '[::1]'
        || preg_match('/^127\.\d+\.\d+\.\d+$/', $value) === 1;
}

if (PHP_SAPI === 'cli-server') {
    $host = (string)($_SERVER['HTTP_HOST'] ?? '127.0.0.1');
    $hostOnly = preg_replace('/:\d+$/', '', $host) ?? $host;
    if (!pb_loopback_host($hostOnly) && getenv('AURORA_ALLOW_REMOTE') !== '1') {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Non-loopback host refused unless AURORA_ALLOW_REMOTE=1 is set']);
        exit;
    }
}

function pb_normalize_path(string $path): string
{
    $path = str_replace('\\', '/', $path);
    $prefix = '';
    if (preg_match('#^([A-Za-z]:)/#', $path, $m)) {
        $prefix = strtoupper($m[1]) . ':/';
        $path = substr($path, 3);
    } elseif (strpos($path, '/') === 0) {
        $prefix = '/';
        $path = ltrim($path, '/');
    }
    $parts = [];
    foreach (explode('/', $path) as $part) {
        if ($part === '' || $part === '.') {
            continue;
        }
        if ($part === '..') {
            array_pop($parts);
            continue;
        }
        $parts[] = $part;
    }
    $out = $prefix . implode('/', $parts);
    return $out === '' ? ($prefix === '' ? '.' : $prefix) : rtrim($out, '/');
}

function pb_outside_project(string $dir): bool
{
    $rootReal = realpath(dirname(__DIR__, 2));
    $root = pb_normalize_path($rootReal !== false ? $rootReal : dirname(__DIR__, 2));
    if ($root === '/') {
        return false;
    }
    $target = pb_normalize_path($dir);
    return $target !== $root && strpos($target . '/', $root . '/') !== 0;
}

function pb_storage_root(): string
{
    static $root = null;
    if ($root !== null) {
        return $root;
    }
    $configured = trim((string)getenv('AURORA_BACKEND_DIR'));
    if ($configured !== '') {
        if ($configured[0] !== '/' && !preg_match('#^[A-Za-z]:[\\\\/]#', $configured)) {
            throw new RuntimeException('AURORA_BACKEND_DIR must be an absolute path');
        }
        $resolved = is_dir($configured) ? realpath($configured) : false;
        if ($resolved === false) {
            $parent = realpath(dirname($configured));
            $resolved = $parent !== false ? $parent . '/' . basename($configured) : $configured;
        }
        $dir = pb_normalize_path($resolved);
        if (!pb_outside_project($dir)) {
            throw new RuntimeException('AURORA_BACKEND_DIR must be outside the project web root');
        }
        $root = $dir;
    } else {
        $dir = pb_normalize_path(sys_get_temp_dir() . '/aurora-production-backend-' . substr(hash('sha256', __DIR__), 0, 12));
        if (!pb_outside_project($dir)) {
            throw new RuntimeException('The default storage directory must be outside the project web root');
        }
        $root = $dir;
    }
    pb_ensure_dir($root);
    return $root;
}

function pb_ensure_dir(string $dir): void
{
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Could not create storage directory');
    }
    @chmod($dir, 0700);
}

function pb_dir(string $name): string
{
    $dir = pb_storage_root() . '/' . $name;
    pb_ensure_dir($dir);
    return $dir;
}

function pb_private_write(string $file, string $data): void
{
    pb_ensure_dir(dirname($file));
    $tmp = tempnam(dirname($file), '.tmp-');
    if ($tmp === false) {
        throw new RuntimeException('Could not create a temporary file');
    }
    @chmod($tmp, 0600);
    if (file_put_contents($tmp, $data, LOCK_EX) === false) {
        @unlink($tmp);
        throw new RuntimeException('Could not write the file');
    }
    if (!rename($tmp, $file)) {
        @unlink($tmp);
        throw new RuntimeException('Could not move the file into place');
    }
    @chmod($file, 0600);
}

function pb_private_read(string $file): ?string
{
    if (!is_file($file)) {
        return null;
    }
    $data = file_get_contents($file);
    return $data === false ? null : $data;
}

function pb_checksum(string $html): string
{
    return 'sha256:' . hash('sha256', $html);
}

function pb_timing_equal(string $left, string $right): bool
{
    return $left !== '' && $right !== '' && hash_equals($left, $right);
}

function pb_extra_headers(): array
{
    return [
        'Referrer-Policy: strict-origin-when-cross-origin',
        'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'X-Content-Type-Options: nosniff',
    ];
}

function pb_json(array $payload, int $status = 200, array $extra = []): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header("Content-Security-Policy: default-src 'none'");
    foreach (pb_extra_headers() as $line) {
        header($line);
    }
    foreach ($extra as $line) {
        header($line, false);
    }
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}

function pb_ok(array $data = [], array $extra = []): void
{
    pb_json(['ok' => true] + $data, 200, $extra);
    exit;
}

function pb_fail(int $status, string $message, array $extra = []): void
{
    pb_json(['ok' => false, 'error' => $message], $status, $extra);
    exit;
}

function pb_cookie_header(string $sid, bool $clear): string
{
    $value = PB_COOKIE_NAME . '=' . ($clear ? '' : $sid) . '; Path=/; HttpOnly; SameSite=Lax';
    $value .= $clear ? '; Max-Age=0' : '; Max-Age=' . PB_SESSION_TTL;
    $secure = getenv('AURORA_COOKIE_SECURE') === '1'
        || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
    if ($secure) {
        $value .= '; Secure';
    }
    return 'Set-Cookie: ' . $value;
}

function pb_request_proto(): string
{
    $forwarded = strtolower(trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    if ($forwarded === 'https' || $forwarded === 'http') {
        return $forwarded;
    }
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
}

function pb_expected_origin(): string
{
    $configured = rtrim(trim((string)getenv('ALLOWED_ORIGIN')), '/');
    if ($configured !== '') {
        return $configured;
    }
    $host = (string)($_SERVER['HTTP_HOST'] ?? ('127.0.0.1:' . ($_SERVER['SERVER_PORT'] ?? '80')));
    return pb_request_proto() . '://' . $host;
}

function pb_origin_ok(): bool
{
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '') {
        return rtrim($origin, '/') === pb_expected_origin();
    }
    return strtolower((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '')) !== 'cross-site';
}

function pb_rate_allowed(string $bucket, int $limit): bool
{
    $windowMs = pb_int_env('AURORA_RATE_WINDOW_MS', 60000);
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $file = pb_dir('rate') . '/' . hash('sha256', $bucket . ':' . $ip) . '.json';
    $fh = fopen($file, 'c+');
    if ($fh === false) {
        return true;
    }
    try {
        if (!flock($fh, LOCK_EX)) {
            return true;
        }
        rewind($fh);
        $raw = stream_get_contents($fh);
        $times = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
        if (!is_array($times)) {
            $times = [];
        }
        $now = microtime(true) * 1000;
        $recent = [];
        foreach ($times as $at) {
            if (is_numeric($at) && ($now - (float)$at) < $windowMs) {
                $recent[] = (float)$at;
            }
        }
        if (count($recent) >= $limit) {
            return false;
        }
        $recent[] = $now;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($recent));
        fflush($fh);
        @chmod($file, 0600);
        return true;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function pb_enforce_rate(string $bucket, int $limit): void
{
    if (!pb_rate_allowed($bucket, $limit)) {
        $retry = max(1, (int)ceil(pb_int_env('AURORA_RATE_WINDOW_MS', 60000) / 1000));
        pb_fail(429, 'Too many requests; try again shortly', ['Retry-After: ' . $retry]);
    }
}

function pb_read_raw(int $maxBytes): string
{
    $declared = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($declared > $maxBytes) {
        pb_fail(413, 'Request body is too large');
    }
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false) {
        $raw = '';
    }
    if (strlen($raw) > $maxBytes) {
        pb_fail(413, 'Request body is too large');
    }
    return $raw;
}

/** @return array<string, mixed> */
function pb_read_form(int $maxBytes): array
{
    $declared = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($declared > $maxBytes) {
        pb_fail(413, 'Request body is too large');
    }
    $type = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
    if ($type === 'multipart/form-data') {
        return is_array($_POST) ? $_POST : [];
    }
    $raw = file_get_contents('php://input', false, null, 0, $maxBytes + 1);
    if ($raw === false) {
        $raw = '';
    }
    if (strlen($raw) > $maxBytes) {
        pb_fail(413, 'Request body is too large');
    }
    if ($type === 'application/json') {
        $trimmed = ltrim($raw);
        if ($trimmed !== '' && $trimmed[0] === '[') {
            pb_fail(400, 'Expected a JSON object');
        }
        $data = json_decode($raw === '' ? '{}' : $raw, true);
        if (!is_array($data)) {
            pb_fail(400, 'Invalid JSON');
        }
        return $data;
    }
    if ($type === 'application/x-www-form-urlencoded') {
        $data = [];
        parse_str($raw, $data);
        return is_array($data) ? $data : [];
    }
    if ($raw === '') {
        return [];
    }
    pb_fail(400, 'Unsupported content type');
    return [];
}

function pb_field(array $data, string $name): ?string
{
    return isset($data[$name]) && is_string($data[$name]) ? $data[$name] : null;
}

function pb_has_duplicates(array $data): bool
{
    foreach ($data as $value) {
        if (is_array($value)) {
            return true;
        }
    }
    return false;
}

function pb_csrf_ok(array $data): bool
{
    $sent = (string)($_SERVER['HTTP_X_AURORA_CSRF'] ?? pb_field($data, '_csrf') ?? '');
    $session = pb_current_session();
    return $session !== null && pb_timing_equal($sent, $session['csrf']);
}

function pb_session_path(string $sid): string
{
    return pb_dir('sessions') . '/' . $sid . '.json';
}

function pb_current_session(): ?array
{
    $sid = (string)($_COOKIE[PB_COOKIE_NAME] ?? '');
    if (preg_match('/^[a-f0-9]{64}$/', $sid) !== 1) {
        return null;
    }
    $raw = pb_private_read(pb_session_path($sid));
    if ($raw === null) {
        return null;
    }
    $session = json_decode($raw, true);
    if (!is_array($session) || !isset($session['username'], $session['csrf'], $session['expires'])) {
        return null;
    }
    if ((float)$session['expires'] <= microtime(true) * 1000) {
        @unlink(pb_session_path($sid));
        return null;
    }
    return ['sid' => $sid] + $session;
}

function pb_require_session(): array
{
    $session = pb_current_session();
    if ($session === null) {
        pb_fail(401, 'Authentication required');
    }
    return $session;
}

function pb_user_from_session(array $session): array
{
    $username = (string)$session['username'];
    $account = PB_ACCOUNTS[$username] ?? null;
    return ['username' => $username, 'role' => $account ? $account['role'] : 'viewer'];
}

function pb_doc_paths(string $id): array
{
    $dir = pb_dir('documents');
    return [$dir . '/' . $id . '.html', $dir . '/' . $id . '.json'];
}

function pb_read_doc(string $id): ?array
{
    [$htmlFile, $metaFile] = pb_doc_paths($id);
    $html = pb_private_read($htmlFile);
    $metaRaw = pb_private_read($metaFile);
    if ($html === null || $metaRaw === null) {
        return null;
    }
    $meta = json_decode($metaRaw, true);
    if (!is_array($meta)) {
        throw new RuntimeException('Stored metadata is invalid');
    }
    $actual = pb_checksum($html);
    return [
        'html' => $html,
        'meta' => $meta,
        'checksum' => $actual,
        'checksumMatches' => !isset($meta['checksum']) || $meta['checksum'] === $actual,
    ];
}

function pb_can_read_doc(array $user, array $doc): bool
{
    return $user['role'] === 'admin' || ($doc['meta']['owner'] ?? null) === $user['username'];
}

function pb_can_write_doc(array $user, array $doc): bool
{
    if ($user['role'] === 'viewer') {
        return false;
    }
    return $user['role'] === 'admin' || ($doc['meta']['owner'] ?? null) === $user['username'];
}

function pb_revision_dir(string $docId): string
{
    $dir = pb_dir('revisions') . '/' . $docId;
    pb_ensure_dir($dir);
    return $dir;
}

function pb_revision_file(string $docId, string $rid): string
{
    return pb_revision_dir($docId) . '/' . $rid . '.json';
}

function pb_revision_summary(array $record): array
{
    return [
        'rid' => $record['rid'] ?? '',
        'docId' => $record['docId'] ?? '',
        'label' => $record['label'] ?? '',
        'author' => $record['author'] ?? '',
        'saved' => $record['saved'] ?? '',
        'bytes' => strlen((string)($record['html'] ?? '')),
    ];
}

function pb_upload_match(string $type, string $body): bool
{
    if ($type === 'image/png') {
        return substr($body, 0, 8) === "\x89PNG\r\n\x1a\n";
    }
    if ($type === 'image/jpeg') {
        return strlen($body) >= 3 && ord($body[0]) === 0xFF && ord($body[1]) === 0xD8 && ord($body[2]) === 0xFF;
    }
    if ($type === 'image/gif') {
        return strlen($body) >= 6 && preg_match('/^GIF8[79]a$/', substr($body, 0, 6)) === 1;
    }
    if ($type === 'image/webp') {
        return strlen($body) >= 12 && substr($body, 0, 4) === 'RIFF' && substr($body, 8, 12) === 'WEBP';
    }
    if ($type === 'image/svg+xml') {
        $head = strtolower(ltrim(substr($body, 0, 300)));
        return str_starts_with($head, '<svg') || (str_starts_with($head, '<?xml') && preg_match('/<svg[\s>]/', $head) === 1);
    }
    return false;
}

function pb_parse_upload_types(): array
{
    return PB_UPLOAD_TYPES;
}

function pb_handle(): void
{
    $maxLogin = pb_int_env('AURORA_MAX_LOGIN_BYTES', 16 * 1024);
    $maxSave = pb_int_env('AURORA_MAX_SAVE_BYTES', 2 * 1024 * 1024);
    $maxForm = pb_int_env('AURORA_MAX_FORM_BYTES', 64 * 1024);
    $maxUpload = pb_int_env('AURORA_MAX_UPLOAD_BYTES', 512 * 1024);
    $rateLimit = pb_int_env('AURORA_RATE_LIMIT', 60);
    $loginLimit = pb_int_env('AURORA_LOGIN_RATE_LIMIT', 10);
    pb_storage_root();
    foreach (['documents', 'revisions', 'forms', 'uploads', 'sessions', 'rate'] as $storageName) {
        pb_dir($storageName);
    }

    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $pathname = parse_url($uri, PHP_URL_PATH);
    if (!is_string($pathname) || $pathname === '') {
        $pathname = '/';
    }
    $isWrite = $method !== 'GET' && $method !== 'HEAD';
    if ($isWrite && !pb_origin_ok()) {
        pb_fail(403, 'Origin is not allowed or the request is cross-site');
    }

    if ($pathname === '/' && $method === 'GET') {
        pb_ok([
            'service' => 'aurora-production-backend-example',
            'endpoints' => ['/api/login', '/api/session', '/api/logout', '/save', '/revisions', '/forms', '/uploads'],
        ]);
    }

    if ($pathname === '/api/login' && $method === 'POST') {
        pb_enforce_rate('login', $loginLimit);
        $data = pb_read_form($maxLogin);
        $username = pb_field($data, 'username') ?? '';
        $password = pb_field($data, 'password') ?? '';
        $account = PB_ACCOUNTS[$username] ?? null;
        if ($account === null || !pb_timing_equal($password, $account['password'])) {
            pb_fail(401, 'Invalid credentials');
        }
        $sid = bin2hex(random_bytes(32));
        $csrf = bin2hex(random_bytes(24));
        $session = [
            'username' => $username,
            'csrf' => $csrf,
            'expires' => (microtime(true) * 1000) + (PB_SESSION_TTL * 1000),
        ];
        pb_private_write(pb_session_path($sid), json_encode($session));
        pb_ok(['user' => ['username' => $username, 'role' => $account['role']], 'csrf' => $csrf], [pb_cookie_header($sid, false)]);
    }

    if ($pathname === '/api/session' && $method === 'GET') {
        $session = pb_require_session();
        pb_ok(['user' => pb_user_from_session($session), 'csrf' => $session['csrf']]);
    }

    if ($pathname === '/api/logout' && $method === 'POST') {
        $session = pb_require_session();
        $declared = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
        $data = $declared > 0 ? pb_read_form($maxLogin) : [];
        if (!pb_csrf_ok($data)) {
            pb_fail(403, 'CSRF token is missing or invalid');
        }
        @unlink(pb_session_path($session['sid']));
        pb_ok([], [pb_cookie_header('', true)]);
    }

    if ($pathname === '/save' && $method === 'GET') {
        $session = pb_require_session();
        $user = pb_user_from_session($session);
        $id = isset($_GET['id']) && is_string($_GET['id']) ? $_GET['id'] : '';
        if ($id === '') {
            pb_fail(405, 'Use POST, or GET with an id', ['Allow: POST, GET']);
        }
        if (preg_match(PB_ID_PATTERN, $id) !== 1) {
            pb_fail(400, 'Invalid document id');
        }
        $lock = fopen(pb_dir('documents') . '/.lock-' . $id, 'c');
        if ($lock !== false) {
            @chmod(pb_dir('documents') . '/.lock-' . $id, 0600);
            flock($lock, LOCK_EX);
        }
        $doc = pb_read_doc($id);
        if ($doc === null) {
            pb_fail(404, 'Not found');
        }
        if (!pb_can_read_doc($user, $doc)) {
            pb_fail(403, 'Forbidden');
        }
        if (!$doc['checksumMatches']) {
            pb_fail(409, 'Saved HTML does not match its metadata checksum');
        }
        pb_ok([
            'id' => $id,
            'html' => $doc['html'],
            'markup' => $doc['meta']['markup'] ?? 'html',
            'markupVersion' => $doc['meta']['markupVersion'] ?? 1,
            'saved' => $doc['meta']['saved'] ?? null,
            'checksum' => $doc['checksum'],
            'checksumValid' => true,
        ], ['ETag: "' . $doc['checksum'] . '"']);
    }

    if ($pathname === '/save' && $method === 'POST') {
        $session = pb_require_session();
        pb_enforce_rate('writes', $rateLimit);
        $user = pb_user_from_session($session);
        $data = pb_read_form($maxSave);
        $id = pb_field($data, 'id') ?? '';
        $html = pb_field($data, 'content');
        if ($id === '' || $html === null) {
            pb_fail(400, 'Expected content and id fields');
        }
        if (preg_match(PB_ID_PATTERN, $id) !== 1) {
            pb_fail(400, 'The id may use A-Z, a-z, 0-9, _ and - only, up to 64 characters');
        }
        if (!pb_csrf_ok($data)) {
            pb_fail(403, 'CSRF token is missing or invalid');
        }
        if ($user['role'] === 'viewer') {
            pb_fail(403, 'This role cannot save documents');
        }
        $version = trim((string)($_SERVER['HTTP_X_AURORA_MARKUP_VERSION'] ?? '1'));
        if ($version !== '1') {
            pb_fail(400, 'Unsupported markup metadata version');
        }
        $markup = strtolower(trim((string)($_SERVER['HTTP_X_AURORA_MARKUP'] ?? pb_field($data, 'markup') ?? 'html')));
        if (!in_array($markup, PB_MARKUP_PROFILES, true)) {
            pb_fail(400, 'Unknown markup profile');
        }
        $lock = fopen(pb_dir('documents') . '/.lock-' . $id, 'c');
        if ($lock !== false) {
            @chmod(pb_dir('documents') . '/.lock-' . $id, 0600);
            flock($lock, LOCK_EX);
        }
        $existing = pb_read_doc($id);
        if ($existing !== null) {
            if (!pb_can_write_doc($user, $existing)) {
                pb_fail(403, 'Forbidden');
            }
            if (!$existing['checksumMatches']) {
                pb_fail(409, 'Saved HTML does not match its metadata checksum');
            }
        }
        $current = $existing !== null ? $existing['checksum'] : null;
        $ifMatch = trim((string)($_SERVER['HTTP_IF_MATCH'] ?? pb_field($data, 'expectedChecksum') ?? ''));
        $ifNoneMatch = trim((string)($_SERVER['HTTP_IF_NONE_MATCH'] ?? pb_field($data, 'ifNoneMatch') ?? ''));
        $precondition = $ifMatch !== '' ? preg_replace('/^"|"$/', '', preg_replace('/^W\//i', '', $ifMatch) ?? $ifMatch) : '';
        $conflictExtra = $current !== null ? ['ETag: "' . $current . '"'] : [];
        if (($ifNoneMatch === '*' && $current !== null) || ($ifMatch === '*' && $current === null)
            || ($precondition !== '' && $precondition !== $current)) {
            pb_json(['ok' => false, 'id' => $id, 'error' => 'conflict', 'current' => $current], 412, $conflictExtra);
            exit;
        }
        $clean = aurora_sanitize_html($html);
        if (strlen($clean) > $maxSave) {
            pb_fail(413, 'Document too large after sanitising');
        }
        $digest = pb_checksum($clean);
        $saved = gmdate('c');
        $meta = [
            'owner' => $existing !== null && isset($existing['meta']['owner']) ? $existing['meta']['owner'] : $user['username'],
            'markup' => $markup,
            'markupVersion' => 1,
            'checksum' => $digest,
            'checksumAlgorithm' => 'sha256',
            'saved' => $saved,
        ];
        [$htmlFile, $metaFile] = pb_doc_paths($id);
        pb_private_write($htmlFile, $clean);
        pb_private_write($metaFile, json_encode($meta, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
        pb_ok([
            'id' => $id,
            'markup' => $markup,
            'markupVersion' => 1,
            'bytes' => strlen($clean),
            'saved' => $saved,
            'checksum' => $digest,
        ], ['ETag: "' . $digest . '"']);
    }

    if ($pathname === '/revisions' && $method === 'POST') {
        $session = pb_require_session();
        pb_enforce_rate('writes', $rateLimit);
        $user = pb_user_from_session($session);
        $data = pb_read_form($maxSave);
        if (!pb_csrf_ok($data)) {
            pb_fail(403, 'CSRF token is missing or invalid');
        }
        $action = pb_field($data, 'a') ?? '';
        $id = pb_field($data, 'id') ?? '';
        if (!in_array($action, ['list', 'get', 'save', 'remove'], true)) {
            pb_fail(400, 'Unknown or missing action (a)');
        }
        if (preg_match(PB_ID_PATTERN, $id) !== 1) {
            pb_fail(400, 'Invalid document id');
        }
        $lock = fopen(pb_dir('revisions') . '/.lock-' . $id, 'c');
        if ($lock !== false) {
            @chmod(pb_dir('revisions') . '/.lock-' . $id, 0600);
            flock($lock, LOCK_EX);
        }
        $doc = pb_read_doc($id);
        if ($doc === null) {
            pb_fail(404, 'Not found');
        }
        if ($action === 'list' || $action === 'get') {
            if (!pb_can_read_doc($user, $doc)) {
                pb_fail(403, 'Forbidden');
            }
            $dir = pb_revision_dir($id);
            if ($action === 'list') {
                $records = [];
                foreach (scandir($dir) ?: [] as $name) {
                    if (preg_match('/^[a-f0-9]{16}\.json$/', $name) !== 1) {
                        continue;
                    }
                    $raw = pb_private_read($dir . '/' . $name);
                    $record = $raw !== null ? json_decode($raw, true) : null;
                    if (is_array($record)) {
                        $records[] = $record;
                    }
                }
                usort($records, static fn(array $a, array $b): int => strcmp((string)($b['saved'] ?? ''), (string)($a['saved'] ?? '')));
                pb_ok(['revisions' => array_map('pb_revision_summary', $records)]);
            }
            $rid = pb_field($data, 'da') ?? '';
            if (preg_match(PB_RID_PATTERN, $rid) !== 1) {
                pb_fail(400, 'Invalid revision id');
            }
            $raw = pb_private_read(pb_revision_file($id, $rid));
            if ($raw === null) {
                pb_fail(404, 'Not found');
            }
            $record = json_decode($raw, true);
            pb_ok(['revision' => $record]);
        }
        if ($action === 'save') {
            if (!pb_can_write_doc($user, $doc)) {
                pb_fail(403, 'Forbidden');
            }
            $html = pb_field($data, 'da');
            if ($html === null) {
                pb_fail(400, 'Expected da field with revision HTML');
            }
            $clean = aurora_sanitize_html($html);
            $rid = bin2hex(random_bytes(8));
            $record = [
                'rid' => $rid,
                'docId' => $id,
                'owner' => $doc['meta']['owner'] ?? $user['username'],
                'html' => $clean,
                'label' => substr(trim(pb_field($data, 'label') ?? ''), 0, 200),
                'author' => substr(trim(pb_field($data, 'author') ?? $user['username']), 0, 120),
                'saved' => gmdate('c'),
            ];
            pb_private_write(pb_revision_file($id, $rid), json_encode($record, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
            pb_ok(['rid' => $rid, 'revision' => pb_revision_summary($record)]);
        }
        if (!pb_can_write_doc($user, $doc)) {
            pb_fail(403, 'Forbidden');
        }
        $rid = pb_field($data, 'da') ?? '';
        if (preg_match(PB_RID_PATTERN, $rid) !== 1) {
            pb_fail(400, 'Invalid revision id');
        }
        $file = pb_revision_file($id, $rid);
        if (!is_file($file)) {
            pb_fail(404, 'Not found');
        }
        @unlink($file);
        pb_ok(['removed' => true, 'rid' => $rid]);
    }

    if ($pathname === '/forms' && $method === 'POST') {
        $session = pb_require_session();
        pb_enforce_rate('forms', $rateLimit);
        $user = pb_user_from_session($session);
        $data = pb_read_form($maxForm);
        if (!pb_csrf_ok($data)) {
            pb_fail(403, 'CSRF token is missing or invalid');
        }
        if (pb_has_duplicates($data)) {
            pb_fail(400, 'Duplicate form fields are not accepted');
        }
        if (count($data) > 50) {
            pb_fail(400, 'Too many form fields');
        }
        $fields = [];
        foreach ($data as $key => $value) {
            $key = (string)$key;
            if (!is_string($value)) {
                pb_fail(400, 'Form values must be strings');
            }
            if (in_array($key, ['_csrf', '_gotcha', '_idempotency', 'submit'], true)) {
                continue;
            }
            if (preg_match('/^[A-Za-z0-9_.-]{1,64}$/', $key) !== 1) {
                pb_fail(400, 'Invalid form field name');
            }
            if (strlen($value) > 4000) {
                pb_fail(400, 'Form value is too long');
            }
            $fields[$key] = $value;
        }
        if (trim((string)($_POST['_gotcha'] ?? '')) !== '' || (isset($fields['_gotcha']) && $fields['_gotcha'] !== '')) {
            pb_ok();
        }
        // _gotcha was skipped above; check the raw field for the honeypot.
        if ((pb_field($data, '_gotcha') ?? '') !== '') {
            pb_ok();
        }
        $invalid = [];
        if (trim($fields['name'] ?? '') === '') {
            $invalid[] = 'name';
        }
        if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $fields['email'] ?? '')) {
            $invalid[] = 'email';
        }
        if ($invalid !== []) {
            pb_json(['ok' => false, 'error' => 'Invalid fields', 'fields' => $invalid], 400);
            exit;
        }
        $idempotency = pb_field($data, '_idempotency') ?? '';
        if ($idempotency !== '') {
            if (strlen($idempotency) > 128) {
                pb_fail(400, 'Invalid idempotency key');
            }
            $keyFile = pb_dir('forms') . '/.idem-' . hash('sha256', $idempotency) . '.json';
            if (is_file($keyFile)) {
                pb_ok(['duplicate' => true]);
            }
            pb_private_write($keyFile, json_encode(['key' => $idempotency, 'saved' => gmdate('c')]) . "\n");
        }
        $id = bin2hex(random_bytes(8));
        $record = ['id' => $id, 'user' => $user['username'], 'fields' => $fields, 'saved' => gmdate('c')];
        pb_private_write(pb_dir('forms') . '/' . $id . '.json', json_encode($record, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
        pb_ok(['id' => $id]);
    }

    if ($pathname === '/api/forms' && $method === 'GET') {
        $session = pb_require_session();
        $user = pb_user_from_session($session);
        if ($user['role'] !== 'admin') {
            pb_fail(403, 'Forbidden');
        }
        $forms = [];
        foreach (scandir(pb_dir('forms')) ?: [] as $name) {
            if (preg_match('/^[a-f0-9]{16}\.json$/', $name) !== 1) {
                continue;
            }
            $raw = pb_private_read(pb_dir('forms') . '/' . $name);
            $record = $raw !== null ? json_decode($raw, true) : null;
            if (is_array($record)) {
                $forms[] = $record;
            }
        }
        usort($forms, static fn(array $a, array $b): int => strcmp((string)($b['saved'] ?? ''), (string)($a['saved'] ?? '')));
        pb_ok(['forms' => $forms]);
    }

    if ($pathname === '/uploads' && $method === 'POST') {
        $session = pb_require_session();
        pb_enforce_rate('uploads', $rateLimit);
        $user = pb_user_from_session($session);
        if ($user['role'] === 'viewer') {
            pb_fail(403, 'This role cannot upload files');
        }
        if (!pb_csrf_ok([])) {
            pb_fail(403, 'CSRF token is missing or invalid');
        }
        $type = strtolower(trim(explode(';', (string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]));
        $types = pb_parse_upload_types();
        if (!isset($types[$type])) {
            pb_fail(415, 'Upload type is not allowed');
        }
        $spec = $types[$type];
        $filename = trim((string)($_SERVER['HTTP_X_FILENAME'] ?? ''));
        if ($filename === '' || strlen($filename) > 128 || preg_match('/^[A-Za-z0-9._-]+$/', $filename) !== 1 || str_contains($filename, '..')) {
            pb_fail(400, 'Invalid upload filename');
        }
        $ext = strtolower((string)pathinfo($filename, PATHINFO_EXTENSION));
        $allowedExts = $spec['ext'] === 'jpg' ? ['jpg', 'jpeg'] : [$spec['ext']];
        if (!in_array($ext, $allowedExts, true)) {
            pb_fail(400, 'Filename extension does not match the content type');
        }
        $body = pb_read_raw($maxUpload);
        if ($body === '') {
            pb_fail(400, 'Upload body is empty');
        }
        if (!pb_upload_match($type, $body)) {
            pb_fail(415, 'Upload content does not match the content type');
        }
        $id = bin2hex(random_bytes(16));
        $storedName = $id . '.' . $spec['ext'];
        $dir = pb_dir('uploads');
        pb_private_write($dir . '/' . $storedName, $body);
        pb_private_write($dir . '/' . $id . '.json', json_encode([
            'id' => $id,
            'owner' => $user['username'],
            'contentType' => $spec['type'],
            'originalName' => $filename,
            'size' => strlen($body),
            'saved' => gmdate('c'),
        ], JSON_UNESCAPED_SLASHES) . "\n");
        pb_ok([
            'id' => $id,
            'url' => '/uploads/' . $storedName,
            'contentType' => $spec['type'],
            'size' => strlen($body),
        ]);
    }

    if (str_starts_with($pathname, '/uploads/') && $method === 'GET') {
        $name = substr($pathname, strlen('/uploads/'));
        if (preg_match(PB_UPLOAD_NAME_PATTERN, $name) !== 1) {
            pb_fail(404, 'Not found');
        }
        $data = pb_private_read(pb_dir('uploads') . '/' . $name);
        if ($data === null) {
            pb_fail(404, 'Not found');
        }
        $ext = pathinfo($name, PATHINFO_EXTENSION);
        http_response_code(200);
        header('Content-Type: ' . PB_MIME_BY_EXT[$ext]);
        header('Content-Length: ' . strlen($data));
        header('Cache-Control: private, max-age=60');
        header('X-Content-Type-Options: nosniff');
        foreach (pb_extra_headers() as $line) {
            header($line);
        }
        if ($ext === 'svg') {
            header("Content-Security-Policy: sandbox; default-src 'none'");
            header('Content-Disposition: attachment; filename="' . $name . '"');
        } else {
            header("Content-Security-Policy: default-src 'none'");
        }
        echo $data;
        exit;
    }

    if (in_array($pathname, ['/save', '/revisions', '/forms', '/uploads'], true)) {
        $allow = $pathname === '/save' ? 'GET, POST' : 'POST';
        pb_fail(405, 'Method not allowed', ['Allow: ' . $allow]);
    }
    pb_fail(404, 'Not found');
}

try {
    pb_handle();
} catch (Throwable $error) {
    error_log('aurora production backend example: ' . $error->getMessage());
    if (!headers_sent()) {
        pb_json(['ok' => false, 'error' => 'Internal server error'], 500);
    }
}
