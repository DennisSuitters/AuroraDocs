<?php
/**
 * Validation and output encoding for CMS metadata (`cms.*`) fields.
 *
 * This mirrors scripts/cms-meta.mjs. The body sanitiser does not clean `cms.*` data, so a theme
 * must validate and encode titles, slugs, URLs, tags and JSON-LD before printing them.
 *
 * Every validator returns ['ok' => bool, 'value' => mixed, 'error' => ?string].
 * On failure value is null. On success error is null. validate_cms_data() returns
 * ['ok' => bool, 'value' => ?array, 'errors' => string[]].
 */
declare(strict_types=1);

const AURORA_CMS_LIMIT_SLUG = 200;
const AURORA_CMS_LIMIT_TITLE = 200;
const AURORA_CMS_LIMIT_EXCERPT = 500;
const AURORA_CMS_LIMIT_URL = 500;
const AURORA_CMS_LIMIT_PATH = 500;
const AURORA_CMS_LIMIT_TAG_LENGTH = 64;
const AURORA_CMS_LIMIT_TAG_COUNT = 50;
const AURORA_CMS_LIMIT_TERM_COUNT = 500;
const AURORA_CMS_LIMIT_ID = 64;
const AURORA_CMS_LIMIT_LOCALE = 32;
const AURORA_CMS_LIMIT_DATE = 40;

function aurora_cms_ok($value): array
{
    return ['ok' => true, 'value' => $value, 'error' => null];
}

function aurora_cms_fail(string $error): array
{
    return ['ok' => false, 'value' => null, 'error' => $error];
}

function aurora_cms_is_object($value): bool
{
    return is_array($value) && ($value === [] || !array_is_list($value));
}

function aurora_cms_has_bad_chars(string $value): bool
{
    if (preg_match('//u', $value) !== 1) {
        return true;
    }
    return preg_match('/[\x{0000}-\x{001F}\x{007F}-\x{009F}\x{00AD}\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2064}\x{2066}-\x{206F}\x{FEFF}]/u', $value) === 1;
}

function aurora_cms_char_length(string $value): int
{
    $count = preg_match_all('/./us', $value);
    return $count === false ? 0 : $count;
}

function aurora_cms_clean_text(string $value): string
{
    $collapsed = preg_replace('/ +/', ' ', $value);
    return trim($collapsed === null ? $value : $collapsed, ' ');
}

/** HTML-escape text or a quoted attribute value. Null becomes an empty string. */
function aurora_cms_encode_html($value): string
{
    if ($value === null) {
        return '';
    }
    return strtr((string)$value, [
        '&' => '&amp;',
        '<' => '&lt;',
        '>' => '&gt;',
        '"' => '&quot;',
        "'" => '&#39;',
    ]);
}

/** Escape a value for a double-quoted HTML attribute. */
function aurora_cms_encode_attr($value): string
{
    return aurora_cms_encode_html($value);
}

/** Validate a metadata slug and normalise separators to lower-case single hyphens. */
function aurora_cms_validate_slug($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'slug';
    $allowEmpty = $opts['allowEmpty'] ?? true;
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    if (aurora_cms_has_bad_chars($value)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    $v = strtolower(trim($value, ' '));
    $v = preg_replace('/[ _]+/', '-', $v);
    $v = preg_replace('/-+/', '-', $v === null ? '' : $v);
    $v = preg_replace('/^-+|-+$/', '', $v === null ? '' : $v);
    $v = $v === null ? '' : $v;
    if (aurora_cms_char_length($v) > AURORA_CMS_LIMIT_SLUG) {
        return aurora_cms_fail($label . ' is too long');
    }
    if ($v === '') {
        return $allowEmpty ? aurora_cms_ok('') : aurora_cms_fail($label . ' is required');
    }
    if (strpos($v, '..') !== false || preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $v) !== 1) {
        return aurora_cms_fail($label . ' must use lower-case letters, digits and single hyphens');
    }
    return aurora_cms_ok($v);
}

/** Trim, collapse spaces and cap a metadata text field. Control and bidi characters are refused. */
function aurora_cms_validate_text($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'value';
    $min = $opts['min'] ?? 0;
    $max = $opts['max'] ?? AURORA_CMS_LIMIT_EXCERPT;
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    if (aurora_cms_has_bad_chars($value)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    $v = aurora_cms_clean_text($value);
    $len = aurora_cms_char_length($v);
    if ($len > $max) {
        return aurora_cms_fail($label . ' is too long');
    }
    if ($len < $min) {
        return aurora_cms_fail($label . ' is required');
    }
    return aurora_cms_ok($v);
}

/** True when a URL passes the shared scheme policy (no data: in ordinary metadata links). */
function aurora_cms_url_scheme_safe(string $v, bool $allowContact = true): bool
{
    if (preg_match('/^(javascript|vbscript|livescript):/i', $v) === 1) {
        return false;
    }
    if (preg_match('/^data:/i', $v) === 1) {
        return false;
    }
    if (!$allowContact && preg_match('/^[a-z][a-z0-9+.-]*:/i', $v) === 1 && preg_match('/^https?:/i', $v) !== 1) {
        return false;
    }
    return preg_match('~^(https?:|mailto:|tel:|sms:|#|/|\.|[^:]*$)~i', $v) === 1;
}

/** Validate a URL with the shared link policy, or an absolute http(s) URL when opts.absolute is set. */
function aurora_cms_validate_url($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'url';
    $allowEmpty = $opts['allowEmpty'] ?? true;
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    $v = trim($value, ' ');
    if ($v === '') {
        return $allowEmpty ? aurora_cms_ok('') : aurora_cms_fail($label . ' is required');
    }
    if (aurora_cms_char_length($v) > AURORA_CMS_LIMIT_URL) {
        return aurora_cms_fail($label . ' is too long');
    }
    if (aurora_cms_has_bad_chars($v)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    if (preg_match('/[\s\\\\"\'<>`]/u', $v) === 1) {
        return aurora_cms_fail($label . ' contains unsafe characters');
    }
    if (!empty($opts['absolute'])) {
        if (preg_match('/^https?:\/\//i', $v) !== 1) {
            return aurora_cms_fail($label . ' must be an absolute http(s) URL');
        }
        $parts = parse_url($v);
        if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])
            || !in_array(strtolower($parts['scheme']), ['http', 'https'], true)) {
            return aurora_cms_fail($label . ' is not a valid URL');
        }
        if (isset($parts['user']) || isset($parts['pass'])) {
            return aurora_cms_fail($label . ' must not contain credentials');
        }
        if (preg_match('/[\x00-\x20\x7F]/', $v) === 1) {
            return aurora_cms_fail($label . ' contains unsafe characters');
        }
        return aurora_cms_ok($v);
    }
    if (!aurora_cms_url_scheme_safe($v, ($opts['allowContact'] ?? true) !== false)) {
        return aurora_cms_fail($label . ' uses an unsafe URL scheme');
    }
    return aurora_cms_ok($v);
}

/** Validate a site path: a single-slash path without traversal, or an absolute http(s) URL. */
function aurora_cms_validate_site_path($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'path';
    $allowEmpty = $opts['allowEmpty'] ?? true;
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    $v = trim($value, ' ');
    if ($v === '') {
        return $allowEmpty ? aurora_cms_ok('') : aurora_cms_fail($label . ' is required');
    }
    if (aurora_cms_char_length($v) > AURORA_CMS_LIMIT_PATH) {
        return aurora_cms_fail($label . ' is too long');
    }
    if (aurora_cms_has_bad_chars($v)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    if (preg_match('/[\s\\\\"\'<>`]/u', $v) === 1) {
        return aurora_cms_fail($label . ' contains unsafe characters');
    }
    if (preg_match('/^https?:\/\//i', $v) === 1) {
        return aurora_cms_validate_url($v, ['label' => $label, 'absolute' => true, 'allowEmpty' => false]);
    }
    if (strncmp($v, '//', 2) === 0) {
        return aurora_cms_fail($label . ' must not start with //');
    }
    if (($v[0] ?? '') !== '/') {
        return aurora_cms_fail($label . ' must start with / or be an absolute http(s) URL');
    }
    if (strpos($v, '..') !== false || preg_match('/%2e/i', $v) === 1) {
        return aurora_cms_fail($label . ' must not contain traversal');
    }
    return aurora_cms_ok($v);
}

function aurora_cms_validate_term_list($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'tags';
    $maxItems = $opts['maxItems'] ?? AURORA_CMS_LIMIT_TAG_COUNT;
    if (!is_array($value) || !array_is_list($value)) {
        return aurora_cms_fail($label . ' must be an array');
    }
    if (count($value) > $maxItems) {
        return aurora_cms_fail($label . ' must have at most ' . $maxItems . ' items');
    }
    $seen = [];
    $out = [];
    foreach ($value as $item) {
        if (!is_string($item)) {
            return aurora_cms_fail($label . ' items must be strings');
        }
        if (aurora_cms_has_bad_chars($item)) {
            return aurora_cms_fail($label . ' contains control or invisible characters');
        }
        $v = aurora_cms_clean_text($item);
        $len = aurora_cms_char_length($v);
        if ($len < 1) {
            return aurora_cms_fail($label . ' items must not be empty');
        }
        if ($len > AURORA_CMS_LIMIT_TAG_LENGTH) {
            return aurora_cms_fail($label . ' items must be at most ' . AURORA_CMS_LIMIT_TAG_LENGTH . ' characters');
        }
        if (preg_match('/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.\-+&]{0,63}$/u', $v) !== 1) {
            return aurora_cms_fail($label . ' item has unsupported characters');
        }
        $key = function_exists('mb_strtolower') ? mb_strtolower($v, 'UTF-8') : strtolower($v);
        if (!isset($seen[$key])) {
            $seen[$key] = true;
            $out[] = $v;
        }
    }
    return aurora_cms_ok($out);
}

/** Validate and normalise up to 50 tags (1 to 64 characters each). */
function aurora_cms_validate_tags($value, array $opts = []): array
{
    return aurora_cms_validate_term_list($value, [
        'label' => $opts['label'] ?? 'tags',
        'maxItems' => $opts['maxItems'] ?? AURORA_CMS_LIMIT_TAG_COUNT,
    ]);
}

/** Validate and normalise up to 500 taxonomy terms (1 to 64 characters each). */
function aurora_cms_validate_terms($value, array $opts = []): array
{
    return aurora_cms_validate_term_list($value, [
        'label' => $opts['label'] ?? 'terms',
        'maxItems' => $opts['maxItems'] ?? AURORA_CMS_LIMIT_TERM_COUNT,
    ]);
}

function aurora_cms_valid_ymd(string $y, string $m, string $d): bool
{
    return (int)$y >= 1 && checkdate((int)$m, (int)$d, (int)$y);
}

/** Validate an ISO date or date-time with a timezone. Date-times are normalised to UTC. */
function aurora_cms_validate_date($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'date';
    $allowEmpty = $opts['allowEmpty'] ?? true;
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    $v = trim($value, ' ');
    if ($v === '') {
        return $allowEmpty ? aurora_cms_ok('') : aurora_cms_fail($label . ' is required');
    }
    if (aurora_cms_char_length($v) > AURORA_CMS_LIMIT_DATE) {
        return aurora_cms_fail($label . ' is too long');
    }
    if (aurora_cms_has_bad_chars($v)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) === 1) {
        if (!aurora_cms_valid_ymd($m[1], $m[2], $m[3])) {
            return aurora_cms_fail($label . ' is not a valid date');
        }
        return aurora_cms_ok($v);
    }
    $re = '/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/';
    if (preg_match($re, $v, $m) !== 1) {
        return aurora_cms_fail($label . ' must be an ISO date or date-time');
    }
    $hour = (int)$m[4];
    $minute = (int)$m[5];
    $second = isset($m[6]) && $m[6] !== '' ? (int)$m[6] : 0;
    if (!aurora_cms_valid_ymd($m[1], $m[2], $m[3]) || $hour > 23 || $minute > 59 || $second > 59) {
        return aurora_cms_fail($label . ' is not a valid date-time');
    }
    if ($m[8] !== 'Z') {
        if (preg_match('/^([+-])(\d{2}):(\d{2})$/', $m[8], $off) !== 1
            || (int)$off[2] > 23 || (int)$off[3] > 59) {
            return aurora_cms_fail($label . ' is not a valid date-time');
        }
    }
    try {
        $dt = new DateTimeImmutable($v);
    } catch (Throwable $e) {
        return aurora_cms_fail($label . ' is not a valid date-time');
    }
    $errors = DateTimeImmutable::getLastErrors();
    if (is_array($errors) && ($errors['warning_count'] > 0 || $errors['error_count'] > 0)) {
        return aurora_cms_fail($label . ' is not a valid date-time');
    }
    $utc = $dt->setTimezone(new DateTimeZone('UTC'));
    return aurora_cms_ok($utc->format('Y-m-d\TH:i:s.v\Z'));
}

/** Validate and lower-case an id. Page ids refuse underscores unless opts.allowUnderscore is true. */
function aurora_cms_validate_id($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'id';
    $allowEmpty = !empty($opts['allowEmpty']);
    $underscore = !empty($opts['allowUnderscore']);
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    if (aurora_cms_has_bad_chars($value)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    $v = strtolower(trim($value, ' '));
    if ($v === '') {
        return $allowEmpty ? aurora_cms_ok('') : aurora_cms_fail($label . ' is required');
    }
    $re = $underscore ? '/^[a-z0-9][a-z0-9_-]{0,63}$/' : '/^[a-z0-9][a-z0-9-]{0,63}$/';
    if (preg_match($re, $v) !== 1) {
        return aurora_cms_fail($label . ' must use lower-case letters, digits, hyphens' . ($underscore ? ' and underscores' : ''));
    }
    return aurora_cms_ok($v);
}

/** Validate and lower-case a language tag such as en, de or pt-br. */
function aurora_cms_validate_locale($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'locale';
    if (!is_string($value)) {
        return aurora_cms_fail($label . ' must be a string');
    }
    if (aurora_cms_has_bad_chars($value)) {
        return aurora_cms_fail($label . ' contains control or invisible characters');
    }
    $v = strtolower(trim($value, ' '));
    if ($v === '') {
        return aurora_cms_fail($label . ' is required');
    }
    if (aurora_cms_char_length($v) > AURORA_CMS_LIMIT_LOCALE || preg_match('/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/', $v) !== 1) {
        return aurora_cms_fail($label . ' is not a valid language tag');
    }
    return aurora_cms_ok($v);
}

/** Validate a workflow status. */
function aurora_cms_validate_status($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'status';
    if (!is_string($value) || aurora_cms_has_bad_chars($value)) {
        return aurora_cms_fail($label . ' is unknown');
    }
    $v = strtolower(trim($value, ' '));
    if (!in_array($v, ['draft', 'in-review', 'published', 'scheduled'], true)) {
        return aurora_cms_fail($label . ' is unknown');
    }
    return aurora_cms_ok($v);
}

/** Validate and normalise a boolean from true/false, 1/0 or the words true/false. */
function aurora_cms_validate_boolean($value, array $opts = []): array
{
    $label = $opts['label'] ?? 'value';
    if (!empty($opts['allowEmpty']) && ($value === '' || $value === null)) {
        return aurora_cms_ok(null);
    }
    if ($value === true || $value === 1 || $value === 1.0 || $value === '1') {
        return aurora_cms_ok(true);
    }
    if ($value === false || $value === 0 || $value === 0.0 || $value === '0') {
        return aurora_cms_ok(false);
    }
    if (is_string($value)) {
        $v = strtolower(trim($value, ' '));
        if ($v === 'true') {
            return aurora_cms_ok(true);
        }
        if ($v === 'false') {
            return aurora_cms_ok(false);
        }
    }
    return aurora_cms_fail($label . ' must be a boolean');
}

function aurora_cms_check_keys(array $obj, string $label, array $allowed): string
{
    foreach (array_keys($obj) as $key) {
        if (in_array((string)$key, ['__proto__', 'constructor', 'prototype'], true)) {
            return $label . ' has an unsafe key: ' . $key;
        }
        if (!in_array((string)$key, $allowed, true)) {
            return $label . ' has an unknown field: ' . $key;
        }
    }
    return '';
}

function aurora_cms_require_fields(array $obj, string $label, array $fields): string
{
    foreach ($fields as $field) {
        if (!array_key_exists($field, $obj)) {
            return $label . ' is missing field: ' . $field;
        }
    }
    return '';
}

function aurora_cms_validate_meta_object($v): array
{
    if (!aurora_cms_is_object($v)) {
        return aurora_cms_fail('cms.meta must be an object');
    }
    $fields = ['slug', 'excerpt', 'canonical', 'socialImage', 'tags'];
    $problem = aurora_cms_check_keys($v, 'cms.meta', $fields);
    if ($problem === '') {
        $problem = aurora_cms_require_fields($v, 'cms.meta', $fields);
    }
    if ($problem !== '') {
        return aurora_cms_fail($problem);
    }
    $slug = aurora_cms_validate_slug($v['slug'], ['label' => 'cms.meta.slug', 'allowEmpty' => true]);
    if (!$slug['ok']) return $slug;
    $excerpt = aurora_cms_validate_text($v['excerpt'], ['label' => 'cms.meta.excerpt', 'max' => AURORA_CMS_LIMIT_EXCERPT]);
    if (!$excerpt['ok']) return $excerpt;
    $canonical = aurora_cms_validate_url($v['canonical'], ['label' => 'cms.meta.canonical', 'absolute' => true, 'allowEmpty' => true]);
    if (!$canonical['ok']) return $canonical;
    $social = aurora_cms_validate_url($v['socialImage'], ['label' => 'cms.meta.socialImage', 'absolute' => true, 'allowEmpty' => true]);
    if (!$social['ok']) return $social;
    $tags = aurora_cms_validate_tags($v['tags'], ['label' => 'cms.meta.tags']);
    if (!$tags['ok']) return $tags;
    return aurora_cms_ok([
        'slug' => $slug['value'],
        'excerpt' => $excerpt['value'],
        'canonical' => $canonical['value'],
        'socialImage' => $social['value'],
        'tags' => $tags['value'],
    ]);
}

function aurora_cms_validate_workflow_object($v): array
{
    if (!aurora_cms_is_object($v)) {
        return aurora_cms_fail('cms.workflow must be an object');
    }
    $fields = ['status', 'publishAt', 'reviewer', 'note', 'audit'];
    $problem = aurora_cms_check_keys($v, 'cms.workflow', $fields);
    if ($problem === '') {
        $problem = aurora_cms_require_fields($v, 'cms.workflow', $fields);
    }
    if ($problem !== '') {
        return aurora_cms_fail($problem);
    }
    $status = aurora_cms_validate_status($v['status'], ['label' => 'cms.workflow.status']);
    if (!$status['ok']) return $status;
    $publishAt = aurora_cms_validate_date($v['publishAt'], ['label' => 'cms.workflow.publishAt', 'allowEmpty' => true]);
    if (!$publishAt['ok']) return $publishAt;
    $reviewer = aurora_cms_validate_text($v['reviewer'], ['label' => 'cms.workflow.reviewer', 'max' => 120]);
    if (!$reviewer['ok']) return $reviewer;
    $note = aurora_cms_validate_text($v['note'], ['label' => 'cms.workflow.note', 'max' => 1000]);
    if (!$note['ok']) return $note;
    if (!is_array($v['audit']) || !array_is_list($v['audit'])) {
        return aurora_cms_fail('cms.workflow.audit must be an array');
    }
    if (count($v['audit']) > 50) {
        return aurora_cms_fail('cms.workflow.audit must have at most 50 items');
    }
    $audit = [];
    foreach ($v['audit'] as $row) {
        if (!aurora_cms_is_object($row)) {
            return aurora_cms_fail('cms.workflow.audit has a bad row');
        }
        $bad = aurora_cms_check_keys($row, 'cms.workflow.audit', ['at', 'from', 'to', 'note']);
        if ($bad === '') {
            $bad = aurora_cms_require_fields($row, 'cms.workflow.audit', ['at', 'from', 'to', 'note']);
        }
        if ($bad !== '') return aurora_cms_fail($bad);
        $at = aurora_cms_validate_date($row['at'], ['label' => 'cms.workflow.audit.at', 'allowEmpty' => true]);
        if (!$at['ok']) return $at;
        $from = aurora_cms_validate_status($row['from'], ['label' => 'cms.workflow.audit.from']);
        if (!$from['ok']) return $from;
        $to = aurora_cms_validate_status($row['to'], ['label' => 'cms.workflow.audit.to']);
        if (!$to['ok']) return $to;
        $rowNote = aurora_cms_validate_text($row['note'], ['label' => 'cms.workflow.audit.note', 'max' => 500]);
        if (!$rowNote['ok']) return $rowNote;
        $audit[] = ['at' => $at['value'], 'from' => $from['value'], 'to' => $to['value'], 'note' => $rowNote['value']];
    }
    return aurora_cms_ok([
        'status' => $status['value'],
        'publishAt' => $publishAt['value'],
        'reviewer' => $reviewer['value'],
        'note' => $note['value'],
        'audit' => $audit,
    ]);
}

function aurora_cms_validate_slug_history_object($v): array
{
    if (!aurora_cms_is_object($v)) {
        return aurora_cms_fail('cms.slugHistory must be an object');
    }
    $problem = aurora_cms_check_keys($v, 'cms.slugHistory', ['current', 'entries']);
    if ($problem === '') {
        $problem = aurora_cms_require_fields($v, 'cms.slugHistory', ['current', 'entries']);
    }
    if ($problem !== '') {
        return aurora_cms_fail($problem);
    }
    $current = aurora_cms_validate_slug($v['current'], ['label' => 'cms.slugHistory.current', 'allowEmpty' => true]);
    if (!$current['ok']) return $current;
    if (!is_array($v['entries']) || !array_is_list($v['entries'])) {
        return aurora_cms_fail('cms.slugHistory.entries must be an array');
    }
    if (count($v['entries']) > 500) {
        return aurora_cms_fail('cms.slugHistory.entries must have at most 500 items');
    }
    $entries = [];
    foreach ($v['entries'] as $row) {
        if (!aurora_cms_is_object($row)) {
            return aurora_cms_fail('cms.slugHistory.entries has a bad row');
        }
        $bad = aurora_cms_check_keys($row, 'cms.slugHistory.entries', ['from', 'to', 'at']);
        if ($bad === '') {
            $bad = aurora_cms_require_fields($row, 'cms.slugHistory.entries', ['from', 'to', 'at']);
        }
        if ($bad !== '') return aurora_cms_fail($bad);
        $from = aurora_cms_validate_slug($row['from'], ['label' => 'cms.slugHistory.entries.from', 'allowEmpty' => false]);
        if (!$from['ok']) return $from;
        $to = aurora_cms_validate_slug($row['to'], ['label' => 'cms.slugHistory.entries.to', 'allowEmpty' => false]);
        if (!$to['ok']) return $to;
        $at = aurora_cms_validate_date($row['at'], ['label' => 'cms.slugHistory.entries.at', 'allowEmpty' => true]);
        if (!$at['ok']) return $at;
        $entries[] = ['from' => $from['value'], 'to' => $to['value'], 'at' => $at['value']];
    }
    return aurora_cms_ok(['current' => $current['value'], 'entries' => $entries]);
}

function aurora_cms_validate_translations_object($v): array
{
    if (!aurora_cms_is_object($v)) {
        return aurora_cms_fail('cms.translations must be an object');
    }
    $problem = aurora_cms_check_keys($v, 'cms.translations', ['source', 'versions']);
    if ($problem === '') {
        $problem = aurora_cms_require_fields($v, 'cms.translations', ['source', 'versions']);
    }
    if ($problem !== '') {
        return aurora_cms_fail($problem);
    }
    $source = aurora_cms_validate_locale($v['source'], ['label' => 'cms.translations.source']);
    if (!$source['ok']) return $source;
    if (!is_array($v['versions']) || !array_is_list($v['versions'])) {
        return aurora_cms_fail('cms.translations.versions must be an array');
    }
    if (count($v['versions']) > 20) {
        return aurora_cms_fail('cms.translations.versions must have at most 20 items');
    }
    $versions = [];
    foreach ($v['versions'] as $row) {
        if (!aurora_cms_is_object($row)) {
            return aurora_cms_fail('cms.translations.versions has a bad row');
        }
        $bad = aurora_cms_check_keys($row, 'cms.translations.versions', ['locale', 'id', 'title', 'url']);
        if ($bad === '') {
            $bad = aurora_cms_require_fields($row, 'cms.translations.versions', ['locale', 'id', 'title', 'url']);
        }
        if ($bad !== '') return aurora_cms_fail($bad);
        $locale = aurora_cms_validate_locale($row['locale'], ['label' => 'cms.translations.versions.locale']);
        if (!$locale['ok']) return $locale;
        $id = aurora_cms_validate_id($row['id'], ['label' => 'cms.translations.versions.id', 'allowEmpty' => true, 'allowUnderscore' => true]);
        if (!$id['ok']) return $id;
        $title = aurora_cms_validate_text($row['title'], ['label' => 'cms.translations.versions.title', 'min' => 1, 'max' => 200]);
        if (!$title['ok']) return $title;
        $url = aurora_cms_validate_site_path($row['url'], ['label' => 'cms.translations.versions.url', 'allowEmpty' => true]);
        if (!$url['ok']) return $url;
        $versions[] = ['locale' => $locale['value'], 'id' => $id['value'], 'title' => $title['value'], 'url' => $url['value']];
    }
    return aurora_cms_ok(['source' => $source['value'], 'versions' => $versions]);
}

function aurora_cms_validate_relations_list($v): array
{
    if (!is_array($v) || !array_is_list($v)) {
        return aurora_cms_fail('cms.relations must be an array');
    }
    if (count($v) > 20) {
        return aurora_cms_fail('cms.relations must have at most 20 items');
    }
    $rows = [];
    foreach ($v as $row) {
        if (!aurora_cms_is_object($row)) {
            return aurora_cms_fail('cms.relations has a bad row');
        }
        $bad = aurora_cms_check_keys($row, 'cms.relations', ['id', 'title', 'path']);
        if ($bad === '') {
            $bad = aurora_cms_require_fields($row, 'cms.relations', ['id', 'title', 'path']);
        }
        if ($bad !== '') return aurora_cms_fail($bad);
        $id = aurora_cms_validate_id($row['id'], ['label' => 'cms.relations.id', 'allowUnderscore' => true]);
        if (!$id['ok']) return $id;
        $title = aurora_cms_validate_text($row['title'], ['label' => 'cms.relations.title', 'min' => 1, 'max' => 200]);
        if (!$title['ok']) return $title;
        $path = aurora_cms_validate_site_path($row['path'], ['label' => 'cms.relations.path', 'allowEmpty' => true]);
        if (!$path['ok']) return $path;
        $rows[] = ['id' => $id['value'], 'title' => $title['value'], 'path' => $path['value']];
    }
    return aurora_cms_ok($rows);
}

function aurora_cms_validate_taxonomy_object($v): array
{
    if (!aurora_cms_is_object($v)) {
        return aurora_cms_fail('cms.taxonomy must be an object');
    }
    $problem = aurora_cms_check_keys($v, 'cms.taxonomy', ['terms']);
    if ($problem === '') {
        $problem = aurora_cms_require_fields($v, 'cms.taxonomy', ['terms']);
    }
    if ($problem !== '') {
        return aurora_cms_fail($problem);
    }
    $terms = aurora_cms_validate_terms($v['terms'], ['label' => 'cms.taxonomy.terms']);
    if (!$terms['ok']) return $terms;
    return aurora_cms_ok(['terms' => $terms['value']]);
}

/**
 * Validate and normalise a `cms.*` data object. Unknown keys are refused unless
 * ['allowUnknown' => true] is passed. Prototype-polluting key names are always refused.
 */
function aurora_cms_validate_cms_data($data, array $opts = []): array
{
    if (!aurora_cms_is_object($data)) {
        return ['ok' => false, 'value' => null, 'errors' => ['data must be an object']];
    }
    $known = ['cms.meta', 'cms.workflow', 'cms.slugHistory', 'cms.translations', 'cms.relations', 'cms.taxonomy'];
    $errors = [];
    $out = [];
    foreach ($data as $key => $value) {
        $key = (string)$key;
        if (in_array($key, ['__proto__', 'constructor', 'prototype'], true)) {
            $errors[] = 'data has an unsafe key: ' . $key;
            continue;
        }
        if (!in_array($key, $known, true)) {
            if (!empty($opts['allowUnknown'])) {
                $out[$key] = $value;
            } else {
                $errors[] = 'unknown data key: ' . $key;
            }
            continue;
        }
        if ($key === 'cms.meta') {
            $result = aurora_cms_validate_meta_object($value);
        } elseif ($key === 'cms.workflow') {
            $result = aurora_cms_validate_workflow_object($value);
        } elseif ($key === 'cms.slugHistory') {
            $result = aurora_cms_validate_slug_history_object($value);
        } elseif ($key === 'cms.translations') {
            $result = aurora_cms_validate_translations_object($value);
        } elseif ($key === 'cms.relations') {
            $result = aurora_cms_validate_relations_list($value);
        } else {
            $result = aurora_cms_validate_taxonomy_object($value);
        }
        if ($result['ok']) {
            $out[$key] = $result['value'];
        } else {
            $errors[] = $result['error'];
        }
    }
    if ($errors) {
        return ['ok' => false, 'value' => null, 'errors' => $errors];
    }
    return ['ok' => true, 'value' => $out, 'errors' => []];
}

/** Validate a URL and return it escaped for a double-quoted attribute; invalid URLs become ''. */
function aurora_cms_encode_url($value, array $opts = []): string
{
    $checked = aurora_cms_validate_url($value, $opts);
    return $checked['ok'] ? aurora_cms_encode_attr($checked['value']) : '';
}

/** Encode a value for a JSON-LD script block, escaping markup and line separators. */
function aurora_cms_encode_json_ld($value): string
{
    $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        throw new InvalidArgumentException('encodeJsonLd needs a JSON value');
    }
    return strtr($json, [
        '&' => '\\u0026',
        '<' => '\\u003c',
        '>' => '\\u003e',
        "\u{2028}" => '\\u2028',
        "\u{2029}" => '\\u2029',
    ]);
}

/**
 * Render a small safe metadata head from validated fields. Invalid values are omitted; text is
 * escaped. `$meta` may carry title, excerpt/description, canonical, socialImage, tags and jsonLd.
 */
function aurora_cms_render_meta_head($meta): string
{
    if (!aurora_cms_is_object($meta)) {
        return '';
    }
    $out = [];
    $title = aurora_cms_validate_text($meta['title'] ?? null, ['label' => 'title', 'min' => 0, 'max' => AURORA_CMS_LIMIT_TITLE]);
    if ($title['ok'] && $title['value'] !== '') {
        $out[] = '<title>' . aurora_cms_encode_html($title['value']) . '</title>';
    }
    $descValue = array_key_exists('description', $meta) ? $meta['description'] : ($meta['excerpt'] ?? null);
    $description = aurora_cms_validate_text($descValue, ['label' => 'description', 'min' => 0, 'max' => 1000]);
    if ($description['ok'] && $description['value'] !== '') {
        $out[] = '<meta name="description" content="' . aurora_cms_encode_attr($description['value']) . '">';
    }
    $canonical = aurora_cms_validate_url($meta['canonical'] ?? null, ['label' => 'canonical', 'absolute' => true, 'allowEmpty' => true]);
    if ($canonical['ok'] && $canonical['value'] !== '') {
        $href = aurora_cms_encode_url($canonical['value'], ['label' => 'canonical', 'absolute' => true]);
        $out[] = '<link rel="canonical" href="' . $href . '">';
    }
    $image = aurora_cms_validate_url($meta['socialImage'] ?? null, ['label' => 'socialImage', 'absolute' => true, 'allowEmpty' => true]);
    if ($image['ok'] && $image['value'] !== '') {
        $src = aurora_cms_encode_url($image['value'], ['label' => 'socialImage', 'absolute' => true]);
        $out[] = '<meta property="og:image" content="' . $src . '">';
    }
    $tags = aurora_cms_validate_tags($meta['tags'] ?? null, ['label' => 'tags']);
    if ($tags['ok'] && count($tags['value']) > 0) {
        $out[] = '<meta name="keywords" content="' . aurora_cms_encode_attr(implode(', ', $tags['value'])) . '">';
    }
    if (array_key_exists('jsonLd', $meta) && $meta['jsonLd'] !== null) {
        try {
            $out[] = '<script type="application/ld+json">' . aurora_cms_encode_json_ld($meta['jsonLd']) . '</script>';
        } catch (Throwable $e) {
            // An unencodable value is omitted.
        }
    }
    return implode("\n", $out);
}
