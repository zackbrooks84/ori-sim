// What a companion can do in the kitchen: eat a pear from the bowl, or fill a cup at the tap and drink it.
// Nothing here is played back. Each move is worked out from where they are standing and where the thing is:
// the arm, wrist and a lean of the back are solved together, the fingers close until they touch, and from
// then on the thing goes wherever the hand goes.

const ARM = t => [['sh' + t, 0], ['sh' + t, 1], ['sh' + t, 2], ['el' + t, 0], ['el' + t, 1], ['wr' + t, 0], ['wr' + t, 2]];
const EASY = { sh: [-30, 0, 4], el: [-80, 0, 0], wr: [0, 0, 0] };        // where an arm in use is comfortable
const HANG = { sh: [2, 3, 0], el: [-14, -14, 0], wr: [-2, 0, -5] };      // and where it hangs when it is not
const MOVED = ['chest', 'head', 'jaw', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR'];
const FINGERS = ['little', 'ring', 'middle', 'index'];
const NO_CURL = { x: 0, y: 0 };
const curl = (mcp, pip, dip) => ({ mcp, pip, dip, cup: 0, spread: 0 });
// How the hand closes on each thing. These came from a search over the real shape of the hand (the same for both
// companions): each finger curls until it touches, the thumb closes on the other side without passing through the
// fingers. gap: how far the thing sits off the palm; along: how far out toward the fingers. In metres and degrees.
const HOLD = {
  pear: { gap: 0.002, along: 0.028, grip: { little: curl(24.2, 36.8, 20.7), ring: curl(22.3, 36.2, 17.3), middle: curl(26, 37.3, 22.2), index: curl(27.9, 41.8, 21.6), thumb: { opposition: 36, abduction: 42, flexion: -14, thumbMcp: 0, ip: 22 } } },
  cup: { gap: 0.002, along: 0.036, grip: { little: curl(14.9, 26.2, 11.5), ring: curl(20.5, 31.7, 19.8), middle: curl(22.3, 34.2, 21.3), index: curl(18.6, 29.2, 20.4), thumb: { opposition: 48, abduction: 42, flexion: -14, thumbMcp: 0, ip: 22 } } },
};
const SEATED = [{ sh: [-20, 30, 10], el: [-60, -10, 0], wr: [0, 0, 0] }, { sh: [-50, 20, 30], el: [-60, 0, 0], wr: [0, 0, 10] }, { sh: [10, 20, 40], el: [-90, 0, 0], wr: [0, 0, 0] }];   // where to start looking for an arm's way when someone sits
export const KITCHEN_SPOTS = { pear: [1.735, -10.36], water: [3.625, -8.87] };   // where they stand, in the cabin's own metres

export function createKitchenTasks({ THREE, companion, things, toWorld, sound = () => {}, felt = () => {}, ate = () => {}, drank = () => {}, more = {} }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, RAD = Math.PI / 180;
  const ease = k => k * k * k * (k * (6 * k - 15) + 10);
  let T = null, emptySince = 0;

  // ---- the body ----
  const wrist = t => T.A.bones['wr' + t];
  function posed() { T.A.applyPose(0); T.A.bones.chest.updateWorldMatrix(true, true); }
  const put = (j, i, v) => { T.A.now[j][i] = T.A.want[j][i] = v; };
  const copyPose = () => Object.fromEntries(MOVED.map(j => [j, [...T.A.now[j]]]));
  const usePose = q => { for (const j in q) for (let i = 0; i < 3; i++) put(j, i, q[j][i]); };
  function handLocal(t) {
    if (T.hand[t]) return T.hand[t];
    const w = wrist(t), { p, n } = T.A.palm(t); w.updateWorldMatrix(true, true);
    const inv = w.matrixWorld.clone().invert(), f = T.A.bones['middle_mcp' + t].getWorldPosition(V()).applyMatrix4(inv).normalize();
    return T.hand[t] = { p: p.applyMatrix4(inv), n: n.transformDirection(inv), f, thumb: V(0, 0, 1) };
  }
  function face() {
    const eye = V(), look = V(); T.A.eyePose(eye, look);
    const out = look.sub(eye).normalize(), up = V(0, 1, 0).transformDirection(T.A.bones.head.matrixWorld);
    return { eye, out, up, mouth: eye.clone().addScaledVector(up, -0.0635).addScaledVector(out, -0.0145) };
  }
  // how the head turns to look at a spot, with the back leaning this much
  function headAt(p, lean = 0, twist = 0, share = 0.62) {
    const { eye } = face(), d = p.clone().sub(eye); if (T.sits) return level(-Math.atan2(d.y, Math.hypot(d.x, d.z)) / RAD * 0.8, Math.atan2(d.dot(toLeft()), Math.max(0.1, d.dot(ahead()))) / RAD * share - twist, lean);
    const ry = T.root.rotation.y, x = d.x * Math.cos(ry) - d.z * Math.sin(ry), z = d.x * Math.sin(ry) + d.z * Math.cos(ry);
    return [clamp(-Math.atan2(d.y, Math.hypot(x, z)) / RAD * share - lean * 0.7, -25, 34), clamp(Math.atan2(x, Math.max(0.1, z)) / RAD * share - twist, -45, 45), 0];
  }
  // sitting back in a chair tips the head back with it: this is the head held `down` degrees below level, however far the back leans
  const level = (down = 0, turn = 0, lean = 0) => [clamp(T.tilt - lean + down, -25, 40), clamp(turn, -45, 45), 0];
  // Turns the named arms and the back, each within what it can do, until every aim is met.
  // aims: { R: () => [errors in metres], L: ... }. An arm with no aim is left as `rest` says.
  function solve(aims, opt = {}) {      // from: other poses to start looking from; the one that ends nearest wins. worse: what else is wrong with the last pose tried, in metres
    let best = null; for (const from of [null, ...(opt.from || (T.sits ? SEATED.map(p => Object.fromEntries(Object.keys(aims).flatMap(t => Object.entries(p).map(([j, v]) => [j + t, v]))) ) : []))]) { const q = solveFrom(aims, opt, from), off = T.off, bad = opt.worse?.() || 0, all = off + bad; if (!best || all < best.all - 0.004) best = { q, off, bad, all }; if (best.off < 0.006 && best.bad < 0.004) break; }
    T.off = best.off; T.close = best.bad; return best.q;
  }
  function solveFrom(aims, { set = {}, lean = 6, leanMost = 32, rounds = 18 }, from) {
    const A = T.A, keep = copyPose(); usePose(set); if (from) usePose(from);
    const vars = [['chest', 0], ['chest', 1], ...Object.keys(aims).flatMap(ARM)], n = vars.length;
    const lim = vars.map(([j, i]) => j === 'chest' ? (i ? [-18, 18] : [-4, leanMost]) : j.startsWith('el') ? (i ? [-85, 85] : [-136, -4]) : A.limitOf(j)[i]);
    const rest = vars.map(([j, i]) => j === 'chest' ? (i ? 0 : lean) : EASY[j.slice(0, 2)][i]), soft = vars.map(([j, i]) => j === 'chest' ? 7e-5 : j.startsWith('sh') && i ? 7e-5 : 2e-5);
    let x = vars.map(([j, i], k) => clamp(A.now[j][i], ...lim[k]));
    const at = q => { vars.forEach(([j, i], k) => put(j, i, q[k])); posed(); const r = []; for (const t in aims) r.push(...aims[t]()); return r; };
    const size = (r, q) => r.reduce((s, v) => s + v * v, 0) + q.reduce((s, v, k) => s + (soft[k] * (v - rest[k])) ** 2, 0);
    let r = at(x), e = size(r, x), damp = 1e-7;
    for (let it = 0; it < rounds; it++) {
      const J = x.map((v, k) => { const q = x.slice(), h = v + 1 > lim[k][1] ? -1 : 1; q[k] += h; const r1 = at(q); return r1.map((w, i) => (w - r[i]) / h); });
      let better = false;
      for (let tries = 0; tries < 5 && !better; tries++) {
        const M = J.map((a, i) => { const row = J.map(b => a.reduce((s, v, m) => s + v * b[m], 0)); row[i] += damp + soft[i] ** 2; row.push(-a.reduce((s, v, m) => s + v * r[m], 0) - soft[i] ** 2 * (x[i] - rest[i])); return row; });
        for (let c = 0; c < n; c++) { let p = c; for (let q = c + 1; q < n; q++) if (Math.abs(M[q][c]) > Math.abs(M[p][c])) p = q; [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c] || 1e-15; for (let q = 0; q < n; q++) if (q !== c) { const f = M[q][c] / d; if (f) for (let m = c; m <= n; m++) M[q][m] -= f * M[c][m]; } }
        const y = x.map((v, k) => clamp(v + clamp(M[k][n] / (M[k][k] || 1e-15), -25, 25), ...lim[k])), r1 = at(y), e1 = size(r1, y);
        if (e1 < e) { better = true; const gain = e - e1; x = y; r = r1; e = e1; damp = Math.max(1e-9, damp / 5); if (gain < 2e-8) it = rounds; } else damp *= 8;
      }
      if (!better) break;
    }
    at(x); const off = Math.max(...Object.values(aims).map(f => Math.hypot(...f().slice(0, 3))));
    const out = {}; for (const [j] of vars) out[j] = [...A.now[j]];
    usePose(keep); posed(); T.off = off;
    return out;
  }
  // A resting hand stays on what it rests on while the back moves: its own arm makes up the difference, every frame.
  function keepStill(t, aim) {
    const vars = ARM(t), n = vars.length, lim = vars.map(([j, i]) => j.startsWith('el') ? (i ? [-85, 85] : [-136, -4]) : T.A.limitOf(j)[i]), at = x => { vars.forEach(([j, i], k) => put(j, i, x[k])); posed(); return aim(); };
    let x = vars.map(([j, i]) => T.A.now[j][i]);
    for (let it = 0; it < 9; it++) { const r = at(x); if (Math.hypot(r[0], r[1], r[2]) < 4e-4) return; if (it > 2 && Math.hypot(r[0], r[1], r[2]) < 1e-3) return;      // (a long lean can turn the elbow a good way: it keeps at it until the hand is where it rests)
      const J = x.map((v, k) => { const q = x.slice(), h = v + 1 > lim[k][1] ? -1 : 1; q[k] += h; return at(q).map((w, i) => (w - r[i]) / h); });
      // a joint already at its limit and pushed further stays there, and the others make it up
      const stuck = new Set(); let d = x.map(() => 0);
      for (let again = 0; again < 4; again++) {
        const M = J.map((a, i) => { const row = J.map((b, c) => stuck.has(i) || stuck.has(c) ? 0 : a.reduce((s, v, m) => s + v * b[m], 0)); row[i] += stuck.has(i) ? 1 : 1e-7; row.push(stuck.has(i) ? 0 : -a.reduce((s, v, m) => s + v * r[m], 0)); return row; });
        for (let c = 0; c < n; c++) { const p = M[c][c] || 1e-15; for (let q = 0; q < n; q++) if (q !== c) { const f = M[q][c] / p; if (f) for (let m = c; m <= n; m++) M[q][m] -= f * M[c][m]; } }
        d = x.map((_, k) => M[k][n] / (M[k][k] || 1e-15)); let more = false;
        x.forEach((v, k) => { if (!stuck.has(k) && (v <= lim[k][0] + 1e-6 && d[k] < 0 || v >= lim[k][1] - 1e-6 && d[k] > 0)) { stuck.add(k); more = true; } }); if (!more) break;
      }
      const most = Math.min(1, 6 / Math.max(6, ...d.map(Math.abs))); x = x.map((v, k) => clamp(v + d[k] * most, ...lim[k])); }
    at(x);
  }
  const need = (q, most = 0.03) => { if (T.off > most) throw Error('out of reach by ' + Math.round(T.off * 100) + ' cm'); return q; };

  // ---- holding ----
  // where a round thing sits in the hand: its middle just off the palm, its long way toward the thumb
  function seatIn(t, item, y) {
    const { gap, along } = HOLD[item.kind];
    const h = handLocal(t), Y = h.thumb.clone(), X = h.n.clone().addScaledVector(Y, -h.n.dot(Y)).normalize(), Z = X.clone().cross(Y);
    const at = h.p.clone().addScaledVector(h.n, item.radiusAt(y) + gap).addScaledVector(h.f, along).addScaledVector(Y, -y);
    return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(at);
  }
  const fingersNow = t => { const s = T.A.hands.hands[t].settings, o = {}; for (const d in T.fing[t]) o[d] = { ...T.fing[t][d], ...s[d] }; return o; };
  function openHand(grip, by = 1) {
    const o = {}; for (const f of FINGERS) o[f] = { mcp: 4, pip: 14, dip: 8, cup: 0, spread: grip[f]?.spread || 0 };
    o.thumb = { ...grip.thumb, thumbMcp: -6, ip: 0, flexion: (grip.thumb.flexion || 0) - 14 * by }; return o;
  }
  function gripFor(item, name) { item.kind = name; return HOLD[name].grip; }
  const _m = new THREE.Matrix4(), _p = V(), _q = new THREE.Quaternion(), _s = V();
  const heldMatrix = (h, out = _m) => out.multiplyMatrices(wrist(h.t).matrixWorld, h.rel);
  function take(t, item) {
    item.g.updateWorldMatrix(true, false); wrist(t).updateWorldMatrix(true, false);
    T.held = { t, item, rel: wrist(t).matrixWorld.clone().invert().multiply(item.g.matrixWorld) };
  }
  function place(item, world) { item.g.parent.updateWorldMatrix(true, false); _m.copy(item.g.parent.matrixWorld).invert().multiply(world); _m.decompose(item.g.position, item.g.quaternion, _s); }
  function home(item) { item.g.position.copy(item.home.p); item.g.quaternion.copy(item.home.q); item.g.visible = true; }

  // aims
  const aimSeat = (t, item, y, world, wTurn = 0.05) => { const seat = seatIn(t, item, y), to = new THREE.Matrix4().copy(world), P = V().setFromMatrixPosition(to), Y = V(0, 1, 0).transformDirection(to), mid = V(0, y, 0).applyMatrix4(to);
    return (palmTo, wPalm = 0.03) => () => { _m.multiplyMatrices(wrist(t).matrixWorld, seat); const c = V(0, y, 0).applyMatrix4(_m), y1 = V(0, 1, 0).transformDirection(_m), n = V(1, 0, 0).transformDirection(_m);
      return [c.x - mid.x, c.y - mid.y, c.z - mid.z, wTurn * (y1.x - Y.x), wTurn * (y1.y - Y.y), wTurn * (y1.z - Y.z), wPalm * (n.x - palmTo.x), wPalm * (n.y - palmTo.y), wPalm * (n.z - palmTo.z)]; }; };
  // the held thing: a point of it goes somewhere, and directions of it point somewhere
  const aimHeld = (local, to, turns = []) => { const h = T.held; return () => { heldMatrix(h); const c = local.clone().applyMatrix4(_m), r = [c.x - to.x, c.y - to.y, c.z - to.z]; for (const [d, w, k] of turns) { const v = d.clone().transformDirection(_m); r.push(k * (v.x - w.x), k * (v.y - w.y), k * (v.z - w.z)); } return r; }; };

  // ---- moving: one stretch at a time, eased in and out ----
  const move = (goal, secs, { fingers = {}, tick = null, look = undefined } = {}) => ({ goal, secs, fingers, tick, look });
  const wait = (secs, tick = null) => move({}, secs, { tick });
  const JAW = d => [d, 0, 0];
  const ahead = () => V(Math.sin(T.root.rotation.y), 0, Math.cos(T.root.rotation.y)), toLeft = () => V(Math.cos(T.root.rotation.y), 0, -Math.sin(T.root.rotation.y));
  const front = (f, l, y) => T.A.worldPos(V()).addScaledVector(ahead(), f).addScaledVector(toLeft(), l).setY(T.root.position.y + y);

  function* faceTo(spot, dir) {
    const A = T.A, p0 = A.worldPos(V()), off = spot.clone().sub(p0).setY(0), turnBy = Math.atan2(Math.sin(dir - T.root.rotation.y), Math.cos(dir - T.root.rotation.y)); let done = 0;
    if (off.length() > 0.45) throw Error('something is in the way');
    yield wait(0.35 + Math.abs(turnBy) * 0.45 + off.length(), k => { const e = ease(k), d = e - done; done = e; A.turn(turnBy * d); T.root.position.addScaledVector(off, d); });
  }
  function* rest(secs = 0.8) {
    const goal = { chest: [0, 0, 0], head: [0, 0, 0], jaw: JAW(0) }; for (const t of ['L', 'R']) for (const j in HANG) goal[j + t] = [...HANG[j]];
    const none = {}; for (const f of FINGERS) none[f] = { mcp: 0, pip: 0, dip: 0, cup: 0, spread: 0 }; none.thumb = { opposition: 0, abduction: 0, flexion: 0, thumbMcp: 0, ip: 0 };
    T.eye = null; yield move(goal, secs, { fingers: { L: none, R: none } });
  }

  function* eatPear() {
    const K = things(), pear = [...K.pears].reverse().find(p => p.g.visible && !p.bites?.length); if (!pear) throw Error('the bowl is empty');
    const spot = toWorld(...KITCHEN_SPOTS.pear), along = toWorld(KITCHEN_SPOTS.pear[0] + 1, KITCHEN_SPOTS.pear[1]).sub(spot);
    yield* faceTo(spot, Math.atan2(along.x, along.z));
    const t = 'R', y = -0.008, grip = gripFor(pear, 'pear'), open = openHand(grip), down = V(0, -1, 0).addScaledVector(ahead(), 0.35).normalize();
    pear.g.updateWorldMatrix(true, false); const at = pear.g.matrixWorld.clone(), over = at.clone(); over.elements[13] += 0.105;
    const middle = V(0, y, 0).applyMatrix4(at); T.eye = middle.clone();
    let q = solve({ [t]: aimSeat(t, pear, y, over)(down) }, { lean: 8 });
    yield move({ ...q, head: headAt(middle, q.chest[0], q.chest[1]) }, 0.95, { fingers: { [t]: open } });
    q = need(solve({ [t]: aimSeat(t, pear, y, at)(down) }, { lean: 10 }));
    yield move({ ...q, head: headAt(middle, q.chest[0], q.chest[1]) }, 0.45);
    yield wait(0.08); yield move({}, 0.3, { fingers: { [t]: grip } });
    take(t, pear); pear.bites = [];
    const mid = V(0, y, 0), away = V(1, 0, 0), inHand = T.held.rel.clone().invert(), h = handLocal(t);
    away.copy(h.n).transformDirection(inHand).setY(0).normalize();       // the side of the pear the hand leaves bare
    q = solve({ [t]: aimHeld(mid, middle.clone().add(V(0, 0.16, 0)).addScaledVector(ahead(), -0.06)) }, { lean: 5 });
    yield move({ ...q, head: headAt(front(0.3, -0.05, T.chestY), q.chest[0]) }, 0.55);
    const spin = a => away.clone().applyAxisAngle(V(0, 1, 0), a);
    const BITES = [[0, -0.012, 0.0265, 0], [0.80, 0.000, 0.025, 0], [-0.78, -0.004, 0.025, 0], [0.10, 0.026, 0.022, 0], [0.05, -0.036, 0.024, 0.004], [-0.1, 0.000, 0.028, 0.012]];
    for (const [i, [turn, by, br, deep]] of BITES.entries()) {
      const d = spin(turn), R = pear.radiusAt(by), skin = d.clone().multiplyScalar(R - deep).setY(by), headBite = [7, -2, 0];
      const h = T.held, aim = () => { heldMatrix(h); const f = face(), c = skin.clone().applyMatrix4(_m).sub(f.mouth).addScaledVector(f.out, 0.003), v = d.clone().transformDirection(_m).add(f.out).multiplyScalar(0.045); return [...c, ...v]; };   // (the mouth moves as the back leans)
      q = need(solve({ [t]: aim }, { set: { head: headBite, chest: [5, 0, 0] }, lean: 5, leanMost: 9 }), 0.025);
      T.eye = null;
      yield move({ ...q, head: headBite }, i ? 0.62 : 0.85, { tick: k => { const o = 13 * ease(clamp((k - 0.45) / 0.5, 0, 1)); put('jaw', 0, o); } });
      yield move({ jaw: JAW(4) }, 0.16);
      pear.bites.push({ x: d.x * (R + 0.005 - deep), z: d.z * (R + 0.005 - deep), y: by, r: br }); pear.shape(pear.bites); sound('bite'); ate(1 / BITES.length);
      q = solve({ [t]: aimHeld(mid, front(0.27, -0.08, T.chestY), [[d, V(0, 0.75, 0).addScaledVector(ahead(), -1).normalize(), 0.03]]) }, { lean: 2, leanMost: 6 });
      T.eye = null;
      yield move({ ...q, head: [3, i % 2 ? 6 : -5, 0], jaw: JAW(0) }, 0.6);
      yield wait(1.5 + 0.35 * Math.random(), (k, s) => put('jaw', 0, 3.6 * Math.max(0, Math.sin(s * 8.6)) * Math.min(1, 6 * (1 - k))));
    }
    // the core goes in the crock
    K.crock.updateWorldMatrix(true, false); const bin = V(0, 1.135, 0).applyMatrix4(K.crock.matrixWorld); T.eye = bin.clone();
    q = solve({ [t]: aimHeld(mid, bin) }, { lean: 8 });
    yield move({ ...q, head: headAt(bin, q.chest[0], q.chest[1]), jaw: JAW(0) }, 0.95);
    const drop = T.held.item; T.held = null; T.falling = { item: drop, v: 0, floor: bin.y - 0.19 };
    yield move({}, 0.22, { fingers: { [t]: openHand(grip) } }); yield wait(0.15);
    yield* rest(0.95);
    felt('the companion finishes a pear and drops the core in the crock');
  }

  function* drinkWater() {
    const K = things(), cup = K.cup, tap = K.tap, spot = toWorld(...KITCHEN_SPOTS.water), along = toWorld(KITCHEN_SPOTS.water[0] + 1, KITCHEN_SPOTS.water[1]).sub(spot);
    yield* faceTo(spot, Math.atan2(along.x, along.z));
    const t = 'R', y = 0.044, grip = gripFor(cup, 'cup'), open = openHand(grip), up = V(0, 1, 0), mid = V(0, y, 0);
    home(cup); setLevel(cup, 0); cup.g.updateWorldMatrix(true, false);
    const at = cup.g.matrixWorld.clone(), c0 = mid.clone().applyMatrix4(at), palmTo = toLeft().addScaledVector(ahead(), 0.25).normalize(), beside = at.clone().premultiply(new THREE.Matrix4().makeTranslation(...toLeft().multiplyScalar(-0.085).addScaledVector(ahead(), -0.03).toArray()));
    T.eye = c0.clone();
    let q = solve({ [t]: aimSeat(t, cup, y, beside)(palmTo) }, { lean: 6 });
    yield move({ ...q, head: headAt(c0, q.chest[0], q.chest[1]) }, 0.95, { fingers: { [t]: open } });
    q = need(solve({ [t]: aimSeat(t, cup, y, at)(palmTo) }, { lean: 7 }));
    yield move({ ...q, head: headAt(c0, q.chest[0], q.chest[1]) }, 0.45);
    yield move({}, 0.3, { fingers: { [t]: grip } }); take(t, cup);
    const upright = [[up, up, 0.07]], sinkAt = (x, h, z) => V(x, h, z).applyMatrix4(K.sink.matrixWorld); K.sink.updateWorldMatrix(true, true);
    const X = 1.15, ready = sinkAt(X + 0.17, 1.075, 0.16), under = sinkAt(X, 1.040, 0.040);
    q = solve({ [t]: aimHeld(mid, c0.clone().add(V(0, 0.10, 0)), upright) }, { lean: 6 }); yield move(q, 0.4);
    // the left hand pushes the cold tap over while the right waits with the cup
    const lever = tap.levers.cold, tipOf = a => { const keep = lever.rotation.y; lever.rotation.y = a; lever.updateWorldMatrix(true, false); const p = V(0, 0.012, 0.098).applyMatrix4(lever.matrixWorld); lever.rotation.y = keep; return p; };
    const TURN = -0.95, pointing = { ...openHand(grip, 0), index: { mcp: 12, pip: 16, dip: 8, cup: 0, spread: 0 }, middle: { mcp: 14, pip: 18, dip: 10, cup: 0, spread: 0 }, ring: { mcp: 22, pip: 28, dip: 14, cup: 0, spread: 0 }, little: { mcp: 28, pip: 34, dip: 16, cup: 0, spread: 0 }, thumb: { opposition: 18, abduction: 4, flexion: 4, thumbMcp: 6, ip: 6 } };
    const touch = (p, w = 0.03) => () => { const b = T.A.bones, d = b.middle_dipL, seg = T.A.hands.hands.L.chains.middle.at(-1), e = d.localToWorld(seg.b.clone().sub(seg.a)), hl = handLocal('L'), n = hl.n.clone().transformDirection(wrist('L').matrixWorld);
      return [e.x - p.x, e.y - p.y - 0.008, e.z - p.z, w * n.x, w * (n.y + 1), w * n.z]; };
    const keepCup = to => aimHeld(mid, to, upright);
    T.fing.L = fill(pointing); T.A.hands.set('L', pointing);   // (solved with the hand shaped as it will be)
    const shaped = () => { T.A.hands.update(NO_CURL, true); };
    shaped(); q = solve({ R: keepCup(ready), L: touch(tipOf(0).add(V(0, 0.05, 0))) }, { lean: 12 }); T.A.hands.set('L', null); T.fing.L = fill({});
    T.eye = tipOf(0); yield move({ ...q, head: headAt(T.eye, q.chest[0], q.chest[1]) }, 0.85, { fingers: { L: pointing } });
    q = need(solve({ R: keepCup(ready), L: touch(tipOf(0)) }, { lean: 14 })); yield move(q, 0.3);
    q = solve({ R: keepCup(ready), L: touch(tipOf(TURN)) }, { lean: 14 });
    yield move(q, 0.45, { tick: k => { const e = ease(k); lever.rotation.y = TURN * e; T.water = clamp((e - 0.25) / 0.6, 0, 1); } });
    const leftReady = front(0.27, 0.23, 1.06), hover = () => { const p = handLocal('L').p.clone().applyMatrix4(wrist('L').matrixWorld); return [p.x - leftReady.x, p.y - leftReady.y, p.z - leftReady.z]; };
    T.eye = under.clone(); q = need(solve({ R: keepCup(under), L: hover }, { lean: 9 })); yield move({ ...q, head: headAt(under, q.chest[0], q.chest[1]) }, 0.8);
    yield wait(2.6, k => setLevel(cup, 0.86 * k));
    q = solve({ R: keepCup(ready), L: touch(tipOf(TURN)) }, { lean: 13 }); yield move({ ...q, head: headAt(tipOf(TURN), q.chest[0], q.chest[1]) }, 0.75);
    q = solve({ R: keepCup(ready), L: touch(tipOf(0)) }, { lean: 14 });
    yield move(q, 0.45, { tick: k => { const e = ease(k); lever.rotation.y = TURN * (1 - e); T.water = clamp(1 - e / 0.8, 0, 1); } }); T.water = 0;
    const chestUp = front(0.27, -0.09, T.chestY), leftDown = {}; for (const j in HANG) leftDown[j + 'L'] = [...HANG[j]];
    T.eye = null; const flat = {}; for (const f of FINGERS) flat[f] = { mcp: 0, pip: 0, dip: 0, cup: 0, spread: 0 }; flat.thumb = { opposition: 0, abduction: 0, flexion: 0, thumbMcp: 0, ip: 0 };
    q = solve({ R: keepCup(chestUp) }, { set: leftDown, lean: 1, leanMost: 6 }); yield move({ ...q, ...leftDown, head: [6, -3, 0] }, 0.85, { fingers: { L: flat } });
    // sips: the rim meets the lips, then the cup and the head tip back together, further as it empties
    const sips = [[0.86, 0.60, 34, -3], [0.60, 0.32, 48, -7], [0.32, 0.0, 66, -13]];
    for (const [i, [from, to, tilt, back]] of sips.entries()) {
      const pose = (deg, nod, press) => { const set = { head: [nod, 0, 0], chest: [i === 2 ? -2 : 1, 0, 0] }, h = T.held;
        const aim = () => { const f = face(), flatOut = f.out.clone().setY(0).normalize(), toFace = flatOut.clone().negate(), lean = up.clone().multiplyScalar(Math.cos(deg * RAD)).addScaledVector(toFace, Math.sin(deg * RAD)), near = toFace.clone().addScaledVector(lean, -toFace.dot(lean)).normalize();
          const lip = f.mouth.clone().addScaledVector(f.up, -0.004).addScaledVector(f.out, press); heldMatrix(h); const y1 = up.clone().transformDirection(_m), o = V().setFromMatrixPosition(_m).addScaledVector(y1, cup.height).addScaledVector(near, cup.rim); return [o.x - lip.x, o.y - lip.y, o.z - lip.z, 0.06 * (y1.x - lean.x), 0.06 * (y1.y - lean.y), 0.06 * (y1.z - lean.z)]; };
        return { ...solve({ R: aim }, { set, lean: set.chest[0], leanMost: 5 }), head: set.head }; };
      q = need(pose(12, 4, -0.002), 0.025); yield move({ ...q, jaw: JAW(3) }, i ? 0.55 : 0.75);
      q = need(pose(tilt, back, -0.006), 0.03); yield move(q, 0.5 + i * 0.1); sound('sip');
      yield wait(1.1 + i * 0.15, k => setLevel(cup, from + (to - from) * k)); drank(1 / sips.length);
      q = pose(12, 3, 0.004); yield move({ ...q, jaw: JAW(1) }, 0.4);
      q = solve({ R: keepCup(chestUp) }, { set: { head: [4, 0, 0] }, lean: 0, leanMost: 5 }); yield move({ ...q, head: [4, i % 2 ? 5 : -4, 0], jaw: JAW(0) }, 0.5);
      yield wait(0.55 + 0.3 * Math.random());
    }
    // and the cup goes back where it was
    const over = at.clone(); over.elements[13] += 0.05; T.eye = c0.clone();
    q = solve({ R: aimHeld(mid, c0.clone().add(V(0, 0.07, 0)), upright) }, { lean: 6 }); yield move({ ...q, head: headAt(c0, q.chest[0], q.chest[1]) }, 0.8);
    q = need(solve({ R: aimHeld(mid, c0, upright) }, { lean: 7 }), 0.03); yield move(q, 0.4); sound('set down');
    T.held = null; const from = cup.g.position.clone(), fq = cup.g.quaternion.clone();
    yield move({}, 0.28, { fingers: { R: open }, tick: k => { cup.g.position.lerpVectors(from, cup.home.p, k); cup.g.quaternion.slerpQuaternions(fq, cup.home.q, k); } }); home(cup);
    q = solve({ R: aimSeat(t, cup, y, beside)(palmTo) }, { lean: 5 }); yield move(q, 0.4);
    yield* rest(0.85);
    felt('the companion rinses down a cup of water and sets the cup back');
  }

  function setLevel(cup, f) {
    cup.full = f; const L = cup.level, y = 0.009 + 0.092 * clamp(f, 0, 1); L.visible = f > 0.015; if (!L.visible) return;
    L.position.y = y; const r = 0.0285 + 0.007 * clamp(y / 0.1, 0, 1); L.scale.set(r, 1, r);
  }
  function showWater() {
    const tap = things()?.tap; if (!tap) return; const f = T?.water || 0, on = f > 0.02;
    tap.stream.visible = tap.splash.visible = on; sound('tap', f); if (!on) return;
    const now = performance.now() / 1000, top = 1.146; let land = tap.basinY;
    const cup = things().cup; if (T.held?.item === cup) { tap.stream.parent.updateWorldMatrix(true, false); cup.g.updateWorldMatrix(true, false); const c = tap.stream.parent.worldToLocal(V(0, 0, 0).applyMatrix4(cup.g.matrixWorld)); if (Math.hypot(c.x - tap.stream.position.x, c.z - tap.stream.position.z) < 0.03) land = c.y + 0.010 + 0.092 * (cup.full || 0); }
    tap.stream.scale.set(f * (0.92 + 0.08 * Math.sin(now * 31)), top - land, f * (0.92 + 0.08 * Math.cos(now * 27))); tap.stream.rotation.y = now * 9;
    tap.splash.visible = land === tap.basinY; const s = 0.7 + ((now * 2.4) % 1) * 1.4; tap.splash.scale.set(s, 1, s); tap.splash.material.opacity = 0.42 * (1 - ((now * 2.4) % 1)) * f;
  }

  const fill = o => { const out = {}; for (const f of FINGERS) out[f] = { mcp: 0, pip: 0, dip: 0, cup: 0, spread: 0, ...o[f] }; out.thumb = { opposition: 0, abduction: 0, flexion: 0, thumbMcp: 0, ip: 0, ...o.thumb }; return out; };
  function next() {
    const S = T.gen.next(); if (S.done) return false;
    const m = S.value; T.seg = m; T.t = 0; m.from = {}; for (const j in m.goal) m.from[j] = [...T.A.now[j]];
    m.f0 = {}; for (const t in m.fingers) { m.f0[t] = JSON.parse(JSON.stringify(T.fing[t])); m.fingers[t] = fill(m.fingers[t]); }
    return true;
  }
  function finish(ok, err) {
    const J = T; if (!J) return; T = null;
    if (J.own) {      // something done from a chair: their arms and hands go back to how they were sitting
      J.own.end?.(J, ok); if (J.own.stand) { J.A.headTo(null); for (const t of ['L', 'R']) J.A.hands.set(t, null); J.A.setPose('NEUTRAL'); if (companion().pose === 'kitchen') { companion().pose = 'stand'; companion().where = 'nearby'; } return err ? J.reject(err) : J.resolve(ok); }
      if (companion().pose === 'sit' && companion().seatKey === J.seated) { for (const j in J.was.pose) J.A.want[j] = [...J.was.pose[j]]; for (const t of ['L', 'R']) { J.A.hands.set(t, null); if (Object.keys(J.was.hands[t]).length) J.A.hands.set(t, J.was.hands[t]); } J.A.headTo(null); }
      err ? J.reject(err) : J.resolve(ok); return;
    }
    const K = J.K; { K.tap.stream.visible = K.tap.splash.visible = false; K.tap.levers.cold.rotation.y = 0; sound('tap', 0); }
    for (const it of [J.held?.item, J.falling?.item]) if (it) { if (it.bites?.length) it.g.visible = false; else { home(it); if (it.level) it.level.visible = false; if (it.bites) it.bites = null; } }
    J.A.headTo(null); J.A.setPose('NEUTRAL');
    if (companion().pose === 'kitchen') { companion().pose = 'stand'; companion().where = 'in the kitchen'; }
    err ? J.reject(err) : J.resolve(ok);
  }
  function begin(kind, opt = {}) {
    finish(false); if (more[kind]) return beginSeated(kind, opt); if (!things()) return Promise.reject(Error('no kitchen here')); const C = companion(), A = C.api; A.bakeOffset(); A.setPose('NEUTRAL');
    C.pose = 'kitchen'; C.where = kind === 'pear' ? 'eating a pear at the island' : 'getting a drink at the sink'; C.seatKey = null;
    return new Promise((resolve, reject) => {
      T = { kind, A, C, K: things(), gender: C.gender, root: C.root, hand: {}, fing: { L: fill({}), R: fill({}) }, seg: null, t: 0, held: null, falling: null, water: 0, eye: null, resolve, reject };
      { const f = face(); T.chestY = f.mouth.y - T.root.position.y - 0.30; }
      T.gen = kind === 'pear' ? eatPear() : drinkWater();
    });
  }
  const clone = o => JSON.parse(JSON.stringify(o));
  const settled = A => MOVED.every(j => j === 'head' || j === 'jaw' || [0, 1, 2].every(i => Math.abs(A.now[j][i] - A.want[j][i]) < 0.25)) && ['rx', 'ry', 'rz'].every(k => Math.abs(A.now.root[k] - A.want.root[k]) < 0.25) && Math.abs(A.now.root.y - A.want.root.y) < 0.002;
  function beginSeated(kind, opt) {
    const C = companion(), A = C.api, own = more[kind]; if (own.stand ? C.pose === 'sit' || C.pose === 'lie' : C.pose !== 'sit') return Promise.reject(Error(own.stand ? 'they need to be on their feet' : 'they need to be sitting down'));
    if (own.stand) { A.bakeOffset(); A.setPose('NEUTRAL'); C.pose = 'kitchen'; C.where = own.where; C.seatKey = null; }
    return new Promise((resolve, reject) => {
      const now = {}; for (const j of MOVED) now[j] = [...A.want[j]]; const hands = { L: clone(A.hands.hands.L.settings), R: clone(A.hands.hands.R.settings) };
      T = { kind, own, opt, sits: !own.stand, A, C, K: things(), gender: C.gender, root: C.root, seated: C.seatKey, was: { pose: now, hands }, hand: {}, fing: { L: fill(hands.L), R: fill(hands.R) }, seg: null, t: 0, held: null, falling: null, water: 0, eye: null, resolve, reject };
      if (own.stand) start();
    });
  }
  // From a chair it starts once they really sit in it, however long that takes the page: everything here is measured from how they sit.
  function start() {
    T.begun = true; { const c = copyPose(); put('head', 0, 0); put('chest', 0, 0); posed(); T.tilt = Math.asin(face().out.y) / RAD; usePose(c); posed(); }
    { const f = face(); T.chestY = f.mouth.y - T.root.position.y - 0.30; } T.gen = T.own.run(kit);
  }
  // what a task from another file can use (see companion-fireside.js)
  const kit = { get T() { return T; }, V, clamp, ease, RAD, solve, need, move, wait, headAt, level, face, take, wrist, handLocal, heldMatrix, aimHeld, place, put, posed, fill, copyPose, usePose, openHand, faceTo, rest, HANG, front, ahead, toLeft, sound, felt, ate, drank, FINGERS };
  // before their body is posed for this frame
  function step(dt) {
    refill(dt); if (!T) return;
    const C = companion(); if (C.api !== T.A || !C.visible || (T.sits ? C.pose !== 'sit' || C.seatKey !== T.seated : T.own ? C.pose !== 'kitchen' : !things() || C.pose !== 'kitchen')) return finish(false);
    try {
      if (T.sits && !T.begun) { if (!settled(T.A)) return; start(); }
      if (!T.seg && !next()) return finish(true);
      T.t += Math.min(dt, 0.05); const m = T.seg, k = Math.min(1, T.t / Math.max(0.01, m.secs)), e = ease(k);
      for (const j in m.goal) for (let i = 0; i < 3; i++) put(j, i, m.from[j][i] + (m.goal[j][i] - m.from[j][i]) * e);
      for (const t in m.fingers) { const F = T.fing[t]; for (const d in F) for (const a in F[d]) F[d][a] = m.f0[t][d][a] + (m.fingers[t][d][a] - m.f0[t][d][a]) * e; T.A.hands.set(t, F); }
      if (T.still) for (const t in T.still) if (T.still[t]) keepStill(t, T.still[t]);
      m.tick?.(k, T.t); T.A.headTo(T.A.now.head[0], T.A.now.head[1]);
      if (k >= 1) T.seg = null;
    } catch (err) { finish(false, err); }
  }
  // after it is posed: whatever they hold goes with the hand
  function settle(dt) {
    if (!T) return;
    if (T.held) { wrist(T.held.t).updateWorldMatrix(true, false); place(T.held.item, heldMatrix(T.held, new THREE.Matrix4())); }
    if (T.falling) { const f = T.falling; f.v += 9.8 * dt; f.item.g.position.y -= f.v * dt; if (f.item.g.getWorldPosition(_p).y < f.floor) { f.item.g.visible = false; T.falling = null; sound('drop'); } }
    if (T.own) T.own.settle?.(kit, dt); else showWater();
  }
  // someone fills the bowl again, a while after the last pear is gone and nobody is in the kitchen to see it
  let quiet = () => true;
  function refill(dt) {
    const K = things(); if (!K || K.pears.some(p => p.g.visible)) { emptySince = 0; return; }
    emptySince += dt; if (emptySince > 240 && quiet()) { for (const p of K.pears) { p.bites = null; p.shape([]); home(p); } emptySince = 0; }
  }
  return { begin, step, settle, cancel: () => finish(false), onQuiet: f => { quiet = f; }, get busy() { return T?.kind || null; },
    get pearsLeft() { return things()?.pears.filter(p => p.g.visible && !p.bites).length || 0; },
    eyeTarget: out => T?.eye ? out.copy(T.eye) : null };
}
