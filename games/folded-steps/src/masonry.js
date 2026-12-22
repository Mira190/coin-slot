// The stone cubes: one mesh per rigid group and stone. Every face knows what lies beyond each of its four
// edges, in space and on screen, and carries its own baked light. Both are refreshed when a mechanism snaps.
import { THREE, rng } from '../../../arcade/gfx/kit.js';
import { FACE, ck, scr, visible } from './logic.js';

const S = 3, N1 = S + 1, V = N1 * N1, DIRS = Object.values(FACE);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rot3 = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]].map(Math.round);
const canon = (p) => Math.round(2 * (p[0] - p[1])) * 8192 + Math.round(2 * (p[2] - p[1]));
export const shape = (f = '') => (f.includes('c') ? 'c' : f.includes('x') ? 'x' : f.includes('z') ? 'z' : '');

export class Masonry {
  // groups: [{ cells: [[x,y,z,flags]], obj: Object3D }]; the last one may be the ground slab ({ ground: true })
  constructor(groups, mats, gy) {
    this.faces = []; this.meshes = []; const r = rng(77);
    groups.forEach((G, gi) => {
      const solid = new Set(G.cells.filter((c) => !shape(c[3])).map((c) => ck(c))), by = {};
      for (const c of G.cells) {
        const fl = c[3] || ''; if (shape(fl)) continue;
        const pave = !fl.includes('n'), key = G.ground ? 'ground' : pave ? 'path' : fl.includes('b') ? 'body2' : 'body', id = r();
        for (const n of DIRS) {
          if (G.ground ? n[1] !== 1 : solid.has(ck([c[0] + n[0], c[1] + n[1], c[2] + n[2]]))) continue;
          if (!G.ground && !G.moves && n[1] === -1 && c[1] === gy + 1) continue;
          const B = n[1] ? [0, 0, -1] : [0, 1, 0], T = cross(B, n);
          (by[key] ||= []).push({ g: gi, cell: c.slice(0, 3), n, T, B, kind: G.ground ? 3 : n[1] ? 1 : pave ? 2 : 0, id: id + r() * 0.2, uo: [r(), r()] });
        }
      }
      for (const key in by) {
        const F = by[key], nV = F.length * V, P = new Float32Array(nV * 3), N = new Float32Array(nV * 3), U = new Float32Array(nV * 2), Q = new Float32Array(nV * 3), A = new Float32Array(nV * 4), E = new Float32Array(nV * 4), L = new Float32Array(nV * 4), I = [];
        F.forEach((f, k) => {
          f.at = k * V; f.L = L;
          for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
            const v = f.at + j * N1 + i, a = i / S - 0.5, b = j / S - 0.5;
            for (let d = 0; d < 3; d++) { P[v * 3 + d] = f.cell[d] + f.n[d] * 0.5 + f.T[d] * a + f.B[d] * b; N[v * 3 + d] = f.n[d]; Q[v * 3 + d] = f.T[d]; }
            if (G.ground) { U[v * 2] = (f.cell[0] + a) / 2; U[v * 2 + 1] = (-f.cell[2] + b) / 2; } else { U[v * 2] = a / 2.6 + f.uo[0]; U[v * 2 + 1] = b / 2.6 + f.uo[1]; }
            A.set([a + 0.5, b + 0.5, f.id, f.kind], v * 4); L[v * 4 + 3] = 1;
            if (i < S && j < S) I.push(v, v + 1, v + N1, v + 1, v + N1 + 1, v + N1);
          }
          this.faces.push(f);
        });
        const g = new THREE.BufferGeometry(), at = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(a, n));
        at('position', P, 3); at('normal', N, 3); at('uv', U, 2); at('tng', Q, 3); at('face', A, 4); at('edge', E, 4); at('gi', L, 4); g.setIndex(I);
        const m = new THREE.Mesh(g, mats[key]); m.castShadow = !G.ground; m.receiveShadow = true; G.obj.add(m); this.meshes.push(m);
        F.forEach((f) => { f.mesh = m; f.E = E; });
      }
    });
    this.to = null; this.blend = 1;
  }
  // poses: per group { M, t }; Gr: the logic graph of this configuration
  configure(poses, Gr, field, gy, instant) {
    const occ = new Map(), W = this.faces.map((f) => {
      const P = poses[f.g], n = rot3(P.M, f.n), T = rot3(P.M, f.T), B = rot3(P.M, f.B), c = rot3(P.M, f.cell).map((v, i) => v + Math.round(P.t[i]));
      if (f.kind !== 3) occ.set(ck(c), 1);
      return { f, n, T, B, c };
    });
    for (const k of Gr.occ) occ.set(k, 1);
    const cam = (n) => n[0] > 0 || n[1] > 0 || n[2] > 0, shared = new Map(), fakes = [];
    for (const w of W) {
      const { f, n, T, B, c } = w, code = [0, 0, 0, 0];
      [[T, -1], [T, 1], [B, -1], [B, 1]].forEach(([d, s], i) => {
        const q = [c[0] + d[0] * s, c[1] + d[1] * s, c[2] + d[2] * s], over = [q[0] + n[0], q[1] + n[1], q[2] + n[2]];
        if (f.kind === 3) return;
        if (occ.has(ck(over)) || (over[1] <= gy)) return;                    // an inner corner
        if (occ.has(ck(q))) { code[i] = 1; return; }
        if (q[1] <= gy) return;
        code[i] = 2; if (!cam(n)) return;
        const p = [0, 1, 2].map((a) => c[a] + n[a] * 0.5 + d[a] * s * 0.5), key = canon(p) * 4 + n.indexOf(1);
        const e = { w, i, p, d: scr([d[0] * s, d[1] * s, d[2] * s]), code }, was = shared.get(key);
        if (!was) shared.set(key, [e]); else was.push(e);
      });
      w.code = code;
    }
    // two free edges on the same pixels, facing each other, both in view: they read as one joint
    for (const list of shared.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (a.d[0] * b.d[0] + a.d[1] * b.d[1] > -0.1) continue;
      const see = (e) => visible(Gr, { cell: e.w.c, n: e.w.n, c: [0, 1, 2].map((k) => e.w.c[k] + e.w.n[k] * 0.5) }, e.p);
      if (see(a) && see(b)) { a.code[a.i] = b.code[b.i] = 3; fakes.push([a, b]); }
    }
    for (const w of W) for (let v = 0; v < V; v++) w.f.E.set(w.code, (w.f.at + v) * 4);
    for (const m of this.meshes) m.geometry.attributes.edge.needsUpdate = true;

    // light: gather at every face vertex, then weld what touches, in space or only on screen
    const weld = new Map(), out = new Map(), add = (map, k, v) => { let e = map.get(k); if (!e) map.set(k, (e = [0, 0, 0, 0, 0])); for (let i = 0; i < 4; i++) e[i] += v[i]; e[4]++; };
    for (const w of W) {
      const L = new Float32Array(V * 4), { f, n, T, B, c } = w; out.set(f, L);
      if (!cam(n)) { for (let v = 0; v < V; v++) L[v * 4 + 3] = 0.5; continue; }
      w.k = [];
      for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
        const a = i / S - 0.5, b = j / S - 0.5, p = [0, 1, 2].map((d) => c[d] + n[d] * 0.5 + T[d] * a + B[d] * b), q = [0, 1, 2].map((d) => c[d] + n[d] * 0.52 + T[d] * a * 0.94 + B[d] * b * 0.94);
        const l = field.gather(q, n), v = j * N1 + i; L.set(l, v * 4);
        const k = [p[0], p[1], p[2], n.indexOf(1)].map((x) => Math.round(x * 6)).join(); w.k[v] = k; add(weld, k, l);
      }
    }
    for (const w of W) if (w.k) w.k.forEach((k, v) => { const e = weld.get(k), L = out.get(w.f); for (let i = 0; i < 4; i++) L[v * 4 + i] = e[i] / e[4]; });
    for (const [a, b] of fakes) {                                            // average the two rims, then fade inwards
      const rim = (e) => [...Array(N1).keys()].map((t) => (e.i === 0 ? t * N1 : e.i === 1 ? t * N1 + S : e.i === 2 ? t : S * N1 + t));
      const A = rim(a), Bv = rim(b), La = out.get(a.w.f), Lb = out.get(b.w.f);
      const pos = (e, v) => { const i = v % N1, j = Math.floor(v / N1); return canon2([0, 1, 2].map((d) => e.w.c[d] + e.w.n[d] * 0.5 + e.w.T[d] * (i / S - 0.5) + e.w.B[d] * (j / S - 0.5))); };
      for (const va of A) for (const vb of Bv) if (pos(a, va) === pos(b, vb)) for (let i = 0; i < 4; i++) La[va * 4 + i] = Lb[vb * 4 + i] = (La[va * 4 + i] + Lb[vb * 4 + i]) / 2;
    }
    this.fakes = fakes; this.to = out; this.from = null;
    if (instant) { this.write(1); this.blend = 1; } else { this.from = new Map(this.faces.map((f) => [f, f.L.slice(f.at * 4, (f.at + V) * 4)])); this.blend = 0; }
  }
  write(k) {
    for (const [f, L] of this.to) { if (!this.from || k >= 1) f.L.set(L, f.at * 4); else { const o = this.from.get(f); for (let i = 0; i < V * 4; i++) f.L[f.at * 4 + i] = o[i] + (L[i] - o[i]) * k; } }
    for (const m of this.meshes) m.geometry.attributes.gi.needsUpdate = true;
  }
  update(dt) { if (this.blend >= 1) return; this.blend = Math.min(1, this.blend + dt * 4); this.write(this.blend); }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); }
}
const canon2 = (p) => Math.round(6 * (p[0] - p[1])) + ',' + Math.round(6 * (p[2] - p[1]));
