// The camera and lens. The stage is shared; here its camera becomes orthographic (the joints between
// distant parts only close along a true (1,1,1) axis), the AO pass is told so, the key light gets
// contact-hardening shadows, and the depth of field only touches what lies outside the model, so it
// can never draw a line between two parts that seem to touch.
import { THREE, Stage } from '../../../arcade/gfx/kit.js';

// Percentage-closer soft shadows on the hardware comparison sampler: occluder distance is estimated by
// comparing at four depths, then the filter opens with it. shadowRadius = penumbra slope in map units.
const C = THREE.ShaderChunk, SHADOW = /float shadow = 1\.0;\s*shadowCoord\.xyz \/= shadowCoord\.w;\s*shadowCoord\.z \+= shadowBias;[\s\S]*?return mix\( 1\.0, shadow, shadowIntensity \);/;
C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(SHADOW, `
  shadowCoord.xyz /= shadowCoord.w; shadowCoord.z += shadowBias;
  if (shadowCoord.x < 0.0 || shadowCoord.x > 1.0 || shadowCoord.y < 0.0 || shadowCoord.y > 1.0 || shadowCoord.z > 1.0) return 1.0;
  float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, tx = 1.0 / shadowMapSize.x;
  float f0 = 0.0, d = 0.0, last = 0.0;
  for (int k = 0; k < 4; k++) {
    float dz = k == 0 ? 0.006 : k == 1 ? 0.03 : k == 2 ? 0.09 : 0.2, f = 0.0, r = max(shadowRadius * (k == 0 ? 0.05 : dz), tx * 1.5);
    for (int i = 0; i < 8; i++) f += 1.0 - texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 8, phi + float(k) ) * r, shadowCoord.z - (k == 0 ? 0.0 : dz) ) );
    if (k == 0) { f0 = f; d = 0.0025; } else d += min(1.0, f / max(f0, 1.0)) * (dz - last);
    last = dz;
  }
  float rad = max(shadowRadius * d, tx * 1.1), shadow = 0.0;
  for (int i = 0; i < 26; i++) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 26, phi ) * rad, shadowCoord.z ) );
  return mix( 1.0, shadow / 26.0, shadowIntensity );`);

const DOF = `
  varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform vec2 texel; uniform float radius; uniform mat4 invVP; uniform vec4 box; uniform vec3 fall;
  float coc(vec2 uv){
    vec4 p = invVP * vec4(vec3(uv, texture2D(tDepth, uv).x) * 2.0 - 1.0, 1.0);
    vec2 q = abs(p.xz - box.xy) - box.zw;
    return smoothstep(fall.x, fall.y, length(max(q, 0.0)));
  }
  void main(){
    vec4 base = texture2D(tDiffuse, vUv); float c = coc(vUv);
    if (c < 0.02) { gl_FragColor = base; return; }
    vec3 sum = base.rgb; float w = 1.0;
    for (int i = 1; i < 40; i++) {
      float r = sqrt(float(i) / 40.0), a = float(i) * 2.39996;
      vec2 uv = vUv + vec2(cos(a), sin(a)) * r * radius * c * texel;
      float k = smoothstep(0.0, 0.2, coc(uv)) + 0.01;
      sum += min(texture2D(tDiffuse, uv).rgb, vec3(8.0)) * k; w += k;
    }
    gl_FragColor = vec4(sum / w, base.a);
  }`;

export const EYE = new THREE.Vector3(1, 1, 1).normalize();
export const RIGHT = new THREE.Vector3(1, 0, -1).normalize(), UP = new THREE.Vector3(-1, 2, -1).normalize();

export class View {
  constructor(canvas) {
    const st = this.stage = new Stage(canvas, { exposure: 1, near: 1, far: 140, aoRadius: 0.55, aoIntensity: 0.95, dof: { radius: 13 }, bloom: { strength: 0.16, radius: 0.6, threshold: 1.1 }, lens: { vignette: 0.3, grain: 0.018, fringe: 0.0004, contrast: 1.04, saturation: 1.02 } });
    const cam = this.camera = new THREE.OrthographicCamera(-8, 8, 5, -5, 1, 140);
    st.camera = cam; st.composer.passes[0].camera = cam;
    const ao = st.ao; ao.camera = cam;
    for (const m of [ao.gtaoMaterial, ao.depthRenderMaterial]) m.defines.PERSPECTIVE_CAMERA = 0;
    ao.gtaoMaterial.fragmentShader = ao.gtaoMaterial.fragmentShader.replace('normalize(-viewPos.xyz)', 'vec3(0.0, 0.0, 1.0)');
    const d = st.dof.material; d.fragmentShader = DOF;
    Object.assign(d.uniforms, { invVP: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4(0, 0, 5, 5) }, fall: { value: new THREE.Vector3(0.4, 11, 0) } });
    st.dof.uniforms = d.uniforms; d.needsUpdate = true;
    this.target = new THREE.Vector3(); this.half = 6; this.w = this.h = 1; this.pad = [0, 0, 0, 0]; this.zoom = 1; this.pan = [0, 0]; this.drift = 0;
  }
  resize(w, h) { this.w = w; this.h = h; this.stage.resize(w, h); this.place(); }
  // Frame a set of world points inside the viewport minus pad = [top, right, bottom, left] px.
  frame(points) { this.points = points; this.fit(); }
  fit() {
    if (!this.points) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of this.points) { const x = p.dot(RIGHT), y = p.dot(UP); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const [t, r, b, l] = this.pad, aw = Math.max(60, this.w - l - r), ah = Math.max(60, this.h - t - b);
    const upp = Math.max((x1 - x0) / aw, (y1 - y0) / ah);           // world units per pixel
    this.goal = { upp, x: (x0 + x1) / 2 - (l - r) / 2 * upp, y: (y0 + y1) / 2 + (t - b) / 2 * upp };
  }
  snap() { this.now = { ...this.goal }; this.place(); }
  update(dt) {
    if (!this.goal) return; if (!this.now) this.now = { ...this.goal };
    const k = 1 - Math.exp(-dt * 3.2); for (const q of ['upp', 'x', 'y']) this.now[q] += (this.goal[q] - this.now[q]) * k;
    this.place();
  }
  place() {
    if (!this.now) return; const c = this.camera, n = this.now, u = n.upp / this.zoom;
    c.left = -this.w / 2 * u; c.right = this.w / 2 * u; c.top = this.h / 2 * u; c.bottom = -this.h / 2 * u; c.near = 1; c.far = 120;
    c.position.copy(RIGHT).multiplyScalar(n.x + this.pan[0]).addScaledVector(UP, n.y + this.pan[1]).addScaledVector(EYE, 50); c.up.set(0, 1, 0);
    c.quaternion.setFromRotationMatrix(_m.makeBasis(RIGHT, UP, EYE)); c.updateMatrixWorld(true); c.updateProjectionMatrix();
    this.stage.dof.uniforms.invVP.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
  }
  get upp() { return this.now.upp / this.zoom; }
  toScreen(p) { const u = this.upp, n = this.now; return [this.w / 2 + (p.dot(RIGHT) - n.x - this.pan[0]) / u, this.h / 2 - (p.dot(UP) - n.y - this.pan[1]) / u]; }
  // the point under a pixel, on the plane through `at` facing the camera
  toWorld(x, y, at) { const u = this.upp, n = this.now; return new THREE.Vector3().copy(RIGHT).multiplyScalar(n.x + this.pan[0] + (x - this.w / 2) * u).addScaledVector(UP, n.y + this.pan[1] - (y - this.h / 2) * u).addScaledVector(EYE, at ? at.dot(EYE) : 0); }
  render(dt) { this.stage.render(dt); }
}
const _m = new THREE.Matrix4();
