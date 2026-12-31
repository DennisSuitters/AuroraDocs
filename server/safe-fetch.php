<?php
/**
 * Safe server-side fetch for untrusted addresses in PHP.
 *
 * This mirrors server/safe-fetch.mjs: only allowlisted http/https hosts, no credentials in the
 * URL, no private or special network addresses after name lookup, revalidation of every redirect,
 * a response size cap, MIME checking, a timeout and no cookies or credentials. The resolved
 * address is pinned with CURLOPT_RESOLVE so a second DNS answer cannot change the target.
 *
 *   require __DIR__ . '/server/safe-fetch.php';
 *   $result = aurora_safe_fetch($url, [
 *       'allowedHosts' => ['example.com', '*.trusted.example'],
 *       'allowedMimeTypes' => ['text/html', 'application/json']
 *   ]);
 *
 * Failures throw AuroraSafeFetchException with a stable errorCode.
 */
declare(strict_types=1);

final class AuroraSafeFetchException extends RuntimeException
{
    public string $errorCode;
    public ?int $httpStatus;

    public function __construct(string $errorCode, string $message, ?int $httpStatus = null)
    {
        parent::__construct($message);
        $this->errorCode = $errorCode;
        $this->httpStatus = $httpStatus;
    }
}

function aurora_safe_fetch_fail(string $code, string $message, ?int $httpStatus = null): void
{
    throw new AuroraSafeFetchException($code, $message, $httpStatus);
}

/** Parse a strict dotted IPv4 address to an unsigned integer, or null. */
function aurora_safe_fetch_parse_ipv4(string $ip): ?int
{
    if (!preg_match('/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/', $ip)) {
        return null;
    }
    $value = 0;
    foreach (explode('.', $ip) as $part) {
        $number = (int)$part;
        if ($number < 0 || $number > 255) {
            return null;
        }
        $value = ($value * 256) + $number;
    }
    return $value;
}

/** @return array<int, array{base:int, prefix:int}> */
function aurora_safe_fetch_ipv4_ranges(): array
{
    static $ranges = null;
    if ($ranges === null) {
        $raw = [
            ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
            ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
            ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
            ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]
        ];
        $ranges = [];
        foreach ($raw as [$base, $prefix]) {
            $ranges[] = ['base' => (int)aurora_safe_fetch_parse_ipv4($base), 'prefix' => $prefix];
        }
    }
    return $ranges;
}

function aurora_safe_fetch_ipv4_blocked(int $value): bool
{
    foreach (aurora_safe_fetch_ipv4_ranges() as $range) {
        $prefix = $range['prefix'];
        $mask = $prefix === 0 ? 0 : ((0xFFFFFFFF << (32 - $prefix)) & 0xFFFFFFFF);
        if (($value & $mask) === ($range['base'] & $mask)) {
            return true;
        }
    }
    return false;
}

/** Convert an IPv6 literal to 16 raw bytes, or null when it is not valid. */
function aurora_safe_fetch_parse_ipv6(string $ip): ?string
{
    if ($ip === '' || str_contains($ip, '%') || !str_contains($ip, ':')) {
        return null;
    }
    $ip = strtolower(trim($ip));
    if (str_contains($ip, '.')) {
        $lastColon = strrpos($ip, ':');
        if ($lastColon === false) {
            return null;
        }
        $v4 = aurora_safe_fetch_parse_ipv4(substr($ip, $lastColon + 1));
        if ($v4 === null) {
            return null;
        }
        $ip = substr($ip, 0, $lastColon + 1)
            . sprintf('%x:%x', ($v4 >> 16) & 0xFFFF, $v4 & 0xFFFF);
    }
    $halves = explode('::', $ip);
    if (count($halves) > 2) {
        return null;
    }
    $left = $halves[0] !== '' ? explode(':', $halves[0]) : [];
    $right = (count($halves) === 2 && $halves[1] !== '') ? explode(':', $halves[1]) : [];
    if (count($halves) === 2) {
        $zeros = 8 - count($left) - count($right);
        if ($zeros < 1) {
            return null;
        }
        $parts = array_merge($left, array_fill(0, $zeros, '0'), $right);
    } else {
        $parts = $left;
    }
    if (count($parts) !== 8) {
        return null;
    }
    $numbers = [];
    foreach ($parts as $part) {
        if (!preg_match('/^[0-9a-f]{1,4}$/', $part)) {
            return null;
        }
        $numbers[] = hexdec($part);
    }
    return pack('n*', ...$numbers);
}

function aurora_safe_fetch_v6_in_prefix(string $binary, string $base, int $prefix): bool
{
    $baseBinary = aurora_safe_fetch_parse_ipv6($base);
    if ($baseBinary === null || $prefix < 0 || $prefix > 128) {
        return false;
    }
    if ($prefix === 0) {
        return true;
    }
    $bytes = intdiv($prefix, 8);
    $bits = $prefix % 8;
    if (substr($binary, 0, $bytes) !== substr($baseBinary, 0, $bytes)) {
        return false;
    }
    if ($bits === 0) {
        return true;
    }
    $mask = (0xFF << (8 - $bits)) & 0xFF;
    return (ord($binary[$bytes]) & $mask) === (ord($baseBinary[$bytes]) & $mask);
}

function aurora_safe_fetch_ipv4_from_bytes(string $bytes): ?int
{
    if (strlen($bytes) !== 4) {
        return null;
    }
    $unpacked = unpack('N', $bytes);
    return $unpacked === false ? null : (int)$unpacked[1];
}

/** True when the address is unsafe to connect to. Invalid input is blocked. */
function aurora_safe_fetch_is_private_ip(string $address): bool
{
    $ip = trim($address);
    if (str_starts_with($ip, '[') && str_ends_with($ip, ']')) {
        $ip = substr($ip, 1, -1);
    }
    if ($ip === '' || str_contains($ip, '%')) {
        return true;
    }
    $v4 = aurora_safe_fetch_parse_ipv4($ip);
    if ($v4 !== null) {
        return aurora_safe_fetch_ipv4_blocked($v4);
    }
    $binary = aurora_safe_fetch_parse_ipv6($ip);
    if ($binary === null) {
        return true;
    }
    $blocked = [
        ['::', 96], ['::ffff:0:0', 96], ['64:ff9b:1::', 48], ['100::', 64],
        ['2001::', 32], ['2001:2::', 48], ['2001:10::', 28], ['2001:20::', 28],
        ['2001:db8::', 32], ['3fff::', 20], ['fc00::', 7], ['fe80::', 10],
        ['fec0::', 10], ['ff00::', 8]
    ];
    foreach ($blocked as [$base, $prefix]) {
        if (aurora_safe_fetch_v6_in_prefix($binary, $base, $prefix)) {
            return true;
        }
    }
    // NAT64 and 6to4 carry an IPv4 address in the address bits.
    if (aurora_safe_fetch_v6_in_prefix($binary, '64:ff9b::', 96)) {
        $embedded = aurora_safe_fetch_ipv4_from_bytes(substr($binary, 12, 4));
        return $embedded === null || aurora_safe_fetch_ipv4_blocked($embedded);
    }
    if (aurora_safe_fetch_v6_in_prefix($binary, '2002::', 16)) {
        $embedded = aurora_safe_fetch_ipv4_from_bytes(substr($binary, 2, 4));
        return $embedded === null || aurora_safe_fetch_ipv4_blocked($embedded);
    }
    return false;
}

function aurora_safe_fetch_normalize_host(string $hostname): string
{
    $host = strtolower(trim($hostname));
    if (str_starts_with($host, '[') && str_ends_with($host, ']')) {
        $host = substr($host, 1, -1);
    }
    $host = rtrim($host, '.');
    if ($host === '' || preg_match('/[\s\\\\\/%]/', $host) || preg_match('/[\x00-\x1F\x7F]/', $host)) {
        return '';
    }
    return $host;
}

/** True when the host matches the allowlist. Wildcards are only `*.example.com`. */
function aurora_safe_fetch_host_allowed(string $hostname, $allowedHosts): bool
{
    $host = aurora_safe_fetch_normalize_host($hostname);
    if ($host === '') {
        return false;
    }
    if (is_string($allowedHosts)) {
        $entries = explode(',', $allowedHosts);
    } elseif (is_array($allowedHosts)) {
        $entries = $allowedHosts;
    } else {
        return false;
    }
    foreach ($entries as $raw) {
        $entry = rtrim(strtolower(trim((string)$raw)), '.');
        if ($entry === '') {
            continue;
        }
        if (str_starts_with($entry, '*.')) {
            $suffix = substr($entry, 1);
            if (strlen($host) > strlen($suffix) && str_ends_with($host, $suffix)) {
                return true;
            }
        } elseif ($host === $entry) {
            return true;
        }
    }
    return false;
}

function aurora_safe_fetch_mime_allowed(string $contentType, ?array $allowedMimeTypes = null): bool
{
    $allowed = $allowedMimeTypes ?? ['text/html', 'text/plain', 'application/json'];
    if (!$allowed) {
        return false;
    }
    $type = strtolower(trim(explode(';', $contentType, 2)[0]));
    if ($type === '') {
        return false;
    }
    foreach ($allowed as $entry) {
        if (!is_string($entry)) {
            continue;
        }
        $pattern = strtolower(trim(explode(';', $entry, 2)[0]));
        if ($pattern === '') {
            continue;
        }
        if ($pattern === '*/*' || $pattern === $type) {
            return true;
        }
        if (str_ends_with($pattern, '/*') && str_starts_with($type, substr($pattern, 0, -1))) {
            return true;
        }
    }
    return false;
}

/** Validate scheme, credentials and allowlist without a network lookup. */
function aurora_safe_fetch_validate_url(string $url, array $options = []): array
{
    if ($url === '' || preg_match('/[\x00-\x1F\x7F]/', $url) || str_contains($url, '\\')) {
        aurora_safe_fetch_fail('INVALID_URL', 'URL contains invalid characters');
    }
    $url = trim($url);
    $authority = explode('/', explode('?', explode('#', preg_replace('#^[a-z][a-z0-9+.-]*://#i', '', $url), 1)[0], 1)[0], 2)[0];
    if (str_contains($authority, '@')) {
        aurora_safe_fetch_fail('CREDENTIALS', 'URLs with credentials are not allowed');
    }
    $parts = parse_url($url);
    if (!is_array($parts)) {
        aurora_safe_fetch_fail('INVALID_URL', 'URL could not be parsed');
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    if ($scheme !== 'http' && $scheme !== 'https') {
        aurora_safe_fetch_fail('BAD_SCHEME', 'Only http and https URLs are allowed');
    }
    if (array_key_exists('user', $parts) || array_key_exists('pass', $parts)) {
        aurora_safe_fetch_fail('CREDENTIALS', 'URLs with credentials are not allowed');
    }
    $host = aurora_safe_fetch_normalize_host((string)($parts['host'] ?? ''));
    if ($host === '') {
        aurora_safe_fetch_fail('INVALID_URL', 'URL has no valid host');
    }
    if (!aurora_safe_fetch_host_allowed($host, $options['allowedHosts'] ?? [])) {
        aurora_safe_fetch_fail('HOST_NOT_ALLOWED', 'Host is not allowed: ' . $host);
    }
    $defaultPort = $scheme === 'https' ? 443 : 80;
    $port = isset($parts['port']) ? (int)$parts['port'] : $defaultPort;
    if ($port < 1 || $port > 65535) {
        aurora_safe_fetch_fail('INVALID_URL', 'URL has an invalid port');
    }
    return [
        'scheme' => $scheme,
        'host' => $host,
        'port' => $port,
        'path' => (string)($parts['path'] ?? ''),
        'query' => array_key_exists('query', $parts) ? (string)$parts['query'] : null
    ];
}

function aurora_safe_fetch_build_url(array $parts): string
{
    $host = str_contains($parts['host'], ':') ? '[' . $parts['host'] . ']' : $parts['host'];
    $defaultPort = $parts['scheme'] === 'https' ? 443 : 80;
    $port = (int)$parts['port'] === $defaultPort ? '' : ':' . (int)$parts['port'];
    $path = (string)($parts['path'] ?? '');
    if ($path === '' || $path[0] !== '/') {
        $path = '/' . $path;
    }
    $query = isset($parts['query']) && $parts['query'] !== '' ? '?' . $parts['query'] : '';
    return $parts['scheme'] . '://' . $host . $port . $path . $query;
}

function aurora_safe_fetch_default_resolver(string $host): array
{
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        return [$host];
    }
    $ips = [];
    $records = @dns_get_record($host, DNS_A | DNS_AAAA);
    if (is_array($records)) {
        foreach ($records as $record) {
            if (!empty($record['ip'])) {
                $ips[] = (string)$record['ip'];
            }
            if (!empty($record['ipv6'])) {
                $ips[] = (string)$record['ipv6'];
            }
        }
    }
    if (!$ips) {
        $v4 = @gethostbynamel($host);
        if (is_array($v4)) {
            $ips = $v4;
        }
    }
    return array_values(array_unique($ips));
}

/** Resolve a validated URL and refuse the request when any answer is a blocked address. */
function aurora_safe_fetch_resolve(string $host, array $options = []): string
{
    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $addresses = [$host];
    } else {
        $resolver = $options['resolver'] ?? 'aurora_safe_fetch_default_resolver';
        try {
            $result = is_callable($resolver) ? $resolver($host) : [];
        } catch (Throwable $err) {
            aurora_safe_fetch_fail('DNS_FAILED', 'Host lookup failed: ' . $host);
        }
        $addresses = [];
        foreach ((is_array($result) ? $result : [$result]) as $entry) {
            if (is_array($entry) && isset($entry['address'])) {
                $entry = $entry['address'];
            }
            if (is_string($entry) && $entry !== '') {
                $addresses[] = $entry;
            }
        }
    }
    if (!$addresses) {
        aurora_safe_fetch_fail('DNS_FAILED', 'Host has no addresses: ' . $host);
    }
    $addressCheck = $options['addressCheck'] ?? null;
    foreach ($addresses as $address) {
        $allowed = true;
        if (is_callable($addressCheck)) {
            try {
                $allowed = (bool)$addressCheck($address);
            } catch (Throwable $err) {
                $allowed = false;
            }
        } else {
            $allowed = !aurora_safe_fetch_is_private_ip($address);
        }
        if (!$allowed) {
            aurora_safe_fetch_fail('PRIVATE_ADDRESS', 'Address is not allowed: ' . $address);
        }
    }
    return $addresses[0];
}

/** @return array<int, string> */
function aurora_safe_fetch_clean_headers($headers): array
{
    $forbidden = [
        'cookie', 'cookie2', 'authorization', 'proxy-authorization', 'host', 'connection',
        'content-length', 'transfer-encoding', 'upgrade', 'keep-alive', 'te', 'trailer'
    ];
    $out = [];
    $lower = [];
    if (is_array($headers)) {
        foreach ($headers as $name => $value) {
            $name = (string)$name;
            if (!preg_match('/^[A-Za-z0-9!#$%&\'*+.^_`|~-]+$/', $name)) {
                continue;
            }
            $key = strtolower($name);
            if (in_array($key, $forbidden, true) || str_starts_with($key, 'proxy-')) {
                continue;
            }
            $value = is_array($value) ? implode(', ', array_map('strval', $value)) : (string)$value;
            if (preg_match('/[\r\n]/', $value)) {
                continue;
            }
            $out[] = $name . ': ' . $value;
            $lower[$key] = true;
        }
    }
    if (empty($lower['accept'])) {
        $out[] = 'Accept: */*';
    }
    if (empty($lower['user-agent'])) {
        $out[] = 'User-Agent: AuroraDocs-safe-fetch/1.0';
    }
    return $out;
}

function aurora_safe_fetch_join_url(array $base, string $location): string
{
    $location = trim($location);
    if ($location === '') {
        aurora_safe_fetch_fail('INVALID_URL', 'Redirect location is empty');
    }
    if (preg_match('/^[a-z][a-z0-9+.-]*:/i', $location)) {
        return $location;
    }
    if (str_starts_with($location, '//')) {
        return $base['scheme'] . ':' . $location;
    }
    $next = $base;
    if (str_starts_with($location, '#')) {
        return aurora_safe_fetch_build_url($base) . $location;
    }
    if (str_starts_with($location, '?')) {
        $next['query'] = substr($location, 1);
        return aurora_safe_fetch_build_url($next);
    }
    $query = null;
    $hashPos = strpos($location, '#');
    if ($hashPos !== false) {
        $location = substr($location, 0, $hashPos);
    }
    $queryPos = strpos($location, '?');
    if ($queryPos !== false) {
        $query = substr($location, $queryPos + 1);
        $location = substr($location, 0, $queryPos);
    }
    $path = $location;
    if (!str_starts_with($path, '/')) {
        $basePath = $base['path'] !== '' ? $base['path'] : '/';
        $dir = substr($basePath, 0, (int)strrpos($basePath, '/') + 1);
        $path = $dir . $path;
    }
    $segments = [];
    foreach (explode('/', $path) as $segment) {
        if ($segment === '' || $segment === '.') {
            continue;
        }
        if ($segment === '..') {
            array_pop($segments);
            continue;
        }
        $segments[] = $segment;
    }
    $next['path'] = '/' . implode('/', $segments);
    $next['query'] = $query;
    return aurora_safe_fetch_build_url($next);
}

/** One HTTP request with the resolved address pinned through CURLOPT_RESOLVE. */
function aurora_safe_fetch_once(
    array $parts,
    string $address,
    string $method,
    array $headers,
    array $allowedMimeTypes,
    int $maxBytes,
    int $timeoutMs
): array {
    if (!function_exists('curl_init')) {
        aurora_safe_fetch_fail('UNSUPPORTED', 'The PHP curl extension is required for safe_fetch');
    }
    $url = aurora_safe_fetch_build_url($parts);
    $ch = curl_init();
    if ($ch === false) {
        aurora_safe_fetch_fail('FETCH_FAILED', 'curl could not start');
    }
    $responseHeaders = [];
    $body = '';
    $bytes = 0;
    $tooLarge = false;
    $headerFn = static function ($curl, string $line) use (&$responseHeaders): int {
        $length = strlen($line);
        $trimmed = trim($line);
        if ($trimmed === '') {
            return $length;
        }
        if (preg_match('#^HTTP/\S+\s+\d{3}#i', $trimmed)) {
            $responseHeaders = [];
            return $length;
        }
        $colon = strpos($trimmed, ':');
        if ($colon !== false) {
            $name = strtolower(trim(substr($trimmed, 0, $colon)));
            $value = trim(substr($trimmed, $colon + 1));
            if ($name !== '') {
                $responseHeaders[$name] = isset($responseHeaders[$name])
                    ? $responseHeaders[$name] . ', ' . $value : $value;
            }
        }
        return $length;
    };
    $writeFn = static function ($curl, string $chunk) use (&$body, &$bytes, $maxBytes, &$tooLarge): int {
        $length = strlen($chunk);
        $bytes += $length;
        if ($bytes > $maxBytes) {
            $tooLarge = true;
            return 0;
        }
        $body .= $chunk;
        return $length;
    };
    $options = [
        CURLOPT_URL => $url,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_MAXREDIRS => 0,
        CURLOPT_RETURNTRANSFER => false,
        CURLOPT_HEADER => false,
        CURLOPT_HEADERFUNCTION => $headerFn,
        CURLOPT_WRITEFUNCTION => $writeFn,
        CURLOPT_TIMEOUT_MS => max(1, $timeoutMs),
        CURLOPT_CONNECTTIMEOUT_MS => max(1, $timeoutMs),
        CURLOPT_NOSIGNAL => true,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_PROXY => '',
        CURLOPT_HTTPHEADER => $headers
    ];
    if (defined('CURLOPT_PROTOCOLS') && defined('CURLPROTO_HTTP') && defined('CURLPROTO_HTTPS')) {
        $options[CURLOPT_PROTOCOLS] = CURLPROTO_HTTP | CURLPROTO_HTTPS;
    }
    if ($method === 'HEAD') {
        $options[CURLOPT_NOBODY] = true;
    } else {
        $options[CURLOPT_HTTPGET] = true;
    }
    if (!filter_var($parts['host'], FILTER_VALIDATE_IP)) {
        $pin = str_contains($address, ':') ? '[' . $address . ']' : $address;
        $options[CURLOPT_RESOLVE] = [$parts['host'] . ':' . $parts['port'] . ':' . $pin];
    }
    curl_setopt_array($ch, $options);
    $exec = curl_exec($ch);
    $errno = curl_errno($ch);
    $error = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);

    if ($tooLarge) {
        aurora_safe_fetch_fail('TOO_LARGE', 'Response is larger than ' . $maxBytes . ' bytes');
    }
    if ($errno === CURLE_OPERATION_TIMEDOUT) {
        aurora_safe_fetch_fail('TIMEOUT', 'Request timed out');
    }
    if ($exec === false) {
        aurora_safe_fetch_fail('FETCH_FAILED', $error !== '' ? $error : 'Request failed');
    }
    if ($status >= 300 && $status < 400) {
        return [
            'status' => $status,
            'headers' => $responseHeaders,
            'contentType' => $responseHeaders['content-type'] ?? '',
            'body' => null,
            'bytes' => 0
        ];
    }
    if ($status < 200 || $status >= 300) {
        aurora_safe_fetch_fail('HTTP_ERROR', 'HTTP status ' . $status, $status);
    }
    $contentType = $responseHeaders['content-type'] ?? '';
    if (!aurora_safe_fetch_mime_allowed($contentType, $allowedMimeTypes)) {
        aurora_safe_fetch_fail('BAD_CONTENT_TYPE', 'Content-Type is not allowed: ' . ($contentType !== '' ? $contentType : '(none)'));
    }
    return [
        'status' => $status,
        'headers' => $responseHeaders,
        'contentType' => $contentType,
        'body' => $method === 'HEAD' ? '' : $body,
        'bytes' => $method === 'HEAD' ? 0 : strlen($body)
    ];
}

/**
 * Fetch a URL with SSRF protection.
 *
 * Options: allowedHosts (required), allowedMimeTypes, maxBytes, maxRedirects, timeoutMs, headers,
 * method (GET or HEAD), resolver and addressCheck (seams for tests and controlled deployments).
 */
function aurora_safe_fetch(string $url, array $options = []): array
{
    $allowedHosts = $options['allowedHosts'] ?? null;
    if (!is_array($allowedHosts) && !is_string($allowedHosts)) {
        aurora_safe_fetch_fail('HOST_NOT_ALLOWED', 'An allowedHosts list is required');
    }
    $allowedMimeTypes = $options['allowedMimeTypes'] ?? ['text/html', 'text/plain', 'application/json'];
    if (!is_array($allowedMimeTypes)) {
        aurora_safe_fetch_fail('INVALID_OPTION', 'allowedMimeTypes must be an array');
    }
    $maxBytes = array_key_exists('maxBytes', $options) ? (int)$options['maxBytes'] : 2 * 1024 * 1024;
    if ($maxBytes < 0) {
        aurora_safe_fetch_fail('INVALID_OPTION', 'maxBytes must be a non-negative number');
    }
    $maxRedirects = array_key_exists('maxRedirects', $options) ? (int)$options['maxRedirects'] : 5;
    if ($maxRedirects < 0) {
        aurora_safe_fetch_fail('INVALID_OPTION', 'maxRedirects must be a non-negative integer');
    }
    $timeoutMs = array_key_exists('timeoutMs', $options) ? (int)$options['timeoutMs'] : 10000;
    if ($timeoutMs <= 0) {
        aurora_safe_fetch_fail('INVALID_OPTION', 'timeoutMs must be a positive number');
    }
    $method = strtoupper((string)($options['method'] ?? 'GET'));
    if ($method !== 'GET' && $method !== 'HEAD') {
        aurora_safe_fetch_fail('BAD_METHOD', 'Only GET and HEAD are allowed');
    }
    $headers = aurora_safe_fetch_clean_headers($options['headers'] ?? []);
    $deadline = hrtime(true) + ($timeoutMs * 1_000_000);
    $currentUrl = $url;
    $redirects = 0;

    for (;;) {
        $parts = aurora_safe_fetch_validate_url($currentUrl, $options);
        $address = aurora_safe_fetch_resolve($parts['host'], $options);
        $remainingNs = $deadline - hrtime(true);
        if ($remainingNs <= 0) {
            aurora_safe_fetch_fail('TIMEOUT', 'Request timed out');
        }
        $remainingMs = (int)max(1, intdiv($remainingNs, 1_000_000));
        $result = aurora_safe_fetch_once(
            $parts, $address, $method, $headers, $allowedMimeTypes, $maxBytes, $remainingMs
        );
        if ($result['status'] >= 300 && $result['status'] < 400) {
            $location = $result['headers']['location'] ?? '';
            if ($location === '') {
                aurora_safe_fetch_fail('HTTP_ERROR', 'Redirect response has no Location header', $result['status']);
            }
            if ($redirects >= $maxRedirects) {
                aurora_safe_fetch_fail('REDIRECT_LIMIT', 'Too many redirects');
            }
            $redirects++;
            $currentUrl = aurora_safe_fetch_join_url($parts, $location);
            continue;
        }
        return [
            'url' => aurora_safe_fetch_build_url($parts),
            'status' => $result['status'],
            'contentType' => $result['contentType'],
            'headers' => $result['headers'],
            'body' => $result['body'],
            'bytes' => $result['bytes']
        ];
    }
}
