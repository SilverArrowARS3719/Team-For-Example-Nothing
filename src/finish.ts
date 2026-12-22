import * as THREE from 'three'

/** The last step of each frame: soft contact shadows in corners and under things, a glow on bright spots, then colour. */
export class Finish {
  on = true; private scene: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private quad: THREE.Mesh; private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private stage = new THREE.Scene()
  private shade: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial
  constructor() {
    const rt = (o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, ...o }); this.scene = rt({ type: THREE.HalfFloatType, samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) })
    this.ao = rt(); this.a = rt({ type: THREE.HalfFloatType }); this.b = rt({ type: THREE.HalfFloatType })
    const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, toneMapped = false) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u;\n' + fragmentShader })
    this.shade = pass({ d: { value: this.scene.depthTexture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D d; uniform mat4 inv, proj; uniform vec2 px;
      vec3 at(vec2 q){ vec4 p = inv * vec4(vec3(q, texture2D(d, q).r) * 2. - 1., 1.); return p.xyz / p.w; }
      void main(){ vec2 c = (floor(u / px - .25) + .5) * px; vec3 p = at(c); // sample pixel centres, or flat floors come out striped
        if (p.z < -140.) { gl_FragColor = vec4(1.); return; }
        vec3 l = p - at(c - vec2(px.x, 0.)), r = at(c + vec2(px.x, 0.)) - p, t = p - at(c - vec2(0., px.y)), b = at(c + vec2(0., px.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(t.z) < abs(b.z) ? t : b));
        float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, dark = 0.;
        for (int i = 0; i < 14; i++) { float k = (float(i) + .5) / 14., a = turn + float(i) * 2.399, R = mix(.09, 1.25, k * k); vec2 q = c + vec2(cos(a), sin(a)) * R * vec2(proj[0][0], proj[1][1]) * .5 / -p.z; vec3 v = at(q) - p; float m = length(v); dark += max(0., dot(v, n) / (m + .001) - .12) * smoothstep(R * 2.4, R * .6, m); }
        gl_FragColor = vec4(vec3(clamp(1. - dark / 14. * 2.1, 0., 1.)), 1.); }`)
    this.blur = pass({ t: { value: null }, dir: { value: new THREE.Vector2() }, cut: { value: 0 } }, `
      uniform sampler2D t; uniform vec2 dir; uniform float cut;
      void main(){ vec3 c = vec3(0.); float s = 0.; for (int i = -4; i <= 4; i++) { float w = exp(-float(i * i) / 9.); vec3 v = min(texture2D(t, u + dir * float(i)).rgb, vec3(6.)); c += max(v - cut, 0.) * w; s += w; } gl_FragColor = vec4(c / s, 1.); }`)
    this.mix = pass({ t: { value: this.scene.texture }, ao: { value: this.ao.texture }, glow: { value: this.b.texture }, px: { value: new THREE.Vector2() } }, `
      uniform sampler2D t, ao, glow; uniform vec2 px;
      void main(){ float s = 0.; for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) s += texture2D(ao, u + (vec2(x, y) - 1.5) * px).r; s /= 16.;
        vec3 c = texture2D(t, u).rgb * mix(vec3(.34, .3, .4), vec3(1.), s) + texture2D(glow, u).rgb * .5;
        float g = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(g), c, 1.06), 0.); vec2 v = u - .5; c *= 1. - dot(v, v) * .32;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, true)
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix); this.quad.frustumCulled = false; this.stage.add(this.quad)
  }
  size(w: number, h: number) {
    w = Math.max(4, Math.floor(w)); h = Math.max(4, Math.floor(h)); const q = (n: number, k: number) => Math.max(2, Math.floor(n / k))
    this.scene.setSize(w, h); this.ao.setSize(q(w, 2), q(h, 2)); this.a.setSize(q(w, 5), q(h, 5)); this.b.setSize(q(w, 5), q(h, 5)); this.shade.uniforms.px.value.set(1 / w, 1 / h); this.mix.uniforms.px.value.set(2 / w, 2 / h)
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    if (!this.on) { r.render(scene, cam); return }
    const draw = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => { this.quad.material = m; r.setRenderTarget(to); r.render(this.stage, this.flat) }, shadows = r.shadowMap.autoUpdate
    r.setRenderTarget(this.scene); r.render(scene, cam); r.shadowMap.autoUpdate = false
    this.shade.uniforms.inv.value.copy(cam.projectionMatrixInverse); this.shade.uniforms.proj.value.copy(cam.projectionMatrix); draw(this.shade, this.ao)
    const u = this.blur.uniforms; u.t.value = this.scene.texture; u.cut.value = 1.15; u.dir.value.set(1.4 / this.a.width, 0); draw(this.blur, this.a); u.t.value = this.a.texture; u.cut.value = 0; u.dir.value.set(0, 1.4 / this.a.height); draw(this.blur, this.b)
    draw(this.mix, null); r.shadowMap.autoUpdate = shadows
  }
}
