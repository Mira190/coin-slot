// Shared HDR render stage for the cabinet games: linear HDR + MSAA -> GTAO -> depth of field ->
// bloom -> ACES -> lens grade, with adaptive quality. Force a tier with ?q=0..3.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ---------- exposure ----------
// Light is unbounded, a screen is not. These keep highlights from burning out, for every game:
//   1. lamps have a size, so a surface touching one is bright, not infinitely bright
//      and a polished surface shows a lamp's glint at no more than GLINT_CAP
//   2. bloom spreads at most BLOOM_CAP of light per pixel, so a blast glows without veiling the view
//   3. a shoulder before tone mapping keeps steps between bright and brighter instead of flat white
//   4. the lens contrast is an S-curve that never pushes a value past white
// tools/exposure.mjs measures the result in every game.
const GLINT_CAP = 6, BLOOM_CAP = 3.5, KNEE = 0.8, SHOULDER = 1.6;
const patch = (src, from, to) => { if (!src.includes(from)) console.error('stage.js: three.js changed, exposure patch not applied:', from); return src.replace(from, to); };
THREE.ShaderChunk.lights_pars_begin = patch(THREE.ShaderChunk.lights_pars_begin, '1.0 / max( pow( lightDistance, decayExponent ), 0.01 )', '1.0 / ( pow( lightDistance, decayExponent ) + 0.25 )');
THREE.ShaderChunk.lights_fragment_end += `\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(${GLINT_CAP.toFixed(1)}));\n`;

// One invalid pixel (NaN: a negative number to a power, a zero vector normalised, often only on some graphics
// cards) is enough for bloom to blacken the whole screen. Every pass that spreads light reads through this.
export const SOUND_PIXEL = 'vec3 soundPixel(vec3 c){ return vec3(c.r >= 0.0 ? min(c.r, 6e4) : 0.0, c.g >= 0.0 ? min(c.g, 6e4) : 0.0, c.b >= 0.0 ? min(c.b, 6e4) : 0.0); }';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

const DofShader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, texel: { value: new THREE.Vector2() },
    near: { value: 0.1 }, far: { value: 100 }, focus: { value: 10 }, range: { value: 4 }, falloff: { value: 12 }, radius: { value: 7 }
  },
  vertexShader: VERT,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform vec2 texel;
    uniform float near, far, focus, range, falloff, radius;
    ${SOUND_PIXEL}
    float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
    float coc(vec2 uv){ return clamp((abs(viewZ(uv) - focus) - range) / falloff, 0.0, 1.0); }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv); base.rgb = soundPixel(base.rgb);
      float c = coc(vUv);
      if (c < 0.02) { gl_FragColor = base; return; }
      vec3 sum = base.rgb; float w = 1.0;
      for (int i = 1; i < 28; i++) {                       // golden-angle disc; in-focus texels don't bleed out
        float r = sqrt(float(i) / 28.0), a = float(i) * 2.39996;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * radius * c * texel;
        float k = smoothstep(0.0, 0.25, coc(uv)) + 0.02;
        sum += min(soundPixel(texture2D(tDiffuse, uv).rgb), vec3(12.0)) * k; w += k;
      }
      gl_FragColor = vec4(sum / w, base.a);
    }`
};

const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.32 }, grain: { value: 0.022 }, fringe: { value: 0.0011 },
    tint: { value: new THREE.Color(1, 1, 1) }, contrast: { value: 1.05 }, saturation: { value: 1.04 },
    flash: { value: new THREE.Vector4(1, 0.2, 0.15, 0) }
  },
  vertexShader: VERT,
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float time, vignette, grain, fringe, contrast, saturation; uniform vec3 tint; uniform vec4 flash;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec2 o = d * r2 * fringe * 8.0;
      vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, saturation);
      c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), (contrast - 1.0) * 2.0) * tint;
      c *= 1.0 - vignette * smoothstep(0.12, 0.62, r2);
      c = mix(c, flash.rgb, flash.a * smoothstep(0.02, 0.5, r2 + 0.08));
      c += (h(vUv * 917.0 + fract(time)) - 0.5) * grain;   // also hides banding in dark gradients
      gl_FragColor = vec4(c, 1.0);
    }`
};

// Draws the scene into its own multisampled target. Everything after it is a full-screen pass with no edges to smooth,
// so the composer's two buffers need neither samples nor depth; with them every pass would be written four times over.
class ScenePass extends RenderPass {
  constructor(scene, camera, composer, target) {
    super(scene, camera); this.target = target;
    const { renderTarget1: a, renderTarget2: b } = composer;
    composer.swapBuffers = () => { composer.readBuffer = composer.writeBuffer; composer.writeBuffer = composer.readBuffer === a ? b : a; };
    this.begin = () => { composer.readBuffer = target; composer.writeBuffer = a; };
  }
  setSize(w, h) { this.target.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer, ...rest) { this.begin(); super.render(renderer, writeBuffer, this.target, ...rest); }
}

// AO must ignore glows, water, glass and sky: they aren't solid.
class SolidGTAOPass extends GTAOPass {
  setSize(w, h) { const k = this.scale || 1; super.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); }
  // Work from the depth the picture itself just wrote, instead of drawing the whole scene again for normals.
  shareDepth(target) { target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.setGBuffer(target.depthTexture); }
  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const m = o.material;
      if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO || (m && !Array.isArray(m) && m.transparent)) { o.visible = false; cache.push(o); }
    });
  }
  _restoreVisibility() { for (const o of this._visibilityCache) o.visible = true; this._visibilityCache.length = 0; }
}

const TIERS = [
  { pr: 0.7, ao: false, dof: false, msaa: 0 },
  { pr: 1, ao: false, dof: false, msaa: 4 },
  { pr: 1.25, ao: true, dof: true, msaa: 4 },
  { pr: 2, ao: true, dof: true, msaa: 4 }
];

// With `pace`, quality follows these steps instead of whole tiers: resolution gives way before effects do.
const PACE = [[3, 1], [3, 0.74], [2, 0.74], [1, 0.8], [1, 0.56], [0, 0.7], [0, 0.45]], SLOW = 1 / 53;

export class Stage {
  constructor(canvas, o = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = o.exposure ?? 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(o.fov ?? 35, 1, o.near ?? 0.1, o.far ?? 200);
    this.w = this.h = 1; this.time = 0;
    this.useAO = o.ao !== false; this.useDof = !!o.dof;
    // optional, for heavy scenes: `pixels` caps how many are drawn per tier whatever the screen, `aoScale`
    // works out ambient occlusion at a lower resolution, `aoDepth` takes it from the depth buffer instead of drawing
    // the scene again (not together with depth of field), `pace` names a key to remember the quality step under
    this.pixels = o.pixels; this.pace = o.pace; this.res = 1; this.step = 0;

    const target = this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const c = this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.ao = new SolidGTAOPass(this.scene, this.camera, 4, 4); this.ao.scale = o.aoScale; if (o.aoDepth) this.ao.shareDepth(target);
    this.ao.updateGtaoMaterial({ radius: o.aoRadius ?? 0.6, distanceExponent: 1.4, thickness: 1, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
    this.ao.blendIntensity = o.aoIntensity ?? 0.9;
    this.dof = new ShaderPass(DofShader);
    Object.entries(o.dof || {}).forEach(([k, v]) => { this.dof.uniforms[k].value = v; });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), o.bloom?.strength ?? 0.35, o.bloom?.radius ?? 0.55, o.bloom?.threshold ?? 1);
    this.lens = new ShaderPass(LensShader);
    Object.entries(o.lens || {}).forEach(([k, v]) => { const u = this.lens.uniforms[k]; if (u.value && u.value.set) u.value.set(v); else u.value = v; });
    const hp = this.bloom.materialHighPassFilter, out = new OutputPass();
    hp.uniforms.cap = { value: BLOOM_CAP / r.toneMappingExposure };
    hp.fragmentShader = patch(patch(hp.fragmentShader, 'uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform float cap; ' + SOUND_PIXEL), 'vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = soundPixel(texel.rgb); { float m = max(max(texel.r, texel.g), max(texel.b, 1e-4)); texel.rgb *= min(m, cap) / m; }');
    out.material.fragmentShader = patch(patch(out.material.fragmentShader, 'uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; ' + SOUND_PIXEL), 'gl_FragColor = texture2D( tDiffuse, vUv );', `gl_FragColor = texture2D( tDiffuse, vUv ); gl_FragColor.rgb = soundPixel(gl_FragColor.rgb);
      { float m = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b) * toneMappingExposure, x = m - ${KNEE};
        if (x > 0.0) gl_FragColor.rgb *= (${KNEE} + x / (1.0 + x / ${SHOULDER})) / m; }`);
    [new ScenePass(this.scene, this.camera, c, target), this.ao, this.dof, this.bloom, out, this.lens].forEach((p) => c.addPass(p));

    const q = new URLSearchParams(location.search).get('q');
    this.locked = q !== null && TIERS[+q] !== undefined;
    this.tier = this.locked ? +q : matchMedia('(pointer: coarse)').matches ? 1 : 3;
    if (this.pace && !this.locked) { let k = matchMedia('(pointer: coarse)').matches ? 3 : 0; try { const v = localStorage.getItem(this.pace); if (v !== null) k = Math.max(0, Math.min(PACE.length - 1, +v - 1 || 0)); } catch (e) { /* private mode */ } this.setStep(k); }   // one better than last time: it may have been a bad moment
    this._dts = new Float32Array(50); this._n = -30;                        // the first frames compile shaders; don't judge them
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (o.onLost) o.onLost(); else window.Arcade?.fail?.('The graphics context was lost.'); });
  }
  resize(w, h) {
    if (w) { this.w = w; this.h = h; }
    const t = TIERS[this.tier], pr = Math.min(devicePixelRatio || 1, t.pr, this.pixels ? Math.sqrt(this.pixels[this.tier] / (this.w * this.h)) : 9) * Math.sqrt(this.res);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(this.w, this.h, false);
    if (this.target.samples !== t.msaa) { this.target.samples = t.msaa; this.target.dispose(); }
    this.composer.setPixelRatio(pr); this.composer.setSize(this.w, this.h);
    this.ao.enabled = this.useAO && t.ao;
    this.dof.enabled = this.useDof && t.dof && t.ao;     // depth of field reads the AO pass's depth buffer
    this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix();
  }
  setStep(k) { this.step = k; [this.tier, this.res] = PACE[k]; }
  // The player's own choice: a tier, or null to go back to following the frame rate.
  choose(tier) { this.locked = tier !== null; this.res = 1; if (this.locked) this.tier = tier; else { this.setStep(0); this._base = this._held = 0; } this._n = -20; this.resize(); }
  // Lower one step at a time while frames are slow. Two steps that change nothing mean the picture is not what
  // holds the frame rate back (a 50 Hz screen, a power saver, a busy machine), so they are taken back.
  follow(dt) {
    if (dt > 1) return;                                  // the tab was away
    if (++this._n <= 0) { this._wait = (this._wait || 0) + dt; if (this._wait > 1.5) this._n = 0; return; } this._wait = 0;
    if (this._n === 1) this._sum = 0; this._sum += dt; this._dts[this._n - 1] = dt; if (this._n < 36 && (this._n < 9 || this._sum < 1)) return;   // about a second, however slow
    const n = this._n, typical = this._dts.slice(0, n).sort()[n >> 1]; this._n = 0;
    if (this._held && typical < this._held * 1.25) return; this._held = 0;
    if (this._base && typical > this._base * 0.93) { if (++this._idle >= 2) { this.setStep(this._from); this._held = typical; this._base = 0; this._n = -20; this.save(); this.resize(); return; } }
    else { this._base = typical; this._from = this.step; this._idle = 0; }
    if (typical > SLOW && this.step < PACE.length - 1) { this.setStep(Math.min(PACE.length - 1, this.step + (typical > 1 / 26 ? 2 : 1))); this._n = -4; this.save(); this.resize(); } else this._base = 0;
  }
  save() { try { localStorage.setItem(this.pace, this.step); } catch (e) { /* private mode */ } }
  // Steps down when frames are slow; never back up, so it can't oscillate.
  adapt(dt) {
    // by the real clock: games cap the time step they pass, which would hide how slow a slow machine is
    if (this.pace && !this.locked) { const now = performance.now(), real = (now - (this._at || now)) / 1000; this._at = now; if (dt > 0 && real > 0) this.follow(real); return; }
    if (this.locked || this.tier === 0 || dt > 0.25) return;
    if (++this._n <= 0) return;
    this._dts[this._n - 1] = dt;
    if (this._n < 50) return;
    const typical = this._dts.sort()[25]; this._n = 0;    // the median: a few hitches must not cost quality for good
    if (typical > 1 / 45) { this.tier--; this._n = -20; this.resize(); }
  }
  // Compile every material before the first frame. Where the browser can, the work happens off the
  // main thread, so the loading screen keeps moving; otherwise this returns straight away.
  async warm(ms = 8000) {
    const r = this.renderer, was = r.getRenderTarget();
    r.setRenderTarget(this.target);         // programs differ between the canvas and the HDR target
    let done; try { done = r.compileAsync(this.scene, this.camera); } finally { r.setRenderTarget(was); }
    await Promise.race([done, new Promise((ok) => setTimeout(ok, ms))]);
  }
  flash(a) { this.lens.uniforms.flash.value.w = a; }
  render(dt) {
    this.adapt(dt); this.time += dt;
    this.lens.uniforms.time.value = this.time;
    if (this.dof.enabled) {
      const u = this.dof.uniforms;
      u.tDepth.value = this.ao.normalRenderTarget.depthTexture;
      u.near.value = this.camera.near; u.far.value = this.camera.far;
      const k = this.h / 800;                            // same look at every window size
      u.texel.value.set(k / this.w, k / this.h);
    }
    this.composer.render(dt);
  }
}

// Pull the camera back along `dir` until every point sits inside the viewport minus `pad` (px),
// then shift the lens so the points are centred in that free area.
const _v = new THREE.Vector3();
export function fitCamera(cam, points, target, dir, w, h, pad) {
  const top = pad.top || 0, bottom = pad.bottom || 0, left = pad.left || 0, right = pad.right || 0;
  const aw = Math.max(0.1, (w - left - right) / w), ah = Math.max(0.1, (h - top - bottom) / h);
  cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix();
  const n = dir.clone().normalize();
  let lo = 0.5, hi = 400, box;
  const bounds = (d) => {
    cam.position.copy(target).addScaledVector(n, d); cam.lookAt(target); cam.updateMatrixWorld(true);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of points) { _v.copy(p).applyMatrix4(cam.matrixWorldInverse); if (_v.z > -0.05) return null; _v.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
    return { x0, x1, y0, y1 };
  };
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, b = bounds(m); if (b && (b.x1 - b.x0) / 2 <= aw && (b.y1 - b.y0) / 2 <= ah) hi = m; else lo = m; }
  box = bounds(hi);
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  const wx = (left - right) / w, wy = (bottom - top) / h;
  cam.setViewOffset(w, h, (cx - wx) * w / 2, -(cy - wy) * h / 2, w, h);
  return hi;
}
