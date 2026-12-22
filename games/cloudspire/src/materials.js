// Generated surfaces. Textures carry the close detail; weather() adds world-space moss, damp, streaks
// and tone on top so no two stretches of the route repeat.
import { THREE, noise, fbm, cells, pbr, lerp3, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';

export const wind = { uT: { value: 0 }, uGust: { value: 1 } };
let grunge;
function grungeTex() {
  const N = 256, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, i = (y * N + x) * 4; d[i] = clamp((fbm(u, v, 4, 5, 3) - 0.5) * 1.9 + 0.5) * 255; d[i + 1] = clamp((fbm(u, v, 16, 4, 11) - 0.5) * 1.9 + 0.5) * 255; d[i + 2] = smooth(0.45, 0.75, fbm(u, v, 26, 3, 21, 3)) * 255; d[i + 3] = noise(u, v, 128, 31) * 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// o: moss 0..1, damp 0..1 (roughness lost in the hollows), streak 0..1, grime 0..1 (dirt where walls meet the path)
export function weather(m, o = {}) {
  grunge ||= grungeTex(); const q = { uG: { value: grunge }, uW: { value: new THREE.Vector4(o.moss ?? 0.5, o.damp ?? 0, o.streak ?? 0.5, o.grime ?? 0.5) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, q);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;').replace('#include <fog_vertex>', `#include <fog_vertex>
      vWP = flatPos; { vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wn = mat3(instanceMatrix) * wn;
      #endif
      vWN = normalize(mat3(modelMatrix) * wn); }`);
    if (o.tri) {                                               // rock: project the maps along the three axes, so nothing smears on steep faces
      const k = o.tri.toFixed(3); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec3 tw = pow(abs(normalize(vWN)), vec3(5.0)); tw /= tw.x + tw.y + tw.z; vec2 tX = vWP.zy * ${k}, tY = vWP.xz * ${k} + 0.37, tZ = vWP.xy * ${k} + 0.71;
        diffuseColor *= texture2D(map, tX) * tw.x + texture2D(map, tY) * tw.y + texture2D(map, tZ) * tw.z;
        { float e = dot(texture2D(map, tX * 4.7 + 0.2).rgb * (tw.x + tw.z) + texture2D(map, tY * 4.7).rgb * tw.y, vec3(0.333)); diffuseColor.rgb *= 0.50 + e * 2.6; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = roughness * (texture2D(roughnessMap, tX).g * tw.x + texture2D(roughnessMap, tY).g * tw.y + texture2D(roughnessMap, tZ).g * tw.z);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 g = normalize(vWN), a = texture2D(normalMap, tX).xyz * 2.0 - 1.0, b = texture2D(normalMap, tY).xyz * 2.0 - 1.0, c = texture2D(normalMap, tZ).xyz * 2.0 - 1.0;
          a.xy = a.xy * 0.75 + (texture2D(normalMap, tX * 4.7 + 0.2).xy * 2.0 - 1.0) * 0.8; b.xy = b.xy * 0.75 + (texture2D(normalMap, tY * 4.7).xy * 2.0 - 1.0) * 0.8;
          vec3 w = normalize(vec3(0.0, a.y, a.x) * tw.x + vec3(b.x, 0.0, b.y) * tw.y + vec3(c.xy, 0.0) * tw.z + g * (abs(a.z) * tw.x + abs(b.z) * tw.y + abs(c.z) * tw.z)); normal = normalize((viewMatrix * vec4(w, 0.0)).xyz); }`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform sampler2D uG; uniform vec4 uW; float gMoss, gDamp;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 wn = normalize(vWN); float up = wn.y, side = 1.0 - smoothstep(0.35, 0.7, abs(up));
        vec2 pa = vWP.xz, pb = vec2(vWP.z + vWP.x * 0.8, vWP.y);
        vec4 a = mix(texture2D(uG, pa * 0.043), texture2D(uG, pb * 0.043), side), b = mix(texture2D(uG, pa * 0.31), texture2D(uG, pb * 0.31), side), f = mix(texture2D(uG, pa * 1.7), texture2D(uG, pb * 1.7), side);
        float st = texture2D(uG, vec2((vWP.x + vWP.z) * 0.12, vWP.y * 0.05)).b * side;
        diffuseColor.rgb *= mix(vec3(0.66, 0.68, 0.74), vec3(1.18, 1.12, 1.02), a.r) * (0.80 + 0.36 * b.g);
        diffuseColor.rgb *= 1.0 - st * uW.z * 0.62;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.25, 0.09) * (0.5 + b.g * 0.5), smoothstep(0.62, 0.8, b.r) * 0.34 * uW.z);            // lichen, rust-gold
        float g = exp(-max(vWP.y, 0.0) * 2.6) * side; diffuseColor.rgb *= 1.0 - g * uW.w * (0.45 + 0.4 * b.r);
        gMoss = smoothstep(0.0, 0.30, uW.x * 1.25 - 1.20 + clamp(up, -0.4, 1.0) * 0.30 + a.g * 0.36 + b.r * 0.30 + (f.r - 0.5) * 0.42 + (f.g - 0.5) * 0.24 + 0.09 + g * 0.22) ;
        vec3 mc = mix(vec3(0.030, 0.042, 0.012), vec3(0.115, 0.135, 0.040), f.g * 0.75 + b.g * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, mc, gMoss * 0.93);
        gDamp = uW.y * smoothstep(0.42, 0.66, a.g * 0.6 + b.r * 0.4) * smoothstep(0.6, 0.95, up) * (1.0 - gMoss); diffuseColor.rgb *= 1.0 - gDamp * 0.5; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.97, gMoss); roughnessFactor = mix(roughnessFactor, 0.16, gDamp * 0.8);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, gDamp * 0.75));');
  };
  m.customProgramCacheKey = () => 'weather' + (o.tri || ''); return m;
}
// Light through thin cloth, and a wind wave that grows with `color.a`-like weight kept in uv2-free form:
// the flag builder stores the free-hanging weight in the alpha of a vec4 colour.
export function windy(m, amp = 1, lit = 0.5) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = wind.uT; s.uniforms.uGust = wind.uGust;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uT, uGust;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 w0 = (modelMatrix * vec4(position, 1.0)).xyz; float ph = w0.z * 1.7 + w0.x * 1.1 - uT * 7.0, sl = w0.z * 0.23 + uT * 1.3; float g = uGust * (0.75 + 0.45 * sin(sl));
          vec3 o = vec3(-0.62 * g + 0.16 * sin(ph + position.y * 5.0), 0.20 * g * g + 0.05 * sin(ph * 1.3 + position.y * 7.0), 0.55 * g + 0.17 * cos(ph * 0.9 + position.y * 4.0)); transformed += o * sway * ${amp.toFixed(2)}; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { float back = max(0.0, dot(-normal, directionalLights[0].direction)); reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * back * ${lit.toFixed(2)}; }
        #endif`);
  };
  m.customProgramCacheKey = () => 'windy' + amp + lit; return m;
}

function flagsTexture() {
  // eight dyed cloths, each block-printed with its own geometric border and device
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), r = rng(5), dye = ['#a3231c', '#d9952a', '#e6dcc4', '#2e5a43', '#274a78', '#b8501f', '#7c1f2c', '#c9b58a'];
  dye.forEach((col, i) => {
    x.save(); x.translate(i * 128, 0); x.beginPath(); x.rect(0, 0, 128, 256); x.clip(); x.fillStyle = col; x.fillRect(0, 0, 128, 256);
    x.strokeStyle = x.fillStyle = i === 2 || i === 7 ? 'rgba(70,24,16,.72)' : 'rgba(20,12,10,.5)'; x.lineWidth = 3; x.strokeRect(9, 12, 110, 226); x.lineWidth = 1.5; x.strokeRect(14, 17, 100, 216);
    for (let k = 0; k < 9; k++) for (const y of [24, 219]) x.fillRect(19 + k * 10.3, y, 6, 6);
    x.save(); x.translate(64, 100); const n = [8, 6, 12, 5, 8, 10, 6, 7][i]; for (let k = 0; k < n; k++) { x.rotate(Math.PI * 2 / n); x.beginPath(); x.ellipse(0, -26, 6, 15, 0, 0, 7); x.stroke(); x.beginPath(); x.arc(0, -44, 2.4, 0, 7); x.fill(); } x.beginPath(); x.arc(0, 0, 9, 0, 7); x.stroke(); x.beginPath(); x.arc(0, 0, 4, 0, 7); x.fill(); x.restore();
    for (let y = 164; y < 208; y += 9) { let q = 22; while (q < 100) { const w = 4 + r() * 13; x.fillRect(q, y, Math.min(w, 106 - q), 3.2); q += w + 4; } }
    x.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 260; k++) { x.fillStyle = r() > 0.5 ? 'rgba(255,240,214,.05)' : 'rgba(20,10,8,.06)'; x.beginPath(); x.ellipse(r() * 128, r() * 256, 3 + r() * 20, 2 + r() * 9, r() * 3, 0, 7); x.fill(); }
    const g = x.createLinearGradient(0, 190, 0, 256); g.addColorStop(0, 'rgba(40,24,16,0)'); g.addColorStop(1, 'rgba(40,24,16,.42)'); x.fillStyle = g; x.fillRect(0, 0, 128, 256); x.restore();
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function materials() {
  const S = (t, o, w) => { const m = new THREE.MeshStandardMaterial({ ...t, roughness: 1, vertexColors: true, ...o }); return w ? weather(m, w) : m; };
  // weathered limestone, 2 m tile: pits, chisel marks, hairline cracks
  const crack = (u, v) => { const w = (noise(u, v, 24, 41) - 0.5) * 0.06, c = cells(u + w, v + w, 5, 17); return 1 - smooth(0.004, 0.03, c.edge); };
  const ix = (u, v) => ((v * 512) | 0) * 512 + ((u * 512) | 0);
  const A = new Float32Array(512 * 512), K = new Float32Array(512 * 512), F = new Float32Array(512 * 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const u = (x + 0.5) / 512, v = (y + 0.5) / 512, i = y * 512 + x; A[i] = fbm(u, v, 5, 6, 2); K[i] = crack(u, v) * smooth(0.45, 0.6, noise(u, v, 5, 77)); F[i] = noise(u, v, 128, 6); }
  
  const P = new Float32Array(512 * 512); for (let i = 0; i < P.length; i++) { const u = (i % 512) / 512, v = (i >> 9) / 512, c = cells(u, v, 70, 8), k = smooth(0.6, 0.8, noise(u, v, 9, 12)); P[i] = k > 0 && c.id > 0.6 ? (1 - smooth(0.12, 0.34, c.d1 / (0.5 + c.id))) * k : 0; } const pit = (u, v) => P[ix(u, v)];
  const lime = pbr({ size: 512, bump: 2.4,
    height: (u, v) => { const i = ix(u, v); return 0.5 + (A[i] - 0.5) * 0.5 + F[i] * 0.05 + (noise(u, v, 90, 44, 14) - 0.5) * 0.05 - pit(u, v) * 0.07 - K[i] * 0.1; },
    color: (u, v, h) => { const i = ix(u, v); let c = lerp3([0.55, 0.52, 0.475], [0.80, 0.765, 0.70], smooth(0.3, 0.7, A[i]) * 0.8 + F[i] * 0.2); c = lerp3(c, [0.42, 0.42, 0.43], smooth(0.55, 0.8, fbm(u, v, 9, 3, 50)) * 0.5); return c.map((q) => q * (1 - pit(u, v) * 0.35) * (1 - K[i] * 0.45)); },
    rough: (u, v) => { const i = ix(u, v); return 0.78 - (A[i] - 0.5) * 0.5 + F[i] * 0.1; } });
  // fractured schist, 3 m tile: tilted plates, ridged grain, sharp breaks
  const RH = new Float32Array(512 * 512), RC = new Float32Array(512 * 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const u = (x + 0.5) / 512, v = (y + 0.5) / 512, i = y * 512 + x, w = (A[i] - 0.5) * 0.22, wx = (F[i] - 0.5) * 0.006, a = cells(u + w * 0.5 + wx, v + w + wx, 6, 62), b = cells(u - w * 0.4 + wx, v * 1 + w * 0.6 - wx, 17, 66); let g = 0, am = 0.5, f = 7;
    for (let o = 0; o < 5; o++) { g += am * (1 - Math.abs(noise(u + w * 0.3, v, f, 63 + o, f) * 2 - 1)); f *= 2; am *= 0.55; }
    RC[i] = a.id * 0.3 + b.id * 0.3 + g * 0.5; RH[i] = 0.46 * g + a.id * 0.10 + a.d1 * (a.id - 0.4) * 0.26 + b.id * 0.05 + b.d1 * (b.id - 0.5) * 0.12;
  }
  const rock = pbr({ size: 512, bump: 3.4, height: (u, v) => RH[ix(u, v)],
    color: (u, v, h) => { const i = ix(u, v); let c = lerp3([0.27, 0.26, 0.26], [0.60, 0.575, 0.54], clamp(smooth(0.2, 0.52, h) * 0.75 + (RC[i] - 0.4) * 0.35 + (F[i] - 0.5) * 0.25)); c = lerp3(c, [0.46, 0.35, 0.25], smooth(0.5, 0.7, A[i]) * 0.4); return c; },
    rough: (u, v, h) => 0.92 - RC[ix(u, v)] * 0.2 });
  // carved frieze, 1 m tile: linked rings between beaded bands over a row of lotus petals
  const carve = (u, v) => {
    const line = (d, w) => 1 - smooth(w * 0.5, w, Math.abs(d)); let h = 0; const v2 = v;
    for (const y of [0.05, 0.47, 0.93]) h = Math.max(h, line(v2 - y, 0.022));
    for (const y of [0.11, 0.41]) { const a = (u * 14) % 1 - 0.5, b = (v2 - y) * 14; h = Math.max(h, 1 - smooth(0.2, 0.42, Math.hypot(a, b))); }
    const a = (u * 4) % 1 - 0.5, b = (v2 - 0.26) * 4; for (const o of [-0.5, 0, 0.5]) h = Math.max(h, line(Math.hypot(a - o, b) - 0.34, 0.09)); h = Math.max(h, 1 - smooth(0.05, 0.13, Math.hypot(a, b)));
    const p = (u * 7) % 1 - 0.5, t = (v2 - 0.52) / 0.38; if (t > 0 && t < 1) { const w = 0.46 * Math.sqrt(Math.max(0, 1 - t * t)); h = Math.max(h, smooth(0, 0.1, w - Math.abs(p)) * (0.55 + 0.45 * smooth(0.02, 0.16, Math.abs(p))) * 0.95); }
    return h;
  };
  const frieze = pbr({ size: 512, bump: 2.2,
    height: (u, v) => { const i = ix(u, v), wear = smooth(0.35, 0.7, A[i]); return 0.35 + carve(u, v) * 0.32 * (0.35 + 0.65 * wear) + (A[i] - 0.5) * 0.3 + F[i] * 0.04 - pit(u, v) * 0.1; },
    color: (u, v) => { const i = ix(u, v), k = carve(u, v); const c = lerp3([0.54, 0.50, 0.45], [0.80, 0.755, 0.68], smooth(0.3, 0.7, A[i])); return c.map((q) => q * mix(0.48, 1.04, k) * (0.9 + F[i] * 0.2)); }, rough: (u, v) => 0.86 - carve(u, v) * 0.16 });
  const wood = pbr({ size: 512, bump: 1.7,
    height: (u, v) => fbm(u, v, 34, 3, 3, 2) * 0.6 + noise(u, v, 170, 8, 5) * 0.2 - (1 - smooth(0.0, 0.05, Math.abs(fbm(u, v, 10, 3, 12, 1) - 0.5))) * 0.22,
    color: (u, v, h) => lerp3(lerp3([0.10, 0.065, 0.045], [0.36, 0.25, 0.165], smooth(0.2, 0.7, h)), [0.36, 0.33, 0.30], smooth(0.5, 0.8, fbm(u, v, 6, 4, 14, 2)) * 0.55), rough: (u, v, h) => 0.9 - h * 0.15 });
  const plaster = pbr({ size: 512, bump: 1.3,
    height: (u, v) => 0.5 + (fbm(u, v, 7, 5, 80) - 0.5) * 0.4 - smooth(0.6, 0.64, fbm(u, v, 4, 5, 84)) * 0.16,
    color: (u, v) => { const f = smooth(0.6, 0.64, fbm(u, v, 4, 5, 84)); return lerp3(lerp3([0.62, 0.55, 0.45], [0.86, 0.80, 0.69], fbm(u, v, 5, 5, 81)), [0.42, 0.32, 0.23], f * 0.85); }, rough: () => 0.92 });
  const metal = pbr({ size: 256, bump: 0.8,
    height: (u, v) => fbm(u, v, 9, 4, 90), color: (u, v) => { const g = smooth(0.52, 0.72, fbm(u, v, 5, 5, 91)); return lerp3(lerp3([0.42, 0.25, 0.10], [0.86, 0.60, 0.27], fbm(u, v, 12, 3, 92)), [0.17, 0.27, 0.21], g * 0.75); },
    rough: (u, v) => 0.26 + smooth(0.48, 0.72, fbm(u, v, 5, 5, 91)) * 0.5 + noise(u, v, 40, 93) * 0.1 });
  const M = {
    slab: S(lime, { color: 0xe4dccf, envMapIntensity: 1.1 }, { moss: 0.36, damp: 1, streak: 0.12, grime: 0 }),
    stone: S(lime, { color: 0xe6d9c6 }, { moss: 0.42, streak: 0.85, grime: 0.8 }),
    dark: S(lime, { color: 0x877e75 }, { moss: 0.6, streak: 0.8, grime: 0.6 }),
    carved: S(frieze, { color: 0xe8dac4 }, { moss: 0.34, streak: 0.7, grime: 0.7 }),
    rock: S(rock, { color: 0xddd2c6 }, { moss: 0.58, streak: 0.8, grime: 0.3, tri: 0.34 }),
    wood: S(wood, { color: 0xd8c8b8 }, { moss: 0.22, streak: 0.4, grime: 0.4 }),
    ochre: S(plaster, { color: 0xc4703a }, { moss: 0.12, streak: 1, grime: 0.8 }),
    white: S(plaster, { color: 0xf0e6d4 }, { moss: 0.12, streak: 1, grime: 0.8 }),
    clay: S(rock, { color: 0x9b5a40 }, { moss: 0.44, streak: 0.6, grime: 0.2 }),
    bronze: S(metal, { color: 0xffffff, metalness: 0.9, envMapIntensity: 1.25 }),
    iron: S(metal, { color: 0x55504a, metalness: 0.8 }),
    void: new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.95, envMapIntensity: 0.15 }),
    rope: S(wood, { color: 0x9c8262 }),
    ember: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.42, 0.12).multiplyScalar(3.4) }),
    grass: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.8 }), 0.35, 1.1),
    flag: windy(new THREE.MeshStandardMaterial({ map: flagsTexture(), vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), 1, 0.75)
  };
  return M;
}
