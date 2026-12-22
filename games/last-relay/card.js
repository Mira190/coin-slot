// Lobby card for Last Relay (the game itself is index.html).
Arcade.register({
  id: 'last-relay', title: 'Last Relay', genre: 'First-person shooter',
  tagline: 'Hold one rain-soaked yard against robot dogs, a shielded siege machine and a drone swarm until the uplink is done.',
  art(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2733'); g.addColorStop(0.52, '#6b5560'); g.addColorStop(0.62, '#c98a63'); g.addColorStop(0.63, '#191d21'); g.addColorStop(1, '#0c0f12');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#20262c'; for (let i = 0; i < 9; i++) { const x = i * w / 8 - w * 0.05, k = 0.16 + 0.14 * Math.abs(Math.sin(i * 2.3)); c.fillRect(x, h * (0.63 - k), w * 0.1, h * k); }
    // mast
    const x = w * 0.62; c.strokeStyle = '#0d1114'; c.lineWidth = Math.max(1, w * 0.004); c.beginPath(); c.moveTo(x - w * 0.012, h * 0.7); c.lineTo(x - w * 0.006, h * 0.12); c.moveTo(x + w * 0.012, h * 0.7); c.lineTo(x + w * 0.006, h * 0.12);
    for (let i = 0; i < 12; i++) { const y = h * (0.14 + i * 0.046), s = i % 2 ? 1 : -1; c.moveTo(x - s * w * 0.009, y); c.lineTo(x + s * w * 0.009, y + h * 0.046); } c.stroke();
    c.fillStyle = '#11161a'; c.fillRect(x - w * 0.07, h * 0.65, w * 0.14, h * 0.1);
    const on = Math.sin(t * 3) > 0.2 ? 1 : 0.2, b = c.createRadialGradient(x, h * 0.11, 0, x, h * 0.11, h * 0.1); b.addColorStop(0, `rgba(255,80,50,${on})`); b.addColorStop(1, 'rgba(255,60,40,0)'); c.fillStyle = b; c.fillRect(x - h * 0.1, 0, h * 0.2, h * 0.22);
    // swarm
    c.fillStyle = '#0b0e11'; for (let i = 0; i < 26; i++) { const a = t * 0.5 + i * 1.7, px = w * (0.3 + 0.17 * Math.cos(a) + 0.03 * Math.sin(i * 5)), py = h * (0.3 + 0.12 * Math.sin(a * 1.3 + i)); c.fillRect(px - w * 0.009, py, w * 0.018, h * 0.005); c.fillRect(px - w * 0.003, py, w * 0.006, h * 0.012); }
    // floodlight on wet ground, rain
    const f = c.createRadialGradient(w * 0.34, h * 0.8, 0, w * 0.34, h * 0.8, w * 0.32); f.addColorStop(0, 'rgba(255,190,120,.5)'); f.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = f; c.fillRect(0, h * 0.63, w, h * 0.37);
    c.strokeStyle = 'rgba(190,205,220,.22)'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 60; i++) { const rx = (i * 97.3 % 100) / 100 * w, ry = ((i * 53.7 % 100) / 100 + t * 1.6) % 1 * h; c.moveTo(rx, ry); c.lineTo(rx - w * 0.004, ry + h * 0.05); } c.stroke();
  },
  hi() { const n = Arcade.best ? Arcade.best('last-relay') : +localStorage.getItem('coinslot-best-last-relay') || 0; return n ? ['BEST', n.toLocaleString('en-US')] : null; }
});
