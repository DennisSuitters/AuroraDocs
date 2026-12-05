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

// Read a saved document back with its sidecar. A save written before checksums existed is
// upgraded on read from the legacy `.markup` file, and the sidecar gains a checksum.
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['id'])) {
    $readId = preg_replace('/[^A-Za-z0-9_\-]/', '', (string)$_GET['id']);
    if ($readId === '') {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Missing id']);
        exit;
    }
    $readDir = __DIR__ . '/saved';
    $htmlFile = $readDir . '/' . $readId . '.html';
    if (!is_file($htmlFile)) {
        http_response_code(404);
        echo json_encode(['ok' => false, 'error' => 'Not found']);
        exit;
    }
    $savedHtml = (string)file_get_contents($htmlFile);
    $metaFile = $readDir . '/' . $readId . '.markup.json';
    $meta = is_file($metaFile) ? json_decode((string)file_get_contents($metaFile), true) : null;
    $migrated = false;
    if (!is_array($meta)) {
        $legacyFile = $readDir . '/' . $readId . '.markup';
        $legacyMarkup = is_file($legacyFile) ? strtolower(trim((string)file_get_contents($legacyFile))) : 'html';
        $meta = ['version' => 1, 'markup' => in_array($legacyMarkup, ['html', 'plain', 'email'], true) ? $legacyMarkup : 'html', 'saved' => null];
        $migrated = true;
    }
    $actual = 'sha256:' . hash('sha256', $savedHtml);
    header('ETag: "' . $actual . '"');
    if (isset($meta['checksum']) && $meta['checksum'] !== $actual) {
        http_response_code(409);
        echo json_encode(['ok' => false, 'id' => $readId, 'error' => 'Saved HTML does not match its metadata checksum']);
        exit;
    }
    if (!isset($meta['checksum'])) {
        $meta['checksum'] = $actual;
        $meta['checksumAlgorithm'] = 'sha256';
        $migrated = true;
        $tmpMeta = $metaFile . '.' . bin2hex(random_bytes(6)) . '.tmp';
        if (@file_put_contents($tmpMeta, json_encode($meta, JSON_UNESCAPED_SLASHES) . "\n") !== false) @rename($tmpMeta, $metaFile);
    }
    echo json_encode([
        'ok' => true, 'id' => $readId, 'html' => $savedHtml, 'markup' => $meta['markup'],
        'markupVersion' => (int)($meta['version'] ?? 1), 'saved' => $meta['saved'] ?? null,
        'checksum' => $actual, 'checksumValid' => true, 'migrated' => $migrated
    ]);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Use POST, or GET with an id']);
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

$dir = __DIR__ . '/saved';
if (!is_dir($dir)) @mkdir($dir, 0775, true);
$file = $dir . '/' . $id . '.html';

// Serialise the precondition check and the write per document, across PHP workers too. Without
// this, two requests carrying the same If-Match both read the old checksum and both write; the
// second one then silently replaces the first instead of seeing it and answering 412.
$lock = @fopen($dir . '/' . $id . '.lock', 'c');
if ($lock === false || !flock($lock, LOCK_EX)) {
    if ($lock !== false) fclose($lock);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not lock']);
    exit;
}

// If-Match preconditions, so two writers cannot silently replace each other.
$precondition = static function (string $value): string {
    $value = trim($value);
    if ($value === '') return '';
    if (stripos($value, 'W/') === 0) $value = substr($value, 2);
    return trim($value, '"');
};
$current = is_file($file) ? 'sha256:' . hash('sha256', (string)file_get_contents($file)) : null;
$expected = $precondition((string)($_SERVER['HTTP_IF_MATCH'] ?? ($_POST['expectedChecksum'] ?? '')));
$conflict = $expected !== '' && $expected !== $current;
if ($conflict) {
    flock($lock, LOCK_UN);
    fclose($lock);
    http_response_code(412);
    if ($current !== null) header('ETag: "' . $current . '"');
    echo json_encode(['ok' => false, 'id' => $id, 'error' => 'conflict', 'current' => $current]);
    exit;
}

// Server-side sanitising: the browser's copy never protects a direct POST.
$clean = aurora_sanitize_html($html);
$checksum = 'sha256:' . hash('sha256', $clean);
$ok = file_put_contents($file, $clean, LOCK_EX);
if ($ok === false) {
    flock($lock, LOCK_UN);
    fclose($lock);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not write']);
    exit;
}
$meta = json_encode(['version' => 1, 'markup' => $markup, 'saved' => date('c'), 'checksum' => $checksum, 'checksumAlgorithm' => 'sha256'], JSON_UNESCAPED_SLASHES) . "\n";
$tmp = $dir . '/' . $id . '.markup.' . bin2hex(random_bytes(6)) . '.tmp';
if (@file_put_contents($tmp, $meta) === false || !@rename($tmp, $dir . '/' . $id . '.markup.json')) {
    @unlink($tmp);
    flock($lock, LOCK_UN);
    fclose($lock);
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Could not write markup metadata']);
    exit;
}
// The plain sidecar stays for endpoints and scripts written against the first save contract.
$legacy = $dir . '/' . $id . '.markup.' . bin2hex(random_bytes(6)) . '.tmp';
if (@file_put_contents($legacy, $markup . "\n") !== false) @rename($legacy, $dir . '/' . $id . '.markup');
flock($lock, LOCK_UN);
fclose($lock);
header('ETag: "' . $checksum . '"');
echo json_encode(['ok' => true, 'id' => $id, 'markup' => $markup, 'markupVersion' => 1, 'bytes' => $ok, 'saved' => date('c'), 'checksum' => $checksum]);
