import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const dock = {x:-.74,z:-1.02,radius:.53};

export function furnishWorkshop(room, height) {
  const mat=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.72,...options});
  const oak=new THREE.TextureLoader().load(new URL('./cabin-oak.webp',import.meta.url).href);
  oak.colorSpace=THREE.SRGBColorSpace;
  const wood=mat(0xd4ab7b,{map:oak}), iron=mat(0x314041), teal=mat(0x285b59);
  const brass=mat(0xc78c4a,{metalness:.48}), rubber=mat(0x242b2d), paper=mat(0xe5d8b5);
  const staticGroup=new THREE.Group();
  room.add(staticGroup);
  function mesh(geometry,material,x,y,z,dynamic=false){
    const o=new THREE.Mesh(geometry,material);
    o.position.set(x,y,z);
    (dynamic?room:staticGroup).add(o);
    o.castShadow=false; o.receiveShadow=true;
    return o;
  }
  const box=(w,h,d,x,y,z,m)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z);
  
  box(2.60,.075,.72,.50,height,.18,wood);
  for(const x of [-.71,1.71])for(const z of [-.11,.46])box(.055,height,.055,x,height/2,z,iron);
  box(.59,.60,.55,1.32,height-.34,.20,teal);
  const drawerMap=new THREE.TextureLoader().load(new URL('./workshop-drawer.webp',import.meta.url).href);
  drawerMap.colorSpace=THREE.SRGBColorSpace;drawerMap.anisotropy=8;
  const enamel=mat(0xffffff,{map:drawerMap});
  for(let i=0;i<3;i++){
    const y=height-.16-i*.18;
    box(.55,.165,.025,1.32,y,-.09,teal);
    mesh(new THREE.PlaneGeometry(.55,.165),enamel,1.32,y,-.104).rotation.y=Math.PI;
    for(const offset of [-.073,.073])box(.013,.021,.032,1.32+offset,y,-.12,brass);
    mesh(new THREE.CylinderGeometry(.009,.009,.16,16),brass,1.32,y,-.139).rotation.z=Math.PI/2;
    print(.058,.024,1.536,y+.001,-.105,(c,w,h)=>{
      c.fillStyle='#decda9';c.fillRect(0,0,w,h);c.fillStyle='#312d24';c.font='bold 46px monospace';
      c.textAlign='center';c.fillText(['METERS','CABLES','SPARES'][i],w/2,h*.70);
    },256);
  }
  box(1.13,.012,.43,.06,height+.045,.09,teal);
  function print(w,h,x,y,z,draw,res=512,dynamic=false){
    const canvas=document.createElement('canvas');canvas.width=res;canvas.height=Math.max(32,Math.round(res*h/w));
    draw(canvas.getContext('2d'),canvas.width,canvas.height);
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    const face=mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map}),x,y,z,dynamic);face.rotation.y=Math.PI;
    return face;
  }
  box(.91,.315,.025,.70,1.53,.57,iron);
  const board=new THREE.TextureLoader().load(new URL('./workshop-toolboard.webp',import.meta.url).href);
  board.colorSpace=THREE.SRGBColorSpace;board.anisotropy=8;
  mesh(new THREE.PlaneGeometry(.90,.30),mat(0xffffff,{map:board}),.70,1.53,.556).rotation.y=Math.PI;
  box(.45,.12,.035,-.17,1.53,.55,rubber);
  
  const pcb=mat(0x306b51),steel=mat(0xb6b9ae,{metalness:.64,roughness:.36});
  box(.22,.009,.15,.14,height+.058,.065,pcb);
  function imagePanel(file,w,h,x,y,z){
    const map=new THREE.TextureLoader().load(new URL(file,import.meta.url).href);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    return mesh(new THREE.PlaneGeometry(w,h),mat(0xffffff,{map}),x,y,z);
  }
  imagePanel('./workshop-pcb.webp',.219,.149,.14,height+.063,.065).rotation.x=-Math.PI/2;
  for(const x of [.07,.15,.21])for(let pin=0;pin<7;pin++)
    box(.043,.003,.002,x,height+.065,.046+pin*.006,steel);
  for(const x of [.07,.15,.21])box(.035,.012,.052,x,height+.067,.065,rubber);
  for(const z of [.012,.118])for(let i=0;i<12;i++)
    box(.004,.016,.006,.052+i*.015,height+.071,z,brass);
  box(.039,.019,.032,.14,height+.072,-.005,steel);
  
  const lead=new THREE.CatmullRomCurve3([
    [-.635,.080,.039],[-.65,.060,-.09],[-.43,.056,-.12],[-.30,.057,-.04],[-.21,.06,.01]
  ].map(([x,y,z])=>new THREE.Vector3(x,height+y,z)));
  mesh(new THREE.TubeGeometry(lead,34,.0045,7,false),rubber,0,0,0);
  function barrel(x,length,r1,r2,material){
    mesh(new THREE.CylinderGeometry(r1,r2,length,20),material,x,height+.066,.01).rotation.z=Math.PI/2;
  }
  barrel(-.158,.11,.008,.011,rubber);
  for(let i=0;i<6;i++)barrel(-.19+i*.007,.002,.012,.012,iron);
  barrel(-.098,.011,.017,.017,teal);
  barrel(-.08,.03,.003,.009,rubber);
  barrel(-.052,.026,.0008,.0025,steel);
  
  box(.53,.30,.24,-.54,height+.19,.20,iron);
  box(.525,.285,.012,-.54,height+.19,.078,steel);
  imagePanel('./workshop-scope.webp',.517,.279,-.54,height+.19,.071).rotation.y=Math.PI;
  for(let i=0;i<12;i++)box(.006,.002,.092,-.69+i*.016,height+.341,.235,rubber);
  for(const x of [-.66,-.42])box(.015,.026,.022,x,height+.352,.146,steel);
  box(.25,.016,.023,-.54,height+.368,.146,rubber);
  mesh(new THREE.CylinderGeometry(.011,.011,.032,24),steel,-.635,height+.080,.054).rotation.x=Math.PI/2;
  for(let i=0;i<3;i++){
    box(.25,.065,.18,1.40,height+.073+i*.068,.25,i===1?wood:iron);
    print(.12,.027,1.40,height+.073+i*.068,.158,(c,w,h)=>{
      c.fillStyle='#ded0ad';c.fillRect(0,0,w,h);
      c.fillStyle='#313738';c.font='bold 34px monospace';c.textAlign='center';
      c.fillText(['FASTENERS','HEADERS','SENSORS'][i],w/2,h*.73);
    },256);
  }
  
  for(let i=0;i<3;i++){
    const y=height+.073+i*.068;
    box(.254,.009,.184,1.40,y+.019,.25,rubber);
    for(const x of [1.30,1.50])box(.018,.025,.008,x,y+.009,.154,steel);
  }
  const matGrid=print(1.12,.42,.06,height+.052,.09,(c,w,h)=>{
    c.fillStyle='#305751';c.fillRect(0,0,w,h);
    for(let n=0;n<w;n+=22){
      c.strokeStyle=n%110===0?'#819789':'#48695f';c.beginPath();
      c.moveTo(n,0);c.lineTo(n,h);c.moveTo(0,n);c.lineTo(w,n);c.stroke();
    }
  });
  matGrid.rotation.set(-Math.PI/2,0,0);
  const ring=mat(0x75d7d0,{emissive:0x247b78});
  mesh(new THREE.CylinderGeometry(dock.radius,dock.radius,.012,72),rubber,dock.x,.008,dock.z);
  for(const radius of [.47,.39]){
    mesh(new THREE.TorusGeometry(radius,.007,8,72),ring,dock.x,.017,dock.z,true).rotation.x=Math.PI/2;
  }
  // the glow: the whole pad face lights up and casts a soft light upward while charging
  const glowMat=new THREE.MeshBasicMaterial({color:0x65e3aa,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  const glow=mesh(new THREE.CircleGeometry(dock.radius-.02,72),glowMat,dock.x,.0145,dock.z,true);
  glow.rotation.x=-Math.PI/2; glow.receiveShadow=false;
  const glowLight=new THREE.PointLight(0x65e3aa,0,1.6,2);
  glowLight.position.set(dock.x,.12,dock.z); room.add(glowLight);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    const bolt=mesh(new THREE.CylinderGeometry(.011,.011,.006,6),steel,
      dock.x+.50*Math.cos(a),.017,dock.z+.50*Math.sin(a));
    bolt.rotation.y=a;
  }
  const status=print(.42,.10,-.17,1.53,.531,()=>{},512,true).material.map;
  
  staticGroup.updateMatrixWorld(true);
  const inv=staticGroup.matrixWorld.clone().invert(), batches=new Map();
  staticGroup.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));
    if(!batches.has(o.material))batches.set(o.material,[]);
    batches.get(o.material).push(g);
  });
  staticGroup.clear();
  for(const [m,parts] of batches){
    const merged=new THREE.Mesh(mergeGeometries(parts),m);
    merged.castShadow=false; merged.receiveShadow=true;
    staticGroup.add(merged);
  }
  const c=status.image.getContext('2d');
  let previous, level=0, last=performance.now();
  return active=>{
    // fades in over about half a second, breathes gently while charging, fades out when Ori steps off
    const now=performance.now(), dt=Math.min(.1,(now-last)/1000); last=now;
    level+=((active?1:0)-level)*Math.min(1,dt*5);
    const pulse=.78+.22*Math.sin(now/1000*2.4);
    glowMat.opacity=.42*level*pulse; glowLight.intensity=1.6*level*pulse;
    // the light stays in the scene at zero brightness: switching a light on or off makes every surface rebuild and hitches the frame
    glow.visible=level>.003;
    if(active===previous)return;
    previous=active;
    ring.emissive.setHex(active?0x65e3aa:0x247b78);
    c.fillStyle='#102726';c.fillRect(0,0,status.image.width,status.image.height);
    c.fillStyle=active?'#9cf3be':'#a3d9d6';c.font='bold 39px monospace';c.textAlign='center';
    c.fillText(active?'DOCK  /  CHARGING':'DOCK  /  READY',256,74);
    status.needsUpdate=true;
  };
}
