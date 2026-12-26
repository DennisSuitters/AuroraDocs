<?php
/**
 * AuroraDocs revision history: database settings and the content tables the editor may use.
 * Used by revisions/index.php. Keep the password out of the web root and never commit it.
 */

$defaultDsn = getenv('AURORA_DB_DSN');
if ($defaultDsn === false || $defaultDsn === '') {
    // A private directory per install, outside the project web root, so one demo server cannot
    // serve its database and local accounts cannot share or guess the file.
    $defaultDir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR
        . 'aurora-revisions-' . substr(hash('sha256', __DIR__), 0, 12);
    if (!is_dir($defaultDir)) {
        @mkdir($defaultDir, 0700, true);
    }
    @chmod($defaultDir, 0700);
    $defaultDsn = 'sqlite:' . $defaultDir . DIRECTORY_SEPARATOR . 'site.sqlite';
}

return [
    // PDO DSN. MySQL example: 'mysql:host=127.0.0.1;dbname=site;charset=utf8mb4'
    // SQLite example (keep the file outside the web root): 'sqlite:/path/outside/docroot/site.sqlite'
    // The default uses a private directory under the system temp folder (0700) and the database
    // file is set to 0600 by index.php. A SQLite file inside the project root is refused.
    'dsn' => $defaultDsn,
    'dbUser' => getenv('AURORA_DB_USER') ?: null,
    'dbPass' => getenv('AURORA_DB_PASS') ?: null,

    // Content tables and their columns that the editor is allowed to read and write.
    // The client's t and c must match an entry here, so a page cannot reach any other table.
    // Each table needs an id column (the value the page sends as id).
    'tables' => [
        'articles' => ['body', 'summary'],
        'pages'    => ['content'],
    ],

    // Revision table: one row per saved revision. Its rid column points at the content row's id.
    // Created automatically when missing (see the schema in index.php).
    'revisionTable' => 'aurora_revisions',

    // Most revisions kept per content cell (one table, one id, one column). Oldest dropped first.
    'max' => 20,

    // Largest accepted HTML, in bytes.
    'maxContentBytes' => 2 * 1024 * 1024,

    // Require a token in the X-Revisions-Token header or the 'token' field. Empty = off.
    'token' => getenv('AURORA_REVISIONS_TOKEN') ?: '',

    // Require a CSRF token on save and remove, in the X-Aurora-CSRF or X-Revisions-CSRF header
    // or the '_csrf' POST field. Empty = off. Read from AURORA_REVISIONS_CSRF by default.
    'csrfToken' => getenv('AURORA_REVISIONS_CSRF') ?: '',

    // Optional access callback. Called for every request after the database connects, as:
    //   function (string $action, string $table, string $column, int $id, PDO $pdo): bool
    // where $action is list, get, save or remove and $id is the content row id. Return false to
    // refuse with 403. Default null keeps the local demo running without a session. See
    // revisions/auth-example.php for a session and ownership example:
    //   require __DIR__ . '/auth-example.php';
    //   'authorize' => 'aurora_revisions_authorize',
    'authorize' => null,
];
