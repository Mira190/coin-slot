// What stands on the road: obstacle models, the running order, bells to collect, and the hit test.
import { THREE, clamp, rng, Batch, trs, smooth } from '../../../arcade/gfx/kit.js';
import { V, Build, mat4 } from './util.js';
import { SEG, TILE, LAP, TOWER, PLAN, LAPSEG } from './world.js';
import { beast, bell, boulder, column, rubble, grass, flag, stupa, at } from './parts.js';
export const LANE = 1.75;
const X = { L: -1, C: 0, R: 1 };
function models(M) {
  const out = {}, mk = (n, seed, f) => { const b = new Build(seed); f(b, b.r); out[n] = b.geos(); };
  mk('column', 21, (b, r) => { let x = -3.05; for (const l of [1.5, 1.25, 1.7, 1.45]) { const t = (r() - 0.5) * 0.09; column(b, M.stone, 0, 0, 0, l - 0.03, 0.345, { caps: 1, ys: 6, m: mat4(x + l / 2, 0.33, (r() - 0.5) * 0.14, r() * 6, 0, Math.PI / 2 + t) }); x += l; } b.block(M.carved, 0.9, 0.42, 0.95, 3.0, 0, 0.1, { rx: 0.2, rz: 0.3, uv: 2.4 }); rubble(b, M, -1.4, 0.5, 1.2, 0.25, 9, 0.12); rubble(b, M, 1.5, -0.45, 1.4, 0.25, 9, 0.12); for (let i = 0; i < 9; i++) grass(b, M, -3 + r() * 6, 0, r() < 0.5 ? 0.4 : -0.4, 0.9, 11); });
  mk('timber', 22, (b, r) => { for (const x of [-2.7, -0.9, 0.9, 2.7]) { for (const s of [-1, 1]) b.block(M.wood, 0.13, 1.15, 0.13, x, -0.08, 0, { rx: s * 0.62, bv: 0.018 }); b.tube([[x - 0.1, 0.52, 0.06], [x + 0.1, 0.56, 0.08], [x + 0.1, 0.5, -0.08], [x - 0.1, 0.54, -0.08], [x - 0.1, 0.52, 0.06]], 0.018, M.rope, { n: 14, seg: 5 }); } b.cyl(0.10, 6.2, M.wood, 0, 0.60, 0, { rz: Math.PI / 2 + 0.012, seg: 14, rt: 0.085 }); b.cyl(0.055, 5.8, M.wood, 0.1, 0.27, 0.13, { rz: Math.PI / 2 - 0.02, seg: 10 }); for (const [x, k] of [[-1.8, 0], [0.05, 1], [1.75, 4]]) flag(b, M, [x - 0.3, 0.60, 0.115], [1, 0, 0], 0.62, 0.42, k, { ny: 3, amp: 0.10 }); });
  mk('beam', 23, (b, r) => { for (const s of [-1, 1]) { b.block(M.stone, 0.52, 0.4, 0.62, s * 3.12, 0, 0, { bv: 0.04 }); b.block(M.wood, 0.3, 2.35, 0.3, s * 3.12, 0.38, 0, { bv: 0.03 }); b.block(M.wood, 0.17, 1.0, 0.15, s * 2.72, 1.55, 0, { rz: s * -0.72, bv: 0.02, lo: 0 }); b.block(M.bronze, 0.34, 0.09, 0.34, s * 3.12, 0.75, 0, { bv: 0.01 }); } b.block(M.wood, 6.9, 0.36, 0.36, 0, 1.24, 0, { bv: 0.035, uv: 0.7 }); b.block(M.carved, 5.3, 0.30, 0.09, 0, 1.27, 0.19, { uv: 3.2, bv: 0.012, tint: [1.0, 0.62, 0.36] }); b.block(M.wood, 6.7, 0.2, 0.28, 0, 2.3, 0, { bv: 0.03 }); for (let i = 0; i < 6; i++) flag(b, M, [-2.35 + i * 0.80, 2.32, 0.15], [1, 0, 0], 0.66, 0.66, i * 3 + 1, { ny: 4, amp: 0.16 }); for (const x of [-1.75, 0, 1.75]) bell(b, M.bronze, x, 1.24, 0, 0.19, { plain: 1 }); });
  mk('lintel', 24, (b, r) => { for (const s of [-1, 1]) { b.block(M.stone, 0.72, 0.62, 0.85, s * 3.05, 0, 0, { bv: 0.05, wear: 0.03 }); b.block(M.stone, 0.62, 0.6, 0.72, s * 3.08, 0.6, 0.02, { bv: 0.05, ry: 0.12 * s, wear: 0.03 }); } b.block(M.carved, 6.9, 0.52, 0.72, 0, 1.22, 0, { uv: 1.9, bv: 0.05, wear: 0.05, rz: 0.012 }); b.block(M.stone, 2.1, 0.5, 0.66, -1.9, 1.73, 0.02, { bv: 0.05, wear: 0.04, ry: 0.05 }); b.block(M.stone, 1.2, 0.42, 0.62, 0.25, 1.75, 0, { bv: 0.05, wear: 0.05, rz: -0.06 }); boulder(b, M.stone, 1.5, 1.9, 0, 0.3); for (let i = 0; i < 17; i++) grass(b, M, -2.6 + r() * 5.2, 1.28, r() < 0.6 ? 0.36 : -0.36, 1.25, 11, 1); for (let i = 0; i < 6; i++) grass(b, M, -2.6 + r() * 5, 1.76, (r() - 0.5) * 0.4, 0.9, 11); rubble(b, M, -3, 0.75, 0.3, 0.3, 4, 0.13); });
  mk('guardian', 25, (b, r) => { b.block(M.stone, 1.35, 0.34, 1.35, 0, 0, 0, { bv: 0.05 }); b.block(M.carved, 1.15, 0.36, 1.15, 0, 0.34, 0, { uv: 2.75, bv: 0.03 }); beast(b, M.stone, 0, 0.7, 0.02, Math.PI, 0.94); flag(b, M, [-0.30, 1.52, 0.42], [1, 0, 0], 0.6, 0.5, 0, { ny: 4, amp: 0.10 }); for (let i = 0; i < 5; i++) grass(b, M, -0.7 + r() * 1.4, 0, 0.7, 0.9, 11); });
  mk('rubble', 26, (b, r) => { boulder(b, M.rock, -0.15, 0.5, 0, 0.82, { uv: 0.45 }); boulder(b, M.rock, 0.42, 0.34, 0.25, 0.52, { uv: 0.45 }); boulder(b, M.rock, 0.05, 1.12, -0.05, 0.46, { uv: 0.45 }); b.block(M.carved, 0.8, 0.5, 0.6, -0.5, 0.0, 0.62, { ry: 0.5, rx: -0.3, uv: 2, wear: 0.05 }); b.block(M.stone, 0.55, 0.45, 0.5, 0.28, 0.92, 0.22, { ry: 0.8, rz: 0.4, wear: 0.05, bv: 0.04 }); rubble(b, M, 0, 0.3, 0.85, 0.8, 14, 0.2); for (let i = 0; i < 7; i++) grass(b, M, -0.8 + r() * 1.6, 0, 0.5 + r() * 0.4, 1, 12); });
  mk('bell', 27, (b, r) => { bell(b, M.bronze, 0.10, 1.38, -0.05, 1.12, { rx: 0.2, rz: 0.16 }); rubble(b, M, 0, 0.35, 0.95, 0.75, 14, 0.18); b.block(M.wood, 1.7, 0.2, 0.2, 0.05, 0.28, 0.72, { ry: 0.3, rz: 0.24, bv: 0.02 }); b.tube([[0.1, 1.4, -0.05], [0.3, 1.52, 0.1], [0.5, 1.1, 0.5], [0.62, 0.35, 0.8], [0.3, 0.04, 1.0]], 0.028, M.rope, { n: 18 }); });
  mk('brazier', 28, (b, r) => { b.lathe([[0.001, 1.12], [0.40, 1.16], [0.50, 1.28], [0.56, 1.28], [0.55, 1.2], [0.44, 0.98], [0.2, 0.84], [0.10, 0.78], [0.10, 0.6], [0.17, 0.55], [0.09, 0.48], [0.12, 0.3], [0.34, 0.2], [0.40, 0.18]], M.bronze, 0, 0.12, 0, { seg: 32 }); b.block(M.stone, 1.05, 0.32, 1.05, 0, 0, 0, { bv: 0.05 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78; b.geo(new THREE.TorusGeometry(0.10, 0.022, 8, 18), M.bronze, mat4(Math.sin(a) * 0.55, 1.16, Math.cos(a) * 0.55, 0, a)); } for (let i = 0; i < 16; i++) { const a = r() * 6.28, k = r() * 0.34; boulder(b, i % 3 ? M.dark : M.ember, Math.cos(a) * k, 1.30, Math.sin(a) * k, 0.07 + r() * 0.05, { tint: i % 3 ? 0.25 : 1 }); } for (let i = 0; i < 4; i++) b.block(M.wood, 0.7, 0.09, 0.09, 0, 1.33 + i * 0.03, 0, { ry: i * 0.9, rz: 0.1, tint: 0.25 }); });
  return out;
}
const TEACH = [[36, 'J'], [54, 'C'], [70, 'S'], [86, 'LC'], [100, 'G'], [118, 'CR'], [134, 'J']];
const PHRASE = [['J', 'LC', 'S'], ['LR', 'J', 'CR'], ['S', 'S', 'C'], ['G', 'LC', 'J'], ['CR', 'LC', 'S'], ['LR', 'G', 'C'], ['J', 'S', 'J'], ['C', 'G', 'S'], ['LC', 'CR', 'J']];
const CLEAR = 1.02;

export class Course {
  constructor(scene, M, world) {
    this.world = world; this.sets = {}; const g = models(M); for (const k in g) this.sets[k] = g[k].map(([m, q]) => { const o = new Batch(q, m, 14, { color: false, cast: m !== M.grass && m !== M.ember }); if (m === M.flag || m === M.grass) o.userData.noAO = true; scene.add(o); return o; });
    { const b = new Build(5), br = this.brass = new THREE.MeshStandardMaterial({ color: 0xf0a640, metalness: 1, roughness: 0.17, envMapIntensity: 1.7, emissive: 0x5a2806, emissiveIntensity: 0.38 }), s = 4.1; b.lathe([[0.001, 0.045], [0.014, 0.045], [0.026, 0.038], [0.031, 0.02], [0.033, -0.008], [0.039, -0.028], [0.049, -0.042], [0.049, -0.048], [0.042, -0.048], [0.034, -0.03]], br, 0, 0, 0, { seg: 22, s }); b.geo(new THREE.TorusGeometry(0.013, 0.0038, 7, 16), br, mat4(0, 0.056 * s, 0, 0, 0, 0, s)); b.geo(new THREE.SphereGeometry(0.011, 10, 8), br, mat4(0, -0.052 * s, 0, 0, 0, 0, s)); const [[m, q]] = b.geos(); m.vertexColors = false; this.tok = new Batch(q, m, 150, { color: false }); scene.add(this.tok);
      const t = new Build(6), cl = new THREE.MeshStandardMaterial({ color: 0xa3231c, roughness: 0.8, side: THREE.DoubleSide }); t.block(cl, 0.045, 0.2, 0.02, 0, -0.46, 0, { bv: 0.008 }); t.block(cl, 0.03, 0.05, 0.03, 0, -0.27, 0, { bv: 0.01 }); cl.vertexColors = false; const [[m2, q2]] = t.geos(); this.tas = new Batch(q2, m2, 150, { color: false }); scene.add(this.tas); }
    this.reset();
  }
  reset(from = 0) { this.rows = []; this.bells = []; this.next = from; this.idx = 0; this.queue = []; this.rand = rng(4711 + Math.round(from)); this.world.gaps.clear(); this.world.dirty = true; this.last = 0; if (from) this.idx = 99; }
  extend(to, speed) {
    while (this.next < to) {
      let s, code; const r = this.rand;
      if (this.idx < TEACH.length) { [s, code] = TEACH[this.idx++]; this.next = s + 1; } else { if (!this.queue.length) { let k; do { k = (r() * PHRASE.length) | 0; } while (k === this.lastP); this.lastP = k; this.queue = [...PHRASE[k]]; this.breath = 4; } code = this.queue.shift(); s = Math.max(this.last + Math.max(14.5, speed * 1.16) + (this.breath || 0) + r() * 3, this.next); this.breath = 0; this.next = s + 1; }
      const lap = Math.floor(s / LAP), l = s - lap * LAP; if (l > TOWER - 17 && l < TOWER + 34) { this.next = lap * LAP + TOWER + 34; this.last = this.next - 16; if (code.length) this.queue.unshift(code); continue; }
      if (code === 'G') { let i = Math.round((s - 2) / TILE), ok = false; for (let q = 0; q < 4 && !ok; q++, i++) { const loc = i % 12, ty = PLAN[Math.floor(i / 12) % LAPSEG]; ok = (ty === 'open' && loc % 3 !== 1) || (ty === 'arches' && ![2, 5, 6, 9].includes(loc)); if (ok) break; } if (ok) s = i * TILE + 2; else code = 'J'; if (ok) { this.world.gaps.add(i); this.world.dirty = true; } }
      this.add(s, code); this.last = s; this.next = s + 1;
    }
  }
  add(s, code) {
    const r = this.rand, row = { s, code, hit: false, seed: r() }; let kind = code, half = 0.4; if (code === 'J') { row.model = r() < 0.6 ? 'column' : 'timber'; row.kind = 'jump'; } else if (code === 'S') { row.model = r() < 0.6 ? 'beam' : 'lintel'; row.kind = 'slide'; } else if (code === 'G') { row.kind = 'gap'; half = 1.25; } else { row.kind = 'block'; row.lanes = [...code].map((c) => X[c]); row.models = row.lanes.map(() => ['guardian', 'rubble', 'bell', 'brazier'][(r() * 4) | 0]); if (row.models[1] && row.models[1] === row.models[0]) row.models[1] = row.models[0] === 'rubble' ? 'guardian' : 'rubble'; half = 0.62; } row.half = half; void kind; this.rows.push(row);
    const free = row.kind === 'block' ? [-1, 0, 1].filter((l) => !row.lanes.includes(l)) : [-1, 0, 1], lane = free[(r() * free.length) | 0]; row.free = free; row.lane = lane;
    const put = (ds, y) => this.bells.push({ s: s + ds, x: lane * LANE, y, on: true, k: r() * 6 }); if (row.kind === 'block') for (let i = -2; i <= 2; i++) put(i * 1.45, 0.95); else if (row.kind === 'slide') for (let i = -1; i <= 2; i++) put(i * 1.45, 0.62); else for (let i = -3; i <= 3; i++) put(i * 1.3, 0.95 + 1.18 * (1 - (i / 3.2) ** 2));
  }
  trim(s) { while (this.rows.length && this.rows[0].s < s) { const r = this.rows.shift(); if (r.kind === 'gap') this.world.gaps.delete(Math.floor(r.s / TILE)); } let i = 0; while (i < this.bells.length && this.bells[i].s < s) i++; if (i) this.bells.splice(0, i); }
  // what the runner touched between s0 and s1
  test(s0, s1, x, y, low) {
    for (const r of this.rows) { if (r.hit || r.s - r.half > s1 || r.s + r.half < s0) continue;
      if (r.kind === 'jump') { if (y < 0.5 && Math.abs(r.s - s1) < 0.42) return r; } else if (r.kind === 'slide') { if (!low && y < 1.2) return r; } else if (r.kind === 'gap') { if (y < 0.02) return r; } else if (y < 1.35) for (const l of r.lanes) if (Math.abs(x - l * LANE) < CLEAR) { r.side = l; return r; } }
    return null;
  }
  draw(t, camS) {
    for (const k in this.sets) for (const m of this.sets[k]) m.begin(); const put = (k, x, s, ry = 0) => { const q = trs(x, 0, -s, 0, ry, 0); for (const m of this.sets[k]) m.add(q); }; this.fires = [];
    for (const r of this.rows) { if (r.s < camS - 14 || r.s > camS + 190) continue; if (r.model) put(r.model, 0, r.s, r.model === 'column' ? (r.seed - 0.5) * 0.12 : r.seed > 0.5 && r.model !== 'beam' && r.model !== 'timber' ? Math.PI : 0); else if (r.models) r.models.forEach((m, i) => { put(m, r.lanes[i] * LANE, r.s, m === 'guardian' ? 0 : (r.seed * 6 + i) % 6); if (m === 'brazier') this.fires.push([r.lanes[i] * LANE, 1.5, -r.s]); }); }
    for (const k in this.sets) for (const m of this.sets[k]) { m.end(); m.visible = m.count > 0; }
    this.tok.begin(); this.tas.begin(); for (const b of this.bells) { if (!b.on || b.s > camS + 95) continue; const q = trs(b.x, b.y + Math.sin(t * 2.4 + b.s) * 0.035, -b.s, Math.sin(t * 3 + b.k) * 0.22, t * 1.6 + b.s * 0.35, Math.cos(t * 2.6 + b.k) * 0.16); this.tok.add(q); this.tas.add(q); } this.tok.end(); this.tas.end();
  }
}
