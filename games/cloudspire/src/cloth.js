// A small verlet sheet simulated in the wearer's frame, so running speed becomes wind instead of inertia.
import { THREE } from '../../../arcade/gfx/kit.js';
export class Cloth {
  constructor(nx, ny, mat, rest, pinned = 1) {
    this.nx = nx; this.ny = ny; this.pinned = pinned; const n = this.n = nx * ny; this.r = new Float32Array(n * 3); this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.t = Math.random() * 9;
    const uv = new Float32Array(n * 2), ix = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; this.r.set(rest(i, j), k * 3); uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = 1 - j / (ny - 1); if (i < nx - 1 && j < ny - 1) ix.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
    const L = this.L = [], link = (a, b, s) => { const x = a * 3, y = b * 3, r = this.r; L.push([a, b, Math.hypot(r[x] - r[y], r[x + 1] - r[y + 1], r[x + 2] - r[y + 2]), s]); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (j < ny - 1) link(k, k + nx, 1); if (i < nx - 1) link(k, k + 1, 1); if (i < nx - 1 && j < ny - 1) { link(k, k + nx + 1, 0.5); link(k + 1, k + nx, 0.5); } if (j < ny - 2) link(k, k + 2 * nx, 0.12); if (i < nx - 2) link(k, k + 2, 0.18); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.fresh = true; this.lx = 0; this.v = new THREE.Vector3();
  }
  reset() { this.fresh = true; }
  step(dt, w, flap, caps, gy, x0, z0, anchor) {
    const { p, q, r, n, nx, v } = this, h = dt * 60; this.t += dt; const dx = this.fresh ? 0 : (x0 - this.lx); this.lx = x0;
    if (this.fresh) { for (let i = 0; i < n; i++) { v.fromArray(r, i * 3); anchor(v, 0, 0); p[i * 3] = q[i * 3] = v.x - x0; p[i * 3 + 1] = q[i * 3 + 1] = v.y; p[i * 3 + 2] = q[i * 3 + 2] = v.z - z0; } this.fresh = false; }
    const damp = Math.pow(this.back ? 0.88 : 0.93, h), gain = this.back ? 4.6 : 2.4, sp = Math.hypot(w[0], w[2]);
    for (let i = this.pinned * nx; i < n; i++) {
      const a = i * 3, j = (i / nx) | 0, c = i % nx, ph = this.t * (5 + sp * 0.75) - j * 0.62 + c * 0.35, f = flap * (0.35 + sp * 0.06) * (j / this.ny);
      const ax = w[0] * gain + Math.sin(ph) * 9 * f + Math.sin(ph * 0.43 + 2) * 5 * f, ay = -9.8 + w[1] * 3 + Math.min(6.4, sp * 0.5) * flap * 0.5 + Math.cos(ph * 1.21) * 5.5 * f, az = w[2] * gain + Math.sin(ph * 0.7 + 1) * 5 * f;
      const vx = (p[a] - q[a]) * damp - dx * 0.35 * 0.5, vy = (p[a + 1] - q[a + 1]) * damp, vz = (p[a + 2] - q[a + 2]) * damp; q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2]; p[a] += Math.max(-0.12, Math.min(0.12, vx)) + ax * dt * dt; p[a + 1] += Math.max(-0.12, Math.min(0.12, vy)) + ay * dt * dt; p[a + 2] += Math.max(-0.12, Math.min(0.12, vz)) + az * dt * dt;
    }
    for (let i = 0; i < this.pinned * nx; i++) { v.fromArray(r, i * 3); anchor(v, i % nx, 0); const a = i * 3; p[a] = q[a] = v.x - x0; p[a + 1] = q[a + 1] = v.y; p[a + 2] = q[a + 2] = v.z - z0; }
    const pn = this.pinned * nx;
    for (let it = 0; it < 4; it++) {
      for (const [a, b, len, s] of this.L) { const i = a * 3, k = b * 3, x = p[k] - p[i], y = p[k + 1] - p[i + 1], z = p[k + 2] - p[i + 2], d = Math.hypot(x, y, z) || 1e-6; let c = (d - len) / d * s; if (s < 0.4 && d > len) continue; const wa = a < pn ? 0 : b < pn ? 1 : 0.5, wb = b < pn ? 0 : a < pn ? 1 : 0.5; p[i] += x * c * wa; p[i + 1] += y * c * wa; p[i + 2] += z * c * wa; p[k] -= x * c * wb; p[k + 1] -= y * c * wb; p[k + 2] -= z * c * wb; }
      if (it & 1) for (let i = this.back ? pn + nx : pn; i < n; i++) { const a = i * 3;
        for (const [A, B, ra, rb] of caps) { const ax = A.x - x0, az = A.z - z0, bx = B.x - A.x, by = B.y - A.y, bz = B.z - A.z, x = p[a] - ax, y = p[a + 1] - A.y, z = p[a + 2] - az; let t = (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t; const cx = x - bx * t, cy = y - by * t, cz = z - bz * t, d = Math.hypot(cx, cy, cz) || 1e-6, R = ra + (rb - ra) * t; if (d < R) { if (this.back) { const s = R * R - cx * cx - cy * cy; if (s > 0) p[a + 2] += Math.max(0, Math.sqrt(s) - cz); continue; } const k = (R - d) / d; p[a] += cx * k; p[a + 1] += cy * k; p[a + 2] += cz * k; } }
        if (p[a + 1] < gy) p[a + 1] = gy; }
    }
  }
  finish(x0, z0) { const g = this.mesh.geometry, o = g.attributes.position.array; for (let i = 0; i < this.n; i++) { o[i * 3] = this.p[i * 3] + x0; o[i * 3 + 1] = this.p[i * 3 + 1]; o[i * 3 + 2] = this.p[i * 3 + 2] + z0; } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); }
}
