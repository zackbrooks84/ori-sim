import * as THREE from 'three';
import { SHORE_GLSL, lakeShore } from './lake.js';
import { noLightFromBelow } from './roof-light.js';

// Snow: how it falls, lies, packs down and melts, and what it looks like.
//
// Flakes are clumps of dendrites. Their mass and fall speed follow Locatelli & Hobbs 1974, table 1
// (M = 0.073 D^1.4 mg, V = 0.8 D^0.16 m/s, D in mm). Fresh snow's density follows Hedstrom & Pomeroy 1998
// (67.9 + 51.3 exp(T / 2.6) kg/m3, T in C). A standing foot presses with about 39 kPa, which packs fresh snow
// to a bit under 400 kg/m3. Melting takes 334 kJ a kilogram.
export const SNOW = {
  fall: 0, fallT: 0,          // mm of water an hour: now, and where it is heading
  we: 0, depth: 0, rho: 90,   // on open ground: kg of water per m2, metres deep, kg/m3
  roof: 0, tree: 0,           // metres on the roofs; how laden the branches are, 0 to 1
  speed: 20,                  // the ground's snow builds, settles and melts this many times faster than real time
  max: 0.25,
};
export const SNOW_PRESETS = { flurries: 0.1, light: 0.4, moderate: 0.8, heavy: 1.6, storm: 2.5 };   // inches of new snow an hour
export const LATENT = 334e3, FLAKE_CONTACT = 250;   // J/kg; W/m2K between skin and a flake lying on it
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const flakeSize = air => clamp(2 + 4 * Math.exp(Math.min(0, air) / 4), 2, 6);   // mm: big wet clumps near freezing, small dry ones in deep cold
export const flakeMass = D => 0.073 * D ** 1.4;                                        // mg
export const flakeSpeed = D => 0.8 * D ** 0.16;                                        // m/s
export const flakeAreal = D => flakeMass(D) * 1e-6 / (Math.PI / 4 * (D / 1000) ** 2);  // kg/m2 under one flake
export const freshDensity = air => 67.9 + 51.3 * Math.exp(Math.min(0, air) / 2.6);
export const inchesToWater = (inches, air) => inches * 25.4 * freshDensity(air) / 1000;   // depth of new snow to mm of water
export const packedDensity = (rho, kPa) => rho + Math.max(0, 450 - rho) * (1 - Math.exp(-kPa / 25));

// One step of the snow lying around. Returns the meltwater that went into the ground, in mm.
export function stepSnowpack(dt, { air, sun = 0, sky = 0, rain = 0, rainC = 10, wind = 0 }) {
  const S = SNOW, T = dt * S.speed, had = S.depth;
  if (S.fall > 0.001) { const add = S.fall / 3600 * T; S.we += add; S.depth += add / freshDensity(air); }
  let melt = 0;
  if (S.we > 0) {
    // warm or cold air, the sunshine it doesn't throw back (snow reflects 80 to 90 percent), warm rain, and the heat it loses to a clear sky
    const q = Math.max(0, (8 + 3 * wind) * air + 0.18 * sun - 60 * sky + rain / 3600 * 4186 * Math.max(0, rainC));
    melt = Math.min(S.we, q / LATENT * T);
    S.we -= melt; S.depth *= S.we > 0 ? 1 - melt / (S.we + melt) : 0;
    const rho = S.we / Math.max(1e-6, S.depth);                  // it settles under its own weight, faster when it is wet
    if (rho < 420) S.depth /= 1 + (air > 0 || rain > 0.1 ? 0.12 : 0.012 * Math.exp(0.08 * air)) * T / 3600;
    if (S.depth > S.max) { S.depth = S.max; S.we = S.max * rho; }
    if (S.depth < 0.0004 && S.fall < 0.001) S.we = S.depth = 0;
    S.rho = S.depth > 0 ? S.we / S.depth : 90;
  }
  const grew = S.depth - had;
  S.roof = Math.max(0, grew > 0 ? S.roof + grew : S.depth > 0 ? S.roof * S.depth / Math.max(1e-6, had) : 0);
  S.tree = clamp(S.tree + (S.fall / 3600 * T) / 3.5 - (melt / 2 + (air < 0 ? 0.00002 * wind * wind : 0.0002) * T), 0, 1);   // branches hold about 3.5 kg/m2 and shed it sooner than the ground
  return melt;
}

const HALF = 32, PN = 4096, ON = 512, ZERO = 40, UNIT = 0.0011, TILE = 32;   // the yard's maps: 64 m across; footprints at 1.6 cm
const PACK = 0.22;                                                          // a trodden spot never shows less than this share of the snow

// Fades snow in on the upward faces of a material that already exists (trees, bushes, rocks).
const dust = { sTree: { value: 0 } };
// by: a share, for things the snow lies on less than elsewhere.
export function snowOnto(m, much = 1, by = null) {
  if (m.userData.snowOver === m.onBeforeCompile && m.onBeforeCompile) return;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r); sh.uniforms.sTree = by ? { get value() { return dust.sTree.value * by.value; } } : dust.sTree;
    const paint = `{ vec3 up3 = inverseTransformDirection(normal, viewMatrix); vec3 at3 = cameraPosition - inverseTransformDirection(vViewPosition, viewMatrix) * length(vViewPosition);
      float lumps = 0.5 + 0.25 * sin(at3.x * 7.3 + 3.0 * sin(at3.z * 5.1)) + 0.25 * sin(at3.z * 11.7 + 2.0 * sin(at3.x * 9.7));
      float on = smoothstep(0.08, 0.42, up3.y + 0.35 * (lumps - 0.5) - 0.62 * (1.0 - sTree)) * smoothstep(0.0, 0.12, sTree) * ${much.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), on);`;
    sh.fragmentShader = 'uniform float sTree;\n' + sh.fragmentShader
      .replace('#include <lights_physical_fragment>', paint + ' roughnessFactor = mix(roughnessFactor, 0.9, on); metalnessFactor *= 1.0 - on; }\n#include <lights_physical_fragment>')
      .replace('#include <lights_lambert_fragment>', paint + ' }\n#include <lights_lambert_fragment>');
  };
  m.customProgramCacheKey = () => key + ':snow' + much + String(before).length;
  m.userData.snowOver = m.onBeforeCompile; m.needsUpdate = true;
}

function noiseTexture() {    // seamless soft noise: red is broad drifts, green is fine grain
  const N = 256, d = new Uint8Array(N * N * 4), lay = (cells, seed) => { const g = new Float32Array(cells * cells); let s = seed; for (let i = 0; i < g.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6D2B79F5 | 0; g[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296; }
    return (x, y) => { const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, fa = a * a * (3 - 2 * a), fb = b * b * (3 - 2 * b), G = (p, q) => g[((q % cells + cells) % cells) * cells + (p % cells + cells) % cells];
      return (G(i, j) * (1 - fa) + G(i + 1, j) * fa) * (1 - fb) + (G(i, j + 1) * (1 - fa) + G(i + 1, j + 1) * fa) * fb; }; };
  const a = lay(8, 11), b = lay(19, 23), c = lay(47, 37), e = lay(64, 41), f = lay(128, 59);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; d[i] = 255 * (0.55 * a(x, y) + 0.3 * b(x, y) + 0.15 * c(x, y)); d[i + 1] = 255 * (0.55 * e(x, y) + 0.45 * f(x, y)); d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const byteMap = (n, fill) => { const t = new THREE.DataTexture(new Uint8Array(n * n).fill(fill), n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

// The snow on the ground is one level sheet at the top of the snow. Each pixel walks down its own line of sight until it
// meets the snow's real height there, so footprints are holes with sides, and feet, grass and rocks sit in it at the right depth.
const GROUND_HEAD = `
  uniform sampler2D sOpen, sPress, sNoise, sTrail; uniform float sDepth, sTop, sRing[16]; uniform vec4 sRingAt; uniform vec3 sOrigin; varying vec3 vSnowW; varying vec2 vSnowP;
  float sLod, sTrod, sSunk;
  ${SHORE_GLSL}
  float snowHash(vec2 p) { return fract(sin(dot(p, vec2(12.71, 78.23))) * 4375.85); }
  bool sWalked;   // has anyone stepped near this pixel? Only then is the footprint map read
  bool snowWalked(vec2 w) { return textureLod(sTrail, w / ${(2 * HALF).toFixed(1)} + 0.5, 0.0).r > 0.5; }
  float snowAt(vec2 w) {
    vec2 u = w / ${(2 * HALF).toFixed(1)} + 0.5; float open = 0.85, r = 0.0;
    if (all(greaterThan(u, vec2(0.001))) && all(lessThan(u, vec2(0.999)))) { open = textureLod(sOpen, u, 0.0).r; if (sWalked) r = (textureLod(sPress, u, 0.0).r * 255.0 - ${ZERO.toFixed(1)}) * ${UNIT}; }
    sSunk = r; float base = sDepth * open;
    { float f = length(w - sRingAt.xy) * sRingAt.z; if (f < 14.0) { f = max(0.0, f + 1.1 * (textureLod(sNoise, w / 2.3, 0.0).r - 0.5)); int i = int(f); base *= mix(sRing[i], sRing[i + 1], fract(f)); } }   // melted back round the firepit
    if (w.y > 16.0) { float d = lakeShore(w); if (d < 2.5) base *= smoothstep(0.35, 1.3, d + 0.9 * (textureLod(sNoise, w / 2.3, 0.0).r - 0.5)); }   // none on the water
    if (base < 0.0004) return -1.0;
    float broad = textureLod(sNoise, w / 9.0, sLod).r - 0.5, fine = textureLod(sNoise, w / 1.7, sLod).g - 0.5;
    sTrod = smoothstep(0.003, 0.014, abs(r)); float thin = 1.0 - smoothstep(0.004, 0.032, base);
    float h = base * (1.0 + 0.55 * broad * (1.0 - sTrod)) + fine * (0.004 + 0.018 * thin) - 0.0035 * thin - r;
    return r > 0.003 ? max(h, base * ${PACK} + 0.3 * fine * min(base, 0.01)) : h;
  }
`;
const GROUND_MARCH = `
  float lawnBias = 5.0 * max(abs(dFdx(gl_FragCoord.z)), abs(dFdy(gl_FragCoord.z))) + 1.5e-6;   // the lawn is drawn this much nearer than it is
  vec3 eye = cameraPosition, ray = normalize(vSnowW - eye); float far = distance(vSnowW, eye); vec3 at = vSnowW;
  sLod = clamp(log2(far * 0.55), 0.0, 7.0); float along = 0.0; vec2 from = vSnowW.xz - sOrigin.xz;
  float reach = ray.y < -0.0005 ? min(sTop / -ray.y, 3.0) : 0.0; sWalked = far < 26.0 && (snowWalked(from) || snowWalked(from + ray.xz * reach * 0.5) || snowWalked(from + ray.xz * reach));
  if (!sWalked) {                                  // untouched snow is gentle: slide straight to its height
    float h = snowAt(from);
    if (far < 26.0 && reach > 0.0) { for (int i = 0; i < 2; i++) { along = clamp((sTop - max(h, 0.0)) / -ray.y, 0.0, reach); h = snowAt(from + ray.xz * along); } at = vSnowW + ray * along; }
    if (h <= 0.0) discard;
  } else if (reach > 0.0) {
    int steps = far < 4.0 ? 22 : far < 11.0 ? 12 : 6; float stepLen = reach / float(steps), lo = 0.0; bool met = false;
    for (int i = 0; i <= steps; i++) { along = stepLen * float(i); vec3 q = vSnowW + ray * along; if (q.y - sOrigin.y <= snowAt(q.xz - sOrigin.xz)) { met = true; break; } lo = along; }
    if (!met) discard;
    for (int i = 0; i < 4; i++) { float mid = 0.5 * (lo + along); vec3 q = vSnowW + ray * mid; if (q.y - sOrigin.y <= snowAt(q.xz - sOrigin.xz)) along = mid; else lo = mid; }
    at = vSnowW + ray * along;
  } else if (snowAt(at.xz - sOrigin.xz) <= 0.0) discard;
  { float z = -vViewPosition.z * (far + along) / far; gl_FragDepth = 0.5 + 0.5 * (vSnowP.x * z + vSnowP.y) / -z - lawnBias * max(1.0 - smoothstep(0.01, 0.04, sDepth), smoothstep(1.5, 6.0, far)); }
  vec2 spot = at.xz - sOrigin.xz; float e = max(0.012, (far + along) * 0.0022);
  float hx = snowAt(spot + vec2(e, 0.0)) - snowAt(spot - vec2(e, 0.0)), hz = snowAt(spot + vec2(0.0, e)) - snowAt(spot - vec2(0.0, e));
  { float flat_ = 1.0 - 0.92 * smoothstep(14.0, 55.0, far); hx *= flat_; hz *= flat_; }   // far off, drifts blur into plain white
  float here = snowAt(spot), hollow = smoothstep(0.002, 0.045, sSunk);     // a footprint sees less sky the deeper it goes
  { float ease = 1.0 - 0.45 * smoothstep(0.002, 0.02, sSunk); hx *= ease; hz *= ease; }
`;
function groundMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.82, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vSnowW; varying vec2 vSnowP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vSnowW = (modelMatrix * vec4(transformed, 1.0)).xyz; vSnowP = vec2(projectionMatrix[2][2], projectionMatrix[3][2]);');
    sh.fragmentShader = GROUND_HEAD + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + GROUND_MARCH)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.60, 0.74), 0.85 * hollow);')
      .replace('#include <normal_fragment_maps>', `
        { float glint = 0.10 * (1.0 - smoothstep(1.0, 9.0, far)); vec2 cell = floor(spot * 420.0); vec2 j = vec2(snowHash(cell), snowHash(cell + 7.7)) - 0.5;
          vec3 wn = normalize(vec3(-hx / (2.0 * e) + glint * j.x, 1.0, -hz / (2.0 * e) + glint * j.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => 'snow-ground-4';
  return m;
}
// Snow lying on a roof. Every vertex knows which way, and by how much, the snow's thickness moves it; `lie` is where it is on
// the roof in metres, for the lumps, and how far across the nearest seam or row of shingles is.
// The first flakes catch here and there, the patches grow together, and the roof underneath shows through softly until it is deep.
function blanketMaterial(thick, noise) {
  const m = new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, transparent: true, forceSinglePass: true });
  m.onBeforeCompile = sh => { sh.uniforms.sThick = thick; sh.uniforms.sNoise = noise;
    sh.vertexShader = 'attribute vec3 puff, lie; uniform float sThick; varying vec3 vLie;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += puff * sThick; vLie = lie;');
    sh.fragmentShader = `uniform sampler2D sNoise; uniform float sThick; varying vec3 vLie;
      float roofRise(vec3 lie, float away) { vec2 p = lie.xy; float ridge = exp(-lie.z * lie.z / 0.005625) * (1.0 - smoothstep(0.05, 0.17, sThick)) * (1.0 - smoothstep(5.0, 16.0, away));
        return 0.055 * min(1.0, sThick / 0.05) * texture2D(sNoise, p / 2.6).r + 0.007 * texture2D(sNoise, p / 1.1).g + 0.008 * ridge; }
      ` + sh.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
      { float n = 0.30 * texture2D(sNoise, vLie.xy / 3.1 + 0.3).r + 0.35 * texture2D(sNoise, vLie.xy / 0.9).g + 0.35 * texture2D(sNoise, vLie.yx / 0.37).g; n = clamp((n - 0.24) / 0.52, 0.0, 1.0);
        n -= 0.22 * exp(-vLie.z * vLie.z / 0.0025);                       // it catches along the seams first
        float much = 1.0 - exp(-sThick / 0.0045); diffuseColor.a *= smoothstep(n - 0.12, n + 0.22, much * 1.35 - 0.08); if (diffuseColor.a < 0.02) discard; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float away = length(vViewPosition), rise = roofRise(vLie, away), riseX = roofRise(vLie + dFdx(vLie), away) - rise, riseY = roofRise(vLie + dFdy(vLie), away) - rise; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), tx = cross(py, normal), ty = cross(normal, px); float det = dot(px, tx);
        normal = normalize(max(abs(det), 1e-12) * normal - sign(det) * (riseX * tx + riseY * ty)); }`); };
  m.customProgramCacheKey = () => 'snow-roof-6'; return noLightFromBelow(m);
}
// How a layer of snow ends at an open edge: [metres in from the edge, share of the thickness, how far it bulges out over it].
export const SNOW_LIP = [[-0.02, 0, 0], [-0.02, 0.30, 0.20], [-0.02, 0.62, 0.24], [0, 0.88, 0.10], [0.05, 0.98, 0], [0.13, 1, 0]];
// points: rows of [x, y, z, carries 0..1, bulge x, bulge z, along, down, to the seam]; up is the way the snow piles, and the shading comes from a 12 cm layer
export function blanketGeometry(rows, up, wrap = false) {
  const nU = rows[0].length, pos = [], puff = [], lie = [], full = [], idx = [];
  for (const r of rows) for (const [x, y, z, k, ox = 0, oz = 0, u = x, v = z, s = 9] of r) { const px = up[0] * k + ox, py = up[1] * k, pz = up[2] * k + oz; pos.push(x, y, z); puff.push(px, py, pz); lie.push(u, v, s); full.push(x + px * 0.12, y + py * 0.12, z + pz * 0.12); }
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < (wrap ? nU : nU - 1); i++) { const a = j * nU + i, b = j * nU + (i + 1) % nU, c = a + nU, d = b + nU; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(full, 3)); g.computeVertexNormals();
  const n = g.attributes.normal, mid = Math.floor(rows.length / 2) * nU + Math.floor(nU / 2); if (n.getX(mid) * up[0] + n.getY(mid) * up[1] + n.getZ(mid) * up[2] < 0) { for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('puff', new THREE.Float32BufferAttribute(puff, 3)); g.setAttribute('lie', new THREE.Float32BufferAttribute(lie, 3)); return g;
}
// A blanket for a flat or sloping slab, with a soft lip at its open edges but not where it meets the ridge or a wall.
// pan: how far apart the roof's standing seams are; level: all four edges are open; much: a share, for places that hold less
function slabBlanket(slab, seed, { pan = 0, level = false, much = 1, size = slab.geometry.parameters } = {}) {
  const { width: w, height: h, depth: d } = size, rows = [], fine = pan ? pan / 6 : 0.16;
  slab.updateWorldMatrix(true, false); const end = s => slab.localToWorld(new THREE.Vector3(0, 0, s * d / 2)).y, high = level ? 0 : end(1) > end(-1) ? 1 : -1;
  const line = (len, from, to, step) => { const lip = SNOW_LIP.filter(q => q[0] < len * 0.4), out = []; if (from) for (const [o, k, b] of lip) out.push([-len / 2 + o, k, -b]); else out.push([-len / 2 - 0.01, 1, 0]);
    const n = Math.ceil(len / step); for (let i = 1; i < n; i++) { const x = -len / 2 + len * i / n; if (x > out[out.length - 1][0] + 0.02 && (!to || x < len / 2 - lip[lip.length - 1][0] - 0.02)) out.push([x, 1, 0]); }
    if (to) for (const [o, k, b] of [...lip].reverse()) out.push([len / 2 - o, k, b]); else out.push([len / 2 + 0.01, 1, 0]); return out; };
  const across = line(w, true, true, fine), down = line(d, high !== -1, high !== 1, 0.18);
  for (const [z, kz, bz] of down) rows.push(across.map(([x, kx, bx]) => {
    const lumps = much * (0.98 + 0.07 * Math.sin(x * 1.7 + seed) * Math.sin(z * 2.3 + seed * 2) + 0.04 * Math.sin(x * 4.1 + z * 3.3 + seed)), hang = 1 + 0.7 * Math.sin(x * 5.3 + seed * 3) * Math.sin(x * 2.1 + z * 4.7);
    const seam = pan ? Math.abs(x + w / 2 - pan * Math.round((x + w / 2) / pan)) : 9;
    return [x, h / 2 + 0.006, z, kx * kz * lumps, bx * kz * hang, bz * kx * hang, x + seed, z, seam]; }));
  return blanketGeometry(rows, [0, 1, 0]);
}

// Falling flakes: they wrap round the camera, drift with the wind and flutter, and stop at a roof.
function flakeCloud(shelters) {
  const N = 14000, near = 6000, seed = new Float32Array(N * 3), kind = new Float32Array(N * 3), geo = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) seed[i * 3 + k] = Math.random(); kind[i * 3] = i % 7 < 3 ? 0 : 1; kind[i * 3 + 1] = 0.6 + Math.random() * 0.8; kind[i * 3 + 2] = Math.random(); }
  geo.setAttribute('position', new THREE.BufferAttribute(seed, 3)); geo.setAttribute('kind', new THREE.BufferAttribute(kind, 3));
  const u = { drift: { value: new THREE.Vector3() }, time: { value: 0 }, size: { value: 0.004 }, px: { value: 1000 }, tint: { value: new THREE.Color() }, haze: { value: 0.02 }, origin: { value: new THREE.Vector3() }, amount: { value: 0 },
    boxes: { value: shelters.boxes }, tops: { value: shelters.tops }, oct: { value: shelters.oct } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 kind; uniform vec3 drift, origin; uniform float time, size, px, haze, amount; uniform vec4 boxes[3]; uniform float tops[3]; uniform vec4 oct; varying float vA, vR;
      void main() {
        vec3 B = kind.x < 0.5 ? vec3(5.0, 4.0, 5.0) : vec3(26.0, 12.0, 26.0);
        vec3 p = position * B + drift * vec3(1.0, 0.82 + 0.36 * kind.z, 1.0);
        p.xz += 0.05 * vec2(sin(time * (1.1 + kind.z) + kind.z * 40.0), cos(time * (0.9 + kind.z) + kind.z * 71.0));
        p = cameraPosition + mod(p - cameraPosition, B) - 0.5 * B; if (kind.x > 0.5) p.y += 3.0;
        vec3 q = p - origin; bool hid = q.y < 0.0 || fract(kind.z * 57.3) > amount;
        for (int i = 0; i < 3; i++) hid = hid || (q.x > boxes[i].x && q.x < boxes[i].y && q.z > boxes[i].z && q.z < boxes[i].w && q.y < tops[i]);
        vec2 g = abs(q.xz - oct.xy); g = vec2(max(g.x, g.y), (g.x + g.y) * 0.7071); hid = hid || (max(g.x, g.y) < oct.z && q.y < oct.w);
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = hid ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        float s = size * kind.y * px / max(0.05, -mv.z); gl_PointSize = clamp(s, 1.6, 26.0); vR = kind.z * 6.28;
        vA = clamp(s / 1.6, 0.30, 1.0) * exp(-haze * haze * mv.z * mv.z * 0.6) * smoothstep(0.12, 0.45, -mv.z);
        if (kind.x < 0.5) vA *= 1.0 - smoothstep(2.0, 2.5, length(p - cameraPosition));
      }`,
    fragmentShader: `uniform vec3 tint; varying float vA, vR;
      void main() { vec2 c = gl_PointCoord * 2.0 - 1.0; float a = atan(c.y, c.x) + vR, r = length(c) * (1.0 + 0.22 * sin(3.0 * a + vR) + 0.16 * sin(7.0 * a - vR * 2.0)); float k = 1.0 - smoothstep(0.35, 0.95, r); if (k < 0.02) discard; gl_FragColor = vec4(tint, vA * k);
        #include <colorspace_fragment>
      }` });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6; pts.visible = false; pts.name = 'Falling snow'; return { pts, u, N, near };
}

// forest: the clearing's group. covered(x, z): is there a roof here. All spots are in the clearing's own frame.
// fire: the ground kept clear round the firepit, as shares of the snow in rings outward, and near(x, z) for one spot.
export function createSnow({ renderer, forest, trees, bushes, covered, shelters, slabs, caps, blankets, fire }) {
  const open = byteMap(ON, 255), press = byteMap(PN, ZERO), trail = byteMap(PN / TILE, 0), patch = byteMap(TILE, ZERO), dirty = new Set(), at2 = new THREE.Vector2();
  { const f = new Float32Array(ON * ON).fill(1), px = v => (v + HALF) / (2 * HALF) * ON, wd = i => (i + 0.5) / ON * 2 * HALF - HALF;
    const splat = (cx, cz, r, fn) => { for (let j = Math.max(0, Math.floor(px(cz - r))); j <= Math.min(ON - 1, Math.ceil(px(cz + r))); j++) for (let i = Math.max(0, Math.floor(px(cx - r))); i <= Math.min(ON - 1, Math.ceil(px(cx + r))); i++) f[j * ON + i] *= fn(wd(i) - cx, wd(j) - cz); };
    for (const t of trees) { splat(t.x, t.z, t.r + 0.55, (x, z) => 0.15 + 0.85 * smooth(t.r * 0.9, t.r + 0.55, Math.hypot(x, z))); for (const c of t.crowns) splat(c.x, c.z, Math.max(c.rx, c.rz), (x, z) => { const q = (x / c.rx) ** 2 + (z / c.rz) ** 2; return q < 1 ? Math.exp(-0.07 * c.ry * Math.sqrt(1 - q)) : 1; }); }
    for (const b of bushes) splat(b.x, b.z, Math.max(b.rx, b.rz), (x, z) => { const q = (x / b.rx) ** 2 + (z / b.rz) ** 2; return q < 1 ? 1 - 0.55 * Math.sqrt(1 - q) : 1; });
    for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) f[j * ON + i] = covered(wd(i), wd(j)) ? 0 : clamp(f[j * ON + i], 0.12, 1);
    // it thins out toward the edge of a roof: flakes drift in a little way, and the edge wanders
    { const g = f.slice(), at = (i, j) => g[clamp(j, 0, ON - 1) * ON + clamp(i, 0, ON - 1)]; for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) { let near = false; for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if (at(i + a, j + b) === 0) { near = true; break; }
        if (near) { let sum = 0, w = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const k = Math.exp(-(a * a + b * b) / 4.5); sum += k * at(i + a, j + b); w += k; } f[j * ON + i] = Math.max(0, sum / w * 1.25 - 0.25 + 0.09 * Math.sin(i * 0.31 + 1.7 * Math.sin(j * 0.23)) * Math.sin(j * 0.27 + 1)); } } }
    for (let k = 0; k < ON * ON; k++) open.image.data[k] = 255 * Math.min(1, f[k]);
    open.needsUpdate = true; }
  const onLand = (x, z) => z > 16 ? smooth(0.35, 1.3, lakeShore(x, z)) : 1;
  const openAt = (x, z) => onLand(x, z) * openTo(x, z), openTo = (x, z) => { const u = (x + HALF) / (2 * HALF) * ON - 0.5, v = (z + HALF) / (2 * HALF) * ON - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= ON - 1 || j >= ON - 1) return 0.85;
    const D = open.image.data, a = u - i, b = v - j, k = j * ON + i; return ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + ON] * (1 - a) + D[k + ON + 1] * a) * b) / 255; };

  const u = { sOpen: { value: open }, sPress: { value: press }, sNoise: { value: noiseTexture() }, sTrail: { value: trail }, sDepth: { value: 0 }, sTop: { value: 0 }, sOrigin: { value: new THREE.Vector3() }, sRing: fire.rings, sRingAt: fire.at };
  // rings that widen outward: a few huge triangles would lose precision up close and show as streaks
  const disc = new THREE.RingGeometry(0, 1, 72, 26).rotateX(-Math.PI / 2); { const P = disc.attributes.position; for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)); if (r > 1e-6) { const k = (6 * r + 150 * r ** 3) / r; P.setXYZ(i, P.getX(i) * k, 0, P.getZ(i) * k); } } }
  const sheet = new THREE.Mesh(disc, groundMaterial(u)); sheet.name = 'Snow on the ground'; sheet.receiveShadow = true; sheet.visible = false; sheet.renderOrder = 2; sheet.userData.indoor = true; forest.add(sheet);
  const thick = { value: 0 }, roofMat = blanketMaterial(thick, u.sNoise), roofs = [];
  const lay = (geo, parent) => { const m = new THREE.Mesh(geo, roofMat); m.name = 'Snow on the roof'; m.receiveShadow = true; m.frustumCulled = false; m.visible = false; m.userData.indoor = true; parent.add(m); roofs.push(m); };
  slabs.forEach((s, i) => lay(slabBlanket(s, i * 1.7 + 0.4, { pan: s.geometry.parameters.width / Math.max(1, Math.round((s.geometry.parameters.width + 0.024) / 0.46)) }), s)); for (const [geo, parent] of blankets) lay(geo, parent);
  const cloud = flakeCloud(shelters); forest.parent.add(cloud.pts);

  trail.magFilter = trail.minFilter = THREE.NearestFilter;
  const send = (tx, tz) => { const P = press.image.data, d = patch.image.data; for (let j = 0; j < TILE; j++) d.set(P.subarray((tz * TILE + j) * PN + tx * TILE, (tz * TILE + j) * PN + (tx + 1) * TILE), j * TILE); patch.needsUpdate = true; renderer.copyTextureToTexture(at2.set(tx * TILE, tz * TILE), patch, press); };
  let trodden = 0, sent = false, filled = 0, treesT = 0; const queue = new Set();
  // Press a shape into the snow. inside(dx, dz) is metres outside the shape's edge (negative is within it).
  const stamp = (x, z, r, inside) => {
    const base = SNOW.depth * openAt(x, z) * fire.near(x, z); if (base < 0.002) return;
    const down = base - packHeight(base), px = v => (v + HALF) / (2 * HALF) * PN, wd = i => (i + 0.5) / PN * 2 * HALF - HALF, P = press.image.data;
    for (let j = Math.max(0, Math.floor(px(z - r))); j <= Math.min(PN - 1, Math.ceil(px(z + r))); j++) for (let i = Math.max(0, Math.floor(px(x - r))); i <= Math.min(PN - 1, Math.ceil(px(x + r))); i++) {
      const s = inside(wd(i) - x, wd(j) - z); if (s > 0.066) continue; const k = j * PN + i, was = P[k];
      const v = s < 0.028 ? ZERO + down * (1 - smooth(-0.008, 0.028, s)) / UNIT : was <= ZERO ? ZERO - 0.13 * base * (1 - Math.abs(s - 0.046) / 0.020) / UNIT : was, n = clamp(Math.round(v), 0, 255);
      if (n > ZERO ? n > was : was <= ZERO && n < was) { P[k] = n; const t = (j >> 5) * (PN / TILE) + (i >> 5); dirty.add(t); queue.add(t); } }
  };
  const packHeight = base => base * SNOW.rho / packedDensity(SNOW.rho, 38);
  const tmp = new THREE.Color();
  return {
    openAt, stamp,
    depthAt: (x, z) => SNOW.depth > 0 ? SNOW.depth * openAt(x, z) * fire.near(x, z) : 0,
    packAt: (x, z) => SNOW.depth > 0.0005 ? packHeight(SNOW.depth * openAt(x, z) * fire.near(x, z)) : 0,
    // a bare or shod foot: long, narrow, rounder at the heel
    foot(x, z, yaw, long = 0.25, wide = 0.095) { const s = Math.sin(yaw), c = Math.cos(yaw), h = long / 2 - wide / 2; this.stamp(x, z, long / 2 + 0.08, (dx, dz) => { const f = dx * s + dz * c, l = dx * c - dz * s, t = clamp(f, -h, h); return Math.hypot(l, f - t) - wide / 2 * (0.86 + 0.14 * t / h); }); },
    clear() { SNOW.fall = SNOW.fallT = SNOW.we = SNOW.depth = SNOW.roof = SNOW.tree = 0; },
    step(dt, { camera, origin, air, wind, windDir, light, night, paint, grew }) {
      const S = SNOW, lying = S.depth > 0.0006; sheet.visible = lying; u.sDepth.value = S.depth; u.sTop.value = S.depth * 1.32 + 0.009; sheet.position.y = u.sTop.value; u.sOrigin.value.copy(origin);
      thick.value = S.roof; for (const m of roofs) m.visible = S.roof > 0.0003;
      if (S.roof > 0 && caps) { const c = caps(); if (c.length) { caps = null; c.forEach(([o, how], i) => lay(slabBlanket(o, i * 2.3 + 1.1, how), o)); } }      // the ridge and the chimney are put on once the roofing has loaded
      dust.sTree.value = S.tree; if ((treesT -= dt) <= 0 && S.tree > 0) { treesT = 3; paint(); }
      // new snow fills old footprints in, and once the snow is gone so are they
      if (!lying && dirty.size) { press.image.data.fill(ZERO); for (const t of dirty) queue.add(t); dirty.clear(); }
      filled += Math.max(0, grew) * 0.8; if (filled > UNIT && lying) { const by = Math.floor(filled / UNIT); filled -= by * UNIT; const P = press.image.data;
        for (const t of dirty) { const tx = t % (PN / TILE), tz = Math.floor(t / (PN / TILE)); let left = false; for (let j = tz * TILE; j < (tz + 1) * TILE; j++) for (let i = tx * TILE; i < (tx + 1) * TILE; i++) { const k = j * PN + i, v = P[k]; if (v !== ZERO) { P[k] = v > ZERO ? Math.max(ZERO, v - by) : Math.min(ZERO, v + by); left ||= P[k] !== ZERO; } } queue.add(t); if (!left) dirty.delete(t); } }
      if (trodden !== dirty.size) { trodden = dirty.size; const n = PN / TILE, D = trail.image.data; D.fill(0); for (const t of dirty) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = t % n + a, j = Math.floor(t / n) + b; if (i >= 0 && j >= 0 && i < n && j < n) D[j * n + i] = 255; } trail.needsUpdate = true; }
      if (queue.size && lying) { if (!sent) { renderer.initTexture(press); sent = true; } let n = 24; for (const t of queue) { if (!n--) break; queue.delete(t); send(t % (PN / TILE), Math.floor(t / (PN / TILE))); } }
      const c = cloud.u, falling = S.fall > 0.004; cloud.pts.visible = falling;
      if (falling) { const D = flakeSize(air), v = flakeSpeed(D); c.time.value += dt; c.drift.value.x += windDir.x * wind * dt; c.drift.value.y -= v * dt; c.drift.value.z += windDir.z * wind * dt; c.size.value = D / 1000 * 1.25; c.amount.value = clamp(0.10 + S.fall / 2.6, 0, 1);
        const buf = renderer.getDrawingBufferSize(at2); c.px.value = buf.y / 2 / Math.tan(camera.fov * Math.PI / 360); c.origin.value.copy(origin); c.haze.value = light.fog; c.tint.value.copy(tmp.setRGB(0.86, 0.89, 0.93)).multiplyScalar(1 - 0.80 * night); }
    },
  };
}
