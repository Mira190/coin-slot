// Masonry, roofs, houses, flags and planting: the vocabulary every stretch of the route is built from.
import { THREE, noise, fbm, cells, clamp, mix, smooth, blob, lerp3 } from '../../../arcade/gfx/kit.js';
import { V, mat4, solid, smin, cap, ell } from './util.js';

// a coursed wall in the current base frame: u along x from -w/2, v up, face toward +z
export function wall(b, m, w, h, t = 0.4, o = {}) {
  const r = b.r, ch = o.course || 0.46; let y = 0, row = 0;
  while (y < h - 0.05) { const H = Math.min(h - y, ch * (0.86 + r() * 0.28)); let x = -w / 2 - (row & 1 ? r() * 0.4 : 0); while (x < w / 2 - 0.03) { let W = ch * (1.3 + r() * 1.3); if (x + W > w / 2 - 0.25) W = w / 2 - x; const x0 = Math.max(x, -w / 2), W0 = x + W - x0, cx = x0 + W0 / 2, cy = y + H / 2; if (W0 > 0.06 && !(o.hole && o.hole(cx, cy, W0, H))) { const k = o.ruin ? o.ruin(cx, cy) : 0; if (r() >= k) b.block(m, W0 - 0.012, H - 0.012, t + r() * 0.05, cx, y, -t / 2 + r() * 0.025, { bv: 0.022, wear: 0.012, tint: 0.80 + r() * 0.3, rz: k * (r() - 0.5) * 0.2 }); } x += W; } y += H; row++; }
}
export const at = (b, m, f) => { const old = b.base; b.base = old ? old.clone().multiply(m) : m; f(); b.base = old; };
// ring of voussoirs in the xy plane
export function arch(b, m, cx, cy, z, ra, t, d, a0, a1, n, o = {}) { for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / n, w = Math.abs(a1 - a0) * (ra + t / 2) / n, R = ra + t / 2; b.block(m, w * 1.04, t * (0.96 + b.r() * 0.08), d + b.r() * 0.05, cx + Math.cos(a) * R, cy + Math.sin(a) * R - t / 2, z, { rz: a - Math.PI / 2, bv: 0.025, wear: 0.012, ...o }); } }

// hipped roof of round tiles with a hollow curve and lifted corners
export function roof(b, M, x, y, z, w, d, h, o = {}) {
  const ov = o.over ?? 0.7, W = w / 2 + ov, D = d / 2 + ov, top = o.top ?? 0.06, rows = o.rows || 9, step = o.step || 0.3, lift = o.lift ?? 0.45;
  for (let s = 0; s < 4; s++) {
    const L = s & 1 ? D : W, Dp = s & 1 ? W : D, ridge = s & 1 ? D * top : Math.max(W - D, W * top), rd = s & 1 ? Math.max(W - D, W * top) : D * top, n = Math.round(L * 2 / step) * 4, P = [], U = [], C = [], ix = [];
    for (let j = 0; j <= rows * 2; j++) { const row = Math.floor(j / 2), t = Math.min(1, (row + (j & 1 ? 1 : 0)) / rows), hw = mix(L, ridge, t); for (let i = 0; i <= n; i++) { let q = -L + i / n * 2 * L; const ph = Math.abs(Math.sin((q / step) * Math.PI)); q = clamp(q, -hw, hw); const e = Math.pow(Math.abs(q) / hw, 5) * Math.pow(1 - t, 2) * lift, yy = h * (0.62 * t + 0.38 * t * t) + ph * 0.075 + (j & 1 ? 0 : 0.035) + e, k = mix(Dp, rd, t); P.push(q, yy, k); U.push(q * 0.4, t * 2); const c = 0.72 + 0.42 * noise(((q + 90) / 7.3) % 1, (t * 0.7 + s * 0.13) % 1, 32, 5) + ph * 0.08; C.push(c, c, c); } }
    for (let j = 0; j < rows * 2; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, q = a + n + 1; ix.push(a, a + 1, q, a + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals();
    b.geo(g, M.clay, mat4(x, y, z, 0, s * Math.PI / 2), { uv: null });
    const sx = [1, 1, -1, -1][s], sz = [1, -1, -1, 1][s], pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([x + sx * mix(W, s & 1 || true ? Math.max(W - D, W * top) : 0, t), y + h * (0.62 * t + 0.38 * t * t) + 0.09 + lift * Math.pow(1 - t, 2), z + sz * mix(D, D * top, t)]); } b.tube(pts, 0.085, M.clay, { n: 10, seg: 6, tint: 0.75 });
    b.lathe([[0.001, 0.3], [0.03, 0.2], [0.075, 0.1], [0.05, 0], [0.09, -0.05]], M.bronze, pts[0][0], pts[0][1] + 0.05, pts[0][2], { seg: 10 });
  }
  b.block(M.wood, W * 1.9, 0.14, D * 1.9, x, y - 0.10, z, { tint: 0.7 }); const nR = Math.floor(W * 2 / 0.42); for (let i = 0; i <= nR; i++) for (const e of [-1, 1]) b.block(M.wood, 0.09, 0.12, ov + 0.1, x - W * 0.94 + i / nR * W * 1.88, y - 0.22, z + e * (D - ov / 2 - 0.05), { tint: 0.8, lo: 1 }); const nD = Math.floor(D * 2 / 0.42); for (let i = 0; i <= nD; i++) for (const e of [-1, 1]) b.block(M.wood, ov + 0.1, 0.12, 0.09, x + e * (W - ov / 2 - 0.05), y - 0.22, z - D * 0.94 + i / nD * D * 1.88, { tint: 0.8, lo: 1 });
  if (o.finial !== false) b.lathe([[0.001, 1.5], [0.03, 1.1], [0.10, 0.95], [0.05, 0.8], [0.20, 0.6], [0.23, 0.45], [0.10, 0.3], [0.16, 0.15], [0.26, 0]], M.bronze, x, y + h + 0.02, z, { seg: 18, s: o.fin || 0.8 });
}

// lime-washed house on a ledge; +z of the base frame is its front
export function house(b, M, w, h, d, o = {}) {
  const m = o.m || M.white; b.block(m, w, h, d, 0, -0.6, 0, { bv: 0.05, uv: 0.25, tint: 0.95, wear: 0.05 }); b.block(M.ochre, w + 0.14, 0.62, d + 0.14, 0, h - 1.15, 0, { bv: 0.03, uv: 0.4, tint: 0.62 }); b.block(M.wood, w + 0.3, 0.1, d + 0.3, 0, h - 0.55, 0); b.block(M.stone, w + 0.36, 0.16, d + 0.36, 0, h - 0.45, 0, { tint: 0.9 });
  const nx = Math.max(1, Math.round(w / 1.55)), ny = Math.max(1, Math.floor((h - 1.4) / 1.9));
  const win = (x, y, z, ry) => at(b, mat4(x, y, z, 0, ry), () => { b.block(M.void, 0.78, 1.08, 0.1, 0, 0, 0.0, { bv: 0.01 }); b.block(M.wood, 0.62, 0.92, 0.05, 0, 0.07, 0.04, { tint: 0.55, bv: 0.01 }); for (const e of [-0.17, 0.17]) for (const q of [0.12, 0.42, 0.72]) b.block(b.r() < (o.lit ?? 0.10) ? M.ember : M.void, 0.23, 0.22, 0.02, e, q, 0.065, { bv: 0.004, tint: 1 }); b.block(M.wood, 1.05, 0.10, 0.34, 0, 1.12, 0.12, { tint: 1.1 }); b.block(M.ochre, 1.12, 0.08, 0.4, 0, 1.22, 0.14, { tint: 0.8 }); b.block(M.stone, 0.98, 0.09, 0.22, 0, -0.1, 0.08); });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) win(-w / 2 + (i + 0.5) * w / nx, 0.55 + j * 1.9, d / 2 + 0.02, 0); const nz = Math.max(1, Math.round(d / 1.7)); for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) win(-w / 2 - 0.02, 0.55 + j * 1.9, -d / 2 + (i + 0.5) * d / nz, -Math.PI / 2), win(w / 2 + 0.02, 0.55 + j * 1.9, -d / 2 + (i + 0.5) * d / nz, Math.PI / 2);
  if (o.balcony) { b.block(M.wood, w * 0.7, 0.12, 1.1, 0, 2.2, d / 2 + 0.55); for (let i = 0; i <= 8; i++) b.block(M.wood, 0.06, 0.8, 0.06, -w * 0.34 + i / 8 * w * 0.68, 2.3, d / 2 + 1.03); b.block(M.wood, w * 0.7, 0.08, 0.1, 0, 3.08, d / 2 + 1.03); for (const e of [-1, 1]) b.block(M.wood, 0.12, 1.5, 0.12, e * w * 0.3, 0.9, d / 2 + 0.5, { rx: -0.65 }); }
  if (o.roof) roof(b, M, 0, h - 0.25, 0, w, d, o.roof, { rows: 7, fin: 0.6 }); else for (const [x, z] of [[-1, 1], [1, 1]]) b.lathe([[0.001, 1.1], [0.05, 0.9], [0.16, 0.8], [0.18, 0.3], [0.2, 0]], M.bronze, x * (w / 2 - 0.3), h - 0.3, z * (d / 2 - 0.3), { seg: 14, s: 0.8 });
}

// ---- cloth and plants (carry a sway weight) ----
function strip(P, N, U, C, S, ix) { const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['sway', S, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); if (ix) g.setIndex(ix); if (!N.length) g.computeVertexNormals(); return g; }
export function flag(b, M, p, dir, w, h, k, o = {}) {              // hangs from p, spans w along dir, dye k
  const nx = 3, ny = o.ny || 4, P = [], U = [], C = [], S = [], ix = [], t = 0.8 + b.r() * 0.25; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny; P.push(p[0] + dir[0] * w * u, p[1] + (dir[1] || 0) * w * u - h * v, p[2] + dir[2] * w * u); U.push((k % 8 + 0.02 + u * 0.96) / 8, 1 - v); C.push(t, t, t); S.push((o.pole ? u : Math.pow(v, 1.3)) * (o.amp ?? h * 0.95)); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; ix.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
  const g = strip(P, [], U, C, S, ix); g.computeVertexNormals(); b.geo(g, M.flag, null, { uv: null });
}
export function flags(b, M, a, c, sag, n, o = {}) {                 // a string of prayer cloths
  const pt = (t) => [mix(a[0], c[0], t), mix(a[1], c[1], t) - sag * 4 * t * (1 - t), mix(a[2], c[2], t)], pts = []; for (let i = 0; i <= 14; i++) pts.push(pt(i / 14)); b.tube(pts, 0.012, M.rope, { n: 18, seg: 4 }); let k = Math.floor(b.r() * 8);
  for (let i = 0; i < n; i++) { const p = pt((i + 0.12) / n), q = pt((i + 0.88) / n), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d); if (b.r() < 0.06) { k++; continue; } flag(b, M, p, d.map((x) => x / L), L, (o.h || 0.5) * (0.85 + b.r() * 0.25), k++, { ny: 3 }); }
}
export function grass(b, M, x, y, z, s = 1, n = 9, hang = 0, dry = 0.4) {
  const P = [], N = [], U = [], C = [], S = [], r = b.r; for (let i = 0; i < n; i++) { const a = r() * 6.28, rr = r() * 0.13 * s, h = (0.12 + r() * 0.24) * s, l = (0.25 + r() * 0.5) * h, cx = Math.cos(a), cz = Math.sin(a), w = (0.006 + r() * 0.008) * Math.sqrt(s), px = -cz * w, pz = cx * w, bx = x + cx * rr, bz = z + cz * rr, up = hang ? -1 : 1, my = y + h * 0.55 * up, mx = bx + cx * l * 0.35, mz = bz + cz * l * 0.35, ty = y + h * up * (0.9 + r() * 0.1), tx = bx + cx * l, tz = bz + cz * l, k = r() * (0.5 + dry), base = [0.028, 0.034, 0.012], tip = lerp3([0.13, 0.17, 0.045], [0.42, 0.34, 0.15], clamp(k));
    const v = [[bx - px, y, bz - pz, 0], [bx + px, y, bz + pz, 0], [mx - px * 0.8, my, mz - pz * 0.8, 0.5], [mx + px * 0.8, my, mz + pz * 0.8, 0.5], [tx, ty, tz, 1]]; for (const q of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) for (const j of q) { const e = v[j]; P.push(e[0], e[1], e[2]); N.push(cx * 0.4, 0.86, cz * 0.4); U.push(0, 0); const c = lerp3(base, tip, e[3]); C.push(...c); S.push(e[3] * h * (hang ? 0.4 : 1)); } }
  b.geo(strip(P, N, U, C, S), M.grass, null, { uv: null });
}

// ---- rock ----
// f(u, y) -> outward x (toward the path); grid runs along z over len metres, periodic noise keeps ends matched
export function cliff(b, m, fx, y0, y1, len, nz, ny, o = {}) {
  const P = [], U = [], C = [], ix = [], side = o.side || 1; for (let j = 0; j <= ny; j++) { const y = mix(y0, y1, Math.pow(j / ny, o.pow || 1)); let run = 0, lx = fx(0, y); for (let i = 0; i <= nz; i++) { const u = i / nz, x = fx(u, y); P.push(x, y + (fbm(u, (y + 64) / 128, 9, 3, 77) - 0.5) * 0.9 * (o.jy ?? 1), -u * len); if (i) run += Math.hypot(len / nz, (x - lx) * 0.9); lx = x; U.push(run / 3, (y + Math.abs(x) * 0.5) / 3); const c = 0.78 + 0.4 * fbm(u, ((y + 64) / 128) % 1, 5, 3, 78); C.push(c, c, c * 0.99); } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nz; i++) { const a = j * (nz + 1) + i, q = a + nz + 1; side > 0 ? ix.push(a, a + 1, q, a + 1, q + 1, q) : ix.push(a, q, a + 1, a + 1, q, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, w = nz + 1; for (let j = 0; j <= ny; j++) { const a = j * w, e = a + nz; for (let k = 0; k < 3; k++) { const v = (n.array[a * 3 + k] + n.array[e * 3 + k]) / 2; n.array[a * 3 + k] = n.array[e * 3 + k] = v; } }
  b.geo(g, m, null, { uv: null }); return g;
}
export const crag = (u, y, s) => { const v = ((y + 64) / 128) % 1, w = (fbm(u, v, 4, 3, s) - 0.5) * 0.25, a = fbm((u + w + 1) % 1, v, 5, 4, s + 3), c = cells((u + w + 1) % 1, (v * 2 + 1) % 1, 12, s + 9), st = (y * 0.42 + a * 2.6) % 1, led = smooth(0, 0.8, st) - smooth(0.86, 1, st); return (a - 0.5) * 4.2 + (c.id - 0.5) * 1.1 + c.d1 * (c.id - 0.5) * 1.6 - (1 - smooth(0, 0.12, c.edge)) * 0.35 + led * 0.8; };
let rocks = null;
export function boulder(b, m, x, y, z, s, o = {}) {
  rocks ||= [1, 2, 3, 4].map((k) => { const g = blob(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), c = p.getY(i), d = p.getZ(i); let q = 1; for (let j = 0; j < 9; j++) { const t = j * 2.4 + k * 1.7, yy = Math.sin(j * 1.9 + k), l = Math.sqrt(1 - yy * yy), dd = a * Math.cos(t) * l + c * yy + d * Math.sin(t) * l; if (dd > 0.72) q = Math.min(q, 0.72 / dd + 0.02); } q *= 0.96 + 0.1 * noise((a + 2) / 4, (c + d + 4) / 8, 24, k); p.setXYZ(i, a * q, c * q * 0.8, d * q); } g.computeVertexNormals(); return g; });
  const r = b.r; b.geo(rocks[(r() * 4) | 0], m, mat4(x, y, z, r() * 3, r() * 6, r() * 3, [s, s * (0.7 + r() * 0.4), s * (0.8 + r() * 0.4)]), { uv: 0.5, tint: 0.8 + r() * 0.3, ...o });
}
export function rubble(b, M, x, z, rx, rz, n, big = 0.3) { for (let i = 0; i < n; i++) { const r = b.r, a = r() * 6.28, k = Math.sqrt(r()), s = big * (0.25 + r() * r() * 0.9), px = x + Math.cos(a) * k * rx, pz = z + Math.sin(a) * k * rz; if (r() < 0.55) b.block(M.stone, s * 2, s * (0.9 + r() * 0.5), s * (1.1 + r()), px, -0.05 + (1 - k) * big * 0.7 * r(), pz, { ry: r() * 6, rx: (r() - 0.5) * 0.7, rz: (r() - 0.5) * 0.7, wear: s * 0.12, bv: 0.03 }); else boulder(b, M.stone, px, s * 0.3, pz, s * 0.8); } }

// ---- carved work ----
export function column(b, m, x, y, z, h, ra, o = {}) {
  const n = 18, seg = 54, P = [], ys = o.ys || 10; const g = new THREE.CylinderGeometry(1, 1, h, seg, ys, !o.caps), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), t = p.getY(i) / h + 0.5, l = Math.hypot(p.getX(i), p.getZ(i)); if (l < 0.5) continue; const R = ra * (1 - 0.13 * t) * (1 - 0.055 * Math.pow(Math.abs(Math.cos(a * n / 2)), 0.6)) * (0.985 + 0.05 * noise((a / 6.29 + 0.5) % 1, t, 12, 9)); p.setX(i, Math.sin(a) * R); p.setZ(i, Math.cos(a) * R); } g.computeVertexNormals();
  b.geo(g, m, o.m || mat4(x, y + h / 2, z, o.rx, o.ry, o.rz), { uv: 0.5, tint: o.tint || 1 }); void P;
}
export function pillar(b, M, x, y, z, h, ra) { b.block(M.stone, ra * 3, 0.22, ra * 3, x, y, z); b.lathe([[0.001, 0.2], [ra * 1.12, 0.2], [ra * 1.38, 0.14], [ra * 1.42, 0.06], [ra * 1.3, 0]], M.stone, x, y + 0.22, z, { seg: 28 }); column(b, M.stone, x, y + 0.4, z, h - 1.0, ra); b.lathe([[ra * 1.35, 0.26], [ra * 1.3, 0.2], [ra * 0.98, 0.10], [ra * 1.06, 0.05], [ra * 0.9, 0]], M.stone, x, y + h - 0.62, z, { seg: 28 }); b.block(M.carved, ra * 3.4, 0.36, ra * 3, x, y + h - 0.36, z, { uv: 2.6 }); }
let beastG = null;
export function beast(b, m, x, y, z, ry, s = 1) {                   // seated guardian: mane of curls, barrel chest, bared teeth
  beastG ||= solid((X, Y, Z) => { const ax = Math.abs(X); let d = ell(X, Y, Z, 0, 0.62, 0.02, 0.27, 0.36, 0.27); d = smin(d, ell(X, Y, Z, 0, 0.36, 0.26, 0.29, 0.30, 0.30), 0.12); d = smin(d, cap(ax, Y, Z, [0.17, 0.72, -0.12], [0.18, 0.12, -0.27], 0.105, 0.078), 0.06); d = smin(d, ell(ax, Y, Z, 0.19, 0.07, -0.34, 0.095, 0.075, 0.13), 0.03); d = smin(d, ell(ax, Y, Z, 0.27, 0.23, 0.18, 0.13, 0.22, 0.24), 0.06); d = smin(d, ell(ax, Y, Z, 0.28, 0.06, -0.02, 0.09, 0.07, 0.17), 0.04);
    let mane = ell(X, Y, Z, 0, 1.05, 0.01, 0.33, 0.34, 0.27); const c = cells(((Math.atan2(X, Z) / 6.283) + 1.5) % 1, ((Y * 0.7) + 1) % 1, 8, 5); mane += c.d1 * 0.075 - 0.035; d = smin(d, mane, 0.03); d = smin(d, ell(X, Y, Z, 0, 1.08, -0.16, 0.22, 0.21, 0.20), 0.04); d = smin(d, ell(X, Y, Z, 0, 1.03, -0.33, 0.145, 0.075, 0.13), 0.04); d = smin(d, ell(X, Y, Z, 0, 0.885, -0.29, 0.125, 0.045, 0.12), 0.03); d = Math.max(d, -ell(X, Y, Z, 0, 0.95, -0.36, 0.115, 0.036, 0.16)); d = smin(d, ell(ax, Y, Z, 0.055, 1.075, -0.44, 0.04, 0.034, 0.04), 0.02); d = smin(d, cap(ax, Y, Z, [0.03, 1.17, -0.33], [0.15, 1.21, -0.26], 0.03, 0.04), 0.025); d = Math.max(d, -ell(ax, Y, Z, 0.085, 1.125, -0.35, 0.034, 0.026, 0.03)); d = Math.min(d, ell(ax, Y, Z, 0.085, 1.125, -0.325, 0.03, 0.03, 0.03)); d = smin(d, ell(ax, Y, Z, 0.22, 1.27, -0.06, 0.06, 0.10, 0.05), 0.03); d = Math.min(d, cap(ax, Y, Z, [0.075, 1.0, -0.42], [0.075, 0.93, -0.425], 0.018, 0.004)); d = smin(d, cap(X, Y, Z, [0, 0.35, 0.5], [0, 0.85, 0.42], 0.10, 0.05), 0.08); return d + (noise((X + 1) / 2 % 1, (Y + Z + 2) / 4 % 1, 40, 3) - 0.5) * 0.012; }, [-0.46, -0.02, -0.52], [0.46, 1.46, 0.66], 0.036, 1);
  b.geo(beastG, m, mat4(x, y, z, 0, ry, 0, s), { uv: 0.7 });
}
export function bell(b, m, x, y, z, s, o = {}) { b.lathe([[0.001, 0], [0.18, 0], [0.32, -0.05], [0.40, -0.16], [0.43, -0.34], [0.44, -0.36], [0.44, -0.40], [0.43, -0.42], [0.45, -0.72], [0.50, -0.98], [0.60, -1.16], [0.66, -1.22], [0.66, -1.28], [0.58, -1.28], [0.46, -1.0], [0.38, -0.4], [0.001, -0.2]], m, x, y, z, { seg: 40, s, uv: 0.8, ...o }); if (!o.plain) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.geo(new THREE.SphereGeometry(0.045, 10, 8), m, mat4(x + Math.cos(a) * 0.45 * s, y - 0.56 * s, z + Math.sin(a) * 0.45 * s, 0, 0, 0, s)); } }
export function stupa(b, M, x, y, z, s) { for (const [w, h, q] of [[1.5, 0.22, 0], [1.3, 0.2, 0.22], [1.1, 0.34, 0.42], [1.24, 0.1, 0.76]]) b.block(q === 0.42 ? M.carved : M.stone, w * s, h * s, w * s, x, y + q * s, z, { bv: 0.03, uv: q === 0.42 ? 2.9 / s : 0.5 }); b.lathe([[0.001, 0.72], [0.2, 0.70], [0.42, 0.56], [0.5, 0.34], [0.48, 0.1], [0.42, 0]], M.white, x, y + 0.86 * s, z, { seg: 28, s }); b.block(M.carved, 0.34 * s, 0.22 * s, 0.34 * s, x, y + 1.56 * s, z, { uv: 4 }); b.lathe([[0.001, 0.95], [0.02, 0.8], [0.09, 0.72], [0.04, 0.64], ...Array.from({ length: 14 }, (_, i) => [0.05 + i * 0.007 + (i & 1 ? 0.025 : 0), 0.6 - i * 0.045])], M.bronze, x, y + 1.78 * s, z, { seg: 18, s }); }
