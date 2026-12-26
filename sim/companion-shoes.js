// Shoes for the companions: brown lace-up work boots for him, slim laced ankle boots with a low heel for her.
// Each pair is one mesh built here from curves: a last (the solid shape a shoe is made on), and on it the vamp, tongue,
// quarters, toe cap, heel strip, eyelets, laces, collar, lining, welt, sole and heel, each with its own thickness.
// Sizes are metres in the left shoe's own space: x out to the side, y up from the floor, z forward from the ankle joint.
// The right shoe is the same thing mirrored. Three bones move a shoe: the shin (top of the shaft), the ankle (the rest)
// and a hinge under the ball of the foot (the front), so the sole keeps its thickness where it bends.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LEATHER = 0, LINING = 2, TONGUE = 3, RUBBER = 4, WELT = 5, LACE = 6, METAL = 7, SOCK = 8, STACK = 9, ZIP = 10;

// a smooth curve through rows of [x, a, b, ...]
function table(rows) {
  const n = rows.length, m = rows[0].length - 1, T = [];
  for (let c = 1; c <= m; c++) T.push(rows.map((r, i) => i === 0 || i === n - 1 ? (i ? (rows[n - 1][c] - rows[n - 2][c]) / (rows[n - 1][0] - rows[n - 2][0]) : (rows[1][c] - rows[0][c]) / (rows[1][0] - rows[0][0]))
    : (rows[i + 1][c] - rows[i - 1][c]) / (rows[i + 1][0] - rows[i - 1][0])));
  return (x, c = 0) => {
    let i = 0; while (i < n - 2 && x > rows[i + 1][0]) i++;
    const A = rows[i], B = rows[i + 1], h = B[0] - A[0], t = clamp((x - A[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * A[c + 1] + (t3 - 2 * t2 + t) * h * T[c][i] + (3 * t2 - 2 * t3) * B[c + 1] + (t3 - t2) * h * T[c][i + 1];
  };
}

const HIS = {
  lift: 0.028, collar: 0.178, collarBack: 0.171, hinge: 0.112, heelEdge: -0.071,
  // front half, by z: inner side, outer side, top of the leather
  fore: [[-0.02, -0.030, 0.036, 0.112], [0.01, -0.0285, 0.038, 0.116], [0.04, -0.030, 0.043, 0.113], [0.07, -0.0355, 0.0490, 0.1005], [0.10, -0.0415, 0.0520, 0.0870], [0.125, -0.0445, 0.0510, 0.0775], [0.15, -0.0445, 0.0460, 0.0725], [0.17, -0.0420, 0.0410, 0.0705], [0.20, -0.040, 0.038, 0.0690]],
  round: [[-0.02, 2.1], [0.06, 2.1], [0.13, 2.45], [0.2, 2.6]], toeFrom: 0.142, toeTip: 0.1955,
  // back half and shaft, by y: middle, half width, back, front
  rear: [[0.020, 0.0030, 0.0340, -0.0705, 0.050], [0.045, 0.0030, 0.0372, -0.0765, 0.052], [0.065, 0.0030, 0.0388, -0.0765, 0.053], [0.090, 0.0020, 0.0412, -0.0710, 0.055], [0.115, 0.0000, 0.0430, -0.0630, 0.057], [0.140, -0.0005, 0.0437, -0.0570, 0.0575], [0.165, -0.0010, 0.0445, -0.0540, 0.0570], [0.205, -0.0015, 0.0455, -0.0535, 0.0565]],
  // where the leather meets the sole, and the underside of the sole, by z
  feather: [[-0.09, 0.0305], [-0.02, 0.0295], [0.03, 0.0255], [0.07, 0.0215], [0.10, 0.0200], [0.13, 0.0208], [0.16, 0.0235], [0.21, 0.0305]],
  under: [[-0.09, 0.0180], [0.005, 0.0172], [0.030, 0.0145], [0.050, 0.0080], [0.062, 0.0050], [0.09, 0.0048], [0.128, 0.0048], [0.16, 0.0074], [0.21, 0.0145]],
  welt: 0.0056, side: 0.0052, heelFront: -0.006, heelIn: 0.0006, lugs: 0.0048, cap: 0.143, counter: true, pad: 1, throat: 0.092, gap: [0.0095, 0.0125], t: 0.0018, eyelets: 5, eyeTop: 0.151, laceR: 0.0017,
};
const HERS = {
  lift: 0.035, collar: 0.177, collarBack: 0.170, hinge: 0.108, heelEdge: -0.064,
  fore: [[-0.02, -0.027, 0.032, 0.110], [0.01, -0.0255, 0.0335, 0.113], [0.04, -0.027, 0.0385, 0.106], [0.07, -0.0325, 0.0445, 0.0885], [0.10, -0.0385, 0.0470, 0.0715], [0.125, -0.0405, 0.0445, 0.0615], [0.15, -0.0385, 0.0375, 0.0555], [0.17, -0.035, 0.031, 0.0530], [0.20, -0.033, 0.028, 0.0515]],
  round: [[-0.02, 2.05], [0.06, 2.05], [0.13, 2.25], [0.2, 2.3]], toeFrom: 0.132, toeTip: 0.194,
  rear: [[0.020, 0.0025, 0.0295, -0.0655, 0.045], [0.045, 0.0025, 0.0318, -0.0690, 0.047], [0.065, 0.0025, 0.0338, -0.0700, 0.048], [0.090, 0.0018, 0.0362, -0.0655, 0.050], [0.115, 0.0000, 0.0380, -0.0575, 0.051], [0.140, -0.0005, 0.0385, -0.0510, 0.0515], [0.165, -0.0010, 0.0393, -0.0485, 0.0510], [0.205, -0.0015, 0.0405, -0.0480, 0.0510]],
  feather: [[-0.09, 0.0385], [-0.03, 0.0365], [0.00, 0.0335], [0.03, 0.0260], [0.06, 0.0170], [0.085, 0.0120], [0.11, 0.0102], [0.14, 0.0108], [0.17, 0.0140], [0.21, 0.0195]],
  under: [[-0.09, 0.0320], [-0.03, 0.0300], [0.00, 0.0270], [0.03, 0.0195], [0.06, 0.0100], [0.080, 0.0035], [0.095, 0.0004], [0.125, 0.0004], [0.15, 0.0022], [0.18, 0.0065], [0.21, 0.0120]],
  welt: 0.0032, side: 0.0027, heelFront: -0.022, heelIn: 0.0018, lugs: 0, cap: 0, counter: true, pad: 0.55, throat: 0.082, gap: [0.0075, 0.0100], t: 0.0014, eyelets: 6, eyeTop: 0.152, laceR: 0.00125, zip: true,
};

// how far the front of the shoe has gone over to the hinge (0 to 1), and the shaft to the shin
const toeShare = (P, x, y, z) => { const zh = P.hinge - 0.16 * (x - 0.005); return sstep(zh - 0.030 - 0.22 * y, zh + 0.014 + 0.10 * y, z); };
const shinShare = (P, hA, y) => 0.94 * sstep(hA - 0.016, hA + 0.058, y);

export function createShoes(THREE, { AN, FEM, shin, bones, bindInv, snow, leather }) {
  const P = FEM ? HERS : HIS, hA = AN.y + P.lift, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const fore = table(P.fore), rear = table(P.rear), round = table(P.round), feather = table(P.feather), under = table(P.under);

  // ---- the last
  const norm = (a, b, c, p) => Math.pow(Math.pow(Math.abs(a), p) + Math.pow(Math.abs(b), p) + Math.pow(c, p), 1 / p);
  function last(x, y, z) {
    const zc = clamp(z, -0.02, 0.2), a = fore(zc, 0), b = fore(zc, 1), top = fore(zc, 2), f = feather(clamp(z, -0.09, 0.21)), wide = f + 0.34 * (top - f), p = round(zc);
    const end = z > P.toeFrom ? (z - P.toeFrom) / (P.toeTip - P.toeFrom) : z < 0 ? -z / 0.045 : 0;
    const d1 = (norm((x - (a + b) / 2) / ((b - a) / 2), (y - wide) / (y > wide ? top - wide : 0.075), end, p) - 1) * 0.042;
    const yc = clamp(y, 0.02, 0.205), bk = rear(yc, 2), fr = rear(yc, 3);
    const d2 = (norm((x - rear(yc, 0)) / rear(yc, 1), (z - (bk + fr) / 2) / ((fr - bk) / 2), 0, 2.15) - 1) * 0.045;
    const k = 0.030, h = Math.max(k - Math.abs(d1 - d2), 0) / k;
    return Math.min(d1, d2) - h * h * k * 0.25;
  }
  // from a point inside, along a direction, out to the leather
  function out(o, d, f, near = 0) {
    let lo = Math.max(0.001, near - 0.006), hi = lo; if (near && f(o, d, lo) > 0) lo = 0.001;
    for (hi = lo + 0.004; f(o, d, hi) < 0 && hi < 0.3; hi += 0.004) lo = hi;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (f(o, d, m) < 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  // the line where the leather meets the sole, once round from the middle of the toe, by the outer side, and back
  const flat = (o, d, r) => { const z = o[1] + d[1] * r; return last(o[0] + d[0] * r, feather(clamp(z, -0.09, 0.21)), z); };
  const A0 = P.toeFrom, B0 = -0.034, mid = z => (fore(clamp(z, -0.02, 0.2), 0) + fore(clamp(z, -0.02, 0.2), 1)) / 2;
  const raw = [];
  { const add = (z, a) => { const o = [mid(z), z], d = [Math.sin(a), Math.cos(a)], r = out(o, d, flat); raw.push([o[0] + d[0] * r, o[1] + d[1] * r]); };
    for (let i = 0; i <= 24; i++) add(A0, Math.PI / 2 * i / 24);
    for (let i = 1; i < 40; i++) add(mix(A0, B0, i / 40), Math.PI / 2);
    for (let i = 0; i <= 48; i++) add(B0, Math.PI / 2 + Math.PI * i / 48);
    for (let i = 1; i < 40; i++) add(mix(B0, A0, i / 40), -Math.PI / 2);
    for (let i = 0; i < 24; i++) add(A0, -Math.PI / 2 + Math.PI / 2 * i / 24); }
  const cum = [0]; for (let i = 1; i <= raw.length; i++) { const a = raw[i - 1], b = raw[i % raw.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[raw.length], heelAt = (() => { let k = 0; for (let i = 0; i < raw.length; i++) if (raw[i][1] < raw[k][1]) k = i; return cum[k]; })();
  function plan(s) { s = ((s % L) + L) % L; let lo = 0, hi = raw.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const t = (s - cum[lo]) / (cum[hi] - cum[lo]), a = raw[lo], b = raw[hi % raw.length]; return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; }
  // the outward direction of that line, a little smoothed
  function planOut(s) { const a = plan(s - 0.004), b = plan(s + 0.004), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }
  const sideOf = z => { let best = 0, d = 1; for (let i = 0; i <= 400; i++) { const s = heelAt * i / 400, e = Math.abs(plan(s)[1] - z); if (e < d) { d = e; best = s; } } return best; };
  const innerOf = z => { let best = 0, d = 1; for (let i = 0; i <= 400; i++) { const s = L - (L - heelAt) * i / 400, e = Math.abs(plan(s)[1] - z); if (e < d) { d = e; best = s; } } return best; };

  // ---- the leather's surface as a grid: s round the shoe, v from the sole (0) to above the collar (1)
  const NS = 128, NV = 48, G = new Float32Array(NS * (NV + 1) * 3), END = 0.200;
  const turn = table([[0, 0], [0.05, 0.31], [0.2, 0.62], [0.4, 1.05], [0.6, 1.5], [0.75, 1.95], [0.9, 2.7], [1, Math.PI]]);
  const inside = table([[-0.08, -0.004, 0.085], [0, 0.000, 0.080], [0.05, 0.024, 0.060], [0.1, 0.042, 0.045], [0.2, 0.050, 0.040]]);
  { const ray = (o, d, r) => last(o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r), topMid = (rear(END, 2) + rear(END, 3)) / 2;
    for (let i = 0; i < NS; i++) {
      const s = L * i / NS, [ox, oz] = plan(s), sg = s <= heelAt ? 1 : -1, q = sg > 0 ? s / heelAt : (L - s) / (L - heelAt), a = sg * turn(q);
      const I = [mid(clamp(oz, 0, 0.1)) * 0.6, inside(oz, 1), inside(oz, 0)], O = [ox, feather(oz), oz];
      const e = [rear(END, 0), topMid], ed = [Math.sin(a), Math.cos(a)], er = out(e, ed, (o, d, r) => last(o[0] + d[0] * r, END, o[1] + d[1] * r)), C = [e[0] + ed[0] * er, END, e[1] + ed[1] * er];
      const unit = p => { const d = [p[0] - I[0], p[1] - I[1], p[2] - I[2]], l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l, l]; }, dO = unit(O), dC = unit(C);
      const w = Math.acos(clamp(dO[0] * dC[0] + dO[1] * dC[1] + dO[2] * dC[2], -1, 1)), sw = Math.sin(w), pts = [], M = 56; let near = dO[3];
      for (let j = 0; j <= M; j++) { const t = j / M, ka = Math.sin((1 - t) * w) / sw, kb = Math.sin(t * w) / sw, d = [dO[0] * ka + dC[0] * kb, dO[1] * ka + dC[1] * kb, dO[2] * ka + dC[2] * kb];
        near = out(I, d, ray, near); pts.push([I[0] + d[0] * near, I[1] + d[1] * near, I[2] + d[2] * near]); }
      const len = [0]; for (let j = 1; j <= M; j++) len.push(len[j - 1] + Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]));
      for (let j = 0, k = 0; j <= NV; j++) { const want = len[M] * j / NV; while (k < M - 1 && len[k + 1] < want) k++; const t = clamp((want - len[k]) / (len[k + 1] - len[k] || 1), 0, 1); for (let c = 0; c < 3; c++) G[(i * (NV + 1) + j) * 3 + c] = mix(pts[k][c], pts[k + 1][c], t); }
    } }
  const cr = (t, w) => { const t2 = t * t, t3 = t2 * t; w[0] = 0.5 * (-t + 2 * t2 - t3); w[1] = 0.5 * (2 - 5 * t2 + 3 * t3); w[2] = 0.5 * (t + 4 * t2 - 3 * t3); w[3] = 0.5 * (t3 - t2); }, wi = [0, 0, 0, 0], wj = [0, 0, 0, 0];
  function at(s, v, o = [0, 0, 0]) {
    const fi = (((s % L) + L) % L) / L * NS, fj = clamp(v, 0, 1) * NV, i = Math.floor(fi), j = Math.min(NV - 1, Math.floor(fj)); cr(fi - i, wi); cr(fj - j, wj); o[0] = o[1] = o[2] = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const w = wi[a] * wj[b], k = (((i + a - 1 + NS) % NS) * (NV + 1) + clamp(j + b - 1, 0, NV)) * 3; o[0] += w * G[k]; o[1] += w * G[k + 1]; o[2] += w * G[k + 2]; }
    return o;
  }
  const _a = [0, 0, 0], _b = [0, 0, 0], _c = [0, 0, 0], _d = [0, 0, 0];
  function face(s, v) { at(s - 0.002, v, _a); at(s + 0.002, v, _b); at(s, Math.max(0, v - 0.012), _c); at(s, Math.min(1, v + 0.012), _d);
    const ux = _b[0] - _a[0], uy = _b[1] - _a[1], uz = _b[2] - _a[2], vx = _d[0] - _c[0], vy = _d[1] - _c[1], vz = _d[2] - _c[2], n = [vy * uz - vz * uy, vz * ux - vx * uz, vx * uy - vy * ux], l = Math.hypot(...n) || 1; return [-n[0] / l, -n[1] / l, -n[2] / l]; }
  const spot = (s, v, off = 0) => { const p = at(s, v), n = face(s, v); return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off]; };
  // the height on one line round the shoe where something is true, looked for from the top or from the sole
  const vAt = (s, test, lo = 0, hi = 1) => { for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (test(at(s, m))) hi = m; else lo = m; } return (lo + hi) / 2; };
  const backness = s => { const d = Math.abs((((s % L) + L) % L) - heelAt); return 1 - sstep(0.02, 0.13, d); };
  const collarY = s => mix(P.collar, P.collarBack, backness(s)), vY = (s, y) => vAt(s, p => p[1] > y, 0.15, 1);
  // a place this far to the side of the centre line, measured on the leather
  function across(v, dist) { const sg = Math.sign(dist) || 1; let s = 0, left = Math.abs(dist), p = at(0, v).slice(); while (left > 0 && Math.abs(s) < L * 0.45) { const q = at(s + sg * 0.002, v).slice(), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d >= left) return s + sg * 0.002 * left / d; left -= d; s += sg * 0.002; p = q; } return s; }

  // ---- collecting the mesh
  const pos = [], nor = [], look = [], tri = [];
  // a grid of points; at(i, j) gives [x, y, z]. edges are lines in space: each point learns how far it is from the nearest and where along it.
  function sheet(nu, nv, f, part, { edges = [], wrap = false, shade = null, sd = null, up = null } = {}) {
    const base = pos.length / 3, w = nu + (wrap ? 0 : 1), q = [], N = new Float32Array(w * (nv + 1) * 3), T = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i < w; i++) q.push(f(i / nu, j / nv, i, j));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * w + i, b = j * w + (i + 1) % w, c = a + w, d = b + w; T.push(a, b, c, b, d, c); }
    let flip = 0;
    for (let t = 0; t < T.length; t += 3) { const [a, b, c] = [q[T[t]], q[T[t + 1]], q[T[t + 2]]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const i = T[t + k] * 3; N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; }
      if (up) { const m = up(a); flip += nx * m[0] + ny * m[1] + nz * m[2]; } }
    const sg = flip < 0 ? -1 : 1;
    for (let i = 0; i < q.length; i++) { const p = q[i], l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; pos.push(p[0], p[1], p[2]); nor.push(sg * N[i * 3] / l, sg * N[i * 3 + 1] / l, sg * N[i * 3 + 2] / l);
      let s = 0, d = 0.05;
      if (sd) [s, d] = sd((i % w) / nu, Math.floor(i / w) / nv, p);
      else for (const e of edges) { let run = 0; for (let k = 1; k < e.length; k++) { const a = e[k - 1], b = e[k], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l2 = x * x + y * y + z * z, t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y + (p[2] - a[2]) * z) / (l2 || 1), 0, 1), dd = Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t, p[2] - a[2] - z * t); if (dd < d) { d = dd; s = run + t * Math.sqrt(l2); } run += Math.sqrt(l2); } }
      look.push(part, s, d, shade ? shade((i % w) / nu, Math.floor(i / w) / nv, p) : 1); }
    for (let t = 0; t < T.length; t += 3) sg > 0 ? tri.push(base + T[t], base + T[t + 1], base + T[t + 2]) : tri.push(base + T[t], base + T[t + 2], base + T[t + 1]);
  }
  const outward = p => p[1] > 0.10 ? [p[0], 0, p[2] - 0.0] : [p[0], p[1] - 0.045, p[2] > 0.05 ? (p[2] - 0.10) * 0.6 : p[2] + 0.01];
  // the edge of a piece of leather is cut and rounded: steps in from the edge, and how thick it is there
  const EDGE = [[0, -0.0006], [0.00005, 0.35], [0.0004, 0.82], [0.0012, 1]];

  // ---- where the pieces end
  const vT = vAt(0, p => p[2] < P.throat, 0.1, 0.8), gapAt = v => mix(P.gap[0], P.gap[1], sstep(vT, 1, v));
  const lowL = sideOf(0.050), lowM = innerOf(0.046) - L;
  // the front edge of a quarter: down the lacing gap, round at the throat, then back and down to the sole
  const NE = 40, edgeL = [], edgeM = [];
  for (let k = 0; k <= NE; k++) { const v = k / NE, g = gapAt(v); for (const [E, low, sg] of [[edgeL, lowL, 1], [edgeM, lowM, -1]]) { const x = clamp(v / (vT + 0.028), 0, 1), top = across(v, sg * g); E.push(x >= 1 ? top : mix(low, top, 1 - Math.pow(1 - Math.pow(x, 1.25), 0.50))); } }
  const edge = (E, v) => { const f = clamp(v, 0, 1) * NE, i = Math.min(NE - 1, Math.floor(f)); return mix(E[i], E[i + 1], f - i); };
  const line = (E, off, a = 0, b = 1, n = 60) => Array.from({ length: n + 1 }, (_, k) => { const v = mix(a, b, k / n); return spot(edge(E, v), v, off); });

  const t = P.t, vC = s => vY(s, collarY(s));
  // vamp: the front, running back under the quarters
  sheet(56, 30, (a, b) => { const v = b * (vT + 0.10), l = edge(edgeM, v) - 0.012, r = edge(edgeL, v) + 0.012; return spot(mix(l, r, a), v, 0); }, LEATHER, { up: outward,
    shade: (a, b, p) => { const v = b * (vT + 0.10), x = Math.min(mix(edge(edgeM, v) - 0.012, edge(edgeL, v) + 0.012, a) - edge(edgeM, v), edge(edgeL, v) - mix(edge(edgeM, v) - 0.012, edge(edgeL, v) + 0.012, a)); return mix(0.35, 1, sstep(-0.001, 0.006, x)) * mix(0.55, 1, sstep(0, 0.05, b)) * mix(1, 0.6, sstep(vT, vT + 0.04, v)); } });
  // quarters: both sides and round the heel in one piece
  { const N = 92, cols = []; for (let i = 0; i <= N; i++) cols.push(i / N);
    const top = s => vC(s) - 0.012, eL = line(edgeL, t, 0, 0.96), eM = line(edgeM, t, 0, 0.96);
    sheet(N + 6, 34, (a, b, i, j) => {
      const inn = i < 4 ? EDGE[i] : i > N + 2 ? EDGE[N + 6 - i] : null, c = inn ? 0 : (i - 3) / N;
      let v = b * 0.9, l, r; for (let k = 0; k < 2; k++) { l = edge(edgeL, v); r = edge(edgeM, v) + L; const s = i < 4 ? l : i > N + 2 ? r : mix(l, r, c); v = b * top(s); }
      l = edge(edgeL, v) + 0.0012; r = edge(edgeM, v) + L - 0.0012;
      const e = 0.5 - 0.5 * Math.cos(Math.PI * c), s = i < 4 ? l - 0.0012 + inn[0] : i > N + 2 ? r + 0.0012 - inn[0] : mix(l, r, mix(c, e, 0.45));
      return spot(s, v, t * (inn ? inn[1] : 1));
    }, LEATHER, { edges: [eL, eM], up: outward, shade: (a, b) => mix(0.55, 1, sstep(0, 0.05, b)) }); }
  // toe cap
  if (P.cap) {
    const zc = x => P.cap - 9 * (x - 0.002) ** 2, lim = (sg) => { let s = 0; while (Math.abs(s) < 0.12) { const p = plan(s); if (p[1] < zc(p[0])) break; s += sg * 0.001; } return s; }, sL = lim(1), sM = lim(-1), end = s => vAt(s, p => p[2] < zc(p[0]), 0, vT);
    const e = Array.from({ length: 61 }, (_, k) => { const s = mix(sM, sL, k / 60); return spot(s, end(s), t); });
    sheet(44, 21, (a, b, i, j) => { const s = mix(sM, sL, mix(a, 0.5 - 0.5 * Math.cos(Math.PI * a), 0.6)), ve = end(s), len = 0.20, inn = j > 17 ? EDGE[21 - j] : null, v = inn ? Math.max(0, ve - inn[0] / len) : (j / 17) * Math.max(0, ve - 0.0012 / len); return spot(s, v, t * (inn ? inn[1] : 1)); },
      LEATHER, { edges: [e], up: outward, shade: (a, b) => mix(0.55, 1, sstep(0, 0.10, b)) });
  }
  // heel counter and the strip up the back seam
  { const half = table([[0, 0.060], [0.035, 0.060], [0.052, 0.052], [0.068, 0.030], [0.082, 0.0135], [0.1, 0.0095], [0.2, 0.0095]]), base = feather(-0.07), top = vC(heelAt) - 0.01, yv = v => at(heelAt, v)[1] - base;
    const e = sg => Array.from({ length: 61 }, (_, k) => { const v = top * k / 60; return spot(heelAt + sg * half(yv(v)), v, t * 1.8); });
    sheet(26, 40, (a, b, i) => { const v = b * top, h = half(yv(v)), n = 26, inn = i < 4 ? EDGE[i] : i > n - 4 ? EDGE[n - i] : null, x = inn ? (i < 4 ? -1 : 1) * (h - inn[0]) : mix(-1, 1, (i - 3) / (n - 6)) * (h - 0.0012); return spot(heelAt + x, v, t + (P.counter ? t * 0.85 : t * 0.7) * (inn ? inn[1] : 1)); }, LEATHER, { edges: [e(1), e(-1)], up: outward, shade: (a, b) => mix(0.55, 1, sstep(0, 0.05, b)) });
    // pull tab: a strap that stands up in a loop from the back seam
    const y0 = P.collarBack, loop = [], w = 0.0075, add = (y, z) => loop.push([y, z]); const bk = y => at(heelAt, vY(heelAt, y))[2];
    add(y0 - 0.026, bk(y0 - 0.026) - t * 2.2); add(y0 - 0.014, bk(y0 - 0.014) - t * 2.9 - 0.002 * P.pad); add(y0 - 0.002, bk(y0) - t * 2.9 - 0.0035 * P.pad); add(y0 + 0.008, bk(y0) - t * 2.4 - 0.002); add(y0 + 0.0135, bk(y0) + 0.0005); add(y0 + 0.0125, bk(y0) + 0.0055); add(y0 + 0.004, bk(y0) + 0.0085); add(y0 - 0.010, bk(y0) + 0.0108);
    const cv = u => { const f = u * (loop.length - 1), i = Math.min(loop.length - 2, Math.floor(f)), w4 = [0, 0, 0, 0]; cr(f - i, w4); let y = 0, z = 0; for (let k = 0; k < 4; k++) { const q = loop[clamp(i + k - 1, 0, loop.length - 1)]; y += w4[k] * q[0]; z += w4[k] * q[1]; } return [y, z]; };
    const R = [[-1, 0.8], [-1, -0.8], [-0.5, -1], [0, -1], [0.5, -1], [1, -0.8], [1, 0.8], [0, 1]], th = 0.0009;
    sheet(8, 30, (a, b, i) => { const [y, z] = cv(b), [y1, z1] = cv(Math.min(1, b + 0.01)), [y2, z2] = cv(Math.max(0, b - 0.01)), l = Math.hypot(y1 - y2, z1 - z2) || 1, ny = -(z1 - z2) / l, nz = (y1 - y2) / l, r = R[i % 8]; return [at(heelAt, 0.8)[0] + r[0] * w, y - ny * r[1] * th * -1, z - nz * r[1] * th * -1]; }, LEATHER, { wrap: true, up: p => [p[0], 0, 0], sd: (a, b) => [b * 0.06, (1 - Math.abs(R[Math.round(a * 8) % 8][0])) * w * 0.9 + 0.0002], shade: () => 0.9 });
  }
  // tongue: soft, a little below the edges it is laced under, folded over at its top
  { const v0 = vT - 0.045, top = P.collar + 0.0065, w = v => mix(P.gap[0] + 0.011, 0.027, sstep(vT, 0.95, v)), thick = 0.0050 * (0.5 + 0.5 * P.pad);
    const vEnd = vY(0, top);
    sheet(18, 40, (a, b) => { const x = 2 * a - 1, k = b < 0.72 ? 0 : (b - 0.72) / 0.28, v = b < 0.62 ? mix(v0, vEnd, b / 0.62) : b < 0.72 ? vEnd : mix(vEnd, vEnd - 0.22, k), curl = b < 0.62 ? 0 : b < 0.72 ? (b - 0.62) / 0.10 : 1;
      const vv = v - 0.020 * x * x * sstep(0.75, 1, v / vEnd) + (b >= 0.62 && b < 0.72 ? 0.018 * Math.sin(Math.PI * curl) : 0), puff = 0.0012 * P.pad * (1 - x * x) * sstep(vT, vT + 0.1, v);
      return spot(across(vv, x * w(vv)), vv, -0.0007 - 0.0075 * (1 - sstep(vT - 0.022, vT + 0.016, vv)) + puff - (thick + puff) * (0.5 - 0.5 * Math.cos(Math.PI * curl))); },
      TONGUE, { up: p => b2(p), shade: (a, b) => { const v = mix(v0, vEnd, Math.min(1, b / 0.62)), d = gapAt(v) - Math.abs(2 * a - 1) * w(v); return b > 0.70 ? 0.6 : mix(0.30, 1, sstep(-0.0015, 0.0045, d)) * mix(0.5, 1, sstep(vT, vT + 0.05, v)); } });
    function b2(p) { return [0, 0.6, 0.8]; } }
  // padded collar: rolls over the top edge and down inside to the lining
  { const prof = [[t + 0.0003, -0.0245], [t + 0.0013, -0.0225], [t + 0.0030, -0.0185], [t + 0.0037, -0.0125], [t + 0.0031, -0.0055], [t + 0.0012, -0.0008], [-0.0020, 0.0008], [-0.0055, -0.0016], [-0.0080, -0.0070], [-0.0090, -0.0140], [-0.0082, -0.0230], [-0.0060, -0.0340]];
    const v1 = 0.9, l = edge(edgeL, v1) + 0.0016, r = edge(edgeM, v1) + L - 0.0016;
    sheet(80, prof.length - 1, (a, b, i, j) => { const end = Math.min(a, 1 - a) * 80, k = Math.sqrt(clamp(end / 4, 0, 1)), s = mix(l, r, a), [o, y] = prof[j], base = -0.0005, off = mix(base + (o - base) * 0.35, base + (o - base) * (o < 0 ? mix(0.75, 1, P.pad) : mix(0.45, 1, P.pad)), k); return spot(s, vY(s, collarY(s) + y * (0.8 + 0.2 * k)), off); }, LEATHER, { up: p => outward(p),
      sd: (a, b, p) => [a * 0.27, Math.abs(b * (prof.length - 1) - 0.4) * 0.0032], shade: (a, b) => b > 0.55 ? mix(1, 0.35, sstep(0.55, 1, b)) : b < 0.08 ? 0.6 : 1 }); }
  // lining, facing in, and the insole
  sheet(48, 14, (a, b) => { const s = a * L; return spot(s, b * (vC(s) - 0.10), mix(-0.0035, -0.0062, b)); }, LINING, { wrap: true, up: p => { const o = outward(p); return [-o[0], -o[1], -o[2]]; }, sd: (a, b) => [a * L, b * 0.13], shade: (a, b) => mix(0.35, 0.7, b) });
  sheet(48, 3, (a, b) => { const [x, z] = plan(a * L), [nx, nz] = planOut(a * L), q = clamp(z, B0, A0), X = x - nx * 0.003, Z = z - nz * 0.003; return [mix(X, mid(q), b), feather(z) + 0.0018 + 0.001 * (1 - b), mix(Z, q, b)]; }, LINING, { wrap: true, up: () => [0, 1, 0], shade: () => 0.5 });

  // ---- sole
  const M = 132, S = i => L * i / M, ring = (o, y) => (i) => { const s = S(i), [x, z] = plan(s), [nx, nz] = planOut(s), d = typeof o === 'function' ? o(z) : o; return [x + nx * d, y(z), z + nz * d]; };
  const band = (rows, part, shade = 1) => sheet(M, rows.length - 1, (a, b, i, j) => rows[j](i % M), part, { wrap: true, up: outwardFlat, sd: (a, b) => [a * L, b], shade: (a, b) => typeof shade === 'function' ? shade(b) : shade });
  function outwardFlat(p) { return [p[0], 0, p[2] > 0.06 ? p[2] - 0.05 : p[2]]; }
  const F = z => feather(z), U = z => under(z), W = P.welt, D = P.side, wt = FEM ? 0.0022 : 0.0038;
  sheet(M, 4, (a, b, i, j) => ring([-0.0030, 0.0004, W * 0.55, W - 0.0006, W][j], z => F(z) + [0.0016, 0.0006, 0.0003, 0.0001, -0.0006][j])(i % M), WELT, { wrap: true, up: () => [0, 1, 0], sd: (a, b) => [a * L, Math.abs(b * 4 - 2) * 0.0024 + 0.0001], shade: (a, b) => b < 0.3 ? 0.35 : 1 });
  band([ring(W, z => F(z) - 0.0006), ring(W + 0.0002, z => F(z) - wt * 0.6), ring(W - 0.0003, z => F(z) - wt)], WELT, 0.9);
  band([ring(W - 0.0003, z => F(z) - wt), ring(D - 0.0016, z => F(z) - wt - 0.0002), ring(D - 0.0016, z => F(z) - wt - 0.0010), ring(D - 0.0002, z => F(z) - wt - 0.0013)], RUBBER, 0.4);
  band([ring(D - 0.0002, z => F(z) - wt - 0.0013), ring(D + 0.0003, z => mix(U(z), F(z) - wt, 0.6)), ring(D + 0.0002, z => U(z) + 0.0012), ring(D - 0.0006, z => U(z) + 0.0002)], RUBBER, 1);
  // underside, in to the middle line
  sheet(M, 5, (a, b, i) => { const p = ring(D - 0.0006, U)(i % M), q = clamp(p[2], B0, A0), k = b, Z = mix(p[2], q, k); return [mix(p[0], mid(q), k), U(Z) + (b === 0 ? 0.0002 : 0), Z]; }, RUBBER, { wrap: true, up: () => [0, -1, 0], sd: (a, b, p) => [p[2] + 1, 0.05], shade: (a, b) => b > 0.05 ? 0.75 : 1 });
  // solid blocks cut from the sole's outline: heel, and the lugs of a work sole
  function block(outline, top, bottom, part, inset = 0, ct = 1) {
    const n = outline.length; let cx = 0, cz = 0; for (const p of outline) { cx += p[0] / n; cz += p[1] / n; }
    const side = [[0, 0], [0, 0.94], [-0.0006, 1]], pt = (i, k) => { const p = outline[i % n], q = side[k], x = p[0] + (cx - p[0]) * inset * q[1], z = p[1] + (cz - p[1]) * inset * q[1], l = Math.hypot(cx - x, cz - z) || 1; return [x - (cx - x) / l * q[0], mix(top(z), bottom(z), q[1]), z - (cz - z) / l * q[0]]; };
    for (let i = 0; i < n; i++) { const a = pt(i, 0), b = pt(i + 1, 0); if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 1e-5) continue;
      sheet(1, 2, (u, v, ii, k) => pt(i + ii, k), part, { up: p => [p[0] - cx, 0, p[2] - cz], sd: (u, v, p) => [p[1], v], shade: () => ct }); }
    sheet(n, 1, (u, v, i, j) => { const p = pt(i, 2); return j ? [cx, bottom(cz), cz] : p; }, part, { wrap: true, up: () => [0, -1, 0], sd: (u, v, p) => [p[2] + 1, 0.05], shade: () => ct });
  }
  const spring = z => Math.max(0, under(z) - (FEM ? 0.0004 : 0.0048)) * (z > 0.1 ? 1 : 0), heelTip = z => 0.0028 * clamp((-0.052 - z) / 0.026, 0, 1) ** 2;
  { const o = [], zb = P.heelFront, inn = P.heelIn, pts = []; for (let i = 0; i < 400; i++) { const s = L * i / 400, [x, z] = plan(s), [nx, nz] = planOut(s), q = [x + nx * (D - inn), z + nz * (D - inn)]; if (q[1] < zb) pts.push(q); }
    const nb = 8, a = pts[pts.length - 1], b = pts[0]; for (let i = 0; i < pts.length; i += 6) o.push(pts[i]); o.push(a); for (let i = 1; i < nb; i++) { const k = i / nb; o.push([mix(a[0], b[0], k), zb - 0.004 * Math.sin(Math.PI * k)]); }
    const cx = 0.002, cz = -0.035, taper = FEM ? 0.07 : 0.015, low = P.lugs ? 0.0048 : 0, H = (k, z) => mix(U(z) + 0.0004, low, k), n = o.length, pt = (i, k) => { const p = o[i % n], q = taper * k; return [p[0] + (cx - p[0]) * q, H(k, p[1]) + (k > 0.8 ? heelTip(p[1]) : 0), p[1] + (cz - p[1]) * q]; };
    // the sides and the front of the heel are smooth in turn, with a crisp edge between them
    const nr = o.length - nb + 1, cut = FEM ? 0.86 : 1;
    for (const [i0, m] of [[0, nr - 1], [nr - 1, nb]]) { sheet(m, 6, (u, v, i, j) => pt(i0 + i, v * cut), FEM ? STACK : RUBBER, { up: p => i0 ? [0, 0, 1] : [p[0] - cx, 0, p[2] - cz], sd: (u, v, p) => [p[1], v], shade: (u, v) => mix(0.5, 1, sstep(0, 0.12, v)) });
      if (FEM) sheet(m, 2, (u, v, i) => pt(i0 + i, mix(cut, 1, v)), RUBBER, { up: p => i0 ? [0, 0, 1] : [p[0] - cx, 0, p[2] - cz], sd: (u, v, p) => [p[1], v] }); }
    sheet(n, 2, (u, v, i) => { const p = pt(i, 1); return [mix(p[0], cx, v), p[1] * (1 - v) + low * v, mix(p[2], cz, v)]; }, RUBBER, { wrap: true, up: () => [0, -1, 0], sd: (u, v, p) => [p[2] + 1, 0.05], shade: () => 0.85 }); }
  if (P.lugs) {
    // round the edge
    const edgePt = (s, inn) => { const [x, z] = plan(s), [nx, nz] = planOut(s); return [x + nx * (D + 0.0004 - inn), z + nz * (D + 0.0004 - inn)]; }, zone = (z0, z1, step, gap, deep) => {
      let s = 0; const all = []; const n = Math.round(L / step), st = L / n; for (let k = 0; k < n; k++) { s = k * st; const m = plan(s + st / 2); if (m[1] < z0 || m[1] > z1) continue; const a = s + gap / 2, b = s + st - gap / 2; all.push([edgePt(a, 0), edgePt((a * 2 + b) / 3, 0), edgePt((a + b * 2) / 3, 0), edgePt(b, 0), edgePt(b - 0.0012, deep), edgePt(a + 0.0012, deep)]); } return all; };
    for (const o of [...zone(0.058, 0.3, 0.0172, 0.0048, 0.0135)]) block(o, z => U(z) + 0.001, spring, RUBBER, 0.03);
    for (const o of [...zone(-0.2, -0.010, 0.0185, 0.0042, 0.0125)]) block(o.map(([x, z]) => [mix(x, 0.002, 0.015), mix(z, -0.035, 0.015)]), z => 0.0056 + heelTip(z), z => heelTip(z), RUBBER, 0.03);
    // and arrowheads down the middle
    for (let k = 0; k < 6; k++) { const z = 0.069 + k * 0.0175, x = mid(z) + 0.001, w = Math.min(0.0145, (fore(z, 1) - fore(z, 0)) / 2 - 0.0175), h = 0.0055; if (w > 0.004) block([[x - w, z - h], [x, z - h + 0.005], [x + w, z - h], [x + w, z + h - 0.003], [x, z + h + 0.002], [x - w, z + h - 0.003]], q => U(q) + 0.001, spring, RUBBER, 0.03); }
    for (const z of [-0.047, -0.030, -0.0165]) block([[-0.012, z - 0.0045], [0.016, z - 0.0045], [0.016, z + 0.0045], [-0.012, z + 0.0045]], () => 0.0056, () => 0, RUBBER, 0.03);
  }

  // ---- eyelets and laces
  const vEye0 = vT + 0.035, vEye1 = vY(0, P.eyeTop), eyeV = k => mix(vEye0, vEye1, k / (P.eyelets - 1)), eyeS = (k, sg) => { const v = eyeV(k); return across(v, sg * (gapAt(v) + (FEM ? 0.0062 : 0.0078))); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  for (let k = 0; k < P.eyelets; k++) for (const sg of [1, -1]) {
    const s = eyeS(k, sg), v = eyeV(k), c = spot(s, v, t + 0.0001), n = face(s, v), u = unit(cross(n, [0, 1, 0.3])), w = cross(n, u), R = FEM ? 0.0022 : 0.0028, r = FEM ? 0.0008 : 0.0010;
    sheet(14, 6, (a, b) => { const A = 2 * Math.PI * a, B = 2 * Math.PI * b, q = R + r * Math.cos(B), h = r * 0.8 * Math.sin(B); return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(A) + w[i] * Math.sin(A)) * q + n[i] * h); }, METAL, { wrap: true, up: p => { const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], f = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], o = [d[0] - n[0] * f, d[1] - n[1] * f, d[2] - n[2] * f], l = Math.hypot(...o) || 1; return [0, 1, 2].map(i => d[i] - o[i] / l * R); } });
    sheet(10, 1, (a, b) => { const A = 2 * Math.PI * a; return [0, 1, 2].map(i => c[i] + (u[i] * Math.cos(A) + w[i] * Math.sin(A)) * R * (1 - b) + n[i] * 0.0001); }, LINING, { wrap: true, up: () => n, shade: () => 0.1 });
  }
  // a round cord through points [s across, v, height above the leather]
  function cord(pts, r, { closed = false, tip = false, flat: fl = 1 } = {}) {
    const P3 = pts.map(p => p.length === 4 ? p.slice(1) : spot(p[0], p[1], p[2])), N3 = pts.map(p => p.length === 4 ? [0, 0.5, 0.86] : face(p[0], p[1])), n = P3.length, w4 = [0, 0, 0, 0];
    const get = (Q, f) => { const i = Math.min(n - 2, Math.floor(f)); cr(f - i, w4); const o = [0, 0, 0]; for (let k = 0; k < 4; k++) { const q = Q[clamp(i + k - 1, 0, n - 1)]; for (let c = 0; c < 3; c++) o[c] += w4[k] * q[c]; } return o; };
    let len = 0; for (let i = 1; i < n; i++) len += Math.hypot(P3[i][0] - P3[i - 1][0], P3[i][1] - P3[i - 1][1], P3[i][2] - P3[i - 1][2]);
    const m = Math.max(4, Math.round(len / 0.0021)), run = [0]; let q = P3[0]; for (let j = 1; j <= m; j++) { const p = get(P3, (n - 1) * j / m); run.push(run[j - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); q = p; }
    const mid3 = [], sides = 8;
    sheet(sides, m + 2, (a, b, i, jj) => { const j = clamp(jj - 1, 0, m), f = (n - 1) * j / m, c = get(P3, f), T = unit([0, 1, 2].map(k => get(P3, Math.min(n - 1, f + 0.05))[k] - get(P3, Math.max(0, f - 0.05))[k])), N = get(N3, f), B = unit(cross(T, N)), Nn = cross(B, T), A = 2 * Math.PI * a, rr = jj === 0 || jj === m + 2 ? 0.00001 : tip && j > m - 3 ? r * 0.8 : r; mid3[jj] = c;
      return [0, 1, 2].map(k => c[k] + (B[k] * Math.cos(A) * fl + Nn[k] * Math.sin(A)) * rr); }, LACE, { wrap: true, up: null, sd: (a, b) => { const j = clamp(Math.round(b * (m + 2)) - 1, 0, m); return [run[j], tip && j > m - 4 ? 2 : a]; } });
    // outward for a tube: away from its own middle
    const w = sides, base = pos.length / 3 - w * (m + 3), tb = tri.length - sides * (m + 2) * 6; let f = 0;
    for (let i = 0; i < w * (m + 3); i++) { const k = (base + i) * 3, c = mid3[Math.floor(i / w)]; f += (pos[k] - c[0]) * nor[k] + (pos[k + 1] - c[1]) * nor[k + 1] + (pos[k + 2] - c[2]) * nor[k + 2]; }
    if (f < 0) { for (let i = base * 3; i < nor.length; i++) nor[i] *= -1; for (let i = tb; i < tri.length; i += 3) { const x = tri[i + 1]; tri[i + 1] = tri[i + 2]; tri[i + 2] = x; } }
    return P3;
  }
  { const r = P.laceR, h = t + r * 0.7, over = (v, x) => across(v, x), K = P.eyelets, bridge = (v0, s0, v1, s1, hi) => { const pts = []; for (let i = 0; i <= 8; i++) { const k = i / 8, q = Math.sin(Math.PI * k); pts.push([mix(s0, s1, k), mix(v0, v1, k), i === 0 || i === 8 ? -0.0006 : h + hi * q]); } return pts; };
    cord(bridge(eyeV(0), eyeS(0, -1), eyeV(0), eyeS(0, 1), 0.0002), r);
    for (let k = 0; k < K - 1; k++) { cord(bridge(eyeV(k), eyeS(k, -1), eyeV(k + 1), eyeS(k + 1, 1), 0.0003), r); cord(bridge(eyeV(k), eyeS(k, 1), eyeV(k + 1), eyeS(k + 1, -1), 0.0003 + r * 1.75), r); }
    // the bow, tied over the top pair and lying down on the lacing
    const vK = eyeV(K - 1) + 0.012, vl = 1 / 0.225, B = (x, y, z) => { const v = clamp(vK + y * vl, 0, 0.98); return [across(v, x), v, t + z]; }, lay = r * 1.0;
    for (const sg of [1, -1]) { const g = P.gap[1] + 0.0078;
      cord([[eyeS(K - 1, sg), eyeV(K - 1), -0.0006], B(sg * g * 0.7, -0.001, h - t + 0.0008), B(sg * g * 0.3, 0.0004, h - t + 0.0016), B(-sg * 0.001, 0.0006, 0.0040)], r);
      // a loop, out to the side and drooping, then back into the knot
      cord([B(sg * 0.0010, 0.0004, 0.0044), B(sg * 0.009, 0.0030, 0.0072), B(sg * 0.020, 0.0010, 0.0066), B(sg * 0.030, -0.0080, 0.0044), B(sg * 0.0345, -0.0190, 0.0030), B(sg * 0.0315, -0.0265, 0.0026), B(sg * 0.0250, -0.0245, 0.0030), B(sg * 0.0175, -0.0140, 0.0044), B(sg * 0.0085, -0.0040, 0.0056), B(sg * 0.0010, -0.0006, 0.0042)], r);
      // a loose end with its hard tip
      cord([B(sg * 0.0006, -0.0002, 0.0040), B(sg * 0.0050, -0.0070, 0.0058), B(sg * (0.0095 + 0.002 * sg), -0.0190, 0.0050), B(sg * 0.0115, -0.0330, 0.0044), B(sg * (0.0150 - 0.002 * sg), -0.0470 - 0.004 * sg, 0.0040)], r, { tip: true }); }
    cord([B(0.0012, 0.0052, 0.0030), B(0.0026, 0.0040, 0.0066), B(0.0010, 0.0006, 0.0082), B(-0.0016, -0.0032, 0.0064), B(-0.0020, -0.0046, 0.0030)], r * 1.35); }

  // zip down the inner side
  if (P.zip) { const s0 = innerOf(0.004), y0 = 0.066, y1 = P.collarBack - 0.026, w = 0.0062, path = b => { const y = mix(y0, y1, b), s = s0; return [s, vY(s, y)]; };
    sheet(8, 40, (a, b, i) => { const [s, v] = path(b), x = (2 * a - 1) * w, e = Math.min(i, 8 - i); return spot(s + x, v, t + [0.0000, 0.0007, 0.0007, 0.0010, 0.0014][e]); }, ZIP, { up: outward, sd: (a, b) => [b * (y1 - y0), (2 * a - 1) * w], shade: () => 1 });
    const [s, v] = path(1), c = spot(s, v, t + 0.0024), n = face(s, v), dn = unit([0, -1, 0]), sd = unit(cross(n, dn)), X = [[-1, -0.35], [-1, 1], [0, 1.5], [1, 1], [1, -0.35], [0, -0.5]];
    for (const [ln, wd, at0, hh] of [[0.0065, 0.0030, -0.002, 0.0012], [0.0125, 0.0021, 0.0050, 0.0009]]) sheet(8, 6, (a, b) => { const A = 2 * Math.PI * a, B = Math.PI * (b - 0.5); return [0, 1, 2].map(i => c[i] + dn[i] * (at0 + ln / 2 + Math.sin(B) * ln / 2) + sd[i] * Math.cos(A) * Math.sqrt(Math.max(0, Math.cos(B))) * wd + n[i] * Math.sin(A) * Math.sqrt(Math.max(0, Math.cos(B))) * hh); }, METAL, { wrap: true, up: p => [p[0] - c[0], 0, p[2] - c[2]] });
  }
  // sock: ribbed wool round the ankle, showing above the collar
  const sockTop = hA + 0.104;
  { const rad = (a, y) => { const yy = y - P.lift, cx = AN.x - 0.0495 * (yy - AN.y), cz = AN.z + 0.0742 * (yy - AN.y); let r = 0.02; for (let i = 0; i < 24; i++) { const d = shin(cx + Math.sin(a) * r, yy, cz + Math.cos(a) * r); r -= d; if (Math.abs(d) < 1e-5) break; } return [cx - AN.x, cz - AN.z, clamp(r, 0.028, 0.06)]; };
    const rows = [[hA - 0.004, 0.0015], [hA + 0.02, 0.0030], [hA + 0.045, 0.0034], [hA + 0.058, 0.0036], [hA + 0.066, 0.0046], [hA + 0.071, 0.0038], [hA + 0.078, 0.0040], [hA + 0.083, 0.0050], [hA + 0.088, 0.0042], [sockTop - 0.008, 0.0042], [sockTop - 0.002, 0.0042], [sockTop, 0.0030], [sockTop - 0.001, 0.0008]];
    sheet(56, rows.length - 1, (a, b, i, j) => { const A = 2 * Math.PI * a, [y0, o] = rows[j], y = y0 + 0.0022 * Math.sin(A * 2 + j) * (j > 2 && j < 9 ? 1 : 0), [cx, cz, r] = rad(A, y); return [cx + Math.sin(A) * (r + o), y, cz + Math.cos(A) * (r + o)]; }, SOCK, { wrap: true, up: p => [p[0], 0, p[2]], sd: (a, b, p) => [a * 56, p[1] - hA] , shade: (a, b) => mix(0.35, 1, sstep(0.25, 0.55, b)) }); }

  // ---- both shoes as one mesh, in the body's own rest space
  const n = pos.length / 3, geo = new THREE.BufferGeometry(), PO = new Float32Array(n * 6), NO = new Float32Array(n * 6), LO = new Float32Array(n * 8), RI = new Float32Array(n * 6), RE = new Float32Array(n * 6), IX = new Uint32Array(tri.length * 2);
  for (let k = 0; k < 2; k++) { const m = k ? -1 : 1;
    for (let i = 0; i < n; i++) { const o = (k * n + i) * 3, x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], part = look[i * 4], sh = part === SOCK ? sstep(hA - 0.03, hA + 0.03, y) : shinShare(P, hA, y) * (1 - sstep(0.075, 0.11, z));
      PO[o] = m * (AN.x + x); PO[o + 1] = y - P.lift; PO[o + 2] = AN.z + z; NO[o] = m * nor[i * 3]; NO[o + 1] = nor[i * 3 + 1]; NO[o + 2] = nor[i * 3 + 2];
      RI[o] = k; RI[o + 1] = sh; RI[o + 2] = part === SOCK ? 0 : toeShare(P, x, y, z) * (1 - sh); RE[o] = x; RE[o + 1] = y; RE[o + 2] = z;
      for (let c = 0; c < 4; c++) LO[(k * n + i) * 4 + c] = look[i * 4 + c]; }
    for (let i = 0; i < tri.length; i += 3) { const o = k * tri.length + i; IX[o] = k * n + tri[i]; IX[o + 1] = k * n + tri[i + (k ? 2 : 1)]; IX[o + 2] = k * n + tri[i + (k ? 1 : 2)]; } }
  geo.setAttribute('position', new THREE.BufferAttribute(PO, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(NO, 3)); geo.setAttribute('aLook', new THREE.BufferAttribute(LO, 4)); geo.setAttribute('aRig', new THREE.BufferAttribute(RI, 3)); geo.setAttribute('aRest', new THREE.BufferAttribute(RE, 3)); geo.setIndex(new THREE.BufferAttribute(IX, 1));

  // ---- how it moves and looks
  const uShoe = { value: Array.from({ length: 6 }, () => new THREE.Matrix4()) }, uFlex = { value: [new THREE.Vector2(), new THREE.Vector2()] }, uWorn = { value: 1 };
  const VERT = `attribute vec3 aRig; attribute vec4 aLook; attribute vec3 aRest; uniform mat4 uShoe[6]; uniform vec2 uFlex[2]; uniform float uWorn;
      varying vec4 vLook; varying vec3 vRest; varying vec3 vRestN; varying vec2 vFlex;
      // creases over the ball of the foot: always a trace of them, deep when the foot bends
      float shoeCrease(vec3 p, float bend) { float z = p.z - ${(P.hinge - 0.002).toFixed(4)} + 0.16 * (p.x - 0.005) + 2.2 * p.x * p.x + 0.0016 * sin(p.x * 160.0 + 1.0), up = smoothstep(${FEM ? '0.030, 0.052' : '0.040, 0.066'}, p.y);
        float a = exp(-pow((z + 0.0135) / 0.0040, 2.0)) + 0.85 * exp(-pow((z - 0.0010) / 0.0036, 2.0)) + 0.6 * exp(-pow((z - 0.0150) / 0.0036, 2.0)), b = exp(-pow((z + 0.0060) / 0.0042, 2.0)) + 0.8 * exp(-pow((z - 0.0080) / 0.0042, 2.0));
        return up * (b * (0.0004 + 0.0062 * bend) - a * (0.0007 + 0.0060 * bend)); }`;
  const MOVE = `mat4 shoeM; { int k = aRig.x > 0.5 ? 3 : 0; shoeM = uShoe[k] * (1.0 - aRig.y - aRig.z) + uShoe[k + 1] * aRig.y + uShoe[k + 2] * aRig.z; }`;
  const PLACE = `vec2 flex = uFlex[aRig.x > 0.5 ? 1 : 0]; vec3 shoeP = position; if (aLook.x < 0.5) shoeP += normal * shoeCrease(aRest, flex.x);
      if (aLook.x > 7.5 && aLook.x < 8.5) shoeP = mix(vec3(position.x, ${(-P.lift + 0.03).toFixed(4)}, position.z) * 0.0 + vec3(0.0, -50.0, 0.0), shoeP, uWorn);   // the socks go with the feet
      transformed = (shoeM * vec4(shoeP, 1.0)).xyz;`;
  const rig = shader => { shader.uniforms.uShoe = uShoe; shader.uniforms.uFlex = uFlex; shader.uniforms.uWorn = uWorn; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + VERT); };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0 });
  const C = FEM ? { leather: 0x5a3220, tongue: 0x4c2a1c, lining: 0x8d7458, rubber: 0x2e2825, welt: 0x3a2115, thread: 0x7d5b3d, lace: 0x2c1c14, metal: 0xa58a5a, sock: 0xb9b0a2, stack: 0x2e180d, zip: 0x33221a }
    : { leather: 0x6a4630, tongue: 0x573a28, lining: 0x8f7551, rubber: 0x393430, welt: 0x94703f, thread: 0xcdb58a, lace: 0x8c6a3e, metal: 0x9d7d48, sock: 0x77746f, stack: 0x2e180d, zip: 0x33221a };
  const col = k => { const c = new THREE.Color(C[k]); return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`; };
  mat.customProgramCacheKey = () => 'human-shoes-' + (FEM ? 'f' : 'm');
  mat.onBeforeCompile = shader => {
    rig(shader); shader.uniforms.uHide = leather.tex; shader.uniforms.uHideOn = leather.on; shader.uniforms.uSnowCloth = snow.amount;
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${MOVE}\n objectNormal = normalize(mat3(shoeM) * objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${PLACE}\n vLook = aLook; vRest = aRest; vRestN = vec3(aRig.x > 0.5 ? -normal.x : normal.x, normal.yz); vFlex = flex;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vLook; varying vec3 vRest; varying vec3 vRestN; varying vec2 vFlex; uniform sampler2D uHide; uniform float uHideOn; uniform float uSnowCloth;
      ${snow.glsl}
      float sh1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float sno(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(sh1(i), sh1(i + vec3(1, 0, 0)), f.x), mix(sh1(i + vec3(0, 1, 0)), sh1(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(sh1(i + vec3(0, 0, 1)), sh1(i + vec3(1, 0, 1)), f.x), mix(sh1(i + vec3(0, 1, 1)), sh1(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float sfb(vec3 p) { return 0.55 * sno(p) + 0.3 * sno(p * 2.1 + 5.3) + 0.15 * sno(p * 4.3 + 1.7); }
      // the leather's own brightness here against its average, looked up from the three sides and blended
      vec3 hide(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z + 1e-5; vec3 q = p / 0.095; return texture2D(uHide, q.zy).rgb * w.x + texture2D(uHide, q.xz + 0.37).rgb * w.y + texture2D(uHide, q.xy + 0.71).rgb * w.z; }
      float sFade(float w) { return 1.0 - smoothstep(0.25, 0.7, w); }
      // a row of stitches: how much thread is here. d: distance from the edge, s: along it
      float sRow(float d, float at, float s, float pitch, float w) { float x = fract(s / pitch), fw = fwidth(d) + 1e-6, on = clamp((w - abs(d - at)) / fw + 0.5, 0.0, 1.0); return on * mix(0.7, smoothstep(0.0, 0.10, x) * (1.0 - smoothstep(0.72, 0.84, x)), sFade(fwidth(s) / pitch)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float shoeH = 0.0, shoeR = 0.6, shoeM = 0.0; vec3 shoeC = ${col('leather')}; float part = floor(vLook.x + 0.5), px = length(fwidth(vRest));
      if (part < 1.5 || part == 3.0) {
        vec3 hd = hide(vRest, vRestN) / vec3(0.396, 0.188, 0.109); hd *= hd; float lum = mix(0.8 + 0.4 * sfb(vRest * 900.0), dot(hd, vec3(0.4, 0.4, 0.2)), uHideOn), big = sfb(vRest * 34.0 + 3.0), fold = part < 1.5 ? 1.0 : 0.0;
        vec3 base = part == 3.0 ? ${col('tongue')} : ${col('leather')};
        shoeC = base * (0.72 + 0.56 * big) * mix(vec3(1.0), mix(vec3(lum), hd, 0.35), 0.85);
        shoeH = 0.00016 * (lum - 1.0) * sFade(px / 0.0012); shoeR = ${FEM ? '0.44' : '0.50'} + 0.20 * (1.0 - big) + 0.10 * (lum - 1.0);
        // creased and worn where it bends, scuffed at the toe and low on the heel
        float dip = -shoeCr(vRest, vFlex.x) * fold; shoeC *= 1.0 - 0.32 * smoothstep(0.0002, 0.0014, dip);
        float worn = smoothstep(0.0001, 0.0012, -dip) * 0.35 + smoothstep(${(P.toeTip - 0.028).toFixed(3)}, ${(P.toeTip + 0.004).toFixed(3)}, vRest.z) * 0.55 * smoothstep(0.45, 0.72, sfb(vRest * vec3(120.0, 260.0, 120.0))) + (1.0 - smoothstep(-0.076, -0.062, vRest.z)) * 0.35 * smoothstep(0.5, 0.75, sfb(vRest * 140.0 + 9.0)) * (1.0 - smoothstep(0.05, 0.075, vRest.y));
        float ank = smoothstep(${(hA - 0.012).toFixed(4)}, ${(hA + 0.004).toFixed(4)}, vRest.y) * (1.0 - smoothstep(${(hA + 0.016).toFixed(4)}, ${(hA + 0.034).toFixed(4)}, vRest.y)) * fold; float aw = sin(vRest.y * 520.0 + 5.0 * sno(vRest * vec3(38.0, 26.0, 38.0)) + vRest.z * 40.0) * (0.4 + 0.6 * sno(vRest * 44.0 + 2.0));
        shoeH += ank * aw * (0.00035 + 0.0012 * abs(vFlex.y)); shoeC *= 1.0 + 0.10 * ank * aw;
        float rimE = (1.0 - smoothstep(0.0002, 0.0013, vLook.z)) * fold; worn = max(worn, 0.45 * rimE);
        shoeC = mix(shoeC, shoeC * 1.55 + vec3(0.020, 0.012, 0.006), clamp(worn, 0.0, 1.0)); shoeR += 0.14 * worn;
        // two rows of thread along each cut edge, each lying in its own groove
        if (part < 0.5) { float tr = max(sRow(vLook.z, 0.0026, vLook.y, 0.0031, 0.00042), sRow(vLook.z, 0.0052, vLook.y + 0.0012, 0.0031, 0.00042)), gr = exp(-pow((vLook.z - 0.0026) / 0.0007, 2.0)) + exp(-pow((vLook.z - 0.0052) / 0.0007, 2.0));
          shoeC *= 1.0 - 0.22 * gr * sFade(px / 0.0012); shoeH += -0.00022 * gr + 0.00034 * tr; shoeC = mix(shoeC, ${col('thread')}, 0.9 * tr); shoeR = mix(shoeR, 0.8, tr); }
        else { shoeR += 0.12; }
        shoeC *= mix(0.55, 1.0, smoothstep(0.0, 0.012, vRest.y - ${FEM ? '0.0' : '0.018'}));
      } else if (part == 2.0) { shoeC = ${col('lining')} * (0.8 + 0.4 * sfb(vRest * 300.0)); shoeR = 0.95; shoeH = 0.0002 * sfb(vRest * 900.0); }
      else if (part == 4.0) { float g = sfb(vRest * 160.0); shoeC = ${col('rubber')} * (0.8 + 0.5 * g); shoeR = 0.86 + 0.1 * g; shoeH = 0.00009 * sfb(vRest * 1500.0) * sFade(px / 0.0010);
        float low = 1.0 - smoothstep(0.0, 0.012, vRest.y); shoeC = mix(shoeC, vec3(0.085, 0.070, 0.052), 0.35 * low * smoothstep(0.35, 0.7, sfb(vRest * 70.0 + 4.0)));   // a little dust
        ${FEM ? 'if (vRestN.y < -0.7) { float q = vRest.z / 0.004 + abs(vRest.x) / 0.008; shoeH += 0.0005 * smoothstep(0.35, 0.5, abs(fract(q) - 0.5)) * sFade(fwidth(q)); }' : ''} }
      else if (part == 5.0) { float g = sfb(vRest * vec3(260.0, 900.0, 260.0)); shoeC = ${col('welt')} * (0.72 + 0.5 * g); shoeR = 0.62; shoeH = 0.0001 * g;
        ${FEM ? '' : `float tr = vRestN.y > 0.4 ? sRow(vLook.z, 0.0010, vLook.y, 0.0048, 0.00075) : 0.0; shoeC = mix(shoeC * (1.0 - 0.3 * (1.0 - smoothstep(0.0008, 0.0024, vLook.z)) * step(0.4, vRestN.y)), ${col('thread')}, tr); shoeH += 0.0005 * tr;`} }
      else if (part == 6.0) { float s = vLook.y / 0.0021, a = vLook.z * 6.0; if (vLook.z > 1.5) { shoeC = vec3(0.10, 0.07, 0.045); shoeR = 0.3; }
        else { float w1 = abs(fract(s + a * 0.5) - 0.5), w2 = abs(fract(s - a * 0.5) - 0.5), w = max(w1, w2) * 2.0, f = sFade(fwidth(s)); shoeC = ${col('lace')} * mix(0.85, 0.55 + 0.55 * w, f); shoeH = 0.00028 * w * f; shoeR = 0.82; } }
      else if (part == 7.0) { shoeC = ${col('metal')}; shoeM = 0.92; shoeR = 0.36 + 0.2 * sno(vRest * 500.0); }
      else if (part == 8.0) { float rib = 0.5 + 0.5 * cos(vLook.y * 6.2832), row = abs(fract(vLook.z / 0.0022) - 0.5) * 2.0, f = sFade(fwidth(vLook.y)), g = sno(vRest * vec3(700.0, 300.0, 700.0)); shoeC = ${col('sock')} * (0.70 + 0.45 * g) * mix(0.8, 0.55 + 0.5 * rib, f); shoeH = (0.0009 * rib + 0.0002 * row * sFade(fwidth(vLook.z) / 0.0022)) * f; shoeR = 0.97; }
      else if (part == 9.0) { float q = vLook.y / 0.0042, l = abs(fract(q) - 0.5) * 2.0; shoeC = ${col('stack')} * (0.7 + 0.5 * sfb(vec3(vRest.xz * 60.0, floor(q) * 3.7))) * (1.0 - 0.45 * smoothstep(0.86, 0.97, l) * sFade(fwidth(q) * 2.0)); shoeR = 0.68; }
      else { float d = abs(vLook.z), q = vLook.y / 0.0019 + (vLook.z > 0.0 ? 0.5 : 0.0), tooth = d < 0.0021 ? smoothstep(0.28, 0.36, abs(fract(q) - 0.5)) : 0.0; shoeC = ${col('zip')} * (0.8 + 0.3 * sno(vRest * 1400.0)); shoeR = 0.85;
        if (d < 0.0021) { tooth = mix(0.5, tooth, sFade(fwidth(q))); shoeC = mix(shoeC * 0.5, ${col('metal')}, tooth); shoeM = 0.9 * tooth; shoeR = 0.4; shoeH = 0.0007 * tooth; } else { float tr = sRow(d, 0.0048, vLook.y, 0.0029, 0.0004); shoeC = mix(shoeC, ${col('thread')}, tr); } }
      diffuseColor.rgb = shoeC * mix(0.25, 1.0, vLook.w);
      { float lies = snowLying(vRest, inverseTransformDirection(normalize(vNormal), viewMatrix) * smoothstep(0.35, 0.8, vLook.w), uSnowCloth * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), lies); shoeH += 0.0011 * lies; shoeR += 0.2 * lies; }`)
      .replace('float sFade(', shoeCreaseFrag() + '\n      float sFade(')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = clamp(shoeR, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n      metalnessFactor = shoeM;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { if (part < 0.5) shoeH += shoeCr(vRest, vFlex.x);
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(shoeH), hy = dFdy(shoeH); vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); }`)
      // the inside of a shoe sees little of the room
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(0.35, 1.0, smoothstep(0.0, 0.7, vLook.w));\n      #include <opaque_fragment>');
  };
  function shoeCreaseFrag() { return VERT.slice(VERT.indexOf('float shoeCrease')).replace('shoeCrease', 'shoeCr'); }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.customProgramCacheKey = () => 'human-shoes-depth-' + (FEM ? 'f' : 'm');
  depth.onBeforeCompile = shader => { rig(shader); shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVE}\n${PLACE}\n vLook = aLook; vRest = aRest; vRestN = normal; vFlex = flex;`); };
  const mesh = new THREE.Mesh(geo, mat); mesh.name = FEM ? 'ankle boots' : 'work boots'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.customDepthMaterial = depth;

  // ---- each frame: the bones' places go to the graphics card, nothing else is worked out here
  const hinge = [1, -1].map(m => ({ to: new THREE.Matrix4().makeTranslation(m * (AN.x + 0.003), -P.lift, AN.z + P.hinge), back: new THREE.Matrix4().makeTranslation(-m * (AN.x + 0.003), P.lift, -AN.z - P.hinge) })), turnM = new THREE.Matrix4(), standM = new THREE.Matrix4(), tmpM = new THREE.Matrix4(), rot = new THREE.Matrix4();
  // worn: on the feet. Otherwise they stand at `stand` ({x, y, z, yaw}), or are put away if there is no such place.
  function update({ worn, toes, stand }) {
    const M = uShoe.value; uWorn.value = worn ? 1 : 0; mesh.visible = worn || !!stand; if (!mesh.visible) return;
    for (let k = 0; k < 2; k++) {
      if (!worn) { const m = k ? -1 : 1, c = Math.cos(stand.yaw), s = Math.sin(stand.yaw), side = m * 0.062;   // side by side, toes pointing away along yaw
        standM.makeRotationY(stand.yaw + m * 0.05).setPosition(stand.x + c * side, stand.y, stand.z - s * side + 0); standM.multiply(tmpM.makeTranslation(-m * AN.x, P.lift, -AN.z)); for (let i = 0; i < 3; i++) M[k * 3 + i].copy(standM); uFlex.value[k].set(0.05, 0); continue; }
      const an = bones[k].an, kn = bones[k].kn, bend = clamp(toes[k] * Math.PI / 180, -0.2, 0.9) * FLEX;
      M[k * 3].multiplyMatrices(an.node.matrixWorld, bindInv[an.id]); M[k * 3 + 1].multiplyMatrices(kn.node.matrixWorld, bindInv[kn.id]);
      rot.makeRotationX(-bend); turnM.multiplyMatrices(hinge[k].to, rot).multiply(hinge[k].back); M[k * 3 + 2].multiplyMatrices(M[k * 3], turnM);
      uFlex.value[k].set(Math.max(0, bend), clamp(an.node.rotation.x, -0.6, 0.6));
    }
  }
  // Solid shapes for a trouser hem to rest on, in the room: for each foot the toe box, instep, heel, shaft, and the laced front and the back of the shaft, as [a, b, ra, rb].
  const CAPS = [
    [0.002, 0.040, 0.085, 2, 0.002, 0.040, 0.158, 2, FEM ? 0.034 : 0.037, FEM ? 0.024 : 0.032],
    [0.004, 0.062, 0.088, 0, 0.000, hA, 0.026, 0, FEM ? 0.031 : 0.033, FEM ? 0.037 : 0.041],
    FEM ? [0.002, 0.030, -0.041, 0, 0.002, 0.090, -0.026, 0, 0.038, 0.042] : [0.002, 0.040, -0.042, 0, 0.002, 0.092, -0.032, 0, 0.045, 0.046],
    [0.000, hA - 0.01, 0.000, 0, -0.0015, hA + 0.062, 0.003, 1, FEM ? 0.047 : 0.051, FEM ? 0.0465 : 0.0515],
    [0.000, hA + 0.012, FEM ? 0.027 : 0.030, 0, -0.0015, hA + 0.058, FEM ? 0.022 : 0.028, 1, FEM ? 0.034 : 0.038, FEM ? 0.034 : 0.038],
    [0.001, hA - 0.015, FEM ? -0.031 : -0.034, 0, 0.000, hA + 0.055, FEM ? -0.025 : -0.028, 1, FEM ? 0.033 : 0.036, FEM ? 0.034 : 0.037]];
  const caps = [1, -1].flatMap(() => CAPS.map(c => [V(0, 0, 0), V(0, 0, 0), c[8], c[9]]));
  function shoeCapsules() { if (!mesh.visible || !uWorn.value) return [];
    for (let k = 0; k < 2; k++) { const m = k ? -1 : 1, M = uShoe.value; CAPS.forEach((c, i) => { const o = caps[k * CAPS.length + i]; o[0].set(m * (AN.x + c[0]), c[1] - P.lift, AN.z + c[2]).applyMatrix4(M[k * 3 + c[3]]); o[1].set(m * (AN.x + c[4]), c[5] - P.lift, AN.z + c[6]).applyMatrix4(M[k * 3 + (c[7])]); }); }
    return caps; }
  function dispose() { geo.dispose(); mat.dispose(); depth.dispose(); }
  // lift: how far the sole raises the foot. heel and ball: where the sole meets the floor when it tips back and when it rolls off, from the ankle. sockTop: the skin below this (rest height) is covered.
  return { mesh, update, shoeCapsules, dispose, lift: P.lift, heel: P.heelEdge, ball: P.hinge, sockTop: sockTop - P.lift, tris: tri.length / 3 * 2, uShoe };
}
// a boot bends less than the bare foot in it: the rest is taken up by rolling onto the upturned toe
const FLEX = 0.8;
