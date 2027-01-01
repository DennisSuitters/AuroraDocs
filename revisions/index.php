<?php
/**
 * AuroraDocs revision history endpoint (PHP + PDO).
 *
 * The browser plugin POSTs these fields (multipart or form-encoded):
 *   id  the row id in the content table, set when the page loads
 *   t   the content table name, for example 'articles'
 *   c   the content column name, for example 'body'
 *   da  for 'save': the revision HTML.
 *       for 'get' and 'remove': the revision's id (the id in the revisions table).
 *       for 'list': empty.
 *   dd  for 'save': the CMS data beside the HTML, as a JSON object of 'cms.' keys. Optional.
 *   label for 'save': an optional plain-text label (max 200 bytes); when empty the save time is used.
 *   author for 'save': an optional plain-text author name (max 120 bytes).
 *   a   the action: 'list', 'get', 'save' or 'remove'.
 *
 * The dd and author columns are created on first use and added to an older revisions table
 * automatically. A row saved before dd existed returns no dd, so the browser restores its HTML only.
 *
 * Revisions are stored in the revisions table. Its rid column holds the content row's id,
 * so a revision points back to the content row it belongs to. Its own id is the value used
 * by 'get' and 'remove'. Labels fall back to the save time when the client sends none.
 *
 * Responses are JSON: {ok: true, ...} or {ok: false, error: "..."}.
 */
declare(strict_types=1);

require_once __DIR__ . '/../sanitizer/sanitize.php';
require_once __DIR__ . '/../server/demo-auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'");
header('Cache-Control: no-store');

function rv_fail(string $message, int $status = 400): void {
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $message]);
    exit;
}

function rv_ok(array $data): void {
    echo json_encode(['ok' => true] + $data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

// A demo endpoint: it refuses to run unless the operator opts in (global or per endpoint flag), so
// deploying the folder does not publish an open history API. It also only accepts loopback
// connections unless AURORA_DEMO_ALLOW_REMOTE=1 is set.
if (getenv('AURORA_DEMO_ENABLED') !== '1' && getenv('AURORA_DEMO_REVISIONS') !== '1') {
    rv_fail('This demo endpoint is disabled. Set AURORA_DEMO_REVISIONS=1 or AURORA_DEMO_ENABLED=1 only for local use. See SECURITY-NOTES.md.', 403);
}

$remote = (string)($_SERVER['REMOTE_ADDR'] ?? '');
if (!in_array($remote, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true) && getenv('AURORA_DEMO_ALLOW_REMOTE') !== '1') {
    rv_fail('This demo endpoint accepts loopback requests only. Set AURORA_DEMO_ALLOW_REMOTE=1 only behind your own access checks.', 403);
}

// Shared login, logout and session routes (?action=login|logout|session). They are guarded by
// the demo gate and loopback rule above and by their own Origin/Sec-Fetch-Site check.
if (aurora_auth_handle_route()) exit;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    rv_fail('Use POST', 405);
}

$configFile = getenv('AURORA_REVISIONS_CONFIG');
if (!is_string($configFile) || $configFile === '') {
    $configFile = __DIR__ . '/config.php';
}
$cfg = require $configFile;
if (!is_array($cfg)) {
    rv_fail('Invalid revisions config.', 500);
}

// Same-origin guard: a present foreign Origin and a cross-site Fetch Metadata header are refused.
$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
if ($origin !== '') {
    $allowedOrigin = trim((string)getenv('ALLOWED_ORIGIN'));
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $expectedOrigin = $allowedOrigin !== '' ? $allowedOrigin : $scheme . '://' . (string)($_SERVER['HTTP_HOST'] ?? '127.0.0.1');
    if (strcasecmp(rtrim($origin, '/'), rtrim($expectedOrigin, '/')) !== 0) {
        rv_fail('Origin is not allowed.', 403);
    }
}
if (strcasecmp((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? ''), 'cross-site') === 0) {
    rv_fail('Cross-site request refused.', 403);
}

// Optional shared token check (for scripted clients, not a substitute for user access control).
$token = isset($cfg['token']) ? (string)$cfg['token'] : '';
if ($token !== '') {
    $sent = $_SERVER['HTTP_X_REVISIONS_TOKEN'] ?? ($_POST['token'] ?? '');
    if (!is_string($sent) || !hash_equals($token, $sent)) {
        rv_fail('Invalid token.', 403);
    }
}

// Opt-in session authentication and per-table ownership. Enabling requireAuth or any
// ownerColumns entry requires a signed-in session from server/demo-auth.php.
$ownerColumns = isset($cfg['ownerColumns']) && is_array($cfg['ownerColumns']) ? $cfg['ownerColumns'] : [];
$requireAuth = !empty($cfg['requireAuth']) || count($ownerColumns) > 0;
$authUser = null;
if ($requireAuth) {
    $authUser = aurora_auth_require_login();
}

/**
 * Revisions share the project's allowlist sanitiser rather than a second regex pass, so a form
 * saved by the forms plugin keeps its labelled controls and still loses scripts, handlers and
 * unsafe URLs. The shared policy also keeps a revision identical to the document it came from.
 */
function rv_sanitise(string $html): string {
    return aurora_sanitize_html($html);
}

function rv_ident(string $name): bool {
    return (bool)preg_match('/^[A-Za-z_][A-Za-z0-9_]{0,63}$/', $name);
}

/** Resolves a SQLite DSN to a normalised path, or null for a non-SQLite/in-memory DSN. */
function rv_sqlite_path(string $dsn): ?string {
    if (strncasecmp($dsn, 'sqlite:', 7) !== 0) {
        return null;
    }
    $raw = substr($dsn, 7);
    if ($raw === '' || $raw === ':memory:') {
        return null;
    }
    if (!preg_match('/^(?:[A-Za-z]:[\\\\\/]|\/)/', $raw)) {
        $raw = (string)getcwd() . DIRECTORY_SEPARATOR . $raw;
    }
    $dir = realpath(dirname($raw));
    $path = ($dir === false ? dirname($raw) : $dir) . DIRECTORY_SEPARATOR . basename($raw);
    $real = realpath($path);
    return $real !== false ? $real : $path;
}

function rv_path_inside(string $path, string $root): bool {
    $root = rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR;
    $prefix = strlen($root);
    return strlen($path) >= $prefix && strncmp($path, $root, $prefix) === 0;
}

$id = (string)($_POST['id'] ?? '');
$t = (string)($_POST['t'] ?? '');
$c = (string)($_POST['c'] ?? '');
$da = (string)($_POST['da'] ?? '');
$dd = (string)($_POST['dd'] ?? '');
$label = trim((string)($_POST['label'] ?? ''));
$author = trim((string)($_POST['author'] ?? ''));
$a = (string)($_POST['a'] ?? '');

// The content row id: digits only.
if (!preg_match('/^[0-9]{1,18}$/', $id) || (int)$id <= 0) {
    rv_fail('Invalid id.');
}
$contentId = (int)$id;

// Table and column must be in the allowlist from config.php. They are never used as raw SQL input.
if (!isset($cfg['tables'][$t]) || !rv_ident($t)) {
    rv_fail('Unknown table.');
}
if (!in_array($c, $cfg['tables'][$t], true) || !rv_ident($c)) {
    rv_fail('Unknown column for this table.');
}

if (!in_array($a, ['list', 'get', 'save', 'remove'], true)) {
    rv_fail('Unknown or missing action (a).');
}

// CSRF token for state-changing requests, when configured. With a session required, the
// per-session CSRF token from server/demo-auth.php is checked as well.
$csrfToken = isset($cfg['csrfToken']) ? (string)$cfg['csrfToken'] : '';
if ($csrfToken !== '' && ($a === 'save' || $a === 'remove')) {
    $sentCsrf = $_SERVER['HTTP_X_AURORA_CSRF'] ?? $_SERVER['HTTP_X_REVISIONS_CSRF'] ?? ($_POST['_csrf'] ?? '');
    if (!is_string($sentCsrf) || !hash_equals($csrfToken, $sentCsrf)) {
        rv_fail('Invalid CSRF token.', 403);
    }
}
if ($requireAuth && ($a === 'save' || $a === 'remove')) {
    aurora_auth_require_csrf();
}

// For get and remove, da holds the revision's id.
$revId = 0;
if ($a === 'get' || $a === 'remove') {
    if (!preg_match('/^[0-9]{1,18}$/', $da) || (int)$da <= 0) {
        rv_fail('Invalid revision id in da.');
    }
    $revId = (int)$da;
}

if ($a === 'save') {
    if ($da === '') {
        rv_fail('Missing HTML in da.');
    }
    if (strlen($da) > $cfg['maxContentBytes']) {
        rv_fail('Content too large.', 413);
    }
    if (strlen($dd) > 262144) {
        rv_fail('Revision data too large.', 413);
    }
    if (strlen($label) > 200 || preg_match('/[\x00-\x1F\x7F]/', $label)) {
        rv_fail('Invalid label.', 400);
    }
    if (strlen($author) > 120 || preg_match('/[\x00-\x1F\x7F]/', $author)) {
        rv_fail('Invalid author.', 400);
    }
    if ($dd !== '') {
        $decoded = json_decode($dd, true);
        if (!is_array($decoded)) {
            rv_fail('Invalid revision data in dd.');
        }
        foreach (array_keys($decoded) as $key) {
            if (!is_string($key) || strpos($key, 'cms.') !== 0) {
                rv_fail('Revision data may only hold cms. keys.');
            }
        }
    }
}

$sqlitePath = rv_sqlite_path((string)$cfg['dsn']);
$projectRoot = realpath(__DIR__ . '/..');
if ($sqlitePath !== null && $projectRoot !== false && rv_path_inside($sqlitePath, $projectRoot)) {
    rv_fail('The SQLite database must be outside the project web root. Set dsn or AURORA_DB_DSN to a path outside it.', 500);
}

try {
    $pdo = new PDO($cfg['dsn'], $cfg['dbUser'], $cfg['dbPass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
} catch (PDOException $e) {
    error_log('AuroraDocs revisions: connection failed: ' . $e->getMessage());
    rv_fail('Database unavailable.', 500);
}
if ($sqlitePath !== null) {
    @chmod($sqlitePath, 0600);
}

// Access callback: the host application decides whether this user may act on this content row.
// It gets the connected PDO handle and, as a sixth argument, the signed-in user (or null when
// auth is off). Older callbacks that take five arguments keep working.
$authorize = $cfg['authorize'] ?? null;
if ($authorize !== null) {
    if (!is_callable($authorize)) {
        rv_fail('Invalid authorize callback in config.', 500);
    }
    try {
        $allowed = $authorize($a, $t, $c, $contentId, $pdo, $authUser);
    } catch (Throwable $e) {
        error_log('AuroraDocs revisions: authorize failed: ' . $e->getMessage());
        rv_fail('Not allowed.', 403);
    }
    if (!$allowed) {
        rv_fail('Not allowed.', 403);
    }
}

// Built-in ownership check: when the table declares an owner column, the signed-in user's id
// must match the content row before any revision can be listed, read, saved or removed.
if (isset($ownerColumns[$t])) {
    $ownerColumn = (string)$ownerColumns[$t];
    if (!rv_ident($ownerColumn)) {
        rv_fail('Invalid ownerColumns value in config.', 500);
    }
    if ($authUser === null) {
        rv_fail('Not allowed.', 403);
    }
    try {
        $st = $pdo->prepare("SELECT 1 FROM {$t} WHERE id = :id AND {$ownerColumn} = :uid");
        $st->execute([':id' => $contentId, ':uid' => (string)$authUser['id']]);
        if (!$st->fetchColumn()) {
            rv_fail('Not allowed.', 403);
        }
    } catch (Throwable $e) {
        error_log('AuroraDocs revisions: owner lookup failed: ' . $e->getMessage());
        rv_fail('Not allowed.', 403);
    }
}

$rt = $cfg['revisionTable'];
if (!rv_ident($rt)) {
    rv_fail('Invalid revisionTable name in config.', 500);
}

// Create the revisions table on first use. The DDL depends on the database driver.
$driver = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
try {
    if ($driver === 'mysql') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS {$rt} (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            rid BIGINT UNSIGNED NOT NULL,
            t VARCHAR(100) NOT NULL,
            c VARCHAR(100) NOT NULL,
            label VARCHAR(200) NOT NULL,
            author VARCHAR(120) NOT NULL DEFAULT '',
            da LONGTEXT NOT NULL,
            dd LONGTEXT NULL,
            created_at INT UNSIGNED NOT NULL,
            KEY idx_{$rt}_ref (rid, t, c, id)
        ) DEFAULT CHARSET=utf8mb4");
    } elseif ($driver === 'sqlite') {
        $pdo->exec("CREATE TABLE IF NOT EXISTS {$rt} (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            rid INTEGER NOT NULL,
            t VARCHAR(100) NOT NULL,
            c VARCHAR(100) NOT NULL,
            label VARCHAR(200) NOT NULL,
            author VARCHAR(120) NOT NULL DEFAULT '',
            da TEXT NOT NULL,
            dd TEXT NULL,
            created_at INTEGER NOT NULL
        )");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_{$rt}_ref ON {$rt} (rid, t, c, id)");
    } else {
        rv_fail('Unsupported database driver: use MySQL or SQLite.', 500);
    }
} catch (PDOException $e) {
    error_log('AuroraDocs revisions: schema failed: ' . $e->getMessage());
    rv_fail('Could not prepare the revisions table.', 500);
}

/** True when the revisions table has the named column. Older installs may lack dd or author. */
function rv_has_column(PDO $pdo, string $driver, string $table, string $column): bool {
    if (!rv_ident($table) || !rv_ident($column)) return false;
    try {
        if ($driver === 'sqlite') {
            $st = $pdo->query("PRAGMA table_info({$table})");
            foreach ($st->fetchAll() as $row) {
                if (isset($row['name']) && $row['name'] === $column) return true;
            }
            return false;
        }
        $st = $pdo->query("SHOW COLUMNS FROM {$table} LIKE '{$column}'");
        return (bool)$st->fetch();
    } catch (Throwable $e) {
        return false;
    }
}

/** Adds a missing column in place, so an older table keeps its rows. */
function rv_ensure_column(PDO $pdo, string $driver, string $table, string $column, string $ddl): bool {
    if (rv_has_column($pdo, $driver, $table, $column)) return true;
    try {
        $pdo->exec("ALTER TABLE {$table} ADD COLUMN {$ddl}");
        return true;
    } catch (PDOException $e) {
        // A concurrent request may have added it; re-check before falling back to fewer columns.
        return rv_has_column($pdo, $driver, $table, $column);
    }
}

// dd and author are optional, so a table that cannot gain them keeps working.
$hasDd = rv_ensure_column($pdo, $driver, $rt, 'dd', 'dd ' . ($driver === 'mysql' ? 'LONGTEXT NULL' : 'TEXT NULL'));
$hasAuthor = rv_ensure_column($pdo, $driver, $rt, 'author', "author VARCHAR(120) NOT NULL DEFAULT ''");

/** The content row must exist, so revisions are only kept for real content. */
function rv_content_exists(PDO $pdo, string $table, int $contentId): bool {
    $st = $pdo->prepare("SELECT 1 FROM {$table} WHERE id = :id LIMIT 1");
    $st->execute([':id' => $contentId]);
    return (bool)$st->fetchColumn();
}

/** The revisions for one content cell, newest first, without the HTML. */
function rv_list(PDO $pdo, string $rt, int $contentId, string $t, string $c, bool $hasAuthor): array {
    $st = $pdo->prepare("SELECT id, label, " . ($hasAuthor ? 'author, ' : '') . "created_at FROM {$rt} WHERE rid = :cid AND t = :t AND c = :c ORDER BY id DESC");
    $st->execute([':cid' => $contentId, ':t' => $t, ':c' => $c]);
    return array_map(function ($r) use ($hasAuthor) {
        return [
            'id' => (int)$r['id'],
            'label' => (string)$r['label'],
            'author' => $hasAuthor ? (string)($r['author'] ?? '') : '',
            'at' => (int)$r['created_at'] * 1000,
        ];
    }, $st->fetchAll());
}

if (!rv_content_exists($pdo, $t, $contentId)) {
    rv_fail('Content row not found.', 404);
}

switch ($a) {
    case 'list':
        rv_ok(['revisions' => rv_list($pdo, $rt, $contentId, $t, $c, $hasAuthor)]);

    case 'get':
        $st = $pdo->prepare("SELECT id, label, " . ($hasAuthor ? 'author, ' : '') . "da, " . ($hasDd ? 'dd, ' : '') . "created_at FROM {$rt} WHERE id = :rev AND rid = :cid AND t = :t AND c = :c");
        $st->execute([':rev' => $revId, ':cid' => $contentId, ':t' => $t, ':c' => $c]);
        $row = $st->fetch();
        if (!$row) {
            rv_fail('Revision not found.', 404);
        }
        $out = [
            'id' => (int)$row['id'],
            'label' => (string)$row['label'],
            'author' => $hasAuthor ? (string)($row['author'] ?? '') : '',
            'at' => (int)$row['created_at'] * 1000,
            'da' => (string)$row['da'],
        ];
        if ($hasDd && isset($row['dd']) && $row['dd'] !== null && $row['dd'] !== '') {
            $out['dd'] = (string)$row['dd'];
        }
        rv_ok($out);

    case 'save':
        $saveLabel = $label === '' ? gmdate('Y-m-d H:i') : $label;
        $clean = rv_sanitise($da);

        $pdo->beginTransaction();
        try {
            $cols = 'rid, t, c, label, ' . ($hasAuthor ? 'author, ' : '') . 'da, created_at' . ($hasDd ? ', dd' : '');
            $vals = ':cid, :t, :c, :label, ' . ($hasAuthor ? ':author, ' : '') . ':da, :at' . ($hasDd ? ', :dd' : '');
            $st = $pdo->prepare("INSERT INTO {$rt} ({$cols}) VALUES ({$vals})");
            $params = [
                ':cid' => $contentId, ':t' => $t, ':c' => $c,
                ':label' => $saveLabel,
                ':da' => $clean, ':at' => time(),
            ];
            if ($hasAuthor) {
                $params[':author'] = $author;
            }
            if ($hasDd) {
                $params[':dd'] = $dd === '' ? null : $dd;
            }
            $st->execute($params);
            $newId = (int)$pdo->lastInsertId();

            // Keep only the newest 'max' revisions for this content cell.
            $st = $pdo->prepare("DELETE FROM {$rt} WHERE rid = :cid AND t = :t AND c = :c AND id NOT IN (
                SELECT id FROM (SELECT id FROM {$rt} WHERE rid = :cid2 AND t = :t2 AND c = :c2 ORDER BY id DESC LIMIT :lim) AS keep)");
            $st->bindValue(':cid', $contentId, PDO::PARAM_INT);
            $st->bindValue(':t', $t);
            $st->bindValue(':c', $c);
            $st->bindValue(':cid2', $contentId, PDO::PARAM_INT);
            $st->bindValue(':t2', $t);
            $st->bindValue(':c2', $c);
            $st->bindValue(':lim', (int)$cfg['max'], PDO::PARAM_INT);
            $st->execute();
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            error_log('AuroraDocs revisions: save failed: ' . $e->getMessage());
            rv_fail('Could not save.', 500);
        }
        rv_ok(['id' => $newId, 'label' => $saveLabel, 'author' => $hasAuthor ? $author : '', 'revisions' => rv_list($pdo, $rt, $contentId, $t, $c, $hasAuthor)]);

    case 'remove':
        $st = $pdo->prepare("DELETE FROM {$rt} WHERE id = :rev AND rid = :cid AND t = :t AND c = :c");
        $st->execute([':rev' => $revId, ':cid' => $contentId, ':t' => $t, ':c' => $c]);
        rv_ok(['removed' => $st->rowCount() > 0, 'revisions' => rv_list($pdo, $rt, $contentId, $t, $c, $hasAuthor)]);
}
