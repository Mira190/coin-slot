// Stackfall in 3D: glazed ceramic blocks dropping into a walnut and brass case on a craftsman's desk.
// World units are cells; the well is 10 x 20, x right, y up, centred on the origin, opening toward +z.
import { THREE, Stage, fitCamera, RoundedBoxGeometry, noise, fbm, pbr, lerp3, wood, brushed, studioEnv, glow, glowTexture, Batch, trs, Debris, Sparks, Fresh, camShake, clamp, mix, smooth, rng } from '../../../arcade/gfx/kit.js';

const COLS = 10, ROWS = 20, V = (x, y, z) => new THREE.Vector3(x, y, z);
const GLAZE = { I: 0x1f8fa8, O: 0xd99a1c, T: 0x6a3fa0, S: 0x3c8a4a, Z: 0xb52b2b, J: 0x2446a8, L: 0xc9591a };
const PIX = { '#3DDCFF': 'I', '#FFD23F': 'O', '#B07CFF': 'T', '#5CF2A5': 'S', '#FF5D73': 'Z', '#5B7CFF': 'J', '#FF9A3D': 'L' };

export default function create(canvas, { onLost }) {
  const stage = new Stage(canvas, {
    fov: 26, near: 2, far: 140, exposure: 1.08, onLost, aoRadius: 0.9,
    bloom: { strength: 0.22, radius: 0.6, threshold: 1.5 }, dof: { range: 3.5, falloff: 16, radius: 11 },
    lens: { vignette: 0.45, contrast: 1.06, saturation: 1.06, tint: [1.02, 1, 0.97] }
  });
  const { scene, camera, renderer } = stage;
  scene.background = new THREE.Color(0x0d0a08); scene.fog = new THREE.Fog(0x0d0a08, 55, 110);
  scene.environment = studioEnv(renderer, [
    { pos: [-9, 8, 7], size: [7, 9], color: 0xffd7a3, power: 6 }, { pos: [10, 4, 6], size: [2.2, 13], color: 0xcfe0ff, power: 5 },
    { pos: [0, 13, 2], size: [14, 5], color: 0xffecd0, power: 3 }, { pos: [0, -3, 14], size: [24, 6], color: 0x6a4a30, power: 0.6 }], 0x1b1410, 0.015);
  scene.environmentIntensity = 0.75;

  const key = new THREE.SpotLight(0xffd9a8, 2300, 90, 0.52, 0.7, 2); key.position.set(-15, 21, 25); key.target.position.set(0, -1, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0002; key.shadow.normalBias = 0.03; key.shadow.camera.near = 12; key.shadow.camera.far = 70; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x9db8ff, 0.7); rim.position.set(14, 10, 6); scene.add(rim);
  const inner = new THREE.PointLight(0xffc27a, 90, 40, 1.6); inner.position.set(0, ROWS / 2 + 1.5, 5); scene.add(inner);

  buildCase(scene);

  // blocks
  const glaze = pbr({ size: 256, bump: 0.16, height: (u, v) => fbm(u, v, 5, 4) * 0.7 + noise(u, v, 60, 4) * 0.05,
    color: (u, v) => { const n = fbm(u, v, 4, 4, 5), s = noise(u, v, 70, 9); const c = 0.8 + n * 0.32 - (s > 0.93 ? 0.35 : 0); return [c, c, c]; },
    rough: (u, v) => 0.16 + fbm(u, v, 6, 3, 2) * 0.16 });
  const blockMat = new THREE.MeshPhysicalMaterial({ ...glaze, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.07, sheen: 0 });
  const geo = new RoundedBoxGeometry(0.965, 0.965, 0.965, 5, 0.1);
  const settled = new Batch(geo, blockMat, 260), active = new Batch(geo, blockMat, 24), next = new Batch(geo, blockMat, 16);
  const ghostMat = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.2, roughness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.06, depthWrite: false });
  const ghost = new Batch(geo, ghostMat, 4, { cast: false }), edgeMat = new THREE.LineBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.65 });
  const ghostEdge = new THREE.LineSegments(new THREE.BufferGeometry(), edgeMat); ghostEdge.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3)); ghostEdge.frustumCulled = false;
  scene.add(settled, active, next, ghost, ghostEdge);
  const col = Object.fromEntries(Object.entries(GLAZE).map(([k, v]) => [k, new THREE.Color(v)])), tmpC = new THREE.Color(), hot = new THREE.Color(2.4, 1.9, 1.3), ash = new THREE.Color(0x4a4540);

  const debris = new Debris(scene, new THREE.TetrahedronGeometry(0.6, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 }), 220, { gravity: V(0, -20, 0), floor: -ROWS / 2 - 1.2 });
  const sparks = new Sparks(scene, 300), fresh = new Fresh();
  const flare = new THREE.PointLight(0xffd9a0, 0, 24, 1.8); flare.position.z = 3; scene.add(flare);
  const beam = new Batch(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: streakTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 8, { cast: false, receive: false }); beam.userData.noAO = true; scene.add(beam);
  const motes = Array.from({ length: 40 }, () => ({ x: Math.random() * 24 - 12, y: Math.random() * 24 - 10, z: 2 + Math.random() * 7, s: Math.random() * 6 }));

  const px = (c) => c - COLS / 2 + 0.5, py = (r, hid) => ROWS / 2 - 0.5 - (r - hid);
  const bounds = []; for (const x of [-6.3, 9.7]) for (const y of [-11, 11.1]) bounds.push(V(x, y, 1));
  const boundsM = []; for (const x of [-6, 8.9]) for (const y of [-11, 11.1]) boundsM.push(V(x, y, 1));
  const base = V(0, 0, 0), tmp = V(0, 0, 0), tgt = V(0.6, -0.2, 0); let sweep = 0, slam = 0, landT = 0, visY = null, lastPiece = null;

  return {
    stage, camera,
    layout(w, h, pad) { const d = fitCamera(camera, w < h ? boundsM : bounds, tgt, V(0.16, 0.1, 1), w, h, pad); base.copy(camera.position); stage.dof.uniforms.focus.value = d - 0.3; },
    pick: () => null,
    project(lx, ly) { tmp.set((lx - 14) / 26 - 5, 10 - (ly - 88) / 26, 1).project(camera); return { x: (tmp.x + 1) / 2 * stage.w, y: (1 - tmp.y) / 2 * stage.h }; },
    update(s, dt, t) {
      fresh.each(s.trails, (tr) => { slam = Math.min(1, slam + 0.12 * Math.min(4, tr.y1 - tr.y0)); landT = 0.16; for (let i = 0; i < 5; i++) sparks.spawn(px(tr.x) + Math.random() - 0.5, py(tr.y1, s.hid) - 0.5, 0.7, (Math.random() - 0.5) * 4, Math.random() * 2, 1 + Math.random() * 2, 0x8a6a48, 0.2, 0.5, -3, 3); });
      slam = Math.max(0, slam - dt * 5);
      camera.position.copy(base); camera.position.x += Math.sin(t * 0.21) * 0.35; camera.position.y += Math.sin(t * 0.17) * 0.18 - slam * 0.12; camera.updateMatrixWorld(); camShake(camera, s.shake * 0.3, t);

      const clearing = new Set(s.clearing ? s.clearing.rows : []), k = s.clearing ? clamp(s.clearing.t / s.clearDur) : 0, dead = s.over ? Math.floor((t - s.overAt) / 0.035) : -1;
      settled.begin();
      for (let y = 0; y < s.board.length; y++) for (let x = 0; x < COLS; x++) {
        const c = s.board[y][x]; if (!c) continue;
        tmpC.copy(col[c]); let sc = 1;
        if (clearing.has(y)) { const d = clamp(k * 1.6 - Math.abs(x - 4.5) / 9 * 0.6); tmpC.lerp(hot, Math.min(1, d * 3)); sc = 1 - d * d; if (sc <= 0.02) continue; }
        else if (s.over && y >= s.board.length - dead) tmpC.lerp(ash, 0.82);
        settled.add(trs(px(x), py(y, s.hid), 0, 0, 0, 0, sc), tmpC);
      }
      settled.end();
      const midRow = s.clearing ? s.clearing.rows.reduce((a, b) => a + b, 0) / s.clearing.rows.length : 0;
      flare.intensity = s.clearing ? 420 * Math.sin(Math.PI * Math.min(1, k * 1.1)) : 0; if (s.clearing) flare.position.y = py(midRow, s.hid);

      active.begin(); ghost.begin(); let ne = 0;
      const gp = ghostEdge.geometry.attributes.position.array;
      if (s.cur) {
        const cells = s.rot[s.cur.type][s.cur.rot];
        if (lastPiece !== s.cur || visY === null || Math.abs(visY - s.cur.y) > 3) visY = s.cur.y; lastPiece = s.cur;
        visY += (s.cur.y - visY) * (1 - Math.exp(-dt * 34));
        for (const [dx, dy] of cells) { tmpC.copy(col[s.cur.type]); if (s.over) tmpC.lerp(ash, 0.8); else tmpC.multiplyScalar(1 + 0.4 * s.cur.spin - 0.25 * s.lockK); active.add(trs(px(s.cur.x + dx), py(visY + dy, s.hid), 0.02), tmpC); }
        if (s.ghostY !== null && s.ghostY !== s.cur.y) {
          const has = (x, y) => cells.some((c) => c[0] === x && c[1] === y);
          for (const [dx, dy] of cells) {
            const x = px(s.cur.x + dx), y = py(s.ghostY + dy, s.hid); ghost.add(trs(x, y, 0), tmpC.copy(col[s.cur.type]).multiplyScalar(1.6));
            const seg = (a, b, c, d) => { gp.set([x + a, y + b, 0.5, x + c, y + d, 0.5], ne); ne += 6; };
            if (!has(dx, dy - 1)) seg(-0.5, 0.5, 0.5, 0.5); if (!has(dx, dy + 1)) seg(-0.5, -0.5, 0.5, -0.5); if (!has(dx - 1, dy)) seg(-0.5, -0.5, -0.5, 0.5); if (!has(dx + 1, dy)) seg(0.5, -0.5, 0.5, 0.5);
          }
        }
      }
      active.end(); ghost.end(); ghostEdge.geometry.setDrawRange(0, ne / 3); ghostEdge.geometry.attributes.position.needsUpdate = true;

      next.begin();
      s.queue.slice(0, 3).forEach((q, i) => { const c = s.rot[q][0], xs = c.map((a) => a[0]), ys = c.map((a) => a[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2, z = i ? 0.52 : 0.66; for (const [x, y] of c) next.add(trs(7.62 + (x - mx) * z, [7.35, 4.35, 1.75][i] - (y - my) * z, -0.1, 0, 0, 0, z), col[q]); });
      next.end();
      beam.begin(); for (const tr of s.trails) { const a = py(tr.y0, s.hid), b = py(tr.y1, s.hid); beam.add(trs(px(tr.x), (a + b) / 2, 0.56, 0, 0, 0, 0.9, a - b + 1, 1), tmpC.set(0xffc98a).multiplyScalar(tr.t / 0.22 * 0.5)); } beam.end();

      fresh.each(s.parts, (p) => { if (Math.random() < 0.6) { const x = (p.x - 14) / 26 - 5, y = 10 - (p.y - 88) / 26; if (Math.random() < 0.5) debris.spawn(V(x, y, 0.5), V(p.vx / 40, 2 - p.vy / 60, 3 + Math.random() * 6), GLAZE[PIX[p.col]] ?? 0xffffff, 0.16 + Math.random() * 0.2, 1.3); else sparks.spawn(x, y, 0.6, p.vx / 34, 2 - p.vy / 60, 2 + Math.random() * 4, 0xffb060, 0.22, 0.7, -9); } });
      for (const m of motes) { m.y -= dt * 0.12; m.x += Math.sin(t * 0.4 + m.s) * dt * 0.1; if (m.y < -11) m.y = 13; if (Math.random() < dt * 1.6) sparks.spawn(m.x, m.y, m.z, 0.05, -0.08, 0, 0x3a2612, 0.1, 1.8, 0, 0); }
      debris.update(dt); sparks.update(dt, stage.h);
      inner.color.set(s.danger ? 0xff5a32 : 0xffc27a); inner.intensity = s.danger ? 110 + 45 * Math.sin(t * 7) : 90;
    }
  };
}

function streakTexture() {
  const d = new Uint8Array(64 * 4); for (let i = 0; i < 64; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = (1 - i / 63) ** 1.6 * 200; }
  const t = new THREE.DataTexture(d, 1, 64); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

function buildCase(scene) {
  const r = rng(3);
  const walnut = wood({ repeat: [0.6, 1.2], seed: 1 }), walnutH = wood({ repeat: [0.5, 1.4], seed: 2 });
  const brass = brushed({ color: 0xc9973f, rough: 0.24, repeat: [1, 1] }), steel = brushed({ color: 0x8e8f94, rough: 0.35 });
  const add = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.r) m.rotation.set(...o.r); m.castShadow = o.cast !== false; m.receiveShadow = true; scene.add(m); return m; };
  const bar = (w, h, d, mat, x, y, z, rad = 0.12, o) => add(new RoundedBoxGeometry(w, h, d, 4, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z, o);

  // felt-lined back with fine stitched grid
  const felt = pbr({ size: 512, repeat: [COLS / 2, ROWS / 2], bump: 0.8,
    height: (u, v) => { const a = (u * 2) % 1, b = (v * 2) % 1, e = Math.min(a, 1 - a, b, 1 - b); return noise(u, v, 256, 2) * 0.35 + noise(u, v, 90, 4) * 0.25 + smooth(0, 0.05, e) * 0.3; },
    color: (u, v, h) => { const a = (u * 2) % 1, b = (v * 2) % 1, e = Math.min(a, 1 - a, b, 1 - b); return lerp3([0.06, 0.085, 0.085], [0.17, 0.215, 0.205], clamp(h * 0.8 + 0.1) * (0.55 + 0.45 * smooth(0, 0.035, e))); }, rough: () => 0.97 });
  add(new THREE.PlaneGeometry(COLS, ROWS), new THREE.MeshStandardMaterial({ ...felt, roughness: 1 }), 0, 0, -0.62, { cast: false });
  // walnut frame, brass inlay
  bar(1.1, 22.3, 2.3, walnut, -5.62, -0.1, 0); bar(1.1, 22.3, 2.3, walnut, 5.62, -0.1, 0);
  bar(17.1, 1.15, 2.5, walnutH, 1.95, 10.62, 0); bar(17.1, 1.2, 2.7, walnutH, 1.95, -10.62, 0.05);
  bar(1.0, 22.3, 2.3, walnut, 10, -0.1, 0); add(new THREE.PlaneGeometry(4, 21), new THREE.MeshStandardMaterial({ color: 0x14100d, roughness: 0.95 }), 7.8, 0, -0.62, { cast: false });
  for (const x of [-5.03, 5.03]) bar(0.07, 20.1, 1.25, brass, x, 0, 0.1, 0.03);
  bar(10.1, 0.07, 1.25, brass, 0, -10.03, 0.1, 0.03);
  // side tray: next-piece shelves and gauge plate
  for (const y of [6.05, 3.05, 0.55]) { bar(3.2, 0.12, 1.3, brass, 7.8, y, -0.05, 0.05); }
  bar(3.1, 8.4, 0.35, walnutH, 7.8, -5, -0.35, 0.1);
  for (const [x, y] of [[6.5, -1.1], [9.1, -1.1], [6.5, -8.9], [9.1, -8.9], [-5.62, 10.62], [5.62, 10.62], [10, 10.62], [-5.62, -10.62], [5.62, -10.62], [10, -10.62]]) {
    const z = Math.abs(y) > 10 ? 1.34 : -0.14; const s = add(new THREE.CylinderGeometry(0.17, 0.19, 0.1, 24), brass, x, y, z, { r: [Math.PI / 2, 0, 0] });
    bar(0.26, 0.035, 0.03, steel, x, y, z + 0.05, 0.01, { r: [0, 0, r() * 3] }); s.castShadow = false;
  }
  // a pressure dial with an engraved face
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = '#e9dfc6'; c.fillRect(0, 0, 512, 512); const g = c.createRadialGradient(256, 256, 60, 256, 256, 256); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(110,70,20,.45)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512);
  c.strokeStyle = '#221a12'; for (let i = 0; i <= 40; i++) { const a = Math.PI * (0.75 + 1.5 * i / 40), l = i % 5 ? 18 : 38; c.lineWidth = i % 5 ? 3 : 6; c.beginPath(); c.moveTo(256 + Math.cos(a) * 208, 256 + Math.sin(a) * 208); c.lineTo(256 + Math.cos(a) * (208 - l), 256 + Math.sin(a) * (208 - l)); c.stroke(); }
  c.fillStyle = '#221a12'; c.font = '600 34px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.75 + 1.5 * i / 8); c.fillText(String(i * 5), 256 + Math.cos(a) * 138, 256 + Math.sin(a) * 138); } c.font = 'italic 30px Georgia, serif'; c.fillText('Stackfall', 256, 356);
  const face = new THREE.CanvasTexture(cv); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8;
  add(new THREE.CircleGeometry(1.12, 48), new THREE.MeshStandardMaterial({ map: face, roughness: 0.7 }), 7.8, -3.6, -0.05, { cast: false });
  add(new THREE.TorusGeometry(1.17, 0.13, 16, 64), brass, 7.8, -3.6, 0); bar(0.05, 0.95, 0.03, new THREE.MeshStandardMaterial({ color: 0x8c1b12, roughness: 0.4 }), 7.66, -3.28, 0.03, 0.01, { r: [0, 0, 0.45] }); add(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 20), brass, 7.8, -3.6, 0.04, { r: [Math.PI / 2, 0, 0] });
  add(new THREE.CircleGeometry(1.1, 48), new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.1, roughness: 0.03, clearcoat: 1, depthWrite: false }), 7.8, -3.6, 0.1, { cast: false });
  // knobs
  for (const y of [-6.1, -7.7]) { add(new THREE.CylinderGeometry(0.52, 0.58, 0.18, 40), brass, 7.8, y, -0.06, { r: [Math.PI / 2, 0, 0] }); const k = add(new THREE.CylinderGeometry(0.36, 0.42, 0.55, 28), new THREE.MeshPhysicalMaterial({ color: 0x120d0a, roughness: 0.32, clearcoat: 0.8 }), 7.8, y, 0.24, { r: [Math.PI / 2, 0, 0] }); bar(0.05, 0.3, 0.03, brass, 7.8 + (y < -7 ? 0.1 : -0.1), y + 0.14, 0.53, 0.01, { r: [0, 0, y < -7 ? -0.6 : 0.6] }); }
  // warm lamp strip under the top rail
  const strip = add(new THREE.BoxGeometry(9.4, 0.1, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc680).multiplyScalar(3.4) }), 0, 9.99, 0.95, { cast: false }); strip.userData.noAO = true;

  // desk, wall and out-of-focus workshop behind
  const desk = wood({ dark: [0.09, 0.05, 0.03], light: [0.27, 0.16, 0.09], repeat: [3, 5], gloss: 0.4, seed: 7 });
  const d = add(new THREE.BoxGeometry(110, 1, 60), desk, 0, -11.75, 4); d.rotation.y = Math.PI / 2 * 0; 
  const plaster = pbr({ size: 512, repeat: [5, 3], bump: 1.4, height: (u, v) => fbm(u, v, 5, 6, 3), color: (u, v, h) => lerp3([0.13, 0.105, 0.085], [0.25, 0.2, 0.16], h), rough: () => 0.95 });
  add(new THREE.PlaneGeometry(150, 80), new THREE.MeshStandardMaterial({ ...plaster, roughness: 1 }), 0, 12, -24, { cast: false });
  const jar = new THREE.MeshPhysicalMaterial({ color: 0x9fb4a8, roughness: 0.08, transparent: true, opacity: 0.42, clearcoat: 1 }), paper = new THREE.MeshStandardMaterial({ color: 0xb9a586, roughness: 0.9 });
  for (const [x, h, w, hue] of [[-17, 6, 1.7, 0.08], [-20.6, 8, 1.4, 0.55], [-13.6, 3.6, 1.3, 0.02], [18, 5.4, 1.8, 0.6], [22, 8.4, 1.5, 0.09]]) { const z = -9 - r() * 5; add(new THREE.CylinderGeometry(w, w, h, 32), jar, x, -11.2 + h / 2, z, { cast: false }); add(new THREE.CylinderGeometry(w * 0.9, w * 0.9, h * 0.6, 32), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue, 0.6, 0.25), roughness: 0.6 }), x, -11.2 + h * 0.31, z); add(new THREE.CylinderGeometry(w * 0.95, w * 0.95, 0.5, 32), brass, x, -11 + h, z); }
  for (let i = 0; i < 5; i++) bar(7 - i * 0.4, 0.9, 5, i % 2 ? paper : new THREE.MeshStandardMaterial({ color: [0x4a1a16, 0, 0x1a2f3d, 0, 0x3b3a1c][i], roughness: 0.75 }), 15.8 + r(), -10.8 + i * 0.92, 2.5, 0.08, { r: [0, r() * 0.4 - 0.2, 0] });
  for (const [x, y, z, s, c] of [[-25, 9, -20, 7, 0xffa552], [-15, 12, -21, 5, 0xffb870], [22, 11, -20, 8, 0xff9a48], [29, 4, -20, 5, 0xffc890], [14, 15, -21, 4, 0x8fb4ff], [-31, 2, -20, 5, 0x7fa6ff]]) { const b = glow(c, s, 0.9); b.position.set(x, y, z); scene.add(b); const l = new THREE.Mesh(new THREE.SphereGeometry(s * 0.09, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(7) })); l.position.set(x, y, z); l.userData.noAO = true; scene.add(l); }
}
