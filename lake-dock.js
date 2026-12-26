import * as THREE from 'three';

// The dock at the near side of the lake: a plank walk out to a wider end, on round pilings that stand on the lake's bottom,
// with rope strung along the sides. A pail of duck feed sits on a sawn-off piling at the end.
// All spots are in the clearing's own frame: x to the side, z away from the cabin, y = 0 the ground.
export const PIER = {
  floor: 0.16, walk: [5.2, 6.8, 17.0, 25.2], end: [4.2, 7.8, 25.2, 28.2],      // x0, x1, z0, z1
  step: { y: 0.08, w: 1.3, d: 0.32 }, front: [6.0, 15.9],                       // where to stand before stepping up
  pail: { x: 6.0, z: 27.55, stand: 0.60, h: 0.25, r0: 0.098, r1: 0.132, fill: 0.185 },
  ori: [6.46, 27.42], companion: [5.54, 27.42],                                 // where each stands to feed the ducks, the pail between them
  spot: [6.0, 26.4],
};
const P = PIER, on = ([a, b, c, d], x, z, pad = 0) => x > a - pad && x < b + pad && z > c - pad && z < d + pad;
export const onPier = (x, z) => on(P.walk, x, z) || on(P.end, x, z);
export function pierLift(x, z) {
  if (onPier(x, z)) return P.floor;
  return Math.abs(x - 6) < P.step.w / 2 && z <= P.walk[2] && z > P.walk[2] - P.step.d ? P.step.y : 0;
}
export const clearForPier = (x, z, pad = 0.12) => on(P.walk, x, z, pad) || on(P.end, x, z, pad) || on([5.35, 6.65, 16.6, 17], x, z, pad);
// metres to the nearest edge of the dock, for anything on the water: negative underneath it
export function pierGap(x, z) { let m = 99; for (const [a, b, c, d] of [P.walk, P.end]) { const u = Math.max(a - x, x - b), v = Math.max(c - z, z - d); m = Math.min(m, u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)); } return m; }
// The edges, as [x, z, width, depth, height, yaw, name]. Rope runs along the sides; the far end is open to the water.
export function pierSolids() {
  const [a, b, c, d] = P.walk, [e, f, g, h] = P.end, H = P.floor + 0.60, t = 0.10, s = (x0, x1, z0, z1, y = H) => [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y, 0, 'the edge of the dock'], q = P.pail;
  return [s(a - t / 2, a + t / 2, c, d), s(b - t / 2, b + t / 2, c, d), s(e, a, g - t / 2, g + t / 2), s(b, f, g - t / 2, g + t / 2), s(e - t / 2, e + t / 2, g, h), s(f - t / 2, f + t / 2, g, h), s(e, f, h - t / 2, h + t / 2, P.floor + 0.35),
    [q.x, q.z, 0.24, 0.24, P.floor + q.stand + q.h, 0, 'the feed pail']];
}
// The solid edge of the lake, opened where the dock crosses it.
export function openForPier(boxes) {
  const [a, b] = P.walk, out = [];
  for (const box of boxes) { const [x, z, w, d, h, yaw] = box, x0 = x - w / 2, x1 = x + w / 2;
    if (z > 30 || x1 < a || x0 > b) { out.push(box); continue; }
    const c = Math.cos(yaw) < 0 ? -1 : 1, part = (from, to) => { if (to - from < 0.1) return; const k = (from + to) / 2 - x; out.push([x + k, z - k * Math.tan(yaw), to - from, d, h, yaw]); }; void c;
    part(x0, a); part(b, x1); }
  return out;
}

const WOOD = `
  float wdHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 4371.55); }
  float wdNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wdHash(i), wdHash(i + vec2(1, 0)), f.x), mix(wdHash(i + vec2(0, 1)), wdHash(i + 1.0), f.x), f.y); }
  // silvered softwood: x runs along the grain, y across it, both in metres
  vec4 weathered(vec2 p, float id, float px) {
    p += vec2(id * 7.31, id * 3.17); float sway = 0.010 * (wdNoise(vec2(p.x * 1.7, p.y * 9.0)) - 0.5), y = p.y + sway;
    vec2 kc = vec2(floor(p.x / 0.9), 0.0); vec2 k = vec2((fract(p.x / 0.9) - 0.2 - 0.6 * wdHash(kc + id)) * 0.9, p.y - id * 3.17 - 0.08 * (wdHash(kc + id + 3.0) - 0.5)); float kd = length(k * vec2(0.62, 1.0)), knot = step(0.45, wdHash(kc + id + 9.0)) * (1.0 - smoothstep(0.004, 0.017, kd));
    y += 0.010 * sign(k.y) * exp(-kd * kd / 0.0011) * step(0.45, wdHash(kc + id + 9.0));
    float rings = wdNoise(vec2(p.x * 0.8, y * 150.0)), fine = wdNoise(vec2(p.x * 5.0, y * 560.0)), sharp = 1.0 - smoothstep(0.0005, 0.0026, px), hair_ = 1.0 - smoothstep(0.00025, 0.0009, px);
    float grain = mix(0.5, 0.62 * rings + 0.38 * mix(0.5, fine, hair_), sharp), check_ = sharp * smoothstep(0.80 - 24.0 * px, 0.90 + 24.0 * px, wdNoise(vec2(p.x * 1.3, y * 95.0))) * smoothstep(0.42, 0.62, wdNoise(vec2(p.x * 2.4 + 9.0, y * 12.0)));
    // broad summer and winter wood: what still reads from a few steps back
    float far_ = 1.0 - smoothstep(0.006, 0.022, px), broad_ = wdNoise(vec2(p.x * 0.55 + 3.0, y * 46.0)); grain = clamp(grain + (broad_ - 0.5) * 0.75 * far_, 0.0, 1.0);
    float stain = wdNoise(p * vec2(1.6, 7.0)), tone = 0.80 + 0.36 * wdHash(vec2(id, 1.7));
    vec3 grey = mix(vec3(0.215, 0.200, 0.180), vec3(0.400, 0.385, 0.355), grain), warm = mix(vec3(0.215, 0.145, 0.090), vec3(0.395, 0.290, 0.195), grain);
    vec3 c = mix(grey, warm, clamp(0.10 + 0.55 * wdHash(vec2(id, 4.1)) * stain, 0.0, 0.55)) * tone; c = mix(c, vec3(0.10, 0.075, 0.055), 0.75 * knot + 0.72 * check_);
    return vec4(c, (grain - 0.5) * 0.0010 - 0.0022 * check_ - 0.0008 * knot);
  }
`;
const wet = { value: 0 };
// kind: 'plank' lies along x, 'post' stands along y, 'beam' runs along its longest side
function wood(kind, size) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.wdWet = wet;
    sh.vertexShader = 'varying vec3 vWd, vWn; varying float vId;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vWd = position; vWn = normal; vId = 0.0;
      #ifdef USE_INSTANCING
        vWd *= vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vId = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.99, 7.23, 37.7))) * 437.5);
      #endif`);
    const uv = kind === 'plank' ? 'abs(vWn.x) > 0.5 ? vWd.zy : abs(vWn.y) > 0.5 ? vWd.xz : vWd.xy' : kind === 'beam' ? 'abs(vWn.z) > 0.5 ? vWd.xy : abs(vWn.y) > 0.5 ? vWd.zx : vWd.zy' : 'vec2(vWd.y, atan(vWd.z, vWd.x) * 0.085)';
    sh.fragmentShader = 'varying vec3 vWd, vWn; varying float vId; uniform float wdWet;\n' + WOOD + sh.fragmentShader.replace('#include <map_fragment>', `
      vec2 wuv = ${uv}; float wpx = max(length(dFdx(wuv)), length(dFdy(wuv))); vec4 wd = weathered(wuv, vId, wpx); float wRise = wd.a, soaked = wdWet;
      ${kind === 'post' ? `if (vWn.y > 0.5) { float r = length(vWd.xz), g = r * 210.0 + 5.0 * wdNoise(vWd.xz * 21.0 + vId * 9.0); wd.rgb = mix(vec3(0.20, 0.17, 0.14), vec3(0.42, 0.37, 0.30), 0.5 + 0.5 * sin(g) * (1.0 - smoothstep(0.001, 0.006, wpx))) * (0.9 + 0.2 * vId); wRise = 0.0; float crack = abs(atan(vWd.z, vWd.x) - 5.0 * vId + 2.0); wd.rgb *= 1.0 - 0.6 * (1.0 - smoothstep(0.02, 0.05, crack * r / 0.05)); }` : ''}
      ${kind === 'plank' ? `if (vWn.y > 0.5) { vec2 n = vec2(abs(vWd.x) - ${(size[0] / 2 - 0.055).toFixed(3)}, abs(vWd.z) - 0.036); float d = length(n); wd.rgb = mix(wd.rgb, vec3(0.085, 0.080, 0.078), 1.0 - smoothstep(0.0040, 0.0040 + max(0.0009, wpx), d)); wd.rgb *= 1.0 - 0.28 * (1.0 - smoothstep(0.004, 0.016, length(n * vec2(0.35, 1.0)))); float e = ${(size[2] / 2).toFixed(4)} - abs(vWd.z); wd.rgb *= 0.55 + 0.45 * smoothstep(0.0, 0.006, e); }` : ''}
      diffuseColor.rgb = wd.rgb;
      ${kind === 'post' ? 'float line = vWorldY + 0.16; soaked = max(soaked, 1.0 - smoothstep(0.02, 0.10, line + 0.03 * wdNoise(wuv * vec2(9.0, 30.0)))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.030, 0.040, 0.020), 0.75 * (1.0 - smoothstep(-0.02, 0.05, line + 0.03 * wdNoise(wuv * vec2(7.0, 40.0)))));' : ''}
      diffuseColor.rgb *= 1.0 - 0.45 * soaked;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.42, soaked * (0.6 + 0.4 * wdNoise(wuv * 11.0)));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), tx = cross(py, normal), ty = cross(normal, px); float det = dot(px, tx), near = 1.0 - smoothstep(0.0003, 0.0013, wpx);
        normal = normalize(max(abs(det), 1e-12) * normal - sign(det) * near * (dFdx(wRise) * tx + dFdy(wRise) * ty)); }`);
    if (kind === 'post') { sh.vertexShader = 'varying float vWorldY;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vWorldY = (modelMatrix * q).y; }`); sh.fragmentShader = 'varying float vWorldY;\n' + sh.fragmentShader; }
  };
  m.customProgramCacheKey = () => 'dock-' + kind + (size || []).join(); return m;
}
function ropeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x9a7f56, roughness: 0.95 });
  m.onBeforeCompile = sh => { sh.vertexShader = 'varying vec2 vRope;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vRope = uv;'); sh.uniforms.wdWet = wet;
    sh.fragmentShader = 'varying vec2 vRope; uniform float wdWet;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      float lay = abs(fract(vRope.x + vRope.y * 1.0) * 1.0 * 3.0 - floor(fract(vRope.x + vRope.y) * 3.0) - 0.5) * 2.0, soft = clamp(fwidth(vRope.x) * 3.0, 0.0, 1.0); lay = mix(lay * lay, 0.33, soft);
      diffuseColor.rgb *= (1.12 - 0.78 * lay) * (1.0 - 0.4 * wdWet);`); };
  m.customProgramCacheKey = () => 'dock-rope'; return m;
}

export function buildPier(random) {
  const group = new THREE.Group(); group.name = 'Lake dock';
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), F = P.floor;
  const many = (geo, mat, name, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y, z, rx = 0, ry = 0, rz = 0, s], i) => im.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s ? new THREE.Vector3(...s) : one))); im.name = name; im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); return im; };
  const mesh = (geo, mat, name, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.name = name; o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const T = 0.036, W = 0.140, gap = 0.008, wob = k => (random() - 0.5) * k;
  const boards = ([x0, x1, z0, z1], name) => { const n = Math.round((z1 - z0) / (W + gap)), step = (z1 - z0) / n, w = x1 - x0 + 0.05, list = [];
    for (let i = 0; i < n; i++) list.push([(x0 + x1) / 2 + wob(0.018), F - T / 2 + wob(0.0016), z0 + (i + 0.5) * step, wob(0.006), wob(0.004), wob(0.0012)]);
    return many(new THREE.BoxGeometry(w, T, step - gap), wood('plank', [w, T, step - gap]), name, list); };
  const [a, b, c, d] = P.walk, [ex0, ex1, ez0, ez1] = P.end;
  boards(P.walk, 'Dock boards'); boards(P.end, 'Dock end boards');
  // two bearers under the walk, four under the end, and a face board round the end
  const beam = wood('beam'), bh = 0.14, by = F - T - bh / 2;
  many(new THREE.BoxGeometry(0.05, bh, d - c - 0.05), beam, 'Dock bearers', [[a + 0.09, by, (c + d) / 2], [b - 0.09, by, (c + d) / 2], [6, by, (c + d) / 2]]);
  many(new THREE.BoxGeometry(0.05, bh, ez1 - ez0 - 0.02), beam, 'Dock end bearers', [ex0 + 0.05, ex0 + 1.2, ex1 - 1.2, ex1 - 0.05].map(x => [x, by, (ez0 + ez1) / 2]));
  { const long = ex1 - ex0 - 0.02; many(new THREE.BoxGeometry(0.04, bh + 0.01, long), wood('beam'), 'Dock face boards', [[6, by, ez1 - 0.03, 0, Math.PI / 2], [6, by, ez0 + 0.03, 0, Math.PI / 2]]); }
  mesh(new THREE.BoxGeometry(P.step.w, T, P.step.d), wood('plank', [P.step.w, T, P.step.d]), 'Dock step', 6, P.step.y - T / 2, c - P.step.d / 2);
  many(new THREE.BoxGeometry(0.05, 0.05, P.step.d - 0.06), beam, 'Dock step blocks', [-0.5, 0.5].map(x => [6 + x, P.step.y - T - 0.025, c - P.step.d / 2]));

  // pilings: driven into the bottom, standing up past the boards so the rope has something to hang on
  const R = 0.082, top = 0.60, posts = [], rows = [17.25, 19.2, 21.15, 23.1];
  for (const z of rows) posts.push([a - 0.045, z], [b + 0.045, z]);
  for (const x of [ex0 - 0.03, ex1 + 0.03]) posts.push([x, ez0 + 0.12], [x, (ez0 + ez1) / 2], [x, ez1 - 0.10]);
  posts.push([a - 0.045, ez0 + 0.12], [b + 0.045, ez0 + 0.12]);
  const postMat = wood('post'), postGeo = new THREE.CylinderGeometry(R * 0.95, R * 1.04, 1, 20, 1), heads = posts.map(([x, z]) => F + top + wob(0.03));
  many(postGeo, postMat, 'Dock pilings', posts.map(([x, z], i) => { const low = z < 18.6 ? -0.5 : -0.9 - 0.24 * (z - 18.5); return [x, (heads[i] + low) / 2, z, wob(0.012), random() * 6.28, wob(0.012), [1, heads[i] - low, 1]]; }));
  // rope: a hanging curve from one piling to the next, wrapped round each
  const rope = ropeMaterial(), ropeY = F + top - 0.12, r = 0.0125, parts = [];
  const sag = (p, s) => { const n = 18, dip = 0.035 * Math.hypot(s[0] - p[0], s[1] - p[1]) ** 1.3, pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3(p[0] + (s[0] - p[0]) * t, ropeY - 4 * dip * t * (1 - t), p[1] + (s[1] - p[1]) * t)); } const len = Math.hypot(s[0] - p[0], s[1] - p[1]); parts.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, r, 8), len / 0.085]); };
  const L = x => rows.map(z => [x, z]), left = [...L(a - 0.045), [a - 0.045, ez0 + 0.12]], right = [...L(b + 0.045), [b + 0.045, ez0 + 0.12]];
  for (const line of [left, right, [[a - 0.045, ez0 + 0.12], [ex0 - 0.03, ez0 + 0.12]], [[b + 0.045, ez0 + 0.12], [ex1 + 0.03, ez0 + 0.12]], ...[ex0 - 0.03, ex1 + 0.03].map(x => [[x, ez0 + 0.12], [x, (ez0 + ez1) / 2], [x, ez1 - 0.10]])]) for (let i = 0; i + 1 < line.length; i++) sag(line[i], line[i + 1]);
  for (const [x, z] of posts) { const pts = []; for (let i = 0; i <= 44; i++) { const t = i / 44 * 2.25 * Math.PI * 2; pts.push(new THREE.Vector3(x + Math.cos(t) * (R + r * 0.7), ropeY - 0.026 + 0.052 * i / 44, z + Math.sin(t) * (R + r * 0.7))); } parts.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 7), 14]); }
  { const pos = [], nor = [], uv = [], idx = []; for (const [g, turns] of parts) { const at = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); const t = g.attributes.uv.array; for (let i = 0; i < t.length; i += 2) uv.push(t[i] * Math.round(turns), t[i + 1]); for (const k of g.index.array) idx.push(k + at); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); mesh(g, rope, 'Dock rope'); }

  // the feed: a galvanised pail on a sawn-off piling
  const p = P.pail, pail = new THREE.Group(); pail.name = 'Duck feed pail'; pail.position.set(p.x, F + p.stand, p.z); group.add(pail);
  { const s = mesh(new THREE.CylinderGeometry(0.105, 0.112, 1, 22), postMat, 'Feed stand', p.x, F + p.stand / 2 - 0.02, p.z); s.scale.y = p.stand + 0.04; s.position.y = F + p.stand - s.scale.y / 2; }
  const tin = new THREE.MeshStandardMaterial({ color: 0xb9c2c6, roughness: 0.46, metalness: 0.30, side: THREE.DoubleSide });
  tin.onBeforeCompile = sh => { sh.vertexShader = 'varying vec3 vTin;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTin = position;'); sh.fragmentShader = 'varying vec3 vTin;\n' + WOOD + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    float spang = wdHash(floor(vec2(atan(vTin.x, vTin.z) * 9.0 + 2.0 * wdNoise(vTin.xy * 30.0), vTin.y * 60.0 + 2.0 * wdNoise(vTin.zy * 30.0)))); diffuseColor.rgb *= 0.78 + 0.34 * spang;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor += 0.22 * (spang - 0.5);'); };
  const put = (geo, mat, y = 0, x = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; pail.add(o); return o; };
  const wall = []; for (let i = 0; i <= 14; i++) { const t = i / 14, bead = [0.16, 0.86].some(k => Math.abs(t - k) < 0.04) ? 0.0025 : 0; wall.push(new THREE.Vector2(p.r0 + (p.r1 - p.r0) * t + bead, p.h * t)); }
  put(new THREE.LatheGeometry([new THREE.Vector2(0, 0.004), ...wall], 40), tin); put(new THREE.TorusGeometry(p.r1 + 0.001, 0.0042, 8, 44).rotateX(Math.PI / 2), tin, p.h);
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.030, 0.034, 0.006), tin, p.h - 0.034, 0, s * (p.r1 + 0.001));
  { const pts = []; for (let i = 0; i <= 20; i++) { const t = Math.PI * i / 20, y = Math.sin(t) * 0.15; pts.push(new THREE.Vector3(0.006 + y * 0.93, p.h - 0.034 - y * 0.16, -Math.cos(t) * (p.r1 + 0.010))); } put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0028, 6), tin); }      // the handle hangs down on one side
  group.traverse(o => { o.userData.indoor = true; o.layers.enable(1); });
  // how soaked the boards are: quick to darken in the rain, slow to dry
  const step = (dt, rain) => { const w = rain > 0.05 ? 1 : 0; wet.value += (w - wet.value) * -Math.expm1(-dt / (w ? 10 : 110)); };
  return { group, pail, woods: [postMat], step };
}
// Where snow lies on the boards, as rows for a blanket.
export function pierSnow(lip) {
  const sheet = ([x0, x1, z0, z1], ends) => { const line = (lo, hi, step, first, last) => { const out = []; if (first) for (const [o, k, b] of lip) out.push([lo + o, k, -b]); else out.push([lo, 1, 0]); for (let v = lo + 0.13 + step; v < hi - 0.13 - step / 2; v += step) out.push([v, 1, 0]); if (last) for (const [o, k, b] of [...lip].reverse()) out.push([hi - o, k, b]); else out.push([hi, 1, 0]); return out; };
    const across = line(x0 - 0.025, x1 + 0.025, 0.15, true, true), down = line(z0, z1, 0.15, ends[0], ends[1]);
    return down.map(([z, kz, bz]) => across.map(([x, kx, bx]) => { const k = 0.9 * (0.95 + 0.08 * Math.sin(x * 2.9 + z * 1.3) + 0.05 * Math.sin(z * 4.7 - x * 3.1)); return [x, P.floor + 0.004, z, kx * kz * k, bx * kz, bz * kx, x, z, Math.abs(((z - z0) / 0.148 + 0.5) % 1 - 0.5) * 0.148]; })); };
  return [sheet(P.walk, [true, false]), sheet(P.end, [false, true])];
}
