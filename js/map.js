// Map tab: Leaflet (lazy-loaded), nearby stop markers and estimated bus tracking.
import * as api from './api.js';
import { corgiSprite, PROPS, drawSprite } from './sprites.js';

const LEAFLET_JS = [
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
];
const WINNIPEG = [49.8951, -97.1384];

let L = null;
let map = null;
let stopLayer = null;
let placeLayer = null;
let searchMarker = null;
let meMarker = null;
let track = null; // { tripKey, stopNumber, route, variant, timer, line, busMarker }
let hooks = {};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(window.L);
    s.onerror = () => reject(new Error('Failed to load ' + src));
    document.head.appendChild(s);
  });
}

async function loadLeaflet() {
  if (window.L) return window.L;
  for (const src of LEAFLET_JS) {
    try {
      const lib = await loadScript(src);
      if (lib) return lib;
    } catch { /* try next CDN */ }
  }
  throw new Error('Could not load the map library (are you offline?)');
}

function spriteUrl(rows, scale, palette) {
  const c = document.createElement('canvas');
  c.width = rows[0].length * scale;
  c.height = rows.length * scale;
  drawSprite(c.getContext('2d'), rows, 0, 0, scale, palette);
  return c.toDataURL();
}

function pixelIcon(rows, scale = 3) {
  const w = rows[0].length * scale;
  const h = rows.length * scale;
  return L.icon({ iconUrl: spriteUrl(rows, scale), iconSize: [w, h], iconAnchor: [w / 2, h / 2], className: 'pixel-marker' });
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function initMap(h) {
  hooks = h;
  if (map) {
    setTimeout(() => map.invalidateSize(), 50);
    return map;
  }
  L = await loadLeaflet();
  map = L.map('map', { zoomControl: false, attributionControl: true }).setView(WINNIPEG, 15);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  stopLayer = L.layerGroup().addTo(map);
  placeLayer = L.layerGroup().addTo(map);
  let t;
  map.on('moveend', () => {
    clearTimeout(t);
    t = setTimeout(loadStopsInView, 400);
  });
  map.on('popupopen', (e) => {
    const el = e.popup.getElement();
    const stopBtn = el.querySelector('[data-open-stop]');
    if (stopBtn) stopBtn.onclick = () => hooks.openStop(stopBtn.dataset.openStop);
    const routeBtn = el.querySelector('[data-route-to]');
    if (routeBtn && hooks.routeTo) {
      routeBtn.onclick = () => hooks.routeTo(JSON.parse(routeBtn.dataset.routeTo));
    }
  });
  invalidate();
  loadStopsInView();
  return map;
}

async function loadStopsInView() {
  if (!map) return;
  const note = document.getElementById('map-note');
  if (map.getZoom() < 15) {
    note.textContent = 'Zoom in to see stops 🐾';
    note.hidden = false;
    stopLayer.clearLayers();
    return;
  }
  note.hidden = true;
  const c = map.getCenter();
  try {
    const stops = await api.nearbyStops(c.lat, c.lng, 700);
    stopLayer.clearLayers();
    for (const s of stops) {
      if (!isFinite(s.lat)) continue;
      const m = L.marker([s.lat, s.lon], {
        icon: L.divIcon({ className: '', html: '<div class="stop-dot">🐾</div>', iconSize: [18, 18], iconAnchor: [9, 9] }),
      });
      m.bindPopup(`<div>${esc(s.name)}<br><small>#${esc(s.number)} ${esc(s.direction)}</small><br><button class="track-btn" data-open-stop="${esc(s.number)}">🚌 Arrivals</button></div>`);
      stopLayer.addLayer(m);
    }
  } catch (e) {
    note.textContent = e.message;
    note.hidden = false;
  }
}

export function showMe(lat, lon, petStage = 0) {
  if (!map) return;
  const icon = pixelIcon(corgiSprite(Math.min(petStage, 1), 'happy'), petStage ? 2 : 3);
  if (!meMarker) meMarker = L.marker([lat, lon], { icon, zIndexOffset: 1000 }).addTo(map);
  else meMarker.setLatLng([lat, lon]).setIcon(icon);
  meMarker.bindPopup('You & your corgi 🐶');
  map.setView([lat, lon], Math.max(map.getZoom(), 16));
}

/** Estimate the bus's position from the live estimated times at each stop of its trip. */
function estimatePosition(stops) {
  const now = new Date();
  const pts = stops.filter((s) => s.stop && isFinite(s.stop.lat) && s.arrival);
  if (!pts.length) return null;
  if (now <= pts[0].arrival) return { lat: pts[0].stop.lat, lon: pts[0].stop.lon, state: 'starting', near: pts[0].stop, idx: 0 };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ta = (a.estimated || a.arrival).getTime(); // departs a
    const tb = b.arrival.getTime(); // arrives b
    if (now >= a.arrival && now < ta) {
      return { lat: a.stop.lat, lon: a.stop.lon, state: 'at', near: a.stop, idx: i };
    }
    if (now >= ta && now <= tb) {
      const fr = tb === ta ? 0 : (now - ta) / (tb - ta);
      return {
        lat: a.stop.lat + (b.stop.lat - a.stop.lat) * fr,
        lon: a.stop.lon + (b.stop.lon - a.stop.lon) * fr,
        state: 'moving',
        near: fr < 0.5 ? a.stop : b.stop,
        next: b.stop,
        idx: i + fr,
      };
    }
  }
  const last = pts[pts.length - 1];
  return { lat: last.stop.lat, lon: last.stop.lon, state: 'done', near: last.stop, idx: pts.length - 1 };
}

export async function trackBus(info) {
  stopTracking();
  track = { ...info };
  await refreshTrack(true);
  track.timer = setInterval(() => refreshTrack(false), 20000);
}

export function stopTracking() {
  if (!track) return;
  clearInterval(track.timer);
  track.line?.remove();
  track.busMarker?.remove();
  track.myStop?.remove();
  track = null;
  document.getElementById('track-card').hidden = true;
}

async function refreshTrack(fit) {
  if (!track || !map) return;
  const card = document.getElementById('track-card');
  card.hidden = false;
  const r = track.route;
  const badge = `<span class="route-badge sm" style="background:${esc(r.bg)};border-color:${esc(r.border)};color:${esc(r.color)}">${esc(r.label)}</span>`;
  try {
    const trip = await api.tripSchedule(track.tripKey);
    if (!track) return;
    const coords = trip.stops.filter((s) => s.stop && isFinite(s.stop.lat)).map((s) => [s.stop.lat, s.stop.lon]);
    track.line?.remove();
    track.line = L.polyline(coords, { color: r.bg === '#ffffff' ? '#ff8fab' : r.bg, weight: 6, opacity: 0.75, dashArray: '1 10', lineCap: 'round' }).addTo(map);
    const mine = trip.stops.find((s) => s.stop && String(s.stop.number) === String(track.stopNumber));
    if (mine && !track.myStop) {
      track.myStop = L.marker([mine.stop.lat, mine.stop.lon], {
        icon: L.divIcon({ className: '', html: '<div class="stop-dot" style="background:#ffd166;width:24px;height:24px">⭐</div>', iconSize: [24, 24], iconAnchor: [12, 12] }),
      }).addTo(map).bindPopup(esc(mine.stop.name));
    }
    const pos = estimatePosition(trip.stops);
    if (pos) {
      if (!track.busMarker) track.busMarker = L.marker([pos.lat, pos.lon], { icon: pixelIcon(PROPS.bus, 3), zIndexOffset: 900 }).addTo(map);
      else track.busMarker.setLatLng([pos.lat, pos.lon]);
    }
    if (fit && coords.length) map.fitBounds(L.latLngBounds(coords).pad(0.15));

    let where = '';
    if (pos?.state === 'starting') where = `Hasn't started yet – waiting at ${esc(pos.near.name)}`;
    else if (pos?.state === 'done') where = 'Trip finished 🏁';
    else if (pos) where = `Near <b>${esc(pos.near.name)}</b>`;
    let eta = '';
    if (mine) {
      const mins = Math.round((mine.arrival - Date.now()) / 60000);
      eta = mins > 0 ? `Arrives at your stop in <b>${mins} min</b>` : mins > -2 ? '<b>Arriving now!</b> 走って! Run!' : 'Already passed your stop';
    }
    card.innerHTML = `
      <div class="tc-head">${badge}<span>${esc(trip.variant || track.variant || '')}</span><button class="tc-close" id="tc-close">✕</button></div>
      <div>${where}</div><div>${eta}</div>
      <div class="tc-est">≈ Position is estimated from live arrival predictions — Winnipeg Transit doesn't publish GPS locations. Updates every 20s.</div>`;
  } catch (e) {
    card.innerHTML = `<div class="tc-head">${badge}<button class="tc-close" id="tc-close">✕</button></div><div class="error">${esc(e.message)}</div>`;
  }
  document.getElementById('tc-close')?.addEventListener('click', stopTracking);
}

export function showSavedPlaces(dests = []) {
  if (!map || !placeLayer) return;
  placeLayer.clearLayers();
  for (const d of dests) {
    const lat = d.place?.lat, lon = d.place?.lon;
    if (!isFinite(lat) || !isFinite(lon)) continue;
    const m = L.marker([lat, lon], {
      icon: L.divIcon({
        className: '',
        html: `<div class="place-pin">${esc(d.emoji)} ${esc(d.name)}</div>`,
        iconSize: [null, 28],
        iconAnchor: [14, 14],
      }),
      zIndexOffset: 600,
    });
    const payload = esc(JSON.stringify({ ...d.place, name: `${d.emoji} ${d.name}` }));
    m.bindPopup(`<div><b>${esc(d.emoji)} ${esc(d.name)}</b><br><small>${esc(d.place.name || '')}</small><br><button class="track-btn" data-route-to="${payload}">🚌 Route here</button></div>`);
    placeLayer.addLayer(m);
  }
}

export function focusPlace(place) {
  if (!map || !isFinite(place.lat) || !isFinite(place.lon)) return;
  searchMarker?.remove();
  searchMarker = L.marker([place.lat, place.lon], {
    icon: L.divIcon({
      className: '',
      html: `<div class="place-pin" style="background:#ffb7c5">📍 ${esc(place.name)}</div>`,
      iconSize: [null, 28],
      iconAnchor: [14, 14],
    }),
    zIndexOffset: 800,
  }).addTo(map);
  const payload = esc(JSON.stringify(place));
  const btn = place.stopNumber
    ? `<button class="track-btn" data-open-stop="${esc(place.stopNumber)}">🚌 Arrivals</button>`
    : `<button class="track-btn" data-route-to="${payload}">🚌 Route here</button>`;
  searchMarker.bindPopup(`<div><b>${esc(place.name)}</b><br>${btn}</div>`).openPopup();
  map.setView([place.lat, place.lon], 16);
}

export function invalidate() {
  if (!map) return;
  setTimeout(() => map.invalidateSize(), 60);
  setTimeout(() => map.invalidateSize(), 300);
}
