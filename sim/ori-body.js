import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { edgeTable as MC_EDGES, triTable as MC_TRIS } from 'three/addons/objects/MarchingCubes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const FRAME = 0, DRIVE = 1, NERVE = 2, SENSE = 3, SHELL = 4, SKIN = 5;
export const FINGER_R = 0.0090, THUMB_R = 0.0100, FINGER_TAPER = 0.13;
export const FNAMES = ['index', 'middle', 'ring', 'pinky', 'thumb'];



export function createOriBody(parentGroup, {
  surfaceParent = parentGroup, environment = null, explodable = false
} = {}) {
  const ori = buildFrame(parentGroup, environment);
  ori.root.updateWorldMatrix(true, true);
  Object.assign(ori, bindRig(ori, explodable));
  ori.FING = bindFingers(ori);

  
  
  const panels = [];
  function surfaceMaterial(part) {
    if (!explodable) return part.skinMats.shell;
    part.skinMats.surface = part.skinMats.shell.clone();
    return part.skinMats.surface;
  }
  function coverPanel(panel, hidden) {
    if (explodable) panels.push({ panel, material: panel.material, hidden });
    panel.material = hidden;
  }

  ori.bodySkin = buildBodySurface(ori, surfaceParent, surfaceMaterial, coverPanel);
  fitFaceAndChest(ori);
  ori.handSkin = buildHandSurfaces(ori, surfaceParent, surfaceMaterial, coverPanel);
  let wasExploded = false;
  ori.updateSurfaces = (explosion = 0) => {
    const exploded = explodable && explosion > 0.001;
    ori.root.updateWorldMatrix(true, true);
    ori.bodySkin.step(exploded);
    ori.handSkin.step(exploded);
    if (exploded !== wasExploded) {
      for (const { panel, material, hidden } of panels) panel.material = exploded ? material : hidden;
      wasExploded = exploded;
    }
    if (exploded) {
      ori.bodySkin.mesh.visible = false;
      for (const hand of ori.handSkin.hands) hand.mesh.visible = false;
    }
  };
  return ori;
}

function buildFrame(parentGroup, ENV) {
  const UP = V(0, 1, 0);
  const Q_X90 = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2);
  const Q_Y90 = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
  const DPR = Math.min(devicePixelRatio, 1.75);
  const clamp01 = x => Math.min(Math.max(x, 0), 1);
  
  const G = { uTime: { value: 0 }, uScan: { value: -10 }, uReveal: { value: -1 }, uXray: { value: 0 }, uNerve: { value: 0 } };
  const LF = Array.from({ length: 6 }, () => ({ value: 0 }));

  const HOLO_V = `
  varying vec3 vN; varying vec3 vW; varying vec3 vV;
  void main(){
    vec4 wp = modelMatrix * vec4(position,1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
  const HOLO_F = `
  uniform vec3 uColor; uniform float uScan, uReveal, uXray, uOpacity, uHi, uDim, uLayer; float sq(float x) { return x * x; }
  varying vec3 vN; varying vec3 vW; varying vec3 vV;
  void main(){
    if (vW.y > uReveal || uLayer < 0.002) discard;
    float f = sq(1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0));
    float hatch = smoothstep(0.9, 1.0, fract(vW.y * 90.0 + vW.x * 6.0)) * 0.1;
    float scan = exp(-sq((vW.y - uScan) * 16.0));
    float edge = exp(-sq((vW.y - uReveal) * 28.0));
    float a = (0.018 + f * 0.3 + hatch * 0.7) * mix(1.0, 0.3, uXray) * uOpacity;
    a *= mix(1.0, 0.2, uDim);
    a += scan * 0.3 + edge * 0.9 + uHi * (0.05 + f * 0.45);
    vec3 col = uColor * (0.55 + f * 1.1) + vec3(0.65, 0.92, 1.0) * (scan * 0.8 + edge * 1.5 + uHi * 0.5);
    gl_FragColor = vec4(col, clamp(a * uLayer, 0.0, 1.0));
  }`;
  const LINE_V = `varying vec3 vW;
  void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
  const LINE_F = `
  uniform vec3 uColor; uniform float uOpacity, uScan, uReveal, uHi, uDim, uXray, uLayer; float sq(float x) { return x * x; }
  varying vec3 vW;
  void main(){
    if (vW.y > uReveal || uLayer < 0.002) discard;
    float scan = exp(-sq((vW.y - uScan) * 16.0));
    float edge = exp(-sq((vW.y - uReveal) * 28.0));
    float a = uOpacity * mix(1.0, 0.22, uDim) * mix(1.0, 0.5, uXray) + scan * 0.45 + edge + uHi * 0.35;
    gl_FragColor = vec4(uColor + vec3(0.6, 0.9, 1.0) * (scan * 0.7 + edge + uHi * 0.4), clamp(a * uLayer, 0.0, 1.0));
  }`;
  const NERVE_V = `varying vec2 vUv; varying float vY;
  void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vY = wp.y; gl_Position = projectionMatrix * viewMatrix * wp; }`;
  const NERVE_F = `
  uniform float uTime, uReveal, uNerve, uOff;
  varying vec2 vUv; varying float vY;
  void main(){
    if (vY > uReveal || uNerve < 0.002) discard;
    float p = fract(vUv.x * 2.5 - uTime * 0.45 + uOff);
    float pulse = smoothstep(0.0, 0.04, p) * smoothstep(0.22, 0.04, p);
    vec3 col = mix(vec3(0.25, 0.65, 1.0), vec3(1.6, 1.15, 0.55), pulse);
    gl_FragColor = vec4(col, (0.14 + pulse * 0.86) * uNerve);
  }`;
  const SKIN_V = `
  uniform float uTime, uReveal, uPix, uLayer, uSkin; attribute float aPh; varying float vA;
  void main(){
    vec4 wp = modelMatrix * vec4(position,1.0); vec4 mv = viewMatrix * wp;
    gl_Position = projectionMatrix * mv;
    float tw = pow(0.5 + 0.5 * sin(uTime * 1.7 + aPh * 40.0), 3.0);
    vA = wp.y > uReveal ? 0.0 : (0.22 + tw * 0.78) * uLayer * (1.0 - uSkin);
    gl_PointSize = (1.3 + tw * 2.2) * uPix * (2.2 / -mv.z);
  }`;
  const SKIN_F = `varying float vA;
  void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.002) discard; gl_FragColor = vec4(0.55, 0.88, 1.0, vA * (1.0 - 2.0 * d)); }`;

  function holoMat(color, uHi, uDim, uLayer, op = 1) {
    return new THREE.ShaderMaterial({
      uniforms: { uScan: G.uScan, uReveal: G.uReveal, uXray: G.uXray, uColor: { value: new THREE.Color(color) }, uOpacity: { value: op }, uHi, uDim, uLayer },
      vertexShader: HOLO_V, fragmentShader: HOLO_F, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
  }
  function lineMat(color, uHi, uDim, uLayer, op = 0.3) {
    return new THREE.ShaderMaterial({
      uniforms: { uScan: G.uScan, uReveal: G.uReveal, uXray: G.uXray, uColor: { value: new THREE.Color(color) }, uOpacity: { value: op }, uHi, uDim, uLayer },
      vertexShader: LINE_V, fragmentShader: LINE_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }
  const skinPtsMat = new THREE.ShaderMaterial({
    uniforms: { uTime: G.uTime, uReveal: G.uReveal, uPix: { value: DPR }, uLayer: LF[SENSE], uSkin: LF[SKIN] },
    vertexShader: SKIN_V, fragmentShader: SKIN_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });

  function glowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.45)');
    grd.addColorStop(0.6, 'rgba(255,255,255,.08)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const GLOW = glowTexture();
  const fades = [];   
  function glowSprite(color, size, op, fn) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); fades.push([s.material, op, fn]); return s;
  }
  function emissive(r, g, b, fn, op = 1) {
    const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op });
    m.color.setRGB(r, g, b); fades.push([m, op, fn]); return m;
  }
  const onLayer = L => () => LF[L].value;
  const onSkin = () => LF[SKIN].value;

  
  const root = new THREE.Group(); parentGroup.add(root);
  const parts = [], partByKey = {}, pickables = [], revealObjs = [], layerMeshes = [], skinMeshes = [];

  function makePart(key, type, explode = V(0, 0, 0), base = V(0, 0, 0), color = 0x3fb8ff, lineColor = 0x58c4ff) {
    const uHi = { value: 0 }, uDim = { value: 0 };
    const group = new THREE.Group(); group.position.copy(base); root.add(group);
    const labels = new THREE.Group(); group.add(labels);
    const cache = {};
    const m = (kind, layer) => {
      const id = kind + layer;
      if (!cache[id]) cache[id] =
        kind === 'line' ? lineMat(layer === FRAME ? 0xa9c8ff : lineColor, uHi, uDim, LF[layer], layer === FRAME ? 0.42 : 0.3) :
        kind === 'bright' ? holoMat(0x9fe6ff, uHi, uDim, LF[layer], 1.15) :
        kind === 'frame' ? holoMat(0x9bbcff, uHi, uDim, LF[layer], 1.2) :
        holoMat(color, uHi, uDim, LF[layer]);
      return cache[id];
    };
    const phys = (o) => new THREE.MeshPhysicalMaterial(Object.assign({ transparent: true, opacity: 0, depthWrite: false, envMap: ENV, envMapIntensity: 0.8 }, o));
    const skinMats = {
       
      shell: phys({ color: 0xd2c8bd, roughness: 0.58, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.5, sheen: 0.22, sheenColor: new THREE.Color(0xffdcc8), sheenRoughness: 0.6, envMapIntensity: 0.4 }),
      joint: phys({ color: 0x2a313b, roughness: 0.38, metalness: 0.75, clearcoat: 0.35 }),
      visor: phys({ color: 0x03060b, roughness: 0.05, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.03 }),
    };
    const p = { key, type, group, labels, uHi, uDim, explode, base: base.clone(), hi: 0, dim: 0, m, skinMats };
    parts.push(p); partByKey[key] = p; return p;
  }
  function addMesh(p, geo, o = {}) {
    const layer = o.layer ?? SHELL;
    const m = new THREE.Mesh(geo, p.m(o.kind ?? 'surf', layer));
    m.userData.part = p.key; m.userData.layer = layer;
    if (o.pos) m.position.copy(o.pos);
    if (o.quat) m.quaternion.copy(o.quat);
    if (o.scale) m.scale.copy(o.scale);
    (o.parent || p.group).add(m);
    if (o.edges !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, o.edgeAngle ?? 20), p.m('line', layer)));
    if (o.skin) { const s = new THREE.Mesh(o.skinGeo || geo, p.skinMats[o.skin]); m.add(s); skinMeshes.push(s); m.userData.hasSkin = true; }
    if (o.pick !== false) pickables.push(m);
    layerMeshes.push(m);
    return m;
  }
  function addLine(p, pts, parent, layer = SHELL) {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), p.m('line', layer));
    (parent || p.group).add(l); return l;
  }
  function ringLine(p, c, r, zs = 1, parent, layer = SHELL) {
    const pts = [];
    for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2; pts.push(V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r * zs)); }
    return addLine(p, pts, parent, layer);
  }
  function interp(prof, y) {
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && y1 !== y0) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
    }
    return 0;
  }
  
  
  function smoothLathe(v2, segments = 72) {
    
    const run = v2.filter(q => q.x > 0), pts = new THREE.SplineCurve(run).getPoints(run.length * 8);
    for (const q of pts) q.x = Math.max(0.001, q.x);
    if (v2[0].x === 0) pts.unshift(v2[0].clone());
    if (v2[v2.length - 1].x === 0) pts.push(v2[v2.length - 1].clone());
    return new THREE.LatheGeometry(pts, segments);
  }
  
  function limbShell(r1, r2, len) {
    const pts = [], cap = 10, body = 24, c1 = r1 * 0.55, c2 = r2 * 0.55;
    for (let i = 0; i <= cap; i++) { const a = i / cap * Math.PI / 2; pts.push(new THREE.Vector2(r1 * Math.sin(a), -len / 2 + c1 * (1 - Math.cos(a)) - c1 * 0.35)); }
    for (let i = 1; i < body; i++) { const t = i / body; pts.push(new THREE.Vector2((r1 + (r2 - r1) * t) * (1 + 0.05 * Math.sin(Math.PI * t)), -len / 2 + c1 * 0.65 + (len - 0.65 * (c1 + c2)) * t)); }
    for (let i = cap; i >= 0; i--) { const a = i / cap * Math.PI / 2; pts.push(new THREE.Vector2(r2 * Math.sin(a), len / 2 - c2 * (1 - Math.cos(a)) + c2 * 0.35)); }
    return new THREE.LatheGeometry(pts, 48);
  }
  function lathe(p, prof, { seg = 20, scale = V(1, 1, 1), pos = V(0, 0, 0), contours = 0, layer = SHELL, kind = 'surf', skin = null, skinSegments = 72 } = {}) {
    const v2 = prof.map(([r, y]) => new THREE.Vector2(r, y));
    const m = addMesh(p, new THREE.LatheGeometry(v2, seg), { pos, scale, edgeAngle: 14, layer, kind, skin, skinGeo: skin ? smoothLathe(v2, skinSegments) : null });
    const y0 = prof[0][1], y1 = prof[prof.length - 1][1];
    for (let k = 1; k <= contours; k++) {
      const y = y0 + (y1 - y0) * k / (contours + 1), r = interp(prof, y);
      if (r > 0.005) ringLine(p, V(0, y, 0), r * 1.004, 1, m, layer);
    }
    return m;
  }
  function segment(p, a, b, r1, r2, radial = 10, o = {}) {
    const d = b.clone().sub(a), len = d.length();
    return addMesh(p, new THREE.CylinderGeometry(r2, r1, len, radial, 1), Object.assign({
      pos: a.clone().add(b).multiplyScalar(0.5), quat: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), edgeAngle: 30,
      skinGeo: o.skin ? limbShell(r1, r2, len) : null
    }, o));
  }
  const bone = (p, a, b, r = 0.011, parent) => segment(p, a, b, r, r * 0.85, 6, { parent, layer: FRAME, kind: 'frame', edgeAngle: 40 });
  function actuators(p, a, b, off = 0.024) {
    const d = b.clone().sub(a).normalize();
    const u = new THREE.Vector3().crossVectors(d, V(0, 0, 1)).normalize();
    for (const k of [-1, 1]) {
      const o = u.clone().multiplyScalar(off * k).add(V(0, 0, k * 0.008));
      const a2 = a.clone().lerp(b, 0.12).add(o), b2 = a.clone().lerp(b, 0.85).add(o);
      segment(p, a2, b2, 0.0055, 0.0045, 6, { layer: DRIVE, kind: 'bright', edges: false });
      addMesh(p, new THREE.CylinderGeometry(0.009, 0.009, 0.03, 8), { pos: a2.clone().lerp(b2, 0.2), quat: new THREE.Quaternion().setFromUnitVectors(UP, d), layer: DRIVE, edgeAngle: 30 });
    }
  }


  const JOINT_LF = { value: 1 };
  function jointOnly(m) {
    const swap = o => { if (!o.material || o.material.uniforms?.uLayer === undefined || skinMeshes.includes(o)) return; const base = o.material, c = (base.userData.jointOnly ??= (() => { const k = base.clone(); for (const u in base.uniforms) k.uniforms[u] = base.uniforms[u]; k.uniforms.uLayer = JOINT_LF; return k; })()); o.material = c; };
    swap(m); for (const ch of m.children) swap(ch);
    m.onBeforeRender = () => { JOINT_LF.value = LF[DRIVE].value * (1 - LF[SKIN].value); };
  }
  function joint(p, pos, r, q = Q_X90, parent) {
    jointOnly(addMesh(p, new THREE.SphereGeometry(r, 12, 8), { pos, parent, edgeAngle: 15, layer: DRIVE, skin: 'shell', skinGeo: new THREE.SphereGeometry(r, 28, 18) }));
    jointOnly(addMesh(p, new THREE.TorusGeometry(r * 1.24, r * 0.07, 6, 40), { pos, parent, quat: q, edges: false, kind: 'bright', layer: DRIVE }));
  }
  function addPoints(p, arr, parent) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.setAttribute('aPh', new THREE.BufferAttribute(Float32Array.from({ length: arr.length / 3 }, Math.random), 1));
    (parent || p.group).add(new THREE.Points(geo, skinPtsMat));
  }
  function limbSkin(p, a, b, r1, r2, n) {
    const arr = [], d = b.clone().sub(a), len = d.length(); d.normalize();
    const u = new THREE.Vector3().crossVectors(d, Math.abs(d.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)).normalize();
    const w = new THREE.Vector3().crossVectors(d, u);
    for (let i = 0; i < n; i++) {
      const t = Math.random(), ang = Math.random() * Math.PI * 2, r = (r1 + (r2 - r1) * t) * 1.015;
      const pt = a.clone().addScaledVector(d, t * len).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r);
      arr.push(pt.x, pt.y, pt.z);
    }
    addPoints(p, arr);
  }

  
  const HY = 1.614;
  const pHead = makePart('head', 'head', V(0, 0.3, 0));
  const headProf = [[0, -0.106], [0.03, -0.104], [0.051, -0.089], [0.064, -0.064], [0.072, -0.03], [0.08, 0.008], [0.082, 0.042], [0.078, 0.077], [0.066, 0.104], [0.047, 0.123], [0.024, 0.133], [0, 0.136]];
  lathe(pHead, headProf.map(([r, y]) => [r * 0.72, y * 0.8]), { seg: 10, pos: V(0, HY + 0.008, -0.004), scale: V(1, 1, 1.1), layer: FRAME, kind: 'frame' });
  bone(pHead, V(0, HY - 0.06, 0.04), V(0, HY - 0.075, -0.02), 0.008);
  const skull = lathe(pHead, headProf, { seg: 22, pos: V(0, HY, 0), scale: V(1, 1, 1.14), contours: 7, skin: 'shell', skinSegments: 160 });
   
  pHead.skinMats.shell.onBeforeCompile = shader => oriSkinTone(shader, `position * vec3(1., 1., 1.14) + vec3(0., ${HY.toFixed(4)}, 0.)`);
  pHead.skinMats.shell.customProgramCacheKey = () => 'ori-head-skin-tone-2';
  const visor = addMesh(pHead, new THREE.SphereGeometry(0.084, 28, 6, Math.PI / 2 - 0.95, 1.9, 1.08, 0.5), {
    pos: V(0, HY, 0), scale: V(1, 1, 1.14), kind: 'bright', edgeAngle: 1, skin: 'visor'
  });
  const skullSkin = skull.children.find(c => c.isMesh).geometry;
  const shellProfile = skullSkin.parameters.points.map(v => [v.x,v.y]);
  const eyes = buildOptics(pHead.group, HY, y => interp(shellProfile, y), skullSkin, visor.children.find(c => c.isMesh));
  for (const s of [-1, 1]) {
    addMesh(pHead, new THREE.CylinderGeometry(0.011, 0.011, 0.035, 10), { pos: V(s * 0.03, HY + 0.018, 0.062), quat: Q_X90, layer: DRIVE, edgeAngle: 30 });
    addMesh(pHead, new THREE.TorusGeometry(0.017, 0.0022, 6, 28), { pos: V(s * 0.081, HY + 0.004, 0), quat: Q_Y90, kind: 'bright', layer: SENSE, edges: false });
    addMesh(pHead, new THREE.CylinderGeometry(0.019, 0.019, 0.006, 24), { pos: V(s * 0.079, HY + 0.004, 0), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), layer: SENSE, edges: false, skin: 'joint' });
  }
  addLine(pHead, [V(0, HY + 0.008, 0.093), V(0, HY - 0.028, 0.099), V(0, HY - 0.034, 0.09)]);
  {
    const mpts = []; for (let i = 0; i <= 12; i++) { const x = -0.021 + i * 0.0035; mpts.push(V(x, HY - 0.058 - Math.cos(x / 0.021 * 1.4) * 0.002, 0.083 - x * x * 3)); }
    addLine(pHead, mpts);

    
    const mouthGroup = new THREE.Group();
    mouthGroup.name = 'OriMouth';
    pHead.group.add(mouthGroup);

    const lipMat = new THREE.MeshPhysicalMaterial({ color: 0x262d38, roughness: 0.36, metalness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.28, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const cavityMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1118, roughness: 0.88, metalness: 0.15, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const seamMat = new THREE.LineBasicMaterial({ color: 0x161c26, transparent: true, opacity: 0 });
    fades.push([lipMat, 0.96, onSkin], [cavityMat, 0.98, onSkin], [seamMat, 0.72, onSkin]);

    const MCOLS = 20, MROWS = 5;
    const makeLipGeo = () => {
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array((MCOLS + 1) * (MROWS + 1) * 3);
      const idx = [];
      for (let r = 0; r < MROWS; r++) for (let c = 0; c < MCOLS; c++) {
        const a = r * (MCOLS + 1) + c, b = a + 1, d = a + (MCOLS + 1), e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      return g;
    };

    const upperGeo = makeLipGeo(), lowerGeo = makeLipGeo(), cavGeo = makeLipGeo();
    const upperMesh = new THREE.Mesh(upperGeo, lipMat); upperMesh.name = 'UpperLip';
    const lowerMesh = new THREE.Mesh(lowerGeo, lipMat); lowerMesh.name = 'LowerLip';
    const cavMesh = new THREE.Mesh(cavGeo, cavityMat); cavMesh.name = 'MouthCavity';
    const seamGeo = new THREE.BufferGeometry();
    seamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MCOLS + 1) * 3), 3));
    const seam = new THREE.Line(seamGeo, seamMat);
    mouthGroup.add(cavMesh, upperMesh, lowerMesh, seam);
    pHead.group.userData.seam = seam;

    const mouthState = { open: 0, wide: 0, smile: 0.14, openT: 0, wideT: 0, smileT: 0.14, queue: [], qT: 0 };
    const skullZ = (x, yRel) => {
      const r = interp(headProf, yRel);
      return Math.sqrt(Math.max(0.0001, r * r - x * x)) * 1.14;
    };

    function updateMouthGeometry() {
      const open = THREE.MathUtils.clamp(mouthState.open, 0, 1);
      const wide = THREE.MathUtils.clamp(mouthState.wide, -1, 1);
      const smile = THREE.MathUtils.clamp(mouthState.smile, -1, 1);
      const halfW = 0.0235 * (1 + wide * 0.18 - open * 0.08);
      const cy = -0.0565;
      const gap = open * 0.0115;

      const uPos = upperGeo.attributes.position;
      const lPos = lowerGeo.attributes.position;
      const cPos = cavGeo.attributes.position;
      const sPos = seamGeo.attributes.position;

      for (let c = 0; c <= MCOLS; c++) {
        const u = (c / MCOLS) * 2 - 1; 
        const x = u * halfW;
        const arch = Math.max(0, 1 - u * u);
        const taper = Math.pow(arch, 0.72);
        const cornerLift = smile * 0.0032 * (u * u);
        const bow = Math.exp(-Math.pow((Math.abs(u) - 0.24) / 0.22, 2)) * 0.0014;
        const midY = cy + cornerLift - 0.0012 * arch;

        const uInner = midY + gap * 0.35 * taper;
        const uOuter = uInner + 0.0018 * taper + 0.00035;
        const lInner = midY - gap * 0.82 * taper;
        const lOuter = lInner - 0.0020 * taper - 0.00035;

        sPos.setXYZ(c, x, HY + midY, skullZ(x, midY) + 0.0011);

        for (let r = 0; r <= MROWS; r++) {
          const v = r / MROWS;
          const idx = r * (MCOLS + 1) + c;
          const puff = Math.sin(v * Math.PI) * 0.0007 * taper;

          const uy = THREE.MathUtils.lerp(uInner, uOuter, v);
          uPos.setXYZ(idx, x, HY + uy, skullZ(x, uy) + 0.0004 + puff);

          const ly = THREE.MathUtils.lerp(lInner, lOuter, v);
          lPos.setXYZ(idx, x, HY + ly, skullZ(x, ly) + 0.0004 + puff);

          const ky = THREE.MathUtils.lerp(lInner + 0.0004, uInner - 0.0004, v);
          cPos.setXYZ(idx, x * 0.94, HY + ky, skullZ(x * 0.94, ky) - 0.0008);
        }
      }
      uPos.needsUpdate = true; upperGeo.computeVertexNormals();
      lPos.needsUpdate = true; lowerGeo.computeVertexNormals();
      cPos.needsUpdate = true; cavGeo.computeVertexNormals();
      sPos.needsUpdate = true;
      cavMesh.visible = open > 0.03;
      seam.visible = open < 0.08;
    }
    updateMouthGeometry();

    
    const charViseme = ch => {
      if (/[aáà]/.test(ch)) return { open: 0.78, wide: 0.15, smile: 0.12 };
      if (/[eéè]/.test(ch)) return { open: 0.45, wide: 0.55, smile: 0.28 };
      if (/[iíìy]/.test(ch)) return { open: 0.28, wide: 0.65, smile: 0.34 };
      if (/[oóò]/.test(ch)) return { open: 0.68, wide: -0.58, smile: 0.0 };
      if (/[uúùw]/.test(ch)) return { open: 0.36, wide: -0.78, smile: -0.05 };
      if (/[bmp]/.test(ch)) return { open: 0.0, wide: -0.1, smile: 0.05 };
      if (/[fv]/.test(ch)) return { open: 0.14, wide: 0.2, smile: 0.08 };
      if (/[.,!?;:]/.test(ch)) return { open: 0.0, wide: 0.0, smile: 0.14, hold: 0.18 };
      if (/\s/.test(ch)) return { open: 0.04, wide: 0.0, smile: 0.14, hold: 0.06 };
      return { open: 0.24, wide: 0.08, smile: 0.12 };
    };

    pHead.group.userData.mouth = {
      state: mouthState,
      set({ open, wide, smile } = {}) {
        if (open !== undefined) mouthState.openT = THREE.MathUtils.clamp(+open, 0, 1);
        if (wide !== undefined) mouthState.wideT = THREE.MathUtils.clamp(+wide, -1, 1);
        if (smile !== undefined) mouthState.smileT = THREE.MathUtils.clamp(+smile, -1, 1);
      },
      speak(text = '', { wps = 3.2 } = {}) {
        const str = String(text || '').toLowerCase();
        const step = 1 / Math.max(4, wps * 5.2);
        mouthState.queue = [];
        for (const ch of str) {
          const v = charViseme(ch);
          mouthState.queue.push({ ...v, dur: v.hold || step });
        }
        mouthState.queue.push({ open: 0, wide: 0, smile: 0.14, dur: 0.12 });
        mouthState.qT = 0;
      },
      stop() { mouthState.queue = []; mouthState.openT = 0; mouthState.wideT = 0; mouthState.smileT = 0.14; },
      step(dt) {
        if (mouthState.queue.length) {
          mouthState.qT += dt;
          const cur = mouthState.queue[0];
          mouthState.openT = cur.open; mouthState.wideT = cur.wide; mouthState.smileT = cur.smile;
          if (mouthState.qT >= cur.dur) { mouthState.qT -= cur.dur; mouthState.queue.shift(); }
        }
        const k = 1 - Math.exp(-Math.min(0.1, dt) * 22);
        const dO = Math.abs(mouthState.openT - mouthState.open);
        const dW = Math.abs(mouthState.wideT - mouthState.wide);
        const dS = Math.abs(mouthState.smileT - mouthState.smile);
        if (dO + dW + dS > 0.001) {
          mouthState.open += (mouthState.openT - mouthState.open) * k;
          mouthState.wide += (mouthState.wideT - mouthState.wide) * k;
          mouthState.smile += (mouthState.smileT - mouthState.smile) * k;
          updateMouthGeometry();
        }
      },
    };
    const arr = [];
    for (let i = 0; i < 160; i++) {
      const y = -0.08 + Math.random() * 0.2, a = Math.PI / 2 + (Math.random() - 0.5) * 2.6, r = interp(headProf, y) * 1.03;
      arr.push(Math.cos(a) * r, HY + y, Math.sin(a) * r * 1.14);
    }
    addPoints(pHead, arr);
  }

  
  const pNeck = makePart('neck', 'neck', V(0, 0.16, 0));
  bone(pNeck, V(0, 1.42, -0.03), V(0, 1.535, -0.01), 0.012);
  segment(pNeck, V(0, 1.43, 0), V(0, 1.53, -0.006), 0.043, 0.036, 12, { skin: 'shell' });
  for (const y of [1.455, 1.495]) addMesh(pNeck, new THREE.TorusGeometry(0.046, 0.003, 6, 40), { pos: V(0, y, -0.003), quat: Q_X90, kind: 'bright', layer: DRIVE, edges: false });
  actuators(pNeck, V(0, 1.43, 0), V(0, 1.53, -0.006), 0.026);

  
  const pTorso = makePart('torso', 'torso', V(0, 0.02, -0.07));
  const torsoProf = [[0, 1.0], [0.118, 1.0], [0.122, 1.04], [0.128, 1.1], [0.14, 1.17], [0.158, 1.24], [0.17, 1.3], [0.176, 1.35], [0.174, 1.39], [0.162, 1.42], [0.12, 1.445], [0.05, 1.455], [0, 1.455]];
  const TZ = 0.62;
  pTorso.shellProfile = { rings: torsoProf.filter(v=>v[0]>0), depth: TZ };
  const torsoMesh = lathe(pTorso, torsoProf, { seg: 24, scale: V(1, 1, TZ), contours: 10, skin: 'shell' });
  const surfZ = (x, y) => Math.sqrt(Math.max(interp(torsoProf, y) ** 2 - x * x, 0)) * TZ + 0.002;
  for (const x of [0, -0.052, 0.052]) {
    const pts = []; for (let y = 1.02; y <= (x === 0 ? 1.4 : 1.2); y += 0.01) pts.push(V(x, y, surfZ(x, y)));
    addLine(pTorso, pts, torsoMesh).scale.set(1, 1, 1 / TZ);
  }
  for (const y of [1.07, 1.12, 1.17]) {
    const pts = []; for (let x = -0.09; x <= 0.0901; x += 0.01) pts.push(V(x, y, surfZ(x, y)));
    addLine(pTorso, pts, torsoMesh).scale.set(1, 1, 1 / TZ);
  }
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.2, 1.43, 0.015), V(s * 0.11, 1.418, 0.075), V(s * 0.02, 1.405, 0.098)]);
    addLine(pTorso, c.getPoints(24));
    const pec = []; for (let i = 0; i <= 20; i++) { const x = s * (0.015 + i * 0.0065); pec.push(V(x, 1.255 - Math.sin(i / 20 * Math.PI) * 0.018, surfZ(x, 1.255) + 0.003)); }
    addLine(pTorso, pec);
    const inner = V(s * 0.025, 1.41, 0.07), outer = V(s * 0.205, 1.415, 0);
    (pTorso.clavicles ??= {})[s < 0 ? 'L' : 'R'] = { inner, bone: bone(pTorso,inner,outer,0.007) };
  }
  addMesh(pTorso, new THREE.TorusGeometry(0.048, 0.0026, 6, 56), { pos: V(0, 1.30, 0.108), kind: 'bright', edges: false });
  addMesh(pTorso, new THREE.TorusGeometry(0.058, 0.0012, 4, 56), { pos: V(0, 1.30, 0.108), kind: 'bright', edges: false });
  
  for (let i = 0; i < 7; i++) {
    const y = 1.17 + i * 0.037, r = interp(torsoProf, y) * 0.8, gap = 0.32 - i * 0.02;
    const geo = new THREE.TorusGeometry(r, 0.0045, 5, 56, Math.PI * 2 - gap * 2);
    geo.rotateZ(Math.PI / 2 + gap); geo.rotateX(Math.PI / 2);
    addMesh(pTorso, geo, { pos: V(0, y, -0.004), scale: V(1, 1, TZ), layer: FRAME, kind: 'frame', edges: false });
  }
  bone(pTorso, V(0, 1.19, 0.074), V(0, 1.41, 0.075), 0.008);
  
  {
    const zc = 0.1305;
    
    var chestWindow = new THREE.Group(); pTorso.group.add(chestWindow); pTorso.group.userData.chestWindow = chestWindow;
    const disc = new THREE.Mesh(new THREE.RingGeometry(0.0001, 0.042, 48, 8), emissive(0.50, 0.36, 0.18, onSkin, 0.9));
    disc.position.set(0, 1.30, zc); chestWindow.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.0028, 8, 64), emissive(0.22, 0.62, 0.98, onSkin, 1));
    ring.position.set(0, 1.30, zc); chestWindow.add(ring);
    var skinCoreGlow = glowSprite(0xffc070, 0.22, 0.36, onSkin); skinCoreGlow.position.set(0, 1.30, zc + 0.01); chestWindow.add(skinCoreGlow);
  }
  {
    const arr = [];
    for (let i = 0; i < 700; i++) {
      const y = 1.02 + Math.random() * 0.41, a = Math.random() * Math.PI * 2, r = interp(torsoProf, y) * 1.015;
      arr.push(Math.cos(a) * r, y, Math.sin(a) * r * TZ);
    }
    addPoints(pTorso, arr);
  }

  
  const CP = V(0, 1.30, 0.03);
  const pCore = makePart('core', 'core', V(0, 0, 0.42), V(0, 0, 0), 0xffb44a, 0xffcf7a);
  const ico = addMesh(pCore, new THREE.IcosahedronGeometry(0.04, 1), { pos: CP, edgeAngle: 1, layer: DRIVE });
  const orbits = [];
  for (let i = 0; i < 3; i++) {
    const o = addMesh(pCore, new THREE.TorusGeometry(0.058 + i * 0.009, 0.0013, 6, 72), { pos: CP, edges: false, layer: DRIVE });
    o.rotation.set(i * 1.1, i * 0.7, 0); orbits.push(o);
  }
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12), emissive(2.6, 1.9, 0.9, onLayer(DRIVE)));
  heart.position.copy(CP); pCore.group.add(heart); revealObjs.push([heart, CP.y]);
  const coreGlow = glowSprite(0xffc070, 0.3, 0.7, onLayer(DRIVE)); coreGlow.position.copy(CP); pCore.group.add(coreGlow); revealObjs.push([coreGlow, CP.y]);

  
  const pSpine = makePart('spine', 'spine', V(0, 0, -0.38));
  const spineCurve = new THREE.CatmullRomCurve3([V(0, 0.95, -0.05), V(0, 1.06, -0.033), V(0, 1.2, -0.05), V(0, 1.33, -0.066), V(0, 1.42, -0.045), V(0, 1.46, -0.005)]);
  addMesh(pSpine, new THREE.TubeGeometry(spineCurve, 60, 0.006, 6), { edges: false, kind: 'bright', layer: NERVE });
  for (let i = 0; i < 20; i++) {
    const t = i / 19, pt = spineCurve.getPoint(t), q = new THREE.Quaternion().setFromUnitVectors(UP, spineCurve.getTangent(t));
    addMesh(pSpine, new THREE.CylinderGeometry(0.019, 0.019, 0.011, 8), { pos: pt, quat: q, edgeAngle: 30, layer: FRAME, kind: 'frame' });
    addMesh(pSpine, new THREE.BoxGeometry(0.008, 0.008, 0.022), { pos: pt.clone().add(V(0, -0.004, -0.02)), quat: q, edgeAngle: 30, layer: FRAME, kind: 'frame' });
  }

  
  const pPow = makePart('power', 'power', V(0, -0.1, 0));
  const pelvisProf = [[0, 0.86], [0.09, 0.86], [0.125, 0.88], [0.135, 0.92], [0.128, 0.97], [0.118, 1.0], [0, 1.0]];
  pPow.shellProfile = { rings: pelvisProf.filter(v=>v[0]>0), depth: 0.7 };
  lathe(pPow, pelvisProf, { seg: 24, scale: V(1, 1, 0.7), contours: 3, skin: 'shell' });
  addMesh(pPow, new THREE.TorusGeometry(0.121, 0.003, 6, 64), { pos: V(0, 1.0, 0), quat: Q_X90, scale: V(1, 0.7, 1), kind: 'bright', layer: DRIVE, edges: false });
  addMesh(pPow, new THREE.BoxGeometry(0.15, 0.075, 0.055), { pos: V(0, 0.935, -0.005), edgeAngle: 10, kind: 'bright', layer: DRIVE });
  for (let i = 0; i < 5; i++) addMesh(pPow, new THREE.BoxGeometry(0.022, 0.06, 0.042), { pos: V(-0.056 + i * 0.028, 0.935, -0.005), edgeAngle: 10, layer: DRIVE });
  addMesh(pPow, new THREE.TorusGeometry(0.1, 0.005, 6, 48), { pos: V(0, 0.92, -0.005), quat: Q_X90, scale: V(1, 0.7, 1), layer: FRAME, kind: 'frame', edges: false });
  
  addMesh(pPow, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.012, 0.9725, -0.005), V(0.012, 1.05, -0.01), V(0.012, 1.2, 0.0), V(0.01, 1.27, 0.02), V(0.004, 1.295, 0.028)]), 48, 0.0035, 6), { layer: DRIVE, kind: 'bright', edges: false, pick: false });
  bone(pPow, V(-0.093, 0.875, 0), V(0.093, 0.875, 0), 0.01);
  for (const s of [-1, 1]) bone(pPow, V(s * 0.09, 0.9, -0.02), V(s * 0.093, 0.875, 0), 0.009);

  
  const fingerChains = [];   
  
  
  function phalanxSkin(r, L, s, tip) {
    const r1 = r * 0.9, dome = tip ? r1 * 0.95 : r1 * 0.4, prof = [];
    for (let i = 8; i >= 1; i--) { const a = i / 8 * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(1e-5, r1 * Math.cos(a)), -L / 2 + dome * (1 - Math.sin(a)))); }
    for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push(new THREE.Vector2(r1 + (r - r1) * t, -L / 2 + dome + t * (L - dome))); }
    prof.push(new THREE.Vector2(1e-5, L / 2));
    const geo = new THREE.LatheGeometry(prof, 24), pos = geo.attributes.position, padH = r * (tip ? 0.26 : 0.16);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rho = Math.hypot(x, z), toward = rho > 1e-6 ? -s * x / rho : 0;
      const t = THREE.MathUtils.clamp((L / 2 - y) / L, 0, 1);
      
      const along = tip ? THREE.MathUtils.smoothstep(t, 0.08, 0.45) * (1 - 0.35 * THREE.MathUtils.smoothstep(t, 0.9, 1)) : Math.sin(Math.PI * t) ** 0.7;
      pos.setX(i, x - s * padH * along * (0.5 + 0.5 * toward) ** 1.5);
    }
    geo.computeVertexNormals();
    
    
    const rows = prof.length, ring = j => Array.from({ length: 24 }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i * rows + j));
    geo.userData.prism = { n: 24, top: ring(rows - 2), bottom: ring(4) };
    return geo;
  }
  function finger(p, parent, base, len, rad, curl, splay, s, thumb = false) {
    const r0 = new THREE.Group(); r0.position.copy(base); parent.add(r0);
    if (thumb) { r0.rotation.x = -0.8; r0.rotation.z = -s * 0.35; } else r0.rotation.x = splay;
    const fr = thumb ? [0.45, 0.3, 0.25] : [0.42, 0.32, 0.26];
    let cur = r0;
    const chain = [r0]; fingerChains.push({ hand: p, chain });
    for (let i = 0; i < 3; i++) {
      const L = len * fr[i], r = rad * (1 - i * FINGER_TAPER);
      addMesh(p, new THREE.SphereGeometry(r * 1.06, 8, 6), { parent: cur, edges: false, kind: 'bright', layer: DRIVE, skin: 'shell', skinGeo: new THREE.SphereGeometry(r * 1.06, 20, 14) });
      addMesh(p, new THREE.CylinderGeometry(r * 0.35, r * 0.35, L, 4), { pos: V(0, -L / 2, 0), parent: cur, layer: FRAME, kind: 'frame', edges: false });
      addMesh(p, new THREE.CylinderGeometry(r * 0.9, r, L, 6, 1), { pos: V(0, -L / 2, 0), parent: cur, edgeAngle: 40, skin: 'shell', skinGeo: phalanxSkin(r, L, s, i === 2) });
      const nx = new THREE.Group(); nx.position.y = -L; nx.rotation.z = -s * curl * (i === 0 ? 0.6 : 1); cur.add(nx); cur = nx; chain.push(nx);
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 6), emissive(0.8, 1.8, 2.4, onLayer(SENSE)));
    cur.add(tip); revealObjs.push([tip, 0.75]);
  }
  function buildHand(p, s) {
    const g = p.group; g.rotation.z = s * 0.11;
    const fz = [0.03, 0.011, -0.008, -0.026], fl = [0.078, 0.086, 0.08, 0.064], sp = [-0.07, -0.02, 0.03, 0.09];
    
    const centreY = -0.046, centreZ = 0.004, knuckleY = -0.085;
    const thumbBase = V(-s * 0.006, -0.023, 0.038);
    const outline = new THREE.Shape();
    outline.moveTo(-0.020, 0.0355);
    outline.quadraticCurveTo(-0.031, 0.0355, -0.034, 0.019);
    outline.quadraticCurveTo(-0.037, -0.006, -0.036, -0.023);
    outline.quadraticCurveTo(-0.036, -0.0355, -0.025, -0.0355);
    outline.lineTo(0.025, -0.0355);
    outline.quadraticCurveTo(0.036, -0.0355, 0.036, -0.023);
    outline.quadraticCurveTo(0.037, -0.006, 0.034, 0.019);
    outline.quadraticCurveTo(0.031, 0.0355, 0.020, 0.0355);
    outline.closePath();
    const shell = new THREE.ExtrudeGeometry(outline, { depth: 0.016, bevelEnabled: true,
      bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 3, curveSegments: 5 });
    shell.translate(0, 0, -0.008).rotateY(Math.PI / 2);
    
    
    const palmSkin = new THREE.ExtrudeGeometry(outline, { depth: 0.012, bevelEnabled: true,
      bevelThickness: 0.007, bevelSize: 0.0045, bevelSegments: 8, curveSegments: 14 });
    palmSkin.translate(0, 0, -0.006).rotateY(Math.PI / 2);
    addMesh(p, shell, { pos: V(0, centreY, centreZ), edgeAngle: 25, skin: 'shell', skinGeo: palmSkin });
    addMesh(p, new THREE.SphereGeometry(1, 28, 18).scale(0.0085, 0.036, 0.033), { pos: V(s * 0.0065, centreY + 0.002, centreZ), edges: false, skin: 'shell' });
    addMesh(p, new THREE.SphereGeometry(1, 24, 16).scale(0.0068, 0.021, 0.0135), { pos: V(-s * 0.0085, centreY + 0.010, centreZ + 0.026), edges: false, skin: 'shell' });
    const padX = 0.0095, crown = 0.0075, padY = 0.034, padZ = 0.032;
    const cushion = new THREE.SphereGeometry(1, 28, 16).scale(crown, padY, padZ);
    addMesh(p, cushion, { pos: V(-s * padX, centreY, centreZ), edges: false, skin: 'shell' });
    p.palm = { pad: V(-s * (padX + crown), centreY, centreZ), padX, crown, padY, padZ, knuckleY,
      rim: outline.getPoints(3).map(q => V(0, centreY + q.y, centreZ - q.x)) };
    for (const z of fz) bone(p, V(0, -0.012, centreZ), V(0, knuckleY, z), 0.0035, g);
    bone(p, V(0, -0.012, 0.01), thumbBase, 0.0035, g);
    addMesh(p, new THREE.CylinderGeometry(0.009, 0.009, 0.076, 8), { pos: V(0, knuckleY, centreZ), quat: Q_X90, edgeAngle: 30, kind: 'bright', layer: DRIVE, skin: 'shell', skinGeo: new THREE.CapsuleGeometry(0.0096, 0.058, 10, 20) });
    const taxels = [];
    for (let i = 0; i < 90; i++) {
      const a = i * Math.PI * (3 - Math.sqrt(5)), r = Math.sqrt((i + 0.5) / 90);
      const ry = 0.92*r*Math.cos(a), rz = 0.92*r*Math.sin(a);
      taxels.push(-s*(padX + crown*Math.sqrt(1-ry*ry-rz*rz) + 0.0002), centreY + padY*ry, centreZ + padZ*rz);
    }
    addPoints(p, taxels);
    for (let i = 0; i < 4; i++) finger(p, g, V(0, knuckleY - 0.002, fz[i]), fl[i], i === 3 ? FINGER_R * 0.93 : FINGER_R, 0.16, sp[i], s);
    finger(p, g, thumbBase, 0.07, THUMB_R, 0.12, 0, s, true);
  }
  const J = {};
  for (const s of [-1, 1]) {
    const t = s < 0 ? 'L' : 'R';
    const SH = V(s * 0.205, 1.415, 0), EL = V(s * 0.255, 1.135, -0.02), WR = V(s * 0.285, 0.875, 0.015);
    const HP = V(s * 0.093, 0.875, 0), KN = V(s * 0.098, 0.48, 0.012), AN = V(s * 0.1, 0.08, -0.012);
    J[t] = { SH, EL, WR, HP, KN, AN };

    const pU = makePart('armU' + t, 'arm', V(s * 0.22, 0.06, 0));
    bone(pU, SH, EL, 0.011);
    addMesh(pU, new THREE.SphereGeometry(0.058, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), {
      pos: SH.clone().add(V(s * 0.012, 0.004, 0)), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -s * 0.35), edgeAngle: 15,
      skin: 'shell', skinGeo: new THREE.SphereGeometry(0.052, 36, 24)
    });
    joint(pU, SH, 0.042);
    actuators(pU, SH, EL);
    segment(pU, SH, EL, 0.046, 0.036, 10, { skin: 'shell' });
    joint(pU, EL, 0.034, Q_Y90);
    limbSkin(pU, SH, EL, 0.046, 0.036, 150);

    const pF = makePart('armF' + t, 'arm', V(s * 0.34, -0.02, 0.02));
    bone(pF, EL, WR, 0.009);
    actuators(pF, EL, WR, 0.019);
    segment(pF, EL, WR, 0.036, 0.027, 10, { skin: 'shell' });
    joint(pF, WR, 0.024);
    limbSkin(pF, EL, WR, 0.036, 0.027, 120);

    const pH = makePart('hand' + t, 'hand', V(s * 0.48, -0.06, 0.06), WR);
    buildHand(pH, s);
    J[t].hand = pH;

    const pT = makePart('legU' + t, 'leg', V(s * 0.1, -0.1, 0));
    bone(pT, HP, KN, 0.014);
    joint(pT, HP, 0.05);
    actuators(pT, HP, KN, 0.032);
    segment(pT, HP, KN, 0.062, 0.044, 12, { skin: 'shell' });
    limbSkin(pT, HP, KN, 0.062, 0.044, 170);

    const pS = makePart('legL' + t, 'leg', V(s * 0.13, -0.22, 0));
    bone(pS, KN, AN, 0.012);
    joint(pS, KN, 0.043, Q_Y90);
    actuators(pS, KN, AN, 0.024);
    addMesh(pS, new THREE.SphereGeometry(0.026, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), {
      pos: KN.clone().add(V(0, 0, 0.03)), quat: Q_X90, edgeAngle: 15, kind: 'bright', skin: 'shell',
      skinGeo: new THREE.SphereGeometry(0.0262, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    });
    segment(pS, KN, AN, 0.043, 0.03, 12, { skin: 'shell' });
    limbSkin(pS, KN, AN, 0.043, 0.03, 130);

    const pFt = makePart('foot' + t, 'foot', V(s * 0.15, -0.3, 0.08));
    bone(pFt, AN, V(s * 0.1, 0.02, 0.15), 0.009);
    joint(pFt, AN, 0.03, Q_Y90);
    addMesh(pFt, new THREE.BoxGeometry(0.082, 0.05, 0.16, 2, 1, 3), { pos: V(s * 0.1, 0.032, 0.03), edgeAngle: 10, skin: 'shell', skinGeo: new RoundedBoxGeometry(0.082, 0.05, 0.16, 5, 0.02) });
    addMesh(pFt, new THREE.BoxGeometry(0.078, 0.026, 0.06, 2, 1, 1), { pos: V(s * 0.1, 0.016, 0.135), edgeAngle: 10, skin: 'shell', skinGeo: new RoundedBoxGeometry(0.078, 0.026, 0.06, 4, 0.011) });
    const sole = []; for (let i = 0; i < 64; i++) sole.push(s * 0.1 + ((i % 4) - 1.5) * 0.017, 0.004, -0.04 + Math.floor(i / 4) * 0.0135);
    addPoints(pFt, sole);
  }

  
  const nerves = new THREE.Group(); root.add(nerves);
  function nerve(pts, r = 0.0026, seg = 140) {
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 5);
    const m = new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, uReveal: G.uReveal, uNerve: G.uNerve, uOff: { value: Math.random() } },
      vertexShader: NERVE_V, fragmentShader: NERVE_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    nerves.add(new THREE.Mesh(geo, m));
  }
  nerve([CP, V(0, 1.4, 0.0), V(0, 1.48, -0.008), V(0, 1.56, 0.0), V(0, 1.63, 0.02)]);
  for (const {socket} of eyes.units) {
    const plug=socket.position.clone(); plug.z-=0.017;
    nerve([V(0,1.6,0.011),V(plug.x,plug.y-0.012,plug.z-0.014),plug]);
  }
  
  nerve([V(0, 1.30, -0.062), V(0, 1.30, -0.03), V(0, 1.30, 0.0), CP]);
  root.updateMatrixWorld(true);
  const toRoot = (o, local = V(0, 0, 0)) => root.worldToLocal(o.localToWorld(local.clone()));
  for (const s of [-1, 1]) {
    const j = J[s < 0 ? 'L' : 'R'];
    
    const hub = toRoot(j.hand.group, V(0, j.hand.palm.pad.y, j.hand.palm.pad.z));
    nerve([CP, V(s * 0.08, 1.38, 0.0), j.SH, j.EL, j.WR, hub]);
    for (const { hand, chain } of fingerChains) {
      if (hand !== j.hand) continue;
      const pts = chain.map(g => toRoot(g));
      const tip = pts.pop();
      nerve([hub, hub.clone().lerp(pts[0], 0.5), ...pts, tip], 0.0011, 48);
    }
    nerve([CP, V(s * 0.02, 1.15, -0.02), V(s * 0.05, 0.98, -0.01), j.HP, j.KN, j.AN, V(s * 0.1, 0.03, 0.08)]);
    nerve([CP, V(s * 0.06, 1.25, 0.06), V(s * 0.09, 1.18, 0.055), V(s * 0.09, 1.05, 0.045)]);
  }

  
  
  
  const powerLine = (pts, r = 0.003) => addMesh(pPow, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, r, 6), { layer: DRIVE, kind: 'bright', edges: false, pick: false });
  for (const s of [-1, 1]) {
    const j = J[s < 0 ? 'L' : 'R'], back = d => V(0, 0, -d);
    powerLine([V(s * 0.05, 0.9725, -0.01), V(s * 0.06, 1.1, -0.025), V(s * 0.09, 1.3, -0.035), V(s * 0.15, 1.395, -0.02),
      V(s * 0.175, 1.41, -0.015), j.SH.clone().add(back(0.02)), j.EL.clone().add(back(0.02)), j.WR.clone().add(back(0.02))]);
    powerLine([V(s * 0.075, 0.94, 0), V(s * 0.082, 0.915, 0.025), V(s * 0.093, 0.89, 0.012),
      j.HP.clone().add(back(0.025)), j.KN.clone().add(back(0.025)), j.AN.clone().add(back(0.025))]);
  }

  
  
  const pCool = makePart('cooling', 'cooling', V(0, -0.05, 0.25), V(0, 0, 0), 0x4fe3c9, 0x7ff0dc);
  {
    const R = 0.085, ring = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; ring.push(V(Math.cos(a) * R, CP.y + Math.sin(a) * R, CP.z)); }
    addMesh(pCool, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 128, 0.0028, 6, true), { layer: DRIVE, edges: false });
    for (const s of [-1, 1]) {
      const top = V(s * 0.03, CP.y - Math.sqrt(R * R - 0.03 * 0.03), CP.z);
      addMesh(pCool, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([top, V(s * 0.035, 1.15, 0.025), V(s * 0.035, 1.03, 0.012), V(s * 0.035, 0.977, 0.005)]), 64, 0.0025, 6), { layer: DRIVE, edges: false });
    }
    addMesh(pCool, new THREE.BoxGeometry(0.13, 0.005, 0.05), { pos: V(0, 0.975, -0.005), layer: DRIVE, edgeAngle: 10 });
  }

  const pres = new Array(6).fill(0);
  const beat = t => { const p = t % 1.15; return Math.exp(-(((p - 0.1) / 0.045) ** 2)) + 0.6 * Math.exp(-(((p - 0.32) / 0.055) ** 2)); };
  G.uReveal.value = 100; G.uScan.value = -10;
  function update(t, dt, depth, xray = 0, explosion = 0) {
    G.uTime.value = t;
    for (let i = 0; i < 6; i++) pres[i] = i === 0 ? 1 : clamp01(depth - (i - 1));
    const f5 = pres[SKIN];
    for (let i = 0; i < 6; i++) LF[i].value = i === SHELL ? pres[i] * (1 - f5) : (i === SKIN ? f5 : pres[i]);
    G.uXray.value = xray;
    G.uNerve.value = (1 - explosion) * (0.7 + 0.7 * xray) * LF[NERVE].value;
    const solid = f5 > 0.995;
    for (const p of parts) for (const m of Object.values(p.skinMats)) {
      m.opacity = f5 * (solid ? 1 : 0.85);
      if (m.transparent === solid) { m.transparent = !solid; m.depthWrite = solid; m.needsUpdate = true; }
    }
    const hideInternal = solid && xray < 0.01;
    for (const s of skinMeshes) s.visible = f5 > 0.002;
    for (const m of layerMeshes) if (!m.userData.hasSkin) m.visible = hideInternal ? false : LF[m.userData.layer].value > 0.002;
    nerves.visible = !hideInternal;
    for (const [mat, base, fn] of fades) mat.opacity = base * fn();
    const br = Math.sin(t * 1.25);
    torsoMesh.scale.set(1 + br * 0.006, 1, TZ * (1 + br * 0.015));
    pHead.group.rotation.y = Math.sin(t * 0.37) * 0.05;
    const b = beat(t);
    heart.scale.setScalar(1 + b * 0.55);
    coreGlow.scale.setScalar(0.24 + b * 0.14); coreGlow.material.opacity *= 0.65 + b * 0.5;
    skinCoreGlow.scale.setScalar(0.15 + b * 0.04); skinCoreGlow.material.opacity *= 0.32 + b * 0.16;
    ico.rotation.set(t * 0.35, t * 0.6, 0);
    orbits.forEach((o, i) => { o.rotation.x += dt * (0.4 + i * 0.25); o.rotation.y += dt * (0.3 - i * 0.18); });
    eyes.setLayer(G.uReveal.value > HY + 0.018 ? LF[SENSE].value : 0);
  }
  return { update, root, parts, partByKey, skinMeshes, J, pHead, eyes, nerves, fingerChains,
    conn: [], G, LF, GLOW, pres, pickables, revealObjs };
}


function buildOptics(head, headY, skullRadius, skullSkin, visorSkin) {
  const spacing = 0.030, height = 0.018, depth = 0.073, radius = 0.0154;
  const irisRadius = 0.0080, pupilMin = 0.00320, pupilMax = 0.0050;
  const rimZ = Math.sqrt(radius * radius - irisRadius * irisRadius);
  const { clamp, lerp, smoothstep } = THREE.MathUtils;
  const housing = new THREE.Group(); housing.name = 'Stereo optics'; head.add(housing);
  const units = [], materials = [];
  function visorRadius(y) { return smax(skullRadius(y)+0.0012,Math.sqrt(0.0848**2-y*y),0.0015); }
  function faceZ(x,y) { return 1.14*Math.sqrt(Math.max(0,visorRadius(y)**2-x*x)); }
  
  const skullPos = skullSkin.attributes.position;
  for (let i=0;i<skullPos.count;i++) {
    const x=skullPos.getX(i),y=skullPos.getY(i),z=skullPos.getZ(i);
    const d=Math.hypot((Math.abs(x)-spacing)/0.023,(y-height)/0.016);
    if (z>0 && d<1) skullPos.setZ(i,lerp(Math.min(z,(depth-0.004)/1.14),z,smoothstep(d,0.76,1)));
  }
  skullPos.needsUpdate = true;
  function physical(options) {
    const mat = new THREE.MeshPhysicalMaterial(options);
    materials.push({ mat, opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite });
    return mat;
  }
  function mount(parent, name, geo, mat) {
    const mesh = new THREE.Mesh(geo, mat); mesh.name = name; parent.add(mesh); return mesh;
  }
  
  function surface(cols, rows, point, reverse = false, moving = false, splitRow = -1) {
    function shape(travel) {
      const pos = [], uv = [], colors = [], idx = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
        const p = point(i / cols, j / rows, travel);
        pos.push(p.x, p.y, p.z);
        if (p.uv) uv.push(...p.uv);
        if (p.color) colors.push(p.color.r, p.color.g, p.color.b);
        if (i === cols || j === rows || j === splitRow) continue;
        const a = j * (cols + 1) + i, b = a + cols + 1;
        if (reverse) idx.push(a,b,a+1, a+1,b,b+1);
        else idx.push(a,a+1,b, a+1,b+1,b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      if (colors.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    const g = shape(0);
    if (moving) {
      const end = shape(1);
      for (const attr of ['position','normal']) g.morphAttributes[attr] = [end.attributes[attr]];
    }
    return g;
  }
  
  const portWidth=0.0159, columns=[-0.067];
  function span(end,count,rounded=false) {
    const start=columns.at(-1);
    for (let i=1;i<=count;i++) columns.push(lerp(start,end,rounded?(1-Math.cos(Math.PI*i/count))/2:i/count));
  }
  span(-spacing-portWidth,24); span(-spacing+portWidth,60,true); span(spacing-portWidth,32);
  span(spacing+portWidth,60,true); span(0.067,24);
  const rows=15, band=surface(columns.length-1,2*rows+1,(u,v)=>{
    const col=columns[Math.round(u*(columns.length-1))], across=(Math.abs(col)-spacing)/portWidth;
    const arch=Math.max(0,1-across*across)**0.72, seam=height+0.0008*clamp(across,-1,1);
    const row=Math.round(v*(2*rows+1)), top=0.0316+0.0018*Math.exp(-((Math.abs(col)-spacing)**2)/0.00028);
    const y=row<=rows ? lerp(-0.0008,seam-0.0082*arch,row/rows) : lerp(seam+0.0096*arch,top,(row-rows-1)/rows);
    const x=col+Math.sign(col)*(visorRadius(y)*Math.sin(0.95)-0.067)*smoothstep(Math.abs(col),0.049,0.067);
    return {x,y,z:faceZ(x,y)/1.14};
  },false,false,rows);
  const bp=band.attributes.position, bn=band.attributes.normal, normal=new THREE.Vector3();
  for(let i=0;i<bp.count;i++) {
    const y=bp.getY(i), r=visorRadius(y), slope=(visorRadius(y+0.0001)-visorRadius(y-0.0001))/0.0002;
    normal.set(bp.getX(i),-r*slope,bp.getZ(i)).normalize(); bn.setXYZ(i,normal.x,normal.y,normal.z);
  }
  visorSkin.geometry=band;
  
  const size = 256, pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (2*i+1)/size-1, y = (2*j+1)/size-1, r = Math.hypot(x,y), a = Math.atan2(y,x);
    const twist = a + 0.030*Math.sin(6*a+3*r) + 0.019*Math.sin(13*a-4*r);
    const fibre = 0.47*Math.sin(73*twist+5*r) + 0.32*Math.sin(109*twist-4*r) + 0.21*Math.sin(167*a+9*r);
    const collar = 0.55 + 0.032*Math.sin(15*a) + 0.017*Math.sin(23*a+0.8);
    const gold = Math.exp(-((r-collar)**2)/0.002) + 0.52*Math.exp(-((r-0.79)**2)/0.011);
    const edge = (0.35+0.65*smoothstep(r,0.393,0.45)) * (1-0.78*smoothstep(r,0.84,0.995));
    const fleck = 0.87+0.13*Math.sin(17*twist+Math.sin(29*a-3*r));
    const k = 4*(j*size+i);
    pixels[k] = clamp((163 + 62*gold + 35*fibre)*edge*fleck,0,255);
    pixels[k+1] = clamp((107 + 53*gold + 32*fibre)*edge*fleck,0,255);
    pixels[k+2] = clamp((45 + 27*gold + 18*fibre)*edge*fleck,0,255);
    pixels[k+3] = 255;
  }
  const map = new THREE.DataTexture(pixels,size,size);
  map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
  const sclera = physical({ color: 0xbcb9a8, roughness: 0.39, metalness: 0.06, clearcoat: 0.22 });
  const amber = physical({ map, emissive: 0xffebcb, emissiveMap: map, emissiveIntensity: 0.48, roughness: 0.83 });
  const pupil = physical({ color: 0x070605, roughness: 0.91, specularIntensity: 0.12 });
  
  const glass = physical({ color: 0x000000, roughness: 0.16, specularIntensity: 0.42,
    transparent: true, opacity: 0.012, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const lidFinish = physical({ vertexColors: true, metalness: 0.18, roughness: 0.42, specularIntensity: 0.36, clearcoat: 0.14, clearcoatRoughness: 0.32 });
  
  const toHead = {value:new THREE.Matrix4()}, upperTravel = {value:new THREE.Vector2()};
  for (const material of [sclera,amber]) material.onBeforeCompile = shader => {
    shader.uniforms.uOpticToHead = toHead; shader.uniforms.uUpperLids = upperTravel;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nuniform mat4 uOpticToHead; varying vec2 vOptic;')
      .replace('#include <project_vertex>',`#include <project_vertex>
        vOptic=(uOpticToHead*modelMatrix*vec4(transformed,1.)).xy-vec2(0.,${headY+height});`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform vec2 uUpperLids; varying vec2 vOptic;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float u=(abs(vOptic.x)-${spacing})/.01445, arch=max(0.,1.-u*u);
        float top=.0008*u-.00135*arch+.00815*(1.-.10*u)*pow(arch,.73)*(1.-mix(uUpperLids.x,uUpperLids.y,step(0.,vOptic.x)));
        float lidShade=mix(.43,1.,smoothstep(-.0004,.0058,top-vOptic.y))*(1.-.24*smoothstep(.52,1.,abs(u)));
        diffuseColor.rgb*=lidShade;`)
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=lidShade;');
  };
  const lidStops = [0,0.065,0.15,0.33,0.70,1];
  const lidColors = [0x242528,0x716c60,0x313841,0x19212a,0x0c131b,0x070b11].map(h => new THREE.Color(h));
  const opening = Math.asin(irisRadius/radius);
  const globeGeo = new THREE.SphereGeometry(radius,64,36,0,Math.PI*2,opening,Math.PI-opening);
  globeGeo.rotateX(Math.PI/2);
  const lensGeo = surface(64,14,(u,v) => {
    const a = Math.PI*2*u, r = irisRadius*v;
    return {x:r*Math.cos(a),y:r*Math.sin(a),z:Math.sqrt(radius*radius-r*r)+0.00055*(1-v*v)**2};
  },true);
  const pupilGeo = new THREE.CircleGeometry(pupilMax+0.0019,64);
  for (const side of [-1,1]) {
    const socket = new THREE.Group(); socket.position.set(side*spacing,headY+height,depth);
    socket.name = side>0 ? 'Left eye socket' : 'Right eye socket'; housing.add(socket);
    const globe = new THREE.Group(); globe.name = 'Optical axis'; socket.add(globe);
    mount(globe,'Porcelain globe',globeGeo,sclera);
    const irisGeo = surface(64,10,(u,v,travel) => {
      const a = 2*Math.PI*u, r = lerp(lerp(pupilMin,pupilMax,travel),irisRadius,v);
      const t = lerp(pupilMin/irisRadius,1,v), phi = a+side*0.73;
      return {x:r*Math.cos(a),y:r*Math.sin(a),z:rimZ-0.00072*(1-v)**2,
        uv:[0.5+0.5*t*Math.cos(phi),0.5+0.5*t*Math.sin(phi)]};
    },true,true);
    const iris = mount(globe,'Amber iris',irisGeo,amber);
    mount(globe,'Recessed pupil',pupilGeo,pupil).position.z = rimZ-0.00155;
    mount(globe,'Corneal lens',lensGeo,glass);
    const lids = [];
    for (const upper of [true,false]) {
      const geo = surface(52,16,(u,v,closed) => {
        const across = 2*u-1, arch = Math.max(0,1-across*across);
        const seam = 0.0008*side*across - 0.00135*arch;
        const gap = (upper ? 0.00815*(1-0.10*side*across) : -0.0048*(1+0.10*side*across))*arch**0.73;
        const innerY = seam + gap*(1-closed) + (upper ? -1 : 1)*0.00006*closed*arch;
        const x = lerp(0.01445,0.0202,v)*across;
        const y = lerp(innerY,0.0008*side*across+(upper?0.0166:-0.0166)*Math.sqrt(arch),v);
        const z0 = faceZ(x+side*spacing,y+height)-depth;
        const ball = Math.sqrt(Math.max(0,radius*radius-x*x-y*y));
        const lidZ = smax(ball+0.00118+0.0003*Math.sin(v*Math.PI),
          z0 - 0.0024*(1-smoothstep(v,0.32,0.73)) + 0.0008 - 0.0024*smoothstep(v,0.72,1), 0.0028);
        const pu=x/portWidth, edge=0.0008*side*pu+(upper?0.0096:-0.0082)*Math.max(0,1-pu*pu)**0.72;
        const inside=Math.min(portWidth-Math.abs(x),upper?edge-y:y-edge);
        const z=Math.max(ball+0.00118,lerp(z0-0.0014,lidZ,smoothstep(inside,-0.0014,0.0023)));
        const n = lidStops.findIndex((s,i) => i>0 && v<=s);
        const mix = (v-lidStops[n-1])/(lidStops[n]-lidStops[n-1]);
        return {x,y,z,color:lidColors[n-1].clone().lerp(lidColors[n],mix)};
      },!upper,true);
      lids.push(mount(socket,upper?'Upper lid':'Lower lid',geo,lidFinish));
    }
    units.push({ socket, globe, iris, lids });
  }
  let lastAlpha = -1;
  function setLayer(alpha) {
    if (alpha === lastAlpha) return;
    lastAlpha = alpha; housing.visible = alpha>0.002;
    for (const {mat,opacity,transparent,depthWrite} of materials) {
      const fading = alpha<0.995;
      mat.opacity = opacity*alpha; mat.depthWrite = depthWrite && !fading;
      if (mat.transparent !== (transparent || fading)) { mat.transparent = transparent || fading; mat.needsUpdate = true; }
      if (mat === glass) mat.specularIntensity = 0.42*alpha;
    }
  }
  const localTarget = new THREE.Vector3();
  let seed = 3761, blinkTime = -3.5, fixationTime = 1.0, idleYaw = 0, idlePitch = 0, dilation = 0.46;
  function random() { seed = (Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296; }
  function update(dt, target = null, light = 1) {
    blinkTime += dt; fixationTime -= dt;
    if (blinkTime>0.205) blinkTime = -(2.8+random()*4.1);
    const blink = blinkTime<0.072 ? smoothstep(blinkTime,0,0.072) : 1-smoothstep(blinkTime,0.091,0.205);
    if (fixationTime<=0) {
      fixationTime = 0.85+2.5*random();
      idleYaw = (random()-0.5)*0.095; idlePitch = (random()-0.5)*0.048;
    }
    const want = 1-smoothstep(light,0.09,1.35);
    dilation += (want-dilation)*(1-Math.exp(-dt*(want<dilation?4.2:1.5)));
    head.updateWorldMatrix(true,false); toHead.value.copy(head.matrixWorld).invert();
    if (target) localTarget.copy(target).applyMatrix4(toHead.value);
    const settle = 1-Math.exp(-dt*24);
    for (const {socket,globe,iris,lids} of units) {
      let yaw = idleYaw, pitch = idlePitch;
      if (target) {
        const dx=localTarget.x-socket.position.x, dy=localTarget.y-socket.position.y, dz=localTarget.z-socket.position.z;
        yaw = clamp(Math.atan2(dx,dz)+0.035*idleYaw,-0.69,0.69);
        pitch = clamp(-Math.atan2(dy,Math.hypot(dx,dz))+0.035*idlePitch,-0.52,0.72);
      }
      globe.rotation.set(lerp(globe.rotation.x,pitch,settle),lerp(globe.rotation.y,yaw,settle),0,'YXZ');
      iris.morphTargetInfluences[0] = dilation;
      const upper = lerp(clamp(globe.rotation.x*0.34,-0.10,0.23),1,blink);
      lids[0].morphTargetInfluences[0] = upper;
      lids[1].morphTargetInfluences[0] = lerp(clamp(-globe.rotation.x*0.15,-0.10,0.07),1,blink);
      upperTravel.value.setComponent(socket.position.x<0 ? 0 : 1, upper);
    }
  }
  return { units, update, setLayer };
}

function pivotAt(parent, world) {
  const g = new THREE.Group(); parent.add(g); parent.updateMatrixWorld(true);
  g.position.copy(parent.worldToLocal(world.clone())); g.updateMatrixWorld(true); return g;
}

function bindRig(ori, explodable) {
  const { root, partByKey, J, pHead } = ori;
  const separatePieces = [];
  function attachPiece(joint, piece, part) {
    joint.attach(piece);
    if (explodable) separatePieces.push({ object: piece, part });
  }
  
  
  const pelvisFrame = new THREE.Group(), lumbarFrame = new THREE.Group(), hipCarriage = new THREE.Group();
  root.add(pelvisFrame,lumbarFrame); pelvisFrame.add(hipCarriage);
  pelvisFrame.name='pelvis pitch and roll'; lumbarFrame.name='lumbar flex';
  const WAIST_HINGE=V(0,1.02,-.015), HIP_CENTRE=J.L.HP.clone().lerp(J.R.HP,.5);
  for (const key of ['torso','neck','core','spine','cooling']) lumbarFrame.attach(partByKey[key].group);
  
  
  for (const m of [...partByKey.spine.group.children]) {
    if (m.isMesh && m.geometry.type !== 'TubeGeometry' && m.position.y < WAIST_HINGE.y + 0.01) {
      attachPiece(pelvisFrame, m, partByKey.spine);
    }
  }
  pelvisFrame.attach(partByKey.power.group);
  for (const group of ori.conn) pelvisFrame.attach(group);
  const rig = {};
  const TOE = V(0, -0.06, 0.17);
  for (const t of ['L', 'R']) {
    const j = J[t], s = t === 'L' ? -1 : 1;
    
    const hip = pivotAt(hipCarriage, j.HP); hip.rotation.order = 'YZX'; hip.attach(partByKey['legU' + t].group);
    const knee = pivotAt(hip, j.KN); knee.attach(partByKey['legL' + t].group);
    const ankle = pivotAt(knee, j.AN); ankle.attach(partByKey['foot' + t].group);
    const collar=partByKey.torso.clavicles[t], clavicle=pivotAt(lumbarFrame,collar.inner);
    clavicle.rotation.order='ZYX'; attachPiece(clavicle, collar.bone, partByKey.torso);
    const sh = pivotAt(clavicle, j.SH); sh.rotation.order = 'ZXY'; sh.attach(partByKey['armU' + t].group);
    const el = pivotAt(sh, j.EL); el.rotation.order = 'ZXY';
    const foreRoll = new THREE.Group(); el.add(foreRoll); foreRoll.attach(partByKey['armF' + t].group);
    const wr = pivotAt(foreRoll, j.WR); wr.attach(partByKey['hand' + t].group);
    rig[t] = { s, hip, knee, ankle, clavicle, sh, el, foreRoll, wr,
      L1: j.KN.distanceTo(j.HP), L2: j.AN.distanceTo(j.KN), La: j.EL.distanceTo(j.SH), Lb: j.WR.distanceTo(j.EL),
      th0: Math.atan2(j.KN.z - j.HP.z, j.HP.y - j.KN.y), sh0: Math.atan2(j.AN.z - j.KN.z, j.KN.y - j.AN.y),
      rest: V(j.AN.x, 0, j.AN.z), ankleH: j.AN.y,
      dir: { thigh: j.KN.clone().sub(j.HP).normalize(), shin: j.AN.clone().sub(j.KN).normalize(), foot: TOE.clone().normalize(),
        upper: j.EL.clone().sub(j.SH).normalize(), fore: j.WR.clone().sub(j.EL).normalize(), hand: V(0, -1, 0) } };
  }
  const neck = pivotAt(lumbarFrame, V(0, 1.53, 0)); neck.attach(pHead.group);
  const PIVOTS = [neck, ...['L', 'R'].flatMap(t => ['hip', 'knee', 'ankle', 'clavicle', 'sh', 'el', 'wr'].map(k => rig[t][k]))];
  root.updateWorldMatrix(true, true);
  if (explodable) {
    const assembly = ori.parts.map(part => ({ object: part.group, part })).concat(separatePieces);
    const positions = assembly.map(({ object, part }) => ({ object, rest: object.position.clone(), offset: part.explode }));
    ori.setExplosion = amount => {
      for (const { object, rest, offset } of positions) object.position.copy(rest).addScaledVector(offset, amount);
    };
  }
  return { pelvisFrame, lumbarFrame, hipCarriage, WAIST_HINGE, HIP_CENTRE, rig, TOE, neck, PIVOTS };
}

function bindFingers({ partByKey, fingerChains, rig }) {
  const FING = {};
  for (const t of ['L', 'R']) {
    const hand = partByKey['hand' + t];
    const list = fingerChains.filter(f => f.hand === hand).map(({ chain }, i) => ({
      name: FNAMES[i], chain, thumb: i === 4,
      rest: { x: chain[0].rotation.x, y: chain[0].rotation.y, z: chain[0].rotation.z, z1: chain[1].rotation.z, z2: chain[2].rotation.z } }));
    const thumb = list.find(f => f.thumb), base = thumb.chain[0];
    thumb.chain[2].rotation.order = 'ZYX'; 
    
    const thumbRoll = new THREE.Group();
    thumbRoll.add(...base.children.slice()); base.add(thumbRoll);
    FING[t] = { s: rig[t].s, list, thumbRoll, thumbRollDeg: 0, thumbRollTarget: 0, thumbSeat: 0, thumbSeatTarget: 0,
      forearmDeg: 0, forearmTarget: 0, tipBend: {}, tipBendTarget: {}, curl: Object.fromEntries(FNAMES.map(n => [n, 0.12])),
      target: Object.fromEntries(FNAMES.map(n => [n, 0.12])), handoffs: new Map(), spread: 1, spreadT: 1, oppose: 0, opposeT: 0, rate: 6 };
  }
  return FING;
}

 




function buildBodySurface(ori, surfaceParent, surfaceMaterial, coverPanel) {
  const { root, J, partByKey, pelvisFrame, lumbarFrame, rig } = ori;
  const PIT_Y = 1.365, PIT_S = 0.035;
  const ARM_GAP = 0.013;   
  const LIMB_BANDS = true;   
  const SHOULDER_BAND = true;   
  const bones = [pelvisFrame, lumbarFrame];
  for (const t of ['L', 'R']) bones.push(rig[t].sh, rig[t].foreRoll, rig[t].hip, rig[t].knee, rig[t].ankle);
  const bindInv = bones.map(b => b.matrixWorld.clone().invert());
  const uBones = { value: bones.map(() => new THREE.Matrix4()) }, uBreath = { value: 0 };
   
  const PAIRS = { list: [[2, 1], [7, 1], [3, 2], [8, 7]], q: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 1)) }, t: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, p: { value: [] },
    on: { value: 1 }, rel: new THREE.Matrix4(), qq: new THREE.Quaternion(), pp: new THREE.Vector3(), ss: new THREE.Vector3() };
  PAIRS.p.value = PAIRS.list.map(([c]) => bones[c].getWorldPosition(new THREE.Vector3()));

  
  const sec = [
    [0.826, 0.120, 0.070], [0.856, 0.142, 0.079], [0.884, 0.150, 0.083], [0.920, 0.153, 0.090], [0.970, 0.146, 0.090], [1.020, 0.138, 0.090],
    [1.060, 0.139, 0.092], [1.110, 0.144, 0.097], [1.170, 0.153, 0.105], [1.240, 0.166, 0.116], [1.300, 0.178, 0.124],
    [1.350, 0.186, 0.124], [1.390, 0.196, 0.112], [1.420, 0.190, 0.090], [1.448, 0.124, 0.066], [1.470, 0.052, 0.048], [1.535, 0.040, 0.040],
  ].map(([y, rx, rz]) => ({ y, rx, rz }));
  const n = sec.length, tang = k => sec.map((q, i) => (i === 0 || i === n - 1) ? 0 : (sec[i+1][k] - sec[i-1][k]) / (sec[i+1].y - sec[i-1].y));
  const mX = tang('rx'), mZ = tang('rz'), ring = { x: 0, y: 0, z: 0, rx: 0, ry: 0.02, rz: 0 };
  function trunk(x, y, z) {
    const yc = Math.min(Math.max(y, sec[0].y), sec[n-1].y);
    let i = 0; while (i < n - 2 && yc > sec[i+1].y) i++;
    const A = sec[i], B = sec[i+1], h = B.y - A.y, t = (yc - A.y) / h, t2 = t*t, t3 = t2*t;
    const h00 = 2*t3 - 3*t2 + 1, h10 = (t3 - 2*t2 + t) * h, h01 = 3*t2 - 2*t3, h11 = (t3 - t2) * h;
    ring.rx = h00*A.rx + h10*mX[i] + h01*B.rx + h11*mX[i+1];
    ring.rz = h00*A.rz + h10*mZ[i] + h01*B.rz + h11*mZ[i+1];
    ring.y = yc;
    return sdEllipsoid(x, y, z, ring);
  }
  
  const SH = J.R.SH, EL = J.R.EL, WR = J.R.WR, HP = J.R.HP, KN = J.R.KN, AN = J.R.AN;
  const delt = { x: SH.x - 0.014, y: SH.y - 0.008, z: 0, rx: 0.046, ry: 0.052, rz: 0.050 };
  const lowerPelvis = { x: 0, y: .878, z: .002, rx: .146, ry: .078, rz: .084 };
  const calf = { x: KN.x + 0.001, y: 0.345, z: -0.016, rx: 0.052, ry: 0.115, rz: 0.058 };
  const heel = { x: AN.x, y: 0.045, z: -0.02, rx: 0.036, ry: 0.046, rz: 0.045 }, fore = { x: AN.x, y: 0.03, z: 0.075, rx: 0.042, ry: 0.03, rz: 0.095 };
  const glute = { x: .064, y: .916, z: -.045, rx: .078, ry: .086, rz: .066 };
  function pelvicX(x, y) {
    if (y <= .745 || y >= 1 || x <= .072) return x;
    
    return x + .006 * sstep(.072, .151, x) * sstep(.745, .851, y) * (1 - sstep(.915, 1.0, y));
  }
  
  function roundedMidline(x, width) {
    if (x >= width) return x;
    const t = x / width;
    return x * t * (2 - t);
  }
  const part = {
    armU: (x, y, z) => smin(sdEllipsoid(x, y, z, delt), sdTaperedCapsule(x, y, z, SH, EL, 0.052, 0.042), 0.03),
    armF: (x, y, z) => sdTaperedCapsule(x, y, z, EL, WR, 0.044, 0.030),
    thigh: (x, y, z) => sdTaperedCapsule(roundedMidline(pelvicX(x, y), .030 * sstep(.748, .802, y)), y, z, HP, KN, .079, .056),
    shin: (x, y, z) => smin(sdTaperedCapsule(x, y, z, KN, AN, 0.054, 0.036), sdEllipsoid(x, y, z, calf), 0.025),
    foot: (x, y, z) => smax(smin(sdEllipsoid(x, y, z, heel), sdEllipsoid(x, y, z, fore), 0.03), 0.003 - y, 0.006),
  };
  
  const trapA = { x: 0.030, y: 1.478, z: -0.012 }, trapB = { x: 0.168, y: 1.428, z: -0.006 };
  function core(x, y, z) {
    x = pelvicX(x, y);
    let d = trunk(x, y, z);
    if (y < .898) {
      
      const drop = .012 * sstep(0, .080, x) * (1 - sstep(.829, .890, y));
      const bowl = sdEllipsoid(x, y + drop, z, lowerPelvis);
      d = bowl + (d - bowl) * sstep(.852, .898, y);
    }
    const rearX = roundedMidline(x, .044) + .007 * (1 - sstep(0, .044, x));
    d = smin(d, sdEllipsoid(rearX, y, z, glute), .044);
    return smin(d, sdTaperedCapsule(x, y, z, trapA, trapB, .030, .036), .03);
  }
  function sdf(px, py, pz) {
    const x = Math.abs(px);
    let d = core(x, py, pz);
    
     
    const dAU = part.armU(x, py, pz);
    if (ARM_GAP > 0) d = smax(d, ARM_GAP * sstep(PIT_Y + 0.03, PIT_Y, py) - dAU, 0.004);    
    d = smin(d, dAU, ARM_GAP > 0 ? 0.003 + 0.05 * sstep(PIT_Y, PIT_Y + 0.045, py) : 0.006 + 0.05 * sstep(1.33, 1.40, py));
    d = smin(d, part.armF(x, py, pz), 0.02);
    const hipBlend = .018 + .038 * sstep(.735, .85, py) * (1 - sstep(.894, .96, py)) * (1 - sstep(.060, .135, x));
    d = smin(d, part.thigh(x, py, pz), hipBlend);
    d = smin(d, part.shin(x, py, pz), 0.02);
    return smin(d, part.foot(x, py, pz), 0.02);
  }
  const lo = [-0.37, -0.012, -0.19], hi = [0.37, 1.56, 0.22], CELL = 0.0065;
  const geo = marchingCubesMesh(sdf, [lo, hi], lo.map((v, i) => Math.round((hi[i] - v) / CELL)));

  
  const pos = geo.getAttribute('position'), idx = new Float32Array(pos.count * 2), wgt = new Float32Array(pos.count), sph = new Float32Array(pos.count).fill(1), band = new Uint8Array(pos.count);
  const hipGradient = new Float32Array(pos.count * 3);
  function thighWeight(px, y, z) {
    const x = Math.abs(px), outer = sstep(0, .137, x);
    const centre = .835 + .037 * outer, halfWidth = .080 + .075 * sstep(-.08, .082, z);
    const medial = 1 - sstep(.650, .809, y) * (1 - outer);
    const midline = 1 - sstep(.778, .795, y) * (1 - sstep(0, .018, x));
    const top = smin(centre + halfWidth, .960, .020);
    return medial * midline * (1 - sstep(centre - halfWidth, top, y));
  }
  let sphA = null;
  const PIT_SWING = 0.3;   
  const near = d => { const k = Math.max(0, 1 - Math.max(0, d) / 0.04); return k * k; };
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), x = Math.abs(px), side = px < 0 ? 2 : 7;
     
    const coreW = (qx, qy, qz) => ARM_GAP > 0 ? Math.max(core(qx, qy, qz), ARM_GAP * sstep(PIT_Y + 0.03, PIT_Y, qy) - part.armU(qx, qy, qz)) : core(qx, qy, qz);
    const c = near(coreW(x, y, z)), up = sstep(0.96, 1.08, y);
    const cand = [[0, c * (1 - up)], [1, c * up], [side, near(part.armU(x, y, z))], [side + 1, near(part.armF(x, y, z))],
      [side + 2, near(part.thigh(x, y, z))], [side + 3, near(part.shin(x, y, z))], [side + 4, near(part.foot(x, y, z))]];
    cand.sort((a, b) => b[1] - a[1]);
    const total = cand[0][1] + cand[1][1] || 1;
    idx[i*2] = cand[0][0]; idx[i*2+1] = cand[1][0]; wgt[i] = cand[0][1] / total || 1;
    
    
    const hipBone = side + 2, primary = cand[0][0];
    if (y > .65 && y < 1.02 && (primary < 2 || primary === hipBone)) {
      const thigh = thighWeight(px, y, z);
      idx[i*2] = thigh > 0 ? hipBone : 1;
      idx[i*2+1] = 0;
      wgt[i] = thigh > 0 ? thigh : up;
      if (thigh > 0 && thigh < 1) {
        const h = .0005;
        hipGradient[3*i] = (thighWeight(px+h,y,z) - thighWeight(px-h,y,z))/(2*h);
        hipGradient[3*i+1] = (thighWeight(px,y+h,z) - thighWeight(px,y-h,z))/(2*h);
        hipGradient[3*i+2] = (thighWeight(px,y,z+h) - thighWeight(px,y,z-h))/(2*h);
      }
    }
     
    if (ARM_GAP > 0) { const t0 = cand[0][0], t1 = cand[1][0], isArm = k => k === side || k === side + 1;
      if ((t0 < 2 && isArm(t1)) || (isArm(t0) && t1 < 2)) { const armK = isArm(t0) ? t0 : t1, dArm = armK === side ? part.armU(x, y, z) : part.armF(x, y, z);
        if (dArm < coreW(x, y, z)) { idx[i*2] = armK; idx[i*2+1] = armK; wgt[i] = 1; } else { idx[i*2] = 1; idx[i*2+1] = 0; wgt[i] = up; } } }


    { const ax = EL.x - SH.x, ay = EL.y - SH.y, az = EL.z - SH.z, al = Math.hypot(ax, ay, az), sA = ((x - SH.x) * ax + (y - SH.y) * ay + (z - SH.z) * az) / al, dA = part.armU(x, y, z);
      if (SHOULDER_BAND && sA < 0.15 && dA < 0.05 && y > SH.y - 0.24 && (cand[0][0] < 2 || cand[0][0] === side)) {
         
        const cv = coreW(x, y, z), g0 = sstep(-0.025, 0.025, cv - dA), g = ARM_GAP > 0 ? (dA < cv ? g0 + (1 - g0) * sstep(PIT_S, PIT_S + 0.06, sA) : g0 * (1 - sstep(PIT_S, PIT_S + 0.08, sA))) : g0;
        const wArm = sstep(-0.045, 0.085, sA) * g;
        idx[i*2] = side; idx[i*2+1] = 1; wgt[i] = wArm; band[i] = 1;
        sph[i] = PIT_SWING + (1 - PIT_SWING) * sstep(-0.5, 0.6, (x - (SH.x + ax / al * sA)) / 0.04 + Math.max(0, (y - (SH.y + ay / al * sA)) / 0.04)); }


      if (LIMB_BANDS && (cand[0][0] === side || cand[0][0] === side + 1) && sA >= 0.10 && Math.abs(sA - al) < 0.12) {
        const front = sstep(-0.6, 0.6, (z - (SH.z + az / al * sA)) / 0.04), outer = sstep(-0.6, 0.6, (x - (SH.x + ax / al * sA)) / 0.04), hw = 0.030 + 0.055 * Math.max(front, outer);
        idx[i*2] = side + 1; idx[i*2+1] = side; wgt[i] = sstep(-hw, hw, sA - al); }
      if (LIMB_BANDS && (cand[0][0] === side + 2 || cand[0][0] === side + 3)) {
        const kx = KN.x - HP.x, ky = KN.y - HP.y, kz = KN.z - HP.z, kl = Math.hypot(kx, ky, kz), sK = ((x - HP.x) * kx + (y - HP.y) * ky + (z - HP.z) * kz) / kl;
        if (Math.abs(sK - kl) < 0.12) { const hw = 0.030 + 0.058 * sstep(-0.6, 0.6, -(z - KN.z) / 0.05); idx[i*2] = side + 3; idx[i*2+1] = side + 2; wgt[i] = sstep(-hw, hw, sK - kl); } } }
  }
   
  { const ix = geo.getIndex().array, nb = new Map(); const link = (a, b) => { if (!band[a] || !band[b] || idx[a * 2] !== idx[b * 2]) return; let l = nb.get(a); if (!l) nb.set(a, l = new Set()); l.add(b); };
    for (let t = 0; t < ix.length; t += 3) { const a = ix[t], b = ix[t + 1], c = ix[t + 2]; link(a, b); link(b, a); link(b, c); link(c, b); link(a, c); link(c, a); }
    for (let it = 0; it < 8; it++) { const w2 = new Map(), s2 = new Map(); for (const [a, l] of nb) { let sw = wgt[a], ss = sph[a]; for (const b of l) { sw += wgt[b]; ss += sph[b]; } w2.set(a, sw / (l.size + 1)); s2.set(a, ss / (l.size + 1)); } for (const [a, v] of w2) wgt[a] = v; for (const [a, v] of s2) sph[a] = v; } }
  geo.setAttribute('aBone', new THREE.BufferAttribute(idx, 2));
  geo.setAttribute('aBoneW', new THREE.BufferAttribute(wgt, 1));
  geo.setAttribute('aSph', new THREE.BufferAttribute(sph, 1)); sphA = sph;
  geo.setAttribute('aHipGradient', new THREE.BufferAttribute(hipGradient, 3));

  const mat = surfaceMaterial(partByKey.torso);
   
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uBones = uBones; shader.uniforms.uBreath = uBreath; shader.uniforms.uPairQ = PAIRS.q; shader.uniforms.uPairT = PAIRS.t; shader.uniforms.uPairP = PAIRS.p; shader.uniforms.uSpher = PAIRS.on;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aBone; attribute float aBoneW; attribute float aSph; attribute vec3 aHipGradient;
        uniform mat4 uBones[${bones.length}];
        uniform float uBreath;
        mat4 oriBone() { return uBones[int(aBone.x)] * aBoneW + uBones[int(aBone.y)] * (1.0 - aBoneW); }


        uniform vec4 uPairQ[4]; uniform vec3 uPairT[4]; uniform vec3 uPairP[4]; uniform float uSpher;
        int oriPair() { if (uSpher < 0.5) return -1; float c = aBone.x, p = aBone.y; if (p == 1.0 && c == 2.0) return 0; if (p == 1.0 && c == 7.0) return 1; if (c == 3.0 && p == 2.0) return 2; if (c == 8.0 && p == 7.0) return 3; return -1; }
        vec4 oriSlerp(vec4 q, float t) { float th = acos(clamp(q.w, -1.0, 1.0)), sn = sin(th); if (sn < 1e-4) return normalize(vec4(q.xyz * t, 1.0)); return vec4(q.xyz * (sin(t * th) / sn), cos(t * th)); }
        vec3 oriRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { int pr = oriPair(); mat3 blend = mat3(oriBone()); vec3 nLin = blend * objectNormal;
          if (dot(aHipGradient, aHipGradient) > 0.) {

            vec3 travel = ((uBones[int(aBone.x)] - uBones[int(aBone.y)]) * vec4(position, 1.)).xyz;
            vec3 dx = blend[0] + travel*aHipGradient.x, dy = blend[1] + travel*aHipGradient.y, dz = blend[2] + travel*aHipGradient.z;
            vec3 n = mat3(cross(dy,dz), cross(dz,dx), cross(dx,dy)) * objectNormal;
            objectNormal = dot(n,n) > 1.e-10 ? normalize(n) : normalize(nLin);
          } else if (pr >= 0) objectNormal = normalize(mix(normalize(nLin), normalize(mat3(uBones[int(aBone.y)]) * oriRot(oriSlerp(uPairQ[pr], aBoneW), objectNormal)), aSph));
          else objectNormal = normalize(nLin); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>

        float brT = (aBone.x == 1.0 ? aBoneW : 0.0) + (aBone.y == 1.0 ? 1.0 - aBoneW : 0.0);
        float brW = brT * smoothstep(1.00, 1.22, position.y) * (1.0 - smoothstep(1.37, 1.46, position.y)) * (0.25 + 0.75 * max(normal.z, 0.0));
        transformed += normal * uBreath * brW;
        { int pr = oriPair(); vec3 pLin = (oriBone() * vec4(transformed, 1.0)).xyz; if (pr >= 0) { vec3 pv = uPairP[pr]; transformed = mix(pLin, (uBones[int(aBone.y)] * vec4(pv + uPairT[pr] * aBoneW + oriRot(oriSlerp(uPairQ[pr], aBoneW), transformed - pv), 1.0)).xyz, aSph); } else transformed = pLin; }`);
    oriSkinTone(shader, 'position');   
  };
  mat.customProgramCacheKey = () => 'ori-body-skin-tone-2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'ORI-001 skin';
  const skinMeshes = ori.skinMeshes;
  surfaceParent.add(mesh); skinMeshes.push(mesh);
  
  const unseen = new THREE.MeshBasicMaterial({ visible: false });
  for (const panel of skinMeshes) {
    const key = panel.parent?.userData.part;
    if (panel !== mesh && key && /^(torso|power|neck|armU|armF|legU|legL|foot)/.test(key)) coverPanel(panel, unseen);
  }
  const inner = [];
  root.traverse(o => { const k = o.userData.part ?? o.parent?.userData.part; if (o.isMesh && o.userData.part && /^(Tube|Torus)Geometry$/.test(o.geometry?.type) && !/^(head|hand)/.test(k)) inner.push(o);
    else if (o.isMesh && /^armU/.test(k || '') && o.geometry?.type === 'CylinderGeometry' && o.geometry.parameters.radiusTop < 0.02 && o.geometry.parameters.height < 0.06) inner.push(o); });


  function check() {
    const M = uBones.value, ix = geo.getIndex().array, P = pos, n = P.count, W = new Float32Array(n * 3), v = new THREE.Vector3(), l2 = new THREE.Vector3(), sp = new THREE.Vector3(), q = new THREE.Quaternion(), out = {};
    for (let i = 0; i < n; i++) { const a = idx[i * 2], b = idx[i * 2 + 1], w = wgt[i]; v.set(P.getX(i), P.getY(i), P.getZ(i)); l2.copy(v).applyMatrix4(M[b]).multiplyScalar(1 - w); sp.copy(v).applyMatrix4(M[a]).multiplyScalar(w).add(l2);
      const pi = PAIRS.on.value ? PAIRS.list.findIndex(([c, pp]) => a === c && b === pp) : -1;
      if (pi >= 0) { const qv = PAIRS.q.value[pi], th = Math.acos(Math.min(1, Math.max(-1, qv.w))), sn = Math.sin(th), k = sn < 1e-4 ? w : Math.sin(w * th) / sn; q.set(qv.x * k, qv.y * k, qv.z * k, sn < 1e-4 ? 1 : Math.cos(w * th)).normalize(); const pv = PAIRS.p.value[pi];
        l2.copy(v).sub(pv).applyQuaternion(q).add(pv).addScaledVector(PAIRS.t.value[pi], w).applyMatrix4(M[b]); sp.lerp(l2, sphA ? sphA[i] : 1); }
      W[i * 3] = sp.x; W[i * 3 + 1] = sp.y; W[i * 3 + 2] = sp.z; }
    const lineD = (px, py, pz, A, B) => { const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z, L = Math.hypot(ux, uy, uz), t = ((px - A.x) * ux + (py - A.y) * uy + (pz - A.z) * uz) / (L * L), ex = px - A.x - ux * t, ey = py - A.y - uy * t, ez = pz - A.z - uz * t; return Math.hypot(ex, ey, ez); };
    for (const [side, name, sg] of [[2, 'right', -1], [7, 'left', 1]]) {
      const A0 = new THREE.Vector3(sg * SH.x, SH.y, SH.z), B0 = new THREE.Vector3(sg * EL.x, EL.y, EL.z), A1 = A0.clone().applyMatrix4(M[side]), B1 = B0.clone().applyMatrix4(M[side]), al = A0.distanceTo(B0);
      let sag = 0, sagN = 0, at = null;
      for (let i = 0; i < n; i++) { const px = P.getX(i); if (px * sg <= 0) continue; const a = idx[i * 2], b = idx[i * 2 + 1], w = wgt[i], armW = (a === side ? w : 0) + (b === side ? 1 - w : 0); if (armW < 0.5) continue;
        const y = P.getY(i), z = P.getZ(i), sA = ((px - A0.x) * (B0.x - A0.x) + (y - A0.y) * (B0.y - A0.y) + (z - A0.z) * (B0.z - A0.z)) / al; if (sA < 0.03 || sA > 0.22) continue;
        const ex = lineD(W[i * 3], W[i * 3 + 1], W[i * 3 + 2], A1, B1) - lineD(px, y, z, A0, B0); if (ex > 0.004) sagN++; if (ex > sag) { sag = ex; at = [+sA.toFixed(3), +armW.toFixed(2), 'xyz', +px.toFixed(3), +y.toFixed(3), +z.toFixed(3), 'bones', a, b, 'core_mm', +(core(Math.abs(px), y, z) * 1000).toFixed(1), 'arm_mm', +(part.armU(Math.abs(px), y, z) * 1000).toFixed(1), 'band', band[i], 'sph', +sphA[i].toFixed(2)]; } }
      let flipped = 0, stretch = 1, tris = 0; const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
      for (let t = 0; t < ix.length; t += 3) { const i0 = ix[t], i1 = ix[t + 1], i2 = ix[t + 2]; if (P.getX(i0) * sg <= 0) continue; if (![i0, i1, i2].some(i => idx[i * 2] === side || idx[i * 2 + 1] === side)) continue; if (P.getY(i0) < SH.y - 0.3) continue; tris++;
        e1.set(P.getX(i1) - P.getX(i0), P.getY(i1) - P.getY(i0), P.getZ(i1) - P.getZ(i0)); e2.set(P.getX(i2) - P.getX(i0), P.getY(i2) - P.getY(i0), P.getZ(i2) - P.getZ(i0)); n0.crossVectors(e1, e2); const r1 = e1.length(), r2 = e2.length();
        const dom = wgt[i0] >= 0.5 ? idx[i0 * 2] : idx[i0 * 2 + 1]; n0.transformDirection(M[dom]);
        e1.set(W[i1 * 3] - W[i0 * 3], W[i1 * 3 + 1] - W[i0 * 3 + 1], W[i1 * 3 + 2] - W[i0 * 3 + 2]); e2.set(W[i2 * 3] - W[i0 * 3], W[i2 * 3 + 1] - W[i0 * 3 + 1], W[i2 * 3 + 2] - W[i0 * 3 + 2]); n1.crossVectors(e1, e2).normalize();
        if (n1.dot(n0) < -0.2) flipped++; stretch = Math.max(stretch, e1.length() / Math.max(r1, 1e-6), e2.length() / Math.max(r2, 1e-6)); }
      out[name] = { arm_raised_deg: Math.round(THREE.MathUtils.radToDeg(B1.clone().sub(A1).angleTo(B0.clone().sub(A0)))), hangs_out_mm: +(sag * 1000).toFixed(1), worst_at: at, points_hanging_over_4mm: sagN, pieces_inside_out: flipped, of_pieces: tris, most_stretched_x: +stretch.toFixed(2) };
    }
    return out;
  }
  return { mesh, sdf, shape: { core, part }, uBreath, PAIRS, check, boneMatrices: () => uBones.value, step(exploded = false) {
    for (let i = 0; i < bones.length; i++) uBones.value[i].multiplyMatrices(bones[i].matrixWorld, bindInv[i]);
    PAIRS.list.forEach(([c, p], i) => { PAIRS.rel.copy(uBones.value[p]).invert().multiply(uBones.value[c]); PAIRS.rel.decompose(PAIRS.pp, PAIRS.qq, PAIRS.ss); if (PAIRS.qq.w < 0) PAIRS.qq.set(-PAIRS.qq.x, -PAIRS.qq.y, -PAIRS.qq.z, -PAIRS.qq.w);
      PAIRS.q.value[i].set(PAIRS.qq.x, PAIRS.qq.y, PAIRS.qq.z, PAIRS.qq.w); PAIRS.t.value[i].copy(PAIRS.p.value[i]).applyMatrix4(PAIRS.rel).sub(PAIRS.p.value[i]); });
    const solid = !exploded && mat.opacity > 0.995;
    for (const o of inner) o.visible = !solid;
  } };
}

function fitFaceAndChest(ori) {
  const { root, partByKey, bodySkin } = ori;
  
  
  {
    const cw = partByKey.torso.group.userData.chestWindow;
    const front = (x, y) => { let z = 0.25; for (let i = 0; i < 400; i++) { const d = bodySkin.sdf(x, y, z); if (d < 0.0001) break; z -= Math.max(d * 0.7, 0.0001); } return z; };
    for (const o of cw.children) {
      if (o.isSprite) { o.position.z = front(0, o.position.y) + 0.004; continue; }
      const P = o.geometry.getAttribute('position'), flat = o.geometry.type === 'RingGeometry';
      for (let i = 0; i < P.count; i++) P.setZ(i, front(P.getX(i) + o.position.x, P.getY(i) + o.position.y) - o.position.z + (flat ? 0.0012 : 0.0006 + P.getZ(i)));
      P.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere();
    }
  }



  {
    const seam = ori.pHead.group.userData.seam, g = ori.pHead.group;
    if (seam) { root.updateMatrixWorld(true);
      const isHead = o => { while (o && !o.userData?.part) o = o.parent; return o?.userData?.part === 'head'; };
      const meshes = ori.skinMeshes.filter(m => m.isMesh && isHead(m)), rc = new THREE.Raycaster(), P = seam.geometry.getAttribute('position');
      const o0 = g.localToWorld(V(0, 0, 0)), dir = g.localToWorld(V(0, 0, -1)).sub(o0).normalize(); let moved = 0;
      for (let i = 0; i < P.count; i++) { rc.set(g.localToWorld(V(P.getX(i), P.getY(i), 0.3)), dir); rc.far = 0.4;
        const hit = rc.intersectObjects(meshes, false)[0]; if (hit) { P.setZ(i, g.worldToLocal(hit.point.clone()).z + 0.0012); moved++; } }
      P.needsUpdate = true; seam.geometry.computeBoundingSphere(); seam.userData.laidOn = moved; }
  }
}



function oriSkinTone(shader, restExpr) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
        varying vec3 vSkinRest;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSkinRest = ${restExpr};`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
        varying vec3 vSkinRest;
        float skinHash(vec3 p) { p = fract(p * .3183099 + vec3(.71, .113, .419)); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float skinNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(skinHash(i), skinHash(i + vec3(1,0,0)), f.x), mix(skinHash(i + vec3(0,1,0)), skinHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(skinHash(i + vec3(0,0,1)), skinHash(i + vec3(1,0,1)), f.x), mix(skinHash(i + vec3(0,1,1)), skinHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        vec2 skinTone() { vec3 q = vSkinRest;
          float mott = .42 * skinNoise(q * 11.) + .26 * skinNoise(q * 27. + 5.3) + .17 * skinNoise(q * 61. + 11.7) + .15 * skinNoise(q * 150. + 2.9) - .5;
          vec3 g = q * 620.; float fade = 1. - smoothstep(.45, 1.5, length(fwidth(g)));
          float grain = (.6 * skinNoise(g) + .4 * skinNoise(g * 2.3 + 3.1) - .5) * fade;
          return vec2(mott, grain); }
         
        float skinRelief() { vec3 q = vSkinRest, g = q * 620., h = q * 240.;
          float f1 = 1. - smoothstep(.45, 1.5, length(fwidth(g))), f2 = 1. - smoothstep(.45, 1.5, length(fwidth(h)));
          return .000055 * (.6 * skinNoise(g) + .4 * skinNoise(g * 2.3 + 3.1) - .5) * f1 + .000090 * (skinNoise(h + 9.1) - .5) * f2; }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 skinT = skinTone(); float skinWarm = clamp(.5 + 1.7 * skinT.x, 0., 1.);
        diffuseColor.rgb *= mix(vec3(.915, .985, 1.020), vec3(1.110, .958, .895), skinWarm) * (1. + .16 * skinT.y);   `)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1. + .30 * (skinWarm - .5) + .14 * skinT.y), .04, 1.);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), sr1 = cross(sy, normal), sr2 = cross(normal, sx); float sdet = dot(sx, sr1);
          if (abs(sdet) > 1.e-14) { float sh = skinRelief(); vec3 slope = (dFdx(sh) * sr1 + dFdy(sh) * sr2) / sdet; normal = normalize(normal - slope / (1. + 1.6 * length(slope))); } }`);
}


function finishHandMaterial(mat, bones, side) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uHandBones = bones;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aBone; attribute float aBoneW;
        attribute vec3 aHandMM; attribute vec4 aDigit;
        varying vec3 vHandMM; varying vec4 vDigit;
        uniform mat4 uHandBones[${bones.value.length}];
        mat4 handBone() { return uHandBones[int(aBone.x)] * aBoneW + uHandBones[int(aBone.y)] * (1.0 - aBoneW); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal = normalize(mat3(handBone()) * objectNormal);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHandMM = aHandMM; vDigit = aDigit;
        transformed = (handBone() * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vHandMM; varying vec4 vDigit;
        float handHash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * vec3(.1031,.11369,.13787));
          q += dot(q, q.yzx + 19.19); return fract((q.x + q.y) * q.z);
        }
        float handNoise(vec2 p) {
          vec2 i = floor(p), u = fract(p); u = u*u*(3.0-2.0*u);
          return mix(mix(handHash(i),handHash(i+vec2(1.,0.)),u.x),
                     mix(handHash(i+vec2(0.,1.)),handHash(i+vec2(1.)),u.x),u.y);
        }
        float handLine(float d, float width) {
          float aa = max(.035, .65*fwidth(d));
          return 1.-smoothstep(max(0.,width-aa),width+aa,abs(d));
        }
        float handRidge(float cycles) {
          return sin(6.2831853*cycles)*(1.-smoothstep(.22,.57,fwidth(cycles)));
        }
        struct HandFinish { vec3 tint; float relief; float nail; };
        HandFinish handFinish() {
          vec2 p = vec2(vHandMM.z, -vHandMM.y);
          float across=vDigit.x, along=vDigit.z, digit=vDigit.w;
          float back=mix(smoothstep(-3.5,5.5,vHandMM.x),smoothstep(-.28,.52,vDigit.y),digit);
          float pulp=1.-back;
          vec2 grainUV=p+vec2(.37,.22)*vHandMM.x;
          float grain=handNoise(grainUV*1.9)-.5, mottling=handNoise(grainUV*.14)-.5;
          float arc=across*across, bend=(fract(along+.5)-.5)*23.;
          float backFolds=handLine(bend+.70+1.4*arc,.26)+.63*handLine(bend-1.05+1.8*arc,.22)
                         +.33*handLine(bend-2.25+1.25*arc,.18);
          float palmFolds=handLine(bend+.45-1.1*arc,.36)+.48*handLine(bend-1.1-.55*arc,.22);
          float folds=digit*mix(palmFolds,backFolds,back)*(1.-smoothstep(.78,1.12,abs(across)))
                       *(1.-smoothstep(2.43,2.63,along));
          float palm=(1.-digit)*pulp;
          float heart=p.y-68.-.11*p.x+.0045*(p.x+2.)*(p.x+2.)+.4*sin(.19*p.x);
          float head=p.y-49.-.24*p.x-.002*p.x*p.x+.43*sin(.21*p.x);
          float life=p.x+2.-.38*(p.y-16.)-.0058*(p.y-16.)*(p.y-16.);
          float branch=head-3.8-.15*p.x-.007*p.x*p.x;
          folds+=palm*(handLine(heart,.50)*smoothstep(-29.,-14.,p.x)*(1.-smoothstep(16.,33.,p.x))
                     +handLine(head,.48)*(1.-smoothstep(26.,37.,abs(p.x)))
                     +handLine(life,.56)*smoothstep(9.,23.,p.y)*(1.-smoothstep(55.,66.,p.y))
                     +.33*handLine(branch,.30)*smoothstep(-21.,-9.,p.x)*(1.-smoothstep(9.,20.,p.x)));
          float wrist=handLine(p.y-12.+.003*p.x*p.x,.46)+.44*handLine(p.y-7.+.004*p.x*p.x,.37);
          folds+=palm*wrist*(1.-smoothstep(16.,27.,abs(p.x)));
          folds*=.76+.32*handNoise(grainUV*.46);
          float fingerPrint=length(vec2(across*8.-.75,(along-2.65)*16.+.9*across))/.52
                            +.17*sin(across*3.+along*5.);
          float arch=smoothstep(1.,27.,p.x)*(1.-smoothstep(38.,66.,p.y));
          float palmPrint=mix(p.y+.13*p.x+.0022*p.x*p.x,length((p-vec2(27.,28.))*vec2(.85,1.)),arch)/.53;
          palmPrint+=.16*sin(p.x*.18);
          fingerPrint=mix((along*22.+.9*arc+.15*sin(across*4.))/.51,fingerPrint,smoothstep(2.10,2.42,along));
          float ridges=pulp*mix(handRidge(palmPrint),handRidge(fingerPrint),digit);
          float joint=digit*(1.-smoothstep(1.,6.8,abs(bend)))*(1.-smoothstep(2.36,2.65,along));
          float tip=digit*smoothstep(2.34,2.78,along);
          vec2 n=vec2((across-.025)/.77,(along-2.555)/.348);
          float nailEdge=pow(pow(abs(n.x),3.0)+pow(abs(n.y),3.0),1./3.);
          float nailFace=digit*smoothstep(.29,.60,vDigit.y);
          float aa=max(.013,fwidth(nailEdge)*.75);
          float nail=nailFace*(1.-smoothstep(1.-aa,1.+aa,nailEdge));
          float rim=nailFace*(1.-smoothstep(.025,.13,abs(nailEdge-1.04)));
          float oval=smoothstep(.54,.83,n.y+.22*n.x*n.x);
          float moon=(1.-smoothstep(-.79,-.59,n.y+.42*n.x*n.x))*.40;
          HandFinish f;
          f.tint=mix(vec3(.99,.945,.925),vec3(1.06,1.0,.975),.5+mottling);
          f.tint*=mix(vec3(1.),vec3(1.06,.83,.79),min(.84,joint*.52+tip*.34+palm*(.22+.14*handNoise(p*.073))));
          f.tint*=1.-min(.21,folds*.13+rim*.085);
          f.tint*=1.+grain*.028+ridges*.010;
          vec3 plate=mix(vec3(1.07,.87,.845),vec3(1.18,1.12,1.055),max(oval,moon));
          f.tint=mix(f.tint,plate*(1.+.018*handRidge(across*12.)),nail);
          float pores=(handNoise(grainUV*3.4)-.5)*(1.-smoothstep(.22,.8,length(fwidth(grainUV*3.4))));
          f.relief=mix(.000036*ridges+.000033*grain+.000026*pores-.000125*folds,
                       .00019-.000075*min(1.,nailEdge*nailEdge),nail)-.000057*rim;
          f.nail=nail; return f;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        HandFinish handSurface = handFinish();
        diffuseColor.rgb *= handSurface.tint;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, .31, handSurface.nail);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 hx=dFdx(-vViewPosition), hy=dFdy(-vViewPosition);
        vec3 hr1=cross(hy,normal), hr2=cross(normal,hx);
        float det=dot(hx,hr1);
        if (abs(det)>1.e-14) {
          vec3 slope=(dFdx(handSurface.relief)*hr1+dFdy(handSurface.relief)*hr2)/det;
          normal=normalize(normal-slope/(1.+1.6*length(slope)));
        }`);
  };
  mat.customProgramCacheKey = () => 'ori-hand-skin-2-' + side;
}

function smoothThumbWeb(geometry, thumbBone, ids, weights) {
  
  
  const triangles = geometry.index.array, count = weights.length;
  const web = new Uint8Array(count), degree = new Uint16Array(count);
  const thumb = new Float32Array(count), sum = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = ids[2*i], b = ids[2*i+1];
    web[i] = a === 0 || (a === thumbBone && (b === 0 || b === thumbBone));
    thumb[i] = a === thumbBone ? (b === 0 ? weights[i] : 1) : Number(b === thumbBone);
  }
  for (const i of triangles) degree[i] += 2;
  for (let pass = 0; pass < 5; pass++) {
    sum.fill(0);
    for (let j = 0; j < triangles.length; j += 3) {
      const a = triangles[j], b = triangles[j+1], c = triangles[j+2];
      sum[a] += thumb[b] + thumb[c];
      sum[b] += thumb[a] + thumb[c];
      sum[c] += thumb[a] + thumb[b];
    }
    for (let i = 0; i < count; i++) {
      if (web[i] && degree[i]) thumb[i] += .80*(sum[i]/degree[i] - thumb[i]);
    }
  }
  for (let i = 0; i < count; i++) {
    if (!web[i] || thumb[i] === 0) continue;
    ids[2*i] = thumbBone; ids[2*i+1] = 0; weights[i] = thumb[i];
  }
}


function buildHandSurfaces(ori, surfaceParent, surfaceMaterial, coverPanel) {
  const { root, partByKey, rig, FING } = ori;
  root.updateMatrixWorld(true);
  const unseen = new THREE.MeshBasicMaterial({ visible: false }), hands = [];
  for (const t of ['L', 'R']) {
    const part = partByKey['hand' + t], g = part.group, s = rig[t].s;
    const inv = g.matrixWorld.clone().invert(), local = o => o.getWorldPosition(V(0, 0, 0)).applyMatrix4(inv);
    const bones = [g], segs = [], lo = [-0.035, -0.10, -0.05], hi = [0.035, 0.05, 0.055];
    for (const f of FING[t].list) {
      const P = f.chain.map(local), r0 = (f.thumb ? THUMB_R : f.name === 'pinky' ? FINGER_R * 0.93 : FINGER_R) * 0.98;
      for (let i = 0; i < 3; i++) {
        const bone = f.thumb && i === 0 ? FING[t].thumbRoll : f.chain[i];
        bones.push(bone);
        const ra = r0 * (1 - i * FINGER_TAPER), rb = ra * 0.9, a = P[i].clone(), b = P[i + 1].clone();
        if (i === 2) b.lerp(a, rb * 0.9 / a.distanceTo(b));       
        for (const q of [a, b]) { q.x -= s * 0.10 * ra; for (let c = 0; c < 3; c++) { const v = q.getComponent(c); lo[c] = Math.min(lo[c], v - 0.016); hi[c] = Math.max(hi[c], v + 0.016); } }
        const frame = new THREE.Matrix4().multiplyMatrices(inv, bone.matrixWorld);
        const axis = P[i + 1].clone().sub(P[i]), length = axis.length();
        const back = V(s, 0, 0).transformDirection(frame), side = V(0, 0, 1).transformDirection(frame);
        segs.push({ a, b, ra, rb, bone: bones.length - 1, thumb: f.thumb, joint: i, origin: P[i], back, side,
          axis: axis.divideScalar(length), length, surfaceLength: a.distanceTo(b) });
      }
    }
    const cushion = { x: -s * 0.0095, y: -0.046, z: 0.004, rx: 0.0075, ry: 0.034, rz: 0.032 };
    const dorsum = { x: s * 0.0065, y: -0.044, z: 0.004, rx: 0.0085, ry: 0.036, rz: 0.033 };
    const thenar = { x: -s * 0.010, y: -0.040, z: 0.028, rx: 0.0075, ry: 0.025, rz: 0.015 };
    const kA = { x: 0, y: -0.085, z: -0.025 }, kB = { x: 0, y: -0.085, z: 0.033 };
    
    
    const wristCentre = { x: 0, y: 0, z: 0 }, palmBase = { x: 0, y: -0.022, z: 0.004 };
    const hypothenar = { x: -s * .0095, y: -.047, z: -.020, rx: .0068, ry: .028, rz: .013 };
    const knuckles = segs.filter(q => q.joint === 0).slice(0, 4);
    const palm = (x, y, z) => {
      
      const wide = 0.021 + 0.006 * sstep(-0.02, -0.07, y);
      const qx = Math.abs(x) - 0.0025, qz = Math.abs(z - 0.004) - wide;
      const qy = Math.max(y + .019, -y - .073 + .003 * sstep(0, -.032, z));
      let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.011;
      d = smin(d, sdEllipsoid(x, y, z, cushion), 0.004); d = smin(d, sdEllipsoid(x, y, z, dorsum), 0.005);
      d = smin(d, sdEllipsoid(x, y, z, thenar), 0.005);
      d = smin(d, sdEllipsoid(x, y, z, hypothenar), .0045);
      d = smin(d, sdTaperedCapsule(x, y, z, kA, kB, .0068, .0068), .006);
      d = smin(d, sdTaperedCapsule(x, y, z, wristCentre, palmBase, .023, .021), .010);
      if (s*x > .002 && y < -.008 && y > -.100 && Math.abs(z-.004) < .046) {
        const fan = sstep(-.006, -.077, y), end = (-y-.081)/.014;
        const crown = Math.max(0,1-end*end);
        let relief = 0;
        for (const q of knuckles) {
          const lineZ = .004 + (q.origin.z-.004)*(.34+.66*fan);
          const lateral = (z-lineZ)/(.0036+.0072*crown);
          const bell = Math.max(0,1-lateral*lateral);
          relief += bell*bell*(.00125*fan*(1-sstep(-.073,-.094,y))+.0044*crown*crown);
        }
        d -= relief*sstep(.002,.010,s*x);
      }
      return d;
    };
    const segD = (q, x, y, z) => {
      const dx=x-q.a.x, dy=y-q.a.y, dz=z-q.a.z;
      const along=dx*q.axis.x+dy*q.axis.y+dz*q.axis.z;
      const u=Math.max(0,Math.min(1,along/q.surfaceLength)), at=u*q.surfaceLength;
      const radius=q.ra+(q.rb-q.ra)*u;
      const distance=Math.sqrt((dx-at*q.axis.x)**2+(dy-at*q.axis.y)**2+(dz-at*q.axis.z)**2)-radius;
      if (distance > .009) return distance;
      const dorsal=(dx*q.back.x+dy*q.back.y+dz*q.back.z)/radius;
      const back=sstep(.02,.86,dorsal), rise=1-sstep(.04,.40,u);
      const joint=(q.joint===0?.34:.24)*rise+(q.joint<2?.10*sstep(.65,1,u):0);
      const waist=.075*4*u*(1-u), pulp=q.joint===2?.055*sstep(.32,.8,u):0;
      return distance-radius*(back*joint-waist*(.38+.62*back)+pulp*sstep(-.12,-.78,dorsal));
    };
    
    const sdf = (x, y, z) => {
      const pd = palm(x, y, z); let best = pd;
      for (let f = 0; f < 5; f++) {
        let d = Infinity;
        for (let i = 0; i < 3; i++) { const v = segD(segs[f * 3 + i], x, y, z); d = d === Infinity ? v : smin(d, v, 0.0035); }
        best = Math.min(best, smin(pd, d, 0.006));
      }
      return best;
    };
    const CELL = .00185, geo = marchingCubesMesh(sdf, [lo, hi], lo.map((v, i) => Math.round((hi[i] - v) / CELL)));
    const pos = geo.getAttribute('position'), idx = new Float32Array(pos.count * 2), wgt = new Float32Array(pos.count);
    const handMM = new Float32Array(pos.count * 3), digit = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), pd = palm(x,y,z);
      handMM.set([s*x*1000,y*1000,z*1000], i*3);
      let closest=Infinity, q;
      for (const seg of segs) {
        const d=segD(seg,x,y,z);
        if (d<closest) { closest=d; q=seg; }
      }
      const dx=x-q.origin.x, dy=y-q.origin.y, dz=z-q.origin.z;
      const at=dx*q.axis.x+dy*q.axis.y+dz*q.axis.z, u=at/q.length;
      const radius=q.ra+(q.rb-q.ra)*Math.max(0,Math.min(1,u));
      const across=(dx*q.side.x+dy*q.side.y+dz*q.side.z)/radius;
      const dorsal=(dx*q.back.x+dy*q.back.y+dz*q.back.z)/radius;
      const influence=sstep(-.004,.007,pd-closest);
      digit.set([across,dorsal,q.joint+u,influence],i*4);
      if (influence===0) { wgt[i]=1; continue; }
      
      
      const half=radius*(dorsal>0?1.05:.83);
      let current=q.bone, other=q.bone, weight=1;
      if (at<half) {
        other=q.joint===0?0:q.bone-1;
        weight=sstep(-half,half,at);
      } else if (q.joint<2 && at>q.length-half) {
        other=q.bone+1;
        weight=1-sstep(q.length-half,q.length+half,at);
      }
      if (q.joint===0 && (other===0 || influence<1)) { other=0; weight*=influence; }
      idx[i*2]=current; idx[i*2+1]=other; wgt[i]=weight;
    }
    smoothThumbWeb(geo, segs.find(q => q.thumb && q.joint === 0).bone, idx, wgt);
    geo.setAttribute('aHandMM', new THREE.BufferAttribute(handMM,3));
    geo.setAttribute('aDigit', new THREE.BufferAttribute(digit,4));
    geo.setAttribute('aBone', new THREE.BufferAttribute(idx, 2)); geo.setAttribute('aBoneW', new THREE.BufferAttribute(wgt, 1));
    geo.applyMatrix4(g.matrixWorld);
    const bindInv = bones.map(b => b.matrixWorld.clone().invert()), uBones = { value: bones.map(() => new THREE.Matrix4()) };
    const mat = surfaceMaterial(part);
    finishHandMaterial(mat, uBones, t);
    for (const panel of ori.skinMeshes) if (panel.parent?.userData.part === 'hand' + t) coverPanel(panel, unseen);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'ORI-001 hand skin ' + t;
    surfaceParent.add(mesh); ori.skinMeshes.push(mesh);
    
    
    const inner = [];
    g.traverse(o => {
      if (o.isMesh && o.userData.part === 'hand' + t) inner.push({ o, mat: o.material });
      else if ((o.isLineSegments || o.isLine || o.isPoints) && !o.userData.hasSkin) inner.push({ o });
    });
    hands.push({ mesh, bones, bindInv, uBones, verts: pos.count, inner, mat, unseen, sdf, restInv: g.matrixWorld.clone().invert() });
  }
  return { hands, step(exploded = false) {
    for (const h of hands) {
      for (let i = 0; i < h.bones.length; i++) h.uBones.value[i].multiplyMatrices(h.bones[i].matrixWorld, h.bindInv[i]);
      const solid = !exploded && h.mat.opacity > 0.995;
      if (solid !== h.solid) { h.solid = solid; for (const e of h.inner) { if (e.mat) e.o.material = solid ? h.unseen : e.mat; else e.o.visible = !solid; } }
    }
  } };
}


export function sdEllipsoid(px, py, pz, c) {
  const x = px - c.x, y = py - c.y, z = pz - c.z;
  const k0 = Math.sqrt(x*x/(c.rx*c.rx) + y*y/(c.ry*c.ry) + z*z/(c.rz*c.rz));
  const k1 = Math.sqrt(x*x/(c.rx**4) + y*y/(c.ry**4) + z*z/(c.rz**4));
  return k1 < 1e-9 ? -Math.min(c.rx, c.ry, c.rz) : k0 * (k0 - 1) / k1;
}
export function sdTaperedCapsule(px, py, pz, a, b, ra, rb) {
  const pax = px-a.x, pay = py-a.y, paz = pz-a.z;
  const bax = b.x-a.x, bay = b.y-a.y, baz = b.z-a.z;
  const h = Math.min(Math.max((pax*bax + pay*bay + paz*baz) / (bax*bax + bay*bay + baz*baz), 0), 1);
  const dx = pax - bax*h, dy = pay - bay*h, dz = paz - baz*h;
  return Math.sqrt(dx*dx + dy*dy + dz*dz) - (ra + (rb - ra) * h);
}
export function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a, b, k) { return -smin(-a, -b, k); }
export function sstep(a, b, v) { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }

export function marchingCubesMesh(sdf, bounds, res) {
  const [xMin,yMin,zMin] = bounds[0], [xMax,yMax,zMax] = bounds[1];
  const nx = res[0], ny = res[1], nz = res[2];
  const dx = (xMax-xMin)/nx, dy = (yMax-yMin)/ny, dz = (zMax-zMin)/nz;
  const sx = nx + 1, sxy = sx * (ny + 1), total = sxy * (nz + 1);
  const grid = new Float32Array(total);
  for (let k = 0, q = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++, q++)
        grid[q] = sdf(xMin+i*dx, yMin+j*dy, zMin+k*dz);

  const verts = [], indices = [];
  const edgeCache = new Map();
  
  const CO = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const EC = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const cq = new Int32Array(8), ev = new Int32Array(12);

  function edgeVert(i, j, k, e) {
    const c0 = EC[e][0], c1 = EC[e][1];
    const q0 = cq[c0], q1 = cq[c1];
    const key = q0 < q1 ? q0 * total + q1 : q1 * total + q0;
    let vi = edgeCache.get(key);
    if (vi !== undefined) return vi;
    const v0 = grid[q0], v1 = grid[q1];
    const t = v0 / (v0 - v1);
    const o0 = CO[c0], o1 = CO[c1];
    vi = verts.length / 3;
    verts.push(
      xMin + (i + o0[0] + (o1[0]-o0[0])*t) * dx,
      yMin + (j + o0[1] + (o1[1]-o0[1])*t) * dy,
      zMin + (k + o0[2] + (o1[2]-o0[2])*t) * dz
    );
    edgeCache.set(key, vi);
    return vi;
  }

  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = i + sx * j + sxy * k;
        let cubeIdx = 0;
        for (let c = 0; c < 8; c++) {
          const o = CO[c];
          cq[c] = q + o[0] + sx * o[1] + sxy * o[2];
          if (grid[cq[c]] < 0) cubeIdx |= (1 << c);
        }
        const bits = MC_EDGES[cubeIdx];
        if (bits === 0) continue;
        for (let e = 0; e < 12; e++) if (bits & (1 << e)) ev[e] = edgeVert(i, j, k, e);
        for (let t = cubeIdx * 16; MC_TRIS[t] !== -1; t += 3)
          indices.push(ev[MC_TRIS[t]], ev[MC_TRIS[t+1]], ev[MC_TRIS[t+2]]);
      }

  
  const nV = verts.length / 3, normals = new Float32Array(verts.length), h = 0.0015;
  for (let v = 0; v < nV; v++) {
    const x = verts[v*3], y = verts[v*3+1], z = verts[v*3+2];
    let gx = sdf(x+h,y,z) - sdf(x-h,y,z);
    let gy = sdf(x,y+h,z) - sdf(x,y-h,z);
    let gz = sdf(x,y,z+h) - sdf(x,y,z-h);
    const l = Math.hypot(gx, gy, gz) || 1;
    normals[v*3] = gx/l; normals[v*3+1] = gy/l; normals[v*3+2] = gz/l;
  }
  
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]*3, b = indices[t+1]*3, c = indices[t+2]*3;
    const ux = verts[b]-verts[a], uy = verts[b+1]-verts[a+1], uz = verts[b+2]-verts[a+2];
    const wx = verts[c]-verts[a], wy = verts[c+1]-verts[a+1], wz = verts[c+2]-verts[a+2];
    const fx = uy*wz - uz*wy, fy = uz*wx - ux*wz, fz = ux*wy - uy*wx;
    if (fx*normals[a] + fy*normals[a+1] + fz*normals[a+2] < 0) {
      const tmp = indices[t+1]; indices[t+1] = indices[t+2]; indices[t+2] = tmp;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}
