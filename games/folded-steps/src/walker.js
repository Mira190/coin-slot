// The walker: a painted scale figure in a long coat, 0.9 cells tall. Feet are planted: a walk is a list of
// footfalls along the path (three to a slab, one to a tread), the legs are solved to reach them.
//
// Path space is unfolded: when the way crosses a joint that exists only on screen, the rest of the path is
// shifted along the view axis so it stays continuous. `k` is that shift in cells. The figure is drawn at
// the nearest depth of the stones it touches; shadow-only doubles stand at each stone's true depth, so the
// shadow runs across the joint as well.
import { THREE, noise, pbr, clamp } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TREADS } from './parts.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ONE = V3(1, 1, 1), PI = Math.PI;
const COL = { coat: 0x9a2c1a, coat2: 0x7f2315, trouser: 0x2b2a2e, boot: 0x3a2012, skin: 0xb87b56, cap: 0x1f3b4a, hair: 0x2a1a12, leather: 0x6e3c1b, scarf: 0xd9b56a, paper: 0xe9dfc8, brass: 0xc4953f };
const L1 = 0.215, L2 = 0.215, HIP = 0.405;

const paint = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(COL[c]); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const q in g.attributes) if (!['position', 'normal', 'color', 'uv'].includes(q)) g.deleteAttribute(q); return g; };
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { g.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz))); return g; };
const lathe = (p, n = 20) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n), cap = (r, l, n = 10) => new THREE.CapsuleGeometry(r, l, 4, n), ball = (r) => new THREE.SphereGeometry(r, 18, 12);

function bones() {
  const m = (...l) => mergeGeometries(l), B = {};
  B.torso = m(paint(at(lathe([[0.001, 0], [0.088, 0], [0.083, 0.06], [0.092, 0.15], [0.084, 0.215], [0.05, 0.25], [0.001, 0.255]]), 0, 0, 0, 0, 0, 0, 1.08, 1, 0.8), 'coat'), paint(at(new THREE.TorusGeometry(0.045, 0.02, 8, 18), 0, 0.25, 0.004, PI / 2 + 0.12), 'scarf'), paint(at(new THREE.BoxGeometry(0.03, 0.13, 0.014), 0.028, 0.185, 0.074, -0.12, 0, 0.12), 'scarf'),
    paint(at(new THREE.TorusGeometry(0.125, 0.008, 6, 26), 0.005, 0.115, 0.0, 0, 0, 0.62, 0.95, 1.05, 0.62), 'leather'), paint(at(new THREE.TorusGeometry(0.086, 0.009, 6, 22), 0, 0.03, 0, PI / 2, 0, 0, 1.08, 0.82, 1), 'leather'), paint(at(new THREE.BoxGeometry(0.02, 0.022, 0.008), 0, 0.03, 0.073), 'brass'),
    paint(at(new THREE.CylinderGeometry(0.027, 0.027, 0.3, 16), 0.01, 0.16, -0.105, 0.05, 0, 0.62), 'leather'), paint(at(new THREE.CylinderGeometry(0.022, 0.022, 0.318, 14), 0.01, 0.16, -0.105, 0.05, 0, 0.62), 'paper'), ...[-0.1, 0.1].map((d) => paint(at(new THREE.CylinderGeometry(0.0285, 0.0285, 0.014, 16), 0.01 - d * 0.58, 0.16 + d * 0.81, -0.105, 0.05, 0, 0.62), 'brass')), ...[0, 1, 2].map((i) => paint(at(ball(0.0065), -0.022, 0.07 + i * 0.045, 0.074 - i * 0.001), 'brass')));
  B.skirt = m(paint(at(lathe([[0.084, 0.01], [0.09, -0.04], [0.112, -0.14], [0.132, -0.222], [0.126, -0.224], [0.1, -0.13], [0.07, 0]], 26), 0, 0, 0, 0, 0, 0, 1.06, 1, 1.04), 'coat2'), paint(at(new THREE.BoxGeometry(0.008, 0.2, 0.01), 0.004, -0.115, 0.112, -0.21), 'coat'), paint(at(new THREE.BoxGeometry(0.075, 0.07, 0.035), -0.105, -0.055, 0.0, 0, PI / 2, 0.12), 'leather'), paint(at(new THREE.BoxGeometry(0.078, 0.035, 0.038), -0.108, -0.034, 0.0, 0, PI / 2, 0.12), 'leather'));
  B.head = m(paint(at(new THREE.CylinderGeometry(0.026, 0.03, 0.05, 12), 0, 0.01, 0), 'skin'), paint(at(ball(0.067), 0, 0.075, 0.004, 0, 0, 0, 0.92, 1.06, 0.98), 'skin'), paint(at(ball(0.011), 0, 0.07, 0.071), 'skin'), paint(at(ball(0.069), 0, 0.078, -0.016, 0, 0, 0, 0.98, 1, 0.9), 'hair'), paint(at(ball(0.03), 0, 0.075, -0.075), 'hair'),
    paint(at(lathe([[0.001, 0.062], [0.05, 0.056], [0.086, 0.034], [0.088, 0.016], [0.074, 0], [0.07, -0.004]], 28), 0, 0.112, -0.004, 0.07), 'cap'), paint(at(new THREE.CylinderGeometry(0.05, 0.056, 0.009, 20, 1, false, -1.4, 2.8), 0, 0.112, 0.047, 0.24), 'cap'), paint(at(ball(0.01), 0, 0.175, -0.004), 'cap'), ...[-1, 1].map((s) => paint(at(ball(0.0075), s * 0.024, 0.083, 0.0655), 'hair')));
  B.thigh = paint(at(new THREE.CylinderGeometry(0.044, 0.034, L1, 12), 0, -L1 / 2, 0), 'trouser'); B.shin = m(paint(at(cap(0.032, L2 - 0.07), 0, -L2 / 2 + 0.01, 0), 'trouser'), paint(at(new THREE.CylinderGeometry(0.036, 0.033, 0.1, 14), 0, -L2 + 0.045, 0), 'boot'));
  B.foot = m(paint(at(cap(0.029, 0.062), 0, -0.003, 0.03, PI / 2, 0, 0, 1, 1, 0.86), 'boot'), paint(at(new THREE.BoxGeometry(0.056, 0.012, 0.118), 0, -0.027, 0.028), 'hair'));
  B.uarm = paint(at(cap(0.029, 0.085), 0, -0.052, 0), 'coat'); B.farm = m(paint(at(cap(0.0245, 0.07), 0, -0.045, 0), 'coat'), paint(at(new THREE.CylinderGeometry(0.029, 0.029, 0.018, 12), 0, -0.084, 0), 'coat2'), paint(at(ball(0.023), 0, -0.108, 0.004, 0, 0, 0, 0.8, 1.15, 1), 'skin'));
  return B;
}

export class Walker {
  constructor(scene) {
    const t = pbr({ size: 128, bump: 0.35, height: (u, v) => 0.5 * noise(u, v, 64, 3) + 0.5 * noise(u, v, 128, 5), rough: (u, v) => 0.62 + 0.25 * noise(u, v, 32, 8) });
    for (const k in t) t[k].repeat.set(1, 1); this.mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, ...t, roughness: 1, clearcoat: 0.12, clearcoatRoughness: 0.5 });
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), B = bones(), names = [['torso'], ['skirt'], ['head'], ['thigh', 0], ['shin', 0], ['foot', 0], ['uarm', 0], ['farm', 0], ['thigh', 1], ['shin', 1], ['foot', 1], ['uarm', 1], ['farm', 1]];
    this.rig = new THREE.Group(); this.rig.matrixAutoUpdate = false; scene.add(this.rig); this.parts = {}; this.list = []; this.doubles = [0, 1].map(() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.noAO = true; scene.add(g); return g; });
    for (const [n, i] of names) { const o = new THREE.Mesh(B[n], this.mat); o.matrixAutoUpdate = false; o.receiveShadow = true; this.rig.add(o); this.parts[n + (i ?? '')] = o; this.list.push(o); for (const g of this.doubles) { const d = new THREE.Mesh(B[n], ghost); d.castShadow = true; d.userData.noAO = true; d.matrix = o.matrix; d.matrixAutoUpdate = false; g.add(d); } }
    // seen faintly through the stone when a wall stands in front
    this.through = new THREE.Group(); this.through.matrixAutoUpdate = false; this.through.visible = false; const see = new THREE.MeshBasicMaterial({ color: 0xc8502c, transparent: true, opacity: 0.34, depthFunc: THREE.GreaterDepth, depthWrite: false }); for (const n of ['torso', 'skirt', 'head', 'shin0', 'shin1']) { const m = new THREE.Mesh(this.parts[n].geometry, see); m.matrix = this.parts[n].matrix; m.matrixAutoUpdate = false; m.renderOrder = 5; this.through.add(m); } this.through.matrix = this.rig.matrix; scene.add(this.through);
    this.heading = 0; this.turn = 0; this.t = 0; this.walk = null; this.sway = 0; this.pos = V3(); this.feet = [V3(), V3()]; this.vis = true; this.look = 0;
  }
  behind(on) { this.through.visible = on && this.vis; }
  hide(on) { if (on) this.through.visible = false; this.vis = !on; this.rig.visible = !on; this.doubles.forEach((d) => { d.visible = !on; }); }
  // path: [{ c: centre, stair: null | { d }, k }] plus ports between them, already unfolded
  start(path) {
    const P = this.walk = { path, s: 0, tau: 0, falls: [0, 0], len: path.length - 1, done: 0 };
    for (let i = 0; i < path.length; i++) this.fallsIn(P, i); P.falls.push(P.len, P.len); return P;
  }
  fallsIn(P, i) { // footfalls lie at tile i ± 0.5
    const st = P.path[i].stair, n = st ? TREADS : 3; for (let j = 0; j < n; j++) { const s = i - 0.5 + (j + 0.5) / n; if (s > 0.08 && s < P.len - 0.08) P.falls.push(s); }
  }
  // stop at the next stone instead of going on
  cut() { const W = this.walk; if (!W) return; const end = Math.min(W.len, Math.ceil(W.s + 0.25)); if (end >= W.len) return; const j = Math.floor(W.tau), keep = W.falls.slice(0, j + 2).filter((s) => s <= end); const rest = W.falls.slice(j + 2).filter((s) => s < end - 0.08); W.falls = [...keep, ...rest, end, end]; W.len = end; }
  // the point at path position s: surface position and direction
  point(W, s, out = V3()) {
    const p = W.path, i = clamp(Math.round(s), 0, p.length - 1), t = s - i, a = p[i], q = t < 0 ? a.from : a.to; out.copy(a.c); if (q) out.lerp(q, Math.abs(t) * 2);
    if (a.stair) { const u = (out.x - a.c.x) * a.stair.x + (out.z - a.c.z) * a.stair.z; out.y = a.c.y - 0.5 + (Math.floor(clamp(u + 0.5, 0, 0.9999) * TREADS) + 1) / TREADS; }
    return out;
  }
  slope(W, s) { const i = clamp(Math.round(s), 0, W.path.length - 1), a = W.path[i], out = V3(); const t = s - i, q = t < 0 ? a.from : a.to; out.copy(a.c); if (q) out.lerp(q, Math.abs(t) * 2); return out; }
  k(W, s) { // nearest depth among the stones within reach
    const p = W.path, i = clamp(Math.round(s), 0, p.length - 1); let k = p[i].k; if (s - i > 0.02 && p[i + 1]) k = Math.min(k, p[i + 1].k); if (s - i < -0.02 && p[i - 1]) k = Math.min(k, p[i - 1].k); return k;
  }
  // stand: { p: Vector3, near: [k offsets of stones joined on screen], ride: angle } when not walking
  update(dt, stand, speed = 1) {
    this.t += dt; const W = this.walk; let swing = 0, moving = 0, up = 0; const body = V3(), feet = [V3(), V3()], side = [], lift = [0, 0]; let kr = 0, ks = [0];
    if (W) {
      const n = W.falls.length; W.tau = Math.min(n - 2, W.tau + dt * 6.1 * speed); const j = Math.min(n - 3 < 0 ? 0 : n - 3, Math.floor(W.tau)), u = W.tau - j, F = W.falls, a = F[Math.max(0, j)], b = F[Math.min(n - 1, j + 1)], c = F[Math.min(n - 1, j + 2)];
      W.s = (a + b) / 2 + ((b + c) / 2 - (a + b) / 2) * u; const e = u * u * (3 - 2 * u), sf = j % 2, st = 1 - sf;                 // foot sf swings from a to c, foot st stands at b
      const A = this.point(W, a), C = this.point(W, c), S = this.point(W, b); feet[sf].lerpVectors(A, C, e); const h = Math.max(0, C.y - A.y); feet[sf].y = A.y + (C.y - A.y) * clamp(C.y > A.y ? u * 1.7 : (u - 0.35) * 1.6, 0, 1) + Math.sin(u * PI) * (0.055 + h * 0.22) * (Math.abs(c - a) > 0.02 ? 1 : 0); feet[st].copy(S);
      this.swingFoot = sf; this.liftK = Math.sin(u * PI) * (Math.abs(c - a) > 0.02 ? 1 : 0); const sm = this.slope(W, W.s); body.copy(sm); const ya = (A.y + S.y) / 2, yb = (S.y + C.y) / 2; body.y = ya + (yb - ya) * u; up = this.slope(W, Math.min(W.len, W.s + 0.2)).y - this.slope(W, Math.max(0, W.s - 0.2)).y;
      const f = this.slope(W, Math.min(W.path.length - 1, W.s + 0.16)).sub(this.slope(W, Math.max(0, W.s - 0.1))); if (Math.hypot(f.x, f.z) > 0.01) this.want = Math.atan2(f.x, f.z);
      moving = Math.min(1, W.tau / 1.2, (n - 2 - W.tau) / 1.2 + 0.15); swing = (sf ? 1 : -1) * Math.cos(u * PI) * moving; kr = this.k(W, W.s); const i = clamp(Math.round(W.s), 0, W.path.length - 1); ks = [W.path[i].k]; const o = W.s > i ? W.path[i + 1] : W.path[i - 1]; if (o && o.k !== ks[0]) ks.push(o.k); else for (const q of [W.path[i + 1], W.path[i - 1]]) if (q && q.k !== ks[0]) { ks.push(q.k); break; }
      if (Math.floor(W.tau) !== W.beat && this.liftK >= 0) { W.beat = Math.floor(W.tau); if (W.beat > 0 && this.onStep) this.onStep(body); }
      W.finished = W.tau >= n - 2 - 1e-6;
    } else if (stand) { body.copy(stand.p); feet[0].copy(body); feet[1].copy(body); this.liftK = 0; if (stand.near?.length) ks.push(stand.near[0]); if (stand.stair) { const d = stand.stair; for (const i of [0, 1]) { feet[i].x += d.x * (i ? 0.06 : -0.06); feet[i].z += d.z * (i ? 0.06 : -0.06); feet[i].y += i ? 1 / TREADS / 2 : -1 / TREADS / 2; } } if (stand.ride) { this.want += stand.ride; this.heading += stand.ride; } }
    if (this.want === undefined) this.want = this.heading; let dh = this.want - this.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.heading += dh * (1 - Math.exp(-dt * 13));
    this.sway += ((swing) - this.sway) * (1 - Math.exp(-dt * 18)); const idle = 1 - moving, br = Math.sin(this.t * 1.9) * 0.004 * idle, cs = Math.cos(this.heading), sn = Math.sin(this.heading);
    // everything below in figure space: x to its left, z forward, y up from the ground under the body
    const loc = (p) => { const x = p.x - body.x, z = p.z - body.z; return V3(x * cs - z * sn, p.y - body.y, x * sn + z * cs); }, P = this.parts, M = (o, m) => o.matrix.copy(m), mk = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1));
    const bob = moving * 0.014 * Math.cos((W ? W.tau % 1 : 0) * PI * 2 + PI), lean = moving * (0.05 + clamp(up, -0.4, 0.5) * 0.28), hipY = HIP + bob + br - 0.012 * moving - Math.abs(up) * 0.05, ry = this.sway * 0.13;
    M(P.torso, mk(0, hipY + 0.03, 0, lean, -ry, 0)); M(P.skirt, mk(0, hipY + 0.035, 0, lean * 0.5 - moving * 0.06 + Math.sin(this.t * 1.3) * 0.006, ry, this.sway * 0.025)); const sh = V3(0, hipY + 0.03, 0); const top = (x, y, z) => V3(x, y, z).applyEuler(new THREE.Euler(lean, -ry, 0)).add(sh);
    const hd = top(0, 0.262, 0.004); this.look += (((W ? 0 : Math.sin(this.t * 0.37) * 0.45 * (Math.sin(this.t * 0.23) > 0 ? 1 : 0.2)) - this.look)) * (1 - Math.exp(-dt * 3)); M(P.head, mk(hd.x, hd.y, hd.z, lean * 0.3 + (idle ? Math.sin(this.t * 0.8) * 0.02 : 0), this.look, 0));
    for (const i of [0, 1]) {
      const s = i ? -1 : 1, hip = V3(s * 0.043, hipY, 0), ft = loc(feet[i]); ft.x += s * 0.046; ft.y += 0.034; const pitch = i === this.swingFoot && W ? this.liftK * 0.5 : 0, an = V3(ft.x, ft.y + 0.012 + pitch * 0.03, ft.z);
      const d = an.clone().sub(hip); let l = d.length(); const mx = L1 + L2 - 0.002; if (l > mx) { hip.y -= Math.min(0.05, l - mx); d.copy(an).sub(hip); l = Math.min(d.length(), mx); } const a0 = Math.acos(clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1)), th = Math.atan2(-d.z, -d.y) - a0, rz = Math.atan2(d.x, Math.hypot(d.y, d.z)); M(P['thigh' + i], mk(hip.x, hip.y, hip.z, th, 0, rz * 0.9));
      const kn = V3(0, -L1, 0).applyMatrix4(P['thigh' + i].matrix), d2 = an.clone().sub(kn); M(P['shin' + i], mk(kn.x, kn.y, kn.z, Math.atan2(-d2.z, -d2.y), 0, Math.atan2(d2.x, Math.abs(d2.y)))); M(P['foot' + i], mk(an.x, an.y - 0.012, an.z, pitch * 0.9, s * 0.12, 0));
      const sw = -this.sway * s * 0.62, q = top(s * 0.103, 0.205, 0); M(P['uarm' + i], mk(q.x, q.y, q.z, sw * 0.9 + lean, 0, s * (0.13 + br * 3))); const el = V3(0, -0.108, 0).applyMatrix4(P['uarm' + i].matrix); M(P['farm' + i], mk(el.x, el.y, el.z, sw * 0.9 - 0.28 - Math.max(0, -sw) * 0.7, 0, s * 0.04));
    }
    this.pos.copy(body); this.k0 = kr; const base = (k) => new THREE.Matrix4().compose(body.clone().addScaledVector(ONE, -k), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), this.heading), V3(1, 1, 1));
    this.rig.matrix.copy(base(kr)); this.drawn = body.clone().addScaledVector(ONE, -kr); this.doubles.forEach((g, i) => { g.visible = this.vis && i < ks.length; if (g.visible) g.matrix.copy(base(ks[i])); }); return W;
  }
}
