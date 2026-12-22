// Lobby card for Cargo Deck (the game itself is index.html).
Arcade.register({
  id: 'cargo-deck', title: 'Cargo Deck', genre: 'First-person shooter',
  tagline: 'Four against four on the deck of a container ship at sea. The crane keeps moving the cover.',
  art(c, w, h, t) {
    const roll = Math.sin(t * 0.7) * 0.012, hz = h * 0.56, g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#2f6fa8'); g.addColorStop(1, '#c6d9e2'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.82)'; for (let i = 0; i < 4; i++) { const x = ((i * 0.31 + t * 0.006) % 1.3 - 0.15) * w, y = hz * (0.42 + 0.13 * (i % 3)), s = w * (0.05 + 0.018 * (i % 2)); c.beginPath(); c.arc(x, y, s * 0.55, Math.PI, 0); c.arc(x + s * 0.7, y, s * 0.8, Math.PI, 0); c.arc(x + s * 1.5, y, s * 0.5, Math.PI, 0); c.fill(); }
    // sea, leaning with the roll
    c.save(); c.translate(w / 2, hz); c.rotate(roll); const q = c.createLinearGradient(0, 0, 0, h * 0.3); q.addColorStop(0, '#2b6480'); q.addColorStop(1, '#0d3a4d'); c.fillStyle = q; c.fillRect(-w, 0, w * 2, h); c.strokeStyle = 'rgba(235,245,245,.55)'; c.lineWidth = Math.max(1, h * 0.006); for (let i = 0; i < 16; i++) { const y = h * 0.02 + (i % 6) * h * 0.024, x = ((i * 0.173 + t * 0.03) % 1.2 - 0.6) * w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w * 0.02, y - h * 0.008, x + w * 0.045, y); c.stroke(); } c.restore();
    // deck and stacks
    c.fillStyle = '#7d3226'; c.fillRect(0, h * 0.74, w, h * 0.26); c.fillStyle = '#5d6f62'; c.fillRect(w * 0.04, h * 0.68, w * 0.38, h * 0.09); c.fillRect(w * 0.6, h * 0.68, w * 0.38, h * 0.09);
    const box = (x, y, bw, bh, col) => { c.fillStyle = col; c.fillRect(x, y, bw, bh); c.fillStyle = 'rgba(0,0,0,.2)'; for (let k = 0; k < 9; k++) c.fillRect(x + bw * (0.05 + k * 0.105), y + bh * 0.08, bw * 0.035, bh * 0.84); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y, bw, bh * 0.06); }, bw = w * 0.17, bh = h * 0.15;
    box(w * 0.05, h * 0.53, bw, bh, '#1c7472'); box(w * 0.05, h * 0.38, bw, bh, '#d9d3c0'); box(w * 0.24, h * 0.53, bw, bh, '#c9962c'); box(w * 0.8, h * 0.53, bw, bh, '#a8392a'); box(w * 0.8, h * 0.38, bw, bh, '#22406f'); box(w * 0.61, h * 0.53, bw, bh, '#4e93b4');
    // crane and its load
    const a = Math.sin(t * 0.45), tx = w * (0.5 + a * 0.2), ly = h * (0.27 + 0.03 * Math.cos(t * 0.9)); c.fillStyle = '#d9c48f'; c.fillRect(w * 0.475, h * 0.3, w * 0.05, h * 0.46); c.fillRect(w * 0.455, h * 0.25, w * 0.09, h * 0.08); c.strokeStyle = '#d9c48f'; c.lineWidth = w * 0.014; c.beginPath(); c.moveTo(w * 0.5, h * 0.27); c.lineTo(tx, -h * 0.02); c.stroke(); c.strokeStyle = '#23292e'; c.lineWidth = Math.max(1, w * 0.003); c.beginPath(); c.moveTo(tx, 0); c.lineTo(tx, ly - h * 0.05); c.moveTo(tx - bw * 0.45, ly); c.lineTo(tx, ly - h * 0.05); c.lineTo(tx + bw * 0.45, ly); c.stroke(); box(tx - bw / 2, ly, bw, bh, '#d9682a');
    // rail
    c.strokeStyle = '#ece8dc'; c.lineWidth = Math.max(1.5, h * 0.011); c.beginPath(); for (const y of [0.85, 0.915]) { c.moveTo(0, h * y); c.lineTo(w, h * y); } for (let i = 0; i <= 9; i++) { c.moveTo(w * i / 9, h * 0.85); c.lineTo(w * i / 9, h); } c.stroke();
  },
  hi() { const n = Arcade.best ? Arcade.best('cargo-deck') : +localStorage.getItem('coinslot-best-cargo-deck') || 0; return n ? ['BEST', n.toLocaleString('en-US')] : null; }
});
