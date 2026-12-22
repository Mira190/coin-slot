// The model maker's kit of parts. Every function adds geometry to a Bucket (one merged mesh per material
// and rigid group). Units are grid cells; `y` arguments are heights in space, not cell indices.
import { THREE, RoundedBoxGeometry, rng, clamp } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const M4 = () => new THREE.Matrix4(), V3 = (x, y, z) => new THREE.Vector3(x, y, z), E = new THREE.Euler();
export const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(E.set(rx, ry, rz)), V3(s, s, s));
const PI = Math.PI;
// turning from +z to face f
const FY = { '+z': 0, '+x': PI / 2, '-z': PI, '-x': -PI / 2 };

export class Bucket {
  constructor() { this.by = {}; }
  add(mat, geo, m, uv = 0.45) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) g.applyMatrix4(m);
    if (mat === 'brass' && uv === 0.45) uv = 2.2;
    if (uv) {                                                                 // box-projected, in cells, so grain has one scale everywhere
      const P = g.attributes.position, N = g.attributes.normal, U = new Float32Array(P.count * 2), ox = (P.getX(0) * 0.37 + P.getZ(0) * 0.21) % 1;
      for (let i = 0; i < P.count; i += 3) {
        const nx = Math.abs(N.getX(i) + N.getX(i + 1) + N.getX(i + 2)), ny = Math.abs(N.getY(i) + N.getY(i + 1) + N.getY(i + 2)), nz = Math.abs(N.getZ(i) + N.getZ(i + 1) + N.getZ(i + 2));
        for (let k = i; k < i + 3; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k); U[k * 2] = (ny >= nx && ny >= nz ? x : nx > nz ? z : x) * uv + ox; U[k * 2 + 1] = (ny >= nx && ny >= nz ? z : y) * uv + ox; }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    }
    for (const k in g.attributes) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    (this.by[mat] ||= []).push(g); return this;
  }
  build(mats, parent, field, matrix, o = {}) {
    const out = [];
    for (const k in this.by) {
      const g = mergeGeometries(this.by[k]); if (field && mats[k].userData.gi) field.bake(g, matrix || M4());
      const m = new THREE.Mesh(g, mats[k]); m.castShadow = k !== 'glass' && o.cast !== false; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 3; parent.add(m); out.push(m);
    }
    return out;
  }
}
const box = (w, h, d, r = 0.012) => (r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)) : new THREE.BoxGeometry(w, h, d));
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
export const B = (b, mat, w, h, d, x, y, z, r, ry = 0) => b.add(mat, box(w, h, d, r), place(x, y, z, 0, ry, 0));

// ---------- stone ----------
export function column(b, x, z, y0, y1, mat = 'body2O', r = 0.3) {
  const h = y1 - y0; B(b, mat, 0.84, 0.1, 0.84, x, y0 + 0.05, z); B(b, mat, 0.84, 0.1, 0.84, x, y1 - 0.05, z);
  b.add(mat, lathe([[0.001, 0.1], [r + 0.09, 0.1], [r + 0.11, 0.14], [r + 0.08, 0.18], [r + 0.035, 0.2], [r + 0.06, 0.235], [r + 0.03, 0.27], [r, 0.3]], 36), place(x, y0, z));
  const n = 16, U = n * 6, H = h - 0.58, p = [], id = [];                    // fluted shaft with a slight swelling
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= U; i++) { const t = j / 6, a = i / U * PI * 2, k = (r - 0.03 * Math.abs(Math.sin(a * n / 2)) ** 0.6) * (1 - 0.13 * t ** 1.6); p.push(Math.sin(a) * k, t * H, Math.cos(a) * k); if (j < 6 && i < U) { const v = j * (U + 1) + i; id.push(v, v + 1, v + U + 1, v + 1, v + U + 2, v + U + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); b.add(mat, g, place(x, y0 + 0.3, z));
  const t = r * 0.87; b.add(mat, lathe([[t, 0], [t + 0.03, 0.02], [t + 0.03, 0.05], [t, 0.06], [t + 0.01, 0.1], [t + 0.1, 0.17], [t + 0.13, 0.19]], 36), place(x, y1 - 0.285, z));
}
// one cell pierced by a round-headed arch, open along `ax`; `legs` lengthens it downwards
export function arch(b, x, y, z, ax, mat = 'bodyO', legs = 0) {
  const s = new THREE.Shape(), r = 0.36, sp = 0.02; s.moveTo(-0.5, -0.5 - legs); s.lineTo(-r, -0.5 - legs); s.lineTo(-r, sp); s.absarc(0, sp, r, PI, 0, true); s.lineTo(r, -0.5 - legs); s.lineTo(0.5, -0.5 - legs); s.lineTo(0.5, 0.5); s.lineTo(-0.5, 0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -0.5); const ry = ax === 'x' ? PI / 2 : 0; b.add(mat, g, place(x, y, z, 0, ry, 0));
  for (const f of [1]) for (let i = 0; i < 9; i++) {
    const a = PI * (i + 0.5) / 9, key = i === 4, v = box(0.105, key ? 0.17 : 0.13, 0.05, 0.008); v.translate(0, r + (key ? 0.085 : 0.065), 0); v.rotateZ(a - PI / 2); b.add(mat, v, place(x, y, z, 0, ry, 0).multiply(place(0, sp, 0.502 * f)));
  }
  for (const s2 of [-1, 1]) b.add(mat, box(0.17, 0.05, 1.03, 0.008), place(x, y, z, 0, ry, 0).multiply(place(s2 * 0.43, sp - 0.02, 0)));
}
// a flight inside one cell, rising along d = '+x' etc.
export const TREADS = 6;
export function stair(b, x, y, z, d) {
  const n = TREADS, s = new THREE.Shape(); s.moveTo(-0.5, -0.5); for (let i = 0; i < n; i++) { s.lineTo(-0.5 + i / n, -0.5 + (i + 1) / n); s.lineTo(-0.5 + (i + 1) / n, -0.5 + (i + 1) / n); } s.lineTo(0.5, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); const ry = { '+x': 0, '-z': PI / 2, '-x': PI, '+z': -PI / 2 }[d]; b.add('pathO', g, place(x, y, z, 0, ry, 0));
}
export function cornice(b, x0, x1, z0, z1, y, mat = 'body2O', k = 1) {
  const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const [o, h, dy] of [[0.03, 0.05, 0.025], [0.075, 0.05, 0.075], [0.12, 0.07, 0.135]]) B(b, mat, w + o * 2 * k, h, d + o * 2 * k, cx, y + dy, cz, 0.01);
  const nT = Math.round(w / 0.11), nZ = Math.round(d / 0.11);
  for (let i = 0; i < nT; i++) B(b, mat, 0.05, 0.05, 0.04, x0 + (i + 0.5) * w / nT, y - 0.03, z1 + 0.018, 0);
  for (let i = 0; i < nZ; i++) B(b, mat, 0.04, 0.05, 0.05, x1 + 0.018, y - 0.03, z0 + (i + 0.5) * d / nZ, 0);
  return y + 0.17;
}
export function window_(b, x, y, z, f, { w = 0.34, h = 0.56, lit = false, sill = true } = {}) {
  const m = place(x, y, z, 0, FY[f], 0), q = (mat, g, X, Y, Z) => b.add(mat, g, m.clone().multiply(place(X, Y, Z)));
  const s = new THREE.Shape(), r = w / 2, hy = h / 2 - r; s.moveTo(-r, -h / 2); s.lineTo(-r, hy); s.absarc(0, hy, r, PI, 0, true); s.lineTo(r, -h / 2);
  const fr = new THREE.Shape(), R2 = r + 0.055; fr.moveTo(-R2, -h / 2); fr.lineTo(-R2, hy); fr.absarc(0, hy, R2, PI, 0, true); fr.lineTo(R2, -h / 2); fr.lineTo(-R2, -h / 2); fr.holes.push(new THREE.Path(s.getPoints(12)));
  q('body2O', new THREE.ExtrudeGeometry(fr, { depth: 0.055, bevelEnabled: false, curveSegments: 12 }), 0, 0, 0.5); q(lit ? 'warm' : 'dark', new THREE.ShapeGeometry(s, 12), 0, 0, 0.504);
  q('walnut', box(0.022, h - 0.02, 0.02, 0), 0, -0.01, 0.514); for (const t of [-0.12, 0.1]) q('walnut', box(w, 0.018, 0.02, 0), 0, t, 0.514); if (sill) q('body2O', box(w + 0.2, 0.045, 0.1), 0, -h / 2 - 0.02, 0.54);
}
// ---------- roofs ----------
export function dome(b, x, y, z, r, o = {}) {
  const H = r * (o.high || 1), mat = o.mat || 'copper', n = 16;
  b.add('body2O', cyl(r + 0.05, r + 0.05, 0.08, 40), place(x, y + 0.04, z)); b.add('body2O', cyl(r - 0.04, r - 0.04, o.drum || 0.3, 40), place(x, y + 0.08 + (o.drum || 0.3) / 2, z)); const y1 = y + 0.08 + (o.drum || 0.3);
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; b.add('dark', box(0.09, (o.drum || 0.3) * 0.6, 0.02, 0), place(x + Math.sin(a) * (r - 0.04), y + 0.08 + (o.drum || 0.3) * 0.5, z + Math.cos(a) * (r - 0.04), 0, a, 0)); }
  b.add('body2O', cyl(r + 0.05, r - 0.01, 0.06, 40), place(x, y1 + 0.03, z));
  const pts = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI / 2; pts.push([Math.max(0.05, Math.cos(a) * r), Math.sin(a) * H]); } b.add(mat, lathe(pts, 48), place(x, y1 + 0.06, z));
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2, c = new THREE.CatmullRomCurve3([0, 0.2, 0.4, 0.6, 0.8, 0.97].map((t) => V3(Math.cos(t * PI / 2) * (r + 0.004), Math.sin(t * PI / 2) * H, 0))); b.add(mat, new THREE.TubeGeometry(c, 10, 0.016, 5), place(x, y1 + 0.06, z, 0, a, 0)); }
  if (o.lantern !== false) { const y2 = y1 + H + 0.03; b.add('body2O', cyl(0.12, 0.14, 0.05, 20), place(x, y2 + 0.02, z)); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; b.add('brass', cyl(0.01, 0.01, 0.16, 6), place(x + Math.cos(a) * 0.09, y2 + 0.12, z + Math.sin(a) * 0.09)); } b.add('warm', cyl(0.05, 0.05, 0.12, 10), place(x, y2 + 0.11, z)); b.add(mat, lathe([[0.13, 0], [0.12, 0.02], [0.05, 0.1], [0.012, 0.16]], 20), place(x, y2 + 0.2, z)); finial(b, x, y2 + 0.35, z); }
  else finial(b, x, y1 + H + 0.04, z);
}
export function finial(b, x, y, z, k = 1) { b.add('brass', lathe([[0.001, -0.02], [0.012, 0], [0.012, 0.05], [0.035, 0.08], [0.04, 0.105], [0.03, 0.13], [0.01, 0.15], [0.007, 0.3], [0.001, 0.32]].map(([r, h]) => [r * k, h * k]), 14), place(x, y, z)); }
export function hipRoof(b, x0, x1, z0, z1, y, h, mat = 'slate') {
  const ov = 0.13, w = (x1 - x0) / 2 + ov, d = (z1 - z0) / 2 + ov, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rows = Math.max(5, Math.round(Math.hypot(Math.min(w, d), h) / 0.1)), r = rng(Math.round(cx * 7 + cz * 13 + 99)), m = Math.min(w, d);
  for (let i = 0; i < rows; i++) {
    const t = i / rows, hw = w - m * t, hd = d - m * t, yy = y + h * t, sl = Math.atan2(h, m);
    for (const [ax, half, off] of [['z', hw, hd], ['x', hd, hw]]) for (const s of [1, -1]) {
      const n = Math.max(1, Math.round(half * 2 / 0.13)), tw = half * 2 / n;
      for (let k = 0; k < n; k++) { const u = -half + (k + 0.5 + (i % 2 ? 0.18 : -0.18)) * tw; if (Math.abs(u) > half - 0.01) continue; const g = box(tw * 0.96, 0.018 + r() * 0.008, 0.145, 0); g.rotateX(s > 0 ? sl : -sl); g.rotateY((r() - 0.5) * 0.03); const o = s * (off - 0.045); b.add(mat, g, ax === 'z' ? place(cx + u, yy + 0.05 + r() * 0.006, cz + o) : place(cx, yy + 0.05, cz, 0, PI / 2, 0).multiply(place(u, 0, o))); }
    }
  }
  const s = new THREE.BufferGeometry(), e = 0.97, W2 = (w - m) , D2 = (d - m), P = [[-w * e, 0, d * e], [w * e, 0, d * e], [w * e, 0, -d * e], [-w * e, 0, -d * e], [-W2, h * e, D2], [W2, h * e, D2], [W2, h * e, -D2], [-W2, h * e, -D2]], F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]], p = [];
  for (const [a, b1, c, q] of F) p.push(...P[a], ...P[b1], ...P[c], ...P[a], ...P[c], ...P[q]); s.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); s.computeVertexNormals(); b.add(mat, s, place(cx, y + 0.01, cz));
  if (W2 > 0.05 || D2 > 0.05) B(b, 'copper', W2 * 2 + 0.1, 0.05, D2 * 2 + 0.1, cx, y + h + 0.05, cz); for (const [X, Z] of [[-W2, -D2], [W2, D2]]) if (W2 + D2 > 0.05 || X === W2) finial(b, cx + X, y + h + 0.08, cz + Z, 0.9);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1]]) { const a = V3(cx + sx * w, y + 0.06, cz + sz * d), q = V3(cx + sx * W2, y + h + 0.07, cz + sz * D2); b.add('copper', new THREE.TubeGeometry(new THREE.LineCurve3(a, q), 1, 0.024, 6)); }
}
// ---------- rails, lamps, garden ----------
export function rail(b, x0, z0, x1, z1, y, mat = 'body2O') {
  const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(2, Math.round(L / 0.115)), m = (u, h) => place(x0 + (x1 - x0) * u, y + h, z0 + (z1 - z0) * u, 0, a, 0);
  b.add(mat, box(L, 0.035, 0.075, 0.008), m(0.5, 0.0175)); b.add(mat, box(L + 0.02, 0.035, 0.085, 0.01), m(0.5, 0.25));
  const g = lathe([[0.012, 0], [0.028, 0.02], [0.018, 0.045], [0.034, 0.09], [0.016, 0.15], [0.024, 0.18], [0.014, 0.2]], 8); for (let i = 0; i < n; i++) b.add(mat, g, m((i + 0.5) / n, 0.035)); for (const u of [0, 1]) { b.add(mat, box(0.095, 0.29, 0.095), m(u, 0.145)); b.add(mat, box(0.12, 0.025, 0.12, 0.006), m(u, 0.298)); }
}
export function lamp(b, x, y, z) { b.add('iron', lathe([[0.05, 0], [0.05, 0.025], [0.02, 0.05], [0.011, 0.09], [0.009, 0.46], [0.022, 0.475], [0.022, 0.49]], 12), place(x, y, z)); b.add('warm', lathe([[0.012, 0], [0.028, 0.03], [0.026, 0.08], [0.01, 0.1]], 10), place(x, y + 0.49, z)); for (let i = 0; i < 4; i++) b.add('iron', box(0.007, 0.11, 0.007, 0), place(x + Math.cos(i * PI / 2) * 0.034, y + 0.545, z + Math.sin(i * PI / 2) * 0.034)); b.add('iron', lathe([[0.05, 0], [0.04, 0.02], [0.012, 0.055], [0.003, 0.09]], 12), place(x, y + 0.6, z)); }
export function pot(b, x, y, z, r = 0.17, h = 0.26, mat = 'clay') { b.add(mat, lathe([[r * 0.62, 0], [r * 0.7, 0.01], [r * 0.95, h * 0.72], [r * 0.93, h * 0.78], [r * 1.08, h * 0.8], [r * 1.1, h * 0.97], [r * 1.04, h], [r * 0.93, h], [r * 0.9, h * 0.86], [0.001, h * 0.86]], 28), place(x, y, z)); b.add('soil', new THREE.SphereGeometry(r * 0.9, 16, 6, 0, PI * 2, 0, PI / 2).scale(1, 0.25, 1), place(x, y + h * 0.85, z)); return y + h * 0.9; }
export function planter(b, x, y, z, w = 0.8, d = 0.8, h = 0.2, mat = 'body2O') { for (const [X, Z, W, D] of [[0, d / 2, w, 0.07], [0, -d / 2, w, 0.07], [w / 2, 0, 0.07, d + 0.07], [-w / 2, 0, 0.07, d + 0.07]]) { B(b, mat, W, h, D, x + X, y + h / 2, z + Z); B(b, mat, W + 0.03, 0.03, D + 0.03, x + X, y + h, z + Z, 0.008); } b.add('soil', new THREE.SphereGeometry(0.5, 14, 6, 0, PI * 2, 0, PI / 2).scale(w * 0.95, 0.12, d * 0.95), place(x, y + h * 0.72, z)); return y + h * 0.8; }

// Foliage is instanced: leaves[] collects [x, y, z, size, shade]; one mesh per group.
export function tree(b, leaves, x, y, z, h = 1, seed = 1, o = {}) {
  const r = rng(seed * 991), tips = [], limb = (a, dir, len, rad, dep) => {
    const mid = a.clone().addScaledVector(dir, len * 0.5).add(V3((r() - 0.5) * len * 0.25, 0, (r() - 0.5) * len * 0.25)), e = a.clone().addScaledVector(dir, len), c = new THREE.CatmullRomCurve3([a, mid, e]);
    const g = new THREE.TubeGeometry(c, 5, rad, 6); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const t = Math.floor(i / 7) / 5, q = c.getPoint(t), k = 1 - 0.38 * t; P.setXYZ(i, q.x + (P.getX(i) - q.x) * k, q.y + (P.getY(i) - q.y) * k, q.z + (P.getZ(i) - q.z) * k); } b.add('bark', g, null, 2);
    if (dep <= 0) { tips.push(e); return; } tips.push(mid); const n = dep > 1 ? 4 : 3, off = r() * 6; for (let i = 0; i < n; i++) { const an = off + i / n * PI * 2 + (r() - 0.5) * 0.6, sp = 0.55 + r() * 0.4; limb(c.getPoint(0.75 + r() * 0.25), dir.clone().multiplyScalar(0.75).add(V3(Math.cos(an) * sp, 0.15 + r() * 0.2, Math.sin(an) * sp)).normalize(), len * (0.55 + r() * 0.2), rad * 0.55, dep - 1); }
  };
  limb(V3(x, y, z), V3((r() - 0.5) * 0.15, 1, (r() - 0.5) * 0.15).normalize(), h * 0.42, 0.035 * h + 0.01, 2);
  const n = Math.round((o.n || 620) * h); for (let i = 0; i < n; i++) { const c = tips[Math.floor(r() * tips.length)], a = r() * PI * 2, u = r() * 2 - 1, q = Math.cbrt(r()) * 0.17 * h, s = Math.sqrt(1 - u * u); leaves.push([c.x + Math.cos(a) * s * q, c.y + u * q * 0.8 + 0.02, c.z + Math.sin(a) * s * q, (0.045 + r() * 0.03) * (o.size || 1), r(), o.hue || 0]); }
}
export function cypress(b, leaves, x, y, z, h = 1.2, seed = 1) { const r = rng(seed * 577); b.add('bark', cyl(0.02, 0.03, h * 0.3, 7), place(x, y + h * 0.12, z), 2); for (let i = 0; i < 640 * h; i++) { const t = r(), R = 0.155 * Math.sin(Math.min(1, t * 1.9 + 0.22) * PI / 2) * (1 - t) ** 0.62 * (0.75 + 0.4 * r()), a = r() * PI * 2; leaves.push([x + Math.cos(a) * R, y + 0.08 + t * h, z + Math.sin(a) * R, 0.04 + r() * 0.02, r() * 0.7, 1]); } }
export function hedge(b, leaves, x, y, z, w, d, h, seed = 1) { const r = rng(seed * 313); B(b, 'soil', w * 0.9, h * 0.92, d * 0.9, x, y + h * 0.46, z, 0); for (let i = 0; i < (w * d + (w + d) * h * 2) * 520; i++) { let X = (r() - 0.5) * w, Y = r() * h, Z = (r() - 0.5) * d; const q = r() * (w * d + (w + d) * h * 2); if (q < w * d) Y = h; else if (q < w * d + 2 * w * h) Z = Math.sign(Z) * d / 2; else X = Math.sign(X) * w / 2; leaves.push([x + X + (r() - 0.5) * 0.02, y + Y, z + Z + (r() - 0.5) * 0.02, 0.036 + r() * 0.018, r() * 0.8, 1]); } }
export function foliage(leaves, mat, parent, field, matrix) {
  if (!leaves.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, 0.12, -0.32, 0, 0.12, 0.32, 0.55, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([-0.3, 1, 0, 0, 1, -0.4, 0, 1, 0.4, 0.3, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 2, 1, 1, 2, 3]);
  const m = new THREE.InstancedMesh(g, mat, leaves.length), r = rng(5), c = new THREE.Color(), memo = new Map(), v = V3(0, 0, 0);
  leaves.forEach(([x, y, z, s, k, hue], i) => {
    m.setMatrixAt(i, M4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(E.set((r() - 0.5) * 2.2, r() * 6.3, (r() - 0.5) * 2.2)), V3(s, s, s)));
    let q = 1; if (field) { v.set(x, y, z).applyMatrix4(matrix || M4()); const key = Math.round(v.x * 6) + ',' + Math.round(v.y * 6) + ',' + Math.round(v.z * 6); q = memo.get(key); if (q === undefined) memo.set(key, (q = 0.35 + 0.65 * field.gather([v.x, v.y, v.z], [0, 1, 0])[3])); }
    if (hue === 2) c.setRGB(0.52 + k * 0.25, 0.17 + k * 0.2, 0.06); else if (hue === 1) c.setRGB(0.035 + k * 0.05, 0.1 + k * 0.1, 0.035 + k * 0.03); else c.setRGB(0.09 + k * 0.16, 0.18 + k * 0.17, 0.035 + k * 0.05); m.setColorAt(i, c.multiplyScalar(q));
  });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m;
}
// ---------- brass work ----------
export function gear(r, teeth, h = 0.12, hub = 0.12, spokes = 5) {
  const s = new THREE.Shape(), d = Math.min(0.075, PI * r / teeth), q = []; for (let i = 0; i < teeth; i++) for (const [t, k] of [[-0.27, 0], [-0.13, 1], [0.13, 1], [0.27, 0]]) { const a = (i + t) / teeth * PI * 2, R = r + (k ? d * 0.55 : -d * 0.55); q.push([Math.cos(a) * R, Math.sin(a) * R]); }
  q.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const rim = r - d * 0.55 - 0.07;
  if (rim > hub + 0.12) for (let i = 0; i < spokes; i++) { const a0 = i / spokes * PI * 2 + 0.05 / (hub + 0.05), a1 = (i + 1) / spokes * PI * 2 - 0.05 / (hub + 0.05), b0 = i / spokes * PI * 2 + 0.05 / rim, b1 = (i + 1) / spokes * PI * 2 - 0.05 / rim, p = new THREE.Path(), pts = []; for (let k = 0; k <= 8; k++) { const t = b0 + (b1 - b0) * k / 8; pts.push([Math.cos(t) * rim, Math.sin(t) * rim]); } for (let k = 0; k <= 4; k++) { const t = a1 + (a0 - a1) * k / 4; pts.push([Math.cos(t) * (hub + 0.05), Math.sin(t) * (hub + 0.05)]); } pts.forEach(([x, y], k) => (k ? p.lineTo(x, y) : p.moveTo(x, y))); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 20 }); g.rotateX(-PI / 2); g.translate(0, -h / 2 + 0.01, 0); return g;
}
export function rack(h, teeth) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.05, 0); for (let i = 0; i < teeth; i++) { const y = i / teeth * h, p = h / teeth; s.lineTo(0.05, y + p * 0.12); s.lineTo(0.1, y + p * 0.32); s.lineTo(0.1, y + p * 0.62); s.lineTo(0.05, y + p * 0.82); } s.lineTo(0.05, h); s.lineTo(0, h); const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false }); g.translate(0, 0, -0.1); return g; }
// a hand crank: axis up, arm along +x
export function crank(b, r = 0.62) {
  b.add('brass', lathe([[0.001, 0.13], [0.03, 0.13], [0.06, 0.11], [0.1, 0.1], [0.1, 0], [0.001, 0]], 24), place(0, 0, 0)); const s = new THREE.Shape(); s.absarc(0, 0, 0.11, PI / 2, PI * 1.5, false); s.lineTo(r, -0.06); s.absarc(r, 0, 0.075, -PI / 2, PI / 2, false); s.lineTo(0, 0.11);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }); g.rotateX(-PI / 2); b.add('brass', g, place(0, 0.045, 0)); b.add('brass', cyl(0.022, 0.022, 0.12, 12), place(r, 0.12, 0));
  b.add('enamel', lathe([[0.001, 0], [0.05, 0], [0.065, 0.03], [0.085, 0.13], [0.095, 0.2], [0.082, 0.26], [0.045, 0.295], [0.001, 0.302]], 26), place(r, 0.15, 0));
}
export function screws(b, pts, y, r = 0.022) { for (const [x, z] of pts) { b.add('brass', lathe([[r, 0], [r, 0.008], [r * 0.6, 0.016], [0.001, 0.017]], 12), place(x, y, z)); b.add('dark', box(r * 1.5, 0.004, 0.005, 0), place(x, y + 0.0165, z, 0, x * 7 + z * 3, 0)); } }
export { box, cyl, lathe, FY, V3, M4, clamp };
