// Feeding the ducks from the end of the dock: a hand goes down into the pail, closes on a handful, and swings it out over the water.
// The companions stand on one side of the pail and Ori on the other, so both can feed them at once.
import { PIER } from './lake-dock.js';

const P = PIER.pail, RIM = PIER.floor + P.stand + P.h, FEED = PIER.floor + P.stand + P.fill, OUT = PIER.end[3];
const fist = { mcp: 46, pip: 54, dip: 26 }, landing = x => ({ x: x + (Math.random() - 0.5) * 1.6, z: OUT + 1.5 + Math.random() * 0.9 });

// for the companions (see companion-kitchen.js for what k can do). world(x, z, y) turns a spot in the clearing's frame into a world one
export function duckFeedingTask({ THREE, ducks, world }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const H = 'L', sg = 1;      // the pail is on their left
  const shape = (k, c, th) => { const o = {}; for (const f of k.FINGERS) o[f] = { ...c, cup: 0, spread: 0 }; o.thumb = th; return o; };
  // the elbow stays out from the ribs, and neither the upper arm nor the forearm is rolled further than is comfortable
  const past = (v, lo, hi) => 0.004 * (v < lo ? v - lo : v > hi ? v - hi : 0), easy = k => { const sh = k.T.A.now['sh' + H], el = k.T.A.now['el' + H]; return [past(sh[2], 7, 60), past(sh[1], -28, 34), past(el[1], -48, 48), past(el[0], -88, 0), past(k.T.A.now['wr' + H][0], -40, 48)]; };
  function hand(k, at, facing, along, wn = 0.07, wf = 0.05) { const h = k.handLocal(H), a = V(), b = V(), c = V(), n = facing.clone().normalize(), f = along.clone().addScaledVector(n, -along.dot(n)).normalize();
    return () => { const m = k.wrist(H).matrixWorld; a.copy(h.p).applyMatrix4(m); b.copy(h.n).transformDirection(m); c.copy(h.f).transformDirection(m); return [a.x - at.x, a.y - at.y, a.z - at.z, wn * (b.x - n.x), wn * (b.y - n.y), wn * (b.z - n.z), wf * (c.x - f.x), wf * (c.y - f.y), wf * (c.z - f.z), ...easy(k)]; }; }
  const palmOf = (k, out) => { const h = k.handLocal(H), w = k.wrist(H); w.updateWorldMatrix(true, false); const o = world(0, 0, 0); return out.copy(h.p).addScaledVector(h.n, 0.026).addScaledVector(h.f, 0.022).applyMatrix4(w.matrixWorld).sub(o); };
  function* feed(k) {
    const T = k.T, D = ducks(); if (!D) throw Error('no ducks here'); const spot = world(PIER.companion[0], PIER.companion[1], 0), pail = world(P.x, P.z, 0), many = T.opt.handfuls ?? 3;
    yield* k.faceTo(spot, 0);
    const ahead = k.ahead(), left = k.toLeft(), down = V(0, -1, 0), up = V(0, 1, 0), body = left.clone().multiplyScalar(-sg), at = (x, y, z) => V(x, y, z);
    const open = shape(k, { mcp: 6, pip: 16, dip: 8 }, { opposition: 30, abduction: 30, flexion: -8, thumbMcp: 0, ip: 6 }), shut = shape(k, fist, { opposition: 44, abduction: 26, flexion: 14, thumbMcp: 18, ip: 24 }), cup = shape(k, { mcp: 34, pip: 34, dip: 18 }, { opposition: 34, abduction: 20, flexion: 6, thumbMcp: 8, ip: 14 });
    const watch = () => { const w = k.T.A.worldPos(V()).sub(world(0, 0, 0)), d = D.nearest(w.x, w.z + 1.5); return d ? world(d.x, d.z, 0.0) : world(P.x, OUT + 2.5, 0); };
    let fed = 0; T.D = D;
    for (let i = 0; i < many; i++) {
      const mouth = at(pail.x - 0.015, RIM, pail.z), into = down.clone().addScaledVector(ahead, 0.22); T.eye = mouth.clone();
      let q = k.solve({ [H]: hand(k, mouth.clone().setY(RIM + 0.17), body, into) }, { lean: 7 }); yield k.move({ ...q, head: k.headAt(mouth, q.chest[0], q.chest[1]) }, i ? 0.9 : 1.05, { fingers: { [H]: open } });
      q = k.need(k.solve({ [H]: hand(k, mouth.clone().setY(FEED + 0.055), body, into) }, { lean: 11 }), 0.05); yield k.move({ ...q, head: k.headAt(mouth, q.chest[0], q.chest[1]) }, 0.5); k.sound('scoop');
      yield k.move({}, 0.35, { fingers: { [H]: shut } }); D.scoop('companion', o => palmOf(k, o));
      q = k.solve({ [H]: hand(k, mouth.clone().setY(RIM + 0.19).addScaledVector(ahead, 0.03), body.clone().addScaledVector(up, 0.5), into) }, { lean: 7 }); yield k.move(q, 0.5);
      // drawn back low, then swung forward and up; the fingers open as it comes past
      const see = watch(); T.eye = see; q = k.solve({ [H]: hand(k, k.front(0.20, 0.30 * sg, 1.12), up.clone().addScaledVector(ahead, 0.7), ahead.clone().addScaledVector(up, -0.3), 0.03, 0.03) }, { lean: 4 }); yield k.move({ ...q, head: k.headAt(see, q.chest[0], q.chest[1]) }, 0.6, { fingers: { [H]: cup } });
      q = k.solve({ [H]: hand(k, k.front(0.60, 0.22 * sg, 1.22), up.clone().addScaledVector(ahead, 0.45), ahead.clone().addScaledVector(up, 0.35), 0.03, 0.03) }, { lean: 5 }); let gone = false;
      yield k.move({ ...q, head: k.headAt(see, q.chest[0], q.chest[1]) }, 0.46, { fingers: { [H]: open }, tick: e => { if (e > 0.62 && !gone) { gone = true; const a = landing(PIER.companion[0] + 0.1); fed += D.toss('companion', a.x, a.z); k.sound('toss'); } } }); if (!gone) { const a = landing(PIER.companion[0]); fed += D.toss('companion', a.x, a.z); }
      if (!i) k.felt('the companion throws a handful of feed out over the water, and the ducks come racing for it');
      const hang = {}; for (const j in k.HANG) hang[j + H] = [...k.HANG[j]]; yield k.move({ ...hang, chest: [2, 0, 0], head: k.headAt(see, 2, 0) }, 0.9);
      for (let n = 0, stop = i + 1 < many ? 3 : 6; n < stop; n++) { const w = watch(); T.eye = w; yield k.move({ head: k.headAt(w, T.A.now.chest[0], T.A.now.chest[1]) }, 0.5); yield k.wait(0.9 + 0.5 * Math.random()); }
    }
    yield* k.rest(0.9); return true;
  }
  return { ducks: { stand: true, where: 'feeding the ducks on the dock', run: feed, end(T) { T.D?.drop('companion'); } } };
}

// Ori does it with its own hand commands.
export function createOriDuckFeeding({ THREE, S, commands, ducks, felt, palm, center, there, handsFull }) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sleep = ms => new Promise(r => setTimeout(r, ms)); let run = null;
  const O = { get busy() { return !!run; }, stop: async () => { const me = run; if (!me) return; me.over = true; for (let i = 0; i < 80 && run === me; i++) await sleep(100); } };
  O.feed = async ({ handfuls = 3, active = null } = {}) => {
    if (run) throw Error('I am already feeding the ducks'); const D = ducks(); if (!D) throw Error('the lake is by the cabin'); if (handsFull()) throw Error('my right hand is full: put that down first');
    const me = run = { over: false }, ok = () => !me.over && (!active || active()) && ducks() === D, check = () => { if (!ok()) throw Object.assign(Error('stopped'), { quiet: true }); }, n = Math.round(Math.min(8, Math.max(1, handfuls)));
    const place = (x, y, z, normal, knuckles, seconds) => { const dx = x + center().x - S.pos.x, dz = z + center().z - S.pos.z, s = Math.sin(S.heading), c = Math.cos(S.heading), t = v => ({ forward: v[2] * c + v[0] * s, left: v[0] * c - v[2] * s, up: v[1] }); return commands.place_palm({ hand: 'right', forward_m: dx * s + dz * c, left_m: dx * c - dz * s, up_m: y - S.y, normal: t(normal), knuckles: t(knuckles), follow_body: false, seconds }); };
    const see = async () => { const o = center(), d = D.nearest(S.pos.x - o.x, S.pos.z - o.z + 1.5); if (d) await commands.look({ at_x: d.x + o.x, at_y: -0.05, at_z: d.z + o.z }); }, ate = D.eaten; let thrown = 0, most = 0;
    try {
      await there(ok); check(); const o = center(), away = S.heading; await commands.turn({ degrees: -Math.atan2(Math.sin(away), Math.cos(away)) * 180 / Math.PI }); check();
      for (let i = 0; i < n; i++) {
        await commands.look({ at_x: P.x + o.x, at_y: RIM, at_z: P.z + o.z }); await commands.fingers({ hand: 'right', pose: 'open', seconds: 0.3, wait: false });
        await place(P.x + 0.01, RIM + 0.17, P.z, [1, 0, 0], [0, -1, 0.2], i ? 0.8 : 1.1); check(); await place(P.x + 0.01, FEED + 0.06, P.z, [1, 0, 0], [0, -1, 0.2], 0.55); check();
        await commands.fingers({ hand: 'right', curl: { index: 0.52, middle: 0.55, ring: 0.55, pinky: 0.55, thumb: 0.45 }, seconds: 0.35 }); D.scoop('ori', palm); if (!i) felt('I push my hand down into the pail: dry, light pellets sliding between my fingers, and I close it on a handful');
        await place(P.x + 0.04, RIM + 0.19, P.z + 0.02, [1, 0.4, 0], [0, -1, 0.3], 0.5); check(); await see();
        const x = PIER.ori[0] - 0.24, z = PIER.ori[1]; await place(x, 0.98 + S.y, z + 0.12, [0.1, 1, 0.6], [0, -0.4, 1], 0.6); check();
        const swing = place(x + 0.05, 1.27 + S.y, z + 0.50, [0, 1, 0.2], [0, 0.4, 1], 0.45); await sleep(270); commands.fingers({ hand: 'right', pose: 'open', seconds: 0.15, wait: false }); { const a = landing(PIER.ori[0] - 0.1); thrown += D.toss('ori', a.x, a.z); } await swing; check();
        if (!i) felt('I swing it out over the water and let go, and the feed patters down across the surface');
        place(PIER.ori[0] - 0.06, 0.98 + S.y, z + 0.24, [0.6, -1, 0], [0.6, 0, 1], 0.9).catch(() => {}); const t0 = performance.now(), wait = i + 1 < n ? 5 : 11; let told = i > 0;
        while ((performance.now() - t0) / 1000 < wait) { await sleep(700); check(); await see(); const near = D.near(P.x, OUT + 1.6, 3); most = Math.max(most, near); if (!told && near > 2) { told = true; felt(near + ' ducks come paddling in as fast as they can go, wakes crossing, bills tapping the feed off the water'); } if (i + 1 === n && !D.floating) break; }
      }
      return { handfuls: n, pellets_thrown: thrown, eaten: D.eaten - ate, still_floating: D.floating, ducks_that_came: most, ducks_on_the_lake: D.list.length };
    } catch (e) { if (e.quiet) return { stopped: true, pellets_thrown: thrown }; throw e; }
    finally { D.drop('ori'); try { if (!me.over || ducks()) { await commands.release_joints({ names: ['reach_right', 'right_wrist'], seconds: 0.5 }); await commands.fingers({ hand: 'right', pose: 'relaxed', seconds: 0.4, wait: false }); await commands.look({ auto: true }); } } catch {} if (run === me) run = null; }
  };
  return O;
}
