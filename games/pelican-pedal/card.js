// Lobby card for Pelican Pedal (the game itself is index.html).
Arcade.register({
  id: 'pelican-pedal', title: 'Pelican Pedal', genre: '3D ride',
  tagline: 'A pelican, a bicycle and thirty fish: three laps of the pier before the kiosk opens.',
  controls: 'A/D steer · Space flap · B bell',
  hi() { let n = 0; try { n = +localStorage.getItem('coinslot-best-pelican-pedal-round') || 0; } catch (e) { /* private mode */ } return n ? ['Best', n.toLocaleString('en-US')] : null; },
  art(c, w, h, t) {
    let g = c.createLinearGradient(0, 0, 0, h * 0.55); g.addColorStop(0, '#3f7fb8'); g.addColorStop(1, '#cfe2ea'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.75)'; for (const [x, y, r] of [[0.2, 0.2, 16], [0.27, 0.17, 22], [0.35, 0.21, 15], [0.78, 0.13, 13], [0.84, 0.11, 18]]) { c.beginPath(); c.ellipse(w * x, h * y, r * 1.5, r * 0.6, 0, 0, 7); c.fill(); }
    c.fillStyle = '#1c6a7a'; c.fillRect(0, h * 0.5, w, h * 0.3); c.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 14; i++) c.fillRect(((i * 61 + t * 14) % (w + 40)) - 20, h * 0.53 + (i % 5) * 9, 14 + (i % 3) * 9, 1.5);
    g = c.createLinearGradient(0, h * 0.76, 0, h); g.addColorStop(0, '#8a6b52'); g.addColorStop(1, '#4b372b'); c.fillStyle = g; c.fillRect(0, h * 0.76, w, h * 0.24); c.strokeStyle = 'rgba(30,18,12,.55)'; c.lineWidth = 1; for (let i = 0; i < 16; i++) { const x = ((i * 28 - t * 46) % (w + 60) + w + 60) % (w + 60) - 30; c.beginPath(); c.moveTo(x, h * 0.76); c.lineTo(x - 14, h); c.stroke(); }
    c.strokeStyle = '#f3efe4'; c.lineWidth = 2.4; for (const y of [0.6, 0.68]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); } for (let i = 0; i < 9; i++) { const x = ((i * 52 - t * 40) % (w + 52) + w + 52) % (w + 52) - 26; c.beginPath(); c.moveTo(x, h * 0.58); c.lineTo(x, h * 0.77); c.stroke(); }
    const x = w * 0.47, y = h * 0.82, a = t * 6, bob = Math.sin(t * 6) * 1.4; c.strokeStyle = '#23292c'; c.lineWidth = 2.6; for (const q of [x - 27, x + 27]) { c.beginPath(); c.arc(q, y, 16, 0, 7); c.stroke(); c.lineWidth = 0.8; for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(q, y); c.lineTo(q + Math.cos(a + k * 1.05) * 15, y + Math.sin(a + k * 1.05) * 15); c.stroke(); } c.lineWidth = 2.6; }
    c.strokeStyle = '#b3202a'; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 27, y); c.lineTo(x - 4, y - 1); c.lineTo(x - 10, y - 26); c.lineTo(x + 18, y - 26); c.lineTo(x - 4, y - 1); c.moveTo(x - 27, y); c.lineTo(x - 10, y - 24); c.moveTo(x + 16, y - 32); c.lineTo(x + 27, y); c.stroke(); c.fillStyle = '#a8763f'; c.fillRect(x + 22, y - 36, 17, 12);
    c.strokeStyle = '#e8853a'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - 5, y - 32 + bob); c.lineTo(x - 10, y - 14); c.lineTo(x - 4 + Math.cos(a) * 7, y - 1 + Math.sin(a) * 7); c.stroke();
    c.fillStyle = '#fbf8f0'; c.beginPath(); c.ellipse(x - 7, y - 42 + bob, 20, 13, -0.35, 0, 7); c.fill(); c.fillStyle = '#25282b'; c.beginPath(); c.moveTo(x - 14, y - 38 + bob); c.lineTo(x - 34, y - 30 + bob); c.lineTo(x - 18, y - 32 + bob); c.fill(); c.strokeStyle = '#fbf8f0'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 7, y - 47 + bob); c.quadraticCurveTo(x + 17, y - 62 + bob, x + 10, y - 77 + bob); c.stroke(); c.beginPath(); c.arc(x + 12, y - 79 + bob, 6.4, 0, 7); c.fillStyle = '#fbf8f0'; c.fill();
    c.fillStyle = '#efa232'; c.beginPath(); c.moveTo(x + 16, y - 79 + bob); c.lineTo(x + 50, y - 72 + bob); c.quadraticCurveTo(x + 32, y - 58 + bob + Math.sin(t * 6 + 1) * 1.5, x + 16, y - 73 + bob); c.fill(); c.strokeStyle = '#7d868c'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x + 16, y - 80 + bob); c.lineTo(x + 51, y - 72 + bob); c.stroke(); c.fillStyle = '#1b1a18'; c.beginPath(); c.arc(x + 14, y - 80 + bob, 1.5, 0, 7); c.fill(); c.lineCap = 'butt';
  }
});
