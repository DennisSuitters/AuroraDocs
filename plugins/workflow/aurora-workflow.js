/* Plugin: publishing workflow. A browser-only status panel for a CMS: draft, in review,
 * published or scheduled, with a publish time, reviewer, note and a short audit trail.
 *
 * Nothing is sent anywhere. The state lives in the editor's data store under
 * `cms.workflow`, so a host saves it beside the document (ed.getData('cms.workflow')).
 * The saved HTML is unchanged.
 *
 * Options (pluginOptions.workflow):
 *   defaultStatus: 'draft'  status a new document starts in
 *   requireReviewer: false  publishing from in-review needs a reviewer name
 *
 * Public API (editor.getPlugin('workflow')):
 *   get()        a copy of the state
 *   set(patch)   validates and merges a patch; true when saved, false when refused
 *   status()     the current status
 *   publish()    marks the document published now; true when saved
 *   history()    the audit entries, newest first
 *
 * Events: `workflow:change` with the new state.
 */
(function (AuroraDocs) {
  'use strict';

  var STATUSES = ['draft', 'in-review', 'published', 'scheduled'];
  var STATUS_LABEL = {
    draft: 'workflowDraft',
    'in-review': 'workflowInReview',
    published: 'workflowPublished',
    scheduled: 'workflowScheduled'
  };
  var AUDIT_LIMIT = 50;

  var strings = {
    en: {
      workflow: 'Workflow',
      workflowTitle: 'Publishing workflow',
      workflowOpen: 'Open the publishing workflow',
      workflowStatus: 'Status',
      workflowPublishAt: 'Publish at',
      workflowReviewer: 'Reviewer',
      workflowNote: 'Note',
      workflowAudit: 'History',
      workflowAuditEmpty: 'No status changes yet.',
      workflowDraft: 'Draft',
      workflowInReview: 'In review',
      workflowPublished: 'Published',
      workflowScheduled: 'Scheduled',
      workflowSave: 'Save',
      workflowCurrent: 'Current status: {status}',
      workflowSaved: 'Workflow updated.',
      workflowErrStatus: 'Unknown workflow status.',
      workflowErrSchedule: 'A scheduled document needs a publish time in the future.',
      workflowErrReviewer: 'Publishing a document in review needs a reviewer.',
      workflowAt: '{from} to {to}'
    },
    de: {
      workflow: 'Workflow',
      workflowTitle: 'Veröffentlichungs-Workflow',
      workflowOpen: 'Veröffentlichungs-Workflow öffnen',
      workflowStatus: 'Status',
      workflowPublishAt: 'Veröffentlichen am',
      workflowReviewer: 'Prüferin oder Prüfer',
      workflowNote: 'Notiz',
      workflowAudit: 'Verlauf',
      workflowAuditEmpty: 'Noch keine Statusänderungen.',
      workflowDraft: 'Entwurf',
      workflowInReview: 'In Prüfung',
      workflowPublished: 'Veröffentlicht',
      workflowScheduled: 'Geplant',
      workflowSave: 'Speichern',
      workflowCurrent: 'Aktueller Status: {status}',
      workflowSaved: 'Workflow aktualisiert.',
      workflowErrStatus: 'Unbekannter Workflow-Status.',
      workflowErrSchedule: 'Ein geplantes Dokument braucht eine Veröffentlichungszeit in der Zukunft.',
      workflowErrReviewer: 'Das Veröffentlichen eines Dokuments in Prüfung braucht eine Prüferin oder einen Prüfer.',
      workflowAt: '{from} nach {to}'
    }
  };

  function make(tag, attrs, children) {
    return AuroraDocs.make(tag, attrs, children);
  }

  /** A local datetime string for <input type="datetime-local">: YYYY-MM-DDTHH:MM. */
  function localInput(date) {
    var d = date || new Date();
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  AuroraDocs.registerPlugin({
    name: 'workflow',
    displayName: 'Publishing workflow',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({ defaultStatus: 'draft', requireReviewer: false }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };
      var lastError = null;
      var state = read();

      function read() {
        var saved = ed.getData('cms.workflow');
        var start = STATUSES.indexOf(cfg.defaultStatus) >= 0 ? cfg.defaultStatus : 'draft';
        if (!saved || typeof saved !== 'object' || STATUSES.indexOf(saved.status) < 0) {
          return { status: start, publishAt: '', reviewer: '', note: '', audit: [] };
        }
        return {
          status: saved.status,
          publishAt: typeof saved.publishAt === 'string' ? saved.publishAt : '',
          reviewer: typeof saved.reviewer === 'string' ? saved.reviewer : '',
          note: typeof saved.note === 'string' ? saved.note : '',
          audit: Array.isArray(saved.audit) ? saved.audit.slice(0, AUDIT_LIMIT) : []
        };
      }

      function copy() {
        return {
          status: state.status,
          publishAt: state.publishAt,
          reviewer: state.reviewer,
          note: state.note,
          audit: state.audit.map(function (row) { return Object.assign({}, row); })
        };
      }

      function statusLabel(value) { return t(STATUS_LABEL[value] || 'workflowDraft'); }

      function future(value) {
        var at = Date.parse(value);
        return !isNaN(at) && at > Date.now();
      }

      function saveState() {
        ed.setData('cms.workflow', copy());
        ed.emit('workflow:change', copy());
        paint();
      }

      /** Validates one target state, without changing anything. */
      function check(next, previous) {
        if (STATUSES.indexOf(next.status) < 0) { lastError = 'workflowErrStatus'; return false; }
        if (next.status === 'scheduled' && !future(next.publishAt)) {
          lastError = 'workflowErrSchedule';
          return false;
        }
        if (next.status === 'published' && previous.status === 'in-review' && cfg.requireReviewer
            && !String(next.reviewer || '').trim()) {
          lastError = 'workflowErrReviewer';
          return false;
        }
        lastError = null;
        return true;
      }

      /**
       * Merges a patch and saves it. A status change appends one audit row and caps the history,
       * so the stored state cannot grow without limit.
       */
      function set(patch) {
        if (!patch || typeof patch !== 'object') return false;
        var next = copy();
        ['status', 'publishAt', 'reviewer', 'note'].forEach(function (key) {
          if (Object.prototype.hasOwnProperty.call(patch, key)) next[key] = String(patch[key] == null ? '' : patch[key]);
        });
        if (STATUSES.indexOf(next.status) < 0) { lastError = 'workflowErrStatus'; return false; }
        // A published document that never had a time gets the moment it was published.
        if (next.status === 'published' && !next.publishAt) next.publishAt = localInput(new Date());
        if (!check(next, state)) return false;
        if (next.status !== state.status) {
          next.audit.unshift({
            at: new Date().toISOString(),
            from: state.status,
            to: next.status,
            note: next.note || ''
          });
          next.audit = next.audit.slice(0, AUDIT_LIMIT);
        }
        state = next;
        saveState();
        return true;
      }

      function publish() {
        return set({ status: 'published', publishAt: localInput(new Date()) });
      }

      function paint() {
        if (!badge) return;
        badge.textContent = statusLabel(state.status);
        badge.setAttribute('data-status', state.status);
        badge.title = t('workflowOpen') + ' · ' + statusLabel(state.status);
      }

      // A badge in the status bar is the always-visible part of the workflow: the toolbar button
      // opens the panel, the badge says where the document stands.
      var badge = make('span', { class: 'aurora-workflow-badge', 'aria-live': 'polite' });
      badge.style.fontSize = '12px';
      badge.style.padding = '0 .35rem';
      badge.style.borderRadius = '999px';
      badge.style.border = '1px solid currentColor';
      if (ed.statusExtra) ed.statusExtra.appendChild(badge);
      paint();

      ed.addCommand({
        name: 'workflow',
        group: 'view',
        type: 'button',
        label: 'workflow',
        icon: 'revisions',
        run: function (editor) { editor.openModal('workflow', { title: 'workflowTitle' }); }
      });

      ed.registerModal('workflow', function (api) {
        var current = copy();
        var msg = make('p', { class: 'aurora-workflow-msg', role: 'status' });
        var line = make('p', { class: 'aurora-workflow-current', role: 'status',
          text: t('workflowCurrent', { status: statusLabel(current.status) }) });

        var status = make('select', { class: 'aurora-workflow-status', 'aria-label': t('workflowStatus') });
        STATUSES.forEach(function (value) {
          var option = make('option', { value: value, text: statusLabel(value) });
          if (value === current.status) option.selected = true;
          status.appendChild(option);
        });
        status.addEventListener('change', function () {
          line.textContent = t('workflowCurrent', { status: statusLabel(status.value) });
        });

        var publishAt = make('input', { type: 'datetime-local', class: 'aurora-workflow-publish-at',
          'aria-label': t('workflowPublishAt') });
        publishAt.value = current.publishAt || '';

        var reviewer = make('input', { type: 'text', class: 'aurora-workflow-reviewer',
          'aria-label': t('workflowReviewer'), placeholder: t('workflowReviewer') });
        reviewer.value = current.reviewer || '';

        var note = make('textarea', { class: 'aurora-workflow-note', rows: '3',
          'aria-label': t('workflowNote'), placeholder: t('workflowNote') });
        note.value = current.note || '';

        function field(labelKey, control) {
          var id = 'aurora-wf-' + labelKey + '-' + Math.random().toString(36).slice(2, 7);
          control.id = id;
          var label = make('label', { for: id, text: t(labelKey) });
          return make('div', { class: 'aurora-field' }, [label, control]);
        }

        var audit = make('ul', { class: 'aurora-workflow-audit', 'aria-label': t('workflowAudit') });
        if (!current.audit.length) {
          audit.appendChild(make('li', { text: t('workflowAuditEmpty') }));
        } else {
          current.audit.forEach(function (row) {
            var from = statusLabel(row.from), to = statusLabel(row.to);
            var text = t('workflowAt', { from: from, to: to });
            var when = row.at ? new Date(row.at).toLocaleString() : '';
            var item = make('li', {}, [
              make('span', { class: 'aurora-workflow-when', text: when + (when ? ' · ' : '') }),
              make('span', { text: text }),
              row.note ? make('span', { class: 'aurora-workflow-note-text', text: ' — ' + row.note }) : null
            ].filter(Boolean));
            audit.appendChild(item);
          });
        }
        audit.style.maxHeight = '10rem';
        audit.style.overflow = 'auto';

        api.body.appendChild(line);
        api.body.appendChild(field('workflowStatus', status));
        api.body.appendChild(field('workflowPublishAt', publishAt));
        api.body.appendChild(field('workflowReviewer', reviewer));
        api.body.appendChild(field('workflowNote', note));
        api.body.appendChild(make('h3', { class: 'aurora-workflow-audit-title', text: t('workflowAudit') }));
        api.body.appendChild(audit);
        api.body.appendChild(msg);

        var cancel = make('button', { type: 'button', class: 'aurora-secondary', text: t('cancel') });
        cancel.addEventListener('click', api.close);
        var save = make('button', { type: 'button', class: 'aurora-primary', text: t('workflowSave') });
        save.addEventListener('click', function () {
          var ok = set({
            status: status.value,
            publishAt: publishAt.value,
            reviewer: reviewer.value,
            note: note.value
          });
          if (!ok) {
            msg.textContent = t(lastError || 'workflowErrStatus');
            return;
          }
          ed.notify(t('workflowSaved'), 'ok');
          api.close();
        });
        api.foot.appendChild(cancel);
        api.foot.appendChild(save);
      });

      return {
        get: copy,
        set: set,
        status: function () { return state.status; },
        publish: publish,
        history: function () { return state.audit.map(function (row) { return Object.assign({}, row); }); }
      };
    },
    destroy: function () { /* the badge and command go with the editor */ }
  });
})(window.AuroraDocs);
