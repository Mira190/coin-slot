// Organic shapes: blend simple solids in a distance field, then pull one smooth skin over them (surface nets).
import { noise } from '../../../arcade/gfx/kit.js';
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const cone = (A, B, ra, rb) => { const [ax, ay, az] = A, bx = B[0] - ax, by = B[1] - ay, bz = B[2] - az, l = bx * bx + by * by + bz * bz; return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / l)), dx = px - bx * t, dy = py - by * t, dz = pz - bz * t; return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t); }; };
export const ball = (c, r) => { const [a, b, d] = r, m = Math.min(a, b, d); return (x, y, z) => { const u = (x - c[0]) / a, v = (y - c[1]) / b, w = (z - c[2]) / d, k = Math.sqrt(u * u + v * v + w * w), g = Math.sqrt((u / a) ** 2 + (v / b) ** 2 + (w / d) ** 2); return k < 0.01 ? -m : k * (k - 1) / g; }; };
export const brick = (c, h, r) => (x, y, z) => { const u = Math.abs(x - c[0]) - h[0] + r, v = Math.abs(y - c[1]) - h[1] + r, w = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(u, 0), Math.max(v, 0), Math.max(w, 0)) + Math.min(Math.max(u, v, w), 0) - r; };
export const blend = (list, k) => (x, y, z) => { let d = 9; for (const f of list) d = d > 8 ? f(x, y, z) : smin(d, f(x, y, z), k); return d; };
export const n3 = (x, y, z, f, s = 0) => (noise(x + z * 0.31 + 40.3, y + z * 0.17 + 40.7, f, s) + noise(z - x * 0.23 + 40.1, y - x * 0.19 + 40.9, f, s + 5)) - 1;

// returns { p, n, i } for the zero surface of f inside [lo, hi], cells of size h
export function skin(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1, D = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
  // skip far cells: the field is a distance, so a far sample clears its neighbours along x
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) { const v = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h), o = at(i, j, k); D[o] = v; let s = Math.floor((Math.abs(v) - h * 2) / h * 0.6); i++; while (s-- > 0 && i < nx) D[at(i++, j, k)] = v; }
  const id = new Int32Array(nx * ny * nz).fill(-1), p = [], n = [], ix = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [D[at(i, j, k)], D[at(i + 1, j, k)], D[at(i, j + 1, k)], D[at(i + 1, j + 1, k)], D[at(i, j, k + 1)], D[at(i + 1, j, k + 1)], D[at(i, j + 1, k + 1)], D[at(i + 1, j + 1, k + 1)]]; let m = 0; for (let q = 0; q < 8; q++) if (c[q] < 0) m |= 1 << q; if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, w = 0; for (const [a, b] of ED) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++; }
    const X = lo[0] + (i + x / w) * h, Y = lo[1] + (j + y / w) * h, Z = lo[2] + (k + z / w) * h, e = h * 1.1, gx = f(X + e, Y, Z) - f(X - e, Y, Z), gy = f(X, Y + e, Z) - f(X, Y - e, Z), gz = f(X, Y, Z + e) - f(X, Y, Z - e), l = Math.hypot(gx, gy, gz) || 1; id[at(i, j, k)] = p.length / 3; p.push(X, Y, Z); n.push(gx / l, gy / l, gz / l);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const a = D[at(i, j, k)] < 0; for (const [di, dj, dk, q] of AX) { if (a === D[at(i + di, j + dj, k + dk)] < 0) continue; const v = q.map(([s, t, u]) => id[at(i - s, j - t, k - u)]); if (v.some((e) => e < 0)) continue; a ? ix.push(v[0], v[1], v[2], v[0], v[2], v[3]) : ix.push(v[0], v[2], v[1], v[0], v[3], v[2]); } }
  return { p, n, i: ix };
}
const ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const AX = [[1, 0, 0, [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]].map(([a, b, c]) => [a, b, c])], [0, 1, 0, [[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]]], [0, 0, 1, [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]]];
