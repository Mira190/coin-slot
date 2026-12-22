// Poses the 17-bone body: a gait that plants its feet, hands that hold the weapon, and a loose fall at the end.
import { THREE, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';
import { J, BONES } from './body.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), B = Object.fromEntries(BONES.map((b) => [b, V(...J[b])]));
const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = Q(), _q2 = Q();
// rotation taking a bone's bind direction and bend side to a new pair
const basis = (d, side, out) => { _y.copy(d).normalize(); _z.copy(side).addScaledVector(_y, -side.dot(_y)); if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z); _z.normalize(); _x.crossVectors(_y, _z); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
const bindQ = {}; for (const [a, b, s] of [['armL', 'foreL', V(0, 0, -1)], ['foreL', 'handL', V(0, 0, -1)], ['armR', 'foreR', V(0, 0, -1)], ['foreR', 'handR', V(0, 0, -1)], ['legL', 'shinL', V(0, 0, 1)], ['shinL', 'footL', V(0, 0, 1)], ['legR', 'shinR', V(0, 0, 1)], ['shinR', 'footR', V(0, 0, 1)]]) bindQ[a] = basis(B[b].clone().sub(B[a]), s, Q()).invert();
const LEN = { arm: B.armL.distanceTo(B.foreL), fore: B.foreL.distanceTo(B.handL), leg: B.legL.distanceTo(B.shinL), shin: B.shinL.distanceTo(B.footL) };
export { LEN, V };

export class Rig {
  constructor(geo, mat, scene) {
    this.bones = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; }); const inv = BONES.map((n) => new THREE.Matrix4().makeTranslation(-J[n][0], -J[n][1], -J[n][2]));
    this.mesh = new THREE.SkinnedMesh(geo, mat); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4()); this.mesh.bindMode = 'detached'; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; scene.add(this.mesh);
    this.p = {}; this.q = {}; for (const n of BONES) { this.p[n] = V(); this.q[n] = Q(); } this.gunP = V(); this.gunQ = Q(); this.phase = Math.random(); this.hipY = 0.93; this.legYaw = 0; this.stride = 0; this.dirA = 0; this.foot = [V(), V()];
  }
  flush() { for (let i = 0; i < BONES.length; i++) { const n = BONES[i]; this.bones[i].matrixWorld.compose(this.p[n], this.q[n], ONE); } }
  // two bones from A to C, bending towards `pole`
  limb(a, b, c, A, C, pole, l1, l2) {
    _d.copy(C).sub(A); let d = _d.length(); const mxl = (l1 + l2) * 0.998; if (d > mxl) { _d.multiplyScalar(mxl / d); d = mxl; } _d.normalize(); const k = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), h = Math.sqrt(1 - k * k) * l1; _c.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
    this.p[a].copy(A); this.p[b].copy(A).addScaledVector(_d, k * l1).addScaledVector(_c, h); this.p[c].copy(A).addScaledVector(_d, d); const side = _a.copy(_c); basis(_b.copy(this.p[b]).sub(A), side, this.q[a]).multiply(bindQ[a]); basis(_b.copy(this.p[c]).sub(this.p[b]), side, this.q[b]).multiply(bindQ[b]);
  }
  /* s: { pos, yaw, pitch, vx, vz, crouch 0..1, raise 0..1, reload 0..1 or -1, flinch, recoil, ground, lift } */
  pose(s, dt, gun) {
    const sp = Math.hypot(s.vx, s.vz), cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), fx = -sy, fz = -cy, rx = cy, rz = -sy, run = smooth(1.8, 3.8, sp), mv = smooth(0.15, 0.9, sp);
    // legs face the way they travel, up to a side step
    let vf = sp > 0.1 ? (s.vx * fx + s.vz * fz) / sp : 1, vr = sp > 0.1 ? (s.vx * rx + s.vz * rz) / sp : 0; const back = vf < -0.25 ? -1 : 1, want = clamp(Math.atan2(vr * back, Math.abs(vf) + 0.001), -0.95, 0.95) * mv; this.legYaw += (want - this.legYaw) * (1 - Math.exp(-dt * 9)); this.stride += (sp - this.stride) * (1 - Math.exp(-dt * 12));
    const f = 0.82 + this.stride * 0.125, stance = mix(0.62, 0.38, run), reach = Math.min(1.15, this.stride * stance / f); this.phase = (this.phase + dt * f * mv) % 1;
    const bob = Math.sin(this.phase * Math.PI * 4 + 0.6), hipT = mix(mix(0.945, 0.9, run * mv), 0.56, s.crouch) + bob * 0.024 * mv; this.hipY += (hipT - this.hipY) * (1 - Math.exp(-dt * 16));
    const P = s.pos, H = this.p.hips, lean = mix(0.03, 0.17, run) * mv * vf + s.crouch * 0.22 + (s.flinch || 0) * -0.12, yb = Math.PI + s.yaw; H.set(P.x + fx * (lean * -0.1 - s.crouch * 0.08) + rx * Math.sin(this.phase * Math.PI * 2) * 0.018 * mv, P.y + this.hipY + (s.lift || 0), P.z + fz * (lean * -0.1 - s.crouch * 0.08) + rz * Math.sin(this.phase * Math.PI * 2) * 0.018 * mv);
    const tw = 0.42 * s.raise * (1 - run * 0.7), sway = Math.sin(this.phase * Math.PI * 2) * 0.1 * mv; this.q.hips.setFromEuler(_e.set(lean * 0.45, yb - this.legYaw * 0.8 - tw * 0.5 + sway, sway * 0.3, 'YXZ'));
    this.q.spine.setFromEuler(_e.set(lean * 0.9 + s.pitch * -0.18, yb - this.legYaw * 0.35 - tw * 0.8 - sway * 0.2, 0, 'YXZ')); this.q.chest.setFromEuler(_e.set(lean * 1.15 - s.pitch * 0.5 + 0.05, yb - tw - sway * 0.6, (s.flinch || 0) * 0.1, 'YXZ'));
    const link = (a, b) => this.p[b].copy(B[b]).sub(B[a]).applyQuaternion(this.q[a]).add(this.p[a]); link('hips', 'spine'); link('spine', 'chest'); link('chest', 'neck'); this.q.neck.setFromEuler(_e.set(0.06 - s.pitch * 0.6, yb - tw * 0.4, 0, 'YXZ')); link('neck', 'head'); this.p.head.y -= 0.03; this.q.head.setFromEuler(_e.set(-s.pitch + 0.06 * s.raise, yb - 0.12 * s.raise, 0.13 * s.raise, 'YXZ')); link('chest', 'armL'); link('chest', 'armR');
    // feet
    const dl = sp > 0.1 ? 1 / sp : 0, dx = sp > 0.1 ? s.vx * dl : fx, dz = sp > 0.1 ? s.vz * dl : fz, lx = -sy * Math.cos(this.legYaw) + cy * Math.sin(this.legYaw), lz = -cy * Math.cos(this.legYaw) - sy * Math.sin(this.legYaw);
    for (let i = 0; i < 2; i++) { const L = i === 0, sd = L ? -1 : 1, u = (this.phase + (L ? 0 : 0.5)) % 1; let o, h = 0, tilt = 0; if (u < stance) { const k = u / stance; o = 0.5 - k; tilt = k > 0.72 ? (k - 0.72) * 2.6 : k < 0.12 ? (k - 0.12) * 2.2 : 0; } else { const k = (u - stance) / (1 - stance), e = k * k * (3 - 2 * k); o = -0.5 + e; h = Math.sin(Math.PI * Math.pow(k, 0.8)) * mix(0.1, 0.27, run); tilt = k < 0.6 ? 0.75 * (1 - k / 0.6) + run * 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.7)) : -0.28 * ((k - 0.6) / 0.4); }
      const w = mix(0.13, 0.07, run * mv) + s.crouch * 0.05, st = (L ? 0.17 : -0.17) * (1 - mv) * (1 + s.crouch * 0.6), T = _a.set(P.x + rx * sd * w + dx * o * reach * mv + fx * st, P.y + 0.092 + h * mv + (s.crouch > 0.5 && !L ? 0.05 * (1 - mv) : 0) + (s.ground === false ? 0.12 + i * 0.1 : 0) + Math.max(0, tilt) * 0.06 * mv, P.z + rz * sd * w + dz * o * reach * mv + fz * st);
      const n = L ? 'L' : 'R', hp = _b.copy(B['leg' + n]).sub(B.hips).applyQuaternion(this.q.hips).add(H).clone(), pole = V(lx + rx * sd * 0.18, 0.15, lz + rz * sd * 0.18); this.limb('leg' + n, 'shin' + n, 'foot' + n, hp, T.clone(), pole, LEN.leg, LEN.shin); this.q['foot' + n].setFromEuler(_e.set((tilt * mv + (s.crouch > 0.5 && !L ? 0.6 * (1 - mv) : 0)) * (dx * fx + dz * fz < -0.2 ? -0.4 : 1), yb - this.legYaw - sd * 0.14 - (1 - mv) * (L ? 0 : 0.35), 0, 'YXZ')); }
    // weapon: shouldered along the line of sight, or carried low across the chest
    const r = s.raise, aim = _q.setFromEuler(_e.set(s.pitch, s.yaw, 0, 'YXZ')), eye = _b.copy(this.p.head).add(_c.set(0, 0.1, 0)); const up = V(0.055, -0.135 - 0.02 * s.crouch, -0.3).applyQuaternion(aim).add(eye), low = V(0.1 + sway * 0.25, -0.42 + bob * 0.012 * mv, -0.24).applyQuaternion(_q2.setFromEuler(_e.set(0, s.yaw, 0, 'YXZ'))).add(eye); this.gunP.copy(low).lerp(up, r); this.gunQ.setFromEuler(_e.set(s.pitch * 0.4 - 0.5, s.yaw + 0.75, -0.25, 'YXZ')).slerp(aim, r); if (s.recoil) this.gunP.addScaledVector(_c.set(0, 0.2, 1).applyQuaternion(aim), s.recoil * 0.05); if (s.reload >= 0) { const k = Math.sin(Math.min(1, s.reload * 1.15) * Math.PI); _q2.setFromEuler(_e.set(0.35 * k, 0.15 * k, -0.5 * k)); this.gunQ.multiply(_q2); this.gunP.y -= 0.07 * k; }
    const hr = V(...gun.grip).applyQuaternion(this.gunQ).add(this.gunP), hl = V(...gun.fore).applyQuaternion(this.gunQ).add(this.gunP); if (s.reload >= 0) { const k = smooth(0.08, 0.25, s.reload) * (1 - smooth(0.75, 0.92, s.reload)), t = Math.sin(s.reload * Math.PI * 3) * 0.06, pouch = V(0.06, -0.13 + t, 0.17).applyQuaternion(this.q.chest).add(this.p.chest); hl.lerp(pouch, k); }
    this.arms(hr, hl, rx, rz, fx, fz);
  }
  arms(hr, hl, rx, rz, fx, fz) {
    this.limb('armR', 'foreR', 'handR', this.p.armR.clone(), hr, V(rx * 0.55 - fx * 0.2, -0.85, rz * 0.55 - fz * 0.2), LEN.arm, LEN.fore); this.limb('armL', 'foreL', 'handL', this.p.armL.clone(), hl, V(-rx * 0.45, -0.9, -rz * 0.45), LEN.arm, LEN.fore);
    // hands close on the weapon: knuckles along the arm for the front hand, square to the grip for the rear one
    hand(this.q.handR, _a.set(-0.12, 0.35, -0.93).applyQuaternion(this.gunQ), _b.set(-1, -0.05, 0).applyQuaternion(this.gunQ), true); hand(this.q.handL, _a.set(0.35, 0.3, -0.88).applyQuaternion(this.gunQ), _b.set(0.25, 0.95, 0.1).applyQuaternion(this.gunQ), false);
  }
  // ---- fall ----
  drop(imp) {
    const N = ['hips', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'], id = Object.fromEntries(N.map((n, i) => [n, i])); this.rag = { id, x: N.map((n) => this.p[n].clone()), v: N.map(() => V()), c: [], t: 0 }; const g = this.rag; g.o = g.x.map((x, i) => x.clone().sub(imp.v.clone().multiplyScalar(1 / 60)).sub(imp.f.clone().multiplyScalar((N[i] === 'hips' ? 0.5 : i < 9 ? 1 : 0.15) * (1 + x.y * 0.1) / 60)));
    const link = (a, b, k = 1) => g.c.push([id[a], id[b], g.x[id[a]].distanceTo(g.x[id[b]]), k]); for (const s of ['L', 'R']) { link('arm' + s, 'fore' + s); link('fore' + s, 'hand' + s); link('leg' + s, 'shin' + s); link('shin' + s, 'foot' + s); link('neck', 'arm' + s); link('hips', 'leg' + s); link('hips', 'arm' + s); link('neck', 'leg' + s); } link('armL', 'armR'); link('legL', 'legR'); link('hips', 'neck'); link('neck', 'head'); link('armL', 'legR'); link('armR', 'legL'); link('head', 'armL', 0.35); link('head', 'armR', 0.35); link('shinL', 'shinR', 0.03); g.side = V(1, 0, 0).applyQuaternion(this.q.chest); g.fl = V(0, 0, 1).applyQuaternion(this.q.hips);
  }
  fall(dt, ground) {
    const g = this.rag, rad = [0.12, 0.09, 0.1, 0.07, 0.055, 0.045, 0.07, 0.055, 0.045, 0.1, 0.07, 0.06, 0.1, 0.07, 0.06]; g.t += dt; if (g.t < 3.2) for (let s = 0; s < 2; s++) { const h = dt / 2; g.x.forEach((x, i) => { _a.copy(x).sub(g.o[i]).multiplyScalar(0.988); g.o[i].copy(x); x.add(_a); x.y -= 9.8 * h * h * 1.35; });
      const base = g.x.map((x) => ground(x)); for (let k = 0; k < 7; k++) { for (const [a, b, l, w] of g.c) { _a.copy(g.x[b]).sub(g.x[a]); const d = _a.length() || 1e-4; _a.multiplyScalar((d - l) / d * 0.5 * w); g.x[a].add(_a); g.x[b].sub(_a); } g.x.forEach((x, i) => { const fl = base[i] + rad[i]; if (x.y < fl) { x.y = fl; g.o[i].x += (x.x - g.o[i].x) * 0.35; g.o[i].z += (x.z - g.o[i].z) * 0.35; } }); } }
    const X = (n) => g.x[g.id[n]], frame = (up, lat, out) => { _y.copy(up).normalize(); _x.copy(lat).addScaledVector(_y, -lat.dot(_y)).normalize(); _z.crossVectors(_x, _y); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
    const lat = V().copy(X('armL')).sub(X('armR')), hl = V().copy(X('legL')).sub(X('legR')), up = V().copy(X('neck')).sub(X('hips')); this.p.hips.copy(X('hips')); frame(up, hl, this.q.hips); frame(up, _a.copy(hl).add(lat), this.q.spine); frame(up, lat, this.q.chest); this.p.spine.copy(X('hips')).addScaledVector(up, 0.22); this.p.chest.copy(X('hips')).addScaledVector(up, 0.52); this.p.neck.copy(X('neck')); this.p.head.copy(X('head')); frame(_b.copy(X('head')).sub(X('neck')).addScaledVector(up, 0.4), lat, this.q.neck); this.q.head.copy(this.q.neck);
    const fr = V(0, 0, 1).applyQuaternion(this.q.chest), fh = V(0, 0, 1).applyQuaternion(this.q.hips); for (const s of ['L', 'R']) for (const [a, b, c, f] of [['arm', 'fore', 'hand', fr.clone().negate()], ['leg', 'shin', 'foot', fh]]) { const A = X(a + s), K = X(b + s), C = X(c + s); this.p[a + s].copy(A); this.p[b + s].copy(K); this.p[c + s].copy(C); _d.copy(C).sub(A).normalize(); const pole = _c.copy(K).sub(A); pole.addScaledVector(_d, -pole.dot(_d)); if (pole.lengthSq() < 4e-4) pole.addScaledVector(f, 0.05); const sd = pole.clone(); basis(_b.copy(K).sub(A), sd, this.q[a + s]).multiply(bindQ[a + s]); basis(_b.copy(C).sub(K), sd, this.q[b + s]).multiply(bindQ[b + s]); this.q[c + s].copy(this.q[b + s]); }
  }
}
const ONE = V(1, 1, 1);
const hb = { L: null, R: null }; { const f = (k) => { const y = V(0.665 * k, -0.747, 0).normalize(), z = V(-0.747 * k, -0.665, 0).normalize(), x = V().crossVectors(y, z); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).invert(); }; hb.L = f(1); hb.R = f(-1); }
function hand(q, fing, palm, right) { _y.copy(fing).normalize(); _z.copy(palm).addScaledVector(_y, -palm.dot(_y)).normalize(); _x.crossVectors(_y, _z); q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)).multiply(right ? hb.R : hb.L); }
