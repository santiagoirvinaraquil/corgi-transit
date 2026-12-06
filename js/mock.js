// Demo-mode fake data shaped like the real Winnipeg Transit v4 JSON responses.
// Used when no API key is set, so you can try the app right away.

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const addMin = (d, m) => new Date(d.getTime() + m * 60000);

const STOPS = [
  { key: 10541, name: 'Portage Avenue at Main Street (Portage & Main)', lat: 49.8957, lon: -97.1386, dir: 'Westbound' },
  { key: 10064, name: 'Graham Avenue at Vaughan Street', lat: 49.8927, lon: -97.1446, dir: 'Eastbound' },
  { key: 10831, name: 'Broadway at Kennedy Street', lat: 49.8889, lon: -97.1459, dir: 'Westbound' },
  { key: 10161, name: 'Osborne Street at River Avenue', lat: 49.8806, lon: -97.1452, dir: 'Southbound' },
  { key: 60105, name: 'University of Manitoba Station', lat: 49.8091, lon: -97.1357, dir: 'Northbound' },
  { key: 10625, name: 'Polo Park Station', lat: 49.8819, lon: -97.2001, dir: 'Eastbound' },
  { key: 10902, name: 'The Forks Market Road', lat: 49.8875, lon: -97.1312, dir: 'Northbound' },
];

const ROUTES = [
  { key: 'BLUE', number: 'BLUE', name: 'Blue', bg: '#1f6fd1', border: '#1f6fd1', color: '#ffffff', dest: ['University of Manitoba', 'Downtown'] },
  { key: 'FX2', number: 'FX2', name: 'Portage', bg: '#e1251b', border: '#e1251b', color: '#ffffff', dest: ['Polo Park', 'Downtown'] },
  { key: 'FX3', number: 'FX3', name: 'Pembina', bg: '#00a651', border: '#00a651', color: '#ffffff', dest: ['St. Norbert', 'Downtown'] },
  { key: 'D12', number: 'D12', name: 'Osborne', bg: '#ffd200', border: '#e0b800', color: '#1a1a1a', dest: ['Osborne Village', 'Graham Ave'] },
  { key: '47', number: '47', name: 'Pembina', bg: '#ffffff', border: '#cccccc', color: '#1a1a1a', dest: ['Fort Richmond', 'City Hall'] },
];

const routeJson = (r) => ({
  key: r.key, number: r.number, name: r.name, 'badge-label': r.number,
  'badge-style': { 'background-color': r.bg, 'border-color': r.border, color: r.color },
});
const stopJson = (s, dist) => ({
  key: s.key, number: s.key, name: s.name, direction: s.dir, side: 'Nearside',
  centre: { geographic: { latitude: String(s.lat), longitude: String(s.lon) } },
  ...(dist != null ? { distances: { direct: dist, walking: Math.round(dist * 1.2) } } : {}),
});

function hash(n) {
  let x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

function haversine(a, b, c, d) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (c - a) * toR, dLon = (d - b) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function schedule(stopKey) {
  const s = STOPS.find((x) => x.key === +stopKey) || STOPS[0];
  const now = new Date();
  const routes = ROUTES.filter((_, i) => hash(s.key + i) > 0.35).slice(0, 3);
  if (!routes.length) routes.push(ROUTES[0]);
  return {
    'stop-schedule': {
      stop: stopJson(s),
      'route-schedules': routes.map((r, ri) => {
        const headway = 6 + Math.floor(hash(s.key * (ri + 3)) * 10);
        const offset = Math.floor((now.getTime() / 60000 + ri * 3) % headway);
        return {
          route: routeJson(r),
          'scheduled-stops': [0, 1, 2].map((i) => {
            const sched = addMin(now, headway - offset + i * headway - 1);
            const delay = Math.round((hash(s.key + ri * 7 + i) - 0.3) * 4);
            const est = addMin(sched, delay);
            return {
              key: `${s.key}-${r.key}-${i}`,
              'trip-key': `${s.key}${ri}${i}`,
              cancelled: 'false',
              times: {
                arrival: { scheduled: iso(sched), estimated: iso(est) },
                departure: { scheduled: iso(sched), estimated: iso(est) },
              },
              variant: { key: `${r.key}-1-A`, name: `${r.dest[i % 2]}` },
              bus: { key: 300 + ri * 10 + i, 'bike-rack': 'true', wifi: i === 0 ? 'true' : 'false' },
            };
          }),
        };
      }),
    },
  };
}

function trip(tripKey) {
  const k = String(tripKey);
  const stopKey = +k.slice(0, 5) || 10541;
  const s = STOPS.find((x) => x.key === stopKey) || STOPS[0];
  const ri = +k[5] || 0;
  const i = +k[6] || 0;
  const now = new Date();
  // Line of 10 stops through the chosen stop; bus currently ~3-4 stops before it.
  const angle = hash(stopKey + ri) * Math.PI * 2;
  const stops = [];
  for (let n = 0; n < 10; n++) {
    const d = (n - 5) * 0.004;
    stops.push({
      stop: stopJson({
        key: n === 5 ? s.key : 20000 + n + ri * 10,
        name: n === 5 ? s.name : `Demo Street at ${['Elm', 'Maple', 'Oak', 'Birch', 'Spruce', '', 'Ash', 'Cedar', 'Pine', 'Willow'][n]} Avenue`,
        lat: s.lat + Math.sin(angle) * d,
        lon: s.lon + Math.cos(angle) * d * 1.5,
        dir: s.dir,
      }),
      cancelled: 'false',
      times: (() => {
        const t = addMin(now, (n - 5) * 2 + 3 + i * 8);
        return { arrival: { scheduled: iso(t), estimated: iso(t) }, departure: { scheduled: iso(t), estimated: iso(t) } };
      })(),
    });
  }
  return { 'trip-schedule': { key: k, variant: { key: 'DEMO', name: ROUTES[ri % ROUTES.length].dest[0] }, 'scheduled-stops': stops } };
}

const PLACES = [
  { type: 'monument', key: 1, name: 'University of Manitoba', lat: 49.8085, lon: -97.1343 },
  { type: 'monument', key: 2, name: 'The Forks', lat: 49.8872, lon: -97.1309 },
  { type: 'monument', key: 3, name: 'Polo Park Shopping Centre', lat: 49.8817, lon: -97.1997 },
  { type: 'monument', key: 4, name: 'Canadian Museum for Human Rights', lat: 49.8908, lon: -97.1310 },
  { type: 'monument', key: 5, name: 'Assiniboine Park Zoo', lat: 49.8703, lon: -97.2378 },
  { type: 'address', key: 6, num: 123, street: 'Main Street', lat: 49.8990, lon: -97.1370 },
  { type: 'intersection', key: '7:1@2', street: 'Portage Avenue', cross: 'Main Street', lat: 49.8955, lon: -97.1384 },
];

function locJson(p) {
  const centre = { geographic: { latitude: String(p.lat), longitude: String(p.lon) } };
  if (p.type === 'monument') return { type: 'monument', key: p.key, name: p.name, address: { centre } };
  if (p.type === 'address') return { type: 'address', key: p.key, 'street-number': p.num, street: { name: p.street }, centre };
  return { type: 'intersection', key: p.key, street: { name: p.street }, 'cross-street': { name: p.cross }, centre };
}

function plans() {
  const now = new Date();
  const mk = (startIn, walk1, wait, ride, walk2, r, from, to) => {
    const t0 = addMin(now, startIn);
    const t1 = addMin(t0, walk1);
    const t2 = addMin(t1, wait);
    const t3 = addMin(t2, ride);
    const t4 = addMin(t3, walk2);
    const seg = (type, a, b, extra = {}) => ({ type, times: { start: iso(a), end: iso(b), durations: { total: Math.round((b - a) / 60000) } }, ...extra });
    return {
      times: { start: iso(t0), end: iso(t4), durations: { total: Math.round((t4 - t0) / 60000), walking: walk1 + walk2, waiting: wait, riding: ride } },
      segments: [
        seg('walk', t0, t1, { from: { origin: {} }, to: { stop: stopJson(from) } }),
        seg('ride', t2, t3, { route: routeJson(r), variant: { name: r.dest[0] } }),
        seg('walk', t3, t4, { from: { stop: stopJson(to) }, to: { destination: {} } }),
      ],
    };
  };
  return {
    plans: [
      mk(1, 4, 3, 22, 5, ROUTES[0], STOPS[1], STOPS[4]),
      mk(6, 6, 2, 27, 3, ROUTES[2], STOPS[2], STOPS[4]),
    ],
  };
}

export async function mock(path, params) {
  await new Promise((r) => setTimeout(r, 250 + Math.random() * 300));
  let m;
  if ((m = path.match(/^stops\/(\d+)\/schedule$/))) return schedule(m[1]);
  if ((m = path.match(/^stops\/(\d+)$/))) {
    const s = STOPS.find((x) => x.key === +m[1]);
    return { stop: s ? stopJson(s) : null };
  }
  if (path === 'stops') {
    const lat = +params.lat, lon = +params.lon;
    let list = STOPS.map((s) => ({ s, d: Math.round(haversine(lat, lon, s.lat, s.lon)) }));
    const near = list.filter((x) => x.d <= +params.distance);
    // Outside Winnipeg? Pretend you're downtown so the demo still shows something.
    if (!near.length) list = STOPS.slice(0, 4).map((s, i) => ({ s, d: 80 + i * 120 }));
    else list = near;
    return { stops: list.map((x) => stopJson(x.s, x.d)) };
  }
  if ((m = path.match(/^stops:(.*)$/))) {
    const q = decodeURIComponent(m[1].replace(/\+/g, ' ')).toLowerCase();
    return { stops: STOPS.filter((s) => s.name.toLowerCase().includes(q) || String(s.key).includes(q)).map((s) => stopJson(s)) };
  }
  if ((m = path.match(/^locations:(.*)$/))) {
    const q = decodeURIComponent(m[1].replace(/\+/g, ' ')).toLowerCase();
    return {
      locations: PLACES.filter((p) => (p.name || `${p.num} ${p.street} ${p.cross || ''}`).toLowerCase().includes(q)).map(locJson),
    };
  }
  if (path === 'trip-planner') return plans();
  if ((m = path.match(/^trips\/(.+)$/))) return trip(m[1]);
  if (path === 'service-advisories') {
    const now = new Date();
    return {
      'service-advisories': [
        { key: 1, priority: 2, title: 'Demo: Detour on Osborne Street', body: 'Due to construction, routes D12 and 47 are detoured via Pembina Highway between River Ave and Corydon Ave. Stops 10161 and 10162 are temporarily closed.', category: 'transit', 'updated-at': iso(addMin(now, -95)) },
        { key: 2, priority: 4, title: 'Demo: Holiday schedule', body: 'Buses will run on a Sunday schedule on statutory holidays. Plan ahead!', category: 'all', 'updated-at': iso(addMin(now, -60 * 26)) },
      ],
    };
  }
  if (path === 'statuses/schedule') return { status: { name: 'schedule', value: 'regular', message: '' } };
  throw new Error('Demo: unknown endpoint ' + path);
}
