<?php
// Router for `php -S`. It maps `/AuroraToasts/` to the sibling AuroraToasts project and serves
// static project files with security headers. PHP endpoints still return false so the built-in
// server runs them as before.
declare(strict_types=1);

function aurora_require_static_method(): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== 'GET' && $method !== 'HEAD') {
        http_response_code(405);
        header('Allow: GET, HEAD');
        header('Content-Type: text/plain; charset=utf-8');
        aurora_security_headers('txt');
        echo "Method not allowed\n";
        exit;
    }
}

function aurora_security_headers(string $extension): void
{
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    header('X-Content-Type-Options: nosniff');
    if ($extension === 'svg') {
        header('Content-Security-Policy: sandbox');
        return;
    }
    header("Content-Security-Policy: default-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline' blob: https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data: https:; connect-src 'self' data: blob: https: ws: wss:; frame-src 'self' data: blob: https:; object-src 'none'; base-uri 'self'; form-action 'self' http: https:");
}

$uri = $_SERVER['REQUEST_URI'] ?? '/';
$pathname = rawurldecode((string) parse_url($uri, PHP_URL_PATH));
if (str_contains($pathname, "\0")) {
    http_response_code(400);
    exit;
}
// Dot files, node_modules and backslash paths are never static project content.
foreach (explode('/', $pathname) as $segment) {
    if ($segment === '') {
        continue;
    }
    if (str_starts_with($segment, '.') || $segment === 'node_modules' || str_contains($segment, '\\')) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        aurora_security_headers('txt');
        echo "Not found\n";
        exit;
    }
}

$types = [
    'html' => 'text/html; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'mjs' => 'text/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8',
    'map' => 'application/json; charset=utf-8',
    'svg' => 'image/svg+xml',
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'gif' => 'image/gif',
    'webp' => 'image/webp',
    'ico' => 'image/x-icon',
    'woff' => 'font/woff',
    'woff2' => 'font/woff2',
    'ttf' => 'font/ttf',
    'otf' => 'font/otf',
    'txt' => 'text/plain; charset=utf-8',
    'md' => 'text/plain; charset=utf-8',
    'ts' => 'text/plain; charset=utf-8',
    'php' => 'text/plain; charset=utf-8',
    'xml' => 'application/xml; charset=utf-8',
    'wasm' => 'application/wasm',
    'wav' => 'audio/wav',
    'mp3' => 'audio/mpeg',
    'ogg' => 'audio/ogg',
    'mp4' => 'video/mp4',
    'webm' => 'video/webm',
    'zip' => 'application/zip',
    'pdf' => 'application/pdf',
];

$mount = '/AuroraToasts/';
if ($pathname === '/AuroraToasts') {
    header('Location: /AuroraToasts/', true, 302);
    aurora_security_headers('txt');
    exit;
}
if (str_starts_with($pathname, $mount)) {
    $env = getenv('AURORA_TOASTS');
    if ($env !== false) {
        $value = trim($env);
        $dir = $value === '' ? false : realpath($value);
        if ($dir === false || !is_file($dir . '/auroratoasts.js')) {
            http_response_code(500);
            header('Content-Type: text/plain; charset=utf-8');
            aurora_security_headers('txt');
            echo "AuroraToasts: AURORA_TOASTS=$env does not contain auroratoasts.js\n";
            exit;
        }
        $toastsRoot = $dir;
    } else {
        $dir = realpath(dirname(__DIR__, 2) . '/AuroraToasts');
        $toastsRoot = ($dir !== false && is_file($dir . '/auroratoasts.js')) ? $dir : null;
    }
    if ($toastsRoot === null) {
        http_response_code(404);
        exit;
    }

    aurora_require_static_method();
    $relative = substr($pathname, strlen($mount));
    $file = realpath($toastsRoot . '/' . $relative);
    if ($file === false || !is_file($file) || !str_starts_with($file, $toastsRoot . DIRECTORY_SEPARATOR)) {
        http_response_code(404);
        exit;
    }
    $extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    header('Content-Type: ' . ($types[$extension] ?? 'application/octet-stream'));
    header('Content-Length: ' . filesize($file));
    header('Cache-Control: no-cache');
    aurora_security_headers($extension);
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
        readfile($file);
    }
    exit;
}

// Let the built-in server execute PHP endpoints (and this router) itself.
if (str_ends_with(strtolower($pathname), '.php')) {
    return false;
}

aurora_require_static_method();

$docroot = realpath(dirname(__DIR__));
if ($docroot === false) {
    http_response_code(404);
    exit;
}
$candidate = $docroot . '/' . ltrim($pathname, '/');
if (is_dir($candidate)) {
    $candidate = rtrim($candidate, '/') . '/index.html';
}
$file = realpath($candidate);
if ($file === false || !is_file($file) || !str_starts_with($file, $docroot . DIRECTORY_SEPARATOR)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    aurora_security_headers('txt');
    echo "Not found\n";
    exit;
}
$extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
header('Content-Type: ' . ($types[$extension] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($file));
header('Cache-Control: no-cache');
aurora_security_headers($extension);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($file);
}
exit;
