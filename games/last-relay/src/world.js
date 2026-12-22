// The yard: a 40 x 32 m walled loading court after rain, at the end of dusk. Every surface is generated
// here. Solid things register an axis-aligned box in `solids`; bullets, player and pathing all use those.
import { THREE, RoundedBoxGeometry, noise, fbm, cells, pbr, lerp3, brushed, blob, glow, glowTexture, Batch, trs, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Mirror, wet } from '../../../arcade/gfx/mirror.js';

export const HX = 20, HZ = 16;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// metre-scaled box projection so textures never stretch
export function uvBox(g, scale = 0.5, off = 0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax > az ? [z, y] : [x, y]; uv[i * 2] = u * scale + off; uv[i * 2 + 1] = v * scale + off * 0.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

function materials() {
  const streaks = (u, v, s) => smooth(0.52, 0.8, fbm(u, v, 22, 4, s, 2)) * smooth(0.25, 0.7, fbm(u, v, 3, 3, s + 9));
  // board-formed concrete panels, tile = 4 m, joints every 2 m, tie holes
  const panel = (u, v) => { const a = (u * 2) % 1, b = (v * 2) % 1, e = Math.min(a, 1 - a, b, 1 - b); let hole = 9; for (const x of [0.2, 0.8]) for (const y of [0.25, 0.75]) hole = Math.min(hole, Math.hypot(a - x, b - y)); return { e, hole, board: (v * 24) % 1, bi: Math.floor(v * 24) }; };
  const conc = pbr({ size: 1024, bump: 2.1,
    height: (u, v) => { const p = panel(u, v), c = fbm(u, v, 5, 6, 2); return 0.5 + (c - 0.5) * 0.22 + noise(u, v, 200, 5) * 0.03 + (noise(0.5, v, 24, 40) - 0.5) * 0.04 - (1 - smooth(0, 0.07, Math.min(p.board, 1 - p.board))) * 0.03 - (1 - smooth(0.006, 0.014, p.e)) * 0.3 - (1 - smooth(0.02, 0.03, p.hole)) * 0.35 - smooth(0.8, 0.84, noise(u, v, 70, 8)) * 0.12; },
    color: (u, v, h) => { const p = panel(u, v); let c = lerp3([0.27, 0.275, 0.27], [0.5, 0.49, 0.465], smooth(0.3, 0.68, fbm(u, v, 5, 6, 2)) * 0.8 + noise(u, v, 220, 6) * 0.2); c = lerp3(c, [0.1, 0.105, 0.09], streaks(u, v, 14) * 0.42); c = lerp3(c, [0.3, 0.17, 0.08], smooth(0.62, 0.85, fbm(u, v, 30, 3, 25, 2)) * 0.35 * smooth(0.5, 0.7, noise(u, v, 4, 31))); const j = smooth(0.004, 0.016, p.e) * smooth(0.016, 0.03, p.hole); return c.map((x) => x * mix(0.3, 1, j)); },
    rough: (u, v) => 0.92 - streaks(u, v, 14) * 0.4 });
  const asphalt = pbr({ size: 1024, bump: 0.8,
    height: (u, v) => { const c = cells(u, v, 230, 3); let h = clamp(1 - c.d1 * 1.25) * 0.09 * (0.2 + c.id) + noise(u, v, 512, 4) * 0.09 + fbm(u, v, 7, 4, 7) * 0.5; const cr = cells(u, v, 5, 21); h -= (1 - smooth(0.003, 0.02, cr.edge + (noise(u, v, 40, 3) - 0.5) * 0.03)) * 0.22; return h; },
    color: (u, v, h) => { const c = cells(u, v, 230, 3), cr = cells(u, v, 5, 21); let k = lerp3([0.075, 0.077, 0.08], [0.27, 0.26, 0.245], c.id * c.id * 0.5 + fbm(u, v, 5, 5, 9) * 0.35); k = lerp3(k, [0.035, 0.035, 0.04], smooth(0.58, 0.78, fbm(u, v, 3, 4, 33)) * 0.65); return lerp3([0.025, 0.025, 0.028], k, smooth(0.002, 0.018, cr.edge + (noise(u, v, 40, 3) - 0.5) * 0.03)); },
    rough: (u, v) => 0.82 - fbm(u, v, 4, 4, 9) * 0.2 });
  const painted = (base, seed, rust = 0.5) => {
    const chip = (u, v) => smooth(0.66 - rust * 0.12, 0.72 - rust * 0.1, fbm(u, v, 7, 6, seed)), t = pbr({ size: 512, bump: 1.1,
      height: (u, v) => 0.5 - chip(u, v) * 0.14 + noise(u, v, 128, seed) * 0.03 + fbm(u, v, 4, 3, seed + 3) * 0.1,
      color: (u, v) => { const k = chip(u, v); let c = base.map((x) => x * (0.75 + 0.45 * fbm(u, v, 5, 5, seed + 5))); c = lerp3(c, [0.06, 0.05, 0.045], streaks(u, v, seed + 6) * 0.6); return lerp3(c, lerp3([0.17, 0.07, 0.03], [0.38, 0.17, 0.07], noise(u, v, 90, seed + 8)), k); },
      rough: (u, v) => 0.42 + chip(u, v) * 0.45 + noise(u, v, 30, seed) * 0.12 });
    return new THREE.MeshStandardMaterial({ ...t, roughness: 1, metalness: 0.25 });
  };
  const S = (t, o) => new THREE.MeshStandardMaterial({ ...t, roughness: 1, ...o });
  return {
    concrete: S(conc), asphalt: S(asphalt, { envMapIntensity: 1 }),
    barrier: S(conc, { color: 0xc9c5ba }), red: painted([0.43, 0.095, 0.06], 1), blue: painted([0.08, 0.17, 0.27], 2), grey: painted([0.3, 0.32, 0.32], 3, 0.35), yellow: painted([0.62, 0.4, 0.05], 4, 0.45), olive: painted([0.17, 0.19, 0.12], 6, 0.3), rust: painted([0.25, 0.14, 0.08], 5, 1.15),
    steel: brushed({ color: 0x70747a, rough: 0.42 }), dark: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.55, metalness: 0.4 }), rubber: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.82 }),
    wood: S(pbr({ size: 512, bump: 1.2, height: (u, v) => fbm(u, v, 26, 3, 3, 2) * 0.6 + noise(u, v, 128, 8, 8) * 0.2, color: (u, v, h) => lerp3([0.16, 0.12, 0.085], [0.42, 0.33, 0.235], h), rough: () => 0.86 })),
    canvas: S(pbr({ size: 256, bump: 1.6, height: (u, v) => (Math.sin(u * 402) * Math.sin(v * 402)) * 0.14 + 0.4 + fbm(u, v, 5, 4) * 0.4, color: (u, v, h) => lerp3([0.14, 0.125, 0.085], [0.34, 0.31, 0.22], fbm(u, v, 4, 5, 3)), rough: () => 0.95 })),
    glassDark: new THREE.MeshPhysicalMaterial({ color: 0x0a0e12, roughness: 0.08, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.6 })
  };
}

export function skyMaterial() {
  return new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: { value: 0 }, bolt: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float time, bolt;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      float f(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main(){ vec3 v = normalize(d); float y = max(v.y, 0.0);
        vec2 p = v.xz / (y + 0.16) * 1.15 + time * 0.006; float w = f(p + 2.2 * f(p * 0.7 + 3.1)), c = smoothstep(0.32, 0.78, w);
        float az = max(0.0, dot(normalize(v.xz + 1e-5), normalize(vec2(-0.55, -0.84))));
        vec3 hz = mix(vec3(0.12, 0.15, 0.2), vec3(1.15, 0.5, 0.2), pow(az, 5.0));
        vec3 sky = mix(hz, vec3(0.07, 0.105, 0.17), smoothstep(0.0, 0.42, y));
        vec3 cl = mix(vec3(0.035, 0.045, 0.062), vec3(0.17, 0.19, 0.225), smoothstep(0.3, 0.75, w)) + vec3(0.75, 0.28, 0.1) * pow(az, 4.0) * exp(-y * 5.0) * (1.0 - c) * 1.3;
        vec3 o = mix(sky, cl, 0.35 + 0.6 * smoothstep(0.0, 0.3, y) * (0.5 + 0.5 * c)) + vec3(0.5, 0.6, 0.9) * bolt * smoothstep(0.35, 0.7, w);
        if (v.y < 0.0) o = mix(o, vec3(0.03, 0.033, 0.038), 1.0 - smoothstep(-0.03, 0.0, v.y));
        gl_FragColor = vec4(o, 1.0); }` });
}

export function buildWorld(stage) {
  const { scene, renderer } = stage, r = rng(77), M = materials(), solids = [], bins = new Map(), lamps = [];
  const put = (geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { const g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V(1, 1, 1))); if (!bins.has(mat)) bins.set(mat, []); bins.get(mat).push(g); };
  const box = (w, h, d, mat, x, y, z, o = {}) => { const g = o.sharp ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, Math.min(o.rad ?? 0.025, w / 2.1, h / 2.1, d / 2.1)); uvBox(g, o.uv ?? 0.25, r()); put(g, mat, x, y + h / 2, z, o.ry || 0, o.rx || 0, o.rz || 0); if (o.solid) solid(x, y, z, w, h, d, o.ry || 0); };
  const solid = (x, y, z, w, h, d, ry = 0) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), W = w * c + d * s, D = w * s + d * c; solids.push({ x0: x - W / 2, x1: x + W / 2, y0: y, y1: y + h, z0: z - D / 2, z1: z + D / 2 }); };
  const cyl = (ra, h, mat, x, y, z, o = {}) => { const g = new THREE.CylinderGeometry(o.rt ?? ra, ra, h, o.seg ?? 20, 1); put(g, mat, x, y + (o.rx || o.rz ? 0 : h / 2), z, o.ry || 0, o.rx || 0, o.rz || 0); if (o.solid) solid(x, y, z, ra * 2, h, ra * 2); };
  const pipe = (pts, ra, mat, k = 0.12) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', k), pts.length * 10, ra, 10), mat);

  // ---- ground ----
  const g = uvBox(new THREE.PlaneGeometry(HX * 2 + 40, HZ * 2 + 40).rotateX(-Math.PI / 2), 0.25), mirror = new Mirror(stage, { y: 0, scale: 0.5 });
  const pd = new Uint8Array(512 * 512 * 4); for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const u = x / 512, v = y / 512, i = (y * 512 + x) * 4, k = smooth(0.49, 0.6, fbm(u, v, 5, 6, 61)); pd[i] = k * 255; pd[i + 1] = fbm(u, v, 9, 4, 71) * 255; pd[i + 3] = 255; }
  const pt = new THREE.DataTexture(pd, 512, 512); pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.magFilter = THREE.LinearFilter; pt.minFilter = THREE.LinearMipmapLinearFilter; pt.generateMipmaps = true; pt.needsUpdate = true;
  wet(M.asphalt, mirror, { uniforms: { tPuddle: { value: pt } }, decl: `uniform sampler2D tPuddle;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5); }
      vec2 drops(vec2 p, float t){ vec2 id = floor(p), s = vec2(0.0); for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = id + vec2(i, j), o = h2(c); float ph = fract(t + o.x * 7.0); vec2 d = p - c - 0.2 - 0.6 * o; float l = length(d), w = l - ph * 0.9; s += normalize(d + 1e-4) * sin(w * 38.0) * exp(-abs(w) * 16.0) * (1.0 - ph); } return s; }`,
    mask: 'vec4 t = texture2D(tPuddle, wp / 26.0); return clamp(0.32 + t.g * 0.3 + t.r, 0.0, 1.0) * (0.55 + 0.45 * step(0.5, t.r)) ;',
    ripple: 'float p = texture2D(tPuddle, wp / 26.0).r; return (drops(wp * 2.2, mTime * 0.9) + drops(wp * 3.7 + 5.0, mTime * 1.2)) * 0.1 * p;', darken: 0.42, distort: 0.05, blur: 6, f0: 0.075 });
  const ground = new THREE.Mesh(g, M.asphalt); ground.receiveShadow = true; scene.add(ground); mirror.hide.push(ground);
  // faded markings
  const mk = document.createElement('canvas'); mk.width = mk.height = 512; const c = mk.getContext('2d'); c.fillStyle = '#d8b13a'; for (let i = -8; i < 16; i++) { c.save(); c.translate(i * 64, 0); c.transform(1, 0, -1, 1, 0, 0); c.fillRect(0, 0, 30, 512); c.restore(); }
  c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5200; i++) { c.globalAlpha = Math.random() * 0.8; c.fillRect(Math.random() * 512, Math.random() * 512, Math.random() * 14, Math.random() * 6); }
  const mt = new THREE.CanvasTexture(mk); mt.colorSpace = THREE.SRGBColorSpace; mt.wrapS = THREE.RepeatWrapping; mt.repeat.set(5, 0.5); mt.anisotropy = 8;
  const line = (w, d, x, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mt, transparent: true, opacity: 0.55, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, 0.006, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
  line(12, 0.5, -11, -13.6); line(12, 0.5, -11, -9.8); line(9, 0.4, 5.5, 13.2);

  // ---- perimeter buildings ----
  const wall = (x, z, w, d, h) => { box(w, h, d, M.concrete, x, 0, z, { solid: true, uv: 0.25, rad: 0.05 }); };
  wall(0, -HZ - 3, 48, 6, 9.5); wall(HX + 3, 0, 6, 32, 12.5); wall(-HX - 3, 4, 6, 24, 7.6);
  wall(-13.5, HZ + 0.4, 15, 0.8, 4.2); wall(13, HZ + 0.4, 16, 0.8, 4.2); wall(-HX - 3, -12, 6, 8, 11);
  for (const [x, z, w, d, h] of [[0, -HZ + 0.12, 40, 0.45, 9.9], [HX - 0.1, 0, 0.45, 32, 12.9], [-HX + 0.1, 4, 0.45, 24, 7.95]]) { box(w, 0.5, d, M.concrete, x, h - 0.45, z, { uv: 0.25 }); box(w, 0.35, d + 0.1, M.concrete, x, 0, z, { uv: 0.25 }); }
  // north façade: pilasters, dock doors, windows
  for (let i = 0; i < 9; i++) { const x = -20 + i * 5; box(0.65, 9.3, 0.5, M.concrete, x, 0, -HZ + 0.15, { solid: true, uv: 0.25 }); }
  const shutter = (x, z, w, h, mat, ry) => { const n = Math.floor(h / 0.14), s = Math.sin(ry), k = Math.cos(ry); for (let i = 0; i < n; i++) { const g = new THREE.CylinderGeometry(0.075, 0.075, w, 8, 1, false); uvBox(g, 0.3, 0.1); put(g, mat, x, 0.08 + i * 0.14, z, ry, 0, Math.PI / 2); } box(w + 0.35, 0.3, 0.3, M.dark, x, h, z, { ry }); for (const e of [-1, 1]) box(0.16, h, 0.24, M.steel, x + k * e * (w / 2 + 0.08), 0, z - s * e * (w / 2 + 0.08), { ry }); };
  shutter(-12.5, -HZ + 0.1, 3.8, 3.7, M.grey, 0); shutter(-7.5, -HZ + 0.1, 3.8, 3.7, M.rust, 0); shutter(7.5, -HZ + 0.1, 3.8, 3.7, M.grey, 0); shutter(HX - 0.1, -6, 4.4, 4, M.blue, Math.PI / 2);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb45e).multiplyScalar(1.7) }), cold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fc4ff).multiplyScalar(0.7) });
  const win = (x, y, z, ry, m) => { box(2.1, 1.35, 0.12, M.dark, x, y, z, { ry }); const s = Math.sin(ry), k = Math.cos(ry); for (let i = -1; i <= 1; i++) box(0.58, 1.1, 0.03, m === lit && i === 1 ? M.glassDark : m, x + k * i * 0.66 + s * 0.065, y + 0.12, z - s * i * 0.66 + k * 0.065, { ry, sharp: true }); box(2.4, 0.12, 0.35, M.concrete, x + s * 0.08, y - 0.13, z + k * 0.08, { ry }); };
  for (let i = 0; i < 8; i++) win(-17.5 + i * 5, 5.9, -HZ + 0.03, 0, [M.glassDark, lit, M.glassDark, M.glassDark, cold, M.glassDark, lit, M.glassDark][i]);
  for (let i = 0; i < 6; i++) for (const y of [5.6, 9]) win(HX - 0.03, y, -12.5 + i * 5, -Math.PI / 2, (i * 3 + y) % 7 < 1.2 ? lit : i === 4 && y < 6 ? cold : M.glassDark);
  // pipes, conduits, vents, ladders
  for (const [y, ra, m] of [[4.7, 0.11, M.rust], [4.98, 0.07, M.steel], [8.1, 0.14, M.grey]]) pipe([[-20, y, -HZ + 0.62], [-6, y, -HZ + 0.62], [6, y, -HZ + 0.62], [19.4, y, -HZ + 0.62]], ra, m);
  for (const x of [-15, 0.6, 10.6, 15.4]) { pipe([[x, 0, -HZ + 0.62], [x, 4, -HZ + 0.62], [x, 8.9, -HZ + 0.62]], 0.08, M.rust); for (let y = 1; y < 9; y += 2) box(0.26, 0.08, 0.3, M.dark, x, y, -HZ + 0.52); }
  for (const z of [-11, 1.5, 9.3]) pipe([[HX - 0.55, 0, z], [HX - 0.55, 6, z], [HX - 0.55, 12, z]], 0.1, M.grey);
  for (const [x, y, z, ry] of [[-2.2, 2.6, -HZ + 0.75, 0], [12.9, 6.9, -HZ + 0.7, 0], [HX - 0.7, 3, 5.2, Math.PI / 2]]) { box(1.3, 1, 0.75, M.grey, x, y, z, { ry }); for (let i = 0; i < 7; i++) box(1.05, 0.03, 0.05, M.dark, x + Math.sin(ry) * -0.39, y + 0.18 + i * 0.1, z + Math.cos(ry) * 0.39, { ry }); }
  // exterior stair landing + door on the west side
  box(3.2, 1.05, 4.4, M.concrete, -HX + 1.7, 0, 7, { solid: true }); for (let i = 0; i < 4; i++) box(1.5, 0.21 * (4 - i), 0.32, M.concrete, -HX + 1.4, 0, 4.64 - i * 0.32, { solid: true }); box(0.12, 2.3, 1.15, M.olive, -HX + 0.12, 1.05, 7);
  for (const z of [4.9, 7, 9.1]) cyl(0.03, 1.05, M.yellow, -HX + 3.2, 1.05, z); for (const y of [1.55, 2.08]) pipe([[-HX + 3.2, y, 4.9], [-HX + 3.2, y, 7], [-HX + 3.2, y, 9.1]], 0.028, M.yellow);
  // gate at the south
  for (let i = 0; i < 27; i++) cyl(0.022, 3.6, M.steel, -5.5 + i * 0.4, 0, HZ + 0.4, { seg: 6 }); for (const y of [0.2, 1.8, 3.5]) box(10.8, 0.09, 0.07, M.steel, -0.3, y, HZ + 0.4); solid(-0.3, 0, HZ + 0.6, 11, 6, 0.8);
  for (let s = 0; s < 2; s++) { const pts = [], x0 = s ? 5 : -21, L = 16; for (let i = 0; i <= 260; i++) { const a = i / 260 * Math.PI * 2 * 21; pts.push(V(x0 + i / 260 * L, 4.5 + Math.sin(a) * 0.26, HZ + 0.4 + Math.cos(a) * 0.26)); } put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.011, 4), M.steel); }

  // ---- cover ----
  const container = (x, y, z, ry, m, open) => {
    const L = 6.06, W = 2.44, H = 2.6, k = Math.cos(ry), s = Math.sin(ry), at = (a, b) => [x + a * k + b * s, z - a * s + b * k];
    const shape = new THREE.Shape(); let first = true; const N = 22; for (let i = 0; i <= N; i++) { const a = -L / 2 + 0.12 + i / N * (L - 0.24), o = i % 2 ? 0.075 : 0; for (const [dx, dz] of [[-0.05, o], [0.05, o]]) { const q = [a + dx, dz]; first ? shape.moveTo(...q) : shape.lineTo(...q); first = false; } } shape.lineTo(L / 2 - 0.1, -0.03); shape.lineTo(-L / 2 + 0.1, -0.03);
    const cg = uvBox(new THREE.ExtrudeGeometry(shape, { depth: H - 0.24, bevelEnabled: false }).rotateX(-Math.PI / 2), 0.25, r());
    for (const e of [1, -1]) { const [px, pz] = at(0, e * (W / 2 - 0.09)); put(cg, m, px, y + 0.12, pz, ry + (e > 0 ? Math.PI : 0)); }
    const R2 = [[0, -W / 2, L, 0.13], [0, W / 2, L, 0.13]]; for (const [a, b, w, d] of R2) for (const h of [0, H - 0.13]) { const [px, pz] = at(a, b); box(w, 0.13, d, m, px, y + h, pz, { ry }); }
    for (const a of [-L / 2, L / 2]) { for (const h of [0, H - 0.13]) { const [px, pz] = at(a, 0); box(0.13, 0.13, W, m, px, y + h, pz, { ry }); } for (const b of [-W / 2, W / 2]) { const [px, pz] = at(a, b); box(0.15, H, 0.15, m, px, y, pz, { ry }); for (const h of [-0.01, H - 0.14]) box(0.19, 0.15, 0.19, M.dark, px, y + h, pz, { ry }); } }
    { const [px, pz] = at(0, 0); box(L - 0.1, 0.06, W - 0.1, m, px, y + H - 0.08, pz, { ry }); }
    for (const e of [-1, 1]) { const [px, pz] = at(-L / 2 + 0.04, 0); if (e < 0) box(0.05, H - 0.25, W - 0.2, m, px, y + 0.12, pz, { ry }); else { const [qx, qz] = at(L / 2 - 0.03, 0); box(0.05, H - 0.25, W - 0.2, m, qx, y + 0.12, qz, { ry }); for (const b of [-0.85, -0.3, 0.3, 0.85]) { const [bx, bz] = at(L / 2 + 0.04, b); cyl(0.022, H - 0.3, M.steel, bx, y + 0.15, bz, { seg: 8 }); const [hx, hz] = at(L / 2 + 0.07, b + 0.12); box(0.03, 0.04, 0.32, M.steel, hx, y + 1.1, hz, { ry }); } } }
    solid(x, y, z, L, H, W, ry);
  };
  container(11.2, 0, -8.6, 0, M.red); container(12, 2.6, -8.5, 0.06, M.blue); container(-9.4, 0, 9.6, Math.PI / 2, M.blue); container(-3.8, 0, -11.2, 0, M.yellow);
  const jersey = (x, z, ry = 0) => { const s = new THREE.Shape([[-0.32, 0], [0.32, 0], [0.32, 0.1], [0.14, 0.38], [0.09, 0.9], [-0.09, 0.9], [-0.14, 0.38], [-0.32, 0.1]].map((p) => new THREE.Vector2(...p))); const g = new THREE.ExtrudeGeometry(s, { depth: 1.9, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }); g.translate(0, 0, -0.95); uvBox(g, 0.4, r()); put(g, M.barrier, x, 0, z, ry + Math.PI / 2); solid(x, 0, z, 1.95, 0.92, 0.6, ry); };
  jersey(4.6, 4.4); jersey(6.7, 4.55, 0.06); jersey(-5, 3.2, Math.PI / 2); jersey(-4.9, 5.25, Math.PI / 2 + 0.05); jersey(3.6, -5.6, Math.PI / 2); jersey(-12.6, -3.4); jersey(-14.7, -3.3, -0.04); jersey(14.2, 9.4, Math.PI / 2);
  const bag = blob(0.5, 4); { const p = bag.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, Math.sign(p.getX(i)) * Math.pow(Math.abs(p.getX(i) * 2), 0.6) * 0.3, p.getY(i) * 0.24 - Math.cos(p.getX(i) * 6) * 0.01, Math.sign(p.getZ(i)) * Math.pow(Math.abs(p.getZ(i) * 2), 0.75) * 0.17); bag.computeVertexNormals(); }
  const bags = (x, z, n, rows, ry) => { const k = Math.cos(ry), s = Math.sin(ry); for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j > 1 ? 1 : 0); i++) { const a = (i - (n - 1) / 2) * 0.57 + (j % 2) * 0.27; put(uvBox(bag.clone(), 1.6, r()), M.canvas, x + a * k + (r() - 0.5) * 0.05, 0.11 + j * 0.195, z - a * s + (r() - 0.5) * 0.05, ry + (r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.07); } solid(x, 0, z, n * 0.57, rows * 0.2, 0.42, ry); };
  bags(1.6, 8.2, 6, 5, 0); bags(-1.7, 7.4, 4, 4, 0.5); bags(9.3, 0.6, 5, 5, Math.PI / 2);
  const crate = (x, y, z, s, ry) => { box(s, s, s, M.wood, x, y, z, { ry, solid: true, uv: 0.8 }); for (const e of [-1, 1]) { for (const h of [0.02, s - 0.12]) { const k = Math.cos(ry), q = Math.sin(ry); box(s + 0.05, 0.1, 0.05, M.wood, x + q * e * s / 2, y + h, z + k * e * s / 2, { ry, uv: 0.9 }); box(0.05, 0.1, s + 0.05, M.wood, x + k * e * s / 2, y + h, z - q * e * s / 2, { ry, uv: 0.9 }); } } };
  crate(15.6, 0, 2.7, 1.15, 0.1); crate(16.9, 0, 3.2, 1.15, -0.2); crate(16.1, 1.15, 2.95, 0.9, 0.35); crate(-15.8, 0, 13, 1.2, 0.3); crate(5.2, 0, -13.8, 1.1, 0.15); crate(-6.6, 0, -7.9, 0.95, 0.5);
  const drum = (x, z, m, tip) => { if (tip) { cyl(0.29, 0.88, m, x, 0.3, z, { rx: Math.PI / 2, ry: tip, seg: 28 }); solid(x, 0, z, 0.8, 0.6, 0.8); return; } cyl(0.29, 0.88, m, x, 0, z, { solid: true, seg: 28 }); for (const y of [0.02, 0.29, 0.58, 0.85]) put(new THREE.TorusGeometry(0.292, 0.014, 6, 28).rotateX(Math.PI / 2), m, x, y, z); cyl(0.03, 0.03, M.steel, x + 0.16, 0.88, z); };
  drum(7.9, -5.6, M.blue); drum(8.55, -5.9, M.rust); drum(8.2, -6.4, M.red); drum(-17.4, -6.6, M.rust); drum(-16.8, -6.1, M.yellow); drum(-14.3, 11.6, M.blue, 0.7); drum(18.6, 12.6, M.red); drum(18.7, 11.8, M.olive);
  for (let i = 0; i < 3; i++) { const y = i * 0.15; for (let k = -3; k <= 3; k++) box(1.2, 0.025, 0.12, M.wood, 17.2, y + 0.12, -12.2 + k * 0.165, { uv: 0.9 }); for (const e of [-0.5, 0, 0.5]) box(0.1, 0.11, 1.15, M.wood, 17.2 + e, y, -12.2); } solid(17.2, 0, -12.2, 1.25, 0.48, 1.2);
  { const t = new THREE.TorusGeometry(0.33, 0.13, 14, 32); for (const [x, y, z, rx] of [[-17.9, 0.13, -1.4, Math.PI / 2], [-17.8, 0.38, -1.35, Math.PI / 2], [-17.95, 0.63, -1.45, Math.PI / 2], [-17, 0.44, -0.6, 0.25]]) put(t, M.rubber, x, y, z, 0.4, rx); solid(-17.8, 0, -1.4, 1, 0.75, 1); }

  // ---- relay mast on a generator trailer: the thing you are defending ----
  const relay = { x: 0, z: 0 };
  box(3, 0.22, 1.8, M.olive, 0, 0.42, 0); box(1.5, 1.05, 1.5, M.olive, -0.65, 0.64, 0, { rad: 0.05 }); box(0.95, 0.75, 1.4, M.grey, 0.85, 0.64, 0, { rad: 0.05 }); solid(0, 0, 0, 3, 1.7, 1.8);
  for (let i = 0; i < 9; i++) { box(1.1, 0.03, 0.05, M.dark, -0.65, 0.82 + i * 0.085, 0.76); box(1.1, 0.03, 0.05, M.dark, -0.65, 0.82 + i * 0.085, -0.76); }
  for (const e of [-1, 1]) { put(new THREE.TorusGeometry(0.27, 0.12, 14, 30), M.rubber, 0.2, 0.39, e * 0.98); cyl(0.17, 0.12, M.steel, 0.2, 0.39, e * 1, { rx: Math.PI / 2 }); for (const a of [-1.35, 1.35]) { cyl(0.035, 0.5, M.steel, a, 0, e * 1.02); box(0.3, 0.03, 0.3, M.steel, a, 0, e * 1.02); } }
  cyl(0.09, 0.8, M.rust, -1.05, 1.69, -0.4, { seg: 12 }); pipe([[1.9, 0.5, 0], [2.3, 0.4, 0], [2.7, 0.06, 0.2]], 0.045, M.steel);
  const legs = [[-0.22, -0.2], [0.22, -0.2], [0, 0.24]]; for (const [a, b] of legs) cyl(0.028, 7.2, M.steel, 0.85 + a, 1.38, b, { seg: 8 });
  for (let y = 1.6; y < 8.4; y += 0.5) for (let i = 0; i < 3; i++) { const p = legs[i], q = legs[(i + 1) % 3]; pipe([[0.85 + p[0], y, p[1]], [0.85 + (p[0] + q[0]) / 2, y + 0.25, (p[1] + q[1]) / 2], [0.85 + q[0], y + 0.5, q[1]]], 0.011, M.steel); }
  for (const a of [0.4, 2.5, 4.6]) { const x = 0.85 + Math.cos(a) * 0.4, z = Math.sin(a) * 0.4; box(0.16, 1.3, 0.24, M.barrier, x, 7, z, { ry: -a }); } { const d = new THREE.SphereGeometry(0.62, 28, 12, 0, Math.PI * 2, 0, 0.95); const m = new THREE.Mesh(d, new THREE.MeshStandardMaterial({ color: 0x9fa3a4, side: THREE.DoubleSide, roughness: 0.5 })); m.position.set(0.85, 6.1, 1); m.rotation.x = -Math.PI / 2 - 0.35; m.castShadow = true; scene.add(m); }
  for (const [x, z] of [[-6, -4.4], [8, -4], [1.5, 6.6]]) { pipe([[0.85, 7.6, 0], [(0.85 + x) / 2, 3.7, z / 2], [x, 0.05, z]], 0.009, M.dark); box(0.3, 0.1, 0.3, M.steel, x, 0, z); }
  pipe([[-1.5, 0.5, 0.5], [-2.3, 0.05, 1.3], [-4, 0.04, 0.6], [-7, 0.04, 1.8], [-11, 0.04, -0.4], [-16, 0.04, 0.8], [-20, 0.05, 0.4]], 0.032, M.rubber, 0.6); pipe([[-1.5, 0.5, 0.3], [-2.6, 0.05, 1], [-5, 0.04, 1.1], [-8, 0.04, 1], [-12, 0.04, 0.4], [-20, 0.05, 0]], 0.025, M.rubber, 0.6);
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 320; const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.39), new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color(1.8, 1.8, 1.8) })); screen.position.set(0.85, 1.17, 0.735); screen.rotation.x = -0.1; scene.add(screen); box(0.72, 0.48, 0.05, M.dark, 0.85, 0.93, 0.7);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff3322 })); beacon.position.set(0.85, 8.7, 0); scene.add(beacon); const bg = glow(0xff3018, 2.4, 1); bg.position.copy(beacon.position); scene.add(bg);

  // ---- floodlights with volumetric cones ----
  const coneMat = (color, power) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color).multiplyScalar(power) }, time: { value: 0 } },
    vertexShader: 'varying float k; varying vec3 n, e, w; void main(){ k = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); w = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float k; varying vec3 n, e, w; uniform vec3 c; uniform float time; float h(vec3 p){ return 0.5 + 0.25 * (sin(p.x * 1.7 + time * 0.5) * sin(p.y * 1.3 - time * 0.3) + sin(p.z * 1.9 + p.x * 0.8 + time * 0.4)); } void main(){ float r = pow(abs(dot(normalize(n), normalize(e))), 2.6); gl_FragColor = vec4(c * r * pow(clamp(k, 0.0, 1.0), 1.7) * h(w), 1.0); }' });
  const flood = (x, h, z, tx, tz, color, power, shadow) => {
    cyl(0.075, h, M.grey, x, 0, z, { seg: 12, rt: 0.055 }); box(0.4, 0.3, 0.4, M.concrete, x, 0, z, { solid: true }); const dir = V(tx - x, -h, tz - z), ry = Math.atan2(dir.x, dir.z); box(1.1, 0.06, 0.08, M.dark, x, h, z, { ry });
    for (const e of [-0.32, 0.32]) { const px = x + Math.cos(ry) * e, pz = z - Math.sin(ry) * e; box(0.46, 0.34, 0.2, M.dark, px, h - 0.12, pz, { ry, rx: 0.6 }); const l = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.26), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(14) })); l.position.set(px, h + 0.04, pz).addScaledVector(V(dir.x, -h * 0.9, dir.z).normalize(), 0.13); l.lookAt(px + dir.x, h - h, pz + dir.z); l.userData.noAO = true; scene.add(l); }
    const s = new THREE.SpotLight(color, power, 44, 0.62, 0.65, 1.7); s.position.set(x, h, z); s.target.position.set(tx, 0, tz); if (shadow) { s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.radius = 3; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.04; s.shadow.camera.near = 0.6; } scene.add(s, s.target);
    const L = 13, cg = new THREE.CylinderGeometry(0.22, L * 0.62, L, 40, 1, true); cg.translate(0, -L / 2, 0); const cm = new THREE.Mesh(cg, coneMat(color, 0.17)); cm.position.set(x, h, z); cm.quaternion.setFromUnitVectors(V(0, -1, 0), dir.clone().normalize()); cm.userData.noAO = true; scene.add(cm);
    const gl = glow(color, 3.6, 0.9); gl.position.set(x, h, z).addScaledVector(dir.clone().normalize(), 0.3); scene.add(gl); lamps.push({ s, cone: cm, base: power, glow: gl });
  };
  flood(-18.4, 7, -14.2, -8, -4, 0xffc58a, 620, true); flood(17.8, 7.4, 14, 7, 4.5, 0xffb873, 640, true); flood(5.6, 5.6, -15.1, 3, -8, 0xcfe2ff, 210, false);
  for (const [x, z, ry] of [[-10, -HZ + 0.35, 0], [15, -HZ + 0.35, 0]]) { box(0.5, 0.16, 0.35, M.dark, x, 4.15, z, { ry }); const l = new THREE.PointLight(0xffa455, 34, 11, 1.9); l.position.set(x, 3.9, z + 0.5); scene.add(l); const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb068).multiplyScalar(9) })); b.position.set(x, 4.08, z + 0.1); scene.add(b); const g2 = glow(0xff9a48, 2.2, 0.9); g2.position.copy(b.position).setZ(z + 0.3); scene.add(g2); }

  // ---- litter, weeds, distant city ----
  const chips = new Batch(new THREE.TetrahedronGeometry(1), M.barrier, 900); const col = new THREE.Color();
  for (let i = 0; i < 850; i++) { const e = r() < 0.65, sx = r() < 0.5 ? -1 : 1; const x = e && r() < 0.5 ? sx * (HX - 0.4 - r() ** 2 * 1.6) : (r() - 0.5) * 2 * HX, z = e ? (r() < 0.6 ? -HZ + 0.5 + r() ** 2 * 1.5 : HZ - 0.2 - r() ** 2 * 1.5) : (r() - 0.5) * 2 * HZ, s = 0.012 + r() ** 3 * 0.09; chips.add(trs(x, s * 0.4, z, r() * 6, r() * 6, r() * 6, s, s * 0.7, s), col.setScalar(0.35 + r() * 0.6)); } chips.end(); scene.add(chips);
  const bl = new THREE.PlaneGeometry(0.03, 0.5, 1, 3); bl.translate(0, 0.25, 0); { const p = bl.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) * 2; p.setX(i, p.getX(i) * (1 - y * 0.9)); p.setZ(i, y * y * 0.18); } bl.computeVertexNormals(); }
  const weeds = new Batch(bl, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), 1600); for (let i = 0; i < 95; i++) { const q = r(), x = q < 0.4 ? (r() - 0.5) * 38 : (r() < 0.5 ? -1 : 1) * (HX - 0.3 - r() * 0.3), z = q < 0.4 ? (r() < 0.5 ? -HZ + 0.4 : HZ - 0.15) : (r() - 0.5) * 30; for (let k = 0; k < 16; k++) weeds.add(trs(x + (r() - 0.5) * 0.35, 0, z + (r() - 0.5) * 0.25, (r() - 0.5) * 0.9, r() * 6.3, (r() - 0.5) * 0.9, 1, 0.5 + r() * 0.9, 1), col.setHSL(0.16 + r() * 0.08, 0.35, 0.12 + r() * 0.12)); } weeds.end(); scene.add(weeds);
  const fc = document.createElement('canvas'), fe = document.createElement('canvas'); fc.width = fe.width = 256; fc.height = fe.height = 512; { const a = fc.getContext('2d'), b = fe.getContext('2d'); a.fillStyle = '#3b434d'; a.fillRect(0, 0, 256, 512); b.fillStyle = '#000'; b.fillRect(0, 0, 256, 512); for (let y = 0; y < 32; y++) { a.fillStyle = '#2b323b'; a.fillRect(0, y * 16 + 13, 256, 3); for (let x = 0; x < 16; x++) { a.fillStyle = r() < 0.5 ? '#10151b' : '#1a222b'; a.fillRect(x * 16 + 3, y * 16 + 3, 10, 9); if (r() < 0.13) { b.fillStyle = ['#ffb765', '#ffd9a0', '#a9c8ff'][Math.floor(r() * 3)]; b.globalAlpha = 0.3 + r() * 0.7; b.fillRect(x * 16 + 3, y * 16 + 3, 10, 9); } } } }
  const tx = (c) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const far = new THREE.MeshStandardMaterial({ map: tx(fc), emissiveMap: tx(fe), emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.9 }); for (let i = 0; i < 46; i++) { const a = -Math.PI * 0.98 + i / 46 * Math.PI * 1.9, d = 62 + r() * 50, h = 10 + r() * r() * 46, w = 7 + r() * 10; put(uvBox(new THREE.BoxGeometry(w, h, w), 0.032, Math.floor(r() * 16) / 16), far, Math.sin(a) * d, h / 2, Math.cos(a) * d, r()); if (r() < 0.35) { const b = glow(0xff4030, 3, 0.8); b.position.set(Math.sin(a) * d, h + 1, Math.cos(a) * d); scene.add(b); } }

  for (const [mat, list] of bins) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = mat !== lit && mat !== cold && mat !== far; m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); if (mat === lit || mat === cold) m.userData.noAO = true; }

  // ---- sky + light ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), skyMaterial()); sky.frustumCulled = false; sky.renderOrder = -10; sky.userData.noAO = true; scene.add(sky);
  { const es = new THREE.Scene(), s2 = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), sky.material.clone()); s2.material.vertexShader = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; es.add(s2); for (const [x, y, z, c, p] of [[-18, 9, -14, 0xffc58a, 16], [18, 9, 14, 0xffb873, 16], [6, 8, -15, 0xcfe2ff, 9]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(p), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m); } const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.01, 0.1, 200).texture; pm.dispose(); }
  scene.environmentIntensity = 1.5; scene.fog = new THREE.FogExp2(0x252a30, 0.0145);
  const sun = new THREE.DirectionalLight(0xffa066, 1.5); sun.position.set(-17, 11, -26); sun.target.position.set(0, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 70 }); scene.add(sun, sun.target);
  const bounce = new THREE.HemisphereLight(0x8ea6c8, 0x2a241d, 0.55); scene.add(bounce);

  // drifting ground mist
  const mist = []; for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x8b97a6, transparent: true, opacity: 0.045, depthWrite: false })); s.scale.set(11 + r() * 9, 2.6 + r() * 2, 1); s.position.set((r() - 0.5) * 40, 0.8 + r() * 0.9, (r() - 0.5) * 30); s.userData.noAO = true; scene.add(s); mist.push(s); }

  let bolt = 0, next = 9;
  return {
    M, solids, mirror, relay, lamps, ground, screenCanvas: sc, screenTex: st, put, get bolt() { return bolt; },
    onThunder: null,
    update(dt, t) {
      sky.material.uniforms.time.value = t; next -= dt; if (next < 0) { next = 14 + Math.random() * 18; bolt = 1; if (this.onThunder) this.onThunder(); }
      bolt = Math.max(0, bolt - dt * 2.4); const f = bolt * (0.5 + 0.5 * Math.sin(t * 60)); sky.material.uniforms.bolt.value = f; bounce.intensity = 0.55 + f * 1.6;
      for (const m of mist) { m.position.x += dt * 0.25; if (m.position.x > 24) m.position.x = -24; }
      lamps.forEach((l, i) => { const k = i === 2 ? (Math.sin(t * 13) * Math.sin(t * 7.3) * Math.sin(t * 2.1) > 0.55 ? 0.25 : 1) : 1; l.s.intensity = l.base * k; l.cone.material.uniforms.time.value = t; l.glow.material.opacity = k; });
      const on = Math.sin(t * 3) > 0.2 ? 1 : 0.12; beacon.material.color.setRGB(6 * on, 0.9 * on, 0.5 * on); bg.material.opacity = on;
    }
  };
}
