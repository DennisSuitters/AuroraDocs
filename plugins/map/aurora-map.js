/* Plugin: OpenStreetMap location picker. A toolbar button opens a dialog where the writer
 * finds a place by name, or clicks the map, or types latitude and longitude. Confirming
 * inserts a static map image at those coordinates, with the OpenStreetMap credit and a link
 * to the location on openstreetmap.org.
 *
 * Tiles come from tile.openstreetmap.org and place search from nominatim.openstreetmap.org.
 * Both are used under the OSMF policies: search is limited to one request per second, the
 * credit is always shown, and the sandbox or page must be able to reach those hosts.
 *
 * The map is drawn from plain tile images with no map library. The static map is inserted
 * as an image, so the saved content does not depend on the live tile server.
 *
 * Options:
 *   zoom:        14            starting zoom (1-18)
 *   width:       480           width of the inserted map in pixels
 *   height:      300           height of the inserted map in pixels
 *   tileUrl:     'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
 *   searchUrl:   'https://nominatim.openstreetmap.org/search'
 *   language:    ''            optional Accept-Language value for place names, e.g. 'de'
 *   searchDelay: 1000          milliseconds between search requests (the policy allows one a second)
 *
 * Public API (editor.getPlugin('map')):
 *   insertMap(lat, lon, opts)  insert a map at the given position without the dialog
 *   search(text)               resolves to [{ name, lat, lon }] (throttled)
 *   tileUrl(lat, lon, zoom)    the static tile URL the map is built from
 *   mapUrl(lat, lon, zoom)     the openstreetmap.org link for a position
 */
(function (AuroraDocs) {
  'use strict';

  var strings = {
    en: {
      mapTitle: 'Insert map', mapInsert: 'Insert map', mapFind: 'Find a place', mapFindBtn: 'Search',
      mapLat: 'Latitude', mapLon: 'Longitude', mapZoom: 'Zoom', mapNone: 'No places found',
      mapHint: 'Click the map to place the marker', mapCredit: '© OpenStreetMap contributors',
      mapBadCoords: 'Enter a latitude between -90 and 90 and a longitude between -180 and 180.',
      mapSearchFailed: 'The place search is unavailable. Enter the coordinates instead.',
      mapTooFast: 'Please wait a moment before searching again.', mapLabel: 'Map', mapCommand: 'Map',
      mapTileLoad: 'Loading map', mapViewLabel: 'Map. Drag to move, scroll or use + and − to zoom.', mapZoomIn: 'Zoom in', mapZoomOut: 'Zoom out'
    },
    de: {
      mapTitle: 'Karte einfügen', mapInsert: 'Karte einfügen', mapFind: 'Ort suchen', mapFindBtn: 'Suchen',
      mapLat: 'Breitengrad', mapLon: 'Längengrad', mapZoom: 'Zoom', mapNone: 'Keine Orte gefunden',
      mapHint: 'Auf die Karte klicken, um die Markierung zu setzen', mapCredit: '© OpenStreetMap-Mitwirkende',
      mapBadCoords: 'Breitengrad zwischen -90 und 90 und Längengrad zwischen -180 und 180 eingeben.',
      mapSearchFailed: 'Die Ortssuche ist nicht verfügbar. Bitte die Koordinaten eingeben.',
      mapTooFast: 'Bitte kurz warten, bevor erneut gesucht wird.', mapLabel: 'Karte', mapCommand: 'Karte',
      mapTileLoad: 'Karte wird geladen', mapViewLabel: 'Karte. Ziehen zum Verschieben, Scrollen oder + und − zum Zoomen.', mapZoomIn: 'Vergrößern', mapZoomOut: 'Verkleinern'
    }
  };

  // Web Mercator (EPSG:3857) maths, as used by OpenStreetMap's slippy tiles.
  function lonToX(lon, z) { return (lon + 180) / 360 * Math.pow(2, z); }
  function latToY(lat, z) {
    var r = lat * Math.PI / 180;
    return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * Math.pow(2, z);
  }
  function validCoords(lat, lon) {
    return isFinite(lat) && isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  }
  function clampZoom(z) { return Math.max(1, Math.min(18, Math.round(Number(z) || 14))); }

  /** Attributes safe to put in a URL or text: numbers only, so no markup can come from a coordinate. */
  function num(v, digits) { return Number(v).toFixed(digits == null ? 6 : digits); }

  AuroraDocs.registerPlugin({
    name: 'map',
    displayName: 'Map',
    strings: strings,
    init: function (ed, opts) {
      var cfg = Object.assign({
        zoom: 14, width: 480, height: 300,
        tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        searchUrl: 'https://nominatim.openstreetmap.org/search',
        language: '', searchDelay: 1000
      }, opts || {});
      var t = function (k, v) { return ed.t(k, v); };

      function tileUrl(lat, lon, zoom) {
        var z = clampZoom(zoom);
        var x = Math.floor(lonToX(lon, z)), y = Math.floor(latToY(lat, z));
        return cfg.tileUrl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
      }
      function mapUrl(lat, lon, zoom) {
        return 'https://www.openstreetmap.org/?mlat=' + num(lat) + '&mlon=' + num(lon) + '#map=' + clampZoom(zoom) + '/' + num(lat) + '/' + num(lon);
      }

      // Search is throttled to the policy's limit: at most one request per cfg.searchDelay.
      var lastSearch = 0;
      function search(text) {
        var q = String(text || '').trim();
        if (!q) return Promise.resolve([]);
        var wait = lastSearch + cfg.searchDelay - Date.now();
        if (wait > 0) return Promise.reject(new Error('throttled'));
        lastSearch = Date.now();
        var url = cfg.searchUrl + '?format=json&limit=6&q=' + encodeURIComponent(q);
        var headers = { Accept: 'application/json' };
        if (cfg.language) headers['Accept-Language'] = cfg.language;
        return fetch(url, { headers: headers, credentials: 'omit' })
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (list) {
            return (Array.isArray(list) ? list : []).map(function (p) {
              return { name: String(p.display_name || '').slice(0, 200), lat: parseFloat(p.lat), lon: parseFloat(p.lon) };
            }).filter(function (p) { return validCoords(p.lat, p.lon) && p.name; });
          });
      }

      /** Builds the static map figure: a grid of tiles, a centre marker and the credit line. */
      function buildFigure(lat, lon, zoom, size) {
        var z = clampZoom(zoom);
        var w = Math.max(120, Math.min(1200, Math.round(size.width || cfg.width)));
        var h = Math.max(90, Math.min(900, Math.round(size.height || cfg.height)));
        var cx = lonToX(lon, z), cy = latToY(lat, z);
        // The tile grid covers the figure, centred on the point.
        var left = cx * 256 - w / 2, top = cy * 256 - h / 2;
        var figure = document.createElement('figure');
        figure.className = 'osm-map';
        var frame = document.createElement('div');
        frame.className = 'osm-map-frame';
        frame.style.width = w + 'px';
        frame.style.height = h + 'px';
        var x0 = Math.floor(left / 256), y0 = Math.floor(top / 256);
        var x1 = Math.floor((left + w) / 256), y1 = Math.floor((top + h) / 256);
        var max = Math.pow(2, z);
        for (var ty = y0; ty <= y1; ty++) {
          for (var tx = x0; tx <= x1; tx++) {
            if (ty < 0 || ty >= max) continue;
            var wrapX = ((tx % max) + max) % max;
            var img = document.createElement('img');
            img.src = cfg.tileUrl.replace('{z}', z).replace('{x}', wrapX).replace('{y}', ty);
            img.alt = '';
            img.width = 256; img.height = 256;
            img.style.left = (tx * 256 - left) + 'px';
            img.style.top = (ty * 256 - top) + 'px';
            img.className = 'osm-map-tile';
            // A tile is part of the map widget, not a picture the writer can resize or rotate.
            img.setAttribute('data-aurora-no-resize', '');
            frame.appendChild(img);
          }
        }
        var pin = document.createElement('span');
        pin.className = 'osm-map-pin';
        pin.setAttribute('aria-hidden', 'true');
        frame.appendChild(pin);
        figure.appendChild(frame);
        var cap = document.createElement('figcaption');
        var link = document.createElement('a');
        link.href = mapUrl(lat, lon, z);
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        link.textContent = t('mapCredit');
        cap.appendChild(link);
        figure.appendChild(cap);
        return figure;
      }

      /**
       * Interactive map view. Drag pans, the mouse wheel and the + / - buttons zoom, and every
       * change rebuilds the tile grid from the new centre and zoom. onChange receives the centre
       * and zoom, so the caller can keep its coordinate fields in step. The saved map is still the
       * static figure from buildFigure; this view is only the editing surface.
       */
      function buildView(lat, lon, zoom, size, onChange) {
        var z = clampZoom(zoom);
        var w = Math.max(120, Math.min(1200, Math.round(size.width || cfg.width)));
        var h = Math.max(90, Math.min(900, Math.round(size.height || cfg.height)));
        var c = { lat: lat, lon: lon, zoom: z };
        var wrap = document.createElement('div');
        wrap.className = 'osm-map-view';
        var frame = document.createElement('div');
        frame.className = 'osm-map-frame osm-map-live';
        frame.style.width = w + 'px';
        frame.style.height = h + 'px';
        frame.tabIndex = 0;
        frame.setAttribute('role', 'application');
        frame.setAttribute('aria-label', t('mapViewLabel'));
        var pin = document.createElement('span');
        pin.className = 'osm-map-pin';
        pin.setAttribute('aria-hidden', 'true');
        frame.appendChild(pin);
        wrap.appendChild(frame);

        var bar = document.createElement('div');
        bar.className = 'osm-map-zoombar';
        var zin = document.createElement('button');
        zin.type = 'button'; zin.className = 'aurora-secondary osm-map-zin';
        zin.textContent = '+'; zin.setAttribute('aria-label', t('mapZoomIn'));
        var zout = document.createElement('button');
        zout.type = 'button'; zout.className = 'aurora-secondary osm-map-zout';
        zout.textContent = '\u2212'; zout.setAttribute('aria-label', t('mapZoomOut'));
        bar.appendChild(zin); bar.appendChild(zout);
        wrap.appendChild(bar);

        function centreXY() { return { x: lonToX(c.lon, c.zoom), y: latToY(c.lat, c.zoom) }; }

        function draw() {
          // Clear only the tiles, keep the pin.
          Array.prototype.slice.call(frame.querySelectorAll('img.osm-map-tile')).forEach(function (n) { n.remove(); });
          var cen = centreXY();
          var left = cen.x * 256 - w / 2, top = cen.y * 256 - h / 2;
          var x0 = Math.floor(left / 256), y0 = Math.floor(top / 256);
          var x1 = Math.floor((left + w) / 256), y1 = Math.floor((top + h) / 256);
          var max = Math.pow(2, c.zoom);
          for (var ty = y0; ty <= y1; ty++) {
            for (var tx = x0; tx <= x1; tx++) {
              if (ty < 0 || ty >= max) continue;
              var wrapX = ((tx % max) + max) % max;
              var img = document.createElement('img');
              img.src = cfg.tileUrl.replace('{z}', c.zoom).replace('{x}', wrapX).replace('{y}', ty);
              img.alt = '';
              img.width = 256; img.height = 256;
              img.className = 'osm-map-tile';
              img.draggable = false;
              img.style.left = (tx * 256 - left) + 'px';
              img.style.top = (ty * 256 - top) + 'px';
              frame.insertBefore(img, pin);
            }
          }
          if (onChange) onChange({ lat: c.lat, lon: c.lon, zoom: c.zoom });
        }

        // Pan by moving the centre in tile-pixel units, then convert back to lat/lon.
        function panBy(dx, dy) {
          var cen = centreXY();
          var x = cen.x - dx / 256, y = cen.y - dy / 256;
          var n = Math.PI - 2 * Math.PI * y / Math.pow(2, c.zoom);
          c.lat = 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
          c.lon = x / Math.pow(2, c.zoom) * 360 - 180;
          c.lat = Math.max(-85, Math.min(85, c.lat));
          c.lon = ((c.lon + 540) % 360) - 180;
          draw();
        }

        function setZoom(z2) {
          var nz = clampZoom(z2);
          if (nz === c.zoom) return;
          c.zoom = nz;
          draw();
        }

        // Drag to pan.
        var drag = null;
        frame.addEventListener('pointerdown', function (e) {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          drag = { x: e.clientX, y: e.clientY };
          frame.classList.add('osm-map-dragging');
          frame.setPointerCapture && frame.setPointerCapture(e.pointerId);
          e.preventDefault();
        });
        frame.addEventListener('pointermove', function (e) {
          if (!drag) return;
          var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
          drag = { x: e.clientX, y: e.clientY };
          panBy(dx, dy);
        });
        function endDrag() { drag = null; frame.classList.remove('osm-map-dragging'); }
        frame.addEventListener('pointerup', endDrag);
        frame.addEventListener('pointercancel', endDrag);

        // Wheel to zoom one level per notch.
        frame.addEventListener('wheel', function (e) {
          e.preventDefault();
          setZoom(c.zoom + (e.deltaY < 0 ? 1 : -1));
        }, { passive: false });

        // Keyboard: arrows pan, + and - zoom.
        frame.addEventListener('keydown', function (e) {
          var step = 64;
          if (e.key === 'ArrowLeft') panBy(step, 0);
          else if (e.key === 'ArrowRight') panBy(-step, 0);
          else if (e.key === 'ArrowUp') panBy(0, step);
          else if (e.key === 'ArrowDown') panBy(0, -step);
          else if (e.key === '+' || e.key === '=') setZoom(c.zoom + 1);
          else if (e.key === '-' || e.key === '_') setZoom(c.zoom - 1);
          else return;
          e.preventDefault();
        });

        zin.addEventListener('click', function () { setZoom(c.zoom + 1); });
        zout.addEventListener('click', function () { setZoom(c.zoom - 1); });

        draw();
        return {
          el: wrap,
          frame: frame,
          centre: function () { return { lat: c.lat, lon: c.lon, zoom: c.zoom }; },
          set: function (lat2, lon2, zoom2) {
            c.lat = lat2; c.lon = lon2; c.zoom = clampZoom(zoom2 || c.zoom); draw();
          }
        };
      }

      /** Inserts the map at a position. Returns the inserted figure. */
      function insertMap(lat, lon, o) {
        o = o || {};
        lat = Number(lat); lon = Number(lon);
        if (!validCoords(lat, lon)) throw new Error('invalid coordinates');
        var fig = buildFigure(lat, lon, o.zoom || cfg.zoom, { width: o.width || cfg.width, height: o.height || cfg.height });
        // Serialise through the sanitiser so the saved markup matches what every other content path produces.
        ed.insertHTML(ed.sanitize(fig.outerHTML));
        return fig;
      }

      ed.registerModal('map', function (api) {
        var state = { lat: 51.5072, lon: -0.1276, zoom: clampZoom(cfg.zoom) };
        var body = api.body;
        body.classList.add('osm-map-dialog');

        var findRow = document.createElement('div');
        findRow.className = 'aurora-field';
        var findLabel = document.createElement('label');
        findLabel.textContent = t('mapFind');
        var findInput = document.createElement('input');
        findInput.type = 'search';
        findInput.id = 'osm-map-find';
        findLabel.htmlFor = findInput.id;
        var findBtn = document.createElement('button');
        findBtn.type = 'button';
        findBtn.className = 'aurora-secondary';
        findBtn.textContent = t('mapFindBtn');
        var findBox = document.createElement('div');
        findBox.className = 'osm-map-find-box';
        findBox.appendChild(findInput);
        findBox.appendChild(findBtn);
        findRow.appendChild(findLabel);
        findRow.appendChild(findBox);
        body.appendChild(findRow);

        var results = document.createElement('ul');
        results.className = 'osm-map-results';
        results.setAttribute('role', 'listbox');
        results.hidden = true;
        body.appendChild(results);

        var preview = document.createElement('div');
        preview.className = 'osm-map-preview';
        preview.setAttribute('role', 'group');
        preview.setAttribute('aria-label', t('mapHint'));
        var hint = document.createElement('p');
        hint.className = 'osm-map-hint';
        hint.textContent = t('mapHint');
        body.appendChild(hint);
        body.appendChild(preview);

        var coords = document.createElement('div');
        coords.className = 'osm-map-coords';
        var latIn = inputRow(coords, t('mapLat'), 'number', state.lat, 'osm-map-lat');
        var lonIn = inputRow(coords, t('mapLon'), 'number', state.lon, 'osm-map-lon');
        var zoomIn = inputRow(coords, t('mapZoom'), 'number', state.zoom, 'osm-map-zoom');
        latIn.min = '-90'; latIn.max = '90'; latIn.step = 'any';
        lonIn.min = '-180'; lonIn.max = '180'; lonIn.step = 'any';
        zoomIn.min = '1'; zoomIn.max = '18'; zoomIn.step = '1';
        body.appendChild(coords);

        var err = document.createElement('p');
        err.className = 'osm-map-error';
        err.setAttribute('role', 'alert');
        body.appendChild(err);

        function inputRow(parent, label, type, value, id) {
          var row = document.createElement('div');
          row.className = 'aurora-field';
          var l = document.createElement('label');
          l.textContent = label;
          var i = document.createElement('input');
          i.type = type; i.value = String(value); i.id = id;
          l.htmlFor = id;
          row.appendChild(l); row.appendChild(i);
          parent.appendChild(row);
          return i;
        }

        var live = null;
        // Keeps the coordinate fields in step with the view. The view calls back on every pan or zoom.
        function syncFields() {
          latIn.value = num(state.lat, 5);
          lonIn.value = num(state.lon, 5);
          zoomIn.value = String(state.zoom);
        }
        function draw() {
          if (!live) {
            preview.textContent = '';
            live = buildView(state.lat, state.lon, state.zoom, { width: 440, height: 260 }, function (c) {
              state.lat = c.lat; state.lon = c.lon; state.zoom = c.zoom;
              syncFields();
            });
            preview.appendChild(live.el);
          } else {
            live.set(state.lat, state.lon, state.zoom);
          }
          syncFields();
        }

        function setPosition(lat, lon, zoom) {
          state.lat = lat; state.lon = lon;
          if (zoom) state.zoom = clampZoom(zoom);
          err.textContent = '';
          draw();
        }

        function fromInputs() {
          var lat = parseFloat(latIn.value), lon = parseFloat(lonIn.value), zoom = parseInt(zoomIn.value, 10);
          if (!validCoords(lat, lon)) { err.textContent = t('mapBadCoords'); return false; }
          state.lat = lat; state.lon = lon; state.zoom = clampZoom(zoom);
          err.textContent = '';
          draw();
          return true;
        }

        function showResults(list) {
          results.textContent = '';
          if (!list.length) {
            var none = document.createElement('li');
            none.className = 'osm-map-none';
            none.textContent = t('mapNone');
            results.appendChild(none);
          } else {
            list.forEach(function (p) {
              var li = document.createElement('li');
              li.setAttribute('role', 'option');
              li.tabIndex = 0;
              li.className = 'osm-map-result';
              li.textContent = p.name;
              var pick = function () { setPosition(p.lat, p.lon, state.zoom); results.hidden = true; };
              li.addEventListener('click', pick);
              li.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pick(); } });
              results.appendChild(li);
            });
          }
          results.hidden = false;
        }

        function runSearch() {
          err.textContent = '';
          search(findInput.value).then(showResults).catch(function (e) {
            if (e && e.message === 'throttled') {
              err.textContent = t('mapTooFast');
            } else if (!findInput.value.trim()) {
              results.hidden = true;
            } else {
              err.textContent = t('mapSearchFailed');
            }
          });
        }

        findBtn.addEventListener('click', runSearch);
        findInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } });

        [latIn, lonIn, zoomIn].forEach(function (i) {
          i.addEventListener('change', fromInputs);
        });

        var cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'aurora-secondary';
        cancel.textContent = ed.t('cancel') || 'Cancel';
        cancel.addEventListener('click', api.close);
        var insert = document.createElement('button');
        insert.type = 'button';
        insert.className = 'aurora-primary';
        insert.textContent = t('mapInsert');
        insert.addEventListener('click', function () {
          if (!fromInputs()) return;
          insertMap(state.lat, state.lon, { zoom: state.zoom });
          api.close();
        });
        api.foot.appendChild(cancel);
        api.foot.appendChild(insert);

        draw();
      });

      ed.addCommand({
        name: 'map', group: 'insert', type: 'button', label: 'mapCommand', icon: 'map',
        run: function () { ed.openModal('map', { title: 'mapTitle' }); }
      });

      return {
        insertMap: insertMap,
        search: search,
        tileUrl: tileUrl,
        mapUrl: mapUrl
      };
    }
  });
})(window.AuroraDocs);
