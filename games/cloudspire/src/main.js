// Cloudspire: carry the bell to the tower. Loop, rules, cameras, input and interface.
import { THREE, Stage, clamp, mix, smooth } from '../../../arcade/gfx/kit.js';
import { bend } from './air.js';
import { Heavens } from './sky.js';
import { materials, wind } from './materials.js';
import { World, TOWER, LAP, SEG } from './world.js';
import { Runner } from './runner.js';
import { Hunter } from './hunter.js';
import { Course, LANE } from './course.js';
import { FX, GapCloud } from './fx.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), fmt = (n) => Math.floor(n).toLocaleString('en-US');
const touch = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches, KEY = 'cloudspire.best', MENU_S = 101;
let best = 0; try { best = Math.floor(+JSON.parse(localStorage.getItem(KEY)) || 0); } catch (e) { /* private mode */ }
const canvas = $('gl'), sound = new Sound(); let stage, sky, world, runner, hunter, course, fx, cloud, mode = 'load', G = null, T = 0, manual = false;
const cam = { p: V(), l: V(), fov: 58, shake: 0 }, H = { x: 5, y: 0, z: 0, leap: 0, on: 0, claw: 0, look: 0 };

function fresh(from = 0, keep) {
  G = { s: from, x: 0, lane: 0, y: 0, vy: 0, air: false, low: 0, speed: 10, want: null, wantT: 0, hunt: 0, trip: 0, tripT: 9, score: keep ? G.score : 0, bells: keep ? G.bells : 0, laps: keep ? G.laps : 0, t: 0, over: 0, how: '', coyote: 0, stepN: runner.step, lean: 0, intro: from || still ? 0 : 2.1, seen: {}, tMode: 0, streakT: 0, won: 0, from };
  course.reset(from); course.extend(from + 200, G.speed); Object.assign(H, { x: 0.3, y: 0, z: -from + 17, leap: 0, on: from ? 0 : 1, look: 0 }); runner.settle(state(0)); cam.cut = true;
}
const state = () => ({ mode: G.over && G.how === 'fall' ? 'fall' : G.won > 1.1 ? 'idle' : G.air ? 'air' : G.low > 0 ? 'slide' : 'run', x: G.x, y: G.y, z: -G.s, speed: G.speed, lean: G.lean, trip: G.trip, vy: G.vy });

// ---- interface ----
const ui = {}; function set(id, v) { if (ui[id] !== v) { ui[id] = v; $(id).textContent = v; } } function css(id, k, v) { const q = id + k; if (ui[q] !== v) { ui[q] = v; $(id).style.setProperty(k, v); } }
let sayT = 0; function say(a, b = '', s = 2.4) { $('sayA').textContent = a; $('sayB').textContent = b; $('say').classList.add('on'); sayT = s; }
function show(m) { mode = m; document.body.dataset.mode = m; for (const id of ['menu', 'pause', 'end']) $(id).inert = m !== id; }
function hud() {
  set('score', fmt(G.score)); set('bells', String(G.bells)); const l = G.s % LAP, k = clamp((l > TOWER + 14 ? l - LAP : l) / TOWER, 0, 1), left = Math.max(0, Math.ceil((l > TOWER + 14 ? LAP + TOWER - l : TOWER - l)));
  css('road', '--k', k.toFixed(4)); css('road', '--h', Math.max(0, k - 0.02 - (1 - G.hunt) * 0.20).toFixed(4)); set('left', left + ' m'); const near = G.hunt > 0.15; if (ui.near !== near) { ui.near = near; $('road').classList.toggle('near', near); } css('dread', 'opacity', (G.hunt * 0.85).toFixed(2));
}
const HINT = { block: ['Change lane', touch ? 'Swipe left or right' : 'Left and right arrows, or A and D'], jump: ['Jump', touch ? 'Swipe up' : 'Up arrow, W or Space'], gap: ['Jump the break', touch ? 'Swipe up' : 'Up arrow, W or Space'], slide: ['Slide under', touch ? 'Swipe down' : 'Down arrow or S'] };

// ---- rules ----
function act(a) {
  if (mode !== 'play' || G.over || G.won) return;
  if (a === 'left' || a === 'right') { const d = a === 'left' ? -1 : 1, n = clamp(G.lane + d, -1, 1); if (n !== G.lane) { G.from2 = G.lane; G.lane = n; sound.lane(d); } }
  else if (a === 'up') { if (!G.air || G.coyote > 0) jump(); else { G.want = 'up'; G.wantT = 0.16; } }
  else if (a === 'down') { if (G.air) { G.vy = Math.min(G.vy, -11); G.want = 'down'; G.wantT = 0.4; } else slide(); }
}
function jump() { const time = mix(0.74, 0.62, clamp((G.speed - 10) / 9)); G.g = 8 * 1.32 / (time * time); G.vy = G.g * time / 2; G.air = true; G.low = 0; G.coyote = 0; runner.lead = runner.phase % 1 > 0.5 ? 1 : 0; sound.jump(); fx.puff(G.x, 0, -G.s, 4, 0.22, 0.7, 0.22); }
function slide() { G.low = 0.72; sound.slide(); }
function stumble(r) {
  r.hit = true; cam.shake = Math.max(cam.shake, 0.16); sound.hit(); fx.puff(G.x, 0.5, -G.s - 0.4, 12, 0.4, 2.2, 0.36);
  if (r.kind === 'jump') { G.vy = Math.max(G.vy, 4.4); G.g = 21; G.air = true; G.low = 0; G.y = Math.max(G.y, 0.3); } else if (r.kind === 'slide') { G.low = 0.62; } else { const f = [...r.free].sort((a, b) => Math.abs(a - G.x / LANE) - Math.abs(b - G.x / LANE)); G.lane = f[0]; G.x += Math.sign(G.lane * LANE - G.x) * 0.5; }
  G.trip = 1; G.tripT = 0; G.speed *= 0.84; sound.n = 0; if (G.hunt > 0.15) { caught(); return; } G.hunt = 1; H.on = 1; if (H.z < -G.s + 7) H.z = -G.s + 9; sound.howl(0.4, 0.5); say('It is beside you', 'Keep your feet until it falls back', 2.6);
}
function caught() { G.over = 0.001; G.how = 'caught'; H.lx = H.x; H.ly = H.y; H.lz = H.z + G.s; sound.howl(0.55, 0); $('say').classList.remove('on'); }
// Off the edge: gravity takes over, and the run-up dies away before the far side of the break (2.95 m into its tile).
function fell(gap) { G.over = 0.001; G.how = 'fall'; G.air = true; G.low = 0; G.g = 24; G.vy = -1.5; G.lane = G.x / LANE; G.pit = gap.s; G.brake = G.speed / Math.max(0.05, gap.s + 0.95 - G.s); for (const b of course.bells) if (Math.abs(b.s - gap.s) < 5) b.on = false; sound.fall(); $('say').classList.remove('on'); }
function ring() {
  const first = G.laps === 0 && !G.from; G.laps++; G.score += 500; world.ring = 1; for (let i = 0; i < (first ? 4 : 2); i++) setTimeout(() => sound.great(), i * 2900); G.hunt = 0;
  if (first) { G.won = 0.001; $('say').classList.remove('on'); } else say('The great bell answers', 'Lap ' + (G.laps + 1) + ', faster', 3);
}
function finish() {
  const s = Math.floor(G.score), rec = s > best; if (rec) { best = s; try { localStorage.setItem(KEY, String(best)); } catch (e) { /* private mode */ } }
  $('endT').textContent = G.won ? 'The bell is home' : G.how === 'fall' ? 'Into the clouds' : 'The Hollow has you'; $('endP').textContent = G.won ? 'It rings out over the valley and the thing behind you comes apart like smoke. The road goes on, if you want it.' : G.laps ? 'The great bell rang ' + G.laps + (G.laps > 1 ? ' times' : ' time') + ' before you were taken.' : 'You were ' + Math.max(1, Math.ceil(TOWER - G.s)) + ' m from the tower.';
  $('stats').innerHTML = [['Score', fmt(s)], [rec ? 'New best' : 'Best', fmt(best)], ['Distance', fmt(G.s) + ' m'], ['Bells', fmt(G.bells)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); $('on').hidden = !G.won; $('again').className = G.won ? '' : 'go'; show('end'); $(G.won ? 'on' : 'again').focus({ preventScroll: true });
}

function tick(dt) {
  T += dt; G.t += dt; const pre = G.s; if (G.intro > 0) G.intro -= dt;
  const slow = G.over ? (G.how === 'fall' ? 0.55 : Math.max(0.12, 1 - G.over * 0.9)) : 1, d = dt * slow, top = 10 + Math.min(5, G.s / 125) + Math.min(4, G.laps * 1.2);
  if (G.won) { G.won += dt; G.speed = Math.max(0, G.speed - dt * 11); } else if (G.over && G.how === 'fall') G.speed *= Math.exp(-d * G.brake); else if (!G.over) G.speed += (top - G.speed) * (1 - Math.exp(-dt * 0.9)); G.s += (G.over && G.how === 'caught' ? G.speed * Math.max(0, 1 - G.over * 1.6) : G.speed) * d;
  const tx = G.lane * LANE, vx = (tx - G.x) * (1 - Math.exp(-d * 11)); G.x += vx; G.lean = clamp((tx - G.x) * 0.62, -0.8, 0.8); G.tripT += d; G.trip = G.over ? (G.how === 'caught' ? 1 : 0) : G.tripT < 0.7 ? smooth(0.7, 0.25, G.tripT) : 0;
  if (G.air) { G.vy -= G.g * d; G.y += G.vy * d; if (G.y <= 0 && G.vy < 0 && !(G.over && G.how === 'fall')) { G.y = 0; G.air = false; G.vy = 0; sound.land(); fx.puff(G.x, 0, -G.s, 7, 0.28, 1.3, 0.3); if (G.want === 'down' && G.wantT > 0) slide(); else if (G.want === 'up' && G.wantT > 0) jump(); G.want = null; } }
  G.wantT -= d; if (G.low > 0) { G.low -= d; if (Math.random() < 0.5) fx.puff(G.x, 0, -G.s - 0.3, 1, 0.24, 0.8, 0.24); if (G.low <= 0) G.low = 0; }
  if (runner.step !== G.stepN) { G.stepN = runner.step; if (!G.air && !G.low) { sound.step(runner.step & 1 ? 1 : -1); const f = runner.feet[runner.step & 1]; fx.puff(f.x, 0, f.z, 1, 0.2, 0.4, 0.2); } }
  // hits
  if (!G.over && !G.won) {
    const r = course.test(pre, G.s, G.x, G.y, G.low > 0); if (r) { if (r.kind === 'gap') { if (!G.air) fell(r); } else stumble(r); }
    for (const b of course.bells) { if (b.s > G.s + 1) break; if (b.on && Math.abs(b.s - G.s) < 0.75 && Math.abs(b.x - G.x) < 0.95 && Math.abs(b.y - 0.95 - G.y) < 1.05) { b.on = false; G.bells++; G.score += 25; G.hunt = Math.max(0, G.hunt - 0.035); G.streakT = 0; sound.pick(); fx.chime(b.x, b.y, -b.s, 8, G.speed); } }
    G.streakT += dt; if (G.streakT > 1.6) sound.n = 0; G.score += (G.s - pre); G.hunt = Math.max(0, G.hunt - dt / 9.5);
    const lap = (G.s - TOWER - 9) / LAP; if (Math.floor(lap) > Math.floor((pre - TOWER - 9) / LAP)) ring();
    if (G.s < 145) for (const o of course.rows) if (o.s > G.s) { if (!G.seen[o.kind] && o.s - G.s < 17 && G.intro <= 0) { G.seen[o.kind] = 1; say(...HINT[o.kind], 1.7); } break; }
    if (G.laps === 0 && !G.seen.tower && G.s > TOWER - 130 && !G.from) { G.seen.tower = 1; say('The bell tower', '130 m', 2.2); }
  }
  if (G.over > 0.4 && G.how === 'caught') { course.rows = course.rows.filter((r) => r.s < G.s || r.s > G.s + 9); course.bells = course.bells.filter((b) => b.s < G.s - 1 || b.s > G.s + 9); }
  course.trim(G.s - 12); course.extend(G.s + 210, G.speed); hunt(dt, d); runner.update(d, state()); sound.live(G.speed, G.over ? 0 : G.hunt);
  sayT -= dt; if (sayT <= 0) $('say').classList.remove('on'); hud(); chase(dt);
  if (G.over) { G.over += dt; if (G.over > (G.how === 'fall' ? 1.7 : 2.1) && mode === 'play') finish(); } if (G.won > 5.6 && mode === 'play') finish();
}
function hunt(dt, d) {
  const tall = stage.w < stage.h, z = -G.s; if (G.over && G.how === 'caught') { const k = smooth(0, 0.75, G.over); H.leap = 0.9 * smooth(0, 0.3, G.over) - 0.35 * smooth(0.5, 1, G.over); H.x = mix(H.lx, G.x + 0.25, k); H.z = z + mix(H.lz, 0.95, k); H.y = mix(H.ly, 0.12, k) + Math.sin(k * Math.PI) * 1.1; H.yaw = mix(0, 0.2, k); H.on = 1; }
  else {
    const vis = G.hunt > 0.12, intro = G.intro > 0 || (G.s < 40 && !G.from); let tx = 4.62, ty = 0.72, tz = z + (vis ? (tall ? -4.6 : -1.5) + (1 - G.hunt) * 3.4 : 11); const i = Math.floor(((-H.z) % SEG + SEG) % SEG), kind = world.kind(Math.floor(-H.z / SEG)); if (kind === 'gate' && i > 12 && i < 33) { tx = 6.9; ty = 1.2; } if (kind === 'cloister') tx = 5.2;
    if (intro && !vis) { tx = 0.4; ty = 0; tz = z + 7.5 + G.t * 1.6; } if (G.won) { tz = -TOWER + 9; tx = 0.3; ty = 0; }
    const r = vis ? 2.4 : 1.4; H.x += (tx - H.x) * (1 - Math.exp(-dt * 3)); H.y += (ty - H.y) * (1 - Math.exp(-dt * 4)); H.z += (tz - H.z) * (1 - Math.exp(-dt * r)) - G.speed * d * (G.won ? 0 : Math.exp(-dt * r)); H.leap *= Math.exp(-dt * 6); H.yaw = 0; if (!vis && !intro && !G.won && H.z > z + 8) H.on = 0;
  }
  const show2 = H.on && !(G.won > 2.4); hunter.root.visible = !!show2; if (!show2) return;
  if (G.won > 0.6 && !H.burst) { H.burst = 1; hunter.skull(H.v ||= V()); for (let i = 0; i < 70; i++) { fx.dust.add(H.v.x + (Math.random() - 0.5), Math.random() * 2.2, H.v.z + Math.random() * 2, (Math.random() - 0.5) * 3, Math.random() * 2.4, (Math.random() - 0.2) * 3, [0.05, 0.045, 0.055], 0.7, 0.7, 1.4 + Math.random(), { grow: 2.4 }); } sound.howl(0.3); H.on = 0; hunter.root.visible = false; return; } if (!G.won) H.burst = 0;
  const look = clamp(Math.atan2(H.x - G.x, 3) * 1.0, -1, 1); hunter.update(G.over ? d * 1.4 : dt, { x: H.x, y: H.y, z: H.z, speed: G.won ? 4 : G.speed, look: G.hunt > 0.1 && !G.over ? look : 0, snarl: G.over ? 1 : 0.3 + 0.4 * Math.max(0, Math.sin(T * 1.9)), leap: H.leap, yaw: H.yaw, face: G.over ? smooth(0.2, 0.7, G.over) : 0 });
  const st = Math.floor(hunter.ph * 2); if (st !== H.claw) { H.claw = st; if (H.z < z + 12) { sound.claw(clamp((H.x - G.x) / 5, -0.8, 0.8)); fx.puff(H.x - 0.2, H.y, H.z - 0.6, 4, 0.3, 1.2, 0.3); } }
}

// ---- cameras (track space, then bent with the road) ----
const cp = V(), cl = V();
function aim(p, l, fov, k = 1) {
  if (cam.cut) { k = 1; cam.cut = false; } cam.p.lerp(p, k); cam.l.lerp(l, k); cam.fov += (fov - cam.fov) * k; const c = stage.camera; c.position.copy(cam.p); bend(c.position); const t = bend(cp.copy(cam.l)); c.up.set(cam.roll || 0, 1, 0); c.lookAt(t);
  if (cam.shake > 0.002) { const q = cam.shake * (still ? 0.2 : 1); c.rotateX(Math.sin(T * 71) * q * 0.06); c.rotateY(Math.sin(T * 83 + 1) * q * 0.05); } if (Math.abs(c.fov - cam.fov) > 0.01) { c.fov = cam.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
}
function chase(dt) {
  const tall = stage.w / stage.h < 0.8, z = -G.s; cam.shake *= Math.exp(-dt * 6); const D = tall ? 6.3 : 5.1, Hh = tall ? 3.55 : 2.75, F = (tall ? 70 : 56) + (G.speed - 10) * 0.8; cam.x = cam.cut ? G.x : cam.x + (G.x - cam.x) * (1 - Math.exp(-dt * 8)); cam.y = cam.cut ? 0 : cam.y + (Math.max(0, G.y) - cam.y) * (1 - Math.exp(-dt * 7)); cam.roll = still ? 0 : -G.lean * 0.02;
  const p = V(cam.x * 0.74, Hh + cam.y * 0.28, z + D), l = V(cam.x * 0.80, (tall ? 1.35 : 0.95) + cam.y * 0.32, z - (tall ? 8.5 : 6.5)); let f = F;
  if (G.intro > 0) { const k = smooth(1.35, 0.0, G.intro), a = k * Math.PI, r = mix(3.4, D, k); p.set(mix(-1.1, cam.x * 0.74, k) - Math.sin(a) * 2.2, mix(1.25, Hh, k), z - Math.cos(a) * r); l.set(mix(0.25, cam.x * 0.8, k), mix(1.25, 0.95, k), mix(z + 1.5, z - 6.5, k * k)); f = mix(tall ? 62 : 46, F, k); cam.cut = true; }
  if (G.over && G.how === 'caught') { const k = smooth(0, 0.8, G.over); p.lerp(V(G.x - 1.4, 0.8, z - 4.6), k); l.lerp(V(G.x + (tall ? 0.2 : 1.15), tall ? 1.5 : 1.75, z + 0.7), k); f = mix(F, tall ? 62 : 48, k); aim(p, l, f, 1 - Math.exp(-dt * 7)); return; }
  if (G.over) { const k = smooth(0, 0.7, G.over); p.lerp(V(G.x * 0.7, tall ? 4.3 : 3.7, -G.pit + 3.1), k); l.lerp(V(G.x, Math.max(-3.2, G.y), z), smooth(0, 0.35, G.over)); if (G.y < -1.6 && !G.splash) { G.splash = true; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; fx.dust.add(G.x + Math.cos(a) * 0.3, -1.4, z + Math.sin(a) * 0.25, Math.cos(a) * 1.7, 0.7 + Math.random() * 0.8, Math.sin(a) * 1.1, [0.95, 0.84, 0.77], 0.5, 0.9, 1.1, { grow: 1.6 }); } } aim(p, l, F, 1 - Math.exp(-dt * 9)); return; }
  if (G.won) { const k = smooth(0, 1.6, G.won), q = still ? (G.won > 2 ? 1 : 0) : smooth(1.7, 4.6, G.won), tz = -TOWER; p.lerp(V(-2.5, 0.8, z - 5.4), k); l.lerp(V(0.5, 2.6, z + 5), k); p.lerp(V(-9, 26, tz - 27), q); l.lerp(V(tall ? -0.5 : 6.5, tall ? 26 : 31.5, tz), q); f = mix(F, mix(64, tall ? 74 : 56, q), k); aim(p, l, f, still ? 1 : 1 - Math.exp(-dt * 6)); return; }
  aim(p, l, f, 1);
}
const idleState = { mode: 'idle', x: 1.15, y: 0, z: -MENU_S, speed: 0, lean: 0, trip: 0, vy: 0, wx: -2.2, wz: 1.2 };
function idle(dt) { T += dt; runner.update(dt, idleState); const tall = stage.w / stage.h < 0.8, k = still ? 0 : Math.sin(T * 0.11), z = -MENU_S; cam.roll = 0; cam.shake = 0; cam.cut = true; hunter.root.visible = false; if (tall) aim(V(2.1 + k * 0.12, 1.5, z + 4.0), V(0.2, 0.9, z - 2.5), 62); else aim(V(1.95 + k * 0.15, 1.42, z + 3.3), V(-1.15 + k * 0.08, 2.15, z - 3.2), 52); }
function draw(dt) {
  const c = stage.camera, s = G && mode !== 'menu' ? G.s : MENU_S; wind.uT.value = T; const back = G && mode !== 'menu' && (G.intro > 0 || G.over || G.won) ? 42 : 0; world.reach = stage.tier > 1 ? 5 : 4; world.update(dt, T, s, Math.min(s, -cam.p.z) - back); course.draw(T, s); cloud.update(T, s, course.rows); fx.update(dt, stage.h * stage.renderer.getPixelRatio(), c, -s, course.fires, still); sky.update(T, back ? -s + 14 : -s); stage.render(dt);
}
let last = 0, acc = 0;
function frame(now) { requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016), dt = Math.min(0.05, raw); last = now; if (document.hidden || manual) return; if (mode === 'play') tick(dt); else if (mode === 'menu') idle(dt); else { acc += raw; if (acc < 0.2) return; acc = 0; } draw(mode === 'play' || mode === 'menu' ? dt : 0); }

// ---- input ----
const CODE = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
function play() { sound.start(); fresh(0); show('play'); canvas.focus({ preventScroll: true }); sound.howl(0.42); }
function onward() { sound.start(); const g = G; fresh(TOWER + 14, true); void g; show('play'); canvas.focus({ preventScroll: true }); say('The endless road', 'Faster every time the bell rings', 2.6); }
function pause() { if (mode !== 'play' || G.over || G.won) return; show('pause'); if (sound.c) sound.c.suspend(); $('resume').focus({ preventScroll: true }); }
function resume() { sound.start(); show('play'); canvas.focus({ preventScroll: true }); }
function menu() { if (sound.c) sound.c.suspend(); G = null; course.reset(); course.rows.length = 0; world.dirty = true; runner.settle(idleState); show('menu'); $('best').textContent = best ? 'Best ' + fmt(best) : ''; $('start').focus({ preventScroll: true }); }
function mute() { sound.setMuted(!sound.muted); label(); } function label() { for (const b of document.querySelectorAll('[data-mute]')) { b.textContent = sound.muted ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); } }
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') { e.preventDefault(); pause(); } else if (mode === 'pause' && !e.repeat) resume(); return; } if (e.code === 'KeyM' && !e.repeat) mute(); const a = CODE[e.code]; if (mode !== 'play' || !a) return; e.preventDefault(); if (!e.repeat) act(a); });
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause());
let sw = null; canvas.addEventListener('pointerdown', (e) => { if (mode === 'play') sw = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
addEventListener('pointermove', (e) => { if (!sw || e.pointerId !== sw.id) return; const x = e.clientX - sw.x, y = e.clientY - sw.y; if (Math.max(Math.abs(x), Math.abs(y)) < 26) return; act(Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down'); sw = null; }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { sw = null; });

// autopilot used by the test harness
function pilot() { if (G.over || G.won) return; for (const r of course.rows) { const d = r.s - G.s; if (d < -r.half || r.hit) continue; if (r.kind === 'block') { if (d < 13 && !r.free.includes(G.lane)) act(r.free.sort((a, b) => Math.abs(a - G.lane) - Math.abs(b - G.lane))[0] < G.lane ? 'left' : 'right'); } else { if (d < 11 && G.lane !== r.lane && !G.air && d > 5) act(r.lane < G.lane ? 'left' : 'right'); if (r.kind === 'slide') { if (d < 3.4 && G.low <= 0 && !G.air) act('down'); } else if (d < G.speed * 0.33 && d > 0 && !G.air) act('up'); } break; } }
async function boot() {
  const t0 = performance.now(), wait = () => Arcade.paint(); await wait();
  stage = new Stage(canvas, { fov: 56, near: 0.12, far: 6000, exposure: 1.02, aoRadius: 0.6, aoIntensity: 0.95, bloom: { strength: 0.24, radius: 0.6, threshold: 1.35 }, lens: { vignette: 0.26, grain: 0.02, fringe: 0.0009, contrast: 1.06, saturation: 1.05 }, onLost: () => { show('load'); Arcade.fail('The graphics context was lost.'); } });
  sky = new Heavens(stage); const M = materials(); $('loadT').textContent = 'Laying the causeway'; await wait(); world = new World(stage, M); $('loadT').textContent = 'Waking the runner'; await wait(); runner = new Runner(stage.scene); hunter = new Hunter(stage.scene); course = new Course(stage.scene, M, world); fx = new FX(stage.scene); cloud = new GapCloud(stage.scene, sky.u.tB);
  const built = performance.now() - t0; const fit = () => stage.resize(innerWidth, innerHeight); addEventListener('resize', () => { fit(); cam.cut = true; }); fit(); if (touch) document.body.classList.add('touch'); label();
  $('start').onclick = $('again').onclick = $('restart').onclick = play; $('on').onclick = onward; $('resume').onclick = resume; $('quit').onclick = $('toMenu').onclick = menu; $('tPause').onclick = pause; for (const b of document.querySelectorAll('[data-mute]')) b.onclick = mute;
  menu(); show('load'); idle(0); await stage.warm(); hunter.root.visible = true; for (const k in course.sets) for (const m of course.sets[k]) { m.count = 1; m.visible = true; } draw(0.016); show('menu'); requestAnimationFrame(frame);
  window.__debug = { built, stage, world, runner, hunter, course, fx, sound, cam, H, THREE, act, pilot, menu, play, pause, resume, onward, stumble, caught, get G() { return G; }, get mode() { return mode; }, manual(v) { manual = v; },
    step(n = 1, bot = false) { manual = true; for (let i = 0; i < n; i++) { if (mode === 'play') { if (bot) pilot(); tick(1 / 60); } else if (mode === 'menu') idle(1 / 60); } }, render() { draw(1 / 60); }, view(p, l, fov = 50) { cam.roll = 0; cam.cut = true; aim(V(...p), V(...l), fov); draw(1 / 60); } };
}
boot().catch((e) => { console.error(e); Arcade.fail('This game needs WebGL 2. Try a recent browser with hardware acceleration on.'); });
