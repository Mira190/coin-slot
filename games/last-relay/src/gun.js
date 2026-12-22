// First-person carbine, gloved hands and all of their motion (sway, bob, recoil, aim, reload).
import { THREE, noise, fbm, pbr, lerp3, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';
import { collector } from './parts.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIGHT = V(0, 0.083, -0.03);

export function buildGun() {
  const wear = (base, hi, seed, r0) => pbr({ size: 512, bump: 0.12, height: (u, v) => noise(u, v, 256, seed) * 0.3 + fbm(u, v, 5, 2, seed) * 0.25,
    color: (u, v) => { const s = smooth(0.7, 0.86, fbm(u, v, 9, 6, seed + 2)) * 0.7 + (noise(u, v, 7, seed + 9, 190) > 0.93 ? 0.35 : 0); return lerp3(base.map((c) => c * (0.8 + 0.4 * fbm(u, v, 5, 4, seed))), hi, s); }, rough: (u, v) => r0 + fbm(u, v, 14, 4, seed + 4) * 0.3 });
  const alu = new THREE.MeshStandardMaterial({ ...wear([0.085, 0.09, 0.1], [0.36, 0.35, 0.33], 3, 0.26), metalness: 0.75, roughness: 1 });
  const matte = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, metalness: 0.1, roughness: 0.82 });   // sights are painted flat so lamps do not glare in them
  const poly = new THREE.MeshStandardMaterial({ ...wear([0.27, 0.235, 0.175], [0.4, 0.35, 0.27], 8, 0.5), metalness: 0.02, roughness: 1 });
  const steel = new THREE.MeshStandardMaterial({ ...wear([0.12, 0.12, 0.125], [0.5, 0.48, 0.45], 5, 0.22), metalness: 0.95, roughness: 1 });
  const fabric = pbr({ size: 512, bump: 1.1, height: (u, v) => 0.4 + Math.sin(u * 640) * Math.sin(v * 640) * 0.13 + fbm(u, v, 6, 4) * 0.4, color: (u, v) => { const c = fbm(u, v, 5, 4, 4), d = fbm(u, v, 7, 3, 9); return c > 0.56 ? [0.2, 0.19, 0.13] : d > 0.55 ? [0.1, 0.115, 0.08] : [0.145, 0.15, 0.105]; }, rough: () => 0.95 });
  const sleeve = new THREE.MeshStandardMaterial({ ...fabric, roughness: 1 });
  const glove = new THREE.MeshStandardMaterial({ ...pbr({ size: 256, bump: 1, height: (u, v) => fbm(u, v, 12, 5) * 0.6 + noise(u, v, 90, 3) * 0.2, color: (u, v, h) => lerp3([0.035, 0.036, 0.038], [0.1, 0.1, 0.1], h), rough: (u, v, h) => 0.85 - h * 0.25 }), roughness: 1 });
  const pad = new THREE.MeshStandardMaterial({ color: 0x191a1c, roughness: 0.5 });

  const root = new THREE.Group(), gun = new THREE.Group(); root.add(gun);
  const collect = () => collector(7);

  const c = collect();
  // receiver
  c.box(0.036, 0.042, 0.2, alu, 0, 0.012, -0.01, 0.006); c.box(0.034, 0.036, 0.165, alu, 0, -0.022, 0.0, 0.005); c.box(0.03, 0.05, 0.062, alu, 0, -0.045, -0.052, 0.005);
  c.box(0.004, 0.016, 0.06, steel, 0.0175, 0.014, -0.022, 0.001); c.box(0.006, 0.004, 0.066, alu, 0.0185, 0.003, -0.022, 0.001, 0, 0, 0.25); c.box(0.012, 0.012, 0.02, alu, 0.02, 0.012, 0.032, 0.003); c.cyl(0.006, 0.018, steel, 0.021, 0.016, 0.052, 14);
  c.box(0.046, 0.007, 0.018, alu, 0, 0.03, 0.088, 0.002); c.box(0.003, 0.012, 0.022, alu, -0.0185, -0.01, 0.045, 0.001, 0.5); c.box(0.004, 0.026, 0.012, alu, -0.0185, -0.014, -0.012, 0.0015);
  for (const [y, z] of [[-0.032, 0.066], [-0.03, -0.02], [-0.026, 0.02], [0.0, -0.09]]) c.add(new THREE.CylinderGeometry(0.0036, 0.0036, 0.038, 12), steel, 0, y, z, 0, 0, Math.PI / 2);
  // top rail
  c.box(0.021, 0.006, 0.45, alu, 0, 0.037, -0.145, 0.001); for (let i = 0; i < 44; i++) c.box(0.0215, 0.0045, 0.0052, alu, 0, 0.0418, 0.072 - i * 0.01, 0.0008);
  // handguard with slots
  const hg = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; hg[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.0265, Math.sin(a) * 0.0285); } hg.closePath(); const bore = new THREE.Path(); bore.absarc(0, 0, 0.018, 0, 6.3); hg.holes.push(bore);
  c.add(new THREE.ExtrudeGeometry(hg, { depth: 0.25, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 }), alu, 0, 0.011, -0.365);
  for (let k = 0; k < 6; k++) for (const [x, y, rz] of [[0.0248, 0.011, 0], [-0.0248, 0.011, 0], [0, -0.0155, Math.PI / 2], [0.0178, -0.0085, -0.78], [-0.0178, -0.0085, 0.78]]) { c.box(0.0022, 0.0078, 0.028, pad, x, y, -0.142 - k * 0.038, 0.001, 0, 0, rz); }
  // barrel, gas block, brake
  c.cyl(0.0088, 0.15, steel, 0, 0.011, -0.43); c.box(0.02, 0.026, 0.028, steel, 0, 0.017, -0.392, 0.004); c.cyl(0.0125, 0.062, steel, 0, 0.011, -0.523, 24); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) c.box(0.006, 0.013, 0.0085, pad, s * 0.0112, 0.011, -0.505 - i * 0.0155, 0.001); c.cyl(0.0139, 0.006, steel, 0, 0.011, -0.555, 24); c.cyl(0.0052, 0.004, pad, 0, 0.011, -0.5595, 16);
  // light + laser on the right side of the guard, foregrip
  c.cyl(0.0125, 0.075, alu, 0.041, 0.018, -0.3, 24); c.cyl(0.0158, 0.022, alu, 0.041, 0.018, -0.345, 24); c.box(0.016, 0.014, 0.03, alu, 0.03, 0.018, -0.29, 0.002); for (let i = 0; i < 5; i++) c.cyl(0.0164, 0.0016, pad, 0.041, 0.018, -0.337 - i * 0.004, 24);
  c.box(0.026, 0.058, 0.034, poly, 0, -0.047, -0.29, 0.009, 0.16);
  // pistol grip, guard, trigger
  c.box(0.029, 0.092, 0.042, poly, 0, -0.083, 0.082, 0.01, -0.36); c.box(0.031, 0.014, 0.046, poly, 0, -0.124, 0.098, 0.005, -0.36); for (let i = 0; i < 7; i++) c.box(0.0305, 0.0018, 0.03, pad, 0, -0.06 - i * 0.0085, 0.075 + i * 0.0032, 0.0006, -0.36);
  c.box(0.008, 0.0035, 0.056, alu, 0, -0.07, 0.03, 0.001); c.box(0.008, 0.03, 0.0035, alu, 0, -0.056, 0.0025, 0.001); c.box(0.006, 0.022, 0.006, steel, 0, -0.051, 0.036, 0.002, 0.3);
  // buffer tube + stock
  c.cyl(0.0148, 0.16, alu, 0, 0.006, 0.17, 24); c.box(0.034, 0.05, 0.12, poly, 0, 0.0, 0.21, 0.01); c.box(0.03, 0.082, 0.05, poly, 0, -0.035, 0.248, 0.01, 0.22); c.box(0.036, 0.13, 0.018, pad, 0, -0.022, 0.281, 0.006, 0.06);
  // optic: body, hood, mount, turrets
  c.box(0.03, 0.012, 0.058, matte, 0, 0.049, -0.03, 0.003); c.box(0.036, 0.01, 0.046, matte, 0, 0.0585, -0.03, 0.003);
  for (const s of [-1, 1]) c.box(0.0045, 0.046, 0.04, matte, s * 0.0218, 0.083, -0.034, 0.002); c.box(0.048, 0.0048, 0.044, matte, 0, 0.1062, -0.034, 0.002); c.box(0.012, 0.012, 0.012, steel, 0.026, 0.066, -0.016, 0.003); c.cyl(0.005, 0.012, steel, 0, 0.0585, -0.006, 14);
  // folded front sight
  c.box(0.02, 0.008, 0.028, alu, 0, 0.046, -0.335, 0.002);
  c.done(gun);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.039, 0.042), new THREE.MeshPhysicalMaterial({ color: 0x9fc8d8, transparent: true, opacity: 0.07, roughness: 0.02, clearcoat: 1, envMapIntensity: 1.4, depthWrite: false })); glass.position.set(0, 0.083, -0.04); gun.add(glass);
  const rc = document.createElement('canvas'); rc.width = rc.height = 128; const x = rc.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); x.arc(64, 64, 46, 0, 7); x.stroke(); for (let i = 0; i < 4; i++) { x.save(); x.translate(64, 64); x.rotate(i * Math.PI / 2); x.fillStyle = '#fff'; x.fillRect(-2, 42, 4, 16); x.restore(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 5, 0, 7); x.fill();
  const ret = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.014), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), color: new THREE.Color(6, 0.55, 0.25), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); ret.position.set(0, 0.083, -0.0405); gun.add(ret);

  // bolt and magazine move on their own
  const bolt = new THREE.Group(); { const b = collect(); b.box(0.003, 0.013, 0.05, steel, 0.0185, 0.014, -0.022, 0.001); b.done(bolt); } gun.add(bolt);
  const mag = new THREE.Group(); { const m = collect(); for (let i = 0; i < 9; i++) { const a = i * 0.036; m.box(0.0245, 0.0165, 0.056 , poly, 0, -0.068 - i * 0.0148, -0.052 - Math.pow(i, 1.6) * 0.0011, 0.004, a); if (i > 1) m.box(0.026, 0.0035, 0.04, poly, 0, -0.068 - i * 0.0148, -0.052 - Math.pow(i, 1.6) * 0.0011, 0.001, a); } m.box(0.03, 0.01, 0.064, poly, 0, -0.194, -0.087, 0.003, 0.3); m.done(mag); } gun.add(mag);

  // hands: capsule fingers over a shaped palm, knuckle armour, sleeve and watch strap
  const hand = (side, pose) => {
    const g = new THREE.Group(), h = collect(), cap = (a, b, r, m = glove) => { const d = b.clone().sub(a), l = d.length(), o = new THREE.CapsuleGeometry(r, l, 6, 14); const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); const p = a.clone().add(b).multiplyScalar(0.5); h.add(o, m, p.x, p.y, p.z, q.x, q.y, q.z); };
    pose(cap, h); h.done(g); return g;
  };
  const right = hand(1, (cap, h) => {
    h.box(0.036, 0.082, 0.05, glove, 0.026, -0.078, 0.104, 0.016, -0.36, 0.1); h.box(0.022, 0.06, 0.06, glove, 0.012, -0.068, 0.118, 0.012, -0.36);
    for (let i = 0; i < 3; i++) { const y = -0.071 - i * 0.0205, z = 0.074 + i * 0.0078; cap(V(0.038, y, z + 0.016), V(0.026, y - 0.001, z - 0.02), 0.0103); cap(V(0.026, y - 0.001, z - 0.02), V(-0.004, y - 0.002, z - 0.027), 0.0098); cap(V(-0.004, y - 0.002, z - 0.027), V(-0.0225, y - 0.002, z - 0.006), 0.009); }
    cap(V(0.036, -0.05, 0.084), V(0.0265, -0.047, 0.046), 0.0103); cap(V(0.0265, -0.047, 0.046), V(0.004, -0.051, 0.031), 0.0088);
    cap(V(0.014, -0.036, 0.122), V(-0.02, -0.034, 0.1), 0.0112); cap(V(-0.02, -0.034, 0.1), V(-0.0245, -0.04, 0.066), 0.0098);
    h.box(0.012, 0.055, 0.03, pad, 0.043, -0.076, 0.094, 0.005, -0.36, 0.1); cap(V(0.03, -0.1, 0.13), V(0.062, -0.165, 0.265), 0.0325); cap(V(0.056, -0.15, 0.235), V(0.15, -0.3, 0.6), 0.048, sleeve); h.add(new THREE.TorusGeometry(0.046, 0.0085, 10, 28), sleeve, 0.058, -0.155, 0.245, 0.42, 0.28);
  });
  const left = hand(-1, (cap, h) => {
    h.box(0.05, 0.03, 0.082, glove, -0.012, -0.041, -0.262, 0.013, 0.05, 0, 0.28); h.box(0.026, 0.046, 0.078, glove, -0.034, -0.022, -0.262, 0.012);
    for (let i = 0; i < 4; i++) { const z = -0.232 - i * 0.0205; cap(V(0.004, -0.04, z), V(0.031, -0.026, z - 0.002), 0.0102); cap(V(0.031, -0.026, z - 0.002), V(0.0365, 0.0, z - 0.003), 0.0094); cap(V(0.0365, 0.0, z - 0.003), V(0.0305, 0.018, z - 0.003), 0.0086); }
    cap(V(-0.037, -0.012, -0.235), V(-0.036, 0.018, -0.262), 0.0112); cap(V(-0.036, 0.018, -0.262), V(-0.0285, 0.033, -0.292), 0.0097); h.box(0.01, 0.032, 0.06, pad, -0.047, -0.024, -0.262, 0.004);
    cap(V(-0.03, -0.045, -0.215), V(-0.082, -0.108, -0.085), 0.0315); cap(V(-0.072, -0.097, -0.11), V(-0.21, -0.3, 0.26), 0.047, sleeve); h.add(new THREE.TorusGeometry(0.0445, 0.0085, 10, 28), sleeve, -0.075, -0.1, -0.103, 0.5, -0.36);
  });
  gun.add(right, left);

  // muzzle flash
  const fc = document.createElement('canvas'); fc.width = fc.height = 256; const f = fc.getContext('2d'); f.translate(128, 128); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + Math.random() * 0.2, l = (i % 5 === 0 ? 122 : 40 + Math.random() * 44), g = f.createLinearGradient(0, 0, Math.cos(a) * l, Math.sin(a) * l); g.addColorStop(0, 'rgba(255,240,200,.9)'); g.addColorStop(0.35, 'rgba(255,170,60,.5)'); g.addColorStop(1, 'rgba(255,90,10,0)'); f.fillStyle = g; f.beginPath(); f.moveTo(0, 0); f.quadraticCurveTo(Math.cos(a - 0.16) * l * 0.6, Math.sin(a - 0.16) * l * 0.6, Math.cos(a) * l, Math.sin(a) * l); f.quadraticCurveTo(Math.cos(a + 0.16) * l * 0.6, Math.sin(a + 0.16) * l * 0.6, 0, 0); f.fill(); }
  const fm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), color: new THREE.Color(2.6, 1.7, 0.95), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), flash = new THREE.Group();
  const f1 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), fm), f2 = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.13), fm), f3 = f2.clone(); f2.rotation.y = Math.PI / 2; f2.position.z = -0.09; f3.rotation.set(-Math.PI / 2, 0, Math.PI / 2); f3.position.z = -0.09; flash.add(f1, f2, f3); flash.position.set(0, 0.011, -0.57); flash.visible = false; gun.add(flash);
  root.traverse((o) => { o.frustumCulled = false; if (o.isMesh && o.material.transparent) o.renderOrder = 5; });

  const s = { kick: 0, kv: 0, rise: 0, rv: 0, swx: 0, swy: 0, aim: 0, bob: 0, sprint: 0, reload: -1, flashT: 0, boltT: 0, roll: 0, block: 0 };
  return {
    root, state: s, muzzle: (out) => gun.localToWorld(out.set(0, 0.011, -0.58)), port: (out) => gun.localToWorld(out.set(0.03, 0.016, -0.02)),
    fire() { s.kv += s.aim > 0.5 ? 1.5 : 2.3; s.rv += (s.aim > 0.5 ? 1.4 : 5) * (0.8 + Math.random() * 0.4); s.roll += (Math.random() - 0.5) * 0.05; s.flashT = 0.045; s.boltT = 0.07; flash.rotation.z = Math.random() * 6; flash.scale.setScalar((0.6 + Math.random() * 0.5) * (1 - s.aim * 0.45)); },
    update(dt, t, o) {
      s.aim += ((o.aim && s.reload < 0 ? 1 : 0) - s.aim) * (1 - Math.exp(-dt * 15)); s.sprint += ((o.sprint ? 1 : 0) - s.sprint) * (1 - Math.exp(-dt * 10)); s.block += ((o.block || 0) - s.block) * (1 - Math.exp(-dt * 12));
      s.kv += (-s.kick * 420 - s.kv * 30) * dt; s.kick += s.kv * dt; s.rv += (-s.rise * 320 - s.rv * 24) * dt; s.rise += s.rv * dt; s.roll *= Math.exp(-dt * 12);
      s.swx += (clamp(o.dx * -0.0011, -0.05, 0.05) - s.swx) * (1 - Math.exp(-dt * 12)); s.swy += (clamp(o.dy * -0.0011, -0.05, 0.05) - s.swy) * (1 - Math.exp(-dt * 12));
      s.bob += dt * o.speed * 1.55; const mv = clamp(o.speed / 5), h = 1 - s.aim * 0.9, bx = Math.sin(s.bob) * 0.011 * mv * h, by = -Math.abs(Math.cos(s.bob)) * 0.011 * mv * h + Math.sin(t * 1.5) * 0.0016 * h;
      const k = s.aim * s.aim * (3 - 2 * s.aim), sp = s.sprint * (1 - k);
      let rl = 0, ma = 0, tilt = 0, hx = 0, hy = 0, hz = 0;
      if (s.reload >= 0) { const q = s.reload; rl = smooth(0, 0.14, q) * smooth(1, 0.86, q); tilt = rl; ma = q < 0.3 ? smooth(0.14, 0.3, q) : q < 0.56 ? smooth(0.56, 0.4, q) : 0; const hr = smooth(0.06, 0.16, q) * smooth(0.8, 0.68, q), ch = smooth(0.7, 0.78, q) * smooth(0.93, 0.86, q); hx = hr * 0.012 + ch * 0.0; hy = -hr * 0.12 - ma * 0.2 + ch * 0.02; hz = hr * 0.2 + ch * 0.05 + ma * 0.05; mag.visible = !(q > 0.3 && q < 0.37); }
      else mag.visible = true;
      mag.position.set(0, -ma * 0.22, ma * 0.05); mag.rotation.x = ma * 0.5; left.position.set(hx, hy, hz); left.rotation.z = -rl * 0.12;
      root.position.set(mix(0.118, 0, k) + bx + s.swx * h - sp * 0.03, mix(-0.142, -SIGHT.y, k) + by + s.swy * h - sp * 0.045 - rl * 0.03 - s.block * 0.08, mix(-0.215, -0.2, k) + s.kick * 0.24 * (1 - k * 0.45) + s.block * 0.14);
      root.rotation.set(s.rise * 0.05 * (1 - k * 0.75) + s.swy * 1.2 * h - sp * 0.28 + tilt * 0.2 + s.block * 0.5, s.swx * 1.4 * h + sp * 0.75 - tilt * 0.12 + mix(0.022, 0, k), s.roll * (1 - k * 0.6) + o.strafe * -0.035 * h + tilt * 0.42 + sp * 0.22 + s.swx * 0.8 * h);
      bolt.position.z = s.boltT > 0 ? 0.03 : 0; s.boltT -= dt; s.flashT -= dt; flash.visible = s.flashT > 0; ret.material.opacity = 0.2 + 0.8 * k;
    }
  };
}
