// Last Relay: hold one yard until the uplink finishes. Loop, player, waves and interface.
import { THREE, Stage, clamp } from '../../../arcade/gfx/kit.js';
import { buildWorld, HX, HZ } from './world.js';
import { buildGun } from './gun.js';
import { FX } from './fx.js';
import { Enemies } from './enemies.js';
import { Sound } from './audio.js';
import { rayBoxes, moveBody } from '../../../arcade/fps/boxes.js';

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const touch = matchMedia('(pointer: coarse)').matches, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DMG = { head: 62, legs: 17, armour: 8, side: 13, vent: 42 }, MAG = 30, SPAWNS = [[-27, -27.2, 10.5], [-17, -27.2, 10.5], [9.5, -27.2, 10.5], [24, -25.2, 14], [35, -14, 12], [35, 3, 12], [35, 17, 12], [-18.4, -10.4, 6.8], [-18.4, 0, 6.8], [-35, 20, 9], [-15, 27.3, 4.6], [17, 27.3, 4.6]];
const WAVES = [
  { name: 'Contact', sub: 'Quadrupeds coming over the roofs', steps: [[0, 'dog', 1], [6, 'dog', 2], [15, 'dog', 2], [25, 'dog', 2]] },
  { name: 'Breaker', sub: 'Shielded in front. Go round and hit the vents.', steps: [[0, 'tank', 1], [20, 'dog', 2], [34, 'swarm', 10]] },
  { name: 'Swarm', sub: 'Power is out. Pulse is charged, let them get close.', steps: [[0, 'swarm', 44], [12, 'dog', 2], [24, 'swarm', 18], [32, 'dog', 2]], charge: true, dark: true },
  { name: 'Last push', sub: 'Everything they have left', steps: [[0, 'dog', 3], [9, 'tank', 1], [22, 'swarm', 34], [36, 'dog', 2], [44, 'swarm', 14]] }
];

const canvas = $('gl'), sound = new Sound();
let stage, world, gun, fx, foes, mode = 'load', G = null, last = 0, shakeA = 0, sens = 1, best = window.Arcade.best();
try { sens = +localStorage.getItem('last-relay-sens') || 1; } catch (e) { /* private mode */ }
const pl = { p: V(8, 0, 9), v: V(), h: 1.75, eye: 1.62, yaw: 0.72, pitch: 0.05, ground: true, hp: 100, hurtT: 9, chest: V(), speed: 0, step: 0, kick: 0, kickX: 0, land: 0, sm: 0 };
const inp = { keys: {}, fire: false, aim: false, mx: 0, my: 0, jx: 0, jy: 0 }, dirs = [];

function fresh() {
  Object.assign(pl, { hp: 100, hurtT: 9, yaw: 0.72, pitch: 0.05, kick: 0 }); pl.p.set(8, 0, 9); pl.v.set(0, 0, 0);
  G = { t: 0, wave: -1, wt: 0, step: 0, lull: 3.2, relay: 100, uplink: 0, ammo: MAG, cd: 0, rl: 0, emp: 0.4, score: 0, kills: 0, shots: 0, hits: 0, streak: 0, streakT: 0, over: 0, empT: 9 }; world.site.refill(); world.power = 1;
  foes.clear(); dirs.length = 0; gun.state.reload = -1;
}

// ---- interface ----
const ui = {};
function set(id, v) { if (ui[id] !== v) { ui[id] = v; $(id).textContent = v; } }
function style(id, k, v) { const q = id + k; if (ui[q] !== v) { ui[q] = v; $(id).style.setProperty(k, v); } }
function cls(id, k, on) { const q = id + '.' + k; if (ui[q] !== on) { ui[q] = on; $(id).classList.toggle(k, on); } }
let sayT = 0; function say(a, b, s = 3.2) { $('sayA').textContent = a; $('sayB').textContent = b || ''; $('say').classList.add('on'); sayT = s; }
function show(m) { mode = m; document.body.dataset.mode = m; $('menu').inert = m !== 'menu'; $('pause').inert = m !== 'pause'; $('end').inert = m !== 'end'; if (m !== 'play') { inp.fire = inp.aim = false; inp.keys = {}; inp.jx = inp.jy = 0; } }
function hud() {
  set('hp', String(Math.ceil(pl.hp))); style('hpBar', '--k', (pl.hp / 100).toFixed(3)); cls('vital', 'low', pl.hp < 35);
  set('ammo', G.rl > 0 ? '––' : String(G.ammo).padStart(2, '0')); cls('gunbox', 'low', G.ammo <= 8 && !(G.rl > 0)); cls('gunbox', 'rl', G.rl > 0); style('mag', '--k', (G.rl > 0 ? 1 - G.rl / 2 : G.ammo / MAG).toFixed(3));
  style('emp', '--k', G.emp.toFixed(3)); cls('emp', 'ready', G.emp >= 1); set('up', Math.floor(G.uplink) + '%'); style('upBar', '--k', (G.uplink / 100).toFixed(3)); set('rel', Math.ceil(G.relay) + '%'); cls('relBox', 'low', G.relay < 40);
  set('wave', G.wave < 0 ? 'Stand by' : G.lull > 0 ? 'Clear' : 'Wave ' + (G.wave + 1) + ' of ' + WAVES.length); set('left', G.wave >= 0 && G.lull <= 0 ? foes.alive + ' hostile' : ' ');
  style('hurt', 'opacity', clamp(1 - pl.hp / 70, 0, 0.9) .toFixed(2)); const s = gun.state, sp = 8 + pl.speed * 3 + s.kick * 160 + (pl.ground ? 0 : 14); style('cross', '--g', sp.toFixed(1) + 'px'); style('cross', 'opacity', (s.aim > 0.4 || s.sprint > 0.5 || s.reload >= 0 ? 0 : 0.9).toString());
  const c = $('compass'), x = c.getContext('2d'), w = c.width, h = c.height; x.clearRect(0, 0, w, h); const hd = -pl.yaw, rel = (a) => Math.atan2(Math.sin(a - hd), Math.cos(a - hd)); x.textAlign = 'center'; x.font = '600 36px "Barlow Condensed", sans-serif';
  for (let i = 0; i < 24; i++) { const a = rel(i / 24 * Math.PI * 2); if (Math.abs(a) > 1.1) continue; const px = w / 2 + a / 1.1 * w / 2, k = 1 - (a / 1.1) ** 2; x.fillStyle = `rgba(226,232,238,${0.65 * k})`; if (i % 6 === 0) x.fillText('NESW'[i / 6], px, 40); else x.fillRect(px - 1.5, i % 3 ? 24 : 14, 3, i % 3 ? 14 : 24); }
  const pip = (e, col, r) => { let a = rel(Math.atan2(e.x - pl.p.x, -(e.z - pl.p.z))); const out = Math.abs(a) > 1.05; a = clamp(a, -1.05, 1.05); const px = w / 2 + a / 1.1 * w / 2; x.globalAlpha = out ? 0.55 : 1; x.fillStyle = col; x.beginPath(); x.moveTo(px, 50); x.lineTo(px + r, 50 + r * 1.6); x.lineTo(px - r, 50 + r * 1.6); x.fill(); x.globalAlpha = 1; };
  pip({ x: 0, z: 0 }, '#8fd0c4', 10); for (const e of foes.dogs) pip(e.p, '#ff6a45', 11); for (const e of foes.tanks) if (!e.dead) pip(e.p, '#ff6a45', 17); for (const e of foes.swarm) pip(e.p, '#ffb14a', 5);
}
function relayScreen(t) { const c = world.screenCanvas, x = c.getContext('2d'), u = G ? G.uplink : 0, r = G ? G.relay : 100; x.fillStyle = '#04110f'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#7fe0c8'; x.font = '600 34px monospace'; x.fillText('UPLINK', 30, 58); x.font = '600 84px monospace'; x.fillText(u.toFixed(1) + '%', 28, 146); x.strokeStyle = '#2f7768'; x.lineWidth = 3; x.strokeRect(30, 172, 452, 26); x.fillRect(35, 177, 442 * u / 100, 16); x.beginPath(); for (let i = 0; i < 452; i += 4) x.lineTo(30 + i, 252 + Math.sin(i * 0.09 + t * 7) * 18 * Math.sin(i * 0.021 + t)); x.stroke(); x.fillStyle = r < 40 ? '#ff6a45' : '#4aa38f'; x.font = '26px monospace'; x.fillText('HULL ' + Math.ceil(r) + '%', 30, 304); world.screenTex.needsUpdate = true; }

// ---- combat ----
const fwd = V(), org = V(), tmp = V(), tmp2 = V(), ray = {};
const hooks = {
  player: pl, pan: (p) => { const a = Math.atan2(p.x - pl.p.x, -(p.z - pl.p.z)) + pl.yaw; return clamp(Math.sin(a), -1, 1) * 0.8; },
  shake(a) { shakeA = Math.min(0.6, shakeA + a); },
  hurt(d, from) { if (mode !== 'play' || G.over) return; pl.hp -= d; pl.hurtT = 0; shakeA = Math.min(0.5, shakeA + 0.14); pl.kickX += (Math.random() - 0.5) * 0.03; sound.hurt(); dirs.push({ x: from.x, z: from.z, t: 1.1 }); if (dirs.length > 4) dirs.shift(); if (pl.hp <= 0) { pl.hp = 0; finish(false, 'You went down'); } },
  hurtRelay(d) { if (mode !== 'play' || G.over) return; G.relay -= d; if (!G.warned || G.t - G.warned > 9) { G.warned = G.t; say('Relay under fire', 'They are shooting the mast. Draw them off.', 2.4); } if (G.relay <= 0) { G.relay = 0; fx.explode(V(0, 1.4, 0), 1.6); sound.boom(4, 1.2); finish(false, 'The relay is gone'); } },
  onKill(e) { if (!G) return; G.kills++; G.streak = G.streakT > 0 ? G.streak + 1 : 1; G.streakT = 3; const v = e.kind === 'dog' ? 150 : e.kind === 'tank' ? 600 : 25; G.score += Math.round(v * (1 + Math.min(4, G.streak - 1) * 0.25)); G.emp = Math.min(1, G.emp + (e.kind === 'bug' ? 0.012 : 0.22)); sound.hitmark(true); mark(true); }
};
let markT = 0; function mark(kill) { markT = kill ? 0.22 : 0.12; cls('hit', 'kill', kill); style('hit', 'opacity', '1'); }
function shoot() {
  if (G.ammo <= 0) { if (G.cd <= 0) { sound.dry(); G.cd = 0.25; reload(); } return; }
  G.ammo--; G.cd = 60 / 720; G.shots++; const s = gun.state; org.copy(stage.camera.position); stage.camera.getWorldDirection(fwd); const sp = (s.aim > 0.6 ? 0.0016 : 0.011 + pl.speed * 0.0025) + (pl.ground ? 0 : 0.02) + s.kick * 0.25 * (1 - s.aim * 0.8);
  fwd.x += (Math.random() - 0.5) * sp * 2; fwd.y += (Math.random() - 0.5) * sp * 2; fwd.z += (Math.random() - 0.5) * sp * 2; fwd.normalize();
  gun.fire(); sound.shot(); pl.kick += s.aim > 0.6 ? 0.0085 : 0.012; pl.kickX += (Math.random() - 0.46) * 0.006; const mz = gun.muzzle(tmp.clone()); fx.light(tmp2.copy(mz).addScaledVector(fwd, 0.5).setY(mz.y + 0.25), 11, 0xffb866, 34); fx.smoke(mz, 0.07, 0.45, 0.07, 0.5, 0x8a8a88, 4);
  tmp2.set(1, 0.5, -0.5).applyQuaternion(stage.camera.quaternion).multiplyScalar(2 + Math.random()); fx.shells.spawn(gun.port(tmp).clone(), tmp2.clone().add(pl.v), 0xffffff, 0.019, 2.2);
  const w = rayBoxes(org, fwd, 90, world.solids, ray), h = foes.hitscan(org, fwd, w.t), end = org.clone().addScaledVector(fwd, h ? h.t : w.t); if (Math.random() < 0.6) fx.tracer(mz, end, 0xffd08a, 0.009);
  if (h?.part === 'shield') { G.hits++; foes.shieldHit(h.e, end); sound.shield(hooks.pan(end)); G.bounce = (G.bounce || 0) + 1; if (G.bounce % 14 === 0) say('The shield holds', G.emp >= 1 ? 'Pulse drops it, or get behind the machine.' : 'Get behind the machine and hit the vents.', 2.4); }
  else if (!h && w.hit?.fuel && !w.hit.fuel.gone) { fx.impact(end, tmp.set(w.nx, w.ny, w.nz).clone(), true); if (--w.hit.fuel.hp <= 0) burst(w.hit.fuel); }
  else if (h) { G.hits++; const dead = foes.damage(h.e, DMG[h.part] ?? 27, fwd.clone()); fx.hit(end, false); sound.clank(hooks.pan(end), h.t); if (!dead) { sound.hitmark(false); mark(false); } } else if (w.hit) fx.impact(end, tmp.set(w.nx, w.ny, w.nz).clone(), !w.hit.ground && Math.abs(w.hit.y1 - w.hit.y0 - 2.6) < 0.01);
}
function burst(d) {
  if (d.gone) return; world.site.blow(d); const p = V(d.x, d.y + 0.6, d.z), l = p.distanceTo(pl.chest); fx.explode(p, 1.5); sound.boom(l, 1.2); hooks.shake(0.6 / (1 + l * 0.1)); foes.blast(p, 5.5, 150); if (l < 4.5) hooks.hurt(45 * (1 - l / 5), p);
  for (const o of world.site.fuel) if (!o.gone && Math.hypot(o.x - d.x, o.z - d.z) < 4) burst(o);
}
function reload() { if (G.rl > 0 || G.ammo === MAG) return; G.rl = 2; sound.reload(); }
function pulse() { if (G.emp < 1 || G.over) { if (G.emp < 1) sound.dry(); return; } G.emp = 0; G.empT = 0; sound.emp(); shakeA = 0.35; const n = foes.emp(pl.chest, 15); fx.light(pl.chest, 420, 0x6aa8ff, 4); for (let i = 0; i < 90; i++) { const a = Math.random() * 6.3; fx.sparks.spawn(pl.p.x + Math.cos(a), 0.4 + Math.random() * 1.8, pl.p.z + Math.sin(a), Math.cos(a) * 15, Math.random() * 3, Math.sin(a) * 15, 0x7ab4ff, 0.07, 0.7, -2, 1); } if (n > 3) say(n + ' down', 'One pulse', 1.8); }

function finish(win, why) {
  if (G.over) return; G.over = 0.01; G.win = win; G.why = why; if (win) { sound.ping(); say('Uplink complete', '', 2.4); G.score += Math.round(pl.hp * 5 + G.relay * 15); } inp.fire = false;
}
function results() {
  if (document.pointerLockElement) document.exitPointerLock(); const acc = G.shots ? Math.round(G.hits / G.shots * 100) : 0, rec = G.score > best; if (rec) { best = G.score; window.Arcade.saveBest(best); }
  $('endT').textContent = G.win ? 'Uplink complete' : G.why; $('endP').textContent = G.win ? 'The signal is out. The yard is quiet.' : 'The uplink stopped at ' + Math.floor(G.uplink) + '%.';
  $('stats').innerHTML = [['Score', G.score.toLocaleString('en-US')], [rec ? 'New best' : 'Best', best.toLocaleString('en-US')], ['Machines down', G.kills], ['Accuracy', acc + '%'], ['Relay hull', Math.ceil(G.relay) + '%'], ['Time', Math.floor(G.t / 60) + ':' + String(Math.floor(G.t % 60)).padStart(2, '0')]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); show('end'); $('again').focus({ preventScroll: true });
}

// ---- simulation ----
function waves(dt) {
  if (G.over) return; if (G.lull > 0) { G.lull -= dt; if (G.lull <= 0) { G.wave++; G.wt = 0; G.step = 0; const w = WAVES[G.wave]; if (w.charge) G.emp = 1; say(w.name, w.sub); sound.alarm(); } return; }
  const w = WAVES[G.wave]; G.wt += dt; while (G.step < w.steps.length && (G.wt >= w.steps[G.step][0] || (foes.alive === 0 && G.wt > (w.steps[G.step - 1]?.[0] ?? -4) + 4))) { const [, k, n] = w.steps[G.step++]; G.wt = Math.max(G.wt, w.steps[G.step - 1][0]); const far = [...SPAWNS].sort((a, b) => Math.hypot(b[0] - pl.p.x, b[1] - pl.p.z) - Math.hypot(a[0] - pl.p.x, a[1] - pl.p.z)).slice(0, 8).sort(() => Math.random() - 0.5); if (k === 'swarm') foes.spawnSwarm(n); else for (let i = 0; i < n; i++) { const s = far[i % far.length]; k === 'dog' ? foes.spawnDog(s[0], s[1], s[2] + i * 1.3) : foes.spawnTank(); } }
  const cap = (G.wave + 1) / WAVES.length * 100; G.uplink = Math.min(cap - (foes.alive || G.step < w.steps.length ? 1.5 : 0), G.uplink + dt * 0.62);
  if (G.step >= w.steps.length && foes.alive === 0) { G.uplink = cap; if (G.wave === WAVES.length - 1) finish(true); else { G.lull = 6; pl.hp = Math.min(100, pl.hp + 40); sound.ping(); say('Yard clear', 'Uplink at ' + Math.round(cap) + '%', 2.6); } }
}
function player(dt, t) {
  const k = inp.keys, dead = G.over && !G.win; let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + inp.jx, z = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) + inp.jy; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } if (dead) x = z = 0;
  const crouch = !!(k.KeyC || k.ControlLeft) || dead, aim = inp.aim && !(G.rl > 0) && !dead, sprint = ((k.ShiftLeft || k.ShiftRight) || (touch && inp.jy < -0.95)) && z < -0.5 && !crouch && !aim && !inp.fire, sp = (crouch ? 2.2 : sprint ? 6.7 : 4.3) * (aim ? 0.6 : 1), c = Math.cos(pl.yaw), s = Math.sin(pl.yaw), a = 1 - Math.exp(-dt * (pl.ground ? 12 : 2.5));
  pl.v.x += ((x * c + z * s) * sp - pl.v.x) * a; pl.v.z += ((z * c - x * s) * sp - pl.v.z) * a; pl.v.y -= 15 * dt; if ((k.Space || inp.jump) && pl.ground && !dead) { pl.v.y = 5; pl.ground = false; } inp.jump = false; pl.h = crouch ? 1.15 : 1.75; const imp = pl.v.y, fy = pl.p.y, was = pl.ground; moveBody(pl, dt, world.solids, HX, HZ); if (was && pl.ground) pl.sm = clamp(pl.sm + pl.p.y - fy, -0.5, 0.5); pl.sm *= Math.exp(-dt * 13); if (pl.landed > 2) { pl.land = Math.min(0.16, pl.landed * 0.02); sound.step(2.5); pl.landed = 0; } void imp;
  pl.speed = Math.hypot(pl.v.x, pl.v.z); if (pl.ground) { pl.step += pl.speed * dt; if (pl.step > (sprint ? 2.5 : 1.9)) { pl.step = 0; sound.step(pl.speed / 4); } }
  const zoom = 1 - gun.state.aim * 0.42, m = 0.00215 * sens * zoom; pl.yaw -= inp.mx * m; pl.pitch = clamp(pl.pitch - inp.my * m, -1.45, 1.45);
  const rec = 1 - Math.exp(-dt * 9), up = pl.kick * rec; pl.pitch += up * 0.62; pl.kick -= up; const kx = pl.kickX * rec; pl.yaw += kx; pl.kickX -= kx;
  pl.land *= Math.exp(-dt * 8); const eye = dead ? 0.35 : crouch ? 1.05 : 1.62; pl.eye += (eye - pl.eye) * (1 - Math.exp(-dt * (dead ? 4 : 11)));
  const cam = stage.camera, b = still ? 0 : clamp(pl.speed / 5) * (1 - gun.state.aim * 0.7), ph = gun.state.bob; cam.position.set(pl.p.x + Math.cos(ph) * 0.014 * b * c, pl.p.y + pl.eye - pl.land - pl.sm + Math.abs(Math.sin(ph)) * 0.026 * b, pl.p.z - Math.cos(ph) * 0.014 * b * s);
  shakeA *= Math.exp(-dt * 6); const q = still ? shakeA * 0.25 : shakeA; cam.rotation.set(pl.pitch + Math.sin(t * 83) * q * 0.05, pl.yaw + Math.sin(t * 71 + 1) * q * 0.05, Math.sin(t * 57) * q * 0.04 - x * 0.008 * b + (dead ? Math.min(0.5, G.over * 0.7) : 0), 'YXZ');
  const fov = (touch && innerWidth < innerHeight ? 88 : 74) + (sprint ? 5 : 0) - gun.state.aim * 25; if (Math.abs(cam.fov - fov) > 0.02) { cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 14)); cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  pl.chest.set(pl.p.x, pl.p.y + pl.eye - 0.35, pl.p.z); cam.getWorldDirection(fwd); const near = rayBoxes(cam.position, fwd, 1.2, world.solids, ray).t;
  gun.update(dt, t, { aim, sprint: sprint && pl.speed > 4.5, dx: inp.mx, dy: inp.my, speed: pl.ground ? pl.speed : 0, strafe: x, block: clamp((0.85 - near) / 0.5, 0, 1) }); inp.mx = inp.my = 0;
  if (dead) { gun.root.position.y -= Math.min(0.6, G.over); return; }
  G.cd -= dt; if (G.rl > 0) { G.rl -= dt; gun.state.reload = 1 - Math.max(0, G.rl) / 2; if (G.rl <= 0) { G.ammo = MAG; gun.state.reload = -1; } } else if (inp.fire && G.cd <= 0 && gun.state.sprint < 0.4 && !G.over) shoot(); else if (G.ammo === 0 && !inp.fire) reload();
  pl.hurtT += dt; if (pl.hurtT > 4.5 && pl.hp < 100) pl.hp = Math.min(100, pl.hp + dt * 16); G.streakT -= dt;
}
function tick(dt, t) {
  const dark = !G.over && G.wave >= 0 && G.lull <= 0 && WAVES[G.wave].dark; world.power += ((dark ? 0 : 1) - world.power) * (1 - Math.exp(-dt * (dark ? 5 : 2)));
  G.t += dt; waves(dt); player(dt, t); foes.update(dt, t); G.empT += dt; stage.flash(G.empT < 0.3 ? (0.3 - G.empT) * 1.1 : 0);
  markT -= dt; if (markT <= 0) style('hit', 'opacity', '0'); sayT -= dt; if (sayT <= 0) $('say').classList.remove('on');
  const box = $('dirs'); while (box.children.length < 4) box.append(document.createElement('i')); [...box.children].forEach((el, i) => { const d = dirs[i]; if (!d) { el.style.opacity = 0; return; } d.t -= dt; const a = Math.atan2(d.x - pl.p.x, -(d.z - pl.p.z)) + pl.yaw; el.style.opacity = clamp(d.t); el.style.transform = `rotate(${a}rad)`; }); while (dirs.length && dirs[0].t <= 0) dirs.shift();
  let near = 99, bz = 0; for (const e of foes.tanks) if (!e.dead) near = Math.min(near, e.p.distanceTo(pl.p)); for (const e of foes.swarm) bz += 1 / (4 + e.p.distanceToSquared(pl.p)); sound.set(sound.rotor || {}, near < 40 ? 0.16 / (1 + near * 0.16) : 0); if (sound.buzz) sound.set(sound.buzz, Math.min(0.2, bz * 0.22), foes.swarm[0] ? hooks.pan(foes.swarm[0].p) : 0);
  hud(); if (G.over) { G.over += dt; if (G.over > (G.win ? 2.8 : 2.2)) results(); }
}
let scr = 0;
function draw(dt, t) {
  world.moving = foes.alive > 0 || foes.wrecks.length > 0;
  world.update(dt, t); fx.update(dt, t, stage.camera, stage.h * stage.renderer.getPixelRatio()); foes.draw(t); scr -= dt; if (scr <= 0) { scr = 0.2; relayScreen(t); }
  fx.rain.geometry.setDrawRange(0, [4000, 8000, 15200, 15200][stage.tier]); world.mirror.update(); stage.render(dt);
}
const demo = [[[-13, 1.5, 1.5], [3, 2.6, -3]], [[4.6, 1.2, 9.4], [-1, 2.4, -3]]];
function idle(dt, t) { const cam = stage.camera, k = still ? 0 : Math.sin(t * 0.07) * 0.9, [a, b] = demo[0]; cam.position.set(a[0] + k * 1.6, a[1] + Math.sin(t * 0.11) * 0.12, a[2] + k); cam.lookAt(b[0], b[1], b[2] + k * 0.6); if (cam.fov !== 58) { cam.fov = 58; cam.updateProjectionMatrix(); } gun.root.visible = false; }
function frame(now) {
  requestAnimationFrame(frame); const raw = Math.min(0.25, (now - last) / 1000 || 0.016), dt = Math.min(0.05, raw); last = now; if (document.hidden || manual) return;
  if (mode === 'play') tick(dt, now / 1000); else if (mode === 'menu') idle(dt, now / 1000); else { draw0 += raw; if (mode === 'pause' && draw0 < 0.2) return; draw0 = 0; }
  draw(mode === 'pause' ? 0 : dt, now / 1000);
}
let draw0 = 0, manual = false;

// ---- input ----
function lock() { if (touch) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed here */ } }
function play() { sound.start(); gun.root.visible = true; fresh(); show('play'); lock(); say('Hold the relay', 'Keep the machines off the mast until the uplink is done', 3); }
function resume() { sound.start(); show('play'); lock(); }
function pause() { if (mode !== 'play') return; if (G.over) return; show('pause'); if (sound.c) sound.c.suspend(); if (document.pointerLockElement) document.exitPointerLock(); $('resume').focus({ preventScroll: true }); }
function menu() { foes.clear(); if (sound.c) sound.c.suspend(); show('menu'); $('best').textContent = best ? 'Best ' + best.toLocaleString('en-US') : ''; $('start').focus({ preventScroll: true }); }
let locked = false; document.addEventListener('pointerlockchange', () => { const on = !!document.pointerLockElement; if (locked && !on) pause(); locked = on; });
addEventListener('blur', pause); document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('mousemove', (e) => { if (mode === 'play' && (locked || inp.drag)) { inp.mx += clamp(e.movementX, -300, 300); inp.my += clamp(e.movementY, -300, 300); } });
canvas.addEventListener('mousedown', (e) => { if (mode !== 'play' || touch) return; if (!locked) { lock(); inp.drag = true; } if (e.button === 0) inp.fire = true; if (e.button === 2) inp.aim = true; });
addEventListener('mouseup', (e) => { inp.drag = false; if (e.button === 0) inp.fire = false; if (e.button === 2) inp.aim = false; }); addEventListener('contextmenu', (e) => { if (mode === 'play') e.preventDefault(); });
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') { e.preventDefault(); pause(); } else if (mode === 'pause' && e.code === 'KeyP') resume(); return; } if (e.code === 'KeyM' && !e.repeat) mute(); if (mode !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); inp.keys[e.code] = true; if (e.repeat) return; if (e.code === 'KeyR') reload(); if (e.code === 'KeyE' || e.code === 'KeyF') pulse(); });
addEventListener('keyup', (e) => { inp.keys[e.code] = false; });
function mute() { sound.setMuted(!sound.muted); for (const b of document.querySelectorAll('[data-mute]')) { b.textContent = sound.muted ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', String(!sound.muted)); } }
function touchControls() {
  document.body.classList.add('touch'); let mv = null, lk = null; const nub = $('nub'), base = $('stick');
  canvas.addEventListener('pointerdown', (e) => { if (mode !== 'play') return; canvas.setPointerCapture(e.pointerId); if (e.clientX < innerWidth * 0.45 && !mv) { mv = { id: e.pointerId, x: e.clientX, y: e.clientY }; base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('on'); } else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointermove', (e) => { if (mv && e.pointerId === mv.id) { let x = (e.clientX - mv.x) / 52, y = (e.clientY - mv.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } inp.jx = x; inp.jy = y; nub.style.transform = `translate(${x * 34}px, ${y * 34}px)`; } else if (lk && e.pointerId === lk.id) { inp.mx += (e.clientX - lk.x) * 2.6; inp.my += (e.clientY - lk.y) * 2.6; lk.x = e.clientX; lk.y = e.clientY; } });
  const up = (e) => { if (mv && e.pointerId === mv.id) { mv = null; inp.jx = inp.jy = 0; nub.style.transform = ''; base.classList.remove('on'); } if (lk && e.pointerId === lk.id) lk = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  const fire = $('tFire'); let f = null; fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.setPointerCapture(e.pointerId); f = { x: e.clientX, y: e.clientY }; inp.fire = true; }); fire.addEventListener('pointermove', (e) => { if (!f) return; inp.mx += (e.clientX - f.x) * 2; inp.my += (e.clientY - f.y) * 2; f.x = e.clientX; f.y = e.clientY; }); for (const k of ['pointerup', 'pointercancel']) fire.addEventListener(k, () => { f = null; inp.fire = false; });
  const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); if (mode === 'play') fn(); }); tap('tAim', () => { inp.aim = !inp.aim; }); tap('tRl', reload); tap('tJump', () => { inp.jump = true; }); tap('emp', pulse); tap('tPause', pause);
}

async function boot() {
  const wait = () => Arcade.paint(); await wait();
  stage = new Stage(canvas, { fov: 74, near: 0.03, far: 260, pixels: [8e5, 1.15e6, 1.5e6, 2.1e6], aoScale: 0.5, aoDepth: true, pace: 'last-relay-step', exposure: 1.3, aoRadius: 0.7, bloom: { strength: 0.32, radius: 0.6, threshold: 1.2 }, lens: { vignette: 0.34, grain: 0.028, fringe: 0.0011 }, onLost: () => { show('load'); Arcade.fail('The graphics context was lost.'); } });
  world = buildWorld(stage); $('loadT').textContent = 'Arming the machines'; await wait(); gun = buildGun(); stage.scene.add(stage.camera); stage.camera.add(gun.root); fx = new FX(stage.scene); foes = new Enemies(stage.scene, world, Object.assign(hooks, { fx, sound })); world.mirror.hide.push(gun.root, fx.rain); world.onThunder = () => sound.thunder();
  const fit = () => stage.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit(); $('loadT').textContent = 'Warming up'; await wait();
  await stage.warm(); idle(0, 0); gun.root.visible = true; draw(0.016, 0); fresh(); if (touch) touchControls(); $('sens').value = sens; $('sens').addEventListener('input', (e) => { sens = +e.target.value; try { localStorage.setItem('last-relay-sens', sens); } catch (err) { /* private mode */ } });
  let gfx = 'auto'; try { gfx = localStorage.getItem('last-relay-gfx') || 'auto'; } catch (e) { /* private mode */ } const asked = new URLSearchParams(location.search).has('q'); if (!asked) { $('gfx').value = gfx; if ($('gfx').value !== 'auto') stage.choose(+$('gfx').value); }
  $('gfx').onchange = (e) => { const v = e.target.value; stage.choose(v === 'auto' ? null : +v); try { localStorage.setItem('last-relay-gfx', v); } catch (err) { /* private mode */ } };
  $('start').onclick = play; $('again').onclick = play; $('resume').onclick = resume; $('restart').onclick = play; $('quit').onclick = menu; $('toMenu').onclick = menu; for (const b of document.querySelectorAll('[data-mute]')) { b.onclick = mute; b.textContent = sound.muted ? 'Sound off' : 'Sound on'; }
  menu(); requestAnimationFrame(frame);
  window.__debug = { pl, inp, foes, fx, stage, world, gun, sound, WAVES, SPAWNS, get G() { return G; }, get mode() { return mode; }, play, pause, finish, pulse, reload, shoot, manual(v) { manual = v; }, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) { this.t = (this.t || 100) + dt; if (mode === 'play') tick(dt, this.t); } }, render() { draw(1 / 60, this.t || 100); }, view(p, l, fov = 50) { const c = stage.camera; gun.root.visible = false; c.position.set(...p); c.lookAt(...l); c.fov = fov; c.updateProjectionMatrix(); this.render(); gun.root.visible = true; } };
}
boot().catch((e) => { console.error(e); Arcade.fail('This game needs WebGL 2. Try a recent browser with hardware acceleration on.'); });
