// Sunrise, the cloud sea, distant peaks, shafts of light and drifting mist.
import { THREE, fbm, cells, noise, clamp, smooth, rng } from '../../../arcade/gfx/kit.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SEA, SUN, KEY, SKY } from './air.js';
const f3 = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;

function billow() {                                             // R: cauliflower heights, G: fine wisps
  const N = 512, d = new Uint8Array(N * N * 4), B = 128, L = new Float32Array(B * B);
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) L[y * B + x] = fbm(x / B, y / B, 3, 4, 101);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4, w = (L[(y >> 2) * B + (x >> 2)] - 0.5) * 0.12;
    const a = 1 - clamp(cells(u + w, v - w, 6, 103).d1), b = 1 - clamp(cells(u - w, v + w, 14, 107).d1), c = 1 - clamp(cells(u, v, 33, 111).d1);
    const h = L[(y >> 2) * B + (x >> 2)] * 0.55 + a * a * 0.42 + b * b * 0.2 + c * c * 0.09;
    d[i] = clamp(h * 0.95 - 0.05) * 255; d[i + 1] = fbm(u, v, 12, 5, 120) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const SKYV = 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';
const skyFrag = (disc) => `varying vec3 d; uniform sampler2D tB; uniform float time; ${SKY}
  void main(){ vec3 v = normalize(d), c = skyCol(vec3(v.x, max(v.y, 0.0), v.z)); float mu = max(dot(v, ${f3(SUN)}), 0.0);
    if (v.y > 0.0) {                                           // high combed cirrus, lit from below
      vec2 p = v.xz / (v.y + 0.11); mat2 r = mat2(0.86, 0.5, -0.5, 0.86); p = r * p;
      float w = texture2D(tB, vec2(p.x * 0.045 + time * 0.0006, p.y * 0.16)).g, f = texture2D(tB, vec2(p.x * 0.13, p.y * 0.6) + w * 0.12).g;
      float k = smoothstep(0.46, 0.74, w * 0.62 + f * 0.4) * smoothstep(0.02, 0.22, v.y) * 0.8;
      c = mix(c, c * 0.72 + vec3(0.62, 0.36, 0.26) * (0.35 + 1.5 * pow(mu, 5.0)) + 0.05, k);
      float bank = smoothstep(0.5, 0.72, texture2D(tB, vec2(atan(v.x, -v.z) * 0.42 + 0.13, v.y * 1.5 + 0.2)).r + 0.16 - v.y * 1.7) * smoothstep(0.0, 0.03, v.y);
      c = mix(c, skyCol(vec3(v.x, 0.02, v.z)) * vec3(0.80, 0.78, 0.86) + vec3(0.5, 0.26, 0.12) * pow(mu, 8.0), bank * 0.55); }
    ${disc ? 'c += vec3(34.0, 22.0, 12.0) * smoothstep(0.99955, 0.99975, mu) + vec3(2.6, 1.5, 0.75) * pow(mu, 1400.0);' : 'c += vec3(5.0, 3.0, 1.5) * pow(mu, 160.0);'}
    if (v.y < 0.0) c = mix(c, vec3(0.60, 0.50, 0.52), smoothstep(0.0, 0.25, -v.y) * 0.75);
    gl_FragColor = vec4(c, 1.0); }`;

export class Heavens {
  constructor(stage) {
    this.stage = stage; const { scene, renderer } = stage, tB = this.tex = billow();
    const U = this.u = { tB: { value: tB }, time: { value: 0 } };
    const ball = new THREE.SphereGeometry(1, 48, 32);
    this.sky = new THREE.Mesh(ball, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: SKYV, fragmentShader: skyFrag(true) }));
    this.sky.frustumCulled = false; this.sky.renderOrder = 5; this.sky.userData.noAO = true; scene.add(this.sky);
    { const s = new THREE.Scene(), m = new THREE.Mesh(ball, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: SKYV, fragmentShader: skyFrag(false) })); m.frustumCulled = false; s.add(m); const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(s, 0.02, 0.1, 10).texture; g.dispose(); }
    scene.environmentIntensity = 0.72; scene.fog = new THREE.FogExp2(0xcab0a8, 0.0036);

    // cloud sea: march the view ray into a layered height field, then march again toward the sun
    this.sea = new THREE.Mesh(new THREE.RingGeometry(1, 5200, 48, 6).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U,
      vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform sampler2D tB; uniform float time; ${SKY}
        const float DEEP = 58.0;
        float hgt(vec2 p, float l){ vec2 q = p + vec2(time * 1.4, time * 0.5);
          float a = textureLod(tB, q / 610.0, max(0.0, l - 3.0)).r, b = textureLod(tB, (q.yx + time * 0.5) / 178.0, max(0.0, l - 1.3)).r, c = textureLod(tB, (q + time * 0.8) / 47.0, l).r;
          return (a * 0.60 + b * 0.30 + c * 0.10) * 1.25; }
        void main(){
          vec3 rd = normalize(w - cameraPosition), L = ${f3(SUN)}; float t0 = length(w - cameraPosition), lod = log2(1.0 + t0 / 75.0 / max(0.12, sqrt(-rd.y)));
          vec3 p = w; float fine = exp(-t0 / 900.0), st = DEEP / 15.0 / max(-rd.y, 0.05), y = 0.0, h = 0.0; vec3 last = p;
          for (int i = 0; i < 18; i++) { h = (hgt(p.xz, lod) - 0.80) * DEEP; y = p.y - (${SEA.toFixed(1)}); if (y < h) break; last = p; p += rd * st * (0.35 + float(i) * 0.075); }
          for (int i = 0; i < 4; i++) { vec3 m = (p + last) * 0.5; float hm = (hgt(m.xz, lod) - 0.80) * DEEP; if (m.y - (${SEA.toFixed(1)}) < hm) p = m; else last = m; }
          float e = 2.0 + t0 * 0.012, h0 = hgt(p.xz, lod), hx = hgt(p.xz + vec2(e, 0.0), lod), hz = hgt(p.xz + vec2(0.0, e), lod);
          vec3 n = normalize(vec3((h0 - hx) * DEEP / e, 1.0, (h0 - hz) * DEEP / e)); n.y *= 1.0;
          float occ = 0.0; for (int i = 1; i < 7; i++) { float s = float(i) * float(i) * 1.6; vec2 q = p.xz + L.xz * s; occ += max(0.0, (hgt(q, lod + 0.6) - h0) * DEEP - s * 0.34) ; }
          float lit = exp(-occ * 0.16) * smoothstep(-0.45, 0.75, dot(n, normalize(L + vec3(0.0, 0.25, 0.0)))), crest = smoothstep(0.34, 0.86, h0), mu = max(dot(rd, L), 0.0);
          vec3 shade = mix(vec3(0.115, 0.135, 0.235), vec3(0.30, 0.31, 0.43), crest), sun = mix(vec3(0.62, 0.36, 0.25), vec3(1.06, 0.74, 0.52), crest);
          vec3 c = mix(shade, sun, lit) + vec3(1.0, 0.5, 0.22) * pow(mu, 7.0) * (0.25 + lit) * 0.7;
          vec3 hz2 = skyCol(normalize(vec3(rd.x, 0.012, rd.z))); c = mix(c, hz2, 1.0 - exp(-pow(t0 / 1500.0, 1.35)));
          gl_FragColor = vec4(c, 1.0); }` }));
    this.sea.position.y = SEA; this.sea.frustumCulled = false; this.sea.userData.noAO = true; this.sea.renderOrder = 4; scene.add(this.sea);
    this.peaks(scene, U); this.mist(scene, U); this.shafts(stage);

    const key = this.key = new THREE.DirectionalLight(0xffd2a2, 5.0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.035; key.shadow.radius = 2.2;
    Object.assign(key.shadow.camera, { left: -30, right: 30, top: 34, bottom: -30, near: 1, far: 150 }); scene.add(key, key.target);
  }
  peaks(scene, U) {
    const mat = new THREE.ShaderMaterial({ uniforms: U,
      vertexShader: 'varying vec3 w, n; varying float hh; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; hh = position.y; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w, n; varying float hh; uniform sampler2D tB; uniform float time; ${SKY}
        void main(){ vec3 N = normalize(n), q = w - cameraPosition; float d = length(q); q /= d;
          float a = texture2D(tB, w.xz / 210.0).g, b = texture2D(tB, vec2(w.x + w.z * 0.7, w.y) / 120.0).g; N = normalize(N + vec3(a - 0.5, (b - 0.5) * 0.6, b - a) * 0.75);
          float snow = smoothstep(0.50, 0.66, N.y + (a - 0.5) * 0.5 + (hh - 170.0) / 620.0), sun = max(0.0, dot(N, ${f3(KEY)}));
          vec3 alb = mix(vec3(0.17, 0.155, 0.16) * (0.7 + b * 0.7), vec3(0.80, 0.82, 0.88), snow);
          vec3 c = alb * (vec3(3.3, 2.0, 1.2) * sun + vec3(0.30, 0.38, 0.58) * (0.6 + 0.4 * N.y));
          vec3 air = skyCol(normalize(vec3(q.x, max(q.y, 0.0) * 0.5 + 0.02, q.z))); float k = 1.0 - exp(-pow(d / 1750.0, 1.2));
          float base = 1.0 - smoothstep(2.0, 62.0 + 70.0 * a, w.y - (${SEA.toFixed(1)}));
          c = mix(c, air, k); c = mix(c, mix(vec3(0.70, 0.60, 0.62), air, k), base * 0.95); gl_FragColor = vec4(c, 1.0); }` });
    this.range = new THREE.Group(); scene.add(this.range); const r = rng(9), make = (seed, H, R, sharp) => {
      const n = 120, g = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), u = x * 0.5 + 0.5, v = z * 0.5 + 0.5, wx = noise(u, v, 3, seed) - 0.5 + (noise(u, v, 9, seed + 2) - 0.5) * 0.3, wz = noise(u, v, 3, seed + 5) - 0.5 + (noise(u, v, 9, seed + 7) - 0.5) * 0.3, U2 = u + wx * 0.12, V2 = v + wz * 0.12; let rg = 0, am = 0.5, f = 4, wt = 1; for (let o = 0; o < 6; o++) { let q = 1 - Math.abs(noise(((U2 % 1) + 1) % 1, ((V2 % 1) + 1) % 1, f, seed + o * 3) * 2 - 1); q *= q * wt; wt = clamp(q * 2.2); rg += am * q; f *= 2; am *= 0.52; }
        const d = Math.hypot(x + wx * 0.5, (z + wz * 0.5) * 1.2), e = Math.max(0, 1 - d), pk = Math.pow(e, sharp); p.setXYZ(i, x * R, H * (pk * 0.72 + rg * (0.16 + 0.62 * pk) * smooth(0, 0.3, e) - 0.10), z * R); }
      g.computeVertexNormals(); return g; };
    const G = [make(3, 360, 300, 1.5), make(23, 470, 380, 1.7), make(47, 300, 360, 1.3)];
    for (const [x, z, k, s] of [[640, -900, 0, 1], [1080, -1250, 1, 1.15], [330, -1650, 1, 1.25], [-240, -1500, 2, 1.1], [1500, -700, 2, 1.3], [-820, -1350, 0, 1.4], [880, -2100, 0, 1.7], [-120, -2500, 1, 1.7], [1900, -1700, 1, 1.4], [1250, 150, 0, 1.2], [-1500, -2100, 2, 2]]) { const m = new THREE.Mesh(G[k], mat); m.position.set(x, SEA - 12, z); m.scale.setScalar(s); m.rotation.y = r() * 6; m.frustumCulled = false; m.userData.noAO = true; this.range.add(m); }
  }
  mist(scene, U) {                                               // soft banks sliding past below the parapet
    const n = 46, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), r = rng(31), a = new Float32Array(n * 4); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    for (let i = 0; i < n; i++) { const near = i % 3 === 0; a.set([near ? 9 + r() * 20 : 16 + r() * 90, near ? -9 - r() * 8 : -15 - r() * 9, r() * 260, near ? 15 + r() * 13 : 26 + r() * 34], i * 4); }
    g.setAttribute('at', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; this.mu = { tB: U.tB, time: U.time, z0: { value: 0 } };
    const m = this.mistM = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.mu,
      vertexShader: `attribute vec4 at; uniform float z0, time; varying vec2 u; varying float k, id; varying vec3 w; void main(){ u = uv; float z = z0 + 30.0 - mod(at.z + z0 + time * 1.1, 260.0); id = at.z;
        vec4 c = viewMatrix * vec4(at.x, at.y, z, 1.0); k = smoothstep(6.0, 26.0, -c.z) * smoothstep(230.0, 150.0, -c.z); c.xy += position.xy * vec2(1.0, 0.46) * at.w; w = vec3(at.x, at.y, z); gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform sampler2D tB; uniform float time; varying vec2 u; varying float k, id; varying vec3 w; ${SKY}
        void main(){ vec2 p = u * 2.0 - 1.0; float r = 1.0 - dot(p, p); if (r <= 0.0) discard; float n = texture2D(tB, u * vec2(0.42, 0.24) + vec2(id * 0.137, id * 0.071) + time * 0.004).r, f = texture2D(tB, u * vec2(0.9, 0.6) + id * 0.31 - time * 0.006).g;
          float a = smoothstep(0.16, 0.95, r * (0.45 + n * 0.75) + (f - 0.5) * 0.5) * k * 0.42; vec3 v = normalize(w - cameraPosition); float mu = max(dot(v, ${f3(SUN)}), 0.0);
          gl_FragColor = vec4(mix(vec3(0.56, 0.53, 0.64), vec3(1.15, 0.84, 0.64), clamp(u.y * 0.7 + n * 0.5 - 0.1, 0.0, 1.0)) + vec3(0.9, 0.45, 0.2) * pow(mu, 6.0) * 0.6, a); }` }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  }
  shafts(stage) {                                                // radial light through whatever stands before the sun
    const p = this.rays = new ShaderPass({ uniforms: { tDiffuse: { value: null }, sun: { value: new THREE.Vector3() }, asp: { value: 1 }, seed: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec3 sun; uniform float asp, seed;
        void main(){ vec4 b = texture2D(tDiffuse, vUv); vec2 d = sun.xy - vUv; float L = length(d * vec2(asp, 1.0)); d *= min(1.0, 0.75 / max(L, 1e-3)); float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + seed) * 43758.5453), s = 0.0, wt = 1.0, tw = 0.0;
          for (int i = 0; i < 26; i++) { vec2 q = vUv + d * (float(i) + j) / 26.0; vec2 in2 = step(vec2(0.0), q) * step(q, vec2(1.0)); vec3 c = texture2D(tDiffuse, clamp(q, 0.001, 0.999)).rgb; s += wt * smoothstep(1.45, 3.4, dot(c, vec3(0.4, 0.45, 0.15))) * (0.35 + 0.65 * in2.x * in2.y); tw += wt; wt *= 0.965; }
          float fall = exp(-L * 1.35); gl_FragColor = vec4(b.rgb + vec3(1.0, 0.60, 0.30) * (s / tw) * fall * sun.z * 0.6, b.a); }` });
    stage.composer.insertPass(p, 2); this.v = new THREE.Vector3();
  }
  update(t, focusZ) {                                            // call after the camera is placed
    const c = this.stage.camera, u = this.u; u.time.value = t; this.mu.z0.value = c.position.z; this.sky.position.copy(c.position); this.sea.position.x = c.position.x; this.sea.position.z = c.position.z;
    this.range.position.set(c.position.x, 0, c.position.z * 0.86);
    const k = this.key; k.target.position.set(0, 0, Math.round((focusZ - 19) * 4) / 4); k.position.copy(k.target.position).addScaledVector(KEY, 70);
    const v = this.v.copy(SUN).multiplyScalar(1000).add(c.position).project(c), f = c.getWorldDirection(new THREE.Vector3()).dot(SUN); const r = this.rays.uniforms;
    r.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, smooth(0.25, 0.75, f)); r.asp.value = c.aspect; r.seed.value = (t * 7) % 10; this.rays.enabled = f > 0.25 && this.stage.tier > 0;
  }
}
