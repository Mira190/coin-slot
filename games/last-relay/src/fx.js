// Rain, tracers, bullet holes, smoke, explosions and the few dynamic lights they share.
import { covered, RAIN_GLSL } from './arena.js';
import { THREE, fbm, clamp, Batch, trs, Debris, Sparks, glow } from '../../../arcade/gfx/kit.js';
const _c = new THREE.Color(), V = (x, y, z) => new THREE.Vector3(x, y, z), _v = V(0, 0, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), Z = V(0, 0, 1), one = V(1, 1, 1);

export class FX {
  constructor(scene) {
    this.scene = scene; this.sparks = new Sparks(scene, 700);
    this.chips = new Debris(scene, new THREE.TetrahedronGeometry(0.7), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 160, { floor: 0, gravity: V(0, -9.8, 0) });
    this.metal = new Debris(scene, new THREE.BoxGeometry(1, 0.35, 0.6), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.7 }), 160, { floor: 0, gravity: V(0, -9.8, 0) });
    this.shells = new Debris(scene, new THREE.CylinderGeometry(0.22, 0.25, 1, 10), new THREE.MeshStandardMaterial({ color: 0xc58a2e, metalness: 1, roughness: 0.28 }), 60, { floor: 0, gravity: V(0, -9.8, 0) });
    // tracers
    this.tr = []; this.trB = new Batch(new THREE.CylinderGeometry(1, 0.3, 1, 6, 1, true).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 60, { cast: false, receive: false }); this.trB.userData.noAO = true; scene.add(this.trB);
    // bullet holes
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 2, 64, 64, 60); g.addColorStop(0, 'rgba(8,8,8,1)'); g.addColorStop(0.2, 'rgba(14,13,12,.95)'); g.addColorStop(0.3, 'rgba(150,145,135,.75)'); g.addColorStop(0.55, 'rgba(90,85,80,.35)'); g.addColorStop(1, 'rgba(60,60,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(15,15,15,.6)'; for (let i = 0; i < 9; i++) { const a = Math.random() * 7; x.lineWidth = 1 + Math.random() * 1.5; x.beginPath(); x.moveTo(64 + Math.cos(a) * 12, 64 + Math.sin(a) * 12); x.lineTo(64 + Math.cos(a + 0.2) * 34, 64 + Math.sin(a + 0.2) * 34); x.lineTo(64 + Math.cos(a) * (40 + Math.random() * 18), 64 + Math.sin(a) * (40 + Math.random() * 18)); x.stroke(); }
    const ht = new THREE.CanvasTexture(c); ht.colorSpace = THREE.SRGBColorSpace; this.hole = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: ht, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }), 140); this.hole.count = 0; this.hn = 0; this.hole.frustumCulled = false; this.hole.userData.noAO = true; scene.add(this.hole);
    // smoke
    const N = 128, d = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, r = Math.hypot(u - 0.5, v - 0.5) * 2, k = clamp(1 - r * 1.05) * clamp(fbm(u, v, 5, 5, 3) * 2.2 - 0.45), o = (j * N + i) * 4, s = 170 + 85 * fbm(u, v, 6, 4, 8); d[o] = d[o + 1] = d[o + 2] = s; d[o + 3] = Math.min(255, k * 300); }
    const st = new THREE.DataTexture(d, N, N); st.magFilter = st.minFilter = THREE.LinearFilter; st.needsUpdate = true; this.smokeP = Array.from({ length: 46 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; s.userData.noAO = true; scene.add(s); return { s, t: 0, life: 1, v: V(0, 0, 0), a: 0, g: 1 }; }); this.si = 0;
    this.lights = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xffb060, 0, 18, 1.8); scene.add(l); return { l, k: 0, d: 12 }; }); this.li = 0;
    // fire: torn, rolling puffs that are hot in the middle and red at the rim; two overlap in every blast
    const fd = new Uint8Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, r = Math.hypot(u - 0.5, v - 0.5) * 2, n = fbm(u, v, 5, 5, 21), h = clamp((1 - r) * 1.5 + (n - 0.5) * 2.4 - 0.25), o = (j * N + i) * 4, e = clamp(1 - r * 1.02); fd[o] = 255 * clamp(h * 1.9); fd[o + 1] = 255 * clamp(h * h * 0.95); fd[o + 2] = 255 * clamp(h * h * h * 0.42); fd[o + 3] = 255 * clamp(e * 3); }
    const ft = new THREE.DataTexture(fd, N, N); ft.magFilter = ft.minFilter = THREE.LinearFilter; ft.needsUpdate = true;
    this.fire = Array.from({ length: 12 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.userData.noAO = true; s.visible = false; scene.add(s); return { s, t: 0, k: 1, y: 0, life: 0.3 }; }); this.fi = 0;
    // rain: streaks wrapped around the camera in the vertex shader
    const n = 7600, p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = Math.random() * 26, b = Math.random() * 13, h = Math.random() * 26; p.set([a, b, h, a, b, h], i * 6); e[i * 2 + 1] = 1; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(p, 3)); rg.setAttribute('e', new THREE.BufferAttribute(e, 1));
    this.rainM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: V(0, 0, 0) } },
      vertexShader: 'attribute float e; uniform float t; uniform vec3 c; varying float a; ' + RAIN_GLSL + ' void main(){ vec3 s = vec3(26.0, 13.0, 26.0), p = position; float sp = 0.85 + 0.3 * fract(p.x * 7.3); p.y -= t * 13.0 * sp; p.x += t * 1.4; p = mod(p - c, s) - s * 0.5 + c; p += vec3(-0.026, 0.25, 0.0) * e * sp; vec4 m = viewMatrix * vec4(p, 1.0); a = (1.0 - e * 0.8) * smoothstep(13.0, 5.0, -m.z) * smoothstep(0.4, 1.6, -m.z) * step(0.0, p.y) * open(p); gl_Position = projectionMatrix * m; }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(vec3(0.36, 0.41, 0.48) * a * 0.24, 1.0); }' });
    this.rain = new THREE.LineSegments(rg, this.rainM); this.rain.frustumCulled = false; scene.add(this.rain);
    this.columns = [V(44, 12, -46), V(-50, 10, 34)]; this.ct = 0;
  }
  light(p, power, color = 0xffb060, decay = 14) { const o = this.lights[this.li++ % 2]; o.l.position.copy(p); o.l.color.set(color); o.k = power * this.near(p, 3); o.d = decay; }
  // things that go off in the player's face are toned down: bloom would hide the whole screen
  near(p, r) { return this.eye ? clamp(p.distanceToSquared(this.eye) / (r * r), 0.02, 1) : 1; }
  tracer(a, b, color = 0xffc070, w = 0.012) { const d = a.distanceTo(b); if (this.tr.length < 58) this.tr.push({ a: a.clone(), dir: b.clone().sub(a).normalize(), d, p: 0, c: new THREE.Color(color).multiplyScalar(5), w }); }
  smoke(p, size, life, alpha, rise = 0.6, col = 0x8a8a8c, grow = 1.6) { const o = this.smokeP[this.si++ % this.smokeP.length]; o.s.position.copy(p); o.s.scale.setScalar(size); o.s.material.color.set(col); o.s.material.rotation = Math.random() * 6; o.t = o.life = life; o.a = alpha; o.g = grow; o.v.set((Math.random() - 0.5) * 0.4 + 0.15, rise, (Math.random() - 0.5) * 0.4); o.s.visible = true; }
  impact(p, n, metal) {
    _q.setFromUnitVectors(Z, n); _q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.random() * 6)); this.hole.setMatrixAt(this.hn % 140, _m.compose(_v.copy(p).addScaledVector(n, 0.012), _q, one.clone().multiplyScalar(0.1 + Math.random() * 0.06))); this.hn++; this.hole.count = Math.min(140, this.hn); this.hole.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < (metal ? 9 : 4); i++) this.sparks.spawn(p.x, p.y, p.z, n.x * 3 + (Math.random() - 0.5) * 5, n.y * 3 + Math.random() * 3, n.z * 3 + (Math.random() - 0.5) * 5, 0xff9a40, 0.035, 0.35 + Math.random() * 0.3, -9);
    for (let i = 0; i < 4; i++) this.chips.spawn(p, V(n.x * 2 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, n.z * 2 + (Math.random() - 0.5) * 3), 0x77736a, 0.018 + Math.random() * 0.025, 1);
    this.smoke(_v.copy(p).addScaledVector(n, 0.08), 0.22, 0.7, 0.38, 0.35, 0x9a968c, 2.6);
  }
  hit(p, big) { for (let i = 0; i < (big ? 16 : 8); i++) this.sparks.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 7, Math.random() * 4.5, (Math.random() - 0.5) * 7, i % 3 ? 0xffa850 : 0x9fd0ff, 0.045, 0.3 + Math.random() * 0.4, -9); }
  explode(p, s = 1) {
    this.light(p, 46 * s, 0xff9038, 7); for (let i = 0; i < 2; i++) { const f = this.fire[this.fi++ % 12]; f.s.position.copy(p).add(_v.set((Math.random() - 0.5) * s * 0.7, 0, (Math.random() - 0.5) * s * 0.7)); f.y = p.y; f.s.visible = true; f.s.material.rotation = Math.random() * 6.3; f.life = f.t = 0.26 + i * 0.12; f.k = s * (0.25 + 0.75 * Math.sqrt(this.near(p, 4))) * (1 - i * 0.25); }
    for (let i = 0; i < 46 * s; i++) { const a = Math.random() * 6.3, v = 3 + Math.random() * 10; this.sparks.spawn(p.x, p.y, p.z, Math.cos(a) * v, Math.random() * 7, Math.sin(a) * v, i % 4 ? 0xff8a30 : 0xffe0a0, 0.05 + Math.random() * 0.05, 0.5 + Math.random() * 0.9, -9); }
    for (let i = 0; i < 12 * s; i++) this.metal.spawn(p, V((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9), i % 2 ? 0x2a2d30 : 0x6a6a62, 0.05 + Math.random() * 0.09, 2.4);
    for (let i = 0; i < 5 * s; i++) this.smoke(_v.copy(p).add(V((Math.random() - 0.5) * 0.6 * s, Math.random() * 0.5, (Math.random() - 0.5) * 0.6 * s)), 0.9 * s, 1.6 + Math.random(), 0.6, 0.9, i % 2 ? 0x2a2826 : 0x4a4641, 1.7);
  }
  update(dt, t, cam, h) {
    this.eye = cam.position;
    const b = this.trB; b.begin(); for (let i = this.tr.length - 1; i >= 0; i--) { const q = this.tr[i]; q.p += dt * 190; if (q.p > q.d) { this.tr.splice(i, 1); continue; } const l = Math.min(3.2, q.d - q.p); _v.copy(q.a).addScaledVector(q.dir, q.p + l / 2); _q.setFromUnitVectors(Z, q.dir); const k = clamp((_v.distanceTo(cam.position) - 0.6) / 3); if (k > 0) b.add(_m.compose(_v, _q, V(q.w * (0.4 + 0.6 * k), q.w * (0.4 + 0.6 * k), l)), _c.copy(q.c).multiplyScalar(k * k)); } b.end();
    for (const o of this.smokeP) if (o.s.visible) { o.t -= dt; if (o.t <= 0) { o.s.visible = false; continue; } const k = o.t / o.life; o.s.position.addScaledVector(o.v, dt); o.s.scale.multiplyScalar(1 + o.g * dt * k); o.s.material.opacity = o.a * Math.min(1, k * 1.4) * Math.min(1, (1 - k) * 9 + 0.15); o.s.material.rotation += dt * 0.15; }
    for (const o of this.lights) { o.k *= Math.exp(-dt * o.d); o.l.intensity = o.k; }
    for (const o of this.fire) if (o.s.visible) { o.t -= dt; if (o.t <= 0) o.s.visible = false; else { const k = o.t / o.life, w = (1.35 - k * 0.75) * 2.9 * o.k; o.s.scale.setScalar(w); o.s.position.y = Math.max(o.y, w * 0.34) + (1 - k) * 0.5 * o.k; o.s.material.rotation += dt * 0.9; o.s.material.color.setScalar(1.7 * k); } }
    for (let i = 0; i < 3; i++) if (Math.random() < dt * 22) { const x = cam.position.x + (Math.random() - 0.5) * 14, z = cam.position.z + (Math.random() - 0.5) * 14; if (covered(x, 0, z)) continue; this.sparks.spawn(x, 0.02, z, (Math.random() - 0.5) * 0.7, 1, (Math.random() - 0.5) * 0.7, 0x39424c, 0.03, 0.18, -7); }
    this.rainM.uniforms.t.value = t; this.rainM.uniforms.c.value.copy(cam.position);
    this.sparks.update(dt, h); this.chips.update(dt); this.metal.update(dt); this.shells.update(dt);
  }
}
