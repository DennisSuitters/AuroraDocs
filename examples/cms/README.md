# Example CMS host

A small, dependency-free Node server that shows what a host must do with the data the
AuroraDocs CMS plugins keep beside the HTML. It is an example, not a production server:
there are no accounts, sessions or rate limits.

## Start

```sh
node examples/cms/server.mjs --root ./data --port 8820 --token "$TOKEN"
```

Pass `--token` to make writes need `Authorization: Bearer <token>`. Without it a write needs no
token. GET stays open in both cases.

Pages are stored as `./data/pages/<id>.json`. Each file holds the document HTML, the
`cms.*` data and an `updatedAt` stamp. `schema.json` describes that shape. The host sanitises the
HTML with `server/render.mjs` before storing it; a bare YouTube embed accepted by the editor is
kept, while other iframes, scripts and event handlers are removed. Content can be lost during a
save: the renderer sanitiser removes elements such as SVG and any iframe other than that bare
YouTube embed, and drops unknown tags. Request bodies are capped at 5 MB (including chunked
multipart saves), and `--site` refuses paths that resolve outside the site folder.

## Save from a browser

`--site` makes the host serve this checkout as well as its API, so the editor page and its save
share one origin. That is the shape of a real CMS, and the page needs no CORS rule:

```sh
node examples/cms/server.mjs --root ./data --port 8820 --site .
```

Open <http://127.0.0.1:8820/examples/cms/save.html>. The page stages a page body with the
`content-meta` plugin and sends both the HTML and the `cms.*` data with **Save page**. It reads the
stored page again on the next visit, and a second tab cannot overwrite a newer copy because the
editor sends the `ETag` it read as `If-Match`. `test/cms-save-demo.mjs` covers it.

## Routes

```sh
# the page index used by the pickers
curl http://127.0.0.1:8820/api/pages

# one page
curl http://127.0.0.1:8820/api/pages/about

# save a page: send the updatedAt you read, so two editors cannot overwrite each other
curl -X PUT http://127.0.0.1:8820/api/pages/about \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  --data '{"id":"about","html":"<p>Hello</p>","updatedAt":"2026-01-01T00:00:00.000Z","data":{"cms.meta":{"slug":"about","excerpt":"","canonical":"","socialImage":"","tags":[]}}}'

# the editor's own save posts multipart/form-data with `content` and, with save.data, `data`
curl -X POST http://127.0.0.1:8820/api/pages/about \
  -H "Authorization: Bearer $TOKEN" -H 'If-Match: "2026-01-01T00:00:00.000Z"' \
  -F 'content=<p>Hello</p>' -F 'data={"cms.meta":{"slug":"about","excerpt":"","canonical":"","socialImage":"","tags":[]}}'

# create only: 412 when the id already exists (the editor's save.ifNoneMatch)
curl -X POST http://127.0.0.1:8820/api/pages/new-page \
  -H "Authorization: Bearer $TOKEN" -H 'If-None-Match: *' -F 'content=<p>New</p>'

# redirect rules built from every page's cms.slugHistory
curl 'http://127.0.0.1:8820/api/redirects?format=json'
curl 'http://127.0.0.1:8820/api/redirects?format=htaccess'
curl 'http://127.0.0.1:8820/api/redirects?format=nginx'
```

A save without `updatedAt`, or with an old one, gets `409` and the current stamp. With `If-Match`,
a different token gets `412` and the current `ETag` instead, which is the reply the editor's conflict
panel expects. A `POST` with no `If-Match` on an existing page also gets `412`; a new page saves
with no token. `If-None-Match: *` is create-only: it fails with `412` when the page exists, and
sending both headers is a `400`.

`GET /api/pages/:id` returns the same `ETag`. Send it back in `If-None-Match` and an unchanged page
is a `304` with no body.

A write with a token set and no matching `Authorization` header gets `401`. A write whose `Origin`
is another site gets `403`, so a form on another site cannot post here; a request with no `Origin`
(curl, same-origin fetch) is allowed.

`GET /api/pages` lists readable pages in `pages` and any file it could not read in `skipped`
(`[{ id, error }]`), so a corrupt file is visible instead of silently missing.

## What a real host must do

1. Save the HTML and the whole `data` object together. `editor.getData()` returns every
   `cms.*` key, so one request carries the page and its metadata.
2. Keep the page index in step with the saved files. `scripts/cms-index.mjs` builds the
   picker index from a folder of pages.
3. Apply the redirect rules when a slug changes.
4. Run `scripts/publish-worker.mjs` (or an equivalent cron job) for scheduled pages.
5. Add real accounts, a session or signed token, and HTTPS. The example has a 5 MB body cap,
   sanitises stored HTML and checks one bearer token and the `Origin` of a write, but it has no
   accounts, sessions or rate limits.
