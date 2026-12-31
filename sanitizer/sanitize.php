<?php
/**
 * Reference server-side sanitiser for AuroraDocs content.
 *
 * The browser sanitiser (js/aurora-sanitize.js) is the first line; this is the one a server
 * endpoint should run before storing or serving HTML, because a direct POST never passes
 * through the browser. Both read the same policy: sanitizer/rules.json, generated into
 * js/aurora-sanitize.js and sanitizer/rules.php by build-sanitize.js.
 *
 * It is a DOM allowlist sanitiser: it parses the fragment, drops elements that must never
 * appear, unwraps unknown tags, filters attributes and CSS through the policy, and checks
 * every URL scheme. Unknown or malformed input keeps its text and loses its markup.
 *
 * Usage in an endpoint:
 *
 *   require __DIR__ . '/sanitizer/sanitize.php';
 *   $clean = aurora_sanitize_html((string)($_POST['content'] ?? ''));
 *
 * Options mirror the editor's options.sanitize: ['addTags' => [...], 'removeTags' => [...],
 * 'addAttrs' => ['tag' => [...]], 'addStyles' => [...]].
 */
declare(strict_types=1);

/** The policy, from the generated file. */
function aurora_sanitize_rules(): array
{
    static $rules = null;
    if ($rules === null) {
        $rules = require __DIR__ . '/rules.php';
    }
    return $rules;
}

/** The default policy plus per-call additions and removals (same shape as the JS side). */
function aurora_sanitize_policy(array $custom = []): array
{
    $base = aurora_sanitize_rules();
    if (!$custom) {
        return $base;
    }
    $tags = $base['tags'];
    $styles = $base['styles'];
    $attrs = $base['attrs'];
    if (!empty($custom['addTags'])) {
        $tags = array_merge($tags, $custom['addTags']);
    }
    if (!empty($custom['removeTags'])) {
        $tags = array_values(array_diff($tags, $custom['removeTags']));
    }
    if (!empty($custom['addAttrs'])) {
        foreach ($custom['addAttrs'] as $tag => $list) {
            $attrs[$tag] = array_merge($attrs[$tag] ?? [], $list);
        }
    }
    if (!empty($custom['addStyles'])) {
        $styles = array_merge($styles, $custom['addStyles']);
    }
    // iframe is special-cased rather than listed, so removing it has to be recorded separately.
    $noIframes = in_array('iframe', $custom['removeTags'] ?? [], true);
    return ['tags' => $tags, 'attrs' => $attrs, 'styles' => $styles, 'noIframes' => $noIframes] + $base;
}

/** True when the URL may be kept. $allowSvgData is true only for an <img src>. */
function aurora_sanitize_url(string $value, bool $allowSvgData = false): bool
{
    $rules = aurora_sanitize_rules();
    $v = preg_replace('/[\x00-\x1F\x7F\s]+/', '', $value) ?? '';
    if ($v === '' || str_contains($v, '\\')) {
        return false;
    }
    if (preg_match('/^(javascript|vbscript|livescript):/i', $v)) {
        return false;
    }
    $scheme = $allowSvgData ? $rules['schemes']['img'] : $rules['schemes']['default'];
    if (preg_match('/^data:/i', $v)) {
        return (bool)preg_match('~' . $scheme . '~i', $v);
    }
    return (bool)preg_match('~' . $rules['schemes']['href'] . '~i', $v);
}

/** Keeps the allowlisted CSS declarations whose value matches that property's safe pattern. */
function aurora_sanitize_style(string $css, array $allowed): string
{
    $rules = aurora_sanitize_rules();
    $values = $rules['styleValues'];
    $kept = [];
    foreach (explode(';', $css) as $decl) {
        $idx = strpos($decl, ':');
        if ($idx === false) {
            continue;
        }
        $prop = strtolower(trim(substr($decl, 0, $idx)));
        $val = trim(substr($decl, $idx + 1));
        if (!in_array($prop, $allowed, true)) {
            continue;
        }
        if ($val === '' || preg_match('/[\x00-\x1F\x7F<>]/', $val)) {
            continue;
        }
        $val = preg_replace('/\s+/', ' ', $val) ?? '';
        $pattern = $values[$prop] ?? $values['default'] ?? null;
        if ($pattern === null || !preg_match('~' . $pattern . '~i', $val)) {
            continue;
        }
        $kept[] = $prop . ': ' . $val;
    }
    return implode('; ', $kept);
}

/**
 * srcset is a comma-separated list, so it cannot go through aurora_sanitize_url as one string.
 * Every candidate's URL must be relative or http(s); descriptors must be a positive w or x value,
 * each used once; the list is bounded. Mirrors safeSrcset() in js/aurora-sanitize.js.
 */
function aurora_sanitize_srcset(string $value): bool
{
    $parts = explode(',', $value);
    if (count($parts) > 12) {
        return false;
    }
    $seen = [];
    foreach ($parts as $part) {
        $tokens = preg_split('/\s+/', trim($part)) ?: [];
        if (count($tokens) === 0 || count($tokens) > 2) {
            return false;
        }
        $url = $tokens[0];
        if ($url === '' || preg_match('/[\x00-\x1F\x7F]/', $url)) {
            return false;
        }
        if (preg_match('/^data:/i', $url)) {
            return false;
        }
        if (preg_match('/^[a-z][a-z0-9+.-]*:/i', $url) && !preg_match('/^https?:/i', $url)) {
            return false;
        }
        if (count($tokens) === 2) {
            $descriptor = $tokens[1];
            if (!preg_match('/^\d+(?:\.\d+)?[wx]$/', $descriptor)
                || (float) $descriptor <= 0
                || isset($seen[$descriptor])) {
                return false;
            }
            $seen[$descriptor] = true;
        }
    }
    return true;
}

/** The conditional expression grammar shared with the browser sanitizer and server renderer. */
function aurora_sanitize_show_if(string $value): bool
{
    $text = trim($value);
    if ($text === '' || strlen($text) > 500 || preg_match('/[\x00-\x1F\x7F<>]/', $text)) {
        return false;
    }
    foreach (explode('|', $text) as $group) {
        foreach (explode('&', $group) as $term) {
            if (!preg_match('#^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\^=|\$=|=)[^&|]{0,160})?$#', trim($term))) {
                return false;
            }
        }
    }
    return true;
}

/** Keeps the attributes of one element that the policy allows, and cleans their values. */
function aurora_sanitize_attributes(DOMElement $el, string $tag, array $policy): void
{
    $allowed = array_merge($policy['attrs']['*'] ?? [], $policy['attrs'][$tag] ?? []);
    $rules = aurora_sanitize_rules();
    $names = [];
    foreach ($el->attributes as $attr) {
        $names[] = $attr->name;
    }
    foreach ($names as $rawName) {
        $name = strtolower($rawName);
        $attr = $el->getAttributeNode($rawName);
        if ($attr === null) {
            continue;
        }
        $value = $attr->value;
        $permitted = in_array($name, $allowed, true)
            || preg_match('~' . $rules['dataAttrPattern'] . '~', $name);
        if (str_starts_with($name, 'on') || !$permitted) {
            $el->removeAttribute($rawName);
            continue;
        }
        // The conditional selector decides behaviour later, so pin it to the expression grammar.
        if ($name === 'data-ad-show-if' && !aurora_sanitize_show_if($value)) {
            $el->removeAttribute($rawName);
            continue;
        }
        if ($name === 'contenteditable' && strtolower(trim($value)) !== 'false') {
            $el->removeAttribute($rawName);
            continue;
        }
        if ($name === 'aria-hidden' && !in_array(strtolower(trim($value)), ['true', 'false'], true)) {
            $el->removeAttribute($rawName);
            continue;
        }
        if (!aurora_sanitize_form_attribute($el, $tag, $name, $value)) {
            $el->removeAttribute($rawName);
            continue;
        }
        if ($name === 'style') {
            $clean = aurora_sanitize_style($value, $policy['styles']);
            if ($clean !== '') {
                $el->setAttribute('style', $clean);
            } else {
                $el->removeAttribute($rawName);
            }
            continue;
        }
        if ($name === 'srcset' && !aurora_sanitize_srcset($value)) {
            $el->removeAttribute($rawName);
            continue;
        }
        if (in_array($name, $rules['urlAttrs'], true)
            && !aurora_sanitize_url($value, $name === 'src' && $tag === 'img')) {
            $el->removeAttribute($rawName);
            continue;
        }
        if ($name === 'class') {
            $classes = [];
            foreach (preg_split('/\s+/', $value) ?: [] as $c) {
                if ($c !== '' && preg_match('~' . $rules['classPattern'] . '~', $c)
                    && !str_starts_with($c, $rules['classPrefixDeny'])) {
                    $classes[] = $c;
                }
            }
            if ($classes) {
                $el->setAttribute('class', implode(' ', $classes));
            } else {
                $el->removeAttribute($rawName);
            }
        }
    }
    if ($tag === 'a') {
        $target = $el->getAttribute('target');
        if ($target !== '' && $target !== '_blank' && $target !== '_self') {
            $el->removeAttribute('target');
        }
        if ($el->hasAttribute('target') && in_array('rel', $allowed, true)) {
            aurora_sanitize_rel($el);
        }
    }
    if ($tag === 'form' && $el->getAttribute('target') === '_blank' && in_array('rel', $allowed, true)) {
        aurora_sanitize_rel($el);
    }
}

/** Ensures a link (or blank-target form) carries noopener and noreferrer without losing rel tokens. */
function aurora_sanitize_rel(DOMElement $el): void
{
    $tokens = preg_split('/\s+/', trim($el->getAttribute('rel'))) ?: [];
    $tokens = array_values(array_filter($tokens, static function (string $token): bool {
        return $token !== '';
    }));
    $lower = array_map('strtolower', $tokens);
    if (!in_array('noopener', $lower, true)) {
        $tokens[] = 'noopener';
    }
    if (!in_array('noreferrer', $lower, true)) {
        $tokens[] = 'noreferrer';
    }
    $el->setAttribute('rel', implode(' ', $tokens));
}

/** Form controls keep only the attributes the browser sanitiser leaves on them. */
function aurora_sanitize_form_attribute(DOMElement $el, string $tag, string $name, string $value): bool
{
    static $inputTypes = ['text' => 1, 'email' => 1, 'search' => 1, 'tel' => 1, 'url' => 1,
        'number' => 1, 'range' => 1, 'date' => 1, 'time' => 1, 'datetime-local' => 1,
        'month' => 1, 'week' => 1, 'color' => 1, 'checkbox' => 1, 'radio' => 1,
        'submit' => 1, 'reset' => 1, 'button' => 1];
    static $enctypes = ['application/x-www-form-urlencoded' => 1, 'multipart/form-data' => 1, 'text/plain' => 1];
    $formName = '~^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$~';
    if ($tag === 'form') {
        if ($name === 'method') {
            $method = strtolower($value);
            if ($method !== '' && $method !== 'get' && $method !== 'post') return false;
        } elseif ($name === 'target') {
            if ($value !== '' && !in_array($value, ['_self', '_blank', '_parent', '_top'], true)) return false;
        } elseif ($name === 'enctype' && $value !== '' && !isset($enctypes[strtolower($value)])) {
            return false;
        }
    }
    if ($tag === 'input' && $name === 'type') {
        $type = strtolower($value);
        if (!isset($inputTypes[$type])) return false;
        if ($type !== 'text') $el->setAttribute('type', $type);
    }
    if ($tag === 'button') {
        if ($name === 'type' && !in_array(strtolower($value), ['submit', 'reset', 'button'], true)) return false;
        if ($name === 'formmethod') {
            $method = strtolower($value);
            if ($method !== '' && $method !== 'get' && $method !== 'post') return false;
        }
        if ($name === 'formtarget' && $value !== ''
            && !in_array($value, ['_self', '_blank', '_parent', '_top'], true)) return false;
    }
    if (in_array($tag, ['input', 'select', 'textarea', 'button'], true) && $name === 'name'
        && !preg_match($formName, $value)) return false;
    if ($tag === 'label' && $name === 'for' && !preg_match($formName, $value)) return false;
    if ($tag === 'input' && $name === 'list' && !preg_match($formName, $value)) return false;
    if (in_array($name, ['rows', 'cols', 'size', 'minlength', 'maxlength'], true)) {
        if (!is_numeric($value)) return false;
        $n = (float) $value;
        if ($n < 0 || $n > 10000) return false;
        $el->setAttribute($name, (string) (int) floor($n));
    }
    if (in_array($name, ['min', 'max', 'step'], true)
        && (strlen($value) > 40 || preg_match('~[\x00-\x1F\x7F<>]~', $value))) return false;
    if ($name === 'pattern' && (strlen($value) > 200 || preg_match('~[\x00-\x1F\x7F]~', $value))) return false;
    return true;
}

/** True when the iframe is a plain YouTube embed; its attributes are then fixed. */
function aurora_sanitize_youtube(DOMElement $el): bool
{
    $rules = aurora_sanitize_rules();
    $src = trim($el->getAttribute('src'));
    if (!preg_match('~' . $rules['youtubeEmbed'] . '~', $src)) {
        return false;
    }
    $names = [];
    foreach ($el->attributes as $attr) {
        $names[] = $attr->name;
    }
    foreach ($names as $name) {
        if (!in_array(strtolower($name), $rules['youtubeAttrs'], true)) {
            $el->removeAttribute($name);
        }
    }
    $el->setAttribute('src', $src);
    $el->setAttribute('loading', 'lazy');
    $el->setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    $el->setAttribute('allowfullscreen', '');
    $el->removeAttribute('srcdoc');
    // Drop fallback children so untrusted markup cannot become active if the frame is unwrapped.
    while ($el->firstChild !== null) {
        $el->removeChild($el->firstChild);
    }
    return true;
}

/** Walks a node's children and cleans them, depth-first. */
function aurora_sanitize_children(DOMNode $node, array $policy, int $depth = 0): void
{
    $rules = aurora_sanitize_rules();
    $child = $node->firstChild;
    while ($child !== null) {
        $next = $child->nextSibling;
        if ($child->nodeType === XML_COMMENT_NODE) {
            $node->removeChild($child);
        } elseif ($child instanceof DOMElement) {
            $tag = strtolower($child->nodeName);
            if ($depth > 200) {
                $node->removeChild($child);
            } elseif ($tag === 'iframe') {
                // A host that removes iframe from the allowlist removes embeds with them.
                if (!empty($policy['noIframes']) || !aurora_sanitize_youtube($child)) {
                    $node->removeChild($child);
                }
            } elseif (preg_match('~' . $rules['dropWithContent'] . '~i', $tag)) {
                $node->removeChild($child);
            } elseif (!in_array($tag, $policy['tags'], true)) {
                // Unknown wrapper: keep its text, drop the tag.
                aurora_sanitize_children($child, $policy, $depth + 1);
                while ($child->firstChild !== null) {
                    $node->insertBefore($child->firstChild, $child);
                }
                $node->removeChild($child);
            } else {
                aurora_sanitize_attributes($child, $tag, $policy);
                aurora_sanitize_children($child, $policy, $depth + 1);
            }
        } elseif (!in_array($child->nodeType, [XML_TEXT_NODE, XML_ELEMENT_NODE], true)) {
            $node->removeChild($child);
        }
        $child = $next;
    }
}

/** Sanitises an HTML fragment and returns the cleaned HTML. */
function aurora_sanitize_html(string $html, array $custom = []): string
{
    if (trim($html) === '') {
        return '';
    }
    $policy = aurora_sanitize_policy($custom);
    $dom = new DOMDocument('1.0', 'UTF-8');
    $previous = libxml_use_internal_errors(true);
    $dom->loadHTML(
        '<?xml encoding="utf-8" ?><body>' . $html . '</body>',
        LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET
    );
    libxml_clear_errors();
    libxml_use_internal_errors($previous);
    $body = $dom->getElementsByTagName('body')->item(0);
    if ($body === null) {
        return '';
    }
    aurora_sanitize_children($body, $policy);
    aurora_sanitize_flatten_forms($body);
    $out = '';
    foreach ($body->childNodes as $child) {
        $out .= $dom->saveHTML($child);
    }
    return $out;
}

/** Keeps one form when invalid nesting produced siblings: move the extra controls into the first. */
function aurora_sanitize_flatten_forms(DOMNode $root): void
{
    $forms = [];
    foreach ($root->ownerDocument->getElementsByTagName('form') as $form) {
        $forms[] = $form;
    }
    for ($i = 1; $i < count($forms); $i++) {
        $extra = $forms[$i];
        $first = $forms[0];
        while ($extra->firstChild !== null) {
            $first->appendChild($extra->firstChild);
        }
        if ($extra->parentNode !== null) $extra->parentNode->removeChild($extra);
    }
}

// CLI mode, used by the test suite: reads {"cases":[{"html": "...", "custom": {...}}]} on stdin
// and writes [{"html": "..."}] to stdout, so the corpus can be replayed against this file.
if (PHP_SAPI === 'cli' && isset($argv[0]) && realpath($argv[0]) === __FILE__) {
    $input = stream_get_contents(STDIN);
    $payload = json_decode($input === false ? '' : $input, true);
    if (!is_array($payload) || !isset($payload['cases']) || !is_array($payload['cases'])) {
        fwrite(STDERR, "expected {\"cases\": [...]} on stdin\n");
        exit(2);
    }
    $out = [];
    foreach ($payload['cases'] as $case) {
        $custom = isset($case['custom']) && is_array($case['custom']) ? $case['custom'] : [];
        $out[] = ['html' => aurora_sanitize_html((string)($case['html'] ?? ''), $custom)];
    }
    echo json_encode(['results' => $out], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
}
