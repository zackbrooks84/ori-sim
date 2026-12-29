import { createCloth, runCloth, layPiece, drawPiece } from './companion-cloth.js';
import { clothMaterials } from './companion-fabrics.js';
import { binder, pocketPlan, layPockets, drawPockets, createButtons, pinnedButtons, createBelt } from './companion-trims.js';

// The companions' clothes, cut from pattern pieces and sewn on the body as it stands at rest, then left to hang.
// Him: a flannel shirt worn open over a henley, jeans, a leather belt. Her: a long open cardigan over a fitted top, slim jeans.
// The outer garment and the jeans are cloth (companion-cloth.js). The layer under them is a skinned piece of its own.
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export function createClothes(THREE, B) {
  const { FEM, Z, HIP, SH, EL, WR, HP, KN, AN, NECK, aD, aN, core, upperArm, part, bones, breath, group } = B;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = p => [p.x, p.y, p.z];
  const waistY = HIP + 0.088, cuffS = Z.upperArm + Z.forearm - 0.012;

  // ---- the body the clothes are cut for ----
  const trunkD = (x, y, z) => { x = Math.abs(x); return y < HIP + 0.04 ? Math.min(core(x, y, z), part.thigh(x, y, z)) : core(x, y, z); };
  const topD = (x, y, z) => { x = Math.abs(x); return Math.min(core(x, y, z), upperArm(x, y, z)); };
  const legD = (x, y, z) => { x = Math.abs(x); return Math.min(core(x, y, z), part.thigh(x, y, z), part.shin(x, y, z)); };
  function reachTo(D, ox, oy, oz, dx, dy, dz, ease, far = 0.4) { const at = r => D(ox + dx * r, oy + dy * r, oz + dz * r) - ease; let r = far, out = far; for (let k = 0; k < 90; k++) { const d = at(r); if (d < 0) break; out = r; r -= Math.max(d * 0.6, 5e-4); if (r < 0) return 0; } for (let k = 0; k < 8; k++) { const m = (r + out) / 2; if (at(m) < 0) r = m; else out = m; } return out; }
  // the outline of a cut through the body at one height, with cloth stretched over its hollows
  const cuts = new Map();
  function cut(D, y, zc = -0.008) {
    const key = D.name + Math.round(y * 200); let s = cuts.get(key); if (s) return s;
    const N = 72, pt = []; y = Math.round(y * 200) / 200;
    for (let k = 0; k < N; k++) { const t = TAU * k / N, sx = Math.sin(t), cz = Math.cos(t), r = reachTo(D, 0, y, zc, sx, 0, cz, 0); pt.push([sx * r, cz * r]); }
    const sorted = pt.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), side = list => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    const hull = [...side(sorted), ...side(sorted.slice().reverse())], E = hull.map((a, i) => { const b = hull[(i + 1) % hull.length], nx = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(nx, nz) || 1; return [nx / l, nz / l, (a[0] * nx + a[1] * nz) / l]; });
    s = t => { const sx = Math.sin(t), cz = Math.cos(t); let r = 1; for (const e of E) { const c = e[0] * sx + e[1] * cz; if (c > 1e-6) r = Math.min(r, e[2] / c); } return r; };
    cuts.set(key, s); return s;
  }
  const slope = (D, p, e = 0.002) => { const g = [D(p[0] + e, p[1], p[2]) - D(p[0] - e, p[1], p[2]), D(p[0], p[1] + e, p[2]) - D(p[0], p[1] - e, p[2]), D(p[0], p[1], p[2] + e) - D(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1; return g.map(v => v / l); };
  const onto = (D, p, ease) => { const q = [...p]; for (let k = 0; k < 14; k++) { const d = D(...q) - ease; if (Math.abs(d) < 2e-4) break; const g = slope(D, q); for (let i = 0; i < 3; i++) q[i] -= g[i] * d * 0.9; } return q; };
  // onto the body along a line from the middle of the chest: neighbours stay neighbours, so nothing folds over
  const MID = [0, HIP + 0.40, -0.016], chest = (x, y, z) => core(Math.abs(x), y, z), ball = FEM ? 0.034 : 0.040;
  const shoulders = (x, y, z) => Math.min(chest(x, y, z), Math.hypot(Math.abs(x) - SH.x + 0.007, y - SH.y + 0.007, z) - ball);   // the top is cut to go over the round of the shoulder
  const cast = (p, ease, D = chest) => { const d = [p[0] - MID[0], p[1] - MID[1], p[2] - MID[2]], l = Math.hypot(...d), r = reachTo(D, ...MID, d[0] / l, d[1] / l, d[2] / l, ease, 0.36); return MID.map((v, i) => v + d[i] / l * r); };
  // even out a grid laid on the chest; keep(r, c) says which points stay put, edge(r, c) which only slide along their column
  function even(G, id, R, C, ease, keep, edge, wrap, D) { for (let k = 0; k < 40; k++) for (let r = 0; r <= R; r++) for (let c = 0; c < (wrap ? C : C + 1); c++) { if (keep(r, c)) continue; const n = edge?.(r, c) ? [id(r - 1, c), id(r + 1, c)] : [id(r - 1, c), id(r + 1, c), id(r, wrap ? (c + C - 1) % C : c - 1), id(r, c + 1)], m = [0, 1, 2].map(i => n.reduce((s, q) => s + G.at(q)[i], 0) / n.length); G.at(id(r, c)).splice(0, 3, ...cast(m, ease(r), D)); } }
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // Which way is out for each point as it was cut. A point caught inside the body is brought back out on this side, never through the far one.
  const axisSide = (a, b, x, y, z) => { const m = x < 0 ? -1 : 1, u = [b.x - a.x, b.y - a.y, b.z - a.z], p = [x * m - a.x, y - a.y, z - a.z], t = (u[0] * p[0] + u[1] * p[1] + u[2] * p[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2), q = [0, 1, 2].map(i => p[i] - u[i] * t), l = Math.hypot(...q) || 1; return [q[0] / l * m, q[1] / l, q[2] / l]; };
  function sides(G, f) { G.side = new Float32Array(G.n * 3); for (let i = 0; i < G.n; i++) G.side.set(f(...G.rest.subarray(i * 3, i * 3 + 3), i), i * 3); }

  // ---- the outer top: body, two fronts, back, two sleeves; the front stays open ----
  function cutTop() {
    const S = FEM
      ? { name: 'open cardigan', pit: SH.y - 0.112, back: HIP - 0.300, side: HIP - 0.300, front: HIP - 0.300, rows: 27, up: 8, nf: 5, ku: 8, nb: 16, sleeve: 25, edge: [0.052, 0.062], neck: 0.064, ease: 0.016, hipEase: 0.017, hang: 0.35, arm: [0.0520, 0.0475, 0.0430, 0.033], thick: 0.012, mu: 0.45, drag: 3.4, bend: 0.11, shear: 0.16, squash: 0.35, slack: 1.0, grip: 0.030, takeIn: 0.15, takeFrom: [0.15, 0.55] }
      : { name: 'flannel shirt', pit: SH.y - 0.114, back: HIP - 0.120, side: HIP - 0.040, front: HIP - 0.095, rows: 21, up: 8, nf: 5, ku: 8, nb: 16, sleeve: 26, edge: [0.050, 0.058], neck: 0.081, ease: 0.015, hipEase: 0.009, hang: 0.25, arm: [0.0575, 0.0525, 0.0460, 0.035], thick: 0.011, mu: 0.35, drag: 3.4, bend: 0.10, shear: 0.2, squash: 0.4, slack: 1.0, grip: 0.030, takeIn: 0.14, takeFrom: [0.5, 0.85] };
    const G = createCloth(S), { nf, ku, nb, rows: Rb, up: Rp } = S, C = 2 * nf + 2 * ku + nb, cc = C / 2;
    // how wide each column sits, worked out on the cut under the arms
    const r0 = t => cut(core, S.pit)(t) + S.ease, findX = (want, a, b) => { for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (Math.sin(m) * r0(m) < want) a = m; else b = m; } return (a + b) / 2; };
    let tSide = 0; for (let t = 0, m = 0; t < Math.PI; t += 0.01) if (Math.sin(t) * r0(t) > m) { m = Math.sin(t) * r0(t); tSide = t; }
    const xArm = 0.86 * Math.sin(tSide) * r0(tSide), tE = findX(S.edge[0], 0, tSide), tF = findX(xArm, 0, tSide), tB = findX(xArm, Math.PI, tSide);
    const along = (a, b, n) => { const N = 200, s = [0]; let q = null; for (let k = 0; k <= N; k++) { const t = lerp(a, b, k / N), p = [Math.sin(t) * r0(t), Math.cos(t) * r0(t)]; if (q) s.push(s.at(-1) + Math.hypot(p[0] - q[0], p[1] - q[1])); q = p; } return Array.from({ length: n + 1 }, (_, i) => { const w = s[N] * i / n; let k = 0; while (k < N && s[k + 1] < w) k++; return lerp(a, b, (k + (w - s[k]) / (s[k + 1] - s[k] || 1)) / N); }); };
    const half = [...along(tE, tF, nf), ...along(tF, tB, ku).slice(1), ...along(tB, Math.PI, nb / 2).slice(1)], th = Array.from({ length: C + 1 }, (_, c) => c <= cc ? half[c] : TAU - half[C - c]);
    const hemOf = t => { const k = Math.cos(t), s = Math.abs(Math.sin(t)); return lerp(k > 0 ? S.front : S.back, S.side, step(0.72, 0.99, s)); };
    const chestY = HIP + (FEM ? 0.39 : 0.40), radius = (t, y) => { let r = cut(trunkD, y)(t), top = 0; for (let h = Math.max(y, HIP + 0.02); h <= Math.min(S.pit, chestY); h += 0.03) top = Math.max(top, cut(trunkD, h)(t)); if (top > r) r = lerp(r, top, S.hang); return r + lerp(S.ease, S.hipEase, step(S.pit, HIP + 0.05, y)); };
    const ids = []; for (let r = 0; r <= Rb; r++) { ids.push([]); for (let c = 0; c <= C; c++) { const t = th[c], y = lerp(S.pit, hemOf(t), r / Rb), R = radius(t, y); let x = Math.sin(t) * R; if (c === 0 || c === C) x = (c ? -1 : 1) * lerp(S.edge[0], S.edge[1], r / Rb); ids[r].push(G.point(x, y, Math.cos(t) * R - 0.008)); } }
    const body = (r, c) => ids[r][c], P = i => G.at(i);
    const u0 = [0]; for (let c = 1; c <= C; c++) u0.push(u0[c - 1] + Math.hypot(...[0, 2].map(k => P(body(0, c))[k] - P(body(0, c - 1))[k]))); const mid = u0[cc];
    // the shoulder seam and the neck opening
    const xs = SH.x + (FEM ? 0.010 : 0.014), seamZ = -0.012, topAt = x => { let y = SH.y + 0.14; for (let k = 0; k < 60; k++) { const d = shoulders(x, y, seamZ) - 0.007; if (d < 2e-4) break; y -= Math.max(d * 0.7, 3e-4); } return [x, y, seamZ]; };
    const seam = Array.from({ length: nf + 1 }, (_, c) => topAt(lerp(S.neck, xs, c / nf)));   // c = 0 at the neck
    const seamId = [1, -1].map(m => seam.map(q => G.point(q[0] * m, q[1], q[2])));
    const lift = r => lerp(S.ease, 0.010, step(0, 0.7, r / Rp)), rise = (r, s, e) => cast(mix3(s, e, r / Rp), lift(r), shoulders);
    const front = [1, -1].map((m, k) => { const col = c => m > 0 ? c : C - c, g = [];   // c counts from the front edge to the armhole
      for (let r = 0; r <= Rp; r++) { g.push([]); for (let c = 0; c <= nf; c++) { if (r === 0) { g[r].push(body(0, col(c))); continue; } if (r === Rp) { g[r].push(seamId[k][c]); continue; }
        const s = P(body(0, c)), q = rise(r, s, seam[c]); g[r].push(G.point(q[0] * m, q[1], q[2])); } }
      const id = (r, c) => g[r][c]; even(G, id, Rp, nf, lift, r => r === 0 || r === Rp, (r, c) => c === 0 || c === nf, false, shoulders); return id; });
    const backG = []; for (let r = 0; r <= Rp; r++) { backG.push([]); for (let b = 0; b <= nb; b++) { const c = nf + ku + b; if (r === 0) { backG[r].push(body(0, c)); continue; }
      const m = b <= nb / 2 ? 1 : -1, q = Math.min(b, nb - b); if (r === Rp && q <= nf) { backG[r].push(seamId[m > 0 ? 0 : 1][nf - q]); continue; }
      const s = P(body(0, nf + ku + q)); let e; if (q <= nf) e = seam[nf - q]; else { const w = (q - nf) / (nb / 2 - nf), a = w * Math.PI / 2; e = onto(core, [S.neck * Math.cos(a), lerp(seam[0][1], HIP + (FEM ? 0.542 : 0.556), Math.sin(a)), seamZ - (FEM ? 0.050 : 0.056) * Math.sin(a)], 0.008); }
      const v = r === Rp ? e : rise(r, s, e); backG[r].push(G.point(v[0] * m, v[1], v[2])); } }
    const back = (r, c) => backG[r][c]; even(G, back, Rp, nb, lift, r => r === 0 || r === Rp, (r, c) => c === 0 || c === nb, false, shoulders);
    // sleeves, sewn into the armholes
    const N = ku + 2 * Rp, Rs = S.sleeve, sleeves = [1, -1].map((m, k) => {
      const loop = []; for (let i = 0; i <= ku; i++) loop.push(body(0, m > 0 ? nf + i : C - nf - i)); for (let r = 1; r <= Rp; r++) loop.push(back(r, m > 0 ? 0 : nb)); for (let r = Rp - 1; r >= 1; r--) loop.push(front[k](r, nf));
      const lp = loop.map(i => { const q = P(i), x = q[0] * m - SH.x, y = q[1] - SH.y; return { s: x * aD[0] + y * aD[1], a: x * aN[0] + y * aN[1], b: q[2] }; });
      const g = [loop], full = Z.upperArm + Z.forearm, rad = s => s < Z.upperArm ? lerp(S.arm[0], S.arm[1], clamp(s / Z.upperArm, 0, 1)) : lerp(S.arm[1], S.arm[2], (s - Z.upperArm) / Z.forearm);
      for (let j = 1; j <= Rs; j++) { g.push([]); for (let i = 0; i < N; i++) { const last = j - (Rs - 3), t = last > 0 ? 1 : j / (Rs - 3), from = lp[i], end = cuffS - 0.054, s = last > 0 ? end + 0.018 * last : lerp(from.s, end, t), w = step(0, 0.17, t), psi = Math.PI + (i - ku / 2) * TAU / N;
        const r = lerp(rad(s), S.arm[3], last > 0 ? 1 : step(1 - 6 / Rs, 1, t) * 0.75), a = lerp(from.a, r * Math.cos(psi), w), b = lerp(from.b, r * Math.sin(psi), w);
        g[j].push(G.point((SH.x + aD[0] * s + aN[0] * a) * m, SH.y + aD[1] * s + aN[1] * a, b)); } }
      return { id: (r, c) => g[r][c % N], psi: c => Math.PI + (c - ku / 2) * TAU / N, inner: i => { i %= N; if (i <= ku) return body(1, m > 0 ? nf + i : C - nf - i); if (i <= ku + Rp) return back(i - ku, m > 0 ? 1 : nb - 1); return front[k](N - i, nf - 1); }, full };
    });
    // the pieces themselves
    const len = (id, r, c, d) => { const a = P(id(r, c)), b = P(id(r + d, c)); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    const hemBand = r => r > Rb - 2 ? 2 : 1, slack = S.slack;
    const vb = [0]; for (let r = 0; r < Rb; r++) vb.push(vb[r] + len(body, r, cc, 1));
    const vp = [0]; for (let r = 0; r < Rp; r++) vp.push(vp[r] - len(back, r, 4, 1));
    const pieces = {};
    pieces.body = G.piece({ kind: 'body', R: Rb, C, id: body, stiff: (r, c) => r >= Rb - 4 ? 9 : (c < 3 || c > C - 4) ? 5 : 1, ease: (r, c) => { const k = c <= cc ? c : C - c; return [lerp(1.0, 1.008, r / Rb) - (k >= nf && k < nf + ku ? 0.20 * (1 - step(0, 9, r)) : 0) - (k >= nf + 2 ? S.takeIn * step(S.takeFrom[0], S.takeFrom[1], r / Rb) : 0), 1]; }, beyond: { top: c => c <= nf ? front[0](1, c) : c < nf + ku ? sleeves[0].id(1, c - nf) : c <= nf + ku + nb ? back(1, c - nf - ku) : c < C - nf ? sleeves[1].id(1, C - nf - c) : front[1](1, C - c) }, uv: (r, c) => [u0[c] - mid, vb[r]], edge: (r, c) => [Math.min(c <= nf ? u0[c] - u0[0] : 1, c >= C - nf ? u0[C] - u0[c] : 1), vb[Rb] - vb[r]], lips: ['bottom', 'left', 'right'] });
    [0, 1].forEach(k => { const m = k ? -1 : 1;
      pieces['front' + k] = G.piece({ kind: 'front', R: Rp, C: nf, id: front[k], ease: (r, c) => [c >= nf - 2 ? 1.08 : 1, c >= nf - 1 ? 0.93 : 1], beyond: { bottom: c => back(Rp - 1, m > 0 ? nf - c : nb - nf + c), top: c => body(1, m > 0 ? c : C - c), right: r => r === 0 ? body(0, m > 0 ? nf + 1 : C - nf - 1) : r === Rp ? sleeves[k].id(1, ku + Rp) : sleeves[k].id(1, N - r) }, uv: (r, c) => [(u0[c] - mid) * m, vp[r]], edge: (r, c) => [u0[c] - u0[0], 1], seams: { bottom: 1, right: 1 }, lips: ['left'] }); });
    pieces.back = G.piece({ kind: 'back', R: Rp, C: nb, id: back, ease: (r, b) => [b < 2 || b >= nb - 2 ? 1.08 : 1, b < 2 || b > nb - 2 ? 0.93 : 1.01], beyond: { top: c => body(1, nf + ku + c), bottom: c => c <= nf ? front[0](Rp - 1, nf - c) : c >= nb - nf ? front[1](Rp - 1, c - nb + nf) : null, left: r => r === 0 ? body(0, nf + ku - 1) : sleeves[0].id(1, ku + r), right: r => r === 0 ? body(0, nf + ku + nb + 1) : sleeves[1].id(1, ku + r) }, uv: (r, c) => [u0[nf + ku + c] - mid, vp[r]], edge: () => [1, 1], seams: { bottom: 1, left: 1, right: 1 } });
    [0, 1].forEach(k => { const m = k ? -1 : 1, sl = sleeves[k], su = [0]; for (let j = 0; j < Rs; j++) { let l = 0; for (let i = 0; i < N; i++) l += len(sl.id, j, i, 1) / N; su.push(su[j] + l); } const circ = TAU * S.arm[0];
      pieces['sleeve' + k] = G.piece({ kind: 'sleeve', m, long: 5, R: Rs, C: N, wrap: true, id: sl.id, stiff: r => r >= Rs - 4 ? 4 : r >= Rs - 11 ? 2.5 : 1, ease: (r, c) => { const under = step(ku / 2 + 3, 1, Math.abs(c - ku / 2)); return [r < 5 ? 1.03 : 1, r >= Rs - 3 ? 1 : (r < 6 ? 1 + 0.05 * Math.max(under, r < 3 ? 0.35 : 0) : 1) * slack]; }, beyond: { top: sl.inner }, uv: (r, c) => [(c / N - 0.5) * circ, su[r]], edge: r => [1, su[Rs] - su[r]], seams: { top: 1 }, lips: ['bottom'] }); });
    // seams bend too
    for (const k of [0, 1]) { for (let c = 0; c <= nf; c++) { G.fold(front[k](Rp - 1, c), seamId[k][c], back(Rp - 1, k ? nb - nf + c : nf - c), 2); G.fold(front[k](1, c), body(0, k ? C - c : c), body(1, k ? C - c : c)); } for (let i = 0; i < N; i++) { const up = step(N * 0.30, N * 0.48, Math.abs(i - ku / 2)); G.fold(sleeves[k].inner(i), sleeves[k].id(0, i), sleeves[k].id(1, i), 1 + (FEM ? 1.5 : 9) * up); G.fold(sleeves[k].id(0, i), sleeves[k].id(1, i), sleeves[k].id(2, i), 1 + 5 * up); } }
    for (let b = 1; b < nb; b++) G.fold(back(1, b), body(0, nf + ku + b), body(1, nf + ku + b));

    // the neck opening, from the left front up round the back to the right front
    const down = FEM ? 2 : 3, neck = []; for (let r = Rp - down; r <= Rp; r++) neck.push(front[0](r, 0)); for (let b = nf + 1; b < nb - nf; b++) neck.push(back(Rp, b)); for (let r = Rp; r >= Rp - down; r--) neck.push(front[1](r, 0));
    const held = [];
    if (!FEM) {   // a collar: a stand, folded over into a leaf
      const m = neck.length - 1, g = [neck, [], [], [], []];
      neck.forEach((id, k) => { const p = P(id), a = P(neck[Math.max(0, k - 1)]), b = P(neck[Math.min(m, k + 1)]), n = slope((x, y, z) => core(Math.abs(x), y, z), p), t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let w = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]; const l = Math.hypot(...w); w = w.map(v => v / l); if (w[0] * p[0] + w[2] * (p[2] - NECK.z) < 0) w = w.map(v => -v);
        const end = Math.min(k, m - k), f = step(4, 0, end), s = lerp(1, 0.45, f);
        const put = (up, nn, ww, j) => { const q = [0, 1, 2].map(i => p[i] + n[i] * nn + w[i] * ww + (i === 1 ? up : 0)), far = [0, 0, 0.015, 0.021, 0.021][j], d = core(Math.abs(q[0]), q[1], q[2]); if (d < far) { const o = slope((x, y, z) => core(Math.abs(x), y, z), q); for (let i = 0; i < 3; i++) q[i] += o[i] * (far - d); } g[j].push(G.point(...q)); };
        put(0.015 * s, 0.007, -0.002, 1); put(0.021 * s, 0.014, 0.005, 2); put(0.009 * s, 0.018, 0.022, 3); put(-0.005 * s, 0.013, 0.043 + 0.020 * step(2, 0, end), 4); });
      const id = (r, c) => g[r][c], uc = [0]; for (let k = 1; k <= m; k++) uc.push(uc[k - 1] + 0.024);
      pieces.collar = G.piece({ kind: 'collar', R: 4, C: m, id, stiffAll: true, uv: (r, c) => [uc[c] - uc[m] / 2, r * 0.018], edge: (r, c) => [Math.min(uc[c], uc[m] - uc[c]), (4 - r) * 0.018], lips: ['bottom', 'left', 'right'] });
      for (let r = 1; r <= 4; r++) for (let c = 0; c <= m; c++) held.push([id(r, c), 1, 1]);
    }
    neck.forEach((i, k) => held.push([i, 1, FEM && (k < 1 || k > neck.length - 2) ? 0.15 : 1]));
    for (const k of [0, 1]) { for (let c = 1; c < nf; c++) held.push([seamId[k][c], 1, c < 3 ? 0.05 : 0.012]); for (let i = 0; i < N; i++) for (let j = 1; j <= 3; j++) held.push([sleeves[k].id(Rs - 3 + j, i), k ? 10 : 4, 0.15]); }
    G.finish(); for (const h of held) G.hold(...h); G.tether(neck.filter(i => !G.free[i]));
    // what each point can touch: 0 to 5 left upper arm, forearm, hand, thigh, shin, calf; 6 to 11 the same on the right
    const touch = Array.from({ length: G.n }, () => new Set());
    for (let r = 0; r <= Rb; r++) for (let c = 0; c <= C; c++) { const s = touch[body(r, c)], left = c <= cc + 2, right = c >= cc - 2, y = P(body(r, c))[1]; if (left) { s.add(0); s.add(1); s.add(2); } if (right) { s.add(6); s.add(7); s.add(8); } if (y < HIP + 0.10) { s.add(3); s.add(9); } }
    for (const k of [0, 1]) { for (let r = 0; r <= Rp; r++) for (let c = 0; c <= nf; c++) touch[front[k](r, c)].add(k ? 6 : 0); for (let r = 0; r <= Rs; r++) for (let i = 0; i < N; i++) { const s = touch[sleeves[k].id(r, i)]; s.add(k ? 6 : 0); if (r > 6) s.add(k ? 7 : 1); if (r > Rs - 5) s.add(k ? 8 : 2); } }
    for (let r = 0; r <= Rp; r++) for (let b = 0; b <= nb; b++) touch[back(r, b)].add(b < nb / 2 ? 0 : 6);
    G.touch = touch; G.shape = pieces; G.style = S;
    // over the henley or top; the sleeves lie on the arms themselves
    G.off = new Float32Array(G.n).fill(S.thick); G.trunk = new Uint8Array(G.n).fill(1); G.layer = new Uint8Array(G.n);
    const tube = new Uint8Array(G.n); for (const k of [0, 1]) for (let r = 4; r <= Rs; r++) for (let i = 0; i < N; i++) tube[sleeves[k].id(r, i)] = 1;
    for (let r = 0; r <= Rb; r++) for (let c = 0; c <= C; c++) if (P(body(r, c))[1] < waistY + 0.12) G.layer[body(r, c)] = 1;
    for (const k of [0, 1]) { for (let r = 0; r <= Rs; r++) for (let i = 0; i < N; i++) if (r || Math.abs(i - ku / 2) > N * 0.3) G.off[sleeves[k].id(r, i)] = FEM ? 0.007 : 0.006; for (let r = Rp - 2; r <= Rp; r++) for (let c = 0; c <= nf; c++) { G.off[front[k](r, c)] = 0.007; G.off[back(r, k ? nb - c : c)] = 0.007; } }
    for (const k of [0, 1]) for (let r = Rs - 9; r <= Rs; r++) for (let i = 0; i < N; i++) G.trunk[sleeves[k].id(r, i)] = 0;
    sides(G, (x, y, z, i) => tube[i] ? axisSide(SH, WR, x, y, z) : slope(shoulders, [x, y, z])); G.tube = tube;
    return G;
  }

  // ---- jeans: a hip piece, two legs, joined under the crotch ----
  function cutJeans() {
    const S = FEM ? { name: 'jeans', thick: 0.004, mu: 0.3, drag: 2.6, bend: 0.10, shear: 0.3, squash: 0.45, r: [0.097, 0.084, 0.0625, 0.0635, 0.0725], ease: 0.006, long: 1.012, cuff: 0.030 }
      : { name: 'jeans', thick: 0.004, mu: 0.3, drag: 2.6, bend: 0.12, shear: 0.3, squash: 0.45, r: [0.100, 0.091, 0.0720, 0.0700, 0.0800], ease: 0.009, long: 1.014, cuff: 0.030 };
    const G = createCloth(S), A = 18, K = 7, Rh = 8, Rl = 36, C = 2 * A, N = A + K + 1, forkY = HIP - 0.080;
    const hipR = (t, y) => { const w = cut(trunkD, y)(t), e = lerp(S.ease, 0.0035, step(waistY - 0.07, waistY - 0.03, y)); if (Math.cos(t) < 0 && Math.abs(Math.sin(t)) < 0.35) { const own = reachTo(core, 0, y, -0.008, Math.sin(t), 0, Math.cos(t), 0); return lerp(w, own, 0.35 * step(0.35, 0, Math.abs(Math.sin(t)))) + e; } return w + e; };
    const th = (() => { const y = HIP, M = 400, s = [0]; let q = null; for (let k = 0; k <= M; k++) { const t = Math.PI * k / M, r = hipR(t, y), p = [Math.sin(t) * r, Math.cos(t) * r]; if (q) s.push(s.at(-1) + Math.hypot(p[0] - q[0], p[1] - q[1])); q = p; } return Array.from({ length: A + 1 }, (_, i) => { const w = s[M] * i / A; let k = 0; while (k < M && s[k + 1] < w) k++; return Math.PI * (k + (w - s[k]) / (s[k + 1] - s[k] || 1)) / M; }); })();
    const hip = []; for (let r = 0; r <= Rh; r++) { hip.push([]); const y = r < 3 ? waistY - 0.019 * r : lerp(waistY - 0.038, forkY, (r - 2) / (Rh - 2)); for (let c = 0; c < C; c++) { const m = c <= A ? 1 : -1, t = th[c <= A ? c : C - c], R = hipR(t, y); hip[r].push(G.point(Math.sin(t) * R * m, y - (r === Rh ? 0.008 * step(2.2, 3.1, t) : 0), Math.cos(t) * R - 0.008)); } }
    const hid = (r, c) => hip[r][((c % C) + C) % C], P = i => G.at(i);
    const f = P(hid(Rh, 0)), b = P(hid(Rh, A)), under = []; for (let k = 1; k <= K; k++) { const t = k / (K + 1), z = lerp(b[2], f[2], t); under.push(G.point(0, lerp(b[1], f[1], t) - 0.022 * Math.sin(Math.PI * t) ** 0.7, z)); }
    const hemY = AN.y - 0.038, legs = [1, -1].map(m => {
      const g = [[]]; for (let c = 0; c <= A; c++) g[0].push(hid(Rh, m > 0 ? c : -c)); for (let k = 0; k < K; k++) g[0].push(under[k]);
      // rows lie closer together at the knee and near the hem, where the folds are
      const dens = y => 1 + 0.55 * Math.exp(-(((y - KN.y) / 0.075) ** 2)) + 0.7 * step(AN.y + 0.17, AN.y + 0.05, y), ys = (() => { const M = 300, s = [0]; for (let k = 1; k <= M; k++) s.push(s[k - 1] + dens(lerp(forkY, hemY, k / M))); return Array.from({ length: Rl + 1 }, (_, j) => { const w = s[M] * j / Rl; let k = 0; while (k < M && s[k + 1] < w) k++; return lerp(forkY, hemY, (k + (w - s[k]) / (s[k + 1] - s[k] || 1)) / M); }); })();
      const iC = A + (K + 1) / 2;
      for (let j = 1; j <= Rl; j++) { g.push([]); const y = ys[j], t = y > KN.y ? (HP.y - y) / (HP.y - KN.y) : (KN.y - y) / (KN.y - AN.y), cx = y > KN.y ? lerp(HP.x, KN.x, t) : lerp(KN.x, AN.x, t), cz = y > KN.y ? lerp(HP.z, KN.z, t) : lerp(KN.z, AN.z, t), R = S.r, prof = y > KN.y ? (t < 0.5 ? lerp(R[0], R[1], t * 2) : lerp(R[1], R[2], t * 2 - 1)) : (t < 0.5 ? lerp(R[2], R[3], t * 2) : lerp(R[3], R[4], t * 2 - 1));
        for (let i = 0; i < N; i++) { const a = Math.PI * 1.5 + (i - iC) * TAU / N, sx = Math.sin(a), sz = Math.cos(a); let r = Math.max(prof, y > AN.y + 0.06 ? reachTo((x, yy, z) => x < 0 ? 1 : legD(x, yy, z), cx, y, cz, sx, 0, sz, 0, 0.17) + S.ease : 0); if (sx < 0) r = Math.min(r, (cx - 0.005) / -sx);
          const w = step(0, 5, j), up = (FEM ? 0.048 : 0.034) * step(-0.35, 0.95, sz) * step(AN.y + 0.30, hemY, y), from = P(g[0][i]), x = cx + sx * r, z = cz + sz * r; const rx = lerp(Math.abs(from[0]) + (cx - HP.x), x, w), rz = lerp(from[2], z, w), ry = lerp(from[1] - (forkY - y), y, step(0, 7, j)) + up; /* up: the front is cut shorter than the back, because it lies on the foot */ g[j].push(G.point(Math.max(0.004, rx) * m, ry, rz)); } }
      return (r, c) => g[r][((c % N) + N) % N]; });
    // where the thigh folds up against the belly the denim bunches into small creases instead of rolling over: along the front, from just under the waistband to the top of the thigh
    const front = c => step(11, 7, Math.min(((c % C) + C) % C, C - ((c % C) + C) % C)), legFront = c => { c = ((c % N) + N) % N; return c <= A ? step(11, 7, c) : 1 - 0.5 * (N - c < K / 2 ? 0 : 1); };
    const giveHip = (r, c) => 1 - 0.94 * front(c) * step(1.5, 3, r), giveLeg = (r, c) => 1 - 0.94 * legFront(c) * step(7, 3, r);
    const pieces = {}, len = (id, r, c, d) => { const a = P(id(r, c)), e = P(id(r + d, c)); return Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]); };
    const hu = [0]; for (let c = 0; c < C; c++) { const a = P(hid(5, c)), e = P(hid(5, c + 1)); hu.push(hu[c] + Math.hypot(a[0] - e[0], a[2] - e[2])); } const hv = [0]; for (let r = 0; r < Rh; r++) hv.push(hv[r] + len(hid, r, A >> 1, 1));
    pieces.hip = G.piece({ kind: 'hip', R: Rh, C, wrap: true, id: hid, give: giveHip, stiff: r => r < 3 ? 4 : 1, ease: (r, c) => { const m = Math.min(c, Math.abs(c - A), C - c); return [r < 3 ? 1 : 1.01, 1.02 + 0.05 * step(4, 0, m)]; }, beyond: { bottom: c => legs[c <= A ? 0 : 1](1, c <= A ? c : C - c) }, uv: (r, c) => [hu[c], hv[r]], edge: () => [1, 1], lips: ['top'] });
    legs.forEach((id, k) => { const lv = [hv[Rh]]; for (let r = 0; r < Rl; r++) lv.push(lv[r] + len(id, r, A >> 1, 1)); const w = TAU * (S.r[0] + S.r[2]) / 2;
      pieces['leg' + k] = G.piece({ kind: 'leg', m: k ? -1 : 1, R: Rl, C: N, wrap: true, id, give: giveLeg, stiff: r => r >= Rl - 4 ? 5 : 1, ease: r => [1.0, r < 14 ? 1.015 : r > Rl - 7 ? 1.0 : S.long], beyond: { top: c => { c = ((c % N) + N) % N; return c <= A ? hid(Rh - 1, k ? -c : c) : legs[1 - k](1, c); } }, uv: (r, c) => [(c / N) * w, lv[r]], edge: r => [1, lv[Rl] - lv[r]], lips: ['bottom'] }); });
    for (const k of [0, 1]) for (let c = 0; c <= A; c++) G.fold(hid(Rh - 1, k ? -c : c), hid(Rh, k ? -c : c), legs[k](1, c), 1, giveHip(Rh, c));
    // the hem is folded double and sewn through: too stiff to turn under where it lands on the foot
    for (const id of legs) for (let c = 0; c < N; c++) { G.fold(id(Rl - 6, c), id(Rl - 3, c), id(Rl, c), 5); G.fold(id(Rl - 8, c), id(Rl - 5, c), id(Rl - 2, c), 3); G.fold(id(Rl, c), id(Rl, c + 2), id(Rl, c + 4), 2); }
    G.finish(); for (let r = 0; r < 3; r++) for (let c = 0; c < C; c++) G.hold(hid(r, c), 0, 1);
    G.tether(hip[2]);
    const touch = Array.from({ length: G.n }, () => new Set()); G.half = new Int8Array(G.n); G.trunk = new Uint8Array(G.n); G.layer = new Uint8Array(G.n); G.off = new Float32Array(G.n).fill(S.thick);
    for (let r = 0; r <= Rh; r++) for (let c = 0; c < C; c++) { const i = hid(r, c), x = P(i)[0]; G.trunk[i] = 1; if (x > -0.05) touch[i].add(3); if (x < 0.05) touch[i].add(9); }
    for (const i of under) { G.trunk[i] = 1; touch[i].add(3); touch[i].add(9); }
    legs.forEach((id, k) => { const o = k * 6; for (let r = 1; r <= Rl; r++) for (let c = 0; c < N; c++) { const i = id(r, c), s = touch[i]; s.add(3 + o); if (r < 9) G.trunk[i] = 1; if (r > 10) { s.add(4 + o); s.add(5 + o); } if (P(i)[1] < AN.y + 0.17) for (let q = 0; q < 6; q++) s.add(12 + k * 6 + q); if (r < 22 && c > A - 3 || c < 3 && r < 22) G.half[i] = k ? -1 : 1; } });
    const tube = G.tube = new Uint8Array(G.n); legs.forEach(id => { for (let r = 6; r <= Rl; r++) for (let c = 0; c < N; c++) tube[id(r, c)] = 1; });
    sides(G, (x, y, z, i) => tube[i] ? (y > KN.y ? axisSide(HP, KN, x, y, z) : axisSide(KN, AN, x, y, z)) : slope(chest, [x, y, z]));
    G.touch = touch; G.shape = pieces; G.style = S; G.size = { A, K, Rh, Rl, N, C, hu, hv, hid, legs, girth: TAU * (S.r[0] + S.r[2]) / 2 };
    return G;
  }

  // ---- the layer under it: a fitted top tucked into the jeans, skinned to the trunk ----
  const neckRim = t => { const f = 0.5 + 0.5 * Math.cos(t); return FEM ? [lerp(HIP + 0.548, HIP + 0.497, f ** 1.3), 0.066] : [lerp(HIP + 0.560, HIP + 0.528, f ** 1.3), 0.062]; };
  // How far the layer hangs off the body, by angle and height: from the fullest part of the chest it falls nearly straight, and is gathered in again at the belt.
  const HANG = { y0: waistY - 0.03, y1: HIP + 0.43, ny: 32, nt: 48 }; {
    const { y0, y1, ny, nt } = HANG, full = HIP + 0.41, own = new Float32Array(ny * nt), wide = new Float32Array(ny * nt); HANG.own = own; HANG.wide = wide;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nt; i++) { const y = lerp(y0, y1, j / (ny - 1)), t = TAU * i / nt; own[j * nt + i] = reachTo(core, 0, y, -0.008, Math.sin(t), 0, Math.cos(t), 0); let w = cut(core, y)(t); const loose = step(waistY, waistY + 0.10, y); for (let h = y + 0.01; h <= full; h += 0.01) w = Math.max(w, lerp(w, cut(core, h)(t) - (FEM ? 0.10 : 0.30) * (h - y), 0.95 * loose)); wide[j * nt + i] = w; }
    for (let k = 0; k < 14; k++) { const was = wide.slice(); for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nt; i++) wide[j * nt + i] = Math.max(own[j * nt + i], (was[j * nt + i] * 2 + was[(j - 1) * nt + i] + was[(j + 1) * nt + i] + was[j * nt + (i + 1) % nt] + was[j * nt + (i + nt - 1) % nt]) / 6); }
  }
  const hangAt = (a, t, y) => { const { y0, y1, ny, nt } = HANG, v = clamp((y - y0) / (y1 - y0), 0, 1) * (ny - 1), u = ((t / TAU % 1) + 1) % 1 * nt, j = Math.min(ny - 2, v | 0), i = u | 0, f = v - j, g = u - i, q = (jj, ii) => a[jj * nt + ii % nt]; return lerp(lerp(q(j, i), q(j, i + 1), g), lerp(q(j + 1, i), q(j + 1, i + 1), g), f); };
  const worn = (x, y, z) => Math.min(core(Math.abs(x), y, z), 0.85 * (Math.hypot(x, z + 0.008) - hangAt(HANG.wide, Math.atan2(x, z + 0.008), y) + 0.7 * Math.max(0, y - HANG.y1, HANG.y0 - y)));   // the body with this layer's hang on it
  function cutUnder() {
    const S = { name: FEM ? 'cream top' : 'henley' }, G = createCloth(S), C = 48, R = 32, low = 24, e = 0.004, y0 = waistY - 0.03, y1 = HIP + 0.40, id = [];
    for (let r = 0; r <= R; r++) { id.push([]); for (let c = 0; c < C; c++) { const t = TAU * c / C; let p;
      const wall = y => { const w = reachTo(worn, 0, y, -0.008, Math.sin(t), 0, Math.cos(t), 0.004) - 0.010 * step(waistY - 0.006, waistY - 0.024, y);   // tucked in under the belt
        return [Math.sin(t) * w, y, Math.cos(t) * w - 0.008]; };
      if (r <= low) p = wall(lerp(y0, y1, r / low)); else { const [h, w] = neckRim(t), end = onto(core, [Math.sin(t) * w, h, NECK.z + Math.cos(t) * w], e), k = (r - low) / (R - low), a = wall(y1); p = k === 1 ? end : cast(mix3(a, end, k), e, worn); }
      id[r].push(G.point(...p)); } }
    even(G, (r, c) => id[r][c % C], R, C, () => e, r => r < low - 6 || r === R, null, true, worn);
    G.shape = { under: { kind: 'under', R, C, wrap: true, id: (r, c) => id[r][c % C], uv: (r, c) => [(c / C - 0.5) * 0.9, r * 0.02], edge: r => [1, (R - r) * 0.017], lips: ['bottom'] } };
    G.piece(G.shape.under); G.finish();
    // over the shoulders, where the outer top always lies on it, it sits a little lower so it never shows through
    for (let i = 0; i < G.n; i++) { const p = [...G.rest.subarray(i * 3, i * 3 + 3)], w = 0.010 * step(0.085, 0.125, Math.abs(p[0])) * step(HIP + 0.36, HIP + 0.44, p[1]); if (w > 0) { const s = slope(chest, p); for (let k = 0; k < 3; k++) G.rest[i * 3 + k] = p[k] - s[k] * w; } } G.x.set(G.rest);
    return G;
  }

  // ---- where the body is now, and where it was a step ago ----
  const NB = 15, now = new Float64Array(NB * 16), was = new Float64Array(NB * 16), goal = new Float64Array(NB * 16), from = new Float64Array(NB * 16);
  const PER = 6, CAPS = 12 + 2 * PER, capA = new Float64Array(CAPS * 3), capB = new Float64Array(CAPS * 3), capVA = new Float64Array(CAPS * 3), capVB = new Float64Array(CAPS * 3), capR = new Float64Array(CAPS * 2);
  const palmEnd = { x: WR.x + aD[0] * 0.15, y: WR.y + aD[1] * 0.15, z: WR.z }, calfAt = t => ({ x: lerp(KN.x, AN.x, t), y: lerp(KN.y, AN.y, t), z: lerp(KN.z, AN.z, t) - 0.012 });
  const LIMB = [[3, { x: SH.x + aD[0] * 0.022, y: SH.y + aD[1] * 0.022, z: SH.z }, EL, FEM ? 0.045 : 0.054, Z.rUpperArm[1] + 0.001], [4, EL, WR, Z.rForearm[0], Z.rForearm[1]], [5, WR, palmEnd, 0.024, 0.018], [6, HP, KN, Z.rThigh[0], Z.rThigh[1]], [7, KN, AN, Z.rShin[0], Z.rShin[1]], [7, calfAt(0.12), calfAt(0.56), 0.056, 0.050]];
  // The feet the trouser hems hang over: the shoes' own capsules when they are worn, else a bare foot. Shaft, heel, toes; each is [a, b, ra, rb].
  const FOOT = [[{ x: AN.x, y: AN.y + 0.06, z: AN.z }, { x: AN.x, y: 0.05, z: AN.z }, FEM ? 0.036 : 0.041, FEM ? 0.034 : 0.038], [{ x: AN.x, y: 0.036, z: AN.z - 0.030 }, { x: AN.x + 0.002, y: 0.045, z: AN.z + 0.05 }, 0.030, 0.036], [{ x: AN.x + 0.002, y: 0.040, z: AN.z + 0.05 }, { x: AN.x + 0.005, y: 0.022, z: AN.z + 0.15 }, 0.036, 0.020]];
  const move = (M, b, x, y, z, out, o) => { const e = b * 16; out[o] = M[e] * x + M[e + 4] * y + M[e + 8] * z + M[e + 12]; out[o + 1] = M[e + 1] * x + M[e + 5] * y + M[e + 9] * z + M[e + 13]; out[o + 2] = M[e + 2] * x + M[e + 6] * y + M[e + 10] * z + M[e + 14]; };
  const CAP_BONE = Uint8Array.from({ length: 12 }, (_, k) => LIMB[k % 6][0] + (k < 6 ? 0 : 6));
  const lap = new Float64Array(CAPS);   // how much the top of a raised thigh flattens against the belly
  const shoes = { read: B.shoes || null, worn: false };   // gives the shoes' capsules in the room: six for the left one, then six for the right; an empty list when none are worn
  // the shoes now, or null when none are worn (or they are not on the feet)
  function readShoes() { const w = shoes.read ? shoes.read() : null; if (!w || w.length !== 2 * PER) return null; for (const k of [0, 1]) { const b = (k ? 14 : 8) * 16, s = w[k * PER][0], x = AN.x * (k ? -1 : 1); if (!(Math.abs(goal[b] * x + goal[b + 4] * AN.y + goal[b + 8] * AN.z + goal[b + 12] - s.x) + Math.abs(goal[b + 1] * x + goal[b + 5] * AN.y + goal[b + 9] * AN.z + goal[b + 13] - s.y) + Math.abs(goal[b + 2] * x + goal[b + 6] * AN.y + goal[b + 10] * AN.z + goal[b + 14] - s.z) < 0.5)) return null; } return w; }
  // the same shoes as seen from the ankle, for the small steps of a change of pose
  const SHOD = { on: false, fresh: false, grow: 1, caps: Array.from({ length: 2 * PER }, () => [V(), V(), 0, 0]) };
  function holdShoes() { const w = readShoes(); SHOD.fresh = !!w && !shoes.worn; SHOD.on = shoes.worn = !!w; if (w) for (let k = 0; k < 2 * PER; k++) { mB.fromArray(goal, (k < PER ? 8 : 14) * 16).invert(); const o = SHOD.caps[k]; o[0].copy(w[k][0]).applyMatrix4(mB); o[1].copy(w[k][1]).applyMatrix4(mB); o[2] = w[k][2]; o[3] = w[k][3]; } }
  function placeLimbs(n, gliding) {
    const w = gliding ? null : readShoes(), held = gliding && SHOD.on;
    for (let k = 0; k < CAPS; k++) {
      const boot = k >= 12, m = boot ? (k < 12 + PER ? 1 : -1) : k < 6 ? 1 : -1, L = boot ? held ? SHOD.caps[k - 12] : FOOT[(k - 12) % 3] : LIMB[k % 6], f = boot && held ? 1 : m, grow = boot && held ? SHOD.grow : 1, b = boot ? (m > 0 ? 8 : 14) : L[0] + (m > 0 ? 0 : 6), a0 = boot ? L[0] : L[1], b0 = boot ? L[1] : L[2], o = k * 3;
      const s = w && boot ? w[k - 12] : null;
      if (s) { for (let i = 0; i < 3; i++) { const q = 'xyz'[i], u = s[0][q] ?? s[0][i], v = s[1][q] ?? s[1][i]; capVA[o + i] = shoes.seen ? (u - capA[o + i]) / n : 0; capVB[o + i] = shoes.seen ? (v - capB[o + i]) / n : 0; capA[o + i] = u; capB[o + i] = v; } capR[k * 2] = s[2]; capR[k * 2 + 1] = s[3]; continue; }
      move(was, b, a0.x * f, a0.y, a0.z, capVA, o); move(was, b, b0.x * f, b0.y, b0.z, capVB, o); move(now, b, a0.x * f, a0.y, a0.z, capA, o); move(now, b, b0.x * f, b0.y, b0.z, capB, o);
      for (let i = o; i < o + 3; i++) { capVA[i] = (capA[i] - capVA[i]) / n; capVB[i] = (capB[i] - capVB[i]) / n; }
      capR[k * 2] = L[boot ? 2 : 3] * grow; capR[k * 2 + 1] = L[boot ? 3 : 4] * grow;
    }
    shoes.seen = !!w;
    for (const c of [3, 9]) { const o = c * 3, ux = capB[o] - capA[o], uy = capB[o + 1] - capA[o + 1], uz = capB[o + 2] - capA[o + 2], up = (ux * now[4] + uy * now[5] + uz * now[6]) / Math.hypot(ux, uy, uz); lap[c] = 0.026 * step(-0.9, -0.2, up); }
  }
  // the trunk, kept as distances on a grid (the left half; the right mirrors it), seen from the hips below the waist and from the chest above
  const T = { c: 0.011, y0: HIP - 0.17, z0: -0.20, nx: 27, ny: 74, nz: 37 }; T.d = new Float32Array(T.nx * T.ny * T.nz);
  { let k = 0; for (let iz = 0; iz < T.nz; iz++) for (let iy = 0; iy < T.ny; iy++) for (let ix = 0; ix < T.nx; ix++) { const x = ix * T.c, y = T.y0 + iy * T.c, z = T.z0 + iz * T.c; T.d[k++] = worn(x, y, z); } }
  const hit = new Float64Array(8), best = new Float64Array(20);   // hit: distance, normal, how the surface moves
  // looked up where the body was when the frame began, because that is where the cloth still is; the surface then moves on from there
  function trunkHit(x, y, z, n, side = null, sa = 0, reach = 0.045) {
    let dx = x - was[12], dy = y - was[13], dz = z - was[14], qx = was[0] * dx + was[1] * dy + was[2] * dz, qy = was[4] * dx + was[5] * dy + was[6] * dz, qz = was[8] * dx + was[9] * dy + was[10] * dz, t = (qy - HIP - 0.06) / 0.20; t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
    if (t > 0) { dx = x - was[28]; dy = y - was[29]; dz = z - was[30]; const cx = was[16] * dx + was[17] * dy + was[18] * dz, cy = was[20] * dx + was[21] * dy + was[22] * dz, cz = was[24] * dx + was[25] * dy + was[26] * dz; qx += (cx - qx) * t; qy += (cy - qy) * t; qz += (cz - qz) * t; }
    const ax = qx < 0 ? -qx : qx, fx = ax / T.c, fy = (qy - T.y0) / T.c, fz = (qz - T.z0) / T.c; if (fx >= T.nx - 1 || fy < 0 || fy >= T.ny - 1 || fz < 0 || fz >= T.nz - 1) return 1;
    const ix = fx | 0, iy = fy | 0, iz = fz | 0, u = fx - ix, v = fy - iy, w = fz - iz, D = T.d, a = ix + T.nx * (iy + T.ny * iz), b = a + T.nx * T.ny, nx = T.nx;
    const a0 = D[a], a1 = D[a + 1], a2 = D[a + nx], a3 = D[a + nx + 1], b0 = D[b], b1 = D[b + 1], b2 = D[b + nx], b3 = D[b + nx + 1];
    const p0 = a0 + (a1 - a0) * u, p1 = a2 + (a3 - a2) * u, q0 = b0 + (b1 - b0) * u, q1 = b2 + (b3 - b2) * u, r0 = p0 + (p1 - p0) * v, r1 = q0 + (q1 - q0) * v, d = r0 + (r1 - r0) * w; if (d > reach) return d;
    let gx = ((a1 - a0) * (1 - v) + (a3 - a2) * v) * (1 - w) + ((b1 - b0) * (1 - v) + (b3 - b2) * v) * w, gy = (p1 - p0) * (1 - w) + (q1 - q0) * w, gz = r1 - r0; if (qx < 0) gx = -gx;
    const l = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12); gx *= l; gy *= l; gz *= l; if (side && d < -0.003 && gx * side[sa] + gy * side[sa + 1] + gz * side[sa + 2] < 0.2) { gx = side[sa]; gy = side[sa + 1]; gz = side[sa + 2]; }
    const o = t > 0.5 ? 16 : 0;
    hit[1] = was[o] * gx + was[o + 4] * gy + was[o + 8] * gz; hit[2] = was[o + 1] * gx + was[o + 5] * gy + was[o + 9] * gz; hit[3] = was[o + 2] * gx + was[o + 6] * gy + was[o + 10] * gz;
    // how far this spot of the body goes in one step
    let vx = 0, vy = 0, vz = 0;
    for (let k = 0; k < 2; k++) { const f = k ? t : 1 - t; if (f === 0) continue; const e = k * 16; vx += f * ((now[e] - was[e]) * qx + (now[e + 4] - was[e + 4]) * qy + (now[e + 8] - was[e + 8]) * qz + now[e + 12] - was[e + 12]); vy += f * ((now[e + 1] - was[e + 1]) * qx + (now[e + 5] - was[e + 5]) * qy + (now[e + 9] - was[e + 9]) * qz + now[e + 13] - was[e + 13]); vz += f * ((now[e + 2] - was[e + 2]) * qx + (now[e + 6] - was[e + 6]) * qy + (now[e + 10] - was[e + 10]) * qz + now[e + 14] - was[e + 14]); }
    hit[4] = vx / n; hit[5] = vy / n; hit[6] = vz / n;
    hit[7] = 0;   // breathing is not a push: the cloth rides on it (see breathe)
    return d;
  }
  // Where a sleeve or trouser leg folds at a bent joint, the cloth above the joint and the cloth below it meet at the plane halfway between them.
  const BEND = [0, 6, 3, 9].map(c => ({ c, on: false, n: [0, 0, 0], in: [0, 0, 0], at: 0, v: 0, p: [0, 0, 0] }));
  function placeBends(n) { for (const b of BEND) { const o = b.c * 3, q = o + 3, u = [0, 1, 2].map(k => capB[o + k] - capA[o + k]), f = [0, 1, 2].map(k => capB[q + k] - capA[q + k]), lu = Math.hypot(...u), lf = Math.hypot(...f); let d = 0; for (let k = 0; k < 3; k++) { u[k] /= lu; f[k] /= lf; d += u[k] * f[k]; } b.on = d < 0.85 && d > -0.98; if (!b.on) continue; const m = Math.sqrt(2 + 2 * d), i = Math.sqrt(2 - 2 * d); b.v = 0; for (let k = 0; k < 3; k++) { b.n[k] = (u[k] + f[k]) / m; b.in[k] = (f[k] - u[k]) / i; b.p[k] = capA[q + k] - capVA[q + k] * n; b.v += capVA[q + k] * b.n[k]; } } }
  let afloat = false;   // on the way to a new pose the legs may pass below the floor, which must not push the cloth up through them
  const rest = { seat: -1e3, seatOn: false, back: false, bed: false };   // what the body is sitting or lying on
  function support() {
    readChair();
    const pose = B.pose(), up = now[5]; rest.seatOn = pose === 'SIT'; rest.bed = pose === 'LIE' && up < 0.4;
    if (rest.seatOn) { let y = 1e3; for (const k of [3, 9]) for (const t of [0.05, 0.5]) y = Math.min(y, lerp(capA[k * 3 + 1], capB[k * 3 + 1], t) - lerp(capR[k * 2], capR[k * 2 + 1], t)); rest.seat = y - 0.004; }
    if (rest.bed) { move(now, 1, 0, HIP + 0.40, -Z.trunk[7][2] - 0.012, hit, 0); rest.seat = hit[1]; }
  }

  // The chair they sit in, as the cloth meets it: the front of its back, the top of its seat and the tops of its arms, each a flat
  // face with edges, taken from the seat's own boards. Boards side by side in one plane are one face.
  const FACE_AT = { back: 2, seat: 1, arm: 1 }, chair = { at: null, all: [], on: [] }, mF = new THREE.Matrix4();
  function readChair() {
    const at = B.chair ? B.chair() : null; if (at !== chair.at) { chair.at = at; chair.all = []; if (at) { at.updateWorldMatrix(true, true);
      for (const o of at.children) { const kind = o.userData.part, ax = FACE_AT[kind], g = o.geometry?.parameters; if (!ax || !g || o.userData.lap) continue; const half = [g.width / 2, g.height / 2, g.depth / 2];
        const mate = chair.all.find(f => f.kind === kind && kind !== 'arm' && Math.abs(f.o.rotation.x - o.rotation.x) < 0.02 && Math.abs(mF.copy(f.o.matrixWorld).invert().multiply(o.matrixWorld).elements[12 + ax] + half[ax] - f.top) < 0.03);
        if (mate) { const e = mF.elements, u = 3 - ax; mate.x0 = Math.min(mate.x0, e[12] - half[0]); mate.x1 = Math.max(mate.x1, e[12] + half[0]); mate.u0 = Math.min(mate.u0, e[12 + u] - half[u]); mate.u1 = Math.max(mate.u1, e[12 + u] + half[u]); }
        else chair.all.push({ o, kind, ax, top: half[ax], x0: -half[0], x1: half[0], u0: -half[3 - ax], u1: half[3 - ax], deep: kind === 'arm' ? 0.03 : 0.30, e: null }); }
      for (const f of chair.all) { if (f.kind === 'seat' && at.userData.seatProxy) { f.x0 -= 0.02; f.x1 += 0.02; }   /* the stand-in boards are cut 2 cm short of the real wood at each side */ if (f.kind === 'seat') f.u1 = Math.max(f.u1, (0.235 - f.o.position.z) / Math.cos(f.o.rotation.x)); if (f.kind === 'back') { f.u0 -= 0.12; f.x0 -= 0.01; f.x1 += 0.01; } } } }
    for (const f of chair.all) { f.o.updateWorldMatrix(true, false); f.e = f.o.matrixWorld.elements; }
  }
  const met = new Float64Array(20);   // the faces near one point: normal, and how far off it is
  // Someone holding them: the other body does not give either, so cloth between the two is squeezed flat between them.
  function guestFace(who, x, y, z, room, q) { const h = who.near(x, y, z, room); if (!h || h.d < -0.03) return q; const d = h.d - 0.0015, o = who.outward(x, y, z, h); met[q] = o[0]; met[q + 1] = o[1]; met[q + 2] = o[2]; met[q + 3] = d; return q + 4; }
  // the cloth is a net of straight threads: near the edge of the seat it is held a little further off, so that a thread going over the edge does not cut through the wood
  const round = d => 0.009 * Math.max(0, 1 - Math.abs(d) / 0.03);
  function chairFaces(x, y, z, room) {
    let q = 0; for (const f of chair.all) { const e = f.e, dx = x - e[12], dy = y - e[13], dz = z - e[14], u = f.ax === 1 ? 8 : 4, v = f.ax * 4, a = e[v] * dx + e[v + 1] * dy + e[v + 2] * dz - f.top - 0.003; if (a > room || a < -f.deep) continue;
      const X = e[0] * dx + e[1] * dy + e[2] * dz, over = Math.max(f.x0 - X, X - f.x1); if (over > (f.kind === 'seat' ? room : 0)) continue; const U = e[u] * dx + e[u + 1] * dy + e[u + 2] * dz; if (U < f.u0 || U > f.u1) continue;
      // cloth hanging over the side of the seat lies against that side. Lifted straight up on to the seat instead, it slides off, is pulled in under it and is lifted again, and the hem flaps
      if (f.kind === 'seat' && (over > 0 || a < -0.004 && -over < -a)) { if (a < 0 && q < 16) { const s = X > (f.x0 + f.x1) / 2 ? 1 : -1; met[q] = s * e[0]; met[q + 1] = s * e[1]; met[q + 2] = s * e[2]; met[q + 3] = over - 0.003 - round(a); q += 4; } continue; }
      if (q < 16) { met[q] = e[v]; met[q + 1] = e[v + 1]; met[q + 2] = e[v + 2]; met[q + 3] = f.kind === 'seat' ? a - round(over) : a; q += 4; } }
    return q;
  }
  // Cloth between the body and the chair is squeezed flat. The wood does not give, so there the body lets the cloth lie on the wood instead of the two pushing it back and forth.
  function squeezed(e, nx, ny, nz, faces) { for (let k = 0; k < faces; k += 4) { const c = -(nx * met[k] + ny * met[k + 1] + nz * met[k + 2]); if (c > 0.3 && e < -met[k + 3] * c) { e = -met[k + 3] * c; } } return e; }

  // how far from the middle the inner side of each leg is, trousers and all: at the hip, the knee and the ankle, left then right
  const OVER = new Float64Array(6);
  function measureLegs(n) { for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) { const o = (k ? 9 : 3) * 3 + (j > 1 ? 3 : 0), C = j ? capB : capA, D = j ? capVB : capVA, s = k ? -1 : 1, r = j === 0 ? Z.rThigh[0] : j === 1 ? Math.max(Z.rThigh[1], Z.rShin[0], 0.047) : Z.rShin[1]; let m = 1; for (const f of [0, n]) m = Math.min(m, s * ((C[o] - D[o] * f - (f ? was : now)[12]) * now[0] + (C[o + 1] - D[o + 1] * f - (f ? was : now)[13]) * now[1] + (C[o + 2] - D[o + 2] * f - (f ? was : now)[14]) * now[2])); OVER[k * 3 + j] = m - r - 0.006; } }

  // ---- contacts for one garment: for every point, the nearest one or two surfaces it could meet this frame ----
  function meet(G, under, n) {
    const { x, p, con, list, first, off, trunk, layer, half, side, tube } = G, ci = con.i, cd = con.d, mu = G.mu, N = G.n, floor = afloat ? -1e3 : B.floor() + 0.003, seated = !G.legs && rest.seatOn && chair.all.length > 0, sheet = rest.bed || rest.seatOn && !seated, wide = Math.min(0.05, state.far * 0.8), guest = G.legs ? null : B.guest?.() || null; let q = 0; G.looked = (G.looked | 0) + 1;
    for (let i = 0, a = 0; i < N; i++, a += 3) {
      if (!G.free[i]) continue;
      const X = x[a], Y = x[a + 1], W = x[a + 2], th = off[i], go = 1.2 * n * Math.sqrt((X - p[a]) ** 2 + (Y - p[a + 1]) ** 2 + (W - p[a + 2]) ** 2), room = 0.011 + (go > wide ? go < 0.09 ? go : 0.09 : wide);   // room: how far off a surface is still worth watching, more when the body or the cloth moves far in one frame
      let near = room, near2 = room, has = 0;
      if (trunk[i]) { const d = trunkHit(X, Y, W, n, side, a, room + 0.023); if (d < room + 0.023) { const e = d - th - hit[7]; if (e < near) { near = e; has = 1; best[0] = hit[1]; best[1] = hit[2]; best[2] = hit[3]; best[3] = e; best[4] = hit[4]; best[5] = hit[5]; best[6] = hit[6]; } } }
      for (let k = first[i]; k < first[i + 1]; k++) {
        const c = list[k], o = c * 3, ax = capA[o] - capVA[o] * n, ay = capA[o + 1] - capVA[o + 1] * n, az = capA[o + 2] - capVA[o + 2] * n, ex = capB[o] - capVB[o] * n - ax, ey = capB[o + 1] - capVB[o + 1] * n - ay, ez = capB[o + 2] - capVB[o + 2] * n - az; let t = ((X - ax) * ex + (Y - ay) * ey + (W - az) * ez) / (ex * ex + ey * ey + ez * ez); let ends = 1; if (t < 0 && (c === 0 || c === 3 || c === 6 || c === 9)) { if (t < -0.30) continue; const s = t / -0.30; ends = 1 - s * s * (3 - 2 * s); }   // up there the trunk takes over, little by little
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = X - ax - ex * t, dy = Y - ay - ey * t, dz = W - az - ez * t, r = (capR[c * 2] + (capR[c * 2 + 1] - capR[c * 2]) * t + th) * ends + (c >= 12 ? 0.002 : 0) - (t < 0.35 && lap[c] ? lap[c] * (1 - t / 0.35) : 0), d2 = dx * dx + dy * dy + dz * dz; if (d2 > (r + room) * (r + room)) continue;
        let d = Math.sqrt(d2) + 1e-9, e = d - r, nx = dx / d, ny = dy / d, nz = dz / d, s;
        if (d < 0.7 * r && tube[i] && c < 12) { const b = CAP_BONE[c] * 16, sx = was[b] * side[a] + was[b + 4] * side[a + 1] + was[b + 8] * side[a + 2], sy = was[b + 1] * side[a] + was[b + 5] * side[a + 1] + was[b + 9] * side[a + 2], sz = was[b + 2] * side[a] + was[b + 6] * side[a + 1] + was[b + 10] * side[a + 2]; if (sx * nx + sy * ny + sz * nz < 0) { nx = sx; ny = sy; nz = sz; e = dx * sx + dy * sy + dz * sz - r; } }
        else if (c >= 12 && e < -0.004) { const b = (c < 12 + PER ? 7 : 13) * 16, u = 0.7; let sx = was[b] * side[a] + was[b + 4] * (side[a + 1] + u) + was[b + 8] * side[a + 2], sy = was[b + 1] * side[a] + was[b + 5] * (side[a + 1] + u) + was[b + 9] * side[a + 2], sz = was[b + 2] * side[a] + was[b + 6] * (side[a + 1] + u) + was[b + 10] * side[a + 2]; if (sx * nx + sy * ny + sz * nz < 0) { const l = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz); nx = sx * l; ny = sy * l; nz = sz * l; e = dx * nx + dy * ny + dz * nz - r; } }
        if (e < near) { if (has) { for (let j = 0; j < 7; j++) best[10 + j] = best[j]; near2 = near; } s = 0; near = e; has = has ? 2 : 1; } else if (e < near2) { s = 10; near2 = e; has = 2; } else continue;
        best[s] = nx; best[s + 1] = ny; best[s + 2] = nz; best[s + 3] = e; best[s + 4] = capVA[o] + (capVB[o] - capVA[o]) * t; best[s + 5] = capVA[o + 1] + (capVB[o + 1] - capVA[o + 1]) * t; best[s + 6] = capVA[o + 2] + (capVB[o + 2] - capVA[o + 2]) * t;
      }
      let faces = seated ? chairFaces(X, Y, W, room) : 0; if (guest) faces = guestFace(guest, X, Y, W, room < 0.02 ? room : 0.02, faces); if (faces) for (let k = 0; k < has; k++) { const s = k * 10; best[s + 3] = squeezed(best[s + 3], best[s], best[s + 1], best[s + 2], faces); }
      for (let k = 0; k < has; k++) { const s = k * 10, j = q * 9, nx = best[s], ny = best[s + 1], nz = best[s + 2], vn = nx * best[s + 4] + ny * best[s + 5] + nz * best[s + 6]; ci[q++] = a; cd[j] = nx; cd[j + 1] = ny; cd[j + 2] = nz; cd[j + 3] = nx * X + ny * Y + nz * W - best[s + 3]; cd[j + 4] = vn; cd[j + 5] = best[s + 4]; cd[j + 6] = best[s + 5]; cd[j + 7] = best[s + 6]; cd[j + 8] = mu; }
      if (G.bend[i]) { const s = G.bend[i] > 0 ? 1 : -1, b = BEND[Math.abs(G.bend[i]) - 1]; if (b.on) { const ex = X - b.p[0], ey = Y - b.p[1], ez = W - b.p[2]; if (ex * b.in[0] + ey * b.in[1] + ez * b.in[2] > 0.012) { const nx = b.n[0] * s, ny = b.n[1] * s, nz = b.n[2] * s, d = ex * nx + ey * ny + ez * nz - 0.004; if (d < 0.025 && d > -0.030) { q = plane(con, q, a, nx, ny, nz, nx * X + ny * Y + nz * W - d, 0.2); cd[q * 9 - 5] = b.v * s; } } } }
      // the trouser legs keep to their own side, or as far over as their own leg goes
      if (half && half[i]) { const s = half[i], nx = was[0] * s, ny = was[1] * s, nz = was[2] * s, l = s > 0 ? 0 : 3, y = G.rest[a + 1], own = y > KN.y ? lerp(OVER[l + 1], OVER[l], clamp((y - KN.y) / (HP.y - KN.y), 0, 1)) : lerp(OVER[l + 1], OVER[l + 2], clamp((KN.y - y) / (KN.y - AN.y), 0, 1)), d = (X - was[12]) * nx + (Y - was[13]) * ny + (W - was[14]) * nz - (own < 0.0015 ? own : 0.0015); if (d < 0.02) { q = plane(con, q, a, nx, ny, nz, nx * X + ny * Y + nz * W - d, 0.1); cd[q * 9 - 5] = ((now[12] - was[12]) * nx + (now[13] - was[13]) * ny + (now[14] - was[14]) * nz) / n; } }
      // and nothing of them climbs over the belt
      if (G.legs && (trunk[i] || half[i])) { const nx = -was[4], ny = -was[5], nz = -was[6], d = (X - was[12]) * nx + (Y - was[13]) * ny + (W - was[14]) * nz + waistY - 0.030; if (d < 0.02) { q = plane(con, q, a, nx, ny, nz, nx * X + ny * Y + nz * W - d, 0.1); cd[q * 9 - 5] = ((now[12] - was[12]) * nx + (now[13] - was[13]) * ny + (now[14] - was[14]) * nz) / n; } }
      // the outer top lies over the jeans
      if (layer[i] && under) { const u = under.x0, v = under.x, m = under.nrm, L = under.near; let b = G.hint[i], bd = 1e9; { const j = b * 3; bd = (u[j] - X) ** 2 + (u[j + 1] - Y) ** 2 + (u[j + 2] - W) ** 2; } for (let g = 0; g < 8; g++) { let c = -1; for (let j = b * 9, e = j + 9; j < e && L[j] >= 0; j++) { const o = L[j] * 3, d = (u[o] - X) ** 2 + (u[o + 1] - Y) ** 2 + (u[o + 2] - W) ** 2; if (d < bd) { bd = d; c = L[j]; } } if (c < 0) break; b = c; }
        // the search from neighbour to neighbour can get stuck where the jeans fold at the hip, so now and then each point looks through all of them
        if (((i + G.looked) & 7) === 0) for (let j = 0, o = 0; j < under.n; j++, o += 3) { const e = u[o] - X; if (e * e >= bd) continue; const d = e * e + (u[o + 1] - Y) ** 2 + (u[o + 2] - W) ** 2; if (d < bd) { bd = d; b = j; } }
        G.hint[i] = b;      // in the crease at the hip the far side of the fold can be the nearest: it faces into the body, and the body says which way is out
        const o = b * 3, nx = m[o], ny = m[o + 1], nz = m[o + 2], d = (X - u[o]) * nx + (Y - u[o + 1]) * ny + (W - u[o + 2]) * nz, e = faces ? squeezed(d - 0.005 - under.lift[b], nx, ny, nz, faces) : d - 0.005 - under.lift[b]; if (e < 0.02 && d > -0.05 && bd < 0.0036 && !(has && nx * best[0] + ny * best[1] + nz * best[2] < -0.2)) { const j = q * 9, sx = (v[o] - u[o]) / n, sy = (v[o + 1] - u[o + 1]) / n, sz = (v[o + 2] - u[o + 2]) / n, vn = nx * sx + ny * sy + nz * sz; ci[q++] = a; cd[j] = nx; cd[j + 1] = ny; cd[j + 2] = nz; cd[j + 3] = nx * X + ny * Y + nz * W - e; cd[j + 4] = vn; cd[j + 5] = sx; cd[j + 6] = sy; cd[j + 7] = sz; cd[j + 8] = mu; } }
      if (sheet && !G.legs && Y < rest.seat + 0.05) q = plane(con, q, a, 0, 1, 0, rest.seat + 0.006, 0.10);   // smoothed flat as they sat down, so it slides
      if (faces) for (let k = 0; k < faces; k += 4) { const nx = met[k], ny = met[k + 1], nz = met[k + 2]; q = plane(con, q, a, nx, ny, nz, nx * X + ny * Y + nz * W - met[k + 3], has && near < 0.004 ? 1.0 : 0.35); }   // held fast where they lean or sit on it
      else if (Y < floor + 0.03) q = plane(con, q, a, 0, 1, 0, floor, 0.5);
    }
    con.n = q;
  }
  function plane(con, q, a, nx, ny, nz, off, mu) { const j = q * 9, d = con.d; con.i[q] = a; d[j] = nx; d[j + 1] = ny; d[j + 2] = nz; d[j + 3] = off; d[j + 4] = d[j + 5] = d[j + 6] = d[j + 7] = 0; d[j + 8] = mu; return q + 1; }

  // ---- stepping ----
  const jeans = cutJeans(), top = cutTop(), all = [jeans, top]; jeans.legs = true;
  for (const G of all) { G.seal(); G.first = new Int32Array(G.n + 1); const l = []; G.touch.forEach((s, i) => { G.first[i] = l.length; for (const c of s) l.push(c); }); G.first[G.n] = l.length; G.list = Uint8Array.from(l); }
  // which bend each point belongs to, and on which side of it: minus above the joint, plus below
  for (const G of all) { G.bend = new Int8Array(G.n); for (let i = 0; i < G.n; i++) { if (!G.tube[i]) continue; const x = G.rest[i * 3], y = G.rest[i * 3 + 1], left = x > 0, s = G === top ? (Math.abs(x) - SH.x) * aD[0] + (y - SH.y) * aD[1] - Z.upperArm : KN.y - y; if (Math.abs(s) < (G === top ? 0.020 : 0.030) || Math.abs(s) > 0.16) continue; G.bend[i] = (s > 0 ? 1 : -1) * ((G === top ? 1 : 3) + (left ? 0 : 1)); } }
  jeans.lift = new Float32Array(jeans.n); for (let i = 0; i < jeans.n; i++) { const x = Math.abs(jeans.rest[i * 3]), y = jeans.rest[i * 3 + 1]; jeans.lift[i] = Math.max(0.011 * step(waistY - 0.055, waistY - 0.035, y), jeans.rest[i * 3 + 2] < 0 && x < 0.16 && y > HIP - 0.15 && y < HIP + 0.04 ? 0.0045 : 0); }   // the belt and the back pockets
  top.hint = new Int32Array(top.n); for (let i = 0; i < top.n; i++) if (top.layer[i]) { let b = 0, d = 1e9; for (let j = 0; j < jeans.n; j++) { const e = (jeans.rest[j * 3] - top.rest[i * 3]) ** 2 + (jeans.rest[j * 3 + 1] - top.rest[i * 3 + 1]) ** 2 + (jeans.rest[j * 3 + 2] - top.rest[i * 3 + 2]) ** 2; if (e < d) { d = e; b = j; } } top.hint[i] = b; }
  const air = [0, 0, 0], RATE = 300, state = { on: true, list: all, ready: false, asleep: false, still: 0, calm: 0, substeps: 0, lastMs: 0, rate: RATE, far: 0, lag: 0.04, lose: 14, grip: 14 };
  // How far the front and the back of the top may slide on the shoulders: two inches along the seam, more further down. Without it a hard reach could throw a front panel over the shoulder, where it stayed.
  { const i = [], r = []; let seamY = 0; for (let k = 0; k < top.n; k++) if (!top.tube[k] && Math.abs(Math.abs(top.rest[k * 3]) - 0.09) < 0.02) seamY = Math.max(seamY, top.rest[k * 3 + 1]);
    for (let k = 0; k < top.n; k++) { const x = Math.abs(top.rest[k * 3]), y = top.rest[k * 3 + 1]; if (!top.free[k] || top.tube[k] || x > 0.13 || y < top.style.pit) continue; i.push(k); r.push(0.045 + 0.28 * Math.max(0, seamY - 0.02 - y)); }
    // the fronts grip the layer under them: they slide a little to the side over the chest, not off it. Otherwise all that width gathers behind, in a roll on each side of the seat with a valley between.
    if (top.style.grip) { const p = top.shape.body; for (let q = 0; q <= 10; q++) for (const c of [0, 1, 2, p.C - 2, p.C - 1, p.C]) { i.push(p.id(q, c)); r.push(top.style.grip); } }
    top.roam = { i: Int32Array.from(i), r: Float32Array.from(r), a: new Float32Array(i.length * 3), t: new Float32Array(i.length * 3) }; }
  function holdAt(G, first) { if (G.roam) { const R = G.roam; R.a.set(R.t); for (let k = 0; k < R.i.length; k++) { const j = R.i[k] * 3; move(now, 1, G.rest[j], G.rest[j + 1], G.rest[j + 2], R.t, k * 3); } if (first) R.a.set(R.t); }
    const { pinI, pinB, pinA, pinT, rest } = G; pinA.set(pinT); for (let k = 0; k < pinI.length; k++) { const j = pinI[k] * 3; move(now, pinB[k], rest[j], rest[j + 1], rest[j + 2], pinT, k * 3); } if (first) pinA.set(pinT); }
  // In a sudden change of pose every point goes along with the bones it hangs on, so a limb never sweeps through its own sleeve or trouser leg.
  for (const G of all) { const B3 = G.rideB = new Uint8Array(G.n * 3), W3 = G.rideW = new Float32Array(G.n * 3); G.ride = new Float64Array(G.n * 3); const ux = EL.x - SH.x, uy = EL.y - SH.y, uz = EL.z - SH.z, lu = Math.hypot(ux, uy, uz), fx = WR.x - EL.x, fy = WR.y - EL.y, fz = WR.z - EL.z, lf = Math.hypot(fx, fy, fz);
    for (let i = 0; i < G.n; i++) { const x = Math.abs(G.rest[i * 3]), y = G.rest[i * 3 + 1], z = G.rest[i * 3 + 2], o = G.rest[i * 3] < 0 ? 6 : 0, put = (b, w) => { B3.set(b, i * 3); W3.set(w, i * 3); };
      if (G === top && G.tube[i]) { const a = step(-0.04, 0.06, ((x - SH.x) * ux + (y - SH.y) * uy + (z - SH.z) * uz) / lu), e = step(-0.05, 0.05, ((x - EL.x) * fx + (y - EL.y) * fy + (z - EL.z) * fz) / lf); put([1, 3 + o, 4 + o], [1 - a, a * (1 - e), a * e]); }
      else if (G === top) { const c = step(HIP + 0.06, HIP + 0.26, y), a = step(HIP + 0.02, HIP - 0.10, y), l = step(-0.05, 0.05, G.rest[i * 3]); if (a > 0) put([0, 6, 12], [1 - a, a * l, a * (1 - l)]); else put([0, 1, 6], [1 - c, c, 0]); }   // the skirt of it goes with the thighs, so they sit down on it
      else { const a = step(HIP + 0.04, HIP - 0.10, y) * step(0, 0.05, x), s = step(KN.y + 0.07, KN.y - 0.07, y); put([0, 6 + o, 7 + o], [1 - a, a * (1 - s), a * s]); } } }
  function carry(G, n, x = G.x) { const { ride, rideB, rideW } = G; for (let i = 0; i < x.length; i += 3) { let X = 0, Y = 0, W = 0; for (let k = i; k < i + 3; k++) { const w = rideW[k]; if (!w) continue; const e = rideB[k] * 16, dx = x[i] - was[e + 12], dy = x[i + 1] - was[e + 13], dz = x[i + 2] - was[e + 14], a = was[e] * dx + was[e + 1] * dy + was[e + 2] * dz, b = was[e + 4] * dx + was[e + 5] * dy + was[e + 6] * dz, c = was[e + 8] * dx + was[e + 9] * dy + was[e + 10] * dz;
      X += w * (now[e] * a + now[e + 4] * b + now[e + 8] * c + now[e + 12] - x[i]); Y += w * (now[e + 1] * a + now[e + 5] * b + now[e + 9] * c + now[e + 13] - x[i + 1]); W += w * (now[e + 2] * a + now[e + 6] * b + now[e + 10] * c + now[e + 14] - x[i + 2]); } ride[i] = X / n; ride[i + 1] = Y / n; ride[i + 2] = W / n; } return ride; }
  function run(n, h, calm = 0, gliding = false) {
    placeLimbs(n, gliding); placeBends(n); measureLegs(n); support(); for (let k = 0; k < 3; k++) air[k] = 0.5 * (now[12 + k] - was[12 + k]) / (n * h);
    for (const G of all) { holdAt(G); G.x0.set(G.x); meet(G, G === top ? jeans : null, n); runCloth(G, n, h, air, calm, gliding ? carry(G, n) : null); if (G === jeans) draw(G); }
  }
  // An arm turns inside its sleeve. When the whole of that turn goes into the cloth (palms down, a hand at the mouth) the sleeve
  // is wrung like a rag and shuts right through the arm, so the cloth is given only the first part of it and slides round for the rest.
  const ROLL = [0, 0, 0, 0], ROLLS = 0.45, qR = new THREE.Quaternion(), qP = new THREE.Quaternion(), axR = V(), mR = new THREE.Matrix4(), mP = new THREE.Matrix4();
  function easeRoll(out) {
    for (let k = 0; k < 2; k++) { axR.set(k ? -aD[0] : aD[0], aD[1], 0).normalize();
      for (let j = 0; j < 2; j++) { const b = 3 + 6 * k + j, i = 2 * k + j, at = j ? EL : SH, x = k ? -at.x : at.x;
        mR.fromArray(out, b * 16); qR.setFromRotationMatrix(mR); qP.setFromRotationMatrix(mP.fromArray(out, (j ? b - 1 : 1) * 16)).invert().multiply(qR);
        let t = 2 * Math.atan2(qP.x * axR.x + qP.y * axR.y, qP.w); t += TAU * Math.round((ROLL[i] - t) / TAU); if (Math.abs(t) > 1.5 * Math.PI) t -= TAU * Math.sign(t); ROLL[i] = t;
        mP.makeRotationAxis(axR, ROLLS * Math.tanh(t / ROLLS) - t); mP.setPosition(x - mP.elements[0] * x - mP.elements[4] * at.y - mP.elements[8] * at.z, at.y - mP.elements[1] * x - mP.elements[5] * at.y - mP.elements[9] * at.z, at.z - mP.elements[2] * x - mP.elements[6] * at.y - mP.elements[10] * at.z);
        mR.multiply(mP).toArray(out, b * 16); } }
  }
  const readBones = out => { const M = bones.value; for (let b = 0; b < NB; b++) { const e = M[b].elements; for (let k = 0; k < 16; k++) out[b * 16 + k] = e[k]; } easeRoll(out); };
  // The body was put somewhere else at once: carry the cloth along with the hips, then let the body move through the
  // change in small steps so the limbs push the cloth as they would have.
  const mA = new THREE.Matrix4(), mB = new THREE.Matrix4(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), vA = V(), vB = V(), one = V(1, 1, 1), tmp = V();
  // A sleeve has to go round its arm. A quick change of pose can put the arm out through the side of it, and once the cloth is on the
  // wrong side the arm itself keeps it there. So every ring of threads is counted round the arm, and one that does not go round is put back on.
  const SLEEVES = [0, 1].map(k => { const p = top.shape['sleeve' + k], rows = []; for (let j = 0; j <= p.R; j++) { let s = 0; for (let i = 0; i < p.C; i++) { const a = p.id(j, i) * 3; s += ((Math.abs(top.rest[a]) - SH.x) * aD[0] + (top.rest[a + 1] - SH.y) * aD[1] - Z.upperArm) / p.C; } rows.push(s); } return { p, rows, off: new Uint8Array(p.R + 1), cap: k * 6 }; });
  function reseat() {
    let n = 0;
    for (const { p, rows, off, cap } of SLEEVES) { off.fill(0); let some = false;
      for (let j = 4; j <= p.R; j++) { if (Math.abs(rows[j]) < 0.035) continue;      // the elbow itself goes by the rings on both sides of it
        const o = (cap + (rows[j] > 0 ? 1 : 0)) * 3, ax = capB[o] - capA[o], ay = capB[o + 1] - capA[o + 1], az = capB[o + 2] - capA[o + 2], l = Math.hypot(ax, ay, az), X = ax / l, Y = ay / l, W = az / l, flat = Math.abs(Y) < 0.8;
        let ux = flat ? -W : 0, uy = flat ? 0 : W, uz = flat ? X : -Y; const m = Math.hypot(ux, uy, uz); ux /= m; uy /= m; uz /= m; const vx = Y * uz - W * uy, vy = W * ux - X * uz, vz = X * uy - Y * ux;
        let round = 0, last = 0; for (let i = 0; i <= p.C; i++) { const a = p.id(j, i % p.C) * 3, dx = top.x[a] - capA[o], dy = top.x[a + 1] - capA[o + 1], dz = top.x[a + 2] - capA[o + 2], g = Math.atan2(dx * vx + dy * vy + dz * vz, dx * ux + dy * uy + dz * uz); if (i) { let d = g - last; d -= TAU * Math.round(d / TAU); round += d; } last = g; }
        if (Math.abs(round) < 3) { off[j] = 1; some = true; } }
      if (!some) continue;
      for (let j = 4; j <= p.R; j++) if (Math.abs(rows[j]) < 0.035) { let a = j, b = j; while (Math.abs(rows[a]) < 0.035) a--; while (Math.abs(rows[b]) < 0.035) b++; if (off[a] || off[b]) off[j] = 2; }
      for (let j = 4; j <= p.R; j++) if (off[j]) { n++; for (let i = 0; i < p.C; i++) { const a = p.id(j, i) * 3, x = top.rest[a], y = top.rest[a + 1], z = top.rest[a + 2]; let X = 0, Y = 0, W = 0; for (let q = a; q < a + 3; q++) { const w = top.rideW[q], e = top.rideB[q] * 16; if (!w) continue; X += w * (now[e] * x + now[e + 4] * y + now[e + 8] * z + now[e + 12]); Y += w * (now[e + 1] * x + now[e + 5] * y + now[e + 9] * z + now[e + 13]); W += w * (now[e + 2] * x + now[e + 6] * y + now[e + 10] * z + now[e + 14]); }
        top.x[a] = top.p[a] = X; top.x[a + 1] = top.p[a + 1] = Y; top.x[a + 2] = top.p[a + 2] = W; } } }
    state.reseated = (state.reseated || 0) + n; return n;
  }
  function glide(steps, settle) {
    holdShoes(); const fresh = SHOD.fresh;
    // up from a seat or the bed and on their feet: what they wear hangs as it was cut and settles from there, with no corner left folded the way they sat on it
    if (state.ready && !fresh && (rest.seatOn || rest.bed) && B.pose() === 'NEUTRAL') {
      for (let b = 0; b < NB; b++) for (let k = 0; k < 16; k++) was[b * 16 + k] = k % 5 === 0 ? 1 : 0; now.set(goal);
      for (const G of all) { const r = carry(G, 1, G.rest); for (let i = 0; i < G.x.length; i++) G.x[i] = G.p[i] = G.rest[i] + r[i]; }
      was.set(goal); for (const G of all) holdAt(G, true); shoes.seen = false; state.far = 0.03; for (let s = 0; s < 14; s++) run(4, 1 / RATE, 6, true); for (const G of all) for (let i = 0; i < G.p.length; i++) G.p[i] = G.x[i] - (G.x[i] - G.p[i]) * 0.3; return;
    }
    mA.fromArray(goal, 0).multiply(mB.fromArray(was, 0).invert());
    for (const G of all) for (const a of [G.x, G.p]) for (let i = 0; i < a.length; i += 3) { tmp.fromArray(a, i).applyMatrix4(mA); a[i] = tmp.x; a[i + 1] = tmp.y; a[i + 2] = tmp.z; }
    for (let b = 0; b < NB; b++) { mB.fromArray(was, b * 16).premultiply(mA); mB.toArray(from, b * 16); }
    // only as many steps as the change of pose needs: being put down somewhere else in the same pose needs hardly any
    if (state.ready) { let d = 0; for (let b = 0; b < NB; b++) { const c = CENTRE[b], e = b * 16; for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs((goal[e + k] - from[e + k]) * c.x + (goal[e + 4 + k] - from[e + 4 + k]) * c.y + (goal[e + 8 + k] - from[e + 8 + k]) * c.z + goal[e + 12 + k] - from[e + 12 + k])); } steps = clamp(Math.ceil(d / 0.04), 1, steps); settle = Math.min(settle, steps); }
    if (fresh) { steps = Math.max(steps, 24); settle = Math.max(settle, 12); }   // shoes just put on grow into the trouser legs
    now.set(from); was.set(from); for (const G of all) holdAt(G, true); shoes.seen = false;
    state.far = 0.03; for (let s = 1; s <= steps + settle; s++) { was.set(now); SHOD.grow = fresh ? 0.3 + 0.7 * step(0, steps, s) : 1;
      if (s <= steps) { const t = s === steps ? 1 : step(0, 1, s / steps); for (let b = 0; b < NB; b++) { const c = CENTRE[b]; mA.fromArray(from, b * 16); mB.fromArray(goal, b * 16); vA.copy(c).applyMatrix4(mA); vB.copy(c).applyMatrix4(mB); qA.setFromRotationMatrix(mA); qB.setFromRotationMatrix(mB); qA.slerp(qB, t); vA.lerp(vB, t); mA.makeRotationFromQuaternion(qA); tmp.copy(c).applyMatrix4(mA); mA.setPosition(vA.sub(tmp)); mA.toArray(now, b * 16); } }
      afloat = s <= steps; run(4, 1 / RATE, s > steps ? 6 : 3, true); if (s >= steps) reseat(); }
    now.set(goal); was.set(goal); for (const G of all) for (let i = 0; i < G.p.length; i++) G.p[i] = G.x[i] - (G.x[i] - G.p[i]) * 0.3;
  }
  const mirror = p => V(-p.x, p.y, p.z), CENTRE = [V(0, HIP, 0), V(0, HIP + 0.14, -0.01), V(0, NECK.y, NECK.z), ...[SH, EL, WR, HP, KN, AN].map(p => V(...at(p))), ...[SH, EL, WR, HP, KN, AN].map(mirror)];
  // Threads rub on each other and on the body. That takes the speed the cloth has against the body out of it all the time (state.grip a second), so it follows, hangs and settles instead of swinging on like jelly.
  // While the body is quiet it lets the cloth fall and finish a swing, but not tremble:
  // each point goes only as far as it has been going, on the whole, over the last few hundredths of a second (state.lag). Quiet is asked spot by spot: a lifted arm frees its own sleeve, not the back.
  // It is also kept to its place, but only while the hips keep still: on a body that turns or walks that would pull the cloth back into what just pushed it off, and the shirt would climb.
  // Once the body has been quiet
  // for a while (rested, 0 to 1) the cloth loses the last of its speed and hangs where it is, carried along with the body.
  function rub(dt, quiet) {
    state.rested = quiet > 0.8 ? Math.min(3, (state.rested || 0) + dt) : 0;
    const f = 1 - Math.exp(-dt / state.lag), h = jeans.h || dt / 5, held = step(0.9, 2.0, state.rested), slow = Math.exp(-(state.lose + 9 * held) * dt), stick = 0.014 * held;
    was.set(from);   // the whole of this frame, also when it was taken in parts
    let hips = 0; for (const s of [-0.15, 0.15]) for (const b of [0, 8]) for (let k = 0; k < 3; k++) hips = Math.max(hips, Math.abs((now[b + k] - was[b + k]) * s + (now[4 + k] - was[4 + k]) * HIP + now[12 + k] - was[12 + k])); const hold = 1 - step(0.01, 0.05, hips / dt);
    for (const G of all) { const { x, p, free } = G, a = G.begun, v = G.going, r = carry(G, 1, a), grip = 1 - Math.exp(-state.grip * dt);
      if (grip > 0) for (let i = 0; i < x.length; i++) if (free[(i / 3) | 0]) p[i] += (x[i] - p[i] - r[i] / dt * h) * grip;
      for (let i = 0; i < x.length; i += 3) { for (let k = i; k < i + 3; k++) v[k] += ((x[k] - a[k] - r[k]) / dt - v[k]) * f; if (!free[i / 3]) continue; const calm = Math.max(quiet, 1 - step(0.06, 0.45, Math.sqrt(r[i] * r[i] + r[i + 1] * r[i + 1] + r[i + 2] * r[i + 2]) / dt)), stay = calm * hold; if (!(calm > 0)) continue;
        const go = Math.sqrt(v[i] * v[i] + v[i + 1] * v[i + 1] + v[i + 2] * v[i + 2]), on = go > stick; for (let k = i; k < i + 3; k++) { const to = on ? v[k] : 0; if (on) v[k] *= 1 + (slow - 1) * calm; const go2 = r[k] / dt + to; x[k] += (a[k] + go2 * dt - x[k]) * stay; p[k] += (x[k] - go2 * h - p[k]) * calm; } } }
  }
  // Friction inside the cloth: neighbouring threads drag each other along, so the whole of it swings but ripples die out at once.
  let drift = new Float32Array(0);
  function settleRipples(G) {
    const { x, p, free, near, nearN } = G, N = G.n; if (drift.length < N * 3) drift = new Float32Array(N * 3);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0, a = 0; i < N; i++, a += 3) { let X = 0, Y = 0, W = 0, c = 0; for (let k = i * nearN, e = k + nearN; k < e && near[k] >= 0; k++, c++) { const b = near[k] * 3; X += x[b] - p[b]; Y += x[b + 1] - p[b + 1]; W += x[b + 2] - p[b + 2]; } c ||= 1; drift[a] = X / c; drift[a + 1] = Y / c; drift[a + 2] = W / c; }
      for (let i = 0, a = 0; i < N; i++, a += 3) if (free[i]) for (let k = a; k < a + 3; k++) p[k] += (x[k] - p[k] - drift[k]) * 0.6;
    }
  }
  function step_(dt) {
    if (!state.on || !(dt > 0)) return; const t0 = performance.now();
    dt = Math.min(dt, 0.1); readBones(goal);
    if (!state.ready) { for (let b = 0; b < NB; b++) for (let k = 0; k < 16; k++) was[b * 16 + k] = k % 5 === 0 ? 1 : 0; placeTrims(); glide(24, 60); state.ready = true; drawAll(); state.still = 0; return; }
    // did anything move, and did it move further than a body can?
    let far = 0, any = 0; for (let b = 0; b < NB; b++) { if (b === 2) continue; const c = CENTRE[b], e = b * 16; for (let k = 0; k < 3; k++) { const d = (goal[e + k] - now[e + k]) * c.x + (goal[e + 4 + k] - now[e + 4 + k]) * c.y + (goal[e + 8 + k] - now[e + 8 + k]) * c.z + goal[e + 12 + k] - now[e + 12 + k]; if (Math.abs(d) > far) far = Math.abs(d); } for (let k = 0; k < 16; k++) any += Math.abs(goal[e + k] - now[e + k]); }
    if (!(any === any)) return;
    state.far = far; state.still = any < 3e-4 ? state.still + dt : 0;
    placeTrims(); if (state.asleep && state.still > 0) { breathe(top); return; } state.asleep = false;
    was.set(now);
    if (far > Math.max(0.12, 3.6 * dt) || !!readShoes() !== shoes.worn) { glide(14, 6); drawAll(); state.lastMs = performance.now() - t0; return; }
    // a long frame with a lot of movement is taken in a few parts, so the body is looked up again on the way
    for (const G of all) { G.begun ??= new Float32Array(G.x.length); G.going ??= new Float32Array(G.x.length); G.begun.set(G.x); }
    const parts = clamp(Math.ceil(far / 0.07), 1, 4), n = Math.max(2, Math.ceil(clamp(dt * state.rate - 0.01, 2, 14) / parts)); state.substeps = n * parts; state.far = far / parts; from.set(now);
    for (let c = 1; c <= parts; c++) { if (c > 1) was.set(now); if (c === parts) now.set(goal); else for (let k = 0; k < NB * 16; k++) now[k] = from[k] + (goal[k] - from[k]) * c / parts; run(n, dt / (n * parts), state.still > 0.8 ? 8 * (state.still - 0.8) : 0); }
    for (const G of all) settleRipples(G);
    rub(dt, 1 - step(0.06, 0.45, far / dt));
    reseat(); was.set(from); for (const G of all) { hush(G); draw(G, G.seen); } pressUnder();
    // cloth at rest on a body at rest needs no work
    let mv = 0, bad = false; for (const G of all) for (let i = 0; i < G.n * 3; i += 7) { const d = G.x[i] - G.x0[i]; if (!(d === d)) bad = true; if (d > mv) mv = d; else if (-d > mv) mv = -d; }
    if (bad) { for (const G of all) { G.x.set(G.rest); G.p.set(G.rest); } state.ready = false; return; }
    state.speed = mv / dt; if (state.still > 1 && (state.speed < 0.01 || state.still > 2.2)) { state.asleep = true; for (const G of all) G.p.set(G.x); }
    state.lastMs = performance.now() - t0;
  }

  // ---- what is drawn ----
  const looks = clothMaterials(THREE, { ...B, waistY, cuffS, jeans, top });
  function dress(G, look, pockets) {
    const list = Object.values(G.shape); let nv = 0; for (const p of list) nv += layPiece(p, nv);
    for (const p of list) { p.flip = false; const N = new Float32Array(nv * 3), P0 = new Float32Array(nv * 3); drawPiece(p, G.rest, null, P0, N, new Float32Array(nv * 2)); let s = 0; const D = G === jeans ? legD : G === top ? topD : (x, y, z) => core(Math.abs(x), y, z); for (let j = 0; j < p.fh; j += 3) for (let i = 0; i < p.fw; i += 3) { const k = (p.vo + j * p.fw + i) * 3, g = p.kind === 'collar' ? [0, 0, 0] : slope((x, y, z) => D(x, y, z), [P0[k], P0[k + 1], P0[k + 2]]); s += g[0] * N[k] + g[1] * N[k + 1] + g[2] * N[k + 2]; } if (p.kind === 'collar') { const k = (p.vo + 6 * p.fw + (p.fw >> 1)) * 3; s = N[k + 1]; } p.flip = s < 0; }
    // pockets, sewn on top of the pieces
    const tie = plan => { const P0 = new Float32Array(nv * 3), N0 = new Float32Array(nv * 3); for (const p of list) drawPiece(p, G.rest, null, P0, N0, new Float32Array(nv * 2)); return binder(list, P0); }, plan = pockets && G !== inner ? pocketPlan(G === jeans ? 'jeans' : 'top', { FEM, HIP, pit: G.style.pit }) : [], find = G.tie = tie(), pk = plan.length ? layPockets(plan, find, nv) : null; if (pk) nv += pk.n;
    // the turned edge of a hem: round the edge and a little way up the inside
    const lip = [], fall = look.lip; for (const p of list) for (const side of p.lips || []) { const f = (j, i) => p.vo + j * p.fw + i, n = side === 'left' || side === 'right' ? p.fh : p.fw, line = d => Array.from({ length: n }, (_, k) => side === 'bottom' ? f(p.fh - 1 - d, k) : side === 'top' ? f(d, k) : side === 'left' ? f(k, d) : f(k, p.fw - 1 - d)); lip.push({ p, e: line(0), a: line(1), b: line(2), side, vo: nv }); nv += n * 4; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), F = new Float32Array(nv * 2), R0 = new Float32Array(nv * 3), UV = new Float32Array(nv * 4), K = new Float32Array(nv * 2), idx = [];
    const KIND = { under: 0, body: 0, front: 1, back: 2, sleeve: 3, collar: 4, hip: 0, leg: 1 };
    for (const p of list) {
      const e = p.edge || (() => [1, 1]), mid = (f, r, c) => { const r0 = Math.floor(r), c0 = Math.floor(c), r1 = Math.min(p.R, r0 + 1), c1 = Math.min(p.C, c0 + 1), u = c - c0, v = r - r0, a = f(r0, c0), b = f(r0, c1), g = f(r1, c0), h = f(r1, c1); return a.map((_, k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (g[k] * (1 - u) + h[k] * u) * v); };
      for (let j = 0; j < p.fh; j++) for (let i = 0; i < p.fw; i++) { const k = p.vo + j * p.fw + i, uv = mid(p.uv, j / 2, i / 2), ed = mid(e, j / 2, i / 2); UV.set([...uv, ...ed], k * 4); K[k * 2] = KIND[p.kind]; const s = p.seams || {}, L = p.lv(Math.min(p.R - 1, j >> 1), Math.min(p.C, i >> 1)), W = p.lu(Math.min(p.R, j >> 1), Math.min(p.C - 1, i >> 1)); let d = 1; if (s.top) d = Math.min(d, j / 2 * L); if (s.bottom) d = Math.min(d, (p.fh - 1 - j) / 2 * L); if (s.left) d = Math.min(d, i / 2 * W); if (s.right) d = Math.min(d, (p.fw - 1 - i) / 2 * W); K[k * 2 + 1] = Math.min(d, 0.06); }
      for (let j = 0; j < p.fh - 1; j++) for (let i = 0; i < p.fw - 1; i++) { const a = p.vo + j * p.fw + i, b = a + 1, c = a + p.fw, d = c + 1; if (p.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    }
    for (const l of lip) { const n = l.e.length, out = (l.side === 'bottom' || l.side === 'left') !== !!l.p.flip; for (let q = 0; q < 4; q++) for (let k = 0; k < n; k++) { const v = l.vo + q * n + k, s = q < 2 ? l.e[k] : q === 2 ? l.a[k] : l.b[k]; UV.copyWithin(v * 4, s * 4, s * 4 + 4); K[v * 2] = KIND[l.p.kind] + 10; K[v * 2 + 1] = 1; }
      for (let q = -1; q < 3; q++) for (let k = 0; k < n - 1; k++) { const g = (qq, i) => qq < 0 ? l.e[i] : l.vo + qq * n + i, a = g(q, k), b = g(q, k + 1), c = g(q + 1, k), d = g(q + 1, k + 1); if (out) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } }
    if (pk) { for (let k = 0; k < pk.n; k++) { const v = pk.vo + k; for (let c = 0; c < 2; c++) UV[v * 4 + c] = [0, 1, 2, 3].reduce((s, e) => s + UV[pk.I[k * 4 + e] * 4 + c] * pk.W[k * 4 + e], 0); UV[v * 4 + 2] = pk.cut[k * 2]; UV[v * 4 + 3] = pk.cut[k * 2 + 1]; K[v * 2] = pk.kind[k * 2]; K[v * 2 + 1] = pk.kind[k * 2 + 1]; } for (const i of pk.idx) idx.push(i); }
    const geo = new THREE.BufferGeometry(), dyn = (n, a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b; };
    G.draw = { list, pk, lip, lipT: fall, P, N, F, up: [dyn('position', P, 3), dyn('normal', N, 3), dyn('aFold', F, 2)] };
    geo.setAttribute('aRest', new THREE.BufferAttribute(R0, 3)); geo.setAttribute('aCut', new THREE.BufferAttribute(UV, 4)); geo.setAttribute('aKind', new THREE.BufferAttribute(K, 2)); geo.setIndex(idx);
    const keep = G.x; G.x = G.rest; draw(G); R0.set(P); G.x = keep;
    const mesh = G.mesh = new THREE.Mesh(geo, look.material); mesh.name = G.name + ' (cloth)'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); return mesh;
  }
  // A fold in the denim can be narrower than the gap between two points of the outer top, and would stand out through it. Where the top lies over them the jeans are pressed flat under it.
  const PRESS = { at: null, turn: 0 }, ROOM = 0.007;   // folded double, the denim needs a little room
  function pressUnder() {
    const D = top.draw, E = jeans.draw; if (!D || !E) return; const { P, N } = D, b = D.list.find(p => p.kind === 'body'), { fw, fh, vo } = b, J = E.P;
    const at = PRESS.at ??= new Int32Array(J.length / 3).fill(-1), turn = PRESS.turn = PRESS.turn + 1 & 15, from = (fh >> 2) & ~1;
    for (let k = 0; k < at.length; k++) {
      const a = k * 3, X = J[a], Y = J[a + 1], W = J[a + 2], far = v => { const o = (vo + v) * 3, x = P[o] - X, y = P[o + 1] - Y, z = P[o + 2] - W; return x * x + y * y + z * z; };
      let q = at[k], d = q < 0 ? 1e9 : far(q);
      const by = d > 0.03 && d < 1e8 ? 6 : 2; if (q < 0 || (k & 15) === turn) for (let j = from; j < fh; j += by) for (let i = 0; i < fw; i += by) { const e = far(j * fw + i); if (e < d) { d = e; q = j * fw + i; } }
      if (d < 0.01) for (let g = 0; g < 12; g++) { const i = q % fw, j = (q - i) / fw; let c = -1; for (let r = Math.max(0, j - 1); r <= Math.min(fh - 1, j + 1); r++) for (let s = Math.max(0, i - 1); s <= Math.min(fw - 1, i + 1); s++) { const e = far(r * fw + s); if (e < d) { d = e; c = r * fw + s; } } if (c < 0) break; q = c; }
      at[k] = q; if (d > 9e-4) continue; const i = q % fw; if (i === 0 || i === fw - 1 || q >= fw * (fh - 1)) continue;   // by an open edge or the hem they may show
      const o = (vo + q) * 3, nx = N[o], ny = N[o + 1], nz = N[o + 2], h = (X - P[o]) * nx + (Y - P[o + 1]) * ny + (W - P[o + 2]) * nz + ROOM; if (h <= 0 || d - (h - ROOM) ** 2 > 3e-4) continue;
      J[a] -= nx * h; J[a + 1] -= ny * h; J[a + 2] -= nz * h;
    }
  }
  // Cloth caught between two things (a hip and a chair, one fold and the next) is never quite at rest: it trembles by a millimetre or so, and
  // where two layers lie together that decides which of them is seen, so they flicker. What is drawn goes along with the body and
  // follows the cloth only once it has moved further than that, and otherwise eases towards it.
  const TREMBLE = 0.0015;
  function hush(G) {
    const x = G.x; if (!G.seen) { G.seen = Float32Array.from(x); return; } const s = G.seen, go = carry(G, 1, s);
    for (let i = 0; i < x.length; i += 3) { const X = s[i] + go[i], Y = s[i + 1] + go[i + 1], W = s[i + 2] + go[i + 2], a = x[i] - X, b = x[i + 1] - Y, c = x[i + 2] - W, d = Math.sqrt(a * a + b * b + c * c), k = d > TREMBLE ? Math.max(0.05, 1 - TREMBLE / d) : 0.05; s[i] = X + a * k; s[i + 1] = Y + b * k; s[i + 2] = W + c * k; }
  }
  function draw(G, x = G.x) {
    const D = G.draw, { P, N, F, lip, lipT } = D; if (!D) return; for (const p of D.list) drawPiece(p, x, G.nrm, P, N, F);
    for (const l of lip) { const n = l.e.length; for (let k = 0; k < n; k++) { const e = l.e[k] * 3, a = l.a[k] * 3, b = l.b[k] * 3, nx = N[e], ny = N[e + 1], nz = N[e + 2]; let ox = P[e] - P[a], oy = P[e + 1] - P[a + 1], oz = P[e + 2] - P[a + 2]; const L = 1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) + 1e-9); ox *= L; oy *= L; oz *= L; const w = lipT * 0.45;
      let q = (l.vo + k) * 3; P[q] = P[e] + ox * w - nx * lipT * 0.5; P[q + 1] = P[e + 1] + oy * w - ny * lipT * 0.5; P[q + 2] = P[e + 2] + oz * w - nz * lipT * 0.5; N[q] = ox; N[q + 1] = oy; N[q + 2] = oz;
      q += n * 3; P[q] = P[e] - nx * lipT; P[q + 1] = P[e + 1] - ny * lipT; P[q + 2] = P[e + 2] - nz * lipT; N[q] = -nx; N[q + 1] = -ny; N[q + 2] = -nz;
      q += n * 3; P[q] = P[a] - N[a] * lipT; P[q + 1] = P[a + 1] - N[a + 1] * lipT; P[q + 2] = P[a + 2] - N[a + 2] * lipT; N[q] = -N[a]; N[q + 1] = -N[a + 1]; N[q + 2] = -N[a + 2];
      q += n * 3; P[q] = P[b]; P[q + 1] = P[b + 1]; P[q + 2] = P[b + 2]; N[q] = -N[b]; N[q + 1] = -N[b + 1]; N[q + 2] = -N[b + 2]; } }
    if (D.pk) drawPockets(D.pk, P, N, F);
    if (G === jeans) { G.buttons?.userData.draw(P, N); for (const u of D.up) u.needsUpdate = true; return; }
    // how much of a breath reaches each spot: the same sum as for the skin under it (rigShader in public-human.js), less and less down a sleeve
    if (!D.at) { const n = P.length / 3; D.at = new Float32Array(n * 3); D.air = new Float32Array(n); D.arm = new Float32Array(n).fill(1); for (const p of D.list) if (p.kind === 'sleeve') { for (let j = 0; j < p.fh; j++) for (let i = 0; i < p.fw; i++) D.arm[p.vo + j * p.fw + i] = 1 - step(0, 10, j); for (const l of lip) if (l.p === p) D.arm.fill(0, l.vo, l.vo + 4 * l.e.length); } }
    D.at.set(P); for (let i = 0, a = 0; i < D.air.length; i++, a += 3) { const x = P[a] - now[28], y = P[a + 1] - now[29], z = P[a + 2] - now[30]; D.air[i] = D.arm[i] * step(HIP + 0.16, HIP + 0.44, now[20] * x + now[21] * y + now[22] * z) * step(-0.04, 0.10, now[24] * x + now[25] * y + now[26] * z); }
    for (const u of D.up) u.needsUpdate = true; breathe(G);
  }
  // The chest rises and the shirt lying on it rises with it, asleep or not. The cloth itself is worked out as if the breath were held, so the chest never pushes through it or drags it along.
  function breathe(G) {
    const D = G.draw, { P, N, at, air } = D; if (!at) return; const b = breath.value || 0, X = now[24] * b, Y = now[25] * b, W = now[26] * b;
    for (let i = 0, a = 0; i < air.length; i++, a += 3) { const k = air[i]; if (k === 0) continue; P[a] = at[a] + X * k; P[a + 1] = at[a + 1] + Y * k; P[a + 2] = at[a + 2] + W * k; }
    D.up[0].needsUpdate = true; G.buttons?.userData.draw(P, N);
  }
  const drawAll = () => { for (const G of all) { G.seen?.set(G.x); draw(G); } PRESS.at?.fill(-1); pressUnder(); };
  const inner = cutUnder(); dress(jeans, looks.jeans, true); dress(top, looks.top, true); { const m = dress(inner, looks.under), g = m.geometry, P = g.attributes.position.array, n = P.length / 3, b = new Float32Array(n * 2), w = new Float32Array(n); for (let i = 0; i < n; i++) { b[i * 2] = 1; w[i] = step(HIP + 0.06, HIP + 0.26, P[i * 3 + 1]); } g.setAttribute('aBone', new THREE.BufferAttribute(b, 2)); g.setAttribute('aBoneW', new THREE.BufferAttribute(w, 1)); }
  coverSkin(THREE, { ...B, neck: neckRim });
  // buttons, belt
  if (!FEM) { const S = top.style, list = []; for (let k = 0; k < 7; k++) { const y = lerp(S.pit + 0.112, S.front + 0.055, k / 6), row = y > S.pit ? 'front' : 'body'; list.push({ ...top.tie(lerp(S.edge[0], S.edge[1], clamp((S.pit - y) / (S.pit - S.front), 0, 1)) + 0.016 + 0.012 * step(S.pit, S.pit + 0.12, y), y, true, [row]), up: 0.0012 }); }
    for (const m of [1, -1]) list.push({ ...top.tie(0.117 * m, S.pit + 0.026, true, ['body', 'front']), up: 0.0092 }); top.buttons = createButtons(THREE, list, { color: 0x5b4330 }); group.add(top.buttons); }
  const chestButtons = FEM ? null : pinnedButtons(THREE, [0.418, 0.454, 0.490].map(h => { const p = [0, HIP + h, reachTo(worn, 0, HIP + h, -0.008, 0, 0, 1, 0.0050) - 0.008]; return { i: [0, 0, 0, 0], w: [1, 0, 0, 0], p, n: slope(worn, p) }; }), { r: 0.0048, color: 0x2a2623 }); if (chestButtons) group.add(chestButtons);
  const belt = createBelt(THREE, { y: waistY - 0.018, high: FEM ? 0.026 : 0.034, leather: FEM ? 0x7a4524 : 0x3f2618, brass: FEM ? 0xc9a55c : 0xb9975a, denim: FEM ? 0x46618a : 0x2b3a56, ring: (() => { const row = jeans.shape.hip.id, pts = Array.from({ length: 36 }, (_, c) => { const p = jeans.at(row(1, c)); return [p[0], p[2]]; }), cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); return t => { const u = ((t / TAU * 36) % 36 + 36) % 36, i = Math.floor(u), f = u - i, q = k => pts[(i + k + 36) % 36]; return [0, 1].map(k => cr(q(-1)[k], q(0)[k], q(1)[k], q(2)[k], f)); }; })() }); group.add(belt.group);
  function placeTrims() { belt.place(bones.value[0]); if (chestButtons) { chestButtons.matrix.copy(bones.value[1]).multiply(mB.makeTranslation(0, 0, (breath.value || 0) * 0.95)); chestButtons.matrixWorldNeedsUpdate = true; } }

  // names the rest of the page and the tests read
  for (const G of all) { G.pos = G.x; G.cI = G.links.I.map(v => v / 3); G.cJ = G.links.J.map(v => v / 3); G.cL = G.links.L; G.cK = G.links.K; }
  return { dbg: { chair, core, topD, trunkHit, hit, inner, meet, now, was }, inner, state, redraw: drawAll, step: step_, shoes, jeans, top, looks, settle(n = 60) { for (let k = 0; k < n; k++) { state.still = 0; state.asleep = false; step_(1 / 60); } }, dispose() { for (const G of all) { G.mesh.geometry.dispose(); G.mesh.material.dispose(); } belt.dispose(); for (const b of [top.buttons, chestButtons]) if (b) { b.geometry.dispose(); b.material.dispose(); b.dispose(); } inner.mesh.geometry.dispose(); inner.mesh.material.dispose(); } };
}

// Which skin lies hidden under the clothes. 1 is not drawn at all; between 0 and 1 it is drawn in a little, so an edge never shows skin through cloth.
// neck(angle) gives [height, radius] of the under layer's neck opening, measured round the neck.
export function coverSkin(THREE, { geo, hairs = [], canonical, Z, HIP, SH, AN, NECK, aD, neck }) {
  for (const h of hairs) if (/^(arms|legs) hair/.test(h.name)) coverSkin(THREE, { geo: h.geometry, canonical, Z, HIP, SH, AN, NECK, aD, neck });
  const P = geo.getAttribute('position').array, AB = geo.getAttribute('aBone').array, AW = geo.getAttribute('aBoneW').array, n = P.length / 3, legs = new Float32Array(n), top = new Float32Array(n), cuff = Z.upperArm + Z.forearm - 0.012, waist = HIP + 0.088;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], b = canonical(AW[i] >= 0.5 ? AB[i * 2] : AB[i * 2 + 1]), arm = b >= 3 && b <= 4 || b >= 9 && b <= 10, leg = b === 6 || b === 7 || b === 12 || b === 13;
    if (arm) { const s = (Math.abs(x) - SH.x) * aD[0] + (y - SH.y) * aD[1]; top[i] = 1 - step(cuff - 0.075, cuff - 0.045, s); }
    else if (leg || b === 0) legs[i] = step(AN.y + 0.05, AN.y + 0.135, y) * (1 - step(waist - 0.02, waist - 0.005, y));
    if (b === 0 && y > waist - 0.03 || b === 1 || b === 2 && y < NECK.y + 0.02) { const dx = x, dz = z - NECK.z, [h, r] = neck(Math.atan2(dx, dz)), d = Math.max(h - y, Math.hypot(dx, dz) - r); top[i] = Math.max(top[i], step(0.002, 0.020, d)); }
  }
  geo.setAttribute('aCov', new THREE.BufferAttribute(legs, 1)); geo.setAttribute('aCovS', new THREE.BufferAttribute(top, 1));
}
