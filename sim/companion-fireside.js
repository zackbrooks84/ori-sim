// What a companion can do in a chair at the firepit: toast a marshmallow and eat it, or warm their hands.
// Like the kitchen, nothing is played back. The arms are solved for where the stick, the fire and the mouth are, the
// fingers close on what they hold, and the marshmallow browns by itself (marshmallow.js), so they have to watch it and turn it.
import { MALLOW, STICK, TOAST, toastWord } from './marshmallow.js';

const HOLD_AT = 0.66;      // how far the stick crosses the palm toward the thumb, in radians: butt at the heel of the hand, tip past the first finger
const GRIPS = {}, OFF = {};          // each companion's fingers on each thing, worked out once

export function firesideTasks({ THREE, roast, fire, sets }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), M4 = () => new THREE.Matrix4();
  const cl = THREE.MathUtils.clamp;

  // where a thing sits in the hand, in the wrist's own frame. y runs along the thing.
  function seat(k, t, kind) {
    const h = k.handLocal(t), y = kind === 'stick' ? h.f.clone().multiplyScalar(Math.cos(HOLD_AT)).addScaledVector(h.thumb, Math.sin(HOLD_AT)).normalize() : h.thumb.clone();
    const x = h.n.clone().addScaledVector(y, -h.n.dot(y)).normalize(), z = x.clone().cross(y);
    const at = kind === 'stick' ? h.p.clone().addScaledVector(h.n, STICK.r + 0.001 + (OFF[k.T.gender + t] || 0)).addScaledVector(h.f, 0.012) : h.p.clone().addScaledVector(h.n, 0.043).addScaledVector(h.f, 0.031).addScaledVector(h.thumb, 0.025);
    return M4().makeBasis(x, y, z).setPosition(at);
  }
  // Curls each finger until its skin meets the thing, the way a hand closes: the knuckle first, then the middle joint, then the tip.
  function closeOn(k, t, kind, puff = 0) {
    const big = Math.round(puff * 4) / 4, size = { r: MALLOW.r * (1 + 0.30 * big), half: MALLOW.half * (1 + 0.16 * big) };      // (a toasted one is puffed up)
    const T = k.T, key = T.gender + t + kind + (big || ''); if (GRIPS[key]) return GRIPS[key];
    const A = T.A, keep = k.copyPose(), was = JSON.parse(JSON.stringify(A.hands.hands[t].settings)), inv = seat(k, t, kind).invert(), out = {}, left = {}, q = V(); let bones = null;
    const gap = names => { k.posed(); A.hands.update({ x: 0, y: 0 }, true); k.wrist(t).updateWorldMatrix(true, true); const w = k.wrist(t).matrixWorld.clone().invert().premultiply(inv); let m = 1;
      for (const p of A.skinPoints(names, 1)) { q.copy(p).applyMatrix4(w); const r = Math.hypot(q.x, q.z), g = kind === 'stick' ? r - STICK.r : Math.max(r - size.r, Math.abs(q.y) - size.half); if (g < m) m = g; } return m; };
    A.hands.set(t, null);
    if (kind === 'stick' && OFF[T.gender + t] === undefined) { const g = gap(new RegExp('^(wr|\\w+_cup|\\w+_mcp|thumb_opposition)' + t + '$')); OFF[T.gender + t] = cl(-0.0008 - g, 0, 0.006); inv.copy(seat(k, t, kind)).invert(); }
    const LIM = kind === 'stick' ? { mcp: 74, pip: 104, dip: 66 } : { mcp: 62, pip: 58, dip: 30 };
    for (const f of k.FINGERS) {
      const c = out[f] = { mcp: 0, pip: kind === 'stick' ? 24 : 18, dip: 8, cup: 0, spread: 0 }; if (kind === 'mallow' && (f === 'ring' || f === 'little')) { Object.assign(c, f === 'ring' ? { mcp: 46, pip: 58, dip: 26 } : { mcp: 52, pip: 60, dip: 28 }); continue; }
      for (const [d, part] of [['mcp', '\\w*'], ['pip', '_(pip|dip)'], ['dip', '_dip']]) {
        const names = new RegExp('^' + f + part + t + '$'), at = v => { A.hands.set(t, { [f]: { ...c, [d]: v } }); return gap(names); }, first = at(c[d]), stop = Math.min(-0.0007, first - 0.0012); let lo = c[d], hi = null;
        for (let v = lo + 4; v <= LIM[d]; v += 4) { if (at(v) < stop) { hi = v; break; } lo = v; } if (hi) for (let n = 0; n < 4; n++) { const m = (lo + hi) / 2; at(m) < stop ? hi = m : lo = m; }
        if (d === 'mcp' && !hi) { let best = [9, 30]; for (let v = 0; v <= LIM.mcp; v += 6) { const g = at(v); if (g < best[0]) best = [g, v]; } lo = best[1]; } c[d] = lo;
      } A.hands.set(t, { [f]: c }); left[f] = +(gap(new RegExp('^' + f + '\\w*' + t + '$')) * 1000).toFixed(1);
    }
    const thumb = v => kind === 'stick' ? { opposition: 34, abduction: 30, flexion: -16 + 62 * v, thumbMcp: 26 * v, ip: 40 * v } : { opposition: 46 + 12 * v, abduction: 42, flexion: -18 + 34 * v, thumbMcp: 12 * v, ip: 24 * v }, names = new RegExp('^thumb\\w*' + t + '$');
    { let lo = 0, hi = null, best = [9, 0]; const at = v => { A.hands.set(t, { thumb: thumb(v) }); return gap(names); }, stop = Math.min(-0.0007, at(0) - 0.0012); for (let v = 0.05; v <= 1.001; v += 0.05) { const g = at(v); if (g < best[0]) best = [g, v]; if (g < stop) { hi = v; break; } lo = v; } if (hi) for (let n = 0; n < 5; n++) { const m = (lo + hi) / 2; at(m) < stop ? hi = m : lo = m; } out.thumb = thumb(hi ? lo : best[1]); left.thumb = +(best[0] * 1000).toFixed(1); }
    A.hands.set(t, null); if (Object.keys(was).length) A.hands.set(t, was); k.usePose(keep); k.posed(); GRIPS[key] = out; closeOn.read = { ...(closeOn.read || {}), [key]: left }; return out;
  }
  const opened = (k, g) => { const o = k.openHand(g); for (const f of k.FINGERS) o[f] = { mcp: Math.min(16, (g[f]?.mcp || 0) * 0.3), pip: Math.min(26, (g[f]?.pip || 0) * 0.35), dip: 8, cup: 0, spread: 0 }; return o; };

  // puts a hand round something: the middle of its place in the hand on `at`, its length along `axis`, the palm roughly toward `palm`
  const reachFor = (k, t, kind, at, axis, palm, wPalm = 0.02, wAxis = 0.12) => { const st = seat(k, t, kind), m = M4(), c = V(), y = V(), n = V(); return () => { m.multiplyMatrices(k.wrist(t).matrixWorld, st); c.setFromMatrixPosition(m); y.set(0, 1, 0).transformDirection(m); n.set(1, 0, 0).transformDirection(m);
    return [c.x - at.x, c.y - at.y, c.z - at.z, wAxis * (y.x - axis.x), wAxis * (y.y - axis.y), wAxis * (y.z - axis.z), wPalm * (n.x - palm.x), wPalm * (n.y - palm.y), wPalm * (n.z - palm.z)]; }; };
  const PACE = 0.86, go = (k, goal, secs, o) => k.move(goal, secs * PACE, o);      // how briskly they go about it
  const stay = (k, t, p, w = 0.35) => { const loc = k.handLocal(t).p, q = V(); return () => { q.copy(loc).applyMatrix4(k.wrist(t).matrixWorld); return [w * (q.x - p.x), w * (q.y - p.y), w * (q.z - p.z)]; }; };

  // the hand at its place on the armrest, or that far above it
  const atRest = (k, t) => { const h = k.handLocal(t), m0 = k.wrist(t).matrixWorld, p = h.p.clone().applyMatrix4(m0), n = h.n.clone().transformDirection(m0), f = h.f.clone().transformDirection(m0), a = V(), b = V(), c = V();
    return (up = 0) => () => { const m = k.wrist(t).matrixWorld; a.copy(h.p).applyMatrix4(m); b.copy(h.n).transformDirection(m); c.copy(h.f).transformDirection(m); return [a.x - p.x, a.y - p.y - up, a.z - p.z, 0.08 * (b.x - n.x), 0.08 * (b.y - n.y), 0.08 * (b.z - n.z), 0.05 * (c.x - f.x), 0.05 * (c.y - f.y), 0.05 * (c.z - f.z)]; }; };
  // Room for a face: no part of the hand comes nearer to the head or neck than this, knuckles and thumb included. Only fingertips may touch the lips.
  function clearOfFace(k, t) {
    const A = k.T.A, w = k.wrist(t), head = A.bones.head; w.updateWorldMatrix(true, true); head.updateWorldMatrix(true, true);
    const wi = w.matrixWorld.clone().invert(), hi = head.matrixWorld.clone().invert(), few = (l, n) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0), take = (re, n) => few(A.skinPoints(new RegExp('^(' + re + ')' + t + '$'), 2), n).map(p => p.applyMatrix4(wi));
    const hand = [...take('wr', 12), ...take('\\w+_cup', 12), ...take('\\w+_mcp|thumb_opposition', 18)].map(p => [p, 0.010]).concat([...take('\\w+_pip|thumb_thumbMcp', 14)].map(p => [p, 0.012]), [...take('\\w+_dip|thumb_ip', 12)].map(p => [p, 0.0]));
    const m = k.face().mouth.clone().applyMatrix4(hi), skin = few(A.skinPoints(/^(head|jaw|upperCervical|lowerCervical)$/, 2).map(p => p.applyMatrix4(hi)).filter(p => p.z > 0 && p.distanceTo(m) < 0.15), 170);
    const out = skin.map(p => p.y < m.y - 0.045 ? V(p.x, 0, p.z).normalize() : V(p.x, p.y - (m.y + 0.03), p.z).normalize()), M = M4(), q = V();
    return () => { M.copy(head.matrixWorld).invert().multiply(w.matrixWorld); return hand.map(([p, room]) => { q.copy(p).applyMatrix4(M); let bd = 0.0025, b = -1; for (let i = 0; i < skin.length; i++) { const s = skin[i], d = (s.x - q.x) ** 2 + (s.y - q.y) ** 2 + (s.z - q.z) ** 2; if (d < bd) { bd = d; b = i; } }
      if (b < 0) return 0; const o = out[b], s = skin[b], g = (q.x - s.x) * o.x + (q.y - s.y) * o.y + (q.z - s.z) * o.z; return g < room ? 1.6 * (room - g) : 0; }); };
  }
  const palmTo = (k, t, aim, dir, w = 0.06) => { const h = k.handLocal(t), b = V(); return () => { b.copy(h.n).transformDirection(k.wrist(t).matrixWorld); return [...aim(), w * (b.x - dir.x), w * (b.y - dir.y), w * (b.z - dir.z)]; }; };

  function* toast(k) {
    const T = k.T, s = T.set = sets().find(q => q.key === T.seated); if (!s) throw Error('not at the firepit');
    if (s.by) throw Error('that stick is taken'); if (!s.mallow.mesh.visible || s.mallow.eaten) throw Error('no marshmallow on the stick yet');
    if (fire() < 0.35) throw Error('the fire is too low'); s.by = 'companion'; const M = s.mallow, at = (x, y, z) => s.side.localToWorld(V(x, y, z)), dirOf = (x, y, z) => V(x, y, z).transformDirection(s.side.matrixWorld).normalize();
    s.side.updateWorldMatrix(true, true);
    const grip = closeOn(k, 'R', 'stick'), open = opened(k, grip), home = s.g.matrixWorld.clone(), axis = Y.clone().transformDirection(home), hold = V(0, STICK.grip, 0), g0 = hold.clone().applyMatrix4(home), palm = dirOf(0.9, -0.35, 0.1), tip = V(0, STICK.at, 0);
    k.wrist('L').updateWorldMatrix(true, false); k.wrist('R').updateWorldMatrix(true, false); const restL = atRest(k, 'L'), restR = atRest(k, 'R'), L = restL(0.0012), inward = dirOf(0.95, -0.22, 0.05);     // the left hand stays on its armrest while the right one works
    T.still = { L }; T.home = { L: restL, R: restR };
    // take the stick: up off the armrest first
    yield go(k, k.solve({ L, R: restR(0.05) }, { lean: 2, leanMost: 8 }), 0.3);
    // the hand has to end up on its far side: it comes in from behind, with the thumb passing on one side of the stick and the fingers on the other
    const back = dirOf(0, 0.77, -0.62), round = [reachFor(k, 'R', 'stick', g0.clone().addScaledVector(back, 0.15).addScaledVector(palm, -0.012), axis, palm, 0.03, 0.06), reachFor(k, 'R', 'stick', g0.clone().addScaledVector(back, 0.05).addScaledVector(palm, -0.020), axis, palm)];
    T.eye = g0.clone(); let q = k.solve({ L, R: round[0] }, { lean: 6 }); yield go(k, { ...q, head: k.headAt(g0, q.chest[0], q.chest[1]) }, 0.8, { fingers: { R: open } });
    q = k.solve({ L, R: round[1] }, { lean: 8 }); yield go(k, { ...q, head: k.headAt(g0, q.chest[0], q.chest[1]) }, 0.4);
    q = k.need(k.solve({ L, R: reachFor(k, 'R', 'stick', g0, axis, palm) }, { lean: 10 }), 0.05); yield go(k, { ...q, head: k.headAt(g0, q.chest[0], q.chest[1]) }, 0.45);
    yield go(k, {}, 0.35, { fingers: { R: grip } }); k.take('R', s); T.rel0 = T.held.rel.clone(); T.spin = 0;
    // the stick turns in the fingers, and slides through them: up is how far the hand has moved up it
    const inHand = up => T.held.rel.copy(T.rel0).multiply(M4().makeRotationY(T.spin)).multiply(M4().makeTranslation(-s.bendAt(STICK.grip + up), -up, 0));
    q = k.solve({ L, R: k.aimHeld(hold, g0.clone().addScaledVector(axis, 0.09), [[Y, axis, 0.15]]) }, { lean: 9 }); yield go(k, q, 0.5);
    // over to the fire: first level in front of them, then down beside the flames
    const ready = at(-0.33, 0.78, 1.55), spot = T.opt.done === 'burnt' ? at(-0.24, 0.47, 1.92) : at(TOAST.x + 0.04, TOAST.y - 0.025, TOAST.z), fwd = (a, y) => a.clone().sub(at(-0.40, y, a === ready ? 0.20 : 0.48)).normalize();
    T.eye = ready.clone(); q = k.solve({ L, R: palmTo(k, 'R', k.aimHeld(tip, ready, [[Y, fwd(ready, 0.68), 0.25]]), inward) }, { lean: 10 }); yield go(k, { ...q, head: k.headAt(ready, q.chest[0], q.chest[1]) }, 1.3);
    T.eye = spot.clone(); q = k.need(k.solve({ L, R: palmTo(k, 'R', k.aimHeld(tip, spot, [[Y, fwd(spot, 0.66), 0.25]]), inward) }, { lean: 20 }), 0.10); T.toastOff = +(T.off * 1000).toFixed(0); const atFire = q; yield go(k, { ...q, head: k.headAt(spot, q.chest[0], q.chest[1]) }, 1.1);
    // watch it, and turn the palest side to the coals
    const goal = { golden: 0.46, dark: 1.05, burnt: 2.4 }[T.opt.done] ?? 0.40 + 0.25 * Math.random(); let t = 0, sway = 0, b0 = M.brown, t0 = 0, quick = 0;
    // it goes on browning while they finish a turn and lift it, faster and faster, so they go by how quickly it is coming on
    const ripe = () => { if (t > t0 + 0.3) { quick = Math.max(0, (M.brown - b0) / (t - t0)); b0 = M.brown; t0 = t; } return M.brown + (T.opt.done === 'burnt' ? 0 : 2.6 * quick) >= goal; };
    while (t < 150 && !ripe() && !(M.burning && T.opt.done !== 'burnt') && fire() > 0.2) {
      const secs = (M.brown > 0.1 ? 0.6 : 1.0) + 0.4 * Math.random(); yield k.wait(secs, (e, now) => { k.put('chest', 1, atFire.chest[1] + 0.5 * Math.sin((t + now) * 0.8)); }); t += secs; if (T.opt.done === 'burnt') continue; if (ripe()) break;
      const inv = s.g.getWorldQuaternion(new THREE.Quaternion()).invert(), hot = s.side.localToWorld(V(-0.02, 0.17, 2.0)).sub(M.mesh.getWorldPosition(V())).applyQuaternion(inv), want = Math.atan2(hot.x, hot.z), pale = M.sides().sort((a, b) => a.brown - b.brown)[0];
      let by = want - pale.at; by = Math.atan2(Math.sin(by), Math.cos(by)); if (Math.abs(by) < 0.4) by = 0.7; const from = T.spin, turns = Math.max(1, Math.abs(by) / 1.1), secs2 = 0.45 * turns + 0.15; t += secs2;
      const roll = d => { const o = JSON.parse(JSON.stringify(grip)); o.index.mcp += d * 5; o.index.pip -= d * 6; o.thumb.flexion += d * 5; return o; };
      yield go(k, {}, secs2, { fingers: { R: roll(sway = sway > 0 ? -1 : 1) }, tick: e => { T.spin = from + by * k.ease(e); inHand(0); } });
    }
    const caught = M.burning > 0.05, word = toastWord(M.brown);
    // bring it in: off the fire first, then the hand loosens and runs up the stick until the marshmallow is in front of them
    const f0 = k.face(), low = at(-0.42, f0.mouth.y - T.root.position.y - 0.33, 0.33), near = f0.mouth.clone().addScaledVector(k.ahead(), 0.39).add(V(0, 0.09, 0)), upright = near.clone().sub(low), UP = STICK.at - STICK.grip - upright.length(); upright.normalize();
    T.eye = null; const rise = at(-0.34, 0.95, 1.42); q = k.solve({ L, R: palmTo(k, 'R', k.aimHeld(tip, rise, [[Y, rise.clone().sub(at(-0.42, 0.74, 0.10)).normalize(), 0.2]]), inward) }, { lean: 6 }); T.watch = true; yield go(k, { ...q, head: k.headAt(rise, q.chest[0], q.chest[1]) }, 0.9, { fingers: { R: grip } });
    const loose = JSON.parse(JSON.stringify(grip)); for (const f of k.FINGERS) { loose[f].mcp *= 0.86; loose[f].pip *= 0.82; loose[f].dip *= 0.8; } loose.thumb.flexion -= 6;
    inHand(UP); q = k.solve({ L, R: k.aimHeld(tip, near, [[Y, upright, 0.12]]) }, { lean: 2, leanMost: 14 }); inHand(0); const held = q; T.nearOff = T.off; yield go(k, { ...q, head: k.headAt(near, q.chest[0], q.chest[1], 0.8) }, 1.5, { fingers: { R: loose }, tick: e => inHand(UP * k.ease(e)) }); yield go(k, {}, 0.2, { fingers: { R: grip } });
    k.felt(caught ? 'the companion\'s marshmallow catches fire: they pull it back and blow it out' : 'the companion lifts their marshmallow off the fire, ' + word);
    // blow on it until it is cool enough to touch
    for (let i = 0; i < 5 && (i < 2 || M.skin > 54); i++) { yield go(k, { jaw: [5, 0, 0], head: k.headAt(near, held.chest[0], held.chest[1], 0.8) }, 0.3); s.blow = true; k.sound('blow'); M.blow(); yield k.wait(1.1); s.blow = false; yield go(k, { jaw: [0, 0, 0] }, 0.45); }
    // the other hand pulls it off
    T.still = null; yield go(k, k.solve({ L: restL(0.05), R: k.aimHeld(tip, near, [[Y, upright, 0.12]]) }, { lean: 2, leanMost: 14 }), 0.3);
    s.g.updateWorldMatrix(true, true); const a1 = Y.clone().transformDirection(s.g.matrixWorld); T.eye = near.clone();
    const { chest } = yield* pullOff(k, s, 'L', { R: k.aimHeld(tip, s.mallow.mesh.getWorldPosition(V()), [[Y, a1, 0.12]]) }, { lean: 3, leanMost: 14 }), keepL = () => stay(k, 'L', chest);
    q = k.solve({ R: k.aimHeld(tip, near.clone().addScaledVector(k.ahead(), 0.12).addScaledVector(k.toLeft(), -0.30), [[Y, upright, 0.12]]), L: keepL() }, { lean: 3 }); T.bite.from = null; T.eye = null; yield go(k, q, 0.7);
    // the stick goes back in its hole
    T.eye = g0.clone(); inHand(0); q = k.solve({ R: k.aimHeld(hold, g0.clone().addScaledVector(axis, 0.09), [[Y, axis, 0.15]]), L: keepL() }, { lean: 8 }); inHand(UP); yield go(k, { ...q, head: k.headAt(g0, q.chest[0], q.chest[1]) }, 1.5, { fingers: { R: loose }, tick: e => inHand(UP * (1 - k.ease(e))) }); yield go(k, {}, 0.15, { fingers: { R: grip } });
    q = k.solve({ R: k.aimHeld(hold, g0, [[Y, axis, 0.15]]), L: keepL() }, { lean: 9 }); yield go(k, q, 0.4); T.held = null; roast().putBackStick(s); yield go(k, {}, 0.25, { fingers: { R: open } });
    for (const [i, w] of [round[1], round[0]].entries()) yield go(k, k.solve({ L: stay(k, 'L', chest, 1), R: w }, { lean: 6 - 2 * i, leanMost: 10 }), 0.35);
    T.eye = null; q = k.solve({ L: stay(k, 'L', chest, 1), R: restR(0.05) }, { lean: 2, leanMost: 8 }); yield go(k, { ...q, head: k.level(12, 4, q.chest?.[0]) }, 0.85, { fingers: { R: T.was.hands.R } });
    q = k.solve({ L: stay(k, 'L', chest, 1), R: restR(0.0012) }, { lean: 2, leanMost: 8 }); yield go(k, q, 0.35); T.still = { R: restR(0.0012) };
    yield* eat(k, s, 'L', chest, word); return true;
  }

  // One hand takes the marshmallow off the end of a stick. keep: what the other arm does meanwhile.
  function* pullOff(k, s, t, keep, { lean, leanMost, wAxis = 0.12 }) {
    const T = k.T, M = s.mallow, sg = t === 'L' ? 1 : -1, pinch = closeOn(k, t, 'mallow', M.puff), wide = opened(k, pinch); s.g.updateWorldMatrix(true, true);
    const a1 = Y.clone().transformDirection(s.g.matrixWorld), p1 = M.mesh.getWorldPosition(V()), side = k.toLeft().multiplyScalar(-0.8 * sg).addScaledVector(k.ahead(), -0.6).normalize(), o = { lean, leanMost };
    let q = k.solve({ ...keep, [t]: reachFor(k, t, 'mallow', p1.clone().addScaledVector(side, -0.05), a1, side, 0.03, wAxis) }, o); yield go(k, { ...q, head: k.headAt(p1, q.chest[0], q.chest[1], 0.8) }, 0.9, { fingers: { [t]: wide } });
    q = k.need(k.solve({ ...keep, [t]: reachFor(k, t, 'mallow', p1, a1, side, 0.03, wAxis) }, o), 0.06); yield go(k, q, 0.35); yield go(k, {}, 0.3, { fingers: { [t]: pinch } });
    if (T.opt.still && !T.opt.still()) throw Error('Ori has taken it back');
    M.held = true; M.draw(true); s.side.parent.attach(M.mesh); k.wrist(t).updateWorldMatrix(true, false); T.bite = { t, wide, end: () => -MALLOW.half, rel: k.wrist(t).matrixWorld.clone().invert().multiply(M.mesh.matrixWorld), from: () => V(0, STICK.long, 0).applyMatrix4(s.g.matrixWorld) };
    q = k.solve({ ...keep, [t]: reachFor(k, t, 'mallow', p1.clone().addScaledVector(a1, wAxis < 0.1 ? 0.06 : 0.10).addScaledVector(k.ahead(), wAxis < 0.1 ? -0.08 : 0), a1, side, 0.02, wAxis) }, { ...o, lean: lean - 1 }); k.sound('pull'); yield go(k, q, 0.6);
    return { chest: k.front(0.30, 0.10 * sg, T.chestY + 0.06) };
  }
  // and it gets eaten, end first. idle: how the other arm rests
  function* eat(k, s, t, chest, word) {
    const T = k.T, M = s.mallow, sg = t === 'L' ? 1 : -1, o = t === 'L' ? 'R' : 'L', other = T.still[o], clear = clearOfFace(k, t); let q;
    for (const [i, part] of [0.45, 0.78, 1].entries()) {
      const headBite = k.level(8, 0, 6), end = V(0, MALLOW.half * (1 - 2 * (i ? [0.45, 0.78][i - 1] : 0)) - 0.005, 0), m = M4(), c = V(), y = V();
      const aim = () => { const f = k.face(); m.multiplyMatrices(k.wrist(t).matrixWorld, T.bite.rel); c.copy(end).applyMatrix4(m); y.set(0, 1, 0).transformDirection(m); const o = f.out, d = i < 2 ? 0.004 : 0.016; return [c.x - f.mouth.x - d * o.x, c.y - f.mouth.y - d * o.y, c.z - f.mouth.z - d * o.z, 0.03 * (y.x + o.x), 0.03 * (y.y + o.y), 0.03 * (y.z + o.z)]; };
      // a way to bring it to the mouth with a knuckle against the jaw is no way: it looks for another
      let close = 0; q = k.need(k.solve({ [t]: () => { const c = clear(); close = Math.max(...c) / 1.6; return [...aim(), ...c]; }, [o]: other }, { set: { head: headBite, chest: [6, 0, 0] }, lean: 6, leanMost: 9, worse: () => close }), 0.03); (T.near ||= []).push(+(T.close * 1000).toFixed(1));
      yield go(k, { ...q, head: headBite }, 0.85, { tick: e => k.put('jaw', 0, 12 * k.ease(cl((e - 0.45) / 0.5, 0, 1))) });
      yield go(k, { jaw: [2, 0, 0] }, 0.2); k.sound('bite'); k.ate(0.06); M.eaten = part; if (part >= 1) M.mesh.visible = false; else M.draw(true);
      const mouth = () => k.face().mouth; T.bite.end = () => (1 - 2 * M.eaten) * MALLOW.half; if (part < 1) T.bite.from = mouth;
      q = k.solve({ [t]: stay(k, t, k.front(0.27, 0.08 * sg, T.chestY + 0.05), 1), [o]: other }, { lean: 2, leanMost: 6 });
      yield go(k, { ...q, head: k.level(5, i % 2 ? 6 : -4, q.chest[0]), jaw: [0, 0, 0] }, 0.8, part >= 1 ? { fingers: { [t]: T.bite.wide } } : {}); T.bite.from = null;
      yield k.wait(1.3 + 0.4 * Math.random(), (e, now) => k.put('jaw', 0, 3 * Math.max(0, Math.sin(now * 7.4)) * Math.min(1, 6 * (1 - e))));
    }
    T.bite = null; q = k.solve({ [t]: T.home[t](0.05), [o]: other }, { lean: 1, leanMost: 6 }); yield go(k, { ...q, head: k.level(4, 0, q.chest[0]), jaw: [0, 0, 0] }, 0.85, { fingers: { L: T.was.hands.L, R: T.was.hands.R } }); yield go(k, { ...T.was.pose, head: k.level(4) }, 0.4);
    k.felt('the companion eats the marshmallow, ' + (word === 'golden' ? 'golden and gooey' : word) + ', and licks the sugar off their lips');
  }
  // Ori holds one out on its stick: they lean over, pull it off and eat it.
  function* accept(k) {
    const T = k.T, s = T.set = T.opt.set; if (!s || s.mallow.mesh.parent !== s.seat) throw Error('nothing is being held out'); s.eating = true;
    const p = s.mallow.mesh.getWorldPosition(V()), t = p.clone().sub(T.root.position).dot(k.toLeft()) > 0 ? 'L' : 'R', o = t === 'L' ? 'R' : 'L', home = { L: atRest(k, 'L'), R: atRest(k, 'R') }, keep = home[o](0.0012); T.home = home; T.still = { [o]: keep };
    k.wrist(o).updateWorldMatrix(true, false); yield go(k, k.solve({ [t]: home[t](0.05), [o]: keep }, { lean: 3, leanMost: 10 }), 0.3); T.eye = p; const { chest } = yield* pullOff(k, s, t, { [o]: keep }, { lean: 14, leanMost: 32, wAxis: 0.02 }); T.took = true;
    const word = toastWord(s.mallow.brown); T.eye = null; let q = k.solve({ [t]: stay(k, t, chest, 1), [o]: keep }, { lean: 3, leanMost: 10 }); T.bite.from = null; yield go(k, { ...q, head: k.level(8, 0, q.chest[0]) }, 1.0, {});
    yield* eat(k, s, t, chest, word); return true;
  }

  function* warm(k) {
    const T = k.T, s = sets().find(q => q.key === T.seated); if (!s) throw Error('not at the firepit'); if (fire() < 0.15) throw Error('the fire is out');
    s.side.updateWorldMatrix(true, false); const at = (x, y, z) => s.side.localToWorld(V(x, y, z)), heart = at(0, 0.45, 2.0);
    const hand = (t, x, y, z, back) => { const p = at(x, y, z), n = heart.clone().sub(p).normalize(), up = V(0, 1, 0).addScaledVector(n, -n.y).normalize().addScaledVector(k.ahead(), 0.25).normalize(), h = k.handLocal(t), a = V(), b = V(), c = V();
      return () => { const w = k.wrist(t).matrixWorld; a.copy(h.p).applyMatrix4(w); b.copy(h.n).transformDirection(w); c.copy(h.f).transformDirection(w); return [a.x - p.x, a.y - p.y, a.z - p.z, 0.07 * (b.x - n.x), 0.07 * (b.y - n.y), 0.07 * (b.z - n.z), 0.035 * (c.x - up.x), 0.035 * (c.y - up.y), 0.035 * (c.z - up.z)]; }; };
    const flat = { thumb: { opposition: 6, abduction: 24, flexion: -6, thumbMcp: 0, ip: 0 } }; for (const f of k.FINGERS) flat[f] = { mcp: 4, pip: 10, dip: 5, cup: 0, spread: { index: 5, middle: 0, ring: -4, little: -9 }[f] };
    const pose = (z, y, w) => k.solve({ L: hand('L', w, y, z), R: hand('R', -w, y, z) }, { lean: 14 }); T.eye = null; let q = pose(0.60, 0.80, 0.15); k.felt('the companion leans in and holds their hands out to the fire');
    yield k.move({ ...q, head: k.headAt(heart, q.chest[0], q.chest[1]) }, 1.3, { fingers: { L: flat, R: flat } }); const long = T.opt.seconds ?? 12 + 10 * Math.random(); T.eye = heart;
    for (let t = 0, i = 0; t < long && fire() > 0.1; i++) { const curl = JSON.parse(JSON.stringify(flat)); if (i % 2) for (const f of k.FINGERS) { curl[f].mcp += 12; curl[f].pip += 22; curl[f].dip += 10; } q = pose(0.60 + 0.03 * Math.sin(i * 2.1), 0.80 + 0.025 * Math.sin(i * 1.3), 0.15 + 0.012 * Math.sin(i * 3.1)); const secs = 1.6 + Math.random(); t += secs; yield k.move({ ...q, head: k.headAt(heart, q.chest[0], q.chest[1]) }, secs, { fingers: { L: curl, R: curl } }); }
    T.eye = null; yield k.move({ ...T.was.pose }, 1.2, { fingers: { L: T.was.hands.L, R: T.was.hands.R } }); return true;
  }

  function settle(k) {      // keeps the marshmallow in the hand, with the string of sugar still joining it to the stick or the lips
    const T = k.T, s = T.set, b = T.bite; if (T.watch && T.held) T.eye = s.mallow.mesh.getWorldPosition(T.eye || V()); if (!b || !s) return;
    const w = k.wrist(b.t); w.updateWorldMatrix(true, false); k.place({ g: s.mallow.mesh }, M4().multiplyMatrices(w.matrixWorld, b.rel)); s.mallow.mesh.updateWorldMatrix(true, false);
    if (!b.from || !roast().pull(s, b.from(), V(0, b.end(), 0).applyMatrix4(s.mallow.mesh.matrixWorld))) s.strand.visible = false;
  }

  return {
    read: () => closeOn.read, parts: { seat, closeOn, reachFor, stay, opened, atRest, clearOfFace },
    toast: { run: toast, end(T) { const s = T.set; if (s?.by === 'companion') roast().putBack(s); },
      settle },
    accept: { run: accept, end(T) { const s = T.set; if (s) { s.eating = false; if (T.took || s.mallow.mesh.parent !== s.seat) roast().bare(s); } }, settle },
    warm: { run: warm },
  };
}
