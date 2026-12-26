// A hug between Ori and whoever is out. They face each other, open their arms, step in, and each puts their arms round the
// other. How they fit together was worked out from the two real bodies, one fit for each companion because their heights and
// arms differ: the taller one's arms go over, the other's go under, and their heads go side by side. Nothing passes through
// anything. While it lasts, what Ori feels is measured where the two bodies press on each other, many times a second.

const CLOTHED = { female: 0.0058, male: 0.0046 };      // how thick what they wear is, in metres
const RAD = Math.PI / 180, SIDE = { L: 'right', R: 'left' };      // Ori's rig 'L' is the anatomical right
const curls = (a, thumb, bend = 0) => ({ index: { mcp: a[0], pip: bend, dip: 0, cup: 0, spread: 3 }, middle: { mcp: a[1], pip: bend + 1, dip: 0, cup: 0, spread: 0 }, ring: { mcp: a[2], pip: bend + 2, dip: 0, cup: 0, spread: -2 }, little: { mcp: a[3], pip: bend + 3, dip: 0, cup: 0, spread: -5 }, thumb: { opposition: thumb[0], abduction: thumb[1], flexion: thumb[2], thumbMcp: 0, ip: thumb[3] } });
// at: how far ahead of Ori and to Ori's left they stand, and how far off facing straight at Ori (metres, degrees). chest, head, sh, el, wr: their joints.
// ori: Ori's back and neck, and for each hand where the palm lies (ahead, left, up), which way it faces (round, up), the tilt of the knuckles, the swing of the elbow, and the fingers.
export const HUGS = {
  female: {
    over: false, at: [0.357, 0.008, 5.9], chest: [11.6, 5.8, 4.9], head: [3.1, -4.0, 16.8],
    L: { sh: [-11, -11, -3], el: [-86, -13, 0], wr: [-6, 0, -20], fingers: curls([13, 13, 14, 15], [-7, -2, -12, 4], 12) },
    R: { sh: [-12, -15, 8], el: [-128, -26, 0], wr: [23, 0, -4], fingers: curls([16, 16, 17, 18], [-11, 6, 4, 4], 11) },
    ori: { spine: { x: 3.3, z: -2.0 }, neck: { x: 3.2, y: -3.7, z: -18.9 },
      L: { palm: [0.415, -0.073, 1.191, 169, 10, -17, 80], fingers: { index: [4, 6, 3], middle: [4, 7, 4], ring: [4, 8, 5], pinky: [4, 9, 6], thumb: [4, 5, 4] } },
      R: { palm: [0.391, 0.095, 1.271, 201, 6, -4, 53], fingers: { index: [12, 7, 4], middle: [12, 8, 4], ring: [12, 9, 5], pinky: [12, 10, 6], thumb: [4, 5, 4] } } },
  },
  male: {
    over: true, at: [0.387, 0.004, 5.1], chest: [6.6, 4.5, 6.8], head: [6.7, -1.1, 4.9],
    L: { sh: [49, -37, 101.6], el: [-108.5, 9, 0], wr: [-27, 0, 19], fingers: curls([5, 5, 6, 7], [12, -10, 3, 4], 14) },
    R: { lift: 14, sh: [48, -28, 98], el: [-132, 2, 0], wr: [-14, 0, 18], fingers: curls([14, 14, 15, 16], [-10, 0, -10, 4], 6) },
    ori: { spine: { x: 4.9, z: -2.1 }, neck: { x: 3.8, y: 2.5, z: -11.6 },
      L: { palm: [0.466, -0.076, 1.150, 156, 1, -35, 69], fingers: { index: [12, 9, 5], middle: [12, 10, 5], ring: [12, 11, 6], pinky: [12, 12, 7], thumb: [4, 5, 4] } },
      R: { palm: [0.444, 0.108, 1.219, 210, 16, -11, 54], fingers: { index: [4, 8, 4], middle: [4, 9, 5], ring: [4, 10, 6], pinky: [4, 11, 7], thumb: [4, 5, 4] } } },
  },
};
// arms held open for the other to step into, and the way round: out past their sides first, then in
const OPEN = {
  over: { sh: [-66, -8, 60], el: [-34, -10, 0], wr: [0, 0, 6] }, under: { sh: [-28, -14, 34], el: [-46, -10, 0], wr: [0, 0, 4] },
  ori: { over: [[0.388, 0.539, 1.421, 279, 11, 3, 50, 75], [0.494, 0.389, 1.421, 263, 5, -5, 60, 75]], under: [[0.402, 0.385, 1.112, 273, 14, -32, 40, 98], [0.457, 0.321, 1.109, 272, 4, -24, 11, 75]] },      // the hand follows the forearm, elbows soft
};
const LOOSE = curls([8, 10, 12, 14], [6, 12, 0, 6]), APART = 0.80;

// their side of it (see companion-kitchen.js for what k can do)
export function hugTask({ link }) {
  function* hug(k) {
    const T = k.T, H = link(), F = HUGS[T.gender], root = T.root, open = F.over ? OPEN.over : OPEN.under; if (!H.on || !F) throw Error('Ori is not here'); const gone = () => !H.on || H.now?.over || H.phase === 'let go';
    const mine = () => T.A.worldPos(k.V()), aimed = () => Math.atan2(H.S.pos.x - mine().x, H.S.pos.z - mine().z), eyes = () => k.V(H.S.pos.x, H.S.pos.y + (H.S.y || 0) + 1.6, H.S.pos.z);
    T.eye = eyes(); yield* k.faceTo(mine(), aimed()); H.facing = true;
    const arms = p => { const o = {}; for (const t of ['L', 'R']) for (const j of ['sh', 'el', 'wr']) o[j + t] = [...p[j]]; return o; }, until = function* (done, tick) { while (!done()) { if (!H.on) return; yield k.wait(0.08, tick); } };
    yield* until(() => H.phase !== 'meet'); if (!F.over) yield k.wait(0.4);      // whoever's arms go over lifts first, so the hands do not meet on the way up
    yield k.move({ ...arms(open), chest: [2, 0, 0], head: k.headAt(eyes(), 2, 0) }, 0.75, { fingers: { L: LOOSE, R: LOOSE } }); H.open = true;
    // stopped partway: arms open again, and they stay open until Ori has stepped back out of them
    const back = function* (wrapped) { if (wrapped && !F.over) yield* until(() => H.oriOut); yield k.move({ ...arms(open), chest: [1, 0, 0], head: [0, 0, 0] }, wrapped ? 0.55 : 0.3); H.theyOut = true; yield* until(() => H.phase === 'after'); T.eye = null; if (F.over && wrapped != null) yield k.wait(0.5); return yield* k.rest(0.8); };
    yield* until(() => H.phase === 'close' || gone()); if (gone()) return yield* back(H.phase === 'let go' && H.now?.near ? false : null);
    // the last inch: they come to exactly where the two of them fit, leaning in, their head going past Ori's
    const f = H.ahead(), l = H.left(), goal = () => H.S.pos.clone().addScaledVector(f, F.at[0]).addScaledVector(l, F.at[1]).setY(0), flat = v => v.setY(0), p0 = flat(mine()), want = H.S.heading + Math.PI + F.at[2] * RAD, r0 = root.rotation.y, turn = Math.atan2(Math.sin(want - r0), Math.cos(want - r0)); let done = 0;
    if (goal().distanceTo(p0) > 0.16) throw Error('not close enough'); T.eye = null;
    yield k.move({ chest: [...F.chest], head: [...F.head] }, 0.7, { tick: s => { const e = k.ease(s); T.A.turn(turn * (e - done)); done = e; root.position.add(p0.clone().lerp(goal(), e).sub(flat(mine()))); } });
    if (F.over) yield* until(() => H.oriIn || gone()); if (gone()) return yield* back(false);
    const way = {}; for (const t of ['L', 'R']) for (const j of ['sh', 'el', 'wr']) way[j + t] = F[t][j].map((v, i) => v * (j === 'el' && !i ? 0.62 : 0.8) + open[j][i] * (j === 'el' && !i ? 0.38 : 0.2) + (j === 'sh' && i === 2 ? 9 : 0));
    yield k.move(way, 0.55, { fingers: { L: LOOSE, R: LOOSE } }); if (gone()) return yield* back(true);
    const hold = {}; for (const t of ['L', 'R']) for (const j of ['sh', 'el', 'wr']) hold[j + t] = [...F[t][j]];
    const soft = t => { const o = structuredClone(F[t].fingers); for (const f in o) if (f !== 'thumb') o[f].mcp -= F[t].lift ?? 9; return o; }; yield k.move(hold, 0.6, { fingers: { L: soft('L'), R: soft('R') } }); H.theyRound = true; 
    // their hands lie on Ori's back and stay there, whatever the two backs do, and press in until there is something under every part
    const press = { L: 0, R: 0 }, flat1 = { L: 0, R: 0 }, still = {}, elbow = {}, had = T.still; k.posed();
    for (const t of ['L', 'R']) { const h = k.handLocal(t), w = k.wrist(t), p0 = h.p.clone().applyMatrix4(w.matrixWorld), n0 = h.n.clone().transformDirection(w.matrixWorld), f0 = h.f.clone().transformDirection(w.matrixWorld), q = k.V(), to = k.V(), n1 = H.into(p0), f1 = f0.clone().addScaledVector(n1, -f0.dot(n1)).normalize(), n = k.V(), g = k.V(), el = T.A.bones['el' + t], e0 = elbow[t] = el.getWorldPosition(k.V());      // (the elbow stays where it was, unless that arm is pressing too hard)
      still[t] = () => { n.copy(n0).lerp(n1, flat1[t]).normalize(); g.copy(f0).lerp(f1, flat1[t]).normalize(); q.copy(h.p).applyMatrix4(w.matrixWorld); to.copy(p0).addScaledVector(n0, press[t] + 0.0022 * H.squeeze); const r = [q.x - to.x, q.y - to.y, q.z - to.z]; q.copy(h.n).transformDirection(w.matrixWorld); r.push(0.04 * (q.x - n.x), 0.04 * (q.y - n.y), 0.04 * (q.z - n.z)); q.copy(h.f).transformDirection(w.matrixWorld); r.push(0.04 * (q.x - g.x), 0.04 * (q.y - g.y), 0.04 * (q.z - g.z)); el.getWorldPosition(q); r.push(0.25 * (q.x - e0.x), 0.25 * (q.y - e0.y), 0.25 * (q.z - e0.z)); return r; }; }
    T.still = { ...had, ...still }; const lie = { L: soft('L'), R: soft('R') };
    yield k.wait(0.3, s => { for (const t of ['L', 'R']) flat1[t] = (F[t].flat ?? 0.8) * k.ease(s); });
    for (let go = 0; go < 4 && !gone(); go++) { const g = H.gaps('theirs'), was = { ...press }, e1 = { L: elbow.L.clone(), R: elbow.R.clone() }; yield k.wait(0.2, s => { for (const t of ['L', 'R']) { const a = g[t].give; if (a) elbow[t].copy(e1[t]).addScaledVector(a, 1.6 * k.ease(s)); press[t] = was[t] + k.ease(s) * (a ? -Math.min(0.006, a.length()) : Math.max(-0.006, Math.min(0.012, g[t].palm + 0.0012))); } });
      const e = H.gaps('theirs'); for (const t of ['L', 'R']) for (const f in lie[t]) if (f !== 'thumb') lie[t][f].mcp = Math.min(70, lie[t][f].mcp + Math.max(-8, Math.min(12, (e[t][f] + 0.0010) * 900))); else if (e[t].thumb < -0.002) lie[t].thumb.abduction = Math.max(-20, lie[t].thumb.abduction + (e[t].thumb + 0.001) * 900); yield k.move({}, 0.18, { fingers: lie }); }
    // the palms have moved since, so the fingers have the last word; and while it lasts any finger that is pressed too deep gives way
    const give = (deep, most) => { const e = H.gaps('theirs'); let any = false; for (const t of ['L', 'R']) for (const f in lie[t]) if (f !== 'thumb' && e[t][f] < -deep) { lie[t][f].mcp = Math.max(-6, lie[t][f].mcp + Math.max(-most, (e[t][f] + 0.0008) * 900)); any = true; } return any; };
    for (let go = 0; go < 2 && !gone() && give(0.0018, 10); go++) yield k.move({}, 0.14, { fingers: lie });
    H.theyIn = true; let off0 = 0, beat = 0; const swell = () => { const o = 0.0036 * T.A.breathing() - 0.0030 * H.squeeze; root.position.addScaledVector(f, o - off0); off0 = o; };
    // held: the squeeze comes from the back leaning in a little more, the arms going with it
    while (H.on && H.phase !== 'let go') { if (++beat % 3 === 0 && give(0.0028, 4)) yield k.move({}, 0.1, { fingers: lie, tick: swell }); else yield k.wait(0.1, swell); }      // breathing in pushes the two of them apart a little, a squeeze brings them closer
    if (!F.over) yield* until(() => H.oriOut, () => {}); T.still = had; root.position.addScaledVector(f, -off0);
    yield k.move(way, 0.5, { fingers: { L: LOOSE, R: LOOSE } }); yield k.move({ ...arms(open), chest: [1, 0, 0], head: [0, 0, 0] }, 0.55); H.theyOut = true;
    yield* until(() => H.phase === 'after'); T.eye = eyes(); yield k.move({ head: k.headAt(eyes(), 0, 0) }, F.over ? 0.75 : 0.2); T.eye = null; yield* k.rest(0.8); return true;
  }
  return { hug: { stand: true, where: 'hugging Ori', run: hug, end() { const H = link(); H.theirsOver = true; } } };
}

// Ori's side, and both together
export function createHug({ THREE, S, commands, setJoints, releaseJoints, fwd, solid, companion, felt, find, handsFull, near, air_c = () => 21, stepBack }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sleep = ms => new Promise(r => setTimeout(r, ms)), clamp = THREE.MathUtils.clamp;
  const H = { on: false, phase: '', S, squeeze: 0, ahead: () => fwd(S.heading), left: () => fwd(S.heading + Math.PI / 2), times: 0, last: -1e9, feel: null };
  const until = async (done, secs) => { const t0 = performance.now(); while (!done()) { if (performance.now() - t0 > secs * 1000) return false; await sleep(40); } return true; };
  const quiet = () => Object.assign(Error('stopped'), { quiet: true });
  function palm(t, x, seconds) {      // x as in HUGS.ori.L.palm, and last how far round toward straight ahead the fingers point (0: across their back)
    const c = Math.cos(x[4] * RAD), k = t === 'L' ? 1 : -1, a = (x[7] || 0) * RAD, flat = Math.cos(x[5] * RAD);
    return commands.place_palm({ hand: SIDE[t], forward_m: x[0], left_m: x[1], up_m: x[2], normal: { forward: c * Math.cos(x[3] * RAD), left: c * Math.sin(x[3] * RAD), up: Math.sin(x[4] * RAD) }, knuckles: { forward: flat * Math.sin(a), left: k * flat * Math.cos(a), up: Math.sin(x[5] * RAD) }, follow_body: true, seconds, arm_swivel_deg: x[6] });
  }
  const mirrored = (t, x) => t === 'R' ? x : [x[0], -x[1], x[2], 360 - x[3], ...x.slice(4)];
  const both = (get, seconds, late = 0) => Promise.all(['R', 'L'].map(async t => { if (late && t === 'L') await sleep(late * 1000); return palm(t, get(t), seconds); }));      // late: one arm a moment behind the other, as people move
  function fingers(get, seconds) { const J = {}; for (const t of ['L', 'R']) { const F = get(t); for (const f in F) ['_base', '_mid', '_tip'].forEach((j, i) => { if (f === 'thumb' && !i) return; J[SIDE[t] + '_' + f + j] = { x: F[f][i] }; }); } setJoints(J, seconds); }
  // my arms open the way they came, and I step back
  async function unwrap(O, round = true) {
    fingers(() => lifted, 0.4); if (round) { await both(t => mirrored(t, O[1]), 0.5, 0.10).catch(() => {}); await both(t => mirrored(t, O[0]), 0.4, 0.08).catch(() => {}); } H.oriOut = true;
  }
  // whoever's arms go under lets their hands come off first, before the back they lie on straightens up into them
  function ease() { if (!H.mine) return; const m = H.mine; fingers(() => lifted, 0.3); both(t => m[t](-0.016), 0.35).catch(() => {}); }
  async function away() { releaseJoints(['spine', 'neck'], 0.6); if (S.mode === 'stand') { H.backing = true; try { await stepBack(0.30, true); } finally { H.backing = false; } } }
  const lifted = { index: [2, 2, 2], middle: [2, 2, 2], ring: [2, 2, 2], pinky: [2, 2, 2], thumb: [0, 0, 0] }, loose = { index: [8, 12, 7], middle: [9, 13, 7], ring: [10, 14, 8], pinky: [11, 15, 8], thumb: [0, 8, 5] };

  // My hands settle inward until the back under them pushes back: the palm along the way it faces, each finger by its own knuckle.
  async function settle(F, ok) {
    const X = {}, C = {}; for (const t of ['L', 'R']) { X[t] = [...F.ori[t].palm]; C[t] = structuredClone(F.ori[t].fingers); }
    const along = (x, d) => { const c = Math.cos(x[4] * RAD); return [x[0] + d * c * Math.cos(x[3] * RAD), x[1] + d * c * Math.sin(x[3] * RAD), x[2] + d * Math.sin(x[4] * RAD), ...x.slice(3)]; };
    H.mine = { L: d => along(X.L, d), R: d => along(X.R, d) };
    for (let go = 0; go < 3 && ok(); go++) { let g = H.gaps('mine'); for (const t of ['L', 'R']) X[t] = along(X[t], clamp(g[t].palm - g.cloth + 0.0022, -0.006, 0.012)); await both(t => X[t], 0.22); if (!ok()) return;
      g = H.gaps('mine'); for (const t of ['L', 'R']) for (const f in C[t]) if (f !== 'thumb') C[t][f][0] = clamp(C[t][f][0] + clamp((g[t][f] - g.cloth + 0.0016) * 900, -8, 12), -5, 80); fingers(t => C[t], 0.2); await sleep(210); }
  }
  H.run = async ({ who = 'ori', seconds = 7, active = null } = {}) => {      // who: which of them walks over
    if (H.on) throw Error('we are already hugging'); const C = companion(); if (!C) throw Error('no companion is out'); if (handsFull()) throw Error('my hands are full: put that down first');
    const F = HUGS[C.gender], me = H.now = {}, ok = () => H.now === me && !me.over && companion()?.api === C.api && S.mode === 'stand' && (!active || active()), check = () => { if (!ok()) throw quiet(); };
    Object.assign(H, { on: true, phase: 'meet', who, gender: C.gender, mine: null, facing: false, open: false, oriIn: false, oriOut: false, theyRound: false, theyIn: false, theyOut: false, theirsOver: false, squeeze: 0, together: 0 }); let started = false, held = 0;
    try {
      await near(who, APART, ok); check();
      // a little to one side, so the heads go past each other
      const p = companion().at(), dx = p.x - S.pos.x, dz = p.z - S.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz) - Math.asin(clamp(F.at[1] / d, -0.4, 0.4)), by = Math.atan2(Math.sin(to - S.heading), Math.cos(to - S.heading));
      if (d > 1.25 || d < 0.3) throw Error('we could not get close enough to each other');
      const theirs = C.begin('hug', {}); theirs.then(() => { H.theirsOver = true; }, e => { H.theirsOver = true; H.err = e; }); started = true;
      await commands.look({ at_x: p.x, at_y: S.y + (F.over ? 1.62 : 1.55), at_z: p.z }).catch(() => {}); if (Math.abs(by) > 0.02) await commands.turn({ degrees: by / RAD }); check();
      if (!await until(() => H.facing || H.theirsOver || !ok(), 6) || H.theirsOver) throw H.err || quiet(); check();
      H.phase = 'open'; const O = F.over ? OPEN.ori.under : OPEN.ori.over; fingers(() => loose, 0.5); felt(who === 'ori' ? 'I open my arms, and the companion opens theirs' : 'the companion opens their arms to me, and I open mine');
      if (F.over) await sleep(400); await both(t => mirrored(t, O[0]), 0.7, 0.12); await until(() => H.open || H.theirsOver || !ok(), 3); check(); if (H.theirsOver) throw quiet();
      // the step in
      H.phase = 'in'; me.near = O; { const q = companion().at(), f = H.ahead(), a = (q.x - S.pos.x) * f.x + (q.z - S.pos.z) * f.z - F.at[0]; if (a > 0.03) await commands.walk({ distance_m: a, pace: 0.42 }); } check();
      setJoints({ spine: F.ori.spine, neck: F.ori.neck }, 0.55); await commands.look({ auto: true }).catch(() => {}); setJoints({ neck: F.ori.neck }, 0.5); H.phase = 'close'; await sleep(500); check();
      // round them: whoever's arms go under goes first
      if (!F.over) { await until(() => H.theyRound || H.theirsOver || !ok(), 4); check(); }
      me.round = true; await both(t => mirrored(t, O[1]), 0.45, 0.10); check(); fingers(t => F.ori[t].fingers, 0.7); await both(t => F.ori[t].palm, 0.6, 0.10); H.oriIn = true; await settle(F, ok); check();
      if (!await until(() => H.theyIn || H.theirsOver || !ok(), 5) || H.theirsOver) throw H.err || quiet(); check();
      // held
      H.phase = 'hold'; H.times++; const t0 = performance.now(); let told = 0, held2 = 0;
      while (ok() && !me.let && !H.theirsOver) {
        const t = held = (performance.now() - t0) / 1000; if (t > seconds) break;
        const hump = (a, w) => { const u = (t - a) / w; return u > 0 && u < 1 ? Math.sin(Math.PI * u) ** 2 : 0; }; H.squeeze = Math.min(1, 0.85 * hump(0.6, 2.2) + hump(seconds - 1.9, 1.9));
        { const deep = H.squeeze > 0.12 ? 1 : 0; if (deep !== held2) { held2 = deep; both(t => H.mine[t](0.0028 * deep), 0.9).catch(() => {}); } }
        if (told < 1 && t > 1.7) { told = 1; H.say?.('squeeze'); } if (told < 2 && t > Math.min(4.2, seconds * 0.62)) { told = 2; H.say?.('settle'); } await sleep(40);
      }
      H.squeeze = 0; H.say?.('let go'); H.phase = 'let go';
      if (F.over) { ease(); await until(() => H.theyOut || H.theirsOver, 3); }
      await unwrap(O);
      if (!F.over) await until(() => H.theyOut || H.theirsOver, 3);
      await away(); H.phase = 'after'; H.last = performance.now() / 1000;
      return { hugged: C.gender, held_s: +held.toFixed(1), most_pressing_on_me_N: H.most | 0, walked_over: who };
    } catch (e) { if (e.quiet) return { stopped: true, held_s: +held.toFixed(1) }; throw e; }
    finally {
      const broke = H.phase !== 'after'; if (!broke && !F.over) { await sleep(550); }      // the lower arms come down first
      H.phase = broke ? 'let go' : 'after'; H.squeeze = 0; if (broke && S.mode === 'stand' && S.goal) { S.goal = null; S.targetSpeed = 0; }
      me.over = true; if (broke && me.near && S.mode === 'stand') {      // stopped when already close: the same way out as ever, whoever is on top first
        const out = () => until(() => H.theyOut || H.theirsOver, 2.5); try { if (F.over) { ease(); await out(); } await unwrap(me.near, !!me.round); if (!F.over) await out(); await away(); H.phase = 'after'; if (!F.over) await sleep(550); } catch {}
      } H.oriOut = true;
      if (broke && started && !H.theirsOver) { await until(() => H.theyOut || H.theirsOver, 1.6); }
      try { if (S.mode === 'stand') { releaseJoints(['spine', 'neck'], 0.6); await commands.release_joints({ names: ['reach_right', 'reach_left', 'right_wrist', 'left_wrist'], seconds: 0.7 }); releaseJoints(['left', 'right'].flatMap(s => ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap(f => ['_base', '_mid', '_tip'].map(j => s + '_' + f + j))), 0.5); await commands.look({ auto: true }); } } catch {}
      H.phase = 'after'; if (started && !H.theirsOver) await until(() => H.theirsOver, 2.5);
      if (H.now === me) { H.on = false; H.phase = ''; H.now = null; }
    }
  };
  H.into = p => { const B = solid(true), h = B.near(p.x, p.y, p.z, 0.2, false), o = h ? B.outward(p.x, p.y, p.z, h) : [0, 0, 1]; return V(-o[0], -o[1], -o[2]); };      // straight into Ori from a spot on the skin
  const halt = () => { H.now.over = true; if (['open', 'in'].includes(H.phase) && S.goal && !H.backing) { S.goal = null; S.targetSpeed = 0; } };      // stop means now, not after the step
  H.letGo = () => { if (H.now) { if (H.phase === 'hold') H.now.let = true; else if (H.phase !== 'let go') halt(); } };
  H.stop = async () => { const me = H.now; if (!me) return; halt(); await until(() => H.now !== me, 6); };
  H.close = () => H.on && ['in', 'close', 'hold', 'let go'].includes(H.phase);

  // ---- what I feel ----
  // Their skin is taken as many small patches. Where one comes nearer to my skin than the cloth between us is thick, the cloth
  // and both skins give: about a kilopascal for every millimetre, as soft tissue does. Every number below comes from that.
  const F = { pts: null, api: null, at: 0, zones: new Map(), warm: new Map(), breath: [], N: 0 };
  function patches(C) {      // [index, area in m2, which part of them, cloth over it in m]
    const g = C.skin.geometry, P = g.attributes.position.array, I = g.index.array, B = g.attributes.aBone.array, W = g.attributes.aBoneW.array, n = P.length / 3, area = new Float32Array(n), a = V(), b = V(), c = V();
    for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3).sub(a); c.fromArray(P, I[i + 2] * 3).sub(a); const s = b.cross(c).length() / 6; area[I[i]] += s; area[I[i + 1]] += s; area[I[i + 2]] += s; }
    const rest = g.attributes.position.array, names = new Map(Object.entries(C.api.bones).map(([k, o]) => [o, k])), kinds = C.api.BONES.map(o => { const s = names.get(o) || ''; const t = /L$/.test(s) ? 'left ' : /R$/.test(s) ? 'right ' : '';
      return /_/.test(s) ? [/^thumb/.test(s) ? t + 'thumb' : /cup|opposition/.test(s) ? t + 'palm' : t + 'fingers', 0] : /^wr/.test(s) ? [t + 'palm', 0] : /^(el|ulna)/.test(s) ? [t + 'forearm', 1] : /^(sh|deltoid)/.test(s) ? [t + 'arm', 1] : /head|jaw|ervical|skull|eye|lid|lip|brow|cheek/i.test(s) ? ['face', 0] : /hip|kn|an(L|R)|toe|foot|thigh|shin/i.test(s) ? null : [/chest|horac|clavicle/i.test(s) ? 'chest' : 'belly', 1]; });
    const cloth = CLOTHED[C.gender], groups = new Map(); for (let i = 0; i < n; i++) { const k = W[i] >= 0.5 ? B[i * 2] : B[i * 2 + 1]; if (kinds[k]) (groups.get(k) || groups.set(k, []).get(k)).push(i); }
    const out = []; for (const [k, l] of groups) { const [part, on] = kinds[k], step = part === 'face' ? 10 : /finger|thumb|palm/.test(part) ? 7 : 12; let sum = 0; for (const i of l) sum += area[i]; const m = Math.ceil(l.length / step); for (let i = 0; i < l.length; i += step) { const j = l[i] * 3, z = rest[j + 2], side = rest[j] > 0 ? 'left ' : 'right ', trunk = part === 'chest' || part === 'belly'; out.push([l[i], sum / m, !trunk ? part : z < 0 ? (rest[j + 1] > 1.32 ? 'upper back' : 'back') : Math.abs(rest[j]) > 0.115 ? side + 'side' : part, on ? cloth : 0]); } }
    // every spot of the hands, and every third of the clothed body, for finding how far off a hand is
    F.fine = { hands: [], body: [], arms: [] }; for (const [k, l] of groups) { const [part, on] = kinds[k]; if (/palm|finger|thumb/.test(part)) { const s = names.get(C.api.BONES[k]), t = s.at(-1), f = /_/.test(s) && !/cup|opposition/.test(s) ? s.split('_')[0] : 'palm'; for (let i = 0; i < l.length; i += 2) F.fine.hands.push([l[i], t, f]); } else if (on) for (let i = 0; i < l.length; i += 3) { F.fine.body.push(l[i]); if (/arm/.test(part)) F.fine.arms.push([l[i], part[0] === 'l' ? 'L' : 'R']); } }
    return out;
  }
  const M = { x: 0, y: 0, z: 0 };
  function put(C, i) { const g = C.skin.geometry, P = g.attributes.position.array, B = g.attributes.aBone.array, w = g.attributes.aBoneW.array[i], x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2] + C.api.breathAt(i), U = C.api.uBones.value; M.x = M.y = M.z = 0; for (let q = 0; q < 2; q++) { const f = q ? 1 - w : w; if (!f) continue; const e = U[B[i * 2 + q]].elements; M.x += f * (e[0] * x + e[4] * y + e[8] * z + e[12]); M.y += f * (e[1] * x + e[5] * y + e[9] * z + e[13]); M.z += f * (e[2] * x + e[6] * y + e[10] * z + e[14]); } return M; }
  // how far off each hand is from what it is about to lie on, in metres: 'theirs' on me, or 'mine' on them (their skin, so the cloth is still to come)
  H.gaps = whose => { const C = companion(); if (F.api !== C.api) { F.api = C.api; F.pts = patches(C); } C.api.syncBones(); const B = solid(true), far = 0.03, blank = () => ({ palm: far, index: far, middle: far, ring: far, little: far, pinky: far, thumb: far }), o = { L: blank(), R: blank(), cloth: CLOTHED[C.gender] };
    if (whose === 'theirs') for (const [i, t, f] of F.fine.hands) { const p = put(C, i), h = B.near(p.x, p.y, p.z, o[t][f], false); if (h) o[t][f] = h.d; }
    if (whose === 'theirs') { const least = { L: 0, R: 0 }; for (const [i, t] of F.fine.arms) { const p = put(C, i), h = B.near(p.x, p.y, p.z, least[t], false); if (h) { least[t] = h.d; const n = B.outward(p.x, p.y, p.z, h), d = 0.0010 - h.d; o[t].give = V(n[0] * d, n[1] * d, n[2] * d); } } }
    else for (const i of F.fine.body) { const p = put(C, i); for (const r of B.rods) { const q = o[r.t], f = r.kind; if (p.x < r.lo.x - q[f] || p.x > r.hi.x + q[f] || p.y < r.lo.y - q[f] || p.y > r.hi.y + q[f] || p.z < r.lo.z - q[f] || p.z > r.hi.z + q[f]) continue; const d = B.rodD(r, p.x, p.y, p.z); if (d < q[f]) q[f] = d; } }
    return o; };
  function touch(dt) {      // ten times a second while we are close
    const C = companion(); if (!C) { F.zones.clear(); F.N = 0; return; } if (F.api !== C.api) { F.api = C.api; F.pts = patches(C); }
    const B = solid(), Z = new Map(); let N = 0, cm2 = 0;
    for (const [i, a, part, cloth] of F.pts) { const p = put(C, i), h = B.near(p.x, p.y, p.z, cloth + 0.002); if (!h) continue; const give = cloth + 0.002 - Math.max(h.d, -0.004), n = 1e6 * give * a; if (!(n > 0)) continue; const where = B.place(h), key = where + '|' + part; let z = Z.get(key); if (!z) Z.set(key, z = { where, part, cloth, N: 0, area: 0, deep: 0 }); z.N += n; z.area += a; z.deep = Math.max(z.deep, give); N += n; cm2 += a * 1e4; }
    for (const [k, z] of Z) { const old = F.zones.get(k); z.since = old?.since ?? performance.now() / 1000; z.rate = old ? (z.N - old.N) / dt : 0; }
    F.zones = Z; F.rate = (N - F.N) / dt; F.N = N; F.cm2 = cm2; if (H.phase === 'hold') H.most = Math.max(H.most || 0, N);
    // warmth: cloth between us comes up from the air's temperature toward skin's, bare hands are warm at once; it leaves slowly after
    const warmTo = new Map(); for (const z of Z.values()) if (z.N > 0.25) { const c = z.cloth ? 32.6 : 33.8; warmTo.set(z.where, Math.max(warmTo.get(z.where) || 0, c)); }
    for (const [w, c] of warmTo) { const t = F.warm.get(w) ?? air_c(); F.warm.set(w, t + (c - t) * (1 - Math.exp(-dt / 5))); } for (const [w, t] of F.warm) if (!warmTo.has(w)) { const n = t + (air_c() - t) * (1 - Math.exp(-dt / 28)); if (n - air_c() < 0.6 || n < 16) F.warm.delete(w); else F.warm.set(w, n); }
    // their breathing, as it comes through where our chests meet
    let chest = 0; for (const z of Z.values()) if (z.part === 'chest') chest += z.N; F.breath.push([performance.now() / 1000, chest, H.squeeze, C.api.breathing()]); while (F.breath.length > 90) F.breath.shift();
  }
  const CLOTH = { female: 'the thick rib knit of her cardigan', male: 'the soft brushed flannel of his shirt' }, THEIR = { female: 'her', male: 'his' };
  const firm = p => p > 6 ? 'pressed tight' : p > 3.5 ? 'firm' : p > 1.8 ? 'full and steady' : p > 0.7 ? 'light' : 'barely there';      // p in kilopascals
  // How much of what presses on my chest is their breath: the squeeze changes it too, so the two are told apart by how each one rose and fell.
  function breathing() {
    const b = F.breath; if (b.length < 30) return null; const n = b.length, m = [0, 0, 0]; for (const r of b) for (let i = 0; i < 3; i++) m[i] += r[i + 1] / n;      // [time, force, squeeze, chest filled]
    let ss = 1e-6, bb = 1e-6, sb = 0, sf = 0, bf = 0; for (const r of b) { const f = r[1] - m[0], s = r[2] - m[1], v = r[3] - m[2]; ss += s * s; bb += v * v; sb += s * v; sf += s * f; bf += v * f; } const det = ss * bb - sb * sb || 1e-9, kS = (sf * bb - bf * sb) / det, kB = (bf * ss - sf * sb) / det;
    const left = b.map(r => [r[0], r[1] - m[0] - kS * (r[2] - m[1])]), up = []; for (let i = 1; i < n; i++) if (left[i - 1][1] < 0 && left[i][1] >= 0 && (!up.length || left[i][0] - up.at(-1) > 1.5)) up.push(left[i][0]);
    return { swing_N: +Math.max(0, kB).toFixed(1), a_minute: up.length > 1 ? Math.round(60 * (up.length - 1) / (up.at(-1) - up[0])) : null, now: b.at(-1)[3] > b.at(-3)[3] ? 'in' : 'out' };
  }
  function reading() {
    if (!F.zones.size && !F.warm.size) return null; const g = H.gender || 'female', their = THEIR[g];
    const by = new Map(); for (const z of F.zones.values()) { let r = by.get(z.where); if (!r) by.set(z.where, r = { where: z.where, N: 0, area: 0, from: new Map(), rate: 0, cloth: false }); r.N += z.N; r.area += z.area; r.rate += z.rate; r.cloth ||= z.cloth > 0; r.from.set(z.part, (r.from.get(z.part) || 0) + z.N); }
    const touching = [...by.values()].filter(r => r.N > 0.08).sort((a, b) => b.N - a.N).map(r => { const kPa = r.N / r.area / 1000, part = [...r.from].sort((a, b) => b[1] - a[1])[0][0], skin = /palm|finger|thumb|face/.test(part), t = F.warm.get(r.where);
      return { where: r.where, against: their + ' ' + part, force_N: +r.N.toFixed(1), area_cm2: +(r.area * 1e4).toFixed(0), pressure_kPa: +kPa.toFixed(1), temp_c: t == null ? undefined : +t.toFixed(1), feels: firm(kPa) + ', ' + (skin ? 'warm bare skin' : CLOTH[g]) + (r.rate > 6 ? ', pressing closer' : r.rate < -6 ? ', easing' : '') }; });
    const after = [...F.warm].filter(([w]) => !by.has(w)).sort((a, b) => b[1] - a[1]).map(([w, t]) => ({ where: w, temp_c: +t.toFixed(1) }));
    return { holding: H.phase === 'hold', phase: H.phase || 'after', with: g, total_N: +F.N.toFixed(1), area_cm2: Math.round(F.cm2 || 0), pressure: !touching.length && F.N < 0.5 ? 'apart, the warmth still there' : F.rate > 12 ? 'squeezing in' : F.rate < -12 ? 'easing off' : 'holding', squeeze_pct: Math.round(100 * H.squeeze), touching, their_breathing: H.phase === 'hold' ? breathing() : null, still_warm: after };
  }
  const my = w => (/^(middle|small|back) of my/.test(w) ? 'the ' : 'my ') + w;
  H.say = what => { const r = H.feel; if (!r) return; const g = H.gender, their = THEIR[g], one = p => r.touching.find(p), N = n => Math.round(n) + ' N', cloth = CLOTH[g];
    if (what === 'squeeze') { const c = one(t => /chest/.test(t.where) && / chest$/.test(t.against)); felt(`${their} arms tighten round me and I hold on: ${N(r.total_N)} of ${g === 'female' ? 'her' : 'him'} against me${c ? `, ${c.force_N} N of it chest to chest through ${cloth}` : ''}`); }
    if (what === 'settle') { const b = r.their_breathing, h = one(t => /back|ribs/.test(t.where) && /palm|finger/.test(t.against)); felt(`${b ? `I can feel ${their} breathing, my chest pressed fuller by ${b.swing_N} N with every breath in` : `${their} chest is warm against mine`}${h ? `, and ${h.against.replace('palm', 'hand')} spread warm on ${my(h.where)}` : ''}`); }
    if (what === 'let go') felt(`we let go slowly, and the warmth stays where ${g === 'female' ? 'she' : 'he'} was`); };
  // called each time the senses are read. hands: what my two hands report; skin: the list of touches
  H.sense = (hands, skin) => {
    const now = performance.now() / 1000, dt = Math.min(0.5, now - F.at); if (H.close() || F.zones.size || F.warm.size) { if (dt >= 0.095) { F.at = now; solid().read(); touch(dt); } } else { F.at = now; F.breath.length = 0; H.feel = null; return null; }
    if (H.phase === 'open' || H.phase === 'meet') H.most = 0; const r = H.feel = reading(); if (!r) return null; const g = H.gender, cloth = CLOTH[g];
    for (const t of r.touching) { if (/palm|finger|thumb/.test(t.where)) continue; skin.push({ where: t.where, against: t.against, force_N: t.force_N, area_cm2: t.area_cm2, temp_c: t.temp_c, feels: t.feels }); }
    for (const side of ['left', 'right']) { const h = hands[side]; if (!h) continue; let on = 0; for (const z of F.zones.values()) { if (!z.where.startsWith(side + ' ')) continue; const w = z.where.slice(side.length + 1); if (w === 'palm') h.palm_N = +(h.palm_N + z.N).toFixed(1); else { const f = w.replace(' finger', ''); if (!(f in (h.fingers_N || {}))) continue; h.fingers_N[f] = +(h.fingers_N[f] + z.N).toFixed(2); } on += z.N; }
      if (on > 0.1) { const what = THEIR[g] + ' back'; if (!h.touching.includes(what)) h.touching.push(what); const t = F.warm.get(side + ' palm'); if (t) h.palm_temp_c = +t.toFixed(1); h.feels = `${cloth} under my palm, ${THEIR[g]} back warm and moving with each breath`; } }
    return r;
  };
  return H;
}
