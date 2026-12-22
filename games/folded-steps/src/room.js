// The room around the model: a long oak table under a window, the wall behind it, and what a model maker
// leaves lying about. It is shared by every level and only ever seen out of focus.
import { THREE, rng } from '../../../arcade/gfx/kit.js';
import { Bucket, box, cyl, lathe, place, pot, tree, foliage, B, gear } from './parts.js';

// The sun comes through a window outside the picture: its panes are drawn into the light on table and wall.
function gobo(m) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      float gobo(vec2 p){ vec2 q = (p - 0.5) * 34.0; q.x += 0.8; vec2 a = abs(fract((q + vec2(6.5, 6.5)) / 13.0) - 0.5) * 13.0; vec2 n = floor((q + 6.5) / 13.0);
        float pane = (1.0 - smoothstep(5.75, 6.25, a.x)) * (1.0 - smoothstep(5.75, 6.25, a.y)); return pane * step(abs(n.x), 1.5) * step(-1.5, n.y) * step(n.y, 1.5); }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;', 'directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) * gobo(vDirectionalShadowCoord[ i ].xy) : 1.0;'));
  }; m.customProgramCacheKey = () => 'gobo'; return m;
}
export function buildRoom(mats) {
  const root = new THREE.Group(), b = new Bucket(), leaves = [], r = rng(12); root.rotation.y = Math.PI / 4;    // x runs across the picture, z towards us
  gobo(mats.table); gobo(mats.wall);
  // table boards
  const back = -8.6; for (let i = 0; i < 24; i++) { const w = 1.9, g = box(70, 0.3, w - 0.012, 0.02), z = back + 0.5 + (i + 0.5) * w; b.add('table', g, place((r() - 0.5) * 3, -0.15, z), 0.16); }
  b.add('wall', new THREE.PlaneGeometry(80, 40), place(0, 12, back + 0.42), 0.12);
  // rolled drawings, a ruler, stone samples, spare gears, a fern
  const roll = (x, z, a, L, rr) => { b.add('paper', new THREE.CylinderGeometry(rr, rr, L, 28, 1, false), place(x, rr, z, 0, a, Math.PI / 2)); b.add('dark', cyl(rr * 0.82, rr * 0.82, L + 0.01, 24), place(x, rr, z, 0, a, Math.PI / 2)); b.add('clay', cyl(rr + 0.012, rr + 0.012, 0.09, 24), place(x, rr, z, 0, a, Math.PI / 2)); };
  roll(-9.2, -4.6, 0.22, 7, 0.34); roll(-9.8, -3.75, 0.13, 6.2, 0.28); roll(-9.4, -4.2, 0.2, 5.6, 0.25);
  B(b, 'paper', 6.2, 0.012, 4.4, 9.6, 0.01, 5.4, 0, 0.2); B(b, 'paper', 5.2, 0.012, 3.8, 9.9, 0.024, 5.9, 0, -0.08); B(b, 'brass', 5.4, 0.05, 0.42, 9.2, 0.06, 5.2, 0.01, 0.34);
  [['path', 0.9], ['bodyO', 0.75], ['slate', 0.8], ['clay', 0.6]].forEach(([m, s], i) => b.add(m === 'path' ? 'pathO' : m, box(1.5, s * 0.5, 1.1, 0.03), place(9.4 + (i % 2) * 1.75, s * 0.25, -4.4 + (i >> 1) * 1.45, 0, 0.1 * (i - 1.5), 0)));
  b.add('brass', gear(0.8, 26, 0.16, 0.18, 5), place(-8.8, 0.08, 4.6, 0, 0.3, 0)); b.add('brass', gear(0.45, 16, 0.14, 0.12, 4), place(-7.55, 0.07, 5.3)); b.add('brass', cyl(0.06, 0.06, 2.2, 12), place(-9.3, 0.06, 6.1, 0, 0.7, Math.PI / 2));
  const y = pot(b, -6.6, 0, -6.6, 0.85, 1.3); tree(b, leaves, -6.6, y, -6.6, 3.6, 4, { n: 330, size: 3.4 });
  b.add('body2O', lathe([[0.001, 0], [0.5, 0], [0.56, 0.05], [0.6, 0.9], [0.56, 0.94], [0.5, 0.9], [0.48, 0.12], [0.001, 0.1]], 40), place(8.2, 0, -6.4)); for (let i = 0; i < 7; i++) b.add(i % 2 ? 'walnut' : 'iron', cyl(0.045, 0.045, 1.7 + r() * 0.5, 8), place(8.2 + (r() - 0.5) * 0.4, 1.1, -6.4 + (r() - 0.5) * 0.4, (r() - 0.5) * 0.45, 0, (r() - 0.5) * 0.45));
  const white = (g) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a[i * 4 + 3] = 0.8; g.setAttribute('gi', new THREE.BufferAttribute(a, 4)); };
  for (const m of b.build(mats, root, null)) { white(m.geometry); if (m.material === mats.wall || m.material === mats.table) m.castShadow = false; } foliage(leaves, mats.leaf, root, null);
  return root;
}
