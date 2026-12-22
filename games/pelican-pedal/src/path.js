// The ride: one closed loop. A promenade along the shore (z = 0, riding towards +x), a timber pier out to sea,
// across the outer arm and back, round a small harbour basin. No three.js here, so tests can use it too.
export const HX = 55, HZ = 25, CZ = -25, RAD = 14, HALF = 2.6;           // half extents of the centreline, corner radius, half deck width
const A = 2 * (HX - RAD), B = 2 * (HZ - RAD), Q = Math.PI / 2 * RAD;
export const LEN = 2 * A + 2 * B + 4 * Q;
export const wrap = (s) => ((s % LEN) + LEN) % LEN;
// s = 0 at the start of the promenade straight. Returns position, unit tangent and the right-hand side.
export function at(s, lat = 0, o = {}) {
  s = wrap(s); let x, z, h;                                              // h: heading, 0 = +x, turning left (towards -z)
  const arc = (cx, cz, h0, d) => { const a = d / RAD; h = h0 + a; x = cx + Math.sin(h) * RAD; z = cz + Math.cos(h) * RAD; };
  if (s < A) { x = -HX + RAD + s; z = CZ + HZ; h = 0; }
  else if ((s -= A) < Q) arc(HX - RAD, CZ + HZ - RAD, 0, s);
  else if ((s -= Q) < B) { x = HX; z = CZ + HZ - RAD - s; h = Math.PI / 2; }
  else if ((s -= B) < Q) arc(HX - RAD, CZ - HZ + RAD, Math.PI / 2, s);
  else if ((s -= Q) < A) { x = HX - RAD - s; z = CZ - HZ; h = Math.PI; }
  else if ((s -= A) < Q) arc(-HX + RAD, CZ - HZ + RAD, Math.PI, s);
  else if ((s -= Q) < B) { x = -HX; z = CZ - HZ + RAD + s; h = Math.PI * 1.5; }
  else arc(-HX + RAD, CZ + HZ - RAD, Math.PI * 1.5, s - B);
  o.tx = Math.cos(h); o.tz = -Math.sin(h); o.rx = -o.tz; o.rz = o.tx; o.h = h;   // right = (−tz, tx)
  o.x = x + o.rx * lat; o.z = z + o.rz * lat; return o;
}
export const MARK = { prom: 0, promEnd: A, pierOut: A + Q, head: A + 2 * Q + B, headEnd: 2 * A + 2 * Q + B, back: 2 * A + 3 * Q + B, total: LEN };
// signed distance to the centreline rounded rectangle: negative inside the basin
export function sdLoop(x, z) { const qx = Math.abs(x) - HX + RAD, qz = Math.abs(z - CZ) - HZ + RAD; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RAD; }
export const SD_GLSL = `float sdLoop(vec2 p){ vec2 q = abs(p - vec2(0.0, ${CZ.toFixed(1)})) - vec2(${(HX - RAD).toFixed(1)}, ${(HZ - RAD).toFixed(1)}); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - ${RAD.toFixed(1)}; }`;
