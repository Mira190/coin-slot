// Axis-aligned collision world. Gates only sit on axis-aligned copper, so an open pair simply cuts two square
// tunnels into the boxes behind them; bodies and rays then need no special cases at the opening.
import { boxes } from './level.js';

export const GRAVITY = 15, STEP = 1 / 120;
export const dynamic = [];                          // doors: { x0..z1, off }
let solid = boxes.slice();
export const solids = () => solid;

// Subtract a box from every solid it touches (up to six pieces each).
export function carve(tunnels) {
  solid = boxes.slice();
  for (const t of tunnels) {
    const out = [];
    for (const b of solid) {
      if (b.x1 <= t.x0 || b.x0 >= t.x1 || b.y1 <= t.y0 || b.y0 >= t.y1 || b.z1 <= t.z0 || b.z0 >= t.z1) { out.push(b); continue; }
      let r = { ...b, src: b.src || b };
      for (const [a, c] of [['x0', 'x1'], ['y0', 'y1'], ['z0', 'z1']]) {
        if (r[a] < t[a]) { out.push({ ...r, [c]: t[a] }); r = { ...r, [a]: t[a] }; }
        if (r[c] > t[c]) { out.push({ ...r, [a]: t[c] }); r = { ...r, [c]: t[c] }; }
      }
    }
    solid = out;
  }
}

const AX = ['x', 'y', 'z'];
export const boxOf = (p, h, o = {}) => { o.x0 = p.x - h.x; o.x1 = p.x + h.x; o.y0 = p.y - h.y; o.y1 = p.y + h.y; o.z0 = p.z - h.z; o.z1 = p.z + h.z; return o; };
export const hits = (a, b, e = 1e-4) => a.x1 > b.x0 + e && a.x0 < b.x1 - e && a.y1 > b.y0 + e && a.y0 < b.y1 - e && a.z1 > b.z0 + e && a.z0 < b.z1 - e;
const _b = {};
export function overlaps(p, h, extra) {
  boxOf(p, h, _b);
  for (const s of solid) if (hits(_b, s)) return s;
  for (const s of dynamic) if (!s.off && hits(_b, s)) return s;
  if (extra) for (const s of extra) if (hits(_b, s)) return s;
  return null;
}
// Move a body { p, v, h } one axis at a time. Sets b.ground, b.hitV (speed lost downwards). Small ledges are stepped.
export function moveBody(b, dt, extra) {
  b.ground = null; b.wall = false;
  for (const a of ['y', 'x', 'z']) {
    const d = b.v[a] * dt; if (!d) continue;
    b.p[a] += d; const s = overlaps(b.p, b.h, extra); if (!s) continue;
    if (a !== 'y' && b.step && s.y1 - (b.p.y - b.h.y) < 0.3 && s.y1 > b.p.y - b.h.y) {
      const y = b.p.y; b.p.y = s.y1 + b.h.y + 1e-3; if (!overlaps(b.p, b.h, extra)) continue; b.p.y = y;
    }
    // back out to the face that was crossed; repeat for stacked hits
    let q = s, n = 0;
    while (q && n++ < 6) { b.p[a] = d > 0 ? q[a + '0'] - b.h[a] - 1e-4 : q[a + '1'] + b.h[a] + 1e-4; q = overlaps(b.p, b.h, extra); }
    if (a === 'y') { if (d < 0) { b.ground = s; b.hitV = -b.v.y; } b.v.y = 0; } else { b.wall = true; b.v[a] = 0; }
  }
  if (!b.ground) { b.p.y -= 0.02; const s = b.v.y <= 0 && overlaps(b.p, b.h, extra); b.p.y += 0.02; if (s) b.ground = s; }
}
// Nearest hit of a ray with the boxes: { t, axis, sign, box } or null.
export function ray(o, d, max = 100, pred, extra) {
  let best = max, hit = null;
  const test = (b) => {
    if (b.off || (pred && !pred(b))) return;
    let t0 = -1e9, t1 = best, ax = null, sg = 0;
    for (const a of AX) {
      const lo = b[a + '0'], hi = b[a + '1'];
      if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo || o[a] > hi) return; continue; }
      let u = (lo - o[a]) / d[a], w = (hi - o[a]) / d[a], s = -1; if (u > w) { const k = u; u = w; w = k; s = 1; }
      if (u > t0) { t0 = u; ax = a; sg = s; } if (w < t1) t1 = w; if (t0 >= t1) return;
    }
    if (t0 > 1e-5 && t0 < best) { best = t0; hit = { t: t0, axis: ax, sign: sg, box: b }; }
  };
  for (const b of solid) test(b); for (const b of dynamic) test(b); if (extra) for (const b of extra) test(b);
  return hit;
}
