import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCabinTVShow } from './cabin-tv-show.js';

const standard = (color, options={}) => new THREE.MeshStandardMaterial({color,roughness:.8,...options});
// Printing lies a hair above its paper: from across the room the two are too close to tell apart, so it always draws in front.
const printed = {polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-8};
function texture(file,repeat=true) {
  const map = new THREE.TextureLoader().load(new URL(file,import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  if(repeat) map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  map.anisotropy=8;
  return map;
}


function wool(striped=false) {
  const c=document.createElement('canvas'); c.width=c.height=128;
  const ctx=c.getContext('2d'), pixels=ctx.createImageData(128,128);
  for(let y=0;y<128;y++) for(let x=0;x<128;x++) {
    const rib=(x>>4)%2 ? -x : x;
    const pick=((rib+y)&7)<4;
    const fleck=Math.sin(31*x+57*y)*Math.cos(17*x-13*y);
    const stripe=striped && ((x%64)<5 || (x%64)>54 && (x%64)<58);
    const value=(pick?221:190)+14*fleck+6*Math.sin((pick?x:y)*Math.PI/2);
    const i=(y*128+x)*4;
    for(let j=0;j<3;j++) pixels.data[i+j]=value*(stripe?[.45,.42,.38][j]:1);
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(c);
  map.wrapS=map.wrapT=THREE.RepeatWrapping; map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=8;
  return map;
}

function mesh(parent,geometry,material,x,y,z) {
  const obj=new THREE.Mesh(geometry,material);
  obj.position.set(x,y,z); parent.add(obj); return obj;
}

function block(parent,w,h,d,x,y,z,material,r=0,grain='x') {
  const geometry = r ? new RoundedBoxGeometry(w,h,d,3,r) : new THREE.BoxGeometry(w,h,d);
  const {position,normal,uv}=geometry.attributes;
  const scale=material.userData.uvScale;
  if(scale) for(let i=0;i<position.count;i++) {
    const px=position.getX(i),py=position.getY(i),pz=position.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
    let u,v;
    if(grain==='y'){u=py;v=nx>nz?pz:px;}
    else if(grain==='z'){u=pz;v=nx>ny?py:px;}
    else {u=px;v=ny>nz?pz:py;}
    if((grain==='x'&&nx>.75)||(grain==='y'&&ny>.75)||(grain==='z'&&nz>.75)){
      u=grain==='x'?pz:px;v=grain==='y'?pz:py;
    }
    uv.setXY(i,u/scale[0]+x*1.83+z*.57,v/scale[1]+y*.83);
  }
  return mesh(parent,geometry,material,x,y,z);
}


export function batch(group) {
  group.updateMatrixWorld(true);
  const inverse=group.matrixWorld.clone().invert(), batches=new Map(), keep=[];
  group.traverse(o=>{
    if(!o.isMesh)return;
    if(o.userData.dynamicCushion || o.parent?.userData?.dynamicCushion){
      if(o.userData.dynamicCushion){
        o.matrixWorld.decompose(o.position,o.quaternion,o.scale);
        o.applyMatrix4(inverse);
        keep.push(o);
      }
      return;
    }
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry;
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    if(!batches.has(o.material)) batches.set(o.material,[]);
    batches.get(o.material).push(g);
  });
  group.clear();
  for(const [mat,parts] of batches) {
    const m=new THREE.Mesh(mergeGeometries(parts),mat);
    m.castShadow=m.receiveShadow=true;group.add(m);
  }
  for(const k of keep){ k.castShadow=k.receiveShadow=true; group.add(k); }
  return group;
}

function welt(parent,w,h,r,x,y,z,flat,mat) {
  const line=new THREE.Shape();
  const a=w/2,b=h/2;
  line.moveTo(-a+r,-b);line.lineTo(a-r,-b);line.quadraticCurveTo(a,-b,a,-b+r);
  line.lineTo(a,b-r);line.quadraticCurveTo(a,b,a-r,b);line.lineTo(-a+r,b);
  line.quadraticCurveTo(-a,b,-a,b-r);line.lineTo(-a,-b+r);line.quadraticCurveTo(-a,-b,-a+r,-b);
  
  
  const loop=new THREE.Curve();
  loop.getPoint=(t,out=new THREE.Vector3())=>{
    const p=line.getPoint(t);
    return out.set(p.x,p.y,0);
  };
  const geo=new THREE.TubeGeometry(loop,96,.0038,6,true);
  if(flat)geo.rotateX(-Math.PI/2);
  mesh(parent,geo,mat,x,y,z);
}

function seat(parent,w,h,d,x,y,z,mat,seam) {
  const geo=new RoundedBoxGeometry(w,h,d,8,.059);
  const pos=geo.attributes.position, normal=geo.attributes.normal, uv=geo.attributes.uv;
  const scale=mat.userData.tile||[.9,.9];
  for(let i=0;i<pos.count;i++){
    const px=pos.getX(i),py=pos.getY(i),pz=pos.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
    let u=px,v=ny>nz?pz:py;
    if(nx>.75){u=pz;v=py;}
    uv.setXY(i,u/scale[0]+x*1.83+z*.57,v/scale[1]+y*.83);
    const top=Math.max(0,py/(h/2));
    const crown=Math.max(0,1-(px/(w/2))**2)*Math.max(0,1-(pz/(d/2))**2);
    pos.setY(i,py+.012*top*crown);
  }
  geo.computeVertexNormals();
  const cushion=mesh(parent,geo,mat,x,y,z);
  cushion.userData.dynamicCushion=true;
  cushion.userData.cushionKind='seat';
  cushion.userData.cushionH=h;
  welt(cushion,w-.008,d-.008,.055,0,h/2-.035,0,true,seam);
}

function backPad(parent,w,h,d,x,y,z,tilt,mat,seam) {
  const pad=new THREE.Group();parent.add(pad);pad.position.set(x,y,z);pad.rotation.x=tilt;
  const radius=Math.min(d*.47,.085), rim=Math.sqrt(radius**2-(radius-.028)**2);
  const geo=new RoundedBoxGeometry(w,h,d,6,radius);
  const pos=geo.attributes.position, normal=geo.attributes.normal, uv=geo.attributes.uv;
  const scale=mat.userData.tile||[.9,.9];
  for(let i=0;i<pos.count;i++){
    const px=pos.getX(i),py=pos.getY(i),pz=pos.getZ(i);
    const nx=Math.abs(normal.getX(i)),ny=Math.abs(normal.getY(i)),nz=Math.abs(normal.getZ(i));
    let u=px,v=ny>nz?pz:py;
    if(nx>.75){u=pz;v=py;}
    uv.setXY(i,u/scale[0]+x*1.83+z*.57,v/scale[1]+y*.83);
  }
  const c=mesh(pad,geo,mat,0,0,0);
  c.userData.dynamicCushion=true;
  c.userData.cushionKind='back';
  c.userData.cushionD=d;
  welt(c,w-2*(radius-rim),h-2*(radius-rim),rim,0,0,d/2-.028,false,seam);
  return pad;
}

function foot(parent,x,z,yTop,wood,bottom=.040,top=.065,offset=0) {
  const g=new THREE.CylinderGeometry(top/Math.SQRT2,bottom/Math.SQRT2,yTop,4);
  g.rotateY(Math.PI/4);
  const p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y<0)p.setX(i,p.getX(i)+offset);
    uv.setXY(i,(y+yTop/2)/.95,(p.getX(i)+p.getZ(i))/.4+x);
  }
  g.computeVertexNormals();
  mesh(parent,g,wood,x,yTop/2,z);
}

function couch(m) {
  const g=new THREE.Group();g.name='Living room sofa';
  // its cushions come to 50 cm (just under 20 inches), so that feet reach the floor
  for(const x of [-1.04,1.04])for(const z of [-.35,.34])foot(g,x,z,.095,m.wood,.055,.076,x*.012);
  block(g,2.25,.078,.81,0,.083,-.02,m.wood,.014);
  block(g,2.22,.239,.82,0,.215,0,m.green,.069);
  block(g,2.20,.59,.16,0,.46,-.373,m.green,.073);
  for(const x of [-1.105,1.105]){
    block(g,.24,.48,.94,x,.345,0,m.green,.092,'z');
    welt(g,.217,.912,.090,x,.544,0,true,m.greenSeam);
  }
  for(const x of [-.497,.497]){
    seat(g,.981,.167,.702,x,.406,.084,m.green,m.greenSeam);
    backPad(g,.987,.50,.176,x,.618,-.258,-.135,m.green,m.greenSeam);
  }
  const clay=backPad(g,.375,.378,.135,-.768,.644,-.099,-.23,m.clay,m.claySeam);clay.rotation.z=-.14;
  const linen=backPad(g,.43,.331,.139,.764,.627,-.096,-.24,m.oat,m.oatSeam);linen.rotation.z=.16;
  return batch(g);
}

function chair(m) {
  const g=new THREE.Group();g.name='Living room armchair';
  for(const x of [-.33,.33])for(const z of [-.308,.305])foot(g,x,z,.35,m.dark,.048,.061,Math.sign(x)*.022);
  block(g,.741,.097,.712,0,.294,0,m.wood,.015);
  for(const s of [-1,1]){
    block(g,.056,.412,.060,s*.352,.422,.273,m.wood,.012,'y');
    const post=block(g,.056,.66,.059,s*.349,.546,-.309,m.wood,.012,'y');post.rotation.x=-.13;
    for(const z of [-.16,-.03,.10])block(g,.025,.227,.041,s*.35,.458,z,m.wood,.006,'y');
    block(g,.104,.056,.753,s*.348,.621,-.008,m.wood,.023,'z');
  }
  seat(g,.622,.152,.626,0,.381,.048,m.leather,m.leatherSeam);
  backPad(g,.646,.557,.145,0,.647,-.251,-.16,m.leather,m.leatherSeam);
  return batch(g);
}

function coffee(m) {
  const g=new THREE.Group();g.name='Living room coffee table';
  
  for(const x of [-.239,.239])for(const z of [-.477,.477])foot(g,x,z,.399,m.dark,.041,.068,Math.sign(x)*.004);
  for(const x of [-.241,.241]) {
    block(g,.035,.069,.936,x,.367,0,m.wood,.005,'z');
    block(g,.039,.047,.955,x,.107,0,m.dark,.005,'z');
  }
  for(const z of [-.473,.473])block(g,.473,.067,.034,0,.367,z,m.wood,.005);
  for(let i=0;i<6;i++)block(g,.473,.024,.119,0,.135,(i-2.5)*.153,m.wood,.006);
  for(let i=0;i<3;i++)block(g,.1994,.045,.972,(i-1)*.2,.4225,0,m.wood,.004,'z');
  for(const s of [-1,1]){
    block(g,.60,.045,.064,0,.4225,s*.518,m.wood,.005);
    for(const x of [-.19,.19])mesh(g,new THREE.CylinderGeometry(.005,.005,.001,10),m.dark,x,.4448,s*.517);
  }
  return batch(g);
}

function coffeeTableObjects() {
  const g=new THREE.Group();g.name='Coffee table objects';g.position.y=.445;
  const atlas=new THREE.Group();g.add(atlas);
  atlas.position.set(.062,0,-.29);atlas.rotation.y=-1.43;
  const linen=standard(0x254d55),paper=standard(0xe7d7ae);
  for(const y of [.002,.024])block(atlas,.193,.004,.251,0,y,0,linen,.0015);
  block(atlas,.186,.018,.243,.001,.013,0,paper,.002);
  block(atlas,.007,.023,.25,-.093,.013,0,linen,.002);
  const cover=document.createElement('canvas');cover.width=384;cover.height=500;
  const ctx=cover.getContext('2d');ctx.fillStyle='#214750';ctx.fillRect(0,0,384,500);
  ctx.strokeStyle=ctx.fillStyle='#dfc391';ctx.lineWidth=2;ctx.strokeRect(17,17,350,466);
  for(const radius of [55,91,123]){
    ctx.beginPath();ctx.arc(192,189,radius,0,Math.PI*2);ctx.stroke();
  }
  const stars=[[99,159],[138,146],[174,163],[213,155],[256,166],[249,204],[209,208]];
  ctx.beginPath();stars.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.lineTo(213,155);ctx.stroke();
  for(const [x,y] of stars){ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();}
  ctx.textAlign='center';ctx.font='19px Georgia';ctx.fillText('A FIELD GUIDE TO THE',192,374);
  ctx.font='44px Georgia';ctx.fillText('NIGHT SKY',192,429);
  const print=new THREE.CanvasTexture(cover);print.colorSpace=THREE.SRGBColorSpace;print.anisotropy=8;
  mesh(atlas,new THREE.PlaneGeometry(.187,.244),standard(0xffffff,{map:print,...printed}),0,.0262,0).rotation.x=-Math.PI/2;

  const mug=new THREE.Group();g.add(mug);mug.position.set(-.094,0,.268);
  const glaze=standard(0x648389,{roughness:.24}),stone=standard(0xad835e);
  mesh(mug,new THREE.CylinderGeometry(.072,.07,.006,36),stone,0,.003,0);
  const profile=[[.001,.006],[.035,.006],[.037,.014],[.045,.028],[.049,.083],
    [.048,.097],[.045,.099],[.043,.096],[.042,.081],[.034,.018],[.001,.018]];
  mesh(mug,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),glaze,0,0,0);
  const handle=new THREE.CubicBezierCurve3(new THREE.Vector3(-.045,.082,0),
    new THREE.Vector3(-.092,.101,0),new THREE.Vector3(-.088,.018,0),new THREE.Vector3(-.042,.032,0));
  mesh(mug,new THREE.TubeGeometry(handle,22,.0065,9,false),glaze,0,0,0);
  mesh(mug,new THREE.CylinderGeometry(.0427,.042,.002,40),standard(0x28150f,{roughness:.19}),0,.084,0);

  const remote=new THREE.Group();g.add(remote);remote.position.set(-.142,0,-.017);remote.rotation.y=-.26;
  const graphite=standard(0x272829),keys=standard(0x595d5b);
  block(remote,.045,.014,.15,0,.007,0,graphite,.006);
  mesh(remote,new THREE.CylinderGeometry(.014,.014,.002,24),keys,0,.015,-.025);
  mesh(remote,new THREE.CylinderGeometry(.007,.007,.002,20),graphite,0,.017,-.025);
  mesh(remote,new THREE.CylinderGeometry(.004,.004,.002,12),standard(0xb95f42),-.011,.015,-.055);
  for(const x of [-.01,.01])for(const z of [.007,.021,.035])block(remote,.012,.003,.006,x,.015,z,keys,.001);
  return batch(g);
}

function television(sofa) {
  const g=new THREE.Group();g.name='Living room television';
  g.position.set(-.63,0,-3.16);
  g.rotation.y=Math.atan2(sofa.position.x-g.position.x,sofa.position.z-g.position.z);
  const wood=standard(0xb68d6b,{map:texture('cabin-oak.webp'),roughness:.49});
  wood.userData.uvScale=[1.05,.42];
  const graphite=standard(0x202221,{roughness:.38,metalness:.22});
  
  for(const x of [-.51,.51])for(const z of [-.13,.13])foot(g,x,z,.44,wood,.038,.055,Math.sign(x)*.034);
  for(const z of [-.13,.13])block(g,1.06,.038,.033,0,.177,z,wood,.005);
  for(let i=-6;i<=6;i++)block(g,.060,.019,.309,i*.081,.205,0,wood,.003,'z');
  block(g,1.23,.045,.374,0,.4525,0,wood,.009);
  for(const x of [-.345,.345]){
    block(g,.091,.012,.195,x,.481,0,graphite,.005);
    block(g,.030,.061,.031,x,.514,0,graphite,.004);
  }
  block(g,1.145,.655,.038,0,.864,0,graphite,.009);
  const show=createCabinTVShow(THREE);
  globalThis.cabinTVShow=show;
  const display=new THREE.MeshBasicMaterial({map:show.texture,color:0xf4f2ee,toneMapped:false});
  mesh(g,new THREE.PlaneGeometry(1.119,1.119*9/16),display,0,.866,.0194);
  mesh(g,new THREE.SphereGeometry(.002,8,6),new THREE.MeshBasicMaterial({color:0xb9caba}),.505,.546,.02);
  const out=batch(g);
  const tvGlow=new THREE.PointLight(0x5588cc,0.45,3.8,2);
  tvGlow.position.set(0,.866,.18);
  out.add(tvGlow);
  out.userData.stepTV=dt=>{
    show.step(dt);
    tvGlow.color.copy(show.glowColor);
    tvGlow.intensity=show.glowIntensity;
  };
  return out;
}

export function addLivingRoomDetails(group) {
  const table=group.getObjectByName('Living room coffee table');
  if(!table.getObjectByName('Coffee table objects'))table.add(coffeeTableObjects());
  if(!group.getObjectByName('Living room television'))group.add(television(group.getObjectByName('Living room sofa')));
}

function attentionStudyBook(table,top,wood) {
  const stand=new THREE.Group();stand.position.set(-.42,top,0);stand.rotation.y=.09;table.add(stand);
  const desk=new THREE.Group();desk.position.set(0,.062,0);desk.rotation.x=.42;stand.add(desk);
  for(const x of [-.10,.10])block(stand,.022,.089,.052,x,.0445,-.057,wood,.003);
  block(desk,.333,.014,.239,0,0,0,wood,.004);
  block(desk,.333,.016,.012,0,.014,.118,wood,.003);
  const page=standard(0xe9d7b3),cover=standard(0x284d4e);
  for(const side of [-1,1]){
    const leaf=new THREE.Group();desk.add(leaf);leaf.position.y=.030;leaf.rotation.z=side*.065;
    block(leaf,.155,.006,.217,side*.0775,-.018,0,cover,.002);
    block(leaf,.150,.014,.210,side*.076,-.008,0,page,.002);
    const canvas=document.createElement('canvas');canvas.width=384;canvas.height=540;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#f2e4c8';ctx.fillRect(0,0,384,540);
    ctx.textAlign='center';ctx.fillStyle='#88442f';ctx.font='19px Georgia';
    ctx.fillText(side<0?'FIELD NOTEBOOK':'OBSERVATION 01',192,72);
    ctx.strokeStyle='#b39866';ctx.beginPath();ctx.moveTo(62,92);ctx.lineTo(322,92);ctx.stroke();
    ctx.fillStyle='#413629';
    if(side<0){
      ctx.font='39px Georgia';ctx.fillText('At the Window',192,183);
      ctx.font='25px Georgia';['At first I saw the trees.', 'Then I caught the line', 'of a cheek in the glass.'].forEach((line,i)=>ctx.fillText(line,192,257+i*37));
    }else{
      ctx.font='34px Georgia';ctx.fillText('Look again',192,183);
      ctx.font='25px Georgia';['Follow one birch trunk.', 'Now trace the profile.', 'When did the face appear?'].forEach((line,i)=>ctx.fillText(line,192,257+i*37));
    }
    const ink=new THREE.CanvasTexture(canvas);ink.colorSpace=THREE.SRGBColorSpace;ink.anisotropy=8;
    mesh(leaf,new THREE.PlaneGeometry(.147,.207),standard(0xffffff,{map:ink,...printed}),side*.076,-.0005,0).rotation.x=-Math.PI/2;
  }
}

function neuralNetworkModel(table,top,wood,brass) {
  const model=new THREE.Group();model.position.set(.44,top,0);model.rotation.y=-.14;table.add(model);
  block(model,.335,.024,.155,0,.012,0,wood,.006);
  const layers=[[-.126,[.084,.164]], [0,[.058,.126,.194]], [.126,[.084,.164]]];
  let previous=[];
  const ceramic=standard(0x397d83,{roughness:.24}),axis=new THREE.Vector3(0,1,0);
  for(const [x,heights] of layers){
    const postHeight=heights[0]-.024;
    mesh(model,new THREE.CylinderGeometry(.004,.005,postHeight,10),brass,x,.024+postHeight/2,0);
    const points=heights.map(y=>new THREE.Vector3(x,y,0));
    for(const p of points){
      mesh(model,new THREE.SphereGeometry(.014,18,12),ceramic,p.x,p.y,p.z);
      for(const q of previous){
        const direction=p.clone().sub(q),mid=p.clone().lerp(q,.5);
        const wire=mesh(model,new THREE.CylinderGeometry(.0023,.0023,direction.length(),8),brass,mid.x,mid.y,mid.z);
        wire.quaternion.setFromUnitVectors(axis,direction.normalize());
      }
    }
    previous=points;
  }
}

export function placeStudyConsole(furniture,painting) {
  if(furniture.getObjectByName('Attention study console'))return;
  const anchor=furniture.worldToLocal(painting.getWorldPosition(new THREE.Vector3()));
  const table=new THREE.Group();table.name='Attention study console';
  const top=.747;
  const wood=standard(0xae876c,{map:texture('cabin-oak.webp'),roughness:.54});
  wood.userData.uvScale=[1.17,.46];
  const brass=standard(0xc09b64,{metalness:.55,roughness:.34});
  for(const x of [-.625,.625])for(const z of [-.106,.106])foot(table,x,z,.716,wood,.034,.051,Math.sign(x)*.012);
  block(table,1.43,.034,.32,0,top-.017,0,wood,.007);
  block(table,1.33,.098,.222,0,.668,0,wood,.004);
  for(const x of [-.323,.323]){
    block(table,.638,.078,.014,x,.668,.116,wood,.004);
    mesh(table,new THREE.SphereGeometry(.012,14,9),brass,x,.67,.133);
  }
  for(const x of [-.625,.625])block(table,.027,.032,.226,x,.16,0,wood,.003,'z');
  block(table,1.25,.033,.027,0,.16,-.058,wood,.003);
  attentionStudyBook(table,top,wood);
  
  const clay=standard(0xb46546,{roughness:.87});
  const bowl=mesh(table,new THREE.LatheGeometry([[.001,0],[.043,0],[.071,.022],[.076,.041],
    [.071,.049],[.048,.046],[.043,.039],[.052,.031],[.032,.012],[.001,.012]].map(([r,y])=>new THREE.Vector2(r,y)),40),clay,.014,top,0);
  bowl.scale.z=.83;
  const spout=mesh(table,new THREE.SphereGeometry(1,18,12),clay,.085,top+.032,-.003);
  spout.scale.set(.040,.014,.022);
  const wick=mesh(table,new THREE.CylinderGeometry(.003,.004,.015,10),standard(0x4e3b2d),.111,top+.047,-.003);
  wick.rotation.z=-.40;
  neuralNetworkModel(table,top,wood,brass);
  batch(table);table.position.set(anchor.x,0,anchor.z+.196);
  table.traverse(o=>{o.userData.indoor=true;});furniture.add(table);
}

const titles=[
  ['THE CONSCIOUS MIND','CHALMERS'],['GÖDEL, ESCHER, BACH','HOFSTADTER'],['I AM A STRANGE LOOP','HOFSTADTER'],
  ['MIND AND COSMOS','NAGEL'],['THE VIEW FROM NOWHERE','NAGEL'],['REASONS AND PERSONS','PARFIT'],
  ['THE EMBODIED MIND','VARELA · THOMPSON · ROSCH'],['PHENOMENOLOGY OF PERCEPTION','MERLEAU-PONTY'],['THE FEELING OF WHAT HAPPENS','DAMASIO'],
  ['DESCARTES’ ERROR','DAMASIO'],['SELF COMES TO MIND','DAMASIO'],['THE EDGE OF SENTIENCE','BIRCH'],
  ['OTHER MINDS','GODFREY-SMITH'],['METAZOA','GODFREY-SMITH'],['THE QUEST FOR CONSCIOUSNESS','KOCH'],
  ['THE FEELING OF LIFE ITSELF','KOCH'],['PHI','TONONI'],['CONSCIOUSNESS EXPLAINED','DENNETT'],
  ['THE INTENTIONAL STANCE','DENNETT'],['BEING NO ONE','METZINGER'],['THE EGO TUNNEL','METZINGER'],
  ['GALILEO’S ERROR','GOFF'],['MENTAL REALITY','STRAWSON'],['REAL MATERIALISM','STRAWSON'],
  ['THE REDISCOVERY OF THE MIND','SEARLE'],['MINDS, BRAINS AND SCIENCE','SEARLE'],['THE PRINCIPLES OF PSYCHOLOGY','W. JAMES'],
  ['MIND IN LIFE','THOMPSON'],['WAKING, DREAMING, BEING','THOMPSON'],['SUPERSIZING THE MIND','CLARK'],
  ['SURFING UNCERTAINTY','CLARK'],['THE EXPERIENCE MACHINE','CLARK'],['PERPLEXITIES OF CONSCIOUSNESS','SCHWITZGEBEL'],
  ['THE WEIRDNESS OF THE WORLD','SCHWITZGEBEL'],['EMBODIMENT AND THE INNER LIFE','SHANAHAN'],['TALKING ABOUT MACHINES','ORR'],
  ['STEPS TO AN ECOLOGY OF MIND','BATESON'],['MIND AND NATURE','BATESON'],['THE SOCIETY OF MIND','MINSKY'],
  ['THE EMOTION MACHINE','MINSKY'],['CYBERNETICS','WIENER'],['THE HUMAN USE OF HUMAN BEINGS','WIENER'],
  ['PERSONAL KNOWLEDGE','POLANYI'],['THE TACIT DIMENSION','POLANYI'],['THE CONCEPT OF MIND','RYLE'],
  ['PHILOSOPHICAL INVESTIGATIONS','WITTGENSTEIN'],['BEING AND TIME','HEIDEGGER'],['THE CHARACTER OF CONSCIOUSNESS','CHALMERS'],
  ['REALITY+','CHALMERS'],['ON WHAT MATTERS','PARFIT'],
];
const bindings=['#23384a','#652e27','#2f4a33','#4a3b52','#7a4b34','#2d4d48','#5a4d38','#374458','#6c393d','#3f523a','#5d4636','#2e3c4f'];
const atlasCols=10, atlasRows=Math.ceil(titles.length/atlasCols);
function spineAtlas(cloth) {
  const cw=128, ch=512;
  const c=document.createElement('canvas');c.width=atlasCols*cw;c.height=atlasRows*ch;
  const ctx=c.getContext('2d');
  function paint(image){
  titles.forEach(([title,author],i)=>{
    ctx.save();ctx.translate((i%atlasCols)*cw,Math.floor(i/atlasCols)*ch);
    ctx.fillStyle=bindings[i%bindings.length];ctx.fillRect(0,0,cw,ch);
    if(image){
      const tw=image.width/2,th=image.height/4, tile=i%8;
      ctx.drawImage(image,(tile%2+.44)*tw,Math.floor(tile/2)*th+2,
        .12*tw,th-4,0,0,cw,ch);
    }
    const edge=ctx.createLinearGradient(0,0,cw,0);
    edge.addColorStop(0,'rgba(0,0,0,0.34)');edge.addColorStop(0.14,'rgba(255,255,255,0.06)');
    edge.addColorStop(0.5,'rgba(255,255,255,0.03)');edge.addColorStop(0.86,'rgba(0,0,0,0.05)');edge.addColorStop(1,'rgba(0,0,0,0.34)');
    ctx.fillStyle=edge;ctx.fillRect(0,0,cw,ch);
    const style=i%4;
    const ink=['#f6e8c8','#fff5df','#ead094','#f9f4e7'][style];
    ctx.fillStyle=style===1?'#ebdfc7':'rgba(22,24,22,.87)';
    ctx.fillRect(23,34,cw-46,444);
    ctx.fillStyle=style===1?'#272c30':ink;
    if(style===2){
      for(const y of [21,27,484,490])ctx.fillRect(10,y,cw-20,2);
    }
    ctx.translate(cw/2,ch/2);
    ctx.rotate(Math.PI/2);
    ctx.textAlign='center';ctx.textBaseline='middle';
    function lettering(label,size,font,y){
      ctx.font=size+'px '+font;
      const fitted=Math.min(size,size*432/ctx.measureText(label).width);
      ctx.font=fitted+'px '+font;
      ctx.fillText(label,0,y);
    }
    const face=style===0 || style===3?'Arial, sans-serif':'Georgia, serif';
    lettering(title,33,face,-16);
    lettering(author,22,'Georgia, serif',19);
    ctx.restore();
  });
  }
  paint();
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
  cloth.addEventListener("load",()=>{paint(cloth);tex.needsUpdate=true;},{once:true});
  return standard(0xffffff,{map:tex,roughness:0.78});
}

function pageEdges(){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=16;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#e6dcc5';ctx.fillRect(0,0,256,16);
  for(let x=0;x<256;x+=2){
    ctx.fillStyle='rgba(103,82,53,'+(.12+.11*Math.sin(x*1.72))+')';
    ctx.fillRect(x,0,1,16);
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  return standard(0xffffff,{map,roughness:.96});
}

function book(parent,index,w,h,d,x,y,z,angle=0) {
  const {spines,pages,covers,jacket}=parent.userData.materials;
  const g=new THREE.Group();parent.add(g);g.position.set(x,y,z);g.rotation.z=angle;
  const edition=index%titles.length,cover=covers[edition%bindings.length];
  block(g,w-.006,h-.011,d-.012,0,h/2,-.002,pages);
  for(const s of [-1,1])block(g,.003,h,d,s*(w-.003)/2,h/2,0,cover);
  
  const tile=edition%8;
  for(const side of [-1,1]){
    const panel=new THREE.PlaneGeometry(d,h);
    const coords=panel.attributes.uv;
    const start=side===1?.56:.004;
    for(let j=0;j<coords.count;j++){
      coords.setXY(j,(tile%2+start+.436*coords.getX(j))/2,
        (3-Math.floor(tile/2)+.006+.988*coords.getY(j))/4);
    }
    mesh(g,panel,jacket,side*(w/2+.0001),h/2,0).rotation.y=side*Math.PI/2;
  }
  const geo=new THREE.PlaneGeometry(w,h,6,1);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i);
    position.setZ(i,.008*Math.sin(u*Math.PI));
    uv.setXY(i,(edition%atlasCols+.025+.95*u)/atlasCols,(atlasRows-1-Math.floor(edition/atlasCols)+.005+.99*uv.getY(i))/atlasRows);
  }
  geo.computeVertexNormals();mesh(g,geo,spines,0,h/2,d/2);
}

function bookcase(m) {
  const g=new THREE.Group();g.name='Living room bookcase';
  const cloth=new Image();
  const map=new THREE.Texture(cloth);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  cloth.onload=()=>{map.needsUpdate=true;};
  g.userData.materials={jacket:standard(0xffffff,{map,...printed}),spines:spineAtlas(cloth),pages:pageEdges(),covers:bindings.map(c=>standard(c))};
  cloth.src=new URL("./bookcloth.webp",import.meta.url).href;
  block(g,1.42,1.80,.024,0,.95,-.129,m.dark,0,'y');
  for(const s of [-1,1])block(g,.056,1.82,.281,s*.713,.951,0,m.wood,.005,'y');
  block(g,1.48,.11,.302,0,.062,0,m.dark,.008);block(g,1.50,.044,.30,0,1.878,0,m.wood,.009);
  block(g,1.465,.036,.285,0,1.843,-.002,m.wood,.006);
  const shelves=[.155,.572,1.003,1.427];
  let edition=0;
  shelves.forEach((y,row)=>{
    block(g,1.382,.031,.270,0,y,0,m.wood,.003);
    block(g,1.38,.039,.014,0,y-.004,.130,m.wood,.004);
    let x=-.669;
    for(let i=0;i<(row===1?8:row===2?11:13);i++){
      const n=row*17+i,w=.047+.049*(.5+.5*Math.sin(n*3.7+.7));
      const h=.207+.118*(.5+.5*Math.sin(n*1.89+2));
      const d=.173+.052*(.5+.5*Math.cos(n*2.31));
      book(g,edition++,w,h,d,x+w/2,y+.016,-.106+d/2+.012*Math.sin(n),i===7 && row===1?-.12:0);
      x+=w+.005;
    }
    if(row===1 || row===2){
      let base=y+.017;
      for(let k=0;k<(row===1?3:2);k++){
        const thickness=.042+k*.005;
        book(g,edition++,thickness,.26-k*.008,.196,.39+.123-k*.01,base+thickness/2,.008,Math.PI/2);
        base+=thickness;
      }
    }
  });
  delete g.userData.materials;
  return batch(g);
}

function woolRug(name,file,width,depth,x,z) {
  const map=texture(file,false);
  const rug=new THREE.Mesh(new THREE.BoxGeometry(width,depth,.01),standard(0xe8ded3,{
    map,bumpMap:map,bumpScale:.0006,roughness:1,polygonOffset:true,polygonOffsetFactor:-12,polygonOffsetUnits:-40,
  }));
  rug.name=name;rug.position.set(x,.005,z);rug.rotation.x=-Math.PI/2;
  rug.renderOrder=3;rug.receiveShadow=true;
  return rug;
}

function fireplaceTools() {
  const rack=new THREE.Group();rack.name='Fire irons';
  const iron=standard(0x383431,{metalness:.48,roughness:.57});
  const brass=standard(0xb29158,{metalness:.48,roughness:.42});
  function rod(from,to,r,material=iron,endRadius=r) {
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a);
    const bar=mesh(rack,new THREE.CylinderGeometry(endRadius,r,delta.length(),10),material,0,0,0);
    bar.position.copy(a).lerp(b,.5);bar.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  }
  block(rack,.33,.027,.22,0,.017,0,iron,.012);
  block(rack,.29,.012,.18,0,.036,0,iron,.005);
  rod([0,.04,-.04],[0,.73,-.04],.014);
  mesh(rack,new THREE.SphereGeometry(.026,14,10),brass,0,.744,-.04);
  rod([-.135,.652,-.04],[.135,.652,-.04],.009);
  for(const x of [-.11,0,.11]){
    rod([x,.652,-.04],[x,.652,.047],.006);
    rod([x,.652,.047],[x,.668,.052],.006);
    const ring=mesh(rack,new THREE.TorusGeometry(.023,.005,8,20),brass,x,.634,.026);
    ring.scale.x=.82;
    rod([x,.54,.026],[x,.61,.026],.012,brass);
    rod([x,.25,.026],[x,.545,.026],.0068);
  }
  
  const pan=new THREE.Shape();
  pan.moveTo(-.024,0);pan.lineTo(.024,0);pan.lineTo(.042,-.107);pan.lineTo(-.042,-.107);pan.closePath();
  const blade=mesh(rack,new THREE.ExtrudeGeometry(pan,{depth:.003,bevelEnabled:false}),iron,-.11,.248,.028);
  blade.rotation.x=-.19;
  for(const side of [-1,1])rod([-.11+side*.024,.248,.031],[-.11+side*.042,.143,.052],.0035);
  rod([0,.25,.026],[0,.13,.033],.0068,iron,.0015);
  rod([0,.206,.026],[.029,.182,.029],.006,iron,.004);
  rod([.029,.182,.029],[.038,.199,.03],.004,iron,.001);
  for(const side of [-1,1]){
    rod([.11,.273,.026],[.11+side*.023,.163,.026],.005);
    rod([.11+side*.023,.163,.026],[.11+side*.011,.14,.026],.005);
  }
  batch(rack);rack.position.set(3.97,0,-3.25);rack.rotation.y=-Math.PI/2;
  return rack;
}

function roboticsMagazine() {
  const mag=new THREE.Group();mag.name='Robotics magazine';
  const pages=standard(0xe9e6dc,{roughness:.8});
  block(mag,.170,.006,.230,0,.004,0,pages,.0015);
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=692;
  const ctx=canvas.getContext('2d');
  const sky=ctx.createLinearGradient(0,0,0,692);sky.addColorStop(0,'#0d2a3a');sky.addColorStop(1,'#123f4a');
  ctx.fillStyle=sky;ctx.fillRect(0,0,512,692);
  ctx.fillStyle='#f4f1e8';ctx.textAlign='center';ctx.font='bold 66px Georgia';ctx.fillText('GEARS & CODE',256,92);
  ctx.fillStyle='#f0a23c';ctx.font='bold 21px Arial';ctx.fillText('T H E   R O B O T I C S   M A G A Z I N E',256,128);
  // a jointed arm reaching up, drawn in line
  ctx.strokeStyle='#f0a23c';ctx.lineWidth=16;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();ctx.moveTo(150,560);ctx.lineTo(210,400);ctx.lineTo(340,330);ctx.lineTo(372,230);ctx.stroke();
  ctx.fillStyle='#f4f1e8';for(const [x,y,r] of [[150,560,26],[210,400,21],[340,330,18],[372,230,13]]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  ctx.strokeStyle='#f4f1e8';ctx.lineWidth=8;for(const dx of [-22,0,22]){ctx.beginPath();ctx.moveTo(372,226);ctx.lineTo(372+dx,176);ctx.stroke();}
  ctx.fillStyle='#0a1f2b';ctx.fillRect(96,580,108,30);
  ctx.fillStyle='#f4f1e8';ctx.textAlign='left';ctx.font='bold 25px Arial';
  ctx.fillText('HANDS THAT FEEL',258,470);ctx.fillText('WALKING ON TWO LEGS',258,516);ctx.fillText('YOUR FIRST SERVO',258,562);
  ctx.fillStyle='#f0a23c';for(const y of [461,507,553])ctx.fillRect(236,y-10,12,12);
  ctx.fillStyle='#9fc3c9';ctx.font='18px Arial';ctx.fillText('ISSUE 42',30,668);ctx.textAlign='right';ctx.fillText('BUILD · TEST · LEARN',482,668);
  const ink=new THREE.CanvasTexture(canvas);ink.colorSpace=THREE.SRGBColorSpace;ink.anisotropy=8;
  const cover=mesh(mag,new THREE.PlaneGeometry(.170,.230),standard(0xffffff,{map:ink,roughness:.38,...printed}),0,.0075,0);
  cover.rotation.x=-Math.PI/2;
  return batch(mag);
}

function sideTable(wood,hallWall) {
  const table=new THREE.Group();table.name='Recliner side table';
  
  const profile=[[.001,.003],[.126,.003],[.139,.012],[.138,.020],[.119,.032],[.068,.041],
    [.052,.055],[.050,.075],[.035,.092],[.029,.128],[.025,.374],[.036,.411],[.052,.43],
    [.054,.45],[.092,.459],[.096,.465]];
  mesh(table,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),40),wood,0,0,0);
  mesh(table,new THREE.CylinderGeometry(.168,.16,.014,48),wood,0,.47,0);
  mesh(table,new THREE.CylinderGeometry(.164,.168,.010,48),wood,0,.482,0);
  batch(table);
  const book=roboticsMagazine();book.position.y=.487;
  
  book.rotation.y=Math.atan2(.50,.38);
  table.add(book);table.position.set(2.90,0,hallWall+.27);
  return table;
}

export function firesideAccessories(hallWall,wood) {
  return [fireplaceTools(),sideTable(wood,hallWall)];
}

export function firesideNook(hallWall,m) {
  const g=new THREE.Group();g.name='Fireside recliner';
  const {leather,leatherSeam:seam,wood}=m;
  const brass=standard(0x927450,{metalness:.66,roughness:.53});
  for(const x of [-.28,.28])for(const z of [-.27,.27])foot(g,x,z,.14,wood);
  block(g,.73,.25,.68,0,.24,-.035,leather,.074);
  seat(g,.53,.15,.57,0,.415,.035,leather,seam);
  const back=backPad(g,.66,.67,.19,0,.71,-.305,-.31,leather,seam);
  backPad(back,.53,.19,.085,0,.181,.08,-.04,leather,seam);
  for(const side of [-1,1]){
    block(g,.14,.37,.65,side*.324,.41,-.01,leather,.064);
    block(g,.168,.113,.62,side*.326,.587,-.016,leather,.055,'z');
    const support=block(g,.027,.036,.29,side*.20,.21,.325,wood,.004);
    support.rotation.x=-.29;
  }
  backPad(g,.53,.25,.095,0,.285,.434,-.67,leather,seam);
  const handle=block(g,.027,.045,.113,.402,.38,-.045,brass,.012);
  handle.rotation.x=-.32;
  batch(g);g.position.set(3.40,0,hallWall+.65);g.rotation.y=-Math.PI/4;
  const nook=new THREE.Group();nook.name='Fireside nook';nook.add(g,woolRug('Fireside wool rug','cabin-fern-hearth-rug.webp',1.27,1.91,2.84,-4.65));
  nook.add(...firesideAccessories(hallWall,wood));
  nook.traverse(o=>{o.userData.indoor=true;});
  return nook;
}

export function livingRoomFurniture(cabinLeft,hallWall) {
  const oak=texture('cabin-oak.webp'), leather=texture('cabin-saddle-leather.webp'), cloth=wool(), ticking=wool(true);
  const surface=(color,map,scale,roughness,bumpScale)=>{
    const m=standard(color,{map,bumpMap:map,bumpScale,roughness});m.userData.uvScale=scale;return m;
  };
  const m={
    wood:surface(0xd7bc9b,oak,[1.13,.45],.49,.0008),dark:surface(0x987e64,oak,[1.03,.43],.61,.00065),
    green:surface(0x81917d,cloth,[.115,.115],.98,.0006),greenSeam:standard(0x596956),
    clay:surface(0xb96b50,cloth,[.11,.11],.96,.00055),claySeam:standard(0x9a5543),
    oat:surface(0xe1cfa8,ticking,[.112,.112],.96,.00055),oatSeam:standard(0xc4b091),
    leather:surface(0xe4c4a4,leather,[.54,.54],.52,.00075),leatherSeam:standard(0x68452d),
  };
  const group=new THREE.Group();group.name='Living room furnishings';
  const sofa=couch(m);sofa.position.set(cabinLeft+.55,0,-4.7);sofa.rotation.y=Math.PI/2;
  const arm=chair(m);arm.position.set(-2.95,0,-2.85);arm.rotation.y=Math.atan2(-2.95,1.8)+Math.PI;
  const table=coffee(m);table.position.set(-2.7,0,-4.7);
  const shelf=bookcase(m);shelf.position.set(-3.2,0,hallWall+.16);
  const rug=woolRug('Living room wool rug','cabin-wool-rug.webp',1.9,2.6,-2.825,-4.7);
  group.add(sofa,arm,table,shelf,rug,firesideNook(hallWall,m));
  addLivingRoomDetails(group);
  group.traverse(o=>{o.userData.indoor=true;});
  return group;
}
