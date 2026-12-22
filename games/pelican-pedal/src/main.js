// Pelican Pedal: three laps of a wet pier, thirty fish, one bicycle. Loop, picture, camera, input and interface.
import { THREE, V, TAU, clamp, mix, smooth, damp, collector } from './lib.js';
import { Stage, Batch } from '../../../arcade/gfx/kit.js';
import { buildSky, buildSea, seaHeight } from './sky.js';
import { buildDeck } from './deck.js';
import { Bike, G as BG } from './bike.js';
import { Pelican } from './pelican.js';
import { materials } from './materials.js';
import { Gulls } from './gulls.js';
import { buildWorld } from './world.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';
import * as P from './props.js';
import { Game, at, LEN, HALF, KIOSK_S, LAPS, TARGET, CAP, TIP_MAX, BILL } from './game.js';

const $ = (id) => document.getElementById(id), touch = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches, KEY = 'pelican-pedal-round';
const canvas = $('gl'), sound = new Sound(), inp = { x: 0, go: 0, slow: 0, hold: 0 }, keys = {}, tb = {};
let stage, sky, sea, deck, M, gulls, world, bike, pel, fx, game, mode = 'load', clock = 40, last = 0, manual = false, shake = 0, best = window.Arcade.best(KEY), rideNo = 1, sayT = 0;
const q = {}, q2 = {}, mm = new THREE.Matrix4(), mq = new THREE.Quaternion(), me = new THREE.Euler(0, 0, 0, 'YXZ'), mp = V(), ms = V(), cam = { p: V(), l: V(), fov: 50, init: false };

// ---- interface ----
const seen = {}; const set = (id, v) => { if (seen[id] !== v) { seen[id] = v; $(id).textContent = v; } }, css = (id, k, v) => { if (seen[id + k] !== v) { seen[id + k] = v; $(id).style.setProperty(k, v); } };
function say(a, b = '', s = 2.2) { $('sayA').textContent = a; $('sayB').textContent = b; $('say').classList.add('on'); sayT = s; }
function show(m) { mode = m; document.body.dataset.mode = m; for (const id of ['menu', 'pause', 'end']) $(id).inert = m !== id; if (m !== 'play') { for (const k in keys) keys[k] = 0; for (const k in tb) tb[k] = 0; for (const b of document.querySelectorAll('.tb')) b.classList.remove('on'); $('say').classList.remove('on'); } const f = { menu: 'start', pause: 'resume', end: 'again' }[m]; if (f && !touch) $(f).focus({ preventScroll: true }); else if (m === 'play') canvas.focus({ preventScroll: true }); }
function hud() {
  const g = game; set('ice', String(g.ice)); css('barI', '--k', clamp(g.ice / TARGET).toFixed(3)); css('barP', '--k', clamp((g.ice + g.pouch) / TARGET).toFixed(3)); set('lap', 'Lap ' + Math.min(LAPS, g.lap + 1) + ' of ' + LAPS); set('score', g.score.toLocaleString('en-US'));
  set('count', g.pouch >= CAP ? 'Full, ' + CAP + ' fish' : g.pouch ? g.pouch + ' fish' : 'Empty'); css('pin', '--x', (clamp(g.tip / TIP_MAX, -1, 1) * ($('gauge').clientWidth / 2 - 4)).toFixed(1) + 'px');
  if (seen.falls !== g.left) { seen.falls = g.left; [...$('falls').children].forEach((e, i) => e.classList.toggle('off', i >= g.left)); $('falls').setAttribute('aria-label', g.left + ' falls left'); }
}
function muteLabels() { for (const b of document.querySelectorAll('[data-mute]')) { b.textContent = sound.muted ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); } }
function results() {
  const g = game, rec = g.score > best; if (rec) { best = g.score; window.Arcade.saveBest(best, KEY); } const short = TARGET - g.ice;
  $('endT').textContent = g.win ? 'Order filled' : g.why === 'falls' ? 'Third fall' : 'Not enough fish'; $('endP').textContent = g.win ? (g.left === 3 ? g.ice + ' fish in the ice and not one feather out of place.' : g.ice + ' fish in the ice. The kiosk opens on time.') : g.why === 'falls' ? 'The bicycle needs a rest. ' + g.ice + ' of ' + TARGET + ' fish made it to the kiosk.' : 'The kiosk was ' + short + (short === 1 ? ' fish' : ' fish') + ' short. Riding with a fuller pouch pays more.';
  $('stats').innerHTML = [['Score', g.score.toLocaleString('en-US')], [rec ? 'New best' : 'Best', best.toLocaleString('en-US')], ['Best delivery', g.best + ' fish'], ['Caught', g.caught], ['Falls', g.falls], ['Time', Math.floor(g.t / 60) + ':' + String(Math.floor(g.t % 60)).padStart(2, '0')]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); show('end'); bestLine();
}
const bestLine = () => { $('best').textContent = best ? 'Best score ' + best.toLocaleString('en-US') : ''; };
function play() { sound.start(); game.reset(rideNo++); cam.init = false; seedGulls(); world.order(0, TARGET); show('play'); say('Lap 1', 'Catch fish, then ride past the kiosk to deliver', 3.4); }
function pause() { if (mode !== 'play' || game.over) return; $('pauseP').textContent = game.ice + ' of ' + TARGET + ' fish delivered, ' + (game.pouch ? game.pouch + ' in the pouch.' : 'pouch empty.'); show('pause'); sound.hush(true); }
function resume() { sound.hush(false); sound.start(); show('play'); last = 0; }
function menu() { sound.hush(false); game.reset(); game.things = []; game.fish = []; cam.init = false; seedGulls(); world.order(0, TARGET); show('menu'); bestLine(); }

// ---- what happened ----
const deckGulls = new Map(); function seedGulls() { gulls.perch = gulls.perch.filter((g) => g.kind !== 'deck'); deckGulls.clear(); fx.f.length = 0; }
const birdAt = (dy = 1.1, ds = 0) => { at(game.s + ds, game.lat, q); return V(q.x, dy + game.y, q.z); };
function on(n, d) {
  const live = mode === 'play'; if (!live) return;
  if (n === 'catch') { sound.catch(game.streak, d.gold); pel.gulp(); const p = pel.mouth; fx.splash(p.x, p.y - 0.05, p.z, 0.45, q2.tx * game.v * 0.7, q2.tz * game.v * 0.7); if (d.gold) say('Gold bream', 'Worth three', 1.3); }
  else if (n === 'hop' || n === 'flap') { sound.flap(); if (n === 'hop') { const p = birdAt(0.05); fx.splash(p.x, p.y, p.z, 0.5); } } else if (n === 'land') { sound.land(d); shake = Math.min(0.03, d * 0.006); const p = birdAt(0.03); fx.splash(p.x, p.y, p.z, 1); }
  else if (n === 'bell') { sound.bell(); bike.ring_bell(); } else if (n === 'scare') { const g = deckGulls.get(d); if (g) gulls.scare(g, g.x - birdAt().x, g.z - birdAt().z); sound.gull(0, 0.035); }
  else if (n === 'bump') { sound.bump(); shake = 0.05; fx.feathers(birdAt(1.0), 5); if (game.t < 60 && d.type === 'pot') say('Flap over the pots', touch ? '' : 'Space', 1.6); } else if (n === 'fall') { sound.fall(); shake = 0.09; fx.feathers(birdAt(0.7), 24); if (game.left) say(d.why === 'tip' ? 'Lost the balance' : 'Down he goes', d.why === 'tip' ? 'Steer towards the wobble' : game.left + (game.left === 1 ? ' fall left' : ' falls left'), 2); }
  else if (n === 'spill') spill(d); else if (n === 'kerb') { sound.land(0.5); } else if (n === 'full') say('Pouch full', 'Take it to the kiosk', 1.6); else if (n === 'leave' || n === 'enter') { at(d.s, d.x, q); fx.splash(q.x, -2.2, q.z, 1.2); sound.splash(0.05, clamp(d.side, -0.6, 0.6)); } else if (n === 'flop') sound.land(0.2);
  else if (n === 'wave') { at(d.s, HALF + 0.35, q); fx.burst(q.x, q.z, -q.rx, -q.rz); sound.wave(); } else if (n === 'soaked') { shake = 0.05; sound.squawk(); }
  else if (n === 'thief') { sound.gull(0, 0.09); say('Gull behind you', touch ? 'Ring the bell' : 'B rings the bell', 2.4); } else if (n === 'thief-off') sound.gull(0.5, 0.05); else if (n === 'stolen') { sound.squawk(); say('It took your fish', '', 1.4); }
  else if (n === 'deliver') { world.order(game.ice, TARGET); if (d.n) { sound.pour(d.n); pour(d.n); } if (!game.over && d.lap < LAPS) say(d.n ? d.n + ' fish delivered' : 'Nothing delivered', game.ice >= TARGET ? 'Order filled. The rest is extra.' : TARGET - game.ice + ' to go', 2.6); }
  else if (n === 'finish') { sound.end(d.win); if (d.win) say('Order filled', '', 2); }
}
// loose fish flying out of the pouch
const loose = []; function spill(n) { for (let i = 0; i < Math.min(n, 12); i++) { at(game.s, 0, q); const r = Math.random; loose.push({ p: pel.mouth.clone(), v: V(q.tx * game.v * 0.7 + (r() - 0.5) * 3, 1.4 + r() * 2.2, q.tz * game.v * 0.7 + (r() - 0.5) * 3), a: r() * 6, b: r() * 6, w: 4 + r() * 8, t: 5 }); } }
function pour(n) { const k = V(world.kx - 0.55, 1.4, 4.85); for (let i = 0; i < Math.min(n, 16); i++) { const r = Math.random, T = 0.75 + r() * 0.2, p = pel.mouth.clone(), e = k.clone().add(V((r() - 0.5) * 1.5, 0, (r() - 0.5) * 0.3)); loose.push({ p, v: V((e.x - p.x) / T, (e.y - p.y) / T + 4.9 * T, (e.z - p.z) / T), a: r() * 6, b: r() * 6, w: 7, t: 1.4, wait: i * 0.05, stop: 1.3 }); } }

// ---- drawing the game's things ----
let fishB, multi; function buildThings() {
  fishB = new Batch(P.fishGeo(), M.fish, 90); stage.scene.add(fishB); const one = (f) => { const c = collector(6); f(c); return c.geos().map(([m, g]) => { const b = new Batch(g, m, 26, { color: false }); stage.scene.add(b); return b; }); };
  multi = { pot: one((c) => P.pot(c, M)), crate: one((c) => { P.crateOf(c, M, 0.62, 0.42, 0.22, 0); c.base.makeTranslation(0.02, 0.23, 0.01); P.crateOf(c, M, 0.62, 0.42, 0.22, 15, P.C3(0xdde6df)); }), barrel: one((c) => P.barrel(c, M)) };
}
const gold = new THREE.Color(1.5, 0.95, 0.35), plain = new THREE.Color(1, 1, 1);
function drawThings(dt) {
  const g = game, t = clock; fishB.begin(); for (const k in multi) for (const b of multi[k]) b.begin();
  if (mode !== 'menu') {
    for (const f of g.fish) {
      if (f.st >= 3) continue; const gap = f.s - g.s; if (gap > 62) break; if (gap < -10) continue; const s = f.gold ? 2 : 1.6;
      if (f.st === 2) { at(f.from.s, f.from.x, q); mp.set(q.x, f.from.y, q.z).lerp(pel.mouth, smooth(0, 1, f.k)); me.set(1.2 * f.k, q.h + 1.4, 0); fishB.add(mm.compose(mp, mq.setFromEuler(me), ms.setScalar(s * (1 - f.k * 0.45))), f.gold ? gold : plain); continue; }
      if (f.kind === 'deck') { at(f.s, f.lat, q); const w = (t * 0.9 + f.ph) % 1.6, up = w < 0.34 ? Math.sin(w / 0.34 * Math.PI) : 0; me.set(up * 0.5 * Math.sin(f.ph * 7), f.ry + Math.sin(t * 9 + f.ph) * 0.12 * (up + 0.25) + Math.floor((t * 0.9 + f.ph) / 1.6) * 1.1, Math.PI / 2 * (1 - up * 0.4)); fishB.add(mm.compose(mp.set(q.x, 0.03 + up * 0.16, q.z), mq.setFromEuler(me), ms.setScalar(s)), f.gold ? gold : plain); continue; }
      if (f.st === 1) { at(f.s, f.x, q); const sg = -f.side; me.set(-Math.atan2(f.vy, 5.4), Math.atan2(q.rx * sg, q.rz * sg) + Math.sin(t * 34 + f.ph) * 0.16, Math.sin(t * 5 + f.ph) * 0.4); fishB.add(mm.compose(mp.set(q.x, f.y, q.z), mq.setFromEuler(me), ms.setScalar(s * 1.1)), f.gold ? gold : plain); }
    }
    for (const b of g.things) { const gap = b.s - g.s; if (gap > 66) break; if (b.type === 'gull') { if (!deckGulls.has(b)) { at(b.s, b.lat, q); deckGulls.set(b, gulls.sit(q.x, 0, q.z, b.ry, 'deck')); } continue; }
      if (b.hit) b.kt = (b.kt || 0) + dt; const k = b.hit ? 1 - Math.exp(-(b.kt || 0) * 5) : 0; at(b.s + k * 0.7, b.lat - (b.push || 0) * k * 0.55, q); const pt = b.type === 'pot'; me.set(0, q.h + (pt ? Math.PI / 2 : 0) + (b.k - 0.5) * 0.7 + k * 0.9, b.type === 'barrel' ? 0 : k * (b.push || 0) * 0.12); mm.compose(mp.set(q.x, k > 0 && k < 1 ? Math.sin(Math.min(1, b.kt * 3) * Math.PI) * 0.12 : 0, q.z), mq.setFromEuler(me), ms.setScalar(1)); for (const o of multi[b.type]) o.add(mm); }
  }
  for (let i = loose.length - 1; i >= 0; i--) { const f = loose[i]; if (f.wait > 0) { f.wait -= dt; f.p.copy(pel.mouth); continue; } f.t -= dt; if (f.t <= 0) { loose.splice(i, 1); continue; } f.v.y -= 9.8 * dt; f.p.addScaledVector(f.v, dt); if (f.stop && f.v.y < 0 && f.p.y < f.stop) { loose.splice(i, 1); continue; } if (!f.stop && f.p.y < 0.03) { f.p.y = 0.03; f.v.multiplyScalar(0.45); f.v.y = Math.abs(f.v.y) > 0.3 ? 1.1 * Math.random() : 0; f.b = Math.PI / 2; } f.a += f.w * dt * (f.p.y > 0.05 ? 1 : 0.1); me.set(f.a * 0.6, f.a, f.b); fishB.add(mm.compose(f.p, mq.setFromEuler(me), ms.setScalar(1.3 * Math.min(1, f.t * 3))), plain); }
  fishB.end(); for (const k in multi) for (const b of multi[k]) b.end();
}

// ---- bird and bicycle ----
const pedals = [0, 1].map(() => ({ p: V(), q: new THREE.Quaternion() })), grips = [V(), V()], S = { pedals, grips, open: [0, 0], flap: 0, lean: 0, steer: 0, gape: 0, lunge: null, load: 0, acc: V(), ruffle: 0.2, effort: 0.6, squint: 0 }, lunge = V();
function pose(dt) {
  const g = game, idle = mode === 'menu'; at(g.s, g.lat, q); Object.assign(q2, q); const fallK = g.down ? smooth(0, 0.42, g.down) * (g.over ? 1 : 1 - smooth(1.35, 1.9, g.down)) : 0, roll = g.lean + g.tip + fallK * 1.32 * g.downSide, hop = g.air ? clamp(g.vy * 0.05, -0.12, 0.2) : 0;
  bike.group.rotation.order = 'YXZ'; bike.group.position.set(q.x, g.y + fallK * 0.05, q.z); bike.group.rotation.set(-hop, q.h + Math.PI / 2 - g.head * 0.85, roll);
  const st = -(g.steer * 0.32 + g.tip * 0.55) + (g.curve || 0) * 0.9; bike.update(dt, { speed: g.v, pedaling: g.pedal && !g.down, steer: st + fallK * g.downSide * -0.5, wheelie: 0 });
  bike.group.updateMatrixWorld(true); for (let k = 0; k < 2; k++) { bike.pedalIn(pel.root, k, pedals[k].p, pedals[k].q); bike.gripIn(pel.root, k, grips[k]); }
  // wings: the low side opens first to catch a wobble; both beat for a hop
  const w = g.wob, fl = g.flap, beat = fl > 0 ? Math.sin((1 - fl) * Math.PI * 2.6) : 0, glide = g.air && !fl ? 0.9 : 0, bal = smooth(0.28, 0.85, w), hi = clamp(Math.max(fl > 0 ? 1 : 0, glide, fallK));
  S.open[0] = Math.max(hi, bal * (g.tip > 0 ? 1 : 0.55)); S.open[1] = Math.max(hi, bal * (g.tip < 0 ? 1 : 0.55)); S.flap = fl > 0 ? beat * 0.85 : glide ? 0.16 + Math.sin(clock * 9) * 0.05 : bal * Math.sin(clock * 15) * 0.3 + fallK * Math.sin(clock * 22) * 0.5;
  S.lean = roll * (1 - fallK); S.rootLean = roll * (1 - fallK * 0.6); S.steer = st * 0.8; S.gape = Math.max(g.gape, fallK * 0.6, fl > 0.6 ? 0.25 : 0); S.load = g.load; S.acc.copy(g.acc); S.crank = bike.crank; S.effort = g.down ? 0 : g.v > 7 ? 1 : 0.6; S.tuck = smooth(6.6, 8.6, g.v); S.crouch = 0; S.ruffle = g.v * 0.03; S.squint = fallK; S.nod = fallK * 0.5; S.lift = 0;
  if (g.lunge && !g.down) { const l = g.lunge; S.lunge = lunge.set(-l.dl, clamp(l.y, 0.4, 2.3) - BG.saddle.y, l.gap + BILL); } else S.lunge = null; S.look = idle ? (still ? -0.35 : -0.3 + Math.sin(clock * 0.35) * 0.35) : g.thief && !g.thief.gone ? Math.sin(clock * 6) * 0.25 : 0;
  pel.update(dt, S); pel.head.localToWorld(pel.mouth.set(0, -0.03, 0.2));
  if (!g.down && g.v > 3 && !g.air && Math.random() < g.v * 0.05) { const a = at(g.s - 0.42, g.lat, {}); fx.drop(a.x, 0.06, a.z, a.tx * g.v * 0.55 + (Math.random() - 0.5) * 0.6, 0.7 + Math.random() * 1.1, a.tz * g.v * 0.55 + (Math.random() - 0.5) * 0.6, 0.008 + Math.random() * 0.012, 0.45, 0, 0.005); }
  if (g.thief) { const h = g.thief, k = clamp(h.t / 2.7), a = at(g.s - mix(6, -0.3, smooth(0, 1, k)) + (h.gone ? (h.gone - 1) * 7 : 0), g.lat + h.side * mix(3, 0.25, k) + (h.gone ? h.side * (h.gone - 1) * 3 : 0), {}); gulls.extra = { x: a.x, y: mix(3.4, 1.9, smooth(0, 1, k)) + (h.gone ? (h.gone - 1) * 2.4 : 0), z: a.z, ry: a.h + Math.PI / 2 }; } else gulls.extra = null;
}

// ---- camera ----
const want = V(), look = V(), dir = V();
function camera(dt) {
  const c = stage.camera, g = game, tall = innerWidth / innerHeight < 0.8, wide = innerWidth / innerHeight; let fov, k = cam.init ? 1 - Math.exp(-dt * 7) : 1;
  if (mode === 'menu') {
    const a = still ? 0.62 : 0.62 + Math.sin(clock * 0.13) * 0.16, d = tall ? 4.6 : 3.7; at(g.s, g.lat, q); const fx0 = Math.cos(a) * d, side = -Math.sin(a) * d;
    want.set(q.x + q.tx * fx0 + q.rx * side, 1.42 + Math.sin(clock * 0.21) * 0.1 * (still ? 0 : 1), q.z + q.tz * fx0 + q.rz * side); look.set(q.x + q.tx * 0.12, 0.9, q.z + q.tz * 0.12); fov = tall ? 48 : 38; k = 1;
    // shift the lens so the bird stands clear of the sheet
    if (tall) c.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.27, innerWidth, innerHeight); else c.setViewOffset(innerWidth, innerHeight, -innerWidth * (innerWidth > 760 ? 0.19 : 0), 0, innerWidth, innerHeight);
  } else {
    if (tall && mode !== 'play') c.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.2, innerWidth, innerHeight); else if (c.view && c.view.enabled) c.clearViewOffset(); const back = tall ? 4.4 : 3.35, up = tall ? 2.45 : 2.0, off = tall ? -0.6 : -1.3; at(g.s - back, 0, q); const l = clamp(g.lat * 0.66 + off, -2.25, 2.25);
    want.set(q.x + q.rx * l, up + g.y * 0.35, q.z + q.rz * l); at(g.s + (tall ? 3.2 : 4.4), 0, q); look.set(q.x + q.rx * g.lat * 0.62, (tall ? 0.9 : 0.95) + g.y * 0.3, q.z + q.rz * g.lat * 0.62); fov = (tall ? 60 : wide > 2 ? 46 : 52) + smooth(6.3, 8.8, g.v) * (still ? 0 : 5);
  }
  if (!cam.init) { cam.p.copy(want); cam.l.copy(look); cam.fov = fov; cam.init = true; }
  // follow stiffly along the ride, softly across it
  cam.p.lerp(want, mode === 'menu' ? 1 : 1 - Math.exp(-dt * 26)); cam.l.lerp(look, mode === 'menu' ? 1 : 1 - Math.exp(-dt * 20)); cam.fov += (fov - cam.fov) * k; c.position.copy(cam.p); c.lookAt(cam.l); shake *= Math.exp(-dt * 7); if (shake > 0.001 && !still) { c.position.x += Math.sin(clock * 71) * shake; c.position.y += Math.sin(clock * 83) * shake; }
  if (Math.abs(c.fov - cam.fov) > 0.01) { c.fov = cam.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
}

// ---- one step of everything ----
function readKeys() { const L = keys.KeyA || keys.ArrowLeft || tb.tL, R = keys.KeyD || keys.ArrowRight || tb.tR; inp.x = (R ? 1 : 0) - (L ? 1 : 0); inp.go = keys.KeyW || keys.ArrowUp || tb.tGo; inp.slow = keys.KeyS || keys.ArrowDown; inp.hold = keys.Space || tb.tFlap; }
function tick(dt, bot) {
  clock += dt;
  if (mode === 'play') { if (!bot) readKeys(); game.step(dt, bot || inp); hud(); sayT -= dt; if (sayT <= 0) $('say').classList.remove('on'); if (game.over > (game.win ? 2.8 : 2.4)) results(); }
  else if (mode === 'menu') { const g = game; g.v = still ? 0 : damp(g.v, 3.0, 1.5, dt); g.s = still ? KIOSK_S + 3 : g.s + g.v * dt; g.lat = damp(g.lat, 0.5 + Math.sin(clock * 0.3) * 0.5, 1, dt); g.pedal = g.v > 0.5; at(g.s, 0, q); at(g.s + 1.2, 0, q2); const c = Math.atan2(Math.sin(q2.h - q.h), Math.cos(q2.h - q.h)) / 1.2; g.curve = damp(g.curve || 0, c, 4, dt); g.lean = -g.curve * 0.8; g.tip = Math.sin(clock * 1.3) * 0.025; g.wob = 0; g.pouch = 5; }
  pose(dt); sound.update(dt, mode === 'play' ? game.v : 0, !game.air && !game.down, game.pedal);
}
let lastDraw = 0;
function draw(dt, keep) {
  if (!keep) camera(dt); const c = stage.camera; sky.update(clock); sea.U.time.value = clock; world.update(clock); gulls.update(dt, clock); drawThings(dt); fx.update(dt, stage.h * stage.renderer.getPixelRatio());
  c.getWorldDirection(dir); dir.y = 0; dir.normalize(); const half = touch ? 13 : 17; sky.aim(mp.copy(c.position).addScaledVector(dir, half * 0.62).setY(0.6), half); deck.mirror.update(); stage.render(dt);
}
function frame(now) { requestAnimationFrame(frame); if (manual) { return; } const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60); last = now; if (document.hidden) return; if (mode === 'pause' || mode === 'end') { if (still && now - lastDraw < 400) return; lastDraw = now; if (mode === 'end') { clock += dt; pose(dt); draw(dt); } else draw(0); return; } let left = dt; while (left > 1e-4) { const h = Math.min(left, 1 / 60); tick(h); left -= h; } draw(dt); }

// ---- input ----
function bind() {
  const act = (c) => { if (c === 'Space') game.flapNow(); else if (c === 'KeyB' || c === 'KeyE') game.bell(); };
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'KeyM') { sound.setMuted(!sound.muted); muteLabels(); return; } if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; } if (e.code === 'Enter' && (mode === 'menu' || mode === 'end') && !(document.activeElement && document.activeElement.closest('.sheet'))) { play(); return; } if (mode !== 'play') return; if (e.code === 'KeyR' && !e.repeat) { play(); return; } if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) act(e.code); keys[e.code] = 1; });
  addEventListener('keyup', (e) => { keys[e.code] = 0; }); addEventListener('blur', pause); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  for (const id of ['tL', 'tR', 'tGo', 'tBell', 'tFlap']) { const b = $(id), off = () => { tb[id] = 0; b.classList.remove('on'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode !== 'play') return; b.setPointerCapture(e.pointerId); tb[id] = 1; b.classList.add('on'); if (id === 'tFlap') game.flapNow(); if (id === 'tBell') game.bell(); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, off); }
  addEventListener('contextmenu', (e) => { if (touch) e.preventDefault(); });
  $('tPause').onclick = pause; $('start').onclick = $('again').onclick = $('restart').onclick = () => { sound.hush(false); play(); }; $('resume').onclick = resume; $('quit').onclick = $('toMenu').onclick = menu; for (const b of document.querySelectorAll('[data-mute]')) b.onclick = () => { sound.start(); sound.setMuted(!sound.muted); muteLabels(); }; muteLabels();
}

async function boot() {
  const T = {}, t0 = performance.now(), lap = (n) => { T[n] = Math.round(performance.now() - t0); }, wait = (s) => { $('loadT').textContent = s; return new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); }); };
  if (touch) document.body.classList.add('touch'); $('falls').innerHTML = '<svg viewBox="0 0 20 20"><path d="M17 2C9 2 4 7 4 13l-2 5 1.5.6 1.8-3.4C12 15.500 17 10 17 2Z"/></svg>'.repeat(3); canvas.tabIndex = -1;
  await wait('Laying the boards');
  stage = new Stage(canvas, { fov: 50, near: 0.08, far: 4000, exposure: 0.92, aoRadius: 0.35, bloom: { strength: 0.16, radius: 0.55, threshold: 1.5 }, lens: { vignette: 0.2, grain: 0.012, fringe: 0.0003, contrast: 1.05, saturation: 1.05 }, onLost: () => { $('loadT').textContent = 'The graphics context was lost. Reload to continue.'; show('load'); } });
  sky = buildSky(stage); sea = buildSea(stage); deck = buildDeck(stage); lap('deck'); await wait('Oiling the chain');
  bike = new Bike(); lap('bike'); pel = new Pelican(); pel.root.position.copy(BG.saddle); bike.frame.add(pel.root); stage.scene.add(bike.group); lap('pelican'); await wait('Hanging the bunting');
  M = materials(); lap('materials'); gulls = new Gulls(stage.scene, M); world = buildWorld(stage, M, gulls); lap('world'); buildThings(); fx = new FX(stage.scene, pel.wings.w.geometry, pel.M.covert); deck.mirror.hide.push(fx.pts, sea.mesh, ...world.hide);
  game = new Game(on); const fit = () => { stage.resize(innerWidth, innerHeight); cam.init = false; }; addEventListener('resize', fit); fit(); bind(); await wait('Waking the gulls');
  menu(); for (let i = 0; i < 30; i++) tick(1 / 60); draw(1 / 60); lap('first'); requestAnimationFrame(frame);
  window.__debug = { T, stage, world, pel, bike, fx, gulls, sound, inp, keys, get G() { return game; }, get mode() { return mode; }, play, pause, resume, menu, results,
    step(n = 1, bot) { manual = true; for (let i = 0; i < n; i++) { tick(1 / 60, typeof bot === 'function' ? bot(game) : undefined); fx.update(1 / 60, 720); if (mode === 'play') gulls.update(1 / 60, clock); camera(1 / 60); } }, render() { manual = true; draw(1 / 60); }, auto() { manual = false; last = 0; },
    view(p, l, f = 50) { manual = true; const c = stage.camera; c.clearViewOffset(); c.position.set(...p); c.lookAt(...l); c.fov = f; c.updateProjectionMatrix(); c.updateMatrixWorld(); draw(1 / 60, true); },
    near(s, lat, y, s2, lat2, y2, f) { const a = at(game.s + s, lat, {}), b = at(game.s + s2, lat2, {}); this.view([a.x, y, a.z], [b.x, y2, b.z], f); }, hud(v) { $('hud').style.visibility = v ? '' : 'hidden'; } };
}
boot().catch((e) => { console.error(e); $('loadT').textContent = 'This game needs WebGL 2. Try a recent browser with hardware acceleration on.'; });
