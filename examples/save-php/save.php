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
 * per id in a directory outside the project web root (see common.php). Replace
 * aurora_store_document() in common.php with your database, keep the sanitising step, and add the
 * session/CSRF checks your application already uses.
 *
 *   AURORA_DEMO_ENABLED=1 php -S 127.0.0.1:8080            # from the project root
 *   # or: AURORA_DEMO_SAVE_PHP=1 php -S 127.0.0.1:8080
 *   open http://127.0.0.1:8080/examples/save-php/
 */
declare(strict_types=1);

require __DIR__ . '/common.php';
require __DIR__ . '/../../sanitizer/sanitize.php';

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

aurora_guard_request(true);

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

try {
    $storageDir = aurora_prepare_storage_dir();
} catch (Throwable $error) {
    error_log('aurora save-php: ' . $error->getMessage());
    aurora_fail(500, 'Storage configuration error: ' . $error->getMessage());
}

$clean = aurora_sanitize_html($html);
if (strlen($clean) > AURORA_MAX_BYTES) {
    aurora_fail(413, 'Content too large after sanitising');
}

$policy = aurora_sanitize_policy_info();
$meta = [
    'version' => 1,
    'markup' => 'html',
    'saved' => gmdate('c'),
    'checksum' => 'sha256:' . hash('sha256', $clean),
    'checksumAlgorithm' => 'sha256',
    'policyVersion' => $policy['version'],
    'policyHash' => $policy['hash'],
];
try {
    aurora_store_document($id, $clean, $storageDir, $meta);
} catch (Throwable $error) {
    // Log for the developer; say nothing specific to the client.
    error_log('aurora save-php: ' . $error->getMessage());
    aurora_fail(500, 'Could not store the document');
}

aurora_json([
    'ok' => true,
    'id' => $id,
    'bytes' => strlen($clean),
    'saved' => gmdate('c'),
]);
