<?php
/**
 * Shared helpers for examples/save-php/save.php and load.php: demo flags, loopback and same-origin
 * guards, JSON responses and the file store outside the project web root.
 */
declare(strict_types=1);

ini_set('display_errors', '0');

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath((string)$_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    http_response_code(404);
    exit;
}

const AURORA_MAX_BYTES = 2 * 1024 * 1024;
const AURORA_ID_PATTERN = '/^[A-Za-z0-9_-]{1,64}$/';

/** Sends one JSON object with the demo headers. */
function aurora_json(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'");
    header('Cache-Control: no-store');
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
}

/** Ends the request with one JSON error and never echoes request data. */
function aurora_fail(int $status, string $message): void
{
    aurora_json(['ok' => false, 'error' => $message], $status);
    exit;
}

/** Refuses unless the demo flag is on and the client is loopback (or remote use is explicit). */
function aurora_guard_demo(): void
{
    if (getenv('AURORA_DEMO_ENABLED') !== '1' && getenv('AURORA_DEMO_SAVE_PHP') !== '1') {
        aurora_fail(403, 'This demo endpoint is disabled. Set AURORA_DEMO_ENABLED=1 or AURORA_DEMO_SAVE_PHP=1 only for local use.');
    }
    $remote = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    if (!in_array($remote, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true)
        && getenv('AURORA_DEMO_ALLOW_REMOTE') !== '1') {
        aurora_fail(403, 'This demo endpoint accepts loopback requests only. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access checks.');
    }
}

/** Applies the demo, loopback, optional CSRF and same-origin Origin/Sec-Fetch-Site guards. */
function aurora_guard_request(bool $checkCsrf): void
{
    aurora_guard_demo();
    if ($checkCsrf) {
        $csrfToken = trim((string)getenv('AURORA_SAVE_CSRF'));
        if ($csrfToken !== '') {
            $sentToken = (string)($_SERVER['HTTP_X_AURORA_CSRF'] ?? ($_POST['_csrf'] ?? ''));
            if ($sentToken === '' || !hash_equals($csrfToken, $sentToken)) {
                aurora_fail(403, 'CSRF token is missing or invalid');
            }
        }
    }
    $allowedOrigin = trim((string)getenv('ALLOWED_ORIGIN'));
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '') {
        $scheme = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http';
        $expectedOrigin = $allowedOrigin !== '' ? $allowedOrigin
            : $scheme . '://' . ($_SERVER['HTTP_HOST'] ?? '127.0.0.1');
        if ($origin !== $expectedOrigin) {
            aurora_fail(403, 'Origin is not allowed');
        }
    } elseif (strtolower((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? '')) === 'cross-site') {
        aurora_fail(403, 'Cross-site request is not allowed');
    }
}

/** Normalises slashes, dots and parent segments in an absolute filesystem path. */
function aurora_normalize_path(string $path): string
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

/** True only when $dir resolves outside the project root that contains this example. */
function aurora_outside_project(string $dir): bool
{
    $root = realpath(dirname(__DIR__, 2));
    $root = aurora_normalize_path($root !== false ? $root : dirname(__DIR__, 2));
    if ($root === '/') {
        return false;
    }
    return $dir !== $root && strpos($dir . '/', $root . '/') !== 0;
}

/** Resolves the storage directory and rejects a path inside the project web root. */
function aurora_resolve_storage_dir(): string
{
    $configured = trim((string)getenv('AURORA_SAVE_PHP_DIR'));
    if ($configured !== '') {
        if ($configured[0] !== '/' && !preg_match('#^[A-Za-z]:[\\\\\\\\/]#', $configured)) {
            throw new RuntimeException('AURORA_SAVE_PHP_DIR must be an absolute path');
        }
        $resolved = is_dir($configured) ? realpath($configured) : false;
        if ($resolved === false) {
            $parent = realpath(dirname($configured));
            $resolved = $parent !== false ? $parent . '/' . basename($configured) : $configured;
        }
        $dir = aurora_normalize_path($resolved);
        if (!aurora_outside_project($dir)) {
            throw new RuntimeException('AURORA_SAVE_PHP_DIR must be outside the project root');
        }
        return $dir;
    }
    $base = sys_get_temp_dir();
    $dir = aurora_normalize_path($base . '/aurora-save-php-' . substr(hash('sha256', __DIR__), 0, 12));
    if (!aurora_outside_project($dir)) {
        throw new RuntimeException('The default storage directory must be outside the project root; set AURORA_SAVE_PHP_DIR');
    }
    return $dir;
}

/** Creates the storage directory with owner-only permissions and returns its path. */
function aurora_prepare_storage_dir(): string
{
    $dir = aurora_resolve_storage_dir();
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('The storage directory could not be created');
    }
    @chmod($dir, 0700);
    return $dir;
}

/**
 * Writes the document atomically as <dir>/<id>.html.
 *
 * One global lock serialises saves; the temp file plus rename means a reader never sees a
 * half-written document, and a crash leaves the previous version in place. Lock, temp and stored
 * files are owner-only (0600).
 */
function aurora_store_document(string $id, string $html, string $dir, array $meta = []): void
{
    $lock = fopen($dir . '/.lock', 'c');
    if ($lock === false) {
        throw new RuntimeException('The lock file could not be opened');
    }
    @chmod($dir . '/.lock', 0600);
    try {
        if (!flock($lock, LOCK_EX)) {
            throw new RuntimeException('The lock could not be taken');
        }
        $tmp = tempnam($dir, '.tmp-');
        if ($tmp === false) {
            throw new RuntimeException('A temporary file could not be created');
        }
        @chmod($tmp, 0600);
        $written = file_put_contents($tmp, $html, LOCK_EX);
        if ($written === false) {
            @unlink($tmp);
            throw new RuntimeException('The document could not be written');
        }
        $dest = $dir . '/' . $id . '.html';
        if (!rename($tmp, $dest)) {
            @unlink($tmp);
            throw new RuntimeException('The document could not be moved into place');
        }
        @chmod($dest, 0600);
        if ($meta) {
            $metaTmp = tempnam($dir, '.tmp-meta-');
            if ($metaTmp === false) {
                throw new RuntimeException('A metadata temporary file could not be created');
            }
            @chmod($metaTmp, 0600);
            $encoded = json_encode($meta, JSON_UNESCAPED_SLASHES) . "\n";
            if (file_put_contents($metaTmp, $encoded, LOCK_EX) === false || !rename($metaTmp, $dir . '/' . $id . '.markup.json')) {
                @unlink($metaTmp);
                throw new RuntimeException('The markup metadata could not be written');
            }
            @chmod($dir . '/' . $id . '.markup.json', 0600);
        }
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
