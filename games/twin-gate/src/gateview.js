// How a gate looks: the view through it (drawn deepest level first, clipped at the far plate), the cut copper lip,
// the discharge that burns around the edge, sparks, and the light and sunlight it lets through.
import { THREE, Sparks, clamp, smooth } from '../../../arcade/gfx/kit.js';
import { Mirror } from '../../../arcade/gfx/mirror.js';
import { gates, linked, GW, GH, xfPoint, xfDir } from './gates.js';
import { U, ARCH, GATE_COL, SUN, SUN_COL, SUN_POWER } from './lit.js';
import { ray } from './physics.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), CUP = 0.16, AVATAR = 2;
const NOISE = 'float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.0), f.x), f.y); }';

export function outline(n = 96, o = 0) { // the arch, as points; o moves it outwards
  const s = new THREE.Shape(), w = GW + o, h = GH + o, R = GW + o, r = 0.1 + o; s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.absarc(w - r, -h + r, r, -Math.PI / 2, 0, false); s.lineTo(w, h - R); s.absarc(0, h - R, R, 0, Math.PI, false); s.lineTo(-w, -h + r); s.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false); return s.getSpacedPoints(n);
}
function cupGeometry() {
  const p = outline(96), pos = [], idx = [], n = p.length - 1; for (const q of p) pos.push(q.x, q.y, 0.001, q.x, q.y, -CUP); for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const c = pos.length / 3; pos.push(0, 0.1, -CUP); for (let i = 0; i < n; i++) idx.push(c, i * 2 + 1, i * 2 + 3);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
class Loop extends THREE.Curve { constructor(o, z) { super(); this.p = outline(160, o); this.p.pop(); this.z = z; } getPoint(t, out = V()) { const n = this.p.length, k = ((t % 1) + 1) % 1 * n, i = Math.floor(k) % n, a = this.p[i], b = this.p[(i + 1) % n], f = k - Math.floor(k); return out.set(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, this.z); } }

export class GateView {
  constructor(stage, world, handLayer) {
    this.stage = stage; this.world = world; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.renders = 0; this.sunlit = [0, 0]; void handLayer;
    const cup = cupGeometry(), sheet = new THREE.PlaneGeometry(3.4, 4.4, 1, 1);
    this.g = gates.map((g) => {
      const i = g.i, col = GATE_COL[i], group = new THREE.Group(); group.visible = false; group.matrixAutoUpdate = false; stage.scene.add(group);
      const cm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tView: { value: null }, uVP: { value: new THREE.Matrix4() }, uMap: { value: new THREE.Vector4(0, 0, 1, 1) }, uCol: { value: col }, uNear: { value: 1 }, uFlash: { value: 0 }, uGain: { value: 1 }, uClip: U.uClip, uTime: U.uTime },
        vertexShader: 'varying vec3 vL; varying vec4 vS; varying vec3 vW; uniform mat4 uVP; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vS = uVP * w; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vL; varying vec4 vS; varying vec3 vW; uniform sampler2D tView; uniform vec4 uMap, uClip; uniform vec3 uCol; uniform float uNear, uFlash, uTime, uGain; ${ARCH} ${NOISE}
          void main(){ if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard; float d = -arch(vL.xy); vec2 uv = vS.xy / vS.w * 0.5 + 0.5;
            float rim = exp(-max(d, 0.0) * 13.0) * uNear; vec2 dir = normalize(vL.xy - vec2(0.0, clamp(vL.y, -0.9, 0.5)) + 1e-4);
            uv += dir * rim * (0.030 + 0.012 * vn(vL.xy * 9.0 + uTime * 1.7)) ; vec3 c = texture2D(tView, clamp(uMap.xy + uv * uMap.zw, 0.0, 1.0)).rgb; c = min(max(vec3(0.0), c), vec3(24.0)) * uGain;
            c += uCol * rim * rim * 0.55; if (vL.z > -0.045 && vL.z < 0.0) c = mix(c, uCol * (2.2 + 2.0 * vL.z / 0.045) * 0.5 + vec3(0.05, 0.025, 0.015), uNear);
            c = mix(c, uCol * 2.0, uFlash); gl_FragColor = vec4(c, 1.0); }` });
      const film = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline(96)), 4), new THREE.ShaderMaterial({ uniforms: { uCol: { value: col }, uTime: U.uTime, uClip: U.uClip }, vertexShader: 'varying vec2 vL; varying vec3 vW, vE; void main(){ vL = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec2 vL; varying vec3 vW, vE; uniform vec3 uCol; uniform vec4 uClip; uniform float uTime; ${ARCH} ${NOISE}
          void main(){ if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard; float d = -arch(vL); vec2 p = vL * 1.6; float a = vn(p + uTime * 0.13); p += vec2(a, vn(p * 1.7 - uTime * 0.17)) * 1.3; float s = vn(p * 2.2 + uTime * 0.21), t = vn(p * 6.0 - uTime * 0.3); float vein = pow(1.0 - abs(s * 2.0 - 1.0), 7.0) + 0.35 * pow(1.0 - abs(t * 2.0 - 1.0), 9.0);
            gl_FragColor = vec4(uCol * (0.018 + vein * 0.42 + exp(-d * 9.0) * 0.8) + vec3(0.004), 1.0); }` })); film.position.z = -0.012;
      // the arc: a hot core, and a loose sheath of noise around it
      const arcs = [[0.012, 0.0095, 4.6, 0.006], [0.03, 0.005, 1.7, 0.022], [0.05, 0.0035, 1.0, 0.034]].map(([o, ra, p, amp], n) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new Loop(o, 0.012), 260, ra, 6, true), new THREE.ShaderMaterial({ uniforms: { uCol: { value: col.clone().lerp(new THREE.Color(1, 1, 1), n ? 0.02 : 0.1).multiplyScalar(p) }, uTime: U.uTime, uNear: { value: 1 }, uClip: U.uClip }, transparent: n > 0, blending: n ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: n === 0,
        vertexShader: `uniform float uTime; varying float k; varying vec3 vW; ${NOISE} void main(){ float s = atan(position.y, position.x) * ${(5 + n * 4).toFixed(1)}; vec2 q = vec2(s + sin(s), uTime * ${(5 + n * 3).toFixed(1)}); float a = vn(q) + 0.5 * vn(q * 2.7) - 0.75, b = vn(q + 31.0) + 0.5 * vn(q * 2.3 + 9.0) - 0.75; vec3 p = position + vec3(normalize(position.xy) * a, abs(b)) * ${(amp * 2).toFixed(4)}; k = 0.55 + 0.75 * vn(vec2(s * 1.5 + 5.0, uTime * 9.0)); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: 'uniform vec3 uCol; uniform float uNear; uniform vec4 uClip; varying float k; varying vec3 vW; void main(){ if (dot(vW, uClip.xyz) + uClip.w < 0.0) discard; gl_FragColor = vec4(uCol * k * mix(0.12, 1.0, uNear), 1.0); }' })); return m; });
      const halo = new THREE.Mesh(sheet, new THREE.ShaderMaterial({ uniforms: { uCol: { value: col }, uTime: U.uTime, uNear: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vL; void main(){ vL = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vL; uniform vec3 uCol; uniform float uTime, uNear; ${ARCH} ${NOISE} void main(){ float d = arch(vL), a = atan(vL.y, vL.x); float f = vn(vec2(a * 6.0, d * 5.0 - uTime * 1.3)) * 0.6 + vn(vec2(a * 17.0 + 3.0, d * 12.0 - uTime * 2.6)) * 0.4; float o = d > 0.0 ? exp(-d * 6.5) * (0.08 + 0.4 * f * exp(-d * 5.0)) * smoothstep(1.0, 0.3, d) : exp(d * 22.0) * 0.4; gl_FragColor = vec4(uCol * o * uNear, 1.0); }` })); halo.position.z = 0.02; halo.renderOrder = 4;
      // seen only by the occlusion pass, which would otherwise shade the plate the opening replaces
      const plug = new THREE.Mesh(film.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); plug.position.z = 0.025; plug.frustumCulled = false;
      const cm2 = new THREE.Mesh(cup, cm); group.add(plug, cm2, film, ...arcs, halo); for (const o of [cm2, ...arcs, halo, film]) { o.frustumCulled = false; if (o !== cm2) o.userData.noAO = true; } cm2.userData.noAO = true;
      const rt = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
      const mir = new Mirror({ renderer: stage.renderer, scene: stage.scene, camera: this.cam, w: 4, h: 4, tier: 1, time: 0 }, { y: world.mirror.y, scale: 0.6, hide: world.mirror.hide }); mir.cam.layers.enable(AVATAR);
      return { group, cup: cm2, film, arcs, halo, rt, mir, fade: 0 };
    });
    this.sparks = new Sparks(stage.scene, 260); this.sparks.points.userData.noAO = true; this.probeRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); this.probeCam = new THREE.PerspectiveCamera(110, 1, 0.05, 40); this.probeT = 0; this.buf = new Uint16Array(16 * 16 * 4); this.beams = [0, 1].map(() => this.beam());
  }
  beam() { // the visible shaft of daylight leaving a gate
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(1, 0.83, 0.62) }, a: { value: 0 } }, vertexShader: 'attribute float t; varying float vT; varying vec3 vW, vN, vE; void main(){ vT = t; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; vE = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vT; varying vec3 vW, vN, vE; uniform float uTime, a; uniform vec3 c; ${NOISE} void main(){ float f = pow(abs(dot(normalize(vN), normalize(vE))), 1.6); float n = 0.6 + 0.4 * vn(vW.xy * 1.3 + uTime * 0.05) * vn(vW.zy * 1.7 - uTime * 0.04) * 2.0; gl_FragColor = vec4(c * f * n * a * smoothstep(1.0, 0.75, vT) * mix(1.0, 0.4, vT), 1.0); }` })); m.frustumCulled = false; m.userData.noAO = true; m.visible = false; m.renderOrder = 3; this.stage.scene.add(m); return m;
  }
  resize() { const r = this.stage.renderer.getDrawingBufferSize(new THREE.Vector2()), t = this.stage.tier, k = t > 0 ? 1 : 0.8, s = [0, 0, 4, 4][t]; for (const g of this.g) for (const rt of g.rt) { if (rt.samples !== s) { rt.samples = s; rt.dispose(); } rt.setSize(Math.max(2, Math.round(r.x * k)), Math.max(2, Math.round(r.y * k))); this.fresh = true; } }
  // per frame: opening motion, uniforms, sparks, sunlight through the pair
  update(dt, eye) {
    const L = linked(), u = U;
    gates.forEach((g, i) => {
      const v = this.g[i]; v.group.visible = g.open; if (!g.open) { u.uGOn.value.setComponent(i, 0); u.uGOn.value.setComponent(2 + i, 0); return; }
      const e = smooth(0, 0.38, g.age), s = Math.max(0.01, e + Math.sin(Math.min(1, e) * Math.PI) * 0.06); v.group.matrix.copy(g.frame).scale(V(s, s, 1)); v.group.matrixWorldNeedsUpdate = true; u.uGInv.value[i].copy(v.group.matrix).invert();
      u.uGOn.value.setComponent(i, L ? 1 : 0); u.uGOn.value.setComponent(2 + i, (e + (g.age < 0.9 ? Math.max(0, 1 - g.age * 1.4) * 2.2 : 0)) * (0.92 + 0.08 * Math.sin(u.uTime.value * 23 + i * 2)));
      v.cup.visible = L; v.film.visible = !L; v.cup.material.uniforms.uFlash.value = Math.max(0, 0.7 - g.age * 1.8);
      const near = this.fadeNear(i, eye); this.near = i ? Math.min(this.near, near) : near;
      if (Math.random() < dt * (g.age < 0.5 ? 160 : 9)) { const t = Math.random(), q = v.arcs[0].geometry.parameters.path.getPoint(t).applyMatrix4(g.frame), d = V((Math.random() - 0.5) * 2, Math.random() * 1.4, Math.random() * 1.6).applyQuaternion(g.q); this.sparks.spawn(q.x, q.y, q.z, d.x, d.y, d.z, GATE_COL[i].clone().lerp(new THREE.Color(1, 1, 1), 0.2).multiplyScalar(6), 0.014, 0.35 + Math.random() * 0.5, -5, 1.2); }
    });
    if (!gates[0].open && !gates[1].open) this.near = 9; this.sparks.update(dt, this.stage.h * this.stage.renderer.getPixelRatio());
    const key = L ? gates.map((g) => g.c.toArray()).join() : ''; if (key !== this.key) { this.key = key; this.probeT = 0; this.sunThrough(L); }
  }
  // the rim's glare fades for whichever camera is passing through it, so a crossing is never a wash of colour
  fadeNear(i, p) { const l = gates[i].local(p), near = Math.max(Math.abs(l.z), Math.hypot(Math.max(0, Math.abs(l.x) - 0.6), Math.max(0, Math.abs(l.y) - 1.1))), n = smooth(0.12, 1.1, near), v = this.g[i]; for (const m of [v.cup, v.halo, ...v.arcs]) m.material.uniforms.uNear.value = n; return near; }
  sunThrough(L) {
    gates.forEach((g, i) => {
      const o = gates[1 - i], b = this.beams[i]; b.visible = false; U.uGReach.value.setComponent(i, 0); this.sunlit[i] = 0; U.uSunCol.value.setRGB(...SUN_COL).multiplyScalar(SUN_POWER); if (!L) return;
      U.uGT.value[i].copy(g.T).multiply(g.frame); if (SUN.dot(o.n) >= -0.05) return;
      const d = xfDir(1 - i, SUN); U.uGSun.value[i].copy(d).applyQuaternion(g.q.clone().invert()); let n = 0, reach = 0; const lit = [];
      for (let a = 0; a < 5; a++) for (let c = 0; c < 9; c++) { const p = V(-0.56 + a * 0.28, -1.05 + c * 0.26, 0.05), w = p.clone().applyMatrix4(o.frame); if (ray(w, SUN.clone().negate(), 60, (q) => !q.glass && q !== o.plate)) continue; n++; const q = V(-p.x, p.y, 0.05).applyMatrix4(g.frame), h = ray(q, d, 40); reach = Math.max(reach, h ? h.t + 0.4 : 40); lit.push(q); }
      if (!n) return; U.uGReach.value.setComponent(i, reach); this.sunlit[i] = n / 45;
      const pts = outline(48).map((q) => q.clone().multiplyScalar(0.97)), pos = [], nor = [], tt = [], idx = []; pts.forEach((q, k) => { const a = V(q.x, q.y, 0.01).applyMatrix4(g.frame), e = a.clone().addScaledVector(d, reach), pr = pts[(k + 1) % pts.length], nx = V(pr.y - q.y, q.x - pr.x, 0).normalize().applyQuaternion(g.q); nx.addScaledVector(d, -nx.dot(d)).normalize(); pos.push(...a.toArray(), ...e.toArray()); nor.push(...nx.toArray(), ...nx.toArray()); tt.push(0, 1); if (k) { const m = k * 2; idx.push(m - 2, m - 1, m, m - 1, m + 1, m); } });
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); ge.setAttribute('t', new THREE.Float32BufferAttribute(tt, 1)); ge.setIndex(idx); b.geometry.dispose(); b.geometry = ge; b.material.uniforms.a.value = 0.12 * this.sunlit[i]; b.visible = true;
    });
  }
  // What does each gate pour into the room it faces? A tiny render out of its partner, averaged.
  // (Half floats like every other target: a format of its own would make the graphics card prepare every material again.)
  probe(dt) {
    if (!linked()) return; this.probeT -= dt; if (this.probeT > 0) return; this.probeT = 2.5; const r = this.stage.renderer, c = this.probeCam, old = r.getRenderTarget(), vis = this.g.map((g) => g.group.visible), tm = r.toneMapping; this.g.forEach((g) => { g.group.visible = false; });
    gates.forEach((g, i) => { const o = gates[1 - i]; c.position.copy(o.c).addScaledVector(o.n, 0.1); c.up.copy(o.u); c.lookAt(c.position.clone().add(o.n)); c.updateMatrixWorld(); r.setRenderTarget(this.probeRT); r.clear(); r.render(this.stage.scene, c); r.readRenderTargetPixels(this.probeRT, 0, 0, 16, 16, this.buf); const s = [0, 0, 0]; for (let k = 0; k < 256; k++) for (let j = 0; j < 3; j++) s[j] += Math.min(6, THREE.DataUtils.fromHalfFloat(this.buf[k * 4 + j]) || 0) / 256; U.uGSpill.value[i].setRGB(...s); });
    r.setRenderTarget(old); r.toneMapping = tm; this.g.forEach((g, i) => { g.group.visible = vis[i]; });
  }
  setCam(m, main, plane) {
    const c = this.cam; c.matrixWorld.copy(m); c.matrixWorldInverse.copy(m).invert(); c.position.setFromMatrixPosition(m); c.projectionMatrix.copy(main.projectionMatrix); c.projectionMatrixInverse.copy(main.projectionMatrixInverse); c.near = main.near; c.far = main.far;
    if (plane) { const p = _p.copy(plane); p.constant += 0.002; p.applyMatrix4(c.matrixWorldInverse); if (-p.constant < 0.02) return c; const e = c.projectionMatrix.elements, v = _v4.set(p.normal.x, p.normal.y, p.normal.z, p.constant), q = _q4.set((Math.sign(v.x) + e[8]) / e[0], (Math.sign(v.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); v.multiplyScalar(2 / v.dot(q)); e[2] = v.x; e[6] = v.y; e[10] = v.z + 1; e[14] = v.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } return c;
  }
  rect(g, m, main, out) { // screen rectangle of an opening from camera matrix m
    _m.copy(main.projectionMatrix).multiply(_i.copy(m).invert()); let x0 = 1, y0 = 1, x1 = -1, y1 = -1; for (const x of [-GW, GW]) for (const y of [-GH, GH]) for (const z of [0, -CUP]) { const v = _v4.set(x, y, z, 1).applyMatrix4(g.frame).applyMatrix4(_m); if (v.w < 0.01) return out.set(-1, -1, 1, 1); x0 = Math.min(x0, v.x / v.w); x1 = Math.max(x1, v.x / v.w); y0 = Math.min(y0, v.y / v.w); y1 = Math.max(y1, v.y / v.w); } return out.set(Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1));
  }
  render(main) {
    this.renders = 0; if (!linked()) return; const r = this.stage.renderer, tier = this.stage.tier, max = [1, 2, 3, 4][tier], sc = this.stage.scene, wm = this.world.mirror.uniforms, keep = { t: wm.tMirror.value, m: wm.mirrorMat.value, on: wm.mirrorOn.value }, tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; main.updateMatrixWorld(); if (this.fresh) { this.fresh = false; for (const g of this.g) for (const t of g.rt) { t.scissorTest = false; r.setRenderTarget(t); r.clear(); } } const eye = _e.setFromMatrixPosition(main.matrixWorld);
    for (const g of gates) {
      const v = this.g[g.i], o = gates[1 - g.i], ov = this.g[o.i], un = v.cup.material.uniforms; if (g.dist(eye) < -0.02) continue;
      const M = [main.matrixWorld.clone()], R = [new THREE.Vector4(-1, -1, 1, 1)]; let D = 0, more = false;
      for (let k = 1; k <= max + 1; k++) { if (k > 1 && g.dist(_a.setFromMatrixPosition(M[k - 1])) < 0) break; const q = this.rect(g, M[k - 1], main, new THREE.Vector4()), p = R[k - 1]; q.set(Math.max(q.x, p.x), Math.max(q.y, p.y), Math.min(q.z, p.z), Math.min(q.w, p.w)); R[k] = q; if (q.z - q.x < 0.004 || q.w - q.y < 0.004) break; _a.setFromMatrixPosition(M[k - 1]); if (k === 1 && !inFront(g, main)) break; if (k > max) { more = true; break; } M[k] = g.T.clone().multiply(M[k - 1]); D = k; }
      if (!D) continue; const VP = (k) => un.uVP.value.copy(main.projectionMatrix).multiply(_i.copy(M[k]).invert());
      // a second planar reflection, seen from behind the far gate, keeps wet floors the same on both sides
      const wantMirror = tier > 1 && this.world.mirror.enabled && (R[1].z - R[1].x) * (R[1].w - R[1].y) > 0.05;
      if (wantMirror) { ov.group.visible = false; v.group.visible = false; const c = this.setCam(M[1], main, null), st = v.mir.stage; st.w = this.stage.w; st.h = this.stage.h; st.time = this.stage.time; st.tier = tier; U.uClip.value.set(o.n.x, o.n.y, o.n.z, -o.n.dot(o.c) + 0.004); void c; wm.mirrorOn.value = 0; v.mir.update(); U.uClip.value.set(0, 0, 0, 1); this.renders++; }
      ov.group.visible = false; v.group.visible = true;
      for (let k = D; k >= 1; k--) {
        const tg = v.rt[k & 1], sp = v.rt[(k + 1) & 1]; if (k === 1 && wantMirror) { wm.tMirror.value = v.mir.uniforms.tMirror.value; wm.mirrorMat.value = v.mir.uniforms.mirrorMat.value; wm.mirrorOn.value = 1; } else wm.mirrorOn.value = 0;
        const c = this.setCam(M[k], main, o.plane); this.fadeNear(g.i, c.position); c.layers.set(0); if (this.selfClear(M[k])) c.layers.enable(AVATAR); VP(k); un.tView.value = sp.texture; v.cup.visible = k < D || more;
        if (k === D && more) { const a = R[k], b = R[k + 1], x = (a.z - a.x) / (b.z - b.x), y = (a.w - a.y) / (b.w - b.y); un.uMap.value.set(a.x * 0.5 + 0.5 - (b.x * 0.5 + 0.5) * x, a.y * 0.5 + 0.5 - (b.y * 0.5 + 0.5) * y, x, y); un.uGain.value = 0.82; un.tView.value = tg.texture; this.level(sp, R[k], c, sc, r); un.tView.value = sp.texture; }
        this.level(tg, R[k], c, sc, r); un.uGain.value = 1; un.uMap.value.set(0, 0, 1, 1);
      }
      v.cup.visible = true; ov.group.visible = o.open; VP(0); this.fadeNear(g.i, eye); un.tView.value = v.rt[1].texture; wm.tMirror.value = keep.t; wm.mirrorMat.value = keep.m; wm.mirrorOn.value = keep.on;
    }
    r.setRenderTarget(null); r.toneMapping = tm;
  }
  selfClear(m) { return !this.self || this.self.position.distanceTo(_a.setFromMatrixPosition(m)) > 1.15; }
  level(rt, R, cam, sc, r) { const w = rt.width, h = rt.height, x = Math.max(0, Math.floor((R.x * 0.5 + 0.5) * w) - 1), y = Math.max(0, Math.floor((R.y * 0.5 + 0.5) * h) - 1); rt.scissorTest = true; rt.scissor.set(x, y, Math.min(w, Math.ceil((R.z * 0.5 + 0.5) * w) + 1) - x, Math.min(h, Math.ceil((R.w * 0.5 + 0.5) * h) + 1) - y); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); this.renders++; }
}
const _p = new THREE.Plane(), _v4 = new THREE.Vector4(), _q4 = new THREE.Vector4(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _a = V(), _e = V(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere();
function inFront(g, cam) { _m.multiplyMatrices(cam.projectionMatrix, _i.copy(cam.matrixWorld).invert()); _fr.setFromProjectionMatrix(_m); _sp.set(g.c, 1.45); return _fr.intersectsSphere(_sp); }
void clamp; void xfPoint;
