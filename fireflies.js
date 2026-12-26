import * as THREE from 'three';

// Fireflies over the grass and between the trees, on warm, dry, dark evenings.
// Most are the synchronous kind of the southern Appalachians (Photinus carolinus): everyone gives 5 to 8 quick flashes,
// about half a second apart, and then they all go dark together for about 8 seconds. A few are the common big dipper
// (Photinus pyralis): one slow flash every 6 seconds or so while swooping upward, like a letter J.
// They need more than about 50 F. Rain, snow and strong wind keep them down.
const SYNC = 340, LONE = 56, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const DARK = 8.2, MOST = 8;

const vertex = `
  attribute vec4 a; attribute vec3 b;       // a: three phases and how far behind the others it flashes; b: flashes in a run, reach, lone
  uniform float clock, much, px, beat, since; uniform vec3 fire;
  varying float vGlow;
  float bump(float t, float w) { return smoothstep(0.0, w * 0.28, t) * (1.0 - smoothstep(w * 0.45, w, t)); }
  void main() {
    vec3 p = position; float reach = b.y, t = clock;
    p.x += reach * (sin(t * 0.21 + a.x) + 0.45 * sin(t * 0.53 + a.y));
    p.z += reach * (cos(t * 0.19 + a.z) + 0.45 * sin(t * 0.47 + a.x));
    p.y += 0.22 * sin(t * 0.37 + a.y) + 0.10 * sin(t * 0.9 + a.z);
    float g = 0.0;
    if (b.z < 0.5) { float s = since - a.w, n = floor(s / beat); if (s > 0.0 && n < b.x) g = bump(s - n * beat, 0.24); }
    else { float s = mod(t + a.x * 3.0, 5.6 + a.w); g = bump(s, 0.75); p.y += s < 0.75 ? 0.30 * s * s - 0.10 * s : 0.0; }
    // the evening fills up one by one, and they keep away from firelight
    float mine = fract(a.x * 7.31 + a.y * 3.17);
    g *= step(mine, much) * smoothstep(3.2, 5.5, distance(p.xz, fire.xy) + 9.0 * (1.0 - fire.z));
    vGlow = g; vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
    float d = max(0.4, -v.z); gl_PointSize = g > 0.003 ? clamp(px * 0.24 / d, 11.0, 150.0) : 0.0;
    vGlow *= min(1.0, 0.55 + 6.0 / d);
    if (g <= 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const fragment = `
  varying float vGlow;
  void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
    float core = smoothstep(0.24, 0.06, r), halo = pow(1.0 - r, 2.6) * 0.62;
    gl_FragColor = vec4(mix(vec3(0.62, 0.95, 0.16), vec3(1.0, 1.0, 0.55), core) * (core * 2.4 + halo) * vGlow, 1.0); }`;

// clear(x, z): true where nothing should fly (inside the cabin). All in the clearing's frame.
export function createFireflies(random, { clear, fire }) {
  const N = SYNC + LONE, pos = new Float32Array(N * 3), a = new Float32Array(N * 4), b = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    let x, z, tries = 0; do { const w = random() * TAU, pit = i % 5 < 2, r = pit ? 5 + 17 * Math.pow(random(), 0.8) : 4 + 27 * Math.pow(random(), 0.72); x = Math.sin(w) * r + (pit ? fire.x : 0); z = Math.cos(w) * r + (pit ? fire.z : 0); } while (clear(x, z) && ++tries < 40);
    const lone = i >= SYNC; pos.set([x, lone ? 0.55 + 0.5 * random() : 0.45 + 1.7 * random() * random() + 0.2 * random(), z], i * 3);
    a.set([random() * TAU, random() * TAU, random() * TAU, lone ? random() * 1.6 : 0.13 * random() + 0.010 * Math.hypot(x, z)], i * 4);
    b.set([5 + Math.floor(random() * 3.99), 0.25 + 0.55 * random(), lone ? 1 : 0], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 4)); g.setAttribute('b', new THREE.BufferAttribute(b, 3));
  const m = new THREE.ShaderMaterial({ uniforms: { clock: { value: 0 }, much: { value: 0 }, px: { value: 800 }, beat: { value: 0.5 }, since: { value: 0 }, fire: { value: new THREE.Vector3(fire.x, fire.z, 0) } }, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const group = new THREE.Group(), all = new THREE.Points(g, m); all.frustumCulled = false; all.renderOrder = 7; all.name = 'Fireflies'; all.raycast = () => {}; group.add(all);
  const one = visitor(); group.add(one.g);
  const F = { group, much: 0, out: false, since: 0, clock: 0, visit: null, quiet: 0, next: 40 };

  // how good the evening is for them, 0 to 1
  F.want = ({ night, air_c, rain, snow, wind }) => smooth(night, 0.45, 0.85) * smooth(air_c, 10, 13) * (1 - smooth(rain, 0.1, 0.8)) * (snow > 0.002 ? 0 : 1) * (1 - 0.8 * smooth(wind, 3, 7));
  F.step = (dt, now) => {
    const want = F.want(now), u = m.uniforms; F.much += (want - F.much) * -Math.expm1(-dt / (want > F.much ? 9 : 4)); if (want === 0 && F.much < 0.01) F.much = 0;
    all.visible = F.much > 0; F.clock = (F.clock + dt) % 3600; if (!all.visible) { F.out = false; if (F.visit) F.visit.leave = true; one.step(dt, F, now); return null; }
    u.beat.value = 0.5 * clamp(1 + 0.035 * (20 - now.air_c), 0.85, 1.4);      // cooler air, slower flashing
    F.since = (F.since + dt) % (MOST * u.beat.value + DARK); u.since.value = F.since; u.clock.value = F.clock; u.much.value = F.much; u.px.value = now.px; u.fire.value.z = now.fire;
    one.step(dt, F, now);
    if (!F.out && F.much > 0.25) { F.out = true; return 'out'; } return null;
  };
  F.count = () => Math.round(F.much * N);
  F.inSync = () => F.since < 7 * m.uniforms.beat.value;
  return F;
}

// One that comes in and rests on someone who has been still for a while: a real little beetle, 11 mm long.
function visitor() {
  const g = new THREE.Group(); g.name = 'Visiting firefly'; g.visible = false; const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra });
  const add = (geo, mat, x, y, z, sx, sy, sz) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; }, ball = new THREE.SphereGeometry(1, 14, 10), K = 0.001;
  const wing = std(0x1d1712), edge = std(0xb99a3c), lamp = std(0xd9d08a, { emissive: 0xb9ff3a, emissiveIntensity: 0 });
  add(ball, edge, 0, 1.7 * K, -1.6 * K, 2.25 * K, 1.05 * K, 4.7 * K);
  for (const s of [-1, 1]) add(ball, wing, s * 0.95 * K, 1.95 * K, -1.6 * K, 1.0 * K, 1.0 * K, 4.4 * K);
  add(ball, std(0xd9b45a), 0, 1.9 * K, 3.6 * K, 1.9 * K, 0.7 * K, 1.6 * K); add(ball, std(0xc2473a), 0, 2.05 * K, 3.4 * K, 1.25 * K, 0.7 * K, 1.0 * K); add(ball, wing, 0, 2.3 * K, 3.5 * K, 0.6 * K, 0.55 * K, 0.8 * K);
  add(ball, lamp, 0, 1.1 * K, -4.6 * K, 1.6 * K, 0.8 * K, 1.9 * K);
  const thin = new THREE.CylinderGeometry(1, 1, 1, 5); for (const s of [-1, 1]) for (const z of [2.2, 0.4, -1.4]) { const l = add(thin, wing, s * 2.2 * K, 0.9 * K, z * K, 0.14 * K, 2.6 * K, 0.14 * K); l.rotation.z = s * 1.0; } for (const s of [-1, 1]) { const l = add(thin, wing, s * 0.9 * K, 2.4 * K, 6 * K, 0.10 * K, 3.4 * K, 0.10 * K); l.rotation.set(1.25, 0, -s * 0.45); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color: 0xb6f03a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); halo.scale.setScalar(0.11); halo.position.set(0, 0.002, -0.0046); halo.raycast = () => {}; g.add(halo);
  g.traverse(o => { o.raycast = () => {}; });
  const at = new THREE.Vector3(), up = new THREE.Vector3(), to = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  // spot(at, up): writes where it rests right now, in the clearing's frame; false when there is nowhere
  return { g, step(dt, F, now) {
    if (!F.visit) {
      F.quiet = now.still && F.much > 0.5 ? F.quiet + dt : 0; if (F.quiet < F.next) return;
      F.quiet = 0; F.next = 70 + 110 * Math.random(); if (!now.spot(at, up)) return;
      const w = Math.random() * TAU; F.visit = { t: 0, fly: 5.5, stay: 14 + 14 * Math.random(), leave: false, from: new THREE.Vector3(at.x + 2.6 * Math.sin(w), 1.9 + 0.5 * Math.random(), at.z + 2.6 * Math.cos(w)), w }; g.visible = true;
    }
    const v = F.visit; v.t += dt; const ok = now.spot(at, up); let glow;
    if (v.t < v.fly) { const k = v.t / v.fly, e = k * k * (3 - 2 * k); to.copy(v.from).lerp(at, e); const loose = (1 - e) * 0.28; to.x += loose * Math.sin(v.t * 2.3 + v.w); to.z += loose * Math.cos(v.t * 1.9); to.y += loose * Math.sin(v.t * 3.1) + 0.10 * Math.sin(Math.PI * e); g.position.copy(to); q.setFromAxisAngle(Y, v.w + v.t); g.quaternion.slerp(q, 0.1); if (!ok || !now.still) v.leave = true; }
    else if (!v.leave) { if (!v.on) { v.on = true; now.landed?.(); } g.position.copy(at); q.setFromUnitVectors(Y, up).multiply(new THREE.Quaternion().setFromAxisAngle(Y, v.w + 0.25 * Math.sin(v.t * 0.4))); g.quaternion.copy(q); if (v.t > v.fly + v.stay || !ok || !now.still) v.leave = true; }
    if (v.leave) { v.gone = (v.gone || 0) + dt; if (v.on) { v.on = false; now.left?.(); } g.position.y += dt * (0.25 + 0.5 * v.gone); g.position.x += dt * 0.7 * Math.sin(v.w + v.gone); g.position.z += dt * 0.7 * Math.cos(v.w + v.gone); if (v.gone > 4) { F.visit = null; g.visible = false; return; } }
    { const s = v.t % 2.7; glow = smooth(s, 0, 0.16) * (1 - smooth(s, 0.32, 0.85)); if (v.gone) glow *= 1 - v.gone / 4; }
    lamp.emissiveIntensity = 3.2 * glow; halo.material.opacity = 0.75 * glow;
  } };
}
function glowMap() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.55)'); r.addColorStop(0.4, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }
