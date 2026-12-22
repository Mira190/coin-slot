// Race simulation without any drawing: car handling, drift charge, walls, contacts, rivals, laps. Runs at a
// fixed 1/60 s so the same code can be driven by the page, by tests and by a bot.
//
// Handling: `vh` is where the car travels, `h` where the nose points. On grip the two stay together. Holding
// drift with some steering swings the nose out by a slip angle and gives the path its own, tighter turn rate,
// so the steering keys only widen or tighten the arc. Letting go pays the stored charge out as a boost.
import { HW, LAPS, clamp, mix, smooth, wrapA, locate, onRoad } from './track.js';

export const TOP = 24.2, CHARGE = [0.55, 1.35];           // m/s; seconds of drift for the small and the full boost
export const RIVALS = [
  { name: 'Marlow', num: 7, skill: 1.0 }, { name: 'Iveta', num: 22, skill: 0.985 }, { name: 'Sorin', num: 41, skill: 0.965 }, { name: 'Pilar', num: 13, skill: 0.945 }
];
export const PACE = { easy: 0.87, even: 0.955, fast: 1.025 };

function makeCar(i, o) { return { i, name: o.name, num: o.num, skill: o.skill || 1, me: !!o.me, x: 0, y: 0, z: 0, h: 0, vh: 0, v: 0, st: 0, lat: 0, idx: 0, total: 0, lap: 0, px: 0, pz: 0, yaw: 0, acc: 0,
  drift: 0, slip: 0, charge: 0, lvl: 0, flick: 0, boost: 0, pow: 0, tow: 0, k: 1, rough: 0, wallT: 0, hitT: 0, laps: [], t0: 0, done: 0, wrong: 0, stuck: 0, bias: 0, wob: i * 2.1, dt: 0, inp: { steer: 0, gas: 0, brake: 0, drift: false }, prev: null }; }

export class Sim {
  constructor(T, pace = 'even', seed = 1) {
    this.T = T; this.pace = PACE[pace] || PACE.even; this.time = 0; this.go = 3.6; this.ev = []; this.seed = seed; this.over = false;
    this.cars = [makeCar(0, { name: 'You', num: 88, me: true }), ...RIVALS.map((r, i) => makeCar(i + 1, r))]; this.me = this.cars[0];
    const grid = [this.cars[1], this.cars[2], this.cars[3], this.cars[0], this.cars[4]];
    grid.forEach((c, n) => this.place(c, -9 - n * 6.5, n % 2 ? 1.9 : -1.9));
  }
  rnd() { this.seed = (this.seed * 16807 + 11) % 2147483647; return this.seed / 2147483647; }
  emit(type, c, d = {}) { this.ev.push({ type, c, ...d }); }
  place(c, s, lat) { const p = onRoad(this.T, s, lat); c.x = p.x; c.y = p.y; c.z = p.z; c.h = c.vh = p.h; c.idx = ((Math.floor(s) % this.T.N) + this.T.N) % this.T.N; c.total = c.pos = Math.floor(s); c.lat = lat; c.v = c.slip = c.yaw = c.drift = c.charge = c.boost = c.px = c.pz = 0; c.prev = { x: c.x, y: c.y, z: c.z, h: c.h }; }
  // back on the road, pointing the right way
  reset(c) { const t = c.total; this.place(c, c.idx, clamp(c.lat, -2.5, 2.5)); c.total = c.pos = t; c.v = 8; this.emit('reset', c); }

  step(inp, dt = 1 / 60) {
    this.time += dt; const run = this.time >= this.go; if (run && this.time - dt < this.go) this.emit('go');
    for (const c of this.cars) {
      const auto = !c.me || c.done || this.auto; const u = auto ? this.think(c, dt) : inp;
      Object.assign(c.inp, u); if (!run) { c.inp.brake = 0; c.st += (u.steer - c.st) * 0.15; c.prev = { x: c.x, y: c.y, z: c.z, h: c.h }; continue; }
      this.drive(c, c.inp, dt);
    }
    if (run) this.contacts(dt);
    this.order = [...this.cars].sort((a, b) => (a.done && b.done ? a.done - b.done : a.done ? -1 : b.done ? 1 : b.pos - a.pos)); this.order.forEach((c, i) => { c.rank = i + 1; });
  }

  drive(c, u, dt) {
    const T = this.T, me = c.me && !c.done; c.prev = { x: c.x, y: c.y, z: c.z, h: c.h };
    const want = clamp(u.steer, -1, 1); c.st += clamp(want - c.st, -dt * (want * c.st < 0 ? 11 : Math.abs(want) < Math.abs(c.st) ? 9 : 6.5), dt * (want * c.st < 0 ? 11 : Math.abs(want) < Math.abs(c.st) ? 9 : 6.5));
    c.boost = Math.max(0, c.boost - dt); c.wallT = Math.max(0, c.wallT - dt); c.hitT = Math.max(0, c.hitT - dt); const v0 = c.v;

    // ---- slipstream
    let tow = 0; for (const o of this.cars) if (o !== c) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * Math.sin(c.vh) + dz * Math.cos(c.vh), s = Math.abs(dx * Math.cos(c.vh) - dz * Math.sin(c.vh)); if (f > 3 && f < 15 && s < 1.5) tow = 1; }
    c.tow += (tow - c.tow) * Math.min(1, dt * 2);

    // ---- drift state
    if (!c.drift && u.drift && Math.abs(c.st) > 0.18 && c.v > 10 && c.hitT <= 0) { c.drift = Math.sign(c.st); c.charge = 0; c.lvl = 0; c.dt = 0; c.flick = 0; this.emit('drift', c); }
    else if (c.drift) {
      c.dt += dt; c.charge += dt * (0.55 + 0.9 * Math.min(1, Math.abs(c.slip) / 0.6)); const l = c.charge > CHARGE[1] ? 2 : c.charge > CHARGE[0] ? 1 : 0; if (l > c.lvl) { c.lvl = l; this.emit('level', c, { l }); }
      c.flick = c.st * c.drift < -0.75 ? c.flick + dt : 0;                          // hold full opposite lock: swing into a drift the other way
      if (c.flick > 0.22 && u.drift) { c.drift = -c.drift; c.flick = 0; c.charge *= 0.8; }
      if (!u.drift || c.v < 7) { if (c.v >= 7 && c.lvl) { c.boost = Math.max(c.boost, c.lvl === 2 ? 1.5 : 0.8); c.pow = c.lvl === 2 ? 1 : 0.75; this.emit('boost', c, { l: c.lvl }); } c.drift = 0; c.charge = 0; c.lvl = 0; }
    }

    // ---- speed
    const over = Math.max(0, Math.abs(c.lat) - HW); c.rough = clamp(over / 0.8);
    const top = TOP * c.k * (1 + 0.05 * c.tow) * (c.drift ? 0.95 : 1) + (c.boost > 0 ? 6.5 * c.pow : 0);
    if (u.brake > 0.1 && c.v > 0.4) c.v -= 24 * u.brake * dt;
    else if (u.brake > 0.1) c.v = Math.max(-6, c.v - 7 * dt);
    else if (c.boost > 0) c.v += (c.v < top ? 17 : -2) * dt;
    else if (c.v > top) c.v -= Math.min(c.v - top, (1.5 + (c.v - top) * 0.9) * dt);
    else c.v += 10.5 * u.gas * c.k * Math.max(0, 1 - (Math.max(0, c.v) / top) ** 2.2) * (c.drift ? 0.8 : 1) * dt;
    if (!u.gas && u.brake < 0.1) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 3.5 * dt);
    if (c.v > 13) c.v -= c.rough * 7 * dt;
    if (c.drift) c.v -= (0.6 + Math.max(0, c.st * c.drift) * 1.4) * dt;

    // ---- direction
    const a = Math.abs(c.v), sp = clamp(a / TOP, 0, 1.2); let yaw, slip;
    if (c.drift) { const into = c.st * c.drift; yaw = c.drift * (0.84 + (into > 0 ? 0.62 : 0.56) * into) * clamp(a / 12, 0.5, 1); slip = c.drift * (0.46 + 0.24 * into); }
    else { yaw = c.st * mix(2.0, 0.9, Math.min(1, sp)) * clamp(a / 6) * (1 - 0.15 * c.rough); slip = c.st * 0.05 * sp; }
    c.yaw += (yaw - c.yaw) * Math.min(1, dt * (c.drift ? 9 : 12)); c.slip += (slip - c.slip) * Math.min(1, dt * (c.drift ? 6.5 : 7));
    c.vh = wrapA(c.vh - c.yaw * Math.sign(c.v || 1) * dt); c.h = wrapA(c.vh - c.slip);
    c.x += (Math.sin(c.vh) * c.v + c.px) * dt; c.z += (Math.cos(c.vh) * c.v + c.pz) * dt; const q = Math.exp(-dt * 5); c.px *= q; c.pz *= q;

    // ---- where on the road, laps
    const i = locate(T, c.x, c.z, c.idx); let d = i - c.idx; if (d > T.N / 2) d -= T.N; if (d < -T.N / 2) d += T.N; c.idx = i; const was = c.total; c.total += d;
    const dx = c.x - T.x[i], dz = c.z - T.z[i]; c.lat = dx * T.nx[i] + dz * T.nz[i]; const al = dx * T.tx[i] + dz * T.tz[i]; c.pos = c.total + al;
    const j = (i + (al > 0 ? 1 : T.N - 1)) % T.N; c.y = mix(T.y[i], T.y[j], Math.min(1, Math.abs(al)));
    if (c.total >= (c.laps.length + 1) * T.N && was < c.total && !c.done) {
      const now = this.time - this.go - al / Math.max(5, c.v); c.laps.push(now - c.t0); c.t0 = now; c.lap = c.laps.length; const fin = c.lap >= LAPS; if (fin) c.done = now; this.emit('lap', c, { fin }); if (fin && c.me) this.over = true;
    }

    // ---- barriers: slide along them, lose speed only for the part that hits square on
    const side = Math.sign(c.lat), lim = HW + (side > 0 ? T.wr[i] : T.wl[i]) - 0.92 - Math.abs(Math.sin(c.slip)) * 0.55, o = Math.abs(c.lat) - lim;
    if (o > 0) {
      c.x -= T.nx[i] * side * o; c.z -= T.nz[i] * side * o; c.lat -= side * o; const f = Math.cos(wrapA(c.vh - T.h[i])) >= 0 ? T.h[i] : wrapA(T.h[i] + Math.PI), rel = wrapA(c.vh - f), out = -Math.sin(rel) * side * Math.cos(wrapA(f - T.h[i])) * Math.sign(c.v || 1);
      if (out > 0) { const hit = out; c.v *= 1 - Math.min(0.55, hit * 0.8); c.vh = wrapA(f + rel * -0.12); c.yaw *= 0.3; if (hit > 0.3 && c.drift) { c.drift = 0; c.charge = 0; c.lvl = 0; } if (c.wallT <= 0 && c.v > 3) this.emit('wall', c, { hit: hit * a, side }); c.wallT = 0.2; }
    }
    // ---- helpers for a car that is turned round or stuck
    const face = Math.cos(wrapA(c.h - T.h[i])); c.wrong = face < -0.3 && c.v > 2 ? c.wrong + dt : 0; c.stuck = a < 1.5 && (u.gas > 0 || !me) ? c.stuck + dt : 0; if (c.stuck > 1.6 || c.wrong > 3.5) { c.stuck = c.wrong = 0; this.reset(c); }
    c.acc += ((c.v - v0) / dt - c.acc) * Math.min(1, dt * 8);
  }

  // two discs per car, bumper to bumper
  contacts() {
    const C = this.cars;
    for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      const A = C[a], B = C[b]; if (Math.abs(A.x - B.x) + Math.abs(A.z - B.z) > 7) continue;
      for (const s of [-0.95, 0.95]) for (const t of [-0.95, 0.95]) {
        const dx = B.x + Math.sin(B.h) * t - A.x - Math.sin(A.h) * s, dz = B.z + Math.cos(B.h) * t - A.z - Math.cos(A.h) * s, d = Math.hypot(dx, dz) || 0.01, pen = 1.72 - d; if (pen <= 0) continue;
        const nx = dx / d, nz = dz / d; A.x -= nx * pen * 0.5; A.z -= nz * pen * 0.5; B.x += nx * pen * 0.5; B.z += nz * pen * 0.5;
        const rv = (Math.sin(B.vh) * B.v + B.px - Math.sin(A.vh) * A.v - A.px) * nx + (Math.cos(B.vh) * B.v + B.pz - Math.cos(A.vh) * A.v - A.pz) * nz;
        if (rv < 0) { const j = Math.min(5, -rv * 0.55), fa = nx * Math.sin(A.vh) + nz * Math.cos(A.vh), fb = nx * Math.sin(B.vh) + nz * Math.cos(B.vh); A.v -= j * fa * 0.8; B.v += j * fb * 0.8; A.px -= (nx - fa * Math.sin(A.vh)) * j; A.pz -= (nz - fa * Math.cos(A.vh)) * j; B.px += (nx - fb * Math.sin(B.vh)) * j; B.pz += (nz - fb * Math.cos(B.vh)) * j;
          if (-rv > 1.2 && A.hitT <= 0 && B.hitT <= 0) { A.hitT = B.hitT = 0.15; this.emit('bump', A, { o: B, hit: -rv, x: A.x + nx * 0.9, z: A.z + nz * 0.9 }); } }
      }
    }
  }

  // A rival (or the bot): aim down the racing line, brake for the next corner, drift when grip is not enough.
  think(c, dt) {
    const T = this.T, N = T.N, a = Math.max(0, c.v), u = { steer: 0, gas: 1, brake: 0, drift: false }; c.wob += dt;
    const gap = this.me.pos - c.pos; if (!c.me) c.k = this.pace * c.skill * (1 + clamp(gap / 900, -0.045, 0.05)) * (c.done ? 0.8 : 1); else if (c.done) c.k = 0.7;
    let dodge = 0; for (const o of this.cars) if (o !== c) { const dx = o.x - c.x, dz = o.z - c.z, f = dx * Math.sin(c.vh) + dz * Math.cos(c.vh), s = -dx * Math.cos(c.vh) + dz * Math.sin(c.vh); if (f > -2 && f < 12 && Math.abs(s) < 2.3 && (o.v < c.v + 1.5 || f < 3)) { const to = o.lat > 0 ? -1 : 1; dodge = to * (2.6 - Math.abs(s) * 0.4); } }
    c.bias += (dodge - c.bias) * Math.min(1, dt * 2.2);
    const L = 5 + a * 0.34, i = (c.idx + Math.round(L)) % N, off = clamp(T.line[i] + c.bias + Math.sin(c.wob * 0.5 + c.i) * 0.35, -HW + 1.05, HW - 1.05), dx = T.x[i] + T.nx[i] * off - c.x, dz = T.z[i] + T.nz[i] * off - c.z, err = wrapA(c.vh - Math.atan2(dx, dz)), need = 2 * a * Math.sin(clamp(err, -1.4, 1.4)) / Math.hypot(dx, dz);
    const grip = mix(2.0, 0.9, Math.min(1, a / TOP)), v = T.v[(c.idx + 4) % N] * (c.me ? 1 : mix(0.86, 1, clamp(this.pace * c.skill))) * (c.k > 1 ? 1 : 0.98);
    if (c.drift) { u.drift = need * c.drift > 0.42 || c.dt < 0.35; u.steer = c.drift * clamp((need * c.drift - 0.84) / 0.6, -0.6, 1); }
    else { u.steer = clamp(need / grip * 1.15, -1, 1); if (a > 14 && Math.abs(need) > grip * 0.88 && Math.abs(c.st) > 0.5) u.drift = true; }
    if (a > v + 5) { u.brake = 0.8; u.gas = 0; } else if (a > v + 1.2) u.gas = 0;
    return u;
  }
}
