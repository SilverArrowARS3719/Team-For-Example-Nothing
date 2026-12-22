import * as THREE from 'three'
import { night, onNight } from './night.ts'
import { clamp, ease, lerp } from './util.ts'
import { Finish } from './finish.ts'

/** Renderer, sky, sun and fog. */
export class Stage {
  finish = new Finish()
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(62, 1, 0.08, 1400)
  sun = new THREE.DirectionalLight('#fff0d6', 3.05); hemi = new THREE.HemisphereLight('#d6e8f8', '#d9d2c2', 1.55); private sky: THREE.Mesh; private indoor = 0; private fog = new THREE.Fog('#cfdee8', 170, 860)
  private dir = new THREE.Vector3(-0.55, 0.62, 0.5).normalize()
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    const r = this.renderer; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0
    this.scene.fog = this.fog; this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06
    const c = this.sun.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 10; c.far = 330
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { t: { value: 0 }, sun: { value: this.dir }, dark: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform float t, dark; uniform vec3 sun; 
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float f(vec2 p){ return n(p)*.5+n(p*2.1)*.27+n(p*4.3)*.15+n(p*8.7)*.08; }
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(vec3(.62,.735,.80),vec3(.13,.36,.70),pow(smoothstep(0.,.55,y),.7));
          float s=max(dot(v,sun),0.); c+=vec3(1.,.86,.62)*(pow(s,6.)*.16+pow(s,900.)*1.6);
          vec2 p=v.xz/(y+.12)*1.1+t*.006; float k=smoothstep(.5,.78,f(p))*smoothstep(.02,.2,y); float l=f(p+sun.xz*.16);
          c=mix(c,mix(vec3(1.,.99,.97),vec3(.66,.71,.78),smoothstep(.35,.8,l)),k*.92);
          if (dark > .001) { vec3 q=mix(vec3(.085,.075,.12),vec3(.006,.012,.045),pow(smoothstep(0.,.55,y),.6)); q+=vec3(.16,.09,.03)*pow(1.-y,14.); // town lights on the haze
            vec2 g=v.xz/(y+.35)*70., i=floor(g); float b=h(i); q+=step(.965,b)*smoothstep(.28,.0,length(fract(g)-.5))*(.5+.5*sin(t*2.+b*900.))*smoothstep(.04,.3,y)*vec3(.9,.95,1.1)*1.3;
            q=mix(q,vec3(.05,.055,.085)+pow(s,8.)*vec3(.14,.15,.18),k*.75); float m=smoothstep(.99885,.99905,s); q=mix(q,vec3(1.25,1.2,1.05)*(.78+.3*n(v.xy*90.)),m); q+=vec3(.5,.55,.7)*pow(s,260.)*.35; c=mix(c,q,dark); }
          gl_FragColor=vec4(c,1.); #include <colorspace_fragment>
        }`.replace('#include', '\n#include').replace('>\n', '>\n'),
    }))
    this.sky.renderOrder = -100; this.sky.frustumCulled = false
    const fill = this.fill = new THREE.DirectionalLight('#bcd8f0', 0.75); fill.position.set(0.8, 0.35, -0.45); this.scene.add(fill)
    this.scene.add(this.sun, this.sun.target, this.hemi, this.sky); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam)
    // The sky lights everything a little and shows up in glass, paint and water.
    const sky = new THREE.Scene(), dome = this.sky.clone(); sky.add(dome, new THREE.Mesh(new THREE.CircleGeometry(900, 24).rotateX(-Math.PI / 2).translate(0, -40, 0), new THREE.MeshBasicMaterial({ color: '#8f9a80' }))); const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(sky, 0, 1, 2000).texture; this.scene.environmentIntensity = 0.55; pm.dispose()
    this.size(); addEventListener('resize', () => this.size())
  }
  /** Lower resolution on slow machines, never above 1.3x. */
  scale = Math.min(devicePixelRatio, 1.3)
  size() { this.renderer.setPixelRatio(this.scale); this.renderer.setSize(innerWidth, innerHeight, false); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); this.finish.size(innerWidth * this.scale, innerHeight * this.scale) }
  private beat = 0; private fill!: THREE.DirectionalLight; private dark = 0
  /** Night falls (or lifts) over about two seconds. */
  night = false
  render(t: number, dt: number, x: number, z: number, inside: boolean) {
    const was = this.dark, n = (this.dark = clamp(was + (this.night ? 1 : -1) * dt * 0.5, 0, 1)); if (n !== was) for (const f of onNight) f(n)
    this.indoor = lerp(this.indoor, inside ? 1 : 0, ease(3, dt)); this.hemi.intensity = lerp(1.55 + this.indoor * 0.75, 0.62 + this.indoor * 0.6, n); this.hemi.color.set('#d6e8f8').lerp(dusk, n).lerp(lamp, this.indoor); this.hemi.groundColor.set('#d9d2c2').lerp(deep, n).lerp(warm, this.indoor)
    this.sun.intensity = lerp(3.05, 0.95, n); this.sun.color.set('#fff0d6').lerp(moon, n); this.fill.intensity = lerp(0.75, 0.12, n); this.scene.environmentIntensity = lerp(0.55, 0.07, n); this.fog.color.set('#cfdee8').lerp(haze, n)
    // Snap the shadow camera to its texel grid so shadows do not shimmer.
    // They are redrawn every second frame: nobody sees the difference and it saves a third of the drawing.
    const map = this.renderer.shadowMap; map.autoUpdate = false; if ((this.beat ^= 1)) map.needsUpdate = true
    const q = 124 / 2048, sx = Math.round(x / q) * q, sz = Math.round(z / q) * q
    this.sun.target.position.set(sx, 0, sz); this.sun.position.copy(this.dir).multiplyScalar(170).add(this.sun.target.position)
    this.sky.position.copy(this.cam.position); (this.sky.material as THREE.ShaderMaterial).uniforms.t.value = t; (this.sky.material as THREE.ShaderMaterial).uniforms.dark.value = night.value = n
    this.finish.render(this.renderer, this.scene, this.cam); night.value = 0; map.autoUpdate = true
  }
}
const dusk = new THREE.Color('#8fa6e0'), deep = new THREE.Color('#4a4660'), moon = new THREE.Color('#a9bff5'), haze = new THREE.Color('#1c1c2c')
const warm = new THREE.Color('#f7f0e6'), lamp = new THREE.Color('#f4f3f0')
