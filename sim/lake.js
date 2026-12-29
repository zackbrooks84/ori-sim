import * as THREE from 'three';
import { boulderGeometry, boulderMaterial } from './forest-boulders.js';
import { RIPPLES, createRipples } from './lake-ripples.js';
import { clearForPier } from './lake-dock.js';

// The lake in the valley out in front of the cabin. All spots are in the clearing's own frame: x to the side, z away from the cabin.
//
// Its outline is one formula, used by the ground (which stops there), the pebble bank, the snow, the solid edge and the water.
// The water mirrors what is really there: the hills, sky, moon and pines are drawn once more from under the surface, and each
// bit of water looks up its own reflection by the slope of the waves on it.
export const LAKE = { x: 5, z: 61, a: 45, b: 40.5, y: -0.16 };
const L = LAKE, HARM = [[3, 1.0, 0.060], [5, 2.3, 0.042], [9, 0.7, 0.020], [17, 4.0, 0.008]];
const reachAt = f => HARM.reduce((s, [n, p, k]) => s + k * Math.sin(n * f + p), 1);
// metres to the waterline: positive on land, negative on the water
export function lakeShore(x, z) {
  const u = (x - L.x) / L.a, v = (z - L.z) / L.b, r = Math.hypot(u, v); if (r < 0.05) return -30;
  return (r - reachAt(Math.atan2(v, u))) * r / Math.max(1e-6, Math.hypot(u / L.a, v / L.b));
}
export const SHORE_GLSL = `
  float lakeShore(vec2 p) {
    vec2 q = (p - vec2(${L.x.toFixed(3)}, ${L.z.toFixed(3)})) / vec2(${L.a.toFixed(3)}, ${L.b.toFixed(3)}); float r = length(q); if (r < 0.05) return -30.0;
    if (r > 1.6) return (r - 1.15) * ${Math.min(L.a, L.b).toFixed(3)};
    float f = atan(q.y, q.x), e = 1.0${HARM.map(([n, p, k]) => ` + ${k.toFixed(4)} * sin(${n.toFixed(1)} * f + ${p.toFixed(2)})`).join('')};
    return (r - e) * r / max(1e-6, length(q / vec2(${L.a.toFixed(3)}, ${L.b.toFixed(3)})));
  }
`;
// a spot on the waterline, and the way out of the water there
function shoreAt(f) {
  const r = reachAt(f), x = L.x + L.a * r * Math.cos(f), z = L.z + L.b * r * Math.sin(f), e = 0.05;
  const nx = lakeShore(x + e, z) - lakeShore(x - e, z), nz = lakeShore(x, z + e) - lakeShore(x, z - e), n = Math.hypot(nx, nz);
  return { x, z, nx: nx / n, nz: nz / n };
}
// Solid edge: boxes along the waterline reaching out over the water, as [x, z, width, depth, height, yaw].
export function lakeSolids() {
  const out = [], N = 52;
  for (let i = 0; i < N; i++) {
    const p = shoreAt(i / N * Math.PI * 2), q = shoreAt((i + 1) / N * Math.PI * 2), len = Math.hypot(q.x - p.x, q.z - p.z), m = shoreAt((i + 0.5) / N * Math.PI * 2);
    const tx = (q.x - p.x) / len, tz = (q.z - p.z) / len, back = 2.5 - 0.15;
    out.push([m.x - m.nx * back, m.z - m.nz * back, len + 0.4, 5, 1.1, Math.atan2(-tz, tx)]);
  }
  return out;
}
// A place for a tree near the water that leaves the view from the cabin open.
export function lakesidePlace(random) {
  for (;;) {
    const f = random() * Math.PI * 2, p = shoreAt(f), out = 2.5 + 15 * random() ** 1.7;
    if (Math.sin(f) < -0.45) continue;
    const x = p.x + p.nx * out, z = p.z + p.nz * out;
    if (Math.hypot(x, z + 8.5) < 117) return { x, z };       // in front of the mist at the foot of the hills
  }
}

const PROFILE = [[2.6, 0.004], [1.7, 0.004], [1.0, -0.002], [0.5, -0.055], [0, L.y], [-1.2, -0.46], [-4, -1.0], [-10, -2.3], [-18, -3.4]];
function bankGeometry() {
  const N = 420, pos = [], off = [], idx = [], C = PROFILE.length;
  for (let i = 0; i <= N; i++) { const p = shoreAt(i / N * Math.PI * 2); for (const [d, y] of PROFILE) { pos.push(p.x + p.nx * d, y, p.z + p.nz * d); off.push(d); } }
  for (let i = 0; i < N; i++) for (let j = 0; j + 1 < C; j++) { const a = i * C + j, b = a + C; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('out', new THREE.Float32BufferAttribute(off, 1)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(2) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
function bankMaterial() {      // pebbles, dark and shiny where the water keeps them wet, thinning out into the leaves
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute float out_; varying float vOut; varying vec2 vAt;\n'.replace('out_', 'shoreOut') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOut = shoreOut; vAt = position.xz;');
    sh.fragmentShader = `varying float vOut; varying vec2 vAt;
      vec2 pebHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 4371.55); }
      float pebNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pebHash(i).x, pebHash(i + vec2(1, 0)).x, f.x), mix(pebHash(i + vec2(0, 1)).x, pebHash(i + 1.0).x, f.x), f.y); }
      vec3 pebbles(vec2 p) {           // height, and two numbers that belong to the stone
        vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0);
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), h = pebHash(i + o); float d = length(o + 0.15 + 0.7 * h - f); if (d < d1) { d2 = d1; d1 = d; id = pebHash(i + o + 17.0); } else d2 = min(d2, d); }
        return vec3(smoothstep(0.02, 0.42, d2 - d1), id);
      }
      float pebRise(vec2 p) { vec3 a = pebbles(p * 7.0 + 0.4 * pebNoise(p * 3.0)); return a.y > 0.62 ? 0.014 * a.x : 0.005 * pebbles(p * 19.0).x; }
    ` + sh.fragmentShader.replace('#include <map_fragment>', `
      float farOff = smoothstep(4.0, 16.0, length(vViewPosition)), under;
      under = 1.0 - smoothstep(-0.14, -0.02, vOut);
      vec3 big = pebbles(vAt * 7.0 + 0.4 * pebNoise(vAt * 3.0)), small_ = pebbles(vAt * 19.0);
      bool isBig = big.y > 0.62; vec3 stone = isBig ? big : small_;
      vec3 tone = mix(vec3(0.20, 0.185, 0.165), vec3(0.43, 0.41, 0.375), stone.z); tone = mix(tone, vec3(0.33, 0.235, 0.165), step(0.78, stone.y * 0.5 + stone.z * 0.5) * 0.8);
      vec3 plain = vec3(0.265, 0.245, 0.215); diffuseColor.rgb = mix(tone * (0.35 + 0.65 * stone.x), plain, 0.85 * farOff) * (0.82 + 0.36 * pebNoise(vAt * 0.7));
      float wetness = 1.0 - smoothstep(0.10, 0.42, vOut + 0.18 * (pebNoise(vAt * 2.1) - 0.5)); diffuseColor.rgb *= 1.0 - 0.52 * wetness;
      float riseX = 0.0, riseY = 0.0; { vec2 ax = dFdx(vAt), ay = dFdy(vAt); float k = (1.0 - farOff) * (1.0 - under); if (k > 0.0) { float r0 = (isBig ? 0.014 : 0.005) * stone.x; riseX = k * (pebRise(vAt + ax) - r0); riseY = k * (pebRise(vAt + ay) - r0); } }
      float ragged = vOut + 0.9 * (pebNoise(vAt * 1.1) - 0.5) + 0.5 * (pebNoise(vAt * 5.3) - 0.5);
      diffuseColor.a = 1.0 - smoothstep(1.15, 1.75, ragged); if (diffuseColor.a < 0.01) discard;
    `).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.55, wetness * (1.0 - under) * (1.0 - farOff));     // what lies under water has no shine of its own')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), tx = cross(py, normal), ty = cross(normal, px); float det = dot(px, tx);
        normal = normalize(max(abs(det), 1e-12) * normal - sign(det) * (riseX * tx + riseY * ty)); }`);
  };
  m.customProgramCacheKey = () => 'lake-bank-2';
  return m;
}

// Slopes of a patch of wind waves that repeats, kept with their squares, so that waves too small to see still spread the light.
const TILE = 256, SPAN = 6;
function waveTile(random) {
  const waves = []; let sum = 0;
  for (let i = 0; i < 64; i++) { const k = 2 + Math.floor(30 * random() ** 1.6), a = (random() - 0.5) * 2.5, kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)); if (!kx && !ky) continue; const s = Math.hypot(kx, ky) ** -0.35; waves.push([kx, ky, s / Math.hypot(kx, ky), random() * 6.283]); sum += s * s / 2; }
  const d = new Float32Array(TILE * TILE * 4), w = 2 * Math.PI / TILE, norm = 1 / Math.sqrt(sum), sin = Float32Array.from({ length: TILE }, (_, i) => Math.sin(i * w));
  for (const [kx, ky, s, p] of waves) { const c = Math.cos(p), n = Math.sin(p); for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) { const q = ((kx * x + ky * y) % TILE + TILE) % TILE, v = (sin[(q + TILE / 4) % TILE] * c - sin[q] * n) * norm * s, i = (y * TILE + x) * 4; d[i] += v * kx; d[i + 1] += v * ky; } }
  const out = new Uint16Array(d.length), half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < d.length; i += 4) { out[i] = half(d[i]); out[i + 1] = half(d[i + 1]); out[i + 2] = half(d[i] ** 2 + d[i + 1] ** 2); out[i + 3] = half(1); }
  const t = new THREE.DataTexture(out, TILE, TILE, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
function waterGeometry() {
  const N = 180, rings = [0, 0.3, 0.55, 0.75, 0.88, 0.95, 0.985], pos = [], idx = [], C = rings.length + 1;
  for (let i = 0; i <= N; i++) { const f = i / N * Math.PI * 2, p = shoreAt(f); for (const k of rings) pos.push(L.x + (p.x - L.x) * k, 0, L.z + (p.z - L.z) * k); pos.push(p.x + p.nx * 0.35, 0, p.z + p.nz * 0.35); }
  for (let i = 0; i < N; i++) for (let j = 0; j + 1 < C; j++) { const a = i * C + j, b = a + C; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
function waterMaterial(u) {
  return new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D mirror, waves, ripples; uniform mat4 toMirror; uniform vec3 origin, sunDir, sunColor, haze, body; uniform vec2 windDir; uniform float time, wind, rain, thick; varying vec3 vW;
      ${SHORE_GLSL}
      float wHash(vec2 p) { return fract(sin(dot(p, vec2(12.71, 78.23))) * 4375.85); }
      float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + 1.0), f.x), f.y); }
      // the waves run along x in the tile: turn the water so that is the way the wind blows
      vec4 layer(vec2 p, vec2 dir, float span, float speed) { vec2 q = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x))); vec4 t = texture2D(waves, vec2(q.x - time * speed, q.y) / span); return vec4(t.x * dir - t.y * vec2(dir.y, -dir.x), t.z, 1.0); }
      vec2 rings(vec2 p, float size, float k) {
        vec2 c = floor(p / size), at = (fract(p / size) - 0.5) * size; float h = wHash(c + k), beat = time * 1.15 + h * 7.0, n = floor(beat), age = fract(beat);
        if (wHash(c + n * 3.7 + k) > min(0.9, rain * 0.07)) return vec2(0.0);
        vec2 v = at - (vec2(wHash(c + n), wHash(c + n + 5.0)) - 0.5) * size * 0.5; float d = length(v), r = age * size * 0.42, g = (d - r) / 0.012;
        return v / max(d, 1e-3) * 0.55 * g * exp(-0.5 * g * g) * (1.0 - age) * (1.0 - age);
      }
      void main() {
        vec2 p = vW.xz - origin.xz; float d = lakeShore(p); vec3 toEye = cameraPosition - vW; float far = length(toEye); vec3 V = toEye / far;
        // gusts darken and brighten the surface in wide patches; close to land it is calmer
        float paws = smoothstep(0.25, 0.75, wNoise(p * vec2(0.055, 0.11) - windDir * time * 0.09)), calm = mix(0.35, 1.0, smoothstep(-1.0, -14.0, d));
        float rough = (0.012 + 0.011 * min(wind, 8.0)) * calm * mix(0.45, 1.15, paws);
        vec4 a = layer(p, windDir, ${SPAN.toFixed(1)}, 0.55), b = layer(p + 13.7, normalize(windDir + 0.7 * vec2(-windDir.y, windDir.x)), 2.3, 0.36), c = layer(p - 4.1, normalize(windDir - 0.5 * vec2(-windDir.y, windDir.x)), 17.0, 0.95);
        vec2 s = (0.62 * a.xy + 0.55 * b.xy + 0.56 * c.xy) * rough;
        float unseen = rough * rough * (0.385 * max(0.0, a.z - dot(a.xy, a.xy)) + 0.30 * max(0.0, b.z - dot(b.xy, b.xy)) + 0.314 * max(0.0, c.z - dot(c.xy, c.xy)));
        if (rain > 0.05) { float near = 1.0 - smoothstep(10.0, 28.0, far); if (near > 0.0) s += near * (rings(p, 0.45, 1.0) + rings(p + 0.21, 0.31, 9.0)); unseen += (1.0 - near) * min(0.004, 0.0006 * rain); }
        // the ripples near the dock, from whatever is moving there
        { vec2 r = (p - vec2(${RIPPLES.x.toFixed(2)}, ${RIPPLES.z.toFixed(2)})) / ${RIPPLES.size.toFixed(1)} + 0.5; vec2 in_ = min(r, 1.0 - r);
          if (min(in_.x, in_.y) > 0.004) { const float t = ${(1 / RIPPLES.n).toFixed(8)}; float px = far / max(V.y, 0.05) * 0.0009;
            vec2 g = vec2(texture2D(ripples, r + vec2(t, 0.0)).r - texture2D(ripples, r - vec2(t, 0.0)).r, texture2D(ripples, r + vec2(0.0, t)).r - texture2D(ripples, r - vec2(0.0, t)).r) * ${(0.01 / (2 * RIPPLES.size / RIPPLES.n)).toFixed(5)};
            g /= 1.0 + 2.2 * length(g); float plain = 1.0 - smoothstep(0.06, 0.32, px); s += g * plain; unseen += min(0.01, dot(g, g)) * (1.0 - plain) * 0.5; } }
        float spread = sqrt(unseen); vec2 back = normalize(V.xz + 1e-5);
        vec3 seen = vec3(0.0); float share = 0.0, F = 0.0;
        for (int i = 0; i < 5; i++) {                                     // the waves within this pixel, from leaning away to leaning toward the eye
          float t = -1.4 + 0.7 * float(i), w = exp(-0.5 * t * t); vec2 sl = s - back * t * spread; vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
          float facing = dot(n, V); w *= max(facing, 0.0) + 0.004; facing = clamp(facing, 0.01, 1.0);
          vec3 R = reflect(-V, n); R.y = max(R.y, 0.004); vec4 m = toMirror * vec4(vW + R * 90.0, 1.0); vec2 uv = clamp(m.xy / max(m.w, 1e-4), 0.003, 0.997);
          float f = 0.02 + 0.98 * pow(1.0 - facing, 5.0); seen += w * f * texture2D(mirror, uv).rgb; F += w * f; share += w;
        }
        seen /= share; F /= share;
        // the sun or the moon on the waves
        vec3 H = normalize(V + sunDir); float var_ = unseen + 0.00016; vec2 miss = -H.xz / max(H.y, 0.05) - s;
        float glint = exp(-0.5 * dot(miss, miss) / var_) / (6.283 * var_) / (4.0 * max(V.y, 0.06)) * (0.02 + 0.98 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0));
        seen += sunColor * min(glint * 0.32, 6.0) * smoothstep(0.0, 0.05, sunDir.y);
        float deep = max(0.0, -d) * 0.24, clear_ = exp(-deep * 1.5 / max(0.16, V.y));
        vec3 color = seen + (1.0 - F) * (1.0 - clear_) * body; float solid = 1.0 - (1.0 - F) * clear_;
        float mist = 1.0 - exp(-thick * thick * far * far); gl_FragColor = vec4(mix(color, haze * solid, mist), solid);
      }` });
}

function reedGeometry(random) {
  const pos = [], col = [], nor = [], idx = [];
  const blade = (a, x, z, h, w, lean, green) => { const c = Math.cos(a), s = Math.sin(a), at = pos.length / 3, S = 4; for (let i = 0; i <= S; i++) { const t = i / S, o = lean * t * t, r = w * (1 - t * t * 0.96); for (const k of [-1, 1]) { pos.push(x + c * o - s * r * k, h * t, z + s * o + c * r * k); nor.push(c * 0.7, 0.45, s * 0.7); const g = 0.45 + 0.55 * t; col.push(green[0] * g, green[1] * g, green[2] * g); } if (i) { const q = at + i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } } };
  for (let i = 0; i < 15; i++) { const dry = random() < 0.3; blade(random() * 6.283, (random() - 0.5) * 0.5, (random() - 0.5) * 0.5, 0.75 + random() * 0.85, 0.007 + random() * 0.006, 0.05 + random() * 0.35, dry ? [0.42, 0.34, 0.17] : [0.17 + random() * 0.08, 0.28 + random() * 0.09, 0.10]); }
  for (let i = 0; i < 4; i++) { const x = (random() - 0.5) * 0.42, z = (random() - 0.5) * 0.42, h = 1.25 + random() * 0.5; blade(random() * 6.283, x, z, h, 0.0045, 0.02, [0.30, 0.30, 0.14]);   // cattails
    const at = pos.length / 3, P = [[0, 0.001], [0.012, 0.012], [0.15, 0.013], [0.17, 0.001]]; for (const [y, r] of P) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; pos.push(x + Math.cos(a) * r, h - 0.17 + y, z + Math.sin(a) * r); nor.push(Math.cos(a), 0, Math.sin(a)); col.push(0.17, 0.085, 0.04); }
    for (let j = 0; j < 3; j++) for (let k = 0; k < 6; k++) { const a = at + j * 6 + k, b = at + j * 6 + (k + 1) % 6; idx.push(a, a + 6, b, b, a + 6, b + 6); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

export function buildLake(random) {
  const group = new THREE.Group(); group.name = 'Lake';
  const bg = bankGeometry(); bg.setAttribute('shoreOut', bg.attributes.out); bg.deleteAttribute('out');
  const bank = new THREE.Mesh(bg, bankMaterial()); bank.name = 'Lake bank'; bank.receiveShadow = true; bank.renderOrder = 1; bank.userData.indoor = true; group.add(bank);
  const u = { mirror: { value: null }, waves: { value: waveTile(random) }, ripples: { value: null }, toMirror: { value: new THREE.Matrix4() }, origin: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, body: { value: new THREE.Color() },
    windDir: { value: new THREE.Vector2(1, 0) }, time: { value: 0 }, wind: { value: 1 }, rain: { value: 0 }, thick: { value: 0.01 } };
  const water = new THREE.Mesh(waterGeometry(), waterMaterial(u)); water.name = 'Lake water'; water.position.y = L.y; water.renderOrder = 3; water.userData.indoor = true; water.geometry.computeBoundingSphere(); group.add(water);
  { const N = 230, im = new THREE.InstancedMesh(reedGeometry(random), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), N), o = new THREE.Object3D(); let k = 0;       // reeds stand in beds, with open shore between
    for (let bed = 0; k < N; bed++) { const f = -Math.PI / 2 + (bed % 2 ? 1 : -1) * (0.20 + 2.1 * random() ** 1.4), n = 9 + Math.floor(random() * 12); for (let i = 0; i < n && k < N; i++) { const p = shoreAt(f + (random() - 0.5) * 0.13), d = -1.5 + 1.55 * random(), s = 0.75 + random() * 0.5; o.position.set(p.x + p.nx * d, clearForPier(p.x + p.nx * d, p.z + p.nz * d, 0.45) ? -9 : -0.3, p.z + p.nz * d); o.rotation.y = random() * 6.283; o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } }
    im.name = 'Lake reeds'; im.computeBoundingSphere(); im.layers.enable(1); group.add(im); }
  { const m = boulderMaterial(); for (let i = 0; i < 15; i++) { const f = -Math.PI / 2 + (random() - 0.5) * 3.4, p = shoreAt(f), s = 0.18 + 0.5 * random() ** 2, d = -s * 1.4 - random() * 1.6, b = new THREE.Mesh(boulderGeometry(s, i + 20), m);
      b.position.set(p.x + p.nx * d, L.y - 0.1 + s * 0.2, p.z + p.nz * d); b.rotation.y = random() * 6.283; b.scale.set(1.25, 0.75, 1); b.name = 'Lake boulder'; b.receiveShadow = true; b.layers.enable(1); if (!clearForPier(b.position.x, b.position.z, s + 0.25)) group.add(b); } }

  const ripples = createRipples(SHORE_GLSL);

  // ---- the mirror ----
  const cam = new THREE.PerspectiveCamera(), rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 0 }); u.mirror.value = rt.texture; cam.layers.set(1); cam.matrixAutoUpdate = false;
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3(), up = new THREE.Vector3(), M = new THREE.Matrix4(), frustum = new THREE.Frustum(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2(), last = new THREE.Matrix4();
  let tick = 0, marked = -1;
  function markFar(scene, extra) { scene.traverse(o => { if (o.isLight) o.layers.enable(1); }); for (const e of extra) e?.traverse(o => o.layers.enable(1)); }
  function drawMirror({ renderer, scene, camera, apart, along }) {
    const top = water.getWorldPosition(eye).y; camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); if (eye.y <= top + 0.02) return;
    ahead.set(0, 0, -1).transformDirection(camera.matrixWorld); up.set(0, 1, 0).transformDirection(camera.matrixWorld); eye.y = 2 * top - eye.y; ahead.y *= -1; up.y *= -1; up.negate();
    // looking from below the water: the same picture upside down, so no triangle turns inside out
    cam.matrixWorld.lookAt(eye, ahead.add(eye), up); cam.matrixWorld.setPosition(eye); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.projectionMatrix.copy(camera.projectionMatrix); cam.matrix.copy(cam.matrixWorld); cam.matrixWorldAutoUpdate = false;
    u.toMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // nothing under the surface belongs in it: slant the near side of the view so it lies on the water (Lengyel 2005)
    plane.set(ahead.set(0, 1, 0), -top).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    renderer.getDrawingBufferSize(size); const k = Math.min(0.6, 1100 / size.x), w = Math.max(16, Math.round(size.x * k)), h = Math.max(16, Math.round(size.y * k)); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    const was = renderer.getRenderTarget(), auto = scene.matrixWorldAutoUpdate, shadows = renderer.shadowMap.needsUpdate, autoShadow = renderer.shadowMap.autoUpdate;
    scene.matrixWorldAutoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.shadowMap.autoUpdate = false;
    const drop = eye.y - camera.matrixWorld.elements[13], moved = along.filter(o => o?.visible); for (const o of moved) o.matrixWorld.elements[13] += drop;      // the sun and moon keep their distance from whoever looks
    try { apart(() => { renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); }); }
    finally { for (const o of moved) o.matrixWorld.elements[13] -= drop; renderer.setRenderTarget(was); scene.matrixWorldAutoUpdate = auto; renderer.shadowMap.needsUpdate = shadows; renderer.shadowMap.autoUpdate = autoShadow; }
  }
  return { group, water, bank, target: rt, ripples,
    // far: whatever the water can mirror. light: the sun's or moon's light, sky: how bright the day is, 0 to 1.
    step(dt, { renderer, scene, camera, apart, origin, wind, windDir, rain, light, sky, far, along, veil = 0 }) {
      u.time.value = (u.time.value + dt) % 3600; u.wind.value += (wind - u.wind.value) * Math.min(1, dt); u.rain.value = rain; u.origin.value.copy(origin); u.windDir.value.set(windDir.x, windDir.z).normalize();
      if (scene.fog) { u.haze.value.copy(scene.fog.color); u.thick.value = scene.fog.density ?? 0.01; }
      if (light) { u.sunDir.value.subVectors(light.position, light.target.position).normalize(); u.sunColor.value.copy(light.color).multiplyScalar(light.intensity * (1 - 0.94 * veil)); }       // cloud and falling snow spread the sun out, so it stops glittering
      u.body.value.setRGB(0.012, 0.042, 0.046).multiplyScalar(0.03 + 0.97 * sky);
      if ((marked -= dt) < 0) { marked = 4; markFar(scene, far()); }
      camera.updateMatrixWorld(); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(M);
      if (!frustum.intersectsObject(water)) return; ripples.step(dt, renderer); u.ripples.value = ripples.texture; const still = last.equals(M); last.copy(M); if (still && tick++ % 4) return;     // clouds and moon drift slowly
      drawMirror({ renderer, scene, camera, apart, along });
    } };
}
