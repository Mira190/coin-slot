// Tyre smoke, dust, spray, sparks, exhaust flame, skid marks: a few pooled draw calls.
import { THREE, Sparks, glow } from '../../../arcade/gfx/kit.js';
import { HW, clamp, smooth } from './track.js';
import { fA, fB, AIR, SUN } from './look.js';

const PUFF = 340, SK = 900;
export class FX {
  constructor(scene, T) {
    this.T = T; this.sparks = new Sparks(scene, 260); this.p = []; this.n = 0;
    const N = 128, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, r = Math.hypot(u - 0.5, v - 0.5) * 2, n = fA(u, v) * 0.6 + fB(u, v) * 0.5, i = (y * N + x) * 4; d[i] = 255 * clamp(0.5 + (n - 0.5) * 1.6 + (0.5 - v) * 0.7); d[i + 1] = 255 * clamp((1 - r * 1.04) * 1.7) * clamp(n * 2.3 - 0.45); d[i + 3] = 255; }
    const tx = new THREE.DataTexture(d, N, N); tx.magFilter = tx.minFilter = THREE.LinearFilter; tx.needsUpdate = true;
    const g = this.g = new THREE.BufferGeometry(); this.a = { position: new Float32Array(PUFF * 3), q: new Float32Array(PUFF * 4), c: new Float32Array(PUFF * 3) }; for (const [k, a] of Object.entries(this.a)) g.setAttribute(k, new THREE.BufferAttribute(a, a.length / PUFF).setUsage(THREE.DynamicDrawUsage));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tx }, px: { value: 800 } },
      vertexShader: 'attribute vec4 q; attribute vec3 c; uniform float px; varying vec4 vq; varying vec3 vc; varying vec3 vw; varying float vh; void main(){ vq = q; vh = q.w; vc = c; vw = position; vec4 m = viewMatrix * vec4(position, 1.0); gl_PointSize = min(q.x * px / max(-m.z, 0.3), 900.0); vq.w = smoothstep(0.7, 2.4, -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform sampler2D t; varying float vh; varying vec4 vq; varying vec3 vc, vw; ${AIR} void main(){ vec2 u = gl_PointCoord - 0.5; float s = sin(vq.z), k = cos(vq.z); vec4 a = texture2D(t, mat2(k, -s, s, k) * u * 0.96 + 0.5); float al = a.g * vq.y * vq.w * smoothstep(0.0, 0.1 + 0.22 * vq.x, vh - u.y * vq.x); if (al < 0.004) discard; vec3 v = normalize(vw - cameraPosition); float b = pow(max(dot(v, vec3(${SUN.x.toFixed(3)}, ${SUN.y.toFixed(3)}, ${SUN.z.toFixed(3)})), 0.0), 3.0); gl_FragColor = vec4(vc * (0.45 + 0.65 * a.r + 0.9 * b * (1.0 - al)), al); }` });
    const o = new THREE.Points(g, this.m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o); this.points = o;
    // skids
    const sp = this.sp = new Float32Array(SK * 12), sa = this.sa = new Float32Array(SK * 8), ix = []; for (let i = 0; i < SK; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); const sg = this.sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('a', new THREE.BufferAttribute(sa, 2)); sg.setIndex(ix);
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute vec2 a; varying vec2 v; varying vec3 w; void main(){ v = a; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 v; varying vec3 w; void main(){ float e = smoothstep(0.0, 0.25, v.x) * smoothstep(1.0, 0.75, v.x), rib = 0.75 + 0.25 * step(0.2, fract(v.x * 3.0)); gl_FragColor = vec4(0.006, 0.006, 0.007, v.y * e * rib); }' });
    const s = new THREE.Mesh(sg, sm); s.frustumCulled = false; s.renderOrder = 1; scene.add(s); this.si = 0; this.last = new Map(); this.flames = Array.from({ length: 5 }, () => { const f = [glow(0xff8a3a, 0.4, 2.6), glow(0xff8a3a, 0.4, 2.6)]; f.forEach((x) => { x.visible = false; scene.add(x); }); return f; });
  }
  clear() { this.p.length = 0; this.sparks.list.length = 0; this.sp.fill(0); this.sg.attributes.position.needsUpdate = true; this.last.clear(); }
  puff(x, y, z, vx, vy, vz, size, grow, life, alpha, col) { if (this.p.length >= PUFF) this.p.shift(); this.p.push({ gy: y - 0.16, x, y, z, vx, vy, vz, s: size, g: grow, t: 0, l: life, a: alpha, c: col, r: Math.random() * 6.28, w: (Math.random() - 0.5) * 1.2 }); }
  // the same fields the road shader uses, so spray comes from the puddles you can see
  wet(x, z, lat, i) { const T = this.T, f = (A, s, o = 0) => A(((x * s + o) % 1 + 1) % 1, ((z * s + o) % 1 + 1) % 1); if (i > T.gal[0] - 4 && i < T.gal[1] + 4) return 0; const c = 1 - smooth(0.5, 2, Math.abs(lat)); return smooth(0.56, 0.59, f(fA, 0.021, 0.31) * 0.5 + f(fA, 0.115) * 0.42 + f(fA, 0.63) * 0.06 + 0.075 * (1 - c) + 0.02 * smooth(2.8, 4.4, Math.abs(lat))); }
  car(c, s, dt, near) {
    const sn = Math.sin(s.h), cs = Math.cos(s.h), v = Math.abs(s.v), R = Math.random, slide = Math.abs(s.slip); if (!near) return;
    for (const side of [-1, 1]) {
      const lx = side * 0.685, wx = s.x + cs * lx - sn * 1.13, wz = s.z - sn * lx - cs * 1.13, lat = s.lat - side * 0.6, y = s.y + 0.05, k = this.wet(wx, wz, lat, c.idx) * (Math.abs(lat) < HW ? 1 : 0), off = Math.abs(lat) > HW + 0.05;
      if (k > 0.4 && v > 7) { if (R() < dt * 46) this.puff(wx, y + 0.12, wz, -sn * v * 0.25 + (R() - 0.5) * 2 + cs * side * 1.3, 1.3 + R() * 1.7, -cs * v * 0.25 + (R() - 0.5) * 2 - sn * side * 1.3, 0.35, 2.6, 0.55, 0.36, [0.8, 0.74, 0.7]); if (R() < dt * 90) this.sparks.spawn(wx, y, wz, cs * side * (1 + R() * 2.5) - sn * v * 0.3, 1.4 + R() * 2.6, -sn * side * (1 + R() * 2.5) - cs * v * 0.3, 0x8d8070, 0.035, 0.5, -9, 0.6); }
      else if (off && v > 5) { if (R() < dt * 34) this.puff(wx, y + 0.1, wz, (R() - 0.5) * 1.6 - sn * v * 0.12, 0.7 + R(), (R() - 0.5) * 1.6 - cs * v * 0.12, 0.5, 2.1, 1.3, 0.4, [0.62, 0.46, 0.3]); }
      else if (slide > 0.2 && v > 8) { if (R() < dt * 34 * Math.min(1, slide * 2)) this.puff(wx, y + 0.12, wz, (R() - 0.5) * 1.1 + Math.sin(s.vh) * v * 0.16, 0.45 + R() * 0.7, (R() - 0.5) * 1.1 + Math.cos(s.vh) * v * 0.16, 0.42, 2.3, 1.15 + R() * 0.5, 0.14 * Math.min(1, slide * 2.2), [0.62, 0.59, 0.57]); }
      const key = c.i * 2 + (side > 0 ? 1 : 0), mark = !off && (slide > 0.16 && v > 7 || s.brake && v > 12) ? Math.min(0.55, 0.2 + slide * 0.6) * (1 - 0.7 * k) : 0, p = this.last.get(key);
      if (mark > 0) { const ax = cs * 0.09, az = -sn * 0.09, q = [wx - ax, y - 0.028, wz - az, wx + ax, y - 0.028, wz + az, mark]; if (p) { const d = Math.hypot(p[0] - q[0], p[2] - q[2]); if (d > 0.28 && d < 3) { const o = this.si * 12, a = this.si * 8; this.sp.set([p[0], p[1], p[2], p[3], p[4], p[5], q[0], q[1], q[2], q[3], q[4], q[5]], o); this.sa.set([0, p[6], 1, p[6], 0, mark, 1, mark], a); this.si = (this.si + 1) % SK; this.dirty = true; this.last.set(key, q); } else if (d >= 3) this.last.set(key, q); } else { q[6] = 0; this.last.set(key, q); } } else if (p) this.last.delete(key);
    }
    const f = this.flames[c.i], on = c.boost > 0; f.forEach((g, j) => { g.visible = on; if (!on) return; const lx = j ? 0.19 : -0.19; g.position.set(s.x + cs * lx - sn * 1.88, s.y + 0.262, s.z - sn * lx - cs * 1.88); g.scale.setScalar(0.17 + R() * 0.17); }); if (on && R() < dt * 26) this.puff(s.x - sn * 2.1, s.y + 0.27, s.z - cs * 2.1, -sn * 1, 0.5, -cs * 1, 0.25, 1.8, 0.5, 0.16, [0.5, 0.46, 0.44]);
  }
  hit(x, y, z, n, vx = 0, vz = 0) { for (let i = 0; i < n; i++) this.sparks.spawn(x, y, z, vx * 0.5 + (Math.random() - 0.5) * 5, Math.random() * 3.5, vz * 0.5 + (Math.random() - 0.5) * 5, i % 3 ? 0xff9a40 : 0xffdc9a, 0.04 + Math.random() * 0.03, 0.3 + Math.random() * 0.45, -9); for (let i = 0; i < 3; i++) this.puff(x, y, z, (Math.random() - 0.5) * 2, 0.6, (Math.random() - 0.5) * 2, 0.4, 2, 0.8, 0.22, [0.6, 0.52, 0.42]); }
  update(dt, h) {
    this.sparks.update(dt, h); this.m.uniforms.px.value = h * 0.9; const { position: P, q: Q, c: C } = this.a; let n = 0;
    for (let i = this.p.length - 1; i >= 0; i--) { const p = this.p[i]; p.t += dt; if (p.t >= p.l) { this.p.splice(i, 1); continue; } const k = Math.exp(-dt * 1.7); p.vx *= k; p.vz *= k; p.vy = p.vy * k; p.x += (p.vx + 0.35) * dt; p.y += p.vy * dt; p.z += (p.vz + 0.5) * dt; p.s += p.g * dt * (1 - p.t / p.l * 0.6); p.r += p.w * dt; }
    for (const p of this.p) { const u = p.t / p.l; P.set([p.x, p.y, p.z], n * 3); Q.set([p.s, p.a * Math.min(1, u * 9) * Math.pow(1 - u, 1.4), p.r, p.y - p.gy], n * 4); C.set(p.c, n * 3); n++; }
    this.g.setDrawRange(0, n); for (const k of ['position', 'q', 'c']) this.g.attributes[k].needsUpdate = true; if (this.dirty) { this.dirty = false; this.sg.attributes.position.needsUpdate = this.sg.attributes.a.needsUpdate = true; }
  }
}
