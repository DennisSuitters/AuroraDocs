# Run a CMS with AuroraDocs

The jobs that run beside the editor: build the indexes its pickers read, write the redirect rules, and publish a page when its time comes. The payload, the reference host and the editor side are in [Build a CMS](CMS.md).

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
