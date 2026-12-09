# Example CMS host

A small, dependency-free Node server that shows what a host must do with the data the
AuroraDocs CMS plugins keep beside the HTML. It is an example, not a production server:
there are no accounts, sessions or rate limits.

## Start

```sh
node examples/cms/server.mjs --root ./data --port 8820
```

Pages are stored as `./data/pages/<id>.json`. Each file holds the document HTML, the
`cms.*` data and an `updatedAt` stamp. `schema.json` describes that shape.

## Routes

```sh
# the page index used by the pickers
curl http://127.0.0.1:8820/api/pages

# one page
curl http://127.0.0.1:8820/api/pages/about

# save a page: send the updatedAt you read, so two editors cannot overwrite each other
curl -X PUT http://127.0.0.1:8820/api/pages/about \
  -H 'content-type: application/json' \
  --data '{"id":"about","html":"<p>Hello</p>","updatedAt":"2026-01-01T00:00:00.000Z","data":{"cms.meta":{"slug":"about","excerpt":"","canonical":"","socialImage":"","tags":[]}}}'

# redirect rules built from every page's cms.slugHistory
curl 'http://127.0.0.1:8820/api/redirects?format=json'
curl 'http://127.0.0.1:8820/api/redirects?format=htaccess'
curl 'http://127.0.0.1:8820/api/redirects?format=nginx'
```

A save without `updatedAt`, or with an old one, gets `409` and the current stamp.

## What a real host must do

1. Save the HTML and the whole `data` object together. `editor.getData()` returns every
   `cms.*` key, so one request carries the page and its metadata.
2. Keep the page index in step with the saved files. `scripts/cms-index.mjs` builds the
   picker index from a folder of pages.
3. Apply the redirect rules when a slug changes.
4. Run `scripts/publish-worker.mjs` (or an equivalent cron job) for scheduled pages.
5. Add authentication, authorisation, HTTPS and a size limit your server can carry. This
   example only limits the request body and validates the payload shape.
