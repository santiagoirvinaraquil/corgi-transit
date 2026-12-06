// Corgi Transit – main app: UI wiring for the pet + Winnipeg Transit features.
import * as api from './api.js';
import { Pet, PetScreen, STAGES, levelFromXp, xpForLevel } from './pet.js';
import * as mapMod from './map.js';

// ---------------- Storage ----------------
const SKEY = 'corgi.settings.v1';
const FKEY = 'corgi.favs.v1';
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const firstRun = !localStorage.getItem(SKEY);
const settings = load(SKEY, { apiKey: '', demo: true, sound: true });
const favs = load(FKEY, { stops: [], dests: [] });
const saveSettings = () => localStorage.setItem(SKEY, JSON.stringify(settings));
const saveFavs = () => localStorage.setItem(FKEY, JSON.stringify(favs));
api.configureApi(() => settings);

// ---------------- Helpers ----------------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clock = (d) => (d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
const minsUntil = (d) => Math.round((d - Date.now()) / 60000);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function badge(r, sm = false) {
  return `<span class="route-badge${sm ? ' sm' : ''}" style="background:${esc(r.bg)};border-color:${esc(r.border)};color:${esc(r.color)}">${esc(r.label)}</span>`;
}

function timeCell(a) {
  const m = minsUntil(a.estimated);
  if (a.cancelled) return `<div class="arr-time">✕<small>cancelled</small></div>`;
  if (m <= 0) return `<div class="arr-time due">いま<small>Due</small></div>`;
  if (m < 60) return `<div class="arr-time">${m}<small>min · ${clock(a.estimated)}</small></div>`;
  return `<div class="arr-time">${clock(a.estimated)}<small>scheduled</small></div>`;
}

function delayTag(a) {
  if (!a.scheduled || !a.estimated) return '';
  const d = Math.round((a.estimated - a.scheduled) / 60000);
  if (d >= 2) return `<span class="tag tag-late">${d} min late</span>`;
  if (d <= -2) return `<span class="tag tag-early">${-d} min early</span>`;
  return a.bus ? '<span class="tag tag-live">on time</span>' : '';
}

function arrRow(a, { trackable = false, stopNumber = null } = {}) {
  const extras = [a.bus?.bike ? '🚲' : '', a.bus?.wifi ? '📶' : ''].join('');
  const track = trackable && a.tripKey && !a.cancelled
    ? `<button class="track-btn" data-track="${esc(a.tripKey)}" data-stop="${esc(stopNumber)}">🗾 Track bus</button>` : '';
  return `<div class="arr${a.cancelled ? ' cancelled' : ''}">
    ${badge(a.route)}
    <div><div class="arr-dest">${esc(a.variant)}</div><div class="arr-sub">${delayTag(a)} ${extras}</div>${track}</div>
    ${timeCell(a)}
  </div>`;
}

// ---------------- Toast & sound ----------------
let toastTimer;
function toast(msg, cls = '') {
  const t = $('#toast');
  t.className = 'toast ' + cls;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

let audio;
function beep(kind = 'tap') {
  if (!settings.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const notes = { tap: [880], happy: [660, 880, 1320], sad: [440, 330], level: [523, 659, 784, 1047], checkin: [784, 1047, 1319] }[kind] || [880];
    notes.forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'square';
      o.frequency.value = f;
      g.gain.value = 0.04;
      o.connect(g).connect(audio.destination);
      const t0 = audio.currentTime + i * 0.09;
      o.start(t0);
      g.gain.setValueAtTime(0.04, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);
      o.stop(t0 + 0.09);
    });
  } catch { /* ignore */ }
}

// ---------------- Geolocation ----------------
let lastPos = null;
function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available on this device.'));
    navigator.geolocation.getCurrentPosition(
      (p) => { lastPos = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; resolve(lastPos); },
      (e) => reject(new Error(e.code === 1 ? 'Location permission denied. Enable it in Settings › Privacy › Location Services › Safari Websites.' : 'Could not get your location.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  });
}

// ---------------- Pet ----------------
const pet = new Pet();
const screen = new PetScreen($('#lcd'), pet);
screen.start();

function renderPet() {
  pet.tick();
  const s = pet.s;
  $('#pet-name').textContent = s.name.toUpperCase();
  const lv = pet.level;
  $('#pet-level').textContent = `Lv${lv} ${STAGES[pet.stage].jp}`;
  const setBar = (id, v) => {
    const el = $(id);
    el.style.width = `${Math.round(v)}%`;
    el.className = v < 25 ? 'low' : v < 50 ? 'mid' : '';
  };
  setBar('#bar-full', s.full);
  setBar('#bar-happy', s.happy);
  setBar('#bar-energy', s.energy);
  const a = xpForLevel(lv), b = xpForLevel(lv + 1);
  $('#bar-xp').style.width = `${Math.round(((s.xp - a) / (b - a)) * 100)}%`;
  $('#xp-text').textContent = `${s.xp - a}/${b - a} XP`;
  $('#treat-count').textContent = s.treats;
  const sb = $('#btn-sleep');
  sb.textContent = s.sleeping ? '☀️' : '🌙';
  sb.classList.toggle('awake', s.sleeping);
  sb.setAttribute('aria-label', s.sleeping ? 'Wake up' : 'Sleep');
  renderBubble();
}

function handleResult(res, action) {
  if (!res) return;
  if (res.ok) {
    if (action) screen.doAction(action);
    beep(action === 'checkin' ? 'checkin' : 'happy');
  } else beep('sad');
  if (res.lvl) {
    const stage = STAGES[pet.stage];
    setTimeout(() => {
      beep('level');
      toast(`⭐ LEVEL UP! Lv${res.lvl} ${stage.minLevel === res.lvl ? `→ ${stage.jp} ${stage.name}!` : ''}`, 'levelup');
    }, 900);
  }
  toast(res.msg.replace('Mochi', pet.s.name));
  renderPet();
}

$$('.egg-btn').forEach((b) =>
  b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'feed') handleResult(pet.feed(false), 'eat');
    if (act === 'treat') handleResult(pet.feed(true), 'treat');
    if (act === 'play') handleResult(pet.play(), 'play');
    if (act === 'walk') handleResult(pet.walk(), 'walk');
  }),
);
$('#btn-sleep').addEventListener('click', () => { handleResult(pet.sleep(), null); screen.draw(); });
$('#lcd').addEventListener('click', () => { const r = pet.pet(); if (r.ok) { screen.doAction('pet', 1500); beep('tap'); } renderPet(); });

// ---------------- Favourite stops & bubble ----------------
let favData = {}; // number -> { stop, arrivals, error }
let busAnimFor = null;

function soonest() {
  let best = null;
  for (const fs of favs.stops) {
    const d = favData[fs.number];
    if (!d?.arrivals) continue;
    const a = d.arrivals.find((x) => !x.cancelled && x.estimated - Date.now() > -30000);
    if (a && (!best || a.estimated < best.a.estimated)) best = { a, stop: fs };
  }
  return best;
}

function renderBubble() {
  const s = pet.s;
  const mood = pet.mood();
  const moodLine = {
    sleep: `💤 ${esc(s.name)} is napping…`,
    hungry: 'おなかすいた… I\'m hungry! 🍚',
    tired: 'ねむい… so sleepy 😪',
    sad: 'さみしい… play with me? 🥺',
    great: 'しあわせ! Best day ever ✨',
    ok: '',
  }[mood];
  let busLine = '';
  if (!favs.stops.length) {
    busLine = 'わん! Tap ⭐ on a bus stop and I\'ll watch it for you!';
  } else {
    const b = soonest();
    if (b) {
      const m = minsUntil(b.a.estimated);
      const where = esc(b.stop.nick || b.stop.name);
      const when = m <= 0 ? '<b>now</b>' : `in <b>${m} min</b>`;
      const lead = m <= 2 ? 'いそいで! Hurry!' : m <= 6 ? 'そろそろ! Time to go!' : 'わん!';
      busLine = `${lead} ${badge(b.a.route, true)} to ${esc(b.a.variant)} ${when}<br><small>at ${where}</small>`;
      if (m <= 2 && busAnimFor !== b.a.tripKey && !s.sleeping) {
        busAnimFor = b.a.tripKey;
        screen.doAction('bus', 3500);
      }
    } else {
      busLine = Object.keys(favData).length ? 'No buses soon at your stops 🌙' : 'Checking your stops… 🐾';
    }
  }
  $('#bubble').innerHTML = [busLine, moodLine && `<small>${moodLine}</small>`].filter(Boolean).join('<br>');
}

function renderFavStops() {
  const el = $('#fav-stops');
  if (!favs.stops.length) {
    el.innerHTML = `<div class="card empty"><span class="big">⭐</span>No favourite stops yet.<br>Find one in <b>ちかく Nearby</b> or <b>けいろ › Find a stop</b>, then tap ☆ Save.</div>`;
    return;
  }
  el.innerHTML = favs.stops.map((fs) => {
    const d = favData[fs.number];
    let body = '<div class="loading">よみこみ中</div>';
    if (d?.error) body = `<div class="error">${esc(d.error)}</div>`;
    else if (d?.arrivals) {
      const list = d.arrivals.filter((a) => a.estimated - Date.now() > -60000).slice(0, 3);
      body = list.length ? list.map((a) => arrRow(a)).join('') : '<div class="empty">No buses in the next 2 hours 🌙</div>';
    }
    return `<div class="card stop-card" data-stop="${esc(fs.number)}">
      <div class="stop-card-head"><div><div class="stop-name">${esc(fs.nick || fs.name)}</div><div class="stop-meta">${esc(fs.direction || '')}</div></div><span class="stop-num">#${esc(fs.number)}</span></div>
      <div class="arrivals">${body}</div></div>`;
  }).join('');
}

async function refreshFavs() {
  await Promise.all(favs.stops.slice(0, 8).map(async (fs) => {
    try {
      const r = await api.stopSchedule(fs.number, 3);
      favData[fs.number] = { arrivals: r.arrivals };
    } catch (e) {
      favData[fs.number] = { ...(favData[fs.number] || {}), error: e.message };
    }
  }));
  renderFavStops();
  renderBubble();
}

$('#fav-stops').addEventListener('click', (e) => {
  const card = e.target.closest('[data-stop]');
  if (card) openStop(card.dataset.stop);
});
$('#btn-refresh').addEventListener('click', () => { beep(); refreshFavs(); toast('↻ Updated'); });

function isFav(number) { return favs.stops.some((s) => String(s.number) === String(number)); }
function toggleFav(stop) {
  if (isFav(stop.number)) {
    favs.stops = favs.stops.filter((s) => String(s.number) !== String(stop.number));
    toast('Removed from favourites');
  } else {
    favs.stops.push({ number: stop.number, name: stop.name, direction: stop.direction });
    toast('⭐ Saved! ' + pet.s.name + ' will watch this stop.');
    beep('happy');
  }
  saveFavs();
  refreshFavs();
}

// ---------------- Destinations ----------------
let editDests = false;
function renderDests() {
  const el = $('#fav-dests');
  el.innerHTML = favs.dests.map((d, i) =>
    `<button class="chip" data-dest="${i}">${esc(d.emoji)} ${esc(d.name)}${editDests ? '<span class="x">✕</span>' : ''}</button>`,
  ).join('') + `<button class="chip add" id="add-dest">＋ Add place</button>`;
  $('#btn-edit-dests').textContent = editDests ? 'Done' : 'Edit';
  $('#btn-edit-dests').hidden = !favs.dests.length;
}
$('#fav-dests').addEventListener('click', (e) => {
  if (e.target.closest('#add-dest')) return openPlacePicker('save');
  const chip = e.target.closest('[data-dest]');
  if (!chip) return;
  const d = favs.dests[+chip.dataset.dest];
  if (editDests) {
    favs.dests.splice(+chip.dataset.dest, 1);
    saveFavs();
    renderDests();
    return;
  }
  beep();
  plan.from = { current: true, name: '📍 Current location' };
  plan.to = { ...d.place, name: `${d.emoji} ${d.name}` };
  renderPlanFields();
  switchView('go');
  setSeg('plan');
  runPlan();
});
$('#btn-edit-dests').addEventListener('click', () => { editDests = !editDests; renderDests(); });

// ---------------- Stop sheet ----------------
let sheetTimer = null;
function openSheet(html) {
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  $('#sheet-backdrop').hidden = false;
  $('#sheet').scrollTop = 0;
}
function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet-backdrop').hidden = true;
  clearInterval(sheetTimer);
  sheetTimer = null;
}
$('#sheet-backdrop').addEventListener('click', closeSheet);

async function openStop(number) {
  clearInterval(sheetTimer);
  openSheet('<div class="loading">よみこみ中</div>');
  const render = async () => {
    try {
      const { stop, arrivals } = await api.stopSchedule(number, 4);
      if ($('#sheet').hidden) return;
      const fav = isFav(stop.number);
      $('#sheet-body').innerHTML = `
        <div class="sheet-head">
          <div><h2>${esc(stop.name)}</h2><div class="stop-meta"><span class="stop-num">#${esc(stop.number)}</span> ${esc(stop.direction)} ${esc(stop.side)}</div></div>
          <button class="fav-btn${fav ? ' on' : ''}" id="sheet-fav">${fav ? '★ Saved' : '☆ Save'}</button>
        </div>
        <div class="arrivals">${arrivals.length ? arrivals.map((a) => arrRow(a, { trackable: true, stopNumber: stop.number })).join('') : '<div class="empty">No buses in the next 2 hours 🌙</div>'}</div>
        <p class="small">Live times update every 20 seconds. 🚲 bike rack · 📶 wifi</p>
        <button class="big-btn ghost sm" id="sheet-close">Close</button>`;
      $('#sheet-fav').onclick = () => { toggleFav(stop); render(); };
      $('#sheet-close').onclick = closeSheet;
      favData[stop.number] = { arrivals };
    } catch (e) {
      $('#sheet-body').innerHTML = `<div class="error">${esc(e.message)}</div><button class="big-btn ghost sm" id="sheet-close">Close</button>`;
      $('#sheet-close').onclick = closeSheet;
    }
  };
  await render();
  sheetTimer = setInterval(render, 20000);
}

// Track buttons anywhere
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-track]');
  if (!b) return;
  e.stopPropagation();
  const number = b.dataset.stop;
  const tripKey = b.dataset.track;
  const d = favData[number];
  const a = d?.arrivals?.find((x) => String(x.tripKey) === String(tripKey));
  closeSheet();
  switchView('map');
  await mapReady();
  mapMod.trackBus({ tripKey, stopNumber: number, route: a?.route || { label: '?', bg: '#ffb7c5', border: '#5b3a29', color: '#5b3a29' }, variant: a?.variant });
});

// ---------------- Nearby & check-in ----------------
let nearbyLoaded = false;
async function loadNearby(overridePos = null) {
  const list = $('#nearby-list');
  const btn = $('#btn-locate');
  btn.disabled = true;
  btn.textContent = '📍 Finding you…';
  list.innerHTML = '<div class="loading">さがしています</div>';
  try {
    const pos = overridePos || await locate();
    const stops = (await api.nearbyStops(pos.lat, pos.lon, 600)).slice(0, 8);
    nearbyLoaded = true;
    $('#nearby-hint').hidden = true;
    if (!stops.length) {
      list.innerHTML = '<div class="card empty"><span class="big">🐾</span>No stops within 600 m. Try the trip planner!</div>';
      $('#checkin-card').hidden = true;
      return;
    }
    renderCheckin(stops[0], pos);
    list.innerHTML = stops.map((s) => `
      <div class="card stop-card" data-stop="${esc(s.number)}">
        <div class="stop-card-head"><div><div class="stop-name">${isFav(s.number) ? '⭐ ' : ''}${esc(s.name)}</div>
        <div class="stop-meta">${s.distance != null ? `${Math.round(s.distance)} m · ~${Math.max(1, Math.round(s.distance / 80))} min walk · ` : ''}${esc(s.direction)}</div></div>
        <span class="stop-num">#${esc(s.number)}</span></div>
        <div class="arrivals" data-arr="${esc(s.number)}"><div class="loading">よみこみ中</div></div>
      </div>`).join('');
    // Load arrivals for each nearby stop (staggered to be gentle on the API limit).
    stops.forEach((s, i) => setTimeout(async () => {
      const box = list.querySelector(`[data-arr="${s.number}"]`);
      try {
        const r = await api.stopSchedule(s.number, 2);
        favData[s.number] = favData[s.number] || { arrivals: r.arrivals };
        const next = r.arrivals.filter((a) => a.estimated - Date.now() > -60000).slice(0, 2);
        if (box) box.innerHTML = next.length ? next.map((a) => arrRow(a)).join('') : '<div class="small">No buses soon</div>';
      } catch (e) {
        if (box) box.innerHTML = `<div class="error">${esc(e.message)}</div>`;
      }
    }, i * 150));
  } catch (e) {
    list.innerHTML = `<div class="card error">${esc(e.message)}${api.isDemo() ? '<button class="big-btn sm mint" id="btn-demo-loc">🐶 Try demo at Portage & Main</button>' : ''}</div>`;
    $('#btn-demo-loc')?.addEventListener('click', () => loadNearby({ lat: 49.8957, lon: -97.1386, acc: 20, t: Date.now() }));
  } finally {
    btn.disabled = false;
    btn.textContent = '📍 Refresh nearby stops';
  }
}

function renderCheckin(stop, pos) {
  const card = $('#checkin-card');
  const close = stop.distance != null && stop.distance <= 200 && (api.isDemo() || pos.acc <= 350);
  if (!close) { card.hidden = true; return; }
  card.hidden = false;
  card.innerHTML = `
    <div class="ci-title">チェックイン ✨</div>
    <div class="ci-stop">You're at ${esc(stop.name)}</div>
    <div class="small">Check in when you catch a bus, then again where you get off for a <b>Ride Complete</b> bonus!</div>
    <button class="big-btn mint" id="btn-checkin">🐾 Check in · +2 🦴</button>`;
  $('#btn-checkin').onclick = () => {
    const r = pet.checkIn(stop);
    handleResult(r, r.ok ? 'checkin' : null);
    if (r.ok) card.hidden = true;
  };
}

$('#btn-locate').addEventListener('click', () => { beep(); loadNearby(); });
$('#nearby-list').addEventListener('click', (e) => {
  if (e.target.closest('[data-track]')) return;
  const card = e.target.closest('[data-stop]');
  if (card) openStop(card.dataset.stop);
});

// ---------------- Trip planner ----------------
const plan = { from: { current: true, name: '📍 Current location' }, to: null };
function renderPlanFields() {
  $('#from-value').textContent = plan.from?.name || 'Choose start…';
  $('#to-value').textContent = plan.to?.name || 'Choose destination…';
}
$('#from-field').addEventListener('click', () => openPlacePicker('from'));
$('#to-field').addEventListener('click', () => openPlacePicker('to'));
$('#btn-swap').addEventListener('click', () => {
  [plan.from, plan.to] = [plan.to || { current: true, name: '📍 Current location' }, plan.from];
  renderPlanFields();
  beep();
});
$('#time-mode').addEventListener('change', (e) => {
  const ti = $('#time-input');
  ti.hidden = e.target.value === 'now';
  if (!ti.value) {
    const d = new Date(Date.now() + 15 * 60000);
    ti.value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
});
$('#btn-plan').addEventListener('click', () => { beep(); runPlan(); });

async function resolvePlace(p) {
  if (p.current) {
    const pos = await locate();
    return { lat: pos.lat, lon: pos.lon };
  }
  return p;
}

async function runPlan() {
  const out = $('#plan-results');
  if (!plan.to) { openPlacePicker('to'); return; }
  out.innerHTML = '<div class="loading">ルートをさがしています</div>';
  try {
    const [o, d] = await Promise.all([resolvePlace(plan.from), resolvePlace(plan.to)]);
    const mode = $('#time-mode').value;
    const opts = mode === 'now' ? {} : { mode, time: $('#time-input').value };
    const plans = await api.planTrip(o, d, opts);
    pet.addXp(1, true);
    if (!plans.length) { out.innerHTML = '<div class="card empty"><span class="big">🤔</span>No trips found. Try a different time or place.</div>'; return; }
    out.innerHTML = plans.map((p, i) => planCard(p, i)).join('');
  } catch (e) {
    out.innerHTML = `<div class="card error">${esc(e.message)}</div>`;
  }
}

function planCard(p, i) {
  const flow = p.segments.map((s) => {
    if (s.type === 'walk') return `<span>🚶${s.minutes || ''}</span>`;
    if (s.type === 'ride' && s.route) return badge(s.route, true);
    if (s.type === 'transfer') return '<span>🔁</span>';
    return '';
  }).filter(Boolean).join('<span class="arrow">›</span>');
  const steps = p.segments.map((s, idx) => {
    let text = '';
    if (s.type === 'walk') {
      const to = s.to?.kind === 'stop' ? `to <b>${esc(s.to.name)}</b> <span class="stop-num">#${esc(s.to.number)}</span>` : 'to your destination 🏁';
      text = `🚶 Walk ${s.minutes} min ${to}`;
    } else if (s.type === 'ride') {
      const next = p.segments[idx + 1];
      const off = next?.from?.kind === 'stop' ? ` · get off at <b>${esc(next.from.name)}</b>` : '';
      text = `${s.route ? badge(s.route, true) : '🚌'} Ride towards <b>${esc(s.variant)}</b> for ${s.minutes} min${off}`;
    } else if (s.type === 'transfer') {
      text = `🔁 Transfer${s.to?.name ? ` to <b>${esc(s.to.name)}</b>` : ''} (${s.minutes} min)`;
    }
    return `<li><span class="st-time">${clock(s.start)}</span><span>${text}</span></li>`;
  }).join('');
  const leaveIn = minsUntil(p.start);
  return `<div class="card plan-card" data-plan="${i}">
    <div class="plan-top"><span class="plan-times">${clock(p.start)} → ${clock(p.end)}</span><span class="plan-dur">${p.total} min</span></div>
    <div class="plan-flow">${flow}</div>
    <div class="plan-sub">${leaveIn > 0 ? `Leave in ${leaveIn} min` : 'Leave now'} · 🚶 ${p.walking} min walking${p.waiting ? ` · ⏳ ${p.waiting} min waiting` : ''}</div>
    <ul class="plan-steps" ${i === 0 ? '' : 'hidden'}>${steps}</ul>
  </div>`;
}
$('#plan-results').addEventListener('click', (e) => {
  const card = e.target.closest('[data-plan]');
  if (card) { const ul = card.querySelector('.plan-steps'); ul.hidden = !ul.hidden; }
});

// ---------------- Place picker sheet ----------------
const EMOJIS = ['🏠', '🎓', '💼', '🛒', '☕', '🏥', '🏋️', '❤️', '🌳', '🍣', '⭐'];
function openPlacePicker(mode) {
  const title = { from: 'Start from', to: 'Where to?', save: 'Add a favourite place' }[mode];
  openSheet(`
    <h2>${title}</h2>
    <div class="form-row"><input type="search" id="pp-q" placeholder="Search address, place or intersection" autocomplete="off" enterkeyhint="search" /></div>
    <div class="list" id="pp-quick"></div>
    <div class="list" id="pp-results" style="margin-top:10px"></div>
    <div id="pp-save" hidden></div>`);
  const quick = $('#pp-quick');
  if (mode !== 'save') {
    quick.innerHTML = `<button class="result-row" data-current="1"><span><div class="rr-main">📍 Current location</div></span></button>` +
      favs.dests.map((d, i) => `<button class="result-row" data-fd="${i}"><span><div class="rr-main">${esc(d.emoji)} ${esc(d.name)}</div></span></button>`).join('');
  } else {
    quick.innerHTML = '<p class="small">Search for your home, school (e.g. "University of Manitoba"), work… Exact home address is stored only on this phone.</p>';
  }
  const choose = (place) => {
    if (mode === 'save') return showSaveForm(place);
    plan[mode] = place;
    renderPlanFields();
    closeSheet();
    if (plan.to && mode === 'to') runPlan();
  };
  quick.addEventListener('click', (e) => {
    if (e.target.closest('[data-current]')) choose({ current: true, name: '📍 Current location' });
    const fd = e.target.closest('[data-fd]');
    if (fd) { const d = favs.dests[+fd.dataset.fd]; choose({ ...d.place, name: `${d.emoji} ${d.name}` }); }
  });
  let results = [];
  const search = debounce(async (q) => {
    const box = $('#pp-results');
    if (!box) return;
    if (q.trim().length < 2) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="loading">けんさく中</div>';
    try {
      results = await api.searchLocations(q);
      box.innerHTML = results.length ? results.map((l, i) => `
        <div class="result-row" data-loc="${i}">
          <span><div class="rr-main">${{ monument: '🏛️', address: '🏠', intersection: '✚' }[l.type] || '📍'} ${esc(l.name)}</div><div class="rr-sub">${esc(l.type)}</div></span>
          ${mode !== 'save' ? `<button class="star-btn" data-save="${i}" aria-label="Save as favourite">☆</button>` : ''}
        </div>`).join('') : '<div class="empty">No matches. Try fewer words, like "osborne" or "414 main".</div>';
    } catch (e) {
      box.innerHTML = `<div class="error">${esc(e.message)}</div>`;
    }
  }, 350);
  $('#pp-q').addEventListener('input', (e) => search(e.target.value));
  $('#pp-results').addEventListener('click', (e) => {
    const sv = e.target.closest('[data-save]');
    if (sv) { e.stopPropagation(); return showSaveForm(results[+sv.dataset.save]); }
    const row = e.target.closest('[data-loc]');
    if (row) choose(results[+row.dataset.loc]);
  });
  setTimeout(() => $('#pp-q')?.focus(), 300);
}

function showSaveForm(place) {
  const box = $('#pp-save');
  $('#pp-results').innerHTML = '';
  $('#pp-quick').innerHTML = '';
  box.hidden = false;
  let emoji = /univ|college|school/i.test(place.name) ? '🎓' : '🏠';
  box.innerHTML = `
    <div class="card">
      <div class="small">Saving: <b>${esc(place.name)}</b></div>
      <div class="form-row"><label>Name</label><input type="text" id="sv-name" value="${esc(/univ/i.test(place.name) ? 'U of M' : place.name)}" maxlength="24" /></div>
      <div class="form-row"><label>Icon</label><div class="emoji-pick">${EMOJIS.map((e) => `<button data-e="${e}" class="${e === emoji ? 'on' : ''}">${e}</button>`).join('')}</div></div>
      <button class="big-btn" id="sv-go">⭐ Save place</button>
    </div>`;
  box.querySelector('.emoji-pick').addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]');
    if (!b) return;
    emoji = b.dataset.e;
    $$('.emoji-pick button', box).forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#sv-go').onclick = () => {
    const name = $('#sv-name').value.trim() || place.name;
    favs.dests.push({ name, emoji, place: { ref: place.ref, lat: place.lat, lon: place.lon, name: place.name } });
    saveFavs();
    renderDests();
    closeSheet();
    beep('happy');
    toast(`${emoji} ${name} saved!`);
  };
}

// ---------------- Stop search ----------------
function setSeg(seg) {
  $$('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.seg === seg));
  $('#seg-plan').hidden = seg !== 'plan';
  $('#seg-find').hidden = seg !== 'find';
}
$$('.seg-btn').forEach((b) => b.addEventListener('click', () => { beep(); setSeg(b.dataset.seg); }));
$('#stop-search').addEventListener('input', debounce(async (e) => {
  const q = e.target.value;
  const box = $('#stop-results');
  if (q.trim().length < 2) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="loading">けんさく中</div>';
  try {
    const stops = await api.searchStops(q);
    box.innerHTML = stops.length ? stops.slice(0, 40).map((s) => `
      <button class="result-row" data-stop="${esc(s.number)}">
        <span><div class="rr-main">${isFav(s.number) ? '⭐ ' : ''}${esc(s.name)}</div><div class="rr-sub">${esc(s.direction)}</div></span>
        <span class="stop-num">#${esc(s.number)}</span>
      </button>`).join('') : '<div class="empty">No stops found 🐾</div>';
  } catch (err) {
    box.innerHTML = `<div class="error">${esc(err.message)}</div>`;
  }
}, 350));
$('#stop-results').addEventListener('click', (e) => {
  const r = e.target.closest('[data-stop]');
  if (r) openStop(r.dataset.stop);
});

// ---------------- Alerts ----------------
async function loadAlerts(render = true) {
  try {
    const [list, status] = await Promise.all([api.advisories(), api.scheduleStatus()]);
    const urgent = list.filter((a) => a.priority <= 2).length;
    const b = $('#alert-badge');
    b.hidden = !urgent;
    b.textContent = urgent;
    const banner = $('#status-banner');
    if (status.value && status.value !== 'regular') {
      banner.hidden = false;
      banner.textContent = `⚠️ ${status.message || 'Winnipeg Transit is running a modified schedule.'}`;
    } else banner.hidden = true;
    if (!render) return;
    $('#alerts-list').innerHTML = list.length ? list.map((a) => `
      <div class="card alert-card p${a.priority}">
        <h3>${a.priority <= 2 ? '⚠️ ' : 'ℹ️ '}${esc(a.title)}</h3>
        <div class="al-body">${esc(a.body.replace(/<[^>]+>/g, ''))}</div>
        <div class="al-meta">${a.updated ? `Updated ${a.updated.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''}</div>
      </div>`).join('') : '<div class="card empty"><span class="big">🌸</span>No service alerts. Smooth riding!</div>';
  } catch (e) {
    if (render) $('#alerts-list').innerHTML = `<div class="card error">${esc(e.message)}</div>`;
  }
}

// ---------------- Map ----------------
let mapPromise = null;
let mapAutoLocated = false;
function mapReady() {
  if (!mapPromise) {
    mapPromise = mapMod.initMap({
      openStop: (n) => openStop(n),
      routeTo: (place) => {
        plan.from = { current: true, name: '📍 Current location' };
        plan.to = place;
        renderPlanFields();
        switchView('go');
        setSeg('plan');
        runPlan();
      },
    }).catch((e) => {
      mapPromise = null;
      $('#map-note').textContent = e.message;
      $('#map-note').hidden = false;
      throw e;
    });
  } else mapMod.invalidate();
  return mapPromise;
}

$('#btn-map-me').addEventListener('click', async () => {
  try {
    await mapReady();
    const p = await locate();
    mapMod.showMe(p.lat, p.lon, pet.stage);
  } catch (e) { toast(e.message); }
});

// Search locations or stops directly on the map
let mapSearchItems = [];
$('#map-search').addEventListener('input', debounce(async (e) => {
  const q = e.target.value.trim();
  const box = $('#map-search-results');
  if (q.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = '<div class="loading">けんさく中</div>';
  try {
    const [locs, stops] = await Promise.all([
      api.searchLocations(q).catch(() => []),
      api.searchStops(q).catch(() => []),
    ]);
    mapSearchItems = [
      ...locs.filter((l) => isFinite(l.lat) && isFinite(l.lon)).slice(0, 5).map((l) => ({
        name: l.name, sub: l.type, lat: l.lat, lon: l.lon, ref: l.ref,
      })),
      ...stops.filter((s) => isFinite(s.lat) && isFinite(s.lon)).slice(0, 5).map((s) => ({
        name: s.name, sub: `Stop #${s.number} · ${s.direction}`, lat: s.lat, lon: s.lon, stopNumber: s.number,
      })),
    ];
    box.innerHTML = mapSearchItems.length
      ? mapSearchItems.map((it, i) => `<button data-ms="${i}">${it.stopNumber ? '🚌' : '📍'} ${esc(it.name)}<small>${esc(it.sub)}</small></button>`).join('')
      : '<div class="small" style="padding:10px">No matches found 🐾</div>';
  } catch (err) {
    box.innerHTML = `<div class="error">${esc(err.message)}</div>`;
  }
}, 350));

$('#map-search-results').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ms]');
  if (!b) return;
  const it = mapSearchItems[+b.dataset.ms];
  $('#map-search-results').hidden = true;
  $('#map-search').value = it.name;
  await mapReady();
  mapMod.focusPlace(it);
});

// ---------------- Tabs ----------------
let currentView = 'home';
function switchView(v) {
  currentView = v;
  $$('.view').forEach((el) => el.classList.toggle('active', el.id === `view-${v}`));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.view === v));
  if (v === 'map') {
    mapReady().then(async () => {
      mapMod.showSavedPlaces(favs.dests);
      if (lastPos) {
        mapMod.showMe(lastPos.lat, lastPos.lon, pet.stage);
      } else if (!mapAutoLocated) {
        mapAutoLocated = true;
        try {
          const p = await locate();
          mapMod.showMe(p.lat, p.lon, pet.stage);
        } catch { /* stay on Winnipeg if GPS is denied */ }
      }
    }).catch(() => {});
  }
  if (v === 'alerts') { $('#alerts-list').innerHTML = '<div class="loading">よみこみ中</div>'; loadAlerts(true); }
  if (v === 'nearby' && nearbyLoaded) loadNearby();
  if (v === 'home') { renderPet(); refreshFavs(); }
}
$$('.tab').forEach((t) => t.addEventListener('click', () => { beep(); switchView(t.dataset.view); }));

// ---------------- Settings & onboarding ----------------
function renderModeUi() {
  const demo = api.isDemo();
  $('#demo-pill').hidden = !demo;
  const card = $('#setup-card');
  if (!settings.apiKey) {
    card.hidden = false;
    card.innerHTML = `<h3>🐶 Demo mode</h3>Bus times shown are <b>pretend</b>. For real live Winnipeg Transit times, get a free API key at
      <a href="https://api.winnipegtransit.com/home/users/new" target="_blank" rel="noopener">api.winnipegtransit.com</a> and paste it in Settings.
      <button class="big-btn sm" id="setup-open">⚙️ Open settings</button>`;
    $('#setup-open').onclick = openSettings;
  } else card.hidden = true;
}

function openSettings() {
  openSheet(`
    <h2>⚙️ せってい Settings</h2>
    <div class="form-row"><label>Corgi's name</label><input type="text" id="st-name" maxlength="12" value="${esc(pet.s.name)}" /></div>
    <div class="form-row">
      <label>Winnipeg Transit API key</label>
      <input type="password" id="st-key" value="${esc(settings.apiKey)}" placeholder="Paste your key" autocomplete="off" autocapitalize="off" spellcheck="false" />
      <div class="help">Free at <a href="https://api.winnipegtransit.com/home/users/new" target="_blank" rel="noopener">api.winnipegtransit.com</a> → Sign up → your key is shown on your account page. It's saved only on this phone.</div>
      <button class="big-btn sm ghost" id="st-test">🔌 Test key</button>
    </div>
    <label class="toggle-row">Demo mode (pretend buses)<input type="checkbox" id="st-demo" ${settings.demo ? 'checked' : ''} /></label>
    <label class="toggle-row">8-bit sounds<input type="checkbox" id="st-sound" ${settings.sound ? 'checked' : ''} /></label>
    <button class="big-btn" id="st-save">Save</button>
    <div class="card" style="margin-top:16px">
      <div class="small">
        <b>${esc(pet.s.name)}</b> · Lv${pet.level} ${STAGES[pet.stage].jp} ${STAGES[pet.stage].name} · ${pet.ageDays} days old · ${pet.s.rides} rides · ${pet.s.streak}-day streak 🔥<br>
        Growth: こいぬ Puppy → Lv4 わんこ Doggo → Lv10 おしゃれ Stylish → Lv20 えきちょう Station Master 🚉
      </div>
      <button class="big-btn sm ghost" id="st-reset">Reset corgi (start over)</button>
    </div>
    <p class="small">Transit data © Winnipeg Transit Open Data. Map © OpenStreetMap. Not an official Winnipeg Transit app.</p>`);
  $('#st-test').onclick = async () => {
    const key = $('#st-key').value.trim();
    if (!key) return toast('Paste a key first');
    toast('Testing…');
    try {
      const r = await fetch(`https://api.winnipegtransit.com/v4/statuses/schedule.json?api-key=${encodeURIComponent(key)}`);
      toast(r.ok ? '✅ Key works! わん!' : `❌ Key rejected (${r.status})`);
    } catch { toast('❌ Could not reach Winnipeg Transit'); }
  };
  $('#st-reset').onclick = () => {
    if (confirm(`Start over with a new puppy? ${pet.s.name}'s level and treats will reset.`)) { pet.reset(); renderPet(); closeSheet(); }
  };
  $('#st-save').onclick = () => {
    const hadKey = settings.apiKey;
    settings.apiKey = $('#st-key').value.trim();
    settings.demo = $('#st-demo').checked;
    if (settings.apiKey && !hadKey) settings.demo = false; // new key → go live
    if (!settings.apiKey) settings.demo = true;
    settings.sound = $('#st-sound').checked;
    pet.s.name = $('#st-name').value.trim() || 'Mochi';
    pet.save();
    saveSettings();
    favData = {};
    closeSheet();
    renderModeUi();
    renderPet();
    refreshFavs();
    loadAlerts(currentView === 'alerts');
    toast(api.isDemo() ? 'Saved · demo mode' : 'Saved · live Winnipeg Transit data 🚌');
  };
}
$('#btn-settings').addEventListener('click', () => { beep(); openSettings(); });

function onboarding() {
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  openSheet(`
    <h2>はじめまして! 🐶</h2>
    <p>This is your new corgi. Keep it fed and happy, and it'll watch your bus stops for you. Ride transit and check in at stops to earn treats 🦴 and help it grow up — all the way to <b>えきちょう Station Master</b>!</p>
    <div class="form-row"><label>Name your corgi</label><input type="text" id="ob-name" maxlength="12" value="Mochi" /></div>
    ${standalone ? '' : `<div class="card small">📲 <b>Install on iPhone:</b> tap the Share button <b>⬆️</b> in Safari, then <b>"Add to Home Screen"</b>. It'll open full-screen like a real app.</div>`}
    <button class="big-btn" id="ob-go">よろしく! Let's go</button>`);
  $('#ob-go').onclick = () => {
    pet.s.name = $('#ob-name').value.trim() || 'Mochi';
    pet.save();
    saveSettings();
    closeSheet();
    renderPet();
    screen.doAction('happy');
    beep('happy');
  };
}

// ---------------- Boot ----------------
renderModeUi();
renderPet();
renderFavStops();
renderDests();
renderPlanFields();
refreshFavs();
loadAlerts(false);
if (firstRun) { saveSettings(); onboarding(); }

setInterval(() => {
  if (document.hidden) return;
  renderPet();
  if (currentView === 'home') renderFavStops();
}, 15000);
setInterval(() => {
  if (!document.hidden && currentView === 'home') refreshFavs();
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { screen.stop(); return; }
  screen.start();
  renderPet();
  refreshFavs();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Expose for debugging in the console
window.corgi = { pet, settings, favs, api };
