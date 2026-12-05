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

// This is a demo endpoint, not a production API: it has no authentication, no authorisation and no
// CSRF protection (see SECURITY-NOTES.md). It refuses every request unless the operator opts in,
// so copying this folder onto a server does not publish an open write endpoint by accident.
// Enable it for a local demo with: AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080
if (getenv('AURORA_DEMO_ENABLED') !== '1') {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo "This demo endpoint is disabled. It has no authentication, authorisation or CSRF protection.\n"
        . "Read SECURITY-NOTES.md, add your own session and ownership checks, and start the server with\n"
        . "AURORA_DEMO_ENABLED=1 only for local demonstrations.\n";
    exit;
}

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
// The editor always names its profile in X-Aurora-Markup; a native form post can send the
// optional markup field. Reject an unknown value instead of storing content under a false type.
$markupVersion = trim((string)($_SERVER['HTTP_X_AURORA_MARKUP_VERSION'] ?? '1'));
if ($markupVersion !== '1') {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Unsupported markup metadata version']);
    exit;
}
$markup = strtolower(trim((string)($_SERVER['HTTP_X_AURORA_MARKUP'] ?? ($_POST['markup'] ?? 'html'))));
if (!in_array($markup, ['html', 'plain', 'email'], true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Unknown markup profile']);
    exit;
}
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
$meta = json_encode(['version' => 1, 'markup' => $markup, 'saved' => date('c')], JSON_UNESCAPED_SLASHES) . "\n";
$tmp = $dir . '/' . $id . '.markup.' . bin2hex(random_bytes(6)) . '.tmp';
if (@file_put_contents($tmp, $meta) === false || !@rename($tmp, $dir . '/' . $id . '.markup.json')) {
    @unlink($tmp);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not write markup metadata']);
    exit;
}
// The plain sidecar stays for endpoints and scripts written against the first save contract.
$legacy = $dir . '/' . $id . '.markup.' . bin2hex(random_bytes(6)) . '.tmp';
if (@file_put_contents($legacy, $markup . "\n") !== false) @rename($legacy, $dir . '/' . $id . '.markup');
echo json_encode(['ok' => true, 'id' => $id, 'markup' => $markup, 'markupVersion' => 1, 'bytes' => $ok, 'saved' => date('c')]);
