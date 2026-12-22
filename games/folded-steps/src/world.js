// One level as an object on the table: plinth, ground, stones, ornaments, brass works, and the poses that
// tie them to the rules in logic.js.
import { THREE } from '../../../arcade/gfx/kit.js';
import * as F from './logic.js';
import { Masonry, shape } from './masonry.js';
import { Field } from './gi.js';
import { seam } from './mats.js';
import { Bucket, foliage, stair, column, arch, box, place, B } from './parts.js';
import { SETS } from './sets.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SUN = V3(-0.43, 0.62, 0.62).normalize(), SUNC = new THREE.Color(1, 0.83, 0.62).multiplyScalar(4.7);

export class World {
  constructor(def, L, mats, pool, scene) {
    this.def = def; this.L = L; this.pool = pool; this.root = new THREE.Group(); scene.add(this.root);
    this.house = new THREE.Group(); this.root.add(this.house);               // what a whole-model turn carries
    this.gy = def.g; this.top = def.g + 0.5; this.v = L.mechs.map((m) => m.start); this.lift = L.lifts.map(() => 0); this.gears = []; this.anims = [];
    this.objs = L.groups.map(() => { const o = new THREE.Group(); this.house.add(o); return o; });
    const set = SETS[def.id], base = new Bucket(), buckets = L.groups.map(() => new Bucket()), leaves = L.groups.map(() => []), baseLeaves = [], frame = L.groups.map((g) => (g.kind === 'static' ? null : new Bucket())); this.dyn = [];
    const th = set.tint || {}; for (const k of ['body', 'body2']) { mats[k].color.set(th[k] || 0xffffff); mats[k + 'O'].color.copy(mats[k].color); } this.rect = set.rect; this.pools = set.pools || []; this.table = this.top - 1.15;
    const gi = L.groups.findIndex((g) => g.kind === 'static');
    // stones, columns, arches, stairs
    L.groups.forEach((G, i) => {
      const into = frame[i] || buckets[i], cells = G.src.blocks, seen = new Set(cells.map((c) => c.slice(0, 3).join()));
      for (const c of cells) {
        const [x, y, z, f] = c, s = shape(f); if (y <= this.gy) continue;
        if (s === 'c') { if (cells.some((q) => q[0] === x && q[2] === z && q[1] === y - 1 && shape(q[3]) === 'c')) continue; let t = y; while (cells.some((q) => q[0] === x && q[2] === z && q[1] === t + 1 && shape(q[3]) === 'c')) t++; column(into, x, z, y - 0.5, t + 0.5); }
        else if (s) { let n = 0; while (y - 1 - n > this.gy && !seen.has([x, y - 1 - n, z].join())) n++; arch(into, x, y, z, s, 'bodyO', n); }
        if (y === this.gy + 1 && G.kind === 'static' && (set.pools || []).some((p) => x > p[0] && x < p[1] && z > p[2] && z < p[3])) B(buckets[i], 'bodyO', 0.98, 0.5, 0.98, x, this.top - 0.25, z, 0);
      }
      for (const s of G.src.stairs || []) stair(into, ...s);
    });
    this.ctx = { base, b: buckets, a: buckets[gi], leaves, al: leaves[gi], bl: baseLeaves, world: this, top: this.top, mats };
    set.build(this.ctx);
    // plinth
    const [x0, x1, z0, z1] = this.rect, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, T = this.top; this.center = V3(cx, T, cz);
    B(base, 'walnut', w + 1.1, 0.6, d + 1.1, cx, T - 0.85, cz, 0.05); B(base, 'walnut', w + 1.3, 0.16, d + 1.3, cx, T - 1.07, cz, 0.05); this.frameRim(base, 'brass', x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3, 0.2, 0.05, T - 0.255); this.frameRim(base, 'walnut', x0, x1, z0, z1, 0.45, 0.4, T + 0.07); this.frameRim(base, 'walnut', x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2, 0.35, 0.5, T - 0.28);
    this.plate(def, base, cx, cz, x1, z1);
    // ground
    const inPool = (x, z) => this.pools.some((p) => x > p[0] && x < p[1] && z > p[2] && z < p[3]), cells = [];
    for (let x = Math.ceil(x0); x < x1; x++) for (let z = Math.ceil(z0); z < z1; z++) if (!inPool(x, z) && !set.hole?.(x, z)) cells.push([x, this.gy, z, 'n']);
    this.pools.forEach((p) => this.basin(base, p));
    const groups = L.groups.map((G, i) => ({ cells: G.src.blocks.filter((c) => c[1] > this.gy || G.kind === 'slider' || G.kind === 'lift'), obj: this.objs[i], moves: G.kind !== 'static' }));
    this.ground = new THREE.Group(); this.root.add(this.ground); groups.push({ cells, obj: this.ground, ground: true });
    this.stone = new Masonry(groups, mats, this.gy); this.count = L.groups.length;
    this.field = new Field({ sun: SUN.toArray(), color: SUNC.toArray(), stone: [0.62, 0.55, 0.45], ground: [0.2, 0.17, 0.14], sky: [0.13, 0.13, 0.145], gy: this.gy });
    this.cfg = null; this.pose(); this.light(true);
    const I = new THREE.Matrix4();
    base.build(mats, this.root, this.field, I); foliage(baseLeaves, mats.leaf, this.root, this.field, I);
    this.house.updateMatrixWorld(true);
    buckets.forEach((b, i) => { const m = L.world ? I : this.objs[i].matrixWorld; b.build(mats, this.objs[i], this.field, m); foliage(leaves[i], mats.leaf, this.objs[i], this.field, m); });
    frame.forEach((b, i) => { if (b) for (const m of b.build(mats, this.objs[i], this.field, this.objs[i].matrixWorld)) this.dyn.push(m); });
    for (const g of this.gears) g.bucket.build(mats, g.obj, null).forEach((m) => { const n = m.geometry.attributes.position.count, a = new Float32Array(n * 4).fill(0); for (let i = 0; i < n; i++) { a[i * 4] = a[i * 4 + 1] = 0.12; a[i * 4 + 2] = 0.08; a[i * 4 + 3] = 0.85; } m.geometry.setAttribute('gi', new THREE.BufferAttribute(a, 4)); });
    this.stone.update(1); this.points = this.outline(set); this.core = this.inner();
  }
  frameRim(b, mat, x0, x1, z0, z1, w, h, y) { const W = x1 - x0 + w * 2, D = z1 - z0; for (const s of [0, 1]) { B(b, mat, W, h, w, (x0 + x1) / 2, y - h / 2, s ? z1 + w / 2 : z0 - w / 2, 0.03); B(b, mat, w, h, D, s ? x1 + w / 2 : x0 - w / 2, y - h / 2, (z0 + z1) / 2, 0.03); } }
  basin(b, [x0, x1, z0, z1]) {
    const T = this.top, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0; const g = new THREE.PlaneGeometry(w, d, Math.ceil(w * 2), Math.ceil(d * 2)); g.rotateX(-Math.PI / 2); b.add('poolFloor', g, place(cx, T - 0.36, cz));
    for (const [X, Z, W, D] of [[cx, z0 + 0.03, w, 0.06], [cx, z1 - 0.03, w, 0.06], [x0 + 0.03, cz, 0.06, d], [x1 - 0.03, cz, 0.06, d]]) B(b, 'body2O', W, 0.4, D, X, T - 0.19, Z, 0.01);
    for (const [X, Z, W, D] of [[cx, z0, w + 0.2, 0.2], [cx, z1, w + 0.2, 0.2], [x0, cz, 0.2, d - 0.2], [x1, cz, 0.2, d - 0.2]]) B(b, 'body2O', W, 0.07, D, X, T + 0.025, Z, 0.015);
    this.pool.add(x0, x1, z0, z1, T - 0.1, this.root);
  }
  // engraved brass plate on the front edge
  plate(def, b, cx, cz, x1, z1) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#d9b060'; x.fillRect(0, 0, 768, 128); x.strokeStyle = '#5c4119'; x.lineWidth = 2; x.strokeRect(12, 12, 744, 104); x.fillStyle = '#3a270d'; x.textAlign = 'center'; x.font = '500 54px Newsreader, Georgia, serif'; x.fillText(def.title, 384, 82);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new RoundedPlate(), new THREE.MeshStandardMaterial({ map: t, metalness: 0.25, roughness: 0.42 })); m.position.set(cx, this.top - 0.74, z1 + 0.56); m.receiveShadow = true; this.root.add(m); this.label = m;
  }
  outline(set) {
    const [x0, x1, z0, z1] = this.rect, T = this.top, p = []; for (const x of [x0 - 0.7, x1 + 0.7]) for (const z of [z0 - 0.7, z1 + 0.7]) p.push(V3(x, T - 1.1, z)); for (const [x, y, z] of set.reach || []) for (const [a, b] of this.L.world ? [[x, z], [z, -x], [-x, -z], [-z, x]] : [[x, z]]) p.push(V3(a, y, b)); return p;
  }
  // just the buildings and the crank: what a narrow screen has to show
  inner() {
    const p = []; for (const G of this.L.groups) for (const c of G.src.blocks) if (c[1] > this.gy) for (const q of this.L.world ? [0, 1, 2, 3] : [0]) { let [x, y, z] = c; for (let i = 0; i < q; i++) [x, z] = [z, -x]; for (const [a, b, d] of [[-0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, 0.5, -0.5]]) p.push(V3(x + a, y + b, z + d)); }
    for (const [x, y, z] of this.points.slice(4).map((q) => q.toArray())) p.push(V3(x, y, z)); for (const g of this.gears) if (g.handle) { const o = g.outer.position; p.push(o.clone().addScalar(-0.5), o.clone().add(V3(0.7, 0, 0)), o.clone().add(V3(0, 0, 0.7)), o.clone().add(V3(0.4, -0.3, 0.4))); } return p;
  }
  // ---------- poses ----------
  matrixOf(i, v = this.v, lift = this.lift) {
    const G = this.L.groups[i], g = G.src, o = this.objs[i]; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
    if (G.kind === 'rotor') { const a = v[G.mi] * Math.PI / 2; o.rotation[g.axis] = a; const p = V3(...g.pivot); o.position.copy(p).sub(p.clone().applyEuler(o.rotation)); }
    else if (G.kind === 'slider') o.position.set(...g.dir).multiplyScalar(v[G.mi]);
    else if (G.kind === 'lift') { const a = g.poses[0].off || [0, 0, 0], b = g.poses[1].off || [0, 0, 0], k = lift[G.li]; o.position.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); o.visible = k > 0.001; }
  }
  pose() {
    this.objs.forEach((o, i) => this.matrixOf(i)); const W = this.L.world; if (W) this.house.rotation.y = this.v[W.mi] * Math.PI / 2;
    for (const g of this.gears) g.obj.rotation[g.axis] = (g.base || 0) + this.v[g.mech] * (g.lift ? 1 : Math.PI / 2) * g.ratio;
    this.root.updateMatrixWorld(true);
  }
  // after a snap: joints and light for the configuration we are now in
  light(instant) {
    const L = this.L, m = this.v.map(Math.round), G = F.graph(L, m.map((v, i) => this.norm(i, v)), this.lift.map(Math.round)), poses = L.groups.map((g) => G.P[g.i]); poses.push({ M: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
    const solid = []; L.groups.forEach((g, i) => { for (const c of g.src.blocks) if (!shape(c[3])) { const w = F.xp(poses[i], c.slice(0, 3)).map(Math.round); if (w[1] > this.gy) solid.push(w); } });
    this.field.set(solid); this.stone.configure(poses, G, this.field, this.gy, instant); this.graph = G;
    for (const o of this.dyn) this.field.bake(o.geometry, o.matrixWorld);          // stairs, arches and columns that turned
  }
  norm(i, v) { const G = this.L.mechs[i]; return G.src.cyc ? ((v % 4) + 4) % 4 : v; }
  // brass works driven by mechanism `mech`: ratio = turns of this part per turn of the mechanism
  drive(mech, axis, ratio, pos, o = {}) { const obj = new THREE.Group(), outer = new THREE.Group(); outer.position.set(...pos); if (o.rot) outer.rotation.set(...o.rot); outer.add(obj); this.root.add(outer); const g = { mech, axis, ratio, obj, outer, bucket: new Bucket(), ...o }; this.gears.push(g); return g; }
  update(dt) { this.stone.update(dt); }
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.pool.clear(); this.label.material.map.dispose(); this.label.material.dispose(); }
}
class RoundedPlate extends THREE.PlaneGeometry { constructor() { super(3.3, 0.5); } }
export { seam };
