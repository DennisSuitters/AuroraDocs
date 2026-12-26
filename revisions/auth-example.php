<?php
/**
 * Example access callback for revisions/config.php.
 *
 * This file is not loaded by default. Include it from config.php and set
 *   'authorize' => 'aurora_revisions_authorize',
 * to require a signed-in user who owns the content row. Replace the ownership lookup with your
 * application's own query or policy; the callback is the place to enforce authentication,
 * ownership and per-table permissions before revisions/index.php reads or writes anything.
 */
declare(strict_types=1);

/**
 * @param string $action list, get, save or remove
 * @param string $table  one of the allowlisted content tables
 * @param string $column one of that table's allowlisted columns
 * @param int    $id     the content row id
 * @param PDO    $pdo    the connected database handle used by revisions/index.php
 */
function aurora_revisions_authorize(string $action, string $table, string $column, int $id, PDO $pdo): bool
{
    if (session_status() !== PHP_SESSION_ACTIVE && !@session_start()) {
        return false;
    }
    $user = $_SESSION['user'] ?? null;
    if (!is_array($user) || empty($user['id'])) {
        return false;
    }
    if (!in_array($action, ['list', 'get', 'save', 'remove'], true) || $id <= 0) {
        return false;
    }

    // Example ownership check: these content tables have an author_id column. Replace the table
    // list and owner column with your own schema. Only allowlisted identifiers reach this point.
    $owners = ['articles' => 'author_id', 'pages' => 'author_id'];
    $owner = $owners[$table] ?? null;
    if ($owner === null) {
        return false;
    }
    try {
        $st = $pdo->prepare("SELECT 1 FROM `{$table}` WHERE `id` = :id AND `{$owner}` = :uid");
        $st->execute([':id' => $id, ':uid' => (int)$user['id']]);
        return (bool)$st->fetchColumn();
    } catch (Throwable $e) {
        return false;
    }
}
