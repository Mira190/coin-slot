// Twin Gate: one flooded power hall, two linked gates. Loop, camera, input and interface.
import { THREE, Stage, clamp, smooth } from '../../../arcade/gfx/kit.js';
import { buildWorld } from './world.js';
import { buildDevice, buildDiver } from './device.js';
import { GateView } from './gateview.js';
import { Effects } from './effects.js';
import { Sound } from './audio.js';
import { U, bake, GATE_COL, SUN } from './lit.js';
import { gates, linked, xfPoint, xfQuat } from './gates.js';
import { STEP, ray } from './physics.js';
import { pl, S, weight, cmd, on, reset, step as simStep, eye, viewQuat, fire, use, drop, aim, lookingAt, spawn } from './sim.js';
import { chambers, doors, landings, WATER, bench } from './level.js';
import { SOLUTION, runBot } from './bot.js';

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const touch = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('gl'), sound = new Sound(); let stage, world, dev, view, fx, diver, mode = 'load', last = 0, acc = 0, manual = false, sens = 1, best = 0, fade = 1, fadeTo = 0, prompt = '', endT = 0, detached = null, washed = false;
try { sens = +localStorage.getItem('twin-gate-sens') || 1; best = +localStorage.getItem('twin-gate-best') || 0; } catch (e) { /* private mode */ }
const inp = { keys: {}, mx: 0, my: 0, jx: 0, jy: 0 };
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

// ---- interface ----
const memo = {}; const cls = (id, k, v) => { const q = id + k; if (memo[q] !== v) { memo[q] = v; $(id).classList.toggle(k, v); } }, css = (id, k, v) => { const q = id + k; if (memo[q] !== v) { memo[q] = v; $(id).style.setProperty(k, v); } };
function show(m) { mode = m; document.body.dataset.mode = m; for (const k of ['menu', 'pause', 'end']) $(k).inert = m !== k; if (m !== 'play') { inp.keys = {}; inp.jx = inp.jy = 0; cmd.x = cmd.z = 0; } }
let hintKey = null, hintT = 0; // one line of control help per room, and only until it has been used
function hud(dt) {
  const a = S.device && !weight.held ? aim() : null; cls('cross', 'armed', S.device); cls('cross', 'hold', weight.held); cls('cross', 'fits', !!(a && a.c)); cls('cross', 'g0', gates[0].open); cls('cross', 'g1', gates[1].open);
  const k = lookingAt(), key = touch ? '' : 'E', txt = k === 'device' ? 'Take the projector' : k === 'weight' ? 'Lift' : k === 'drop' ? 'Set down' : ''; if (txt !== prompt) { prompt = txt; $('promptT').textContent = txt; $('promptK').textContent = key; $('promptK').hidden = !key; } cls('prompt', 'on', !!txt);
  let h = ''; if (S.device && S.gatesPlaced < 2) h = touch ? 'Left and right rings open the gates. They hold on copper.' : 'Left and right click open the gates. They hold on copper.'; else if (!S.device && S.t < 7) h = touch ? 'Drag left to walk, right to look' : 'W A S D to walk, mouse to look'; if (h !== hintKey) { hintKey = h; if (h) $('hint').textContent = h; hintT = 0; } hintT += dt; cls('hint', 'on', !!h && hintT > 0.6 && !prompt);
  cls('tA', 'on', S.device); cls('tB', 'on', S.device); cls('tUse', 'on', !!txt); if (touch) $('tUse').textContent = txt === 'Take the projector' ? 'Take' : txt || 'Use';
}
function style0() { css('fade', 'opacity', fade.toFixed(3)); }

// ---- events from the simulation ----
Object.assign(on, {});
const hook = (o) => { for (const k in o) on[k] = o[k]; };
hook({
  open(i, f, o) { sound.fire(i); sound.open(i); if (o && fx) { const m = dev.lensPoint(V()); fx.bolt(m, f.c, GATE_COL[i], i); dev.fire(i, true); } },
  miss(i, o, p, h) { sound.miss(); const m = dev.lensPoint(V()); fx.bolt(m, p, GATE_COL[i], i); dev.fire(i, false); if (h) { const n = V(h.axis === 'x' ? h.sign : 0, h.axis === 'y' ? h.sign : 0, h.axis === 'z' ? h.sign : 0); for (let j = 0; j < 14; j++) view.sparks.spawn(p.x, p.y, p.z, n.x * 2 + (Math.random() - 0.5) * 3, n.y * 2 + (Math.random() - 0.3) * 3, n.z * 2 + (Math.random() - 0.5) * 3, GATE_COL[i].clone().multiplyScalar(5), 0.013, 0.4, -7, 1); } },
  cross(g, v) { sound.cross(v); }, step() { sound.step(); }, land(v) { sound.land(v); }, thud(v) { sound.thud(v); world.sun.shadow.needsUpdate = true; }, plate(v) { sound.clunk(v); if (v) sound.bell(); sound.door(); }, device() { sound.clunk(1); sound.bell(); sound.door(); }, grab() { sound.tone(180, 260, 0.2, 0.2, 'triangle'); }, drop() { sound.tone(240, 150, 0.15, 0.18, 'triangle'); },
  wheel(v) { if (v) sound.bell(); }, doorStop() { sound.clunk(0); }, splash(p) { sound.splash(); fx.burst(V(p.x, WATER, p.z), V(0, 1, 0), [0.6, 0.66, 0.62], 70, 4); world.W.uDrip.value.set(p.x, p.z, 1.4, 0); fadeTo = 1; }, washed() { fadeTo = 0; fade = 1; }, returned() { sound.clunk(1); }, jump() { sound.noise(0.1, 0.1, 700, 300); },
  done() { sound.bell(); endT = 0.01; }
});
void washed;

// ---- frame ----
const E = { p: V(), q: new THREE.Quaternion(), via: -1 }, tmpM = new THREE.Matrix4(), one = V(1, 1, 1); let shadowKey = '';
function tick(dt) {
  const k = inp.keys; if (!runningBot) { cmd.x = clamp((k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + inp.jx, -1, 1); cmd.z = clamp((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - inp.jy, -1, 1); }
  if (!S.done) { pl.yaw -= inp.mx * 0.0021 * sens; pl.pitch = clamp(pl.pitch - inp.my * 0.0021 * sens, -1.5, 1.5); }
  acc += dt; let n = 0; while (acc >= STEP && n++ < 12) { simStep(STEP); acc -= STEP; } if (n >= 12) acc = 0;
  const p = pl.v.length(); dev.update(dt, stage.time, { dx: inp.mx, dy: inp.my, speed: pl.ground ? Math.hypot(pl.v.x, pl.v.z) : 0, vy: pl.ground ? 0 : pl.v.y, strafe: cmd.x, hold: weight.held, on: S.device, open: gates.map((g) => +g.open), block: near() }); void p; inp.mx = inp.my = 0;
  hud(dt); if (endT) { endT += dt; if (endT > 2.2) finish(); }
}
function near() { eye(E, 0); const d = V(0, 0, -1).applyQuaternion(E.q), h = ray(E.p, d, 1.2); return h ? clamp((0.75 - h.t) / 0.5, 0, 1) : 0; }
function place(dt) { // camera, moving parts and their images on the other side of a gate
  const cam = stage.camera; if (!detached) { eye(E, still ? 0.2 : 1); cam.position.copy(E.p); cam.quaternion.copy(E.q); const sp = clamp((pl.v.length() - 7) / 12), f = (innerWidth < innerHeight ? 84 : 74) + (still ? 0 : sp * 9); if (Math.abs(cam.fov - f) > 0.05) { cam.fov += (f - cam.fov) * (dt ? Math.min(1, dt * 7) : 1); cam.updateProjectionMatrix(); } } cam.updateMatrixWorld();
  const D = world.dyn, w = D.weight; w.position.copy(weight.p); w.quaternion.copy(weight.q); D.weight2.visible = false; if (linked()) for (const g of gates) if (g.inside(weight.p, 0.4) && Math.abs(g.dist(weight.p)) < 0.9) { D.weight2.visible = true; xfPoint(g.i, weight.p, D.weight2.position); xfQuat(g.i, weight.q, D.weight2.quaternion); }
  D.doors.forEach((g, i) => { g.position.y = doors[i].y0 + doors[i].h * S.doors[i] * 0.97; }); D.plate.position.y = 3.22 - S.pressed * 0.035; D.wheel.rotation.z = S.angle; D.tach.userData.set(S.spin + (S.spin > 0.02 ? Math.sin(stage.time * 21) * 0.006 : 0)); D.scale.userData.set(S.pressed * 0.62); D.bulbs.forEach((b, i) => b.material.color.setRGB(...(S.pressed * 8 > i + 0.5 ? [7, 3.4, 1] : [0.13, 0.07, 0.03])));
  diver.position.set(pl.p.x + pl.shift.x, pl.p.y - 0.9 + pl.shift.y, pl.p.z + pl.shift.z); diver.rotation.set(0, pl.yaw, 0); diver.userData.dev.visible = S.device; diver.userData.spare.visible = !S.device; diver.userData.cores.forEach((m, i) => { m.uniforms.t.value = stage.time + i * 4; }); diver.userData.shadow.visible = !!pl.ground; view.self = mode === 'menu' ? null : { position: V(pl.p.x, pl.p.y + 0.6, pl.p.z) }; diver.visible = !(mode === 'menu' && !S.device); stage.camera.layers[mode === 'menu' ? 'enable' : 'disable'](2);
  const key = S.doors.map((v) => v.toFixed(2)).join() + weight.p.toArray().map((v) => v.toFixed(1)).join() + Math.round(S.angle * 3); if (key !== shadowKey) { shadowKey = key; world.sun.shadow.needsUpdate = true; }
  if (dev) { dev.root.parent.position.copy(cam.position); dev.root.parent.quaternion.copy(cam.quaternion); dev.root.parent.visible = mode !== 'menu' && !detached && !S.done; dev.root.parent.updateMatrixWorld(true); }
}
const baseAO = 0.85;
function draw(dt) {
  U.uTime.value = still ? stage.time * 0.35 : stage.time; const W = world.W.uDrip.value; W.w += dt; if (fx.drop && W.w > 0.8) { W.set(fx.drop[0], fx.drop[1], fx.drop[2], 0); fx.drop = null; }
  place(dt); const c = stage.camera; view.update(dt, c.position); fx.update(dt, stage.time, S, c.position, stage.h * stage.renderer.getPixelRatio() * 1.6); stage.renderer.shadowMap.autoUpdate = true; U.uSunMat.value.copy(world.sun.shadow.matrix);
  U.uHand.value = smooth(0.1, 1.5, view.near); view.probe(dt); view.render(c); world.mirror.enabled = c.position.y < 11; world.mirror.update(); stage.ao.blendIntensity = baseAO * smooth(0.15, 1.6, view.near); stage.render(dt);
  fade += clamp(fadeTo - fade, -dt * 2.2, dt * 1.7); style0();
  if (sound.c) { const q = pl.p, j = S.jetHit, dj = j ? j.p.distanceTo(q) : 40, dw = Math.hypot(q.x - 7, q.z - 15); sound.level(sound.jet, 0.3 / (1 + dj * 0.35)); sound.level(sound.low, 0.35 / (1 + dj * 0.3)); sound.level(sound.hum, S.spin * 0.22 / (1 + dw * 0.09), 24 + S.spin * 32); gates.forEach((g, i) => sound.level(sound.gate[i], g.open ? 0.035 / (1 + g.c.distanceToSquared(q) * 0.5) : 0)); }
}
let slow = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016), dt = Math.min(0.05, raw); last = now; if (document.hidden || manual) return;
  if (mode === 'play') tick(dt); else if (mode === 'menu') idle(); else { slow += raw; if (slow < 0.25) return; slow = 0; draw(0); return; } draw(dt); if (tierWas !== stage.tier) { tierWas = stage.tier; view.resize(); }
}
let tierWas = -1;
// The menu looks across the canal at the diver, standing by the first pair of gates.
const SHOT = { a: [3.5, 1.15, 6.1], b: [8.1, 1.42, 2.7], fov: 50 };
function idle() { const t = still ? 0 : stage.time, a = Math.sin(t * 0.11), c = stage.camera, tall = innerWidth < innerHeight; detached = true; c.position.set(SHOT.a[0] + a * 0.22, SHOT.a[1] + Math.sin(t * 0.17) * 0.05, SHOT.a[2] + a * 0.12); c.lookAt(SHOT.b[0] - (tall ? 0 : 0.9), SHOT.b[1] - (tall ? 1.75 : 0), SHOT.b[2] - (tall ? 0 : 0.9)); const f = tall ? 74 : SHOT.fov; if (c.fov !== f) { c.fov = f; c.updateProjectionMatrix(); } }
function menuScene() { reset(); fx.clear(); S.device = true; gates.forEach((g) => { g.age = 9; }); pl.p.set(8.15, 0.901, 3.55); pl.yaw = 1.05; simStep(STEP); S.doors[0] = 1; }
function look(x, y, z) { eye(E, 0); pl.residual.identity(); pl.yaw = Math.atan2(-(x - E.p.x), -(z - E.p.z)); pl.pitch = Math.atan2(y - E.p.y, Math.hypot(x - E.p.x, z - E.p.z)); }

// ---- states ----
const focusOn = (id) => { if (!touch) $(id).focus({ preventScroll: true }); };
function lock() { if (touch) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed here */ } }
function play() { sound.start(); detached = null; reset(); fx.clear(); endT = 0; acc = 0; shadowKey = ''; fade = 1; fadeTo = 0; show('play'); stage.camera.fov = 1; place(0); lock(); }
function resume() { sound.start(); show('play'); lock(); }
function pause() { if (mode !== 'play' || endT) return; show('pause'); $('pauseP').textContent = `${chambers[S.chamber]}, ${clock(S.t)}`; if (sound.c) sound.c.suspend(); if (document.pointerLockElement) document.exitPointerLock(); focusOn('resume'); }
function menu() { detached = true; menuScene(); fade = 1; fadeTo = 0; if (sound.c) sound.c.suspend(); show('menu'); $('best').textContent = best ? 'Best time ' + clock(best) : ''; focusOn('start'); }
function finish() {
  endT = 0; if (document.pointerLockElement) document.exitPointerLock(); const rec = !best || S.t < best; if (rec) { best = S.t; try { localStorage.setItem('twin-gate-best', best.toFixed(2)); } catch (e) { /* ignore */ } } window.Arcade.saveBest(Math.max(1, Math.round(3600 - S.t)));
  $('endP').textContent = rec ? 'Your best time so far.' : 'Best time ' + clock(best) + '.'; $('stats').innerHTML = [['Time', clock(S.t)], ['Gates opened', S.gatesPlaced], ['Falls in the water', S.falls]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); show('end'); focusOn('again');
}
function mute() { sound.setMuted(!sound.muted); label(); } function label() { document.querySelectorAll('[data-mute]').forEach((b) => { b.textContent = sound.muted ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); }); }

// ---- input ----
let locked = false; document.addEventListener('pointerlockchange', () => { const n = !!document.pointerLockElement; if (locked && !n) pause(); locked = n; });
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('mousemove', (e) => { if (mode === 'play' && locked) { inp.mx += clamp(e.movementX, -300, 300); inp.my += clamp(e.movementY, -300, 300); } });
const shoot = (i) => { if (mode !== 'play') return; if (weight.held) drop(i ? 0 : 3.5); else fire(i); };
canvas.addEventListener('mousedown', (e) => { if (mode !== 'play' || touch) return; if (!locked) { lock(); return; } if (e.button === 0) shoot(0); if (e.button === 2) shoot(1); }); addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') { e.preventDefault(); pause(); } else if (mode === 'pause' && !e.repeat) resume(); return; } if (e.code === 'KeyM' && !e.repeat) mute(); if (mode !== 'play') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); inp.keys[e.code] = true; if (e.repeat) return; if (e.code === 'Space') cmd.jump = true; if (e.code === 'KeyE' || e.code === 'KeyF') use(); if (e.code === 'KeyQ') shoot(0); if (e.code === 'KeyR') spawn(S.land);
});
addEventListener('keyup', (e) => { inp.keys[e.code] = false; });
if (touch) {
  document.body.classList.add('touch'); let st = null, lk = null; const stick = $('stick'), nub = $('nub');
  canvas.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; if (e.clientX < innerWidth * 0.45 && !st) { st = { id: e.pointerId, x: e.clientX, y: e.clientY }; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on'); } else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', (e) => { if (st && e.pointerId === st.id) { let x = (e.clientX - st.x) / 48, y = (e.clientY - st.y) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.jx = x; inp.jy = y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; } if (lk && e.pointerId === lk.id) { inp.mx += (e.clientX - lk.x) * 2.6; inp.my += (e.clientY - lk.y) * 2.6; lk.x = e.clientX; lk.y = e.clientY; } });
  const up = (e) => { if (st && e.pointerId === st.id) { st = null; inp.jx = inp.jy = 0; nub.style.transform = ''; stick.classList.remove('on'); } if (lk && e.pointerId === lk.id) lk = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
  const tap = (id, f) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (mode === 'play') f(); }); tap('tA', () => shoot(0)); tap('tB', () => shoot(1)); tap('tJump', () => { cmd.jump = true; }); tap('tUse', () => use()); tap('tPause', pause);
}
$('start').onclick = play; $('resume').onclick = resume; $('restart').onclick = play; $('quit').onclick = menu; $('again').onclick = play; $('toMenu').onclick = menu; document.querySelectorAll('[data-mute]').forEach((b) => { b.onclick = mute; }); label(); $('sens').value = sens; $('sens').oninput = (e) => { sens = +e.target.value; try { localStorage.setItem('twin-gate-sens', sens); } catch (x) { /* ignore */ } };
function resize() { stage.resize(innerWidth, innerHeight); view.resize(); }

// ---- start ----
let runningBot = false; const wait = (s) => { if (s) $('loadT').textContent = s; return Arcade.paint(); };
async function boot() {
  const T = performance.now(), marks = {}, mark = (n) => { marks[n] = Math.round(performance.now() - T); }; await wait(); stage = new Stage(canvas, { fov: 74, near: 0.05, far: 140, exposure: 1.32, aoRadius: 0.55, aoIntensity: baseAO, bloom: { strength: 0.2, radius: 0.55, threshold: 1.25 }, lens: { vignette: 0.22, grain: 0.024, fringe: 0.001, contrast: 1.05, saturation: 1.03, tint: new THREE.Color(1, 0.995, 0.975) } });
  stage.renderer.debug.checkShaderErrors = true; stage.camera.layers.enable(1); world = buildWorld(stage); mark('world'); await wait('Letting the light in'); const lum = bake(); mark('bake'); await wait('Tuning the gates');
  const rig = new THREE.Group(); stage.scene.add(rig); dev = buildDevice(); rig.add(dev.root); diver = buildDiver(); stage.scene.add(diver); { const b = diver.userData.spare; b.position.set(bench[0] - 0.02, bench[1] + 0.185, bench[2] + 0.02); b.rotation.set(0, 0.95, 0); b.scale.setScalar(1.25); stage.scene.add(b); } view = new GateView(stage, world); world.mirror.cam.layers.enable(2); fx = new Effects(stage); fx.onDrip = () => sound.drip();
  mark('parts'); reset(); resize(); addEventListener('resize', resize); await wait('Warming up'); const pm = new THREE.PMREMGenerator(stage.renderer);
  // A black environment first: with it the shaders of the photograph below are the ones the game draws with, so they compile once, not twice.
  const blank = pm.fromScene(new THREE.Scene(), 0, 0.1, 80); stage.scene.environment = blank.texture; await stage.warm(); mark('warm');
  // the hall photographs itself once, for everything that shines
  U.uSunMat.value.copy(world.sun.shadow.matrix); for (const s of [world.mirror]) s.uniforms.mirrorOn.value = 0; diver.visible = rig.visible = false; stage.renderer.toneMapping = THREE.NoToneMapping; stage.scene.environment = pm.fromScene(stage.scene, 0.015, 0.1, 80, { position: V(9.8, 3.4, 12.2) }).texture; stage.renderer.toneMapping = THREE.ACESFilmicToneMapping; diver.visible = rig.visible = true; U.uEnvLum.value = Math.max(0.05, lum(9.8, 3.4, 12.2)); pm.dispose(); blank.dispose(); world.sun.shadow.needsUpdate = true;
  mark('env'); menu(); fade = 0; idle(); draw(1 / 60); mark('menu'); canvas.addEventListener('webglcontextrestored', () => location.reload());
  window.__debug = { S, pl, weight, gates, stage, world, gv: view, fx, dev, U, get mode() { return mode; }, marks, built: Math.round(performance.now() - T), play() { manual = true; play(); fade = 0; style0(); }, pause, menu() { manual = true; menu(); fade = 0; }, resume, finish, live() { manual = false; detached = null; },
    step(n = 1) { manual = true; for (let i = 0; i < n; i++) { stage.time += 1 / 60; if (mode === 'play') tick(1 / 60); else if (mode === 'menu') idle(); fx.update(1 / 60, stage.time, S, stage.camera.position, 700); } }, render(n = 1) { manual = true; for (let i = 0; i < n; i++) draw(1 / 60); return view.renders; },
    view(p, t, fov = 60) { detached = true; const c = stage.camera; c.position.set(...p); c.up.set(0, 1, 0); c.lookAt(...t); c.fov = fov; c.updateProjectionMatrix(); }, eye() { detached = null; stage.camera.fov = 0; }, at(x, y, z, tx, ty, tz) { pl.p.set(x, y + 0.91, z); pl.v.set(0, 0, 0); pl.shift.set(0, 0, 0); look(tx, ty, tz); }, look, fire, use, press(x, z) { cmd.x = x; cmd.z = z; }, warp: spawn, landings,
    solve(n, o = {}) { runningBot = true; const r = runBot(SOLUTION[n], o); runningBot = false; return { room: n, ...r, falls: S.falls, done: S.done }; }, solveAll(o) { const out = []; for (const n of chambers) { const r = this.solve(n, o); out.push([n, r.ok, r.time ?? r.why]); if (!r.ok) break; } return { out, done: S.done, time: +S.t.toFixed(1), gates: S.gatesPlaced, falls: S.falls }; }, runBot, SOLUTION, cmd, sim: { step: simStep, eye, viewQuat } };
  setTimeout(() => { last = performance.now(); requestAnimationFrame(frame); }, 350);
}
void SUN; void tmpM; void one;
boot().catch((e) => { console.error(e); Arcade.fail('This device could not start the 3D view.'); });
