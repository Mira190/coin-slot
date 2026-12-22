// Folded Steps: flow, input and interface. The rules live in logic.js, the model in world.js.
import { THREE, studioEnv, clamp } from '../../../arcade/gfx/kit.js';
import { View, EYE, RIGHT, UP } from './view.js';
import { buildMats, seam } from './mats.js';
import { Pool, caustics, wtime } from './water.js';
import { buildRoom } from './room.js';
import { World, SUN, SUNC } from './world.js';
import { Walker } from './walker.js';
import { Audio } from './audio.js';
import { LEVELS } from './levels.js';
import { drawPlan } from './plan.js';
import { gear } from './parts.js';
import * as F from './logic.js';

const $ = (id) => document.getElementById(id), V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', touch);

// ---------- progress ----------
let save = { done: {}, muted: false };
try { save = { ...save, ...JSON.parse(localStorage.getItem('folded-steps-models') || '{}') }; } catch (e) { /* private mode */ }
const store = () => { try { localStorage.setItem('folded-steps-models', JSON.stringify(save)); } catch (e) { /* private mode */ } };

// ---------- scene ----------
const canvas = $('gl'), view = new View(canvas), { stage } = view, scene = stage.scene, mats = buildMats(), snd = new Audio(); caustics(mats.poolFloor);
scene.environment = studioEnv(stage.renderer, [{ pos: [-16, 9, 12], size: [16, 16], color: 0xfff0dc, power: 3.4 }, { pos: [-6, 20, -2], size: [30, 20], color: 0xcfdcf0, power: 1.0 }, { pos: [18, 8, 8], size: [14, 12], color: 0xffd8ae, power: 1.15 }, { pos: [0, -12, 0], size: [40, 40], color: 0x6b4226, power: 0.55 }], 0x2c2a2a, 0.03);
const key = new THREE.DirectionalLight(0xffffff, 1); key.color.copy(SUNC); key.castShadow = true; key.shadow.mapSize.set(3072, 3072);
Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 61 }); key.shadow.radius = 0.13; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.018; scene.add(key, key.target);
const room = buildRoom(mats), pool = new Pool(view), man = new Walker(scene); scene.add(room); pool.u.sun.value.copy(SUN); pool.u.sunC.value.copy(SUNC);

const ring = (() => { const g = new THREE.RingGeometry(0.2, 0.232, 48); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8a4a12, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.renderOrder = 4; m.visible = false; scene.add(m); return m; })();
const halo = (() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2ac, transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 6; m.visible = false; scene.add(m); return m; })();

// ---------- state ----------
let world, L, st, idx = 0, mode = 'load', past = [], turns = 0, hinted = false, route = null, wish = null, drag = null, spin = null, over = 0, last = 0, token = null, plates = [], lifts = [], ringT = 0, haloT = 0, demoT = 3, tickAt = 0, gen = 0;

function load(i) {
  world?.dispose(); idx = i; const def = LEVELS[i]; L = F.compile(def); world = new World(def, L, mats, pool, scene); gen++;
  room.position.set(world.center.x, world.table, world.center.z); key.target.position.copy(world.center); key.position.copy(world.center).addScaledVector(SUN, 30);
  const R = world.rect; stage.dof.uniforms.box.value.set(world.center.x, world.center.z, (R[1] - R[0]) / 2 + 0.6, (R[3] - R[2]) / 2 + 0.6);
  token = null; plates = []; const on = (t, m) => { const q = L.tiles[t]; m.position.set(...q.c); world.objs[q.g].add(m); return m; }, gi = (g) => g.setAttribute('gi', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(0.9), 4));
  if (L.glim >= 0) { const g = new THREE.Group(), a = gear(0.125, 12, 0.032, 0.035, 4); a.rotateX(Math.PI / 2); a.translate(0, 0.2, 0); const s = new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8).translate(0, 0.045, 0), f = new THREE.CylinderGeometry(0.05, 0.06, 0.02, 20).translate(0, 0.01, 0); for (const q of [a, s, f]) { gi(q); const m = new THREE.Mesh(q, mats.brass); m.castShadow = true; g.add(m); } token = on(L.glim, g); }
  for (const p of L.plates) { const a = new THREE.CylinderGeometry(0.24, 0.255, 0.05, 48).translate(0, 0.02, 0), b = new THREE.TorusGeometry(0.295, 0.02, 10, 48).rotateX(Math.PI / 2).translate(0, 0.004, 0), c = new THREE.TorusGeometry(0.16, 0.01, 8, 40).rotateX(Math.PI / 2).translate(0, 0.046, 0), g = new THREE.Group(), m = [a, b, c].map((q) => { gi(q); const o = new THREE.Mesh(q, mats.brass); o.castShadow = o.receiveShadow = true; g.add(o); return o; }); on(p.tile, g); plates.push([m[0], m[2]]); }
  reset(); view.frame(world.points); pads(); view.fit(); if (mode === 'load' || still) view.snap();
}
function reset() {
  st = F.init(L); past = []; turns = 0; hinted = false; route = wish = drag = spin = null; over = 0; demoT = 3; man.walk = null; man.hide(false); world.v = L.mechs.map((m) => m.start); lifts = st.lift.slice(); world.lift = lifts.slice(); world.pose(); world.light(true); seam.value = 1;
  const f = nextStep(L.player), w = tileW(L.player); if (f !== undefined) { const q = tileW(f); man.heading = Math.atan2(q.c[0] - w.c[0], q.c[2] - w.c[2]); } man.want = man.heading; if (token) { token.visible = true; token.scale.setScalar(1); token.userData.t = 0; } halo.visible = ring.visible = false; hud();
}
const G = () => F.graphOf(L, st), tileW = (t) => F.graphOf(L, st).W[t], nextStep = (t) => G().adj[t][0];
const vec = (a) => V3(a[0], a[1], a[2]);

// ---------- walking ----------
function pathNodes(ids) {
  const g = G(), out = []; let k = 0;
  ids.forEach((t, i) => {
    const w = g.W[t], wd = w.stair ? g.wedge.get(F.ck(w.cell)) : null, n = { id: t, c: vec(w.c).addScalar(k), k, stair: wd ? { x: wd.d[0], z: wd.d[2] } : null }; if (out.length) n.from = out[i - 1].to.clone(); out.push(n);
    if (i < ids.length - 1) { const s = F.seamPts(L, g, st, t, ids[i + 1]); n.to = vec(s.pa).addScalar(k); k += Math.round(s.pa[0] - s.pb[0]); }
  }); return out;
}
function go(t, quiet) {
  if (over || mode !== 'play') return false; if (man.walk) { wish = { t }; man.cut(); route.length = man.walk.len + 1; return true; } if (spin || busy()) { wish = { t }; return true; }
  if (t === st.p) return true; const p = F.path(L, st, t); if (!p) { if (!quiet) { snd.no(); say('No way there yet.'); mark(t, true); } return false; }
  past.push(st); route = p; man.start(pathNodes(p)); mark(t); return true;
}
const busy = () => lifts.some((v, i) => v !== st.lift[i]);
function arrive(i) {                                                              // the figure has come to stone i of its route
  const ns = F.tick(L, st, route[i]); if (!ns) { man.cut(); return; } const was = st; st = ns;
  if (st.g && !was.g) { snd.token(); if (token) token.userData.t = 0.001; say('You found the brass star.'); } if (was.lift.some((v, j) => v !== st.lift[j])) { snd.plate(true); snd.reveal(); } hud();
  if (st.p === L.goal) { route.length = i + 1; over = 0.001; }
}
function leave() {                                                               // through the door
  const w = tileW(L.goal), d = F.FACE[LEVELS[idx].door], q = V3(d[0], 0, d[2]).applyAxisAngle(V3(0, 1, 0), world.house.rotation.y).round(), c = vec(w.c); route = null; const n = [{ c, k: 0, to: c.clone().addScaledVector(q, 0.5) }, { c: c.clone().addScaledVector(q, 1), k: 0, from: c.clone().addScaledVector(q, 0.5) }]; man.start(n); over = 2; snd.win();
}
function mark(t, no) { const w = tileW(t); ring.position.set(w.c[0], w.c[1] + (w.stair ? 0.1 : 0.006), w.c[2]); ring.material.color.set(no ? 0x9a2a1a : 0x7a4410); ringT = 1; ring.visible = true; }

// ---------- turning ----------
const val = (i, v) => world.norm(i, v), limits = (i) => (L.mechs[i].src.cyc ? null : [L.mechs[i].dom[0], L.mechs[i].dom[L.mechs[i].dom.length - 1]]);
function settle(i, to) {                                                         // let go: drop into a notch, or go back
  const lim = limits(i); if (lim) to = clamp(to, lim[0], lim[1]); let from = world.v[i], home = drag ? drag.v0 : spin ? spin.home : Math.round(from), ns = val(i, to) === st.m[i] ? st : F.mech(L, st, i, val(i, to)); if (!ns) { to = home; ns = st; snd.no(); say('Something is in the way.'); }
  spin = { i, from, to, home, t: 0, d: still ? 0.12 : 0.24 + 0.34 * Math.abs(to - from), ns }; drag = null;
}
function turn(dir = 1, i = 0) { if (mode !== 'play' || over || !L.mechs.length) return; if (man.walk) { wish = { dir, i }; man.cut(); route.length = man.walk.len + 1; return; } if (spin || drag || busy()) return; const v = world.v[i], lim = limits(i); if (lim && (v + dir > lim[1] || v + dir < lim[0])) { snd.no(); return; } settle(i, Math.round(v) + dir); }
function snapped(s) { world.v[s.i] = s.to; world.pose(); if (s.ns !== st) { past.push(st); st = s.ns; turns++; } world.light(still); snd.snap(); snd.grind(false); hud(); if (wish) { const w = wish; wish = null; w.t !== undefined ? go(w.t, true) : turn(w.dir, w.i); } }

function undo() { if (!past.length || over || mode !== 'play') return; man.walk = null; route = wish = drag = spin = null; const p = past.pop(); if (p.m.some((v, i) => v !== st.m[i])) turns = Math.max(0, turns - 1); st = p; world.v = st.m.slice(); lifts = st.lift.slice(); world.lift = lifts.slice(); world.pose(); world.light(false); if (token) { token.userData.t = 0; token.visible = !st.g; token.scale.setScalar(1); } snd.tick(1); hud(); }
function restart() { if (mode === 'pause') resume(); reset(); snd.ui(); say(note(), 0); }
function hint() {
  if (over || man.walk || spin || mode !== 'play') return; const want = L.glim >= 0 && !st.g && F.solve(L, st, (l, s) => s.p === l.glim), s = F.solve(L, st); hinted = true; if (!s?.actions?.length) { if (want?.actions?.length) return; say('There is no way on from here. Undo or restart.'); return; }
  const a = s.actions[0]; if (a.t === 'mech') { const h = handles[0]; showHalo(); const d = a.v; say(L.mechs[a.i].kind === 'slider' ? `Bring the platform to stop ${d + 1} of ${L.mechs[a.i].dom.length}.` : `Turn the crank ${['', 'one notch', 'two notches', 'one notch back'][((d - st.m[a.i]) % 4 + 4) % 4]}.`); } else { let t = a.to; for (const q of s.actions) { if (q.t !== 'step') break; t = q.to; } mark(t); say('Walk to the marked stone.'); }
}
function showHalo() { haloT = 5; halo.visible = true; }

// ---------- pointing ----------
const pickTile = (x, y) => {
  const g = G(), u = view.upp, w0 = view.toWorld(x, y), sx = w0.dot(RIGHT), sy = w0.dot(UP); let best = -1, bd = 1e9;
  g.W.forEach((w, t) => { if (!w.active) return; const c = V3(...w.c), dx = (sx - c.dot(RIGHT)) / Math.SQRT1_2, dy = (sy - c.dot(UP)) / Math.sqrt(1 / 6) / 1, a = Math.abs((dx - dy) / 2), b = Math.abs((dx + dy) / 2), d = Math.max(a, b); const slack = 0.5 + Math.max(0, 22 * u / 0.7 - 0.5) * 0.6; if (d > slack || !F.visible(g, w, [w.c[0], w.c[1], w.c[2]])) return; const s = d - (d < 0.5 ? 10 : 0) - (w.c[0] + w.c[1] + w.c[2]) * 0.001; if (s < bd) { bd = s; best = t; } }); return best;
};
const handles = { get 0() { return world.gears.find((g) => g.handle); } };
const pivotOf = (h) => h.outer.localToWorld(V3(0, h.handle.up, 0)), knob = (h) => h.obj.localToWorld(V3(h.handle.r, h.handle.up + 0.2, 0));
function onCrank(x, y) { const h = handles[0]; if (!h) return null; const a = view.toScreen(pivotOf(h)), b = view.toScreen(knob(h)), dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); return d < Math.max(touch ? 30 : 20, 0.2 / view.upp) ? h : null; }
function crankAngle(h, x, y) { const c = pivotOf(h), n = V3(0, 1, 0).transformDirection(h.outer.matrixWorld), o = view.toWorld(x, y, c), t = c.clone().sub(o).dot(n) / EYE.dot(n), p = h.outer.worldToLocal(o.addScaledVector(EYE, t)); return Math.atan2(-p.z, p.x); }
const cellAt = (x, y) => { const o = view.toWorld(x, y, V3()), g = G(), own = new Map(); L.groups.forEach((q) => { if (q.kind === 'rotor' || L.world || q.kind === 'slider') for (const c of q.src.blocks) own.set(F.ck(F.xp(g.P[q.i], c.slice(0, 3))), q); }); for (let t = 24; t > -24; t -= 0.04) { const p = [o.x + t, o.y + t, o.z + t], k = F.ck(p); if (g.occ.has(k)) { const q = own.get(k); return q ? { q, p } : null; } } return null; };
const ptr = new Map(); let down = null, pinch = null;
canvas.addEventListener('pointerdown', (e) => { snd.init(); if (mode !== 'play') return; canvas.setPointerCapture?.(e.pointerId); press(e.pointerId, e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => { if (mode !== 'play') return; if (!ptr.has(e.pointerId)) { canvas.style.cursor = onCrank(e.clientX, e.clientY) ? 'grab' : 'default'; return; } move(e.pointerId, e.clientX, e.clientY); });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => release(e.pointerId, e.clientX, e.clientY, n === 'pointercancel'));
canvas.addEventListener('wheel', (e) => { if (mode !== 'play') return; e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
function zoomAt(x, y, k) { const a = view.toWorld(x, y); view.zoom = clamp(view.zoom * k, 1, 3.2); const b = view.toWorld(x, y); view.pan[0] += a.dot(RIGHT) - b.dot(RIGHT); view.pan[1] += a.dot(UP) - b.dot(UP); limitPan(); }
function limitPan() { const s = (view.zoom - 1) / view.zoom, h = view.h * view.now.upp / 2, w = view.w * view.now.upp / 2; view.pan[0] = clamp(view.pan[0], -w * s, w * s); view.pan[1] = clamp(view.pan[1], -h * s, h * s); }
function press(id, x, y) {
  ptr.set(id, [x, y]); if (ptr.size === 2) { if (drag) settle(drag.i, Math.round(world.v[drag.i])); down = null; const [a, b] = [...ptr.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; }
  const h = !over && onCrank(x, y); down = { id, x, y, far: 0, h }; if (h) { canvas.style.cursor = 'grabbing'; halo.visible = false; grab(h.mech, { h, a: crankAngle(h, x, y) }); }
}
function grab(i, o) { if (man.walk) { man.cut(); route.length = man.walk.len + 1; } if (busy()) return; if (spin) { if (spin.ns !== st && spin.t > 0) { past.push(st); st = spin.ns; turns++; } world.v[spin.i] = spin.to; spin = null; } drag = { i, v0: Math.round(world.v[i]), v: world.v[i], ...o }; }
function move(id, x, y) {
  const p = ptr.get(id); if (!p) return; const ox = p[0], oy = p[1]; p[0] = x; p[1] = y;
  if (pinch && ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; zoomAt(mx, my, d / pinch.d); view.pan[0] -= (mx - pinch.x) * view.upp; view.pan[1] += (my - pinch.y) * view.upp; limitPan(); pinch = { d, x: mx, y: my }; return; }
  if (!down || down.id !== id) return; down.far = Math.max(down.far, Math.hypot(x - down.x, y - down.y));
  if (!drag && !down.h && !down.pan && down.far > 9 && !over) { const c = cellAt(down.x, down.y); if (c) { const m = L.world || c.q; grab(m.mi, m.kind === 'slider' ? { slide: true } : { body: c.p, a: bodyAngle(m, c.p, down.x, down.y) }); } else down.pan = true; }
  if (down.pan) { view.pan[0] -= (x - ox) * view.upp; view.pan[1] += (y - oy) * view.upp; limitPan(); }
  if (!drag || man.walk) { if (drag?.h) drag.a = crankAngle(drag.h, x, y); return; }
  let dv = 0; const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
  if (drag.h) { const a = crankAngle(drag.h, x, y), g = drag.h; dv = wrap(a - drag.a) / (g.ratio * (g.lift ? 1 : Math.PI / 2)); drag.a = a; } else if (drag.slide) dv = -(y - oy) * view.upp / UP.y; else { const m = L.mechs[drag.i], a = bodyAngle(m, drag.body, x, y); dv = wrap(a - drag.a) / (Math.PI / 2); drag.a = a; }
  drag.v += dv; const lim = limits(drag.i); if (lim) drag.v = clamp(drag.v, lim[0] - 0.12, lim[1] + 0.12); drag.moved = true;
}
function bodyAngle(m, p, x, y) { const c = V3(...m.src.pivot), o = view.toWorld(x, y, c), t = (p[1] - o.y) / EYE.y; o.addScaledVector(EYE, t); return Math.atan2(-(o.z - c.z), o.x - c.x); }
function release(id, x, y, cancel) {
  if (!ptr.delete(id)) return; if (pinch) { if (ptr.size < 2) pinch = null; down = null; return; } canvas.style.cursor = 'default'; const d = down; down = null; if (!d) return;
  if (drag) { const tap = d.h && d.far < 7 && !cancel; const i = drag.i, lim = limits(i); let to = Math.round(drag.v); if (tap) { to = drag.v0 + 1; if (lim && to > lim[1]) to = lim[0]; } settle(i, to); return; }
  if (cancel || d.far > 9 || d.h) return; const t = pickTile(x, y); if (t >= 0) go(t);
}
// arrow keys: each points along one of the four walking directions as they lie on screen
const ARROW = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === 'm') { mute(); return; } if (k === 'escape') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; } if (mode !== 'play') return;
  if (ARROW[e.key]) { e.preventDefault(); snd.init(); if (man.walk || spin) return; const g = G(), w = g.W[st.p], [ax, az] = ARROW[e.key]; let best = -1, bd = 0.4; for (const t of g.adj[st.p]) { const s = F.seamPts(L, g, st, st.p, t), dx = s.pa[0] - w.c[0], dz = s.pa[2] - w.c[2], q = (dx * ax + dz * az) * 2; if (q > bd) { bd = q; best = t; } } if (best >= 0) go(best); }
  else if (k === 'q') turn(-1); else if (k === 'e') turn(1); else if (k === 'z') undo(); else if (k === 'r') restart(); else if (k === 'h') hint();
});

// ---------- interface ----------
let sayT = 0; const note = () => (touch && LEVELS[idx].noteTouch) || LEVELS[idx].note;
function say(s, t = 3.4) { $('note').textContent = s; $('note').classList.add('on'); sayT = t; }
function hud() { $('lv').textContent = LEVELS[idx].title; $('no').textContent = idx + 1; $('turns').textContent = turns === 1 ? '1 turn' : turns + ' turns'; $('star').classList.toggle('on', !!st?.g); $('star').setAttribute('aria-label', st?.g ? 'Brass star found' : 'Brass star not found yet'); $('undo').disabled = !past.length; }
function show(m) { mode = m; document.body.dataset.mode = m; for (const id of ['menu', 'pause', 'end']) $(id).inert = m !== id; $('hud').inert = m !== 'play'; pads(); view.fit(); if (m !== 'play') { ptr.clear(); down = pinch = null; if (drag) settle(drag.i, drag.v0); } }
function pads() { const w = innerWidth, h = innerHeight, wide = w > 860; view.pad = mode === 'play' ? (wide ? [22, 40, 66, 40] : [84, 8, 130, 8]) : wide ? [30, 30, 30, Math.min(500, w * 0.4)] : [14, 10, h * (mode === 'menu' ? 0.62 : 0.5), 10]; view.points = world ? (mode === 'play' && !wide ? world.core : world.points) : view.points; if (mode !== 'play') { view.zoom = 1; view.pan = [0, 0]; } }
function play(i = idx) { snd.init(); snd.setLevel(i); if (i !== idx || !world) load(i); else reset(); show('play'); say(note(), 0); if (i < 2) showHalo(); canvas.focus({ preventScroll: true }); }
function pause() { show('pause'); $('resume').focus({ preventScroll: true }); }
function resume() { show('play'); canvas.focus({ preventScroll: true }); last = 0; }
function menu() { const n = LEVELS.findIndex((l) => !save.done[l.id]); if (mode !== 'load' || !world) load(n < 0 ? idx : n); reset(); show('menu'); rows(); $('start').textContent = Object.keys(save.done).length ? (n < 0 ? 'Play again' : 'Continue') : 'Begin'; $('start').focus({ preventScroll: true }); }
function rows() {
  $('list').replaceChildren(...LEVELS.map((l, i) => { const b = document.createElement('button'), c = document.createElement('canvas'), d = save.done[l.id], t = document.createElement('span'), s = document.createElement('small'); c.width = 160; c.height = 128; drawPlan(c, l); c.setAttribute('aria-hidden', 'true'); t.textContent = l.title; s.textContent = d ? `${d.turns} ${d.turns === 1 ? 'turn' : 'turns'}${d.token ? ', star found' : ''}` : 'Not yet solved'; b.append(c, t, s); b.onclick = () => play(i); if (i === idx) b.setAttribute('aria-current', 'true'); return b; }));
}
function finish() {
  const id = LEVELS[idx].id, d = save.done[id], r = { turns: d ? Math.min(d.turns, turns) : turns, token: !!(d?.token || st.g) }; save.done[id] = r; store(); const n = Object.keys(save.done).length; window.Arcade?.saveBest(n); const all = idx === LEVELS.length - 1;
  $('endT').textContent = all ? (n === LEVELS.length ? 'The collection is complete' : 'The last door is open') : 'The door is open'; const best = turns <= LEVELS[idx].par; $('endP').textContent = `${LEVELS[idx].title}: ${turns} ${turns === 1 ? 'turn' : 'turns'} of the crank. ${best ? 'It cannot be done in fewer.' : `It can be done in ${LEVELS[idx].par}.`} ${st.g ? 'You found the brass star.' : 'The brass star is still in there.'}`;
  $('next').textContent = all ? 'Back to the table' : 'Next model'; show('end'); $('next').focus({ preventScroll: true });
}
function mute() { save.muted = !save.muted; store(); snd.init(); snd.setMuted(save.muted); label(); } function label() { document.querySelectorAll('[data-mute]').forEach((b) => { b.setAttribute('aria-pressed', String(!save.muted)); b.textContent = save.muted ? 'Sound off' : 'Sound on'; }); }
$('start').onclick = () => play(idx); $('resume').onclick = resume; $('again').onclick = $('restart').onclick = () => { reset(); show('play'); say(note(), 0); }; $('redo').onclick = restart; $('next').onclick = () => (idx < LEVELS.length - 1 ? play(idx + 1) : menu()); $('undo').onclick = undo; $('hint').onclick = hint; $('stop').onclick = pause; document.querySelectorAll('[data-menu]').forEach((b) => { b.onclick = menu; }); document.querySelectorAll('[data-mute]').forEach((b) => { b.onclick = mute; });
addEventListener('blur', () => { if (mode === 'play' && !window.__hold) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') pause(); }); addEventListener('resize', () => { view.resize(innerWidth, innerHeight); pads(); view.fit(); view.snap(); });

// ---------- time ----------
const pan = () => clamp((view.toScreen(man.drawn || man.pos)[0] / view.w) * 2 - 1, -1, 1) * 0.6;
man.onStep = (p) => { if (mode === 'play') snd.step(p.y, pan()); };
function update(dt) {
  wtime.value += dt; let ride = 0; const r0 = rideAngle();
  if (mode === 'menu' && !still && L.mechs.length) { demoT -= dt; if (demoT < 0 && !spin) { demoT = 4.5; const i = 0, lim = limits(i), v = Math.round(world.v[i]); spin = { i, from: v, to: lim ? (v + 1 > lim[1] ? lim[0] : v + 1) : v + 1, t: 0, d: 2.6, demo: true }; } }
  if (drag && !man.walk) { const v = drag.v, was = world.v[drag.i]; world.v[drag.i] = v - 0.085 * Math.sin(v * Math.PI * 2); world.pose(); if (Math.floor(v * 8) !== tickAt) { tickAt = Math.floor(v * 8); snd.tick(tickAt & 7); } snd.grind(true, Math.abs(world.v[drag.i] - was) / dt * 0.6); }
  if (spin) { const s = spin; s.t = Math.min(1, s.t + dt / s.d); const e = 1 - (1 - s.t) ** 3, o = s.demo ? s.t * s.t * (3 - 2 * s.t) : e; world.v[s.i] = s.from + (s.to - s.from) * o; world.pose(); const q = Math.floor(world.v[s.i] * 8); if (q !== tickAt) { tickAt = q; if (!s.demo) snd.tick(q & 7); } if (s.t >= 1) { spin = null; if (s.demo) { const ns = F.mech(L, st, s.i, val(s.i, s.to)); if (ns) { st = ns; world.light(false); } } else snapped(s); } }
  const moving = drag ? Math.abs(world.v[drag.i] - Math.round(world.v[drag.i])) > 0.004 : !!spin; seam.value += ((moving ? 0 : 1) - seam.value) * (1 - Math.exp(-dt * (moving ? 40 : 14)));
  let changed = false; lifts.forEach((v, i) => { const t = st.lift[i]; if (v === t) return; lifts[i] = v < t ? Math.min(t, v + dt / (still ? 0.3 : 1.7)) : Math.max(t, v - dt / 1.2); const u = lifts[i]; world.lift[i] = u * u * (3 - 2 * u); changed = true; if (lifts[i] === t) snd.snap(); }); if (changed) { world.pose(); if (!busy()) world.light(false); }
  if (!man.walk && !spin && !busy() && wish && !drag) { const w = wish; wish = null; w.t !== undefined ? go(w.t, true) : turn(w.dir, w.i); }
  ride = rideAngle() - r0; const W = man.walk; man.update(dt, W ? null : stand(ride), 1);
  if (W) { if (over === 2) { if (W.finished || W.s > 0.78) { man.walk = null; man.hide(true); over = 3; } } else { let i = route.indexOf(st.p); while (i + 1 <= W.len && route[i + 1] !== undefined && W.s > i + 0.96 && !(over === 0.001)) { arrive(++i); if (!man.walk) break; } if (W.finished) { man.walk = null; route = null; hud(); if (over) leave(); } } } else if (over >= 3) { over += dt; if (over > 3.7) { over = -1; finish(); } }
  plates.forEach((p, i) => { const on = F.pressed(L, st)[i] ? -0.032 : 0; p.forEach((m) => { m.position.y += (on - m.position.y) * (1 - Math.exp(-dt * 12)); }); });
  if (token) { const u = token.userData; token.rotation.y += dt * (still ? 0 : 0.9); if (u.t > 0) { u.t += dt * 1.6; token.position.y = L.tiles[L.glim].c[1] + u.t * 0.7; token.scale.setScalar(Math.max(0.001, 1 - u.t)); if (u.t >= 1) { token.visible = false; u.t = 0; } } else if (!st.g) token.position.y = L.tiles[L.glim].c[1]; }
  if (ringT > 0) { ringT -= dt * 0.9; ring.visible = ringT > 0; ring.scale.setScalar(1 + (1 - ringT) * 0.35); ring.material.opacity = clamp(ringT * 1.6); } if (haloT > 0 && handles[0]) { haloT -= dt; halo.position.copy(pivotOf(handles[0])); halo.quaternion.copy(handles[0].outer.quaternion); halo.scale.setScalar(0.86 + 0.05 * Math.sin(haloT * 6)); halo.material.opacity = clamp(haloT); halo.visible = haloT > 0; }
  if (sayT > 0) { sayT -= dt; if (sayT <= 0) $('note').classList.remove('on'); }
  { const b = man.drawn, g = world.graph; let hid = false; if (b && !spin && !drag && man.vis) for (let t = 0.6; t < 14 && !hid; t += 0.1) hid = g.occ.has(F.ck([b.x + t, b.y + 0.45 + t, b.z + t])); man.behind(hid); }
  world.update(dt); if (still) view.snap(); else view.update(dt); snd.update(dt, mode !== 'load');
}
const rideAngle = () => { const g = L.tiles[st.p]?.g; if (g === undefined) return 0; return world.objs[g].rotation.y + world.house.rotation.y; };
function stand() { const t = L.tiles[st.p], p = world.objs[t.g].localToWorld(vec(t.c)), g = G(), near = []; if (t.kind === 'stair') { p.y += 0; } if (!spin && !drag) for (const n of g.adj[st.p]) { const s = F.seamPts(L, g, st, st.p, n); if (s.fake) near.push(Math.round(s.pa[0] - s.pb[0])); } const w = t.kind === 'stair' ? g.wedge.get(F.ck(g.W[st.p].cell)) : null; return { p, near, ride: arguments[0], stair: w ? { x: w.d[0], z: w.d[2] } : null }; }
const render = (dt = 1 / 60) => { pool.update(); view.render(dt); };
function frame(t) { requestAnimationFrame(frame); if (window.__hold || document.hidden) { last = 0; return; } const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60; last = t; if (mode !== 'pause') update(dt); render(dt); }

// ---------- debug and scripted play ----------
const at = (p) => view.toScreen(p), tileAt = (t) => { const w = tileW(t); return at(V3(...w.c)); }, step = (n = 1) => { for (let i = 0; i < n; i++) update(1 / 60); };
function dragCrank(to) { const h = handles[0], i = h.mech, dv = to - world.v[i], th = dv * h.ratio * (h.lift ? 1 : Math.PI / 2), n = Math.max(6, Math.ceil(Math.abs(th) / 0.25)), a0 = h.obj.rotation.y, c = (a) => at(h.outer.localToWorld(V3(Math.cos(a) * h.handle.r, h.handle.up, -Math.sin(a) * h.handle.r))); let p = c(a0); press(9, ...p); for (let k = 1; k <= n; k++) { p = c(a0 + th * k / n); move(9, ...p); update(1 / 60); } release(9, ...p); }
// Plays level i with taps and crank drags only, from the solver's plan. Returns what happened.
function solve(i, withToken = true) {
  play(i); view.snap(); const plan = F.solve(L, st, (l, s) => l.goal === s.p && (!withToken || l.glim < 0 || s.g)).actions, log = []; let k = 0, guard = 0;
  while (k < plan.length && guard++ < 200) { const a = plan[k]; if (a.t === 'mech') { const c = L.mechs[a.i].src.cyc, v = Math.round(world.v[a.i]); let to = a.v; if (c) { to = v + ((a.v - val(a.i, v)) % 4 + 4) % 4; if (to - v === 3) to = v - 1; } dragCrank(to); for (let n = 0; n < 400 && (spin || drag); n++) update(1 / 60); log.push(L.mechs[a.i].id + '=' + st.m[a.i]); k++; } else { let e = k; while (plan[e + 1]?.t === 'step' && !(withToken && !st.g && plan[e].to === L.glim) && !L.plates.some((q) => q.tile === plan[e].to)) e++; const p = tileAt(plan[e].to), hit = pickTile(...p); if (hit !== plan[e].to) { const q = plan.slice(k, e + 1).map((s) => s.to); for (const t of q) { press(9, ...tileAt(t)); release(9, ...tileAt(t)); settleWalk(); } log.push('steps'); } else { press(9, ...p); release(9, ...p); log.push('tap'); } settleWalk(); k = e + 1; } }
  for (let n = 0; n < 900 && mode !== 'end'; n++) update(1 / 60); return { level: LEVELS[i].id, won: mode === 'end', turns, par: LEVELS[i].par, star: !!st.g, log: log.join(' ') };
}
const settleWalk = () => { for (let n = 0; n < 1500 && (man.walk || busy()) && !over; n++) update(1 / 60); };
await Arcade.paint(); label(); snd.muted = save.muted; view.resize(innerWidth, innerHeight); load(Math.max(0, LEVELS.findIndex((l) => !save.done[l.id]))); $('loadT').textContent = 'Warming up'; await Arcade.paint(); await stage.warm(); menu(); view.snap(); update(1 / 60); render();
window.__hold = navigator.webdriver;                                               // automated runs step the clock themselves
window.__debug = { play: (i = 0) => { window.__hold = true; play(i); view.snap(); }, step, render, view(pos, target, zoom = 1) { window.__hold = true; view.zoom = zoom; if (pos) view.pan = [pos[0], pos[1]]; view.place(); }, solve: (i, t) => { window.__hold = true; return solve(i, t); }, solveAll: () => { window.__hold = true; return LEVELS.map((_, i) => solve(i)); }, turnTo: (v, i = 0) => { world.v[i] = v; const ns = F.mech(L, st, i, val(i, v)); if (ns) st = ns; world.pose(); world.light(true); }, go, tap: (name) => { const t = L.key.get(name); press(9, ...tileAt(t)); release(9, ...tileAt(t)); }, tile: (n) => L.key.get(n), dragCrank, undo, pause, resume, menu, hint, press, move, release, F, LEVELS, stage, cam: view, man, get state() { return { mode, st, turns, route, v: world.v, tier: stage.tier }; }, get world() { return world; }, get L() { return L; } };
requestAnimationFrame(frame);
