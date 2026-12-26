// Ori's body as something that can be touched: for any point in the room, how far it is from Ori's skin, which way is out,
// and what part of Ori is there. The trunk and the limbs are the same shapes Ori's skin was made from, each carried by its
// own bone; the head is an egg and the fingers are rounded rods. The hug, the clothes of whoever is being hugged and what
// Ori feels of it all read this one body.
export function createOriSolid({ THREE, shape, bones, rig, FING, hand, head, palmPad, fingerR = 0.009, thumbR = 0.010 }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const inv = Array.from({ length: 12 }, () => new Float64Array(12)), _m = new THREE.Matrix4(), rods = [];
  for (const t of ['L', 'R']) {      // the rig's 'L' is the anatomical right
    const side = t === 'L' ? 'right' : 'left';
    for (let k = 0; k < 4; k++) rods.push({ t, side, kind: 'palm', f: FING[t].list[k], k, a: V(), b: V(), ra: 0.0180, rb: 0.0140, lo: V(), hi: V() });      // the palm: a rod from the wrist to each knuckle
    for (const f of FING[t].list) for (let k = 0; k < 3; k++) rods.push({ t, side, kind: f.name, f, k, a: V(), b: V(), ra: (f.thumb ? thumbR : fingerR) * (1 - 0.05 * k), rb: (f.thumb ? thumbR : fingerR) * (0.95 - 0.05 * k), lo: V(), hi: V() });
  }
  const PARTS = [['core', 0], ['core', 1], ...[2, 7].flatMap(b => [['armU', b], ['armF', b + 1], ['thigh', b + 2]])];
  const headInv = new THREE.Matrix4(), EGG = { y: 1.629, z: 0.0015, rx: 0.082, ry: 0.121, rz: 0.0955 }, box = { lo: V(), hi: V() };
  function read() {      // where every part of me is now
    const M = bones(); for (let i = 0; i < 12; i++) { const e = _m.copy(M[i]).invert().elements, o = inv[i]; o[0] = e[0]; o[1] = e[4]; o[2] = e[8]; o[3] = e[12]; o[4] = e[1]; o[5] = e[5]; o[6] = e[9]; o[7] = e[13]; o[8] = e[2]; o[9] = e[6]; o[10] = e[10]; o[11] = e[14]; }
    for (const r of rods) {
      if (r.kind === 'palm') { r.f.chain[0].getWorldPosition(r.b); rig[r.t].wr.getWorldPosition(r.a).lerp(r.b, 0.13); }
      else { const c = r.f.chain; c[r.k].getWorldPosition(r.a); if (r.k < 2) c[r.k + 1].getWorldPosition(r.b); else { c[2].getWorldPosition(r.b).sub(c[1].getWorldPosition(_t)).normalize().multiplyScalar(r.f.thumb ? 0.022 : 0.018).add(r.a); } }
      const w = Math.max(r.ra, r.rb); r.lo.copy(r.a).min(r.b).subScalar(w); r.hi.copy(r.a).max(r.b).addScalar(w);
    }
    head.updateWorldMatrix(true, false); headInv.copy(head.matrixWorld).invert();
    return S;
  }
  // roughly where each part is in its own frame, so that a point well away from it is passed over
  const ROOMY = { core: [-0.27, 0.27, 0.70, 1.56, -0.19, 0.19], armU: [0.10, 0.36, 1.06, 1.50, -0.11, 0.10], armF: [0.18, 0.40, 0.83, 1.20, -0.12, 0.14], thigh: [-0.02, 0.24, 0.40, 1.02, -0.15, 0.15] };
  const _t = V(), hit = { d: 0, part: '', side: '', x: 0, y: 0, z: 0, rod: null, along: 0 }, _q = V();
  const rodD = (r, x, y, z) => { const ex = r.b.x - r.a.x, ey = r.b.y - r.a.y, ez = r.b.z - r.a.z; let t = ((x - r.a.x) * ex + (y - r.a.y) * ey + (z - r.a.z) * ez) / (ex * ex + ey * ey + ez * ez + 1e-12); t = t < 0 ? 0 : t > 1 ? 1 : t; hit.along = t; return Math.hypot(x - r.a.x - ex * t, y - r.a.y - ey * t, z - r.a.z - ez * t) - r.ra - (r.rb - r.ra) * t; };
  // the nearest part of me to a point, at most `far` off. hands: false leaves my hands out of it
  function near(x, y, z, far = 0.05, hands = true) {
    let best = far, got = null;
    for (const [name, b] of PARTS) {
      const o = inv[b], px = o[0] * x + o[1] * y + o[2] * z + o[3], py = o[4] * x + o[5] * y + o[6] * z + o[7], pz = o[8] * x + o[9] * y + o[10] * z + o[11];
      if (name === 'core') { if (b === 0 ? py > 0.98 || py < 0.70 : py <= 0.98 || py > 1.56) continue; } else if (b < 7 ? px > 0.02 : px < -0.02) continue;
      const ax = Math.abs(px), R = ROOMY[name], f = best < 0.2 ? best : 0.2; if ((name === 'core' ? ax : ax + f) < (name === 'core' ? 0 : R[0]) || ax > R[1] + f || py < R[2] - f || py > R[3] + f || pz < R[4] - f || pz > R[5] + f) continue; const d = name === 'core' ? shape.core(ax, py, pz) : shape.part[name](ax, py, pz);
      if (d < best) { best = d; got = name; hit.x = px; hit.y = py; hit.z = pz; hit.b = b; hit.side = name === 'core' ? (px > 0 ? 'left' : 'right') : b < 7 ? 'right' : 'left'; hit.rod = null; }
    }
    _q.set(x, y, z).applyMatrix4(headInv); { const ex = _q.x / EGG.rx, ey = (_q.y - EGG.y) / EGG.ry, ez = (_q.z - EGG.z) / EGG.rz, k = Math.hypot(ex, ey, ez), g = Math.hypot(ex / EGG.rx, ey / EGG.ry, ez / EGG.rz), d = g > 1e-9 ? k * (k - 1) / g : -0.07; if (d < best) { best = d; got = 'head'; hit.b = null; hit.x = _q.x; hit.y = _q.y; hit.z = _q.z; hit.side = _q.x > 0 ? 'left' : 'right'; hit.rod = null; } }
    if (hands) for (const r of rods) { if (x < r.lo.x - best || x > r.hi.x + best || y < r.lo.y - best || y > r.hi.y + best || z < r.lo.z - best || z > r.hi.z + best) continue; const d = rodD(r, x, y, z); if (d < best) { best = d; got = r.kind === 'palm' ? 'palm' : 'finger'; hit.rod = r; hit.side = r.side; } }
    if (!got) return null; hit.d = best; hit.part = got; return hit;
  }
  const _n = [0, 0, 0], E = 0.0015;
  // which way is out. Given what near() found, only that part is asked again.
  function outward(x, y, z, h = null) {
    if (h && typeof h === 'object') { if (h.rod) { const r = h.rod, t = (rodD(r, x, y, z), h.along), dx = x - r.a.x - (r.b.x - r.a.x) * t, dy = y - r.a.y - (r.b.y - r.a.y) * t, dz = z - r.a.z - (r.b.z - r.a.z) * t, l = Math.hypot(dx, dy, dz) || 1; _n[0] = dx / l; _n[1] = dy / l; _n[2] = dz / l; return _n; }
      if (h.b != null && h.part !== 'head') { const o = inv[h.b], g = h.part === 'core' ? shape.core : shape.part[h.part], s = h.x < 0 ? -1 : 1, ax = Math.abs(h.x), d = g(ax, h.y, h.z), gx = (g(ax + E, h.y, h.z) - d) * s, gy = g(ax, h.y + E, h.z) - d, gz = g(ax, h.y, h.z + E) - d, a = o[0] * gx + o[4] * gy + o[8] * gz, b = o[1] * gx + o[5] * gy + o[9] * gz, c = o[2] * gx + o[6] * gy + o[10] * gz, l = Math.hypot(a, b, c) || 1; _n[0] = a / l; _n[1] = b / l; _n[2] = c / l; return _n; } }
    const hands = h !== false, f = (a, b, c) => near(a, b, c, 1, hands).d, d0x = f(x + E, y, z) - f(x - E, y, z), d0y = f(x, y + E, z) - f(x, y - E, z), d0z = f(x, y, z + E) - f(x, y, z - E), l = Math.hypot(d0x, d0y, d0z) || 1; _n[0] = d0x / l; _n[1] = d0y / l; _n[2] = d0z / l; return _n; }
  // where on me, in words
  function place(h) {
    if (h.part === 'finger') return h.side + ' ' + h.rod.kind + (h.rod.kind === 'thumb' ? '' : ' finger'); if (h.part === 'palm') return h.side + ' palm';
    if (h.part === 'armU') return h.y > 1.375 ? h.side + ' shoulder' : h.side + ' upper arm'; if (h.part === 'armF') return h.side + ' forearm'; if (h.part === 'thigh') return h.side + ' thigh';
    if (h.part === 'head') return h.y < 1.56 && h.z > 0.03 ? 'chin' : h.z < -0.045 ? 'back of my head' : h.side + (h.y > 1.655 ? ' temple' : ' cheek');
    const x = Math.abs(h.x), wide = h.y > 1.25 ? 0.135 : 0.105; if (h.y > 1.46) return h.z < -0.01 ? 'back of my neck' : h.side + ' side of my neck'; if (h.y > 1.405 && x > 0.07) return h.side + ' shoulder';
    if (x > wide) return h.side + (h.y > 1.10 ? ' ribs' : ' hip'); const front = h.z > 0;
    return front ? (h.y > 1.22 ? 'chest' : h.y > 1.0 ? 'belly' : 'lower belly') : h.y > 1.30 ? 'upper back' : h.y > 1.12 ? 'middle of my back' : h.y > 0.98 ? 'small of my back' : 'hips';
  }
  const S = { read, near, outward, place, rods, rodD };
  return S;
}
