<?php
// Router for `php -S`. It maps `/AuroraToasts/` to the sibling AuroraToasts project and lets the
// built-in server handle every other static file and PHP endpoint as usual.
declare(strict_types=1);

$uri = $_SERVER['REQUEST_URI'] ?? '/';
$pathname = rawurldecode((string) parse_url($uri, PHP_URL_PATH));
$mount = '/AuroraToasts/';
if ($pathname === '/AuroraToasts') {
    header('Location: /AuroraToasts/', true, 302);
    exit;
}
if (!str_starts_with($pathname, $mount)) {
    return false;
}

$env = getenv('AURORA_TOASTS');
if ($env !== false) {
    $value = trim($env);
    $dir = $value === '' ? false : realpath($value);
    if ($dir === false || !is_file($dir . '/auroratoasts.js')) {
        http_response_code(500);
        header('Content-Type: text/plain; charset=utf-8');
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

$relative = substr($pathname, strlen($mount));
$file = realpath($toastsRoot . '/' . $relative);
if ($file === false || !is_file($file) || !str_starts_with($file, $toastsRoot . DIRECTORY_SEPARATOR)) {
    http_response_code(404);
    exit;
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
$extension = strtolower(pathinfo($file, PATHINFO_EXTENSION));
header('Content-Type: ' . ($types[$extension] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($file));
header('Cache-Control: no-cache');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($file);
}
exit;
