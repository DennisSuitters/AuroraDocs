/* AuroraDocs — UI: toolbar, popovers, colour, fonts, context menu, keyboard and code view. */
(function (AuroraDocs) {
  'use strict';
  var P = AuroraDocs.prototype;
  var make = AuroraDocs.make;

  /* ---------- icons ---------- */

  // Active SVG elements are dropped from an icon before it is shown. Matching on the DOM rather
  // than on the text matters: an attribute split by a "/" or a newline slips past a regex.
  var SVG_DROP = /^(script|foreignObject|iframe|object|embed|audio|video|animate|animateMotion|animateTransform|set)$/i;

  function cleanSVG(text) {
    if (!text) return null;
    // Parsed in an inert <template>: nothing in an icon can run while it is being cleaned.
    var tpl = document.createElement('template');
    AuroraDocs.setHTML(tpl, String(text)
      .replace(/<\?xml[\s\S]*?\?>/gi, '')
      .replace(/<!DOCTYPE[\s\S]*?>/gi, ''));
    var svg = tpl.content.querySelector('svg');
    if (!svg) return null;
    Array.prototype.slice.call(svg.querySelectorAll('*')).forEach(function (el) {
      if (SVG_DROP.test(el.localName || el.nodeName)) el.parentNode.removeChild(el);
    });
    // Check the root as well as every remaining node: the root can carry handlers too.
    [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*'))).forEach(function (el) {
      Array.prototype.slice.call(el.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var value = String(attr.value || '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
        if (name.indexOf('on') === 0) { el.removeAttribute(attr.name); return; }
        if ((name === 'href' || name === 'xlink:href' || name === 'src') && /^(javascript|vbscript|data):/i.test(value)) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return svg.outerHTML;
  }

  /** Command names are camelCase (alignLeft); icon files and keys are kebab-case (align-left). */
  function iconKey(name) {
    return String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  P._iconNode = function (name) {
    var url = iconKey(name);
    var svg = cleanSVG(this._icons[url]);
    var span = make('span', { class: 'aurora-icon', 'aria-hidden': 'true' });
    if (svg) {
      var tpl = document.createElement('template');
      AuroraDocs.setHTML(tpl, svg);
      var el = tpl.content.querySelector('svg');
      if (el) {
        el.setAttribute('focusable', 'false');
        if (el.getAttribute('data-mirror') === 'true') el.setAttribute('data-mirror', 'true');
        span.appendChild(document.importNode(el, true));
        return span;
      }
    }
    return null;
  };

  /* ---------- shortcut labels ---------- */

  P._shortcutFor = function (cmd) {
    var keys = this.options.shortcuts && this.options.shortcuts.keys || {};
    var combo = keys[cmd.name] || cmd.shortcut;
    return combo || null;
  };

  // The shortcut of a command looked up by name, or null. Menu items use it so the key they show
  // always matches the command they run, including any custom key set in the options.
  P._cmdShortcut = function (name) {
    var cmd = this.commands && this.commands.get(name);
    return cmd ? this._shortcutFor(cmd) : null;
  };

  // The ARIA form of a combo (aria-keyshortcuts): Mod becomes Meta on Mac and Control elsewhere.
  P._ariaKeys = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? 'Meta' : 'Control';
      if (/^alt$/i.test(k)) return 'Alt';
      if (/^shift$/i.test(k)) return 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join('+');
  };

  P._shortcutLabel = function (combo) {
    if (!combo) return '';
    return combo.split('+').map(function (p) {
      var k = p.trim();
      if (/^mod$/i.test(k)) return AuroraDocs.isMac ? '⌘' : 'Ctrl';
      if (/^alt$/i.test(k)) return AuroraDocs.isMac ? '⌥' : 'Alt';
      if (/^shift$/i.test(k)) return AuroraDocs.isMac ? '⇧' : 'Shift';
      return k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1);
    }).join(AuroraDocs.isMac ? '' : '+');
  };

  /* ---------- toolbar rendering ---------- */

  /** Keeps the save button's dirty or clean class in step with the editor's dirty flag. */
  P._syncSaveButton = function () {
    var saveBtn = this.toolbar && this.toolbar.querySelector('[data-cmd="save"]');
    if (!saveBtn) return;
    var state = this._saveState || 'idle';
    saveBtn.classList.toggle('aurora-save-dirty', !!this._dirty);
    saveBtn.classList.toggle('aurora-save-clean', !this._dirty);
    saveBtn.classList.toggle('aurora-save-saving', state === 'saving');
    saveBtn.classList.toggle('aurora-save-saved', state === 'saved');
    saveBtn.classList.toggle('aurora-save-error', state === 'error');
    saveBtn.setAttribute('aria-busy', state === 'saving' ? 'true' : 'false');
    var suffix = state === 'saving' ? this.t('saving') : state === 'saved' ? this.t('saved') : state === 'error' ? this.t('saveFailed') : '';
    saveBtn.setAttribute('aria-label', this.t('save') + (suffix ? ' — ' + suffix : ''));
  };

  /** Ribbon mode: a tabbed Office-style bar. It needs a horizontal toolbar, so side placements keep the flat bar. */
  P._ribbonOn = function () {
    return !!this.options.ribbon && this.options.placement === 'top' && !this._ribbonEmpty;
  };

  /** true or a layout object; callers always see an object. */
  P._ribbonConfig = function () {
    var r = this.options.ribbon;
    return r && typeof r === 'object' ? r : {};
  };

  /** The contextual tab for the caret: table, image or link, or null in ordinary text. */
  P._ribbonContext = function () {
    if (!this._ribbonOn() || this._locked || this.mode !== 'wysiwyg') return null;
    var r = this._currentRange();
    if (!r || !this.editable.contains(r.startContainer)) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var found = {};
    if (n && n.nodeName === 'IMG') found.image = true;
    var at = r.startContainer.nodeType === 1 && r.startContainer.childNodes[r.startOffset];
    if (at && at.nodeName === 'IMG') found.image = true;
    while (n && n !== this.editable) {
      if (n.nodeName === 'IMG') found.image = true;
      else if (n.nodeName === 'TABLE') found.table = true;
      n = n.parentNode;
    }
    if (found.image) return 'image';
    if (this._linkAtCaret && this._linkAtCaret()) return 'link';
    if (found.table) return 'table';
    return null;
  };

  /**
   * Rebuilding only when the caret crosses into or out of a table, image or link keeps selection
   * cheap. Entering a context activates its tab and remembers the tab to return to; leaving goes
   * back to that tab, unless the user has already picked another tab while inside the context.
   */
  P._syncRibbonContext = function () {
    if (!this._ribbonOn()) return;
    var next = this._ribbonContext();
    if (next === this._ribbonContextId || this._openPopover) return;
    var prevContext = this._ribbonContextId;
    this._ribbonContextId = next;
    if (next) {
      // Only a real tab is remembered; a context switch keeps the tab from before the first one.
      if (this._ribbonTab !== prevContext) this._ribbonPrevTab = this._ribbonTab;
      this._ribbonTab = next;
    } else {
      if (this._ribbonTab === prevContext) this._ribbonTab = this._ribbonPrevTab || 'home';
      this._ribbonPrevTab = null;
    }
    this._renderToolbar();
  };

  /** On phones, "auto" puts the toolbar below the text; explicit bottom does so at every width. */
  P._applyMobileToolbar = function () {
    if (!this.root || this.options.placement !== 'top') return;
    var mode = this.options.mobileToolbar || 'top';
    var narrow = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    var on = mode === 'bottom' || (mode === 'auto' && narrow);
    this.root.classList.toggle('aurora-mobile-bottom', !!on);
  };

  /**
   * The four command menus. Grouped menus register them as dropdowns and the ribbon uses the same
   * member lists as tabs, so adding a command to Insert cannot add it in one mode and miss it in the other.
   */
  P._menuGroups = function () {
    return [
      { name: 'insertMenu', icon: 'image', accessKey: 'i', members: ['link', 'image', 'video', 'audio', 'map', 'table', 'hr', 'codeBlock', 'footnote', 'comment', 'emoji', 'templates', 'snippets'] },
      { name: 'reviewMenu', icon: 'revisions', accessKey: 'r', members: ['trackChanges', 'revisions', 'commentList', 'spellcheck', 'linkCheck', 'a11yCheck'] },
      { name: 'viewMenu', icon: 'fullscreen', accessKey: 'v', handlesCode: true, members: ['readOnly', 'theme-select', 'blocks'] },
      { name: 'moreMenu', icon: 'help', accessKey: 'm', members: ['print', 'markdown', 'seo', 'google-fonts', 'help', 'about'] }
    ];
  };

  var GROUP_LABELS = {
    history: 'groupHistory', text: 'groupText', font: 'groupFont', inline: 'groupInline',
    colour: 'groupColour', align: 'groupAlign', lists: 'groupLists', insert: 'groupInsert',
    view: 'groupView', file: 'groupFile', about: 'groupAbout', plugin: 'groupPlugins', review: 'groupReview',
    tableRows: 'groupTableRows', tableCells: 'groupTableCells', tableData: 'groupTableData',
    image: 'groupImage', link: 'groupLink'
  };

  /** The caption under a ribbon group. Unknown plugin groups fall back to the group name. */
  P._groupLabel = function (group) {
    var key = GROUP_LABELS[group];
    if (key) return this.t(key);
    var name = String(group || '');
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  /**
   * The tabs and their commands. Default tabs are Home plus the four menu tabs; a `ribbon.tabs`
   * array replaces them. Commands may name a tab/group/order with `ribbonTab`, `ribbonGroup` and
   * `ribbonOrder`, so plugins and applications can place their work without touching this map.
   */
  P._ribbonTabs = function () {
    var self = this;
    var cfg = this._ribbonConfig();
    var custom = !!(cfg.tabs && cfg.tabs.length);
    var menu = this._menuGroups();
    var inMenu = {};
    menu.forEach(function (g) {
      var tab = g.name.replace(/Menu$/, '');
      g.members.forEach(function (m) { inMenu[m] = tab; });
    });
    // Tabs in strip order, with their command names.
    var tabs = [];
    if (custom) {
      cfg.tabs.forEach(function (tab) { tabs.push({ id: String(tab.id), label: tab.label || tab.id, members: (tab.members || []).slice() }); });
    } else {
      tabs.push({ id: 'home', label: 'ribbonHome', members: [] });
      menu.forEach(function (g) { tabs.push({ id: g.name.replace(/Menu$/, ''), label: g.name, members: g.members.slice() }); });
    }
    var byId = {};
    var inTab = {};
    tabs.forEach(function (t) {
      byId[t.id] = t;
      t.members.forEach(function (m) { inTab[m] = t.id; });
    });
    var extra = [];
    this.commands.forEach(function (cmd) {
      if (self.features[cmd.name] === false || cmd.hidden || cmd.contextual || cmd.noRibbon || inTab[cmd.name]) return;
      // A custom layout is exact: only its members and commands that explicitly name one of its tabs appear.
      var target = cmd.ribbonTab && byId[cmd.ribbonTab] ? cmd.ribbonTab
        : custom ? null
        : inMenu[cmd.name] || (byId.home ? 'home' : null);
      if (target) extra.push({ cmd: cmd, tab: target });
    });
    extra.sort(function (a, b) {
      var ao = a.cmd.ribbonOrder, bo = b.cmd.ribbonOrder;
      return ao == null ? (bo == null ? 0 : 1) : bo == null ? -1 : ao - bo;
    });
    extra.forEach(function (item) { byId[item.tab].members.push(item.cmd.name); });
    var out = tabs.map(function (tab) {
      return {
        id: tab.id, label: tab.label,
        commands: tab.members.map(function (m) { return self.commands.get(m); })
          .filter(function (cmd) { return !!cmd && self.features[cmd.name] !== false && !cmd.hidden; })
      };
    }).filter(function (tab) { return tab.commands.length; });
    var hiddenTabs = (this._ribbonCustom && this._ribbonCustom.hiddenTabs) || [];
    if (hiddenTabs.length) out = out.filter(function (tab) { return hiddenTabs.indexOf(tab.id) < 0; });
    var context = this._ribbonContext();
    if (context) {
      var contextual = [];
      this.commands.forEach(function (cmd) {
        if (cmd.contextual === context && self.features[cmd.name] !== false) contextual.push(cmd);
      });
      contextual.sort(function (a, b) { return (a.ribbonOrder || 0) - (b.ribbonOrder || 0); });
      if (contextual.length) out.push({ id: context, label: context + 'Tab', commands: contextual, contextual: true });
    }
    return out;
  };

  /** Renders the tab strip, Quick Access, the overflow controls and every panel. */
  P._renderRibbon = function (tabs) {
    var self = this;
    var cfg = this._ribbonConfig();
    if (this._ribbonMinimized === undefined) this._ribbonMinimized = !!cfg.minimized;
    tabs = tabs || this._ribbonTabs();
    if (!tabs.length) return;
    var active = this._ribbonTab;
    if (!tabs.some(function (t) { return t.id === active; })) active = tabs[0].id;
    this._ribbonTab = active;
    var prefix = 'aurora-rb-' + this.uid + '-';
    var qat = this._buildRibbonQat(cfg);
    if (qat) this.toolbar.appendChild(qat);
    // The pin is not a tab, so the tablist sits inside a strip that can also hold it.
    var tabbar = make('div', { class: 'aurora-ribbon-tabs' });
    var tablist = make('div', { class: 'aurora-ribbon-tablist', role: 'tablist', 'aria-label': this.t('ribbon') });
    var panels = make('div', { class: 'aurora-ribbon-panels' });
    tabs.forEach(function (tab) {
      var selected = tab.id === active;
      var tabId = prefix + 'tab-' + tab.id;
      var panelId = prefix + 'panel-' + tab.id;
      var btn = make('button', {
        type: 'button', role: 'tab', class: 'aurora-ribbon-tab' + (tab.contextual ? ' aurora-ribbon-tab-contextual' : ''), id: tabId, 'data-ribbon-tab': tab.id,
        'aria-controls': panelId, 'aria-selected': String(selected), tabindex: selected ? '0' : '-1',
        text: self.t(tab.label)
      });
      // No mousedown guard here: a tab is navigation, so a click should also move focus to it.
      btn.addEventListener('click', function () { self._selectRibbonTab(tab.id, false); });
      btn.addEventListener('keydown', function (e) {
        var i = tabs.indexOf(tab), next = -1;
        if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        self._selectRibbonTab(tabs[next].id, true);
      });
      tablist.appendChild(btn);

      var panel = make('div', {
        class: 'aurora-ribbon-panel', role: 'tabpanel', id: panelId, 'aria-labelledby': tabId,
        'data-ribbon-panel': tab.id
      });
      panel.hidden = !selected;
      var lastGroup = null, body = null;
      tab.commands.forEach(function (cmd) {
        var group = cmd.ribbonGroup || cmd.group;
        if (group !== lastGroup) {
          lastGroup = group;
          var label = self._groupLabel(group);
          body = make('div', { class: 'aurora-ribbon-group-body' });
          panel.appendChild(make('div', { class: 'aurora-ribbon-group', role: 'group', 'aria-label': label }, [
            body, make('span', { class: 'aurora-ribbon-group-label', text: label })
          ]));
        }
        var control = self._buildControl(cmd);
        if (control) body.appendChild(control);
      });
      // A group that does not fit on the first row moves into this button's flyout as a unit.
      var overflow = make('button', {
        type: 'button', class: 'aurora-btn aurora-ribbon-overflow', hidden: true,
        'aria-expanded': 'false', 'aria-label': self.t('ribbonMoreGroups')
      }, [make('span', { class: 'aurora-ribbon-overflow-label', text: self.t('ribbonOverflow') })]);
      overflow.addEventListener('mousedown', function (e) { e.preventDefault(); });
      overflow.addEventListener('click', function () { self._openRibbonOverflow(overflow); });
      panel.appendChild(overflow);
      panels.appendChild(panel);
    });
    tabbar.appendChild(tablist);
    var min = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-min',
      'aria-label': this.t('ribbonMinimize'), 'aria-expanded': String(!this._ribbonMinimized), 'data-tooltip': this.t('ribbonMinimize')
    }, [make('span', { class: 'aurora-ribbon-min-glyph', text: '▴' })]);
    min.addEventListener('mousedown', function (e) { e.preventDefault(); });
    min.addEventListener('click', function () { self._setRibbonMinimized(!self._ribbonMinimized); });
    tabbar.appendChild(min);
    var customize = make('button', {
      type: 'button', class: 'aurora-btn aurora-ribbon-customize',
      'aria-label': this.t('customizeRibbon'), 'data-tooltip': this.t('customizeRibbon'), 'aria-haspopup': 'dialog'
    }, [make('span', { class: 'aurora-ribbon-customize-glyph', text: '\u2699', 'aria-hidden': 'true' })]);
    customize.addEventListener('mousedown', function (e) { e.preventDefault(); });
    customize.addEventListener('click', function () { self.openRibbonCustomize(); });
    tabbar.appendChild(customize);
    this.toolbar.appendChild(tabbar);
    this.toolbar.appendChild(panels);
    this._setRibbonMinimized(!!this._ribbonMinimized, false);
    this._setupRibbonOverflow();
  };

  /** Small always-visible buttons above the tabs, like Office's Quick Access Toolbar. */
  P._buildRibbonQat = function (cfg) {
    var self = this;
    var custom = this._ribbonCustom && this._ribbonCustom.quickAccess;
    var names = Array.isArray(custom) ? custom.slice() : (cfg.quickAccess === false ? [] : (cfg.quickAccess || ['commandPalette', 'save', 'undo', 'redo']));
    if (!names.length) return null;
    var wrap = make('div', { class: 'aurora-ribbon-qat', role: 'toolbar', 'aria-label': this.t('ribbonQuickAccess') });
    names.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd || self.features[name] === false || (!cmd.run && !cmd.popover)) return;
      var label = self.t(cmd.label || cmd.name);
      var icon = self._iconNode(cmd.icon || cmd.name);
      var btn = make('button', {
        type: 'button', class: 'aurora-btn aurora-qat-btn' + (icon ? ' has-icon' : ''), 'data-cmd': name,
        'aria-label': label, 'data-tooltip': label, title: label
      }, icon ? [icon] : [make('span', { class: 'aurora-icon aurora-icon-pending', 'aria-hidden': 'true' }),
        make('span', { class: 'aurora-qat-text', text: label })]);
      if (!icon) btn.setAttribute('data-icon-name', iconKey(cmd.icon || name));
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () { self._runCommand(cmd, btn); });
      wrap.appendChild(btn);
    });
    return wrap.children.length ? wrap : null;
  };

  /** Minimized ribbons keep the tabs and Quick Access but collapse every panel. */
  P._setRibbonMinimized = function (on, focus) {
    this._ribbonMinimized = !!on;
    if (this.toolbar) this.toolbar.classList.toggle('aurora-ribbon-minimized', this._ribbonMinimized);
    var btn = this.toolbar && this.toolbar.querySelector('.aurora-ribbon-min');
    if (btn) {
      var label = this.t(this._ribbonMinimized ? 'ribbonExpand' : 'ribbonMinimize');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-expanded', String(!this._ribbonMinimized));
      btn.setAttribute('data-tooltip', label);
      var glyph = btn.querySelector('.aurora-ribbon-min-glyph');
      if (glyph) glyph.textContent = this._ribbonMinimized ? '▾' : '▴';
    }
    if (focus && btn) btn.focus();
    this._saveUIState();
  };

  /**
   * Measures the actual rendered rows, not estimated widths: the last group moves to overflow
   * until the panel and its overflow button fit the row budget for this width. This is stable
   * through font loading, zoom and flex reflow, which a one-pass width estimate was not.
   */
  P._layoutRibbonPanel = function (panel, force) {
    if (!panel || panel.hidden || !panel.getBoundingClientRect().width) return;
    // A flyout has moved its groups out of the panel; measuring now would see a bar with nothing
    // to hide and fight the flyout's own layout.
    if (this._ribbonOverflowPanel === panel) return;
    var width = Math.round(panel.getBoundingClientRect().width);
    // The observer also fires for the height changes this method makes. Without this guard every
    // pass unhid and re-hid the same groups, so a phone-width panel oscillated between full and
    // collapsed height. Only a width change, or an explicit force after fonts or icons arrive,
    // needs a new measurement.
    if (!force && panel._auroraLayoutWidth === width) return;
    if (panel._auroraLayoutBusy) return;
    panel._auroraLayoutBusy = true;
    panel._auroraLayoutWidth = width;
    try {
      var groups = Array.prototype.slice.call(panel.querySelectorAll(':scope > .aurora-ribbon-group'));
      var overflow = panel.querySelector(':scope > .aurora-ribbon-overflow');
      if (!groups.length || !overflow) return;
      var id = panel.getAttribute('data-ribbon-panel');
      var store = this._ribbonHiddenGroups || (this._ribbonHiddenGroups = {});
      groups.forEach(function (g) { g.hidden = false; });
      overflow.hidden = true;
      var maxRows = window.matchMedia && window.matchMedia('(max-width: 640px)').matches ? 1 : 2;
      var rowCount = function (includeOverflow) {
        var tops = {};
        groups.forEach(function (g) { if (!g.hidden) tops[Math.round(g.getBoundingClientRect().top)] = true; });
        if (includeOverflow && !overflow.hidden) tops[Math.round(overflow.getBoundingClientRect().top)] = true;
        return Object.keys(tops).length;
      };
      if (rowCount(false) <= maxRows) {
        overflow.hidden = true;
        store[id] = [];
        return;
      }
      overflow.hidden = false;
      var hidden = [];
      for (var guard = 0; guard <= groups.length + 1; guard++) {
        if (rowCount(true) <= maxRows) break;
        var visible = groups.filter(function (g) { return !g.hidden; });
        if (!visible.length) break;
        // Hide the last group on the lowest row. If only the overflow button is on that row,
        // hide the last group on the row above so the button can move up.
        var tops = visible.map(function (g) { return Math.round(g.getBoundingClientRect().top); });
        var lowest = Math.max.apply(null, tops.concat([Math.round(overflow.getBoundingClientRect().top)]));
        var target = null;
        visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === lowest) target = g; });
        if (!target) {
          var below = tops.filter(function (t) { return t < lowest; });
          var next = below.length ? Math.max.apply(null, below) : lowest;
          visible.forEach(function (g) { if (Math.round(g.getBoundingClientRect().top) === next) target = g; });
        }
        if (!target) break;
        target.hidden = true;
        hidden.push(target);
      }
      if (hidden.length) {
        // Keep the stored groups in document order for the flyout.
        hidden = groups.filter(function (g) { return g.hidden; });
        overflow.setAttribute('aria-label', this.t('ribbonMoreGroups') + ' (' + hidden.length + ')');
      } else {
        overflow.hidden = true;
      }
      store[id] = hidden;
      this._markTooltipEdges();
    } finally {
      panel._auroraLayoutBusy = false;
    }
  };

  P._layoutRibbonPanels = function (force) {
    var self = this;
    this.toolbar.querySelectorAll('.aurora-ribbon-panel').forEach(function (panel) { self._layoutRibbonPanel(panel, force); });
  };

  P._setupRibbonOverflow = function () {
    if (typeof ResizeObserver !== 'function') return;
    if (this._ribbonResizeObs) this._ribbonResizeObs.disconnect();
    var self = this;
    this._ribbonResizeObs = new ResizeObserver(function () {
      if (self._ribbonLayoutFrame) cancelAnimationFrame(self._ribbonLayoutFrame);
      self._ribbonLayoutFrame = requestAnimationFrame(function () {
        self._ribbonLayoutFrame = null;
        self._layoutRibbonPanels();
      });
    });
    this._ribbonResizeObs.observe(this.toolbar);
    this._ribbonResizeObs.observe(this.toolbar.querySelector('.aurora-ribbon-panels'));
    // Fonts change label widths without changing the panel width, which the width guard would
    // otherwise skip. Measure once more when they are ready.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { self._layoutRibbonPanels(true); });
    }
  };

  /** Opens the hidden groups in a flyout; they move back to the panel when it closes. */
  P._openRibbonOverflow = function (btn) {
    // A second click while this button's flyout is open closes it rather than opening an empty one.
    if (this._openPopover && this._openPopover.owner === btn) { this._closePopover(); return; }
    var panel = btn.parentNode;
    var id = panel.getAttribute('data-ribbon-panel');
    var groups = (this._ribbonHiddenGroups && this._ribbonHiddenGroups[id]) || [];
    if (!groups.length) return;
    var wrap = make('div', { class: 'aurora-ribbon-overflow-panel' });
    groups.forEach(function (group) { group.hidden = false; wrap.appendChild(group); });
    var self = this;
    this._ribbonOverflowPanel = panel;
    var owner = { label: 'ribbonMoreGroups', panelRole: 'group', onClose: function () {
      groups.forEach(function (group) { group.hidden = true; panel.insertBefore(group, btn); });
      self._ribbonHiddenGroups[id] = groups;
      self._ribbonOverflowPanel = null;
      // The panel is whole again; re-measure once so the flyout and the groups agree with the width.
      self._layoutRibbonPanel(panel, true);
    } };
    this._openPopover_(btn, wrap, owner);
  };

  P._loadPersistedUI = function () {
    var cfg = this._ribbonConfig();
    this._ribbonMinimized = !!cfg.minimized;
    this._ribbonContextId = this._ribbonContext ? this._ribbonContext() : null;
    this._ribbonCustom = null;
    if (this.options.persistUI) {
      try {
        var raw = window.localStorage.getItem(this._prefsKey());
        var stored = raw ? JSON.parse(raw) : null;
        if (stored && stored.tab) this._ribbonTab = stored.tab;
        if (stored && stored.minimized !== undefined) this._ribbonMinimized = !!stored.minimized;
        if (stored && stored.pinned !== undefined) this._tbPinned = !!stored.pinned;
        if (stored && stored.theme) this.setTheme(stored.theme);
        if (stored && (Array.isArray(stored.quickAccess) || Array.isArray(stored.hiddenTabs))) {
          this._ribbonCustom = {
            quickAccess: Array.isArray(stored.quickAccess) ? stored.quickAccess.slice() : null,
            hiddenTabs: (stored.hiddenTabs || []).slice()
          };
        }
        if (stored && (Array.isArray(stored.toolbarOrder) || Array.isArray(stored.toolbarHidden))) {
          this._toolbarCustom = { order: stored.toolbarOrder || [], hidden: stored.toolbarHidden || [] };
        }
      } catch (e) { /* storage can be disabled; the editor still works */ }
    }
    if (cfg.autoMinimize && this._ribbonOn() && window.matchMedia && window.matchMedia('(max-width: 640px)').matches && !(this._ribbonCustom && this._ribbonCustom.expanded)) this._ribbonMinimized = true;
  };

  P._prefsKey = function () {
    return 'aurora-docs:ui:' + (this.options.id || this.container.id || 'editor');
  };

  P.getUIState = function () {
    var custom = this._ribbonCustom || {};
    // A contextual tab only exists while its context does, so it is never the tab to restore.
    var tab = this._ribbonContextId && this._ribbonTab === this._ribbonContextId ? this._ribbonPrevTab : this._ribbonTab;
    var toolbarCustom = this._toolbarCustom || {};
    return { tab: tab || null, minimized: !!this._ribbonMinimized, pinned: !!this._tbPinned, theme: this.options.theme || 'light', quickAccess: Array.isArray(custom.quickAccess) ? custom.quickAccess.slice() : null, hiddenTabs: custom.hiddenTabs || [], toolbarOrder: toolbarCustom.order || [], toolbarHidden: toolbarCustom.hidden || [] };
  };

  P.setUIState = function (state) {
    if (!state) return this;
    if (state.tab) this._ribbonTab = state.tab;
    if (Array.isArray(state.quickAccess)) this._ribbonCustom = { quickAccess: state.quickAccess.slice(), hiddenTabs: (state.hiddenTabs || []).slice() };
    else if (Array.isArray(state.hiddenTabs)) this._ribbonCustom = { quickAccess: (this._ribbonCustom && this._ribbonCustom.quickAccess) || null, hiddenTabs: state.hiddenTabs.slice() };
    if (state.theme) this.setTheme(state.theme);
    if (Array.isArray(state.toolbarOrder) || Array.isArray(state.toolbarHidden)) {
      this._toolbarCustom = { order: state.toolbarOrder || [], hidden: state.toolbarHidden || [] };
      this._renderToolbar();
    }
    if (state.minimized !== undefined) this._setRibbonMinimized(!!state.minimized);
    if (state.pinned !== undefined && this.toolbar) {
      this._tbPinned = !!state.pinned;
      this.toolbar.classList.toggle('aurora-tb-pinned', this._tbPinned);
      this.toolbar.classList.toggle('aurora-tb-show', this._tbPinned);
      var pin = this.toolbar.querySelector('.aurora-tb-pin');
      if (pin) pin.setAttribute('aria-pressed', String(this._tbPinned));
    }
    if (this._ribbonOn()) this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._saveUIState = function () {
    if (!this.options.persistUI) return;
    try { window.localStorage.setItem(this._prefsKey(), JSON.stringify(this.getUIState())); } catch (e) { /* ignore */ }
  };

  /** Switches tabs. Called by a click or an arrow key; focus follows only for keyboard use. */
  P._selectRibbonTab = function (id, focus) {
    this._ribbonTab = id;
    if (this._ribbonMinimized) this._setRibbonMinimized(false);
    this._saveUIState();
    var tabs = this.toolbar.querySelectorAll('.aurora-ribbon-tab');
    var panels = this.toolbar.querySelectorAll('.aurora-ribbon-panel');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-ribbon-tab') === id;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].tabIndex = on ? 0 : -1;
      if (on && focus) tabs[i].focus();
    }
    for (var j = 0; j < panels.length; j++) panels[j].hidden = panels[j].getAttribute('data-ribbon-panel') !== id;
    this._layoutRibbonPanel(this.toolbar.querySelector('[data-ribbon-panel="' + id + '"]'), true);
  };

  /** Office-style Alt key tips: badges over tabs and the active panel; type the letter to run. */
  P._setupKeyTips = function () {
    if (!this._ribbonOn()) return;
    var self = this;
    this._keyTipHandler = function (e) {
      var inside = self.root && (self.root.contains(document.activeElement) || self.toolbar.contains(document.activeElement));
      if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && !e.shiftKey && inside) {
        e.preventDefault();
        self._toggleKeyTips();
        return;
      }
      if (!self._keyTipsOn) return;
      if (e.key === 'Escape') { e.preventDefault(); self._hideKeyTips(); return; }
      if (e.key && e.key.length === 1 && self._keyTipMap[e.key.toUpperCase()]) {
        e.preventDefault();
        var run = self._keyTipMap[e.key.toUpperCase()];
        self._hideKeyTips();
        run();
      }
    };
    document.addEventListener('keydown', this._keyTipHandler, true);
    this.on('destroy', function () { document.removeEventListener('keydown', self._keyTipHandler, true); });
  };

  P._uniqueKey = function (text, used) {
    var letters = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    for (var i = 0; i < letters.length; i++) if (!used[letters.charAt(i)]) return letters.charAt(i);
    for (var n = 1; n < 36; n++) { var c = n < 10 ? String(n) : String.fromCharCode(55 + n); if (!used[c]) return c; }
    return '';
  };

  P._toggleKeyTips = function () { if (this._keyTipsOn) this._hideKeyTips(); else this._showKeyTips(); };

  P._showKeyTips = function () {
    this._hideKeyTips();
    var self = this;
    var used = {}, map = {};
    var tip = function (el, text, run) {
      var key = self._uniqueKey(text, used);
      if (!key) return;
      used[key] = true;
      el.appendChild(make('span', { class: 'aurora-keytip', 'aria-hidden': 'true', text: key }));
      map[key] = run;
    };
    this.toolbar.querySelectorAll('.aurora-ribbon-tab').forEach(function (tab) {
      if (!tab.hidden) tip(tab, tab.textContent, function () { self._selectRibbonTab(tab.getAttribute('data-ribbon-tab'), true); self._showKeyTips(); });
    });
    this.toolbar.querySelectorAll('.aurora-ribbon-panel:not([hidden]) [data-cmd]').forEach(function (btn) {
      var cmd = btn.hidden || btn.disabled ? null : self.commands.get(btn.getAttribute('data-cmd'));
      if (cmd) tip(btn, self.t(btn.getAttribute('aria-label') || cmd.label || cmd.name), function () { self._runCommand(cmd, btn); });
    });
    this._keyTipMap = map;
    this._keyTipsOn = true;
    this.toolbar.classList.add('aurora-keytips-on');
  };

  P._hideKeyTips = function () {
    this._keyTipsOn = false;
    this._keyTipMap = {};
    if (!this.toolbar) return;
    this.toolbar.classList.remove('aurora-keytips-on');
    this.toolbar.querySelectorAll('.aurora-keytip').forEach(function (b) { b.remove(); });
  };

  /** End-user ribbon customization: Quick Access membership/order and visible tabs. */
  P.openRibbonCustomize = function () {
    this._setupRibbonCustomize();   // registers the dialog once; later calls are a no-op
    this.openModal('ribbon-customize', { title: 'customizeRibbon' });
  };

  P._setupRibbonCustomize = function () {
    if (!this._ribbonOn() || this._ribbonCustomizeModal) return;
    this._ribbonCustomizeModal = true;
    var self = this;
    this.registerModal('ribbon-customize', function (api) {
      var cfg = self._ribbonConfig();
      var allTabs;
      var savedCustom = self._ribbonCustom;
      self._ribbonCustom = null;
      allTabs = self._ribbonTabs().filter(function (t) { return !t.contextual; });
      self._ribbonCustom = savedCustom;
      var allCommands = [];
      self.commands.forEach(function (cmd) {
        if (self.features[cmd.name] === false || cmd.contextual || (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function')) return;
        allCommands.push(cmd);
      });
      var defaults = Array.isArray(cfg.quickAccess) ? cfg.quickAccess.slice() : ['commandPalette', 'save', 'undo', 'redo'];
      var state = {
        qat: ((self._ribbonCustom && self._ribbonCustom.quickAccess) || defaults).slice(),
        hidden: ((self._ribbonCustom && self._ribbonCustom.hiddenTabs) || []).slice()
      };
      var qatList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('quickAccess') });
      var tabsList = make('div', { class: 'aurora-custom-list', role: 'group', 'aria-label': self.t('customizeTabs') });
      function draw() {
        qatList.textContent = '';
        state.qat.forEach(function (name, i) {
          var cmd = self.commands.get(name);
          if (!cmd) return;
          var row = make('div', { class: 'aurora-custom-row' }, [
            make('span', { class: 'aurora-custom-name', text: self.t(cmd.label || cmd.name) }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: i === 0 }),
            make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: i === state.qat.length - 1 }),
            make('button', { type: 'button', class: 'aurora-custom-remove', 'aria-label': self.t('remove'), text: '×' })
          ]);
          row.querySelectorAll('button')[0].addEventListener('click', function () { state.qat.splice(i - 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[1].addEventListener('click', function () { state.qat.splice(i + 1, 0, state.qat.splice(i, 1)[0]); draw(); });
          row.querySelectorAll('button')[2].addEventListener('click', function () { state.qat.splice(i, 1); draw(); });
          qatList.appendChild(row);
        });
        tabsList.textContent = '';
        allTabs.forEach(function (tab) {
          var cb = make('input', { type: 'checkbox' });
          cb.checked = state.hidden.indexOf(tab.id) < 0;
          cb.addEventListener('change', function () {
            var at = state.hidden.indexOf(tab.id);
            if (!cb.checked && at < 0) state.hidden.push(tab.id);
            if (cb.checked && at >= 0) state.hidden.splice(at, 1);
          });
          tabsList.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(tab.label) })]));
        });
      }
      var add = make('select', { class: 'aurora-custom-add', 'aria-label': self.t('addQuickAccess') });
      var fillAdd = function () {
        AuroraDocs.setHTML(add, '');
        add.appendChild(make('option', { value: '', text: self.t('addQuickAccess') }));
        allCommands.forEach(function (cmd) {
          if (state.qat.indexOf(cmd.name) < 0) add.appendChild(make('option', { value: cmd.name, text: self.t(cmd.label || cmd.name) }));
        });
      };
      fillAdd();
      add.addEventListener('change', function () { if (add.value) { state.qat.push(add.value); draw(); } });
      draw();
      api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeRibbonHint') }));
      api.body.appendChild(make('h4', { text: self.t('quickAccess') }));
      api.body.appendChild(qatList);
      api.body.appendChild(add);
      api.body.appendChild(make('h4', { text: self.t('customizeTabs') }));
      api.body.appendChild(tabsList);
      var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
      var reset = make('button', { type: 'button', text: self.t('reset') });
      apply.addEventListener('click', function () {
        self._ribbonCustom = { quickAccess: state.qat.slice(), hiddenTabs: state.hidden.slice() };
        self._renderToolbar(); self._saveUIState(); api.close();
      });
      reset.addEventListener('click', function () {
        self._ribbonCustom = null;
        state.qat = defaults.slice(); state.hidden = [];
        fillAdd();
        draw();
      });
      api.foot.appendChild(reset); api.foot.appendChild(apply);
    });
  };

  /** The toolbar option as groups of command names, or null for the default bar order. */
  P._toolbarGroups = function () {
    var def = this.options.toolbar;
    if (!Array.isArray(def)) return null;
    var groups = [];
    var flat = null;
    def.forEach(function (entry) {
      if (Array.isArray(entry)) {
        flat = null;
        if (entry.length) groups.push(entry.slice());
      } else if (typeof entry === 'string' && entry) {
        // Top-level names sit together in one group; a nested array starts a new group.
        if (!flat) { flat = []; groups.push(flat); }
        flat.push(entry);
      }
    });
    return groups;
  };

  // The flat bar's built-in order. Commands are registered in shortcut/ribbon order, which is not
  // the order a reader scans a toolbar in, so the default bar names its groups explicitly. A command
  // added by a plugin (not listed here) is appended after these groups. `defaultToolbar: false`
  // keeps a core command out of the flat bar while leaving it in the ribbon, menus and shortcuts.
  var DEFAULT_TOOLBAR = [
    ['save'],
    ['undo', 'redo'],
    ['bold', 'italic', 'underline', 'strike', 'sub', 'hr', 'pageBreak', 'sup', 'blockType',
      'codeBlock', 'quote', 'font', 'fontSize', 'foreColor', 'backColor', 'clear'],
    ['ul', 'ol', 'indent', 'outdent', 'justify'],
    ['table', 'image', 'link', 'video', 'audio'],
    ['code', 'fullscreen', 'print', 'readOnly'],
    ['commandPalette', 'help', 'about']
  ];

  var FLAT_GROUP_LABELS = {
    save: 'groupFile', undo: 'groupHistory', bold: 'groupInline', ul: 'groupLists',
    table: 'groupInsert', code: 'groupView', commandPalette: 'groupAbout', plugin: 'groupPlugins'
  };

  /** The group caption for a flat group; the first command names an unknown group. */
  P._flatGroupLabel = function (id) {
    var key = FLAT_GROUP_LABELS[id];
    if (key) return this.t(key);
    var cmd = this.commands.get(id);
    return this._groupLabel(cmd && cmd.group || id);
  };

  /** The built-in groups after the user's saved order and hidden commands, with plugin placement applied. */
  P._flatLayout = function (ignoreCustom) {
    var self = this;
    var groups = DEFAULT_TOOLBAR.map(function (names) { return { id: names[0], names: names.slice() }; });
    var custom = ignoreCustom ? null : this._toolbarCustom;
    if (custom && Array.isArray(custom.order) && custom.order.length) {
      var byId = {};
      groups.forEach(function (g) { byId[g.id] = g; });
      var ordered = [];
      custom.order.forEach(function (id) { if (byId[id]) { ordered.push(byId[id]); delete byId[id]; } });
      groups.forEach(function (g) { if (byId[g.id]) ordered.push(g); });
      groups = ordered;
    }
    var hidden = custom && Array.isArray(custom.hidden) ? custom.hidden : [];
    var builtIn = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { builtIn[n] = true; }); });
    groups = groups.map(function (g) {
      return { id: g.id, names: g.names.filter(function (n) {
        var c = self.commands.get(n);
        return hidden.indexOf(n) < 0 && (!c || c.defaultToolbar !== false);
      }) };
    });
    var listed = {};
    groups.forEach(function (g) { g.names.forEach(function (n) { listed[n] = true; }); });
    // With icons the grouped menus are not drawn as a text menubar, so the bar has to carry them
    // itself; a text toolbar renders them in its own row and they are left out here.
    if (this.options.toolbarStyle !== 'text') {
      var menus = [];
      this.commands.forEach(function (cmd) {
        if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false || !self._menuHasItems(cmd)) return;
        menus.push(cmd.name);
        listed[cmd.name] = true;
      });
      if (menus.length) groups.unshift({ id: 'menus', names: menus });
    }
    var extras = [];
    var find = function (name) {
      for (var i = 0; i < groups.length; i++) if (groups[i].names.indexOf(name) >= 0) return groups[i];
      return null;
    };
    this.commands.forEach(function (cmd) {
      if (listed[cmd.name] || builtIn[cmd.name] || hidden.indexOf(cmd.name) >= 0 || cmd.group === 'menus'
        || cmd.defaultToolbar === false || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
      var target = null, at = -1;
      if (cmd.toolbarAfter) { target = find(cmd.toolbarAfter); if (target) at = target.names.indexOf(cmd.toolbarAfter) + 1; }
      else if (cmd.toolbarBefore) { target = find(cmd.toolbarBefore); if (target) at = target.names.indexOf(cmd.toolbarBefore); }
      else if (cmd.toolbarGroup) {
        target = groups.filter(function (g) {
          return g.names.some(function (n) { var c = self.commands.get(n); return c && (c.group === cmd.toolbarGroup || n === cmd.toolbarGroup); });
        })[0] || null;
        if (target) {
          at = target.names.length;
          var order = cmd.toolbarOrder === undefined ? 50 : cmd.toolbarOrder;
          target.names.forEach(function (n, i) {
            var c = self.commands.get(n);
            if (c && (c.toolbarOrder === undefined ? 50 : c.toolbarOrder) > order && at === target.names.length) at = i;
          });
        }
      }
      if (!target) { extras.push(cmd.name); listed[cmd.name] = true; return; }
      if (target.names.indexOf(cmd.name) < 0) target.names.splice(at < 0 ? target.names.length : at, 0, cmd.name);
      listed[cmd.name] = true;
    });
    if (extras.length) groups.push({ id: 'plugin', names: extras });
    return groups.filter(function (g) { return g.names.length; });
  };

  /** Visible controls in visual order, used by the roving tab stop and the overflow measurer. */
  P._visibleToolbarButtons = function () {
    if (!this.toolbar) return [];
    return Array.prototype.filter.call(this.toolbar.querySelectorAll('[data-cmd], .aurora-toolbar-more'), function (b) {
      return !b.hidden && !b.closest('[hidden]') && !b.disabled && b.getClientRects().length > 0;
    });
  };

  P._initRoving = function () {
    if (!this._flatGroups || this._ribbonOn()) return;
    var list = this._visibleToolbarButtons().filter(function (b) { return !b.classList.contains('aurora-menubtn'); });
    list.forEach(function (b, i) { b.tabIndex = i === 0 ? 0 : -1; });
  };

  P._initToolbarKeys = function () {
    if (this._toolbarKeysBound) return;
    this._toolbarKeysBound = true;
    var self = this;
    this.toolbar.addEventListener('focusin', function (e) {
      var b = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!b) return;
      self._visibleToolbarButtons().forEach(function (x) { x.tabIndex = x === b ? 0 : -1; });
    });
    this.toolbar.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target.closest && e.target.closest('.aurora-menubtn')) return;   // the menu bar has its own keys
      var btn = e.target.closest && e.target.closest('[data-cmd], .aurora-toolbar-more');
      if (!btn) return;
      var keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
      if (keys.indexOf(e.key) < 0) return;
      var list = self._visibleToolbarButtons();
      var i = list.indexOf(btn);
      if (i < 0) return;
      var next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1
        : (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? (i + 1) % list.length
          : (i - 1 + list.length) % list.length;
      e.preventDefault();
      list.forEach(function (b, j) { b.tabIndex = j === next ? 0 : -1; });
      list[next].focus();
    });
  };

  /** Folds trailing commands into a More menu when the flat bar would take too many rows. */
  P._layoutFlatToolbar = function () {
    if (this._ribbonOn() || !this._flatGroups || !this._flatMore || this._toolbarGroups() || this.options.toolbarOverflow === 'wrap') return;
    // A capped side toolbar scrolls vertically; folding it by horizontal row count hid almost
    // every command behind More instead of letting the column scroll.
    if (this.options.placement === 'left' || this.options.placement === 'right') return;
    var width = this.toolbar.clientWidth;
    var maxRows = width && width <= 520 ? 1 : width && width <= 900 ? 2 : 0;
    this._flatGroups.forEach(function (g) {
      g.el.hidden = false;
      g.nodes.forEach(function (n) { n.hidden = false; });
      if (g.sep) g.sep.hidden = false;
    });
    // The More button takes a place on the row it joins, so the fold counts it from the start;
    // adding it after the loop was what made a one-row phone bar wrap to two. A text menu bar is a
    // band of its own (`width: 100%`) that cannot share that row, so with one the bar keeps the
    // older order: fold the commands first, then show More.
    var menubar = this.toolbar.querySelector('.aurora-menubar');
    this._flatMore.hidden = !!menubar;
    this._flatHidden = [];
    if (!maxRows) { this._flatMore.hidden = true; this._initRoving(); return; }
    var self = this;
    var rows = function () {
      var tops = {};
      self._visibleToolbarButtons().forEach(function (b) { tops[Math.round(b.getBoundingClientRect().top)] = true; });
      return Object.keys(tops).length;
    };
    while (rows() > maxRows) {
      var list = this._visibleToolbarButtons().filter(function (b) { return b !== self._flatMore; });
      if (!list.length) break;
      var last = list[list.length - 1];
      last.hidden = true;
      this._flatHidden.unshift(last.getAttribute('data-cmd'));
      var seen = false;
      this._flatGroups.forEach(function (g) {
        var any = g.nodes.some(function (n) { return !n.hidden; });
        g.el.hidden = !any;
        if (g.sep) g.sep.hidden = !any || !seen;
        if (any) seen = true;
      });
    }
    if (!this._flatHidden.length) { this._flatMore.hidden = true; this._initRoving(); return; }
    this._flatMore.hidden = false;
    this._flatMore.setAttribute('aria-label', this.t('toolbarMore') + ' (' + this._flatHidden.length + ')');
    this.toolbar.appendChild(this._flatMore);
    this._initRoving();
  };

  P._openToolbarMore = function () {
    var self = this;
    // Mirror the hidden bar buttons so a folded command keeps its icon, disabled state and active look.
    var hidden = {};
    Array.prototype.forEach.call(this.toolbar.querySelectorAll('[data-cmd]'), function (node) {
      hidden[node.getAttribute('data-cmd')] = node;
    });
    var box = make('div', { class: 'aurora-more-menu', role: 'menu', 'aria-label': this.t('toolbarMore') });
    this._flatHidden.forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var sc = self._shortcutFor(cmd);
      var ref = hidden[name];
      var iconName = cmd.icon || cmd.name;
      var iconWrap = make('span', { class: 'aurora-more-icon', 'aria-hidden': 'true' });
      var icon = self._iconNode(iconName);
      if (icon) iconWrap.appendChild(icon);
      else iconWrap.setAttribute('data-icon-name', iconKey(iconName));
      var b = make('button', { type: 'button', class: 'aurora-more-item', role: 'menuitem', 'data-cmd': cmd.name }, [
        iconWrap,
        make('span', { class: 'aurora-more-label', text: self.t(cmd.label || cmd.name) })
      ]);
      if (ref && ref.disabled) b.disabled = true;
      if (ref && ref.getAttribute('aria-pressed') === 'true') {
        b.classList.add('is-active');
        b.setAttribute('aria-current', 'true');
      }
      if (sc) b.appendChild(make('kbd', { text: self._shortcutLabel(sc) }));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () {
        self._closePopover();
        // The item left with the menu; put focus on the More button before the command runs so a
        // command that does not move focus itself keeps a keyboard stop. Dialogs and panels that
        // move focus take over from here.
        if (self._flatMore && self._flatMore.focus) self._flatMore.focus({ preventScroll: true });
        self._runCommand(cmd, self._flatMore);
      });
      box.appendChild(b);
    });
    this._openPopover_(this._flatMore, box, { name: 'toolbarMore', panelRole: 'menu' });
    this._hydrateIcons([box]);
  };

  P.openToolbarCustomize = function () {
    if (!this._modalBuildersInit && !this._modalBuilders) { this.notify('Customize toolbar is unavailable', 'error'); return null; }
    if (this._modalBuildersInit) this._modalBuildersInit();
    var self = this;
    if (!this._modalBuilders.toolbarCustomize) {
      this.registerModal('toolbarCustomize', function (api) {
        var base = self._flatLayout(true).map(function (g) {
          return { id: g.id, names: g.names.filter(function (n) { var c = self.commands.get(n); return !!c && !c.hidden && c.defaultToolbar !== false && self.features[n] !== false; }) };
        }).filter(function (g) { return g.names.length; });
        var saved = self._toolbarCustom || {};
        var order = Array.isArray(saved.order) && saved.order.length ? saved.order.slice() : base.map(function (g) { return g.id; });
        base.forEach(function (g) { if (order.indexOf(g.id) < 0) order.push(g.id); });
        var hidden = Array.isArray(saved.hidden) ? saved.hidden.slice() : [];
        var list = make('div', { class: 'aurora-custom-groups' });
        api.body.appendChild(make('p', { class: 'aurora-custom-hint', text: self.t('customizeToolbarHint') }));
        api.body.appendChild(list);
        var draw = function () {
          list.textContent = '';
          order.forEach(function (id, gi) {
            var group = base.filter(function (g) { return g.id === id; })[0];
            if (!group) return;
            var head = make('div', { class: 'aurora-custom-head' }, [
              make('strong', { text: self._flatGroupLabel(id) }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveUp'), text: '↑', disabled: gi === 0 }),
              make('button', { type: 'button', class: 'aurora-custom-move', 'aria-label': self.t('moveDown'), text: '↓', disabled: gi === order.length - 1 })
            ]);
            head.querySelectorAll('button')[0].addEventListener('click', function () { order.splice(gi - 1, 0, order.splice(gi, 1)[0]); draw(); });
            head.querySelectorAll('button')[1].addEventListener('click', function () { order.splice(gi + 1, 0, order.splice(gi, 1)[0]); draw(); });
            var section = make('section', { class: 'aurora-custom-group' }, [head]);
            group.names.forEach(function (name) {
              var cmd = self.commands.get(name);
              if (!cmd) return;
              var cb = make('input', { type: 'checkbox' });
              cb.checked = hidden.indexOf(name) < 0;
              cb.addEventListener('change', function () {
                var at = hidden.indexOf(name);
                if (cb.checked && at >= 0) hidden.splice(at, 1);
                if (!cb.checked && at < 0) hidden.push(name);
              });
              section.appendChild(make('label', { class: 'aurora-custom-check' }, [cb, make('span', { text: self.t(cmd.label || cmd.name) })]));
            });
            list.appendChild(section);
          });
        };
        draw();
        var apply = make('button', { type: 'button', class: 'aurora-primary', text: self.t('apply') });
        apply.addEventListener('click', function () {
          self._toolbarCustom = { order: order.slice(), hidden: hidden.slice() };
          self._renderToolbar(); self._saveUIState(); api.close();
        });
        var reset = make('button', { type: 'button', text: self.t('reset') });
        reset.addEventListener('click', function () {
          self._toolbarCustom = null; self._renderToolbar(); self._saveUIState(); api.close();
        });
        api.foot.appendChild(reset); api.foot.appendChild(apply);
      });
    }
    return this.openModal('toolbarCustomize');
  };

  P._resetToolbar = function () {
    this._toolbarCustom = null;
    this._renderToolbar();
    this._saveUIState();
    return this;
  };

  P._setupToolbarContext = function () {
    if (this._toolbarContextBound) return;
    this._toolbarContextBound = true;
    var self = this;
    this.toolbar.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest('[data-cmd]')) return;
      e.preventDefault();
      self.openContextMenu(e.clientX, e.clientY, [
        { label: self.t('customizeToolbar'), run: function () { self.openToolbarCustomize(); } },
        { label: self.t('resetToolbar'), run: function () { self._resetToolbar(); } }
      ]);
    });
  };

  /** The source/read-only chip and the code button's mode label. */
  P._updateToolbarMode = function () {
    if (!this.toolbar) return;
    var code = this.mode === 'code', ro = !!this._readOnly;
    this.toolbar.classList.toggle('aurora-mode-code', code);
    this.root.classList.toggle('aurora-readonly', ro);
    var chip = this.toolbar.querySelector('.aurora-mode-chip');
    if (!chip) {
      chip = make('span', { class: 'aurora-mode-chip', 'aria-live': 'polite' });
      this.toolbar.insertBefore(chip, this.toolbar.firstChild);
    }
    chip.hidden = !(code || ro);
    chip.textContent = code ? this.t('code') : ro ? this.t('readOnly') : '';
    var btn = this.toolbar.querySelector('[data-cmd="code"]');
    if (btn) {
      var label = code ? this.t('visualView') : this.t('code');
      btn.setAttribute('aria-label', label);
      btn.setAttribute('data-tooltip', label);
    }
    this._updateButtonStates();
  };

  P._setSaveState = function (state) {
    this._saveState = state;
    this._syncSaveButton();
    clearTimeout(this._saveStateTimer);
    if (state === 'saved' || state === 'error') {
      var self = this;
      this._saveStateTimer = setTimeout(function () {
        if (self._saveState === state) { self._saveState = 'idle'; self._syncSaveButton(); }
      }, 2500);
    }
  };

  P._flashCommandError = function (btn) {
    if (!btn) return;
    btn.classList.add('aurora-cmd-error');
    setTimeout(function () { btn.classList.remove('aurora-cmd-error'); }, 1200);
  };

  /* ---------- toast notifications (options.toasts) ---------- */
  // The cards, the corner stacks and the cap live in the standalone project
  // project AuroraToasts. Each editor gets one manager, with its corner settings, theme, text
  // direction and close label; the core build carries the project too, so a page needs no extra
  // file beside it.

  // Editors keep errors until they are closed by default, while the standalone manager uses
  // 4000 ms for an omitted kind; fill in error: 0 for a map or for the default.
  function toastTimeOut(value) {
    if (typeof value === 'number') return value;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (value.error !== undefined) return value;
      var copy = {};
      Object.keys(value).forEach(function (k) { copy[k] = value[k]; });
      copy.error = 0;
      return copy;
    }
    return { error: 0 };
  }

  function toastOptions(editor) {
    var cfg = editor.options.toasts;
    var value = cfg && typeof cfg === 'object' ? cfg : {};
    var labels = {
      close: editor.t('close'),
      retry: editor.t('toastRetry'), undo: editor.t('toastUndo'),
      loading: editor.t('toastLoading'), success: editor.t('toastSuccess'),
      error: editor.t('toastError'), count: editor.t('toastCount')
    };
    if (value.labels && typeof value.labels === 'object') {
      Object.keys(value.labels).forEach(function (k) { labels[k] = value.labels[k]; });
    }
    if (value.closeLabel != null && value.closeLabel !== '') labels.close = String(value.closeLabel);
    return {
      position: value.position, max: value.max, timeOut: toastTimeOut(value.timeOut),
      compact: value.compact, newestAtEdge: value.newestAtEdge,
      history: value.history,
      container: value.container,
      labels: labels,
      cardVars: editor._toastVars || {},
      onShow: value.onShow || null,
      onClose: value.onClose || null,
      theme: editor.themeName(),
      direction: editor.root && getComputedStyle(editor.root).direction === 'rtl' ? 'rtl' : '',
      focusTarget: function () {
        if (editor._destroyed) return null;
        return editor.mode === 'code' ? editor.sourceArea : editor.editable;
      }
    };
  }

  function releaseToastManager(editor) {
    var manager = editor._toastManager;
    if (!manager) return;
    editor._toastManager = null;
    editor._toastHub = '';
    if (typeof manager.release === 'function') manager.release();
    else manager.destroy();
  }

  function toastManager(editor) {
    if (editor._destroyed) return null;
    if (typeof AuroraToasts === 'undefined' || !AuroraToasts) return null;
    var cfg = editor.options.toasts;
    var value = cfg && typeof cfg === 'object' ? cfg : {};
    var hub = value.hub == null ? '' : String(value.hub);
    if (editor._toastManager && editor._toastHub !== hub) releaseToastManager(editor);
    if (!editor._toastManager) {
      var options = toastOptions(editor);
      var manager;
      if (hub) {
        options.hub = hub;
        manager = AuroraToasts.hub(options);
      } else {
        manager = AuroraToasts.create({});
        manager.configure(options);
      }
      editor._toastManager = manager;
      editor._toastHub = hub;
      if (!editor._toastLifecycle) {
        editor._toastLifecycle = true;
        var dirObserver = null;
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
          dirObserver = new MutationObserver(function (records) {
            if (editor._destroyed) return;
            // Card dir attributes are set by a repaint; only a page or editor dir change matters.
            for (var i = 0; i < records.length; i++) {
              var t = records[i].target;
              if (t && t.nodeType === 1 && !(t.classList && t.classList.contains('aurora-toast'))) {
                toastManager(editor);
                return;
              }
            }
          });
          dirObserver.observe(document.documentElement, {
            attributes: true, attributeFilter: ['dir'], subtree: true
          });
        }
        editor._toastDirObserver = dirObserver;
        editor.on('destroy', function () {
          if (editor._toastDirObserver) { editor._toastDirObserver.disconnect(); editor._toastDirObserver = null; }
          releaseToastManager(editor);
        });
      }
    }
    var current = editor._toastManager;
    // A shared hub keeps the options from its first caller; later editors add cards to it.
    if (!hub) current.configure(toastOptions(editor));
    if ((editor._toastPaused || (editor._modals && editor._modals.length)) && !current.held) current.hold();
    return current;
  }

  /**
   * Adds one corner toast through the standalone project. The look follows Toastr: a coloured
   * card, an icon, the message and a close button, stacked in the corner and gone after its
   * timeout. `0` keeps it until it is closed. No message is ever inserted as HTML.
   */
  P._showToast = function (message, type, timeout, tag, action, cardOptions) {
    if (this._destroyed) return null;
    var manager = toastManager(this);
    if (!manager) return null;
    return manager.show(message, type, timeout, tag, action, cardOptions);
  };

  var _origNotify = P.notify;
  /**
   * With `toasts` on, a message is a corner toast instead of text in the status bar. Without it the
   * status bar keeps the message, exactly as before, so nothing changes for a page that has not
   * asked for toasts. A destroyed editor drops the message either way: there is nothing to show it
   * on, and the status bar nodes are gone with the root.
   */
  P.notify = function (message, type, timeout, tag, action, cardOptions) {
    if (this._destroyed) return;
    if (this.options.toasts) return this._showToast(message, type, timeout, tag, action, cardOptions);
    return _origNotify.call(this, message, type, timeout);
  };

  /** Shows recent cards that left this editor, newest last. */
  P.toastHistory = function () {
    return this._toastManager ? this._toastManager.history() : [];
  };

  /** Clears the history list and returns how many records went. */
  P.clearToastHistory = function () {
    return this._toastManager ? this._toastManager.clearHistory() : 0;
  };

  /** Shows a card from the history list again and returns it. */
  P.replayToast = function (index) {
    return this._toastManager ? this._toastManager.replay(index) : null;
  };

  /** Runs a promise or function with a loading card, then a success or error card. */
  P.runWithToast = function (work, options) {
    if (this.options.toasts && !this._destroyed) {
      var manager = toastManager(this);
      if (manager) return manager.promise(work, options);
    }
    try { return Promise.resolve(typeof work === 'function' ? work() : work); }
    catch (err) { return Promise.reject(err); }
  };

  /**
   * Takes away every card of this editor at once and returns how many went, so a page that is done
   * with its messages does not have to wait for their timeouts or close them one by one.
   */
  P.clearToasts = function () {
    return this._toastManager ? this._toastManager.clear() : 0;
  };

  /**
   * Changes the toast options at run time and applies them to the cards already on the page. A
   * missing manager is made when toasts are on, and `container: null` returns the stacks to the body.
   */
  P.configureToasts = function (options) {
    if (this._destroyed) return this;
    if (options && typeof options === 'object') {
      var base = this.options.toasts && typeof this.options.toasts === 'object' ? this.options.toasts : {};
      this.options.toasts = Object.assign({}, base, options);
    }
    if (this.options.toasts) toastManager(this);
    return this;
  };

  /**
   * Takes away the card with this tag or element and returns true when one went, so a working card
   * can leave without a result.
   */
  P.closeToast = function (tag) {
    return this._toastManager ? this._toastManager.close(tag) : false;
  };

  /** Pauses the cards of this editor and any cards that come later, for a dialog or a page control. */
  P.pauseToasts = function () {
    this._toastPaused = true;
    if (this._toastManager) this._toastManager.hold();
    return true;
  };

  /** Lets the cards of this editor run again with the time that was left. */
  P.resumeToasts = function () {
    this._toastPaused = false;
    this._toastModalHold();
    return true;
  };

  /** Refreshes the toast look after a theme or direction change. */
  P._syncToastLook = function () {
    if (this._toastManager) toastManager(this);
  };

  /** Holds the editor's cards while one of its dialogs is open, and resumes them on close. */
  P._toastModalHold = function () {
    if (!this._toastManager) return;
    if ((this._modals && this._modals.length) || this._toastPaused) this._toastManager.hold();
    else this._toastManager.resume();
  };

  P._returnToolbarFocus = function () {
    var self = this;
    setTimeout(function () {
      if (self._destroyed || self._modals.length || self._openPopover || self._openMenu) return;
      if (self.mode === 'code') self._sourceFocus(); else self.editable.focus({ preventScroll: true });
    }, 0);
  };

  P._renderToolbar = function () {
    if (!this.toolbar) return;
    this._hideKeyTips();
    var self = this;
    // A markup profile can leave every ribbon tab empty (plain text turns the formatting commands
    // off). A ribbon with no tabs is chrome around nothing, so the surviving commands fall back to
    // the flat bar; `_ribbonEmpty` makes the checks below agree that this render is not a ribbon.
    this._ribbonEmpty = false;
    var ribbon = this._ribbonOn();
    var ribbonTabs = ribbon ? this._ribbonTabs() : null;
    if (ribbon && (!ribbonTabs || !ribbonTabs.length)) {
      this._ribbonEmpty = true;
      ribbon = false;
      ribbonTabs = null;
    }
    this.toolbar.textContent = '';
    this.toolbar.classList.toggle('aurora-ribbon', ribbon);
    this._flatGroups = null;
    this._flatMore = null;
    this._flatHidden = [];
    this._fontBtn = null;
    // Text menus (toolbarStyle: 'text') form one menu bar across the top. Everything else follows it.
    // The ribbon has its own tabs, so it ignores that style.
    var textMenus = !ribbon && this.options.toolbarMenus && this.options.toolbarStyle === 'text' ? make('div', { class: 'aurora-menubar', role: 'group', 'aria-label': this.t('menus') || 'Menus' }) : null;
    var textMenuCount = 0;
    if (ribbon) {
      this._renderRibbon(ribbonTabs);
    } else {
      var groups = this._toolbarGroups();
      if (groups) {
        var shown = 0;
        var seen = Object.create(null);
        groups.forEach(function (names) {
          var nodes = [];
          names.forEach(function (name) {
            var cmd = self.commands.get(name);
            // Unknown, hidden, contextual and disabled commands are skipped, and a name listed
            // twice keeps its first place only.
            if (!cmd || seen[name] || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            seen[name] = true;
            var node = self._buildControl(cmd);
            if (node) nodes.push(node);
          });
          if (!nodes.length) return;
          if (shown++) self.toolbar.appendChild(make('span', { class: 'aurora-sep', role: 'separator' }));
          nodes.forEach(function (node) { self.toolbar.appendChild(node); });
        });
      } else {
        shown = 0;
        this._flatGroups = [];
        var layout = this._flatLayout();
        layout.forEach(function (entry) {
          var group = make('div', { class: 'aurora-toolbar-group', role: 'group' });
          group.setAttribute('aria-label', self._flatGroupLabel(entry.id));
          var nodes = [];
          entry.names.forEach(function (name) {
            var cmd = self.commands.get(name);
            if (!cmd || cmd.hidden || cmd.contextual || self.features[cmd.name] === false) return;
            var node = self._buildControl(cmd);
            if (node) { group.appendChild(node); nodes.push(node); }
          });
          if (!nodes.length) return;
          var sep = null;
          if (shown++) {
            sep = make('span', { class: 'aurora-sep', role: 'separator' });
            self.toolbar.appendChild(sep);
          }
          self.toolbar.appendChild(group);
          self._flatGroups.push({ el: group, nodes: nodes, sep: sep });
        });
        // Text menus are a separate row; their commands must not also appear as icon buttons.
        if (textMenus) {
          this.commands.forEach(function (cmd) {
            if (cmd.group !== 'menus' || cmd.hidden || self.features[cmd.name] === false) return;
            // A menu whose members the profile turned off would open onto nothing: leave it out.
            if (!self._menuHasItems(cmd)) return;
            var mb = self._buildControl(cmd);
            if (mb) { textMenus.appendChild(mb); textMenuCount++; }
          });
          if (textMenuCount) self.toolbar.insertBefore(textMenus, self.toolbar.firstChild);
        }
        if (!this._toolbarGroups()) {
          this._flatMore = make('button', {
            type: 'button', class: 'aurora-btn aurora-toolbar-more', hidden: true,
            'data-tooltip': this.t('toolbarMore'), 'aria-label': this.t('toolbarMore'),
            'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-disabled': 'false'
          }, [make('span', { class: 'aurora-btn-text', text: '⋯' })]);
          this._flatMore.addEventListener('mousedown', function (e) { e.preventDefault(); });
          this._flatMore.addEventListener('click', function (e) { e.stopPropagation(); self._openToolbarMore(); });
          this.toolbar.appendChild(this._flatMore);
        }
      }
    }
    // The auto-hide pin is rebuilt with the toolbar, since rendering clears it. A locked editor
    // has no pin: its toolbar stays hidden and cannot be opened.
    if (this.options.autoHideToolbar && !this._locked) this._appendAutoHidePin();
    // Fullscreen on a phone keeps its own grip button across a render (extras owns the fold).
    if (this._fsToolbarFolded && this._appendFoldGrip) this._appendFoldGrip();
    this._applyMobileToolbar();
    this._updateButtonStates();
    this._updateFontIndicator();
    this._syncSaveButton();
    this._markTooltipEdges();
    this._initToolbarKeys();
    this._updateToolbarMode();
    this._layoutFlatToolbar();
    this._initRoving();
    this._setupToolbarContext();
    // Fetch only the icons this render could not draw, then fill those controls in place.
    this._hydrateIcons([this.toolbar, this._contextBar, this._selectionBar]);
  };

  /** Buttons in the right half of the toolbar get tooltips anchored to their right edge, so they stay on screen. */
  P._markTooltipEdges = function () {
    if (!this.toolbar) return;
    var tb = this.toolbar.getBoundingClientRect();
    var mid = tb.left + tb.width / 2;
    this.toolbar.querySelectorAll('[data-tooltip]').forEach(function (btn) {
      var r = btn.getBoundingClientRect();
      btn.classList.toggle('aurora-tip-end', r.width > 0 && r.left > mid);
    });
  };

  P._buildControl = function (cmd) {
    var self = this;
    var label = this.t(cmd.label || cmd.name);
    var ribbon = this._ribbonOn();
    if (!ribbon && this.options.toolbarStyle === 'text' && cmd.accessKey && cmd.type === 'popover') return this._buildTextMenu(cmd, label);
    var sc = this._shortcutFor(cmd);
    var tip = sc ? label + ' (' + this._shortcutLabel(sc) + ')' : label;
    // A command may name its icon file with an `icon` field; otherwise the command's own name is used.
    var iconName = cmd.icon || cmd.name;
    var icon = this._iconNode(iconName);
    // A missing icon is marked, not fetched here: _hydrateIcons loads the marked set and fills
    // the control in, so drawing the bar never waits for the network.
    var iconKeyName = iconKey(iconName);
    var content = [];
    if (icon) content.push(icon);
    // A control drawn before its icon arrives reserves the icon's box, so the bar keeps its layout
    // when the artwork lands instead of reflowing under the pointer.
    else content.push(make('span', { class: 'aurora-icon aurora-icon-pending', 'aria-hidden': 'true' }));
    if (cmd.text) content.push(make('span', { class: 'aurora-btn-text', text: this.t(cmd.text) }));
    else if (!icon) content.push(make('span', { class: 'aurora-btn-text aurora-pending-text', text: label }));

    if (cmd.type === 'button' || !cmd.type) {
      // Ribbon buttons are large: icon above a short label, as in Office 2007.
      if (ribbon && icon && !cmd.text) content.push(make('span', { class: 'aurora-btn-label', text: label }));
      var btn = make('button', {
        type: 'button', class: 'aurora-btn' + (icon ? ' has-icon' : '') + (ribbon ? ' aurora-ribbon-big' : ''), 'data-cmd': cmd.name,
        'data-tooltip': tip, 'aria-label': label, 'aria-disabled': 'false', tabindex: '0'
      }, content);
      if (!icon) btn.setAttribute('data-icon-name', iconKeyName);
      if (sc) btn.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
      if (cmd.active) btn.setAttribute('aria-pressed', 'false');
      // Hovering or focusing Insert table is a strong signal a table is about to be used, so warm
      // its contextual icons then instead of waiting for the Table tab to be drawn.
      if (cmd.name === 'table' && AuroraDocs.hasTables) {
        var warmTable = function () { self._ensureTableIcons(); };
        btn.addEventListener('pointerenter', warmTable, { once: true });
        btn.addEventListener('focus', warmTable, { once: true });
      }
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); }); // keep the selection
      btn.addEventListener('click', function (e) {
        var modalsBefore = self._modals ? self._modals.length : 0;
        var popBefore = self._openPopover;
        self._runCommand(cmd, btn);
        // A keyboard click returns focus to the text only when the command left no dialog or
        // popover open. Checking after the timeout let a quickly closed dialog lose focus later.
        var openedModal = (self._modals ? self._modals.length : 0) !== modalsBefore;
        var openedPopover = self._openPopover !== popBefore;
        if (e.detail === 0 && !openedModal && !openedPopover) self._returnToolbarFocus();
      });
      return btn;
    }

    // popover-backed controls: font, size, block, colours, and plugin menus. In the ribbon the
    // document-level controls are large fields too: their icon sits above the current value, as on
    // the other ribbon buttons, instead of shrinking into a compact row.
    var ribbonField = ribbon && (cmd.type === 'block' || cmd.type === 'font' || cmd.type === 'color' || cmd.name === 'justify');
    if (ribbonField && !cmd.text) content.push(make('span', { class: 'aurora-btn-text', text: label }));
    var pop = make('button', {
      type: 'button', class: 'aurora-btn aurora-btn-pop' + (cmd.type === 'color' ? ' aurora-btn-color' : '') +
        (cmd.type === 'block' || cmd.type === 'font' ? ' aurora-btn-field' : '') +
        (ribbon ? (ribbonField ? ' aurora-ribbon-field' : ' aurora-ribbon-compact') : ''), 'data-cmd': cmd.name,
      'data-tooltip': tip, 'aria-expanded': 'false', 'aria-disabled': 'false'
    }, content.concat(cmd.type === 'color' ? [make('span', { class: 'aurora-swatch-bar', style: { background: cmd.swatch || 'currentColor' } })] : []));
    if (!icon) pop.setAttribute('data-icon-name', iconKeyName);
    pop.setAttribute('aria-label', label);
    var popupRole = cmd.panelRole || 'menu';
    if (popupRole === 'menu' || popupRole === 'dialog') pop.setAttribute('aria-haspopup', popupRole);
    if (sc) pop.setAttribute('aria-keyshortcuts', this._ariaKeys(sc));
    if (cmd.type === 'font') {
      pop.classList.add('aurora-btn-wide');
      // The font-name and font-size controls each follow the caret. Track both.
      if (cmd.name === 'font') this._fontBtn = pop;
      if (cmd.name === 'fontSize') this._fontSizeBtn = pop;
    }
    if (cmd.name === 'blockType') this._blockBtn = pop;
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pop.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, pop); });
    return pop;
  };

  /** The icon keys the current bar layout can draw, without building any controls. */
  P._toolbarIconNames = function () {
    var self = this;
    var names = [];
    var add = function (cmd) {
      if (!cmd) return;
      var key = iconKey(cmd.icon || cmd.name);
      if (names.indexOf(key) < 0) names.push(key);
    };
    if (this._ribbonOn()) {
      this._ribbonTabs().forEach(function (tab) { tab.commands.forEach(add); });
      var cfg = this._ribbonConfig();
      var qat = this._ribbonCustom && this._ribbonCustom.quickAccess;
      var qatNames = Array.isArray(qat) ? qat : (cfg.quickAccess === false ? [] : (cfg.quickAccess || ['commandPalette', 'save', 'undo', 'redo']));
      qatNames.forEach(function (name) { add(self.commands.get(name)); });
    } else if (this._toolbarGroups()) {
      this._toolbarGroups().forEach(function (group) {
        group.forEach(function (name) { add(self.commands.get(name)); });
      });
    } else {
      this._flatLayout().forEach(function (entry) {
        entry.names.forEach(function (name) { add(self.commands.get(name)); });
      });
    }
    return names;
  };

  /** The icon names still marked on controls under `roots`, in document order. */
  P._markedIconNames = function (roots) {
    var names = [];
    var add = function (node) {
      var name = node.getAttribute && node.getAttribute('data-icon-name');
      if (name && names.indexOf(name) < 0) names.push(name);
    };
    (roots || []).forEach(function (root) {
      if (!root) return;
      add(root);
      if (root.querySelectorAll) Array.prototype.slice.call(root.querySelectorAll('[data-icon-name]')).forEach(add);
    });
    return names;
  };

  /**
   * A set that failed is reported once per attempt and switches the bar back to its text labels, so
   * a control is never left as an empty box. A later success clears that state.
   */
  P._announceIconFailure = function (names) {
    if (!names || !names.length) return;
    if (this.toolbar) this.toolbar.classList.add('aurora-icons-failed');
    this.emit('iconsfailed', { names: names.slice(), editor: this });
  };

  /** Fills the marked controls under `roots` in place; true when anything was patched. */
  P._fillIcons = function (roots) {
    var patched = this._patchIconNodes(roots);
    if (patched) this._afterIconPatch();
    return patched;
  };

  /** Loads the icons marked on controls in `roots`, then fills them in. Never rebuilds the bar. */
  P._hydrateIcons = function (roots, force) {
    var self = this;
    var names = this._markedIconNames(roots);
    if (!names.length) {
      if (this.toolbar) this.toolbar.classList.remove('aurora-icons-failed');
      return Promise.resolve(false);
    }
    // A name another control already loaded is filled in now; only what is still missing costs a
    // request. "Nothing to fetch" is not a failure, which is why the fetch result is not the test.
    var missing = names.filter(function (name) { return !self._icons[name]; });
    if (!missing.length) return Promise.resolve(this._fillIcons(roots));
    return this._ensureIcons(missing, force).then(function () {
      if (self._destroyed) return false;
      var patched = self._fillIcons(roots);
      var left = self._markedIconNames(roots);
      if (left.length) self._announceIconFailure(left);
      else if (self.toolbar) self.toolbar.classList.remove('aurora-icons-failed');
      return patched;
    });
  };

  /**
   * Retries the icons that failed, and picks up icons the host changed in options.icons after init.
   * This is the public path to the same fill-in-place machinery the loader uses.
   */
  P.refreshIcons = function () {
    if (this._destroyed) return Promise.resolve(false);
    return this._hydrateIcons([this.toolbar, this._contextBar, this._selectionBar], true);
  };

  /**
   * Replaces only the controls whose icon arrived. Rebuilding one control reattaches its handlers
   * and gives it the right ribbon label; doing that per control leaves the rest of the bar, its
   * scroll position and any open popover alone.
   */
  P._patchIconNodes = function (roots) {
    var self = this;
    var patched = false;
    var fill = function (node) {
      var name = node.getAttribute('data-icon-name');
      if (!name || !self._icons[name]) return false;
      var cmdName = node.getAttribute('data-cmd');
      var cmd = cmdName ? self.commands.get(cmdName) : null;
      // A normal toolbar control is safest rebuilt: _buildControl knows its text, ribbon label
      // and popover wiring. Menus and Quick Access buttons keep their own markup.
      if (cmd && node.classList.contains('aurora-btn') && !node.classList.contains('aurora-qat-btn')
        && !node.classList.contains('aurora-menubtn')) {
        var fresh = self._buildControl(cmd);
        if (fresh && !fresh.getAttribute('data-icon-name')) {
          // The bar's fold list holds node references. Swap in the fresh control and keep its
          // folded state, or later resizes read detached nodes and lose the command.
          fresh.hidden = node.hidden;
          if (self._flatGroups) {
            self._flatGroups.forEach(function (g) {
              var at = g.nodes.indexOf(node);
              if (at >= 0) g.nodes[at] = fresh;
            });
          }
          node.parentNode.replaceChild(fresh, node);
          return true;
        }
      }
      var icon = self._iconNode(name);
      if (!icon) return false;
      // Swap the reserved box rather than inserting beside it, so the control keeps its width.
      var placeholder = node.querySelector('.aurora-icon-pending');
      if (placeholder && placeholder.parentNode) placeholder.parentNode.replaceChild(icon, placeholder);
      else node.insertBefore(icon, node.firstChild);
      node.classList.add('has-icon');
      node.removeAttribute('data-icon-name');
      // The text was this control's fallback (a rebuilt button already carries the right label).
      var pendingText = node.querySelector('.aurora-pending-text');
      if (pendingText && pendingText.parentNode) pendingText.parentNode.removeChild(pendingText);
      if (node.classList.contains('aurora-qat-btn')) {
        var text = node.querySelector('.aurora-qat-text');
        if (text) text.parentNode.removeChild(text);
      }
      return true;
    };
    (roots || []).forEach(function (root) {
      if (!root) return;
      if (root.getAttribute && root.getAttribute('data-icon-name') && fill(root)) { patched = true; return; }
      if (!root.querySelectorAll) return;
      Array.prototype.slice.call(root.querySelectorAll('[data-icon-name]')).forEach(function (node) {
        if (fill(node)) patched = true;
      });
    });
    return patched;
  };

  /** Keeps the bar's derived state in step after control nodes were replaced. */
  P._afterIconPatch = function () {
    this._updateButtonStates();
    this._updateFontIndicator();
    this._syncSaveButton();
    this._markTooltipEdges();
    this._initRoving();
    if (this._ribbonOn()) this._layoutRibbonPanels(true);
    if (this._contextBar && this._refreshContextBar) this._refreshContextBar();
  };

  /** A regained network or a returning tab retries what failed; nothing else would. */
  P._setupIconRecovery = function () {
    if (this._iconRecovery) return;
    var self = this;
    var retry = function () {
      if (self._destroyed || !self.toolbar) return;
      if (self.toolbar.querySelector('[data-icon-name]')) self.refreshIcons();
    };
    var onVisible = function () { if (document.visibilityState === 'visible') retry(); };
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', onVisible);
    this._iconRecovery = function () {
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  };

  /**
   * Warms the icons of commands the current bar does not draw, once the user has clicked or typed
   * into this editor and the page is idle. That first contact is the signal that its hidden
   * commands may be wanted: an idle callback fires almost immediately after `ready`, so prefetching
   * before it spent requests on artwork nobody had asked for, and every editor on a page did it at
   * once. A `focusin` is deliberately not a trigger: an `autofocus` field or a scripted focus fires
   * it with nobody reaching for a command. Skipped on a metered or slow connection for the same
   * reason.
   */
  P._prefetchIconsIdle = function () {
    var self = this;
    if (this.options.iconPrefetch === false) return;
    if (typeof this._ensureIcons !== 'function') return;
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn && (conn.saveData || /(^|-)(slow-)?2g$/.test(conn.effectiveType || ''))) return;
    var limit = typeof this.options.iconPrefetchMax === 'number' ? this.options.iconPrefetchMax : 24;
    var names = [];
    this.commands.forEach(function (cmd) {
      if (names.length >= limit || !cmd) return;
      if (self.features[cmd.name] === false) return;
      var key = iconKey(cmd.icon || cmd.name);
      if (!self._icons[key] && names.indexOf(key) < 0) names.push(key);
    });
    if (!names.length) return;
    var scheduled = false;
    var warm = function () {
      if (scheduled || self._destroyed) return;
      scheduled = true;
      var run = function () { if (!self._destroyed) self._ensureIcons(names); };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 2000 });
      else setTimeout(run, 600);
    };
    var root = this.root;
    if (!root || !root.addEventListener) return;
    // `destroy()` calls this, so an editor replaced before its first contact keeps no listener on a
    // root that outlives it.
    var release = function () {
      root.removeEventListener('pointerdown', asked, true);
      root.removeEventListener('keydown', asked, true);
      if (self._prefetchCleanup === release) self._prefetchCleanup = null;
    };
    var asked = function () {
      release();
      warm();
    };
    self._prefetchCleanup = release;
    root.addEventListener('pointerdown', asked, true);
    root.addEventListener('keydown', asked, true);
  };

  /** The theme class for a panel on <body>, outside the editor root, which no longer inherits it. */
  P._panelTheme = function () {
    if (this.themeName) return 'aurora-theme-' + this.themeName();
    return this.root && this.root.classList.contains('aurora-theme-dark') ? 'aurora-theme-dark' : 'aurora-theme-light';
  };

  /** Opens a control's popover, or closes it when that same control already has it open. */
  P._togglePopover = function (cmd, btn) {
    this._saveSelectionForUI();
    if (this._openPopover && this._openPopover.owner === btn) { this._closePopover(); return; }
    this._closePopover();
    var content = cmd.popover ? cmd.popover.call(cmd, this, btn) : null;
    if (content) this._openPopover_(btn, content, cmd);
  };

  /** A menu shown as text across the toolbar: its icon, the label, and the access key underlined. */
  P._buildTextMenu = function (cmd, label) {
    var self = this;
    var key = String(cmd.accessKey).toLowerCase();
    var idx = label.toLowerCase().indexOf(key);
    var text = idx >= 0
      ? [document.createTextNode(label.slice(0, idx)), make('u', { class: 'aurora-mnemonic', text: label.charAt(idx) }), document.createTextNode(label.slice(idx + 1))]
      : [document.createTextNode(label)];
    var content = [];
    var icon = this._iconNode(cmd.icon || cmd.name);
    if (icon) content.push(icon);
    content.push(make('span', { class: 'aurora-menu-label' }, text));
    var btn = make('button', {
      type: 'button', class: 'aurora-menubtn', 'data-cmd': cmd.name, 'data-access-key': key,
      // The menu opens with its underlined letter while the bar has focus (see _onMenuBarKey).
      'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-keyshortcuts': key.toUpperCase(),
      'aria-label': label, title: label + ' (' + key.toUpperCase() + ')'
    }, content);
    if (!icon) btn.setAttribute('data-icon-name', iconKey(cmd.icon || cmd.name));
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); self._togglePopover(cmd, btn); });
    // With a text menu open, moving the pointer onto another menu opens that menu and closes the
    // previous one, like a menu bar. Keyboard movement is handled separately (_onMenuBarKey).
    btn.addEventListener('mouseenter', function () {
      if (!self._openPopover || self._openPopover.owner === btn) return;
      if (!btn.closest('.aurora-toolbar') || self._openPopover.owner.closest('.aurora-toolbar') !== btn.closest('.aurora-toolbar')) return;
      btn.focus({ preventScroll: true });
      self._togglePopover(cmd, btn);
    });
    return btn;
  };

  /**
   * Keys for the text menu bar. They work only while a menu button has keyboard focus, so they
   * never run while the user is typing in the document, and they add no global shortcut that
   * could clash with editor or browser shortcuts. Left/Right move to the next or previous menu;
   * while a menu is open they also open the neighbouring menu and close the current one.
   * A menu's underlined letter moves focus to that menu and opens it.
   */
  P._onMenuBarKey = function (e) {
    if (this.options.toolbarStyle !== 'text' || this._locked) return false;
    var btn = e.target && e.target.closest ? e.target.closest('.aurora-menubtn') : null;
    if (!btn || !this.toolbar || !this.toolbar.contains(btn)) return false;
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    var self = this;
    var menus = Array.prototype.slice.call(this.toolbar.querySelectorAll('.aurora-menubtn'));
    var idx = menus.indexOf(btn);
    var openHere = !!(this._openPopover && this._openPopover.owner === btn);
    var go = function (target) {
      target.focus();
      self._closePopover();
      self._saveSelectionForUI();
      var cmd = self.commands.get ? self.commands.get(target.getAttribute('data-cmd')) : null;
      var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, target) : null;
      if (content) self._openPopover_(target, content, cmd);
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      var step = e.key === 'ArrowRight' ? 1 : -1;
      var next = menus[(idx + step + menus.length) % menus.length];
      e.preventDefault();
      if (this._openPopover || openHere) go(next); else next.focus();
      return true;
    }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
      if (openHere) return false;   // already open: let the click or key handling of the menu proceed
      e.preventDefault();
      btn.click();
      return true;
    }
    if (/^[a-z]$/i.test(e.key || '') && !openHere) {
      var letter = e.key.toLowerCase();
      var match = menus.filter(function (m) { return m.getAttribute('data-access-key') === letter; })[0];
      if (match) { e.preventDefault(); match.focus(); match.click(); return true; }
    }
    return false;
  };

  // Auto-hide the toolbar: it stays out of the way until the editor is focused or hovered.
  // A pin button keeps it open. The pin state is kept on the editor, not in the saved content.
  P._setupAutoHide = function () {
    if (this._autoHideHandlers) return;   // one set of listeners, however often the mode is asked for
    var self = this, tb = this.toolbar;
    tb.classList.add('aurora-tb-autohide');
    this._tbPinned = false;   // pin state lives on the editor, so it survives toolbar rebuilds
    // The fullscreen fold keeps the bar down until a pointer or the grip opens it; a focus that a
    // command returns to the text must not open it again (see _setFullscreenToolbar).
    var show = function () {
      if (self._locked) return;
      if (self._fsToolbarFolded && !tb.classList.contains('aurora-tb-show')) return;
      tb.classList.add('aurora-tb-show');
    };
    var hide = function () { if (!self._tbPinned) tb.classList.remove('aurora-tb-show'); };
    var focusout = function () { setTimeout(function () {
      if (!self.main.contains(document.activeElement)) hide();
    }, 0); };
    this.main.addEventListener('mouseenter', show);
    this.main.addEventListener('mouseleave', hide);
    this.main.addEventListener('focusin', show);
    this.main.addEventListener('focusout', focusout);
    this._autoHideHandlers = { show: show, hide: hide, focusout: focusout };
  };

  /**
   * Takes the auto-hide behaviour off again. Fullscreen on a phone folds the toolbar itself, and that
   * fold must not survive the mode, so it is removed here rather than left on the page.
   */
  P._teardownAutoHide = function () {
    var h = this._autoHideHandlers;
    if (!h) return;
    this.main.removeEventListener('mouseenter', h.show);
    this.main.removeEventListener('mouseleave', h.hide);
    this.main.removeEventListener('focusin', h.show);
    this.main.removeEventListener('focusout', h.focusout);
    this._autoHideHandlers = null;
    if (this.toolbar) this.toolbar.classList.remove('aurora-tb-autohide', 'aurora-tb-show');
  };

  // Builds the pin button for the toolbar. It is called on every render, because rendering clears the bar.
  P._appendAutoHidePin = function () {
    var self = this, tb = this.toolbar;
    var pinned = !!this._tbPinned;
    var pin = make('button', {
      type: 'button', class: 'aurora-btn aurora-tb-pin', 'aria-pressed': String(pinned),
      'aria-label': this.t('pinToolbar'), 'data-tooltip': this.t('pinToolbar')
    }, [make('span', { text: '📌' })]);
    pin.addEventListener('mousedown', function (e) { e.preventDefault(); });
    pin.addEventListener('click', function () {
      if (self._locked) return;   // a locked editor has no toolbar to pin
      self._tbPinned = !self._tbPinned;
      tb.classList.toggle('aurora-tb-pinned', self._tbPinned);
      tb.classList.toggle('aurora-tb-show', self._tbPinned);
      pin.setAttribute('aria-pressed', String(self._tbPinned));
    });
    tb.classList.toggle('aurora-tb-pinned', pinned);
    // In ribbon mode the pin belongs in the tab strip, not under the panels.
    (tb.querySelector('.aurora-ribbon-tabs') || tb).appendChild(pin);
  };

  // Collapsed side toolbar: the editor keeps only a narrow rail with a Tools button. The full toolbar opens from
  // it as a panel on <body>, beside the rail, so the text does not move. Escape, a click outside the panel, or
  // choosing a command closes it, and focus returns to the rail button.
  P._setupCollapsedSide = function () {
    var self = this;
    this.railButton = make('button', {
      type: 'button', class: 'aurora-btn aurora-side-rail', 'aria-expanded': 'false',
      'aria-label': this.t('tools') || 'Tools', 'data-tooltip': this.t('tools') || 'Tools'
    }, [make('span', { class: 'aurora-btn-text', text: this.t('tools') || 'Tools' })]);
    this.railButton.addEventListener('mousedown', function (e) { e.preventDefault(); });
    this.railButton.addEventListener('click', function () { self._toggleSidePanel(); });
    this.toolbar.classList.add('aurora-tb-collapsed');
    this._sidePanelOpen = false;
  };

  /** Opens the collapsed side toolbar's panel (sideToolbar: 'collapsed'). Does nothing for other toolbars or when locked. */
  P.openToolbar = function () { if (this._sideCollapsed) this._openSidePanel(); };
  /** Closes the collapsed side toolbar's panel. Focus returns to its Tools button. */
  P.closeToolbar = function () { if (this._sideCollapsed) this._closeSidePanel(true); };

  P._toggleSidePanel = function () {
    if (this._sidePanelOpen) this._closeSidePanel(true);
    else this._openSidePanel();
  };

  P._openSidePanel = function () {
    if (this._sidePanelOpen || this._locked) return;
    var self = this, tb = this.toolbar;
    this._sidePanelOpen = true;
    this.railButton.setAttribute('aria-expanded', 'true');
    // Panel: the toolbar itself, moved to <body> with fixed positioning beside the rail, so the editor's
    // overflow:clip cannot cut it off. Its theme class is copied from the editor.
    this._sidePanelHome = { parent: tb.parentNode, next: tb.nextSibling };
    // The side-toolbar rules are scoped to .aurora.aurora-tb-left (or -right), and the panel is no longer inside
    // the editor root, so the panel carries those classes and the editor's CSS variables itself.
    var placement = this.options.placement === 'right' ? 'right' : 'left';
    tb.classList.add('aurora', 'aurora-tb-' + placement, 'aurora-side-panel', this._panelTheme(), 'aurora-tb-show');
    if (this._panelDirection) this._panelDirection(tb);
    if (this.root && this.root.style.cssText) tb.setAttribute('style', this.root.style.cssText);
    tb.setAttribute('role', 'toolbar');
    document.body.appendChild(tb);
    // The panel is 46px wide and clips its own overflow, so a host tooltip drawn inside it is cut
    // off. A native title escapes that box; the buttons keep their aria-label and data-tooltip.
    var tips = tb.querySelectorAll('[data-tooltip]:not([title])');
    for (var i = 0; i < tips.length; i++) tips[i].setAttribute('title', tips[i].getAttribute('data-tooltip'));
    this._placeSidePanel();
    this._sidePanelOutside = function (e) {
      if (tb.contains(e.target) || self.railButton.contains(e.target)) return;
      self._closeSidePanel(false);
    };
    this._sidePanelKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); self._closeSidePanel(true); }
    };
    // A command chosen from the panel closes it; the command then runs as usual.
    this._sidePanelPick = function (e) {
      if (e.target.closest && e.target.closest('.aurora-btn, .aurora-popover-item') && !e.target.closest('.aurora-tb-pin')) {
        if (!e.target.closest('[aria-haspopup], [aria-expanded]')) self._closeSidePanel(false);
      }
    };
    setTimeout(function () {
      document.addEventListener('mousedown', self._sidePanelOutside, true);
      document.addEventListener('keydown', self._sidePanelKey, true);
      tb.addEventListener('click', self._sidePanelPick);
    }, 0);
    var first = tb.querySelector('button');
    if (first) first.focus();
  };

  // Places the panel right of the rail (left toolbar) or left of it (right toolbar), kept inside the viewport.
  P._placeSidePanel = function () {
    var tb = this.toolbar, r = this.railButton.getBoundingClientRect();
    var MARGIN = 8, vw = window.innerWidth, vh = window.innerHeight;
    var w = tb.offsetWidth || 46, h = Math.min(tb.scrollHeight, vh - 2 * MARGIN);
    var onLeft = this.options.placement === 'left';
    var left = onLeft ? r.right + 4 : r.left - w - 4;
    left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
    var top = Math.max(MARGIN, Math.min(r.top, vh - h - MARGIN));
    tb.style.position = 'fixed';
    tb.style.left = left + 'px';
    tb.style.top = top + 'px';
    tb.style.maxHeight = (vh - top - MARGIN) + 'px';
  };

  P._closeSidePanel = function (returnFocus) {
    if (!this._sidePanelOpen) return;
    var tb = this.toolbar, home = this._sidePanelHome;
    this._sidePanelOpen = false;
    document.removeEventListener('mousedown', this._sidePanelOutside, true);
    document.removeEventListener('keydown', this._sidePanelKey, true);
    tb.removeEventListener('click', this._sidePanelPick);
    tb.classList.remove('aurora', 'aurora-tb-left', 'aurora-tb-right', 'aurora-side-panel', 'aurora-theme-light', 'aurora-theme-dark', 'aurora-theme-hc', 'aurora-tb-show');
    tb.removeAttribute('style');
    if (home && home.parent) home.parent.insertBefore(tb, home.next && home.next.parentNode === home.parent ? home.next : null);
    this.railButton.setAttribute('aria-expanded', 'false');
    if (returnFocus && this.railButton.focus) this.railButton.focus();
  };

  P._saveSelectionForUI = function () {
    var r = this._currentRange();
    if (r) this._savedRange = r;
  };

  // While locked, only print and fullscreen may run. Every other command, from the toolbar, a menu
  // or a shortcut, is refused here, so no path can change the content.
  var LOCK_ALLOWED = { print: true, fullscreen: true };
  P._lockBlocks = function (cmd) { return !!this._locked && !LOCK_ALLOWED[cmd.name]; };

  P._runCommand = function (cmd, btn) {
    if (this._destroyed) return;
    if (this._lockBlocks(cmd)) return;
    if (this.mode === 'code' && cmd.codeView !== true && !cmd.handlesCode) {
      if (cmd.codeFallback) { cmd.codeFallback.call(cmd, this, btn); return; }
      this.notify(this.t('notInCodeView'), 'error');
      return;
    }
    // Remember the control before restoring the caret: _restoreRange focuses the editable, and
    // a dialog opened by this command should return focus to the control that started it.
    var prevTrigger = this._commandTrigger;
    if (btn && btn.nodeType === 1 && btn !== this.editable) this._commandTrigger = btn;
    this._restoreRange();
    // A command that only has a popover (such as Emoji) opens it, anchored to the button that
    // triggered it. Without this, choosing it from a menu did nothing.
    if (typeof cmd.run !== 'function' && typeof cmd.popover === 'function') {
      var anchor = btn || this.toolbar.querySelector('[data-cmd="' + cmd.name + '"]') || this.toolbar.querySelector('[data-cmd="insertMenu"]') || this.toolbar;
      var content = cmd.popover.call(cmd, this, anchor);
      if (content) this._openPopover_(anchor, content, cmd);
      this._updateButtonStates();
      this._commandTrigger = prevTrigger;
      return;
    }
    try {
      if (typeof cmd.run === 'function') cmd.run.call(cmd, this, btn);
    } catch (err) {
      console.error('AuroraDocs command "' + cmd.name + '" failed:', err);
      this._flashCommandError(btn);
      this.notify(String(err && err.message || err), 'error');
    } finally {
      this._commandTrigger = prevTrigger;
    }
    this._updateButtonStates();
    // A phone folds its fullscreen toolbar again once the command has run.
    if (this._fsAfterCommand) this._fsAfterCommand(cmd);
  };

  P._updateButtonStates = function () {
    if (!this.toolbar) return;
    var self = this;
    this._updateColourBars();
    this.toolbar.querySelectorAll('[data-cmd]').forEach(function (btn) {
      var cmd = self.commands.get(btn.getAttribute('data-cmd'));
      if (!cmd) return;
      if (cmd.active) {
        var on = false;
        try { on = !!cmd.active.call(cmd, self); } catch (e) { on = false; }
        if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        else btn.classList.toggle('aurora-on', on);
      }
      var blocked = self.mode === 'code' && !cmd.handlesCode && !cmd.codeFallback;
      // A command that can move a locked page out of its state, such as the workflow panel in
      // review, opts in; every other command is off while read-only.
      var keep = cmd.name === 'readOnly' || cmd.name === 'print' || cmd.name === 'fullscreen'
        || cmd.name === 'save' || cmd.keepWhenReadOnly === true;
      if (blocked || (self._readOnly && !keep)) btn.disabled = true;
      else if (cmd.enabled) {
        var ok = true;
        try { ok = !!cmd.enabled.call(cmd, self); } catch (e) { ok = true; }
        btn.disabled = !ok;
      } else btn.disabled = false;
      // Every button reports its disabled state to assistive technology, including the ones no
      // command gates: a disabled native button cannot be focused, so aria-disabled is the only
      // state a screen reader can announce from outside it.
      btn.setAttribute('aria-disabled', btn.disabled ? 'true' : 'false');
      if (btn.disabled && (blocked || self._readOnly)) { btn.title = self.t(blocked ? 'notInCodeView' : 'readOnly'); btn._auroraReasonTitle = true; }
      else if (btn.disabled && cmd.enabled) { btn.title = self.t('unavailable') || ''; btn._auroraReasonTitle = true; }
      else if (btn._auroraReasonTitle) { btn.removeAttribute('title'); btn._auroraReasonTitle = false; }
    });
  };

  P._updateFontIndicator = function () {
    if (!this._fontBtn) return;
    var info = this.getFontAtCaret();
    var name = this._fontNameFor(info.family);
    var label = this._fontBtn.querySelector('.aurora-btn-text');
    if (label) label.textContent = name;
    this._fontBtn.setAttribute('title', this.t('font'));
    // The accessible name must contain the visible text, so it is the command label plus the current value.
    this._fontBtn.setAttribute('aria-label', this.t('font') + ': ' + name);
    if (this._fontSizeBtn) {
      var size = info.size || '';
      var sizeText = this._fontSizeBtn.querySelector('.aurora-btn-text');
      if (sizeText && size) sizeText.textContent = size;
      this._fontSizeBtn.setAttribute('aria-label', this.t('fontSize') + ': ' + (size || ''));
    }
    if (this._blockBtn) {
      var block = this.getBlockType();
      var blockNames = { p: 'paragraph', h1: 'heading1', h2: 'heading2', h3: 'heading3', blockquote: 'quote', pre: 'preformatted' };
      var blockLabel = this.t(blockNames[block] || 'paragraph');
      var blockText = this._blockBtn.querySelector('.aurora-btn-text');
      if (blockText) blockText.textContent = blockLabel;
      this._blockBtn.setAttribute('aria-label', this.t('blockType') + ': ' + blockLabel);
    }
  };

  P._fontNameFor = function (family) {
    var list = this.options.fonts || [];
    var norm = function (s) { return String(s || '').replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase(); };
    for (var i = 0; i < list.length; i++) {
      var first = norm(list[i].family.split(',')[0]);
      if (norm(family).indexOf(first) === 0) return list[i].name;
    }
    return family ? family.split(',')[0].replace(/["']/g, '').trim() : this.t('noFont');
  };

  /* ---------- popovers ---------- */

  P._openPopover_ = function (anchor, content, cmd) {
    this._closePopover();
    // Menus hold menu items. A command whose panel holds free-form content (a list of notes,
    // a form) sets panelRole: 'group' so it isn't announced as a menu.
    var role = cmd && cmd.panelRole ? cmd.panelRole : 'menu';
    var pop = make('div', { class: 'aurora-popover', role: role, 'aria-label': this.t(cmd && cmd.label || 'more') });
    pop.appendChild(content);
    // The panel itself carries the menu role. A menu container inside it would nest menus and for
    // example make Orca announce "menu" twice, so the inner container stays plain structure.
    if (role === 'menu' && content && content.getAttribute && content.getAttribute('role') === 'menu') {
      content.removeAttribute('role');
    }
    // Like the context menu, the panel sits on <body> with fixed positioning, so the editor's
    // overflow:clip can't cut it off. It carries the editor's theme class to get the same colours.
    pop.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(pop);
    pop.style.position = 'fixed';
    document.body.appendChild(pop);
    // A panel can measure its own sticky header once it is in the page.
    if (content && typeof content._auroraOpened === 'function') content._auroraOpened(pop);
    this._positionPopover(pop, anchor);
    anchor.setAttribute('aria-expanded', 'true');
    var self = this;
    this._openPopover = { el: pop, owner: anchor, cmd: cmd, onClose: cmd && cmd.onClose };
    var out = function (e) {
      if (pop.contains(e.target) || anchor.contains(e.target)) return;
      self._closePopover();
      document.removeEventListener('mousedown', out, true);
    };
    this._popoverOutside = out;
    // The panel is outside the editor, so the editor's Escape handler does not see keys pressed in it.
    this._popoverKey = function (e) {
      if (e.key === 'Escape') {
        // Escape in a search field with text clears the query first; the picker handles that.
        if (e.target && e.target.matches && e.target.matches('.aurora-chars-search') && e.target.value) return;
        self._closePopover(); anchor.focus && anchor.focus(); return;
      }
      // The character picker has its own arrow-key grid navigation. Tab moves through its
      // controls (search, tones, clear, grid) and closes it at the last one, so it never
      // leaves the panel open while focus moves elsewhere on the page.
      if (e.target && e.target.closest && e.target.closest('.aurora-chars')) {
        if (e.key === 'Tab') {
          var panel = e.target.closest('.aurora-popover');
          var stops = panel ? Array.prototype.filter.call(panel.querySelectorAll('button,input,[tabindex]'), function (el) {
            if (el.disabled || el.hidden || el.tabIndex < 0) return false;
            if (el.closest('[hidden]')) return false;
            var rect = el.getBoundingClientRect();
            return rect.width > 0 || rect.height > 0;
          }) : [];
          var atEdge = stops.length && (e.shiftKey ? e.target === stops[0] : e.target === stops[stops.length - 1]);
          if (!atEdge) return;
          e.preventDefault();
          e.stopPropagation();
          self._closePopover();
          anchor.focus && anchor.focus();
        }
        return;
      }
      // Inside an open menu, Arrow keys, Home and End move between its enabled items and wrap at
      // the ends, the same way the context menu does. Other panels keep their own key handling.
      if (!e.altKey && !e.ctrlKey && !e.metaKey && e.target && e.target.closest) {
        var item = e.target.closest('.aurora-popover [role="menuitem"], .aurora-popover [role="menuitemradio"]');
        if (item && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
          var pop = item.closest('.aurora-popover');
          var items = pop ? Array.prototype.filter.call(pop.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'), function (el) {
            if (el.disabled || el.hidden || el.tabIndex < 0) return false;
            if (el.closest('[hidden]')) return false;
            var rect = el.getBoundingClientRect();
            return rect.width > 0 || rect.height > 0;
          }) : [];
          if (items.length) {
            e.preventDefault();
            e.stopPropagation();
            var at = items.indexOf(item);
            var next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1
              : e.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
            items[next].focus();
          }
          return;
        }
      }
      // In a text menu bar, Left and Right move to the neighbouring menu from inside an open menu too.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && anchor.classList.contains('aurora-menubtn') && self.options.toolbarStyle === 'text') {
        var menus = Array.prototype.slice.call(self.toolbar.querySelectorAll('.aurora-menubtn'));
        var step = e.key === 'ArrowRight' ? 1 : -1;
        var next = menus[(menus.indexOf(anchor) + step + menus.length) % menus.length];
        e.preventDefault();
        e.stopPropagation();
        self._closePopover();
        next.focus();
        var cmd = self.commands.get(next.getAttribute('data-cmd'));
        var content = cmd && cmd.popover ? cmd.popover.call(cmd, self, next) : null;
        if (content) self._openPopover_(next, content, cmd);
      }
    };
    // Keep the panel with its button while the page or a container scrolls, and close it
    // when the button leaves the viewport.
    var raf = 0;
    this._popoverScrollRaf = 0;
    this._popoverScroll = function (e) {
      if (raf || (e.target && pop.contains(e.target))) return;
      raf = requestAnimationFrame(function () {
        raf = 0; self._popoverScrollRaf = 0;
        if (!self._openPopover || self._openPopover.el !== pop) return;
        var ar = anchor.getBoundingClientRect();
        if (ar.bottom < 0 || ar.top > window.innerHeight) { self._closePopover(); return; }
        self._positionPopover(pop, anchor);
      });
      self._popoverScrollRaf = raf;
    };
    window.addEventListener('scroll', this._popoverScroll, true);
    setTimeout(function () {
      if (!self._openPopover || self._openPopover.el !== pop) return;
      document.addEventListener('mousedown', out, true);
      document.addEventListener('keydown', self._popoverKey, true);
    }, 0);
    // Menu and list items can name icons the bar does not draw, so fill those in too.
    this._hydrateIcons([pop]);
    // A single-choice list opens on its current value, so the highlight marks the active choice.
    // Command menus opt out and keep the first item, because their checked items are active commands.
    var first = pop.querySelector('.aurora-popover-list:not([data-open-first]) [role="menuitemradio"][aria-checked="true"]')
      || pop.querySelector('button,input,select');
    if (first) first.focus();
    return pop;
  };

  /**
   * Places a toolbar panel directly under its button (or above it on a bottom toolbar), aligned
   * to the button's left edge. If the panel doesn't fit on the chosen side it flips to the other
   * side; it is then clamped to the viewport, and capped in height so a long list scrolls.
   */
  P._positionPopover = function (pop, anchor) {
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    // A new position recomputes the cap: the room on the chosen side may have changed.
    pop.style.maxHeight = '';
    // Every toolbar dropdown opens from its own button: directly below it, or above it on a bottom
    // toolbar. Measuring the whole bar instead put panels far from their buttons (see the placement check).
    var ar = anchor.getBoundingClientRect();
    var wantAbove = this.options.placement === 'bottom';
    // On a bottom toolbar the button sits inside the bar padding. Keep the panel close to its
    // button but above the bar edge too, so it does not cover the toolbar border.
    var anchorGap = GAP;
    if (wantAbove && this.toolbar) {
      var barRect = this.toolbar.getBoundingClientRect();
      anchorGap = Math.max(GAP, Math.min(8, ar.top - barRect.top - 1));
    }
    // Cap height to the space on the preferred side first, so a long list still fits there.
    var roomBelow = vh - ar.bottom - GAP - MARGIN;
    var roomAbove = ar.top - anchorGap - MARGIN;
    var roomSide = wantAbove ? roomAbove : roomBelow;
    if (roomSide > 0 && pop.offsetHeight > roomSide) pop.style.maxHeight = Math.max(120, roomSide) + 'px';
    var h = pop.offsetHeight;
    var below = ar.bottom + GAP;
    var above = ar.top - anchorGap - h;
    var top = wantAbove ? ((above >= MARGIN || roomBelow < h) ? above : below)
      : ((below + h <= vh - MARGIN || roomAbove < h) ? below : above);
    pop.style.top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN)) + 'px';
    pop.style.left = Math.max(MARGIN, Math.min(ar.left, vw - pop.offsetWidth - MARGIN)) + 'px';
  };

  /**
   * Attaches an inline popup (slash or mention list) to the page body, fixed, so the editor's
   * overflow:clip cannot cut it off, and copies the editor's theme class. Call placeAtCaret()
   * with the caret rectangle each time the popup is redrawn.
   */
  P._attachInlinePopup = function (popup) {
    popup.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(popup);
    popup.style.position = 'fixed';
    if (popup.parentNode !== document.body) document.body.appendChild(popup);
    return popup;
  };

  /** Places an inline popup just under the caret rectangle, flipping above it when there is no room below. */
  P._placeAtCaret = function (popup, caret) {
    if (!caret) return;
    var GAP = 4, MARGIN = 8;
    var vw = window.innerWidth, vh = window.innerHeight;
    var h = popup.offsetHeight, w = popup.offsetWidth;
    var below = caret.bottom + GAP;
    var above = caret.top - GAP - h;
    var top = (below + h <= vh - MARGIN || above < MARGIN) ? below : above;
    top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
    var left = Math.max(MARGIN, Math.min(caret.left, vw - w - MARGIN));
    popup.style.top = top + 'px';
    popup.style.left = left + 'px';
  };

  /** Removes an inline popup from the page body. */
  P._detachInlinePopup = function (popup) {
    if (popup && popup.parentNode) popup.parentNode.removeChild(popup);
  };

  P._closePopover = function () {
    if (!this._openPopover) return;
    var o = this._openPopover;
    this._openPopover = null;
    if (o.owner) o.owner.setAttribute('aria-expanded', 'false');
    if (typeof o.onClose === 'function') o.onClose();
    if (this._popoverOutside) document.removeEventListener('mousedown', this._popoverOutside, true);
    if (this._popoverKey) document.removeEventListener('keydown', this._popoverKey, true);
    if (this._popoverScroll) window.removeEventListener('scroll', this._popoverScroll, true);
    if (this._popoverScrollRaf) cancelAnimationFrame(this._popoverScrollRaf);
    this._popoverKey = null;
    this._popoverScroll = null;
    this._popoverScrollRaf = 0;
    if (o.el.parentNode) o.el.parentNode.removeChild(o.el);
  };

  /** Builds a list popover of items: [{label, value, style, checked, onPick}]. { focusFirst } opens on the first item. */
  P._listPopover = function (items, onPick, opts) {
    var self = this;
    // The items are menu items, so they sit in their own menu. A panel may hold other controls around it.
    var list = make('div', { class: 'aurora-popover-list', role: 'menu' });
    if (opts && opts.focusFirst) list.setAttribute('data-open-first', 'true');
    items.forEach(function (it) {
      var content = [];
      // An optional icon name shows the same icon as the matching toolbar button.
      var hasIcon = false;
      if (it.icon) { var ic = self._iconNode(it.icon); if (ic) { content.push(ic); hasIcon = true; } }
      content.push(make('span', { class: 'aurora-popover-label', text: it.label, style: it.style || null }));
      // A menu item shows its keyboard shortcut on the right, so the key can be learnt from the menu.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      if (keys) content.push(make('kbd', { class: 'aurora-popover-kbd', text: keys }));
      var btn = make('button', {
        type: 'button', class: 'aurora-popover-item' + (hasIcon ? ' has-icon' : ''), role: 'menuitemradio',
        'aria-checked': it.checked ? 'true' : 'false'
      }, content);
      if (it.icon && !hasIcon) btn.setAttribute('data-icon-name', iconKey(it.icon));
      // aria-keyshortcuts takes the raw combo in ARIA form, e.g. "Control+Shift+8", so screen readers announce it.
      if (it.shortcut) btn.setAttribute('aria-keyshortcuts', self._ariaKeys(it.shortcut));
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        var owner = self._openPopover && self._openPopover.owner;
        self._closePopover();
        // The focused item left with the popover; fall back to the control that opened it so
        // commands that do not open a dialog or move focus keep a keyboard stop.
        if (owner && owner.focus) owner.focus({ preventScroll: true });
        self._restoreRange();
        onPick(it.value, it);
      });
      list.appendChild(btn);
    });
    return list;
  };

  /**
   * A dropdown that groups existing commands. Each item runs its command through the same path
   * as its toolbar button (selection, code view and errors are handled there), shows its icon,
   * and is marked when the command is active. Missing or hidden commands are skipped.
   * Returns a popover command definition; the caller registers it with addCommand().
   */
  P.commandMenu = function (def) {
    var members = def.members || [];
    return {
      name: def.name, group: def.group || 'more', type: 'popover', label: def.label, icon: def.icon || null,
      handlesCode: !!def.handlesCode, accessKey: def.accessKey || null,
      // Kept on the command so the bar can tell a menu with something to open from an empty one.
      members: members.slice(),
      popover: function (ed) {
        var items = [];
        members.forEach(function (memberName) {
          var cmd = ed.commands.get(memberName);
          if (!cmd || ed.features[memberName] === false) return;
          var active = false;
          if (typeof cmd.active === 'function') { try { active = !!cmd.active.call(cmd, ed); } catch (e) { active = false; } }
          items.push({
            label: ed.t(cmd.label || cmd.name), value: memberName, icon: cmd.icon || cmd.name, checked: active,
            cmd: cmd, shortcut: ed._shortcutFor(cmd)
          });
        });
        if (!items.length) return null;
        return ed._listPopover(items, function (value) {
          var target = ed.commands.get(value);
          // Anchor a popover-only item to the menu's own button, so its panel opens where the menu was.
          if (target) ed._runCommand(target, ed.toolbar.querySelector('[data-cmd="' + def.name + '"]'));
        }, { focusFirst: true });
      }
    };
  };

  // Commands that collapse into a menu when toolbarMenus is on, beyond the menu's own member list.
  // They stay in their group on the ribbon, so this only changes the grouped toolbar.
  var EXTRA_MENU_MEMBERS = {
    insertMenu: ['pageBreak', 'dateTime', 'code-lang', 'cell-style'],
    moreMenu: ['save']
  };

  /**
   * Groups related commands under four dropdowns: Insert, Review, View and More. Used when the
   * toolbarMenus option is on, so the bar carries text-level actions plus a few one-click tools
   * (Code view, Fullscreen, Find, Table of contents). Insert, Save and plugin buttons collapse into
   * a menu, so image, link, table-cell and plugin commands never sit on the bar.
   * Each grouped command stays registered, so its shortcut and API keep working.
   */
  P._groupToolbar = function () {
    if (this._ribbonOn()) return;   // the ribbon shows every command in a tab; nothing is hidden in a menu
    var groups = this._menuGroups();
    var self = this;
    var byName = {};
    var listed = {};
    groups.forEach(function (g) {
      byName[g.name] = g;
      g.members.forEach(function (m) { listed[m] = true; });   // never list a command twice
    });
    Object.keys(EXTRA_MENU_MEMBERS).forEach(function (menu) {
      var g = byName[menu];
      if (!g) return;
      EXTRA_MENU_MEMBERS[menu].forEach(function (m) { if (!listed[m]) g.members.push(m); });
    });
    this.commands.forEach(function (cmd) {
      var g = cmd.group === 'plugin' && byName.moreMenu;
      if (!g || listed[cmd.name] || cmd.contextual || cmd.hidden || self.features[cmd.name] === false) return;
      g.members.push(cmd.name);
    });
    var registered = 0;
    groups.forEach(function (g) {
      var present = g.members.filter(function (m) { return self.commands.has(m); });
      if (!present.length) return;
      self.addCommand(self.commandMenu({ name: g.name, label: g.name, icon: g.icon, accessKey: g.accessKey, group: 'menus', handlesCode: !!g.handlesCode, members: present }));
      present.forEach(function (m) { var cmd = self.commands.get(m); if (cmd) cmd.hidden = true; });
      registered++;
    });
    return registered;
  };

  /**
   * True when a menu has at least one member the editor would run now. A grouped menu is built
   * once, so a profile switch afterwards can disable every member of one; the button then leads to
   * an empty panel and is not worth the space.
   */
  P._menuHasItems = function (cmd) {
    var self = this;
    return (cmd.members || []).some(function (name) {
      return self.commands.has(name) && self.features[name] !== false;
    });
  };

  /** A colour palette: presets from options.colors + data-aurora-colors on the container + native picker. */
  P._paletteContent = function (apply, title) {
    var start = null;
    try { var cc = this.getColorAtCaret(); start = title === 'backColor' ? cc.background : cc.text; } catch (e) { start = null; }
    var self = this;
    var wrap = make('div', { class: 'aurora-palette' });
    wrap.appendChild(make('div', { class: 'aurora-palette-title', text: this.t(title || 'foreColor') }));
    this._customColors().forEach(function (c) {
      var sw = make('button', { type: 'button', class: 'aurora-swatch', style: { background: c }, title: c, 'aria-label': c });
      sw.addEventListener('mousedown', function (e) { e.preventDefault(); });
      sw.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(c); });
      wrap.appendChild(sw);
    });
    var more = make('div', { class: 'aurora-palette-custom' }, [
      make('button', { type: 'button', text: this.t('moreColours') })
    ]);
    more.firstChild.addEventListener('mousedown', function (e) { e.preventDefault(); });
    more.firstChild.addEventListener('click', function () {
      self._pickColorNative(function (c) { self._closePopover(); self._restoreRange(); apply(c); }, start);
    });
    wrap.appendChild(more);
    var clear = make('button', { type: 'button', text: this.t('clear') });
    clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
    clear.addEventListener('click', function () { self._closePopover(); self._restoreRange(); apply(null); });
    more.appendChild(clear);
    return wrap;
  };

  /** Colours from the options array and from data-aurora-colors on the host (comma or JSON list). */
  P._customColors = function () {
    var out = (this.options.colors || []).slice();
    var raw = this.container.getAttribute('data-aurora-colors');
    if (raw) {
      var extra = [];
      try { extra = JSON.parse(raw); } catch (e) { extra = raw.split(','); }
      extra.forEach(function (c) { c = String(c).trim(); if (c && out.indexOf(c) < 0) out.push(c); });
    }
    return out;
  };

  /** Native colour picker: a hidden <input type=color> is clicked and its change event is passed on. */
  /** Shows the colour at the caret on the text and background colour buttons; the tooltip still names the function. */
  P._updateColourBars = function () {
    if (!this.toolbar || !this.getColorAtCaret) return;
    var c;
    try { c = this.getColorAtCaret(); } catch (e) { return; }
    var self = this;
    this.toolbar.querySelectorAll('.aurora-btn-color').forEach(function (btn) {
      var bar = btn.querySelector('.aurora-swatch-bar');
      if (!bar) return;
      var name = btn.getAttribute('data-cmd');
      var cmd = self.commands.get(name);
      var fallback = (cmd && cmd.swatch) || '#888888';
      var colour = name === 'foreColor' ? (c.text || fallback) : (c.background || fallback);
      if (bar.getAttribute('data-colour') !== colour) {
        bar.setAttribute('data-colour', colour);
        bar.style.background = colour;
      }
    });
  };

  P._pickColorNative = function (cb, start) {
    var input = this.colorInput;
    input.value = start || '#000000';
    input.onchange = null;
    input.oninput = null;
    input.addEventListener('change', function onChange() {
      input.removeEventListener('change', onChange);
      cb(input.value);
    });
    input.click();
  };

  /* ---------- context menu ---------- */

  P._closeContextMenu = function () {
    if (this._openMenu) {
      if (this._openMenu.parentNode) this._openMenu.parentNode.removeChild(this._openMenu);
      this._openMenu = null;
    }
    document.removeEventListener('mousedown', this._menuOutside, true);
    document.removeEventListener('keydown', this._menuKey, true);
  };

  /** Opens a context menu at x,y. items: [{label, run, disabled} | {sep:true} | {title} | {node}] */
  P.openContextMenu = function (x, y, items) {
    this._closeContextMenu();
    var self = this;
    // A menu may only hold menu items. A menu that also holds controls (font, size, colour inputs)
    // is a group of controls, so it gets role=group rather than role=menu.
    var hasControls = items.some(function (it) { return !!it.node; });
    var menu = make('div', { class: 'aurora-contextmenu', role: hasControls ? 'region' : 'menu', 'aria-label': 'Editor menu', 'data-aurora-menu': this.uid });
    // The menu sits on <body>, outside the editor, so it carries the editor's theme class to get the same colours.
    menu.classList.add(this._panelTheme());
    if (this._panelDirection) this._panelDirection(menu);
    items.forEach(function (it) {
      // A separator only divides two items: skip one at the start or end, or next to another separator.
      if (it.sep) { if (menu.children.length && menu.lastChild.tagName !== 'HR') menu.appendChild(make('hr')); return; }
      if (it.title) { menu.appendChild(make('div', { class: 'aurora-cm-title', role: 'presentation', text: self.t(it.title) })); return; }
      if (it.node) { menu.appendChild(make('div', { class: 'aurora-cm-row', role: 'group', 'aria-label': it.label ? self.t(it.label) : undefined }, [it.node])); return; }
      // role=menuitem only inside a real menu; in a control group these are plain buttons.
      var keys = it.shortcut ? self._shortcutLabel(it.shortcut) : '';
      var attrs = hasControls ? { type: 'button' } : { type: 'button', role: 'menuitem' };
      if (it.shortcut) attrs['aria-keyshortcuts'] = self._ariaKeys(it.shortcut);
      var btn = make('button', attrs, [make('span', { class: 'aurora-cm-label', text: it.label })].concat(keys ? [make('kbd', { class: 'aurora-cm-kbd', text: keys })] : []));
      if (it.disabled) btn.disabled = true;
      btn.addEventListener('click', function () {
        self._closeContextMenu();
        if (typeof it.run === 'function') it.run.call(self, self);
        self.afterEdit();
      });
      menu.appendChild(btn);
    });
    // The menu lives on <body> with fixed positioning: the editor root is position:relative,
    // and a menu inside it would be clipped by overflow and offset by the root's position.
    menu.style.position = 'fixed';
    document.body.appendChild(menu);
    this._openMenu = menu;
    var rr = menu.getBoundingClientRect();
    var left = Math.min(x, window.innerWidth - rr.width - 8);
    var top = Math.min(y, window.innerHeight - rr.height - 8);
    menu.style.left = Math.max(4, left) + 'px';
    menu.style.top = Math.max(4, top) + 'px';
    this._menuOutside = function (e) { if (!menu.contains(e.target)) self._closeContextMenu(); };
    // Arrow keys, Home and End move focus between the menu's enabled buttons, the same way the
    // mention and slash lists move their selection. Focus wraps at the ends. Escape closes the menu.
    this._menuKey = function (e) {
      if (e.key === 'Escape') { self._closeContextMenu(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
      var btns = Array.prototype.filter.call(menu.querySelectorAll('button'), function (b) { return !b.disabled; });
      if (!btns.length) return;
      e.preventDefault();
      var i = btns.indexOf(document.activeElement);
      var next;
      if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = btns.length - 1;
      else if (e.key === 'ArrowDown') next = i < 0 ? 0 : (i + 1) % btns.length;
      else next = i < 0 ? btns.length - 1 : (i - 1 + btns.length) % btns.length;
      btns[next].focus();
    };
    // Listen at once, so Escape and a click outside work even before the next task runs.
    document.addEventListener('mousedown', self._menuOutside, true);
    document.addEventListener('keydown', self._menuKey, true);
    var firstBtn = menu.querySelector('button:not([disabled])');
    if (firstBtn) firstBtn.focus();
    return menu;
  };

  /** Plugins add context-menu entries: fn(target, editor) => items array. */
  P.addContextMenuHook = function (fn) { this._contextHooks.push(fn); };

  P._onContextMenu = function (e) {
    if (!this.options.contextMenu || this.mode !== 'wysiwyg') return;
    e.preventDefault();
    // Locked: only print and fullscreen. No edit, table, font, colour or plugin entries.
    if (this._locked) { this._contextMenuLocked(e); return; }
    var self = this;
    var target = e.target;
    var items = [];
    // Footnote references and the generated notes list are owned by the footnotes plugin,
    // not the link tools, even though they contain <a> elements.
    var footnoteArea = !!(target.closest && target.closest('sup.footnote-ref, section.footnotes'));
    var media = target.closest ? target.closest('img,video,audio,a,td,th') : null;
    if (media && !this.editable.contains(media)) media = null;
    this._ctxTarget = media;
    if (media) {
      // Put the caret in the element so commands act on it.
      var r = document.createRange();
      r.selectNode(media);
      this._savedRange = r;
    }
    var tag = media ? media.nodeName : null;
    var fnLink = tag === 'A' && footnoteArea;
    var removeMedia = { label: this.t('removeMedia'), run: function () {
      // An image goes through the shared removal path: its frame, its caption and the caret.
      if (tag === 'IMG' && self._removeImage(media)) return;
      media.parentNode && media.parentNode.removeChild(media);
      if (tag === 'VIDEO' || tag === 'AUDIO') self._sweepFigures();
    } };
    if (tag === 'IMG') {
      items.push({ title: 'imageTools' });
      items.push({ label: this.t('editImage'), run: function () { this.openModal('image', { target: media }); } });
      items.push(removeMedia, { node: this._imageAltRow(media) });
    } else if (tag === 'A' && !fnLink) {
      items.push({ title: 'linkTools' });
      items.push({ label: this.t('editLink') || this.t('link'), shortcut: this._cmdShortcut('link'), run: function () { this.openModal('link', { target: media }); } });
      items.push({ label: this.t('openLink'), run: function () {
        // Re-check the scheme here: a plugin or host may have changed the href after the last sanitise.
        var raw = media.getAttribute('href');
        var href = raw ? String(raw).replace(/[\u0000-\u001F\u007F\s]+/g, '') : '';
        var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href);
        if (!href || (scheme && !/^(https?|mailto|tel|sms)$/i.test(scheme[1]))) return;
        window.open(raw, '_blank', 'noopener');
      } });
      items.push({ label: this.t('unlink'), run: function () { unwrapEl(media); } });
    } else if (tag === 'VIDEO' || tag === 'AUDIO') {
      var kind = tag === 'VIDEO' ? 'video' : 'audio';
      items.push({ title: 'mediaTools' });
      items.push({ label: this.t(kind === 'video' ? 'editVideo' : 'editAudio'), run: function () { this.openModal(kind, { target: media }); } });
      items.push(removeMedia);
    }
    if (tag === 'TD' || tag === 'TH' || (this._tableAt && this._tableAt())) {
      var st = (this._setCaretFromEvent(e), this._tableState());
      if (st) items = items.concat(this._tableMenuItems(st));
    }
    // Text formatting group: only for clicks on text. An image, video, audio or link
    // menu shows just its own items, so font and colour controls are left out.
    var onMedia = tag === 'IMG' || tag === 'VIDEO' || tag === 'AUDIO' || (tag === 'A' && !fnLink) || footnoteArea;
    var isTableCell = tag === 'TD' || tag === 'TH';
    if (!onMedia && !isTableCell) {
      items.push({ sep: true });
      items.push({ title: 'textTools' });
      items.push({ node: this._fontRow() });
      items.push({ label: this.t('foreColor'), run: function () { this._pickColorNative(function (c) { self.applyInlineStyle('color', c); }); } });
      items.push({ label: this.t('clear'), shortcut: this._cmdShortcut('clear'), run: function () { this.clearFormatting(); } });
    }
    // plugin entries
    this._contextHooks.forEach(function (fn) {
      try {
        var extra = fn.call(self, media || target, self);
        if (extra && extra.length) { items.push({ sep: true }); items = items.concat(extra); }
      } catch (err) { console.error('AuroraDocs context hook failed:', err); }
    });
    if (!items.length) return;
    e.preventDefault();
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  /** The context menu for a locked editor: print and full screen, and nothing that edits. */
  P._contextMenuLocked = function (e) {
    var self = this;
    var items = [
      { label: this.t('print'), shortcut: self._cmdShortcut('print'), run: function () { self.print(); } },
      { label: this.t('fullscreen'), shortcut: self._cmdShortcut('fullscreen'), run: function () { self._runCommand(self.commands.get('fullscreen'), null); } }
    ];
    this.openContextMenu(e.clientX, e.clientY, items);
  };

  function unwrapEl(el) {
    var p = el.parentNode;
    while (el.firstChild) p.insertBefore(el.firstChild, el);
    p.removeChild(el);
  }

  P._setCaretFromEvent = function (e) {
    var range = null;
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(e.clientX, e.clientY);
    if (range && this.editable.contains(range.startContainer)) this._savedRange = range;
  };

  P._imageAltRow = function (img) {
    var self = this;
    var box = make('div');
    var row = make('div', { class: 'aurora-cm-row' }, [make('span', { text: this.t('alt') })]);
    var input = make('input', { type: 'text', value: img.getAttribute('alt') || '', 'aria-label': this.t('alt'), style: { width: '120px' } });
    input.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    input.addEventListener('keydown', function (e) { e.stopPropagation(); });
    input.addEventListener('change', function () {
      img.setAttribute('alt', input.value.trim());
      img.removeAttribute('data-decorative');   // a description makes it no longer decorative
      self.afterEdit();
    });
    row.appendChild(input);
    // Decorative pictures carry alt="" and the flag the accessibility check reads; the dialog
    // offers the same switch, so the two surfaces agree.
    var dec = make('input', { type: 'checkbox' });
    dec.checked = img.getAttribute('data-decorative') === 'true';
    dec.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    dec.addEventListener('keydown', function (e) { e.stopPropagation(); });
    dec.addEventListener('change', function () {
      if (dec.checked) {
        img.setAttribute('alt', '');
        img.setAttribute('data-decorative', 'true');
        input.value = '';
        input.disabled = true;
      } else {
        img.removeAttribute('data-decorative');
        input.disabled = false;
      }
      self.afterEdit();
    });
    input.disabled = dec.checked;
    box.appendChild(row);
    box.appendChild(make('div', { class: 'aurora-cm-row' }, [
      make('label', { class: 'aurora-cm-check' }, [dec, document.createTextNode(this.t('decorative'))])
    ]));
    return box;
  };

  /** Font style, size and unit row for the context menu and the toolbar popover. */
  P._fontRow = function () {
    var self = this;
    var row = make('div', { class: 'aurora-cm-row' });
    var fam = make('select', { 'aria-label': this.t('fontStyle') });
    (this.options.fonts || []).forEach(function (f) { fam.appendChild(make('option', { value: f.family, text: f.name })); });
    var size = make('input', { type: 'number', min: '1', step: '1', value: '16', 'aria-label': this.t('size') });
    var unit = make('select', { 'aria-label': this.t('fontUnit') });
    (this.options.fontUnits || ['px']).forEach(function (u) { unit.appendChild(make('option', { value: u, text: u })); });
    var apply = make('button', { type: 'button', text: this.t('applyFont') });
    [fam, size, unit].forEach(function (c) {
      c.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      c.addEventListener('keydown', function (e) { e.stopPropagation(); });
    });
    apply.addEventListener('click', function () {
      self._closeContextMenu();
      self._restoreRange();
      if (fam.value) self.applyInlineStyle('font-family', fam.value);
      if (size.value) self.applyInlineStyle('font-size', size.value + unit.value);
    });
    row.appendChild(fam); row.appendChild(size); row.appendChild(unit); row.appendChild(apply);
    return row;
  };

  P._tableMenuItems = function (st) {
    if (!AuroraDocs.hasTables) return [];   // lite build: no table operations
    var self = this;
    var run = function (fn, arg) { return function () { fn.call(self, arg); }; };
    return [
      { title: 'tableTools' },
      { label: this.t('insertRowAbove'), run: run(this.tableInsertRow, 'above') },
      { label: this.t('insertRowBelow'), run: run(this.tableInsertRow, 'below') },
      { label: this.t('insertColLeft'), run: run(this.tableInsertColumn, 'left') },
      { label: this.t('insertColRight'), run: run(this.tableInsertColumn, 'right') },
      { label: this.t('deleteRow'), run: run(this.tableDeleteRow) },
      { label: this.t('deleteCol'), run: run(this.tableDeleteColumn) },
      { sep: true },
      { title: 'cellTools' },
      { label: this.t('mergeRight'), run: run(this.tableMerge, 'right') },
      { label: this.t('mergeDown'), run: run(this.tableMerge, 'down') },
      { label: this.t('mergeSelection'), run: run(this.tableMerge, 'selection') },
      { label: this.t('splitCell'), run: run(this.tableSplit) },
      { sep: true },
      { label: (st.hasThead && st.inThead ? '✓ ' : '') + this.t('toggleHead'), run: run(this.tableToggleSection, 'thead') },
      { label: (st.hasTfoot && st.inTfoot ? '✓ ' : '') + this.t('toggleFoot'), run: run(this.tableToggleSection, 'tfoot') },
      { sep: true },
      { label: this.t('sortAscending'), run: run(this.tableSort, 'asc') },
      { label: this.t('sortDescending'), run: run(this.tableSort, 'desc') },
      { label: this.t('deleteTable'), run: run(this.tableDelete) },
      { sep: true }
    ];
  };

  /* ---------- keyboard ---------- */

  P._onRootKeydown = function (e) {
    if (this._destroyed) return;
    if (e.key === 'Escape') { this._closePopover(); this._closeContextMenu(); }
    if (this._onMenuBarKey(e)) return;
    if (!this.options.shortcuts || this.options.shortcuts.enabled === false) return;
    var combo = AuroraDocs.eventCombo(e);
    if (!combo) return;
    var self = this;
    var keys = (this.options.shortcuts && this.options.shortcuts.keys) || {};
    var hit = null;
    this.commands.forEach(function (cmd) {
      if (hit || self.features[cmd.name] === false || cmd.disabledShortcut) return;
      var sc = keys[cmd.name] || cmd.shortcut;
      if (sc && AuroraDocs.normaliseCombo(sc) === combo) hit = cmd;
    });
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
      if (this.mode === 'code' && !hit.handlesCode && !hit.codeFallback) return;
      if (this._lockBlocks(hit)) return;
      this._runCommand(hit, null);
      return;
    }
    for (var i = 0; i < this._extraKeys.length; i++) {
      if (this._extraKeys[i].combo === combo) {
        e.preventDefault();
        this._extraKeys[i].fn.call(this, e, this);
        return;
      }
    }
  };

  P._onEditorKeydown = function (e) {
    // Alt+Arrow moves between table cells without leaving the keyboard or changing the text.
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      if (this._tableMoveCell && this._tableMoveCell(e.key)) { e.preventDefault(); return; }
    }
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey) return;
    // A slash or mention list is open: Tab picks its highlighted item (the plugin handles it), so do not indent.
    if (document.querySelector('.aurora-slash-list, .aurora-mention-list')) return;
    var cell = null, node = this._currentRange() && this._currentRange().startContainer;
    var n = node && (node.nodeType === 1 ? node : node.parentNode);
    while (n && n !== this.editable) {
      if (n.nodeName === 'TD' || n.nodeName === 'TH') { cell = n; break; }
      n = n.parentNode;
    }
    if (cell) {
      e.preventDefault();
      var table = cell.parentNode.parentNode.nodeName === 'TABLE' ? cell.parentNode.parentNode : cell.parentNode.parentNode.parentNode;
      var cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
      var idx = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
      if (idx < 0) return;
      if (idx >= cells.length) {
        this._closePopover();
        this.tableInsertRow('below');
        cells = Array.prototype.slice.call(table.querySelectorAll('td,th'));
        idx = cells.length - table.rows[table.rows.length - 1].cells.length;
      }
      var target = cells[idx];
      var r = document.createRange();
      r.selectNodeContents(target);
      r.collapse(true);
      this._setSelectionRange(r);
      return;
    }
    var block = this._selectedBlocks()[0];
    if (block && block.nodeName === 'LI') {
      e.preventDefault();
      this._changeIndent(e.shiftKey ? -1 : 1);
      return;
    }
    if (!e.shiftKey) {
      e.preventDefault();
      this.insertNode(document.createTextNode('\u00A0\u00A0\u00A0\u00A0'));
    }
  };

  /* ---------- command palette ---------- */

  /** Every runnable command, including ones hidden from a toolbar, with its group and shortcut. */
  P._paletteCommands = function () {
    var self = this;
    var out = [];
    this.commands.forEach(function (cmd) {
      if (cmd.name === 'commandPalette' || self.features[cmd.name] === false) return;
      if (typeof cmd.run !== 'function' && typeof cmd.popover !== 'function') return;
      if (typeof cmd.enabled === 'function') {
        try { if (!cmd.enabled.call(cmd, self)) return; } catch (e) { /* an enabled check must not break search */ }
      }
      out.push(cmd);
    });
    return out;
  };

  P.openCommandPalette = function () {
    if (this._destroyed) return;
    if (this._palette) { this._palette.input.focus(); return; }
    this._saveSelectionForUI();
    var self = this;
    var returnFocus = document.activeElement;
    var commands = this._paletteCommands();
    var recent = this._paletteRecent || [];
    var overlay = make('div', { class: 'aurora-palette-overlay' });
    var panel = make('div', { class: 'aurora-command-palette ' + this._panelTheme(),
      role: 'dialog', 'aria-modal': 'true', 'aria-label': this.t('commandPalette') });
    if (this._panelDirection) this._panelDirection(panel);
    var input = make('input', { type: 'search', class: 'aurora-command-search', placeholder: this.t('commandPalettePlaceholder'),
      'aria-label': this.t('commandPalette'), role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list',
      'aria-haspopup': 'listbox', 'aria-controls': 'aurora-command-list-' + this.uid });
    var hint = make('div', { class: 'aurora-command-hint', text: this.t('commandPaletteHint') });
    var list = make('div', { class: 'aurora-command-list', role: 'listbox', id: 'aurora-command-list-' + this.uid });
    var empty = make('div', { class: 'aurora-command-empty', role: 'status', text: this.t('commandPaletteEmpty'), hidden: true });
    panel.appendChild(input); panel.appendChild(hint); panel.appendChild(list); panel.appendChild(empty);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
    this._palette = { overlay: overlay, panel: panel, input: input, list: list, empty: empty, items: [], active: 0 };
    var close = function (restore) {
      if (!self._palette) return;
      document.removeEventListener('mousedown', outside, true);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      self._palette = null;
      if (restore && returnFocus && returnFocus.focus) returnFocus.focus();
    };
    var outside = function (e) { if (!panel.contains(e.target)) close(true); };
    var run = function (cmd) {
      if (!cmd) return;
      close(false);
      self._paletteRecent = ([cmd.name].concat(self._paletteRecent || [])).filter(function (n, i, a) { return a.indexOf(n) === i; }).slice(0, 6);
      self._runCommand(cmd, null);
    };
    var draw = function () {
      var q = String(input.value || '').toLowerCase().trim();
      var all = commands.slice();
      if (!q) all.sort(function (a, b) {
        var ai = recent.indexOf(a.name), bi = recent.indexOf(b.name);
        if (ai < 0 && bi < 0) return 0;
        if (ai < 0) return 1;
        if (bi < 0) return -1;
        return ai - bi;
      });
      var shown = all.filter(function (cmd) {
        if (!q) return true;
        var label = self.t(cmd.label || cmd.name);
        var group = self._groupLabel(cmd.ribbonGroup || cmd.group);
        var sc = self._shortcutFor(cmd);
        return (label + ' ' + cmd.name + ' ' + group + ' ' + (sc ? self._shortcutLabel(sc) : '')).toLowerCase().indexOf(q) >= 0;
      });
      list.textContent = '';
      self._palette.items = shown;
      empty.hidden = shown.length > 0;
      list.hidden = !shown.length;
      input.setAttribute('aria-expanded', String(shown.length > 0));
      if (self._palette.active >= shown.length) self._palette.active = 0;
      shown.forEach(function (cmd, i) {
        var label = self.t(cmd.label || cmd.name);
        var sc = self._shortcutFor(cmd);
        var row = make('div', { class: 'aurora-command-row', role: 'option', id: 'aurora-command-' + self.uid + '-' + i,
          'aria-selected': String(i === self._palette.active), 'data-cmd': cmd.name });
        var ic = self._iconNode(cmd.icon || cmd.name);
        if (ic) row.appendChild(ic);
        else row.setAttribute('data-icon-name', iconKey(cmd.icon || cmd.name));
        row.appendChild(make('span', { class: 'aurora-command-label', text: label }));
        row.appendChild(make('span', { class: 'aurora-command-group', text: self._groupLabel(cmd.ribbonGroup || cmd.group) }));
        if (sc) row.appendChild(make('kbd', { class: 'aurora-command-kbd', text: self._shortcutLabel(sc) }));
        row.addEventListener('mouseenter', function () { self._palette.active = i; syncActive(); });
        row.addEventListener('mousedown', function (e) { e.preventDefault(); });
        row.addEventListener('click', function () { run(cmd); });
        list.appendChild(row);
      });
      if (list.querySelector('[data-icon-name]')) self._hydrateIcons([list]);
      syncActive();
    };
    var syncActive = function () {
      if (!self._palette) return;
      var rows = list.querySelectorAll('.aurora-command-row');
      for (var i = 0; i < rows.length; i++) rows[i].setAttribute('aria-selected', String(i === self._palette.active));
      var active = rows[self._palette.active];
      if (active) {
        input.setAttribute('aria-activedescendant', active.id);
        if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    };
    input.addEventListener('input', draw);
    input.addEventListener('keydown', function (e) {
      var items = self._palette ? self._palette.items : [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        self._palette.active = (self._palette.active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        syncActive();
      } else if (e.key === 'Enter') {
        e.preventDefault(); run(items[self._palette ? self._palette.active : 0]);
      } else if (e.key === 'Escape') {
        e.preventDefault(); close(true);
      } else if (e.key === 'Tab') {
        e.preventDefault();
      }
    });
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    draw();
    input.focus();
  };

  /* ---------- code view ---------- */

  // Mode files that a CodeMirror mode needs before it can register. Each file loads after the ones before it.
  var MODE_DEPS = {
    htmlmixed: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js'],
    xml: ['xml/xml.js'],
    javascript: ['javascript/javascript.js'],
    css: ['css/css.js'],
    markdown: ['markdown/markdown.js'],
    python: ['python/python.js'],
    sql: ['sql/sql.js'],
    clike: ['clike/clike.js'],
    php: ['xml/xml.js', 'javascript/javascript.js', 'css/css.js', 'htmlmixed/htmlmixed.js', 'clike/clike.js', 'php/php.js']
  };
  var modeLoads = Object.create(null);

  /** Load a CodeMirror mode (and its dependencies) from the same folder as codemirror.js. */
  function loadCodeMirrorMode(cfg, mode) {
    var files = MODE_DEPS[mode];
    if (!files) {
      console.warn('AuroraDocs: no loader entry for CodeMirror mode "' + mode + '"; add it to MODE_DEPS in js/aurora-ui.js.');
      return Promise.resolve();
    }
    if (!cfg.codeMirrorSrc) return Promise.resolve();
    if (modeLoads[mode]) return modeLoads[mode];
    // codemirror.js lives in .../lib/; the modes live in .../mode/<name>/.
    var base = String(cfg.codeMirrorSrc).replace(/\/lib\/codemirror(\.min)?\.js([?#].*)?$/, '/mode/');
    modeLoads[mode] = files.reduce(function (chain, file) {
      return chain.then(function () {
        return new Promise(function (resolve) {
          var s = document.createElement('script');
          s.src = base + file;
          s.onload = resolve;
          s.onerror = function () { console.warn('AuroraDocs: CodeMirror mode failed to load: ' + file); resolve(); };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    return modeLoads[mode];
  }

  P._ensureSource = function () {
    var self = this;
    var cfg = this.options.codeView || {};
    if (!cfg.codeMirror || this._sourceAdapter) return Promise.resolve();
    return loadCodeMirror(cfg).then(function (CM) {
      if (!CM) { console.warn('AuroraDocs: CodeMirror not available, using textarea.'); return null; }
      return loadCodeMirrorMode(cfg, cfg.mode || 'htmlmixed').then(function () { return CM; });
    }).then(function (CM) {
      if (!CM) return;
      var cm = CM(self.cmHost, {
        value: '', mode: cfg.mode || 'htmlmixed', lineNumbers: true, lineWrapping: true,
        tabSize: 2, indentUnit: 2
      });
      // Sizing (fill the code area, wrap, no sideways scroll) is set in css/auroradocs.css.
      self._sourceAdapter = {
        kind: 'codemirror', instance: cm,
        get: function () { return cm.getValue(); },
        // Loading text into the source view is not an edit, so it must not mark the document dirty.
        set: function (v) { self._sourceWriting = true; try { cm.setValue(v); } finally { self._sourceWriting = false; } },
        replace: function (v) { cm.replaceSelection(v); },
        focus: function () { cm.focus(); },
        // CodeMirror measures its gutter and text while hidden, which gives a 0px gutter, so
        // the line numbers sit under the text. Refresh once the host is visible again.
        show: function (on) {
          self.cmHost.hidden = !on;
          if (on) cm.refresh();
        },
        destroy: function () { cm.toTextArea && cm.toTextArea(); }
      };
      cm.on('change', function () { if (!self._sourceWriting) self.afterEdit(); });
    });
  };

  function loadCodeMirror(cfg) {
    if (window.CodeMirror) return Promise.resolve(window.CodeMirror);
    if (!cfg.codeMirrorSrc) return Promise.resolve(null);
    return new Promise(function (resolve) {
      if (cfg.codeMirrorCss) {
        var link = document.createElement('link');
        link.rel = 'stylesheet'; link.href = cfg.codeMirrorCss;
        document.head.appendChild(link);
      }
      var s = document.createElement('script');
      s.src = cfg.codeMirrorSrc;
      s.onload = function () { resolve(window.CodeMirror || null); };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    }).then(function (CM) {
      if (CM && !CM.defineMode) return CM;
      return CM;
    });
  }

  P._sourceGet = function () {
    if (this._sourceAdapter && this.mode === 'code') return this._sourceAdapter.get();
    return this.sourceArea.value;
  };
  P._sourceSet = function (v) {
    if (this._sourceAdapter) this._sourceAdapter.set(v);
    else this.sourceArea.value = v;
  };
  P._sourceShow = function (on) {
    this.sourceArea.hidden = !on || !!this._sourceAdapter;
    if (this._sourceAdapter) this._sourceAdapter.show(on);
    else this.sourceArea.hidden = !on;
  };
  P._sourceFocus = function () {
    if (this._sourceAdapter) this._sourceAdapter.focus();
    else this.sourceArea.focus();
  };
  P._sourceReplaceSelection = function (html) {
    if (this._sourceAdapter) { this._sourceAdapter.replace(html); return; }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    ta.value = ta.value.slice(0, s) + html + ta.value.slice(e);
    ta.selectionStart = ta.selectionEnd = s + html.length;
  };
  /** Code-view helpers: wrap the selected source text in open/close tags. */
  P._sourceWrap = function (open, close) {
    if (this._sourceAdapter) {
      var cm = this._sourceAdapter.instance;
      cm.replaceSelection(open + cm.getSelection() + close);
      return;
    }
    var ta = this.sourceArea;
    var s = ta.selectionStart, e = ta.selectionEnd;
    var sel = ta.value.slice(s, e);
    ta.value = ta.value.slice(0, s) + open + sel + close + ta.value.slice(e);
    ta.selectionStart = s + open.length;
    ta.selectionEnd = s + open.length + sel.length;
    ta.focus();
    this.afterEdit();
  };

  // Code view: Tab inserts spaces (and Shift+Tab does nothing special)
  P._bindSourceKeys = function () {
    var self = this;
    this.sourceArea.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var ta = self.sourceArea, s = ta.selectionStart, en = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(en);
        ta.selectionStart = ta.selectionEnd = s + 2;
        self.afterEdit();
      }
    });
  };
  var _origBind = P._bindEvents;
  P._bindEvents = function () { _origBind.call(this); this._bindSourceKeys(); this._setupTouchSelection(); this._setupRibbonCustomize(); this._setupKeyTips(); };

  /** A small Format button above a touch selection opens the existing context menu as a bottom sheet. */
  P._setupTouchSelection = function () {
    if (this.options.touchSelection === false || !window.matchMedia) return;
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    var self = this;
    var button = make('button', { type: 'button', class: 'aurora-touch-selection', text: this.t('groupInline') });
    button.hidden = true;
    button.addEventListener('mousedown', function (e) { e.preventDefault(); });
    button.addEventListener('click', function () {
      // The button can take focus on touch, collapsing the live selection; use the range saved
      // when the button was placed so formatting still targets the text the writer selected.
      var range = self._touchSelectionRange;
      if (!range || range.collapsed) {
        var sel = window.getSelection();
        range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      }
      if (!range || range.collapsed) return;
      self._savedRange = range.cloneRange();
      var rect = range.getBoundingClientRect();
      var items = [
        { label: self.t('bold'), run: function () { self._restoreRange(); self.exec('bold'); } },
        { label: self.t('italic'), run: function () { self._restoreRange(); self.exec('italic'); } },
        { label: self.t('underline'), run: function () { self._restoreRange(); self.exec('underline'); } },
        { label: self.t('clear'), run: function () { self._restoreRange(); self.exec('clear'); } },
        { label: self.t('link'), run: function () { self._restoreRange(); self.openModal('link'); } }
      ];
      self.openContextMenu(rect.left, rect.bottom + 6, items);
      button.hidden = true;
    });
    this.root.appendChild(button);
    this._touchFormatButton = button;
    var place = function () {
      if (self._destroyed || self._locked) { button.hidden = true; return; }
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        button.hidden = true; return;
      }
      var rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) { button.hidden = true; return; }
      self._touchSelectionRange = sel.getRangeAt(0).cloneRange();
      var box = self.root.getBoundingClientRect();
      button.hidden = false;
      // The format bar from `selectionToolbar` sits above the selection, so the Format action sits
      // below it instead of on top of it.
      button.style.left = Math.max(4, Math.min(rect.left - box.left + self.root.scrollLeft, self.root.clientWidth - 70)) + 'px';
      button.style.top = Math.max(4, rect.bottom - box.top + self.root.scrollTop + 6) + 'px';
    };
    document.addEventListener('selectionchange', place);
    this.on('destroy', function () { document.removeEventListener('selectionchange', place); });
  };

  /** The table or link under the caret, for the contextual mini bar. */
  P._contextAtCaret = function () {
    if (this.mode !== 'wysiwyg' || this._readOnly || this._locked) return null;
    var r = this._currentRange();
    if (!r) return null;
    var n = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    var table = n && n.closest ? n.closest('table') : null;
    if (table && this.editable.contains(table)) return { type: 'table', node: table };
    var link = this._linkAtCaret && this._linkAtCaret();
    if (link && this.editable.contains(link)) return { type: 'link', node: link };
    return null;
  };

  P._placeFloating = function (el, rect) {
    if (!rect || (!rect.width && !rect.height)) { el.hidden = true; return; }
    var box = this.root.getBoundingClientRect();
    el.hidden = false;
    el.style.left = Math.max(4, Math.min(rect.left - box.left + this.root.scrollLeft, this.root.clientWidth - el.offsetWidth - 4)) + 'px';
    el.style.top = Math.max(4, rect.top - box.top + this.root.scrollTop - el.offsetHeight - 8) + 'px';
  };

  /** A phone-sized floating format bar above the selection, on a touch screen too. */
  P._setupSelectionToolbar = function () {
    if (this.options.selectionToolbar === false) return;
    var self = this;
    var bar = make('div', { class: 'aurora-selection-toolbar', role: 'toolbar', 'aria-label': this.t('groupInline') });
    bar.hidden = true;
    ['bold', 'italic', 'underline', 'link', 'clear'].forEach(function (name) {
      var cmd = self.commands.get(name);
      if (!cmd) return;
      var btn = self._buildControl(cmd);
      if (btn) bar.appendChild(btn);
    });
    this.root.appendChild(bar);
    this._selectionBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._locked || self._readOnly || self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var sel = window.getSelection();
        if (!sel || !sel.rangeCount || sel.getRangeAt(0).collapsed || !self.editable.contains(sel.getRangeAt(0).commonAncestorContainer)) { bar.hidden = true; return; }
        // A touch tap on the bar can collapse the live selection, so the bar acts on the range it
        // was placed over, not on whatever is left when the command runs.
        self._savedRange = sel.getRangeAt(0).cloneRange();
        self._placeFloating(bar, sel.getRangeAt(0).getBoundingClientRect());
      });
    };
    var hide = function () { bar.hidden = true; };
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    });
  };

  /** A caret mini bar for table cells and links, using the commands already registered for both. */
  P._setupContextTools = function () {
    if (this.options.contextualTools === false || !window.matchMedia || !window.matchMedia('(pointer: fine)').matches) return;
    var self = this;
    var bar = make('div', { class: 'aurora-context-tools', role: 'toolbar', 'aria-label': this.t('contextTools') });
    bar.hidden = true;
    this.root.appendChild(bar);
    this._contextBar = bar;
    var frame = 0;
    var place = function () {
      if (self._destroyed || frame) return;
      frame = requestAnimationFrame(function () {
        frame = 0;
        if (self._modals.length || self._openPopover) { bar.hidden = true; return; }
        var context = self._contextAtCaret();
        if (!context) { bar.hidden = true; return; }
        var names = context.type === 'link' ? ['linkEdit', 'unlink']
          : ['tableRowAbove', 'tableRowBelow', 'tableColLeft', 'tableColRight', 'tableRowDelete', 'tableColDelete'];
        var wanted = names.map(function (n) { return self.commands.get(n); }).filter(Boolean);
        if (!wanted.length) { bar.hidden = true; return; }
        if (bar.getAttribute('data-context') !== context.type || bar.children.length !== wanted.length) {
          bar.textContent = '';
          bar.setAttribute('data-context', context.type);
          wanted.forEach(function (cmd) { var btn = self._buildControl(cmd); if (btn) bar.appendChild(btn); });
        }
        // Table actions are drawn as text until their icons arrive; fill them in place.
        if (bar.querySelector('[data-icon-name]')) self._hydrateIcons([bar]);
        var r = context.type === 'link' ? context.node.getBoundingClientRect()
          : (context.node.querySelector('td,th') || context.node).getBoundingClientRect();
        self._placeFloating(bar, r);
      });
    };
    var hide = function () { bar.hidden = true; };
    this._refreshContextBar = place;
    document.addEventListener('selectionchange', place);
    window.addEventListener('scroll', hide, true);
    this.on('destroy', function () {
      document.removeEventListener('selectionchange', place);
      window.removeEventListener('scroll', hide, true);
      if (frame) cancelAnimationFrame(frame);
      if (bar.parentNode) bar.parentNode.removeChild(bar);
      self._refreshContextBar = null;
    });
  };

  /** Wrap clicks on code view for toolbar commands are routed by _runCommand. */
  var _origBind2 = P._bindEvents;
  P._bindEvents = function () {
    _origBind2.call(this);
    this._setupSelectionToolbar();
    this._setupContextTools();
    this._setupIconRecovery();
    // In place before the first card, so the region is not new when the message arrives. The last
    // editor with toasts takes it away again.
    if (this.options.toasts) toastManager(this);
  };
  AuroraDocs.loadCodeMirror = loadCodeMirror;
})(window.AuroraDocs);


