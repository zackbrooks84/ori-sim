import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function pillowTicking() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d7c8aa';
  ctx.fillRect(0,0,512,512);
  for (let i=0;i<512;i+=3) {
    ctx.fillStyle = 'rgba(255,241,215,.09)';
    ctx.fillRect(0,i,512,1);
    ctx.fillStyle = 'rgba(23,32,38,.09)';
    ctx.fillRect(i,0,1,512);
  }
  for (const x of [34,44,54,456,466,476]) {
    ctx.fillStyle='#839392';ctx.fillRect(x,0,3,512);
  }
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=8;
  return new THREE.MeshStandardMaterial({map,roughness:.94,side:THREE.DoubleSide});
}

let materials;
function bedMaterials() {
  if (materials) return materials;
  const oak=new THREE.TextureLoader().load(new URL('./cabin-oak.webp',import.meta.url).href);
  oak.colorSpace=THREE.SRGBColorSpace;
  oak.wrapS=oak.wrapT=THREE.MirroredRepeatWrapping;
  oak.anisotropy=8;
  const timber=color=>new THREE.MeshStandardMaterial({color,map:oak,roughness:.49});
  const embroidery=new THREE.TextureLoader().load(new URL('./cabin-galaxy-comforter.webp',import.meta.url).href);
  embroidery.colorSpace=THREE.SRGBColorSpace;
  embroidery.anisotropy=8;
  materials={frame:timber(0xb89c7d),panel:timber(0xd3b99c),
    quilt:new THREE.MeshStandardMaterial({map:embroidery,roughness:.94,side:THREE.DoubleSide}),case:pillowTicking(),
    binding:new THREE.MeshStandardMaterial({color:0x222841,roughness:.88,side:THREE.DoubleSide}),
    cord:new THREE.MeshStandardMaterial({color:0xb4a385,roughness:.9}),
    brass:new THREE.MeshStandardMaterial({color:0xcaa66c,roughness:.44,metalness:.48})};
  return materials;
}

function surface(columns,rows,point,uv) {
  const geo=new THREE.PlaneGeometry(1,1,columns,rows);
  const {position,uv:coords}=geo.attributes;
  for (let j=0;j<=rows;j++) for (let i=0;i<=columns;i++) {
    const u=i/columns,v=j/rows,k=j*(columns+1)+i;
    position.setXYZ(k,...point(u,v));
    coords.setXY(k,...uv(u,v));
  }
  geo.computeVertexNormals();
  return geo;
}

export function makeBedPillow(w,h,d) {
  const mat=bedMaterials();
  function pillowPoint(u,v,side) {
    const a=2*u-1,b=2*v-1;
    const lift=Math.pow(Math.max(0,(1-a*a)*(1-b*b)),.56);
    const crease=.10*Math.sin(19*a+5*b)*Math.pow(Math.abs(b),4)
      +.10*Math.sin(15*b-4*a)*Math.pow(Math.abs(a),4);
    return [.5*w*a*(1-.075*Math.pow(b,6)),side*h*.5*lift*(1+crease),
      .5*d*b*(1-.105*Math.pow(a,6))];
  }
  const upper=new THREE.Mesh(surface(40,28,(u,v)=>pillowPoint(u,v,1),(u,v)=>[u,v]),mat.case);
  const lower=new THREE.Mesh(surface(40,28,(u,v)=>pillowPoint(1-u,v,-1),(u,v)=>[1-u,v]),mat.case);
  upper.add(lower);
  const rim=[];
  for (const edge of [(t)=>[t,0],(t)=>[1,t],(t)=>[1-t,1],(t)=>[0,1-t]]) {
    for (let i=0;i<16;i++) rim.push(new THREE.Vector3(...pillowPoint(...edge(i/16),1)));
  }
  const piping=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim,true),96,.0025,5,true);
  upper.add(new THREE.Mesh(piping,mat.cord));
  upper.name='Ticking pillow';
  return upper;
}

function makeBlanket(w,length,spread) {
  const mat=bedMaterials(), section=spread ? length-.42 : .62;
  const drop=spread ? .18 : .045;
  function cloth(u,v) {

    const across=(2*u-1)*(w/2+drop), over=Math.max(0,Math.abs(across)-w/2+.014);
    const x=across-Math.sign(across)*(over-.028*(1-Math.exp(-over/.028)));
    const along=v*(section+(spread ? .115 : 0));
    const front=spread ? Math.max(0,.115-along) : 0;
    const z=-section+along+(front-.025*(1-Math.exp(-front/.025)))-(spread ? .115 : 0);
    const ripple=.0035*Math.sin(17*x+5*v)+.0025*Math.sin(24*v-5*x);
    const fold=.023*Math.exp(-Math.pow((v-.91)/.041,2))+.008*Math.exp(-Math.pow((v-.83)/.032,2));
    const hem=.006*Math.cos(28*v+5*x)*Math.min(1,over/.06);
    return [x,.019+ripple+fold-over*.92-front*.88+Math.min(front,over)*.82+hem,z];
  }

  const widthFraction=(w+2*drop)/(w+.36), lengthFraction=spread ? 1 : section/(length-.42+.115);
  const blanket=new THREE.Mesh(surface(72,64,cloth,(u,v)=>[.5+(u-.5)*widthFraction,1-(1-v)*lengthFraction]),mat.quilt);
  blanket.name=spread ? 'Spread star quilt' : 'Folded star quilt';

  for (const edge of [(u,v)=>[u,v*.012],(u,v)=>[u,.985+v*.015],
    (u,v)=>[u*.008,v],(u,v)=>[.992+u*.008,v]]) {
    const strip=surface(64,32,(u,v)=>{const p=cloth(...edge(u,v));p[1]+=.0012;return p;},(u,v)=>[u,v]);
    blanket.add(new THREE.Mesh(strip,mat.binding));
  }
  return blanket;
}

export function dressBed(room,w,length,height,far,spread) {
  const bed=new THREE.Group(), mat=bedMaterials();
  bed.name='Cabin bedstead and linens';
  room.add(bed);
  function board(name,width,h,depth,x,y,z,finish=mat.frame,vertical=false) {
    const geo=new RoundedBoxGeometry(width,h,depth,2,Math.min(.009,h/4,depth/4));
    const {position:p,normal:n,uv}=geo.attributes;
    for (let i=0;i<p.count;i++) {
      const longitudinal=Math.abs(n.getX(i))>.65 ? p.getZ(i) : p.getX(i);
      uv.setXY(i,(vertical?p.getY(i):longitudinal)/1.31+x,(vertical?longitudinal:Math.abs(n.getY(i))>.65?p.getZ(i):p.getY(i))/.48+y);
    }
    const m=new THREE.Mesh(geo,finish);
    m.name=name;m.position.set(x,y,z);bed.add(m);
    return m;
  }
  const middle=far-length/2+.03;
  for(const side of [-1,1]) {
    board('Side rail',.059,.20,length-.04,side*(w/2-.003),.24,middle);
    for (const end of [-1,1])
      board('Bed leg',.077,.24,.077,side*(w/2-.06),.12,middle+end*(length/2-.10),mat.frame,true);
  }
  board('Foot rail',w+.06,.20,.065,0,.24,middle-length/2+.055);
  const back=far+.045, crest=height+.54;
  board('Headboard back',w+.09,crest-.16,.042,0,(crest+.16)/2,back+.012);
  for (const side of [-1,1]) {
    board('Headboard stile',.076,crest,.072,side*(w/2+.016),crest/2,back,mat.frame,true);
    board('Post cap',.093,.028,.087,side*(w/2+.016),crest-.005,back);
  }
  board('Headboard crown',w+.085,.055,.081,0,crest-.036,back);
  board('Lower panel rail',w,.044,.058,0,height+.058,back-.010);
  const panelW=(w-.18)/3;
  for (const i of [-1,0,1]) {
    const x=i*(panelW+.050), h=.348;
    board('Raised oak panel',panelW,h,.026,x,height+.274,back-.021,mat.panel);
    for (const sign of [-1,1]) {
      board('Panel moulding',panelW+.014,.016,.018,x,height+.274+sign*h/2,back-.034);
      board('Panel moulding',.015,h,.018,x+sign*panelW/2,height+.274,back-.034,mat.frame,true);
    }
  }
  const star=new THREE.Shape();
  for(let i=0;i<16;i++) {
    const a=i*Math.PI/8,r=i%2 ? .013 : i%4 ? .032 : .053;
    if(i===0) star.moveTo(r,0); else star.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  star.closePath();
  const inlay=new THREE.Mesh(new THREE.ShapeGeometry(star),mat.brass);
  inlay.rotation.y=Math.PI;inlay.position.set(0,height+.286,back-.035);bed.add(inlay);
  const quilt=makeBlanket(w,length,spread);
  quilt.position.set(0,height,far-.40);bed.add(quilt);
  for (const side of [-1,1]) {      // one each
    const pillow=makeBedPillow(.68,.095,.38);
    pillow.position.set(side*w*.225,height+.0475,far-.22);
    bed.add(pillow);
  }
  return bed;
}
