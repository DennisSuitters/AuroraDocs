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
redirect rules. It sanitises each stored HTML body with `server/render.mjs`, caps every request body
at 5 MB (including chunked multipart saves), and resolves site paths against the real site folder
so a symlink cannot escape it. Stored HTML keeps a bare YouTube embed (the same embed the editor
allows); other iframes, scripts and event handlers are removed. Content can be lost during a save:
the renderer sanitiser removes elements such as SVG and any iframe other than that bare YouTube
embed, and drops unknown tags. See [what the sanitiser removes](SAVE-ENDPOINTS.md#what-the-sanitiser-removes)
for before-and-after examples. Review the stored HTML if the page uses custom markup, and complete
the [deployment security checklist](../SECURITY.md#deployment-checklist) before exposing the host.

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

`--site` serves the files in that folder. Dot files, `node_modules` and symlinks that resolve
outside the folder are refused, but every other file is readable, so point it at the site folder
and not at a home folder. Keep the editor pages and their assets there, and keep the data root
outside it.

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

## Validate and print page metadata

The body sanitiser cleans `html`, not the `cms.*` data beside it. Validate those values on the
server before storing them, and encode them on output so a title, slug, URL, tag or JSON-LD block
cannot inject markup. The rules are shared by `scripts/cms-meta.mjs` (Node) and
`examples/cms/cms-meta.php` (PHP), and `test/cms-meta.mjs` checks that both agree.

```js
import {
  validateCmsData, validateSlug, encodeHtml, encodeAttr, encodeUrl, encodeJsonLd, renderMetaHead
} from './scripts/cms-meta.mjs';

const checked = validateCmsData(payload.data, { allowUnknown: false });
if (!checked.ok) throw new Error('invalid CMS metadata');
const slug = validateSlug(checked.value['cms.meta'].slug, { allowEmpty: false });
const title = 'About the team'; // the page title from your template
const head = renderMetaHead({
  title: title,
  excerpt: checked.value['cms.meta'].excerpt,
  canonical: checked.value['cms.meta'].canonical,
  socialImage: checked.value['cms.meta'].socialImage,
  tags: checked.value['cms.meta'].tags,
  jsonLd: { '@type': 'Article', name: title }
});
```

```php
require __DIR__ . '/examples/cms/cms-meta.php'; // from the project root; use __DIR__ . '/cms-meta.php' inside examples/cms
$checked = aurora_cms_validate_cms_data($data, ['allowUnknown' => false]);
if (!$checked['ok']) { http_response_code(400); exit; }
$slug = aurora_cms_validate_slug($checked['value']['cms.meta']['slug'], ['allowEmpty' => false]);
$title = 'About the team'; // the page title from your template
$head = aurora_cms_render_meta_head([
    'title' => $title,
    'excerpt' => $checked['value']['cms.meta']['excerpt'],
    'canonical' => $checked['value']['cms.meta']['canonical'],
    'socialImage' => $checked['value']['cms.meta']['socialImage'],
    'tags' => $checked['value']['cms.meta']['tags']
]);
```

The validators cover slugs, titles and excerpts, URLs, site paths, tags, taxonomy terms, dates,
ids, locale tags, workflow statuses and booleans, plus the full `cms.*` object. They refuse
control and invisible bidi characters, overlong values, traversal, unsafe URL schemes, unknown
keys and prototype-polluting names. The encoders are `encodeHtml`, `encodeAttr`, `encodeUrl` and
`encodeJsonLd`; `renderMetaHead` omits invalid values and escapes valid ones for the page head.
Use these helpers in your own theme as well as in `examples/cms/server.mjs`; the body sanitiser is
not a substitute for metadata validation and output encoding.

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

## Run the site

The jobs that build the indexes, write the redirects and publish a page on time are on
[Run a CMS](CMS-OPERATIONS.md). Start there once the editor can save a page.

## Recipe index

| Job | Where |
| --- | --- |
| Save a page and its `cms.*` data | [Save from the editor](#save-from-the-editor) |
| Build the page and media indexes | [Build the indexes](CMS-OPERATIONS.md#build-the-page-and-media-indexes) |
| Apply the redirects | [Apply the redirects](CMS-OPERATIONS.md#apply-the-redirects) |
| Publish on a timer | [Publish on schedule](CMS-OPERATIONS.md#publish-on-schedule) |
| Validate and print metadata | [Validate and print page metadata](#validate-and-print-page-metadata) |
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
