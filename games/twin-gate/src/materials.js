// Everything the hall is made of, generated texel by texel. One tile is about four metres on the big surfaces.
import { THREE, mix, smooth, brushed } from '../../../arcade/gfx/kit.js';
import { fbm, noise, cells, rnd, maps, set, to, mul } from './fields.js';
import { lit } from './lit.js';

const S = (t, o) => new THREE.MeshStandardMaterial({ ...t, roughness: 1, ...o });
const streaks = (N, s) => { const a = fbm(N, 26, 3, s, 2), b = fbm(N, 3, 3, s + 9); return a.map((v, i) => smooth(0.54, 0.8, v) * smooth(0.3, 0.7, b[i])); };

export function buildMaterials() {
  // concrete poured against sawn boards: grain, board steps, pour joints, tie holes, lime
  const wall = (() => {
    const N = 1024, big = fbm(N, 5, 5, 2), mid = fbm(N, 6, 4, 2), grain = fbm(N, 3, 3, 7, 110), pit = noise(N, 64, 8), lime = fbm(N, 9, 4, 51, 3), rst = fbm(N, 30, 3, 25, 2), rs2 = noise(N, 4, 31), run = streaks(N, 14), fine = noise(N, 300, 3), E = new Float32Array(N * N), Hl = new Float32Array(N * N), Fd = new Float32Array(N * N), St = new Float32Array(N * N);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const u = (x + 0.5) / N, v = (y + 0.5) / N, p = (u * 2) % 1, q = (v * 2) % 1; let h = 9; for (const a of [0.2, 0.8]) for (const b of [0.3, 0.8]) h = Math.min(h, Math.hypot(p - a, q - b)); const k = v * 26, j = Math.floor(k), f = k - j; E[i] = Math.min(p, 1 - p, q, 1 - q); Hl[i] = h; Fd[i] = Math.min(f, 1 - f); St[i] = rnd(Math.floor(u * 2), j, 41); }
    return maps({ size: N, bump: 1.7,
      height: (i) => 0.5 + (St[i] - 0.5) * 0.09 + (grain[i] - 0.5) * 0.1 + (mid[i] - 0.5) * 0.12 + (fine[i] - 0.5) * 0.02 - (1 - smooth(0, 0.09, Fd[i])) * 0.07 - (1 - smooth(0.004, 0.011, E[i])) * 0.25 - (1 - smooth(0.02, 0.027, Hl[i])) * 0.35 - smooth(0.84, 0.92, pit[i]) * 0.08,
      color: (i, u, v, c) => { set(c, [0.36, 0.35, 0.325], [0.57, 0.55, 0.51], smooth(0.3, 0.7, big[i]) * 0.62 + St[i] * 0.26 + grain[i] * 0.2); to(c, [0.68, 0.66, 0.61], smooth(0.6, 0.78, lime[i]) * 0.35); to(c, [0.33, 0.19, 0.09], smooth(0.64, 0.84, rst[i]) * 0.4 * smooth(0.5, 0.7, rs2[i])); mul(c, mix(0.32, 1, smooth(0.003, 0.012, E[i]) * smooth(0.016, 0.027, Hl[i]) * mix(0.75, 1, smooth(0, 0.07, Fd[i])))); },
      rough: (i) => 0.92 - run[i] * 0.25 });
  })();
  // trowelled floor with a hardened skin, hairline cracks and old oil
  const floor = (() => {
    const N = 512, c4 = cells(N, 4, 21), a = fbm(N, 6, 5, 7), b = fbm(N, 5, 6, 9), oil = fbm(N, 3, 5, 33), rst = fbm(N, 8, 4, 61), w = noise(N, 40, 3), f = noise(N, 200, 4), crack = c4.edge.map((e, i) => smooth(0, 0.014, e + (w[i] - 0.35) * 0.05));
    return maps({ size: N, bump: 0.55, height: (i, u, v) => 0.5 + (a[i] - 0.5) * 0.5 + f[i] * 0.05 - (1 - crack[i]) * 0.16 - (Math.min(u, 1 - u, v, 1 - v) < 0.003 ? 0.3 : 0),
      color: (i, u, v, c) => { set(c, [0.3, 0.29, 0.27], [0.52, 0.5, 0.46], smooth(0.25, 0.75, b[i])); to(c, [0.13, 0.125, 0.115], smooth(0.56, 0.74, oil[i]) * 0.65); to(c, [0.42, 0.29, 0.17], smooth(0.68, 0.83, rst[i]) * 0.35); mul(c, mix(0.5, 1, crack[i])); }, rough: (i) => 0.74 - b[i] * 0.25 });
  })();
  const copperT = (() => {
    const N = 512, t = fbm(N, 4, 5, 3), o = fbm(N, 11, 5, 17), g = fbm(N, 9, 3, 5), scr = noise(N, 6, 9, 170), v2 = fbm(N, 14, 5, 31, 5), f = noise(N, 90, 6);
    return maps({ size: N, bump: 0.35, height: (i) => 0.5 + (g[i] - 0.5) * 0.5 + f[i] * 0.05, color: (i, u, v, c) => { set(c, [0.66, 0.31, 0.17], [0.95, 0.56, 0.35], smooth(0.3, 0.7, t[i])); to(c, [0.2, 0.1, 0.075], smooth(0.52, 0.78, o[i]) * 0.6); to(c, [0.95, 0.66, 0.46], smooth(0.8, 0.9, scr[i]) * 0.3); to(c, [0.2, 0.46, 0.38], smooth(0.6, 0.72, v2[i]) * 0.8); }, rough: (i) => 0.3 + o[i] * 0.24 + smooth(0.6, 0.72, v2[i]) * 0.4 });
  })();
  const paint = (base, seed, wear = 0.3, N = 512) => {
    const ch = fbm(N, 9, 6, seed), sh = fbm(N, 5, 4, seed + 5), dent = fbm(N, 5, 3, seed + 3), run = streaks(N, seed + 6), rr = noise(N, 90, seed + 8), gl = fbm(N, 12, 3, seed), chip = ch.map((v) => smooth(0.67 - wear * 0.12, 0.7 - wear * 0.1, v));
    return S(maps({ size: N, bump: 0.7, height: (i) => 0.5 - chip[i] * 0.1 + dent[i] * 0.12, color: (i, u, v, c) => { const k = 0.8 + 0.4 * sh[i]; c[0] = base[0] * k; c[1] = base[1] * k; c[2] = base[2] * k; to(c, [0.05, 0.045, 0.035], run[i] * 0.7); const q = [0, 0, 0]; set(q, [0.14, 0.06, 0.03], [0.36, 0.17, 0.08], rr[i]); to(c, q, chip[i]); }, rough: (i) => 0.34 + chip[i] * 0.5 + gl[i] * 0.2 }), { metalness: 0.12 });
  };
  const tile = (() => {
    const N = 512, w = fbm(N, 8, 2, 3), g = fbm(N, 20, 3, 4), r = fbm(N, 10, 3, 8), cell = (u, v) => { const row = Math.floor(v * 12), q = u * 6 + (row % 2) * 0.5; return [row, Math.floor(q) % 6, q % 1, (v * 12) % 1]; };
    return maps({ size: N, bump: 1.1, height: (i, u, v) => { const [row, c, a, b] = cell(u, v); return smooth(0.02, 0.12, Math.min(a * 2, (1 - a) * 2, b, 1 - b)) * 0.5 + (rnd(c, row, 5) - 0.5) * 0.06 + w[i] * 0.08; },
      color: (i, u, v, o, h) => { const [row, c] = cell(u, v), t = [0, 0, 0]; set(t, [0.14, 0.27, 0.215], [0.25, 0.42, 0.34], rnd(c, row, 9) * 0.8 + g[i] * 0.3); set(o, [0.2, 0.19, 0.17], t, smooth(0.05, 0.25, h)); }, rough: (i, u, v, h) => mix(0.85, 0.16 + r[i] * 0.2, smooth(0.05, 0.25, h)) });
  })();
  const wood = (() => { const N = 256, g = fbm(N, 18, 3, 3, 1); return maps({ size: N, bump: 0.6, height: (i) => g[i], color: (i, u, v, c) => set(c, [0.14, 0.07, 0.035], [0.36, 0.2, 0.1], g[i]), rough: () => 0.5 }); })();
  const mossT = (() => { const N = 256, c1 = cells(N, 26, 3), f = fbm(N, 9, 5, 4), n = noise(N, 60, 2); return maps({ size: N, bump: 2.4, height: (i) => c1.d[i] * 0.4 + f[i] * 0.6, color: (i, u, v, c, h) => set(c, [0.03, 0.05, 0.012], [0.17, 0.24, 0.055], h * 0.9 + n[i] * 0.3), rough: () => 0.97 }); })();
  const M = {
    wall: S(wall), roof: S(wall, { color: 0xa9a69c }), bed: S(wall, { color: 0x4b5a50 }), floor: S(floor), upper: S(floor, { color: 0xc6c1b4 }),
    copper: S(copperT, { metalness: 0.7 }), green: paint([0.17, 0.33, 0.25], 1), dark: paint([0.085, 0.09, 0.09], 3, 0.1, 256), cream: paint([0.55, 0.51, 0.4], 6, 0.35, 256), rust: paint([0.22, 0.115, 0.065], 5, 1.1, 256), red: paint([0.42, 0.06, 0.04], 9, 0.2, 256),
    steel: brushed({ color: 0x8b8f92, rough: 0.34 }), brass: brushed({ color: 0xc9964a, rough: 0.26, seed: 4 }), tile: S(tile), slate: new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.32 }), rubber: new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.75 }),
    wood: S(wood),
    moss: S(mossT)
  };
  // things that travel through gates keep their own copies, which are never cut away inside an opening
  M.loose = {}; for (const k of ['red', 'brass', 'dark', 'steel']) { M.loose[k] = lit(new THREE.MeshStandardMaterial().copy(M[k]), { weather: 2, hole: false }); }
  for (const k of ['wall', 'bed', 'upper', 'floor']) lit(M[k], { weather: 1 }); lit(M.roof, { weather: 1, moss: 0 });
  for (const k of ['green', 'dark', 'cream', 'rust', 'red', 'steel', 'brass', 'tile', 'wood']) lit(M[k], { weather: 2 });
  for (const k of ['copper', 'slate', 'rubber', 'moss']) lit(M[k]);
  for (const m of [...Object.values(M), ...Object.values(M.loose)]) if (m.isMaterial) m.shadowSide = THREE.FrontSide;
  return M;
}

// Wired, frosted glass: bright where the sun is behind it, dirty at the edges, a few panes replaced or missing.
export function paneMaterial(U, color, power) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(...color).multiplyScalar(power) }, uClip: U.uClip },
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; varying vec2 vUv; uniform vec3 c; uniform vec4 uClip; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main(){ if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard; vec2 id = floor(vUv), f = fract(vUv), e = min(f, 1.0 - f); float r = h(id + floor(vW.xz * 0.2)); vec2 p = vec2(vW.x + vW.z, vW.y);
        float dirt = smoothstep(0.0, 0.32, min(e.x, e.y) + 0.16 * n(p * 7.0)) * (0.6 + 0.4 * n(p * 2.3)) * (0.72 + 0.28 * n(vec2(p.x * 11.0, p.y * 0.7)));
        vec3 k = c * mix(0.18, 1.0, dirt) * (0.62 + 0.5 * r); if (r > 0.86) k *= vec3(0.4, 0.62, 0.52); if (r < 0.05) k *= 1.5; k *= 0.94 + 0.06 * step(0.12, fract(p.x * 14.0)) * step(0.12, fract(p.y * 14.0)); gl_FragColor = vec4(k, 1.0); }` });
}
