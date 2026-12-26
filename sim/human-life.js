// How the companions move between one pose and the next, and what a body does while it is only standing there.
//
// Joints speed up and slow down the way muscles move them, instead of setting off at full speed. A loose hand trails behind a
// swinging arm, and as the wrist bends back the fingers curl, because the tendons that close them run over it (one finger after
// the other, the little finger last). Standing, they shift their weight from one leg to the other now and then: the hips go over
// the foot that carries them, the other side drops, that knee gives, and both feet stay where they are. The head looks at one
// thing for a while and then at another.
//
// None of this touches a hand or a head that is busy: a task, an armrest or a held cup has them exactly where it put them.
const RAD = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const PACE = { hea: 9, jaw: 16, wr: 11 };                     // how quickly a joint follows (the rest 13)
const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'];

export function createLife({ JOINTS, now, want, gait, hip, neutral, female }) {
  const speed = {}, last = {}; for (const j of ['root', ...JOINTS]) { speed[j] = [0, 0, 0, 0]; last[j] = [NaN, NaN, NaN, NaN]; }
  const ROOTS = ['y', 'rx', 'ry', 'rz'], pace = Object.fromEntries(JOINTS.map(j => [j, PACE[j.slice(0, 3)] ?? PACE[j.slice(0, 2)] ?? 13]));
  // one joint angle on its way to where it should be: no jump in speed, no overshoot
  function toward(at, to, v, w, dt) { const d = at - to, e = Math.exp(-w * dt), k = (v + w * d) * dt; return [to + (d + k) * e, (v - w * k) * e]; }
  function ease(dt) {
    dt = Math.min(dt, 0.1);
    ROOTS.forEach((k, i) => { if (now.root[k] !== last.root[i]) speed.root[i] = 0; [now.root[k], speed.root[i]] = toward(now.root[k], want.root[k], speed.root[i], 13, dt); last.root[i] = now.root[k]; });
    for (const j of JOINTS) for (let i = 0; i < 3; i++) { if (now[j][i] !== last[j][i]) speed[j][i] = 0;   // something else has set it
      [now[j][i], speed[j][i]] = toward(now[j][i], want[j][i], speed[j][i], pace[j], dt); last[j][i] = now[j][i]; }
  }

  // ---- loose hands ----
  const HAND = () => ({ loose: 0, bend: 0, v: 0, side: 0, sv: 0, was: null, curl: Object.fromEntries(DIGITS.map(d => [d, 0])), idle: Object.fromEntries(DIGITS.map(d => [d, 0])), goal: Object.fromEntries(DIGITS.map(d => [d, 0])), next: 2 + 5 * Math.random() });
  const hands = { L: HAND(), R: HAND() };
  function loosen(dt, free) {
    for (const t of ['L', 'R']) {
      const h = hands[t], sh = now['sh' + t], el = now['el' + t], wr = now['wr' + t], swing = sh[0] + el[0], out = sh[2]; h.loose += ((free(t) ? 1 : 0) - h.loose) * (1 - Math.exp(-dt * 6));
      const vs = h.was ? clamp((swing - h.was[0]) / dt, -400, 400) : 0, vo = h.was ? clamp((out - h.was[1]) / dt, -400, 400) : 0; h.was = [swing, out];
      // the hand hangs from the wrist like a short pendulum, held a little by the forearm
      const n = Math.max(1, Math.ceil(dt * 120)), s = dt / n; for (let k = 0; k < n; k++) { h.v += (150 * (clamp(-0.075 * vs, -18, 18) - h.bend) - 15 * h.v) * s; h.bend += h.v * s; h.sv += (150 * (clamp(-0.04 * vo, -8, 8) - h.side) - 15 * h.sv) * s; h.side += h.sv * s; }
      // now and then the fingers settle a little differently
      if ((h.next -= dt) < 0) { h.next = 4 + 9 * Math.random(); const all = 7 * (Math.random() - 0.5); for (const d of DIGITS) h.goal[d] = all + 5 * (Math.random() - 0.5); }
      const back = -(wr[0] + h.bend * h.loose);
      DIGITS.forEach((d, i) => { h.idle[d] += (h.goal[d] - h.idle[d]) * (1 - Math.exp(-dt * (2.6 - 0.3 * i))); const to = clamp(0.55 * back, -10, 16) + h.idle[d]; h.curl[d] += (to - h.curl[d]) * (1 - Math.exp(-dt * (15 - 2 * (i % 4)))); });
    }
  }
  const extra = t => hands[t].loose < 1e-3 ? null : hands[t];

  // ---- standing ----
  const stand = { on: false, s: 0, v: 0, to: 0, next: 3 + 4 * Math.random(), x: 0 }, HIPS = female ? { x: 0.024, list: 3.6, yaw: 2.6 } : { x: 0.024, list: 2.5, yaw: 2.2 };
  function shift(dt, allowed) {
    if ((stand.next -= dt) < 0) { stand.next = 7 + 10 * Math.random(); const r = Math.random(); stand.to = r < 0.22 ? 0 : (stand.to > 0 || (stand.to === 0 && r < 0.6) ? -1 : 1) * (0.55 + 0.45 * Math.random()); }
    [stand.s, stand.v] = toward(stand.s, allowed ? stand.to : 0, stand.v, allowed ? 2.6 : 9, dt);
    if (Math.abs(stand.s) < 1e-3 && !(allowed && stand.to)) { stand.s = stand.v = 0; if (stand.on) { stand.on = false; stand.x = 0; for (const j of ['hpL', 'knL', 'anL', 'hpR', 'knR', 'anR', 'chest']) want[j] = [0, 0, 0].map((_, i) => (neutral[j.slice(0, 2)] || [])[i] || 0); Object.assign(want.root, { y: hip, rx: 0, ry: 0, rz: 0 }); } return; }
    const s = stand.s; stand.on = true; stand.x = HIPS.x * s;
    gait.stand(stand.x, HIPS.yaw * s, -HIPS.list * s, Math.min(1, Math.abs(s) * 3));
    want.chest = [0.8 * Math.abs(s), -HIPS.yaw * 0.7 * s, HIPS.list * 0.95 * s];
    for (const [t, m] of [['L', 1], ['R', -1]]) { const N = neutral; want['sh' + t] = [N.sh[0] + 1.6 * m * s, N.sh[1] - 2 * m * s, N.sh[2] + (m * s > 0 ? 1.2 : 0) * Math.abs(s)]; want['el' + t] = [N.el[0] - 3 * m * s, N.el[1], 0]; }
  }
  // setting off: the walk takes the hips from where they are
  function leave() { const c = stand.on ? { x: stand.x, ry: now.root.ry, rz: now.root.rz } : null; Object.assign(stand, { on: false, s: 0, v: 0, to: 0, x: 0, next: 3 + 5 * Math.random() }); return c; }

  // ---- glancing about ----
  const look = { yaw: 0, pitch: 0, next: 1 };
  function glance(dt) { if ((look.next -= dt) < 0) { look.next = 1.8 + 4.5 * Math.random(); const home = Math.random() < 0.4; look.yaw = home ? 0 : 2.2 * (Math.random() - 0.5); look.pitch = home ? 0 : 2 * (Math.random() - 0.5); } return look; }
  return { ease, loosen, extra, shift, leave, glance, stand, hands };
}
