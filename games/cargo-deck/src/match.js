// The skirmish: who is on deck, what a shot does, where people come back, and the crane that rearranges it all.
import { THREE, clamp, smooth } from '../../../arcade/gfx/kit.js';
import { HY, CH, SLOTS, load } from './layout.js';
import { ray, clear, ground, move, Grid } from './physics.js';
import { Rig } from './rig.js';
import { HOLD, wrist } from './view.js';
import { Brain } from './bots.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V();
export const GOAL = 40, TIME = 330, BACK = 5;
export const NAMES = [['You', 'Ines', 'Tomas', 'Okoro'], ['Raske', 'Volkan', 'Dima', 'Sable']];
export const LEVELS = { easy: { react: 0.75, err: 0.1, dmg: 0.4, settle: 1.9 }, normal: { react: 0.52, err: 0.072, dmg: 0.55, settle: 1.4 }, hard: { react: 0.34, err: 0.05, dmg: 0.72, settle: 0.95 } }, CREW = { react: 0.6, err: 0.076, dmg: 0.55, settle: 1.5 };
const LOAD = [[0, 1, 0, 2], [0, 1, 2, 0]];                                     // weapon of each soldier

export class Match {
  constructor({ scene, bodies, bodyMats, guns, gunMat, crane, fx, sound, hooks }) {
    Object.assign(this, { scene, guns, crane, fx, sound, hooks }); this.grid = new Grid(); this.t = 0; this.level = LEVELS.normal; this.score = [0, 0]; this.over = false; this.attract = true; this.actors = [];
    const holds = guns.map((g, i) => ({ grip: wrist(g, HOLD[i].r).w.toArray(), fore: wrist(g, HOLD[i].l, true).w.toArray() }));
    for (let team = 0; team < 2; team++) for (let i = 0; i < 4; i++) {
      const w = LOAD[team][i], r = new Rig(bodies[0].geos[team], bodyMats.solid, scene), lo = new THREE.SkinnedMesh(bodies[1].geos[team], bodyMats.solid); lo.bind(r.mesh.skeleton, new THREE.Matrix4()); lo.bindMode = 'detached'; lo.frustumCulled = false; lo.castShadow = lo.receiveShadow = true; scene.add(lo);
      const gun = new THREE.Mesh(guns[w].one, gunMat); gun.castShadow = gun.receiveShadow = true; gun.frustumCulled = false; scene.add(gun);
      const a = { team, i, name: NAMES[team][i], p: V(), v: V(), yaw: 0, pitch: 0, h: 1.75, eye: 1.62, ground: true, lift: 0, hp: 100, alive: false, back: 0, w, ammo: 30, rl: -1, cd: 0, rig: r, lo, gun, holds, fade: bodyMats.fade(), crouch: 0, raise: 1, recoil: 0, flinch: 0, hurtT: 9, shield: 0, kills: 0, deaths: 0, noise: -9, step: 0, by: new Map(), vis: true }; a.brain = new Brain(a, this); this.actors.push(a);
    }
    this.me = this.actors[0]; this.cr = { s: 'rest', t: 0, slot: 0, next: 26, sway: 0, sv: 0, dir: 1, y: HY, w: 0, by: null };
  }
  start(level, attract) { this.level = LEVELS[level] || LEVELS.normal; this.attract = !!attract; this.score = [0, 0]; this.t = 0; this.over = false; this.extra = false; for (const a of this.actors) { a.kills = a.deaths = 0; a.rig.rag = null; a.alive = false; a.isPlayer = !attract && a === this.me; this.spawn(a, true); } if (attract) for (const [i, x, y, z, yaw] of [[1, -12.9, HY, 3.0, -1.35], [2, -9.9, 0, 8.45, -1.75], [3, -14.6, 0, 8.3, -1.4]]) { const a = this.actors[i]; a.p.set(x, y, z); a.yaw = yaw; a.brain.wait = 5 + i; } Object.assign(this.cr, { s: 'rest', t: 0, slot: 0, next: attract ? 7 : 26, sway: 0, sv: 0, by: null }); this.crane.pose(this.crane.a[0], HY); this.grid.build(); }
  spawn(a, first) {
    const s = a.team ? 1 : -1, zs = [3.4, -1.9, 1.7, -4.2, 5.0, -7.9, 7.6]; let best = null, bs = -1e9; zs.forEach((z, k) => { for (const x of [19.55, 16.95]) { const c = this.grid.near(s * x, -s * z); if (c < 0) return; const px = this.grid.x(c), pz = this.grid.z(c); let q = first ? -Math.abs(k - a.i) * 3 : Math.random() * 2; for (const o of this.actors) { if (!o.alive || o === a) continue; const d = Math.hypot(o.p.x - px, o.p.z - pz); if (o.team === a.team) q -= d < 1.2 ? 40 : 0; else { q += Math.min(d, 16) * 0.8; if (d < 26 && clear(o.p.x, o.p.y + 1.5, o.p.z, px, 1.4, pz)) q -= 14; } } if (q > bs) { bs = q; best = [px, pz, this.grid.h[c]]; } } });
    a.p.set(best[0], best[2], best[1]); a.v.set(0, 0, 0); a.yaw = a.team ? Math.PI / 2 : -Math.PI / 2; a.pitch = 0; a.hp = 100; a.alive = true; a.ammo = this.guns[a.w].cap; a.rl = -1; a.cd = 0.3; a.crouch = 0; a.shield = 1.6; a.hurtT = 9; a.ground = true; a.lift = 0; a.rig.rag = null; a.by.clear(); a.brain.reset(); a.gunFall = null; for (const m of [a.rig.mesh, a.lo]) m.material = a.solid || (a.solid = m.material); if (a.isPlayer) this.hooks.spawned(a);
  }
  arm(a, w) { a.w = w; a.ammo = this.guns[w].mag; a.rl = -1; a.gun.geometry = this.guns[w].one; }
  // ---------- shooting ----------
  // nearest person along a ray; the pose of the moment decides, limb by limb
  people(o, d, max, who) {
    let best = max, hit = null; const cap = (A, B, r, part, a) => { const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, wx = o.x - A.x, wy = o.y - A.y, wz = o.z - A.z, uu = ux * ux + uy * uy + uz * uz, ud = ux * d.x + uy * d.y + uz * d.z, uw = ux * wx + uy * wy + uz * wz, dw = d.x * wx + d.y * wy + d.z * wz, D = uu - ud * ud; let s = D > 1e-6 ? (uw - ud * dw) / D : 0; s = clamp(s); const t = Math.max(0, ud * s - dw), x = wx + d.x * t - ux * s, y = wy + d.y * t - uy * s, z = wz + d.z * t - uz * s, q = x * x + y * y + z * z; if (q > r * r) return; const e = t - Math.sqrt(r * r - q); if (e < best && t > 0) { best = Math.max(0, e); hit = { a, part, t: best }; } };
    for (const a of this.actors) { if (!a.alive || a.team === who.team || a === who) continue; const wx = a.p.x - o.x, wz = a.p.z - o.z, al = wx * d.x + wz * d.z; if (al < -1.5) continue; const px = wx - d.x * al, pz = wz - d.z * al; if (px * px + pz * pz > 2.6 && Math.hypot(d.x, d.z) > 0.6) continue;
      if (a.isPlayer) { const y = a.p.y + a.eye; cap(_a.set(a.p.x, y + 0.03, a.p.z), _b.set(a.p.x, y - 0.03, a.p.z), 0.125, 'head', a); cap(_a.set(a.p.x, y - 0.3, a.p.z), _b.set(a.p.x, a.p.y + a.eye * 0.55, a.p.z), 0.215, 'body', a); cap(_a.set(a.p.x, a.p.y + a.eye * 0.5, a.p.z), _b.set(a.p.x, a.p.y + 0.1, a.p.z), 0.14, 'legs', a); continue; }
      const p = a.rig.p; cap(_a.copy(p.head).setY(p.head.y + 0.11), _b.copy(p.head).setY(p.head.y + 0.07), 0.132, 'head', a); cap(p.hips, p.neck, 0.185, 'body', a); for (const s of ['L', 'R']) { cap(p['leg' + s], p['shin' + s], 0.095, 'legs', a); cap(p['shin' + s], p['foot' + s], 0.08, 'legs', a); cap(p['arm' + s], p['fore' + s], 0.07, 'arms', a); cap(p['fore' + s], p['hand' + s], 0.06, 'arms', a); } }
    return hit;
  }
  // one trigger pull. `dir` is where the sights point, `spread` the cone around it
  fire(a, from, dir, spread, muzzle) {
    const g = this.guns[a.w]; a.ammo--; a.cd = g.rate; a.noise = this.t; a.recoil = 1; a.shield = 0; const n = g.pellets || 1, res = { hit: false, kill: false, head: false }, hits = new Map(); this.sound.shot(a.w, a.isPlayer ? 0 : this.hooks.pan(a.p), a.isPlayer ? 0 : this.hooks.dist(a.p));
    for (let k = 0; k < n; k++) { const d = _c.clone().copy(dir), r = Math.sqrt(Math.random()) * spread, t = Math.random() * 6.2832, ux = Math.abs(d.y) < 0.9 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0), uy = d.clone().cross(ux); d.addScaledVector(ux, Math.cos(t) * r).addScaledVector(uy, Math.sin(t) * r).normalize();
      const w = ray(from.x, from.y, from.z, d.x, d.y, d.z, 120), wt = w.t, ws = w.s, nn = V(w.nx, w.ny, w.nz), h = this.people(from, d, wt, a), end = from.clone().addScaledVector(d, h ? h.t : wt); if (n === 1 || k % 3 === 0) this.fx.tracer(muzzle, end, a.isPlayer ? 0.55 : 1, n > 1);
      if (h) { const far = clamp((h.t - g.near) / (g.far - g.near)), m = (h.part === 'head' ? g.head : h.part === 'body' ? 1 : h.part === 'arms' ? 0.8 : 0.72) * (1 + (g.low - 1) * far) * g.dmg * (a.isPlayer || h.a.team === 1 && a.team === 0 && this.attract ? 1 : h.a.isPlayer ? this.level.dmg : 0.48); const q = hits.get(h.a) || { d: 0, head: false, at: end }; q.d += m; q.head = q.head || h.part === 'head'; hits.set(h.a, q); this.fx.puff(end, d); }
      else if (ws) { this.fx.impact(end, nn, ws.mat || 'steel', n > 1 ? 0.7 : 1); if (k === 0) this.sound.clang(this.hooks.pan(end), this.hooks.dist(end), ws.mat); }
      if (!a.isPlayer && !this.attract && k === 0) { const m = this.me; if (m.alive && a.team !== m.team) { _a.set(m.p.x, m.p.y + m.eye, m.p.z).sub(from); const al = _a.dot(d); if (al > 2 && al < (h ? h.t : wt) + 1) { const off = _a.addScaledVector(d, -al).length(); if (off < 1.1 && !(h && h.a === m)) this.sound.whip(this.hooks.pan(a.p)); } } } }
    for (const [b, q] of hits) { res.hit = true; res.head = q.head; if (this.damage(b, q.d, a, q.head, dir)) res.kill = true; } return res;
  }
  damage(b, d, by, head, dir, how) {
    if (!b.alive || this.over) return false; if (b.shield > 0) d *= 0.15; b.hp -= d; b.hurtT = 0; b.flinch = 1; b.by.set(by, this.t); b.brain.hurt(by); if (b.isPlayer) this.hooks.hurt(d, by);
    if (b.hp > 0) return false; b.alive = false; b.hp = 0; b.deaths++; b.back = BACK; if (b.isPlayer) for (let k = 0; k < 30; k++) b.rig.pose({ pos: b.p, yaw: b.yaw, pitch: b.pitch, vx: 0, vz: 0, crouch: b.crouch, raise: 1, reload: -1, ground: true, lift: 0 }, 1 / 30, b.holds[b.w]); const f = (dir ? _a.copy(dir) : _a.set(0, 0, 0)).clone().multiplyScalar(how ? 0.4 : 1.6); f.y += 0.5; b.rig.drop({ v: b.v.clone().multiplyScalar(0.8), f }); b.gunFall = { p: b.rig.gunP.clone(), v: b.v.clone().multiplyScalar(0.6).add(V((Math.random() - 0.5) * 1.4, 1.2, (Math.random() - 0.5) * 1.4)), w: 3 + Math.random() * 5, t: 0 }; if (b.isPlayer) this.hooks.died(by, how);
    const team = 1 - b.team; this.score[team]++; if (by && by !== b) by.kills++; this.sound.fall(this.hooks.pan(b.p), this.hooks.dist(b.p)); this.hooks.kill(by, b, head, how); for (const [o, t] of b.by) if (o && o !== by && o.isPlayer && this.t - t < 8) this.hooks.assist(b); if (!this.attract && (this.score[team] >= GOAL || this.extra)) this.finish(); return true;
  }
  finish() { if (this.over) return; this.over = true; this.hooks.over(this.score[0] > this.score[1] ? 1 : this.score[0] < this.score[1] ? -1 : 0); }
  // ---------- crane ----------
  call(by) { const c = this.cr; if (c.s !== 'rest' || c.cool > 0) return false; Object.assign(c, { s: 'bell', t: 0, by }); this.sound.bell(); this.hooks.crane('bell'); return true; }
  craneTick(dt) {
    const c = this.cr, K = this.crane, a0 = K.a[c.slot], top = HY + CH * 2 + 1.1; c.t += dt; c.cool = Math.max(0, (c.cool || 0) - dt); let ang = a0, y = HY, acc = 0; const near = this.hooks.dist(_a.set(load.x0 + 3, 2, load.z0 + 1.2));
    if (c.s === 'rest') { c.next -= dt; if (c.next <= 0) this.call(null); this.sound.motor(0, 0, 0); }
    else if (c.s === 'bell') { if (c.t > 2.6) { c.s = 'lift'; c.t = 0; this.sound.thud(near, 0.5); } }
    else if (c.s === 'lift') { const k = Math.min(1, c.t / 5.2); y = HY + (top - HY) * smooth(0, 1, k); if (k > 0.22 && !c.open) { c.open = true; this.grid.build(null, SLOTS[c.slot]); } if (k >= 1) { c.s = 'slew'; c.t = 0; c.dir = Math.random() < 0.5 ? 1 : -1; } this.sound.motor(0.5, this.hooks.pan(_a), near); }
    else if (c.s === 'slew') { const k = Math.min(1, c.t / 8.5), e = smooth(0, 1, k); ang = a0 + Math.PI * e * c.dir; y = top; acc = (6 - 12 * k) * Math.PI / 72 * c.dir * 7.4; if (k >= 1) { c.s = 'lower'; c.t = 0; c.slot = 1 - c.slot; c.open = false; this.grid.build(SLOTS[c.slot]); for (const a of this.actors) a.brain.clearOut(SLOTS[c.slot]); ang = K.a[c.slot]; this.hooks.crane('lower'); this.sound.bell(true); } this.sound.motor(0.8, this.hooks.pan(_a), near); }
    else if (c.s === 'lower') { const k = Math.min(1, c.t / 5.4); y = top + (HY - top) * (k < 0.9 ? smooth(0, 1, k / 0.9) * 0.985 : 0.985 + (k - 0.9) * 0.15); this.sound.motor(0.55, this.hooks.pan(_a), near); const q = SLOTS[c.slot]; for (const a of this.actors) if (a.alive && Math.abs(a.p.x - q.x) < 3.2 && Math.abs(a.p.z - q.z) < 1.4 && y < a.p.y + (a.h - 0.1)) this.damage(a, 999, c.by && c.by.team !== a.team ? c.by : null, false, null, 'load'); if (k >= 1) { c.s = 'rest'; c.t = 0; c.next = 30; c.cool = 6; c.by = null; y = HY; K.pose(ang, HY); this.grid.build(null, q); this.sound.thud(near, 1.4); this.fx.dust(q.x, HY, q.z); this.hooks.shake(clamp(0.5 - near * 0.025, 0, 0.4)); this.hooks.crane('down'); } }
    c.sv += (-c.sway * 0.9 - c.sv * 0.42 - acc) * dt; c.sway += c.sv * dt; const loose = c.s === 'slew' ? 1 : c.s === 'lower' ? 1 - smooth(0, 0.6, c.t / 5.4) : c.s === 'lift' ? smooth(0.2, 1, c.t / 5.2) : 0; K.pose(ang, y, c.sway * loose, c.sway * 0.03 * loose);
  }
  // ---------- a step ----------
  tick(dt, t) {
    this.now = t; if (!this.over) this.t += dt; this.craneTick(dt); if (!this.attract && !this.over && this.t >= TIME && !this.extra) { if (this.score[0] !== this.score[1]) this.finish(); else { this.extra = true; this.hooks.extra(); } } if (this.extra && this.t > TIME + 45) this.finish(); if (this.attract && Math.max(...this.score) > 60) this.score = [0, 0];
    for (const a of this.actors) {
      a.hurtT += dt; a.shield -= dt; a.cd -= dt; a.recoil *= Math.exp(-dt * 16); a.flinch *= Math.exp(-dt * 9); a.lift *= Math.exp(-dt * 12);
      if (!a.alive) { if (a.rig.rag) a.rig.fall(dt, (x) => ground(x.x, x.z, x.y)); a.back -= dt; if (a.back <= 0 && !this.over) this.spawn(a); }
      else if (!a.isPlayer) { a.brain.tick(dt); if (a.rl >= 0) { a.rl += dt / this.guns[a.w].reload; if (a.rl >= 1) { a.rl = -1; a.ammo = this.guns[a.w].cap; } } a.v.y -= 15 * dt; a.h = a.crouch > 0.5 ? 1.2 : 1.75; move(a, dt); a.eye += ((a.crouch > 0.5 ? 1.12 : 1.62) - a.eye) * (1 - Math.exp(-dt * 9)); a.rig.pose({ pos: a.p, yaw: a.yaw, pitch: a.pitch, vx: a.v.x, vz: a.v.z, crouch: a.crS = (a.crS || 0) + (a.crouch - (a.crS || 0)) * (1 - Math.exp(-dt * 9)), raise: a.raise, reload: a.rl, flinch: a.flinch, recoil: a.recoil, ground: a.ground, lift: a.lift }, dt, a.holds[a.w]); const sp = Math.hypot(a.v.x, a.v.z); a.step += sp * dt; if (a.step > 1.75) { a.step = 0; if (sp > 2) this.sound.step(sp, this.hooks.pan(a.p), this.hooks.dist(a.p)); } if (a.hurtT > 6 && a.hp < 100) a.hp = Math.min(100, a.hp + dt * 12); }
      if (a.gunFall) { const f = a.gunFall; f.t += dt; f.v.y -= 9.8 * dt; f.p.addScaledVector(f.v, dt); const g = ground(f.p.x, f.p.z, f.p.y) + 0.035; if (f.p.y < g) { f.p.y = g; f.v.set(0, 0, 0); f.lay = true; } }
    }
    for (let i = 0; i < 8; i++) for (let k = i + 1; k < 8; k++) { const a = this.actors[i], b = this.actors[k]; if (!a.alive || !b.alive || Math.abs(a.p.y - b.p.y) > 1.2) continue; const dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = Math.hypot(dx, dz); if (d < 0.62 && d > 0.001) { const s = (0.62 - d) * 4 / d; if (!a.isPlayer) { a.v.x -= dx * s; a.v.z -= dz * s; } if (!b.isPlayer) { b.v.x += dx * s; b.v.z += dz * s; } } }
  }
  draw(cam, dt) {
    const k = cam.fov / 60; for (const a of this.actors) { const show = a.isPlayer ? !a.alive && a.rig.rag : a.alive || a.rig.rag, d = a.p.distanceTo(cam.position) * k, hi = d < 12.5, m = a.rig.mesh; m.visible = !!show && hi; a.lo.visible = !!show && !hi; a.gun.visible = !!show; if (!show) continue; a.rig.flush(); if (!a.alive && a.back < 0.7) { m.material = a.lo.material = a.fade; a.fade.opacity = clamp(a.back / 0.7); if (a.back < 0.35) a.gun.visible = false; }
      if (a.alive) { a.gun.position.copy(a.rig.gunP); a.gun.quaternion.copy(a.rig.gunQ); } else if (a.gunFall) { a.gun.position.copy(a.gunFall.p); if (!a.gunFall.lay) a.gun.rotateZ(dt * a.gunFall.w); else { a.gun.rotation.set(0, a.gun.rotation.y, Math.PI / 2 * 0.98, 'YXZ'); } } }
  }
}
