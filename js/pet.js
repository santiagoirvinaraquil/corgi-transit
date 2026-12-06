// The corgi: state, gentle decay (it never dies), growth and LCD rendering.
import { corgiSprite, PROPS, drawSprite } from './sprites.js';

const KEY = 'corgi.pet.v1';
const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

export const STAGES = [
  { name: 'Puppy', jp: 'こいぬ', minLevel: 1 },
  { name: 'Doggo', jp: 'わんこ', minLevel: 4 },
  { name: 'Stylish', jp: 'おしゃれ', minLevel: 10 },
  { name: 'Station Master', jp: 'えきちょう', minLevel: 20 },
];

export const levelFromXp = (xp) => Math.floor(Math.sqrt(xp / 10)) + 1;
export const xpForLevel = (lv) => (lv - 1) ** 2 * 10;

export function stageFor(level) {
  let s = 0;
  STAGES.forEach((st, i) => { if (level >= st.minLevel) s = i; });
  return s;
}

function fresh() {
  const now = Date.now();
  return {
    name: 'Mochi',
    born: now,
    last: now,
    full: 80,
    happy: 80,
    energy: 90,
    xp: 0,
    treats: 3,
    sleeping: false,
    sleepSince: null,
    checkins: {}, // stopNumber -> timestamp
    lastCheckin: null, // { stop, t }
    rides: 0,
    careXpDay: '',
    careXp: 0,
    streakDay: '',
    streak: 0,
  };
}

export class Pet {
  constructor() {
    this.s = fresh();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved) this.s = { ...this.s, ...saved };
    } catch { /* ignore */ }
    this.tick();
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.s));
  }

  get level() { return levelFromXp(this.s.xp); }
  get stage() { return stageFor(this.level); }
  get ageDays() { return Math.floor((Date.now() - this.s.born) / 86400000); }

  /** Apply time-based changes since the last update (works across app closes). */
  tick() {
    const now = Date.now();
    const hrs = Math.min((now - this.s.last) / 3600000, 72);
    if (hrs <= 0) return;
    const s = this.s;
    if (s.sleeping) {
      s.energy = clamp(s.energy + 14 * hrs);
      s.full = clamp(s.full - 1.5 * hrs);
      s.happy = clamp(s.happy - 0.5 * hrs);
      // Auto wake after 9 hours or when fully rested in the morning.
      if (now - s.sleepSince > 9 * 3600000) this.wake(true);
    } else {
      s.full = clamp(s.full - 4 * hrs);
      s.happy = clamp(s.happy - (s.full < 25 ? 5 : 2.5) * hrs);
      s.energy = clamp(s.energy - 2.5 * hrs);
    }
    s.last = now;
    this.save();
  }

  mood() {
    const s = this.s;
    if (s.sleeping) return 'sleep';
    if (s.full < 20) return 'hungry';
    if (s.energy < 15) return 'tired';
    if (s.happy < 25) return 'sad';
    if (s.happy > 75 && s.full > 50) return 'great';
    return 'ok';
  }

  addXp(n, care = false) {
    const today = new Date().toDateString();
    if (care) {
      if (this.s.careXpDay !== today) { this.s.careXpDay = today; this.s.careXp = 0; }
      const room = 30 - this.s.careXp;
      n = Math.max(0, Math.min(n, room));
      this.s.careXp += n;
    }
    const before = this.level;
    this.s.xp += n;
    if (this.s.streakDay !== today) {
      const y = new Date(Date.now() - 86400000).toDateString();
      this.s.streak = this.s.streakDay === y ? this.s.streak + 1 : 1;
      this.s.streakDay = today;
    }
    this.save();
    return this.level > before ? this.level : null; // returns new level on level-up
  }

  feed(treat = false) {
    if (this.s.sleeping) return { ok: false, msg: `Shh… 💤 ${this.s.name} is sleeping.` };
    if (treat) {
      if (this.s.treats <= 0) return { ok: false, msg: 'No treats! Check in at a bus stop to earn 🦴' };
      this.s.treats--;
      this.s.full = clamp(this.s.full + 15);
      this.s.happy = clamp(this.s.happy + 20);
      return { ok: true, lvl: this.addXp(3, true), msg: 'おいしい! Yummy treat! 🦴' };
    }
    if (this.s.full >= 95) return { ok: false, msg: 'おなかいっぱい — too full!' };
    this.s.full = clamp(this.s.full + 30);
    return { ok: true, lvl: this.addXp(2, true), msg: 'もぐもぐ… nom nom 🍚' };
  }

  play() {
    if (this.s.sleeping) return { ok: false, msg: 'Shh… 💤' };
    if (this.s.energy < 10) return { ok: false, msg: 'Too sleepy to play… 😪' };
    this.s.happy = clamp(this.s.happy + 18);
    this.s.energy = clamp(this.s.energy - 10);
    this.s.full = clamp(this.s.full - 4);
    return { ok: true, lvl: this.addXp(2, true), msg: 'わんわん! Fetch! 🎾' };
  }

  walk() {
    if (this.s.sleeping) return { ok: false, msg: 'Shh… 💤' };
    if (this.s.energy < 20) return { ok: false, msg: 'Too tired for a walk… 😪' };
    this.s.happy = clamp(this.s.happy + 25);
    this.s.energy = clamp(this.s.energy - 18);
    this.s.full = clamp(this.s.full - 8);
    return { ok: true, lvl: this.addXp(3, true), msg: 'さんぽ! Walkies! 🐾' };
  }

  pet() {
    if (this.s.sleeping) return { ok: false, msg: 'Zzz… 💤' };
    this.s.happy = clamp(this.s.happy + 3);
    this.save();
    return { ok: true, msg: '♡' };
  }

  sleep() {
    if (this.s.sleeping) return this.wake();
    this.s.sleeping = true;
    this.s.sleepSince = Date.now();
    this.save();
    return { ok: true, msg: 'おやすみ… Good night 🌙' };
  }

  wake(auto = false) {
    this.s.sleeping = false;
    this.s.sleepSince = null;
    this.save();
    return { ok: true, msg: auto ? 'おはよう! Good morning ☀️' : 'おはよう! ☀️' };
  }

  /** Reward for checking in at a stop the user is physically near. */
  checkIn(stop) {
    const now = Date.now();
    const last = this.s.checkins[stop.number];
    if (last && now - last < 60 * 60000) {
      const mins = Math.ceil((60 * 60000 - (now - last)) / 60000);
      return { ok: false, msg: `Already checked in here. Try again in ${mins} min.` };
    }
    // Clean old check-ins
    for (const [k, t] of Object.entries(this.s.checkins)) if (now - t > 86400000) delete this.s.checkins[k];
    this.s.checkins[stop.number] = now;
    let treats = 2;
    let xp = 10;
    let msg = `チェックイン! +${treats}🦴 +${xp}XP`;
    const prev = this.s.lastCheckin;
    if (prev && prev.stop !== stop.number && now - prev.t < 3 * 3600000 && now - prev.t > 4 * 60000) {
      treats += 3;
      xp += 15;
      this.s.rides++;
      msg = `乗車完了! Ride complete! +${treats}🦴 +${xp}XP`;
      this.s.lastCheckin = null;
    } else {
      this.s.lastCheckin = { stop: stop.number, t: now };
    }
    this.s.treats += treats;
    this.s.happy = clamp(this.s.happy + 10);
    const lvl = this.addXp(xp);
    return { ok: true, msg, lvl };
  }

  reset() {
    const name = this.s.name;
    this.s = fresh();
    this.s.name = name;
    this.save();
  }
}

// ---------------- LCD renderer ----------------
const W = 64;
const H = 40;

export class PetScreen {
  constructor(canvas, pet) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.pet = pet;
    this.frame = 0;
    this.x = 0;
    this.dir = 1;
    this.action = null; // { type, until }
    this.hearts = [];
    this.running = false;
    canvas.width = W * 6;
    canvas.height = H * 6;
    this.scale = 6;
    this.ctx.imageSmoothingEnabled = false;
  }

  start() {
    if (this.running) return;
    this.running = true;
    let last = 0;
    const loop = (t) => {
      if (!this.running) return;
      if (t - last > 250) { // ~4 fps, very Tamagotchi
        last = t;
        this.frame++;
        this.draw();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }

  doAction(type, ms = 2600) {
    this.action = { type, until: Date.now() + ms };
    if (type === 'pet' || type === 'treat' || type === 'checkin') {
      for (let i = 0; i < 3; i++) this.hearts.push({ x: 20 + Math.random() * 24, y: 18, life: 6 + i * 2 });
    }
    this.draw();
  }

  draw() {
    const { ctx, scale: S, pet } = this;
    const st = pet.s;
    const hour = new Date().getHours();
    const night = st.sleeping || hour >= 21 || hour < 6;
    // Background: soft LCD gradient
    ctx.fillStyle = st.sleeping ? '#3b3f6b' : night ? '#c9cbe8' : '#fdf3dc';
    ctx.fillRect(0, 0, W * S, H * S);
    // subtle pixel grid feel
    ctx.fillStyle = st.sleeping ? 'rgba(255,255,255,0.03)' : 'rgba(91,58,41,0.04)';
    for (let y = 0; y < H; y += 2) ctx.fillRect(0, y * S, W * S, S * 0.5);

    // ground
    ctx.fillStyle = st.sleeping ? '#2c2f55' : '#bfe3b0';
    ctx.fillRect(0, (H - 5) * S, W * S, 5 * S);
    drawSprite(ctx, PROPS.tuft, 6, H - 7, S);
    drawSprite(ctx, PROPS.tuft, 54, H - 7, S);
    if (night) drawSprite(ctx, PROPS.moon, 56, 3, S);
    if (st.sleeping) {
      drawSprite(ctx, PROPS.star, 8, 4, S);
      drawSprite(ctx, PROPS.star, 44, 8, S);
    }

    const act = this.action && Date.now() < this.action.until ? this.action.type : null;
    if (!act) this.action = null;

    const stage = pet.stage;
    let expr = 'normal';
    const mood = pet.mood();
    if (st.sleeping) expr = 'sleep';
    else if (act === 'eat' || act === 'treat') expr = this.frame % 2 ? 'eat' : 'normal';
    else if (act) expr = 'happy';
    else if (mood === 'hungry' || mood === 'sad' || mood === 'tired') expr = 'sad';
    else if (mood === 'great' && this.frame % 16 < 3) expr = 'happy';
    else if (this.frame % 14 === 0) expr = 'blink';

    const sprite = corgiSprite(stage, expr);
    const sw = sprite[0].length;
    const sh = sprite.length;

    // movement: wander when idle & awake
    if (!st.sleeping && !act) {
      if (this.frame % 3 === 0) this.x += this.dir;
      const maxX = Math.floor((W - sw) / 2) - 4;
      if (Math.abs(this.x) > maxX) this.dir *= -1, (this.x = Math.sign(this.x) * maxX);
    } else if (act === 'walk') {
      this.x += this.dir * 2;
      const maxX = Math.floor((W - sw) / 2) - 2;
      if (Math.abs(this.x) > maxX) this.dir *= -1;
    }
    if (st.sleeping) this.x = 0;

    let bob = this.frame % 2;
    if (act === 'play' || act === 'pet' || act === 'checkin') bob = this.frame % 2 ? -3 : 0;
    if (st.sleeping) bob = this.frame % 4 < 2 ? 0 : 1;
    const x = Math.round((W - sw) / 2 + this.x);
    const y = H - 4 - sh + bob;
    drawSprite(ctx, sprite, x, y, S);

    // props
    if (act === 'eat') drawSprite(ctx, PROPS.bowl, x + sw + 1, H - 9, S);
    if (act === 'treat') drawSprite(ctx, PROPS.bone, x + sw + 1, H - 10, S);
    if (act === 'play') {
      const by = this.frame % 4 < 2 ? 6 : 12;
      drawSprite(ctx, PROPS.ball, x + sw + 2, by, S);
    }
    if (act === 'checkin' || act === 'bus') {
      const bx = W - ((this.frame * 3) % (W + 14));
      drawSprite(ctx, PROPS.bus, bx, 3, S);
    }
    if (st.sleeping) {
      const zy = 10 - (this.frame % 6);
      const pal = { k: '#ffffff' };
      drawSprite(ctx, PROPS.z, x + sw - 2, zy, S, pal);
      if (this.frame % 6 > 2) drawSprite(ctx, PROPS.z, x + sw + 3, zy - 5, S, pal);
    }
    if (!st.sleeping && mood === 'hungry' && !act && this.frame % 8 < 4) {
      drawSprite(ctx, PROPS.bowl, x - 9, 4, S);
    }

    // floating hearts
    this.hearts = this.hearts.filter((h) => h.life-- > 0);
    for (const h of this.hearts) {
      h.y -= 2;
      drawSprite(ctx, PROPS.heart, Math.round(h.x), Math.round(h.y), S);
    }
  }
}
