// Cloth made of pattern pieces. Each piece is a grid of points; pieces are sewn by sharing the points along a seam.
// The threads hold their length, shear and bend a little, and everything else is gravity, air, friction and the body.
// Time runs in small steps (about 360 a second) with one pass over the threads in each: that is stiffer and cheaper
// than many passes over one big step.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export function createCloth(o = {}) {
  const pts = [], pieces = [], links = new Map(), bends = new Map(), longs = new Map();
  const G = {
    name: o.name, pieces, thick: o.thick ?? 0.006, mu: o.mu ?? 0.35, drag: o.drag ?? 1.5, squash: o.squash ?? 0.4, n: 0,
    point(x, y, z) { pts.push([x, y, z]); return pts.length - 1; },
    at: i => pts[i],
  };
  const key = (a, b) => a < b ? a * 1e5 + b : b * 1e5 + a, dist = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1], pts[a][2] - pts[b][2]);
  const put = (map, a, b, l, k, give = 1) => { if (a !== b && !map.has(key(a, b))) map.set(key(a, b), [a, b, l, k, give]); };
  // R by C cells. id(r, c) is the point there; ease(r, c) gives how much longer than drawn the cloth is, across and down;
  // give is how much of the cloth's push is left when it is pressed together, down the piece (1 all of it, 0 it bunches up freely);
  // stiff scales the bending; beyond names the points just past an edge, on the piece it is sewn to.
  G.piece = p => {
    const { R, C, id } = p, ease = p.ease || (() => [1, 1]), kb = p.stiff ?? (() => 1), gv = p.give ?? (() => 1), shear = o.shear ?? 0.25, bend = o.bend ?? 0.05;
    const lu = (r, c) => dist(id(r, c), id(r, c + 1)) * ease(r, c)[0], lv = (r, c) => dist(id(r, c), id(r + 1, c)) * ease(r, c)[1];
    p.lu = lu; p.lv = lv;
    for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) {
      const a = id(r, c), k = clamp(bend * kb(r, c), 0, 1), y = gv(r, c);
      if (c < C) put(links, a, id(r, c + 1), lu(r, c), 1);
      if (r < R) put(links, a, id(r + 1, c), lv(r, c), 1, y);
      if (r < R && c < C) {
        const w = (lu(r, c) + lu(r + 1, c)) / 2, h = (lv(r, c) + lv(r, c + 1)) / 2, d0 = dist(a, id(r + 1, c + 1)), d1 = dist(id(r + 1, c), id(r, c + 1)), flat = Math.hypot(w, h), s = flat / Math.sqrt((d0 * d0 + d1 * d1) / 2);
        if ((r + c) & 1) put(links, a, id(r + 1, c + 1), d0 * s, shear, y); else put(links, id(r + 1, c), id(r, c + 1), d1 * s, shear, y);
      }
      if (c + 2 <= C) put(bends, a, id(r, c + 2), lu(r, c) + lu(r, c + 1), k);
      else if (p.wrap && c < C) put(bends, a, id(r, c + 2 - C), lu(r, c) + lu(r, (c + 1) % C), k);
      if (r + 2 <= R) put(bends, a, id(r + 2, c), lv(r, c) + lv(r + 1, c), k, y);
      if (p.long && r + p.long <= R && c < C) { let l = 0; for (let k = 0; k < p.long; k++) l += lv(r + k, c); longs.set(key(a, id(r + p.long, c)) + 1e6, [a, id(r + p.long, c), l, 1]); }   // a thread several cells long that only pulls
    }
    pieces.push(p); return p;
  };
  // bending across a seam, from the point before it to the point after it
  G.fold = (a, m, b, k = 1, give = 1) => put(bends, a, b, (dist(a, m) + dist(m, b)), clamp((o.bend ?? 0.05) * k, 0, 1), give);

  G.finish = () => {
    const n = G.n = pts.length; G.rest = new Float32Array(n * 3); pts.forEach((p, i) => G.rest.set(p, i * 3));
    G.x = Float32Array.from(G.rest); G.p = Float32Array.from(G.rest); G.x0 = Float32Array.from(G.rest); G.free = new Uint8Array(n).fill(1); G.nrm = new Float32Array(n * 3);
    G.pins = { i: [], b: [], k: [] };
    return G;
  };
  // Points that are held: i the points, b the bone that carries each, k 1 for firmly, less for a soft hold.
  G.hold = (i, b, k = 1) => { G.pins.i.push(i); G.pins.b.push(b); G.pins.k.push(k); if (k >= 1) G.free[i] = 0; };
  // Every point is tied to the nearest of the points in from (which are held) by a thread as long as the way there through the
  // cloth. It only ever pulls, so the cloth folds and swings freely but cannot hang lower than it is long.
  G.tether = (from, slack = 1.01) => {
    const far = new Float64Array(G.n).fill(1e9), root = new Int32Array(G.n).fill(-1), next = Array.from({ length: G.n }, () => []), heap = [];
    for (const [a, b, l] of links.values()) { next[a].push([b, l]); next[b].push([a, l]); }
    const push = (d, i) => { let k = heap.push([d, i]) - 1; while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= d) break; heap[k] = heap[u]; k = u; } heap[k] = [d, i]; };
    const pop = () => { const top = heap[0], e = heap.pop(), n = heap.length; if (n) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[k] = heap[c]; k = c; } heap[k] = e; } return top; };
    for (const i of from) { far[i] = 0; root[i] = i; push(0, i); }
    while (heap.length) { const [d, i] = pop(); if (d > far[i]) continue; for (const [j, l] of next[i]) if (d + l < far[j]) { far[j] = d + l; root[j] = root[i]; push(d + l, j); } }
    for (let i = 0; i < G.n; i++) if (G.free[i] && root[i] >= 0) longs.set(i, [root[i], i, far[i] * slack, 1]);
  };
  G.seal = () => {
    const P = G.pins, m = P.i.length; G.pinI = Int32Array.from(P.i); G.pinB = Uint8Array.from(P.b); G.pinK = Float32Array.from(P.k); G.pinA = new Float32Array(m * 3); G.pinT = new Float32Array(m * 3);
    const pack = (map, all) => { const v = [...map.values()].filter(q => all || G.free[q[0]] || G.free[q[1]]), c = v.length, used = [], I = new Int32Array(c), J = new Int32Array(c), L = new Float32Array(c), A = new Float32Array(c), B = new Float32Array(c), K = new Float32Array(c), Q = new Float32Array(c);
      // threads that share no point go side by side, so the processor can work on several at once
      const turn = new Map(); for (const q of v) { let t = 0; while (used[t]?.has(q[0]) || used[t]?.has(q[1])) t++; (used[t] ??= new Set()).add(q[0]).add(q[1]); turn.set(q, t); } v.sort((a, b) => turn.get(a) - turn.get(b));
      v.forEach(([a, b, l, k, give = 1], i) => { const wa = G.free[a], wb = G.free[b], w = wa + wb || 1; I[i] = a * 3; J[i] = b * 3; L[i] = l; A[i] = k * wa / w; B[i] = k * wb / w; K[i] = k; Q[i] = give; }); return { I, J, L, A, B, K, Q, n: c }; };
    G.links = pack(links); G.bends = pack(bends); G.longs = pack(longs);
    const adj = Array.from({ length: G.n }, () => new Set()); for (const map of [links]) for (const [a, b] of map.values()) { adj[a].add(b); adj[b].add(a); }
    G.nearN = 9; G.near = new Int32Array(G.n * 9).fill(-1); adj.forEach((s, i) => { let k = 0; for (const j of s) if (k < 9) G.near[i * 9 + k++] = j; });
    const cap = G.n * 8; G.con = { n: 0, i: new Int32Array(cap), d: new Float32Array(cap * 9) };   // normal, offset at the start, change of offset, how far the surface goes in one step, friction
  };
  return G;
}

function solveLinks(x, c, squash, back) {
  const { I, J, L, A, B, Q, n } = c, by = back ? -1 : 1;
  for (let q = 0, k = back ? n - 1 : 0; q < n; q++, k += by) {
    const a = I[k], b = J[k], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz, l = L[k], l2 = l * l;
    let f = (d2 - l2) / (d2 + l2); if (f < 0) f *= squash * Q[k];
    const fa = f * A[k], fb = f * B[k];
    x[a] += dx * fa; x[a + 1] += dy * fa; x[a + 2] += dz * fa;
    x[b] -= dx * fb; x[b + 1] -= dy * fb; x[b + 2] -= dz * fb;
  }
}
function solveLongs(x, c, back) {
  const { I, J, L, A, B, n } = c, by = back ? -1 : 1;
  for (let q = 0, k = back ? n - 1 : 0; q < n; q++, k += by) {
    const a = I[k], b = J[k], dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz, l = L[k];
    if (d2 <= l * l) continue;
    const f = 1 - l / Math.sqrt(d2), fa = f * A[k], fb = f * B[k];
    x[a] += dx * fa; x[a + 1] += dy * fa; x[a + 2] += dz * fa;
    x[b] -= dx * fb; x[b + 1] -= dy * fb; x[b + 2] -= dz * fb;
  }
}
// the body's surface near each point is a small plane that moves with the body during the frame
function solveContacts(x, p, con, step) {
  const { i, d, n } = con;
  for (let k = 0; k < n; k++) {
    const a = i[k], q = k * 9, nx = d[q], ny = d[q + 1], nz = d[q + 2], C = nx * x[a] + ny * x[a + 1] + nz * x[a + 2] - d[q + 3] - d[q + 4] * step;
    if (C >= 0) continue;
    const most = 0.012 + Math.abs(d[q + 4]), pen = -C < most ? -C : most;
    let X = x[a] + nx * pen, Y = x[a + 1] + ny * pen, W = x[a + 2] + nz * pen;
    const rx = X - p[a] - d[q + 5], ry = Y - p[a + 1] - d[q + 6], rz = W - p[a + 2] - d[q + 7], rn = rx * nx + ry * ny + rz * nz, tx = rx - nx * rn, ty = ry - ny * rn, tz = rz - nz * rn, t2 = tx * tx + ty * ty + tz * tz, hold = d[q + 8] * pen;
    const f = t2 <= hold * hold ? 1 : hold / Math.sqrt(t2);
    x[a] = X - tx * f; x[a + 1] = Y - ty * f; x[a + 2] = W - tz * f;
    if (rn > 0) { p[a] += nx * rn; p[a + 1] += ny * rn; p[a + 2] += nz * rn; }   // pushed out, not thrown out
  }
}
// n steps of h seconds. air is the wind the cloth feels (metres a second), calm is extra damping while it is being settled.
// ride: how far every point is carried along in each step, on top of its own movement (a sudden change of pose).
export function runCloth(G, n, h, air, calm = 0, ride = null) {
  const { x, p, free } = G, N = G.n, keep = Math.exp(-(G.drag + calm) * h), g = -9.81 * h * h, ax = air[0] * h, ay = air[1] * h, az = air[2] * h, most = 9 * h, still = 0.0012 * h;
  const { pinI, pinA, pinT, pinK, roam } = G, m = pinI.length, ratio = G.h ? h / G.h : 1; G.h = h;
  if (Math.abs(ratio - 1) > 1e-4) for (let i = 0; i < N * 3; i++) p[i] = x[i] - (x[i] - p[i]) * ratio;
  for (let s = 0; s < n; s++) {
    const back = (s & 1) === 1, t = (s + 1) / n;   // there and back again, the same way in every frame: taking turns from one frame to the next makes the cloth flicker
    for (let i = 0, a = 0; i < N; i++, a += 3) {
      if (!free[i]) continue;
      let vx = ax + (x[a] - p[a] - ax) * keep, vy = ay + (x[a + 1] - p[a + 1] - ay) * keep, vz = az + (x[a + 2] - p[a + 2] - az) * keep;
      const v2 = vx * vx + vy * vy + vz * vz;
      if (v2 > most * most) { const f = most / Math.sqrt(v2); vx *= f; vy *= f; vz *= f; } else if (v2 < still * still) vx = vy = vz = 0;
      p[a] = x[a]; p[a + 1] = x[a + 1]; p[a + 2] = x[a + 2];
      x[a] += vx; x[a + 1] += vy + g; x[a + 2] += vz;
    }
    if (ride) for (let i = 0; i < N * 3; i++) x[i] += ride[i];
    for (let k = 0; k < m; k++) {
      const a = pinI[k] * 3, j = k * 3, f = pinK[k], tx = pinA[j] + (pinT[j] - pinA[j]) * t, ty = pinA[j + 1] + (pinT[j + 1] - pinA[j + 1]) * t, tz = pinA[j + 2] + (pinT[j + 2] - pinA[j + 2]) * t;
      if (f >= 1) { p[a] = x[a]; p[a + 1] = x[a + 1]; p[a + 2] = x[a + 2]; x[a] = tx; x[a + 1] = ty; x[a + 2] = tz; }
      else { x[a] += (tx - x[a]) * f; x[a + 1] += (ty - x[a + 1]) * f; x[a + 2] += (tz - x[a + 2]) * f; }
    }
    // the yoke: free to slide over the shoulders, but only so far from where it was cut to lie
    if (roam) for (let k = 0; k < roam.i.length; k++) { const a = roam.i[k] * 3, j = k * 3, A = roam.a, T = roam.t, dx = x[a] - A[j] - (T[j] - A[j]) * t, dy = x[a + 1] - A[j + 1] - (T[j + 1] - A[j + 1]) * t, dz = x[a + 2] - A[j + 2] - (T[j + 2] - A[j + 2]) * t, d2 = dx * dx + dy * dy + dz * dz, r = roam.r[k]; if (d2 > r * r) { const f = 0.5 * (r / Math.sqrt(d2) - 1); x[a] += dx * f; x[a + 1] += dy * f; x[a + 2] += dz * f; p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; } }
    solveLongs(x, G.longs, back);
    solveLinks(x, G.bends, 1, back);
    solveLinks(x, G.links, G.squash, back);
    solveContacts(x, p, G.con, s + 1);
    if (ride) for (let i = 0; i < N * 3; i++) p[i] += ride[i];
  }
}

// ---- drawing: each piece is drawn on a grid twice as fine, on a smooth curve through the cloth's points ----
let bufA = new Float32Array(0), bufB = bufA, bufC = bufA;
export function layPiece(p, vo) {   // vo: where this piece's points start in the drawn mesh
  const { R, C, id } = p, W = C + 3, H = R + 3, cid = new Int32Array(W * H).fill(-1), ext = [], b = p.beyond || {};
  const put = (r, c, v) => { cid[(r + 1) * W + c + 1] = v ?? -1; };
  for (let r = 0; r <= R; r++) { for (let c = 0; c <= C; c++) put(r, c, id(r, c)); if (p.wrap) { put(r, -1, id(r, C - 1)); put(r, C + 1, id(r, 1)); } else { if (b.left) put(r, -1, b.left(r)); if (b.right) put(r, C + 1, b.right(r)); } }
  for (let c = 0; c <= C; c++) { if (b.top) put(-1, c, b.top(c)); if (b.bottom) put(R + 1, c, b.bottom(c)); }
  const q = (r, c) => (r + 1) * W + c + 1, need = (r, c, r1, c1, r2, c2) => { if (cid[q(r, c)] < 0) ext.push(q(r, c) * 3, q(r1, c1) * 3, q(r2, c2) * 3); };
  for (let r = 0; r <= R; r++) { need(r, -1, r, 0, r, 1); need(r, C + 1, r, C, r, C - 1); }
  for (let c = -1; c <= C + 1; c++) { need(-1, c, 0, c, 1, c); need(R + 1, c, R, c, R - 1, c); }
  const fw = 2 * C + 1, fh = 2 * R + 1; Object.assign(p, { W, H, cid, ext: Int32Array.from(ext), fw, fh, vo, count: fw * fh, ru: new Float32Array(fw * fh), rv: new Float32Array(fw * fh) });
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const r = Math.min(R, j >> 1), c = Math.min(C, i >> 1); p.ru[j * fw + i] = 1 / p.lu(r, Math.min(c, C - 1)); p.rv[j * fw + i] = 1 / p.lv(Math.min(r, R - 1), c); }
  return p.count;
}
export function drawPiece(p, x, nrm, P, N, F) {
  const { W, H, cid, ext, fw, fh, vo, C, ru, rv } = p, w2 = fw + 2, s = p.flip ? -1 : 1;
  const need = Math.max(W * H * 3, w2 * (fh + 2) * 3); if (bufA.length < need) { bufA = new Float32Array(need); bufB = new Float32Array(need * 2); bufC = new Float32Array(need * 2); }
  const A = bufA, T = bufB, D = bufC;
  for (let k = 0, a = 0; k < W * H; k++, a += 3) { const i = cid[k] * 3; if (i >= 0) { A[a] = x[i]; A[a + 1] = x[i + 1]; A[a + 2] = x[i + 2]; } }
  for (let k = 0; k < ext.length; k += 3) { const a = ext[k], b = ext[k + 1], c = ext[k + 2]; A[a] = 2 * A[b] - A[c]; A[a + 1] = 2 * A[b + 1] - A[c + 1]; A[a + 2] = 2 * A[b + 2] - A[c + 2]; }
  // across
  for (let r = 0; r < H; r++) {
    let t = r * w2 * 3, a = r * W * 3;
    for (let k = 0; k < 3; k++) { T[t + k] = 0.5 * (A[a + k] + A[a + 3 + k]); T[t + (w2 - 1) * 3 + k] = 0.5 * (A[a + (W - 2) * 3 + k] + A[a + (W - 1) * 3 + k]); }
    t += 3; a += 3;
    for (let c = 0; c <= C; c++, a += 3, t += 6) {
      T[t] = A[a]; T[t + 1] = A[a + 1]; T[t + 2] = A[a + 2];
      if (c < C) { T[t + 3] = 0.5625 * (A[a] + A[a + 3]) - 0.0625 * (A[a - 3] + A[a + 6]); T[t + 4] = 0.5625 * (A[a + 1] + A[a + 4]) - 0.0625 * (A[a - 2] + A[a + 7]); T[t + 5] = 0.5625 * (A[a + 2] + A[a + 5]) - 0.0625 * (A[a - 1] + A[a + 8]); }
    }
  }
  // down
  const S = w2 * 3;
  for (let j = -1; j <= fh; j++) {
    const o = (j + 1) * S, r = (j >> 1) + 1, a = r * S;
    if (!(j & 1)) for (let k = 0; k < S; k++) D[o + k] = T[a + k];
    else if (j < 0 || j >= fh) for (let k = 0; k < S; k++) D[o + k] = 0.5 * (T[a + k] + T[a + S + k]);
    else for (let k = 0; k < S; k++) D[o + k] = 0.5625 * (T[a + k] + T[a + S + k]) - 0.0625 * (T[a - S + k] + T[a + 2 * S + k]);
  }
  for (let j = 0, v = vo; j < fh; j++) {
    let a = (j + 1) * S + 3;
    for (let i = 0; i < fw; i++, v++, a += 3) {
      const ux = D[a + 3] - D[a - 3], uy = D[a + 4] - D[a - 2], uz = D[a + 5] - D[a - 1], vx = D[a + S] - D[a - S], vy = D[a + S + 1] - D[a - S + 1], vz = D[a + S + 2] - D[a - S + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = s / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12), q = v * 3, k = v - vo;
      P[q] = D[a]; P[q + 1] = D[a + 1]; P[q + 2] = D[a + 2]; N[q] = nx * l; N[q + 1] = ny * l; N[q + 2] = nz * l;
      // how much shorter than cut the cloth is here, across and down: that much of it stands up in small folds
      F[v * 2] = 1 - Math.sqrt(ux * ux + uy * uy + uz * uz) * ru[k]; F[v * 2 + 1] = 1 - Math.sqrt(vx * vx + vy * vy + vz * vz) * rv[k];
      if (nrm && !(j & 1) && !(i & 1)) { const e = cid[((j >> 1) + 1) * W + (i >> 1) + 1] * 3; nrm[e] = N[q]; nrm[e + 1] = N[q + 1]; nrm[e + 2] = N[q + 2]; }
    }
  }
}
