// Drives the loading screen (#load.ld, styled by loader.css). Include right after that element.
//   Arcade.paint()          resolves once the browser has had a chance to paint
//   Arcade.fonts([...], ms) waits for web fonts that get drawn into textures, but never for long
//   Arcade.fail(text)       stops the loader and offers a retry; used for lost contexts and boot errors
(function () {
  'use strict';
  const A = window.Arcade = window.Arcade || {}, box = document.getElementById('load'), text = document.getElementById('loadT');
  const loading = () => document.body.dataset.mode === 'load';
  // background tabs get no animation frames, so a timer keeps the build going there
  A.paint = () => new Promise((r) => { A.building = true; let done = false; const go = () => { if (!done) { done = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 120); });
  A.fonts = async (list, ms = 1500) => {
    const sheets = [...document.querySelectorAll('link[rel=stylesheet][media=print]')].map((l) => new Promise((r) => { l.addEventListener('load', r); l.addEventListener('error', r); }));
    const all = Promise.all(sheets).then(() => Promise.all(list.map((f) => document.fonts.load(f))));
    await Promise.race([all, new Promise((r) => setTimeout(r, ms))]).catch(() => {});
  };
  A.fail = (msg) => {
    if (!box) return;
    document.body.dataset.mode = 'load'; box.classList.add('bad'); text.textContent = msg;
    if (!box.querySelector('p')) {
      const p = document.createElement('p'), again = document.createElement('button'), back = document.createElement('a');
      again.type = 'button'; again.textContent = 'Try again'; again.onclick = () => location.reload();
      back.href = '../../'; back.textContent = 'All games'; p.append(again, back); text.after(p); again.focus({ preventScroll: true });
    }
  };
  // a script that never arrives, or throws while the game is still loading
  addEventListener('error', (e) => {
    if (!loading()) return;
    if (e.target && e.target.tagName === 'SCRIPT') A.fail('Part of the game did not download. Check the connection and try again.');
    else if (e.error) A.fail('The game could not start on this device.');
  }, true);
  addEventListener('unhandledrejection', () => { if (loading()) A.fail('The game could not start on this device.'); });
  setTimeout(() => { if (loading() && !box.classList.contains('bad') && !A.building) text.textContent = 'Still downloading. The connection is slow.'; }, 9000);
})();
