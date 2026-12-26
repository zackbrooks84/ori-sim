import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let finishes;
let pilePixels;
const roomRugs = new WeakMap();
const samplePoint = new THREE.Vector3();
const pileWidth = 256, pileHeight = 180;
const piles = {
  field: {texture:'short, pebbled indigo wool loops', sinkMax:3, sinkK:38, mu:.72},
  spiral: {texture:'plush raised spiral tufting', sinkMax:9, sinkK:24, mu:.79},
  stars: {texture:'small firm embroidered knots', sinkMax:2, sinkK:54, mu:.75},
  edge: {texture:'corded circuit border', sinkMax:4, sinkK:48, mu:.77}
};

function readPile(texture) {
  const canvas=document.createElement('canvas');
  canvas.width=pileWidth; canvas.height=pileHeight;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(texture.image,0,0,pileWidth,pileHeight);
  pilePixels=ctx.getImageData(0,0,pileWidth,pileHeight).data;
}

export function bedroomPileAt(room,x,z) {
  const rug=room && roomRugs.get(room);
  if(!rug || !room.visible) return null;
  rug.worldToLocal(samplePoint.set(x,0,z));
  const {width,height}=rug.geometry.parameters;
  const u=.5+samplePoint.x/width, v=.5-samplePoint.y/height;
  if(u<0 || u>=1 || v<0 || v>=1) return null;
  if(!pilePixels) return piles.field;
  const i=4*(Math.floor(v*pileHeight)*pileWidth+Math.floor(u*pileWidth));
  const r=pilePixels[i], g=pilePixels[i+1], b=pilePixels[i+2];
  const light=.299*r+.587*g+.114*b;
  if(Math.min(u,1-u,v*height/width,(1-v)*height/width)<.047 && light>68) return piles.edge;
  if(r>b*1.25 && r>115 && r>g*1.06) return piles.stars;
  return light>86 ? piles.spiral : piles.field;
}

function bedroomFinishes() {
  const texture = (file,onLoad) => {
    const map = new THREE.TextureLoader().load(new URL(file, import.meta.url).href,onLoad);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const grain = texture('./cabin-oak.webp');
  grain.wrapS = grain.wrapT = THREE.MirroredRepeatWrapping;
  const material = options => new THREE.MeshStandardMaterial(options);
  const pile = texture('./cabin-bedroom-galaxy-rug.webp',readPile);
  return {
    oak: material({map:grain, color:0xe4c9a5, roughness:.46}),
    brass: material({color:0xb69159, metalness:.64, roughness:.34}),
    glaze: material({color:0x396368, metalness:.08, roughness:.24}),
    linen: material({color:0xd4b994, emissive:0xeebf84, emissiveIntensity:.44,
      roughness:1, side:THREE.DoubleSide, flatShading:true}),
    binding: material({color:0x9d7952, emissive:0x965e30, emissiveIntensity:.21, roughness:.95}),
    wool: material({map:pile, bumpMap:pile, bumpScale:.002, roughness:1})
  };
}

function bedsideTable(height, mat) {
  const parts = [];
  function board(w,h,d,x,y,z,u,v,vertical=false) {
    const geo = new RoundedBoxGeometry(w,h,d,2,Math.min(.007,h/4,d/4));
    const {position:p,normal:n,uv} = geo.attributes;
    for(let i=0;i<p.count;i++) {
      const side = Math.abs(n.getX(i))>.65;
      const along = side ? p.getZ(i) : p.getX(i);
      const across = Math.abs(n.getY(i))>.65 ? p.getZ(i) : p.getY(i);
      uv.setXY(i,u+(vertical?p.getY(i):along)/.92,v+(vertical?along:across)/.34);
    }
    parts.push(geo.translate(x,y,z));
  }
  const top = height-.032;
  board(.46,.032,.40,0,height-.016,0,.21,.14);
  board(.437,.015,.377,0,top-.0075,0,.12,.50);
  for(const x of [-.191,.191]) for(const z of [-.158,.158])
    board(.038,top,.038,x,top/2,z,x+z,.38,true);
  board(.407,.021,.342,0,.13,0,.58,.43);
  for(const x of [-.192,.192]) board(.030,.145,.338,x,top-.085,0,.48,.2);
  board(.39,.145,.027,0,top-.085,.153,.73,.25);
  board(.354,.137,.028,0,top-.086,-.160,.32,.56);
  board(.334,.101,.012,0,top-.086,-.178,.32,.58);
  const mesh = new THREE.Mesh(mergeGeometries(parts),mat.oak);
  for(const geo of parts) geo.dispose();
  mesh.name = 'Oak nightstand';
  const knob = new THREE.Mesh(new THREE.SphereGeometry(.012,16,10),mat.brass);
  knob.scale.set(1,1,.83);
  knob.position.set(0,top-.086,-.192);
  mesh.add(knob);
  return mesh;
}

function bedsideLamp(mat) {
  const lamp = new THREE.Group();
  lamp.name = 'Stoneware reading lamp';
  function turned(profile, material, segments=64) {
    const shape = new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),segments);
    const mesh = new THREE.Mesh(shape,material);
    lamp.add(mesh);
    return mesh;
  }
  turned([[.001,.002],[.068,.002],[.071,.007],[.071,.013],[.061,.018]],mat.brass);
  turned([[.052,.014],[.057,.021],[.055,.029],[.065,.044],[.078,.067],
    [.081,.092],[.079,.111],[.070,.136],[.056,.153],[.041,.166],
    [.031,.181],[.030,.194],[.033,.197],[.033,.203],[.021,.204]],mat.glaze);
  turned([[.021,.202],[.023,.206],[.023,.216],[.012,.219],[.012,.263]],mat.brass);
  const shade = turned([[.15,.232],[.107,.424]],mat.linen,96).geometry;
  const p = shade.attributes.position;
  for(let i=0;i<p.count;i++) {
    const facet = Math.round(shade.attributes.uv.getX(i)*96);
    const scale = facet%2 ? .951 : 1;
    p.setXYZ(i,p.getX(i)*scale,p.getY(i),p.getZ(i)*scale);
  }
  shade.computeVertexNormals();
  for(const [r,h] of [[.149,.232],[.106,.424]])
    turned([[r-.007,h-.003],[r,h-.003],[r,h+.003],[r-.007,h+.003]],mat.binding);
  turned([[.001,.434],[.009,.431],[.010,.424],[.006,.419],[.001,.418]].reverse(),mat.brass);
  const spider = new THREE.Mesh(new THREE.CylinderGeometry(.0018,.0018,.208,6),mat.brass);
  spider.rotation.z = Math.PI/2;
  spider.position.y = .419;
  lamp.add(spider);
  return lamp;
}

export function furnishBedroom(room, tableHeight, tableX, tableZ, rugZ) {
  finishes ??= bedroomFinishes();
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2,1.4,.01),finishes.wool);
  rug.name = 'Bedroom galaxy rug';
  roomRugs.set(room,rug);
  rug.rotation.x = -Math.PI/2;
  rug.position.set(0,.005,rugZ);
  rug.receiveShadow = true;
  room.add(rug);
  const table = bedsideTable(tableHeight,finishes);
  const lamp = bedsideLamp(finishes);
  for(const side of [-1,1]) {
    const stand = side<0 ? table : table.clone();
    const light = side<0 ? lamp : lamp.clone();
    stand.position.set(side*tableX,0,tableZ);
    light.position.set(side*tableX,tableHeight,tableZ);
    room.add(stand,light);
  }
}
