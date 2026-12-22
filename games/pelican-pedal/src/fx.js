// Water drops, mist and loose feathers. One point cloud and one instanced feather mesh.
import { THREE, V } from './lib.js';
import { Batch } from '../../../arcade/gfx/kit.js';
const MAX = 900;
export class FX {
  constructor(scene, featherGeo, featherMat) {
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(MAX * 3); this.dat = new Float32Array(MAX * 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(this.dat, 3));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 900 } }, vertexShader: 'attribute vec3 dat; varying vec3 vd; uniform float px; void main(){ vd = dat; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, dat.x * px / -m.z); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying vec3 vd; void main(){ vec2 p = gl_PointCoord - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard; float a = vd.z > 0.5 ? pow(1.0 - r, 1.6) : (0.35 + 0.65 * smoothstep(0.75, 0.2, length(p - vec2(-0.12, -0.14)) * 2.6)) * smoothstep(1.0, 0.75, r); vec3 c = vd.z > 0.5 ? vec3(0.95, 0.98, 1.0) : mix(vec3(0.5, 0.62, 0.68), vec3(1.5), smoothstep(0.35, 0.0, length(p - vec2(-0.14, -0.16)))); gl_FragColor = vec4(c, a * vd.y); }' });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; scene.add(this.pts); this.l = [];
    this.fb = new Batch(featherGeo, featherMat, 60, { color: false }); scene.add(this.fb); this.f = []; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler();
  }
  drop(x, y, z, vx, vy, vz, size, life, mist = 0, floor = -9) { if (this.l.length >= MAX) this.l.shift(); this.l.push({ x, y, z, vx, vy, vz, size, life, t: life, mist, floor }); }
  splash(x, y, z, k = 1, vx = 0, vz = 0) { const r = Math.random; for (let i = 0; i < 16 * k; i++) { const a = r() * 7, s = 0.4 + r() * 1.3; this.drop(x, y, z, vx + Math.cos(a) * s, 1.4 + r() * 2.4 * Math.sqrt(k), vz + Math.sin(a) * s, 0.012 + r() * 0.022, 0.5 + r() * 0.5); } for (let i = 0; i < 4 * k; i++) this.drop(x, y + 0.1, z, vx + (r() - 0.5), 0.5 + r(), vz + (r() - 0.5), 0.25 + r() * 0.3, 0.6 + r() * 0.4, 1); }
  // a swell bursting through the boards and over the rail; n = inward direction
  burst(x, z, nx, nz) { const r = Math.random; for (let i = 0; i < 260; i++) { const w = (r() - 0.5) * 3.2, s = 1 + r() * 3.4; this.drop(x - nz * w, -0.3 + r() * 0.8, z + nx * w, nx * s + (r() - 0.5), 3.2 + r() * 4.4, nz * s + (r() - 0.5), 0.014 + r() * r() * 0.05, 0.8 + r() * 0.9, 0, 0.01); } for (let i = 0; i < 70; i++) { const w = (r() - 0.5) * 3, s = 0.5 + r() * 2.4; this.drop(x - nz * w, 0.1 + r() * 1.4, z + nx * w, nx * s, 1 + r() * 2.8, nz * s, 0.45 + r() * 0.75, 0.8 + r() * 0.8, 1); } }
  feathers(p, n = 12) { const r = Math.random; for (let i = 0; i < n; i++) { if (this.f.length >= 60) this.f.shift(); this.f.push({ x: p.x + (r() - 0.5) * 0.4, y: p.y + r() * 0.4, z: p.z + (r() - 0.5) * 0.4, vx: (r() - 0.5) * 3, vy: 1 + r() * 2, vz: (r() - 0.5) * 3, a: r() * 6, b: r() * 6, s: 0.05 + r() * 0.06, t: 3.5 + r() * 2, ph: r() * 6 }); } }
  update(dt, h) {
    this.mat.uniforms.px.value = h * 1.3; let n = 0;
    for (let i = this.l.length - 1; i >= 0; i--) { const p = this.l[i]; p.t -= dt; if (p.t <= 0) { this.l.splice(i, 1); continue; } p.vy -= (p.mist ? 2.2 : 9.8) * dt; if (p.mist) { const k = Math.exp(-dt * 1.5); p.vx *= k; p.vz *= k; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.15; p.vx *= 0.4; p.vz *= 0.4; } const a = p.t / p.life; this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z; this.dat[n * 3] = p.mist ? p.size * (1.6 - a * 0.7) : p.size; this.dat[n * 3 + 1] = p.mist ? 0.2 * Math.min(1, a * 1.6) : Math.min(1, a * 3) * 0.8; this.dat[n * 3 + 2] = p.mist; n++; }
    this.g.setDrawRange(0, n); this.g.attributes.position.needsUpdate = this.g.attributes.dat.needsUpdate = true;
    this.fb.begin(); for (let i = this.f.length - 1; i >= 0; i--) { const f = this.f[i]; f.t -= dt; if (f.t <= 0) { this.f.splice(i, 1); continue; } const k = Math.exp(-dt * 2.4); f.vx = f.vx * k + Math.sin(f.ph + f.t * 4) * dt * 2; f.vz *= k; f.vy = f.vy * k - 1.5 * dt; f.y = Math.max(0.012, f.y + f.vy * dt); const on = f.y > 0.02; f.x += f.vx * dt; f.z += f.vz * dt; if (on) { f.a += dt * 2; f.b += dt * 3; } else { f.a += (Math.PI / 2 - f.a) * dt * 6; f.vx = 0; } this.fb.add(this.m.compose(_p.set(f.x, f.y, f.z), this.q.setFromEuler(this.e.set(f.a, f.b, 0)), _s.setScalar(f.s * Math.min(1, f.t)))); } this.fb.end();
  }
}
const _p = V(), _s = V();
