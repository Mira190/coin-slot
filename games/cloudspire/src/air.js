// The shape of the route and the air around it. The world is modelled on a straight track along -z;
// every built-in material then bends it in the vertex stage, so the causeway winds and climbs while
// collision, shadows and layout stay straight. Shadow cameras are orthographic and stay unbent.
import { THREE } from '../../../arcade/gfx/kit.js';

export const SEA = -30;                                        // top of the cloud layer
export const SUN = new THREE.Vector3(0.6, 0.27, -0.75).normalize();      // where the disc is drawn
export const KEY = new THREE.Vector3(0.74, 0.5, -0.45).normalize();      // where the key light comes from (higher: readable lanes)
export const route = (z) => ({ x: 7.5 * Math.sin(z * 0.0262) + 3 * Math.sin(z * 0.0131 + 1), y: 2.1 * Math.sin(z * 0.0327 + 0.6) + 1.2 * Math.sin(z * 0.0151) });
export function bend(v) { const r = route(v.z); v.x += r.x; v.y += r.y; return v; }

export const airU = { uAir: { value: 1 } };
const ROUTE = `vec2 route(float z){ return vec2(7.5 * sin(z * 0.0262) + 3.0 * sin(z * 0.0131 + 1.0), 2.1 * sin(z * 0.0327 + 0.6) + 1.2 * sin(z * 0.0151)); }`;
const f3 = (v) => `vec3(${v.x.toFixed(5)}, ${v.y.toFixed(5)}, ${v.z.toFixed(5)})`;
// one sky function feeds the sky, the haze on every surface, the cloud sea and the peaks
export const SKY = `
  vec3 skyCol(vec3 v){
    float y = v.y, mu = dot(v, ${f3(SUN)}), m = pow(mu * 0.5 + 0.5, 3.5);
    vec3 hz = mix(vec3(0.40, 0.43, 0.60), vec3(1.25, 0.70, 0.40), m);
    vec3 mid = mix(vec3(0.24, 0.33, 0.55), vec3(0.62, 0.50, 0.50), m);
    vec3 c = mix(hz, mid, smoothstep(-0.02, 0.20, y));
    c = mix(c, vec3(0.085, 0.165, 0.36), smoothstep(0.08, 0.72, y));
    float g = max(mu, 0.0);
    return c + vec3(1.5, 0.74, 0.32) * (pow(g, 14.0) * 0.26 + pow(g, 90.0) * 0.7);
  }`;

const C = THREE.ShaderChunk;
C.project_vertex = `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelMatrix * mvPosition;
vec3 flatPos = mvPosition.xyz;
if ( projectionMatrix[3][3] < 0.5 ) {
  float bz = mvPosition.z;
  mvPosition.xy += vec2(7.5 * sin(bz * 0.0262) + 3.0 * sin(bz * 0.0131 + 1.0), 2.1 * sin(bz * 0.0327 + 0.6) + 1.2 * sin(bz * 0.0151));
}
vec3 bentPos = mvPosition.xyz;
mvPosition = viewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vBent;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvBent = bentPos;\n#endif';
C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; uniform float fogDensity; varying vec3 vBent; ${SKY}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
{ vec3 q = vBent - cameraPosition; float d = length(q); q /= d;
  float k = 1.0 - exp(-pow(d * fogDensity, 1.25));
  float low = smoothstep(${(SEA + 21).toFixed(1)}, ${(SEA + 1).toFixed(1)}, vBent.y);       // cloud laps up the cliff
  k = 1.0 - (1.0 - k) * (1.0 - low * 0.96);
  vec3 air = skyCol(normalize(vec3(q.x, max(q.y, 0.0) * 0.6 + 0.03, q.z)));
  air = mix(air * 0.86, vec3(0.62, 0.56, 0.62), low * 0.55);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, air, k); }
#endif`;
export { ROUTE };
