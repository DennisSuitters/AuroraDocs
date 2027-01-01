#!/bin/bash
# Runs the AuroraDocs checks in this folder against the demo pages, in one command.
#
# It starts a static server itself on port 8765 (AD_PORT changes it), serving the project
# root and the sibling AuroraToasts project at /AuroraToasts/. Checks read the base URL from
# AD_BASE. Each check exits 0 on pass.
#
# Requirements:
#   npm install            (installs playwright-core and jsdom, from package.json)
#   Chromium               CHROME, or the first chromium/chrome binary in /usr/bin
#   python3                for the workflow syntax check
#
# Usage:
#   bash test/run-all.sh                     every check, one at a time
#   bash test/run-all.sh --only markdown     only the checks whose name contains "markdown"
#   bash test/run-all.sh --jobs 4            four at a time (a check that starts its own server, or
#                                            rebuilds the output, runs alone)
#
# `--jobs` is for the local loop: the timing history CI compares against is only meaningful when the
# checks run one at a time, so CI keeps the default.

set -u
START_SECONDS=$(date +%s)
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$HERE")"
ONLY=""
JOBS=1
while [ $# -gt 0 ]; do
  case "$1" in
    --only) [ $# -ge 2 ] || { echo "--only needs a pattern" >&2; exit 2; }; ONLY="$2"; shift 2 ;;
    --only=*) ONLY="${1#*=}"; shift ;;
    --jobs) [ $# -ge 2 ] || { echo "--jobs needs a number" >&2; exit 2; }; JOBS="$2"; shift 2 ;;
    --jobs=*) JOBS="${1#*=}"; shift ;;
    -h|--help) grep '^#' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//' | head -12; exit 0 ;;
    *) echo "unknown option: $1 (try --only <pattern>, --jobs <n>, --help)" >&2; exit 2 ;;
  esac
done
case "$JOBS" in
  ''|*[!0-9]*) echo "--jobs needs a positive whole number, not '$JOBS'" >&2; exit 2 ;;
esac
if [ "$JOBS" -lt 1 ]; then echo "--jobs needs a positive whole number" >&2; exit 2; fi
# Chromium: honour CHROME, otherwise use the first common binary that exists. The checks
# launch it themselves, so a wrong path fails every browser check.
if [ -z "${CHROME:-}" ]; then
  for candidate in /usr/bin/chromium /usr/bin/chromium-browser /usr/bin/google-chrome /usr/bin/google-chrome-stable; do
    if [ -x "$candidate" ]; then CHROME="$candidate"; break; fi
  done
fi
if [ -z "${CHROME:-}" ] || [ ! -x "$CHROME" ]; then
  echo "FAIL  Chromium not found. Set CHROME=/path/to/chrome (got: ${CHROME:-no candidate})." >&2
  exit 2
fi
export CHROME

if [ ! -d "$ROOT/node_modules/playwright-core" ]; then
  echo "playwright-core is not installed. Run: npm install" >&2
  exit 2
fi

# The checks need Node >= 22 (playwright-core needs 20, the jsdom/Markdown checks need 22).
# AURORA_NODE points them at another binary — a Node 22 install, or bun, which reports a
# Node-compatible version — without changing the system default.
if [ -n "${AURORA_NODE:-}" ]; then
  if [ ! -x "$AURORA_NODE" ]; then
    echo "FAIL  AURORA_NODE=$AURORA_NODE is not executable" >&2
    exit 2
  fi
  SHIM="$(mktemp -d)"
  ln -s "$AURORA_NODE" "$SHIM/node"
  PATH="$SHIM:$PATH"
  export PATH
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "FAIL  these checks need Node >= 22 (see .nvmrc); this is node ${NODE_MAJOR:-unknown} ($(command -v node))." >&2
  echo "      Use nvm use, install Node 22, or point the checks at one: AURORA_NODE=/path/to/node22 npm test" >&2
  exit 2
fi

# The checks request this base URL. They must be served from THIS folder, so the harness
# refuses to start if something else already holds the port — a stale server there would
# otherwise make the whole suite pass or fail against a different copy of the project.
free_port() { ! (exec 3<>"$1") 2>/dev/null; }
PORT="${AD_PORT:-8765}"

if ! free_port "/dev/tcp/127.0.0.1/$PORT"; then
  # An explicit AD_PORT means the caller wants that port, so refuse. Otherwise 8765 was
  # only the default and something unrelated holds it: pick a free port instead of making
  # the whole suite unusable on a machine that happens to run another server there.
  if [ -n "${AD_PORT:-}" ]; then
    echo "FAIL  port $PORT is already in use, so these checks would test another server." >&2
    echo "      Stop what is listening there, then run npm test again. It is:" >&2
    command -v ss >/dev/null 2>&1 && ss -ltnp 2>/dev/null | grep ":$PORT " >&2
    exit 2
  fi
  found=0
  for p in $(seq 8766 8800); do
    # 8771 belongs to the file-manager backend check, which starts PHP there itself.
    if [ "$p" = 8771 ]; then continue; fi
    if free_port "/dev/tcp/127.0.0.1/$p"; then PORT=$p; found=1; break; fi
  done
  if [ "$found" -ne 1 ]; then
    echo "FAIL  no free port between 8765 and 8800 for the test server." >&2
    exit 2
  fi
  echo "note: port 8765 is in use; the checks will use $PORT (set AD_PORT to choose)."
fi
BASE="http://127.0.0.1:$PORT"
export AD_BASE="$BASE"

PIDS=()
cleanup() {
  for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null; done
  [ -n "${SHIM:-}" ] && rm -rf "$SHIM"
  [ -n "${TIMINGS:-}" ] && rm -f "$TIMINGS"
  [ -n "${RESULTS:-}" ] && rm -f "$RESULTS"
  [ -n "${SLOWER:-}" ] && rm -f "$SLOWER"
  [ -n "${HISTORY:-}" ] && rm -f "$HISTORY"
}
trap cleanup EXIT

node "$ROOT/scripts/serve.mjs" --port "$PORT" --host 127.0.0.1 > "$HERE/.server-$PORT.log" 2>&1 & PIDS+=($!)

# Wait until it answers, then prove it is serving this folder before trusting 100+ checks to it.
ready=0
for _ in $(seq 1 50); do
  if curl -fsS "$BASE/package.json" >/dev/null 2>&1; then ready=1; break; fi
  sleep 0.2
done
if [ "$ready" -ne 1 ]; then
  echo "FAIL  the test server did not answer on $BASE (see test/.server-$PORT.log)" >&2
  exit 2
fi
LOCAL_SUM=$(sha256sum "$ROOT/css/auroradocs.css" | cut -d' ' -f1)
SERVED_SUM=$(curl -fsS "$BASE/css/auroradocs.css" | sha256sum | cut -d' ' -f1)
if [ "$LOCAL_SUM" != "$SERVED_SUM" ]; then
  echo "FAIL  $BASE is not serving this folder (css/auroradocs.css differs), so the checks would be meaningless." >&2
  exit 2
fi

cd "$HERE" || exit 2
# The whole suite is capped by time.suiteMinutes, but a total alone cannot say which check got
# slower. Each check's duration is recorded and the slowest are printed at the end, and a check that
# got slower than the runs before it is named too; each outcome is recorded as well, so a check that
# fails intermittently can be recognised on a later run.
TIMINGS=$(mktemp)
RESULTS=$(mktemp)
SLOWER=$(mktemp)
HISTORY=$(mktemp)
# PIDs of the checks running under --jobs. The trap's array is for the servers this script starts.
POOL=()
matches_only() { [ -z "$ONLY" ] || case "$1" in *"$ONLY"*) return 0 ;; *) return 1 ;; esac; }
now_ms() {
  local ns
  ns=$(date +%s%N 2>/dev/null) || { echo $(( $(date +%s) * 1000 )); return; }
  case "$ns" in
    *N) echo $(( $(date +%s) * 1000 )) ;;
    *) echo $(( ns / 1000000 )) ;;
  esac
}
execute() {
  local name="$1" limit="$2" started status=0; shift 2
  started=$(now_ms)
  timeout "$limit" "$@" > ".out-$name.log" 2>&1 || status=$?
  # The limit is recorded beside the duration: a check that finishes just inside its timeout is one
  # slow machine away from a red run, and only the limit says whether that is close.
  echo "$(( $(now_ms) - started )) $name $limit" >> "$TIMINGS"
  if [ "$status" -eq 0 ]; then
    echo "PASS  $name"; echo "pass $name" >> "$RESULTS"
  elif [ "$status" -eq 124 ]; then
    # `timeout` killed the check at its limit, so its log was cut off wherever it happened to be —
    # empty, or mid-line. Sending the reader there alone makes a hang look like an ordinary red
    # assertion, when the fix is a slower machine or a larger limit rather than the diff.
    echo "FAIL  $name (timed out at its ${limit}s limit)"; echo "fail $name" >> "$RESULTS"
  else
    echo "FAIL  $name (see test/.out-$name.log)"; echo "fail $name" >> "$RESULTS"
  fi
  return "$status"
}
# Start a check, or run it now when the pool is full. `wait` on the oldest PID needs no wait -n,
# which macOS's bash 3.2 does not have.
launch() {
  local limit="$1" name="$2"; shift 2
  matches_only "$name" || return 0
  if [ "$JOBS" -le 1 ]; then execute "$name" "$limit" "$@"; return 0; fi
  execute "$name" "$limit" "$@" &
  POOL+=("$!")
  while [ "${#POOL[@]}" -ge "$JOBS" ]; do wait "${POOL[0]}"; POOL=("${POOL[@]:1}"); done
  return 0
}
run_slow() { launch 400 "$@"; }
run() { launch 150 "$@"; }
# A check that binds a fixed port, or writes the build output, cannot share the machine with the
# pool: two writers of dist/ hand each other half a file, and a reader takes the half it finds.
run_alone() {
  local pid
  matches_only "$1" || return 0
  # Bash 3.2 treats an empty "${POOL[@]}" as unset under `set -u`; the + form is safe on both.
  for pid in ${POOL[@]+"${POOL[@]}"}; do wait "$pid"; done
  POOL=()
  execute "$1" 150 "${@:2}"
}
skip() { echo "skip $1" >> "$RESULTS"; echo "SKIP  $1 ($2)"; }

# Each line: name, then the command. Keep this list in step with the test files.
run seo-marks            node seo-marks.mjs
run savehtml             node savehtml2.mjs
run empty-save           node empty-save.mjs
run busy-overlay         node busyshot.mjs
run font-popover         node fontpop.mjs
run toc-popover          node toconly.mjs
run blocks               node blocks-check.mjs
run seo-typing-lock      node seo-typelock.mjs
run seo-focus-return     node seo-focus.mjs
run bottom-popover       node bottom-measure.mjs
run markdown-escape      node escapeExport.js
run markdown-roundtrip   node roundtrip.js
run markdown-typed       node allowOn.js
run dialog-engine        node dialog-engine.mjs
run fm-adoption          node fm-adoption.mjs
run page-theme           node page-theme.mjs
run create-multi         node create-multi.mjs
run auto-init            node auto-init.mjs
run lazy-init            node lazy-init.mjs
run lang-cache           node lang-cache.mjs
run many-editors         node many-editors.mjs
if command -v php >/dev/null 2>&1; then
  run_alone fm-backend   node fm-backend.mjs      # needs the php CLI; its server holds port 8771
else
  skip fm-backend "php CLI not found"
fi
run col-resize           node colresize.mjs
run col-persist          node colresize-persist.mjs
run col-merged           node colresize-merged2.mjs
run col-undo             node colresize-undo.mjs
run col-handle-follow   node colresize-handle-follow.mjs
run tables-example      node tables-example.mjs
run ctx-table-plugins   node ctx-table-plugins.mjs
run markdown-live       node markdown-live.mjs
run dropdown-scroll  node dropdown-scroll.mjs
run popup-keyboard  node popup-keyboard.mjs
run mention-escape  node mention-escape.mjs
run slash-highlight  node slash-highlight.mjs
run markdown-reference  node markdown-reference.mjs
run markdown-inline-tasks  node markdown-inline-tasks.mjs
run markdown-reference-states  node markdown-reference-states.mjs
run nested-lists-footer  node nested-lists-footer.mjs
run markdown-reference-tablet  node markdown-reference-tablet.mjs
run markup-modes       node markup-modes.mjs
run email-markup        node email-markup.mjs
run image-no-resize     node image-no-resize.mjs
run markup-integration  node markup-integration.mjs
run search-bar-layout  node search-bar-layout.mjs
run table-regress        node table-regress.mjs
run dialog-labels        node dialog-labels.mjs
run threshold            node threshold3.mjs
run seo-example          node seo-example.mjs
run all-examples         node all-examples.mjs
run link-suggest         node link-suggest.mjs
run alt-prompt           node alt-prompt.mjs
run footnotes           node footnotes.mjs
run emoji-popup         node emoji-popup.mjs
run sanitiser            node san-check.mjs
run sanitizer-parity     node sanitizer-parity.mjs
run sanitize-css         node css-sanitize.mjs
run url-policy           node url-policy.mjs
run capped-fetch         node capped-fetch.mjs
run network-helper       node network-helper.mjs
run profile-parity       node profile-parity.mjs
run forms                 node forms.mjs
run forms-layout          node forms-layout.mjs
run forms-runtime         node forms-runtime.mjs
run forms-a11y            node forms-a11y.mjs
run link-check           node link-check.mjs
run link-check-policy    node link-check-policy.mjs
run link-types           node link-types.mjs
run link-policy          node link-policy.mjs
run size-reconcile       node size-reconcile.mjs
run check-durations      node check-durations.mjs
# Reconciliation measures the tree twice per round, so it gets the slow limit: the default one was
# set from a developer machine and a shared CI runner would time it out before it finished.
run_slow reconcile-caps  node reconcile-caps.mjs
run a11y-check           node a11y-check.mjs
run rev-diff             node rev-diff.mjs
run direction            node direction.mjs
run mention-server       node mention-server.mjs
run gaps                 node gaps.mjs
run dirty-contrast       node contrast2.mjs
run axe-check-marks      node axe-check-marks.mjs
run new-features-ex      node new-features-example.mjs
run snippets             node snippets.mjs
run snip-lock            node snip-lock.mjs
run snip-sanitize        node snip-sanitize.mjs
run snip-api             node snip-api.mjs
run blocks-example       node blocks-example.mjs
run snip-form            node snip-form.mjs
run snip-caret           node snip-caret.mjs
run snip-split           node split-check.mjs
run templates-regress    node templates-regress.mjs
run svg-images           node svg-images.mjs
run templates-fm-picker  node templates-fm-picker.mjs
run templates-export     node templates-export.mjs
run content-meta         node content-meta.mjs
run checklist            node checklist.mjs
run media-library        node media-library.mjs
run workflow             node workflow.mjs
run content-links        node content-links.mjs
run content-index        node content-index.mjs
run revisions            node revisions.mjs
run cms-contract         node cms-contract.mjs
run cms-meta             node cms-meta.mjs
run cms-e2e              node cms-e2e.mjs
run cms-save-demo        node cms-save-demo.mjs
run cms-index            node cms-index.mjs
run media-usage          node media-usage.mjs
run publish-worker       node publish-worker.mjs
run slug-history         node slug-history.mjs
run translations         node translations.mjs
run relations            node relations.mjs
run publish-queue        node publish-queue.mjs
run preview              node preview.mjs
run media-files          node media-files.mjs
run sitemap              node sitemap.mjs
run email-inbox          node email-inbox.mjs
run plugin-icons         node plugin-icons.mjs
run dialog-titles        node dialog-titles.mjs
run ebook-export         node ebook-export.mjs
run ebook-qa-cover       node ebook-qa-cover.mjs
run chart-save           node chart-save.mjs
run chart-csv            node chart-csv.mjs
run chart-edit           node chart-edit.mjs
run xref-broken          node xref-broken.mjs
run xref-panel           node cross-references-panel.mjs
run style-check-all      node style-check-all.mjs
run style-check-ignore   node style-check-ignore.mjs
run citations-import     node citations-import.mjs
run citations-styles     node citations-styles.mjs
run section-numbers      node section-numbers.mjs
run toc-pages            node toc-pages.mjs
run plugin-helpers       node plugin-helpers.mjs
run forms-chunk          node forms-chunk.mjs
run chunks               node chunks.mjs
run citations-locators   node citations-locators.mjs
run glossary-link        node glossary-link.mjs
run glossary-all-uses    node glossary-all-uses.mjs
run document-index      node document-index.mjs
run lorem-ipsum          node lorem-ipsum.mjs
run merge-fields-undo    node merge-fields-undo.mjs
run merge-fields-rows    node merge-fields-rows.mjs
run version-storage      node version-storage.mjs
run version-compare-two  node version-compare-two.mjs
run dialogs-narrow       node dialogs-narrow.mjs
run dialogs-visual       node dialogs-visual.mjs
run fullscreen-phone     node fullscreen-phone.mjs
run toasts               node toasts.mjs
run slash-twelve         node slash-twelve.mjs
run authoring-export     node authoring-export.mjs
run plugin-output        node plugin-output.mjs
run plugin-roundtrip     node plugin-roundtrip.mjs
run preset-budget        node preset-budget.mjs
run slot-sanitize        node slot-sanitize.mjs
run image-slots          node image-slots.mjs
run image-slots-unsafe   node image-slots-unsafe.mjs
run plain-paste          node plain-paste.mjs
run paste-image          node paste-image.mjs
run a11y-blocks          node a11y-blocks.mjs
run office-plain         node office-plain.mjs
run date-pickers         node date-pickers.mjs
run date-time-template   node date-time-template.mjs
run snippet-date         node snippet-date.mjs
run aspect-lock          node lock-ratio.mjs
run toolbar-autohide     node autohide.mjs
run date-format          node date-format.mjs
run toolbar-icons        node toolbar-audit.mjs
run icon-set             node icon-set.mjs
run icon-build           node ../scripts/build-icons.mjs --check
run icons-page           node icons-page.mjs
run toolbar-groups       node toolbar-groups.mjs
run toolbar-advanced     node toolbar-advanced.mjs
run youtube-iframe-rule  node iframe-rule.mjs
run youtube-srcdoc       node iframe-srcdoc.mjs
run template-slot        node template-slot.mjs
run resize-undo          node resize-undo-check.mjs
run image-overlay        node image-overlay.mjs
run codeview-colours     node codeview-colours.mjs
run codeview-layout      node codeview-layout.mjs
run codeview-gutter node codeview-gutter.mjs
run track-typing         node track-changes-typing.mjs
run side-collapsed       node side-collapsed.mjs
run side-panel-icons     node side-collapsed-panel.mjs
run codeview-modes      node codeview-modes.mjs
run shortcuts-codeview  node shortcuts-codeview.mjs
run dropdown-placement  node toolbar-dropdown-placement.mjs
run german-menus        node german-menus.mjs
run track-paste         node track-changes-paste.mjs
run real-clipboard      node real-clipboard-paste.mjs
run lock-view            node lock-check.mjs
run lock-guards          node lock-fixed.mjs
run lock-search          node search-lock.mjs
run dist-min             node dist-min.mjs
run plugin-manifest      node plugin-manifest.mjs
run plugin-template      node plugin-template.mjs
run tooltip-contract     node tooltip-contract.mjs
run plugin-content       node plugin-content.mjs
run plugin-lang          node plugin-lang.mjs
run plugin-aliases       node plugin-aliases.mjs
run bundle-esbuild       node bundle-esbuild.mjs
run bundle-matrix        node bundle-matrix.mjs
run compat-matrix        node compat-matrix.mjs
run build-variants       node build-variants.mjs
run image-keys           node image-resize-keys.mjs
run csp                  node csp.mjs
run plugin-csp           node plugin-csp.mjs
run plugin-csp-drift     node plugin-csp-drift.mjs
run server-security      node server-security.mjs
run touch                node touch.mjs
run types                node types.mjs
run docs-structure       node docs-structure.mjs
run docs-drift           node docs-drift.mjs
run wiki-docs            node wiki-docs.mjs
run docs-markup-lists    node docs-markup-lists.mjs
run docs-tokens          node docs-tokens.mjs
run docs-shortcuts       node docs-shortcuts.mjs
run docs-coverage        node docs-coverage.mjs
run docs-samples         node docs-samples.mjs
run docs-samples-live    node docs-samples-live.mjs
run site-payload         node site-payload.mjs
run example-options      node example-options.mjs
run option-tables        node ../scripts/option-tables.mjs
# Rebuilds the documentation pages to age them; must not race the page checks.
run_alone site-freshness  node site-freshness.mjs
# docs-site raised to 250s from 150s: the documentation suite renders and axe-scans every generated page on this machine.
launch 250 docs-site            node docs-site.mjs
run drafts               node drafts.mjs
run collab-markup        node collab-markup.mjs
run collab-protocol      node collab-protocol.mjs
run collab-server        node collab-server.mjs
run render               node render.mjs
run ribbon               node ribbon.mjs
run ribbon-advanced      node ribbon-advanced.mjs
run ribbon-layout        node ribbon-layout.mjs
run followups             node followups.mjs
run save-form             node save-form.mjs
run save-conflict         node save-conflict.mjs
run figure-sweep          node figure-sweep.mjs
run image-dialog         node image-dialog.mjs
run css-isolation        node css-isolation.mjs
run css-fields           node css-fields.mjs
run plugin-css           node plugin-css.mjs
run overflow-host        node overflow-host.mjs
run visual-rtl            node visual-rtl.mjs
run docx                 node docx.mjs
run collab               node collab.mjs
run math                 node math.mjs
run offline              node offline.mjs
run offline-v2           node offline-v2.mjs
run server-render        node server-render.mjs
run print-page           node print-page.mjs
run print-layout-pdf     node print-layout-pdf.mjs
run print-preview         node print-preview.mjs
run web-component        node web-component.mjs
run trusted-types        node trusted-types.mjs
run trusted-types-full   node trusted-types-full.mjs
run i18n-preflight       node i18n-preflight.mjs
run i18n-coverage        node i18n-coverage.mjs
run plugins-markup       node plugins-markup.mjs
run plugin-contract      node plugin-contract.mjs
run plugin-tools         node plugin-tools.mjs
run new-plugins          node new-plugins.mjs
run core-additions       node core-additions.mjs
run search-hardening     node search-hardening.mjs
run format-followups     node format-followups.mjs
run track-format         node track-format.mjs
run chart-followups      node chart-followups.mjs
run office-review        node office-review.mjs
run templates-portable   node templates-portable.mjs
run timeline-css         node timeline-css.mjs
run plugin-api-types     node plugin-api-types.mjs
run authoring-b          node authoring-b.mjs
run review-a             node review-a.mjs
run data-media           node data-media.mjs
run_slow docx-corpus     node docx-corpus.mjs
run_slow perf-large      node perf-large.mjs
run mobile               node mobile.mjs
run clipboard-fixtures   node clipboard-fixtures.mjs
run package-install      node package-install.mjs
run a11y-live            node a11y-live.mjs
run a11y-wcag22          node a11y-wcag22.mjs
run lang-template        node lang-template.mjs
run lang-new             node lang-new.mjs
run release-script       node release-script.mjs
if command -v php >/dev/null 2>&1; then
  run save-endpoints     node save-endpoints.mjs
  run revisions-php      node revisions-php.mjs
  run demo-flags         node demo-flags.mjs
  run production-backend node production-backend.mjs
  run endpoint-contract  node endpoint-contract.mjs
  run security-preflight node security-preflight.mjs
  run demo-hardening     node demo-hardening.mjs
  run backend-adapter    node backend-adapter.mjs
else
  skip save-endpoints "php CLI not found"
fi
run forms-endpoint       node forms-endpoint.mjs
run plugin-min           node plugin-min.mjs
run plugin-html-paths    node plugin-html-paths.mjs
run packed-package       node packed-package.mjs
run builder              node builder.mjs
run build-builder        node ../scripts/build-builder.mjs --check
run version              node version.mjs
run sanitize-rules       node sanitize-rules.mjs
run sanitize-corpus      node sanitize-corpus.mjs
run sanitize-fuzz        node sanitize-fuzz.mjs
run sanitize-report      node sanitize-report.mjs
run sanitize-migrate     node sanitize-migrate.mjs
run python-sanitize      node python-sanitize.mjs
run server-export        node server-export.mjs
run plugin-permissions   node plugin-permissions.mjs
run plugin-perm-check    node ../scripts/plugin-permissions.mjs --check
run sbom-check           node ../scripts/sbom.mjs --check
run safe-fetch           node safe-fetch.mjs
run url-fuzz             node url-fuzz.mjs
run lifecycle            node lifecycle.mjs
run dialog-centre        node dialog-centre.mjs
run i18n-keys            node i18n-keys.mjs
run i18n-override        node i18n-override.mjs
run perf-budget          node perf-budget.mjs
run perf-summary         node ../scripts/perf-summary.mjs
run perf-trend           node perf-summary.mjs
run perf-large-trend     node perf-large-trend.mjs
run lazy-load           node lazy-load.mjs
run network-budget      node network-budget.mjs
run sw-cache            node sw-cache.mjs
run render-blocking     node render-blocking.mjs
run size-budget          node size-budget.mjs
run api-surface          node api-surface.mjs
run pack-budget          node pack-budget.mjs
run feature-cost         node feature-cost.mjs
run size-tools           node size-tools.mjs
run unused-exports       node ../scripts/unused-exports.mjs
run size-report          node ../scripts/size-report.mjs --check
run size-write           node size-write.mjs
run size-history         node size-history.mjs
run size-explain        node ../scripts/size-report.mjs --explain
run size-summary        node size-summary.mjs
run timings-report       node timings-report.mjs
run run-history          node run-history.mjs
run ratchet-check       node ratchet-check.mjs
run type-surface        node type-surface.mjs
# Both rebuild dist/, the stamp and the minified plugin twins. One rewrites those files while the
# other compares them, so in a pool the comparison fails for no reason in the change: each runs
# alone, like the page rebuild above.
run_alone dist-determinism node dist-determinism.mjs
run_alone build-freshness  node build-freshness.mjs
run node-version        node node-version.mjs
run tracking-issue     node tracking-issue.mjs
run workflows            node workflows.mjs
run action-pins          node action-pins.mjs
run browsers             node browsers.mjs
run browser-review       node browser-review.mjs
run raise-rule           node raise-rule.mjs
run plugin-growth        node plugin-growth.mjs
run dist-hashes          node dist-hashes.mjs
run sizes-check         node sizes-check.mjs
run published-diff      node published-diff.mjs
run plugin-deps         node plugin-deps.mjs
run plugin-registry     node plugin-registry.mjs
run plugin-integrity    node plugin-integrity.mjs
run plugin-exports      node ../scripts/plugin-exports.mjs --check
run pack-audit          node ../scripts/pack-audit.mjs
run vendor-integrity     node vendor-integrity.mjs
run toasts-project       node toasts-project.mjs
run toasts-override      node toasts-override.mjs
run duplicates          node duplicates.mjs
run a11y-dialogs         node a11y-dialogs.mjs
run a11y-names           node a11y-names.mjs
run_slow examples-a11y   node examples-a11y.mjs
run fullscreen-button    node fs-button.mjs
run text-menubar         node textmenu.mjs
run menubar-axe         node menubar-axe.mjs
run scenarios            node scenarios.mjs
run dictation            node dictation.mjs
run data-table           node data-table.mjs
run image-annotate       node image-annotate.mjs
run audio-note           node audio-note.mjs
run citations-bulk       node citations-bulk.mjs
run revisions-structure  node revisions-structure.mjs
run comments-summary     node comments-summary.mjs
run sign-off-signature   node sign-off-signature.mjs
run plugin-demo-flows    node plugin-demo-flows.mjs
run icon-theme           node icon-theme.mjs
run gate-parity          node gate-parity.mjs
run cross-browser       node cross-browser.mjs
run cross-browser-extended node cross-browser-extended.mjs
run plugin-esm           node ../scripts/plugin-esm.mjs --check
run budget-debt          node budget-debt.mjs
run release-preflight    node release-preflight.mjs
run release-chain        node release-chain.mjs
run changelog-check      node ../scripts/changelog-check.mjs
run syntax-floor         node syntax-floor.mjs
run changelog-pages      node changelog-pages.mjs
run pseudo-locale       node pseudo-locale.mjs
run playground-share    node playground-share.mjs
run_slow consumer-build node consumer-build.mjs

# --jobs leaves the last few checks running: wait for them before counting anything.
for pid in ${POOL[@]+"${POOL[@]}"}; do wait "$pid"; done
POOL=()

if [ -n "$ONLY" ] && [ ! -s "$RESULTS" ]; then
  echo "FAIL  no check matches --only '$ONLY'" >&2
  exit 2
fi

if [ -s "$TIMINGS" ]; then
  # Kept for the next run to compare against (`scripts/timings-report.mjs`, used by CI); the file
  # is ignored by git because a timing belongs to the machine that took it. A filtered or parallel
  # run writes no history: it is not a full run, and the history cannot tell the difference.
  if [ -z "$ONLY" ] && [ "$JOBS" -le 1 ]; then
    awk 'BEGIN { print "{" } { printf "%s  \"%s\": %s", (NR > 1 ? ",\n" : "\n"), $2, $1 } END { print "\n}" }' \
      "$TIMINGS" > .timings.json
  fi
  echo "--- slowest checks"
  sort -k1 -rn "$TIMINGS" | head -8 | while read -r ms name; do
    printf '  %6ss  %s\n' "$(awk -v ms="$ms" 'BEGIN { printf "%.1f", ms / 1000 }')" "$name"
  done
  # The list above ranks absolute seconds, while the duration gate judges each check against its
  # own limit: the check closest to a timeout need not be one of the eight slowest. The top three
  # by that fraction show the gate's own neighbourhood before it speaks at 60%.
  echo "--- closest to their limit"
  awk '{ printf "%.4f %s %s %s\n", ($1 / ($3 * 1000)) * 100, $2, $1, $3 }' "$TIMINGS" \
    | sort -rn | head -3 | while read -r pct name ms limit; do
      printf '  %4.0f%%  %s (%ss of %ss)\n' "$pct" "$name" \
        "$(awk -v ms="$ms" 'BEGIN { printf "%.1f", ms / 1000 }')" "$limit"
    done
fi

elapsed=$(( $(date +%s) - START_SECONDS ))
# A filtered run follows no schedule: its elapsed time says nothing about the suite's budget.
if [ -n "$ONLY" ]; then
  :
else
  budget=$(node -e 'const b = require(process.argv[1]); console.log(Math.round((b.time?.suiteMinutes || 20) * 60))' "$ROOT/size-budget.json" 2>/dev/null || echo 1200)
  if [ "$elapsed" -le "$budget" ]; then
    echo "PASS  suite-duration"; echo "pass suite-duration" >> "$RESULTS"
  elif [ "${SUITE_DURATION_FAIL:-}" = never ]; then
    # The budget was measured on a developer machine; a shared CI runner may legitimately need
    # longer, exactly like the per-check limits. Same lever as `check-durations`: report the
    # overage without reddening a correct change. A real overrun is still visible as its own line.
    echo "note: suite-duration ${elapsed}s over the ${budget}s budget (SUITE_DURATION_FAIL=never)"
    echo "pass suite-duration" >> "$RESULTS"
  else
    echo "FAIL  suite-duration  ${elapsed}s over the budget"; echo "fail suite-duration" >> "$RESULTS"
  fi
fi

# The total budget alone cannot see one check creeping toward its own timeout. `check-durations`
# notes a check from 60% of its own limit and fails it at 90%, where the machine speed decides the
# outcome; `CHECK_DURATION_FAIL=never` reports without failing, which is what CI sets because a
# shared runner is not the machine the limits were measured on.
if [ -s "$TIMINGS" ]; then
  node "$ROOT/scripts/check-durations.mjs" --timings "$TIMINGS" --results "$RESULTS" || true
fi

# Per-check outcomes, kept for `scripts/run-history.mjs`: a check that fails one run in three is a
# flake, and without the history it looks like an ordinary red run every time.
if [ -z "$ONLY" ] && [ "$JOBS" -le 1 ]; then
  awk 'BEGIN { print "{" } { printf "%s  \"%s\": \"%s\"", (NR > 1 ? ",\n" : "\n"), $2, $1 } END { print "\n}" }' \
    "$RESULTS" > .results.json
  # The durations ride along with the outcomes, so a check that has been creeping for weeks is named
  # before it reaches the 60% note.
  # Absolute, because `run-history.mjs` resolves a relative path against the project root.
  history_args=(--current "$HERE/.results.json" --previous "$HERE/.result-history.json"
    --write "$HERE/.result-history.json")
  [ -f "$HERE/.timings.json" ] && history_args+=(--timings "$HERE/.timings.json")
  # A broken history writer must not fail the suite, but it must not be invisible either: the
  # flake prose is close to noise locally, so only its errors are shown. The slower checks leave as
  # data so they can be printed below without the rest.
  node "$ROOT/scripts/run-history.mjs" "${history_args[@]}" --slower "$SLOWER" > "$HISTORY" || true
  # Its prose belongs in CI's summary, but a line that says the trend was not compared is the one a
  # local reader needs: otherwise the machine change looks like a run where nothing got slower.
  sed -n 's/^\*\*Timings:\*\* /note: /p' "$HISTORY"
  # The trend was only written into the history file, so a check that got slower was invisible to
  # whoever just ran the suite. One line each, in the same shape as the slowest list above.
  if [ -s "$SLOWER" ]; then
    echo "--- checks that got slower"
    while read -r name ms before pct; do
      printf '  %6ss  %s (was %ss, +%s%%)\n' "$(awk -v ms="$ms" 'BEGIN { printf "%.1f", ms / 1000 }')" \
        "$name" "$(awk -v ms="$before" 'BEGIN { printf "%.1f", ms / 1000 }')" "$pct"
    done < "$SLOWER"
  fi
fi
pass=$(grep -c '^pass ' "$RESULTS" || true)
fail=$(grep -c '^fail ' "$RESULTS" || true)
skip=$(grep -c '^skip ' "$RESULTS" || true)
echo "--- $pass passed, $fail failed, $skip skipped"
# A parallel run is a local convenience, not a measurement: contention moves every duration, so no
# timings are recorded and the slower trend says nothing. Say so rather than leave the "got slower"
# section silently missing. A filtered run is not a schedule either, and says it by naming itself.
if [ -z "$ONLY" ] && [ "$JOBS" -gt 1 ]; then
  echo "note: --jobs $JOBS records no per-check timings, so the slower trend was not compared."
fi
exit "$fail"
