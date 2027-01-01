"""Reference server-side sanitiser for AuroraDocs content, in pure Python 3.

This runtime reads the shared policy from ``sanitizer/rules.json`` (tags, attributes, CSS value
allowlists, URL schemes, markup link types, the YouTube embed rule and the policy stamp). It has
no third-party dependencies: only the Python standard library is used.

The API mirrors ``server/render.mjs`` and ``sanitizer/sanitize.php``:

    from sanitize import sanitize_html, sanitize_report, policy_info

    clean = sanitize_html(untrusted_html)
    clean = sanitize_html(untrusted_html, {"addTags": ["mark"], "addStyles": ["z-index"]})
    result = sanitize_report(untrusted_html)   # {"html": ..., "report": {...}}
    policy_info()                              # {"version": 1, "hash": "sha256:..."}

Options (camelCase as in rules.json/JS or snake_case):

    addTags / add_tags          extra tags to allow
    removeTags / remove_tags    tags to remove (``iframe`` removes embeds too)
    addAttrs / add_attrs        {"tag": ["attr", ...]} extra attributes
    addStyles / add_styles      extra CSS properties, checked against the default value pattern
    markup                      "html" | "plain" | "email": restricts link types to the policy's
                                ``markupLinkTypes`` (unknown values use the rich-HTML set)
    allow_youtube / allowYouTube
                                keep a bare youtube-nocookie embed (default True; the policy carries
                                the rule, as the browser and PHP runtimes do). Pass False to drop
                                every iframe, matching ``server/render.mjs`` ``sanitize()`` default.

CLI mode (used by ``test/python-sanitize.mjs``): read a JSON object on stdin and write JSON on
stdout.

    {"cases": [{"html": "...", "custom": {...}, "report": false}]}
    {"ops": [{"op": "is_safe_url", "value": "...", "options": {...}},
             {"op": "policy_info"},
             {"op": "sanitize", "html": "...", "options": {...}, "report": false}]}

The policy digest and version always come from rules.json; nothing in this file copies the
allowlists.
"""

from __future__ import annotations

import functools
import json
import os
import re
import sys
from typing import Any, Dict, List, Optional, Sequence, Tuple

RULES_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "rules.json")
MAX_DEPTH = 200
MAX_LENGTH = 5 * 1024 * 1024
MARKUP_MODES = ("html", "plain", "email")
VOID = frozenset(("br", "hr", "img", "col", "source", "input"))
CONTROL_RE = re.compile(r"[\x00-\x1F\x7F<>]")

NAMED_ENTITIES = {
    "amp": "&", "lt": "<", "gt": ">", "quot": '"', "apos": "'", "nbsp": "\u00A0",
    "colon": ":", "sol": "/", "period": ".", "percnt": "%", "lpar": "(", "rpar": ")",
    "excl": "!", "tab": "\t", "newline": "\n",
}

ATTR_RE = re.compile(r"""([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?""")
TAG_NAME_RE = re.compile(r"^([a-zA-Z][a-zA-Z0-9:-]*)")
ENTITY_RE = re.compile(r"&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]+));")
SHOW_IF_TERM_RE = re.compile(
    r"^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}(?:(?:!=|~=|\\^=|\\$=|=)[^&|]{0,160})?$"
)
FORM_NAME_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.\[\]-]{0,63}$")
INPUT_TYPES = frozenset((
    "text", "email", "search", "tel", "url", "number", "range", "date", "time",
    "datetime-local", "month", "week", "color", "checkbox", "radio", "submit", "reset", "button",
))
FORM_ENCTYPES = frozenset(("application/x-www-form-urlencoded", "multipart/form-data", "text/plain"))
URL_TIGHTEN_RE = re.compile(r"[\x00-\x1F\x7F\s]+")
CONTROL_ONLY_RE = re.compile(r"[\x00-\x1F\x7F]")


@functools.lru_cache(maxsize=1)
def load_rules(path: Optional[str] = None) -> Dict[str, Any]:
    """Loads and caches the shared policy from sanitizer/rules.json."""
    source = path or os.environ.get("AURORA_SANITIZER_RULES") or RULES_PATH
    with open(source, "r", encoding="utf-8") as handle:
        rules = json.load(handle)
    if not isinstance(rules, dict) or "tags" not in rules or "attrs" not in rules:
        raise ValueError("rules.json does not hold the sanitiser policy")
    return rules


def _clear_cache() -> None:
    load_rules.cache_clear()


def policy_info() -> Dict[str, Any]:
    """The shared policy version and digest from rules.json."""
    rules = load_rules()
    return {"version": int(rules.get("version", 1)), "hash": str(rules.get("policyHash", ""))}


def new_report() -> Dict[str, Any]:
    info = policy_info()
    return {
        "policyVersion": info["version"],
        "policyHash": info["hash"],
        "changed": False,
        "counts": {"tags": 0, "unwrapped": 0, "attributes": 0, "styles": 0, "urls": 0, "values": 0},
        "reasons": [],
    }


def _note(report: Optional[Dict[str, Any]], kind: str, target: str, reason: str) -> None:
    if report is None:
        return
    report["counts"][kind] += 1
    report["reasons"].append({"kind": kind, "target": str(target), "reason": reason})
    report["changed"] = True


def escape_text(value: str) -> str:
    return value.replace("<", "&lt;").replace(">", "&gt;")


def escape_attr(value: str) -> str:
    return (value.replace("&", "&amp;").replace('"', "&quot;")
            .replace("<", "&lt;").replace(">", "&gt;"))


def decode_entities(value: str) -> str:
    def replace(match: "re.Match[str]") -> str:
        dec, hexv, name = match.groups()
        if dec is not None or hexv is not None:
            code = int(dec) if dec is not None else int(hexv, 16)
            if 0 < code <= 0x10FFFF:
                try:
                    return chr(code)
                except ValueError:
                    return match.group(0)
            return match.group(0)
        return NAMED_ENTITIES.get(str(name).lower(), match.group(0))

    return ENTITY_RE.sub(replace, value)


@functools.lru_cache(maxsize=512)
def _compile(pattern: str, ascii_only: bool = False) -> "re.Pattern[str]":
    return re.compile(pattern, re.IGNORECASE | (re.ASCII if ascii_only else 0))


def _matches(pattern: Optional[str], value: str, ascii_only: bool = False) -> bool:
    if not pattern:
        return False
    return _compile(pattern, ascii_only).search(value) is not None


def _js_trim(value: Any) -> str:
    return str(value if value is not None else "").strip()


def normalize_markup(value: Any) -> str:
    mode = str(value if value is not None else "").strip().lower()
    return mode if mode in MARKUP_MODES else "html"


def link_types_for(markup: Any) -> List[str]:
    rules = load_rules()
    types = rules.get("markupLinkTypes", {})
    key = str(markup or "html")
    # An empty list is a real policy (plain allows no typed links), not a missing value.
    chosen = types[key] if key in types else (types.get("html") or [])
    valid = rules.get("linkTypes", {})
    out: List[str] = []
    for item in chosen:
        if item in valid and item not in out:
            out.append(item)
    return out


def type_of_href(href: Any) -> Optional[str]:
    rules = load_rules()
    value = URL_TIGHTEN_RE.sub("", str(href if href is not None else "")).strip()
    for name, schemes in rules.get("linkTypes", {}).items():
        if not schemes:
            continue
        regex = "^(?:" + "|".join(str(s) for s in schemes) + "):"
        if _matches(regex, value):
            return str(name)
    return None


def is_safe_url(value: Any, options: Optional[Dict[str, Any]] = None) -> bool:
    """The shared URL policy (scripts/link-policy.mjs) with the same options."""
    opts = options or {}
    rules = load_rules()
    v = URL_TIGHTEN_RE.sub("", str(value if value is not None else ""))
    if not v or "\\" in v:
        return False
    if re.match(r"^(?:javascript|vbscript|livescript):", v, re.IGNORECASE):
        return False
    schemes = rules.get("schemes", {})
    if re.match(r"^data:", v, re.IGNORECASE):
        allow_data = bool(opts.get("allowData", opts.get("allow_data", False)))
        if not allow_data:
            return False
        allow_svg = bool(opts.get("allowSvg", opts.get("allow_svg", False)))
        source = schemes.get("img") if allow_svg else schemes.get("default")
        return _matches(source, v)
    allow_contact = opts.get("allowContact", opts.get("allow_contact", True))
    if allow_contact is False and re.match(r"^[a-z][a-z0-9+.-]*:", v, re.IGNORECASE) \
            and not re.match(r"^https?:", v, re.IGNORECASE):
        return False
    return _matches(schemes.get("href"), v)


def is_safe_srcset(value: Any) -> bool:
    parts = str(value if value is not None else "").split(",")
    if len(parts) > 12:
        return False
    seen = set()
    for part in parts:
        tokens = part.strip().split()
        if not tokens or len(tokens) > 2:
            return False
        url = tokens[0]
        if not url or CONTROL_ONLY_RE.search(url):
            return False
        if re.match(r"^data:", url, re.IGNORECASE):
            return False
        if re.match(r"^[a-z][a-z0-9+.-]*:", url, re.IGNORECASE) \
                and not re.match(r"^https?:", url, re.IGNORECASE):
            return False
        if len(tokens) == 2:
            descriptor = tokens[1]
            if not re.match(r"^\d+(?:\.\d+)?[wx]$", descriptor) \
                    or float(descriptor[:-1]) <= 0 or descriptor in seen:
                return False
            seen.add(descriptor)
    return True


def safe_show_if(value: Any) -> bool:
    text = _js_trim(value)
    if not text or len(text) > 500 or CONTROL_RE.search(text):
        return False
    for group in text.split("|"):
        for term in group.split("&"):
            if not SHOW_IF_TERM_RE.search(term.strip()):
                return False
    return True


def _get_option(options: Optional[Dict[str, Any]], camel: str, snake: str, default: Any = None) -> Any:
    if not options:
        return default
    if camel in options:
        return options[camel]
    if snake in options:
        return options[snake]
    return default


def _policy(base: Dict[str, Any], options: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """The default policy plus per-call additions/removals, same shape as the JS/PHP policy."""
    tags = list(base.get("tags", []))
    attrs: Dict[str, List[str]] = {k: list(v) for k, v in (base.get("attrs") or {}).items()}
    styles = list(base.get("styles", []))
    no_iframes = False
    if options:
        add_tags = _get_option(options, "addTags", "add_tags") or []
        remove_tags = _get_option(options, "removeTags", "remove_tags") or []
        add_attrs = _get_option(options, "addAttrs", "add_attrs") or {}
        add_styles = _get_option(options, "addStyles", "add_styles") or []
        tags.extend(str(t) for t in add_tags)
        removed = {str(t) for t in remove_tags}
        if removed:
            tags = [t for t in tags if t not in removed]
            no_iframes = "iframe" in removed
        for tag, names in add_attrs.items():
            attrs.setdefault(str(tag), [])
            attrs[str(tag)] = attrs[str(tag)] + [str(n) for n in names]
        styles.extend(str(s) for s in add_styles)
    return {
        "tags": set(tags),
        "attrs": attrs,
        "styles": set(styles),
        "noIframes": no_iframes,
    }


def clean_style(css: str, policy: Dict[str, Any], report: Optional[Dict[str, Any]] = None,
                tag: str = "") -> str:
    rules = load_rules()
    values = rules.get("styleValues", {})
    allowed = policy["styles"]
    kept: List[str] = []
    for decl in str(css or "").split(";"):
        if not decl.strip():
            continue
        idx = decl.find(":")
        if idx < 0:
            target = decl.strip()[:40] or "style"
            _note(report, "styles", tag + "@" + target, "malformed style declaration")
            continue
        prop = decl[:idx].strip().lower()
        val = decl[idx + 1:].strip()
        if prop not in allowed:
            _note(report, "styles", tag + "@" + (prop or "style"), "style property not allowed")
            continue
        if not val or CONTROL_RE.search(val):
            _note(report, "styles", tag + "@" + prop, "unsafe style value")
            continue
        val = re.sub(r"\s+", " ", val)
        pattern = values.get(prop) or values.get("default")
        if not pattern or not _matches(pattern, val):
            _note(report, "styles", tag + "@" + prop, "unsafe style value")
            continue
        kept.append(prop + ": " + val)
    return "; ".join(kept)


def clean_class(value: str, report: Optional[Dict[str, Any]] = None, tag: str = "") -> str:
    rules = load_rules()
    pattern = rules.get("classPattern")
    prefix = str(rules.get("classPrefixDeny", ""))
    kept: List[str] = []
    for token in re.split(r"\s+", str(value or "")):
        if not token:
            continue
        ok = _matches(pattern, token, ascii_only=True) and not token.startswith(prefix)
        if ok:
            kept.append(token)
        else:
            _note(report, "values", tag + "@class", "unsafe class token")
    return " ".join(kept)


def _ensure_rel_attrs(attrs: List[List[str]]) -> None:
    at = -1
    tokens: List[str] = []
    lower = set()
    index = 0
    while index < len(attrs):
        if attrs[index][0] != "rel":
            index += 1
            continue
        if at < 0:
            at = index
            tokens = [t for t in re.split(r"\s+", str(attrs[index][1])) if t]
            lower.update(t.lower() for t in tokens)
        else:
            attrs.pop(index)
            continue
        index += 1
    if "noopener" not in lower:
        tokens.append("noopener")
    if "noreferrer" not in lower:
        tokens.append("noreferrer")
    joined = " ".join(tokens)
    if at < 0:
        attrs.append(["rel", joined])
    else:
        attrs[at] = ["rel", joined]


def _js_number(value: str) -> Optional[float]:
    text = value.strip()
    if text == "":
        return 0.0
    if re.match(r"^[+-]?0[xX][0-9a-fA-F]+$", text):
        try:
            return float(int(text, 16))
        except ValueError:
            return None
    try:
        return float(text)
    except (TypeError, ValueError):
        return None


def clean_attrs(tag: str, raw_attrs: Sequence[Tuple[str, str]], options: Dict[str, Any],
                policy: Dict[str, Any], report: Optional[Dict[str, Any]] = None) -> List[List[str]]:
    rules = load_rules()
    allowed = list((policy["attrs"].get("*") or [])) + list((policy["attrs"].get(tag) or []))
    data_attr = rules.get("dataAttrPattern")
    url_attrs = set(rules.get("urlAttrs", []))
    out: List[List[str]] = []
    for name, value in raw_attrs:
        an = str(name).lower()
        at = tag + "@" + an
        if an.startswith("on"):
            _note(report, "attributes", at, "event handler not allowed")
            continue
        if an not in allowed and not _matches(data_attr, an):
            _note(report, "attributes", at, "attribute not allowed")
            continue
        if an == "data-ad-show-if" and not safe_show_if(value):
            _note(report, "values", at, "invalid conditional expression")
            continue
        if an == "contenteditable" and str(value).lower() != "false":
            _note(report, "values", at, "invalid contenteditable value")
            continue
        if an == "aria-hidden" and not re.match(r"^(?:true|false)$", str(value).strip(), re.IGNORECASE):
            _note(report, "values", at, "invalid aria-hidden value")
            continue
        if an == "style":
            if not str(value).strip():
                _note(report, "attributes", at, "empty style")
                continue
            st = clean_style(str(value), policy, report, tag)
            if st:
                out.append(["style", st])
            continue
        if an in url_attrs and not is_safe_url(value, {
            "allowData": True, "allowSvg": an == "src" and tag == "img"
        }):
            _note(report, "urls", at, "unsafe URL")
            continue
        markup = options.get("markup")
        if an == "href" and tag == "a" and markup:
            link_type = type_of_href(value)
            if link_type and link_type not in link_types_for(markup):
                _note(report, "urls", at, "link type not allowed in " + str(markup) + " profile")
                continue
        if an == "srcset" and not is_safe_srcset(value):
            _note(report, "urls", at, "unsafe srcset")
            continue
        if an == "class":
            cls = clean_class(str(value), report, tag)
            if cls:
                out.append(["class", cls])
            continue
        out.append([an, str(value)])

    if tag == "a":
        index = len(out) - 1
        while index >= 0:
            if out[index][0] == "target":
                val = out[index][1]
                if val != "" and val != "_blank" and val != "_self":
                    _note(report, "values", "a@target", "target not allowed")
                    out.pop(index)
            index -= 1
        if "rel" in allowed and any(item[0] == "target" for item in out):
            _ensure_rel_attrs(out)

    is_form = tag in ("form", "fieldset", "legend", "label", "input", "select", "option",
                      "optgroup", "textarea", "button", "datalist")
    if not is_form:
        return out

    kept: List[List[str]] = []
    for name, value in out:
        at = tag + "@" + name

        def drop(reason: str) -> None:
            _note(report, "values", at, reason)

        if name == "method" and tag == "form" and not re.match(r"^(?:get|post)$", value, re.IGNORECASE):
            drop("invalid form value")
            continue
        if name == "method" and tag != "form":
            drop("invalid form value")
            continue
        if name == "target" and tag in ("form", "button") \
                and value not in ("_self", "_blank", "_parent", "_top"):
            drop("target not allowed")
            continue
        if name == "enctype" and tag == "form" and value.lower() not in FORM_ENCTYPES:
            drop("invalid form value")
            continue
        if name == "enctype" and tag != "form":
            drop("invalid form value")
            continue
        if name == "formmethod" and not re.match(r"^(?:get|post)$", value, re.IGNORECASE):
            drop("invalid form value")
            continue
        if name == "formtarget" and value not in ("_self", "_blank", "_parent", "_top"):
            drop("invalid form value")
            continue
        if name == "formenctype" and value.lower() not in FORM_ENCTYPES:
            drop("invalid form value")
            continue
        if name == "type" and tag == "input" and value.lower() not in INPUT_TYPES:
            drop("invalid form value")
            continue
        if name == "type" and tag == "input":
            kept.append([name, value.lower()])
            continue
        if name == "type" and tag == "button" \
                and not re.match(r"^(?:submit|reset|button)$", value, re.IGNORECASE):
            drop("invalid form value")
            continue
        if name == "name" and tag in ("input", "select", "textarea", "button") \
                and not FORM_NAME_RE.search(value):
            drop("invalid form value")
            continue
        if name == "for" and tag == "label" and not FORM_NAME_RE.search(value):
            drop("invalid form value")
            continue
        if name == "list" and tag == "input" and not FORM_NAME_RE.search(value):
            drop("invalid form value")
            continue
        if name in ("rows", "cols", "size", "minlength", "maxlength"):
            number = _js_number(value)
            if number is None or number != number or number < 0 or number > 10000:
                drop("invalid form value")
                continue
            kept.append([name, str(int(number // 1))])
            continue
        if name in ("min", "max", "step") and (len(value) > 40 or CONTROL_RE.search(value)):
            drop("invalid form value")
            continue
        if name == "pattern" and (len(value) > 200 or CONTROL_ONLY_RE.search(value)):
            drop("invalid form value")
            continue
        kept.append([name, value])

    if tag == "form" and any(item[0] == "target" and item[1] == "_blank" for item in kept) \
            and "rel" in allowed:
        _ensure_rel_attrs(kept)
    return kept


def youtube_embed(raw_attrs: Sequence[Tuple[str, str]]) -> str:
    rules = load_rules()
    allowed_names = list(rules.get("youtubeAttrs", []))
    allowed = set(allowed_names)
    attrs: Dict[str, str] = {}
    for raw_name, raw_value in raw_attrs:
        name = str(raw_name).lower()
        if name not in allowed or name in attrs:
            continue
        attrs[name] = str(raw_value)
    src = str(attrs.get("src", "")).strip()
    if not _matches(rules.get("youtubeEmbed"), src):
        return ""
    attrs["src"] = src
    attrs["loading"] = "lazy"
    attrs["referrerpolicy"] = "strict-origin-when-cross-origin"
    attrs["allowfullscreen"] = ""
    parts = ["<iframe"]
    for name in allowed_names:
        if name in attrs:
            parts.append(' ' + name + '="' + escape_attr(attrs[name]) + '"')
    parts.append("></iframe>")
    return "".join(parts)


def _parse_tag(text: str, i: int) -> Optional[Dict[str, Any]]:
    j = i
    quote: Optional[str] = None
    while j < len(text):
        ch = text[j]
        if quote:
            if ch == quote:
                quote = None
        elif ch in ('"', "'"):
            quote = ch
        elif ch == ">":
            break
        j += 1
    if j >= len(text):
        return None
    body = text[i:j]
    self_closing = bool(re.search(r"/\s*$", body))
    if self_closing:
        body = re.sub(r"/\s*$", "", body)
    name_match = TAG_NAME_RE.match(body)
    if not name_match:
        return None
    name = name_match.group(1).lower()
    rest = body[name_match.end():]
    attrs: List[Tuple[str, str]] = []
    for m in ATTR_RE.finditer(rest):
        if not m.group(1):
            continue
        raw = m.group(2) if m.group(2) is not None else (
            m.group(3) if m.group(3) is not None else (m.group(4) if m.group(4) is not None else ""))
        attrs.append((m.group(1), decode_entities(raw)))
    return {"name": name, "attrs": attrs, "selfClosing": self_closing, "end": j + 1}


def _sanitize_internal(html: Any, options: Dict[str, Any],
                       report: Optional[Dict[str, Any]]) -> str:
    rules = load_rules()
    policy = _policy(rules, options)
    text = str(html if html is not None else "")[:MAX_LENGTH]
    allow = policy["tags"]
    drop_re = _compile(rules.get("dropWithContent") or "")
    allow_youtube = bool(_get_option(options, "allowYoutube", "allow_youtube", True))
    no_iframes = policy["noIframes"]
    out: List[str] = []
    stack: List[str] = []
    skipped_forms = 0

    def close_to(name: str) -> None:
        try:
            at = len(stack) - 1 - stack[::-1].index(name)
        except ValueError:
            return
        while len(stack) > at:
            out.append("</" + stack.pop() + ">")

    i = 0
    while i < len(text):
        lt = text.find("<", i)
        if lt < 0:
            out.append(escape_text(text[i:]))
            break
        if lt > i:
            out.append(escape_text(text[i:lt]))

        if text.startswith("<!--", lt):
            end = text.find("-->", lt + 4)
            i = len(text) if end < 0 else end + 3
            continue
        if text.startswith("<!", lt) or text.startswith("<?", lt):
            end = text.find(">", lt)
            i = len(text) if end < 0 else end + 1
            continue

        if lt + 1 < len(text) and text[lt + 1] == "/":
            end = text.find(">", lt)
            if end < 0:
                break
            name = text[lt + 2:end].strip().lower()
            if name == "form" and skipped_forms > 0:
                skipped_forms -= 1
                i = end + 1
                continue
            close_to(name)
            i = end + 1
            continue

        tag = _parse_tag(text, lt + 1)
        if tag is None:
            out.append("&lt;")
            i = lt + 1
            continue
        i = tag["end"]
        name = tag["name"]

        if name == "form" and "form" in stack:
            skipped_forms += 1
            _note(report, "tags", "form", "nested form removed")
            continue

        if name == "iframe" and allow_youtube and not no_iframes:
            embed = youtube_embed(tag["attrs"])
            if embed:
                out.append(embed)
                close = re.search(r"</iframe\b[^>]*>", text[i:], re.IGNORECASE)
                i = i + close.start() + len(close.group(0)) if close else len(text)
                continue

        if drop_re.search(name):
            if name == "iframe":
                _note(report, "tags", name,
                      "unsafe iframe removed" if (allow_youtube and not no_iframes) else "iframe not allowed")
            else:
                _note(report, "tags", name, "element removed with content")
            re_tag = re.compile(r"<\s*/?\s*" + re.escape(name) + r"\b", re.IGNORECASE)
            depth = 1
            pos = i
            while True:
                match = re_tag.search(text, pos)
                if not match:
                    break
                closing = match.start() + 1 < len(text) and text[match.start() + 1] == "/"
                depth += -1 if closing else 1
                if depth == 0:
                    gt = text.find(">", match.start())
                    i = gt + 1 if gt >= 0 else len(text)
                    break
                pos = match.start() + 1
            if depth != 0:
                i = len(text)
            continue

        if name not in allow:
            _note(report, "unwrapped", name, "unknown element unwrapped")
            continue

        if len(stack) >= MAX_DEPTH:
            _note(report, "tags", name, "nesting limit")
            i = len(text)
            break

        attrs = clean_attrs(name, tag["attrs"], options, policy, report)
        out.append("<" + name + "".join(
            ' ' + n + '="' + escape_attr(v) + '"' for n, v in attrs) + ">")
        if name not in VOID and not tag["selfClosing"]:
            stack.append(name)

    while stack:
        out.append("</" + stack.pop() + ">")
    return "".join(out)


def sanitize_html(html: Any, options: Optional[Dict[str, Any]] = None) -> str:
    """Sanitises an HTML fragment and returns the cleaned markup."""
    return _sanitize_internal(html, dict(options or {}), None)


def sanitize_report(html: Any, options: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Same as sanitize_html(), plus structured counts and reasons for dropped items."""
    report = new_report()
    clean = _sanitize_internal(html, dict(options or {}), report)
    return {"html": clean, "report": report}


def _run_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    if isinstance(payload.get("cases"), list):
        results = []
        want_all_reports = bool(payload.get("report"))
        for case in payload["cases"]:
            custom = case.get("custom") if isinstance(case.get("custom"), dict) else {}
            if want_all_reports or case.get("report"):
                results.append(sanitize_report(str(case.get("html", "")), custom))
            else:
                results.append({"html": sanitize_html(str(case.get("html", "")), custom)})
        return {"results": results}
    results = []
    for op in payload.get("ops", []):
        kind = op.get("op")
        options = op.get("options") if isinstance(op.get("options"), dict) else (
            op.get("custom") if isinstance(op.get("custom"), dict) else {})
        if kind == "sanitize":
            value = sanitize_html(str(op.get("html", "")), options)
            if op.get("report"):
                results.append(sanitize_report(str(op.get("html", "")), options))
            else:
                results.append({"html": value})
        elif kind == "sanitize_report":
            results.append(sanitize_report(str(op.get("html", "")), options))
        elif kind == "is_safe_url":
            results.append({"allowed": is_safe_url(op.get("value", ""), options)})
        elif kind == "is_safe_srcset":
            results.append({"allowed": is_safe_srcset(op.get("value", ""))})
        elif kind == "policy_info":
            results.append(policy_info())
        else:
            results.append({"error": "unknown op: " + str(kind)})
    return {"results": results}


def main(argv: Optional[Sequence[str]] = None) -> int:
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw or "{}")
    except json.JSONDecodeError as err:
        sys.stderr.write("invalid JSON on stdin: " + str(err) + "\n")
        return 2
    if not isinstance(payload, dict) or ("cases" not in payload and "ops" not in payload):
        sys.stderr.write('expected {"cases": [...]} or {"ops": [...]} on stdin\n')
        return 2
    output = _run_payload(payload)
    sys.stdout.write(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main())
