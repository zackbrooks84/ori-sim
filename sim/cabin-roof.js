import * as THREE from 'three';
import { fieldstone } from './cabin-fieldstone.js';
import { noLightFromBelow } from './roof-light.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function mesh(parent, geometry, material, name) {
  const result = new THREE.Mesh(geometry, material);
  result.name = name;
  result.castShadow = result.receiveShadow = true;
  result.userData.indoor = true;
  parent.add(result);
  return result;
}

function box(parent, name, mat, w, h, d, x, y, z) {
  const part = mesh(parent, new THREE.BoxGeometry(w,h,d), mat, name);
  part.position.set(x,y,z);
  return part;
}

function sheet(width, depth) {
  const positions = [], uvs = [], colors = [], indices = [];
  const count = Math.max(1,Math.round(width/.46)), pan = width/count;
  function strip(x0,y0,x1,y1,tone,offset) {
    const first = positions.length / 3;
    for (const [x,y,z] of [[x0,y0,depth/2],[x1,y1,depth/2],[x1,y1,-depth/2],[x0,y0,-depth/2]]) {
      positions.push(x,y,z); uvs.push(x/1.42+offset,z/2.55+offset*.42);
      colors.push(tone,tone,tone);
    }
    indices.push(first,first+1,first+2, first,first+2,first+3);
  }
  for (let i=0;i<count;i++) {
    const x=-width/2+i*pan, h=.031, tone=.90+.08*Math.cos(i*2.39);
    const profile = [[0,h],[.005,h],[.008,.004],[.014,0],[pan-.015,0],
      [pan-.006,.004],[pan-.004,h],[pan,h]];
    for (let j=1;j<profile.length;j++) {
      strip(x+profile[j-1][0],profile[j-1][1],x+profile[j][0],profile[j][1],tone,i*.371);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices); g.computeVertexNormals();
  return g;
}

function roofSkin(slab,metal,trim) {
  const {width:w,height:h,depth:d}=slab.geometry.parameters;
  const surface=mesh(slab,sheet(w+.024,d+.024),metal,'Standing-seam roofing');
  surface.position.y=h/2+.004;
  for(const sign of [-1,1]) {
    box(slab,'Gable edge',trim,.021,.062,d+.048,sign*(w/2+.012),h/2-.006,0);
    box(slab,'Folded drip edge',trim,w+.045,.050,.018,0,h/2-.011,sign*(d/2+.016));
  }
}

function ridgeCap(pitch, opposite, trim) {
  const {width,height}=pitch.geometry.parameters;
  const ridgeZ=(pitch.position.z+opposite.position.z)/2;
  const slope=Math.abs(pitch.rotation.x);
  const rise=pitch.position.y+Math.abs(pitch.position.z-ridgeZ)*Math.tan(slope)+height/(2*Math.cos(slope));
  for(const s of [-1,1]) {
    const wing=box(pitch.parent,'Folded ridge cap',trim,width+.086,.019,.205,
      pitch.position.x,rise+.067-.098*Math.sin(slope),ridgeZ+s*.093*Math.cos(slope));
    wing.rotation.x=s*slope;
  }
}

function chimneyTop(stack,trim,rock) {
  const {width:w,height:h,depth:d}=stack.geometry.parameters, y=h/2;
  const stone=new THREE.MeshStandardMaterial({color:0xb1aea6,map:rock,bumpMap:rock,bumpScale:.00065,roughness:.92});
  const clay=new THREE.MeshStandardMaterial({color:0x976b51,roughness:.91});
  const crown=new RoundedBoxGeometry(w+.14,.095,d+.14,2,.012);
  const {position,normal,uv}=crown.attributes;
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i),z=position.getZ(i);
    uv.setXY(i, Math.abs(normal.getX(i))>.7 ? z : x,
      Math.abs(normal.getY(i))>.7 ? z : position.getY(i));
  }
  mesh(stack,crown,stone,'Stone chimney crown').position.y=y+.045;
  const flueW=.40,flueD=.51,thick=.041;
  for(const s of [-1,1]) {
    box(stack,'Clay flue',clay,flueW,.17,thick,0,y+.174,s*(flueD-thick)/2);
    box(stack,'Clay flue',clay,thick,.17,flueD-2*thick,s*(flueW-thick)/2,y+.174,0);
    for(const z of [-1,1])box(stack,'Hood support',trim,.018,.19,.018,s*.184,y+.323,z*.229);
  }
  box(stack,'Flue interior',new THREE.MeshStandardMaterial({color:0x211e1b,roughness:1}),.32,.012,.43,0,y+.097,0);
  for(const s of [-1,1]) {
    const wing=box(stack,'Rain hood',trim,.305,.014,.66,s*.147,y+.426,0);
    wing.rotation.z=-s*.22;
  }
}

function flashing(slab,stack,trim) {

  const roofRight=slab.position.x+slab.geometry.parameters.width/2;
  const {width,depth}=stack.geometry.parameters, left=stack.position.x-width/2-.032;
  const front=stack.position.z+depth/2+.032, back=stack.position.z-depth/2-.032;
  const slope=slab.rotation.x, roofY=z=>slab.position.y-(z-slab.position.z)*Math.tan(slope)+.080/Math.cos(slope);
  const along=(front-back)/Math.cos(slope);
  for(const z of [front,back]) {
    const w=roofRight-left+.11;
    const skirt=box(slab.parent,'Chimney apron',trim,w,.014,.155,roofRight-w/2,roofY(z),z);
    skirt.rotation.x=slope;
    box(slab.parent,'Counterflashing',trim,w-.075,.095,.016,roofRight-(w-.075)/2,roofY(z)+.035,z);
  }
  const z=(front+back)/2;
  const skirt=box(slab.parent,'Side flashing',trim,.14,.014,along+.12,left-.037,roofY(z),z);
  skirt.rotation.x=slope;
  const upstand=box(slab.parent,'Side counterflashing',trim,.014,.095,along,left,roofY(z)+.034,z);
  upstand.rotation.x=slope;
}

export async function dressCabinRoof(pitches,porch,stack,extension) {
  const loader=new THREE.TextureLoader();
  const [steel,rock]=await Promise.all(['cabin-roof-zinc.webp','forest-gneiss.webp'].map(async file=>{
    const t=await loader.loadAsync(new URL(file,import.meta.url).href);
    t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;
    return t;
  }));
  const metal=noLightFromBelow(new THREE.MeshStandardMaterial({map:steel,vertexColors:true,metalness:.46,roughness:.66}));
  const trim=noLightFromBelow(new THREE.MeshStandardMaterial({color:0x50595a,metalness:.58,roughness:.57}));
  for(const slab of [...pitches,porch])roofSkin(slab,metal,trim);
  if(extension)roofSkin(extension,metal,trim);
  ridgeCap(pitches[0],pitches[1],trim);
  const {width,height,depth}=stack.geometry.parameters;
  const stone=new THREE.MeshStandardMaterial({map:rock,bumpMap:rock,bumpScale:.0015,vertexColors:true,roughness:.94});
  mesh(stack,fieldstone(width,height,depth),stone,'Split fieldstone');
  stack.receiveShadow=true;
  chimneyTop(stack,trim,rock);
  flashing(pitches.find(p=>p.rotation.x>0),stack,trim);
}
