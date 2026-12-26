import * as THREE from 'three';

// Ripples: the water by the dock as a real moving surface. A square of it, 24 m across, is kept as heights and speeds and
// stepped by the wave equation, so whatever pushes on it (a duck's breast, a paddling foot, a grain of feed) sends out waves
// that spread, cross and die away, and a swimming duck draws its own wake.
export const RIPPLES = { x: 6, z: 32.5, size: 24, n: 512, speed: 0.36 };
const MAX = 40;
export function createRipples(shoreGLSL) {
  const R = RIPPLES, target = () => new THREE.WebGLRenderTarget(R.n, R.n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let a = target(), b = target(), left = 0, fresh = true, quiet = 99; const push = [], drops = Array.from({ length: MAX }, () => new THREE.Vector4());
  const u = { was: { value: null }, drops: { value: drops }, many: { value: 0 } }, H = 1 / 60;
  const mat = new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D was; uniform vec4 drops[${MAX}]; uniform int many; varying vec2 vUv; ${shoreGLSL}
      void main() { const float t = ${(1 / R.n).toFixed(8)}; vec2 s = texture2D(was, vUv).rg; float h = s.x, v = s.y;
        float l = texture2D(was, vUv - vec2(t, 0.0)).r, r = texture2D(was, vUv + vec2(t, 0.0)).r, d = texture2D(was, vUv - vec2(0.0, t)).r, u_ = texture2D(was, vUv + vec2(0.0, t)).r;
        float ld = texture2D(was, vUv + vec2(-t, -t)).r, rd = texture2D(was, vUv + vec2(t, -t)).r, lu = texture2D(was, vUv + vec2(-t, t)).r, ru = texture2D(was, vUv + vec2(t, t)).r;
        float lap = (4.0 * (l + r + d + u_) + ld + rd + lu + ru - 20.0 * h) / 6.0;
        v += lap * ${((R.speed * R.n / R.size) ** 2 * H).toFixed(5)}; h += v * ${H.toFixed(6)};
        vec2 p = (vUv - 0.5) * ${R.size.toFixed(1)} + vec2(${R.x.toFixed(2)}, ${R.z.toFixed(2)});
        for (int i = 0; i < ${MAX}; i++) { if (i >= many) break; vec2 q = (p - drops[i].xy) / drops[i].z; float k = dot(q, q); if (k < 9.0) h += drops[i].w * exp(-k); }
        vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.0, 0.06, min(e.x, e.y)) * smoothstep(-0.05, -0.5, lakeShore(p)), hold = mix(0.90, 0.9935, edge); h *= hold; v *= hold;
        gl_FragColor = vec4(clamp(h, -4.0, 4.0), clamp(v, -60.0, 60.0), 0.0, 1.0); }` });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);
  return {
    get texture() { return a.texture; },
    // x, z in the clearing's frame, radius in metres, height in centimetres
    push(x, z, r, h) { if (push.length < 240) push.push([x, z, Math.max(0.06, r), h]); quiet = 0; },
    step(dt, renderer) {
      quiet += dt; if (quiet > 14 && !fresh) { push.length = 0; return; }
      left = Math.min(left + dt, 4 * H); if (left < H) return; const was = renderer.getRenderTarget(), auto = renderer.autoClear;
      if (fresh) { fresh = false; for (const t of [a, b]) { renderer.setRenderTarget(t); renderer.clear(); } } renderer.autoClear = false;
      while (left >= H) { left -= H; const some = push.splice(0, MAX); some.forEach((p, i) => drops[i].set(...p)); u.many.value = some.length; u.was.value = a.texture; renderer.setRenderTarget(b); renderer.render(scene, cam); [a, b] = [b, a]; }
      renderer.setRenderTarget(was); renderer.autoClear = auto;
    } };
}
