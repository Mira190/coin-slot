// Lantern Drift in 3D: a paper lantern over a still mountain lake, a little after moonrise.
// 40 game pixels = 1 unit; y = 0 is the water, x right, the camera looks along -z.
import { THREE, Stage, fitCamera, noise, fbm, pbr, lerp3, glow, glowTexture, Batch, trs, Sparks, Fresh, camShake, clamp, smooth, rng } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Mirror, wet } from '../../../arcade/gfx/mirror.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), X = (x) => (x - 180) / 40, Y = (y) => (566 - y) / 40, NODE = 0.92;

export default function create(canvas, { onLost }) {
  const stage = new Stage(canvas, {
    fov: 30, near: 1, far: 400, exposure: 1.15, onLost, ao: false,
    bloom: { strength: 0.3, radius: 0.7, threshold: 0.95 }, lens: { vignette: 0.4, contrast: 1.05, saturation: 1.05, tint: [0.99, 1, 1.02] }
  });
  const { scene, camera, renderer } = stage; const r = rng(12);
  scene.fog = new THREE.FogExp2(0x14202f, 0.0052);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: { value: 0 }, moonD: { value: V(0.24, 0.15, -1) }, moonR: { value: 0.036 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float time, moonR; uniform vec3 moonD; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); } float f(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main(){ vec3 v = normalize(d), m = normalize(moonD); float y = max(v.y, 0.0), k = max(dot(v, m), 0.0), a = acos(min(k, 1.0));
        vec3 c = mix(vec3(0.040, 0.075, 0.125), vec3(0.006, 0.012, 0.030), smoothstep(0.0, 0.34, y)) + vec3(0.09, 0.055, 0.035) * exp(-y * 16.0); c += vec3(0.20, 0.26, 0.36) * (0.34 * exp(-a * 11.0) + 0.09 * exp(-a * 3.2));
        vec2 sp = v.xy / max(0.2, -v.z) * 190.0, id = floor(sp); float s = h(id), star = step(0.985, s) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5)) * (0.65 + 0.35 * sin(time * 2.0 + s * 900.0)) * smoothstep(0.06, 0.2, y) * step(v.z, 0.0);
        // broken cloud sheet seen in perspective; thin edges light up around the moon, thick parts stay blue-grey
        vec2 q = v.xz / (y + 0.10) * vec2(0.75, 1.0) + vec2(time * 0.006, 0.0); float w = f(q * 0.7 + 3.0); float n1 = f(q * 1.25 + w * 1.3), n2 = f(q * 3.6 - w); float dn = smoothstep(0.42, 0.72, n1 * 0.74 + n2 * 0.26 + 0.05 * w) * smoothstep(0.015, 0.10, y);
        vec2 mq = m.xz / (m.y + 0.10) * vec2(0.75, 1.0) + vec2(time * 0.006, 0.0), tw = normalize(mq - q + 1e-4) * 0.10; float nb = f((q + tw) * 1.25 + w * 1.3); float lit = clamp(0.5 + (n1 - nb) * 4.5, 0.0, 1.0);
        float near = exp(-a * 5.5), thin = dn * (1.0 - dn) * 4.0; vec3 cl = vec3(0.030, 0.045, 0.072) * (0.7 + 0.9 * lit) + vec3(0.46, 0.52, 0.62) * (0.10 + 1.05 * near) * (lit * 0.45 + thin * 0.55) * (1.0 - 0.35 * dn);
        c += star * vec3(0.8, 0.9, 1.1) * (1.0 - dn);
        float disc = smoothstep(moonR, moonR - 0.0025, a); vec2 mp = (v.xy - m.xy) / moonR; float crater = f(mp * 1.7 + 7.0), fine = f(mp * 6.0 + 2.0); vec3 moonC = vec3(0.86, 0.82, 0.73) * (0.3 + 0.8 * smoothstep(0.3, 0.62, crater * 0.8 + fine * 0.2)) * (0.72 + 0.28 * sqrt(max(0.0, 1.0 - dot(mp, mp))));
        c = mix(c, moonC, disc); c = mix(c, cl + moonC * disc * 0.35, dn * (1.0 - 0.45 * disc)); gl_FragColor = vec4(c, 1.0); }` })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  let envSky; { const es = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), sky.material.clone()); m.material.vertexShader = 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; es.add(m); envSky = m.material; const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(es, 0.02).texture; g.dispose(); } scene.environmentIntensity = 1.0;
  const moon = new THREE.DirectionalLight(0xb9d0ff, 1.5); moon.position.set(26, 15, -6); scene.add(moon); const front = new THREE.DirectionalLight(0x8aa6cc, 0.5); front.position.set(-6, 9, 12); scene.add(front);

  // lake
  const water = new THREE.MeshStandardMaterial({ color: 0x05090d, roughness: 0.04 }), mirror = new Mirror(stage, { y: 0, scale: 0.6 });
  const U = { drift: { value: 0 }, ring: { value: new THREE.Vector4(0, 0, 9, 0) } };
  wet(water, mirror, { uniforms: U, decl: `uniform float drift; uniform vec4 ring; float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.0), f.x), f.y); }`,
    ripple: 'vec2 p = wp + vec2(drift, 0.0); float e = 0.08, t = mTime * 0.55; vec2 q = p * vec2(0.55, 1.5); float a = wn(q + t) + 0.5 * wn(q * 2.3 - t * 1.4); float bx = wn(q + vec2(e, 0) + t) + 0.5 * wn((q + vec2(e, 0)) * 2.3 - t * 1.4), bz = wn(q + vec2(0, e) + t) + 0.5 * wn((q + vec2(0, e)) * 2.3 - t * 1.4); vec2 g = vec2(bx - a, bz - a) / e * 0.045; vec2 d = wp - ring.xy; float l = length(d); g += d / (l + 0.01) * sin((l - ring.z * 3.0) * 7.0) * exp(-abs(l - ring.z * 3.0) * 1.6) * 0.3 * ring.w; return g;', distort: 0.1, blur: 4, darken: 1, f0: 0.05 });
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(500, 300).rotateX(-Math.PI / 2), water); lake.position.z = -120; scene.add(lake); mirror.hide.push(lake);

  // mountain ridges, each a displaced sheet with pines along the crest
  // spurs and gullies: ridged noise pushes the face in and out, strongest at mid height
  const relief = (u, k, seed) => { const a = 1 - Math.abs(fbm(u + k * 0.012, k * 0.3, 34, 3, seed * 5, 4) * 2 - 1), b = 1 - Math.abs(fbm(u - k * 0.01, k * 0.5, 90, 3, seed * 7, 8) * 2 - 1); return ((a - 0.75) * 0.62 + (b - 0.75) * 0.26) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, k * 0.9 + 0.05))); };
  const rockN = pbr({ size: 512, bump: 2.4, height: (u, v) => 0.6 * (1 - Math.abs(fbm(u, v, 7, 5, 3) * 2 - 1)) + 0.4 * fbm(u, v, 18, 4, 8), color: (u, v, h) => { const k = 0.55 + 0.5 * fbm(u, v, 10, 5, 4) - (h < 0.55 ? 0.12 : 0); return [k, k, k]; } }); for (const t of [rockN.map, rockN.normalMap]) t.repeat.set(1, 1);
  const rockMat = (col, h, seed) => { const m = new THREE.MeshStandardMaterial({ ...rockN, color: col, roughness: 0.95 }); m.onBeforeCompile = (s) => { s.uniforms.hh = { value: h }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vq, vnn;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvq = position; vnn = normal; vMapUv = vNormalMapUv = vec2(position.x, position.y * 1.25 - position.z * 0.4) / 21.0;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vq, vnn; uniform float hh;').replace('#include <map_fragment>', `#include <map_fragment>\nfloat up = normalize(vnn).y, tx = texture2D(map, vMapUv * 0.37).r; ${seed === 1 ? 'float sn = smoothstep(0.42, 0.72, vq.y / hh + (tx - 0.7) * 0.9 + (up - 0.5) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.78), sn);' : 'float tr = smoothstep(0.45, 0.8, tx); diffuseColor.rgb *= 0.55 + 0.7 * tr;'}`); }; m.customProgramCacheKey = () => 'rock' + (seed === 1); return m; };
  const ridges = [[-170, 27, 0x4a5665, 0.012, 1], [-105, 13.5, 0x2c3a3a, 0.03, 2], [-56, 5.6, 0x1a2a22, 0.09, 3]].map(([z, h, col, par, seed]) => {
    const W = 420, n = 420, g = new THREE.PlaneGeometry(W, 1, n, seed === 1 ? 44 : 26), p = g.attributes.position; const top = (x) => { const u = ((x / W + 0.5) % 1 + 1) % 1; return h * (0.25 + 0.95 * Math.pow(fbm(u, 0.3, 6, 5, seed * 9), 1.4) + 0.04 * noise(u, 0.5, 190, seed)); };
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = p.getY(i) + 0.5, u = x / W + 0.5; p.setXYZ(i, x, top(x) * k - 0.3, (1 - k) * h * 0.9 + relief(u, k, seed) * h); } g.computeVertexNormals();
    const grp = new THREE.Group(), m = new THREE.Mesh(g, rockMat(col, h, seed)); grp.add(m);
    if (seed > 1) { const pine = mergeGeometries([0, 1, 2, 3].map((i) => new THREE.ConeGeometry(0.34 - i * 0.07, 0.5, 6).translate(0, 0.35 + i * 0.27, 0))), b = new Batch(pine, new THREE.MeshStandardMaterial({ color: 0x0a1418, roughness: 1 }), 900, { cast: false }); for (let i = 0; i < 850; i++) { const x = (r() - 0.5) * W, k = 0.25 + r() * 0.75, s = (seed === 3 ? 1.5 : 1.9) * (0.6 + r() * 0.8); b.add(trs(x, top(x) * k - 0.5, (1 - k) * h * 0.9 + 0.2, 0, r() * 6, 0, s, s * 1.25, s)); } b.end(); grp.add(b); }
    grp.position.z = z; scene.add(grp); const twin = grp.clone(); twin.position.x = W; scene.add(twin); return { grp, twin, par, W };
  });
  const mist = Array.from({ length: 26 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6f8db5, transparent: true, opacity: 0.05 + r() * 0.06, depthWrite: false, fog: false })); s.position.set((r() - 0.5) * 110, 0.6 + r() * 2.2, -14 - r() * 70); s.scale.set(26 + r() * 26, 3 + r() * 3.5, 1); scene.add(s); return s; });

  // bamboo: one culm segment, repeated; leaves are bent blades
  const seg = new THREE.LatheGeometry([[0.205, 0], [0.185, 0.03], [0.18, 0.12], [0.18, 0.78], [0.19, 0.87], [0.212, 0.9], [0.205, 0.92]].map((p) => new THREE.Vector2(...p)), 20);
  const culm = new THREE.MeshPhysicalMaterial({ ...pbr({ size: 256, bump: 0.35, height: (u, v) => noise(u, v, 70, 3, 3) * 0.5 + fbm(u, v, 4, 3) * 0.3, color: (u, v) => { let c = lerp3([0.23, 0.36, 0.12], [0.44, 0.53, 0.2], fbm(u, v, 5, 4, 2)); c = lerp3(c, [0.68, 0.66, 0.5], (1 - smooth(0, 0.09, v)) * 0.8); return lerp3(c, [0.16, 0.14, 0.07], smooth(0.62, 0.8, fbm(u, v, 9, 4, 7)) * 0.6); }, rough: (u, v) => 0.34 + fbm(u, v, 8, 3) * 0.25 }), roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const stalks = new Batch(seg, culm, 900, { cast: false }), cut = new Batch(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), new THREE.MeshStandardMaterial({ color: 0xc9b98a, roughness: 0.8 }), 120, { cast: false });
  const lg = new THREE.PlaneGeometry(0.17, 1.15, 2, 6).translate(0, 0.575, 0); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 1.15; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, k * 0.92 + 0.08)) ** 0.7); p.setZ(i, -k * k * 0.38 + Math.abs(p.getX(i)) * 0.25); } lg.computeVertexNormals(); }
  const leaves = new Batch(lg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, color: 0x5f8f35 }), 1800, { cast: false }); scene.add(stalks, cut, leaves);
  const charm = new Batch(new THREE.BoxGeometry(0.26, 0.4, 0.03), new THREE.MeshStandardMaterial({ color: 0xb3261a, roughness: 0.7, emissive: 0x5a0d06 }), 24, { cast: false }); scene.add(charm);

  // the lantern
  const L = new THREE.Group(), prof = []; for (let i = 0; i <= 60; i++) { const k = i / 60, a = (k - 0.5) * 2; prof.push(new THREE.Vector2(0.205 + 0.235 * Math.pow(1 - Math.abs(a) ** 2.4, 0.62) + Math.abs(Math.sin(k * Math.PI * 9)) * 0.011, a * 0.4)); }
  const paper = pbr({ size: 512, bump: 0.5, height: (u, v) => fbm(u, v, 9, 5) * 0.5 + noise(u, v, 60, 3, 9) * 0.3, color: (u, v) => { const f = fbm(u, v, 12, 5, 4); const fib = noise(u, v, 90, 9, 14) > 0.8 ? 0.93 : 1; return [0.98 * (0.86 + f * 0.24) * fib, 0.63 * (0.78 + f * 0.36) * fib, 0.34 * (0.7 + f * 0.45) * fib]; } });
  const pm = new THREE.MeshStandardMaterial({ ...paper, roughness: 0.85, emissive: 0xffffff, emissiveMap: paper.map });
  pm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nfloat nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), hot = exp(-pow((vH + 0.13) * 5.2, 2.0)) * pow(nv, 3.0); float ph = abs(sin((vH / 0.8 + 0.5) * 28.274)), rib = 0.32 + 0.68 * smoothstep(0.02, 0.4, ph); totalEmissiveRadiance *= mix(vec3(0.62, 0.36, 0.2), vec3(1.0, 0.9, 0.74), clamp(hot * 1.3 + 0.35 * nv, 0.0, 1.0)) * (0.16 + 0.42 * nv * smoothstep(0.42, -0.1, vH) + 1.35 * hot) * rib;`); };
  const lac = new THREE.MeshPhysicalMaterial({ color: 0x120a08, roughness: 0.25, clearcoat: 1 }), gold = new THREE.MeshStandardMaterial({ color: 0xc9963a, metalness: 1, roughness: 0.3 }), silk = new THREE.MeshStandardMaterial({ color: 0xb21f16, roughness: 0.7, emissive: 0x3a0804 });
  const M = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; L.add(o); return o; };
  M(new THREE.LatheGeometry(prof, 64), pm, 0); M(new THREE.CylinderGeometry(0.2, 0.225, 0.075, 40), lac, 0.43); M(new THREE.CylinderGeometry(0.225, 0.19, 0.075, 40), lac, -0.43); for (const y of [0.4, 0.465, -0.4, -0.465]) M(new THREE.TorusGeometry(0.215, 0.011, 8, 40).rotateX(Math.PI / 2), gold, y); M(new THREE.TorusGeometry(0.085, 0.012, 8, 24), gold, 0.54);
  const tas = new THREE.Group(); tas.position.y = -0.47; L.add(tas); const tb = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; tas.add(o); }; tb(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6), silk, -0.07); tb(new THREE.SphereGeometry(0.05, 18, 14), gold, -0.16); for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28, o = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.36, 5), silk); o.position.set(Math.cos(a) * 0.026, -0.36, Math.sin(a) * 0.026); o.rotation.set(Math.sin(a) * 0.07, 0, -Math.cos(a) * 0.07); tas.add(o); }
  L.scale.setScalar(1.3); scene.add(L); const lamp = new THREE.PointLight(0xffb878, 40, 17, 1.7); scene.add(lamp); const halo = glow(0xffa860, 5.2, 0.12); scene.add(halo); const wash = glow(0xffa055, 3, 0.16); wash.scale.set(4, 0.9, 1); scene.add(wash);

  const sparks = new Sparks(scene, 260), fresh = new Fresh(), flies = Array.from({ length: 34 }, () => ({ x: r() * 34 - 17, y: 0.4 + r() * 5, z: -9 + r() * 12, s: r() * 9 }));
  const lotus = new Batch(new THREE.CircleGeometry(0.62, 28, 0.25, 5.8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1f4a2c, roughness: 0.45, side: THREE.DoubleSide }), 90, { cast: false }), pads = Array.from({ length: 80 }, () => { const far = r(), cx = Math.floor(r() * 9) * 9; return { x: cx + r() * 5.5, z: 1.5 - far * 9 + (r() < 0.35 ? 2.2 : -2.5), s: 0.5 + r() * 0.75, a: r() * 6 }; }); scene.add(lotus);
  const tmp = V(0, 0, 0), base = V(0, 0, 0), c = new THREE.Color(), look = V(0, 6.9, 0); let ring = 9, tone = 0, wasDead = false;
  const solid = (s) => (s[3] === 'a' ? 'rgb(' + s.slice(5, s.lastIndexOf(',')) + ')' : s);   // THREE.Color warns about alpha
  const hash = (n) => { const x = Math.sin(n * 91.7) * 4373.1; return x - Math.floor(x); };
  const culms = (x0, y0, y1, seed, up, t) => {
    for (let i = 0; i < 3; i++) { const h = hash(seed + i * 3.1), x = x0 + 0.22 + i * 0.455, z = (h - 0.5) * 0.7, th = 0.9 + h * 0.2, end = up ? y1 : y0, len = y1 - y0, n = Math.ceil(len / NODE) + 1, cutY = end + (up ? -1 : 1) * (i === 1 ? 0 : 0.05 + h * 0.16);
      for (let k = 0; k < n; k++) { let a = up ? cutY - (k + 1) * NODE : cutY + k * NODE; if (up ? a < -0.9 : a > 17.5) { break; } stalks.add(trs(x, a, z, 0, h * 6 + k, 0, th, 1, th), c.setScalar(0.72 + 0.4 * hash(seed + i + k * 0.7))); }
      cut.add(trs(x, cutY, z, 0, 0, 0, th * 1.02), c.setScalar(1));
      for (let k = 0; k < 4; k++) { const hy = hash(seed * 1.3 + i * 7 + k), y = cutY + (up ? -1 : 1) * (0.55 + hy * Math.min(len - 0.6, 5)); if (y < 0.4 || len < 1) continue; const a = hy * 40, sw = Math.sin(t * 1.3 + hy * 20) * 0.12; for (let q = 0; q < 3; q++) leaves.add(trs(x + Math.cos(a) * 0.18, y, z + Math.sin(a) * 0.18, 0.9 + q * 0.35 + sw, a + q * 0.8, (q - 1) * 0.5, 0.75 + hy * 0.4), c.setHSL(0.24 + hy * 0.05, 0.55, 0.42 + hy * 0.12)); } }
  };
  return {
    stage, camera,
    layout(w, h, p) { fitCamera(camera, [V(-4.1, 0, 0), V(4.2, 0, 0), V(0, -0.9, 0), V(0, 14.1, 0)], look, V(0, 0.045, 1), w, h, p); base.copy(camera.position); const tall = w < h; for (const m of [sky.material, envSky]) { m.uniforms.moonD.value.set(tall ? 0.05 : 0.235, tall ? 0.16 : 0.135, -1); m.uniforms.moonR.value = tall ? 0.03 : 0.036; } },
    pick: () => null,
    project(lx, ly) { tmp.set(X(lx), Y(ly), 0).project(camera); return { x: (tmp.x + 1) / 2 * stage.w, y: (1 - tmp.y) / 2 * stage.h }; },
    update(s, dt, t) {
      camera.position.copy(base); camera.position.y += Math.sin(t * 0.3) * 0.08; camera.updateMatrixWorld(); camShake(camera, s.shake * 0.18, t);
      const sc = s.scroll / 40; sky.material.uniforms.time.value = t; U.drift.value = sc;
      for (const q of ridges) { const o = -((sc * q.par * 6 + t * 0.02) % q.W); q.grp.position.x = o; q.twin.position.x = o + q.W; }
      for (const m of mist) { m.position.x -= dt * 0.35; if (m.position.x < -62) m.position.x += 124; }
      stalks.begin(); cut.begin(); leaves.begin(); charm.begin();
      for (const g of s.gates) { const x = X(g.x); if (x > 19 || x < -20) continue; const a = Y(g.y + g.gap / 2), b = Y(g.y - g.gap / 2); culms(x, -0.6, a, g.seed, true, t); culms(x, b, 17, g.seed + 40, false, t); if (g.bob) { charm.add(trs(x + 0.68, a - 0.7, 0.62, 0, 0, Math.sin(t * 3 + g.seed) * 0.16)); charm.add(trs(x + 0.68, b + 0.7, 0.62, 0, 0, Math.sin(t * 3 + g.seed) * 0.16)); } }
      stalks.end(); cut.end(); leaves.end(); charm.end();
      lotus.begin(); for (const q of pads) { let x = (q.x - sc) % 81; if (x < -40) x += 81; lotus.add(trs(x, 0.03, q.z, 0, q.a, 0, q.s), c.setScalar(0.7 + q.s * 0.3)); } lotus.end();

      const fl = 0.86 + 0.09 * Math.sin(t * 11) + 0.07 * Math.sin(t * 17.3 + 1), b = s.bright * fl; L.position.set(X(112), Y(s.y), 0); L.rotation.set(Math.sin(t * 0.9) * 0.05, t * 0.25, -s.ang); tas.rotation.z = (s.tassel || 0) * 0.5; pm.emissiveIntensity = 1.75 * b + 0.02;
      lamp.position.copy(L.position); lamp.intensity = 46 * b; halo.position.copy(L.position); halo.position.z = -0.5; halo.material.opacity = b; wash.position.set(L.position.x, 0.05, 0.5); wash.material.opacity = b * 0.6 * clamp(1 - L.position.y / 10);
      if (s.dead && !wasDead && s.deathKind === 'water') { ring = 0; for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3; sparks.spawn(L.position.x, 0.1, 0, Math.cos(a) * 1.8, 2 + Math.random() * 5, Math.sin(a) * 1.8, 0x8fb0d8, 0.16, 0.9, -10, 0.4); } } wasDead = s.dead; ring += dt; U.ring.value.set(L.position.x, 0, ring, ring < 2.5 ? Math.exp(-ring * 1.4) : 0);
      tone = s.flash;
      fresh.each(s.parts, (p) => sparks.spawn(X(p.x), Y(p.y), 0.4 + Math.random() * 0.4, p.vx / 40, -p.vy / 40, (Math.random() - 0.3) * 2, solid(p.col), 0.12 + (p.size || 2) * 0.045, Math.max(0.4, p.max || 0.6), -2.4, 1));
      if (b > 0.2 && Math.random() < dt * 5) sparks.spawn(L.position.x + (Math.random() - 0.5) * 0.3, L.position.y + 0.5, 0.1, -0.7, 0.5, 0, 0xff9a40, 0.07, 1.1, 0.5, 0.5);
      for (const f of flies) { f.x -= dt * 0.35; if (f.x < -18) f.x += 36; const k = Math.max(0, Math.sin(t * 1.4 + f.s * 3)) ** 3; if (k > 0.08 && Math.random() < 0.6) sparks.spawn(f.x + Math.sin(t * 0.7 + f.s) * 0.8, f.y + Math.sin(t * 0.9 + f.s * 2) * 0.5, f.z, 0, 0, 0, 0xc8e05a, 0.13 * k + 0.03, 0.09, 0, 0); }
      stage.flash(tone * 0.25); sparks.update(dt, stage.h); mirror.update();
    }
  };
}
