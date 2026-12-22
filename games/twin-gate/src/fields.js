// Tileable noise worked out a whole texture at a time. Row by row interpolation makes an octave cost about a
// millisecond, so every surface in the hall is ready in well under a second.
import { THREE, clamp } from '../../../arcade/gfx/kit.js';

const R = new Float32Array(65536); { let s = 90210; for (let i = 0; i < 65536; i++) { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; R[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }
const at = (x, y, s) => R[(x * 374761 + y * 668265 + s * 9277) & 65535];
// fbm over an N x N tile: f by fy lattice cells, oct octaves
export function fbm(N, f, oct = 5, s = 0, fy = f) {
  const out = new Float32Array(N * N), x0 = new Uint16Array(N), x1 = new Uint16Array(N), wx = new Float32Array(N); let amp = 0.5, sum = 0;
  for (let o = 0; o < oct; o++, f *= 2, fy *= 2, amp *= 0.5) {
    if (f > N && fy > N) break; sum += amp; const row = new Float32Array(f), seed = s + o;
    for (let x = 0; x < N; x++) { const p = (x + 0.5) / N * f, i = Math.floor(p), a = p - i; x0[x] = i % f; x1[x] = (i + 1) % f; wx[x] = a * a * (3 - 2 * a); }
    for (let y = 0; y < N; y++) { const p = (y + 0.5) / N * fy, j = Math.floor(p); let b = p - j; b = b * b * (3 - 2 * b); const y0 = j % fy, y1 = (j + 1) % fy; for (let i = 0; i < f; i++) { const q = at(i, y0, seed); row[i] = q + (at(i, y1, seed) - q) * b; } for (let x = 0, k = y * N; x < N; x++, k++) { const q = row[x0[x]]; out[k] += amp * (q + (row[x1[x]] - q) * wx[x]); } }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
export const noise = (N, f, s = 0, fy = f) => fbm(N, f, 1, s, fy);
// cell borders: edge is 0 on a crack, d is the distance to the nearest centre, id is constant inside a cell
export function cells(N, f, s = 0) {
  const edge = new Float32Array(N * N), d = new Float32Array(N * N), id = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = (x + 0.5) / N * f, py = (y + 0.5) / N * f, i0 = Math.floor(px), j0 = Math.floor(py); let a = 9, b = 9, q = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = (i0 + i + f) % f, cy = (j0 + j + f) % f, dx = i0 + i + at(cx, cy, s) - px, dy = j0 + j + at(cx, cy, s + 7) - py, e = dx * dx + dy * dy; if (e < a) { b = a; a = e; q = at(cx, cy, s + 13); } else if (e < b) b = e; }
    const k = y * N + x; a = Math.sqrt(a); edge[k] = Math.sqrt(b) - a; d[k] = a; id[k] = q;
  }
  return { edge, d, id };
}
export const rnd = (x, y, s = 0) => at(x, y, s);
// height(i, u, v), color(i, u, v, out), rough(i, u, v) -> { normalMap, map, roughnessMap }
export function maps({ size: N = 512, height, color, rough, bump = 1, aniso = 8 }) {
  const H = new Float32Array(N * N), out = {}, k = bump * N / 128; for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) H[i] = height(i, (x + 0.5) / N, (y + 0.5) / N);
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const n = new Uint8Array(N * N * 4); for (let y = 0, i = 0; y < N; y++) { const up = ((y + 1) % N) * N, dn = ((y + N - 1) % N) * N, r = y * N; for (let x = 0; x < N; x++, i += 4) { const dx = (H[r + (x + 1) % N] - H[r + (x + N - 1) % N]) * k, dy = (H[up + x] - H[dn + x]) * k, l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1); n[i] = 127.5 - dx * l; n[i + 1] = 127.5 - dy * l; n[i + 2] = 127.5 + l; n[i + 3] = 255; } } out.normalMap = tex(n);
  if (color) { const d = new Uint8Array(N * N * 4), c = [0, 0, 0]; for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { color(i, (x + 0.5) / N, (y + 0.5) / N, c, H[i]); const q = i * 4; d[q] = clamp(c[0]) * 255; d[q + 1] = clamp(c[1]) * 255; d[q + 2] = clamp(c[2]) * 255; d[q + 3] = 255; } out.map = tex(d, true); }
  if (rough) { const d = new Uint8Array(N * N * 4); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const q = i * 4; d[q] = d[q + 1] = d[q + 2] = clamp(rough(i, (x + 0.5) / N, (y + 0.5) / N, H[i])) * 255; d[q + 3] = 255; } out.roughnessMap = tex(d); }
  return out;
}
// colour helpers that write in place
export const set = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
export const to = (o, b, t) => { o[0] += (b[0] - o[0]) * t; o[1] += (b[1] - o[1]) * t; o[2] += (b[2] - o[2]) * t; };
export const mul = (o, k) => { o[0] *= k; o[1] *= k; o[2] *= k; };
