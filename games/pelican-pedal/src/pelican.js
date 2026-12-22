// The pelican: a great white pelican built as real layers. A lofted body carries about five thousand
// overlapping feather cards, all in one skinned mesh; the wings are separate flight feathers and coverts that
// move between a folded and a spread pose; bill, pouch, eyes, legs and webbed feet are their own meshes.
// Pelican-local: origin on the saddle, +z forward, +y up, +x the bird's left. Units are metres.
import { THREE, V, V3, TAU, clamp, mix, smooth, rng, damp, mesh, clean, mergeGeometries, ik2, curveTube } from './lib.js';
import { pbr, noise, fbm, cells, lerp3, Batch } from '../../../arcade/gfx/kit.js';

export const SUN = { dir: { value: new THREE.Vector3(0, 1, 0) }, col: { value: new THREE.Color(1, 1, 1) } };   // shared with the world's sun

// ---------- spine: knot, position, half width, dorsal and ventral radius ----------
const K = [
  // y, z, rx, dorsal, ventral
  [0.888, 0.285, 0.027, 0.021, 0.028], [0.900, 0.236, 0.041, 0.040, 0.041], [0.878, 0.176, 0.040, 0.043, 0.038],
  [0.800, 0.126, 0.036, 0.036, 0.036], [0.690, 0.140, 0.036, 0.036, 0.037], [0.575, 0.196, 0.044, 0.042, 0.045], [0.468, 0.220, 0.064, 0.056, 0.066],
  [0.375, 0.175, 0.106, 0.080, 0.098], [0.285, 0.085, 0.156, 0.112, 0.156], [0.205, -0.025, 0.176, 0.132, 0.170], [0.140, -0.150, 0.156, 0.114, 0.134],
  [0.098, -0.265, 0.100, 0.070, 0.082], [0.080, -0.345, 0.056, 0.034, 0.040], [0.074, -0.400, 0.022, 0.012, 0.014]
];
const NK = K.length, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const samp = (t, j) => { t = clamp(t, 0, NK - 1.0001); const i = Math.floor(t), f = t - i; return cr(K[Math.max(0, i - 1)][j], K[i][j], K[i + 1][j], K[Math.min(NK - 1, i + 2)][j], f); };
export const HP = V(0, 0.895, 0.215);                                  // head bone, rest position
function surf(t, th, off = 0, out = V()) {
  const y = samp(t, 0), z = samp(t, 1), e = 0.02; let ty = samp(t + e, 0) - samp(t - e, 0), tz = samp(t + e, 1) - samp(t - e, 1); const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l;
  const c = Math.cos(th), s = Math.sin(th), r = c > 0 ? samp(t, 3) : samp(t, 4), h = c * (r + off), x = s * (samp(t, 2) + off);
  return out.set(x, y + h * -tz, z + h * ty);                          // dorsal axis = (0, -tz, ty)
}
const _p = V(), _q = V(), _r = V(), _s = V();
function frame(t, th, off = 0) {                                       // position, outward normal, direction towards the tail
  const p = surf(t, th, off), a = surf(t - 0.06, th, off, _p), b = surf(t + 0.06, th, off, _q), c = surf(t, th - 0.05, off, _r), d = surf(t, th + 0.05, off, _s);
  const flow = V().subVectors(b, a), side = V().subVectors(d, c), n = V().crossVectors(side, flow).normalize(); if (n.dot(V().subVectors(p, V(0, samp(t, 0), samp(t, 1)))) < 0) n.negate();
  return { p, n, flow: flow.normalize() };
}

// ---------- feather textures ----------
function featherSet(kind) {                                            // u across the vane, v from quill to tip
  const N = 256, st = kind === 'flight' ? 0.9 : 1.25, d = new Uint8Array(N * N * 4), H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / N * 2 - 1, v = (y + 0.5) / N, a = Math.abs(u), b = v * st - a * 0.42, w = b * (kind === 'flight' ? 46 : 26) + (noise(u * 0.5 + 0.5, v, 8, 3) - 0.5) * 1.6;
    const barb = 0.5 + 0.5 * Math.cos(w * TAU), split = smooth(0.66, 0.8, noise((b + 1) * 0.5, u > 0 ? 0.3 : 0.7, 22, 5, 2)) * smooth(0.25, 0.9, a) * smooth(0.25, 0.7, v), rach = 1 - smooth(0.02, 0.055, a * (1.2 - v * 0.3));
    H[y * N + x] = barb * 0.16 + rach * 0.9 - split * 0.5 + (1 - a * a) * 0.5;
    const fray = kind === 'flight' ? 0 : smooth(0.78, 1, v + a * 0.12) * (noise((b + 1) * 0.5, a, 90, 9, 3) - 0.25) * 1.2 + smooth(0.82, 1, a) * (noise((b + 1) * 0.5, 0.5, 70, 11, 2) - 0.35) * 1.2;
    let c = (kind === 'flight' ? 0.8 : 0.9) + barb * 0.1 - split * 0.32 + rach * 0.08; c *= mix(kind === 'flight' ? 0.52 : 0.7, 1, smooth(0.02, 0.46, v)); c *= 1 - smooth(0.72, 1, a) * 0.1;
    const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = clamp(c) * 255; d[i + 3] = (split * smooth(0.6, 0.9, a) > 0.55 || fray > 0.42 ? 0 : 1) * 255;
  }
  const n = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = (H[y * N + Math.min(N - 1, x + 1)] - H[y * N + Math.max(0, x - 1)]) * 1.3, dy = (H[Math.min(N - 1, y + 1) * N + x] - H[Math.max(0, y - 1) * N + x]) * 1.3, l = 1 / Math.hypot(dx, dy, 1); n[i * 4] = (0.5 - dx * l * 0.5) * 255; n[i * 4 + 1] = (0.5 - dy * l * 0.5) * 255; n[i * 4 + 2] = (0.5 + l * 0.5) * 255; n[i * 4 + 3] = 255; }
  const mk = (a, srgb) => { const t = new THREE.DataTexture(a, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(d, true), normalMap: mk(n) };
}
// light through thin vanes and skin: a sun-facing-away term plus a rim, tinted by the surface itself
export function translucent(m, k, rim = 0.35, extra = '') {
  m.onBeforeCompile = (s) => {
    s.uniforms.sunDir = SUN.dir; s.uniforms.sunCol = SUN.col;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunDir, sunCol;')
      .replace('#include <opaque_fragment>', `{ vec3 sl = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz), vd = normalize(vViewPosition); float bk = max(0.0, dot(-normal, sl)), th = pow(max(0.0, dot(-vd, sl)), 3.0), fr = pow(1.0 - abs(dot(normal, vd)), 3.0);
        vec3 tr = diffuseColor.rgb * sunCol * (${k.toFixed(3)} * bk + ${rim.toFixed(3)} * th * (0.25 + fr)); ${extra} outgoingLight += tr; }\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'tr' + k + rim + extra; return m;
}

// one feather: quill at the origin, length along +y, face towards +z
function card(rows, o = {}) {
  const pos = [], nor = [], uv = [], idx = [], curl = o.curl ?? 0.1, camber = o.camber ?? 0.1, asym = o.asym || 0, tip = o.tip ?? 0.35;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows, tw = v < 1 - tip ? 1 : Math.sqrt(Math.max(0, 1 - ((v - 1 + tip) / tip) ** 2)), w = 0.5 * mix(o.base ?? 0.6, 1, smooth(0, 0.4, v)) * Math.max(0.05, tw);
    for (let j = 0; j <= 2; j++) { const s = j - 1, k = s < 0 ? w * (1 - asym) : w * (1 + asym * 0.3), ny = -curl * 2 * v * -1; pos.push(s * k, v, -curl * v * v - (s ? camber * k : 0)); const n = V(s * camber * 2.2, ny * 0.7, 1).normalize(); nor.push(n.x, n.y, n.z); uv.push(0.5 + s * k * 0.98 / Math.max(w, 0.001) * mix(0.5, 0.5, v), v * 0.98 * (o.cut ?? 1) + 0.01); }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
const basis = (dir, n, q = new THREE.Quaternion()) => { const x = _p.crossVectors(dir, n).normalize(), z = _q.crossVectors(x, dir).normalize(); return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, _r.copy(dir).normalize(), z)); };

// ---------- plumage: collects cards and lofts into one skinned geometry ----------
const BONES = ['body', 'n6', 'n5', 'n4', 'n3', 'head', 'uL', 'fL', 'hL', 'uR', 'fR', 'hR', 'tL', 'tR'], BI = Object.fromEntries(BONES.map((b, i) => [b, i]));
const spineBones = (t) => { if (t >= 7) return [0, 0, 1]; if (t <= 2) return [5, 5, 1]; const k = Math.floor(t), f = t - k, at = (i) => (i >= 7 ? 0 : i <= 2 ? 5 : 7 - i); return [at(k), at(k + 1), 1 - smooth(0, 1, f)]; };
class Plumage {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.si = []; this.sw = []; this.i = []; this.m = new THREE.Matrix4(); this.cards = 0; }
  card(g, pos, q, len, wid, col, sk) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = this.p.length / 3, m = this.m.compose(pos, q, _s.set(wid, len, len * 0.6)), v = _p; this.cards++;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i).applyQuaternion(q); this.n.push(v.x, v.y, v.z); this.u.push(U.getX(i), U.getY(i)); this.c.push(col[0], col[1], col[2]); this.si.push(sk[0], sk[1], 0, 0); this.sw.push(sk[2], 1 - sk[2], 0, 0); }
    for (const k of g.index.array) this.i.push(base + k);
  }
  geo() { const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); f('skinWeight', this.sw, 4); g.setIndex(this.i); return g; }
}
const WHITE = [0.985, 0.965, 0.93];
function plumeColor(t, th, y, r) {                                     // soft white, a blush on the breast, ochre patch, grey belly
  const front = smooth(0.2, -0.75, Math.cos(th)), oc = Math.exp(-(((t - 7.5) / 0.85) ** 2)) * front, crest = t < 3 && Math.cos(th) > 0.4 ? 0.4 : 0;
  let c = lerp3(WHITE, [0.97, 0.87, 0.77], clamp(0.1 + 0.2 * noise(t / 14, th / TAU, 9, 4))); c = lerp3(c, [0.93, 0.7, 0.4], clamp(oc * 0.55 + crest * 0.25)); c = lerp3(c, [0.68, 0.63, 0.57], smooth(8.4, 10.6, t) * front * 0.4);
  const k = 0.9 + r() * 0.14; return c.map((x, i) => Math.pow(clamp(x * k * (1 + (i - 1) * (r() - 0.6) * 0.05)), 2.2));
}
function buildPlumage() {
  const F = new Plumage(), r = rng(8), small = card(2, { curl: 0.07, tip: 0.55, base: 0.8 }), big = card(3, { curl: 0.12, tip: 0.5 }), long = card(6, { curl: 0.1, tip: 0.32, base: 0.75, cut: 0.74 }), q = new THREE.Quaternion(), axis = V();
  const place = (g, f, len, wid, lift, col, sk, jit = 0.12) => { const d = f.flow.clone().addScaledVector(f.n, lift); d.applyAxisAngle(f.n, (r() - 0.5) * jit * 2).normalize(); basis(d, f.n, q); F.card(g, f.p, q, len, wid, col, sk); };
  // head, neck and body: rows from the tail forward are not needed, depth sorts them; spacing follows feather size
  let t = 0.34; while (t < 12.6) {
    const neck = smooth(6.6, 3.2, t), head = smooth(2.6, 1.4, t), len = mix(mix(0.062, 0.027, smooth(8.6, 5, t)), 0.0155, head), wid = len * mix(0.62, 0.42, neck), step = len * mix(0.36, 0.4, neck);
    const e = 0.05, seg = Math.hypot(samp(t + e, 0) - samp(t - e, 0), samp(t + e, 1) - samp(t - e, 1)) / (2 * e), rad = (samp(t, 2) + (samp(t, 3) + samp(t, 4)) / 2) / 2, n = Math.max(8, Math.round(TAU * rad / (wid * 0.62)));
    for (let i = 0; i < n; i++) {
      const th = ((i + r() * 0.5) / n) * TAU - Math.PI, a = Math.abs(th), tt = t + (r() - 0.5) * step / seg * 0.9;
      if (tt < 1.62 && a > 0.62 && a < 2.3 && !(tt > 1.25 && a < 1.0)) continue;                  // bare face
      if (tt > 8.5 && tt < 10.2 && a > 0.75 && a < 1.7) continue;                                    // under the folded wing
      const f = frame(tt, th, -0.0012); place(len > 0.034 ? big : small, f, len * (0.85 + r() * 0.35), wid * (0.9 + r() * 0.25), mix(0.12, 0.2, r()) * mix(1, 0.8, neck), plumeColor(tt, th, f.p.y, r), spineBones(tt), mix(0.16, 0.28, neck));
    }
    t += step / seg;
  }
  // shaggy nape crest
  for (let i = 0; i < 130; i++) { const f = frame(1.7 + r() * 1.9, (r() - 0.5) * 1.0, 0), d = f.flow.clone().addScaledVector(f.n, 0.12 + r() * 0.26).add(V((r() - 0.5) * 0.3, 0, 0)).normalize(); basis(d, f.n, q); F.card(small, f.p, q, 0.03 + r() * 0.034, 0.008 + r() * 0.005, plumeColor(2.2, 0, 0, r), [5, 5, 1]); }
  // tail: two fanned layers
  for (let L = 0; L < 2; L++) for (let i = -8; i <= 8; i++) { const a = i / 8, d = V(a * 0.4, 0.03 - Math.abs(a) * 0.12, -1).normalize(), n = V(a * 0.35, 1, 0.05); basis(d, n, q); const c = plumeColor(11.8, 0.2, 0, r); F.card(long, V(a * 0.042, 0.094 - Math.abs(a) * 0.016 + L * 0.008, -0.325 + L * 0.02), q, (L ? 0.12 : 0.225) * (1 - Math.abs(a) * 0.16), L ? 0.05 : 0.056, c.map((x) => x * 0.96), [0, 0, 1]); }
  // limbs in bone space: thighs hang along -y, arm segments run along +y
  const limb = (b, len, r0, r1, sz, dark, dirY, cap = 0.16) => { const rows = Math.round(len / (sz * 0.36)); for (let j = 0; j <= rows; j++) { const k = j / rows, ra = mix(r0, r1, Math.pow(k, 0.8)) * Math.sqrt(1 - Math.pow(clamp(1 - k / cap), 2)) + 0.002, n = Math.round(TAU * ra / (sz * 0.36)); for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2 + r() * 0.3) / n * TAU, nn = V(Math.cos(a), 0.05, Math.sin(a)).normalize(), d = V(0, dirY, 0).addScaledVector(nn, 0.12 + r() * 0.12).normalize(); basis(d, nn, q); const c = plumeColor(9, 1.4, 0, r).map((x) => x * dark); F.card(big, V(Math.cos(a) * ra, dirY * k * len, Math.sin(a) * ra), q, sz * (0.9 + r() * 0.3), sz * 0.55, c, [BI[b], BI[b], 1]); } } };
  for (const s of ['L', 'R']) { limb('t' + s, 0.21, 0.074, 0.022, 0.05, 0.94, -1); limb('u' + s, 0.2, 0.046, 0.034, 0.042, 1, 1, 0.3); limb('f' + s, 0.34, 0.032, 0.02, 0.034, 1, 1, 0.1); limb('h' + s, 0.1, 0.021, 0.01, 0.03, 1, 1, 0.12);
    // the wing's trailing edge hangs off the forearm: three rows of coverts, then dark secondaries
    const sd = s === 'L' ? 1 : -1; for (let L = 0; L < 4; L++) for (let i = 0; i < 17; i++) { const k = (i + (L % 2) * 0.5 + r() * 0.2) / 17, d = V(-sd * (0.1 - L * 0.03), -0.55 - k * 0.1, -1).normalize(), n = V(-sd, 0.1, -0.1).normalize(); basis(d, n, q); const len = [0.15, 0.115, 0.08, 0.055][L] * mix(1.1, 0.72, k), c = L ? plumeColor(9, 1.4, 0, r) : [0.03, 0.028, 0.028]; F.card(L ? big : long, V(-sd * (0.004 + L * 0.007) + (r() - 0.5) * 0.003, 0.02 + k * 0.315, -0.006 + L * 0.006), q, len, mix(0.05, 0.042, k), c, [BI['f' + s], BI['f' + s], 1]); } }
  return F;
}
// the skin under the feathers: closes every gap and carries the bare face
function buildSkin() {
  const T = 90, N = 40, pos = [], nor = [], col = [], uv = [], si = [], sw = [], idx = [];
  for (let i = 0; i <= T; i++) { const t = i / T * (NK - 1.001), sk = spineBones(t);
    for (let j = 0; j <= N; j++) { const th = j / N * TAU - Math.PI, f = frame(t, th, -0.003), a = Math.abs(th), bare = smooth(1.72, 1.5, t + 0.04 * Math.sin(j * 9)) * smooth(0.52, 0.72, a) * smooth(2.5, 2.2, a), n = noise(t / 14, j / N, 60, 3);
      const c = lerp3(lerp3([0.88, 0.85, 0.8], [0.95, 0.9, 0.84], n), lerp3([0.88, 0.5, 0.36], [0.95, 0.68, 0.45], n), bare).map((x) => x ** 2.2 * (bare > 0.5 ? 1 : 0.72));
      pos.push(f.p.x, f.p.y, f.p.z); nor.push(f.n.x, f.n.y, f.n.z); col.push(...c); uv.push(j / N * 6, t * 1.4); si.push(sk[0], sk[1], 0, 0); sw.push(sk[2], 1 - sk[2], 0, 0); } }
  for (let i = 0; i < T; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', pos, 3); f('normal', nor, 3); f('color', col, 3); f('uv', uv, 2); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); f('skinWeight', sw, 4); g.setIndex(idx); return g;
}

// ---------- bill ----------
const BILL = 0.375, HINGE = V(0, -0.0085, 0.05);
const billW = (u) => mix(0.0275, 0.0135, Math.pow(u, 0.7)) + 0.0065 * Math.exp(-(((u - 0.9) / 0.09) ** 2)) - 0.012 * smooth(0.95, 1, u);
function upperBill() {
  const U = 60, J = 18, pos = [], col = [], uv = [], idx = [];
  for (let i = 0; i <= U; i++) { const u = i / U, w = billW(u), h = mix(0.027, 0.0065, Math.pow(u, 0.62)) + 0.002 * Math.exp(-(((u - 0.92) / 0.05) ** 2)), hook = smooth(0.915, 1, u), z = u * BILL - hook * hook * 0.006, drop = hook * hook * 0.026 + 0.006 * u * u;
    for (let j = 0; j <= J; j++) { const a = j / J * TAU, s = Math.sin(a), c = Math.cos(a), top = c > 0, ridge = Math.exp(-((s / 0.3) ** 2)) * (top ? 1 : 0), x = s * w, y = (top ? c * h * 0.62 + ridge * h * 0.45 : c * 0.004 + (1 - Math.abs(s)) * 0.002) - drop;
      pos.push(x, y, z + 0.055); uv.push(j / J * 2, u * 3);
      const e = smooth(0.8, 1, Math.abs(s)), n = noise(j / J, u, 14, 3, 4); let k = lerp3([0.42, 0.45, 0.5], [0.66, 0.64, 0.6], n); k = lerp3(k, [0.83, 0.68, 0.45], ridge * 0.55 * (1 - u * 0.5)); k = lerp3(k, [0.86, 0.5, 0.42], e * 0.75); k = lerp3(k, [0.9, 0.66, 0.5], smooth(0.12, 0, u) * 0.8); k = lerp3(k, [0.62, 0.09, 0.06], smooth(0.9, 0.95, u)); col.push(...k.map((v) => v ** 2.2)); } }
  for (let i = 0; i < U; i++) for (let j = 0; j < J; j++) { const a = i * (J + 1) + j, b = a + J + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---------- pouch: a sheet hung between the two jaw blades, rebuilt every frame ----------
const PU = 30, PV = 20;
class Pouch {
  constructor() {
    const n = (PU + 1) * (PV + 1), uv = [], idx = [], col = []; this.pos = new Float32Array(n * 3);
    for (let i = 0; i <= PU; i++) for (let j = 0; j <= PV; j++) { const u = i / PU, v = j / PV; uv.push(v, u * 1.5); const e = Math.abs(v * 2 - 1), c = lerp3(lerp3([0.93, 0.6, 0.22], [0.9, 0.42, 0.16], smooth(0.1, 0.6, u) * (1 - e)), [0.92, 0.6, 0.42], smooth(0.72, 1, e) * 0.7 + smooth(0.12, 0, u) * 0.6); col.push(...c.map((x) => x ** 2.2)); }
    for (let i = 0; i < PU; i++) for (let j = 0; j < PV; j++) { const a = i * (PV + 1) + j, b = a + PV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    // wrinkles run along the bill, veins branch across them
    const vein = (u, v) => { const w = u + (fbm(u, v, 5, 3, 7) - 0.5) * 0.22, a = Math.abs(((w * 7) % 1) - 0.5) * 2, b = cells(u, v, 9, 4).edge; return Math.max((1 - smooth(0, 0.16, a)) * smooth(0.35, 0.6, noise(u, v, 6, 9)), (1 - smooth(0, 0.05, b)) * 0.7); };
    const t = pbr({ size: 256, bump: 1.2, height: (u, v) => 0.4 + 0.5 * fbm(u + (fbm(u, v, 4, 2, 5) - 0.5) * 0.1, v, 26, 3, 2, 3) + vein(u, v) * 0.18 + noise(u, v, 90, 8) * 0.08, color: (u, v, h) => lerp3([1, 0.97, 0.92], [0.8, 0.34, 0.22], vein(u, v) * 0.75).map((x) => x * (0.72 + h * 0.38)), rough: (u, v, h) => 0.34 + h * 0.22 });
    this.mat = translucent(new THREE.MeshPhysicalMaterial({ ...t, vertexColors: true, roughness: 1, clearcoat: 0.3, clearcoatRoughness: 0.35, side: THREE.DoubleSide }), 0.62, 0.7);
    this.mesh = mesh(g, this.mat); this.mesh.frustumCulled = false; this.sx = 0; this.vx = 0; this.sz = 0; this.vz = 0; this.fill = 0; this.sy = 0; this.vy = 0;
  }
  update(dt, t, jaw, load, ax, az, ay) {
    this.fill = damp(this.fill, load, 6, dt); const f = this.fill, k = mix(150, 60, f), c = mix(9, 4.5, f);
    this.vx += (-ax * mix(0.1, 0.55, f) - k * this.sx - c * this.vx) * dt; this.sx = clamp(this.sx + this.vx * dt, -0.09, 0.09);
    this.vz += (-az * mix(0.1, 0.4, f) - k * this.sz - c * this.vz) * dt; this.sz = clamp(this.sz + this.vz * dt, -0.05, 0.05);
    this.vy += (-ay * 0.2 - k * 1.6 * this.sy - c * this.vy) * dt; this.sy = clamp(this.sy + this.vy * dt, -0.04, 0.05);
    const p = this.pos, cj = Math.cos(jaw), sj = Math.sin(jaw), D = 0.044 + f * 0.125 + jaw * 0.05 + this.sy;
    for (let i = 0, q = 0; i <= PU; i++) {
      const u = i / PU, z = u * BILL * 0.955, rw = (billW(u) * 0.94 + Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.004 + jaw * 0.028 + f * 0.012)) * (1 - smooth(0.95, 1, u) * 0.7), sh = Math.pow(Math.sin(Math.PI * Math.pow(clamp(u * 0.985 + 0.012), mix(0.62, 0.5, f))), mix(0.8, 0.6, f)), d = D * sh + 0.001, y0 = -z * sj, z0 = z * cj, back = smooth(0.2, 0, u);
      for (let j = 0; j <= PV; j++, q += 3) {
        const v = j / PV * 2 - 1, a = Math.pow(1 - Math.pow(Math.abs(v), 2.3), 0.72), bulge = 1 + Math.sin(Math.min(1, a * 1.0) * Math.PI) * (0.1 + f * 0.75) * sh, lump = f * 0.011 * a * (Math.sin(u * 17 + v * 3.1 + t * 1.3) + Math.sin(u * 9 - v * 6.3 - t * 0.9));
        const wob = Math.sin(u * 40 + v * 2) * 0.0009 * a * (1 - f);
        p[q] = v * rw * bulge + this.sx * a * sh + lump * v; p[q + 1] = HINGE.y - 0.006 * u * u + y0 - d * a - lump * 0.6 + wob - back * a * 0.012; p[q + 2] = HINGE.z + 0.006 + z0 + this.sz * a * sh - back * a * 0.03 - a * d * sj * 0.4;
      }
    }
    this.g.attributes.position.needsUpdate = true; this.g.computeVertexNormals();
  }
}
function jawGeo() {                                                    // two thin blades joined at the tip
  const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(V(billW(u) * 0.95 * (1 - smooth(0.94, 1, u)), -0.006 * u * u, u * BILL * 0.965)); } for (let i = 19; i >= 0; i--) pts.push(V(-pts[i].x, 0, pts[i].z));
  const g = curveTube(pts, 0.0034, 120, 8); return g;
}

// ---------- feet: four webbed toes, soles on the pedal ----------
function footGeo(sd) {
  const toes = [[-0.62, 0.105], [-0.1, 0.135], [0.42, 0.125], [1.05, 0.07]], parts = [], P = []; const S = 26;
  for (let i = 0; i <= S; i++) { const k = i / S * 3, a = Math.floor(Math.min(2.999, k)), f = k - a, an = mix(toes[a][0], toes[a + 1][0], f) * sd, w = Math.sin(f * Math.PI), l = mix(toes[a][1], toes[a + 1][1], f) * (1 - w * 0.17); P.push([an, l, w]); }
  const pos = [], idx = [], uv = [], R = 9; for (let r = 0; r <= R; r++) for (let i = 0; i <= S; i++) { const [an, l, w] = P[i], k = r / R, d = 0.006 + l * k; pos.push(Math.sin(an) * d, 0.004 + Math.sin(k * Math.PI * 0.9) * 0.008 * (1 - k * 0.5) - w * 0.004 * k + Math.sin(i * 1.9 + r) * 0.0007 - k * k * 0.007, Math.cos(an) * d); uv.push(i / S * 2, k); }
  for (let r = 0; r < R; r++) for (let i = 0; i < S; i++) { const a = r * (S + 1) + i, b = a + S + 1; if (sd > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const web = new THREE.BufferGeometry(); web.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); web.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); web.setIndex(idx); web.computeVertexNormals();
  for (const [an, l] of toes) { const d = V(Math.sin(an * sd), 0, Math.cos(an * sd)), at = (k, y) => d.clone().multiplyScalar(0.004 + l * k).setY(y); parts.push(clean(curveTube([at(0, 0.014), at(0.3, 0.0165), at(0.62, 0.011), at(0.98, 0.0005)], 0.0062, 16, 8))); const jt = [[0.3, 0.0165], [0.62, 0.011]]; for (const [k, y] of jt) parts.push(clean(new THREE.SphereGeometry(0.0074, 10, 8).translate(...at(k, y).toArray()))); const c = new THREE.ConeGeometry(0.004, 0.02, 8).rotateX(Math.PI / 2 + 0.35).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)); const e = at(1.02, -0.001); parts.push(clean(c.translate(e.x, e.y, e.z))); }
  parts.push(clean(new THREE.SphereGeometry(0.0125, 14, 10).scale(1, 1.05, 1.1).translate(0, 0.014, 0)));
  return { web, bone: mergeGeometries(parts) };
}

// ---------- wings: every feather has a folded and a spread placement ----------
const wingPt = (q, sd, o) => { const A = [[0.12, 0.345, 0.075], [0.31, 0.42, 0.035], [0.64, 0.475, 0.12], [0.86, 0.47, 0.05]], k = q * 3, i = Math.min(2, Math.floor(k)), f = k - i; return o.set(mix(A[i][0], A[i + 1][0], f) * sd, mix(A[i][1], A[i + 1][1], f), mix(A[i][2], A[i + 1][2], f)); };
class Wings {
  constructor(group, white, dark) {
    this.f = { white: [], dark: [] }; const r = rng(31), dirTail = (f, down) => f.flow.clone().addScaledVector(f.n, 0.04).add(V(0, down, 0)).normalize();
    for (const sd of [1, -1]) {
      const add = (k, fold, q, chord, up, len, wid, dir, col) => { const qa = basis(fold.d, fold.n), n = V(0, 1, 0.12 + chord * 0.6), qb = basis(dir.normalize(), n); this.f[k].push({ sd, a: fold.p, qa, q, chord, up, qb, len, wid, col, la: fold.len ?? len, wa: fold.wid ?? wid }); };
      // coverts: a staggered shield, small at the leading edge, larger behind
      for (let c = 0; c < 13; c++) for (let j = 0; j < 12; j++) {
        const k = c / 12, h = (j + (c % 2) * 0.5) / 12, t = 7.72 + k * 2.85 + (r() - 0.5) * 0.07, th = mix(0.3, 1.98 - k * 0.32, h) + (r() - 0.5) * 0.04, f = frame(t, sd * th, 0.012 + Math.sin(h * 3) * 0.02 + 0.012 * Math.sin(k * 3) + k * 0.002), len = mix(0.05, 0.145, k ** 1.3);
        const cc = 0.9 + r() * 0.12, cl = lerp3([0.93, 0.9, 0.855], [0.8, 0.74, 0.68], k * 0.35 + r() * 0.2).map((x) => (x * cc) ** 2.2);
        const q = clamp(h * 0.98 + 0.02), dir = V(sd * mix(0.02, 0.62, smooth(0.62, 1, q)), 0, -1);
        add('white', { p: f.p, n: f.n, d: dirTail(f, -0.12 - k * 0.05), len }, q, -0.01 + k * 0.105, 0.016 - k * 0.004, mix(0.055, 0.15, k), mix(0.045, 0.062, k), dir, cl);
      }
      for (let c = 0; c < 3; c++) for (let j = 0; j < 14; j++) { const q = (j + 0.5) / 14, h = q, f = frame(8.4 + c * 0.7, sd * mix(0.5, 1.75, h), 0.006); add('white', { p: f.p, n: f.n, d: dirTail(f, -0.1), len: 0.07 }, q, 0.02 + c * 0.035, -0.012, 0.09 + c * 0.012, 0.06, V(sd * 0.5 * smooth(0.62, 1, q), 0, -1), [0.7, 0.67, 0.63]); }
      // tertials drape over the rump
      for (let i = 0; i < 6; i++) { const f = frame(9.75 + i * 0.12, sd * (0.3 + i * 0.13), 0.022 - i * 0.001); add('white', { p: f.p, n: f.n, d: dirTail(f, -0.03 - i * 0.015), len: 0.2 }, 0.03 + i * 0.03, 0.09, 0, 0.2, 0.055, V(-sd * 0.1, 0, -1), [0.66, 0.63, 0.6]); }
      // secondaries: black, showing as a dark hem under the coverts
      for (let i = 0; i < 16; i++) { const k = i / 15, f = frame(9.65 + k * 0.45, sd * mix(0.72, 1.62, k), 0.015 - k * 0.003), g = 0.02 + r() * 0.016; add('dark', { p: f.p, n: f.n, d: dirTail(f, -0.2 + k * 0.06), len: 0.225 }, 0.1 + k * 0.56, 0.05, 0.002, 0.29, 0.054, V(sd * 0.03, 0, -1), [g, g * 0.95, g * 0.95]); }
      // primaries: long, stacked, crossing towards the tail
      for (let i = 0; i < 11; i++) { const k = i / 10, f = frame(10.15 + k * 0.3, sd * mix(1.3, 0.78, k), 0.027 + k * 0.007), g = 0.014 + r() * 0.01, d = dirTail(f, 0.0 + k * 0.05); d.x = d.x * 0.5 - sd * 0.05; d.normalize(); add('dark', { p: f.p, n: f.n, d, len: mix(0.26, 0.38, k) }, 0.69 + k * 0.31, 0.02 - k * 0.012, 0.002 + k * 0.001, mix(0.33, 0.43, Math.sin(k * 2.2)), 0.05, V(sd * mix(0.12, 1.9, k ** 1.25), 0, -1), [g, g, g * 1.05]); }
    }
    const gw = card(4, { curl: 0.1, camber: 0.14, tip: 0.42, base: 0.62 }), gd = card(6, { curl: 0.07, camber: 0.12, tip: 0.24, base: 0.5, asym: 0.25 });
    this.w = new Batch(gw, white, this.f.white.length); this.d = new Batch(gd, dark, this.f.dark.length); group.add(this.w, this.d); this.last = '';
  }
  update(openL, openR, flap, ruffle, t) {
    const m = new THREE.Matrix4(), p = V(), q = new THREE.Quaternion(), s = V(), fz = new THREE.Quaternion(), Z = V(0, 0, 1), c = new THREE.Color();
    for (const [k, b] of [['white', this.w], ['dark', this.d]]) { b.begin();
      for (const f of this.f[k]) {
        const o0 = f.sd > 0 ? openL : openR, o = clamp(o0 * 1.25 - (1 - f.q) * 0.0 - (1 - o0) * 0.0), e = o * o * (3 - 2 * o); wingPt(f.q, f.sd, p); p.z -= f.chord; p.y += f.up - f.chord * 0.12;
        const an = f.sd * flap * (0.55 + 0.75 * f.q), px = 0.12 * f.sd, dx = p.x - px, dy = p.y - 0.345, ca = Math.cos(an), sa = Math.sin(an); p.x = px + dx * ca - dy * sa; p.y = 0.345 + dx * sa + dy * ca;
        fz.setFromAxisAngle(Z, an); q.copy(f.qa).slerp(fz.multiply(f.qb), e); p.lerpVectors(f.a, p, e); p.y += Math.sin(e * Math.PI) * 0.05; p.x += Math.sin(e * Math.PI) * 0.06 * f.sd;
        if (ruffle > 0 && e < 0.5) { const w = Math.sin(t * 31 + f.a.z * 40 + f.a.y * 23) * ruffle * 0.03; q.multiply(_fq.setFromAxisAngle(_X, w)); }
        const l = mix(f.la, f.len, e), w = mix(f.wa, f.wid, e); b.add(m.compose(p, q, s.set(w, l, l * 0.7)), c.setRGB(f.col[0], f.col[1], f.col[2]));
      } b.end(); }
  }
}
const _fq = new THREE.Quaternion(), _X = V(1, 0, 0);

// ---------- the bird ----------
export class Pelican {
  constructor() {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const down = featherSet('down'), fl = featherSet('flight'), lim = (o) => new THREE.MeshStandardMaterial({ roughness: 0.78, side: THREE.DoubleSide, alphaTest: 0.5, ...o });
    const M = this.M = {
      feather: translucent(lim({ ...down, vertexColors: true, normalScale: new THREE.Vector2(0.6, 0.6) }), 0.2, 0.6),
      covert: translucent(lim({ ...down, normalScale: new THREE.Vector2(0.75, 0.75) }), 0.26, 0.5),
      flight: translucent(lim({ ...fl, roughness: 0.5, normalScale: new THREE.Vector2(0.8, 0.8) }), 0.35, 0.8),
      skin: new THREE.MeshPhysicalMaterial({ ...pbr({ size: 128, bump: 1.6, height: (u, v) => 1 - cells(u, v, 22, 3).d1 * 0.8 + fbm(u, v, 6, 3) * 0.3, rough: () => 0.62 }), vertexColors: true, roughness: 1 }),
      bill: new THREE.MeshPhysicalMaterial({ ...pbr({ size: 256, bump: 0.7, height: (u, v) => fbm(u, v, 34, 3, 3, 2) * 0.7 + noise(u, v, 90, 5, 6) * 0.2, color: (u, v, h) => { const k = 0.7 + h * 0.42; return [k, k, k]; }, rough: (u, v, h) => 0.3 + h * 0.24 }), vertexColors: true, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      leg: new THREE.MeshPhysicalMaterial({ ...pbr({ size: 256, bump: 2, height: (u, v) => { const c = cells(u, v, 18, 9); return smooth(0, 0.35, c.edge) * 0.6 + c.id * 0.1; }, color: (u, v, h) => lerp3([0.62, 0.25, 0.1], [0.95, 0.56, 0.26], h * 1.1 + fbm(u, v, 4, 3, 2) * 0.25), rough: (u, v, h) => 0.55 - h * 0.18 }), roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.3 })
    };
    M.web = translucent(new THREE.MeshPhysicalMaterial({ map: M.leg.map, normalMap: M.leg.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), color: 0xffd9b8, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.25, side: THREE.DoubleSide }), 0.6, 0.6);
    // skinned plumage
    this.bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; this.body.add(b); return b; }); this.bone = Object.fromEntries(BONES.map((n, i) => [n, this.bones[i]]));
    this.rest = { n6: [6], n5: [5], n4: [4], n3: [3] }; const inv = BONES.map(() => new THREE.Matrix4());
    for (const n of ['n6', 'n5', 'n4', 'n3']) { const k = this.rest[n][0]; this.rest[n] = V(0, K[k][0], K[k][1]); inv[BI[n]].makeTranslation(0, -K[k][0], -K[k][1]); } inv[BI.head].makeTranslation(-HP.x, -HP.y, -HP.z);
    this.restT = { n6: this.tan(6), n5: this.tan(5), n4: this.tan(4), n3: this.tan(3) };
    const sk = new THREE.Skeleton(this.bones, inv), F = buildPlumage(); this.cardCount = F.cards;
    for (const [g, m] of [[F.geo(), M.feather], [buildSkin(), M.skin]]) { const s = new THREE.SkinnedMesh(g, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.matrixAutoUpdate = false; this.body.add(s); (this.skins ||= []).push(s); }
    this.wings = new Wings(this.body, M.covert, M.flight);
    this.buildHead(); this.buildLegs();
    this.s = { openL: 0, openR: 0, flap: 0, jaw: 0, hx: 0, hy: 0, hz: 0, yaw: 0, pitch: 0, roll: 0, vy: 0, blink: 2, t: 0, gulp: 0, lunge: 0, crouch: 0, vx: 0 }; this.lt = V();
    this.mouth = V();
  }
  tan(k) { return V(0, samp(k - 0.05, 0) - samp(k + 0.05, 0), samp(k - 0.05, 1) - samp(k + 0.05, 1)).normalize(); }
  buildHead() {
    const M = this.M, h = this.head = this.bone.head;
    h.add(mesh(upperBill(), M.bill));
    this.jaw = new THREE.Group(); this.jaw.position.copy(HINGE); h.add(this.jaw); const jg = jawGeo(), jc = new Float32Array(jg.attributes.position.count * 3); for (let i = 0; i < jc.length; i += 3) jc.set([0.62, 0.33, 0.2], i); jg.setAttribute('color', new THREE.BufferAttribute(jc, 3)); this.jaw.add(mesh(jg, M.bill)); 
    const nail = new THREE.SphereGeometry(0.0052, 12, 8).scale(1, 0.55, 1.6).translate(0, -0.005, BILL * 0.945), nc = new Float32Array(nail.attributes.position.count * 3); for (let i = 0; i < nc.length; i += 3) nc.set([0.45, 0.06, 0.03], i); nail.setAttribute('color', new THREE.BufferAttribute(nc, 3)); this.jaw.add(mesh(nail, M.bill));
    this.pouch = new Pouch(); h.add(this.pouch.mesh);
    // eyes: a dark red-brown iris under a wet cornea, set in a swollen ring of bare skin
    const N = 128, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4, a = v * 1.0, k = noise(u, 0.5, 46, 3) * 0.5 + noise(u, v, 20, 6) * 0.5; const c = a < 0.13 ? [0.01, 0.008, 0.008] : a < 0.34 ? lerp3([0.2, 0.045, 0.02], [0.52, 0.16, 0.06], k * smooth(0.12, 0.25, a) * 1.1).map((q) => q * (1 - smooth(0.29, 0.34, a) * 0.8)) : [0.06, 0.03, 0.025]; d[i] = c[0] * 255; d[i + 1] = c[1] * 255; d[i + 2] = c[2] * 255; d[i + 3] = 255; }
    const et = new THREE.DataTexture(d, N, N); et.colorSpace = THREE.SRGBColorSpace; et.flipY = false; et.magFilter = et.minFilter = THREE.LinearFilter; et.needsUpdate = true;
    const em = new THREE.MeshPhysicalMaterial({ map: et, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5 }), eg = new THREE.SphereGeometry(0.0112, 28, 20); { const uv = eg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
    const lidM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.86, 0.44, 0.3), roughness: 0.55, normalMap: M.skin.normalMap, clearcoat: 0.2 }); this.lids = [];
    this.eyes = [1, -1].map((sd) => { const g = new THREE.Group(); g.position.set(sd * 0.0322, 0.017, 0.030); g.rotation.set(-0.12, sd * 1.18, 0); h.add(g); const e = mesh(eg.clone().rotateX(Math.PI / 2), em); g.add(e);
      g.add(mesh(new THREE.TorusGeometry(0.0106, 0.0032, 10, 30).scale(1.06, 0.94, 0.9).translate(0, 0, 0.0036), lidM), mesh(new THREE.TorusGeometry(0.0148, 0.0024, 8, 30).scale(1.12, 0.92, 0.8).translate(0, 0, 0.0002), lidM)); const lid = mesh(new THREE.SphereGeometry(0.01185, 20, 12, 0, TAU, 0, Math.PI * 0.5), lidM); lid.rotation.x = -0.5; g.add(lid); this.lids.push(lid); return { g, e, sd }; });
  }
  buildLegs() {
    const M = this.M; this.legs = [1, -1].map((sd) => {
      const f = footGeo(sd), foot = new THREE.Group(); foot.add(mesh(f.web, M.web), mesh(f.bone, M.leg)); this.body.add(foot);
      const lg = (l, a, b) => { const g = new THREE.CylinderGeometry(b, a, l, 14, 8).translate(0, l / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / l, w = 1 + 0.45 * Math.exp(-((k / 0.09) ** 2)) + 0.35 * Math.exp(-(((k - 1) / 0.08) ** 2)); p.setX(i, p.getX(i) * w * 0.82); p.setZ(i, p.getZ(i) * w * 1.1); } g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 1, u.getY(i) * 2.4); return g; };
      const shin = mesh(lg(0.29, 0.0135, 0.0105), M.leg), tars = mesh(lg(0.3, 0.0105, 0.0098), M.leg), knee = mesh(new THREE.SphereGeometry(0.0155, 14, 10), M.leg); this.body.add(shin, tars, knee);
      return { sd, foot, shin, tars, knee, hip: V(sd * 0.085, 0.085, 0.045), a: V(), k: V() };
    });
  }
  // S: { pedals: [{p,q} left, right], grips: [left, right], open: [l, r], flap, lean, steer, gape, lunge: V3|null, load, acc: V3, ruffle, still, fall }
  update(dt, S) {
    const s = this.s, B = this.bone; s.t += dt; const t = s.t;
    s.openL = damp(s.openL, S.open[0], 14, dt); s.openR = damp(s.openR, S.open[1], 14, dt); s.flap = S.flap || 0;
    // hips rock with the pedals; the head stays level the way a bird's does
    const ph = S.crank || 0, eff = S.effort ?? 0.6, sway = Math.sin(ph) * 0.055 * eff, bob = Math.cos(ph * 2) * 0.007 * eff; s.crouch = damp(s.crouch, S.crouch || 0, 16, dt);
    this.body.rotation.set((S.tuck || 0) * 0.14 - s.crouch * 0.1, Math.sin(ph) * 0.03 * eff + S.steer * 0.12, sway - S.lean * 0.35); this.body.position.set(Math.sin(ph) * 0.008 * eff, 0.012 + bob - s.crouch * 0.035 + (S.lift || 0), 0);
    const breathe = Math.sin(t * 2.1) * 0.004;
    // head target
    const L = S.lunge, want = L ? 1 : 0; s.lunge = damp(s.lunge, want, L ? 16 : 7, dt); if (L) this.lt.copy(L);
    const gx = -S.steer * -0.06 + S.lean * 0.05, reach = V(clamp(this.lt.x * 0.55, -0.24, 0.24), clamp(this.lt.y - 0.86, -0.17, 0.12), clamp(this.lt.z * 0.25, -0.05, 0.12)).multiplyScalar(s.lunge);
    s.hx = damp(s.hx, gx + reach.x, 14, dt); s.hy = damp(s.hy, -bob * 0.9 + breathe + reach.y + (S.tuck || 0) * -0.06 - s.crouch * 0.05, 14, dt); s.hz = damp(s.hz, reach.z + (S.tuck || 0) * 0.05 + Math.sin(ph * 2 + 0.6) * 0.008 * eff, 14, dt);
    const ly = clamp(Math.atan2(this.lt.x, Math.max(0.35, this.lt.z)), -0.7, 0.7) * s.lunge; s.yaw = damp(s.yaw, S.steer * 0.55 + ly + (S.look || 0), 9, dt); s.pitch = damp(s.pitch, 0.2 - s.lunge * 0.1 + clamp(-reach.y, 0, 0.3) * 1.1 + (S.nod || 0), 10, dt); s.roll = damp(s.roll, -this.body.rotation.z - (S.rootLean || 0) * 0.8, 12, dt);
    s.gulp = Math.max(0, s.gulp - dt * 1.6); const gp = Math.sin(clamp(1 - s.gulp) * Math.PI) * (s.gulp > 0 ? 1 : 0);
    const h = B.head; h.position.set(HP.x + s.hx, HP.y + s.hy + gp * 0.03, HP.z + s.hz - gp * 0.03); h.rotation.set(s.pitch - gp * 0.75, s.yaw, s.roll, 'YXZ');
    // neck: knots follow the head by weight, then turn to the new tangent
    const w = { n6: 0.05, n5: 0.24, n4: 0.55, n3: 0.84 }, dh = V(s.hx, h.position.y - HP.y, h.position.z - HP.z), P = [V(0, K[7][0], K[7][1])]; for (const n of ['n6', 'n5', 'n4', 'n3']) { const r = this.rest[n], k = w[n]; P.push(V(r.x + dh.x * k, r.y + dh.y * k, r.z + dh.z * k + Math.sin(k * Math.PI) * clamp(-dh.y, 0, 0.3) * 0.32)); }
    P.push(V(0, -0.02, -0.045).applyQuaternion(h.quaternion).add(h.position)); const qy = new THREE.Quaternion();
    ['n6', 'n5', 'n4', 'n3'].forEach((n, i) => { const b = B[n]; b.position.copy(P[i + 1]); const tg = V().subVectors(P[i + 2], P[i]).normalize(); b.quaternion.setFromUnitVectors(this.restT[n], tg); qy.setFromAxisAngle(tg, s.yaw * w[n] * 0.8); b.quaternion.premultiply(qy); });
    // bill, pouch, eyes
    const gape = Math.max(S.gape || 0, 0); s.jaw = damp(s.jaw, gape * 0.62, 18, dt); this.jaw.rotation.x = s.jaw; const a = S.acc || _zero; this.pouch.update(Math.min(dt, 1 / 30), t, s.jaw, S.load || 0, a.x, a.z, a.y);
    s.blink -= dt; if (s.blink < 0) s.blink = 1.6 + (Math.sin(t * 17) * 0.5 + 0.5) * 3.4; const bl = s.blink < 0.16 ? Math.sin(s.blink / 0.16 * Math.PI) : 0; for (const l of this.lids) l.rotation.x = -0.62 + Math.max(bl, S.squint || 0) * 1.5;
    // legs
    this.legs.forEach((g, i) => {
      const pd = S.pedals[i], foot = g.foot; foot.position.copy(pd.p).add(V(0, 0.009, -0.026).applyQuaternion(pd.q)); foot.quaternion.copy(pd.q); foot.rotateY(g.sd * 0.16); foot.rotateX(0.05 + 0.12 * Math.sin(ph + (g.sd > 0 ? 0 : Math.PI)));
      g.a.copy(foot.position).add(V(0, 0.018, 0).applyQuaternion(foot.quaternion)); ik2(g.hip, g.a, 0.29, 0.3, _pole.set(g.sd * 0.42, 0, -1), g.k);
      const put = (m, p, q) => { m.position.copy(p); m.quaternion.setFromUnitVectors(_Y, _d.subVectors(q, p).normalize()); }; put(g.shin, g.hip, g.k); put(g.tars, g.k, g.a); g.knee.position.copy(g.k); const b = i ? B.tR : B.tL; b.position.copy(g.hip); b.quaternion.setFromUnitVectors(_Yn, _d.subVectors(g.k, g.hip).normalize());
    });
    // arms: wrists on the grips when folded, along the wing when spread
    [1, -1].forEach((sd, i) => {
      const o0 = i ? s.openR : s.openL, o = clamp(o0 * 1.25), e = o * o * (3 - 2 * o), n = i ? 'R' : 'L', sh = V(sd * 0.115, 0.325, 0.075), ang = sd * s.flap, rot = (q) => { const p = wingPt(q, sd, V()), an = ang * (0.55 + 0.75 * q), dx = p.x - 0.12 * sd, dy = p.y - 0.345; p.x = 0.12 * sd + dx * Math.cos(an) - dy * Math.sin(an); p.y = 0.345 + dx * Math.sin(an) + dy * Math.cos(an); return p; };
      const gw = S.grips[i], wr = V().lerpVectors(gw, rot(2 / 3), e), el = V(); ik2(sh, wr, 0.2, 0.34, _pole.set(sd * 0.5, -0.25 + e * 0.3, -1), el); const tip = V().lerpVectors(V(wr.x + sd * 0.035, wr.y - 0.055, wr.z - 0.09), rot(1), e);
      const put = (b, p, q) => { b.position.copy(p); b.quaternion.setFromUnitVectors(_Y, _d.subVectors(q, p).normalize()); }; put(B['u' + n], sh, el); put(B['h' + n], wr, tip); const fb = B['f' + n]; fb.position.copy(el); _d.subVectors(wr, el).normalize(); basis(_d, _pole.set(sd * 0.25 * (1 - e), 1 - e, e * 1.2), fb.quaternion);
    });
    const key = [s.openL, s.openR, s.flap, S.ruffle > 0 ? t : 0].map((x) => x.toFixed(3)).join(); if (key !== this.wings.last) { this.wings.last = key; this.wings.update(s.openL, s.openR, s.flap, S.ruffle || 0, t); }
    this.body.updateMatrixWorld(true);
  }
  gulp() { this.s.gulp = 1; }
}
const _zero = V(), _pole = V(), _Y = V(0, 1, 0), _Yn = V(0, -1, 0), _d = V();
