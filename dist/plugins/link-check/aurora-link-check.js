/* Plugin: link checker. Finds every link in the editor and reports the broken and unsafe ones.
 *
 * Checks, all local and immediate:
 *   - empty: a link with no address. The editor removes unsafe javascript:, vbscript:
 *     and data: addresses when content loads, so those links also appear here as empty.
 *   - malformed: an address that is not http(s), mailto, tel, a site path or an in-page anchor,
 *     including a typed link with no usable host, address or digits
 *   - missing section: a "#name" link whose target id is not in the content. A figure or
 *     table reference from the cross-references plugin gets wording of its own, because the
 *     author wrote it as "Figure 3", not as a section link
 *   - policy: a valid link type the current markup profile will not carry, such as tel: or
 *     sms: in email markup. This is reported separately from broken links.
 *
 * Optional, when online: with checkRemote on, each http(s) link is requested (HEAD, then
 * GET if HEAD is refused). A link is broken on 404 or 410, or when the request fails. Remote
 * checks run one at a time with a timeout and a cap on the number of links, and they only run
 * when you press the button. They are never run automatically, so opening a document sends no
 * requests. Browsers block most cross-site requests, so a remote result of "unknown" means the
 * site did not allow the check, not that the link works.
 *
 * Problems are marked in place with an outline and a tip, the same way the SEO plugin marks
 * its findings. The marks are never saved: getHTML() returns the content without them.
 *
 * With an index, each site link is compared with the pages in the CMS index. A link to a page
 * whose status is not in indexStatuses is reported as a draft link, and a site path with no page
 * in the index is reported as missing, unless the slug-history data (cms.slugHistory) says the old
 * path redirects to a newer one. Redirects are reported in report.redirects. A published match
 * counts in report.ok. File links, external addresses and in-page anchors are not compared with
 * the index.
 *
 * Options:
 *   checkRemote: false   also request http(s) links (off by default)
 *   maxRemote: 25        most links requested in one run
 *   timeoutMs: 6000      how long each request may take
 *   checkPolicy: true    report links the current markup profile cannot carry
 *   onReport: fn(report) called with { broken, unsafe, unknown, policy, draft, missing, redirects, ok }
 *   index: null          a page-index URL, or an array of { title, slug, url, path, status }
 *   indexStatuses: ['published']  statuses a linked page may have
 *
 * Public API (editor.getPlugin('link-check')):
 *   run(options)  checks now; options.remote overrides checkRemote; resolves to the report
 *   clear()       removes the marks
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      linkCheckButton: 'Check links',
      linkCheckBroken: 'Broken link',
      linkCheckUnsafe: 'Unsafe link',
      linkCheckEmpty: 'Link has no address',
      linkCheckMalformed: 'Address is not a valid link',
      linkCheckMissingAnchor: 'No section with this id exists in the content',
      linkCheckMissingXref: 'This figure or table reference points to something that is gone',
      linkCheckUnknown: 'Could not confirm this link (the site did not allow the check)',
      linkCheckChecking: 'Checking links…',
      linkCheckDone: 'Link check finished',
      linkCheckNone: 'No problems found',
      linkCheckPolicy: 'This {type} link is not available in {markup} markup',
      linkCheckDraft: 'This page links to a {status} page',
      linkCheckMissingPage: 'No page in the index has this address',
      linkCheckRedirect: 'This old address redirects to {to}'
    },
    de: {
      linkCheckButton: 'Links prüfen',
      linkCheckBroken: 'Defekter Link',
      linkCheckUnsafe: 'Unsicherer Link',
      linkCheckEmpty: 'Link hat keine Adresse',
      linkCheckMalformed: 'Adresse ist kein gültiger Link',
      linkCheckMissingAnchor: 'Kein Abschnitt mit dieser ID im Inhalt',
      linkCheckMissingXref: 'Dieser Abbildungs- oder Tabellenverweis zeigt auf ein Element, das nicht mehr vorhanden ist',
      linkCheckUnknown: 'Link nicht bestätigbar (die Seite hat die Prüfung nicht erlaubt)',
      linkCheckChecking: 'Links werden geprüft…',
      linkCheckDone: 'Linkprüfung abgeschlossen',
      linkCheckNone: 'Keine Probleme gefunden',
      linkCheckPolicy: 'Dieser Linktyp ({type}) ist in {markup}-Markup nicht verfügbar',
      linkCheckDraft: 'Diese Seite verlinkt auf eine Seite mit Status {status}',
      linkCheckMissingPage: 'Keine Seite im Index hat diese Adresse',
      linkCheckRedirect: 'Diese alte Adresse leitet auf {to} weiter'
    }
  };

  var ATTR = 'data-aurora-link';
  var MSG = 'data-aurora-link-msg';

  /** The visible label for a link type, using the editor's own link dialog strings. */
  function typeLabel(type, t) {
    var key = { web: 'linkTypeWeb', email: 'linkTypeEmail', tel: 'linkTypePhone', sms: 'linkTypeSms' }[type];
    return key ? t(key) : type;
  }

  /** A web address must have a host; a relative path or an anchor is handled before this. */
  function webProblem(href) {
    if (/^\//.test(href) || /^\.\.?\//.test(href)) return null;
    if (!/^https?:\/\//i.test(href)) return 'malformed';
    try {
      var url = new URL(href);
      if (!/^https?:$/.test(url.protocol) || !url.hostname || /[\s<>]/.test(url.hostname)) return 'malformed';
    } catch (e) {
      return 'malformed';
    }
    return null;
  }

  /** Classifies a link without touching the network. Returns null when the link is fine locally. */
  function localProblem(a, ids) {
    var href = (a.getAttribute('href') || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
    if (!href) return 'empty';
    if (/^(javascript|vbscript|data):/i.test(href)) return 'unsafe';
    // The shared URL policy decides every other scheme; a value it rejects is reported as unsafe.
    if (typeof AuroraDocs.isSafeUrl === 'function' && !AuroraDocs.isSafeUrl(href)) return 'unsafe';
    if (href.charAt(0) === '#') {
      var target = decodeURIComponent(href.slice(1));
      return target && ids.indexOf(target) < 0 ? 'anchor' : null;
    }
    // Typed links are validated by the same normaliser the dialog uses. They are never sent to the
    // network: a phone number or an SMS body is not an HTTP resource, and fetching it would leak it.
    if (/^mailto:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('email', href) ? null : 'malformed';
    if (/^tel:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('tel', href) ? null : 'malformed';
    if (/^sms:/i.test(href)) return AuroraDocs.normalizeLink && AuroraDocs.normalizeLink('sms', href) ? null : 'malformed';
    if (/^https?:\/\//i.test(href)) return webProblem(href);
    if (/^\/(?!\/)/.test(href) || /^\.\.?\//.test(href)) return null;
    return 'malformed';
  }

  /** A valid link whose type the current profile cannot carry, or null. */
  function policyProblem(href, ed) {
    var type = AuroraDocs.linkTypeOf(href);
    var allowed = AuroraDocs.linkTypesFor(ed.markup, ed.options.markupLinkTypes);
    return allowed.indexOf(type) < 0 ? type : null;
  }

  /** One path form for a link and an index page: no query, no hash, no trailing slash. */
  function normalisePath(path) {
    var clean = String(path).replace(/\/{2,}/g, '/').replace(/\/+$/, '');
    return clean || '/';
  }

  /** A site path from a link, or null for an external address, an anchor or a file. */
  function sitePath(href) {
    var value = String(href || '').trim();
    if (!value || value.charAt(0) === '#' || value.slice(0, 2) === '//') return null;
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
    var path = value.split('#')[0].split('?')[0];
    if (!path) return null;
    if (path.charAt(0) !== '/') {
      if (path.slice(0, 2) !== './') return null;
      path = '/' + path.slice(2);
    }
    if (/\.[a-z0-9]{1,8}$/i.test(path)) return null;
    return normalisePath(path);
  }

  /** One path form for a page value that may be a slug, a path or an absolute URL. */
  function pagePath(value) {
    if (typeof value !== 'string' || !value) return null;
    var path = value;
    if (/^https?:\/\//i.test(path)) {
      try { path = new URL(path).pathname; } catch (e) { return null; }
    }
    if (path.charAt(0) !== '/') path = '/' + path;
    return normalisePath(path);
  }

  /** Page lookup by path. A slug, a url and a path all map to the same page. */
  function pageMap(pages) {
    var map = Object.create(null);
    pages.forEach(function (page) {
      if (!page || typeof page !== 'object') return;
      ['url', 'path', 'slug'].forEach(function (key) {
        var path = pagePath(page[key]);
        if (path && !map[path]) map[path] = page;
      });
    });
    return map;
  }

  /** Old slug path -> newer path from slug-history, or an empty map. */
  function redirectMap(ed) {
    var rows = [];
    try {
      var plugin = typeof ed.getPlugin === 'function' ? ed.getPlugin('slug-history') : null;
      if (plugin && typeof plugin.redirects === 'function') rows = plugin.redirects() || [];
    } catch (e) { /* slug-history may not be loaded */ }
    if (!rows.length) {
      var saved = ed.getData ? ed.getData('cms.slugHistory') : null;
      if (saved && Array.isArray(saved.entries)) rows = saved.entries;
    }
    var map = Object.create(null);
    rows.forEach(function (row) {
      if (!row) return;
      var from = pagePath(row.from), to = pagePath(row.to);
      if (from && to && from !== to) map[from] = to;
    });
    return map;
  }

  function redirectTarget(path, redirects) {
    var target = path, seen = Object.create(null), steps = 0, changed = false;
    while (redirects[target] && !seen[target] && steps < 10) {
      seen[target] = true;
      target = redirects[target];
      changed = true;
      steps += 1;
    }
    return changed && target !== path ? target : null;
  }

  AuroraDocs.registerPlugin({
    name: 'link-check',
    displayName: 'Link checker',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ checkRemote: false, maxRemote: 25, timeoutMs: 6000, checkPolicy: true,
        onReport: null, index: null, indexStatuses: ['published'] }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };
      var running = false;
      var indexPromise = null;

      /** The index as an array, loaded once. A failure resolves to null and sends no toast. */
      function indexPages() {
        if (Array.isArray(cfg.index)) return Promise.resolve(cfg.index);
        if (!cfg.index) return Promise.resolve(null);
        if (!indexPromise) {
          // The manifest makes content-index a requirement, so its read is the only one used.
          indexPromise = AuroraContentIndex.load(String(cfg.index)).then(function (data) {
            return data == null ? null : AuroraContentIndex.rows(data, 'pages');
          });
        }
        return indexPromise;
      }

      /** Compares every site link with the index and marks drafts and missing pages. */
      function checkIndex(pages, all, ids, report) {
        var map = pageMap(pages);
        var redirects = redirectMap(ed);
        var allowed = (Array.isArray(cfg.indexStatuses) ? cfg.indexStatuses : ['published'])
          .map(function (value) { return String(value).toLowerCase(); });
        all.forEach(function (a) {
          var href = a.getAttribute('href') || '';
          if (localProblem(a, ids)) return;
          var path = sitePath(href);
          if (!path) return;
          var page = map[path];
          if (!page) {
            var redirect = redirectTarget(path, redirects);
            if (redirect) {
              mark(a, 'redirect', t('linkCheckRedirect', { to: redirect }));
              report.redirects.push({ text: a.textContent.trim().slice(0, 80), href: href, to: redirect });
              return;
            }
            mark(a, 'missing', t('linkCheckMissingPage'));
            report.missing.push({ text: a.textContent.trim().slice(0, 80), href: href });
            return;
          }
          var status = String(page.status || 'published').toLowerCase();
          if (allowed.indexOf(status) >= 0) { report.ok++; return; }
          mark(a, 'draft', t('linkCheckDraft', { status: status }));
          report.draft.push({
            text: a.textContent.trim().slice(0, 80),
            href: href,
            title: typeof page.title === 'string' ? page.title : '',
            status: status
          });
        });
      }

      function links() { return Array.prototype.slice.call(ed.editable.querySelectorAll('a')); }
      function idList() {
        return Array.prototype.map.call(ed.editable.querySelectorAll('[id]'), function (n) { return n.id; });
      }

      function clear() {
        Array.prototype.forEach.call(ed.editable.querySelectorAll('[' + ATTR + ']'), function (a) {
          a.removeAttribute(ATTR);
          a.removeAttribute(MSG);
        });
        ed.editable.classList.remove('aurora-link-marks-on');
      }

      function mark(a, kind, message) {
        a.setAttribute(ATTR, kind);
        a.setAttribute(MSG, message);
      }

      /** One request with a timeout. Resolves to 'ok', 'broken', or 'unknown'. */
      function probe(url) {
        var sameOrigin = false;
        try { sameOrigin = new URL(url, location.href).origin === location.origin; } catch (e) { sameOrigin = false; }
        function attempt(method) {
          var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timer = setTimeout(function () { if (ctl) ctl.abort(); }, cfg.timeoutMs);
          return AuroraDocs.request(url, {
            method: method, mode: 'cors', redirect: 'follow', credentials: 'omit', ok: false,
            signal: ctl ? ctl.signal : undefined
          })
            .then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
        }
        // HEAD first, with no cookies. A same-origin link is never retried with GET, so checking it
        // cannot trigger a GET action; only cross-origin links get the GET fallback.
        return attempt('HEAD')
          .then(function (r) {
            if (!sameOrigin && (r.status === 405 || r.status === 501)) return attempt('GET');
            return r;
          }, function (e) { if (sameOrigin) throw e; return attempt('GET'); })
          .then(function (r) {
            // The body is never needed for a link probe; cancel it so a GET fallback cannot
            // download a large page just to read its status.
            if (r.body && typeof r.body.cancel === 'function') {
              try {
                var bodyJob = r.body.cancel();
                if (bodyJob && typeof bodyJob.catch === 'function') bodyJob.catch(function () {});
              } catch (e) { /* an already-consumed body cannot be cancelled */ }
            }
            if (r.status === 404 || r.status === 410) return 'broken';
            if (r.ok) return 'ok';
            return 'unknown';
          })
          .catch(function () {
            // A CORS block looks the same as a dead site from the browser, so report it as unknown.
            return 'unknown';
          });
      }

      /** Runs the local checks, and optionally the remote ones, and returns the report. */
      function run(options) {
        if (running) return Promise.resolve(null);
        running = true;
        clear();
        var remote = options && typeof options.remote === 'boolean' ? options.remote : cfg.checkRemote;
        var report = { broken: [], unsafe: [], unknown: [], policy: [], draft: [], missing: [], redirects: [], ok: 0 };
        var ids = idList();
        var all = links();

        all.forEach(function (a) {
          var p = localProblem(a, ids);
          if (!p) return;
          // A cross-reference reads as "Figure 3" to the author, so its dead address is not
          // reported as a missing section. The class name is fixed by the other plugin's markup.
          var isXref = p === 'anchor' && (' ' + (a.getAttribute('class') || '') + ' ').indexOf(' ad-xref ') >= 0;
          var text = p === 'unsafe' ? t('linkCheckUnsafe') : p === 'empty' ? t('linkCheckEmpty')
            : p === 'anchor' ? t(isXref ? 'linkCheckMissingXref' : 'linkCheckMissingAnchor') : t('linkCheckMalformed');
          mark(a, p === 'unsafe' ? 'error' : 'broken', text);
          (p === 'unsafe' ? report.unsafe : report.broken).push({ text: a.textContent.trim().slice(0, 80), href: a.getAttribute('href') || '', reason: p });
        });
        // Note: after sanitising, a javascript: link has no href, so it is reported as "empty" here.

        if (cfg.checkPolicy) {
          all.forEach(function (a) {
            var href = (a.getAttribute('href') || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
            if (!href || localProblem(a, ids)) return;
            var type = policyProblem(href, ed);
            if (!type) return;
            var message = t('linkCheckPolicy', { type: typeLabel(type, t), markup: ed.markup });
            mark(a, 'policy', message);
            report.policy.push({ text: a.textContent.trim().slice(0, 80), href: href, reason: 'policy', type: type });
          });
        }

        var remoteLinks = remote ? all.filter(function (a) {
          return /^https?:\/\//i.test((a.getAttribute('href') || '').trim()) && !localProblem(a, ids)
            && !(cfg.checkPolicy && policyProblem((a.getAttribute('href') || '').trim(), ed));
        }).slice(0, cfg.maxRemote) : [];

        // The index checks run first; remote requests then run one at a time, so a slow site
        // cannot flood the page with requests.
        var chain = Promise.resolve();
        if (cfg.index && all.length) {
          chain = indexPages().then(function (pages) {
            if (pages) checkIndex(pages, all, ids, report);
          });
        }
        remoteLinks.forEach(function (a) {
          chain = chain.then(function () {
            return probe(a.getAttribute('href').trim()).then(function (state) {
              var href = a.getAttribute('href') || '';
              if (state === 'broken') {
                mark(a, 'broken', t('linkCheckBroken'));
                report.broken.push({ text: a.textContent.trim().slice(0, 80), href: href, reason: 'http' });
              } else if (state === 'unknown') {
                mark(a, 'unknown', t('linkCheckUnknown'));
                report.unknown.push({ text: a.textContent.trim().slice(0, 80), href: href });
              } else {
                report.ok++;
              }
            });
          });
        });

        return chain.then(function () {
          if (remoteLinks.length || all.length || report.draft.length || report.missing.length) ed.editable.classList.add('aurora-link-marks-on');
          running = false;
          if (typeof cfg.onReport === 'function') cfg.onReport.call(ed, report);
          return report;
        }, function () { running = false; return report; });
      }

      ed.addCommand({
        name: 'linkCheck', group: 'tools', type: 'button', label: 'linkCheckButton', icon: 'linkcheck',
        run: function () {
          if (running) return;
          // Pressing the button again clears the marks, as the SEO check does.
          if (ed.editable.querySelector('[' + ATTR + ']')) { clear(); return; }
          run();
        }
      });

      // A profile switch changes which types are valid; old policy marks must not linger.
      ed.on('markup', clear);

      return {
        run: run,
        clear: clear
      };
    }
  });
})(window.AuroraDocs);
