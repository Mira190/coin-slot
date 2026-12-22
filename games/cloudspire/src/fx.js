// Soft particles: dust, fire, glints, drifting petals of light. Positions are in track space; the shader bends them.
import { THREE, clamp } from '../../../arcade/gfx/kit.js';
import { ROUTE } from './air.js';
export class Puffs {
  constructor(scene, max, add) {
    this.max = max; this.list = []; const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['col', 4], ['size', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(max * s), s));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { px: { value: 800 } }, vertexShader: `attribute vec4 col; attribute float size; varying vec4 c; uniform float px; ${ROUTE} void main(){ c = col; vec3 p = position; p.xy += route(p.z); vec4 m = viewMatrix * vec4(p, 1.0); gl_PointSize = min(size * px / -m.z, 420.0); c.a *= smoothstep(0.4, 1.6, -m.z); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec4 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, k = pow(max(0.0, 1.0 - r), ${add ? '2.0' : '1.3'}); gl_FragColor = vec4(c.rgb${add ? ' * k * c.a' : ''}, c.a * k); }` });
    this.o = new THREE.Points(g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 8; scene.add(this.o);
  }
  add(x, y, z, vx, vy, vz, c, a, s, life, o = {}) { if (this.list.length >= this.max) this.list.shift(); this.list.push({ x, y, z, vx, vy, vz, c, a, s, t: 0, life, g: o.g || 0, grow: o.grow ?? 1, drag: o.drag ?? 2 }); }
  update(dt, h, fov) {
    const g = this.g, p = g.attributes.position.array, c = g.attributes.col.array, z = g.attributes.size.array; let n = 0; this.m.uniforms.px.value = h / Math.tan(fov * Math.PI / 360) * 0.5;
    for (let i = this.list.length - 1; i >= 0; i--) { const q = this.list[i]; q.t += dt; if (q.t >= q.life) { this.list.splice(i, 1); continue; } const k = Math.exp(-q.drag * dt); q.vx *= k; q.vz *= k; q.vy = q.vy * k + q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const u = q.t / q.life, f = clamp(u * 9) * (1 - u); p[n * 3] = q.x; p[n * 3 + 1] = q.y; p[n * 3 + 2] = q.z; c[n * 4] = q.c[0]; c[n * 4 + 1] = q.c[1]; c[n * 4 + 2] = q.c[2]; c[n * 4 + 3] = q.a * f; z[n] = q.s * (1 + q.grow * u); n++; }
    g.setDrawRange(0, n); for (const k in g.attributes) g.attributes[k].needsUpdate = true;
  }
}
export class FX {
  constructor(scene) { this.dust = new Puffs(scene, 220, false); this.lit = new Puffs(scene, 420, true); this.mt = 0; }
  puff(x, y, z, n, s = 0.3, sp = 1, a = 0.3) { for (let i = 0; i < n; i++) { const q = Math.random() * 6.28, v = Math.random() * sp; this.dust.add(x + (Math.random() - 0.5) * 0.2, y + 0.05, z, Math.cos(q) * v, 0.3 + Math.random() * 0.7 * sp, Math.sin(q) * v, [0.72, 0.58, 0.45], a, s * (0.7 + Math.random() * 0.7), 0.6 + Math.random() * 0.5, { grow: 2 }); } }
  chime(x, y, z, n = 9, sp = 0) { for (let i = 0; i < n; i++) { const q = Math.random() * 6.28, u = Math.random() * 2 - 1, v = 1.4 + Math.random() * 1.6; this.lit.add(x, y, z, Math.cos(q) * v, u * v, Math.sin(q) * v - sp * 0.8, [3.2, 1.7, 0.55], 0.9, 0.07, 0.35 + Math.random() * 0.25, { grow: -0.6, g: -3 }); } this.lit.add(x, y, z, 0, 0, -sp, [1.9, 1.05, 0.4], 0.55, 0.8, 0.22, { grow: 0.8, drag: 0 }); }
  update(dt, h, cam, z, fires, still) {
    this.mt += dt; for (const [x, y, fz] of fires) if (Math.random() < dt * 38) { const a = Math.random() * 6.28, k = Math.random() * 0.24; this.lit.add(x + Math.cos(a) * k, y - 0.08, fz + Math.sin(a) * k, -0.2, 0.7 + Math.random() * 0.8, 0.15, [2.2, 0.75 + Math.random() * 0.4, 0.16], 0.55, 0.34, 0.45 + Math.random() * 0.4, { grow: -0.55, g: 1.4 }); if (Math.random() < 0.14) this.lit.add(x, y + 0.3, fz, (Math.random() - 0.7) * 0.8, 1.5, 0.3, [4, 1.7, 0.4], 0.9, 0.035, 1.3, { grow: 0, g: 0.5, drag: 0.6 }); }
    if (!still) while (this.mt > 0.03) { this.mt -= 0.03; this.lit.add((Math.random() - 0.5) * 9, 0.3 + Math.random() * 4.5, z - 2 - Math.random() * 22, -0.5 - Math.random() * 0.5, (Math.random() - 0.4) * 0.3, 0.6, [1.5, 1.0, 0.55], 0.35, 0.022 + Math.random() * 0.02, 3, { grow: 0, drag: 0.1 }); }
    this.dust.update(dt, h, cam.fov); this.lit.update(dt, h, cam.fov);
  }
}
