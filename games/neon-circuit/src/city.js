// The road and everything beside it. All of it is laid out along the centre line the game generates:
// `Path` integrates segment curvature into positions, ribbons and props are placed on top of it.
import { THREE, RoundedBoxGeometry, noise, fbm, cells, pbr, lerp3, Batch, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';
import { SOUND_PIXEL } from '../../../arcade/gfx/stage.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const M = 1.5, HALF = 4.4, BACK = 16, AHEAD = 226, LAMP = 20, LAMP_H = 8.4, LAMP_X = 3.5, BEND = 0.003, WRAP = 480;
const ROWS = BACK + AHEAD + 1, PER = WRAP / M;
export const hash = (n, k = 0) => { let t = Math.imul(n | 0, 0x9E3779B1) ^ Math.imul(k + 11, 0x85EBCA6B); t = Math.imul(t ^ (t >>> 15), 0x2C1B3C6D); t = Math.imul(t ^ (t >>> 12), 0x297A2D39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };

// Centre line in metres with the player at the origin, heading along -z.
export class Path {
  constructor() { this.x = new Float32Array(ROWS); this.z = new Float32Array(ROWS); this.h = new Float32Array(ROWS); this.sign = new Int8Array(ROWS); this.i0 = 0; }
  update(track, seg) {
    const i0 = this.i0 = Math.floor(seg), f = seg - i0, { x, z, h } = this, c0 = track.at(i0).curve * BEND;
    h[BACK] = -f * c0; x[BACK] = -Math.sin(-f * c0 / 2) * f * M; z[BACK] = Math.cos(f * c0 / 2) * f * M;
    for (let j = BACK; j < ROWS - 1; j++) { const s = track.at(i0 + j - BACK), c = s.curve * BEND, m = h[j] + c / 2; this.sign[j] = s.sign; h[j + 1] = h[j] + c; x[j + 1] = x[j] + Math.sin(m) * M; z[j + 1] = z[j] - Math.cos(m) * M; }
    for (let j = BACK; j > 0; j--) { const c = i0 + j - 1 - BACK < 0 ? 0 : track.at(i0 + j - 1 - BACK).curve * BEND; h[j - 1] = h[j] - c; const m = h[j] - c / 2; x[j - 1] = x[j] - Math.sin(m) * M; z[j - 1] = z[j] + Math.cos(m) * M; }
    this.seg = seg;
  }
  // pose at an absolute segment position and lateral offset in metres
  at(seg, lat, out = {}) { const f = clamp(seg - this.i0 + BACK, 0, ROWS - 1.001), j = Math.floor(f), t = f - j, h = mix(this.h[j], this.h[j + 1], t); out.h = h; out.x = mix(this.x[j], this.x[j + 1], t) + Math.cos(h) * lat; out.z = mix(this.z[j], this.z[j + 1], t) + Math.sin(h) * lat; out.d = f - BACK; return out; }
  has(seg) { const j = seg - this.i0 + BACK; return j > 0.5 && j < ROWS - 2; }
}

// A profile [[lateral, height], ...] swept along the path; hard = separate normals per face
class Ribbon {
  constructor(profile, mat, o = {}) {
    const P = []; let u = 0;
    for (let i = 0; i < profile.length - 1; i++) { const a = profile[i], b = profile[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; P.push([a[0], a[1], n, u], [b[0], b[1], n, u + l]); u += l; }
    this.P = P; const C = P.length, g = this.g = new THREE.BufferGeometry(), ix = [];
    this.pos = new Float32Array(C * ROWS * 3); this.nor = new Float32Array(C * ROWS * 3); this.uv = new Float32Array(C * ROWS * 2);
    for (let j = 0; j < ROWS - 1; j++) for (let k = 0; k < C; k += 2) { const a = j * C + k; ix.push(a, a + 1, a + C, a + 1, a + C + 1, a + C); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.lat = !!o.lat;
  }
  update(p) {
    const base = Math.floor((p.i0 - BACK) / PER) * PER; let n = 0, t = 0;
    for (let j = 0; j < ROWS; j++) { const h = p.h[j], c = Math.cos(h), s = Math.sin(h), v = (p.i0 + j - BACK - base) * M;
      for (const q of this.P) { this.pos[n] = p.x[j] + c * q[0]; this.pos[n + 1] = q[1]; this.pos[n + 2] = p.z[j] + s * q[0]; this.nor[n] = c * q[2][0]; this.nor[n + 1] = q[2][1]; this.nor[n + 2] = s * q[2][0]; n += 3; this.uv[t] = this.lat ? q[0] : q[3]; this.uv[t + 1] = v; t += 2; } }
    for (const k of ['position', 'normal', 'uv']) this.g.attributes[k].needsUpdate = true;
  }
}

// ---------- wet asphalt ----------
function roadMaterial(mirror, lamps) {
  const t = pbr({ size: 1024, bump: 1.5, aniso: 16,
    height: (u, v) => { const c = cells(u, v, 110, 3), d = cells(u, v, 190, 6); return smooth(0.75, 0.15, c.d1) * (0.4 + 0.5 * c.id) + smooth(0.7, 0.2, d.d1) * 0.25 + fbm(u, v, 5, 4, 2) * 0.35; },
    color: (u, v, h) => { const c = cells(u, v, 110, 3), g = 0.16 + 0.1 * fbm(u, v, 6, 4, 8) + (c.id > 0.86 ? 0.13 : c.id * 0.05) * smooth(0.5, 0.2, c.d1) - (1 - h) * 0.05; return [g * 1.02, g, g * 0.99]; },
    rough: (u, v, h) => 0.62 + 0.2 * fbm(u, v, 9, 3, 5) - 0.1 * h });
  const N = 256, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4; d[i] = fbm(u, v, 5, 6, 31) * 255; d[i + 1] = fbm(u, v, 12, 4, 47) * 255; d[i + 2] = noise(u, v, 128, 60, 4) * 255; d[i + 3] = smooth(0.012, 0.0, Math.abs(fbm(u, v, 5, 4, 71) - 0.5)) * 255; }
  const nt = new THREE.DataTexture(d, N, N); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = THREE.LinearFilter; nt.minFilter = THREE.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.anisotropy = 8; nt.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ ...t, roughness: 1, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.6 }); t.map.repeat.set(1 / 3, 1 / 3); t.normalMap.repeat.set(1 / 3, 1 / 3); t.roughnessMap.repeat.set(1 / 3, 1 / 3);
  const U = m.userData.U = { tN: { value: nt }, rowS: { value: 0 }, heroP: { value: new THREE.Vector4() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirror.uniforms, lamps, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mirrorMat; varying vec4 vMir; varying vec3 vWp; varying vec2 vR;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 mwp = modelMatrix * vec4(transformed, 1.0); vWp = mwp.xyz; vMir = mirrorMat * mwp; vR = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${SOUND_PIXEL} uniform sampler2D tMirror, tN; uniform float mirrorOn, mTime, rowS; uniform vec4 lampA; varying vec4 vMir; varying vec3 vWp; varying vec2 vR; float wetK, pud; vec4 nz;
      float band(float d, float w){ float a = fwidth(d); return 1.0 - smoothstep(w - a * 0.5, w + a, abs(d)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        nz = texture2D(tN, vR / vec2(20.0, 24.0)); vec4 n2 = texture2D(tN, vR / vec2(6.0, 8.0) + 0.37); float x = vR.x, ax = abs(x);
        float rut = 0.0; for (int i = -1; i <= 1; i++) { float c = float(i) * ${(HALF * 2 / 3).toFixed(3)}; rut = max(rut, max(exp(-pow((x - c - 0.78) * 3.2, 2.0)), exp(-pow((x - c + 0.78) * 3.2, 2.0)))); }
        pud = smoothstep(0.5, 0.6, nz.r * 0.75 + n2.g * 0.25 + rut * 0.07 + smoothstep(3.9, 6.4, ax) * 0.13); wetK = mix(0.55 + 0.3 * rut, 1.0, pud);
        diffuseColor.rgb *= mix(0.8, 1.15, n2.r) * (1.0 - 0.16 * rut); float seam = band(ax - 4.62, 0.012) + band(mod(vR.y + 0.4 * nz.g, 40.0) - 20.0, 0.02); float tar = smoothstep(0.35, 0.8, nz.a) * step(0.42, nz.g); diffuseColor.rgb *= 1.0 - 0.6 * clamp(seam + tar, 0.0, 1.0);
        // paint: worn thermoplastic lines, dashes 3 m on, 5 m off
        float dash = smoothstep(0.0, 0.04, mod(vR.y, 8.0)) * (1.0 - smoothstep(3.0, 3.04, mod(vR.y, 8.0)));
        float ln = max(band(ax - ${(HALF / 3).toFixed(3)}, 0.07) * dash, band(ax - 4.38, 0.075)); float wear = smoothstep(0.25, 0.5, n2.b * 0.35 + n2.g * 0.6 + 0.12); ln *= mix(0.4, 1.0, wear);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.41, 0.385), ln); diffuseColor.rgb *= mix(1.0, 0.5, wetK * (1.0 - ln * 0.8));
        // shoulder: grit and leaves against the barrier
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.04, 0.03), smoothstep(5.7, 6.5, ax + n2.g * 0.8 - 0.4) * 0.7);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * mix(0.9, 0.6, wetK), 0.06, pud); roughnessFactor = mix(roughnessFactor, 0.42, ln * (1.0 - pud));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 rp = vWp.xz * 5.0; vec2 rip = vec2(0.0); vec2 q0 = vec2(vR.x, vR.y) * 2.6; for (int k = 0; k < 2; k++) { vec2 q = q0 + float(k) * 17.3, id = floor(q), f = fract(q) - 0.5; float hs = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5), ph = fract(mTime * 1.1 + hs); f -= (vec2(fract(hs * 57.0), fract(hs * 131.0)) - 0.5) * 0.5; float l = length(f); rip += f / (l + 0.01) * sin((l - ph * 0.45) * 60.0) * exp(-abs(l - ph * 0.45) * 26.0) * (1.0 - ph) * step(0.35, hs); }
          float near = exp(vMir.w * -0.05); vec3 wn0 = normalize((viewMatrix * vec4(-rip.x * 0.12 * near, 1.0, -rip.y * 0.12 * near, 0.0)).xyz); normal = normalize(mix(normal, wn0, max(pud, wetK * 0.55))); }`)
      .replace('#include <opaque_fragment>', `
        { // lamp pools beyond the reach of the real lights
          float z0 = (vR.y - rowS) / lampA.y, id = floor(z0 + 0.5), sd = mod(id, 2.0) < 0.5 ? 1.0 : -1.0, far = 0.0; float rel = -vWp.z; far = smoothstep(82.0, 116.0, length(vWp.xz));
          vec2 dl = vec2(vR.x - sd * lampA.w, (z0 - id) * lampA.y); outgoingLight += diffuseColor.rgb * vec3(1.0, 0.75, 0.5) * 3.0 * far * pow(1.0 / (1.0 + dot(dl, dl) / 70.0), 2.5);
          vec3 wn = inverseTransformDirection(normal, viewMatrix), vd = normalize(cameraPosition - vWp); float fr = 0.035 + 0.965 * pow(1.0 - clamp(dot(normalize(mix(wn, vec3(0.0, 1.0, 0.0), 0.5)), vd), 0.0, 1.0), 5.0);
          vec2 uv = vMir.xy / vMir.w; float rg = mix(0.5, 0.06, pud), dist = 1.0 / (1.0 + vMir.w * 0.03); uv += wn.xz * vec2(0.05, 0.09) * mix(0.8, 0.5, pud);
          float j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); vec3 mr = vec3(0.0); float w = 0.0;   // film over rough stone smears reflections toward the viewer
          for (int i = 0; i < 9; i++) { float o = (float(i) + j - 4.5) / 4.5, k = exp(-o * o * 1.8); vec2 q = uv + vec2(o * 0.006 * sin(o * 9.0), o * (0.17 * dist + 0.01)) * rg; mr += min(soundPixel(textureLod(tMirror, clamp(q, 0.002, 0.998), rg * 4.4).rgb), vec3(9.0)) * k; w += k; }
          mr /= w; float k = mirrorOn * mix(0.72, 1.0, pud) * (1.0 - ln * 0.55);
          outgoingLight -= reflectedLight.indirectSpecular * mix(0.85, 1.0, mirrorOn) + max(reflectedLight.directSpecular - 1.2, 0.0); outgoingLight = mix(outgoingLight, outgoingLight * (1.0 - fr) + mr * fr, k); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'ncroad'; return m;
}

// ---------- building faces ----------
function facadeMaterial() {
  const t = pbr({ size: 512, bump: 1.2, height: (u, v) => { const r = Math.floor(v * 32), x = (u * 16 + (r % 2) * 0.5) % 1, y = (v * 32) % 1; const mortar = Math.min(smooth(0, 0.06, x) * smooth(1, 0.94, x), smooth(0, 0.12, y) * smooth(1, 0.88, y)); return mortar * 0.6 + fbm(u, v, 20, 4) * 0.4; }, color: (u, v, h) => { const r = Math.floor(v * 32), i = Math.floor(u * 16 + (r % 2) * 0.5) % 16, k = 0.5 + 0.35 * fbm(u, v, 5, 5, 4) + 0.2 * (noise(i / 16, r / 32, 16, 9, 32) - 0.5) - (h < 0.35 ? 0.15 : 0); return [k, k, k]; }, rough: (u, v) => 0.75 + 0.2 * fbm(u, v, 8, 3) });
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; flat varying float vS; varying vec3 vP; flat varying vec3 vN0, vD;').replace('#include <uv_vertex>', `#include <uv_vertex>
      { vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position * sc; vD = sc; vN0 = normal; vS = seed; vec2 fu = abs(normal.x) > 0.5 ? vec2(vP.z * normal.x, vP.y) : vec2(-vP.x * normal.z, vP.y); if (abs(normal.y) > 0.5) fu = vP.xz; vMapUv = fu / 4.0; vNormalMapUv = vMapUv; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vS; varying vec3 vP; flat varying vec3 vN0, vD; vec3 winE; float glK;
      float h1(float n){ return fract(sin(n * 91.345) * 47453.5); } float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + vS * 41.0) * 43758.5); }
      float bx(vec2 p, vec2 a, vec2 b){ vec2 w = fwidth(p) + 1e-4, q = smoothstep(a - w * 0.5, a + w * 0.5, p) * (1.0 - smoothstep(b - w * 0.5, b + w * 0.5, p)); return q.x * q.y; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        winE = vec3(0.0); glK = 0.0; float st = h1(vS * 3.7); vec3 wall = st < 0.35 ? vec3(0.23, 0.155, 0.125) : st < 0.7 ? vec3(0.33, 0.32, 0.30) : vec3(0.12, 0.13, 0.15); wall *= 0.75 + 0.5 * h1(vS * 9.1); diffuseColor.rgb *= wall;
        if (abs(vN0.y) < 0.5) {
          float hw = abs(vN0.x) > 0.5 ? vD.z : vD.x, along = abs(vN0.x) > 0.5 ? vP.z * vN0.x : -vP.x * vN0.z; float fl = st < 0.7 ? 3.3 : 3.7, bay = hw / max(1.0, floor(hw / (st < 0.35 ? 2.3 : st < 0.7 ? 2.9 : 1.6) + 0.5)); vec2 g = vec2((along + hw * 0.5) / bay, (vP.y - 4.4) / fl), id = floor(g), f = fract(g); float face = dot(vN0, vec3(3.0, 0.0, 5.0));
          vec2 a = st < 0.35 ? vec2(0.24, 0.24) : st < 0.7 ? vec2(0.07, 0.3) : vec2(0.03, 0.08), b = st < 0.35 ? vec2(0.76, 0.84) : st < 0.7 ? vec2(0.93, 0.86) : vec2(0.97, 0.97);
          float grime = texture2D(map, vMapUv * vec2(0.7, 0.05)).r; diffuseColor.rgb *= 0.55 + 0.8 * grime;
          if (vP.y > 4.4 && vP.y < vD.y - 0.9) {
            float win = bx(f, a, b), frame = win - bx(f, a + vec2(0.03, 0.025), b - vec2(0.03, 0.025)); float r = h2(id + face * 13.0), rf = h2(vec2(id.y, face * 7.0)); float lit = step(st > 0.6 ? (rf > 0.72 ? 0.25 : 0.9) : 0.7, r);
            vec2 q = (f - a) / (b - a); float tone = h2(id + 5.0); vec3 lc = tone < 0.66 ? vec3(1.0, 0.62, 0.30) : tone < 0.9 ? vec3(1.0, 0.84, 0.62) : vec3(0.62, 0.8, 1.0);
            float room = mix(0.35, 1.0, smoothstep(0.0, 1.0, q.y)) * (0.75 + 0.5 * h2(id + 9.0)); room += 1.6 * exp(-dot((q - vec2(0.3 + 0.4 * tone, 0.86)) * vec2(3.0, 9.0), (q - vec2(0.3 + 0.4 * tone, 0.86)) * vec2(3.0, 9.0))); float cur = step(0.55, h2(id + 3.0)) * (step(q.x, 0.24) + step(0.78, q.x)); room *= 1.0 - 0.55 * clamp(cur, 0.0, 1.0); room *= 1.0 - 0.75 * step(q.y, 0.35 * h2(id + 21.0) * step(0.2, fract(q.x * 2.3 + tone))); if (h2(id + 31.0) > 0.7) room *= mix(0.5, 1.0, step(0.5, fract(q.y * 14.0)));
            float mull = bx(vec2(q.x, 0.5), vec2(st < 0.35 ? 0.47 : 0.325, 0.0), vec2(st < 0.35 ? 0.53 : 0.345, 1.0)) * (st < 0.7 ? 1.0 : 0.0); frame = clamp(frame + mull * win, 0.0, 1.0);
            glK = win * (1.0 - frame); float px = max(fwidth(g.x), fwidth(g.y)); winE = mix(lc * room * lit * glK * 0.8, vec3(1.0, 0.7, 0.42) * 0.2 * h2(vec2(id.y, 3.0)) * (a.y > 0.2 ? 0.55 : 1.0), smoothstep(0.22, 0.75, px)); glK *= 1.0 - smoothstep(0.2, 0.6, px); frame *= 1.0 - smoothstep(0.1, 0.35, px); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.016, 0.022), glK); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), frame);
            diffuseColor.rgb *= 1.0 - 0.35 * bx(vec2(f.x, f.y), vec2(a.x, 0.0), vec2(b.x, a.y)) * smoothstep(0.0, a.y, f.y);
          } else if (vP.y < 4.2 && vP.y > 0.25) {   // shop fronts and shutters
            float sh = floor((along + hw * 0.5) / (hw / 2.0)), r = h2(vec2(sh, face + 77.0)); vec2 q = vec2(fract((along + hw * 0.5) / (hw / 2.0)), vP.y / 4.2); float win = bx(q, vec2(0.05, 0.1), vec2(0.95, 0.72)), fas = bx(q, vec2(0.03, 0.77), vec2(0.97, 0.96));
            vec3 tint = r < 0.5 ? vec3(1.0, 0.72, 0.42) : r < 0.72 ? vec3(0.75, 0.9, 1.0) : vec3(1.0, 0.5, 0.35); if (r > 0.8) { float rib = fract(vP.y * 9.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.17, 0.18) * (0.5 + 0.6 * rib), win); }
            else { float bars = max(band1(q.x, 4.0), step(abs(q.y - 0.52), 0.008)); glK = win * (1.0 - bars); vec2 sg = vec2(q.x * 70.0, q.y * 11.0), si = floor(sg), sf = fract(sg); float shelf = step(q.y, 0.46) * step(0.1, q.y), it = step(sf.y, 0.3 + 0.55 * h2(si)) * smoothstep(0.0, 0.12, sf.x) * step(0.12, h2(si + 3.0)), goods = 0.15 + 0.75 * h2(si + 7.0); vec3 gc = mix(vec3(1.0), 0.5 + 0.5 * cos(6.28 * (h2(si + 5.0) + vec3(0.0, 0.33, 0.67))), 0.45 * shelf * it); if (h2(vec2(sh, 9.0)) > 0.45) { shelf = 0.0; gc = vec3(1.0) * (0.35 + 0.65 * smoothstep(0.05, 0.6, q.y)) * (0.8 + 0.3 * step(0.5, fract(q.x * 3.0 + 0.2))); vec2 pd = vec2((fract(q.x * 7.0) - 0.5) / 7.0 * 8.0, (q.y - 0.56) * 4.2); gc += 3.0 * exp(-dot(pd, pd) * 90.0); float pr = h2(vec2(floor(q.x * 13.0), 2.0)); gc *= 1.0 - 0.85 * step(0.55, pr) * step(length(vec2((fract(q.x * 13.0) - 0.5) * 1.6, max(0.0, q.y - 0.3) * 6.0)), 0.42) ; gc *= 1.0 - 0.7 * step(q.y, 0.24) * step(0.3, h2(vec2(floor(q.x * 5.0), 6.0))); }
              winE = gc * tint * glK * (mix(0.5, mix(0.3, 0.5 * goods, it), shelf) + 1.6 * step(0.66, q.y) * step(q.y, 0.685)) * (0.55 + 0.45 * smoothstep(0.1, 0.7, q.y)) * (r < 0.35 ? 0.5 : 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), win); }
            winE += tint * fas * 0.05; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03) + 0.07 * tint * h2(vec2(sh, 4.0)), fas);
          } } else diffuseColor.rgb = vec3(0.04);`)
      .replace('float bx(', 'float band1(float x, float n){ float d = abs(fract(x * n) - 0.5) / n; return smoothstep(0.5 / n - 0.012, 0.5 / n - 0.006, d); }\n      float bx(')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.08, glK);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, max(glK, st > 0.35 ? 0.85 : 0.0)));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += winE;')
      .replace('#include <opaque_fragment>', 'outgoingLight -= reflectedLight.indirectSpecular * glK * 0.88;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'ncfacade'; return m;
}

// ---------- signs: an atlas painted on canvas ----------
const BLADES = [['HOTEL ORIEL', '#ff3d5a'], ['NOODLE BAR', '#ffb03a'], ['VINYL ROOM', '#38c8ff'], ['CAFE LUMEN', '#ffe2a8'], ['PEARL BATHS', '#6af0d0'], ['PARKING', '#4aa0ff'], ['KARAOKE', '#ff5cb8'], ['ALL NIGHT', '#ff8030']];
const WIDES = [['Lucky Fin', 'SUSHI TILL 4', '#ff5040'], ['Tidewater', 'GRAND CINEMA', '#ffc860'], ['Marlowe & Daughters', 'TAILORS', '#f4ead0'], ['Station Nine', 'BILLIARDS', '#40d0a0']];
const GANTRY = [['Harbour Tunnel', 'Old Quay', '4'], ['Cinder Street', 'Northgate', '9'], ['Lantern Hill', 'Ring Road', '12']];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); const F = '"Rubik", "Helvetica Neue", Arial, sans-serif';
  BLADES.forEach(([txt, col], i) => {   // 128 x 640 cells
    const x = i * 128; g.save(); g.fillStyle = '#0b0c10'; g.fillRect(x, 0, 128, 640); g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 16; g.strokeRect(x + 11, 11, 106, 618); g.textAlign = 'center'; g.textBaseline = 'middle'; const ch = [...txt], st = 590 / ch.length; g.font = '700 ' + Math.min(72, st * 0.98) + 'px ' + F; g.fillStyle = col;
    ch.forEach((q, k) => { const y = 26 + (k + 0.5) * st; g.fillText(q, x + 64, y); g.save(); g.shadowBlur = 0; g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.font = '500 ' + Math.min(66, st * 0.9) + 'px ' + F; g.fillText(q, x + 64, y); g.restore(); }); g.restore();
  });
  WIDES.forEach(([a, b, col], i) => { const x = 1024 + (i % 2) * 512, y = Math.floor(i / 2) * 256; g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip(); const gr = g.createLinearGradient(x, y, x, y + 256); gr.addColorStop(0, '#15161c'); gr.addColorStop(1, '#08090c'); g.fillStyle = gr; g.fillRect(x, y, 512, 256); g.textAlign = 'center'; g.shadowColor = col; g.shadowBlur = 14; g.fillStyle = col; let fs = 84; g.font = 'italic 700 ' + fs + 'px ' + F; while (g.measureText(a).width > 450) g.font = 'italic 700 ' + (fs -= 4) + 'px ' + F; g.fillText(a, x + 256, y + 128); g.font = '500 38px ' + F; g.letterSpacing = '6px'; g.fillText(b, x + 256, y + 200); g.strokeStyle = col; g.lineWidth = 4; g.strokeRect(x + 14, y + 14, 484, 228); g.restore(); });
  GANTRY.forEach(([a, b, n], i) => { const y = 640 + i * 128, x = 0; g.save(); g.translate(x, y); g.fillStyle = '#0c4a34'; g.fillRect(0, 0, 768, 128); g.strokeStyle = '#e8efe8'; g.lineWidth = 4; g.beginPath(); g.roundRect(6, 6, 756, 116, 14); g.stroke(); g.fillStyle = '#eef4ee'; g.textBaseline = 'middle'; g.font = '600 46px ' + F; g.fillText(a, 34, 42); g.fillText(b, 34, 90); g.textAlign = 'center'; g.fillStyle = '#e9b93a'; g.beginPath(); g.roundRect(500, 26, 92, 76, 8); g.fill(); g.fillStyle = '#16180f'; g.font = '700 54px ' + F; g.fillText(n, 546, 67); g.strokeStyle = '#eef4ee'; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(680, 98); g.lineTo(680, 34); g.moveTo(654, 58); g.lineTo(680, 32); g.lineTo(706, 58); g.stroke(); g.restore(); });
  // chevron board, 256 x 256
  g.fillStyle = '#0a0a0a'; g.fillRect(1024, 512, 256, 256); g.strokeStyle = '#ffb52e'; g.lineWidth = 40; g.lineJoin = 'miter'; for (const o of [0, 104]) { g.beginPath(); g.moveTo(1066 + o, 545); g.lineTo(1138 + o, 640); g.lineTo(1066 + o, 735); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const uvBox = (x, y, w, h) => [x / 2048, 1 - (y + h) / 1024, w / 2048, h / 1024];

const boxG = (w, h, d, x, y, z, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).translate(x, y, z);
const tube = (pts, r, n = 40, rs = 10) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, rs);
const join = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));

export class City {
  constructor(scene, mirror, lampU) {
    this.path = new Path(); this.scene = scene; const path = this.path; this.items = {};
    const road = this.road = roadMaterial(mirror, lampU), xs = []; for (let i = 0; i <= 12; i++) xs.push([-6.62 + 13.24 * i / 12, 0]); this.ribbons = [new Ribbon(xs, road, { lat: true })];
    const conc = pbr({ size: 512, bump: 1.6, height: (u, v) => fbm(u, v, 9, 6, 2) * 0.7 - (cells(u, v, 22, 4).d1 < 0.13 && noise(u, v, 22, 8) > 0.5 ? 0.5 : 0) + noise(u, v, 128, 3) * 0.12, color: (u, v, h) => { const k = clamp(0.24 + 0.2 * h + 0.12 * (fbm(u, v, 4, 4, 9) - 0.5)), s = smooth(0.55, 0.75, fbm(u, v, 14, 4, 21, 2)); return lerp3([k * 1.03, k, k * 0.94], [0.1, 0.09, 0.08], s * 0.65); }, rough: (u, v) => 0.45 + 0.35 * fbm(u, v, 6, 4, 7) });
    for (const k of ['map', 'normalMap', 'roughnessMap']) conc[k].repeat.set(0.4, 0.25);
    const cm = new THREE.MeshStandardMaterial({ ...conc, roughness: 1 }); cm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvB = vec2(position.y, uv.y);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <map_fragment>', '#include <map_fragment>\nfloat jt = abs(mod(vB.y, 6.0) - 3.0); diffuseColor.rgb *= (1.0 - 0.85 * (1.0 - smoothstep(0.012, 0.03 + fwidth(vB.y), jt))) * mix(0.45, 1.0, smoothstep(0.0, 0.35, vB.x));'); }; cm.customProgramCacheKey = () => 'ncbar';
    const L = [[-6.45, 0], [-6.5, 0.08], [-6.68, 0.34], [-6.78, 0.86], [-7.0, 0.86], [-7.1, 0.34], [-7.3, 0]], flip = (l) => l.map(([x, y]) => [-x, y]).reverse();
    const barL = [...L].reverse(); this.ribbons.push(new Ribbon(barL, cm), new Ribbon(flip(barL), cm));
    const steel = this.steel = new THREE.MeshStandardMaterial({ color: 0x8f959b, metalness: 0.9, roughness: 0.38 }), dark = this.dark = new THREE.MeshStandardMaterial({ color: 0x16181b, metalness: 0.5, roughness: 0.5 });
    const rail = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI * i / 4 + Math.PI; rail.push([-6.9 + Math.cos(a) * 0.055, 1.16 + Math.sin(a) * 0.055]); } this.ribbons.push(new Ribbon(rail, steel), new Ribbon(flip(rail), steel));
    const pave = new THREE.MeshStandardMaterial({ ...conc, color: 0x5a5d64, roughness: 1, envMapIntensity: 0.12 }); pave.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvB = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <map_fragment>', '#include <map_fragment>\nvec2 sl = vec2(vB.x + 0.3 * step(1.0, mod(vB.y, 2.0)), vB.y); vec2 sf = abs(fract(sl / vec2(0.6, 1.0)) - 0.5) * vec2(0.6, 1.0); vec2 fw = fwidth(sl) + 0.004; float jn = max(smoothstep(0.3 - fw.x - 0.006, 0.3, sf.x), smoothstep(0.5 - fw.y - 0.006, 0.5, sf.y)); diffuseColor.rgb *= (1.0 - 0.6 * jn) * (0.8 + 0.35 * fract(sin(dot(floor(sl / vec2(0.6, 1.0)), vec2(12.9, 78.2))) * 4375.5));'); }; pave.customProgramCacheKey = () => 'ncpave'; this.pave = [new Ribbon([[-34, 0.1], [-11.4, 0.1], [-11.2, 0.06], [-7.3, -0.02]], pave), new Ribbon([[7.3, -0.02], [11.2, 0.06], [11.4, 0.1], [34, 0.1]], pave)]; this.ribbons.push(...this.pave);
    for (const r of this.ribbons) scene.add(r.mesh); mirror.hide.push(this.ribbons[0].mesh, ...this.pave.map((r) => r.mesh));

    const B = (g, m, n, o) => { const b = new Batch(g, m, n, { cast: false, receive: false, ...o }); scene.add(b); return b; };
    // street lamps: tapered mast, swept arm, LED head
    const mast = join([new THREE.CylinderGeometry(0.075, 0.12, 8.1, 14).translate(0, 4.05, 0), new THREE.CylinderGeometry(0.19, 0.22, 0.9, 14).translate(0, 0.45, 0), tube([[0, 7.9, 0], [-0.05, 8.35, 0], [-0.7, 8.66, 0], [-3.1, 8.72, 0]], 0.055), boxG(0.95, 0.09, 0.34, -3.5, 8.66, 0, 0.035), boxG(0.4, 0.07, 0.2, -3.4, 8.73, 0, 0.03), boxG(0.02, 0.34, 0.2, 0.13, 1.3, 0, 0.008)]);
    this.masts = B(mast, dark, 20); this.heads = B(boxG(0.8, 0.02, 0.24, -3.5, 8.6, 0, 0.006), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.54).multiplyScalar(9), fog: false }), 20, { color: false }); this.heads.userData.noAO = true;
    this.cones = B(new THREE.ConeGeometry(4.6, 8.4, 40, 1, true).translate(-3.5, 4.35, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float y; varying vec3 n, v; varying float d; void main(){ y = position.y / 8.5; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0); n = normalize(normalMatrix * mat3(instanceMatrix) * normal); v = normalize(-p.xyz); d = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float y; varying vec3 n, v; varying float d; void main(){ float e = pow(abs(dot(normalize(n), normalize(v))), 1.6); gl_FragColor = vec4(vec3(1.0, 0.75, 0.5) * 0.11 * e * pow(clamp(y, 0.0, 1.0), 2.2) * smoothstep(6.0, 22.0, d) * exp(-d * 0.006), 1.0); }' }), 20, { color: false }); this.cones.userData.noAO = true;
    this.posts = B(join([new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10).translate(0, 1.0, 0), boxG(0.16, 0.02, 0.16, 0, 0.87, 0, 0.005)]), steel, 170);
    this.refl = B(boxG(0.02, 0.1, 0.09, 0, 0.68, 0, 0.008), new THREE.MeshBasicMaterial({ color: 0xffffff }), 120); this.refl.userData.noAO = true;
    this.studs = B(boxG(0.1, 0.018, 0.09, 0, 0.012, 0, 0.006), new THREE.MeshBasicMaterial({ color: 0xffffff }), 130); this.studs.userData.noAO = true;

    // buildings: shaded boxes plus ledges, plant, awnings
    const fg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(130), 1); fg.setAttribute('seed', this.seeds); this.blds = B(fg, facadeMaterial(), 130, { color: false });
    const ledge = new THREE.MeshStandardMaterial({ ...conc, color: 0x8a8580, roughness: 0.9 }); this.ledges = B(new THREE.BoxGeometry(1, 1, 1), ledge, 420); this.plant = B(join([boxG(1, 0.8, 1, 0, 0.4, 0), new THREE.CylinderGeometry(0.33, 0.33, 0.1, 20).translate(0, 0.84, 0)]), steel, 260); this.awn = B(new THREE.BoxGeometry(1, 0.06, 1.3).rotateX(0.32), new THREE.MeshStandardMaterial({ roughness: 0.8 }), 90);

    // signs
    const atlas = signAtlas(); const signMat = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: true }); signMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = cell.xy + uv * cell.zw;'); }; signMat.customProgramCacheKey = () => 'ncsign';
    const pg = new THREE.PlaneGeometry(1, 1); this.cell = new THREE.InstancedBufferAttribute(new Float32Array(90 * 4), 4); pg.setAttribute('cell', this.cell); this.signs = B(pg, signMat, 90); this.signs.userData.noAO = true; this.sbox = B(new THREE.BoxGeometry(1, 1, 1), dark, 120);
    this.truss = B((() => { const l = []; for (const y of [6.0, 6.9]) for (const z of [-0.3, 0.3]) l.push(new THREE.BoxGeometry(14.4, 0.09, 0.09).translate(0, y, z)); for (let i = 0; i < 12; i++) { const g = new THREE.BoxGeometry(0.05, 1.5, 0.05); g.rotateZ(i % 2 ? 0.92 : -0.92); l.push(g.clone().translate(-6.6 + i * 1.2, 6.45, 0.3), g.translate(-6.6 + i * 1.2, 6.45, -0.3)); } for (const k of [-1, 1]) l.push(new THREE.BoxGeometry(0.34, 7.1, 0.34).translate(k * 7.2, 3.5, 0), new THREE.BoxGeometry(0.6, 0.5, 0.6).translate(k * 7.2, 0.25, 0)); return join(l); })(), steel, 4);
    this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.p = {};
  }
  put(b, seg, lat, y = 0, ry = 0, sx = 1, sy = 1, sz = 1, col) { const p = this.path.at(seg, lat, this.p), o = this.o; o.position.set(p.x, y, p.z); o.rotation.set(0, -p.h + ry, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); b.add(o.matrix, col); return p; }
  sign(seg, lat, y, ry, w, h, cell, k = 1, back = true) { const i = this.signs.count; if (i >= this.signs.max) return; this.cell.setXYZW(i, ...cell); this.put(this.signs, seg, lat, y, ry, w, h, 1, this.c.setScalar(k)); if (back) { const p = this.p, o = this.o; o.position.set(p.x - Math.sin(-p.h + ry) * 0.09, y, p.z - Math.cos(-p.h + ry) * 0.09); o.rotation.set(0, -p.h + ry, 0); o.scale.set(w + 0.1, h + 0.1, 0.16); o.updateMatrix(); this.sbox.add(o.matrix); } }
  update(track, seg, t) {
    const P = this.path; P.update(track, seg); for (const r of this.ribbons) r.update(P);
    const lo = P.i0 - BACK + 1, hi = P.i0 + AHEAD - 3, c = this.c, all = [this.masts, this.heads, this.cones, this.posts, this.refl, this.studs, this.blds, this.ledges, this.plant, this.awn, this.signs, this.sbox, this.truss]; for (const b of all) b.begin();
    this.lamps = []; for (let n = Math.ceil(lo / LAMP); n * LAMP < hi; n++) { const sd = n & 1 ? -1 : 1, ry = sd > 0 ? 0 : Math.PI; this.put(this.masts, n * LAMP, sd * 7.05, 0, ry); this.put(this.heads, n * LAMP, sd * 7.05, 0, ry); this.put(this.cones, n * LAMP, sd * 7.05, 0, ry); const q = P.at(n * LAMP, sd * LAMP_X, {}); q.n = n; this.lamps.push(q); }
    for (let i = Math.ceil(lo / 2) * 2; i < Math.min(hi, P.i0 + 90); i += 2) for (const k of [-1, 1]) this.put(this.posts, i, k * 6.9);
    for (let i = Math.ceil(lo / 6) * 6; i < hi; i += 6) { const d = Math.max(0, i - seg), b = 0.25 + 2.4 * Math.exp(-d * 0.045) + 0.5; c.setRGB(b, b * 0.42, 0.02); this.put(this.refl, i, -6.72, 0, 0, 1, 1, 1, c); this.put(this.refl, i, 6.72, 0, 0, 1, 1, 1, c); }
    for (let i = Math.ceil(lo / 16) * 16; i < hi; i += 16 / 3) { const j = Math.round(i * 3) / 3, d = Math.max(0, j - seg), b = 0.2 + 1.6 * Math.exp(-d * 0.03); c.setRGB(b, b, b * 0.95); this.put(this.studs, j + 3.6, -HALF / 3, 0, 0, 1, 1, 1, c); this.put(this.studs, j + 3.6, HALF / 3, 0, 0, 1, 1, 1, c); }
    // buildings sit on fixed slots so they never change as the car passes
    const S = 11; for (let n = Math.ceil((lo + 6) / S); n * S < hi; n++) for (const k of [-1, 1]) {
      const id = n * 2 + (k > 0 ? 1 : 0), h = (q) => hash(id, q); if (h(1) < 0.06) continue; const w = 14.6 + h(2) * 1.6, d = 11 + h(3) * 7, H = h(4) < 0.22 ? 30 + h(5) * 26 : 9 + h(5) * 17, set = 12.4 + h(6) * 2.2, at = n * S, lat = k * (set + d / 2); const q = P.at(at, lat, {});
      if (this.blocked(q, at)) continue; this.seeds.setX(this.blds.count, h(7) * 97); this.put(this.blds, at, lat, 0, 0, d, H, w);
      const f = k * set, wall = c.setScalar(0.5 + h(8) * 0.5); this.put(this.ledges, at, lat, H + 0.2, 0, d + 0.5, 0.7, w + 0.35, wall); this.put(this.ledges, at, f - k * 0.12, 4.32, 0, 0.5, 0.28, w + 0.1, wall); if (h(9) < 0.5) for (let y = 11; y < H - 2; y += 6.6) this.put(this.ledges, at, f - k * 0.05, y, 0, 0.26, 0.2, w, wall);
      if (n * S - seg < 130) { for (let i = 0; i < 3; i++) if (h(20 + i) < 0.7) { const y = 6 + Math.floor(h(24 + i) * Math.min(6, (H - 7) / 3.3)) * 3.3; this.put(this.plant, at + (h(28 + i) - 0.5) * 8, f - k * 0.34, y, k > 0 ? Math.PI / 2 : -Math.PI / 2, 0.85, 0.75, 0.5, c.setScalar(0.5)); } for (const e of [-0.25, 0.25]) if (h(31 + e * 4) < 0.55) this.put(this.awn, at + e * w / M, f - k * 0.62, 3.25, k > 0 ? -Math.PI / 2 : Math.PI / 2, w * 0.42, 1, 1, c.setHSL([0, 0.58, 0.08, 0.38][Math.floor(h(33) * 4)], 0.55, 0.12)); }
      this.put(this.plant, at + 2, lat, H + 0.5, 0, 2.6, 2, 2.2, c.setScalar(0.35));
      if (h(10) < 0.5) { const b = Math.floor(h(11) * 8), sh = 4.6 + h(12) * 1.6, y = 5 + sh / 2 + h(13) * Math.max(0, Math.min(6, H - sh - 6)), fl = h(14) < 0.08 && Math.sin(t * 31 + id) > 0.3 ? 0.35 : 1; this.sign(at - w / M * 0.42, f - k * 0.95, y, 0, sh * 0.2, sh, uvBox(b * 128, 0, 128, 640), 2.3 * fl); }
      if (H < 20 && h(15) < 0.3) { const b = Math.floor(h(16) * 4); this.sign(at, f + k * 3.2, H + 3.2, -k * 0.25, 8, 4, uvBox(1024 + (b % 2) * 512, Math.floor(b / 2) * 256, 512, 256), 1.9); }
    }
    for (let n = Math.ceil((lo + 4) / 150); n * 150 < hi; n++) { const at = n * 150 + 70; if (!P.has(at)) continue; this.put(this.truss, at, 0); const g = ((n % 3) + 3) % 3, d = Math.max(0, at - seg); this.sign(at, -1.9, 6.45, 0, 7.2, 1.2 * 1.0, uvBox(0, 640 + g * 128, 768, 128), 0.16 + 0.55 * Math.exp(-d * 0.02)); }
    for (let i = Math.max(0, lo); i < hi; i++) { const s = P.sign[i - P.i0 + BACK]; if (s) { const a = uvBox(1024, 512, 256, 256); if (s < 0) { a[0] += a[2]; a[2] *= -1; } this.sign(i, -s * 6.95, 1.75, 0, 1.15, 1.15, a, 1.5 + 0.5 * Math.sin(t * 6)); } }
    for (const b of all) b.end(); this.seeds.needsUpdate = this.cell.needsUpdate = true;
    this.road.userData.U.rowS.value = this.lampRow();
  }
  // uv row of an even lamp, so the shader can find every other one
  lampRow() { const P = this.path, base = Math.floor((P.i0 - BACK) / PER) * PER; return (Math.ceil(base / (LAMP * 2)) * LAMP * 2 - base) * M; }
  blocked(q, at) { const P = this.path; for (let j = 0; j < ROWS; j += 6) { const s = P.i0 + j - BACK; if (Math.abs(s - at) < 18) continue; if ((P.x[j] - q.x) ** 2 + (P.z[j] - q.z) ** 2 < 256) return true; } return false; }
}

// far city on a cylinder that turns with the road's heading
export function skyline() {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 512; const g = c.getContext('2d'), r = rng(5); g.clearRect(0, 0, 4096, 512);
  for (const [n, lo, hi, base, a] of [[150, 90, 330, '#141a26', 0.5], [170, 60, 230, '#0c1018', 0.85]]) for (let i = 0; i < n; i++) {
    const w = 26 + r() * 62, h = lo + (r() ** 2.4) * (hi - lo), x = r() * 4096, y = 512 - h; g.fillStyle = base; g.fillRect(x, y, w, h); if (r() < 0.3) g.fillRect(x + w * 0.25, y - 14, w * 0.5, 15); if (h > hi * 0.6) { g.fillRect(x + w / 2 - 1, y - 34, 2, 34); g.fillStyle = '#ff3020'; g.fillRect(x + w / 2 - 1.5, y - 36, 3, 3); }
    const full = r() < 0.2; for (let yy = y + 6; yy < 512; yy += 7) { const row = r(); for (let xx = x + 4; xx < x + w - 4; xx += 5) if (r() < (full && row > 0.4 ? 0.7 : 0.13)) { const k = r(); g.globalAlpha = a * (0.3 + r() * 0.7); g.fillStyle = k < 0.65 ? '#ffb469' : k < 0.88 ? '#ffe4bd' : '#9cc4ff'; g.fillRect(xx, yy, 2.6, 3.4); } } g.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
