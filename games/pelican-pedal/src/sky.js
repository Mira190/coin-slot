// Morning sky after rain, the light it gives, and the sea under the pier.
import { THREE, V, rng, smooth, clamp } from './lib.js';
import { pbr, noise, fbm, cells } from '../../../arcade/gfx/kit.js';
import { SD_GLSL } from './path.js';
import { SUN } from './pelican.js';

export const SUNDIR = V(0.60, 0.50, -0.62).normalize(), SEA = -2.35, HAZE = new THREE.Color(0.55, 0.67, 0.78);

const SKY = `
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.0), f.x), f.y); }
  float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
  float cum(vec2 p){ float b = fb(p * 0.55 + 7.3); return fb(p + 0.6 * vec2(b, fb(p * 1.3 + 2.0))) * 0.75 + b * 0.35; }
  vec3 skyCol(vec3 v, vec3 sd, float t, float disc){
    float y = max(v.y, 0.0), mu = dot(v, sd);
    vec3 zen = vec3(0.06, 0.17, 0.46), mid = vec3(0.17, 0.37, 0.70), hz = vec3(0.56, 0.69, 0.81);
    vec3 c = mix(mix(hz, mid, smoothstep(0.0, 0.22, y)), zen, smoothstep(0.12, 0.75, y));
    float g = max(mu, 0.0); c += vec3(1.0, 0.82, 0.58) * (pow(g, 6.0) * 0.09 + pow(g, 40.0) * 0.28 + pow(g, 400.0) * 1.6);
    c = mix(c, vec3(1.0, 0.9, 0.76), exp(-y * 9.0) * pow(g, 2.0) * 0.4);
    // broken cumulus, lit from the sun's side, flat grey bases, thinning overhead
    vec2 p = v.xz / (y + 0.13) * 0.62 + vec2(t * 0.004 + 1.7, 3.1), dl = normalize(sd.xz) * 0.16;
    float d = cum(p), dn = smoothstep(0.60, 0.76, d + 0.05 * smoothstep(0.5, 0.05, y)), sh = clamp((cum(p + dl) - d) * 3.2 + 0.5, 0.0, 1.0);
    vec3 lit = vec3(1.18, 1.12, 1.04) + vec3(1.0, 0.8, 0.55) * pow(g, 5.0) * 0.9 * (1.0 - dn * 0.6), dk = vec3(0.40, 0.46, 0.56);
    vec3 cl = mix(lit, dk, sh * smoothstep(0.1, 0.9, dn) * 0.95 + 0.05);
    c = mix(c, cl, dn * smoothstep(0.015, 0.09, y) * 0.93);
    float ci = fb(vec2(v.x * 3.0 + v.z, v.z * 9.0 - v.x * 2.0) / (y + 0.3) + 11.0); c = mix(c, vec3(1.0, 1.0, 1.02), smoothstep(0.55, 0.85, ci) * smoothstep(0.2, 0.6, y) * 0.16);
    c = mix(c, vec3(${HAZE.r}, ${HAZE.g}, ${HAZE.b}) * 1.04 + vec3(0.28, 0.2, 0.1) * pow(g, 4.0), exp(-y * 26.0) * 0.85);
    return c + vec3(1.0, 0.93, 0.8) * disc * smoothstep(0.99985, 0.99995, mu) * 60.0;
  }`;

const waves = [[0.92, -0.39, 17, 0.17], [0.55, -0.83, 9.5, 0.1], [0.99, 0.12, 6.1, 0.055], [0.2, -0.98, 4.1, 0.036], [0.75, 0.66, 2.7, 0.02]];
const WAVE = `const vec4 W[5] = vec4[5](${waves.map(([x, z, l, a]) => { const k = Math.PI * 2 / l; return `vec4(${(x * k).toFixed(4)}, ${(z * k).toFixed(4)}, ${Math.sqrt(9.8 * k).toFixed(4)}, ${a.toFixed(4)})`; }).join(', ')});
  float calm(float d){ return mix(0.3, 1.0, smoothstep(-6.0, 10.0, d)); }`;
// the same swell on the CPU, for boats, buoys and gulls that float on it
export function seaHeight(x, z, t, amp = 1) { let y = 0; for (const [dx, dz, l, a] of waves) { const k = Math.PI * 2 / l; y += a * Math.sin(k * (dx * x + dz * z) - Math.sqrt(9.8 * k) * t); } return SEA + y * amp; }

export function buildSky(stage) {
  const { scene, renderer } = stage, U = { time: { value: 0 }, sd: { value: SUNDIR } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...U, disc: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float time, disc; uniform vec3 sd; ${SKY} void main(){ vec3 v = normalize(d), c = skyCol(v, sd, time, disc); if (v.y < 0.0) c = mix(c, vec3(0.2, 0.29, 0.34), smoothstep(-0.02, -0.12, v.y)); gl_FragColor = vec4(c, 1.0); }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), mat); dome.frustumCulled = false; dome.renderOrder = -1; dome.userData.noAO = true; scene.add(dome);
  // probe: the same sky without the disc, over a sea-coloured floor
  const es = new THREE.Scene(), em = mat.clone(); em.uniforms = { time: { value: 0 }, sd: U.sd, disc: { value: 0 } }; es.add(new THREE.Mesh(dome.geometry, em));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 200).texture; pm.dispose(); scene.environmentIntensity = 0.8;
  scene.fog = new THREE.FogExp2(HAZE, 0.0019);
  const sun = new THREE.DirectionalLight(0xffe9c8, 6.0); sun.castShadow = true; const sc = sun.shadow; sc.camera.near = 1; sc.camera.far = 90; sc.bias = -0.00025; sc.normalBias = 0.018; sc.radius = 2.2; scene.add(sun, sun.target);
  SUN.dir.value.copy(SUNDIR); SUN.col.value.set(1.6, 1.42, 1.12);
  const fr = V(), sx = V().crossVectors(V(0, 1, 0), SUNDIR).normalize(), sy = V().crossVectors(SUNDIR, sx).normalize();
  return { dome, sun, U,
    // shadow box centred ahead of the camera, snapped to its own texels so edges don't crawl
    aim(p, half) { const size = stage.tier >= 2 ? 4096 : 2048; if (sc.mapSize.x !== size) { sc.mapSize.set(size, size); if (sc.map) { sc.map.dispose(); sc.map = null; } } const c = sc.camera; if (c.right !== half) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); }
      const k = half * 2 / size, a = Math.round(p.dot(sx) / k) * k, b = Math.round(p.dot(sy) / k) * k, d = p.dot(SUNDIR); fr.set(0, 0, 0).addScaledVector(sx, a).addScaledVector(sy, b).addScaledVector(SUNDIR, d); sun.target.position.copy(fr); sun.position.copy(fr).addScaledVector(SUNDIR, 45); },
    update(t) { U.time.value = t; mat.uniforms.time.value = t; } };
}

export function buildSea(stage) {
  const { scene } = stage;
  // chop: ridged noise, sharp at the crests. alpha holds foam lace.
  const ridge = (u, v) => { const a = fbm(u, v, 7, 5, 3), b = 1 - Math.abs(fbm(u + 0.3, v, 9, 5, 17) * 2 - 1); return a * 0.55 + b * b * 0.5; };
  const chop = pbr({ size: 512, bump: 1.5, height: ridge, aniso: 8 }).normalMap;
  const foam = pbr({ size: 512, height: () => 0, color: (u, v) => { const w = (fbm(u, v, 6, 4, 9) - 0.5) * 0.12, a = cells(u + w, v + w, 9, 5).edge, b = cells(u - w, v + w, 21, 8).edge, l = clamp((1 - smooth(0.0, 0.2, a)) * 0.75 + (1 - smooth(0, 0.28, b)) * 0.5); return [l, fbm(u, v, 5, 5, 40), noise(u, v, 40, 2)]; } }).map; foam.colorSpace = THREE.NoColorSpace; foam.needsUpdate = true;
  // a grid that is fine near the pier and stretches to the horizon
  const N = 230, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, f = (a, c) => { const s = Math.sign(a), m = Math.abs(a); return c + s * (m * 105 + Math.pow(m, 9) * 3800); }; for (let i = 0; i < p.count; i++) p.setXYZ(i, f(p.getX(i), 0), 0, f(p.getZ(i), -40)); g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ color: 0x0b3a44, roughness: 0.1, metalness: 0 }), U = { time: { value: 0 }, tChop: { value: chop }, tFoam: { value: foam }, sunDir: SUN.dir };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float time; varying vec3 vW; varying float vH; ${SD_GLSL}\n${WAVE}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vec2 wp = (modelMatrix * vec4(position, 1.0)).xz; float am = calm(sdLoop(wp)) * (1.0 - smoothstep(70.0, 220.0, length(wp + vec2(0.0, 40.0)))); float hh = 0.0;
        for (int i = 0; i < 5; i++) { float ph = dot(W[i].xy, wp) - W[i].z * time; hh += W[i].w * sin(ph); transformed.xz += normalize(W[i].xy) * cos(ph) * W[i].w * 0.8 * am; } transformed.y += hh * am; vH = hh * am; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float time; uniform sampler2D tChop, tFoam; uniform vec3 sunDir; varying vec3 vW; varying float vH; ${SD_GLSL}\n${WAVE}\nvec3 seaN; float foamK, distK, sdK;`)
      .replace('#include <map_fragment>', `
        vec2 wp = vW.xz; sdK = sdLoop(wp); float cam = length(cameraPosition - vW); distK = smoothstep(12.0, 220.0, cam); float am = calm(sdK);
        vec2 sl = vec2(0.0); for (int i = 0; i < 5; i++) { float ph = dot(W[i].xy, wp) - W[i].z * time; sl += W[i].xy * W[i].w * cos(ph); } sl *= am * (1.0 - distK * 0.6);
        vec2 a = texture2D(tChop, wp / 7.3 + time * vec2(0.021, -0.013)).xy + texture2D(tChop, wp.yx / 4.1 + time * vec2(-0.027, 0.019)).xy - 1.0, b = texture2D(tChop, wp / 1.63 + time * vec2(0.05, 0.034)).xy - 0.5, c = texture2D(tChop, wp / 31.0 + time * vec2(-0.006, 0.008)).xy - 0.5;
        sl += (a * 0.42 + b * 0.3 * (1.0 - smoothstep(6.0, 60.0, cam)) + c * 0.55) * mix(0.55, 1.0, am) * (1.0 - distK * 0.55); seaN = normalize(vec3(sl.x, 1.0, sl.y) * vec3(-1.0, 1.0, -1.0));
        // foam: on crests outside, along the wall, round the piles and in drifting streaks
        vec2 fu = wp / 5.2 + sl * 0.12; vec3 f1 = texture2D(tFoam, fu + time * 0.006).rgb, f2 = texture2D(tFoam, wp / 2.3 - time * 0.01).rgb;
        float wall = smoothstep(3.6, 0.2, abs(wp.y + 3.4) + (f1.g - 0.5) * 3.0 + sin(time * 0.9 + wp.x * 0.16) * 0.7), pier = smoothstep(1.9, 0.0, abs(abs(sdK) - 2.1) + (f1.g - 0.5) * 1.6) * 0.5 * smoothstep(-3.0, 2.0, sdK + 2.0);
        float crest = smoothstep(0.13, 0.3, vH + (f1.g - 0.5) * 0.28) * smoothstep(0.0, 6.0, sdK), drift = smoothstep(0.52, 0.72, texture2D(tFoam, wp / 34.0 + time * 0.002).g) * 0.42 * smoothstep(-4.0, 4.0, sdK);
        foamK = clamp((wall * 1.1 + crest * 0.9 + pier + drift) * (0.2 + 1.15 * max(f1.r, f2.r * 0.7)), 0.0, 1.0) * (1.0 - smoothstep(60.0, 260.0, cam));
        // body colour: bottle green, lighter over the sand by the wall and where light comes through a crest
        float shal = smoothstep(-16.0, -2.0, wp.y); vec3 body = mix(vec3(0.007, 0.05, 0.066), vec3(0.03, 0.12, 0.108), shal); body = mix(body, vec3(0.02, 0.1, 0.105), smoothstep(-2.0, -10.0, sdK) * 0.6);
        vec3 vd = normalize(cameraPosition - vW); float sss = pow(max(0.0, dot(-vd, normalize(vec3(sunDir.x, 0.0, sunDir.z)))), 3.0) * max(0.0, vH + 0.12) * 2.2; body += vec3(0.02, 0.11, 0.085) * (sss + max(0.0, sl.x * sunDir.x + sl.y * sunDir.z) * 0.3);
        diffuseColor.rgb = mix(body, vec3(0.86, 0.9, 0.9), foamK);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.07, 0.42, distK), 0.75, foamK);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(seaN, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', `
        outgoingLight -= max(reflectedLight.directSpecular - vec3(2.6, 2.4, 2.0), 0.0);
        { // the deck is flat and known, so its reflection can be found without a second render
          vec3 r = reflect(-normalize(cameraPosition - vW), seaN); float k = 2.0 / max(r.y, 0.02); vec2 hp = vW.xz + r.xz * k; float d = abs(sdLoop(hp)), on = smoothstep(90.0, 30.0, length(cameraPosition - vW)) * smoothstep(3.3, 2.3, d) * smoothstep(16.0, 7.0, k) * smoothstep(0.02, 0.08, r.y);
          outgoingLight -= reflectedLight.indirectSpecular * distK * 0.5 * (1.0 - foamK); outgoingLight -= reflectedLight.indirectSpecular * on * 0.9; outgoingLight += vec3(0.02, 0.016, 0.012) * on;
          float land = smoothstep(-0.5, 0.5, r.z) * smoothstep(0.42, 0.16, r.y / max(0.2, r.z)) * smoothstep(-45.0, -5.0, vW.z); outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.62, 0.58, 0.55), land * (1.0 - foamK)); }
        #include <opaque_fragment>`);
  };
  const sea = new THREE.Mesh(g, m); sea.position.y = SEA; sea.receiveShadow = true; sea.frustumCulled = false; sea.userData.noAO = true; scene.add(sea);
  return { mesh: sea, U };
}
