// How the others think. Everyone sees with rays, remembers and reports contacts, and picks ground by what an
// enemy can see from where they were last: crouch behind waist-high cargo, lean out from a box, or go round.
import { ray, clear, NX, NZ } from './physics.js';
import { CREW } from './match.js';

const R = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const POSTS = [[-18.9, 8.4], [-9.6, 8.2], [-3.0, 6.9], [-8, -5.2], [-14.4, 2.6], [-6.6, 0], [0, 3], [-1.9, -7.8], [-12.8, -8.4], [-9.9, 0.9]];   // useful ground on one half
export class Brain {
  constructor(a, m) { this.a = a; this.m = m; this.role = ['push', 'flank', 'push', 'hold'][a.i]; this.reset(); }
  reset() { Object.assign(this, { path: null, pi: 0, goal: null, think: R() * 0.2, look: 0, tgt: null, seenT: new Map(), track: 0, lost: 9, last: null, burst: 0, pause: 0.4 + R() * 0.4, ex: (R() - 0.5) * 2, ey: (R() - 0.5) * 2, strafe: R() < 0.5 ? -1 : 1, strafeT: 0, cover: null, hold: 0, stuck: 0, sx: 0, sz: 0, up: 0, side: R() < 0.5 ? -1 : 1, wantYaw: null }); this.wait = R() * 1.1; }
  level() { return this.a.team || this.a.isPlayer ? this.m.level : CREW; }
  foes() { return this.m.actors.filter((o) => o.alive && o.team !== this.a.team); }
  hurt(by) { if (!by || by === this.a) return; this.report(by, 0.7); if (!this.tgt) { this.wantYaw = Math.atan2(-(by.p.x - this.a.p.x), -(by.p.z - this.a.p.z)); this.think = Math.min(this.think, 0.12); } }
  report(e, fuzz = 0) { const k = { x: e.p.x + (R() - 0.5) * fuzz * 2, y: e.p.y, z: e.p.z + (R() - 0.5) * fuzz * 2, t: this.m.t, e }; this.last = k; for (const o of this.m.actors) if (o !== this.a && o.team === this.a.team && o.alive && !o.isPlayer && (!o.brain.last || this.m.t - o.brain.last.t > 1.6) && Math.hypot(o.p.x - this.a.p.x, o.p.z - this.a.p.z) < 24) o.brain.last = { ...k, heard: true }; }
  clearOut(s) { const p = this.a.p; if (Math.abs(p.x - s.x) < 3.9 && Math.abs(p.z - s.z) < 2.2) { const z = s.z + (p.z > s.z ? 1 : -1) * 2.5; this.go(p.x, z); this.goal = { x: p.x, z, why: 'load' }; this.cover = null; this.hold = 0; } else if (this.path) this.path = null; }
  sees(e, y) { const a = this.a; return clear(a.p.x, a.p.y + a.eye, a.p.z, e.p.x, e.p.y + y, e.p.z); }
  go(x, z, cost) { const p = this.m.grid.path(this.a.p.x, this.a.p.z, x, z, cost); this.path = p; this.pi = p ? 1 : 0; return !!p; }
  // cost of walking where `k` could see
  exposure(k, w) { const g = this.m.grid, c = this.costs || (this.costs = new Float32Array(NX * NZ)); for (let i = 0; i < c.length; i++) c[i] = 0; for (let j = 1; j < NZ; j += 2) for (let i = 1; i < NX; i += 2) { const q = j * NX + i; if (!g.ok[q]) continue; const x = g.x(q), z = g.z(q), d = Math.hypot(x - k.x, z - k.z), v = d < 30 && clear(k.x, k.y + 1.5, k.z, x, g.h[q] + 1.2, z) ? w * (d < 9 ? 1.6 : 1) : 0; for (const [u, t] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) c[q + u + t * NX] = v; } return c; }
  findCover(k, reach) { const g = this.m.grid, p = this.a.p; let best = null, bs = 1e9; for (let n = 0; n < 46; n++) { const a = R() * 6.283, r = Math.sqrt(R()) * reach, c = g.cell(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); if (!g.ok[c]) continue; const x = g.x(c), z = g.z(c), h = g.h[c], dk = Math.hypot(x - k.x, z - k.z); if (dk < 3.5) continue; if (clear(k.x, k.y + 1.5, k.z, x, h + 0.75, z)) continue; const low = clear(k.x, k.y + 1.5, k.z, x, h + 1.58, z); let peek = null; if (!low) { const l = dk || 1, ax = -(z - k.z) / l, az = (x - k.x) / l; for (const s of [this.side, -this.side]) { const q = g.cell(x + ax * s * 0.95, z + az * s * 0.95); if (g.ok[q] && Math.abs(g.h[q] - h) < 0.1 && clear(k.x, k.y + 1.5, k.z, g.x(q), h + 1.5, g.z(q))) { peek = { x: g.x(q), z: g.z(q) }; break; } } if (!peek) continue; }
      let q = Math.hypot(x - p.x, z - p.z) + Math.abs(dk - (this.a.w === 2 ? 19 : this.a.w === 1 ? 6 : 11)) * 0.35 + (Math.abs(h - p.y) > 0.3 ? 2.5 : 0); for (const o of this.m.actors) if (o !== this.a && o.alive && o.team === this.a.team && Math.hypot(o.p.x - x, o.p.z - z) < 1.8) q += 7; if (q < bs) { bs = q; best = { x, z, y: h, low, peek }; } } return best; }
  decide() {
    const a = this.a, m = this.m, k = this.last && m.t - this.last.t < 14 ? this.last : null, s = a.team ? 1 : -1; this.crouch = 0;
    if (this.goal && this.goal.why === 'load' && this.path) return;
    if (this.tgt) { const d = Math.hypot(this.tgt.p.x - a.p.x, this.tgt.p.z - a.p.z), weak = a.hp < 45 || a.rl >= 0 || a.ammo === 0; if (a.w === 1 && !weak && d > 5) { this.cover = null; this.go(this.tgt.p.x, this.tgt.p.z); this.goal = { why: 'rush' }; return; } if (!this.cover && (weak || R() < 0.42)) { const c = this.findCover({ x: this.tgt.p.x, y: this.tgt.p.y, z: this.tgt.p.z }, weak ? 9 : 5.5); if (c && this.go(c.x, c.z)) { this.cover = c; this.goal = { why: 'cover' }; this.hold = 2.5 + R() * 3; } } return; }
    if (this.cover && this.hold > 0) return; this.cover = null; if (this.path && this.goal && this.goal.why !== 'rush' && this.goal.why !== 'cover') return;
    if (k) {
      if (this.role === 'flank' || (this.role === 'push' && R() < 0.4)) { const c = this.exposure(k, 5), ang = Math.atan2(a.p.z - k.z, a.p.x - k.x) + this.side * (1.3 + R() * 0.9), x = clamp(k.x + Math.cos(ang) * 6, -19.5, 19.5), z = clamp(k.z + Math.sin(ang) * 6, -9.6, 9.6); this.side *= R() < 0.35 ? -1 : 1; if (this.go(x, z, c)) { this.goal = { why: 'flank' }; return; } }
      if (this.role === 'hold' || a.w === 2) { const c = this.findCover(k, 10); if (c && this.go(c.x, c.z)) { this.cover = c; this.hold = 4 + R() * 4; this.goal = { why: 'cover' }; return; } }
      if (this.go(k.x, k.z)) { this.goal = { why: 'seek' }; return; }
    }
    const fwd = this.role === 'hold' ? -0.2 : 0.75, half = R() < 0.5 + fwd * 0.5 ? -s : s, q = POSTS[Math.floor(R() * POSTS.length)]; const x = half < 0 ? q[0] : -q[0], z = half < 0 ? q[1] : -q[1]; if (this.go(x + (R() - 0.5), z + (R() - 0.5))) this.goal = { why: 'post' };
  }
  sense(dt) {
    const a = this.a, m = this.m, L = this.level(); let best = null, bs = 1e9; const fx = -Math.sin(a.yaw), fz = -Math.cos(a.yaw);
    for (const e of this.foes()) { const dx = e.p.x - a.p.x, dz = e.p.z - a.p.z, d = Math.hypot(dx, dz) || 1, c = (dx * fx + dz * fz) / d; const vis = d < 45 && (c > 0.2 || d < 2.2) && (this.sees(e, e.eye) || this.sees(e, e.eye * 0.68)); let s = this.seenT.get(e) || 0; s = vis ? s + dt * (1.35 - d * 0.018) * (c > 0.75 ? 1.25 : 0.75) * (e.crouch > 0.5 ? 0.8 : 1) : Math.max(0, s - dt * 0.8); this.seenT.set(e, Math.min(s, 1.6));
      if (!vis && m.t - e.noise < 0.35 && d < 22 && (!this.last || m.t - this.last.t > 1.2)) this.report(e, 2.2 + d * 0.08);
      if (vis && s > L.react) { const q = d - (e === this.tgt ? 5 : 0) + (e.hp < 40 ? -3 : 0); if (q < bs) { bs = q; best = e; } } }
    if (best !== this.tgt) { if (best) { this.track = 0; this.ex = (R() - 0.5) * 2.4; this.ey = (R() - 0.5) * 2; this.pause = 0.06 + R() * 0.14; this.burst = 0; if (this.goal && this.goal.why !== 'cover' && this.goal.why !== 'load') { this.path = null; } this.think = Math.min(this.think, 0.08); } this.tgt = best; if (!best) this.lost = 0; } if (best) this.report(best); else this.lost += dt;
  }
  tick(dt) {
    const a = this.a, m = this.m, g = m.guns[a.w], L = this.level(); if (m.over) { a.v.x *= 0.85; a.v.z *= 0.85; a.raise += (0 - a.raise) * 0.06; return; }
    this.look -= dt; if (this.look <= 0) { this.look = 0.1; this.sense(0.1); } this.think -= dt; if (this.think <= 0) { this.think = 0.45 + R() * 0.4; if (this.wait > 0) this.wait -= 0.5; else this.decide(); }
    const T = this.tgt; let mx = 0, mz = 0, sp = 4.3, want = null; this.hold -= dt;
    if (a.ammo === 0 && a.rl < 0) a.rl = 0; else if (!T && a.rl < 0 && a.ammo < g.cap * 0.45 && this.lost > 1.5) a.rl = 0;
    const path = this.path; if (path) { const q = path[this.pi]; if (!q) { this.path = null; if (this.goal && this.goal.why !== 'cover') { this.goal = null; this.wait = R() * 0.9; this.think = Math.min(this.think, 0.35); } } else { const dx = q.x - a.p.x, dz = q.z - a.p.z, l = Math.hypot(dx, dz); if (l < 0.22) this.pi++; else { mx = dx / l; mz = dz / l; } want = Math.atan2(-dx, -dz); if (this.pi < path.length - 1 && l < 1.1) { const n = path[this.pi + 1]; want = Math.atan2(-(n.x - a.p.x), -(n.z - a.p.z)); } } this.stuck += dt; if (this.stuck > 0.9) { if (Math.hypot(a.p.x - this.sx, a.p.z - this.sz) < 0.3) { this.path = null; this.goal = null; this.cover = null; mx = R() - 0.5; mz = R() - 0.5; } this.sx = a.p.x; this.sz = a.p.z; this.stuck = 0; } }
    a.crouch = 0;
    if (!this.path && this.cover && this.hold > 0) {                          // at the cover: duck to reload and between bursts, come up or lean out to fire
      const c = this.cover, k = this.last; this.up -= dt; const out = this.up > 0 && a.rl < 0; if (this.up < -(0.7 + (a.hp < 45 ? 1.4 : 0.35))) this.up = 1.1 + R() * 1.3; if (k) want = Math.atan2(-(k.x - a.p.x), -(k.z - a.p.z)); if (c.low) a.crouch = out ? 0 : 1; else { const q = out ? c.peek : c, dx = q.x - a.p.x, dz = q.z - a.p.z, l = Math.hypot(dx, dz); if (l > 0.12) { mx = dx / l; mz = dz / l; sp = 2.4; } } if (a.hp < 40 && T) this.hold = Math.max(this.hold, 1);
    } else if (T && !this.path) {                                              // caught in the open: keep moving sideways
      this.strafeT -= dt; if (this.strafeT < 0) { this.strafeT = 0.4 + R() * 0.8; this.strafe = R() < 0.6 ? -this.strafe : this.strafe; this.duck = R() < 0.18; } const dx = T.p.x - a.p.x, dz = T.p.z - a.p.z, l = Math.hypot(dx, dz) || 1, adv = l > (a.w === 1 ? 4 : 13) ? 0.5 : l < 4 ? -0.4 : 0; mx = -dz / l * this.strafe + dx / l * adv; mz = dx / l * this.strafe + dz / l * adv; const n = Math.hypot(mx, mz) || 1; mx /= n; mz /= n; sp = a.w === 2 ? 1.4 : 2.7; a.crouch = this.duck && a.w !== 1 ? 1 : 0; const c = m.grid.cell(a.p.x + mx * 0.6, a.p.z + mz * 0.6); if (!m.grid.ok[c] || Math.abs(m.grid.h[c] - a.p.y) > 0.3) { this.strafe *= -1; mx = mz = 0; } }
    if (T) sp = Math.min(sp, this.path && a.hp < 45 ? 4.2 : 3.1); if (a.crouch > 0.5) sp *= 0.5; const ac = 1 - Math.exp(-dt * 9); a.v.x += (mx * sp - a.v.x) * ac; a.v.z += (mz * sp - a.v.z) * ac;
    // eyes and sights
    let ty = 0, turn = 6.5, sprint = false; if (T) { const dx = T.p.x + T.v.x * 0.04 - a.p.x, dz = T.p.z + T.v.z * 0.04 - a.p.z, d = Math.hypot(dx, dz), aimY = T.p.y + T.eye * (a.w === 2 ? 0.86 : 0.76); this.track += dt; const er = L.err * (0.32 + Math.exp(-this.track / L.settle) * 1.5) * (1 + Math.hypot(T.v.x, T.v.z) * 0.13) * (a.w === 1 ? 0.7 : 1); this.ex += (Math.sin(m.t * 1.9 + a.i * 2) * 1.1 - this.ex) * dt * 1.6; this.ey += (Math.sin(m.t * 2.3 + a.i) * 0.7 - this.ey) * dt * 1.6; want = Math.atan2(-dx, -dz) + this.ex * er; ty = Math.atan2(aimY - (a.p.y + a.eye), d) + this.ey * er * 0.6; turn = 11; }
    else if (this.wantYaw !== null) { want = this.wantYaw; turn = 9; if (Math.abs(wrap(want - a.yaw)) < 0.12) this.wantYaw = null; } else if (this.path && this.last && m.t - this.last.t < 5 && Math.hypot(this.last.x - a.p.x, this.last.z - a.p.z) < 14 && clear(a.p.x, a.p.y + 1.5, a.p.z, this.last.x, this.last.y + 1.3, this.last.z)) { want = Math.atan2(-(this.last.x - a.p.x), -(this.last.z - a.p.z)); } else sprint = !!this.path;
    if (want === null) want = a.yaw + Math.sin(m.t * 0.7 + a.i * 1.7) * 0.012; const dy = wrap(want - a.yaw); a.yaw = wrap(a.yaw + clamp(dy * (1 - Math.exp(-dt * turn)), -dt * 7, dt * 7)); a.pitch += (ty - a.pitch) * (1 - Math.exp(-dt * 10)); const up = T || (this.last && m.t - this.last.t < 4) ? 1 : sprint ? 0.05 : 0.6; a.raise += (up - a.raise) * (1 - Math.exp(-dt * 7));
    // trigger
    this.pause -= dt; if (T && a.rl < 0 && a.ammo > 0 && a.cd <= 0 && this.pause <= 0 && a.raise > 0.85 && Math.abs(dy) < 0.16 && a.crouch < 0.5 + (this.cover ? 0 : 1)) { const d = Math.hypot(T.p.x - a.p.x, T.p.z - a.p.z); if (a.w === 1 && d > 15) return; const cp = Math.cos(a.pitch), dir = { x: -Math.sin(a.yaw) * cp, y: Math.sin(a.pitch), z: -Math.cos(a.yaw) * cp }; this.shoot(dir, g, d); }
  }
  shoot(d, g, dist) {
    const a = this.a, V = a.p.constructor, from = new V(a.p.x, a.p.y + a.eye, a.p.z), dir = new V(d.x, d.y, d.z), h = ray(from.x, from.y, from.z, d.x, d.y, d.z, 60); if (h.t < Math.min(1.2, dist - 0.5)) return;
    const mz = new V(...g.muzzle).applyQuaternion(a.rig.gunQ).add(a.rig.gunP); this.m.fire(a, from, dir, g.pellets ? g.spread : a.w === 2 ? 0.004 : 0.011, mz); this.m.fx.flash(mz, dir, a.w); this.burst++; const n = a.w === 0 ? 3 + Math.floor(R() * 4) : 1; if (this.burst >= n) { this.burst = 0; this.pause = a.w === 0 ? 0.28 + R() * 0.45 : a.w === 2 ? 0.75 + R() * 0.7 : 0.15 + R() * 0.3; this.ex += (R() - 0.5) * 0.9; this.ey += (R() - 0.5) * 0.7; }
  }
}
