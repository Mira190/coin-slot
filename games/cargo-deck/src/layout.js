// The deck as data. x runs forward, z to starboard, y up; main deck at 0, hatch covers at HY.
// One half is written out and turned 180 degrees for the other, so neither team has the better end.
export const LX = 20.4, LZ = 10.4, HY = 1.1, HX0 = 3.6, HX1 = 16.4, HZ = 6.7, SEA = -6.4;
export const CL = 6.06, CW = 2.44, CH = 2.59, BAY = [13.2, 6.9], ROW = 2.6;
export const PAINT = { brick: [0.47, 0.1, 0.065], ochre: [0.72, 0.42, 0.06], teal: [0.055, 0.29, 0.29], navy: [0.06, 0.13, 0.29], cream: [0.74, 0.71, 0.62], green: [0.13, 0.28, 0.16], orange: [0.76, 0.24, 0.05], grey: [0.36, 0.39, 0.4], sky: [0.2, 0.42, 0.56], rust: [0.3, 0.13, 0.07] };

// containers: [bay x, row z, tier, colour, livery]
const half = [[-BAY[0], -2, 0, 'teal', 0], [-BAY[0], -2, 1, 'cream', 1], [-BAY[0], 0, 0, 'ochre', 2], [-BAY[1], -1, 0, 'navy', 3], [-BAY[1], -1, 1, 'brick', 4], [-BAY[1], 2, 0, 'sky', 5]];
const other = ['brick', 'green', 'teal', 'orange', 'cream', 'ochre'], lv = [4, 5, 0, 2, 1, 3];
export const BOXES = [
  ...half.map(([x, r, t, c, l]) => ({ x, z: r * ROW, y: HY + t * CH, c, l })),
  ...half.map(([x, r, t], i) => ({ x: -x, z: -r * ROW, y: HY + t * CH, c: other[i], l: lv[i], flip: true }))
];
export const SLOTS = [{ x: -BAY[1], z: ROW }, { x: BAY[1], z: -ROW }];       // where the crane can set its box down

// props: [type, x, z, level, turn]  sizes are [along x, height, along z] before turning
export const SIZE = {
  winch: [2.1, 1.3, 1.6], vent: [0.8, 1.55, 0.8], locker: [1.3, 1.95, 0.7], bin: [1.9, 0.98, 0.85], crate: [1.1, 1.1, 1.1], crateS: [0.8, 0.8, 0.8], tarp: [2.2, 1.28, 1.7],
  raft: [1.75, 1.2, 0.95], bollard: [1.15, 0.6, 0.5], reel: [1.25, 1.25, 0.95], drums: [1.25, 0.9, 1.25], hose: [0.75, 1.25, 0.32], coil: [1, 0.22, 1]
};
const H = 1, D = 0, hp = [
  ['tarp', -17.9, 0, D, 1], ['bin', -18.6, 6.1, D, 0], ['winch', -18.5, -6.2, D, 1], ['vent', -17.1, 8.6, D, 0], ['locker', -20.0, 4.0, D, 1], ['coil', -19.6, -3.4, D, 0], ['bollard', -16.6, 9.85, D, 0], ['bollard', -17.4, -9.85, D, 0],
  ['bin', -14.2, 9.6, D, 0], ['locker', -9.1, 7.12, D, 0], ['raft', -6.4, 9.6, D, 0], ['vent', -4.3, 7.25, D, 0], ['hose', -14.6, 6.93, D, 0], ['coil', -10.8, 9.6, D, 0],
  ['locker', -14.3, -7.12, D, 0], ['bin', -11.3, -9.6, D, 0], ['crate', -5.3, -9.5, D, 0], ['crateS', -4.3, -9.65, D, 0], ['vent', -5.6, -7.25, D, 0], ['bollard', -13.9, -9.85, D, 0],
  ['tarp', -12.6, 5.35, H, 0], ['crate', -10.7, 1.95, H, 0], ['reel', -5.1, 0.78, H, 0], ['crate', -5.0, -5.95, H, 0], ['drums', -14.9, -2.0, H, 0], ['crateS', -10.6, 2.95, H, 0],
  ['winch', 0, 5.1, D, 0], ['bin', -2.9, 8.7, D, 1], ['coil', 1.6, 7.6, D, 0]
];
export const PROPS = [...hp.map(([t, x, z, l, r]) => ({ t, x, z, y: l * HY, r })), ...hp.map(([t, x, z, l, r]) => ({ t, x: -x, z: -z, y: l * HY, r: r + 2 }))];
// stairs onto the hatch covers: [x, z of the hatch edge, direction walked down]
const hs = [[-HX1, -2.6, -1, 0], [-HX1, 2.6, -1, 0], [-HX0, 0, 1, 0], [-HX0, -5.2, 1, 0], [-12, HZ, 0, 1], [-8.4, -HZ, 0, -1]];
export const STAIRS = [...hs, ...hs.map(([x, z, a, b]) => [-x, -z, -a, -b])].map(([x, z, dx, dz]) => ({ x, z, dx, dz }));
export const STEP = 0.32, STEPS = 3, STAIR_W = 1.5;

export const solids = [];
const add = (x, y, z, w, h, d, o = {}) => { const s = { x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, shot: true, ...o }; solids.push(s); return s; };
const hx = (HX0 + HX1) / 2, hw = HX1 - HX0, G = [0.2, 0.25, 0.21];
for (const s of [-1, 1]) {
  add(s * hx, -0.5, 0, hw, HY + 0.5, HZ * 2, { c: G, mat: 'steel' });
  add(0, 0, s * (LZ + 0.5), LX * 2 + 2, 6, 1, { shot: false, c: null });                  // rails stop bodies, not bullets
}
add(-LX - 2, 0, 0, 4, 14, 24, { c: [0.72, 0.72, 0.68] });
add(LX + 3.3, 0, 0, 6.1, 6.3, 21, { c: [0.35, 0.2, 0.14] });
add(0, 0, 0, 2.7, 9, 2.7, { c: [0.72, 0.6, 0.36], round: true });
for (const s of STAIRS) for (let i = 0; i < STEPS; i++) { const h = HY * (STEPS - i) / (STEPS + 1), o = (i + 0.5) * STEP; add(s.x + s.dx * o, 0, s.z + s.dz * o, s.dx ? STEP : STAIR_W, h, s.dz ? STEP : STAIR_W, { c: G }); }
for (const b of BOXES) add(b.x, b.y, b.z, CL, CH, CW, { c: PAINT[b.c], box: b });
for (const p of PROPS) { if (p.t === 'coil') continue; const [w, h, d] = SIZE[p.t]; add(p.x, p.y, p.z, p.r % 2 ? d : w, h, p.r % 2 ? w : d, { c: p.t.startsWith('crate') ? [0.42, 0.3, 0.17] : p.t === 'tarp' ? [0.12, 0.25, 0.3] : [0.3, 0.3, 0.28], mat: p.t.startsWith('crate') ? 'wood' : p.t === 'tarp' ? 'cloth' : 'steel' }); }
export const load = add(SLOTS[0].x, HY, SLOTS[0].z, CL, CH, CW, { c: PAINT.orange, dyn: true });
export function moveLoad(x, y, z) { load.x0 = x - CL / 2; load.x1 = x + CL / 2; load.z0 = z - CW / 2; load.z1 = z + CW / 2; load.y0 = y; load.y1 = y + CH; }
