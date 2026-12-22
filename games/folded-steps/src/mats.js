// Materials, all generated. Two shader additions:
//  - `gi` (vec4 vertex attribute): bounced light + how much sky each vertex sees, baked in gi.js. It
//    replaces the constant ambient term, so corners, arches and undersides fall off as they would.
//  - `masonry`: cut-stone joints and worn arrises drawn from per-face edge codes. Two parts that only seem
//    to meet get exactly the joint that two real neighbours get, and lose it while a mechanism moves.
import { THREE, noise, fbm, cells, pbr, lerp3, brushed, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';

export const seam = { value: 1 };

const GI_FRAG = [
  ['iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += getIBLIrradiance( geometryNormal ) * vGi.a + vGi.rgb;'],
  ['radiance += iblRadiance;', 'radiance += iblRadiance * (0.25 + 0.75 * vGi.a);']
];
function patchGI(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 gi; varying vec4 vGi;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGi = gi;');
  let f = THREE.ShaderChunk.lights_fragment_maps; for (const [a, b] of GI_FRAG) f = f.replace(a, b);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGi;').replace('#include <lights_fragment_maps>', f);
}
export function gi(m) { m.onBeforeCompile = patchGI; m.customProgramCacheKey = () => 'gi'; m.userData.gi = true; return m; }

// face kinds: 0 ashlar side, 1 paving slab, 2 side of a paved block, 3 ground slab, 4 plain
export function masonry(m) {
  m.onBeforeCompile = (s) => {
    patchGI(s); s.uniforms.uSeam = seam;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 edge; attribute vec4 face; attribute vec3 tng; varying vec4 vE; varying vec4 vF; varying vec3 vT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = edge; vF = face; vT = normalMatrix * tng;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vE; varying vec4 vF; varying vec3 vT; uniform float uSeam;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec2 code(float c){ return c < 0.5 ? vec2(0.0) : c < 1.5 ? vec2(1.0, 0.0) : c < 2.5 ? vec2(0.0, 1.0) : vec2(uSeam, 1.0 - uSeam); }
      float ln(float d, float w, float px){ return clamp((w - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 fp = vF.xy; float kind = floor(vF.w + 0.5), px = max(length(vec2(dFdx(fp.x), dFdy(fp.x))), length(vec2(dFdx(fp.y), dFdy(fp.y))));
        vec2 e0 = code(vE.x), e1 = code(vE.y), e2 = code(vE.z), e3 = code(vE.w);
        vec4 dE = vec4(fp.x, 1.0 - fp.x, fp.y, 1.0 - fp.y);
        float jw = kind < 0.5 ? 0.013 : 0.0085, J = 0.0, stoneId = 0.0, wear = texture2D(map, vMapUv * 2.7).g;
        if (kind < 0.5 || abs(kind - 2.0) < 0.5) {                 // courses, running bond
          float y = fp.y, n = 3.0, slab = step(1.5, kind) * step(0.8, y);
          if (kind > 1.5) { y = fp.y / 0.8; n = 1.0; J = max(J, ln(abs(fp.y - 0.8), 0.011, px)); }
          float c = floor(clamp(y, 0.0, 0.999) * n), odd = mod(c, 2.0) * (1.0 - slab);
          if (slab < 0.5) { float yy = fract(y * n); if (c > 0.5) J = max(J, ln(yy / n * (kind > 1.5 ? 0.8 : 1.0), jw * 0.7, px)); if (c < n - 1.5) J = max(J, ln((1.0 - yy) / n * (kind > 1.5 ? 0.8 : 1.0), jw * 0.7, px)); }
          J = max(J, odd * ln(abs(fp.x - 0.5), jw, px));
          J = max(J, (1.0 - odd) * max(e0.x * ln(dE.x, jw * 0.7, px), e1.x * ln(dE.y, jw * 0.7, px)));
          J = max(J, max(e2.x * ln(dE.z, jw * 0.7, px), e3.x * ln(dE.w, jw * 0.7, px)));
          stoneId = slab > 0.5 ? 9.0 : c + odd * step(0.5, fp.x) * 5.0;
        } else if (kind < 3.5) {
          J = max(max(e0.x * ln(dE.x, jw * 0.7, px), e1.x * ln(dE.y, jw * 0.7, px)), max(e2.x * ln(dE.z, jw * 0.7, px), e3.x * ln(dE.w, jw * 0.7, px)));
        }
        vec4 ar = vec4(e0.y, e1.y, e2.y, e3.y) * (1.0 - smoothstep(0.0, 0.02 + 0.022 * wear, dE));
        float A = max(max(ar.x, ar.y), max(ar.z, ar.w));
        float tone = h1(vec2(vF.z * 13.7, stoneId + 1.0));
        diffuseColor.rgb *= mix(kind < 0.5 ? vec3(0.8, 0.775, 0.74) : vec3(0.9, 0.885, 0.86), vec3(1.06, 1.05, 1.03), tone);
        diffuseColor.rgb *= 1.0 + 0.1 * A;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.4, 0.35, 0.3), J);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1.0, roughnessFactor + 0.2 * J + 0.1 * (tone - 0.5));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 T = normalize(vT), B = normalize(cross(normalize(vNormal), T));
          normal = normalize(normal + 0.75 * (T * (ar.y - ar.x) + B * (ar.w - ar.z))); }`);
  };
  m.customProgramCacheKey = () => 'masonry'; m.userData.gi = true; return m;
}

const tex = {};
const once = (k, f) => tex[k] || (tex[k] = f());
const std = (t, o = {}) => new THREE.MeshStandardMaterial({ ...t, roughness: 1, ...o });

const limestone = () => once('lime', () => pbr({ size: 512, bump: 0.16,
  height: (u, v) => { const c = cells(u, v, 26, 3); return 0.8 * fbm(u, v, 9, 5, 11) + 0.2 * noise(u, v, 128, 5) - (c.d1 < 0.05 + 0.13 * fbm(u, v, 4, 2, 8) && c.id > 0.86 ? 0.6 : 0); },
  color: (u, v, h) => { const c = cells(u, v, 26, 3), cloud = fbm(u, v, 3, 4, 31), sp = noise(u, v, 190, 9); let k = lerp3([0.78, 0.735, 0.655], [0.875, 0.845, 0.785], clamp(smooth(0.3, 0.7, cloud) * 0.8 + (sp - 0.5) * 0.35)); if (c.id > 0.86 && c.d1 < 0.05 + 0.13 * fbm(u, v, 4, 2, 8)) k = lerp3(k, [0.6, 0.54, 0.45], 0.5); if (c.id < 0.12 && c.d1 < 0.2) k = lerp3(k, [0.93, 0.91, 0.87], 0.5); const vein = Math.abs(fbm(u, v, 4, 5, 77) - 0.5); if (vein < 0.012) k = lerp3(k, [0.66, 0.58, 0.47], 0.4 * (1 - vein / 0.012)); return k; },
  rough: (u, v, h) => 0.5 + 0.2 * fbm(u, v, 5, 3, 17) + 0.12 * noise(u, v, 90, 2) }));
const travertine = () => once('trav', () => {
  const band = (u, v) => { const w = v + (fbm(u, v, 2, 4, 71) - 0.5) * 0.09; return { b: fbm(u, w, 2, 4, 51, 22), f: noise(u, w, 5, 61, 96), pit: noise(u, w, 60, 81, 170) * 0.55 + fbm(u, w, 6, 3, 91, 26) * 0.6 }; };
  return pbr({ size: 512, bump: 0.42,
    height: (u, v) => { const g = band(u, v); return 0.35 * g.b + 0.12 * g.f + (g.pit > 0.8 ? -0.6 * smooth(0.8, 0.86, g.pit) : 0) + 0.08 * noise(u, v, 128, 4); },
    color: (u, v) => { const g = band(u, v); let c = lerp3([0.7, 0.62, 0.505], [0.815, 0.75, 0.65], smooth(0.2, 0.8, g.b * 0.75 + g.f * 0.25)); if (g.pit > 0.8) c = lerp3(c, [0.38, 0.3, 0.215], smooth(0.8, 0.87, g.pit) * 0.75); return c; },
    rough: (u, v, h) => 0.62 + 0.25 * (1 - h) }); });
const slate = () => once('slate', () => pbr({ size: 512, bump: 1.1,
  height: (u, v) => fbm(u, v, 5, 6, 201) * 0.7 + 0.25 * noise(u, v, 24, 207, 96) + 0.1 * noise(u, v, 128, 3),
  color: (u, v, h) => lerp3([0.2, 0.21, 0.215], [0.42, 0.425, 0.42], clamp(smooth(0.25, 0.75, h) + (noise(u, v, 160, 12) - 0.5) * 0.3)),
  rough: (u, v, h) => 0.55 + 0.3 * h }));
// small basalt setts, laid by hand: 10 x 10 to the tile
const settAt = (u, v) => { const n = 10, row = Math.floor(v * n), x = u * n + (row % 2) * 0.5, col = ((Math.floor(x) % n) + n) % n, id = noise((col + 0.5) / n, (row + 0.5) / n, 10, 700), id2 = noise((col + 0.5) / n, (row + 0.5) / n, 10, 711), a = x - Math.floor(x) - 0.5 + (id - 0.5) * 0.05, b = v * n - row - 0.5 + (id2 - 0.5) * 0.05, w = (fbm(u, v, 24, 3, 720) - 0.5) * 0.09, d = Math.max(Math.abs(a), Math.abs(b)) + Math.max(0, Math.abs(a) + Math.abs(b) - 0.78) * 0.8 + w; return { d, id, id2 }; };
const setts = () => once('setts', () => pbr({ size: 512, bump: 0.62,
  height: (u, v) => { const s = settAt(u, v); return (1 - smooth(0.33, 0.47, s.d)) * (0.72 + 0.1 * s.id) + 0.12 * fbm(u, v, 40, 3, 730); },
  color: (u, v, h) => { const s = settAt(u, v), g = 1 - smooth(0.4, 0.47, s.d); let c = lerp3([0.235, 0.235, 0.235], [0.45, 0.43, 0.4], clamp(s.id * 0.8 + (fbm(u, v, 30, 3, 740) - 0.4) * 0.6)); if (s.id2 > 0.82) c = lerp3(c, [0.46, 0.35, 0.28], 0.5); return lerp3(lerp3([0.2, 0.175, 0.13], [0.17, 0.2, 0.09], smooth(0.45, 0.62, fbm(u, v, 4, 3, 750))), c, g); },
  rough: (u, v) => { const s = settAt(u, v); return 0.5 + 0.35 * smooth(0.3, 0.47, s.d) + 0.12 * s.id; } }));
const mosaic = () => once('mosaic', () => pbr({ size: 512, bump: 0.3,
  height: (u, v) => { const n = 24, a = Math.abs((u * n) % 1 - 0.5), b = Math.abs((v * n) % 1 - 0.5); return 1 - smooth(0.4, 0.47, Math.max(a, b)); },
  color: (u, v, h) => { const n = 24, k = noise((Math.floor(u * n) + 0.5) / n, (Math.floor(v * n) + 0.5) / n, n, 760), q = noise((Math.floor(u * n) + 0.5) / n, (Math.floor(v * n) + 0.5) / n, n, 770); let c = lerp3([0.2, 0.42, 0.43], [0.45, 0.66, 0.62], k); if (q > 0.86) c = [0.78, 0.76, 0.66]; else if (q < 0.1) c = [0.1, 0.26, 0.33]; return lerp3([0.45, 0.44, 0.4], c, h); }, rough: () => 0.4 }));
const patina = () => once('pat', () => pbr({ size: 512, bump: 0.8,
  height: (u, v) => fbm(u, v, 9, 5, 301) * 0.6 + noise(u, v, 110, 303) * 0.3,
  color: (u, v, h) => { const s = fbm(u, v, 26, 4, 311, 3), g = smooth(0.38, 0.6, fbm(u, v, 6, 5, 317) * 0.6 + s * 0.45); let c = lerp3([0.27, 0.15, 0.085], [0.32, 0.505, 0.43], g); c = lerp3(c, [0.56, 0.7, 0.62], smooth(0.62, 0.8, s) * 0.55); return lerp3(c, [0.12, 0.13, 0.11], smooth(0.62, 0.85, noise(u, v, 60, 5) * h * 1.7) * 0.6); },
  rough: (u, v, h) => 0.5 + 0.35 * h }));
const plaster = () => once('plas', () => pbr({ size: 256, bump: 0.14, height: (u, v) => fbm(u, v, 5, 6, 401), color: (u, v, h) => lerp3([0.7, 0.66, 0.6], [0.8, 0.77, 0.72], h), rough: () => 0.92 }));
const clay = () => once('clay', () => pbr({ size: 256, bump: 0.6, height: (u, v) => 0.6 * fbm(u, v, 8, 4, 501) + 0.4 * noise(u, v, 6, 503, 90), color: (u, v, h) => lerp3([0.44, 0.205, 0.12], [0.67, 0.37, 0.24], clamp(h + 0.35 * (fbm(u, v, 3, 3, 507) - 0.4))), rough: (u, v, h) => 0.8 }));
const soil = () => once('soil', () => pbr({ size: 256, bump: 3, height: (u, v) => fbm(u, v, 14, 4, 601), color: (u, v, h) => lerp3([0.09, 0.07, 0.045], [0.24, 0.3, 0.1], smooth(0.4, 0.66, h)), rough: () => 0.95 }));
const timber = (k, dark, light, seed) => once(k, () => { const g = (u, v) => { const w = v + (fbm(u, v, 2, 3, seed) - 0.5) * 0.12; return { r: fbm(u, w, 1, 4, seed + 5, 15), p: noise(u, w, 9, seed + 9, 230), f: noise(u, w, 4, seed + 21, 128) }; };
  return pbr({ size: 512, bump: 0.14, height: (u, v) => { const q = g(u, v); return 0.45 * q.r + 0.25 * q.f - (q.p > 0.76 ? 0.35 : 0); }, color: (u, v) => { const q = g(u, v); const c = lerp3(dark, light, clamp(smooth(0.25, 0.75, q.r) * 0.8 + q.f * 0.28)); return q.p > 0.76 ? c.map((x) => x * 0.62) : c; }, rough: (u, v) => 0.36 + 0.2 * noise(u, v, 5, seed, 60) + 0.12 * fbm(u, v, 5, 3, seed + 3) }); });

export function buildMats() {
  const lin = (h) => new THREE.Color(h);
  const brass = brushed({ color: 0xe0b264, rough: 0.2 }), M = {
    path: masonry(std(limestone())), body: masonry(std(travertine())), body2: masonry(std(limestone())), ground: masonry(std(setts())), poolFloor: gi(std(mosaic())),
    pathO: gi(std(limestone())), bodyO: gi(std(travertine())), body2O: gi(std(limestone())),
    slate: gi(std(slate(), { color: lin(0xc9ced6) })), copper: gi(std(patina(), { metalness: 0.35 })), clay: gi(std(clay())), soil: gi(std(soil())),
    walnut: gi(std(timber('wal', [0.105, 0.06, 0.036], [0.3, 0.185, 0.115], 40))), brass: gi(brass), iron: gi(std(slate(), { color: lin(0x5a5550), metalness: 0.8 })),
    dark: gi(new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.16 })), bark: gi(std(timber('wal', 0, 0, 40), { color: lin(0xb8a48e) })), water: null,
    warm: gi(new THREE.MeshStandardMaterial({ color: 0x201006, emissive: 0xffa552, emissiveIntensity: 1.7, roughness: 0.6 })),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xdfeee9, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }),
    table: std(timber('oak', [0.2, 0.13, 0.08], [0.42, 0.29, 0.185], 90)), wall: std(plaster()), enamel: gi(new THREE.MeshPhysicalMaterial({ color: 0xf4ead6, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 })), lily: gi(new THREE.MeshStandardMaterial({ color: 0x2f5a24, roughness: 0.35, side: THREE.DoubleSide })), paper2: gi(new THREE.MeshStandardMaterial({ color: 0xf6dfe2, roughness: 0.6 })), paper: std(plaster(), { color: lin(0xfff6e6) }),
    leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide })
  };
  return M;
}
