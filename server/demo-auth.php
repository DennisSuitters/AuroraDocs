<?php
/**
 * Shared session authentication for the demo PHP endpoints (filemanager/save.php and
 * revisions/index.php).
 *
 * This is a small, framework-free helper. It is opt-in: an endpoint keeps its current demo
 * behaviour until its require-auth flag is set. When it is set, the endpoint needs a signed-in
 * session, a per-session CSRF token on writes and an isolated storage area or ownership rule.
 *
 * Configuration comes from a PHP file named by AURORA_AUTH_CONFIG (returning an array) and/or the
 * AURORA_AUTH_USERS JSON environment variable. Both use this user map:
 *
 *   'users' => [
 *       'alice' => [
 *           'id' => 1,                               // stable owner id (string or int)
 *           'name' => 'Alice',                       // display name (optional)
 *           'role' => 'editor',                      // optional
 *           'password' => password_hash('secret', PASSWORD_DEFAULT)
 *       ]
 *   ],
 *   'loginRateLimit' => 10,   // failed attempts per IP and username in the window
 *   'loginRateWindow' => 60   // seconds
 *
 * AURORA_AUTH_USERS is a JSON object in the same shape, for example:
 *
 *   AURORA_AUTH_USERS='{"alice":"$2y$10$..."}'
 *
 * Values may be a password_hash() string or an object with a `password` (or `hash`) key. Plain
 * passwords are refused so a copied demo cannot store them by accident.
 *
 * Routes added to both endpoints (after the demo gate and loopback check):
 *
 *   POST ?action=login    JSON or form fields username and password; answers {ok, user, csrfToken}
 *   POST ?action=logout   needs the session and X-Aurora-CSRF (or _csrf); clears the session
 *   GET  ?action=session  answers {ok, authenticated, user, csrfToken}
 *
 * Failed logins are limited per client address and username in a private temp folder. Password
 * checks use password_verify() and a dummy hash for unknown names, so a missing account does not
 * answer faster than a wrong password.
 */
declare(strict_types=1);

/** Sends a JSON response and exits. */
function aurora_auth_json(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

/** True when the request came over HTTPS (directly, or through X-Forwarded-Proto only when
 *  AURORA_AUTH_TRUST_PROXY=1 marks the reverse proxy as trusted). */
function aurora_auth_is_https(): bool
{
    if (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off') return true;
    if (getenv('AURORA_AUTH_TRUST_PROXY') !== '1') return false;
    $proto = trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]);
    return strtolower($proto) === 'https';
}

/** Private folder for this installation's session files and login counters. The key is the
 *  install path only, never the request Host, so a changed Host header cannot split sessions or
 *  bypass the login limit. */
function aurora_auth_storage_dir(string $kind): string
{
    $dir = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $kind . '-'
        . substr(hash('sha256', realpath(__DIR__) ?: __DIR__), 0, 12);
    if (!is_dir($dir)) {
        @mkdir($dir, 0700, true);
    }
    @chmod($dir, 0700);
    return $dir;
}

/** Starts the demo session with a private save path and hardened cookie flags. */
function aurora_auth_start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $save = aurora_auth_storage_dir('aurora-auth-sessions');
    if (is_dir($save) && is_writable($save)) {
        session_save_path($save);
    }
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    ini_set('session.cookie_samesite', 'Lax');
    ini_set('session.cookie_secure', aurora_auth_is_https() ? '1' : '0');
    ini_set('session.gc_maxlifetime', '28800');
    session_name('aurora_auth');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => aurora_auth_is_https(),
    ]);
    session_start();
}

/** Reads the auth configuration (config file plus AURORA_AUTH_USERS) and validates hashes. */
function aurora_auth_config(): array
{
    $raw = [];
    $file = getenv('AURORA_AUTH_CONFIG');
    if (is_string($file) && $file !== '') {
        if (!is_file($file)) {
            aurora_auth_json(500, ['ok' => false, 'error' => 'Auth config file not found']);
        }
        $loaded = require $file;
        if (!is_array($loaded)) {
            aurora_auth_json(500, ['ok' => false, 'error' => 'Invalid auth config file']);
        }
        $raw = $loaded;
    }
    $users = is_array($raw['users'] ?? null) ? $raw['users'] : [];
    $envUsers = getenv('AURORA_AUTH_USERS');
    if (is_string($envUsers) && trim($envUsers) !== '') {
        $decoded = json_decode($envUsers, true);
        if (!is_array($decoded)) {
            aurora_auth_json(500, ['ok' => false, 'error' => 'AURORA_AUTH_USERS is not valid JSON']);
        }
        $users = array_merge($users, $decoded);
    }
    $normal = [];
    foreach ($users as $username => $entry) {
        if (!is_string($username) || $username === '' || strlen($username) > 120) continue;
        if (is_string($entry)) {
            $entry = ['password' => $entry];
        }
        if (!is_array($entry)) continue;
        $hash = (string)($entry['password'] ?? ($entry['hash'] ?? ''));
        $info = $hash !== '' ? password_get_info($hash) : [];
        if (empty($info['algo']) || $info['algo'] === 'unknown') {
            aurora_auth_json(500, ['ok' => false, 'error' => 'A user password must be a password_hash() value']);
        }
        $id = $entry['id'] ?? $username;
        if (!is_int($id) && !is_string($id)) continue;
        $id = trim((string)$id);
        if ($id === '' || strlen($id) > 120) continue;
        $normal[$username] = [
            'id' => $id,
            'name' => (string)($entry['name'] ?? $username),
            'role' => (string)($entry['role'] ?? 'editor'),
            'password' => $hash,
        ];
    }
    $limit = $raw['loginRateLimit'] ?? (getenv('AURORA_AUTH_LOGIN_LIMIT') ?: 10);
    $window = $raw['loginRateWindow'] ?? (getenv('AURORA_AUTH_LOGIN_WINDOW') ?: 60);
    return [
        'users' => $normal,
        'requireAuth' => !empty($raw['requireAuth']),
        'loginRateLimit' => max(1, (int)$limit),
        'loginRateWindow' => max(1, (int)$window),
    ];
}

/** True when an endpoint's require-auth environment flag or config option is set. */
function aurora_auth_required(string $envFlag, bool $configFlag = false): bool
{
    if ($configFlag) return true;
    if (getenv('AURORA_AUTH_REQUIRED') === '1') return true;
    return getenv($envFlag) === '1';
}

/** The signed-in user as ['id', 'name', 'role'], or null. */
function aurora_auth_user(): ?array
{
    aurora_auth_start_session();
    $user = $_SESSION['aurora_auth_user'] ?? null;
    if (!is_array($user) || !isset($user['id']) || (string)$user['id'] === '') return null;
    return [
        'id' => (string)$user['id'],
        'name' => (string)($user['name'] ?? $user['id']),
        'role' => (string)($user['role'] ?? 'editor'),
    ];
}

/** A filesystem-safe key for the signed-in user's storage area. */
function aurora_auth_owner_key(array $user): string
{
    $key = preg_replace('/[^A-Za-z0-9_\-]/', '_', (string)($user['id'] ?? ''));
    if ($key === '' || $key === null) $key = 'user';
    return substr($key, 0, 80);
}

/** Returns the per-session CSRF token, creating it on first use. */
function aurora_auth_csrf_token(): string
{
    aurora_auth_start_session();
    if (empty($_SESSION['aurora_auth_csrf']) || !is_string($_SESSION['aurora_auth_csrf'])) {
        $_SESSION['aurora_auth_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['aurora_auth_csrf'];
}

/** Sends 401 and exits unless a session user is signed in. Returns the user. */
function aurora_auth_require_login(): array
{
    $user = aurora_auth_user();
    if ($user === null) {
        aurora_auth_json(401, ['ok' => false, 'error' => 'Login required']);
    }
    return $user;
}

/** Sends 403 and exits unless the request carries the session CSRF token. */
function aurora_auth_require_csrf(): void
{
    $expected = aurora_auth_csrf_token();
    $sent = $_SERVER['HTTP_X_AURORA_CSRF'] ?? $_SERVER['HTTP_X_REVISIONS_CSRF'] ?? ($_POST['_csrf'] ?? '');
    if (!is_string($sent) || $sent === '' || !hash_equals($expected, $sent)) {
        aurora_auth_json(403, ['ok' => false, 'error' => 'CSRF token is missing or invalid']);
    }
}

/** True when a present Origin and the Fetch Metadata header allow this write. */
function aurora_auth_same_origin(): bool
{
    if (strcasecmp((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? ''), 'cross-site') === 0) return false;
    $origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin === '') return true;
    $allowed = trim((string)getenv('ALLOWED_ORIGIN'));
    $scheme = aurora_auth_is_https() ? 'https' : 'http';
    $expected = $allowed !== '' ? $allowed : $scheme . '://' . (string)($_SERVER['HTTP_HOST'] ?? '127.0.0.1');
    return strcasecmp(rtrim($origin, '/'), rtrim($expected, '/')) === 0;
}

/** Parses the login body as JSON when it is JSON, otherwise from the form fields. */
function aurora_auth_input(): array
{
    $type = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
    if (strpos($type, 'application/json') !== false) {
        $raw = (string)file_get_contents('php://input');
        if (strlen($raw) > 16384) aurora_auth_json(413, ['ok' => false, 'error' => 'Body too large']);
        $data = json_decode($raw, true);
        return is_array($data) ? $data : [];
    }
    return $_POST;
}

/** Client address for the login rate limit. */
function aurora_auth_client_ip(): string
{
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown');
    return substr($ip, 0, 80);
}

/** The rate-limit counter file for an IP and username pair. */
function aurora_auth_rate_file(string $username): string
{
    $dir = aurora_auth_storage_dir('aurora-auth-logins');
    $key = hash('sha256', aurora_auth_client_ip() . "\0" . strtolower($username));
    return $dir . DIRECTORY_SEPARATOR . $key . '.json';
}

/** Returns the seconds to wait when a login is rate-limited, or 0 when it may proceed. */
function aurora_auth_rate_wait(string $username, array $cfg): int
{
    $file = aurora_auth_rate_file($username);
    if (!is_file($file)) return 0;
    $fh = @fopen($file, 'c+');
    if ($fh === false) return 0;
    $recent = [];
    if (flock($fh, LOCK_SH)) {
        $data = json_decode((string)stream_get_contents($fh), true);
        if (is_array($data)) {
            $cutoff = time() - $cfg['loginRateWindow'];
            $recent = array_values(array_filter($data, static function ($at) use ($cutoff) {
                return is_int($at) && $at > $cutoff;
            }));
        }
        flock($fh, LOCK_UN);
    }
    fclose($fh);
    if (count($recent) < $cfg['loginRateLimit']) return 0;
    $oldest = min($recent);
    return max(1, $oldest + $cfg['loginRateWindow'] - time());
}

/** Records one failed login attempt. */
function aurora_auth_rate_record(string $username, array $cfg): void
{
    $file = aurora_auth_rate_file($username);
    $fh = @fopen($file, 'c+');
    if ($fh === false) return;
    if (flock($fh, LOCK_EX)) {
        $data = json_decode((string)stream_get_contents($fh), true);
        $cutoff = time() - $cfg['loginRateWindow'];
        $recent = is_array($data) ? array_values(array_filter($data, static function ($at) use ($cutoff) {
            return is_int($at) && $at > $cutoff;
        })) : [];
        $recent[] = time();
        if (count($recent) > $cfg['loginRateLimit'] * 4) {
            $recent = array_slice($recent, -($cfg['loginRateLimit'] * 4));
        }
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($recent));
        fflush($fh);
        flock($fh, LOCK_UN);
    }
    fclose($fh);
    @chmod($file, 0600);
}

/** Clears the failed-login counter after a successful sign-in. */
function aurora_auth_rate_clear(string $username): void
{
    $file = aurora_auth_rate_file($username);
    if (is_file($file)) @unlink($file);
}

/** Signs a user in and rotates the session id and CSRF token. */
function aurora_auth_login(string $username, array $entry): array
{
    aurora_auth_start_session();
    @session_regenerate_id(true);
    $user = [
        'id' => (string)$entry['id'],
        'name' => (string)$entry['name'],
        'role' => (string)$entry['role'],
    ];
    $_SESSION['aurora_auth_user'] = $user;
    unset($_SESSION['aurora_auth_csrf']);
    return ['user' => $user, 'csrfToken' => aurora_auth_csrf_token()];
}

/** Ends the session and expires the cookie. */
function aurora_auth_logout(): void
{
    aurora_auth_start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 42000,
            'path' => $params['path'] ?? '/',
            'httponly' => true,
            'samesite' => 'Lax',
            'secure' => (bool)($params['secure'] ?? false),
        ]);
    }
    session_destroy();
}

/**
 * Handles the shared ?action=login|logout|session routes. Returns true after it has answered
 * (the caller exits); false when this is an ordinary endpoint request.
 */
function aurora_auth_handle_route(): bool
{
    if (!isset($_GET['action']) || !is_string($_GET['action'])) return false;
    $action = $_GET['action'];
    if (!in_array($action, ['login', 'logout', 'session'], true)) return false;
    $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));

    if ($action === 'session') {
        if ($method !== 'GET') aurora_auth_json(405, ['ok' => false, 'error' => 'Use GET for the session route']);
        header('Content-Type: application/json; charset=utf-8');
        $user = aurora_auth_user();
        aurora_auth_json(200, [
            'ok' => true,
            'authenticated' => $user !== null,
            'user' => $user,
            'csrfToken' => $user !== null ? aurora_auth_csrf_token() : null,
        ]);
    }

    if ($method !== 'POST') aurora_auth_json(405, ['ok' => false, 'error' => 'Use POST for this auth action']);
    if (!aurora_auth_same_origin()) aurora_auth_json(403, ['ok' => false, 'error' => 'Origin is not allowed']);

    if ($action === 'logout') {
        $user = aurora_auth_user();
        if ($user !== null) aurora_auth_require_csrf();
        aurora_auth_logout();
        aurora_auth_json(200, ['ok' => true, 'authenticated' => false]);
    }

    // Login. Refuse oversized bodies before parsing and limit attempts per address and username.
    $input = aurora_auth_input();
    $username = trim((string)($input['username'] ?? ''));
    $password = (string)($input['password'] ?? '');
    if ($username === '' || $password === '' || strlen($username) > 120 || strlen($password) > 1024) {
        aurora_auth_json(400, ['ok' => false, 'error' => 'Username and password are required']);
    }
    $cfg = aurora_auth_config();
    $wait = aurora_auth_rate_wait($username, $cfg);
    if ($wait > 0) {
        header('Retry-After: ' . $wait);
        aurora_auth_json(429, ['ok' => false, 'error' => 'Too many login attempts; try again later']);
    }
    // A dummy hash keeps an unknown username as slow as a wrong password.
    static $dummy = '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
    $entry = $cfg['users'][$username] ?? null;
    $hash = $entry !== null ? (string)$entry['password'] : $dummy;
    $valid = password_verify($password, $hash) && $entry !== null;
    if (!$valid) {
        aurora_auth_rate_record($username, $cfg);
        aurora_auth_json(401, ['ok' => false, 'error' => 'Invalid username or password']);
    }
    aurora_auth_rate_clear($username);
    $result = aurora_auth_login($username, $entry);
    aurora_auth_json(200, ['ok' => true, 'authenticated' => true] + $result);
    return true;
}
