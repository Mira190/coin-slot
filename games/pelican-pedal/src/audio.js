// All sound is made here: surf, wind, boards under the tyres, freewheel, bell, gulls, fish and one small tune.
export class Sound {
  constructor() { this.muted = false; try { this.muted = localStorage.getItem('coinslot-muted') === 'true'; } catch (e) { /* private mode */ } }
  start() {
    if (this.c) { this.c.resume(); return; } let c; try { c = this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const m = this.master = c.createGain(); m.gain.value = this.muted ? 0 : 0.8; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; m.connect(comp); comp.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.1, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.exp(-i / c.sampleRate * 5); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.3; this.rev.connect(rg); rg.connect(m);
    this.surf = [this.loop(420, 0.4, 0.1), this.loop(1500, 0.5, 0.04)]; const lfo = (f, a, t) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = a; o.connect(g); g.connect(t); o.start(); }; lfo(0.11, 0.05, this.surf[0].g.gain); lfo(0.17, 0.022, this.surf[1].g.gain);
    this.wind = this.loop(700, 0.8, 0); this.roll = this.loop(170, 1.1, 0); this.next = 3; this.tune = 0;
  }
  loop(f, q, v) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b); b.connect(g); g.connect(this.master); s.start(0, Math.random() * 2); return { g, b }; }
  setMuted(m) { this.muted = m; try { localStorage.setItem('coinslot-muted', m); } catch (e) { /* private mode */ } if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  hush(on) { if (this.c) on ? this.c.suspend() : this.c.resume(); }
  noise(dur, vol, f0, f1, type = 'lowpass', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.nb; b.type = type; b.Q.value = o.q || 0.7; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(vol, t + (o.a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); p.pan.value = o.pan || 0; s.connect(b); b.connect(g); g.connect(p); p.connect(this.master); if (o.rev) p.connect(this.rev); s.start(t, Math.random() * 2, dur + 0.05); }
  tone(f0, f1, dur, vol, type = 'sine', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(0.0008, t); g.gain.exponentialRampToValueAtTime(vol, t + (o.a || 0.004)); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); p.pan.value = o.pan || 0; s.connect(g); g.connect(p); p.connect(this.master); if (o.rev) p.connect(this.rev); s.start(t); s.stop(t + dur + 0.05); }
  pluck(f, vol, at = 0) { this.tone(f, f, 0.55, vol, 'triangle', { at, rev: 1 }); this.tone(f * 2, f * 2, 0.22, vol * 0.4, 'sine', { at }); this.tone(f * 3, f * 3, 0.08, vol * 0.25, 'sine', { at }); }
  bell() { for (const k of [0, 0.13]) for (const [f, v, d] of [[2093, 0.12, 0.9], [4830, 0.05, 0.5], [6420, 0.025, 0.3]]) this.tone(f, f * 0.998, d, v, 'sine', { at: k, rev: 1 }); this.noise(0.03, 0.1, 6000, 4000, 'bandpass', { q: 4 }); }
  gull(pan = 0, v = 0.05) { for (let i = 0; i < 3; i++) { const a = i * 0.27; this.tone(1150 - i * 60, 760, 0.2, v, 'sawtooth', { at: a, a: 0.03, pan, rev: 1 }); this.tone(2300 - i * 120, 1500, 0.18, v * 0.4, 'triangle', { at: a, a: 0.03, pan, rev: 1 }); } }
  catch(n, gold) { const S = [0, 2, 4, 7, 9], k = Math.min(n - 1, 12), f = 392 * Math.pow(2, (S[k % 5] + Math.floor(k / 5) * 12) / 12); this.pluck(f, 0.17); if (gold) { this.pluck(f * 1.25, 0.12, 0.07); this.pluck(f * 1.5, 0.12, 0.14); } this.noise(0.09, 0.22, 900, 300, 'lowpass'); this.tone(240, 110, 0.1, 0.2, 'sine', { at: 0.03 }); }
  splash(v = 0.2, pan = 0) { this.noise(0.4, v, 2600, 600, 'bandpass', { pan, rev: 0.5, a: 0.02 }); }
  wave() { this.noise(1.6, 0.6, 500, 160, 'lowpass', { a: 0.18 }); this.noise(1.5, 0.32, 4200, 900, 'bandpass', { a: 0.25, at: 0.1 }); }
  flap() { for (let i = 0; i < 2; i++) this.noise(0.14, 0.34, 700, 170, 'lowpass', { at: i * 0.13, a: 0.03 }); }
  land(v) { this.noise(0.12, Math.min(0.6, 0.2 + v * 0.1), 420, 90); this.tone(110, 60, 0.11, 0.3, 'triangle'); this.noise(0.05, 0.12, 3400, 2000, 'bandpass', { at: 0.02, q: 5 }); }
  bump() { this.noise(0.13, 0.5, 900, 150); this.tone(190, 80, 0.12, 0.32, 'square'); this.squawk(0.1); }
  squawk(at = 0) { this.tone(260, 170, 0.22, 0.2, 'sawtooth', { at, a: 0.02 }); this.noise(0.2, 0.2, 900, 500, 'bandpass', { at, q: 2, a: 0.02 }); }
  fall() { this.noise(0.35, 0.6, 1600, 120); for (const [f, a] of [[1400, 0], [2100, 0.07], [1760, 0.19], [2600, 0.3]]) this.tone(f, f * 0.96, 0.24, 0.08, 'triangle', { at: a, rev: 1 }); this.squawk(0.14); this.squawk(0.5); }
  pour(n) { for (let i = 0; i < Math.min(n, 14); i++) { this.noise(0.08, 0.2, 1500, 500, 'bandpass', { at: 0.1 + i * 0.075, q: 2 }); this.pluck(392 * Math.pow(2, [0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5)), 0.09, 0.1 + i * 0.075); } }
  end(win) { (win ? [[392, 0], [494, 0.14], [587, 0.28], [784, 0.42], [740, 0.7], [784, 0.84], [988, 0.98]] : [[392, 0], [370, 0.22], [330, 0.44], [294, 0.72]]).forEach(([f, a]) => { this.pluck(f, 0.17, a); this.pluck(f / 2, 0.1, a); }); }
  update(dt, v, ground, pedal) {
    const c = this.c; if (!c) return; const t = c.currentTime; this.wind.g.gain.setTargetAtTime(v * v * 0.0011, t, 0.2); this.wind.b.frequency.setTargetAtTime(500 + v * 60, t, 0.2); this.roll.g.gain.setTargetAtTime(ground ? v * 0.011 : 0, t, 0.05);
    if (ground && v > 0.5) { this.jt = (this.jt || 0) + v * dt; if (this.jt > 0.6) { this.jt = 0; this.noise(0.045, 0.05 + v * 0.004, 330, 150); } if (!pedal) { this.ct = (this.ct || 0) + v * dt; if (this.ct > 0.17) { this.ct = 0; this.noise(0.012, 0.05, 5200, 4200, 'bandpass', { q: 8 }); } } }
    this.next -= dt; if (this.next < 0) { this.next = 3 + Math.random() * 6; this.gull(Math.random() * 1.6 - 0.8, 0.012 + Math.random() * 0.02); }
  }
}
