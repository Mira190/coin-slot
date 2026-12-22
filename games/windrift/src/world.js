// The headland: terrain with sea cliffs, the road surface, water, sky, sun and air. Structures live in build.js.
import { THREE, rng, noise } from '../../../arcade/gfx/kit.js';
import { SOUND_PIXEL } from '../../../arcade/gfx/stage.js';
import { Mirror } from '../../../arcade/gfx/mirror.js';
import { HW, clamp, mix, smooth, locate, onRoad } from './track.js';
import { G, SUN, SUN_COLOR, SUN_POWER, SKY_GLSL, AIR, NOISE_GLSL, skyMaterial, surfaces, fA, fB } from './look.js';
import { buildPlants, plant } from './plants.js';
import { buildStructures } from './build.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const AREA = { x0: -240, x1: 330, z0: -260, z1: 260 };
const FOG = 0.0015;

// ---------- shape of the land ----------
export function makeLand(T) {
  const S = 4, W = Math.ceil((AREA.x1 - AREA.x0) / S), H = Math.ceil((AREA.z1 - AREA.z0) / S), near = new Int16Array(W * H), pts = []; for (let i = 0; i < T.N; i += 12) pts.push(i);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = AREA.x0 + (i + 0.5) * S, z = AREA.z0 + (j + 0.5) * S; let b = 0, d = 1e9; for (let k = 0; k < T.N; k += 4) { const q = (T.x[k] - x) ** 2 + (T.z[k] - z) ** 2; if (q < d) { d = q; b = k; } } near[j * W + i] = b; }
  const n1 = (x, z, s, o = 0) => fA((x / s + 40 + o) % 1, (z / s + 40 + o * 1.7) % 1), n2 = (x, z, s, o = 0) => fB((x / s + 40 + o) % 1, (z / s + 40 + o * 1.3) % 1);
  const info = (x, z) => { const gi = clamp(Math.floor((x - AREA.x0) / S), 0, W - 1), gj = clamp(Math.floor((z - AREA.z0) / S), 0, H - 1), i = locate(T, x, z, near[gj * W + gi], 7), dx = x - T.x[i], dz = z - T.z[i], lat = dx * T.nx[i] + dz * T.nz[i], d = Math.hypot(dx, dz); return { i, lat, d, side: lat > 0 ? 1 : -1, e: d - HW - (lat > 0 ? T.wr[i] : T.wl[i]) }; };
  const inGal = (i, pad = 0) => smooth(T.gal[0] - 14 - pad, T.gal[0] - 2, i) * (1 - smooth(T.gal[1] + 2, T.gal[1] + 16 + pad, i));
  const height = (x, z, q = info(x, z)) => {
    const { i, e, side } = q; let sw = 0, sy = 0; for (const p of pts) { const w = 1 / ((T.x[p] - x) ** 2 + (T.z[p] - z) ** 2 + 40) ** 1.6; sw += w; sy += w * T.y[p]; }
    const base = sy / sw, a = n1(x, z, 120), b = n2(x, z, 46), open = smooth(1, 16, e); const vil = smooth(16, 48, Math.hypot(x - T.x[T.gate], z - T.z[T.gate])); let y = mix(T.y[i], base, smooth(0, 5, e)) + (a - 0.5) * 9 * open * (0.12 + 0.88 * vil) + (b - 0.5) * 2.4 * smooth(0.4, 6, e) + 0.12;
    const gal = inGal(i);
    if (side > 0) y += gal * (8.6 + (b - 0.5) * 5) * smooth(2.0, 4.4, e) * (1 - smooth(17, 34, e));
    let c = -1;
    if (side < 0) {
      const east = Math.max(smooth(24, 78, x), smooth(-50, -36, x) * smooth(-140, -124, z) * (1 - smooth(98, 110, z))), width = mix(2.6 + 4.2 * n2(x, z, 60, 0.3), 500, east * east) * (1 - 0.5 * gal) + smooth(95, 125, z) * 7 * (1 - east); c = e - width;
      y += Math.pow(Math.max(0, e - 7) / 60, 1.25) * 26 * smooth(44, 100, x) * (0.6 + 0.8 * a) * (1 - 0.95 * smooth(170, 320, x)) * (1 - 0.9 * smooth(150, 250, Math.abs(z)));
      if (c > -3) { const run = 8 + 7 * n1(x, z, 50, 0.5), t = clamp(c / run), led = Math.floor(t * 4 + b) / 4; y = mix(y - smooth(-3, 0, c) * 0.9, -2.6, smooth(0, 1, mix(t, led + 0.12, 0.35 * (t > 0 && t < 1 ? 1 : 0)))); if (c > run) y -= Math.min(16, (c - run) * 0.16); y += (n1(x, z, 24) - 0.5) * 7 * smooth(run * 0.6, run * 1.2, c) * (1 - smooth(run + 9, run + 26, c)); }
    }
    const flat = T.y[i] - 0.34; y = mix(flat, Math.max(y, T.y[i] - 60), smooth(0.3, 1.5, e)); q.y = y; q.c = c; q.gal = gal; return y;
  };
  return { info, height, n1, n2, inGal };
}

function terrain(T, land, S) {
  const axis = (a, b, c, d, s) => { const o = []; for (let v = b; v <= c; v += s) o.push(v); let st = s, v = b; while (v > a) { st = Math.min(9, st * 1.13); v -= st; o.unshift(v); } st = s; v = o[o.length - 1]; while (v < d) { st = Math.min(9, st * 1.13); v += st; o.push(v); } return o; };
  const X = axis(AREA.x0, -112, 60, AREA.x1, 1.3), Z = axis(AREA.z0, -178, 152, AREA.z1, 1.45), W = X.length, H = Z.length, P = new Float32Array(W * H * 3), A = new Float32Array(W * H * 2), Q = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, q = land.info(X[i], Z[j]), y = land.height(X[i], Z[j], q); P[k * 3] = X[i]; P[k * 3 + 1] = y; P[k * 3 + 2] = Z[j]; A[k * 2] = q.e; A[k * 2 + 1] = q.gal; Q.push(q); }
  // push steep faces in and out along the slope so cliffs get buttresses and undercuts
  const P2 = P.slice(); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i, y = P[k * 3 + 1], gx = (P[(k + 1) * 3 + 1] - P[(k - 1) * 3 + 1]) / (X[i + 1] - X[i - 1]), gz = (P[(k + W) * 3 + 1] - P[(k - W) * 3 + 1]) / (Z[j + 1] - Z[j - 1]), g = Math.hypot(gx, gz), s = smooth(0.55, 1.4, g) * smooth(1.8, 4, Q[k].e) * smooth(5.5, 2.2, Math.max(X[i + 1] - X[i], Z[j + 1] - Z[j])); if (s <= 0) continue; const n = (land.n1(X[i] + y * 1.4, Z[j] - y * 0.8, 17) - 0.5) * 3.4 + (land.n2(X[i] * 1.0, Z[j] + y * 3.1, 9) - 0.5) * 1.5; P2[k * 3] -= gx / g * n * s; P2[k * 3 + 2] -= gz / g * n * s; P2[k * 3 + 1] += (land.n2(X[i], Z[j], 13) - 0.5) * 1.4 * s; }
  const ix = [], far = []; for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const k = j * W + i; if (P[k * 3 + 1] < -6 && P[(k + W + 1) * 3 + 1] < -6 && P[(k + 1) * 3 + 1] < -6) continue; (X[i] > 118 ? far : ix).push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P2, 3)); g.setAttribute('aE', new THREE.BufferAttribute(A, 2)); g.setIndex(ix.concat(far)); g.computeVertexNormals(); g.setIndex(ix); const g2 = g.clone(); g2.setIndex(far);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tG: { value: S.ground.map }, tGn: { value: S.ground.normalMap }, tR: { value: S.rock.map }, tRn: { value: S.rock.normalMap }, tMask: { value: S.mask } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aE; varying vec2 vE; varying vec3 vWp, vWn;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = transformed; vWn = normal; vE = aE;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tG, tGn, tR, tRn, tMask; varying vec2 vE; varying vec3 vWp, vWn;')
      .replace('#include <map_fragment>', `vec3 wn = normalize(vWn); vec4 m1 = texture2D(tMask, vWp.xz * 0.013), m2 = texture2D(tMask, vWp.xz * 0.071);
        float rk = smoothstep(0.86, 0.66, wn.y + (m2.g - 0.5) * 0.5 + (m1.b - 0.5) * 0.2); vec2 gu = vWp.xz / 3.0;
        vec3 ga = mix(texture2D(tG, gu).rgb, texture2D(tG, gu.yx * 0.27 + 0.4).rgb, 0.45); ga *= vec3(1.02, 1.06, 0.88) * (0.75 + 0.8 * m1.b + 0.35 * (m2.g - 0.5)); ga = mix(ga, ga * vec3(0.66, 0.88, 0.48), smoothstep(0.42, 0.6, m1.g)); ga = mix(ga, vec3(0.2, 0.145, 0.085) * (0.6 + 0.8 * m2.b), smoothstep(1.6, 0.4, vE.x + (m2.b - 0.5) * 2.0) * 0.6);
        vec2 ux = vWp.zy / 5.5, uz = vWp.xy / 5.5; float wx = pow(abs(wn.x), 3.0), wz = pow(abs(wn.z), 3.0), ws = wx + wz + 1e-4; wx /= ws; wz /= ws;
        vec3 ra = texture2D(tR, ux).rgb * wx + texture2D(tR, uz).rgb * wz, rb = texture2D(tR, ux * 0.31 + 0.2).rgb * wx + texture2D(tR, uz * 0.31 + 0.2).rgb * wz; ra = mix(ra, vec3(0.42, 0.35, 0.26), 0.4) * (0.5 + rb * 1.05); { float ac = vWp.x * wz + vWp.z * wx, st = texture2D(tMask, vec2(ac * 0.05, vWp.y * 0.006 + 0.3)).b, bd = texture2D(tMask, vec2(ac * 0.004, vWp.y * 0.055 + (m1.g - 0.5) * 0.35)).g; ra *= mix(1.0, 0.55, smoothstep(0.52, 0.7, st)) * (0.72 + 0.56 * bd); ra = mix(ra, vec3(0.5, 0.44, 0.35), smoothstep(0.55, 0.72, bd) * 0.35); } ra *= mix(vec3(1.0), vec3(1.08, 0.94, 0.8), smoothstep(0.4, 0.65, m1.g)); ra = mix(ra, ra * vec3(0.62, 0.66, 0.44), smoothstep(0.35, 0.75, wn.y) * smoothstep(0.45, 0.6, m2.b));
        float wetb = smoothstep(1.7, 0.5, vWp.y + (m2.g - 0.5) * 2.0); ra *= mix(1.0, 0.3, wetb); ga *= mix(1.0, 0.45, wetb);
        diffuseColor.rgb = mix(ga, ra, rk);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.96, 0.86, rk) - wetb * 0.55;')
      .replace('#include <normal_fragment_maps>', `vec2 gn = (texture2D(tGn, gu).xy * 2.0 - 1.0) * (1.0 - rk); vec2 nx = (texture2D(tRn, ux).xy * 2.0 - 1.0) + 0.8 * (texture2D(tRn, ux * 0.31 + 0.2).xy * 2.0 - 1.0), nz = (texture2D(tRn, uz).xy * 2.0 - 1.0) + 0.8 * (texture2D(tRn, uz * 0.31 + 0.2).xy * 2.0 - 1.0);
        vec3 pn = wn + vec3(gn.x, 0.0, gn.y) * 0.9 + rk * 0.95 * (vec3(0.0, nx.y, nx.x) * wx + vec3(nz.x, nz.y, 0.0) * wz); normal = normalize((viewMatrix * vec4(normalize(pn), 0.0)).xyz);`);
  };
  // the high ridges are left out of the occlusion pass: at that range its depth is too coarse and stains the skyline
  const o = new THREE.Mesh(g, m), hills = new THREE.Mesh(g2, m); hills.userData.noAO = true; o.add(hills); for (const q of [o, hills]) q.castShadow = q.receiveShadow = true; return o;
}

// ---------- the road ----------
function road(T, S, mirror) {
  const N = T.N, col = (i) => { const l = T.wl[i], r = T.wr[i]; return [-(HW + l + 1.5), -(HW + l + 0.3), -(HW + 0.5), -HW, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, HW, HW + 0.5, HW + r + 0.3, HW + r + 1.5]; }, drop = [-0.5, -0.1, -0.03, 0, 0.015, 0.03, 0.045, 0.05, 0.045, 0.03, 0.015, 0, -0.03, -0.1, -0.5], C = 15, P = [], U = [], A = [], ix = [];
  for (let s = 0; s <= N; s++) { const i = s % N, c = col(i); for (let k = 0; k < C; k++) { P.push(T.x[i] + T.nx[i] * c[k], T.y[i] + drop[k], T.z[i] + T.nz[i] * c[k]); U.push(c[k] / 3.2, s / N * Math.round(N / 3.2)); A.push(c[k], s, T.line[i], clamp(Math.abs(T.k[i]) * 26)); if (s < N && k < C - 1) { const o = s * C + k; ix.push(o, o + 1, o + C, o + 1, o + C + 1, o + C); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(ix); g.computeVertexNormals();
  { const n = g.attributes.normal; if (n.getY(7) < 0) { const a = g.index.array; for (let q = 0; q < a.length; q += 3) { const t = a[q]; a[q] = a[q + 1]; a[q + 1] = t; } g.computeVertexNormals(); } for (let k = 0; k < C; k++) n.setXYZ(N * C + k, n.getX(k), n.getY(k), n.getZ(k)); }
  const m = new THREE.MeshStandardMaterial({ ...S.asphalt, roughness: 1, envMapIntensity: 1 }), py = { value: 0 }; m.normalScale.set(0.55, 0.55);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirror.uniforms, { tG: { value: S.ground.map }, tMask: { value: S.mask }, uPlane: py, uTime: G.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR; varying vec4 vR; varying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = transformed; vR = aR;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${SOUND_PIXEL} uniform sampler2D tG, tMask, tMirror; uniform mat4 mirrorMat; uniform float mirrorOn, uPlane, uTime; varying vec4 vR; varying vec3 vWp; ${NOISE_GLSL}
      float band(float x, float c, float w, float f){ return 1.0 - smoothstep(w, w + f, abs(x - c)); }`)
      .replace('#include <map_fragment>', `
        float lat = vR.x, al = abs(lat), sm = vR.y, px = fwidth(lat) * 0.7 + 0.004, ps = fwidth(sm) * 0.7 + 0.004;
        vec4 m1 = texture2D(tMask, vWp.xz * 0.115), m2 = texture2D(tMask, vWp.xz * 0.021 + 0.31), m3 = texture2D(tMask, vec2(lat * 0.33, sm * 0.021)), m4 = texture2D(tMask, vWp.xz * 0.63);
        vec3 as = texture2D(map, vMapUv).rgb; as = mix(as, texture2D(map, vMapUv.yx * 0.317 + 0.2).rgb, 0.4); as *= 1.05 + 0.75 * (m2.b - 0.45) + 0.5 * (m1.g - 0.5); as = mix(as, as * vec3(1.06, 1.0, 0.92), m2.g);
        float rgh = 0.9, seal = 0.0;
        for (int q = 0; q < 2; q++) { float L = q == 0 ? 17.0 : 29.0, id = floor(sm / L) + float(q) * 91.0; float a = h21(vec2(id, 3.1)), b = h21(vec2(id, 7.7)), c = h21(vec2(id, 12.3)); if (a < 0.72) { vec2 h = vec2(0.5 + b * 1.3, 0.8 + c * 4.0); if (q == 1 && b > 0.5) h = vec2(4.4, 0.45 + c); vec2 d2 = abs(vec2(lat - (b > 0.5 && q == 1 ? 0.0 : (a / 0.72 - 0.5) * 6.0), mod(sm, L) - L * 0.5)) - h; float d = max(d2.x, d2.y) + (m4.b - 0.5) * 0.09; float in1 = 1.0 - smoothstep(-0.01, 0.01 + px, d), ed = 1.0 - smoothstep(0.02, 0.055 + px, abs(d)); as = mix(as, as * (c > 0.6 ? vec3(1.35, 1.32, 1.26) : vec3(0.58, 0.58, 0.6)), in1 * 0.85); seal = max(seal, ed * 0.85); } }
        float crk = m1.r * smoothstep(0.42, 0.6, m2.g) * smoothstep(0.03, 0.0, px - 0.02); as *= 1.0 - 0.7 * crk; float snake = 1.0 - smoothstep(0.025, 0.05 + px, abs(lat - 1.9 - 1.5 * (texture2D(tMask, vec2(sm * 0.011, 0.4)).g - 0.5) - 0.35 * (m1.b - 0.5))); seal = max(seal, snake * step(0.5, texture2D(tMask, vec2(sm * 0.004, 0.7)).b));
        as = mix(as, vec3(0.012, 0.012, 0.013), seal * 0.85); rgh -= seal * 0.4;
        // tyre rubber along the driving line, polished wheel tracks
        float dl = lat - vR.z, tr = max(band(dl, 0.72, 0.1, 0.32), band(dl, -0.72, 0.1, 0.32)), stv = m3.a * 0.45 + m3.g * 0.7; float rub = tr * smoothstep(0.3, 0.75, stv) * (0.35 + 0.65 * vR.w) + band(dl, 0.0, 1.1, 1.2) * 0.22; as *= 1.0 - 0.62 * rub; rgh -= 0.2 * rub;
        // worn paint
        float wear = smoothstep(0.34, 0.5, m4.g * 0.55 + m1.b * 0.45 + 0.05) * (0.7 + 0.3 * m4.a), pt = band(al, ${(HW - 0.24).toFixed(2)}, 0.055, px) + band(lat, 0.0, 0.05, px) * step(mod(sm, 7.0), 3.0);
        float st = min(sm, ${N}.0 - sm) , chk = step(st, 0.8) * step(al, ${(HW - 0.3).toFixed(2)}); pt = mix(pt, abs(mod(floor(lat / 0.4) + floor((sm < 400.0 ? sm : sm - ${N}.0) / 0.4), 2.0)), chk);
        for (int q = 0; q < 5; q++) { float gs = ${N}.0 - 9.0 - float(q) * 6.5 + 2.15, gl = mod(float(q), 2.0) < 0.5 ? -1.9 : 1.9; pt = max(pt, band(sm, gs, 0.05, ps) * step(abs(lat - gl), 1.1)); pt = max(pt, max(band(lat, gl - 1.1, 0.05, px), band(lat, gl + 1.1, 0.05, px)) * step(gs - 0.9, sm) * step(sm, gs)); }
        as = mix(as, vec3(0.62, 0.6, 0.55) * (0.75 + 0.35 * m4.b), clamp(pt, 0.0, 1.0) * wear * (1.0 - 0.5 * rub)); rgh = mix(rgh, 0.62, pt * wear);
        // crumbling edge into gravel and dust
        float eg = al - ${HW.toFixed(2)} + (m1.b - 0.5) * 0.9 + (m4.g - 0.5) * 0.5, dirt = smoothstep(-0.02, 0.1, eg); vec3 dc = texture2D(tG, vWp.xz / 2.1).rgb * vec3(0.82, 0.74, 0.64) * (0.6 + 0.7 * m1.g); as = mix(as, dc, max(dirt, 0.42 * smoothstep(-0.9, 0.0, eg) * m4.b)); rgh = mix(rgh, 0.95, dirt);
        // drying water: standing puddles, a damp halo, dry crown
        float cov = smoothstep(${(T.gal[0] - 6).toFixed(1)}, ${(T.gal[0] + 6).toFixed(1)}, sm) * (1.0 - smoothstep(${(T.gal[1] - 6).toFixed(1)}, ${(T.gal[1] + 6).toFixed(1)}, sm));
        float wv = m2.g * 0.5 + m1.g * 0.42 + m4.g * 0.06 + 0.075 * (1.0 - band(lat, 0.0, 0.5, 1.5)) - 0.05 * rub + 0.02 * smoothstep(2.8, 4.4, al) - cov * 0.3 - smoothstep(4.8, 5.8, al) * 0.12;
        float pud = smoothstep(0.572, 0.59, wv), damp = smoothstep(0.468, 0.57, wv); as *= mix(1.0, 0.46, damp); as = mix(as, as * 0.62, pud); rgh = mix(rgh, 0.56 + 0.12 * m4.b, damp * 0.85); float wetK = pud;
        diffuseColor.rgb = as;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(rgh + (texture2D(roughnessMap, vMapUv).g - 0.8) * 0.5, 0.05, 1.0), 0.04, wetK);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 rp = vWp.xz * 5.0 + uTime * vec2(0.7, 0.4); vec2 rs = (vec2(vn(rp), vn(rp + 17.0)) - 0.5) * 0.02; vec3 wetN = normalize((viewMatrix * vec4(rs.x, 1.0, rs.y, 0.0)).xyz); normal = normalize(mix(normal, wetN, max(wetK, damp * 0.45))); }`)
      .replace('#include <opaque_fragment>', `
        { vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), vd = normalize(cameraPosition - vWp); vec4 mp = mirrorMat * vec4(vWp + vec3(0.0, 2.0 * (uPlane - vWp.y), 0.0), 1.0); vec2 mu = mp.xy / mp.w + nw.xz * 0.1;
          float fr = 0.03 + 0.97 * pow(1.0 - clamp(dot(nw, vd), 0.0, 1.0), 5.0); vec3 mr = min(soundPixel(textureLod(tMirror, clamp(mu, 0.002, 0.998), 0.7).rgb), vec3(9.0)), mb = min(soundPixel(textureLod(tMirror, clamp(mu, 0.002, 0.998), 5.0).rgb), vec3(5.0));
          outgoingLight -= (reflectedLight.indirectSpecular * 0.4 + max(reflectedLight.directSpecular - 1.0, 0.0)) * wetK * (1.0 - mirrorOn); float k = mirrorOn * wetK; outgoingLight -= (reflectedLight.indirectSpecular + max(reflectedLight.directSpecular - 4.0, 0.0)) * k; outgoingLight = mix(outgoingLight, outgoingLight * (1.0 - fr) + mr * fr, k); outgoingLight += mb * mirrorOn * (1.0 - wetK) * damp * (1.0 - cov) * 0.16 * pow(1.0 - clamp(vd.y, 0.0, 1.0), 6.0); }
        #include <opaque_fragment>`);
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.userData.plane = py; return o;
}

// ---------- the sea ----------
function sea(land, S) {
  const N = 256, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = land.height(mix(AREA.x0, AREA.x1, (i + 0.5) / N), mix(AREA.z0, AREA.z1, (j + 0.5) / N)); const k = (j * N + i) * 4; d[k] = clamp((h + 12) / 16) * 255; d[k + 3] = 255; }
  const sh = new THREE.DataTexture(d, N, N); sh.magFilter = sh.minFilter = THREE.LinearFilter; sh.needsUpdate = true;
  const P = [0, 0, 0], ix = [], R = 110, A = 160; for (let i = 0; i < R; i++) { const r = 14 * Math.pow(1.052, i) + i * 1.6; for (let a = 0; a < A; a++) P.push(Math.cos(a / A * 6.2832) * r, 0, Math.sin(a / A * 6.2832) * r); }
  for (let a = 0; a < A; a++) { ix.push(0, 1 + (a + 1) % A, 1 + a); for (let i = 0; i < R - 1; i++) { const p = 1 + i * A + a, q = 1 + i * A + (a + 1) % A; ix.push(p, q, p + A, q, q + A, p + A); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
  const m = new THREE.ShaderMaterial({ uniforms: { time: G.time, tW: { value: S.water.normalMap }, tMask: { value: S.mask }, tShore: { value: sh } },
    vertexShader: 'varying vec3 w; uniform float time; void main(){ vec3 p = (modelMatrix * vec4(position, 1.0)).xyz; p.y += sin(p.x * 0.11 + time * 0.9) * 0.12 + sin(p.z * 0.16 + p.x * 0.05 - time * 1.1) * 0.1; w = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec3 w; uniform float time; uniform sampler2D tW, tMask, tShore; ${SKY_GLSL}
      vec2 wn(vec2 u){ return texture2D(tW, u).xy * 2.0 - 1.0; }
      void main(){ vec3 V = cameraPosition - w; float dist = length(V); V /= dist; const vec3 L = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
        vec2 sw = vec2(0.55, 0.83); vec2 s = wn(w.xz * 0.011 + sw * time * 0.006) * 0.5 + wn(w.xz * vec2(0.047, 0.039) + sw.yx * time * 0.017) * 0.85 + wn(w.zx * 0.13 - sw * time * 0.035) * 0.6 * exp(-dist * 0.004) + wn(w.xz * 0.41 + sw * time * 0.09) * 0.5 * exp(-dist * 0.014);
        float gust = texture2D(tMask, w.xz * 0.0016 + time * 0.0007).g; s *= 0.2 * (0.55 + gust); vec3 N = normalize(vec3(s.x, 1.0, s.y));
        vec2 su = (w.xz - vec2(${AREA.x0}.0, ${AREA.z0}.0)) / vec2(${AREA.x1 - AREA.x0}.0, ${AREA.z1 - AREA.z0}.0); float inb = step(0.0, su.x) * step(su.x, 1.0) * step(0.0, su.y) * step(su.y, 1.0); float hs = mix(-12.0, texture2D(tShore, clamp(su, 0.0, 1.0)).r * 16.0 - 12.0, inb), dep = max(0.0, -hs);
        vec3 body = mix(vec3(0.004, 0.034, 0.052), vec3(0.02, 0.105, 0.11), exp(-dep * 0.2)) * 1.25; body = mix(body, vec3(0.12, 0.2, 0.17), exp(-dep * 0.85) * 0.8);
        vec3 Rv = reflect(-V, N); Rv.y = abs(Rv.y) + 0.015; Rv = normalize(Rv); float nv = max(dot(N, V), 0.02), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0); F = min(F, 0.72) ; vec3 sky = skyCloud(Rv, time, 3); sky = min(sky, vec3(2.2)); sky *= mix(0.45, 1.0, smoothstep(0.0, 9.0, dep));
        vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0), a = mix(0.18, 0.47, smoothstep(20.0, 520.0, dist)); a *= a; float D = a * a / (3.1416 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0)); float spk = smoothstep(0.45, 0.95, vn(w.xz * 2.3 + time * 1.7) * 0.6 + vn(w.xz * 5.1 - time * 2.3) * 0.5) ; float gl = min(D * 0.34, 3.6) * mix(0.25 + spk * 2.4, 1.0, smoothstep(160.0, 900.0, dist)) * (0.55 + gust * 0.9);
        vec3 c = body * (1.0 - F) + sky * F + vec3(1.0, 0.62, 0.3) * gl * 1.5;
        float fn = texture2D(tMask, w.xz * 0.09 + time * 0.01).g * 0.6 + texture2D(tMask, w.xz * 0.31 - time * 0.013).b * 0.5, swash = 0.5 + 0.5 * sin(dep * 2.6 + time * 1.1 + fn * 5.0), foam = smoothstep(2.7, 0.0, dep + fn * 1.6 - 0.8) * smoothstep(0.38, 0.7, fn + swash * 0.24) + smoothstep(0.66, 0.74, fn * 0.7 + gust * 0.42) * 0.3 * smoothstep(1.0, 0.0, dist * 0.0022);
        c = mix(c, vec3(0.86, 0.76, 0.66), clamp(foam, 0.0, 0.85));
        float k = 1.0 - exp(-dist * ${FOG} * (0.55 + 0.9 * exp(-cameraPosition.y * 0.5 * 0.05)) * 0.42); c = mix(c, airColor(normalize(vec3(-V.x, 0.0, -V.z))), k); gl_FragColor = vec4(c, 1.0); }` });
  const o = new THREE.Mesh(g, m); o.position.set(-60, 0, -20); return o;
}

// far headlands and islands in the haze
function distance(S) {
  const r = rng(5), out = [], mk = (a0, a1, R, h, seed, col) => { const n = 300, P = [], ix = [], C = []; for (let i = 0; i <= n; i++) { const t = i / n, a = mix(a0, a1, t), env = Math.pow(Math.sin(t * Math.PI), 0.6), q = fA((t * 1.4 + seed) % 1, 0.3 + seed * 0.1) * 0.75 + fB((t * 2.3 + seed) % 1, 0.6) * 0.4; for (let k = 0; k < 7; k++) { const e = k / 6, rr = R + (1 - e) * -R * 0.16 + (fB((t * 3 + e * 0.4) % 1, seed % 1) - 0.5) * R * 0.09; P.push(Math.cos(a) * rr, -4 + h * env * (0.3 + 0.5 * noise(t * 0.9 + seed + e * 0.05, 0.5, 6, 4) + 0.09 * noise(t * 0.9 + seed - e * 0.03, 0.5, 13, 8) + 0.02 * noise(t * 0.9 + seed, 0.5, 41, 5)) * Math.pow(e, 0.8 + 0.5 * noise(t, 0.5, 24, 6)) * (0.9 + 0.2 * noise(t, e, 40, 6, 5)), Math.sin(a) * rr); const g = 0.75 + 0.5 * fA((t * 8) % 1, e), gr = smooth(0.42, 0.56, noise(t, e, 60, 9, 8) * 0.6 + noise(t, e, 170, 2, 24) * 0.45); C.push(mix(col[0] * g, 0.05, gr), mix(col[1] * g, 0.065, gr), mix(col[2] * g, 0.025, gr)); if (i < n && k < 6) { const o = i * 7 + k; ix.push(o, o + 7, o + 1, o + 1, o + 7, o + 8); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); m.userData.noAO = true; out.push(m); };
  mk(-0.75, 1.5, 620, 92, 0.13, [0.2, 0.17, 0.1]); mk(-1.25, 1.9, 1250, 250, 0.47, [0.16, 0.16, 0.13]); mk(2.35, 3.0, 1500, 190, 0.71, [0.2, 0.17, 0.13]); mk(-1.9, -1.45, 1300, 210, 0.29, [0.2, 0.17, 0.13]); mk(3.35, 3.75, 1800, 150, 0.85, [0.2, 0.17, 0.13]); return out;
}

export function buildWorld(stage, T, small) {
  const { scene, renderer } = stage, S = surfaces(), land = makeLand(T), group = new THREE.Group(); scene.add(group); scene.fog = new THREE.FogExp2(0xffffff, FOG);
  // sky light is blocked under the gallery roof and the village arch
  { const p = []; for (let k = 0; k <= 7; k++) { const i = Math.round(mix(T.gal[0] + 3, T.gal[1] - 3, k / 7)); p.push(`vec3(${T.x[i].toFixed(2)}, ${T.y[i].toFixed(2)}, ${T.z[i].toFixed(2)})`); }
    const a = [T.gate - 1, T.gate + 1].map((i) => `vec3(${T.x[i].toFixed(2)}, ${T.y[i].toFixed(2)}, ${T.z[i].toFixed(2)})`);
    THREE.ShaderChunk.aomap_fragment += `\n#ifdef STANDARD\n { vec3 owp = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition; vec3 gp[8] = vec3[8](${p.join(', ')}); float od = 99.0; for (int i = 0; i < 7; i++) { vec2 ga = gp[i].xz, gb = gp[i + 1].xz - ga, gq = owp.xz - ga; od = min(od, length(gq - gb * clamp(dot(gq, gb) / dot(gb, gb), 0.0, 1.0))); }
      float yy = owp.y - ${T.y[T.gal[0] + 30].toFixed(2)}; float oc = mix(0.36, 1.0, max(smoothstep(3.6, 8.2, od), smoothstep(5.6, 6.2, yy))); vec2 aa = ${a[0]}.xz, ab = ${a[1]}.xz - aa, aq = owp.xz - aa; float ad = length(aq - ab * clamp(dot(aq, ab) / dot(ab, ab), 0.0, 1.0)); oc *= mix(0.42, 1.0, max(smoothstep(2.6, 6.5, ad), smoothstep(5.0, 5.6, owp.y - ${T.y[T.gate].toFixed(2)})));
      reflectedLight.indirectDiffuse *= oc; reflectedLight.indirectSpecular *= oc;
      #if defined( USE_CLEARCOAT )
        clearcoatSpecularIndirect *= oc;
      #endif
    }\n#endif`; }

  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 40, 24), skyMaterial(false)); sky.frustumCulled = false; sky.renderOrder = -5; sky.userData.noAO = true; scene.add(sky);
  { const es = new THREE.Scene(), m = skyMaterial(true); m.vertexShader = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 40, 24), m)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 100).texture; pm.dispose(); scene.environmentIntensity = 0.92; }

  // light 0: sun with a shadow map of the whole headland, drawn once. light 1: no light, only the cars' shadows.
  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_POWER), mid = V(-14, 14, -8); sun.position.copy(mid).addScaledVector(SUN, 260); sun.target.position.copy(mid); sun.castShadow = true; const q = small ? 2048 : 4096; sun.shadow.mapSize.set(q, q); sun.shadow.radius = small ? 1.4 : 2; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.16; Object.assign(sun.shadow.camera, { left: -118, right: 118, top: 78, bottom: -72, near: 20, far: 520 });
  const cars = new THREE.DirectionalLight(0x000000, 1); cars.castShadow = true; cars.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); cars.shadow.radius = 2.2; cars.shadow.bias = -0.0008; cars.shadow.normalBias = 0.02; Object.assign(cars.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 130 });
  scene.add(sun, sun.target, cars, cars.target);

  const mirror = new Mirror(stage, { y: 0, scale: 0.5 }), rd = road(T, S, mirror), tr = terrain(T, land, S), water = sea(land, S); group.add(rd, tr); scene.add(water, ...distance(S)); mirror.hide.push(rd, water);
  const bark = new THREE.MeshStandardMaterial({ ...S.bark, roughness: 1 }), plants = buildPlants(bark), extra = buildStructures({ scene, group, T, S, land, plants, bark });

  // ---------- planting ----------
  const r = rng(91), at = (i, side, e) => { const lat = side * (HW + (side > 0 ? T.wr[i] : T.wl[i]) + e); return [T.x[i] + T.nx[i] * lat, T.z[i] + T.nz[i] * lat]; }, clear = (x, z, d) => !extra.keep.some((k) => Math.hypot(k[0] - x, k[1] - z) < k[2] + d), put = (list, x, z, minE, o) => { const f = land.info(x, z); if (f.e < minE) return false; const y = land.height(x, z, f); if (y < 7 || f.c > -0.4) return false; const y2 = land.height(x + 0.7, z + 0.4); if (Math.abs(y2 - y) > 1.1 * (o.steep || 0.6)) return false; list.push({ x, y, z, ry: r() * 6.28, ...o }); return true; };
  const pines = [], olives = [], cyp = [], shrubs = [], dry = [], green = [];
  for (const [i, s, e, k] of [[838, 1, 3.4, 1.12], [22, 1, 4.6, 1.0], [70, 1, 5.5, 1.15], [118, -1, 2.6, 0.95], [126, 1, 4.5, 1.05], [240, -1, 3.8, 1.05], [262, 1, 5, 1.1], [318, -1, 4.5, 1.2], [398, -1, 5.5, 1.1], [470, -1, 6, 1.2], [560, -1, 6, 1.0], [708, -1, 5, 1.15], [742, 1, 5, 1.05], [778, -1, 4, 1.1], [806, 1, 6, 1.2], [812, -1, 3, 0.9]]) { const [x, z] = at(i, s, e); if (clear(x, z, 2)) put(pines, x, z, 2, { s: k * 0.95, rx: (r() - 0.5) * 0.12, rz: 0.06 + r() * 0.08, steep: 9, c: [0.9 + r() * 0.2, 0.9 + r() * 0.2, 0.9] }); }
  for (let k = 0; k < 4200 && olives.length < 118; k++) { const x = mix(-48, 150, r()), z = mix(-128, 112, r()); if (clear(x, z, 3.4) && !olives.some((o) => Math.hypot(o.x - x, o.z - z) < 5.6)) put(olives, x, z, 3.2, { s: 0.85 + r() * 0.45, c: [0.85 + r() * 0.25, 0.9 + r() * 0.2, 0.85 + r() * 0.2] }); }
  for (const [i, s, e] of [[592, -1, 4], [595, -1, 5.6], [672, -1, 4], [676, -1, 5], [680, -1, 4.2], [600, 1, 5], [330, -1, 4], [335, -1, 5.2], [445, 1, 4.6], [449, 1, 5.8], [453, 1, 4.6]]) { const [x, z] = at(i, s, e); if (clear(x, z, 0.8)) put(cyp, x, z, 1.5, { s: 0.9 + r() * 0.35, steep: 9, c: [0.62, 0.72, 0.6] }); }
  for (let k = 0; k < 2400 && shrubs.length < 640; k++) { const i = Math.floor(r() * T.N), s = r() < 0.5 ? 1 : -1, [x, z] = at(i, s, 0.8 + Math.pow(r(), 1.7) * 26); if (clear(x, z, 0.8)) { const h = r(); put(shrubs, x, z, 0.75, { s: 0.45 + r() * r() * 1.35, sy: 0.75 + r() * 0.4, steep: 2.4, c: h < 0.25 ? [1.5, 1.3, 1.0] : h < 0.5 ? [1.0, 1.15, 1.2] : [1, 1, 0.9] }); } }
  for (let k = 0; k < 420; k++) { const x = mix(50, 235, r()), z = mix(-150, 150, r()); if (land.n1(x, z, 90) > 0.46 && clear(x, z, 2)) put(shrubs, x, z, 6, { s: 1.4 + r() * 2.2, sy: 0.8 + r() * 0.3, steep: 3, c: r() < 0.5 ? [0.8, 0.85, 0.75] : [1.05, 1, 0.8] }); }
  const gn = small ? 6500 : 17000; for (let k = 0; k < gn; k++) { const i = Math.floor(r() * T.N), s = r() < 0.5 ? 1 : -1, e = -0.75 + Math.pow(r(), 1.9) * 26, [x, z] = at(i, s, e); if (land.n1(x, z, 37) < 0.4 && e > 0) continue; if (!clear(x, z, 0.2) || land.inGal(i) > 0.5 && e < 2) continue; const wide = (s > 0 ? T.wr[i] : T.wl[i]) + e > 0.65; if (!wide) continue; const g = land.n2(x, z, 29) > 0.52; const f = land.info(x, z), y = f.e < 1.4 ? T.y[f.i] - (f.e < 0.3 ? 0.07 : 0.2) : land.height(x, z, f); if (f.e < -0.8 || y < 9 || f.c > 0) continue; const b = 0.75 + r() * 0.5; (g ? green : dry).push({ x, y, z, ry: r() * 6.28, s: (e < 0 ? 0.35 : 0.65) + r() * 0.6, c: [b, b, b] }); }
  const leaves = []; for (const [k, l, o] of [[plants.pine, pines], [plants.olive, olives], [plants.cypress, cyp], [plants.shrub, shrubs], [plants.dry, dry, { cast: false }], [plants.green, green, { cast: false }], [plants.flower, extra.flowers]]) if (l.length) leaves.push(...plant(scene, k, l, bark, o));
  mirror.hide.push(...leaves.filter((m) => m.material === plants.dry.m || m.material === plants.green.m));

  // bake the big shadow map once, then static things stop casting
  const bake = () => { const rt = new THREE.WebGLRenderTarget(8, 8), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 5); cam.position.set(0, 400, 0); cam.lookAt(0, 500, 0); sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); rt.dispose(); scene.traverse((o) => { if (o.castShadow && o.isMesh) o.castShadow = false; }); mirror.warm = true; };
  const focus = V(0, 0, 0);
  return { S, land, mirror, road: rd, plants, sun, cars, bake, sky, extra,
    update(dt, t, p, cam) { G.time.value = t; sky.position.copy(cam.position); focus.set(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10); cars.target.position.copy(focus); cars.position.copy(focus).addScaledVector(SUN, 60); mirror.y = p.roadY; rd.userData.plane.value = p.roadY; extra.update(dt, t); } };
}
