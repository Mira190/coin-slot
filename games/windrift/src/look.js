// Light, air and surfaces: the low sun, sky, haze, shader patches shared by every material, and the generated
// texture sets. Everything is in metres and linear light.
import { THREE, noise, fbm, cells } from '../../../arcade/gfx/kit.js';
import { clamp, mix, smooth } from './track.js';

export const SUN = new THREE.Vector3(-0.53, 0.29, -0.8).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.66, 0.36), SUN_POWER = 6.2;
export const G = { time: { value: 0 }, sunDir: { value: SUN }, sunCol: { value: SUN_COLOR.clone().multiplyScalar(SUN_POWER) }, dark: { value: 0 } };
const v3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;

// ---- haze that glows toward the sun; the moving cars' shadow map multiplies the baked sun shadow ----
const SC = THREE.ShaderChunk;
export const AIR = `vec3 airColor(vec3 d){ float m = max(dot(d, ${v3(SUN)}), 0.0); return mix(vec3(0.42, 0.5, 0.62), vec3(0.98, 0.66, 0.4), 0.2 + 0.8 * pow(m, 2.0)) * 0.72 + vec3(1.9, 0.95, 0.36) * pow(m, 9.0) * 0.26; }`;
SC.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogP;\n#endif';
SC.fog_vertex = '#ifdef USE_FOG\n vFogP = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
SC.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogP;\n ${AIR}\n#endif`;
SC.fog_fragment = `#ifdef USE_FOG\n { float fd = length(vFogP); vec3 fv = vFogP / max(fd, 1e-3); float hy = cameraPosition.y + vFogP.y * 0.5;
   float k = 1.0 - exp(-fd * fogDensity * (0.55 + 0.9 * exp(-max(hy, 0.0) * 0.05))); gl_FragColor.rgb = mix(gl_FragColor.rgb, airColor(normalize(vec3(fv.x, max(fv.y, 0.0), fv.z))), k); }\n#endif`;
SC.lights_fragment_begin = SC.lights_fragment_begin.replace('DirectionalLight directionalLight;', `DirectionalLight directionalLight; float carShade = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    if (receiveShadow) carShade = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
  #endif`).replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= carShade;');

export const NOISE_GLSL = `float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }`;

export const SKY_GLSL = `${NOISE_GLSL} ${AIR}
  float sfbm(vec2 p, int n){ float a = 0.5, s = 0.0; for (int i = 0; i < 7; i++) { if (i >= n) break; s += a * vn(p); p = mat2(1.62, 1.18, -1.18, 1.62) * p + 3.7; a *= 0.5; } return s; }
  vec3 skyBase(vec3 v){ float y = max(v.y, 0.0), m = max(dot(v, ${v3(SUN)}), 0.0);
    vec3 zen = vec3(0.085, 0.2, 0.44), mid = vec3(0.36, 0.5, 0.66); vec3 c = mix(mid, zen, pow(smoothstep(0.0, 0.75, y), 0.65));
    c = mix(airColor(normalize(vec3(v.x, 0.0, v.z))), c, smoothstep(-0.02, 0.34, y));
    return c + vec3(1.5, 0.72, 0.26) * pow(m, 7.0) * 0.16 + vec3(2.6, 1.5, 0.62) * pow(m, 90.0) * 0.55; }
  float cloud(vec3 v, float t, int n){ vec2 p = v.xz / (max(v.y, 0.0) + 0.13) * 0.92 + vec2(t * 0.004, 0.0) + vec2(4.1, 1.2); float b = sfbm(p * 0.55, 3); return smoothstep(0.47, 0.74, sfbm(p * 1.25 + b * 1.1, n) * 0.72 + b * 0.4); }
  vec3 skyCloud(vec3 v, float t, int n){ vec3 c = skyBase(v); float d = cloud(v, t, n); if (d > 0.002 && v.y > 0.0) {
    float s = cloud(normalize(v + ${v3(SUN)} * 0.13 + vec3(0.0, 0.02, 0.0)), t, max(n - 2, 2)), m = max(dot(v, ${v3(SUN)}), 0.0);
    vec3 shade = mix(vec3(0.3, 0.31, 0.39), vec3(0.52, 0.42, 0.4), pow(m, 2.0)), lit = mix(vec3(1.0, 0.78, 0.62), vec3(1.9, 1.12, 0.58), pow(m, 5.0));
    vec3 cl = mix(lit, shade, clamp(s * 0.85 + d * 0.28 - 0.1, 0.0, 1.0)) + vec3(2.8, 1.4, 0.5) * pow(m, 18.0) * (1.0 - d) * 0.45;
    c = mix(c, mix(airColor(normalize(vec3(v.x, 0.0, v.z))), cl, smoothstep(0.02, 0.24, v.y)), d * smoothstep(0.015, 0.12, v.y) * 0.94); } return c; }`;

export function skyMaterial(env) {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: G.time },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float time; ${SKY_GLSL}
      void main(){ vec3 v = normalize(d); vec3 c = skyCloud(v, time, 7); float m = dot(v, ${v3(SUN)});
        ${env ? 'if (v.y < 0.0) c = mix(c * 0.55, vec3(0.13, 0.105, 0.08), smoothstep(0.0, -0.12, v.y)); c = min(c, vec3(4.0));' : `c += vec3(34.0, 20.0, 9.0) * smoothstep(0.99965, 0.99988, m) * (1.0 - 0.8 * cloud(v, time, 5));`}
        gl_FragColor = vec4(c, 1.0); }` });
}

// ---------- texture sets ----------
// Two big tileable noise fields are computed once and reused at whole-number scales, so each set costs little.
const FN = 512, FA = new Float32Array(FN * FN), FB = new Float32Array(FN * FN), FW = new Float32Array(FN * FN);
for (let y = 0; y < FN; y++) for (let x = 0; x < FN; x++) { const u = x / FN, v = y / FN, i = y * FN + x; FA[i] = fbm(u, v, 4, 7, 3); FB[i] = fbm(u, v, 5, 6, 40); FW[i] = noise(u, v, 256, 9); }
const smp = (A, u, v, k, kv) => { const x = (u * k - Math.floor(u * k)) * FN, y = (v * kv - Math.floor(v * kv)) * FN, x0 = x | 0, y0 = y | 0, x1 = (x0 + 1) & 511, y1 = (y0 + 1) & 511, a = x - x0, b = y - y0; return (A[y0 * FN + x0] * (1 - a) + A[y0 * FN + x1] * a) * (1 - b) + (A[y1 * FN + x0] * (1 - a) + A[y1 * FN + x1] * a) * b; };
export const fA = (u, v, k = 1, kv = k) => smp(FA, u, v, k, kv), fB = (u, v, k = 1, kv = k) => smp(FB, u, v, k, kv), fW = (u, v, k = 1, kv = k) => smp(FW, u, v, k, kv);
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function dataTex(d, N, srgb, aniso = 8) { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
// f(u, v, o) fills o = [height, r, g, b, rough]; returns the three maps, computed in one pass
export function texSet(N, bump, f, aniso) {
  const H = new Float32Array(N * N), C = new Uint8Array(N * N * 4), R = new Uint8Array(N * N * 4), M = new Uint8Array(N * N * 4), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = i * 4; f((x + 0.5) / N, (y + 0.5) / N, o); H[i] = o[0]; C[j] = clamp(o[1]) * 255; C[j + 1] = clamp(o[2]) * 255; C[j + 2] = clamp(o[3]) * 255; C[j + 3] = 255; R[j] = R[j + 1] = R[j + 2] = clamp(o[4]) * 255; R[j + 3] = 255; }
  const k = bump * N / 128;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = (y * N + x) * 4, dx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * k, dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k, l = 127.5 / Math.hypot(dx, dy, 1); M[j] = 127.5 - dx * l; M[j + 1] = 127.5 - dy * l; M[j + 2] = 127.5 + l; M[j + 3] = clamp(H[y * N + x]) * 255; }
  return { map: dataTex(C, N, true, aniso), normalMap: dataTex(M, N, false, aniso), roughnessMap: dataTex(R, N, false, aniso) };
}
const put = (o, h, c, r) => { o[0] = h; o[1] = c[0]; o[2] = c[1]; o[3] = c[2]; o[4] = r; };

export function surfaces() {
  const S = {};
  S.asphalt = texSet(1024, 0.55, (u, v, o) => { // 3.2 m tile: aggregate of mixed pale stones in dark binder
    const c = cells(u, v, 260, 3), c2 = cells(u, v, 420, 5), big = fA(u, v), st = c.id, top = clamp(1.15 - c.d1 * 1.5), h = 0.42 + top * 0.24 * (0.35 + st) + clamp(1 - c2.d1 * 1.6) * 0.08 + (big - 0.5) * 0.12;
    let k = lerp3([0.2, 0.2, 0.2], [0.47, 0.46, 0.44], clamp(st * st * 0.8 * top + c2.id * 0.22 + (big - 0.4) * 0.5)); if (st > 0.965 && top > 0.35) k = lerp3(k, [0.68, 0.66, 0.6], 0.7); put(o, h, k, 0.9 - top * 0.16 - big * 0.1); }, 16);
  S.rock = texSet(512, 1.7, (u, v, o) => { // 7 m tile: bedded limestone with fractures
    const w = (fB(u, v) - 0.5) * 0.22, a = fA(u, v), bed = fA(u, v + w, 1, 3), fr = Math.abs(fB(u + w, v, 2) * 2 - 1), cr = 1 - smooth(0.0, 0.055, Math.abs(fA(u + w * 0.6, v, 2, 1) - 0.5)), fine = fB(u, v, 5);
    const h = bed * 0.34 + a * 0.4 + fr * 0.2 + fine * 0.24 - cr * 0.07; let c = lerp3([0.42, 0.37, 0.3], [0.82, 0.76, 0.66], smooth(0.3, 0.75, h * 0.75 + fine * 0.2)); c = lerp3(c, [0.62, 0.46, 0.31], smooth(0.55, 0.72, fB(u, v, 1, 2)) * 0.4); c = lerp3(c, [0.24, 0.215, 0.18], cr * 0.32 + smooth(0.58, 0.74, fA(u, v, 3, 1)) * 0.25); put(o, h, c, 0.88 - fine * 0.12); });
  S.ground = texSet(512, 1.5, (u, v, o) => { // 3 m tile: dry straw, thin green, pebbled earth
    const a = fA(u, v), b = fB(u, v, 2), s = fW(u + a * 0.1, v, 1, 0.5) * 0.5 + fW(u, v + b * 0.1, 2, 1) * 0.5, p = cells(u, v, 46, 8), peb = p.id > 0.86 ? clamp(1 - p.d1 * (1.7 + p.id * 2 - 1.6)) : 0, gr = smooth(0.42, 0.6, a);
    let c = lerp3([0.36, 0.27, 0.17], [0.52, 0.41, 0.27], b); c = lerp3(c, lerp3([0.42, 0.37, 0.18], [0.76, 0.65, 0.38], s), 0.25 + gr * 0.7); c = lerp3(c, [0.27, 0.31, 0.13], smooth(0.52, 0.66, b) * 0.6 * gr); if (peb > 0.1) c = lerp3(c, [0.56, 0.5, 0.42], smooth(0.1, 0.3, peb) * 0.5); put(o, 0.3 + b * 0.25 + s * 0.22 * gr + peb * 0.3, c, 0.95 - peb * 0.2); });
  const h1 = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return q - Math.floor(q); };
  // rough courses of broken stone: rows wander, lengths vary, some rows hold two thin stones
  const stones = (u, v) => { const wv = v * 9 + (fA(u, v) - 0.5) * 1.5 + (fB(u, v, 2) - 0.5) * 0.35, row = Math.floor(wv), rr = ((row % 9) + 9) % 9, n = 4 + Math.floor(h1(rr, 5) * 4), x = u * n + h1(rr, 2) + (fB(u, v, 2) - 0.5) * 0.35, cx = Math.floor(x), col = ((cx % n) + n) % n, cut = h1(rr, col + 30), fx = x - cx; let fy = wv - row, id = h1(rr + 3, col + 7), sc = 1; if (cut > 0.72) { const k = 0.35 + h1(col, rr) * 0.3; if (fy < k) { fy /= k; sc = k; id = h1(rr + 11, col + 2); } else { fy = (fy - k) / (1 - k); sc = 1 - k; } } const ax = Math.min(fx, 1 - fx) * 9 / n * 1.1, ay = Math.min(fy, 1 - fy) * sc, rd = 0.2, q = Math.hypot(Math.max(0, rd - ax), Math.max(0, rd - ay)), e = rd - q + (fB(u, v, 6) - 0.5) * 0.09; return [smooth(0.0, 0.07, e), id, smooth(0, 0.2, e)]; };
  S.dry = texSet(512, 4, (u, v, o) => { // 1.8 m tile: dry-stone wall
    const vv = v * 1, [e, id, d] = stones(u + (fA(u, v) - 0.5) * 0.02, vv, 8, 6), f = fA(u, v, 3), l = fB(u, v, 2); let c = lerp3([0.38, 0.35, 0.3], [0.78, 0.73, 0.65], id * 0.75 + f * 0.4); c = lerp3(c, [0.62, 0.45, 0.28], id > 0.75 ? 0.35 : 0); c = lerp3(c, [0.68, 0.68, 0.6], smooth(0.58, 0.68, l) * 0.55); c = lerp3(c, [0.3, 0.31, 0.2], smooth(0.62, 0.74, fB(u, v, 1)) * 0.4); c = lerp3([0.24, 0.205, 0.16], c, e); put(o, e * (0.4 + id * 0.36) + f * 0.2 + d * 0.14, c, 0.93); });
  S.ashlar = texSet(512, 2.2, (u, v, o) => { // 2.4 m tile: coursed masonry, 8 rows
    const hh = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return q - Math.floor(q); }, row = Math.floor(v * 8), sh = hh(row, 3) * 0.8, n = 3 + (hh(row, 9) > 0.5 ? 1 : 0), x = u * n + sh + (row % 2) * 0.5, col = ((Math.floor(x) % n) + n) % n, fx = x - Math.floor(x), fy = v * 8 - row, wob = (fB(u, v, 4) - 0.5) * 0.09, e = Math.min(Math.min(fx, 1 - fx) * 2.0, Math.min(fy, 1 - fy)) + wob, m = smooth(0.02, 0.11, e), id = hh(row + 1, col + 1), a = fA(u, v, 2), p = fB(u, v, 7);
    let c = lerp3([0.44, 0.38, 0.3], [0.8, 0.72, 0.59], id * 0.75 + a * 0.35); c = lerp3(c, [0.36, 0.33, 0.27], smooth(0.55, 0.75, fA(u, v, 2, 1)) * 0.5); c = lerp3([0.5, 0.45, 0.37], c, m); put(o, m * 0.6 + a * 0.22 + p * 0.2 - (p > 0.66 ? 0.12 : 0) + id * 0.1, c, 0.9 - m * 0.05); });
  S.stucco = texSet(512, 1.3, (u, v, o) => { // 4 m tile: lime plaster, near-white so houses can be tinted
    const a = fA(u, v), b = fB(u, v, 3), st = smooth(0.5, 0.78, fA(u, v, 5, 1)) * smooth(0.35, 0.7, fB(u, v)), cr = 1 - smooth(0, 0.012, Math.abs(fB(u, v, 1) - 0.52)), ch = smooth(0.7, 0.72, fA(u + 0.3, v, 1) + (fB(u, v, 4) - 0.5) * 0.12); let c = lerp3([0.78, 0.75, 0.7], [0.97, 0.95, 0.91], a * 0.8 + b * 0.25); c = lerp3(c, [0.5, 0.45, 0.38], st * 0.45); c = lerp3(c, [0.4, 0.36, 0.3], cr * 0.35); c = lerp3(c, [0.66, 0.55, 0.42], ch * 0.85); put(o, 0.5 + a * 0.22 + b * 0.22 + fW(u, v, 1) * 0.07 - cr * 0.1 - ch * 0.12, c, 0.94); });
  S.clay = texSet(256, 1.5, (u, v, o) => { const a = fA(u, v), b = fB(u, v, 3); let c = lerp3([0.44, 0.2, 0.11], [0.74, 0.42, 0.25], a * 0.7 + b * 0.4); c = lerp3(c, [0.55, 0.53, 0.42], smooth(0.56, 0.68, b) * 0.5); c = lerp3(c, [0.17, 0.13, 0.1], smooth(0.6, 0.8, fA(u, v, 2)) * 0.5); put(o, a * 0.4 + b * 0.4, c, 0.86); });
  S.bark = texSet(256, 3.5, (u, v, o) => { const w = fA(u, v), r = cells(u + (w - 0.5) * 0.1, v * 0.5 + 0.001, 6, 2), e = smooth(0.0, 0.16, r.edge), b = fB(u, v, 4, 2); put(o, e * 0.4 + b * 0.4, lerp3([0.2, 0.14, 0.1], lerp3([0.33, 0.22, 0.15], [0.55, 0.4, 0.29], b), e), 0.95); });
  S.metal = texSet(256, 0.9, (u, v, o) => { // galvanised steel, dulled and rust-streaked
    const a = fA(u, v), b = fB(u, v, 2), sp = cells(u, v, 22, 4).id, ru = smooth(0.6, 0.72, a + (b - 0.5) * 0.35), st = smooth(0.56, 0.8, fA(u, v, 7, 1)); let c = lerp3([0.5, 0.51, 0.51], [0.72, 0.73, 0.72], sp * 0.5 + b * 0.5); c = lerp3(c, [0.42, 0.33, 0.25], st * 0.5); c = lerp3(c, lerp3([0.24, 0.1, 0.045], [0.48, 0.25, 0.12], b), ru); put(o, 0.5 + a * 0.1 - ru * 0.1 + b * 0.05, c, 0.42 + sp * 0.1 + st * 0.2 + ru * 0.4); });
  S.paint = texSet(256, 1.2, (u, v, o) => { // chalky painted concrete or timber, tint with color
    const a = fA(u, v), b = fB(u, v, 3), ch = smooth(0.665, 0.69, b * 0.65 + a * 0.4); let c = lerp3([0.8, 0.78, 0.75], [1, 1, 0.98], a); c = lerp3(c, [0.42, 0.4, 0.37], ch); c = lerp3(c, [0.3, 0.27, 0.23], smooth(0.52, 0.75, fA(u, v, 4, 1)) * 0.4); put(o, 0.6 - ch * 0.25 + b * 0.15, c, 0.62 + ch * 0.3); });
  S.leather = texSet(256, 1.0, (u, v, o) => { const c = cells(u, v, 46, 3), a = fA(u, v), e = smooth(0, 0.25, c.edge); put(o, e * 0.35 + a * 0.4, lerp3([0.62, 0.6, 0.58], [1, 1, 1], a * 0.7 + e * 0.3), 0.5 + (1 - e) * 0.2 + a * 0.12); });
  S.straw = texSet(256, 2.5, (u, v, o) => { const s = fW(u + (fA(u, v) - 0.5) * 0.05, v, 1, 12) * 0.5 + fW(u, v + fB(u, v) * 0.03, 2, 20) * 0.5, b = fB(u, v, 2); put(o, s * 0.7 + b * 0.3, lerp3([0.4, 0.29, 0.13], [0.93, 0.79, 0.47], clamp(s * 1.1 + (b - 0.5) * 0.6)), 0.92); });
  S.water = texSet(256, 1.6, (u, v, o) => { put(o, fA(u, v) * 0.55 + (1 - Math.abs(fB(u, v) * 2 - 1)) * 0.45, [0, 0, 0], 0); });
  // general masks: r fine cracks, g blotches, b broad noise, a grit
  { const N = 512, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4, w = (fB(u, v, 2) - 0.5) * 0.06, c = cells(u + w, v + w, 7, 21); d[i] = 255 * (1 - smooth(0.0, 0.03, c.edge)) * smooth(0.4, 0.55, fA(u, v)); d[i + 1] = 255 * fA(u, v); d[i + 2] = 255 * fB(u, v); d[i + 3] = 255 * fW(u, v); } S.mask = dataTex(d, N, false, 8); }
  return S;
}
