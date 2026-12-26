import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const finishes = {
  log:    [0, 0, 0xe1c5aa, .89],
  beam:   [0, 0, 0xc4bbb2, .80],
  trim:   [0, 0, 0xb1a69a, .74],
  rail:   [0, 0, 0xd4cec5, .53],
  rocker: [0, 0, 0xc09e82, .54],
  table:  [0, 0, 0xcfaf89, .50],
  deck:   [.142, 3.65, 0xbcc2bf, .81],
  floor:  [.148, 2.55, 0xe5d7c8, .58],
  panel:  [.178, 0, 0xd6cabc, .77],
  door:   [.164, 0, 0xbfa487, .70],
  soffit: [.171, 3.9, 0xcfb397, .84],
};

export function woodSurface(material, kind) {
  material.userData.cabinWood = kind;
  return material;
}

function grainCoordinates(mesh, kind) {
  const geo = mesh.geometry, p = geo.attributes.position, n = geo.attributes.normal;
  const pos = mesh.position;
  let dimensions = geo.parameters || {};
  if (kind === 'rail') {
    geo.computeBoundingBox();
    const extent = geo.boundingBox.getSize(new THREE.Vector3());
    dimensions = { width: extent.x, height: extent.y, depth: extent.z };
  }
  const buffer = new Float32Array(p.count * 4);
  const seed = Math.sin(pos.x * 5.31 + pos.z * 3.21 + pos.y * 7.37) * 17.13;
  const wall = kind === 'panel' || kind === 'door';
  let logLength = 1;
  if (kind === 'log' && mesh.isInstancedMesh) {
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    logLength = new THREE.Vector3().setFromMatrixColumn(m, 1).length();
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    let u, v, end = 0, offset = seed;
    if (kind === 'rocker' && geo.type === 'TorusGeometry') {
      u = Math.atan2(y,x)*dimensions.radius;
      v = geo.attributes.uv.getY(i)*2*Math.PI*dimensions.tube;
    } else if (kind === 'table') {

      if (mesh.userData.tableTop) {
        u = x; v = z + .5*y;
      } else {
        u = y; v = geo.attributes.uv.getX(i)*.22;
      }
    } else if (kind === 'log') {
      end = ny > .9 ? 1 : 0;
      u = end ? x : y * logLength;
      v = end ? z : geo.attributes.uv.getX(i) * 0.69;
    } else if (wall) {
      u = y + pos.y;
      v = nx > nz ? z + pos.z : x + pos.x;
      if (geo.type === 'ShapeGeometry') v = x;
      offset = kind === 'door' ? seed : 0;
    } else if (kind === 'deck' || kind === 'floor' || kind === 'soffit') {
      u = x + pos.x;
      v = (geo.type === 'PlaneGeometry' ? -y : z) + pos.z;
      if (geo.type === 'BoxGeometry' && ny < .5) {
        v = y;
        u = nx > .5 ? z : x;
      }
      offset = 0;
    } else {
      const { width, height, depth } = dimensions;
      if (height >= width && height >= depth) {
        end = ny > .9 ? 1 : 0; u = end ? x : y; v = end ? z : nx > nz ? z : x;
      } else if (depth > width) {
        end = nz > .9 ? 1 : 0; u = end ? x : z; v = end ? y : ny > nx ? x : y;
      } else {
        end = nx > .9 ? 1 : 0; u = end ? z : x; v = end ? y : ny > nz ? z : y;
      }
    }
    buffer.set([u,v,end,offset],i*4);
  }
  geo.setAttribute('woodGrain', new THREE.BufferAttribute(buffer, 4));
}

function texturedMaterial(original, kind, tile) {
  const [width, joint, tint, roughness] = finishes[kind];
  const mat = original.clone();
  mat.color.setHex(tint);
  mat.roughness = roughness;
  mat.map = tile;
  mat.onBeforeCompile = shader => {
    shader.uniforms.boardSize = { value: new THREE.Vector2(width,joint) };
    shader.vertexShader = 'attribute vec4 woodGrain; varying vec4 vTimber;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', `#include <uv_vertex>
      vTimber = woodGrain;
      #ifdef USE_INSTANCING
        vTimber.w += 11.0 * sin(dot(instanceMatrix[3].xyz,vec3(2.29,5.31,3.97)));
      #endif`);
    shader.fragmentShader = `varying vec4 vTimber;
      uniform vec2 boardSize;
      float timberRand(float x) { return fract(sin(x*23.19+1.14)*892.73); }
      float jointLine(float cycle,float scale,float aa) {
        float span = max(aa/scale,.0001), duty = .003/scale;
        vec2 ends = cycle + duty*.5 + vec2(-.5,.5)*span;
        vec2 area = floor(ends)*duty + min(fract(ends),vec2(duty));
        return clamp((area.y-area.x)/span,0.0,1.0);
      }
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 grain = vTimber.xy;
      float seed = vTimber.w, seam = 0.0, tone = .98;
      if (boardSize.x > 0.0) {
        float row = floor(grain.y / boardSize.x);
        float along = grain.x + (timberRand(row+3.7)-.5)*3.5;
        float piece = boardSize.y > 0.0 ? floor(along/max(boardSize.y,.001)) : 0.0;
        float id = seed + row*.758 + piece*3.28;
        seam = jointLine(grain.y/boardSize.x,boardSize.x,fwidth(grain.y));
        if (boardSize.y > 0.0) seam = max(seam,jointLine(along/boardSize.y,boardSize.y,fwidth(grain.x)));
        grain += vec2(timberRand(id+1.71)*3.3,timberRand(id+4.82)*.97);
        tone = .85 + .25*timberRand(id);
      } else grain += vec2(seed*.51,seed*.31);
      vec3 woodColor = texture2D(map,grain/vec2(1.57,.59)).rgb;
      woodColor = mix(woodColor,vec3(dot(woodColor,vec3(.30,.58,.12))),.39);
      if (vTimber.z > .5) {
        vec2 crosscut = vTimber.xy - vec2(.013,.018)*sin(seed+1.8);
        float radius = length(crosscut*vec2(1.0,1.08)) + .0018*sin(crosscut.x*82.0+seed);
        float rings = radius*125.0;
        float latewood = smoothstep(.05,.92,cos(6.28318*rings))*(1.0-smoothstep(.18,.54,fwidth(rings)));
        woodColor = mix(woodColor,vec3(.41,.246,.129),.68)*(.98-.33*latewood);
      }
      diffuseColor.rgb *= woodColor*tone*(1.0-.58*seam);
      float grainRelief = .0012*dot(woodColor,vec3(.30,.58,.12)) - .00055*seam;
    `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec3 dpU = dFdx(-vViewPosition), dpV = dFdy(-vViewPosition);
      vec3 uGrad = cross(dpV,normal), vGrad = cross(normal,dpU);
      float area = dot(dpU,uGrad);
      normal = normalize(max(abs(area),1.e-12)*normal - sign(area)*(dFdx(grainRelief)*uGrad+dFdy(grainRelief)*vGrad));`);
  };
  return mat;
}

export async function dressCabinWood(group) {
  const loader = new THREE.TextureLoader();
  const [peeled, sawn] = await Promise.all(['cabin-peeled-pine.webp','cabin-sawn-fir.webp'].map(async file => {
    const t = await loader.loadAsync(new URL(file,import.meta.url).href);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }));
  const materials = new Map();
  group.traverse(mesh => {
    const original = mesh.material, kind = original?.userData?.cabinWood;
    if (!kind || (kind === 'beam' && mesh.geometry.type !== 'BoxGeometry')) return;
    if (kind === 'rail' && !(mesh.geometry instanceof RoundedBoxGeometry)) {
      const { width, height, depth } = mesh.geometry.parameters;
      const originalRail = mesh.geometry;
      mesh.geometry = new RoundedBoxGeometry(width,height,depth,2,.009);
      originalRail.dispose();
    }

    if (kind === 'log' && mesh.isInstancedMesh) mesh.geometry = mesh.geometry.clone();
    grainCoordinates(mesh,kind);
    if (!materials.has(original)) materials.set(original,texturedMaterial(original,kind,kind === 'log' ? peeled : sawn));
    mesh.material = materials.get(original);
  });
}
