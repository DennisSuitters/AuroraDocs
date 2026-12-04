<?php
/**
 * AuroraDocs save endpoint (demo). The editor POSTs: content (HTML), id (editor id).
 * Content is sanitised again here before it is written: never trust the client.
 * Replace the write with your own storage (database, CMS, etc.).
 *
 * The sanitiser is the reference one in sanitizer/sanitize.php, which reads the same
 * allowlist as the browser sanitiser (sanitizer/rules.json). Do not replace it with
 * regular expressions: test/save-endpoints.mjs posts the known regex bypasses here and
 * fails if any of them survives.
 */
declare(strict_types=1);

require __DIR__ . '/../sanitizer/sanitize.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Use POST']);
    exit;
}

$html = (string)($_POST['content'] ?? '');
$id = preg_replace('/[^A-Za-z0-9_\-]/', '', (string)($_POST['id'] ?? 'default'));
if ($id === '') $id = 'default';
if (strlen($html) > 2 * 1024 * 1024) {
    http_response_code(413);
    echo json_encode(['ok' => false, 'error' => 'Content too large']);
    exit;
}

// Server-side sanitising: the browser's copy never protects a direct POST.
$clean = aurora_sanitize_html($html);

$dir = __DIR__ . '/saved';
if (!is_dir($dir)) @mkdir($dir, 0775, true);
$file = $dir . '/' . $id . '.html';
$ok = file_put_contents($file, $clean, LOCK_EX);
if ($ok === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not write']);
    exit;
}
echo json_encode(['ok' => true, 'id' => $id, 'bytes' => $ok, 'saved' => date('c')]);
