// All sound is synthesised: layered shots through a yard-sized reverb, servos, rotors, rain, thunder.
export class Sound {
  constructor() { this.muted = false; try { this.muted = localStorage.getItem('coinslot-muted') === 'true'; } catch (e) { /* ignore */ } }
  start() {
    if (this.c) { this.c.resume(); return; } let c; try { c = this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp); comp.connect(c.destination);
    const n = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) { const s = i / c.sampleRate; q[i] = (Math.random() * 2 - 1) * Math.exp(-s * 3.4) * (s < 0.02 ? 0.2 : 1) + (Math.abs(s - 0.09 - k * 0.013) < 0.004 ? (Math.random() - 0.5) * 2.4 : 0); } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.42; this.rev.connect(rg); rg.connect(this.master);
    this.loop(5200, 0.7, 0.05); this.loop(900, 0.5, 0.05);                       // rain near and far
    const dr = c.createOscillator(), dg = c.createGain(), df = c.createBiquadFilter(); dr.type = 'sawtooth'; dr.frequency.value = 43; df.type = 'lowpass'; df.frequency.value = 130; dg.gain.value = 0.05; dr.connect(df); df.connect(dg); dg.connect(this.master); dr.start();   // generator hum
    this.buzz = this.voice(172, 0.5); this.rotor = this.voice(31, 0.5);
  }
  loop(f, q, g) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b); b.connect(v); v.connect(this.master); s.start(); }
  voice(f, det) { const c = this.c, g = c.createGain(), b = c.createBiquadFilter(), p = c.createStereoPanner(); g.gain.value = 0; b.type = 'bandpass'; b.frequency.value = f * 5; b.Q.value = 0.6; for (const k of [1, 1.013 + det * 0.02, 1.98]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * k; o.connect(b); o.start(); } b.connect(p); p.connect(g); g.connect(this.master); return { g, p }; }
  set(v, gain, pan = 0) { if (!this.c) return; v.g.gain.setTargetAtTime(gain, this.c.currentTime, 0.08); v.p.pan.setTargetAtTime(pan, this.c.currentTime, 0.05); }
  setMuted(m) { this.muted = m; try { localStorage.setItem('coinslot-muted', m); } catch (e) { /* ignore */ } if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  noise(dur, vol, f0, f1, type = 'lowpass', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.nb; b.type = type; b.Q.value = o.q || 0.7; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); p.pan.value = o.pan || 0; s.connect(b); b.connect(g); g.connect(p); p.connect(this.master); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; p.connect(r); r.connect(this.rev); } s.start(t, Math.random()); s.stop(t + dur); }
  tone(f0, f1, dur, vol, type = 'sine', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); p.pan.value = o.pan || 0; s.connect(g); g.connect(p); p.connect(this.master); if (o.rev) { const r = c.createGain(); r.gain.value = o.rev; p.connect(r); r.connect(this.rev); } s.start(t); s.stop(t + dur); }
  shot() { this.noise(0.05, 0.9, 7000, 2500, 'highpass', { rev: 0.7 }); this.noise(0.17, 0.95, 2600, 260, 'lowpass', { rev: 1 }); this.tone(170, 42, 0.13, 0.8, 'triangle', { rev: 0.3 }); this.noise(0.04, 0.16, 3600, 2600, 'bandpass', { at: 0.055, q: 4 }); }
  enemyShot(pan, d) { const v = 0.55 / (1 + d * 0.09); this.noise(0.1, v, 3400, 700, 'bandpass', { pan, rev: 1 }); this.tone(420, 90, 0.09, v * 0.6, 'square', { pan }); }
  charge(pan, d) { this.tone(300, 1500, 0.42, 0.07 / (1 + d * 0.08), 'sawtooth', { pan }); }
  whiz(pan) { this.noise(0.13, 0.2, 5200, 1400, 'bandpass', { pan, q: 3 }); }
  clank(pan = 0, d = 0) { const v = 0.4 / (1 + d * 0.1); this.tone(1900, 1300, 0.06, v * 0.3, 'square', { pan, rev: 0.3 }); this.noise(0.05, v, 4200, 2400, 'bandpass', { pan, q: 5 }); }
  step(sp) { this.noise(0.09, 0.05 + sp * 0.02, 900, 240, 'lowpass'); this.noise(0.12, 0.025 + sp * 0.01, 5200, 3000, 'bandpass', { at: 0.015 }); }
  servo(pan, d) { this.tone(260 + Math.random() * 120, 520, 0.07, 0.035 / (1 + d * 0.12), 'sawtooth', { pan }); this.noise(0.04, 0.12 / (1 + d * 0.2), 1500, 500, 'bandpass', { pan }); }
  boom(d = 6, s = 1) { const v = s * 1.1 / (1 + d * 0.06); this.noise(0.9, v, 1500, 50, 'lowpass', { rev: 1 }); this.tone(105, 24, 0.7, v, 'sine', { rev: 0.4 }); }
  thunder() { for (let i = 0; i < 4; i++) this.noise(2.2, 0.32 / (i + 1), 260, 40, 'lowpass', { at: 1.1 + i * 0.35, rev: 0.5 }); }
  reload() { this.noise(0.05, 0.3, 2600, 1500, 'bandpass', { q: 5, at: 0.28 }); this.noise(0.07, 0.4, 1700, 900, 'bandpass', { q: 4, at: 1.05 }); this.noise(0.05, 0.4, 3200, 1800, 'bandpass', { q: 5, at: 1.55 }); this.noise(0.05, 0.4, 2400, 1200, 'bandpass', { q: 5, at: 1.66 }); }
  dry() { this.noise(0.03, 0.2, 3200, 2400, 'bandpass', { q: 6 }); }
  hurt() { this.noise(0.16, 0.5, 700, 140, 'lowpass'); this.tone(130, 60, 0.15, 0.3, 'triangle'); }
  emp() { this.tone(70, 1500, 0.14, 0.4, 'sawtooth', { rev: 0.8 }); this.tone(1700, 38, 0.8, 0.45, 'sawtooth', { at: 0.12, rev: 1 }); this.noise(0.7, 0.5, 6000, 180, 'bandpass', { at: 0.12, rev: 1 }); }
  shield(pan) { this.tone(1500 + Math.random() * 500, 620, 0.12, 0.09, 'sine', { pan, rev: 0.4 }); this.noise(0.05, 0.12, 6500, 3800, 'bandpass', { pan, q: 4 }); }
  cannon(pan, d) { const v = 1 / (1 + d * 0.05); this.noise(0.28, v, 2200, 110, 'lowpass', { pan, rev: 1 }); this.tone(125, 34, 0.32, v * 0.9, 'triangle', { pan, rev: 0.4 }); }
  hitmark(kill) { this.tone(kill ? 1300 : 2300, kill ? 650 : 1900, kill ? 0.12 : 0.035, 0.11, 'triangle'); }
  alarm() { for (let i = 0; i < 3; i++) this.tone(430, 610, 0.42, 0.1, 'sawtooth', { at: i * 0.55, rev: 1 }); }
  ping() { this.tone(880, 880, 0.12, 0.08); this.tone(1320, 1320, 0.25, 0.08, 'sine', { at: 0.12 }); }
}
