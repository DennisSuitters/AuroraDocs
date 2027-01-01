<?php
/**
 * Minimal PHP router that mounts the AuroraDocs backend adapter.
 *
 *   php -S 127.0.0.1:8113 examples/backend-adapter/router.php
 *   AURORA_BACKEND_DIR=/var/lib/aurora php -S 127.0.0.1:8113 examples/backend-adapter/router.php
 *   AURORA_BACKEND_CSRF=change-me ALLOWED_ORIGIN=http://127.0.0.1:8113 \
 *     php -S 127.0.0.1:8113 examples/backend-adapter/router.php
 *
 * The adapter handles /save, /revisions, /forms and /uploads. This example has no login: add
 * `authenticate` and `authorize` callbacks from your own session layer before exposing it;
 * see README.md and examples/production-backend/router.php for a full account example.
 */
declare(strict_types=1);

require_once __DIR__ . '/../../server/aurora-backend.php';

$storageDir = trim((string)getenv('AURORA_BACKEND_DIR'));
$csrfToken = trim((string)getenv('AURORA_BACKEND_CSRF'));
$allowedOrigin = rtrim(trim((string)getenv('ALLOWED_ORIGIN')), '/');

$backend = new AuroraBackend([
    'storageDir' => $storageDir !== '' ? $storageDir : null,
    'allowedOrigin' => $allowedOrigin !== '' ? $allowedOrigin : null,
    'csrf' => $csrfToken !== '' ? ['token' => $csrfToken] : null,
    // 'authenticate' => fn(array $request): ?array => lookupUser($request['headers'] ?? []),
    // 'authorize' => fn(string $action, array $user, array $context): bool => checkAccess($action, $user, $context),
]);

$backend->handleGlobals();
