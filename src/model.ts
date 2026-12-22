import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { lit } from './night.ts'

type Add = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, light?: boolean) => void
const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), CABIN = ['#22282d', '#23272b'].map((c) => `vec3(${new THREE.Color(c).toArray().map((n) => n.toFixed(5))})`)
// At night the pure lamps (full red channel) shine, and so do the train windows.
mat.onBeforeCompile = (s) => lit(s, `if (vColor.r > .97) totalEmissiveRadiance += vColor.rgb * 2.6 * uNight; if (min(distance(vColor.rgb, ${CABIN[0]}), distance(vColor.rgb, ${CABIN[1]})) < .0008) totalEmissiveRadiance += vec3(1., .86, .62) * .34 * uNight;`)
/** One mesh out of coloured boxes, for things that move: cars, trains, escalator steps. */
export function model(build: (add: Add, wheel: (x: number, r: number, w: number) => void) => void) {
  const parts: THREE.BufferGeometry[] = [], paint = (g: THREE.BufferGeometry, c: string) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); parts.push(g) }
  build((x, y, z, w, h, d, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); paint(g, c) },
    (x, r, w) => { for (const s of [1, -1]) { const g = new THREE.CylinderGeometry(r, r, 0.26, 16); g.rotateX(Math.PI / 2); g.translate(x, r, s * w); paint(g, '#1b1c1f'); const h = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.28, 10); h.rotateX(Math.PI / 2); h.translate(x, r, s * w); paint(h, '#b9bec4') } })
  const m = new THREE.Mesh(mergeGeometries(parts), mat); m.castShadow = true; return m
}
