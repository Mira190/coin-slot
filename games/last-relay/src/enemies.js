// Three machines: a four-legged gun carrier, a shielded tracked siege unit, and a swarm of small winged darts.
// All are drawn with instancing: a "rig" is a named set of parts, each part one batch per material.
import { THREE, Batch, pbr, fbm, noise, lerp3, smooth, clamp, brushed } from '../../../arcade/gfx/kit.js';
import { collector } from './parts.js';
import { HX, HZ } from './world.js';
import { buildTank, tankAI, drawTank, tankHit, TRACK } from './tank.js';
import { rayBoxes, Field } from '../../../arcade/fps/boxes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), one = V(1, 1, 1);
const _a = V(), _b = V(), _c = V(), _d = V(), _x = V(), _y = V(), _z = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _r = {};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);

class Rig {
  constructor(scene, max) { this.scene = scene; this.max = max; this.parts = {}; this.all = []; }
  part(name, build, o) { const c = collector(3); build(c); this.parts[name] = c.merged().map(([m, g]) => { const b = new Batch(g, m, this.max * (o?.n || 1), { cast: o?.cast, receive: true }); if (m.transparent || m.isMeshBasicMaterial) { b.castShadow = false; b.userData.noAO = true; } this.scene.add(b); this.all.push(b); return b; }); }
  begin() { for (const b of this.all) b.begin(); }
  end() { for (const b of this.all) b.end(); }
  put(name, m, c) { for (const b of this.parts[name]) b.add(m, c); }
}

function mats() {
  const coat = (base, seed) => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0.15, ...pbr({ size: 512, bump: 0.25, height: (u, v) => noise(u, v, 200, seed) * 0.3 + fbm(u, v, 6, 4, seed) * 0.4,
    color: (u, v) => { let c = base.map((k) => k * (0.8 + 0.35 * fbm(u, v, 6, 5, seed))); c = lerp3(c, [0.13, 0.105, 0.075], smooth(0.5, 0.78, fbm(u, v, 4, 6, seed + 4)) * 0.75); return lerp3(c, [0.5, 0.49, 0.46], smooth(0.74, 0.8, fbm(u, v, 13, 5, seed + 8)) * 0.6); }, rough: (u, v) => 0.36 + fbm(u, v, 8, 4, seed + 2) * 0.35 }) });
  const E = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), fog: false });
  return { shell: coat([0.36, 0.36, 0.33], 21), dark: coat([0.055, 0.058, 0.063], 31), steel: brushed({ color: 0x8b8f94, rough: 0.3 }), rubber: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.8 }), lens: new THREE.MeshPhysicalMaterial({ color: 0x05070a, roughness: 0.05, clearcoat: 1, envMapIntensity: 2 }), white: E(0xffffff, 1), orange: coat([0.62, 0.19, 0.03], 41) };
}

const L1 = 0.3, L2 = 0.31, HIPS = [[0.17, 0.33], [-0.17, 0.33], [0.17, -0.31], [-0.17, -0.31]];

export class Enemies {
  constructor(scene, world, hooks) {
    this.scene = scene; this.solids = world.solids; this.h = hooks; this.dogs = []; this.tanks = []; this.swarm = []; this.wrecks = [];
    const M = this.M = mats(); this.fp = new Field(this.solids, HX, HZ); this.fr = new Field(this.solids, HX, HZ); this.fw = new Field(this.solids, HX, HZ, { pad: 0.95, flat: true }); this.ft = 0; this.time = 0;
    this.flock = { a: 0, dive: 0, c: V(0, 9, -10) };
    const dog = this.dogRig = new Rig(scene, 14);
    dog.part('body', (c) => {
      c.box(0.2, 0.13, 0.78, M.dark, 0, 0, 0, 0.03); c.box(0.25, 0.09, 0.46, M.shell, 0, 0.055, -0.01, 0.028); c.box(0.21, 0.07, 0.17, M.shell, 0, 0.04, 0.32, 0.025, 0.16); c.box(0.21, 0.07, 0.15, M.shell, 0, 0.04, -0.32, 0.025, -0.12);
      for (const s of [-1, 1]) { c.box(0.022, 0.1, 0.4, M.shell, s * 0.118, -0.012, 0, 0.01, 0, 0, s * 0.09); c.box(0.008, 0.045, 0.13, M.orange, s * 0.131, 0.0, 0.1, 0.003, 0, 0, s * 0.09); for (let i = 0; i < 6; i++) c.box(0.006, 0.05, 0.007, M.rubber, s * 0.131, 0.0, -0.06 - i * 0.018, 0.001, 0, 0, s * 0.09); for (const z of [-0.18, 0.18]) c.cylX(0.006, 0.006, M.steel, s * 0.131, 0.035, z, 10); }
      for (const [x, z] of HIPS) { c.cylX(0.066, 0.075, M.dark, x * 0.92, 0, z, 28); c.cylX(0.05, 0.012, M.steel, x * 0.92 + Math.sign(x) * 0.043, 0, z, 28); for (let i = 0; i < 6; i++) c.cylX(0.0055, 0.008, M.dark, x * 0.92 + Math.sign(x) * 0.05, Math.cos(i) * 0.037, z + Math.sin(i) * 0.037, 8); }
      // sensor head
      c.box(0.17, 0.11, 0.1, M.dark, 0, 0.005, 0.42, 0.025); c.box(0.15, 0.035, 0.13, M.shell, 0, 0.066, 0.42, 0.012, 0.1); for (const x of [-0.05, 0.05]) { c.cyl(0.021, 0.02, M.steel, x, 0.018, 0.472, 24); c.cyl(0.017, 0.024, M.lens, x, 0.018, 0.4725, 24); } c.box(0.1, 0.012, 0.012, M.rubber, 0, -0.026, 0.47, 0.003);
      c.box(0.17, 0.018, 0.34, M.dark, 0, 0.108, 0.02, 0.004); for (let i = 0; i < 9; i++) c.box(0.172, 0.008, 0.013, M.steel, 0, 0.12, -0.12 + i * 0.034, 0.002); c.cyl(0.004, 0.001, M.rubber, 0, 0, 0, 6); c.add(new THREE.CylinderGeometry(0.0025, 0.005, 0.36, 6), M.rubber, -0.08, 0.27, -0.3, -0.22); c.box(0.14, 0.06, 0.12, M.dark, 0, 0.105, -0.24, 0.012);
      for (const s of [-1, 1]) c.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.05, 0.12, -0.2), V(s * 0.11, 0.13, -0.1), V(s * 0.1, 0.1, 0.06), V(s * 0.07, 0.13, 0.12)]), 16, 0.007, 8), M.rubber);
    });
    dog.part('gun', (c) => {
      c.cyl(0.055, 0.03, M.dark, 0, 0.0, 0, 28); c.add(new THREE.CylinderGeometry(0.06, 0.07, 0.045, 28), M.steel, 0, 0.01, 0); for (const s of [-1, 1]) c.box(0.018, 0.12, 0.09, M.dark, s * 0.05, 0.075, 0, 0.008); c.box(0.075, 0.085, 0.3, M.dark, 0, 0.11, 0.0, 0.012); c.box(0.082, 0.045, 0.2, M.shell, 0, 0.14, -0.03, 0.012); c.box(0.09, 0.1, 0.12, M.dark, 0.085, 0.1, -0.02, 0.01);
      c.cyl(0.016, 0.36, M.steel, 0, 0.11, 0.3, 20); c.cyl(0.025, 0.2, M.dark, 0, 0.11, 0.24, 20); for (let i = 0; i < 6; i++) c.cyl(0.027, 0.01, M.steel, 0, 0.11, 0.17 + i * 0.03, 20); c.cyl(0.023, 0.05, M.dark, 0, 0.11, 0.49, 16); c.box(0.045, 0.05, 0.09, M.dark, -0.062, 0.13, 0.05, 0.008); c.cyl(0.016, 0.01, M.lens, -0.062, 0.135, 0.1, 20);
    });
    dog.part('eye', (c) => { for (const x of [-0.05, 0.05]) c.add(new THREE.CircleGeometry(0.0095, 16), M.white, x, 0.018, 0.4855); c.box(0.082, 0.0055, 0.003, M.white, 0, -0.026, 0.4775, 0.001); });
    dog.part('thigh', (c) => { c.box(0.05, L1, 0.085, M.shell, 0, -L1 / 2, 0, 0.022); c.box(0.056, L1 * 0.62, 0.045, M.dark, 0, -L1 / 2, 0.008, 0.012); c.cylX(0.058, 0.062, M.dark, 0, 0, 0, 26); c.cylX(0.037, 0.066, M.steel, 0, -L1, 0, 24); c.cylX(0.022, 0.072, M.dark, 0, -L1, 0, 18); c.add(new THREE.CylinderGeometry(0.0075, 0.0075, L1 * 0.8, 10), M.steel, 0, -L1 / 2, -0.05); }, { n: 4 });
    dog.part('shin', (c) => { c.add(new THREE.CylinderGeometry(0.025, 0.0155, L2, 18), M.dark, 0, -L2 / 2, 0); c.add(new THREE.CylinderGeometry(0.028, 0.026, L2 * 0.3, 18), M.shell, 0, -L2 * 0.25, 0); c.add(new THREE.CylinderGeometry(0.017, 0.017, 0.05, 16), M.steel, 0, -L2 * 0.82, 0); c.add(new THREE.SphereGeometry(0.031, 18, 14), M.rubber, 0, -L2, 0); }, { n: 4 });

    buildTank(this, scene, M, Rig);
    const sw = this.swRig = new Rig(scene, 64);
    // folding-wing dart: a slim fuselage, swept wings that tuck in for the dive, a burning tail
    sw.part('body', (c) => {
      c.add(new THREE.LatheGeometry([[0, -0.15], [0.017, -0.148], [0.021, -0.11], [0.023, -0.02], [0.02, 0.07], [0.012, 0.125], [0.003, 0.155], [0, 0.156]].map((p) => new THREE.Vector2(...p)), 16), M.dark, 0, 0, 0, Math.PI / 2);
      c.cyl(0.0236, 0.018, M.orange, 0, 0, 0.03, 16); c.cyl(0.02, 0.012, M.steel, 0, 0, -0.147, 16); c.box(0.02, 0.016, 0.12, M.shell, 0, 0.02, -0.03, 0.006);
      for (const x of [-1, 1]) c.box(0.045, 0.004, 0.034, M.shell, x * 0.03, 0.018, -0.122, 0.001, 0, x * 0.4, x * 0.75);
    });
    const wg = (s) => { const g = new THREE.BufferGeometry(), y = 0.0035, P = [[0, -0.03], [0, 0.035], [0.2, -0.045], [0.205, -0.068]], v = [], f = (a, b, c) => { for (const [i, h] of s > 0 ? [a, b, c] : [a, c, b]) v.push(P[i][0] * s, h, P[i][1]); }; f([0, y], [1, y], [2, y]); f([0, y], [2, y], [3, y]); f([0, -y], [2, -y], [1, -y]); f([0, -y], [3, -y], [2, -y]); for (const [i, j] of [[1, 2], [2, 3], [3, 0]]) { f([i, y], [i, -y], [j, -y]); f([i, y], [j, -y], [j, y]); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); return g; };
    for (const s of [-1, 1]) sw.part('wing' + s, (c) => c.add(wg(s), M.shell));
    sw.part('eye', (c) => c.add(new THREE.SphereGeometry(0.0075, 10, 8), M.white, 0, 0.006, 0.142));
    const jm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float k; varying vec3 c; void main(){ k = position.z + 1.0; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float k; varying vec3 c; void main(){ gl_FragColor = vec4(c * k * k, 1.0); }' });
    this.jet = new Batch(new THREE.ConeGeometry(1, 1, 8, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), jm, 80, { cast: false, receive: false }); this.jet.userData.noAO = true; scene.add(this.jet);
    // sprites: eye glare, aiming lasers
    const gm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; varying vec3 c; void main(){ u = uv; c = instanceColor; vec4 p = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * length(instanceMatrix[0].xyz); p.z += 0.06; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 u; varying vec3 c; void main(){ float r = length(u - 0.5) * 2.0, k = max(0.0, 1.0 - r); gl_FragColor = vec4(c * (pow(k, 5.0) + 0.12 * k * k), 1.0); }' });
    this.glare = new Batch(new THREE.PlaneGeometry(1, 1), gm, 100, { cast: false, receive: false }); this.glare.userData.noAO = true; scene.add(this.glare);
    this.laser = new Batch(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 20, { cast: false, receive: false }); this.laser.userData.noAO = true; scene.add(this.laser);
    this.cRed = new THREE.Color(7, 0.5, 0.25); this.cOff = new THREE.Color(0.02, 0.02, 0.02); this.cAmb = new THREE.Color(7, 2.6, 0.4); this.cEmp = new THREE.Color(0.6, 2, 6);
  }
  get alive() { return this.dogs.length + this.tanks.filter((d) => !d.dead).length + this.swarm.length; }
  clear() { TRACK.reset(this); this.dogs.length = this.tanks.length = this.swarm.length = this.wrecks.length = 0; }

  // ---- spawning ----
  spawnDog(x, z, y = 9) {
    // jump from the roof edge to the nearest open ground a little way in
    const F = this.fr, l = Math.hypot(x, z) || 1, tx = x - x / l * 2.6, tz = z - z / l * 2.6; let bx = tx, bz = tz, bd = 1e9;
    for (let k = 0; k < F.d.length; k++) if (!F.block[k] && F.d[k] < 1e5) { const cx = (k % F.W) / 2 - HX + 0.25, cz = ((k / F.W) | 0) / 2 - HZ + 0.25, d = (cx - tx) ** 2 + (cz - tz) ** 2; if (d < bd) { bd = d; bx = cx; bz = cz; } }
    const T = Math.sqrt(2 * Math.max(0.01, y) / 15);
    this.dogs.push({ kind: 'dog', p: V(x, y, z), v: V((bx - x) / T, 0, (bz - z) / T), yaw: Math.atan2(-x, -z), hp: 100, ph: Math.random(), sp: 0, stand: 0.53, air: true, gy: 0, gp: 0, aim: 0, burst: 0, bt: 0, cd: rnd(1, 2.5), rec: 0, hit: 0, stun: 0, strafe: Math.random() < 0.5 ? -1 : 1, rethink: 0, relay: Math.random() < 0.45, st: 0, seed: Math.random() * 9, pitch: 0, roll: 0, lv: V() });
  }
  spawnTank(i) { return TRACK.spawn(this, i); }
  spawnSwarm(n) { const s = Math.random() < 0.5 ? -1 : 1; this.flock.c.set(s * 14, 15, -HZ - 6); this.flock.dive = 3.6; for (let i = 0; i < n; i++) this.swarm.push({ kind: 'bug', p: V(s * 14 + rnd(-4, 4), 15 + rnd(-2, 2), -HZ - 8 + rnd(-5, 5)), v: V(rnd(-2, 2), 0, rnd(2, 5)), hp: 1, dive: 0, seed: Math.random() * 99, q: new THREE.Quaternion() }); }

  sees(from, to) { _d.subVectors(to, from); const l = _d.length(); _d.divideScalar(l); return rayBoxes(from, _d, l, this.solids, _r).t >= l - 0.05; }

  // ---- being shot ----
  hitscan(o, d, max) {
    let best = null, bt = max;
    for (const e of this.dogs) {
      _q.setFromEuler(_e.set(e.pitch, e.yaw, e.roll, 'YXZ')).invert(); _a.copy(o).sub(_b.set(e.p.x, e.p.y + e.stand, e.p.z)).applyQuaternion(_q); _c.copy(d).applyQuaternion(_q);
      for (const [x0, x1, y0, y1, z0, z1, part] of [[-0.12, 0.12, -0.08, 0.12, 0.34, 0.52, 'head'], [-0.24, 0.24, -0.14, 0.13, -0.44, 0.38, 'body'], [-0.13, 0.14, 0.1, 0.33, -0.16, 0.3, 'gun'], [-0.24, 0.24, -0.52, -0.14, -0.42, 0.42, 'legs']]) { const r = rayBoxes(_a, _c, bt, [{ x0, x1, y0, y1, z0, z1 }], { free: true }); if (r.hit && !r.hit.ground && r.t < bt) { bt = r.t; best = { e, part }; } }
    }
    const ball = (e, r, part) => { _a.subVectors(e.p, o); const k = _a.dot(d); if (k < 0 || k > bt + r) return; const m = _a.lengthSq() - k * k; if (m < r * r) { const t = k - Math.sqrt(r * r - m); if (t < bt) { bt = t; best = { e, part }; } } };
    for (const e of this.tanks) { const h = tankHit(e, o, d, bt); if (h) { bt = h.t; best = { e, part: h.part }; } } for (const e of this.swarm) ball(e, 0.19, 'body');
    if (best) best.t = bt; return best;
  }
  shieldHit(e, p) { _a.copy(p).sub(e.p).applyAxisAngle(UP, -e.yaw); e.shot.set(_a.x, _a.y - 0.93, _a.z + 0.25); e.st = 0; if (!(e.mad > 0) && !(e.calm > 0)) e.mad = 2.6; for (let i = 0; i < 5; i++) this.h.fx.sparks.spawn(p.x, p.y, p.z, rnd(-3, 3), rnd(-1, 3), rnd(-3, 3), 0x8fcaff, 0.04, 0.3, -7); }
  damage(e, dmg, dir) {
    if (e.hp <= 0) return false; e.hp -= dmg; e.hit = 1; e.relay = false;
    if (e.kind === 'dog') { e.v.addScaledVector(dir, 0.7); e.pitch += (Math.random() - 0.5) * 0.12; e.roll += (Math.random() - 0.5) * 0.16; } else if (e.kind === 'tank' && !(e.mad > 0) && !(e.calm > 0)) e.mad = 2.6;
    if (e.hp > 0) return false; this.kill(e, dir); return true;
  }
  kill(e, dir) {
    const { fx, sound } = this.h, d = e.p.distanceTo(this.h.player.p);
    if (e.kind === 'dog') { this.dogs.splice(this.dogs.indexOf(e), 1); e.t = 0; e.rs = Math.sign(Math.random() - 0.5); e.feet = HIPS.map(([x, z]) => V(x * rnd(1, 2.2), rnd(-0.35, -0.1), z * rnd(0.8, 1.7))); this.wrecks.push(e); if (this.wrecks.length > 7) this.wrecks.shift(); _a.copy(e.p).y += 0.5; fx.explode(_a, 0.45); sound.boom(d, 0.5); }
    else if (e.kind === 'tank') TRACK.die(this, e, d);
    else { this.swarm.splice(this.swarm.indexOf(e), 1); fx.hit(e.p, false); fx.smoke(e.p, 0.25, 0.7, 0.4, 0.2, 0x3a3836, 2); sound.clank(0, d); }
    this.h.onKill(e);
  }
  emp(p, r) {
    let n = 0; for (const e of [...this.swarm]) if (e.p.distanceTo(p) < r) { this.kill(e, UP); n++; }
    for (const e of [...this.tanks]) if (!e.dead && e.p.distanceTo(p) < r) { e.down = 6; e.stun = 1.4; e.aim = 0; if (this.damage(e, 40, UP)) n++; } for (const e of [...this.dogs]) if (e.p.distanceTo(p) < r) { e.stun = 3.2; e.aim = e.burst = 0; if (this.damage(e, 30, UP)) n++; } return n;
  }
  blast(p, r, dmg) { for (const e of [...this.dogs, ...this.tanks, ...this.swarm]) { const d = e.p.distanceTo(p); if (d < r && !e.dead) this.damage(e, dmg * (1 - d / r) + 5, _z.subVectors(e.p, p).normalize().clone()); } }

  fire(from, to, spread, dmg, relay) {
    const { fx, sound, player } = this.h; _d.subVectors(to, from).normalize(); _d.x += (Math.random() - 0.5) * spread; _d.y += (Math.random() - 0.5) * spread * 0.7; _d.z += (Math.random() - 0.5) * spread; _d.normalize(); const dir = _d.clone();
    const r = rayBoxes(from, dir, 60, this.solids, {}), pan = this.h.pan(from); let end = r.t, hit = false;
    _a.subVectors(player.chest, from); const k = _a.dot(dir); if (k > 0 && k < r.t + 0.2) { const miss = Math.sqrt(Math.max(0, _a.lengthSq() - k * k)); if (miss < 0.36) { hit = true; end = k; } else if (miss < 1.6) sound.whiz(-pan); }
    const p = from.clone().addScaledVector(dir, end); fx.tracer(from, p, 0xff6a3a, 0.011); fx.light(from, 26, 0xff8a4a, 26); sound.enemyShot(pan, from.distanceTo(player.p));
    if (hit) this.h.hurt(dmg, from); else if (r.hit) { fx.impact(p, _b.set(r.nx, r.ny, r.nz).clone(), false); if (relay && Math.abs(p.x) < 1.9 && Math.abs(p.z) < 1.3 && p.y < 2) this.h.hurtRelay(dmg * 0.13); }
  }

  // ---- behaviour ----
  update(dt, t) {
    this.time = t; const { player } = this.h; this.ft -= dt; if (this.ft < 0) { this.ft = 0.25; this.fp.solve(player.p.x, player.p.z); }
    for (const e of this.dogs) this.dogAI(e, dt, t);
    for (let i = this.tanks.length - 1; i >= 0; i--) if (tankAI(this, this.tanks[i], dt, t)) this.tanks.splice(i, 1);
    this.swarmAI(dt, t);
    for (const w of this.wrecks) w.t += dt; this.wrecks = this.wrecks.filter((w) => w.t < 16);
  }
  dogAI(e, dt, t) {
    const { player, sound, fx } = this.h; e.hit *= Math.exp(-dt * 9); e.rec *= Math.exp(-dt * 16);
    if (e.air) { e.v.y -= 15 * dt; e.p.addScaledVector(e.v, dt); const gy = this.fp.h[this.fp.cell(e.p.x, e.p.z)]; if (e.v.y < 0 && e.p.y <= gy) { e.p.y = gy; e.air = false; e.squash = 1; sound.clank(this.h.pan(e.p), e.p.distanceTo(player.p)); for (let i = 0; i < 4; i++) fx.smoke(_a.set(e.p.x + rnd(-0.4, 0.4), 0.15, e.p.z + rnd(-0.4, 0.4)), 0.5, 0.9, 0.3, 0.25, 0x7d8288, 1.8); for (let i = 0; i < 10; i++) fx.sparks.spawn(e.p.x, 0.05, e.p.z, rnd(-3, 3), rnd(0.5, 2), rnd(-3, 3), 0x5a6570, 0.04, 0.4, -9); } return; }
    if (e.stun > 0) { e.stun -= dt; e.sp *= Math.exp(-dt * 8); e.roll = Math.sin(t * 40 + e.seed) * 0.05; if (Math.random() < dt * 14) fx.sparks.spawn(e.p.x + rnd(-0.2, 0.2), e.p.y + 0.6, e.p.z + rnd(-0.3, 0.3), rnd(-2, 2), rnd(1, 3), rnd(-2, 2), 0x70b0ff, 0.05, 0.3, -9); return; }
    const pd = e.p.distanceTo(player.p); if (pd < 7) e.relay = false; const tgt = e.relay ? _x.set(0, 1.1, 0).clone() : player.chest.clone(), muzzle = this.muzzle(e, V()), d = Math.hypot(tgt.x - e.p.x, tgt.z - e.p.z);
    e.rethink -= dt; if (e.rethink < 0) { e.rethink = rnd(0.15, 0.3); e.los = e.relay ? d < 12 : this.sees(muzzle, player.chest); if (Math.random() < 0.15) e.strafe *= -1; }
    // steering
    const busy = e.aim > 0 || e.burst > 0; let want = 0; const f = e.relay ? this.fr : this.fp; _a.set(0, 0, 0);
    if (!e.los || d > (e.relay ? 9 : 10)) { f.dir(e.p.x, e.p.z, _a); want = pd > 22 ? 5.8 : pd > 14 ? 4.6 : 3.5; } else if (!busy) { _b.set(tgt.x - e.p.x, 0, tgt.z - e.p.z).normalize(); _a.set(-_b.z * e.strafe, 0, _b.x * e.strafe); if (d < 4) _a.addScaledVector(_b, -0.8); want = 1.7; }
    // someone up on a container cannot be seen from its foot: step back until the shot is there
    if (!e.los && !e.relay && player.p.y - e.p.y > 1.2 && d < 6) e.back = 1.6; if (e.los) e.back = 0; if (e.back > 0) { e.back -= dt; const l = d || 1; _a.set((e.p.x - player.p.x) / l + e.strafe * (e.p.z - player.p.z) / l * 0.5, 0, (e.p.z - player.p.z) / l - e.strafe * (e.p.x - player.p.x) / l * 0.5); want = 4; }
    if (busy) want = 0;
    for (const o of this.dogs) if (o !== e) { const dx = e.p.x - o.p.x, dz = e.p.z - o.p.z, l = Math.hypot(dx, dz); if (l < 1.3 && l > 0.001) { _a.x += dx / l * (1.3 - l) * 1.6; _a.z += dz / l * (1.3 - l) * 1.6; } } _a.y = 0; if (_a.lengthSq() > 0) _a.normalize();
    e.v.x += (_a.x * want - e.v.x) * (1 - Math.exp(-dt * 6)); e.v.z += (_a.z * want - e.v.z) * (1 - Math.exp(-dt * 6)); const ox = e.p.x, oz = e.p.z;
    const F = this.fp, c0 = F.cell(ox, oz), free = (x, z) => { const c = F.cell(x, z); return !F.block[c] && Math.abs(F.h[c] - F.h[c0]) < 0.45; }, was = !F.block[c0]; e.p.x += e.v.x * dt; if (was && !free(e.p.x, e.p.z)) { e.p.x = ox; e.strafe *= -1; } e.p.z += e.v.z * dt; if (was && !free(e.p.x, e.p.z)) { e.p.z = oz; e.strafe *= -1; }
    e.p.y += (F.h[F.cell(e.p.x, e.p.z)] - e.p.y) * (1 - Math.exp(-dt * 11)); e.sp = Math.hypot(e.p.x - ox, e.p.z - oz) / Math.max(dt, 1e-4);
    const face = busy || e.los ? Math.atan2(tgt.x - e.p.x, tgt.z - e.p.z) : Math.atan2(e.v.x, e.v.z); const dy = wrap(face - e.yaw); e.turn = clamp(dy * 5, -3.4, 3.4); e.yaw += e.turn * dt;
    e.lv.set(e.v.x * Math.cos(e.yaw) - e.v.z * Math.sin(e.yaw), 0, e.v.x * Math.sin(e.yaw) + e.v.z * Math.cos(e.yaw));
    const move = e.sp + Math.abs(e.turn) * 0.22; const op = e.ph; e.ph += dt * (move < 0.12 ? 0 : 1.25 + move * 0.42); if (move < 0.12) e.ph = Math.round(e.ph * 2) / 2 + (e.ph - Math.round(e.ph * 2) / 2) * Math.exp(-dt * 10); if (Math.floor(op * 2) !== Math.floor(e.ph * 2)) sound.servo(this.h.pan(e.p), pd);
    e.move = clamp(move / 1.4); e.squash = (e.squash || 0) * Math.exp(-dt * 5); const bob = Math.sin(e.ph * Math.PI * 4) * 0.012 * e.move; e.stand += (0.52 - (busy ? 0.05 : 0) - e.squash * 0.24 + bob - e.stand) * (1 - Math.exp(-dt * 18));
    e.pitch += (-e.lv.z * 0.012 + Math.sin(e.ph * 12.566 + 1) * 0.012 * e.move + e.rec * -0.05 - e.pitch) * (1 - Math.exp(-dt * 10)); e.roll += (clamp(e.turn, -2, 2) * -0.03 * e.move - e.roll) * (1 - Math.exp(-dt * 10));
    // turret and firing
    _b.set(e.p.x, e.p.y + e.stand + 0.25, e.p.z); const gy = wrap(Math.atan2(tgt.x - _b.x, tgt.z - _b.z) - e.yaw), gp = -Math.atan2(tgt.y - _b.y, d), k = 1 - Math.exp(-dt * 9); e.gy += (clamp(e.los ? gy : 0, -1.3, 1.3) - e.gy) * k; e.gp += (clamp(e.los ? gp : 0, -0.9, 0.5) - e.gp) * k;
    e.cd -= dt; if (e.los && !busy && e.cd < 0 && d < 17 && Math.abs(gy - e.gy) < 0.15) { e.aim = 0.62; sound.charge(this.h.pan(e.p), pd); }
    if (e.aim > 0) { e.aim -= dt; if (e.aim <= 0) { e.burst = 4; e.bt = 0; } }
    if (e.burst > 0) { e.bt -= dt; if (e.bt <= 0) { e.bt = 0.105; e.burst--; e.rec = 1; e.flash = 0.05; this.fire(this.muzzle(e, V()), tgt, 0.045 + player.speed * 0.011, 7, e.relay); if (e.burst <= 0) e.cd = rnd(1.5, 2.8); } } e.flash = (e.flash || 0) - dt;
  }
  muzzle(e, o) { return o.set(0, 0.11, 0.53).applyQuaternion(_q.setFromEuler(_e.set(e.gp, e.gy, 0, 'YXZ'))).add(_y.set(0, 0.13, 0)).applyQuaternion(_q.setFromEuler(_e.set(e.pitch, e.yaw, e.roll, 'YXZ'))).add(_y.set(e.p.x, e.p.y + e.stand, e.p.z)); }
  swarmAI(dt, t) {
    const { player, fx, sound } = this.h, S = this.swarm, F = this.flock; if (!S.length) return; F.a += dt * 0.75;
    _a.set(player.p.x + Math.cos(F.a) * 8, 5.4 + Math.sin(F.a * 1.7) * 1.2, player.p.z + Math.sin(F.a) * 8); F.c.lerp(_a, 1 - Math.exp(-dt * 0.9)); F.dive -= dt;
    if (F.dive < 0) { F.dive = rnd(1.5, 2.3); let n = 5; for (const b of [...S].sort((a, c) => a.p.distanceToSquared(player.p) - c.p.distanceToSquared(player.p))) if (!b.dive && n-- > 0) b.dive = 0.01; }
    for (let i = S.length - 1; i >= 0; i--) {
      const b = S[i]; if (b.dive) { b.dive += dt; _b.subVectors(player.chest, b.p); const l = _b.length(); _b.divideScalar(l).multiplyScalar(5.5 + Math.min(4.5, b.dive * 3)); _b.x += Math.sin(t * 7 + b.seed) * 1.3; _b.y += Math.cos(t * 8 + b.seed * 2) * 1.1; b.v.lerp(_b, 1 - Math.exp(-dt * 3.4));
        if (l < 0.75) { fx.explode(b.p, 0.4); sound.boom(1, 0.5); this.h.hurt(8, b.p); this.h.shake(0.4); S.splice(i, 1); continue; } }
      else { _b.subVectors(F.c, b.p).multiplyScalar(1.3); const j = S[(i * 7 + 3) % S.length], k = S[(i * 13 + 5) % S.length], n = S[(i + 1) % S.length]; for (const o of [j, k, n]) if (o !== b) { _c.subVectors(b.p, o.p); const l = _c.length(); if (l < 1.1) _b.addScaledVector(_c, 7 * (1.1 - l) / (l + 0.05)); _b.addScaledVector(_c.subVectors(o.v, b.v), 0.35); }
        _b.x += Math.sin(t * 1.9 + b.seed) * 5 - (b.p.z - F.c.z) * 1.5; _b.y += Math.sin(t * 2.6 + b.seed * 3) * 3; _b.z += Math.cos(t * 1.7 + b.seed * 2) * 5 + (b.p.x - F.c.x) * 1.5; b.v.addScaledVector(_b, dt).clampLength(3, 9); }
      const sp = b.v.length(); _d.copy(b.v).divideScalar(sp || 1); if (b.p.z > -HZ + 0.4) { const r = rayBoxes(b.p, _d, sp * dt + 0.12, this.solids, _r); if (r.hit) { if (b.dive) { fx.explode(b.p, 0.3); sound.boom(b.p.distanceTo(player.p), 0.35); S.splice(i, 1); continue; } b.v.y = Math.abs(b.v.y) + 3; b.v.x += r.nx * 5; b.v.z += r.nz * 5; } }
      b.p.addScaledVector(b.v, dt); b.p.y = Math.max(0.3, b.p.y);
    }
  }

  // ---- drawing ----
  limb(name, a, b, sx, col) { _y.subVectors(a, b).normalize(); _z.crossVectors(sx, _y).normalize(); _x.crossVectors(_y, _z); _m2.makeBasis(_x, _y, _z).setPosition(a); this.dogRig.put(name, _m2, col); }
  drawDog(e, wreck) {
    const R = this.dogRig, k = wreck ? smooth(0, 0.55, e.t) : 0, sink = wreck ? smooth(13, 16, e.t) * 0.5 : 0, y = wreck ? THREE.MathUtils.lerp(e.stand, 0.15, k * k) - sink : e.stand; _q.setFromEuler(_e.set(e.pitch + k * 0.12, e.yaw, e.roll + k * 1.25 * (e.rs || 0), 'YXZ')); const base = V(e.p.x, e.p.y + y, e.p.z), Q = _q.clone(); _m.compose(base, Q, one); const B = _m.clone(); R.put('body', B);
    const eye = wreck ? this.cOff : e.stun > 0 ? this.cEmp : e.aim > 0 || e.burst > 0 ? this.cRed : this.cAmb; R.put('eye', B, eye);
    const G = new THREE.Matrix4().compose(V(0, 0.13, -(e.rec || 0) * 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(e.gp + k * 0.6, e.gy, 0, 'YXZ')), one).premultiply(B); R.put('gun', G);
    const side = V(1, 0, 0).applyQuaternion(Q);
    for (let i = 0; i < 4; i++) {
      const [hx, hz] = HIPS[i], hip = V(hx * 1.28, 0, hz); let foot;
      if (wreck) foot = _a.set(hx * 1.28, -0.5, hz * 1.05).lerp(e.feet[i], k).clone();
      else if (e.air) foot = V(hx * 1.4, -0.3, hz * 1.35);
      else { const ph = (e.ph + (i === 0 || i === 3 ? 0 : 0.5)) % 1, sw = ph < 0.5, u = sw ? ph * 2 : (ph - 0.5) * 2, st = Math.min(0.17, 0.05 + e.sp * 0.04) * (e.move || 0), f = sw ? -Math.cos(u * Math.PI) : 1 - 2 * u, l = Math.max(0.3, Math.hypot(e.lv.x, e.lv.z)); const tw = (e.turn || 0) * 0.05; foot = V(hx * 1.36 + (e.lv.x / l * st + tw * Math.sign(hz) * (e.move || 0)) * f, 0, hz + (e.lv.z / l * st) * f - 0.02); foot.y = -y + 0.031 + (sw ? Math.sin(u * Math.PI) * 0.1 * (e.move || 0) : 0); foot.x -= Math.sin(e.roll) * y; }
      const d = foot.clone().sub(hip); let l = d.length(); const mx = L1 + L2 - 0.004; if (l > mx) { d.multiplyScalar(mx / l); foot = hip.clone().add(d); l = mx; } l = Math.max(l, 0.12); d.normalize();
      const a = (L1 * L1 - L2 * L2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), pole = V(0, 0, -1).addScaledVector(d, d.z).normalize(), knee = hip.clone().addScaledVector(d, a).addScaledVector(pole, h);
      for (const p of [hip, knee, foot]) p.applyMatrix4(B); this.limb('thigh', hip, knee, side); this.limb('shin', knee, foot, side);
    }
    if (!wreck) { const p = V(0, 0.0, 0.5).applyMatrix4(B); this.gl(p, 0.34, eye, 0.12); if (e.aim > 0) this.ray(this.muzzle(e, V()), e.relay ? V(0, 1.1, 0) : this.h.player.chest, e.aim); if (e.flash > 0) this.gl(this.muzzle(e, V()), 1.1, this.cAmb, 1.2); if (e.hp < 45 && Math.random() < 0.12) this.h.fx.smoke(_a.copy(base).add(_b.set(0, 0.15, 0)), 0.25, 0.9, 0.35, 0.5, 0x3a3836, 1.6); } else if (e.t < 10 && Math.random() < 0.07) this.h.fx.smoke(_a.copy(base), 0.4, 1.8, 0.35 * (1 - e.t / 10), 0.7, 0x2e2b29, 1.4);
  }
  gl(p, s, c, k) { this.glare.add(_m2.makeScale(s, s, s).setPosition(p), _col.copy(c).multiplyScalar(k)); }
  ray(a, b, k) { _d.subVectors(b, a); let l = _d.length(); _d.divideScalar(l); const r = rayBoxes(a, _d, l, this.solids, _r); l = Math.min(l - 2, r.t); if (l < 0.2) return; const w = 0.0035 + (k < 0.2 ? 0.003 : 0); this.laser.add(_m2.compose(_a.copy(a).addScaledVector(_d, l / 2), _q.setFromUnitVectors(V(0, 0, 1), _d), _b.set(w, w, l)), _col.setRGB(5, 0.35, 0.2).multiplyScalar(k < 0.2 ? 1.6 : 0.55)); }
  draw(t) {
    this.dogRig.begin(); this.tankRig.begin(); this.swRig.begin(); for (const b of [this.jet, this.glare, this.laser]) b.begin();
    for (const e of this.dogs) this.drawDog(e, false); for (const w of this.wrecks) this.drawDog(w, true);
    drawTank(this, t);
    for (const b of this.swarm) {
      const sp = b.v.length() || 1; _d.copy(b.v).divideScalar(sp); _a.copy(_d).sub(b.dir || (b.dir = _d.clone())); _b.crossVectors(UP, _d); const turn = clamp(_a.dot(_b) * 9, -1.2, 1.2); b.dir.lerp(_d, 0.14); b.bank = (b.bank || 0) + (turn - (b.bank || 0)) * 0.16; b.fold = (b.fold || 0) + ((b.dive ? 1 : 0) - (b.fold || 0)) * 0.12;
      const yaw = Math.atan2(_d.x, _d.z), pitch = -Math.asin(clamp(_d.y, -1, 1)); b.q.slerp(_q.setFromEuler(_e.set(pitch, yaw, -b.bank, 'YXZ')), 0.3); _m.compose(b.p, b.q, _b.setScalar(1.7)); this.swRig.put('body', _m);
      const flap = b.dive ? 0 : Math.sin(t * 9 + b.seed) * 0.07 + 0.1; for (const s of [-1, 1]) this.swRig.put('wing' + s, new THREE.Matrix4().compose(V(s * 0.018, 0.004, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * b.fold * 1.15, s * flap)), one).premultiply(_m));
      const c = b.dive ? this.cRed : this.cAmb; this.swRig.put('eye', _m, c); const hot = b.dive ? 1 : 0.35, tail = V(0, 0, -0.152).applyMatrix4(_m), w = 0.02 + hot * 0.012, L = (b.dive ? 1.5 : 0.3) * (0.85 + Math.random() * 0.3);
      this.jet.add(new THREE.Matrix4().compose(tail, b.q, V(w, w, L)), _col.setRGB(3.2, 1, 0.24).multiplyScalar(0.25 + hot * 0.6)); this.gl(tail, 0.1 + hot * 0.2, this.cAmb, 0.14 + hot * 0.12);
    }
    this.dogRig.end(); this.tankRig.end(); this.swRig.end(); for (const b of [this.jet, this.glare, this.laser]) b.end();
  }
}
const _col = new THREE.Color();
