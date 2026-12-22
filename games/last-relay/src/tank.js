// The breaker: a tracked siege machine. It comes through a shutter, crawls to the relay and shells it.
// An energy shield covers the front 110 degrees; the radiator on its back is open.
// Local axes: +z forward, +x left, y up, origin on the ground between the tracks.
import { THREE, clamp, smooth, rng } from '../../../arcade/gfx/kit.js';
import { rayBoxes } from '../../../arcade/fps/boxes.js';
import { HX, HZ } from './world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), one = V(1, 1, 1), UP = V(0, 1, 0), _a = V(), _b = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
const HP = 780, SR = 1.8, SA = 0.96, TX = 0.6, WR = 0.27, WZ = 0.72, LOOP = 4 * WZ + 2 * Math.PI * WR, LINKS = 38;
const DOORS = [[-22, -HZ + 0.34, 0], [13, -HZ + 0.34, 0], [HX - 0.34, 9, -Math.PI / 2]];
const ARC = 0.95;   // turret traverse to each side

export function buildTank(E, scene, M, Rig) {
  const R = E.tankRig = new Rig(scene, 3); E.tanks = [];
  R.part('hull', (c) => {
    // tub and glacis from one side profile, so the armour reads as plate
    const side = new THREE.Shape([[-1.0, 0.36], [-0.86, 0.22], [0.8, 0.22], [1.06, 0.44], [0.98, 0.62], [0.42, 0.93], [-0.9, 0.93], [-1.02, 0.8]].map((p) => new THREE.Vector2(...p)));
    c.add(new THREE.ExtrudeGeometry(side, { depth: 0.78, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 }).translate(0, 0, -0.39).rotateY(-Math.PI / 2), M.shell);
    for (const s of [-1, 1]) {
      c.box(0.36, 0.035, 1.98, M.shell, s * TX, 0.665, 0, 0.012); c.box(0.36, 0.035, 0.26, M.shell, s * TX, 0.6, 1.08, 0.012, 0.55); c.box(0.36, 0.035, 0.22, M.shell, s * TX, 0.61, -1.07, 0.012, -0.5);
      for (let i = 0; i < 4; i++) { const z = -0.72 + i * 0.48; c.box(0.03, 0.25, 0.455, M.shell, s * 0.792, 0.54, z, 0.01, 0, 0, s * 0.05); for (const e of [-0.17, 0.17]) c.cylX(0.013, 0.012, M.steel, s * 0.811, 0.61, z + e, 8); }
      c.box(0.006, 0.09, 0.3, M.orange, s * 0.812, 0.53, 0.24, 0.002, 0, 0, s * 0.05);
      c.box(0.27, 0.15, 0.62, M.dark, s * 0.61, 0.755, -0.3, 0.02); c.box(0.25, 0.012, 0.56, M.steel, s * 0.61, 0.836, -0.3, 0.004); for (const z of [-0.5, -0.1]) c.box(0.012, 0.05, 0.03, M.steel, s * 0.75, 0.79, z, 0.003);
      c.cylX(0.035, 0.1, M.steel, s * 0.3, 0.42, 1.06, 18); c.add(new THREE.TorusGeometry(0.055, 0.014, 10, 24), M.steel, s * 0.3, 0.4, 1.1, 0.3); c.box(0.11, 0.07, 0.09, M.dark, s * 0.3, 0.655, 0.9, 0.012, 0.5); c.cyl(0.026, 0.02, M.lens, s * 0.3, 0.675, 0.945, 18);
      // exhaust stacks beside the radiator
      c.add(new THREE.CylinderGeometry(0.045, 0.045, 0.46, 18), M.steel, s * 0.33, 1.06, -0.8); c.add(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 18, 1, true), M.dark, s * 0.33, 1.06, -0.8); c.add(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 16), M.rubber, s * 0.33, 1.285, -0.8);
      // shield emitters on short arms
      c.box(0.09, 0.09, 0.36, M.dark, s * 0.5, 0.5, 1.12, 0.015, 0, s * 0.25); c.box(0.1, 0.42, 0.075, M.dark, s * 0.545, 0.56, 1.3, 0.018, 0, s * 0.25); for (let i = 0; i < 5; i++) c.box(0.105, 0.014, 0.08, M.steel, s * 0.546, 0.42 + i * 0.07, 1.302, 0.003, 0, s * 0.25);
      c.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * 0.36, 0.62, 0.86), V(s * 0.47, 0.72, 1.0), V(s * 0.52, 0.66, 1.16), V(s * 0.54, 0.62, 1.26)]), 18, 0.013, 8), M.rubber);
    }
    // radiator: a recessed box with louvres, frame bolts and hoses
    c.box(0.76, 0.56, 0.05, M.dark, 0, 0.6, -1.0, 0.012); for (const [w, h, x, y] of [[0.76, 0.05, 0, 0.87], [0.76, 0.05, 0, 0.35], [0.05, 0.56, 0.355, 0.61], [0.05, 0.56, -0.355, 0.61]]) c.box(w, h, 0.12, M.shell, x, y, -1.05, 0.012); for (let i = 0; i < 7; i++) c.box(0.66, 0.012, 0.075, M.dark, 0, 0.41 + i * 0.066, -1.075, 0.003, -0.65); for (const x of [-0.355, 0.355]) for (const y of [0.37, 0.61, 0.85]) c.cyl(0.014, 0.012, M.steel, x, y, -1.116, 8);
    for (const x of [-0.12, 0.12]) c.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, 0.92, -0.98), V(x * 1.1, 0.99, -0.93), V(x * 1.2, 1.0, -0.8), V(x * 1.1, 0.94, -0.7)]), 16, 0.022, 10), M.rubber);
    for (let i = 0; i < 5; i++) c.box(0.5, 0.012, 0.018, M.dark, 0, 0.955, -0.68 + i * 0.045, 0.003); c.add(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 40), M.dark, 0, 0.955, 0.02); c.box(0.02, 0.02, 0.9, M.steel, 0.36, 0.955, 0.0, 0.004);
  });
  R.part('turret', (c) => {
    c.add(new THREE.CylinderGeometry(0.37, 0.4, 0.07, 40), M.steel, 0, 0.0, 0); const top = new THREE.Shape([[-0.42, -0.4], [-0.3, -0.52], [0.3, -0.52], [0.42, -0.4], [0.42, 0.12], [0.24, 0.42], [-0.24, 0.42], [-0.42, 0.12]].map((p) => new THREE.Vector2(...p)));
    c.add(new THREE.ExtrudeGeometry(top, { depth: 0.24, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, 0.32, 0), M.shell); c.box(0.5, 0.05, 0.5, M.dark, 0, 0.365, -0.12, 0.015);
    for (const s of [-1, 1]) { c.box(0.03, 0.2, 0.42, M.shell, s * 0.475, 0.19, -0.1, 0.008); c.box(0.004, 0.05, 0.12, M.orange, s * 0.492, 0.2, 0.0, 0.001); for (let i = 0; i < 4; i++) c.add(new THREE.CylinderGeometry(0.03, 0.03, 0.13, 14), M.dark, s * 0.36, 0.3 + (i % 2) * 0.07, 0.22 - (i >> 1) * 0.085, 0.95, 0, -s * 0.5); }
    // sensor mast
    c.box(0.09, 0.14, 0.09, M.dark, -0.2, 0.44, -0.1, 0.012); c.box(0.22, 0.12, 0.16, M.dark, -0.2, 0.55, -0.08, 0.02); c.box(0.23, 0.02, 0.19, M.shell, -0.2, 0.62, -0.075, 0.006); c.cyl(0.043, 0.03, M.steel, -0.25, 0.55, 0.01, 26); c.cyl(0.035, 0.034, M.lens, -0.25, 0.55, 0.012, 26); c.cyl(0.024, 0.03, M.lens, -0.155, 0.565, 0.005, 20); c.add(new THREE.CylinderGeometry(0.003, 0.006, 0.8, 6), M.rubber, 0.3, 0.76, -0.4, -0.12); c.box(0.2, 0.09, 0.2, M.dark, 0.17, 0.43, -0.2, 0.015);
  });
  R.part('gun', (c) => { c.box(0.26, 0.24, 0.2, M.dark, 0, 0, 0.06, 0.03); c.cyl(0.09, 0.16, M.shell, 0, 0, 0.2, 30); c.cyl(0.058, 0.62, M.steel, 0, 0, 0.5, 28); c.cyl(0.074, 0.3, M.dark, 0, 0, 0.42, 28); for (let i = 0; i < 5; i++) c.cyl(0.08, 0.018, M.steel, 0, 0, 0.32 + i * 0.05, 28); c.box(0.18, 0.12, 0.17, M.dark, 0, 0, 0.86, 0.025); for (const s of [-1, 1]) for (const z of [0.82, 0.89]) c.box(0.004, 0.075, 0.03, M.rubber, s * 0.091, 0, z, 0.001); c.cyl(0.04, 0.004, M.rubber, 0, 0, 0.947, 24); });
  R.part('wheel', (c) => { c.cylX(0.2, 0.2, M.rubber, 0, 0, 0, 32); c.cylX(0.155, 0.215, M.dark, 0, 0, 0, 28); c.cylX(0.06, 0.24, M.steel, 0, 0, 0, 18); for (let i = 0; i < 6; i++) c.cylX(0.014, 0.23, M.steel, 0, Math.cos(i * 1.047) * 0.105, Math.sin(i * 1.047) * 0.105, 8); }, { n: 10 });
  R.part('link', (c) => { c.box(0.31, 0.028, 0.1, M.dark, 0, 0, 0, 0.005); c.box(0.29, 0.032, 0.02, M.steel, 0, 0.022, 0, 0.004); for (const s of [-1, 1]) c.box(0.045, 0.04, 0.05, M.steel, s * 0.12, -0.018, 0, 0.006); c.cylX(0.013, 0.31, M.steel, 0, 0, 0.056, 8); }, { n: LINKS * 2 });
  R.part('vent', (c) => c.box(0.64, 0.46, 0.01, M.white, 0, 0.61, -1.03, 0.002)); R.part('eye', (c) => { c.add(new THREE.CircleGeometry(0.016, 18), M.white, -0.25, 0.55, 0.0305); });
  R.part('emit', (c) => { for (const s of [-1, 1]) c.box(0.012, 0.36, 0.006, M.white, s * 0.555, 0.56, 1.341, 0.002, 0, s * 0.25); });

  // shields and torn shutters: a few plain meshes, always in the scene so nothing compiles mid-fight
  const g = new THREE.CylinderGeometry(SR, SR, 1.75, 64, 1, true, -SA, SA * 2);
  E.shields = [0, 1].map(() => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 }, hit: { value: new THREE.Vector4(0, 0, 0, 9) } },
    vertexShader: 'varying vec3 l; varying vec2 u; void main(){ l = position; u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 l; varying vec2 u; uniform float t, k; uniform vec4 hit; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main(){ vec2 e = min(u, 1.0 - u) * vec2(3.4, 1.75); float edge = exp(-min(e.x, e.y) * 20.0), fade = smoothstep(0.0, 0.03, min(e.x, e.y)); vec2 p = vec2(u.x * 3.4, l.y); float flow = n(p * 3.0 + vec2(0.0, -t * 1.3)) * n(p * 7.0 + vec2(t * 0.7, t)); float line = pow(0.5 + 0.5 * sin(l.y * 60.0 - t * 5.0), 6.0);
        float d = length(l - hit.xyz), r = hit.w; float ring = exp(-abs(d - r * 3.2) * 9.0) * exp(-r * 5.0) + exp(-d * 7.0) * exp(-r * 9.0) * 2.0; float open = 1.0 - smoothstep(k * 1.3 - 0.2, k * 1.3, n(p * 5.0) * 0.9 + 0.1); vec3 c = vec3(0.32, 0.72, 1.25) * (0.022 + flow * 0.13 + line * 0.03 + edge * 0.7) + vec3(0.8, 1.5, 2.6) * ring * 1.5; gl_FragColor = vec4(c * fade * (1.0 - open), 1.0); }` })); m.visible = false; m.userData.noAO = true; m.frustumCulled = false; scene.add(m); return m; });
  const r = rng(9); E.holes = DOORS.map(([x, z, ry]) => {
    const G = new THREE.Group(), pts = []; for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), k = 0.86 + r() * 0.2; pts.push(new THREE.Vector2(Math.cos(a) * Math.min(1.25, sq) * 1.15 * k, Math.max(0.02, 1.05 + Math.sin(a) * Math.min(1.25, sq) * 1.05 * k))); }
    G.add(new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.MeshBasicMaterial({ color: 0x020202, polygonOffset: true, polygonOffsetFactor: -3 })));
    const tear = new THREE.MeshStandardMaterial({ color: 0x4c4a45, metalness: 0.75, roughness: 0.5, side: THREE.DoubleSide }); for (let i = 0; i < 30; i += 1) { const p = pts[i]; if (p.y < 0.3) continue; const l = 0.22 + r() * 0.34, w = 0.11 + r() * 0.1, t = new THREE.PlaneGeometry(w * 2, l, 1, 5).translate(0, l / 2, 0), q = t.attributes.position; for (let j = 0; j < q.count; j++) { const k = q.getY(j) / l; q.setX(j, q.getX(j) * (1 - k * 0.8)); q.setZ(j, k * k * l * 0.7); } t.computeVertexNormals(); const m = new THREE.Mesh(t, tear), a = Math.atan2(1.05 - p.y, -p.x); m.position.set(p.x, p.y, 0.01); m.rotation.set(0, 0, a - Math.PI / 2 + (r() - 0.5) * 0.5); m.rotateX(0.5 + r() * 0.5); m.castShadow = true; G.add(m); }
    G.position.set(x, 0, z); G.rotation.y = ry; G.visible = false; scene.add(G); return G;
  });
}

export const TRACK = {
  spawn(E, i) {
    const pp = E.h.player.p; if (i == null) i = DOORS.map((d, k) => [Math.hypot(d[0] - pp.x, d[1] - pp.z) + (E.holes[k].visible ? -30 : 0), k]).sort((a, b) => b[0] - a[0])[0][1];
    const [x, z, ry] = DOORS[i], f = V(Math.sin(ry), 0, Math.cos(ry)); E.holes[i].visible = true;
    const e = { kind: 'tank', p: V(x, 0, z).addScaledVector(f, -1.6), yaw: ry, hp: HP, enter: 3.4, f, sp: 0, turn: 0, gy: 0, gp: 0, tl: 0, tr: 0, cd: 1.5, aim: 0, rec: 0, hit: 0, stun: 0, down: 0, mad: 0, up: 0, rock: 0, rv: 0, aimAt: V(), seed: Math.random() * 9, shot: V(0, 1, SR), st: 9, chill: 0 };
    E.tanks.push(e); const { fx, sound, shake } = E.h, d = e.p.distanceTo(pp); for (let k = 0; k < 4; k++) fx.explode(V(x + (Math.random() - 0.5) * 1.6 * f.z, 0.6 + k * 0.4, z + (Math.random() - 0.5) * 1.6 * f.x).addScaledVector(f, 0.5), 0.6); for (let k = 0; k < 9; k++) fx.smoke(V(x + rnd(-1, 1) * f.z, rnd(0.2, 1.8), z + rnd(-1, 1) * f.x).addScaledVector(f, rnd(0.3, 1.4)), 1.1, rnd(2, 3.6), 0.5, 0.35, 0x6d6a64, 0.9); sound.boom(d, 1.2); shake(0.6 / (1 + d * 0.08)); return e;
  },
  reset(E) { for (const m of E.shields) m.visible = false; for (const h of E.holes) h.visible = false; },
  die(E, e, d) { const { fx, sound, shake } = E.h; e.dead = true; e.t = 0; e.aim = 0; e.pop = 0.5; _a.copy(e.p).y += 0.9; fx.explode(_a, 1.3); sound.boom(d, 1.3); shake(0.7 / (1 + d * 0.12)); E.blast(e.p.clone().setY(0.8), 4, 90); }
};

// ---- being shot ----
const _r = {}, box = (x0, x1, y0, y1, z0, z1) => [{ x0, x1, y0, y1, z0, z1 }], B_VENT = box(-0.42, 0.42, 0.3, 0.98, -1.2, -0.98), B_HULL = box(-0.82, 0.82, 0.06, 0.96, -1.06, 1.12), B_TUR = box(-0.48, 0.48, 0.96, 1.62, -0.55, 0.45);
export function tankHit(e, o, d, max) {
  if (e.dead && e.t > 20) return null; _q.setFromAxisAngle(UP, -e.yaw); const p = _a.copy(o).sub(e.p).applyQuaternion(_q), v = _b.copy(d).applyQuaternion(_q); let t = max, part = null;
  for (const [b, name] of [[B_VENT, 'vent'], [B_HULL, 0], [B_TUR, 0]]) { rayBoxes(p, v, t, b, _r); if (_r.hit && !_r.hit.ground && _r.t < t) { t = _r.t; part = name || (_r.nz > 0 ? 'armour' : 'side'); } }
  if (e.up > 0.5 && !e.dead) { const z = p.z + 0.25, A = v.x * v.x + v.z * v.z, B = p.x * v.x + z * v.z, C = p.x * p.x + z * z - SR * SR, D = B * B - A * C; if (C > 0 && D > 0) { const s = (-B - Math.sqrt(D)) / A, y = p.y + v.y * s; if (s > 0 && s < t && y > 0.05 && y < 1.8 && Math.abs(Math.atan2(p.x + v.x * s, z + v.z * s)) < SA) { t = s; part = 'shield'; } } }
  return part && !e.dead ? { t, part } : null;
}

// ---- behaviour; returns true when the wreck is gone ----
export function tankAI(E, e, dt, t) {
  const { player, sound, fx } = E.h, pd = Math.hypot(player.p.x - e.p.x, player.p.z - e.p.z), pan = E.h.pan(e.p);
  // it is solid: nudge the player and the dogs out of the way
  if (!e.dead || e.t < 20) { if (pd < 1.35 && player.p.y < 1.4) { const k = (1.35 - pd) / (pd || 1); player.p.x += (player.p.x - e.p.x) * k; player.p.z += (player.p.z - e.p.z) * k; if (!e.dead && e.sp > 0.3 && t - e.chill > 0.8) { e.chill = t; E.h.hurt(9, e.p); } } for (const o of E.dogs) { const l = Math.hypot(o.p.x - e.p.x, o.p.z - e.p.z); if (l < 1.5 && !o.air) { o.p.x += (o.p.x - e.p.x) / (l || 1) * (1.5 - l) * 0.3; o.p.z += (o.p.z - e.p.z) / (l || 1) * (1.5 - l) * 0.3; } } }
  e.hit *= Math.exp(-dt * 9); e.rec *= Math.exp(-dt * 5); e.st += dt; e.rv += (-e.rock * 90 - e.rv * 9) * dt; e.rock += e.rv * dt;
  if (e.dead) {
    e.t += dt; e.sp *= Math.exp(-dt * 3); e.up = 0; if (e.pop > 0 && (e.pop -= dt) <= 0) { _a.copy(e.p).y = 1.1; fx.explode(_a, 1.5); sound.boom(pd, 1); e.rv += 1.2; }
    if (e.t < 16 && Math.random() < dt * 11) fx.smoke(_a.set(e.p.x + rnd(-0.3, 0.3), 1.1, e.p.z + rnd(-0.3, 0.3)), 0.7, 2.6, 0.5 * (1 - e.t / 18), 1.1, 0x1d1b19, 1.1); if (e.t < 9 && Math.random() < dt * 22) fx.sparks.spawn(e.p.x + rnd(-0.4, 0.4), 1, e.p.z + rnd(-0.4, 0.4), rnd(-0.6, 0.6), rnd(1, 3.5), rnd(-0.6, 0.6), 0xff7a28, 0.09, 0.7, 1.5, 0.6); return e.t > 24;
  }
  if (e.hp < HP * 0.4 && Math.random() < dt * 5) fx.smoke(_a.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)).add(e.p).setY(1), 0.4, 1.4, 0.4, 0.9, 0x2c2a28, 1.4);
  e.down -= dt; if (e.mad > 0 && (e.mad -= dt) <= 0) e.calm = 3; e.calm = (e.calm || 0) - dt; const want = e.down > 0 || e.enter > 1.2 ? 0 : 1; if (want && e.up < 0.02) sound.tone(120, 760, 0.5, 0.12, 'sine', { pan, rev: 0.6 }); e.up = clamp(e.up + (want ? dt * 1.6 : -dt * 5));
  if (e.stun > 0) { e.stun -= dt; e.sp *= Math.exp(-dt * 5); e.turn = 0; if (Math.random() < dt * 30) fx.sparks.spawn(e.p.x + rnd(-0.7, 0.7), rnd(0.5, 1.5), e.p.z + rnd(-0.7, 0.7), rnd(-2, 2), rnd(1, 3), rnd(-2, 2), 0x70b0ff, 0.06, 0.35, -9); return false; }
  if (e.enter > 0) { e.enter -= dt; e.sp = 1.05; e.p.addScaledVector(e.f, dt * e.sp); e.tl += dt * e.sp; e.tr += dt * e.sp; return false; }
  // steering: the relay is the job; a hit makes it turn on the player for a moment, then it goes back
  const eye = _a.set(e.p.x, 1.45, e.p.z).clone(), seeP = E.sees(eye, player.chest), chase = seeP && e.mad > 0 && pd < 11, rd = Math.hypot(e.p.x, e.p.z), dir = V(); let go = 0;
  if (chase) { dir.set(player.p.x - e.p.x, 0, player.p.z - e.p.z).normalize(); go = pd > 4 ? 0.6 : 0; } else if (rd > 6.2 || !E.sees(eye, _b.set(0, 2.2, 0))) { E.fw.dir(e.p.x, e.p.z, dir); go = rd > 13 ? 2.5 : 0.95; } else dir.set(-e.p.x, 0, -e.p.z).normalize();
  if (dir.lengthSq() < 0.01) dir.set(-e.p.x, 0, -e.p.z).normalize(); const dy = wrap(Math.atan2(dir.x, dir.z) - e.yaw); if (e.aim > 0) go = 0; const tw = clamp(dy * 2, -0.62, 0.62) * (e.aim > 0 ? 0.35 : 1); e.turn += (tw - e.turn) * (1 - Math.exp(-dt * 5)); e.yaw += e.turn * dt; e.sp += (go * clamp(1.25 - Math.abs(dy) * 1.6) - e.sp) * (1 - Math.exp(-dt * 2.5));
  const free = (x, z) => !E.fw.block[E.fw.cell(x, z)], ox = e.p.x, oz = e.p.z, was = free(ox, oz); e.p.x += Math.sin(e.yaw) * e.sp * dt; if (was && !free(e.p.x, e.p.z)) e.p.x = ox; e.p.z += Math.cos(e.yaw) * e.sp * dt; if (was && !free(e.p.x, e.p.z)) e.p.z = oz;
  e.tl += (e.sp + e.turn * TX) * dt; e.tr += (e.sp - e.turn * TX) * dt;
  if (Math.random() < dt * 5 * (e.sp + 0.2)) fx.smoke(_a.set(e.p.x + Math.cos(e.yaw) * 0.33 - Math.sin(e.yaw) * 0.8, 1.35, e.p.z - Math.sin(e.yaw) * 0.33 - Math.cos(e.yaw) * 0.8), 0.18, 1.1, 0.25, 0.9, 0x4a4845, 2.2);
  // cannon: long laser, then one shell at the place you were standing
  const T = e.aim > 0 ? e.aimAt : seeP && Math.abs(wrap(Math.atan2(player.p.x - e.p.x, player.p.z - e.p.z) - e.yaw)) < ARC ? player.chest : _b.set(0, 1.3, 0).clone(), rel = T !== player.chest && !(e.aim > 0 && !e.atRelay);
  const gy = wrap(Math.atan2(T.x - e.p.x, T.z - e.p.z) - e.yaw), gd = Math.hypot(T.x - e.p.x, T.z - e.p.z), gp = -Math.atan2(T.y - 1.12, gd), k = 1 - Math.exp(-dt * 4); e.gy += (clamp(gy, -ARC, ARC) - e.gy) * k; e.gp += (clamp(gp, -0.6, 0.25) - e.gp) * k; e.cd -= dt;
  if (e.aim > 0) { e.aim -= dt; if (e.aim > 0.42 && !e.atRelay && seeP) e.aimAt.copy(player.chest).setY(player.chest.y - 0.3); if (e.aim <= 0) { shell(E, e, pd, pan); e.cd = rnd(2.6, 3.8); } }
  else if (e.cd < 0 && Math.abs(gy - e.gy) < 0.08 && gd < 22 && (!rel || (gd < 14 && E.sees(eye, _b.set(0, 2.2, 0))))) { e.aim = 1.25; e.atRelay = rel; e.aimAt.copy(T); sound.tone(180, 900, 1.1, 0.14, 'sawtooth', { pan }); }
  return false;
}
function gunMatrix(e) { return new THREE.Matrix4().compose(V(0, 0.17, 0.36 - e.rec * 0.16), new THREE.Quaternion().setFromEuler(new THREE.Euler(e.gp + (e.dead ? 0.22 * smooth(0, 0.6, e.t) : 0), 0, 0)), one).premultiply(new THREE.Matrix4().compose(V(0, 0.985, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.gy, e.dead ? 0.09 * smooth(0, 0.5, e.t - 0.5) : 0)), one)).premultiply(base(e)); }
function base(e) { return new THREE.Matrix4().compose(e.dead && e.t > 20 ? V(e.p.x, -(e.t - 20) * 0.5, e.p.z) : e.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(e.rock, e.yaw, 0, 'YXZ')), one); }
function shell(E, e, pd, pan) {
  const { fx, sound, shake, player } = E.h, m = gunMatrix(e), from = V(0, 0, 0.98).applyMatrix4(m), d = e.aimAt.clone().sub(from).normalize(); d.x += rnd(-0.012, 0.012); d.z += rnd(-0.012, 0.012); d.normalize(); const r = rayBoxes(from, d, 60, E.solids, {}); let end = r.t; _a.subVectors(player.chest, from); const k = _a.dot(d); if (k > 0 && k < end && Math.sqrt(Math.max(0, _a.lengthSq() - k * k)) < 0.45) end = k;
  const p = from.clone().addScaledVector(d, end); e.rec = 1; e.rv -= 1.5; e.fl = 0.09; sound.cannon(pan, pd); fx.tracer(from, p, 0xffb060, 0.035); fx.light(from, 60, 0xffa050, 16); for (let i = 0; i < 4; i++) fx.smoke(from.clone().addScaledVector(d, 0.2 + i * 0.2), 0.35, 1.2, 0.4, 0.4, 0x8a8782, 2);
  fx.explode(p, 0.7); sound.boom(p.distanceTo(player.p), 0.7); shake(0.45 / (1 + p.distanceTo(player.p) * 0.25)); const q = p.distanceTo(player.chest), back = p.clone().addScaledVector(d, -0.15); if (q < 2.3 && E.sees(back, player.chest)) E.h.hurt(34 * (1 - q / 2.7), from); if (Math.abs(p.x) < 1.9 && Math.abs(p.z) < 1.3) E.h.hurtRelay(4.5);
}

// ---- drawing ----
const DEAD = new THREE.Color(0.02, 0.018, 0.016), GREY = new THREE.Color(0.3, 0.28, 0.27);
export function drawTank(E, t) {
  const R = E.tankRig; E.shields.forEach((m, i) => { if (!E.tanks[i] || E.tanks[i].dead) m.visible = false; });
  E.tanks.forEach((e, i) => {
    const B = base(e), tint = e.dead ? GREY : undefined; R.put('hull', B, tint); const G = gunMatrix(e); R.put('gun', G, tint); const T = new THREE.Matrix4().compose(V(0, 0.985, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.gy, e.dead ? 0.09 * smooth(0, 0.5, e.t - 0.5) : 0)), one).premultiply(B); R.put('turret', T, tint);
    const eye = e.dead ? DEAD : e.stun > 0 ? E.cEmp : e.aim > 0 ? E.cRed : E.cAmb; R.put('eye', T, eye); const heat = e.dead ? 0.6 * Math.max(0, 1 - e.t / 9) : 0.8 + 0.25 * Math.sin(t * 5) + e.hit * 1.4; R.put('vent', B, _c.setRGB(6.5 * heat, 1.5 * heat, 0.16 * heat)); R.put('emit', B, _c.setRGB(0.5, 1.5, 3.2).multiplyScalar(e.dead ? 0 : e.up));
    if (!e.dead) { E.gl(V(-0.25, 0.55, 0.06).applyMatrix4(T), 0.4, eye, 0.16); E.gl(V(0, 0.61, -1.2).applyMatrix4(B), 1.5, E.cAmb, 0.1 * heat); if (e.aim > 0) E.ray(V(0, 0, 0.98).applyMatrix4(G), e.aimAt, e.aim); } e.fl = (e.fl || 0) - 1 / 60; if (e.fl > 0) E.gl(V(0, 0, 1.05).applyMatrix4(G), 1.5, E.cAmb, 0.8);
    for (const s of [-1, 1]) {
      const off = s > 0 ? e.tr : e.tl; for (let k = 0; k < 4; k++) R.put('wheel', new THREE.Matrix4().compose(V(s * TX, k === 0 || k === 3 ? 0.33 : 0.235, -WZ + k * WZ * 2 / 3), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), off / 0.2), one).premultiply(B), tint);
      for (let k = 0; k < LINKS; k++) { let u = (((k / LINKS) * LOOP - off) % LOOP + LOOP) % LOOP, y, z, a; const L = 2 * WZ, A = Math.PI * WR; if (u < L) { z = -WZ + u; y = 0.03; a = Math.PI; } else if ((u -= L) < A) { const q = u / WR; z = WZ + Math.sin(q) * WR; y = 0.03 + WR - Math.cos(q) * WR; a = Math.PI - q; } else if ((u -= A) < L) { z = WZ - u; y = 0.03 + 2 * WR - Math.sin(u / L * Math.PI) * 0.025; a = 0; } else { const q = (u - L) / WR; z = -WZ - Math.sin(q) * WR; y = 0.03 + WR + Math.cos(q) * WR; a = -q; }
        R.put('link', new THREE.Matrix4().compose(V(s * TX, y, z), new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), a), one).premultiply(B), tint); }
    }
    const m = E.shields[i]; if (m && !e.dead) { m.visible = e.up > 0.01; m.position.set(0, 0.93, -0.25).applyMatrix4(B); m.rotation.set(0, e.yaw, 0); const u = m.material.uniforms; u.t.value = t; u.k.value = 1 - e.up; u.hit.value.set(e.shot.x, e.shot.y, e.shot.z, e.st); }
  });
}
