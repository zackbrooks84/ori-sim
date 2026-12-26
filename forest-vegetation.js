import * as THREE from 'three';
import { inPatches } from './patches.js';

const TAU = Math.PI * 2;
const up = new THREE.Vector3(0, 1, 0);

function leafSpray() {
  const geometry = new THREE.PlaneGeometry(1, 1, 2, 3);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), v = p.getY(i) + 0.5;
    p.setXYZ(i, x, 0.20 * Math.sin(v * Math.PI) - 0.26 * x * x, v);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function instanceBatch(parent, name, geometry, material, matrices, colors, patch) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  mesh.name = name;
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i]);
    if (colors) mesh.setColorAt(i, colors[i]);
  }
  mesh.receiveShadow = true;
  parent.add(mesh);
  inPatches(mesh, patch);
}

function trunkFlare() {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 32, 5, true);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5, x = p.getX(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const ridges = (0.5 + 0.5 * Math.cos(5 * a + 0.8 * Math.sin(3 * a))) ** 3;
    const radius = 0.94 + (1 - y) ** 2 * (0.13 + 0.82 * ridges);
    p.setXYZ(i, x * radius, y, z * radius);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function addBranchesAndLeaves(forest, texture, bark, random) {
  const leaves = [], colors = [], branches = [], flares = [];
  const direction = new THREE.Vector3(), transform = new THREE.Object3D();
  function wood(start, end, radius) {
    direction.subVectors(end, start);
    const length = direction.length();
    transform.position.copy(start).lerp(end, 0.5);
    transform.quaternion.setFromUnitVectors(up, direction.divideScalar(length));
    transform.scale.set(radius, length, radius);
    transform.updateMatrix();
    branches.push(transform.matrix.clone());
  }
  function sprig(origin, angle, length, width, pitch, tint) {
    transform.position.copy(origin);
    transform.rotation.set(-pitch, angle, (random() - 0.5) * 0.85, 'YXZ');
    transform.scale.set(width, length, length);
    transform.updateMatrix();
    leaves.push(transform.matrix.clone());
    colors.push(new THREE.Color().setRGB(tint * (0.76 + random() * 0.22),
      tint * (0.89 + random() * 0.16), tint * (0.67 + random() * 0.24)));
  }
  function fan(x, z, crown, trunkRadius, shrub) {
    const arms = shrub ? 10 : 7;
    const rotation = random() * TAU;
    for (let i = 0; i < arms; i++) {
      const angle = rotation + i * 2.39996 + random() * 0.35;
      const dx = Math.sin(angle) * crown.rx, dz = Math.cos(angle) * crown.rz;
      const level = i / (arms - 1);
      const reach = (1 - level * 0.52) * (0.82 + random() * 0.27);
      const base = new THREE.Vector3(x, Math.max(0.035, crown.y - crown.ry * (1.4 - 0.8 * level)), z);
      const fork = new THREE.Vector3(crown.x + dx * reach * 0.42,
        crown.y + crown.ry * (level * 1.3 - 0.75), crown.z + dz * reach * 0.42);
      wood(base, fork, trunkRadius * (0.23 + random() * 0.18));
      const length = Math.hypot(dx, dz) * reach;
      for (const side of [-1, 0, 1]) {
        const yaw = angle + side * (0.47 + random() * 0.25);
        const spread = length * (0.19 + random() * 0.12);
        const tip = new THREE.Vector3(fork.x + Math.sin(yaw) * spread,
          fork.y + crown.ry * (0.07 + random() * 0.27), fork.z + Math.cos(yaw) * spread);
        wood(fork, tip, trunkRadius * (shrub ? 0.14 : 0.10));
        sprig(tip, yaw, length * (0.55 + random() * 0.23), length * (0.66 + random() * 0.25),
          (shrub ? 0.16 : 0.03) + level * 0.76 + (random() - 0.5) * 1.02,
          (0.70 + level * 0.23 + random() * 0.19) * (0.84 + crown.col * 0.22));
      }
    }
  }
  for (const tree of forest.trees) {
    transform.position.set(tree.x, -0.012, tree.z);
    transform.rotation.set(0, random() * TAU, 0);
    transform.scale.set(tree.r, tree.r * (1.4 + random()), tree.r);
    transform.updateMatrix();
    flares.push(transform.matrix.clone());
    for (const crown of tree.crowns) fan(tree.x, tree.z, crown, tree.r, false);
  }
  for (const bush of forest.bushes) fan(bush.x, bush.z, bush, bush.rx * 0.055, true);

  const foliage = new THREE.MeshLambertMaterial({
    map: texture, alphaTest: 0.32, side: THREE.DoubleSide
  });
  const group = new THREE.Group();
  group.name = 'Woodland foliage';
  const woodMaterial = new THREE.MeshLambertMaterial({ map: bark });
  instanceBatch(group, 'Trunk flares', trunkFlare(), woodMaterial, flares, null, 14);
  instanceBatch(group, 'Boughs', new THREE.CylinderGeometry(0.52, 1, 1, 6, 1, true),
    woodMaterial, branches, null, 14);
  instanceBatch(group, 'Leaf sprays', leafSpray(), foliage, leaves, colors, 14);
  forest.g.add(group);
}

export async function dressForest(forest, random) {
  const loader = new THREE.TextureLoader();
  const [bark, leaves] = await Promise.all(['bark', 'leaves'].map(name =>
    loader.loadAsync(new URL('./forest-' + name + '.webp', import.meta.url).href)));
  for (const texture of [bark, leaves]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }
  const trunkMap = bark.clone();
  trunkMap.wrapS = trunkMap.wrapT = THREE.RepeatWrapping;
  trunkMap.repeat.set(2, 12);
  const material = forest.trunks.material;
  material.map.dispose();
  material.map = material.bumpMap = trunkMap;
  material.bumpScale = 0.055;
  material.needsUpdate = true;
  addBranchesAndLeaves(forest, leaves, bark, random);

  forest.canopy.visible = false;
}

export function firGeometry(random) {
  const vertices = [], colors = [], faces = [];
  const tiers = 6, spokes = 14;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers, base = vertices.length / 3, phase = random() * TAU;
    vertices.push(0, Math.min(0.5, -0.26 + (i + 1) / tiers), 0);
    colors.push(0.96, 1, 0.94);
    for (let j = 0; j < spokes * 2; j++) {
      const tip = j % 2 === 0, angle = phase + j * Math.PI / spokes;
      const r = (1 - t * 0.85) * (tip ? 0.77 + 0.23 * random() : 0.48 + 0.12 * random());
      vertices.push(Math.sin(angle) * r, -0.49 + t * 0.91 + (tip ? 0 : 0.055) + random() * 0.04, Math.cos(angle) * r);
      const k = tip ? 0.72 + random() * 0.20 : 0.45 + random() * 0.15;
      colors.push(k, k, k);
      faces.push(base, base + 1 + j, base + 1 + (j + 1) % (spokes * 2));
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces); geo.computeVertexNormals();
  return geo;
}

function pineCrown(random) {
  const positions = [], uvs = [], colors = [], indices = [];
  const floor = 0.13 + random() * 0.18, radius = 0.15 + random() * 0.065;
  const branchCount = 66 + Math.floor(random() * 26);
  const slope = random(), phase = random() * TAU;
  function bough(y, yaw, reach, width, rise, sag, brightness, taper = 0) {
    const start = positions.length / 3, sin = Math.sin(yaw), cos = Math.cos(yaw);
    const twist = (random() - 0.5) * 0.55;
    for (let row = 0; row < 4; row++) {
      const v = row / 3;
      for (let column = 0; column < 3; column++) {
        const narrow = 1 - taper * v, side = (column - 1) * narrow, across = side * width * 0.5;
        const along = reach * v + across * twist * v;
        positions.push(cos * across + sin * along,
          y + v * rise - sag * Math.sin(v * Math.PI) -
          Math.abs(across) * (0.25 + 0.65 * Math.sin(v * Math.PI)),
          cos * along - sin * across);
        uvs.push(0.5 + side / 2, v * (1 - 0.35 * taper));
        const light = brightness * (0.73 + 0.27 * v);
        colors.push(light * 0.94, light, light * 0.91);
        if (row < 3 && column < 2) {
          const i = start + row * 3 + column;
          indices.push(i, i + 3, i + 1, i + 1, i + 3, i + 4);
        }
      }
    }
  }
  for (let i = 0; i < branchCount; i++) {
    const t = (i + random() * 0.7) / branchCount;
    const y = floor + (0.985 - floor) * t;
    const yaw = phase + i * 2.39996 + (random() - 0.5) * 0.75;
    const envelope = (1 - t) ** (0.68 + 0.19 * slope);
    const reach = radius * envelope * (0.77 + 0.30 * random() + 0.10 * Math.cos(2 * yaw + phase));
    const rise = reach * ((0.26 + 0.83 * slope) * t - 0.19 + (random() - 0.5) * 0.52);
    bough(y, yaw, reach, reach * (0.63 + random() * 0.43), rise,
      reach * (0.12 + 0.29 * random()), 0.80 + 0.18 * t + 0.14 * random());
  }
  // the leader: the topmost shoot, drawn out to a point
  for (let i = 0; i < 4; i++) bough(0.925, phase + i * TAU / 4, 0.004, 0.026, 0.085, 0, 1, 0.94);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export async function dressValleyPines(original, random, patch = 30) {
  const loader = new THREE.TextureLoader();
  const [needles, bark] = await Promise.all(['forest-pine.webp', 'forest-bark.webp'].map(file =>
    loader.loadAsync(new URL(file, import.meta.url).href)));
  for (const texture of [needles, bark]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }
  bark.wrapT = THREE.RepeatWrapping;
  bark.repeat.y = 6;
  const wood = new THREE.MeshLambertMaterial({ map: bark });
  const foliage = new THREE.MeshLambertMaterial({
    map: needles, alphaTest: 0.24, vertexColors: true, side: THREE.DoubleSide
  });
  const grove = new THREE.Group();
  grove.name = 'Valley pines';
  const variants = Array.from({ length: 6 }, () => ({ matrices: [], colors: [] }));
  const matrix = new THREE.Matrix4(), tree = new THREE.Object3D(), trunks = [];
  for (let i = 0; i < original.count; i++) {
    original.getMatrixAt(i, matrix);
    matrix.decompose(tree.position, tree.quaternion, tree.scale);
    const height = tree.scale.y, width = height * (0.92 + 0.16 * random());
    tree.position.y -= height * 0.5;
    tree.rotation.set((random() - 0.5) * 0.044, random() * TAU, (random() - 0.5) * 0.052);
    tree.scale.set(width, height, width);
    tree.updateMatrix();
    const placement = tree.matrix.clone();
    trunks.push(placement);
    const variant = variants[Math.floor(random() * variants.length)];
    variant.matrices.push(placement);
    const k = 0.74 + random() * 0.28;
    variant.colors.push(new THREE.Color().setRGB(k * (0.80 + random() * 0.18), k, k * (0.85 + random() * 0.20)));
  }
  const trunk = new THREE.CylinderGeometry(0.0015, 0.018, 1, 8, 1, true);
  trunk.translate(0, 0.5, 0);
  instanceBatch(grove, 'Pine trunks', trunk, wood, trunks, null, patch);
  for (const variant of variants)
    instanceBatch(grove, 'Pine boughs', pineCrown(random), foliage, variant.matrices, variant.colors, patch);
  original.parent.add(grove);
  original.visible = false;
  return grove;
}
