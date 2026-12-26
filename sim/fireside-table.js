import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function makeWickerTextures() {
  const S = 512, c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = c.height = b.width = b.height = S;
  const ctx = c.getContext('2d'), bctx = b.getContext('2d');
  ctx.fillStyle = '#4e3924'; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#181818'; bctx.fillRect(0, 0, S, S);
  const cols = 16, rows = 32, cw = S / cols, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const over = (r + col) % 2 === 0;
      const x = col * cw, y = r * rh;
      const tone = 0.88 + 0.24 * Math.sin(r * 12.7 + col * 5.3) * 0.5;
      const g = ctx.createLinearGradient(x, y, x + cw, y);
      const hi = over ? [178 * tone, 138 * tone, 92 * tone] : [132 * tone, 98 * tone, 62 * tone];
      const lo = over ? [120 * tone, 88 * tone, 54 * tone] : [86 * tone, 62 * tone, 38 * tone];
      g.addColorStop(0, `rgb(${lo.map(Math.round).join(',')})`);
      g.addColorStop(0.5, `rgb(${hi.map(Math.round).join(',')})`);
      g.addColorStop(1, `rgb(${lo.map(Math.round).join(',')})`);
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1.5, cw - 2, rh - 3);
      ctx.fillStyle = 'rgba(60,38,18,0.16)';
      ctx.fillRect(x + 1, y + rh * 0.48, cw - 2, 1);
      const bg = bctx.createLinearGradient(x, y, x + cw, y);
      bg.addColorStop(0, over ? '#555' : '#282828');
      bg.addColorStop(0.5, over ? '#ececec' : '#777');
      bg.addColorStop(1, over ? '#555' : '#282828');
      bctx.fillStyle = bg;
      bctx.fillRect(x + 1, y + 1.5, cw - 2, rh - 3);
    }
  }
  const map = new THREE.CanvasTexture(c), bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const t of [map, bumpMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.4); t.anisotropy = 8; }
  return { map, bumpMap };
}

function makeCeramicTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#466156'); g.addColorStop(0.45, '#59786b'); g.addColorStop(0.85, '#6a8676'); g.addColorStop(1, '#8c7d6b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 3) {
    ctx.fillStyle = `rgba(255,248,235,${0.02 + 0.025 * Math.sin(y * 0.14)})`;
    ctx.fillRect(0, y, S, 2);
  }
  let s = 42;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rnd() > 0.35 ? 'rgba(54,42,32,0.28)' : 'rgba(225,214,194,0.22)';
    ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S, 0.7 + rnd() * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return map;
}

function makeLinenTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3e3c7'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < S; i += 3) {
    ctx.fillStyle = 'rgba(140,112,78,0.10)'; ctx.fillRect(0, i, S, 1);
    ctx.fillStyle = 'rgba(110,88,60,0.08)'; ctx.fillRect(i, 0, 1, S);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(3, 2); map.anisotropy = 8;
  return map;
}

function makeBookCoverTexture(baseHex, accentHex, titleLines, author) {
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < W; i += 2) {
    ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(0, i, W, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.055)'; ctx.fillRect(i, 0, 1, H);
  }

  ctx.strokeStyle = accentHex; ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  ctx.save(); ctx.strokeStyle = accentHex; ctx.globalAlpha = 0.65; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W / 2, H * 0.62, 34, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H * 0.62, 18, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  ctx.fillStyle = accentHex; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 34px Georgia, "Times New Roman", serif';
  const startY = titleLines.length === 1 ? H * 0.30 : H * 0.25;
  titleLines.forEach((line, idx) => ctx.fillText(line, W / 2, startY + idx * 42));
  ctx.font = 'italic 22px Georgia, "Times New Roman", serif';
  ctx.globalAlpha = 0.9;
  ctx.fillText(author, W / 2, H * 0.81);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;

  map.center.set(0.5, 0.5); map.rotation = Math.PI;
  return map;
}

function makeBookSpineTexture(baseHex, accentHex, title, author) {
  const W = 640, H = 96, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < W; i += 2) {
    ctx.fillStyle = 'rgba(0,0,0,0.06)'; ctx.fillRect(i, 0, 1, H);
  }
  ctx.fillStyle = accentHex;
  for (const x of [36, 46, W - 46, W - 36]) ctx.fillRect(x, 6, 3, H - 12);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = 'bold 21px Georgia, "Times New Roman", serif';
  ctx.fillText(title, 66, H * 0.50);
  ctx.textAlign = 'right';
  ctx.font = 'italic 17px Georgia, "Times New Roman", serif';
  ctx.fillText(author, W - 66, H * 0.51);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

function makePagesTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ece2cc'; ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? 'rgba(130,110,82,0.24)' : 'rgba(160,140,108,0.13)';
    ctx.fillRect(0, y, S, 1);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  return map;
}

function makeTerracottaTextures() {
  const S = 512, c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = c.height = b.width = b.height = S;
  const ctx = c.getContext('2d'), bctx = b.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#c6835c'); g.addColorStop(0.22, '#be7a53'); g.addColorStop(0.75, '#a86743'); g.addColorStop(1, '#8b5134');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 4) {
    const a = 0.03 + 0.03 * Math.sin(y * 0.22);
    ctx.fillStyle = `rgba(236,216,196,${a})`; ctx.fillRect(0, y, S, 2);
    bctx.fillStyle = `rgba(200,200,200,${a * 2.5})`; bctx.fillRect(0, y, S, 2);
  }
  let s = 17; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 2200; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.6 + rnd() * 2.1;
    ctx.fillStyle = rnd() > 0.45 ? 'rgba(240,224,206,0.13)' : 'rgba(65,34,18,0.16)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    bctx.fillStyle = rnd() > 0.5 ? 'rgba(220,220,220,0.22)' : 'rgba(40,40,40,0.22)';
    bctx.beginPath(); bctx.arc(x, y, r, 0, Math.PI * 2); bctx.fill();
  }
  const map = new THREE.CanvasTexture(c), bumpMap = new THREE.CanvasTexture(b);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  map.anisotropy = bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

function makeLeafTexture() {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.98);
  ctx.bezierCurveTo(W * 0.08, H * 0.72, W * 0.10, H * 0.28, W * 0.5, H * 0.03);
  ctx.bezierCurveTo(W * 0.90, H * 0.28, W * 0.92, H * 0.72, W * 0.5, H * 0.98);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, '#274729'); g.addColorStop(0.55, '#3b6a3b'); g.addColorStop(1, '#588a4c');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();

  ctx.strokeStyle = 'rgba(148,192,118,0.65)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(W * 0.5, H * 0.98); ctx.lineTo(W * 0.5, H * 0.06); ctx.stroke();

  ctx.lineWidth = 1.8; ctx.strokeStyle = 'rgba(136,182,108,0.42)';
  for (let i = 1; i <= 11; i++) {
    const y = H * (0.90 - i * 0.072);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5, y);
      ctx.quadraticCurveTo(W * (0.5 + s * 0.22), y - 16, W * (0.5 + s * 0.42), y - 42);
      ctx.stroke();
    }
  }
  ctx.restore();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return map;
}

let mats;
function consoleMaterials() {
  if (mats) return mats;
  const grain = new THREE.TextureLoader().load(new URL('./cabin-oak.webp', import.meta.url).href);
  grain.wrapS = grain.wrapT = THREE.MirroredRepeatWrapping;
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 8;
  const wicker = makeWickerTextures();
  const ceramicMap = makeCeramicTexture();
  const linenMap = makeLinenTexture();
  const pagesMap = makePagesTexture();
  const clay = makeTerracottaTextures();
  const leafMap = makeLeafTexture();
  mats = {
    top: new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.004, color: 0xe6cda9, roughness: 0.42 }),
    body: new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.004, color: 0xb79473, roughness: 0.54 }),
    drawer: new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.004, color: 0xcca986, roughness: 0.50 }),
    dark: new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.004, color: 0x8e6f52, roughness: 0.60 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a35d, roughness: 0.34, metalness: 0.68 }),
    ceramic: new THREE.MeshStandardMaterial({ map: ceramicMap, roughness: 0.28, metalness: 0.06 }),
    pot: new THREE.MeshStandardMaterial({ map: clay.map, bumpMap: clay.bumpMap, bumpScale: 0.005, roughness: 0.82 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x261b13, roughness: 0.97 }),
    pebble: new THREE.MeshStandardMaterial({ color: 0x7c746a, roughness: 0.85 }),
    stem: new THREE.MeshStandardMaterial({ color: 0x355934, roughness: 0.72 }),
    leaf: new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: 0.35, transparent: false, roughness: 0.56, side: THREE.DoubleSide }),
    shade: new THREE.MeshStandardMaterial({ map: linenMap, color: 0xfff5e2, emissive: 0xffc67c, emissiveIntensity: 0.45, roughness: 0.88, side: THREE.DoubleSide }),
    basket: new THREE.MeshStandardMaterial({ map: wicker.map, bumpMap: wicker.bumpMap, bumpScale: 0.012, roughness: 0.90 }),
    pages: new THREE.MeshStandardMaterial({ map: pagesMap, roughness: 0.92 }),
    books: [
      {
        cover: new THREE.MeshStandardMaterial({ map: makeBookCoverTexture('#22374a', '#d7b56d', ['THE CONSCIOUS', 'MIND'], 'D. Chalmers'), roughness: 0.76 }),
        spine: new THREE.MeshStandardMaterial({ map: makeBookSpineTexture('#22374a', '#d7b56d', 'THE CONSCIOUS MIND', 'CHALMERS'), roughness: 0.76 }),
      },
      {
        cover: new THREE.MeshStandardMaterial({ map: makeBookCoverTexture('#652e27', '#dfc080', ['MIND AND', 'COSMOS'], 'Thomas Nagel'), roughness: 0.76 }),
        spine: new THREE.MeshStandardMaterial({ map: makeBookSpineTexture('#652e27', '#dfc080', 'MIND AND COSMOS', 'NAGEL'), roughness: 0.76 }),
      },
      {
        cover: new THREE.MeshStandardMaterial({ map: makeBookCoverTexture('#2f4a33', '#d9bc77', ['GÖDEL, ESCHER,', 'BACH'], 'D. Hofstadter'), roughness: 0.76 }),
        spine: new THREE.MeshStandardMaterial({ map: makeBookSpineTexture('#2f4a33', '#d9bc77', 'GÖDEL, ESCHER, BACH', 'HOFSTADTER'), roughness: 0.76 }),
      },
    ],
  };
  return mats;
}

export function finishFiresideTable(group) {

  group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return group;
}

export function buildFiresideTable(_width, _depth, _top) {
  const m = consoleMaterials();
  const group = new THREE.Group();
  group.name = 'Entryway console';

  const W = 1.38, D = 0.44, H = 0.80;
  const zShift = 0.14;
  const box = (w, h, d, mat, x, y, z, r = 0.008, grain = 'x') => {
    const geo = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, h / 3, d / 3));
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
      let u = grain === 'y' ? py : px, v = grain === 'y' ? (nx > nz ? pz : px) : (ny > nz ? pz : py);
      if (grain === 'x' && nx > 0.75) { u = pz; v = py; }
      uv.setXY(i, u / 1.15 + x * 1.3, v / 0.46 + y * 0.7);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z + zShift);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.indoor = true;
    group.add(mesh);
    return mesh;
  };

  box(W, 0.036, D, m.top, 0, H - 0.018, 0, 0.009);

  const caseH = 0.175, caseY = H - 0.036 - caseH / 2;
  box(W - 0.06, caseH, D - 0.05, m.body, 0, caseY, 0, 0.006);

  const dw = (W - 0.14) / 3;
  for (const i of [-1, 0, 1]) {
    const dx = i * (dw + 0.016);
    box(dw, caseH - 0.032, 0.022, m.drawer, dx, caseY, -(D - 0.05) / 2 - 0.006, 0.004);
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 16, Math.PI), m.brass);
    pull.position.set(dx, caseY + 0.004, -(D - 0.05) / 2 - 0.019 + zShift);
    pull.rotation.z = Math.PI;
    pull.castShadow = true; pull.userData.indoor = true;
    group.add(pull);
  }

  const legH = H - 0.036;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(0.048, legH, 0.048, m.dark, sx * (W / 2 - 0.055), legH / 2, sz * (D / 2 - 0.055), 0.006, 'y');
    }
  }

  const shelfY = 0.19;
  for (const sx of [-1, 1]) box(0.032, 0.024, D - 0.12, m.dark, sx * (W / 2 - 0.055), shelfY, 0, 0.004);
  for (let i = -2; i <= 2; i++) {
    box(W - 0.12, 0.018, 0.052, m.body, 0, shelfY + 0.006, i * 0.068, 0.003);
  }

  const basket = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.21, 0.30, 3, 0.028), m.basket);
  basket.position.set(-0.36, shelfY + 0.12, zShift);
  basket.castShadow = basket.receiveShadow = true; basket.userData.indoor = true;
  group.add(basket);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 8, 24), m.dark);
  rim.rotation.x = Math.PI / 2; rim.scale.set(1.22, 1.0, 1);
  rim.position.set(-0.36, shelfY + 0.222, zShift);
  rim.userData.indoor = true; group.add(rim);

  function addHardcover(bw, bh, bd, bm, bx, by, bz, ry) {
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz + zShift); bg.rotation.y = ry;
    const covT = 0.004;
    const topC = new THREE.Mesh(new THREE.BoxGeometry(bw, covT, bd), bm.cover);
    topC.position.y = bh / 2 - covT / 2;
    const botC = new THREE.Mesh(new THREE.BoxGeometry(bw, covT, bd), bm.cover);
    botC.position.y = -bh / 2 + covT / 2;

    const spine = new THREE.Mesh(new RoundedBoxGeometry(0.014, bh, bd, 2, 0.004), bm.spine);
    spine.position.x = bw / 2 - 0.006;
    const pages = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.012, bh - covT * 2.1, bd - 0.010), m.pages);
    pages.position.x = -0.003;
    bg.add(topC, botC, spine, pages);
    bg.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.indoor = true; } });
    group.add(bg);
  }
  addHardcover(0.195, 0.042, 0.270, m.books[0], 0.28, shelfY + 0.036, -0.01, 0.05);
  addHardcover(0.180, 0.036, 0.250, m.books[1], 0.27, shelfY + 0.075, 0.0, -0.07);
  addHardcover(0.175, 0.038, 0.240, m.books[2], 0.28, shelfY + 0.112, 0.005, 0.04);

  const lx = -0.44, lz = 0.03 + zShift;
  const lampBase = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.065, 0), new THREE.Vector2(0.088, 0.07),
    new THREE.Vector2(0.082, 0.16), new THREE.Vector2(0.045, 0.23), new THREE.Vector2(0.022, 0.26),
  ], 24), m.ceramic);
  lampBase.position.set(lx, H, lz); lampBase.castShadow = true; lampBase.userData.indoor = true;
  group.add(lampBase);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 10), m.brass);
  stem.position.set(lx, H + 0.29, lz); stem.userData.indoor = true; group.add(stem);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.165, 0.21, 28, 1, true), m.shade);
  shade.position.set(lx, H + 0.37, lz); shade.castShadow = true; shade.userData.indoor = true;
  group.add(shade);
  const glow = new THREE.PointLight(0xffcb88, 0.95, 3.6, 2);
  glow.position.set(lx, H + 0.34, lz); glow.userData.indoor = true;
  group.add(glow);

  const px = 0.06, pz = 0.02 + zShift;
  const saucer = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0), new THREE.Vector2(0.078, 0), new THREE.Vector2(0.092, 0.018),
    new THREE.Vector2(0.086, 0.020), new THREE.Vector2(0.074, 0.006), new THREE.Vector2(0.001, 0.006),
  ], 28), m.pot);
  saucer.position.set(px, H, pz); saucer.castShadow = saucer.receiveShadow = true; saucer.userData.indoor = true;
  group.add(saucer);

  const planter = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(0.001, 0.006), new THREE.Vector2(0.062, 0.006),
    new THREE.Vector2(0.074, 0.055), new THREE.Vector2(0.085, 0.118),
    new THREE.Vector2(0.094, 0.122), new THREE.Vector2(0.095, 0.146),
    new THREE.Vector2(0.088, 0.150), new THREE.Vector2(0.078, 0.146),
    new THREE.Vector2(0.074, 0.125),
  ], 32), m.pot);
  planter.position.set(px, H, pz); planter.castShadow = planter.receiveShadow = true; planter.userData.indoor = true;
  group.add(planter);

  const soil = new THREE.Mesh(new THREE.SphereGeometry(0.074, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), m.soil);
  soil.scale.set(1, 0.22, 1); soil.position.set(px, H + 0.126, pz); soil.userData.indoor = true;
  group.add(soil);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.15, rr = 0.032 + (i % 2) * 0.022;
    const peb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.0075 + (i % 3) * 0.002, 0), m.pebble);
    peb.scale.set(1.2, 0.55, 0.9);
    peb.position.set(px + Math.cos(a) * rr, H + 0.136, pz + Math.sin(a) * rr);
    peb.userData.indoor = true; group.add(peb);
  }

  function makeCurvedLeaf(w, len, droop) {
    const geo = new THREE.PlaneGeometry(w, len, 3, 6);
    const fp = geo.attributes.position;
    for (let j = 0; j < fp.count; j++) {
      const x = fp.getX(j), y = fp.getY(j);
      const t = (y + len / 2) / len;
      const cup = -Math.abs(x) * 0.18;
      fp.setY(j, t * len);
      fp.setZ(j, droop * t * t + cup);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const tiers = [
    { count: 6, r0: 0.012, h0: 0.135, stemH: 0.075, w: 0.072, len: 0.165, droop: 0.065, tilt: 0.28 },
    { count: 9, r0: 0.022, h0: 0.132, stemH: 0.055, w: 0.082, len: 0.195, droop: 0.105, tilt: 0.62 },
    { count: 7, r0: 0.030, h0: 0.128, stemH: 0.038, w: 0.076, len: 0.175, droop: 0.125, tilt: 0.94 },
  ];
  tiers.forEach((tier, ti) => {
    const leafGeo = makeCurvedLeaf(tier.w, tier.len, tier.droop);
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + ti * 0.48 + (i % 2) * 0.12;
      const sx = px + Math.sin(a) * tier.r0, sz = pz + Math.cos(a) * tier.r0;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, H + tier.h0, sz),
        new THREE.Vector3(sx + Math.sin(a) * 0.025, H + tier.h0 + tier.stemH * 0.65, sz + Math.cos(a) * 0.025),
        new THREE.Vector3(sx + Math.sin(a) * 0.048, H + tier.h0 + tier.stemH, sz + Math.cos(a) * 0.048),
      ]);
      const st = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.0028, 5, false), m.stem);
      st.userData.indoor = true; group.add(st);
      const tip = curve.getPoint(1);
      const leaf = new THREE.Mesh(leafGeo, m.leaf);
      leaf.position.copy(tip);
      leaf.rotation.set(tier.tilt + (i % 3) * 0.07, a, (i % 2 ? 1 : -1) * 0.08, 'YXZ');
      leaf.castShadow = leaf.receiveShadow = true; leaf.userData.indoor = true;
      group.add(leaf);
    }
  });

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.082, 0.016, 24), m.brass);
  tray.position.set(0.45, H + 0.008, -0.02 + zShift);
  tray.castShadow = tray.receiveShadow = true; tray.userData.indoor = true;
  group.add(tray);

  group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  return group;
}
