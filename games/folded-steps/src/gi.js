// One bounce of light, gathered on the unit grid: how much sky a point sees and what the stones around it
// send back. Cheap enough to run for a whole model each time something snaps into place.
import { ck } from './logic.js';

const RAYS = 36, O = 24, W = 48, dirs = [];
for (let i = 0; i < RAYS; i++) { const u = (i + 0.5) / RAYS, a = i * 2.39996, r = Math.sqrt(u); dirs.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(1 - u)]); }

export class Field {
  // sun: { dir (towards the light), color: [r, g, b] }, stone / ground: diffuse albedo, sky: ambient radiance
  constructor({ sun, color, stone, ground, sky, gy, rect }) { Object.assign(this, { sun, color, stone, ground, sky, gy, rect }); this.grid = new Uint8Array(W * W * W); this.memo = new Map(); }
  set(cells) { this.grid.fill(0); this.memo.clear(); for (const c of cells) { const i = this.i(c[0], c[1], c[2]); if (i >= 0) this.grid[i] = 1; } }
  i(x, y, z) { x += O; y += O; z += O; return x < 0 || y < 0 || z < 0 || x >= W || y >= W || z >= W ? -1 : (x * W + y) * W + z; }
  // walk the grid; returns 0 = sky, 1 = stone (hit in this.h), 2 = ground
  ray(px, py, pz, dx, dy, dz, max) {
    let x = Math.round(px), y = Math.round(py), z = Math.round(pz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = 1 / Math.abs(dx || 1e-9), iy = 1 / Math.abs(dy || 1e-9), iz = 1 / Math.abs(dz || 1e-9);
    let tx = (0.5 + (x - px) * sx) * ix, ty = (0.5 + (y - py) * sy) * iy, tz = (0.5 + (z - pz) * sz) * iz, ax = 0;
    for (let n = 0; n < max; n++) {
      if (tx < ty && tx < tz) { x += sx; tx += ix; ax = 0; } else if (ty < tz) { y += sy; ty += iy; ax = 1; } else { z += sz; tz += iz; ax = 2; }
      if (y <= this.gy) { this.hx = x; this.hz = z; return 2; }
      const i = this.i(x, y, z); if (i < 0) return 0;
      if (this.grid[i]) { this.hx = x; this.hy = y; this.hz = z; this.ha = ax * 2 + ((ax ? (ax === 1 ? sy : sz) : sx) > 0 ? 0 : 1); return 1; }
    }
    return 0;
  }
  lit(px, py, pz) { const s = this.sun; return this.ray(px, py, pz, s[0], s[1], s[2], 14) ? 0 : 1; }
  gather(p, n) {
    const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let ux = t[1] * n[2] - t[2] * n[1], uy = t[2] * n[0] - t[0] * n[2], uz = t[0] * n[1] - t[1] * n[0]; const l = 1 / Math.hypot(ux, uy, uz); ux *= l; uy *= l; uz *= l;
    const vx = n[1] * uz - n[2] * uy, vy = n[2] * ux - n[0] * uz, vz = n[0] * uy - n[1] * ux; let r = 0, g = 0, b = 0, sky = 0;
    for (const d of dirs) {
      const dx = ux * d[0] + vx * d[1] + n[0] * d[2], dy = uy * d[0] + vy * d[1] + n[1] * d[2], dz = uz * d[0] + vz * d[1] + n[2] * d[2];
      const h = this.ray(p[0], p[1], p[2], dx, dy, dz, 12); if (!h) { sky++; continue; }
      const e = this.bounce(h), al = h === 2 ? this.ground : this.stone; r += e * al[0] * this.color[0] + this.sky[0] * al[0]; g += e * al[1] * this.color[1] + this.sky[1] * al[1]; b += e * al[2] * this.color[2] + this.sky[2] * al[2];
    }
    return [r / RAYS, g / RAYS, b / RAYS, sky / RAYS];
  }
  // sunlight falling on the face just hit
  bounce(h) {
    const s = this.sun, f = h === 2 ? 3 : this.ha, y = h === 2 ? this.gy : this.hy, k = ck([this.hx, y, this.hz]) * 6 + f, was = this.memo.get(k); if (was !== undefined) return was;
    const ax = f >> 1, sg = f & 1 ? 1 : -1, nl = s[ax] * sg; let v = 0;
    if (nl > 0) { const p = [this.hx, y, this.hz]; p[ax] += sg * 0.52; const { hx, hy, hz, ha } = this; v = nl * this.lit(p[0], p[1], p[2]); Object.assign(this, { hx, hy, hz, ha }); }
    this.memo.set(k, v); return v;
  }
  // bake a merged ornament: vertices are grouped by place and direction, so this stays fast
  bake(geo, matrix) {
    const P = geo.attributes.position, N = geo.attributes.normal, G = new Float32Array(P.count * 4), memo = new Map(), e = matrix.elements;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      const n = [e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz], p = [e[0] * x + e[4] * y + e[8] * z + e[12] + n[0] * 0.06, e[1] * x + e[5] * y + e[9] * z + e[13] + n[1] * 0.06, e[2] * x + e[6] * y + e[10] * z + e[14] + n[2] * 0.06];
      const k = Math.round(p[0] * 5) + ',' + Math.round(p[1] * 5) + ',' + Math.round(p[2] * 5) + ',' + Math.round(n[0] * 2) + Math.round(n[1] * 2) + Math.round(n[2] * 2);
      let l = memo.get(k); if (!l) { const q = p.slice(); for (let t = 0; t < 4; t++) { const j = this.i(Math.round(q[0]), Math.round(q[1]), Math.round(q[2])); if (j < 0 || !this.grid[j]) break; q[0] += n[0] * 0.25; q[1] += n[1] * 0.25; q[2] += n[2] * 0.25; } q[1] = Math.max(q[1], this.gy + 0.51); memo.set(k, (l = this.gather(q, n))); }
      G.set(l, i * 4);
    }
    geo.setAttribute('gi', new Float32BufferAttribute(G, 4)); return geo;
  }
}
import { Float32BufferAttribute } from 'three';
