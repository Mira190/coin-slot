// Wren: a hooded courier. Body parts are signed-distance solids skinned to one skeleton; the skirt and
// scarf are small verlet cloths; every pose is a vector of joint angles, blended by state.
import { THREE, pbr, noise, fbm, lerp3, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';
import { V, Rig, solid, smin, cap, ell, Build, mat4 } from './util.js';
import { Cloth } from './cloth.js';

const T = 0.70, ST = Math.sin(T), CT = Math.cos(T);              // arms rest 40 degrees out from the body
const SX = 0.168, SY = 1.405, UA = 0.265, FA = 0.24;
const el = [SX + UA * ST, SY - UA * CT], wr = [el[0] + FA * ST, el[1] - FA * CT];
const SPEC = { hips: [null, 0, 0.94, 0], spine: ['hips', 0, 1.06, 0.005], chest: ['spine', 0, 1.22, 0.01], neck: ['chest', 0, 1.45, 0.015], head: ['neck', 0, 1.53, 0] };
for (const [k, s] of [['L', -1], ['R', 1]]) Object.assign(SPEC, {
  ['arm' + k]: ['chest', s * SX, SY, 0.01], ['fore' + k]: ['arm' + k, s * el[0], el[1], 0.01], ['hand' + k]: ['fore' + k, s * wr[0], wr[1], 0.01],
  ['leg' + k]: ['hips', s * 0.092, 0.9, 0], ['shin' + k]: ['leg' + k, s * 0.098, 0.49, -0.008], ['foot' + k]: ['shin' + k, s * 0.102, 0.085, 0.02], ['toe' + k]: ['foot' + k, s * 0.108, 0.03, -0.105] });

function cloth(a, b, seed, o = {}) {
  const f = o.f || 64, t = pbr({ size: 256, bump: o.bump ?? 0.9, repeat: [1, 1],
    height: (u, v) => { const p = Math.sin(u * Math.PI * 2 * f), q = Math.sin(v * Math.PI * 2 * f); return 0.5 + 0.16 * (Math.floor(u * f * 2) + Math.floor(v * f * 2) & 1 ? Math.abs(p) : Math.abs(q)) + (fbm(u, v, 5, 4, seed) - 0.5) * 0.35; },
    color: (u, v) => lerp3(a, b, clamp(fbm(u, v, 6, 5, seed + 4) * 0.8 + noise(u, v, f * 2, seed + 7, 16) * 0.35 - 0.08)), rough: (u, v) => 0.84 + noise(u, v, 40, seed) * 0.14 });
  return new THREE.MeshPhysicalMaterial({ ...t, roughness: 1, sheen: o.sheen ?? 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color(...b).multiplyScalar(0.8), side: o.side ?? THREE.FrontSide });
}
function leather(a, b, seed) { const t = pbr({ size: 256, bump: 1.1, height: (u, v) => fbm(u, v, 22, 4, seed) * 0.5 + fbm(u, v, 5, 3, seed + 2) * 0.4, color: (u, v, h) => lerp3(a, b, smooth(0.3, 0.75, fbm(u, v, 7, 5, seed + 5))), rough: (u, v, h) => 0.42 + h * 0.4 }); return new THREE.MeshStandardMaterial({ ...t, roughness: 1 }); }
function trim(w, h, base, lines, seed) {                          // cloth panel with a woven border
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h); lines(x, w, h);
  x.globalAlpha = 0.05; for (let i = 0; i < w; i += 2) { x.fillStyle = i % 4 ? '#fff' : '#000'; x.fillRect(i, 0, 1, h); } for (let i = 0; i < h; i += 2) { x.fillStyle = i % 4 ? '#fff' : '#000'; x.fillRect(0, i, w, 1); }
  for (let i = 0; i < 240; i++) { x.globalAlpha = 0.05; x.fillStyle = r() > 0.6 ? '#fff' : '#100804'; x.beginPath(); x.ellipse(r() * w, r() * h, 4 + r() * 50, 4 + r() * 22, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// pose vector layout
const K = ['y', 'px', 'py', 'pz', 'sx', 'sy', 'sz', 'cx', 'cy', 'cz', 'nx', 'ny', 'hx', 'hy', 'hz'], I = {}; for (const s of ['L', 'R']) K.push('leg' + s, 'out' + s, 'knee' + s, 'ank' + s, 'toe' + s, 'arm' + s, 'abd' + s, 'tw' + s, 'elb' + s, 'wri' + s); K.forEach((k, i) => { I[k] = i; });
const NP = K.length, pose = (o) => { const a = new Float32Array(NP); for (const k in o) a[I[k]] = o[k]; return a; }, D = Math.PI / 180;
// periodic keys -> smooth curve (Catmull-Rom on uneven phases)
const curve = (keys) => { const n = keys.length; return (p) => { p -= Math.floor(p); let i = 0; while (i < n - 1 && keys[i + 1][0] <= p) i++; const k = (j) => { const w = Math.floor(j / n), q = keys[j - w * n]; return [q[0] + w, q[1]]; }, a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2), t = (p - b[0]) / (c[0] - b[0]), m0 = (c[1] - a[1]) / (c[0] - a[0]) * (c[0] - b[0]), m1 = (d[1] - b[1]) / (d[0] - b[0]) * (c[0] - b[0]), t2 = t * t, t3 = t2 * t; return ((2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m1) * D; }; };
const HIP = curve([[0, 36], [0.12, 16], [0.24, -8], [0.35, -24], [0.46, -14], [0.6, 22], [0.76, 58], [0.88, 55]]), KNEE = curve([[0, -20], [0.12, -40], [0.24, -28], [0.35, -14], [0.48, -72], [0.6, -114], [0.74, -96], [0.88, -38]]), ANK = curve([[0, 4], [0.12, 20], [0.24, 12], [0.35, -26], [0.5, -22], [0.7, 2], [0.88, 8]]), ARM = curve([[0, -50], [0.15, -38], [0.5, 34], [0.65, 24], [0.85, -28]]), ELB = curve([[0, 84], [0.25, 78], [0.5, 112], [0.75, 92]]);

export class Runner {
  constructor(scene) {
    const rig = this.rig = new Rig(SPEC), R = rig.rest; this.root = rig.root; this.root.rotation.order = 'YXZ'; scene.add(this.root); const w = (x, y, z, f, s) => (noise((x + 2) * 0.21, (y + z * 0.7 + 2) * 0.21, f, s) - 0.5);
    const M = this.M = { mantle: cloth([0.17, 0.025, 0.022], [0.40, 0.075, 0.05], 3, { f: 40, bump: 1.2 }), linen: cloth([0.34, 0.29, 0.22], [0.66, 0.59, 0.47], 13), trouser: cloth([0.045, 0.045, 0.055], [0.13, 0.12, 0.125], 23), wrap: cloth([0.22, 0.17, 0.12], [0.44, 0.36, 0.26], 33, { f: 48 }), saffron: cloth([0.62, 0.23, 0.02], [0.90, 0.46, 0.07], 43, { f: 50, side: THREE.DoubleSide }),
      leather: leather([0.09, 0.045, 0.025], [0.28, 0.15, 0.08], 53), glove: leather([0.07, 0.04, 0.028], [0.20, 0.115, 0.07], 57), skin: new THREE.MeshPhysicalMaterial({ color: 0xa86f50, roughness: 0.52, sheen: 0.3, sheenColor: new THREE.Color(0.8, 0.3, 0.2) }), dark: new THREE.MeshStandardMaterial({ color: 0x140d0a, roughness: 0.25 }) };
    const ends = (n) => { const s = n.endsWith('L') ? -1 : 1; return { hips: [0, 1.04, 0], spine: [0, 1.2, 0], chest: [0, 1.42, 0.01], neck: [0, 1.52, 0.005], head: [0, 1.68, 0] }[n] || (n.startsWith('arm') ? R['fore' + n.at(-1)].toArray() : n.startsWith('fore') ? R['hand' + n.at(-1)].toArray() : n.startsWith('hand') ? [s * (wr[0] + 0.1 * ST), wr[1] - 0.1 * CT, 0.01] : n.startsWith('leg') ? R['shin' + n.at(-1)].toArray() : n.startsWith('shin') ? R['foot' + n.at(-1)].toArray() : n.startsWith('foot') ? R['toe' + n.at(-1)].toArray() : [s * 0.112, 0.025, -0.165]); };
    const segs = (...n) => n.map((k) => [k, ends(k)]), LR = (f) => [...f('L'), ...f('R')];
    const mir = (f) => (x, y, z) => f(Math.abs(x), y, z);

    // tunic: chest, shoulders, loose sleeves gathered above the bracers
    const E0 = [el[0], el[1], 0.01], S0 = [SX, SY, 0.01], W0 = [wr[0], wr[1], 0.01], along = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
    this.tunicF = mir((x, y, z) => {
      let d = ell(x, y, z, 0, 1.0, 0.006, 0.152, 0.13, 0.112); d = smin(d, ell(x, y, z, 0, 1.13, 0.004, 0.132, 0.16, 0.098), 0.06); d = smin(d, ell(x, y, z, 0, 1.29, 0.012, 0.158, 0.17, 0.112), 0.07); d = smin(d, cap(x, y, z, [0, 1.41, 0.018], [SX - 0.035, SY - 0.012, 0.012], 0.062, 0.058), 0.05);
      d = smin(d, cap(x, y, z, S0, E0, 0.058, 0.051), 0.05); d = smin(d, cap(x, y, z, E0, along(E0, W0, 0.36), 0.054, 0.05), 0.03); d = smin(d, cap(x, y, z, along(E0, W0, 0.3), along(E0, W0, 0.4), 0.057, 0.048), 0.02);
      const arm = smooth(0.19, 0.26, x), q = (x * ST - y * CT); d += arm * (Math.sin(q * 118 + w(x, y, z, 24, 5) * 9) * 0.0022 + w(x, y, z, 40, 6) * 0.012) + (1 - arm) * (w(x, y * 0.5, z, 34, 7) * 0.016 + Math.sin(y * 64 + Math.abs(x) * 40 + w(x, y, z, 20, 9) * 12) * 0.0026 * smooth(1.3, 1.08, y)); return d; });
    const tunic = solid(this.tunicF, [-0.5, 0.86, -0.17], [0.5, 1.51, 0.17], 0.0128); rig.skin(tunic, M.linen, segs('hips', 'spine', 'chest', ...LR((s) => ['arm' + s, 'fore' + s])));
    // trousers bloused over wrapped shins
    const H0 = R.legR.toArray(), N0 = R.shinR.toArray(), A0 = R.footR.toArray();
    const tr = solid(mir((x, y, z) => { let d = ell(x, y, z, 0, 0.945, 0.008, 0.155, 0.105, 0.115); d = smin(d, cap(x, y, z, [H0[0], H0[1], 0.004], N0, 0.090, 0.064), 0.05); d = smin(d, ell(x, y, z, N0[0], N0[1] - 0.045, N0[2] + 0.004, 0.071, 0.075, 0.074), 0.05); return d + Math.sin(y * 82 + w(x, y, z, 26, 11) * 14) * 0.004 * (0.4 + 0.6 * smooth(0.2, 0.05, Math.abs(y - 0.48))) + w(x, y * 0.4, z, 40, 12) * 0.014; }), [-0.26, 0.36, -0.15], [0.26, 1.06, 0.15], 0.013); rig.skin(tr, M.trouser, segs('hips', ...LR((s) => ['leg' + s, 'shin' + s])));
    const wrapF = (x, y, z) => cap(x, y, z, [N0[0], 0.42, 0], [A0[0], 0.1, 0.018], 0.053, 0.041) - 0.0042 * Math.pow(Math.abs(Math.sin((y + (x - 0.1) * 0.35) * 66)), 0.5) + w(x, y, z, 60, 14) * 0.004;
    rig.skin(solid(mir(wrapF), [-0.18, 0.08, -0.08], [0.18, 0.45, 0.1], 0.008), M.wrap, segs(...LR((s) => ['shin' + s])));
    // boots
    const boot = mir((x, y, z) => { const cx = 0.104; let d = cap(x, y, z, [cx, 0.17, 0.02], [cx, 0.075, 0.022], 0.053, 0.046); d = smin(d, cap(x, y, z, [cx, 0.055, 0.03], [cx + 0.006, 0.042, -0.10], 0.047, 0.043), 0.04); d = smin(d, ell(x, y, z, cx + 0.007, 0.036, -0.135, 0.045, 0.034, 0.058), 0.03); d += Math.sin(y * 150) * 0.0022 * smooth(0.06, 0.1, y); d = Math.min(d, cap(x, y, z, [cx - 0.05, 0.168, 0.02], [cx + 0.05, 0.168, 0.02], 0.022, 0.022) + 0.004); const sole = Math.max(Math.hypot(Math.max(0, Math.abs(x - cx - 0.004) - 0.03), Math.max(0, Math.abs(z + 0.055) - 0.098)) - 0.022, Math.abs(y - 0.010) - 0.012); return Math.min(Math.max(d, 0.004 - y), sole); });
    rig.skin(solid(boot, [-0.18, -0.01, -0.21], [0.18, 0.21, 0.1], 0.0088, 6), M.leather, segs(...LR((s) => ['shin' + s, 'foot' + s, 'toe' + s])), 9);
    // bracers and gloved hands, fingers half curled
    const ax = [ST, -CT, 0], pt = (t, u = 0, v = 0) => [W0[0] + ax[0] * t + CT * u, W0[1] + ax[1] * t + ST * u, W0[2] + v];
    const fing = []; for (let i = 0; i < 4; i++) { const v = -0.027 + i * 0.018, l = [0.9, 1, 0.95, 0.8][i]; fing.push([pt(0.075, 0.004, v), pt(0.075 + 0.026 * l, -0.008, v), 0.0105, 0.0098], [pt(0.075 + 0.026 * l, -0.008, v), pt(0.079 + 0.032 * l, -0.033, v * 0.95), 0.0098, 0.0092], [pt(0.079 + 0.032 * l, -0.033, v * 0.95), pt(0.066 + 0.018 * l, -0.048, v * 0.9), 0.0092, 0.0082]); } fing.push([pt(0.02, -0.004, -0.028), pt(0.05, -0.02, -0.046), 0.0125, 0.011], [pt(0.05, -0.02, -0.046), pt(0.078, -0.034, -0.04), 0.011, 0.0095]);
    const hand = mir((x, y, z) => { let d = cap(x, y, z, pt(-0.02), pt(0.03), 0.027, 0.03); for (const v of [-0.018, 0, 0.018]) d = smin(d, cap(x, y, z, pt(0.02, 0, v), pt(0.074, 0.004, v), 0.0165, 0.0145), 0.014); for (const f of fing) d = smin(d, cap(x, y, z, f[0], f[1], f[2], f[3]), 0.006); return d; });
    rig.skin(solid(hand, [-wr[0] - 0.13, wr[1] - 0.13, -0.07], [wr[0] + 0.13, wr[1] + 0.05, 0.07], 0.0074, 7), M.glove, segs(...LR((s) => ['hand' + s, 'fore' + s])), 9);
    const bra = mir((x, y, z) => { const a = along(E0, W0, 0.34), b = along(E0, W0, 1.02), t = ((x - a[0]) * ax[0] + (y - a[1]) * ax[1]) / (FA * 0.68); return cap(x, y, z, a, b, 0.046, 0.034) - 0.004 * Math.pow(Math.abs(Math.sin(t * 15 + z * 14)), 0.6); });
    rig.skin(solid(bra, [-wr[0] - 0.06, wr[1] - 0.06, -0.06], [wr[0] + 0.06, el[1], 0.08], 0.0075, 6), M.leather, segs(...LR((s) => ['fore' + s])));
    // face
    const face = mir((x, y, z) => { let d = ell(x, y, z, 0, 1.615, 0.0, 0.074, 0.098, 0.09); d = smin(d, ell(x, y, z, 0, 1.555, -0.03, 0.052, 0.06, 0.06), 0.03); d = smin(d, cap(x, y, z, [0, 1.612, -0.084], [0, 1.578, -0.106], 0.008, 0.014), 0.012); d = smin(d, cap(x, y, z, [0.012, 1.628, -0.083], [0.046, 1.626, -0.07], 0.009, 0.008), 0.014); d = smin(d, ell(x, y, z, 0.042, 1.578, -0.055, 0.022, 0.02, 0.02), 0.025); d = -smin(-d, ell(x, y, z, 0.031, 1.605, -0.094, 0.017, 0.010, 0.016), 0.012); return smin(d, cap(x, y, z, [0, 1.52, 0.01], [0, 1.42, 0.02], 0.05, 0.055), 0.03); });
    rig.skin(solid(face, [-0.09, 1.44, -0.13], [0.09, 1.73, 0.1], 0.0078), M.skin, segs('neck', 'head'));
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 14, 10), M.dark); e.position.set(s * 0.031, 1.603, -0.0655); rig.pin(e, 'head'); }
    const hair = (x, y, z) => { const o = ell(x, y, z, 0, 1.628, 0.004, 0.083, 0.100, 0.097); const lock = cap(x, y, z, [-0.02, 1.70, -0.070], [0.056, 1.618, -0.082], 0.024, 0.009), l2 = cap(x, y, z, [-0.02, 1.70, -0.070], [-0.062, 1.60, -0.070], 0.022, 0.008), l3 = cap(x, y, z, [0.066, 1.66, -0.05], [0.070, 1.555, -0.052], 0.016, 0.007); return smin(smin(Math.max(o, 1.648 - y - z * 1.2), Math.min(lock, l3), 0.012), l2, 0.012) + Math.sin(x * 420 + y * 160 + z * 90) * 0.0013; };
    rig.skin(solid(hair, [-0.1, 1.53, -0.12], [0.1, 1.74, 0.11], 0.0072, 8), new THREE.MeshStandardMaterial({ color: 0x1b0f0a, roughness: 0.48 }), segs('head'));
    // hood and shoulder mantle: one heavy wool piece, pointed at the back
    const hood = mir((x, y, z) => {
      let o = ell(x, y, z, 0, 1.625, 0.018, 0.112, 0.138, 0.128); o = smin(o, cap(x, y, z, [0, 1.70, 0.06], [0, 1.655, 0.155], 0.075, 0.034), 0.06); o = smin(o, ell(x, y, z, 0, 1.50, 0.045, 0.138, 0.085, 0.128), 0.05);
      const inn = ell(x, y, z, 0, 1.606, -0.034, 0.094, 0.120, 0.118), cut = ell(x, y, z, 0, 1.578, -0.150, 0.079, 0.100, 0.108); o = Math.max(o, -inn); o = -smin(-o, cut, 0.02);
      let m = ell(x, y, z, 0, 1.375, 0.016, 0.268, 0.14, 0.176); m = smin(m, ell(x, y, z, SX + 0.01, 1.40, 0.012, 0.088, 0.088, 0.092), 0.05); m = smin(m, cap(x, y, z, [0, 1.44, 0.02], [0, 1.50, 0.02], 0.11, 0.095), 0.06); const hem = 1.315 - 0.075 * smooth(-0.05, 0.17, z) * smooth(0.2, 0.0, x) + w(x, y * 0.1, z, 26, 17) * 0.03; m = Math.max(m, hem - y);
      let d = smin(o, m, 0.035); const fold = Math.sin(Math.atan2(x, z + 0.02) * 13 + w(x, y, z, 14, 18) * 9) * 0.0062 * smooth(1.47, 1.35, y); return d + fold + w(x, y * 0.6, z, 36, 19) * 0.011 + Math.sin(y * 78 + z * 40 + w(x, y, z, 18, 20) * 10) * 0.0026 * smooth(1.58, 1.5, y); });
    this.hoodF = hood; rig.skin(solid(hood, [-0.29, 1.19, -0.2], [0.29, 1.8, 0.23], 0.0118), M.mantle, [['head', [0, 1.72, 0.03]], ['neck', [0, 1.52, 0.01]], ['chest', [0, 1.36, 0.01], -0.03]], 5);
    // scarf: three loose turns, covering nose and mouth
    const ring = (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) { const yy = 1.478 + i * 0.034, a = Math.atan2(x, -z), ry = 0.112 - i * 0.009, rz = z > 0 ? 0.095 : 0.116 - i * 0.002, q = Math.hypot(x / ry, z / rz), rr = 0.027 + 0.005 * Math.sin(a * 5 + i * 2); d = smin(d, Math.hypot((q - 1) * 0.105, y - yy - 0.012 * Math.cos(a + i) - 0.006 * Math.sin(a * 3 + i)) - rr, 0.010); } return d + Math.sin((y * 1.2 + x * 0.3) * 170 + w(x, y, z, 20, 27) * 14) * 0.0022; };
    rig.skin(solid(ring, [-0.16, 1.43, -0.16], [0.16, 1.6, 0.17], 0.0088, 6), M.saffron, [['neck', [0, 1.55, 0]], ['head', [0, 1.6, 0], 0.05], ['chest', [0, 1.4, 0], 0.03]], 4);
    this.gear(rig, M); this.garments(scene, M);
    this.pose = pose({}); this.cur = pose({}); this.phase = 0; this.vy = 0; this.t = 0; this.feet = [V(), V()]; this.w = { run: 0, air: 0, slide: 0, trip: 0, idle: 1, fall: 0 }; this.lean = 0; this.kick = 0; this.step = 0;
  }
  // straps, belt, satchel, bedroll and the bronze hand bell she is carrying
  gear(rig, M) {
    const br = new THREE.MeshStandardMaterial({ color: 0xd9a251, metalness: 1, roughness: 0.27, envMapIntensity: 1.4 }), b = new Build(8); b.r = rng(8);
    const snap = (p, off) => { const q = p.slice(); for (let i = 0; i < 8; i++) { const e = 0.003, d = Math.min(this.tunicF(...q), 9), g = [0, 1, 2].map((k) => { const a = q.slice(); a[k] += e; return this.tunicF(...a) - d; }), l = Math.hypot(...g) || 1; for (let k = 0; k < 3; k++) q[k] -= g[k] / l * (d - off); } return q; };
    const strap = (pts, wd, m, bone) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...snap(p, 0.008))), true), n = 72, P = [], N = [], U = [], ix = []; for (let i = 0; i <= n; i++) { const q = c.getPointAt((i / n) % 1), t = c.getTangentAt((i / n) % 1), o = V(q.x, 0, q.z - 0.006).normalize(), s = V().crossVectors(t, o).normalize(); [[-1, 0], [-0.9, 1], [0.9, 1], [1, 0]].forEach(([a, h]) => { const v = q.clone().addScaledVector(s, a * wd / 2).addScaledVector(o, h * 0.006 - 0.002); P.push(v.x, v.y, v.z); const nn = o.clone().addScaledVector(s, h ? a * 0.3 : a).normalize(); N.push(nn.x, nn.y, nn.z); U.push(i * 0.12, a * 0.12); }); if (i < n) for (let k = 0; k < 3; k++) { const a = i * 4 + k; ix.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(ix); const mm = m.clone(); mm.side = THREE.DoubleSide; rig.skin(g, mm, [['hips', [0, 1.0, 0]], ['spine', [0, 1.18, 0]], ['chest', [0, 1.4, 0]]]); };
    strap([[0, 1.04, -0.13], [0.15, 1.045, 0], [0, 1.05, 0.13], [-0.15, 1.045, 0]], 0.052, M.leather);
    strap([[0.13, 1.44, 0.01], [0.05, 1.32, -0.13], [-0.09, 1.13, -0.11], [-0.155, 1.0, 0.01], [-0.09, 1.13, 0.11], [0.05, 1.33, 0.13]], 0.034, M.leather);
    const pin = (fn, bone) => { const q = new Build(12), g = new THREE.Group(); fn(q); for (const [m, geo] of q.geos()) { const mm = m; mm.vertexColors = false; g.add(new THREE.Mesh(geo, mm)); } rig.pin(g, bone); return g; };
    pin((q) => { q.geo(new THREE.TorusGeometry(0.024, 0.0045, 8, 20), br, mat4(0, 1.045, -0.128)); q.block(br, 0.006, 0.05, 0.005, 0, 1.02, -0.131); }, 'hips');
    // satchel on the left hip, flap and buckle
    const bag = solid((x, y, z) => { const bx = Math.abs(x + 0.205) - 0.018, by = Math.abs(y - 0.93) - 0.062, bz = Math.abs(z - 0.045) - 0.082, o = Math.hypot(Math.max(bx, 0), Math.max(by, 0), Math.max(bz, 0)) + Math.min(Math.max(bx, by, bz), 0) - 0.026; const f = Math.max(Math.abs(x + 0.212) - 0.045, Math.abs(y - 0.965) - 0.052, Math.abs(z - 0.045) - 0.106) ; return Math.min(o + Math.sin(z * 70) * 0.0014, smin(o - 0.006, f, 0.001) > 0 ? 9 : Math.max(o - 0.006, f)); }, [-0.29, 0.82, -0.1], [-0.13, 1.05, 0.19], 0.007, 6);
    const bm = new THREE.Mesh(bag, M.leather); rig.pin(bm, 'hips'); pin((q) => { for (const z of [0.0, 0.09]) { q.block(M.glove, 0.006, 0.075, 0.018, -0.257, 0.885, z); q.geo(new THREE.TorusGeometry(0.012, 0.003, 6, 14), br, mat4(-0.262, 0.905, z, 0, Math.PI / 2)); } }, 'hips');
    // rolled blanket across the small of the back
    const roll = solid((x, y, z) => { const a = Math.max(Math.hypot(y - 1.12, z - 0.168) - 0.058, Math.abs(x) - 0.17), r2 = Math.hypot(y - 1.12, z - 0.168); return smin(a, 9, 0.01) + 0.0055 * Math.sin(Math.atan2(y - 1.12, z - 0.168) * 2 + r2 * 330) * smooth(0.15, 0.17, Math.abs(x)) + 0.008 * smooth(0.02, 0.008, Math.abs(Math.abs(x) - 0.095)) + noise(x * 2 + 2, y * 2, 34, 3) * 0.006; }, [-0.19, 1.04, 0.09], [0.19, 1.2, 0.25], 0.0075, 5);
    rig.pin(new THREE.Mesh(roll, M.wrap), 'spine'); pin((q) => { for (const s of [-1, 1]) { q.geo(new THREE.TorusGeometry(0.0535, 0.0065, 8, 30), M.leather, mat4(s * 0.095, 1.12, 0.168, 0, Math.PI / 2)); q.geo(new THREE.TorusGeometry(0.010, 0.003, 6, 14), br, mat4(s * 0.095, 1.115, 0.228, 0, Math.PI / 2)); } }, 'spine');
    // the bell: hangs at the right hip and swings
    const hb = this.bell = new THREE.Group(), q = new Build(14); q.lathe([[0.001, 0], [0.012, 0], [0.024, -0.006], [0.031, -0.022], [0.034, -0.05], [0.040, -0.070], [0.050, -0.084], [0.050, -0.089], [0.043, -0.089], [0.035, -0.07]], br, 0, -0.03, 0, { seg: 28 }); q.geo(new THREE.TorusGeometry(0.012, 0.0032, 8, 18), br, mat4(0, -0.022, 0)); for (const y of [-0.052, -0.09]) q.geo(new THREE.TorusGeometry(y < -0.06 ? 0.0375 : 0.0322, 0.0018, 6, 28).rotateX(Math.PI / 2), br, mat4(0, y - 0.004, 0)); for (const [m, g] of q.geos()) { m.vertexColors = false; hb.add(new THREE.Mesh(g, m)); }
    hb.position.set(0.178, 1.035, 0.03); rig.pin(hb, 'hips');
  }
  garments(scene, M) {
    const nm = M.linen.normalMap;
    const sk = trim(1024, 256, '#1c2a49', (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a2644'); g.addColorStop(1, '#24375c'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#7d1f17'; x.fillRect(0, h - 40, w, 40); x.fillStyle = '#c9973f'; x.fillRect(0, h - 44, w, 4); x.fillRect(0, h - 8, w, 3); x.strokeStyle = '#d9ab54'; x.lineWidth = 3; for (let i = 0; i < w; i += 26) { x.beginPath(); x.moveTo(i, h - 14); x.lineTo(i + 13, h - 36); x.lineTo(i + 26, h - 14); x.stroke(); x.beginPath(); x.arc(i + 13, h - 20, 3, 0, 7); x.stroke(); } x.fillStyle = '#c9973f'; x.fillRect(0, 0, 6, h); x.fillRect(w - 6, 0, 6, h); }, 4);
    const sc = trim(256, 1024, '#d98a1c', (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#c9750f'); g.addColorStop(1, '#e79a2a'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#7d1f17'; for (const y of [h - 60, h - 92, h - 112, h - 260, h - 272]) x.fillRect(0, y, w, y === h - 60 ? 22 : 6); x.fillStyle = '#5a130f'; for (let i = 8; i < w; i += 24) x.fillRect(i, h - 86, 12, 12); }, 6);
    const thin = (map, lit) => { const m = new THREE.MeshPhysicalMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.86, side: THREE.DoubleSide, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.35, 0.3, 0.28) }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * max(0.0, dot(-normal, directionalLights[0].direction)) * ${lit};\n#endif`); }; m.customProgramCacheKey = () => 'thin' + lit; return m; };
    // skirt: 30 columns round the waist, open at the front
    const C = 31, Rw = 8; this.skirt = new Cloth(C, Rw, thin(sk, '0.5'), (i, j) => { const a = (i / (C - 1) - 0.5) * Math.PI * 1.86, k = j / (Rw - 1), len = 0.40 + 0.10 * Math.cos(a), r = 1 + k * 0.42; return [Math.sin(a) * 0.150 * r, 1.03 - k * len, 0.004 + Math.cos(a) * 0.118 * r]; }, 1); scene.add(this.skirt.mesh);
    this.tails = [0, 1].map((q) => { const n = 17, c = new Cloth(4, n, thin(sc, '0.7'), (i, j) => [(q ? 0.05 : -0.055) + (i / 3 - 0.5) * 0.125, 1.485 - j * 0.02, 0.125 + j * (q ? 0.05 : 0.062)], 1); c.back = true; scene.add(c.mesh); return c; });
  }
  legs(p, L, R2) { const o = this.pose; for (const [s, f] of [['L', p], ['R', p + 0.5]]) { o[I['leg' + s]] = HIP(f); o[I['knee' + s]] = KNEE(f); o[I['ank' + s]] = ANK(f); o[I['toe' + s]] = Math.max(0, Math.sin((f - 0.2) * Math.PI * 2)) * 0.3; o[I['arm' + s]] = ARM(f); o[I['elb' + s]] = ELB(f); o[I['abd' + s]] = 0.24; o[I['tw' + s]] = 0.18; o[I['out' + s]] = 0.03; o[I['wri' + s]] = -0.1; } }
  // st: { mode, t (seconds in mode), speed, lean, trip 0..1, vy, look }
  update(dt, st) {
    const W = this.w, o = this.pose, c = this.cur, on = { run: 0, air: 0, slide: 0, idle: 0, fall: 0 }; on[st.mode] = 1; const kd = 1 - Math.exp(-dt * (st.mode === 'slide' || st.mode === 'air' ? 17 : 13));
    for (const k in on) W[k] += (on[k] - W[k]) * kd; W.trip += ((st.trip || 0) - W.trip) * (1 - Math.exp(-dt * 16)); this.t += dt;
    const sp = st.speed || 0, cad = 1.18 + sp * 0.105; if (st.mode === 'run') { const a = Math.floor(this.phase * 2); this.phase += dt * cad; if (Math.floor(this.phase * 2) !== a) this.step++; } else if (st.mode === 'air') this.phase += dt * cad * 0.12;
    const p = this.phase, S = Math.sin(p * Math.PI * 2 + 0.6), S2 = Math.sin(p * Math.PI * 4); c.fill(0); const add = (w) => { for (let i = 0; i < NP; i++) c[i] += o[i] * w; }; const set = (q) => { o.fill(0); for (const k in q) o[I[k]] = q[k]; };
    let tot = 0; for (const k in on) tot += W[k];
    if (W.run > 0.002) { o.fill(0); this.legs(p); const f = clamp(sp / 18); o[I.px] = -0.15 - f * 0.08; o[I.py] = -0.17 * S; o[I.pz] = 0.05 * S; o[I.sx] = -0.06; o[I.sy] = 0.14 * S; o[I.cy] = 0.22 * S; o[I.cx] = -0.05 + 0.03 * S2; o[I.cz] = -0.04 * S; o[I.nx] = 0.10; o[I.hx] = 0.10 - 0.025 * S2; o[I.hy] = -0.16 * S; add(W.run / tot); }
    if (W.air > 0.002) { const up = clamp((st.vy || 0) / 7, -1, 1), l = this.lead ? 1 : 0, a = l ? 'L' : 'R', b = l ? 'R' : 'L'; set({ px: -0.20 + up * 0.10, py: l ? 0.16 : -0.16, sx: -0.10, cx: 0.02 + up * 0.08, cy: l ? -0.22 : 0.22, nx: 0.06, hx: 0.16 - up * 0.1, ['leg' + a]: 1.20 + up * 0.22, ['knee' + a]: -0.95 - up * 0.5, ['ank' + a]: 0.1, ['leg' + b]: -0.42 - up * 0.24, ['knee' + b]: -0.62 - up * 0.36, ['ank' + b]: -0.5, ['arm' + a]: -0.75, ['abd' + a]: 0.75, ['elb' + a]: 0.85, ['arm' + b]: 1.25 + up * 0.35, ['abd' + b]: 0.55, ['elb' + b]: 0.8, ['wri' + b]: -0.2 }); add(W.air / tot); }
    if (W.slide > 0.002) { const j = Math.sin(this.t * 31) * 0.012; set({ y: 1, px: 0.98 + j, py: 0.24, pz: 0.16, sx: -0.12, cx: -0.18, cy: 0.18, nx: -0.24, hx: -0.34, hy: -0.22, legR: 0.52, kneeR: -0.10, ankR: -0.12, outR: 0.06, legL: 1.12, kneeL: -1.72, ankL: 0.1, outL: 0.28, armL: -0.9, abdL: 0.62, elbL: 0.22, wriL: -0.7, armR: 0.86, abdR: 0.42, elbR: 0.75 }); add(W.slide / tot); }
    if (W.fall > 0.002) { const q = this.t * 11; set({ px: -0.5, cx: 0.3, hx: 0.4, legL: 0.5 + Math.sin(q) * 0.7, legR: 0.3 - Math.sin(q) * 0.7, kneeL: -1.0 + Math.cos(q) * 0.4, kneeR: -1.0 - Math.cos(q) * 0.4, armL: 2.2 + Math.sin(q * 1.1) * 0.6, armR: 2.0 - Math.sin(q * 1.2) * 0.6, abdL: 0.7, abdR: 0.7, elbL: 0.4, elbR: 0.5 }); add(W.fall / tot); }
    if (W.idle > 0.002) { const b = Math.sin(this.t * 1.5), s = Math.sin(this.t * 0.4); set({ pz: 0.045, py: 0.10, px: 0.01, sz: -0.03, sx: -0.03, cx: -0.03 + b * 0.014, cy: -0.12, nx: 0.03, hy: 0.30 + s * 0.22, hx: 0.02 + b * 0.01, hz: 0.03, legL: 0.20, kneeL: -0.24, ankL: 0.05, outL: 0.10, legR: -0.03, kneeR: -0.03, outR: 0.05, ankR: 0.05, armL: 0.10, abdL: 0.17, elbL: 0.32, armR: -0.04 + b * 0.012, abdR: 0.20, elbR: 0.36, twR: 0.2, twL: 0.2, wriL: 0.1, wriR: 0.1 }); add(W.idle / tot); }
    if (W.trip > 0.01) { const q = this.t * 13, k = W.trip; c[I.px] -= 0.42 * k; c[I.cx] -= 0.34 * k; c[I.hx] += 0.45 * k; c[I.pz] += Math.sin(q) * 0.16 * k; c[I.cy] += Math.sin(q * 0.8) * 0.3 * k; for (const [s, g] of [['L', 1], ['R', -1]]) { c[I['arm' + s]] = mix(c[I['arm' + s]], 0.9 + g * Math.sin(q) * 0.9, k * 0.8); c[I['abd' + s]] += (0.75 + g * 0.2 * Math.cos(q)) * k; c[I['elb' + s]] = mix(c[I['elb' + s]], 0.45, k * 0.7); } }
    this.lean += ((st.lean || 0) - this.lean) * (1 - Math.exp(-dt * 14)); this.apply(c, st, dt);
  }
  apply(c, st, dt) {
    const B = this.rig.bones, g = (k) => c[I[k]], lean = this.lean, set = (b, x, y, z) => B[b].rotation.set(x, y, z, 'YXZ'), q1 = this._q1 ||= new THREE.Quaternion(), q2 = this._q2 ||= new THREE.Quaternion(), X = this._x ||= V(1, 0, 0), Z = this._z ||= V(0, 0, 1), Y = this._y ||= V(0, 1, 0), A = this._a ||= V();
    set('hips', g('px'), g('py') - lean * 0.16, g('pz') - lean * 0.30); set('spine', g('sx'), g('sy'), g('sz') + lean * 0.07); set('chest', g('cx'), g('cy') - lean * 0.10, g('cz') + lean * 0.08); set('neck', g('nx'), g('ny'), lean * 0.06); set('head', g('hx'), g('hy') - lean * 0.12, g('hz') + lean * 0.12);
    for (const [s, m] of [['L', -1], ['R', 1]]) {
      set('leg' + s, g('leg' + s), 0, m * g('out' + s)); set('shin' + s, g('knee' + s), 0, 0); set('foot' + s, g('ank' + s), 0, 0); set('toe' + s, g('toe' + s), 0, 0);
      // rest pose points out and down; unwind it, then swing
      const ab = g('abd' + s); q1.setFromAxisAngle(X, g('arm' + s)); q2.setFromAxisAngle(Y, m * g('tw' + s)); q1.multiply(q2); q2.setFromAxisAngle(Z, m * (ab - T)); B['arm' + s].quaternion.copy(q1).multiply(q2);
      A.set(CT, m * ST, 0); B['fore' + s].quaternion.setFromAxisAngle(A, g('elb' + s)); B['hand' + s].quaternion.setFromAxisAngle(A, -g('wri' + s) * 0.6).multiply(q2.setFromAxisAngle(Z, 0));
    }
    // plant the lowest foot: a short flight arc after each push-off
    const r = this.root; r.position.set(st.x, 0, st.z); r.rotation.set(0, -lean * 0.20 + (st.yaw || 0), 0); r.updateMatrixWorld(true); let low = 9; const v = A;
    for (const [i, s] of ['L', 'R'].entries()) { const e = s === 'L' ? -1 : 1; for (const p of [[e * 0.104, -0.002, 0.075], [e * 0.108, -0.002, -0.16]]) { v.set(...p).sub(this.rig.rest['foot' + s]).applyMatrix4(B['foot' + s].matrixWorld); low = Math.min(low, v.y); } this.feet[i].setFromMatrixPosition(B['toe' + s].matrixWorld); }
    const f = (this.phase * 2) % 1, fl = Math.max(0, Math.sin((f - 0.68) / 0.36 * Math.PI)) * (f > 0.68 || f < 0.04 ? 1 : 0) * 0.055 * this.w.run, sl = clamp(g('y')); const foot = -low + fl, seat = 0.205 - 0.94; this.yo = mix(foot, seat, sl); if (this.w.air > 0.02) this.yo = mix(this.yo, -0.03, this.w.air * (1 - sl));
    r.position.y = st.y + this.yo; r.updateMatrixWorld(true);
    this.kick += ((-Math.sin(this.phase * Math.PI * 4) * 0.35 * this.w.run - (st.vy || 0) * 0.05) - this.kick) * Math.min(1, dt * 14); this.bell.rotation.set(this.kick - g('px'), 0, lean * 0.3 - g('pz'));
    this.simCloth(dt, st);
  }
  simCloth(dt, st) {
    const B = this.rig.bones, R = this.rig.rest, W = (b, p, o) => o.copy(p).sub(R[b]).applyMatrix4(B[b].matrixWorld), z0 = st.z, x0 = st.x, sp = st.speed || 0, hs = this.hs ||= { s: [], a: V(), b: V() };
    const caps = []; for (const s of ['L', 'R']) { const h = V().setFromMatrixPosition(B['leg' + s].matrixWorld), k = V().setFromMatrixPosition(B['shin' + s].matrixWorld), f = V().setFromMatrixPosition(B['foot' + s].matrixWorld); caps.push([h, k, 0.104, 0.082], [k, f, 0.082, 0.06]); }
    const hip = V().setFromMatrixPosition(B.hips.matrixWorld), sh = W('chest', V(0, 1.34, 0.03), V()); caps.push([hip, sh, 0.150, 0.165]); W('head', V(0, 1.63, 0.04), hs.a); caps.push([sh, hs.a.clone(), 0.15, 0.125]);
    const gy = st.y > -0.5 ? 0.02 : -99, wind = [st.wx ?? -0.9, 0.1, sp * 0.85 + 1.2 + (st.wz || 0)], sub = Math.max(1, Math.min(3, Math.round(dt * 120)));
    for (let k = 0; k < sub; k++) { this.skirt.step(dt / sub, [wind[0], 0, wind[2] * 0.36], 0.5, caps, gy, x0, z0, (p) => W('hips', p, p)); for (const [i, t] of this.tails.entries()) t.step(dt / sub, wind, 1.25 + i * 0.15, caps, gy, x0, z0, (p) => W('chest', p, p)); }
    this.skirt.finish(x0, z0); for (const t of this.tails) t.finish(x0, z0);
  }
  settle(st) { for (const c of [this.skirt, ...this.tails]) c.reset(); for (let i = 0; i < 40; i++) this.update(1 / 60, st); }
  place(m) { this.root.visible = m; this.skirt.mesh.visible = m; for (const t of this.tails) t.mesh.visible = m; }
}
