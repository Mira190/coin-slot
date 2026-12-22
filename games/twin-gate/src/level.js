// The hall, as data. x east, y up, z south, metres. `boxes` is both what you see (merged concrete) and what you
// bump into; `copper` lists the only faces that hold a gate. Nothing in here touches the renderer.
export const WATER = -0.09, SILL = 0.04;            // canal level; how far copper stands off its wall
export const GW = 0.7, GH = 1.2;                    // half size of a gate

const boxes = [], openings = [];
const B = (x0, y0, z0, x1, y1, z1, o = {}) => { boxes.push({ x0, y0, z0, x1, y1, z1, room: o.room ?? -1, m: o.m || 'wall', glass: !!o.glass, hidden: !!o.hidden }); };
// A wall slab along x (axis 'x', thickness in z) or along z, cut by rectangular holes [u0, u1, y0, y1, kind].
function wall(axis, t0, t1, u0, u1, y0, y1, holes = [], o = {}) {
  const cut = [...new Set([u0, u1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b);
  for (let i = 0; i + 1 < cut.length; i++) {
    const a = cut[i], b = cut[i + 1], hs = holes.filter((h) => h[0] < b - 1e-6 && h[1] > a + 1e-6).sort((p, q) => p[2] - q[2]); let y = y0;
    for (const h of [...hs, [0, 0, y1, y1]]) { if (h[2] > y + 1e-6) axis === 'x' ? B(a, y, t0, b, h[2], t1, o) : B(t0, y, a, t1, h[2], b, o); y = Math.max(y, h[3]); }
  }
  for (const h of holes) {
    const g = { axis, t0, t1, u0: h[0], u1: h[1], y0: h[2], y1: h[3], kind: h[4] || 'door' }; openings.push(g);
    if (g.kind !== 'door') { const m = (t0 + t1) / 2; axis === 'x' ? B(h[0], h[2], m - 0.05, h[1], h[3], m + 0.05, { glass: true, hidden: true }) : B(m - 0.05, h[2], h[0], m + 0.05, h[3], h[1], { glass: true, hidden: true }); }
  }
}

// ---- shell ----
wall('x', -0.6, 0, -0.6, 33.6, -5.6, 12.6, [                                    // north, sunlit side
  [1.2, 3.4, 3.7, 5.7, 'sun'], [4.6, 6.8, 3.7, 5.7, 'sun'],
  [10.8, 13.4, 4.4, 7.2, 'sun'], [14.6, 17.2, 4.6, 7.2, 'sun'],
  [20.4, 23, 6.7, 8.8, 'sun'], [24, 26.6, 6.7, 8.8, 'sun']]);
wall('x', 7, 7.6, 0, 33, -5.6, 12.6, [                                          // between the small rooms and the hall
  [6.3, 8.7, 0.9, 3.7, 'glass'], [0.8, 3.4, 7.7, 11.1, 'sun'], [4.4, 7, 7.7, 11.1, 'sun'], [8, 10.6, 8.9, 11.3, 'sun'],
  [10.9, 14.9, 4.2, 6.8, 'glass'], [15.2, 17.8, 8.9, 11.3, 'sun'],
  [21, 25, 4.3, 6.9, 'glass'], [21, 24, 10.2, 11.6, 'sun'], [25.5, 28.5, 10.2, 11.6, 'sun'], [29.6, 32.4, 10.2, 11.6, 'sun'],
  [28, 29.6, 3.2, 5.8, 'door']]);
wall('x', 21, 21.6, -0.6, 33.6, -5.6, 12.6, [                                   // south, sky only
  [5.2, 7.6, 5.6, 10.6, 'sky'], [9, 11.4, 5.6, 10.6, 'sky'], [15.2, 17.6, 4, 10.6, 'sky'], [19.6, 22, 4, 10.6, 'sky'], [24, 26.4, 4, 10.6, 'sky'], [28.4, 30.8, 4, 10.6, 'sky']]);
wall('z', -0.6, 0, 0, 21, -5.6, 12.6, [[17.6, 19.4, 4.4, 7, 'door']]);          // west, the way out
wall('z', 33, 33.6, 0, 21, -5.6, 12.6);
wall('z', 9, 9.6, 0, 7, -2.6, 8.5, [[4.4, 5.8, 0, 2.5, 'door']]);
wall('z', 19, 19.6, 0, 7, -2.6, 9.9, [[4.4, 5.8, 3.2, 5.7, 'door']]);
B(30.4, 2.6, 0, 33, 9.9, 7);
wall('z', 13, 13.6, 7.6, 21, -2.6, 12.6, [[11.4, 13, 0, 2.6, 'door'], [14.2, 19.8, 6.8, 10.8, 'glass']]);
// ---- roofs ----
B(0, 6.5, 0, 9, 7.1, 7, { m: 'roof' }); B(9.6, 8, 0, 19, 8.6, 7, { m: 'roof' }); B(19.6, 9.4, 0, 33, 10, 7, { m: 'roof' }); B(-0.6, 12, 7.6, 33.6, 12.6, 21.6, { m: 'roof' });
// ---- floors ----
const F = { m: 'floor' };
B(0, -2.6, 0, 3, 0, 7, F); B(7.2, -2.6, 0, 9.6, 0, 7, F); B(0, -3.2, 0, 9.6, -2.6, 7, { m: 'bed' });                                  // intake, canal between
B(9.6, -1, 0, 15.4, 0, 7, F); B(15.4, -1, 0, 19.6, 3.2, 7, { m: 'upper' });                                                      // sill
B(19.6, 2.6, 0, 33, 3.2, 7.6, { m: 'upper' }); B(27.4, 6, 0, 30.4, 6.4, 2.8, { m: 'upper' });                                     // scale room and its shelf
B(26, 2.7, 7.6, 33, 3.2, 11.4, { m: 'upper' }); B(27, -5.6, 11, 31.2, 2.7, 11.4);                                                // gallery and the wall under it
B(13.6, -3.2, 7.6, 33, -2.6, 11, { m: 'bed' }); B(13.6, -3.2, 15, 33, -2.6, 21, { m: 'bed' }); B(13.6, -3.2, 11, 27, -2.6, 15, { m: 'bed' }); B(31.2, -3.2, 11, 33, -2.6, 15, { m: 'bed' });
B(27, -5.6, 11.4, 27.4, 0.4, 15); B(30.8, -5.6, 11.4, 31.2, 0.4, 15); B(27.4, -5.6, 14.6, 30.8, 0.4, 15); B(27, -6.2, 11, 31.2, -5, 15, { m: 'bed' });   // the dry well
B(13, -2.6, 7.6, 20.6, 0, 21, F); B(-0.6, -1, 7.6, 13, 0, 21, F); B(9, -1, 4.4, 9.6, 0, 5.8, F);
B(0, 3.95, 17, 3.4, 4.4, 21, { m: 'upper' });                                                                                  // ledge at the sluice
B(28, 2.6, 7, 29.6, 3.2, 7.6, { m: 'upper' }); B(-4.6, 3.9, 16.4, -0.6, 4.4, 20.6, { m: 'upper' }); B(-0.6, 3.9, 17.6, 0, 4.4, 19.4, { m: 'upper' });    // tide balcony outside

// ---- colliders for the machines (drawn by world.js) ----
const H = (x0, y0, z0, x1, y1, z1) => B(x0, y0, z0, x1, y1, z1, { hidden: true, m: 'prop' });
H(5.1, 0, 13.7, 9.3, 0.55, 16.7); H(5.3, 0.55, 14.5, 9.1, 4.1, 15.9);            // wheel curb and casing
H(6, 0, 16.7, 8.4, 3.5, 19.3);                                                 // generator on the wheel's shaft
H(4.9, 0, 19.7, 13, 2.1, 21); H(3.9, 0, 18.7, 4.9, 5.4, 21);                                                       // pipe bed on the south wall
H(9.9, 0, 6.1, 11.7, 1.5, 7);                                                    // pump
H(24.2, 3.2, 0, 25.9, 5.1, 1);                                                   // switch cabinets
H(7.95, 0, 5.95, 8.95, 0.95, 6.95);                                              // the device's bench
H(16.2, 0, 8, 18.6, 1.7, 9.6);                                                   // motor set on the landing
for (const [x, z0, z1] of [[26, 7.6, 11.4]]) H(x - 0.06, 3.2, z0, x + 0.06, 4.25, z1);
H(26, 3.2, 11.3, 27.6, 4.25, 11.42); H(30.6, 3.2, 11.3, 33, 4.25, 11.42);        // gallery rails, open over the well
H(27.35, 6.4, 0, 27.45, 7.4, 1); H(28.9, 6.4, 2.7, 30.4, 7.4, 2.82);             // shelf rails
H(15.35, 3.2, 6.2, 15.45, 4.2, 7);
H(-4.6, 4.4, 16.4, -4.5, 5.5, 20.6); H(-4.6, 4.4, 16.4, -0.6, 5.5, 16.5); H(-4.6, 4.4, 20.5, -0.6, 5.5, 20.6);

// ---- copper: [axis of the normal, sign, wall coordinate, u0, u1, v0, v1]. Walls: u horizontal, v height. Floor: u = x, v = z.
const C = (id, axis, sign, w, u0, u1, v0, v1) => ({ id, axis, sign, w, u0, u1, v0, v1 });
export const copper = [
  C('intakeNear', 'z', 1, 0, 0.6, 2.8, 0, 2.9), C('intakeFar', 'x', -1, 9, 0.7, 2.9, 0, 2.9),
  C('sillLow', 'z', 1, 0, 11, 13.8, 0, 3), C('sillHigh', 'x', -1, 19, 0.6, 3.2, 3.2, 6.4),
  C('scaleLow', 'z', 1, 0, 20.8, 23.4, 3.2, 6.2), C('scaleShelf', 'x', -1, 30.4, 0.25, 2.55, 6.4, 9.1),
  C('wellFloor', 'y', 1, -5, 27.4, 30.8, 11.4, 14.6), C('headWall', 'x', -1, 33, 14.6, 19.6, 5, 9),
  C('jetWall', 'z', 1, 7.6, 3, 5.8, 0, 4.8), C('wheelWall', 'x', -1, 13, 14.1, 16.3, 2.6, 6.3),
  C('hallLow', 'x', 1, 0, 9.4, 12.2, 0, 3), C('sluiceHigh', 'z', -1, 21, 0.5, 3.1, 4.4, 8.4)
];
export { boxes, openings };

export const pools = [[3, 0, 7.2, 7], [20.6, 7.6, 33, 21]];                      // open water, x0 z0 x1 z1 (the well is checked by height)
export const inWell = (x, z) => x > 27 && x < 31.2 && z > 11 && z < 15;
export const ladder = { x0: 27.45, x1: 28.25, z: 11.4, y0: -5, y1: 3.2 };        // on the well's north side, climbed facing north
export const plate = { x: 21.9, z: 4.9, r: 0.75, y: 3.2 };
export const weightHome = [29, 6.4 + 0.3, 1.7];
export const bench = [8.45, 0.95, 6.45];
export const jet = { p: [4.4, 5, 18.4], v: [0, 0, -18] };
export const wheel = { x: 7.2, y: 2.3, z: 15.2, r: 1.85, w: 1.0 };
export const doors = [
  { id: 'intake', axis: 'z', x0: 9.2, x1: 9.4, z0: 4.4, z1: 5.8, y0: 0, h: 2.5 },
  { id: 'scale', axis: 'x', x0: 28, x1: 29.6, z0: 7.2, z1: 7.4, y0: 3.2, h: 2.6 },
  { id: 'sluice', axis: 'z', x0: -0.4, x1: -0.2, z0: 17.6, z1: 19.4, y0: 4.4, h: 2.6 }
];
// Last dry ground: [x0, z0, x1, z1, y, spawn x, z, yaw]. Falling in the water puts you back on the last one touched.
export const landings = [
  { n: 0, r: [0, 0, 3, 7], y: 0, at: [1.6, 4.6], yaw: -1.45 }, { n: 0, r: [7.2, 0, 9, 7], y: 0, at: [8.2, 4], yaw: -Math.PI },
  { n: 1, r: [9.6, 0, 15.4, 7], y: 0, at: [10.4, 5], yaw: -1.2 }, { n: 1, r: [15.4, 0, 19, 7], y: 3.2, at: [17.4, 4], yaw: -1.8 },
  { n: 2, r: [19.6, 0, 30.4, 7], y: 3.2, at: [20.4, 5], yaw: -1.3 }, { n: 3, r: [26, 7.6, 33, 11.4], y: 3.2, at: [28.8, 8.6], yaw: -2.5 },
  { n: 3, r: [13.6, 7.6, 20.6, 21], y: 0, at: [17, 13], yaw: 1.5 }, { n: 4, r: [0, 7.6, 13, 21], y: 0, at: [11.8, 11.6], yaw: 1.9 }
];
export const chambers = ['Intake', 'Sill', 'Scale', 'Head', 'Wheel'];
