// Vegetation: leaf-spray textures drawn once on canvas, card clusters with crown-shaped normals, back-lit
// leaves and a little wind. Trees are instanced; every plant keeps its own size and turn.
import { THREE, rng } from '../../../arcade/gfx/kit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from './look.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function leafTexture(size, draw, base) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d', { willReadFrequently: true }); draw(x, size);
  const im = x.getImageData(0, 0, size, size), d = im.data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 250) { const k = a / 255; for (let j = 0; j < 3; j++) d[i + j] = a < 12 ? base[j] : d[i + j] * k + base[j] * (1 - k); } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), size, size); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; t.needsUpdate = true; return t;
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
export function leafMaterial(map, { cut = 0.4, glow = 1, sway = 0.05, color = 0xffffff } = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color, alphaTest: cut, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.75 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = G.time; s.uniforms.uSunD = G.sunDir; s.uniforms.uSunC = G.sunCol;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vLw;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 lwp = (modelMatrix * vec4(position, 1.0)).xyz;
      #ifdef USE_INSTANCING
        lwp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
      #endif
      float lk = ${sway.toFixed(3)} * clamp(position.y * 0.6, 0.0, 1.6); transformed.x += sin(uTime * 1.3 + lwp.x * 0.35 + lwp.z * 0.21 + position.y) * lk; transformed.z += sin(uTime * 1.9 + lwp.x * 0.27 + lwp.y * 0.9) * lk * 0.7; vLw = lwp;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunD, uSunC; varying vec3 vLw;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', `{ float ls = 1.0;
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          ls = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, 1.0, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]) : 1.0;
        #endif
        vec3 lv = normalize(vLw - cameraPosition); float bk = pow(max(dot(lv, uSunD), 0.0), 3.0), nl = dot(normalize((vec4(normal, 0.0) * viewMatrix).xyz), uSunD);
        outgoingLight += diffuseColor.rgb * vec3(1.05, 1.0, 0.5) * uSunC * ${glow.toFixed(2)} * (0.35 + 0.65 * ls) * (0.05 * smoothstep(-0.9, 0.3, nl) + 0.2 * bk * smoothstep(-1.2, 0.5, nl)); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'leaf' + glow + sway; return m;
}

// a cloud of textured cards; each card is a slightly folded quad whose normal follows the clump it sits in
function cards(list) {
  const p = [], n = [], uv = [], idx = [], a = V(0, 0, 0), b = V(0, 0, 0), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const c of list) {
    q.setFromEuler(e.set(c.rx, c.ry, c.rz)); const o = p.length / 3;
    for (const [i, j] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { a.set(i * c.s * 0.5, (j - (c.mid ? 0.5 : 0)) * c.s * (c.t || 1), 0).applyQuaternion(q).add(c.p); p.push(a.x, a.y, a.z); b.copy(a).sub(c.c).normalize().multiplyScalar(0.8).add(c.n || V(0, 0.3, 0)).normalize(); n.push(b.x, b.y, b.z); uv.push((i + 1) / 2, 1 - j); }
    idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
function limb(pts, r0, r1, seg = 8, sides = 7) {
  const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, seg, 1, sides), P = g.attributes.position, uv = g.attributes.uv, L = c.getLength();
  for (let i = 0; i <= seg; i++) { const t = i / seg, o = c.getPointAt(t), r = r0 + (r1 - r0) * t; for (let j = 0; j <= sides; j++) { const k = i * (sides + 1) + j, w = r * (1 + 0.14 * Math.sin(j * 2.6 + i * 1.7)); P.setXYZ(k, o.x + (P.getX(k) - o.x) * w, o.y + (P.getY(k) - o.y) * w, o.z + (P.getZ(k) - o.z) * w); uv.setXY(k, j / sides * Math.max(1, Math.round(r0 * 7)), t * L * 0.7); } }
  g.computeVertexNormals(); return g;
}
const sphere = (r) => { const a = r() * 6.283, z = r() * 2 - 1, k = Math.sqrt(1 - z * z); return V(Math.cos(a) * k, z, Math.sin(a) * k); };
function clump(list, c, R, flat, num, s, r, up = 0.3) { for (let i = 0; i < num; i++) { const d = sphere(r), k = 0.55 + 0.45 * Math.sqrt(r()); const p = V(c.x + d.x * R * k, c.y + d.y * R * flat * k, c.z + d.z * R * k); list.push({ p, c: V(c.x, c.y - R * flat * 0.4, c.z), s: s * (0.75 + r() * 0.5), rx: (r() - 0.5) * 2.2, ry: r() * 6.28, rz: (r() - 0.5) * 1.2, mid: true, n: V(0, up, 0) }); } }

export function buildPlants(bark) {
  const r = rng(31), T = {}, spray = (x, S, n, len, wid, col, fan) => { // twigs with paired leaves
    for (let i = 0; i < n; i++) { let px = S * (0.3 + r() * 0.4), py = S * (0.3 + r() * 0.4), a = r() * 6.28; const L = S * (0.2 + r() * 0.24); x.strokeStyle = hsl(32, 22, 22); x.lineWidth = S / 220; x.beginPath(); x.moveTo(px, py); const st = []; for (let k = 0; k < 9; k++) { px += Math.cos(a) * L / 9; py += Math.sin(a) * L / 9; a += (r() - 0.5) * 0.35; st.push([px, py, a]); x.lineTo(px, py); } x.stroke();
      for (const [qx, qy, qa] of st) for (const s of [-1, 1]) { const b = qa + s * (fan + r() * 0.4), l = S * len * (0.7 + r() * 0.6); x.save(); x.translate(qx, qy); x.rotate(b); const g = x.createLinearGradient(0, -S * wid, 0, S * wid); const [h, sa, li] = col(r); g.addColorStop(0, hsl(h, sa, li)); g.addColorStop(0.5, hsl(h, sa, li * 1.28)); g.addColorStop(1, hsl(h, sa, li * 0.72)); x.fillStyle = g; x.beginPath(); x.ellipse(l / 2, 0, l / 2, S * wid * (0.8 + r() * 0.4), 0, 0, 7); x.fill(); x.restore(); } } };
  T.olive = leafTexture(512, (x, S) => spray(x, S, 46, 0.075, 0.0105, (q) => [70 + q() * 18, 17 + q() * 12, 28 + q() * 20], 0.75), [92, 98, 66]);
  T.shrub = leafTexture(512, (x, S) => spray(x, S, 60, 0.045, 0.014, (q) => [74 + q() * 26, 30 + q() * 18, 18 + q() * 16], 0.9), [62, 74, 34]);
  T.flower = leafTexture(256, (x, S) => { spray(x, S, 26, 0.055, 0.017, (q) => [90, 32, 20 + q() * 12], 0.9); for (let i = 0; i < 260; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * S * 0.44; x.fillStyle = hsl(322 + r() * 14, 68 + r() * 16, 36 + r() * 22); x.beginPath(); x.ellipse(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * 0.017, S * 0.012, a, 0, 7); x.fill(); } }, [150, 40, 95]);
  T.pine = leafTexture(512, (x, S) => { for (let i = 0; i < 62; i++) { const cx = S * (0.17 + r() * 0.66), cy = S * (0.17 + r() * 0.66), L = S * (0.09 + r() * 0.07), a0 = r() * 6.28; for (let k = 0; k < 74; k++) { const a = a0 + (r() - 0.5) * 4.4; x.strokeStyle = hsl(78 + r() * 24, 26 + r() * 18, 14 + r() * 22); x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a) * L * 0.5, cy + Math.sin(a) * L * 0.5, cx + Math.cos(a + 0.2) * L * (0.7 + r() * 0.5), cy + Math.sin(a + 0.2) * L); x.stroke(); } } }, [58, 68, 34]);
  const blades = (n, hue, sat, li, h0) => (x, S) => { for (let i = 0; i < n; i++) { const bx = S * (0.24 + r() * 0.52), h = S * (h0 + r() * (0.94 - h0)), bend = (r() - 0.5) * S * 0.5, w = 1.6 + r() * 3; const g = x.createLinearGradient(0, S, 0, S - h), H = hue + (r() - 0.5) * 16, s = sat + r() * 14; g.addColorStop(0, hsl(H, s, li * 0.55)); g.addColorStop(1, hsl(H - 4, s, li + r() * 18)); x.fillStyle = g; x.beginPath(); x.moveTo(bx - w, S); x.quadraticCurveTo(bx + bend * 0.2 - w * 0.6, S - h * 0.6, bx + bend, S - h); x.quadraticCurveTo(bx + bend * 0.2 + w * 0.8, S - h * 0.55, bx + w, S); x.fill(); if (i % 5 === 0 && hue < 50) { x.fillStyle = hsl(40, 42, 60); x.beginPath(); x.ellipse(bx + bend, S - h + 9, 2.4, 13, Math.atan2(bend, h), 0, 7); x.fill(); } } };
  T.dry = leafTexture(256, blades(105, 43, 40, 46, 0.34), [150, 124, 72]); T.green = leafTexture(256, blades(120, 72, 32, 32, 0.24), [86, 92, 42]);
  // canvases are drawn y-down; the card uv is set to match, so roots sit at the bottom edge
  const M = { olive: leafMaterial(T.olive, { glow: 0.8 }), pine: leafMaterial(T.pine, { glow: 0.85, sway: 0.03 }), shrub: leafMaterial(T.shrub, { sway: 0.03 }), flower: leafMaterial(T.flower, { sway: 0.02 }), dry: leafMaterial(T.dry, { cut: 0.3, sway: 0.1, glow: 1.2 }), green: leafMaterial(T.green, { cut: 0.3, sway: 0.08 }), bark };
  const K = {};
  // stone pine: bare leaning trunk, forked limbs, a flat layered crown
  { const L = [], W = [], top = V(0.5, 6.2, 0.2); W.push(limb([V(0, -0.4, 0), V(0.12, 1.6, 0.05), V(0.05, 3.6, -0.1), top], 0.27, 0.17, 12, 9)); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * 0.4, R = i % 3 === 0 ? 1.1 : 2 + r() * 1.1, e = V(top.x + Math.cos(a) * R, 7.9 + r() * 0.7 - R * 0.16, top.z + Math.sin(a) * R); W.push(limb([V(top.x, 5.2 + r() * 0.9, top.z), V(top.x + Math.cos(a) * R * 0.5, 7 + r() * 0.3, top.z + Math.sin(a) * R * 0.5), e], 0.1, 0.035, 6, 5)); clump(L, V(e.x, e.y + 0.3, e.z), 1.35, 0.5, 52, 1.05, r, 0.5); } clump(L, V(top.x, 8.75, top.z), 1.9, 0.38, 80, 1.1, r, 0.6); K.pine = { leaf: cards(L), wood: mergeGeometries(W), m: M.pine }; }
  // olive: twisted double trunk, airy crown
  { const L = [], W = [limb([V(-0.1, -0.3, 0), V(0.12, 0.5, 0.1), V(-0.08, 1.1, 0), V(-0.4, 1.9, 0.15)], 0.24, 0.1, 9, 8), limb([V(0.1, -0.3, 0.05), V(0, 0.45, -0.1), V(0.3, 1.1, 0.05), V(0.6, 1.9, -0.2)], 0.2, 0.08, 9, 8)]; for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r(), R = i === 0 ? 0 : 0.75 + r() * 0.5, c = V(Math.cos(a) * R, 2.45 + r() * 0.95, Math.sin(a) * R); W.push(limb([V(i % 2 ? -0.35 : 0.5, 1.7, 0), V(c.x * 0.6, 2.1, c.z * 0.6), c], 0.05, 0.015, 4, 5)); clump(L, c, 0.8, 0.8, 34, 0.72, r, 0.35); } K.olive = { leaf: cards(L), wood: mergeGeometries(W), m: M.olive }; }
  // cypress: a tight dark flame
  { const L = []; for (let i = 0; i < 230; i++) { const t = Math.pow(r(), 0.85), y = 0.3 + t * 7.4, R = 0.72 * Math.pow(Math.sin(Math.min(1, t * 0.97 + 0.1) * Math.PI * 0.98), 0.6) * (1 - t * 0.35), a = r() * 6.283; L.push({ p: V(Math.cos(a) * R * 0.75, y, Math.sin(a) * R * 0.75), c: V(0, y - 0.5, 0), s: 0.8 + r() * 0.35, rx: (r() - 0.5) * 0.5, ry: a + 1.57 + (r() - 0.5), rz: (r() - 0.5) * 0.5, t: 1.35, mid: true, n: V(0, 0.12, 0) }); } K.cypress = { leaf: cards(L), wood: limb([V(0, -0.3, 0), V(0, 0.4, 0), V(0, 1, 0)], 0.12, 0.09, 3, 7), m: M.pine }; }
  { const L = []; clump(L, V(0, 0.32, 0), 0.62, 0.72, 34, 0.62, r, 0.45); clump(L, V(0.4, 0.22, 0.2), 0.4, 0.7, 14, 0.5, r, 0.45); K.shrub = { leaf: cards(L), m: M.shrub }; const F = []; clump(F, V(0, 0, 0), 0.75, 0.9, 40, 0.62, r, 0.2); K.flower = { leaf: cards(F), m: M.flower }; }
  const tuft = (s, n, t) => { const L = []; for (let i = 0; i < n; i++) L.push({ p: V((r() - 0.5) * 0.25, -0.04, (r() - 0.5) * 0.25), c: V(0, -0.6, 0), s: s * (0.8 + r() * 0.4), t, rx: (r() - 0.5) * 0.3, ry: i / n * 3.14 + r() * 0.5, rz: (r() - 0.5) * 0.2, n: V(0, 0.9, 0) }); return cards(L); };
  K.dry = { leaf: tuft(0.62, 3, 0.95), m: M.dry }; K.green = { leaf: tuft(0.5, 3, 0.7), m: M.green }; K.M = M; return K;
}
// list: [{x, y, z, s, ry, c}] -> instanced meshes added to the group
export function plant(scene, kind, list, bark, o = {}) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = V(1, 1, 1), c = new THREE.Color(), out = [];
  for (const [g, mat, leaf] of [[kind.leaf, kind.m, true], [kind.wood, bark, false]]) { if (!g) continue; const I = new THREE.InstancedMesh(g, mat, list.length); list.forEach((t, i) => { m.compose(V(t.x, t.y, t.z), q.setFromEuler(e.set(t.rx || 0, t.ry, t.rz || 0)), s.set(t.s, t.s * (t.sy || 1), t.s)); I.setMatrixAt(i, m); if (leaf) I.setColorAt(i, c.setRGB(...(t.c || [1, 1, 1]))); }); I.castShadow = o.cast !== false; I.receiveShadow = true; I.userData.noAO = leaf; I.userData.leaf = leaf; I.computeBoundingSphere(); scene.add(I); out.push(I); }
  return out;
}
