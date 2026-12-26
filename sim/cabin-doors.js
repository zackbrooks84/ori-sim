import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const timberMaps = new Map();
function timberMap(file) {
  if (!timberMaps.has(file)) {
    const map = new THREE.TextureLoader().load(new URL(file, import.meta.url).href);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    map.anisotropy = 8;
    timberMaps.set(file, map);
  }
  return timberMaps.get(file);
}


export function cabinDoor(kind) {
  const front = kind === 'front', bath = kind === 'workshop';
  const leaf = new THREE.Group();
  leaf.name = {front:'Front door',bedroom:'Bedroom door',workshop:'Workshop door'}[kind];
  const grain = timberMap(front ? 'cabin-oak.webp' : 'cabin-sawn-fir.webp');
  const wood = new THREE.MeshStandardMaterial({
    map: bath ? null : grain, color: bath ? 0x849486 : front ? 0xd3bda3 : 0xe3cdb6,
    bumpMap: grain, bumpScale: bath ? .00032 : .00085, roughness: bath ? .57 : .48,
  });
  const field = wood.clone();
  field.color.multiplyScalar(bath ? .91 : .86);
  const iron = new THREE.MeshStandardMaterial({color:0x45423a,metalness:.7,roughness:.46});
  const brass = new THREE.MeshStandardMaterial({color:bath ? 0xa2977c : 0xb2965e,metalness:.76,roughness:.36});
  const batches = new Map();
  let serial = 0;
  function part(geo, mat, x, y, z, vertical = false, rotationX = 0) {
    if (mat === wood || mat === field) {
      const {position,normal,uv} = geo.attributes;
      const u0 = Math.sin(++serial * 7.9) * .78, v0 = Math.cos(serial * 5.7) * .85;
      for (let i=0; i<position.count; i++) {
        const px=position.getX(i), py=position.getY(i), pz=position.getZ(i);
        const edge = vertical ? Math.abs(normal.getX(i)) > .7 : Math.abs(normal.getY(i)) > .7;
        uv.setXY(i,(vertical ? py : px)/1.3 + u0,(edge ? pz : vertical ? px : py)/.53 + v0);
      }
    }
    if (rotationX) geo.rotateX(rotationX);
    geo.translate(x,y,z);
    if (!batches.has(mat)) batches.set(mat,[]);
    batches.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function board(x0,x1,y0,y1,depth,vertical = false,z = 0) {
    part(new THREE.BoxGeometry(x1-x0,y1-y0,depth),wood,(x0+x1)/2,(y0+y1)/2,z,vertical);
  }
  
  
  function panel(x0,x1,y0,y1) {
    const w=x1-x0,h=y1-y0;
    const rings = [[0,.020],[.009,.025],[.018,.016],[.027,.009],[.052,.009],[.073,.017]];
    const positions=[],uv=[];
    function corners(inset,depth,sign) {
      const x=w/2-inset,y=h/2-inset;
      return [[-x,-y,depth*sign],[x,-y,depth*sign],[x,y,depth*sign],[-x,y,depth*sign]];
    }
    function quad(points,sign) {
      for(const i of (sign>0 ? [0,1,2,0,2,3] : [0,2,1,0,3,2])) {
        positions.push(...points[i]); uv.push(0,0);
      }
    }
    for (const sign of [-1,1]) {
      let perimeter=corners(...rings[0],sign);
      for(const [inset,depth] of rings.slice(1)) {
        const next=corners(inset,depth,sign);
        for(let i=0;i<4;i++) { const j=(i+1)%4; quad([perimeter[i],perimeter[j],next[j],next[i]],sign); }
        perimeter=next;
      }
      quad(perimeter,sign);
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    part(geometry,field,(x0+x1)/2,(y0+y1)/2,0,true);
  }
  const stile = front ? .133 : .118, right=1-stile;
  board(0,stile,0,2.02,.045,true);
  board(right,1,0,2.02,.045,true);
  board(stile,right,0,.18,.045);
  board(stile,right,1.90,2.02,.045);
  if(front) {
    board(stile,right,1.37,1.51,.045);
    board(.465,.535,.18,1.37,.045,true);
    panel(stile,.465,.18,1.37); panel(.535,right,.18,1.37);
    for(const t of [1/3,2/3]) {
      const x=stile+(right-stile)*t;
      board(x-.012,x+.012,1.51,1.90,.035,true);
    }
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(right-stile,.39),
      new THREE.MeshStandardMaterial({color:0xd4e4e2,transparent:true,opacity:.12,depthWrite:false,
        side:THREE.DoubleSide,roughness:.11,metalness:.2}));
    glass.name='Entry glazing'; glass.position.set(.5,1.705,0); glass.renderOrder=3; leaf.add(glass);
    board(.082,.918,1.393,1.423,.066,false,.020);
  } else {
    const divisions = bath ? [[.18,.66],[.75,1.24],[1.33,1.90]] : [[.18,.82],[.94,1.90]];
    for (let i=0;i<divisions.length;i++) {
      const [bottom,top]=divisions[i];
      panel(stile,right,bottom,top);
      if(i+1<divisions.length) board(stile,right,top,divisions[i+1][0],.045);
    }
  }
  for(const y of [.23,1.02,1.81]) {
    part(new THREE.CylinderGeometry(.008,.008,.095,12),iron,.003,y,.028);
    part(new THREE.BoxGeometry(.042,.086,.003),iron,.024,y,.023);
    for(const dy of [-.024,.024]) part(new THREE.CylinderGeometry(.004,.004,.002,8),brass,.03,y+dy,.025, false,Math.PI/2);
  }
  const hubX = .906, hubY = 1.0;
  for(const sign of [-1,1]) {
    function disk(radius,depth,y,z,mat) {
      part(new THREE.CylinderGeometry(radius,radius,depth,18),mat,hubX,y,sign*z,false,Math.PI/2);
    }
    disk(.034,.008,hubY,.026,front ? iron : brass);
    disk(.018,.035,hubY,.046,brass);
    if(front || bath) {
      const path = new THREE.CatmullRomCurve3([[0,0,.055],[-.022,-.004,.071],[-.068,-.011,.075],[-.104,-.003,.068]]
        .map(([x,y,z])=>new THREE.Vector3(x,y,z*sign)));
      part(new THREE.TubeGeometry(path,10,.009,10,false),front ? iron : brass,hubX,hubY,0);
      part(new THREE.SphereGeometry(.009,10,8),front ? iron : brass,hubX-.104,hubY-.003,sign*.068);
    } else {
      const knob = new THREE.SphereGeometry(.031,20,12);
      knob.scale(1,.88,.84); part(knob,brass,hubX,hubY,sign*.064);
    }
    if(front || (bath && sign < 0)) {
      disk(.022,.006,hubY-.089,.026,brass);
      part(new THREE.BoxGeometry(front ? .0035 : .028,front ? .013 : .007,front ? .002 : .011),
        front ? iron : brass,hubX,hubY-.089,sign*.031);
    }
  }
  for(const [mat,geometries] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries),mat);
    mesh.castShadow=mesh.receiveShadow=true;
    leaf.add(mesh);
  }
  leaf.traverse(o=>{o.userData.indoor=true;});
  return leaf;
}

export function installEntryDoor(leaf, left, right, insideZ, outsideZ) {
  const jamb=.047, width=right-left, middle=(left+right)/2;
  const frame=new THREE.Group();
  frame.name='Entry jamb';
  const oak=new THREE.MeshStandardMaterial({map:timberMap('cabin-oak.webp'),color:0xc0a68b,roughness:.59});
  const depth=outsideZ-insideZ+.04;
  function board(x,y,w,h) {
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,depth),oak);
    m.position.set(x,y,(insideZ+outsideZ)/2);
    m.castShadow=m.receiveShadow=true;
    m.userData.indoor=true;
    frame.add(m);
  }
  for(const x of [left+jamb/2,right-jamb/2]) board(x,1.01,jamb,2.02);
  board(middle,2.136,width+.06,.228);
  leaf.parent.add(frame);
  leaf.position.set(right-jamb-.002,0,insideZ-.02);
  leaf.scale.x=width-2*jamb-.004;
  leaf.rotation.y=Math.PI;
  leaf.userData.movingCabinDoor=true;

  return swings((px,pz,open)=>{
    const across=Math.max(left-px,0,px-right), along=Math.abs(pz-(insideZ+outsideZ)/2);
    return open ? across<.60 && along<1.85 : across<.40 && along<1.55;
  }, eased=>{ leaf.rotation.y=Math.PI*(1-.44*eased); });
}

// The doors inside the cabin. They turn on the pins of their own hinges and close against a stop in the casing.
//   corner  the clear corner of the casing on the hinge side, on the face the door swings toward [x,z]
//   shut    the way the shut door points from its hinges [x,z], and swing, the way it opens [x,z]
//   width, height  the clear opening;  deep  how thick the wall is, casing and all;  open  how far it swings, in radians
export function installInsideDoor(leaf, { corner, shut, swing, width, height, deep, open, casing }) {
  const gap=.003, sx=(width-2*gap)/1, sy=(height-.004-.006)/2.02;
  const hand=-shut[1]*swing[0]+shut[0]*swing[1]>0 ? 1 : -1;      // which side of the leaf its hinges have to be on
  const pin=[gap+.003*sx,.0085], put=(a,o)=>[corner[0]+shut[0]*a+swing[0]*o,corner[1]+shut[1]*a+swing[1]*o];
  const pivot=new THREE.Group(), walls=leaf.parent, turn=Math.atan2(-shut[1],shut[0]);
  pivot.name=leaf.name+' hinges';
  walls.add(pivot); pivot.add(leaf);
  const [px,pz]=put(...pin); pivot.position.set(px,0,pz); pivot.rotation.y=turn;
  leaf.position.set(-.003*sx,.006,-.028*hand); leaf.rotation.y=0; leaf.scale.set(sx,sy,hand);
  leaf.userData.movingCabinDoor=true;

  // the stop: a thin strip down both sides and across the top, just behind the shut door
  const stops=new THREE.Group(), back=pin[1]-.028-.0225-.002-.015; stops.name=leaf.name+' stop';
  const strip=(a,y,w,h)=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,.030),casing), [x,z]=put(a,back);
    m.position.set(x,y,z); m.rotation.y=turn; m.castShadow=m.receiveShadow=true; m.userData.indoor=true; stops.add(m); };
  strip(.006,height/2,.012,height); strip(width-.006,height/2,.012,height); strip(width/2,height-.006,width-.024,.012);
  walls.add(stops);

  const mid=put(width/2,-deep/2);
  return swings((x,z,opened)=>{
    // the open leaf leans past its hinges, so it waits for more room on that side than on the other
    const dx=x-mid[0], dz=z-mid[1], a=dx*shut[0]+dz*shut[1], across=Math.abs(a)-width/2, out=dx*swing[0]+dz*swing[1];
    return opened ? across<(a<0 ? .70 : .46) && Math.abs(out)<(out>0 ? 2.05 : 1.85) : across<(a<0 ? .40 : .32) && Math.abs(out)<(out>0 ? 1.75 : 1.55);
  }, eased=>{ pivot.rotation.y=turn-hand*open*eased; });
}

// Opens as somebody comes up to it and shuts once they are through. Says whether it moved.
function swings(by, set) {
  let progress=0, hold=0, last=[];
  // where each of them is, and where they will be in a moment: somebody walking fast is given the door sooner
  const coming=([x,z],i,dt)=>{
    const was=last[i], dx=was ? x-was[0] : 0, dz=was ? z-was[1] : 0, step=Math.hypot(dx,dz);
    const ahead=dt>0 && step<.5 ? .42*Math.min(1/dt,2.4/Math.max(step,1e-6)) : 0;
    return by(x,z,progress>0) || step>1e-5 && by(x+dx*ahead,z+dz*ahead,progress>0);
  };
  return function stepDoor(x,z,dt,others=[]) {
    const people=[[x,z],...others], near=people.map((p,i)=>coming(p,i,dt)).some(Boolean);
    last=people;
    hold=near ? .55 : Math.max(0,hold-dt);
    const next=THREE.MathUtils.clamp(progress+(near||hold>0 ? dt/.57 : -dt/.85),0,1);
    if(next===progress)return false;
    progress=next;
    const eased=progress*progress*(3-2*progress);
    set(eased);
    return true;
  };
}
