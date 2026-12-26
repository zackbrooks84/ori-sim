import * as THREE from 'three';

// A mallard's body, in metres: x to its left, y up from the waterline, z the way it faces. One smooth skin from the breast up
// the neck to the head, with folded wings standing a little proud of it, a bill that opens, eyes and paddling feet.
// The feathers are worked out in the shader from where on the bird a pixel is, so they stay sharp up close.
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const curve = pts => v => { if (v <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const p = pts[Math.max(0, i - 2)], a = pts[i - 1], b = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], h = b[0] - a[0], t = (v - a[0]) / h, m0 = (b[1] - p[1]) / (b[0] - p[0]) * h, m1 = (q[1] - a[1]) / (q[0] - a[0]) * h; return a[1] + t * (m0 + t * (3 * (b[1] - a[1]) - 2 * m0 - m1 + t * (2 * (a[1] - b[1]) + m0 + m1))); } return pts[pts.length - 1][1]; };
const TOP = curve([[-0.215, 0.074], [-0.19, 0.088], [-0.15, 0.108], [-0.10, 0.126], [-0.05, 0.136], [0, 0.139], [0.05, 0.132], [0.10, 0.114], [0.15, 0.094], [0.19, 0.080], [0.22, 0.064], [0.238, 0.036]]);
const LOW = curve([[-0.215, 0.050], [-0.19, 0.020], [-0.15, -0.012], [-0.10, -0.036], [-0.05, -0.048], [0, -0.052], [0.05, -0.052], [0.10, -0.051], [0.15, -0.048], [0.19, -0.039], [0.22, -0.020], [0.238, 0.016]]);
const HALF = curve([[-0.215, 0.018], [-0.19, 0.040], [-0.15, 0.070], [-0.10, 0.096], [-0.05, 0.111], [0, 0.116], [0.05, 0.115], [0.10, 0.107], [0.15, 0.093], [0.19, 0.074], [0.22, 0.047], [0.238, 0.014]]);
const WING = [[-0.216, 0.103], [-0.17, 0.084], [-0.13, 0.066], [-0.085, 0.054], [-0.05, 0.056], [0, 0.066], [0.05, 0.073], [0.085, 0.083], [0.11, 0.097], [0.128, 0.112]], wingLow = curve(WING);
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; }, smax = (a, b, k) => -smin(-a, -b, k);
const NECK = [[0, 0.045, 0.148, 0.056], [0, 0.090, 0.160, 0.0425], [0, 0.128, 0.170, 0.0375], [0, 0.166, 0.181, 0.0375]];
const HEAD = { y: 0.182, z: 0.186, a: 0.061, b: 0.0425, w: 0.0335, tilt: 0.22 };
function capsule(x, y, z, a, b) { const dy = b[1] - a[1], dz = b[2] - a[2], t = Math.min(1, Math.max(0, ((y - a[1]) * dy + (z - a[2]) * dz) / (dy * dy + dz * dz))); return [Math.hypot(x, y - a[1] - dy * t, z - a[2] - dz * t) - a[3] - (b[3] - a[3]) * t, t]; }
function trunk(x, y, z) {
  const c = Math.min(0.236, Math.max(-0.213, z)), t = TOP(c), l = LOW(c), w = HALF(c), m = l + (t - l) * 0.44, h = y > m ? t - m : m - l, n = 2.25;
  const r = Math.pow(Math.pow(Math.abs(x) / w, n) + Math.pow(Math.abs(y - m) / h, n), 1 / n), len = Math.hypot(x, y - m), d = r < 1e-4 ? -Math.min(w, h) : len * (1 - 1 / r);
  return z === c ? d : Math.hypot(Math.max(0, d), z - c);
}
function neckOf(x, y, z) {
  let d = 9; for (let i = 0; i < 3; i++) d = smin(d, capsule(x, y, z, NECK[i], NECK[i + 1])[0], 0.012);
  const c = Math.cos(HEAD.tilt), s = Math.sin(HEAD.tilt), u = z - HEAD.z, v = y - HEAD.y, a = u * c - v * s, b = u * s + v * c, k = Math.hypot(x / HEAD.w, b / HEAD.b, a / HEAD.a);
  return smin(d, (k - 1) * HEAD.w * Math.min(1.35, Math.hypot(x, a, b) / Math.max(1e-6, k) / HEAD.w), 0.016);
}
function skin(x, y, z) {
  x = Math.abs(x); let d = trunk(x, y, z), out = d;
  if (z < 0.14 && z > -0.23) out = smin(out, smax(smax(d - 0.0065, (wingLow(z) - y) * 0.85, 0.006), z - 0.120, 0.02), 0.002);
  { const t = Math.min(1, Math.max(0, (-0.08 - z) / 0.136)), px = 0.030 - 0.017 * t, py = 0.119 - 0.013 * t, pz = Math.min(-0.08, Math.max(-0.216, z)); out = smin(out, Math.hypot((x - px) * 0.75, (y - py) * 1.25, z - pz) - (0.020 - 0.0165 * t), 0.010); }      // the long folded wing tips
  { const t = Math.min(1, Math.max(0, (-0.13 - z) / 0.112)), hw = 0.052 - 0.022 * t * t, ht = 0.017 - 0.0145 * t, yc = 0.044 + 0.030 * t, dx = x - hw + ht, dy = Math.abs(y - yc), dz = Math.max(-0.242 - z, z + 0.13); out = smin(out, Math.max(Math.hypot(Math.max(0, dx), dy) - ht, dz), 0.014); }   // tail
  return smin(out, neckOf(x, y, z), 0.030);
}
// Surface nets: one point in every cell the skin passes through, joined to its neighbours.
function skinMesh(cell = 0.0058) {
  const lo = [-0.128, -0.060, -0.250], n = [Math.ceil(0.256 / cell), Math.ceil(0.292 / cell), Math.ceil(0.502 / cell)], sx = n[0] + 1, sy = n[1] + 1, F = new Float32Array(sx * sy * (n[2] + 1)), at = (i, j, k) => i + sx * (j + sy * k);
  for (let k = 0; k <= n[2]; k++) for (let j = 0; j <= n[1]; j++) for (let i = 0; i <= n[0]; i++) F[at(i, j, k)] = skin(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(F.length).fill(-1), pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    const v = [], c = []; for (let q = 0; q < 8; q++) { c.push([q & 1, q >> 1 & 1, q >> 2]); v.push(F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]); }
    let m = 0, x = 0, y = 0, z = 0; for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += c[a][0] + (c[b][0] - c[a][0]) * t; y += c[a][1] + (c[b][1] - c[a][1]) * t; z += c[a][2] + (c[b][2] - c[a][2]) * t; m++; }
    if (m) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell); } }
  const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
  for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) { const f = F[at(i, j, k)] < 0;
    if (f !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], !f);
    if (f !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], f);
    if (f !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], !f); }
  const nor = [], h = 0.0014; for (let p = 0; p < pos.length; p += 3) { const [x, y, z] = [pos[p], pos[p + 1], pos[p + 2]]; let a = skin(x + h, y, z) - skin(x - h, y, z), b = skin(x, y + h, z) - skin(x, y - h, z), c = skin(x, y, z + h) - skin(x, y, z - h); const l = Math.hypot(a, b, c) || 1, d = skin(x, y, z); a /= l; b /= l; c /= l; pos[p] -= a * d; pos[p + 1] -= b * d; pos[p + 2] -= c * d; nor.push(a, b, c); }
  return { pos, nor, idx };
}

// bones: 0 body, 1 lower neck, 2 upper neck, 3 head, 4 lower bill, 5 and 6 feet, 7 tail
export const JOINTS = [[0, 0, 0], [0, 0.052, 0.150], [0, 0.100, 0.170], [0, 0.150, 0.180], [0, 0.146, 0.232], [0.040, -0.030, -0.030], [-0.040, -0.030, -0.030], [0, 0.050, -0.135]], PARENT = [-1, 0, 1, 2, 3, 0, 0, 0];
const PART = { feather: 0, bill: 1, eye: 2, foot: 3, curl: 4 };
let base = null;
export function duckGeometry(hen) {
  base ||= skinMesh(); const pos = [...base.pos], nor = [...base.nor], idx = [...base.idx], part = [], si = [], sw = [];
  for (let p = 0; p < pos.length; p += 3) {
    const x = pos[p], y = pos[p + 1], z = pos[p + 2]; let best = 9, s = 0; for (let i = 0; i < 3; i++) { const [d, t] = capsule(x, y, z, NECK[i], NECK[i + 1]); if (d < best) { best = d; s = i + t; } } if (y > 0.168) s = 3;
    const g = smooth(-0.012, 0.028, trunk(Math.abs(x), y, z) - neckOf(Math.abs(x), y, z)) * smooth(0.055, 0.095, z + 0.35 * (y - 0.09)), h = smooth(1.7, 2.5, s), b = smooth(0.8, 1.6, s), a = smooth(-0.1, 0.8, s), t = smooth(-0.12, -0.17, z) * (y < wingLow(Math.max(-0.216, z)) ? 1 : 0);
    si.push(0, 1, 2, 3); sw.push(1 - g * a, g * (a - b), g * (b - h), g * h); part.push(PART.feather); if (t > 0 && g < 0.01) { si[si.length - 3] = 7; sw[sw.length - 4] = 1 - t; sw[sw.length - 3] = t; }
  }
  const add = (P, N, I, bone, kind) => { const at = pos.length / 3; pos.push(...P); nor.push(...N); for (const k of I) idx.push(k + at); for (let i = 0; i < P.length / 3; i++) { si.push(bone, 0, 0, 0); sw.push(1, 0, 0, 0); part.push(kind); } };
  const geo = (g, bone, kind) => { const n = g.attributes.position.count; add(Array.from(g.attributes.position.array), Array.from(g.attributes.normal.array), g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i), bone, kind); };
  const rings = (rows, bone, kind) => { const P = [], I = [], n = rows[0].length; rows.forEach(r => r.forEach(q => P.push(...q))); for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); geo(g, bone, kind); };
  // the bill: tall at the face, then low and broad, with a rounded end
  const HW = curve([[0, 0.0135], [0.25, 0.0108], [0.5, 0.0104], [0.75, 0.0122], [0.90, 0.0108], [0.97, 0.0066], [1, 0.0012]]), UP = curve([[0, 0.029], [0.18, 0.0205], [0.42, 0.0122], [0.7, 0.0078], [0.9, 0.0058], [1, 0.0014]]), long = 0.084, pitch = 0.44, cp = Math.cos(pitch), sp = Math.sin(pitch), b0 = [0.1505, 0.2325];
  const bill = (u, x, v) => [x, b0[0] - u * long * sp + v * cp, b0[1] + u * long * cp + v * sp];
  rings(Array.from({ length: 19 }, (_, j) => { const u = j / 18, w = HW(u), h = UP(u), lift = 0.0022 * smooth(0.6, 1, u); return Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return bill(u, w * Math.sign(c) * Math.abs(c) ** 0.85, (s > 0 ? h * s ** 0.9 : 0.0018 * s) + lift); }); }).map(r => r.reverse()), 3, PART.bill);
  rings(Array.from({ length: 15 }, (_, j) => { const u = j / 14, w = HW(u) * 0.86, h = 0.0085 * (1 - 0.65 * u); return Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return bill(u * 0.965, w * c, (s > 0 ? 0.0004 * s : h * s) - 0.0012 + 0.002 * smooth(0.6, 1, u)); }); }).map(r => r.reverse()), 4, PART.bill);
  for (const s of [1, -1]) { const y = 0.1915, z = 0.2085; let x = 0.045; while (skin(x, y, z) > 0 && x > 0) x -= 0.0004; geo(new THREE.SphereGeometry(0.0056, 14, 10).translate(s * (x - 0.0026), y, z), 3, PART.eye); }
  for (const [bone, s] of [[5, 1], [6, -1]]) { const x = 0.040 * s, hip = [x, -0.030, -0.030], heel = [x, -0.082, -0.050];
    geo(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...hip), new THREE.Vector3(...heel)), 3, 0.0042, 7), bone, PART.foot);
    const tips = [[-0.020, 0.044], [-0.002, 0.056], [0.018, 0.047]].map(([dx, dz]) => [x + s * dx, heel[1] - 0.004, heel[2] + dz]), P = [...heel], I = [], fan = []; tips.forEach((t, i) => { fan.push(t); if (i < 2) { const q = tips[i + 1]; fan.push([(t[0] + q[0]) / 2, t[1], (t[2] + q[2]) / 2 - 0.007]); } }); fan.forEach(f => P.push(...f)); for (let i = 1; i < fan.length; i++) I.push(0, i, i + 1); add(P, Array.from({ length: P.length / 3 }, () => [0, 1, 0]).flat(), I, bone, PART.foot);
    for (const t of tips) geo(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(...heel), new THREE.Vector3(...t)), 2, 0.0022, 5), bone, PART.foot); }
  if (!hen) for (const [x, r, up] of [[0.006, 0.0125, 0], [-0.006, 0.0165, 0.003]]) { const pts = Array.from({ length: 15 }, (_, i) => { const a = -1.5 + i / 14 * 4.3; return new THREE.Vector3(x, 0.088 + up + r + r * Math.sin(a), -0.198 - r * Math.cos(a) * 1.05 - 0.004); }); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0036, 6); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, x + (p.getX(i) - x) * 1.9); } geo(g, 7, PART.curl); }      // a drake's two curled tail feathers
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('duckPart', new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.05, 0.02), 0.42); return g;
}

export function duckMaterial(hen, night) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }), own = { lids: { value: 0 }, coat: { value: 0 }, wetHead: { value: 0 } };
  m.userData.own = own;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, own);
    sh.vertexShader = 'attribute float duckPart; varying vec3 vRest, vRestN; varying float vPart;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vRestN = normal; vPart = duckPart;');
    const wing = curve(WING), W = Array.from({ length: 12 }, (_, i) => wing(-0.22 + i * 0.032).toFixed(4));
    sh.fragmentShader = `varying vec3 vRest, vRestN; varying float vPart; uniform float lids, coat, wetHead;
      const float WL[12] = float[12](${W.join(',')});
      float dHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 4358.55); }
      float dNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dHash(i), dHash(i + vec2(1, 0)), f.x), mix(dHash(i + vec2(0, 1)), dHash(i + 1.0), f.x), f.y); }
      vec3 S(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
      float wingEdge(float z) { float t = clamp((z + 0.22) / 0.032, 0.0, 10.999); int i = int(t); return mix(WL[i], WL[i + 1], fract(t)); }
      // overlapping feathers. p.x runs from head to tail. Gives how far in from the tip's edge (0 at the edge), across (-1 to 1), and the feather's own number
      vec3 feathers(vec2 p, vec2 size) { vec2 q = p / size; float row = floor(q.x);
        for (int i = 1; i >= 0; i--) { float r = row - float(i), a = q.x - r, k = q.y + 0.5 * mod(r, 2.0), c = floor(k), b = (fract(k) - 0.5) * 2.0, tip = 0.95 + 0.95 * sqrt(max(0.0, 1.0 - 0.92 * b * b)); if (a < tip) return vec3((tip - a), b, dHash(vec2(r, c))); }
        return vec3(1.0, 0.0, dHash(vec2(row, floor(q.y)))); }
      float dRough = 0.72, dRise = 0.0;
      vec3 plumage(vec3 p, vec3 n, float px, float tilt) {
        float side = abs(p.x), edge = wingEdge(p.z), back = -p.z, round_ = atan(side, p.y - 0.035) * 0.105, fine = 1.0 - smoothstep(0.0008, 0.0028, px), broad = 1.0 - smoothstep(0.004, 0.014, px);
        float neckZ = p.z - 0.112 + 0.55 * max(0.0, 0.118 - p.y), onNeck = smoothstep(0.0, 0.006, neckZ) * step(0.086, p.y), wander = 0.003 * (dNoise(p.zy * 160.0) - 0.5), up = p.y + wander + 0.05 * (p.z - 0.17);
        bool wing = p.y > edge && p.z < 0.118 && onNeck < 0.5, tail = p.z < -0.150 && !wing; float streak = dNoise(vec2(back * 60.0, round_ * 900.0)); vec3 c;
        float nearEdge = wing ? p.y - edge : 9.0, diag = p.z + 0.35 * (p.y - edge);
        bool spec = wing && nearEdge < 0.0165 && nearEdge > 0.0008 && diag < -0.004 && diag > -0.086; vec3 speculum = diag > -0.013 || (diag < -0.069 && diag > -0.078) ? S(236., 234., 228.) : diag > -0.019 || diag < -0.078 ? S(18., 17., 20.) : S(38., 44., 128.) * (0.8 + 0.4 * streak);
        #ifdef HEN
          vec3 buff = S(190., 158., 116.), dark = S(66., 50., 38.), mid = S(124., 97., 70.);
          vec2 size = wing ? vec2(0.021, 0.024) : p.z > 0.13 ? vec2(0.0105, 0.012) : vec2(0.0175, 0.020); vec3 f = feathers((!wing && p.z > 0.125 ? vec2(0.3 - p.y, atan(side, p.z - 0.06) * 0.12) : vec2(back + 0.25 * max(0.0, 0.05 - p.y), round_)) + 0.006 * dNoise(p.zy * 62.0) + 0.004 * dNoise(vec2(round_, back) * 95.0), size);
          float rim = 1.0 - smoothstep(0.14, 0.30, f.x), vee = smoothstep(0.10, 0.0, abs(f.x - 0.62 - 0.35 * f.y * f.y)) * (1.0 - abs(f.y)) * 0.8;
          c = mix(mid, mix(mix(dark, S(92., 70., 50.), 0.5 * f.z), buff * (0.86 + 0.25 * f.z), max(rim * (0.45 + 0.55 * dNoise(vec2(f.z * 31.0, f.y * 3.0))), vee * step(0.35, f.z))), broad) * (0.80 + 0.40 * streak) * (0.90 + 0.2 * dNoise(p.zy * 38.0)); dRise = 0.0011 * (f.x < 0.2 ? f.x * 5.0 : 1.0) * broad;
          if (wing && p.z < -0.085 + 0.02 * (dHash(floor(vec2(side, p.y) * 70.0)) - 0.5)) { vec3 g = feathers(vec2(back * 0.5, side * 0.9), vec2(0.03, 0.013)); c = mix(S(108., 94., 80.), mix(S(84., 72., 61.), S(150., 134., 112.), 1.0 - smoothstep(0.05, 0.14, g.x)), broad); }
          if (tail) c = mix(c, S(212., 194., 164.), smoothstep(0.012, 0.024, side) * 0.55);
          c = mix(c, S(176., 146., 108.), 0.28 * smoothstep(0.035, -0.02, p.y));
          if (onNeck > 0.0) { float s = dNoise(vec2(p.y * 190.0 + p.z * 90.0, side * 700.0 + p.z * 330.0)); vec3 h = mix(S(176., 146., 108.), S(96., 74., 54.), 0.18 + 0.62 * s * mix(0.5, 1.0, fine));
            float bandY = 0.1935 - 0.10 * (0.2085 - p.z) * step(p.z, 0.2085) - 0.42 * max(0.0, p.z - 0.2085); h = mix(h, S(52., 38., 30.), 0.88 * (1.0 - smoothstep(0.0022, 0.0052, abs(p.y - bandY))) * smoothstep(0.146, 0.176, p.z));
            h = mix(h, S(58., 44., 34.), 0.85 * smoothstep(0.204, 0.2125, p.y + 0.10 * (p.z - 0.19) + 0.0035 * s)); h = mix(h, S(198., 170., 130.), 0.55 * smoothstep(0.168, 0.145, p.y) * smoothstep(0.170, 0.20, p.z)); c = mix(c, h, onNeck * smoothstep(0.094, 0.116, p.y)); }
        #else
          float worm = dNoise(vec2(back * 760.0 + 6.0 * dNoise(p.zy * 170.0), (p.y + round_ * 0.4) * 560.0)), v = mix(0.5, smoothstep(0.30, 0.70, worm), fine);
          vec3 flank = mix(S(144., 139., 133.), S(192., 188., 181.), v), chest = mix(S(58., 34., 26.), S(88., 54., 42.), dNoise(vec2(back * 220.0, round_ * 420.0))); { vec3 f = feathers(vec2(0.3 - p.y, atan(side, p.z - 0.06) * 0.12), vec2(0.011, 0.013)); chest *= mix(1.0, 0.82 + 0.34 * smoothstep(0.0, 0.35, f.x), broad); dRise = 0.0006 * min(1.0, f.x * 3.0) * broad; }
          float breast = smoothstep(0.128, 0.142, p.z + 0.010 * (dNoise(p.zy * 75.0) - 0.5) - 0.10 * max(0.0, p.y - 0.06)); c = mix(flank, chest, breast);
          if (p.z < -0.118 && !wing) c = mix(c, S(20., 20., 23.), smoothstep(-0.120, -0.128, p.z + 0.14 * (0.03 - p.y) + 0.004 * dNoise(p.zy * 200.0)));
          if (tail) c = mix(c, S(228., 225., 218.) * (0.86 + 0.2 * streak), smoothstep(0.013, 0.018, side - 0.10 * max(0.0, 0.05 - p.y)) * step(0.036, p.y + 0.14 * (p.z + 0.15)));
          if (wing) { vec3 f = feathers(vec2(back, round_), vec2(0.024, 0.026)); float shaft = 1.0 - smoothstep(0.02, 0.09, abs(f.y)); vec3 dun = mix(S(112., 97., 82.), S(142., 126., 109.), f.z); c = dun * mix(1.0, (0.80 + 0.22 * smoothstep(0.0, 0.3, f.x)) * (1.0 - 0.14 * shaft), broad) * (0.93 + 0.14 * streak); dRise = 0.0010 * min(1.0, f.x * 4.0) * broad;
            c = mix(c, mix(S(150., 143., 135.), S(188., 182., 174.), v), 0.80 * smoothstep(0.050, 0.030, nearEdge + 0.35 * max(0.0, -0.03 - p.z)) * smoothstep(0.112, 0.085, p.z) * smoothstep(-0.12, -0.06, p.z));
            c = mix(c, S(86., 68., 54.), 0.65 * smoothstep(0.05, 0.10, p.z)); if (p.z < -0.10) c = mix(c, S(92., 80., 69.) * (0.85 + 0.3 * streak), smoothstep(-0.10, -0.15, p.z)); }
          if (onNeck > 0.0) { float ring = smoothstep(0.0935, 0.0950, up) * (1.0 - smoothstep(0.1015, 0.1030, up)), green = smoothstep(0.1015, 0.1030, up), h = dNoise(vec2(p.y * 260.0 + p.z * 120.0, side * 800.0));
            vec3 gloss = mix(S(8., 92., 44.), S(10., 78., 86.), smoothstep(0.35, 0.8, tilt)); gloss = mix(gloss, S(50., 34., 96.), smoothstep(0.78, 1.0, tilt)); gloss *= mix(1.0, 0.55 + 0.9 * h, 0.6 * fine); gloss = mix(gloss, S(9., 22., 20.), 0.80 * smoothstep(0.200, 0.219, p.y + 0.12 * (p.z - 0.19)));
            vec3 coll = mix(chest, S(232., 230., 224.), ring); coll = mix(coll, gloss, green); c = mix(c, coll, onNeck); dRough = mix(dRough, 0.40, onNeck * green); dRise *= 1.0 - onNeck; }
        #endif
        if (wing) c *= 0.62 + 0.38 * smoothstep(0.0, 0.005, nearEdge); else if (p.y > edge - 0.006 && p.z < 0.115 && onNeck < 0.5) c *= 0.72;
        if (spec) { c = speculum; dRough = 0.42; }
        return c;
      }
    ` + sh.fragmentShader.replace('#include <map_fragment>', `
      float dpx = max(length(dFdx(vRest)), length(dFdy(vRest))); vec3 dc; int kind = int(vPart + 0.5);
      if (kind == 1) { float u = clamp((vRest.z - 0.2325) / 0.076, 0.0, 1.0), nail = smoothstep(0.90, 0.93, u) * (1.0 - smoothstep(0.003, 0.005, abs(vRest.x))), hole = 1.0 - smoothstep(0.0012, 0.0024, length(vec2(vRest.z - 0.252, (abs(vRest.x) - 0.0062) * 0.8)));
        #ifdef HEN
          dc = mix(S(196., 122., 46.), S(78., 64., 48.), smoothstep(0.38, 0.58, dNoise(vRest.xz * 130.0) + 0.42 * (1.0 - abs(u - 0.42) * 2.4) - 0.30));
        #else
          dc = mix(S(176., 164., 52.), S(150., 146., 58.), dNoise(vRest.xz * 90.0));
        #endif
        dc = mix(dc, S(26., 24., 22.), max(nail, hole * step(0.15, vRestN.y))); dRough = 0.38; }
      else if (kind == 2) { vec2 q = vRest.zy - vec2(0.2085, 0.1915); float r = length(q); dc = mix(S(8., 6., 6.), S(74., 40., 22.), smoothstep(0.0026, 0.0031, r)); dRough = 0.06;
        if (lids > 0.5) { dc = S(118., 100., 82.) * (0.9 + 0.1 * sin(q.y * 4000.0)); dRough = 0.8; } }
      else if (kind == 3) { dc = S(214., 104., 34.) * (0.85 + 0.25 * dNoise(vRest.xz * 300.0)); dRough = 0.5; }
      else if (kind == 4) { dc = S(16., 17., 20.); dRough = 0.45; }
      else dc = plumage(vRest, vRestN, dpx, 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))));
      dc *= 1.0 - 0.35 * wetHead * smoothstep(0.12, 0.17, vRest.y) * smoothstep(0.12, 0.16, vRest.z);
      if (coat > 0.0 && kind == 0 && vRest.z < 0.10) { float on = smoothstep(0.55, 0.95, vRestN.y) * smoothstep(1.0 - coat, 1.15 - coat, dNoise(vRest.xz * 70.0) * 0.6 + 0.4 * dNoise(vRest.xz * 240.0)); dc = mix(dc, vec3(0.80, 0.84, 0.90), on); }
      diffuseColor.rgb = dc;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = dRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vPart < 0.5) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), tx = cross(py, normal), ty = cross(normal, px); float det = dot(px, tx); normal = normalize(max(abs(det), 1e-14) * normal - sign(det) * 0.55 * (dFdx(dRise) * tx + dFdy(dRise) * ty)); }`);
    if (hen) sh.fragmentShader = '#define HEN\n' + sh.fragmentShader;
  };
  m.customProgramCacheKey = () => 'duck-3' + hen; return m;
}
