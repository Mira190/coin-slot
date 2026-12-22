// Coil in 3D: an emerald tree boa in a raked-sand garden, late afternoon light through maples.
// World units are board cells; the board is centred on the origin, x right, z toward the viewer.
import { THREE, Stage, fitCamera, RoundedBoxGeometry, noise, fbm, cells, pbr, lerp3, wood, stone, studioEnv, glow, Batch, trs, Debris, Sparks, Fresh, blob, camShake, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';

const N = 20, HALF = N / 2;
const X = (cx) => cx + 0.5 - HALF, Z = (cy) => cy + 0.5 - HALF;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export default function create(canvas, { onLost }) {
  const stage = new Stage(canvas, {
    fov: 30, near: 1, far: 120, exposure: 1.02, onLost, aoRadius: 0.7,
    bloom: { strength: 0.16, radius: 0.5, threshold: 1.6 }, dof: { range: 9, falloff: 26, radius: 6 },
    lens: { vignette: 0.42, contrast: 1.07, saturation: 1.08, tint: [1.02, 1, 0.965] }
  });
  const { scene, camera, renderer } = stage;
  scene.background = new THREE.Color(0x10140c);
  scene.environment = studioEnv(renderer, [
    { pos: [0, 14, 0], size: [26, 26], color: 0xbcd4f0, power: 0.9 }, { pos: [-14, 9, 6], size: [9, 7], color: 0xffd9a6, power: 7 },
    { pos: [14, 5, -4], size: [10, 12], color: 0x6f8f4a, power: 0.8 }, { pos: [0, -12, 0], size: [30, 30], color: 0x9a7f58, power: 0.5 }], 0x1c2418, 0.04);
  scene.environmentIntensity = 0.62;
  const sun = new THREE.DirectionalLight(0xffdcae, 4.1);
  sun.position.set(-15, 19, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5.5; sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 2, far: 52 });
  scene.add(sun);

  buildGarden(scene);
  const snake = buildSnake(scene);
  const apple = buildApple(); scene.add(apple);
  const star = buildStar(); scene.add(star);
  const swallowed = { apple: apple.clone(), star: star.clone() }; scene.add(swallowed.apple, swallowed.star);

  const rockGeo = [1, 2, 3, 4].map(rock), rockMat = stone({ a: [0.2, 0.21, 0.2], b: [0.5, 0.5, 0.47], bump: 1.4, f: 8, size: 256 }); rockMat.vertexColors = true;
  const rocks = [];
  const debris = new Debris(scene, new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 220, { floor: 0, gravity: V(0, -13, 0) });
  const sparks = new Sparks(scene, 200), fresh = new Fresh();

  // dust in the light shafts
  const motes = Array.from({ length: 60 }, () => ({ x: Math.random() * 26 - 13, y: 0.5 + Math.random() * 5, z: Math.random() * 26 - 13, s: Math.random() * 6 }));

  const pts = [[-HALF - 0.5, 0, -HALF - 0.5], [HALF + 0.5, 0, -HALF - 0.5], [-HALF - 0.5, 0, HALF + 0.5], [HALF + 0.5, 0, HALF + 0.5]].map((p) => V(...p));
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(V(0, 1, 0), 0), tmp = V(0, 0, 0), base = V(0, 0, 0);

  return {
    stage, camera,
    layout(w, h, pad) {
      const steep = w < h ? 1.9 : 1.32;
      const d = fitCamera(camera, pts, V(0, 0, 0.2), V(0, steep, 1), w, h, pad);
      base.copy(camera.position); stage.dof.uniforms.focus.value = d; stage.dof.uniforms.range.value = w < h ? 14 : 9;
    },
    pick(nx, ny) { ray.setFromCamera({ x: nx, y: ny }, camera); return ray.ray.intersectPlane(ground, tmp) ? { x: (tmp.x + HALF) * 20, y: 40 + (tmp.z + HALF) * 20 } : null; },
    project(lx, ly) { tmp.set(lx / 20 - HALF, 1.1, (ly - 40) / 20 - HALF).project(camera); return { x: (tmp.x + 1) / 2 * stage.w, y: (1 - tmp.y) / 2 * stage.h }; },
    update(s, dt, t) {
      camera.position.copy(base); camera.position.x += Math.sin(t * 0.13) * 0.18; camera.updateMatrixWorld();
      camShake(camera, s.shake * 0.14, t);
      snake.update(s, t);

      apple.visible = !!s.fruit;
      if (s.fruit) { const k = clamp((t - s.fruit.born) / 0.35), pop = k < 1 ? 1 + Math.sin(k * Math.PI) * 0.25 - (1 - k) ** 3 : 1; apple.position.set(X(s.fruit.x), 0, Z(s.fruit.y)); apple.scale.setScalar(Math.max(0.01, pop)); apple.rotation.y = s.fruit.x * 1.7 + s.fruit.y; }
      star.visible = !!s.gold;
      if (s.gold) {
        const f = clamp(s.gold.life / s.gold.max), k = clamp((t - s.gold.born) / 0.4);
        star.position.set(X(s.gold.x), 0.62 + Math.sin(t * 2.6) * 0.07, Z(s.gold.y)); star.rotation.set(0.25, t * 1.9, 0);
        star.scale.setScalar(k * (0.75 + 0.25 * f) * (f < 0.3 ? 0.85 + 0.15 * Math.sin(t * 22) : 1));
      }
      for (const [key, on] of [['apple', s.gulp && !s.gulp.gold], ['star', s.gulp && s.gulp.gold]]) {
        const m = swallowed[key]; m.visible = !!on && s.p < 0.95; if (m.visible) { m.position.set(X(s.gulp.x), 0.1, Z(s.gulp.y)); m.scale.setScalar(1 - s.p); }
      }

      while (rocks.length < s.stones.length) { const i = rocks.length, m = new THREE.Mesh(rockGeo[i % 4], rockMat); m.castShadow = m.receiveShadow = true; m.rotation.y = i * 2.1; scene.add(m); rocks.push(m); }
      rocks.forEach((m, i) => { const q = s.stones[i]; m.visible = !!q; if (!q) return; const k = clamp((t - q.born) / 0.35); m.position.set(X(q.x), (1 - k * k) * 5, Z(q.y)); });

      fresh.each(s.parts, (p) => {
        if (p.ring) return;
        const x = p.x / 20 - HALF, z = (p.y - 40) / 20 - HALF, gold = p.c === '#FFD23F' || p.c.startsWith('rgba(255,210');
        if (gold) sparks.spawn(x, 0.5, z, p.vx / 34, 2 + Math.random() * 3, p.vy / 34, 0xffc24a, 0.28, 0.8, -7);
        else debris.spawn(V(x, 0.3, z), V(p.vx / 36, 1.5 + Math.random() * 3, p.vy / 36), s.dead ? 0xb89a6a : 0xc23a26, 0.07 + Math.random() * 0.07, 1.1);
      });
      for (const m of motes) { m.x += dt * 0.12; m.y += Math.sin(t * 0.5 + m.s) * dt * 0.08; if (m.x > 13) m.x = -13; if (Math.random() < dt * 2) sparks.spawn(m.x, m.y, m.z, 0.1, 0.03, 0.05, 0x5a4326, 0.09, 1.6, 0, 0); }
      debris.update(dt); sparks.update(dt, stage.h);
      stage.flash(s.dead ? clamp(0.4 - s.deadT) : 0);
    }
  };
}

// ---------- the boa ----------
function snakeSkin() {
  // u runs around the body (0.5 = spine), v along it; diamond scales with a white dorsal ladder
  const U = 26, L = 16;
  const scale = (u, v) => {
    const a = u * U, b = v * L, row = Math.floor(b * 2), off = row % 2 ? 0.5 : 0;
    let best = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const r = row + j, o = ((r % 2) + 2) % 2 ? 0.5 : 0, cx = Math.round(a - o) + o + i, cy = (r + 0.5) / 2;
      const d = Math.abs(a - cx) * 1.0 + Math.abs(b - cy) * 1.0; if (d < best) { best = d; id = ((cx * 7.3 + ((r + L * 2) % (L * 2)) * 3.1) % 1 + 1) % 1; }
    }
    return { d: best, id };
  };
  const dorsal = (u, v) => { const w = Math.abs(u - 0.5) * 2, z = 0.03 + 0.15 * Math.pow(Math.abs(Math.sin(v * Math.PI * 2)), 7); return smooth(z + 0.03, z, w + (noise(u, v, 40, 3) - 0.5) * 0.06); };
  return pbr({ size: 512, bump: 0.9,
    height: (u, v) => { const s = scale(u, v); return Math.sqrt(clamp(1 - s.d * 1.75)) * 0.55 + noise(u, v, 128, 2) * 0.04; },
    color: (u, v) => {
      const s = scale(u, v), w = Math.abs(u - 0.5) * 2;
      let c = lerp3([0.035, 0.24, 0.075], [0.13, 0.46, 0.12], clamp(s.id * 0.55 + fbm(u, v, 6, 3) * 0.6 - 0.1));
      c = lerp3(c, [0.72, 0.7, 0.3], smooth(0.66, 0.9, w));                       // yellow belly
      c = lerp3(c, [0.86, 0.88, 0.74], dorsal(u, v) * 0.95);
      const edge = smooth(0.38, 0.56, s.d); return c.map((x) => x * (1 - edge * 0.62));
    },
    rough: (u, v) => { const s = scale(u, v); return 0.3 + smooth(0.35, 0.55, s.d) * 0.4 + noise(u, v, 50, 8) * 0.1; } });
}
function buildSnake(scene) {
  const skin = snakeSkin();
  const mat = new THREE.MeshPhysicalMaterial({ ...skin, roughness: 1, clearcoat: 0.55, clearcoatRoughness: 0.3, iridescence: 0.25, iridescenceIOR: 1.35 });
  mat.normalScale.set(1.1, 1.1);
  const RING = 18, MAXR = 1800, geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAXR * (RING + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array(MAXR * (RING + 1) * 2), idx = [];
  for (let i = 0; i < MAXR - 1; i++) for (let j = 0; j < RING; j++) { const a = i * (RING + 1) + j, b = a + RING + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const body = new THREE.Mesh(geo, mat); body.frustumCulled = false; body.castShadow = body.receiveShadow = true; scene.add(body);

  // head: a sphere pushed into a boa's blunt, wide-jawed wedge
  const hg = new THREE.SphereGeometry(1, 40, 28), hp = hg.attributes.position, hu = hg.attributes.uv;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
    const f = (x + 1) / 2, jaw = 0.4 + 0.12 * Math.sin(clamp(f * 1.35) * Math.PI) - 0.15 * smooth(0.55, 1, f);
    let ny = y * (y > 0 ? 0.31 - 0.11 * smooth(0.45, 1, f) : 0.2);
    if (y > 0) ny += 0.07 * Math.exp(-((Math.abs(z) - 0.62) ** 2) / 0.05 - ((x - 0.25) ** 2) / 0.08);   // brow ridge
    ny -= 0.022 * Math.exp(-((y + 0.12) ** 2) / 0.0035) * smooth(-0.35, 0.1, x);                        // mouth line
    hp.setXYZ(i, x * 0.6 + 0.06, ny, z * jaw);
    hu.setXY(i, 0.5 + Math.atan2(z, y) / (2 * Math.PI), x * 0.3 + 0.21);
  }
  hg.computeVertexNormals();
  const head = new THREE.Group(), skull = new THREE.Mesh(hg, mat); skull.castShadow = skull.receiveShadow = true; head.add(skull);
  const ec = document.createElement('canvas'); ec.width = 256; ec.height = 128; const x = ec.getContext('2d');
  x.fillStyle = '#1a1206'; x.fillRect(0, 0, 256, 128);
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 40); g.addColorStop(0, '#f6d257'); g.addColorStop(0.6, '#c98a1c'); g.addColorStop(1, '#3a2508'); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 40, 0, 7); x.fill();
  for (let i = 0; i < 70; i++) { x.strokeStyle = i % 2 ? 'rgba(90,50,5,.4)' : 'rgba(255,230,130,.35)'; const a = i / 70 * 6.283; x.beginPath(); x.moveTo(64 + Math.cos(a) * 9, 64 + Math.sin(a) * 9); x.lineTo(64 + Math.cos(a) * 37, 64 + Math.sin(a) * 37); x.stroke(); }
  x.fillStyle = '#050302'; x.beginPath(); x.ellipse(64, 64, 6, 32, 0, 0, 7); x.fill();
  const et = new THREE.CanvasTexture(ec); et.colorSpace = THREE.SRGBColorSpace;
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: et, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.03 });
  const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.098, 24, 18), eyeMat); e.position.set(0.24, 0.16, s * 0.355); e.rotation.y = s > 0 ? -Math.PI : 0; e.rotation.x = s * -0.35; head.add(e); return e; });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0a0d06, roughness: 0.6 });
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), dark); n.position.set(0.615, 0.075, s * 0.095); head.add(n); }
  const tongue = new THREE.Group(), tm = new THREE.MeshPhysicalMaterial({ color: 0x5a0d16, roughness: 0.3, clearcoat: 0.6 });
  const stem = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.3, 4, 8), tm); stem.rotation.z = Math.PI / 2; stem.position.x = 0.16; tongue.add(stem);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.17, 6), tm); f.rotation.set(0, -s * 0.35, -Math.PI / 2); f.position.set(0.4, 0.012, s * 0.03); tongue.add(f); }
  tongue.position.set(0.56, -0.02, 0); head.add(tongue); scene.add(head);

  const rings = [];
  return {
    update(s, t) {
      const C = s.snake, p = s.p;
      let hx = mix(X(C[1].x), X(C[0].x), p), hz = mix(Z(C[1].y), Z(C[0].y), p);
      if (s.dead) { const b = Math.sin(clamp(s.deadT / 0.25) * Math.PI) * 0.25; hx += s.dir.x * b; hz += s.dir.y * b; }
      const P = [[hx, hz]]; for (let i = 1; i < C.length; i++) P.push([X(C[i].x), Z(C[i].y)]);
      if (!s.grew && s.prevTail) P.push([mix(X(s.prevTail.x), X(C[C.length - 1].x), p), mix(Z(s.prevTail.y), Z(C[C.length - 1].y), p)]);
      // rounded corners: quadratic from midpoint to midpoint
      const step = Math.max(2, Math.min(7, Math.floor((MAXR - 40) / P.length)));
      rings.length = 0;
      const push = (x, z) => { const l = rings[rings.length - 1]; if (!l) rings.push([x, z, 0]); else { const d = Math.hypot(x - l[0], z - l[1]); if (d > 0.004) rings.push([x, z, l[2] + d]); } };
      push(P[0][0], P[0][1]);
      for (let i = 1; i < P.length - 1; i++) {
        const a = i === 1 ? P[0] : [(P[i - 1][0] + P[i][0]) / 2, (P[i - 1][1] + P[i][1]) / 2], c = P[i], b = i === P.length - 2 ? P[i + 1] : [(P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2];
        for (let k = 1; k <= step; k++) { const u = k / step, v = 1 - u; push(v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]); }
      }
      if (P.length === 2) push(P[1][0], P[1][1]);
      const n = Math.min(MAXR, rings.length), len = rings[n - 1][2];
      for (let i = 0; i < n; i++) {
        const a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)], q = rings[i];
        let tx = a[0] - b[0], tz = a[1] - b[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const sx = -tz, sz = tx, d = q[2];
        let r = 0.25 + 0.13 * smooth(0.2, 1.3, d); r *= 0.12 + 0.88 * Math.pow(clamp((len - d) / Math.min(4, len * 0.6)), 0.7);
        for (const w of s.pulses) { const e = d - w.pos; r += (w.big ? 0.2 : 0.14) * Math.exp(-e * e / 0.9); }
        r *= 1 + 0.02 * Math.sin(t * 2.2 - d * 0.7);
        const lift = 0.04 * smooth(1.2, 0, d);
        for (let j = 0; j <= RING; j++) {
          const th = j / RING * Math.PI * 2, cs = -Math.sin(th), up = -Math.cos(th), o = i * (RING + 1) + j;   // j = RING/2 -> spine
          pos[o * 3] = q[0] + sx * cs * r; pos[o * 3 + 1] = Math.max(0.012, r * 0.8 + up * r * 0.86) + lift; pos[o * 3 + 2] = q[1] + sz * cs * r;
          nor[o * 3] = sx * cs; nor[o * 3 + 1] = up; nor[o * 3 + 2] = sz * cs; uv[o * 2] = j / RING; uv[o * 2 + 1] = d * 0.42;
        }
      }
      geo.setDrawRange(0, (n - 1) * RING * 6); for (const k of ['position', 'normal', 'uv']) geo.attributes[k].needsUpdate = true;
      head.position.set(hx, 0.3 + (s.dead ? -0.06 : 0.015 * Math.sin(t * 2)), hz); head.rotation.set(s.dead ? 0.35 : 0, -s.headAng, s.dead ? 0 : 0.03);
      tongue.scale.set(Math.max(0.001, Math.sin(clamp(s.tongue) * Math.PI)), 1, 1); tongue.rotation.z = Math.sin(t * 40) * 0.12; tongue.visible = s.tongue > 0 && !s.dead;
      eyes.forEach((e) => { e.scale.y = s.blink || s.dead ? 0.35 : 1; });
      mat.color.setScalar(s.dead ? mix(1, 0.6, clamp(s.deadT * 2)) : 1);
    }
  };
}

// ---------- pickups ----------
function buildApple() {
  const g = new THREE.Group(), prof = [];
  for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI; prof.push(new THREE.Vector2(Math.max(0, Math.sin(a) * 0.4 * (1 + 0.1 * Math.cos(a - 0.4))), -Math.cos(a) * 0.36 - 0.13 * Math.exp(-((a - Math.PI) ** 2) / 0.12) + 0.06 * Math.exp(-(a * a) / 0.06))); }
  const skin = pbr({ size: 256, bump: 0.1, height: (u, v) => noise(u, v, 60),
    color: (u, v) => { const st = fbm(u, v, 40, 3, 4, 3); let c = lerp3([0.42, 0.02, 0.025], [0.78, 0.12, 0.05], smooth(0.35, 0.72, st)); c = lerp3(c, [0.82, 0.62, 0.18], smooth(0.74, 1, v) * smooth(0.35, 0.65, st) * 0.9); return noise(u, v, 90, 7) > 0.88 ? lerp3(c, [0.9, 0.75, 0.5], 0.5) : c; },
    rough: (u, v) => 0.3 + noise(u, v, 40) * 0.12 });
  const a = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), new THREE.MeshPhysicalMaterial({ ...skin, roughness: 1, clearcoat: 0.8, clearcoatRoughness: 0.16 })); a.position.y = 0.36; g.add(a);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.24, 7), new THREE.MeshStandardMaterial({ color: 0x3b2413, roughness: 0.9 })); stem.position.set(0.02, 0.68, 0); stem.rotation.z = -0.25; g.add(stem);
  const ls = new THREE.Shape(); ls.moveTo(0, 0); ls.quadraticCurveTo(0.12, 0.14, 0.34, 0); ls.quadraticCurveTo(0.12, -0.14, 0, 0);
  const lg = new THREE.ShapeGeometry(ls, 10), lp = lg.attributes.position; for (let i = 0; i < lp.count; i++) lp.setZ(i, -Math.abs(lp.getY(i)) * 0.5 + lp.getX(i) ** 2 * -0.5); lg.computeVertexNormals();
  const leaf = new THREE.Mesh(lg, new THREE.MeshPhysicalMaterial({ color: 0x4d8a2a, roughness: 0.45, side: THREE.DoubleSide, clearcoat: 0.3 })); leaf.rotation.x = -Math.PI / 2 + 0.3; leaf.position.set(0.03, 0.74, 0); g.add(leaf);
  g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); return g;
}
function buildStar() {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.19 : 0.42, a = Math.PI / 2 + i * Math.PI / 5; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
  const g = new THREE.Group(), geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 5 }); geo.translate(0, 0, -0.04);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: 0.17, emissive: 0x4a2400, emissiveIntensity: 0.7 })); m.castShadow = true; g.add(m);
  g.add(glow(0xffa42a, 2, 0.35)); return g;
}
function rock(seed) {
  const g = blob(0.5, 9), p = g.attributes.position, v = V(0, 0, 0), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const w = (a) => Math.sin(v.x * a + seed * 3) * Math.sin(v.y * a * 1.1 + seed) * Math.sin(v.z * a * 0.9 + seed * 2);
    let r = 0.47 + w(3.1) * 0.13 + w(7) * 0.05 + w(17) * 0.02 + Math.abs(w(5.3)) * 0.07; const flat = Math.sin(seed * 5 + v.x * 2) * 0.03; r += flat;
    p.setXYZ(i, v.x * r, v.y * r * 0.86 + 0.3, v.z * r);
  }
  g.computeVertexNormals(); const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const moss = smooth(0.5, 0.9, n.getY(i) + Math.sin(p.getX(i) * 23) * 0.12); col.set([mix(1, 0.42, moss), mix(1, 0.66, moss), mix(1, 0.2, moss)], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}

// ---------- the garden around the board ----------
function buildGarden(scene) {
  const r = rng(11);
  // Sand raked in a checker of alternating directions: the grid you steer on is part of the garden.
  const sand = pbr({ size: 1024, bump: 1.05, repeat: [HALF, HALF],
    height: (u, v) => {
      const a = u * 2, b = v * 2, odd = (Math.floor(a) + Math.floor(b)) % 2, c = odd ? a : b, fx = a % 1, fy = b % 1;
      const edge = Math.min(fx, 1 - fx, fy, 1 - fy), wob = (fbm(u, v, 8, 3, 2) - 0.5) * 0.05;
      const w2 = noise(u, v, 26, 31) * 0.5 + 0.5;
      return Math.pow(0.5 + 0.5 * Math.cos((c + wob * 1.6) * Math.PI * 2 * 4), 0.7) * 0.17 * w2 * smooth(0, 0.1, edge) + noise(u, v, 256, 5) * 0.05 + noise(u, v, 512, 6) * 0.07 + fbm(u, v, 7, 4, 8) * 0.12;
    },
    color: (u, v, h) => { const g = noise(u, v, 512, 6), k = noise(u, v, 300, 9); let c = lerp3([0.54, 0.475, 0.385], [0.8, 0.745, 0.645], clamp(h * 1.1 + g * 0.5)); if (k > 0.9) c = lerp3(c, [0.32, 0.27, 0.22], 0.55); if (k < 0.05) c = [0.93, 0.89, 0.8]; return c; },
    rough: () => 0.95 });
  const sg = new THREE.PlaneGeometry(N, N, 60, 60).rotateX(-Math.PI / 2), sp = sg.attributes.position, sc = new Float32Array(sp.count * 3);
  for (let i = 0; i < sp.count; i++) { const n = 0.72 + 0.42 * fbm(sp.getX(i) / N + 0.5, sp.getZ(i) / N + 0.5, 5, 4, 3); sc.set([n, n, n * 0.99], i * 3); }
  sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  const sandM = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ ...sand, roughness: 1, vertexColors: true })); sandM.receiveShadow = true; scene.add(sandM);

  // weathered timber edging
  const wm = wood({ dark: [0.1, 0.07, 0.05], light: [0.33, 0.25, 0.18], gloss: 0.62, repeat: [0.4, 3], seed: 5 }); wm.clearcoat = 0.05;
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.7, 10.6, 4, 0.09), wm), g = new THREE.Group(); b.position.set(HALF + 0.33, 0.06 + (k ? 0.015 : 0), k ? 5.32 : -5.32); b.rotation.z = (r() - 0.5) * 0.03;
    b.castShadow = b.receiveShadow = true; g.add(b); g.rotation.y = i * Math.PI / 2; scene.add(g);
    for (const e of [-4.9, 4.9]) { const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 12), boltMat); bolt.position.set(HALF + 0.33, 0.43, (k ? 5.32 : -5.32) + e); bolt.castShadow = true; g.add(bolt); }
  }

  // moss ground
  const mossT = pbr({ size: 512, repeat: [14, 14], bump: 1.7, height: (u, v) => { const c = cells(u, v, 34, 2); return clamp(1 - c.d1) * 0.4 + fbm(u, v, 7, 5, 4) * 0.6; },
    color: (u, v, h) => { const c = lerp3([0.05, 0.075, 0.02], [0.27, 0.35, 0.09], smooth(0.3, 0.75, h)); return lerp3(c, [0.3, 0.24, 0.11], smooth(0.6, 0.8, fbm(u, v, 5, 3, 12)) * 0.7); }, rough: () => 0.97 });
  const mg = new THREE.PlaneGeometry(90, 90, 150, 150).rotateX(-Math.PI / 2), mp = mg.attributes.position;
  const lie = (x, z) => { const d = Math.max(Math.abs(x), Math.abs(z)) - HALF - 0.6; return d < 0 ? -0.5 : -0.12 + smooth(0, 5, d) * (Math.sin(x * 0.5 + 1) * 0.3 + Math.sin(z * 0.63) * 0.3 + Math.sin(x * 1.3 + z * 1.1) * 0.12 + 0.35); };
  for (let i = 0; i < mp.count; i++) mp.setY(i, lie(mp.getX(i), mp.getZ(i))); mg.computeVertexNormals();
  const moss = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ ...mossT, roughness: 1 })); moss.receiveShadow = true; scene.add(moss);
  const outside = (span = 21) => { for (;;) { const x = (r() - 0.5) * span * 2.1, z = (r() - 0.5) * span * 1.7; if (Math.max(Math.abs(x), Math.abs(z)) > HALF + 0.9) return [x, z]; } };

  // grass tufts and ferns
  const bg = new THREE.PlaneGeometry(0.055, 0.62, 1, 4); bg.translate(0, 0.31, 0); const bp = bg.attributes.position;
  for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) / 0.62; bp.setX(i, bp.getX(i) * (1 - y * 0.92)); bp.setZ(i, y * y * 0.2); } bg.computeVertexNormals();
  const grass = new Batch(bg, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), 9000); const c = new THREE.Color();
  for (let i = 0; i < 640; i++) { const [x, z] = outside(); const s = 0.5 + r() * 0.9, y = lie(x, z); for (let k = 0; k < 14; k++) grass.add(trs(x + (r() - 0.5) * 0.4, y - 0.03, z + (r() - 0.5) * 0.4, (r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7, 1, s * (0.6 + r() * 0.7), 1), c.setHSL(0.2 + r() * 0.07, 0.5 + r() * 0.2, 0.14 + r() * 0.14)); }
  grass.end(); scene.add(grass);

  // boulders
  const bm = stone({ a: [0.16, 0.17, 0.165], b: [0.46, 0.46, 0.43], bump: 1.6, f: 7, seed: 4 }); bm.vertexColors = true;
  [[-13.6, -8.5, 4.6], [13.9, -7.2, 3.8], [14.6, 6.8, 5.2], [-14.2, 5.6, 3.1], [-5.5, -13.6, 3.6], [8, -14, 4.8], [-12.6, 9.6, 1.7], [12.4, 1.2, 1.5], [-15.6, -1.2, 5]].forEach(([x, z, s], i) => { const m = new THREE.Mesh(rock(i + 5), bm); m.scale.set(s, s * 0.8, s * 0.9); m.position.set(x, lie(x, z) - s * 0.16, z); m.rotation.y = i * 1.3; m.castShadow = m.receiveShadow = true; scene.add(m); });

  // fallen maple leaves, and the canopy that dapples the light (it only exists for the shadow map)
  const ms = new THREE.Shape(); for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 + i / 14 * Math.PI * 2, q = i % 2 ? 0.42 : [0.25, 0.62, 0.86, 1, 0.86, 0.62, 0.25][(i / 2) % 7]; ms[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q * 0.26, Math.sin(a) * q * 0.26); }
  const leafG = new THREE.ShapeGeometry(ms).rotateX(-Math.PI / 2), lp = leafG.attributes.position; for (let i = 0; i < lp.count; i++) lp.setY(i, (lp.getX(i) ** 2 + lp.getZ(i) ** 2) * 0.9); leafG.computeVertexNormals();
  const leaves = new Batch(leafG, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 }), 320);
  for (let i = 0; i < 260; i++) { const [x, z] = outside(17); leaves.add(trs(x, lie(x, z) + 0.06 + r() * 0.05, z, (r() - 0.5) * 0.7, r() * 6.3, (r() - 0.5) * 0.7, 0.8 + r() * 0.9), c.setHSL(0.01 + r() * 0.07, 0.75, 0.2 + r() * 0.16)); }
  leaves.end(); scene.add(leaves);
  const canopy = new Batch(leafG, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), 900, { color: false, receive: false }); canopy.userData.noAO = true;
  for (let i = 0; i < 26; i++) { const cx = -12 + (r() - 0.5) * 34, cz = 6 + (r() - 0.5) * 32, k = 20 + r() * 14; for (let j = 0; j < k; j++) canopy.add(trs(cx + (r() - 0.5) * 3.4, 14 + r() * 2, cz + (r() - 0.5) * 3.4, r() * 1.2, r() * 6, r() * 1.2, 1.3 + r() * 1.3)); }
  canopy.end(); scene.add(canopy);
}
const boltMat = new THREE.MeshStandardMaterial({ color: 0x3a3530, metalness: 0.9, roughness: 0.55 });
