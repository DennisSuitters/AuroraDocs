<?php
/**
 * AuroraDocs load endpoint, PHP, next to save.php.
 *
 *   GET load.php?id=<A-Za-z0-9_- up to 64>   -> 200 {"ok":true,"id","html","updated"}
 *                                           -> 404 {"ok":false,"error":"Not found"}
 *
 * The stored HTML is already sanitised by save.php. Do not serve data/ directly: this route keeps
 * the JSON shape the demo expects and can be replaced with your database read.
 *
 * Enable it for a local demo with: AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080
 */
declare(strict_types=1);

ini_set('display_errors', '0');

if (getenv('AURORA_DEMO_ENABLED') !== '1') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode(['ok' => false, 'error' => 'This demo endpoint is disabled. Set AURORA_DEMO_ENABLED=1 only for local use.'], JSON_UNESCAPED_SLASHES);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function aurora_load_fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_SLASHES);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    aurora_load_fail(405, 'Use GET');
}

$id = isset($_GET['id']) && is_string($_GET['id']) ? $_GET['id'] : '';
if (preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id) !== 1) {
    aurora_load_fail(400, 'A valid id is required');
}

$file = __DIR__ . '/data/' . $id . '.html';
if (!is_file($file)) {
    aurora_load_fail(404, 'Not found');
}

$html = file_get_contents($file);
if ($html === false) {
    aurora_load_fail(500, 'Could not read the document');
}

echo json_encode([
    'ok' => true,
    'id' => $id,
    'html' => $html,
    'updated' => gmdate('c', (int)filemtime($file)),
], JSON_UNESCAPED_SLASHES);
