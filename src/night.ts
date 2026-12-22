import * as THREE from 'three'

/** 0 by day, 1 at night. Only the town view turns it up, so portraits and the title keep their studio light. */
export const night = { value: 0 }
const map: { value: THREE.Texture | null } = { value: null }, half = { value: 1 }
/** Things that change once per step of nightfall, not per pixel. */
export const onNight: ((n: number) => void)[] = []

export interface Lamp { x: number; y: number; z: number; color: THREE.Color; s: number }
/** Paints every light in town into one picture of the ground, so a thousand lamps cost one texture read. */
export function lightMap(lamps: Lamp[], H: number) {
  const cv = document.createElement('canvas'), S = (cv.width = cv.height = 1024), c = cv.getContext('2d')!; c.fillStyle = '#000'; c.fillRect(0, 0, S, S)
  c.setTransform(S / (2 * H), 0, 0, S / (2 * H), S / 2, S / 2); c.globalCompositeOperation = 'lighter'
  for (const { x, y, z, color, s } of lamps) { const R = Math.min(13, 2.5 + y * 1.2), g = c.createRadialGradient(x, z, 0, x, z, R), k = color.getStyle().slice(4, -1); g.addColorStop(0, `rgba(${k},${s})`); g.addColorStop(0.4, `rgba(${k},${s * 0.42})`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x - R, z - R, R * 2, R * 2) }
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.strokeStyle = '#000'; c.lineWidth = 4; c.strokeRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t
}
export const useLights = (t: THREE.Texture | null, H: number) => { map.value = t; half.value = H }

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }
export const LAMPS = 'uniform sampler2D uLamps; uniform float uNight, uHalf; vec3 lamps(vec2 p){ return texture2D(uLamps, vec2(p.x + uHalf, uHalf - p.y) / (2. * uHalf)).rgb; }'
export const lampUniforms = (s: Shader) => { s.uniforms.uLamps = map; s.uniforms.uNight = night; s.uniforms.uHalf = half }
/** Lets a material be lit by the lamps around it. `extra` can add light of its own to totalEmissiveRadiance. */
export function lit(s: Shader, extra = '') {
  lampUniforms(s)
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 w = vec4(transformed, 1.);
    #ifdef USE_INSTANCING
      w = instanceMatrix * w;
    #endif
    vL = (modelMatrix * w).xyz; }`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL; ${LAMPS}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    if (uNight > .001) { totalEmissiveRadiance += diffuseColor.rgb * lamps(vL.xz) * vec3(1., .9, .74) * uNight * .95 * (1. - smoothstep(3.5, 11., vL.y)); ${extra} }`)
}
