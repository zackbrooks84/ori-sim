import * as THREE from 'three';
import { SNOW_LIP } from './snow.js';
import { noLightFromBelow } from './roof-light.js';
import { woodSurface } from './cabin-wood.js';

// An eight-sided timber gazebo, about 12 ft across, on the line where the clearing's grass gives way to leaves.
// Its own frame: +z is the open side, y = 0 is the ground. "Apothem" is the distance from the middle to a flat side.
export const GAZEBO = {
  x: 10.43, z: 8.57, yaw: -Math.PI * 3 / 4,      // middle and facing, in the clearing's frame
  floor: 0.16, floorA: 1.90,                      // deck height, and apothem of the deck
  step: { y: 0.08, w: 1.30, d: 0.32 },            // one tread at the open side
  postA: 1.755, post: 0.12, rail: 0.95,           // posts and rails stand on this ring; rail height is above the deck
  beamTop: 2.42, beamH: 0.15,
  eaveA: 2.14, pitch: 7 / 12, cupolaA: 0.36,
  front: 2.85,                                    // where to stand before stepping up
  // three benches, each with its back to a rail. z is measured in from the rail, heights are above the deck.
  bench: { sides: [6, 4, 2], w: 1.28, top: 0.45, back: 0.150, front: 0.585, lean: 0.23, high: 0.86, seat: 0.31 },
};
const G = GAZEBO, T8 = Math.tan(Math.PI / 8), cosY = Math.cos(G.yaw), sinY = Math.sin(G.yaw);
const roofY = a => G.beamTop + 0.06 + (G.postA - a) * G.pitch;   // underside of the roof boards at apothem a

export function gazeboLocal(x, z) { const dx = x - G.x, dz = z - G.z; return [dx * cosY - dz * sinY, dx * sinY + dz * cosY]; }
export function gazeboPoint(lx, lz) { return [G.x + lx * cosY + lz * sinY, G.z - lx * sinY + lz * cosY]; }
const apothem = (lx, lz) => { const a = Math.abs(lx), b = Math.abs(lz); return Math.max(a, b, (a + b) * Math.SQRT1_2); };

export function onGazebo(x, z) { const [a, b] = gazeboLocal(x, z); return apothem(a, b) <= G.floorA; }
export function underGazebo(x, z) { const [a, b] = gazeboLocal(x, z); return apothem(a, b) <= G.eaveA; }
export function clearForGazebo(x, z) { const [a, b] = gazeboLocal(x, z); return apothem(a, b) < G.floorA + 0.07 || Math.abs(a) < G.step.w / 2 + 0.05 && b > 0 && b < G.floorA + G.step.d + 0.05; }
// how high the boards are under a spot: deck, tread, or 0 for open ground
export function gazeboLift(x, z) {
  const [a, b] = gazeboLocal(x, z);
  if (apothem(a, b) <= G.floorA) return G.floor;
  return Math.abs(a) <= G.step.w / 2 && b > 0 && b <= G.floorA + G.step.d ? G.step.y : 0;
}
// The seven railed sides: [middle x, middle z, width, depth, height, yaw]
export function gazeboRails() {
  const out = [];
  for (let k = 1; k < 8; k++) { const t = k * Math.PI / 4, [x, z] = gazeboPoint(Math.sin(t) * G.postA, Math.cos(t) * G.postA);
    out.push([x, z, 2 * G.postA * T8 + G.post, 0.12, G.floor + G.rail, G.yaw + t]); }
  return out;
}
// A bench: five slats to sit on, four raked slats to lean on, and a frame at each end. Its own frame: +z is the way you face.
function bench(name, slat, wood) {
  const b = G.bench, g = new THREE.Group(); g.name = name;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const boxes = (w, h, d, mat, list) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), mat, list.length);
    list.forEach(([x, y, z, rx = 0], i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, 0, 0)), one)));
    im.castShadow = im.receiveShadow = true; g.add(im); };
  const back = y => b.back - (y - 0.535) * Math.tan(b.lean), T = 0.024, S = 0.078, half = b.w / 2 - 0.075;   // the face you lean on, at a height
  const seatFrom = back(b.top) + 0.012, pitch = (b.front - S - seatFrom) / 4;
  boxes(b.w, T, S, slat, [...[0, 1, 2, 3, 4].map(i => [0, b.top - T / 2, seatFrom + S / 2 + i * pitch]),
    ...[0, 1, 2, 3].map(i => { const y = 0.555 + i * 0.088; return [0, y, back(y) - T / 2, Math.PI / 2 - b.lean]; })]);
  const long = (b.high - 0.02) / Math.cos(b.lean), mid = (b.high - 0.02) / 2;
  boxes(0.05, long, 0.055, wood, [-half, half].map(x => [x, mid, back(mid) - T - 0.0275, -b.lean]));
  boxes(0.05, b.top - T, 0.06, wood, [-half, half].map(x => [x, (b.top - T) / 2, b.front - 0.075]));
  const foot = back(b.top - 0.06) - T - 0.02;
  boxes(0.045, 0.075, b.front - 0.05 - foot, wood, [-half, half].map(x => [x, b.top - T - 0.0375, (b.front - 0.05 + foot) / 2]));
  boxes(2 * half, 0.065, 0.03, wood, [[0, b.top - T - 0.0325, b.front - 0.065]]);
  return g;
}

// Does a ray (sun or rain) meet the roof? The roof is a solid eight-sided pyramid, so clip the ray against each face.
export function gazeboRoofBlocks(x, y, z, dx, dy, dz) {
  const [px, pz] = gazeboLocal(x, z), qx = dx * cosY - dz * sinY, qz = dx * sinY + dz * cosY, eave = roofY(G.eaveA);
  let t0 = 1e-4, t1 = 60;
  const keep = (at, along) => { if (Math.abs(along) < 1e-9) { if (at > 0) t1 = -1; return; } const t = -at / along; if (along > 0) t1 = Math.min(t1, t); else t0 = Math.max(t0, t); };
  keep(eave - y, -dy);
  for (let k = 0; k < 8 && t0 <= t1; k++) { const s = Math.sin(k * Math.PI / 4), c = Math.cos(k * Math.PI / 4);
    keep(px * s + pz * c - G.eaveA + (y - eave - 0.05) / G.pitch, qx * s + qz * c + dy / G.pitch); }
  return t0 <= t1;
}

function polygon(a, y) { const r = a / Math.cos(Math.PI / 8), pts = []; for (let k = 0; k < 8; k++) { const t = (k + 0.5) * Math.PI / 4; pts.push([Math.sin(t) * r, y, Math.cos(t) * r]); } return pts; }
function flat(points, y) {     // a level eight-sided sheet of boards, facing up
  const pos = [], nor = [], uv = [], idx = [];
  for (const [x, , z] of points) { pos.push(x, y, z); nor.push(0, 1, 0); uv.push(x, z); }
  for (let k = 1; k < 7; k++) idx.push(0, k, k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
// One sloping side of the roof, from apothem a0 (low) up to a1. `lift` is measured straight up from the boards' underside.
function slope(a0, a1, y, lift = 0) {
  const p = [[-a0 * T8, y(a0) + lift, a0], [a0 * T8, y(a0) + lift, a0], [a1 * T8, y(a1) + lift, a1], [-a1 * T8, y(a1) + lift, a1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap(q => [q[0], q[2]]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g;
}
// Cedar shingles, laid in courses from the eave up. Each is a tapered board cut to the hip where it meets the next side.
function shingles(a0, a1, y, rnd, exposure, thick) {
  const pos = [], nor = [], uv = [], col = [], run = [], idx = [], k = Math.hypot(1, G.pitch), ny = 1 / k, nz = G.pitch / k, slant = (a0 - a1) * k, long = exposure * 2.3;
  const quad = (p, n, u, c, w) => { const f = pos.length / 3; p.forEach((q, i) => { pos.push(...q); run.push(...w[i]); nor.push(...n); uv.push(...u[i]); col.push(c[0], c[1], c[2]); }); idx.push(f, f + 1, f + 2, f, f + 2, f + 3); };
  for (let side = 0; side < 8; side++) { const s = Math.sin(side * Math.PI / 4), c = Math.cos(side * Math.PI / 4), turn = (x, h, z) => [x * c + z * s, h, z * c - x * s];
    for (let row = 0; row * exposure < slant - 0.02; row++) { const low0 = row * exposure, half = (a0 - low0 / k) * T8; let x = -half - rnd() * 0.1;
      while (x < half) { const w = 0.085 + rnd() * 0.085, d0 = low0 - 0.02 + (rnd() - 0.5) * 0.012, d1 = Math.min(slant, d0 + long), tone = 0.72 + rnd() * 0.38, warm = (rnd() - 0.5) * 0.07, ou = rnd() * 5, ov = rnd() * 5;
        const at = (px, d, h) => { const a = a0 - d / k, m = Math.max(0, a * T8), q = Math.max(-m, Math.min(m, px)); return turn(q, y(a) + h * k, a); };
        const l = x + 0.002, r = x + w - 0.002; x += w; if (r < -half || l > half) continue;
        const w4 = (a, b) => [[l, a, side], [r, a, side], [r, b, side], [l, b, side]].map(([x0, d, s0]) => [x0, slant - d, s0]);   // across, metres down from the top, which side: for rain running down
        const color = [tone * (1 + warm), tone, tone * (1 - warm)], top = 0.026 + thick, up = 0.026, n = turn(0, ny, nz), f = turn(0, 0, 1);
        quad([at(l, d0, top), at(r, d0, top), at(r, d1, up), at(l, d1, up)], n, [[ou, ov], [ou, ov + w / 0.59], [ou + long / 1.57, ov + w / 0.59], [ou + long / 1.57, ov]], color, w4(d0, d1));
        quad([at(l, d0, 0.018), at(r, d0, 0.018), at(r, d0, top), at(l, d0, top)], f, [[ou, ov], [ou, ov + w / 0.59], [ou + 0.02, ov + w / 0.59], [ou + 0.02, ov]], color.map(v => v * 0.62), w4(d0, d0)); } } }
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['roofRun', run, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  g.setIndex(idx); return g;
}

// Rain on the shingles: they darken and shine, and thin runs of water slide down them to the eave.
function wetShingles(mat) {
  const u = { roofWet: { value: 0 }, roofFlow: { value: 0 }, roofTime: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute vec3 roofRun; varying vec3 vRun;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vRun = roofRun;');
    sh.fragmentShader = `varying vec3 vRun; uniform float roofWet, roofFlow, roofTime;
      float roofHash(vec2 p) { return fract(sin(dot(p, vec2(41.7, 89.3))) * 3751.17); }
      float roofRunnel(float lanes, float reach) {
        float lane = floor(vRun.x * lanes), r = roofHash(vec2(lane, vRun.z * 7.0 + lanes));
        float mid = 0.5 + 0.13 * sin(vRun.y * 4.0 + r * 40.0) + 0.035 * sin(vRun.y * 17.0 + r * 17.0);
        float off = abs(fract(vRun.x * lanes) - mid) / lanes, px = fwidth(vRun.x) + 0.3 * fwidth(vRun.y);
        float s = fract((vRun.y - roofTime * (0.45 + 0.5 * r)) / reach + r * 5.0);
        float along = smoothstep(0.25, 0.95, s) * (1.0 - smoothstep(0.97, 1.0, s));
        return (1.0 - smoothstep(0.0008, 0.0032 + px, off)) * along * min(1.0, 0.0035 / (px + 0.001)) * step(r, 0.15 + 0.5 * roofFlow);
      }
      float roofWater() {
        vec2 cell = floor(vec2(vRun.x, vRun.y) * 22.0), in01 = fract(vec2(vRun.x, vRun.y) * 22.0) - 0.5;
        float h = roofHash(cell + vRun.z * 31.0), beat = roofTime * 5.0 + h * 9.0, hit = step(1.0 - 0.05 * roofFlow, roofHash(cell + floor(beat)));
        float ringAt = 0.42 * fract(beat), splash = hit * (1.0 - smoothstep(0.0, 0.10, abs(length(in01) - ringAt))) * (1.0 - fract(beat)) * min(1.0, 0.01 / (fwidth(vRun.x) + 0.002));
        return clamp((roofRunnel(15.0, 1.1) + roofRunnel(23.0, 0.7)) * min(1.0, roofFlow * 2.0) + splash, 0.0, 1.0);
      }
    ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float runWater = roofFlow > 0.002 ? roofWater() : 0.0;
      diffuseColor.rgb *= 1.0 - 0.42 * roofWet;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.47, 0.50), 0.30 * runWater);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(mix(roughnessFactor, 0.62, roofWet), 0.24, runWater);`);
  };
  return u;
}
// Drops gather along all eight eaves and fall, each to whatever is under it.
function eaveDrips(rnd) {
  const N = 180, pos = new Float32Array(N * 6), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xcfdbe4, transparent: true, opacity: 0.6, depthWrite: false })); lines.frustumCulled = false; lines.name = 'Gazebo eave drips';
  const a = G.eaveA + 0.045, top = roofY(G.eaveA + 0.035) + 0.01;
  const drops = Array.from({ length: N }, (_, i) => { const t = (i % 8) * Math.PI / 4, x = (rnd() * 2 - 1) * a * T8, c = Math.cos(t), s = Math.sin(t), px = x * c + a * s, pz = a * c - x * s;
    return { x: px, z: pz, floor: gazeboLift(...gazeboPoint(px, pz)), y: -9, v: 0, wait: rnd() * 1.5 }; });
  const step = (dt, rain, soak) => { const raining = rain > 0.05; let any = false;
    drops.forEach((d, i) => { const k = i * 6;
      if (d.y < d.floor) { d.wait -= dt * (raining ? Math.min(3, rain / 4) : 0.05); if (d.wait <= 0 && (raining || soak > 0.3)) { d.y = top; d.v = 0; d.wait = 0.2 + Math.random() * 1.6; } else { pos.fill(0, k, k + 6); return; } }
      any = true; d.v += 9.81 * dt; d.y -= d.v * dt; const len = Math.min(0.12, 0.012 + d.v * 0.012);
      pos[k] = pos[k + 3] = d.x; pos[k + 1] = d.y; pos[k + 4] = Math.min(top, d.y + len); pos[k + 2] = pos[k + 5] = d.z; });
    if (any || lines.visible) geo.attributes.position.needsUpdate = true; lines.visible = any; };
  return { lines, step };
}

export function buildGazebo(rnd, roofLayer) {
  const g = new THREE.Group(); g.name = 'Gazebo'; g.position.set(G.x, 0, G.z); g.rotation.y = G.yaw;
  const roof = roofLayer(g);
  const std = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });
  const beam = woodSurface(std(0x6b4a30, 0.8), 'beam'), trim = woodSurface(std(0x3b2a1c, 0.85), 'trim'), rail = woodSurface(std(0x4a3524, 0.45), 'rail'), iron = std(0x1b1b1d, 0.5, { metalness: 0.6 });
  const add = (geo, mat, name, parent = g, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.name = name; m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
  // the same piece repeated round the ring: [angle, across, up, out, pitch, roll]
  const ring = (w, h, d, mat, name, list, parent = g) => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), mat, list.length);
    list.forEach(([t, x, y, z, rx = 0, rz = 0], i) => { const s = Math.sin(t), c = Math.cos(t); m4.compose(new THREE.Vector3(x * c + z * s, y, z * c - x * s), q.setFromEuler(e.set(rx, t, rz)), one); im.setMatrixAt(i, m4); });
    im.name = name; im.castShadow = im.receiveShadow = true; parent.add(im); return im; };
  const sides = Array.from({ length: 8 }, (_, k) => k * Math.PI / 4), corners = sides.map(t => t + Math.PI / 8), railed = sides.slice(1);
  const cornerR = G.postA / Math.cos(Math.PI / 8), sideW = 2 * G.postA * T8, F = G.floor;

  // floor: boards on a rim, then one tread at the open side
  add(flat(polygon(G.floorA, 0), 0), woodSurface(std(0xffffff, 0.8), 'deck'), 'Gazebo deck', g, 0, F, 0);
  ring(2 * (G.floorA - 0.01) * T8 + 0.012, 0.045, 0.03, trim, 'Gazebo deck nosing', sides.map(t => [t, 0, F - 0.0235, G.floorA - 0.012]));
  ring(2 * (G.floorA - 0.03) * T8 + 0.012, F - 0.03, 0.04, beam, 'Gazebo rim', sides.map(t => [t, 0, (F - 0.045) / 2 - 0.01, G.floorA - 0.05]));
  { const s = G.step, z = G.floorA + s.d / 2; add(new THREE.BoxGeometry(s.w, 0.04, s.d), beam, 'Gazebo step', g, 0, s.y - 0.02, z); add(new THREE.BoxGeometry(s.w - 0.06, s.y - 0.03, 0.04), trim, 'Gazebo step riser', g, 0, (s.y - 0.04) / 2 - 0.005, z + s.d / 2 - 0.05); }

  // posts, headers and corner braces
  const postH = G.beamTop - G.beamH - F, headY = G.beamTop - G.beamH;
  ring(G.post, postH, G.post, beam, 'Gazebo posts', corners.map(t => [t, 0, F + postH / 2, cornerR]));
  ring(G.post + 0.05, 0.09, G.post + 0.05, trim, 'Gazebo post bases', corners.map(t => [t, 0, F + 0.045, cornerR]));
  ring(sideW + 0.10, G.beamH, 0.09, beam, 'Gazebo headers', sides.map(t => [t, 0, headY + G.beamH / 2, G.postA]));
  { const L = 0.46, half = sideW / 2 - 0.045, c = L * Math.SQRT1_2 / 2;
    ring(0.055, L, 0.05, beam, 'Gazebo braces', sides.flatMap(t => [[t, half - c, headY - c + 0.02, G.postA, 0, Math.PI / 4], [t, -half + c, headY - c + 0.02, G.postA, 0, -Math.PI / 4]])); }

  // seven railed sides: cap rail, bottom rail and balusters about 4 inches apart
  ring(sideW - 0.10, 0.06, 0.11, rail, 'Gazebo cap rail', railed.map(t => [t, 0, F + G.rail - 0.03, G.postA]));
  ring(sideW - 0.10, 0.07, 0.045, beam, 'Gazebo upper rail', railed.map(t => [t, 0, F + G.rail - 0.095, G.postA]));
  ring(sideW - 0.10, 0.07, 0.045, beam, 'Gazebo lower rail', railed.map(t => [t, 0, F + 0.12, G.postA]));
  { const n = 10, h = G.rail - 0.285, gap = (sideW - G.post) / (n + 1); ring(0.035, h, 0.035, beam, 'Gazebo balusters', railed.flatMap(t => Array.from({ length: n }, (_, i) => [t, -(sideW - G.post) / 2 + (i + 1) * gap, F + 0.155 + h / 2, G.postA]))); }

  // the benches: against the rails to the left, straight across and to the right as you come up the step
  const slat = woodSurface(std(0x6b4a30, 0.6), 'rail');
  const benches = G.bench.sides.map((k, i) => { const t = k * Math.PI / 4, b = bench('Gazebo bench ' + ['left', 'back', 'right'][i], slat, beam);
    b.position.set(Math.sin(t) * G.postA, F, Math.cos(t) * G.postA); b.rotation.y = t + Math.PI; g.add(b); return b; });

  // roof frame: a rafter up every corner and one up the middle of every side, meeting at a hub
  const tilt = Math.atan(G.pitch), hipTan = G.pitch * Math.cos(Math.PI / 8), hip = Math.atan(hipTan), top = 0.12;
  { const r0 = (G.eaveA - 0.03) / Math.cos(Math.PI / 8), mid = (r0 + top) / 2, len = (r0 - top) / Math.cos(hip); ring(0.06, 0.12, len, trim, 'Gazebo hip rafters', corners.map(t => [t, 0, roofY(mid * Math.cos(Math.PI / 8)) - 0.075, mid, hip]), roof); }
  { const r0 = G.eaveA - 0.03, r1 = 0.30, mid = (r0 + r1) / 2, len = (r0 - r1) / Math.cos(tilt); ring(0.045, 0.10, len, trim, 'Gazebo side rafters', sides.map(t => [t, 0, roofY(mid) - 0.063, mid, tilt]), roof); }
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 8, 1).rotateY(Math.PI / 8), iron.clone(), 'Gazebo hub', roof, 0, roofY(0.12) - 0.14, 0).material = trim;
  const boards = woodSurface(std(0x4a3423, 0.9, { side: THREE.DoubleSide }), 'soffit');
  for (const t of sides) add(slope(G.eaveA, 0.0, roofY), boards, 'Gazebo roof boards', roof).rotation.y = t;
  ring(2 * G.eaveA * T8 + 0.02, 0.11, 0.025, trim, 'Gazebo fascia', sides.map(t => [t, 0, roofY(G.eaveA) - 0.028, G.eaveA + 0.004]), roof);

  // shingles, hip caps, and the little cupola with its own roof and finial
  const cedar = std(0xa3a8a6, 0.9, { vertexColors: true }), water = wetShingles(cedar), drips = eaveDrips(rnd); g.add(drips.lines); noLightFromBelow(cedar);
  add(shingles(G.eaveA + 0.035, G.cupolaA - 0.04, roofY, rnd, 0.135, 0.013), cedar, 'Gazebo shingles', roof);
  let caps8, capsDry;
  { const r0 = (G.eaveA + 0.03) / Math.cos(Math.PI / 8), r1 = G.cupolaA, L = 0.24, n = Math.floor((r0 - r1) / Math.cos(hip) / 0.135), caps = [];
    for (const t of corners) for (let i = 0; i < n; i++) { const r = r0 - (i * 0.135 + L / 2) * Math.cos(hip); for (const s of [-1, 1]) caps.push([t, s * 0.043, roofY(r * Math.cos(Math.PI / 8)) + 0.052, r, hip - 0.045, -s * 0.21]); }
    caps8 = ring(0.092, 0.012, L, woodSurface(beam.clone(), 'beam'), 'Gazebo hip caps', caps, roof); }
  const baseY = roofY(G.cupolaA) - 0.03, wallH = 0.34, cy = a => baseY + wallH + (G.cupolaA - a) * G.pitch;
  const cw = 2 * G.cupolaA * T8;
  ring(0.05, wallH, 0.05, beam, 'Cupola posts', corners.map(t => [t, 0, baseY + wallH / 2, G.cupolaA / Math.cos(Math.PI / 8) - 0.02]), roof);
  ring(cw, 0.07, 0.03, trim, 'Cupola sill', sides.map(t => [t, 0, baseY + 0.06, G.cupolaA]), roof);
  ring(cw - 0.03, 0.05, 0.010, trim, 'Cupola louvres', sides.flatMap(t => [0, 1, 2, 3].map(i => [t, 0, baseY + 0.125 + i * 0.052, G.cupolaA - 0.025, -0.7])), roof);
  for (const t of sides) add(slope(G.cupolaA + 0.10, 0, cy), boards, 'Cupola roof boards', roof).rotation.y = t;
  add(shingles(G.cupolaA + 0.125, 0.0, cy, rnd, 0.10, 0.010), cedar, 'Cupola shingles', roof);
  add(new THREE.LatheGeometry([[0, 0], [0.075, 0], [0.06, 0.02], [0.022, 0.045], [0.02, 0.09], [0.045, 0.12], [0.055, 0.155], [0.042, 0.195], [0.014, 0.225], [0.010, 0.30], [0, 0.34]].map(p => new THREE.Vector2(...p)), 20), iron, 'Gazebo finial', roof, 0, cy(0) + 0.03, 0);

  // a lantern on a chain from the hub, the same kind as the porch's
  const L = new THREE.Group(); L.name = 'Gazebo lantern'; L.position.set(0, 2.36, 0); roof.add(L);
  const chain = roofY(0.12) - 0.31 - 2.36 - 0.14;
  add(new THREE.CylinderGeometry(0.004, 0.004, chain, 6), iron, '', L, 0, 0.14 + chain / 2, 0); add(new THREE.ConeGeometry(0.075, 0.06, 6), iron, '', L, 0, 0.12, 0); add(new THREE.CylinderGeometry(0.07, 0.07, 0.015, 6), iron, '', L, 0, -0.1, 0);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; add(new THREE.BoxGeometry(0.008, 0.2, 0.008), iron, '', L, Math.cos(a) * 0.062, 0, Math.sin(a) * 0.062); }
  for (const [geo, mat] of [[new THREE.CylinderGeometry(0.052, 0.052, 0.18, 12), { color: 0xffd08a, transparent: true, opacity: 0.85 }], [new THREE.SphereGeometry(0.022, 10, 8), { color: 0xfff6dc }]]) { const m = add(geo, new THREE.MeshBasicMaterial({ ...mat, toneMapped: false }), '', L); m.castShadow = false; }
  const light = new THREE.PointLight(0xffb060, 3.4, 8, 2); light.position.set(0, 2.36, 0); g.add(light);

  g.traverse(o => { o.userData.indoor = true; });
  new THREE.TextureLoader().loadAsync(new URL('./cabin-sawn-fir.webp', import.meta.url).href).then(t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; cedar.map = t; cedar.needsUpdate = true;
  }).catch(err => console.warn('Gazebo shingle texture could not load', err));
  // rain in mm/h and how soaked the ground is, once a frame
  const stepRain = (dt, rain, soak) => { const on = rain > 0.05, flow = Math.min(1, rain / 14);
    water.roofWet.value += ((on ? 1 : 0) - water.roofWet.value) * -Math.expm1(-dt / (on ? 8 : 90));
    water.roofFlow.value += (flow - water.roofFlow.value) * -Math.expm1(-dt / 5); water.roofTime.value = (water.roofTime.value + dt) % 2000;
    { const m = caps8.material, w = water.roofWet.value; if (capsDry?.m !== m) noLightFromBelow(m); if (capsDry?.m !== m) capsDry = { m, c: m.color.clone(), r: m.roughness };   // the timber finish swaps the material once it has loaded
      m.color.copy(capsDry.c).multiplyScalar(1 - 0.42 * w); m.roughness = THREE.MathUtils.lerp(capsDry.r, 0.62, w); }
    drips.step(dt, rain, soak); };
  return { group: g, roof, benches, lantern: L, light, stepRain };
}

// Where snow lies on the two roofs, as rings of [x, y, z, share of the full thickness], from the eave up. In the gazebo's own frame.
export function gazeboSnowRings() {
  const ring = (a, y, k, bulge = 0) => { const out = []; for (let side = 0; side < 8; side++) { const s = Math.sin(side * Math.PI / 4), c = Math.cos(side * Math.PI / 4);
    for (let i = 0; i < 8; i++) { const x = (i / 4 - 1) * a * T8, lumps = k * (0.93 + 0.09 * Math.sin(side * 2.1 + i * 0.9 + a * 5)); const hang = bulge * (1 + 0.6 * Math.sin(side * 3.7 + i * 1.9)); out.push([x * c + a * s, y, a * c - x * s, lumps, s * hang, c * hang, x * c + a * s, a * c - x * s, 9]); } } return out; };
  const cone = (a0, a1, y) => { const rows = []; for (const [d, k, b] of SNOW_LIP) rows.push(ring(a0 - d, y(a0 - Math.max(0, d)), k, b)); const from = a0 - 0.13, n = Math.max(2, Math.round((from - a1) / 0.2)); for (let i = 1; i <= n; i++) { const a = from + (a1 - from) * i / n; rows.push(ring(a, y(a), 1)); } return rows; };
  const top = roofY(G.cupolaA) - 0.03 + 0.34;
  return [cone(G.eaveA + 0.03, G.cupolaA, a => roofY(a) + 0.045), cone(G.cupolaA + 0.115, 0.05, a => top + (G.cupolaA - a) * G.pitch + 0.04)];
}
