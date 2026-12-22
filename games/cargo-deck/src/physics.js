// Rays and bodies against the deck's boxes, plus the walking grid the bots use.
import { solids, LX, LZ, STAIRS, STEP, STEPS, STAIR_W } from './layout.js';

const hit = { t: 0, nx: 0, ny: 0, nz: 0, s: null };
// nearest solid along a ray; the deck plate itself is y = 0 inside the rails
export function ray(ox, oy, oz, dx, dy, dz, max = 200, move = false) {
  let best = max, s = null, nx = 0, ny = 0, nz = 0; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  if (dy < 0) { const t = -oy * iy, x = ox + dx * t, z = oz + dz * t; if (t > 0 && t < best && Math.abs(x) < LX && Math.abs(z) < LZ + 0.2) { best = t; ny = 1; s = DECK; } }
  for (const b of solids) {
    if (!b.shot && !move) continue;
    const ax = (b.x0 - ox) * ix, bx = (b.x1 - ox) * ix, ay = (b.y0 - oy) * iy, by = (b.y1 - oy) * iy, az = (b.z0 - oz) * iz, bz = (b.z1 - oz) * iz;
    const nxx = ax < bx ? ax : bx, nyy = ay < by ? ay : by, nzz = az < bz ? az : bz, t0 = Math.max(nxx, nyy, nzz), t1 = Math.min(ax > bx ? ax : bx, ay > by ? ay : by, az > bz ? az : bz);
    if (t1 < t0 || t1 < 0 || t0 >= best || t0 < 0) continue;
    if (b.round) {                                                             // crane pedestal: a cylinder in its box
      const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = (b.x1 - b.x0) / 2, px = ox - cx, pz = oz - cz, A = dx * dx + dz * dz, B = px * dx + pz * dz, C = px * px + pz * pz - r * r, D = B * B - A * C;
      if (D < 0 || A < 1e-9) continue; const t = (-B - Math.sqrt(D)) / A; if (t < 0 || t >= best) continue; const y = oy + dy * t; if (y > b.y1 || y < b.y0) continue;
      best = t; s = b; nx = (px + dx * t) / r; nz = (pz + dz * t) / r; ny = 0; continue;
    }
    best = t0; s = b; nx = ny = nz = 0; if (t0 === nxx) nx = dx > 0 ? -1 : 1; else if (t0 === nyy) ny = dy > 0 ? -1 : 1; else nz = dz > 0 ? -1 : 1;
  }
  hit.t = best; hit.s = s; hit.nx = nx; hit.ny = ny; hit.nz = nz; return hit;
}
export const DECK = { deck: true, mat: 'steel' };
export function clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; return ray(ax, ay, az, dx / l, dy / l, dz / l, l).t >= l - 0.02; }

const UP = 0.42;
const over = (b, x, z, r) => { if (b.round) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = (b.x1 - b.x0) / 2 + r; return (x - cx) ** 2 + (z - cz) ** 2 < R * R; } return x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1; };
export function ground(x, z, y) { let g = 0; for (const b of solids) if (b.shot && b.y1 <= y + UP && b.y1 > g && over(b, x, z, 0.18)) g = b.y1; return g; }
// body: { p, v, h, ground }  slides along boxes, steps up small ledges
export function move(e, dt, r = 0.3) {
  const p = e.p, v = e.v, blocked = (x, z) => { for (const b of solids) if (b.y1 > p.y + UP && b.y0 < p.y + e.h && over(b, x, z, r)) return b; return null; };
  const step = (ax, d) => { if (!d) return; p[ax] += d; const b = blocked(p.x, p.z); if (!b) return;
    if (b.round) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, R = (b.x1 - b.x0) / 2 + r + 1e-3, l = Math.hypot(p.x - cx, p.z - cz) || 1; const nx = cx + (p.x - cx) / l * R, nz = cz + (p.z - cz) / l * R; p.x = nx; p.z = nz; return; }
    p[ax] -= d; if (blocked(p.x, p.z)) { const o = Math.min(p[ax] + r - b[ax + '0'], b[ax + '1'] - p[ax] + r); p[ax] += (p[ax] < (b[ax + '0'] + b[ax + '1']) / 2 ? -1 : 1) * Math.min(o, dt * 3); } else v[ax] = 0; };
  step('x', v.x * dt); step('z', v.z * dt); p.x = Math.max(-LX + r, Math.min(LX - r, p.x)); p.z = Math.max(-LZ + r, Math.min(LZ - r, p.z));
  const g = ground(p.x, p.z, p.y); p.y += v.y * dt;
  if (v.y > 0) for (const b of solids) if (b.shot && b.y0 > p.y + 0.5 && b.y0 < p.y + e.h && over(b, p.x, p.z, r * 0.8)) { v.y = 0; break; }
  if (p.y <= g || (e.ground && v.y <= 0 && p.y - g < UP)) { e.landed = e.ground ? 0 : -v.y; const d = g - p.y; if (e.ground || d > 0) e.lift = (e.lift || 0) - Math.max(-0.4, Math.min(0.4, d)); p.y = g; v.y = 0; e.ground = true; } else e.ground = false;
}

// ---- walking grid ----
const C = 0.5; export const NX = Math.round(LX * 2 / C), NZ = Math.round(LZ * 2 / C);
export class Grid {
  constructor() { const n = NX * NZ; this.h = new Float32Array(n); this.ok = new Uint8Array(n); this.g = new Float32Array(n); this.from = new Int32Array(n); this.seen = new Uint32Array(n); this.gen = 0; this.heap = []; this.stair = new Uint8Array(n);
    for (let c = 0; c < n; c++) for (const s of STAIRS) { const l = STEP * STEPS + 0.1, u = (this.x(c) - s.x) * (s.dx || 1), w = (this.z(c) - s.z) * (s.dz || 1), a = s.dx ? u : w, b = s.dx ? w : u; if (a > -0.55 && a < l && Math.abs(b) < STAIR_W / 2) this.stair[c] = s.dx ? 1 : 2; }
    this.build(); }
  cell(x, z) { return Math.max(0, Math.min(NZ - 1, Math.floor((z + LZ) / C))) * NX + Math.max(0, Math.min(NX - 1, Math.floor((x + LX) / C))); }
  x(c) { return (c % NX + 0.5) * C - LX; }
  z(c) { return (Math.floor(c / NX) + 0.5) * C - LZ; }
  // `near` limits the work to the ground around one slot; `avoid` keeps people off it
  build(avoid, near = avoid) {
    for (let c = 0; c < NX * NZ; c++) {
      const x = this.x(c), z = this.z(c); if (near && (Math.abs(x - near.x) > 4 || Math.abs(z - near.z) > 2.2)) continue; let h = 0;
      for (const b of solids) if (b.shot && b.y1 <= HMAX && b.y1 > h && over(b, x, z, 0.02)) h = b.y1;
      let ok = 1; for (const b of solids) if ((b.y1 > h + UP && b.y0 < h + 1.75 && over(b, x, z, 0.33))) { ok = 0; break; }
      if (ok && avoid && Math.abs(x - avoid.x) < 3.5 && Math.abs(z - avoid.z) < 1.7) ok = 0;
      this.h[c] = h; this.ok[c] = ok;
    }
  }
  near(x, z) { const c = this.cell(x, z); if (this.ok[c]) return c; let best = -1, bd = 1e9; const ci = c % NX, cj = Math.floor(c / NX); for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const u = ci + i, v = cj + j; if (u < 0 || v < 0 || u >= NX || v >= NZ) continue; const k = v * NX + u; if (!this.ok[k]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = k; } } return best; }
  // A* with an extra cost per cell; returns a list of points, near end first
  path(x0, z0, x1, z1, cost) {
    const s = this.near(x0, z0), e = this.near(x1, z1); if (s < 0 || e < 0) return null; const { g, from, seen, h, ok, heap } = this, ge = ++this.gen, ei = e % NX, ej = Math.floor(e / NX); heap.length = 0;
    const H = (c) => { const a = Math.abs(c % NX - ei), b = Math.abs(Math.floor(c / NX) - ej); return Math.max(a, b) + 0.41 * Math.min(a, b); };
    const push = (c, f) => { let i = heap.length; heap.push([f, c]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, c]; };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= l[0]) break; heap[i] = heap[k]; i = k; } heap[i] = l; } return r; };
    g[s] = 0; seen[s] = ge; from[s] = -1; push(s, H(s)); let n = 0;
    while (heap.length && n++ < 4000) {
      const [f, c] = pop(); if (c === e) { const out = []; for (let k = e; k >= 0; k = from[k]) out.push({ x: this.x(k), z: this.z(k), y: h[k] }); return this.pull(out.reverse()); }
      if (f - H(c) > g[c] + 0.01) continue; const ci = c % NX, cj = Math.floor(c / NX);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const u = ci + i, v = cj + j; if (u < 0 || v < 0 || u >= NX || v >= NZ) continue; const k = v * NX + u; if (!ok[k]) continue; const dh = h[k] - h[c]; if (dh > 0.6 || dh < -1.3) continue; if (dh > 0.1 && !(i && !j ? this.stair[k] === 1 : j && !i && this.stair[k] === 2)) continue; if (i && j) { const a = cj * NX + u, b = v * NX + ci; if (!ok[a] || !ok[b] || Math.abs(h[a] - h[c]) > 0.05 || Math.abs(h[b] - h[c]) > 0.05) continue; }
        const q = g[c] + (i && j ? 1.41 : 1) + (Math.abs(dh) > 0.05 ? 0.5 : 0) + (cost ? cost[k] : 0); if (seen[k] !== ge || q < g[k] - 0.01) { seen[k] = ge; g[k] = q; from[k] = c; push(k, q + H(k)); } }
    }
    return null;
  }
  flat(a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.22); for (let i = 0; i <= n; i++) { const c = this.cell(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n); if (!this.ok[c] || Math.abs(this.h[c] - a.y) > 0.05) return false; } return true; }
  pull(p) { const o = [p[0]]; let i = 0; while (i < p.length - 1) { let k = Math.min(p.length - 1, i + 14); while (k > i + 1 && !this.flat(p[i], p[k])) k--; o.push(p[k]); i = k; } return o; }
}
const HMAX = 1.2;
