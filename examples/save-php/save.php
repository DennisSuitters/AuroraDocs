<?php
/**
 * AuroraDocs save endpoint, PHP, end to end.
 *
 * The editor POSTs multipart/form-data with `content` (HTML) and `id` (its options.id). JSON with
 * the same two fields is accepted too, so the endpoint can be called from a script. The HTML is
 * sanitised with the shipped reference sanitiser before anything is written: the browser's copy
 * never protects a direct POST.
 *
 * This is a runnable demo, not a production endpoint. It has no authentication and stores one file
 * per id under data/. Replace store_document() with your database, keep the sanitising step, and
 * add the session/CSRF checks your application already uses.
 *
 *   AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080            # from the project root
 *   open http://127.0.0.1:8080/examples/save-php/
 */
declare(strict_types=1);

// A PHP warning must never turn a JSON response into an HTML error page.
ini_set('display_errors', '0');

// Refuse every request unless the operator opts in, so copying this folder onto a server does not
// publish an open write endpoint by accident. See SECURITY-NOTES.md.
if (getenv('AURORA_DEMO_ENABLED') !== '1') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    echo json_encode(['ok' => false, 'error' => 'This demo endpoint is disabled. Set AURORA_DEMO_ENABLED=1 only for local use.'], JSON_UNESCAPED_SLASHES);
    exit;
}

const AURORA_MAX_BYTES = 2 * 1024 * 1024;
const AURORA_ID_PATTERN = '/^[A-Za-z0-9_-]{1,64}$/';

require __DIR__ . '/../../sanitizer/sanitize.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

/** Ends the request with one JSON object and never echoes request data. */
function aurora_fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Reads `content` and `id` from either a multipart/form-data POST (what editor.save() sends) or a
 * JSON body. Returns null when the input is not an object with both fields as strings.
 *
 * @return array{content: string, id: string}|null
 */
function aurora_read_input(): ?array
{
    $type = (string)($_SERVER['CONTENT_TYPE'] ?? '');
    if (stripos($type, 'application/json') === 0) {
        $raw = file_get_contents('php://input', false, null, 0, AURORA_MAX_BYTES + 1);
        if ($raw === false || $raw === '') {
            return null;
        }
        if (strlen($raw) > AURORA_MAX_BYTES) {
            aurora_fail(413, 'Content too large');
        }
        $body = json_decode($raw, true);
        if (!is_array($body) || !isset($body['content'], $body['id'])) {
            return null;
        }
        if (!is_string($body['content']) || !is_string($body['id'])) {
            return null;
        }
        return ['content' => $body['content'], 'id' => $body['id']];
    }

    // form-data and urlencoded both land in $_POST. Arrays are rejected rather than cast.
    if (!isset($_POST['content'], $_POST['id'])) {
        return null;
    }
    if (!is_string($_POST['content']) || !is_string($_POST['id'])) {
        return null;
    }
    return ['content' => $_POST['content'], 'id' => $_POST['id']];
}

/**
 * Writes the document atomically under data/<id>.html.
 *
 * One global lock serialises saves; the temp file plus rename means a reader never sees a
 * half-written document, and a crash leaves the previous version in place.
 */
function aurora_store_document(string $id, string $html): void
{
    $dir = __DIR__ . '/data';
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('The data directory could not be created');
    }
    // The tracked data/ folder arrives with the checkout's permissions; keep the store private
    // whether this call created it or not.
    @chmod($dir, 0700);

    $lock = fopen($dir . '/.lock', 'c');
    if ($lock === false) {
        throw new RuntimeException('The lock file could not be opened');
    }
    try {
        if (!flock($lock, LOCK_EX)) {
            throw new RuntimeException('The lock could not be taken');
        }
        $tmp = tempnam($dir, '.tmp-');
        if ($tmp === false) {
            throw new RuntimeException('A temporary file could not be created');
        }
        $written = file_put_contents($tmp, $html, LOCK_EX);
        if ($written === false) {
            @unlink($tmp);
            throw new RuntimeException('The document could not be written');
        }
        @chmod($tmp, 0600);
        if (!rename($tmp, $dir . '/' . $id . '.html')) {
            @unlink($tmp);
            throw new RuntimeException('The document could not be moved into place');
        }
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    aurora_fail(405, 'Use POST');
}

$declared = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($declared > AURORA_MAX_BYTES) {
    aurora_fail(413, 'Content too large');
}

$input = aurora_read_input();
if ($input === null) {
    aurora_fail(400, 'Expected form data or JSON with content and id fields');
}

$id = $input['id'];
if (preg_match(AURORA_ID_PATTERN, $id) !== 1) {
    aurora_fail(400, 'The id may use A-Z, a-z, 0-9, _ and - only, up to 64 characters');
}

$html = $input['content'];
if (strlen($html) > AURORA_MAX_BYTES) {
    aurora_fail(413, 'Content too large');
}

$clean = aurora_sanitize_html($html);
if (strlen($clean) > AURORA_MAX_BYTES) {
    aurora_fail(413, 'Content too large after sanitising');
}

try {
    aurora_store_document($id, $clean);
} catch (Throwable $error) {
    // Log for the developer; say nothing specific to the client.
    error_log('aurora save-php: ' . $error->getMessage());
    aurora_fail(500, 'Could not store the document');
}

echo json_encode([
    'ok' => true,
    'id' => $id,
    'bytes' => strlen($clean),
    'saved' => gmdate('c'),
], JSON_UNESCAPED_SLASHES);
