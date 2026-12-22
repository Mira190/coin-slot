// The circuit as pure data: a closed spline sampled every metre, with the racing line, barrier offsets and
// curvature that physics, rivals and the scenery all read. Forward is (sin h, cos h); lat > 0 is the right side.
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrapA = (a) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };
export const HW = 4.6;                                   // half the asphalt width, metres
export const LAPS = 3;

// [x east, z south, y] control points. West is the sea; the first point is the start line.
const P = [
  [-80, 60, 15], [-82, 28, 15], [-74, -2, 15.2], [-56, -26, 15.6], [-53, -54, 16], [-67, -84, 16.2], [-68, -118, 16.2],
  [-46, -143, 16.4], [-14, -147, 17], [16, -138, 18], [31, -115, 19], [22, -90, 19.8], [-4, -80, 20.4], [-19, -61, 21], [-8, -42, 21.5], [18, -41, 22],
  [42, -28, 22.2], [48, -2, 22], [32, 16, 21.6], [4, 16, 21], [-14, 30, 20.4], [-8, 50, 19.8], [18, 56, 19.2], [38, 72, 18.6], [40, 100, 17.6], [20, 120, 16.8], [-12, 122, 16.2], [-44, 124, 15.6], [-70, 108, 15.1], [-78, 86, 15]
];

export function buildTrack() {
  const M = P.length, raw = [];
  for (let i = 0; i < M; i++) {
    const p = [P[(i + M - 1) % M], P[i], P[(i + 1) % M], P[(i + 2) % M]];
    for (let s = 0; s < 40; s++) { const t = s / 40, q = [0, 0, 0]; for (let k = 0; k < 3; k++) q[k] = 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t * t * t); raw.push(q); }
  }
  let len = 0; const at = [0]; for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); at.push(len); }
  const N = Math.round(len), F = () => new Float32Array(N), T = { N, len: N, x: F(), y: F(), z: F(), tx: F(), tz: F(), nx: F(), nz: F(), h: F(), k: F(), line: F(), v: F(), wl: F(), wr: F() };
  let j = 0; for (let i = 0; i < N; i++) { const s = i / N * len; while (at[j + 1] < s) j++; const a = raw[j], b = raw[(j + 1) % raw.length], t = (s - at[j]) / (at[j + 1] - at[j]); T.x[i] = mix(a[0], b[0], t); T.z[i] = mix(a[1], b[1], t); T.y[i] = mix(a[2], b[2], t); }
  const blur = (A, r, n) => { for (let q = 0; q < n; q++) { const o = A.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let d = -r; d <= r; d++) s += o[(i + d + N) % N]; A[i] = s / (2 * r + 1); } } };
  blur(T.x, 3, 3); blur(T.z, 3, 3); blur(T.y, 8, 2);
  for (let i = 0; i < N; i++) { const a = (i + 1) % N, b = (i + N - 1) % N; let dx = T.x[a] - T.x[b], dz = T.z[a] - T.z[b]; const l = Math.hypot(dx, dz); dx /= l; dz /= l; T.tx[i] = dx; T.tz[i] = dz; T.nx[i] = -dz; T.nz[i] = dx; T.h[i] = Math.atan2(dx, dz); }
  for (let i = 0; i < N; i++) T.k[i] = -wrapA(T.h[(i + 2) % N] - T.h[(i + N - 2) % N]) / 4;        // > 0 bends right
  blur(T.k, 2, 2);
  // racing line: straighten an elastic band inside the road
  for (let q = 0; q < 1400; q++) { const st = q < 700 ? 8 : 3; for (let i = 0; i < N; i++) { const a = (i + st) % N, b = (i + N - st) % N; const X = (T.x[a] + T.nx[a] * T.line[a] + T.x[b] + T.nx[b] * T.line[b]) / 2, Z = (T.z[a] + T.nz[a] * T.line[a] + T.z[b] + T.nz[b] * T.line[b]) / 2; T.line[i] = clamp(mix(T.line[i], (X - T.x[i]) * T.nx[i] + (Z - T.z[i]) * T.nz[i], 0.5), -HW + 1.1, HW - 1.1); } }
  blur(T.line, 4, 1);
  // speed a tidy driver can carry along that line, then brought back over the braking distance
  for (let i = 0; i < N; i++) { const p = (o) => { const n = (i + o + N) % N; return [T.x[n] + T.nx[n] * T.line[n], T.z[n] + T.nz[n] * T.line[n]]; }, a = p(-5), b = p(0), c = p(5), h1 = Math.atan2(b[0] - a[0], b[1] - a[1]), h2 = Math.atan2(c[0] - b[0], c[1] - b[1]), k = Math.abs(wrapA(h2 - h1)) / Math.hypot(c[0] - a[0], c[1] - a[1]) * 2; T.v[i] = Math.min(60, 1.17 / Math.max(k, 0.005)); }
  for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) { const n = T.v[(i + 1) % N]; T.v[i] = Math.min(T.v[i], Math.sqrt(n * n + 2 * 13)); }
  // barriers: verge width beyond the asphalt, wider on the outside of the slow corners
  for (let i = 0; i < N; i++) { T.wl[i] = 1.1; T.wr[i] = 1.2; if (T.k[i] > 0.035) T.wl[i] = 2.6; if (T.k[i] < -0.035) T.wr[i] = 2.6; }
  // the rock gallery is walled close on both sides
  const near = (x, z) => { let b = 0, d = 1e9; for (let i = 0; i < N; i++) { const q = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; };
  T.near = near; T.gal = [near(-66, -80), near(-48, -141)]; T.gate = near(22, 58);
  for (let i = T.gal[0] - 10; i <= T.gal[1] + 10; i++) { T.wl[i] = 1; T.wr[i] = 1; } for (let i = T.gate - 14; i < T.gate + 14; i++) T.wl[i] = T.wr[i] = 0.9;
  blur(T.wl, 5, 2); blur(T.wr, 5, 2);
  return T;
}
// nearest sample to (x, z), searched around a hint
export function locate(T, x, z, hint, r = 8) { let b = hint, d = 1e9; for (let o = -r; o <= r; o++) { const i = (hint + o + T.N) % T.N, q = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return b; }
// smooth position on the road surface at distance s, offset lat
export function onRoad(T, s, lat = 0) { s = ((s % T.N) + T.N) % T.N; const i = Math.floor(s), j = (i + 1) % T.N, f = s - i, nx = mix(T.nx[i], T.nx[j], f), nz = mix(T.nz[i], T.nz[j], f); return { x: mix(T.x[i], T.x[j], f) + nx * lat, y: mix(T.y[i], T.y[j], f), z: mix(T.z[i], T.z[j], f) + nz * lat, h: T.h[i] + wrapA(T.h[j] - T.h[i]) * f, nx, nz }; }
