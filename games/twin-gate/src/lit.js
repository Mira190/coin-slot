// Lighting shared by every material in the hall: a baked volume of bounced daylight, the glow of the two gates,
// sunlight that falls into one gate and out of the other, ripple light over the canals, and damp and grime.
import * as THREE from 'three';
import { boxes, WATER } from './level.js';

export const SUN = new THREE.Vector3(0.36, -0.6, 0.715).normalize();             // direction the daylight travels
export const SUN_COL = [1, 0.83, 0.62], SUN_POWER = 11, SKY = [0.62, 0.8, 1.0], SKY_POWER = 5.5;
export const GATE_COL = [new THREE.Color(0.07, 0.78, 0.42), new THREE.Color(1, 0.13, 0.045)];   // mercury and neon
export const lamps = [], washes = [];                                                         // { p, c: [r,g,b], i } filled by world.js before the bake

const I4 = () => new THREE.Matrix4();
export const U = {
  uTime: { value: 0 }, uP0: { value: null }, uP1: { value: null }, uP2: { value: null }, uPMin: { value: new THREE.Vector3() }, uPInv: { value: new THREE.Vector3() }, uEnvLum: { value: 1 },
  uGInv: { value: [I4(), I4()] }, uGT: { value: [I4(), I4()] }, uGOn: { value: new THREE.Vector4(0, 0, 0, 0) }, uGCol: { value: GATE_COL.map((c) => c.clone()) }, uGSpill: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
  uGSun: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uGReach: { value: new THREE.Vector2() }, uSunCol: { value: new THREE.Color() }, uSunMat: { value: I4() }, uClip: { value: new THREE.Vector4(0, 0, 0, 1) }, uHand: { value: 0 }, uLP: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uLN: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) }
};
export const ARCH = `
  float arch(vec2 p){ float r = p.y > 0.0 ? 0.7 : 0.1; vec2 q = abs(p) - vec2(0.7, 1.2) + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }`;
const DECL = `
  precision highp sampler3D;
  uniform float uTime, uEnvLum, uHand; uniform sampler3D uP0, uP1, uP2; uniform vec3 uPMin, uPInv; uniform mat4 uGInv[2], uGT[2]; uniform vec4 uGOn; uniform vec3 uGCol[2], uGSpill[2], uGSun[2]; uniform vec2 uGReach; uniform vec3 uSunCol; uniform mat4 uSunMat; uniform vec4 uClip; uniform vec4 uLP[12]; uniform vec3 uLN[12];
  varying vec3 vW; ${ARCH}
  float lh(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ln(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y), mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }
  vec3 probe(vec3 p, vec3 n){ vec3 c = (p + n * 0.55 - uPMin) * uPInv; vec4 a = texture(uP0, c), b = texture(uP1, c), d = texture(uP2, c);
    vec3 e = 3.14159 * a.rgb + 2.0944 * vec3(dot(vec3(a.w, b.xy), n), dot(vec3(b.zw, d.x), n), dot(d.yzw, n)); return max(e, 0.45 * a.rgb); }
  float floorY(vec3 p){ return p.y < 2.7 ? 0.0 : p.x > 19.3 && p.z < 7.3 || p.x > 25.9 && p.z < 11.5 || p.x > 15.3 && p.z < 7.0 && p.x < 19.3 ? 3.2 : p.x < 3.5 && p.z > 16.9 ? 4.4 : 0.0; }
  float caustic(vec2 p){ float t = uTime * 0.55; p = mod(p, 6.28318) - 250.0; vec2 q = p; float c = 0.0; for (int i = 0; i < 3; i++) { float k = t * (1.0 - 0.32 * float(i)); q = p + vec2(cos(k - q.x) + sin(k + q.y), sin(k - q.y) + cos(k + q.x)); c += 1.0 / length(vec2(p.x / (sin(q.x + k) / 0.006), p.y / (cos(q.y + k) / 0.006))); } c = 1.17 - pow(c / 3.0, 1.4); return min(pow(abs(c), 8.0), 3.0); }`;

// weather: 0 none, 1 walls and floors, 2 metal and machines
export function lit(m, { weather = 0, hole = true, moss = 1, hand = false } = {}) {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : ''; const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
  m.onBeforeCompile = (s, r) => {
    if (own) prev.call(m, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vW = (modelMatrix * q).xyz; }${hand ? '\n gl_Position.z = (gl_Position.z / gl_Position.w * 0.04 - 0.955) * gl_Position.w;' : ''}`);
    let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + DECL);
    if (hole) f = f.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard; vec3 gl[2]; float gd[2];
      for (int i = 0; i < 2; i++) { gl[i] = (uGInv[i] * vec4(vW, 1.0)).xyz; gd[i] = arch(gl[i].xy); float o = i == 0 ? uGOn.x : uGOn.y; if (o > 0.5 && gl[i].z < 0.03 && gl[i].z > -0.2 && gd[i] < 0.0) discard; }`);
    else f = f.replace('#include <clipping_planes_fragment>', 'if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard;');
    if (weather) f = f.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 gN = cross(dFdx(vW), dFdy(vW)); gN /= max(length(gN), 1e-9); if (!gl_FrontFacing) gN = -gN; float big = ln(vW * vec3(0.55, 0.3, 0.55)), mid = ln(vW * vec3(2.1, 0.5, 2.1)), fine = ln(vW * 6.0);
      ${weather === 1 ? `
      float base = vW.y - floorY(vW); float up = smoothstep(0.6, 0.9, abs(gN.y));
      diffuseColor.rgb *= 0.72 + 0.5 * big;
      float run = smoothstep(0.52, 0.78, ln(vec3(vW.x * 3.3 + vW.z * 3.3, vW.y * 0.16, 3.0))) * (1.0 - up); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.42, 0.38), run * 0.75);
      float damp = smoothstep(1.3 + big, 0.0, base) * (1.0 - up) * step(-0.05, base); diffuseColor.rgb *= 1.0 - 0.62 * damp;
      float salt = smoothstep(0.1, 0.0, abs(base - 0.95 - mid * 0.7)) * (1.0 - up) * fine; diffuseColor.rgb += 0.055 * salt;
      float wl = smoothstep(0.75, 0.0, vW.y + 0.1) * (1.0 - up);
      float green = clamp((wl * 1.1 + run * 0.6 * smoothstep(0.45, 0.8, big) + damp * 0.4) * smoothstep(0.35, 0.75, mid * 0.6 + fine * 0.5), 0.0, 1.0) * ${moss.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.07, 0.018) * (0.5 + fine), green * 0.85);` : `
      diffuseColor.rgb *= 0.78 + 0.42 * big; float dust = smoothstep(0.55, 0.95, gN.y) * 0.32 * (0.4 + mid); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.15), dust);`}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${weather === 1 ? 'roughnessFactor = clamp(roughnessFactor - 0.38 * run - 0.3 * damp - 0.12 * wl + 0.3 * green, 0.12, 1.0);' : 'roughnessFactor = clamp(roughnessFactor + dust * 1.2, 0.05, 1.0);'}`);
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (!(dot(normal, normal) > 0.25)) normal = normalize(vViewPosition);');
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 wn = inverseTransformDirection(normal, viewMatrix), pr = probe(vW, wn); float lum = dot(pr, vec3(0.3, 0.55, 0.15)) / 3.14159;
        iblIrradiance = vec3(0.0); irradiance += pr; float k = clamp(lum / uEnvLum, 0.02, 1.7); radiance *= k * mix(0.75, 1.0, material.roughness);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance *= k;
        #endif
        for (int i = 0; i < 2; i++) {
          vec3 l = (uGInv[i] * vec4(vW, 1.0)).xyz, ln3 = normalize(mat3(uGInv[i]) * wn + 1e-6); float on = i == 0 ? uGOn.z : uGOn.w; if (on <= 0.0) continue;${hand ? ' on *= uHand;' : ''}
          float d = arch(l.xy);
          if (l.z > 0.02) { // light out of the opening: a soft panel, plus its burning edge
            vec3 q = vec3(clamp(l.x, -0.5, 0.5), clamp(l.y, -0.9, 0.9), 0.0) - l; float r2 = dot(q, q); q /= sqrt(r2 + 1e-4);
            float e = max(0.0, dot(q, ln3) * 0.85 + 0.15) * max(0.0, -q.z * 0.8 + 0.2) / (r2 + 0.55); irradiance += (uGCol[i] * 0.65 + uGSpill[i] * 3.2) * e * on;
          } else if (l.z > -0.1) totalEmissiveRadiance += uGCol[i] * on * exp(-max(d, 0.0) * 11.0) * 0.5 * max(0.0, ln3.z);
          // daylight entering the other gate leaves this one
          if (uGReach[i] > 0.0 && l.z > 0.0) { vec3 sd = uGSun[i]; float t = l.z / max(1e-3, sd.z), nl = dot(ln3, -sd); vec2 a = l.xy - sd.xy * t;
            if (nl > 0.0 && t < uGReach[i] && sd.z > 0.02) { float in_ = smoothstep(0.02, -0.03, arch(a)); if (in_ > 0.0) { vec4 w = uGT[i] * vec4(a, -0.03, 1.0); float v = 1.0;
              #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
                vec4 sc = uSunMat * vec4(w.xyz, 1.0); v = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0, directionalLightShadows[0].shadowBias, 1.0, sc);
              #endif
              irradiance += uSunCol * nl * in_ * v; } } }
        }
        // the shaded strip lamps above the copper
        for (int i = 0; i < 12; i++) { vec3 lv = uLP[i].xyz - vW; float d2 = dot(lv, lv); if (d2 > 16.0 || dot(lv, uLN[i]) > 0.42) continue; lv.y -= 0.0; float id = inversesqrt(d2 + 0.02); vec3 ld = lv * id; float nl = dot(wn, ld); if (nl <= 0.0) continue; float fall = uLP[i].w * smoothstep(16.0, 5.0, d2) * smoothstep(0.02, 0.35, ld.y) / (d2 + 0.12); vec3 lc = vec3(1.0, 0.62, 0.31) * fall * nl; irradiance += lc;
          vec3 hv = normalize(ld + normalize(cameraPosition - vW)); float ar = max(0.012, material.roughness * material.roughness), nh = max(0.0, dot(wn, hv)), dd = nh * nh * (ar * ar - 1.0) + 1.0; reflectedLight.directSpecular += lc * material.specularColor * min(8.0, ar * ar / (3.14159 * dd * dd)) * 0.25; }
        // ripple light thrown up from the canals
        float cw = max(smoothstep(2.6, 0.0, max(max(3.0 - vW.x, vW.x - 7.2), 0.0)) * step(vW.z, 7.05), smoothstep(3.0, 0.0, max(max(20.6 - vW.x, 0.0), max(7.6 - vW.z, 0.0))) * step(7.5, vW.z));
        if (cw > 0.01 && vW.y > -0.2) { float h = vW.y + 0.2; vec2 cp = abs(wn.y) > 0.7 ? vW.xz : abs(wn.x) > 0.7 ? vW.zy : vW.xy; irradiance += pr * caustic(cp * 1.7) * cw * exp(-h * 0.28) * smoothstep(0.75, 0.1, wn.y) * 0.75; }
      }`);
    f = f.replace('#include <opaque_fragment>', 'outgoingLight = min(max(vec3(0.0), outgoingLight), vec3(14.0));\n#include <opaque_fragment>'); s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => key + 'lit' + weather + hole + moss + hand; return m;
}

// ---- the bake ----
const ALB = { wall: [0.42, 0.4, 0.37], floor: [0.24, 0.23, 0.215], upper: [0.32, 0.31, 0.28], roof: [0.34, 0.33, 0.315], bed: [0.035, 0.05, 0.045], prop: [0.14, 0.19, 0.15] };
export function bake(cell = 1.25, rays = 48) {
  const min = [-0.4, -5, -0.4], max = [33.4, 12, 21.4], N = min.map((v, i) => Math.ceil((max[i] - v) / cell) + 1), n = N[0] * N[1] * N[2];
  const list = boxes.filter((b) => !b.glass && b.x0 > -2).concat([{ x0: 0, y0: -3, z0: 0, x1: 33, y1: WATER, z1: 21, m: 'bed', water: true }]), nb = list.length, B = new Float32Array(nb * 6); list.forEach((b, i) => B.set([b.x0, b.y0, b.z0, b.x1, b.y1, b.z1], i * 6));
  let hb = -1, ht = 0, ha = 0, hs = 0;
  const all = Int32Array.from({ length: nb }, (_, i) => i);
  // Boxes a ray cannot meet are left out beforehand; what it hits stays exactly the same.
  // Rays from one point: a box behind the point is of no use, so each of the 8 directions gets its own list.
  const oct = Array.from({ length: 8 }, () => new Int32Array(nb)), octN = new Int32Array(8);
  const around = (ox, oy, oz) => { octN.fill(0); for (let i = 0, k = 0; i < nb; i++, k += 6) { const px = B[k + 3] > ox, nx = B[k] < ox, py = B[k + 4] > oy, ny = B[k + 1] < oy, pz = B[k + 5] > oz, nz = B[k + 2] < oz; for (let o = 0; o < 8; o++) if ((o & 1 ? px : nx) && (o & 2 ? py : ny) && (o & 4 ? pz : nz)) oct[o][octN[o]++] = i; } };
  // Rays towards the sun all run the same way: slide every box along them onto the ground and file it by square metre.
  const GX = 128, sx = SUN.x / SUN.y, sz = SUN.z / SUN.y, bin = Array.from({ length: GX * GX }, () => []), cellOf = (v) => Math.max(0, Math.min(GX - 1, Math.floor(v) + 48));
  for (let i = 0, k = 0; i < nb; i++, k += 6) { let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9; for (let c = 0; c < 8; c++) { const y = B[k + (c & 2 ? 4 : 1)], a = B[k + (c & 1 ? 3 : 0)] - y * sx, b = B[k + (c & 4 ? 5 : 2)] - y * sz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); c0 = Math.min(c0, b); c1 = Math.max(c1, b); } for (let z = cellOf(c0 - 0.01); z <= cellOf(c1 + 0.01); z++) for (let x = cellOf(a0 - 0.01); x <= cellOf(a1 + 0.01); x++) bin[z * GX + x].push(i); }
  const sunBin = (x, y, z) => bin[cellOf(z - y * sz) * GX + cellOf(x - y * sx)];
  const cast = (ox, oy, oz, dx, dy, dz, tmax, any, near = all, count = near.length) => {
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); hb = -1; ht = tmax;
    for (let n = 0; n < count; n++) {
      const i = near[n], k = i * 6; let a = (B[k] - ox) * ix, b = (B[k + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a, ax = 0; a = (B[k + 1] - oy) * iy; b = (B[k + 4] - oy) * iy; let lo = a < b ? a : b, hi = a < b ? b : a; if (lo > t0) { t0 = lo; ax = 1; } if (hi < t1) t1 = hi; if (t0 > t1) continue;
      a = (B[k + 2] - oz) * iz; b = (B[k + 5] - oz) * iz; lo = a < b ? a : b; hi = a < b ? b : a; if (lo > t0) { t0 = lo; ax = 2; } if (hi < t1) t1 = hi; if (t0 > t1 || t0 < 1e-3 || t0 >= ht) continue; ht = t0; hb = i; ha = ax; if (any) return true;
    }
    hs = ha === 0 ? -Math.sign(dx) : ha === 1 ? -Math.sign(dy) : -Math.sign(dz); return hb >= 0;
  };
  const inside = (x, y, z) => { for (let i = 0, k = 0; i < nb; i++, k += 6) if (x > B[k] && x < B[k + 3] && y > B[k + 1] && y < B[k + 4] && z > B[k + 2] && z < B[k + 5]) return true; return false; };
  const dirs = []; for (let i = 0; i < rays; i++) { const y = 1 - 2 * (i + 0.5) / rays, r = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const sh = new Float32Array(n * 12), ok = new Uint8Array(n), rec = []; const add = (c, d, L) => { const k = c * 12, w = 3 / rays; for (let j = 0; j < 3; j++) { sh[k + j] += L[j] / rays; sh[k + 3 + j * 3] += L[j] * d[0] * w; sh[k + 4 + j * 3] += L[j] * d[1] * w; sh[k + 5 + j * 3] += L[j] * d[2] * w; } };
  const at = (x, y, z) => x + N[0] * (y + N[1] * z), L = [0, 0, 0];
  for (let z = 0; z < N[2]; z++) for (let y = 0; y < N[1]; y++) for (let x = 0; x < N[0]; x++) {
    const px = min[0] + x * cell, py = min[1] + y * cell, pz = min[2] + z * cell, c = at(x, y, z); if (inside(px, py, pz)) continue; ok[c] = 1;
    around(px, py, pz);
    for (const d of dirs) {
      const o = (d[0] > 0 ? 1 : 0) + (d[1] > 0 ? 2 : 0) + (d[2] > 0 ? 4 : 0);
      if (!cast(px, py, pz, d[0], d[1], d[2], 60, false, oct[o], octN[o])) { const g = d[1] > -0.1 ? SKY_POWER * (0.55 + 0.45 * Math.max(0, d[1])) : 0.25; L[0] = SKY[0] * g; L[1] = SKY[1] * g; L[2] = SKY[2] * g; if (d[2] < 0) { L[0] *= 1.8; L[1] *= 1.6; L[2] *= 1.35; } add(c, d, L); continue; }
      const t = ht - 0.01, b = list[hb], al = ALB[b.m] || ALB.wall, a = ha, s = hs, hx = px + d[0] * t, hy = py + d[1] * t, hz = pz + d[2] * t, nr = [a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0]; let e = [0, 0, 0];
      const nl = -(nr[0] * SUN.x + nr[1] * SUN.y + nr[2] * SUN.z); if (nl > 0 && !cast(hx, hy, hz, -SUN.x, -SUN.y, -SUN.z, 60, true, sunBin(hx, hy, hz))) e = SUN_COL.map((v) => v * SUN_POWER * nl);
      for (const l of lamps) { const vx = l.p[0] - hx, vy = l.p[1] - hy, vz = l.p[2] - hz, r2 = vx * vx + vy * vy + vz * vz; if (r2 > 90) continue; const r = Math.sqrt(r2), k = (nr[0] * vx + nr[1] * vy + nr[2] * vz) / r; if (k <= 0 || cast(hx, hy, hz, vx / r, vy / r, vz / r, r - 0.3, true)) continue; const q = l.i * k / Math.max(0.3, r2); e[0] += l.c[0] * q; e[1] += l.c[1] * q; e[2] += l.c[2] * q; }
      for (let j = 0; j < 3; j++) L[j] = al[j] * e[j] / Math.PI; add(c, d, L); rec.push(c, d, hx, hy, hz, nr, al);
    }
  }
  // two more bounces, looked up in the volume itself
  const first = sh.slice(), cl = (v, m) => (v < 0 ? 0 : v > m ? m : v), E = [0, 0, 0];
  for (let pass = 0; pass < 3; pass++) {
    const src = sh.slice(); sh.set(first);
    for (let i = 0; i < rec.length; i += 7) {
      const nr = rec[i + 5], al = rec[i + 6], gx = cl(Math.round((rec[i + 2] + nr[0] * 0.6 - min[0]) / cell), N[0] - 1), gy = cl(Math.round((rec[i + 3] + nr[1] * 0.6 - min[1]) / cell), N[1] - 1), gz = cl(Math.round((rec[i + 4] + nr[2] * 0.6 - min[2]) / cell), N[2] - 1), k = at(gx, gy, gz) * 12;
      for (let j = 0; j < 3; j++) E[j] = al[j] * Math.max(0, src[k + j] + (2 / 3) * (src[k + 3 + j * 3] * nr[0] + src[k + 4 + j * 3] * nr[1] + src[k + 5 + j * 3] * nr[2])); add(rec[i], rec[i + 1], E);
    }
  }
  // spread valid cells into walls so filtering never pulls in black
  for (let pass = 0; pass < 2; pass++) { const o2 = ok.slice(); for (let z = 0; z < N[2]; z++) for (let y = 0; y < N[1]; y++) for (let x = 0; x < N[0]; x++) { const c = at(x, y, z); if (ok[c]) continue; let w = 0; const s = new Float32Array(12); for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const a = x + i, b = y + j, q = z + k; if (a < 0 || b < 0 || q < 0 || a >= N[0] || b >= N[1] || q >= N[2]) continue; const e = at(a, b, q); if (!ok[e]) continue; w++; for (let m = 0; m < 12; m++) s[m] += sh[e * 12 + m]; } if (w) { for (let m = 0; m < 12; m++) sh[c * 12 + m] = s[m] / w; o2[c] = 1; } } ok.set(o2); }
  const tex = [0, 1, 2].map(() => new Uint16Array(n * 4)), H = THREE.DataUtils.toHalfFloat;
  for (let c = 0; c < n; c++) { const k = c * 12, v = [sh[k], sh[k + 1], sh[k + 2], sh[k + 3], sh[k + 4], sh[k + 5], sh[k + 6], sh[k + 7], sh[k + 8], sh[k + 9], sh[k + 10], sh[k + 11]]; for (let i = 0; i < 12; i++) tex[i >> 2][c * 4 + (i & 3)] = H(v[i]); }
  tex.forEach((d, i) => { const t = new THREE.Data3DTexture(d, ...N); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.needsUpdate = true; U['uP' + i].value = t; });
  U.uPMin.value.set(...min).subScalar(cell / 2); U.uPInv.value.set(1 / (N[0] * cell), 1 / (N[1] * cell), 1 / (N[2] * cell));
  return (x, y, z) => { const c = at(cl(Math.round((x - min[0]) / cell), N[0] - 1), cl(Math.round((y - min[1]) / cell), N[1] - 1), cl(Math.round((z - min[2]) / cell), N[2] - 1)) * 12; return sh[c] * 0.3 + sh[c + 1] * 0.55 + sh[c + 2] * 0.15; };
}
