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

It has **no authentication**. Put it behind your own sign-in and permissions before you use it.

## Build the page and media indexes

Every picker reads a JSON index. Write it from the content folder instead of by hand:

```bash
node scripts/cms-index.mjs --root content/pages --out content/pages.json \
  --media content/media --media-out content/media.json --base /
```

A page is an HTML file plus an optional sidecar `<name>.json` with `slug`, `title`, `excerpt`,
`status`, `lang` and `updatedAt`. Missing values fall back to the heading, the first paragraph and
`draft`. Media files become `{ items: [...] }` rows for `media-files` (PDF, video, audio) and images.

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

## Apply the redirects

`slug-history` collects old and new slugs. Write server rules from them:

```js
const rules = editor.getPlugin('slug-history').rules('htaccess'); // or 'nginx' or 'json'
```

The host can also read the saved `cms.slugHistory` entries and build `/api/redirects`; the reference
server does exactly that.

## Publish on schedule

`publish-queue` shows what is due and can notify one endpoint. A cron job can do the publishing:

```bash
node scripts/publish-worker.mjs --queue queue.json \
  --endpoint https://cms.example.com/api/publish --token "$TOKEN" --state .publish-state.json
```

The worker sends only `scheduled` items whose time has passed, one at a time, and records each
success so a rerun does not publish twice. A failed item is retried on the next run.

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

## Checklist

- Save `html` and `data` together, in one record.
- Serve the same JSON from one origin; the plugins never send credentials across sites.
- Build the indexes after every save, or serve them from the database.
- Write the redirect rules when a slug changes.
- Run the publish worker on a timer.
- Keep `in-review` read-only.
