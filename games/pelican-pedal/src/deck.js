// The boards you ride on: one ribbon round the loop, wet from the night's rain, mirrored by a planar reflection.
import { THREE, V, rng, clamp, mix, smooth, mesh } from './lib.js';
import { pbr, noise, fbm, lerp3 } from '../../../arcade/gfx/kit.js';
import { Mirror, wet } from '../../../arcade/gfx/mirror.js';
import { at, LEN, HALF } from './path.js';

const TILE = 2.4, BOARDS = 16;                                            // metres per texture tile, boards per tile
export function plankTextures() {
  const r = rng(5), B = Array.from({ length: BOARDS }, () => ({ tone: r(), hue: r(), jx: r(), grey: r(), split: r() }));
  const gr = (u, v, i, s) => { const w = u + i * 0.137, b = (v * BOARDS) % 1, bend = (noise(w, 0.5, 5, 7 + i) - 0.5) * 0.4; return { ring: fbm(w % 1, (b * 0.16 + bend * 0.08 + i * 0.31) % 1, 4, 3, 3, 90), fine: noise(w % 1, v, 10, 9, 420), knot: noise(w % 1, v, 9, 21, 40) }; };
  const cache = new Array(1024 * 1024), grc = (u, v, i) => { const k = Math.floor(v * 1024) * 1024 + Math.floor(u * 1024); return cache[k] || (cache[k] = gr(u, v, i)); };
  const ed = (u, v) => { const i = Math.floor(v * BOARDS) % BOARDS, b = (v * BOARDS) % 1, e = Math.min(b, 1 - b) * TILE / BOARDS, j = Math.min(Math.abs(u - B[i].jx), 1 - Math.abs(u - B[i].jx)) * TILE; return { i, b, e, j }; };
  const nail = (u, b, i) => { let d = 9; if (Math.abs(b - 0.5) < 0.02 || b < 0.07 || b > 0.93) return d; for (let k = 0; k < 4; k++) for (const y of [0.27, 0.73]) { const x = (k + 0.5) / 4 + (B[i].hue - 0.5) * 0.02; d = Math.min(d, Math.hypot((u - x) * TILE, (b - y) * TILE / BOARDS)); } return d; };
  return pbr({ size: 1024, bump: 1.15, aniso: 16,
    height: (u, v) => { const q = ed(u, v), g = grc(u, v, q.i), n = nail(u, q.b, q.i); return 0.5 - (1 - smooth(0.002, 0.011, q.e)) * 0.42 - (1 - smooth(0.001, 0.004, q.j)) * 0.3 + (g.ring - 0.5) * 0.17 + (g.fine - 0.5) * 0.07 - smooth(0.76, 0.86, g.knot) * 0.05 - (Math.abs(q.b - 0.5) < 0.4 ? 0.05 * Math.cos((q.b - 0.5) * Math.PI) : 0) - (n < 0.0048 ? 0.12 : 0) + (B[q.i].tone - 0.5) * 0.05; },
    color: (u, v, h) => { const q = ed(u, v), g = grc(u, v, q.i), b = B[q.i], n = nail(u, q.b, q.i); let c = lerp3([0.33, 0.29, 0.25], [0.7, 0.64, 0.56], clamp((g.ring - 0.28) * 1.7 + (g.fine - 0.5) * 0.35)); c = lerp3(c, [0.46, 0.35, 0.235], b.hue * 0.5); c = c.map((x) => x * mix(0.78, 1.14, b.tone)); c = lerp3(c, [0.25, 0.27, 0.19], smooth(0.55, 0.8, fbm(u, v, 5, 4, 60)) * 0.4); c = lerp3(c, [0.17, 0.09, 0.05], (1 - smooth(0.003, 0.03, n)) * 0.6 + (n < 0.0048 ? 0.4 : 0)); const e = smooth(0.0015, 0.013, q.e) * smooth(0.0005, 0.004, q.j); return c.map((x) => x * mix(0.12, 1, e)); },
    rough: (u, v, h) => 0.78 - (0.5 - h) * 0.25 + noise(u, v, 90, 6) * 0.08 });
}
export function buildDeck(stage, M) {
  const { scene } = stage, mirror = new Mirror(stage, { y: 0, scale: 0.5 });
  const NS = 620, W = 10, pos = [], uv = [], idx = [], q = {};
  for (let i = 0; i <= NS; i++) for (let j = 0; j <= W; j++) { const s = i / NS * LEN, l = (j / W * 2 - 1) * HALF; at(s, l, q); pos.push(q.x, 0, q.z); uv.push(l / TILE, Math.round(LEN / TILE) * i / NS); }
  for (let i = 0; i < NS; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  // where water still lies: r puddles, g general damp, b fine speckle
  const pd = new Uint8Array(512 * 512 * 4); for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const u = x / 512, v = y / 512, i = (y * 512 + x) * 4; pd[i] = smooth(0.5, 0.6, fbm(u, v, 7, 6, 61)) * 255; pd[i + 1] = fbm(u, v, 9, 5, 71) * 255; pd[i + 2] = noise(u, v, 256, 5) * 255; pd[i + 3] = 255; }
  const pt = new THREE.DataTexture(pd, 512, 512); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.magFilter = THREE.LinearFilter; pt.minFilter = THREE.LinearMipmapLinearFilter; pt.generateMipmaps = true; pt.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ ...plankTextures(), roughness: 1, normalScale: new THREE.Vector2(0.75, 0.75) });
  wet(m, mirror, { uniforms: { tPuddle: { value: pt } }, decl: 'uniform sampler2D tPuddle; float boardK = 1.0;', mask: 'vec3 t = texture2D(tPuddle, wp / 17.0).rgb; float d = texture2D(tPuddle, wp / 4.3 + 0.37).g; return clamp(t.r * 0.8 + smoothstep(0.3, 0.72, t.g * 0.6 + d * 0.45) * 0.6 + 0.14, 0.0, 1.0) * boardK;',
    ripple: 'return (texture2D(tPuddle, wp * 0.9 + mTime * 0.03).gb - 0.5) * 0.02;', darken: 0.5, distort: 0.1, blur: 7, f0: 0.045 });
  const base = m.onBeforeCompile;                                          // then vary board by board, so the tile never shows
  m.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('varying vec3 vWp;', 'varying vec3 vWp; varying vec2 vB;').replace('#include <project_vertex>', 'vB = uv;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vWp;', 'varying vec3 vWp; varying vec2 vB; float bh(float n){ return fract(sin(n * 91.345) * 47453.5453); }')
      .replace('float wetK = wetMask(vWp.xz);', `float bid = floor(vB.y * ${BOARDS}.0), bf = fract(vB.y * ${BOARDS}.0); boardK = mix(smoothstep(0.02, 0.12, min(bf, 1.0 - bf)), 0.85, clamp(fwidth(vB.y) * 16.0 * 9.0, 0.0, 1.0)); diffuseColor.rgb *= mix(vec3(0.74, 0.75, 0.77), vec3(1.16, 1.1, 1.02), bh(bid)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, 0.88, 0.68), step(0.9, bh(bid + 31.0)) * 0.8);
        float track = exp(-pow(vB.x * ${TILE.toFixed(1)} / 1.0, 2.0)); diffuseColor.rgb *= mix(0.86, 1.08, track); float wetK = wetMask(vWp.xz) * mix(1.0, 0.86, track);`); };
  m.customProgramCacheKey = () => 'deck';
  const deck = mesh(g, m, false, true); scene.add(deck); mirror.hide.push(deck);
  return { deck, mirror, mat: m, puddle: pt };
}
