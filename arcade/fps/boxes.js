// Everything solid is an axis-aligned box { x0, x1, y0, y1, z0, z1, rail? }. Rays, walking bodies and the enemies'
// route finding share one list. The ground is y = 0; the place spans -hx..hx and -hz..hz.

export function rayBoxes(o, d, max, solids, out = {}) {
  let best = max, hit = null, ax = 0, sg = 0;
  for (const b of solids) {
    if (b.rail) continue;                                   // bars stop a body, not a bullet
    let t0 = 0, t1 = best, a = -1, s = 0, miss = false;
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? o.x : k === 1 ? o.y : o.z, v = k === 0 ? d.x : k === 1 ? d.y : d.z, lo = k === 0 ? b.x0 : k === 1 ? b.y0 : b.z0, hi = k === 0 ? b.x1 : k === 1 ? b.y1 : b.z1;
      if (Math.abs(v) < 1e-8) { if (p < lo || p > hi) { miss = true; break; } continue; }
      let n = (lo - p) / v, f = (hi - p) / v, q = -1; if (n > f) { const t = n; n = f; f = t; q = 1; }
      if (n > t0) { t0 = n; a = k; s = q; } if (f < t1) t1 = f; if (t0 > t1) { miss = true; break; }
    }
    if (!miss && a >= 0 && t0 < best) { best = t0; hit = b; ax = a; sg = s; }
  }
  if (d.y < -1e-6 && !out.free) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; hit = { ground: true }; ax = 1; sg = 1; } }
  out.t = best; out.hit = hit; out.nx = hit && ax === 0 ? sg : 0; out.ny = hit && ax === 1 ? sg : 0; out.nz = hit && ax === 2 ? sg : 0; return out;
}

// Upright body: p is the feet. Slides along walls, climbs steps up to `step`, stands on tops.
export function moveBody(b, dt, solids, hx, hz, r = 0.32, step = 0.42) {
  const hits = (y0) => solids.find((s) => b.p.x + r > s.x0 && b.p.x - r < s.x1 && b.p.z + r > s.z0 && b.p.z - r < s.z1 && y0 < s.y1 - 0.001 && b.p.y + b.h > s.y0);
  for (const k of ['x', 'z']) {
    const old = b.p[k]; b.p[k] += b.v[k] * dt; const s = hits(b.p.y);
    if (s) { if (b.ground && s.y1 - b.p.y <= step) { const y = b.p.y; b.p.y = s.y1; if (hits(b.p.y)) { b.p.y = y; b.p[k] = old; b.v[k] = 0; } } else { b.p[k] = old; b.v[k] = 0; } }
  }
  b.p.x = Math.max(-hx + r + 0.35, Math.min(hx - r - 0.4, b.p.x)); b.p.z = Math.max(-hz + r + 0.4, Math.min(hz - r, b.p.z));
  b.p.y += b.v.y * dt; let floor = 0, over = false;
  for (const s of solids) if (b.p.x + r > s.x0 && b.p.x - r < s.x1 && b.p.z + r > s.z0 && b.p.z - r < s.z1) { if (s.y1 <= b.p.y + 0.25 - Math.min(0, b.v.y * dt)) floor = Math.max(floor, s.y1); else if (b.v.y > 0 && b.p.y + b.h > s.y0) over = true; }
  if (over) b.v.y = 0;
  const was = b.ground; b.ground = false; if (b.p.y <= floor + (was && b.v.y <= 0 ? 0.06 : 0)) { b.p.y = floor; b.landed = was ? 0 : -b.v.y; b.v.y = 0; b.ground = true; }
}

// Breadth-first distance field on a half-metre grid; enemies walk downhill. Each cell knows its floor height,
// so walkers can use stairs and low platforms; `flat` is for tracks, which stay on the ground. Only what can be
// reached from (ox, oz) counts as open.
const STEP = 0.45;
export class Field {
  constructor(solids, hx, hz, { pad = 0.36, flat = false, ox = 0, oz = 0 } = {}) {
    this.hx = hx; this.hz = hz;
    const W = this.W = hx * 4, H = this.H = hz * 4, n = W * H; this.block = new Uint8Array(n); this.h = new Float32Array(n); this.d = new Int32Array(n); this.q = new Int32Array(n);
    const low = solids.filter((s) => s.y0 < 2.3);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i / 2 - hx + 0.25, z = j / 2 - hz + 0.25, k = j * W + i, near = low.filter((s) => x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad); let y = 0;
      if (!flat) for (const s of near) if (s.y0 < 0.95 && s.y1 <= 1.3 && s.y1 > y && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) y = s.y1;
      this.h[k] = y; this.block[k] = Math.abs(x) > hx - 0.7 || Math.abs(z) > hz - 0.7 || near.some((s) => s.y0 < y + 0.9 && s.y1 > y + (flat ? 0.25 : STEP)) ? 1 : 0;
    }
    this.solve(ox, oz); for (let k = 0; k < n; k++) if (this.d[k] >= 1e6) this.block[k] = 1;       // the top of a crate is not a place to walk to
  }
  cell(x, z) { return Math.max(0, Math.min(this.H - 1, Math.floor((z + this.hz) * 2))) * this.W + Math.max(0, Math.min(this.W - 1, Math.floor((x + this.hx) * 2))); }
  solve(x, z) {
    const { W, H, d, q, h, block } = this; d.fill(1e6); let a = 0, b = 0; const c = this.cell(x, z), ci = c % W, cj = (c / W) | 0;
    for (let r = 0; r < 6 && !b; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const u = ci + i, v = cj + j, k = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && !block[k] && d[k]) { d[k] = 0; q[b++] = k; } }
    while (a < b) { const k = q[a++], i = k % W, j = (k / W) | 0, n = d[k] + 1, up = h[k] + STEP, dn = h[k] - STEP; if (i > 0 && !block[k - 1] && d[k - 1] > n && h[k - 1] < up && h[k - 1] > dn) { d[k - 1] = n; q[b++] = k - 1; } if (i < W - 1 && !block[k + 1] && d[k + 1] > n && h[k + 1] < up && h[k + 1] > dn) { d[k + 1] = n; q[b++] = k + 1; } if (j > 0 && !block[k - W] && d[k - W] > n && h[k - W] < up && h[k - W] > dn) { d[k - W] = n; q[b++] = k - W; } if (j < H - 1 && !block[k + W] && d[k + W] > n && h[k + W] < up && h[k + W] > dn) { d[k + W] = n; q[b++] = k + W; } }
    return this;
  }
  dir(x, z, out) {
    const { W, H, d } = this, c = this.cell(x, z), ci = c % W, cj = (c / W) | 0; let best = d[c], bx = 0, bz = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const u = ci + i, v = cj + j; if (u < 0 || v < 0 || u >= W || v >= H) continue; if (i && j && (this.block[cj * W + u] || this.block[v * W + ci])) continue; if (Math.abs(this.h[v * W + u] - this.h[c]) > STEP) continue; const k = d[v * W + u] + (i && j ? 0.4 : 0); if (k < best) { best = k; bx = (u / 2 - this.hx + 0.25) - x; bz = (v / 2 - this.hz + 0.25) - z; } }
    const l = Math.hypot(bx, bz); out.x = l ? bx / l : 0; out.z = l ? bz / l : 0; return best;
  }
}
