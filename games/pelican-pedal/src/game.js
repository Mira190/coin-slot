// The ride itself: speed, steering, balance, hop, fish, obstacles, deliveries. No drawing and no DOM here;
// everything that happens is reported through `on(name, data)` so the picture and the sound can follow.
import { at, LEN, HALF, MARK, wrap } from './path.js';
export const KIOSK_S = 55, LAPS = 3, TARGET = 30, CAP = 20, LIM = 1.95, BILL = 0.62, TIP_MAX = 0.6;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const o = {};
export const SOLID = { pot: { w: 0.62, h: 0.42, d: 0.6 }, crate: { w: 0.62, h: 0.52, d: 0.5 }, barrel: { w: 0.55, h: 9, d: 0.5 }, gull: { w: 0.5, h: 0.4, d: 0.45 } };

export class Game {
  constructor(on) { this.on = on; this.seed = 1; this.reset(); }
  reset(seed = this.seed) {
    Object.assign(this, { seed, t: 0, s: KIOSK_S + 0.5, lat: 0, latV: 0, v: 0, head: 0, steer: 0, y: 0, vy: 0, air: false, airT: 0, tip: 0, tipV: 0, lean: 0, lap: 0, pouch: 0, ice: 0, score: 0, falls: 0, down: 0, downSide: 1, safe: 0, flap: 0, over: 0, win: false, fish: [], things: [], waves: [], lunge: null, gape: 0, best: 0, streak: 0, thief: null, thiefT: 0, bellT: 9, caught: 0, missed: 0, acc: { x: 0, y: 0, z: 0 }, pedal: true, wob: 0, hops: 0 });
    this.build(); return this;
  }
  // one ride: three laps of beats, each lap thicker than the last
  build() {
    const r = rng(this.seed * 7919 + 13), sea = (s) => { at(s, HALF, o); return o.z < -2.6; };
    const row = (s, a, b, n, gap = 1.35) => { for (let i = 0; i < n; i++) this.fish.push({ kind: 'deck', s: s + i * gap, lat: a + (b - a) * i / Math.max(1, n - 1), y: 0.04, ry: r() * 6, ph: r() * 6, st: 0 }); };
    const leap = (s, a, b, n, high, gold) => { const side = sea(s) && r() > 0.35 ? 1 : -1; for (let i = 0; i < n; i++) this.fish.push({ kind: 'leap', s: s + i * 1.7, lat: a + (b - a) * i / Math.max(1, n - 1), h: high ? 2.35 : 1.5, side, st: 0, y: -9, ph: r() * 6, gold: gold && i === n - 1 }); };
    const put = (type, s, lat) => this.things.push({ type, s, lat: clamp(lat, -1.7, 1.7), ry: r() * 6, hit: 0, k: r() });
    for (let lap = 0; lap < LAPS; lap++) {
      const s0 = KIOSK_S + lap * LEN; let s = s0 + (lap ? 13 : 16), last = '', side = 1; const end = s0 + LEN - 12, beats = lap === 0 ? ['row', 'leap', 'pot', 'leap', 'gulls', 'row', 'high', 'slalom', 'leap'] : ['slalom', 'leap', 'wall', 'high', 'gulls', 'pot', 'leap', 'crates', 'row', 'high']; let i = 0;
      while (s < end) {
        const b = beats[i++ % beats.length], a = (r() > 0.5 ? 1 : -1) * (0.75 + r() * 0.75); side = -side; let len = 12;
        if (b === 'row') { row(s, a, clamp(a + side * 0.9, -1.5, 1.5), 3 + Math.min(1, lap)); len = 11; }
        else if (b === 'leap') { leap(s, a, clamp(a + side * 0.7, -1.5, 1.5), 3, false, lap > 0 && r() > 0.6); len = 13; }
        else if (b === 'high') { put('pot', s + 2, a); leap(s + 1.6, a, a, 2, true, true); len = 14; }
        else if (b === 'pot') { put('pot', s, a * 0.25); put('pot', s, a > 0 ? a - 2.2 : a + 2.2); row(s + 1.5, a, a, 3); len = 14; }
        else if (b === 'gulls') { for (let k = 0; k < 4 + lap; k++) put('gull', s + 3 + r() * 2.4, -1.6 + (k + r() * 0.5) * 3.2 / (4 + lap)); row(s + 8, a, -a * 0.4, 2); len = 17; }
        else if (b === 'slalom') { put('barrel', s, side * 0.5); put('crate', s + 9, -side * 0.5); row(s + 0.8, -side * 1.0, -side * 0.9, 2); row(s + 9, side * 1.0, side * 0.9, 2); len = 19; }
        else if (b === 'wall') { const g = a * 0.85; for (const x of [-1.6, -0.55, 0.55, 1.6]) if (Math.abs(x - g) > 0.85) put(r() > 0.5 ? 'barrel' : 'crate', s, x); row(s + 1, g, g, 2); len = 15; }
        else if (b === 'crates') { put('crate', s, a * 0.35); put('barrel', s + 5.5, -a * 0.6); leap(s + 2.4, -a * 0.5, a * 0.5, 3); len = 16; }
        const w = s + len * 0.55; if (sea(w) && lap > 0 && r() > 0.6) this.waves.push({ s: w, st: 0 });
        s += len + (lap ? 1.5 : 4) + r() * 3; last = b;
      }
    }
    this.fish.sort((a, b) => a.s - b.s); this.total = this.fish.length;
  }
  get left() { return 3 - this.falls; }
  get load() { return this.pouch / CAP; }
  flapNow() {
    if (this.down || this.over) return; if (!this.air) { this.air = true; this.airT = 0; this.vy = 3.5; this.flap = 1; this.hops++; this.tip *= 0.4; this.tipV *= 0.3; this.on('hop'); }
    else if (this.airT > 0.22 && !this.second) { this.second = true; this.vy = Math.max(this.vy, 1.9); this.flap = 1; this.tip *= 0.5; this.tipV *= 0.4; this.on('flap'); }
  }
  bell() { this.bellT = 0; this.on('bell'); for (const g of this.things) if (g.type === 'gull' && !g.hit && g.s > this.s - 1 && g.s < this.s + 17) { g.hit = 1; this.on('scare', g); } if (this.thief && !this.thief.gone) { this.thief.gone = 1; this.on('thief-off'); this.add(15); } }
  add(n) { this.score += Math.round(n); }
  lose(n) { n = Math.min(n, this.pouch); if (n > 0) { this.pouch -= n; this.on('spill', n); } }
  fall(side, why) {
    if (this.down || this.safe > 0 || this.over) return; this.falls++; this.down = 0.001; this.downSide = side || 1; this.streak = 0; this.lose(Math.ceil(this.pouch / 2)); this.on('fall', { why }); if (this.falls >= 3) this.finish(this.ice >= TARGET, 'falls');
  }
  finish(win, why) { if (this.over) return; this.over = 0.001; this.win = win; this.why = why; if (win) this.add(this.left * 50); this.on('finish', { win, why }); }
  deliver() {
    const n = this.pouch; this.lap++; if (n) { this.ice += n; this.add(n * 10 * (1 + n / CAP)); this.best = Math.max(this.best, n); this.pouch = 0; } this.on('deliver', { n, lap: this.lap }); if (this.lap >= LAPS) this.finish(this.ice >= TARGET, this.ice >= TARGET ? 'order' : 'short');
  }
  step(dt, inp) {
    this.t += dt; this.bellT += dt; const G = this;
    if (G.over) { G.over += dt; inp = { x: 0, go: 0, slow: 1 }; }
    G.safe = Math.max(0, G.safe - dt); G.flap = Math.max(0, G.flap - dt * 2.4); const v0 = G.v, lv0 = G.latV, vy0 = G.vy;
    if (G.down) {                                                         // on its side; the bird gets up by itself
      G.down += dt; G.v = damp(G.v, 0, 5, dt); G.s += G.v * dt; G.y = 0; G.air = false; G.tip = damp(G.tip, 0, 6, dt); G.tipV = 0; G.lean = damp(G.lean, 0, 6, dt); if (G.down > 1.9 && !G.over) { G.down = 0; G.safe = 2.2; G.v = 1.5; G.lat = clamp(G.lat, -1.2, 1.2); G.on('up'); }
    } else {
      const x = clamp(inp.x, -1, 1), want = G.over ? 0 : inp.go ? 8.8 : inp.slow ? 3.2 : 6.1; G.pedal = want > G.v - 0.4 && !G.air; G.v += clamp(want - G.v, -5.5 * dt, (G.v < 3 ? 4.2 : 2.3) * dt);
      G.steer = damp(G.steer, x, 9, dt); G.head = damp(G.head, G.steer * 0.36, G.air ? 1.5 : 7, dt); G.latV = Math.sin(G.head) * Math.max(G.v, 2.2) * (G.v > 0.3 ? 1 : 0); G.lat += G.latV * dt; const ds = Math.cos(G.head) * G.v * dt; G.s += ds;
      // balance: light and quick the bird rides itself; a full pouch makes it top-heavy
      const L = smooth(0.25, 1, G.load), slow = smooth(3, 1, G.v) * (G.t > 2 ? 0.4 : 0), k = 10 - 12 * L, n = Math.sin(G.t * 1.9 + 1) * 0.55 + Math.sin(G.t * 3.7) * 0.3 + Math.sin(G.t * 0.83) * 0.5; let a = -k * G.tip - (2.6 - L * 0.9) * G.tipV + n * (0.3 + L * 0.95 + slow);
      if (x * G.tip > 0) a -= x * (3.4 + 5 * Math.min(1, Math.abs(G.tip) * 3)); else a -= x * L * 1.1; if (G.air) a *= 0.35; if (G.over) a = -10 * G.tip - 3 * G.tipV;
      G.tipV += a * dt; G.tip += G.tipV * dt; at(G.s, 0, o); const h1 = o.h; at(G.s + 1.2, 0, o); let c = o.h - h1; c = Math.atan2(Math.sin(c), Math.cos(c)) / 1.2; G.curve = damp(G.curve || 0, c, 4, dt); G.lean = damp(G.lean, Math.atan(-G.curve * G.v * G.v / 9.8) * 0.8 + G.steer * 0.2 * smooth(1, 5, G.v), 7, dt);
      if (Math.abs(G.lat) > LIM) { const e = Math.sign(G.lat); G.lat = e * LIM; if (G.head * e > 0.06 && !G.air) { if (!(G.safe > 0)) G.tipV += -e * Math.min(1.5, G.head * e * 6); G.head = -e * 0.12; G.steer *= 0.3; G.v *= 0.93; G.on('kerb', e); } }
      if (G.air) { G.airT += dt; G.vy -= (G.vy < 0 && inp.hold ? 5.2 : 9.4) * dt; G.y += G.vy * dt; if (G.y <= 0) { const im = -G.vy; G.y = 0; G.vy = 0; G.air = false; G.second = false; G.tipV += (n > 0 ? 1 : -1) * im * 0.09 * (1 + L); G.on('land', im); } }
      if (Math.abs(G.tip) > TIP_MAX && !G.over) { if (G.safe > 0) { G.tip *= 0.8; G.tipV = 0; } else { G.fall(Math.sign(G.tip), 'tip'); G.tip = 0; } }
    }
    G.wob = clamp(Math.abs(G.tip) / TIP_MAX);
    G.acc.x = damp(G.acc.x, clamp(-(G.latV - lv0) / dt * 0.9 - G.tipV * 1.1, -14, 14), 20, dt); G.acc.z = damp(G.acc.z, clamp((G.v - v0) / dt, -14, 8), 20, dt); G.acc.y = damp(G.acc.y, clamp((G.vy - vy0) / dt * 0.6, -14, 24), 20, dt);
    if (!G.over && G.s >= KIOSK_S + (G.lap + 1) * LEN) G.deliver();
    G.catching(dt); G.bumping(dt); G.stealing(dt);
  }
  catching(dt) {
    const G = this, bs = G.s + BILL; let near = null, nd = 9; const by = 1.5 + G.y;
    for (const f of G.fish) {
      if (f.st >= 3) continue; const gap = f.s - bs; if (gap > 24) { if (f.kind === 'deck' || gap > 60) break; }
      if (gap < -9 && f.st !== 2) { f.st = 3; G.missed++; continue; }
      if (f.st === 2) { f.k += dt * 6; if (f.k >= 1) f.st = 4; continue; }                                        // on its way into the pouch
      if (f.kind === 'leap') {
        const V = 5.4, g = 9.8, tp = 0.46;
        if (f.st === 0 && gap < Math.max(2, G.v) * 2.0) { f.st = 1; f.tc = gap / Math.max(2, G.v); f.t = 0; f.x = 0; }
        if (f.st === 1) { if (f.t === 0) f.wet = 0; f.t += dt; const q = f.t - f.tc; f.x = f.lat - f.side * V * q; f.y = f.h + 0.5 * g * tp * tp - 0.5 * g * (q + tp) * (q + tp); f.vy = -g * (q + tp); f.vx = -f.side * V; if (!f.wet && f.vy > 0 && f.y > -2.3 && Math.abs(f.x) > HALF) { f.wet = 1; G.on('leave', f); } if (q > 0 && f.y < 0.05 && Math.abs(f.x) < HALF) { f.kind = 'deck'; f.lat = f.x; f.y = 0.04; f.st = 0; f.late = 1; G.on('flop', f); } else if (f.y < -2.4 && f.vy < 0) { f.st = 3; G.missed++; G.on('enter', f); } }
      }
      const x = f.kind === 'leap' ? f.x : f.lat, live = f.kind === 'deck' || f.st === 1; if (!live || G.down || G.over) continue; const dl = x - G.lat;
      if (gap > -0.3 && gap < 3.6 && Math.abs(dl) < 1.15 && gap < nd) { nd = gap; near = { gap, dl, y: f.kind === 'deck' ? 0.55 : f.y - G.y }; }
      const reach = f.kind === 'deck' ? Math.abs(dl) < 0.6 && G.y < 0.34 : Math.abs(dl) < 0.68 && Math.abs(f.y - by) < 0.62;
      if (Math.abs(gap) < 0.42 && reach) { if (G.pouch >= CAP) { if (!f.told) { f.told = 1; G.on('full'); } continue; } f.st = 2; f.k = 0; f.from = { x, y: f.y, s: f.s }; const n = f.gold ? 3 : 1; G.pouch = Math.min(CAP, G.pouch + n); G.caught += n; G.streak++; G.add(f.gold ? 15 : 5); G.on('catch', f); }
      else if (gap < -0.42 && !f.passed) { f.passed = 1; G.streak = 0; }
    }
    G.lunge = near; G.gape = damp(G.gape, near && near.gap < 2.3 ? 1 : 0, near ? 16 : 9, dt);
  }
  bumping() {
    const G = this; if (G.down || G.over) return;
    for (const b of G.things) {
      const gap = b.s - G.s; if (gap > 20) break; if (b.hit || gap < -1) continue; const S = SOLID[b.type], dl = Math.abs(b.lat - G.lat);
      if (Math.abs(gap - 0.2) < S.d + 0.35 && dl < S.w * 0.5 + 0.2) {
        if (G.y > S.h) { if (!b.over) { b.over = 1; G.add(10); G.on('clear', b); } continue; } if (G.safe > 0) { if (b.type !== 'gull') continue; }
        const e = Math.sign(G.lat - b.lat) || 1; b.hit = 1; b.push = e; if (b.type === 'gull') { G.on('scare', b); G.tipV += e * 1.3; G.v *= 0.75; G.lose(1); G.on('bump', b); } else if (b.type === 'pot' && G.wob < 0.45) { G.tipV += e * 1.9; G.v *= 0.55; G.lose(2); G.on('bump', b); } else { G.v *= 0.35; G.fall(e, b.type); }
      }
    }
    for (const w of G.waves) { const gap = w.s - G.s; if (w.st === 0 && gap < Math.max(4, G.v) * 0.62) { w.st = 1; w.t = 0; G.on('wave', w); } if (w.st === 1) { w.t += 1 / 60; if (w.t > 0.3 && w.t < 0.95 && Math.abs(gap) < 1.7 && G.lat > -0.35 && !w.hit && !G.safe) { w.hit = 1; G.tipV -= 2.1; G.v *= 0.8; G.lose(2); G.on('soaked', w); } if (w.t > 2) w.st = 2; } }
    G.things = G.things.filter((b) => b.s > G.s - 14);
  }
  stealing(dt) {
    const G = this; if (G.thief) { const h = G.thief; h.t += dt; if (h.gone) { h.gone += dt; if (h.gone > 3) G.thief = null; } else if (h.t > 2.7) { h.gone = 1; h.took = Math.min(3, G.pouch); G.lose(3); G.on('stolen'); } return; }
    if (G.pouch >= 11 && !G.down && !G.over) { G.thiefT += dt; if (G.thiefT > 13) { G.thiefT = 0; G.thief = { t: 0, side: Math.sin(G.t * 7) > 0 ? 1 : -1 }; G.on('thief'); } }
  }
}
export { at, LEN, wrap, HALF };
