<?php
/**
 * AuroraDocs revision history: database settings and the content tables the editor may use.
 * Used by revisions/index.php. Keep the password out of the web root and never commit it.
 */
return [
    // PDO DSN. MySQL example: 'mysql:host=127.0.0.1;dbname=site;charset=utf8mb4'
    // SQLite example (keep the file outside the web root): 'sqlite:/path/outside/docroot/site.sqlite'
    // The default uses the system temp folder so a demo server never serves the database file.
    'dsn' => getenv('AURORA_DB_DSN') ?: 'sqlite:' . sys_get_temp_dir() . '/aurora-revisions.sqlite',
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
];
