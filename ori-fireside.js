// What Ori can do in a chair at the firepit: warm its hands, and toast a marshmallow.
// It leans in, closes its fingers on the stick until the pads touch, and holds the marshmallow by the coals. The marshmallow
// browns by itself (marshmallow.js), so Ori reads how brown each side is and turns the palest one to the heat. It does not eat:
// it holds the marshmallow out to a companion in the next chair, or sets the stick back.
import { MALLOW, STICK, TOAST, toastWord } from './marshmallow.js';

const HOLD_AT = 0.62, HAND = 'right', T = 'L';      // (the rig calls the anatomical right hand 'L')
const STOP_C = 43;                                   // skin starts to hurt a little above this, about 109 F

export function createOriFireside({ THREE, S, SIT, commands, roast, PIT, props, grab, letGo, wrapFingers, felt, sitDown, palm, regions, companion, here }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), clamp = THREE.MathUtils.clamp, sleep = ms => new Promise(r => setTimeout(r, ms)), ease = k => k * k * (3 - 2 * k);
  let run = null; const O = { get busy() { return !!run; }, get holding() { return !!run?.o; }, offer: null, chair: null };
  const setOf = () => roast()?.sets.find(s => s.key === SIT.chair?.key), seated = () => SIT.kT > 0.5 && SIT.k > 0.95 && !!setOf();
  const over = (secs, f) => new Promise(done => { let t0 = null; const step = now => { t0 ??= now; const k = clamp((now - t0) / 1000 / secs, 0, 1); f(k); k < 1 && run?.ok() !== false ? requestAnimationFrame(step) : done(); }; requestAnimationFrame(step); });
  const lean = (to, secs) => { const from = SIT.recline; return over(secs, k => { if (seated()) SIT.recline = from + (to - from) * ease(k); }); };
  const check = () => { if (!run?.ok()) throw Object.assign(Error('stopped'), { quiet: true }); };
  const body = d => { const s = Math.sin(S.heading), c = Math.cos(S.heading); return { forward: d.x * s + d.z * c, left: d.x * c - d.z * s, up: d.y }; };      // a direction in the world, as Ori's own forward, left and up
  const place = async (hand, at, normal, knuckles, seconds) => { const o = body(V().copy(at).sub(S.pos)); return commands.place_palm({ hand, forward_m: o.forward, left_m: o.left, up_m: at.y - S.y, normal: body(normal), knuckles: body(knuckles), follow_body: false, seconds }); };
  async function ready() {
    if (PIT.k < 0.15) throw Error('the firepit is out: light it first with firepit(lit=true)');
    if (!seated()) { const n = companion()?.chair, by = n ? [2, 3, 1, 4].find(q => Math.abs(q - n) === 1) : 2; O.chair = /^firepit/.test(SIT.chair?.key || '') && SIT.kT > 0.5 ? SIT.chair.key : 'firepit ' + by; const me = run; await sitDown(O.chair, { active: () => me.ok() }); } check(); if (!seated()) throw Error('I am not in a chair at the firepit');
    const s = setOf(); s.side.updateWorldMatrix(true, true); return s;
  }
  async function settleBack(ch) {      // hands back on the arms of the chair, back against the slats
    if (!seated() || SIT.chair !== ch) return; lean(ch.recline, 1.1);
    for (const [hand, l] of [['left', ch.arms.l], ['right', -ch.arms.l]]) try { await commands.place_palm({ hand, forward_m: -0.2, left_m: l, up_m: ch.arms.up + 0.008, normal: { forward: 0, left: 0, up: -1 }, knuckles: { forward: 1, left: 0, up: 0 }, follow_body: false, seconds: 0.7 }); } catch {}
    try { await commands.fingers({ hand: 'both', curl: { index: 0.065, middle: 0.07, ring: 0.065, pinky: 0.055, thumb: 0 }, seconds: 0.4 }); await commands.look({ degrees: 0, down_deg: 6 }); } catch {}
  }
  async function go(kind, job, active) {
    // asked for by someone: whatever I was doing here on my own ends first
    if (run && !active && (run.idle || run.over)) { run.over = true; for (let i = 0; i < 100 && run; i++) await sleep(100); }
    if (run) throw Error('I am already busy at the fire: ' + run.kind);
    const me = run = { kind, over: false, idle: !!active, o: null, ok: () => !me.over && (!active || active()) && here() && (!me.set || SIT.kT > 0.5) && (!me.o || me.o.heldBy === T) }; let ch = null;
    try { const s = await ready(); ch = SIT.chair; me.set = s; return await job(s, ch, me); }
    catch (e) { if (e.quiet) return { stopped: true }; throw e; }
    finally { me.end?.(); O.offer = O.chair = null; me.over = true; me.ok = () => true; try { if (here()) await settleBack(ch); } finally { if (run === me) run = null; } }
  }

  O.warm = ({ seconds = 14, active } = {}) => go('warming my hands', async (s, ch, me) => {
    if (props.some(p => p.heldBy)) throw Error('my hands are full: put that down first');
    const at = (x, y, z) => s.side.localToWorld(V(x, y, z)), heart = at(0, 0.45, 2.0), read = () => { const R = regions(), a = R['right hand'] || {}, b = R['left hand'] || {}; return { skin_c: Math.max(a.skin_c ?? 0, b.skin_c ?? 0), warmest_c: Math.max(a.warmest_c ?? 0, b.warmest_c ?? 0), fire_W_m2: Math.max(a.fire_W_m2 ?? 0, b.fire_W_m2 ?? 0) }; }, first = read();
    lean(-0.10, 1.2); commands.look({ at_x: heart.x, at_y: heart.y, at_z: heart.z }); let near = 0.60, backed = false;
    const hold = (secs, i) => Promise.all([['left', 1], ['right', -1]].map(([hand, l]) => { const p = at(l * (0.15 + 0.01 * Math.sin(i * 2)), 0.82 + 0.02 * Math.sin(i * 1.3), near + 0.02 * Math.sin(i * 2.1)), n = heart.clone().sub(p).normalize(), up = V(0, 1, 0).addScaledVector(n, -n.y).normalize(); return place(hand, p, n, up, secs); }));
    await commands.fingers({ hand: 'both', curl: { index: 0.05, middle: 0.04, ring: 0.05, pinky: 0.07, thumb: 0 }, spread: 0.55, seconds: 0.5, wait: false }); await hold(1.2, 0); check(); felt('I lean in and hold my palms out to the fire, the heat landing on them all at once');
    const t0 = performance.now(); let i = 0, told = false, most = first;
    while ((performance.now() - t0) / 1000 < clamp(seconds, 3, 90)) { check(); if (PIT.k < 0.12) { felt('the fire has gone down, nothing left to warm my hands on'); break; }
      const r = read(); if (r.warmest_c > most.warmest_c) most = r; if (!told && r.skin_c > first.skin_c + 2.5) { told = true; felt('the warmth has soaked into my palms and is spreading up my fingers'); }
      if (r.warmest_c > STOP_C) { near -= 0.12; backed = true; felt('hot enough to sting: I draw my hands back a little'); if (near < 0.35) break; }
      i++; await commands.fingers({ hand: 'both', curl: i % 2 ? { index: 0.22, middle: 0.24, ring: 0.24, pinky: 0.24, thumb: 0.1 } : { index: 0.05, middle: 0.04, ring: 0.05, pinky: 0.07, thumb: 0 }, spread: 0.5, seconds: 0.8, wait: false }); await hold(1.3, i); await sleep(500); }
    const last = read(); return { warmed: true, hands_were_c: first.skin_c, hands_are_c: last.skin_c, warmest_spot_c: most.warmest_c, fire_on_hands_W_m2: most.fire_W_m2, drew_back: backed };
  }, active);

  // ---- the stick ----
  // Which way the palm faces and the fingers point when the stick runs along d
  const grip = (d, facing) => { const n = facing.clone().addScaledVector(d, -facing.dot(d)).normalize(), side = d.clone().cross(n); return { n, k: d.clone().multiplyScalar(Math.cos(HOLD_AT)).addScaledVector(side, -Math.sin(HOLD_AT)).normalize() }; };
  const palmFor = (G, d, facing) => { const g = grip(d, facing); return { at: G.clone().addScaledVector(g.n, -STICK.r - 0.004).addScaledVector(g.k, -0.014), ...g }; };

  O.toast = ({ done = 'golden', share = true, active } = {}) => go('toasting a marshmallow', async (s, ch, me) => {
    const goal = { golden: 0.50, dark: 1.05, burnt: 2.4 }[done]; if (!goal) throw Error("done must be 'golden', 'dark' or 'burnt'");
    if (props.some(p => p.heldBy === T)) throw Error('my right hand is full: put that down first'); if (PIT.k < 0.35) throw Error('the fire is too low to toast on'); if (s.by) throw Error('that stick is taken'); if (!s.mallow.mesh.visible || s.mallow.eaten || s.mallow.brown > 0.3) throw Error('no fresh marshmallow on this stick yet');
    const M = s.mallow, at = (x, y, z) => s.side.localToWorld(V(x, y, z)), dirOf = (x, y, z) => V(x, y, z).transformDirection(s.side.matrixWorld).normalize(), facing = dirOf(0.95, -0.2, 0.05), world = (y) => V(0, y, 0).applyMatrix4(s.g.matrixWorld), axis = () => Y.clone().transformDirection(s.g.matrixWorld);
    s.by = 'ori'; let o = null; me.end = () => { me.o = null; if (o) { const i = props.indexOf(o); if (o.heldBy) letGo(T); if (i >= 0) props.splice(i, 1); o = null; } if (s.by === 'ori') { roast().putBackStick(s); s.by = null; } };
    const home = s.g.matrixWorld.clone(), d0 = axis(), g0 = world(STICK.grip); lean(-0.12, 1.0); commands.look({ at_x: g0.x, at_y: g0.y, at_z: g0.z });
    let p = palmFor(g0, d0, facing); await commands.fingers({ hand: HAND, pose: 'open', seconds: 0.4, wait: false }); await place(HAND, p.at.clone().addScaledVector(p.n, -0.06), p.n, p.k, 1.0); check(); await place(HAND, p.at, p.n, p.k, 0.45); check(); 
    o = { id: 900 + s.i, kind: 'stick', r: STICK.r, h: STICK.long, kg: 0.055, mesh: s.g, v: V(), heldBy: null, temp_c: 20, grasping: true }; s.g.geometry ||= s.g.children[0].geometry; o.heldBy = T; props.push(o); me.o = o; const wrap = await wrapFingers(T, o); check(); o.grasping = false; grab(T, o);
    felt('my fingers close round the roasting stick: thin, dry bark, hardly any weight, the marshmallow bobbing at the far end');
    // Points the held stick: its marshmallow at `tip`, my hand toward `from`. The far end is over a metre away, so it looks where it ended up and corrects.
    const aim = async (tip, from, secs, tries = 2) => { const L = STICK.at - STICK.grip, want = tip.clone(), wantG = tip.clone().addScaledVector(tip.clone().sub(from).normalize(), -L), cT = want.clone(), cG = wantG.clone();
      for (let i = 0; i <= tries; i++) { const d = cT.clone().sub(cG).normalize(), q = palmFor(cG, d, facing); await place(HAND, q.at, q.n, q.k, i ? 0.35 : secs); check(); s.g.updateWorldMatrix(true, false); const eT = want.clone().sub(world(STICK.at)), eG = wantG.clone().sub(world(STICK.grip)); O.off = +(eT.length() * 1000).toFixed(0); if (eT.length() < 0.012) break; cT.add(eT.clampLength(0, 0.3)); cG.add(eG.clampLength(0, 0.1)); } };
    const watch = () => { const w = M.mesh.getWorldPosition(V()); commands.look({ at_x: w.x, at_y: w.y, at_z: w.z }); };
    await aim(world(STICK.at).addScaledVector(d0, 0.12), world(STICK.grip).addScaledVector(d0, 0.12), 0.5, 0);
    lean(-0.30, 1.3); await aim(at(-0.34, 0.80, 1.62), at(-0.41, 0.72, 0.25), 1.2, 0); watch(); const spot = done === 'burnt' ? at(-0.24, 0.47, 1.92) : at(TOAST.x, TOAST.y, TOAST.z); await aim(spot, at(-0.41, 0.70, 0.42), 1.0, 3); watch();
    felt('I hold it out by the coals, where the heat is steady, and watch'); const t0 = performance.now(); let caught = false, said = 0;
    const roll = (by, secs) => { let was = 0; return over(secs, k => { const e = by * ease(k); s.g.rotateY(e - was); was = e; }); };
    let b0 = M.brown, tb = t0; const ripe = () => { const t = performance.now(), quick = Math.max(0, (M.brown - b0) / Math.max(0.3, (t - tb) / 1000)); if (t - tb > 300) { b0 = M.brown; tb = t; } return M.brown + (done === 'burnt' ? 0 : 2.6 * quick) >= goal; };      // it goes on browning while I lift it
    while (!ripe() && (performance.now() - t0) / 1000 < 160) { check(); await sleep(M.brown > 0.1 ? 600 : 900); if (done !== 'burnt' && ripe()) break; if (M.burning) { caught = true; if (done !== 'burnt') break; } if (PIT.k < 0.2) { felt('the fire has died down before it was done'); break; }
      if (!said && M.brown > 0.2) { said = 1; felt('the first gold coming up on it, and it is swelling'); } if (done === 'burnt') continue;
      s.g.updateWorldMatrix(true, false); const hot = at(-0.02, 0.17, 2.0).sub(M.mesh.getWorldPosition(V())).applyQuaternion(s.g.getWorldQuaternion(new THREE.Quaternion()).invert()), pale = M.sides().sort((a, b) => a.brown - b.brown)[0]; let by = Math.atan2(hot.x, hot.z) - pale.at - (O.spin = 0); by = Math.atan2(Math.sin(by), Math.cos(by)); await roll(Math.abs(by) < 0.4 ? 0.7 : by, 0.3 + 0.35 * Math.abs(by)); }
    const word = toastWord(M.brown), sides = M.sides().map(q => +q.brown.toFixed(2)), took = (performance.now() - t0) / 1000, held = commands.feelHand?.(HAND);
    lean(-0.05, 1.0); const up = at(-0.30, 1.05, 1.50); await aim(up, at(-0.40, 0.80, 0.22), 0.9, 0);
    if (M.burning) { felt('it is on fire! I pull it back and wave it out'); for (let i = 0; i < 4 && M.burning; i++) { await aim(up.clone().add(dirOf(i % 2 ? -0.16 : 0.16, 0.02, 0).multiplyScalar(0.16)), at(-0.40, 0.80, 0.22), 0.22, 0); if (i > 1) M.blow(); } M.blow(); } else felt('I lift it off the heat: ' + word + (word === 'golden' ? ', and soft all the way through' : ''));
    watch(); await sleep(1200); let given = null; const C = share && companion();
    if (C && C.near(s)) {      // hold it out to whoever is in the next chair
      // right in front of them, a little to my side, at the height of their chest. My hand goes wherever that puts it.
      const face = C.face(), out = C.ahead(), to = at(0, 0, 0).sub(face).setY(0), side = to.addScaledVector(out, -to.dot(out)).normalize(), left = s.side.worldToLocal(face.clone()).x > 0;
      const tip = face.clone().addScaledVector(out, 0.42).addScaledVector(side, 0.14).setY(at(0, 0.95, 0).y), from = tip.clone().addScaledVector(at(left ? 0.05 : -0.46, 0.93, 0.45).sub(tip).normalize(), STICK.at - STICK.grip); lean(-0.40, 1.2); const f1 = dirOf(0.7, -0.3, -0.6);
      facing.copy(f1); await aim(tip, from, 1.5, 3); O.offer = { set: s, gap: +tip.distanceTo(face).toFixed(2) }; commands.look({ at_x: face.x, at_y: face.y, at_z: face.z }); felt('I hold it out to them: this one is yours'); C.offered?.(); const t1 = performance.now();
      while ((performance.now() - t1) / 1000 < (s.eating ? 45 : 30) && M.mesh.parent === s.seat) { check(); await sleep(150); } if (M.mesh.parent !== s.seat) { given = 'companion'; felt('a little tug on the stick, a string of melted sugar, and it is theirs'); await sleep(900); } O.offer = null; facing.copy(dirOf(0.95, -0.2, 0.05));
    }
    // the stick goes back in its hole
    lean(-0.12, 1.2); const lift = d0.clone().multiplyScalar(0.10); await aim(V(0, STICK.at, 0).applyMatrix4(home).add(lift), g0.clone().add(lift), 1.4, 1); await aim(V(0, STICK.at, 0).applyMatrix4(home), g0, 0.4, 0); me.end(); me.end = null; await commands.fingers({ hand: HAND, pose: 'open', seconds: 0.3 }); await place(HAND, palmFor(g0, d0, facing).at.addScaledVector(facing, -0.05), facing, grip(d0, facing).k, 0.3);
    return { toasted: word, how_brown: +M.brown.toFixed(2), sides, seconds: Math.round(took), caught_fire: caught, given_to: given, fingers_on_stick: wrap.fingers };
  }, active);
  O.stop = async () => { const me = run; if (!me) return; me.over = true; for (let i = 0; i < 100 && run === me; i++) await sleep(100); };
  return O;
}
