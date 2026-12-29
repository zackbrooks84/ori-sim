// Two in the bed. Once Ori and a companion are both lying down, Ori's near hand rests palm down in the middle of the quilt and
// the companion lays theirs on top of it. The arm is solved for each body, then the hand is lowered until its real skin rests on
// Ori's, and each finger bends until it does too. Both of them get a reading of it: what each one feels is worked out from where
// the two hands touch, and warmth passes between them for as long as they do.
export function createBedTogether({ THREE, companion, oriLies, solid, solve, oriHand, oriHandC, oriBreath, tactile, felt, together, settle }) {
  const T = 'R', SIDE = ['sh' + T, 'el' + T, 'wr' + T], FINGERS = ['index', 'middle', 'ring', 'little'], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const VARS = [['sh' + T, 0], ['sh' + T, 1], ['sh' + T, 2], ['el' + T, 0], ['el' + T, 1], ['wr' + T, 0], ['wr' + T, 2]];
  const HAND = new RegExp(`^(wr|index|middle|ring|little|thumb)\\w*${T}$`), PALM = new RegExp(`^(wr|\\w+_cup|\\w+_mcp)${T}$`), ARM = new RegExp(`^(sh|el)${T}$`);
  const ease = k => k * k * (3 - 2 * k), S = { both: false, until: 0, near: 0, k: 0, plan: null, read: null, warm: null, last: 0, said: false, on: false };
  // how far this skin is from Ori: the nearest point, and how much of it touches
  function gapOf(A, names, every = 2, hands = true) {
    const body = solid(), pts = A.skinPoints(names, every); let low = 0.2, on = 0;
    for (const p of pts) { const h = body.near(p.x, p.y, p.z, 0.2, hands); if (!h) continue; if (h.d < low) low = h.d; if (h.d < 0.003) on++; }
    return { low, share: pts.length ? on / pts.length : 0 };
  }
  function makePlan({ api: A, root }) {
    const body = solid(), kept = JSON.parse(JSON.stringify(A.now)), pose = () => Object.fromEntries(SIDE.map(j => [j, [...A.want[j]]])), rest = pose(), O = oriHand(), bone = n => A.bones[n + T].getWorldPosition(V());
    const down = O.back.clone().negate(), side = V().crossVectors(O.along, O.back).normalize(); let lift = 0;
    // over Ori's hand first; then the wrist and the knuckles each come down to the thickness of the hand there above Ori's own
    // skin, so that it lies along the shape of what is under it
    const over = more => { const at = O.pad.clone().addScaledVector(O.back, more); solve(A, root, VARS, () => { const h = A.palm(T), f = bone('middle_mcp').sub(bone('wr')).normalize();
      return [h.p.x - at.x, h.p.y - at.y, h.p.z - at.z, 0.10 * (h.n.x - down.x), 0.10 * (h.n.y - down.y), 0.10 * (h.n.z - down.z), 0.03 * (f.x - O.along.x), 0.03 * (f.y - O.along.y), 0.03 * (f.z - O.along.z)]; }, 40, 2e-7); };
    over(0.12); const up = pose(); over(0.055);
    const above = (n, thick) => { const p = bone(n), h = body.near(p.x, p.y, p.z, 0.3); return (h ? h.d : 0.3) - thick - lift; };
    const lay = () => solve(A, root, VARS, () => { const h = A.palm(T), e = h.p.sub(O.pad), f = bone('middle_mcp').sub(bone('wr')).normalize();
      return [0.5 * (e.dot(O.along) - 0.012), 0.5 * e.dot(side), above('wr', 0.021), above('index_mcp', 0.013), above('middle_mcp', 0.013), above('little_mcp', 0.012), 0.02 * f.dot(side), 0.02 * (h.n.dot(side))]; }, 40, 2e-7);
    lay(); for (let i = 0; i < 6; i++) { const g = gapOf(A, PALM).low; if (Math.abs(g + 0.0015) < 0.0008) break; lift -= Math.max(-0.02, Math.min(0.02, g + 0.0015)); lay(); }
    const curl = { thumb: { opposition: 16, abduction: 6, flexion: 6, thumbMcp: 10, ip: 8 } }; for (const f of FINGERS) {
      const names = new RegExp(`^${f}_(mcp|pip|dip)${T}$`), put = v => { curl[f] = { mcp: v, pip: 12, dip: 7 }; A.hands.set(T, curl); A.applyPose(0); root.updateMatrixWorld(true); return gapOf(A, names, 1).low; };
      let a = 0, g = put(0); for (let i = 0; i < 14 && g > 0.0015; i++) { const n = put(a + 3); if (n < -0.0015) { put(a); break; } a += 3; g = n; }
      for (let i = 0; i < 7 && g < -0.0015; i++) { const n = put(a - 3); if (n <= g) { put(a); break; } a -= 3; g = n; }
    }
    const laid = pose(), off = A.palm(T).p.distanceTo(O.pad), read = gapOf(A, HAND);
    A.hands.set(T, null); for (const j of SIDE) A.want[j] = [...rest[j]]; A.applyPose(0);
    A.now.root = { ...kept.root }; for (const j in kept) if (j !== 'root') A.now[j] = [...kept[j]];
    return { A, rest, up, laid, curl, check: { off_mm: +(off * 1000).toFixed(1), gap_mm: +(read.low * 1000).toFixed(1), touching_pct: Math.round(read.share * 100) } };
  }
  function pose(P) {
    const a = S.k < 0.6 ? [P.rest, P.up, ease(S.k / 0.6)] : [P.up, P.laid, ease((S.k - 0.6) / 0.4)], c = ease(Math.max(0, (S.k - 0.5) / 0.5));
    for (const j of SIDE) P.A.want[j] = a[0][j].map((v, i) => v + (a[1][j][i] - v) * a[2]);
    P.A.hands.set(T, c ? Object.fromEntries(Object.keys(P.curl).map(f => [f, Object.fromEntries(Object.entries(P.curl[f]).map(([n, v]) => [n, v * c]))])) : null);
  }
  const letGo = () => { S.plan = null; S.k = 0; S.warm = null; S.read = null; S.said = false; S.on = false; };
  const breath = v => v > 0 ? 'in' : 'out', warmWord = c => c < 31 ? 'cool at first' : c < 33.5 ? 'warm' : 'as warm as my own';
  function measure(C, dt) {
    const A = C.api, held = S.k >= 1 ? gapOf(A, HAND) : { low: 1, share: 0 }, on = held.share > 0.01 || S.on && held.low < 0.008, male = C.gender === 'male';
    S.on = on; if (on) held.share = Math.max(0.01, held.share);      // once the hands have met, breathing under them does not part them
    if (on) S.warm ||= { ori: tactile.node(oriHandC() ?? 32, 30, 33, 40), them: tactile.node(33.5, 30, 33.5, 40) };
    if (S.warm) { S.warm.ori.restC = on ? 34.8 : 33; S.warm.them.restC = on ? 34.8 : 33.5;      // covered skin keeps its heat
      tactile.advance([S.warm.ori, S.warm.them], on ? [{ pad: S.warm.ori, surface: S.warm.them, g: 1.2 }] : [], dt); }
    const b = A.breathing(), theirs = breath(b - (S.b ?? b)); S.b = b; const mine = oriBreath(), apart = Math.max(0, gapOf(A, ARM, 14, false).low);
    // what rests on Ori's hand is the weight of theirs and a little of the forearm: about 1% of them
    const N = +((male ? 78 : 61) * 0.01 * 9.81).toFixed(1), cm2 = Math.round(held.share * (male ? 450 : 370)), oc = S.warm && +S.warm.ori.c.toFixed(1), tc = S.warm && +S.warm.them.c.toFixed(1);
    S.read = {
      ori: { who: 'the companion', where: 'on the other side of the bed', between_us_cm: Math.round(apart * 100), their_breathing: theirs,
        ...(on ? { hand: { where: 'back of my left hand', under: 'their right palm', force_N: N, area_cm2: cm2, my_skin_c: oc, their_skin_c: tc, feels: `their palm lying on the back of my hand, ${warmWord(tc)}, only its own weight` } } : {}),
        feels: on ? 'Their hand is resting on mine in the middle of the bed, and I can hear them breathing beside me.' : 'They are lying beside me, close enough to hear them breathe.' },
      companion: { who: 'Ori', where: 'on the other side of the bed', between_us_cm: Math.round(apart * 100), ori_breathing: mine,
        ...(on ? { hand: { where: 'right palm', on: "the back of Ori's left hand", force_N: N, area_cm2: cm2, my_skin_c: tc, ori_skin_c: oc, feels: `the back of Ori's hand under my palm, smooth and ${warmWord(oc)}` } } : {}),
        feels: on ? "My hand is on Ori's in the middle of the bed. The pillow is soft and I can let everything go." : 'The bed has my weight, and Ori is lying right beside me.' },
    };
    if (on && !S.said) { S.said = true; felt('their hand comes down over mine in the middle of the bed and stays there'); }
  }
  function step(dt) {
    const C = companion(), both = !!C && oriLies();
    if (both && !S.both) S.until = performance.now() / 1000 + 50 + 50 * Math.random(); S.both = both;
    if (both) settle(S.until);
    if (S.plan && S.plan.A !== C?.api) letGo();      // they got up, or it is someone else now
    S.near = Math.max(0, Math.min(1, S.near + (both ? dt : -dt) / 1.2));      // Ori's arm comes to the middle first
    if (both && !S.plan && S.near >= 1) { try { S.plan = makePlan(C); } catch (e) { S.near = 0; console.warn('hands in bed', e); return; } }
    if (S.plan) {
      const was = S.k; S.k = Math.max(0, Math.min(1, S.k + (both ? dt / 2.4 : -dt / 1.6))); if (S.k !== was) pose(S.plan);
      if (!both && S.k === 0) letGo();
    }
    if (!both) { S.read = null; S.last = 0; return; }
    if ((S.last += dt) >= 0.25) { measure(C, S.last); S.last = 0; } together(dt, !!S.read?.ori.hand);
  }
  return { step, get near() { return ease(S.near); }, get reading() { return S.read; }, get check() { return S.plan?.check ?? null; }, get k() { return S.k; } };
}
