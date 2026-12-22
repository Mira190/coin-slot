// Neon Circuit in 3D: a wet expressway through the city after midnight, seen from behind the car.
// 200 game units = one road segment = 1.5 m along the road; one half road width = 4.4 m.
import { THREE, Stage, studioEnv, glowTexture, Batch, Debris, Sparks, camShake, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';
import { Mirror } from '../../../arcade/gfx/mirror.js';
import { buildCar, heroWheel, paintMaterial } from './cars.js';
import { City, skyline, M, HALF, LAMP, LAMP_H, LAMP_X, BEND } from './city.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PAINT = { '#FFD23F': 0xc98a08, '#5CF2A5': 0x0c3f33, '#FF5D73': 0x8c0d14, '#B18CFF': 0x3a3550, '#FF9F43': 0xa8430a, '#ECEAFF': 0xc4c7cc, '#FF6AD5': 0x4d0f24, '#7B8CFF': 0x14264f };

export default async function create(canvas, { onLost }) {
  const stage = new Stage(canvas, { fov: 42, near: 0.3, far: 700, exposure: 1.12, onLost, aoRadius: 0.7, aoIntensity: 0.85, bloom: { strength: 0.42, radius: 0.62, threshold: 1.05 }, lens: { vignette: 0.42, contrast: 1.07, saturation: 1.04, tint: [1, 0.995, 1.01], fringe: 0.001 } });
  const { scene, camera, renderer } = stage;
  try { await Promise.race([Promise.all([document.fonts.load('700 60px Rubik'), document.fonts.load('500 60px Rubik')]), new Promise((r) => setTimeout(r, 900))]); } catch (e) { /* system font */ }
  scene.background = new THREE.Color(0x07090e); scene.fog = new THREE.FogExp2(0x10131b, 0.0052);
  const strips = []; for (let i = -2; i <= 2; i++) strips.push({ pos: [i % 2 ? 7 : -7, 15, i * 11], size: [5, 1.2], color: 0xffa65c, power: 14 });
  scene.environment = studioEnv(renderer, [...strips, { pos: [-18, 5, -6], size: [22, 5], color: 0xffa860, power: 0.9 }, { pos: [18, 4, 2], size: [24, 4], color: 0x8fb4ff, power: 0.7 }, { pos: [0, 2.5, -20], size: [40, 4], color: 0xff9a5c, power: 1.1 }, { pos: [0, 3, 20], size: [40, 5], color: 0x7f96c0, power: 0.55 }, { pos: [-16, 9, 8], size: [2, 7], color: 0xff4468, power: 2.4 }, { pos: [17, 9, -9], size: [2, 7], color: 0x3cc4ff, power: 2 }], 0x0b0d13, 0.012);
  scene.environmentIntensity = 0.62;

  const lampU = { lampA: { value: new THREE.Vector4(0, LAMP * M, LAMP_H, LAMP_X) } };
  const mirror = new Mirror(stage, { y: 0, scale: 0.5 }), city = new City(scene, mirror, lampU);

  // sky: low cloud lit from below, plus the far skyline
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { yaw: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float yaw, time; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); } float f(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main(){ vec3 v = normalize(d); float c = cos(yaw), s = sin(yaw); v.xz = mat2(c, -s, s, c) * v.xz; float y = max(v.y, 0.0); vec2 q = v.xz / (y + 0.16); float k = f(q * 1.1 + time * 0.01), e = f(q * 2.6 - time * 0.006); float cl = smoothstep(0.3, 0.75, k * 0.7 + e * 0.3);
        vec3 col = mix(vec3(0.010, 0.013, 0.024), vec3(0.085, 0.062, 0.058), cl * (0.35 + 0.65 * exp(-y * 2.6))); col += vec3(0.16, 0.085, 0.05) * exp(-y * 9.0); gl_FragColor = vec4(col, 1.0); }` }));
  sky.frustumCulled = false; sky.renderOrder = -10; sky.userData.noAO = true; scene.add(sky);
  const line = new THREE.Mesh(new THREE.CylinderGeometry(420, 420, 150, 96, 1, true), new THREE.MeshBasicMaterial({ map: skyline(), transparent: true, side: THREE.BackSide, fog: false, depthWrite: false, color: 0x8d8a92 })); line.material.map.repeat.x = 1; line.position.y = 66; line.renderOrder = -9; line.frustumCulled = false; scene.add(line);

  // lights: five lamp slots, the headlights, the nitro flare
  scene.add(new THREE.HemisphereLight(0x3a4c74, 0x1a1410, 1.5));
  const slots = Array.from({ length: 5 }, () => { const l = new THREE.SpotLight(0xffd8ae, 0, 46, 1.12, 0.9, 1.9); scene.add(l, l.target); return l; });
  const beam = new THREE.SpotLight(0xe8efff, 40, 110, 0.36, 0.95, 1); scene.add(beam, beam.target);
  const flare = new THREE.PointLight(0x4aa6ff, 0, 14, 1.8), tailL = new THREE.PointLight(0xff2010, 5, 9, 1.8); const beauty = new THREE.PointLight(0xc4d6ff, 0, 22, 1.4); scene.add(flare, tailL, beauty);

  // ---------- cars ----------
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; { const g = cv.getContext('2d'); g.fillStyle = '#d9d6c8'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#23262c'; g.font = '700 50px Rubik, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NC 47 QT', 128, 35); }
  const plateT = new THREE.CanvasTexture(cv); plateT.colorSpace = THREE.SRGBColorSpace;
  const mats = { black: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.42, metalness: 0.2 }), metal: new THREE.MeshStandardMaterial({ color: 0x9a9da3, roughness: 0.28, metalness: 1 }), tyre: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.75 }), tail: new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.2, 4.6), fog: false }), plate: new THREE.MeshStandardMaterial({ map: plateT, emissiveMap: plateT, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.5 }) };
  const fleet = {};
  for (const type of ['coupe', 'sedan', 'van', 'truck']) {
    const g = buildCar(type), f = fleet[type] = { g, b: {} };
    f.b.paint = new Batch(g.paint, paintMaterial(g.spec, lampU), 24, { cast: false, receive: false });
    for (const k of Object.keys(mats)) if (g[k]) f.b[k] = new Batch(g[k], mats[k], 24, { cast: false, receive: false, color: k === 'tail' });
    for (const k in f.b) scene.add(f.b[k]); f.b.tail.userData.noAO = true;
  }
  const HG = buildCar('hero'), hero = new THREE.Group(), body = new THREE.Group(); hero.add(body); scene.add(hero);
  const heroTail = new THREE.MeshBasicMaterial({ color: 0xff0000, fog: false }), hm = { ...mats, tail: heroTail, paint: paintMaterial(HG.spec, lampU, { color: 0x1470c4 }) };
  for (const k of ['paint', ...Object.keys(mats)]) if (HG[k]) { const m = new THREE.Mesh(HG[k], hm[k]); if (k === 'tail') m.userData.noAO = true; body.add(m); }
  const wheels = []; for (const [i, z] of HG.spec.ax.entries()) for (const side of [1, -1]) { const w = heroWheel(side), piv = new THREE.Group(), spin = new THREE.Group(); spin.add(new THREE.Mesh(w.tyre, mats.tyre), new THREE.Mesh(w.rim, mats.metal), new THREE.Mesh(w.disc, mats.black)); piv.add(spin); piv.position.set(side * w.s.track, w.s.wheelR, z); hero.add(piv); wheels.push({ piv, spin, front: i === 0 }); }

  // contact shadows, light points, motion streaks
  const shade = new Batch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; void main(){ vec2 q = max(abs(u) - vec2(0.55, 0.72), 0.0) / vec2(0.45, 0.28); float a = 1.0 - smoothstep(0.0, 1.0, length(q)); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.86 * a * a); }' }), 26, { cast: false, receive: false, color: false }); shade.position.y = 0.012; scene.add(shade); mirror.hide.push(shade);
  const ND = 400, dots = (() => { const g = new THREE.BufferGeometry(), a = { position: new Float32Array(ND * 3), tint: new Float32Array(ND * 3), size: new Float32Array(ND * 2) }; for (const [k, v] of Object.entries(a)) g.setAttribute(k, new THREE.BufferAttribute(v, k === 'size' ? 2 : 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 700 }, map: { value: glowTexture() } }, vertexShader: 'attribute vec2 size; attribute vec3 tint; varying vec3 c; uniform float px; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz *= 1.0 - 0.25 / max(1.0, -p.z); float s = size.x * px * projectionMatrix[1][1] * 0.5 / -p.z, lo = size.y * px / 700.0; c = tint * min(1.0, max(0.25, s / lo)); gl_PointSize = max(s, lo); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 c; uniform sampler2D map; void main(){ float a = texture2D(map, gl_PointCoord).a, r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(c * (a * 0.55 + 1.6 * exp(-r * r * 60.0)), 1.0); }' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.onBeforeRender = (r) => { const t = r.getRenderTarget(); m.uniforms.px.value = t ? t.height : stage.h; m.uniformsNeedUpdate = true; }; scene.add(p); let n = 0; const c = new THREE.Color();
    return { begin() { n = 0; }, add(x, y, z, r, gr, b, s, min = 0) { if (n >= ND) return; a.position.set([x, y, z], n * 3); a.tint.set([r, gr, b], n * 3); a.size.set([s, min], n * 2); n++; }, end() { g.setDrawRange(0, n); for (const k in a) g.attributes[k].needsUpdate = true; }, c }; })();
  const streakG = (() => { const a = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), b = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0, 0.5); const p = [], u = [], ix = []; [a, b].forEach((g, k) => { p.push(...g.attributes.position.array); for (let i = 0; i < 4; i++) u.push(g.attributes.uv.getX(i), g.attributes.position.getZ(i)); ix.push(...[...g.index.array].map((i) => i + k * 4)); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; })();
  const streaks = new Batch(streakG, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; varying vec3 c; void main(){ u = uv; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; varying vec3 c; void main(){ float x = abs(u.x - 0.5) * 2.0; gl_FragColor = vec4(c * pow(1.0 - u.y, 2.0) * (1.0 - x * x), 1.0); }' }), 90, { cast: false, receive: false }); streaks.userData.noAO = true; scene.add(streaks);
  // nitro: four short blue jets with shock diamonds
  const jet = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying float y; varying vec3 n, v; void main(){ y = position.z; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float y; varying vec3 n, v; uniform float k, time; void main(){ float e = pow(abs(dot(normalize(n), normalize(v))), 2.4), f = 0.8 + 0.2 * sin(time * 90.0 + y * 20.0), s = 0.6 + 0.6 * pow(abs(sin(y * 13.0)), 6.0); vec3 c = mix(vec3(0.8, 0.95, 1.3), vec3(0.10, 0.32, 1.4), smoothstep(0.0, 0.35, y)) ; gl_FragColor = vec4(c * e * k * f * s * 3.0 * pow(1.0 - y, 1.6), 1.0); }' });
  const jets = new THREE.Group(); for (const [x, y] of HG.exhaust) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.052, 1, 20, 8, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), jet); m.position.set(x, y, HG.H - 0.06 - 0.2 * Math.abs(x) ** 2.2); m.userData.noAO = true; jets.add(m); } body.add(jets);

  // rain in a box that travels with the camera
  const RN = 1500, rain = (() => { const g = new THREE.BufferGeometry(), a = new Float32Array(RN * 2 * 4); for (let i = 0; i < RN; i++) { const q = [Math.random(), Math.random(), Math.random()]; a.set([...q, 0, ...q, 1], i * 8); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3)); g.setAttribute('q', new THREE.BufferAttribute(a, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { fall: { value: 0 }, run: { value: 0 }, vel: { value: V(0, -9, 0) }, lampA: lampU.lampA, cam: { value: V(0, 0, 0) } }, vertexShader: 'attribute vec4 q; uniform float fall, run; uniform vec3 vel, cam; uniform vec4 lampA; varying float a; void main(){ vec3 b = vec3(26.0, 11.0, 44.0), p = fract(q.xyz + vec3(0.0, -fall, run)) * b - vec3(13.0, 0.0, 38.0) + vec3(cam.x, 0.0, cam.z); p -= vel * 0.018 * q.w; float z = (lampA.x - p.z) / lampA.y, id = floor(z + 0.5), sd = mod(id, 2.0) < 0.5 ? 1.0 : -1.0; vec2 d = vec2(p.x - sd * lampA.w, (z - id) * lampA.y); a = (0.05 + 0.42 * exp(-dot(d, d) * 0.05)) * (1.0 - q.w * 0.85); vec4 e = modelViewMatrix * vec4(p, 1.0); a *= smoothstep(1.0, 3.5, -e.z); gl_Position = projectionMatrix * e; }', fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(vec3(1.0, 0.86, 0.72) * a, 1.0); }' });
    const l = new THREE.LineSegments(g, m); l.frustumCulled = false; scene.add(l); mirror.hide.push(l); return m.uniforms; })();
  const mist = new Sparks(scene, 420), sparks = new Sparks(scene, 320), debris = new Debris(scene, new THREE.TetrahedronGeometry(0.6, 0), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.4 }), 90, { floor: 0, gravity: V(0, -14, 0), cast: false });

  // ---------- frame ----------
  const seen = new WeakMap(), P = {}, P2 = {}, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), col = new THREE.Color(), one = V(1, 1, 1), red = new THREE.Color(), camP = V(0, 0, 0), look = V(0, 0, 0), tmp = V(0, 0, 0), sc = V(1, 1, 1);
  let W = 1, Hh = 1, pad = { left: 0, right: 0, top: 0, bottom: 0 }, menu = 1, prev = null, yaw = 0, spin = 0, was = false, orbit = 0, pitch = 0, dust = 0;
  const pose = (x, y, z, ry, rx = 0, rz = 0) => m4.compose(tmp.set(x, y, z), q4.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), one);
  const streak = (x, y, z, ry, len, w, c) => { m4.compose(tmp.set(x, y, z), q4.setFromEuler(eu.set(0, ry, 0)), sc.set(w, w * 0.8, len)); streaks.add(m4, c); };
  const view = {
    stage, camera, menuFor: () => document.documentElement.dataset.state === 'ready',
    layout(w, h, p) { W = w; Hh = h; pad = p; },
    pick: () => null,
    project(lx, ly) { tmp.set(hero.position.x + (lx - 180) / 46 * 1.9, 0.9 + (580 - ly) / 70 * 1.1, 0).project(camera); return { x: clamp((tmp.x + 1) / 2 * stage.w, 74, stage.w - 74), y: (1 - tmp.y) / 2 * stage.h }; },
    update(s, dt, t) {
      const seg = s.pz / s.SEG, c0 = s.track.at(Math.floor(seg)).curve, v = s.speed / s.SEG * M, sp = clamp(v / 90, 0, 1.6);
      if (prev === null || seg < prev || seg - prev > 40) { prev = seg; } yaw += (seg - prev) * c0 * BEND; const moved = (seg - prev) * M; prev = seg;
      city.update(s.track, seg, t); sky.material.uniforms.yaw.value = yaw; sky.material.uniforms.time.value = t; line.rotation.y = yaw;
      { const n = Math.floor(seg / (LAMP * 2)) * LAMP * 2; lampU.lampA.value.x = (seg - n) * M; }
      for (const l of slots) l.intensity = 0;
      for (const q of city.lamps) { const d = (q.n * LAMP - seg) * M; if (d < -30 || d > 118) continue; const l = slots[((q.n % 5) + 5) % 5]; l.position.set(q.x, LAMP_H, q.z); l.target.position.set(q.x - Math.sign(q.n & 1 ? -1 : 1) * 0.8 * Math.cos(q.h), 0, q.z); l.intensity = 820 * smooth(-28, -13, d) * (1 - smooth(82, 116, Math.hypot(q.x, q.z))); }

      // player
      const X = s.x * HALF; let ry = -s.vx * 0.05 - s.roll * 0.03, rz = s.roll * 0.028, hx = X, hy = 0, hz = 0;
      pitch += ((s.brake ? 0.018 : s.boost > 0.3 ? -0.014 : 0) - pitch) * Math.min(1, dt * 6);
      if (s.crashed) { const k = 1 - Math.exp(-s.crashT * 3.2); ry += s.crashDir * k * 2.1; hx = clamp(X + s.crashDir * k * 1.8, -Math.max(3.9, Math.abs(X)), Math.max(3.9, Math.abs(X))); hy = Math.max(0, Math.sin(Math.min(1, s.crashT / 0.42) * Math.PI)) * 0.34; rz += s.crashDir * Math.sin(Math.min(1, s.crashT / 0.55) * Math.PI) * 0.2; }
      const shake = s.offroad && v > 5 ? 0.012 : 0.0025 * sp; hero.position.set(hx, hy + Math.sin(t * 61) * shake, hz); hero.rotation.set(0, ry, 0, 'YXZ'); body.rotation.set(pitch + hy * 0.12, 0, rz); body.position.y = Math.sin(t * 47) * shake * 0.6;
      spin -= moved / 0.35; for (const w of wheels) { w.spin.rotation.x = spin % 6.2832; if (w.front) w.piv.rotation.y = clamp(-s.roll * 0.16 - s.vx * 0.05, -0.4, 0.4); }
      const on = s.crashed ? (Math.sin(s.crashT * 47) > -0.2 && s.crashT < 0.8 ? 0.7 : 0.12) : 1; heroTail.color.setRGB(s.brake ? 4 : 1.5, 0, s.brake ? 0.16 : 0.05).multiplyScalar(on); tailL.position.set(hx, 0.7, 3.1); tailL.intensity = (s.brake ? 16 : 5) * on;
      beam.position.set(hx, 0.75, -2.2); beam.target.position.set(hx - Math.sin(ry) * 30, 0.15, -32); { const a = city.path.at(seg + 14, X * 0.6, P); if (!s.crashed) beam.target.position.set(a.x, 0.3, a.z); } beam.intensity = 38 * on;
      jet.uniforms.k.value = s.boost; jet.uniforms.time.value = t; jets.visible = s.boost > 0.02; jets.children.forEach((j, i) => { j.scale.z = (0.55 + 0.75 * s.boost) * (0.9 + 0.14 * Math.sin(t * 70 + i * 2)); }); flare.position.set(hx, 0.3, 3.7); flare.intensity = s.boost * (7 + 2 * Math.sin(t * 60));

      // traffic
      for (const f of Object.values(fleet)) for (const b of Object.values(f.b)) b.begin(); shade.begin(); dots.begin(); streaks.begin();
      shade.add(m4.compose(tmp.set(hx, 0, hz), q4.setFromEuler(eu.set(0, ry, 0)), sc.set(2.5, 1, 5.3)));
      const cosr = Math.cos(ry), sinr = Math.sin(ry), lp = (x, y, z) => [hx + cosr * x + sinr * z, hy + y, hz - sinr * x + cosr * z];
      for (const [x, y] of HG.tails) { const p = lp(x, y, HG.H + 0.06); dots.add(...p, 0.85 * on, 0.035 * on, 0.02 * on, s.brake ? 1.7 : 0.8); if (!s.crashed && v > 20) streak(...p, ry, 0.45 + sp * 0.4 + s.boost * 0.5, 0.07, red.setRGB(0.12 + Math.abs(s.roll) * 0.1, 0.008, 0.006)); }
      const near = [];
      for (const c of s.cars) {
        const rel = c.z / s.SEG * M, off = 1.4 * Math.tanh(c.z / 250), at = seg + (rel + off) / M; if (at - seg > 218 || at - seg < -15) continue;
        const f = fleet[c.type], p = city.path.at(at, c.x * HALF, P2), o = seen.get(c.ref) || { x: c.x, y: 0, r: 0 }; const vx = dt > 0 ? (c.x - o.x) / dt : 0; o.x = c.x; o.y += (clamp(vx * 0.07, -0.12, 0.12) - o.y) * Math.min(1, dt * 7); if (c.hit) o.r += dt * 1.5 * Math.exp(-o.r * 2.2); seen.set(c.ref, o);
        const cy = -p.h - o.y + (c.hit ? -s.crashDir * o.r : 0), m = pose(p.x, 0, p.z, cy); col.setHex(PAINT[c.color] ?? 0x555a60); if (c.type === 'truck') col.lerp(red.setHex(0x9a9c9e), 0.55); f.b.paint.add(m, col); const k = c.brake || c.hit; for (const n of ['black', 'metal', 'tyre', 'lamp', 'plate']) if (f.b[n]) f.b[n].add(m); f.b.tail.add(m, col.setRGB(k ? 4 : 1.5, 0, k ? 0.16 : 0.05));
        const d = Math.hypot(p.x, p.z), cs = Math.cos(cy), sn = Math.sin(cy), L = (x, y, z) => [p.x + cs * x + sn * z, y, p.z - sn * x + cs * z], big = 1 + smooth(40, 200, d) * 0.9;
        for (const [x, y] of f.g.tails) { const q = L(x, y, f.g.H + 0.08), g = k ? 1.5 : 0.8; dots.add(...q, 1.0 * g, 0.045 * g, 0.025 * g, (k ? 1.5 : 0.85) * big, 7); if (d < 130) streak(...q, cy, 0.7 + smooth(20, 5, d) * 0.4, 0.1, red.setRGB(0.5, 0.02, 0.012)); }
        dots.add(...L(0.55, 0.6, -f.g.H - 0.4), 0.9, 0.95, 1.05, 1.5); dots.add(...L(-0.55, 0.6, -f.g.H - 0.4), 0.9, 0.95, 1.05, 1.5);
        if (c.blink && Math.sin(t * 14) > -0.1) dots.add(...L(c.blink * f.g.amberX, f.g.amberY, f.g.H + 0.12), 2.4, 1.1, 0.12, 1.5, 12);
        const tl = c.type === 'truck'; shade.add(m4.compose(tmp.set(p.x + (tl ? sn * -0.75 : 0), 0, p.z + (tl ? cs * -0.75 : 0)), q4.setFromEuler(eu.set(0, cy, 0)), sc.set(tl ? 2.9 : 2.45, 1, tl ? 7 : 5.3)));
        if (d < 60) near.push([p.x, p.z, cs, sn, f.g.H]);
      }
      for (const q of city.lamps) { const d = Math.hypot(q.x, q.z), k = Math.exp(-d * 0.004); dots.add(q.x, LAMP_H + 0.12, q.z, 1.0 * k, 0.72 * k, 0.45 * k, 2.6, 5); }
      for (const f of Object.values(fleet)) for (const b of Object.values(f.b)) b.end(); shade.end(); dots.end(); streaks.end();

      // spray, sparks, wreckage
      dust += dt * 60; const n = Math.min(3, Math.floor(dust)); dust -= Math.floor(dust); const R = Math.random;
      for (let i = 0; i < n; i++) {
        if (v > 12) for (const k of [-1, 1]) { const p = lp(k * 0.84, 0.12, 1.55); mist.spawn(p[0], p[1], p[2], k * (0.4 + R()) + (R() - 0.5), 0.8 + R() * 1.3, v * 0.1 + 3 + R() * 3, s.boost > 0.4 ? 0x1c2430 : 0x262320, 0.5 + R() * 0.6, 0.35 + R() * 0.3, -1.5, 1); }
        for (const c of near) if (R() < 0.75) { const k = R() < 0.5 ? -1 : 1, x = k * 0.8, z = c[4] - 0.4; mist.spawn(c[0] + c[2] * x + c[3] * z, 0.15, c[1] - c[3] * x + c[2] * z, (R() - 0.5) * 1.4, 0.7 + R(), v * 0.25 + 2, 0x2c1f1b, 0.7 + R() * 0.7, 0.4 + R() * 0.3, -1, 0.8); }
        if (s.offroad && v > 10) sparks.spawn(X + Math.sign(s.x) * 0.95, 0.35, 0.8 - R() * 2, -Math.sign(s.x) * R() * 2, 1 + R() * 2.5, 6 + R() * 9, 0xffa040, 0.09, 0.4, -9, 0.5);
      }
      if (s.crashed && !was) { for (let i = 0; i < 150; i++) { const a = R() * 6.28, e = 3 + R() * 10; sparks.spawn(hx - s.crashDir * 0.7, 0.6 + R() * 0.4, -1.6, Math.cos(a) * e, 1 + R() * 7, Math.sin(a) * e - 4, R() < 0.5 ? 0xffd890 : 0xff8a30, 0.1 + R() * 0.1, 0.5 + R() * 0.9, -12, 0.6); } for (let i = 0; i < 46; i++) debris.spawn(V(hx - s.crashDir * 0.6 + R() - 0.5, 0.5 + R() * 0.5, -1.8), V((R() - 0.5) * 9, 2 + R() * 5, (R() - 0.5) * 9 - 5), [0x1470c4, 0x0b0c0e, 0x888c92][i % 3], 0.04 + R() * 0.12, 2.4); }
      was = s.crashed; if (s.crashed && n && s.crashT < 3) for (let i = 0; i < 2; i++) mist.spawn(hx + (R() - 0.5), 0.8, -1.4 + R(), R() - 0.5, 1.2 + R(), 0.4, 0x14151a, 1.3 + R(), 1.1, 0.6, 0.6);
      mist.update(dt, stage.h); sparks.update(dt, stage.h); debris.update(dt); stage.flash(s.flash * 0.18);

      // camera
      const goal = view.menuFor() ? 1 : 0; if (goal && menu < 1) menu = Math.min(1, menu + dt); else if (!goal && menu > 0) menu = Math.max(0, menu - dt * 0.9); const k = smooth(0, 1, menu), tall = W < Hh;
      orbit = s.crashed ? Math.min(1, orbit + dt * 0.5) : 0; const o2 = smooth(0, 1, orbit);
      const a = city.path.at(seg + 12, X * 0.72, P); camP.set(X * 0.84 + o2 * s.crashDir * -2.4, (tall ? 3.1 : 2.55) - o2 * 0.5 - s.boost * 0.12, (tall ? 8.2 : 7.6) - s.boost * 0.5 + o2 * 0.8); look.set(mix(a.x, X * 0.8, 0.45), tall ? 0.5 : 0.6, a.z); look.lerp(tmp.set(hx, 0.7, -1), o2 * 0.8);
      beauty.intensity = 26 * k; beauty.position.set(hx - 6, 3.4, 2.4);
      if (k > 0) { camP.lerp(tmp.set(hx - (tall ? 5.4 : 4.6) + Math.sin(t * 0.17) * 0.25, 1.15, tall ? 9.4 : 6.6), k); look.lerp(tmp.set(hx + 0.15, 0.66, -0.1), k); }
      const hf = (tall ? 41 : 66) + s.boost * 9, fv = 2 * Math.atan(Math.tan(hf * Math.PI / 360) / (W / Hh)) * 180 / Math.PI, fm = tall ? 46 : 33; camera.fov = mix(Math.min(fv, tall ? 74 + s.boost * 7 : 60), fm, k); camera.aspect = W / Hh;
      camera.position.copy(camP); camera.rotation.z = 0; camera.lookAt(look); camera.rotateZ(-s.roll * 0.012 * (1 - k) - c0 * sp * 0.004 * (1 - k)); camera.setViewOffset(W, Hh, -(pad.left - pad.right) / 2, tall ? (pad.bottom - pad.top) / 2 * k : 0, W, Hh); camera.updateMatrixWorld(); camShake(camera, s.shake * 0.07 + s.boost * 0.006, t);
      stage.lens.uniforms.fringe.value = 0.001 + s.boost * 0.0007; stage.lens.uniforms.vignette.value = 0.42 + s.boost * 0.12;
      rain.fall.value = (t * 0.85) % 1; rain.run.value = (rain.run.value + moved / 44) % 1; rain.vel.value.set(0.4, -9, v * 0.75); rain.cam.value.copy(camera.position);
      mirror.update();
    }
  };
  return view;
}
