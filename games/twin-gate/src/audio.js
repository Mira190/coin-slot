// Every sound is synthesised: a wet concrete hall, water, machinery waking up, two discharge lamps.
export class Sound {
  constructor() { this.muted = false; try { this.muted = localStorage.getItem('coinslot-muted') === 'true'; } catch (e) { /* ignore */ } }
  start() {
    if (this.c) { this.c.resume(); return; } let c; try { c = this.c = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; this.master.connect(comp); comp.connect(c.destination);
    this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); let lp = 0; for (let i = 0; i < q.length; i++) { const s = i / c.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * Math.max(0.12, 0.7 - s * 0.35); q[i] = lp * Math.exp(-s * 1.9) * Math.min(1, s * 60); } }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const g = c.createGain(); g.gain.value = 0.55; this.rev.connect(g); g.connect(this.master);
    this.air = this.bed(210, 0.4, 0.035); this.jet = this.bed(2100, 0.35, 0); this.low = this.bed(320, 0.5, 0); this.hum = this.osc(47, 'sawtooth', 260); this.gate = [this.osc(100, 'sawtooth', 900), this.osc(149, 'square', 620)];
  }
  bed(f, q, v) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = v; s.connect(b); b.connect(g); g.connect(this.master); s.start(0, Math.random()); return { g, b }; }
  osc(f, type, cut) { const c = this.c, o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = cut; g.gain.value = 0; o.connect(b); b.connect(g); g.connect(this.master); g.connect(this.rev); o.start(); return { g, o, b }; }
  level(v, x, f) { if (!this.c) return; const t = this.c.currentTime; v.g.gain.setTargetAtTime(x, t, 0.12); if (f && v.o) v.o.frequency.setTargetAtTime(f, t, 0.15); }
  setMuted(m) { this.muted = m; try { localStorage.setItem('coinslot-muted', m); } catch (e) { /* ignore */ } if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  out(n, rev, pan) { const c = this.c, p = c.createStereoPanner(); p.pan.value = pan || 0; n.connect(p); p.connect(this.master); if (rev) { const r = c.createGain(); r.gain.value = rev; p.connect(r); r.connect(this.rev); } }
  noise(dur, vol, f0, f1, type = 'lowpass', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.Q.value = o.q || 0.7; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(o.in ? 0.0008 : vol, t); if (o.in) g.gain.exponentialRampToValueAtTime(vol, t + o.in); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(b); b.connect(g); this.out(g, o.rev ?? 0.5, o.pan); s.start(t, Math.random()); s.stop(t + dur); }
  tone(f0, f1, dur, vol, type = 'sine', o = {}) { const c = this.c; if (!c) return; const t = c.currentTime + (o.at || 0), s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(g); this.out(g, o.rev ?? 0.5, o.pan); s.start(t); s.stop(t + dur); }
  fire(i) { this.noise(0.12, 0.5, 5200, 900, 'bandpass', { q: 1.5 }); this.tone(i ? 520 : 760, i ? 130 : 210, 0.22, 0.28, 'sawtooth'); }
  open(i) { this.noise(0.7, 0.35, 700, 3200, 'bandpass', { q: 2, in: 0.06 }); this.tone(i ? 98 : 147, i ? 196 : 294, 0.6, 0.3, 'triangle'); this.tone(i ? 294 : 440, i ? 293 : 439, 1.3, 0.09, 'sine', { rev: 1 }); }
  miss() { this.noise(0.16, 0.28, 3000, 500, 'bandpass', { q: 1 }); this.tone(190, 90, 0.12, 0.2, 'square'); }
  cross(v) { this.noise(0.45, 0.25 + Math.min(0.4, v * 0.025), 380, 2400, 'bandpass', { q: 0.9, in: 0.05 }); this.tone(82, 164, 0.35, 0.3); }
  step() { this.noise(0.09, 0.2, 900 + Math.random() * 400, 180, 'lowpass', { rev: 0.35 }); this.noise(0.05, 0.06, 4200, 2600, 'bandpass', { at: 0.015, rev: 0.4 }); }
  land(v) { this.noise(0.18, Math.min(0.7, v * 0.05), 500, 70); this.tone(82, 38, 0.16, Math.min(0.5, v * 0.04)); }
  thud(v) { this.noise(0.12, Math.min(0.6, v * 0.09), 1200, 120, 'lowpass', { rev: 0.9 }); this.tone(130, 52, 0.25, Math.min(0.6, v * 0.09), 'triangle', { rev: 0.9 }); }
  clunk(on) { this.noise(0.06, 0.5, 2200, 500, 'lowpass', { rev: 0.9 }); this.tone(on ? 140 : 100, on ? 70 : 60, 0.2, 0.5, 'triangle', { rev: 0.9 }); }
  bell() { for (const [f, v] of [[660, 0.2], [1320, 0.08], [1782, 0.05]]) this.tone(f, f * 0.998, 1.5, v, 'sine', { rev: 1 }); }
  door() { this.noise(1.3, 0.25, 240, 160, 'bandpass', { q: 1.4, in: 0.1, rev: 0.9 }); }
  splash() { this.noise(0.9, 0.8, 1800, 260, 'lowpass', { rev: 0.9 }); this.noise(0.4, 0.4, 5000, 2000, 'highpass'); }
  drip() { this.tone(1100 + Math.random() * 700, 2300, 0.05, 0.05, 'sine', { rev: 1.6, pan: Math.random() * 1.4 - 0.7 }); }
}
