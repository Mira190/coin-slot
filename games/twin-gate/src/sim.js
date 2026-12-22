// The game without its picture: player, weight, doors, water jet and wheel, stepped at 120 Hz.
import * as THREE from 'three';
import { boxes, pools, inWell, ladder, plate, weightHome, bench, jet, wheel, doors, landings, WATER } from './level.js';
import { GRAVITY, STEP, dynamic, moveBody, ray, boxOf, hits } from './physics.js';
import { gates, linked, crossed, settle, xfPoint, xfDir, xfQuat, copperAt, fit, put, close } from './gates.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const UP = V(0, 1, 0), ID = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _f = V(), _u = V(), _d = V(), _a = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const WALK = 4.4, JUMP = 4.9, EYE = 0.72, TERMINAL = 32;

export const on = new Proxy({}, { get: (t, k) => t[k] || (() => {}) });           // sound and effects hook in here
export const pl = { p: V(), v: V(), h: V(0.24, 0.9, 0.24), step: true, yaw: 0, pitch: 0, residual: new THREE.Quaternion(), up: V(0, 1, 0), ground: null, airT: 0, bob: 0, bobA: 0, dip: 0, shift: V(), wet: 0, climb: false, jumpT: 0, prev: V() };
export const weight = { p: V(), v: V(), h: V(0.3, 0.3, 0.3), q: new THREE.Quaternion(), held: false, via: -1, far: 0, prev: V(), lost: 0 };
export const S = { t: 0, device: false, gatesPlaced: 0, falls: 0, chamber: 0, seen: 0, pressed: 0, spin: 0, angle: 0, doors: [0, 0, 0], done: false, land: 0, jetHit: null, jetOnWheel: false, jetPath: [] };
export const cmd = { x: 0, z: 0, jump: false };
export const doorBox = doors.map((d) => ({ x0: d.x0, x1: d.x1, y0: d.y0, y1: d.y0 + d.h, z0: d.z0, z1: d.z1, off: false, door: true }));
dynamic.push(...doorBox);

export function reset() {
  Object.assign(S, { t: 0, device: false, gatesPlaced: 0, falls: 0, chamber: 0, seen: 0, pressed: 0, spin: 0, angle: 0, doors: [0, 0, 0], done: false, land: 0, jetHit: null, jetOnWheel: false });
  close(0); close(1); weight.held = false; homeWeight(); doorBox.forEach((b, i) => { b.y0 = doors[i].y0; b.y1 = b.y0 + doors[i].h; });
  // the first pair is already standing when you arrive
  open(0, V(1.75, 1.2, 0), V(0, 0, -1), true); open(1, V(9, 1.2, 1.8), V(1, 0, 0), true);
  gates.forEach((g) => { g.age = 9; }); spawn(0);
}
function open(i, p, dir, quiet) { const h = ray(_a.copy(p).addScaledVector(dir, -1), dir, 3), c = copperAt(h, V().copy(_a).addScaledVector(dir, h ? h.t : 0)); const f = c && fit(i, c, p, dir); if (f) { put(i, f); if (!quiet) on.open(i, f); } return !!f; }
function homeWeight() { weight.p.set(...weightHome); weight.v.set(0, 0, 0); weight.q.identity(); weight.held = false; weight.via = -1; weight.prev.copy(weight.p); }
export function spawn(i) { const l = landings[i]; S.land = i; pl.p.set(l.at[0], l.y + 0.9 + 0.01, l.at[1]); pl.v.set(0, 0, 0); pl.yaw = l.yaw; pl.pitch = 0; pl.residual.identity(); pl.up.copy(UP); pl.shift.set(0, 0, 0); pl.wet = 0; pl.climb = false; pl.prev.copy(pl.p); }

const ypq = (y, p, o) => o.setFromEuler(_e.set(p, y, 0, 'YXZ'));
export const viewQuat = (o = new THREE.Quaternion()) => o.copy(pl.residual).multiply(ypq(pl.yaw, pl.pitch, _q));
function setView(q) {
  _f.set(0, 0, -1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q); _d.set(_f.x * _u.y - _u.x * _f.y, 0, _f.z * _u.y - _u.z * _f.y);
  if (_d.lengthSq() > 1e-8) pl.yaw = Math.atan2(-_d.x, -_d.z); pl.pitch = clamp(Math.asin(clamp(_f.y, -1, 1)), -1.5, 1.5); pl.residual.copy(q).multiply(ypq(pl.yaw, pl.pitch, _q).invert());
}
// Eye position and orientation; if only the head is past a gate, it is given on the far side.
export function eye(out = { p: V(), q: new THREE.Quaternion() }, sway = 1) {
  viewQuat(out.q); const b = pl.bobA * sway; _a.set(1, 0, 0).applyQuaternion(out.q);
  const c = V().copy(pl.p).add(pl.shift); out.p.copy(c).addScaledVector(pl.up, EYE + Math.abs(Math.sin(pl.bob)) * 0.035 * b - 0.02 * b - pl.dip).addScaledVector(_a, Math.sin(pl.bob) * 0.02 * b);
  const g = crossed(c, out.p, 0.3); out.via = g; if (g >= 0) { xfPoint(g, out.p, out.p); xfQuat(g, out.q, out.q); } return out;
}
const _eye = { p: V(), q: new THREE.Quaternion() };

// ---- actions ----
export function aim() { eye(_eye); const d = V(0, 0, -1).applyQuaternion(_eye.q), h = ray(_eye.p, d, 80, (b) => !b.glass || true), p = h ? _eye.p.clone().addScaledVector(d, h.t) : null; return { o: _eye.p.clone(), d, h, p, c: h && copperAt(h, p) }; }
// Shots see the hall without its open gates, so a gate can be shot again where it stands.
export function fire(i) {
  if (!S.device || weight.held || S.done || pl.wet) return false;
  eye(_eye); const d = V(0, 0, -1).applyQuaternion(_eye.q), o = _eye.p.clone(); let h = rayWhole(o, d), p = h ? o.clone().addScaledVector(d, h.t) : o.clone().addScaledVector(d, 40), c = h && copperAt(h, p), f = c && fit(i, c, p, d);
  if (!f) { on.miss(i, o, p, h); return false; } S.gatesPlaced++; put(i, f); on.open(i, f, o); return true;
}
function rayWhole(o, d) { return ray(o, d, 80, (b) => !b.src, boxes); }
export function lookingAt() {
  if (S.done) return null; const a = aim();
  if (weight.held) return 'drop';
  const near = (q, r) => { _a.copy(q).sub(a.o); const t = _a.dot(a.d); return t > 0 && t < 2.6 && _a.addScaledVector(a.d, -t).length() < r && t < (a.h ? a.h.t + 0.5 : 9); };
  if (!S.device && near(V(bench[0], bench[1] + 0.15, bench[2]), 0.55)) return 'device';
  if (near(weight.p, 0.5) || (linked() && gates.some((g) => near(xfPoint(g.i, weight.p), 0.5)))) return 'weight'; return null;
}
export function use() {
  const k = lookingAt();
  if (k === 'drop') { drop(); return k; }
  if (k === 'device') { S.device = true; on.device(); }
  if (k === 'weight') { weight.held = true; weight.far = 0; weight.via = -1; if (weight.p.distanceTo(pl.p) > 3.2) for (const g of gates) if (xfPoint(g.i, weight.p).distanceTo(_eye.p) < 3) weight.via = 1 - g.i; on.grab(); }
  return k;
}
export function drop(push = 0) { if (!weight.held) return; weight.held = false; const m = Math.min(3, weight.v.length()); weight.v.setLength(m || 0); if (push) weight.v.addScaledVector(V(0, 0, -1).applyQuaternion(viewQuat()), push); on.drop(); }

// ---- step ----
const inPool = (x, z) => !inWell(x, z) && pools.some((r) => x > r[0] && x < r[2] && z > r[1] && z < r[3]);
const weightBox = {}, playerBox = {}, wx = [weightBox], px = [playerBox];
function through(b, i) {
  const from = gates[i], to = gates[1 - i], before = b.p.clone(); xfPoint(i, b.p, b.p); xfDir(i, b.v, b.v); void before;
  const raw = b.p.clone(); settle(to, b.p, b.h); return raw.sub(b.p);
}
function playerStep(dt) {
  const v = pl.v; pl.prev.copy(pl.p);
  if (pl.wet) { pl.wet += dt; v.multiplyScalar(Math.exp(-dt * 5)); v.y -= 3 * dt; moveBody(pl, dt); if (pl.wet > 1) { spawn(S.land); on.washed(); } return; }
  const fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), k = S.done ? 0 : 1; let x = (fx * cmd.z - fz * cmd.x) * k, z = (fz * cmd.z + fx * cmd.x) * k; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
  // the ladder in the well: push towards it to climb
  const lad = pl.p.x > ladder.x0 - 0.2 && pl.p.x < ladder.x1 + 0.2 && Math.abs(pl.p.z - ladder.z) < 0.5 && pl.p.y - 0.9 < ladder.y1 && pl.p.y > ladder.y0 && z < -0.3 && v.y > -9;
  pl.climb = lad; if (lad) v.y = 2.6;
  pl.jumpT = cmd.jump ? 0.12 : pl.jumpT - dt; cmd.jump = false;
  if (pl.ground) {
    const hs = Math.hypot(v.x, v.z), acc = hs > WALK + 0.6 ? 16 : 40; let dx = x * WALK - v.x, dz = z * WALK - v.z; const dl = Math.hypot(dx, dz), m = acc * dt; if (dl > m) { dx *= m / dl; dz *= m / dl; } v.x += dx; v.z += dz;
  } else if (l > 0.01) {
    const sp = Math.hypot(v.x, v.z), al = v.x * x + v.z * z; if (sp > 7 && al < 0) { const c = al / sp; x -= v.x / sp * c; z -= v.z / sp * c; }
    const add = 1.8 - (v.x * x + v.z * z); if (add > 0) { const a = Math.min(8 * dt, add); v.x += x * a; v.z += z * a; }
  }
  if (!pl.ground && !lad) {
    v.y -= GRAVITY * dt;
    // a long drop towards a floor gate is steered into it; a flight across it is not
    if (v.y < -4 && Math.hypot(v.x, v.z) < 5.5 && linked()) for (const g of gates) {
      if (g.n.y < 0.7) continue; const h = pl.p.y - g.c.y, ox = g.c.x - pl.p.x, oz = g.c.z - pl.p.z; if (h < 0.3 || Math.hypot(ox, oz) > 1.2 + h * 0.2) continue;
      const t = Math.max(0.08, (v.y + Math.sqrt(v.y * v.y + 2 * GRAVITY * h)) / GRAVITY), c = Math.min(1, dt * 7); v.x += (ox / t - v.x) * c; v.z += (oz / t - v.z) * c; break;
    }
  }
  if (pl.jumpT > 0 && (pl.ground || pl.airT < 0.08)) { v.y = JUMP; pl.jumpT = 0; pl.airT = 1; pl.ground = null; on.jump(); }
  const sp = v.length(); if (sp > TERMINAL) v.multiplyScalar(TERMINAL / sp);
  const was = pl.ground, solidW = !weight.held && !hits(boxOf(pl.p, pl.h, playerBox), boxOf(weight.p, weight.h, weightBox)); boxOf(weight.p, weight.h, weightBox);
  moveBody(pl, dt, solidW ? wx : null);
  if (pl.ground && !was && pl.hitV > 2.5) { pl.dip = Math.min(0.16, pl.hitV * 0.013); on.land(pl.hitV); } pl.airT = pl.ground ? 0 : pl.airT + dt;
  const g = crossed(pl.prev, pl.p, 0.05);
  if (g >= 0) {
    const q = viewQuat(), out = gates[1 - g]; pl.shift.add(_a.set(0, 0, 0)); xfDir(g, pl.shift, pl.shift); pl.shift.add(through(pl, g)); setView(xfQuat(g, q, _q2)); xfDir(g, pl.up, pl.up);
    if (out.n.y > 0.5 && pl.v.y < 6.8) pl.v.y = 6.8; pl.ground = null; pl.airT = 1;
    if (weight.held) weight.via = weight.via === g ? -1 : weight.via < 0 ? 1 - g : weight.via; on.cross(g, pl.v.length());
  }
  const hs = Math.hypot(v.x, v.z), mv = pl.ground && hs > 0.6; pl.bobA += ((mv ? Math.min(1, hs / WALK) : 0) - pl.bobA) * Math.min(1, dt * 8); if (mv) { const a = Math.floor(pl.bob / Math.PI); pl.bob += dt * hs * 1.95; if (Math.floor(pl.bob / Math.PI) !== a) on.step(); }
  if (inPool(pl.p.x, pl.p.z) && pl.p.y - 0.9 < WATER - 0.75) { pl.wet = 0.01; S.falls++; drop(); on.splash(pl.p); }
  else if (pl.p.y < -9) { pl.wet = 0.01; S.falls++; }
  if (pl.ground) landings.forEach((n, i) => { const r = n.r; if (pl.p.x > r[0] && pl.p.x < r[2] && pl.p.z > r[1] && pl.p.z < r[3] && Math.abs(pl.p.y - 0.9 - n.y) < 0.2) { S.land = i; S.chamber = n.n; S.seen = Math.max(S.seen, n.n); } });
  if (pl.p.x < -1.2 && pl.p.y > 4 && !S.done) { S.done = true; on.done(); }
}
function weightStep(dt) {
  const w = weight; w.prev.copy(w.p);
  if (w.held) {
    eye(_eye, 0); const raw = V(0, -0.12, -1.35).applyQuaternion(_eye.q).add(_eye.p); let t = raw, via = w.via; if (_eye.via >= 0) via = via === _eye.via ? via : via; if (via >= 0) t = xfPoint(via, raw);
    if (w.via < 0) { const c = pl.p; const lim = c.y - 0.9 + w.h.y + 0.12; if (t.y < lim && _eye.via < 0) t.y = Math.max(t.y, Math.min(lim, t.y + 0.4)); }
    _d.copy(t).sub(w.p); w.far = _d.length() > 1.1 ? w.far + dt : 0; if (w.far > 0.45) { drop(); } else { w.v.copy(_d).multiplyScalar(14); const m = w.v.length(); if (m > 13) w.v.multiplyScalar(13 / m); }
  } else { w.v.y -= GRAVITY * dt; if (w.ground) { const k = Math.exp(-dt * 9); w.v.x *= k; w.v.z *= k; } }
  const hit = w.v.y; moveBody(w, dt, !w.held && !hits(boxOf(pl.p, pl.h, playerBox), boxOf(w.p, w.h, weightBox)) ? px : null); if (!w.held && w.ground && hit < -2) on.thud(-hit);
  const g = crossed(w.prev, w.p, 0.05); if (g >= 0) { through(w, g); w.q.premultiply(gates[g].Q); if (w.held) w.via = w.via < 0 ? g : -1; }
  if (!w.held) { // settles onto its nearest square stance
    const f = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), V(-1, 0, 0), V(0, -1, 0), V(0, 0, -1)], a = V(0, 1, 0).applyQuaternion(w.q); let b = f[0], bd = -2; for (const c of f) if (c.dot(a) > bd) { bd = c.dot(a); b = c; } w.q.premultiply(_q.setFromUnitVectors(a, b).slerp(ID, 1 - Math.min(1, dt * 9)));
  } else w.q.slerp(_q.setFromEuler(_e.set(0, pl.yaw, 0)), Math.min(1, dt * 5));
  const out = w.p.y < 2.6 || w.p.x < 19 || w.p.z > 7.7; w.lost = out && !w.held ? w.lost + dt : 0; if (w.lost > 1.4) { homeWeight(); on.returned(); }
}
// The jet is a parabola walked in short steps, through the gates, until it meets something solid or the wheel.
export function traceJet() {
  const p = V(...jet.p), v = V(...jet.v), h = 1 / 90, path = [{ p: p.clone(), v: v.clone(), cut: false }], n = V(); let end = null, on = false;
  for (let i = 0; i < 260; i++) {
    n.copy(p).addScaledVector(v, h); n.y -= 0.5 * GRAVITY * h * h; const g = crossed(p, n, 0.02);
    if (g >= 0) { const c = gates[g], d0 = c.dist(p), d1 = c.dist(n); p.lerp(n, d0 / (d0 - d1)); path.push({ p: p.clone(), v: v.clone(), cut: true, gate: g }); xfPoint(g, p, p); xfDir(g, v, v); path.push({ p: p.clone(), v: v.clone(), cut: false, gate: 1 - g }); p.addScaledVector(v, 1e-4); continue; }
    if (Math.abs(n.z - wheel.z) < wheel.w && Math.hypot(n.x - wheel.x, n.y - wheel.y) < wheel.r + 0.08) { path.push({ p: n.clone(), v: v.clone() }); end = { p: n.clone(), n: v.clone().normalize().negate() }; on = Math.hypot(v.x, v.y) > 6; break; }
    _d.copy(n).sub(p); const l = _d.length(); _d.divideScalar(l); const q = ray(p, _d, l + 0.02, (b) => !(b.m === 'prop' && b.y1 > 4 && b.x0 > 5 && b.x1 < 9.5)); if (q) { n.copy(p).addScaledVector(_d, q.t); path.push({ p: n.clone(), v: v.clone() }); end = { p: n.clone(), n: V(q.axis === 'x' ? q.sign : 0, q.axis === 'y' ? q.sign : 0, q.axis === 'z' ? q.sign : 0) }; break; }
    v.y -= GRAVITY * h; p.copy(n); path.push({ p: p.clone(), v: v.clone(), cut: false }); if (p.y < -3) break;
  }
  S.jetPath = path; S.jetHit = end; S.jetOnWheel = on; return path;
}
let jetKey = '';
export function step(dt = STEP) {
  if (!S.done) S.t += dt; for (const g of gates) g.age += dt;
  weightStep(dt); playerStep(dt);
  pl.residual.slerp(ID, 1 - Math.exp(-dt * 3.4)); pl.up.lerp(UP, 1 - Math.exp(-dt * 4.5)).normalize(); pl.shift.multiplyScalar(Math.exp(-dt * 7)); pl.dip *= Math.exp(-dt * 8);
  // floor scale
  const over = (b) => Math.abs(b.p.x - plate.x) < plate.r + b.h.x * 0.5 && Math.abs(b.p.z - plate.z) < plate.r + b.h.z * 0.5 && Math.abs(b.p.y - b.h.y - plate.y) < 0.14, want = (over(weight) && !weight.held) || over(pl) ? 1 : 0;
  if (want !== S.want) { S.want = want; on.plate(want); } S.pressed += clamp(want - S.pressed, -dt * 5, dt * 5);
  const key = gates.map((g) => (g.open ? g.c.toArray() : 0)).join(); if (key !== jetKey) { jetKey = key; const was = S.jetOnWheel; traceJet(); if (was !== S.jetOnWheel) on.wheel(S.jetOnWheel); }
  S.spin += S.jetOnWheel ? (1 - S.spin) * dt * 0.75 : -dt / 17; S.spin = clamp(S.spin, 0, 1); S.angle += S.spin * dt * 11;
  const goal = [S.device ? 1 : 0, S.pressed > 0.5 ? 1 : 0, S.done ? 1 : clamp((S.spin - 0.12) / 0.4, 0, 1)], rate = [0.6, S.pressed > 0.5 ? 1.1 : 1.9, 0.55];
  goal.forEach((g, i) => {
    const d = doors[i], b = doorBox[i], o = S.doors[i], n = o + clamp(g - o, -dt * rate[i], dt * rate[i]); if (n === o) return; const y = d.y0 + d.h * n * 0.97, t = { ...b, y0: y, y1: y + d.h };
    if (n < o && (hits(t, boxOf(pl.p, pl.h, playerBox)) || hits(t, boxOf(weight.p, weight.h, weightBox)))) return; S.doors[i] = n; b.y0 = y; b.y1 = y + d.h; if ((n === 0 || n === 1)) on.doorStop(i, n);
  });
}
