// Cars, modelled in metres: x right, y up, forward is -z. Each body is a loft: smooth rows of keys give
// width, sill, shoulder and deck along the length; a second loft makes the cabin. Glass and black trim
// are signed distances stored per vertex, so their edges stay sharp in the shader at any distance.
import { THREE, RoundedBoxGeometry, pbr, cells, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// smooth interpolation through keys [[z, ...values]] sorted by z
function track(keys) {
  return (z) => {
    let i = 0; while (i < keys.length - 2 && z > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], p = keys[i - 1] || a, n = keys[i + 2] || b, h = b[0] - a[0], t = clamp((z - a[0]) / h), t2 = t * t, t3 = t2 * t;
    return a.slice(1).map((v, k) => { k++; const sl = (q, r) => (r[0] === q[0] ? 0 : (r[k] - q[k]) / (r[0] - q[0])); let m0 = sl(p, b), m1 = sl(a, n); const s = sl(a, b); if (s === 0) m0 = m1 = 0; else { m0 = clamp(m0 / s, 0, 3) * s; m1 = clamp(m1 / s, 0, 3) * s; }
      return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m1; });
  };
}
// open curve through points, n samples
function curve(pts, n) {
  const out = []; const L = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1) * L, k = Math.min(L - 1, Math.floor(f)), t = f - k, t2 = t * t, t3 = t2 * t, p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(L, k + 2)];
    const c = (a) => (2 * t3 - 3 * t2 + 1) * p1[a] + (t3 - 2 * t2 + t) * 0.35 * (p2[a] - p0[a]) + (3 * t2 - 2 * t3) * p2[a] + (t3 - t2) * 0.35 * (p3[a] - p1[a]);
    out.push([c(0), c(1)]);
  }
  return out;
}
function grid(rows, close) {   // rows of [x, y, z, sdGlass, sdTrim, u, v]
  const R = rows.length, C = rows[0].length, pos = [], uv = [], mk = [], idx = [];
  for (const r of rows) for (const p of r) { pos.push(p[0], p[1], p[2]); mk.push(p[3], p[4]); uv.push(p[5], p[6]); }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('mk', new THREE.Float32BufferAttribute(mk, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (close) { const n = g.attributes.normal; for (let i = 0; i < R; i++) { const j = i * C + C - 1; const l = Math.hypot(n.getY(j), n.getZ(j)) || 1; n.setXYZ(j, 0, n.getY(j) / l, n.getZ(j) / l); } }   // centre line stays smooth across the mirror
  return g;
}
function mirrored(g) {
  const m = g.clone(); m.scale(-1, 1, 1); const ix = m.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } m.attributes.normal.needsUpdate = true;
  return mergeGeometries([g, m]);
}
const box = (w, h, d, x, y, z, r = 0.02, rot) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)); if (rot) { if (rot[0]) g.rotateX(rot[0]); if (rot[1]) g.rotateY(rot[1]); if (rot[2]) g.rotateZ(rot[2]); } g.translate(x, y, z); return g; };
const cyl = (r0, r1, h, x, y, z, ax = 'y', n = 24, open = false) => { const g = new THREE.CylinderGeometry(r0, r1, h, n, 1, open); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
const both = (f) => [f(1), f(-1)];
const merge = (list) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }));

const SPEC = {
  hero: { L: 4.42, wheelR: 0.35, ax: [-1.36, 1.3], arch: 0.4, track: 0.815, tyreW: 0.28, plan: 0.2, tuck: 0.16, lip: 0.075,
    // z: half width, sill, shoulder, deck
    low: [[-2.21, 0.8, 0.24, 0.52, 0.58], [-2.0, 0.89, 0.17, 0.655, 0.73], [-1.36, 0.975, 0.16, 0.84, 0.885], [-0.6, 0.925, 0.17, 0.84, 0.925], [0.2, 0.905, 0.17, 0.84, 0.93], [0.9, 0.945, 0.17, 0.87, 0.95], [1.35, 0.985, 0.18, 0.89, 0.98], [1.85, 0.965, 0.22, 0.88, 1.0], [2.21, 0.92, 0.27, 0.87, 1.035]],
    belt: 0.86, top: [[-1.12, 0.84], [-0.98, 0.93], [-0.32, 1.225], [0.12, 1.275], [0.5, 1.255], [1.1, 1.115], [1.62, 0.985], [1.8, 0.94]], wb: 0.86, wr: 0.56, roof: [-0.34, 0.52], bp: 0.42, door: [-0.62, 0.62], trunk: [0.72, 0.62, 0.1] },
  coupe: { L: 4.25, wheelR: 0.33, ax: [-1.3, 1.26], arch: 0.4, track: 0.78, tyreW: 0.25, plan: 0.17, tuck: 0.1, lip: 0.03,
    low: [[-2.12, 0.78, 0.25, 0.56, 0.62], [-1.9, 0.86, 0.19, 0.68, 0.76], [-1.3, 0.92, 0.18, 0.84, 0.9], [-0.6, 0.9, 0.19, 0.86, 0.95], [0.5, 0.89, 0.19, 0.87, 0.97], [1.26, 0.92, 0.2, 0.9, 1.0], [1.8, 0.9, 0.24, 0.89, 1.0], [2.12, 0.86, 0.3, 0.87, 1.0]],
    belt: 0.88, top: [[-1.05, 0.86], [-0.9, 0.97], [-0.25, 1.29], [0.2, 1.345], [0.65, 1.32], [1.25, 1.12], [1.52, 0.99], [1.65, 0.93]], wb: 0.83, wr: 0.58, roof: [-0.26, 0.66], bp: 0.45, door: [-0.6, 0.65], trunk: [0.68, 0.7, 0.13] },
  sedan: { L: 4.5, wheelR: 0.33, ax: [-1.4, 1.36], arch: 0.395, track: 0.785, tyreW: 0.23, plan: 0.15, tuck: 0.07, lip: 0.02,
    low: [[-2.25, 0.8, 0.26, 0.6, 0.68], [-2.0, 0.87, 0.2, 0.7, 0.8], [-1.4, 0.92, 0.19, 0.86, 0.95], [-0.7, 0.905, 0.2, 0.88, 1.0], [0.6, 0.905, 0.2, 0.92, 1.02], [1.36, 0.915, 0.21, 0.94, 1.05], [1.9, 0.9, 0.25, 0.94, 1.06], [2.25, 0.865, 0.31, 0.92, 1.05]],
    belt: 0.92, top: [[-1.15, 0.9], [-1.0, 1.02], [-0.35, 1.38], [0.1, 1.45], [0.8, 1.435], [1.3, 1.24], [1.6, 1.08], [1.72, 1.0]], wb: 0.85, wr: 0.6, roof: [-0.36, 0.84], bp: 0.12, door: [-0.85, 0.12, 0.95], trunk: [0.7, 0.72, 0.16] },
  van: { L: 4.7, wheelR: 0.34, ax: [-1.5, 1.35], arch: 0.4, track: 0.86, tyreW: 0.23, plan: 0.06, tuck: 0.03, lip: 0,
    low: [[-2.35, 0.84, 0.28, 0.7, 0.8], [-2.1, 0.93, 0.22, 0.85, 0.96], [-1.5, 0.97, 0.21, 1.0, 1.1], [-0.8, 0.98, 0.21, 1.05, 1.14], [1.4, 0.98, 0.22, 1.05, 1.14], [2.35, 0.955, 0.3, 1.05, 1.13]],
    belt: 1.04, top: [[-1.85, 1.02], [-1.7, 1.15], [-0.95, 1.86], [-0.5, 1.99], [0.6, 2.05], [2.02, 2.03], [2.2, 1.93], [2.29, 1.4], [2.335, 1.05]], wb: 0.945, wr: 0.84, roof: [-0.95, 2.1], bp: -0.35, door: [-1.15, -0.35, 0.95], trunk: null }
};

function shell(s) {
  const H = s.L / 2, low = track(s.low), top = track(s.top);
  // rear and front faces are bowed in plan and tucked in below; every rear part uses the same bend
  const bend = (x, y, z) => { const kr = smooth(0.62 * H, H, z), kf = smooth(0.55 * H, H, -z), q = Math.abs(x) ** 2.2; return z - kr * (s.plan * q + s.tuck * smooth(0.62, 0.26, y) - s.lip * smooth(0.84, 1.02, y)) + kf * (0.3 * q + 0.12 * smooth(0.55, 0.2, y) + 0.1 * smooth(0.4, 0.75, y)); };
  const zs = []; const n = 120; for (let i = 0; i <= n; i++) zs.push(-H + s.L * i / n); zs.splice(1, 0, -H + 0.012); zs.splice(zs.length - 1, 0, H - 0.05, H - 0.022, H - 0.007); zs.sort((a, b) => a - b);
  const ring = (z) => {
    let [w, yb, ys, yt] = low(z); const e = Math.max(0, 1 - (H - Math.abs(z)) / 0.05), ins = 0.035 * (1 - Math.sqrt(Math.max(0, 1 - e * e)));
    let arch = 0; for (const a of s.ax) { const d = Math.abs(z - a); if (d < s.arch) arch = Math.max(arch, s.wheelR + Math.sqrt(s.arch * s.arch - d * d)); w += 0.018 * smooth(s.arch + 0.16, s.arch - 0.06, d); }
    const y0 = Math.max(yb, arch); w -= ins; const yy = (k) => mix(y0, ys, k);
    const pts = [[w - 0.16, y0 + 0.015], [w - 0.02, y0], [w - 0.004, y0 + 0.03], [w - 0.012, yy(0.45)], [w - 0.03, yy(0.6)], [w, yy(0.86)], [w - 0.02, ys - ins * 0.3], [w - 0.13, mix(ys, yt, 0.55) - ins], [w * 0.55, mix(ys, yt, 0.92) - ins], [0, yt - ins]];
    return { pts: curve(pts, 46), y0, yb, ys };
  };
  const rows = zs.map((z) => { const r = ring(z); let v = 0; return r.pts.map((p, j) => { if (j) v += Math.hypot(p[0] - r.pts[j - 1][0], p[1] - r.pts[j - 1][1]); const trim = Math.max(0.3 - p[1], Math.min(0.045 - (p[1] - r.y0), r.y0 - r.yb - 0.03)); return [p[0], p[1], bend(p[0], p[1], z), -1, trim, z, v]; }); });
  const parts = [grid(rows, true)];
  for (const e of [1, -1]) {   // end faces
    const r = ring(e * H).pts.filter((p, j) => j > 0), cap = r.map((p) => { const row = []; for (let k = 0; k <= 14; k++) { const x = p[0] * (e > 0 ? k / 14 : 1 - k / 14); row.push([x, p[1], bend(x, p[1], e * H), -1, 0.4 - p[1] + (e > 0 ? 0 : 0.05), x, p[1]]); } return row; });
    const g = grid(cap); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (g.attributes.position.getX(i) < 1e-4) { const l = Math.hypot(nn.getY(i), nn.getZ(i)); nn.setXYZ(i, 0, nn.getY(i) / l, nn.getZ(i) / l); }
    parts.push(g);
  }
  // cabin
  const z0 = s.top[0][0], z1 = s.top[s.top.length - 1][0], st = []; { let z = z0, py = top(z0)[0]; st.push(z); while (z < z1 - 0.004) { let d = 0.05; while (d > 0.004 && Math.abs(top(Math.min(z1, z + d))[0] - py) > 0.045) d *= 0.7; z = Math.min(z1, z + d); py = top(z)[0]; st.push(z); } }
  const hMax = Math.max(...s.top.map((k) => k[1])), Q = 46, qs = 0.5;
  const cab = st.map((z) => {
    const y1 = top(z)[0], k = clamp((y1 - s.belt) / (hMax - s.belt)), end = Math.min(smooth(0, 0.5, z - z0 + 0.12), smooth(0, 0.4, z1 - z + (s.trunk ? 0.05 : 0.38))), wb = s.wb * (0.9 + 0.1 * end), wt = mix(wb, s.wr, k), pts = [[wb, s.belt - 0.06], [mix(wb, wt, 0.35) + 0.012, mix(s.belt, y1, 0.3)], [mix(wb, wt, 0.75) + 0.018, mix(s.belt, y1, 0.68)], [wt, mix(s.belt, y1, 0.93)], [wt * 0.86, y1 - 0.006], [wt * 0.5, y1 + 0.012 * k], [0, y1 + 0.02 * k]], c = curve(pts, Q);
    let v = 0; const rowY = (y1 - s.belt);
    return c.map((p, j) => { if (j) v += Math.hypot(p[0] - c[j - 1][0], p[1] - c[j - 1][1]); const q = j / (Q - 1), side = q < qs + 0.02;
      let g = -1;
      const sideG = Math.min(p[1] - s.belt - 0.035, y1 - 0.075 - p[1], rowY - 0.12, Math.abs(z - s.bp) - 0.035, z - s.roof[0] + 0.62, s.roof[1] + (s.trunk ? 0.5 : -0.05) - z);
      const pil = wt - 0.075 - Math.abs(p[0]);
      const rearG = Math.min(z - s.roof[1] - 0.03, (s.trunk ? z1 - 0.1 - z : 1), p[1] - s.belt - (s.trunk ? 0.03 : 0.2), pil, s.trunk ? 1 : Math.abs(p[0]) - 0.03);
      const frontG = Math.min(s.roof[0] - 0.04 - z, z - z0 - 0.06, pil);
      g = side && j < Q * 0.62 ? Math.max(sideG, -0.5) : -0.5; g = Math.max(g, q > 0.42 ? Math.max(rearG, frontG) : -0.5);
      return [p[0], p[1], z, g, -1, z, v + 2]; });
  });
  parts.push(grid(cab, true));
  const bodyG = mergeGeometries(parts.map((g) => mirrored(g)));
  return { body: bodyG, bend: (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, bend(p.getX(i), p.getY(i), H) + (p.getZ(i) - H)); g.computeVertexNormals(); return g; }, H };
}

const tyre = (r, w) => { const p = [[r * 0.64, -w * 0.42], [r * 0.7, -w * 0.5], [r * 0.9, -w * 0.52], [r * 0.975, -w * 0.45], [r, -w * 0.36]]; for (const g of [-0.2, 0, 0.2]) p.push([r, w * (g - 0.035)], [r - 0.014, w * (g - 0.03)], [r - 0.014, w * (g + 0.03)], [r, w * (g + 0.035)]); p.push([r, w * 0.36], [r * 0.975, w * 0.45], [r * 0.9, w * 0.52], [r * 0.7, w * 0.5], [r * 0.64, w * 0.42]); return new THREE.LatheGeometry(p.map((a) => new THREE.Vector2(...a)), 48).rotateZ(-Math.PI / 2); };
function wheel(r, w, spokes, side) {   // axis along x, outside toward side
  const rim = [], R = r * 0.68, out = side * w * 0.36;
  rim.push(new THREE.LatheGeometry([[R, -w * 0.45], [R * 0.95, -w * 0.4], [R * 0.9, -w * 0.1], [R * 0.93, w * 0.36], [R, w * 0.44], [R * 1.02, w * 0.47]].map((a) => new THREE.Vector2(...a)), 40).rotateZ(-Math.PI / 2 * side));
  for (let i = 0; i < spokes; i++) for (const o of [-0.1, 0.1]) { const g = new RoundedBoxGeometry(0.034, R * 0.98, 0.05, 2, 0.01); g.translate(0, R * 0.5, 0); g.rotateZ(side * 0.09); g.rotateX(i / spokes * Math.PI * 2 + o); g.translate(out - side * 0.004, 0, 0); rim.push(g); }
  rim.push(cyl(0.055, 0.07, 0.05, out, 0, 0, 'x'));
  return { tyre: tyre(r, w), rim: merge(rim), disc: merge([cyl(R * 0.74, R * 0.74, 0.02, side * w * 0.12, 0, 0, 'x', 40)]) };
}

// Every type returns geometry per material slot: paint, black, metal, tyre, tail, lamp, plate
export function buildCar(type) {
  const out = { paint: null, black: [], metal: [], tyre: [], tail: [], lamp: [], plate: [], amberX: 0.7, amberY: 0.8, tails: [], spec: null };
  if (type === 'truck') return truck(out);
  const s = SPEC[type], sh = shell(s), H = sh.H, B = sh.bend; out.spec = s; out.paint = sh.body; const hero = type === 'hero';
  const R = (...a) => B(box(...a));
  out.black.push(box(1.42, 0.42, s.L - 0.5, 0, 0.42, 0, 0.05), ...both((k) => box(0.3, 0.2, 0.5, k * 0.68, 0.6, s.ax[0], 0.04)), ...both((k) => box(0.3, 0.3, 0.62, k * 0.74, 0.62, s.ax[1], 0.04)));
  if (!hero) for (const a of s.ax) for (const k of [1, -1]) { const w = wheel(s.wheelR, s.tyreW, 5, k), tx = [k * s.track, s.wheelR, a]; out.tyre.push(w.tyre.translate(...tx)); out.metal.push(w.rim.translate(...tx)); out.black.push(w.disc.translate(...tx)); }
  // front lamps and grille
  out.lamp.push(...both((k) => { const g = box(0.34, 0.07, 0.06, k * 0.56, type === 'van' ? 0.72 : 0.53, 0, 0.02); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - H + 0.32 * Math.abs(p.getX(i)) ** 2.2 + 0.03); return g; }));
  // door mirrors
  out.black.push(...both((k) => box(0.2, 0.03, 0.05, k * (s.wb + 0.06), s.belt + 0.06, s.roof[0] - 0.42, 0.01)));
  out.metal.push(...both((k) => box(0.15, 0.085, 0.012, k * (s.wb + 0.14), s.belt + 0.1, s.roof[0] - 0.372, 0.03))); out.black.push(...both((k) => box(0.185, 0.115, 0.08, k * (s.wb + 0.14), s.belt + 0.1, s.roof[0] - 0.415, 0.035)));
  const plate = (y) => { out.plate.push(R(0.5, 0.115, 0.012, 0, y, H + 0.018, 0.012)); out.black.push(R(0.56, 0.165, 0.02, 0, y, H + 0.004, 0.02)); };
  if (hero) {
    // smoked lamp panel across the tail with a stepped light signature
    out.black.push(R(1.62, 0.15, 0.03, 0, 0.785, H, 0.03)); out.tail.push(R(1.5, 0.018, 0.02, 0, 0.822, H + 0.016, 0.008));
    for (const k of [1, -1]) for (let i = 0; i < 4; i++) out.tail.push(R(0.085, 0.05, 0.022, k * (0.44 + i * 0.1), 0.768, H + 0.014, 0.008));
    plate(0.535); out.black.push(R(1.66, 0.2, 0.05, 0, 0.36, H - 0.01, 0.04)); for (let i = -3; i <= 3; i++) out.black.push(R(0.016, 0.15, 0.34, i * 0.145, 0.265, H - 0.12, 0.006));
    out.metal.push(...both((k) => B(cyl(0.062, 0.062, 0.16, k * 0.56, 0.36, H - 0.02, 'z', 32, true))), ...both((k) => B(cyl(0.05, 0.05, 0.16, k * 0.56, 0.36, H - 0.025, 'z', 32, true))), ...both((k) => B(cyl(0.062, 0.062, 0.16, k * 0.7, 0.36, H - 0.02, 'z', 32, true))));
    out.black.push(...both((k) => B(cyl(0.052, 0.052, 0.02, k * 0.56, 0.36, H - 0.03, 'z', 24))), ...both((k) => B(cyl(0.056, 0.056, 0.02, k * 0.7, 0.36, H - 0.03, 'z', 24))));
    out.black.push(...both((k) => R(0.18, 0.05, 0.03, k * 0.82, 0.56, H - 0.005, 0.015)), ...both((k) => R(0.18, 0.05, 0.03, k * 0.82, 0.49, H - 0.005, 0.015)));
    out.tail.push(...both((k) => R(0.2, 0.022, 0.02, k * 0.74, 0.6, H + 0.002, 0.008)), box(0.34, 0.012, 0.02, 0, 1.262, 0.53, 0.004));
    // wing: two struts and a thin blade
    out.black.push(...both((k) => box(0.022, 0.15, 0.13, k * 0.52, 1.08, H - 0.2, 0.008, [0.25, 0, 0]))); { const g = box(1.66, 0.024, 0.25, 0, 1.165, H - 0.15, 0.011, [0.1, 0, 0]), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) - 0.1 * x * x); p.setY(i, p.getY(i) - 0.035 * x ** 4); } out.black.push(g); } out.black.push(...both((k) => box(0.014, 0.12, 0.26, k * 0.835, 1.13, H - 0.21, 0.006)));
    out.black.push(...both((k) => box(0.05, 0.05, 1.7, k * 0.9, 0.2, -0.03, 0.02)));
    out.tails = [[0.6, 0.79], [-0.6, 0.79]]; out.exhaust = [[0.56, 0.36], [-0.56, 0.36], [0.7, 0.36], [-0.7, 0.36]];
  } else if (type === 'coupe') {
    out.black.push(...both((k) => R(0.5, 0.15, 0.03, k * 0.56, 0.77, H, 0.05))); for (const k of [1, -1]) for (const x of [0.4, 0.62]) { out.tail.push(B(new THREE.TorusGeometry(0.05, 0.013, 8, 28).translate(k * x, 0.77, H + 0.02)), B(cyl(0.022, 0.022, 0.012, k * x, 0.77, H + 0.018, 'z', 16))); }
    plate(0.56); out.black.push(R(1.5, 0.14, 0.04, 0, 0.36, H, 0.03)); out.metal.push(...both((k) => B(cyl(0.045, 0.045, 0.14, k * 0.55, 0.32, H - 0.03, 'z', 24)))); out.black.push(...both((k) => B(cyl(0.037, 0.037, 0.02, k * 0.55, 0.32, H + 0.036, 'z', 20)))); out.tails = [[0.52, 0.77], [-0.52, 0.77]];
  } else if (type === 'sedan') {
    for (const k of [1, -1]) { out.black.push(R(0.44, 0.17, 0.03, k * 0.6, 0.84, H, 0.03)); out.tail.push(R(0.38, 0.03, 0.02, k * 0.6, 0.895, H + 0.014, 0.012), R(0.03, 0.12, 0.02, k * 0.775, 0.845, H + 0.012, 0.01), R(0.2, 0.026, 0.02, k * 0.69, 0.79, H + 0.012, 0.01)); }
    out.metal.push(R(0.72, 0.022, 0.016, 0, 0.9, H + 0.004, 0.008)); plate(0.76); out.black.push(R(1.56, 0.12, 0.04, 0, 0.4, H, 0.03)); out.tail.push(...both((k) => R(0.16, 0.026, 0.016, k * 0.66, 0.5, H + 0.006, 0.01))); out.metal.push(R(0.2, 0.05, 0.05, 0.56, 0.31, H - 0.04, 0.02)); out.tails = [[0.62, 0.85], [-0.62, 0.85]];
  } else {
    for (const k of [1, -1]) { out.black.push(R(0.13, 0.62, 0.05, k * 0.85, 1.02, H - 0.012, 0.03)); out.tail.push(R(0.09, 0.26, 0.03, k * 0.85, 1.16, H + 0.008, 0.02), R(0.09, 0.08, 0.03, k * 0.85, 0.8, H + 0.008, 0.02)); out.black.push(R(0.05, 0.13, 0.03, k * 0.62, 1.0, H + 0.004, 0.01)); }
    out.black.push(R(0.012, 0.78, 0.012, 0, 0.83, H + 0.004, 0.004), R(1.8, 0.17, 0.1, 0, 0.42, H + 0.01, 0.04), R(0.2, 0.045, 0.03, 0.14, 0.98, H + 0.014, 0.015)); out.metal.push(...both((k) => R(0.04, 0.05, 0.02, k * 0.79, 0.62, H + 0.01, 0.01))); plate(0.72); out.plate[0].translate(-0.42, 0, 0); out.black.push(...both((k) => box(0.035, 0.03, 2.7, k * 0.7, 2.045, 0.45, 0.012))); out.tails = [[0.84, 1.1], [-0.84, 1.1]];
    out.tail.push(box(0.3, 0.025, 0.02, 0, 2.0, 2.15, 0.006)); out.amberY = 1.0; out.amberX = 0.85;
  }
  return finish(out, H);
}
function truck(out) {
  const W = 2.36, z1 = 2.15, len = 4.35, y0 = 0.92, h = 2.35, zc = z1 - len / 2, paint = [];
  paint.push(box(W, h, len, 0, y0 + h / 2, zc, 0.03)); for (let i = 0; i < 13; i++) for (const k of [1, -1]) paint.push(box(0.03, h - 0.2, 0.05, k * W / 2, y0 + h / 2, z1 - 0.3 - i * 0.32, 0.008));
  // cab
  paint.push(box(2.1, 1.0, 1.35, 0, 1.15, -2.95, 0.12), box(1.98, 0.95, 1.2, 0, 1.95, -2.86, 0.16), box(1.8, 0.5, 0.9, 0, 2.6, -2.75, 0.2));
  out.black.push(box(1.7, 0.62, 0.1, 0, 2.02, -3.45, 0.06), ...both((k) => box(0.05, 0.5, 0.8, k * 0.985, 2.05, -2.95, 0.02)), ...both((k) => box(0.1, 0.42, 0.24, k * 1.24, 1.95, -3.3, 0.03)), box(0.9, 0.24, 5.4, 0, 0.72, -0.65, 0.03));
  // doors: frame, centre gap, lock rods, hinges, corner castings
  const D = (g) => out.metal.push(g), K = (g) => out.black.push(g);
  K(box(0.02, h - 0.22, 0.02, 0, y0 + h / 2, z1 + 0.004, 0.004)); for (const y of [y0 + 0.08, y0 + h - 0.06]) D(box(W, 0.1, 0.05, 0, y, z1 + 0.01, 0.01)); for (const k of [1, -1]) { D(box(0.09, h, 0.05, k * (W / 2 - 0.045), y0 + h / 2, z1 + 0.01, 0.01)); for (const x of [0.26, 0.78]) { D(cyl(0.017, 0.017, h - 0.2, k * x, y0 + h / 2, z1 + 0.055, 'y', 10)); for (const y of [0.35, 1.05, 1.8]) K(box(0.09, 0.05, 0.05, k * x, y0 + y, z1 + 0.04, 0.01)); } D(box(0.24, 0.035, 0.03, k * 0.4, y0 + 0.72, z1 + 0.07, 0.008)); for (const y of [0.3, 0.9, 1.5, 2.05]) D(box(0.11, 0.06, 0.04, k * (W / 2 - 0.09), y0 + y, z1 + 0.035, 0.01)); }
  // bumper bar, mud flaps, lamps
  K(box(2.2, 0.13, 0.1, 0, 0.6, z1 - 0.02, 0.02)); for (const k of [1, -1]) { K(box(0.06, 0.32, 0.08, k * 0.6, 0.76, z1 - 0.08, 0.01)); K(box(0.5, 0.52, 0.02, k * 0.86, 0.42, z1 - 0.34, 0.01)); K(box(0.46, 0.15, 0.06, k * 0.92, 0.79, z1 + 0.0, 0.03)); out.tail.push(box(0.17, 0.09, 0.03, k * 1.02, 0.79, z1 + 0.026, 0.02), box(0.11, 0.09, 0.03, k * 0.86, 0.79, z1 + 0.026, 0.02)); }
  for (const x of [-0.95, -0.2, 0, 0.2, 0.95]) out.tail.push(box(0.09, 0.028, 0.02, x, y0 + h - 0.06, z1 + 0.04, 0.008)); out.plate.push(box(0.5, 0.115, 0.012, 0, 0.6, z1 + 0.036, 0.01));
  for (const [z, dual] of [[1.05, 1], [-2.75, 0]]) for (const k of [1, -1]) { const w = wheel(0.44, dual ? 0.44 : 0.26, 6, k); const p = [k * (dual ? 0.92 : 0.98), 0.44, z]; out.tyre.push(w.tyre.translate(...p)); out.metal.push(w.rim.translate(...p)); out.black.push(w.disc.translate(...p)); }
  out.lamp.push(...both((k) => box(0.3, 0.14, 0.05, k * 0.8, 0.95, -3.63, 0.03)));
  out.tails = [[0.95, 0.79], [-0.95, 0.79]]; out.amberX = 1.06; out.amberY = 0.79;
  const g = merge(paint); const n = g.attributes.position.count, mk = new Float32Array(n * 2).fill(-1), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < n; i++) uv.setXY(i, p.getZ(i) + p.getX(i), p.getY(i)); g.setAttribute('mk', new THREE.BufferAttribute(mk, 2)); out.paint = g; out.spec = { L: 5.8, door: [-9, -9, -9], trunk: null, belt: 0 };
  return finish(out, z1);
}
function finish(out, H) { for (const k of ['black', 'metal', 'tyre', 'tail', 'lamp', 'plate']) out[k] = out[k].length ? merge(out[k]) : null; out.H = H; return out; }
export function heroWheel(side) { const s = SPEC.hero; return { ...wheel(s.wheelR, s.tyreW, 7, side), s }; }

// ---------- materials ----------
// `lamps` uniforms: the overhead street lamps, reflected analytically so highlights roll over the paint.
export const LAMP_GLSL = `uniform vec4 lampA; // first lamp z, spacing, height, lateral
  vec3 lampRefl(vec3 p, vec3 r, float sharp){ if (r.y < 0.02) return vec3(0.0); vec3 h = p + r * ((lampA.z - p.y) / r.y); float z = (lampA.x - h.z) / lampA.y, id = floor(z + 0.5), side = mod(id, 2.0) < 0.5 ? 1.0 : -1.0;
    float dz = (z - id) * lampA.y, dx = h.x - side * lampA.w, far = exp(-abs(h.z) * 0.012); return vec3(1.0, 0.75, 0.5) * exp(-(dz * dz * 3.0 + dx * dx * 0.5) * sharp) * far; }`;
function drops() {
  return pbr({ size: 512, bump: 1.1, height: (u, v) => { const a = cells(u, v, 26, 2), b = cells(u, v, 60, 5); const d = (c, r) => (c.id > 0.35 ? Math.sqrt(Math.max(0, 1 - (c.d1 / (r * (0.5 + c.id * 0.5))) ** 2)) : 0); return d(a, 0.34) * 0.6 + d(b, 0.32) * 0.3; } }).normalMap;
}
let dropTex = null;
export function paintMaterial(spec, lamps, o = {}) {
  dropTex = dropTex || drops(); const d = spec.door, t = spec.trunk || [0, -9, 0];
  const m = new THREE.MeshPhysicalMaterial({ color: o.color ?? 0xffffff, metalness: 0.4, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.13, clearcoatNormalMap: dropTex, clearcoatNormalScale: new THREE.Vector2(0.22, 0.22), envMapIntensity: 1.5 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, lamps, { door: { value: new THREE.Vector4(d[0], d[1], d[2] ?? -9, spec.belt) }, trunk: { value: new THREE.Vector3(...t) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mk; varying vec2 vMk; varying vec3 vL, vWp, vLn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk = mk; vL = position; vLn = normal;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nvWp = (modelMatrix * w).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMk; varying vec3 vL, vWp, vLn; uniform vec4 door; uniform vec3 trunk; ${LAMP_GLSL}
      float ln(float d, float w){ float a = fwidth(d) + 1e-4; return (1.0 - smoothstep(w, w + a * 1.5, abs(d))) * clamp(w * 3.0 / a, 0.0, 1.0); }
      float gK, tK;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mw = fwidth(vMk) + 1e-3; gK = smoothstep(-mw.x, mw.x, vMk.x); tK = smoothstep(-mw.y, mw.y, vMk.y); float rim = smoothstep(-0.028, -0.02, vMk.x) * (1.0 - gK);
        float side = step(0.55, abs(normalize(vLn).x)), gap = 0.0; float dy = step(0.3, vL.y) * step(vL.y, door.w + 0.02);
        gap = max(gap, side * dy * max(ln(vL.z - door.x - 0.12 * (vL.y - 0.6), 0.004), max(ln(vL.z - door.y, 0.004), ln(vL.z - door.z, 0.004))));
        if (trunk.y > 0.0 && vL.z > 0.0 && normalize(vLn).z > 0.35) { vec2 q = abs(vec2(vL.x, vL.y - trunk.y - 0.12)) - vec2(trunk.x, trunk.z + 0.16); gap = max(gap, ln(max(q.x, q.y), 0.004)); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), max(tK, rim)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.004, 0.005, 0.007), gK); diffuseColor.rgb *= 1.0 - 0.9 * gap;
        diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.55, 0.18, vL.y);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.62, max(tK, rim)), 0.05, gK) + 0.2 * smoothstep(0.5, 0.18, vL.y) * (1.0 - gK);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - max(gK, max(tK, rim));')
      .replace('#include <opaque_fragment>', `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), vd = normalize(vWp - cameraPosition), rr = reflect(vd, wn); float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(-vd, wn), 0.0, 1.0), 5.0); float cc = 1.0 - 0.85 * tK;
        outgoingLight += lampRefl(vWp, rr, 1.0) * (f * 7.0) * cc + lampRefl(vWp, rr, 0.12) * diffuseColor.rgb * 1.6 * (1.0 - gK); outgoingLight = min(outgoingLight, vec3(2.6)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ncpaint'; return m;
}
export { SPEC };
