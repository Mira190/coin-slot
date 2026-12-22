// Materials. Nearly everything on the ship shares one shader: paint over primer over steel, worn by edge
// distance, exposure and a noise set, so a whole deck can be one draw call and still have no two equal panels.
// Every material also takes its ambient light from the baked volume in gi.js.
import { THREE, noise, fbm, cells, pbr, clamp, mix, smooth, lerp3 } from '../../../arcade/gfx/kit.js';

export const SUN = new THREE.Vector3(-0.36, 0.5, 0.8).normalize();
export const G = {
  gi0: { value: null }, giX: { value: null }, giY: { value: null }, giZ: { value: null }, giMin: { value: new THREE.Vector3() }, giSize: { value: new THREE.Vector3(1, 1, 1) },
  open: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  tWear: { value: null }, tDecal: { value: null }, sunDir: { value: SUN }, bxA: { value: [] }, bxB: { value: [] }, bxC: { value: [] }, time: { value: 0 }, sunCol: { value: new THREE.Vector3(3, 2.6, 2) }
};
export const NBOX = 16;
for (let i = 0; i < NBOX; i++) { G.bxA.value.push(new THREE.Vector3(0, -99, 0)); G.bxB.value.push(new THREE.Vector3(0, -99, 0)); G.bxC.value.push(new THREE.Vector3()); }

const C = THREE.ShaderChunk, LIGHT = C.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', 'giIrr( geometryNormal )').replace('radiance += iblRadiance;', 'radiance += giSpec( iblRadiance, reflect( - geometryViewDir, geometryNormal ), material.roughness );');
const GI_PARS = `
uniform highp sampler3D gi0, giX, giY, giZ; uniform vec3 giMin, giSize; uniform vec3 open[4]; varying vec3 vGw; vec3 gC0, gCx, gCy, gCz;
void giFetch(vec3 wn){ vec3 q = (vGw + wn * 0.22 - giMin) / giSize; float o = max(max(abs(q.x - 0.5), abs(q.z - 0.5)) * 2.0, q.y); float k = smoothstep(1.0, 1.12, o); q = clamp(q, 0.0, 1.0);
  gC0 = mix(texture(gi0, q).rgb, open[0], k); gCx = mix(texture(giX, q).rgb, open[1], k); gCy = mix(texture(giY, q).rgb, open[2], k); gCz = mix(texture(giZ, q).rgb, open[3], k); }
vec3 giAlong(vec3 d){ return max(gC0 + gCx * d.x + gCy * d.y + gCz * d.z, gC0 * 0.08); }
vec3 giIrr(vec3 n){ vec3 w = inverseTransformDirection(n, viewMatrix); giFetch(w); return PI * max(gC0 + (gCx * w.x + gCy * w.y + gCz * w.z) * 0.6667, gC0 * 0.1); }
vec3 giSpec(vec3 ibl, vec3 r, float rough){ vec3 w = inverseTransformDirection(r, viewMatrix), here = giAlong(w), sky = max(open[0] + open[1] * w.x + open[2] * w.y + open[3] * w.z, open[0] * 0.08);
  float k = clamp(dot(here, vec3(0.33)) / dot(sky, vec3(0.33)), 0.0, 1.0); k = smoothstep(0.12, 0.85, k); return mix(here, ibl, k); }
`;
// add the light volume (and any extra patches) to a standard/physical material
export function lit(m, extra) {
  m.onBeforeCompile = (s) => {
    for (const k in G) s.uniforms[k] = G[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;').replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vGw = (modelMatrix * q).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + GI_PARS).replace('#include <lights_fragment_maps>', LIGHT).replace('#include <opaque_fragment>', 'outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(9.0));\n#include <opaque_fragment>');
    if (extra) extra(s);
  };
  const key = 'gi' + (extra ? extra.key || extra.toString().length : ''); m.customProgramCacheKey = () => key; return m;
}

// ---------- shared wear texture: chips, vertical streaks, blotches, grain ----------
function wearTex() {
  const N = 512, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    d[i] = clamp((fbm(u, v, 8, 4, 3) - 0.5) * 1.7 + 0.5) * 255;
    d[i + 1] = clamp((fbm(u, v, 40, 3, 11, 3) - 0.5) * 1.9 + 0.5) * 255;
    d[i + 2] = clamp((fbm(u, v, 4, 5, 23) - 0.5) * 2 + 0.5) * 255;
    d[i + 3] = clamp((noise(u, v, 170, 31) * 0.6 + noise(u, v, 340, 33) * 0.4 - 0.5) * 1.5 + 0.5) * 255;
  }
  return tex(d, N);
}
export function tex(d, N, srgb) { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }

// Paint shader. aE: position on a face and its half size (for edge wear). aP: wear, seed, bare metal, deck.
const PAINT_V = 'attribute vec4 aE; attribute vec4 aP; attribute vec2 aD; varying vec4 vE; flat varying vec4 vP; varying vec2 vM, vD;';
const PAINT_F = `
varying vec4 vE; flat varying vec4 vP; varying vec2 vM, vD; uniform sampler2D tWear, tDecal; uniform vec3 sunDir, sunCol; uniform vec3 bxA[${NBOX}], bxB[${NBOX}], bxC[${NBOX}]; uniform float time;
float pWet, pChip, pRust, pMetal, pGrain; vec3 pN;
float hash1(float n){ return fract(sin(n * 91.17) * 4375.85); }
// what a mirror-like deck would see: the containers, or nothing (then the sky map is right)
vec4 boxes(vec3 o, vec3 d){ float best = 60.0; vec4 c = vec4(0.0); vec3 id = 1.0 / (d + vec3(1e-5));
  for (int i = 0; i < ${NBOX}; i++) { vec3 a = (bxA[i] - o) * id, b = (bxB[i] - o) * id, lo = min(a, b), hi = max(a, b); float t = max(max(lo.x, lo.y), lo.z), e = min(min(hi.x, hi.y), hi.z); if (e < t || t < 0.02 || t > best) continue; best = t;
    vec3 n = -sign(d) * step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz), p = o + d * t; float cor = 0.82 + 0.18 * sin((abs(n.x) > 0.5 ? p.z : p.x) * 22.6); float l = max(dot(n, sunDir), 0.0);
    c = vec4(bxC[i] * cor * (sunCol * l * 0.32 + giAlong(n)), 1.0); }
  return c; }`;
const PAINT_MAP = `
  float seed = vP.y; vec2 m1 = vM * 0.31 + vec2(hash1(seed), hash1(seed + 3.0)), m2 = vM.yx * 0.083 + hash1(seed + 7.0);
  vec4 w1 = texture2D(tWear, m1), w2 = texture2D(tWear, m2), w3 = texture2D(tWear, vM * 1.37 + 0.37);
  vec3 gn = normalize(cross(dFdx(vGw), dFdy(vGw))); float up = abs(gn.y);
  float edge = min(vE.z - abs(vE.x), vE.w - abs(vE.y)); float ew = (exp(-max(edge, 0.0) * 30.0) * 0.5 + exp(-max(edge, 0.0) * 6.0) * 0.1) * smoothstep(0.0, 0.14, min(vE.z, vE.w));
  float field = w1.r * 0.54 + w2.r * 0.2 + w3.r * 0.26 + (w3.a - 0.5) * 0.05 + (w1.g - 0.5) * 0.05, wear = vP.x * (0.55 + 0.9 * w2.b);
  float th = 0.86 - wear * 0.27 - ew * (0.2 + wear * 0.9), chip = smoothstep(th, th + 0.045, field), rim = smoothstep(th - 0.055, th - 0.005, field);
  pMetal = vP.z; float deck = vP.w, wall = 1.0 - smoothstep(0.35, 0.7, up);
  // runs of rust below damage, and the grey film that salt water leaves
  vec4 st = texture2D(tWear, vec2(vM.x * 1.15 + hash1(seed + 1.0), vM.y * 0.05 + 0.3)), sb = texture2D(tWear, vec2(vM.x * 0.37 + 0.2, vM.y * 0.16 + hash1(seed + 5.0))); float run = smoothstep(0.52, 0.86, st.g * 0.6 + sb.r * 0.55 + (w2.b - 0.5) * 0.35) * wall * wear * (0.6 + 0.5 * w1.b) * smoothstep(0.45, 0.95, min(vE.w, vE.z * 4.0));
  vec3 paint = vColor.rgb; float lum = dot(paint, vec3(0.3, 0.6, 0.1));
  paint = mix(paint, vec3(lum) * 0.5 + paint * 0.62 + 0.035, (0.18 + 0.5 * w2.b) * 0.55 * (1.0 - deck)); paint *= 0.8 + 0.32 * w1.b + (w3.a - 0.5) * 0.1;
  if (vD.x > 0.0) { vec4 dc = texture2D(tDecal, vD); float keep = 1.0 - smoothstep(0.62, 0.72, w3.r * 0.55 + w1.r * 0.45 + wear * 0.08); dc.a *= 0.94 * max(keep, 0.15); paint = mix(paint, dc.rgb * (0.86 + 0.2 * w1.b), dc.a); }
  vec3 rust = mix(vec3(0.075, 0.03, 0.018), vec3(0.33, 0.115, 0.032), smoothstep(0.25, 0.75, w3.r * 0.6 + w1.a * 0.4)); rust = mix(rust, vec3(0.44, 0.2, 0.075), smoothstep(0.72, 0.95, w3.b) * 0.7);
  paint = mix(paint, mix(paint, vec3(0.33, 0.16, 0.075), 0.75), run * 0.7);
  paint = mix(paint, vec3(0.42, 0.41, 0.38), rim * (1.0 - chip) * 0.22 * (1.0 - pMetal));
  // walked-on plate: scuffs to bright steel, dirt in the lee, salt bloom, wet patches
  float scuff = deck * smoothstep(0.62, 0.8, w1.g * 0.45 + w2.r * 0.55), salt = smoothstep(0.55, 0.85, texture2D(tWear, vGw.xz * 0.057).b) * up;
  paint = mix(paint, vec3(0.3, 0.29, 0.275), scuff * 0.4); paint = mix(paint, vec3(0.62, 0.62, 0.6), salt * 0.13 * (0.4 + w3.a)); paint *= 1.0 - 0.32 * smoothstep(0.45, 0.85, texture2D(tWear, vM * 0.19 + 0.71).b) * (0.35 + 0.65 * deck);
  vec3 galv = vColor.rgb * (0.72 + 0.4 * w1.b) + (w3.a - 0.5) * 0.06;
  pChip = chip * (1.0 - pMetal * 0.5); pRust = max(pChip, run * 0.3); pGrain = w3.a;
  diffuseColor.rgb = mix(mix(paint, galv, pMetal), rust, pChip);
  float pud = texture2D(tWear, vGw.xz * 0.043 + vec2(0.13, 0.4)).r * 0.62 + texture2D(tWear, vGw.xz * 0.171).b * 0.38;
  pWet = smoothstep(0.52, 0.6, pud) * smoothstep(0.8, 0.97, up) * deck; float damp = smoothstep(0.4, 0.56, pud) * smoothstep(0.7, 0.95, up) * deck;
  diffuseColor.rgb *= mix(1.0, 0.5, max(pWet, damp * 0.75));
  pN = vec3(texture2D(tWear, m1 + vec2(0.004, 0.0)).r - w1.r, texture2D(tWear, m1 + vec2(0.0, 0.004)).r - w1.r, 0.0) * mix(0.35, 1.5, max(rim, chip)) + vec3(w3.a - 0.5, w2.a - 0.5, 0.0) * (0.05 + chip * 0.25);
  if (deck > 0.5) { vec2 tr = fract(vGw.xz * 9.0) - 0.5; pN.xy += vec2(w3.a - 0.5, w1.a - 0.5) * 0.3 * (1.0 - pWet); }`;
export function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const patch = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PAINT_V).replace('#include <begin_vertex>', '#include <begin_vertex>\nvE = aE; vP = aP; vM = uv; vD = aD;');
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>\n', '#include <lights_physical_pars_fragment>\n' + '').replace('void main() {', PAINT_F + '\nvoid main() {')
      .replace('#include <color_fragment>', PAINT_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.36 + 0.2 * w2.b + 0.12 * (pGrain - 0.5) + vP.w * 0.26, 0.34 + 0.22 * w1.b, pMetal), 0.88, pRust); roughnessFactor = mix(roughnessFactor, 0.045, pWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal * 0.85 * (1.0 - pChip);')
      .replace('#include <normal_fragment_maps>', `{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 a0 = dFdx(vM), a1 = dFdy(vM); vec3 T = q0 * a1.y - q1 * a0.y, B = q1 * a0.x - q0 * a1.x; float dt = max(dot(T, T), dot(B, B)); if (dt > 0.0) { float s = inversesqrt(dt); vec3 bn = normalize(normal - (T * s * pN.x + B * s * pN.y) * 0.9 * faceDirection); normal = normalize(mix(bn, normal, pWet)); }
        if (pWet > 0.0) { vec2 r = vec2(sin(vGw.x * 31.0 + time * 7.0 + sin(vGw.z * 23.0 + time * 3.0) * 2.0), sin(vGw.z * 37.0 - time * 6.0 + sin(vGw.x * 19.0 - time * 4.0) * 2.0)) * 0.006; normal = normalize(normal + (viewMatrix * vec4(r.x, 0.0, r.y, 0.0)).xyz * pWet); } }`)
      .replace('radiance += giSpec( iblRadiance, reflect( - geometryViewDir, geometryNormal ), material.roughness );', `{ vec3 rr = reflect(-geometryViewDir, geometryNormal), sp = giSpec(iblRadiance, rr, material.roughness);
        if (pWet > 0.02) { vec4 bx = boxes(vGw, inverseTransformDirection(rr, viewMatrix)); sp = mix(sp, mix(iblRadiance, bx.rgb, bx.a), pWet); } radiance += sp; }`);
  };
  patch.key = 'paint'; return lit(m, patch);
}

export function materials() {
  G.tWear.value = wearTex(); const S = (t, o) => lit(new THREE.MeshStandardMaterial({ ...t, roughness: 1, ...o }));
  const wood = pbr({ size: 384, bump: 1.6,
    height: (u, v) => { const b = (v * 5) % 1, e = Math.min(b, 1 - b), id = Math.floor(v * 5); return smooth(0.01, 0.045, e) * 0.5 + fbm(u, v, 3, 4, 3 + id * 5, 60) * 0.35 + noise(u, v, 6, 8, 190) * 0.12; },
    color: (u, v) => { const id = Math.floor(v * 5), g = fbm(u, v, 3, 5, 3 + id * 5, 60); const b = (v * 5) % 1, e = Math.min(b, 1 - b); let c = lerp3([0.3, 0.225, 0.145], [0.62, 0.5, 0.35], clamp(g * 1.1 + noise(0.5, v, 5, 60) * 0.3 - 0.15)); c = lerp3(c, [0.4, 0.39, 0.36], fbm(u, v, 5, 4, 41) * 0.55); return c.map((x) => x * mix(0.25, 1, smooth(0.005, 0.05, e))); }, rough: () => 0.84 });
  const weave = (a, b, s, k = 64, dirt = [0.25, 0.23, 0.18]) => pbr({ size: 256, bump: 1.3, height: (u, v) => { const x = Math.sin(u * k * 6.2832), y = Math.sin(v * k * 6.2832); return 0.5 + x * y * 0.022 + (fbm(u, v, 5, 5, s) - 0.5) * 0.5; }, color: (u, v, h) => lerp3(lerp3(a, b, fbm(u, v, 4, 5, s + 3)), dirt, smooth(0.5, 0.85, fbm(u, v, 7, 5, s + 8)) * 0.5), rough: () => 0.88 });
  const rope = pbr({ size: 256, bump: 2.2, height: (u, v) => { const t = ((u * 3 + v * 6) % 1 + 1) % 1; return Math.sin(t * Math.PI) * 0.7 + noise(u, v, 90, 3) * 0.12; }, color: (u, v) => lerp3([0.34, 0.27, 0.17], [0.68, 0.58, 0.42], Math.sin((((u * 3 + v * 6) % 1 + 1) % 1) * Math.PI) * 0.7 + noise(u, v, 60, 8) * 0.3), rough: () => 0.92 });
  return {
    paint: paintMaterial(), wood: S(wood), tarp: S(weave([0.1, 0.29, 0.38], [0.17, 0.4, 0.49], 5), { side: THREE.DoubleSide, roughness: 0.72 }), tarpG: S(weave([0.3, 0.31, 0.2], [0.44, 0.44, 0.31], 15), { side: THREE.DoubleSide, roughness: 0.85 }), rope: S(rope),
    rubber: lit(new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.78 })), glass: lit(new THREE.MeshPhysicalMaterial({ color: 0x0b151b, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }))
  };
}
