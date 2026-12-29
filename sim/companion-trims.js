// The small made parts of the companions' clothes: pockets sewn on with their own thickness, buttons, a leather belt
// with its buckle and loops. Pockets and buttons ride on the cloth; the belt and what is on it stay at the waist.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;

// Ties spots (seen straight from the front or the back) to the four drawn points of the cloth around them.
export function binder(list, R0) {
  return (x, y, front, only) => {
    let best = 1e9, at = null;
    for (const p of list) { if (only && !only.includes(p.kind)) continue; for (let j = 0; j < p.fh; j++) for (let i = 0; i < p.fw; i++) { const k = (p.vo + j * p.fw + i) * 3; if ((R0[k + 2] > -0.005) !== front) continue; const d = (R0[k] - x) ** 2 + (R0[k + 1] - y) ** 2; if (d < best) { best = d; at = [p, j, i]; } } }
    const [p, j, i] = at, id = (r, c) => p.vo + r * p.fw + c, P = (r, c) => { const k = id(r, c) * 3; return [R0[k], R0[k + 1]]; }; let out = null, miss = 1e9;
    for (const dj of [1, -1]) for (const di of [1, -1]) { const r = j + dj, c = i + di; if (r < 0 || c < 0 || r >= p.fh || c >= p.fw) continue; const o = P(j, i), a = P(j, c), b = P(r, i), ax = a[0] - o[0], ay = a[1] - o[1], bx = b[0] - o[0], by = b[1] - o[1], D = ax * by - ay * bx; if (Math.abs(D) < 1e-10) continue;
      const qx = x - o[0], qy = y - o[1], s = (qx * by - qy * bx) / D, t = (ax * qy - ay * qx) / D, m = Math.max(0, -s, s - 1) + Math.max(0, -t, t - 1); if (m < miss) { miss = m; const S = clamp(s, 0, 1), T = clamp(t, 0, 1); out = { i: [id(j, i), id(j, c), id(r, i), id(r, c)], w: [(1 - S) * (1 - T), S * (1 - T), (1 - S) * T, S * T] }; } }
    return out;
  };
}
// Which pockets go where. shape(a, b): a from -1 to 1 across, b from 0 at the top to 1 at the bottom, gives the spot at rest.
export function pocketPlan(garment, { FEM, HIP, pit }) {
  const both = (kind, f, o) => [1, -1].map(m => ({ kind, m, shape: (a, b) => { const [x, y] = f(a * m, b); return [x * m, y]; }, ...o }));
  if (garment === 'jeans') { const w = FEM ? 0.050 : 0.054, x = FEM ? 0.076 : 0.080, top = HIP + (FEM ? 0.004 : 0.008), h = FEM ? 0.118 : 0.128; return both(20, (a, b) => [x + a * w * (1 - 0.10 * b) - 0.004 * b, top + 0.006 * a - h * b * (1 - 0.16 * a * a)], { front: false, thick: 0.0022, w: w * 2, h, nx: 8, ny: 9 }); }
  if (FEM) { const h = 0.150; return both(20, (a, b) => [0.112 + a * 0.054, HIP - 0.055 - h * b], { front: true, thick: 0.0050, w: 0.108, h, nx: 18, ny: 24, only: ['body'] }); }
  const w = 0.038, h = 0.112, y = pit + 0.052; return [...both(20, (a, b) => [0.117 + a * w, y - h * b * (1 - 0.10 * a * a)], { front: true, thick: 0.0024, w: w * 2, h, nx: 8, ny: 9, only: ['body', 'front'] }), ...both(21, (a, b) => [0.117 + a * (w + 0.002), y + 0.007 - 0.044 * b * (1 - 0.22 * a * a)], { front: true, thick: 0.0052, w: w * 2, h: 0.044, nx: 8, ny: 4, only: ['body', 'front'] })];
}
// Lays the pockets out: points tied to the cloth, how high each stands off it, and the faces. vo is where they start in the mesh.
export function layPockets(plan, tie, vo) {
  const n = plan.reduce((s, p) => s + (p.nx + 1) * (p.ny + 1) + 4 * (p.nx + p.ny), 0), G = { n, vo, I: new Int32Array(n * 4), W: new Float32Array(n * 4), up: new Float32Array(n), inner: new Int32Array(n).fill(-1), cut: new Float32Array(n * 2), kind: new Float32Array(n * 2), idx: [] }; let k = 0;
  for (const p of plan) {
    const base = k, id = (j, i) => base + j * (p.nx + 1) + i, put = (t, up, j, i, inner) => { G.I.set(t.i, k * 4); G.W.set(t.w, k * 4); G.up[k] = up; G.inner[k] = inner; const a = i / p.nx, b = j / p.ny; G.cut[k * 2] = Math.min(Math.min(a, 1 - a) * p.w, (1 - b) * p.h); G.cut[k * 2 + 1] = b * p.h; G.kind[k * 2] = p.kind + (inner >= 0 ? 0.3 : 0); G.kind[k * 2 + 1] = (a - 0.5) * p.w; return k++; }, spots = [];
    for (let j = 0; j <= p.ny; j++) for (let i = 0; i <= p.nx; i++) { const a = i / p.nx * 2 - 1, b = j / p.ny, t = tie(...p.shape(a, b), p.front, p.only); spots.push(t); put(t, p.thick * (1 + 0.55 * (1 - a * a) * Math.sin(Math.PI * Math.min(1, b * 1.05)) + 0.35 * Math.max(0, 1 - b * 6) * (1 - a * a)), j, i, -1); }
    const turn = p.front, tri = (a, b, c) => turn ? G.idx.push(a, b, c) : G.idx.push(a, c, b);
    for (let j = 0; j < p.ny; j++) for (let i = 0; i < p.nx; i++) { tri(vo + id(j, i), vo + id(j + 1, i), vo + id(j, i + 1)); tri(vo + id(j, i + 1), vo + id(j + 1, i), vo + id(j + 1, i + 1)); }
    const loop = []; for (let i = 0; i < p.nx; i++) loop.push([0, i, 1, i]); for (let j = 0; j < p.ny; j++) loop.push([j, p.nx, j, p.nx - 1]); for (let i = p.nx; i > 0; i--) loop.push([p.ny, i, p.ny - 1, i]); for (let j = p.ny; j > 0; j--) loop.push([j, 0, j, 1]);
    const rim = loop.map(([j, i, jj, ii]) => [put(spots[j * (p.nx + 1) + i], G.up[id(j, i)], j, i, id(jj, ii)), put(spots[j * (p.nx + 1) + i], -0.0008, j, i, id(jj, ii))]);
    for (let q = 0; q < rim.length; q++) { const [a, b] = rim[q], [c, d] = rim[(q + 1) % rim.length]; tri(vo + a, vo + c, vo + b); tri(vo + c, vo + d, vo + b); }
  }
  return G;
}
export function drawPockets(G, P, N, F) {
  const { n, vo, I, W, up, inner } = G;
  for (let k = 0; k < n; k++) {
    const q = k * 4, v = (vo + k) * 3; let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, fa = 0, fb = 0;
    for (let e = 0; e < 4; e++) { const j = I[q + e] * 3, w = W[q + e]; x += P[j] * w; y += P[j + 1] * w; z += P[j + 2] * w; nx += N[j] * w; ny += N[j + 1] * w; nz += N[j + 2] * w; fa += F[I[q + e] * 2] * w; fb += F[I[q + e] * 2 + 1] * w; }
    const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-9), h = up[k]; nx *= l; ny *= l; nz *= l; x += nx * h; y += ny * h; z += nz * h; P[v] = x; P[v + 1] = y; P[v + 2] = z; F[(vo + k) * 2] = fa; F[(vo + k) * 2 + 1] = fb;
    if (inner[k] >= 0) { const j = (vo + inner[k]) * 3; let ox = x - P[j], oy = y - P[j + 1], oz = z - P[j + 2]; const d = ox * nx + oy * ny + oz * nz; ox -= nx * d; oy -= ny * d; oz -= nz * d; const o = 1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) + 1e-9), t = h > 0 ? 0.6 : 0.2; nx = nx * t + ox * o; ny = ny * t + oy * o; nz = nz * t + oz * o; const s = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= s; ny *= s; nz *= s; }
    N[v] = nx; N[v + 1] = ny; N[v + 2] = nz;
  }
}

// A sewn-on button, 11 mm across: a raised rim, a dished middle and four holes with thread through them.
function buttonShape(THREE, r, metal) {
  const prof = metal ? [[0, 0.0030], [0.55, 0.0030], [0.72, 0.0024], [0.86, 0.0029], [1, 0.0018], [1, 0], [0.9, -0.0004]] : [[0, 0.0014], [0.55, 0.0014], [0.74, 0.0024], [0.90, 0.0025], [1, 0.0014], [0.97, 0.0002], [0.80, -0.0004]], n = 20, pos = [], col = [], idx = [];
  for (const [a, h] of prof) for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * 2; pos.push(Math.cos(t) * a * r, Math.sin(t) * a * r, h); const c = a < 0.1 ? 0.9 : a > 0.85 ? 1.05 : 0.92; col.push(c, c, c); }
  for (let q = 0; q < prof.length - 1; q++) for (let k = 0; k < n; k++) { const a = q * (n + 1) + k, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  if (!metal) for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const s = pos.length / 3; pos.push(x * r * 0.22, y * r * 0.22, 0.00165); col.push(0.12, 0.10, 0.09); for (let k = 0; k <= 6; k++) { const t = k / 6 * Math.PI * 2; pos.push(x * r * 0.22 + Math.cos(t) * r * 0.12, y * r * 0.22 + Math.sin(t) * r * 0.12, 0.00160); col.push(0.12, 0.10, 0.09); if (k) idx.push(s, s + k, s + k + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// spots: ties made by binder, each with an optional extra lift
export function createButtons(THREE, spots, { r = 0.0055, color = 0x4a3524, rough = 0.42, metal = 0 } = {}) {
  const m = new THREE.InstancedMesh(buttonShape(THREE, r, metal > 0.5), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, vertexColors: true }), spots.length); m.frustumCulled = false; m.receiveShadow = true; m.name = 'buttons';
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Zz = new THREE.Vector3(), at = new THREE.Vector3(), M = new THREE.Matrix4();
  m.userData.draw = (P, N) => { spots.forEach((s, k) => { at.set(0, 0, 0); Zz.set(0, 0, 0); for (let e = 0; e < 4; e++) { const j = s.i[e] * 3, w = s.w[e]; at.x += P[j] * w; at.y += P[j + 1] * w; at.z += P[j + 2] * w; Zz.x += N[j] * w; Zz.y += N[j + 1] * w; Zz.z += N[j + 2] * w; } Zz.normalize(); const a = s.i[0] * 3, b = s.i[2] * 3; Y.set(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]).addScaledVector(Zz, -Y.dot(Zz)); X.crossVectors(Y, Zz).normalize(); Y.crossVectors(Zz, X); at.addScaledVector(Zz, s.up ?? 0.0008); M.makeBasis(X, Y, Zz).setPosition(at); m.setMatrixAt(k, M); }); m.instanceMatrix.needsUpdate = true; };
  return m;
}
export function pinnedButtons(THREE, spots, o) { const m = createButtons(THREE, spots, o), X = new THREE.Vector3(1, 0, 0), M = new THREE.Matrix4(); spots.forEach((s, k) => { const Zz = new THREE.Vector3(...s.n), x = X.clone().addScaledVector(Zz, -Zz.x).normalize(), y = new THREE.Vector3().crossVectors(Zz, x); m.setMatrixAt(k, M.makeBasis(x, y, Zz).setPosition(...s.p)); }); m.instanceMatrix.needsUpdate = true; m.matrixAutoUpdate = false; return m; }

// The belt: leather bent round the waist (ring(t) gives [x, z] of the waistband there, t from the front round to the left),
// a buckle with its prong and a keeper, the free end lying along it, and five denim loops.
export function createBelt(THREE, { ring, y, high, leather, edge, brass, denim, jeansButton }) {
  const g = new THREE.Group(), N = 120, T = 0.0036, H = high / 2, all = [], mesh = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false; all.push(m); g.add(m); return m; };
  const spot = (t, off, h) => { const [x, z] = ring(t), [x1, z1] = ring(t + 0.02), [x0, z0] = ring(t - 0.02), tx = x1 - x0, tz = z1 - z0, l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l, s = nx * x + nz * (z + 0.008) < 0 ? -1 : 1; return { p: [x + nx * s * off, y + h, z + nz * s * off], n: [nx * s, 0, nz * s] }; };
  const strip = (from, to, n, inner, hh, taper) => { const prof = [[-1, 0, -1, 0.2], [-0.97, 0.75, -0.8, 0.6], [-0.86, 1, -0.15, 1], [0, 1.06, 0, 1], [0.86, 1, 0.15, 1], [0.97, 0.75, 0.8, 0.6], [1, 0, 1, 0.2]], pos = [], nor = [], uv = [], idx = [];
    for (let k = 0; k <= n; k++) { const t = lerp(from, to, k / n), f = taper ? Math.min(1, Math.sqrt(Math.max(0, (n - k) / n * taper))) : 1; for (const [h, o, nh, no] of prof) { const s = spot(t, inner + T * o, h * hh * f), l = Math.hypot(nh, no); pos.push(...s.p); nor.push(s.n[0] * no / l, nh / l, s.n[2] * no / l); uv.push(t * 0.15, h * hh); } if (k < n) for (let q = 0; q < prof.length - 1; q++) { const a = k * prof.length + q, b = a + prof.length; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); e.setIndex(idx); return e; };
  const hide = new THREE.MeshPhysicalMaterial({ color: leather, roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.5, side: THREE.DoubleSide }); hide.customProgramCacheKey = () => 'companion-belt';
  hide.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 vHide;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHide = uv;'); s.vertexShader = '#define USE_UV\n' + s.vertexShader;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vHide; float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float hn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float g = hn(vHide * 900.0), b = hn(vHide * vec2(40.0, 160.0)), e = ${H.toFixed(4)} - abs(vHide.y); diffuseColor.rgb *= (0.82 + 0.22 * g) * (0.80 + 0.36 * b); diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 0.0035, e)); float w = max(fwidth(vHide.y), 0.0003); float st = (1.0 - smoothstep(0.0004, 0.0004 + w, abs(e - 0.0042))) * step(0.3, fract(vHide.x / 0.0042)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.28, 0.15), 0.55 * st); }`); };
  mesh(strip(0, Math.PI * 2, N, 0.0010, H), hide, 'belt'); mesh(strip(0.10, 0.62, 26, 0.0010 + T * 1.1, H * 0.98, 7), hide, 'belt end');
  const metal = new THREE.MeshStandardMaterial({ color: brass, roughness: 0.30, metalness: 0.95 }), rod = (pts, r, closed) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'catmullrom', 0.12); return new THREE.TubeGeometry(c, pts.length * 5, r, 8, closed); };
  const bt = 0.02, bw = H * 1.02, bh = H * 1.22, box = []; for (const [a, h] of [[-1, 0.6], [-1, 0], [-1, -0.6], [-0.85, -1], [0, -1], [0.85, -1], [1, -0.6], [1, 0], [1, 0.6], [0.85, 1], [0, 1], [-0.85, 1]]) box.push(spot(bt + a * bw / 0.115, 0.0085, h * bh).p); mesh(rod(box, 0.0021, true), metal, 'buckle');
  mesh(rod([spot(bt - bw / 0.115, 0.0095, 0).p, spot(bt, 0.0112, 0).p, spot(bt + bw / 0.115, 0.0118, 0).p], 0.0016, false), metal, 'prong');
  const wrap = (t, half, off) => { const l = []; for (const [a, h] of [[-1, -1.12], [-1, 1.12], [1, 1.12], [1, -1.12]]) l.push([a, h]); const pos = [], idx = [], nor = []; const P = (a, h, o) => spot(t + a * half / 0.13, o, h * H).p; const rows = [[-1.32, 0.0010], [-1.26, off * 0.8], [-1.05, off], [0, off * 1.04], [1.05, off], [1.26, off * 0.8], [1.32, 0.0010]]; for (const [h, o] of rows) for (const [a, d] of [[-1, 0.0014], [-0.82, 0], [0.82, 0], [1, 0.0014]]) pos.push(...P(a, h, o - d)); for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < 3; c++) { const a = r * 4 + c, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); e.setIndex(idx); e.computeVertexNormals(); return e; };
  const cloth = new THREE.MeshStandardMaterial({ color: denim, roughness: 0.9, side: THREE.DoubleSide }); for (const t of [0.72, -0.72, 2.05, -2.05, Math.PI]) mesh(wrap(t, 0.0055, 0.0066), cloth, 'belt loop'); mesh(wrap(0.40, 0.0045, 0.0098), hide, 'keeper');
  return { group: g, place: M => { for (const m of all) { m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; } }, dispose: () => { for (const m of all) { m.geometry.dispose(); m.material.dispose(); } } };
}
