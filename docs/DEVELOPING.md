# Developing AuroraDocs

How to build, test and document the editor. This page is rendered from `docs/DEVELOPING.md` like the
rest of the documentation; it is about the repository, not about using the editor.

## Build and test

```bash
npm install         # dev tools only: esbuild, jsdom, playwright-core, axe-core
npm run build       # rebuilds dist/ including the minified plugin scripts, the sanitiser policy, watermark CSS and icons (see [Build](../README.md#build))
npm run build:check # rebuilds and fails if committed build output or its records are stale: dist/, sanitizer/rules.php, build-stamp.json or dist-hashes.json
npm run build:twice # builds twice; a difference fails (the byte baseline assumes a reproducible build)
npm run build:hashes # records dist-hashes.json; the check catches a rebuild on another toolchain
node scripts/build-icons.mjs # icons/sprite.svg, icons/names.json and icons/inline.js from icons/*.svg
npm test            # checks. Needs Chromium (set CHROME=/path/to/chromium if it is not /usr/bin/chromium)
```

`../AuroraToasts/` builds its own `dist/` files with `npm run build`; AuroraDocs reads them. Set `AURORA_TOASTS` to use another folder, for example in a temporary copy. A relative path resolves from the working folder, and a set path without `auroratoasts.js` fails with a clear message instead of falling back to the sibling. `npm run check` runs the AuroraToasts project checks too, including its package check.

`icons/names.json` is the one description of the icon set: `names` is `ICON_NAMES` from the editor,
`extra` the artwork only a plugin command draws (a command's icon is named after it, so `code-lang`
has to be in the sprite without being in the editor's own list), `icons` is the total the sprite
and the inline map carry, and `owners` names the editor, plugin or file manager that draws each
icon. Every SVG in `icons/` ships, so a new command icon is one file and a rebuild; the per-file
SVGs stay the fallback when the sprite is missing. Owners come from the `icon: '...'` fields in the
core and plugin sources. The generator fails when an SVG has no owner, so an orphan file cannot
keep shipping. `icons/aliases.json` maps deprecated icon names to current icons; each alias gets a
sprite symbol and an inline entry that draw the current icon (`codeLang` resolves to `code-lang`).

**Icon authoring contract.** An icon is `icons/<name>.svg` with a `0 0 24 24` viewBox,
`aria-hidden="true"`, `currentColor` paint and no scripts or handlers. Put shared paint on the
root `<svg>` (such as `fill`, `stroke` and `stroke-width`); the generator copies root attributes
into both the sprite and inline map. Do not paint icons from CSS on the outer `<svg>`. A logical
directional icon that should mirror in right-to-left pages adds `data-mirror="true"` on the root;
the generator keeps the attribute in the sprite and inline map and lists the name under `mirror`
in `icons/names.json`. Mirror an icon that follows reading direction (undo, redo, indent, outdent,
navigation chevrons such as `fm-next` and `fm-prev`). Do not mirror an icon that names a physical
side (left/right alignment, insert column left/right), a vertical direction (`fm-up`) or a
label (`dir-ltr`, `dir-rtl`). Mirroring comes from the CSS rule on `.aurora-icon svg[data-mirror="true"]`,
so a plugin that draws a bare SVG must wrap it in `.aurora-icon` (or use the editor's icon helper)
to get the flip. Run `node scripts/build-icons.mjs` after a change, then `node test/icon-set.mjs`
and `node test/icon-theme.mjs`. The generated [Icons](../icons.html) gallery shows the whole set
with its real owner and mirror flag, and filters by name, owner or alias.

**Plugin demos and browser tests.** `scripts/plugin-demos.mjs` holds each plugin page's demo
entry: `html`, `options`, `setup` (a button and its code), `focus`, `interact` (the toolbar command
`test/plugin-demo-flows.mjs` clicks), `skip` and `loadByName`. `node build-docs.mjs` writes the
demo into `plugins/<name>/index.html` and exposes the editor as `window.adDemoEditor`. New demo
flows go in `test/plugin-demo-flows.mjs`, which checks light, dark and high-contrast themes,
forced colours, 360 px and right-to-left layouts, keyboard use, real file uploads for the image
and audio pickers, and axe results. Its detailed `DETAIL_PAGES` matrix covers eight pages; every
other demo with an `interact` command gets an automatic smoke flow that clicks the command, checks
that the page or document changed, and runs axe. A check fails when an interactive demo has no
flow or a detailed flow names a command that is no longer interactive.

**Dialog focus return.** Core dialogs and popovers return focus to the control that opened them.
A plugin dialog opened from content by double-click has no button opener; it returns focus to the
editor. Plugin panels close on Escape or their Close button and keep focus inside the panel while
open. The browser checks assert this for plugin dialogs and panels. Focused browser checks use
`test/lib/browser.mjs`: `launchBrowser()` finds CHROME or the usual Linux path, `startServer()`
serves the repository on a free loopback port (or uses `AD_BASE`), `openPage()` makes a fresh
context and records page errors and failed local requests, `openStandalone()` starts a server and
browser for one page check and returns `page`, `errors`, `failed`, `base` and a `close()`
function, and `createChecker()` prints PASS/FAIL lines and returns an exit status.

**Environment.** Node ≥ 22 (`.nvmrc` pins 22.23.5, the version `size-baseline.json` was measured
with; playwright-core 1.66 needs ≥ 20, the jsdom checks need ≥ 22; `AURORA_NODE=/path/to/node22`
runs them with that binary), Chromium, PHP 8 for the demo endpoints, and `python3` for the workflow
syntax check and the `sanitizer/sanitize.py` parity test (`test/python-sanitize.mjs`, part of
`npm run check`). Chromium is taken from `CHROME`, or
the first of `/usr/bin/chromium`, `chromium-browser`, `google-chrome` and `google-chrome-stable`
that exists. The Firefox and WebKit checks need those browsers installed
(`npx playwright install firefox webkit`) and, on a bare Linux host, their system libraries
(`sudo npx playwright install-deps firefox webkit`). The suite itself runs Chromium; the other
engines run in CI and through `test/cross-browser.mjs`. `npm run serve` starts a static server on <http://127.0.0.1:8080>;
it maps `/AuroraToasts/` to the sibling `../AuroraToasts/` project, so fresh checkouts need no symlink. `npm run serve:php`
does the same with PHP and the same `/AuroraToasts/` map, so `filemanager/save.php`, `vendor/fm.php` and `revisions/index.php` answer too.

For a static host, `npm run toasts:export -- --out public` copies the public toast files to
`public/AuroraToasts/`. Serve that folder at `/AuroraToasts/` (for example with an Apache
`Alias /AuroraToasts /path/to/public/AuroraToasts` rule) or copy it into the web root. The
unminified `css/auroradocs.css` imports its toast styles from `css/auroratoasts.min.css`, so it
needs no mount; the mount is for pages that load the standalone toast script or stylesheet.

CI checks out `AuroraToasts` beside the checkout and sets `AURORA_TOASTS` to it. The repository is
`vars.AURORA_TOASTS_REPOSITORY` when set, otherwise `<owner>/AuroraToasts`; a private repository
can use the `AURORA_TOASTS_TOKEN` secret. Dependabot pull requests get Dependabot secrets, not
normal Actions secrets. Store a read-only `AURORA_TOASTS_TOKEN` as a Dependabot secret under
Settings → Secrets and variables → Dependabot, or make `AuroraToasts` public. A failed checkout now
stops the job with a message that names this requirement instead of a later, unclear install error.

### Upgrading dependencies

Every development tool in `package.json` is pinned to an exact version, so the measured minified
bytes and type results cannot change under a local install. Dependabot keeps the pins current,
except `playwright-core`, which moves by hand with the browser build CI installs. A weekly
`action-pins` workflow runs `node scripts/action-pins.mjs` to check each pinned action commit
against its version tag. A weekly `browser-review` job in `cross-engine.yml` runs
`node scripts/browser-review.mjs` and opens one tracking issue when npm has a newer Playwright.

Use this checklist for a dependency upgrade:

1. Start from a clean install with `npm ci`.
2. Update the exact version in `package.json` (or run `npm install --save-dev --save-exact
   <tool>@<version>`), run `npm ci` again, and keep `package-lock.json` in the change.
3. Run `npm run build:twice`, `npm run build:check`, and `npm run check`. `npm run check` covers the
   type tests, workflow structure, size budgets, generated docs and plugin contracts.
4. Run the full Chromium suite with `npm test`. After a Playwright or browser update, run the
   Firefox and WebKit checks with `npm run serve` active (`AD_BROWSER=firefox node
   test/cross-browser.mjs` and `AD_BROWSER=webkit node test/cross-browser.mjs`), or dispatch
   `cross-engine.yml` and let it pass.
5. If TypeScript or a minifier changed, fix type tests or expected bytes it reports. Check every
   pinned action with `node scripts/action-pins.mjs` after a workflow action update.
6. If a size ceiling must move deliberately, use `npm run sizes:raise -- ... "<reason>"` and then
   `npm run sizes:write`; finish with `npm run build:hashes` and `npm run check`.
7. Dependabot pull requests need the read-only `AURORA_TOASTS_TOKEN` stored as a Dependabot secret,
   or their checkout fails before these checks run.

The editor itself has no runtime dependencies; the dev tools above are for building and testing.

`npm test` starts its own server on port 8765, or the next free port when something unrelated
already holds 8765 (it prints which). Set `AD_PORT` to choose one yourself; if that port is busy the
run stops rather than testing another server. The harness also verifies the server is serving this
folder before trusting 100+ checks to it. Chromium is required for the browser checks; Firefox and
WebKit coverage lives in `test/cross-browser.mjs` (`AD_BROWSER=firefox|webkit`) and in CI, where
those two legs run on merges to the default branch and on a pull request labelled `cross-browser`.
The Firefox and WebKit legs also run `test/print-preview.mjs`, which checks the preview page boxes,
repeated headers, page numbers and automatic pagination; it skips when that engine is not installed.

`npm test -- --only markdown` filters by name and `-- --jobs 4` runs four at a time (the PHP check
holding port 8771 runs alone, and so do the checks that write `dist/`). Neither writes timing or outcome history: only a full serial run
does, so the trend CI compares against stays comparable.

**Deep fuzzing.** Pull requests run a fixed batch of sanitiser and URL fuzz cases. The weekly
`.github/workflows/fuzz.yml` workflow runs a larger batch with a different seed, runs
`test/sanitize-fuzz.mjs`, `test/sanitizer-parity.mjs` and `test/url-fuzz.mjs`, loads saved cases from
`test/fuzz-corpus/` through `AURORA_FUZZ_SAVED_DIR`, and uploads failing cases from
`AURORA_FUZZ_FAILURE_DIR` as the `fuzz-failures` artifact. `AURORA_FUZZ_SEED` picks the seed;
`AURORA_FUZZ_COUNT`, `AURORA_FUZZ_CSS_COUNT` and `AURORA_FUZZ_URL_COUNT` set the batch sizes.
`scripts/fuzz-seeds.mjs` can list a corpus or archive cases from JSON. The workflow runs by hand
with `workflow_dispatch` and never runs on a pull request.

**Security check commands.** The deployment checks live beside the tests: `node scripts/security-preflight.mjs`
checks a live or local site against the deployment checklist, `node scripts/endpoint-contract.mjs`
checks a host's save, revisions and forms routes, and `node test/production-backend.mjs`,
`test/safe-fetch.mjs`, `test/cms-meta.mjs`, `test/sanitize-report.mjs`,
`test/sanitize-migrate.mjs`, `test/plugin-csp-drift.mjs`, `test/trusted-types-full.mjs` and
`test/url-fuzz.mjs` cover the matching features. Run one with `node test/<name>.mjs`; the suite
starts its own server for browser checks.

Every check runs under a `timeout` limit, and the total suite budget cannot see one check creeping
toward its own: a check at 85% of its limit passes today and becomes an intermittent timeout once
the machine is busier. `scripts/check-durations.mjs` reads the recorded durations and limits, notes
a check from 60% of its limit and fails it at 90%, where machine speed rather than the change
decides the outcome. `CHECK_DURATION_WARN` and `CHECK_DURATION_FAIL` take a fraction or `never`;
CI sets `CHECK_DURATION_FAIL=never`, because its shared runner is not the machine the limits were
measured on, and a real timeout still fails there. The same full run keeps each check's duration
alongside its outcome in `test/.result-history.json`, and `scripts/run-history.mjs` names a check
that took more than 50% and 2 s longer than the median of the runs it kept, so creep is visible
long before the 60% note. The full run prints those checks under `--- checks that got slower`, one
line each beside the slowest ones, so a trend is not only visible in CI's step summary. Each
recorded run also carries a fingerprint of the machine that took it and is compared only with runs
from the same machine, so a runner image change or a faster laptop cannot name every check at once.
The end of the run
lists the three checks closest to their own limit beside the eight slowest, names a check that hit
its timeout instead of pointing at the truncated log, and says when a `--jobs` run measured nothing
to compare. `SUITE_DURATION_FAIL=never` reports an over-budget total without failing it; CI sets it
beside `CHECK_DURATION_FAIL=never` and appends `check-durations --fail never --summary` to the step
summary, because a note in a 250-check log is not read. The total budget is `time.suiteMinutes` in
`size-budget.json` (30 minutes; its `$comment` records why it moved from 25). `check-durations --raise <check> --reason
'<why>'` moves a limit from a recorded run in 50 s steps at least 1.5x its measured time, writes the
reason above the check in `test/run-all.sh`, and refuses an unmeasured check, one the suite does not
run, a reason under ten characters, a limit that is still comfortable, or a fixed-port `run_alone`
check; `test/workflows.mjs` asserts the CI levers and the summary step.

## The documentation pages

`npm run docs` runs `node scripts/build-wiki.mjs` and writes GitHub Wiki Markdown pages into
`wiki/`, plus one standalone live example page for each plugin under `examples/plugins/`. The wiki
folder holds `Home.md`, `_Sidebar.md`, `_Footer.md`, one page per documentation topic and plugin,
and copied images under `wiki/images/`; copy or push it to the GitHub wiki repository. Links to
repository files and examples use the repository address from `git remote origin`; pass `--repo
<url>` or set `AD_REPO_URL` to change it, and `--ref <branch>` for another branch. Plugin pages link
their live example under `examples/plugins/<name>.html`. `test/wiki-docs.mjs` runs this build and
fails when a wiki page, internal link, anchor, copied image or live plugin example page is missing
or resolves to a file that is not there; it is part of `npm run check`.

`npm run docs:html` (and `npm run docs:build`) runs `node build-docs.mjs` and still writes the older
local HTML documentation site **into the project root**, beside the files the pages describe. The
example pages and the browser test suite use that site. A build whose inputs are unchanged prints
`build-docs: inputs unchanged; <count> pages are current.` and renders no page again; it still writes
the three host files below. The stamp records the origin too, so a build for another address renders
the pages again. `--force` (or `AD_DOCS_FORCE=1`) rebuilds anyway, and a page older than its sources
is rebuilt. The local Apache vhost (or any static file server) serves the repository itself, so
`http://localhost/docs.html` works when the project root is the document root.

The HTML build writes files for the host from the page set. `sitemap.xml` and `robots.txt` need the
address the pages answer on, so the build writes them only when `--origin <url>` or `AD_DOCS_ORIGIN`
names it. Without an origin it writes neither file and removes an older copy: a sitemap full of
`http://localhost:8080` would send a public host's crawlers to the wrong machine. Pass
`--origin http://localhost:8080` when you want a sitemap for the address `npm run serve` prints, or
run `AD_DOCS_ORIGIN=https://docs.example.com npm run docs:origin`, which is the same HTML build with
the address already in place. The sitemap lists every documentation page and every plugin page; the
hand-written editor demo, the example pages, `search.html` and the not-found page stay out of it,
and the crawler rules allow them, since a reader can find them. `search.html` answers a query, so it
keeps its `noindex`. With an origin, every page gets a `<lastmod>` from the newest commit that
touched what it was generated from; a tree with no git history gets none, and the build says so. The
pages name that address in a `<link rel="canonical">`, the `og:url`, `og:title`, `og:description`,
`og:type`, `og:site_name` and `og:image` tags, and `twitter:card`. The image is `og-image.png` at the
root; the build stops if an origin is set and it is missing. `404.html` carries `noindex` and no
address of its own. The build also writes `404.html`, with the same navigation, for a host to serve
when an address matches no page. `test/docs-site.mjs` reads that page with the rest of the page set.
`docs-redirects.conf` holds page paths only, so the build always writes it; include it in the vhost,
or rename it to `.htaccess` beside the pages, so an old address answers with a redirect. It starts
with `ErrorDocument 404 /404.html`, so a missing address shows that page. The build refuses a
manifest with a repeated target, a missing source, or an old address that is still a page.

| Wiki page | Source |
| --- | --- |
| `Home.md` | `README.md` |
| `Features.md` | `docs/FEATURES.md` |
| `Options-Reference.md` | `docs/OPTIONS.md` |
| `API-Reference.md` | `docs/API.md` |
| `Files-and-Sizes.md` | `docs/FILES.md` |
| `Theming.md` | `docs/THEMING.md` |
| `Keyboard-Shortcuts.md` | `docs/SHORTCUTS.md` |
| `Recipes.md` | `docs/RECIPES.md` |
| `Plugins.md` | `plugins/manifest.json` and the files on disk |
| `Plugin-Guide.md` | `docs/PLUGINS.md` |
| `Plugin-Reference.md` | `docs/PLUGIN-REFERENCE.md` |
| `Build-a-CMS.md` | `docs/CMS.md` |
| `Run-a-CMS.md` | `docs/CMS-OPERATIONS.md` |
| `Examples.md` | the curated example list in `index.html` |
| `Build-a-Bundle.md` | `scripts/build-builder.mjs` |
| `Saving-and-Serving.md` | `docs/SAVE-ENDPOINTS.md` |
| `Framework-Integration.md` | `docs/FRAMEWORKS.md` |
| `Compatibility.md` | `docs/COMPATIBILITY.md` |
| `Troubleshooting.md` | `docs/TROUBLESHOOTING.md` |
| `Accessibility-Testing.md` | `docs/A11Y-TESTING.md` |
| `Accessibility-Statement.md` | `docs/A11Y-STATEMENT.md` |
| `Migrating-to-1.0.md` | `docs/MIGRATING.md` |
| `Translating.md` | `docs/TRANSLATING.md` |
| `Quickstart-es.md` | `docs/QUICKSTART-ES.md` |
| `Quickstart-ar.md` | `docs/QUICKSTART-AR.md` |
| `Changelog.md` | `CHANGELOG.md` |
| `Security-Notes.md` | `SECURITY-NOTES.md` |
| `Security-Policy-and-Deployment.md` | `SECURITY.md` |
| `Developing.md` | `docs/DEVELOPING.md` (this page) |
| `Icons.md` | `icons/names.json` and `icons/*.svg` |
| `Search.md` | the page manifest and the headings of each source page |
| `Plugin-<name>.md` | `plugins/manifest.json` and the plugin's own files |

**Plugin folders.** `plugins/<name>/` holds a plugin's readable source, its generated browser-only ES
module entry and any content it reads; its standalone live example page is generated under
`examples/plugins/<name>.html` (the legacy HTML docs build still writes `plugins/<name>/index.html`); the entry is a thin import
of the core module and the classic script, except for the two lazy-chunk plugins whose inline body
uses `import.meta.url`; `build-min` writes its minified script under `dist/plugins/`. One library does not sit in its plugin's folder: the
Blocks picker's source is `plugins/snippets/aurora-snippets.js`, while its blocks are in
`plugins/blocks/content/`, beside the unrelated `blocks` plugin (Block outlines). The manifest records
that as `content` on the entry, the plugin page renders it as a **Content** row and a note, and
`test/plugin-manifest.mjs` fails when the folder or its `index.json` is missing. When adding a plugin
that reads files, give it a `content` field so its page says where they are. The full contract —
fields, the skeleton at `plugins/_template/plugin.js`, demo content in `scripts/plugin-demos.mjs`,
per-plugin import paths and the checks — is in `docs/PLUGINS.md` (rendered as `plugin-guide.html`).

`index.html` and `playground.html` are hand-written demo pages, and `builder.html` has its own
generator (its bar draws the same manifest menus). Everything else in that table is generated and is not tracked in git.

### One page set, one navigation

[`scripts/docs-pages.mjs`](../scripts/docs-pages.mjs) is the page manifest: each entry names its
target file, its Markdown source (when it has one), its page title and its navigation label. The
navigation bar, the "On this page" table of contents, the previous/next links and the search index
are all generated from that list, so the pages cannot disagree about what the set is. A page's
`menu` field puts its link behind one of three menus, so the row stays short on a phone; every page
still links every page. The menu is drawn at its last member, so its links stay in one place;
`test/docs-drift.mjs` reads the drawn bar and fails when a menu repeats, drops or reorders a page.
The page lists in `README.md` and the table above come from the same manifest, and
`test/docs-drift.mjs` fails when they lag.
The prose stays with the page too: a `note` is the bracket after its name in the README list, and a
`tableNote` the bracket after its source in the table, so neither list loses the asides the
hand-written version had.

A plugin page links the section its manifest entry names: `api` is a heading id in
`docs/PLUGIN-REFERENCE.md`, while the core sections stay in `docs/API.md`. The build looks for the
heading in both sources and records which page owns it, so the two files cannot disagree about
where a section lives, and `test/docs-site.mjs` resolves every link and anchor so a renamed heading
fails the suite.
The build records the page set in `.docs-pages.json` and removes a page that has left the manifest,
so an old page does not keep answering from the project root. A page that is gone from the manifest,
without an `oldTargets` entry on its replacement, stops the build instead.

### Adding a page

1. Write the Markdown source (for example `docs/MY-PAGE.md`) with a single `# Title`.
2. Add an entry to `DOC_PAGES` in `scripts/docs-pages.mjs` with `target`, `source`, `title` and
   `label`, plus a `menu` (`'More'` unless it belongs in the short flat bar). The navigation,
   contents list, previous/next links and search index follow from that entry, and both
   `test/docs-site.mjs` and `test/site-payload.mjs` read the same list. A menu needs at least two
   pages, and a page outside the flat bar needs a menu, so `test/docs-drift.mjs` fails on a page
   that quietly lengthens the row.
3. Add the generated file (not the Markdown source) to `.gitignore`.
4. Add an `htmlKB` budget for the target under `site.pages` in `size-budget.json`, with a `floor` and
   a first history entry (see [Generated pages](#generated-pages)).
5. Run `npm run docs:pages` to rewrite the README and developer-guide page lists from the manifest.
6. Run `npm run docs`, `npm run build:hashes` and `npm run check`. The docs suite renders and
   link-checks the new page from the manifest, and `scripts/dist-hashes.mjs` derives the page set
   from that manifest, so there is no second list to edit.

A page that moves keeps its old address: add the old file name to the entry's `oldTargets`, and the
build writes the rules into `docs-redirects.conf`. The manifest check refuses an old target that is
repeated or is still a page. A page's `<meta name="description">` comes from its opening sentence,
cut between words at 160 characters, so there is no description to write by hand; the build refuses
a page with no description and two pages that share one.

Links and images in the sources use the path the Markdown file has on disk (`API.md`,
`../examples/tables.html`, `images/toolbar-default.png`); `build-docs.mjs` rewrites them to the
generated page and to the path the HTML needs. `test/docs-drift.mjs` resolves every source link,
so a moved file fails there instead of only in the rendered page.

### Search

`build-docs.mjs` indexes the title, headings and a short excerpt of every page and writes the result
to `search-index.json`, which `search.html` fetches when it loads. The page filters it in the browser
with no dependency; a later visit reuses the copy the browser kept. Opened from disk there is no
fetch, and the page says so. The query is written to the address as it is typed,
so a copied link and the Back button show
the same results, Escape clears the field, and indexed names are cut between tokens rather than
mid-name.

### Accessibility and print

The page shell has a skip link, a labelled navigation, `scope` on table headers, visible focus
rings, and print rules that hide the chrome and keep code and tables from splitting across pages.
Keep those in `scripts/md-to-html.mjs` (`documentPage`) so every page gets them. `test/docs-site.mjs`
runs an axe scan over every generated page in the same pass as its link and rendering checks, so the
[accessibility statement](A11Y-STATEMENT.md) can name the scan instead of listing it as a gap.

Printing a page is the PDF path: `Print → Save as PDF` keeps the body, headings and tables, hides
the navigation, contents list, previous/next links, search form and skip link, prints links as
underlined text and prevents code blocks, tables, figures and quotes from splitting. The footer
names the version and the Markdown source, so a printed copy says what it came from. There is no
combined handbook build: the set is one HTML page per topic, and printing those pages is the
supported whole-set PDF.

## Size budgets

`size-budget.json` is the only place a size limit lives. Every published file and page carries
ceilings for raw bytes, gzip, brotli (quality 11) and brotli quality 9, each with a floor, so a build
passes only while it stays that far below the limit: passing always leaves room for the next change.
A ceiling only moves through the tools below, which keep its history; raising one records a reason
in that history and shows the raise in the generated table. The single-number caps (`types`, `styles`, `icons`) carry
the same history: `sizes:raise` takes `maxKB` for them, `sizes:reconcile` records the reason it was
given, and a hand edit that does not match the last recorded cap fails the check. The same file caps plugins (minified and brotli), the
`lang/` and each plugin's `content/` payloads (with per-file maximums), the vendor bundle, the
service worker and the single largest vendor file, the total page payload a visitor downloads, the
`npm pack` tarball (packed, unpacked, source maps, files), and how much the core, pages and plugins
may grow between recorded measurements.

**Raising is not reserving.** A ceiling raised by `sizes:raise` sits at the measured size plus its
floor (at most 1 KB more), which is the room the next change needs, not headroom to spend later. When
a feature series lands and the tree is quiet, `npm run sizes:ratchet` takes that slack back, so the
budget follows the code instead of drifting upwards one micro-raise at a time. `--force` is for a
planned series of changes with a reason that says so, not for avoiding a raise.

Two limits catch mistakes the byte ceilings cannot. A `maxBrotliRatio` fails an artifact that barely
compresses (an embedded base64 image or a copied asset), which is usually a payload that should be a
file. Reference configurations (`core`, a common plugin set) sum their real files, so the headline
number also has a ceiling for how people actually use the editor. Requests count too: a
configuration or page also has a file cap and a wire ceiling that adds 300 B of framing per
request, so splitting a plugin into many small files cannot buy bytes with latency. The same file
gives the generated documentation pages a file count and a total size, and the example pages their
own transfer cap. `vendor/` is recorded in `vendor-integrity.json` by SHA-256 and size, because
third-party files change outside the build. The recorded environment names the platform and
the esbuild and Terser versions as well as Node and zlib, so a toolchain change is a deliberate
re-baseline. Each history row records the esbuild and Terser versions too, so a minifier upgrade
that changes bytes is not mistaken for unexplained code growth.

| Command | What it does |
| --- | --- |
| `npm run sizes` | Measures the published files, pages and plugins, shows headroom and the change since `size-baseline.json` (`--diff` first), and the largest compressed costs in the core and stylesheet. |
| `npm run sizes:write` | Rewrites the generated size section of `docs/FILES.md`, the README and CHANGELOG figures, `size-baseline.json` and `size-history.jsonl`. It is deterministic: nothing changes when the tree is current, and `-- --dry-run` says which files would change while writing nothing. |
| `npm run sizes:check` | Fails when a documented figure, the baseline, the build stamp or a budget's history is stale (part of `npm run check`). |
| `npm run sizes:ratchet` | Lowers a ceiling to the measured size plus its floor, so freed space is not given back. Covers artifacts, pages and reference configurations; one run lowers at most `ratchet.maxPerRun` of them (`-- --max <n>`), so the pull request stays reviewable. |
| `npm run sizes:explain` | Says which sources changed since the recorded build, the change since the baseline, and the last history row — the one command to run when a number moved. |
| `npm run sizes:relax` | Restores the floor when a measurement lands inside it without passing the ceiling: a floor repair for compressor noise, recorded as such rather than as a raise. |
| `npm run sizes:lower -- <file> <gzip\|brotli\|brotli9\|raw\|htmlKB\|wire> <KB> "<reason>"` | Lowers one ceiling by hand, outside the ratchet's `measured + floor` window, refusing to go below the measured size. |
| `npm run sizes:raise -- <file> <gzip\|brotli\|brotli9\|raw\|htmlKB\|maxKB\|wire> <KB> "<reason>"` | Raises one ceiling (or one `maxKB` cap) deliberately, records the reason (and the measured size) in the budget history and this documentation, then asks for `sizes:write`. A raise may sit at most its floor (zero for a cap) plus 1 KB above the measured size; `--force` reserves room on purpose. Only the ceiling it moves is measured. |
| `npm run cost` | Ranks the core's files by compressed cost, leaving each one out of a real minified build (`--without a,b`; `--feature tables` for a product area, `--features` lists them). `--plugins` does the same inside the full bundle, on demand. |
| `npm run sizes:summary` | Prints the Markdown report the pull-request comment shows: every surface, its change from a base baseline, wire bytes, the tightest headroom and any ceiling that is over. `--budget-base <file>` adds the ceilings that moved, with each raise's reason; `--modules` names the core files that moved; `--snapshot <file>` re-reports a recorded measurement. Growth is reported, not failed: the ceiling and its floor are the one limit. Exit codes and drift handling are in [Files and sizes](FILES.md#size-report-drift-and-the-ratchet). |
| `npm run ratchet:check` | Reports which ceilings a ratchet would lower, and by how much; `-- --apply` runs it when any is due (`-- --slack <KB>`, `-- --max <n>`). Decided per ceiling, so one tight artifact cannot hold the rest back. |
| `npm run audit:unused` | Lists exports nothing in the repository mentions; a new one fails unless `scripts/unused-exports.allow.json` records why it stays. |
| `npm run duplicates` | Reports the longest shared token run between any two minified files, so copied helpers are visible before they become a budget line (`--min-run`, `--json`). |
| `npm run vendor:manifest` / `npm run vendor:check` | Re-records or verifies `vendor-integrity.json` (size and SHA-256 of every third-party file). The check is part of `npm run check`, so an unexplained upgrade fails. |
| `npm run audit:plugin-deps` | Checks the manifest's module contract: declared modules exist, are referenced by the plugins that require them, and are not shipped for nobody. |
| `npm run published:diff -- --dir <extracted package>` | Compares the checkout with a published tarball: version, dist file set and per-file bytes. `release.yml` runs it against the tarball the registry serves, after publishing. |

### Generated pages

Each documentation page has an `htmlKB` entry under `site.pages` in `size-budget.json`. A ceiling
only moves through `npm run sizes:raise`, and its reason is recorded in its history, exactly like an
artifact. `test/site-payload.mjs` enforces the page HTML, payload and request ceilings without
a browser (part of `npm run check`), and `test/docs-site.mjs` reuses the same checks while it renders
every page.

Three guards keep a page budget honest. `scripts/size-report.mjs` refuses to move a ceiling from a
page older than its source, so run `npm run docs` first. `scripts/dist-hashes.mjs` pins the bytes of
every generated page, so a renderer change on another machine is an explicit diff; `npm run
build:hashes` rebuilds and re-records them. `npm run build:check` compares the committed hashes and
the source fingerprints in `build-stamp.json` with a fresh build, ignoring generated pages that are
not in the checkout. `test/site-freshness.mjs` proves that `--check` rebuilds a stale page before
judging it, and never measures yesterday's HTML as current.

Sizes are measured in the environment recorded in `size-baseline.json` (Node, zlib, platform and
minifiers), so a different zlib build asks for a re-measure instead of a phantom regression. The
baseline carries a `schemaVersion` and must name every surface in `size-budget.json`; an unreadable
schema or a missing surface fails the check instead of comparing against nothing.
`build-stamp.json` records which sources `dist/` was built from, so documented sizes cannot describe a
stale build. Browser-free checks cover budgets and growth (`test/size-budget.mjs`), the package (`pack-budget`), the public surface (`api-surface`), the vendor
manifest, duplicates, the plugin contract and registry, the summary, the ratchet, the `.nvmrc` pin,
and write determinism plus baseline/history agreement (`size-write`, `size-history`).
`test/perf-budget.mjs` measures edit and creation timings under a 4× CPU throttle (core alone and
with one plugin), a create/destroy leak loop, long tasks, the full playground load and heap, writing
`perf-latest.json`. `npm run perf:summary` compares it with `perf-baseline.json` at 20% tolerance on
the same environment (Node, platform, runner class, cores). CI compares with the previous
default-branch measurement rather than the developer baseline, so a slowdown under a generous
ceiling stays visible; a run with no previous artifact is not judged. `npm run perf:write` records a
new baseline. `test/perf-large.mjs` covers large documents instead: a 50,000-word document and a
100,000-word document through load, typing in the middle and at the end, pasting 200 paragraphs,
saving (`getHTML` plus sanitise), creating an editor with large initial content, undo, the outline
and a `.docx` export. Its ceilings are loose, and it writes `perf-large-latest.json` with the same
environment block; `node scripts/perf-large-summary.mjs` compares that file with
`perf-large-baseline.json` (pass `--write` to record a new baseline, or `--baseline <file>` to
compare another run). `.github/workflows/perf.yml` runs the check on pull requests and keeps each
measurement as an artifact for the next run. The runtime is checked, not just the bytes: startup requests are counted, feature-only
assets must stay unfetched until used, a slow-4G profile measures time-to-interactive,
parser-blocking scripts and render-blocking styles have budgets, the service worker has entry and
byte caps and must serve a cached asset offline, `getHTML()` has a size and stability budget, and
images, `index.d.ts` and the suite's own runtime have caps. `sizes:check` labels every failure (`docs`, `baseline`,
`budget`, `environment`) and exits 3 for a stale measurement environment and 4 for a budget, so CI
can tell those apart; plugin counts in the prose are rewritten from `plugins/manifest.json` by
`sizes:write` instead of being maintained by hand. The weekly workflow (`.github/workflows/size-latest.yml`)
asks three questions. `pinned` rebuilds on the Node version `.nvmrc` records and compares those
bytes with `size-baseline.json`, which it never rewrites: a move in raw or minified bytes fails, and
so does a compressed-only move, because the same Node, zlib and minifiers cannot produce different
bytes from identical sources. `probe` builds the same sources on the newest 22.x patch and on the
newest release and reports what each would ship as information. A scheduled `pinned` failure opens
one labelled tracking issue and updates it while the run fails; a passing run closes it, unless a
person reopened it, and an identically titled issue a person opened is never touched.
`size-ratchet` does the same for its own failures through `scripts/track-issue.sh`, so a red cron
becomes a task somebody owns.

## Deploying

There is no separate deploy output, and no deploy configuration is shipped: the documentation is
local HTML in the repository. Publishing the editor itself is a package release (`npm run release`),
not a documentation build.

## Releasing a version

A release is a reviewed commit, a signed tag and the tag-triggered workflow:

1. `npm run release -- 1.1.0` bumps the version in `package.json`, `package-lock.json`, `VERSION`,
   `js/auroradocs.js` and `README.md`, adds the CHANGELOG heading, rebuilds `dist/` and updates the
   size records. Fill in the changelog section, rebuild the docs and hashes (`npm run build:hashes`),
   then run `npm run check`.
2. `node scripts/changelog-check.mjs --tags` checks the changelog shape (newest release matches
   `package.json`, versions descend, real dates, no empty releases or bullets) and that each local
   release tag points at a commit whose `package.json` carries that version. Use `--json` for a
   machine-readable report. Add `--tags` after tagging; without it the check is offline.
3. `node scripts/sbom.mjs --out auroradocs-sbom.cdx.json` writes the deterministic CycloneDX 1.5
   SBOM from the lockfile and installed packages; `node scripts/sbom.mjs --check` fails when the
   committed `auroradocs-sbom.cdx.json` no longer matches the lockfile. The timestamp is fixed to
   `1970-01-01T00:00:00Z` unless `--timestamp` or `SOURCE_DATE_EPOCH` is set, so the file is
   reproducible. Commit the regenerated SBOM with the release.
4. Commit the release, then create a signed annotated tag:
   `git tag -s v1.1.0 -m 1.1.0`. Verify it with `node scripts/verify-tag.mjs v1.1.0
   --require-signature`: it checks that the tag is annotated, that the commit's `package.json`
   version matches the tag name and that the signature verifies. Without
   `--require-signature` an unsigned annotated tag passes with a clear note; an invalid signature
   always fails.
5. Push with `git push --follow-tags`. The release workflow checks the changelog, the SBOM, the
   tarball and the registry, uploads the SBOM as a workflow artifact, publishes with npm provenance
   and compares the published tarball with the checkout. `scripts/release-preflight.mjs` runs the
   same offline metadata, changelog, SBOM and tarball checks locally and reports the tag signature
   state.
