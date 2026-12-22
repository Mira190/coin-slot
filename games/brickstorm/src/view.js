// Brickstorm in 3D: cast-glass, ceramic and steel bricks on a slab of polished black marble.
// 20 game pixels = 1 unit; the field lies on the xz plane, x right, z toward the player.
import { THREE, Stage, fitCamera, RoundedBoxGeometry, noise, fbm, pbr, lerp3, brushed, studioEnv, wood, glowTexture, Batch, trs, Debris, Sparks, Fresh, camShake, clamp, smooth } from '../../../arcade/gfx/kit.js';
import { Mirror, wet } from '../../../arcade/gfx/mirror.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), X = (x) => (x - 200) / 20, Z = (y) => (y - 325) / 20;
const TINT = { '#FF5D73': 0xd4101c, '#FF9A3D': 0xe85208, '#FFD23F': 0xf0a50c, '#5CF2A5': 0x18a558, '#3DDCFF': 0x0e9ac8, '#6E8BFF': 0x2548d8, '#FF7BC8': 0xd6307c, '#9467FF': 0x5a35b8 };
const CAP = { wide: 0x18a558, multi: 0x0e9ac8, slow: 0xf0a50c, life: 0xe0202c };

export default function create(canvas, { onLost }) {
  const stage = new Stage(canvas, {
    fov: 30, near: 2, far: 150, exposure: 1.05, onLost, aoRadius: 0.6, aoIntensity: 0.7,
    bloom: { strength: 0.26, radius: 0.6, threshold: 1.5 }, dof: { range: 13, falloff: 34, radius: 6 },
    lens: { vignette: 0.42, contrast: 1.06, saturation: 1.08, tint: [1.01, 1, 0.985] }
  });
  const { scene, camera, renderer } = stage;
  scene.background = new THREE.Color(0x08090c); scene.fog = new THREE.Fog(0x08090c, 60, 120);
  scene.environment = studioEnv(renderer, [
    { pos: [-12, 13, -6], size: [6, 16], color: 0xffe2bd, power: 3 }, { pos: [13, 12, -2], size: [4, 18], color: 0xbfd6ff, power: 2.6 },
    { pos: [0, 16, -16], size: [22, 3], color: 0xffffff, power: 2.4 }, { pos: [0, 18, 6], size: [10, 3], color: 0xffeedd, power: 1.3 }], 0x101217, 0.01);
  scene.environmentIntensity = 0.8;
  const key = new THREE.SpotLight(0xffe6cc, 1700, 90, 0.5, 0.7, 2); key.position.set(-14, 30, -12); key.target.position.set(0, 0, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 0.03; key.shadow.bias = -0.0003; key.shadow.camera.near = 12; key.shadow.camera.far = 70; scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x9db8ff, 0.45); fill.position.set(12, 10, 10); scene.add(fill);

  // marble slab
  // two families of hairline veins on a drifting diagonal, thick only where they cross a fault
  const vein = (u, v) => { const wx = (fbm(u, v, 3, 4, 3) - 0.5) * 0.5, wy = (fbm(u, v, 3, 4, 17) - 0.5) * 0.5, a = Math.abs(fbm(u + v + wx, v + wy, 5, 4, 9) - 0.5), b = Math.abs(fbm(u + wy, v - u + wx, 9, 3, 21) - 0.5), fault = smooth(0.5, 0.72, fbm(u, v, 4, 3, 40)); return Math.max((1 - smooth(0, 0.004 + 0.012 * fault, a)) * (0.25 + 0.75 * fault), (1 - smooth(0, 0.006, b)) * 0.3 * smooth(0.4, 0.6, fbm(u, v, 5, 3, 52))); };
  const marble = new THREE.MeshPhysicalMaterial({ ...pbr({ size: 1024, bump: 0.03, height: (u, v) => fbm(u, v, 40, 3) * 0.2, color: (u, v) => { const k = vein(u, v), cloud = fbm(u, v, 6, 6, 6); return lerp3(lerp3([0.12, 0.125, 0.14], [0.19, 0.195, 0.212], smooth(0.2, 0.8, cloud) * 0.7 + noise(u, v, 90, 8) * 0.3), [0.66, 0.6, 0.5], k * 0.85); }, rough: (u, v) => 0.1 + noise(u, v, 60, 12) * 0.03 }), roughness: 1, clearcoat: 0, specularIntensity: 0.12 });
  const mirror = new Mirror(stage, { y: 0, scale: 0.5 }); wet(marble, mirror, { mask: 'return 0.0;', darken: 1, distort: 0.012, blur: 7, f0: 0.13 }); { const w0 = marble.onBeforeCompile; marble.onBeforeCompile = (s, r) => { w0(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.0;'); }; }   // the lamp itself never shows in the polish
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), marble); floor.geometry.attributes.uv.array.forEach((v, i, a) => { a[i] = v * 5; }); floor.receiveShadow = true; scene.add(floor); mirror.hide.push(floor);

  // rails: brass on walnut, steel studs
  const brass = brushed({ color: 0x9c7d4a, rough: 0.3, repeat: [6, 1] }), steel = brushed({ color: 0xa9adb4, rough: 0.26 }), nut = wood({ repeat: [4, 0.4], gloss: 0.28, seed: 4 }), dark = new THREE.MeshPhysicalMaterial({ color: 0x0c0d10, roughness: 0.3, clearcoat: 0.6 });
  const bar = (w, h, d, m, x, y, z, r = 0.08) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  const L = 28.4, zc = 0.45; for (const s of [-1, 1]) { bar(0.9, 1.15, L, nut, s * 10.05, 0.57, zc, 0.14); bar(0.1, 0.9, L - 0.3, brass, s * 9.56, 0.52, zc, 0.03); bar(0.34, 0.06, L - 0.8, brass, s * 10.05, 1.16, zc, 0.02); for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.08, 20), steel); c.position.set(s * 10.05, 1.21, -12.4 + i * 3.7); scene.add(c); } }
  bar(21, 1.15, 0.9, nut, 0, 0.57, -14.25, 0.14); bar(19.2, 0.9, 0.1, brass, 0, 0.52, -13.8, 0.03); bar(18.6, 0.06, 0.34, brass, 0, 1.16, -14.25, 0.02);
  bar(19.1, 0.05, 1.4, dark, 0, 0.02, 13.6, 0.02); const redL = new THREE.PointLight(0xff2a18, 0, 26, 1.6); redL.position.set(0, 1.6, 12.6); scene.add(redL);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc27a).multiplyScalar(1.7) })); strip.position.set(0, 0.92, -13.72); scene.add(strip);

  // bricks
  const geo = new RoundedBoxGeometry(1.8, 0.74, 0.8, 5, 0.1);
  const glass = new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.7 });
  glass.onBeforeCompile = (s) => {   // light gathers at the edges of cast glass, and the core stays deep
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vN; flat varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vN = normal; vS = 0.0;\n#ifdef USE_INSTANCING\nvS = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 437.5);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL, vN; flat varying float vS;').replace('#include <opaque_fragment>', `{ float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); vec3 q = abs(vL) / vec3(0.9, 0.37, 0.4);
      float top = step(0.5, abs(normalize(vN).y)), rim = max(min(q.x, q.z), max(min(q.x, q.y), min(q.y, q.z))), edge = smoothstep(0.7, 0.98, rim);
      vec3 d = diffuseColor.rgb; vec2 w = vL.xz * vec2(3.2, 5.0) + vS * 19.0; float swirl = 0.5 + 0.5 * sin(w.x + 1.8 * sin(w.y + 1.3 * sin(w.x * 1.7)));
      vec3 deep = d * d * 0.5; vec3 body = mix(deep, d * 0.42, 0.25 + 0.5 * swirl * top) + d * (0.5 * pow(1.0 - nv, 2.0) + 0.55 * edge); body += d * 0.32 * (1.0 - top) * smoothstep(0.4, -0.3, vL.y);
      float bub = 0.0; for (int i = 0; i < 2; i++) { vec2 g = vL.xz * (7.0 + 5.0 * float(i)) + vS * 7.0, id = floor(g), f = fract(g) - 0.5; float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5); float l = length(f - (vec2(fract(h * 71.0), fract(h * 37.0)) - 0.5) * 0.6); bub += step(0.78, h) * smoothstep(0.035, 0.0, abs(l - 0.07)); }
      body += d * bub * 0.5 * top; float lum = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(0.02, dot(d, vec3(0.333)));
      vec3 gloss = max(outgoingLight - reflectedLight.directDiffuse - reflectedLight.indirectDiffuse, 0.0); outgoingLight = body * (0.34 + 0.66 * min(lum, 1.3)) + min(gloss, vec3(1.6)) * 0.42; }\n#include <opaque_fragment>`);
  };
  const crackle = (deep) => pbr({ size: 256, repeat: [1, 1], bump: deep ? 1.6 : 0.2, height: (u, v) => { const a = Math.abs(fbm(u, v, 5, 4, 8) - 0.5); return deep ? smooth(0, 0.035, a) : 0.5 + fbm(u, v, 6, 3) * 0.3; }, color: (u, v) => { const a = Math.abs(fbm(u, v, 5, 4, 8) - 0.5), k = deep ? smooth(0, 0.03, a) : 1, s = noise(u, v, 90, 3) > 0.9 ? 0.7 : 1; return [k * s, k * s, k * s]; }, rough: () => 0.2 });
  const cer = new THREE.MeshPhysicalMaterial({ ...crackle(false), roughness: 1, clearcoat: 1, clearcoatRoughness: 0.05 }), cerX = new THREE.MeshPhysicalMaterial({ ...crackle(true), roughness: 1, clearcoat: 0.6, clearcoatRoughness: 0.1 });
  const bG = new Batch(geo, glass, 90), bC = new Batch(geo, cer, 90), bX = new Batch(geo, cerX, 90), bS = new Batch(geo, steel, 40), stud = new Batch(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 14), dark, 160), band = new Batch(new RoundedBoxGeometry(1.36, 0.03, 0.16, 2, 0.01), brass, 90);
  scene.add(bG, bC, bX, bS, stud, band);
  const col = {}; for (const [k, v] of Object.entries(TINT)) col[k] = new THREE.Color(v); const c = new THREE.Color(), white = new THREE.Color(3, 2.8, 2.4), wc = new THREE.Color(1, 1, 1), violet = new THREE.Color(0x4a2f8a);

  // a long soft light over the table: seen only as sheen in the polish
  const soft = new THREE.Mesh(new THREE.PlaneGeometry(150, 110).rotateX(Math.PI / 2 + 0.35), new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; void main(){ vec2 q = abs(u - 0.5) * 2.0; float a = exp(-dot(q, q) * 2.6) * smoothstep(1.0, 0.7, max(q.x, q.y)); gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * a * 0.42, 1.0); }' })); soft.position.set(10, 46, -46); soft.userData.noAO = true; soft.visible = false; scene.add(soft);
  // the maker's side of the table: spare bricks, a rack of balls, a brass border let into the stone
  for (const s of [-1, 1]) { for (const [o, wd] of [[11.6, 0.07], [11.95, 0.03]]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(wd, 60).rotateX(-Math.PI / 2), brass); l.position.set(s * o, 0.012, 0); l.receiveShadow = true; scene.add(l); } }
  const spare = new Batch(geo, glass, 40), spareS = new Batch(geo, steel, 8); scene.add(spare, spareS); spare.begin(); spareS.begin(); const tints = Object.values(TINT);
  [[-14.6, 0, -8.6, 0.2, 0], [-14.2, 0, -7.6, 0.12, 0], [-14.5, 0.75, -8.1, 0.9, 3], [-16.9, 0, -8.9, -0.5, 4], [-16.4, 0, -6.6, 1.2, 2], [-13.9, 0, -4.9, -0.35, 5], [-15.4, 0, -3.2, 0.6, 6], [-17.6, 0, -4.4, 0.15, 1], [-13.6, 0, 1.2, 1.4, 7], [14.4, 0, 2.4, 0.3, 2], [14.9, 0, 3.6, 0.22, 2], [14.5, 0.75, 3.0, 1.0, 0], [16.8, 0, 1.4, -0.6, 4], [16.3, 0, 4.9, 0.9, 3], [14.0, 0, 6.6, -0.2, 5], [17.6, 0, -0.9, 0.5, 6], [13.9, 0, -9.4, 0.4, 1], [15.8, 0, -10.6, -0.3, 0]].forEach(([x, y, z, r, k]) => spare.add(trs(x, 0.375 + y, z, 0, r, 0), new THREE.Color(tints[k]))); spareS.add(trs(16.2, 0.375, -8.8, 0, 0.8)); spareS.add(trs(-15.8, 0.375, -0.6, 0, -0.4)); spare.end(); spareS.end();
  const rack = new THREE.Group(); { const b = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.5, 6.4, 4, 0.12), nut); b.position.y = 0.25; rack.add(b); for (let i = 0; i < 6; i++) { const cup = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 10, 32).rotateX(Math.PI / 2), brass); cup.position.set(0, 0.5, -2.5 + i); rack.add(cup); if (i !== 2) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 36, 24), new THREE.MeshPhysicalMaterial({ color: i === 4 ? 0xd9a441 : 0xffffff, metalness: 1, roughness: 0.08 })); m.position.set(0, 0.72, -2.5 + i); rack.add(m); } } } rack.traverse((o) => { o.castShadow = o.receiveShadow = true; }); rack.position.set(15.2, 0, -4.6); rack.rotation.y = 0.12; scene.add(rack);

  // paddle: machined body, enamel inlay, brass caps
  const pad = new THREE.Group(), body = new THREE.Mesh(new RoundedBoxGeometry(1, 0.56, 0.62, 6, 0.2), steel), inlay = new THREE.Mesh(new RoundedBoxGeometry(1, 0.06, 0.3, 4, 0.028), new THREE.MeshPhysicalMaterial({ color: 0xc81e28, roughness: 0.15, clearcoat: 1 })), caps = [-1, 1].map(() => new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.28, 10, 24).rotateZ(Math.PI / 2), brass)), rings = [-1, 1].map(() => new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 32).rotateY(Math.PI / 2), dark));
  pad.add(body, inlay, ...caps, ...rings); pad.traverse((o) => { o.castShadow = o.receiveShadow = true; }); pad.position.y = 0.34; scene.add(pad);

  // balls, capsules, effects
  const balls = new Batch(new THREE.SphereGeometry(0.3, 36, 24), new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, envMapIntensity: 1.6 }), 8); scene.add(balls);
  const trail = new Batch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 200, { cast: false, receive: false }); trail.userData.noAO = true; scene.add(trail);
  const lamps = [0, 1].map(() => { const l = new THREE.PointLight(0xffd9a8, 0, 9, 1.8); scene.add(l); return l; });
  const pill = new Batch(new THREE.CapsuleGeometry(0.24, 0.62, 10, 24).rotateZ(Math.PI / 2), glass, 4), pillR = new Batch(new THREE.TorusGeometry(0.255, 0.04, 10, 28).rotateY(Math.PI / 2), brass, 8); scene.add(pill, pillR);
  const debris = new Debris(scene, new THREE.TetrahedronGeometry(0.62, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1 }), 260, { floor: 0, gravity: V(0, -17, 0) }), sparks = new Sparks(scene, 300), fresh = new Fresh();
  const flash = new THREE.PointLight(0xffffff, 0, 12, 1.7); flash.position.y = 1.4; scene.add(flash); let fk = 0;

  const pts = [[-10.6, 0, -14.6], [10.6, 0, -14.6], [-10.6, 0, 13.4], [10.6, 0, 13.4]].map((p) => V(...p));
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), -0.35), tmp = V(0, 0, 0), base = V(0, 0, 0);
  return {
    stage, camera,
    layout(w, h, p) { const d = fitCamera(camera, pts, V(0, 0, 0), V(0, w < h ? 2.3 : 1.45, 1), w, h, p); base.copy(camera.position); scene.fog.near = d + 12; scene.fog.far = d + 80; stage.dof.uniforms.focus.value = d; stage.dof.uniforms.range.value = w < h ? 18 : 13; },
    pick(nx, ny) { ray.setFromCamera({ x: nx, y: ny }, camera); return ray.ray.intersectPlane(plane, tmp) ? { x: tmp.x * 20 + 200, y: tmp.z * 20 + 325 } : null; },
    project(lx, ly) { tmp.set(X(lx), 1, Z(ly)).project(camera); return { x: (tmp.x + 1) / 2 * stage.w, y: (1 - tmp.y) / 2 * stage.h }; },
    update(s, dt, t) {
      camera.position.copy(base); camera.position.x += Math.sin(t * 0.15) * 0.2; camera.updateMatrixWorld(); camShake(camera, s.shake * 0.5, t);
      for (const b of [bG, bC, bX, bS, stud, band]) b.begin();
      s.bricks.forEach((b, i) => {
        if (!b.alive) return; const x = X(b.x + b.w / 2), z = Z(b.y + b.h / 2), y = 0.375 + b.flash * 0.06;
        const m = trs(x, y, z, 0, 0, 0, 1 + b.flash * 0.03);
        if (b.kind === 'steel') { bS.add(m, c.copy(wc).lerp(white, b.flash * 0.5)); for (const [a, e] of [[-0.72, -0.24], [0.72, -0.24], [-0.72, 0.24], [0.72, 0.24]]) stud.add(trs(x + a, y + 0.38, z + e)); }
        else if (b.kind === 'tough') { c.copy(violet).lerp(white, b.flash * 0.7); (b.hp > 1 ? bC : bX).add(m, c); if (b.hp > 1) band.add(trs(x, y + 0.372, z)); }
        else bG.add(m, c.copy(col[b.col] || wc).multiplyScalar(0.94 + (i * 7 % 5) * 0.03).lerp(white, b.flash * 0.6));
      });
      for (const b of [bG, bC, bX, bS, stud, band]) b.end();

      const p = s.paddle, w = p.w / 20; pad.position.set(X(p.x), 0.34 - p.squash * 0.05, Z(554) + p.squash * 0.12); pad.rotation.z = clamp(-p.vx / 9000, -0.05, 0.05); body.scale.x = w - 0.75; inlay.scale.x = w - 1.1; inlay.position.y = 0.285; caps.forEach((o, i) => { o.position.x = (i ? 1 : -1) * (w / 2 - 0.42); }); rings.forEach((o, i) => { o.position.x = (i ? 1 : -1) * (w / 2 - 0.62); });

      balls.begin(); trail.begin(); lamps.forEach((l) => { l.intensity = 0; });
      s.balls.forEach((b, i) => {
        const x = X(b.x), z = Z(b.y); balls.add(trs(x, 0.32, z, t * 6, 0, t * 4)); if (lamps[i]) { lamps[i].position.set(x, 2, z); lamps[i].color.set(s.slow ? 0x8fd0ff : 0xffd9a8); lamps[i].intensity = 5; }
        b.trail.forEach((q, k) => { const a = 1 - k / b.trail.length; trail.add(trs(X(q.x), 0.3, Z(q.y), 0, 0, 0, 0.35 + a * 0.55), c.set(s.slow ? 0x5aa8ff : 0xffa550).multiplyScalar(a * a * 0.42)); });
        if (b.stuck && s.launchK !== null) trail.add(trs(x, 0.05, z, 0, 0, 0, 1.6 + s.launchK * 1.6), c.set(0xffb060).multiplyScalar(0.12 + 0.06 * Math.sin(t * 9)));
      }); balls.end(); trail.end();
      pill.begin(); pillR.begin(); for (const q of s.caps) { const x = X(q.x), z = Z(q.y); pill.add(trs(x, 0.42, z, t * 3.2, 0, 0), c.set(CAP[q.type])); pillR.add(trs(x - 0.2, 0.42, z, t * 3.2)); pillR.add(trs(x + 0.2, 0.42, z, t * 3.2)); if (Math.random() < dt * 14) sparks.spawn(x, 0.6, z, 0, 0.6, -1.5, CAP[q.type], 0.3, 0.5, 0); } pill.end(); pillR.end();

      let n = 0; fresh.each(s.parts, (q) => { const x = X(q.x), z = Z(q.y), tint = TINT[q.col]; n++; if (tint && Math.random() < 0.75) debris.spawn(V(x + (Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.4, z), V(q.vx / 38, 2.5 + Math.random() * 4.5, q.vy / 38), tint, 0.12 + Math.random() * 0.26, 1.5); else sparks.spawn(x, 0.5, z, q.vx / 26, 1 + Math.random() * 3, q.vy / 26, tint || 0xffd9a0, 0.2, 0.45, -9); if (n === 1) { flash.position.set(x, 1.4, z); flash.color.set(tint || 0xffe0b0); fk = tint ? 1 : 0.35; } });
      fk *= Math.exp(-dt * 9); flash.intensity = fk * 70; redL.intensity = s.redFlash * 70;
      debris.update(dt); sparks.update(dt, stage.h); soft.visible = true; mirror.update(); soft.visible = false;
    }
  };
}
