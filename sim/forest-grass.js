import * as THREE from 'three';

export function meadowTuft() {
  const positions = [], normals = [], colors = [], indices = [];
  function blade(angle, height, width, reach, curl) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const first = positions.length / 3;
    function point(t, across, green) {
      const along = reach * t * t, sideways = across + curl * t * t * t;
      positions.push(dx * along - dz * sideways, height * t, dz * along + dx * sideways);
      normals.push(-dx, 0.08 + 0.18 * t, -dz);
      colors.push(...green);
    }
    point(0, -width * 0.65, [0.14, 0.17, 0.105]);
    point(0, width * 0.65, [0.18, 0.21, 0.13]);
    point(0.58, -width, [0.38, 0.46, 0.30]);
    point(0.58, width, [0.50, 0.58, 0.39]);
    point(1, 0, [0.77, 0.75, 0.53]);
    indices.push(first, first + 1, first + 2, first + 2, first + 1, first + 3,
      first + 2, first + 3, first + 4);
  }
  blade(0.28, 1, 0.0044, 0.038, -0.014);
  blade(2.65, 0.69, 0.0055, 0.054, 0.009);
  blade(4.71, 0.47, 0.006, 0.067, -0.011);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

// Grass over the whole clearing, the same everywhere, a little longer in some places than others.
// The tufts come in no particular order, so drawing only the first part of a patch thins it evenly.
export function meadowBlades(radius, random, perSquareMetre = 230) {
  const reach = radius + 1.2, count = Math.round(Math.PI * reach * reach * perSquareMetre);
  const mesh = new THREE.InstancedMesh(meadowTuft(), meadowMaterial(), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let k = 0;
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2, d = Math.sqrt(random()) * reach, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (random() < (d - radius + 1.5) / 3) continue;                       // thinning out toward the leaves
    const tall = 0.5 + 0.25 * Math.sin(x * 0.83 + 1.7 * Math.sin(z * 0.41)) + 0.25 * Math.sin(z * 1.07 + 1.3 * Math.sin(x * 0.57 + 2));
    q.setFromEuler(e.set((random() - 0.5) * 0.5, random() * Math.PI * 2, (random() - 0.5) * 0.5));
    mesh.setMatrixAt(k, m.compose(p.set(x, 0, z), q, s.set(1, (0.045 + 0.105 * random()) * (0.8 + 0.5 * tall), 1)));
    mesh.setColorAt(k++, c.setRGB(0.22 + random() * 0.18, 0.40 + random() * 0.24, 0.12 + random() * 0.08));
  }
  mesh.count = k; mesh.receiveShadow = true;
  return mesh;
}
// Far off, blades run together: patches there are drawn with fewer of them. `patches` is what inPatches gave back.
export function thinMeadow(patches, camera, center) {
  for (const part of patches.children) {
    part.userData.all ??= part.count;
    const b = part.boundingSphere.center, away = Math.max(0, Math.hypot(b.x + center.x - camera.x, camera.y, b.z + center.z - camera.z) - 5);
    part.count = Math.ceil(part.userData.all * Math.min(1, Math.max(0.28, 1.1 - away / 14)));
  }
}

export function meadowMaterial() {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.8 });

  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 root = instanceMatrix[3].xz;
      transformed.xz *= 1.55 + 0.35 * sin(root.x * 1.7 + cos(root.y)) * cos(root.y * 1.3);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;');
  };
  return mat;
}

export function wildflowerGeometry() {
  const positions = [], colors = [], tint = [], indices = [];
  function point(x, y, z, color, petal = 0) {
    positions.push(x, y, z);
    colors.push(...color);
    tint.push(petal);
    return tint.length - 1;
  }
  const green = [0.10, 0.23, 0.055], pollen = [0.93, 0.49, 0.055];

  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3, x = 0.00105 * Math.cos(a), z = 0.00105 * Math.sin(a);
    point(x - 0.013, -0.17, z - 0.004, green);
    point(x, 0, z, green);
  }
  for (let k = 0; k < 3; k++) {
    const a = k * 2, b = ((k + 1) % 3) * 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  for (const dir of [-1, 1]) {
    const y = dir < 0 ? -0.064 : -0.041;
    const s = point(-0.004, y, -0.001, green);
    point(0.011 * dir, y + 0.011, -0.005, green);
    point(0.026 * dir, y + 0.025, 0.004, [0.19, 0.32, 0.08]);
    point(0.010 * dir, y + 0.009, 0.005, green);
    indices.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  const center = point(0, 0.0055, 0, pollen);
  const petals = 7;
  for (let k = 0; k < petals; k++) {
    const a = 2 * Math.PI * k / petals;
    function radial(r, w, lift, color, petal) {
      const x = r * Math.cos(a) - w * Math.sin(a);
      const z = r * Math.sin(a) + w * Math.cos(a);
      return point(x, lift + x * 0.24, z, color, petal);
    }
    const rim = radial(0.0046, 0, 0.002, pollen, 0);
    const base = radial(0.003, 0, 0.001, [0.85, 0.68, 0.45], 1);
    radial(0.013, -0.0053, 0.004, [0.92, 0.91, 0.85], 1);
    radial(0.019 + 0.002 * Math.sin(k * 3), 0, 0.006, [1, 1, 0.96], 1);
    radial(0.013, 0.0053, 0.004, [1, 0.97, 0.92], 1);
    indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
    const nextRim = center + 1 + ((k + 1) % petals) * 5;
    indices.push(center, nextRim, rim);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('petalTint', new THREE.Float32BufferAttribute(tint, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function wildflowerMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87, side: THREE.DoubleSide });

  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float petalTint;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(color.rgb, vColor.rgb, petalTint);');
  };
  return mat;
}

export async function dressTurf(material, cabinFootprint, wingFootprint) {

  material.onBeforeCompile = shader => {
    shader.uniforms.cabinFootprint = { value: cabinFootprint };
    shader.uniforms.wingFootprint = { value: wingFootprint };
    shader.vertexShader = 'varying vec2 vLawnUv, vGroundMeters;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n vLawnUv = uv; vGroundMeters = vec2(position.x,-position.y);');
    shader.fragmentShader = `varying vec2 vLawnUv, vGroundMeters;
      uniform vec4 cabinFootprint, wingFootprint;
      float meadowHash(vec2 p) { return fract(sin(dot(p, vec2(37.1, 91.7))) * 4375.39); }
      float meadowNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(meadowHash(i), meadowHash(i+vec2(1,0)), f.x),
                   mix(meadowHash(i+vec2(0,1)), meadowHash(i+1.0), f.x), f.y);
      }
    ` + shader.fragmentShader.replace(
      '#include <map_fragment>', `
      if (all(greaterThanEqual(vGroundMeters,cabinFootprint.xy)) &&
          all(lessThanEqual(vGroundMeters,cabinFootprint.zw))) discard;
      if (all(greaterThanEqual(vGroundMeters,wingFootprint.xy)) &&
          all(lessThanEqual(vGroundMeters,wingFootprint.zw))) discard;
      #include <map_fragment>
      vec2 p = vLawnUv * 2.0 - 1.0;
      float patches = 0.67 * meadowNoise(p * 5.0 + 9.0) + 0.33 * meadowNoise(p * 17.0 - 13.0);
      float dry = smoothstep(0.30, 0.76, patches + 0.11 * length(p));
      diffuseColor.rgb *= mix(vec3(0.64, 1.09, 0.97), vec3(1.54, 1.22, 0.91), dry);
      float fringe = sin(p.x * 109.0 + sin(p.y * 147.0)) * sin(p.y * 86.0 + 3.0 * sin(p.x * 52.0));
      if (length(p) > 0.982 + 0.024 * (patches - 0.5) + 0.010 * fringe) discard;`);
  };
  material.needsUpdate = true;
  const texture = await new THREE.TextureLoader().loadAsync(new URL('./meadow-turf.webp', import.meta.url).href);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(21, 21);
  texture.anisotropy = 8;
  const fallback = material.map;
  material.map = texture;
  material.bumpMap = null;
  material.needsUpdate = true;
  fallback?.dispose();
}
