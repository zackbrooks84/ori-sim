import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodSurface } from './cabin-wood.js';

const tau = 2*Math.PI;
const vec = (x,y,z) => new THREE.Vector3(x,y,z);
const material = (color, roughness = .76) => new THREE.MeshStandardMaterial({color,roughness});
function lathe(points, sides = 48) {
  return new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), sides);
}
function mesh(parent, geo, mat, x=0, y=0, z=0) {
  const o = new THREE.Mesh(geo,mat);
  o.position.set(x,y,z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
function tube(points, radius, steps) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),steps,radius,6,false);
}

export function finishRocker(chair) {
  const dowel = material(0x664531,.69);
  const face = new THREE.CircleGeometry(.004,12);

  for (const board of chair.children) {
    if (!board.isMesh) continue;
    woodSurface(board.material,'rocker');
    if (board.userData.part !== 'back' || board.geometry.parameters.width < .4) continue;
    const {width,depth} = board.geometry.parameters;
    for (const side of [-1,1]) mesh(board,face,dowel,side*(width/2-.025),0,depth/2+.00015);
  }
}

// The mugs get picked up (porch-coffee.js), so each turns about its own middle, and its coffee is a piece of its own.
const TOP = .605;      // just under the arms of the chairs, so a mug on it is an easy reach from either one
export const MUG = { h: .084, mid: .042, lip: .0384, turn: .95, spin: .5, handle: [[.037,.064,0],[.050,.067,0],[.062,.059,0],[.063,.045,0],[.054,.031,0],[.036,.023,0]] };
function mug(parent,x,z,bodyColor) {
  // the mug itself is one solid shape that a hand can close on and rest under; the glazed cup is what shows
  const solid = lathe([[0,.001],[.033,.001],[.035,.009],[.037,.018],[.040,.062],[.040,.080],[.0384,.084],[0,.084]],24); solid.translate(0,-MUG.mid,0);
  const held = new THREE.Mesh(solid,new THREE.MeshBasicMaterial({visible:false})), cup = new THREE.Group();
  held.name = 'Porch mug';
  held.position.set(x,TOP+MUG.mid,z);
  cup.position.y = -MUG.mid;
  parent.add(held); held.add(cup); held.userData.cup = cup;
  const glaze = material(bodyColor,.24);
  const body = lathe([[0,.002],[.027,.002],[.031,.001],[.034,.003],[.035,.009],
    [.037,.018],[.040,.062],[.040,.080],[.0397,.083],[.0384,.084],[.0369,.0833],
    [.0364,.081],[.0365,.069],[.033,.020],[.029,.009],[0,.009]]);
  mesh(cup,body,glaze);
  mesh(cup,tube(MUG.handle.map(p=>vec(...p)),.0044,28),glaze);
  const coffee = material(0x291308,.16);
  const level = new THREE.Group();
  held.add(level); held.userData.level = level;
  mesh(level,lathe([[1.004,.0007],[.972,.0001],[.85,0],[0,0]]),coffee);
  const foam = material(0xb38b5b,.48);
  const bubbles = [];
  const transform = new THREE.Object3D();
  for (let i=0;i<17;i++) {
    const a = i*.095 + .038*Math.sin(i*2.1);
    const r = .0345 - .003*(.5+.5*Math.cos(i*3.7));
    const size = .00055 + .00055*(1+Math.sin(i*4.2));
    transform.position.set(r*Math.cos(a)/.0365,.0003,r*Math.sin(a)/.0365);
    transform.scale.set(size/.0365,.00035,size/.0365);
    transform.updateMatrix();
    bubbles.push([transform.matrix.clone()]);
  }
  const foamed = new THREE.Group();
  level.add(foamed); level.userData.foam = foamed;
  batch(foamed,new THREE.SphereGeometry(1,8,5),foam,bubbles);
  held.userData.tableTop = TOP;
  held.userData.tableAt = () => parent.getWorldPosition(vec(0,0,0));
  return held;
}

export function coffeeTable() {
  const table = new THREE.Group();
  table.name = 'Porch coffee table';
  table.position.set(-1.9,0,-.75);
  const wood = woodSurface(material(0x795535,.5),'table');
  const top = mesh(table,lathe([[.001,-.015],[.185,-.015],[.196,-.012],[.201,-.005],
    [.201,.009],[.198,.014],[.193,.015],[.001,.015]],64),wood,0,TOP-.015,0);
  top.userData.tableTop = true;
  mesh(table,lathe([[.001,0],[.119,0],[.123,.004],[.120,.013],[.107,.018],
    [.077,.023],[.052,.038],[.043,.050],[.038,.066],[.031,.079],[.025,.104],
    ...[[.024,.36],[.029,.397],[.040,.412],[.043,.426],[.038,.444],[.049,.458],
    [.072,.468],[.074,.485],[.001,.485]].map(([r,y])=>[r,y+TOP-.515])],40),wood);
  table.userData.mugs = [mug(table,.08,.006,0x384d56), mug(table,-.08,.054,0xe7d9bd)];      // the near chair's, and the far chair's
  return table;
}

function petunia(color) {
  const positions=[],colors=[],indices=[];
  const petal=new THREE.Color(color),throat=new THREE.Color(0xf5cc66),shade=new THREE.Color();
  const rings=[[.001,0],[.004,.008],[.008,.014],[.016,.019],[.024,.021],[.030,.019]];
  const n=45;
  rings.forEach(([r,h],j)=>{
    for(let i=0;i<n;i++) {
      const a=tau*i/n, fold=Math.cos(a*5), t=j/(rings.length-1);
      const radius=r*(1+.17*fold*t*t);
      positions.push(radius*Math.cos(a),h+t*t*(.004*fold+.0013*Math.sin(a*9)),radius*Math.sin(a));
      shade.copy(throat).lerp(petal,Math.min(1,t*1.75)).multiplyScalar(.93+.11*fold*t);
      colors.push(shade.r,shade.g,shade.b);
      if (j) {
        const s=(j-1)*n+i,e=(j-1)*n+(i+1)%n;
        indices.push(s,e,s+n,e,e+n,s+n);
      }
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  return geo;
}

function leaf() {
  const p=[],idx=[],colors=[];
  for(let j=0;j<=6;j++) {
    const t=j/6,w=.010*Math.sin(Math.PI*t)**.8;
    const cross=[-1,-.035,0,.035,1];
    for(const side of cross) {
      p.push(w*side,.009*Math.sin(Math.PI*t)-.009*t*t-.24*w*Math.abs(side),.042*t);
      const light=side===0?1.35:.73+.22*t+.07*side;
      colors.push(light,light,light*.91);
    }
    if(j) for(let k=0;k<4;k++){const a=(j-1)*5+k;idx.push(a,a+5,a+1,a+1,a+5,a+6);}
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();
  return geo;
}
function batch(parent,geo,mat,placements) {
  if(!placements.length)return;
  const im=new THREE.InstancedMesh(geo,mat,placements.length);
  placements.forEach(([m,c],i)=>{im.setMatrixAt(i,m);if(c)im.setColorAt(i,c);});
  im.castShadow=im.receiveShadow=true;parent.add(im);
}

export function hangingBasket(marks, random) {
  const basket=new THREE.Group();
  basket.name='Porch hanging flowers';
  mesh(basket,lathe([[.001,-.155],[.085,-.146],[.14,-.106],[.18,-.046],[.193,-.009],[.19,.006],[.001,.006]]),material(0x48352a));
  const wicker=[];
  const radius=y=>.203*Math.sqrt(Math.max(.04,1-((y-.012)/.175)**2));
  for(let j=0;j<15;j++) {
    const y=-.145+.0103*j, pts=[];
    for(let k=0;k<=120;k++){const a=tau*k/120,r=radius(y)+.0024*Math.cos(18*a+j*Math.PI);pts.push(vec(r*Math.cos(a),y,r*Math.sin(a)));}
    wicker.push(tube(pts,.0039,120));
  }
  for(let i=0;i<36;i++) {
    const a=tau*i/36,pts=[];
    for(let j=0;j<15;j++){const y=-.145+.0103*j,r=radius(y)-.0024*Math.cos(i*Math.PI+j*Math.PI);pts.push(vec(r*Math.cos(a),y,r*Math.sin(a)));}
    wicker.push(tube(pts,.0035,18));
  }
  mesh(basket,mergeGeometries(wicker),material(0x97754e));
  wicker.forEach(g=>g.dispose());
  const hanger=material(0x504436,.62);
  for(let i=0;i<3;i++){
    const a=tau*i/3+.28;
    mesh(basket,tube([vec(.192*Math.cos(a),0,.192*Math.sin(a)),vec(.095*Math.cos(a),.32,.095*Math.sin(a)),vec(0,.61,0)],.0027,12),hanger);
  }
  mesh(basket,tube([vec(0,.608,0),vec(0,.82,0)],.003,4),hanger);
  const leaves=[],stems=[],blooms=[[],[],[]],dummy=new THREE.Object3D();
  const leafColors=[0x396036,0x507143,0x6a8548,0x456936].map(c=>new THREE.Color(c));
  const transform=(p,rx,ry,rz,s)=>{
    dummy.position.copy(p);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.setScalar(s);dummy.updateMatrix();return dummy.matrix.clone();
  };
  function foliage(p,a,s){leaves.push([transform(p,.10+random()*.78,a,(random()-.5)*.6,s),leafColors[Math.floor(random()*4)]]);}
  function bloom(p,a,s,k){blooms[k].push([transform(p,.53+random()*.98,a,(random()-.5)*.32,s)]);}
  for(const {x,y,z,size,color} of marks) {
    const a=Math.atan2(x,z),p=vec(x,y+.036,z);
    stems.push(tube([vec(x*.37,.003,z*.37),vec(x*.70,p.y*.74,z*.70),p],.0016,5));
    for(let j=0;j<6;j++){const t=.28+j*.117;foliage(vec(x*t,.012+(p.y-.012)*t,z*t),a+j*2.40,1.0+random()*.44);}
    bloom(p,a,.69+size*9,color===0xc7483c?0:color===0xe9a23a?1:2);
  }
  for(let i=0;i<21;i++) {
    const a=tau*(i+random()*.5)/21,length=.10+random()*.23;
    const at=t=>{const r=.13+.13*Math.sin(t*1.9);const az=a+.13*Math.sin(3*t+i);return vec(r*Math.sin(az),.085+.065*Math.sin(Math.PI*t)-length*t*t,r*Math.cos(az));};
    stems.push(tube([at(0),at(.33),at(.66),at(1)],.002,10));
    for(let j=0;j<10;j++){const t=(j+.7)/11;foliage(at(t),a+(j%2?1:-1)*.96,.79+random()*.44);}
    for(const t of [.61,.93])if(random()>.20)bloom(at(t),a,.74+random()*.32,i%3);
  }
  mesh(basket,mergeGeometries(stems),material(0x4a6737));stems.forEach(g=>g.dispose());
  const foliageMat=material(0xffffff,.81);foliageMat.side=THREE.DoubleSide;foliageMat.vertexColors=true;
  batch(basket,leaf(),foliageMat,leaves);
  const corolla=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.76});
  [0xc75772,0xf4c29e,0xe78a99].forEach((c,i)=>batch(basket,petunia(c),corolla,blooms[i]));
  return basket;
}
