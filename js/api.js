// Winnipeg Transit Open Data API (v4) client + demo-mode mock data.
// Docs: https://api.winnipegtransit.com/home/api/v4
import { mock } from './mock.js';

const BASE = 'https://api.winnipegtransit.com/v4/';
const cache = new Map(); // url -> { t, data }
let settingsRef = () => ({ apiKey: '', demo: true });

export function configureApi(getSettings) {
  settingsRef = getSettings;
}

export function isDemo() {
  const s = settingsRef();
  return s.demo || !s.apiKey;
}

/** Read a field that may be hyphenated ('route-schedules') or camelCase. */
export function f(obj, key) {
  if (!obj) return undefined;
  if (key in obj) return obj[key];
  const camel = key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  return obj[camel];
}

export const bool = (v) => v === true || v === 'true';

/** API times are Winnipeg local times without offset, e.g. 2026-12-05T20:35:12 */
export function parseTime(s) {
  if (!s) return null;
  const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
}

function wildcard(q) {
  return encodeURIComponent(q.trim()).replace(/%20/g, '+');
}

async function get(path, params = {}, ttlMs = 20000) {
  if (isDemo()) return mock(path, params);
  const { apiKey } = settingsRef();
  const qs = new URLSearchParams({ ...params, 'api-key': apiKey });
  const url = `${BASE}${path}.json?${qs.toString()}`;
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttlMs) return hit.data;
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `Transit API error ${res.status}`;
    if (res.status === 401 || res.status === 403) msg = 'API key was rejected. Check it in Settings.';
    if (res.status === 429) msg = 'Too many requests – wait a minute.';
    throw new Error(msg);
  }
  const data = await res.json();
  cache.set(url, { t: Date.now(), data });
  return data;
}

// ---------- Normalizers ----------
export function normStop(s) {
  if (!s) return null;
  const geo = f(f(s, 'centre') || {}, 'geographic') || {};
  const dist = f(s, 'distances') || {};
  return {
    key: f(s, 'key'),
    number: f(s, 'number') ?? f(s, 'key'),
    name: f(s, 'name') || `Stop ${f(s, 'key')}`,
    direction: f(s, 'direction') || '',
    side: f(s, 'side') || '',
    lat: parseFloat(f(geo, 'latitude')),
    lon: parseFloat(f(geo, 'longitude')),
    distance: dist.walking ?? dist.direct ?? null,
  };
}

export function normRoute(r) {
  if (!r) return { number: '?', label: '?', style: {} };
  const style = f(r, 'badge-style') || {};
  return {
    key: f(r, 'key'),
    number: String(f(r, 'number') ?? f(r, 'key') ?? '?'),
    label: String(f(r, 'badge-label') ?? f(r, 'number') ?? '?'),
    name: f(r, 'name') || '',
    bg: f(style, 'background-color') || '#ffe3ec',
    border: f(style, 'border-color') || '#ffb3c7',
    color: f(style, 'color') || '#5b3a29',
  };
}

function normTimes(t) {
  const arr = f(t, 'arrival') || {};
  const dep = f(t, 'departure') || {};
  const scheduled = parseTime(f(dep, 'scheduled') || f(arr, 'scheduled'));
  const estimated = parseTime(f(dep, 'estimated') || f(arr, 'estimated')) || scheduled;
  const arrEst = parseTime(f(arr, 'estimated') || f(arr, 'scheduled')) || estimated;
  return { scheduled, estimated, arrival: arrEst };
}

// ---------- Endpoints ----------
export async function stopSchedule(stopNumber, maxPerRoute = 4) {
  const data = await get(`stops/${stopNumber}/schedule`, { 'max-results-per-route': maxPerRoute }, 15000);
  const ss = f(data, 'stop-schedule') || {};
  const stop = normStop(f(ss, 'stop'));
  if (!stop) throw new Error('Stop not found.');
  const arrivals = [];
  for (const rs of f(ss, 'route-schedules') || []) {
    const route = normRoute(f(rs, 'route'));
    for (const st of f(rs, 'scheduled-stops') || []) {
      const times = normTimes(f(st, 'times') || {});
      const variant = f(st, 'variant') || {};
      const bus = f(st, 'bus');
      arrivals.push({
        route,
        tripKey: f(st, 'trip-key'),
        cancelled: bool(f(st, 'cancelled')),
        variant: f(variant, 'name') || route.name,
        variantKey: f(variant, 'key'),
        ...times,
        bus: bus ? { key: f(bus, 'key'), bike: bool(f(bus, 'bike-rack')), wifi: bool(f(bus, 'wifi')) } : null,
      });
    }
  }
  arrivals.sort((a, b) => (a.estimated || 0) - (b.estimated || 0));
  return { stop, arrivals };
}

export async function nearbyStops(lat, lon, distance = 500) {
  const data = await get('stops', { lat: lat.toFixed(6), lon: lon.toFixed(6), distance, walking: 'true' }, 60000);
  return (f(data, 'stops') || []).map(normStop).sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9));
}

export async function searchStops(q) {
  if (/^\d{5}$/.test(q.trim())) {
    try {
      const data = await get(`stops/${q.trim()}`, {}, 600000);
      const s = normStop(f(data, 'stop'));
      return s ? [s] : [];
    } catch (e) {
      if (/404/.test(e.message)) return [];
      throw e;
    }
  }
  const data = await get(`stops:${wildcard(q)}`, {}, 600000);
  return (f(data, 'stops') || []).map(normStop);
}

export function normLocation(l) {
  // v4 JSON returns locations with a 'type' field, but be defensive.
  let type = f(l, 'type');
  if (!type) {
    if (f(l, 'street-number') !== undefined) type = 'address';
    else if (f(l, 'cross-street')) type = 'intersection';
    else if (f(l, 'name')) type = 'monument';
  }
  let name = '';
  let geo = f(f(l, 'centre') || {}, 'geographic');
  if (type === 'address') {
    name = `${f(l, 'street-number')} ${f(f(l, 'street') || {}, 'name') || ''}`.trim();
  } else if (type === 'intersection') {
    name = `${f(f(l, 'street') || {}, 'name') || ''} & ${f(f(l, 'cross-street') || {}, 'name') || ''}`;
  } else if (type === 'monument') {
    name = f(l, 'name');
    const addr = f(l, 'address');
    if (!geo && addr) geo = f(f(addr, 'centre') || {}, 'geographic');
  } else if (type === 'point') {
    name = 'Point';
  }
  const plural = { address: 'addresses', intersection: 'intersections', monument: 'monuments' }[type];
  return {
    type,
    key: f(l, 'key'),
    name: name || 'Location',
    ref: plural ? `${plural}/${f(l, 'key')}` : null,
    lat: geo ? parseFloat(f(geo, 'latitude')) : null,
    lon: geo ? parseFloat(f(geo, 'longitude')) : null,
  };
}

export async function searchLocations(q) {
  const data = await get(`locations:${wildcard(q)}`, { 'max-results': 10 }, 600000);
  return (f(data, 'locations') || []).map(normLocation).filter((l) => l.type);
}

/** place: { ref?, lat?, lon? } */
export function placeParam(place) {
  if (place.ref) return place.ref;
  return `geo/${place.lat.toFixed(6)},${place.lon.toFixed(6)}`;
}

export async function planTrip(origin, destination, { date, time, mode } = {}) {
  const params = { origin: placeParam(origin), destination: placeParam(destination) };
  if (date) params.date = date;
  if (time) params.time = time;
  if (mode) params.mode = mode;
  const data = await get('trip-planner', params, 30000);
  return (f(data, 'plans') || []).map((p) => {
    const t = f(p, 'times') || {};
    const dur = f(t, 'durations') || {};
    return {
      start: parseTime(f(t, 'start')),
      end: parseTime(f(t, 'end')),
      total: +(f(dur, 'total') || 0),
      walking: +(f(dur, 'walking') || 0),
      waiting: +(f(dur, 'waiting') || 0),
      riding: +(f(dur, 'riding') || 0),
      segments: (f(p, 'segments') || []).map((s) => {
        const st = f(s, 'times') || {};
        const sd = f(st, 'durations') || {};
        const end = (x) => {
          if (!x) return null;
          if (f(x, 'stop')) return { kind: 'stop', ...normStop(f(x, 'stop')) };
          if (f(x, 'origin')) return { kind: 'origin', name: 'Start' };
          if (f(x, 'destination')) return { kind: 'destination', name: 'Destination' };
          return null;
        };
        return {
          type: f(s, 'type'),
          start: parseTime(f(st, 'start')),
          end: parseTime(f(st, 'end')),
          minutes: +(f(sd, 'total') || f(sd, 'walking') || f(sd, 'riding') || f(sd, 'waiting') || 0),
          route: f(s, 'route') ? normRoute(f(s, 'route')) : null,
          variant: f(f(s, 'variant') || {}, 'name') || '',
          from: end(f(s, 'from')),
          to: end(f(s, 'to')),
        };
      }),
    };
  });
}

export async function advisories() {
  const data = await get('service-advisories', { 'max-age': 14, limit: 30 }, 120000);
  return (f(data, 'service-advisories') || []).map((a) => ({
    key: f(a, 'key'),
    priority: +(f(a, 'priority') || 5),
    title: f(a, 'title') || 'Advisory',
    body: f(a, 'body') || '',
    updated: parseTime(f(a, 'updated-at')),
  })).sort((a, b) => a.priority - b.priority || (b.updated - a.updated));
}

export async function scheduleStatus() {
  try {
    const data = await get('statuses/schedule', {}, 300000);
    const s = f(data, 'status') || data;
    return { value: f(s, 'value') || 'regular', message: f(s, 'message') || '' };
  } catch {
    return { value: 'regular', message: '' };
  }
}

export async function tripSchedule(tripKey) {
  const data = await get(`trips/${tripKey}`, {}, 15000);
  const ts = f(data, 'trip-schedule') || f(data, 'trip') || data;
  const stops = (f(ts, 'scheduled-stops') || []).map((st) => ({
    stop: normStop(f(st, 'stop')),
    cancelled: bool(f(st, 'cancelled')),
    ...normTimes(f(st, 'times') || {}),
  }));
  const variant = f(ts, 'variant') || {};
  return { stops, variant: f(variant, 'name') || '', variantKey: f(variant, 'key') };
}
