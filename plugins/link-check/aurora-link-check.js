/* Plugin: link checker. Finds every link in the editor and reports the broken and unsafe ones.
 *
 * Checks, all local and immediate:
 *   - empty: a link with no address. The editor removes unsafe javascript:, vbscript:
 *     and data: addresses when content loads, so those links also appear here as empty.
 *   - malformed: an address that is not http(s), mailto, tel, a site path or an in-page anchor,
 *     including a typed link with no usable host, address or digits
 *   - missing section: a "#name" link whose target id is not in the content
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
 * Options:
 *   checkRemote: false   also request http(s) links (off by default)
 *   maxRemote: 25        most links requested in one run
 *   timeoutMs: 6000      how long each request may take
 *   checkPolicy: true    report links the current markup profile cannot carry
 *   onReport: fn(report) called with { broken, unsafe, unknown, policy, ok } after each run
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
      linkCheckUnknown: 'Could not confirm this link (the site did not allow the check)',
      linkCheckChecking: 'Checking links…',
      linkCheckDone: 'Link check finished',
      linkCheckNone: 'No problems found',
      linkCheckPolicy: 'This {type} link is not available in {markup} markup'
    },
    de: {
      linkCheckButton: 'Links prüfen',
      linkCheckBroken: 'Defekter Link',
      linkCheckUnsafe: 'Unsicherer Link',
      linkCheckEmpty: 'Link hat keine Adresse',
      linkCheckMalformed: 'Adresse ist kein gültiger Link',
      linkCheckMissingAnchor: 'Kein Abschnitt mit dieser ID im Inhalt',
      linkCheckUnknown: 'Link nicht bestätigbar (die Seite hat die Prüfung nicht erlaubt)',
      linkCheckChecking: 'Links werden geprüft…',
      linkCheckDone: 'Linkprüfung abgeschlossen',
      linkCheckNone: 'Keine Probleme gefunden',
      linkCheckPolicy: 'Dieser Linktyp ({type}) ist in {markup}-Markup nicht verfügbar'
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

  AuroraDocs.registerPlugin({
    name: 'link-check',
    displayName: 'Link checker',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ checkRemote: false, maxRemote: 25, timeoutMs: 6000, checkPolicy: true, onReport: null }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };
      var running = false;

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
        function attempt(method) {
          var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          var timer = setTimeout(function () { if (ctl) ctl.abort(); }, cfg.timeoutMs);
          return fetch(url, { method: method, mode: 'cors', redirect: 'follow', signal: ctl ? ctl.signal : undefined })
            .then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
        }
        // HEAD is tried first. GET is used once if HEAD fails on the network or the server refuses HEAD.
        return attempt('HEAD')
          .then(function (r) {
            if (r.status === 405 || r.status === 501) return attempt('GET');
            return r;
          }, function () { return attempt('GET'); })
          .then(function (r) {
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
        var report = { broken: [], unsafe: [], unknown: [], policy: [], ok: 0 };
        var ids = idList();
        var all = links();

        all.forEach(function (a) {
          var p = localProblem(a, ids);
          if (!p) return;
          var text = p === 'unsafe' ? t('linkCheckUnsafe') : p === 'empty' ? t('linkCheckEmpty')
            : p === 'anchor' ? t('linkCheckMissingAnchor') : t('linkCheckMalformed');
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

        // Remote checks run one at a time, so a slow site cannot flood the page with requests.
        var chain = Promise.resolve();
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
          if (remoteLinks.length || all.length) ed.editable.classList.add('aurora-link-marks-on');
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
