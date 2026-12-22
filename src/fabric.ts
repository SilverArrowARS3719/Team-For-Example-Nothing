import * as THREE from 'three'
import { SHAPE } from './shape.ts'
import { lit } from './night.ts'

/** One material for everybody. Prints, cloth folds, skin, hair and eyes are drawn per pixel, so they stay sharp up close. */
export const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
const paint = (s: { vertexShader: string; fragmentShader: string }) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 fx; attribute vec3 alt; varying vec2 vFx; varying vec3 vAlt, vBind, vBn;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vFx = fx; vAlt = alt; vBind = position; vBn = normal;`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vFx; varying vec3 vAlt, vBind, vBn;
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float edge(float v){ float w = fwidth(v) + 1e-5; return smoothstep(-w, w, v); }
float fold(vec2 p){ return vn(vec2(p.x * 13. + p.y * 7., p.y * 17.)) * .6 + vn(vec2(p.x * 31. - p.y * 13., p.y * 29.)) * .3; }
vec2 clothUv(){ vec3 n = abs(vBn); return vec2(n.z >= n.x ? vBind.x : vBind.z + .37, vBind.y); }
float flower(vec2 p, float size, out float mid){ vec2 c = floor(p), q = fract(p) - .5 - (vec2(h21(c), h21(c + 7.3)) - .5) * .3; float a = atan(q.y, q.x) + h21(c + 3.1) * 6.28, r = length(q) / (size * (.75 + .5 * h21(c + 1.7))); mid = edge(.28 - r); return edge((.62 + .38 * cos(a * 5.)) - r); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
int kind = int(vFx.x + .5), pat = int(vFx.y + .5); vec2 cu = clothUv(); vec3 base = diffuseColor.rgb; float rough = .88, bump = 0., spark = 0.;
if (kind == 0) {
  float m; vec3 c = base;
  if (pat == 1) c = mix(base, vAlt, edge(.42 - abs(fract(cu.y * 13.) - .5) * 1.7));
  else if (pat == 2) { float f = flower(cu * 17., .46, m), g; float f2 = flower(cu * 23. + 4.7, .26, g); c = mix(c, mix(base, vAlt, .45), f2); c = mix(c, vAlt, f); c = mix(c, vec3(.75, .3, .08), m * f); }
  else if (pat == 3) { vec2 q = cu * 11.; q.x += .5 * mod(floor(q.y), 2.); vec2 w = fract(q) - .5; float r = length(w), a = atan(w.y, w.x); float ring = edge(.05 - abs(r - .36 - .05 * cos(a * 8.))), core = edge(.19 + .06 * cos(a * 6.) - r), dots = edge(.09 - length(fract(cu * 62.) - .5)); c = mix(c, base * 1.5, dots * .6); c = mix(c, vAlt, max(ring, core)); c = mix(c, base * .55, edge(.07 - r)); }
  else if (pat == 4) { float a = vn(cu * vec2(15., 20.)) * .65 + vn(cu * 41.) * .35, d = vn(cu * vec2(17., 13.) + 9.) * .65 + vn(cu * 37. + 4.) * .35; c = mix(c, vAlt, edge(a - .53)); c = mix(c, vec3(.17, .13, .07), edge(d - .62)); c = mix(c, base * 1.6, edge(.33 - d) * .7); }
  else if (pat == 5) { vec2 g = fract(cu * 15.); float a = edge(.27 - abs(g.x - .5)), d = edge(.27 - abs(g.y - .5)); c = mix(c, vAlt, (a + d) * .42); c = mix(c, base * .4, edge(.035 - abs(g.x - .1)) * .7); c = mix(c, base * .4, edge(.035 - abs(g.y - .1)) * .7); }
  else if (pat == 6) { vec2 q = cu * 27.; q.x += .5 * mod(floor(q.y), 2.); c = mix(c, vAlt, edge(.23 - length(fract(q) - .5))); }
  else if (pat == 7) { float tw = vn(vec2(cu.x * 900. + cu.y * 500., cu.y * 120.)); c *= .78 + .4 * tw; c *= 1. + .3 * smoothstep(.22, .0, abs(cu.y - .62)) * smoothstep(.0, .05, vBind.z); }
  else if (pat == 8) { float a = fract(cu.x * 95.); c *= .76 + .34 * smoothstep(0., .3, a) * smoothstep(1., .7, a); bump += .0011 * abs(a - .5); }
  else if (pat >= 9 && pat <= 11) { vec2 q = vec2(vBind.x, vBind.y - 1.215) / .062; if (vBind.z > .03 && abs(q.x) < 1.4 && abs(q.y) < 1.4) {
    float k; if (pat == 9) { float a = atan(q.x, q.y), s5 = 6.2832 / 5.; a = mod(a + s5 * .5, s5) - s5 * .5; k = .52 / cos(a) * 1. ; k = mix(1., .42, abs(a) / (s5 * .5)) - length(q); }
    else if (pat == 10) { vec2 v = vec2(abs(q.x), q.y + .15); k = 1. - (pow(v.x * 1.05, 2.) + pow(v.y * 1.1 - .72 * sqrt(v.x), 2.)); }
    else { k = .92 - length(q); k = min(k, max(length(vec2(abs(q.x) - .3, q.y - .22)) - .12, -1.)); float sm = max(abs(length(q - vec2(0., .02)) - .5) - .07, q.y + .08); k = min(k, sm); }
    c = mix(c, vAlt, edge(k)); } }
  else if (pat == 12) c = mix(c, vAlt, edge(.036 - abs(vBind.y - 1.2)));
  float weave = vn(cu * 420.); c *= .95 + .1 * weave;
  // Folds: long soft creases, stronger at the waist, elbows and knees
  float pull = .5 + .9 * smoothstep(.13, .0, abs(vBind.y - .99)) + .8 * smoothstep(.12, .0, abs(vBind.y - 1.12)) * step(.19, abs(vBind.x)) + .8 * smoothstep(.14, .0, abs(vBind.y - .47));
  float fo = mix(fold(vec2(vBind.z + .37, vBind.y)), fold(vBind.xy), smoothstep(-.3, .3, abs(vBn.z) - abs(vBn.x))); bump += fo * .0068 * pull; c *= .9 + .16 * fo;
  diffuseColor.rgb = c; if (pat == 3) rough = .7;
} else if (kind == 1) {
  float n = vn(vBind.xy * 60. + vBind.z * 40.); diffuseColor.rgb *= vec3(1.) + (n - .5) * vec3(.05, .07, .07); rough = .52; bump += vn(vBind.xy * 900.) * .00012;
} else if (kind == 2) {
  vec3 q = vBind - vec3(0., 1.66, -.02); float a = atan(q.x, q.z); float st = vn(vec2(a * 46., vBind.y * 9.)) * .6 + vn(vec2(a * 120., vBind.y * 14.)) * .4;
  diffuseColor.rgb *= .55 + .95 * st; diffuseColor.rgb += .035 * smoothstep(.62, .9, st) * smoothstep(.06, .0, abs(vBind.y - 1.725 + .015 * st)); rough = .5; bump += st * .0016;
} else if (kind == 3) rough = .34;
else if (kind == 4) {
  float d = vBn.z > 0. ? length(vBn.xy) : 1.; float a = atan(vBn.y, vBn.x); vec3 iris = vAlt * (.75 + .6 * vn(vec2(a * 9., d * 6.))) * (1. + .7 * smoothstep(.1, -.5, vBn.y));
  vec3 c = mix(vec3(.9, .87, .84), vec3(.62, .45, .4), smoothstep(.55, 1., d)); c = mix(c, vAlt * .25, edge(.6 - d)); c = mix(c, iris, edge(.53 - d)); c = mix(c, vec3(.004), edge(.27 - d)); diffuseColor.rgb = c; rough = .12;
  spark = smoothstep(.13, .07, length(vBn.xy - vec2(-.2, .3))) + .45 * smoothstep(.07, .03, length(vBn.xy - vec2(.2, -.22)));
}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
    .replace('#include <normal_fragment_maps>', `if (bump > 0.) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1) * faceDirection; normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(bump) * r1 + dFdy(bump) * r2)); }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);
if (kind == 1) reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.62, .24, .14) * (rim + .1);
else if (kind == 0) reflectedLight.indirectDiffuse += diffuseColor.rgb * rim * .3;
reflectedLight.directSpecular += vec3(spark) * .9;`)
}
material.onBeforeCompile = (s) => { paint(s); lit(s) }

// Passers-by: the same cloth and skin, but the walk is worked out here from (step, stride, panic, chatting) instead of a skeleton.
// Bone numbers match B in people.ts.
const f = (n: number) => n.toFixed(4)
const WALK = `
attribute vec4 skinIndex, skinWeight, pose; attribute vec3 tint;
void bend(inout vec3 p, inout vec3 n, float y, float a){ float c = cos(a), s = sin(a); p.yz = vec2(y, 0.) + mat2(c, s, -s, c) * (p.yz - vec2(y, 0.)); n.yz = mat2(c, s, -s, c) * n.yz; }
void limb(float b, inout vec3 p, inout vec3 n){
  float s = sin(pose.x), c = cos(pose.x), A = pose.y, idle = pose.w * (1. - step(.01, A));
  if (b < 2.5) return;
  if (b < 6.5 || b > 14.5) { p = vec3(0., 1.46, 0.) + (p - vec3(0., 1.46, 0.)) * ${f(SHAPE.head)}; bend(p, n, 1.46, sin(pose.x * .7) * .05 * idle); return; }
  if (b > 10.5) { float L = b < 12.5 ? 1. : -1., run = smoothstep(.45, .8, A); if (b > 13.5 || (b > 11.5 && b < 12.5)) bend(p, n, ${f(SHAPE.knee)}, max(0., L * c) * A * (1.1 + run * .9) + .03); bend(p, n, ${f(SHAPE.hip)}, -L * s * A); return; }
  float L = b < 8.5 ? 1. : -1., run = smoothstep(.45, .8, A); if ((b > 7.5 && b < 8.5) || b > 9.5) bend(p, n, 1.11, -.2 - run * 1.1 - idle * (.9 + .4 * sin(pose.x * 2. + L)));
  bend(p, n, 1.355, mix(L * s * A * .75 - idle * .25, -2.7 + .25 * sin(pose.x * 2. + L), pose.z));
}
void stride(inout vec3 p, inout vec3 n){ vec3 p2 = p, n2 = n; limb(skinIndex.x, p, n); if (skinWeight.y > .001) { limb(skinIndex.y, p2, n2); p = mix(p, p2, skinWeight.y); n = normalize(mix(n, n2, skinWeight.y)); } p.y += ${f(-SHAPE.drop)} + abs(cos(pose.x)) * .03 * min(1., pose.y * 2.); }`
export const crowdMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
crowdMaterial.onBeforeCompile = (s) => {
  paint(s); lit(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + WALK).replace('#include <beginnormal_vertex>', 'vec3 legP = position, objectNormal = normal; stride(legP, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = legP; if (fx.x < .5) vColor.rgb *= tint;')
}
/** Same walk for the shadow pass. */
export const crowdShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
crowdShadow.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + WALK).replace('#include <begin_vertex>', 'vec3 legN = normal, transformed = position; stride(transformed, legN);') }
