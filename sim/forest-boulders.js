import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export function boulderGeometry(radius, index) {
  const shell = new THREE.IcosahedronGeometry(1, 7);
  shell.deleteAttribute('uv');
  shell.deleteAttribute('normal');
  const geo = mergeVertices(shell);
  shell.dispose();
  const p = geo.attributes.position, dir = new THREE.Vector3();
  const seed = index * 2.39996 + 0.53;

  const planes = Array.from({ length: 6 }, (_, i) => {
    const a = seed + i * 2.18, y = i === 0 ? 2.8 : 0.17 + 0.51 * Math.sin(a * 1.7);
    return new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize();
  });
  for (let i = 0; i < p.count; i++) {
    dir.fromBufferAttribute(p, i).normalize();
    const { x, y, z } = dir;
    const power = 2.8 + 0.65 * Math.cos(seed);
    let r = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (-1 / power);
    for (let j = 0; j < planes.length; j++) {
      const toward = dir.dot(planes[j]);
      if (toward > 0.01) r = Math.min(r, (0.77 + 0.11 * Math.sin(seed + j * 2.7)) / toward);
    }
    r *= 1 + 0.025 * Math.sin(x * 8 + seed) * Math.cos(z * 6 - y * 3);
    p.setXYZ(i, x * r + 0.10 * y, y * r, z * r);
  }
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  const center = geo.boundingBox.getCenter(new THREE.Vector3());
  geo.translate(-center.x, -center.y, -center.z);
  geo.scale(2 * radius / size.x, 2 * radius / size.y, 2 * radius / size.z);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const sample = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    sample.set([p.getX(i) * 1.3 + seed, p.getY(i) * 0.7 + seed * 0.41,
      p.getZ(i) - seed * 0.73, p.getY(i) / radius], i * 4);
  }
  geo.setAttribute('stoneCoord', new THREE.BufferAttribute(sample, 4));
  return geo;
}

const fragment = `
varying vec4 vStoneCoord;
varying vec3 vStoneNormal;
uniform sampler2D stoneTexture;
uniform sampler2D mossTexture;
vec3 projectStone(sampler2D tile, vec3 p, vec3 w) {
  return texture2D(tile, p.yz).rgb*w.x + texture2D(tile, p.xz).rgb*w.y
       + texture2D(tile, p.xy).rgb*w.z;
}
float stoneHash(vec3 p) {
  p = fract(p * 0.31831 + vec3(0.13,0.31,0.57));
  p *= 17.0;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
float stoneNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(mix(stoneHash(i),stoneHash(i+vec3(1,0,0)),f.x),
                 mix(stoneHash(i+vec3(0,1,0)),stoneHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(stoneHash(i+vec3(0,0,1)),stoneHash(i+vec3(1,0,1)),f.x),
                 mix(stoneHash(i+vec3(0,1,1)),stoneHash(i+1.0),f.x),f.y), f.z);
}
`;

export function boulderMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });

  mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb *= vec3(0.24,0.24,0.22);');
  };
  const loader = new THREE.TextureLoader();
  Promise.all(['forest-gneiss.webp', 'forest-rock-moss.webp'].map(async name => {
    const t = await loader.loadAsync(new URL(name, import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  })).then(([stone, moss]) => {
    mat.onBeforeCompile = sh => {
      sh.uniforms.stoneTexture = { value: stone };
      sh.uniforms.mossTexture = { value: moss };
      sh.vertexShader = 'attribute vec4 stoneCoord; varying vec4 vStoneCoord; varying vec3 vStoneNormal;\n'
        + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          vStoneCoord = stoneCoord;
          vStoneNormal = normalize(objectNormal / vec3(1.3,0.7,1.0));`);
      sh.fragmentShader = fragment + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 rp = vStoneCoord.xyz, rn = normalize(vStoneNormal);
        vec3 w = pow(abs(rn), vec3(3.0)); w /= dot(w,vec3(1.0));
        vec3 mineral = projectStone(stoneTexture, rp * 1.55, w);
        vec3 cushion = projectStone(mossTexture, rp * 4.6, w);
        float grain = dot(mineral, vec3(.30,.58,.12));
        float pockets = stoneNoise(rp*4.7) * .54 + stoneNoise(rp*13.8) * .30 + stoneNoise(rp*42.0) * .16;
        float mossField = pockets + .14*rn.y + .06*(1.0-smoothstep(-.5,.18,vStoneCoord.w));
        float mossCover = smoothstep(.625,.706,mossField + .12*(grain-.24));
        float lichen = smoothstep(.59,.67,pockets + .12*stoneNoise(rp*76.0) - .03*rn.y);
        vec3 crust = mix(mineral, vec3(.42,.45,.33) * (.70+grain), .66*lichen);
        vec3 surface = mix(crust, cushion, mossCover);
        diffuseColor.rgb *= surface * mix(.68,1.0,smoothstep(-.50,-.12,vStoneCoord.w));`);
    };
    mat.needsUpdate = true;
  }).catch(err => console.warn('Boulder textures could not load', err));
  return mat;
}
