// Small modelling helpers used by every file of this game.
import { THREE, RoundedBoxGeometry, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, RoundedBoxGeometry, mergeGeometries, clamp, mix, smooth, rng };
export const V3 = THREE.Vector3, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const UP = V(0, 1, 0);

// metre-scaled box projection so textures never stretch
export function uvBox(g, scale = 0.5, off = 0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax > az ? [z, y] : [x, y]; uv[i * 2] = u * scale + off; uv[i * 2 + 1] = v * scale + off * 0.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// only position/normal/uv, not indexed: ready to merge
export function clean(g) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}
export function mesh(geo, mat, cast = true, receive = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; return m; }
export function tubeGeo(a, b, r, r2 = r, seg = 12) {
  const g = new THREE.CylinderGeometry(r2, r, 1, seg, 1, false), d = V().subVectors(b, a), l = d.length() || 1e-5;
  g.scale(1, l, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l))); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
export function curveTube(pts, r, seg = 24, rs = 8, closed = false, k = 0.5) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', k), seg, r, rs, closed); }
export function lathe(pts, seg = 20) { return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
const _a = V(), _b = V();
// middle joint of a two-bone limb from a to t
export function ik2(a, t, l1, l2, pole, out) {
  const dir = _a.subVectors(t, a); let d = dir.length(); dir.divideScalar(d || 1); d = clamp(d, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _b.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); return out.copy(a).addScaledVector(dir, x).addScaledVector(_b, h);
}
// Merge every plain mesh under root into one mesh per material, except what keep(o) returns true for.
export function bakeStatic(root, keep = () => false) {
  root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), bins = new Map(), gone = [];
  const visit = (o) => { for (const c of o.children) { if (keep(c)) continue; if (c.isMesh && !c.isInstancedMesh) { const g = clean(c.geometry).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld)); if (!bins.has(c.material)) bins.set(c.material, []); bins.get(c.material).push(g); gone.push(c); } visit(c); } };
  visit(root); for (const c of gone) c.parent.remove(c); for (const [m, l] of bins) root.add(mesh(mergeGeometries(l), m)); return root;
}
const WHITE = new THREE.Color(1, 1, 1);
// Geometry collector: add pieces per material, then build one mesh per material.
export function collector(seed = 1) {
  const bins = new Map(), r = rng(seed), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1);
  const C = {
    tint: null, chunk: 0, r, base: new THREE.Matrix4(),
    put(g, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { g = clean(g); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : s)); g.applyMatrix4(C.base); if (m.vertexColors) { const n = g.attributes.position.count, c = new Float32Array(n * 3), t = C.tint || WHITE; for (let i = 0; i < n; i++) { c[i * 3] = t.r; c[i * 3 + 1] = t.g; c[i * 3 + 2] = t.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); } if (!bins.has(m)) bins.set(m, new Map()); let k = 0; if (C.chunk) { g.computeBoundingBox(); const b = g.boundingBox, w = C.chunk; if (b.max.x - b.min.x < w * 1.5) k = Math.floor((b.min.x + b.max.x) / 2 / w) * 16 + Math.floor((b.min.z + b.max.z) / 2 / w); g.boundingBox = null; } const l = bins.get(m); if (!l.has(k)) l.set(k, []); l.get(k).push(g); },
    box(w, h, d, m, x, y, z, o = {}) { const g = o.sharp ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, o.seg ?? 1, Math.min(o.rad ?? 0.006, w / 2.1, h / 2.1, d / 2.1)); C.put(uvBox(o.turn ? g.rotateY(0) : g, o.uv ?? 1, r() * 7), m, x, y + (o.mid ? 0 : h / 2), z, o.ry || 0, o.rx || 0, o.rz || 0); },
    cyl(ra, h, m, x, y, z, o = {}) { const g = new THREE.CylinderGeometry(o.rt ?? ra, ra, h, o.seg ?? 14, 1); if (o.uv) uvBox(g, o.uv, r()); C.put(g, m, x, y + (o.mid || o.rx || o.rz ? 0 : h / 2), z, o.ry || 0, o.rx || 0, o.rz || 0); },
    tube(pts, ra, m, seg = pts.length * 6, rs = 8, k = 0.5) { C.put(curveTube(pts.map((p) => (p.isVector3 ? p : V(...p))), ra, seg, rs, false, k), m); },
    bar(a, b, ra, m, seg = 8) { C.put(tubeGeo(V(...a), V(...b), ra, ra, seg), m); },
    geos() { const out = []; for (const [m, cells] of bins) for (const l of cells.values()) out.push([m, mergeGeometries(l)]); return out; },
    build(parent, cast = true) { const out = []; for (const [m, g] of C.geos()) { const o = mesh(g, m, cast && !m.userData.noCast); parent.add(o); out.push(o); } return out; }
  };
  return C;
}
export function canvasTexture(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
