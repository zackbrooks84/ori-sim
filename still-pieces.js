// Draws the parts of the cabin that never move in a few big pieces instead of hundreds of small ones.
//
// Handing a mesh to the graphics card costs the processor about the same whether it is a teaspoon or a wall, and the
// cabin is well over a thousand meshes, handed over once for the picture and again for the sun's shadows. This joins
// the ones that share a look into single meshes used only for drawing. The real objects stay exactly where they are
// in the scene: everything that touches, clicks, measures or sits on them still finds them. Only the renderer skips them.
//
// Nothing has to be declared as fixed. A piece is joined once it has been seen to hold still, and every frame each one
// is compared with how it was. The moment one moves, hides, changes shape or changes material, it is cut out of the
// joined mesh before that frame is drawn, and draws itself again.
import * as THREE from 'three';

const KEEP = new Set(['position', 'normal', 'uv', 'uv1', 'color', 'woodGrain', 'interiorMeters']);
const OWN_SPACE = /\b(position|transformed|objectNormal|normal|modelMatrix|instanceMatrix|mvPosition|worldPosition)\b/;
const nothing = THREE.Material.prototype.onBeforeCompile, layerTest = THREE.Layers.prototype.test;
const MAPS = ['map', 'alphaMap', 'aoMap', 'lightMap', 'bumpMap', 'normalMap', 'displacementMap', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'envMap'];

export function createStillPieces({ renderer, scene }) {
  const group = new THREE.Group(); group.name = 'Still pieces, joined for drawing'; group.matrixAutoUpdate = false; scene.add(group);
  const live = new Map();        // mesh -> its record
  const homes = new Map();       // the group whose moving or hiding carries its pieces along -> { node, g, was }
  const nodes = new Map();       // everything between a piece and its home
  const looks = new Map();       // materials whose colour was baked into the joined mesh -> what they were
  const seen = new Map();        // candidates and how they were when last looked at
  const shaderOk = new WeakMap(), tried = new WeakMap(), alone = new WeakSet();     // alone: nothing else looks like it, so there is nothing to gain
  let on = true, aside = false, stage = '', job = null, wait = 0, root = null, ready = false;

  // ---- which pieces can be joined
  function plainShader(m) {      // false for a material that paints by its mesh's own coordinates: joining would shift the pattern
    if (m.onBeforeCompile === nothing || m.userData.cabinWood) return true;
    const had = shaderOk.get(m); if (had && had.f === m.onBeforeCompile) return had.ok;
    const lib = THREE.ShaderLib[m.isMeshStandardMaterial ? 'physical' : m.isMeshLambertMaterial ? 'lambert' : m.isMeshPhongMaterial ? 'phong' : 'basic'];
    const sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; let ok = false;
    try { m.onBeforeCompile(sh, renderer); const known = new Set(lib.vertexShader.split('\n').map(l => l.trim())); ok = !sh.vertexShader.split('\n').some(l => !known.has(l.trim()) && OWN_SPACE.test(l)); } catch { ok = false; }
    shaderOk.set(m, { f: m.onBeforeCompile, ok }); return ok;
  }
  function suits(o) {
    const m = o.material, g = o.geometry;
    if (!o.isMesh || o.isSkinnedMesh || !m || Array.isArray(m) || !o.visible || !m.visible || m.transparent || m.transmission > 0 || m.isShaderMaterial || !m.colorWrite) return false;
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial) || m.wireframe || m.displacementMap) return false;
    if (o.layers.mask !== 1 || o.customDepthMaterial || o.customDistanceMaterial || o.userData.dynamicCushion || !o.frustumCulled) return false;
    if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return false;
    if (Object.keys(g.morphAttributes).length || g.drawRange.start || g.drawRange.count !== Infinity || !g.attributes.normal || !g.attributes.position) return false;
    for (const k in g.attributes) if (!KEEP.has(k)) return false;
    if (m.userData.cabinWood && !g.attributes.woodGrain || m.userData.cabinInterior && !g.attributes.interiorMeters) return false;
    if (o.isInstancedMesh && (o.instanceColor || o.morphTexture || o.count * (g.index ? g.index.count : g.attributes.position.count) > 150000 || !o.count)) return false;
    if (g.attributes.position.count > 120000) return false;
    return plainShader(m);
  }
  const homeOf = o => { let p = o.parent; while (p && p !== root && !p.userData.cabinLayer) p = p.parent; return p; };
  const visibleUp = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const shape = o => [o.geometry, o.material, o.geometry.attributes.position.version, o.geometry.index?.version ?? 0, o.isInstancedMesh ? o.instanceMatrix.version + o.count * 1e6 : 0, o.castShadow, o.receiveShadow, o.renderOrder, o.parent];
  const same = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

  // A plain painted or metal finish has only its colour to tell it apart, so the colour can ride on the vertices.
  function lookKey(m) {
    if (!m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.onBeforeCompile !== nothing || m.vertexColors || m.alphaTest || m.polygonOffset || !m.depthWrite || !m.depthTest || MAPS.some(k => m[k])) return null;
    if (m.emissive.r + m.emissive.g + m.emissive.b > 0 && m.emissiveIntensity > 0) return null;
    return ['look', m.roughness, m.metalness, m.side, m.shadowSide, m.flatShading, m.envMapIntensity, m.fog, m.toneMapped, m.dithering].join();
  }
  const lookState = m => [m.version, m.color.r, m.color.g, m.color.b, m.roughness, m.metalness, m.emissive.r, m.emissive.g, m.emissive.b, m.side, m.opacity, m.transparent, m.visible, m.envMapIntensity, ...MAPS.map(k => m[k] ?? null)];

  // ---- joining
  const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();
  function* placed(o, homeInv) {            // the mesh's place, or each copy's, in its home's frame
    if (!o.isInstancedMesh) { _m.multiplyMatrices(homeInv, o.matrixWorld); yield 0; return; }
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _i); _m.multiplyMatrices(homeInv, o.matrixWorld).multiply(_i); if (Math.abs(_m.determinant()) > 1e-18) yield Math.fround(11 * Math.sin(_i.elements[12] * 2.29 + _i.elements[13] * 5.31 + _i.elements[14] * 3.97)); }
  }
  function* join(set, homeInv, extra, tint) {
    let nv = 0, ni = 0; for (const r of set) { const g = r.o.geometry, c = r.o.isInstancedMesh ? r.o.count : 1; nv += g.attributes.position.count * c; ni += (g.index ? g.index.count : g.attributes.position.count) * c; }
    const pos = new Float32Array(nv * 3), nor = extra ? new Float32Array(nv * 3) : null, idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), more = {};
    for (const [k, n] of Object.entries(extra || {})) more[k] = new Float32Array(nv * n);
    let v = 0, q = 0, work = 0;
    for (const r of set) {
      const g = r.o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, c = r.o.material.color, first = q;
      for (const seed of placed(r.o, homeInv)) {
        const e = _m.elements, flip = _m.determinant() < 0; if (nor) _n.getNormalMatrix(_m);
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = (v + i) * 3;
          pos[a] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[a + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[a + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          if (nor) { _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); nor[a] = _v.x; nor[a + 1] = _v.y; nor[a + 2] = _v.z; }
        }
        for (const k in more) {
          const A = g.attributes[k], n = extra[k], to = more[k];
          if (k === 'color' && tint) { for (let i = 0; i < P.count; i++) { to[(v + i) * n] = c.r; to[(v + i) * n + 1] = c.g; to[(v + i) * n + 2] = c.b; } continue; }
          if (A) for (let i = 0; i < P.count; i++) for (let j = 0; j < n; j++) to[(v + i) * n + j] = j < A.itemSize ? A.getComponent(i, j) : 1;
          if (k === 'woodGrain' && r.o.isInstancedMesh) for (let i = 0; i < P.count; i++) to[(v + i) * n + 3] += seed;      // each copy's own grain, as its shader would have chosen it
        }
        const count = I ? I.count : P.count;
        for (let i = 0; i < count; i += 3) { const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2; idx[q++] = v + a; idx[q++] = v + (flip ? d : b); idx[q++] = v + (flip ? b : d); }
        v += P.count; work += P.count; if (work > 6000) { work = 0; yield; }
      }
      r.span = [first, q - first];
    }
    const g = new THREE.BufferGeometry(), put = (k, a, n) => g.setAttribute(k, new THREE.BufferAttribute(v * n < a.length ? a.slice(0, v * n) : a, n));
    put('position', pos, 3); if (nor) put('normal', nor, 3); for (const k in more) put(k, more[k], extra[k]);
    g.setIndex(new THREE.BufferAttribute(q < idx.length ? idx.slice(0, q) : idx, 1)); g.computeBoundingSphere(); return g;
  }
  function mesh(home, geo, mat, when) {
    const o = new THREE.Mesh(geo, mat); o.matrixAutoUpdate = false; o.raycast = () => {};
    o.layers.test = function (l) { return on && stage !== '' && when() && layerTest.call(this, l); };
    home.g.add(o); return o;
  }
  function homeFor(node) {
    let h = homes.get(node); if (h) return h;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrixWorldAutoUpdate = true; group.add(g);
    h = { node, g, was: node.matrixWorld.clone() }; g.matrix.copy(node.matrixWorld); g.updateMatrixWorld(true); homes.set(node, h); return h;
  }

  function* build(list) {
    const main = new Map(), shade = new Map(), put = (m, k, r) => m.has(k) ? m.get(k).push(r) : m.set(k, [r]);
    for (const o of list) {
      const m = o.material, home = homeOf(o); if (!home) continue;
      const r = { o, home, was: shape(o), at: o.matrixWorld.clone(), main: null, shadow: null, out: false }; r.look = lookKey(m);
      const a = o.geometry.attributes, holes = m.alphaTest > 0 || m.alphaMap, cell = home === root ? [12, 14].map(i => Math.floor((o.matrixWorld.elements[i] - root.matrixWorld.elements[i]) / 12)).join() : '';
      put(main, [home.id, cell, r.look ?? m.uuid, o.receiveShadow, o.renderOrder, m.vertexColors ? a.color?.itemSize ?? 0 : '', a.uv1 ? 1 : 0].join('|'), r);
      if (o.castShadow && !holes) put(shade, [home.id, cell, m.shadowSide ?? m.side].join('|'), r);
    }
    for (const [map, shadow] of [[main, false], [shade, true]]) for (const set of map.values()) {
      if (set.length < 2 && !(set[0].o.isInstancedMesh && !shadow)) continue;
      const m0 = set[0].o.material, o0 = set[0].o, home = homeFor(set[0].home), tint = !shadow && set[0].look && new Set(set.map(r => r.o.material)).size > 1;
      const extra = shadow ? null : { uv: 2 };
      if (extra) { if (tint) extra.color = 3; else if (m0.vertexColors) { if (!o0.geometry.attributes.color) continue; extra.color = o0.geometry.attributes.color.itemSize; } if (m0.userData.cabinWood) extra.woodGrain = 4; if (m0.userData.cabinInterior) extra.interiorMeters = 3; if (o0.geometry.attributes.uv1) extra.uv1 = 2; }
      const inv = set[0].home.matrixWorld.clone().invert(), geo = yield* join(set, inv, extra, tint);
      let mat = m0;
      if (tint) { mat = m0.clone(); mat.color.set(0xffffff); mat.vertexColors = true; mat.name = 'Joined finishes'; for (const r of set) looks.has(r.o.material) || looks.set(r.o.material, lookState(r.o.material)); }
      if (shadow) mat = new THREE.MeshBasicMaterial({ side: m0.side, shadowSide: m0.shadowSide });
      const j = mesh(home, geo, mat, shadow ? () => stage === 'shadow' : () => stage === 'picture');
      j.name = shadow ? 'Joined shadows' : 'Joined'; j.castShadow = shadow; j.receiveShadow = !shadow && o0.receiveShadow; j.renderOrder = o0.renderOrder; j.updateMatrixWorld(true);
      for (const r of set) {
        r[shadow ? 'shadow' : 'main'] = { j, span: r.span, tint };
        if (r.out) cut(r[shadow ? 'shadow' : 'main']); else if (!live.has(r.o)) adopt(r);
      }
      yield 'joined';
    }
    for (const o of list) if (!live.has(o)) alone.add(o);
  }
  function adopt(r) {
    live.set(r.o, r); r.o.layers.test = function (l) { return !(on && !r.out && (stage === 'shadow' ? r.shadow : stage === 'picture' ? r.main : null)) && layerTest.call(this, l); };
    r.up = []; for (let p = r.o.parent; p && p !== r.home; p = p.parent) { let n = nodes.get(p); if (!n) nodes.set(p, n = { p, parent: p.parent, visible: p.visible, kids: new Set() }); n.kids.add(r); r.up.push(n); }
  }
  function drop(r) {              // cut one piece out of the joined meshes; it draws itself from now on
    if (r.out) return; r.out = true; delete r.o.layers.test; live.delete(r.o); tried.set(r.o, (tried.get(r.o) || 0) + 1); seen.delete(r.o);
    for (const n of r.up || []) { n.kids.delete(r); if (!n.kids.size) nodes.delete(n.p); }
    if (r.main) cut(r.main); if (r.shadow) cut(r.shadow);
  }
  function cut({ j, span }) { const I = j.geometry.index; I.array.fill(0, span[0], span[0] + span[1]); I.addUpdateRange(span[0], span[1]); I.needsUpdate = true; }

  // ---- every frame, before anything is drawn
  function check() {
    for (const h of homes.values()) if (!h.was.equals(h.node.matrixWorld)) {       // the whole cabin was moved: its pieces went along
      const by = h.node.matrixWorld.clone().multiply(h.was.clone().invert());
      for (const r of live.values()) if (r.home === h.node) { const to = by.clone().multiply(r.at).elements, now = r.o.matrixWorld.elements; if (to.every((x, i) => Math.abs(x - now[i]) < 1e-4)) r.at.copy(r.o.matrixWorld); }
      h.was.copy(h.node.matrixWorld); h.g.matrix.copy(h.was); h.g.updateMatrixWorld(true);
    }
    for (const n of [...nodes.values()]) if (n.p.visible !== n.visible || n.p.parent !== n.parent) for (const r of [...n.kids]) drop(r);
    for (const [m, was] of looks) if (!same(lookState(m), was)) { looks.delete(m); for (const r of [...live.values()]) if (r.o.material === m && r.main?.tint) drop(r); }
    for (const r of live.values()) {
      const o = r.o, w = r.was, a = r.at.elements, b = o.matrixWorld.elements, g = o.geometry;
      if (!o.visible || o.parent !== w[8] || g !== w[0] || o.material !== w[1] || g.attributes.position.version !== w[2] || (g.index?.version ?? 0) !== w[3] || o.castShadow !== w[5] || o.receiveShadow !== w[6] || o.renderOrder !== w[7] || (o.isInstancedMesh && o.instanceMatrix.version + o.count * 1e6 !== w[4])
        || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2] || a[4] !== b[4] || a[5] !== b[5] || a[6] !== b[6] || a[8] !== b[8] || a[9] !== b[9] || a[10] !== b[10] || a[12] !== b[12] || a[13] !== b[13] || a[14] !== b[14]) drop(r);
    }
  }
  const showHomes = () => { for (const h of homes.values()) h.g.visible = visibleUp(h.node); };

  // Look for more that has held still, now and then, and join it a little at a time so no frame waits for it.
  function look(dt) {
    if (job) { const t = performance.now(); do { const s = job.next(); if (s.done) { job = null; wait = 15; break; } if (s.value === 'joined') break; } while (performance.now() - t < 3); return; }
    if (!ready || !on || (wait -= dt) > 0) return; wait = 3;
    const fit = []; root.traverse(o => {
      if (!o.isMesh || live.has(o) || alone.has(o) || (tried.get(o) || 0) > 1 || !suits(o)) return;
      for (let p = o.parent; p && p !== root && !p.userData.cabinLayer; p = p.parent) if (!p.visible) return;
      const now = [...shape(o), ...o.matrixWorld.elements], had = seen.get(o); seen.set(o, now); if (had && same(had, now)) fit.push(o);
    });
    if (fit.length > 24) job = build(fit);
  }

  const drawScene = renderer.render.bind(renderer);
  renderer.render = (s, c) => { if (s !== scene || aside) return drawScene(s, c); stage = 'picture'; try { drawScene(s, c); } finally { stage = ''; } };
  const before = scene.onBeforeRender;
  scene.onBeforeRender = function (...a) { before?.apply(this, a); if (!on || aside) return; check(); showHomes(); };
  return {
    // Called with the shadow pass, after the walls have been put back up for the sun.
    shadows(draw) { const was = stage; stage = 'shadow'; if (on) showHomes(); try { return draw(); } finally { stage = was; } },
    start(from) { root = from; ready = true; wait = 1; },
    step: look,
    // A drawing of the scene that has nothing to do with the cabin, like the lake's mirror.
    apart(draw) { aside = true; try { draw(); } finally { aside = false; } },
    get on() { return on; }, set on(v) { on = !!v; group.visible = on; renderer.shadowMap.needsUpdate = true; },
    // A part that can fade out completely is not worth handing over while it is gone.
    skip(o, gone) { o.layers.test = function (l) { return !(on && stage === 'picture' && gone()) && layerTest.call(this, l); }; },
    get busy() { return !!job; },
    count() { let joined = 0; group.traverse(o => { if (o.isMesh) joined++; }); return { pieces: live.size, joined, homes: homes.size }; }
  };
}
