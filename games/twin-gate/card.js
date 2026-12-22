// Lobby card for 双门 Twin Gate: the two gates across the canal, the diver between them, and the water under both.
Arcade.register({
  id: 'twin-gate', title: '双门 Twin Gate', genre: 'First-person puzzle',
  tagline: 'A flooded power hall, a projector, two linked gates. Walk in one, come out of the other.',
  controls: 'Mouse look · click gates · WASD · E lift',
  art(c, w, h, t) {
    const y0 = h * 0.7, g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#6b665a'); g.addColorStop(0.5, '#37352f'); g.addColorStop(1, '#1d1d1a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(15,14,12,.55)'; c.lineWidth = Math.max(1, w * 0.004); for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(w * i / 6, 0); c.lineTo(w * i / 6, y0); c.stroke(); } c.beginPath(); c.moveTo(0, h * 0.34); c.lineTo(w, h * 0.34); c.stroke();
    c.fillStyle = 'rgba(15,14,12,.6)'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(w * ((i % 6) / 6 + 0.04), h * (i < 6 ? 0.1 : 0.46), w * 0.005, 0, 7); c.fill(); }
    // window and its shaft
    c.fillStyle = '#fff0d2'; c.fillRect(w * 0.36, h * 0.05, w * 0.16, h * 0.17); c.strokeStyle = '#2a2824'; c.lineWidth = w * 0.004; for (let i = 0; i <= 3; i++) { c.beginPath(); c.moveTo(w * (0.36 + i * 0.0533), h * 0.05); c.lineTo(w * (0.36 + i * 0.0533), h * 0.22); c.stroke(); } c.beginPath(); c.moveTo(w * 0.36, h * 0.135); c.lineTo(w * 0.52, h * 0.135); c.stroke();
    const s = c.createLinearGradient(w * 0.44, h * 0.1, w * 0.7, y0); s.addColorStop(0, 'rgba(255,226,176,.34)'); s.addColorStop(1, 'rgba(255,226,176,0)'); c.fillStyle = s; c.beginPath(); c.moveTo(w * 0.36, h * 0.05); c.lineTo(w * 0.52, h * 0.05); c.lineTo(w * 0.86, y0); c.lineTo(w * 0.6, y0); c.fill();
    const wg = c.createLinearGradient(0, y0, 0, h); wg.addColorStop(0, '#12150f'); wg.addColorStop(1, '#050706'); c.fillStyle = wg; c.fillRect(0, y0, w, h - y0);
    const arch = (x, y, a, b) => { c.beginPath(); c.moveTo(x - a, y); c.lineTo(x - a, y - b + a); c.arc(x, y - b + a, a, Math.PI, 0); c.lineTo(x + a, y); c.closePath(); };
    const gate = (x, a, b, col, rgb) => {
      c.fillStyle = '#a5532f'; c.fillRect(x - a * 1.6, y0 - b * 1.22, a * 3.2, b * 1.22); c.fillStyle = 'rgba(70,130,105,.45)'; c.fillRect(x + a * 1.1, y0 - b * 1.1, a * 0.2, b * 0.5);
      c.save(); c.shadowColor = col; c.shadowBlur = w * 0.05; c.fillStyle = '#2b2d28'; arch(x, y0, a, b); c.fill(); c.strokeStyle = col; c.lineWidth = w * 0.008; for (let k = 0; k < 2; k++) c.stroke(); c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = w * 0.002; c.stroke(); c.restore();
      c.save(); c.globalAlpha = 0.55; c.strokeStyle = col; c.lineWidth = w * 0.005; c.beginPath(); for (const e of [-1, 1]) for (let i = 0; i <= 14; i++) { const v = i / 14, q = x + e * a + Math.sin(v * 16 + t * 2.2 + e) * w * 0.004; i ? c.lineTo(q, y0 + v * b * 0.62) : c.moveTo(q, y0); } c.stroke(); c.restore();
      const f = c.createRadialGradient(x, y0 - b * 0.5, 0, x, y0 - b * 0.5, b * 1.4); f.addColorStop(0, `rgba(${rgb},.28)`); f.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = f; c.fillRect(x - b * 1.4, y0 - b * 1.9, b * 2.8, b * 2.8);
    };
    gate(w * 0.17, w * 0.085, h * 0.46, '#4fe6a6', '79,230,166'); gate(w * 0.68, w * 0.07, h * 0.39, '#ff5a35', '255,90,53');
    // the diver
    const x = w * 0.82, k = h * 0.36, y = y0 + h * 0.005; c.fillStyle = '#7d7460'; c.fillRect(x - k * 0.13, y - k * 0.42, k * 0.11, k * 0.4); c.fillRect(x + k * 0.02, y - k * 0.42, k * 0.11, k * 0.4); c.beginPath(); c.ellipse(x, y - k * 0.55, k * 0.17, k * 0.2, 0, 0, 7); c.fill(); c.fillStyle = '#3a2b1c'; c.fillRect(x - k * 0.16, y - k * 0.05, k * 0.15, k * 0.05); c.fillRect(x + k * 0.01, y - k * 0.05, k * 0.15, k * 0.05);
    c.strokeStyle = '#8b816b'; c.lineWidth = k * 0.09; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + k * 0.04, y - k * 0.62); c.lineTo(x - k * 0.04, y - k * 0.46); c.lineTo(x - k * 0.24, y - k * 0.52); c.stroke(); c.fillStyle = '#c98a3a'; c.fillRect(x - k * 0.44, y - k * 0.57, k * 0.24, k * 0.07); c.fillStyle = '#7df0c0'; c.fillRect(x - k * 0.38, y - k * 0.56, k * 0.14, k * 0.022);
    const cg = c.createRadialGradient(x - k * 0.05, y - k * 0.95, 0, x, y - k * 0.88, k * 0.17); cg.addColorStop(0, '#f0b070'); cg.addColorStop(1, '#7a3a1c'); c.fillStyle = cg; c.beginPath(); c.ellipse(x, y - k * 0.72, k * 0.2, k * 0.06, 0, 0, 7); c.fill(); c.beginPath(); c.arc(x, y - k * 0.88, k * 0.14, 0, 7); c.fill(); c.fillStyle = '#16110c'; c.strokeStyle = '#e0a24a'; c.lineWidth = k * 0.022; c.beginPath(); c.arc(x - k * 0.06, y - k * 0.88, k * 0.055, 0, 7); c.fill(); c.stroke();
  },
  hi() { try { const s = +localStorage.getItem('twin-gate-best'); return s ? ['BEST', Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')] : null; } catch (e) { return null; } }
});
