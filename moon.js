import * as THREE from 'three';

// The moon, in the phase it really is on the day the page is opened. Phase is counted from the new moon of
// 6 January 2000, 18:14 UTC, with the mean month of 29.530589 days: right to within a day.
const MONTH = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
export function moonPhase(when = Date.now()) {      // 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter
  const p = ((when / 864e5 - NEW_MOON) / MONTH) % 1; return p < 0 ? p + 1 : p;
}
export const moonLit = phase => 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);    // how much of the face is lit, 0 to 1
export function moonName(phase) {
  return ['new moon', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full moon', 'waning gibbous', 'last quarter', 'waning crescent'][Math.floor(phase * 8 + 0.5) % 8];
}

// Puts whatever is drawn with this material behind everything solid, however far away that is.
export function atSkyDepth(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(/\}\s*$/, '  gl_Position.z = gl_Position.w * 0.99999;\n}');
  };
  return material;
}

const DISC = 0.30;        // the disc's radius within the square; the rest is glow
export function createMoon() {
  const phase = moonPhase(), a = phase * 2 * Math.PI;
  const uniforms = { lit: { value: new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)) }, glow: { value: 0.25 + 0.75 * moonLit(phase) }, show: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: `varying vec2 vP;
      void main() { vP = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: `varying vec2 vP; uniform vec3 lit; uniform float glow, show;
      float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + 1.0), f.x), f.y), f.z); }
      float fbm(vec3 p) { float s = 0.0, k = 0.5; for (int i = 0; i < 5; i++) { s += k * noise(p); p = p * 2.03 + 7.1; k *= 0.5; } return s; }
      // the dark seas, roughly where they lie on the near side: centre, size
      float sea(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(0.55 * r, 1.15 * r, length(p - c)); }
      void main() {
        float r = length(vP), d = r / ${DISC.toFixed(2)}, edge = fwidth(d) + 0.004;
        vec2 q = vP / ${DISC.toFixed(2)};
        vec3 n = vec3(q, sqrt(max(0.0, 1.0 - d * d)));
        float rough = fbm(n * 5.0 + 3.0), fine = fbm(n * 17.0);
        vec2 w = q + 0.30 * (vec2(fbm(n * 3.2), fbm(n * 3.2 + 11.0)) - 0.5) + 0.09 * (vec2(fine, fbm(n * 14.0 + 5.0)) - 0.5);
        float seas = sea(w, vec2(-0.30, 0.42), 0.36) + sea(w, vec2(-0.58, 0.05), 0.44) + sea(w, vec2(-0.05, 0.20), 0.20) + sea(w, vec2(0.22, 0.40), 0.25)
                   + sea(w, vec2(0.36, 0.13), 0.28) + 0.9 * sea(w, vec2(0.64, 0.26), 0.13) + sea(w, vec2(0.56, -0.09), 0.21) + 0.8 * sea(w, vec2(0.34, -0.20), 0.14) + 0.9 * sea(w, vec2(-0.24, -0.32), 0.25) + 0.8 * sea(w, vec2(-0.52, -0.38), 0.12);
        seas = smoothstep(0.05, 1.05, seas) * (0.80 + 0.45 * (rough - 0.5));
        float tone = 0.88 - 0.36 * seas + 0.34 * (rough - 0.5) + 0.22 * (fine - 0.5);
        vec2 t = q - vec2(-0.08, -0.70); float ray = length(t), way = atan(t.y, t.x);      // Tycho and its rays, and two more bright craters
        tone += 0.20 * exp(-ray * 14.0) + 0.09 * smoothstep(1.1, 0.1, ray) * smoothstep(0.52, 0.80, noise(vec3(way * 4.5, 2.0, 4.0)))
              + 0.16 * exp(-20.0 * length(q - vec2(-0.32, 0.14))) + 0.14 * exp(-28.0 * length(q - vec2(-0.62, 0.36)));
        tone *= tone;
        float sun = smoothstep(-0.03, 0.12, dot(n, lit) + 0.05 * (rough - 0.5) + 0.03);
        vec3 face = vec3(1.0, 0.975, 0.92) * tone * (sun + 0.020);
        float disc = 1.0 - smoothstep(1.0 - edge, 1.0 + edge, d);
        float halo = glow * (0.30 * exp(-3.4 * max(0.0, d - 1.0)) + 0.08 * exp(-1.1 * max(0.0, d - 1.0))) * smoothstep(1.0, 0.55, r);
        halo *= mix(1.0, 0.25 + 0.75 * smoothstep(-0.9, 0.7, dot(vP / max(r, 0.001), lit.xy)), length(lit.xy));     // the glow belongs to the lit side
        float a = disc * max(sun, 0.35) + halo * (1.0 - disc);
        gl_FragColor = vec4(mix(vec3(0.72, 0.82, 1.0), face * 1.06, disc), a * show);
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  mesh.name = 'Moon'; mesh.scale.setScalar(4.6 / DISC); mesh.renderOrder = -9; mesh.frustumCulled = false; mesh.visible = false; mesh.raycast = () => {}; mesh.userData.sky = true;
  return { mesh, phase, lit: moonLit(phase), name: moonName(phase),
    place(camera, direction, k) { mesh.visible = k > 0.01; uniforms.show.value = k; mesh.position.copy(camera.position).addScaledVector(direction, 157); mesh.quaternion.copy(camera.quaternion); } };
}
