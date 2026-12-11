# Build a CMS with AuroraDocs

The CMS plugins keep page data beside the body, never inside it. A host saves two things for each
page: the HTML from `editor.getHTML()` and the CMS data from `editor.getData()`. This guide shows the
payload, a reference host, and the small jobs that make the plugins useful in a real CMS.

## The saved payload

Save the page as one JSON record:

```json
{
  "id": "about-the-team",
  "html": "<h2>About the team</h2><p>…</p>",
  "data": {
    "cms.meta": { "slug": "about-the-team", "excerpt": "Who we are", "canonical": "", "socialImage": "", "tags": ["Company"] },
    "cms.workflow": { "status": "in-review", "publishAt": "", "reviewer": "Ada", "note": "", "audit": [] },
    "cms.slugHistory": { "current": "about-the-team", "entries": [{ "from": "team", "to": "about-the-team", "at": "2026-12-09T10:00:00.000Z" }] },
    "cms.translations": { "source": "en", "versions": [{ "locale": "de", "id": "team-de", "title": "Über uns", "url": "/de/ueber-uns/" }] },
    "cms.relations": [{ "id": "careers", "title": "Careers", "path": "/careers/" }],
    "cms.taxonomy": { "terms": ["Company", "Guide"] }
  },
  "updatedAt": "2026-12-09T10:00:00.000Z"
}
```

The keys are written by these plugins:

| Key | Plugin | Shape |
| --- | --- | --- |
| `cms.meta` | `content-meta` | `{ slug, excerpt, canonical, socialImage, tags }` |
| `cms.workflow` | `workflow` | `{ status, publishAt, reviewer, note, audit }` |
| `cms.slugHistory` | `slug-history` | `{ current, entries: [{ from, to, at }] }` |
| `cms.translations` | `translations` | `{ source, versions: [{ locale, id, title, url }] }` |
| `cms.relations` | `relations` | `[{ id, title, path }]` |
| `cms.taxonomy` | `content-meta` | `{ terms: [...] }` |

`revisions` snapshots the same `cms.*` keys with each revision, so a restore brings back the body
and its metadata together. You do not need to save the data twice.

`editor.getData()` returns every key. Use `editor.getData('cms.meta')` when you need one.

## A reference host

`examples/cms/server.mjs` is a small Node 22 server with no dependencies. It checks the payload
against `examples/cms/schema.json`, writes one file per page, rejects a stale save and serves the
redirect rules.

```bash
node examples/cms/server.mjs --root ./cms-data --port 8820
curl -s http://127.0.0.1:8820/api/pages/about-the-team
curl -s -X PUT http://127.0.0.1:8820/api/pages/about-the-team \
  -H 'Content-Type: application/json' --data @page.json
```

Add `--site .` and the same server also serves this checkout, so the editor page and the API share
one origin. Open <http://127.0.0.1:8820/examples/cms/save.html>: the page saves its body and its
`cms.*` data in one request, loads the stored page on the next visit and shows the JSON it read
back. The page is [`examples/cms/save.html`](../examples/cms/save.html), and `test/cms-save-demo.mjs`
runs it against a temporary root.

It has no accounts or sessions. `--token` puts one shared secret in front of every write; put real
sign-in and permissions in front of it before you use it.

### Save from the editor

The editor's own save posts multipart `content` to the URL you give it. Add `save.data` and it
sends the `cms.*` keys as a JSON `data` field in the same request:

```js
AuroraDocs.create('#editor', {
  id: 'about',
  plugins: ['content-meta', 'workflow'],
  save: {
    url: '/api/pages/about',
    method: 'POST',
    etag: etagFromYourGet, // the ETag from GET /api/pages/about
    data: function (html, editor) { return editor.getData(); }
  }
});
```

The host keeps the stored `data` when the field is absent, validates the field when it is present,
and returns a new `ETag`. A stale `If-Match` gets `412`, so the editor's conflict panel works. A save
with no token on an existing page also gets `412`; a new page needs no token.

A create-only save sends `If-None-Match: '*'` (`save.ifNoneMatch`): the host saves a free id and
answers `412` for an id that already exists. A `GET` with the current `ETag` in `If-None-Match` gets
`304` and no body.

With `save.submitBy: 'button'` the form posts the document, so `save.data` goes into a hidden field
instead. Set `save.dataField` to name it (default `data`); the editor reuses a field the form already
has and refuses a name that cannot hold the value.

Start the example with `--token SECRET` and every write needs `Authorization: Bearer SECRET`. A
write whose `Origin` is another site is refused with `403` even without a token. Read routes stay
open. A page file that is not valid JSON is left out of `GET /api/pages` and listed in its `skipped`
array with the reason.

A save button in the browser is the same call, as the working page above shows. Put it beside the
editor and keep the page on the same origin as the endpoint, so the host can use its session
cookie:

```html
<button type="button" id="save">Save page</button>
<p id="status" role="status"></p>
```

```js
const status = document.querySelector('#status');
document.querySelector('#save').addEventListener('click', async () => {
  status.textContent = 'Saving…';
  try {
    await editor.save();
    status.textContent = 'Saved at ' + new Date().toLocaleTimeString();
  } catch (error) {
    status.textContent = 'Not saved: ' + error.message;
  }
});
```

The promise rejects when the host refuses the save, so the button reports the wait instead of
claiming success. A new page saves with no `etag`; an existing page needs the `ETag` from its GET,
or the host answers `412` and the editor's conflict panel opens.

## Build the page and media indexes

Every picker reads a JSON index. Write it from the content folder instead of by hand:

```bash
node scripts/cms-index.mjs --root content/pages --out content/pages.json \
  --media content/media --media-out content/media.json --base /
```

A page is an HTML file plus an optional sidecar `<name>.json` with `slug`, `title`, `excerpt`,
`status`, `lang` and `updatedAt`. Missing values fall back to the heading, the `<meta
name="description">`, the first paragraph and `draft`. `lastmod` comes only from the sidecar
`updatedAt`; a page without one has no date, so a rebuild does not invent a new one. Media rows carry
`src` relative to the index file, which is the rule `media-files` uses, and each path segment is
URL-encoded, so a space or `#` in a file name still makes a working link.

Point the plugins at the result:

```js
pluginOptions: {
  contentLinks: { url: '/content/pages.json' },
  relations: { url: '/content/pages.json' },
  publishQueue: { index: '/content/queue.json' },
  sitemap: { index: '/content/pages.json' },
  mediaFiles: { index: '/content/media.json' },
  mediaLibrary: { index: '/content/media.json' }
}
```

Check which files no page uses, and which page points at a file that is gone:

```bash
node scripts/media-usage.mjs --root content/pages --media content/media.json
```

It reads `src`, `srcset`, `poster`, media links and `url(...)` in `style` attributes and `<style>`
blocks. Add `--fail-on-missing`, `--fail-on-unused`, or both, to make the check exit 1 when it finds
one. `--ignore 'placeholder-*,drafts/*'` takes a comma-separated list of glob patterns (repeatable)
and leaves a matching file out of both reports, for a file that is unused on purpose.

## Apply the redirects

`slug-history` collects old and new slugs. Write server rules from them:

```js
const rules = editor.getPlugin('slug-history').rules('htaccess'); // or 'nginx' or 'json'
```

The host can also read the saved `cms.slugHistory` entries and build `/api/redirects`; the reference
server does exactly that.

## Publish on schedule

`publish-queue` shows what is due and can notify one endpoint. The page sends its due list once and
not again until the list changes. The `noticeId` is built from the endpoint and the due list, so a
retry after a timeout carries the same id; the host can record it and ignore the repeat. Above 200
due entries the POST carries `{ ids, total, compact: true }` instead of every row. The dialog reads
the index again before it sends, so a cancelled entry is not in the notice, and it names the index
and read time on screen. Its filter offers All, Due now, Overdue, Draft, In review, Scheduled and
Published.

The request carries no secret, and a cross-origin endpoint gets no session cookie. Serve the editor
and the endpoint from one origin and authenticate the browser with a session cookie (the reference
host has no sessions; put real sign-in in front of it). A cron job can do the publishing:

```bash
node scripts/publish-worker.mjs --queue queue.json \
  --endpoint https://cms.example.com/api/publish --token "$TOKEN" --state .publish-state.json
```

The worker applies the same row rules as the dialog: a title is required, an id must be safe and
unique, `publishAt` must carry a zone and name a real day (`2026-02-30` is dropped, not moved to
March), an address must be a site path, and an unknown status counts as `scheduled`. A row it
cannot use is printed as `DROP <id> <reason>`, so a queue that loses an entry is visible in the job
log. A queue file that is not valid JSON is reported with its reason and exits `2`, not with a
stack trace. It sends only `scheduled` items whose time has passed, one at a
time, and records each success so a rerun does not publish twice. A lock file (`<state>.lock`)
stops two writes from overlapping, and a stale lock from a dead process is cleared. `--dry-run`
reads only, so it needs no lock. `--limit N` sends at most N entries and says how many wait for the
next run. `--json` prints one summary object on stdout and sends the human lines to stderr, for a
monitor that parses the result. A failed item is retried on the next run until `--max-attempts`
(default 5); after that it is skipped and reported as given up.

Add `--update-queue` to mark each published entry `published` and record its `publishedAt` in the
queue file. The write is atomic and happens after each success, so the dialog and its badge stop
showing the entry as due; a failed write is reported and does not undo the publish. The queue is
read again before each write, and the write is repeated when the file changed in between, so a host
rebuild or a hand edit made during the run is kept. Without the flag, the queue is unchanged and
the host must rebuild it some other way.

The worker sends `{ id, publishedAt, publishId }` to `POST /api/publish`. `publishId` stays the
same for the same entry on a later run, so a host can ignore a repeat after a lost reply. The
reference host marks that page published with an audit
row only when its workflow status is `scheduled`; any other status is refused with `409`, so a stale
queue cannot publish a draft or publish a page twice. It records the `publishId` in
`publish-ids.json`, and answers `{ ok: true, duplicate: true }` without a second audit row when it
sees that id again. The file keeps the newest 500 ids, so it cannot grow without limit; a lost reply
arrives soon, so a repeat still finds its id. `POST /api/notify` records a `noticeId` once
in `notices.json` and answers `{ ok: true, duplicate: true }` on a repeat; it accepts either the full
`due` rows or the compact `ids` form. `notices.json` keeps the newest 500 notice ids too.

A permanent reply stops an item at once: any `4xx` except `408` and `429` means the request will
never succeed, so the worker prints `STOP`, records the reason under `stopped` in the state file and
never sends that id again. After a fix, `--resume ID` (repeatable, or a comma list) takes the id out
of `stopped`, or clears an id that reached `--max-attempts`, so nobody has to edit the state file
by hand; it writes the file, so it cannot be combined with `--dry-run` or `--audit`. A network error, `408`, `429` or a `5xx` is retried as
before, but a `Retry-After` header sets a wait: a run before that time skips the item and says when
it will try again.

A run exits `0` when every due item is published, `1` when a request failed (it retries next run),
`2` on a usage or lock error, and `3` when it gave up on an item, either at the attempt cap or with
a permanent reply. Code `4` means the queue file could not be written; the publish is still in the
ledger and the next run finishes the queue write. Code `3` wins over `4`, and `4` wins over `1`, so
a cron alarm tells an abandoned post apart from a temporary failure or a failed write. A dry run
also exits `3` when an item is already given up.

`--audit` reads only and takes no lock. It names each ledger entry whose queue row is still
scheduled, a stopped entry whose row is still set to go out, each row the rules dropped, and the
oldest due entry that is still waiting. A published id that has left the queue is not a problem,
because removing it is how a host cleans up, and neither is a stopped id whose row was removed or
changed status. It exits `1` when the ledger and the queue disagree, a row was dropped, an entry is
stopped, or an entry is due and still waiting, because that is the sign that the publish job has
stopped. An entry that waits out a `Retry-After` is not counted as stuck. A newly due entry gets a
grace window (`--grace SEC`, 300 by default) before it counts, so an audit that runs between two
worker passes does not alarm; `--grace 0` restores the strict check.

### Publish runbook

1. Build the queue from the page index, and check it in the dialog.
2. Run the worker once with `--dry-run` and read its lines; nothing is sent.
3. Run `--audit`: exit `1` means the ledger and the queue disagree, a row was dropped, or an entry is
   stuck.
4. Put the worker on a timer with `--update-queue` and a `--state` file on a disk the next run keeps.
5. After a `STOP`, fix the page, then run `--resume <id>` and let the next run send it.

Keep the queue and the state file on the worker's host. Alarm on exit `3` and `4`: they mean an
abandoned post and a queue write that failed, not a temporary network error.

## Save a TODO list

`checklist` is the TODO list plugin. A tick is saved as the `checked` attribute in the page HTML:

```html
<ul class="ad-checklist">
  <li class="ad-checklist-item"><label><input type="checkbox" checked> Write the release notes</label></li>
  <li class="ad-checklist-item"><label><input type="checkbox"> Publish the page</label></li>
</ul>
```

The tick needs no backend change and no new `cms.*` key. Save `editor.getHTML()` as before, and a page
loaded from that HTML shows the ticks again.

A published page needs `plugins/checklist/aurora-checklist.css` and the two classes, `ad-checklist`
and `ad-checklist-item`. The stylesheet strikes a ticked item through with no script. The
[TODO list example](../examples/todo-list.html) shows the editor, its saved HTML and a published
page made from the same HTML.

## Keep a page under review

Set `pluginOptions.workflow.lockStatuses` (default `['in-review']`) and the editor becomes read-only
while the page waits for approval. The workflow command still opens, so an editor can move the page
to `published`; leaving the locked status releases the editor. `locked()` tells you whether the
workflow holds the lock.

## Check links against the index

Give `link-check` the page index and a link to a draft or unknown page is reported:

```js
pluginOptions: { linkCheck: { index: '/content/pages.json' } }
```

`run()` resolves with `draft` and `missing` lists beside the broken and unsafe ones.

## Compare language versions

`translations` keeps one entry per locale. Each entry with an address has a **Compare** button in
the dialog; it reads that page and shows the added and removed words with counts, so a translator
can see what is out of date without opening both pages side by side.

## Recipe index

| Job | Where |
| --- | --- |
| Save a page and its `cms.*` data | [Save from the editor](#save-from-the-editor) |
| Build the page and media indexes | [Build the indexes](#build-the-page-and-media-indexes) |
| Apply the redirects | [Apply the redirects](#apply-the-redirects) |
| Publish on a timer | [Publish on schedule](#publish-on-schedule) |
| Save a TODO list | [Save a TODO list](#save-a-todo-list) |
| Lock a page under review | [Keep a page under review](#keep-a-page-under-review) |
| Report links to drafts | [Check links against the index](#check-links-against-the-index) |
| Compare language versions | [Compare language versions](#compare-language-versions) |

## Checklist

- Save `html` and `data` together, in one record.
- Serve the same JSON from one origin; the plugins never send credentials across sites.
- Build the indexes after every save, or serve them from the database.
- Write the redirect rules when a slug changes.
- Run the publish worker on a timer.
- Keep `in-review` read-only.
