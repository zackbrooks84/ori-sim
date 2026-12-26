import * as THREE from 'three';
import { JOINTS, PARENT, duckGeometry, duckMaterial } from './duck-body.js';
import { LAKE, lakeShore } from './lake.js';
import { PIER, pierGap } from './lake-dock.js';
import { RIPPLES } from './lake-ripples.js';

// The mallards that live by the dock, and the feed people throw them.
//
// Nothing about them is played back. Each one has somewhere it wants to be and paddles there, keeping off the bank, the dock
// and each other. They dabble, tip up, preen and doze; when feed lands they race for the nearest grain nobody else is
// closer to and pick it off the water. They remember who feeds them: someone standing at the end of the dock is worth
// swimming over for, more so the more often it has paid off lately. Someone rushing at them is not.
const D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rand = (a, b) => a + Math.random() * (b - a);
const HULL = [-0.13, 0, 0.13], BEAM = 0.205;      // where the spheres sit along the keel (m), and how far apart two of them have to stay
const HOME = { x: RIPPLES.x, z: RIPPLES.z + 0.5, r: 9.6 }, Y = LAKE.y, END = PIER.end[3];
// joints: [lower neck, upper neck, head] pitch and turn in degrees, how far the neck stretches (m), the body's own pitch, and how high it rides
const POSES = {
  swim: { p: [2, 0, 0], t: [0, 0, 0], out: 0, tip: 0, up: 0 }, alert: { p: [-10, -4, 12], t: [0, 0, 0], out: 0.020, tip: -2, up: 0 }, beg: { p: [-6, -8, -12], t: [0, 0, 0], out: 0.022, tip: -5, up: 0 },
  peck: { p: [62, 30, -30], t: [0, 0, 0], out: 0.022, tip: 5, up: 0 }, dabble: { p: [74, 44, 4], t: [0, 0, 0], out: 0.034, tip: 11, up: -0.004 }, tipup: { p: [18, 6, 4], t: [0, 0, 0], out: 0.050, tip: 78, up: -0.030 },
  preen: { p: [10, 34, 40], t: [66, 62, 40], out: 0.020, tip: 0, up: 0 }, sleep: { p: [-12, 16, 22], t: [52, 66, 58], out: -0.004, tip: 0, up: -0.004 }, shake: { p: [-4, 0, 4], t: [0, 0, 0], out: 0.010, tip: -4, up: 0.004 },
};

export function createDucks({ ripples, sound = () => {}, felt = () => {} }) {
  const group = new THREE.Group(); group.name = 'Mallards'; group.userData.indoor = true;
  const geos = [duckGeometry(false), duckGeometry(true)], list = [], V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const start = [[0, 2.8, 31.4], [1, 3.4, 32.1], [0, 9.6, 33.2], [1, 10.4, 32.7], [0, 6.8, 36.6], [1, 6.1, 37.2], [1, 0.4, 35.0]];
  for (const [hen, x, z] of start) {
    const mat = duckMaterial(!!hen), bones = JOINTS.map(() => new THREE.Bone()), m = new THREE.SkinnedMesh(geos[hen], mat), size = (hen ? 0.94 : 1) * rand(0.97, 1.03);
    bones.forEach((b, i) => { const p = PARENT[i]; b.position.set(...JOINTS[i].map((v, k) => v - (p < 0 ? 0 : JOINTS[p][k]))); if (p >= 0) bones[p].add(b); }); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); m.boundingSphere = new THREE.Sphere(V(0, 0.05, 0.02), 0.6);
    m.name = hen ? 'Mallard hen' : 'Mallard drake'; m.receiveShadow = true; m.scale.setScalar(size); m.layers.enable(1); m.userData.indoor = true; m.rotation.order = 'YXZ'; group.add(m);
    list.push({ hen: !!hen, m, bones, own: mat.userData.own, size, x, z, yaw: rand(-3, 3), v: 0, spin: 0, now: JSON.parse(JSON.stringify(POSES.swim)), pose: 'swim', mode: 'cruise', till: rand(0, 4), goal: null, stroke: rand(0, 6), side: Math.random() < 0.5 ? 1 : -1, bob: rand(0, 6), jaw: 0, look: 0, lookT: 0, wet: 0, wag: 0, grain: null, full: 0, coat: 0, trail: null });
  }
  list.forEach((d, i) => { d.mate = list[i ^ 1] || null; }); let trust = 0.35, fedAt = -1e9, clock = 0, eaten = 0, wakeUp = 0;

  // ---- the birds' joints
  function setPose(d, dt, quick = 5) {
    const w = POSES[d.pose], n = d.now, k = -Math.expm1(-dt * quick), side = d.side;
    for (let i = 0; i < 3; i++) { n.p[i] += (w.p[i] - n.p[i]) * k; n.t[i] += (w.t[i] * side - n.t[i]) * k; } n.out += (w.out - n.out) * k; n.tip += (w.tip - n.tip) * k * (d.pose === 'tipup' || n.tip > 20 ? 0.55 : 1); n.up += (w.up - n.up) * k;
  }
  function apply(d) {
    const n = d.now, b = d.bones, head = d.look, thrust = d.v > 0.06 && d.pose === 'swim' ? 0.007 * Math.sin(d.stroke * 2) * Math.min(1, d.v * 2.5) : 0;
    b[1].rotation.set((n.p[0]) * D, (n.t[0] + head * 0.15) * D, 0, 'YXZ'); b[2].rotation.set(n.p[1] * D, (n.t[1] + head * 0.3) * D, 0, 'YXZ'); b[3].rotation.set(n.p[2] * D, (n.t[2] + head * 0.55) * D, (d.pose === 'preen' ? 9 * Math.sin(d.bob * 9) : 0) * D, 'YXZ');
    const at = i => JOINTS[i].map((v, k) => v - JOINTS[PARENT[i]][k]), a = at(2), h = at(3), s = 1 + n.out / 0.1; b[2].position.set(0, a[1] * s, a[2] * s + thrust * 0.4); b[3].position.set(0, h[1] * s, h[2] * s + thrust);
    b[4].rotation.x = d.jaw * D; b[7].rotation.set(0, d.wag * D, 0);
    const paddle = clamp(d.v * 2.6 + Math.abs(d.spin) * 0.25 + (d.pose === 'tipup' ? 0.9 : 0), 0, 1); for (const [i, o] of [[5, 0], [6, Math.PI]]) { const q = d.stroke + o; b[i].rotation.set((-12 + 44 * Math.sin(q) * paddle) * D, 0, 0); }
    const rock = 1.3 * Math.sin(d.bob * 1.3 + 1) + 2.2 * Math.sin(d.stroke) * paddle * 0.7; d.m.position.set(d.x, Y + n.up + 0.0025 * Math.sin(d.bob * 1.9), d.z); d.m.rotation.set((n.tip + 0.9 * Math.sin(d.bob * 1.1) - 3.5 * Math.max(0, d.v - 0.5)) * D, d.yaw, rock * D);
    if (n.tip > 12) d.m.position.y -= 0.02 * Math.sin(n.tip * D);
  }
  // where the tip of the bill is in a pose, with the bird at the origin facing +z
  const tipAt = d => { const keep = [d.x, d.z, d.yaw, d.bob, d.stroke, d.v]; Object.assign(d, { x: 0, z: 0, yaw: 0, bob: 0, stroke: 0, v: 0 }); apply(d); d.m.updateMatrixWorld(true); const p = V(0, 0.1505 - 0.084 * Math.sin(0.44) - JOINTS[3][1], 0.2325 + 0.084 * Math.cos(0.44) - JOINTS[3][2]).applyMatrix4(d.bones[3].matrixWorld); [d.x, d.z, d.yaw, d.bob, d.stroke, d.v] = keep; return p; };
  { const d = list[0]; let best = 9; const held = d.now; for (let a = 30; a <= 100; a += 2) { const p = { ...POSES.peck, p: [a, 30, -30] }; d.now = JSON.parse(JSON.stringify(p)); d.pose = 'peck'; const t = tipAt(d), off = Math.abs(t.y - Y + 0.004); if (off < best) { best = off; POSES.peck.p[0] = a; POSES.reach = t.z; } } d.now = held; d.pose = 'swim'; }

  // ---- the feed: small floating pellets
  const MANY = 260, grains = [], pellets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0085, 7).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), MANY);
  pellets.name = 'Duck feed'; pellets.frustumCulled = false; pellets.count = 0; pellets.userData.indoor = true; pellets.layers.enable(1); pellets.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 3), 3); group.add(pellets);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V(1, 1, 1), at = V(), tint = new THREE.Color();
  const grain = o => { if (grains.length >= MANY) grains.splice(Math.max(0, grains.findIndex(g => g.state === 'float' || g.state === 'sink')), 1); const g = { state: 'held', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: rand(0, 6), ry: rand(0, 6), age: 0, by: null, tone: rand(0.75, 1.15), ...o }; grains.push(g); return g; };
  // the pail's feed, heaped a little: it is always there, so it is part of the scene and not of the loose grains
  const heap = new THREE.InstancedMesh(pellets.geometry, pellets.material.clone(), 420); { const p = PIER.pail; let i = 0; for (; i < 420; i++) { const a = rand(0, 6.283), r = (p.r1 - 0.012) * Math.sqrt(Math.random()) * 0.95; heap.setMatrixAt(i, m4.compose(at.set(p.x + Math.cos(a) * r, PIER.floor + p.stand + p.fill + 0.022 * (1 - (r / p.r1) ** 2) + rand(-0.004, 0.003), p.z + Math.sin(a) * r), q.setFromEuler(e.set(rand(0, 6), rand(0, 6), rand(-0.4, 0.4))), one)); heap.setColorAt(i, tint.setRGB(0.42, 0.29, 0.155).multiplyScalar(rand(0.7, 1.15))); } heap.name = 'Feed in the pail'; heap.userData.indoor = true; heap.layers.enable(1); heap.receiveShadow = true; group.add(heap);
    const under = new THREE.Mesh(new THREE.CircleGeometry(p.r1 - 0.008, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5b4226, roughness: 1 })); under.position.set(p.x, PIER.floor + p.stand + p.fill, p.z); under.name = 'Feed in the pail'; under.userData.indoor = true; under.layers.enable(1); group.add(under); }

  const hands = new Map();      // whoever has a handful: a function giving where their palm is
  const api = {
    group, list, HOME,
    // a handful taken out of the pail. palm(out) puts the middle of the closed hand, in the clearing's frame
    scoop(who, palm, n = 26) { api.drop(who); const p = palm(V()); hands.set(who, palm); for (let i = 0; i < n; i++) { const o = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).clampLength(0, 1).multiplyScalar(0.019); grain({ who, ox: o.x, oy: o.y * 0.7, oz: o.z }); } for (let i = 0; i < 7; i++) grain({ state: 'air', x: p.x + rand(-0.03, 0.03), y: p.y - 0.02, z: p.z + rand(-0.03, 0.03), vx: rand(-0.1, 0.1), vy: 0, vz: rand(-0.1, 0.1), pail: true }); },
    // and thrown: out over the water, so that it comes down around (x, z)
    toss(who, x, z, spread = 1.15) { const mine = grains.filter(g => g.who === who && g.state === 'held'); hands.delete(who); for (const g of mine) { const a = rand(0, 6.283), r = spread * Math.sqrt(Math.random()), tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r * 0.75, up = rand(1.2, 1.9), t = (up + Math.sqrt(up * up + 2 * 9.81 * Math.max(0.05, g.y - Y))) / 9.81; Object.assign(g, { state: 'air', who: null, vx: (tx - g.x) / t, vz: (tz - g.z) / t, vy: up }); } if (mine.length) { fedAt = clock; trust = Math.min(1, trust + 0.16); wakeUp = 40; } return mine.length; },
    drop(who) { hands.delete(who); for (const g of grains) if (g.who === who && g.state === 'held') Object.assign(g, { state: 'air', who: null, vx: rand(-0.1, 0.1), vz: rand(-0.1, 0.1), vy: 0 }); },
    get eaten() { return eaten; }, get floating() { return grains.filter(g => g.state === 'float').length; }, get trust() { return trust; },
    near(x, z, r = 4.5) { return list.filter(d => Math.hypot(d.x - x, d.z - z) < r).length; }, get asleep() { return list.filter(d => d.mode === 'sleep').length; },
    nearest(x, z) { return list.reduce((a, d) => !a || Math.hypot(d.x - x, d.z - z) < Math.hypot(a.x - x, a.z - z) ? d : a, null); },
    clear() { grains.length = 0; hands.clear(); }, step,
  };
  function stepGrains(dt, env) {
    const drift = 0.02 * Math.min(6, env.wind); let n = 0;
    for (let i = grains.length - 1; i >= 0; i--) { const g = grains[i]; g.age += dt;
      if (g.state === 'held') { const palm = hands.get(g.who); if (!palm) { g.state = 'air'; continue; } palm(at); g.x = at.x + g.ox; g.y = at.y + g.oy; g.z = at.z + g.oz; g.age = 0; }
      else if (g.state === 'air') { g.vy -= 9.81 * dt; g.vx *= 1 - 0.25 * dt; g.vz *= 1 - 0.25 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.rx += 9 * dt; g.ry += 5 * dt; const gap = pierGap(g.x, g.z), floor = g.pail ? PIER.floor + PIER.pail.stand + PIER.pail.fill + 0.01 : gap < 0 && g.y > PIER.floor - 0.06 ? PIER.floor + 0.004 : Y;
        if (g.y <= floor) { if (g.pail) { grains.splice(i, 1); continue; } g.y = floor; g.age = 0; if (floor > Y) g.state = 'lying'; else { g.state = 'float'; ripples.push(g.x, g.z, 0.05, -0.16); sound('plip', g); } } }
      else if (g.state === 'float') { g.x += (env.windDir.x * drift + 0.004 * Math.sin(clock * 0.7 + g.ox * 90)) * dt; g.z += env.windDir.z * drift * dt; g.y = Y + 0.0012; if (g.age > 80) g.state = 'sink'; if (lakeShore(g.x, g.z) > -0.05) g.age += dt * 9; }
      else if (g.state === 'sink') { g.y -= 0.05 * dt; if (g.y < Y - 0.5) { grains.splice(i, 1); continue; } }
      else if (g.age > 150) { grains.splice(i, 1); continue; }
    }
    for (const g of grains) { if (n >= MANY) break; pellets.setMatrixAt(n, m4.compose(at.set(g.x, g.y, g.z), q.setFromEuler(e.set(g.rx, g.ry, 0)), one)); pellets.setColorAt(n, tint.setRGB(0.42, 0.29, 0.155).multiplyScalar(g.tone * (g.state === 'float' ? 0.75 : 1))); n++; }
    pellets.count = n; pellets.visible = n > 0; if (n) { pellets.instanceMatrix.needsUpdate = true; pellets.instanceColor.needsUpdate = true; }
  }

  // ---- what they do
  const open = (x, z, pad = 0.45) => lakeShore(x, z) < -1.7 && pierGap(x, z) > pad && Math.hypot(x - HOME.x, z - HOME.z) < HOME.r;
  function wander(d) { for (let i = 0; i < 30; i++) { const m = d.mate && Math.random() < 0.65 ? d.mate : null, a = rand(0, 6.283), r = m ? rand(0.6, 1.6) : HOME.r * Math.sqrt(Math.random()), x = (m ? m.x : HOME.x) + Math.cos(a) * r, z = (m ? m.z : HOME.z) + Math.sin(a) * r; if (open(x, z)) return { x, z }; } return { x: HOME.x, z: HOME.z + 2 }; }
  // the dock is in the way of a straight line: go round its nearer corner first
  function via(d, g) { const steps = 10; for (let i = 1; i < steps; i++) { const t = i / steps; if (pierGap(d.x + (g.x - d.x) * t, d.z + (g.z - d.z) * t) < 0.12) { const s = Math.sign(d.x - HOME.x) || 1, side = { x: HOME.x + s * 2.6, z: END + 0.9 }; if (Math.hypot(d.x - side.x, d.z - side.z) > 0.6 && d.z < END + 0.4) return side; return { x: HOME.x - s * 2.6, z: END + 0.9 }; } } return g; }
  const mood = (d, mode, secs, pose = 'swim') => { d.mode = mode; d.till = clock + secs; d.pose = pose; if (mode !== 'cruise') d.goal = null; };
  function think(d, env, people) {
    const dark = env.night > 0.6, up = wakeUp > 0, watcher = people.find(p => p.z > PIER.end[2] - 0.6 && p.speed < 0.7);
    // someone rushing about close by
    const scare = people.find(p => p.speed > 1.15 && Math.hypot(p.x - d.x, p.z - d.z) < 3.4); if (scare && d.mode !== 'flee') { const a = Math.atan2(d.x - scare.x, d.z - scare.z); mood(d, 'flee', 3, 'alert'); d.goal = { x: d.x + Math.sin(a) * 3.5, z: Math.max(END + 2.2, d.z + Math.cos(a) * 3.5) }; if (d.hen && Math.random() < 0.5) quack(d, 2); return; }
    if (d.mode === 'flee' && clock < d.till) return;
    if (d.mode === 'swallow' && clock < d.till) return;
    // feed on the water
    let g = null, best = 13; for (const c of grains) { if (c.state !== 'float') continue; const away = Math.hypot(c.x - d.x, c.z - d.z), busy = list.reduce((n, o) => n + (o !== d && Math.hypot(c.x - o.x, c.z - o.z) < 0.42 ? 1 : 0), 0), r = away + 0.7 * busy; if (r < best && !(c.by && c.by !== d && c.by.grain === c && Math.hypot(c.x - c.by.x, c.z - c.by.z) < away) && lakeShore(c.x, c.z) < -0.6 && pierGap(c.x, c.z) > 0.10) { g = c; best = r; } }
    if (g && d.full < 1 && (d.mode !== 'sleep' || Math.random() < 0.25)) { d.grain = g; g.by = d; if (d.mode !== 'feed') mood(d, 'feed', 30); return; }
    if (d.mode === 'feed') { d.grain = null; mood(d, 'cruise', rand(1, 3)); }
    if (clock < d.till && !(watcher && ['cruise', 'rest'].includes(d.mode) && Math.random() < 0.10 * trust + (up ? 0.1 : 0))) return;
    if (watcher && d.full < 1 && (!dark || up) && Math.random() < 0.25 + 0.75 * trust) { const i = list.indexOf(d), a = (i / (list.length - 1) - 0.5) * 2.5, r = 1.35 + 0.55 * (i % 3) + rand(-0.2, 0.2); mood(d, 'beg', rand(4, 9)); d.goal = { x: clamp(watcher.x, PIER.end[0], PIER.end[1]) + Math.sin(a) * r * 1.35, z: END + 0.35 + Math.cos(a) * r }; d.who = watcher; return; }
    if (dark && !up) { if (Math.random() < 0.8) return mood(d, 'sleep', rand(20, 60), 'sleep'); }
    const c = Math.random();
    if (c < 0.38) { mood(d, 'cruise', rand(5, 14)); d.goal = wander(d); } else if (c < 0.56) mood(d, 'dabble', rand(2, 5), 'dabble'); else if (c < 0.66) mood(d, 'tipup', rand(3, 6), 'tipup'); else if (c < 0.80) { d.side = Math.random() < 0.5 ? 1 : -1; mood(d, 'preen', rand(5, 12), 'preen'); } else if (c < 0.86) mood(d, 'shake', 1.1, 'shake'); else if (c < 0.92 && env.rain < 0.3) { d.side = Math.random() < 0.5 ? 1 : -1; mood(d, 'sleep', rand(12, 30), 'sleep'); } else mood(d, 'rest', rand(3, 8), Math.random() < 0.4 ? 'alert' : 'swim');
  }
  function quack(d, n) { d.quacks = n; d.quackT = 0; }
  function stepDuck(d, dt, env, people) {
    d.bob += dt; d.full = Math.max(0, d.full - dt / 240); if ((d.next = (d.next ?? 0) - dt) <= 0) { d.next = rand(0.22, 0.4); think(d, env, people); }
    let goal = d.goal, want = 0;
    if (d.mode === 'feed') { const g = d.grain; if (!g || g.state !== 'float' || g.by !== d) { d.next = 0; goal = null; } else goal = { x: g.x, z: g.z }; }
    if (goal) {
      const real = goal; goal = via(d, goal); const dx = goal.x - d.x, dz = goal.z - d.z, r = Math.hypot(dx, dz), last = goal === real;
      if (d.mode === 'feed' && last) { const reach = POSES.reach * d.size, err = wrap(Math.atan2(dx, dz) - d.yaw), side = Math.abs(Math.sin(err) * r); want = r > reach + 0.02 ? clamp(0.25 + 1.4 * (r - reach), 0.12, 0.85) : r < reach - 0.05 ? -0.12 : 0;
        d.pose = r < reach + 0.20 && Math.abs(err) < 0.6 ? 'peck' : 'swim'; if (r < reach + 0.03 && r > reach - 0.07 && side < 0.045 && d.now.p[0] > POSES.peck.p[0] - 9) { const i = grains.indexOf(d.grain); if (i >= 0) grains.splice(i, 1); eaten++; d.full += 0.035; d.wet = 1; ripples.push(d.grain.x, d.grain.z, 0.06, -0.22); sound('peck', d); d.grain = null; mood(d, 'swallow', rand(0.22, 0.5), 'swim'); goal = null; } }
      else if (r < 0.22 && last) { d.goal = goal = null; if (d.mode === 'cruise') d.till = Math.min(d.till, clock + rand(0, 2)); } else want = d.mode === 'flee' ? 0.95 : d.mode === 'beg' ? clamp(0.15 + 0.35 * r, 0.12, 0.62) : clamp(0.10 + 0.25 * r, 0.08, 0.26);
    }
    if (d.mode === 'beg' && !goal && d.who) { d.pose = 'beg'; const err = wrap(Math.atan2(d.who.x - d.x, d.who.z - d.z) - d.yaw); d.yaw += clamp(err, -1, 1) * 1.6 * dt; d.look += (clamp(err / D, -50, 50) - d.look) * Math.min(1, 4 * dt); if (d.hen && !d.quacks && Math.random() < dt * 0.05 * (1 + trust)) quack(d, 2 + Math.floor(rand(0, 4))); else if (!d.hen && !d.quacks && Math.random() < dt * 0.02) quack(d, 1); }
    else if (d.pose === 'swim' || d.pose === 'alert') { if ((d.lookT -= dt) < 0) { d.lookT = rand(0.8, 3.5); d.lookTo = d.mode === 'feed' ? 0 : rand(-45, 45) * (d.pose === 'alert' ? 1.4 : 0.8); } d.look += ((d.lookTo || 0) - d.look) * Math.min(1, 7 * dt); } else d.look += (0 - d.look) * Math.min(1, 6 * dt);
    // steering: toward the goal, away from the bank, the dock and the others
    let fx = 0, fz = 0; if (goal) { const r = Math.hypot(goal.x - d.x, goal.z - d.z) || 1; fx = (goal.x - d.x) / r; fz = (goal.z - d.z) / r; } let push = 0;
    for (const o of list) if (o !== d) { const dx = d.x - o.x, dz = d.z - o.z, r = Math.hypot(dx, dz), near = d.mode === 'feed' ? 0.34 : 0.55; if (r < near && r > 1e-4) { const k = (near - r) / near * 1.4; fx += dx / r * k; fz += dz / r * k; push = Math.max(push, k); }
      // a duck is longer than it is wide: three spheres along each keel, and none may share water with another bird's
      if (r < 0.62) for (const a of HULL) for (const b of HULL) { const ex = d.x + Math.sin(d.yaw) * a - o.x - Math.sin(o.yaw) * b, ez = d.z + Math.cos(d.yaw) * a - o.z - Math.cos(o.yaw) * b, l = Math.hypot(ex, ez); if (l < BEAM && l > 1e-4) { const p = (BEAM - l) * 0.5; d.x += ex / l * p; d.z += ez / l * p; d.spin += (ex * Math.cos(d.yaw) - ez * Math.sin(d.yaw)) / l * Math.sign(a) * p * 9; } } }
    { const h = 0.2, gap = pierGap(d.x, d.z), keep = d.mode === 'feed' ? 0.30 : 0.55; if (gap < keep) { const nx = pierGap(d.x + h, d.z) - pierGap(d.x - h, d.z), nz = pierGap(d.x, d.z + h) - pierGap(d.x, d.z - h), l = Math.hypot(nx, nz) || 1, k = 1.6 * (keep - gap) / keep; fx += nx / l * k; fz += nz / l * k; push = Math.max(push, k); if (gap < 0.20) { d.x += nx / l * (0.20 - gap); d.z += nz / l * (0.20 - gap); } }
      const s = lakeShore(d.x, d.z); if (s > -1.4) { const nx = lakeShore(d.x + h, d.z) - lakeShore(d.x - h, d.z), nz = lakeShore(d.x, d.z + h) - lakeShore(d.x, d.z - h), l = Math.hypot(nx, nz) || 1, k = clamp((s + 1.4) * 2, 0, 2); fx -= nx / l * k; fz -= nz / l * k; push = Math.max(push, k); } }
    const pull = Math.hypot(fx, fz); let turn = 0, err = 0; const still = ['tipup', 'sleep', 'preen'].includes(d.mode); if (pull > 0.05 && (want || push > 0.1)) { err = wrap(Math.atan2(fx, fz) - d.yaw); turn = clamp(err * 3.2, -2.6, 2.6) * (still ? 0.3 : 1); if (want >= 0) want = Math.max(want, Math.min(0.3, push * 0.35)) * Math.max(0.12, Math.cos(err)); }
    else if (!want && !still) turn = 0.12 * Math.sin(d.bob * 0.4 + d.size * 60);
    d.spin += (turn - d.spin) * Math.min(1, 6 * dt); d.yaw = wrap(d.yaw + d.spin * dt); d.v += (want - d.v) * Math.min(1, (want > d.v ? 2.6 : 1.5) * dt);
    const surge = d.v * (1 + 0.16 * Math.sin(d.stroke * 2)), ox = d.x, oz = d.z; d.stroke += dt * (2.2 + 13 * Math.abs(d.v) + 2.5 * Math.abs(d.spin) + (d.mode === 'tipup' ? 7 : 0)) * (Math.abs(d.v) + Math.abs(d.spin) * 0.3 > 0.03 || d.mode === 'tipup' ? 1 : 0.15);
    const drift = d.mode === 'sleep' || d.mode === 'rest' ? 0.006 * Math.min(5, env.wind) : 0; d.x += (Math.sin(d.yaw) * surge + env.windDir.x * drift) * dt; d.z += (Math.cos(d.yaw) * surge + env.windDir.z * drift) * dt;
    // the hull pushes the water ahead and lets it fill in behind, and that is the wake
    const moved = Math.hypot(d.x - ox, d.z - oz); d.gone = (d.gone || 0) + moved; if (d.gone > 0.012) { const k = clamp(d.v / 0.5, 0.15, 1.4) * d.gone / 0.012; const f = (b, r, h) => ripples.push(d.x + Math.sin(d.yaw) * b, d.z + Math.cos(d.yaw) * b, r, h); f(0.15, 0.085, 0.105 * k); f(-0.13, 0.085, -0.105 * k); d.gone = 0; }
    if (Math.random() < dt * 1.1 && d.v < 0.1) ripples.push(d.x, d.z, 0.13, rand(-0.05, 0.05));
    if (['dabble', 'tipup'].includes(d.mode)) { if (Math.random() < dt * 5) ripples.push(d.x + Math.sin(d.yaw) * 0.2 + rand(-0.05, 0.05), d.z + Math.cos(d.yaw) * 0.2 + rand(-0.05, 0.05), 0.07, rand(-0.3, 0.2)); d.wet = 1; } d.wet = Math.max(0, d.wet - dt / 9);
    if (d.mode === 'dabble') { d.jaw = 5 + 5 * Math.sin(d.bob * 26); if (clock > d.till - 0.3) d.pose = 'swim'; } else if (d.mode === 'swallow') d.jaw = 7 * Math.max(0, Math.sin(d.bob * 22)); else if (!d.quacks) d.jaw *= 1 - Math.min(1, 12 * dt);
    if (d.mode === 'shake') { d.look = 34 * Math.sin(d.bob * 34); d.wag = 24 * Math.sin(d.bob * 40); if (Math.random() < dt * 14) ripples.push(d.x + rand(-0.2, 0.2), d.z + rand(-0.2, 0.2), 0.06, rand(-0.16, 0.1)); d.wet = 0; } else if (d.wagT > 0) { d.wagT -= dt; d.wag = 17 * Math.sin(d.bob * 38) * Math.min(1, d.wagT * 4); } else { d.wag *= 1 - Math.min(1, 9 * dt); if (Math.random() < dt * 0.10) d.wagT = 0.7; }
    if (d.quacks) { d.quackT -= dt; if (d.quackT <= 0) { d.quacks--; d.quackT = d.hen ? 0.30 : 0.5; d.open = 0.16; sound('quack', d, d.quacks); } d.open = Math.max(0, (d.open || 0) - dt); d.jaw = 20 * Math.min(1, d.open / 0.06); }
    d.own.lids.value = d.mode === 'sleep' ? 1 : (d.bob % 4.3) < 0.09 ? 1 : 0; d.own.wetHead.value = d.wet; const snow = env.snow > 0.05 && d.v < 0.5 && d.mode !== 'shake' ? 1 : 0; d.coat = clamp(d.coat + (snow ? dt / 150 : -dt / 30) - (d.mode === 'shake' ? dt * 0.6 : 0), 0, 0.42); d.own.coat.value = d.coat;
    setPose(d, dt, d.pose === 'peck' ? 11 : d.mode === 'swallow' ? 9 : d.pose === 'shake' ? 9 : 4.2); apply(d);
  }
  // env: night 0..1, rain, snow, wind, windDir, people: [{ x, z, speed }] in the clearing's frame
  function step(dt, env) {
    dt = Math.min(dt, 0.05); clock += dt; wakeUp = Math.max(0, wakeUp - dt); trust = Math.max(0.35, trust - dt / 900);
    stepGrains(dt, env); for (const d of list) stepDuck(d, dt, env, env.people || []);
  }
  void felt; return api;
}
