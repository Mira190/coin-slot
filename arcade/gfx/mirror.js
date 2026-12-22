// Planar reflections for wet ground, polished floors and water. Call update() once per frame before
// rendering, then wet(material, mirror, ...) blends the mirrored scene in by roughness and fresnel.
import * as THREE from 'three';
import { SOUND_PIXEL } from './stage.js';

const plane = new THREE.Plane(), n = new THREE.Vector3(0, 1, 0), q = new THREE.Vector4(), clip = new THREE.Vector4();

export class Mirror {
  constructor(stage, { y = 0, scale = 0.5, hide = [] } = {}) {
    this.stage = stage; this.y = y; this.scale = scale; this.hide = hide; this.enabled = true;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = false;
    this.matrix = new THREE.Matrix4(); this.flip = new THREE.Matrix4();
    this.uniforms = { tMirror: { value: this.rt.texture }, mirrorMat: { value: this.matrix }, mirrorOn: { value: 1 }, mTime: { value: 0 } };
  }
  update() {
    const { renderer: r, scene, camera } = this.stage;
    this.uniforms.mTime.value = this.stage.time;
    const on = this.enabled && this.stage.tier > 0; this.uniforms.mirrorOn.value = on ? 1 : 0; if (!on) return;
    const k = this.scale * r.getPixelRatio(), w = Math.max(2, Math.floor(this.stage.w * k)), h = Math.max(2, Math.floor(this.stage.h * k));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    camera.updateMatrixWorld();
    // reflect the camera about y, then flip x in view space so triangle winding stays the same
    this.flip.set(1, 0, 0, 0, 0, -1, 0, 2 * this.y, 0, 0, 1, 0, 0, 0, 0, 1);
    this.cam.matrixWorld.multiplyMatrices(this.flip, camera.matrixWorld).multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    this.cam.matrix.copy(this.cam.matrixWorld); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert();
    this.cam.projectionMatrix.copy(camera.projectionMatrix); this.cam.near = camera.near; this.cam.far = camera.far;
    this.cam.projectionMatrix.elements[8] *= -1;                                   // lens shift is mirrored with x
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse);
    // oblique near plane: drop everything under the surface
    plane.setFromNormalAndCoplanarPoint(n, new THREE.Vector3(0, this.y - 0.02, 0)).applyMatrix4(this.cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const p = this.cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();

    const was = this.hide.map((o) => o.visible); this.hide.forEach((o) => { o.visible = false; });
    const shadow = r.shadowMap.autoUpdate, tm = r.toneMapping, old = r.getRenderTarget();
    if (this.warm) r.shadowMap.autoUpdate = false; this.warm = true;              // first frame has to create the shadow maps
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam);
    r.setRenderTarget(old); r.shadowMap.autoUpdate = shadow; r.toneMapping = tm;
    this.hide.forEach((o, i) => { o.visible = was[i]; });
  }
}

// Patch a MeshStandard/Physical material. `mask` is GLSL returning 0..1 wetness from vec2 wp (world xz);
// `ripple` is GLSL returning a small vec2 slope. `uniforms` feed both.
export function wet(material, mirror, { mask = 'return 1.0;', ripple = 'return vec2(0.0);', uniforms = {}, decl = '', darken = 0.45, strength = 1, blur = 5, distort = 0.06, f0 = 0.03 } = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mirror.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 mirrorMat; varying vec4 vMir; varying vec3 vWp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 mwp = modelMatrix * vec4(transformed, 1.0); vWp = mwp.xyz; vMir = mirrorMat * mwp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tMirror; uniform float mirrorOn, mTime; varying vec4 vMir; varying vec3 vWp; ${SOUND_PIXEL} ${decl}
      float wetMask(vec2 wp){ ${mask} } vec2 wetRipple(vec2 wp){ ${ripple} }`)
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat wetK = wetMask(vWp.xz); vec2 wetR = wetRipple(vWp.xz); diffuseColor.rgb *= mix(1.0, ${darken.toFixed(3)}, wetK);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.05, wetK * wetK);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nvec3 wetN = normalize((viewMatrix * vec4(-wetR.x, 1.0, -wetR.y, 0.0)).xyz); normal = normalize(mix(normal, wetN, wetK));')
      .replace('#include <opaque_fragment>', `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix), vd = normalize(cameraPosition - vWp);
          vec2 uv = vMir.xy / vMir.w + wn.xz * ${distort.toFixed(3)};
          float fr = ${f0.toFixed(3)} + (1.0 - ${f0.toFixed(3)}) * pow(1.0 - clamp(dot(wn, vd), 0.0, 1.0), 5.0);
          float lod = roughnessFactor * ${blur.toFixed(2)};
          vec3 mr = min(soundPixel(textureLod(tMirror, clamp(uv, 0.002, 0.998), lod).rgb), vec3(6.0));
          // low quality has no mirror, and the environment map does not know what stands in the way of the sky
          { vec3 sky = reflectedLight.indirectSpecular, kept = min(sky * (1.0 - 0.75 * wetK), vec3(0.25)); outgoingLight -= (sky - kept + max(reflectedLight.directSpecular - 0.5, 0.0)) * (1.0 - mirrorOn); }
          float k = mirrorOn * ${strength.toFixed(3)} * (1.0 - smoothstep(0.45, 0.8, roughnessFactor));
          outgoingLight -= (reflectedLight.indirectSpecular + max(reflectedLight.directSpecular - 1.5, 0.0)) * k;      // the mirror replaces the environment map
          outgoingLight = mix(outgoingLight, outgoingLight * (1.0 - fr) + mr * fr, k); }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'wet' + mask + ripple + darken + strength + blur + distort + f0;
  return material;
}
