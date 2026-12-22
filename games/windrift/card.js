// Lobby card for 风驰 Windrift (the game itself is index.html + src/).
Arcade.register({
  id: 'windrift', title: '风驰 Windrift', genre: 'Racing',
  tagline: 'Three laps of a cliff road after the rain. Hold the drift, let go, and the road pays you back in speed.',
  controls: '↑↓←→ drive · Shift drift',
  hi() {
    try { const v = parseFloat(localStorage.getItem('windrift-best-coast-race')); if (isFinite(v) && v > 0) return ['BEST', Math.floor(v / 60) + ':' + (v % 60).toFixed(2).padStart(5, '0')]; } catch (e) { /* storage blocked */ }
    return null;
  },
  art(c, w, h, t) {
    const y0 = h * 0.5, sx = w * 0.3, sy = h * 0.34;
    let g = c.createLinearGradient(0, 0, 0, y0); g.addColorStop(0, '#5f86ab'); g.addColorStop(0.6, '#c9b9a4'); g.addColorStop(1, '#f6d29a'); c.fillStyle = g; c.fillRect(0, 0, w, y0 + 1);
    g = c.createRadialGradient(sx, sy, 0, sx, sy, h * 0.55); g.addColorStop(0, 'rgba(255,246,214,1)'); g.addColorStop(0.1, 'rgba(255,226,160,.85)'); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // headland and sea
    c.fillStyle = '#a8957f'; c.beginPath(); c.moveTo(w * 0.02, y0); c.lineTo(w * 0.1, h * 0.43); c.lineTo(w * 0.17, h * 0.4); c.lineTo(w * 0.24, h * 0.45); c.lineTo(w * 0.31, y0); c.fill();
    g = c.createLinearGradient(0, y0, 0, h); g.addColorStop(0, '#d2b48a'); g.addColorStop(0.3, '#5f8790'); g.addColorStop(1, '#1f4a56'); c.fillStyle = g; c.fillRect(0, y0, w, h - y0);
    c.fillStyle = 'rgba(255,238,190,.9)'; for (let i = 0; i < 46; i++) { const k = i / 46, a = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 2.4), ww = w * (0.008 + 0.03 * k) * a; c.fillRect(sx + Math.sin(i * 7.1) * w * (0.015 + 0.08 * k) - ww / 2, y0 + 1 + k * h * 0.42, ww, Math.max(1, h * 0.005)); }
    // hill, village arch and tower
    c.fillStyle = '#8b7a4c'; c.beginPath(); c.moveTo(w * 0.42, y0 + h * 0.02); c.quadraticCurveTo(w * 0.62, h * 0.36, w * 0.8, h * 0.24); c.lineTo(w, h * 0.12); c.lineTo(w, h); c.lineTo(w * 0.3, h); c.quadraticCurveTo(w * 0.4, h * 0.7, w * 0.42, y0 + h * 0.02); c.fill();
    c.fillStyle = '#c9b28c'; c.fillRect(w * 0.72, h * 0.2, w * 0.045, h * 0.3); c.fillRect(w * 0.77, h * 0.34, w * 0.15, h * 0.16); c.fillStyle = '#b9562f'; c.beginPath(); c.moveTo(w * 0.712, h * 0.2); c.lineTo(w * 0.742, h * 0.14); c.lineTo(w * 0.773, h * 0.2); c.fill(); c.fillRect(w * 0.762, h * 0.32, w * 0.166, h * 0.025);
    c.fillStyle = '#4a3b2c'; c.beginPath(); c.arc(w * 0.845, h * 0.46, w * 0.036, Math.PI, 0); c.lineTo(w * 0.881, h * 0.5); c.lineTo(w * 0.809, h * 0.5); c.fill();
    // road sweeping toward us
    c.fillStyle = '#3f3c3a'; c.beginPath(); c.moveTo(w * 0.81, h * 0.5); c.quadraticCurveTo(w * 0.46, h * 0.56, w * 0.14, h); c.lineTo(w * 1.02, h); c.quadraticCurveTo(w * 0.8, h * 0.62, w * 0.88, h * 0.5); c.fill();
    c.strokeStyle = '#e9dfca'; c.lineWidth = Math.max(1, h * 0.008); c.beginPath(); c.moveTo(w * 0.8, h * 0.505); c.quadraticCurveTo(w * 0.47, h * 0.57, w * 0.17, h); c.stroke();
    g = c.createLinearGradient(0, h * 0.7, 0, h); g.addColorStop(0, 'rgba(246,206,146,.75)'); g.addColorStop(1, 'rgba(120,150,170,.35)'); c.fillStyle = g; c.beginPath(); c.ellipse(w * 0.4, h * 0.87, w * 0.12, h * 0.05, -0.2, 0, 7); c.fill();
    // pine
    c.strokeStyle = '#3b2a1e'; c.lineWidth = w * 0.009; c.beginPath(); c.moveTo(w * 0.955, h * 0.66); c.quadraticCurveTo(w * 0.94, h * 0.4, w * 0.95, h * 0.2); c.stroke(); c.fillStyle = '#39492a'; for (const [x, y, r] of [[0.89, 0.2, 0.05], [0.95, 0.15, 0.065], [1.01, 0.19, 0.055]]) { c.beginPath(); c.ellipse(w * x, h * y, w * r, h * 0.07, 0, 0, 7); c.fill(); }
    // the car, tail out, smoke behind
    const k = w / 320, dx = Math.sin(t * 0.9), px = w * 0.6 + dx * 7 * k, py = h * 0.78;
    for (let i = 0; i < 12; i++) { const p = (t * 0.55 + i / 12) % 1; c.fillStyle = `rgba(236,226,212,${0.3 * (1 - p)})`; c.beginPath(); c.arc(px - (22 + p * 62) * k, py + (8 + Math.sin(i * 4) * 4 - p * 12) * k, (4 + p * 14) * k, 0, 7); c.fill(); }
    c.save(); c.translate(px, py); c.rotate(-0.07 + dx * 0.02); c.scale(k, k);
    c.fillStyle = 'rgba(20,14,10,.5)'; c.beginPath(); c.ellipse(0, 15, 37, 6, 0, 0, 7); c.fill();
    c.fillStyle = '#17151a'; c.fillRect(-31, -2, 11, 18); c.fillRect(20, -2, 11, 18);
    c.fillStyle = '#b3201d'; c.beginPath(); c.moveTo(-33, 8); c.bezierCurveTo(-35, -14, -18, -13, -12, -8); c.lineTo(12, -8); c.bezierCurveTo(18, -13, 35, -14, 33, 8); c.quadraticCurveTo(0, 14, -33, 8); c.fill();
    c.fillStyle = '#e4483a'; c.beginPath(); c.ellipse(-22, -7, 8, 2.6, -0.3, 0, 7); c.fill(); c.fillStyle = '#efe6d2'; c.fillRect(-4, -9, 8, 19); c.fillStyle = '#ff5a3c'; for (const x of [-26, 26]) { c.beginPath(); c.arc(x, 1, 2.6, 0, 7); c.fill(); }
    c.strokeStyle = '#d9d6cf'; c.lineWidth = 1.6; for (const x of [-11, 11]) { c.beginPath(); c.moveTo(x - 6, -8); c.lineTo(x - 5, -18); c.quadraticCurveTo(x, -22, x + 5, -18); c.lineTo(x + 6, -8); c.stroke(); } c.fillStyle = '#efe6d2'; c.beginPath(); c.arc(-11, -14, 4.6, 0, 7); c.fill(); c.fillStyle = '#b3201d'; c.fillRect(-12, -18.6, 2, 9);
    c.restore();
  }
});
