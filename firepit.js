import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { charredWood } from './cabin-hearth.js';
import { snowOnto } from './snow.js';

// A dry-stacked fieldstone fire ring, 3 ft across inside and 13 in high, on a round of gravel, with four Adirondack chairs.
// It sits on the line where the grass gives way to leaves, straight across the clearing from the gazebo.
// x and z are in the clearing's frame, y = 0 is the ground.
export const FIREPIT = {
  x: -10.0, z: 8.6, gap: Math.atan2(11.2, -9.6),   // the middle, and which way the gap between the chairs faces: the front steps
  inner: 0.46, outer: 0.68, wall: 0.33,             // the ring of stones
  gravel: 2.75, seatR: 2.0, door: 3.35,             // how far out the gravel, the chairs and the way in are
  // One chair, in its own frame (+z is the way you face). Sizes from a classic Adirondack plan: 15 3/8 in seat, 23 in arms, 36 in tall.
  chair: { top: 0.39, front: 0.40, slope: 0.14, backY: 0.60, backZ: -0.185, lean: 0.295, high: 0.93, arm: 0.33, armTop: 0.585 },
  // About 4.5 kg of wood an hour is 19 kW, and near a third of that leaves as radiant heat: [height above the ground, share]
  watts: 5600, points: [[0.30, 0.35], [0.55, 0.40], [0.80, 0.25]],
};
const P = FIREPIT, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export const firepitChairs = [1, 2, 3, 4].map(i => { const a = P.gap + i * TAU / 5; return { x: P.x + Math.sin(a) * P.seatR, z: P.z + Math.cos(a) * P.seatR, yaw: a + Math.PI }; });
export const firepitDoor = (r = P.door) => [P.x + Math.sin(P.gap) * r, P.z + Math.cos(P.gap) * r];
const away = (x, z) => Math.hypot(x - P.x, z - P.z);
export const atFirepit = (x, z) => away(x, z) < P.gravel + 0.1;
export const clearForFirepit = (x, z) => away(x, z) < P.gravel + 0.02;
// The ring of stones as two crossed squares, which together make an eight-sided solid: [x, z, width, depth, height, yaw]
export const firepitSolids = () => [0, Math.PI / 4].map(y => [P.x, P.z, 2 * 0.655, 2 * 0.655, P.wall, y]);

// ---- the fire itself: how it burns, and the heat it gives ----
// k is the flames (1 is a full blaze), coals glow on after the flames are gone, stone is the ring's own temperature.
export const PIT = { lit: true, k: 1, coals: 1, soak: 0, stone_c: 40, flicker: 1, snow: new Float32Array(16).fill(1), lying: new Float32Array(16), had: 0 };
const SNOW_STEP = 0.25, SNOW_REACH = 4;   // the melted circle is followed in rings this far apart, out to here
const power = () => P.watts * (0.86 * PIT.k + 0.14 * PIT.coals);
export function firepitStep(dt, { air, rain, snow }) {
  const f = PIT, wet = Math.max(rain, 0);
  // rain takes the flames down and wets the wood; the wood dries again once it stops
  const low = 1 - 0.72 * smooth(wet, 2, 18); f.soak += (smooth(wet, 1, 14) - f.soak) * -Math.expm1(-dt / (wet > 1 ? 25 : 60));
  const want = f.lit ? Math.min(low, 1 - 0.4 * f.soak) * (1 - 0.08 * Math.min(1, snow)) : 0;
  f.k += (want - f.k) * -Math.expm1(-dt / (want > f.k ? 5 : f.lit ? 6 : 1.6)); if (!f.lit && f.k < 0.004) f.k = 0;
  f.coals += ((f.lit ? 0.35 + 0.65 * f.k : 0) - f.coals) * -Math.expm1(-dt / (f.lit ? 14 : wet > 2 ? 30 : 150)); if (f.coals < 0.004) f.coals = 0;
  f.stone_c += (air + 62 * (0.8 * f.k + 0.2 * f.coals) * (1 - 0.35 * f.soak) - f.stone_c) * -Math.expm1(-dt / 240);
}
// The radiant heat reaching a spot, W/m2, for a surface facing straight at each part of the fire. each(unit x, y, z, W/m2) hears about every part.
export function firepitRays(x, y, z, each) {
  const W = power(); if (W < 5) return 0;
  const dx = P.x - x, dz = P.z - z, flat = Math.hypot(dx, dz); let sum = 0;
  if (flat > 9) return 0;
  for (const [h, share] of P.points) {
    const dy = h - y; if (flat > 0.57 && h - dy * (0.57 / flat) < P.wall) continue;    // the stones are in the way
    const r2 = Math.max(0.09, flat * flat + dy * dy), r = Math.sqrt(r2), E = W * share / (4 * Math.PI * r2); sum += E; each?.(dx / r, dy / r, dz / r, E);
  }
  return sum;
}
// Warm air: the plume goes up, so only the air close by is heated.
export const firepitAir = (x, z) => 4.5 * (0.9 * PIT.k + 0.1 * PIT.coals) * Math.exp(-away(x, z) / 1.1);
// How much warmer the gravel is than it would be, from the heat falling on it and the hot stones beside it.
export const gravelWarmth = (x, z) => 16 * (0.7 * PIT.k + 0.3 * PIT.coals) * Math.exp(-Math.max(0, away(x, z) - P.outer) / 0.7);
// Snow near the fire: each ring of ground gains what falls and loses what the fire melts. we: mm of water lying in the open.
export function firepitMelt(dt, we, speed) {
  const f = PIT, grew = we - f.had, hours = grew > 2 ? 3 : dt * speed / 3600; f.had = we;     // snow put down all at once has had the fire beside it all along
  for (let i = 0; i < 16; i++) {
    const r = i * SNOW_STEP; let q = 0;
    for (const [h, share] of P.points) if (r < P.inner || r > 0.57 && h - h * (0.57 / r) >= P.wall) q += 0.7 * power() * share * h / (4 * Math.PI * (r * r + h * h) ** 1.5);
    q += (0.75 * f.k + 0.25 * f.coals) * (r < P.outer ? 900 : 380 * Math.exp(-(r - P.outer) / 0.45));       // warm ground and stones
    f.lying[i] = we <= 0 ? 0 : clamp(f.lying[i] + grew - q / 92.8 * hours, 0, we);
    f.snow[i] = we > 0 ? f.lying[i] / we : 1;
  }
}
export function firepitSnow(x, z) { const r = away(x, z) / SNOW_STEP; if (r >= 15) return 1; const i = Math.floor(r); return THREE.MathUtils.lerp(PIT.snow[i], PIT.snow[i + 1], r - i); }
export const snowRings = { value: PIT.snow }, snowRingAt = { value: new THREE.Vector4(P.x, P.z, 1 / SNOW_STEP, SNOW_REACH) };
// Where along a ray the fire is, or null. The ray is in the clearing's frame.
const _ball = new THREE.Sphere(new THREE.Vector3(P.x, 0.34, P.z), 0.60), _at = new THREE.Vector3();
export function firepitHit(ray) { return ray.intersectSphere(_ball, _at) ? _at.distanceTo(ray.origin) : null; }

// ---- what it looks like ----
function noiseMap(random) {
  const n = 64, d = new Uint8Array(n * n); for (let i = 0; i < d.length; i++) d[i] = random() * 256;
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const BOX = new THREE.Vector3(0.96, 1.36, 0.96);
// A round fire seen from any side: each pixel walks through the box and gathers the light of the flames it crosses.
function flameMaterial(random) {
  return new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, climbed: { value: 0 }, grain: { value: 0 }, strength: { value: 1 }, lean: { value: new THREE.Vector2() }, noiseMap: { value: noiseMap(random) } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec3 vAt, vEye;
      void main() { vAt = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float clock, climbed, grain, strength; uniform vec2 lean; uniform sampler2D noiseMap; varying vec3 vAt, vEye;
      const vec3 HALF = vec3(${(BOX.x / 2).toFixed(3)}, ${(BOX.y / 2).toFixed(3)}, ${(BOX.z / 2).toFixed(3)});
      float n(vec2 u) { return texture2D(noiseMap, u / 64.0).r; }
      void main() {
        vec3 ray = normalize(vAt - vEye), inv = mix(vec3(-1.0), vec3(1.0), step(vec3(0.0), ray)) / max(abs(ray), vec3(1e-5));
        vec3 far = max((-HALF - vAt) * inv, (HALF - vAt) * inv);
        const int STEPS = 34; float len = min(min(far.x, far.y), far.z) / float(STEPS);
        vec3 p = vAt + ray * len * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + grain);   // the grain is a new one every frame, and the eye smooths it away
        float R = 0.17 + 0.15 * strength, H = 0.22 + 0.98 * strength; vec4 sum = vec4(0.0);
        for (int i = 0; i < STEPS; i++) {
          float h = p.y + HALF.y; vec2 q = p.xz - lean * h * h;
          float rise = climbed;      // how far the hot gas has climbed since the fire began: it only ever grows, and every layer below moves up with it at the same pace
          vec2 curl = vec2(n(vec2(q.x * 4.5 + q.y * 2.1, h * 3.4 - rise)), n(vec2(q.y * 4.5 - q.x * 2.1 + 21.0, h * 3.4 - rise * 1.06))) - 0.5;
          vec2 fine = vec2(n(vec2(q.x * 15.0 + q.y * 6.0 + 7.0, h * 9.0 - rise * 2.6)), n(vec2(q.y * 15.0 - q.x * 6.0 + 40.0, h * 9.0 - rise * 2.5))) - 0.5;
          q += curl * (0.05 + 0.40 * h) + fine * (0.03 + 0.10 * h);
          float r = length(q) / R;
          float lift = h * 3.0 - rise * 0.9, tongue = 0.5 * (n(vec2(q.x * 11.0 + q.y * 4.0 + 3.0, lift)) + n(vec2(q.y * 11.0 - q.x * 4.0 + 33.0, lift + 5.0))), slow = n(vec2(clock * 0.8, 9.0));   // a gap that climbs cuts a lick off at its root and carries it away upward
          float split = n(vec2(q.x * 24.0 + q.y * 9.0 + 17.0, h * 5.0 - rise * 1.5));
          float top = H * (0.10 + 1.02 * smoothstep(0.24, 0.76, tongue) + 0.16 * (slow - 0.5)) * (1.0 - 0.72 * r * r);
          float fuel = min(top - h, (1.0 - r) * 0.30);
          float body = smoothstep(-0.015, 0.075, fuel) * smoothstep(-0.02, 0.34, h) * (0.30 + 0.95 * split);   // licks with gaps between them, thin down among the logs
          float hot = smoothstep(-0.02, 0.21, fuel) * (1.0 - 0.42 * h / H) * (0.72 + 0.45 * split);
          vec3 col = mix(vec3(0.95, 0.075, 0.003), vec3(1.0, 0.44, 0.022), smoothstep(0.0, 0.55, hot));
          col = mix(col, vec3(1.0, 0.86, 0.42), hot * hot);
          float a = 1.0 - exp(-body * len * 9.5);
          sum.rgb += (1.0 - sum.a) * a * col; sum.a += (1.0 - sum.a) * a; p += ray * len;
        }
        if (sum.a < 0.01) discard;
        gl_FragColor = vec4(sum.rgb / sum.a, sum.a);
        #include <colorspace_fragment>
      }` });
}
function sparks(random) {
  const N = 44, seed = new Float32Array(N * 3); for (let i = 0; i < seed.length; i++) seed[i] = random();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { clock: { value: 0 }, strength: { value: 1 }, wind: { value: new THREE.Vector2() }, px: { value: 900 } },
    vertexShader: `uniform float clock, strength, px; uniform vec2 wind; varying float vA;
      void main() {
        float life = 1.1 + 1.5 * position.y, turn = clock / life + position.x * 9.0, t = fract(turn), k = fract(sin(floor(turn) * 12.9 + position.z * 78.2) * 4375.5);
        float a = 6.283 * fract(k * 7.0 + position.x), r = 0.05 + 0.15 * k, up = 0.35 + (0.7 + 1.5 * k) * t * (1.0 - 0.25 * t);
        vec3 p = vec3(cos(a + 2.2 * t) * (r + 0.22 * t), up, sin(a + 2.2 * t) * (r + 0.22 * t));
        p.xz += 0.05 * vec2(sin(t * 17.0 + k * 40.0), cos(t * 14.0 + k * 23.0)) * t + wind * t * t * life * 0.6;
        bool on = fract(k * 13.0) < 0.62 * strength * strength;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = on ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = clamp(0.0055 * px / max(0.1, -mv.z), 1.5, 7.0); vA = (1.0 - t) * smoothstep(0.0, 0.08, t);
      }`,
    fragmentShader: `varying float vA; void main() { vec2 c = gl_PointCoord - 0.5; float d = 1.0 - smoothstep(0.12, 0.5, length(c)); gl_FragColor = vec4(mix(vec3(1.0, 0.22, 0.02), vec3(1.0, 0.72, 0.28), vA), vA * d);
      #include <colorspace_fragment>
    }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 7; p.name = 'Firepit sparks'; return p;
}
// Smoke, and steam when rain or snow lands in the fire: soft puffs that rise, widen and go with the wind.
function smoke(random) {
  const N = 26, pos = new Float32Array(N * 3), look = new Float32Array(N * 4), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 900 }, tint: { value: new THREE.Color() }, glow: { value: 0 }, noiseMap: { value: noiseMap(random) } },
    vertexShader: `attribute vec4 look; uniform float px; varying vec4 vL; varying float vH;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(1000.0, look.x * px / max(0.2, -mv.z)); vL = look; vL.y *= smoothstep(0.3, 1.1, -mv.z); vH = position.y; }`,
    fragmentShader: `uniform vec3 tint; uniform float glow; uniform sampler2D noiseMap; varying vec4 vL; varying float vH;
      void main() { vec2 c = gl_PointCoord * 2.0 - 1.0; float s = sin(vL.z), k = cos(vL.z); vec2 q = mat2(k, s, -s, k) * c;
        float lump = texture2D(noiseMap, q * 0.035 + vL.z).r * 0.6 + texture2D(noiseMap, q * 0.09 + vL.z * 1.7).r * 0.4, d = 1.0 - smoothstep(0.12, 0.98, length(c) + 0.5 * (lump - 0.5));
        float a = d * d * vL.y; if (a < 0.003) discard;
        gl_FragColor = vec4(mix(tint, vec3(0.90, 0.93, 0.96) * (0.25 + 0.75 * tint.r / 0.60), vL.w) + vec3(0.55, 0.20, 0.05) * glow * exp(-1.6 * vH), a);
        #include <colorspace_fragment>
      }` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 8; o.name = 'Firepit smoke';
  const puffs = Array.from({ length: N }, (_, i) => ({ age: -i * 0.17, life: 4.4, x: 0, z: 0, seed: i * 2.4, amt: 0, steam: 0 }));
  return { o, step(dt, windX, windZ, much, steam) {
    puffs.forEach((p, i) => {
      p.age += dt; if (p.age >= p.life) { p.age %= p.life; p.seed += 1.61; p.x = p.z = 0; p.steam = steam > 0 && (i % 3) / 3 < steam ? 1 : 0; p.amt = p.steam ? 0.34 * steam : much; }
      const t = clamp(p.age / p.life, 0, 1), go = -Math.expm1(-Math.max(0, p.age) * 1.2); p.x += windX * go * dt; p.z += windZ * go * dt;
      const sway = (0.05 + 0.20 * t) * go;
      pos[i * 3] = 0.12 * Math.cos(p.seed) + p.x + sway * Math.sin(p.age * 1.2 + p.seed); pos[i * 3 + 1] = (p.steam ? 0.35 : 0.75) + p.age * (0.72 + 0.05 * Math.sin(p.seed)); pos[i * 3 + 2] = 0.12 * Math.sin(p.seed) + p.z + sway * Math.cos(p.age * 1.05 + p.seed);
      look[i * 4] = 0.34 + 0.34 * Math.max(0, p.age); look[i * 4 + 1] = p.age < 0 ? 0 : p.amt * Math.min(1, p.age / 0.6) * (1 - t) ** 1.3; look[i * 4 + 2] = p.seed + 0.14 * p.age; look[i * 4 + 3] = p.steam;
    });
    g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true;
  } };
}

// Stones are wrapped in the rock photo from three sides at once, so no stone shows a seam.
function rockMaterial(texture, scale, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...extra });
  m.onBeforeCompile = sh => { sh.uniforms.rock = texture;
    sh.vertexShader = 'varying vec3 vRock, vRockN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRock = position; vRockN = normal;');
    sh.fragmentShader = 'uniform sampler2D rock; varying vec3 vRock, vRockN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 w = pow(abs(normalize(vRockN)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = vRock * ${scale.toFixed(2)};
        diffuseColor.rgb *= 1.55 * (texture2D(rock, q.zy).rgb * w.x + texture2D(rock, q.xz).rgb * w.y + texture2D(rock, q.xy).rgb * w.z); }`); };
  m.customProgramCacheKey = () => 'firepit-rock' + scale;
  return m;
}
function stone(random, w, h, d) {    // a rounded, slightly lumpy block
  const shell = new THREE.IcosahedronGeometry(1, 5); shell.deleteAttribute('uv'); shell.deleteAttribute('normal');
  const g = mergeVertices(shell), p = g.attributes.position, a = random() * 9, b = random() * 9, e = 3.4 + random() * 1.6, cut = [0, 1, 2].map(() => new THREE.Vector4(random() - 0.5, 0.25 + random() * 0.5, random() - 0.5, 0).normalize()), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let r = (Math.abs(v.x) ** e + Math.abs(v.y) ** e + Math.abs(v.z) ** e) ** (-1 / e);
    for (const c of cut) { const t = v.x * c.x + v.y * c.y + v.z * c.z; if (t > 0.05) r = Math.min(r, 1.12 / t); }
    r *= 1 + 0.035 * Math.sin(v.x * 5 + a) * Math.cos(v.z * 4 + b) + 0.018 * Math.sin(v.y * 11 + v.x * 9 + b) + 0.010 * Math.sin(v.z * 23 + a * 3) * Math.sin(v.x * 19 + b);
    p.setXYZ(i, v.x * r * w / 2, v.y * r * h / 2, v.z * r * d / 2);
  }
  g.computeVertexNormals(); return g;
}
const paintAll = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(fn(p.getX(i), p.getY(i), p.getZ(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
function ringStones(random) {
  const list = [], tones = [[0.86, 0.80, 0.70], [0.74, 0.73, 0.70], [0.92, 0.84, 0.72], [0.66, 0.68, 0.70], [0.80, 0.72, 0.62], [0.95, 0.92, 0.86]], mid = (P.inner + P.outer) / 2, m = new THREE.Matrix4(), e = new THREE.Euler();
  for (const [row, n, y, h] of [[0, 12, 0.075, 0.185], [1, 13, 0.242, 0.175]]) {
    const cuts = Array.from({ length: n }, () => 0.8 + 0.4 * random()), all = cuts.reduce((s, v) => s + v, 0); let a = row * 0.23;
    for (const c of cuts) {
      const span = c / all * TAU, w = span * mid * 1.09, hi = h * (0.94 + 0.12 * random()), g = stone(random, w, hi, (P.outer - P.inner) * (0.92 + 0.12 * random())), at = a + span / 2, tone = tones[Math.floor(random() * tones.length)], r = mid + (random() - 0.5) * 0.02; a += span;
      g.applyMatrix4(m.makeRotationFromEuler(e.set((random() - 0.5) * 0.07, at, (random() - 0.5) * 0.07, 'YXZ')).setPosition(Math.sin(at) * r, y + (hi - h) / 2, Math.cos(at) * r));
      list.push(paintAll(g, (x, yy, z) => { const s = 0.18 + 0.82 * smooth(Math.hypot(x, z), P.inner + 0.01, P.inner + 0.12) * (0.75 + 0.25 * smooth(yy, 0, 0.06)); return tone.map(t => t * s); }));   // sooty on the side of the fire
    }
  }
  return mergeGeometries(list);
}
function gravelMaps(random) {     // crushed stone from above: a colour for each pebble, and its height for the light to catch
  const S = 1024, col = new Uint8ClampedArray(S * S * 4), hi = new Uint8ClampedArray(S * S * 4);
  // stones thrown down in layers, small ones first: each is a squashed, turned, slightly lumpy disc, and the last to land lies on top
  const tall = new Float32Array(S * S), who = new Float32Array(S * S * 3);
  for (const [count, small, big, lift] of [[5200, 5, 9, 0], [2600, 8, 15, 0.22], [620, 13, 21, 0.38]]) for (let k = 0; k < count; k++) {
    const cx = random() * S, cy = random() * S, R = small + (big - small) * random() ** 1.6, sq = 0.62 + 0.36 * random(), a = random() * TAU, ca = Math.cos(a), sa = Math.sin(a), b = random() * 9, tone = 0.50 + 0.50 * random(), warm = (random() - 0.5) * 0.20, box = Math.ceil(R * 1.15);
    for (let y = -box; y <= box; y++) for (let x = -box; x <= box; x++) { const u = (x * ca + y * sa) / R, v = (y * ca - x * sa) / R / sq, an = Math.atan2(v, u), d = (Math.abs(u) ** 2.6 + Math.abs(v) ** 2.6) ** (1 / 2.6) / (1 + 0.09 * Math.sin(an * 3 + b) + 0.05 * Math.sin(an * 5 + 2 * b)); if (d >= 1) continue;
      const j = (((cy + y) % S + S) % S | 0) * S + (((cx + x) % S + S) % S | 0), h = lift + 0.42 * Math.sqrt(1 - d * d) * (0.7 + 0.3 * R / 21) + 0.03 * u; if (h > tall[j]) { tall[j] = h; who[j * 3] = tone * (0.45 + 0.55 * smooth(1 - d, 0, 0.30)); who[j * 3 + 1] = warm; who[j * 3 + 2] = d; } } }
  for (let j = 0; j < S * S; j++) { const i = j * 4, k = Math.max(0.10, who[j * 3]) * (0.93 + 0.14 * random()) * (0.55 + 0.45 * smooth(tall[j], 0.05, 0.45)), warm = who[j * 3 + 1];
    col[i] = 205 * k * (1 + warm); col[i + 1] = 197 * k; col[i + 2] = 184 * k * (1 - warm); col[i + 3] = 255; hi[i] = hi[i + 1] = hi[i + 2] = 255 * Math.min(1, tall[j] * 1.2); hi[i + 3] = 255; }
  return [col, hi].map((d, i) => { const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').putImageData(new ImageData(d, S, S), 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}
function gravelBed(random) {
  const [map, bumpMap] = gravelMaps(random), g = new THREE.CircleGeometry(P.gravel + 0.12, 96).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.05, p.getZ(i) / 1.05);
  const m = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: 1.6, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -14 });
  // it thins out raggedly at its edge, and is dark with ash next to the stones
  m.onBeforeCompile = sh => { sh.vertexShader = 'varying vec2 vPit;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPit = position.xz;');
    sh.fragmentShader = 'varying vec2 vPit;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float r = length(vPit), a = atan(vPit.y, vPit.x), edge = ${P.gravel.toFixed(2)} - 0.07 + 0.045 * sin(a * 7.0 + 1.0) + 0.035 * sin(a * 17.0) + 0.02 * sin(a * 41.0); float bright = dot(sampledDiffuseColor.rgb, vec3(0.333));
        if (r > edge + 0.22 * (bright - 0.22)) discard; diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(${(P.outer - 0.06).toFixed(2)}, ${(P.outer + 0.42).toFixed(2)}, r + 0.1 * (bright - 0.3))); }`); };
  m.customProgramCacheKey = () => 'firepit-gravel';
  const o = new THREE.Mesh(g, m); o.position.y = 0.004; o.receiveShadow = true; o.renderOrder = 1; o.name = 'Firepit gravel'; return o;
}
function pebbles(random, rock) {   // loose stones on top of the bed, so its edge and surface stand up
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; g.deleteAttribute('uv'); const s = mergeVertices((g.deleteAttribute('normal'), g)), q = s.attributes.position;
  for (let i = 0; i < q.count; i++) { const k = 0.82 + 0.36 * random(); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); } s.computeVertexNormals(); paintAll(s, () => [1, 1, 1]);
  const N = 620, im = new THREE.InstancedMesh(s, rock, N), m = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < N; i++) { const rim = i < 330, a = random() * TAU, r = rim ? P.gravel - 0.10 + (random() + random() - 1) * 0.17 : P.outer + 0.03 + Math.sqrt(random()) * (P.gravel - P.outer - 0.1), k = 0.006 + 0.010 * random() * random() + (rim ? 0.003 : 0);
    m.position.set(Math.sin(a) * r, k * 0.35, Math.cos(a) * r); m.rotation.set(random() * 6, random() * 6, random() * 6); m.scale.set(k * (0.9 + 0.5 * random()), k * 0.75, k); m.updateMatrix(); im.setMatrixAt(i, m.matrix); const t = 0.55 + 0.5 * random(); im.setColorAt(i, c.setRGB(t * 1.02, t * 0.98, t * 0.92)); }
  im.receiveShadow = true; im.name = 'Firepit pebbles'; return im;
}

// A board: its outline (s along the grain, t across it) cut from a plank, set in place by a matrix. Every board gets its own stretch of grain and shade.
function board(random, outline, thick, at, bevel = 0.004) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(q => new THREE.Vector2(...q))), { depth: thick - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, bevel); const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, u0 = random() * 3, v0 = random() * 3, tone = 0.84 + 0.24 * random(), warm = 0.97 + 0.06 * random();
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + u0) / 1.57, (p.getY(i) + (Math.abs(n.getZ(i)) < 0.5 ? p.getZ(i) : 0) + v0) / 0.59);
  paintAll(g, () => [tone * warm, tone, tone * (2 - warm)]); g.applyMatrix4(at); return g;
}
const axes = (s, t, n, o) => new THREE.Matrix4().makeBasis(new THREE.Vector3(...s), new THREE.Vector3(...t), new THREE.Vector3(...n)).setPosition(...o);
const rect = (l, w) => [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]];
function chairGeometry(random) {
  const c = P.chair, out = [], add = (...a) => out.push(board(random, ...a)), cs = Math.cos(c.slope), sn = Math.sin(c.slope), T = 0.022;
  const seatY = z => c.top - (c.front - z) * Math.tan(c.slope), cl = Math.cos(c.lean), sl = Math.sin(c.lean), backZ = y => c.backZ - (y - c.backY) * Math.tan(c.lean);
  // seat: six slats across, the front one rounded over the edge
  const W = 0.53, n = 6, from = backZ(0.36) + 0.02, wide = (c.front - from) / cs / n;
  for (let i = 0; i < n; i++) { const z = c.front - (i + 0.5) * wide * cs; add(rect(W, wide - 0.010), T, axes([1, 0, 0], [0, -sn, -cs], [0, cs, -sn], [0, seatY(z) - T * cs, z + T * sn]), i ? 0.004 : 0.008); }
  // two long side rails that carry the seat and run down to the ground behind
  for (const s of [-1, 1]) { const u = z => seatY(z) - T / cs - 0.001, side = [[c.front - 0.012, u(c.front - 0.012)], [-0.16, u(-0.16)], [-0.62, 0.055], [-0.66, 0], [-0.50, 0], [-0.10, u(-0.10) - 0.125], [c.front - 0.012, u(c.front - 0.012) - 0.125]];
    add(side.map(([z, y]) => [z, y]), 0.026, axes([0, 0, 1], [0, 1, 0], [-1, 0, 0], [s * 0.245 + 0.013, 0, 0])); }
  // front legs, up to the arms, and the board across under the seat's edge
  for (const s of [-1, 1]) add([[0, -0.045], [c.armTop - T, -0.045], [c.armTop - T, 0.045], [0, 0.045]], 0.026, axes([0, 1, 0], [0, 0, 1], [1, 0, 0], [s * 0.273 - 0.013, 0, c.front - 0.055]));
  add(rect(0.52, 0.10), 0.020, axes([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, seatY(c.front) - T - 0.058, c.front - 0.010]));
  // arms: broad and round in front, narrowing to the back, each on a little bracket
  for (const s of [-1, 1]) { const arc = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 10; arc.push([0.37 + 0.055 * Math.cos(a), 0.068 * Math.sin(a)]); }
    add([[-0.36, -0.032 * 1], [-0.05, -0.062], ...arc, [-0.05, 0.062], [-0.36, 0.032]], T, axes([0, 0, 1], [s, 0, 0], [0, s, 0], [s * c.arm, s > 0 ? c.armTop - T : c.armTop, 0]));
    add([[0, 0], [0.13, 0], [0.13, 0.055], [0.10, 0.055]], 0.022, axes([0, 1, 0], [s, 0, 0], [0, 0, -s], [s * 0.286, c.armTop - T - 0.13, c.front - 0.055 + s * 0.011])); }
  // back: five slats fanned a little, their tops cut to one curve, screwed to three cross boards
  for (let i = -2; i <= 2; i++) { const low = 0.30, L = (c.high - low) / cl, fan = i * 0.030, top = t => L - 1.35 * (i * 0.104 + t) ** 2 * 1.6, pts = [[0, -0.044], [0, 0.044]]; for (let k = 0; k <= 6; k++) { const t = 0.052 - 0.104 * k / 6; pts.push([top(t), t]); }
    const up = [Math.sin(fan), Math.cos(fan) * cl, -Math.cos(fan) * sl], across = [Math.cos(fan), -Math.sin(fan) * cl, Math.sin(fan) * sl];
    add(pts, 0.020, axes(up, across, [0, sl, cl].map(v => -v), [i * 0.096, low, backZ(low)])); }
  const brace = (y, w, h) => add(rect(w, h), 0.022, axes([1, 0, 0], [0, -cl, sl], [0, -sl, -cl], [0, y - 0.021 * sl, backZ(y) - 0.021 * cl]));
  brace(0.315, 0.52, 0.09); brace(c.armTop - 0.058, 0.70, 0.062); brace(0.79, 0.46, 0.055);
  return mergeGeometries(out);
}

export function buildFirepit(random) {
  const g = new THREE.Group(); g.name = 'Firepit'; g.position.set(P.x, 0, P.z);
  const loader = new THREE.TextureLoader(), load = (name, use) => loader.loadAsync(new URL('./' + name, import.meta.url).href).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; use(t); }).catch(err => console.warn('Firepit texture could not load', err));
  const blank = new THREE.DataTexture(new Uint8Array([150, 145, 138, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const add = (o, name, shade = true) => { if (name) o.name = name; o.castShadow = shade; o.receiveShadow = true; g.add(o); return o; };
  g.add(gravelBed(random));
  const face = { value: blank }, rock = rockMaterial(face, 2.3), chip = rockMaterial(face, 9), ringSnow = { value: 1 };
  load('forest-gneiss.webp', t => { face.value = t; });
  snowOnto(rock, 1, ringSnow);
  add(new THREE.Mesh(ringStones(random), rock), 'Firepit ring'); add(pebbles(random, chip), '', false);
  // behind the stones it is dark: soot and packed ash
  const soot = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 1, side: THREE.DoubleSide });
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.565, 0.565, 0.27, 40, 1, true).translate(0, 0.135, 0), soot), '', false);
  add(new THREE.Mesh(new THREE.CircleGeometry(0.56, 40).rotateX(-Math.PI / 2).translate(0, 0.03, 0), new THREE.MeshStandardMaterial({ color: 0x4a443e, roughness: 1 })), 'Firepit ash', false);
  const coal = new THREE.MeshStandardMaterial({ color: 0x2c241f, emissive: 0xe0430c, emissiveIntensity: 0.6, roughness: 1 }), ash = new THREE.MeshStandardMaterial({ color: 0x6d6660, roughness: 1 }), lump = new THREE.DodecahedronGeometry(1), dm = new THREE.Object3D();
  for (const [mat, n, R] of [[ash, 70, 0.43], [coal, 74, 0.30]]) { const im = new THREE.InstancedMesh(lump, mat, n); for (let i = 0; i < n; i++) { const a = random() * TAU, r = Math.sqrt(random()) * R; dm.position.set(Math.sin(a) * r, 0.045 + 0.05 * (1 - r / R) + random() * 0.015, Math.cos(a) * r); dm.rotation.set(random() * 6, random() * 6, random() * 6); dm.scale.set(0.018 + random() * 0.03, 0.013 + random() * 0.015, 0.018 + random() * 0.026); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix); } add(im, '', false); }
  // the wood: three split logs crossed at the bottom, four more leaning together over them
  const char = charredWood(random), end = new THREE.MeshStandardMaterial({ color: 0x3b3029, roughness: 1 }), up = new THREE.Vector3(0, 1, 0);
  const log = (a, b, r) => { const s = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(s), geo = new THREE.CylinderGeometry(r * 0.84, r, d.length(), 12, 6), p = geo.attributes.position, k = random() * 9;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), w = 1 + 0.05 * Math.sin(y * 21 + k) + 0.04 * Math.sin(y * 47 + 2 * k); p.setXYZ(i, p.getX(i) * w + 0.006 * Math.sin(y * 9 + k), y, Math.max(-r * 0.38, p.getZ(i) * w)); } geo.computeVertexNormals();
    const m = add(new THREE.Mesh(geo, [char, end, end])); m.position.copy(s).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(up, d.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(up, random() * 6)); };
  log([-0.36, 0.10, -0.10], [0.34, 0.115, -0.05], 0.058); log([-0.33, 0.105, 0.17], [0.35, 0.10, 0.13], 0.055); log([-0.09, 0.185, -0.35], [0.03, 0.195, 0.36], 0.052);
  for (const [a, r, tip] of [[0.5, 0.30, 0.44], [2.05, 0.31, 0.47], [3.6, 0.29, 0.42], [5.1, 0.31, 0.46]]) log([Math.sin(a) * r, 0.13, Math.cos(a) * r], [-Math.sin(a) * 0.05, tip, -Math.cos(a) * 0.05], 0.040);

  const flame = flameMaterial(random), fire = new THREE.Mesh(new THREE.BoxGeometry(BOX.x, BOX.y, BOX.z), flame); fire.position.y = 0.10 + BOX.y / 2; fire.name = 'Firepit flames'; fire.renderOrder = 6; g.add(fire);
  const spark = sparks(random), fume = smoke(random); g.add(spark, fume.o);
  const light = new THREE.PointLight(0xff9a52, 0, 15, 2); light.position.set(0, 0.85, 0); g.add(light);

  // the chairs: one shape, cut once, in wood with its own snow for each
  const shape = chairGeometry(random), wood = [], chairs = firepitChairs.map((at, i) => {
    const m = new THREE.MeshStandardMaterial({ color: 0xdccbb4, roughness: 0.82, vertexColors: true }), snow = { value: 1 }; wood.push(m);
    m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.06, 1.0, 0.92) * dot(diffuseColor.rgb, vec3(0.34, 0.54, 0.12)), 0.42);'); };     // cedar left outside goes from orange toward silver
    m.customProgramCacheKey = () => 'firepit-cedar'; snowOnto(m, 1, snow);
    const c = new THREE.Group(); c.name = 'Firepit chair ' + (i + 1); c.position.set(at.x - P.x, 0, at.z - P.z); c.rotation.y = at.yaw; const o = new THREE.Mesh(shape, m); o.castShadow = o.receiveShadow = true; c.add(o); g.add(c); c.userData.snow = snow; return c; });
  load('cabin-sawn-fir.webp', t => { for (const m of wood) { m.map = t; m.needsUpdate = true; } });
  for (const o of [fire, spark, fume.o]) { o.userData.indoor = true; o.raycast = () => {}; }

  const size = new THREE.Vector2(); let clock = 0, climbed = 0;
  return { group: g, chairs, light, get climbed() { return climbed; }, step(dt, { wind, windFrom, night, rain, snow, camera, renderer, taken, grew }) {
    const f = PIT; clock = (clock + dt) % 5000;
    f.flicker = 1 + 0.10 * Math.sin(clock * 11.3) + 0.07 * Math.sin(clock * 23.9 + 1) + 0.07 * Math.sin(clock * 5.1 + 2);
    const drift = 1.2 * Math.tanh(wind / 3), dx = -Math.sin(windFrom), dz = -Math.cos(windFrom);
    fire.visible = f.k > 0.01; flame.uniforms.clock.value = clock; climbed = (climbed + dt * (2.3 + 0.5 * f.k)) % 3200; flame.uniforms.climbed.value = climbed; flame.uniforms.grain.value = (flame.uniforms.grain.value + 0.618034) % 1; flame.uniforms.strength.value = f.k * (0.94 + 0.06 * Math.sin(clock * 1.7)); flame.uniforms.lean.value.set(dx, dz).multiplyScalar(0.34 * Math.tanh(wind / 4) + 0.03 * Math.sin(clock * 0.9));
    renderer.getDrawingBufferSize(size); const px = size.y / 2 / Math.tan(camera.fov * Math.PI / 360);
    spark.visible = f.k > 0.05; spark.material.uniforms.clock.value = clock; spark.material.uniforms.strength.value = f.k; spark.material.uniforms.px.value = px; spark.material.uniforms.wind.value.set(dx * drift, dz * drift);
    const steam = Math.max(0, f.coals) * Math.min(1, rain / 8 + snow / 12); fume.o.material.uniforms.px.value = px; fume.o.material.uniforms.tint.value.setRGB(0.60, 0.61, 0.62).multiplyScalar(1 - 0.86 * night); fume.o.material.uniforms.glow.value = f.k * (0.15 + 0.85 * night);
    fume.step(dt, dx * drift, dz * drift, 0.13 * Math.min(1, f.k * 3) + 0.10 * smooth(f.coals, 0, 0.3) * (1 - f.k), steam); fume.o.visible = f.coals > 0.004 || f.k > 0.01;
    light.intensity = (f.k * f.flicker * 15 + 0.8 * f.coals) * (0.30 + 0.70 * night); light.position.set(0.03 * Math.sin(clock * 7.1), 0.72 + 0.03 * Math.sin(clock * 9.7), 0.03 * Math.cos(clock * 6.3));
    coal.emissiveIntensity = f.coals * (1.1 + 0.22 * Math.sin(clock * 2.1) + 0.10 * Math.sin(clock * 5.8)); char.emissiveIntensity = 1.4 * f.coals; 
    ringSnow.value = PIT.snow[2] * (1 - smooth(f.stone_c, 4, 14));
    chairs.forEach((c, i) => { const s = c.userData; s.lies ??= 1; s.lies = taken(i) ? Math.max(0, s.lies - dt / 1.5) : Math.min(1, s.lies + Math.max(0, grew) * 25); s.snow.value = s.lies * firepitSnow(P.x + c.position.x, P.z + c.position.z); });
  } };
}
