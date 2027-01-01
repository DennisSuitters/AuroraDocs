<?php
/**
 * Framework-agnostic AuroraDocs backend adapter for PHP 8.
 *
 * It handles the save, revisions, form submission and image upload contracts from
 * docs/SAVE-ENDPOINTS.md with PHP built-ins only and the shared sanitiser in
 * sanitizer/sanitize.php. Mount it from any router (Laravel, Symfony, a plain router.php):
 *
 *   require_once __DIR__ . '/server/aurora-backend.php';
 *   $backend = new AuroraBackend([
 *       'storageDir' => '/var/lib/aurora',
 *       'authenticate' => fn(array $request): ?array => current_user($request),
 *       'authorize' => fn(string $action, array $user, array $context): bool => allowed($action, $user, $context),
 *       'csrf' => ['token' => getenv('AURORA_BACKEND_CSRF')],
 *       'allowedOrigin' => 'https://docs.example.com',
 *   ]);
 *   $backend->handleGlobals();
 *
 * Framework integrations can call handle() with their own request array and receive
 * ['status' => int, 'headers' => array, 'body' => string] instead of emitting it.
 *
 * Options:
 *   storageDir        absolute folder for private files (default: a temp folder outside the project)
 *   allowProjectStorage  true to permit storageDir inside the project root (default false)
 *   maxSaveBytes      2 MB, maxFormBytes 64 KB, maxUploadBytes 512 KB, maxRevisions 50
 *   authenticate      callable(array $request): ?array; a user needs an id (or username/name)
 *   requireAuth       default: true when authenticate is set for save, revisions and uploads;
 *                     forms stay public unless forms.requireAuth is true
 *   authorize         callable(string $action, array $user, array $context): bool
 *   csrf              a token string or ['token' => ..., 'validate' => callable,
 *                     'headerName' => ..., 'fieldName' => ...]
 *   allowedOrigin     one origin string or an array; default is the request scheme and Host
 *   trustProxy        read x-forwarded-proto for the expected origin (default false)
 *   rateLimit         120 requests per IP per bucket per minute; number or
 *                     ['limit' => ..., 'windowMs' => ..., 'buckets' => [...]]; 0 or false turns it off
 *   tables            optional allowlist: ['articles' => ['body']] for revision table and column names
 *   forms             ['required' => ..., 'emailFields' => ..., 'schema' => ..., 'validate' => callable,
 *                     'requireAuth' => bool, 'rejectUnknown' => bool]
 *   routes            ['save' => '/save', 'revisions' => '/revisions', 'forms' => '/forms', 'uploads' => '/uploads']
 *   uploads           ['urlPrefix' => '/uploads/']
 *   idempotencyTtlMs  how long a form _idempotency key is remembered (default 24 hours)
 *   onError           callable(Throwable $error, array $request): void for unexpected errors
 *
 * The adapter stores files on disk; replace the storage functions or write your own adapter for
 * a database. HTML is always sanitised on the server before it is stored. The adapter does not
 * implement login: pass an `authenticate` callback from your session layer. CSRF and Origin
 * checks are optional but recommended on every deployment.
 */
declare(strict_types=1);

require_once __DIR__ . '/../sanitizer/sanitize.php';

final class AuroraBackendError extends RuntimeException
{
    public int $status;
    /** @var array<string, string> */
    public array $headers;

    /** @param array<string, string> $headers */
    public function __construct(int $status, string $message, array $headers = [])
    {
        parent::__construct($message);
        $this->status = $status;
        $this->headers = $headers;
    }
}

final class AuroraBackend
{
    private const ID_PATTERN = '/^[A-Za-z0-9_-]{1,64}$/';
    private const IDENT_PATTERN = '/^[A-Za-z_][A-Za-z0-9_]{0,63}$/';
    private const REV_ID_PATTERN = '/^[0-9]{1,18}$/';
    private const UPLOAD_NAME_PATTERN = '/^[a-f0-9]{32}\.(png|jpg|gif|webp|svg)$/';
    private const MARKUP_PROFILES = ['html', 'plain', 'email'];
    private const FIELD_NAME_PATTERN = '/^[A-Za-z0-9_.-]{1,64}$/';
    private const SPECIAL_FORM_FIELDS = ['_csrf', '_gotcha', '_idempotency', 'submit'];
    private const EMAIL_PATTERN = '/^[^\s@]+@[^\s@]+\.[^\s@]+$/';
    private const UPLOAD_TYPES = [
        'image/png' => ['ext' => 'png', 'type' => 'image/png'],
        'image/jpeg' => ['ext' => 'jpg', 'type' => 'image/jpeg'],
        'image/gif' => ['ext' => 'gif', 'type' => 'image/gif'],
        'image/webp' => ['ext' => 'webp', 'type' => 'image/webp'],
        'image/svg+xml' => ['ext' => 'svg', 'type' => 'image/svg+xml'],
    ];
    private const MIME_BY_EXT = [
        'png' => 'image/png', 'jpg' => 'image/jpeg', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'svg' => 'image/svg+xml',
    ];
    private const SECURITY_HEADERS = [
        'Referrer-Policy' => 'strict-origin-when-cross-origin',
        'Permissions-Policy' => 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'X-Content-Type-Options' => 'nosniff',
    ];

    private array $options;
    private string $storageDir;
    /** @var array<string, string> */
    private array $dirs;
    private int $maxSaveBytes;
    private int $maxFormBytes;
    private int $maxUploadBytes;
    private int $maxRevisions;
    private int $maxFields;
    private int $maxFieldBytes;
    private int $idempotencyTtlMs;
    /** @var array<string, string> */
    private array $routes;
    private string $uploadsPrefix;
    private ?array $tables;
    private bool $trustProxy;
    /** @var array{limit: int, windowMs: int, buckets: array<string, int>}|null */
    private ?array $rate;
    private ?array $csrf;
    private ?array $allowedOrigins;
    /** @var array{requireAuth: bool, required: array<int, string>, emailFields: array<int, string>, schema: array|null, validate: mixed, rejectUnknown: bool} */
    private array $forms;

    public function __construct(array $options = [])
    {
        $this->options = $options;
        $this->storageDir = $this->resolveStorageDir($options['storageDir'] ?? null, ($options['allowProjectStorage'] ?? false) === true);
        $this->maxSaveBytes = self::positiveInt($options['maxSaveBytes'] ?? null, 2 * 1024 * 1024);
        $this->maxFormBytes = self::positiveInt($options['maxFormBytes'] ?? null, 64 * 1024);
        $this->maxUploadBytes = self::positiveInt($options['maxUploadBytes'] ?? null, 512 * 1024);
        $this->maxRevisions = self::positiveInt($options['maxRevisions'] ?? null, 50);
        $this->maxFields = self::positiveInt($options['maxFields'] ?? null, 50);
        $this->maxFieldBytes = self::positiveInt($options['maxFieldBytes'] ?? null, 4000);
        $this->idempotencyTtlMs = self::positiveInt($options['idempotencyTtlMs'] ?? null, 24 * 60 * 60 * 1000);
        $this->routes = array_merge([
            'save' => '/save', 'revisions' => '/revisions', 'forms' => '/forms', 'uploads' => '/uploads',
        ], is_array($options['routes'] ?? null) ? $options['routes'] : []);
        $uploadOpts = is_array($options['uploads'] ?? null) ? $options['uploads'] : [];
        $this->uploadsPrefix = isset($uploadOpts['urlPrefix']) && is_string($uploadOpts['urlPrefix'])
            ? $uploadOpts['urlPrefix'] : rtrim($this->routes['uploads'], '/') . '/';
        $this->tables = isset($options['tables']) && is_array($options['tables']) ? $options['tables'] : null;
        $this->trustProxy = ($options['trustProxy'] ?? false) === true;
        $this->rate = $this->normalizeRate($options['rateLimit'] ?? 120);
        $this->csrf = $this->normalizeCsrf($options['csrf'] ?? null);
        $this->allowedOrigins = $this->normalizeOrigins($options['allowedOrigin'] ?? ($options['allowedOrigins'] ?? null));
        $this->forms = $this->normalizeForms($options['forms'] ?? []);

        $this->dirs = [
            'documents' => $this->storageDir . '/documents',
            'revisions' => $this->storageDir . '/revisions',
            'forms' => $this->storageDir . '/forms',
            'uploads' => $this->storageDir . '/uploads',
            'locks' => $this->storageDir . '/locks',
            'rate' => $this->storageDir . '/rate',
        ];
        $this->ensureDir($this->storageDir);
        foreach ($this->dirs as $dir) {
            $this->ensureDir($dir);
        }
    }

    public function storageDir(): string
    {
        return $this->storageDir;
    }

    // ------------------------------------------------------------------ public entry points

    /**
     * Handle one request array and return ['status' => int, 'headers' => array, 'body' => string].
     *
     * @param array{method?: string, path?: string, pathname?: string, url?: string, query?: array|string,
     *              headers?: array, body?: string, post?: array, ip?: string, proto?: string} $request
     * @return array{status: int, headers: array<string, string>, body: string}
     */
    public function handle(array $request): array
    {
        try {
            $normalized = $this->normalizeRequest($request);
            return $this->dispatch($normalized);
        } catch (AuroraBackendError $err) {
            return $this->errorResponse($err->status, $err->getMessage(), $err->headers);
        } catch (Throwable $err) {
            if (isset($this->options['onError']) && is_callable($this->options['onError'])) {
                try {
                    ($this->options['onError'])($err, $request);
                } catch (Throwable $ignored) {
                    // Logging must not change the response.
                }
            }
            return $this->errorResponse(500, 'Internal server error');
        }
    }

    /**
     * Build a request array from PHP's globals (for a router.php or a front controller).
     *
     * @return array{method: string, path: string, query: array, headers: array<string, string>, body: string, post: array, ip: string, proto: string}
     */
    public function fromGlobals(): array
    {
        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (is_string($key) && strpos($key, 'HTTP_') === 0) {
                $headers[strtolower(str_replace('_', '-', substr($key, 5)))] = (string)$value;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = (string)$_SERVER['CONTENT_TYPE'];
        }
        if (isset($_SERVER['CONTENT_LENGTH'])) {
            $headers['content-length'] = (string)$_SERVER['CONTENT_LENGTH'];
        }
        $uri = (string)($_SERVER['REQUEST_URI'] ?? '/');
        $path = parse_url($uri, PHP_URL_PATH);
        if (!is_string($path) || $path === '') {
            $path = '/';
        }
        $query = [];
        $queryString = parse_url($uri, PHP_URL_QUERY);
        if (is_string($queryString) && $queryString !== '') {
            parse_str($queryString, $query);
        }
        $method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
        $type = strtolower(trim(explode(';', (string)($headers['content-type'] ?? ''))[0]));
        $body = '';
        if ($method !== 'GET' && $method !== 'HEAD' && $type !== 'multipart/form-data') {
            $cap = max($this->maxSaveBytes, $this->maxFormBytes, $this->maxUploadBytes) + 1;
            $raw = file_get_contents('php://input', false, null, 0, $cap);
            $body = is_string($raw) ? $raw : '';
        }
        $proto = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
        return [
            'method' => $method,
            'path' => $path,
            'query' => $query,
            'headers' => $headers,
            'body' => $body,
            'post' => is_array($_POST) ? $_POST : [],
            'ip' => (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'),
            'proto' => $proto,
        ];
    }

    /** Emit a response built from PHP's globals. Use this at the end of a router. */
    public function handleGlobals(): void
    {
        $response = $this->handle($this->fromGlobals());
        if (!headers_sent()) {
            http_response_code($response['status']);
            foreach ($response['headers'] as $name => $value) {
                header($name . ': ' . $value);
            }
        }
        echo $response['body'];
    }

    // ------------------------------------------------------------------ option helpers

    private static function positiveInt(mixed $value, int $fallback): int
    {
        $n = is_numeric($value) ? (int)$value : 0;
        return $n > 0 ? $n : $fallback;
    }

    private static function normalizePath(string $path): string
    {
        $path = str_replace('\\', '/', $path);
        $prefix = '';
        if (preg_match('#^([A-Za-z]:)/#', $path, $m)) {
            $prefix = strtoupper($m[1]) . ':/';
            $path = substr($path, 3);
        } elseif (strpos($path, '/') === 0) {
            $prefix = '/';
            $path = ltrim($path, '/');
        }
        $parts = [];
        foreach (explode('/', $path) as $part) {
            if ($part === '' || $part === '.') {
                continue;
            }
            if ($part === '..') {
                array_pop($parts);
                continue;
            }
            $parts[] = $part;
        }
        $out = $prefix . implode('/', $parts);
        return $out === '' ? ($prefix === '' ? '.' : $prefix) : rtrim($out, '/');
    }

    private function isInsideProject(string $dir): bool
    {
        $rootReal = realpath(dirname(__DIR__));
        $root = self::normalizePath($rootReal !== false ? $rootReal : dirname(__DIR__));
        if ($root === '/') {
            return true;
        }
        $target = self::normalizePath($dir);
        return $target === $root || strpos($target . '/', $root . '/') === 0;
    }

    private function resolveStorageDir(mixed $configured, bool $allowProjectStorage): string
    {
        if (is_string($configured) && trim($configured) !== '') {
            $dir = trim($configured);
            if ($dir[0] !== '/' && preg_match('#^[A-Za-z]:[\\\\/]#', $dir) !== 1) {
                throw new InvalidArgumentException('storageDir must be an absolute path');
            }
            $resolved = is_dir($dir) ? realpath($dir) : false;
            if ($resolved === false) {
                $parent = realpath(dirname($dir));
                $resolved = $parent !== false ? $parent . '/' . basename($dir) : $dir;
            }
            $normalized = self::normalizePath($resolved);
            if (!$allowProjectStorage && $this->isInsideProject($normalized)) {
                throw new InvalidArgumentException('storageDir must be outside the project root; set allowProjectStorage to true to override');
            }
            return $normalized;
        }
        $dir = self::normalizePath(sys_get_temp_dir() . '/aurora-backend-' . substr(hash('sha256', dirname(__DIR__)), 0, 12));
        if (!$allowProjectStorage && $this->isInsideProject($dir)) {
            throw new InvalidArgumentException('The default storage directory must be outside the project root');
        }
        return $dir;
    }

    private function normalizeRate(mixed $raw): ?array
    {
        if ($raw === false || $raw === null || $raw === 0 || $raw === '0') {
            return null;
        }
        if (is_numeric($raw)) {
            $limit = self::positiveInt($raw, 120);
            return ['limit' => $limit, 'windowMs' => 60000, 'buckets' => []];
        }
        if (is_array($raw)) {
            $buckets = [];
            if (isset($raw['buckets']) && is_array($raw['buckets'])) {
                foreach ($raw['buckets'] as $name => $limit) {
                    $buckets[(string)$name] = self::positiveInt($limit, 1);
                }
            }
            return [
                'limit' => self::positiveInt($raw['limit'] ?? null, 120),
                'windowMs' => self::positiveInt($raw['windowMs'] ?? null, 60000),
                'buckets' => $buckets,
            ];
        }
        return ['limit' => 120, 'windowMs' => 60000, 'buckets' => []];
    }

    private function normalizeCsrf(mixed $raw): ?array
    {
        if ($raw === null || $raw === false || $raw === '') {
            return null;
        }
        if (is_string($raw)) {
            return ['token' => $raw];
        }
        if (is_array($raw)) {
            return [
                'token' => isset($raw['token']) && is_string($raw['token']) ? $raw['token'] : '',
                'validate' => $raw['validate'] ?? null,
                'headerName' => strtolower((string)($raw['headerName'] ?? 'x-aurora-csrf')),
                'fieldName' => (string)($raw['fieldName'] ?? '_csrf'),
            ];
        }
        return null;
    }

    private function normalizeOrigins(mixed $raw): ?array
    {
        if ($raw === null || $raw === '') {
            return null;
        }
        $list = is_array($raw) ? $raw : [$raw];
        $out = [];
        foreach ($list as $item) {
            if (is_string($item) && trim($item) !== '') {
                $out[] = rtrim(trim($item), '/');
            }
        }
        return $out === [] ? null : $out;
    }

    private function normalizeForms(mixed $raw): array
    {
        $raw = is_array($raw) ? $raw : [];
        $schema = $raw['schema'] ?? null;
        if (is_string($schema) && $schema !== '') {
            $text = @file_get_contents($schema);
            if (!is_string($text)) {
                throw new InvalidArgumentException('Could not read the forms schema: ' . $schema);
            }
            $schema = json_decode($text, true);
            if (!is_array($schema)) {
                throw new InvalidArgumentException('Forms schema is not valid JSON');
            }
        }
        if ($schema !== null) {
            if (!is_array($schema) || (int)($schema['version'] ?? 0) !== 1 || !isset($schema['fields']) || !is_array($schema['fields'])) {
                throw new InvalidArgumentException('Forms schema must have version 1 and a fields array');
            }
        }
        $required = isset($raw['required']) && is_array($raw['required']) ? array_values($raw['required']) : ['name', 'email'];
        $emailFields = isset($raw['emailFields']) && is_array($raw['emailFields']) ? array_values($raw['emailFields']) : ['email'];
        return [
            'requireAuth' => ($raw['requireAuth'] ?? false) === true,
            'required' => array_map('strval', $required),
            'emailFields' => array_map('strval', $emailFields),
            'schema' => $schema,
            'validate' => $raw['validate'] ?? null,
            'rejectUnknown' => ($raw['rejectUnknown'] ?? true) !== false,
        ];
    }

    // ------------------------------------------------------------------ responses and low-level helpers

    private function ensureDir(string $dir): void
    {
        if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
            throw new RuntimeException('Could not create storage directory');
        }
        @chmod($dir, 0700);
    }

    private function writePrivate(string $file, string $data): void
    {
        $this->ensureDir(dirname($file));
        $tmp = tempnam(dirname($file), '.tmp-');
        if ($tmp === false) {
            throw new RuntimeException('Could not create a temporary file');
        }
        @chmod($tmp, 0600);
        if (file_put_contents($tmp, $data, LOCK_EX) === false) {
            @unlink($tmp);
            throw new RuntimeException('Could not write the file');
        }
        if (!rename($tmp, $file)) {
            @unlink($tmp);
            throw new RuntimeException('Could not move the file into place');
        }
        @chmod($file, 0600);
    }

    private function readPrivate(string $file): ?string
    {
        if (!is_file($file)) {
            return null;
        }
        $data = @file_get_contents($file);
        return $data === false ? null : $data;
    }

    /** @param array<string, string> $extra */
    private function jsonResponse(int $status, array $payload, array $extra = []): array
    {
        $headers = array_merge([
            'Content-Type' => 'application/json; charset=utf-8',
            'Cache-Control' => 'no-store',
            'Content-Security-Policy' => "default-src 'none'",
        ], self::SECURITY_HEADERS, $extra);
        $body = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
        if (!is_string($body)) {
            $body = '{"ok":false,"error":"Could not encode the response"}';
            $status = 500;
        }
        return ['status' => $status, 'headers' => $headers, 'body' => $body];
    }

    /** @param array<string, string> $extra */
    private function errorResponse(int $status, string $message, array $extra = []): array
    {
        return $this->jsonResponse($status, ['ok' => false, 'error' => $status === 500 ? 'Internal server error' : $message], $extra);
    }

    private static function checksum(string $text): string
    {
        return 'sha256:' . hash('sha256', $text);
    }

    private static function timingEqual(string $left, string $right): bool
    {
        return $left !== '' && $right !== '' && hash_equals($left, $right);
    }

    /** @param array<string, string> $headers */
    private static function mediaType(array $headers): string
    {
        return strtolower(trim(explode(';', (string)($headers['content-type'] ?? ''))[0]));
    }

    private static function headerOf(array $request, string $name): ?string
    {
        $key = strtolower($name);
        return isset($request['headers'][$key]) ? (string)$request['headers'][$key] : null;
    }

    private static function queryValue(array $request, string $name): ?string
    {
        if (!isset($request['query']) || !is_array($request['query'])) {
            return null;
        }
        if (!array_key_exists($name, $request['query'])) {
            return null;
        }
        $value = $request['query'][$name];
        if (is_array($value)) {
            $first = reset($value);
            return $first === false || $first === null ? null : (string)$first;
        }
        return $value === null ? null : (string)$value;
    }

    // ------------------------------------------------------------------ request normalisation and fields

    private function normalizeRequest(array $request): array
    {
        $method = strtoupper((string)($request['method'] ?? 'GET'));
        $path = $request['path'] ?? ($request['pathname'] ?? null);
        if (!is_string($path) || $path === '') {
            $url = (string)($request['url'] ?? '/');
            $parsed = parse_url($url, PHP_URL_PATH);
            $path = is_string($parsed) && $parsed !== '' ? $parsed : '/';
        }
        if ($path[0] !== '/') {
            $path = '/' . $path;
        }
        $query = $request['query'] ?? null;
        if (is_string($query)) {
            $parsedQuery = [];
            parse_str($query, $parsedQuery);
            $query = $parsedQuery;
        }
        if (!is_array($query)) {
            $queryString = parse_url((string)($request['url'] ?? ''), PHP_URL_QUERY);
            $query = [];
            if (is_string($queryString) && $queryString !== '') {
                parse_str($queryString, $query);
            }
        }
        $rawHeaders = is_array($request['headers'] ?? null) ? $request['headers'] : [];
        $headers = [];
        foreach ($rawHeaders as $name => $value) {
            $key = strtolower((string)$name);
            $headers[$key] = is_array($value) ? implode(', ', array_map('strval', $value)) : (string)$value;
        }
        $body = isset($request['body']) && is_string($request['body']) ? $request['body'] : '';
        $post = isset($request['post']) && is_array($request['post']) ? $request['post'] : [];
        $ip = (string)($request['ip'] ?? 'unknown');
        $proto = (string)($request['proto'] ?? 'http');
        return [
            'method' => $method,
            'path' => $path,
            'query' => $query,
            'headers' => $headers,
            'body' => $body,
            'post' => $post,
            'ip' => $ip,
            'proto' => $proto === 'https' ? 'https' : 'http',
        ];
    }

    private function readBody(array $request, int $cap): string
    {
        $declared = self::headerOf($request, 'content-length');
        if ($declared !== null && is_numeric($declared) && (int)$declared > $cap) {
            throw new AuroraBackendError(413, 'Request body is too large');
        }
        $body = (string)($request['body'] ?? '');
        if (strlen($body) > $cap) {
            throw new AuroraBackendError(413, 'Request body is too large');
        }
        return $body;
    }

    /**
     * Parse form, URL-encoded or JSON fields.
     *
     * @return array{entries: array<int, array{name: string, value: string|null}>}
     */
    private function parseFields(array $request): array
    {
        $type = self::mediaType($request['headers']);
        $entries = [];
        $add = static function (string $name, mixed $value) use (&$entries): void {
            $entries[] = ['name' => $name, 'value' => is_string($value) ? $value : null];
        };
        if ($type === 'multipart/form-data') {
            $post = is_array($request['post'] ?? null) ? $request['post'] : [];
            foreach ($post as $name => $value) {
                $add((string)$name, $value);
            }
            return ['entries' => $entries];
        }
        if ($type === 'application/json') {
            $text = trim((string)($request['body'] ?? ''));
            if ($text === '') {
                return ['entries' => $entries];
            }
            if ($text[0] === '[') {
                throw new AuroraBackendError(400, 'Expected a JSON object');
            }
            $decoded = json_decode($text, true);
            if (!is_array($decoded)) {
                throw new AuroraBackendError(400, 'Invalid JSON');
            }
            foreach ($decoded as $name => $value) {
                $add((string)$name, $value);
            }
            return ['entries' => $entries];
        }
        if ($type === 'application/x-www-form-urlencoded') {
            $text = (string)($request['body'] ?? '');
            if ($text === '') {
                return ['entries' => $entries];
            }
            foreach (explode('&', $text) as $part) {
                if ($part === '') {
                    continue;
                }
                $eq = strpos($part, '=');
                $rawName = $eq === false ? $part : substr($part, 0, $eq);
                $rawValue = $eq === false ? '' : substr($part, $eq + 1);
                $add(rawurldecode(str_replace('+', ' ', $rawName)), rawurldecode(str_replace('+', ' ', $rawValue)));
            }
            return ['entries' => $entries];
        }
        if ((string)($request['body'] ?? '') === '') {
            return ['entries' => $entries];
        }
        throw new AuroraBackendError(400, 'Unsupported content type');
    }

    private static function fieldOne(array $fields, string $name): ?string
    {
        foreach ($fields['entries'] as $entry) {
            if ($entry['name'] === $name) {
                return $entry['value'];
            }
        }
        return null;
    }

    private static function fieldHas(array $fields, string $name): bool
    {
        foreach ($fields['entries'] as $entry) {
            if ($entry['name'] === $name) {
                return true;
            }
        }
        return false;
    }

    private static function fieldsDuplicate(array $fields): bool
    {
        $seen = [];
        foreach ($fields['entries'] as $entry) {
            if (isset($seen[$entry['name']])) {
                return true;
            }
            $seen[$entry['name']] = true;
        }
        return false;
    }

    private static function fieldsNonString(array $fields): bool
    {
        foreach ($fields['entries'] as $entry) {
            if ($entry['value'] === null) {
                return true;
            }
        }
        return false;
    }

    /** @return array<string, string|null> */
    private static function fieldsValues(array $fields): array
    {
        $out = [];
        foreach ($fields['entries'] as $entry) {
            if (!array_key_exists($entry['name'], $out)) {
                $out[$entry['name']] = $entry['value'];
            }
        }
        return $out;
    }

    // ------------------------------------------------------------------ origin, CSRF, rate, auth

    private function requestProto(array $request): string
    {
        if ($this->trustProxy) {
            $forwarded = strtolower(trim(explode(',', (string)(self::headerOf($request, 'x-forwarded-proto') ?? ''))[0]));
            if ($forwarded === 'https' || $forwarded === 'http') {
                return $forwarded;
            }
        }
        return ($request['proto'] ?? 'http') === 'https' ? 'https' : 'http';
    }

    private function originAllowed(array $request, bool $write): bool
    {
        $origin = self::headerOf($request, 'origin');
        if ($origin !== null && $origin !== '') {
            $clean = rtrim($origin, '/');
            if ($this->allowedOrigins !== null) {
                return in_array($clean, $this->allowedOrigins, true);
            }
            $host = self::headerOf($request, 'host') ?? '127.0.0.1';
            $expected = $this->requestProto($request) . '://' . $host;
            return strcasecmp($clean, rtrim($expected, '/')) === 0;
        }
        if ($write && strtolower((string)(self::headerOf($request, 'sec-fetch-site') ?? '')) === 'cross-site') {
            return false;
        }
        return true;
    }

    private function csrfAllowed(array $request, array $user, ?array $fields): bool
    {
        if ($this->csrf === null) {
            return true;
        }
        $headerName = (string)($this->csrf['headerName'] ?? 'x-aurora-csrf');
        $fieldName = (string)($this->csrf['fieldName'] ?? '_csrf');
        $fromHeader = (string)(self::headerOf($request, $headerName) ?? '');
        $fromField = $fields !== null ? (string)(self::fieldOne($fields, $fieldName) ?? '') : '';
        $sent = $fromHeader !== '' ? $fromHeader : $fromField;
        $validate = $this->csrf['validate'] ?? null;
        if (is_callable($validate)) {
            return (bool)$validate([
                'token' => $sent, 'header' => $fromHeader, 'field' => $fromField,
                'user' => $user, 'request' => $request,
            ]);
        }
        $token = (string)($this->csrf['token'] ?? '');
        return $token !== '' && self::timingEqual($sent, $token);
    }

    private function rateAllowed(array $request, string $bucket): bool
    {
        if ($this->rate === null) {
            return true;
        }
        $limit = isset($this->rate['buckets'][$bucket]) ? (int)$this->rate['buckets'][$bucket] : (int)$this->rate['limit'];
        $windowMs = (int)$this->rate['windowMs'];
        $ip = (string)($request['ip'] ?? 'unknown');
        $file = $this->dirs['rate'] . '/' . hash('sha256', $bucket . ':' . $ip) . '.json';
        $fh = @fopen($file, 'c+');
        if ($fh === false) {
            return true;
        }
        try {
            if (!flock($fh, LOCK_EX)) {
                return true;
            }
            rewind($fh);
            $raw = stream_get_contents($fh);
            $times = is_string($raw) && $raw !== '' ? json_decode($raw, true) : [];
            if (!is_array($times)) {
                $times = [];
            }
            $now = microtime(true) * 1000;
            $recent = [];
            foreach ($times as $at) {
                if (is_numeric($at) && ($now - (float)$at) < $windowMs) {
                    $recent[] = (float)$at;
                }
            }
            if (count($recent) >= $limit) {
                return false;
            }
            $recent[] = $now;
            ftruncate($fh, 0);
            rewind($fh);
            fwrite($fh, (string)json_encode($recent));
            fflush($fh);
            @chmod($file, 0600);
            return true;
        } finally {
            flock($fh, LOCK_UN);
            fclose($fh);
        }
    }

    private function enforceRate(array $request, string $bucket): void
    {
        if ($this->rateAllowed($request, $bucket)) {
            return;
        }
        $retry = max(1, (int)ceil((int)$this->rate['windowMs'] / 1000));
        throw new AuroraBackendError(429, 'Too many requests; try again shortly', ['Retry-After' => (string)$retry]);
    }

    private function requireAuthFor(string $route): bool
    {
        if ($route === 'forms') {
            return $this->forms['requireAuth'] === true;
        }
        if (isset($this->options['requireAuth']) && is_bool($this->options['requireAuth'])) {
            return $this->options['requireAuth'];
        }
        return isset($this->options['authenticate']) && is_callable($this->options['authenticate']);
    }

    private function normalizeUser(mixed $user): ?array
    {
        if (!is_array($user)) {
            return null;
        }
        $id = trim((string)($user['id'] ?? ($user['username'] ?? ($user['name'] ?? ''))));
        if ($id === '') {
            return null;
        }
        $user['id'] = $id;
        $user['role'] = (string)($user['role'] ?? 'editor');
        return $user;
    }

    private function resolveUser(array $request, string $route): array
    {
        $user = null;
        if (isset($this->options['authenticate']) && is_callable($this->options['authenticate'])) {
            try {
                $user = $this->normalizeUser(($this->options['authenticate'])([
                    'method' => $request['method'], 'path' => $request['path'],
                    'headers' => $request['headers'], 'query' => $request['query'], 'ip' => $request['ip'],
                ]));
            } catch (Throwable $err) {
                throw new AuroraBackendError(401, 'Authentication failed');
            }
        }
        if ($user !== null) {
            return $user;
        }
        if ($this->requireAuthFor($route)) {
            throw new AuroraBackendError(401, 'Authentication required');
        }
        return ['id' => 'anonymous', 'role' => 'editor'];
    }

    private function canWrite(array $user): bool
    {
        return ($user['readOnly'] ?? false) !== true && ($user['role'] ?? 'editor') !== 'viewer';
    }

    private function authorize(string $action, array $user, array $context): bool
    {
        if (!isset($this->options['authorize']) || !is_callable($this->options['authorize'])) {
            return true;
        }
        try {
            return (bool)($this->options['authorize'])($action, $user, $context);
        } catch (Throwable $err) {
            throw new AuroraBackendError(403, 'Not allowed');
        }
    }

    private function withLock(string $key, callable $task): mixed
    {
        $file = $this->dirs['locks'] . '/' . substr(hash('sha256', $key), 0, 32) . '.lock';
        $fh = @fopen($file, 'c');
        if ($fh === false) {
            throw new AuroraBackendError(503, 'Could not lock the document');
        }
        @chmod($file, 0600);
        try {
            if (!flock($fh, LOCK_EX)) {
                throw new AuroraBackendError(503, 'Could not lock the document');
            }
            return $task();
        } finally {
            flock($fh, LOCK_UN);
            fclose($fh);
        }
    }

    // ------------------------------------------------------------------ documents (save contract)

    /** @return array{0: string, 1: string} */
    private function docPaths(string $id): array
    {
        return [$this->dirs['documents'] . '/' . $id . '.html', $this->dirs['documents'] . '/' . $id . '.json'];
    }

    private function readDocument(string $id): ?array
    {
        [$htmlFile, $metaFile] = $this->docPaths($id);
        $html = $this->readPrivate($htmlFile);
        $metaRaw = $this->readPrivate($metaFile);
        if ($html === null || $metaRaw === null) {
            return null;
        }
        $meta = json_decode($metaRaw, true);
        if (!is_array($meta)) {
            throw new AuroraBackendError(500, 'Stored metadata is invalid');
        }
        $actual = self::checksum($html);
        return [
            'html' => $html,
            'meta' => $meta,
            'checksum' => $actual,
            'checksumMatches' => !isset($meta['checksum']) || $meta['checksum'] === $actual,
        ];
    }

    private function documentPublic(?array $doc): ?array
    {
        if ($doc === null) {
            return null;
        }
        return [
            'owner' => $doc['meta']['owner'] ?? null,
            'markup' => $doc['meta']['markup'] ?? 'html',
            'checksum' => $doc['checksum'],
            'saved' => $doc['meta']['saved'] ?? null,
        ];
    }

    private static function preconditionValue(string $raw): string
    {
        $value = trim($raw);
        if ($value === '' || $value === '*') {
            return $value;
        }
        if (strncasecmp($value, 'W/', 2) === 0) {
            $value = substr($value, 2);
        }
        return trim($value, '"');
    }

    private function processSave(array $request, string $method): array
    {
        $write = $method !== 'GET' && $method !== 'HEAD';
        if ($method !== 'GET' && $method !== 'POST') {
            return $this->jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed'], ['Allow' => 'GET, POST']);
        }
        if (!$this->originAllowed($request, $write)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Origin is not allowed or the request is cross-site']);
        }
        if ($write) {
            $this->enforceRate($request, 'save');
        }
        $user = $this->resolveUser($request, 'save');

        if ($method === 'GET') {
            $id = self::queryValue($request, 'id');
            if ($id === null || $id === '') {
                return $this->jsonResponse(405, ['ok' => false, 'error' => 'Use POST, or GET with an id'], ['Allow' => 'GET, POST']);
            }
            if (preg_match(self::ID_PATTERN, $id) !== 1) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid document id']);
            }
            $doc = $this->readDocument($id);
            if (!$this->authorize('save.read', $user, ['docId' => $id, 'document' => $this->documentPublic($doc), 'request' => $request])) {
                return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
            }
            if ($doc === null) {
                return $this->jsonResponse(404, ['ok' => false, 'error' => 'Not found']);
            }
            if (!$doc['checksumMatches']) {
                return $this->jsonResponse(409, ['ok' => false, 'error' => 'Saved HTML does not match its metadata checksum']);
            }
            $payload = [
                'ok' => true, 'id' => $id, 'html' => $doc['html'],
                'markup' => $doc['meta']['markup'] ?? 'html',
                'markupVersion' => (int)($doc['meta']['markupVersion'] ?? 1),
                'saved' => $doc['meta']['saved'] ?? null,
                'checksum' => $doc['checksum'], 'checksumValid' => true,
            ];
            if (array_key_exists('policyVersion', $doc['meta'])) {
                $payload['policyVersion'] = $doc['meta']['policyVersion'];
            }
            if (array_key_exists('policyHash', $doc['meta'])) {
                $payload['policyHash'] = $doc['meta']['policyHash'];
            }
            return $this->jsonResponse(200, $payload, ['ETag' => '"' . $doc['checksum'] . '"']);
        }

        $this->readBody($request, $this->maxSaveBytes);
        $fields = $this->parseFields($request);
        $id = self::fieldOne($fields, 'id');
        $html = self::fieldOne($fields, 'content');
        if ($id === null || $id === '' || $html === null) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Expected content and id fields']);
        }
        if (preg_match(self::ID_PATTERN, $id) !== 1) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'The id may use A-Z, a-z, 0-9, _ and - only, up to 64 characters']);
        }
        if (!$this->csrfAllowed($request, $user, $fields)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'CSRF token is missing or invalid']);
        }
        if (!$this->canWrite($user)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'This role cannot write']);
        }
        $version = trim((string)(self::headerOf($request, 'x-aurora-markup-version') ?? '1'));
        if ($version !== '1') {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Unsupported markup metadata version']);
        }
        $markup = strtolower(trim((string)(self::headerOf($request, 'x-aurora-markup') ?? (self::fieldOne($fields, 'markup') ?? 'html'))));
        if (!in_array($markup, self::MARKUP_PROFILES, true)) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Unknown markup profile']);
        }

        return $this->withLock('save:' . $id, function () use ($request, $fields, $id, $html, $markup, $user, $version): array {
            $existing = $this->readDocument($id);
            if (!$this->authorize('save.write', $user, ['docId' => $id, 'document' => $this->documentPublic($existing), 'request' => $request])) {
                return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
            }
            if ($existing !== null && !$existing['checksumMatches']) {
                return $this->jsonResponse(409, ['ok' => false, 'error' => 'Saved HTML does not match its metadata checksum']);
            }
            $current = $existing !== null ? $existing['checksum'] : null;
            $ifMatch = trim((string)(self::headerOf($request, 'if-match') ?? (self::fieldOne($fields, 'expectedChecksum') ?? '')));
            $ifNoneMatch = trim((string)(self::headerOf($request, 'if-none-match') ?? (self::fieldOne($fields, 'ifNoneMatch') ?? '')));
            $expected = $ifMatch !== '' ? self::preconditionValue($ifMatch) : '';
            $conflict = ($ifNoneMatch === '*' && $current !== null)
                || ($ifMatch === '*' && $current === null)
                || ($expected !== '' && $expected !== '*' && $expected !== $current);
            if ($conflict) {
                $extra = $current !== null ? ['ETag' => '"' . $current . '"'] : [];
                return $this->jsonResponse(412, ['ok' => false, 'id' => $id, 'error' => 'conflict', 'current' => $current], $extra);
            }
            $clean = aurora_sanitize_html($html);
            if (strlen($clean) > $this->maxSaveBytes) {
                return $this->jsonResponse(413, ['ok' => false, 'error' => 'Document too large after sanitising']);
            }
            $digest = self::checksum($clean);
            $saved = gmdate('c');
            $policy = aurora_sanitize_policy_info();
            $meta = [
                'owner' => ($existing !== null && isset($existing['meta']['owner'])) ? $existing['meta']['owner'] : $user['id'],
                'markup' => $markup,
                'markupVersion' => 1,
                'checksum' => $digest,
                'checksumAlgorithm' => 'sha256',
                'saved' => $saved,
                'policyVersion' => $policy['version'],
                'policyHash' => $policy['hash'],
            ];
            [$htmlFile, $metaFile] = $this->docPaths($id);
            $this->writePrivate($htmlFile, $clean);
            $this->writePrivate($metaFile, json_encode($meta, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
            return $this->jsonResponse(200, [
                'ok' => true, 'id' => $id, 'markup' => $markup, 'markupVersion' => 1,
                'bytes' => strlen($clean), 'saved' => $saved, 'checksum' => $digest,
            ], ['ETag' => '"' . $digest . '"']);
        });
    }

    // ------------------------------------------------------------------ revisions

    private function revisionFile(string $table, string $column, string $id): string
    {
        return $this->dirs['revisions'] . '/' . $table . '/' . $column . '/' . $id . '.json';
    }

    /** @return array{nextId: int, records: array<int, array>} */
    private function readRevisions(string $table, string $column, string $id): array
    {
        $raw = $this->readPrivate($this->revisionFile($table, $column, $id));
        if ($raw === null) {
            return ['nextId' => 1, 'records' => []];
        }
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            throw new AuroraBackendError(500, 'Stored revisions are invalid');
        }
        return [
            'nextId' => self::positiveInt($data['nextId'] ?? null, 1),
            'records' => isset($data['records']) && is_array($data['records']) ? array_values($data['records']) : [],
        ];
    }

    private function writeRevisions(string $table, string $column, string $id, array $data): void
    {
        $this->writePrivate($this->revisionFile($table, $column, $id),
            json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) . "\n");
    }

    private function revisionSummary(array $record): array
    {
        return [
            'id' => (int)($record['id'] ?? 0),
            'label' => (string)($record['label'] ?? ''),
            'author' => (string)($record['author'] ?? ''),
            'at' => (int)($record['at'] ?? 0),
            'bytes' => strlen((string)($record['da'] ?? '')),
        ];
    }

    private function revisionList(array $data): array
    {
        $records = $data['records'];
        usort($records, static fn(array $a, array $b): int => (int)($b['id'] ?? 0) <=> (int)($a['id'] ?? 0));
        return array_map(fn(array $record): array => $this->revisionSummary($record), $records);
    }

    private function tableAllowed(string $table, string $column): bool
    {
        if ($this->tables === null) {
            return true;
        }
        return isset($this->tables[$table]) && is_array($this->tables[$table])
            && in_array($column, $this->tables[$table], true);
    }

    private function processRevisions(array $request, string $method): array
    {
        $write = $method !== 'GET' && $method !== 'HEAD';
        if ($method !== 'POST') {
            return $this->jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed'], ['Allow' => 'POST']);
        }
        if (!$this->originAllowed($request, $write)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Origin is not allowed or the request is cross-site']);
        }
        $this->enforceRate($request, 'revisions');
        $user = $this->resolveUser($request, 'revisions');
        $this->readBody($request, $this->maxSaveBytes);
        $fields = $this->parseFields($request);
        $action = self::fieldOne($fields, 'a') ?? '';
        $id = self::fieldOne($fields, 'id') ?? '';
        $table = self::fieldOne($fields, 't') ?? '';
        $column = self::fieldOne($fields, 'c') ?? '';
        if (!in_array($action, ['list', 'get', 'save', 'remove'], true)) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Unknown or missing action (a)']);
        }
        if (preg_match(self::REV_ID_PATTERN, $id) !== 1 || (int)$id <= 0) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid id']);
        }
        if (preg_match(self::IDENT_PATTERN, $table) !== 1) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Unknown table']);
        }
        if (preg_match(self::IDENT_PATTERN, $column) !== 1 || !$this->tableAllowed($table, $column)) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Unknown column for this table']);
        }
        $mutating = $action === 'save' || $action === 'remove';
        if ($mutating && !$this->csrfAllowed($request, $user, $fields)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'CSRF token is missing or invalid']);
        }
        if ($mutating && !$this->canWrite($user)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'This role cannot write']);
        }
        $context = ['docId' => $id, 'table' => $table, 'column' => $column, 'request' => $request];
        if ($action === 'get' || $action === 'remove') {
            $context['revisionId'] = self::fieldOne($fields, 'da') ?? '';
        }
        if (!$this->authorize('revisions.' . $action, $user, $context)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
        }

        if ($action === 'list' || $action === 'get') {
            $data = $this->readRevisions($table, $column, $id);
            if ($action === 'list') {
                return $this->jsonResponse(200, ['ok' => true, 'revisions' => $this->revisionList($data)]);
            }
            $revIdText = self::fieldOne($fields, 'da') ?? '';
            if (preg_match(self::REV_ID_PATTERN, $revIdText) !== 1 || (int)$revIdText <= 0) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid revision id in da']);
            }
            $target = (int)$revIdText;
            $record = null;
            foreach ($data['records'] as $item) {
                if ((int)($item['id'] ?? 0) === $target) {
                    $record = $item;
                    break;
                }
            }
            if ($record === null) {
                return $this->jsonResponse(404, ['ok' => false, 'error' => 'Revision not found']);
            }
            $payload = [
                'ok' => true, 'id' => (int)$record['id'],
                'label' => (string)($record['label'] ?? ''),
                'author' => (string)($record['author'] ?? ''),
                'at' => (int)($record['at'] ?? 0),
                'da' => (string)($record['da'] ?? ''),
            ];
            if (isset($record['dd']) && is_string($record['dd']) && $record['dd'] !== '') {
                $payload['dd'] = $record['dd'];
            }
            return $this->jsonResponse(200, $payload);
        }

        return $this->withLock('rev:' . $table . ':' . $column . ':' . $id, function () use ($request, $fields, $action, $id, $table, $column, $user): array {
            $data = $this->readRevisions($table, $column, $id);
            if ($action === 'save') {
                $html = self::fieldOne($fields, 'da');
                if ($html === null || $html === '') {
                    return $this->jsonResponse(400, ['ok' => false, 'error' => 'Missing HTML in da']);
                }
                if (strlen($html) > $this->maxSaveBytes) {
                    return $this->jsonResponse(413, ['ok' => false, 'error' => 'Content too large']);
                }
                $dd = self::fieldOne($fields, 'dd') ?? '';
                if ($dd !== '') {
                    if (strlen($dd) > 262144) {
                        return $this->jsonResponse(413, ['ok' => false, 'error' => 'Revision data too large']);
                    }
                    $trimmed = ltrim($dd);
                    $parsed = $trimmed !== '' && $trimmed[0] === '{' ? json_decode($dd, true) : null;
                    if (!is_array($parsed)) {
                        return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid revision data in dd']);
                    }
                    foreach (array_keys($parsed) as $key) {
                        if (!is_string($key) || strpos($key, 'cms.') !== 0) {
                            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Revision data may only hold cms. keys.']);
                        }
                    }
                }
                $labelRaw = self::fieldOne($fields, 'label');
                $authorRaw = self::fieldOne($fields, 'author');
                $label = $labelRaw === null ? gmdate('Y-m-d H:i') : trim($labelRaw);
                $author = $authorRaw === null ? $user['id'] : trim($authorRaw);
                if (strlen($label) > 200 || preg_match('/[\x00-\x1F\x7F]/', $label) === 1) {
                    return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid label']);
                }
                if (strlen($author) > 120 || preg_match('/[\x00-\x1F\x7F]/', $author) === 1) {
                    return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid author']);
                }
                $clean = aurora_sanitize_html($html);
                $record = [
                    'id' => $data['nextId'],
                    'label' => $label,
                    'author' => $author,
                    'at' => (int)round(microtime(true) * 1000),
                    'da' => $clean,
                    'dd' => $dd === '' ? null : $dd,
                ];
                $records = array_merge([$record], $data['records']);
                usort($records, static fn(array $a, array $b): int => (int)($b['id'] ?? 0) <=> (int)($a['id'] ?? 0));
                $records = array_slice($records, 0, $this->maxRevisions);
                $next = ['nextId' => $data['nextId'] + 1, 'records' => $records];
                $this->writeRevisions($table, $column, $id, $next);
                return $this->jsonResponse(200, [
                    'ok' => true, 'id' => $record['id'], 'label' => $record['label'],
                    'author' => $record['author'], 'at' => $record['at'],
                    'revisions' => $this->revisionList($next),
                ]);
            }
            $revIdText = self::fieldOne($fields, 'da') ?? '';
            if (preg_match(self::REV_ID_PATTERN, $revIdText) !== 1 || (int)$revIdText <= 0) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid revision id in da']);
            }
            $target = (int)$revIdText;
            $before = count($data['records']);
            $records = array_values(array_filter($data['records'], static fn(array $item): bool => (int)($item['id'] ?? 0) !== $target));
            $removed = count($records) !== $before;
            $next = ['nextId' => $data['nextId'], 'records' => $records];
            if ($removed) {
                $this->writeRevisions($table, $column, $id, $next);
            }
            return $this->jsonResponse(200, ['ok' => true, 'removed' => $removed, 'revisions' => $this->revisionList($next)]);
        });
    }

    // ------------------------------------------------------------------ forms

    private function parseCondition(string $raw): ?array
    {
        $text = trim($raw);
        if ($text === '') {
            return null;
        }
        $groups = [];
        foreach (explode('|', $text) as $or) {
            $terms = [];
            foreach (explode('&', $or) as $part) {
                $term = trim($part);
                if (preg_match('/^([A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63})(?:(!=|~=|\^=|\$=|=)(.*))?$/', $term, $m) !== 1) {
                    return null;
                }
                $terms[] = ['field' => $m[1], 'op' => isset($m[2]) && $m[2] !== '' ? $m[2] : 'truthy', 'value' => $m[3] ?? ''];
            }
            if ($terms !== []) {
                $groups[] = $terms;
            }
        }
        return $groups === [] ? null : $groups;
    }

    private function conditionHolds(array $values, string $raw): bool
    {
        $groups = $this->parseCondition($raw);
        if ($groups === null) {
            return true;
        }
        foreach ($groups as $terms) {
            $all = true;
            foreach ($terms as $term) {
                $value = $values[$term['field']] ?? null;
                $has = is_string($value) && $value !== '';
                $ok = false;
                switch ($term['op']) {
                    case 'truthy':
                        $ok = $has;
                        break;
                    case '!=':
                        $ok = $value !== $term['value'];
                        break;
                    case '~=':
                        $ok = is_string($value) && strpos($value, $term['value']) !== false;
                        break;
                    case '^=':
                        $ok = is_string($value) && str_starts_with($value, $term['value']);
                        break;
                    case '$=':
                        $ok = is_string($value) && str_ends_with($value, $term['value']);
                        break;
                    default:
                        $ok = $value === $term['value'];
                }
                if (!$ok) {
                    $all = false;
                    break;
                }
            }
            if ($all) {
                return true;
            }
        }
        return false;
    }

    /** @return array<int, string> */
    private function schemaInvalidFields(array $schema, array $values): array
    {
        $invalid = [];
        $known = [];
        foreach ($schema['fields'] as $field) {
            if (is_array($field) && isset($field['name']) && is_string($field['name'])) {
                $known[$field['name']] = true;
            }
        }
        if ($this->forms['rejectUnknown']) {
            foreach (array_keys($values) as $name) {
                if (!isset($known[$name]) && !in_array($name, self::SPECIAL_FORM_FIELDS, true)) {
                    $invalid[] = (string)$name;
                }
            }
        }
        foreach ($schema['fields'] as $field) {
            if (!is_array($field) || !isset($field['name']) || !is_string($field['name'])) {
                continue;
            }
            $name = $field['name'];
            if (isset($field['condition']) && is_string($field['condition']) && !$this->conditionHolds($values, $field['condition'])) {
                continue;
            }
            $value = isset($values[$name]) && is_string($values[$name]) ? $values[$name] : '';
            if (trim($value) === '') {
                if (($field['required'] ?? false) === true) {
                    $invalid[] = $name;
                }
                continue;
            }
            $bad = false;
            if (isset($field['options']) && is_array($field['options']) && $field['options'] !== []
                && !in_array($value, $field['options'], true)) {
                $bad = true;
            }
            $length = function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
            if (isset($field['maxLength']) && is_numeric($field['maxLength']) && $length > (int)$field['maxLength']) {
                $bad = true;
            }
            if (isset($field['minLength']) && is_numeric($field['minLength']) && $length < (int)$field['minLength']) {
                $bad = true;
            }
            if (isset($field['pattern']) && is_string($field['pattern']) && $field['pattern'] !== '') {
                $delimiter = '~';
                $pattern = $delimiter . str_replace($delimiter, '\\' . $delimiter, $field['pattern']) . $delimiter . 'u';
                $matched = @preg_match($pattern, $value);
                if ($matched !== 1) {
                    $bad = true;
                }
            }
            $type = isset($field['type']) && is_string($field['type']) ? $field['type'] : 'string';
            if ($type === 'email' && preg_match(self::EMAIL_PATTERN, $value) !== 1) {
                $bad = true;
            }
            if ($type === 'number' && !is_numeric($value)) {
                $bad = true;
            }
            if ($type === 'url' && filter_var($value, FILTER_VALIDATE_URL) === false) {
                $bad = true;
            }
            if ($bad) {
                $invalid[] = $name;
            }
        }
        return $invalid;
    }

    /** @return array<int, string> */
    private function formInvalid(array $values): array
    {
        $invalid = [];
        foreach ($this->forms['required'] as $name) {
            $value = $values[$name] ?? null;
            if (!is_string($value) || trim($value) === '') {
                $invalid[] = $name;
            }
        }
        foreach ($this->forms['emailFields'] as $name) {
            $value = $values[$name] ?? null;
            if (is_string($value) && trim($value) !== '' && preg_match(self::EMAIL_PATTERN, $value) !== 1) {
                $invalid[] = $name;
            }
        }
        if ($this->forms['schema'] !== null) {
            $invalid = array_merge($invalid, $this->schemaInvalidFields($this->forms['schema'], $values));
        }
        $validate = $this->forms['validate'];
        if (is_callable($validate)) {
            $extra = $validate($values);
            if (is_array($extra)) {
                foreach ($extra as $key => $value) {
                    if (is_int($key) && is_string($value)) {
                        $invalid[] = $value;
                    } elseif (is_string($key) && $value) {
                        $invalid[] = $key;
                    }
                }
            } elseif (is_string($extra) && $extra !== '') {
                $invalid[] = $extra;
            }
        }
        return array_values(array_unique($invalid));
    }

    private function processForms(array $request, string $method): array
    {
        $write = $method !== 'GET' && $method !== 'HEAD';
        if ($method !== 'POST') {
            return $this->jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed'], ['Allow' => 'POST']);
        }
        if (!$this->originAllowed($request, $write)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Origin is not allowed or the request is cross-site']);
        }
        $this->enforceRate($request, 'forms');
        $user = $this->resolveUser($request, 'forms');
        $this->readBody($request, $this->maxFormBytes);
        $fields = $this->parseFields($request);
        if (!$this->csrfAllowed($request, $user, $fields)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'CSRF token is missing or invalid']);
        }
        if (self::fieldsDuplicate($fields)) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Duplicate form fields are not accepted']);
        }
        if (count($fields['entries']) > $this->maxFields) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Too many form fields']);
        }
        $values = [];
        foreach ($fields['entries'] as $entry) {
            if ($entry['value'] === null) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Form values must be strings']);
            }
            if (in_array($entry['name'], self::SPECIAL_FORM_FIELDS, true)) {
                continue;
            }
            if (preg_match(self::FIELD_NAME_PATTERN, $entry['name']) !== 1) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid form field name']);
            }
            if (strlen($entry['value']) > $this->maxFieldBytes) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Form value is too long']);
            }
            $values[$entry['name']] = $entry['value'];
        }
        if (trim((string)(self::fieldOne($fields, '_gotcha') ?? '')) !== '') {
            return $this->jsonResponse(200, ['ok' => true]);
        }
        if (!$this->authorize('forms.submit', $user, ['docId' => null, 'fields' => $values, 'request' => $request])) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
        }
        $invalid = $this->formInvalid($values);
        if ($invalid !== []) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid fields', 'fields' => $invalid]);
        }
        $idempotency = trim((string)(self::fieldOne($fields, '_idempotency') ?? ''));
        if ($idempotency !== '') {
            if (strlen($idempotency) > 128) {
                return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid idempotency key']);
            }
            $keyFile = $this->dirs['forms'] . '/.idem-' . hash('sha256', $idempotency) . '.json';
            $existing = $this->readPrivate($keyFile);
            if ($existing !== null) {
                $saved = json_decode($existing, true);
                $savedAt = is_array($saved) && isset($saved['saved']) ? (float)$saved['saved'] : 0.0;
                if ((microtime(true) * 1000) - $savedAt < $this->idempotencyTtlMs) {
                    return $this->jsonResponse(200, ['ok' => true, 'duplicate' => true]);
                }
            }
            $this->writePrivate($keyFile, json_encode(['key' => $idempotency, 'saved' => microtime(true) * 1000]) . "\n");
        }
        $id = bin2hex(random_bytes(8));
        $record = [
            'id' => $id,
            'user' => $user['id'],
            'fields' => $values,
            'saved' => gmdate('c'),
        ];
        $this->writePrivate($this->dirs['forms'] . '/' . $id . '.json',
            json_encode($record, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) . "\n");
        return $this->jsonResponse(200, ['ok' => true, 'id' => $id]);
    }

    // ------------------------------------------------------------------ uploads

    private static function uploadMatch(string $type, string $body): bool
    {
        if ($type === 'image/png') {
            return strlen($body) >= 8 && substr($body, 0, 8) === "\x89PNG\r\n\x1a\n";
        }
        if ($type === 'image/jpeg') {
            return strlen($body) >= 3 && ord($body[0]) === 0xFF && ord($body[1]) === 0xD8 && ord($body[2]) === 0xFF;
        }
        if ($type === 'image/gif') {
            return strlen($body) >= 6 && preg_match('/^GIF8[79]a$/', substr($body, 0, 6)) === 1;
        }
        if ($type === 'image/webp') {
            return strlen($body) >= 12 && substr($body, 0, 4) === 'RIFF' && substr($body, 8, 12) === 'WEBP';
        }
        if ($type === 'image/svg+xml') {
            $head = strtolower(ltrim(substr($body, 0, 300)));
            return str_starts_with($head, '<svg') || (str_starts_with($head, '<?xml') && preg_match('/<svg[\s>]/', $head) === 1);
        }
        return false;
    }

    private function processUploads(array $request, string $method, string $downloadName): array
    {
        if ($method === 'GET') {
            if (preg_match(self::UPLOAD_NAME_PATTERN, $downloadName) !== 1) {
                return $this->jsonResponse(404, ['ok' => false, 'error' => 'Not found']);
            }
            $data = $this->readPrivate($this->dirs['uploads'] . '/' . $downloadName);
            if ($data === null) {
                return $this->jsonResponse(404, ['ok' => false, 'error' => 'Not found']);
            }
            $user = ['id' => 'anonymous', 'role' => 'guest'];
            if (isset($this->options['authenticate']) && is_callable($this->options['authenticate'])) {
                try {
                    $authenticated = $this->normalizeUser(($this->options['authenticate'])([
                        'method' => $request['method'], 'path' => $request['path'],
                        'headers' => $request['headers'], 'query' => $request['query'], 'ip' => $request['ip'],
                    ]));
                    if ($authenticated !== null) {
                        $user = $authenticated;
                    }
                } catch (Throwable $err) {
                    // A public upload URL stays readable when the session probe fails.
                }
            }
            if (!$this->authorize('uploads.read', $user, ['filename' => $downloadName, 'request' => $request])) {
                return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
            }
            $ext = pathinfo($downloadName, PATHINFO_EXTENSION);
            $headers = array_merge([
                'Content-Type' => self::MIME_BY_EXT[$ext] ?? 'application/octet-stream',
                'Content-Length' => (string)strlen($data),
                'Cache-Control' => 'private, max-age=60',
                'X-Content-Type-Options' => 'nosniff',
            ], self::SECURITY_HEADERS, [
                'Content-Security-Policy' => $ext === 'svg' ? "sandbox; default-src 'none'" : "default-src 'none'",
            ]);
            if ($ext === 'svg') {
                $headers['Content-Disposition'] = 'attachment; filename="' . $downloadName . '"';
            }
            return ['status' => 200, 'headers' => $headers, 'body' => $data];
        }
        $write = $method !== 'GET' && $method !== 'HEAD';
        if ($method !== 'POST') {
            return $this->jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed'], ['Allow' => 'POST']);
        }
        if (!$this->originAllowed($request, $write)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Origin is not allowed or the request is cross-site']);
        }
        $this->enforceRate($request, 'uploads');
        $user = $this->resolveUser($request, 'uploads');
        if (!$this->csrfAllowed($request, $user, null)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'CSRF token is missing or invalid']);
        }
        if (!$this->canWrite($user)) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'This role cannot write']);
        }
        $type = self::mediaType($request['headers']);
        if (!isset(self::UPLOAD_TYPES[$type])) {
            return $this->jsonResponse(415, ['ok' => false, 'error' => 'Upload type is not allowed']);
        }
        $spec = self::UPLOAD_TYPES[$type];
        $filename = trim((string)(self::headerOf($request, 'x-filename') ?? ''));
        if ($filename === '' || strlen($filename) > 128 || preg_match('/^[A-Za-z0-9._-]+$/', $filename) !== 1 || str_contains($filename, '..')) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Invalid upload filename']);
        }
        $ext = strtolower((string)pathinfo($filename, PATHINFO_EXTENSION));
        $allowedExt = $spec['ext'] === 'jpg' ? ['jpg', 'jpeg'] : [$spec['ext']];
        if (!in_array($ext, $allowedExt, true)) {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Filename extension does not match the content type']);
        }
        if (!$this->authorize('uploads.write', $user, ['filename' => $filename, 'contentType' => $type, 'request' => $request])) {
            return $this->jsonResponse(403, ['ok' => false, 'error' => 'Forbidden']);
        }
        $body = $this->readBody($request, $this->maxUploadBytes);
        if ($body === '') {
            return $this->jsonResponse(400, ['ok' => false, 'error' => 'Upload body is empty']);
        }
        if (!self::uploadMatch($type, $body)) {
            return $this->jsonResponse(415, ['ok' => false, 'error' => 'Upload content does not match the content type']);
        }
        $id = bin2hex(random_bytes(16));
        $storedName = $id . '.' . $spec['ext'];
        $this->writePrivate($this->dirs['uploads'] . '/' . $storedName, $body);
        $this->writePrivate($this->dirs['uploads'] . '/' . $id . '.json', json_encode([
            'id' => $id, 'owner' => $user['id'], 'contentType' => $spec['type'],
            'originalName' => $filename, 'size' => strlen($body), 'saved' => gmdate('c'),
        ], JSON_UNESCAPED_SLASHES) . "\n");
        return $this->jsonResponse(200, [
            'ok' => true, 'id' => $id, 'url' => $this->uploadsPrefix . $storedName,
            'contentType' => $spec['type'], 'size' => strlen($body),
        ]);
    }

    // ------------------------------------------------------------------ routing

    private function routeNameOf(string $path): ?string
    {
        $clean = strlen($path) > 1 ? rtrim($path, '/') : $path;
        if ($clean === $this->routes['save']) {
            return 'save';
        }
        if ($clean === $this->routes['revisions']) {
            return 'revisions';
        }
        if ($clean === $this->routes['forms']) {
            return 'forms';
        }
        if ($clean === $this->routes['uploads']) {
            return 'uploads';
        }
        $prefix = rtrim($this->routes['uploads'], '/') . '/';
        if (str_starts_with($path, $prefix)) {
            return 'upload-download';
        }
        return null;
    }

    private function dispatch(array $request): array
    {
        $method = $request['method'];
        $route = $this->routeNameOf($request['path']);
        if ($route === null) {
            return $this->jsonResponse(404, ['ok' => false, 'error' => 'Not found']);
        }
        if ($route === 'save') {
            return $this->processSave($request, $method);
        }
        if ($route === 'revisions') {
            return $this->processRevisions($request, $method);
        }
        if ($route === 'forms') {
            return $this->processForms($request, $method);
        }
        if ($route === 'upload-download') {
            if ($method !== 'GET') {
                return $this->jsonResponse(405, ['ok' => false, 'error' => 'Method not allowed'], ['Allow' => 'GET']);
            }
            $prefix = rtrim($this->routes['uploads'], '/') . '/';
            return $this->processUploads($request, $method, substr($request['path'], strlen($prefix)));
        }
        return $this->processUploads($request, $method, '');
    }
}
