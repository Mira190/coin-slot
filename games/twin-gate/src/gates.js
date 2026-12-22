// The two gates as geometry: where they may sit, the transform that links them, and moving things through.
import * as THREE from 'three';
import { copper, GW, GH, SILL } from './level.js';
import { carve, ray } from './physics.js';

export { GW, GH };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const _a = V(), _b = V(), _m = new THREE.Matrix4(), HALF_TURN = new THREE.Matrix4().makeRotationY(Math.PI), HALF_Q = new THREE.Quaternion(0, 1, 0, 0);

class Gate {
  constructor(i) { this.i = i; this.open = false; this.age = 0; this.plate = null; this.c = V(); this.n = V(0, 0, 1); this.u = V(0, 1, 0); this.r = V(1, 0, 0); this.frame = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.T = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.plane = new THREE.Plane(); }
  set(c, n, u) { this.c.copy(c); this.n.copy(n); this.u.copy(u); this.r.crossVectors(u, n); this.frame.makeBasis(this.r, this.u, this.n); this.q.setFromRotationMatrix(this.frame); this.frame.setPosition(c); this.inv.copy(this.frame).invert(); this.plane.setFromNormalAndCoplanarPoint(n, c); }
  dist(p) { return (p.x - this.c.x) * this.n.x + (p.y - this.c.y) * this.n.y + (p.z - this.c.z) * this.n.z; }
  local(p, o = V()) { return o.copy(p).applyMatrix4(this.inv); }
  inside(p, m = 0) { this.local(p, _a); return Math.abs(_a.x) < GW + m && Math.abs(_a.y) < GH + m; }
}
export const gates = [new Gate(0), new Gate(1)];
export const linked = () => gates[0].open && gates[1].open;
export const xfPoint = (i, p, o = V()) => o.copy(p).applyMatrix4(gates[i].T);
export const xfDir = (i, d, o = V()) => o.copy(d).applyQuaternion(gates[i].Q);
export const xfQuat = (i, q, o = new THREE.Quaternion()) => o.copy(gates[i].Q).multiply(q);

function relink() {
  const [A, B] = gates;
  if (!linked()) { carve([]); return; }
  for (const [p, q] of [[A, B], [B, A]]) { p.T.copy(q.frame).multiply(HALF_TURN).multiply(p.inv); p.Q.copy(q.q).multiply(HALF_Q).multiply(_q.copy(p.q).invert()); }
  carve(gates.map((g) => {
    const lo = V(1e9, 1e9, 1e9), hi = V(-1e9, -1e9, -1e9);
    for (const x of [-GW, GW]) for (const y of [-GH, GH]) for (const z of [0.01, -1.4]) { _a.set(x, y, z).applyMatrix4(g.frame); lo.min(_a); hi.max(_a); }
    if (g.plate.v0 === lo.y - 0 || Math.abs(g.n.y) < 0.5) lo.y += 1e-3;           // keep the sill level with the floor outside
    return { x0: lo.x, x1: hi.x, y0: lo.y, y1: hi.y, z0: lo.z, z1: hi.z };
  }));
}
const _q = new THREE.Quaternion();

const normalOf = (c) => V(c.axis === 'x' ? c.sign : 0, c.axis === 'y' ? c.sign : 0, c.axis === 'z' ? c.sign : 0);
export function copperAt(h, p) {
  if (!h || h.box.off !== undefined) return null;
  for (const c of copper) {
    if (Math.abs(p[c.axis] - c.w) > 0.02) continue;  // a ray may report the seam between two boxes, so only the place counts
    const u = c.axis === 'x' ? p.z : p.x, v = c.axis === 'y' ? p.z : p.y;
    if (u >= c.u0 && u <= c.u1 && v >= c.v0 && v <= c.v1) return c;
  }
  return null;
}
// Fit gate i on plate c as near to p as it goes. Returns { c, n, u } or null.
export function fit(i, c, p, dir) {
  const n = normalOf(c), u = V(0, 1, 0); let hu = GW, hv = GH;
  if (c.axis === 'y') { if (Math.abs(dir.x) > Math.abs(dir.z)) { u.set(Math.sign(dir.x), 0, 0); hu = GH; hv = GW; } else u.set(0, 0, Math.sign(dir.z) || -1); }
  let a = c.axis === 'x' ? p.z : p.x, b = c.axis === 'y' ? p.z : p.y; const cl = (v, l, h) => Math.max(l, Math.min(h, v)), e = 0.06;
  a = cl(a, c.u0 + hu + e, c.u1 - hu - e); b = cl(b, c.v0 + hv + (c.axis === 'y' ? e : 0), c.v1 - hv - e);
  if (c.axis !== 'y' && b - hv - c.v0 < 0.45) b = c.v0 + hv;                      // drop to the floor when nearly there
  const o = gates[1 - i];
  if (o.open && o.plate === c) {                                                 // share a plate only side by side
    const w = 2 * hu + 0.1, oa = c.axis === 'x' ? o.c.z : o.c.x, ob = c.axis === 'y' ? o.c.z : o.c.y;
    if (Math.abs(a - oa) < w && Math.abs(b - ob) < 2 * hv + 0.1) { const s = a >= oa ? 1 : -1; let q = oa + s * w; if (q < c.u0 + hu || q > c.u1 - hu) q = oa - s * w; if (q < c.u0 + hu || q > c.u1 - hu) return null; a = q; }
  }
  const w = c.w + c.sign * SILL; return { c: c.axis === 'x' ? V(w, b, a) : c.axis === 'z' ? V(a, b, w) : V(a, w, b), n, u, plate: c };
}
export function put(i, f) { const g = gates[i]; g.open = true; g.age = 0; g.plate = f.plate; g.set(f.c, f.n, f.u); relink(); }
export function close(i) { gates[i].open = false; relink(); }

// Has the segment a -> b gone through a gate? Returns its index or -1.
export function crossed(a, b, margin = 0) {
  if (!linked()) return -1;
  for (const g of gates) { const d0 = g.dist(a), d1 = g.dist(b); if (d0 < 0 || d1 >= 0) continue; _b.copy(a).lerp(b, d0 / (d0 - d1)); if (g.inside(_b, margin)) return g.i; }
  return -1;
}
// Bring a body that just came out of gate g fully inside the opening, so it is not left stuck in the frame.
export function settle(g, p, h) {
  const l = g.local(p), hx = Math.abs(g.r.x) * h.x + Math.abs(g.r.y) * h.y + Math.abs(g.r.z) * h.z, hy = Math.abs(g.u.x) * h.x + Math.abs(g.u.y) * h.y + Math.abs(g.u.z) * h.z;
  l.x = Math.max(hx - GW + 2e-3, Math.min(GW - hx - 2e-3, l.x)); l.y = Math.max(hy - GH + 2e-3, Math.min(GH - hy - 2e-3, l.y)); return p.copy(l.applyMatrix4(g.frame));
}
// Straight ray that continues through linked gates: [{ a, b, hit, gate }]
export function castThrough(o, d, max = 60, pred, extra, hops = 4) {
  const segs = []; let O = o.clone(), D = d.clone().normalize();
  for (let k = 0; k <= hops; k++) {
    const h = ray(O, D, max, pred, extra); let t = h ? h.t : max, gi = -1;
    if (linked()) for (const g of gates) { const dn = D.dot(g.n); if (dn > -1e-4) continue; const s = -g.dist(O) / dn; if (s < 1e-4 || s > t + 0.05) continue; _b.copy(O).addScaledVector(D, s); if (g.inside(_b, -0.01)) { t = s; gi = g.i; } }
    const b = O.clone().addScaledVector(D, t); segs.push({ a: O, b, d: D, hit: gi < 0 ? h : null, gate: gi }); if (gi < 0) break;
    O = xfPoint(gi, b); D = xfDir(gi, D); O.addScaledVector(D, 2e-3); max -= t;
  }
  return segs;
}
