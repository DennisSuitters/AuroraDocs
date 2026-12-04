<?php
/**
 * AuroraFM — minimal backend.
 * Actions (GET ?action=…, POST where noted):
 *   list            ?dir= subfolder browse ("_trash" lists the trash, "_recent"
 *                   the newest uploads); optional &sort=name|newest&rev=1 and
 *                   &limit=&offset= server-side pagination (page_size config)
 *   search          ?q= — recursive filename search across all folders
 *   upload   POST   one file per request (fields: "file", "dir",
 *                   "replace=1" overwrites same-name files) → JSON asset
 *   rename   POST   {file, dir, to} — rename file (keeps extension)
 *   move     POST   {file, dir, to} — move file + thumb/poster
 *   copy     POST   {file, dir, to} — copy file + thumb/poster ({type:"dir",
 *                   name, dir, to} copies a whole folder recursively)
 *   folderinfo  GET ?dir= — recursive items/subfolders/bytes of a folder
 *   exif        GET ?file=&dir= — EXIF subset for the details drawer
 *   upload   POST   one file per request (fields: "file", "dir",
 *                   "replace=1" overwrites same-name files) → JSON asset;
 *                   chunked mode when "chunk_index" is present (fields:
 *                   chunk_index, chunk_total, chunk_id, name — parts are
 *                   staged under uploads/.staging and assembled on the last)
 *   delete   POST   {file, dir} — soft-delete: move to the trash (uploads/.trash)
 *   restore  POST   {file, dir} — move a trashed file back into uploads
 *   purge    POST   {file, dir} — permanently delete a trashed file
 *   empty_trash POST  permanently delete everything in the trash
 *   import   POST   {service, url, dir?} — download a stock image into uploads
 *   meta     POST   {file, dir?, alt?, title?, tags?} — store per-file
 *                   alt/title/tags overrides in the <base>.fm.json sidecar
 *   tags     GET    — tag names with usage counts across the library
 *   activity GET    — the server activity log (config 'activity', 0 = off)
 *   hash     GET ?file=&dir= — MD5 + SHA-256 checksums of a stored file
 *   textget  GET ?file=&dir= — text-file content for the built-in editor
 *   textput  POST   {file, dir?, text} — write a text file back (config
 *                   'text_edit', previous bytes become a version copy)
 *   fetchurl POST   {url, dir?} — fetch a remote https file into uploads
 *                   (opt-in via config 'fetch_url'; SSRF-guarded)
 *   unzip    POST   {file, dir?} — extract a zip archive into a new folder
 *   apikeynew POST   {label, scope, days?} — mint an API key (plaintext shown
 *                    once); apikeylist / apikeyrevoke manage the rest.
 *                    Requests may authenticate with X-FM-Key (or ?key=) —
 *                    scope 'read' blocks every write action (v3.77)
 *   presence POST   {path, edit, gone} — editing-presence heartbeat; the
 *                    editor warns before a second person saves over (v3.77)
 *   pubset   POST   {file, dir?, pub} — schedule publishing (sidecar 'pub');
 *                    future-dated files stay out of shares and search (v3.77)
 *   metacsv  POST   {csv, dir?, apply} — import titles/alt/tags from CSV
 *                    (columns: filename, title, alt, tags split on |) (v3.77)
 *   batchconvert POST {files:[{file,dir}], fmt, max?, quality?} — GD-convert
 *                   selected images into new copies, optionally downscaled
 *   asset    GET ?file=&dir= — stream an original from the remote store
 *                   (storage adapters; no JSON)
 *   sync     POST   — pull remote originals that are missing locally
 *   thumb    POST   {file, dir, data} — save a client-generated JPEG video poster
 *   proxy           stock-photo search (Unsplash / Pixabay)
 *   youtube         YouTube video search — keyless (scrapes youtube.com;
 *                   page 2+ continues through the public youtubei endpoint)
 *   variant  GET    {file, dir?, w} — on-the-fly cached image resize
 */
declare(strict_types=1);

$config = is_file(__DIR__ . '/fm-config.php') ? require __DIR__ . '/fm-config.php' : [];
$config += [
    'upload_dir' => 'uploads',
    'thumbs_dir' => 'thumbs',   // auto-generated previews (mirrors upload paths)
    'thumb_size' => 360,        // max px on the image's long edge
    'resize_max' => 2560,       // downscale huge uploads to this long-edge size (0 = keep original)
    'trash_dir'  => '.trash',   // soft-deleted files land here (inside uploads)
    'max_mb'     => 10,
    'unsplash'   => '',
    'pixabay'    => '',
    'youtube'    => false,      // true = show the YouTube tab (no API key needed)
    'import_url' => false,      // true = the Link/URL provider may save arbitrary https images (SSRF caution)
    'watermark' => '',          // path to a PNG watermark burned into uploaded images ('' = off)
    'watermark_pos' => 'br',    // tl | tc | tr | ml | mc | mr | bl | bc | br
    'watermark_op' => 100,      // watermark opacity percent (1-100)
    'auth'       => '',         // shared secret: requests must send it as ?token=,
                                // X-FM-Token header or POST body field ('' = off)
    'csrf'       => true,       // require the session token on state-changing POSTs
    'page_size'  => 0,          // files per page (0 = always load every file)
    'recents'    => 12,         // entries in the Recents view
    'convert'    => '',         // 'webp' converts jpg/png uploads in place ('' = keep original)
    'quota'      => 0,          // total uploads budget in bytes (0 = unlimited); the count bar shows it
    'chunk_size' => 0,          // chunked uploads for large files, chunk size in bytes (0 = single request)
    'versions'   => 3,          // previous versions kept when a file is overwritten (0 = off)
    'ffmpeg'     => '',         // server-side video thumbnails: '' = off, 'auto' detects ffmpeg/
                                // ffmpegthumbnailer, or an explicit binary path
    'activity'   => 100,        // entries kept in the server activity log (0 = off)
    'rate_limit' => 0,          // failed (401/403) requests per minute per IP before a 60s lockout (0 = off)
    'session_minutes' => 0,     // with 'auth': 'config' issues a signed session token valid this long;
                                // the client uses it instead of the raw secret (0 = send the secret every time)
    'exif_strip'  => false,     // true = drop ALL EXIF from JPEG uploads (GD re-encode);
                                // 'gps' = surgical: remove only the GPS/location IFD (v3.67)
    'fetch_url'  => false,      // true = allow "Upload from URL" (SSRF caution)
    'text_edit'  => true,       // allow the built-in text editor to write text files
    'storage'    => [],         // remote storage adapter — e.g. ['type'=>'s3', 'key'=>'',
                                //   'secret'=>'', 'region'=>'', 'bucket'=>'', 'prefix'=>'',
                                //   'endpoint'=>'', 'public'=>''] or ['type'=>'webdav',
                                //   'base'=>'https://host/dav/', 'user'=>'', 'pass'=>'']
    'permissions' => [          // server-enforced write permissions — set false to lock the manager down
        'upload' => true, 'delete' => true, 'rename' => true, 'move' => true, 'newdir' => true,
    ],
    'roles'        => [],       // v3.77: name => permission overrides — e.g. ['viewer' => ['upload' => false, 'delete' => false]]
    'role'         => '',       // v3.77: the active role name; roles[$role] merges over 'permissions' (the CMS picks it per user)
    'maintenance'  => false,    // v3.77: true (or a message string) = every write action fails 503 while set
    'folder_quotas' => [],      // v3.77: rel dir => bytes; uploads/moves/copies into that folder fail past the budget (0 = off)
    'upload_rate'  => 0,        // v3.77: max uploaded bytes per minute per IP across single and chunked uploads (0 = off)
];

/* v3.77 per-role permissions: 'roles' maps a role name to permission
   overrides; 'role' picks the active one, so the CMS can hand each user
   kind its own capability set without changing the install defaults */
$FM_ROLES = is_array($config['roles'] ?? null) ? $config['roles'] : [];
$FM_ROLE = (string) ($config['role'] ?? '');
if ($FM_ROLE !== '' && is_array($FM_ROLES[$FM_ROLE] ?? null)) {
    $config['permissions'] = array_merge(
        is_array($config['permissions'] ?? null) ? $config['permissions'] : [],
        $FM_ROLES[$FM_ROLE]
    );
}

/* CSRF: every state-changing POST must carry the session token that the
   config action hands out. Read-only actions stay open. */
session_start();
if (empty($_SESSION['fm_token'])) {
    $_SESSION['fm_token'] = bin2hex(random_bytes(16));
}
$POST_ACTIONS = ['upload', 'rename', 'rename_dir', 'move', 'copy', 'mkdir', 'delete',
                 'delete_dir', 'restore', 'purge', 'empty_trash', 'import', 'thumb', 'rethumb',
                 'verrestore', 'verdel', 'meta', 'fetchurl', 'unzip', 'textput', 'batchconvert', 'sync',
                 'albumnew', 'albumren', 'albumdel', 'albumadd', 'albumrm',
                 'dirnote', 'labelset', 'searchsave', 'searchdel', 'sharereset', 'iptcwrite',
                 'apikeynew', 'apikeyrevoke', 'presence', 'pubset', 'metacsv',
                 'renametag', 'cleanup',
                 'backuprestore', 'ruleset', 'runrules', 'commentadd', 'comdel'];

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

try {
    $action = $_GET['action'] ?? '';
    rate_gate($config);      // locked-out IPs get 429 before anything runs
    /* v3.68 file request links: a signed ?req=… URL is public — it only
       ever uploads into the one folder it was issued for (the handler
       verifies the signature and exits; the manager itself stays gated) */
    if (isset($_GET['req'])) handle_public_request($config);
    /* v3.77 API keys: X-FM-Key / ?key= authenticate without a browser
       session — the key itself is the credential, so no CSRF token is
       expected; the key's scope ('read' | 'full') gates write actions */
    $FM_APIKEY = apikey_auth($config);
    if ($FM_APIKEY === null) require_auth($config);   // config 'auth': shared secret on every request
    /* v3.80: cleanup is method-routed — its GET scan stays read-only (no
       CSRF needed); only its POST sweep is a state change */
    $skipCsrf = $action === 'cleanup' && strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST';
    if (in_array($action, $POST_ACTIONS, true) && !empty($config['csrf']) && $FM_APIKEY === null && !$skipCsrf) {
        $tok = (string) ($_POST['token'] ?? '');
        if ($tok === '') {
            $j = json_decode((string) file_get_contents('php://input'), true);
            $tok = (string) ($j['token'] ?? '');
        }
        if (!hash_equals($_SESSION['fm_token'], $tok)) {
            fail('Invalid or missing CSRF token', 403);
        }
    }
    /* v3.77 maintenance: while set, every write action refuses with 503 —
       reads keep working so the manager stays browsable */
    if (in_array($action, $POST_ACTIONS, true) && maintenance_on($config)) fail(maintenance_msg($config), 503);
    /* v3.77: a read-scoped API key may never write */
    if ($FM_APIKEY !== null && $FM_APIKEY['scope'] === 'read' && in_array($action, $POST_ACTIONS, true)) {
        fail('This API key is read-only', 403);
    }
    switch ($action) {
        case 'apikeylist':  respond(apikey_list($config)); break;
        case 'apikeynew':   respond(apikey_new($config)); break;
        case 'apikeyrevoke': respond(apikey_revoke($config)); break;
        case 'presence':    respond(presence_beacon($config)); break;
        case 'pubset':      respond(pub_set($config)); break;
        case 'metacsv':     respond(meta_csv($config)); break;
        case 'config':  respond(services_config($config)); break;
        case 'health':  respond(health($config)); break;
        case 'list':
            purge_trash($config);   // config 'trash_days': auto-empty old trash
            respond(list_files($config)); break;
        case 'search':  respond(search_files($config)); break;
        case 'similar': respond(similar_files($config)); break;
        case 'duplicates': respond(duplicates_report($config)); break;
        case 'dirs':
            purge_trash($config);
            respond(['ok' => true, 'tree' => dir_tree($config, '', 8), 'trash' => trash_count($config),
                     'labels' => labels_read($config)]); break;
        case 'upload':  respond(upload($config)); break;
        case 'chunkstatus': respond(chunk_status($config)); break;
        case 'dupcheck': respond(dup_check($config)); break;
        case 'replace': respond(replace_file($config)); break;
        case 'transform': respond(transform_file($config)); break;
        case 'edit':    respond(save_edit($config)); break;
        case 'ann':     ann_svg($config); // streams the SVG layer; no JSON
        case 'share':   respond(share_files($config)); break;
        case 'sharefolder': respond(share_folder($config)); break;
        case 'landing': share_landing($config); break;   // streams; no JSON
        case 'sharelist': respond(share_list($config)); break;
        case 'sharerevoke': respond(share_revoke($config)); break;
        case 'sharereset': respond(share_reset($config)); break;
        case 'filerequest': respond(file_request($config)); break;
        case 'reqlist': respond(req_list($config)); break;
        case 'reqrevoke': respond(req_revoke($config)); break;
        case 'albums': respond(albums_list($config)); break;
        case 'albumnew': respond(album_new($config)); break;
        case 'albumren': respond(album_ren($config)); break;
        case 'albumdel': respond(album_del($config)); break;
        case 'albumadd': respond(album_add($config)); break;
        case 'albumrm': respond(album_rm($config)); break;
        case 'dirnote':  respond(dir_note($config, $_SERVER['REQUEST_METHOD'] ?? 'GET')); break;
        case 'labelset': respond(label_set($config)); break;
        case 'searches': respond(searches_list($config)); break;
        case 'searchsave': respond(search_save($config)); break;
        case 'searchdel': respond(search_del($config)); break;
            exit;
        case 'variant': variant_img($config); // streams the image; no JSON
            exit;
        case 'versions': respond(versions_report($config)); break;
        case 'verset':   respond(verset_file($config)); break;
        case 'verrestore': respond(verrestore_file($config)); break;
        case 'verdel':   respond(verdel_file($config)); break;
        case 'rename':  respond(rename_file($config)); break;
        case 'rename_dir': respond(rename_dir($config)); break;
        case 'move':    respond(move_file($config)); break;
        case 'copy':    respond(copy_file($config)); break;
        case 'folderinfo': respond(folder_info($config)); break;
        case 'exif':    respond(exif_info($config)); break;
        case 'geolist': respond(geolist_files($config)); break;
        case 'imglist': respond(imglist_files($config)); break;
        case 'mkdir':   respond(make_dir($config)); break;
        case 'delete':  respond(delete_file($config)); break;
        case 'delete_dir': respond(delete_dir($config)); break;
        case 'restore': respond(restore_file($config)); break;
        case 'purge':   respond(purge_file($config)); break;
        case 'empty_trash': respond(empty_trash($config)); break;
        case 'import':  respond(import_file($config)); break;
        case 'thumb':   respond(save_thumb($config)); break;
        case 'meta':    respond(meta_file($config)); break;
        case 'iptcwrite': respond(iptc_write($config)); break;
        case 'tags':    respond(tags_report($config)); break;
        case 'renametag': respond(tag_rename($config)); break;
        case 'backup':    backup_library($config); break;   // streams the zip; no JSON
        case 'backuprestore': respond(backup_restore($config)); break;
        case 'rules':     respond(rules_list($config)); break;
        case 'ruleset':   respond(rules_save($config)); break;
        case 'runrules':  respond(rules_run($config)); break;
        case 'comments':  respond(comments_get($config)); break;
        case 'commentadd': respond(comment_add($config)); break;
        case 'comdel':    respond(comment_del($config)); break;
        case 'audit':   audit_list($config); break;   // streams CSV when format=csv
        case 'cleanup': respond(cleanup_route($config, $_SERVER['REQUEST_METHOD'] ?? 'GET')); break;
        case 'activity': respond(activity_list($config)); break;
        case 'hash':    respond(hash_info($config)); break;
        case 'textget': respond(text_get($config)); break;
        case 'textput': respond(text_put($config)); break;
        case 'fetchurl': respond(fetch_url_file($config)); break;
        case 'unzip':   respond(unzip_file($config)); break;
        case 'batchconvert': respond(batch_convert($config)); break;
        case 'sync':    respond(st_sync_in($config)); break;
        case 'asset':   asset_stream($config); break;   // streams; no JSON
        case 'rethumb': respond(rethumb($config)); break;
        case 'usage':   respond(usage_info($config)); break;
        case 'stats':   respond(stats_info($config)); break;
        case 'download': download_file($config); // streams the file; no JSON
        case 'zip':     zip_download($config);   // streams a zip; no JSON
        case 'proxy':   respond(proxy($config)); break;
        case 'youtube': respond(youtube($config)); break;
        default:        fail('Unknown action', 400);
    }
} catch (Throwable $e) {
    fail($e->getMessage(), 500);
}

/* ---------------------------------------------------------------- */

function respond(array $data): never
{
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $code = 400): never
{
    http_response_code($code);
    echo json_encode(['ok' => false, 'error' => $msg]);
    exit;
}

/* ---------- brute-force limiter (config 'rate_limit') ---------- */

/** Path of the sliding-window failure record (lives inside uploads/, so
 *  wiping uploads also resets it). */
function rl_path(array $c): string
{
    return rtrim((string) $c['upload_dir'], '/\\') . '/.fm-rl.json';
}

function rl_read(array $c, string $ip): array
{
    $all = is_file(rl_path($c)) ? json_decode((string) file_get_contents(rl_path($c)), true) : [];
    $r = is_array($all) && is_array($all[$ip] ?? null) ? $all[$ip] : [];
    return ['f' => is_array($r['f'] ?? null) ? array_map('intval', $r['f']) : [], 'until' => (int) ($r['until'] ?? 0)];
}

function rl_write(array $c, string $ip, array $rec): void
{
    $path = rl_path($c);
    $all = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
    if (!is_array($all)) $all = [];
    $all[$ip] = $rec;
    @file_put_contents($path, json_encode($all), LOCK_EX);
}

/* ================= v3.77: API keys · presence · quotas · maintenance ================= */

/* ---------- API keys ----------
 * Persistent, revocable credentials for scripts and integrations: the
 * manager UI (Settings ▸ API keys…) mints a key, the server stores only
 * its password_hash and returns the plaintext once. A request presenting
 * a valid key skips the session-secret and CSRF gates — the key IS the
 * credential — and its scope ('read' | 'full') gates write actions. */

function apikeys_path(array $c): string
{
    return upload_dir($c) . '/.fm-apikeys.json';
}

function apikeys_read(array $c): array
{
    $d = @json_decode((string) @file_get_contents(apikeys_path($c)), true);
    return is_array($d) ? array_values(array_filter($d, 'is_array')) : [];
}

function apikeys_write(array $c, array $recs): void
{
    @file_put_contents(apikeys_path($c), json_encode(array_values($recs)), LOCK_EX);
}

/** Public form of a key record. v3.79: the plaintext is stored next to
 *  the hash so the manager can reveal and copy existing keys again
 *  (hash-only storage made the key invisible after minting). */
function apikey_pub(array $r): array
{
    return [
        'id' => (string) ($r['id'] ?? ''),
        'label' => (string) ($r['label'] ?? ''),
        'scope' => (($r['scope'] ?? 'full') === 'read') ? 'read' : 'full',
        'exp' => (int) ($r['exp'] ?? 0),
        'created' => (int) ($r['created'] ?? 0),
        'last' => (int) ($r['last'] ?? 0),
        'key' => (string) ($r['key'] ?? ''),
    ];
}

function apikey_list(array $c): array
{
    return ['ok' => true, 'keys' => array_map('apikey_pub', apikeys_read($c))];
}

function apikey_new(array $c): array
{
    if (apikey_current()) fail('API keys cannot manage API keys', 403);
    $j = json_input();
    $label = trim((string) ($j['label'] ?? ''));
    if (function_exists('mb_substr') ? mb_strlen($label) > 60 : strlen($label) > 180) {
        $label = mb_substr($label, 0, 60);
    }
    $scope = (($j['scope'] ?? 'full') === 'read') ? 'read' : 'full';
    $days = max(0, (int) ($j['days'] ?? 0));
    $recs = apikeys_read($c);
    if (count($recs) >= 50) fail('Too many API keys — revoke one first', 409);
    $key = 'fmk_' . bin2hex(random_bytes(18));
    $rec = [
        'id' => bin2hex(random_bytes(6)),
        'label' => $label,
        'scope' => $scope,
        'exp' => $days > 0 ? time() + $days * 86400 : 0,
        'created' => time(),
        'key' => $key,   // v3.79: stored so the manager can reveal/copy it
        'hash' => password_hash($key, PASSWORD_DEFAULT),
    ];
    $recs[] = $rec;
    apikeys_write($c, $recs);
    log_action($c, 'apikey', $label);
    return ['ok' => true, 'key' => $key, 'rec' => apikey_pub($rec)];
}

function apikey_revoke(array $c): array
{
    if (apikey_current()) fail('API keys cannot manage API keys', 403);
    $j = json_input();
    $id = (string) ($j['id'] ?? '');
    $recs = apikeys_read($c);
    $kept = array_values(array_filter($recs, fn (array $r): bool => ($r['id'] ?? '') !== $id));
    if (count($kept) === count($recs)) fail('Unknown key', 404);
    apikeys_write($c, $kept);
    return ['ok' => true];
}

/** Which API key (if any) this request presented. A given-but-wrong key
 *  fails like a wrong password (rate-limited lockout included). */
function apikey_auth(array $c): ?array
{
    $given = '';
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp($k, 'X-FM-Key') === 0) { $given = (string) $v; break; }
        }
    }
    if ($given === '') $given = (string) ($_GET['key'] ?? ($_POST['key'] ?? ''));
    if ($given === '') {
        $raw = @file_get_contents('php://input');
        if (is_string($raw) && $raw !== '' && $raw[0] === '{') {
            $j = json_decode($raw, true);
            if (is_array($j)) $given = (string) ($j['key'] ?? '');
        }
    }
    if ($given === '') return null;
    foreach (apikeys_read($c) as $r) {
        if (($r['hash'] ?? '') === '' || !password_verify($given, (string) $r['hash'])) continue;
        if (($r['exp'] ?? 0) > 0 && (int) $r['exp'] < time()) fail('This API key has expired', 401);
        $r['last'] = time();
        $recs = apikeys_read($c);
        foreach ($recs as $i => $r2) {
            if (($r2['id'] ?? '') === ($r['id'] ?? '')) $recs[$i]['last'] = time();
        }
        apikeys_write($c, $recs);
        return ['id' => (string) ($r['id'] ?? ''), 'scope' => (($r['scope'] ?? 'full') === 'read') ? 'read' : 'full'];
    }
    rate_fail($c);
    fail('Invalid API key', 401);
}

/** The key that authenticated this request (null = none / browser session). */
function apikey_current(): ?array
{
    return (isset($GLOBALS['FM_APIKEY']) && is_array($GLOBALS['FM_APIKEY'])) ? $GLOBALS['FM_APIKEY'] : null;
}

/* ---------- editing presence (v3.77) ----------
 * The editor heartbeats the file it has open every ~10s; the server keeps
 * the entries 30s and reports who else is on the same file. Two people
 * saving over each other now get a warning instead of a silent overwrite
 * (version history stays as the safety net). */

function presence_path(array $c): string
{
    return upload_dir($c) . '/.fm-presence.json';
}

function presence_beacon(array $c): array
{
    $b = json_input();
    /* a file path (dir/name), not a folder name — same sanitising rules
       minus the extension-hostile parts safe_dir rejects */
    $path = trim(str_replace('\\', '/', (string) ($b['path'] ?? '')), '/');
    if (preg_match('/(\.\.|[<>:"|?*\x00])/', $path)) fail('Invalid path');
    $edit = !empty($b['edit']);
    $gone = !empty($b['gone']);
    $sid = session_id() !== '' ? session_id() : md5($_SERVER['REMOTE_ADDR'] ?? 'x');
    $file = presence_path($c);
    $all = @json_decode((string) @file_get_contents($file), true);
    if (!is_array($all)) $all = [];
    $now = time();
    foreach ($all as $k => $lst) {
        if (!is_array($lst)) { unset($all[$k]); continue; }
        $lst = array_values(array_filter($lst, fn ($e): bool => is_array($e) && (int) ($e['ts'] ?? 0) > $now - 30));
        if ($lst) $all[$k] = $lst; else unset($all[$k]);
    }
    /* my heartbeat: I am on exactly one path — clears me everywhere else */
    foreach ($all as $k => $lst) {
        $all[$k] = array_values(array_filter($lst, fn (array $e): bool => ($e['sid'] ?? '') !== $sid));
        if (!$all[$k]) unset($all[$k]);
    }
    if (!$gone && $path !== '') {
        $all[$path][] = ['sid' => $sid, 'edit' => $edit ? 1 : 0, 'ts' => $now];
    }
    @file_put_contents($file, json_encode($all), LOCK_EX);
    /* others = the entries on my path that are NOT mine */
    $others = [];
    foreach (($all[$path] ?? []) as $e) {
        if (($e['sid'] ?? '') === $sid) continue;
        $others[] = ['edit' => (bool) ($e['edit'] ?? 0)];
    }
    return ['ok' => true, 'path' => $path, 'others' => $others];
}

/* ---------- upload rate limit (v3.77) ----------
 * 'upload_rate' caps the BYTES an IP may push per rolling minute, across
 * single and chunked uploads (chunked uploads would defeat a per-request
 * cap). The bucket refills a minute after its first byte. */

function uprate_gate(array $c, int $bytes): void
{
    $lim = (int) ($c['upload_rate'] ?? 0);
    if ($lim <= 0 || $bytes <= 0) return;
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $all = @json_decode((string) @file_get_contents(rl_path($c)), true);
    if (!is_array($all)) $all = [];
    $rec = is_array($all['up:' . $ip] ?? null) ? $all['up:' . $ip] : [];
    $now = time();
    $ts = (int) ($rec['ts'] ?? 0);
    $b = ($now - $ts >= 60) ? 0 : (int) ($rec['b'] ?? 0);
    if ($b + $bytes > $lim) {
        header('Retry-After: ' . max(1, 60 - ($now - $ts)));
        fail('Upload rate limit reached (' . number_format($lim / 1048576, 1) . ' MB/min) — retry in '
            . max(1, 60 - ($now - $ts)) . 's', 429);
    }
    $all['up:' . $ip] = ['b' => $b + $bytes, 'ts' => ($ts === 0 || $now - $ts >= 60) ? $now : $ts];
    @file_put_contents(rl_path($c), json_encode($all), LOCK_EX);
}

/* ---------- folder quotas (v3.77) ----------
 * 'folder_quotas' maps a relative folder to a byte budget; writes into
 * that folder (upload, move, copy) fail with 507 past it. The storage
 * dashboard lists the folders with their usage when any are configured. */

function folder_used_bytes(array $c, string $dir): int
{
    $base = upload_dir($c) . ($dir !== '' ? '/' . $dir : '');
    if (!is_dir($base)) return 0;
    $used = 0;
    try {
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) {
            if ($f->isFile()) $used += $f->getSize();
        }
    } catch (Throwable $e) { /* partial counts are fine */ }
    return $used;
}

function folder_quota_check(array $c, string $dir, int $addBytes): void
{
    $qs = is_array($c['folder_quotas'] ?? null) ? $c['folder_quotas'] : [];
    $lim = (int) ($qs[$dir] ?? 0);
    if ($lim <= 0) return;
    $used = folder_used_bytes($c, $dir);
    if ($used + max(0, $addBytes) > $lim) {
        fail('Folder quota exceeded (' . number_format($used / 1048576, 1) . ' of '
            . number_format($lim / 1048576, 1) . ' MB used)', 507);
    }
}

function folder_quota_rows(array $c): array
{
    $qs = is_array($c['folder_quotas'] ?? null) ? $c['folder_quotas'] : [];
    $out = [];
    foreach ($qs as $dir => $lim) {
        $dir = safe_dir((string) $dir);
        $lim = (int) $lim;
        if ($lim <= 0) continue;
        $n = 0;
        $base = upload_dir($c) . ($dir !== '' ? '/' . $dir : '');
        if (is_dir($base)) {
            foreach (scandir($base) ?: [] as $f) {
                if ($f[0] !== '.' && is_file($base . '/' . $f)) $n++;
            }
        }
        $out[] = ['dir' => $dir, 'n' => $n, 'bytes' => folder_used_bytes($c, $dir), 'quota' => $lim];
    }
    return $out;
}

/* ---------- maintenance mode (v3.77) ---------- */

function maintenance_on(array $c): bool
{
    $m = $c['maintenance'] ?? false;
    return $m === true || (is_string($m) && trim($m) !== '');
}

function maintenance_msg(array $c): string
{
    $m = $c['maintenance'] ?? false;
    return is_string($m) && trim($m) !== '' ? 'Read-only: ' . trim($m) : 'Read-only: maintenance in progress';
}

/* ---------- scheduled publishing (v3.77) ----------
 * A sidecar 'pub' timestamp hides a file from share landing pages and
 * content search until then (the manager itself shows it dimmed, with a
 * "hidden until" badge and a context action to change or clear it). */

function pub_future(string $absFile): bool
{
    $m = fm_meta_abs($absFile);
    if (!is_file($m)) return false;
    $meta = @json_decode((string) @file_get_contents($m), true);
    return is_array($meta) && (int) ($meta['pub'] ?? 0) > time();
}

function pub_set(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $path = resolve_file($c, (string) ($b['file'] ?? ''), $dir);
    $raw = trim((string) ($b['pub'] ?? ''));
    $ts = 0;
    if ($raw !== '') {
        $t = strtotime($raw);
        if ($t === false) fail('Could not parse the date');
        $ts = (int) $t;
    }
    fm_meta_merge($path, $ts > 0 ? ['pub' => $ts] : ['pub' => null]);
    log_action($c, 'publish', basename($path), $dir);
    return ['ok' => true, 'pub' => $ts, 'asset' => local_asset($c, ($dir !== '' ? $dir . '/' : '') . basename($path))];
}

/* ---------- metadata CSV import (v3.77) ----------
 * Round-trip for spreadsheet cataloguing: filename, title, alt, tags
 * (tags split on |). apply=0 previews — which rows match, which are
 * missing, which would actually change; apply=1 writes the sidecars. */

function meta_csv(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $csv = (string) ($b['csv'] ?? '');
    $apply = !empty($b['apply']);
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    if (trim($csv) === '') fail('No CSV data');
    $base = upload_dir($c) . ($dir !== '' ? '/' . $dir : '');
    if (!is_dir($base)) fail('Folder not found');
    $lines = preg_split('/\r\n|\r|\n/', trim($csv)) ?: [];
    $first = (string) array_shift($lines);
    /* delimiter sniff: the header line decides between , and ; */
    $delim = substr_count($first, ';') > substr_count($first, ',') ? ';' : ',';
    $hdr = array_map(fn ($x) => strtolower(trim((string) $x)), str_getcsv($first, $delim));
    if (!in_array('filename', $hdr, true)) fail('CSV needs a "filename" column');
    $out = ['ok' => true, 'apply' => $apply, 'rows' => [], 'found' => 0, 'missing' => 0, 'changed' => 0, 'applied' => 0];
    foreach ($lines as $line) {
        if (trim((string) $line) === '') continue;
        $cols = str_getcsv((string) $line, $delim);
        $get = function (string $k) use ($hdr, $cols): ?string {
            $i = array_search($k, $hdr, true);
            return ($i !== false && array_key_exists($i, $cols)) ? trim((string) $cols[$i]) : null;
        };
        $fn = basename((string) $get('filename'));
        if ($fn === '') continue;
        $abs = $base . '/' . $fn;
        if (!is_file($abs)) {
            $out['missing']++;
            if (count($out['rows']) < 20) $out['rows'][] = ['filename' => $fn, 'status' => 'missing'];
            continue;
        }
        $out['found']++;
        $cur = fm_meta_overrides($abs);
        $kv = [];
        foreach (['title', 'alt'] as $k) {
            $v = $get($k);
            if ($v === null) continue;
            if ($v === '') {
                if (isset($cur[$k])) $kv[$k] = null;   // clear the override
                continue;
            }
            if (function_exists('mb_substr') ? mb_strlen($v) > 300 : strlen($v) > 900) $v = mb_substr($v, 0, 300);
            $kv[$k] = $v;
        }
        $tv = $get('tags');
        if ($tv !== null) {
            $tags = array_values(array_filter(array_map('trim', explode('|', $tv)), fn ($x) => $x !== ''));
            if ($tags !== ($cur['tags'] ?? [])) $kv['tags'] = $tags;   // empty array clears
        }
        $changed = false;
        foreach ($kv as $k => $v) {
            $old = $cur[$k] ?? ($k === 'tags' ? [] : null);
            if ($v !== $old) $changed = true;
        }
        if (!$changed) {
            if (count($out['rows']) < 20) $out['rows'][] = ['filename' => $fn, 'status' => 'unchanged'];
            continue;
        }
        $out['changed']++;
        if ($apply) {
            fm_meta_merge($abs, $kv);
            $out['applied']++;
            log_action($c, 'metacsv', $fn, $dir);
        }
        if (count($out['rows']) < 20) $out['rows'][] = ['filename' => $fn, 'status' => $apply ? 'applied' : 'change'];
    }
    return $out;
}

/* ---------- PDF text extraction (v3.77) ----------
 * Best-effort, dependency-free: inflate the content streams and keep what
 * the text-showing operators (Tj / TJ / ') quoted. Enough for full-text
 * search over typical text PDFs; scanned pages stay invisible (no OCR). */

function pdf_text(string $path): string
{
    $raw = @file_get_contents($path);
    if ($raw === false || $raw === '') return '';
    $out = [];
    if (preg_match_all('/stream\r?\n(.*?)endstream/s', $raw, $m)) {
        foreach ($m[1] as $s) {
            $d = @gzuncompress($s);
            if ($d === false || $d === '') $d = $s;   // uncompressed stream
            if (preg_match_all('/\(((?:\\\\.|[^\\\\()])*)\)\s*(?:Tj|TJ|\')/', $d, $t)) {
                $out[] = implode(' ', $t[1]);
            }
        }
    }
    $txt = implode("\n", $out);
    $txt = str_replace(['\\(', '\\)', '\\\\'], ['(', ')', '\\'], $txt);
    return function_exists('mb_substr') ? mb_substr($txt, 0, 524288) : substr($txt, 0, 524288);
}

/* ---------- v3.78: document text extraction (office formats) ---------- */

/** Collapse an XML document body (OOXML, ODF, EPUB XHTML) into plain text:
 *  paragraph / cell / slide ends become newlines so words never fuse
 *  across block boundaries, remaining tags are dropped. */
function xml_text(string $xml): string
{
    $xml = preg_replace('#</(w:p|w:tr|a:p|text:p|text:h|text:list-item|si|p|div|h[1-6]|li)>#i', "\n", $xml);
    $xml = preg_replace('#<(w:tab|text:tab)\s*/?>#i', "\t", $xml);
    $xml = preg_replace('#<(w:br|text:line-break|br)\s*/?>#i', "\n", $xml);
    $xml = (string) preg_replace('#<[^>]+>#', '', $xml);
    $xml = html_entity_decode($xml, ENT_QUOTES | ENT_XML1, 'UTF-8');
    $xml = (string) preg_replace('#[ \t\x0B\f\r]+#', ' ', $xml);
    $xml = (string) preg_replace('# ?\n ?#', "\n", $xml);
    return trim($xml);
}

/** Text from a ZIP-packaged document (Word docx, PowerPoint pptx, Excel
 *  xlsx, ODF odt/ods/odp, EPUB) using the same ZipArchive reader the unzip
 *  route relies on. Entry set depends on the format; bounded so a huge
 *  deck can't stall a search. */
function zip_doc_text(string $path, string $kind): string
{
    if (!class_exists('ZipArchive')) return '';
    $zip = new ZipArchive();
    if ($zip->open($path) !== true) return '';
    $out = [];
    $seen = 0;
    for ($i = 0; $i < $zip->numFiles && $seen < 60; $i++) {
        $ln = strtolower((string) $zip->getNameIndex($i));
        $want = false;
        if ($kind === 'docx') $want = ($ln === 'word/document.xml');
        elseif ($kind === 'pptx') $want = (bool) preg_match('#^ppt/slides/slide\d+\.xml$#', $ln);
        elseif ($kind === 'xlsx') $want = ($ln === 'xl/sharedstrings.xml');
        elseif ($kind === 'epub') $want = (bool) preg_match('#\.(x?html|htm)$#', $ln);
        else $want = ($ln === 'content.xml');   // odt / ods / odp
        if (!$want) continue;
        $stream = $zip->getStream($zip->getNameIndex($i));   // getStream takes the entry NAME, not an index
        if (!$stream) continue;
        $bin = (string) stream_get_contents($stream);
        fclose($stream);
        if ($bin === '') continue;
        $seen++;
        $out[] = xml_text($bin);
        if (strlen(implode("\n", $out)) > 524288) break;
    }
    $zip->close();
    return trim(implode("\n", $out));
}

/** RTF body: hex escapes decode to latin-1 chars, control words collapse
 *  (\par/\line/\sect become newlines, \tab/\cell become tabs) and the
 *  braces/grouping syntax is stripped. Best-effort — pictures and embedded
 *  objects leave noise that the byte filter removes. */
function rtf_text(string $raw): string
{
    $raw = preg_replace_callback("/\\\\'([0-9a-fA-F]{2})/",
        fn (array $m): string => chr((int) hexdec($m[1])), $raw);
    $raw = preg_replace_callback('/(\\\\)([a-z]+)(-?[0-9]+)? ?/i', function (array $m): string {
        // the first group swallows the escape backslash; $m[2] is the word
        $w = strtolower($m[2]);
        if (in_array($w, ['par', 'line', 'sect', 'page', 'row'], true)) return "\n";
        if (in_array($w, ['tab', 'cell', 'cellx', 'nestcell'], true)) return "\t";
        return '';
    }, $raw);
    $raw = str_replace(['\\{', '\\}', '\\\\', '\~', '\-'], ['{', '}', '\\', ' ', '-'], $raw);
    $raw = str_replace(['{', '}', "\r"], '', $raw);
    return (string) preg_replace('#[\x00-\x08\x0b-\x1f\x7f]#', ' ', $raw);
}

/** Legacy Word .doc (OLE compound file) best-effort: harvest printable
 *  ASCII runs plus UTF-16LE runs, dropping the font names and summary-info
 *  keys every such file carries so real prose doesn't share a haystack
 *  with boilerplate. */
function ole_doc_text(string $raw): string
{
    $runs = [];
    if (preg_match_all('/(?:[\x20-\x7e]\x00){4,}/', $raw, $m)) {
        foreach ($m[0] as $r) $runs[] = str_replace("\x00", '', $r);
    }
    if (preg_match_all('/[\x20-\x7e]{8,}/', $raw, $m)) $runs = array_merge($runs, $m[0]);
    $noise = '/(Microsoft Word|MSWord|Word\.Document|Root Entry|WordDocument|ObjectPool|CompObj|'
        . 'SummaryInformation|DocumentSummary|Times New Roman|Arial|Calibri|Symbol|Courier|Helvetica|'
        . 'Verdana|Tahoma|Wingdings|Garamond|Normal\.dot|Last Saved|Revision Number|Editing Time|'
        . 'Application Name|Creation Date|Last Save|Number of Words|Number of Characters|'
        . '^(Title|Subject|Author|Keywords|Comments|Company|Manager|Pages|Words|Characters|Security)$)/i';
    $out = [];
    foreach ($runs as $r) {
        $r = trim($r);
        if ($r === '' || preg_match($noise, $r)) continue;
        $out[] = $r;
    }
    $txt = implode("\n", $out);
    return function_exists('mb_substr') ? mb_substr($txt, 0, 524288) : substr($txt, 0, 524288);
}

/** Sniff-and-extract for RTF and legacy .doc: the extension lies often
 *  enough (WordPad saves .doc as RTF) that the first bytes decide. */
function raw_doc_text(string $path): string
{
    $raw = (string) @file_get_contents($path, false, null, 0, 2097152);
    if ($raw === '') return '';
    $head = substr($raw, 0, 6);
    if (str_starts_with($head, '{\\rtf')) return rtf_text($raw);
    if (str_starts_with($raw, "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")) return ole_doc_text($raw);
    return '';
}

/** Runs on EVERY request: an IP in lockout gets 429 before anything runs,
 *  with a Retry-After header — brute-force probes buy silence, not speed. */
function rate_gate(array $c): void
{
    if ((int) ($c['rate_limit'] ?? 0) <= 0) return;
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $until = rl_read($c, $ip)['until'];
    if ($until > time()) {
        header('Retry-After: ' . ($until - time()));
        fail('Too many failed attempts — retry in ' . ($until - time()) . 's', 429);
    }
}

/** Runs on a failed (401/403) request: records it; past the 'rate_limit'
 *  failures per minute the IP is locked out for 60s. */
function rate_fail(array $c): void
{
    if ((int) ($c['rate_limit'] ?? 0) <= 0) return;
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $now = time();
    $rec = rl_read($c, $ip);
    $rec['f'] = array_values(array_filter($rec['f'], function ($t) use ($now) { return $t > $now - 60; }));
    $rec['f'][] = $now;
    if (count($rec['f']) > (int) $c['rate_limit']) {
        $rec['until'] = $now + 60;
        $rec['f'] = [];
    }
    rl_write($c, $ip, $rec);
}

/* ---------- signed session tokens (config 'session_minutes') ---------- */

/** A session token is "<unix-exp>|<hmac>" under the install secret — with
 *  'session_minutes' > 0 the config action issues one and the client sends
 *  it instead of the raw shared secret, so the secret stops crossing the
 *  wire on every request and stale sessions die on their own. */
function fm_sess_token(array $c, int $exp): string
{
    return $exp . '|' . hash_hmac('sha256', 'fm-sess|' . $exp, fm_secret($c));
}

function fm_sess_ok(array $c, string $tok): bool
{
    $bar = strpos($tok, '|');
    if ($bar === false || $bar < 1 || $bar > 15) return false;
    $exp = (int) substr($tok, 0, $bar);
    if ($exp < time() || $exp > time() + 86400) return false;
    return hash_equals(fm_sess_token($c, $exp), $tok);
}

/** Shared-secret gate (config 'auth'): with a secret configured, every
 *  request must carry it as ?token=…, an X-FM-Token header or (on POSTs)
 *  a token body field. An empty secret disables the gate. */
function require_auth(array $c): void
{
    $secret = (string) ($c['auth'] ?? '');
    if ($secret === '') return;
    $given = '';
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strcasecmp($k, 'X-FM-Token') === 0) { $given = (string) $v; break; }
        }
    }
    if ($given === '') $given = (string) ($_GET['token'] ?? ($_POST['token'] ?? ''));
    if ($given === '') {
        $raw = @file_get_contents('php://input');
        if (is_string($raw) && $raw !== '' && $raw[0] === '{') {
            $j = json_decode($raw, true);
            if (is_array($j)) $given = (string) ($j['token'] ?? '');
        }
    }
    if ($given === '' || (!hash_equals($secret, $given) && !fm_sess_ok($c, $given))) {
        rate_fail($c);
        fail('Unauthorized', 401);
    }
}

/** Server self-diagnosis for upload problems (?action=health). */
function health(array $c): array
{
    $up = upload_dir($c);
    $thumbs = $up . '/' . $c['thumbs_dir'];

    // real write probes (as the PHP user), files removed afterwards
    $probe = function (string $dir): bool {
        if (!is_dir($dir)) return false;
        $f = $dir . '/.aurorafm-probe-' . uniqid();
        $ok = @touch($f) || (bool) @file_put_contents($f, 'x');
        if ($ok) @unlink($f);
        return $ok;
    };

    $nameOf = function ($stat, $fn) {
        $i = $stat[$fn === 'uid' ? 'uid' : 'gid'];
        if (!function_exists('posix_getpwuid')) return $i;
        $a = $fn === 'uid' ? posix_getpwuid($i) : posix_getgrgid($i);
        return is_array($a) ? $a['name'] : $i;
    };
    $st = @stat($up) ?: [];

    return ['ok' => true, 'health' => [
        'php'                 => PHP_VERSION,
        'php_user'            => function_exists('posix_geteuid')
            ? (posix_getpwuid(posix_geteuid())['name'] ?? (string) posix_geteuid())
            : (getenv('APACHE_RUN_USER') ?: getenv('USER') ?: '(unknown)'),
        'file_uploads'        => (bool) ini_get('file_uploads'),
        'upload_max_filesize' => ini_get('upload_max_filesize'),
        'post_max_size'       => ini_get('post_max_size'),
        'max_file_uploads'    => ini_get('max_file_uploads'),
        'memory_limit'        => ini_get('memory_limit'),
        'open_basedir'        => ini_get('open_basedir') ?: '(none)',
        'upload_tmp_dir'      => (ini_get('upload_tmp_dir') ?: sys_get_temp_dir()),
        'disk_free'           => function_exists('disk_free_space') ? @disk_free_space($up) : null,
        'gd'                  => extension_loaded('gd'),
        'curl'                => function_exists('curl_init'),
        'exif'                => function_exists('exif_read_data'),
        'upload_dir'          => $c['upload_dir'],
        'dir_exists'          => is_dir($up),
        'dir_owner'           => isset($st['uid']) ? $nameOf($st, 'uid') : null,
        'dir_group'           => isset($st['gid']) ? $nameOf($st, 'gid') : null,
        'dir_mode'            => isset($st['mode']) ? substr(sprintf('%o', $st['mode']), -4) : null,
        'dir_writable'        => is_dir($up) && is_writable($up),
        'test_write_upload'   => $probe($up),
        'test_write_thumbs'   => $probe($thumbs) || $probe($up),
    ]];
}

/** Which remote services have API keys — the UI hides tabs without one. */
function services_config(array $c): array
{
    $p = is_array($c['permissions'] ?? null) ? $c['permissions'] : [];
    /* signed session token (config 'session_minutes' with 'auth'): the
       client swaps the raw secret for this after boot */
    $sm = (int) ($c['session_minutes'] ?? 0);
    $sess = ($sm > 0 && (string) ($c['auth'] ?? '') !== '')
        ? fm_sess_token($c, time() + $sm * 60) : null;
    return ['ok' => true, 'services' => [
        'commons'  => (bool) ($c['commons'] ?? true),   // keyless Wikimedia Commons tab
        'google'   => trim((string) ($c['google_key'] ?? '')) !== ''
                   && trim((string) ($c['google_cx'] ?? '')) !== '',   // Google Images tab (CSE key + cx)
        'unsplash' => (bool) $c['unsplash'],
        'pixabay'  => (bool) $c['pixabay'],
        'youtube'  => (bool) $c['youtube'],
        'import_url' => (bool) ($c['import_url'] ?? false),   // arbitrary-URL imports allowed
        'versions'   => max(0, (int) ($c['versions'] ?? 0)),  // overwrite version history depth
    ], 'csrf' => empty($c['csrf']) ? null : $_SESSION['fm_token'],
       'sess' => $sess, 'sess_exp' => $sess ? time() + $sm * 60 : 0,
       'exif_strip' => ($c['exif_strip'] ?? false) === 'gps' ? 'gps' : (!empty($c['exif_strip']) ? 'all' : false),   // JPEG EXIF privacy mode (v3.67)
       'rate_limit' => (int) ($c['rate_limit'] ?? 0),   // failed-request limiter (0 = off)
       'chunk' => (int) ($c['chunk_size'] ?? 0),
       'dedupe' => (bool) ($c['dedupe'] ?? true),   // duplicate-content check on upload
       'maintenance' => maintenance_on($c)
           ? (is_string($c['maintenance'] ?? '') && trim((string) $c['maintenance']) !== '' ? trim((string) $c['maintenance']) : true)
           : false,                                   // v3.77 read-only mode (message string when set)
       'role' => (string) ($c['role'] ?? ''),        // v3.77 active permission role (CMS-owned)
       'upload_rate' => (int) ($c['upload_rate'] ?? 0),   // v3.77 bytes/min/IP upload cap
       'perms' => [
        'upload' => (bool) ($p['upload'] ?? true),
        'delete' => (bool) ($p['delete'] ?? true),
        'rename' => (bool) ($p['rename'] ?? true),
        'move'   => (bool) ($p['move'] ?? true),
        'newdir' => (bool) ($p['newdir'] ?? true),
        'edit'   => (bool) ($p['edit'] ?? true),   // image editing (rotate/flip/editor)
       ]];
}

/** Server-side permission guard for write actions (config 'permissions'). */
function perm(array $c, string $key): bool
{
    $p = is_array($c['permissions'] ?? null) ? $c['permissions'] : [];
    return (bool) ($p[$key] ?? true);
}

function require_perm(array $c, string $key): void
{
    if (!perm($c, $key)) fail('Not allowed by server configuration ("' . $key . '" is disabled)', 403);
}

/** Relative path of a file's thumbnail inside the upload dir. */
function thumb_rel(string $rel): string
{
    global $config;
    return $config['thumbs_dir'] . '/' . ltrim($rel, '/');
}

/** Public URL of a generated thumbnail, or null when there is none. */
function thumb_url(array $c, string $rel): ?string
{
    $path = upload_dir($c) . '/' . thumb_rel($rel);
    if (!is_file($path)) return null;
    $relPath = thumb_rel($rel);
    return base_url($c) . '/' . implode('/', array_map('rawurlencode', explode('/', $relPath)));
}

/** Storage usage of the uploads tree (previews and the trash excluded). */
function usage_info(array $c): array
{
    $root = upload_dir($c);
    $bytes = 0;
    $files = 0;
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
            $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $p = $f->getPathname();
                if (strpos($p, $thumbs) !== false || strpos($p, $trash) !== false) continue;
                if (is_ann_svg($f->getFilename())) continue;   // editor sidecars
                $bytes += $f->getSize();
                $files++;
            }
        } catch (Throwable $e) { /* partial counts are fine */ }
    }
    $quota = (int) ($c['quota'] ?? 0);
    return ['ok' => true, 'bytes' => $bytes, 'files' => $files, 'quota' => $quota ?: null];
}

/** GET ?action=stats — storage-dashboard aggregates: totals, per-type and
 *  per-month breakdowns, the largest files, the trash subtotal and the
 *  folder count (thumbs, sidecars and the trash are excluded from the
 *  main totals but the trash keeps its own line). */
function stats_info(array $c): array
{
    $root = upload_dir($c);
    $out = [
        'ok' => true, 'bytes' => 0, 'files' => 0, 'dirs' => 0,
        'quota' => (int) ($c['quota'] ?? 0) ?: null,
        'byType' => [], 'largest' => [], 'months' => [],
        'trash' => ['n' => 0, 'bytes' => 0],
        'folders' => folder_quota_rows($c),   // v3.77 per-folder quota usage
    ];
    if (!is_dir($root)) return $out;
    $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
    $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
    $all = [];     // every real file, for the largest-N cut
    $months = [];  // mtime month buckets
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($it as $f) {
            $p = $f->getPathname();
            if (strpos($p, $thumbs) !== false) continue;
            if ($f->isDir()) {
                if (strpos($p, $trash) === false) $out['dirs']++;
                continue;
            }
            if (strpos($p, $trash) !== false) {
                $out['trash']['n']++;
                $out['trash']['bytes'] += $f->getSize();
                continue;
            }
            if (is_ann_svg($f->getFilename()) || is_fm_meta($f->getFilename())) continue;   // editor sidecars
            if (!in_array(strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION)), allowed_ext(), true)) continue;
            $sz = $f->getSize();
            $out['bytes'] += $sz;
            $out['files']++;
            $ext = strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION));
            $type = in_array($ext, video_ext(), true) ? 'video'
                : (in_array($ext, audio_ext(), true) ? 'audio'
                : (in_array($ext, doc_ext(), true) ? 'file' : 'image'));
            if (!isset($out['byType'][$type])) $out['byType'][$type] = ['n' => 0, 'bytes' => 0];
            $out['byType'][$type]['n']++;
            $out['byType'][$type]['bytes'] += $sz;
            $m = date('Y-m', $f->getMTime());
            if (!isset($months[$m])) $months[$m] = ['m' => $m, 'n' => 0, 'bytes' => 0];
            $months[$m]['n']++;
            $months[$m]['bytes'] += $sz;
            $rel = ltrim(str_replace('\\', '/', substr($p, strlen($root))), '/');
            $all[] = [
                'file'  => basename($rel),
                'dir'   => $rel === basename($rel) ? '' : (dirname($rel) === '.' ? '' : dirname($rel)),
                'bytes' => $sz,
                'type'  => $type,
            ];
        }
    } catch (Throwable $e) { /* partial aggregates are fine */ }
    usort($all, fn (array $a, array $b): int => $b['bytes'] <=> $a['bytes']);
    $out['largest'] = array_slice($all, 0, 10);
    krsort($months);
    $out['months'] = array_slice(array_values($months), 0, 12);
    return $out;
}

/** Stream an original file as an attachment (GET ?action=download&file=&dir=). */
function download_file(array $c): never
{
    $file = basename((string) ($_GET['file'] ?? ''));
    $dir = safe_dir($_GET['dir'] ?? '');
    if ($file === '' || preg_match('/^[._-]+$/', $file)) fail('Invalid file');
    st_ensure_local($c, ($dir ? $dir . '/' : '') . $file);
    $root = realpath(upload_dir($c));
    $real = realpath(upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $file);
    if (!$root || !$real || !str_starts_with($real, $root . DIRECTORY_SEPARATOR)) fail('Invalid file');
    if (!is_file($real)) fail('File not found');
    /* version copy: &ver=N streams <base>.fm-vN.<ext> instead of the file */
    $ver = (int) ($_GET['ver'] ?? 0);
    if ($ver > 0) {
        $vReal = preg_replace('/(\.[^.]+)$/', '.fm-v' . $ver . '$1', $real);
        if (!is_file($vReal)) fail('Version not found');
        $real = $vReal;
    }
    verify_link_sig($c);   // an expiring signed link must carry a valid sig
    $dexp = (int) ($_GET['exp'] ?? 0);
    /* v3.73: links minted by a folder landing carry the folder's expiry —
       revoking the folder share kills those too */
    if ($dexp > 0 && isset(share_revoked($c)[$dir . '||' . $dexp])) fail('This link has been revoked', 403);
    enforce_share_pass($c, $dir, $file, $dexp);   // v3.67 share password

    /* conditional GET: ETag from path+mtime+size, 304 on a match — repeat
       downloads and lightbox re-fetches skip the body */
    $fmtime = (int) @filemtime($real);
    $fsize = (int) @filesize($real);
    $etag = '"' . md5($real . '|' . $fmtime . '|' . $fsize) . '"';
    header('ETag: ' . $etag);
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $fmtime) . ' GMT');
    $inm = $_SERVER['HTTP_IF_NONE_MATCH'] ?? '';
    if (($inm && str_contains($inm, $etag)) || ($_SERVER['HTTP_IF_MODIFIED_SINCE'] ?? '') !== '' && !isset($_SERVER['HTTP_IF_NONE_MATCH']) && strtotime($_SERVER['HTTP_IF_MODIFIED_SINCE']) >= $fmtime) {
        http_response_code(304);
        exit;
    }

    /* v3.70: a signed, unexpired link fetch counts as a share view —
       bumped on the matching log record (the Shared-links dialog shows
       and can reset it) */
    share_hit($c, $dir, $file, (int) ($_GET['exp'] ?? 0));

    $mime = 'application/octet-stream';
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        $m = finfo_file($fi, $real);
        if ($m) $mime = $m;
        finfo_close($fi);
    }
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($real));
    header('Content-Disposition: attachment; filename="' . rawurlencode(basename($real)) . '"; filename*=UTF-8\'\'' . rawurlencode(basename($real)) . "'");
    header('X-Content-Type-Options: nosniff');
    readfile($real);
    exit;
}

/**
 * Burn the configured watermark PNG into an uploaded image (config
 * 'watermark' = path, 'watermark_pos', 'watermark_op'). Scaled to a
 * quarter of the image's width (min 32px); no-op when GD is missing.
 */
function apply_watermark(array $c, string $abs, string $ext): void
{
    $wmPath = (string) ($c['watermark'] ?? '');
    if ($wmPath === '' || !is_file($wmPath)) return;
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) return;
    if (!function_exists('imagecreatetruecolor')) return;
    $dst = @imagecreatefromstring((string) file_get_contents($abs));
    if (!$dst) return;
    $wm = @imagecreatefromstring((string) file_get_contents($wmPath));
    if (!$wm) { imagedestroy($dst); return; }
    imagealphablending($dst, true);
    imagesavealpha($dst, true);
    $dw = imagesx($dst); $dh = imagesy($dst);
    $ww = max(32, (int) round($dw * 0.25));
    $scale = min(1, $ww / imagesx($wm));
    $ww = max(1, (int) round(imagesx($wm) * $scale));
    $wh = max(1, (int) round(imagesy($wm) * $scale));
    if ($ww >= $dw || $wh >= $dh) { imagedestroy($dst); imagedestroy($wm); return; }
    $wm2 = imagecreatetruecolor($ww, $wh);
    imagealphablending($wm2, false);
    imagesavealpha($wm2, true);
    imagefill($wm2, 0, 0, imagecolorallocatealpha($wm2, 0, 0, 0, 127));
    imagecopyresampled($wm2, $wm, 0, 0, 0, 0, $ww, $wh, imagesx($wm), imagesy($wm));
    imagedestroy($wm);
    $m = 12;
    $pos = (string) ($c['watermark_pos'] ?? 'br');
    $x = in_array($pos, ['tl', 'ml', 'bl'], true) ? $m : (in_array($pos, ['tr', 'mr', 'br'], true) ? $dw - $ww - $m : (int) (($dw - $ww) / 2));
    $y = in_array($pos, ['tl', 'tc', 'tr'], true) ? $m : (in_array($pos, ['bl', 'bc', 'br'], true) ? $dh - $wh - $m : (int) (($dh - $wh) / 2));
    $op = max(1, min(100, (int) ($c['watermark_op'] ?? 100)));
    imagecopymerge($dst, $wm2, $x, $y, 0, 0, $ww, $wh, $op);
    imagedestroy($wm2);
    switch ($ext) {
        case 'png':  imagepng($dst, $abs, 6); break;
        case 'webp': if (function_exists('imagewebp')) imagewebp($dst, $abs, 85); break;
        default:     imagejpeg($dst, $abs, 85);
    }
    imagedestroy($dst);
    @chmod($abs, 0664);
}

/**


/**
 * Stream a ZIP of the current folder (no `files` param) or of the posted
 * selection (POST JSON {dir, files:[name…]}) — POST so long selections fit;
 * returns a real application/zip download, not JSON.
 */
function zip_download(array $c): never
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ($_POST['dir'] ?? '')));
    $root = realpath(upload_dir($c));
    $base = $root ? realpath(upload_dir($c) . ($dir ? '/' . $dir : '')) : false;
    if (!$root || !$base || !is_dir($base) ||
        ($base !== $root && !str_starts_with($base, $root . DIRECTORY_SEPARATOR))) {
        fail('Folder not found');
    }
    if (!class_exists('ZipArchive')) fail('ZIP is not supported on this server (ZipArchive missing)', 501);

    $files = (string) ($_GET['files'] ?? ($_POST['files'] ?? ''));
    if ($files !== '') {
        $names = array_values(array_filter(array_map('basename', explode(',', $files)), function ($n) {
            $n = (string) $n;
            return $n !== '' && $n !== '.' && !preg_match('/^[._-]+$/', $n);
        }));
    } else {
        $names = [];
        foreach (scandir($base) ?: [] as $n) {
            if ($n === '.' || $n === '..') continue;
            if (is_file($base . DIRECTORY_SEPARATOR . $n)) $names[] = $n;
        }
        sort($names, SORT_NATURAL | SORT_FLAG_CASE);
    }
    if (!$names) fail('Nothing to zip');
    foreach ($names as $n) {
        if (is_file($base . '/' . $n)) st_ensure_local($c, ($dir ? $dir . '/' : '') . $n);
    }

    $tmp = tempnam(sys_get_temp_dir(), 'fmzip');
    $zip = new ZipArchive();
    if ($zip->open($tmp, ZipArchive::OVERWRITE) !== true) fail('Could not create the ZIP archive', 500);
    $prefix = $dir !== '' ? basename($dir) . '/' : '';   // subfolders zip under their own name
    foreach ($names as $n) {
        $abs = $base . DIRECTORY_SEPARATOR . $n;
        if (is_dir($abs)) {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($abs, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $zip->addFile($f->getPathname(), $prefix . $n . '/' . substr($f->getPathname(), strlen($abs) + 1));
            }
        } elseif (is_file($abs)) {
            $zip->addFile($abs, $prefix . $n);
        }
    }
    $zip->close();
    if (!filesize($tmp)) { @unlink($tmp); fail('ZIP is empty', 500); }

    $zipName = ($dir !== '' ? basename($dir) : 'aurorafm') . '.zip';
    header('Content-Type: application/zip');
    header('Content-Length: ' . filesize($tmp));
    header('Content-Disposition: attachment; filename="' . $zipName . '"');
    header('X-Content-Type-Options: nosniff');
    $out = fopen($tmp, 'rb');
    fpassthru($out);
    fclose($out);
    @unlink($tmp);
    exit;
}

/**
 * Generate a small preview (max `thumb_size` px on the long edge) into
 * thumbs/, mirroring the upload path. Falls back silently — callers use
 * the original file when no thumbnail exists.
 */
/** Optional in-place downscale of huge uploads (config: resize_max, 0 = off).
 *  Only re-encodes jpg/png/webp — resizing a GIF would kill its animation.
 *  Runs before make_thumb() so the preview reflects the new dimensions. */
/** Rotate a JPEG upload per its EXIF orientation tag (needs the exif
    extension; silently skipped otherwise). Runs before resize/thumb so
    every downstream step sees upright pixels. */
function auto_rotate(array $c, string $abs, string $ext): void
{
    if (!in_array($ext, ['jpg', 'jpeg'], true)) return;
    if (!function_exists('exif_read_data') || !function_exists('imagerotate')) return;
    $exif = @exif_read_data($abs);
    $o = is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;
    if ($o <= 1 || $o > 8) return;
    $src = @imagecreatefromstring((string) file_get_contents($abs));
    if (!$src) return;
    $deg = [8 => 90, 6 => -90, 3 => 180][$o] ?? 0;
    if ($deg) {
        $rot = imagerotate($src, $deg, 0);
        imagedestroy($src);
        if (!$rot) return;
        $src = $rot;
    }
    // orientations 2-8 that mirror: GD cannot flip until PHP 8 with no
    // built-in flip; use affine for mirrored orientations (2,4,5,7)
    if (in_array($o, [2, 4, 5, 7], true) && function_exists('imageflip')) {
        imageflip($src, IMG_FLIP_HORIZONTAL);
    }
    imagejpeg($src, $abs, 92);
    imagedestroy($src);
    @chmod($abs, 0664);
}

function maybe_resize(array $c, string $abs, string $ext): void
{
    $max = (int) ($c['resize_max'] ?? 0);
    if ($max <= 0) return;
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true)) return;
    if (!function_exists('imagecreatetruecolor')) return;
    $src = @imagecreatefromstring((string) file_get_contents($abs));
    if (!$src) return;
    $w = imagesx($src);
    $h = imagesy($src);
    if (max($w, $h) <= $max) { imagedestroy($src); return; }
    $scale = $max / max($w, $h);
    $nw = max(1, (int) round($w * $scale));
    $nh = max(1, (int) round($h * $scale));
    $out = imagecreatetruecolor($nw, $nh);
    if ($ext === 'png') {                               // preserve transparency
        imagealphablending($out, false);
        imagesavealpha($out, true);
        imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    }
    imagecopyresampled($out, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
    imagedestroy($src);
    switch ($ext) {
        case 'png':  imagepng($out, $abs, 6); break;
        case 'webp': if (function_exists('imagewebp')) imagewebp($out, $abs, 85); break;
        default:     imagejpeg($out, $abs, 85);
    }
    imagedestroy($out);
    @chmod($abs, 0664);
}

function make_thumb(array $c, string $absPath, string $rel): void
{
    st_ensure_local($c, $rel);
    $size = max(16, (int) $c['thumb_size']);
    $ext = strtolower(pathinfo($absPath, PATHINFO_EXTENSION));
    if (in_array($ext, video_ext(), true)) { video_thumb($c, $absPath, $rel); return; }
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'], true)) return; // svg/bmp: skip

    $src = @imagecreatefromstring((string) file_get_contents($absPath));
    if (!$src) return;

    $w = imagesx($src);
    $h = imagesy($src);
    $scale = min(1, $size / max($w, $h));
    $tw = max(1, (int) round($w * $scale));
    $th = max(1, (int) round($h * $scale));

    $out = imagecreatetruecolor($tw, $th);
    if (in_array($ext, ['png', 'gif'], true)) {          // preserve transparency
        imagealphablending($out, false);
        imagesavealpha($out, true);
        imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    }
    imagecopyresampled($out, $src, 0, 0, 0, 0, $tw, $th, $w, $h);

    $thumbAbs = upload_dir($c) . '/' . thumb_rel($rel);
    $dir = dirname($thumbAbs);
    if (!is_dir($dir) && !@mkdir($dir, 0775, true)) {
        imagedestroy($src);
        imagedestroy($out);
        return;
    }

    switch ($ext) {
        case 'png':  imagepng($out, $thumbAbs, 6); break;
        case 'gif':  imagegif($out, $thumbAbs); break;
        case 'webp': function_exists('imagewebp') ? imagewebp($out, $thumbAbs, 80) : imagejpeg($out, $thumbAbs, 80); break;
        case 'avif': function_exists('imageavif') ? imageavif($out, $thumbAbs, 80) : imagejpeg($out, $thumbAbs, 80); break;
        default:     imagejpeg($out, $thumbAbs, 80);
    }
    imagedestroy($src);
    imagedestroy($out);
    @chmod($thumbAbs, 0664);
}

/** Resolve the binary for server-side video thumbnails from the config
 *  'ffmpeg' key: '' disables, 'auto' detects ffmpeg and then
 *  ffmpegthumbnailer, anything else is an explicit binary path. The
 *  result is cached per request. */
function ffmpeg_bin(array $c): ?string
{
    static $cache = null;
    if ($cache !== null) return $cache === '' ? null : $cache;
    $cache = '';
    $cfg = trim((string) ($c['ffmpeg'] ?? ''));
    if ($cfg !== '' && function_exists('exec') && !in_array('exec', array_map('trim', explode(',', (string) ini_get('disable_functions'))), true)) {
        if ($cfg !== 'auto') {
            if (is_file($cfg)) $cache = $cfg;
        } else {
            foreach (['ffmpeg', 'ffmpegthumbnailer'] as $b) {
                $p = trim((string) @shell_exec('command -v ' . $b . ' 2>/dev/null'));
                if ($p !== '' && is_executable($p)) { $cache = $p; break; }
            }
        }
    }
    return $cache === '' ? null : $cache;
}

/** Grab a mid-point poster frame of a video into the thumbs cache as
 *  thumbs/<dir>/<name>.jpg (config 'ffmpeg'). ffmpegthumbnailer seeks
 *  50% in; plain ffmpeg seeks 1s and falls back to the first frame when
 *  the video is shorter. A <name>.jpg.fail marker stops repeated
 *  attempts after an error. */
function video_thumb(array $c, string $absPath, string $rel): void
{
    $bin = ffmpeg_bin($c);
    if (!$bin || !is_file($absPath)) return;
    $size = max(16, (int) $c['thumb_size']);
    $name = pathinfo(str_replace('\\', '/', $rel), PATHINFO_FILENAME);
    $dirRel = trim(dirname(str_replace('\\', '/', $rel)), '/.');
    $outRel = $c['thumbs_dir'] . '/' . ($dirRel ? $dirRel . '/' : '') . $name . '.jpg';
    $thumbAbs = upload_dir($c) . '/' . $outRel;
    if (is_file($thumbAbs) || is_file($thumbAbs . '.fail')) return;
    $outDir = dirname($thumbAbs);
    if (!is_dir($outDir) && !@mkdir($outDir, 0775, true)) return;
    $ok = false;
    if (basename($bin) === 'ffmpegthumbnailer') {
        exec($bin . ' -i ' . escapeshellarg($absPath) . ' -o ' . escapeshellarg($thumbAbs) .
            ' -s ' . $size . ' -t 50% 2>/dev/null', $o, $rc);
        $ok = is_file($thumbAbs);
    } else {
        exec($bin . ' -y -ss 1 -i ' . escapeshellarg($absPath) . ' -frames:v 1 -vf scale=' . $size . ':-2' .
            ' ' . escapeshellarg($thumbAbs) . ' 2>/dev/null', $o, $rc);
        if (!is_file($thumbAbs)) {   // shorter than the seek: first frame instead
            exec($bin . ' -y -i ' . escapeshellarg($absPath) . ' -frames:v 1 -vf scale=' . $size . ':-2' .
                ' ' . escapeshellarg($thumbAbs) . ' 2>/dev/null', $o, $rc);
        }
        $ok = is_file($thumbAbs);
    }
    if ($ok) {
        @chmod($thumbAbs, 0664);
        @touch($thumbAbs, (int) @filemtime($absPath) ?: time());
    } else {
        @file_put_contents($thumbAbs . '.fail', '');
    }
}

function image_ext(): array
{
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'svg', 'bmp'];
}

function video_ext(): array
{
    return ['mp4', 'webm', 'ogv', 'm4v', 'mov'];
}

function audio_ext(): array
{
    return ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac'];
}

function doc_ext(): array
{
    // documents & archives (.tar.gz arrives here as .gz)
    return ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
            'odt', 'ods', 'odp', 'rtf', 'txt', 'csv', 'md', 'epub',
            'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'];
}

function allowed_ext(): array
{
    return array_merge(image_ext(), video_ext(), audio_ext(), doc_ext());
}

function upload_dir(array $c): string
{
    $dir = __DIR__ . '/' . $c['upload_dir'];
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    return $dir;
}

function base_url(array $c): string
{
    return rtrim(dirname($_SERVER['SCRIPT_NAME']), '/') . '/' . $c['upload_dir'];
}

/** Validate a subfolder path ("", "a", "a/b"). Blocks traversal. */
function safe_dir(string $d): string
{
    $d = trim(str_replace('\\', '/', $d), '/');
    if ($d === '') return '';
    if (preg_match('/(\.\.|[<>:"|?*\x00])/', $d) || preg_match('/[^\w\/ \-]/', $d)) {
        fail('Invalid folder path');
    }
    return $d;
}

/** Validate a file basename. */
function safe_name(string $n): string
{
    $n = basename($n);
    if ($n === '' || $n[0] === '.' || !preg_match('/^[A-Za-z0-9._-]+$/', $n)) {
        fail('Invalid file name');
    }
    return $n;
}

/** Absolute path of a managed file; fails unless it exists. */
function resolve_file(array $c, string $file, string $dir): string
{
    $dir = safe_dir($dir);
    $file = safe_name($file);
    $root = realpath(upload_dir($c));
    $path = realpath($root . ($dir ? '/' . $dir : '') . '/' . $file);
    if ($path === false || !str_starts_with($path, $root . DIRECTORY_SEPARATOR) || !is_file($path)) {
        fail('File not found');
    }
    return $path;
}

/* ---------- local assets ---------- */

/** Format a byte count as a short human string (used for the quota error). */
function fm_bytes(int $b): string
{
    if ($b >= 1073741824) return round($b / 1073741824, 1) . ' GB';
    if ($b >= 1048576) return round($b / 1048576, 1) . ' MB';
    if ($b >= 1024) return round($b / 1024, 1) . ' KB';
    return $b . ' B';
}

/** Best-effort MIME type of a file (null when it cannot be determined). */
function fm_mime(string $abs): ?string
{
    if (!is_file($abs)) return null;
    if (function_exists('finfo_open')) {
        $fi = finfo_open(FILEINFO_MIME_TYPE);
        $m = $fi ? finfo_file($fi, $abs) : false;
        if ($fi) finfo_close($fi);
        if (is_string($m) && $m !== '') return $m;
    }
    if (function_exists('mime_content_type')) {
        $m = @mime_content_type($abs);
        if (is_string($m) && $m !== '') return $m;
    }
    return null;
}

function local_asset(array $c, string $relPath): array
{
    $relPath = ltrim(str_replace('\\', '/', $relPath), '/');
    $dir = $relPath === basename($relPath) ? '' : dirname($relPath);
    $dir = $dir === '.' ? '' : $dir;
    $file = basename($relPath);
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $isVideo = in_array($ext, video_ext(), true);
    $isAudio = in_array($ext, audio_ext(), true);
    $isDoc = in_array($ext, doc_ext(), true);
    $name = pathinfo($file, PATHINFO_FILENAME);

    $url = base_url($c) . '/' . implode('/', array_map('rawurlencode', explode('/', $relPath)));
    if ($isAudio || $isDoc) {
        $thumb = null;   // audio has no preview image — the card shows an icon
    } elseif ($isVideo) {
        // a client-generated poster lives next to the video as <name>.jpg;
        // otherwise the config 'ffmpeg' binary caches a frame in thumbs/
        $posterRel = ($dir ? $dir . '/' : '') . $name . '.jpg';
        if (is_file(upload_dir($c) . '/' . $posterRel)) {
            $thumb = base_url($c) . '/' . implode('/', array_map('rawurlencode', explode('/', $posterRel)));
        } else {
            $tRel = $c['thumbs_dir'] . '/' . ($dir ? $dir . '/' : '') . $name . '.jpg';
            $tAbs = upload_dir($c) . '/' . $tRel;
            if (!is_file($tAbs) && !is_file($tAbs . '.fail')) {
                video_thumb($c, upload_dir($c) . '/' . $relPath, $relPath);
            }
            $thumb = is_file($tAbs)
                ? base_url($c) . '/' . implode('/', array_map('rawurlencode', explode('/', $tRel)))
                : null;
        }
    } else {
        $thumb = thumb_url($c, $relPath) ?: $url;
    }

    // image dimensions (videos: not probed server-side)
    $w = null; $h = null;
    if (!$isVideo) {
        $gi = @getimagesize(upload_dir($c) . '/' . $relPath);
        if ($gi) { $w = $gi[0]; $h = $gi[1]; }
    }

    // video duration sidecar (<base>.fm.json, written with the poster)
    $duration = null;
    if ($isVideo) {
        $metaRel = ($dir ? $dir . '/' : '') . $name . '.fm.json';
        if (is_file(upload_dir($c) . '/' . $metaRel)) {
            $meta = json_decode((string) @file_get_contents(upload_dir($c) . '/' . $metaRel), true);
            if (is_array($meta) && isset($meta['duration']) && $meta['duration'] > 0) {
                $duration = (float) $meta['duration'];
            }
        }
    }

    // title/alt/tags overrides from the same sidecar (?action=meta; the EXIF
    // caption or the filename base stay the fallback)
    $ov = fm_meta_overrides(upload_dir($c) . '/' . $relPath);

    return [
        'type'     => $isVideo ? 'video' : ($isAudio ? 'audio' : ($isDoc ? 'file' : 'image')),
        'provider' => 'local',
        'filename' => $file,
        'dir'      => $dir,
        'title'    => $ov['title'] ?? $name,
        'alt'      => $ov['alt'] ?? $name,
        'tags'     => $ov['tags'] ?? [],
        'cc'       => $ov['cc'] ?? [],
        'pub'      => (int) ($ov['pub'] ?? 0),   // v3.77 scheduled publishing (0 = live)
        'src'      => $url,
        'thumb'    => $thumb,
        'width'    => $w,
        'height'   => $h,
        'bytes'    => @filesize(upload_dir($c) . '/' . $relPath) ?: null,
        'mtime'    => @filemtime(upload_dir($c) . '/' . $relPath) ?: null,
        'mime'     => fm_mime(upload_dir($c) . '/' . $relPath),
        'duration' => $duration,
        'taken'    => taken_ts($c, $relPath),
        'versions' => max(0, (int) ($c['versions'] ?? 0)) > 0
            ? count(list_versions($c, $dir, $file)) : 0,
    ];
}

function list_files(array $c): array
{
    $dirParam = (string) ($_GET['dir'] ?? '');
    if ($dirParam === '_trash') return list_trash($c);
    if ($dirParam === '_recent') return list_recent($c);
    if (preg_match('/^_album:[0-9a-z]{1,20}$/', $dirParam)) return list_album($c, substr($dirParam, 7));
    $dir = safe_dir($dirParam);
    $root = upload_dir($c);
    $path = $root . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');

    $dirs = [];
    $files = [];
    foreach (scandir($path) ?: [] as $f) {
        if ($f[0] === '.') continue;
        if (is_dir($path . '/' . $f) && $f === $c['thumbs_dir']) continue; // hide thumbs/
        if (is_ann_svg($f) || is_fm_meta($f)) continue; // editor sidecars
        if (is_version_file($f)) continue;              // version-history copies
        $full = $path . '/' . $f;
        if (is_dir($full)) {
            $dirs[] = $f;
            continue;
        }
        if (in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), allowed_ext(), true)) {
            $files[] = $f;
        }
    }
    natcasesort($dirs);
    $dirs = array_values($dirs);

    $sortMap = ['name' => 'name', 'newest' => 'newest', 'size' => 'size', 'type' => 'type', 'taken' => 'taken'];
    $sort    = $sortMap[(string) ($_GET['sort'] ?? '')] ?? 'newest';
    $rev     = ($_GET['rev'] ?? '') === '1';
    $limit   = max(0, (int) ($_GET['limit'] ?? 0));
    $offset  = max(0, (int) ($_GET['offset'] ?? 0));
    if (!$limit) $limit = (int) ($c['page_size'] ?? 0);   // server-configured page size

    if ($limit > 0) {
        /* server-side pagination: the client trusts the returned order,
           so the requested sort must be applied here */
        if ($sort === 'name') {
            usort($files, fn (string $a, string $b): int
                => strcasecmp(pathinfo($a, PATHINFO_FILENAME), pathinfo($b, PATHINFO_FILENAME)));
        } elseif ($sort === 'size') {
            usort($files, fn (string $a, string $b): int
                => (filesize($path . '/' . $b) ?: 0) <=> (filesize($path . '/' . $a) ?: 0));
        } elseif ($sort === 'type') {
            usort($files, function (string $a, string $b): int {
                $ea = strtolower(pathinfo($a, PATHINFO_EXTENSION));
                $eb = strtolower(pathinfo($b, PATHINFO_EXTENSION));
                return $ea <=> $eb
                    ?: strcasecmp(pathinfo($a, PATHINFO_FILENAME), pathinfo($b, PATHINFO_FILENAME));
            });
        } elseif ($sort === 'taken') {
            /* photos by EXIF date taken; files without one fall back to
               their mtime so nothing ever sinks to the bottom */
            $taken = [];
            foreach ($files as $f) {
                $ts = taken_ts($c, ($dir ? $dir . '/' : '') . $f);
                $taken[$f] = $ts ?: (filemtime($path . '/' . $f) ?: 0);
            }
            usort($files, function (string $a, string $b) use ($taken): int {
                return $taken[$b] <=> $taken[$a];
            });
        } else {
            usort($files, function ($a, $b) use ($path) {
                return filemtime($path . '/' . $b) <=> filemtime($path . '/' . $a);
            });
        }
        if ($rev) $files = array_reverse($files);
        $total = count($files);
        $page  = array_slice($files, $offset, $limit);
        $rel = function (string $f) use ($dir): string {
            return ($dir ? $dir . '/' : '') . $f;
        };
        return [
            'ok'      => true,
            'cwd'     => $dir,
            'dirs'    => $dirs,
            'results' => array_map(fn (string $f) => local_asset($c, $rel($f)), $page),
            'paged'   => true,
            'total'   => $total,
            'more'    => $offset + count($page) < $total,
            'note'    => dirs_note($c, $dir),
            'labels'  => labels_read($c),
        ];
    }

    if ($sort === 'name') {
        usort($files, fn (string $a, string $b): int
            => strcasecmp(pathinfo($a, PATHINFO_FILENAME), pathinfo($b, PATHINFO_FILENAME)));
    } elseif ($sort === 'size') {
        usort($files, fn (string $a, string $b): int
            => (filesize($path . '/' . $b) ?: 0) <=> (filesize($path . '/' . $a) ?: 0));
    } elseif ($sort === 'type') {
        usort($files, function (string $a, string $b): int {
            $ea = strtolower(pathinfo($a, PATHINFO_EXTENSION));
            $eb = strtolower(pathinfo($b, PATHINFO_EXTENSION));
            return $ea <=> $eb
                ?: strcasecmp(pathinfo($a, PATHINFO_FILENAME), pathinfo($b, PATHINFO_FILENAME));
        });
    } elseif ($sort === 'taken') {
        $taken = [];
        foreach ($files as $f) {
            $ts = taken_ts($c, ($dir ? $dir . '/' : '') . $f);
            $taken[$f] = $ts ?: (filemtime($path . '/' . $f) ?: 0);
        }
        usort($files, function (string $a, string $b) use ($taken): int {
            return $taken[$b] <=> $taken[$a];
        });
    } else {
        usort($files, function ($a, $b) use ($path) {
            return filemtime($path . '/' . $b) <=> filemtime($path . '/' . $a);
        });
    }

    $rel = function (string $f) use ($dir): string {
        return ($dir ? $dir . '/' : '') . $f;
    };
    return [
        'ok'      => true,
        'cwd'     => $dir,
        'dirs'    => $dirs,
        'results' => array_map(fn (string $f) => local_asset($c, $rel($f)), $files),
        /* v3.69: this folder's note (banner) + the whole label map for the
           tree, folder cards and crumbs — one small round-trip-free payload */
        'note'    => dirs_note($c, $dir),
        'labels'  => labels_read($c),
    ];
}

/* newest uploads across all folders (virtual "Recents" view) */
function list_recent(array $c): array
{
    $root = upload_dir($c);
    $out = [];
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
            $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $p = $f->getPathname();
                if (strpos($p, $thumbs) !== false || strpos($p, $trash) !== false) continue;
                if (is_ann_svg($f->getFilename()) || is_fm_meta($f->getFilename())) continue;   // editor sidecars
                if (!in_array(strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION)), allowed_ext(), true)) continue;
                $out[] = ltrim(str_replace('\\', '/', substr($p, strlen($root) + 1)), '/');
            }
        } catch (Throwable $e) {}
    }
    usort($out, fn (string $a, string $b): int
        => filemtime($root . '/' . $b) <=> filemtime($root . '/' . $a));
    $out = array_slice($out, 0, max(1, (int) ($c['recents'] ?? 12)));
    return ['ok' => true, 'cwd' => '_recent', 'dirs' => [],
        'results' => array_map(fn (string $rel) => local_asset($c, $rel), $out)];
}

/** Convert an ini shorthand ("128M") to bytes. */
function ini_bytes(string $v): int
{
    $v = trim($v);
    $n = (int) $v;
    return match (strtoupper(substr($v, -1))) {
        'G' => $n * 1073741824,
        'M' => $n * 1048576,
        'K' => $n * 1024,
        default => $n,
    };
}

/* ---------- activity log (config 'activity') ---------- */

/** Append one entry to uploads/.fm-activity.jsonl (newest last) and trim
 *  the log to the configured cap. Called after successful mutations. */
function log_action(array $c, string $act, string $file = '', string $dir = '', array $extra = []): void
{
    $n = (int) ($c['activity'] ?? 0);
    if ($n <= 0) return;
    $p = upload_dir($c) . '/.fm-activity.jsonl';
    $rows = [];
    foreach (@file($p, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $d = json_decode($line, true);
        if (is_array($d) && isset($d['ts'], $d['act'])) $rows[] = $d;
    }
    $e = ['ts' => time(), 'act' => $act, 'file' => $file, 'dir' => $dir];
    if ($extra) $e['extra'] = $extra;
    /* v3.80: the audit view needs an actor — the request IP and, when the
       call came in on an API key, its label */
    if (!empty($_SERVER['REMOTE_ADDR'])) {
        $e['ip'] = substr((string) $_SERVER['REMOTE_ADDR'], 0, 45);
    }
    $ak = (isset($GLOBALS['FM_APIKEY']) && is_array($GLOBALS['FM_APIKEY'])) ? $GLOBALS['FM_APIKEY'] : null;
    if (is_array($ak) && ($ak['label'] ?? '') !== '') $e['via'] = (string) $ak['label'];
    $rows[] = $e;
    if (count($rows) > $n) $rows = array_slice($rows, -$n);
    @file_put_contents($p, implode("\n", array_map('json_encode', $rows)) . "\n", LOCK_EX);
}

/** v3.74: lifecycle webhooks — config 'webhook_url' receives a JSON POST
 *  for each enabled event: upload (single, chunked or imported from URL),
 *  delete, rename, move, restore, share, unshare. Config 'webhook_events'
 *  selects which events fire (default ['upload'] = v3.73 behaviour;
 *  '*' = every event). Fire-and-forget with a 3s cap; a dead receiver
 *  never blocks or fails the manager action itself. */
function webhook_events_wanted(array $c): array
{
    $want = $c['webhook_events'] ?? ['upload'];
    return is_array($want) ? array_map('strval', $want) : [(string) $want];
}

function webhook_fire(array $c, array $data): void
{
    $url = trim((string) ($c['webhook_url'] ?? ''));
    if ($url === '' || !filter_var($url, FILTER_VALIDATE_URL)) return;
    $ev = (string) ($data['event'] ?? '');
    if ($ev === '') return;
    $want = webhook_events_wanted($c);
    if (!in_array('*', $want, true) && !in_array($ev, $want, true)) return;
    $data['time'] = time();
    $ctx = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\n",
        'content' => json_encode($data), 'timeout' => 3, 'ignore_errors' => true,
    ]]);
    @file_get_contents($url, false, $ctx);
}

/** GET ?action=activity[&limit=] — the activity log, newest first. */
function activity_list(array $c): array
{
    $p = upload_dir($c) . '/.fm-activity.jsonl';
    $rows = [];
    foreach (@file($p, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $d = json_decode($line, true);
        if (is_array($d) && isset($d['ts'], $d['act'])) $rows[] = $d;
    }
    $rows = array_reverse($rows);
    $limit = min(500, max(1, (int) ($_GET['limit'] ?? 200)));
    return ['ok' => true, 'entries' => array_slice($rows, 0, $limit)];
}

/** v3.80: GET ?action=audit[&limit=][&format=csv] — the audit view of the
 *  activity log: every entry with its actor details (IP, API-key label).
 *  Management-level: requires the 'delete' permission. format=csv streams
 *  the log as a downloadable spreadsheet instead of JSON. */
function audit_list(array $c): void
{
    require_perm($c, 'delete');
    $p = upload_dir($c) . '/.fm-activity.jsonl';
    $rows = [];
    foreach (@file($p, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $d = json_decode($line, true);
        if (is_array($d) && isset($d['ts'], $d['act'])) $rows[] = $d;
    }
    $rows = array_reverse($rows);
    if ((string) ($_GET['format'] ?? '') === 'csv') {
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="aurorafm-audit.csv"');
        $out = fopen('php://output', 'w');
        fwrite($out, "\u{FEFF}");   // Excel BOM
        fputcsv($out, ['time', 'action', 'file', 'dir', 'ip', 'via', 'extra']);
        foreach ($rows as $e) {
            fputcsv($out, [
                gmdate('c', (int) $e['ts']),
                (string) $e['act'],
                (string) ($e['file'] ?? ''),
                (string) ($e['dir'] ?? ''),
                (string) ($e['ip'] ?? ''),
                (string) ($e['via'] ?? ''),
                json_encode($e['extra'] ?? null),
            ]);
        }
        fclose($out);
        exit;
    }
    $limit = min(2000, max(1, (int) ($_GET['limit'] ?? 400)));
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => true, 'entries' => array_slice($rows, 0, $limit)]);
    exit;
}

/* ---------- tags (sidecar 'tags', config-free) ---------- */

/** GET ?action=tags — tag names with usage counts across the library
 *  (sidecars of non-trashed files). */
function tags_report(array $c): array
{
    $root = upload_dir($c);
    $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
    $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
    $counts = [];
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile() || !is_fm_meta($f->getFilename())) continue;
                $p = $f->getPathname();
                if (strpos($p, $trash) !== false || strpos($p, $thumbs) !== false) continue;
                $meta = json_decode((string) @file_get_contents($p), true);
                if (!is_array($meta) || !is_array($meta['tags'] ?? null)) continue;
                foreach ($meta['tags'] as $tg) {
                    if (is_string($tg) && $tg !== '') $counts[$tg] = ($counts[$tg] ?? 0) + 1;
                }
            }
        } catch (Throwable $e) {}
    }
    arsort($counts);
    return ['ok' => true, 'tags' => $counts];
}

/** v3.80: POST {from, to} — rename (or merge) a tag across the whole
 *  library. Every sidecar carrying `from` gets it replaced with `to`
 *  (deduped); an empty `to` removes the tag. Files that already carry
 *  `to` just lose `from`. Returns the number of files changed. */
function tag_rename(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $from = trim((string) ($b['from'] ?? ''));
    $to = trim(str_replace([',', "\r", "\n"], ' ', (string) ($b['to'] ?? '')));
    if (function_exists('mb_substr') ? mb_strlen($to) > 24 : strlen($to) > 72) $to = mb_substr($to, 0, 24);
    if ($from === '') fail('Missing tag');
    $root = upload_dir($c);
    $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
    $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
    $n = 0;
    if (is_dir($root) && $to !== $from) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile() || !is_fm_meta($f->getFilename())) continue;
                $p = $f->getPathname();
                if (strpos($p, $trash) !== false || strpos($p, $thumbs) !== false) continue;
                $meta = json_decode((string) @file_get_contents($p), true);
                if (!is_array($meta) || !is_array($meta['tags'] ?? null)) continue;
                if (!in_array($from, $meta['tags'], true)) continue;
                $tags = array_values(array_filter($meta['tags'],
                    fn ($tg): bool => is_string($tg) && $tg !== '' && $tg !== $from));
                if ($to !== '') $tags[] = $to;
                $meta['tags'] = array_slice(array_values(array_unique($tags)), 0, 12);
                if (!$meta['tags']) unset($meta['tags']);
                if (!@file_put_contents($p, json_encode($meta), LOCK_EX)) continue;
                $n++;
            }
        } catch (Throwable $e) { /* partial progress is fine */ }
    }
    log_action($c, 'renametag', $to !== '' ? $from . ' -> ' . $to : $from);
    return ['ok' => true, 'files' => $n];
}

/* ---------- v3.80: cleanup scan (Actions menu) ---------- */

/** Which sidecars and thumbnails belong to files that no longer exist?
 *  GET ?action=cleanup — {emptyDirs, sidecars (list), thumbs (count)};
 *  POST {what: 'sidecars'|'thumbs'} sweeps a whole class, POST {dir} or
 *  {what:'emptydirs'} removes one or all empty folders. Local storage
 *  only — a remote adapter's local cache must not be pruned. */
function cleanup_scan(array $c): array
{
    $st = is_array($c['storage'] ?? null) ? $c['storage'] : [];
    if (($st['type'] ?? 'local') !== 'local') fail('Cleanup works on local storage only');
    $root = upload_dir($c);
    $out = ['ok' => true, 'emptyDirs' => [], 'sidecars' => [], 'thumbs' => 0];
    if (!is_dir($root)) return $out;
    $trashRel = trash_name($c);
    $thumbsRel = trim((string) $c['thumbs_dir'], '/');
    $dirs = [];          // every folder, relative
    $filesByDir = [];    // dir rel => [basename, ...]
    $meta = []; $ann = []; $tthumbs = [];
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($it as $f) {
            $rel = ltrim(str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1)), '/');
            if ($f->isDir()) {
                /* the previews mirror and the trash are maintenance areas,
                   never empty-folder candidates themselves */
                if ($thumbsRel !== '' && ($rel === $thumbsRel || str_starts_with($rel, $thumbsRel . '/'))) continue;
                if ($rel === $trashRel || str_starts_with($rel, $trashRel . '/')) continue;
                $dirs[] = $rel;
                continue;
            }
            if ($thumbsRel !== '' && str_starts_with($rel, $thumbsRel . '/')) {
                if (!is_fm_meta(basename($rel))) $tthumbs[] = $rel;
                continue;
            }
            if (str_starts_with($rel, $trashRel . '/')) continue;
            $dir = str_replace('\\', '/', dirname($rel));
            if ($dir === '.') $dir = '';
            $base = basename($rel);
            if (is_fm_meta($base)) { $meta[] = ['rel' => $rel, 'dir' => $dir, 'base' => substr($base, 0, -8)]; continue; }
            if (is_ann_svg($base)) { $ann[] = ['rel' => $rel, 'dir' => $dir, 'base' => substr($base, 0, -7)]; continue; }
            $filesByDir[$dir][] = strtolower($base);
        }
    } catch (Throwable $e) { /* partial results are fine */ }

    /* empty folders: a folder whose entire subtree holds no real file —
       leaf empties are listed, deleting bottom-up frees the parents */
    $hasFiles = [];
    foreach ($filesByDir as $d => $fs) {
        if (!count($fs)) continue;
        $parts = $d === '' ? [] : explode('/', $d);
        for ($i = 1; $i <= count($parts); $i++) $hasFiles[implode('/', array_slice($parts, 0, $i))] = true;
        $hasFiles[''] = true;
    }
    usort($dirs, fn (string $a, string $b): int => substr_count($b, '/') <=> substr_count($a, '/'));
    foreach ($dirs as $d) {
        /* hidden working dirs (.staging & co) are housekeeping, not litter */
        if (isset($hasFiles[$d]) || $d[0] === '.') continue;
        $out['emptyDirs'][] = $d;
    }

    /* orphan sidecars: <file>.fm.json / <file>.fm.svg with no <file>.* */
    $sib = [];
    foreach ($filesByDir as $d => $fs) {
        foreach ($fs as $b) $sib[$d][$b] = true;
    }
    foreach (array_merge($meta, $ann) as $sc) {
        $d = $sc['dir']; $base = strtolower($sc['base']);
        $ok = false;
        foreach (($sib[$d] ?? []) as $b => $_) {
            if (str_starts_with($b, $base . '.')) { $ok = true; break; }
        }
        if (!$ok) $out['sidecars'][] = $sc['rel'];
    }

    /* orphan thumbnails: thumbs/<rel> with no uploads/<rel> file */
    $all = [];
    foreach ($filesByDir as $d => $fs) {
        foreach ($fs as $b) $all[($d ? $d . '/' : '') . $b] = true;
    }
    foreach ($tthumbs as $rel) {
        $fileRel = substr($rel, strlen($thumbsRel) + 1);
        if (!isset($all[$fileRel])) $out['thumbs']++;
    }
    return $out;
}

/** GET scans; POST sweeps — one entry point, method decides. */
function cleanup_route(array $c, string $method): array
{
    return strtoupper($method) === 'POST' ? cleanup_run($c) : cleanup_scan($c);
}

/** POST ?action=cleanup — sweep one class or one empty folder. */
function cleanup_run(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    $what = (string) ($b['what'] ?? '');
    $dirParam = isset($b['dir']) && !is_array($b['dir']) ? (string) $b['dir'] : null;
    if ($dirParam !== null) {
        $dir = safe_dir($dirParam);
        if ($dir === '') fail('Invalid folder');
        $base = upload_dir($c) . '/' . $dir;
        $scan = cleanup_scan($c);
        if (!in_array($dir, $scan['emptyDirs'], true)) fail('Folder is not empty (or is not empty of files)');
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($it as $f) { $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname()); }
        @rmdir($base);
        log_action($c, 'cleanup', $dir);
        return ['ok' => true];
    }
    if ($what === 'emptydirs') {
        $scan = cleanup_scan($c);
        $n = 0;
        foreach ($scan['emptyDirs'] as $d) {   // deepest first
            try { $base = upload_dir($c) . '/' . safe_dir($d); } catch (Throwable $e) { continue; }
            if (!is_dir($base)) continue;
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($base, FilesystemIterator::SKIP_DOTS),
                RecursiveIteratorIterator::CHILD_FIRST
            );
            foreach ($it as $f) { $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname()); }
            if (@rmdir($base)) $n++;
        }
        log_action($c, 'cleanup', $n . ' empty folder(s)');
        return ['ok' => true, 'removed' => $n];
    }
    $scan = cleanup_scan($c);
    if ($what === 'sidecars') {
        $n = 0;
        foreach ($scan['sidecars'] as $rel) {
            if (@unlink(upload_dir($c) . '/' . $rel)) $n++;
        }
        log_action($c, 'cleanup', $n . ' orphan sidecar(s)');
        return ['ok' => true, 'removed' => $n];
    }
    if ($what === 'thumbs') {
        $root = upload_dir($c);
        $thumbsRel = trim((string) $c['thumbs_dir'], '/');
        $tbase = $root . '/' . $thumbsRel;
        if ($thumbsRel === '' || !is_dir($tbase)) return ['ok' => true, 'removed' => 0];
        $all = [];
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $rel = ltrim(str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1)), '/');
                if ($thumbsRel !== '' && str_starts_with($rel, $thumbsRel . '/')) continue;
                if (str_starts_with($rel, trash_name($c) . '/')) continue;
                $all[$rel] = true;
            }
        } catch (Throwable $e) {}
        $n = 0;
        $tit = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($tbase, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($tit as $f) {
            $p = $f->getPathname();
            $rel = ltrim(str_replace('\\', '/', substr($p, strlen($root) + 1)), '/');
            if ($f->isDir()) { @rmdir($p); continue; }
            if (is_fm_meta(basename($rel))) continue;   // sidecars-in-thumbs: never reported, never swept
            if (isset($all[substr($rel, strlen($thumbsRel) + 1)])) continue;
            if (@unlink($p)) $n++;
        }
        log_action($c, 'cleanup', $n . ' orphan thumbnail(s)');
        return ['ok' => true, 'removed' => $n];
    }
    fail('Nothing to clean');
}

/* ---------- checksums ---------- */

/** GET ?action=hash&file=&dir= — MD5 + SHA-256 of a stored file. */
function hash_info(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $rel = ($dir ? $dir . '/' : '') . basename((string) ($_GET['file'] ?? ''));
    st_ensure_local($c, $rel);
    $path = resolve_file($c, (string) ($_GET['file'] ?? ''), $dir);
    return ['ok' => true, 'md5' => md5_file($path), 'sha256' => hash_file('sha256', $path)];
}

/* ---------- text files (built-in editor) ---------- */

function text_ext(): array
{
    return ['txt', 'md', 'markdown', 'csv', 'json', 'css', 'js', 'mjs', 'xml',
            'svg', 'yml', 'yaml', 'ini', 'log', 'env', 'conf', 'htaccess', 'diff'];
}

/** GET ?action=textget&file=&dir= — text content for the built-in editor. */
function text_get(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $rel = ($dir ? $dir . '/' : '') . basename((string) ($_GET['file'] ?? ''));
    st_ensure_local($c, $rel);
    $path = resolve_file($c, (string) ($_GET['file'] ?? ''), $dir);
    if (!in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), text_ext(), true)) {
        fail('Not a text file');
    }
    if ((int) @filesize($path) > 1048576) fail('File too large for the text editor (max 1 MB)');
    return ['ok' => true, 'text' => (string) @file_get_contents($path),
            'writable' => ($c['text_edit'] ?? true)
                && (($c['permissions']['rename'] ?? true) || ($c['permissions']['upload'] ?? true))];
}

/** POST JSON {file, dir?, text} — write a text file back. The previous
 *  bytes become a version copy (config 'versions'). */
function text_put(array $c): array
{
    require_perm($c, 'rename');
    if (($c['text_edit'] ?? true) === false) fail('Text editing is disabled (config \'text_edit\')');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $rel = ($dir ? $dir . '/' : '') . basename((string) ($b['file'] ?? ''));
    st_ensure_local($c, $rel);
    $path = resolve_file($c, (string) ($b['file'] ?? ''), $dir);
    if (!in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), text_ext(), true)) {
        fail('Not a text file');
    }
    $text = (string) ($b['text'] ?? '');
    if (strlen($text) > 1048576) fail('Text too large (max 1 MB)');
    rotate_versions($c, $path);
    if (!@file_put_contents($path, $text, LOCK_EX)) fail('Could not save file');
    @chmod($path, 0664);
    st_put($c, $rel, $path);
    log_action($c, 'text', basename($path), $dir);
    return ['ok' => true, 'result' => local_asset($c, $rel)];
}

/* ---------- upload from URL / zip extract / batch convert ---------- */

/** POST JSON {url, dir?} — fetch a remote https file into uploads. Opt-in
 *  (config 'fetch_url'); private/reserved hosts are refused. */
function fetch_url_file(array $c): array
{
    require_perm($c, 'upload');
    if (!$c['fetch_url']) fail('Upload from URL is disabled (set \'fetch_url\' => true)');
    $b = json_input();
    $url = trim((string) ($b['url'] ?? ''));
    $p = parse_url($url);
    $host = strtolower((string) ($p['host'] ?? ''));
    if (($p['scheme'] ?? '') !== 'https' || $host === '' || $host === 'localhost') {
        fail('URL not allowed');
    }
    $ip = (string) @gethostbyname($host);
    if ($ip === $host
        || !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
        fail('URL not allowed');
    }
    $bin = http_get($url, [], 30);
    if (strlen($bin) > $c['max_mb'] * 1048576) fail('File too large (max ' . $c['max_mb'] . ' MB)');
    $pathPart = (string) ($p['path'] ?? '');
    $ext = strtolower(pathinfo($pathPart, PATHINFO_EXTENSION));
    if (!in_array($ext, allowed_ext(), true)) fail('File type not allowed');
    $tmp = tempnam(sys_get_temp_dir(), 'fmurl');
    @file_put_contents($tmp, $bin);
    $name = preg_replace('/[^A-Za-z0-9._-]/', '_', pathinfo($pathPart, PATHINFO_FILENAME)) ?: 'file';
    if (preg_match('/^[._-]+$/', $name)) $name = 'file';
    try {
        $res = finish_upload($c, ['name' => $name . '.' . $ext, 'tmp_name' => $tmp,
            'size' => strlen($bin), 'error' => UPLOAD_ERR_OK], safe_dir($b['dir'] ?? ''), false);
    } finally {
        @unlink($tmp);
    }
    return $res;
}

/** POST JSON {file, dir?} — extract a zip archive into a folder named after
 *  it. Entry names are sanitized (traversal blocked), max 200 files. */
function unzip_file(array $c): array
{
    require_perm($c, 'upload');
    if (!class_exists('ZipArchive')) fail('ZIP is not supported on this server (ZipArchive missing)', 501);
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $rel = ($dir ? $dir . '/' : '') . basename((string) ($b['file'] ?? ''));
    st_ensure_local($c, $rel);
    $path = resolve_file($c, (string) ($b['file'] ?? ''), $dir);
    if (strtolower(pathinfo($path, PATHINFO_EXTENSION)) !== 'zip') fail('Not a zip archive');
    $zip = new ZipArchive();
    if ($zip->open($path) !== true) fail('Could not read the archive');
    $name = pathinfo($path, PATHINFO_FILENAME);
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    $destName = $name;
    $i = 1;
    while (is_dir($base . '/' . $destName)) { $destName = $name . '-' . (++$i); }
    $dest = $base . '/' . $destName;
    if (!@mkdir($dest, 0775, true)) fail('Could not create folder');
    $made = [];
    for ($i = 0; $i < $zip->numFiles && count($made) < 200; $i++) {
        $entry = (string) $zip->getNameIndex($i);
        if ($entry === '' || str_ends_with($entry, '/')) continue;
        $parts = array_values(array_filter(explode('/', str_replace('\\', '/', $entry)),
            fn (string $s): bool => $s !== '' && $s !== '.'));
        /* a parent-dir entry never relocates into the destination — the
           filter used to silently strip the '..' and extract the file
           inside the folder, which hides the archive's intent */
        if (in_array('..', $parts, true)) continue;
        if (!$parts || count($parts) > 6) continue;   // depth guard
        $clean = array_map(fn (string $s): string => preg_replace('/[^A-Za-z0-9._-]/', '_', $s) ?: 'f', $parts);
        $fileName = (string) end($clean);
        $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        if (!in_array($ext, allowed_ext(), true) || is_ann_svg($fileName) || is_fm_meta($fileName)) continue;
        $abs = $dest . '/' . implode('/', $clean);
        if (!is_dir(dirname($abs))) @mkdir(dirname($abs), 0775, true);
        $stream = $zip->getStream($entry);
        if (!$stream) continue;
        $bin = (string) stream_get_contents($stream);
        fclose($stream);
        if (@file_put_contents($abs, $bin, LOCK_EX) === false) continue;
        @chmod($abs, 0664);
        $made[] = ltrim(str_replace('\\', '/', substr($abs, strlen(upload_dir($c)) + 1)), '/');
    }
    $zip->close();
    foreach ($made as $mRel) {
        if (in_array(strtolower(pathinfo($mRel, PATHINFO_EXTENSION)), image_ext(), true)) {
            make_thumb($c, upload_dir($c) . '/' . $mRel, $mRel);
        }
    }
    if (!$made) fail('Nothing extractable found in the archive');
    log_action($c, 'unzip', basename($path), $dir, ['n' => count($made)]);
    return ['ok' => true, 'dir' => ($dir ? $dir . '/' : '') . $destName,
            'count' => count($made),
            'results' => array_map(fn (string $r): array => local_asset($c, $r), $made)];
}

/** POST JSON {files:[{file,dir}], fmt, max?, quality?} — GD-convert selected
 *  images into new copies (name.<fmt>), optionally downscaled to `max` px
 *  on the long edge. AVIF needs GD support on this server. */
function batch_convert(array $c): array
{
    require_perm($c, 'upload');
    $b = json_input();
    $list = is_array($b['files'] ?? null) ? $b['files'] : [];
    if (!$list || count($list) > 50) fail('Nothing to convert (max 50 files)');
    $fmt = strtolower((string) ($b['fmt'] ?? 'webp'));
    if (!in_array($fmt, ['webp', 'jpg', 'jpeg', 'png', 'avif'], true)) fail('Unknown format');
    $extOut = $fmt === 'jpeg' ? 'jpg' : $fmt;
    $fn = ['jpg' => 'imagejpeg', 'jpeg' => 'imagejpeg', 'png' => 'imagepng',
           'webp' => 'imagewebp', 'avif' => 'imageavif'][$fmt];
    if (!function_exists($fn)) fail('Server cannot encode ' . strtoupper($extOut) . ' (GD)');
    $max = max(0, min(4096, (int) ($b['max'] ?? 0)));
    $q = max(40, min(95, (int) ($b['quality'] ?? 85)));
    $out = [];
    foreach ($list as $row) {
        try {
            $dir = safe_dir((string) ($row['dir'] ?? ''));
            $rel = ($dir ? $dir . '/' : '') . basename((string) ($row['file'] ?? ''));
            st_ensure_local($c, $rel);
            $path = resolve_file($c, (string) ($row['file'] ?? ''), $dir);
            $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            if (!in_array($ext, gd_exts(), true) || $ext === $extOut) continue;
            $img = gd_load($path);
            if ($max > 0) {
                $sw = imagesx($img);
                $sh = imagesy($img);
                $long = max($sw, $sh);
                if ($long > $max) {
                    $dw = max(1, (int) round($sw * $max / $long));
                    $dh = max(1, (int) round($sh * $max / $long));
                    $dst = imagecreatetruecolor($dw, $dh);
                    if (in_array($ext, ['png', 'gif', 'webp'], true)) {
                        imagealphablending($dst, false);
                        imagesavealpha($dst, true);
                        imagefilledrectangle($dst, 0, 0, $dw, $dh, imagecolorallocatealpha($dst, 0, 0, 0, 127));
                    }
                    imagecopyresampled($dst, $img, 0, 0, 0, 0, $dw, $dh, $sw, $sh);
                    imagedestroy($img);
                    $img = $dst;
                }
            }
            $name = pathinfo($path, PATHINFO_FILENAME);
            $final = $name . '.' . $extOut;
            $i = 1;
            while (file_exists(dirname($path) . '/' . $final)) {
                $final = $name . '-' . (++$i) . '.' . $extOut;
            }
            $ok = $fn($img, dirname($path) . '/' . $final, $q);
            imagedestroy($img);
            if (!$ok) continue;
            @chmod(dirname($path) . '/' . $final, 0664);
            $newRel = ($dir ? $dir . '/' : '') . $final;
            make_thumb($c, dirname($path) . '/' . $final, $newRel);
            st_put($c, $newRel, dirname($path) . '/' . $final);
            $out[] = local_asset($c, $newRel);
        } catch (Throwable $e) {}
    }
    if (!$out) fail('Nothing converted');
    log_action($c, 'convert', '', '', ['n' => count($out)]);
    return ['ok' => true, 'results' => $out];
}

/* ---------- storage adapters (config 'storage') ----------
 * With 'type' => 's3' or 'webdav', original file bytes are mirrored to the
 * remote store on every write (upload, edit, replace, rename, copy, unzip,
 * convert, text save) and pulled back lazily when a local copy is missing
 * (e.g. a freshly synced server). Thumbnails, versions, trash and sidecars
 * stay local, so every feature keeps working unchanged. 'sync' pulls remote
 * originals that are missing locally. */

function st_cfg(array $c): ?array
{
    $s = is_array($c['storage'] ?? null) ? $c['storage'] : [];
    $type = strtolower((string) ($s['type'] ?? ''));
    if ($type === 's3' && ($s['key'] ?? '') !== '' && ($s['secret'] ?? '') !== ''
        && ($s['bucket'] ?? '') !== '') return $s;
    if ($type === 'webdav' && ($s['base'] ?? '') !== '') return $s;
    return null;
}

/** Remote object key for a path relative to the upload dir ("a/b.png",
 *  ".trash/x.png", "a/b.png.fm-v1.png" — sidecars never go remote). */
function st_key(array $c, string $rel): string
{
    $prefix = trim((string) (st_cfg($c)['prefix'] ?? ''), '/');
    $rel = ltrim(str_replace('\\', '/', $rel), '/');
    return ($prefix !== '' ? $prefix . '/' : '') . $rel;
}

/** Push a local file to the remote store. Best-effort: a failed push keeps
 *  the local copy intact (the next successful write of the file retries). */
function st_put(array $c, string $rel, string $abs): bool
{
    $cfg = st_cfg($c);
    if (!$cfg || !is_file($abs)) return false;
    try {
        if ($cfg['type'] === 's3') {
            [$code] = s3_request($cfg, 'PUT', st_key($c, $rel),
                (string) @file_get_contents($abs), fm_mime($abs) ?: 'application/octet-stream');
        } else {
            dav_ensure_dir($cfg, dirname(st_key($c, $rel)));
            [$code] = dav_request($cfg, 'PUT', st_key($c, $rel), (string) @file_get_contents($abs));
        }
        return $code > 0 && $code < 300;
    } catch (Throwable $e) {
        return false;
    }
}

/** Make sure the local copy of $rel exists, pulling it from the remote
 *  store when missing (used before thumbnails, variants, edits, zips). */
function st_ensure_local(array $c, string $rel): void
{
    $cfg = st_cfg($c);
    if (!$cfg) return;
    $rel = ltrim(str_replace('\\', '/', $rel), '/');
    $abs = upload_dir($c) . '/' . $rel;
    if (is_file($abs)) return;
    try {
        if ($cfg['type'] === 's3') [$code, $body] = s3_request($cfg, 'GET', st_key($c, $rel));
        else [$code, $body] = dav_request($cfg, 'GET', st_key($c, $rel));
        if ($code > 0 && $code < 300 && $body !== '') {
            if (!is_dir(dirname($abs))) @mkdir(dirname($abs), 0775, true);
            @file_put_contents($abs, $body, LOCK_EX);
            @chmod($abs, 0664);
        }
    } catch (Throwable $e) {}
}

function st_delete(array $c, string $rel): bool
{
    $cfg = st_cfg($c);
    if (!$cfg) return false;
    try {
        if ($cfg['type'] === 's3') [$code] = s3_request($cfg, 'DELETE', st_key($c, $rel));
        else [$code] = dav_request($cfg, 'DELETE', st_key($c, $rel));
        return $code > 0 && $code < 300;
    } catch (Throwable $e) {
        return false;
    }
}

/** Move (copy+delete) one remote object — remote stores have no atomic move. */
function st_move(array $c, string $from, string $to): bool
{
    if (!st_copy_remote($c, $from, $to)) return false;
    return st_delete($c, $from);
}

function st_copy_remote(array $c, string $from, string $to): bool
{
    $cfg = st_cfg($c);
    if (!$cfg) return false;
    try {
        if ($cfg['type'] === 's3') {
            [$code] = s3_request($cfg, 'PUT', st_key($c, $to), '', 'application/octet-stream',
                ['x-amz-copy-source' => '/' . $cfg['bucket'] . '/' . st_key($c, $from)]);
            return $code > 0 && $code < 300;
        }
        [$code] = dav_request($cfg, 'COPY', st_key($c, $from), '', st_key($c, $to));
        return $code > 0 && $code < 300;
    } catch (Throwable $e) {
        return false;
    }
}

/** Every remote object key under a prefix (both drivers), flat list. */
function st_list_keys(array $c, string $prefix): array
{
    $cfg = st_cfg($c);
    if (!$cfg) return [];
    $out = [];
    try {
        if ($cfg['type'] === 's3') {
            $token = null;
            for ($page = 0; $page < 40; $page++) {
                $qs = 'list-type=2&max-keys=1000&prefix=' . rawurlencode($prefix);
                if ($token !== null) $qs .= '&continuation-token=' . rawurlencode($token);
                [$code, $body] = s3_request($cfg, 'GET', '', '', 'application/xml', [], $qs);
                if (!($code > 0 && $code < 300) || $body === '') break;
                if (!preg_match_all('/<Key>(.*?)<\/Key>/s', $body, $m)) break;
                $out = array_merge($out, $m[1]);
                if (preg_match('/<NextContinuationToken>(.*?)<\/NextContinuationToken>/s', $body, $t)) $token = html_entity_decode($t[1]);
                else break;
            }
        } else {
            $walk = function (string $path) use (&$walk, $cfg, &$out): void {
                [$code, $body] = dav_request($cfg, 'PROPFIND', rtrim($path, '/') . '/', '', null,
                    ['Depth: 1']);
                if (!($code > 0 && $code < 300) || $body === '') return;
                $base = preg_replace('#^https?://[^/]+#', '', rtrim($cfg['base'], '/') . '/');
                if (preg_match_all('/<(?:[A-Za-z0-9-]+:)?href>([^<]+)<\/(?:[A-Za-z0-9-]+:)?href>/i', $body, $m)) {
                    foreach ($m[1] as $href) {
                        $child = rawurldecode(html_entity_decode($href));
                        $rel = $child;
                        if (str_starts_with($rel, $base)) $rel = substr($rel, strlen($base));
                        $rel = ltrim(rtrim($rel, '/'), '/');
                        if ($rel === '' || $rel === rtrim($path, '/')) continue;   // the collection itself
                        if (str_ends_with($child, '/')) {
                            if (count(explode('/', $rel)) < 8) $walk($rel);
                        } else {
                            $out[] = $rel;
                        }
                    }
                }
            };
            $walk($prefix);
        }
    } catch (Throwable $e) {}
    return $out;
}

/** Move every remote object under one prefix to another (folder renames). */
function st_move_prefix(array $c, string $from, string $to): int
{
    if (!st_cfg($c)) return 0;
    $n = 0;
    foreach (st_list_keys($c, rtrim($from, '/') . '/') as $key) {
        $rel = $key;
        if (str_starts_with($rel, rtrim($from, '/') . '/')) $rel = substr($rel, strlen(rtrim($from, '/') . '/'));
        $rel = ltrim($rel, '/');
        if ($rel === '') continue;
        if (st_move($c, rtrim($from, '/') . '/' . $rel, rtrim($to, '/') . '/' . $rel)) $n++;
    }
    return $n;
}

/** Stream a remote original to the HTTP output (?action=asset). */
function asset_stream(array $c): never
{
    $file = basename((string) ($_GET['file'] ?? ''));
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    if (!st_cfg($c)) fail('No remote storage configured');
    $rel = ($dir ? $dir . '/' : '') . $file;
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    header('X-Content-Type-Options: nosniff');
    header('Content-Type: ' . (fm_mime_ext($ext) ?: 'application/octet-stream'));
    try {
        if (st_cfg($c)['type'] === 's3') s3_passthru(st_cfg($c), st_key($c, $rel));
        else dav_passthru(st_cfg($c), st_key($c, $rel));
    } catch (Throwable $e) {
        fail('Remote fetch failed', 502);
    }
    exit;
}

/** Pull remote originals that are missing locally (migration / a new
 *  server). Sidecars, thumbs and the trash are never pulled. */
function st_sync_in(array $c): array
{
    require_perm($c, 'upload');
    $cfg = st_cfg($c);
    if (!$cfg) fail('No remote storage configured');
    $prefix = trim((string) ($cfg['prefix'] ?? ''), '/');
    $keys = st_list_keys($c, $prefix !== '' ? $prefix . '/' : '');
    $n = 0;
    foreach ($keys as $key) {
        $rel = $key;
        if ($prefix !== '' && str_starts_with($rel, $prefix . '/')) $rel = substr($rel, strlen($prefix) + 1);
        $rel = ltrim($rel, '/');
        if ($rel === '' || str_contains($rel, '..')) continue;
        if (str_contains('/' . $rel, '/thumbs/') || is_ann_svg(basename($rel)) || is_fm_meta(basename($rel))) continue;
        $ext = strtolower(pathinfo($rel, PATHINFO_EXTENSION));
        if (!in_array($ext, allowed_ext(), true)) continue;
        if (!is_file(upload_dir($c) . '/' . $rel)) {
            st_ensure_local($c, $rel);
            if (is_file(upload_dir($c) . '/' . $rel)) $n++;
        }
    }
    log_action($c, 'sync', '', '', ['n' => $n]);
    return ['ok' => true, 'remote' => count($keys), 'pulled' => $n];
}

/** Coarse MIME by extension (remote streams cannot use finfo on a path). */
function fm_mime_ext(string $ext): ?string
{
    $map = [
        'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif',
        'webp' => 'image/webp', 'avif' => 'image/avif', 'svg' => 'image/svg+xml',
        'mp4' => 'video/mp4', 'webm' => 'video/webm', 'mov' => 'video/quicktime',
        'mp3' => 'audio/mpeg', 'wav' => 'audio/wav', 'ogg' => 'audio/ogg', 'flac' => 'audio/flac', 'm4a' => 'audio/mp4',
        'pdf' => 'application/pdf', 'txt' => 'text/plain', 'md' => 'text/plain', 'csv' => 'text/csv',
        'json' => 'application/json', 'zip' => 'application/zip', 'html' => 'text/html',
    ];
    return $map[strtolower($ext)] ?? null;
}

/** Minimal S3 client (SigV4, UNSIGNED-PAYLOAD) on one bucket. Returns
 *  [status, body]; $query appends a query string for list operations. */
function s3_request(array $cfg, string $method, string $key, string $body = '',
                    string $contentType = 'application/octet-stream', array $extraHeaders = [],
                    string $query = ''): array
{
    $region = (string) (($cfg['region'] ?? '') ?: 'us-east-1');
    $bucket = (string) $cfg['bucket'];
    $endpoint = trim((string) ($cfg['endpoint'] ?? ''));
    $path = implode('/', array_map('rawurlencode', explode('/', ltrim($key, '/'))));
    if ($endpoint !== '') {   // path-style (MinIO, custom S3 endpoints)
        $host = preg_replace('#^https?://#', '', rtrim($endpoint, '/'));
        $url = 'https://' . $host . '/' . $bucket . '/' . $path;
    } else {                  // virtual-hosted style (AWS)
        $host = $bucket . '.s3.' . $region . '.amazonaws.com';
        $url = 'https://' . $host . '/' . $path;
    }
    if ($query !== '') {
        $url .= (str_contains($url, '?') ? '&' : '?') . $query;
    }
    // canonical query string: the caller's pairs are already percent-encoded
    // once — sorting them as-is keeps wire query and signature identical
    $canonQuery = '';
    if ($query !== '') {
        $pairs = explode('&', $query);
        sort($pairs);
        $canonQuery = implode('&', $pairs);
    }
    $amzDate = gmdate('Ymd\\THis\\Z');
    $dateStamp = gmdate('Ymd');
    $headers = $extraHeaders + [
        'host' => $host,
        'x-amz-content-sha256' => 'UNSIGNED-PAYLOAD',
        'x-amz-date' => $amzDate,
    ];
    if (in_array($method, ['PUT', 'POST'], true)) $headers['content-type'] = $contentType;
    ksort($headers);
    $canonHeaders = '';
    foreach ($headers as $k => $v) $canonHeaders .= strtolower($k) . ':' . trim((string) $v) . "\n";
    $signedHeaders = implode(';', array_map('strtolower', array_keys($headers)));
    $canonical = $method . "\n" . '/' . $path . "\n" . $canonQuery . "\n" . $canonHeaders . "\n" . $signedHeaders . "\nUNSIGNED-PAYLOAD";
    $scope = $dateStamp . '/' . $region . '/s3/aws4_request';
    $stringToSign = "AWS4-HMAC-SHA256\n" . $amzDate . "\n" . $scope . "\n" . hash('sha256', $canonical);
    $kDate = hash_hmac('sha256', $dateStamp, 'AWS4' . $cfg['secret'], true);
    $kRegion = hash_hmac('sha256', $region, $kDate, true);
    $kService = hash_hmac('sha256', 's3', $kRegion, true);
    $kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
    $sig = hash_hmac('sha256', $stringToSign, $kSigning);
    $auth = 'AWS4-HMAC-SHA256 Credential=' . $cfg['key'] . '/' . $scope
        . ', SignedHeaders=' . $signedHeaders . ', Signature=' . $sig;
    $hdrs = [];
    foreach ($headers as $k => $v) {
        if (in_array($k, ['host'], true)) continue;
        $hdrs[] = strtolower($k) . ': ' . $v;
    }
    $hdrs[] = 'Authorization: ' . $auth;
    $hdrs[] = 'Expect:';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 90,
        CURLOPT_HTTPHEADER => $hdrs,
        CURLOPT_USERAGENT => 'AuroraFM',
    ]);
    if (in_array($method, ['PUT', 'POST'], true)) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $resp = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$code, (string) $resp];
}

/** Stream an S3 object straight to the output. */
function s3_passthru(array $cfg, string $key): void
{
    $region = (string) (($cfg['region'] ?? '') ?: 'us-east-1');
    $bucket = (string) $cfg['bucket'];
    $endpoint = trim((string) ($cfg['endpoint'] ?? ''));
    $path = implode('/', array_map('rawurlencode', explode('/', ltrim($key, '/'))));
    if ($endpoint !== '') {
        $host = preg_replace('#^https?://#', '', rtrim($endpoint, '/'));
        $url = 'https://' . $host . '/' . $bucket . '/' . $path;
    } else {
        $host = $bucket . '.s3.' . $region . '.amazonaws.com';
        $url = 'https://' . $host . '/' . $path;
    }
    $amzDate = gmdate('Ymd\\THis\\Z');
    $dateStamp = gmdate('Ymd');
    $headers = ['host' => $host, 'x-amz-content-sha256' => 'UNSIGNED-PAYLOAD', 'x-amz-date' => $amzDate];
    ksort($headers);
    $canonHeaders = '';
    foreach ($headers as $k => $v) $canonHeaders .= $k . ':' . $v . "\n";
    $signed = implode(';', array_keys($headers));
    $canonical = "GET\n/" . $path . "\n" . $canonHeaders . "\n" . $signed . "\nUNSIGNED-PAYLOAD";
    $scope = $dateStamp . '/' . $region . '/s3/aws4_request';
    $sts = "AWS4-HMAC-SHA256\n" . $amzDate . "\n" . $scope . "\n" . hash('sha256', $canonical);
    $kDate = hash_hmac('sha256', $dateStamp, 'AWS4' . $cfg['secret'], true);
    $kRegion = hash_hmac('sha256', $region, $kDate, true);
    $kService = hash_hmac('sha256', 's3', $kRegion, true);
    $sig = hash_hmac('sha256', $sts, hash_hmac('sha256', 'aws4_request', $kService, true));
    $hdrs = ['x-amz-content-sha256: UNSIGNED-PAYLOAD', 'x-amz-date: ' . $amzDate,
             'Authorization: AWS4-HMAC-SHA256 Credential=' . $cfg['key'] . '/' . $scope
             . ', SignedHeaders=' . $signed . ', Signature=' . $sig];
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_HTTPHEADER => $hdrs,
        CURLOPT_USERAGENT => 'AuroraFM',
        CURLOPT_TIMEOUT => 300,
        CURLOPT_HEADERFUNCTION => function ($ch, string $line) {
            $m = [];
            if (preg_match('/^Content-Type:\s*(.+)$/i', trim($line), $m)) header('Content-Type: ' . trim($m[1]));
            if (preg_match('/^Content-Length:\s*(\d+)$/i', trim($line), $m)) header('Content-Length: ' . $m[1]);
            return strlen($line);
        },
        CURLOPT_WRITEFUNCTION => function ($ch, string $data) { echo $data; return strlen($data); },
    ]);
    curl_exec($ch);
    curl_close($ch);
}

/** Minimal WebDAV client (PUT/GET/DELETE/MOVE/COPY/PROPFIND/MKCOL). */
function dav_request(array $cfg, string $method, string $path, string $body = '',
                     ?string $dest = null, array $extraHeaders = []): array
{
    $base = rtrim((string) $cfg['base'], '/') . '/';
    $url = $base . implode('/', array_map('rawurlencode', explode('/', ltrim($path, '/'))));
    $hdrs = $extraHeaders;
    if ($dest !== null) {
        $hdrs[] = 'Destination: ' . $base . implode('/', array_map('rawurlencode', explode('/', ltrim($dest, '/'))));
        $hdrs[] = 'Overwrite: T';
    }
    if ($method === 'PUT' || $body !== '') $hdrs[] = 'Expect:';
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 90,
        CURLOPT_HTTPHEADER => $hdrs,
        CURLOPT_USERAGENT => 'AuroraFM',
    ]);
    if (($cfg['user'] ?? '') !== '') curl_setopt($ch, CURLOPT_USERPWD, $cfg['user'] . ':' . ($cfg['pass'] ?? ''));
    if ($body !== '') curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $resp = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return [$code, (string) $resp];
}

/** MKCOL each missing ancestor collection (WebDAV does not auto-create). */
function dav_ensure_dir(array $cfg, string $dirPath): void
{
    $dirPath = trim($dirPath, '/');
    if ($dirPath === '') return;
    $acc = '';
    foreach (explode('/', $dirPath) as $seg) {
        $acc = $acc === '' ? $seg : $acc . '/' . $seg;
        dav_request($cfg, 'MKCOL', $acc);
    }
}

/** Stream a WebDAV object straight to the output. */
function dav_passthru(array $cfg, string $key): void
{
    $base = rtrim((string) $cfg['base'], '/') . '/';
    $url = $base . implode('/', array_map('rawurlencode', explode('/', ltrim($key, '/'))));
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_HTTPHEADER => ['Expect:'],
        CURLOPT_USERAGENT => 'AuroraFM',
        CURLOPT_TIMEOUT => 300,
        CURLOPT_HEADERFUNCTION => function ($ch, string $line) {
            $m = [];
            if (preg_match('/^Content-Type:\s*(.+)$/i', trim($line), $m)) header('Content-Type: ' . trim($m[1]));
            return strlen($line);
        },
        CURLOPT_WRITEFUNCTION => function ($ch, string $data) { echo $data; return strlen($data); },
    ]);
    if (($cfg['user'] ?? '') !== '') curl_setopt($ch, CURLOPT_USERPWD, $cfg['user'] . ':' . ($cfg['pass'] ?? ''));
    curl_exec($ch);
    curl_close($ch);
}

function upload(array $c): array
{
    require_perm($c, 'upload');
    /* chunked mode: the client sends one slice per request until the file
       is complete (config 'chunk_size'); the final request returns the asset */
    if (isset($_POST['chunk_index'])) return upload_chunked($c);
    if (empty($_FILES['file'])) {
        $len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        $postMax = ini_bytes((string) ini_get('post_max_size'));
        if ($len > $postMax) {
            fail('File too large for server (post_max_size=' . ini_get('post_max_size') . ')');
        }
        fail('No file received');
    }
    $f = $_FILES['file'];
    if (is_array($f['name'])) fail('Send one file per request');
    if ($f['error'] !== UPLOAD_ERR_OK) {
        $why = [
            UPLOAD_ERR_INI_SIZE   => 'file exceeds server upload_max_filesize (' . ini_get('upload_max_filesize') . ')',
            UPLOAD_ERR_FORM_SIZE  => 'file exceeds MAX_FILE_SIZE',
            UPLOAD_ERR_PARTIAL    => 'file was only partially uploaded',
            UPLOAD_ERR_NO_FILE    => 'no file was uploaded',
            UPLOAD_ERR_NO_TMP_DIR => 'server has no temp directory',
            UPLOAD_ERR_CANT_WRITE => 'server failed to write to disk',
            UPLOAD_ERR_EXTENSION  => 'a PHP extension stopped the upload',
        ][$f['error']] ?? ('upload error code ' . $f['error']);
        fail($why);
    }
    $dir = safe_dir($_POST['dir'] ?? '');
    uprate_gate($c, (int) ($f['size'] ?? 0));   // v3.77 bytes/min/IP
    return finish_upload($c, $f, $dir, ($_POST['replace'] ?? '') === '1');
}

/** Validate + store an uploaded file (shared by single and chunked uploads).
 *  $f needs name / tmp_name / size / error. */
function finish_upload(array $c, array $f, string $dir, bool $replace): array
{
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, allowed_ext(), true)) fail('File type not allowed');
    validate_upload_content($ext, $f['tmp_name']);

    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($base) && !@mkdir($base, 0775, true)) fail('Could not create folder');
    if (($f['size'] ?? 0) > $c['max_mb'] * 1048576) fail('File too large (max ' . $c['max_mb'] . ' MB)');
    folder_quota_check($c, $dir, (int) ($f['size'] ?? 0));   // v3.77 per-folder budgets

    $name = preg_replace('/[^A-Za-z0-9._-]/', '_', pathinfo($f['name'], PATHINFO_FILENAME)) ?: 'file';
    if (preg_match('/^[._-]+$/', $name)) $name = 'file';   // dots-only names are useless
    $final = $name . '.' . $ext;
    $quota = (int) ($c['quota'] ?? 0);
    if ($quota > 0) {
        $use = usage_info($c);
        if (($use['bytes'] ?? 0) + (int) ($f['size'] ?? 0) > $quota) {
            fail('Upload quota of ' . fm_bytes($quota) . ' exceeded — delete some files first.');
        }
    }

    $replace = $replace || ($_POST['replace'] ?? '') === '1';
    if (!$replace || !is_file($base . '/' . $final)) {
        $i = 1;
        while (file_exists($base . '/' . $final)) {
            $final = $name . '-' . (++$i) . '.' . $ext;
        }
    }
    if ($replace && is_file($base . '/' . $final)) {
        rotate_versions($c, $base . '/' . $final);   // keep the previous bytes as a version
    }
    $moved = @is_uploaded_file($f['tmp_name'])
        ? @move_uploaded_file($f['tmp_name'], $base . '/' . $final)
        : @rename($f['tmp_name'], $base . '/' . $final);   // chunked files arrive pre-assembled
    if (!$moved) {
        $e = error_get_last();
        $why = 'Could not save file to ' . $base . '/' . $final;
        if ($e && !empty($e['message'])) $why .= ' — ' . $e['message'];
        $basedir = ini_get('open_basedir');
        if ($basedir) $why .= ' (open_basedir=' . $basedir . ')';
        fail($why);
    }
    @chmod($base . '/' . $final, 0664);
    $exifDesc = exif_description($base . '/' . $final, $ext);   // read before any in-place conversion strips EXIF
    auto_rotate($c, $base . '/' . $final, $ext);   // EXIF orientation (jpg)

    /* config 'exif_strip' — v3.67 has two levels:
       true  = re-encode JPEG uploads through GD; the encoder drops ALL EXIF
               metadata (camera, GPS, timestamps).
       'gps' = surgical: rewrite the JPEG's EXIF APP1 segment removing only
               the GPS IFD — camera model, lens, timestamps survive, the
               shoot location does not. The $exifDesc above was captured
               before either mode runs, so the description sidecar stays
               complete. */
    $stripMode = ($c['exif_strip'] ?? false) === 'gps' ? 'gps'
               : (!empty($c['exif_strip']) ? 'all' : '');
    if ($stripMode === 'gps' && in_array($ext, ['jpg', 'jpeg'], true)) {
        strip_gps_exif($base . '/' . $final);
    } elseif ($stripMode === 'all' && in_array($ext, ['jpg', 'jpeg'], true)
        && function_exists('imagecreatefromjpeg') && function_exists('imagejpeg')) {
        $strip = @imagecreatefromjpeg($base . '/' . $final);
        if ($strip) {
            @imagejpeg($strip, $base . '/' . $final, 92);
            imagedestroy($strip);
        }
    }

    /* optional in-place conversion of jpg/png/webp uploads to WebP or AVIF
       (config 'convert') — runs before resize/thumb so everything downstream
       sees the new file; silently skipped when GD lacks the encoder */
    $convert = strtolower((string) ($c['convert'] ?? ''));
    $fn = $convert === 'avif' ? 'imageavif' : ($convert === 'webp' ? 'imagewebp' : '');
    if ($fn && function_exists($fn)
        && in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) && $ext !== $convert) {
        $srcImg = @imagecreatefromstring((string) file_get_contents($base . '/' . $final));
        if ($srcImg) {
            imagealphablending($srcImg, false);
            imagesavealpha($srcImg, true);
            $newFinal = $name . '.' . $convert;
            if (!$replace || !is_file($base . '/' . $newFinal)) {
                $i2 = 1;
                while (file_exists($base . '/' . $newFinal)) {
                    $newFinal = $name . '-' . (++$i2) . '.' . $convert;
                }
            }
            $ok = $convert === 'avif'
                ? @imageavif($srcImg, $base . '/' . $newFinal, 60)
                : @imagewebp($srcImg, $base . '/' . $newFinal, 85);
            if ($ok) {
                @unlink($base . '/' . $final);
                $final = $newFinal;
                $ext = $convert;
                @chmod($base . '/' . $final, 0664);
            }
            imagedestroy($srcImg);
        }
    }

    $rel = ($dir ? $dir . '/' : '') . $final;
    maybe_resize($c, $base . '/' . $final, $ext);   // optional config: downscale huge photos
    apply_watermark($c, $base . '/' . $final, $ext);   // optional config: burn a watermark into uploads
    make_thumb($c, $base . '/' . $final, $rel);
    /* v3.68: store the client's perceptual hash in the sidecar so the
       duplicates finder can group visually similar images too; v3.69
       stores the dominant-colour names for the colour search */
    $dh = fm_dhash_field();
    $cc = fm_color_field();
    $extra = [];
    if ($dh !== null) $extra['dh'] = $dh;
    if ($cc !== null) $extra['cc'] = $cc;
    if ($extra) fm_meta_merge($base . '/' . $final, $extra);
    st_put($c, $rel, $base . '/' . $final);
    log_action($c, 'upload', $final, $dir);
    $rel = rules_apply($c, $rel);   // v3.82: auto-organization rules may move/tag the file

    $asset = local_asset($c, $rel);
    if ($exifDesc) $asset['title'] = $asset['alt'] = $exifDesc;   // CMS alt/title from the photo's own caption
    $asset['uploaded'] = true;
    webhook_fire($c, ['event' => 'upload', 'file' => $rel,
        'bytes' => (int) filesize($base . '/' . $final), 'mime' => (string) ($asset['mime'] ?? '')]);
    return ['ok' => true, 'result' => $asset];
}

/** EXIF ImageDescription of an uploaded JPEG (null when absent/unreadable). */
function exif_description(string $abs, string $ext): ?string
{
    if (!in_array($ext, ['jpg', 'jpeg'], true) || !function_exists('exif_read_data')) return null;
    $e = @exif_read_data($abs);
    $d = is_array($e) && isset($e['ImageDescription']) && is_string($e['ImageDescription'])
        ? $e['ImageDescription'] : null;
    if ($d === null) return null;
    $d = trim(preg_replace('/[\x00-\x1f\s]+/u', ' ', $d) ?? '');
    if ($d === '') return null;
    if (strlen($d) > 200) $d = function_exists('mb_substr') ? mb_substr($d, 0, 200) : substr($d, 0, 200);
    return $d;
}

/** v3.67 ('exif_strip' => 'gps'): remove ONLY the GPS IFD from a JPEG's
 *  EXIF APP1 segment. The rewrite keeps every offset intact — the entry
 *  is dropped from IFD0 and the freed 12 bytes become zero padding in
 *  front of the unchanged value heap, so Exif/Interop/MakerNote offsets
 *  stay valid and camera/lens/timestamp metadata survives byte-for-byte.
 *  The GPS IFD's own data block is zeroed, so no location values remain
 *  in the file. Silent no-op when the layout is anything unexpected —
 *  an unreadable photo must never fail an upload. */
function strip_gps_exif(string $abs): void
{
    $bin = @file_get_contents($abs);
    if ($bin === false || strlen($bin) < 4 || $bin[0] !== "\xFF" || $bin[1] !== "\xD8") return;
    $p = 2;
    $app1 = null; $app1Len = 0;
    while ($p + 4 <= strlen($bin)) {
        if ($bin[$p] !== "\xFF") return;
        $marker = $bin[$p + 1];
        if ($marker === "\xD8" || ($marker >= "\xD0" && $marker <= "\xD7")) { $p += 2; continue; }
        if ($marker === "\xDA") return;   // start of scan: EXIF is before this
        $segLen = (ord($bin[$p + 2]) << 8) | ord($bin[$p + 3]);
        if ($segLen < 2) return;
        if ($marker === "\xE1" && substr($bin, $p + 4, 6) === "Exif\x00\x00") {
            $app1 = $p; $app1Len = $segLen;
            break;
        }
        $p += 2 + $segLen;
    }
    if ($app1 === null) return;   // no EXIF at all: nothing to strip

    $tiff = substr($bin, $app1 + 10, $app1Len - 8);   // skip marker+len+"Exif\0\0"
    if (strlen($tiff) < 8) return;
    $bo = substr($tiff, 0, 2);
    $le = $bo === "II"; $be = $bo === "MM";
    if (!$le && !$be) return;
    $u16 = function (int $o) use ($tiff, $le): int {
        $b = substr($tiff, $o, 2);
        return strlen($b) < 2 ? 0 : ($le ? (ord($b[1]) << 8) | ord($b[0]) : (ord($b[0]) << 8) | ord($b[1]));
    };
    $u32 = function (int $o) use ($tiff, $le): int {
        $b = substr($tiff, $o, 4);
        if (strlen($b) < 4) return 0;
        $v = $le ? (ord($b[3]) << 24) | (ord($b[2]) << 16) | (ord($b[1]) << 8) | ord($b[0])
                 : (ord($b[0]) << 24) | (ord($b[1]) << 16) | (ord($b[2]) << 8) | ord($b[3]);
        return $v & 0xFFFFFFFF;
    };
    if ($u16(2) !== 42) return;
    $ifd0 = $u32(4);
    if ($ifd0 < 8 || $ifd0 + 2 > strlen($tiff)) return;
    $n = $u16($ifd0);
    if ($n < 1 || $ifd0 + 2 + $n * 12 + 4 > strlen($tiff)) return;

    $gpsIdx = -1; $gpsOff = 0;
    for ($i = 0; $i < $n; $i++) {
        $e = $ifd0 + 2 + $i * 12;
        if ($u16($e) === 0x8825) {
            $gpsIdx = $i;
            $gpsOff = $u32($e + 8);   // LONG count 1: the value field IS the offset
            break;
        }
    }
    if ($gpsIdx < 0) return;   // no GPS pointer: file is already clean

    /* zero the GPS IFD data block (entry table + next-IFD field) */
    if ($gpsOff > 0 && $gpsOff + 2 <= strlen($tiff)) {
        $g = $u16($gpsOff);
        $gLen = min(2 + $g * 12 + 4, strlen($tiff) - $gpsOff);
        if ($gLen > 0) {
            $bin = substr($bin, 0, $app1 + 10 + $gpsOff)
                 . str_repeat("\x00", $gLen)
                 . substr($bin, $app1 + 10 + $gpsOff + $gLen);
        }
    }

    /* rebuild the APP1: IFD0 without entry $gpsIdx, then zero padding
       where the heap used to start — all real offsets stay untouched */
    $entries = '';
    for ($i = 0; $i < $n; $i++) {
        if ($i === $gpsIdx) continue;
        $entries .= substr($tiff, $ifd0 + 2 + $i * 12, 12);
    }
    $newIfd0 = substr($tiff, 0, $ifd0)                       // endian + 42 + IFD0 offset
        . pack($le ? 'v' : 'n', $n - 1)                      // new entry count
        . $entries
        . substr($tiff, $ifd0 + 2 + $n * 12, 4)              // next-IFD offset
        . str_repeat("\x00", 12);                            // heap padding (was the entry)
    $newTiff = $newIfd0 . substr($tiff, $ifd0 + 2 + $n * 12 + 4);
    $newBin = substr($bin, 0, $app1 + 10) . $newTiff . substr($bin, $app1 + 10 + strlen($tiff));
    @file_put_contents($abs, $newBin, LOCK_EX);
    @chmod($abs, 0664);
}

/** Date-taken for a stored image (unix ts or null). Preference order:
 *  the <base>.fm.json sidecar cache (written here once), then EXIF
 *  DateTimeOriginal. Cached so folder lists stay cheap after first look. */
function taken_ts(array $c, string $relPath): ?int
{
    $abs = upload_dir($c) . '/' . $relPath;
    if (!is_file($abs)) return null;
    $metaAbs = dirname($abs) . '/' . pathinfo($abs, PATHINFO_FILENAME) . '.fm.json';
    $meta = is_file($metaAbs) ? (array) json_decode((string) @file_get_contents($metaAbs), true) : [];
    if (isset($meta['taken']) && (int) $meta['taken'] > 0) return (int) $meta['taken'];
    $ext = strtolower(pathinfo($abs, PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg'], true) || !function_exists('exif_read_data')) return null;
    $ex = @exif_read_data($abs);
    $ts = null;
    if (is_array($ex) && !empty($ex['DateTimeOriginal']) && is_string($ex['DateTimeOriginal'])) {
        $t = str_replace(':', '-', substr($ex['DateTimeOriginal'], 0, 10)) . substr($ex['DateTimeOriginal'], 10);
        $ts = strtotime($t) ?: null;
    }
    if ($ts !== null) {   // cache it (sidecar already exists for videos)
        $meta['taken'] = $ts;
        @file_put_contents($metaAbs, json_encode($meta), LOCK_EX);
        @chmod($metaAbs, 0664);
    }
    return $ts;
}

/** The <base>.fm.json sidecar of a stored file (taken/dur cache and the
 *  title/alt overrides written by ?action=meta). */
function fm_meta_abs(string $absFile): string
{
    return dirname($absFile) . '/' . pathinfo($absFile, PATHINFO_FILENAME) . '.fm.json';
}

/** Merge extra keys into a file's <base>.fm.json sidecar without losing
 *  the ones already there (duration cache, title/alt overrides, …).
 *  v3.68: stores the client's dHash for the near-duplicate finder. */
function fm_meta_merge(string $absFile, array $kv): void
{
    $m = fm_meta_abs($absFile);
    $meta = [];
    if (is_file($m)) {
        $meta = json_decode((string) @file_get_contents($m), true);
        if (!is_array($meta)) $meta = [];
    }
    foreach ($kv as $k => $v) {
        if ($v === null) unset($meta[$k]); else $meta[$k] = $v;
    }
    if ($meta) {
        @file_put_contents($m, json_encode($meta), LOCK_EX);
        @chmod($m, 0664);
    } elseif (is_file($m)) {
        @unlink($m);
    }
}

/** Valid 16-hex-char dHash (or null). */
function fm_dhash_field(): ?string
{
    $dh = trim((string) ($_POST['dh'] ?? ''));
    return preg_match('/^[0-9a-f]{16}$/', $dh) ? $dh : null;
}

/** The fixed colour-search palette (v3.69) — what the client's hue
 *  classifier may report for an upload and what ?action=search&colors=
 *  accepts. 'bw' covers greyscale / near-greyscale images. */
function color_palette(): array
{
    return ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'bw'];
}

/** Valid comma-separated colour list from the upload form (max 4), or
 *  null when the field is absent/not usable. */
function fm_color_field(): ?array
{
    $raw = trim((string) ($_POST['cc'] ?? ''));
    if ($raw === '') return null;
    $out = [];
    foreach (explode(',', $raw) as $c) {
        $c = strtolower(preg_replace('/[^a-z]/', '', $c));
        if ($c !== '' && in_array($c, color_palette(), true) && !in_array($c, $out, true)) $out[] = $c;
    }
    return $out ? array_slice($out, 0, 4) : null;
}

/** Title/alt/tags stored in the sidecar (at most those keys). */
function fm_meta_overrides(string $absFile): array
{
    $m = fm_meta_abs($absFile);
    if (!is_file($m)) return [];
    $meta = json_decode((string) @file_get_contents($m), true);
    $out = [];
    foreach (['title', 'alt'] as $k) {
        if (is_array($meta) && isset($meta[$k]) && is_string($meta[$k]) && $meta[$k] !== '') {
            $out[$k] = $meta[$k];
        }
    }
    if (is_array($meta) && isset($meta['tags']) && is_array($meta['tags'])) {
        $tags = [];
        foreach ($meta['tags'] as $tg) {
            if (is_string($tg) && trim($tg) !== '') $tags[] = trim($tg);
        }
        if ($tags) $out['tags'] = $tags;
    }
    /* v3.77: scheduled publishing — hidden from shares/search until then */
    if (is_array($meta) && (int) ($meta['pub'] ?? 0) > 0) {
        $out['pub'] = (int) $meta['pub'];
    }
    /* v3.69: dominant colours recorded at upload (colour search) */
    if (is_array($meta) && isset($meta['cc']) && is_array($meta['cc'])) {
        $cc = [];
        foreach ($meta['cc'] as $cc1) {
            if (is_string($cc1) && in_array($cc1, color_palette(), true)) $cc[] = $cc1;
        }
        if ($cc) $out['cc'] = array_slice($cc, 0, 4);
    }
    return $out;
}

/** Write title/alt overrides into the sidecar (?action=meta). Empty strings
 *  remove the override — the EXIF caption or filename base wins again. */
function meta_file(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $dir);
    $out = [];
    foreach (['title', 'alt'] as $k) {
        if (array_key_exists($k, $b)) {
            $v = trim((string) $b[$k]);
            if (function_exists('mb_substr') ? mb_strlen($v) > 300 : strlen($v) > 900) {
                fail('Text too long (max 300 chars)');
            }
            $out[$k] = $v;
        }
    }
    if (array_key_exists('tags', $b)) {
        $tags = [];
        foreach (is_array($b['tags']) ? $b['tags'] : [] as $tg) {
            $tg = trim(str_replace([',', "\r", "\n"], ' ', (string) $tg));
            if (function_exists('mb_substr') ? mb_strlen($tg) > 24 : strlen($tg) > 72) $tg = mb_substr($tg, 0, 24);
            if ($tg !== '') $tags[] = $tg;
        }
        $out['tags'] = array_slice(array_values(array_unique($tags)), 0, 12);   // [] clears
    }
    if (!$out) fail('Nothing to save');
    $metaAbs = fm_meta_abs($path);
    $meta = is_file($metaAbs) ? (array) json_decode((string) @file_get_contents($metaAbs), true) : [];
    foreach ($out as $k => $v) {
        if (is_array($v)) {
            if ($v) $meta[$k] = $v; else unset($meta[$k]);
        } elseif ($v === '') unset($meta[$k]); else $meta[$k] = $v;
    }
    if (!$meta) { if (is_file($metaAbs)) @unlink($metaAbs); }
    else {
        if (!@file_put_contents($metaAbs, json_encode($meta), LOCK_EX)) fail('Could not save the text');
        @chmod($metaAbs, 0664);
    }
    $rel = ($dir ? $dir . '/' : '') . basename($path);
    log_action($c, 'meta', basename($path), $dir);
    return ['ok' => true, 'result' => local_asset($c, $rel)];
}

/** Embed the sidecar title/tags/alt of a JPEG into its own IPTC IIM
 *  records — 2#005 ObjectName (title), 2#025 Keywords (tags),
 *  2#120 Caption-Abstract (alt) — so exports stay self-describing in
 *  other apps. Uses PHP's iptcembed(); the previous bytes become a
 *  version copy when 'versions' is on. POST {file, dir?}. */
function iptc_write(array $c): array
{
    require_perm($c, 'edit');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $dir);
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if ($ext !== 'jpg' && $ext !== 'jpeg') fail('IPTC embedding works on JPEG files only');
    if (!function_exists('iptcembed')) fail('IPTC embedding is not available on this server (iptcembed missing)');

    $ov = fm_meta_overrides($path);
    $name = pathinfo($path, PATHINFO_FILENAME);
    $title = (string) ($ov['title'] ?? $name);
    $alt = (string) ($ov['alt'] ?? '');
    $tags = is_array($ov['tags'] ?? null) ? $ov['tags'] : [];

    $sub = function (string $v, int $max): string {
        return function_exists('mb_substr') ? mb_substr($v, 0, $max) : substr($v, 0, $max);
    };
    $records = '';
    $rec = function (int $tag, string $v) use (&$records): void {
        if ($v === '') return;
        $records .= "\x1c\x02" . chr($tag) . pack('n', strlen($v)) . $v;
    };
    $rec(0x05, $sub($title, 64));                    // ObjectName
    foreach (array_slice($tags, 0, 64) as $tg) {
        $rec(0x19, $sub((string) $tg, 64));          // Keywords
    }
    $rec(0x78, $sub($alt, 2000));                    // Caption-Abstract
    if ($records === '') fail('No title, tags or alt text to embed');

    $out = @iptcembed($records, $path, 0);
    if (!is_string($out) || $out === '') fail('IPTC embedding failed');
    rotate_versions($c, $path);                      // old bytes kept when 'versions' > 0
    if (!@file_put_contents($path, $out, LOCK_EX)) fail('Could not write the JPEG');
    @chmod($path, 0664);

    log_action($c, 'iptcwrite', basename($path), $dir);
    return ['ok' => true, 'result' => local_asset($c, ($dir ? $dir . '/' : '') . basename($path))];
}

/* ---------- version history (config 'versions') ----------
   Overwrites (upload replace, replace, edit → original) keep the previous
   bytes as <base>.fm-v1.<ext>, shifting the older copies up to vN. The
   copies are excluded from folder listings; ?action=versions lists them,
   verrestore swaps one back in, download accepts &ver=N. */

function is_version_file(string $name): bool
{
    return preg_match('/\.fm-v\d+\.[^.]+$/', $name) === 1;
}

function version_base(string $name): string
{
    return preg_replace('/\.fm-v\d+\.[^.]+$/', '', $name);
}

/** Effective version cap for one file: a sidecar override (vkeep, set
 *  from the version dialog's retention editor) wins over the config;
 *  -1 means "keep all" (a practical 50-copy ceiling), >0 forces history
 *  on for that file even when the global 'versions' is off. */
function version_keep(array $c, string $abs): int
{
    $m = json_decode((string) @file_get_contents(fm_meta_abs($abs)), true);
    $vk = is_array($m) && isset($m['vkeep']) ? (int) $m['vkeep'] : 0;
    if ($vk === -1) return 50;
    if ($vk > 0) return min(50, $vk);
    return max(0, (int) ($c['versions'] ?? 0));
}

/** Shift any existing copies up (dropping the oldest beyond the cap) and
 *  move the current file into the v1 slot. Passes: how many versions kept. */
function rotate_versions(array $c, string $abs): void
{
    $keep = is_file($abs) ? version_keep($c, $abs) : 0;
    if ($keep < 1) return;
    $dir = dirname($abs);
    $name = pathinfo($abs, PATHINFO_FILENAME);
    $ext = pathinfo($abs, PATHINFO_EXTENSION);
    $base = version_base($name);
    /* if the file being overwritten is itself a restore target it is
       already <base>, never a version copy */
    for ($i = $keep; $i >= 2; $i--) {
        $from = $dir . '/' . $base . '.fm-v' . ($i - 1) . '.' . $ext;
        if (is_file($from)) {
            $to = $dir . '/' . $base . '.fm-v' . $i . '.' . $ext;
            if (is_file($to)) @unlink($to);
            @rename($from, $to);
        }
    }
    $v1 = $dir . '/' . $base . '.fm-v1.' . $ext;
    if (is_file($v1)) @unlink($v1);
    @rename($abs, $v1);
}

/** Every version copy of a file, newest first: [{v, mtime, bytes}]. */
function list_versions(array $c, string $dir, string $file): array
{
    $root = upload_dir($c);
    $base = pathinfo($file, PATHINFO_FILENAME);
    $ext = pathinfo($file, PATHINFO_EXTENSION);
    $path = $root . ($dir ? '/' . safe_dir($dir) : '');
    if (!is_dir($path) || !is_file($path . '/' . $file)) return [];
    $out = [];
    foreach (scandir($path) ?: [] as $f) {
        if (preg_match('/^' . preg_quote($base, '/') . '\.fm-v(\d+)\.' . preg_quote($ext, '/') . '$/', $f, $m)) {
            $out[] = ['v' => (int) $m[1], 'mtime' => (int) filemtime($path . '/' . $f), 'bytes' => (int) filesize($path . '/' . $f)];
        }
    }
    usort($out, fn (array $a, array $b): int => $a['v'] <=> $b['v']);
    return $out;
}

/** Restore version v of a file: the current bytes become a version copy
 *  (rotate) and the chosen copy takes the file's place (a swap, so no
 *  history is lost). */
function verrestore_file(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $v = (int) ($b['v'] ?? 0);
    if ($file === '' || $v < 1) fail('Invalid file');
    $root = upload_dir($c);
    $path = $root . ($dir ? '/' . $dir : '');
    $abs = $path . '/' . $file;
    if (!is_file($abs)) fail('File not found');
    $ext = pathinfo($abs, PATHINFO_EXTENSION);
    $base = pathinfo($abs, PATHINFO_FILENAME);
    $vAbs = $path . '/' . $base . '.fm-v' . $v . '.' . $ext;
    if (!is_file($vAbs)) fail('Version not found');
    $tmp = $path . '/' . $base . '.fm-tmp.' . $ext;
    if (!@rename($abs, $tmp) || !@rename($vAbs, $abs) || !@rename($tmp, $vAbs)) fail('Restore failed');
    @chmod($abs, 0664);
    st_put($c, ($dir ? $dir . '/' : '') . $file, $abs);
    log_action($c, 'restore_ver', $file, $dir, ['v' => $v]);
    return ['ok' => true, 'result' => local_asset($c, ($dir ? $dir . '/' : '') . $file)];
}

/** Delete one stored version copy. */
function verdel_file(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $v = (int) ($b['v'] ?? 0);
    $root = upload_dir($c);
    $path = $root . ($dir ? '/' . $dir : '');
    $base = pathinfo($file, PATHINFO_FILENAME);
    $ext = pathinfo($file, PATHINFO_EXTENSION);
    $vAbs = $path . '/' . $base . '.fm-v' . $v . '.' . $ext;
    if ($file === '' || !is_file($vAbs)) fail('Version not found');
    if (!@unlink($vAbs)) fail('Could not delete the version');
    log_action($c, 'del_ver', $file, $dir, ['v' => $v]);
    return ['ok' => true];
}

/** A versions listing for one file — plus the retention policy in effect
 *  (the client's editor binds to it). */
function versions_report(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $file = basename((string) ($_GET['file'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $file;
    $ovk = 0;
    $m = is_file($path) ? json_decode((string) @file_get_contents(fm_meta_abs($path)), true) : null;
    if (is_array($m) && isset($m['vkeep'])) $ovk = (int) $m['vkeep'];
    return ['ok' => true, 'results' => list_versions($c, $dir, $file),
        'keep' => is_file($path) ? version_keep($c, $path) : 0,
        'global' => max(0, (int) ($c['versions'] ?? 0)), 'override' => $ovk];
}

/** v3.73: POST {dir, file, keep} — the retention editor: -1 keeps every
 *  copy, 0 falls back to the config, 1..20 pins the cap. When the new cap
 *  is below the stored count the oldest copies beyond it are pruned. */
function verset_file(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $keep = (int) ($b['keep'] ?? 0);
    if ($keep !== 0 && $keep !== -1 && ($keep < 1 || $keep > 20)) fail('Invalid retention value');
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    $abs = $path . '/' . $file;
    if (!is_file($abs)) fail('File not found');
    $metaAbs = fm_meta_abs($abs);
    $meta = is_file($metaAbs) ? (array) json_decode((string) @file_get_contents($metaAbs), true) : [];
    if ($keep === 0) unset($meta['vkeep']); else $meta['vkeep'] = $keep;
    if (!$meta) { if (is_file($metaAbs)) @unlink($metaAbs); }
    else {
        if (!@file_put_contents($metaAbs, json_encode($meta), LOCK_EX)) fail('Could not save the policy');
        @chmod($metaAbs, 0664);
    }
    /* prune stored copies beyond the new cap (v numbering stays stable) */
    $cap = $keep === 0 ? max(0, (int) ($c['versions'] ?? 0)) : ($keep === -1 ? 50 : $keep);
    if ($cap >= 1) {
        foreach (list_versions($c, $dir, $file) as $i => $v) {
            if ($i + 1 > $cap) {
                $ext = pathinfo($abs, PATHINFO_EXTENSION);
                $vAbs = $path . '/' . pathinfo($file, PATHINFO_FILENAME) . '.fm-v' . $v['v'] . '.' . $ext;
                if (is_file($vAbs)) @unlink($vAbs);
            }
        }
    }
    log_action($c, 'verset', $file, $dir, ['keep' => $keep]);
    return ['ok' => true, 'keep' => $keep, 'kept' => count(list_versions($c, $dir, $file))];
}

/* ---------- chunked uploads (config 'chunk_size') ---------- */

/** One slice per request. Fields: file (the slice), chunk_index, chunk_total,
 *  chunk_id (client-generated id), name (original filename), dir, replace.
 *  Parts land in uploads/.staging; the final request assembles, validates and
 *  stores the file through the same pipeline as a single-request upload. */
function upload_chunked(array $c): array
{
    $idx = (int) ($_POST['chunk_index'] ?? -1);
    $total = (int) ($_POST['chunk_total'] ?? 0);
    $id = preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_POST['chunk_id'] ?? ''));
    if ($idx < 0 || $idx >= $total || $total < 1 || $total > 10000 || $id === '' || strlen($id) > 64) {
        fail('Invalid chunk parameters');
    }
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) fail('No file chunk received');
    uprate_gate($c, (int) ($_FILES['file']['size'] ?? 0));   // v3.77 chunked uploads count their bytes too
    $orig = preg_replace('/[^A-Za-z0-9._-]/', '_', pathinfo((string) ($_POST['name'] ?? ''), PATHINFO_FILENAME)) ?: 'file';
    $ext = strtolower(pathinfo((string) ($_POST['name'] ?? ''), PATHINFO_EXTENSION));
    if (!in_array($ext, allowed_ext(), true)) fail('File type not allowed');

    $stage = upload_dir($c) . '/.staging/' . $id;
    if (!is_dir($stage) && !@mkdir($stage, 0775, true)) fail('Could not create staging folder');
    prune_staging($c);
    if (!@move_uploaded_file($_FILES['file']['tmp_name'], $stage . '/' . $idx . '.part')) {
        fail('Could not store chunk');
    }

    // final chunk: assemble and hand the file to the normal pipeline
    $have = (int) @glob_count($stage);
    if ($have >= $total) {
        $assembled = $stage . '/.assembled';
        $out = @fopen($assembled, 'wb');
        if (!$out) fail('Could not assemble file');
        for ($i = 0; $i < $total; $i++) {
            $part = $stage . '/' . $i . '.part';
            if (!is_file($part)) { fclose($out); fail('Missing chunk ' . $i); }
            $in = @fopen($part, 'rb');
            if (!$in) { fclose($out); fail('Missing chunk ' . $i); }
            stream_copy_to_stream($in, $out);
            fclose($in);
        }
        fclose($out);
        $size = (int) @filesize($assembled);
        $asset = finish_upload($c, [
            'name' => $orig . '.' . $ext,
            'tmp_name' => $assembled,
            'size' => $size,
            'error' => UPLOAD_ERR_OK,
        ], safe_dir($_POST['dir'] ?? ''), ($_POST['replace'] ?? '') === '1');
        rm_rf($stage);
        return $asset;
    }
    return ['ok' => true, 'chunk' => $idx, 'received' => $have, 'total' => $total];
}

function glob_count(string $dir): int
{
    return count(glob($dir . '/*.part') ?: []);
}

/** Uploaded-file magic-byte validation, shared by upload() and replace_file()
 *  so a replacement can't smuggle in different content than its name claims. */
function validate_upload_content(string $ext, string $tmp): void
{
    if ($ext === 'svg') {
        $head = (string) @file_get_contents($tmp, false, null, 0, 4096);
        if (stripos($head, '<svg') === false) fail('Not a valid SVG file');
    } elseif ($ext === 'avif') {
        // ISO BMFF container: 'ftyp' at offset 4, major brand at 8..11.
        // Checked by magic bytes because GD may be built without AVIF support.
        $head = (string) @file_get_contents($tmp, false, null, 0, 16);
        $brand = substr($head, 8, 4);
        if (substr($head, 4, 4) !== 'ftyp'
            || !in_array($brand, ['avif', 'avis', 'mif1', 'msf1'], true)) {
            fail('Not a valid AVIF file');
        }
    } elseif (in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp'], true)) {
        // getimagesize only reads the header; require a full GD decode so
        // truncated/corrupt files are rejected and thumbnails always exist
        if (@getimagesize($tmp) === false || @imagecreatefromstring((string) file_get_contents($tmp)) === false) {
            fail('Not a valid image file');
        }
    } elseif ($ext === 'bmp') {
        if (@getimagesize($tmp) === false) fail('Not a valid image file');
    } elseif (in_array($ext, video_ext(), true)) {
        // MP4/MOV 'ftyp', WebM/MKV EBML magic, Ogg 'OggS'
        $head = (string) @file_get_contents($tmp, false, null, 0, 16);
        $ebml = chr(0x1A) . chr(0x45) . chr(0xDF) . chr(0xA3);
        if (strpos($head, 'ftyp') === false
            && substr($head, 0, 4) !== $ebml
            && substr($head, 0, 4) !== 'OggS') {
            fail('Not a valid video file');
        }
    } elseif (in_array($ext, audio_ext(), true)) {
        // ID3 tag, MP4/M4A 'ftyp', WAV 'RIFF', Ogg 'OggS', FLAC 'fLaC'
        $head = (string) @file_get_contents($tmp, false, null, 0, 16);
        if (strpos($head, 'ID3') !== 0
            && strpos($head, 'ftyp') === false
            && substr($head, 0, 4) !== 'RIFF'
            && substr($head, 0, 4) !== 'OggS'
            && substr($head, 0, 4) !== 'fLaC') {
            fail('Not a valid audio file');
        }
    } elseif (in_array($ext, doc_ext(), true)) {
        // documents & archives: check container magic where one exists
        $head = (string) @file_get_contents($tmp, false, null, 0, 8);
        $zipHead = substr($head, 0, 4) === "PK\x03\x04";   // zip / docx / xlsx / pptx / odf
        $oleHead = substr($head, 0, 4) === "\xD0\xCF\x11\xE0";  // legacy doc / xls / ppt
        if ($ext === 'pdf' && substr($head, 0, 4) !== '%PDF') fail('Not a valid PDF file');
        elseif ($zipHead === false && in_array($ext, ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp'], true)) {
            fail('Not a valid ' . strtoupper($ext) . ' file');
        }
        elseif ($oleHead === false && in_array($ext, ['doc', 'xls', 'ppt'], true)) {
            fail('Not a valid ' . strtoupper($ext) . ' file');
        }
        elseif ($ext === 'rar' && substr($head, 0, 4) !== 'Rar!') fail('Not a valid RAR file');
        elseif ($ext === '7z' && substr($head, 0, 6) !== "7z\xBC\xAF\x27\x1C") fail('Not a valid 7z file');
        elseif (in_array($ext, ['gz', 'tgz'], true) && substr($head, 0, 2) !== "\x1f\x8b") fail('Not a valid gzip file');
        elseif ($ext === 'bz2' && substr($head, 0, 3) !== 'BZh') fail('Not a valid bzip2 file');
        elseif ($ext === 'xz' && substr($head, 0, 6) !== "\xFD7zXZ\x00") fail('Not a valid xz file');
        // txt / csv / md / rtf / tar: no short reliable magic — accepted as-is
    }
}

/** staging cleanup: chunk folders older than a day are leftovers */
function prune_staging(array $c): void
{
    $root = upload_dir($c) . '/.staging';
    if (!is_dir($root)) return;
    foreach (@scandir($root) ?: [] as $d) {
        if ($d[0] === '.') continue;
        $p = $root . '/' . $d;
        if (is_dir($p) && (@filemtime($p) ?: 0) < time() - 86400) rm_rf($p);
    }
}

/* ---------- resumable uploads ---------- */

/** How many chunks of a stalled upload already sit in staging (GET
 *  ?action=chunkstatus&chunk_id=…). The client derives a stable chunk id
 *  from file/dir/size so a retry after a reload continues where it left
 *  off; the final chunk is re-sent to trigger assembly. */
function chunk_status(array $c): array
{
    $id = preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_GET['chunk_id'] ?? ''));
    if ($id === '' || strlen($id) > 64) fail('Invalid chunk id');
    $stage = upload_dir($c) . '/.staging/' . $id;
    return ['ok' => true, 'received' => is_dir($stage) ? glob_count($stage) : 0];
}

/* ---------- duplicate detection (config 'dedupe') ---------- */

/** POST JSON {dir, hash, size} — sha256 of the incoming file. Any stored file
 *  in the target folder with the same content is reported as a duplicate so
 *  the client can offer Overwrite / Keep both / Skip before uploading. */
function dup_check(array $c): array
{
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $hash = strtolower((string) ($b['hash'] ?? ''));
    $size = (int) ($b['size'] ?? -1);
    if (!preg_match('/^[0-9a-f]{64}$/', $hash) || $size < 0) fail('Invalid hash or size');
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) return ['ok' => true, 'dup' => null];
    foreach (@scandir($path) ?: [] as $f) {
        if ($f[0] === '.') continue;
        $full = $path . '/' . $f;
        if (!is_file($full)) continue;
        clearstatcache(true, $full);
        if ((int) @filesize($full) !== $size) continue;   // cheap size pre-filter
        if (hash_file('sha256', $full) === $hash) return ['ok' => true, 'dup' => $f];
    }
    return ['ok' => true, 'dup' => null];
}

/* ---------- replace a file in place (keeps the exact name) ---------- */

/** POST multipart {file, dir, file(name)} — replaces an existing file's
 *  content while keeping its exact name (so CMS references stay valid),
 *  validating that the new content matches the name's extension. No
 *  auto-conversion: the name, and therefore the format, is preserved. */
function replace_file(array $c): array
{
    require_perm($c, 'upload');
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) fail('No file received');
    $f = $_FILES['file'];
    if (is_array($f['name'])) fail('Send one file per request');
    $dir = safe_dir($_POST['dir'] ?? '');
    $target = basename((string) ($_POST['file'] ?? ''));
    if ($target === '' || preg_match('/^[._-]+$/', $target)) fail('Invalid file');
    $rel = ($dir ? $dir . '/' : '') . $target;
    $abs = upload_dir($c) . '/' . $rel;
    if (!is_file($abs)) fail('File not found');
    $ext = strtolower(pathinfo($target, PATHINFO_EXTENSION));
    if (!in_array($ext, allowed_ext(), true)) fail('File type not allowed');
    validate_upload_content($ext, $f['tmp_name']);

    if (($f['size'] ?? 0) > $c['max_mb'] * 1048576) fail('File too large (max ' . $c['max_mb'] . ' MB)');
    if (($quota = (int) ($c['quota'] ?? 0)) > 0) {
        $use = usage_info($c);
        if (($use['bytes'] ?? 0) - (int) @filesize($abs) + (int) ($f['size'] ?? 0) > $quota) {
            fail('Upload quota of ' . fm_bytes($quota) . ' exceeded — delete some files first.');
        }
    }
        if (is_file($abs)) rotate_versions($c, $abs);
    $moved = @is_uploaded_file($f['tmp_name'])
        ? @move_uploaded_file($f['tmp_name'], $abs)
        : @rename($f['tmp_name'], $abs);
    if (!$moved) fail('Could not save file');
    @chmod($abs, 0664);
    store_image_postprocess($c, $abs, $rel, $ext);
    log_action($c, 'replace', $target, $dir);
    $asset = local_asset($c, $rel);
    $asset['replaced'] = true;
    return ['ok' => true, 'result' => $asset];
}

/** Shared tail of in-place image writes (replace / transform / editor):
 *  orientation fix, no format conversion (the name must not change),
 *  optional downscale, and a fresh thumbnail. */
function store_image_postprocess(array $c, string $abs, string $rel, string $ext): void
{
    auto_rotate($c, $abs, $ext);
    maybe_resize($c, $abs, $ext);
    $thumbAbs = upload_dir($c) . '/' . thumb_rel($rel);
    if (is_file($thumbAbs)) @unlink($thumbAbs);   // force regeneration
    make_thumb($c, $abs, $rel);
    st_put($c, $rel, $abs);
}

/* ---------- server-side image transforms (rotate/flip) ---------- */

/** GD-editable image extensions (AVIF needs GD support this server may lack). */
function gd_exts(): array
{
    return ['jpg', 'jpeg', 'png', 'gif', 'webp'];
}

function gd_load(string $abs)
{
    $img = @imagecreatefromstring((string) file_get_contents($abs));
    if (!$img) fail('Not a readable image (GD)');
    imagealphablending($img, false);
    imagesavealpha($img, true);
    return $img;
}

function gd_save($img, string $abs, string $ext): void
{
    $ok = false;
    switch ($ext) {
        case 'jpg': case 'jpeg': $ok = imagejpeg($img, $abs, 88); break;
        case 'png':  $ok = imagepng($img, $abs, 6); break;
        case 'gif':  $ok = imagegif($img, $abs); break;
        case 'webp': $ok = function_exists('imagewebp') ? imagewebp($img, $abs, 85) : false; break;
    }
    if (!$ok) fail('Server cannot re-encode ' . strtoupper($ext) . ' images (GD)');
}

/** POST JSON {file, dir, ops:['rotcw'|'rotccw'|'fliph'|'flipv']} — applies
 *  the transforms to the stored image, keeping the exact name and format. */
function transform_file(array $c): array
{
    require_perm($c, 'edit');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $ops = is_array($b['ops'] ?? null) ? $b['ops'] : [];
    if ($file === '' || !$ops) fail('Invalid parameters');
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (!in_array($ext, gd_exts(), true)) fail('This file type cannot be transformed (GD supports jpg/png/gif/webp)');
    $rel = ($dir ? $dir . '/' : '') . $file;
    $abs = upload_dir($c) . '/' . $rel;
    if (!is_file($abs)) fail('File not found');

    $img = gd_load($abs);
    foreach ($ops as $op) {
        if ($op === 'rotcw') {
            $r = imagerotate($img, -90.0, 0);   // PHP rotates counter-clockwise for positive angles
            if ($r) { imagedestroy($img); $img = $r; imagealphablending($img, false); imagesavealpha($img, true); }
        } elseif ($op === 'rotccw') {
            $r = imagerotate($img, 90.0, 0);
            if ($r) { imagedestroy($img); $img = $r; imagealphablending($img, false); imagesavealpha($img, true); }
        } elseif ($op === 'fliph') {
            imageflip($img, IMG_FLIP_HORIZONTAL);
        } elseif ($op === 'flipv') {
            imageflip($img, IMG_FLIP_VERTICAL);
        } else fail('Unknown transform ' . (string) $op);
    }
    gd_save($img, $abs, $ext);
    imagedestroy($img);
    store_image_postprocess($c, $abs, $rel, $ext);
    return ['ok' => true, 'result' => local_asset($c, $rel)];
}

/* ---------- image editor saves (POST multipart) ---------- */

/** POST multipart {file(blob, always png or jpeg), dir, file(name)} — the
 *  client-side editor's result replaces the stored image in place. The blob
 *  is re-encoded to the original extension's format (no name change). */
function save_edit(array $c): array
{
    require_perm($c, 'edit');
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) fail('No image received');
    $f = $_FILES['file'];
    $dir = safe_dir($_POST['dir'] ?? '');
    $target = basename((string) ($_POST['file'] ?? ''));
    if ($target === '' || preg_match('/^[._-]+$/', $target)) fail('Invalid file');
    $ext = strtolower(pathinfo($target, PATHINFO_EXTENSION));
    if (!in_array($ext, gd_exts(), true)) fail('This file type cannot be edited (GD supports jpg/png/gif/webp)');
    $rel = ($dir ? $dir . '/' : '') . $target;
    $abs = upload_dir($c) . '/' . $rel;
    if (!is_file($abs)) fail('File not found');
    if (($f['size'] ?? 0) > $c['max_mb'] * 1048576) fail('File too large (max ' . $c['max_mb'] . ' MB)');

    $img = @imagecreatefromstring((string) file_get_contents($f['tmp_name']));
    if (!$img) fail('Not a readable image');
    imagealphablending($img, false);
    imagesavealpha($img, true);

    /* save options: 'original' target writes over the source file (same
       format only); 'to' converts the flattened result to another format
       as an -annotated copy (the client already encoded the blob, the
       server validates and stores it); default keeps the established
       behavior of writing <base>-annotated.<ext> via GD */
    $saveTarget = (string) ($_POST['target'] ?? 'copy');
    $to = strtolower((string) ($_POST['to'] ?? ''));
    if ($to !== '' && !in_array($to, ['jpg', 'jpeg', 'png', 'webp', 'avif'], true)) $to = '';
    if ($to === 'jpeg') $to = 'jpg';
    if ($saveTarget !== 'original' && $saveTarget !== 'copy') $saveTarget = 'copy';
    if ($to !== '' && $saveTarget === 'original') fail('Converting requires the annotated-copy target');

    /* non-destructive save: the flattened result is a NEW <base>-annotated
       file and the annotation layer is kept as <base>.fm.svg so the
       original + the SVG can be reloaded for later editing.  The
       'original' target overwrites the source file instead (same format). */
    $base = preg_replace('/-annotated$/', '', pathinfo($target, PATHINFO_FILENAME));
    $outExt = $to ?: $ext;
    $outRel = $saveTarget === 'original'
        ? $rel
        : (($dir ? $dir . '/' : '') . $base . '-annotated.' . $outExt);
    $outAbs = upload_dir($c) . '/' . $outRel;
    if ($saveTarget === 'original') rotate_versions($c, $outAbs);   // keep the overwritten bytes
    if ($to !== '') {
        store_converted_blob($c, $f, $outAbs, $to);
        imagedestroy($img);
    } else {
        gd_save($img, $outAbs, $ext);
        imagedestroy($img);
    }
    @chmod($outAbs, 0664);
    store_image_postprocess($c, $outAbs, $outRel, $outExt);

    $ann = trim((string) ($_POST['ann'] ?? ''));
    $svgAbs = ann_sidecar_abs($abs);
    if ($ann !== '') {
        if (stripos($ann, '<svg') !== 0 || stripos($ann, '<script') !== false) fail('Invalid annotation layer');
        file_put_contents($svgAbs, $ann);
        @chmod($svgAbs, 0664);
    } elseif (is_file($svgAbs)) {
        @unlink($svgAbs);   // no annotations left: drop the stale layer
    }
    return ['ok' => true, 'result' => local_asset($c, $outRel)];
}

/** Store a client-encoded converted blob verbatim after validating it.
 *  GD cannot always decode AVIF (libavif is often missing), so AVIF is
 *  accepted on its ISO-BMFF 'ftyp' magic bytes alone. */
function store_converted_blob(array $c, array $f, string $outAbs, string $to): void
{
    $bin = (string) file_get_contents($f['tmp_name']);
    if (strlen($bin) > $c['max_mb'] * 1048576) fail('File too large (max ' . $c['max_mb'] . ' MB)');
    if ($to !== 'avif') {
        if (@imagecreatefromstring($bin) === false) fail('The converted image is not decodable (GD)');
    } else {
        if (strlen($bin) < 16 || strpos(substr($bin, 4, 8), 'ftyp') === false) {
            fail('The converted image is not valid AVIF');
        }
    }
    file_put_contents($outAbs, $bin, LOCK_EX);
}

/** Annotation sidecar (SVG layer) for a stored image: <plain base>.fm.svg. */
function ann_sidecar_abs(string $absFile): string
{
    $base = preg_replace('/-annotated$/', '', pathinfo($absFile, PATHINFO_FILENAME));
    return dirname($absFile) . '/' . $base . '.fm.svg';
}

function is_ann_svg(string $name): bool
{
    return substr($name, -7) === '.fm.svg';
}

/** Video-duration sidecar written by ?action=thumb: <base>.fm.json. */
function is_fm_meta(string $name): bool
{
    return substr($name, -8) === '.fm.json';
}

/** Stream the annotation layer of an image: GET ?action=ann&file=&dir=.
 *  An -annotated copy looks up its original's layer. 404 when absent. */
function ann_svg(array $c): never
{
    $file = basename((string) ($_GET['file'] ?? ''));
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    if ($file === '' || preg_match('/^[._-]+$/', $file)) fail('Invalid file');
    $base = preg_replace('/-annotated$/', '', pathinfo($file, PATHINFO_FILENAME));
    $abs = upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $base . '.fm.svg';
    $root = realpath(upload_dir($c));
    $real = realpath($abs);
    if (!$root || !$real || !str_starts_with($real, $root . DIRECTORY_SEPARATOR) || !is_file($real)) {
        http_response_code(404);
        header('Content-Type: application/json');
        echo '{"ok":false,"error":"No annotation layer"}';
        exit;
    }
    header('Content-Type: image/svg+xml; charset=utf-8');
    header('Cache-Control: no-store');
    readfile($real);
    exit;
}

/* ---------- on-demand image variants (GET ?action=variant) ---------- */

/** Stream a resized copy of a stored image (no cache files on disk):
 *  ?action=variant&file=a.png&dir=full&w=800[&fmt=webp|jpg|png][&q=85].
 *  Immutable cache headers keyed by mtime so CMS pages can hot-link. */
function variant_img(array $c): never
{
    $file = basename((string) ($_GET['file'] ?? ''));
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    if ($file === '' || preg_match('/^[._-]+$/', $file)) fail('Invalid file');
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (!in_array($ext, gd_exts(), true)) fail('This file type cannot be resized (GD supports jpg/png/gif/webp)');
    st_ensure_local($c, ($dir ? $dir . '/' : '') . $file);
    $abs = upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $file;
    $root = realpath(upload_dir($c));
    $real = realpath($abs);
    if (!$root || !$real || !str_starts_with($real, $root . DIRECTORY_SEPARATOR) || !is_file($real)) {
        fail('File not found');
    }
    $w = (int) ($_GET['w'] ?? 0);
    $q = max(10, min(95, (int) ($_GET['q'] ?? 85)));
    $fmt = strtolower((string) ($_GET['fmt'] ?? 'webp'));
    if (!in_array($fmt, ['webp', 'jpg', 'png'], true)) $fmt = 'webp';
    if ($fmt === 'webp' && !function_exists('imagewebp')) $fmt = 'png';
    if ($w < 16 || $w > 4096) fail('Width must be between 16 and 4096');

    $mtime = (int) @filemtime($real);
    $etag = '"' . md5($real . '|' . $mtime . '|' . $w . '|' . $fmt . '|' . $q) . '"';
    header('Cache-Control: public, max-age=31536000, immutable');
    header('ETag: ' . $etag);
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) {
        http_response_code(304);
        exit;
    }
    $src = @imagecreatefromstring((string) file_get_contents($real));
    if (!$src) fail('Not a readable image (GD)');
    $sw = imagesx($src); $sh = imagesy($src);
    $dw = min($w, $sw);                       // never upscale
    $dh = max(1, (int) round($sh * $dw / $sw));
    $out = imagecreatetruecolor($dw, $dh);
    if (in_array($ext, ['png', 'gif', 'webp'], true)) {   // preserve transparency
        imagealphablending($out, false);
        imagesavealpha($out, true);
        imagefilledrectangle($out, 0, 0, $dw, $dh, imagecolorallocatealpha($out, 0, 0, 0, 127));
    }
    imagecopyresampled($out, $src, 0, 0, 0, 0, $dw, $dh, $sw, $sh);
    imagedestroy($src);

    header('Content-Type: ' . ($fmt === 'webp' ? 'image/webp' : ($fmt === 'jpg' ? 'image/jpeg' : 'image/png')));
    header('X-Content-Type-Options: nosniff');
    // encode into memory so a failed encode falls back instead of corrupting output
    ob_start();
    $ok = $fmt === 'webp' ? imagewebp($out, null, $q)
        : ($fmt === 'jpg' ? imagejpeg($out, null, $q) : imagepng($out, null, 6));
    $data = ob_get_clean();
    if (!$ok || $data === false || $data === '') { imagedestroy($out); fail('Server cannot encode ' . $fmt . ' images (GD)'); }
    header('Content-Length: ' . strlen($data));
    echo $data;
    imagedestroy($out);
    exit;
}

/* ---------- trash auto-empty (config 'trash_days') ---------- */

/** Delete trash entries (files and folders) older than 'trash_days'. Runs
 *  on list/dirs requests so the badge and the trash view stay honest. */
function purge_trash(array $c): void
{
    $days = (int) ($c['trash_days'] ?? 0);
    if ($days <= 0) return;
    $root = trash_root($c);
    if (!is_dir($root)) return;
    $cut = time() - $days * 86400;
    foreach (@scandir($root) ?: [] as $f) {
        if ($f[0] === '.') continue;
        $p = $root . '/' . $f;
        if ((@filemtime($p) ?: 0) < $cut) { rm_rf($p); continue; }
    }
    /* the mirrored thumbs/ folder: drop stale previews individually (its
       own mtime tracks the last trashed item, not each preview's) */
    $tDir = $root . '/' . ($c['thumbs_dir'] ?? 'thumbs');
    if (is_dir($tDir)) {
        foreach (@scandir($tDir) ?: [] as $f) {
            if ($f[0] === '.') continue;
            $p = $tDir . '/' . $f;
            if ((@filemtime($p) ?: 0) < $cut) rm_rf($p);
        }
    }
}

/* rebuild server-side thumbnails for every image in a folder (deletes the
   generated thumb first so the new settings take effect) */
function rethumb(array $c): array
{
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $root = upload_dir($c);
    $path = $root . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $n = 0;
    foreach (scandir($path) ?: [] as $f) {
        if ($f[0] === '.') continue;
        $full = $path . '/' . $f;
        if (is_dir($full)) continue;
        $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
        if (!in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'], true)) continue;
        $rel = ($dir ? $dir . '/' : '') . $f;
        $thumbAbs = upload_dir($c) . '/' . thumb_rel($rel);
        if (is_file($thumbAbs)) @unlink($thumbAbs);
        make_thumb($c, $full, $rel);
        $n++;
    }
    return ['ok' => true, 'rebuilt' => $n];
}

function json_input(): array
{
    $b = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($b)) fail('Invalid JSON body');
    return $b;
}

function rename_file(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $dir);
    $old = basename($path);
    $ext = strtolower(pathinfo($old, PATHINFO_EXTENSION));

    $to = trim((string) ($b['to'] ?? ''));
    if ($to === '') fail('Missing new name');
    $to = preg_replace('/[^A-Za-z0-9._-]/', '_', $to) ?: 'file';
    $new = $to . '.' . $ext;

    $target = dirname($path) . '/' . $new;
    $ov = !empty($b['ov']);   // explicit overwrite (conflict dialog confirmed)
    if (!$ov) {
        $i = 1;
        while (file_exists($target) && $target !== $path) {
            $new = $to . '-' . (++$i) . '.' . $ext;
            $target = dirname($path) . '/' . $new;
        }
    }
    if ($target !== $path) {
        if (file_exists($target)) {
            if (!$ov) fail('A file with that name already exists');
            if (!@unlink($target)) fail('Could not replace the existing file');
        }
        if (!@rename($path, $target)) fail('Rename failed');
    }

    // the <base>.fm.json sidecar (taken cache + alt/title) follows the rename
    if ($target !== $path) {
        @rename(fm_meta_abs($path), fm_meta_abs($target));
    }

    $oldKey = ($dir ? $dir . '/' : '') . $old;
    $newKey = ($dir ? $dir . '/' : '') . $new;

    // move generated thumbnail
    $oldThumb = upload_dir($c) . '/' . thumb_rel($oldKey);
    if (is_file($oldThumb)) {
        $newThumb = upload_dir($c) . '/' . thumb_rel($newKey);
        if (!is_dir(dirname($newThumb))) @mkdir(dirname($newThumb), 0775, true);
        @rename($oldThumb, $newThumb);
    }

    // generated video poster follows the rename
    if (in_array($ext, video_ext(), true)) {
        $poster = dirname($path) . '/' . pathinfo($old, PATHINFO_FILENAME) . '.jpg';
        if (is_file($poster)) {
            @rename($poster, dirname($path) . '/' . pathinfo($new, PATHINFO_FILENAME) . '.jpg');
        }
    }

    // the annotation layer follows the rename
    $oldSvg = dirname($path) . '/' . preg_replace('/-annotated$/', '', pathinfo($old, PATHINFO_FILENAME)) . '.fm.svg';
    if (is_file($oldSvg)) {
        @rename($oldSvg, dirname($target) . '/' . preg_replace('/-annotated$/', '', $to) . '.fm.svg');
    }

    // version-history copies follow the rename (the file is already gone,
    // so glob the copies by pattern instead of list_versions)
    foreach (glob(dirname($path) . '/' . preg_quote(pathinfo($old, PATHINFO_FILENAME), '/') . '.fm-v*.'
        . pathinfo($old, PATHINFO_EXTENSION)) ?: [] as $vOld) {
        if (preg_match('/\.fm-v(\d+)\.' . preg_quote(pathinfo($old, PATHINFO_EXTENSION), '/') . '$/', $vOld, $m)) {
            $vNew = dirname($target) . '/' . pathinfo($new, PATHINFO_FILENAME) . '.fm-v' . $m[1] . '.'
                . pathinfo($new, PATHINFO_EXTENSION);
            @rename($vOld, $vNew);
        }
    }

    // remote mirror: the object moves too
    st_move($c, $oldKey, $newKey);
    log_action($c, 'rename', $new, $dir);
    webhook_fire($c, ['event' => 'rename', 'file' => $old, 'to' => $new, 'dir' => $dir]);

    return ['ok' => true, 'result' => local_asset($c, $newKey)];
}

/** Rename a folder inside dir (basename only). Dedupes against siblings. */
function rename_dir(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $name = safe_dir($b['name'] ?? '');
    if ($name === '' || $name === '.' || $name === '..') fail('Missing folder');
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    $path = $base . '/' . $name;
    if (!is_dir($path)) fail('Folder not found');

    $to = preg_replace('/[^A-Za-z0-9._-]+/', '-', trim($b['to'] ?? ''));
    $to = trim(preg_replace('/-+/', '-', $to ?? ''), '-.');
    if ($to === '' || $to === '.' || $to === '..') fail('Invalid folder name');

    $final = $to;
    $i = 1;
    while ($final !== $name && is_dir($base . '/' . $final)) {
        $final = $to . '-' . (++$i);
    }
    if ($final !== $name && !@rename($path, $base . '/' . $final)) fail('Rename failed');

    // remote mirror: move every object under the old folder prefix
    st_move_prefix($c, ($dir ? $dir . '/' : '') . $name, ($dir ? $dir . '/' : '') . $final);
    /* v3.69: folder notes + labels follow the rename (the folder and
       everything below it) */
    dirs_meta_rekey($c,
        ($dir ? $dir . '/' : '') . $name,
        ($dir ? $dir . '/' : '') . $final);
    log_action($c, 'rename_dir', $final, $dir);

    return ['ok' => true, 'name' => $final];
}

/** Move a folder's note/label record (and every descendant's) to a new
 *  path prefix — rename_dir keeps the decorations attached. */
function dirs_meta_rekey(array $c, string $old, string $new): void
{
    $recs = dirs_meta_read($c);
    if (!$recs) return;
    $oldP = $old . '/';
    $out = [];
    foreach ($recs as $path => $rec) {
        if ($path === $old) { $out[$new] = $rec; continue; }
        if (strpos($path . '/', $oldP) === 0) { $out[$new . substr($path, strlen($old))] = $rec; continue; }
        $out[$path] = $rec;
    }
    if ($out != $recs) dirs_meta_write($c, $out);
}

/** Drop a folder's note/label record (and every descendant's) —
 *  delete_dir cleans up after itself. */
function dirs_meta_drop(array $c, string $dir): void
{
    $recs = dirs_meta_read($c);
    if (!$recs) return;
    $prefix = $dir . '/';
    $out = [];
    foreach ($recs as $path => $rec) {
        if ($path === $dir || strpos($path . '/', $prefix) === 0) continue;
        $out[$path] = $rec;
    }
    if ($out != $recs) dirs_meta_write($c, $out);
}

/** Move a file (and its thumb/poster) to another folder in the tree. */
function move_file(array $c): array
{
    require_perm($c, 'move');
    $b = json_input();
    $fromDir = safe_dir($b['dir'] ?? '');
    $toDir = safe_dir($b['to'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $fromDir);
    if ($fromDir !== $toDir) folder_quota_check($c, $toDir, (int) @filesize($path));   // v3.77
    $old = basename($path);
    /* 'as': move under a different basename (the client's "keep both"
       choice lands here) */
    $oldOrig = $old;
    $asName = trim((string) ($b['as'] ?? ''));
    if ($asName !== '') {
        $asName = preg_replace('/[^A-Za-z0-9._-]/', '_', $asName) ?: $old;
        $aext = strtolower(pathinfo($old, PATHINFO_EXTENSION));
        if ($aext && strtolower(pathinfo($asName, PATHINFO_EXTENSION)) !== $aext) {
            $asName .= '.' . $aext;   // keep the real extension
        }
        $old = $asName;
    }
    $oldKey = ($fromDir ? $fromDir . '/' : '') . basename($b['file'] ?? '');

    if ($fromDir === $toDir) {
        return ['ok' => true, 'result' => local_asset($c, $oldKey)];
    }

    $destRoot = upload_dir($c) . ($toDir ? '/' . $toDir : '');
    if (!is_dir($destRoot) && !@mkdir($destRoot, 0775, true)) fail('Could not create target folder');
    $target = $destRoot . '/' . $old;
    $ov = !empty($b['ov']);   // explicit overwrite (conflict dialog confirmed)
    if (file_exists($target) && !$ov) fail('A file with that name already exists in the target folder');
    if (file_exists($target) && !@unlink($target)) fail('Could not replace the existing file');
    if (!@rename($path, $target)) fail('Move failed');
    // the <base>.fm.json sidecar follows the file
    @rename(fm_meta_abs($path), fm_meta_abs($target));

    $newKey = ($toDir ? $toDir . '/' : '') . $old;

    // generated thumbnail follows the file
    $oldThumb = upload_dir($c) . '/' . thumb_rel($oldKey);
    if (is_file($oldThumb)) {
        $newThumb = upload_dir($c) . '/' . thumb_rel($newKey);
        if (!is_dir(dirname($newThumb))) @mkdir(dirname($newThumb), 0775, true);
        @rename($oldThumb, $newThumb);
    }
    // client-generated video poster follows the file
    if (in_array(strtolower(pathinfo($oldOrig, PATHINFO_EXTENSION)), video_ext(), true)) {
        $poster = dirname($path) . '/' . pathinfo($oldOrig, PATHINFO_FILENAME) . '.jpg';
        if (is_file($poster)) @rename($poster, dirname($target) . '/' . basename($poster));
    }
    // the annotation layer follows the file
    $oldSvg = dirname($path) . '/' . preg_replace('/-annotated$/', '', pathinfo($oldOrig, PATHINFO_FILENAME)) . '.fm.svg';
    if (is_file($oldSvg)) @rename($oldSvg, dirname($target) . '/' . basename($oldSvg));

    // version-history copies follow the file (glob: the file is already gone)
    foreach (glob(dirname($path) . '/' . preg_quote(pathinfo($oldOrig, PATHINFO_FILENAME), '/') . '.fm-v*.'
        . pathinfo($oldOrig, PATHINFO_EXTENSION)) ?: [] as $vOld) {
        if (preg_match('/\.fm-v(\d+)\.' . preg_quote(pathinfo($oldOrig, PATHINFO_EXTENSION), '/') . '$/', $vOld, $m)) {
            $vNew = dirname($target) . '/' . pathinfo($old, PATHINFO_FILENAME) . '.fm-v' . $m[1] . '.'
                . pathinfo($old, PATHINFO_EXTENSION);
            @rename($vOld, $vNew);
        }
    }

    st_move($c, $oldKey, $newKey);
    log_action($c, 'move', $old, $toDir);
    webhook_fire($c, ['event' => 'move', 'file' => $old, 'from' => $fromDir, 'to' => $toDir]);

    return ['ok' => true, 'result' => local_asset($c, $newKey)];
}

/** Copy a file (with its thumb/poster) to another folder in the tree. */
function copy_file(array $c): array
{
    require_perm($c, 'upload');   // copying creates new files
    $b = json_input();
    if (($b['type'] ?? '') === 'dir') return copy_dir($c, (string) ($b['dir'] ?? ''), (string) ($b['name'] ?? ''), (string) ($b['to'] ?? ''));
    $fromDir = safe_dir($b['dir'] ?? '');
    $toDir = safe_dir($b['to'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $fromDir);
    $old = basename($path);
    $oldKey = ($fromDir ? $fromDir . '/' : '') . $old;
    if (($fromDir === $toDir) && ($b['to'] ?? '') !== '') {
        return ['ok' => true, 'result' => local_asset($c, $oldKey)];   // copying onto itself
    }
    $destRoot = upload_dir($c) . ($toDir ? '/' . $toDir : '');
    if (!is_dir($destRoot) && !@mkdir($destRoot, 0775, true)) fail('Could not create target folder');
    folder_quota_check($c, $toDir, (int) @filesize($path));   // v3.77 copying creates new files
    $final = $old;
    $i = 1;
    while (file_exists($destRoot . '/' . $final)) {
        $final = pathinfo($old, PATHINFO_FILENAME) . '-' . (++$i) . '.' . pathinfo($old, PATHINFO_EXTENSION);
    }
    if (!@copy($path, $destRoot . '/' . $final)) fail('Copy failed');
    @chmod($destRoot . '/' . $final, 0664);
    // the <base>.fm.json sidecar is copied along (alt/title travel with the copy)
    $metaSrc = fm_meta_abs($path);
    if (is_file($metaSrc)) @copy($metaSrc, fm_meta_abs($destRoot . '/' . $final));
    $newKey = ($toDir ? $toDir . '/' : '') . $final;

    // generated thumbnail follows the copy
    $oldThumb = upload_dir($c) . '/' . thumb_rel($oldKey);
    if (is_file($oldThumb)) {
        $newThumb = upload_dir($c) . '/' . thumb_rel($newKey);
        if (!is_dir(dirname($newThumb))) @mkdir(dirname($newThumb), 0775, true);
        @copy($oldThumb, $newThumb);
    }
    // client-generated video poster is copied along
    if (in_array(strtolower(pathinfo($old, PATHINFO_EXTENSION)), video_ext(), true)) {
        $poster = dirname($path) . '/' . pathinfo($old, PATHINFO_FILENAME) . '.jpg';
        if (is_file($poster)) @copy($poster, dirname($destRoot . '/' . $final) . '/' . basename($poster));
    }
    // the annotation layer is copied along, keyed to the copy's base name
    $oldSvg = dirname($path) . '/' . preg_replace('/-annotated$/', '', pathinfo($old, PATHINFO_FILENAME)) . '.fm.svg';
    if (is_file($oldSvg)) {
        @copy($oldSvg, dirname($destRoot . '/' . $final) . '/' . preg_replace('/-annotated$/', '', pathinfo($final, PATHINFO_FILENAME)) . '.fm.svg');
    }
    st_put($c, $newKey, $destRoot . '/' . $final);
    log_action($c, 'copy', $final, $toDir);
    return ['ok' => true, 'result' => local_asset($c, $newKey)];
}

/** Recursive folder copy (shares namespace with files, so paths are safe). */
function copy_dir(array $c, string $fromDir, string $name, string $toDir): array
{
    $fromDir = safe_dir($fromDir);
    $toDir = safe_dir($toDir);
    $name = safe_dir($name);
    if ($name === '' || $name === '.' || $name === '..') fail('Missing folder');
    $src = upload_dir($c) . ($fromDir ? '/' . $fromDir : '') . '/' . $name;
    if (!is_dir($src)) fail('Folder not found');
    $base = upload_dir($c) . ($toDir ? '/' . $toDir : '');
    if (!is_dir($base) && !@mkdir($base, 0775, true)) fail('Could not create target folder');
    $final = $name;
    $i = 1;
    while (is_dir($base . '/' . $final)) { $final = $name . '-' . (++$i); }
    copy_tree($c, $src, $base . '/' . $final);
    return ['ok' => true, 'name' => $final, 'dir' => $toDir];
}

function copy_tree(array $c, string $src, string $dest): void
{
    if (!is_dir($dest) && !@mkdir($dest, 0775, true)) fail('Copy failed');
    foreach (@scandir($src) ?: [] as $f) {
        if ($f === '.' || $f === '..' || $f[0] === '.') continue;
        if ($f === $c['thumbs_dir']) continue;
        if (is_dir($src . '/' . $f)) copy_tree($c, $src . '/' . $f, $dest . '/' . $f);
        else {
            @copy($src . '/' . $f, $dest . '/' . $f);
            @chmod($dest . '/' . $f, 0664);
            st_put($c, ltrim(str_replace('\\', '/', substr($dest . '/' . $f, strlen(upload_dir($c)) + 1)), '/'), $dest . '/' . $f);
        }
    }
}

/** Aggregate stats of a folder: files, subfolders, total bytes (recursive). */
function folder_info(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $files = 0; $dirs = 0; $bytes = 0;
    $walk = function (string $p) use (&$walk, &$files, &$dirs, &$bytes, $c): void {
        foreach (@scandir($p) ?: [] as $f) {
            if ($f === '.' || $f === '..' || $f[0] === '.') continue;
            if ($f === $c['thumbs_dir']) continue;
            if (is_dir($p . '/' . $f)) { $dirs++; $walk($p . '/' . $f); }
            else { $files++; $bytes += (int) (@filesize($p . '/' . $f) ?: 0); }
        }
    };
    $walk($path);
    /* v3.69: the folder's note + label ride along (tree menus edit both
       without an extra round-trip) */
    $rec = dirs_meta_read($c)[$dir] ?? [];
    return ['ok' => true, 'files' => $files, 'dirs' => $dirs, 'bytes' => $bytes,
            'note' => (is_array($rec) && isset($rec['note']) && is_string($rec['note'])) ? $rec['note'] : '',
            'label' => (is_array($rec) && isset($rec['label']) && in_array($rec['label'], label_colors(), true)) ? $rec['label'] : ''];
}

/* v3.71: images of one folder for the editor's watermark-logo picker —
   every allowed image extension except sidecars and version copies */
function imglist_files(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $out = [];
    foreach (scandir($path) ?: [] as $f) {
        if ($f[0] === '.' || count($out) >= 200) continue;
        if (!is_file($path . '/' . $f)) continue;
        if (is_ann_svg($f) || is_version_file($f)) continue;
        if (!in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), image_ext(), true)) continue;
        $out[] = local_asset($c, ($dir ? $dir . '/' : '') . $f);
    }
    return ['ok' => true, 'cwd' => $dir, 'results' => $out];
}

/* v3.71: geotagged photos of one folder for the map view — every
   JPEG/TIFF whose EXIF GPS block yields coordinates, capped at 200 */
function geolist_files(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $items = [];
    foreach (scandir($path) ?: [] as $f) {
        if ($f[0] === '.' || count($items) >= 200) continue;
        $full = $path . '/' . $f;
        if (!is_file($full)) continue;
        if (is_ann_svg($f) || is_version_file($f)) continue;
        $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
        if (!in_array($ext, ['jpg', 'jpeg', 'tif', 'tiff'], true)) continue;
        $ex = function_exists('exif_read_data') ? @exif_read_data($full) : false;
        if (!is_array($ex) || empty($ex['GPSLatitude']) || empty($ex['GPSLongitude'])) continue;
        $lat = exif_gps($ex['GPSLatitude'], $ex['GPSLatitudeRef'] ?? 'N');
        $lng = exif_gps($ex['GPSLongitude'], $ex['GPSLongitudeRef'] ?? 'E');
        if ($lat === null || $lng === null) continue;
        $asset = local_asset($c, ($dir ? $dir . '/' : '') . $f);
        $asset['lat'] = round($lat, 5);
        $asset['lng'] = round($lng, 5);
        $items[] = $asset;
    }
    return ['ok' => true, 'cwd' => $dir, 'results' => $items, 'total' => count($items)];
}

/** A friendly EXIF subset for the details drawer (jpegs with the data present). */
function exif_info(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $path = resolve_file($c, (string) ($_GET['file'] ?? ''), $dir);
    $out = [];
    if (function_exists('exif_read_data')) {
        $ex = @exif_read_data($path);
        if (is_array($ex)) {
            $pick = function (string $k) use ($ex) { return isset($ex[$k]) && is_string($ex[$k]) ? trim($ex[$k]) : null; };
            if ($ex['Make'] ?? false) $out['make'] = trim($ex['Make']);
            if ($ex['Model'] ?? false) $out['model'] = trim($ex['Model']);
            /* lens name: the standard LensModel tag, or the raw 0xA434 key
               some writers produce */
            $lens = $pick('LensModel') ?: $pick('UndefinedTag:0xA434');
            if ($lens) $out['lens'] = $lens;
            if ($pick('DateTimeOriginal')) $out['taken'] = $pick('DateTimeOriginal');
            if ($ex['ISOSpeedRatings'] ?? false) $out['iso'] = (int) $ex['ISOSpeedRatings'];
            if ($pick('ExposureTime')) $out['exposure'] = $pick('ExposureTime');
            if ($pick('FNumber')) $out['aperture'] = exif_f_number($pick('FNumber')) ?: null;
            /* v3.63: focal length normalised to millimetres */
            if ($pick('FocalLength')) $out['focal'] = exif_focal_mm($pick('FocalLength')) ?: null;
            if ($ex['GPSLatitude'] ?? false) {
                $lat = exif_gps($ex['GPSLatitude'], $ex['GPSLatitudeRef'] ?? 'N');
                $lng = exif_gps($ex['GPSLongitude'], $ex['GPSLongitudeRef'] ?? 'E');
                if ($lat !== null && $lng !== null) {
                    $out['gps'] = round($lat, 5) . ', ' . round($lng, 5);
                    /* v3.63: numeric coordinates so the client can link to a map */
                    $out['gps_lat'] = round($lat, 5);
                    $out['gps_lng'] = round($lng, 5);
                }
            }
        }
    }
    return ['ok' => true, 'exif' => $out ?: null];
}

function exif_gps(array $dms, string $ref): ?float
{
    if (count($dms) < 3) return null;
    /* rationals arrive as "num/den" strings (PHP casts of "15/100" to
       15 — v3.71 parses the fraction so sub-1-denominator values, e.g.
       seconds written as n/100, land at the right coordinate) */
    $f = function (string $s): float {
        if (preg_match('/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/', $s, $m)) {
            return (float) $m[1] / ((float) $m[2] ?: 1);
        }
        return (float) $s;
    };
    $v = $f((string) $dms[0]) + $f((string) $dms[1]) / 60 + $f((string) $dms[2]) / 3600;
    return strtoupper($ref) === 'S' || strtoupper($ref) === 'W' ? -$v : $v;
}

/** "24/1" → "24mm", "105/2" → "52.5mm" (empty when unparsable). */
function exif_focal_mm(string $v): string
{
    if (preg_match('/^(\d+)\/(\d+)$/', $v, $m)) {
        $n = (int) $m[2] > 0 ? ((int) $m[1]) / (int) $m[2] : 0.0;
    } else {
        $n = (float) $v;
    }
    if ($n <= 0) return '';
    return rtrim(rtrim(number_format($n, 1, '.', ''), '0'), '.') . 'mm';
}

/** "14/5" → "f/2.8", "2.8" → "f/2.8" (empty when unparsable). */
function exif_f_number(string $v): string
{
    if (preg_match('/^(\d+)\/(\d+)$/', $v, $m)) {
        $n = (int) $m[2] > 0 ? ((int) $m[1]) / (int) $m[2] : 0.0;
    } else {
        $n = (float) $v;
    }
    if ($n <= 0) return '';
    return 'f/' . rtrim(rtrim(number_format($n, 1, '.', ''), '0'), '.');
}
function make_dir(array $c): array
{
    require_perm($c, 'newdir');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $name = preg_replace('/[^A-Za-z0-9._-]+/', '-', trim($b['name'] ?? ''));
    $name = trim(preg_replace('/-+/', '-', $name ?? ''), '-.');
    if ($name === '' || $name === '.' || $name === '..') fail('Invalid folder name');
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($base)) fail('Folder not found');
    // folder upload passes exist_ok: an already-existing target folder is
    // returned as-is instead of deduped into a fresh copy
    if (!empty($b['exist_ok']) && is_dir($base . '/' . $name)) {
        return ['ok' => true, 'name' => $name, 'exists' => true];
    }
    // dedupe against existing siblings: Untitled, Untitled-2, Untitled-3, …
    $final = $name;
    $i = 1;
    while (is_dir($base . '/' . $final)) {
        $final = $name . '-' . (++$i);
    }
    if (!@mkdir($base . '/' . $final, 0775, true)) fail('Could not create folder');
    dav_ensure_dir_remote($c, ($dir ? $dir . '/' : '') . $final);
    log_action($c, 'mkdir', $final, $dir);
    return ['ok' => true, 'name' => $final];
}

/** MKCOL the new folder on WebDAV stores (S3 needs no folders). */
function dav_ensure_dir_remote(array $c, string $relDir): void
{
    if ((st_cfg($c)['type'] ?? '') !== 'webdav') return;
    dav_ensure_dir(st_cfg($c), st_key($c, rtrim($relDir, '/')));
}

/** Recursive folder tree for the sidebar (uploads root + descendants only). */
function dir_tree(array $c, string $rel, int $depth): array
{
    $base = upload_dir($c);
    $abs = $base . ($rel ? '/' . $rel : '');
    $out = [];
    foreach (@scandir($abs) ?: [] as $name) {
        if ($name === '.' || $name === '..' || $name[0] === '.') continue;
        if ($name === $c['thumbs_dir']) continue; // generated previews, not user content
        if (!is_dir($abs . '/' . $name)) continue;
        $child = ($rel ? $rel . '/' : '') . $name;
        $out[] = [
            'name' => $name,
            'path' => $child,
            'children' => $depth > 0 ? dir_tree($c, $child, $depth - 1) : [],
        ];
    }
    usort($out, function ($a, $b) { return strcasecmp($a['name'], $b['name']); });
    return $out;
}

function delete_file(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $dir);
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    $key = ($dir ? $dir . '/' : '') . basename($path);

    // soft-delete: everything moves into uploads/.trash, mirroring the path
    $trash = trash_root($c);
    $trashDir = $trash . ($dir ? '/' . $dir : '');
    if (!is_dir($trashDir) && !@mkdir($trashDir, 0775, true)) fail('Could not create trash folder');
    $orig = basename($path);
    $name = pathinfo($orig, PATHINFO_FILENAME);
    $final = $orig;
    $i = 1;
    while (file_exists($trashDir . '/' . $final)) {
        $final = $name . '-' . (++$i) . '.' . pathinfo($orig, PATHINFO_EXTENSION);
    }
    if (!@rename($path, $trashDir . '/' . $final)) fail('Delete failed');
    // the <base>.fm.json sidecar follows the file into the trash
    @rename(fm_meta_abs($path), $trashDir . '/' . pathinfo($final, PATHINFO_FILENAME) . '.fm.json');
    st_move($c, $key, trash_name($c) . ($dir ? '/' . $dir : '') . '/' . $final);
    log_action($c, 'delete', basename($path), $dir);
    webhook_fire($c, ['event' => 'delete', 'file' => basename($path), 'dir' => $dir]);
    // version-history copies die with the file (they never enter the trash)
    foreach (glob(dirname($path) . '/' . preg_quote(pathinfo($path, PATHINFO_FILENAME), '/') . '.fm-v*.'
        . pathinfo($path, PATHINFO_EXTENSION)) ?: [] as $vAbs) {
        @unlink($vAbs);
    }

    // thumbnail mirrors the trash path
    $oldThumb = upload_dir($c) . '/' . thumb_rel($key);
    if (is_file($oldThumb)) {
        $tDir = $trash . '/thumbs' . ($dir ? '/' . $dir : '');
        if (!is_dir($tDir) && !@mkdir($tDir, 0775, true)) {}
        @rename($oldThumb, $tDir . '/' . $final);
    }
    // video poster lives next to the file and keeps the same base name
    if (in_array($ext, video_ext(), true)) {
        $poster = dirname($path) . '/' . pathinfo($path, PATHINFO_FILENAME) . '.jpg';
        if (is_file($poster)) {
            @rename($poster, $trashDir . '/' . pathinfo($final, PATHINFO_FILENAME) . '.jpg');
        }
    }
    return ['ok' => true];
}

/* ---------- trash ---------- */

/** Soft-delete a whole folder into the trash (refuses non-empty folders). */
function delete_dir(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $name = safe_dir($b['name'] ?? '');
    if ($name === '' || $name === '.' || $name === '..') fail('Missing folder');
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    $path = $base . '/' . $name;
    if (!is_dir($path)) fail('Folder not found');

    // safety: only empty folders may be deleted
    $it = new FilesystemIterator($path, FilesystemIterator::SKIP_DOTS);
    if ($it->valid()) fail('Folder is not empty');

    $trash = trash_root($c);
    $trashDir = $trash . ($dir ? '/' . $dir : '');
    if (!is_dir($trashDir) && !@mkdir($trashDir, 0775, true)) fail('Could not create trash folder');
    $final = $name;
    $i = 1;
    while (file_exists($trashDir . '/' . $final)) {
        $final = $name . '-' . (++$i);
    }
    if (!@rename($path, $trashDir . '/' . $final)) fail('Delete failed');

    // thumbnails of the folder's (former) files follow
    $oldThumb = upload_dir($c) . '/' . thumb_rel(($dir ? $dir . '/' : '') . $name);
    if (is_dir($oldThumb)) {
        $tDir = $trash . '/thumbs' . ($dir ? '/' . $dir : '');
        if (!is_dir($tDir)) @mkdir($tDir, 0775, true);
        @rename($oldThumb, $tDir . '/' . $final);
    }
    /* v3.69: the deleted folder's note/label records go with it */
    dirs_meta_drop($c, ($dir ? $dir . '/' : '') . $name);
    return ['ok' => true];
}

function trash_name(array $c): string
{
    return (string) ($c['trash_dir'] ?? '.trash');
}

function trash_root(array $c): string
{
    return upload_dir($c) . '/' . trash_name($c);
}

function trash_enc(array $c, string $relInTrash): string
{
    return rawurlencode(trash_name($c)) . '/' .
        implode('/', array_map('rawurlencode', explode('/', $relInTrash)));
}

/** How many files are currently in the trash (for the sidebar badge).
 *  Mirrored thumbnails (.trash/thumbs/) are not counted. */
function trash_count(array $c): int
{
    $root = trash_root($c);
    if (!is_dir($root)) return 0;
    $thumbs = $root . '/thumbs/';
    $n = 0;
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($it as $f) {
            if (!$f->isFile()) continue;
            if (str_starts_with($f->getPathname(), $thumbs)) continue;
            $n++;
        }
    } catch (Throwable $e) {}
    return $n + count(empty_trash_dirs($c));   // trashed empty folders count too
}

/* trash directories whose subtree holds no files at all — the top-most
   ones only (nested empties travel with their parent on restore) */
function empty_trash_dirs(array $c): array
{
    $root = trash_root($c);
    if (!is_dir($root)) return [];
    $dirs = [];
    $hasFiles = [];
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($it as $f) {
            $rel = ltrim(str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1)), '/');
            if ($rel === 'thumbs' || str_starts_with($rel, 'thumbs/')) continue;   // previews are not trash items
            if ($f->isFile()) {
                $d = str_replace('\\', '/', dirname($rel));
                if ($d === '.') $d = '';
                // every ancestor of a file contains files
                $parts = $d === '' ? [] : explode('/', $d);
                for ($i = 1; $i <= count($parts); $i++) {
                    $hasFiles[implode('/', array_slice($parts, 0, $i))] = true;
                }
                $hasFiles[''] = true;
            } else {
                $dirs[] = $rel;
            }
        }
    } catch (Throwable $e) {}
    $out = [];
    usort($dirs, fn (string $a, string $b): int => substr_count($a, '/') <=> substr_count($b, '/'));
    foreach ($dirs as $rel) {
        if (!empty($hasFiles[$rel])) continue;               // holds files
        // skip folders nested inside an already-listed empty folder
        $parts = explode('/', $rel);
        array_pop($parts);
        $under = false;
        for ($i = 1; $i <= count($parts); $i++) {
            if (in_array(implode('/', array_slice($parts, 0, $i)), $out, true)) { $under = true; break; }
        }
        if ($under) continue;
        $out[] = $rel;
    }
    return $out;
}

/** Asset shape for a file inside the trash (dir is trash-internal). */
function trash_asset(array $c, string $relInTrash): array
{
    $relInTrash = ltrim(str_replace('\\', '/', $relInTrash), '/');
    $dir = $relInTrash === basename($relInTrash) ? '' : dirname($relInTrash);
    $dir = $dir === '.' ? '' : $dir;
    $file = basename($relInTrash);
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $isVideo = in_array($ext, video_ext(), true);
    $isAudio = in_array($ext, audio_ext(), true);
    $isDoc = in_array($ext, doc_ext(), true);
    $name = pathinfo($file, PATHINFO_FILENAME);
    $abs = trash_root($c) . '/' . $relInTrash;

    $url = base_url($c) . '/' . trash_enc($c, $relInTrash);
    $thumb = null;
    if ($isVideo) {
        $posterRel = ($dir ? $dir . '/' : '') . $name . '.jpg';
        if (is_file(trash_root($c) . '/' . $posterRel)) {
            $thumb = base_url($c) . '/' . trash_enc($c, $posterRel);
        }
    } elseif (!$isAudio && !$isDoc) {   // audio/documents show a type icon, not a thumb
        $tRel = 'thumbs/' . ($dir ? $dir . '/' : '') . $file;
        if (is_file(trash_root($c) . '/' . $tRel)) {
            $thumb = base_url($c) . '/' . trash_enc($c, $tRel);
        }
    }
    $w = null; $h = null;
    if (!$isVideo) {
        $gi = @getimagesize($abs);
        if ($gi) { $w = $gi[0]; $h = $gi[1]; }
    }

    return [
        'type' => $isVideo ? 'video' : ($isAudio ? 'audio' : ($isDoc ? 'file' : 'image')),
        'provider' => 'local',
        'filename' => $file,
        'dir'      => $dir,
        'title'    => $name,
        'alt'      => $name,
        'src'      => $url,
        'thumb'    => $thumb,
        'width'    => $w,
        'height'   => $h,
        'bytes'    => @filesize($abs) ?: null,
        'mtime'    => @filemtime($abs) ?: null,
        'trash'    => true,
        'purgeIn'  => trash_purge_in($c, (int) @filemtime($abs)),
    ];
}

/** Days until purge_trash removes an entry aged $mtime: 0 = today. */
function trash_purge_in(array $c, int $mtime): int
{
    $days = (int) ($c['trash_days'] ?? 0);
    if ($days <= 0 || !$mtime) return 0;
    return max(0, $days - (int) floor((time() - $mtime) / 86400));
}

/** Flat listing of everything in the trash, newest first. */
function list_trash(array $c): array
{
    $root = trash_root($c);
    $out = [];
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $rel = ltrim(str_replace('\\', '/', substr($f->getPathname(), strlen($root) + 1)), '/');
                if (str_starts_with($rel, 'thumbs/')) continue;   // previews are not trash items
                $out[] = $rel;
            }
        } catch (Throwable $e) {}
    }
    usort($out, fn (string $a, string $b): int
        => filemtime(trash_root($c) . '/' . $b) <=> filemtime(trash_root($c) . '/' . $a));
    $items = array_map(fn (string $rel) => trash_asset($c, $rel), $out);
    foreach (empty_trash_dirs($c) as $rel) {
        $items[] = [
            'type' => 'dir',
            'provider' => 'local',
            'filename' => basename($rel),
            'dir'      => str_contains($rel, '/') ? dirname($rel) : '',
            'trashdir' => $rel,
            'title'    => basename($rel),
            'alt'      => basename($rel),
            'src'      => null,
            'thumb'    => null,
            'bytes'    => null,
            'mtime'    => @filemtime(trash_root($c) . '/' . $rel) ?: null,
            'trash'    => true,
            'purgeIn'  => trash_purge_in($c, (int) @filemtime(trash_root($c) . '/' . $rel)),
        ];
    }
    return ['ok' => true, 'cwd' => '_trash', 'dirs' => [], 'results' => $items];
}

/** Move a trashed file (with its thumb/poster) back into uploads. */
function restore_file(array $c): array
{
    require_perm($c, 'delete');   // restoring and purging are trash/delete operations
    $b = json_input();
    if (($b['type'] ?? '') === 'dir') return restore_trash_dir($c, (string) ($b['path'] ?? ''));
    $dir = safe_dir($b['dir'] ?? '');
    $file = safe_name($b['file'] ?? '');
    $src = trash_root($c) . ($dir ? '/' . $dir : '') . '/' . $file;
    if (!is_file($src)) fail('Not in trash');

    $destRoot = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($destRoot) && !@mkdir($destRoot, 0775, true)) fail('Could not create folder');
    $name = pathinfo($file, PATHINFO_FILENAME);
    $ext = pathinfo($file, PATHINFO_EXTENSION);
    $final = $file;
    $i = 1;
    while (file_exists($destRoot . '/' . $final)) {
        $final = $name . '-' . (++$i) . '.' . $ext;
    }
    if (!@rename($src, $destRoot . '/' . $final)) fail('Restore failed');
    // the <base>.fm.json sidecar follows the file back out of the trash
    @rename(fm_meta_abs($src), fm_meta_abs($destRoot . '/' . $final));
    st_move($c, trash_name($c) . ($dir ? '/' . $dir : '') . '/' . $file, ($dir ? $dir . '/' : '') . $final);
    log_action($c, 'restore', $final, $dir);
    webhook_fire($c, ['event' => 'restore', 'file' => $final, 'dir' => $dir]);

    $tSrc = trash_root($c) . '/thumbs/' . ($dir ? $dir . '/' : '') . $file;
    if (is_file($tSrc)) {
        $tDest = upload_dir($c) . '/' . thumb_rel(($dir ? $dir . '/' : '') . $final);
        if (!is_dir(dirname($tDest)) && !@mkdir(dirname($tDest), 0775, true)) {}
        @rename($tSrc, $tDest);
    }
    $posterSrc = trash_root($c) . ($dir ? '/' . $dir : '') . '/' . $name . '.jpg';
    if (is_file($posterSrc)) {
        @rename($posterSrc, $destRoot . '/' . pathinfo($final, PATHINFO_FILENAME) . '.jpg');
    }
    return ['ok' => true, 'result' => local_asset($c, ($dir ? $dir . '/' : '') . $final)];
}

/* move a trashed (empty) folder back into uploads, keeping its mirrored
   path; the final component is deduped like a fresh folder */
function restore_trash_dir(array $c, string $relInTrash): array
{
    $rel = ltrim(str_replace('\\', '/', $relInTrash), '/');
    $rel = rtrim($rel, '/');
    if ($rel === '' || str_contains($rel, '..') || str_starts_with($rel, 'thumbs/')) fail('Not in trash');
    $src = trash_root($c) . '/' . $rel;
    $rootReal = realpath(trash_root($c));
    $srcReal = realpath($src);
    if (!$rootReal || !$srcReal || !str_starts_with($srcReal, $rootReal . DIRECTORY_SEPARATOR) || !is_dir($srcReal)) {
        fail('Not in trash');
    }
    $name = basename($rel);
    $parentRel = ltrim(substr($rel, 0, -strlen($name)), '/');   // mirrored parent path
    $destRoot = upload_dir($c) . ($parentRel ? '/' . $parentRel : '');
    if (!is_dir($destRoot) && !@mkdir($destRoot, 0775, true)) fail('Could not create folder');
    $final = $name;
    $i = 1;
    while (file_exists($destRoot . '/' . $final)) {
        $final = $name . '-' . (++$i);
    }
    if (!@rename($srcReal, $destRoot . '/' . $final)) fail('Restore failed');
    $newRel = ($parentRel ? $parentRel . '/' : '') . $final;
    // the mirrored (empty) thumbs folder, if any, is not needed
    $t = trash_root($c) . '/thumbs/' . $rel;
    if (is_dir($t)) rm_rf($t);
    return ['ok' => true, 'result' => ['type' => 'dir', 'provider' => 'local',
        'dir' => $parentRel, 'name' => $final, 'title' => $final, 'filename' => $final]];
}

/* recursive delete used by folder purge / empty trash */
function rm_rf(string $path): void
{
    if (!is_dir($path)) { @unlink($path); return; }
    foreach (scandir($path) ?: [] as $f) {
        if ($f === '.' || $f === '..') continue;
        rm_rf($path . '/' . $f);
    }
    @rmdir($path);
}

/** Permanently delete one trashed file (plus thumb and poster). */
function purge_file(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    if (($b['type'] ?? '') === 'dir') {
        $rel = ltrim(str_replace('\\', '/', (string) ($b['path'] ?? '')), '/');
        if ($rel === '' || str_contains($rel, '..') || str_starts_with($rel, 'thumbs/')) fail('Not in trash');
        $path = trash_root($c) . '/' . rtrim($rel, '/');
        $rootReal = realpath(trash_root($c));
        $real = realpath($path);
        if (!$rootReal || !$real || !str_starts_with($real, $rootReal . DIRECTORY_SEPARATOR) || !is_dir($real)) {
            fail('Not in trash');
        }
        rm_rf($real);
        return ['ok' => true];
    }
    $dir = safe_dir($b['dir'] ?? '');
    $file = safe_name($b['file'] ?? '');
    $base = trash_root($c) . ($dir ? '/' . $dir : '');
    $path = $base . '/' . $file;
    $rootReal = realpath(trash_root($c));
    $real = realpath($path);
    if (!$rootReal || !$real || !str_starts_with($real, $rootReal . DIRECTORY_SEPARATOR) || !is_file($real)) {
        fail('Not in trash');
    }
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (!@unlink($real)) fail('Delete failed');
    $t = trash_root($c) . '/thumbs/' . ($dir ? $dir . '/' : '') . $file;
    if (is_file($t)) @unlink($t);
    if (in_array($ext, video_ext(), true)) {
        $poster = $base . '/' . pathinfo($file, PATHINFO_FILENAME) . '.jpg';
        if (is_file($poster)) @unlink($poster);
    }
    // purging the image removes its annotation layer for good
    $svg = $base . '/' . preg_replace('/-annotated$/', '', pathinfo($file, PATHINFO_FILENAME)) . '.fm.svg';
    if (is_file($svg)) @unlink($svg);
    st_delete($c, trash_name($c) . ($dir ? '/' . $dir : '') . '/' . $file);
    log_action($c, 'purge', $file, $dir);
    return ['ok' => true];
}

/** Permanently delete everything in the trash. */
function empty_trash(array $c): array
{
    require_perm($c, 'delete');
    $root = trash_root($c);
    if (!is_dir($root)) return ['ok' => true, 'count' => 0];
    $n = 0;
    try {
        $it = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
            RecursiveIteratorIterator::CHILD_FIRST
        );
        $thumbs = $root . '/thumbs/';
        foreach ($it as $f) {
            if ($f->isFile()) {
                @unlink($f->getPathname());
                if (!str_starts_with($f->getPathname(), $thumbs)) $n++;
            }
            elseif ($f->isDir()) {
                @rmdir($f->getPathname());
                $n++;   // trashed empty folders count as items too
            }
        }
    } catch (Throwable $e) {}
    log_action($c, 'empty_trash', '', '', ['n' => $n]);
    return ['ok' => true, 'count' => $n];
}

/* ---------- cross-folder search ---------- */

/** Recursive filename search across the uploads tree (previews/trash excluded). */
function search_files(array $c): array
{
    $q = trim((string) ($_GET['q'] ?? ''));
    /* v3.69: an empty query is fine when a filter narrows the search —
       the colour chips (and any other filter) can run on their own */
    $anyFilter = (($_GET['type'] ?? '') !== '' || ($_GET['min'] ?? '') !== '' || ($_GET['max'] ?? '') !== '' ||
                  ($_GET['newer'] ?? '') !== '' || ($_GET['older'] ?? '') !== '' ||
                  ($_GET['from'] ?? '') !== '' || ($_GET['to'] ?? '') !== '' ||
                  ($_GET['colors'] ?? '') !== '' || ($_GET['body'] ?? '') === '1');
    if ($q === '' && !$anyFilter) fail('Missing query');
    /* optional filters: type (image|video|audio|file), min/max bytes,
       newer/older (days relative to now), from/to (YYYY-MM-DD window),
       body=1 also matches text file CONTENTS (case-insensitive, size-capped) */
    $fType = strtolower((string) ($_GET['type'] ?? ''));
    if ($fType !== '' && !in_array($fType, ['image', 'video', 'audio', 'file'], true)) $fType = '';
    $fMin = (int) ($_GET['min'] ?? 0);
    $fMax = (int) ($_GET['max'] ?? 0);
    $fNewer = (int) ($_GET['newer'] ?? 0);
    $fOlder = (int) ($_GET['older'] ?? 0);
    $fBody = (($_GET['body'] ?? '') === '1');
    $fFrom = (string) ($_GET['from'] ?? '');
    $fTo = (string) ($_GET['to'] ?? '');
    /* v3.70: folder scope — &dir=<path>&sub=1 limits the search to that
       folder's subtree (sub=0: the one folder level only). A malformed
       scope soft-fails to an empty result set (no error). */
    $rawDir = trim(str_replace('\\', '/', (string) ($_GET['dir'] ?? '')), '/');
    $fDir = '';
    if ($rawDir !== '' && !preg_match('(\.\.|[<>:"|?*\x00])', $rawDir) && preg_match('/^[\w\/-]+$/', $rawDir)) {
        $fDir = $rawDir;
    } elseif ($rawDir !== '') {
        return ['ok' => true, 'cwd' => $rawDir, 'dirs' => [], 'results' => []];
    }
    $fSub = ($_GET['sub'] ?? '1') !== '0';
    /* v3.69: colour filter — comma-separated palette names; a file hits
       when any of its recorded upload colours is in the list */
    $fColors = [];
    foreach (explode(',', (string) ($_GET['colors'] ?? '')) as $c1) {
        $c1 = strtolower(trim($c1));
        if ($c1 !== '' && in_array($c1, color_palette(), true)) $fColors[$c1] = true;
    }
    $tsFrom = null;
    $tsTo = null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $fFrom)) $tsFrom = strtotime($fFrom . ' 00:00:00');
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $fTo)) $tsTo = strtotime($fTo . ' 23:59:59');
    $root = upload_dir($c);
    $out = [];
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
            $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $p = $f->getPathname();
                if (strpos($p, $thumbs) !== false || strpos($p, $trash) !== false) continue;
                if (is_ann_svg($f->getFilename()) || is_fm_meta($f->getFilename())) continue;
                $ext = strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION));
                if (!in_array($ext, allowed_ext(), true)) continue;
                if (pub_future($p)) continue;   // v3.77 scheduled publishing
                /* v3.70: folder scope — skip everything outside the subtree */
                if ($fDir !== '') {
                    $pdir = ltrim(str_replace('\\', '/', substr($f->getPath(), strlen($root))), '/');
                    if ($fSub) {
                        if ($pdir !== $fDir && !str_starts_with($pdir, $fDir . '/')) continue;
                    } elseif ($pdir !== $fDir) {
                        continue;
                    }
                }
                $mt = (int) @filemtime($p);
                if ($tsFrom !== false && $tsFrom !== null && $mt < $tsFrom) continue;
                if ($tsTo !== false && $tsTo !== null && $mt > $tsTo) continue;
                $nameHit = stripos($f->getFilename(), $q) !== false;
                $hit = null;
                if (!$nameHit && $fBody) {
                    $hit = body_match($p, $ext, $q);
                    if ($hit === null) continue;   // no content match either
                } elseif (!$nameHit) {
                    continue;
                }
                if ($fType !== '') {
                    $k = in_array($ext, image_ext(), true) ? 'image'
                        : (in_array($ext, video_ext(), true) ? 'video'
                        : (in_array($ext, audio_ext(), true) ? 'audio' : 'file'));
                    if ($k !== $fType) continue;
                }
                $sz = (int) @filesize($p);
                if ($fMin > 0 && $sz < $fMin) continue;
                if ($fMax > 0 && $sz > $fMax) continue;
                $age = max(0, time() - $mt);
                if ($fNewer > 0 && $age > $fNewer * 86400) continue;
                if ($fOlder > 0 && $age <= $fOlder * 86400) continue;
                if ($fColors) {
                    $m2 = json_decode((string) @file_get_contents(fm_meta_abs($p)), true);
                    $cc = (is_array($m2) && is_array($m2['cc'] ?? null)) ? $m2['cc'] : [];
                    $hit2 = false;
                    foreach ($cc as $cc1) {
                        if (is_string($cc1) && isset($fColors[$cc1])) { $hit2 = true; break; }
                    }
                    if (!$hit2) continue;
                }
                $out[] = ['rel' => ltrim(str_replace('\\', '/', substr($p, strlen($root) + 1)), '/'), 'hit' => $hit];
                if (count($out) >= 100) break;
            }
        } catch (Throwable $e) {}
    }
    usort($out, fn (array $a, array $b): int
        => filemtime($root . '/' . $b['rel']) <=> filemtime($root . '/' . $a['rel']));
    return ['ok' => true, 'cwd' => safe_dir($_GET['dir'] ?? ''), 'dirs' => [],
        'results' => array_map(function (array $r) use ($c, $q): array {
            $row = local_asset($c, $r['rel']);
            if ($r['hit'] !== null) $row['hit'] = $r['hit'];
            return $row;
        }, $out)];
}

/** Case-insensitive content match inside a text file; returns a one-line
 *  snippet around the first match, or null. Text-like extensions only,
 *  capped so a huge log can't stall a search. */
function body_match(string $path, string $ext, string $q): ?string
{
    static $scan = null;
    if ($scan === null) {
        $scan = array_merge(
            ['txt', 'md', 'csv', 'json', 'html', 'htm', 'xml', 'css', 'js',
             'eml', 'vcf', 'srt', 'vtt', 'tex'],   // v3.78: more plain-text kinds
            text_ext());
        $scan = array_values(array_unique($scan));
    }
    if ($ext === 'pdf') {
        /* v3.77: best-effort PDF text extraction feeds the body search too */
        $txt = pdf_text($path);
        if ($txt === '') return null;
    } elseif (in_array($ext, ['docx', 'pptx', 'xlsx', 'odt', 'ods', 'odp', 'epub'], true)) {
        /* v3.78: office documents (Word/Excel/PowerPoint, LibreOffice,
           OpenOffice, EPUB) — the XML inside their ZIP is turned to text */
        $txt = zip_doc_text($path, $ext);
        if ($txt === '') return null;
    } elseif ($ext === 'rtf' || $ext === 'doc') {
        /* v3.78: rich-text and legacy Word — sniffed, the extension lies */
        $txt = raw_doc_text($path);
        if ($txt === '') return null;
    } else {
        if (!in_array($ext, $scan, true)) return null;
        $sz = (int) @filesize($path);
        if ($sz <= 0 || $sz > 524288) return null;
        $txt = @file_get_contents($path);
        if ($txt === false || $txt === '') return null;
        if (str_starts_with((string) $txt, '{\\rtf')) {
            /* a text-scanned file can still be an RTF saved without an
               extension — v3.78 parses the markup instead of matching it */
            $txt = rtf_text((string) $txt);
            if ($txt === '') return null;
        }
    }
    if (!mb_check_encoding($txt, 'UTF-8')) $txt = mb_convert_encoding($txt, 'UTF-8', 'ISO-8859-1');
    $pos = stripos($txt, $q);
    if ($pos === false) return null;
    $lineStart = strrpos(substr($txt, 0, $pos + 1), "\n");
    $lineStart = $lineStart === false ? 0 : $lineStart + 1;
    $nl = strpos($txt, "\n", $lineStart);
    $line = substr($txt, $lineStart, ($nl === false ? strlen($txt) : $nl) - $lineStart);
    $line = trim(preg_replace('/\s+/', ' ', $line));
    if (mb_strlen($line) > 140) {
        $lp = stripos($line, $q);
        $s = max(0, min($lp - 50, mb_strlen($line) - 140));
        $line = ($s > 0 ? '\u{2026}' : '') . mb_substr($line, $s, 140) . ($s + 140 < mb_strlen($line) ? '\u{2026}' : '');
    }
    return $line;
}

/* ---------- import stock images into uploads ---------- */

/** Download a stock-provider image (whitelisted CDN hosts) into uploads. */
function import_file(array $c): array
{
    require_perm($c, 'upload');   // importing a stock image creates a file
    $b = json_input();
    $service = (string) ($b['service'] ?? '');
    $url = trim((string) ($b['url'] ?? ''));
    $suffix = ['unsplash' => 'unsplash.com', 'pixabay' => 'pixabay.com',
                  'commons' => 'upload.wikimedia.org'][$service] ?? null;
    if (!$suffix && $service !== 'url' && $service !== 'google') fail('Unknown service');
    $p = parse_url($url);
    $host = strtolower((string) ($p['host'] ?? ''));
    $scheme = (string) ($p['scheme'] ?? '');
    if ($service === 'url') {
        // arbitrary-URL imports are opt-in (config 'import_url') — SSRF caution;
        // plain http is only ever allowed for loopback hosts (local dev/tests)
        if (!$c['import_url']) fail('Arbitrary URL imports are disabled (set \'import_url\' => true)');
        $loopback = in_array($host, ['127.0.0.1', 'localhost', '[::1]', '::1'], true);
        if ($host === '' || ($scheme !== 'https' && !($loopback && $scheme === 'http'))) {
            fail('URL not allowed');
        }
    } elseif ($service === 'google') {
        // image URLs come from the Google Custom Search response (not user
        // input) — gate is https + a resolvable host, like the 'url' path
        if (($p['scheme'] ?? '') !== 'https' || $host === '') fail('URL not allowed');
    } else {
        if (($p['scheme'] ?? '') !== 'https' || $host === ''
            || ($host !== $suffix && !str_ends_with($host, '.' . $suffix))) {
            fail('URL not allowed for this service');
        }
    }

    $bin = http_get($url, [], 30);
    if (strlen($bin) > 30 * 1048576) fail('Image too large to import');
    if (@imagecreatefromstring($bin) === false) fail('Not a valid image');

    $pathPart = (string) ($p['path'] ?? '');
    $ext = strtolower(pathinfo($pathPart, PATHINFO_EXTENSION));
    if (!in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'], true)) $ext = 'jpg';
    $name = preg_replace('/[^A-Za-z0-9._-]/', '_', pathinfo($pathPart, PATHINFO_FILENAME)) ?: 'photo';
    if (preg_match('/^[._-]+$/', $name)) $name = 'photo';

    $dir = safe_dir($b['dir'] ?? '');
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($base) && !@mkdir($base, 0775, true)) fail('Could not create folder');
    $final = $name . '.' . $ext;
    $i = 1;
    while (file_exists($base . '/' . $final)) {
        $final = $name . '-' . (++$i) . '.' . $ext;
    }
    if (!@file_put_contents($base . '/' . $final, $bin, LOCK_EX)) fail('Could not save file');
    @chmod($base . '/' . $final, 0664);

    $rel = ($dir ? $dir . '/' : '') . $final;
    maybe_resize($c, $base . '/' . $final, $ext);
    apply_watermark($c, $base . '/' . $final, $ext);   // imports are uploads too
    make_thumb($c, $base . '/' . $final, $rel);
    st_put($c, $rel, $base . '/' . $final);
    log_action($c, 'import', $final, $dir);
    webhook_fire($c, ['event' => 'upload', 'file' => $rel, 'via' => 'url',
        'bytes' => (int) @filesize($base . '/' . $final), 'mime' => '']);
    return ['ok' => true, 'result' => local_asset($c, $rel)];
}

function save_thumb(array $c): array
{
    require_perm($c, 'upload');   // saving a video poster writes into uploads
    $b = json_input();
    $dir = safe_dir($b['dir'] ?? '');
    $path = resolve_file($c, $b['file'] ?? '', $dir);
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if (!in_array($ext, video_ext(), true)) fail('Not a video');

    $data = (string) ($b['data'] ?? '');
    if (!preg_match('/^data:image\/jpeg;base64,/', $data)) fail('Expected JPEG data URL');
    $bin = base64_decode(substr($data, strlen('data:image/jpeg;base64,')), true);
    if ($bin === false || strlen($bin) > 512 * 1024) fail('Bad thumbnail data');
    if (@imagecreatefromstring($bin) === false) fail('Bad thumbnail data');
    $dur = (float) ($b['dur'] ?? 0);
    if ($dur < 0.05 || $dur > 86400) $dur = 0;

    $poster = dirname($path) . '/' . pathinfo($path, PATHINFO_FILENAME) . '.jpg';
    if (!file_put_contents($poster, $bin, LOCK_EX)) fail('Could not save thumbnail');
    @chmod($poster, 0664);

    /* the browser knows the real duration — keep it in a sidecar so video
       cards can show it without an ffmpeg probe server-side */
    $meta = dirname($path) . '/' . pathinfo($path, PATHINFO_FILENAME) . '.fm.json';
    if ($dur > 0) {
        @file_put_contents($meta, json_encode(['duration' => round($dur, 2)]));
        @chmod($meta, 0664);
    } elseif (is_file($meta)) {
        @unlink($meta);
    }

    $rel = ($dir ? $dir . '/' : '') . pathinfo($path, PATHINFO_FILENAME) . '.jpg';
    return ['ok' => true, 'thumb' => base_url($c) . '/' . rawurlencode($rel)];
}

/* ---------- signed, expiring download links ---------- */

/** Stable per-install secret: config 'secret' when set, else derived from
 *  the configuration itself (the config array is immutable per install). */
function fm_secret(array $c): string
{
    $s = (string) ($c['secret'] ?? '');
    return $s !== '' ? $s : hash('sha256', 'aurorafm-secret|' . serialize($c));
}

/** HMAC for a signed download: "$dir/$file" + expiry, hex. */
function link_sig(string $dir, string $file, int $exp): string
{
    return hash_hmac('sha256', $dir . '/' . $file . '|' . $exp, fm_secret($GLOBALS['config']));
}

/** v3.73: HMAC for a signed FOLDER share: the shared dir + expiry, hex.
 *  The landing page mints per-file download links itself (the server
 *  holds the secret), so one folder signature covers a browsable tree. */
function dir_sig(string $dir, int $exp): string
{
    return hash_hmac('sha256', 'dir|' . $dir . '|' . $exp, fm_secret($GLOBALS['config']));
}

/** When an expiry param is present the request must carry a valid,
 *  unexpired signature — that is how expiring links keep working after
 *  the share dialog is long gone. No exp param: legacy behavior. */
function verify_link_sig(array $c): void
{
    if (!isset($_GET['exp'])) return;
    $exp = (int) $_GET['exp'];
    if ($exp < time() || !hash_equals(link_sig(safe_dir($_GET['dir'] ?? ''),
            basename((string) ($_GET['file'] ?? '')), $exp), (string) ($_GET['sig'] ?? ''))) {
        rate_fail($c);   // guessing expiry/signature pairs counts toward the lockout
        fail('This link has expired or is invalid', 403);
    }
    /* a link revoked in the Shared-links manager is dead even though its
       signature is still cryptographically valid */
    $key = safe_dir($_GET['dir'] ?? '') . '|' . basename((string) ($_GET['file'] ?? '')) . '|' . $exp;
    if (isset(share_revoked($c)[$key])) fail('This link has been revoked', 403);
}

/** POST JSON {files:[{file,dir}], hours} — returns signed, expiring
 *  download URLs the recipient may use without any manager access. */
function share_files(array $c): array
{
    $b = json_input();
    $hours = max(1, min(720, (int) ($b['hours'] ?? 24)));
    /* v3.67 optional share password: trim, cap the length — only its hash
       is ever stored; leave empty for the legacy passwordless link */
    $pass = isset($b['pass']) ? trim((string) $b['pass']) : '';
    if (strlen($pass) > 100) fail('Password too long (max 100 characters)');
    $list = $b['files'] ?? (isset($b['file']) ? [['file' => $b['file'], 'dir' => $b['dir'] ?? '']] : []);
    if (!is_array($list) || !$list || count($list) > 200) fail('Nothing to share');
    $exp = time() + $hours * 3600;
    $urls = [];
    foreach ($list as $i => $f) {
        if (!is_array($f)) fail('Invalid share request');
        $file = basename((string) ($f['file'] ?? ''));
        $dir = safe_dir((string) ($f['dir'] ?? ''));
        if ($file === '' || preg_match('/^[._-]+$/', $file)) fail('Invalid file');
        $root = realpath(upload_dir($c));
        $real = realpath(upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $file);
        if (!$root || !$real || !str_starts_with($real, $root . DIRECTORY_SEPARATOR) || !is_file($real)) {
            fail('File not found');
        }
        $base = preg_replace('/[?&]+$/', '', (string) ($_SERVER['SCRIPT_NAME'] ?? '/fm.php'));
        $urls[] = $base . '?action=download&file=' . rawurlencode($file)
            . '&dir=' . rawurlencode($dir) . '&exp=' . $exp
            . '&sig=' . link_sig($dir, $file, $exp);
        /* v3.67 optional share password: only its hash goes into the share
           log — the password itself never appears in any URL; the download
           endpoint looks the record up by dir|file|exp */
        share_log_add($c, $dir, $file, $exp, $pass);
        log_action($c, 'share', $file, $dir);
        webhook_fire($c, ['event' => 'share', 'file' => $file, 'dir' => $dir, 'exp' => $exp]);
    }
    return ['ok' => true, 'urls' => $urls, 'expires' => $exp];
}

/** v3.73: POST JSON {dir, hours, pass?} — creates a browsable share of a
 *  whole folder: the returned landing URL opens a plain page that lists
 *  the folder (and its subfolders) with per-file download links minted
 *  server-side. The share log carries the folder flag. */
function share_folder(array $c): array
{
    $b = json_input();
    $hours = max(1, min(720, (int) ($b['hours'] ?? 24)));
    $pass = isset($b['pass']) ? trim((string) $b['pass']) : '';
    if (strlen($pass) > 100) fail('Password too long (max 100 characters)');
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $root = realpath(upload_dir($c));
    $real = realpath(upload_dir($c) . ($dir ? '/' . $dir : ''));
    /* the uploads root itself is a shareable folder too ($dir === '') */
    if (!$root || !$real || (!str_starts_with($real, $root . DIRECTORY_SEPARATOR) && $real !== $root) || !is_dir($real)) {
        fail('Folder not found');
    }
    $exp = time() + $hours * 3600;
    if (!is_dir(upload_dir($c))) return ['ok' => true];
    $recs = share_log_read($c);
    $rec = ['dir' => $dir, 'folder' => 1, 'exp' => $exp, 'ts' => time()];
    if ($pass !== '') $rec['ph'] = password_hash($pass, PASSWORD_DEFAULT);
    $recs[] = $rec;
    $now = time();
    $recs = array_values(array_filter($recs, function ($r) use ($now) {
        return is_array($r) && ($r['exp'] ?? 0) > $now;   // drop stale records
    }));
    if (count($recs) > 500) $recs = array_slice($recs, -500);
    share_log_write($c, $recs);
    log_action($c, 'share', basename($dir) !== '' ? basename($dir) : '(root)', $dir);
    webhook_fire($c, ['event' => 'share', 'folder' => 1, 'dir' => $dir, 'exp' => $exp]);
    $base = preg_replace('/[?&]+$/', '', (string) ($_SERVER['SCRIPT_NAME'] ?? '/fm.php'));
    return ['ok' => true,
        'landing' => $base . '?action=landing&dir=' . rawurlencode($dir)
            . '&exp=' . $exp . '&sig=' . dir_sig($dir, $exp),
        'expires' => $exp];
}

/** v3.73: GET ?action=landing&dir=&exp=&sig=[&file=&][&p=] — the public
 *  landing page for a share: a single file (file param) or a browsable
 *  folder listing. Signed like the download links; the share password
 *  gate applies; page chrome is intentionally dependency-free. */
function share_landing(array $c): void
{
    $exp = (int) ($_GET['exp'] ?? 0);
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $file = isset($_GET['file']) ? basename((string) ($_GET['file'] ?? '')) : '';
    $root = realpath(upload_dir($c));
    $real = realpath(upload_dir($c) . ($dir ? '/' . $dir : '') . ($file !== '' ? '/' . $file : ''));
    $okPath = $root && $real && (str_starts_with($real, $root . DIRECTORY_SEPARATOR) || $real === $root);
    if ($exp <= 0 || $exp < time() || !$okPath) {
        rate_fail($c);   // guessing expiry/signature pairs counts toward the lockout
        fail('This link has expired or is invalid', 403);
    }
    if ($file !== '') {
        if (!is_file($real)
            || !hash_equals(link_sig($dir, $file, $exp), (string) ($_GET['sig'] ?? ''))) {
            rate_fail($c);
            fail('This link has expired or is invalid', 403);
        }
    } else {
        if (!is_dir($real)
            || !hash_equals(dir_sig($dir, $exp), (string) ($_GET['sig'] ?? ''))) {
            rate_fail($c);
            fail('This link has expired or is invalid', 403);
        }
        /* a revoked folder share kills its landing (and every sub-page) */
        if (isset(share_revoked($c)[$dir . '||' . $exp])) fail('This link has been revoked', 403);
    }
    enforce_share_pass($c, $dir, $file, $exp);   // v3.67 share password
    share_hit($c, $dir, $file, $exp);

    $base = preg_replace('/[?&]+$/', '', (string) ($_SERVER['SCRIPT_NAME'] ?? '/fm.php'));
    $p = (string) ($_GET['p'] ?? '');
    $passQ = $p !== '' ? '&p=' . rawurlencode($p) : '';
    $esc = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    $rows = '';
    $total = 0;
    $count = 0;
    if ($file !== '') {
        $sz = (int) @filesize($real);
        $total = $sz;
        $count = 1;
        $dl = $base . '?action=download&file=' . rawurlencode($file) . '&dir=' . rawurlencode($dir)
            . '&exp=' . $exp . '&sig=' . link_sig($dir, $file, $exp) . $passQ;
        $isImg = in_array(strtolower(pathinfo($file, PATHINFO_EXTENSION)), image_ext(), true);
        $prev = $isImg ? '<img class="lp-prev" src="' . $esc($dl) . '" alt="' . $esc($file) . '">' : '';
        $rows = '<div class="lp-card">' . $prev
            . '<div class="lp-filerow"><span class="lp-name">' . $esc($file) . '</span>'
            . '<span class="lp-size">' . number_format($sz / 1024, $sz < 10240 ? 1 : 0) . ' KB</span>'
            . '<a class="lp-btn" href="' . $esc($dl) . '" download>Download</a></div></div>';
    } else {
        /* browsable folder: subfolders first, then the files */
        $dirs = [];
        $files = [];
        $it = @scandir($real);
        if (is_array($it)) {
            foreach ($it as $name) {
                if ($name === '.' || $name === '..' || $name[0] === '.') continue;
                if (is_ann_svg($name) || is_fm_meta($name)) continue;
                /* internal dirs stay out of the shared listing */
                if ($dir === '' && ($name === $c['thumbs_dir'] || $name === trash_name($c))) continue;
                $sub = $dir === '' ? $name : $dir . '/' . $name;
                $path = $real . DIRECTORY_SEPARATOR . $name;
                if (is_dir($path)) {
                    $dirs[] = ['name' => $name, 'href' => $base . '?action=landing&dir=' . rawurlencode($sub)
                        . '&exp=' . $exp . '&sig=' . dir_sig($sub, $exp) . $passQ];
                } elseif (is_file($path)) {
                    if (pub_future($path)) continue;   // v3.77 scheduled publishing: hidden until its date
                    $sz = (int) @filesize($path);
                    $total += $sz;
                    $count++;
                    $files[] = ['name' => $name, 'size' => $sz, 'mtime' => (int) @filemtime($path),
                        'href' => $base . '?action=download&file=' . rawurlencode($name) . '&dir=' . rawurlencode($dir)
                            . '&exp=' . $exp . '&sig=' . link_sig($dir, $name, $exp) . $passQ];
                }
            }
        }
        usort($dirs, fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));
        usort($files, fn (array $a, array $b): int => strcasecmp($a['name'], $b['name']));
        /* breadcrumbs down the shared subtree (each level gets its own signature) */
        if ($dir !== '') {
            $segs = explode('/', $dir);
            $walk = '';
            $crumbs = '<a class="lp-crumb" href="' . $esc($base . '?action=landing&dir=&exp=' . $exp . '&sig=' . dir_sig('', $exp) . $passQ) . '">Shared</a>';
            foreach ($segs as $seg) {
                $walk = $walk === '' ? $seg : $walk . '/' . $seg;
                $crumbs .= ' / <a class="lp-crumb" href="' . $esc($base . '?action=landing&dir=' . rawurlencode($walk)
                    . '&exp=' . $exp . '&sig=' . dir_sig($walk, $exp) . $passQ) . '">' . $esc($seg) . '</a>';
            }
            $rows .= '<p class="lp-crumbs">' . $crumbs . '</p>';
        }
        $rows .= '<div class="lp-list">';
        foreach ($dirs as $d2) {
            $rows .= '<div class="lp-row lp-dir"><a class="lp-fname" href="' . $esc($d2['href']) . '">' . $esc($d2['name']) . '</a>'
                . '<span class="lp-meta">Folder</span></div>';
        }
        foreach ($files as $f2) {
            $rows .= '<div class="lp-row"><a class="lp-fname" href="' . $esc($f2['href']) . '" download>' . $esc($f2['name']) . '</a>'
                . '<span class="lp-meta">' . number_format($f2['size'] / 1024, $f2['size'] < 10240 ? 1 : 0) . ' KB · '
                . date('Y-m-d', $f2['mtime']) . '</span></div>';
        }
        $rows .= '</div>';
        if (!$count) $rows .= '<p class="lp-empty">This folder is empty.</p>';
    }
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: no-store');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>', $esc($file !== '' ? $file : ($dir !== '' ? basename($dir) : 'Shared files')), '</title><style>',
        'body{font:14px/1.5 system-ui,sans-serif;margin:0;min-height:100vh;background:#f2f3f5;color:#24292f}',
        '.wrap{max-width:680px;margin:0 auto;padding:28px 16px 48px}',
        'h1{font-size:18px;margin:0 0 4px}.lp-sub{color:#66707d;font-size:12.5px;margin:0 0 18px}',
        '.lp-card{background:#fff;border:1px solid #d8dce2;border-radius:12px;padding:18px;margin-bottom:14px}',
        '.lp-prev{max-width:100%;max-height:60vh;border-radius:8px;display:block;margin:0 auto 12px}',
        '.lp-filerow{display:flex;align-items:center;gap:12px;flex-wrap:wrap}',
        '.lp-name{font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.lp-size{color:#66707d;font-size:12.5px;white-space:nowrap}',
        '.lp-btn{padding:8px 14px;border-radius:8px;background:#111;color:#fff;text-decoration:none;font-size:13px;white-space:nowrap}',
        '.lp-crumbs{font-size:12.5px;margin:0 0 10px}.lp-crumbs a{color:#24292f;text-decoration:none}',
        '.lp-crumbs a:hover{text-decoration:underline}',
        '.lp-list{background:#fff;border:1px solid #d8dce2;border-radius:12px;overflow:hidden}',
        '.lp-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid #eceef1}',
        '.lp-row:last-child{border-bottom:0}.lp-dir{background:#fafbfc}',
        '.lp-fname{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#24292f;text-decoration:none}',
        '.lp-fname:hover{text-decoration:underline}.lp-meta{color:#66707d;font-size:12px;white-space:nowrap}',
        '.lp-empty{color:#66707d;padding:18px 14px;background:#fff;border:1px solid #d8dce2;border-radius:12px}',
        '</style></head><body><div class="wrap">',
        '<h1>', $esc($file !== '' ? $file : ($dir !== '' ? basename($dir) : 'Shared files')), '</h1>',
        '<p class="lp-sub">', ($count === 1 ? '1 file' : $count . ' files'), ' · ',
        number_format($total / 1024, $total < 10240 ? 1 : 0), ' KB · valid until ',
        date('Y-m-d H:i', $exp), ' (UTC', date('P', $exp), ')</p>',
        $rows,
        '</div></body></html>';
    exit;
}

/** v3.67: the share password gate. A record created with a password
 *  stores its hash plus a public share key; a download URL carrying
 *  that key opens only when the ?p= parameter hash-verifies. Anything
 *  else gets a small self-submitting password form (browser clicks),
 *  and wrong guesses count toward the rate-limit lockout. */
function enforce_share_pass(array $c, string $dir, string $file, int $exp): void
{
    $ph = null;
    foreach (share_log_read($c) as $r) {
        if (is_array($r) && ($r['dir'] ?? '') === $dir && ($r['file'] ?? '') === $file
            && (int) ($r['exp'] ?? 0) === $exp && !empty($r['ph'])) {
            $ph = (string) $r['ph'];
            break;
        }
    }
    if ($ph === null) return;   // this share has no password
    $p = (string) ($_GET['p'] ?? '');
    if ($p !== '' && password_verify($p, $ph)) return;
    if ($p !== '') rate_fail($c);   // a wrong guess buys the sender time
    $self = (string) ($_SERVER['REQUEST_URI'] ?? '?');
    $self = preg_replace('/[&?]p=[^&]*/', '', $self);
    $esc = function (string $s): string { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); };
    header('Content-Type: text/html; charset=UTF-8');
    header('Cache-Control: no-store');
    http_response_code($p === '' ? 200 : 403);
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width,initial-scale=1">',
        '<title>Protected download</title><style>',
        'body{font:14px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f2f3f5;color:#222}',
        'form{background:#fff;border:1px solid #d8dbe0;border-radius:12px;padding:24px;width:min(340px,92vw)}',
        'h1{font-size:16px;margin:0 0 10px}p{margin:0 0 14px;color:#666;font-size:12px}',
        'input{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #d8dbe0;border-radius:8px;font:inherit;margin-bottom:12px}',
        'button{width:100%;padding:9px 12px;border:0;border-radius:8px;background:#111;color:#fff;font:inherit;cursor:pointer}',
        '.err{color:#b3261e;margin:-6px 0 10px}',
        '</style></head><body><form method="get" action="', $esc(strtok($self, '?')) , '">';
    foreach ($_GET as $gk => $gv) {
        if ($gk === 'p') continue;
        if (is_string($gv)) echo '<input type="hidden" name="', $esc($gk), '" value="', $esc($gv), '">';
    }
    echo '<h1>This download is password protected</h1>',
        '<p>Ask the sender for the password and enter it below — it is separate from the link.</p>',
        ($p !== '' ? '<p class="err">Wrong password — try again.</p>' : ''),
        '<input type="password" name="p" autofocus autocomplete="off" required>',
        '<button type="submit">Open download</button></form></body></html>';
    exit;
}

/** Path of a hidden JSON sidecar in the uploads root. */
function share_log_path(array $c): string
{
    return upload_dir($c) . '/.fm-sharelog.json';
}

function share_log_read(array $c): array
{
    $p = share_log_path($c);
    $d = @json_decode((string) @file_get_contents($p), true);
    return is_array($d) ? $d : [];
}

function share_log_write(array $c, array $recs): void
{
    @file_put_contents(share_log_path($c), json_encode(array_values($recs)), LOCK_EX);
}

/** Record an issued link so the Shared-links manager can list and revoke. */
function share_log_add(array $c, string $dir, string $file, int $exp, string $pass = ''): void
{
    if (!is_dir(upload_dir($c))) return;
    $recs = share_log_read($c);
    $rec = ['dir' => $dir, 'file' => $file, 'exp' => $exp, 'ts' => time()];
    /* v3.67: a share password is stored only as its hash */
    if ($pass !== '') $rec['ph'] = password_hash($pass, PASSWORD_DEFAULT);
    $recs[] = $rec;
    $now = time();
    $recs = array_values(array_filter($recs, function ($r) use ($now) {
        return is_array($r) && ($r['exp'] ?? 0) > $now;   // drop stale records
    }));
    if (count($recs) > 500) $recs = array_slice($recs, -500);
    share_log_write($c, $recs);
}

/** v3.70: bump the view counter of the share this download belongs to
 *  (signed expiring links only — manager-internal fetches carry no exp). */
function share_hit(array $c, string $dir, string $file, int $exp): void
{
    if ($exp <= 0 || !is_dir(upload_dir($c))) return;
    $recs = share_log_read($c);
    $hit = false;
    foreach ($recs as $i => $r) {
        if (is_array($r) && ($r['dir'] ?? '') === $dir && ($r['file'] ?? '') === $file
            && (int) ($r['exp'] ?? 0) === $exp) {
            $recs[$i]['hits'] = (int) ($r['hits'] ?? 0) + 1;
            $recs[$i]['last'] = time();
            $hit = true;
            break;
        }
    }
    if ($hit) share_log_write($c, $recs);
}

/** POST {dir,file,exp} — reset a link's view counter. */
function share_reset(array $c): array
{
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $exp = (int) ($b['exp'] ?? 0);
    $recs = share_log_read($c);
    $found = false;
    foreach ($recs as $i => $r) {
        if (is_array($r) && ($r['dir'] ?? '') === $dir && ($r['file'] ?? '') === $file
            && (int) ($r['exp'] ?? 0) === $exp) {
            unset($recs[$i]['hits'], $recs[$i]['last']);
            if (empty($recs[$i])) $recs[$i] = ['dir' => $dir, 'file' => $file, 'exp' => $exp, 'ts' => (int) ($r['ts'] ?? time())];
            $found = true;
            break;
        }
    }
    if (!$found) fail('Unknown share link');
    share_log_write($c, $recs);
    log_action($c, 'share_reset', $file, $dir);
    return ['ok' => true];
}

/** GET — active (unexpired, unrevoked) links for the Shared-links dialog. */
function share_list(array $c): array
{
    $now = time();
    $revoked = share_revoked($c);
    $out = [];
    foreach (share_log_read($c) as $r) {
        if (!is_array($r) || ($r['exp'] ?? 0) <= $now) continue;
        $dir = (string) ($r['dir'] ?? '');
        $file = (string) ($r['file'] ?? '');
        if (isset($revoked[$dir . '|' . $file . '|' . $r['exp']])) continue;
        $base = preg_replace('/[?&]+$/', '', (string) ($_SERVER['SCRIPT_NAME'] ?? '/fm.php'));
        $row = [
            'dir' => $dir, 'file' => $file, 'exp' => (int) $r['exp'], 'ts' => (int) ($r['ts'] ?? 0),
            'pass' => !empty($r['ph']),
            'hits' => (int) ($r['hits'] ?? 0), 'last' => (int) ($r['last'] ?? 0),
            'url' => $base . '?action=download&file=' . rawurlencode($file)
                . '&dir=' . rawurlencode($dir) . '&exp=' . (int) $r['exp']
                . '&sig=' . link_sig($dir, $file, (int) $r['exp']),
            'landing' => $base . '?action=landing&file=' . rawurlencode($file)
                . '&dir=' . rawurlencode($dir) . '&exp=' . (int) $r['exp']
                . '&sig=' . link_sig($dir, $file, (int) $r['exp']),
        ];
        if (!empty($r['folder'])) {
            /* v3.73: a folder share — its link IS the landing page */
            $row['folder'] = 1;
            $row['url'] = $base . '?action=landing&dir=' . rawurlencode($dir)
                . '&exp=' . (int) $r['exp'] . '&sig=' . dir_sig($dir, (int) $r['exp']);
        }
        $out[] = $row;
    }
    usort($out, function ($a, $b) { return $a['exp'] <=> $b['exp']; });
    return ['ok' => true, 'links' => $out];
}

/** Revoked (dir|file|exp) set, persisted in a hidden sidecar. */
function share_revoked(array $c): array
{
    $p = upload_dir($c) . '/.fm-revoked.json';
    $d = @json_decode((string) @file_get_contents($p), true);
    $now = time();
    $out = [];
    if (is_array($d)) {
        foreach ($d as $k) {
            if (is_string($k)) {
                // "dir|file|exp" — prune entries whose expiry has passed
                $exp = 0;
                if (preg_match('/\|(\d+)$/', $k, $m)) $exp = (int) $m[1];
                if ($exp > $now) $out[$k] = true;
            }
        }
    }
    return $out;
}

/** POST {dir,file,exp} — revoke one issued link (verify_link_sig enforces). */
function share_revoke(array $c): array
{
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $file = basename((string) ($b['file'] ?? ''));
    $exp = (int) ($b['exp'] ?? 0);
    if ($exp <= 0 || ($file === '' && empty($b['folder']))) fail('Nothing to revoke');
    if (!is_dir(upload_dir($c))) return ['ok' => true];
    $key = $dir . '|' . $file . '|' . $exp;
    $rev = share_revoked($c);
    $rev[$key] = true;
    $p = upload_dir($c) . '/.fm-revoked.json';
    @file_put_contents($p, json_encode(array_keys($rev)), LOCK_EX);
    // drop the record from the active log too
    $recs = array_values(array_filter(share_log_read($c), function ($r) use ($dir, $file, $exp) {
        return !(is_array($r) && ($r['dir'] ?? '') === $dir && ($r['file'] ?? '') === $file && (int) ($r['exp'] ?? 0) === $exp);
    }));
    share_log_write($c, $recs);
    log_action($c, 'unshare', $file, $dir);
    webhook_fire($c, ['event' => 'unshare', 'file' => $file, 'dir' => $dir, 'exp' => $exp]);
    return ['ok' => true];
}

/* ---------- file request links (v3.68: upload-only share of a folder) ---------- */

function req_log_path(array $c): string
{
    return upload_dir($c) . '/.fm-reqlog.json';
}

function req_log_read(array $c): array
{
    $d = @json_decode((string) @file_get_contents(req_log_path($c)), true);
    return is_array($d) ? $d : [];
}

function req_log_write(array $c, array $recs): void
{
    @file_put_contents(req_log_path($c), json_encode(array_values($recs)), LOCK_EX);
    @chmod(req_log_path($c), 0664);
}

/** HMAC for a request link: "$dir|$exp|$id" — the id makes links with the
 *  same folder+expiry distinguishable and revocable. */
function req_sig(string $dir, int $exp, string $id): string
{
    return hash_hmac('sha256', 'req|' . $dir . '|' . $exp . '|' . $id, fm_secret($GLOBALS['config']));
}

function req_url(array $c, string $dir, int $exp, string $id): string
{
    $base = preg_replace('/[?&]+$/', '', (string) ($_SERVER['SCRIPT_NAME'] ?? '/fm.php'));
    return $base . '?req=' . rawurlencode($id) . '&dir=' . rawurlencode($dir)
        . '&exp=' . $exp . '&sig=' . req_sig($dir, $exp, $id);
}

/** POST {dir, hours} — issue a public, upload-only link for one folder.
 *  hours 0 = no expiry (cap 30 days otherwise). The link never carries
 *  manager access: it can only store new files into that folder. */
function file_request(array $c): array
{
    require_perm($c, 'upload');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $base = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($base)) fail('Folder not found');
    $hours = max(0, min(720, (int) ($b['hours'] ?? 24)));
    $exp = $hours > 0 ? time() + $hours * 3600 : 0;
    $id = bin2hex(random_bytes(6));
    $recs = req_log_read($c);
    $recs[] = ['id' => $id, 'dir' => $dir, 'exp' => $exp, 'ts' => time()];
    req_log_write($c, $recs);
    log_action($c, 'request', $dir, '');
    return ['ok' => true, 'id' => $id, 'expires' => $exp, 'url' => req_url($c, $dir, $exp, $id)];
}

/** GET — the active request links (Shared-links manager). */
function req_list(array $c): array
{
    $now = time();
    $recs = req_log_read($c);
    $live = false;
    $out = [];
    foreach ($recs as $r) {
        if (!is_array($r) || !isset($r['id'])) continue;
        $exp = (int) ($r['exp'] ?? 0);
        if ($exp > 0 && $exp < $now) continue;   // silently drop dead entries
        $live = true;
        $out[] = ['id' => (string) $r['id'], 'dir' => (string) ($r['dir'] ?? ''), 'exp' => $exp,
                  'url' => req_url($c, (string) ($r['dir'] ?? ''), $exp, (string) $r['id'])];
    }
    if ($live && count($out) !== count($recs)) req_log_write($c, $out);
    return ['ok' => true, 'links' => $out];
}

/** POST {id} — revoke one request link; its signature alone no longer
 *  admits anything. */
function req_revoke(array $c): array
{
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    if (!preg_match('/^[0-9a-f]{12}$/', $id)) fail('Nothing to revoke');
    $recs = req_log_read($c);
    $out = [];
    $hit = false;
    $dir = '';
    foreach ($recs as $r) {
        if (is_array($r) && ($r['id'] ?? '') === $id) {
            $hit = true;
            $dir = (string) ($r['dir'] ?? '');
            continue;   // drop the record entirely — the sig then fails the log lookup
        }
        $out[] = $r;
    }
    if (!$hit) fail('Unknown request link');
    req_log_write($c, $out);
    log_action($c, 'unrequest', $dir, '');
    return ['ok' => true];
}

/** Verify a public ?req=… link: valid signature + a live log record.
 *  Returns [dir, exp] or exits. Guesses count toward the lockout. */
function req_verify(array $c): array
{
    $id = (string) ($_GET['req'] ?? '');
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $exp = (int) ($_GET['exp'] ?? 0);
    $sig = (string) ($_GET['sig'] ?? '');
    $bad = function () use ($c): never { rate_fail($c); fail('Invalid request link', 403); };
    if (!preg_match('/^[0-9a-f]{12}$/', $id) || $exp < 0) $bad();
    if (!hash_equals(req_sig($dir, $exp, $id), $sig)) $bad();
    foreach (req_log_read($c) as $r) {
        if (!is_array($r) || ($r['id'] ?? '') !== $id) continue;
        if ((string) ($r['dir'] ?? '') !== $dir || (int) ($r['exp'] ?? 0) !== $exp) $bad();
        if ($exp > 0 && $exp < time()) fail('This request link has expired', 403);
        return [$dir, $exp];
    }
    $bad();
    return ['', 0];
}

/** The public side of a request link: GET serves a plain upload form
 *  (no JS required), POST stores the files into the link's folder.
 *  Overwriting is impossible — ?replace= is stripped before storage. */
function handle_public_request(array $c): never
{
    [$dir, $exp] = req_verify($c);
    $saved = [];
    $skipped = 0;
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST' && !empty($_FILES['file'])) {
        unset($_POST['replace']);   // a public link may never overwrite
        $F = $_FILES['file'];
        $list = is_array($F['name'])
            ? array_map(function ($i) use ($F): array {
                return ['name' => (string) $F['name'][$i], 'type' => (string) $F['type'][$i],
                        'tmp_name' => (string) $F['tmp_name'][$i], 'error' => (int) $F['error'][$i],
                        'size' => (int) $F['size'][$i]];
            }, array_keys($F['name']))
            : [['name' => (string) $F['name'], 'type' => (string) $F['type'],
                'tmp_name' => (string) $F['tmp_name'], 'error' => (int) $F['error'], 'size' => (int) $F['size']]];
        foreach ($list as $one) {
            $ext = strtolower(pathinfo($one['name'], PATHINFO_EXTENSION));
            if ($one['error'] !== UPLOAD_ERR_OK || $one['name'] === '' || $one['name'] === '.'
                || !in_array($ext, allowed_ext(), true)
                || ($one['size'] ?? 0) > $c['max_mb'] * 1048576) {
                $skipped++;
                continue;
            }
            $res = finish_upload($c, $one, $dir, false);
            $saved[] = $res['result']['filename'] ?? $one['name'];
        }
        if ($saved) log_action($c, 'upload', implode(', ', $saved), $dir);
    }
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $e = fn (string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
    $rows = '';
    foreach ($saved as $s2) $rows .= '<li>' . $e($s2) . '</li>';
    if ($skipped > 0) $rows .= '<li class="skipped">' . $e('(+' . $skipped . ' file(s) skipped — type not allowed or too large)') . '</li>';
    $maxMb = (int) $c['max_mb'];
    $dirLabel = $dir === '' ? '(top level)' : $dir;
    $page = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        . '<meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<title>File upload</title><style>'
        . 'body{font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f3f4f6;color:#111827}'
        . 'main{background:#fff;border:1px solid #d1d5db;border-radius:12px;padding:28px 32px;max-width:440px;width:calc(100% - 32px);box-sizing:border-box}'
        . 'h1{font-size:1.15rem;margin:0 0 4px}p{margin:6px 0;color:#4b5563;font-size:.9rem}'
        . 'input[type=file]{margin:14px 0}button{font:inherit;padding:8px 18px;border-radius:8px;border:1px solid #111827;background:#111827;color:#fff;cursor:pointer}'
        . 'ul{margin:10px 0;padding-inline-start:20px;font-size:.9rem}li.skipped{color:#92400e}'
        . '</style></head><body><main>'
        . '<h1>Send your files</h1>'
        . '<p>Uploads go to <strong>' . $e($dirLabel) . '</strong>. Allowed: images, media and documents, up to ' . $maxMb . ' MB each.'
        . '<form method="post" enctype="multipart/form-data">'
        . '<input type="file" name="file[]" multiple required>'
        . '<div><button type="submit">Upload</button></div>'
        . '</form>'
        . ($rows ? '<ul>' . $rows . '</ul><p>You can upload more files with the form above.</p>' : '')
        . '</main></body></html>';
    echo $page;
    exit;
}

/* ---------- albums (v3.68: manual groupings in a sidecar) ---------- */

function albums_path(array $c): string
{
    return upload_dir($c) . '/.fm-albums.json';
}

function albums_read(array $c): array
{
    $d = @json_decode((string) @file_get_contents(albums_path($c)), true);
    return is_array($d) ? $d : [];
}

function albums_write(array $c, array $recs): void
{
    @file_put_contents(albums_path($c), json_encode(array_values($recs)), LOCK_EX);
    @chmod(albums_path($c), 0664);
}

/** Normalize a files list into {d: dir, f: file} pairs (max 500). */
function album_items(array $b): array
{
    $list = $b['files'] ?? (isset($b['file']) ? [['file' => $b['file'], 'dir' => $b['dir'] ?? '']] : []);
    if (!is_array($list) || !$list || count($list) > 500) fail('No files given');
    $out = [];
    foreach ($list as $f) {
        if (!is_array($f)) fail('Invalid file list');
        $file = basename((string) ($f['file'] ?? ''));
        $dir = safe_dir((string) ($f['dir'] ?? ''));
        if ($file === '' || preg_match('/^[._-]+$/', $file)) fail('Invalid file');
        $out[] = ['d' => $dir, 'f' => $file];
    }
    return $out;
}

/** GET — the album list (id, name, item count). `full=1` also returns
 *  each album's item keys ("dir|file") for the membership dialog. */
function albums_list(array $c): array
{
    $full = ($_GET['full'] ?? '') === '1';
    $out = [];
    foreach (albums_read($c) as $a) {
        if (!is_array($a) || !isset($a['id'])) continue;
        $items = is_array($a['items'] ?? null) ? $a['items'] : [];
        $row = ['id' => (string) $a['id'], 'name' => (string) ($a['name'] ?? ''), 'n' => count($items)];
        if ($full) {
            $row['items'] = array_values(array_map(
                fn (array $it): string => (string) ($it['d'] ?? '') . '|' . (string) ($it['f'] ?? ''),
                array_values(array_filter($items, 'is_array'))
            ));
        }
        $out[] = $row;
    }
    return ['ok' => true, 'albums' => $out];
}

/** POST {name} — create an album (max 60 chars). */
function album_new(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $name = trim((string) ($b['name'] ?? ''));
    if ($name === '' || mb_strlen($name) > 60) fail('Enter an album name (max 60 characters)');
    $id = 'a' . bin2hex(random_bytes(5));
    $recs = albums_read($c);
    $recs[] = ['id' => $id, 'name' => $name, 'items' => []];
    albums_write($c, $recs);
    log_action($c, 'album_new', $name, '');
    return ['ok' => true, 'id' => $id, 'name' => $name];
}

/** POST {id, name} — rename an album (max 60 chars). */
function album_ren(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    $name = trim((string) ($b['name'] ?? ''));
    if ($name === '' || mb_strlen($name) > 60) fail('Enter an album name (max 60 characters)');
    $recs = albums_read($c);
    $found = false;
    foreach ($recs as $i => $a) {
        if (is_array($a) && ($a['id'] ?? '') === $id) { $recs[$i]['name'] = $name; $found = true; break; }
    }
    if (!$found) fail('Unknown album');
    albums_write($c, $recs);
    log_action($c, 'album_ren', $name, '');
    return ['ok' => true, 'id' => $id, 'name' => $name];
}

/** POST {id} — delete an album; the files themselves stay untouched. */
function album_del(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    $keep = [];
    $name = null;
    foreach (albums_read($c) as $a) {
        if (is_array($a) && ($a['id'] ?? '') === $id) { $name = (string) ($a['name'] ?? ''); continue; }
        $keep[] = $a;
    }
    if ($name === null) fail('Unknown album');
    albums_write($c, $keep);
    log_action($c, 'album_del', $name, '');
    return ['ok' => true];
}

/** POST {id, files} — add files to an album (already-present files keep
 *  their position; the count is capped at 500). */
function album_add(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    $new = album_items($b);
    $recs = albums_read($c);
    foreach ($recs as $i => $a) {
        if (!is_array($a) || ($a['id'] ?? '') !== $id) continue;
        $items = is_array($a['items'] ?? null) ? $a['items'] : [];
        $have = [];
        foreach ($items as $it) if (is_array($it)) $have[(string) ($it['d'] ?? '') . '|' . (string) ($it['f'] ?? '')] = true;
        foreach ($new as $it) {
            $k = $it['d'] . '|' . $it['f'];
            if (!isset($have[$k])) { $items[] = $it; $have[$k] = true; }
        }
        if (count($items) > 500) $items = array_slice($items, 0, 500);
        $recs[$i]['items'] = $items;
        albums_write($c, $recs);
        log_action($c, 'album_add', (string) ($a['name'] ?? $id), '');
        return ['ok' => true, 'n' => count($items)];
    }
    fail('Unknown album');
}

/** POST {id, files} — remove files from an album. */
function album_rm(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    $rm = [];
    foreach (album_items($b) as $it) $rm[$it['d'] . '|' . $it['f']] = true;
    $recs = albums_read($c);
    foreach ($recs as $i => $a) {
        if (!is_array($a) || ($a['id'] ?? '') !== $id) continue;
        $items = is_array($a['items'] ?? null) ? $a['items'] : [];
        $items = array_values(array_filter($items, function ($it) use ($rm): bool {
            return !(is_array($it) && isset($rm[(string) ($it['d'] ?? '') . '|' . (string) ($it['f'] ?? '')]));
        }));
        $recs[$i]['items'] = $items;
        albums_write($c, $recs);
        log_action($c, 'album_rm', (string) ($a['name'] ?? $id), '');
        return ['ok' => true, 'n' => count($items)];
    }
    fail('Unknown album');
}

/** GET ?dir=_album:<id> — the album as a normal listing: every item is
 *  resolved to the standard asset shape; files that no longer exist are
 *  silently skipped, newest first. */
/* ---------- v3.69 per-folder records: notes + colour labels ----------
   One central sidecar keyed by folder path: { "photos/2024": { "note": …,
   "label": "red" } }. Notes show as a banner above the file area, labels
   as coloured dots in the tree, folder cards and crumbs. */

function dirs_meta_path(array $c): string
{
    return upload_dir($c) . '/.fm-dirs.json';
}

function dirs_meta_read(array $c): array
{
    $d = @json_decode((string) @file_get_contents(dirs_meta_path($c)), true);
    return is_array($d) ? $d : [];
}

function dirs_meta_write(array $c, array $recs): void
{
    if ($recs) {
        @file_put_contents(dirs_meta_path($c), json_encode($recs), LOCK_EX);
        @chmod(dirs_meta_path($c), 0664);
    } elseif (is_file(dirs_meta_path($c))) {
        @unlink(dirs_meta_path($c));
    }
}

/** A folder's note ('' when none). */
function dirs_note(array $c, string $dir): string
{
    $rec = dirs_meta_read($c)[$dir] ?? null;
    return (is_array($rec) && isset($rec['note']) && is_string($rec['note'])) ? $rec['note'] : '';
}

/** The whole folder-label map {dir: palette colour}. */
function labels_read(array $c): array
{
    $out = [];
    foreach (dirs_meta_read($c) as $dir => $rec) {
        if (is_array($rec) && isset($rec['label']) && in_array($rec['label'], label_colors(), true)) {
            $out[(string) $dir] = (string) $rec['label'];
        }
    }
    return $out;
}

/** The fixed label palette (v3.69 folder labels). */
function label_colors(): array
{
    return ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'gray'];
}

/** POST {dir, note} — save (or clear, with '') a folder note. The note
 *  also comes back with every ?action=list for the folder. */
function dir_note(array $c, string $method): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $note = trim((string) ($b['note'] ?? ''));
    if (mb_strlen($note) > 500) fail('Note too long (max 500 characters)');
    $recs = dirs_meta_read($c);
    if ($note === '') {
        if (isset($recs[$dir]['note'])) { unset($recs[$dir]['note']); if (!$recs[$dir]) unset($recs[$dir]); }
    } else {
        $recs[$dir] = (is_array($recs[$dir] ?? null) ? $recs[$dir] : []);
        $recs[$dir]['note'] = $note;
    }
    dirs_meta_write($c, $recs);
    log_action($c, 'dir_note', $dir !== '' ? $dir : '/', '');
    return ['ok' => true, 'dir' => $dir, 'note' => $note];
}

/** POST {dir, label} — set (or clear, with '') a folder's colour label. */
function label_set(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $path = upload_dir($c) . ($dir ? '/' . $dir : '');
    if (!is_dir($path)) fail('Folder not found');
    $label = strtolower(trim((string) ($b['label'] ?? '')));
    if ($label !== '' && !in_array($label, label_colors(), true)) fail('Unknown label colour');
    $recs = dirs_meta_read($c);
    if ($label === '') {
        if (isset($recs[$dir]['label'])) { unset($recs[$dir]['label']); if (!$recs[$dir]) unset($recs[$dir]); }
    } else {
        $recs[$dir] = (is_array($recs[$dir] ?? null) ? $recs[$dir] : []);
        $recs[$dir]['label'] = $label;
    }
    dirs_meta_write($c, $recs);
    log_action($c, 'label_set', $dir !== '' ? $dir : '/', $label);
    return ['ok' => true, 'dir' => $dir, 'label' => $label];
}

/* ---------- v3.69 saved searches (query-based virtual views) ----------
   A central sidecar of named searches: the query plus the toolbar
   filters it was saved with. Clicking one in the tree re-runs it. */

function searches_path(array $c): string
{
    return upload_dir($c) . '/.fm-searches.json';
}

function searches_read(array $c): array
{
    $d = @json_decode((string) @file_get_contents(searches_path($c)), true);
    return is_array($d) ? array_values($d) : [];
}

function searches_write(array $c, array $recs): void
{
    if ($recs) {
        @file_put_contents(searches_path($c), json_encode(array_values($recs)), LOCK_EX);
        @chmod(searches_path($c), 0664);
    } elseif (is_file(searches_path($c))) {
        @unlink(searches_path($c));
    }
}

/** GET — the saved-search list (id, name, query, filters). Smart
 *  collections (v3.70) additionally carry their folder scope and a live
 *  result count, so the tree can badge them. */
function searches_list(array $c): array
{
    $out = [];
    foreach (searches_read($c) as $s) {
        if (!is_array($s) || !isset($s['id'])) continue;
        $row = [
            'id'   => (string) $s['id'],
            'name' => (string) ($s['name'] ?? ''),
            'q'    => (string) ($s['q'] ?? ''),
            'f'    => is_array($s['f'] ?? null) ? $s['f'] : [],
        ];
        if (($s['t'] ?? '') === 'smart') {
            $row['t'] = 'smart';
            $row['dir'] = (string) ($s['dir'] ?? '');
            $row['n'] = search_count($c, $row['q'], $row['f'], $row['dir']);
        }
        $out[] = $row;
    }
    return ['ok' => true, 'searches' => $out];
}

/** v3.70: how many files a saved/smart rule matches right now (the tree
 *  badges smart collections with this). Runs the normal search with the
 *  rule's parameters stashed into $_GET. */
function search_count(array $c, string $q, array $f, string $dir): int
{
    $saved = $_GET;
    $_GET['q'] = $q;
    foreach (['type', 'min', 'max', 'newer', 'older', 'from', 'to', 'colors'] as $k) {
        if (!empty($f[$k])) $_GET[$k] = (string) $f[$k];
    }
    if (!empty($f['body'])) $_GET['body'] = '1';
    if ($dir !== '') {
        $_GET['dir'] = $dir;
        $_GET['sub'] = '1';
    }
    $n = 0;
    try {
        $d = search_files($c);
        if (isset($d['results']) && is_array($d['results'])) $n = count($d['results']);
    } catch (Throwable $e) {
        $n = 0;
    }
    $_GET = $saved;
    return $n;
}

/** Sanitize the filter object a saved search may carry. */
function search_filters(array $f): array
{
    $out = [];
    foreach (['type', 'min', 'older', 'newer', 'from', 'to'] as $k) {
        if (isset($f[$k]) && is_scalar($f[$k]) && (string) $f[$k] !== '') {
            $out[$k] = substr(preg_replace('/[^0-9A-Za-z.\-]/', '', (string) $f[$k]), 0, 20);
        }
    }
    if (($f['body'] ?? '') === '1') $out['body'] = '1';
    if (isset($f['colors']) && is_string($f['colors'])) {
        $cc = [];
        foreach (explode(',', $f['colors']) as $c1) {
            $c1 = strtolower(trim($c1));
            if ($c1 !== '' && in_array($c1, color_palette(), true)) $cc[] = $c1;
        }
        if ($cc) $out['colors'] = implode(',', $cc);
    }
    return $out;
}

/** POST {name, q, f?, id?} — create or update a saved search (max 40). */
function search_save(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $name = trim((string) ($b['name'] ?? ''));
    $q = trim((string) ($b['q'] ?? ''));
    $f = search_filters(is_array($b['f'] ?? null) ? $b['f'] : []);
    if ($name === '' || mb_strlen($name) > 60) fail('Enter a name (max 60 characters)');
    if (mb_strlen($q) > 200) fail('Query too long (max 200 characters)');
    /* an empty query is fine when the filters narrow the search (the
       colour chips run on their own — same rule as ?action=search) */
    if ($q === '' && !$f) fail('Nothing to save — add a query or filters');
    /* v3.70: a smart collection — a rule that lives in the tree with a
       live count; the folder scope (empty = whole library) rides along */
    $smart = !empty($b['smart']);
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $recs = searches_read($c);
    $id = (string) ($b['id'] ?? '');
    $found = false;
    foreach ($recs as $i => $s) {
        if (is_array($s) && ($s['id'] ?? '') === $id) {
            $recs[$i] = ['id' => $id, 'name' => $name, 'q' => $q, 'f' => $f];
            if ($smart) { $recs[$i]['t'] = 'smart'; $recs[$i]['dir'] = $dir; }
            else { unset($recs[$i]['t'], $recs[$i]['dir']); }
            $found = true; break;
        }
    }
    if (!$found) {
        if (count($recs) >= 40) fail('Too many saved searches (max 40)');
        $id = 's' . bin2hex(random_bytes(5));
        $rec = ['id' => $id, 'name' => $name, 'q' => $q, 'f' => $f];
        if ($smart) { $rec['t'] = 'smart'; $rec['dir'] = $dir; }
        $recs[] = $rec;
    }
    searches_write($c, $recs);
    log_action($c, 'search_save', $name, '');
    return ['ok' => true, 'id' => $id, 'name' => $name];
}

/** POST {id} — delete a saved search. */
function search_del(array $c): array
{
    require_perm($c, 'rename');
    $b = json_input();
    $id = (string) ($b['id'] ?? '');
    $keep = [];
    $name = null;
    foreach (searches_read($c) as $s) {
        if (is_array($s) && ($s['id'] ?? '') === $id) { $name = (string) ($s['name'] ?? ''); continue; }
        $keep[] = $s;
    }
    if ($name === null) fail('Unknown saved search');
    searches_write($c, $keep);
    log_action($c, 'search_del', $name, '');
    return ['ok' => true];
}

/** GET ?dir&file — visually similar images for one file (v3.69 "Find
 *  similar"): Hamming dHash distance ≤ 6 of 64 across the whole library,
 *  the source excluded, closest first (ties newest first), capped at 100.
 *  The response has the standard list shape so the client renders it
 *  like a cross-folder search. */
function similar_files(array $c): array
{
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    $name = basename((string) ($_GET['file'] ?? ''));
    if ($name === '' || preg_match('/^[._-]+$/', $name)) fail('Missing file');
    $src = upload_dir($c) . ($dir ? '/' . $dir : '') . '/' . $name;
    if (!is_file($src)) fail('File not found');
    $meta = json_decode((string) @file_get_contents(fm_meta_abs($src)), true);
    $dh = (is_array($meta) && isset($meta['dh']) && is_string($meta['dh'])) ? $meta['dh'] : '';
    if (!preg_match('/^[0-9a-f]{16}$/', $dh)) fail('No perceptual hash for this file');
    $root = upload_dir($c);
    $hits = [];   // rel => [dist, mtime]
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
            $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
            $srcRel = ltrim(str_replace('\\', '/', substr($src, strlen($root) + 1)), '/');
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $p = $f->getPathname();
                if (strpos($p, $thumbs) !== false || strpos($p, $trash) !== false) continue;
                if (is_ann_svg($f->getFilename()) || is_fm_meta($f->getFilename())) continue;
                if (!in_array(strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION)), allowed_ext(), true)) continue;
                $rel = ltrim(str_replace('\\', '/', substr($p, strlen($root) + 1)), '/');
                if ($rel === $srcRel) continue;
                $m2 = json_decode((string) @file_get_contents(fm_meta_abs($p)), true);
                $dh2 = (is_array($m2) && isset($m2['dh']) && is_string($m2['dh'])) ? $m2['dh'] : '';
                if (!preg_match('/^[0-9a-f]{16}$/', $dh2)) continue;
                $d = dhash_dist($dh, $dh2);
                if ($d <= 6) $hits[$rel] = [$d, (int) @filemtime($p)];
            }
        } catch (Throwable $e) {}
    }
    uasort($hits, fn (array $a, array $b): int => $a[0] <=> $b[0] ?: $b[1] <=> $a[1]);
    $hits = array_slice($hits, 0, 100, true);
    return ['ok' => true, 'cwd' => safe_dir((string) ($_GET['dir'] ?? '')), 'dirs' => [],
        'results' => array_map(fn (string $rel) => local_asset($c, $rel), array_keys($hits)),
        'note' => '', 'labels' => labels_read($c)];
}

function list_album(array $c, string $id): array
{
    $a = null;
    foreach (albums_read($c) as $rec) {
        if (is_array($rec) && ($rec['id'] ?? '') === $id) { $a = $rec; break; }
    }
    if ($a === null) fail('Album not found');
    $root = upload_dir($c);
    $out = [];
    foreach (is_array($a['items'] ?? null) ? $a['items'] : [] as $it) {
        if (!is_array($it)) continue;
        $dir = safe_dir((string) ($it['d'] ?? ''));
        $file = basename((string) ($it['f'] ?? ''));
        if ($file === '' || preg_match('/^[._-]+$/', $file)) continue;
        $rel = ($dir ? $dir . '/' : '') . $file;
        if (!is_file($root . '/' . $rel)) continue;
        $out[] = local_asset($c, $rel);
    }
    usort($out, fn (array $x, array $y): int => ($y['mtime'] ?? 0) <=> ($x['mtime'] ?? 0));
    return ['ok' => true, 'cwd' => '_album:' . $id, 'dirs' => [],
            'results' => $out, 'album' => (string) ($a['name'] ?? '')];
}

/* ---------- duplicates report ---------- */

/** GET — group upload files by content hash; groups with two or more
 *  copies waste storage. Thumbs/trash/sidecars are never reported. */
function duplicates_report(array $c): array
{
    $root = upload_dir($c);
    $thumbs = DIRECTORY_SEPARATOR . $c['thumbs_dir'] . DIRECTORY_SEPARATOR;
    $trash = DIRECTORY_SEPARATOR . trash_name($c) . DIRECTORY_SEPARATOR;
    $groups = [];
    $dhx = [];   // rel => 16-hex dHash (v3.68 near-duplicate finder)
    if (is_dir($root)) {
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS)
            );
            foreach ($it as $f) {
                if (!$f->isFile()) continue;
                $p = $f->getPathname();
                if (strpos($p, $thumbs) !== false || strpos($p, $trash) !== false) continue;
                if (is_ann_svg($f->getFilename()) || is_fm_meta($f->getFilename())) continue;
                if (!in_array(strtolower(pathinfo($f->getFilename(), PATHINFO_EXTENSION)), allowed_ext(), true)) continue;
                $rel = ltrim(str_replace('\\', '/', substr($p, strlen($root) + 1)), '/');
                $groups[md5_file($p)][] = $rel;
                $meta = json_decode((string) @file_get_contents(fm_meta_abs($p)), true);
                if (is_array($meta) && isset($meta['dh']) && is_string($meta['dh'])
                    && preg_match('/^[0-9a-f]{16}$/', $meta['dh'])) {
                    $dhx[$rel] = $meta['dh'];
                }
            }
        } catch (Throwable $e) {}
    }
    $out = [];
    foreach ($groups as $hash => $files) {
        if (count($files) < 2) continue;
        $bytes = @filesize($root . '/' . $files[0]) ?: 0;
        $out[] = ['hash' => substr($hash, 0, 12), 'bytes' => $bytes,
                  'wasted' => $bytes * (count($files) - 1), 'files' => $files];
    }
    usort($out, fn (array $a, array $b): int => $b['wasted'] <=> $a['wasted']);
    /* v3.68: visually similar (perceptual-hash distance ≤ 6 of 64 bits) —
       re-saved copies and format/size changes that byte hashing misses.
       Greedy clustering; may overlap identical-byte groups. */
    $sims = [];
    $pool = array_keys($dhx);
    foreach ($pool as $i => $a) {
        if (isset($sims[$a])) continue;
        $grp = [$a];
        foreach (array_slice($pool, $i + 1) as $b) {
            if (isset($sims[$b])) continue;
            if (dhash_dist($dhx[$a], $dhx[$b]) <= 6) $grp[] = $b;
        }
        if (count($grp) >= 2) {
            foreach ($grp as $m) $sims[$m] = true;
            $out[] = ['hash' => substr($dhx[$a], 0, 12), 'sim' => true, 'bytes' => 0,
                      'wasted' => 0, 'files' => $grp];
        }
    }
    return ['ok' => true, 'groups' => $out];
}

/** Hamming distance between two 16-hex dHashes (bytes compared). */
function dhash_dist(string $a, string $b): int
{
    $ba = @hex2bin($a);
    $bb = @hex2bin($b);
    if ($ba === false || $bb === false || strlen($ba) !== strlen($bb)) return 64;
    $d = 0;
    for ($i = 0, $n = strlen($ba); $i < $n; $i++) {
        $d += substr_count(decbin(ord($ba[$i]) ^ ord($bb[$i])), '1');
    }
    return $d;
}

/* ---------- remote services ---------- */

function http_get(string $url, array $headers = [], int $timeout = 15, ?string $postBody = null, ?string $ua = null): string
{
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT        => $timeout,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER     => $headers,
        CURLOPT_USERAGENT      => $ua ?: 'AuroraFM/2.0',
    ];
    if ($postBody !== null) $opts[CURLOPT_POSTFIELDS] = $postBody;
    curl_setopt_array($ch, $opts);
    $body = curl_exec($ch);
    if ($body === false) {
        $err = curl_error($ch);
        curl_close($ch);
        fail('Request failed: ' . $err, 502);
    }
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    if ($code >= 400) {
        fail('Upstream HTTP ' . $code, 502);
    }
    return $body;
}

function proxy(array $c): array
{
    $service = $_GET['service'] ?? '';
    $q = trim($_GET['q'] ?? '');
    $page = max(1, (int) ($_GET['page'] ?? 1));
    $per = 24;                     // Google Custom Search caps num at 10
    /* filter pass-through: orientation (provider-specific naming) + colour
       (Unsplash + Pixabay) come from the search panel's selects */
    $orientationRaw = (string) ($_GET['orientation'] ?? '');
    $oriMap = [
        'unsplash' => ['landscape' => 'horizontal', 'portrait' => 'vertical', 'square' => 'squarish'],
        'pixabay'  => ['landscape' => 'horizontal', 'portrait' => 'vertical'],
    ];
    $orientation = $oriMap[$service][$orientationRaw] ?? '';
    $color = preg_match('/^[a-z]{1,12}$/', (string) ($_GET['color'] ?? '')) ? strtolower((string) $_GET['color']) : '';
    $imgSize = in_array((string) ($_GET['imgsize'] ?? ''), ['huge', 'large', 'medium', 'small'], true)
        ? (string) $_GET['imgsize'] : '';   // Google Images size filter
    if ($q === '') fail('Missing query');
    $eq = rawurlencode($q);
    $results = [];

    switch ($service) {
        case 'unsplash':
            if (!$c['unsplash']) fail('Unsplash API key not configured');
            $d = json_decode(http_get(
                "https://api.unsplash.com/search/photos?query=$eq&page=$page&per_page=$per&client_id=" . $c['unsplash']
                . ($orientation ? '&orientation=' . rawurlencode($orientation) : '')
                . ($color ? '&color=' . rawurlencode($color) : '')
            ), true);
            foreach ($d['results'] ?? [] as $r) {
                $alt = $r['alt_description'] ?? '';
                $title = ($r['description'] ?? '') ?: $alt;
                $results[] = [
                    'type' => 'image', 'provider' => 'unsplash',
                    'title' => $title ?: 'Untitled',
                    'alt' => $alt ?: ($title ?: 'Untitled'),
                    'thumb' => $r['urls']['small'] ?? null,
                    'src' => $r['urls']['regular'] ?? null,
                    'width' => $r['width'] ?? null,
                    'height' => $r['height'] ?? null,
                ];
            }
            break;

        case 'pixabay':
            if (!$c['pixabay']) fail('Pixabay API key not configured');
            $d = json_decode(http_get(
                "https://pixabay.com/api/?key=" . $c['pixabay'] . "&q=$eq&page=$page&per_page=$per&safesearch=true"
                . ($orientation ? '&orientation=' . rawurlencode($orientation) : '')
                . ($color ? '&colors=' . rawurlencode($color) : '')
            ), true);
            foreach ($d['hits'] ?? [] as $r) {
                $tags = $r['tags'] ?? '';
                $results[] = [
                    'type' => 'image', 'provider' => 'pixabay',
                    'title' => ucwords($tags) ?: 'Untitled',
                    'alt' => $tags ?: 'Stock photo',
                    'thumb' => $r['webformatURL'] ?? null,
                    'src' => $r['largeImageURL'] ?? null,
                    'width' => $r['imageWidth'] ?? null,
                    'height' => $r['imageHeight'] ?? null,
                ];
            }
            break;

        case 'commons':
            /* v3.80: keyless Wikimedia Commons search — freely licensed
               media that import like any other stock card. `page` maps to
               the search offset; results keep their API relevance order. */
            $d = json_decode(http_get(
                'https://commons.wikimedia.org/w/api.php?action=query&format=json'
                . '&generator=search&gsrnamespace=6&gsrlimit=' . $per
                . '&gsroffset=' . (($page - 1) * $per)
                . '&gsrsearch=' . rawurlencode('filetype:bitmap ' . $q)
                . '&prop=imageinfo&iiprop=url%7Csize%7Cextmetadata&iiurlwidth=400'
            ), true);
            $pages = $d['query']['pages'] ?? [];
            usort($pages, fn (array $a, array $b): int => ($a['index'] ?? 0) <=> ($b['index'] ?? 0));
            foreach ($pages as $r) {
                $ii = $r['imageinfo'][0] ?? null;
                if (!is_array($ii)) continue;
                $em = is_array($ii['extmetadata'] ?? null) ? $ii['extmetadata'] : [];
                $title = preg_replace('/\.[a-z0-9]+$/i', '', preg_replace('/^File:/i', '', (string) ($r['title'] ?? '')));
                $artist = trim(strip_tags((string) ($em['Artist']['value'] ?? '')));
                $desc = trim(strip_tags((string) ($em['ImageDescription']['value'] ?? '')));
                $results[] = [
                    'type' => 'image', 'provider' => 'commons',
                    'title' => $title ?: 'Untitled',
                    'alt' => ($desc ?: ($artist !== '' ? $title . ' - ' . $artist : $title)) ?: 'Wikimedia Commons file',
                    'thumb' => $ii['thumburl'] ?? null,
                    'src' => $ii['url'] ?? null,
                    'width' => $ii['width'] ?? null,
                    'height' => $ii['height'] ?? null,
                ];
            }
            break;

        case 'google':
            /* v3.81: Google Custom Search JSON API (image mode) — needs a
               Programmable Search Engine key + cx. `link` URLs point at the
               site that hosts the image, so imports are gated to https hosts
               resolved from Google's own response (see import_file). */
            if (!$c['google_key'] || !$c['google_cx'])
                fail('Google Image Search needs a key and a search engine ID (google_key, google_cx)');
            $d = json_decode(http_get(
                'https://www.googleapis.com/customsearch/v1?q=' . $eq
                . '&key=' . rawurlencode((string) $c['google_key'])
                . '&cx=' . rawurlencode((string) $c['google_cx'])
                . '&searchType=image&safe=active&num=10'
                . '&start=' . (($page - 1) * $per + 1)
                . ($imgSize ? '&imgSize=' . $imgSize : '')
            ), true);
            foreach ($d['items'] ?? [] as $r) {
                $img = is_array($r['image'] ?? null) ? $r['image'] : [];
                $title = trim((string) ($r['title'] ?? ''));
                $results[] = [
                    'type' => 'image', 'provider' => 'google',
                    'title' => $title ?: 'Untitled',
                    'alt' => $title ?: ($r['displayLink'] ?? 'Google Images result'),
                    'thumb' => $img['thumbnailLink'] ?? null,
                    'src' => $r['link'] ?? null,
                    'width' => $img['width'] ?? null,
                    'height' => $img['height'] ?? null,
                ];
            }
            break;

        default:
            fail('Unknown service');
    }

    return ['ok' => true, 'results' => $results];
}

/** Keyless YouTube search: page 1 scrapes the public results page, later
 *  pages continue through the public youtubei endpoint — no API key at all.
 *  Only videos are returned (the sp=EgIQAQ filter) so every card is playable. */
function youtube(array $c): array
{
    $q = trim($_GET['q'] ?? '');
    if ($q === '') fail('Missing query');
    if (!$c['youtube']) fail('YouTube tab is not enabled (set \'youtube\' => true)');

    $ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
    $headers = ['Accept-Language: en'];
    $token = is_string($_GET['pageToken'] ?? null) ? $_GET['pageToken'] : '';
    if ($token !== '') {
        $body = json_encode([
            'context' => ['client' => ['clientName' => 'WEB', 'clientVersion' => '2.20240101.00.00', 'hl' => 'en', 'gl' => 'US']],
            'continuation' => $token,
        ]);
        $raw = http_get('https://www.youtube.com/youtubei/v1/search', ['Content-Type: application/json'], 15, $body, $ua);
        $data = json_decode($raw, true);
    } else {
        $raw = http_get('https://www.youtube.com/results?search_query=' . rawurlencode($q) . '&sp=EgIQAQ%253D%253D', $headers, 15, null, $ua);
        if (!preg_match('/ytInitialData\s*=\s*(\{.+?\})\s*;\s*<\/script>/s', $raw, $m)) {
            fail('YouTube: unexpected page structure');
        }
        $data = json_decode($m[1], true);
    }
    if (!is_array($data)) fail('YouTube: unexpected response');

    $results = [];
    $cont = null;
    yt_walk($data, $results, $cont);
    return ['ok' => true, 'results' => $results, 'nextPageToken' => $cont];
}

/** depth-first walk over the ytInitialData / continuation JSON; collects
 *  every videoRenderer and the first continuation token it meets */
function yt_walk($node, array &$out, ?string &$cont): void
{
    if (!is_array($node)) return;
    if (isset($node['videoRenderer'])) {
        $v = yt_video($node['videoRenderer']);
        if ($v) $out[] = $v;
    } elseif ($cont === null && isset($node['continuationItemRenderer'])) {
        $cir = $node['continuationItemRenderer'];
        $tok = $cir['continuationEndpoint']['continuationCommand']['token'] ?? null;
        if (!$tok) {
            foreach ($cir['continuationEndpoint']['commandExecutorCommand']['commands'] ?? [] as $cmd) {
                if (isset($cmd['continuationCommand']['token'])) { $tok = $cmd['continuationCommand']['token']; break; }
            }
        }
        if ($tok) $cont = $tok;
    }
    foreach ($node as $child) {
        if (is_array($child)) yt_walk($child, $out, $cont);
    }
}

function yt_video(array $v): ?array
{
    $id = $v['videoId'] ?? '';
    if (!$id) return null;
    $title = $v['title']['runs'][0]['text'] ?? $v['title']['simpleText'] ?? '';
    $by = $v['ownerText']['runs'][0]['text'] ?? $v['longBylineText']['runs'][0]['text'] ?? '';
    $dur = $v['lengthText']['simpleText'] ?? '';
    $when = $v['publishedTimeText']['simpleText'] ?? '';
    $views = $v['viewCountText']['simpleText'] ?? '';
    $snip = $v['detailedMetadataSnippets'][0]['snippetText']['runs'][0]['text']
         ?? ($v['descriptionSnippet']['runs'][0]['text'] ?? '');
    $alt = trim(html_entity_decode($snip ?: trim($by . ($when ? ' · ' . $when : '') . ($views ? ' · ' . $views : '')), ENT_QUOTES));
    return [
        'type' => 'video', 'provider' => 'youtube',
        'embed' => 'https://www.youtube.com/watch?v=' . $id,   // AuroraBox auto-converts to the player embed
        'thumb' => 'https://i.ytimg.com/vi/' . $id . '/mqdefault.jpg',
        'title' => html_entity_decode($title, ENT_QUOTES),
        'alt' => $alt,
        'filename' => null,
        'duration' => $dur ?: null,
    ];
}

/* ==================== v3.82: backup · auto-rules · comments ==================== */

/** v3.82: whole-library backup — a ZIP of everything under the upload
 *  dir (files, thumbnails, <base>.fm.json/.fm.svg sidecars, trash,
 *  shares/rules/activity stores and the API-key file), minus half-uploaded
 *  .staging chunks. Local storage only: a remote adapter's contents are
 *  not on this disk. Streams the archive like ?action=zip. */
function backup_library(array $c): never
{
    require_perm($c, 'upload');
    global $FM_APIKEY;
    if (is_array($FM_APIKEY) && ($FM_APIKEY['scope'] ?? '') === 'read') {
        fail('This API key is read-only', 403);
    }
    $st = is_array($c['storage'] ?? null) ? $c['storage'] : [];
    if (($st['type'] ?? 'local') !== 'local') fail('Backup works on local storage only');
    if (!class_exists('ZipArchive')) fail('ZIP is not supported on this server (ZipArchive missing)', 501);
    $root = upload_dir($c);
    $tmp = tempnam(sys_get_temp_dir(), 'fmbak');
    $zip = new ZipArchive();
    if ($zip->open($tmp, ZipArchive::OVERWRITE) !== true) fail('Could not create the backup', 500);
    $it = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::LEAVES_ONLY
    );
    foreach ($it as $f) {
        if (!$f->isFile()) continue;
        $rel = substr((string) $f->getPathname(), strlen($root) + 1);
        if ($rel === '.staging' || str_starts_with($rel, '.staging/')) continue;
        $zip->addFile($f->getPathname(), str_replace('\\', '/', $rel));
    }
    $zip->close();
    if (!filesize($tmp)) { @unlink($tmp); fail('Backup is empty', 500); }
    log_action($c, 'backup', (string) filesize($tmp));
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="aurorafm-backup-' . date('Ymd-His') . '.zip"');
    header('Content-Length: ' . filesize($tmp));
    header('X-Content-Type-Options: nosniff');
    readfile($tmp);
    @unlink($tmp);
    exit;
}

/** POST ?action=backuprestore — multipart ZIP (field "file") extracted
 *  over the library. {replace:1} empties the library first (trash and
 *  .staging are wiped too). Refuses unsafe entry names, so a malicious
 *  archive cannot escape the upload dir. */
function backup_restore(array $c): array
{
    require_perm($c, 'delete');
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) fail('No backup ZIP received');
    if (!class_exists('ZipArchive')) fail('ZIP is not supported on this server (ZipArchive missing)', 501);
    $root = upload_dir($c);
    $zip = new ZipArchive();
    if ($zip->open((string) $_FILES['file']['tmp_name']) !== true) fail('Not a valid ZIP archive');
    if ((($_POST['replace'] ?? '') === '1' || (($_POST['replace'] ?? '') === true))) {
        foreach (scandir($root) ?: [] as $n) {
            if ($n === '.' || $n === '..' || $n === '.staging') continue;
            fm_rr_unlink($root . '/' . $n);
        }
    }
    $n = 0;
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = (string) $zip->getNameIndex($i);
        if ($name === '' || str_contains($name, '\\') || str_contains($name, '..')
            || str_starts_with($name, '/') || str_ends_with($name, '/')
            || preg_match('/[\x00-\x1f]/', $name)) continue;
        if ($name === '.staging' || str_starts_with($name, '.staging/')) continue;
        $fp = $zip->getStream($name);
        if (!$fp) continue;
        $data = stream_get_contents($fp);
        fclose($fp);
        $dest = $root . '/' . $name;
        $dir = dirname($dest);
        if (!is_dir($dir) && !@mkdir($dir, 0775, true)) continue;
        if (@file_put_contents($dest, $data) === false) continue;
        @chmod($dest, 0664);
        $n++;
    }
    $zip->close();
    log_action($c, 'backuprestore', (string) $n);
    return ['ok' => true, 'entries' => $n];
}

/** Recursive delete used by backup_restore({replace:1}) and the folder
 *  sweep below. */
function fm_rr_unlink(string $path): void
{
    if (is_link($path) || is_file($path)) { @unlink($path); return; }
    if (!is_dir($path)) return;
    foreach (scandir($path) ?: [] as $n) {
        if ($n === '.' || $n === '..') continue;
        fm_rr_unlink($path . '/' . $n);
    }
    @rmdir($path);
}

/* ---------- v3.82: auto-organization rules (.fm-rules.json) ----------
   A rule = {id, match, dir, to, tags}. It fires when an upload's filename
   contains `match` (case-insensitive), optionally only inside `dir`;
   the actions are a move to `to` and/or a tag list. Rules apply to new
   uploads automatically and to a whole folder via runrules. */

function rules_read(array $c): array
{
    $d = json_decode((string) @file_get_contents(upload_dir($c) . '/.fm-rules.json'), true);
    return is_array($d) ? array_values(array_filter($d, 'is_array')) : [];
}

function rules_write(array $c, array $rules): void
{
    @file_put_contents(upload_dir($c) . '/.fm-rules.json', json_encode(array_values($rules)), LOCK_EX);
    @chmod(upload_dir($c) . '/.fm-rules.json', 0664);
}

/** Light validation without fatal fails: unusable rules are dropped. */
function rules_clean(array $c, array $in): array
{
    $out = [];
    $seen = [];
    foreach ($in as $r) {
        if (!is_array($r)) continue;
        $match = trim((string) ($r['match'] ?? ''));
        if ($match === '') continue;
        $match = function_exists('mb_substr') ? mb_substr($match, 0, 120) : substr($match, 0, 120);
        $dir = rules_safe_path((string) ($r['dir'] ?? ''));
        $to = rules_safe_path((string) ($r['to'] ?? ''));
        if ($dir === null || $to === null) continue;
        $tags = [];
        foreach (is_array($r['tags'] ?? null) ? $r['tags'] : [] as $tg) {
            $tg = trim(str_replace([',', "\r", "\n"], ' ', (string) $tg));
            if ($tg === '') continue;
            $tags[] = function_exists('mb_substr') ? mb_substr($tg, 0, 24) : substr($tg, 0, 24);
            if (count($tags) >= 5) break;
        }
        if (!count($tags) && $to === $dir) continue;   // a rule must do something
        $to = (string) $to;
        $id = preg_match('/^[0-9a-f]{8}$/', (string) ($r['id'] ?? '')) ? (string) $r['id']
            : substr(bin2hex(random_bytes(4)), 0, 8);
        if (isset($seen[$id])) $id = substr(bin2hex(random_bytes(4)), 0, 8);
        $seen[$id] = true;
        $out[] = ['id' => $id, 'match' => $match, 'dir' => $dir, 'to' => $to, 'tags' => $tags];
    }
    return $out;
}

/** A sanitized relative folder path ('' = root) or null when unusable. */
function rules_safe_path(string $d): ?string
{
    $d = trim(str_replace('\\', '/', $d), '/');
    if ($d === '') return '';
    if (preg_match('/(\.\.|[<>:"|?*\x00])/', $d) || preg_match('/[^\w\/ \-]/', $d)) return null;
    return $d;
}

function rules_list(array $c): array
{
    return ['ok' => true, 'rules' => rules_read($c)];
}

function rules_save(array $c): array
{
    require_perm($c, 'upload');
    $b = json_input();
    $in = is_array($b['rules'] ?? null) ? $b['rules'] : [];
    $rules = rules_clean($c, $in);
    if (count($rules) > 50) $rules = array_slice($rules, 0, 50);
    rules_write($c, $rules);
    log_action($c, 'ruleset', (string) count($rules));
    return ['ok' => true, 'rules' => $rules];
}

/** POST {dir} — apply every rule to the folder's files now (root when
 *  dir is absent). Counts rules hits, not files. */
function rules_run(array $c): array
{
    require_perm($c, 'move');
    $b = json_input();
    $dir = rules_safe_path((string) ($b['dir'] ?? ''));
    if ($dir === null) fail('Invalid folder path');
    $rules = rules_read($c);
    if (!$rules) return ['ok' => true, 'moved' => 0, 'tagged' => 0];
    $root = upload_dir($c);
    $base = $root . ($dir ? '/' . $dir : '');
    if (!is_dir($base)) fail('Folder not found');
    $moved = $tagged = 0;
    foreach (scandir($base) ?: [] as $n) {
        if ($n === '.' || $n === '..' || !is_file($base . '/' . $n)) continue;
        $rel = ($dir ? $dir . '/' : '') . $n;
        $before = $rel;
        $rel = rules_apply($c, $rel);
        if ($rel !== $before) $moved++; else {
            // only count a tag hit when the file stayed put
            $meta = json_decode((string) @file_get_contents(fm_meta_abs($root . '/' . $rel)), true);
            $want = [];
            foreach ($rules as $r) {
                if ((string) ($r['to'] ?? '') !== '') continue;
                if ($r['match'] !== '' && stripos($n, (string) $r['match']) === false) continue;
                if ((string) ($r['dir'] ?? '') !== $dir) continue;
                foreach (($r['tags'] ?? []) as $tg) if (!in_array($tg, $want, true)) $want[] = $tg;
            }
            $have = is_array($meta['tags'] ?? null) ? $meta['tags'] : [];
            foreach ($want as $tg) if (!in_array($tg, $have, true)) { $tagged++; break; }
        }
    }
    log_action($c, 'runrules', (string) ($moved + $tagged), $dir);
    return ['ok' => true, 'moved' => $moved, 'tagged' => $tagged];
}

/** Apply the rules to one relative path (an upload just finished).
 *  Returns the (possibly moved) relative path. Local storage only. */
function rules_apply(array $c, string $rel): string
{
    $st = is_array($c['storage'] ?? null) ? $c['storage'] : [];
    if (($st['type'] ?? 'local') !== 'local') return $rel;
    $rules = rules_read($c);
    if (!$rules) return $rel;
    $name = basename($rel);
    $dir = ltrim(dirname(str_replace('\\', '/', $rel)), '/');
    if ($dir === '.') $dir = '';
    foreach ($rules as $r) {
        $match = (string) ($r['match'] ?? '');
        if ($match === '' || stripos($name, $match) === false) continue;
        if ((string) ($r['dir'] ?? '') !== '' && (string) ($r['dir'] ?? '') !== $dir) continue;
        $to = (string) ($r['to'] ?? '');
        if ($to !== '' && $to !== $dir) {
            $moved = fm_rule_move($c, $rel, $to);
            if ($moved !== $rel) { $rel = $moved; $dir = $to; }
        }
        $tags = is_array($r['tags'] ?? null) ? $r['tags'] : [];
        if ($tags) {
            $abs = upload_dir($c) . '/' . $rel;
            $meta = is_file(fm_meta_abs($abs)) ? (array) json_decode((string) @file_get_contents(fm_meta_abs($abs)), true) : [];
            $have = is_array($meta['tags'] ?? null) ? $meta['tags'] : [];
            foreach ($tags as $tg) if (!in_array($tg, $have, true)) $have[] = $tg;
            fm_meta_merge($abs, ['tags' => array_slice($have, 0, 12)]);
        }
    }
    return $rel;
}

/** Move a file (with sidecar, thumb, poster, annotation layer and
 *  version copies) to another folder — the auto-rule flavour of
 *  move_file(): never overwrites, never fails the upload. */
function fm_rule_move(array $c, string $rel, string $to): string
{
    $root = upload_dir($c);
    $fromDir = ltrim(dirname(str_replace('\\', '/', $rel)), '/');
    if ($fromDir === '.') $fromDir = '';
    $name = basename($rel);
    $src = $root . '/' . $rel;
    $destDir = $root . '/' . $to;
    if (!is_dir($destDir) || !is_file($src)) return $rel;
    $dest = $destDir . '/' . $name;
    if (file_exists($dest) || !@rename($src, $dest)) return $rel;
    $newRel = ($to ? $to . '/' : '') . $name;
    @rename(fm_meta_abs($src), fm_meta_abs($dest));
    $thumb = $root . '/' . thumb_rel($rel);
    if (is_file($thumb)) {
        $nt = $root . '/' . thumb_rel($newRel);
        if (!is_dir(dirname($nt))) @mkdir(dirname($nt), 0775, true);
        @rename($thumb, $nt);
    }
    $base = pathinfo($name, PATHINFO_FILENAME);
    $ext = pathinfo($name, PATHINFO_EXTENSION);
    $oldSvg = dirname($src) . '/' . $base . '.fm.svg';
    if (is_file($oldSvg)) @rename($oldSvg, dirname($dest) . '/' . $base . '.fm.svg');
    foreach (glob(dirname($src) . '/' . preg_quote($base, '/') . '.fm-v*.' . $ext) ?: [] as $vOld) {
        if (preg_match('/\.fm-v(\d+)\.' . preg_quote($ext, '/') . '$/', (string) $vOld, $m)) {
            @rename((string) $vOld, dirname($dest) . '/' . $base . '.fm-v' . $m[1] . '.' . $ext);
        }
    }
    st_move($c, $rel, $newRel);
    log_action($c, 'move', $name, $to);
    webhook_fire($c, ['event' => 'move', 'file' => $name, 'from' => $fromDir, 'to' => $to]);
    return $newRel;
}

/* ---------- v3.82: per-file comments (sidecar key "comments") ----------
   [{t: unix time, by: role|key label, text: …}] — a small discussion
   thread per file. GET ?action=comments lists, POST adds. */

function comments_read(array $c, string $rel): array
{
    $abs = upload_dir($c) . '/' . $rel;
    if (!is_file($abs)) fail('File not found');
    $meta = is_file(fm_meta_abs($abs)) ? (array) json_decode((string) @file_get_contents(fm_meta_abs($abs)), true) : [];
    return is_array($meta['comments'] ?? null) ? array_values($meta['comments']) : [];
}

function comments_get(array $c): array
{
    $file = basename((string) ($_GET['file'] ?? ''));
    if ($file === '') fail('Missing file');
    $dir = safe_dir((string) ($_GET['dir'] ?? ''));
    return ['ok' => true, 'comments' => comments_read($c, ($dir ? $dir . '/' : '') . $file)];
}

function comments_by(): string
{
    global $FM_ROLE, $FM_APIKEY;
    if (is_array($FM_APIKEY) && ($FM_APIKEY['label'] ?? '') !== '') return 'key: ' . (string) $FM_APIKEY['label'];
    if ($FM_ROLE !== '') return $FM_ROLE;
    return '';
}

function comment_add(array $c): array
{
    require_perm($c, 'upload');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $path = resolve_file($c, (string) ($b['file'] ?? ''), $dir);
    $text = trim((string) ($b['text'] ?? ''));
    if ($text === '') fail('Empty comment');
    if (function_exists('mb_substr') ? mb_strlen($text) > 500 : strlen($text) > 500) {
        $text = function_exists('mb_substr') ? mb_substr($text, 0, 500) : substr($text, 0, 500);
    }
    $rel = ($dir ? $dir . '/' : '') . basename($path);
    $list = comments_read($c, $rel);
    $list[] = ['t' => time(), 'by' => comments_by(), 'text' => $text];
    fm_meta_merge($path, ['comments' => array_slice($list, -30)]);
    log_action($c, 'comment', basename($path), $dir);
    return ['ok' => true, 'comments' => comments_read($c, $rel)];
}

function comment_del(array $c): array
{
    require_perm($c, 'delete');
    $b = json_input();
    $dir = safe_dir((string) ($b['dir'] ?? ''));
    $path = resolve_file($c, (string) ($b['file'] ?? ''), $dir);
    $i = (int) ($b['i'] ?? -1);
    $rel = ($dir ? $dir . '/' : '') . basename($path);
    $list = comments_read($c, $rel);
    if ($i < 0 || $i >= count($list)) fail('No such comment');
    array_splice($list, $i, 1);
    if ($list) fm_meta_merge($path, ['comments' => $list]);
    else fm_meta_merge($path, ['comments' => null]);   // key removed
    log_action($c, 'comdel', basename($path), $dir);
    return ['ok' => true, 'comments' => $list];
}
