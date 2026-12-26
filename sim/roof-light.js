import * as THREE from 'three';

// Lamps cast no shadows here, so a lantern hanging under a roof would light the ribs and shingle edges on top of it.
// A roof covering finished with this takes no light from any lamp that is lower than itself.
const LIT = THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
  'getPointLightInfo( pointLight, geometryPosition, directLight );\n directLight.color *= smoothstep( 0.0, 0.12, dot( directLight.direction, vec3( viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2] ) ) );');
export function noLightFromBelow(m) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (sh, r) { before.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', LIT); };
  m.customProgramCacheKey = () => key + ':roof'; m.needsUpdate = true; return m;
}
