// Lobby card: the Water Garden in small, its arm swinging round until the road closes.
Arcade.register({
  id: 'folded-steps', title: 'Folded Steps', genre: 'Impossible-architecture puzzle',
  tagline: 'Five hand-built models whose roads only meet from where you stand.',
  hi() { try { const n = Object.keys((JSON.parse(localStorage.getItem('folded-steps-models') || '{}')).done || {}).length; return n ? ['Models solved', n + ' of 5'] : null; } catch (e) { return null; } },
  art(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#6b5743'); g.addColorStop(0.36, '#4e3d2e'); g.addColorStop(0.37, '#3d2415'); g.addColorStop(1, '#22130b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(10,6,3,.28)'; c.beginPath(); c.moveTo(w * 0.1, h * 0.37); c.lineTo(w * 0.2, h * 0.37); c.lineTo(w * 0.34, h); c.lineTo(w * 0.2, h); c.fill();
    const S = Math.min(w / 14.5, h / 13.6), ox = w * 0.5 - S * 1.2, oy = h * 0.53, P = (x, y, z) => [ox + (x - z) * S * 0.866, oy + (x + z) * S * 0.5 - y * S];
    const poly = (p, f) => { c.beginPath(); p.forEach((q, i) => { const [x, y] = P(...q); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.fillStyle = f; c.fill(); };
    const box = (x0, x1, y0, y1, z0, z1, k) => { poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], k[0]); poly([[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]], k[1]); poly([[x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [x1, y0, z0]], k[2]); };
    const lime = ['#f3ead6', '#d9caac', '#8f7d62'], rose = ['#e8cdb4', '#cb9d79', '#7d5638'], wood = ['#4a2c1a', '#351e11', '#1d100a'];
    box(-5.1, 8.1, -3.6, -2.5, -5.1, 4.1, wood); box(-4.5, 7.5, -2.6, -2.5, -4.5, 3.5, ['#6d6a64', '#55524d', '#3b3935']); poly([[-2.5, -2.5, -1.5], [3.5, -2.5, -1.5], [3.5, -2.5, 2.5], [-2.5, -2.5, 2.5]], '#3f8783');
    box(-2.5, -0.5, -2.5, 2.5, -4.5, -3.5, rose); box(-1.5, 0.5, -2.5, 0.5, -3.5, -2.5, lime); box(-0.5, 0.5, -2.5, 0.5, -2.5, -1.5, lime); box(-4.5, -3.5, -2.5, -1.5, -2.5, -1.5, lime);
    // the arm: a quarter turn, a rest, and back
    const u = (t * 0.16) % 2, e = (q) => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); }, a = (1 - e((u - 0.25) * 2.4) + e((u - 1.35) * 2.4)) * Math.PI / 2;
    c.fillStyle = '#c99a45'; c.beginPath(); const [gx, gy] = P(0, -2.3, 0); c.ellipse(gx, gy, S * 0.95, S * 0.55, 0, 0, 7); c.fill(); const [px, py] = P(0, -0.5, 0); c.fillStyle = '#cdbd9f'; c.fillRect(px - S * 0.3, py, S * 0.6, gy - py); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(px + S * 0.05, py, S * 0.25, gy - py);
    const cs = Math.cos(a), sn = Math.sin(a), R = (x, z) => [x * cs + z * sn, z * cs - x * sn], q = [[-1.5, -0.5], [1.5, -0.5], [1.5, 0.5], [-1.5, 0.5]].map(([x, z]) => R(x, z)); q.forEach((m, i) => { const n = q[(i + 1) % 4], nx = m[0] + n[0], nz = m[1] + n[1]; if (nx + nz <= 0.001) return; poly([[m[0], 0.5, m[1]], [n[0], 0.5, n[1]], [n[0], -0.5, n[1]], [m[0], -0.5, m[1]]], nz * (i % 2 ? 0.33 : 1) > nx * (i % 2 ? 0.33 : 1) ? lime[1] : lime[2]); }); poly(q.map(([x, z]) => [x, 0.5, z]), lime[0]);
    box(4.5, 6.5, -2.5, 5.5, -2.5, -0.5, rose); box(4.5, 5.5, -2.5, 3.5, -0.5, 0.5, lime); for (let i = 0; i < 5; i++) box(4.5, 5.5, -2.5, 3.5 - (i + 1) / 5, 0.5 + i / 5, 0.5 + (i + 1) / 5, lime); box(3.5, 5.5, -2.5, 1.5, 1.5, 2.5, rose); box(3.5, 5.5, 1.5, 2.5, 1.5, 2.5, lime);
    const [dx, dy] = P(5.5, 5.5, -1.5); c.fillStyle = '#3f7663'; c.beginPath(); c.ellipse(dx, dy, S * 0.78, S * 0.95, 0, Math.PI, 0); c.fill(); c.fillStyle = '#e6d9be'; c.beginPath(); c.ellipse(dx, dy, S * 0.8, S * 0.42, 0, 0, Math.PI); c.fill(); c.fillStyle = '#d3a24b'; c.fillRect(dx - 1, dy - S * 1.35, 2, S * 0.4);
    for (const [x, y, z, on] of [[5, 0.5, 2.5, 1], [4, -1, 2.5, 0], [6.5, 2, -1, 1], [6.5, 4, -2, 0]]) { const [X, Y] = P(x, y, z); c.fillStyle = on ? '#ffc76f' : '#1c1712'; c.fillRect(X - S * 0.15, Y - S * 0.3, S * 0.3, S * 0.55); }
    const [mx, my] = P(0, 0.5, -2.6); c.fillStyle = '#a8301c'; c.beginPath(); c.moveTo(mx - S * 0.2, my); c.lineTo(mx + S * 0.2, my); c.lineTo(mx + S * 0.09, my - S * 0.62); c.lineTo(mx - S * 0.09, my - S * 0.62); c.fill(); c.fillStyle = '#1f3b4a'; c.beginPath(); c.arc(mx, my - S * 0.72, S * 0.13, 0, 7); c.fill();
  }
});
