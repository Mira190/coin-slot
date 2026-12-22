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
// Cloud welling up in every break of the causeway: three stacked sheets, solid at the bottom, so a fall ends in cloud.
const SHEETS = [[-1.5, 0.3], [-2.0, 0.6], [-2.5, 1]], GAPS = 6;
export class GapCloud {
  constructor(scene, noise) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(8.6, 4.3, 24, 1).rotateX(-Math.PI / 2); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(GAPS * 9), 3); g.setAttribute('at', this.at); g.instanceCount = 0; this.g = g;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tB: noise, t: { value: 0 } },
      vertexShader: `attribute vec3 at; varying vec2 u, w; varying float a; ${ROUTE} void main(){ u = uv * 2.0 - 1.0; a = at.z; vec3 p = position + vec3(0.0, at.y, at.x); w = p.xz + at.y * 3.7; p.xy += route(p.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D tB; uniform float t; varying vec2 u, w; varying float a; void main(){ float n = texture2D(tB, w * vec2(0.16, 0.2) + vec2(t * 0.02, t * 0.008)).r, f = texture2D(tB, w * 0.42 - t * 0.016).g, d = clamp((n * 0.6 + f * 0.4 - 0.5) * 1.9 + 0.5, 0.0, 1.0);
        float e = smoothstep(1.0, 0.7, abs(u.x) + (d - 0.5) * 0.2) * smoothstep(1.0, 0.75, abs(u.y)), k = a > 0.9 ? 1.0 : smoothstep(0.2, 0.8, d); gl_FragColor = vec4(mix(vec3(0.24, 0.23, 0.33), vec3(0.74, 0.57, 0.48), smoothstep(0.1, 0.95, d + u.x * 0.15)), a * k * e); }` });
    const o = new THREE.Mesh(g, this.m); o.frustumCulled = false; o.renderOrder = 5; o.userData.noAO = true; scene.add(o);
  }
  update(t, s, rows) { let n = 0; for (const r of rows) if (r.kind === 'gap' && r.s > s - 8 && n < GAPS) { SHEETS.forEach(([y, a], i) => this.at.setXYZ(n * 3 + (2 - i), -r.s, y, a)); n++; } this.g.instanceCount = n * 3; this.at.needsUpdate = true; this.m.uniforms.t.value = t; }
}
