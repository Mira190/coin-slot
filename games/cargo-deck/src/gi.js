// Ambient light, baked once: a coarse grid over the deck, each point asking 36 directions what it sees.
// Kept as linear spherical harmonics in four small 3D textures, so shade between containers and the
// colour bounced off a sunlit wall are both real.
import { THREE } from '../../../arcade/gfx/kit.js';
import { solids, LX, LZ, SEA } from './layout.js';
import { G, SUN } from './mats.js';

export function bake(sky, sun) {
  const x0 = -LX - 0.5, z0 = -LZ - 0.8, W = LX * 2 + 1, D = LZ * 2 + 1.6, H = 7.2, nx = 56, nz = 30, ny = 9, n = nx * ny * nz, dirs = [], N = 36;
  for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996; const d = [Math.cos(a) * r, y, Math.sin(a) * r], g = d[1] > 0 ? d[1] : 0; dirs.push({ d, i: d.map((v) => 1 / (v || 1e-6)), s: sky(d), g }); }
  const B = solids.filter((b) => b.shot && b.c && !b.dyn && (b.y1 - b.y0) * (b.x1 - b.x0) * (b.z1 - b.z0) > 1.1), m = B.length, F = new Float32Array(m * 6); B.forEach((b, i) => F.set([b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], i * 6));
  // is a point sunlit?
  const si = [1 / SUN.x, 1 / SUN.y, 1 / SUN.z];
  const block = (x, y, z, i0, i1, i2) => { for (let k = 0, o = 0; k < m; k++, o += 6) { const a = (F[o] - x) * i0, b = (F[o + 3] - x) * i0, c = (F[o + 1] - y) * i1, d = (F[o + 4] - y) * i1, e = (F[o + 2] - z) * i2, f = (F[o + 5] - z) * i2, t0 = Math.max(Math.min(a, b), Math.min(c, d), Math.min(e, f)), t1 = Math.min(Math.max(a, b), Math.max(c, d), Math.max(e, f)); if (t1 > t0 && t1 > 0.01) return true; } return false; };
  const shade = (c, nx_, ny_, nz_, x, y, z) => { const l = nx_ * SUN.x + ny_ * SUN.y + nz_ * SUN.z, lit = l > 0 && !block(x + nx_ * 0.03, y + ny_ * 0.03, z + nz_ * 0.03, ...si) ? l : 0, a = ny_ > 0.5 ? 0.9 : ny_ < -0.5 ? 0.25 : 0.5; return [0, 1, 2].map((k) => c[k] * (sun[k] * lit / Math.PI + amb[k] * a)); };
  const amb = sky([0.3, 0.8, 0.3]).map((v) => v * 0.9), DECK = [0.27, 0.13, 0.095], HAT = [0.2, 0.25, 0.21];
  const c0 = new Float32Array(n * 4), cx = new Float32Array(n * 4), cy = new Float32Array(n * 4), cz = new Float32Array(n * 4);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) / nx * W, y = Math.pow((j + 0.5) / ny, 1.0) * H + 0.02, z = z0 + (k + 0.5) / nz * D, o = ((k * ny + j) * nx + i) * 4; let inside = false; for (const b of B) if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1 && z > b.z0 && z < b.z1) { inside = true; break; }
    if (inside) { c0[o + 3] = -1; continue; }
    for (const { d, i: q, s } of dirs) {
      let best = 1e9, hb = -1; for (let e = 0, p = 0; e < m; e++, p += 6) { const a = (F[p] - x) * q[0], b = (F[p + 3] - x) * q[0], c = (F[p + 1] - y) * q[1], f = (F[p + 4] - y) * q[1], g = (F[p + 2] - z) * q[2], h = (F[p + 5] - z) * q[2]; const t0 = Math.max(a < b ? a : b, c < f ? c : f, g < h ? g : h); if (t0 < 0.001 || t0 >= best) continue; if (Math.min(a > b ? a : b, c > f ? c : f, g > h ? g : h) > t0) { best = t0; hb = e; } }
      let c = s; const td = d[1] < 0 ? -y / d[1] : 1e9;
      if (td < best) { const px = x + d[0] * td, pz = z + d[2] * td; if (Math.abs(px) < LX && Math.abs(pz) < LZ) c = shade(DECK, 0, 1, 0, px, 0, pz); }
      else if (hb >= 0) { const b = B[hb], px = x + d[0] * best, py = y + d[1] * best, pz = z + d[2] * best; let a = 0, e = 0, f = 0; if (Math.abs(px - b.x0) < 0.002 || Math.abs(px - b.x1) < 0.002) a = -Math.sign(d[0]); else if (Math.abs(py - b.y0) < 0.002 || Math.abs(py - b.y1) < 0.002) e = -Math.sign(d[1]); else f = -Math.sign(d[2]); c = shade(b.c, a, e, f, px, py, pz); }
      for (let e = 0; e < 3; e++) { const v = c[e] / N; c0[o + e] += v; cx[o + e] += v * d[0] * 3; cy[o + e] += v * d[1] * 3; cz[o + e] += v * d[2] * 3; }
    }
  }
  // cells inside solids borrow from their open neighbours so walls don't pick up black
  for (let pass = 0; pass < 2; pass++) { const flag = c0.slice(); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = ((k * ny + j) * nx + i) * 4; if (flag[o + 3] >= 0) continue; let w = 0; const s = new Float32Array(12); for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const u = i + a, v = j + b, t = k + c; if (u < 0 || v < 0 || t < 0 || u >= nx || v >= ny || t >= nz) continue; const q = ((t * ny + v) * nx + u) * 4; if (flag[q + 3] < 0) continue; w++; for (let e = 0; e < 3; e++) { s[e] += c0[q + e]; s[3 + e] += cx[q + e]; s[6 + e] += cy[q + e]; s[9 + e] += cz[q + e]; } } if (w) { for (let e = 0; e < 3; e++) { c0[o + e] = s[e] / w; cx[o + e] = s[3 + e] / w; cy[o + e] = s[6 + e] / w; cz[o + e] = s[9 + e] / w; } c0[o + 3] = 0; } } }
  const tx = (f) => { const h = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) h[i] = THREE.DataUtils.toHalfFloat(Math.max(-1000, Math.min(1000, f[i]))); const t = new THREE.Data3DTexture(h, nx, ny, nz); t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  G.gi0.value = tx(c0); G.giX.value = tx(cx); G.giY.value = tx(cy); G.giZ.value = tx(cz); G.giMin.value.set(x0, 0, z0); G.giSize.value.set(W, H, D);
  const op = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const { d, s } of dirs) { const c = s; for (let e = 0; e < 3; e++) { const v = c[e] / N; op[0][e] += v; for (let a = 0; a < 3; a++) op[a + 1][e] += v * d[a] * 3; } } op.forEach((v, i) => G.open.value[i].set(...v));
}
