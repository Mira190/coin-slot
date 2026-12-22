// Modelling helpers: a fast per-material geometry builder, bevelled stone blocks, and signed-distance
// solids turned into smooth meshes (surface nets) for the bodies and carved beasts.
import { THREE, rng } from '../../../arcade/gfx/kit.js';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = V(1, 1, 1), P = V(), N = V(), NM = new THREE.Matrix3();
export const mat4 = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));

export class Build {
  constructor(seed = 1) { this.bins = new Map(); this.r = rng(seed); this.base = null; }
  bin(m) { let b = this.bins.get(m); if (!b) this.bins.set(m, b = { p: [], n: [], u: [], c: [], s: [] }); return b; }
  // Bevelled block. `wear` knocks the corners about; tint is a brightness or [r, g, b]. y is the underside.
  block(m, w, h, d, x, y, z, o = {}) {
    const r = this.r, b = this.bin(m), bv = Math.min(o.bv ?? 0.02, w * 0.4, h * 0.4, d * 0.4), wear = o.wear ?? 0.008, S = o.uv ?? 0.5, ou = r() * 9, ov = r() * 9;
    const t = o.tint ?? (0.86 + r() * 0.24), tr = t[0] ?? t, tg = t[1] ?? t, tb = t[2] ?? t, hx = w / 2, hy = h / 2, hz = d / 2;
    M4.compose(P.set(x, y + hy, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), ONE); if (o.m) M4.premultiply(o.m); if (this.base) M4.premultiply(this.base); NM.getNormalMatrix(M4);
    const J = [], lo = bv <= 0.01 || o.lo; for (let i = 0; i < 8; i++) J.push([(r() - 0.5) * 2 * wear, (r() - 0.5) * 2 * wear, (r() - 0.5) * 2 * wear, bv * (0.6 + r() * 0.9)]);
    // vertex at corner (sx,sy,sz) lying on the face of axis a
    const vert = (i, a) => { const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1], j = J[i], v = [s[0] * hx + j[0], s[1] * hy + j[1], s[2] * hz + j[2]]; for (let k = 0; k < 3; k++) if (k !== a) v[k] -= s[k] * (lo ? 0 : j[3]); return [v, a, s[a]]; };
    const push = (q) => { const [v, a, s] = q; const u = a === 1 ? v[0] : a === 0 ? v[2] : v[0], w2 = a === 1 ? v[2] : v[1]; P.set(v[0], v[1], v[2]).applyMatrix4(M4); N.set(a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0).applyMatrix3(NM).normalize(); b.p.push(P.x, P.y, P.z); b.n.push(N.x, N.y, N.z); b.u.push(u * S + ou, w2 * S + ov); b.c.push(tr, tg, tb); };
    const tri = (a, c, e) => { const A = a[0], B = c[0], C = e[0]; const nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (nx * (A[0] + B[0] + C[0]) + ny * (A[1] + B[1] + C[1]) + nz * (A[2] + B[2] + C[2]) < 0) { push(a); push(e); push(c); } else { push(a); push(c); push(e); } };
    const quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
    for (let a = 0; a < 3; a++) { const B1 = 1 << (a + 1) % 3, B2 = 1 << (a + 2) % 3, A = 1 << a; for (const s of [0, A]) { if (o.noBottom && a === 1 && s === 0) continue; quad(vert(s, a), vert(s | B1, a), vert(s | B1 | B2, a), vert(s | B2, a)); } }
    if (bv <= 0.01 || o.lo) return;                             // small trim: six plain faces
    for (let a = 0; a < 3; a++) { const b1 = (a + 1) % 3, b2 = (a + 2) % 3, A = 1 << a; for (let k = 0; k < 4; k++) { const i = (k & 1 ? 1 << b1 : 0) | (k & 2 ? 1 << b2 : 0); quad(vert(i, b1), vert(i | A, b1), vert(i | A, b2), vert(i, b2)); } }
    for (let i = 0; i < 8; i++) tri(vert(i, 0), vert(i, 1), vert(i, 2));
  }
  // any geometry; uv: metres to texture scale (box projection), or null to keep its own
  geo(g, m, mx, o = {}) {
    if (g.index) g = g.toNonIndexed(); const b = this.bin(m), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, col = g.attributes.color, sw = g.attributes.sway, S = o.uv === undefined ? 0.5 : o.uv, t = o.tint ?? 1, tr = t[0] ?? t, tg = t[1] ?? t, tb = t[2] ?? t, ou = this.r() * 9, ov = this.r() * 9;
    M4.copy(mx || new THREE.Matrix4()); if (this.base) M4.premultiply(this.base); NM.getNormalMatrix(M4);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      P.set(x, y, z).applyMatrix4(M4); N.set(nx, ny, nz).applyMatrix3(NM).normalize(); b.p.push(P.x, P.y, P.z); b.n.push(N.x, N.y, N.z);
      if (S === null) b.u.push(uv.getX(i), uv.getY(i)); else { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay >= ax && ay >= az) b.u.push(x * S + ou, z * S + ov); else if (ax > az) b.u.push(z * S + ou, y * S + ov); else b.u.push(x * S + ou, y * S + ov); }
      if (col) b.c.push(col.getX(i) * tr, col.getY(i) * tg, col.getZ(i) * tb); else b.c.push(tr, tg, tb);
      if (sw) b.s.push(sw.getX(i));
    }
  }
  lathe(pts, m, x, y, z, o = {}) { this.geo(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), o.seg || 24), m, mat4(x, y, z, o.rx, o.ry, o.rz, o.s), o); }
  cyl(ra, h, m, x, y, z, o = {}) { this.geo(new THREE.CylinderGeometry(o.rt ?? ra, ra, h, o.seg || 14, o.hs || 1), m, mat4(x, y, z, o.rx, o.ry, o.rz), o); }
  tube(pts, ra, m, o = {}) { this.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', o.k ?? 0.5), o.n || pts.length * 8, ra, o.seg || 7), m, null, o); }
  tris() { let n = 0; for (const b of this.bins.values()) n += b.p.length / 9; return n; }
  geos() { return [...this.bins].map(([m, b]) => { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.u, 2], ['color', b.c, 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); if (b.s.length) g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(b.s), 1)); g.computeBoundingSphere(); g.boundingSphere.radius += 14; return [m, g]; }); }
}

// ---- signed-distance solids ----
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const cap = (x, y, z, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t); };
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { const ax = (x - cx) / rx, ay = (y - cy) / ry, az = (z - cz) / rz, k0 = Math.hypot(ax, ay, az), k1 = Math.hypot(ax / rx, ay / ry, az / rz); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
// naive surface nets; normals from the field's own gradient
export function solid(f, lo, hi, h, uvS = 4) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); D[at(i, j, k)] = v;
    const skip = Math.floor(v / h * 0.7) - 1; if (skip > 0) for (let q = 0; q < skip && i + 1 < nx; q++) D[at(++i, j, k)] = v;   // far outside: nothing here
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], uv = [], idx = [], c = new Float32Array(8), e = h * 0.35;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let q = 0; q < 8; q++) { c[q] = D[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) mask |= 1 << q; } if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (let a = 0; a < 3; a++) for (let q = 0; q < 8; q++) { if (q & (1 << a)) continue; const p = q | (1 << a); if ((c[q] < 0) === (c[p] < 0)) continue; const t = c[q] / (c[q] - c[p]); x += (q & 1) + (a === 0 ? t : 0); y += ((q >> 1) & 1) + (a === 1 ? t : 0); z += (q >> 2) + (a === 2 ? t : 0); n++; }
    x = lo[0] + (i + x / n) * h; y = lo[1] + (j + y / n) * h; z = lo[2] + (k + z / n) * h; id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z);
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l; nor.push(gx, gy, gz);
    const ang = Math.abs(gx) > Math.abs(gz) ? z : x; uv.push(ang * uvS + (gx > 0 ? 0.37 : 0), y * uvS + (Math.abs(gy) > 0.8 ? z * uvS : 0));
  }
  const q4 = (a, b, d, g, flip) => { if (a < 0 || b < 0 || d < 0 || g < 0) return; flip ? idx.push(a, d, b, a, g, d) : idx.push(a, b, d, a, d, g); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[at(i, j, k)] < 0;
    if (s !== D[at(i + 1, j, k)] < 0) q4(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== D[at(i, j + 1, k)] < 0) q4(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== D[at(i, j, k + 1)] < 0) q4(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); return g;
}

// ---- skeleton ----
// spec: { name: [parent, x, y, z] } in model space. Returns bones by name, bind positions and a skinning helper.
export class Rig {
  constructor(spec) {
    this.names = Object.keys(spec); this.bones = {}; this.rest = {}; this.root = new THREE.Group(); this.list = [];
    for (const n of this.names) { const [pa, x, y, z] = spec[n], b = new THREE.Bone(); b.name = n; this.rest[n] = V(x, y, z); b.position.copy(this.rest[n]); if (pa) { b.position.sub(this.rest[pa]); this.bones[pa].add(b); } else this.root.add(b); this.bones[n] = b; this.list.push(b); }
    this.root.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(this.list);
  }
  // segs: [[bone, endPoint | null], ...]; each vertex follows the closest bones
  skin(g, mat, segs, pow = 7) {
    const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), S = segs.map(([n, e, bias = 0]) => ({ i: this.names.indexOf(n), a: this.rest[n].toArray(), b: e, bias }));
    for (let i = 0; i < p.count; i++) {
      const w = S.map((s) => ({ i: s.i, w: Math.pow(1 / (0.02 + Math.max(0, cap(p.getX(i), p.getY(i), p.getZ(i), s.a, s.b, 0, 0) + s.bias)), pow) })).sort((a, b) => b.w - a.w).slice(0, 4); let t = 0; for (const q of w) t += q.w;
      w.forEach((q, k) => { si[i * 4 + k] = q.i; sw[i * 4 + k] = q.w / t; });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, mat); m.bind(this.skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.root.add(m); return m;
  }
  pin(o, bone) { const r = this.rest[bone]; o.position.sub(r); this.bones[bone].add(o); o.traverse((q) => { q.castShadow = q.receiveShadow = true; q.frustumCulled = false; }); return o; }
}
