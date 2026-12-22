// Boot, loop, cameras, input, interface.
import { THREE, Stage } from '../../../arcade/gfx/kit.js';
import { buildTrack, onRoad, locate, HW, LAPS, clamp, mix, smooth, wrapA } from './track.js';
import { Sim, TOP, CHARGE } from './sim.js';
import { buildWorld } from './world.js';
import { buildCars, LIVERY } from './car.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id), canvas = $('gl'), T = buildTrack(), sound = new Sound(), DT = 1 / 60;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const store = { get(k) { try { return localStorage.getItem('windrift-' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('windrift-' + k, v); } catch (e) { /* storage blocked */ } } };
const fmt = (t) => t > 0 && isFinite(t) ? Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0') : '-:--.--', ord = (n) => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
let stage, world, cars, fx, sim, mode = 'load', pace = store.get('pace') || 'even', view = 0, acc = 0, last = 0, manual = false, clock = 10, sayT = 0, endT = 0, shake = 0, free = false, bestRace = parseFloat(store.get('best-coast-race')) || 0, bestLap = parseFloat(store.get('lap-coast')) || 0;
const keys = {}, inp = { steer: 0, gas: 0, brake: 0, drift: false }, tc = { steer: 0, drift: false, brake: false }, V = (x, y, z) => new THREE.Vector3(x, y, z);
const cam = { a: 0, d: 5, p: V(0, 0, 0), l: V(0, 0, 0), fov: 58, roll: 0, idx: 0, orbit: 0 };

function show(m) { mode = m; document.body.dataset.mode = m; for (const id of ['menu', 'pause', 'end']) $(id).inert = m !== id; }
function say(a, b = '', t = 1.6) { $('sayA').textContent = a; $('sayB').textContent = b; $('say').classList.add('on'); sayT = t; }

// ---- race ----
function fresh() { sim = new Sim(T, pace, (Date.now() % 9973) + 1); sim.step({ steer: 0, gas: 0, brake: 0, drift: false }, 0); fx.clear(); acc = 0; endT = 0; cam.a = sim.me.h; cam.idx = sim.me.idx; cam.snap = true; for (const k in keys) keys[k] = false; tc.steer = 0; tc.drift = tc.brake = false; lastCount = 9; hudCache = {}; }
let lastCount = 9;
function input() {
  const k = keys, l = k.ArrowLeft || k.KeyA, r = k.ArrowRight || k.KeyD; inp.steer = clamp((r ? 1 : 0) - (l ? 1 : 0) + tc.steer, -1, 1); inp.brake = k.ArrowDown || k.KeyS || tc.brake ? 1 : 0; inp.gas = touchOn ? 1 : k.ArrowUp || k.KeyW ? 1 : 0; inp.drift = !!(k.ShiftLeft || k.ShiftRight || k.Space || tc.drift);
  const g = navigator.getGamepads ? [...navigator.getGamepads()].find((p) => p && p.mapping === 'standard') : null; if (g) { const x = g.axes[0]; if (Math.abs(x) > 0.14) inp.steer = clamp(x * 1.15, -1, 1); inp.gas = Math.max(inp.gas, g.buttons[7].value); inp.brake = Math.max(inp.brake, g.buttons[6].value); if (g.buttons[0].pressed || g.buttons[5].pressed) inp.drift = true; }
  return inp;
}
function tick() {
  sim.step(input(), DT); clock += DT; const me = sim.me, left = sim.go - sim.time;
  if (left > 0 && left < 3 && Math.ceil(left) !== lastCount) { lastCount = Math.ceil(left); say(String(lastCount), '', 0.8); sound.count(false); }
  for (const e of sim.ev.splice(0)) {
    const mine = e.c === me, near = e.c ? Math.hypot(e.c.x - me.x, e.c.z - me.z) : 0;
    if (e.type === 'go') { say('Go', '', 0.9); sound.count(true); } else if (e.type === 'boost' && mine) { sound.boost(e.l); shake = 0.3; } else if (e.type === 'level' && mine) sound.level(e.l);
    else if (e.type === 'wall' && near < 40) { const s = e.side, i = e.c.idx; fx.hit(e.c.x + T.nx[i] * s * 0.9, e.c.y + 0.5, e.c.z + T.nz[i] * s * 0.9, Math.min(22, 4 + e.hit * 1.5 | 0), Math.sin(e.c.vh) * e.c.v, Math.cos(e.c.vh) * e.c.v); if (mine) { sound.thud(0.2 + e.hit / 12); shake = Math.max(shake, Math.min(1, e.hit / 9)); } }
    else if (e.type === 'bump' && near < 30) { fx.hit(e.x, e.c.y + 0.45, e.z, 5); if (mine || e.o === me) { sound.thud(0.15 + e.hit / 10); shake = Math.max(shake, Math.min(0.7, e.hit / 10)); } }
    else if (e.type === 'lap' && mine) { const t = me.laps[me.laps.length - 1], rec = !bestLap || t < bestLap; if (rec) { bestLap = t; store.set('lap-coast', t.toFixed(3)); } if (!e.fin) { say(me.lap === LAPS - 1 ? 'Final lap' : 'Lap ' + (me.lap + 1), fmt(t) + (rec ? ', best lap' : ''), 2.2); sound.lap(false); } else { finish(); } }
  }
  if (sim.over) { endT += DT; if (endT > 3.2 && mode === 'play') results(); }
  sayT -= DT; if (sayT <= 0) $('say').classList.remove('on');
}
function finish() { const me = sim.me, rec = !bestRace || me.done < bestRace; sim.rec = rec; if (rec) { bestRace = me.done; store.set('best-coast-race', me.done.toFixed(3)); } sim.place1 = me.rank; say(ord(me.rank), fmt(me.done), 3); sound.lap(true); cam.orbit = 0; }
function results() {
  // rivals still out are timed by what is left at their own average pace
  const me = sim.me, rows = sim.order.map((c) => ({ c, t: c.done || (sim.time - sim.go) + (LAPS * T.N - c.pos) / Math.max(12, c.pos / Math.max(1, sim.time - sim.go)) })).sort((a, b) => a.t - b.t), pos = rows.findIndex((r) => r.c === me) + 1;
  $('endT').textContent = pos === 1 ? 'You won' : 'You finished ' + ord(pos); $('endP').textContent = 'Race ' + fmt(me.done) + (sim.rec ? ', your best yet.' : '. Your best is ' + fmt(bestRace) + '.') + ' Fastest lap ' + fmt(Math.min(...me.laps)) + '.';
  $('rows').replaceChildren(...rows.map(({ c, t }, i) => { const li = document.createElement('li'); if (c === me) li.className = 'me'; const n = document.createElement('span'), s = document.createElement('i'), a = document.createElement('b'), v = document.createElement('span'); n.textContent = i + 1; s.style.background = '#' + LIVERY[c.i].a.toString(16).padStart(6, '0'); a.textContent = c.name; v.textContent = i ? '+' + (t - rows[0].t).toFixed(2) : fmt(t); li.append(n, s, a, v); return li; }));
  show('end'); $('again').focus({ preventScroll: true });
}

// ---- cars and cameras ----
const st = Array.from({ length: 5 }, () => ({}));
function poseCars(f, dt) { sim.cars.forEach((c, i) => { const p = c.prev || c, s = st[i], N = T.N; s.x = mix(p.x, c.x, f); s.z = mix(p.z, c.z, f); s.y = mix(p.y, c.y, f); s.h = p.h + wrapA(c.h - p.h) * f; s.vh = c.vh; s.lat = c.lat; s.v = c.v; s.yaw = c.yaw; s.acc = sim.time < sim.go ? 0 : c.acc; s.st = c.st; s.slip = c.slip; s.brake = c.inp.brake > 0.1; s.rough = c.rough; s.slope = (T.y[(c.idx + 2) % N] - T.y[(c.idx + N - 2) % N]) / 4; s.y += Math.abs(c.lat) > HW ? -0.03 : 0; cars.pose(i, s, dt); if (dt > 0) fx.car(c, s, dt, Math.hypot(s.x - st[0].x, s.z - st[0].z) < 60); }); cars.commit(); }
const v1 = V(0, 0, 0), v2 = V(0, 0, 0);
// the lens never goes through a wall or under the road
function keepOnRoad(h) { const i = locate(T, v1.x, v1.z, sim.me.idx, 14), lat = (v1.x - T.x[i]) * T.nx[i] + (v1.z - T.z[i]) * T.nz[i], o = Math.abs(lat) - (HW + (lat > 0 ? T.wr[i] : T.wl[i]) - 0.35); if (o > 0) { v1.x -= T.nx[i] * Math.sign(lat) * o; v1.z -= T.nz[i] * Math.sign(lat) * o; } v1.y = Math.max(v1.y, T.y[i] + h); }
function chase(dt) {
  const C = stage.camera, s = st[0], c = sim.me, tall = stage.h > stage.w, k = cam.snap ? 1 : 0, fast = clamp(c.v / TOP, 0, 1.3);
  if (sim.over && endT > 0.5 && !free) { cam.orbit += dt * (still ? 0 : 0.35); const a = s.h + 0.5 + Math.sin(cam.orbit) * 0.3, r = tall ? 8.4 : 5.4; v1.set(s.x + Math.sin(a) * r, s.y + 1.1, s.z + Math.cos(a) * r); keepOnRoad(1.1); v2.set(s.x, s.y + 0.6, s.z); cam.p.copy(v1); cam.l.copy(v2); cam.fov = 44; }
  else if (view === 1) { const fx1 = Math.sin(s.h), fz = Math.cos(s.h); cam.p.set(s.x + fx1 * 0.45, s.y + 1.12, s.z + fz * 0.45); cam.l.set(cam.p.x + fx1 * 10, cam.p.y - 0.55, cam.p.z + fz * 10); cam.fov += ((tall ? 82 : 66) + fast * 7 + (c.boost > 0 ? 6 : 0) - cam.fov) * (k || Math.min(1, dt * 4)); }
  else {
    const want = s.vh + wrapA(s.h - s.vh) * 0.32; cam.a = wrapA(cam.a + wrapA(want - cam.a) * (k || 1 - Math.exp(-dt * 6.5))); const d = (tall ? 6.1 : 4.7) + fast * 0.65 - (c.boost > 0 ? -0.35 : 0), h = tall ? 2.35 : 1.72; cam.d += (d - cam.d) * (k || Math.min(1, dt * 5));
    const fx1 = Math.sin(cam.a), fz = Math.cos(cam.a); v1.set(s.x - fx1 * cam.d, s.y + h, s.z - fz * cam.d); keepOnRoad(h - 0.3);
    cam.p.copy(v1); cam.l.set(s.x + fx1 * 3.2, s.y + (tall ? 0.95 : 0.82), s.z + fz * 3.2); cam.fov += ((tall ? 70 : 54) + fast * 8 + (c.boost > 0 ? 8 : 0) - cam.fov) * (k || Math.min(1, dt * 4));
  }
  cam.snap = false; C.position.copy(cam.p); C.lookAt(cam.l); shake = Math.max(0, shake - dt * 1.8); const tr = still ? 0 : shake * 0.055 + fast * 0.0035; C.position.y += Math.sin(clock * 71) * tr; C.position.x += Math.sin(clock * 53) * tr; cam.roll += (clamp(-c.yaw * c.v * 0.0011, -0.03, 0.03) - cam.roll) * Math.min(1, dt * 5); if (!still) C.rotateZ(-cam.roll); C.fov = cam.fov; C.updateProjectionMatrix();
}
// menu: the car waits on the grid, the lens is shifted so it sits clear of the text
function idle(t) { const C = stage.camera, tall = stage.w < 760, s = st[0], a = s.h + (still ? 0 : Math.sin(t * 0.09) * 0.14) + 0.72, r = tall ? 6.6 : 5.5; C.position.set(s.x + Math.sin(a) * r, s.y + 1.0 + (still ? 0 : Math.sin(t * 0.13) * 0.1), s.z + Math.cos(a) * r); C.lookAt(s.x, s.y + 0.6, s.z); C.fov = tall ? 62 : 38; C.updateProjectionMatrix(); }
function frameLens() { const C = stage.camera, w = stage.w, h = stage.h, tall = w < 760, on = mode === 'menu' || mode === 'end' || mode === 'pause' && false; if (on) C.setViewOffset(w, h, tall ? 0 : -w * 0.2, tall ? h * 0.27 : 0, w, h); else if (C.view && C.view.enabled) C.clearViewOffset(); }

const focus = { x: 0, y: 0, z: 0, roadY: 0 };
function draw(dt, t, own) {
  const s = st[0]; if (!own) { frameLens(); if (mode === 'menu') idle(t); else chase(dt); }
  const C = stage.camera; if (own) { focus.x = C.position.x + own.x * 14; focus.z = C.position.z + own.z * 14; const i = T.near(focus.x, focus.z); focus.y = focus.roadY = T.y[i] + 0.04; if (Math.hypot(s.x - C.position.x, s.z - C.position.z) < 30) { focus.x = s.x; focus.z = s.z; focus.y = s.y; focus.roadY = s.y + 0.045; } } else { focus.x = s.x + Math.sin(s.h) * 8; focus.z = s.z + Math.cos(s.h) * 8; focus.y = s.y; focus.roadY = s.y + 0.045; }
  C.updateMatrixWorld(); world.update(dt, t, focus, C); fx.update(dt, stage.h * stage.renderer.getPixelRatio()); world.mirror.update(); stage.render(dt);
}
let hudCache = {};
const set = (id, v) => { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }, sty = (id, k, v) => { if (hudCache[id + k] !== v) { hudCache[id + k] = v; $(id).style.setProperty(k, v); } };
function hud() { const c = sim.me, t = Math.max(0, (c.done || sim.time - sim.go)); set('pos', String(c.rank)); set('posT', ord(c.rank).slice(1)); set('lap', Math.min(LAPS, c.lap + 1) + ' / ' + LAPS); set('time', fmt(Math.max(0.001, t))); set('blap', bestLap ? fmt(bestLap) : '-:--.--'); set('spd', String(Math.round(Math.abs(c.v) * 5.2))); const k = c.drift ? clamp(c.charge / CHARGE[1]) : c.boost > 0 ? clamp(c.boost / 1.5) : 0; sty('chg', '--k', k.toFixed(3)); const cl = c.boost > 0 ? 'go' : c.lvl === 2 ? 'l2' : c.lvl === 1 ? 'l1' : ''; if (hudCache.cl !== cl) { hudCache.cl = cl; $('chg').className = cl; } const w = c.wrong > 0.9; if (hudCache.w !== w) { hudCache.w = w; $('wrong').hidden = !w; } }
function hear(dt) { const c = sim.me; let o = null, od = 99; for (const q of sim.cars) if (q !== c) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < od) { od = d; o = q; } } const a = Math.atan2(o.x - c.x, o.z - c.z) - c.h; sound.frame({ on: mode === 'play', v: Math.abs(c.v), gas: c.inp.gas > 0, slide: Math.abs(c.slip), puddle: fx.wet(c.x, c.z, c.lat, c.idx) > 0.4 && Math.abs(c.v) > 5, rough: c.rough, gal: smooth(T.gal[0] - 4, T.gal[0] + 6, c.idx) * (1 - smooth(T.gal[1] - 6, T.gal[1] + 4, c.idx)), ov: Math.abs(o.v), od, op: clamp(-Math.sin(a) * 0.8, -1, 1) }, dt); }
let slow = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016); last = now; if (document.hidden || manual) return;
  if (mode === 'pause') { slow += raw; if (slow < 0.25) return; slow = 0; draw(0, clock); return; }
  if (mode === 'play' || mode === 'end') { acc = Math.min(acc + raw, 0.1); while (acc >= DT) { acc -= DT; tick(); } poseCars(acc / DT, raw); hud(); hear(raw); } else { clock += raw; poseCars(1, 0); }
  draw(raw, clock + acc);
}

// ---- flow and input ----
function play() { sound.start(); fresh(); view = view || 0; show('play'); if (document.activeElement) document.activeElement.blur(); say('Three laps', 'Hold drift through the bends, let go for a boost', 1.4); }
function pause() { if (mode !== 'play') return; show('pause'); sound.rest(); $('resume').focus({ preventScroll: true }); }
function resume() { sound.start(); show('play'); for (const k in keys) keys[k] = false; if (document.activeElement) document.activeElement.blur(); }
function menu() { sound.rest(); fresh(); $('say').classList.remove('on'); show('menu'); $('best').textContent = bestRace ? 'Best race ' + fmt(bestRace) + (bestLap ? ', best lap ' + fmt(bestLap) : '') : 'Three laps, four rivals'; $('start').focus({ preventScroll: true }); }
function mute() { sound.setMuted(!sound.muted); label(); }
function label() { for (const b of document.querySelectorAll('[data-mute]')) { b.textContent = sound.muted ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); } }
let touchOn = false;
function touchControls() {
  if (touchOn) return; touchOn = true; document.body.classList.add('touch'); const pad = $('pad'), nub = $('nub'); let id = null, x0 = 0;
  const mv = (x) => { let d = (x - x0) / 46; if (Math.abs(d) > 1) { x0 = x - Math.sign(d) * 46; d = Math.sign(d); } tc.steer = Math.abs(d) < 0.1 ? 0 : Math.sign(d) * Math.pow((Math.abs(d) - 0.1) / 0.9, 1.15); nub.style.transform = `translateX(${d * 46}px)`; };
  pad.addEventListener('pointerdown', (e) => { if (id !== null || mode !== 'play') return; e.preventDefault(); id = e.pointerId; pad.setPointerCapture(id); x0 = e.clientX; const b = $('slide'); b.style.left = clamp(e.clientX, 84, innerWidth - 84) + 'px'; b.style.top = Math.min(e.clientY, innerHeight - 60) + 'px'; b.classList.add('on'); mv(e.clientX); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e.clientX); }); const up = (e) => { if (e.pointerId !== id) return; id = null; tc.steer = 0; $('slide').classList.remove('on'); }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  for (const [b, k] of [['tDrift', 'drift'], ['tBrake', 'brake']]) { const el = $(b), off = () => { tc[k] = false; el.classList.remove('on'); }; el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); tc[k] = true; el.classList.add('on'); }); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); }
  $('tPause').addEventListener('click', pause);
}
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') { e.preventDefault(); pause(); } else if (mode === 'pause' && !e.repeat) { e.preventDefault(); resume(); } return; }
  if (e.code === 'KeyM' && !e.repeat) mute(); if (mode !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); keys[e.code] = true; if (e.repeat) return; if (e.code === 'KeyC') { view = 1 - view; cam.snap = true; } if (e.code === 'KeyR' && sim.time > sim.go) sim.reset(sim.me);
});
addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause()); addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });

async function boot() {
  const wait = (m) => { if (m) $('loadT').textContent = m; return new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); }); }; await wait();
  stage = new Stage(canvas, { fov: 54, near: 0.25, far: 2600, exposure: 1.08, aoRadius: 0.8, aoIntensity: 0.95, bloom: { strength: 0.3, radius: 0.65, threshold: 1.6 }, lens: { vignette: 0.26, grain: 0.02, fringe: 0.0009, contrast: 1.06, saturation: 1.06 }, onLost: () => { $('loadT').textContent = 'The graphics context was lost. Reload to continue.'; show('load'); } });
  try { await Promise.race([Promise.all([document.fonts.load('600 40px Archivo'), document.fonts.load('700 40px Archivo')]), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* system font instead */ }
  world = buildWorld(stage, T, stage.tier < 2); await wait('Rolling out the cars'); cars = buildCars(world.S, 5); cars.show(false); cars.add(stage.scene); world.bake(); cars.show(true); fx = new FX(stage.scene, T); world.mirror.hide.push(fx.points);
  const fit = () => stage.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit(); if (coarse) touchControls(); else addEventListener('touchstart', touchControls, { once: true, passive: true }); await wait('Warming up'); fresh(); poseCars(1, 0);
  for (const b of document.querySelectorAll('[name=pace]')) { b.checked = b.value === pace; b.addEventListener('change', () => { pace = b.value; store.set('pace', pace); }); }
  $('start').onclick = play; $('again').onclick = play; $('resume').onclick = resume; $('restart').onclick = play; $('quit').onclick = menu; $('toMenu').onclick = menu; for (const b of document.querySelectorAll('[data-mute]')) b.onclick = mute; label();
  menu(); poseCars(1, 0); draw(0.016, clock); requestAnimationFrame(frame);
  window.__debug = { T, stage, world, cars, fx, keys, tc, inp, cam, get sim() { return sim; }, get me() { return sim.me; }, get mode() { return mode; }, get end() { return endT; }, play, pause, resume, menu, results, manual(v) { manual = v; }, bot(v = true) { sim.auto = v; }, setPace(p) { pace = p; }, camera(v) { view = v; cam.snap = true; },
    step(n = 1) { manual = true; for (let i = 0; i < n && (mode === 'play' || mode === 'end'); i++) { tick(); poseCars(1, DT); if (i >= n - 90 || n < 90) { chase(DT); fx.update(DT, stage.h); } } hud(); },
    render() { manual = true; if (mode !== 'play' && mode !== 'end') poseCars(1, 0); hud(); draw(DT, clock); },
    view(p, l, fov = 50) { manual = true; for (const q of ['hud', 'menu']) $(q).style.display = 'none'; free = true; const C = stage.camera; if (C.view && C.view.enabled) C.clearViewOffset(); C.position.set(...p); C.lookAt(...l); C.fov = fov; C.updateProjectionMatrix(); const d = v1.set(l[0] - p[0], 0, l[2] - p[2]).normalize(); draw(DT, clock, { x: d.x, z: d.z }); free = false; },
    at(i, lat, y, i2, lat2, y2, fov) { const a = onRoad(T, i, lat), b = onRoad(T, i2, lat2); this.view([a.x, a.y + y, a.z], [b.x, b.y + y2, b.z], fov); } };
}
boot().catch((e) => { console.error(e); $('loadT').textContent = 'This game needs WebGL 2. Try a recent browser with hardware acceleration on.'; });
