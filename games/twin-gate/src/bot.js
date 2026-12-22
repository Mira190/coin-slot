// Plays the hall through the same inputs a person has: turn, walk, jump, use, fire. Used to prove the rooms.
import { gates } from './gates.js';
import { pl, S, cmd, eye, fire, use, weight, step as simStep } from './sim.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const SOLUTION = {
  Intake: [['enter', 0], ['go', 8.2, 5.1], ['look', 8.45, 1.1, 6.45], ['use'], ['go', 8.2, 5.1], ['wait', 1.4], ['go', 10.4, 5.1]],
  Sill: [['shoot', 0, 12.4, 1.2, 0], ['go', 12, 4.6], ['shoot', 1, 19, 5.5, 1.9], ['enter', 0], ['go', 17.4, 5.1], ['go', 20.6, 5.1]],
  Scale: [['shoot', 0, 22, 4.4, 0], ['shoot', 1, 30.4, 7.7, 1.4], ['enter', 0], ['look', 'weight'], ['use'], ['go', 27.9, 1.9], ['hold', 0, 26.4, 3.4], ['go', 23.6, 4.9], ['look', 21.9, 3.5, 4.9], ['wait', 0.4], ['near', 21.9, 4.9], ['use'], ['until', () => S.doors[1] > 0.95], ['go', 24.5, 5.8], ['go', 28.8, 5.8], ['go', 28.8, 8.6]],
  Head: [['go', 29.1, 11.55], ['shoot', 0, 29.1, -5, 13.6], ['shoot', 1, 33, 7.4, 17.1], ['drop', 29.1, 13], ['go', 17, 13], ['go', 14.5, 12.2], ['go', 12, 12.2]],
  Wheel: [['go', 10, 11.4], ['shoot', 0, 4.4, 2.2, 7.6], ['go', 10.4, 12.6], ['shoot', 1, 13, 4.6, 15.2], ['until', () => S.doors[2] > 0.95, 8], ['go', 3.4, 11.4], ['shoot', 0, 0, 1.2, 10.8], ['shoot', 1, 1.8, 6.8, 21], ['enter', 0], ['go', 1.4, 18.5], ['go', -2, 18.5]]
};
export function runBot(steps, { dt = 1 / 120, max = 60, jitter = 0, each } = {}) {
  let i = 0, t = 0, total = 0, st = {}; const log = [];
  const turn = (y, p, r = 5) => { const a = wrap(y - pl.yaw), b = p - pl.pitch, k = r * dt; pl.yaw += Math.max(-k, Math.min(k, a)); pl.pitch += Math.max(-k, Math.min(k, b)); return Math.abs(a) < 0.012 && Math.abs(b) < 0.012; };
  const at = (x, y, z) => { const e = eye(); return [Math.atan2(-(x - e.p.x), -(z - e.p.z)), Math.atan2(y - e.p.y, Math.hypot(x - e.p.x, z - e.p.z))]; };
  const j = () => (Math.random() - 0.5) * 2 * jitter, stop = () => { cmd.x = cmd.z = 0; };
  const go = (x, z, tol = 0.25, face) => { const dx = x - pl.p.x, dz = z - pl.p.z, d = Math.hypot(dx, dz), y = Math.atan2(-dx, -dz); if (face == null) turn(y, 0, 6); const k = Math.min(1, Math.max(0.3, d)), a = wrap(y - pl.yaw); cmd.z = Math.cos(a) * k; cmd.x = -Math.sin(a) * k; if (d < tol) { stop(); return true; } return false; };
  while (i < steps.length) {
    const s = steps[i]; let ok = false; if (t === 0) st = { j: [j(), j(), j()], g: gates.map((g) => g.age), p: pl.p.clone() };
    switch (s[0]) {
      case 'go': ok = go(s[1] + st.j[0], s[2] + st.j[1]) || S.done; break;
      case 'near': ok = go(s[1], s[2], 1.75); break;
      case 'wait': stop(); ok = t > s[1]; break;
      case 'until': stop(); ok = !!s[1](); break;
      case 'look': { stop(); const q = s[1] === 'weight' ? at(weight.p.x, weight.p.y, weight.p.z) : at(s[1], s[2], s[3]); ok = turn(...q); break; }
      case 'shoot': { stop(); if (turn(...at(s[2] + st.j[0], s[3] + st.j[1] * (Math.abs(s[3]) > 4.9 && s[3] < 0 ? 0 : 1), s[4] + st.j[2] * (s[4] === 0 ? 0 : 1)))) { if (!fire(s[1])) return { ok: false, at: i, why: 'no gate at ' + s.slice(2), log }; ok = true; } break; }
      case 'use': stop(); if (!use()) return { ok: false, at: i, why: 'nothing to use', log }; ok = true; break;
      case 'hold': go(s[2], s[3]); ok = Math.hypot(s[2] - pl.p.x, s[3] - pl.p.z) < 0.4 && !!pl.ground; break;
      case 'enter': { const g = gates[s[1]], d = g.dist(pl.p), l = g.local(pl.p); if (st.in || pl.p.distanceTo(st.last || pl.p) > 1.2) { ok = true; break; } st.last = pl.p.clone(); const y = Math.atan2(g.n.x, g.n.z); turn(y, 0, 6); if (Math.abs(l.x) > 0.25 && d < 1.0) go(g.c.x + g.n.x * 1.3, g.c.z + g.n.z * 1.3, 0.05, 1); else if (Math.abs(l.x) > 0.25) go(g.c.x + g.n.x * 1.3, g.c.z + g.n.z * 1.3, 0.05, 1); else { cmd.z = Math.abs(wrap(y - pl.yaw)) < 0.3 ? 1 : 0; cmd.x = 0; } break; }
      case 'drop': { const a = Math.atan2(-(s[1] - pl.p.x), -(s[2] - pl.p.z)); if (pl.ground && pl.p.y > 3) { turn(a, -0.9); cmd.z = 0.7; cmd.x = 0; } else stop(); ok = t > 0.6 && !!pl.ground && pl.p.y < 3; if (pl.wet) return { ok: false, at: i, why: 'in the water', log }; break; }
      case 'yaw': stop(); ok = turn(s[1], s[2] || 0); break;
    }
    simStep(dt); if (each) each(total); t += dt; total += dt;
    if (ok) { stop(); log.push(s[0] + ' ' + t.toFixed(2)); i++; t = 0; } else if (t > (s[0] === 'until' ? 12 : 14)) { stop(); return { ok: false, at: i, why: 'timeout ' + s[0], p: pl.p.toArray().map((v) => +v.toFixed(2)), log }; }
    if (total > max) return { ok: false, why: 'too long', at: i, log };
  }
  stop(); return { ok: true, time: +total.toFixed(1), log };
}
