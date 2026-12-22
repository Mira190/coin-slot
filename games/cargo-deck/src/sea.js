// Sky and sea. The sky (clear morning, broken cumulus) is ray-marched once into a hemisphere map that the
// dome, the reflections on deck and the water all read. The water is a real wave spectrum: 40 frames of an
// inverse Fourier transform with looped frequencies, tiled at three scales over a long swell.
import { THREE, rng, cells, fbm, clamp, smooth } from '../../../arcade/gfx/kit.js';
import { G, SUN, tex } from './mats.js';
import { LX, LZ, SEA, solids } from './layout.js';

const NOISE = `float h1(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const ATMO = `uniform vec3 sunDir;
vec3 atmo(vec3 v){ float y = max(v.y, 0.0), c = max(dot(v, sunDir), 0.0), low = exp(-y * 6.0);
  vec3 col = mix(vec3(0.47, 0.6, 0.74), vec3(0.075, 0.2, 0.48), 1.0 - exp(-y * 3.6)); col *= 0.86 + 0.3 * low;
  col += vec3(0.95, 0.66, 0.36) * (pow(c, 6.0) * 0.22 * (0.35 + low) + pow(c, 40.0) * 0.5 + pow(c, 400.0) * 1.6);
  float a = max(dot(normalize(v.xz + 1e-5), normalize(sunDir.xz)), 0.0); return col + vec3(0.34, 0.2, 0.09) * pow(a, 3.0) * exp(-y * 9.0); }`;
// the same sky without clouds, for the light bake
export function skyColor([x, y, z]) {
  const c = Math.max(0, x * SUN.x + y * SUN.y + z * SUN.z), Y = Math.max(y, 0), low = Math.exp(-Y * 6), k = 1 - Math.exp(-Y * 3.6);
  if (y < 0) return [0.075, 0.12, 0.15]; const A = [0.47, 0.6, 0.74], B = [0.075, 0.2, 0.48], W = [0.95, 0.66, 0.36], q = c ** 6 * 0.22 * (0.35 + low) + c ** 40 * 0.5;
  return A.map((a, i) => ((a + (B[i] - a) * k) * (0.86 + 0.3 * low) + W[i] * q) * 1.05 + 0.2);
}

function bakeSky(renderer, W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { sunDir: { value: SUN } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 u; ${NOISE} ${ATMO}
    float shape(vec3 p){ float h = (p.y - 1.15) / 1.5; if (h < 0.0 || h > 1.0) return 0.0; vec2 q = p.xz * 0.16; float cov = vn(vec3(q * 1.25, 3.0)) * 0.55 + vn(vec3(q * 3.1, 9.0)) * 0.45; cov = smoothstep(0.43, 0.72, cov) * smoothstep(2.6, 5.5, length(p.xz)); return cov * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(cov * 0.75, cov * 0.75 + 0.35, h)); }
    float dens(vec3 p, bool fine){ float s = shape(p); if (s <= 0.0) return 0.0; float n = vn(p * 1.9) * 0.5 + vn(p * 4.3) * 0.28; if (fine) n += vn(p * 9.7) * 0.15 + vn(p * 21.0) * 0.08; else n += 0.115; return clamp((s - n * 0.85) * 2.6, 0.0, 1.0); }
    void main(){ float el = u.y * u.y * 1.5708, az = u.x * 6.2831853; vec3 v = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), col = atmo(v);
      // high thin cloud
      { vec2 p = v.xz / (v.y + 0.12); float w = 0.0, a = 0.5; vec3 q = vec3(p.x * 0.55 + p.y * 0.2, p.y * 1.9, 4.0); for (int i = 0; i < 5; i++) { w += a * vn(q); q = q * 2.07 + 1.7; q.x += w; a *= 0.5; } float k = smoothstep(0.42, 0.95, w) * smoothstep(0.02, 0.2, v.y); col = mix(col, vec3(0.95, 0.94, 0.93), k * 0.24); }
      if (v.y > 0.012) { float t0 = 1.15 / v.y, t1 = min(2.65 / v.y, t0 + 14.0), T = 1.0, dt; if (t0 < 60.0) { dt = (t1 - t0) / 44.0; vec3 L = vec3(0.0); float j = h1(vec3(gl_FragCoord.xy, 1.0)), c = dot(v, sunDir), ph = 0.55 + 0.9 * pow(max(c, 0.0), 5.0) + 0.12;
        for (int i = 0; i < 44; i++) { vec3 p = v * (t0 + (float(i) + j) * dt); p.x += 3.1; p.z -= 6.0; float d = dens(p, true); if (d <= 0.002) continue; float s = 0.0; for (int k = 1; k < 5; k++) s += dens(p + sunDir * 0.13 * float(k * k) * 0.5, false) * float(k) * 0.13; float sun = exp(-s * 3.4) * (1.0 - 0.55 * exp(-d * 5.0)) + 0.13, h = (p.y - 1.15) / 1.5; vec3 c2 = vec3(1.95, 1.62, 1.26) * sun * ph + mix(vec3(0.3, 0.37, 0.46), vec3(0.5, 0.63, 0.82), h) * 0.62; float a = 1.0 - exp(-d * dt * 7.0); L += T * a * c2; T *= 1.0 - a; if (T < 0.02) break; }
        float far = 1.0 - exp(-t0 * 0.042); L = mix(L, col * (1.0 - T), far); col = col * T + L; } }
      gl_FragColor = vec4(max(col, 0.0), 1.0); }` });
  const s = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), cam = new THREE.Camera(); q.frustumCulled = false; s.add(q); const old = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); rt.scissorTest = true;
  for (let i = 0; i < 8; i++) { rt.scissor.set(0, Math.floor(H * i / 8), W, Math.ceil(H / 8)); renderer.setRenderTarget(rt); renderer.render(s, cam); }           // in strips: one long draw can trip a phone's watchdog
  rt.scissorTest = false; renderer.setRenderTarget(old); renderer.autoClear = auto; m.dispose(); return rt.texture;
}
const SKY = `uniform sampler2D tSky; vec3 sky(vec3 v){ float el = asin(clamp(v.y, 0.0, 1.0)); return textureLod(tSky, vec2(atan(v.z, v.x) / 6.2831853, sqrt(el / 1.5708) * 0.995 + 0.0025), 0.0).rgb; }`;

// ---------- wave spectrum ----------
const N = 128, F = 40;
function spectrum() {
  const r = rng(41), ga = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()), h0 = new Float32Array(N * N * 2), kx = new Float32Array(N * N), kz = new Float32Array(N * N), om = new Float32Array(N * N), LEN = 40, wx = -0.62, wz = -0.78;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i < N / 2 ? i : i - N, b = j < N / 2 ? j : j - N, o = j * N + i, X = a * 6.2832 / LEN, Z = b * 6.2832 / LEN, k = Math.hypot(X, Z); kx[o] = X; kz[o] = Z; if (k < 1e-4) continue; const Lw = 5.2, c = (X * wx + Z * wz) / k, p = Math.exp(-1 / (k * k * Lw * Lw)) / k ** 4 * (c > 0 ? c * c + 0.06 : (c * c) * 0.12 + 0.03) * Math.exp(-k * k * 0.004), A = Math.sqrt(p) * 0.0105; h0[o * 2] = ga() * A; h0[o * 2 + 1] = ga() * A; om[o] = Math.max(1, Math.round(Math.sqrt(9.81 * k) / 0.7)) ; }
  const re = new Float32Array(N * N), im = new Float32Array(N * N), r2 = new Float32Array(N * N), i2 = new Float32Array(N * N), rev = new Uint16Array(N), cs = new Float32Array(N / 2), sn = new Float32Array(N / 2), bits = Math.log2(N);
  for (let i = 0; i < N; i++) { let v = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) v |= 1 << (bits - 1 - b); rev[i] = v; } for (let i = 0; i < N / 2; i++) { cs[i] = Math.cos(6.2832 * i / N); sn[i] = Math.sin(6.2831853 * i / N); }
  const line = (R, I, o, st) => { for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const a = o + i * st, b = o + j * st; let t = R[a]; R[a] = R[b]; R[b] = t; t = I[a]; I[a] = I[b]; I[b] = t; } } for (let len = 2; len <= N; len <<= 1) { const h = len >> 1, q = N / len; for (let i = 0; i < N; i += len) for (let k = 0; k < h; k++) { const a = o + (i + k) * st, b = o + (i + k + h) * st, c = cs[k * q], s = sn[k * q], x = R[b] * c - I[b] * s, y = R[b] * s + I[b] * c; R[b] = R[a] - x; I[b] = I[a] - y; R[a] += x; I[a] += y; } } };
  const fft = (R, I) => { for (let j = 0; j < N; j++) line(R, I, j * N, 1); for (let i = 0; i < N; i++) line(R, I, i, N); };
  const d = new Uint8Array(N * N * F * 4); let mx = 0;
  for (let f = 0; f < F; f++) {
    const T = f / F * 6.2831853;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = j * N + i, q = ((N - j) % N) * N + (N - i) % N, c = Math.cos(om[o] * T), s = Math.sin(om[o] * T), a = h0[o * 2], b = h0[o * 2 + 1], e = h0[q * 2], g = -h0[q * 2 + 1], hr = a * c - b * s + e * c + g * s, hi = a * s + b * c - e * s + g * c; // h(k,t)
      // slopes packed: x + i z ; then height + i * convergence
      re[o] = -kx[o] * hi - kz[o] * hr; im[o] = kx[o] * hr - kz[o] * hi; const k = Math.hypot(kx[o], kz[o]); r2[o] = hr - k * hi; i2[o] = hi + k * hr; }
    fft(re, im); fft(r2, i2); const p = f * N * N * 4;
    for (let o = 0; o < N * N; o++) { d[p + o * 4] = clamp(re[o] * 0.5 / 0.75 + 0.5) * 255; d[p + o * 4 + 1] = clamp(im[o] * 0.5 / 0.75 + 0.5) * 255; d[p + o * 4 + 2] = clamp(r2[o] * 0.5 / 0.8 + 0.5) * 255; d[p + o * 4 + 3] = clamp(i2[o] * 0.5 / 1.6 + 0.5) * 255; if (f === 0) mx += re[o] * re[o] + im[o] * im[o]; }
  }
  const t = new THREE.DataArrayTexture(d, N, N, F); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; t.userData = { slope2: mx / N / N }; return t;
}
function foamTex() {                                                          // bubbles breaking up into lace
  const S = 256, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S, v = y / S, wu = u + (fbm(u, v, 5, 3, 2) - 0.5) * 0.12, wv = v + (fbm(u, v, 5, 3, 9) - 0.5) * 0.12, a = cells(wu, wv, 7, 3), b = cells(wu, wv, 17, 5), c = cells(u, v, 40, 8), i = (y * S + x) * 4; const lace = Math.max(1 - smooth(0.02, 0.22, a.edge), 0.8 * (1 - smooth(0.02, 0.28, b.edge))), n = fbm(u, v, 4, 5, 17); d[i] = clamp(lace * 0.7 + (1 - c.d1) * 0.3) * 255; d[i + 1] = clamp((n - 0.5) * 2 + 0.5) * 255; d[i + 2] = clamp(1 - c.d1) * 255; d[i + 3] = 255; } return tex(d, S);
}

const DOME_V = 'varying vec3 d; void main(){ d = (modelMatrix * vec4(position, 0.0)).xyz; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(d, 1.0); gl_Position = p.xyww; }';
export function buildSea(stage) {
  const { scene, renderer } = stage, small = stage.tier < 2, tSky = bakeSky(renderer, small ? 1024 : 2048, small ? 320 : 512), group = new THREE.Group(); scene.add(group);
  const inv = { value: new THREE.Matrix3() }, U = { tSky: { value: tSky }, sunDir: { value: SUN }, time: { value: 0 }, tWave: { value: spectrum() }, tFoam: { value: foamTex() }, drift: { value: 0 }, sunNow: { value: SUN.clone() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, inv }, vertexShader: DOME_V,
    fragmentShader: `varying vec3 d; uniform vec3 sunDir; uniform mat3 inv; ${SKY} void main(){ vec3 v = normalize(inv * d); vec3 c = sky(vec3(v.x, max(v.y, 0.0), v.z)); float s = dot(v, sunDir); c += vec3(60.0, 48.0, 32.0) * smoothstep(0.99985, 0.99993, s); if (v.y < 0.0) c = mix(c, vec3(0.2, 0.31, 0.38), smoothstep(0.0, -0.02, v.y)); gl_FragColor = vec4(c, 1.0); }` }));
  dome.frustumCulled = false; dome.renderOrder = -10; dome.userData.noAO = true; scene.add(dome);

  // reflections: the sky map over a flat sea
  { const es = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; ${SKY} void main(){ vec3 v = normalize(d); vec3 c = min(sky(vec3(v.x, max(v.y, 0.0), v.z)), vec3(6.0)); if (v.y < 0.0) c = mix(c * 0.55, vec3(0.03, 0.07, 0.09), smoothstep(0.0, -0.35, v.y)); gl_FragColor = vec4(c, 1.0); }` })); es.add(m);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 100).texture; pm.dispose(); }

  // rings from the hull to the horizon, tight near the ship
  const A = 288, Rg = small ? 130 : 190, pos = new Float32Array((A + 1) * (Rg + 1) * 3), idx = []; for (let j = 0; j <= Rg; j++) { const t = j / Rg, r = 4 + 34 * t + 6200 * Math.pow(t, 7.5); for (let i = 0; i <= A; i++) { const a = i / A * 6.2831853, o = (j * (A + 1) + i) * 3, sq = 1 + 1.4 * Math.exp(-r / 60); pos[o] = Math.cos(a) * r * sq; pos[o + 2] = Math.sin(a) * r; if (j < Rg && i < A) { const k = j * (A + 1) + i; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  // the ship's own shadow on the water
  const sh = [new THREE.Vector4(0, -4, 140, 11.2), new THREE.Vector4(-26, 9, 5.5, 10)];
  const WAVES = `uniform sampler2DArray tWave; uniform float time, drift;
    vec4 wv(vec2 p, float tile, float loop){ float f = fract(time / loop) * ${F}.0, a = floor(f), k = f - a; vec2 q = p / tile; return mix(texture(tWave, vec3(q, a)), texture(tWave, vec3(q, mod(a + 1.0, ${F}.0))), k); }
    const vec4 SW[5] = vec4[5](vec4(-0.75, -0.66, 58.0, 0.5), vec4(-0.95, -0.3, 34.0, 0.27), vec4(-0.45, -0.89, 21.0, 0.15), vec4(-0.99, 0.12, 14.5, 0.08), vec4(-0.2, -0.98, 9.5, 0.045));
    vec3 swell(vec2 p, inout vec2 sl){ vec3 o = vec3(0.0); for (int i = 0; i < 5; i++) { vec4 w = SW[i]; float k = 6.2831853 / w.z, ph = k * dot(w.xy, p) - sqrt(9.81 * k) * time + float(i) * 1.9; o.y += w.w * sin(ph); o.xz += w.xy * w.w * 0.8 * cos(ph); sl += w.xy * k * w.w * cos(ph); } return o; }`;
  const sea = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, sh: { value: sh } }, 
    vertexShader: `${WAVES} varying vec3 wp; varying vec2 fp; varying float hh; void main(){ vec3 p = position; vec2 f = p.xz + vec2(drift, 0.0); float d = length(p.xz), fade = exp(-d / 900.0); vec2 sl = vec2(0.0); vec3 s = swell(f, sl) * fade; vec4 a = textureLod(tWave, vec3(f / 40.0, 0.0), 0.0); { float fr = fract(time / 8.98) * ${F}.0, i = floor(fr); a = mix(textureLod(tWave, vec3(f / 40.0, i), 0.0), textureLod(tWave, vec3(f / 40.0, mod(i + 1.0, ${F}.0)), 0.0), fr - i); } float h = (a.z - 0.5) * 1.6 * exp(-d / 160.0);
      float hd = max(abs(p.z) - 11.2, 0.0), near = 1.0 - exp(-hd * 0.4); s.xz *= near; p += s; p.y += h; hh = s.y + h; fp = f; p.y -= d * d / 1.2e7; vec4 w = modelMatrix * vec4(p, 1.0); wp = p; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp sampler2DArray; ${WAVES} ${SKY} varying vec3 wp; varying vec2 fp; varying float hh; uniform sampler2D tFoam; uniform vec3 sunNow; uniform vec4 sh[2]; uniform vec3 cam;
      float ship(vec3 p){ float s = 1.0; for (int i = 0; i < 2; i++) { vec3 a = vec3(sh[i].x - sh[i].z, -60.0, -sh[i].w), b = vec3(sh[i].x + sh[i].z, i == 0 ? 8.5 : 21.0, sh[i].w), id = 1.0 / sunNow, l = (a - p) * id, h = (b - p) * id, lo = min(l, h), hi = max(l, h); float t0 = max(max(lo.x, lo.y), lo.z), t1 = min(min(hi.x, hi.y), hi.z); s *= 1.0 - smoothstep(0.0, 0.9, t1 - max(t0, 0.0)); } return s; }
      void main(){ vec3 V = cam - wp; float dist = length(V); V /= dist; vec2 sl = vec2(0.0); swell(fp, sl);
        // waves smaller than a pixel become roughness instead of noise
        vec2 fw = fwidth(fp); float ft = max(fw.x, fw.y), ks = 1.0 - smoothstep(3.0, 26.0, ft), ka = 1.0 - smoothstep(0.7, 7.0, ft), kb = 1.0 - smoothstep(0.2, 2.0, ft), kc = 1.0 - smoothstep(0.05, 0.55, ft), ke = 1.0 - smoothstep(0.015, 0.15, ft);
        vec4 a = wv(fp, 40.0, 8.98), b = wv(mat2(0.8, 0.6, -0.6, 0.8) * fp + 3.7, 11.7, 4.9), c = wv(mat2(0.6, -0.8, 0.8, 0.6) * fp + 9.1, 3.1, 2.5), e2 = wv(mat2(0.28, 0.96, -0.96, 0.28) * fp, 0.83, 1.3);
        vec2 sb = ((b.xy - 0.5) * 1.5) * mat2(0.8, 0.6, -0.6, 0.8), sc = ((c.xy - 0.5) * 1.5) * mat2(0.6, -0.8, 0.8, 0.6), se = ((e2.xy - 0.5) * 1.5) * mat2(0.28, 0.96, -0.96, 0.28);
        sl = sl * ks + (a.xy - 0.5) * 1.5 * ka + sb * 0.62 * kb + sc * 0.45 * kc + se * 0.3 * ke; float lost = 1.0 - (ks * 0.1 + ka * 0.4 + kb * 0.25 + kc * 0.15 + ke * 0.1); vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y)); float far = smoothstep(60.0, 1500.0, dist); { float dv = dot(n, V); n = normalize(n + V * (0.5 * (dv + sqrt(dv * dv + 0.018)) - dv)); }
        float nv = max(dot(n, V), 0.0) + lost * 0.13, rough = mix(0.1, 0.25, max(lost, smoothstep(12.0, 500.0, dist))), fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0) / (1.0 + rough * 5.5);
        vec3 R = reflect(-V, n); R.y = abs(R.y) + rough * 0.12 + lost * 0.16; vec3 rf = min(sky(normalize(R)), vec3(3.0)); float lit = ship(wp);
        // hull reflected at the waterline
        float hd = abs(wp.z) - 10.9; { float side = sign(wp.z); if (R.z * side < 0.0 && abs(wp.x) < 130.0) { float t = hd / max(-R.z * side, 1e-3), y = wp.y + R.y * t; rf = mix(rf, vec3(0.025, 0.045, 0.08) * (0.6 + 0.5 * step(0.0, side)), 1.0 - smoothstep(0.0, 1.8, y)); } }
        vec3 H = normalize(V + sunNow); float al = rough * rough, nh = max(dot(n, H), 0.0), D = al * al / (3.1416 * pow(nh * nh * (al * al - 1.0) + 1.0, 2.0)), fs = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0); vec3 spec = vec3(9.5, 7.8, 5.6) * min(D * fs * 0.25 / max(nv, 0.12), 26.0) * lit;
        float crest = smoothstep(-0.2, 1.1, hh), sss = pow(max(dot(V, -normalize(vec3(sunNow.x, -0.12, sunNow.z))), 0.0), 3.0);
        vec3 body = mix(vec3(0.008, 0.038, 0.062), vec3(0.02, 0.125, 0.14), 0.24 + 0.4 * crest) * (0.45 + 0.75 * lit) + vec3(0.04, 0.26, 0.23) * (sss * 0.9 + 0.16) * crest * crest * lit;
        // foam: caps where the surface bunches up, a churned band along the hull, streaks trailing aft
        vec4 f1 = texture2D(tFoam, fp / 6.3), f2 = texture2D(tFoam, fp / 1.9 + 0.3), f3 = texture2D(tFoam, fp / 47.0); float conv = (0.5 - a.w) * 3.2 + (0.5 - b.w) * 1.4 + hh * 0.42;
        float cap = smoothstep(0.5, 1.25, conv + (f3.g - 0.5) * 1.5), foam = cap * smoothstep(0.2, 0.75, f1.r * 0.6 + f2.r * 0.4 + cap * 0.35);
        float w = exp(-max(hd - 0.4 * sin(fp.x * 0.23 + time * 0.7) - hh, 0.0) * 0.62) * step(abs(wp.x), 135.0), clump = texture2D(tFoam, fp * vec2(0.05, 0.16)).g * 0.6 + f3.g * 0.4, lace = f1.r * 0.34 + f2.r * 0.3 + f2.g * 0.22 + clump * 0.55; foam = max(foam, smoothstep(1.0 - w * 0.95, 1.32 - w * 0.72, lace + w * 0.2) * (0.55 + 0.45 * f2.b));
        float tr = exp(-hd * 0.09) * smoothstep(0.62, 0.95, texture2D(tFoam, fp * vec2(0.011, 0.075)).g) * 0.6; foam = max(foam, tr * smoothstep(0.45, 0.8, f1.r)); body = mix(body, vec3(0.09, 0.3, 0.31) * (0.4 + 0.7 * lit), clamp(w * 0.7 + cap * 0.35 + tr * 0.5, 0.0, 0.8));
        vec3 fc = vec3(0.8, 0.84, 0.86) * (vec3(2.7, 2.25, 1.65) * lit * max(dot(n, sunNow), 0.0) * 1.05 + vec3(0.3, 0.4, 0.52)) * (0.72 + 0.4 * f2.b);
        vec3 col = mix(mix(body, rf, fr) + spec, fc, clamp(foam, 0.0, 1.0) * 0.94);
        vec3 hz = sky(normalize(vec3(-V.x, 0.012, -V.z))); col = mix(col, hz * 0.94, 1.0 - exp(-pow(dist / 3600.0, 1.4))); gl_FragColor = vec4(col, 1.0); }` }));
  sea.material.uniforms.cam = { value: new THREE.Vector3() }; sea.position.y = SEA; sea.frustumCulled = false; sea.userData.noAO = true; sea.renderOrder = 5; group.add(sea);

  const q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  return {
    group, dome, sea, roll: 0, pitch: 0, sun: SUN.clone(), U,
    // the ship is the frame of reference, so the sea and the sun rock around it
    update(t, cam, amt = 1) {
      this.roll = (Math.sin(t * 0.52) * 1.15 + Math.sin(t * 0.83 + 1) * 0.4) * 0.0175 * amt; this.pitch = (Math.sin(t * 0.41 + 2) * 0.45 + Math.sin(t * 0.67) * 0.2) * 0.0175 * amt;
      group.rotation.set(-this.roll, 0, -this.pitch); group.position.y = Math.sin(t * 0.47 + 0.6) * 0.35 * amt; group.updateMatrixWorld(true); q.setFromEuler(e.set(-this.roll, 0, -this.pitch)); this.sun.copy(SUN).applyQuaternion(q);
      m4.makeRotationFromQuaternion(q).invert(); inv.value.setFromMatrix4(m4); U.time.value = t; U.drift.value = t * 3.2; U.sunNow.value.copy(SUN); sea.material.uniforms.cam.value.copy(sea.worldToLocal(v.copy(cam.position)));
    },
    height(x, z, t) { let y = 0; for (const [a, b, L, h, i] of [[-0.75, -0.66, 58, 0.5, 0], [-0.95, -0.3, 34, 0.27, 1], [-0.45, -0.89, 21, 0.15, 2]]) { const k = 6.2832 / L; y += h * Math.sin(k * (a * (x + t * 3.2) + b * z) - Math.sqrt(9.81 * k) * t + i * 1.9); } return SEA + y; }
  };
}
