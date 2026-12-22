// Herring gulls: standing on rails and boards, or gliding round the pier. Three instanced meshes in all.
import { THREE, V, TAU, clamp, mix, smooth, collector } from './lib.js';
import { Batch } from '../../../arcade/gfx/kit.js';
const W = [0.9, 0.89, 0.86], G = [0.36, 0.4, 0.45], B = [0.02, 0.02, 0.022];
function tinted(g, f) { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function body(stand) {                                                  // z forward, origin at the belly
  const K = stand ? [[0.03, -0.27, 0.006], [0.035, -0.2, 0.03], [0.045, -0.1, 0.062], [0.06, 0.0, 0.078], [0.095, 0.075, 0.066], [0.15, 0.105, 0.043], [0.195, 0.118, 0.041], [0.225, 0.135, 0.036], [0.228, 0.168, 0.016], [0.222, 0.2, 0.009], [0.21, 0.226, 0.003]] : [[0.02, -0.27, 0.008], [0.02, -0.2, 0.03], [0.02, -0.1, 0.055], [0.02, 0, 0.068], [0.03, 0.09, 0.058], [0.045, 0.15, 0.043], [0.055, 0.19, 0.038], [0.056, 0.222, 0.024], [0.05, 0.25, 0.01], [0.04, 0.285, 0.003]];
  const N = 14, pos = [], idx = [], T = (K.length - 1) * 4; const cu = new THREE.CatmullRomCurve3(K.map(([y, z, r]) => V(r, y, z))), p = V(), a = V(), b = V(); for (let i = 0; i <= T; i++) { const t = i / T; cu.getPoint(t, p); cu.getPoint(Math.max(0, t - 0.01), a); cu.getPoint(Math.min(1, t + 0.01), b); let ty = b.y - a.y, tz = b.z - a.z; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; for (let j = 0; j <= N; j++) { const h = j / N * TAU, r = Math.max(0.002, p.x); pos.push(Math.sin(h) * r * 0.86, p.y + Math.cos(h) * r * tz, p.z - Math.cos(h) * r * ty); } }
  for (let i = 0; i < T; i++) for (let j = 0; j < N; j++) { const q = i * (N + 1) + j, w = q + N + 1; idx.push(q, w, q + 1, w, w + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const bz = stand ? 0.165 : 0.235; const out = [tinted(g.toNonIndexed(), (x, y, z) => (z > bz ? (z > bz + 0.03 && y < (stand ? 0.222 : 0.048) ? [0.7, 0.08, 0.03] : [0.85, 0.55, 0.08]) : z < -0.21 ? W : stand && z < 0.07 && y > 0.02 + z * 0.4 && Math.abs(x) > 0.0 ? (z < -0.17 ? B : G) : W))];
  const add = (q, c) => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); out.push(tinted(q, () => c)); };
  if (stand) for (const e of [1, -1]) { add(new THREE.SphereGeometry(0.1, 12, 8).scale(0.22, 0.5, 1.55).rotateX(0.18).translate(e * 0.052, 0.045, -0.085), G); add(new THREE.ConeGeometry(0.02, 0.16, 6).rotateX(-Math.PI / 2 - 0.08).translate(e * 0.028, 0.028, -0.27), B); add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.12, 6).translate(e * 0.028, -0.06, 0.01), [0.75, 0.4, 0.33]); add(new THREE.CircleGeometry(0.032, 5, 0.9, 1.3).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(e * 0.028, -0.117, 0.0), [0.75, 0.4, 0.33]); }
  for (const e of [1, -1]) add(new THREE.SphereGeometry(0.0062, 8, 6).translate(e * (stand ? 0.0275 : 0.027), stand ? 0.234 : 0.063, stand ? 0.15 : 0.207), [0.02, 0.02, 0.015]);
  const n = out.reduce((s, q) => s + q.attributes.position.count, 0), P = new Float32Array(n * 3), M = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0; for (const q of out) { P.set(q.attributes.position.array, o); M.set(q.attributes.normal.array, o); C.set(q.attributes.color.array, o); o += q.attributes.position.array.length; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(P, 3)); r.setAttribute('normal', new THREE.BufferAttribute(M, 3)); r.setAttribute('color', new THREE.BufferAttribute(C, 3)); if (stand) r.translate(0, 0.117, 0); return r;
}
function wing() {                                                       // both wings, x is the span; bent in the vertex shader
  const U = 26, pos = [], idx = []; for (let i = 0; i <= U; i++) { const u = i / U * 2 - 1, a = Math.abs(u), c = mix(0.14, 0.1, a) * Math.sqrt(1 - Math.pow(a, 5) * 0.94), le = 0.07 + Math.sin(a * Math.PI * 0.8) * 0.05 - a * a * 0.12; for (let j = 0; j <= 4; j++) { const k = j / 4; pos.push(u * 0.66, 0.02 + Math.sin(k * Math.PI) * 0.012, le - k * c); } }
  for (let i = 0; i < U; i++) for (let j = 0; j < 4; j++) { const q = i * 5 + j, w = q + 5; idx.push(q, q + 1, w, w, q + 1, w + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); let k = 0; return tinted(g, (x, y, z) => { const a = Math.abs(x) / 0.66, j = k++ % 5; return a > 0.93 ? W.map((v) => v * 0.9) : a > 0.76 ? B : j > 2 ? W : G.map((v) => v * 1.15); });
}
export class Gulls {
  constructor(scene, M) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), mw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); mw.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position;\n#ifdef USE_INSTANCING_COLOR\n float ph = instanceColor.r * 6.2832, am = instanceColor.g, a = abs(position.x) / 0.66; float f = sin(ph) * am, f2 = sin(ph - 1.1) * am; transformed.y += position.x * sign(position.x) * f * 0.75 + max(0.0, a - 0.45) * f2 * 0.42 + a * 0.05 - a * a * 0.05; transformed.x *= 1.0 - abs(f) * 0.16 - a * abs(f2) * 0.08;\n#endif`).replace('#include <color_vertex>', '#ifdef USE_COLOR\n vColor.rgb = color.rgb;\n#endif'); };
    this.stand = new Batch(body(true), m, 60, { color: false }); this.fly = new Batch(body(false), m, 40, { color: false }); this.wing = new Batch(wing(), mw, 40); this.stand.frustumCulled = this.fly.frustumCulled = false; scene.add(this.stand, this.fly, this.wing);
    this.perch = []; this.air = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.s = V(1, 1, 1); this.c = new THREE.Color(); this.p = V();
    for (let i = 0; i < 9; i++) this.air.push({ cx: -30 + i * 9 + (i % 3) * 5, cz: -14 - (i * 17) % 42, r: 9 + (i * 5) % 13, y: 5.5 + (i * 3.7) % 7, w: (0.25 + (i % 4) * 0.05) * (i % 2 ? 1 : -1), a: i * 2.1, ph: i, loop: true });
  }
  // perched bird; obstacles use the same list with kind 'deck'
  sit(x, y, z, ry, kind = 'rail') { const g = { x, y, z, ry, kind, up: 0, t: Math.random() * 9, vx: 0, vy: 0, vz: 0, s: 1.15 + Math.random() * 0.2 }; this.perch.push(g); return g; }
  scare(g, dx, dz) { if (g.up) return; g.up = 0.001; const a = Math.atan2(dx, dz) + (Math.random() - 0.5) * 1.4; g.vx = Math.sin(a) * 2.6; g.vz = Math.cos(a) * 2.6; g.vy = 2.6; g.ry = a; }
  update(dt, t) {
    const { m, q, e, s, c, p } = this; this.stand.begin(); this.fly.begin(); this.wing.begin();
    const flyAt = (x, y, z, ry, bank, pitch, ph, am, k) => { e.set(pitch, ry, bank); m.compose(p.set(x, y, z), q.setFromEuler(e), s.setScalar(k)); this.fly.add(m); this.wing.add(m, c.setRGB(((ph / TAU) % 1 + 1) % 1, am, 0)); };
    for (const g of this.perch) {
      if (!g.up) { const w = Math.floor(t * 0.35 + g.t), y = ((Math.sin(w * 12.9898 + g.t) * 43758.5) % 1) * 0.7; g.look = (g.look || 0) + (y - (g.look || 0)) * Math.min(1, dt * 7); e.set(Math.sin(t * 1.7 + g.t) * 0.03 + (g.kind === 'deck' ? Math.max(0, Math.sin(t * 0.9 + g.t * 3)) ** 8 * 0.5 : 0), g.ry + g.look, 0); m.compose(p.set(g.x, g.y, g.z), q.setFromEuler(e), s.setScalar(g.s)); this.stand.add(m); continue; }
      g.up += dt; g.vy += (1.1 - g.vy) * dt * 0.8; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.vx *= 1 + dt * 0.35; g.vz *= 1 + dt * 0.35; if (g.up < 9) flyAt(g.x, g.y, g.z, g.ry, 0, -0.35, g.up * 17, 0.85, g.s);
    }
    this.perch = this.perch.filter((g) => g.up < 9);
    for (const g of this.air) { g.a += g.w * dt; const fl = smooth(0.3, 0.8, Math.sin(t * 0.4 + g.ph * 1.7)); g.f = (g.f || 0) + dt * (5 + fl * 5); flyAt(g.cx + Math.sin(g.a) * g.r, g.y + Math.sin(t * 0.3 + g.ph) * 0.8, g.cz + Math.cos(g.a) * g.r, g.a + (g.w > 0 ? Math.PI / 2 : -Math.PI / 2), g.w > 0 ? -0.35 : 0.35, 0, g.f, 0.1 + fl * 0.45, 1.25); }
    if (this.extra) { const h = this.extra; this.ef = (this.ef || 0) + dt * 15; flyAt(h.x, h.y, h.z, h.ry, 0, 0.1, this.ef, 0.75, 1.35); }
    this.stand.end(); this.fly.end(); this.wing.end();
  }
}
