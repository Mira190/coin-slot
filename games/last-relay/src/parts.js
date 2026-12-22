// Small modelling helper: add primitives per material, get one merged geometry per material back.
import { THREE, RoundedBoxGeometry } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uvBox } from './world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function collector(uvScale = 7) {
  const bins = new Map();
  return {
    add(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uv = uvScale) { g = g.index ? g.toNonIndexed() : g; uvBox(g, uv, Math.random()); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1))); if (!bins.has(m)) bins.set(m, []); bins.get(m).push(g); },
    box(w, h, d, m, x, y, z, r = 0.002, rx = 0, ry = 0, rz = 0) { this.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m, x, y, z, rx, ry, rz); },
    cyl(r, l, m, x, y, z, seg = 24, r2 = r) { this.add(new THREE.CylinderGeometry(r2, r, l, seg), m, x, y, z, -Math.PI / 2); },
    cylX(r, l, m, x, y, z, seg = 24) { this.add(new THREE.CylinderGeometry(r, r, l, seg), m, x, y, z, 0, 0, Math.PI / 2); },
    merged() { return [...bins].map(([m, l]) => [m, mergeGeometries(l)]); },
    done(into) { for (const [m, g] of this.merged()) { const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = true; into.add(o); } }
  };
}
