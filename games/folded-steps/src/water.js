// Shallow water: a planar mirror for an orthographic camera, small ripples, and caustics on the floor.
import { THREE } from '../../../arcade/gfx/kit.js';
import { EYE } from './view.js';

export const wtime = { value: 0 };
const RIP = `
  vec2 rip(vec2 p){ float t = uT; vec2 g = vec2(0.0);
    g += 0.6 * cos(dot(p, vec2(3.1, 1.7)) + t * 0.9) * vec2(3.1, 1.7) * 0.10; g += 0.5 * cos(dot(p, vec2(-2.3, 4.1)) - t * 1.2) * vec2(-2.3, 4.1) * 0.07;
    g += 0.4 * cos(dot(p, vec2(7.3, -5.9)) + t * 1.9 + sin(p.x * 2.0)) * vec2(7.3, -5.9) * 0.03; g += 0.3 * cos(dot(p, vec2(-11.0, -8.0)) + t * 2.3 + sin(p.y * 3.0)) * vec2(-11.0, -8.0) * 0.016; return g; }`;
export class Pool {
  constructor(view) {
    this.view = view; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.cam = new THREE.OrthographicCamera(); this.cam.matrixAutoUpdate = false; this.meshes = []; this.hide = []; this.y = 0;
    this.u = { tM: { value: this.rt.texture }, mat: { value: new THREE.Matrix4() }, uT: wtime, sun: { value: new THREE.Vector3() }, sunC: { value: new THREE.Color() }, drops: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -9, 0)) } };
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec4 vM; varying vec3 vP; uniform mat4 mat; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vM = mat * w; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec4 vM; varying vec3 vP; uniform sampler2D tM; uniform float uT; uniform vec3 sun, sunC; uniform vec4 drops[4]; ${RIP}
        void main(){ vec2 g = rip(vP.xz) * 0.1; for (int i = 0; i < 4; i++) { float a = uT - drops[i].z, r = distance(vP.xz, drops[i].xy); vec2 d = (vP.xz - drops[i].xy) / max(r, 0.01); g += d * sin((r - a * 0.7) * 22.0) * exp(-abs(r - a * 0.7) * 6.0) * exp(-a * 1.1) * 0.25 * step(0.0, a); }
          vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = vec3(${EYE.x}); vec3 m = texture2D(tM, clamp(vM.xy + vec2(g.x - g.y, -(g.x + g.y) * 0.6) * 0.045, 0.002, 0.998)).rgb;
          float f = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0); f = clamp(f * 2.6, 0.0, 1.0);
          vec3 h = normalize(sun + v); float s = pow(max(dot(n, h), 0.0), 900.0) * 9.0; vec3 tint = vec3(0.006, 0.03, 0.032); float a = clamp(f + 0.3, 0.0, 1.0);
          gl_FragColor = vec4((m * f + tint * 0.5 + sunC * s * 0.2) / a, a); }` });
  }
  add(x0, x1, z0, z1, y, parent) { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, this.mat); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.renderOrder = 2; parent.add(m); this.meshes.push(m); this.y = y; }
  clear() { this.meshes.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); }); this.meshes = []; }
  drop(x, z) { const d = this.u.drops.value; d.push(d.shift().set(x, z, wtime.value, 0)); }
  update() {
    const { stage } = this.view, cam = this.view.camera, r = stage.renderer; if (!this.meshes.length || stage.tier < 1) return;
    const k = 0.6 * r.getPixelRatio(), w = Math.max(2, Math.floor(this.view.w * k)), h = Math.max(2, Math.floor(this.view.h * k)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * this.y, 0, 0, 1, 0, 0, 0, 0, 1), c = this.cam;
    c.matrixWorld.multiplyMatrices(flip, cam.matrixWorld).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); c.matrix.copy(c.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrix.elements[12] *= -1; c.near = cam.near; c.far = cam.far;
    this.u.mat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // everything under the surface is cut away by a near plane laid along it
    const p = c.projectionMatrix.elements, q = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, this.y - 0.01, 0)).applyMatrix4(c.matrixWorldInverse), cl = new THREE.Vector4(q.normal.x, q.normal.y, q.normal.z, q.constant);
    const far = new THREE.Vector4(Math.sign(cl.x), Math.sign(cl.y), 1, 1).applyMatrix4(new THREE.Matrix4().copy(c.projectionMatrix).invert()); cl.multiplyScalar(2 / cl.dot(far)); p[2] = cl.x; p[6] = cl.y; p[10] = cl.z; p[14] = cl.w - 1; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const hide = [...this.meshes, ...this.hide], was = hide.map((o) => o.visible), tm = r.toneMapping, old = r.getRenderTarget(), au = r.shadowMap.autoUpdate; hide.forEach((o) => { o.visible = false; });
    if (this.warm) r.shadowMap.autoUpdate = false; this.warm = true; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.rt); r.clear(); r.render(stage.scene, c); r.setRenderTarget(old); r.toneMapping = tm; r.shadowMap.autoUpdate = au; hide.forEach((o, i) => { o.visible = was[i]; });
  }
}
// moving light on the pool floor, only where the sun reaches it
export function caustics(m) {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => {
    prev(s, r); s.uniforms.uT = wtime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCw;').replace('#include <project_vertex>', '#include <project_vertex>\nvCw = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCw; uniform float uT; float caus(vec2 p){ vec2 q = p * 2.6, i = q; float c = 0.0; for (int n = 0; n < 4; n++) { float t = uT * 0.5 * (1.0 - 0.28 * float(n)); i = q + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x)); c += 1.0 / length(vec2(q.x / (sin(i.x + t) * 90.0 + 0.001), q.y / (cos(i.y + t) * 90.0 + 0.001)) + 0.004); } return clamp(pow(c / 420.0, 1.4), 0.0, 1.6); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 0.55 + 0.9 * caus(vCw.xz + 7.0); reflectedLight.directSpecular *= 0.0;');
  }; m.customProgramCacheKey = () => 'caus'; return m;
}
