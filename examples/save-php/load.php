<?php
/**
 * AuroraDocs load endpoint, PHP, next to save.php.
 *
 *   GET load.php?id=<A-Za-z0-9_- up to 64>   -> 200 {"ok":true,"id","html","updated"}
 *                                           -> 404 {"ok":false,"error":"Not found"}
 *
 * The stored HTML is already sanitised by save.php. It is kept in a directory outside the project
 * web root (AURORA_SAVE_PHP_DIR, or a private folder in the system temp directory): this route
 * keeps the JSON shape the demo expects and can be replaced with your database read.
 *
 * Enable it for a local demo with: AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080
 * or: AURORA_DEMO_SAVE_PHP=1 php -S 127.0.0.1:8080
 */
declare(strict_types=1);

require __DIR__ . '/common.php';

aurora_guard_request(false);

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    aurora_fail(405, 'Use GET');
}

$id = isset($_GET['id']) && is_string($_GET['id']) ? $_GET['id'] : '';
if (preg_match(AURORA_ID_PATTERN, $id) !== 1) {
    aurora_fail(400, 'A valid id is required');
}

try {
    $storageDir = aurora_prepare_storage_dir();
} catch (Throwable $error) {
    error_log('aurora save-php: ' . $error->getMessage());
    aurora_fail(500, 'Storage configuration error: ' . $error->getMessage());
}

$file = $storageDir . '/' . $id . '.html';
if (!is_file($file)) {
    aurora_fail(404, 'Not found');
}

$html = file_get_contents($file);
if ($html === false) {
    aurora_fail(500, 'Could not read the document');
}

aurora_json([
    'ok' => true,
    'id' => $id,
    'html' => $html,
    'updated' => gmdate('c', (int)filemtime($file)),
]);
