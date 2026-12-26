import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIREPIT, PIT, firepitChairs } from './firepit.js';

// A log round beside each chair at the firepit, with a roasting stick and a bowl of marshmallows, and how a marshmallow toasts.
// Every bit of its skin has its own temperature. It takes heat from the coals and flames it faces, loses some to the air and
// some to the middle, and browns faster the hotter and the darker it gets. Turn it or one side burns.
export const STICK = { long: 1.60, at: 1.555, grip: 0.17, r: 0.0058 };        // the marshmallow's middle and the hand's place, up from the butt
export const MALLOW = { r: 0.0155, half: 0.0145, kg: 0.0072 };
// a green branch is never quite straight: how far its middle is off the line at this height, for the shape a
const bendAt = (y, a) => (0.006 * Math.sin(y * 4.2 + a) - 0.006 * Math.sin(a)) * smooth(y, 0.25, 0.6) * (1 - smooth(y, 1.3, 1.5));
export const TOAST = new THREE.Vector3(-0.33, 0.465, 1.875);      // the best spot, in a chair's own frame: beside the flames, far enough over the coals that the heat meets its side and not its end
const SIDE = { x: -0.572, z: 0.07, r: 0.145, h: 0.50 }, HOLE = new THREE.Vector3(-0.475, 0.50, 0.14), LEAN = new THREE.Vector3(-0.07, 0.77, 0.62).normalize();
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---- the heat right over the coals. Positions are measured from the middle of the ring; y = 0 is the ground. ----
const BED = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [0.20 * Math.sin(i * TAU / 6), 0.20 * Math.cos(i * TAU / 6)])], AREA = Math.PI * 0.30 ** 2 / BED.length;
const COAL_K = 1110, SIGMA = 5.67e-8, GLOW = 0.9 * SIGMA * COAL_K ** 4 / Math.PI;      // red-orange coals, W/m2 per steradian
const _rays = [];
function raysAt(p) {      // [x, y, z, W/m2] of everything hot that shines on this spot
  let n = 0; const put = (x, y, z, e) => { const r = _rays[n] ||= [0, 0, 0, 0]; r[0] = x; r[1] = y; r[2] = z; r[3] = e; n++; };
  for (const [x, z] of BED) { const dx = x - p.x, dy = 0.17 - p.y, dz = z - p.z, r2 = Math.max(0.006, dx * dx + dy * dy + dz * dz), r = Math.sqrt(r2), c = Math.max(0, -dy / r); if (c > 0) put(dx / r, dy / r, dz / r, PIT.coals * GLOW * AREA * c / r2); }    // (the glowing tops of the coals and the logs lying in them)
  for (const [h, share] of FIREPIT.points) { const dx = -p.x, dy = h - p.y, dz = -p.z, r2 = Math.max(0.05, dx * dx + dy * dy + dz * dz), r = Math.sqrt(r2); put(dx / r, dy / r, dz / r, 0.86 * PIT.k * FIREPIT.watts * share / (4 * Math.PI * r2)); }
  return n;
}
export const inFlames = p => PIT.k * smooth(0.27 * (1 - 0.45 * (p.y - 0.1)) + 0.05 - Math.hypot(p.x, p.z), 0, 0.09) * (p.y > 0.05 && p.y < 1.0 ? 1 : 0);

const ROUND = 28, UP = 13;     // how finely its skin is followed
const TONES = [[0, 0.90, 0.87, 0.82], [0.22, 0.88, 0.78, 0.58], [0.6, 0.72, 0.46, 0.19], [1.0, 0.44, 0.20, 0.065], [1.6, 0.15, 0.058, 0.026], [2.6, 0.022, 0.018, 0.016]];
function tone(b, out, i) { let k = 1; while (k < TONES.length - 1 && TONES[k][0] < b) k++; const [b0, ...c0] = TONES[k - 1], [b1, ...c1] = TONES[k], f = clamp((b - b0) / (b1 - b0), 0, 1); for (let j = 0; j < 3; j++) out[i + j] = c0[j] + (c1[j] - c0[j]) * f; }

function createMallow(random) {
  // a soft little drum: rounded edges, very slightly lumpy
  const pos = [], idx = [], n = UP + 1, e = 0.0045, R = MALLOW.r, H = MALLOW.half;
  for (let j = 0; j <= UP; j++) { const s = j / UP; let r, y; if (s < 0.2) { r = 0.001 + (R - e) * s / 0.2; y = -H; } else if (s < 0.32) { const a = (s - 0.2) / 0.12 * Math.PI / 2; r = R - e + e * Math.sin(a); y = -H + e - e * Math.cos(a); } else if (s <= 0.68) { r = R; y = -H + e + (2 * H - 2 * e) * (s - 0.32) / 0.36; } else if (s < 0.8) { const a = (s - 0.68) / 0.12 * Math.PI / 2; r = R - e + e * Math.cos(a); y = H - e + e * Math.sin(a); } else { r = 0.001 + (R - e) * (1 - s) / 0.2; y = H; }
    for (let i = 0; i < ROUND; i++) { const a = i / ROUND * TAU, w = 1 + 0.018 * Math.sin(3 * a + j) + 0.02 * (random() - 0.5); pos.push(Math.sin(a) * r * w, y, Math.cos(a) * r * w); if (j < UP) { const p = j * ROUND + i, q = j * ROUND + (i + 1) % ROUND; idx.push(p, q, p + ROUND, q, q + ROUND, p + ROUND); } } }
  const N = pos.length / 3, base = new Float32Array(pos), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)); g.setIndex(idx); g.computeVertexNormals();
  const nor = g.attributes.normal.array.slice(), T = new Float32Array(N).fill(20), B = new Float32Array(N), rate = Float32Array.from({ length: N }, () => 0.8 + 0.45 * random()), blister = Float32Array.from({ length: N }, () => random());
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, sheen: 0.25, sheenRoughness: 0.6 }), mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.name = 'Marshmallow';
  const flame = mallowFlame(); mesh.add(flame.o);
  const M = { mesh, T, B, core: 20, puff: 0, burning: 0, burnt: 0, eaten: 0, dropped: false, sag: 0, peak: 20 };
  const _q = new THREE.Quaternion(), _n = V(), _p = V(), _d = V(); let since = 9, drawn = -1;
  M.fresh = () => { T.fill(20); B.fill(0); Object.assign(M, { held: false, brown: 0, skin: 20, core: 20, puff: 0, burning: 0, burnt: 0, eaten: 0, sag: 0, peak: 20 }); mesh.visible = true; mesh.position.set(0, 0, 0); mesh.quaternion.identity(); drawn = -1; M.draw(true); };
  M.blow = () => { const was = M.burning > 0.05; M.burning = 0; return was; };
  // p: its middle, from the middle of the ring. air: C. wind: breath or breeze, m/s
  M.heat = (dt, p, air, wind = 0.4) => {
    air += 110 * PIT.k * Math.exp(-((p.x * p.x + p.z * p.z) / 0.18 + Math.max(0, p.y - 1.2) ** 2 / 0.3));      // hot air round the fire
    mesh.getWorldQuaternion(_q); const n = raysAt(p), R = _rays, lick = inFlames(p), h = 13 + 14 * Math.sqrt(wind), gasT = air + 640 * lick; let into = 0, hot = 0, mean = 0, meanT = 0;
    const steps = Math.max(1, Math.ceil(dt / 0.05)), ds = dt / steps;
    for (let i = 0; i < N; i++) {
      _n.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]).applyQuaternion(_q); let E = 0;
      for (let k = 0; k < n; k++) { const r = R[k], c = _n.x * r[0] + _n.y * r[1] + _n.z * r[2]; if (c > 0) E += c * r[3]; }
      E *= 0.52 + 0.26 * smooth(B[i], 0.05, 1.3); E += 19000 * M.burning;
      for (let s = 0; s < steps; s++) {
        const t = T[i], K = t + 273, out = h * (t - air) * (1 - lick) - 32 * lick * (gasT - t) + 0.9 * SIGMA * (K ** 4 - (air + 273) ** 4), inn = 11 * (t - M.core);
        T[i] = clamp(t + ds * (E - out - inn) / 520, air - 5, 520); into += inn * ds / steps;
        if (t > 105) B[i] = Math.min(4, B[i] + ds * rate[i] * Math.min(1.6, 0.045 * Math.exp((t - 160) / 22)));      // about 20 s at 320 F, a couple of seconds at 400 F
      }
      { const c = i % ROUND, j = i - c, k = Math.min(0.2, dt * 0.55); let s = T[j + (c + 1) % ROUND] + T[j + (c + ROUND - 1) % ROUND], q = 2; if (j) { s += T[i - ROUND]; q++; } if (i + ROUND < N) { s += T[i + ROUND]; q++; } T[i] += k * (s / q - T[i]); }     // the sticky skin evens out a little
      mean += B[i]; meanT += T[i]; if (B[i] > 1.7 && T[i] > 285) hot++; if (T[i] > M.peak) M.peak = T[i];
    }
    { let q = 0; for (let i = 4 * ROUND; i < 10 * ROUND; i++) q += B[i]; M.brown = 0.5 * mean / N + 0.5 * q / (6 * ROUND); } M.skin = meanT / N; M.core += clamp(into * steps / N * 0.0044 / (MALLOW.kg * 2000), -3, 3);
    // sugar vapour off a black, very hot patch catches; it burns until the outside is all char, or someone blows it out
    if (!M.burning && (hot > N * 0.06 || lick > 0.6 && M.skin > 250)) { M.burning = 0.15; M.caught = true; }
    if (M.burning) { M.burning = Math.min(1, M.burning + dt * 0.5); M.burnt += dt; if (M.burnt > 24 || M.brown > 3.6) M.burning = Math.max(0, M.burning - dt); }
    const soft = smooth(M.core, 24, 42); M.puff += ((soft * (M.skin > 60 ? 1 : 0.35)) - M.puff) * -Math.expm1(-dt / 5); M.sag = soft;
    flame.step(dt, M.burning, _q); since += dt; if (since > 0.12) { since = 0; M.draw(); }
  };
  // its shape and colour as they are now. Bitten: what is past the bite is gone, and the inside shows, white and stringy.
  M.draw = force => {
    const key = Math.round((M.brown || 0) * 200) + M.puff * 97 + M.eaten * 1e4 + M.sag * 31; if (!force && Math.abs(key - drawn) < 0.4) return; drawn = key;
    const P = g.attributes.position.array, C = g.attributes.color.array, grow = 1 + 0.30 * M.puff, cut = H * (1 - 2 * M.eaten); mesh.getWorldQuaternion(_q); _d.set(0, -1, 0).applyQuaternion(_q.invert());
    for (let i = 0; i < N; i++) { const lump = 1 + 0.10 * M.puff * (blister[i] - 0.4) + 0.05 * smooth(B[i], 1, 2) * (blister[i] - 0.5); let x = base[i * 3] * grow * lump, y = base[i * 3 + 1] * (1 + 0.16 * M.puff), z = base[i * 3 + 2] * grow * lump; tone(B[i], C, i * 3);
      if (M.eaten && y > cut) { const r = Math.hypot(x, z); y = cut - 0.0035 * (1 - (r / R) ** 2) + 0.0022 * (blister[i] - 0.5); if (r < R * 0.94) { C[i * 3] = 0.93; C[i * 3 + 1] = 0.90; C[i * 3 + 2] = 0.84; } }
      const s = 0.0055 * M.sag * (M.held ? 0.2 : 1) * (1 - Math.min(1, Math.hypot(x, z) / R) * 0.2); P[i * 3] = x + _d.x * s; P[i * 3 + 1] = y + _d.y * s; P[i * 3 + 2] = z + _d.z * s; }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
  };
  // how brown each side is: around the stick in four quarters, and the end
  M.sides = () => { const q = [0, 0, 0, 0], c = [0, 0, 0, 0], t = [0, 0, 0, 0]; for (let j = 4; j <= 9; j++) for (let i = 0; i < ROUND; i++) { const k = Math.floor(i / ROUND * 4); q[k] += B[j * ROUND + i]; t[k] += T[j * ROUND + i]; c[k]++; } return q.map((v, k) => ({ brown: v / c[k], c: t[k] / c[k], at: (k + 0.5) / 4 * TAU })); };
  M.fresh(); M.brown = 0; M.skin = 20; return M;
}
export const toastWord = b => b < 0.12 ? 'still white' : b < 0.35 ? 'just turning cream' : b < 0.8 ? 'golden' : b < 1.3 ? 'deep brown' : b < 2 ? 'nearly black' : 'burnt black';

function mallowFlame() {
  const m = new THREE.ShaderMaterial({ uniforms: { clock: { value: 0 }, k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 u; void main() { u = uv; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 side = normalize(cross(up, vec3(0.0, 0.0, 1.0))); c.xyz += side * position.x + up * position.y + vec3(0.0, 0.0, 0.017); gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 u; uniform float clock, k; float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.2))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() { vec2 p = vec2(u.x * 2.0 - 1.0, u.y); p.x += (n(vec2(p.x * 2.0, p.y * 3.0 - clock * 4.0)) - 0.5) * 0.7 * p.y; float w = (0.62 - 0.5 * p.y) * smoothstep(0.0, 0.2, p.y + 0.05), a = smoothstep(w, w * 0.35, abs(p.x)) * smoothstep(1.0, 0.45, p.y + 0.35 * n(vec2(p.x * 3.0, p.y * 4.0 - clock * 5.0)));
        gl_FragColor = vec4(mix(vec3(0.25, 0.35, 1.0) * 0.5, mix(vec3(1.0, 0.72, 0.25), vec3(1.0, 0.33, 0.06), p.y), smoothstep(0.0, 0.25, p.y)) * a * k * 1.5, 1.0); }` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.12).translate(0, 0.036, 0), m); o.frustumCulled = false; o.renderOrder = 8; o.visible = false; o.raycast = () => {};
  return { o, step(dt, k) { o.visible = k > 0.02; m.uniforms.k.value = k; m.uniforms.clock.value += dt; } };
}

// ---- the things themselves ----
function stickGeometry(random) {   // a green branch: bark on the lower part, whittled pale to a point
  const g = new THREE.CylinderGeometry(0.0022, STICK.r, STICK.long, 9, 40).translate(0, STICK.long / 2, 0), p = g.attributes.position, c = new Float32Array(p.count * 3), a = random() * 6;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1 + 0.10 * Math.sin(y * 31 + a) * Math.sin(y * 13), bend = bendAt(y, a), pale = y > STICK.long - 0.17 + 0.012 * Math.sin(p.getX(i) * 900), t = 0.85 + 0.3 * random(); p.setXYZ(i, p.getX(i) * k + bend, y, p.getZ(i) * k); c.set(pale ? [0.62 * t, 0.46 * t, 0.27 * t] : [0.115 * t, 0.075 * t, 0.045 * t], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); g.userData.a = a; return g;
}
function ringsMap(random) {   // the sawn end of a log: rings, a few checks running out from the middle
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S), w = Array.from({ length: 5 }, () => [random() * 6, random() * 6]), cracks = Array.from({ length: 4 }, () => [random() * TAU, 0.35 + 0.6 * random()]);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = (i - 124) / 128, v = (j - 131) / 128, r = Math.hypot(u, v), a = Math.atan2(v, u); let q = r * (1 + 0.02 * Math.sin(2 * a + w[0][0]) + 0.012 * Math.sin(5 * a + w[1][0])), ring = 0.5 + 0.5 * Math.sin(q * 118 + 1.6 * Math.sin(q * 17 + w[2][0])), t = 0.80 + 0.13 * ring + 0.05 * (random() - 0.5) - 0.14 * smooth(r, 0.0, 1.0); for (const [ca, far] of cracks) { const d = Math.abs(Math.atan2(Math.sin(a - ca), Math.cos(a - ca))) * r; if (r < far && d < 0.010 * (1 - r / far) + 0.003) t *= 0.45; } im.data.set([214 * t, 172 * t, 122 * t, 255], (j * S + i) * 4); }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export const sideSolids = () => firepitChairs.map(c => [c.x + SIDE.x * Math.cos(c.yaw) + SIDE.z * Math.sin(c.yaw), c.z - SIDE.x * Math.sin(c.yaw) + SIDE.z * Math.cos(c.yaw), SIDE.r * 1.8, SIDE.r * 1.8, SIDE.h, c.yaw]);

export function buildRoasting(pit, random) {
  const loader = new THREE.TextureLoader(), barkMat = new THREE.MeshStandardMaterial({ color: 0x8a7560, roughness: 0.95 }), top = new THREE.MeshStandardMaterial({ map: ringsMap(random), roughness: 0.85 }), tin = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.35, side: THREE.DoubleSide }), rim = new THREE.MeshStandardMaterial({ color: 0x23324a, roughness: 0.4 }), wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), white = new THREE.MeshStandardMaterial({ color: 0xf0ebe2, roughness: 0.7 });
  loader.loadAsync(new URL('forest-bark.webp', import.meta.url).href).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); barkMat.map = t; barkMat.color.set(0xd8c8b4); barkMat.needsUpdate = true; }).catch(() => {});
  const bowl = new THREE.LatheGeometry([[0, 0.002], [0.034, 0.002], [0.040, 0.006], [0.056, 0.036], [0.060, 0.038], [0.057, 0.034], [0.042, 0.004]].map(p => new THREE.Vector2(...p)), 28), lip = new THREE.TorusGeometry(0.0592, 0.0016, 6, 32).rotateX(Math.PI / 2).translate(0, 0.0375, 0);
  const drum = new THREE.CylinderGeometry(MALLOW.r, MALLOW.r, MALLOW.half * 2, 16, 1), soft = (() => { const l = []; for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + Math.PI * i / 12; l.push(new THREE.Vector2(MALLOW.r - 0.005 + 0.005 * Math.cos(a), -MALLOW.half + 0.005 + 0.005 * Math.sin(a))); } const pts = [new THREE.Vector2(0, -MALLOW.half), ...l, ...l.map(p => new THREE.Vector2(p.x, -p.y)).reverse(), new THREE.Vector2(0, MALLOW.half)]; return new THREE.LatheGeometry(pts, 14); })(); drum.dispose();
  const shadow = o => { o.castShadow = o.receiveShadow = true; return o; };
  const sets = firepitChairs.map((at, i) => {
    const g = new THREE.Group(); g.name = 'Firepit side table ' + (i + 1); g.position.set(at.x - FIREPIT.x, 0, at.z - FIREPIT.z); g.rotation.y = at.yaw; pit.add(g);
    const lg = new THREE.CylinderGeometry(SIDE.r, SIDE.r * 1.05, SIDE.h, 30, 5), p = lg.attributes.position, k = random() * 6; for (let q = 0; q < p.count; q++) { const a = Math.atan2(p.getX(q), p.getZ(q)), w = 1 + 0.022 * Math.sin(3 * a + k) + 0.012 * Math.sin(8 * a + 2 * k); p.setX(q, p.getX(q) * w); p.setZ(q, p.getZ(q) * w); } lg.computeVertexNormals();
    const log = shadow(new THREE.Mesh(lg, [barkMat, top, top])); log.position.set(SIDE.x, SIDE.h / 2, SIDE.z); log.rotation.y = random() * 6; log.name = 'Log round'; g.add(log);
    const dish = new THREE.Group(); dish.position.set(SIDE.x - 0.045, SIDE.h, SIDE.z - 0.055); dish.add(shadow(new THREE.Mesh(bowl, tin)), new THREE.Mesh(lip, rim)); g.add(dish);
    const heap = []; const spots = [[0, 0.018, 0, 1], [0.030, 0.019, 0.006, 0], [-0.017, 0.019, 0.027, 0], [-0.017, 0.020, -0.028, 1], [0.012, 0.043, 0.012, 0], [-0.014, 0.045, -0.006, 1], [0.013, 0.046, -0.019, 0]];
    for (const [x, y, z, flat] of spots) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(flat ? Math.PI / 2 + 0.3 * (random() - 0.5) : 0.35 * (random() - 0.5), random() * 6, 0.35 * (random() - 0.5)); o.updateMatrix(); heap.push(soft.clone().applyMatrix4(o.matrix)); }
    dish.add(shadow(new THREE.Mesh(mergeGeometries(heap), white)));
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a110a })); hole.position.copy(HOLE).y += 0.0008; g.add(hole);
    const s = new THREE.Group(); s.name = 'Roasting stick ' + (i + 1); const branch = stickGeometry(random); s.add(shadow(new THREE.Mesh(branch, wood))); s.position.copy(HOLE).addScaledVector(LEAN, -0.045); s.quaternion.setFromUnitVectors(V(0, 1, 0), LEAN); g.add(s);
    const m = createMallow(random), seat = new THREE.Group(); seat.position.y = STICK.at; s.add(seat); seat.add(m.mesh);
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6, 5, true), white); strand.visible = false; strand.frustumCulled = false; strand.raycast = () => {}; pit.add(strand);
    return { i, key: 'firepit ' + (i + 1), side: g, g: s, bendAt: y => bendAt(y, branch.userData.a), seat, mallow: m, strand, home: { p: s.position.clone(), q: s.quaternion.clone() }, radiusAt: () => STICK.r, kind: 'stick', by: null, bare: 0 };
  });
  const _w = V(), _o = V();
  return { sets, solids: sideSolids,
    // heats every marshmallow that is anywhere near the fire or still warm. seen(set): someone could see a new one appear.
    step(dt, { air, wind, seen }) {
      pit.updateWorldMatrix(true, false); pit.getWorldPosition(_o);
      for (const s of sets) { const m = s.mallow;
        if (m.mesh.visible && (s.by || m.skin > air + 6 || m.burning)) { m.mesh.getWorldPosition(_w).sub(_o); m.heat(Math.min(dt, 0.1), _w, air, s.blow ? 9 : 0.4 + 0.5 * wind); }
        // a fresh one goes on once the stick is back in its place and nobody is watching
        if (!s.by && !s.eating && (!m.mesh.visible || m.brown > 0.05 || m.eaten)) { s.bare += dt; if (s.bare > 25 && !seen(s)) { s.seat.add(m.mesh); m.fresh(); s.bare = 0; } } else s.bare = 0; }
    },
    bare(s) { const m = s.mallow.mesh; s.strand.visible = false; s.seat.add(m); m.visible = false; m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1); },
    putBackStick(s) { s.side.add(s.g); s.g.position.copy(s.home.p); s.g.quaternion.copy(s.home.q); s.g.scale.setScalar(1); },
    putBack(s) { s.side.add(s.g); s.g.position.copy(s.home.p); s.g.quaternion.copy(s.home.q); s.g.scale.setScalar(1); s.by = null; s.blow = false; s.strand.visible = false; if (s.mallow.mesh.parent !== s.seat) { s.seat.add(s.mallow.mesh); s.mallow.mesh.visible = false; s.mallow.mesh.position.set(0, 0, 0); s.mallow.mesh.quaternion.identity(); s.mallow.mesh.scale.setScalar(1); } },
    // melted sugar pulls into a string between two spots (in the world) until it is stretched too far
    pull(s, a, b) { const d = b.clone().sub(a), L = d.length(), k = clamp(1 - (L - 0.012) / 0.11, 0, 1); s.strand.visible = L > 0.004 && k > 0; if (!s.strand.visible) return false; pit.worldToLocal(s.strand.position.copy(a).addScaledVector(d, 0.5)); s.strand.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()).premultiply(pit.getWorldQuaternion(new THREE.Quaternion()).invert()); const r = 0.0009 + 0.0030 * k * k; s.strand.scale.set(r, L, r); return true; },
    where: s => s.mallow.mesh.getWorldPosition(V()).sub(pit.getWorldPosition(V())) };
}
