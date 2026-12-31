<?php
declare(strict_types=1);
// Router for test/security-preflight.mjs. PREFLIGHT_GOOD=1 serves the compliant headers,
// guards and caps; any other value serves the deliberately unsafe site.

$good = getenv('PREFLIGHT_GOOD') === '1';
$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
$path = (string)(parse_url($uri, PHP_URL_PATH) ?: '/');
$length = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);

header('Content-Type: text/html; charset=utf-8');
if ($good) {
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    header('Set-Cookie: php_session=ok; Path=/; HttpOnly; SameSite=Lax; Secure');
} else {
    header("Content-Security-Policy: default-src *; script-src * 'unsafe-eval' data:; base-uri *");
    header('Set-Cookie: php_bad=1; Path=/');
}

$decoded = rawurldecode($uri);
$blocked = preg_match('/\.git|\.env|node_modules|\.\./i', $decoded) === 1;
$demo = in_array($path, [
    '/filemanager/save.php',
    '/examples/save-php/save.php',
    '/examples/save-php/load.php',
    '/revisions/index.php'
], true);
$endpoint = in_array($path, ['/save', '/forms', '/revisions'], true);

if ($good) {
    if ($demo) {
        http_response_code(403);
        echo 'Demo disabled';
        exit;
    }
    if ($blocked) {
        http_response_code(403);
        echo 'Blocked';
        exit;
    }
    if ($path === '/upload') {
        header('Content-Type: application/octet-stream');
        http_response_code(200);
        echo 'file';
        exit;
    }
    if ($endpoint) {
        if ($method === 'POST') {
            if ($length > 1024) {
                http_response_code(413);
                echo 'Too large';
                exit;
            }
            http_response_code(403);
            echo 'Authentication required';
            exit;
        }
        if ($method === 'OPTIONS') {
            http_response_code(204);
            header('Allow: POST');
            exit;
        }
        http_response_code(405);
        header('Allow: POST');
        echo 'Method not allowed';
        exit;
    }
    if ($path === '/') {
        if ($method === 'GET' || $method === 'HEAD') {
            http_response_code(200);
            if ($method !== 'HEAD') {
                echo '<!doctype html><title>preflight good</title>';
            }
            exit;
        }
        http_response_code(405);
        header('Allow: GET, HEAD');
        echo 'Method not allowed';
        exit;
    }
    http_response_code(404);
    echo 'Not found';
    exit;
}

if ($endpoint) {
    if ($method === 'OPTIONS') {
        http_response_code(200);
        header('Allow: GET, HEAD, POST, PUT, DELETE, TRACE');
    } else {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(200);
        if ($method !== 'HEAD') {
            echo '{"ok":true}';
        }
    }
    exit;
}
if ($path === '/upload') {
    header('Content-Type: text/html; charset=utf-8');
    http_response_code(200);
    echo '<p>stored html</p>';
    exit;
}
if ($demo) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(200);
    echo '{"ok":true}';
    exit;
}
http_response_code(200);
if ($method !== 'HEAD') {
    echo '<!doctype html><title>preflight bad</title>';
}
