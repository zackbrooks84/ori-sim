import * as THREE from 'three';
import { SHORE_GLSL } from './lake.js';

function ringMesh(sides) {
  const positions = [], colors = [], indices = [];
  let previous = -1;
  return {
    start() { previous = -1; },
    ring(sample) {
      const first = positions.length / 3;
      for (let i = 0; i < sides; i++) {
        const [x, y, z, color] = sample(i, 2 * Math.PI * i / sides);
        positions.push(x, y, z);
        colors.push(color.r, color.g, color.b);
        if (previous >= 0) {
          const j = (i + 1) % sides;
          indices.push(previous + i, previous + j, first + i, previous + j, first + j, first + i);
        }
      }
      previous = first;
    },
    finish() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    },
  };
}

export function twigGeometry() {
  const mesh = ringMesh(6), color = new THREE.Color();

  function branch(rings) {
    mesh.start();
    for (const [x, y, z, r, end] of rings) {
      mesh.ring((i, a) => {
        const radius = r * (1 + .09 * Math.sin(3 * a + 2 * x));
        color.setHex(end ? 0xb19871 : 0x78604c).multiplyScalar(.69 + .34 * Math.sin(i * 4.3 + x * 4) + .15 * Math.cos(i + 13 * x));
        return [x, y + radius * Math.cos(a), z + radius * Math.sin(a), color];
      });
    }
  }
  branch([[-.5,0,0,.001,1],[-.499,0,0,.49,1],[-.475,0,0,.50],
    [-.28,.06,-.22,.43],[-.13,.14,-.15,.51],[-.10,.15,-.12,.41],
    [.10,-.04,.25,.37],[.28,.04,.34,.31],[.32,.08,.30,.38],[.35,.08,.25,.29],
    [.493,.18,.05,.17],[.5,.19,.05,.001,1]]);
  branch([[-.16,.12,-.12,.24],[-.10,.51,-.45,.20],[-.045,.74,-.79,.13],[-.042,.75,-.80,.001,1]]);
  branch([[.26,.10,.32,.17],[.32,.30,.78,.13],[.34,.36,.95,.001,1]]);
  return mesh.finish();
}

export function acornGeometry() {
  const mesh = ringMesh(20), color = new THREE.Color();

  const ring = (z, radius, hex, row = -1) => mesh.ring((i, a) => {
    const cap = row >= 0, scallop = cap ? Math.cos(10 * a + row * Math.PI) : 0;
    const r = radius * (1 + (cap ? .037 * scallop : .018 * Math.cos(5 * a)));
    color.setHex(hex).multiplyScalar(cap ? .94 + .19 * scallop : .92 + .09 * Math.cos(7 * a));
    return [r * Math.cos(a), r * Math.sin(a), z + (cap ? .024 * scallop : 0), color];
  });
  ring(-1.0,.007,0x614029); ring(-.94,.13,0x996b40); ring(-.78,.42,0xa56d3c);
  ring(-.46,.76,0xac753e); ring(-.08,.91,0x956037); ring(.25,.94,0x805131);
  ring(.29,.99,0x584338,0); ring(.36,1.015,0x8e7960,1); ring(.43,.96,0x65523e,1);
  ring(.51,.95,0xa18b6c,2); ring(.58,.87,0x705d49,2); ring(.66,.84,0x96856a,3);
  ring(.74,.70,0x70614f,3); ring(.82,.56,0x94836b,4); ring(.88,.33,0x78664c,4);
  ring(.91,.13,0x594836); ring(1.12,.085,0x69513b); ring(1.14,.001,0xb19c79);
  return mesh.finish();
}

function curledLeafGeometry() {
  const geo = new THREE.PlaneGeometry(.052, .082, 2, 3);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i) * 2 - 1, v = uv.getY(i);
    p.setZ(i, .0038*u*u + .006*(v-.46)**2 + .0027*u*Math.sin(v*5.5));
  }
  geo.computeVertexNormals();
  return geo;
}

const tileLoader = new THREE.TextureLoader();
async function texture(name, repeat) {
  const t = await tileLoader.loadAsync(new URL(name, import.meta.url).href);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function dressGround(mesh, litter, earth, soilPatch) {
  const mat = mesh.material;
  mat.bumpMap = null;
  mat.map = litter;
  mat.customProgramCacheKey = () => (soilPatch ? 'woodland-soil:' : 'woodland-litter:') + mat.onBeforeCompile.toString();
  mat.onBeforeCompile = sh => {
    sh.uniforms.floorOrigin = { value: new THREE.Vector2(mesh.position.x, mesh.position.z) };
    sh.vertexShader = 'uniform vec2 floorOrigin; varying vec2 vFloor; varying float vRim;\n' +
      sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        vFloor = vec2(position.x, -position.y) + floorOrigin;
        vRim = length(uv - .5) * 2.0;`);
    sh.uniforms.earthTile = { value: earth };
    sh.fragmentShader = `varying vec2 vFloor; varying float vRim; uniform sampler2D earthTile;
      ${soilPatch ? '' : SHORE_GLSL}
      float floorHash(vec2 p) { return fract(sin(dot(p,vec2(29.73,81.19)))*4158.17); }
      float floorNoise(vec2 p) {
        vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(floorHash(i),floorHash(i+vec2(1,0)),f.x),
                   mix(floorHash(i+vec2(0,1)),floorHash(i+1.0),f.x),f.y);
      }
    ` + sh.fragmentShader.replace('#include <map_fragment>', `
        ${soilPatch ? '' : 'if (vFloor.y > 10.0 && lakeShore(vFloor) < 0.9) discard;      // the lake begins here'}
        float patchiness = floorNoise(vFloor*.69);
        vec2 uvA = vFloor / 1.12;
        vec3 bed = mix(texture2D(map,uvA).rgb, texture2D(map,vec2(-uvA.y,uvA.x)*.93+.38).rgb,
                       smoothstep(.43,.58,patchiness));
        bed *= .90 + .18 * floorNoise(vFloor*.32 + 6.0);
        float relief = .002 * dot(bed,vec3(.30,.58,.12));
        ${soilPatch ? `float rim = .91 + .13*(floorNoise(vFloor*5.0)-.5) + .05*(floorNoise(vFloor*19.0)-.5);

          float fragments = clamp(dot(bed,vec3(.30,.58,.12))*2.8,0.0,1.0);
          float coverage = 1.0-smoothstep(rim-.14,rim+.045,vRim+.085*fragments);
          vec3 soil = texture2D(earthTile,vFloor/0.72).rgb;
          bed = mix(bed,soil,coverage);
          relief = mix(relief,.0016*dot(soil,vec3(.30,.58,.12)) + .012*(1.0-vRim*vRim),coverage);` : ''}
        diffuseColor.rgb *= bed;
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 dpX = dFdx(-vViewPosition), dpY = dFdy(-vViewPosition);
        vec3 tX = cross(dpY,normal), tY = cross(normal,dpX);
        float detFloor = dot(dpX,tX);
        normal = normalize(max(abs(detFloor),1.e-12)*normal - sign(detFloor)*(dFdx(relief)*tX+dFdy(relief)*tY));`);
  };
  mat.needsUpdate = true;
}

export async function dressForestFloor(ground, soils, leaves) {
  const [litter, earth, atlas] = await Promise.all([
    texture('forest-litter.webp', true), texture('forest-earth.webp', true), texture('forest-fallen-leaves.webp', false),
  ]);
  const originals = new Set([ground.material.map, ...soils.map(o => o.material.map), leaves.material.map]);
  dressGround(ground, litter, earth, false);
  soils.forEach(o => dressGround(o, litter, earth, true));
  const oldGeometry = leaves.geometry;
  leaves.geometry = curledLeafGeometry();
  oldGeometry.dispose();
  const mat = leaves.material;
  mat.map = atlas;
  mat.alphaTest = .40;
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vec2 root = instanceMatrix[3].xz;
      float id = floor(4.0 * fract(sin(dot(root,vec2(28.1,71.3))) * 3948.3));
      vMapUv = (uv + vec2(mod(id,2.0),floor(id/2.0)))*.5;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = mix(vec3(1.0),vColor.rgb*vec3(1.9,2.7,4.8),.38);`);
  };
  mat.needsUpdate = true;
  originals.forEach(t => t?.dispose());
}
