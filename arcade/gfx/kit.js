// Procedural PBR building blocks shared by the cabinet views: tileable noise -> albedo / normal /
// roughness sets, studio light probes, sprites and particles. No image files are loaded.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export * as THREE from 'three';
export { RoundedBoxGeometry };
export { Stage, fitCamera } from './stage.js';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------- tileable noise (u, v in 0..1; f = lattice cells across the tile) ----------
const R = new Float32Array(65536); { const r = rng(1337); for (let i = 0; i < 65536; i++) R[i] = r(); }
const at = (x, y, s) => R[(x * 374761 + y * 668265 + s * 9277) & 65535];
export function noise(u, v, f, s = 0, fy = f) {
  const x = u * f, y = v * fy, x0 = Math.floor(x), y0 = Math.floor(y);
  let a = x - x0, b = y - y0; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  // written out flat: textures call this millions of times while a game loads
  let xa = x0 % f, ya = y0 % fy; if (xa < 0) xa += f; if (ya < 0) ya += fy;
  let xb = xa + 1, yb = ya + 1; if (xb >= f) xb -= f; if (yb >= fy) yb -= fy;
  const X = xa * 374761, X1 = xb * 374761, Y = ya * 668265 + s * 9277, Y1 = yb * 668265 + s * 9277;
  const p = R[(X + Y) & 65535], q = R[(X + Y1) & 65535], t = p + (R[(X1 + Y) & 65535] - p) * a;
  return t + (q + (R[(X1 + Y1) & 65535] - q) * a - t) * b;
}
export function fbm(u, v, f, oct = 5, s = 0, fy = f) {
  let t = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { t += a * noise(u, v, f, s + i, fy); n += a; a *= 0.5; f *= 2; fy *= 2; }
  return t / n;
}
// cellular distance: 0 at feature points, ~1 at cell borders; also returns the cell's random id
export function cells(u, v, f, s = 0) {
  const x = u * f, y = v * f, x0 = Math.floor(x), y0 = Math.floor(y); let d1 = 81, d2 = 81, id = 0;
  for (let j = -1; j <= 1; j++) {
    let cy = (y0 + j) % f; if (cy < 0) cy += f;
    for (let i = -1; i <= 1; i++) {
      let cx = (x0 + i) % f; if (cx < 0) cx += f;
      const k = cx * 374761 + cy * 668265 + s * 9277, dx = x0 + i + R[k & 65535] - x, dy = y0 + j + R[(k + 64939) & 65535] - y, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = R[(k + 120601) & 65535]; } else if (d < d2) d2 = d;
    }
  }
  d1 = Math.sqrt(d1); d2 = Math.sqrt(d2);
  return { d1, d2, edge: d2 - d1, id };
}

// Build { map, normalMap, roughnessMap } from per-texel functions.
//   height(u, v) -> 0..1,  color(u, v, h) -> [r, g, b] sRGB 0..1,  rough(u, v, h) -> 0..1
export function pbr({ size = 512, height, color, rough, bump = 2, repeat = [1, 1], aniso = 8 }) {
  const N = size, H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height((x + 0.5) / N, (y + 0.5) / N);
  const mk = (fill, srgb) => {
    const d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; fill(d, i, x, y); d[i + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  const out = {};
  const k = bump * N / 128;
  out.normalMap = mk((d, i, x, y) => {
    const dx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * k, dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * k;
    const l = 1 / Math.sqrt(dx * dx + dy * dy + 1); d[i] = (-dx * l * 0.5 + 0.5) * 255; d[i + 1] = (-dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255;
  });
  if (color) out.map = mk((d, i, x, y) => { const c = color((x + 0.5) / N, (y + 0.5) / N, H[y * N + x]); d[i] = clamp(c[0]) * 255; d[i + 1] = clamp(c[1]) * 255; d[i + 2] = clamp(c[2]) * 255; }, true);
  if (rough) out.roughnessMap = mk((d, i, x, y) => { d[i] = d[i + 1] = d[i + 2] = clamp(rough((x + 0.5) / N, (y + 0.5) / N, H[y * N + x])) * 255; });
  return out;
}
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export { lerp3 };

// ---------- stock materials ----------
export function wood({ dark = [0.16, 0.085, 0.045], light = [0.42, 0.25, 0.14], repeat = [1, 1], gloss = 0.35, size = 512, seed = 0 } = {}) {
  const grain = (u, v) => { const w = u + (fbm(u, v, 3, 3, seed, 2) - 0.5) * 0.16; return { ring: fbm(w, v, 18, 3, seed + 5, 1), pore: noise(w, v, 190, seed + 9, 7), fine: noise(w, v, 128, seed + 21, 3) }; };
  const t = pbr({ size, repeat, bump: 0.5,
    height: (u, v) => { const g = grain(u, v); return 0.6 * g.ring + 0.25 * g.fine - (g.pore > 0.74 ? 0.35 : 0); },
    color: (u, v) => { const g = grain(u, v); let c = lerp3(dark, light, clamp(smooth(0.25, 0.75, g.ring) * 0.75 + g.fine * 0.3)); if (g.pore > 0.74) c = c.map((x) => x * 0.6); return c; },
    rough: (u, v) => gloss + 0.22 * noise(u, v, 60, seed, 6) + 0.1 * fbm(u, v, 5, 3, seed + 3) });
  return new THREE.MeshPhysicalMaterial({ ...t, roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.28 });
}
export function brushed({ color = 0xb9bcc4, rough = 0.32, repeat = [1, 1], seed = 0 } = {}) {
  const t = pbr({ size: 256, repeat, bump: 0.22, height: (u, v) => noise(u, v, 4, seed, 128) * 0.6 + noise(u, v, 9, seed + 1, 256) * 0.4, rough: (u, v) => rough + 0.22 * noise(u, v, 5, seed + 2, 128) + 0.12 * fbm(u, v, 4, 3, seed + 4) });
  return new THREE.MeshStandardMaterial({ ...t, color, metalness: 1, roughness: 1 });
}
export function stone({ a = [0.3, 0.3, 0.31], b = [0.55, 0.53, 0.5], repeat = [1, 1], rough = 0.82, size = 512, bump = 1.8, seed = 0, f = 6 } = {}) {
  const t = pbr({ size, repeat, bump,
    height: (u, v) => fbm(u, v, f, 6, seed) * 0.8 + (1 - Math.abs(noise(u, v, f * 2, seed + 9) * 2 - 1)) * 0.2,
    color: (u, v, h) => { const s = noise(u, v, 200, seed + 3); return lerp3(a, b, clamp(smooth(0.25, 0.75, h) + (s - 0.5) * 0.35)); },
    rough: (u, v, h) => rough + (0.5 - h) * 0.3 });
  return new THREE.MeshStandardMaterial({ ...t, roughness: 1 });
}

// ---------- light probes ----------
// panels: [{ pos, size: [w, h], color, power }] facing the origin, inside a dim room
export function studioEnv(renderer, panels, room = 0x15161a, blur = 0.02) {
  const s = new THREE.Scene(); s.background = new THREE.Color(room);
  for (const p of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(...p.size), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color ?? 0xffffff).multiplyScalar(p.power ?? 5), side: THREE.DoubleSide }));
    m.position.set(...p.pos); m.lookAt(0, 0, 0); s.add(m);
  }
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, blur, 0.1, 100).texture; g.dispose(); return t;
}

// smooth-shaded icosphere, ready to be displaced
export function blob(r, detail) { const g = new THREE.IcosahedronGeometry(r, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); const m = mergeVertices(g, 1e-4), p = m.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + p.getZ(i) * 0.4) / r * 0.5; uv[i * 2 + 1] = (p.getY(i) + p.getZ(i) * 0.6) / r * 0.5; } m.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); m.computeVertexNormals(); return m; }

// ---------- sprites / particles ----------
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const N = 128, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const r = Math.hypot(x - 63.5, y - 63.5) / 63.5, k = Math.pow(clamp(1 - r), 2.6), i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = k * 255; }
  glowTex = new THREE.DataTexture(d, N, N); glowTex.magFilter = glowTex.minFilter = THREE.LinearFilter; glowTex.needsUpdate = true; return glowTex;
}
export function glow(color, size, power = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(power), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size); return s;
}
// Immediate-mode instanced meshes: begin(); add(matrix, color)...; end()
export class Batch extends THREE.InstancedMesh {
  constructor(geo, mat, max, o = {}) {
    super(geo, mat, max); this.max = max; this.count = 0; this.frustumCulled = false;
    this.castShadow = o.cast !== false; this.receiveShadow = o.receive !== false;
    if (o.color !== false) this.setColorAt(0, new THREE.Color(1, 1, 1));
  }
  begin() { this.count = 0; }
  add(m, c) { if (this.count >= this.max) return; this.setMatrixAt(this.count, m); if (c && this.instanceColor) this.setColorAt(this.count, c); this.count++; }
  end() { this.instanceMatrix.needsUpdate = true; if (this.instanceColor) this.instanceColor.needsUpdate = true; }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function trs(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { return _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)); }

// Rigid debris: bounces on floorAt height, fades by shrinking.
export class Debris {
  constructor(scene, geo, mat, max = 260, o = {}) {
    this.b = new Batch(geo, mat, max, o); scene.add(this.b); this.list = []; this.max = max; this.g = o.gravity || new THREE.Vector3(0, -9, 0); this.floor = o.floor; this.axis = o.axis || 'y';
  }
  spawn(p, v, color, size, life = 1.4) {
    if (this.list.length >= this.max) this.list.shift();
    const r = Math.random;
    this.list.push({ p: p.clone(), v: v.clone(), r: new THREE.Euler(r() * 6, r() * 6, r() * 6), w: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(22), c: new THREE.Color(color), s: size, sx: 0.6 + r() * 0.8, sy: 0.6 + r() * 0.8, t: life, life });
  }
  update(dt) {
    const b = this.b, ax = this.axis; b.begin();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]; d.t -= dt; if (d.t <= 0) { this.list.splice(i, 1); continue; }
      d.v.addScaledVector(this.g, dt); d.p.addScaledVector(d.v, dt);
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      if (this.floor !== undefined && d.p[ax] < this.floor + d.s * 0.4 && d.v[ax] < 0) { d.p[ax] = this.floor + d.s * 0.4; d.v[ax] *= -0.35; d.v.multiplyScalar(0.72); d.w.multiplyScalar(0.5); }
      const k = d.s * Math.min(1, d.t / 0.3);
      b.add(trs(d.p.x, d.p.y, d.p.z, d.r.x, d.r.y, d.r.z, k * d.sx, k * d.sy, k), d.c);
    }
    b.end();
  }
}
// Additive spark points
export class Sparks {
  constructor(scene, max = 400) {
    this.max = max; this.list = [];
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.siz = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.siz, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 800 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float px; void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * px / -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float k = pow(max(0.0, 1.0 - r), 2.2); gl_FragColor = vec4(c * k, k); }' });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, color, size = 0.12, life = 0.6, g = -6, drag = 1.5) { if (this.list.length >= this.max) this.list.shift(); this.list.push({ x, y, z, vx, vy, vz, c: new THREE.Color(color), size, life, t: life, g, drag }); }
  update(dt, h) {
    let n = 0; this.mat.uniforms.px.value = h * 1.6;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t -= dt; if (p.t <= 0) { this.list.splice(i, 1); continue; }
      p.vy += p.g * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const a = p.t / p.life; this.pos.set([p.x, p.y, p.z], n * 3); this.col.set([p.c.r * a, p.c.g * a, p.c.b * a], n * 3); this.siz[n] = p.size * (0.4 + 0.6 * a); n++;
    }
    const g = this.points.geometry; g.setDrawRange(0, n); for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true;
  }
}
// Fires once for each object newly pushed into a game's effect array.
export class Fresh { constructor() { this.seen = new WeakSet(); } each(list, fn) { for (const o of list || []) if (!this.seen.has(o)) { this.seen.add(o); fn(o); } } }
export function camShake(cam, amt, t) { if (amt <= 0) return; cam.position.x += Math.sin(t * 91) * amt; cam.position.y += Math.sin(t * 77 + 2) * amt; cam.updateMatrixWorld(); }
