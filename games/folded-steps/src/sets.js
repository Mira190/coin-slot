// What stands on each plinth, besides the stones the rules know about. Coordinates are cells; `T` is the
// height of the ground. ctx.a = the still part, ctx.b[i] = group i, ctx.base = never turns.
import { THREE } from '../../../arcade/gfx/kit.js';
import * as P from './parts.js';

const { B, place, box, cyl, lathe } = P, PI = Math.PI;
const NUM = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] };

// The way out: a deep doorway with a lit hall behind it. [x, y, z] is the cell the walker stands in, f the
// side of the wall block that faces them.
function portal(b, x, y, z, f, y0) {
  const m = place(x - NUM[f][0], y0, z - NUM[f][2], 0, P.FY[f], 0), q = (mat, g, X, Y, Z) => b.add(mat, g, m.clone().multiply(place(X, Y, Z)));
  const s = new THREE.Shape(), r = 0.27, h = 0.78; s.moveTo(-r, 0); s.lineTo(-r, h); s.absarc(0, h, r, PI, 0, true); s.lineTo(r, 0); const R = r + 0.1, o = new THREE.Shape(); o.moveTo(-R, 0); o.lineTo(-R, h); o.absarc(0, h, R, PI, 0, true); o.lineTo(R, 0); o.lineTo(-R, 0); o.holes.push(new THREE.Path(s.getPoints(14)));
  q('body2O', new THREE.ExtrudeGeometry(o, { depth: 0.07, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1, curveSegments: 16 }), 0, 0, 0.5); q('warm', new THREE.ShapeGeometry(s, 14), 0, 0, 0.503); q('body2O', box(0.13, 0.17, 0.12), 0, h + r + 0.06, 0.54);
  for (const k of [-1, 1]) { q('walnut', box(0.035, 0.92, 0.2, 0.006), k * 0.245, 0.46, 0.6); for (const t of [0.2, 0.7]) q('brass', box(0.04, 0.025, 0.2, 0.004), k * 0.243, t, 0.602); q('body2O', cyl(0.045, 0.05, 0.72, 14), k * 0.33, 0.36, 0.585); }
}
const inlay = (b, x, y, z) => { const g = new THREE.RingGeometry(0.29, 0.315, 40); g.rotateX(-PI / 2); b.add('brass', g, place(x, y + 0.004, z)); const c = new THREE.RingGeometry(0.0, 0.05, 20); c.rotateX(-PI / 2); b.add('brass', c, place(x, y + 0.004, z)); for (let i = 0; i < 8; i++) { const d = new THREE.CircleGeometry(i % 2 ? 0.02 : 0.035, 3); d.rotateX(-PI / 2); d.scale(2.6, 1, 0.8); b.add('brass', d, place(x, y + 0.0045, z, 0, i * PI / 4, 0).multiply(place(0.17, 0, 0))); } };
// column base gear + pinion + crank for a part turning about [x, z]; `at` is the pinion's offset
function rotorDrive(ctx, gi, mech, x, z, o = {}) {
  const T = ctx.top, y = T + 0.2 + (o.lift || 0), R = o.R || 0.78, r = o.r || 0.39, a = o.a ?? PI / 4, D = R + r; ctx.b[gi].add('brass', P.gear(R, 32, 0.11, 0.3, 6), place(x, y, z)); ctx.b[gi].add('brass', cyl(0.36, 0.4, 0.09, 32), place(x, y + 0.09, z)); const dp = o.deep || 0; ctx.base.add('iron', cyl(0.5, 0.56, y - T + dp, 32), place(x, T + (y - T - dp) / 2 - 0.03, z));
  const px = x + Math.sin(a) * D, pz = z + Math.cos(a) * D, ped = ctx.base; ped.add('iron', cyl(0.13, 0.2, y - T + 0.02, 24), place(px, T + (y - T) / 2, pz)); ped.add('body2O', cyl(0.42, 0.46, 0.08 + dp, 36), place(px, T + 0.04 - dp / 2, pz)); P.screws(ped, [0, 1, 2, 3, 4, 5].map((i) => [px + Math.cos(i * PI / 3) * 0.35, pz + Math.sin(i * PI / 3) * 0.35]), T + 0.08);
  const g = ctx.world.drive(mech, 'y', -R / r, [px, y, pz], { base: PI * 0.75, handle: { r: 0.62, axis: [0, 1, 0], up: 0.3 } }); g.bucket.add('brass', P.gear(r, 16, 0.13, 0.1, 4)); g.bucket.add('brass', cyl(0.055, 0.055, 0.24, 16), place(0, 0.15, 0)); const c = new P.Bucket(); P.crank(c, 0.62); for (const k in c.by) for (const q of c.by[k]) g.bucket.add(k, q, place(0, 0.26, 0)); return g;
}
const cren = (b, x0, x1, z0, z1, y, mat = 'body2O') => { const nx = Math.round((x1 - x0) / 0.28), nz = Math.round((z1 - z0) / 0.28); B(b, mat, x1 - x0 + 0.08, 0.06, z1 - z0 + 0.08, (x0 + x1) / 2, y + 0.03, (z0 + z1) / 2); for (let i = 0; i < nx; i += 2) for (const z of [z0 + 0.06, z1 - 0.06]) B(b, mat, 0.2, 0.17, 0.12, x0 + (i + 0.5) * (x1 - x0) / nx, y + 0.14, z); for (let i = 0; i < nz; i += 2) for (const x of [x0 + 0.06, x1 - 0.06]) B(b, mat, 0.12, 0.17, 0.2, x, y + 0.14, z0 + (i + 0.5) * (z1 - z0) / nz); };

export const SETS = {
  gate: {
    rect: [-1.5, 8.5, -1.5, 7.5], pools: [[0.5, 3.5, 3.5, 6.5]], reach: [[8, 7.6, 0.5], [-1, 4, -1]],
    build(ctx) {
      const { a, al, b, base, bl, top: T } = ctx;
      let y = P.cornice(a, -1.5, 0.5, -1.5, -0.5, 2.5); P.hipRoof(a, -1.5, 0.5, -1.5, -0.5, y, 0.62); y = P.cornice(a, -1.5, -0.5, -0.5, 0.5, 2.5); P.hipRoof(a, -1.5, -0.5, -0.5, 0.5, y, 0.5);
      P.window_(a, 0, 1.55, -1, '+z'); P.window_(a, -1, 1.55, 0, '+x', { lit: true }); P.window_(a, -1, 1.55, 0, '+z'); P.window_(a, -1, 0.3, 0, '+z', { h: 0.5 }); P.window_(a, 0, 1.55, -1, '+x', { lit: true });
      y = P.cornice(a, 6.5, 8.5, -0.5, 1.5, 5.5); P.dome(a, 7.5, y, 0.5, 0.82, { drum: 0.34 }); for (const [X, Z] of [[6.68, 1.32], [8.32, 1.32], [8.32, -0.32]]) { B(a, 'body2O', 0.2, 0.2, 0.2, X, y + 0.1, Z); P.finial(a, X, y + 0.2, Z, 0.7); }
      portal(a, 7, 3, 2, '+z', 3.5); inlay(a, 7, 3.5, 2);
      P.window_(a, 8, 3.3, 1, '+z', { lit: true }); P.window_(a, 8, 4.75, 1, '+z', { h: 0.5 }); for (const Y of [1.9, 3.3, 4.75]) for (const z of [0, 1]) P.window_(a, 8, Y, z, '+x', { lit: (Y + z) % 2 > 1.5, h: Y > 4 ? 0.5 : 0.56 }); P.window_(a, 8, 0.7, 4, '+x', { h: 0.5 }); P.window_(a, 8, 0.7, 2, '+x', { h: 0.5 });
      P.window_(a, 7, 1.1, 5, '+z', { h: 0.62 }); P.window_(a, 8, 0.5, 4, '+z', { h: 0.62 });
      P.rail(a, 8.42, 1.7, 8.42, 4.42, 1.5); P.rail(a, 7.62, 4.42, 8.42, 4.42, 1.5); P.tree(a, al, 8, P.pot(a, 8, 1.5, 3.9, 0.2, 0.26), 3.9, 0.72, 3); P.cypress(a, al, 8, P.pot(a, 8, 1.5, 3, 0.15, 0.22), 3, 0.8, 5); P.tree(a, al, 8, P.pot(a, 8, 1.5, 2.1, 0.18, 0.24), 2.1, 0.62, 9, { hue: 2 });
      cren(a, 0.5, 6.5, -1.5, -0.5, 1.5);
      P.rail(a, -0.42, 0.62, -0.42, 2.42, 0.5); P.lamp(a, -0.34, 0.5, 2.36); P.lamp(a, 7.4, 2.5, 5.4);
      rotorDrive(ctx, 1, 0, 5, 5);
      P.tree(base, bl, 3.6, T, 0.6, 1.75, 11); P.hedge(base, bl, 2.1, T, 0.4, 2.2, 0.34, 0.34, 2); P.hedge(base, bl, 4.9, T, 0.4, 1.2, 0.34, 0.34, 4); P.cypress(base, bl, 5.9, T, 1.2, 1.7, 8); P.cypress(base, bl, 5.9, T, 0.2, 1.5, 9);
      P.tree(base, bl, -1.2, T, 4, 1.25, 21, { hue: 2 }); P.hedge(base, bl, -1.2, T, 5.7, 0.4, 2.2, 0.32, 6); P.cypress(base, bl, -1.15, T, 7.15, 1.2, 10);
      B(base, 'body2O', 0.7, 0.07, 0.24, 1.6, T + 0.2, 7.1); B(base, 'body2O', 0.08, 0.18, 0.2, 1.35, T + 0.09, 7.1); B(base, 'body2O', 0.08, 0.18, 0.2, 1.85, T + 0.09, 7.1); P.lamp(base, 0.2, T, 7.1); P.lamp(base, 3.8, T, 7.1);
      P.tree(base, bl, 7.9, P.planter(base, 7.9, T, 6.9, 0.9, 0.9, 0.24), 6.9, 1.2, 31); P.cypress(base, bl, 3, P.pot(base, 3, T, 2.95, 0.17, 0.26), 2.95, 0.7, 14);
    }
  }  ,
  garden: {
    rect: [-4.5, 7.5, -4.5, 3.5], pools: [[-2.5, 3.5, -1.5, 2.5]], reach: [[5.5, 7.4, -1.5], [-2, 4, -4]], tint: { body: 0xf2dcd0 },
    build(ctx) {
      const { a, al, b, base, bl, leaves, top: T } = ctx; let y = P.cornice(a, -2.5, -1.5, -4.5, -2.5, 2.5); P.hipRoof(a, -2.5, -1.5, -4.5, -2.5, y, 0.6, 'clay'); y = P.cornice(a, -1.5, -0.5, -4.5, -3.5, 2.5); P.hipRoof(a, -1.5, -0.5, -4.5, -3.5, y, 0.5, 'clay');
      P.window_(a, -2, 1.5, -3, '+x', { lit: true }); P.window_(a, -2, 1.5, -3, '+z'); P.window_(a, -2, 0.1, -3, '+z', { lit: true }); P.window_(a, -2, -1.35, -3, '+z', { h: 0.7 }); P.window_(a, -1, 1.5, -4, '+z', { h: 0.5 }); P.window_(a, -1, 1.5, -4, '+x');
      y = P.cornice(a, 4.5, 6.5, -2.5, -0.5, 5.5); P.dome(a, 5.5, y, -1.5, 0.78, { drum: 0.4, high: 1.12 }); for (const [X, Z] of [[4.68, -0.68], [6.32, -0.68], [6.32, -2.32], [4.68, -2.32]]) { B(a, 'body2O', 0.2, 0.2, 0.2, X, y + 0.1, Z); P.finial(a, X, y + 0.2, Z, 0.7); }
      portal(a, 5, 3, 0, '+z', 3.5); inlay(a, 5, 3.5, 0);
      P.window_(a, 6, 3.4, -1, '+z', { lit: true }); P.window_(a, 6, 4.8, -1, '+z', { h: 0.5 }); for (const Y of [-1.4, 0.2, 1.9, 3.4, 4.8]) for (const z of [-1, -2]) P.window_(a, 6, Y, z, '+x', { lit: (Math.round(Y * 3) + z) % 3 === 0, h: 0.5 });
      P.window_(a, 6, 0.3, 1, '+z'); P.window_(a, 6, -1.3, 1, '+z', { h: 0.7 }); P.window_(a, 6, 0.3, 1, '+x'); P.window_(a, 6, 0.3, 0, '+x'); P.window_(a, 5, 0.7, 2, '+z', { lit: true }); P.window_(a, 4, 0.7, 2, '+z'); P.window_(a, 5, -1.1, 2, '+z', { h: 0.7 }); P.window_(a, 4, -1.1, 2, '+z', { h: 0.7 }); P.window_(a, 5, 0.7, 2, '+x'); P.window_(a, 5, -1.1, 2, '+x', { h: 0.7 });
      P.rail(a, 6.42, -0.35, 6.42, 1.42, 1.5); P.rail(a, 5.62, 1.42, 6.42, 1.42, 1.5); P.tree(a, al, 6, P.pot(a, 6, 1.5, 0.95, 0.2, 0.26), 0.95, 0.75, 3); P.cypress(a, al, 6.05, P.pot(a, 6.05, 1.5, 0.05, 0.16, 0.22), 0.05, 0.85, 5); P.lamp(a, 5.38, 2.5, 2.38);
      cren(a, 0.5, 4.5, -3.5, -2.5, -0.5); P.window_(a, 0, -1.3, -2, '+z', { h: 0.7 }); P.window_(a, 0, -1.3, -2, '+x', { h: 0.7 });
      for (const s of [-1, 1]) { P.planter(b[1], 0, 0.5, s, 0.68, 0.68, 0.1); P.hedge(b[1], leaves[1], 0, 0.57, s, 0.5, 0.5, 0.13, 5 + s); } B(b[1], 'body2O', 0.9, 0.08, 0.9, 0, -0.54, 0); for (const s of [-1, 1]) b[1].add('brass', new THREE.TorusGeometry(0.34, 0.02, 8, 16, PI / 2), place(0, -0.9, s * 0.36, 0, s > 0 ? -PI / 2 : PI / 2, 0));
      rotorDrive(ctx, 1, 0, 0, 0, { deep: 0.36 });
      P.hedge(base, bl, -3.9, T, 1.2, 0.5, 3.6, 0.36, 2); P.cypress(base, bl, -4, T, 3.1, 1.5, 9); P.tree(base, bl, -3.6, T, -3.9, 1.5, 12); P.tree(base, bl, 1.4, T, -2.05, 1.05, 15, { hue: 2 }); P.tree(base, bl, 3.2, T, -2.0, 1.2, 16); P.tree(base, bl, 6.7, T, 2.7, 1.3, 19); P.hedge(base, bl, 4.6, T, 3, 2.4, 0.4, 0.3, 21); P.cypress(base, bl, 7.05, T, -3.6, 1.6, 23); P.cypress(base, bl, 2, T, -4.1, 1.7, 24); P.tree(base, bl, 0.6, T, -4, 1.3, 25);
      for (const [x, z] of [[-1.9, 3], [2.9, 3]]) P.lamp(base, x, T, z); lilies(base, bl, T - 0.095, [[-1.9, 1.7], [-1.6, 2], [-2.1, 1.2], [2.6, -0.9], [2.9, -0.6], [2.2, 1.9], [2.6, 2.1]]); boat(base, -1.25, T - 0.06, 0.4, 0.7);
      B(base, 'body2O', 0.85, 0.07, 0.24, 0.5, T + 0.2, 3.1); B(base, 'body2O', 0.08, 0.18, 0.2, 0.2, T + 0.09, 3.1); B(base, 'body2O', 0.08, 0.18, 0.2, 0.8, T + 0.09, 3.1);
    }
  },
  stair: {
    rect: [-5.5, 6.5, -2.5, 7.5], reach: [[-4.5, 7, -2]], tint: { body: 0xdfe6e4, body2: 0xf4f6f2 }, hole: (x, z) => Math.hypot(x - 2, z - 3) < 3.4,
    build(ctx) {
      const { a, al, b, base, bl, leaves, top: T } = ctx; let y = P.cornice(a, -5.5, -3.5, -2.5, -1.5, 5.5); P.hipRoof(a, -5.5, -3.5, -2.5, -1.5, y, 0.75); portal(a, -4, 3, -1, '+z', 3.5); inlay(a, -4, 3.5, -1); y = 2.5;
      P.window_(a, -5, 4.6, -2, '+z', { lit: true }); P.window_(a, -4, 4.6, -2, '+x'); P.window_(a, -4, 2.9, -2, '+x', { lit: true }); for (const Y of [-0.7, 1.4]) P.window_(a, -5, Y, -1, '+z', { lit: Y > 0 }); P.window_(a, -4, 1.4, -1, '+x', { h: 0.62 }); P.window_(a, -4, 1.4, -1, '+z'); P.rail(a, -5.42, -0.58, -4.6, -0.58, 2.5); P.cypress(a, al, -5, P.pot(a, -5, 2.5, -1, 0.17, 0.24), -1, 0.8, 5);
      for (const z of [-1.36, -0.64]) { a.add('iron', new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-3.5, 0.9, z), V(-3.3, 2.35, z), V(-1.75, 2.47, z)), 16, 0.035, 8)); a.add('iron', cyl(0.025, 0.025, 1.7, 8), place(-2.6, 2.44, z, 0, 0, PI / 2)); a.add('iron', new THREE.TorusGeometry(0.2, 0.02, 8, 28), place(-3.12, 2.18, z)); }
      platter(ctx, 1, 0, 2, 3, 4.45); const L = leaves[1], q = b[1]; for (const [x, z, s] of [[1.6, 2.6, 4], [2.4, 3.6, 6]]) P.tree(q, L, x, P.planter(q, x, T + 0.1, z, 0.66, 0.66, 0.16), z, 0.72, s, { hue: s === 6 ? 2 : 0 }); P.hedge(q, L, 0.4, T + 0.1, 3.4, 0.36, 2.2, 0.26, 5); P.hedge(q, L, 1.9, T + 0.1, 5.6, 1.8, 0.36, 0.26, 9); P.lamp(q, 0.4, T + 0.1, 5.2); P.lamp(q, 2.7, T + 0.1, 1.4); P.cypress(q, L, 5.4, T + 0.1, 2.4, 1.15, 12); P.cypress(q, L, 5.4, T + 0.1, 3.6, 1, 13);
      P.rail(a, -3.42, 0.6, -3.42, 3.42, -0.5); P.lamp(a, -2.64, -0.5, 3.36); P.tree(base, bl, -4.6, T, 2.3, 1.7, 14); P.hedge(base, bl, -4.7, T, 4.9, 0.5, 2.6, 0.36, 15); P.tree(base, bl, -3.2, T, 5.1, 1.25, 27); P.cypress(base, bl, -4.6, T, 7, 1.6, 16); P.cypress(base, bl, -3.2, T, 7, 1.4, 17); P.tree(base, bl, 5.9, T, -1.8, 1.4, 18); P.cypress(base, bl, 1.4, T, -2.1, 1.5, 19); P.cypress(base, bl, 0.4, T, -2.1, 1.3, 20); P.tree(base, bl, -2.1, T, 6.9, 1.0, 22, { hue: 2 });
      P.tree(base, bl, -0.9, P.planter(base, -0.9, T, 7, 0.7, 0.7, 0.2), 7, 0.8, 23);
    }
  },
  lift: {
    rect: [-6.5, 3.5, -6.5, 3.5], pools: [[-4.5, 1.5, -5.5, 0.5]], reach: [[-5.5, 6, -5.5]], tint: { body: 0xe6c6b2, body2: 0xfaf3e6 },
    build(ctx) {
      const { a, al, b, base, bl, top: T, world } = ctx; const y = P.cornice(a, -6.5, -4.5, -6.5, -4.5, 4.5); P.dome(a, -5.5, y, -5.5, 0.84, { drum: 0.32, high: 0.86 }); cren(a, -6.5, -4.5, -6.5, -4.5, y - 0.02); portal(a, -5, 1, -4, '+z', 1.5); inlay(a, -5, 1.5, -4);
      for (const Y of [0.4, 2, 3.6]) { P.window_(a, -5, Y, -5, '+x', { lit: Y === 2 }); P.window_(a, -5, Y, -6, '+x', { lit: Y > 3 }); } P.window_(a, -6, 1.9, -5, '+z', { lit: true }); P.window_(a, -6, 3.6, -5, '+z'); P.window_(a, -5, 3.6, -5, '+z'); P.window_(a, -5, -0.05, -2, '+z', { h: 0.5 }); P.window_(a, -1, 0.05, -2, '+z', { h: 0.5 }); P.window_(a, -3, 0, -2, '+z', { h: 0.5 });
      P.rail(a, -6.42, -4.4, -6.42, -1.58, 0.5); P.rail(a, -6.42, -1.58, -5.6, -1.58, 0.5); P.hedge(a, al, -6, 0.5, -3, 0.5, 2.2, 0.24, 3); P.window_(a, 2, 0.9, 1, '+z', { h: 0.7 }); P.window_(a, 2, 0.9, 1, '+x', { h: 0.7 });
      // colonnade along the far bank
      for (let x = -3; x <= 3; x += 1.2) P.column(base, x, -6, T, T + 2.1, 'body2O', 0.17); B(base, 'body2O', 6.5, 0.2, 0.62, 0, T + 2.2, -6); P.cornice(base, -3.22, 3.22, -6.28, -5.72, T + 2.3); for (let i = 0; i < 22; i++) B(base, 'walnut', 0.06, 0.06, 1, -3.05 + i * 0.29, T + 2.52, -6);
      P.rail(a, -1.42, 0.62, -1.42, 2.42, 0.5); P.lamp(a, -1.36, 0.5, 2.36); P.tree(a, al, -0.95, P.pot(a, -0.95, 0.5, 2.05, 0.17, 0.24), 2.05, 0.6, 6); for (const x of [-1, 0]) P.window_(a, x, 0, 2, '+z', { h: 0.52, lit: x === 0 });
      // rack, pinion and the shaft that runs under the terrace to the crank
      const e = b[1]; e.add('brass', P.rack(3.4, 24), place(0.5, -3.45, 0)); B(e, 'brass', 1.02, 0.05, 1.02, 0, -0.52, 0, 0.01); for (const z of [-0.36, 0.36]) B(e, 'brass', 0.03, 3, 0.05, 0.505, -2, z, 0.005);
      const r = 0.3, k = -1 / r, p = world.drive(0, 'y', k, [0.89, 0, 0], { rot: [PI / 2, 0, 0], lift: true }); p.bucket.add('brass', P.gear(r, 13, 0.18, 0.08, 4)); p.bucket.add('iron', cyl(0.045, 0.045, 2.7, 14), place(0, 1.3, 0)); B(base, 'iron', 0.16, 0.5, 0.1, 0.89, T + 0.25, 0.3); B(base, 'iron', 0.16, 0.5, 0.1, 0.89, T + 0.25, -0.25);
      const g = world.drive(0, 'y', k, [0.89, 0, 2.52], { rot: [PI / 2, 0, 0], lift: true, base: -PI / 2, handle: { r: 0.4, axis: [0, 0, 1], up: 0.12 } }); P.crank(g.bucket, 0.4); base.add('brass', cyl(0.17, 0.2, 0.05, 36), place(0.89, 0, 2.52, PI / 2)); const z = 2.55; for (let i = 0; i < 6; i++) base.add('brass', cyl(0.016, 0.016, 0.02, 10), place(0.89 + Math.cos(i * PI / 3) * 0.145, Math.sin(i * PI / 3) * 0.145, z, PI / 2));
      for (const [x, zz, w, d] of [[0, -0.57, 1.3, 0.1], [-0.57, 0, 0.1, 1.24]]) B(base, 'iron', w, 0.06, d, x, T - 0.06, zz, 0.01);
      // slot the bridge rises through
      for (const [x, zz, w, d] of [[-4, -1.46, 1.1, 0.06], [-4, -2.54, 1.1, 0.06]]) B(base, 'brass', w, 0.06, d, x, T - 0.08, zz, 0.01);
      P.tree(base, bl, 2.7, T, -2.2, 1.7, 31); P.hedge(base, bl, 2.3, T, -4, 0.5, 2.2, 0.36, 32); P.cypress(base, bl, 2.2, T, -0.6, 1.5, 33); P.cypress(base, bl, 3, T, 2.9, 1.3, 34); P.tree(base, bl, -5.6, T, 0.8, 1.4, 35, { hue: 2 }); P.hedge(base, bl, -5.7, T, 2.5, 0.5, 1.5, 0.34, 36); P.lamp(base, -4.9, T, 1.1); P.tree(base, bl, -3.4, T, 2.4, 1.15, 37); P.cypress(base, bl, -2.2, T, 3, 1, 38); P.hedge(base, bl, -3.8, T, 1.2, 1.4, 0.4, 0.3, 39); P.lamp(base, 2.2, T, 3);
      lilies(base, bl, T - 0.095, [[-1.2, -4.8], [-0.8, -5.1], [-1.6, -5], [0.9, -3.6], [1.1, -3.2], [-3.9, 0], [-3.6, -0.2], [-4.1, -0.5]]); boat(base, 0.6, T - 0.06, -1.7, 0.5);
    }
  },
  orrery: {
    rect: [-5.5, 5.5, -5.5, 5.5], reach: [[4, 8.2, -2], [3, 6, 3]], tint: { body: 0xe2e2da, body2: 0xf6f2e6 }, hole: (x, z) => Math.hypot(x, z) < 4.2,
    build(ctx) {
      const { a, al, base, bl, top: T, world } = ctx; platter(ctx, 0, 0, 0, 0, 5.3);
      let y = P.cornice(a, 2.5, 4.5, -2.5, -1.5, 6.5); P.dome(a, 3, y, -2, 0.46, { drum: 0.2, lantern: false }); a.add('brass', cyl(0.07, 0.085, 0.62, 18), place(3.17, y + 0.66, -1.7, 0.95, 0.4, 0)); a.add('brass', cyl(0.09, 0.09, 0.05, 18), place(3.27, y + 0.84, -1.47, 0.95, 0.4, 0)); B(a, 'body2O', 0.3, 0.3, 0.3, 4.1, y + 0.15, -2); P.finial(a, 4.1, y + 0.3, -2, 1.2);
      portal(a, 4, 4, -1, '+z', 4.5); inlay(a, 4, 4.5, -1);
      const W = (x, y2, z, f, o) => P.window_(a, x, y2, z, f, o); for (const Y of [0.5, 2, 3.5, 5.2]) { W(3, Y, -2, '+z', { lit: Y > 3 }); W(3, Y, -2, '-z', { lit: Y === 2 }); W(4, Y, -2, '-z'); W(3, Y, -2, '-x', { lit: Y > 5 }); W(4, Y, -2, '+x', { lit: Y === 2 }); }
      for (const Y of [0.4, 1.7, 3]) for (const z of [1, 0, -1]) { W(4, Y, z, '+x', { lit: (Y * 10 + z) % 3 === 0 }); if (z < 1 || Y < 2) W(4, Y, z, '-x', { lit: z === 0 && Y < 1 }); } for (const Y of [1, 2.6]) W(4, Y, 1, '+z');
      for (const Y of [0.4, 1.8, 3.2]) for (const x of [1, 2, 3]) { W(x, Y, 3, '+z', { lit: (x + Math.round(Y)) % 3 === 0 }); W(x, Y, 3, '-z', { lit: x === 2 && Y > 1 && Y < 2 }); } for (const Y of [0.4, 1.8, 3.2]) { W(1, Y, 3, '-x'); W(3, Y, 3, '+x', { lit: Y > 3 }); }
      for (const x of [0, -1, -2]) { W(x, 0.5, -2, '-z', { h: 0.7 }); } W(0, 1, -2, '+x'); W(-2, 0.6, -1, '+z', { h: 0.8 }); W(-2, 0.6, -1, '-x', { h: 0.8 }); W(-2, 0.6, -2, '-x', { h: 0.8 }); W(-1, 0.6, -2, '+z', { h: 0.8 }); for (const x of [0, 1, 2]) W(x, 0, -1, '+z', { h: 0.5 }); W(2, 0, -1, '+x', { h: 0.5 });
      // the armillary in the middle
      B(a, 'body2O', 1.1, 0.12, 1.1, 0, 0.53, 0); a.add('brass', lathe([[0.16, 0], [0.12, 0.03], [0.04, 0.08], [0.03, 0.2], [0.05, 0.24], [0.02, 0.28]], 24), place(0, 0.59, 0)); for (const [rx, rz, r] of [[0, 0, 0.36], [PI / 2, 0, 0.35], [PI / 2 + 0.41, 0, 0.32], [0, 1.2, 0.33], [1.1, 0.5, 0.29]]) a.add('brass', new THREE.TorusGeometry(r, 0.012, 8, 56).scale(1, 1, 1), place(0, 1.2, 0, rx, rz, 0)); a.add('brass', new THREE.SphereGeometry(0.075, 20, 14), place(0, 1.2, 0)); a.add('brass', cyl(0.008, 0.008, 0.86, 8), place(0, 1.2, 0, 0.41));
      P.tree(a, al, -2.4, P.planter(a, -2.4, T + 0.1, 1.9, 0.8, 0.8, 0.2), 1.9, 0.9, 41); P.hedge(a, al, -1.2, T + 0.1, 1.2, 1.4, 0.36, 0.28, 42); P.hedge(a, al, 1.9, T + 0.1, 0.9, 1.6, 0.36, 0.28, 43); P.cypress(a, al, -3.2, T + 0.1, 0.6, 1.1, 44); P.cypress(a, al, -0.6, T + 0.1, 3.6, 1.2, 45); P.cypress(a, al, 0.6, T + 0.1, -4, 1.1, 46); P.tree(a, al, 1.8, T + 0.1, -3.6, 1.15, 47, { hue: 2 }); P.cypress(a, al, -3.9, T + 0.1, -1.6, 1.2, 48); P.lamp(a, 0.4, T + 0.1, 1.7); P.lamp(a, -1.6, T + 0.1, 3.7); P.lamp(a, 2.7, T + 0.1, -3.4);
      for (const [x, z, h] of [[-4.9, -4.9, 1.5], [-4.9, 4.9, 1.2], [4.9, -4.9, 1.4]]) P.cypress(base, bl, x, T, z, h, x * 3 + z); for (const [x, z] of [[-4.95, 4.2], [-4.2, 4.95], [4.95, -4.2], [4.2, -4.95]]) P.hedge(base, bl, x, T, z, 0.5, 0.5, 0.3, x + z * 5);
    }
  }
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// a turning floor: slate disc with brass inlay, toothed rim, and a crank whose pinion meshes with it
function platter(ctx, gi, mech, x, z, R) {
  const T = ctx.top, b = ctx.b[gi], w = ctx.world, y = T + 0.05; b.add('slate', cyl(R - 0.12, R - 0.12, 0.1, 120), place(x, y, z), 0.3); b.add('brass', rimRing(R, Math.round(R * 2 * PI / 0.155), 0.085), place(x, y, z));
  for (const r of [R - 0.42, R - 0.5, R * 0.52]) { const g = new THREE.RingGeometry(r, r + 0.022, 140); g.rotateX(-PI / 2); b.add('brass', g, place(x, T + 0.102, z)); } for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, l = i % 12 ? (i % 4 ? 0.05 : 0.09) : 0.24; B(b, 'brass', l, 0.006, 0.014, x + Math.cos(a) * (R - 0.52 - l / 2), T + 0.101, z - Math.sin(a) * (R - 0.52 - l / 2), 0, a); }
  const r = 0.42, d = (R + r + 0.01) * Math.SQRT1_2, px = x + d, pz = z + d; ctx.base.add('body2O', cyl(0.52, 0.56, 0.05, 40), place(px, T + 0.01, pz)); P.screws(ctx.base, [0, 1, 2, 3, 4, 5].map((i) => [px + Math.cos(i * PI / 3) * 0.47, pz + Math.sin(i * PI / 3) * 0.47]), T + 0.035);
  const pin = w.drive(mech, 'y', -R / r, [px, y, pz]); pin.bucket.add('brass', P.gear(r, 17, 0.1, 0.1, 4)); const c = w.drive(mech, 'y', -2, [px, T + 0.12, pz], { base: PI * 0.25, handle: { r: 0.62, axis: [0, 1, 0], up: 0.22 } }); c.bucket.add('brass', cyl(0.05, 0.05, 0.2, 14), place(0, 0.08, 0)); const k = new P.Bucket(); P.crank(k, 0.62); for (const m in k.by) for (const g of k.by[m]) c.bucket.add(m, g, place(0, 0.16, 0));
}
function rimRing(R, n, h) { const s = new THREE.Shape(), p = []; for (let i = 0; i < n; i++) for (const [t, k] of [[-0.27, -0.035], [-0.13, 0.035], [0.13, 0.035], [0.27, -0.035]]) { const a = (i + t) / n * PI * 2; p.push([Math.cos(a) * (R + k), Math.sin(a) * (R + k)]); } p.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const q = new THREE.Path(); for (let i = 0; i <= 120; i++) { const a = -i / 120 * PI * 2; i ? q.lineTo(Math.cos(a) * (R - 0.13), Math.sin(a) * (R - 0.13)) : q.moveTo(R - 0.13, 0); } s.holes.push(q); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-PI / 2); g.translate(0, -h / 2 + 0.012, 0); return g; }
function lilies(b, L, y, at) { at.forEach(([x, z], i) => { const g = new THREE.CircleGeometry(0.13 + (i % 3) * 0.025, 20, 0.2, 5.9); g.rotateX(-PI / 2); b.add('lily', g, place(x, y + i * 0.0006, z, 0, i * 1.7, 0)); if (i % 3 === 0) for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; const p = new THREE.SphereGeometry(0.035, 6, 4).scale(0.45, 0.3, 1.2); b.add('paper2', p, place(x + Math.cos(a) * 0.03, y + 0.03 + (k % 2) * 0.016, z + Math.sin(a) * 0.03, -0.7, PI / 2 - a, 0)); } }); }
function boat(b, x, y, z, a) { const s = new THREE.Shape(); s.moveTo(-0.42, 0); s.quadraticCurveTo(-0.1, 0.17, 0.34, 0.12); s.lineTo(0.34, -0.12); s.quadraticCurveTo(-0.1, -0.17, -0.42, 0); const h = new THREE.Shape(s.getPoints(10)), k = new THREE.Path(); k.moveTo(-0.34, 0); k.quadraticCurveTo(-0.08, 0.135, 0.31, 0.095); k.lineTo(0.31, -0.095); k.quadraticCurveTo(-0.08, -0.135, -0.34, 0); h.holes.push(k); const g = new THREE.ExtrudeGeometry(h, { depth: 0.12, bevelEnabled: false, curveSegments: 10 }); g.rotateX(-PI / 2); const f = new THREE.ShapeGeometry(s, 10); f.rotateX(-PI / 2); const m = place(x, y - 0.05, z, 0, a, 0); b.add('walnut', g, m); b.add('walnut', f, m.clone().multiply(place(0, 0.03, 0))); for (const t of [-0.08, 0.16]) b.add('walnut', box(0.06, 0.012, 0.23, 0), m.clone().multiply(place(t, 0.095, 0))); b.add('walnut', cyl(0.008, 0.008, 0.55, 6), m.clone().multiply(place(0.02, 0.125, 0.03, 0, 0.2, PI / 2 + 0.05))); }
