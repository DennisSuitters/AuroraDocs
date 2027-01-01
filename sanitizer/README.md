# Server-side sanitisers

All runtimes read the same policy in `rules.json`: allowed tags and attributes, the property-aware
CSS value allowlist, URL schemes and link types, the YouTube-nocookie embed rule and the policy
version and digest (`policyHash`). Edit `rules.json` (then run `npm run build` for the browser
and PHP copies) and the runtimes follow it.

| Runtime | File | Reads the policy |
| --- | --- | --- |
| Browser (editor) | `js/aurora-sanitize.js` | generated from `rules.json` by `build-sanitize.js` |
| Node | `server/render.mjs` | mirrored constants, checked by `test/sanitizer-parity.mjs` and `test/sanitize-rules.mjs` |
| PHP | `sanitizer/sanitize.php` | generated copy in `sanitizer/rules.php` |
| Python | `sanitizer/sanitize.py` | reads `rules.json` directly at run time |

## Python (`sanitize.py`)

Pure Python 3 (standard library only). It reads `rules.json` from its own folder when it is
imported or run; there is no hand-copied allowlist to drift.

```python
import sys
sys.path.insert(0, "sanitizer")
from sanitize import sanitize_html, sanitize_report, policy_info, is_safe_url

clean = sanitize_html(untrusted_html)
clean = sanitize_html(untrusted_html, {"addTags": ["mark"], "addStyles": ["z-index"]})
result = sanitize_report(untrusted_html)   # {"html": "...", "report": {...}}
policy_info()                              # {"version": 1, "hash": "sha256:..."}
```

Options accept the JS camelCase keys or snake_case:

| Option | Meaning |
| --- | --- |
| `addTags` / `removeTags` | Extend or narrow the tag allowlist for one call. `removeTags: ["iframe"]` also removes embeds. |
| `addAttrs` | `{"tag": ["attr", ...]}` adds attributes per tag. |
| `addStyles` | Adds CSS properties; values use the conservative `default` value pattern. |
| `markup` | `html`, `plain` or `email`: applies the `markupLinkTypes` link restriction from `rules.json`. Unknown values use the rich-HTML set. |
| `allowYoutube` | Default `true`: keep a bare youtube-nocookie embed with fixed attributes and no children, as the browser and PHP sanitizers do. Pass `false` to drop every iframe, matching `server/render.mjs` `sanitize()` default. |

`sanitize_report()` returns the same report shape as the browser, Node and PHP runtimes:

```json
{
  "policyVersion": 1,
  "policyHash": "sha256:...",
  "changed": true,
  "counts": { "tags": 1, "unwrapped": 1, "attributes": 1, "styles": 1, "urls": 2, "values": 1 },
  "reasons": [{ "kind": "attributes", "target": "p@onclick", "reason": "event handler not allowed" }]
}
```

The report counts and reasons match the Node renderer on the shared corpus, including the mixed
document in `test/sanitize-report.mjs`.

### Command line

The module has a JSON stdin/stdout mode, used by `test/python-sanitize.mjs`:

```bash
printf '%s' '{"cases":[{"html":"<p onclick=\"x\">ok</p>","report":true}]}' | python3 sanitizer/sanitize.py
# {"results":[{"html":"<p>ok</p>","report":{...}}]}

printf '%s' '{"ops":[{"op":"is_safe_url","value":"javascript:alert(1)"}]}' | python3 sanitizer/sanitize.py
# {"results":[{"allowed":false}]}
```

Ops: `sanitize`, `sanitize_report`, `is_safe_url`, `is_safe_srcset` and `policy_info`. A payload
with neither `cases` nor `ops` exits `2` and prints the expected shape.

### How parity is checked

`test/python-sanitize.mjs` runs one Python process over:

- every payload in `test/sanitize-corpus.mjs`, comparing HTML and report counts/reasons with
  `server/render.mjs` for the default cases and checking the `present`/`absent` verdicts for the
  custom-option cases;
- every CSS case in `test/css-sanitize.mjs` (exact output match with the Node renderer);
- the URL corpus in `test/url-policy.mjs` under every option set (`allowData`, `allowSvg`,
  `allowContact`), compared with `scripts/link-policy.mjs`;
- the YouTube embed rule both ways, the `markupLinkTypes` profiles, the nesting limit and the CLI
  error path.

The check skips only when `python3` is missing, and fails in CI when it is missing.

### Limits and differences

- **Serialisation follows the Node tokenizer**, not a DOM parser, so it matches `server/render.mjs`
  byte for byte on the corpus. Malformed source that browsers or libxml repair differently (for
  example mis-nested paragraphs) can serialise differently from the browser or PHP runtimes; the
  security decisions are the same.
- **No `formatMarkup`/`render`/`toText`/`issues`.** The module returns sanitised HTML and the
  report. The `markup` option applies the policy's link-type restriction only; plain-text and
  email formatting stay in the browser, PHP and Node renderer.
- **Input bounds fixed like Node:** input is cut at 5 MB and nesting deeper than 200 levels is
  dropped with a `nesting limit` report reason.
- **No per-call `dropWithContent` override** (Node's internal option). The shared
  `dropWithContent` rule from `rules.json` always applies.
- **Custom options are supported on all calls** (`addTags`, `removeTags`, `addAttrs`, `addStyles`),
  like the browser and PHP runtimes. `server/render.mjs` `sanitize()` ignores them.
- **Python's `\w` is ASCII** in the class-name check (`re.ASCII`), matching JavaScript's `\w`, so
  non-ASCII class tokens are dropped as they are in the other runtimes.
