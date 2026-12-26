// Coffee on the porch: the two mugs on the little table between the chairs, and what can be done with them.
// The near chair's mug is on its right and the far chair's on its left, so each is picked up with the hand beside the table.
// Nothing is played back. The coffee is a weight of hot water in a stoneware mug: it steams, cools through the open top and the
// walls, stays level when the mug tips, and goes down by what is drunk.
import { MUG } from './porch-furnishings.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RAD = Math.PI / 180;
const POURED = 63, CUP_J = 260, FULL_KG = 0.225;                                  // how hot it is poured, the mug's own heat (J/K), and a full mug of coffee
export const COFFEE_KG = 0.31;                                                    // the empty mug
const PROFILE = [[-0.041, 0.031], [-0.033, 0.035], [-0.024, 0.037], [0.020, 0.040], [0.038, 0.040], [0.042, 0.0384]];
export function mugRadius(y) { let i = 1; while (i < PROFILE.length - 1 && y > PROFILE[i][0]) i++; const [a, r0] = PROFILE[i - 1], [b, r1] = PROFILE[i]; return r0 + (r1 - r0) * clamp((y - a) / (b - a), 0, 1); }
const inside = h => h < 0.020 ? 0.029 + (h - 0.009) / 0.011 * 0.004 : 0.033 + (h - 0.020) / 0.049 * 0.0035;      // inner radius, h up from the foot
const LOW = 0.010, HIGH = 0.0705;                                                 // where the coffee stands in an empty and a full mug
export const levelOf = f => LOW + (HIGH - LOW) * clamp(f, 0, 1);
export const pourAngle = f => Math.atan2(MUG.h - 0.001 - levelOf(f), 0.0365);     // how far it tips before the coffee is at the rim
// grams of water a cubic metre of air holds at this temperature
const vapour = c => { const p = 610.94 * Math.exp(17.625 * c / (c + 243.04)); return p / (461.5 * (c + 273.15)) * 1000; };
export const coffeeWord = c => c > 60 ? 'too hot to do more than sip at' : c > 50 ? 'hot' : c > 42 ? 'just right' : c > 33 ? 'lukewarm' : 'gone cold';

// ---- the mugs themselves ----
export function buildPorchCoffee({ THREE, table, chairs, random = Math.random }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), q = new THREE.Quaternion(), v = V(), steamMap = softPuff(THREE, random);
  const mugs = table.userData.mugs.map((g, i) => {
    const m = { i, key: i ? 'porch far' : 'porch near', side: i ? 'L' : 'R', g, level: g.userData.level, by: null, full: 1, c: POURED - 2 - 3 * i, home: null, steam: null, tip: 0, had: 0 };
    // the handle points away from where the palm comes in, so the fingers close on the round of the mug and never on the handle
    const ry = chairs[i].rotation.y, sg = i ? 1 : -1, ahead = V(Math.sin(ry), 0, Math.cos(ry)), left = V(Math.cos(ry), 0, -Math.sin(ry)), at = V().addScaledVector(left, -sg * Math.cos(MUG.turn)).addScaledVector(ahead, Math.sin(MUG.turn));
    g.userData.cup.rotation.y = sg * MUG.spin; g.rotation.y = Math.atan2(-at.z, at.x); m.home = { p: g.position.clone(), q: g.quaternion.clone() }; m.steam = steam(THREE, steamMap, random); table.parent.add(m.steam.o); return m;
  });
  const set = m => { const h = levelOf(m.full); m.level.visible = m.full > 0.012; m.level.userData.foam.visible = m.full > 0.93;
    // the coffee stays level in the world however the mug is tipped: a tilted slice through a round mug is an oval
    m.g.getWorldQuaternion(q).invert(); const up = v.copy(UP).applyQuaternion(q), cos = clamp(up.y, 0.35, 1), r = inside(h); m.level.position.y = h - MUG.mid;
    m.level.quaternion.setFromUnitVectors(UP, up); const flat = Math.hypot(up.x, up.z);
    if (flat > 1e-4) { const turn = Math.atan2(-up.z, up.x); m.level.quaternion.multiply(q.setFromAxisAngle(UP, turn)); } m.level.scale.set(r / cos, 1, r); };
  const api = { mugs, of: key => mugs.find(m => m.key === key), home(m) { table.add(m.g); m.g.position.copy(m.home.p); m.g.quaternion.copy(m.home.q); m.by = null; },
    kg: m => COFFEE_KG + FULL_KG * m.full, wall: m => m.wall ?? m.c, drink(m, part) { m.full = Math.max(0, m.full - part); m.had += part; },
    step(dt, { air = 21, wind = 0, dir = null, damp = 0.5, seen = () => true, night = 0, px = 900, shown = true }) {
      for (const m of mugs) {
        const J = CUP_J + FULL_KG * 4186 * m.full, over = m.c - air, breeze = 1 + 0.8 * wind;
        const lost = over * (0.0215 * 9 + 0.0040 * 9) * breeze + (m.full > 0.012 ? 0.0040 * 0.0075 * breeze * Math.max(0, vapour(m.c) - damp * vapour(air)) * 2380 : 0);
        m.c = Math.max(Math.min(m.c, air), m.c - lost * dt / J); m.wall = air + 0.90 * (m.c - air);
        // someone brings out the pot when a mug is empty or cold, nobody has it, and nobody is looking
        if (!m.by && (m.full < 0.30 || m.c < 40) && !seen(m)) { m.full = 1; m.c = POURED; m.had = 0; }
        if (!shown) { m.steam.o.visible = false; continue; }
        set(m); m.level.getWorldPosition(v); m.level.parent && m.steam.o.parent.worldToLocal(v);
        const wet = m.full > 0.012 ? Math.max(0, vapour(m.c) - vapour(air)) : 0, cold = clamp((26 - air) / 26, 0.12, 1.25);      // it shows up far better in cold air
        m.steam.step(dt, v, dir, wind, clamp(wet / 130, 0, 1) * (0.30 + 0.70 * cold), night, px);
      } } };
  return api;
}
// one soft, lumpy puff, drawn here
function softPuff(THREE, random) {
  const n = 64, d = new Uint8Array(n * n * 4), blobs = Array.from({ length: 14 }, () => [0.5 + 0.44 * (random() - 0.5), 0.5 + 0.44 * (random() - 0.5), 0.10 + 0.13 * random()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + 0.5) / n, w = (y + 0.5) / n; let a = 0; for (const [bx, by, r] of blobs) a += Math.exp(-((u - bx) ** 2 + (w - by) ** 2) / (r * r)); const edge = clamp(1 - Math.hypot(u - 0.5, w - 0.5) * 2.05, 0, 1), k = (y * n + x) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = 255 * clamp(a / 4.2, 0, 1) * edge * edge * (3 - 2 * edge); }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function steam(THREE, map, random) {
  const N = 16, pos = new Float32Array(N * 3), look = new Float32Array(N * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('look', new THREE.BufferAttribute(look, 3));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, px: { value: 900 }, tint: { value: 0.9 } },
    vertexShader: 'attribute vec3 look; uniform float px; varying vec2 vL; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(700.0, look.x * px / max(0.08, -mv.z)); vL = look.yz; vL.x *= smoothstep(0.10, 0.45, -mv.z); }',
    fragmentShader: `uniform sampler2D map; uniform float tint; varying vec2 vL; void main() { vec2 c = gl_PointCoord - 0.5; float s = sin(vL.y), k = cos(vL.y); float a = texture2D(map, mat2(k, s, -s, k) * c + 0.5).a * vL.x; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.93, 0.95, 0.97) * tint, a);
      #include <colorspace_fragment>
    }` });
  const o = new THREE.Points(g, mat); o.frustumCulled = false; o.renderOrder = 8; o.name = 'Coffee steam';
  const puffs = Array.from({ length: N }, (_, i) => ({ age: -i * 0.17, life: 2.4 + 0.6 * random(), x: 0, y: 0, z: 0, seed: random() * 40, live: false }));
  return { o, step(dt, from, dir, wind, much, night, px) {
    let any = false; mat.uniforms.px.value = px; mat.uniforms.tint.value = 1 - 0.72 * night;
    puffs.forEach((p, i) => { p.age += dt;
      if (p.age >= p.life || !p.live && p.age >= 0) { if (p.age >= p.life) p.age = 0; p.live = true; p.seed += 1.7; const a = p.seed * 2.4, r = 0.021 * Math.sqrt((p.seed * 0.618) % 1); p.x = from.x + r * Math.cos(a); p.z = from.z + r * Math.sin(a); p.y = from.y + 0.002; p.life = 1.9 + 1.0 * random(); }
      if (p.age < 0) { look[i * 3 + 1] = 0; return; }
      const t = p.age / p.life, go = 0.25 * wind * t; p.y += (0.085 - 0.030 * t) * dt; if (dir) { p.x += dir.x * go * dt; p.z += dir.z * go * dt; } const curl = 0.026 * t; p.x += Math.sin(p.age * 2.3 + p.seed) * curl * dt; p.z += Math.cos(p.age * 1.9 + p.seed * 1.3) * curl * dt;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; look[i * 3] = 0.040 + 0.085 * t; look[i * 3 + 1] = 0.34 * much * Math.min(1, t / 0.14) * (1 - t) ** 1.5; look[i * 3 + 2] = p.seed + 0.5 * p.age; any ||= look[i * 3 + 1] > 0.003; });
    o.visible = any; g.attributes.position.needsUpdate = g.attributes.look.needsUpdate = true;
  } };
}

// how far a point in a mug's own frame is from its glaze, handle and all. side: 1 for the left hand's mug, -1 for the right's
function mugGap(THREE, side) {
  const Y = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), c = new THREE.Vector3(), handle = MUG.handle.map(p => new THREE.Vector3(p[0], p[1] - MUG.mid, p[2]).applyAxisAngle(Y, side * MUG.spin));
  return p => { const over = Math.abs(p.y) - MUG.h / 2, wall = Math.hypot(p.x, p.z) - mugRadius(p.y); let g = over > 0 ? Math.hypot(Math.max(0, wall), over) : wall;
    for (let i = 1; i < handle.length; i++) { s.copy(handle[i]).sub(handle[i - 1]); const t = clamp(c.copy(p).sub(handle[i - 1]).dot(s) / s.lengthSq(), 0, 1); g = Math.min(g, c.copy(handle[i - 1]).addScaledVector(s, t).distanceTo(p) - 0.0044); } return g; };
}
// ---- a companion drinks theirs ----
const GRIPS = {}, ELBOWS = [[-40, -45, 14, -130, -31, 30, -9], [-30, -48, 48, -130, -45, 6, 26], [-50, -20, 20, -125, -40, 25, 10], [-60, -40, 30, -120, -20, 15, 0]];      // arms to start from when lifting a mug to the lips
export function coffeeTask({ THREE, coffee, chairOf, parts }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), M4 = () => new THREE.Matrix4(), _c = V();
  let gapTo = null;
  // where the mug sits in the hand: its round against the palm, its length toward the thumb, its handle out past the fingertips
  // held level to lift it off the table, and at a slant to drink, the fingers pointing up across it
  const SEAT = { gap: 0.0015, along: 0.030, up: 0.004 }, SLANT = 42 * RAD;
  function seat(k, t, slant = 0) { const h = k.handLocal(t), y = h.thumb.clone(), x = h.n.clone().addScaledVector(y, -h.n.dot(y)).normalize(), z = x.clone().cross(y), off = GRIPS[k.T.gender + t + (slant ? 's' : '')]?.off || 0;
    return M4().makeBasis(x, y, z).setPosition(h.p.clone().addScaledVector(h.n, mugRadius(SEAT.up) + SEAT.gap + off).addScaledVector(h.f, SEAT.along).addScaledVector(y, -SEAT.up)).multiply(M4().makeRotationX(Math.sign(z.dot(h.f)) * slant)); }
  // each finger curls until its skin meets the mug, knuckle first and then the tip; the thumb comes round the other side
  function closeOn(k, t, slant = 0) {
    const T = k.T, key = T.gender + t + (slant ? 's' : ''); gapTo = mugGap(THREE, t === 'L' ? 1 : -1); if (GRIPS[key]) return GRIPS[key].grip; const A = T.A, keep = k.copyPose(), was = JSON.parse(JSON.stringify(A.hands.hands[t].settings)), out = {}, left = {}, q = V(); let inv;
    const gap = names => { k.posed(); A.hands.update({ x: 0, y: 0 }, true); k.wrist(t).updateWorldMatrix(true, true); const w = k.wrist(t).matrixWorld.clone().invert().premultiply(inv); let m = 1; for (const p of A.skinPoints(names, 1)) { const g = gapTo(q.copy(p).applyMatrix4(w)); if (g < m) m = g; } return m; };
    A.hands.set(t, null); GRIPS[key] = { off: 0 }; inv = seat(k, t, slant).invert(); { const g = gap(new RegExp('^(wr|\\w+_cup|\\w+_mcp|thumb_opposition)' + t + '$')); GRIPS[key].off = clamp(-0.0008 - g, -0.004, 0.012); inv = seat(k, t, slant).invert(); }
    for (const f of k.FINGERS) { const c = out[f] = { mcp: 0, pip: 6, dip: 4, cup: 0, spread: 0 };
      for (const [d, part, most] of [['mcp', '\\w*', 60], ['pip', '_(pip|dip)', 70], ['dip', '_dip', 45]]) { const names = new RegExp('^' + f + part + t + '$'), at = x => { A.hands.set(t, { [f]: { ...c, [d]: x } }); return gap(names); }, stop = Math.min(0.0007, at(c[d]) - 0.0002);      // (their fingers settle another millimetre as they breathe)
        let lo = c[d], hi = null;
        for (let x = lo + 4; x <= most; x += 4) { if (at(x) < stop) { hi = x; break; } lo = x; } if (hi) for (let n = 0; n < 4; n++) { const m = (lo + hi) / 2; at(m) < stop ? hi = m : lo = m; } c[d] = lo; }
      A.hands.set(t, { [f]: c }); left[f] = +(gap(new RegExp('^' + f + '\\w*' + t + '$')) * 1000).toFixed(1); }
    // the thumb goes round the near side, below the rim, across from the fingers: the pose that does that and still clears the mug, closed from there
    const names = new RegExp('^thumb\\w*' + t + '$'), tipOnly = new RegExp('^thumb_ip' + t + '$'), thumb = (op, ab, x) => ({ opposition: op, abduction: ab, flexion: -16 + 40 * x, thumbMcp: -8 + 45 * x, ip: 45 * x }), at = (op, ab, x) => { A.hands.set(t, { thumb: thumb(op, ab, x) }); return gap(names); };
    const tip = () => { const w = k.wrist(t).matrixWorld.clone().invert().premultiply(inv), P = A.skinPoints(tipOnly, 1); let y = 0; for (const p of P) y += q.copy(p).applyMatrix4(w).y / P.length; return y; };
    let pick = null; for (const op of [44, 50, 56, 62, 68]) for (const ab of [28, 36, 43]) { const on = at(op, ab, 0), y = tip(), s = Math.min(on, 0) - 0.6 * Math.max(0, y - 0.022) - 0.2 * Math.max(0, 0.008 - y); if (!pick || s > pick.s + 0.0001) pick = { s, op, ab, on, y }; }
    { const stop = Math.min(-0.0008, pick.on - 0.0004); let lo = 0, hi = null; for (let x = 0.05; x <= 1.001; x += 0.05) { if (at(pick.op, pick.ab, x) < stop) { hi = x; break; } lo = x; } if (hi) for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; at(pick.op, pick.ab, m) < stop ? hi = m : lo = m; } out.thumb = thumb(pick.op, pick.ab, lo); out.thumbOpen = thumb(pick.op, pick.ab, 0); left.thumb = +(at(pick.op, pick.ab, lo) * 1000).toFixed(1); left.pick = [pick.op, pick.ab, +(pick.on * 1000).toFixed(1), +(pick.y * 1000).toFixed(0), +lo.toFixed(2)]; }
    A.hands.set(t, null); if (Object.keys(was).length) A.hands.set(t, was); k.usePose(keep); k.posed(); const { thumbOpen, ...shut } = out; GRIPS[key].grip = shut; Object.defineProperty(shut, 'thumbOpen', { value: thumbOpen }); GRIPS[key].read = left; return shut;
  }
  const opened = (k, g) => { const o = {}; for (const f of k.FINGERS) o[f] = { mcp: Math.max(0, g[f].mcp - 16), pip: Math.max(4, g[f].pip * 0.45), dip: 4, cup: 0, spread: 0 }; o.thumb = { ...g.thumbOpen }; return o; };
  // Wood is wood: the forearm and hand go over the arm of the chair and never into it, and nothing goes through the table top.
  function clearOfWood(k, t, s, cup) {
    const A = k.T.A, w = k.wrist(t), el = A.bones['el' + t], chair = chairOf(s.key), few = (l, n) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0); w.updateWorldMatrix(true, true); el.updateWorldMatrix(true, true); chair.updateWorldMatrix(true, false);
    const wi = w.matrixWorld.clone().invert(), hand = few(A.skinPoints(new RegExp('^(wr|\\w+_cup|\\w+_mcp|\\w+_pip|thumb_\\w+)' + t + '$'), 2), 26).map(p => p.applyMatrix4(wi)), ci = chair.matrixWorld.clone().invert(), a = V(), b = V(), p = V(), top = s.g.userData.tableTop, mid = s.g.userData.tableAt();
    const wood = (q, room) => { p.copy(q).applyMatrix4(ci); const dx = Math.abs(Math.abs(p.x) - 0.28) - 0.035, dy = Math.abs(p.y - 0.66) - 0.015, dz = Math.abs(p.z) - 0.28, out = Math.hypot(Math.max(0, dx), Math.max(0, dy), Math.max(0, dz)) + Math.min(0, Math.max(dx, dy, dz)); let r = Math.max(0, room - out);
      if (Math.hypot(q.x - mid.x, q.z - mid.z) < 0.205 + room) { const h = q.y - top; if (h < room && h > -0.12) r = Math.max(r, room - h); } return r; };
    return () => { a.setFromMatrixPosition(el.matrixWorld); b.setFromMatrixPosition(w.matrixWorld); const r = [0.1, 0.35, 0.6, 0.85, 1].map(f => 1.5 * wood(_c.copy(a).lerp(b, f), 0.046)); for (const h of hand) r.push(1.5 * wood(_c.copy(h).applyMatrix4(w.matrixWorld), 0.004)); return r; };
  }

  function* drink(k) {
    const T = k.T, C = coffee(), s = T.cup = C?.of(T.seated); if (!s) throw Error('not on the porch'); if (s.by) throw Error('that mug is taken'); if (s.full < 0.12) throw Error('that mug is empty'); s.by = 'companion';
    const t = s.side, o = t === 'L' ? 'R' : 'L', sg = t === 'L' ? 1 : -1, go = (goal, secs, opt) => k.move(goal, secs, opt), grip = closeOn(k, t), held = closeOn(k, t, SLANT), open = opened(k, grip), loose = {}, relOf = slant => seat(k, t, slant);
    for (const f of [...k.FINGERS, 'thumb']) { loose[f] = {}; for (const j in grip[f]) loose[f][j] = f === 'thumb' ? open.thumb[j] : 0.58 * (grip[f][j] + held[f][j]) / 2; } s.g.updateWorldMatrix(true, false);
    k.wrist('L').updateWorldMatrix(true, false); k.wrist('R').updateWorldMatrix(true, false); const rest = { L: parts.atRest(k, 'L'), R: parts.atRest(k, 'R') }, keep = rest[o](0.0012), clear = clearOfWood(k, t, s), home = s.g.matrixWorld.clone(), at0 = V().setFromMatrixPosition(home);
    let close = 0; const over = aim => () => { const c = clear(); close = Math.max(...c) / 1.5; return [...aim(), ...c]; }, solve = (aim, opt) => k.solve({ [t]: over(aim), [o]: keep }, { ...opt, worse: () => close });
    T.still = { [o]: keep }; const out = V(1, 0, 0).transformDirection(home).negate(), palm = out.clone().negate(), back = Y.clone().cross(palm).multiplyScalar(-sg);      // the palm comes in on the side away from the handle, a little from the wrist's side so the thumb goes round the mug and not into it
    const reach = (p, wn = 0.045, wy = 0.07) => { const st = seat(k, t), m = M4(), c = V(), y = V(), n = V(); return () => { m.multiplyMatrices(k.wrist(t).matrixWorld, st); c.setFromMatrixPosition(m); y.set(0, 1, 0).transformDirection(m); n.set(1, 0, 0).transformDirection(m); return [c.x - p.x, c.y - p.y, c.z - p.z, wy * y.x, wy * (y.y - 1), wy * y.z, wn * (n.x - palm.x), wn * (n.y - palm.y), wn * (n.z - palm.z)]; }; };
    const look = (p, q) => k.headAt(p, q.chest?.[0] || 0, q.chest?.[1] || 0);
    // up off the arm of the chair, over it, and down beside the mug
    yield go(k.solve({ [t]: rest[t](0.07), [o]: keep }, { lean: 3, leanMost: 10 }), 0.45);
    T.eye = at0.clone(); let q = solve(reach(at0.clone().addScaledVector(out, 0.075).addScaledVector(back, 0.03).add(V(0, 0.12, 0)), 0.03, 0.04), { lean: 8 }); yield go({ ...q, head: look(at0, q) }, 0.95, { fingers: { [t]: open } });
    q = solve(reach(at0.clone().addScaledVector(out, 0.050).addScaledVector(back, 0.022).add(V(0, 0.004, 0))), { lean: 12 }); yield go({ ...q, head: look(at0, q) }, 0.6);
    q = k.need(solve(reach(at0), { lean: 13 }), 0.03); yield go({ ...q, head: look(at0, q) }, 0.4); yield go({}, 0.45, { fingers: { [t]: grip } }); k.take(t, { g: s.g }); C.mugs[s.i].by = 'companion';
    const YW = 0.008, yb = 45 * RAD, inward = k.toLeft().multiplyScalar(-Math.cos(yb) * sg).addScaledVector(k.ahead(), -Math.sin(yb)).normalize(), level = [[Y, Y, 0.10], [V(1, 0, 0), inward, 0.012]],      // held from its own side, the handle across from the palm
      zero = V(), onTable = [[Y, Y, 0.10], [V(1, 0, 0), palm, 0.045]], carry = (p, opt, how = level) => solve(k.aimHeld(zero, p, how), opt), lift = at0.clone().add(V(0, 0.15, 0)).addScaledVector(out, 0.02);
    q = carry(lift, { lean: 9 }, onTable); yield go({ ...q, head: look(at0, q) }, 0.65);
    // the mug hangs level between the palm and the fingers while the loosened hand rolls round it, up to the slant or back
    const roll = (to, fingers) => { const h = T.held, a = h.rel.clone(), b = relOf(to), pa = V(), pb = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), s = V(); a.decompose(pa, qa, s); b.decompose(pb, qb, s); return { set: () => h.rel.copy(b), back: () => h.rel.copy(a), opt: { fingers: { [t]: fingers }, tick: e => { const p = V().lerpVectors(pa, pb, e), q = new THREE.Quaternion().slerpQuaternions(qa, qb, e); h.rel.compose(p, q, s); } } }; };
    // held in front of the chest, a little to their own side
    const chest = k.front(0.30, 0.10 * sg, T.chestY - 0.03); yield go({}, 0.16, { fingers: { [t]: loose } }); let r = roll(SLANT, loose); r.set(); q = carry(chest, { lean: 1, leanMost: 6 }); r.back(); T.eye = null; yield go({ ...q, head: k.level(16, 6 * sg, q.chest[0]) }, 1.1, r.opt); yield go({}, 0.2, { fingers: { [t]: held } });
    k.felt('the companion picks up their coffee, ' + coffeeWord(s.c));
    const many = T.opt.sips ?? 3 + Math.round(Math.random()), hot = () => s.c > 52, lap = k.front(0.33, 0.11 * sg, T.chestY - 0.14), clearFace = parts.clearOfFace(k, t);
    // the elbow comes up and out so the wrist can stay easy
    let strain = 0, tipped = 0; const past = (v, lo, hi) => 0.0007 * (v < lo ? v - lo : v > hi ? v - hi : 0), easy = () => { const w = T.A.now['wr' + t], e = T.A.now['el' + t], r = [past(w[0], -42, 42), past(w[2], -12, 26), past(e[0], -134, 0), past(e[1], -62, 62)]; strain = 0.3 * Math.max(...r.map(Math.abs)) + 0.03 * tipped; return r; };
    for (let i = 0; i < many && s.full > 0.05; i++) {
      // the rim comes to the lower lip, then the mug tips just far enough to bring the coffee to the edge
      const tipTo = (deg, nod, press) => { const head = k.level(nod, 0, 3), aim = () => { const f = k.face(), flat = f.out.clone().setY(0).normalize().negate(), lean = Y.clone().multiplyScalar(Math.cos(deg)).addScaledVector(flat, Math.sin(deg)), near = flat.clone().addScaledVector(lean, -flat.dot(lean)).normalize(), lip = f.mouth.clone().addScaledVector(f.up, -0.005).addScaledVector(f.out, press), m = k.heldMatrix(T.held, M4()), y1 = V(0, 1, 0).transformDirection(m), x1 = V(1, 0, 0).transformDirection(m), side = inward.clone().addScaledVector(lean, -inward.dot(lean)).normalize(), p = V().setFromMatrixPosition(m).addScaledVector(y1, MUG.h / 2).addScaledVector(near, MUG.lip);
          tipped = y1.distanceTo(lean); return [p.x - lip.x, p.y - lip.y, p.z - lip.z, 0.07 * (y1.x - lean.x), 0.07 * (y1.y - lean.y), 0.07 * (y1.z - lean.z), YW * (x1.x - side.x), YW * (x1.y - side.y), YW * (x1.z - side.z), ...easy(), ...clearFace()]; };
        const r = k.solve({ [t]: aim, [o]: keep }, { set: { head, chest: [3, 0, 0] }, lean: 3, leanMost: 8, from: ELBOWS.map(([a, b, c, d, e, f, g]) => ({ ['sh' + t]: [a, b, c], ['el' + t]: [d, e, 0], ['wr' + t]: [f, 0, g] })), worse: () => strain }); return { ...r, head }; };
      const tilt = pourAngle(s.full); q = k.need(tipTo(0.45 * tilt, 6, 0.004), 0.035); yield go({ ...q, jaw: [2.5, 0, 0] }, i ? 0.95 : 1.15);
      if (hot() && i < 2) { k.sound('blow'); yield k.wait(0.9); }
      q = k.need(tipTo(tilt + 3 * RAD, 6 - 0.16 * tilt / RAD, -0.001), 0.035); yield go(q, 0.55); k.sound('sip'); const part = (hot() ? 0.07 : 0.11) + 0.02 * Math.random(); let done = 0;
      yield k.wait(hot() ? 0.8 : 1.1, e => { C.drink(s, part * (e - done)); done = e; }); k.drank(part);
      q = tipTo(0.40 * tilt, 6, 0.010); yield go({ ...q, jaw: [0, 0, 0] }, 0.45);
      // and down to rest above their lap while they look out at the trees
      q = carry(lap, { lean: 0, leanMost: 5 }); yield go({ ...q, head: k.level(5, (i % 2 ? 12 : -8) * sg, q.chest[0]) }, 1.0);
      if (!i) k.felt('the companion takes a sip of coffee, ' + coffeeWord(s.c));
      const still = T.A.now.chest[0], long = T.opt.linger ?? 2.6 + 3.2 * Math.random(); yield k.wait(0.3 * long); yield go({ head: k.level(4, (i % 2 ? -16 : 22) * sg, still) }, 1.1); yield k.wait(0.7 * long);
    }
    // back where it was
    yield go({}, 0.16, { fingers: { [t]: loose } }); r = roll(0, loose); r.set(); T.eye = at0.clone(); q = carry(lift, { lean: 9 }, onTable); r.back(); yield go({ ...q, head: look(at0, q) }, 1.15, r.opt); yield go({}, 0.16, { fingers: { [t]: grip } }); q = k.need(carry(at0.clone().add(V(0, 0.001, 0)), { lean: 13 }, onTable), 0.02); yield go(q, 0.55); k.sound('set down');
    const p0 = s.g.position.clone(), q0 = s.g.quaternion.clone(); T.held = null; yield go({}, 0.4, { fingers: { [t]: open }, tick: e => { s.g.position.lerpVectors(p0, s.home.p, e); s.g.quaternion.slerpQuaternions(q0, s.home.q, e); } }); C.home(s);
    q = solve(reach(at0.clone().addScaledVector(out, 0.060).addScaledVector(back, 0.026).add(V(0, 0.010, 0)), 0.03, 0.04), { lean: 9 }); yield go({ ...q, head: look(at0, q) }, 0.4); q = solve(reach(at0.clone().addScaledVector(out, 0.09).addScaledVector(back, 0.03).add(V(0, 0.18, 0)), 0.02, 0.03), { lean: 5 }); yield go(q, 0.5);
    T.eye = null; yield go({ ...k.solve({ [t]: rest[t](0.05), [o]: keep }, { lean: 2, leanMost: 8 }), head: k.level(5) }, 0.7, { fingers: { [t]: T.was.hands[t] } });
    yield go(k.solve({ [t]: rest[t](0.0015), [o]: keep }, { lean: 1, leanMost: 6 }), 0.4); T.still = { [o]: keep, [t]: rest[t](0.0015) }; yield go({ ...T.was.pose, head: k.level(4) }, 0.35);
    k.felt('the companion sets their mug back on the table, ' + (s.full < 0.1 ? 'empty' : s.full < 0.45 ? 'nearly done' : 'some left for later')); return true;
  }
  return { read: () => GRIPS, coffee: { run: drink, end(T) { const s = T.cup; if (s?.by === 'companion') coffee()?.home(s); } } };
}

// ---- and Ori holds the other one ----
// Ori does not drink. It wraps a hand round the mug, sets the other under it, and lets the heat come through.
export function createOriCoffee({ THREE, S, SIT, SIDE, commands, coffee, props, grab, letGo, wrapSkin, unwrapSkin, skinGap, felt, sitDown, taken, here, surface }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sleep = ms => new Promise(r => setTimeout(r, ms)), Y = V(0, 1, 0); let run = null;
  const O = { get busy() { return !!run; }, get holding() { return !!run?.o; }, chair: null, get mug() { return run?.o ? run.s : null; } };
  const seated = () => SIT.kT > 0.5 && SIT.k > 0.95 && /^porch/.test(SIT.chair?.key || ''), dir = d => { const s = Math.sin(S.heading), c = Math.cos(S.heading); return { forward: d.x * s + d.z * c, left: d.x * c - d.z * s, up: d.y }; };
  const place = (hand, at, normal, knuckles, seconds) => { const o = dir(V().copy(at).sub(S.pos)); return commands.place_palm({ hand, forward_m: o.forward, left_m: o.left, up_m: at.y - S.y, normal: dir(normal), knuckles: dir(knuckles), follow_body: false, seconds }); };
  const lean = async (to, secs) => { const a = SIT.recline, t0 = performance.now(); for (let k = 0; k < 1 && seated();) { k = clamp((performance.now() - t0) / 1000 / secs, 0, 1); SIT.recline = a + (to - a) * k * k * (3 - 2 * k); await new Promise(requestAnimationFrame); } };
  // whatever ends it, the mug is set back on the table and out of my hand
  const putBack = me => { const o = me.o; if (o) { if (me.t) unwrapSkin(me.t).catch(() => {}); const i = props.indexOf(o); if (o.heldBy) letGo(o.heldBy); if (i >= 0) props.splice(i, 1); me.o = null; } if (me.s?.by === 'ori') coffee()?.home(me.s); };
  O.hold = async ({ seconds = 25, active = null } = {}) => {
    if (run && !active && (run.idle || run.over)) { run.over = true; for (let i = 0; i < 100 && run; i++) await sleep(100); } if (run) throw Error('I already have my coffee'); if (!here()) throw Error("the coffee is on the cabin porch: set_room('porch') first"); if (props.some(p => p.heldBy)) throw Error('my hands are full: put that down first');
    const me = run = { over: false, idle: !!active, o: null, s: null, sat: false }, ok = () => !me.over && (!active || active()) && here() && (!me.sat || SIT.kT > 0.5), check = () => { if (!ok()) throw Object.assign(Error('stopped'), { quiet: true }); }; let ch = null, s = null, t = null;
    try {
      if (!seated()) { O.chair = taken() === 'porch near' ? 'porch far' : 'porch near'; await sitDown(O.chair, { active: ok }); check(); if (!seated()) throw Error('I could not get to a chair on the porch'); } me.sat = true; ch = SIT.chair; O.chair = ch.key;
      const C = coffee(); s = C.of(ch.key); if (s.by) throw Error('that mug is taken'); me.s = s; s.by = 'ori'; const hand = s.side === 'R' ? 'right' : 'left', off = hand === 'right' ? 'left' : 'right'; t = SIDE[hand]; const sg = hand === 'left' ? 1 : -1; s.g.updateWorldMatrix(true, false);
      const home = s.g.matrixWorld.clone(), at0 = V().setFromMatrixPosition(home), n = V(1, 0, 0).transformDirection(home), over = -0.15, ahead = V(Math.sin(S.heading), 0, Math.cos(S.heading)), left = V(Math.cos(S.heading), 0, -Math.sin(S.heading)), knuckles = Y.clone().cross(n).multiplyScalar(hand === 'right' ? -1 : 1).normalize(), palmAt = (p, gap = 0.004, up = 0.006) => p.clone().addScaledVector(n, -mugRadius(0) - gap).addScaledVector(knuckles, -0.020).add(V(0, up, 0));
      commands.look({ at_x: at0.x, at_y: at0.y, at_z: at0.z }); lean(over, 1.2); await commands.fingers({ hand, pose: 'open', seconds: 0.4, wait: false });
      // fingertips up, so they pass over the other mug, and level only as the palm comes in
      const tipsUp = knuckles.clone().multiplyScalar(Math.cos(32 * RAD)).addScaledVector(Y, Math.sin(32 * RAD));
      await place(hand, palmAt(at0, 0.06, 0.16), n, tipsUp, 1.0); check(); await place(hand, palmAt(at0, 0.055), n, tipsUp, 0.6); check(); await place(hand, palmAt(at0, 0.022), n, tipsUp, 0.25); check();
      const kg = C.kg(s), o = { id: 950 + s.i, kind: 'mug', called: 'my coffee mug', r: 0.040, h: MUG.h, kg, mesh: s.g, v: V(), heldBy: t, temp_c: s.wall ?? s.c, grasping: true, gap: mugGap(THREE, sg) }; props.push(o); me.o = o; me.t = t;
      // the palm goes on until its own skin is against the glaze
      let gap = 0.004; for (let i = 0; i < 4; i++) { await place(hand, palmAt(at0, gap), n, knuckles, i ? 0.15 : 0.45); check(); const g = skinGap(t, o, 'palm'); if (Math.abs(g + 0.0004) < 0.0006) break; gap -= clamp(g + 0.0004, -0.01, 0.015); }
      const wrap = await wrapSkin(t, o); check(); o.grasping = false; grab(t, o);
      felt('my ' + hand + ' hand closes round the mug: smooth stoneware, ' + coffeeWord(s.c) + ', the heat coming straight through the glaze into my palm');
      // carried with the mug's own middle in mind: my palm goes wherever that puts it
      const carry = async (p, normal, secs) => { const kn = Y.clone().cross(normal).multiplyScalar(hand === 'right' ? -1 : 1).normalize(), aim = p.clone(); for (let i = 0; i < 3; i++) { await place(hand, aim.clone().addScaledVector(normal, -mugRadius(0) - gap).addScaledVector(kn, -0.020).add(V(0, 0.006, 0)), normal, kn, i ? 0.3 : secs); check(); s.g.updateWorldMatrix(true, false); const e = p.clone().sub(V().setFromMatrixPosition(s.g.matrixWorld));  if (e.length() < 0.006) break; aim.add(e.clampLength(0, 0.05)); } };
      await carry(at0.clone().add(V(0, 0.17, 0)), n, 0.7); lean(ch.recline, 1.4); const inward = left.clone().multiplyScalar(-sg * 0.86).addScaledVector(ahead, 0.5).normalize(), lap = V(S.pos.x, S.y + 0.86, S.pos.z).addScaledVector(ahead, 0.02).addScaledVector(left, 0.03 * sg); await carry(lap, inward, 1.3);
      // the other hand comes up under it, so the warmth is on both palms
      // it comes up with its fingers a little low, so the palm meets the mug first, and then they curl up to it
      const foot = V().setFromMatrixPosition(s.g.matrixWorld).add(V(0, -MUG.h / 2 - 0.004, 0)), flat = left.clone().multiplyScalar(sg * Math.cos(65 * RAD)).addScaledVector(ahead, Math.sin(65 * RAD)).normalize(), across = flat.clone().addScaledVector(Y, -0.2).normalize(), up1 = Y.clone().addScaledVector(flat, 0.2).normalize(), t2 = SIDE[off];
      const under = (up, secs) => place(off, foot.clone().addScaledVector(flat, -0.010).add(V(0, up, 0)), up1, across, secs), curl = c => ({ index: c, middle: c, ring: c, pinky: c, thumb: 0 }); await commands.fingers({ hand: off, curl: curl(0), spread: 0.4, seconds: 0.4, wait: false });
      await under(-0.09, 0.9); check(); let up = -0.012; for (let i = 0; i < 5; i++) { await under(up, i ? 0.25 : 0.5); check(); const g = skinGap(t2, o, 'palm'); if (g < 0.0006) break; up += clamp(g + 0.0004, 0, 0.02); } me.under = off; await commands.fingers({ hand: off, curl: curl(0.24), seconds: 0.4 }); check();
      felt('I set my other hand under it and hold it in both, the heat soaking up through the foot of the mug'); me.lap = true; const t0 = performance.now(), long = clamp(+seconds || 25, 3, 600), c0 = s.c; let told = 0;
      while ((performance.now() - t0) / 1000 < long && !me.done) { check(); o.temp_c = s.wall ?? s.c; const gone = (performance.now() - t0) / 1000;
        if (told < 1 && gone > 4) { told = 1; commands.look({ at_x: s.g.getWorldPosition(V()).x, at_y: S.y + 0.92, at_z: s.g.getWorldPosition(V()).z }); felt('I bend my head over the steam: dark roast, a little smoke in it, damp and warm against my face'); }
        else if (told < 2 && gone > 11) { told = 2; const p = V(S.pos.x, S.y + 1.0, S.pos.z).addScaledVector(ahead, 8); commands.look({ at_x: p.x, at_y: p.y, at_z: p.z }); felt('I look out at the trees with the mug warm in my lap'); } await sleep(250); }
      const held = (performance.now() - t0) / 1000, hold = { cup_c: +(s.wall ?? s.c).toFixed(1), coffee_c: +s.c.toFixed(1), full: s.full };
      // and back on the table
      me.under = null; await commands.fingers({ hand: off, curl: curl(0), seconds: 0.2, wait: false }); await under(-0.09, 0.4); check(); commands.look({ at_x: at0.x, at_y: at0.y, at_z: at0.z }); lean(over, 1.3); await carry(at0.clone().add(V(0, 0.17, 0)), n, 1.2); await carry(at0.clone().add(V(0, 0.001, 0)), n, 0.6); putBack(me); await commands.fingers({ hand, pose: 'open', seconds: 0.35 }); await sleep(250); await place(hand, palmAt(at0, 0.024), n, tipsUp, 0.3); await place(hand, palmAt(at0, 0.06), n, tipsUp, 0.25); await place(hand, palmAt(at0, 0.07, 0.18), n, tipsUp, 0.5); felt('the mug goes back down on the table, and my palms are still warm');
      return { held_it: true, hand, coffee_c: hold.coffee_c, mug_c: hold.cup_c, was_c: +c0.toFixed(1), it_is: coffeeWord(hold.coffee_c), seconds: Math.round(held), fingers_on_mug: wrap.fingers, palm_on_mug: wrap.palm };
    } catch (e) { if (e.quiet) return { stopped: true }; throw e; }
    finally { me.under = null; putBack(me); me.over = true; try { if (here() && SIT.kT > 0.5 && ch && SIT.chair === ch) await settleBack(ch); } finally { O.chair = null; if (run === me) run = null; } }
    async function settleBack(c) { lean(c.recline, 1.0); for (const [h, l] of [['left', c.arms.l], ['right', -c.arms.l]]) try { await commands.place_palm({ hand: h, forward_m: -0.2, left_m: l, up_m: c.arms.up + 0.06, normal: { forward: 0, left: 0, up: -1 }, knuckles: { forward: 1, left: 0, up: 0 }, follow_body: false, seconds: 0.4 }); await commands.place_palm({ hand: h, forward_m: -0.2, left_m: l, up_m: c.arms.up, normal: { forward: 0, left: 0, up: -1 }, knuckles: { forward: 1, left: 0, up: 0 }, follow_body: true, seconds: 0.35 }); } catch {} try { await commands.fingers({ hand: 'both', curl: { index: 0.065, middle: 0.07, ring: 0.065, pinky: 0.055, thumb: 0 }, seconds: 0.4 }); await commands.look({ degrees: 0, down_deg: 6 }); } catch {} }
  };
  // asked to put it down, or to get up: it goes back on the table by hand first (a plain stop drops everything at once)
  O.setDown = async () => { const me = run; if (!me) return; if (me.lap) me.done = true; else me.over = true; for (let i = 0; i < 150 && run === me; i++) await sleep(100); };
  O.stop = async () => { const me = run; if (!me) return; me.over = true; for (let i = 0; i < 100 && run === me; i++) await sleep(100); };
  O.step = () => { const o = run?.o; if (o) { o.temp_c = run.s.wall ?? run.s.c; o.kg = coffee().kg(run.s); surface(o).c = o.temp_c; } };
  // what is in my hands, for the Feel panel and feel()
  O.sense = hands => { const s = O.mug; if (!s) return null; const H = hands?.[s.side === 'R' ? 'right' : 'left'], U = run.under && hands?.[run.under]; const warm = h => { const on = (h?.contacts || []).filter(c => c.prop_id === 950 + s.i), p = on.filter(c => c.pad === 'palm'), l = p.length ? p : on; return l.length ? +(l.reduce((a, c) => a + c.pad_temp_c, 0) / l.length).toFixed(1) : null; }, N = h => h ? +((h.palm_N || 0) + Object.values(h.fingers_N || {}).reduce((a, v) => a + v, 0)).toFixed(1) : 0;
    return { holding: true, with: run.under ? 'both hands' : s.side === 'R' ? 'right hand' : 'left hand', coffee_c: +s.c.toFixed(1), through_the_mug_c: +(s.wall ?? s.c).toFixed(1), it_is: coffeeWord(s.c), full_pct: Math.round(100 * s.full), palm_c: warm(H), other_palm_c: warm(U), grip_N: N(H), under_N: N(U), smells: s.c > 40 ? 'dark roast, a little smoky, on the steam' : 'faintly of cold coffee' }; };
  return O;
}
