import * as THREE from 'three';

function mapInterior(mesh, cabinInverse, kind) {
  const toCabin = new THREE.Matrix4().multiplyMatrices(cabinInverse, mesh.matrixWorld);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const {position, normal} = mesh.geometry.attributes;
  const uv = new Float32Array(position.count * 3);
  const shape = mesh.geometry.parameters;
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).applyMatrix4(toCabin);
    n.fromBufferAttribute(normal, i).transformDirection(toCabin);
    const wall = kind === 'lining' && Math.abs(n.y) < .5;
    const cap = kind === 'lining' && !wall;
    const alongX = cap && shape.width > shape.depth;
    uv[3*i] = wall ? (Math.abs(n.x) > .5 ? p.z : p.x) : alongX ? p.x : p.z;
    uv[3*i+1] = wall ? p.y : alongX ? p.z : p.x;
    uv[3*i+2] = cap ? 1 : 0;
  }
  mesh.geometry.setAttribute('interiorMeters', new THREE.BufferAttribute(uv, 3));
}

const common = `
  varying vec3 vInterior;
  float boardHash(float v) { return fract(sin(v * 53.437 + 1.75) * 1437.31); }

  float groove(float distanceM, float widthM, float aa) {
    float footprint = max(aa,widthM*.28);
    return clamp((min(distanceM+footprint,widthM) - max(distanceM-footprint,-widthM))/(2.*footprint),0.,1.);
  }
  float edgeDist(float coord, float stepM) {
    return abs(fract(coord/stepM+.5)-.5)*stepM;
  }
`;

const boards = `
  vec2 meters = vInterior.xy;
  float course = .198;
  float border = 0.;
  #ifdef CABIN_LINING
    float y = vInterior.z > .5 ? .06 : meters.y;
    bool lower = y > .123 && y < .756;
    bool trim = y < .123 || (y >= .756 && y <= .816);
    if (lower) meters = meters.yx;
    course = lower ? .112 : .188;
    float datum = lower || trim ? 0. : .816;
    meters.y -= datum;
  #endif
  vec2 footprint = max(fwidth(meters), vec2(.00015));
  float row = floor(meters.y/course);
  float lengthM = 1.72 + .91*boardHash(row+.4);
  #ifdef CABIN_LINING
    lengthM = lower ? 8. : 3.55 + 1.15*boardHash(row+1.);
  #endif
  float lengthwise = meters.x + lengthM * boardHash(row+17.);
  float board = floor(lengthwise/lengthM);
  float sideEdge = edgeDist(meters.y,course);
  float endEdge = edgeDist(lengthwise,lengthM);
  float id = row*3.37 + board*7.91;
  float edge = max(groove(sideEdge,.0022,footprint.y*.5),groove(endEdge,.0015,footprint.x*.5));
  #ifdef CABIN_LINING
    if (lower) { id = row*3.37; edge = groove(sideEdge,.0026,footprint.y*.5); }
    if (trim) { id = y < .123 ? 58. : 59.; edge = 0.; }
  #endif
  vec2 direction = vec2(boardHash(id+.9)>.5 ? -1. : 1.,1.);
  vec2 texMeters = vec2(1.62,.56);
  vec2 coord = meters*direction/texMeters + vec2(boardHash(id+5.6),boardHash(id+2.1));
  vec3 grain = textureGrad(map,coord,dFdx(meters)*direction/texMeters,dFdy(meters)*direction/texMeters).rgb;
  float lum = dot(grain,vec3(.30,.57,.13));
  float pieceTone = .81 + .31*boardHash(id+3.);
  float heightM = .00045*lum - .00024*edge;
  vec3 finish;
  #ifdef CABIN_LINING

    vec3 wax = vec3(.36,.289,.204);
    finish = mix(mix(grain,vec3(lum),.37),wax,.39);
    if (lower || trim) finish = mix(grain,vec3(lum),.29) * vec3(.79,.71,.64);
    if (trim) {
      float rim = min(abs(y-.123),min(abs(y-.756),abs(y-.816)));
      border = groove(rim,.004,fwidth(y)*.5);
      float bead = groove(abs(y-.802),.007,fwidth(y)*.5);
      heightM += .0006*bead - .00035*border;
      finish *= .81 + .18*bead;
    }
  #else
    finish = mix(grain,vec3(lum),.35) * vec3(.87,.91,.94);
    vec2 peg = vec2(endEdge-.032,abs(fract(meters.y/course)-.5)*course-.050);
    float plug = groove(length(peg),.0037,max(footprint.x,footprint.y)*.45)
                 * (1.-smoothstep(.002,.009,max(footprint.x,footprint.y)));
    finish *= 1.-.32*plug;
  #endif
  diffuseColor.rgb *= finish*pieceTone*(1.-.43*edge)*(1.-.36*border);
`;

const slate = `
  vec2 meters = vInterior.xy;
  vec2 size = vec2(.45,.30);
  float row = floor(meters.y/size.y);
  meters.x += mod(row,2.)*.5*size.x;
  vec2 tile = floor(meters/size);
  float id = tile.x*2.89 + tile.y*7.21;
  float joint = max(groove(edgeDist(meters.x,size.x),.0026,fwidth(meters.x)*.5),
                    groove(edgeDist(meters.y,size.y),.0026,fwidth(meters.y)*.5));
  vec2 coord = meters*.89 + vec2(boardHash(id),boardHash(id+3.));
  vec3 stone = textureGrad(map,coord,dFdx(vInterior.xy)*.89,dFdy(vInterior.xy)*.89).rgb;
  float lum = dot(stone,vec3(.30,.57,.13));
  vec3 finish = vec3(.095,.117,.126)*(.7 + 1.5*lum)*(.87+.26*boardHash(id+13.));
  diffuseColor.rgb *= mix(finish,vec3(.205,.197,.177),joint);
  float heightM = .0010*lum - .0005*joint;
`;

function finishMaterial(original, kind, texture) {
  const mat = original.clone();
  mat.name = {lining:'Pine lining and wainscot',oak:'Oiled oak flooring',slate:'Slate tile'}[kind];
  mat.color.setHex(0xffffff);
  mat.map = texture;
  mat.roughness = {lining:.78,oak:.49,slate:.73}[kind];
  mat.userData.cabinInterior = kind;
  mat.customProgramCacheKey = () => 'cabin-interior-finish-' + kind;
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec3 interiorMeters; varying vec3 vInterior;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n vInterior = interiorMeters;');
    shader.fragmentShader = (kind === 'lining' ? '#define CABIN_LINING\n' : '') + common + shader.fragmentShader
      .replace('#include <map_fragment>', kind === 'slate' ? slate : boards)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 du = dFdx(-vViewPosition), dv = dFdy(-vViewPosition);
        vec3 gu = cross(dv,normal), gv = cross(normal,du);
        float area = dot(du,gu);
        normal = normalize(max(abs(area),1.e-12)*normal - sign(area)*(dFdx(heightM)*gu + dFdy(heightM)*gv));`);
  };
  return mat;
}

export async function dressCabinInterior(cabin) {
  const files = {lining:'cabin-sawn-fir.webp',oak:'cabin-oak.webp',slate:'forest-gneiss.webp'};
  const loader = new THREE.TextureLoader(), textures = {};
  await Promise.all(Object.entries(files).map(async ([kind,file]) => {
    const t = await loader.loadAsync(new URL(file,import.meta.url).href);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    textures[kind] = t;
  }));
  cabin.updateWorldMatrix(true,true);
  const inverse = cabin.matrixWorld.clone().invert(), materials = new Map();
  cabin.traverse(mesh => {
    const original = mesh.material, kind = original?.userData?.cabinInterior;
    if (!kind) return;
    mesh.receiveShadow = true;
    mapInterior(mesh,inverse,kind);
    if (!materials.has(original)) materials.set(original,finishMaterial(original,kind,textures[kind]));
    mesh.material = materials.get(original);
  });
}
