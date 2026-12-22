// Building blocks for a walkable place that has to run fast. See docs/fps-playbook.md.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Collects static geometry into one mesh per material and `size` m square, so what is out of view, or out of a
// lamp's reach, is not drawn. One mesh per material for the whole map is the slow way: it is always all drawn.
export class Squares {
  constructor(hx, hz, size = 24, dz = 0) { Object.assign(this, { hx, hz, size, dz }); this.bins = new Map(); this.mid = new THREE.Vector3(); }
  add(g, mat) {
    g.computeBoundingBox(); const c = g.boundingBox.getCenter(this.mid), s = this.size;
    const k = Math.abs(c.x) > this.hx + 6 || Math.abs(c.z) > this.hz + 6 ? 'far' : Math.floor((c.x + this.hx) / s) + ',' + Math.floor((c.z + this.hz + this.dz) / s);
    let m = this.bins.get(mat); if (!m) this.bins.set(mat, m = new Map()); if (!m.has(k)) m.set(k, []); m.get(k).push(g);
  }
  build(scene, each) {
    for (const [mat, squares] of this.bins) for (const list of squares.values()) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; each?.(m, mat); scene.add(m); }
    this.bins.clear();
  }
}

// Shadow maps of a place that does not move are drawn once. While something moves, one of the `live` lights is
// redrawn each frame. Leave the sun out of those: it covers the whole map, so redrawing it is a hitch.
export class StillShadows {
  constructor(lights, live = lights) { this.lights = live; this.turn = this.after = 0; for (const l of lights) { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; } }
  update(moving) { const L = this.lights; if (moving) this.after = L.length; if (this.after > 0) { this.after--; L[this.turn++ % L.length].shadow.needsUpdate = true; } }   // once round after the last move, to clear it away
}

// Draws solid things from near to far, so that what ends up hidden is rejected before it is shaded. three.js sorts by
// material and by the middle of an object, which says little about a square 24 m wide: this goes by the nearest corner.
// Things without a fixed place (machines, the gun) come first. Give the sky a high renderOrder, so it only fills gaps.
export function nearFirst(stage) {
  const { renderer, camera } = stage, box = new WeakMap(), dist = new Map(), eye = new THREE.Vector3(); let frame = -1;
  const far = (o) => {
    let d = dist.get(o); if (d !== undefined) return d;
    if (o.isInstancedMesh || o.matrixAutoUpdate) d = 0;
    else { let b = box.get(o); if (!b) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.set(o, b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } d = b.distanceToPoint(eye); }
    dist.set(o, d); return d;
  };
  renderer.setOpaqueSort((a, b) => {
    if (frame !== renderer.info.render.frame) { frame = renderer.info.render.frame; dist.clear(); eye.setFromMatrixPosition(camera.matrixWorld); }
    return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || far(a.object) - far(b.object) || a.material.id - b.material.id || a.id - b.id;
  });
}

// Lamps that never change, compiled into every lit material of the page: diffuse light only, a few operations each
// instead of a full light. Call once, after stage.js is loaded and before the first material compiles.
//   lamps  [x, y, z, colour, power, reach, indoors 0|1]
//   sky    GLSL functions: float indoors(vec3 p) and float skyOpen(vec3 p, float indoors), both 0..1 in world metres;
//          skyOpen keeps the environment's light out of rooms
export const num = (v) => (+v).toFixed(4);
export function fixedLamps(lamps, sky) {
  const C = THREE.ShaderChunk, c = new THREE.Color(), f = num;
  const group = (k) => lamps.filter((l) => !!l[6] === k).map(([x, y, z, col, p, reach]) => { c.set(col).multiplyScalar(p); return `e += lampOne(p, n, vec3(${f(x)}, ${f(y)}, ${f(z)}), vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)}), ${f(1 / (reach * reach))});`; }).join('\n');
  C.lights_pars_begin += `
  ${sky}
  vec3 lampOne(vec3 p, vec3 n, vec3 at, vec3 c, float r2){ vec3 l = at - p; float d2 = dot(l, l), w = max(1.0 - d2 * d2 * r2 * r2, 0.0); if (w == 0.0) return vec3(0.0); return c * (w * w * (0.15 + 0.85 * max(dot(n, l) * inversesqrt(d2 + 0.01), 0.0)) / (d2 + 0.6)); }
  vec3 lampLight(vec3 p, vec3 n, float room){ vec3 e = vec3(0.0), o = vec3(0.0); if (room > 0.0) { ${group(true)} } if (room < 1.0) { o = e; e = vec3(0.0); ${group(false)} } return room > 0.0 && room < 1.0 ? mix(e, o, room) : e; }`;
  // a real light that does not reach a pixel costs that pixel nothing
  const begin = C.lights_fragment_begin; C.lights_fragment_begin = begin.replaceAll('RE_Direct( directLight', 'if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.003 ) RE_Direct( directLight');
  // nor does one behind the surface: do not look up its shadow (lacquer has a surface of its own, so it still does)
  C.lights_fragment_begin = C.lights_fragment_begin.replaceAll('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && LIT_SIDE )');
  C.lights_pars_begin += `
  #ifdef USE_CLEARCOAT
    #define LIT_SIDE true
  #else
    #define LIT_SIDE ( dot( geometryNormal, directLight.direction ) > 0.0 )
  #endif`;
  if (!C.lights_fragment_begin.includes('LIT_SIDE') || C.lights_fragment_begin === begin) console.error('arena.js: three.js changed, light skipping not applied');
  C.lights_fragment_end = `
#if defined( RE_IndirectDiffuse )
  { vec3 siteP = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, siteN = normalize( ( vec4( geometryNormal, 0.0 ) * viewMatrix ).xyz );
    float siteR = indoors( siteP ), siteS = skyOpen( siteP, siteR );
    irradiance = irradiance * siteS + lampLight( siteP, siteN, siteR );
    iblIrradiance *= siteS;
    #if defined( RE_IndirectSpecular )
      radiance *= siteS; clearcoatRadiance *= siteS;
    #endif
  }
#endif
` + C.lights_fragment_end;
}
