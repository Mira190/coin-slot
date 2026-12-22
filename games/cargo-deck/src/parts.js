// Modelling helpers. `Steel` gathers everything that wears paint into one mesh; `Bins` merges the rest per material.
import { THREE } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = V(0, 0, 0), ONE = V(1, 1, 1);
export const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), ONE);
export const aim = (a, b) => { const d = b.clone().sub(a), l = d.length(); return [new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), ONE), l]; };
export const uvBox = (g, k = 1, off = 0) => { const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)), [s, t] = b >= a && b >= c ? [x, z] : a > c ? [z, y] : [x, y]; u[i * 2] = s * k + off; u[i * 2 + 1] = t * k + off * 0.7; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; };

export class Steel {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.E = []; this.P = []; this.D = []; this.i = []; this.root = new THREE.Matrix4(); this.seed = 1; this.o = { c: [0.5, 0.5, 0.5], w: 0.5, m: 0, d: 0 }; }
  set(c, w = 0.5, m = 0, d = 0) { this.o = { c, w, m, d }; return this; }
  begin(M) { this.M = M ? _m.copy(this.root).multiply(M).clone() : this.root.clone(); this.N = _n.getNormalMatrix(this.M).clone(); this.seed = (this.seed * 1.618 + 0.37) % 97; }
  vert(x, y, z, nx, ny, nz, u, v, e, dx = 0, dy = 0) { _v.set(x, y, z).applyMatrix4(this.M); this.p.push(_v.x, _v.y, _v.z); _v.set(nx, ny, nz).applyMatrix3(this.N).normalize(); this.n.push(_v.x, _v.y, _v.z); this.u.push(u, v); this.c.push(...this.o.c); if (e) this.E.push(e[0], e[1], e[2], e[3]); else this.E.push(0, 0, 9, 9); this.P.push(this.o.w, this.seed, this.o.m, this.o.d); this.D.push(dx, dy); return this.p.length / 3 - 1; }
  // a triangle wound to face the way its normals point
  tri(A, B, C) { const p = this.p, n = this.n; A *= 3; B *= 3; C *= 3; const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2], o = (uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]); o > 0 ? this.i.push(A / 3, B / 3, C / 3) : this.i.push(A / 3, C / 3, B / 3); }
  // chamfered box centred on x/z, standing on y = 0 of its matrix
  box(w, h, d, M, r = 0.012, dec) {
    this.begin(M); r = Math.min(r, w / 3, h / 3, d / 3); const H = [w / 2, h / 2, d / 2], id = {}, ax = [[1, 2], [2, 0], [0, 1]], jit = this.seed * 1.3;
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const [b, c] = a === 1 ? [0, 2] : a === 0 ? [2, 1] : [0, 1], q = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const P = [0, 0, 0], n = [0, 0, 0]; n[a] = s; P[a] = s * H[a]; P[b] = i * (H[b] - r); P[c] = j * (H[c] - r); let D0 = 0, D1 = 0; if (dec && dec.a === a && (dec.s === 0 || dec.s === s)) { const fu = a === 0 ? -s * i : a === 2 ? s * i : i, fv = a === 1 ? -j : j; D0 = dec.r[0] + (fu * 0.5 + 0.5) * dec.r[2]; D1 = dec.r[1] + (fv * 0.5 + 0.5) * dec.r[3]; } q.push(this.vert(P[0], P[1] + H[1], P[2], n[0], n[1], n[2], P[b] + jit, P[c] + (c === 1 ? H[1] : 0), [P[b], P[c], H[b], H[c]], D0, D1)); id[a + ',' + s + ',' + (b === 0 ? i : 0) + ',' + (c === 1 ? j : 0) + ',' + (b === 2 ? i : c === 2 ? j : 0)] = q[q.length - 1]; }
      this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]);
    }
    if (r < 0.003) return this;
    const face = (a, s, x, y, z) => { const k = [x, y, z]; k[a] = 0; return id[a + ',' + s + ',' + k[0] + ',' + k[1] + ',' + k[2]]; };
    for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [-1, 1]) for (const t of [-1, 1]) { const e = (f, sf, k) => { const x = [0, 0, 0]; x[a] = s; x[b] = t; x[c] = k; return face(f, sf, ...x); }; const A = e(a, s, -1), B = e(a, s, 1), C = e(b, t, 1), D = e(b, t, -1); this.tri(A, B, C); this.tri(A, C, D); }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) this.tri(face(0, x, x, y, z), face(1, y, x, y, z), face(2, z, x, y, z));
    return this;
  }
  // cylinder standing on y = 0
  cyl(r, h, M, seg = 20, rt = r, cap = 3) {
    this.begin(M); const a = [], sl = (r - rt) / h; for (let i = 0; i <= seg; i++) { const t = i / seg * 6.2831853, c = Math.cos(t), s = Math.sin(t); a.push(this.vert(c * r, 0, s * r, c, sl, s, t * r + this.seed, 0, [0, -h / 2, 9, h / 2]), this.vert(c * rt, h, s * rt, c, sl, s, t * r + this.seed, h, [0, h / 2, 9, h / 2])); }
    for (let i = 0; i < seg; i++) { const o = i * 2; this.tri(a[o], a[o + 1], a[o + 3]); this.tri(a[o], a[o + 3], a[o + 2]); }
    for (const [y, R, s, b] of [[0, r, -1, 1], [h, rt, 1, 2]]) if (cap & b && R > 0.004) { const m = this.vert(0, y, 0, 0, s, 0, 0, 0, [0, 0, R, R]), k = []; for (let i = 0; i <= seg; i++) { const t = i / seg * 6.2831853; k.push(this.vert(Math.cos(t) * R, y, Math.sin(t) * R, 0, s, 0, Math.cos(t) * R, Math.sin(t) * R, [R, 0, R, R])); } for (let i = 0; i < seg; i++) this.tri(m, k[i], k[i + 1]); }
    return this;
  }
  rod(a, b, r, seg = 8) { const [M, l] = aim(V(...a), V(...b)); M.multiply(at(0, -l / 2, 0)); return this.cyl(r, l, M, seg); }
  bar(a, b, w, d) { const A = V(...a), [M, l] = aim(A, V(...b)); return this.box(w, l, d, M.multiply(at(0, -l / 2, 0)), Math.min(w, d) * 0.12); }
  pipe(pts, r, seg = 8, k = 0.5, n = 0) { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', k); return this.geo(new THREE.TubeGeometry(c, n || pts.length * 8, r, seg), null, 1); }
  geo(g, M, uvk = 0, e) { this.begin(M); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, o = this.p.length / 3; if (!uvk) uvBox(g); const U = g.attributes.uv; for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), U.getX(i), U.getY(i), e); if (g.index) for (const i of g.index.array) this.i.push(o + i); else for (let i = 0; i < p.count; i++) this.i.push(o + i); return this; }
  quad(w, d, M, dec) { this.begin(M); const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.vert(i * w / 2, 0, j * d / 2, 0, 1, 0, i * w / 2, j * d / 2, null, dec ? dec[0] + (i * 0.5 + 0.5) * dec[2] : 0, dec ? dec[1] + (-j * 0.5 + 0.5) * dec[3] : 0)); this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]); return this; }
  // corrugated sheet in the x/y plane facing +z: hard creases along the folds, dents pushed in
  sheet(L, H, M, { pitch = 0.278, depth = 0.036, rows = 8, dents = 0, rnd = Math.random, dec } = {}) {
    this.begin(M); const n = Math.max(2, Math.round(L / pitch)), pw = L / n, ds = []; for (let i = 0; i < dents; i++) { const r = 0.16 + rnd() * 0.5; ds.push([rnd() * L - L / 2, rnd() * H, r, r * (0.6 + rnd()), 0.025 + rnd() * 0.075]); }
    const push = (x, y) => { let z = 0; for (const [a, b, r, s, k] of ds) { const q = ((x - a) / r) ** 2 + ((y - b) / s) ** 2; if (q < 5) z -= k * Math.exp(-q * 1.6); } return z; };
    for (let i = 0; i < n; i++) for (const [a, b, za, zb] of [[0, 0.34, 0, 0], [0.34, 0.5, 0, -1], [0.5, 0.84, -1, -1], [0.84, 1, -1, 0]]) {
      const x0 = -L / 2 + (i + a) * pw, x1 = -L / 2 + (i + b) * pw, w = x1 - x0, dz = (zb - za) * depth, l = Math.hypot(w, dz), o = this.p.length / 3, ed = za === 0 && zb === 0 ? 0.05 : 0.4;
      for (let j = 0; j <= rows; j++) { const y = H * j / rows; for (const [x, z] of [[x0, za * depth], [x1, zb * depth]]) { const q = push(x, y), gx = (push(x + 0.02, y) - q) / 0.02, gy = (push(x, y + 0.02) - q) / 0.02; this.vert(x, y, z + q, -dz / l - gx, -gy, w / l, x + L / 2, y, [0, 0, ed, 9], dec ? dec[0] + (x / L + 0.5) * dec[2] : 0, dec ? dec[1] + y / H * dec[3] : 0); } }
      for (let j = 0; j < rows; j++) { const k = o + j * 2; this.tri(k, k + 1, k + 3); this.tri(k, k + 3, k + 2); }
    }
    return this;
  }
  mesh(mat) { const g = new THREE.BufferGeometry(), f = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aE', this.E, 4); f('aP', this.P, 4); f('aD', this.D, 2); g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}
export class Bins {
  constructor() { this.b = new Map(); this.root = new THREE.Matrix4(); }
  add(geo, mat, M, k = 1, keep) { let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); if (!keep) uvBox(g, k, Math.random() * 3); if (M) g.applyMatrix4(M); g.applyMatrix4(this.root); if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(g); return this; }
  box(w, h, d, mat, M, k = 1) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return this.add(g, mat, M, k); }
  done(parent) { for (const [mat, l] of this.b) { const m = new THREE.Mesh(mergeGeometries(l, false), mat); m.castShadow = m.receiveShadow = true; parent.add(m); } }
}
