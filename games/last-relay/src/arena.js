// The site around the relay: 72 x 56 m in three lanes that all meet at the mast.
//   west   a warehouse you can enter, with an upper floor and a footbridge back into the yard
//   north  a raised loading dock under a canopy
//   east   a container yard: alleys, one container open at both ends, a walkway on top, a gantry crane
//   south  the service road: a lorry, a guard booth, fuel tanks and the gate
// Everything here goes through the helpers in world.js, so it is drawn, solid and walkable in one step.
import { THREE, Batch, trs } from '../../../arcade/gfx/kit.js';
import { fixedLamps, num } from '../../../arcade/fps/arena.js';

export const HX = 36, HZ = 28;
const PI = Math.PI;

// ---------- lamps and roofs ----------
// The many small lamps never move, so they are part of the shader: diffuse light only, a few operations
// each, instead of a full light. Roofs keep the sky's light out of the rooms below them.
// [x, y, z, colour, power, reach, indoors]
export const LAMPS = [
  [-23, 5.2, -7, 0xffb066, 120, 14, 1], [-24, 5.2, 4.5, 0xffb066, 120, 14, 1], [-33.4, 5.3, 0, 0xcfe0ff, 60, 12, 1], [-33.4, 5.3, -9.2, 0xcfe0ff, 60, 12, 1], [-25, 2.5, 12, 0xffa455, 24, 7, 1],
  [-10.5, 4.2, -25.4, 0xffa455, 60, 11, 0], [3.5, 4.2, -25.4, 0xffa455, 60, 11, 0], [13, 4.4, -26.6, 0xff7a40, 46, 10, 0], [18.2, 2.3, -9, 0xbfe0ff, 12, 5.5, 0],
  [28, 4.6, -24.6, 0xcfe2ff, 80, 13, 0], [35, 4.4, 9, 0xff7a40, 46, 10, 0], [-8.6, 2.3, 22, 0xffc27a, 22, 7, 0], [26, 4.6, 26.6, 0xffb873, 80, 13, 0]
];
export const HALL = { x0: -36, x1: -19, z0: -12, z1: 14, y: 6.5 }, GAP = { x0: -29, x1: -25, z0: -7, z1: 8 };
// x0, x1, z0, z1, height: no rain below these
export const ROOFS = [[HALL.x0, GAP.x0, HALL.z0, HALL.z1, HALL.y], [GAP.x1, HALL.x1 + 0.3, HALL.z0, HALL.z1, HALL.y], [GAP.x0, GAP.x1, HALL.z0, GAP.z0, HALL.y], [GAP.x0, GAP.x1, GAP.z1, HALL.z1, HALL.y], [-14.2, 8.2, -HZ, -23, 4.5], [-10.2, -7, 20.4, 23.6, 2.75]];
export const covered = (x, y, z) => ROOFS.some((r) => x > r[0] && x < r[1] && z > r[2] && z < r[3] && y < r[4]);
const f = num;
export const RAIN_GLSL = 'float open(vec3 p){ ' + ROOFS.map((r) => `if (p.x > ${f(r[0])} && p.x < ${f(r[1])} && p.z > ${f(r[2])} && p.z < ${f(r[3])} && p.y < ${f(r[4])}) return 0.0;`).join(' ') + ' return 1.0; }';

const col = new THREE.Color();
fixedLamps(LAMPS, `
  float indoors(vec3 p){ vec3 a = smoothstep(vec3(${f(HALL.x0 - 1)}, -2.0, ${f(HALL.z0 + 0.1)}), vec3(${f(HALL.x0)}, -1.0, ${f(HALL.z0 + 0.3)}), p) * (1.0 - smoothstep(vec3(${f(HALL.x1 - 0.3)}, ${f(HALL.y - 0.1)}, ${f(HALL.z1 - 0.3)}), vec3(${f(HALL.x1 - 0.1)}, ${f(HALL.y + 0.1)}, ${f(HALL.z1 - 0.1)}), p)); return a.x * a.y * a.z; }
  float skyOpen(vec3 p, float room){
    vec2 g = max(abs(p.xz - vec2(${f((GAP.x0 + GAP.x1) / 2)}, ${f((GAP.z0 + GAP.z1) / 2)})) - vec2(${f((GAP.x1 - GAP.x0) / 2)}, ${f((GAP.z1 - GAP.z0) / 2)}), 0.0);
    float in1 = 0.1 + 0.42 * exp(-length(g) * 0.35) + 0.4 * (1.0 - smoothstep(0.0, 5.0, ${f(HALL.x1)} - p.x)) * (1.0 - smoothstep(1.0, 4.5, p.y));
    float dock = p.y < 4.6 ? smoothstep(-14.5, -13.0, p.x) * (1.0 - smoothstep(7.0, 8.5, p.x)) * (1.0 - smoothstep(-27.0, -22.8, p.z)) : 0.0;
    return mix(1.0 - 0.6 * dock, min(in1, 1.0), room); }`);

// ---------- the site ----------
export function buildSite(H) {
  const { put, box, solid, cyl, pipe, container, jersey, bags, crate, drum, shutter, win, line, V, r, M, lit, cold, scene } = H, rail = (x, y, z, w, h, d) => { solid(x, y, z, w, h, d); H.solids[H.solids.length - 1].rail = true; };
  // straight railing between two points at floor height y
  const railing = (x0, z0, x1, z1, y) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.6)), along = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (let i = 0; i <= n; i++) cyl(0.026, 1.05, M.yellow, x0 + (x1 - x0) * i / n, y, z0 + (z1 - z0) * i / n, { seg: 8 }); for (const h of [0.52, 1.05]) box(along ? L : 0.045, 0.045, along ? 0.045 : L, M.yellow, (x0 + x1) / 2, y + h - 0.02, (z0 + z1) / 2, { sharp: true }); box(along ? L : 0.02, 0.12, along ? 0.02 : L, M.dark, (x0 + x1) / 2, y, (z0 + z1) / 2, { sharp: true }); rail((x0 + x1) / 2, y, (z0 + z1) / 2, along ? L : 0.07, 1.08, along ? 0.07 : L); };
  // steel stair: starts at (x, z), climbs `n` steps towards (dx, dz)
  const stair = (x, z, dx, dz, n, w, rise = 0.2, run = 0.32, rails = true) => {
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * run, top = (i + 1) * rise, px = x + dx * a, pz = z + dz * a; box(dx ? run + 0.03 : w, 0.05, dx ? w : run + 0.03, M.steel, px, top - 0.05, pz, { sharp: true }); box(dx ? 0.02 : w, rise - 0.05, dx ? w : 0.02, M.dark, px - dx * run / 2, top - rise, pz - dz * run / 2, { sharp: true }); const low = Math.max(0, top - 0.4); solid(px, low, pz, dx ? run : w, top - low, dx ? w : run); }
    const L = n * run, R = n * rise, l = Math.hypot(L, R), a = Math.atan2(R, L), cx = x + dx * L / 2, cz = z + dz * L / 2, ry = Math.atan2(dx, dz);
    for (const s of [-1, 1]) { const ox = dz * s * w / 2, oz = dx * s * w / 2; box(0.06, 0.26, l, M.yellow, cx + ox, R / 2 - 0.2, cz + oz, { ry, rx: -a, sharp: true }); if (!rails) continue; box(0.045, 0.045, l, M.yellow, cx + ox, R / 2 + 0.98, cz + oz, { ry, rx: -a, sharp: true }); for (let i = 0; i <= 4; i++) cyl(0.024, 1, M.yellow, x + dx * L * i / 4 + ox, R * i / 4, z + dz * L * i / 4 + oz, { seg: 8 }); }
  };
  const bulb = (x, y, z, c, hang = 0) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(7) })); m.position.set(x, y, z); scene.add(m); m.userData.noAO = true; put(new THREE.CylinderGeometry(0.07, 0.3, 0.2, 18, 1, true), M.dark, x, y + 0.12, z); if (hang) cyl(0.012, hang, M.dark, x, y + 0.2, z, { seg: 6 }); const g = H.glow(c, 1.9, 0.8); g.position.set(x, y, z); scene.add(g); };

  // ---- buildings that close the site ----
  const wall = (x, z, w, d, h, m = M.concrete) => box(w, h, d, m, x, 0, z, { solid: true, uv: 0.25, rad: 0.05 });
  wall(-9, -HZ - 3, 54, 6, 10.5); wall(29.5, -31, 23, 10, 16, M.brick); wall(HX + 3, 4, 6, 60, 13); wall(-HX - 3, -20, 6, 16, 9, M.brick); wall(-HX - 3, 1, 6, 26, 8.2); wall(-HX - 3, 21.5, 6, 15, 10.5);
  wall(-21.5, HZ + 0.4, 32, 0.8, 4.4); wall(21, HZ + 0.4, 32, 0.8, 4.4);
  for (const [x, z, w, d, h] of [[-9, -HZ + 0.12, 54, 0.45, 10.9], [HX - 0.1, 2, 0.45, 56, 13.4], [29.5, -25.9, 23, 0.5, 16.4]]) { box(w, 0.5, d, M.concrete, x, h - 0.45, z, { uv: 0.25 }); box(w, 0.35, d + 0.1, M.concrete, x, 0, z, { uv: 0.25 }); }
  for (let i = 0; i < 11; i++) box(0.65, 10.3, 0.5, M.concrete, -36 + i * 5.2, 0, -HZ + 0.15, { solid: true, uv: 0.25 }); for (let i = 0; i < 5; i++) box(0.7, 15.8, 0.4, M.concrete, 18.4 + i * 4.3, 0, -25.9, { uv: 0.25 }); for (let i = 0; i < 9; i++) box(0.5, 12.8, 0.65, M.concrete, HX - 0.15, 0, -23 + i * 6, { uv: 0.25 });
  for (let i = 0; i < 10; i++) win(-33.4 + i * 5.2, 6.9, -HZ + 0.03, 0, [M.glassDark, lit, M.glassDark, M.glassDark, cold, M.glassDark, lit, lit, M.glassDark, M.glassDark][i]);
  for (let i = 0; i < 4; i++) for (const y of [4.8, 8.3, 11.8]) win(20.5 + i * 4.3, y, -25.98, 0, (i * 5 + y * 2) % 7 < 2 ? lit : i === 2 && y > 11 ? cold : M.glassDark);
  for (let i = 0; i < 8; i++) for (const y of [5.6, 9.2]) win(HX - 0.03, y, -20 + i * 6, -PI / 2, (i * 3 + y) % 7 < 1.4 ? lit : i === 4 && y < 6 ? cold : M.glassDark);
  for (let i = 0; i < 2; i++) win(-HX + 0.03, 6.6, 18.5 + i * 5, PI / 2, i ? lit : M.glassDark);
  for (const [y, ra, m] of [[5.3, 0.11, M.rust], [5.6, 0.07, M.steel], [9.2, 0.14, M.grey]]) pipe([[-35.5, y, -HZ + 0.62], [-20, y, -HZ + 0.62], [-6, y, -HZ + 0.62], [6, y, -HZ + 0.62], [17.6, y, -HZ + 0.62]], ra, m);
  for (const x of [-29, -17.4, 9.4]) { pipe([[x, 0, -HZ + 0.62], [x, 4, -HZ + 0.62], [x, 9.9, -HZ + 0.62]], 0.08, M.rust); for (let y = 1; y < 10; y += 2) box(0.26, 0.08, 0.3, M.dark, x, y, -HZ + 0.52); }
  for (const z of [-17, 1.5, 21.3]) pipe([[HX - 0.55, 0, z], [HX - 0.55, 6, z], [HX - 0.55, 12.4, z]], 0.1, M.grey);
  for (const [x, y, z, ry] of [[-25.6, 2.8, -HZ + 0.75, 0], [16.4, 7.4, -HZ + 0.7, 0], [HX - 0.7, 3, 14.2, PI / 2], [HX - 0.7, 3, -13, PI / 2]]) { box(1.3, 1, 0.75, M.grey, x, y, z, { ry }); for (let i = 0; i < 7; i++) box(1.05, 0.03, 0.05, M.dark, x + Math.sin(ry) * -0.39, y + 0.18 + i * 0.1, z + Math.cos(ry) * 0.39, { ry }); }
  // the three doors the breaker comes through; tank.js has the same places
  shutter(-22, -HZ + 0.1, 3.8, 3.7, M.rust, 0); shutter(13, -HZ + 0.1, 3.8, 3.7, M.grey, 0); shutter(HX - 0.1, 9, 4.4, 4, M.blue, PI / 2); bulb(13, 4.35, -HZ + 1, 0xff7a40); bulb(HX - 1, 4.4, 9, 0xff7a40);
  // chimney and roof plant: something to steer by from anywhere on the site
  put(new THREE.CylinderGeometry(1.5, 2.3, 44, 28), M.brick, -48, 22, -47); for (const y of [30, 35, 40]) put(new THREE.CylinderGeometry(1.75, 1.8, 1.8, 28), M.barrier, -48, y, -47);
  for (const [x, z, s] of [[-30, -32, 2.4], [-3, -31.5, 3], [27, -32, 3.2]]) { const y = x > 20 ? 16 : 10.5; box(s * 1.4, s, s, M.grey, x, y, z); cyl(s * 0.36, 0.4, M.dark, x - s * 0.3, y + s, z, { seg: 24 }); }

  // ---- north: loading dock ----
  box(22, 1.08, 4.6, M.concrete, -3, 0, -25.7, { solid: true, uv: 0.25 }); box(22, 0.14, 0.09, M.yellow, -3, 0.94, -23.37); for (let i = 0; i < 9; i++) box(0.3, 0.5, 0.14, M.rubber, -13.2 + i * 2.55, 0.35, -23.33);
  const steps = (x, z, dx, dz, w) => { for (let i = 0; i < 6; i++) { const h = 1.08 - i * 0.18, a = (i + 0.5) * 0.4; box(dx ? 0.42 : w, h, dx ? w : 0.42, M.concrete, x + dx * a, 0, z + dz * a, { solid: true, rad: 0.012 }); } };
  steps(8, -25.6, 1, 0, 2.4); steps(-3, -23.4, 0, 1, 2.6); steps(-14, -25.6, -1, 0, 2.4);
  for (const x of [-9.8, -4.6, 0.6, 5.6]) { shutter(x, -HZ + 0.12, 3.2, 4.0, x < 0 ? M.grey : M.blue, 0); }
  box(22.4, 0.16, 5, M.corr, -3, 4.5, -25.6, { uv: 0.5 }); box(22.4, 0.3, 0.14, M.yellow, -3, 4.42, -23.1); solid(-3, 4.42, -25.6, 22.4, 0.3, 5); for (const x of [-13.7, -6.4, 0.6, 7.7]) { box(0.2, 3.36, 0.2, M.grey, x, 1.08, -23.7, { solid: true }); pipe([[x, 3.6, -23.7], [x, 4.4, -24.6]], 0.04, M.steel); }
  bulb(-10.5, 4.2, -25.4, 0xffa455, 0.1); bulb(3.5, 4.2, -25.4, 0xffa455, 0.1); crate(-8.2, 1.08, -25, 1.1, 0.1); crate(-7, 1.08, -25.3, 1.1, -0.15); crate(-7.7, 2.18, -25.1, 0.85, 0.3); crate(4.6, 1.08, -24.6, 1.05, 0.2); bags(1.8, -24, 4, 4, 0, 1.08);

  // ---- west: the warehouse ----
  const S = (x0, x1, z0, z1, y0, y1, m = M.brick) => { box(x1 - x0, y1 - y0, z1 - z0, m, (x0 + x1) / 2, y0, (z0 + z1) / 2, { solid: true, uv: 0.25, sharp: true }); }, E0 = HALL.x1 - 0.36, E1 = HALL.x1;
  box(17, 0.05, 26, M.slab, -27.5, 0, 1, { sharp: true, uv: 0.25 });
  S(E0, E1, -12, -9, 0, 6.5); S(E0, E1, -9, -4.5, 4.2, 6.5); S(E0, E1, -4.5, -2.5, 0, 6.5); S(E0, E1, -2.5, 3, 0, 1.1); S(E0, E1, -2.5, 3, 2.7, 6.5); S(E0, E1, 3, 4.8, 0, 6.5); S(E0, E1, 4.8, 9.3, 4.2, 6.5); S(E0, E1, 9.3, 11, 0, 6.5); S(E0, E1, 11, 13, 0, 3); S(E0, E1, 11, 13, 5.3, 6.5); S(E0, E1, 13, 14, 0, 6.5);
  S(-36, -27.5, -12, -11.64, 0, 6.5); S(-27.5, -23.5, -12, -11.64, 4, 6.5); S(-23.5, E0, -12, -11.64, 0, 6.5); S(-36, -24, 13.64, 14, 0, 6.5); S(-24, -21.4, 13.64, 14, 2.55, 6.5); S(-21.4, E0, 13.64, 14, 0, 6.5);
  for (const [z, w, y] of [[-6.75, 4.9, 4.2], [7.05, 4.9, 4.2], [0.25, 5.9, 2.7], [12, 2.3, 5.3]]) box(0.5, 0.3, w, M.concrete, -19.18, y - 0.02, z); box(0.56, 0.12, 5.9, M.concrete, -19.18, 1.08, 0.25); for (const z of [-12, -4.4, -2.7, 3.1, 4.7, 9.4, 14]) box(0.5, 6.7, 0.42, M.concrete, -19, 0, z, { uv: 0.25 }); for (const z of [-9, -4.5, 4.8, 9.3]) { box(0.14, 1.1, 0.14, M.yellow, -18.62, 0, z, { solid: true }); }
  for (const z of [-0.95, 1.6]) box(0.08, 1.6, 0.08, M.dark, -19.18, 1.1, z);
  // roof in four sheets around the skylight, on trusses
  for (const [x0, x1, z0, z1, h] of ROOFS.slice(0, 4)) { box(x1 - x0, 0.1, z1 - z0, M.corr, (x0 + x1) / 2, h, (z0 + z1) / 2, { sharp: true, uv: 0.5 }); solid((x0 + x1) / 2, h, (z0 + z1) / 2, x1 - x0, 0.12, z1 - z0); }
  box(0.4, 0.5, 26.6, M.concrete, -18.9, 6.45, 1, { uv: 0.25 }); for (let i = 0; i <= 6; i++) box(4, 0.07, 0.07, M.dark, -27, 6.5, -7 + i * 2.5, { sharp: true }); for (const x of [-28.9, -27, -25.1]) box(0.07, 0.09, 15, M.dark, x, 6.5, 0.5, { sharp: true });
  for (let i = 0; i < 6; i++) { const z = -10 + i * 4.4; box(16.5, 0.14, 0.12, M.steel, -27.6, 6.34, z, { sharp: true }); box(16.5, 0.12, 0.12, M.steel, -27.6, 5.6, z, { sharp: true }); for (let k = 0; k < 12; k++) { const a = -35.7 + k * 1.36, up = k % 2; box(0.05, 1.54, 0.05, M.steel, a + 0.68, 5.25, z, { rz: up ? 1.09 : -1.09, sharp: true }); } box(0.24, 5.6, 0.3, M.grey, -35.75, 0, z); box(0.24, 5.6, 0.3, M.grey, -19.5, 0, z); }
  bulb(-23, 5.2, -7, 0xffb066, 0.3); bulb(-24, 5.2, 4.5, 0xffb066, 0.3); bulb(-33.4, 5.3, 0, 0xcfe0ff, 0.2); bulb(-33.4, 5.3, -9.2, 0xcfe0ff, 0.2); bulb(-25, 2.5, 12, 0xffa455);
  // upper floor: along the west wall, then along the south wall to the bridge door
  const deck = (x0, x1, z0, z1, y = 3) => { box(x1 - x0, 0.06, z1 - z0, M.plate, (x0 + x1) / 2, y - 0.06, (z0 + z1) / 2, { sharp: true, uv: 1 }); solid((x0 + x1) / 2, y - 0.15, (z0 + z1) / 2, x1 - x0, 0.15, z1 - z0); };
  deck(-35.9, -31, -11.5, 13.6); deck(-31, -19.36, 10, 13.6); box(0.16, 0.28, 21.5, M.yellow, -31, 2.66, -0.75); box(11.6, 0.28, 0.16, M.yellow, -25.2, 2.66, 10);
  for (const [x, z] of [[-31, -11], [-31, -4.5], [-31, 2], [-27.4, 10], [-20.4, 10]]) box(0.18, 2.7, 0.18, M.grey, x, 0, z, { solid: true });
  railing(-31, -11.3, -31, 9.8, 3); railing(-29.5, 10, -19.5, 10, 3); stair(-30.25, 5.2, 0, 1, 15, 1.3);
  // racks, stacks and a bench downstairs; low cover upstairs
  const rack = (x, z, n) => { for (let i = 0; i <= n; i++) for (const e of [-0.5, 0.5]) box(0.08, 3.2, 0.08, M.blue, x + e, 0, z + i * 2.2); for (const y of [0.25, 1.35, 2.45]) { for (const e of [-0.5, 0.5]) box(0.05, 0.12, n * 2.2, M.yellow, x + e, y, z + n * 1.1, { sharp: true }); for (let i = 0; i < n * 2; i++) if (r() < 0.78) { const s = 0.55 + r() * 0.3; box(0.8, s, 0.85, r() < 0.6 ? M.wood : r() < 0.5 ? M.grey : M.canvas, x, y + 0.12, z + 0.6 + i * 1.08, { uv: 0.8, ry: (r() - 0.5) * 0.12 }); } } solid(x, 0, z + n * 1.1, 1.1, 3.2, n * 2.2 + 0.1); };
  rack(-28.4, -9.4, 2); rack(-23.2, -2.4, 2); crate(-33.8, 0, -8, 1.2, 0.1); crate(-33.6, 0, -6.7, 1.2, 0.2); crate(-33.8, 1.2, -7.4, 1, -0.1); crate(-21.4, 0, -10.6, 1.05, 0.3); crate(-28.2, 0, 2.4, 1.15, 0.25); crate(-27, 0, 2.9, 1.15, -0.1); crate(-33.6, 3, -8.8, 1, 0.2); crate(-33.9, 3, 4.6, 1.05, -0.2); crate(-23.6, 3, 12.7, 0.95, 0.1); drum(-34.8, 8.4, M.blue); drum(-34.7, 9.2, M.grey); drum(-21, 10.8, M.rust); bags(-20.1, 0.3, 4, 3, PI / 2, 3 - 3); box(2.6, 0.08, 0.8, M.wood, -33.4, 0.86, 3.2, { uv: 0.8 }); for (const a of [-1.2, 1.2]) box(0.08, 0.86, 0.7, M.steel, -33.4 + a, 0, 3.2); solid(-33.4, 0, 3.2, 2.6, 0.94, 0.8);

  // ---- the footbridge: warehouse upper floor to the middle of the yard ----
  deck(-19.36, -7, 11, 13); for (const z of [11.05, 12.95]) box(12.3, 0.3, 0.12, M.yellow, -13.1, 2.62, z); railing(-18.9, 11.02, -10.9, 11.02, 3); railing(-8.1, 11.02, -7.1, 11.02, 3); railing(-18.9, 12.98, -7.1, 12.98, 3);
  for (const x of [-13.4, -7.3]) for (const z of [11.15, 12.85]) box(0.18, 2.64, 0.18, M.steel, x, 0, z, { solid: true }); stair(-2.2, 12, -1, 0, 15, 1.9);

  // ---- east: container yard ----
  container(16, 0, -16, 0, M.blue); container(23.6, 0, -16, 0, M.red); container(31.4, 0, -16, 0, M.grey); container(31.2, 2.6, -16.1, 0.04, M.yellow); container(15.6, 2.6, -16, -0.05, M.olive);
  container(18.2, 0, -9, 0, M.red, true); container(26.2, 0, -9, 0, M.blue); container(20, 0, -1.4, 0, M.yellow); container(29.6, 0, 0.6, PI / 2, M.rust); container(29.6, 2.6, 0.5, PI / 2, M.blue);
  stair(33.05, -9, -1, 0, 13, 1.3, 0.2, 0.3); box(1.3, 0.08, 4.9, M.plate, 24.6, 2.54, -12.5, { sharp: true, uv: 1 }); solid(24.6, 2.46, -12.5, 1.3, 0.16, 4.9); railing(23.98, -14.6, 23.98, -10.4, 2.62); railing(25.22, -14.6, 25.22, -10.4, 2.62); bags(22, -16.6, 3, 3, 0, 2.6); bags(27.4, -8.3, 3, 3, 0, 2.6); bulb(18.2, 2.36, -9, 0xbfe0ff); bulb(28, 4.6, -24.8, 0xcfe2ff);
  // gantry crane with a load on the hook
  for (const x of [12.5, 34.6]) { for (const z of [-11.3, -13.9]) { box(0.42, 9.4, 0.42, M.yellow, x, 0, z, { solid: true, uv: 0.5 }); box(0.8, 0.5, 0.8, M.dark, x, 0, z); } box(0.36, 0.36, 2.6, M.yellow, x, 4.4, -12.6); box(0.5, 0.5, 3.6, M.yellow, x, 9.1, -12.6); for (const s of [-1, 1]) box(0.14, 5.1, 0.14, M.yellow, x, 4.4, -12.6, { rx: s * 0.52, sharp: true }); }
  for (const z of [-11.6, -13.6]) { box(24.6, 0.85, 0.36, M.yellow, 23.6, 9.6, z, { uv: 0.4 }); box(24.6, 0.06, 0.5, M.steel, 23.6, 10.45, z); } box(2, 0.9, 2.8, M.grey, 19.4, 10.5, -12.6); box(1.6, 1.7, 1.5, M.dark, 14.6, 7.7, -12.6); box(1.5, 0.9, 0.05, M.glassDark, 14.6, 8.3, -11.82);
  box(5.4, 0.22, 2.2, M.yellow, 19.4, 8.0, -12.6); for (const a of [-2.4, 2.4]) for (const b of [-0.9, 0.9]) pipe([[19.4 + a * 0.3, 10.5, -12.6 + b * 0.5], [19.4 + a, 8.2, -12.6 + b]], 0.018, M.dark); container(19.4, 5.35, -12.6, 0, M.olive);

  // ---- south: service road ----
  container(9.4, 1.12, 20.4, 0, M.grey); box(8.8, 0.3, 1, M.dark, 8.3, 0.72, 20.4); for (const x of [11.6, 10.4, 7.6, 4.9]) for (const e of [-0.95, 0.95]) { put(new THREE.TorusGeometry(0.36, 0.17, 12, 28), M.rubber, x, 0.52, 20.4 + e); cyl(0.24, 0.22, M.steel, x, 0.52, 20.4 + e, { rx: PI / 2, seg: 18 }); }
  box(1.75, 1.55, 2.3, M.red, 5, 0.75, 20.4, { rad: 0.16, uv: 0.5 }); box(1.5, 0.95, 2.16, M.red, 5.1, 2.2, 20.4, { rad: 0.2, uv: 0.5 }); box(0.06, 0.78, 1.9, M.glassDark, 4.33, 2.26, 20.4, { rz: -0.08 }); for (const e of [-1, 1]) { box(0.95, 0.62, 0.03, M.glassDark, 5.1, 2.36, 20.4 + e * 1.09); box(0.05, 0.42, 0.2, M.dark, 4.4, 2.1, 20.4 + e * 1.36); } box(0.2, 0.36, 2.36, M.dark, 4.08, 0.5, 20.4); box(0.04, 0.55, 1.5, M.dark, 4.1, 1.2, 20.4); solid(8.4, 0, 20.4, 8.7, 1.1, 2.3); solid(5, 1.1, 20.4, 1.8, 2, 2.3);
  // guard booth
  for (const x of [-10.05, -7.15]) for (const z of [20.55, 23.45]) box(0.22, 2.7, 0.22, M.concrete, x, 0, z, { solid: true }); S(-10.05, -7.15, 23.36, 23.54, 0, 1, M.concrete); S(-10.14, -9.96, 20.6, 23.4, 0, 1, M.concrete); S(-7.24, -7.06, 20.6, 23.4, 0, 1, M.concrete); box(3.6, 0.2, 3.6, M.concrete, -8.6, 2.7, 22, { solid: true }); box(3.7, 0.12, 3.7, M.yellow, -8.6, 2.66, 22); bulb(-8.6, 2.36, 22, 0xffc27a); box(2, 0.06, 0.6, M.wood, -8.6, 0.95, 23, { uv: 0.8 });
  // fuel tanks
  for (const z of [16.6, 21]) { cyl(1.3, 6, M.barrier, 27, 1.75, z, { rz: PI / 2, seg: 36 }); for (const e of [-1, 1]) { put(new THREE.SphereGeometry(1.3, 28, 10, 0, PI * 2, 0, PI / 2).scale(1, 0.35, 1).rotateZ(-e * PI / 2), M.barrier, 27 + e * 3, 1.75, z); box(0.4, 0.9, 2.2, M.concrete, 27 + e * 1.9, 0, z); put(new THREE.TorusGeometry(1.315, 0.03, 6, 40).rotateY(PI / 2), M.red, 27 + e * 1.9, 1.75, z); } solid(27, 0, z, 6.7, 3.05, 2.5); cyl(0.3, 0.3, M.steel, 27, 3, z, { seg: 18 }); }
  pipe([[27, 3.2, 16.6], [27, 3.6, 17.4], [27, 3.6, 20.2], [27, 3.2, 21]], 0.07, M.red); pipe([[30.3, 1.2, 16.6], [32.6, 1, 17], [33.4, 0.6, 20], [35.6, 0.6, 21]], 0.09, M.red); pipe([[30.3, 1.2, 21], [31.6, 1, 21], [33.2, 0.6, 21.3], [35.6, 0.6, 21.6]], 0.09, M.grey);
  // gate and wire
  for (let i = 0; i < 27; i++) cyl(0.022, 3.8, M.steel, -5.5 + i * 0.4, 0, HZ + 0.4, { seg: 6 }); for (const y of [0.2, 1.8, 3.7]) box(10.8, 0.09, 0.07, M.steel, -0.3, y, HZ + 0.4); solid(-0.3, 0, HZ + 0.6, 11.4, 6, 0.8);
  for (const [x0, L] of [[-36, 30], [5, 31]]) { const pts = []; const n = Math.round(L * 1.3); for (let i = 0; i <= n * 12; i++) { const a = i / 12 * PI * 2; pts.push(V(x0 + i / (n * 12) * L, 4.7 + Math.sin(a) * 0.26, HZ + 0.4 + Math.cos(a) * 0.26)); } put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 34, 0.011, 3), M.steel); }
  bulb(26, 4.6, 26.8, 0xffb873);

  // ---- loose cover, lane by lane ----
  container(-9.4, 0, 9.6, PI / 2, M.blue); container(-3.8, 0, -11.2, 0, M.yellow); container(11.2, 0, -8.6, 0, M.grey);
  for (const [x, z, a] of [[4.6, 4.4], [6.7, 4.55, 0.06], [-5, 3.2, PI / 2], [-4.9, 5.25, PI / 2 + 0.05], [3.6, -5.6, PI / 2], [-12.6, -3.4], [-14.7, -3.3, -0.04], [14.2, 9.4, PI / 2], [14.3, 11.5, PI / 2 + 0.04], [-14.5, -16], [-12.4, -16.1, 0.05], [2.4, -17.6, PI / 2], [-1.6, 19.4], [0.5, 19.3, 0.05], [19.4, 15.6, PI / 2], [19.3, 24.5, PI / 2], [-16.5, 21.4, PI / 2], [-24.5, 18.6], [31.5, 8.2, PI / 2], [23, 6.4]]) jersey(x, z, a || 0);
  bags(1.6, 8.2, 6, 5, 0); bags(-1.7, 7.4, 4, 4, 0.5); bags(9.3, 0.6, 5, 5, PI / 2); bags(-13.6, 3.6, 5, 5, PI / 2); bags(-9, -18.6, 5, 5, 0); bags(20.4, 9.8, 5, 5, 0); bags(-21, 24.4, 5, 4, 0.3);
  crate(15.6, 0, 2.7, 1.15, 0.1); crate(16.9, 0, 3.2, 1.15, -0.2); crate(16.1, 1.15, 2.95, 0.9, 0.35); crate(-16, 0, 16.4, 1.2, 0.3); crate(-28.5, 0, 24.8, 1.2, 0.2); crate(-27.2, 0, 25, 1.2, -0.1); crate(-28, 1.2, 24.9, 1, 0.3); crate(-6.6, 0, -7.9, 0.95, 0.5); crate(-30.6, 0, -19, 1.2, 0.3); crate(-29.3, 0, -19.4, 1.1, 0); crate(33.8, 0, -4.6, 1.15, 0.2); crate(32.6, 0, 24.6, 1.2, 0.1);
  for (const [x, z, m] of [[7.9, -5.6, M.blue], [8.55, -5.9, M.rust], [-17.4, -13.8, M.rust], [-16.8, -13.3, M.yellow], [34.4, 25.4, M.olive], [-34.6, 18, M.rust], [-34.4, 18.8, M.blue], [21.8, -5.6, M.rust]]) drum(x, z, m); drum(-14.3, 14.6, M.blue, 0.7);
  for (const [x, z] of [[17.2, -12.4], [-31.5, -24.5], [15.2, 25.6]]) { for (let i = 0; i < 3; i++) { const y = i * 0.15; for (let k = -3; k <= 3; k++) box(1.2, 0.025, 0.12, M.wood, x, y + 0.12, z + k * 0.165, { uv: 0.9, sharp: true }); for (const e of [-0.5, 0, 0.5]) box(0.1, 0.11, 1.15, M.wood, x + e, y, z, { sharp: true }); } solid(x, 0, z, 1.25, 0.48, 1.2); }
  { const t = new THREE.TorusGeometry(0.33, 0.13, 12, 28); for (const [x, y, z, rx] of [[-17.6, 0.13, -1.4, PI / 2], [-17.5, 0.38, -1.35, PI / 2], [-17.65, 0.63, -1.45, PI / 2], [-16.7, 0.44, -0.6, 0.25], [2.4, 0.13, 25.4, PI / 2], [2.5, 0.38, 25.3, PI / 2]]) put(t, M.rubber, x, y, z, 0.4, rx); solid(-17.5, 0, -1.4, 1, 0.75, 1); }
  line(12, 0.5, -11, -20.6); line(12, 0.5, 4, -20.6); line(9, 0.4, 5.5, 15.4); line(14, 0.5, 24, 12.2); line(26, 0.4, -14, 17.4); line(16, 0.4, -17.6, 0, PI / 2);

  // ---- fuel drums: shoot them ----
  const parts = [new THREE.CylinderGeometry(0.29, 0.29, 0.88, 28).translate(0, 0.44, 0), ...[0.02, 0.29, 0.58, 0.85].map((y) => new THREE.TorusGeometry(0.292, 0.014, 6, 28).rotateX(PI / 2).translate(0, y, 0))], spots = [[8.2, -6.6, 0], [15.2, 7.2, 0], [-12, 1.6, 0], [22.3, -12.4, 0], [-11.6, 18.4, 0], [22.4, 18.8, 0], [5, -18.6, 0], [-25.6, -1.2, 0], [-1, -26.9, 1.08], [-26.4, 21.6, 0], [32.2, -20.5, 0], [-32, -15.6, 0]];
  const batch = new Batch(H.merge(parts), new THREE.MeshStandardMaterial({ map: M.red.map, normalMap: M.red.normalMap, roughness: 0.5, metalness: 0.25, emissive: 0x3a0800 }), spots.length); batch.frustumCulled = false; scene.add(batch);
  const fuel = spots.map(([x, z, y]) => { solid(x, y, z, 0.58, 0.88, 0.58); const s = H.solids[H.solids.length - 1]; s.fuel = { x, y, z, hp: 2, gone: false, box: s, y1: s.y1 }; return s.fuel; });
  const show = () => { batch.begin(); for (const d of fuel) if (!d.gone) batch.add(trs(d.x, d.y, d.z, 0, d.x), col.setScalar(1)); batch.end(); }; show();
  return { fuel, blow(d) { d.gone = true; d.box.y1 = d.box.y0 - 1; show(); }, refill() { for (const d of fuel) { d.gone = false; d.hp = 2; d.box.y1 = d.y1; } show(); } };
}
