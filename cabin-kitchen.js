import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { batch } from './living-room-furniture.js';

const finish=(color,roughness=.74,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
function texture(file) {
  const map=new THREE.TextureLoader().load(new URL(file,import.meta.url).href);
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
  return map;
}
function group(parent,name,x=0,z=0,yaw=0) {
  const g=new THREE.Group();g.name=name;g.position.set(x,0,z);g.rotation.y=yaw;parent.add(g);return g;
}
function mesh(g,geo,mat,x,y,z) {
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m;
}
function box(g,mat,w,h,d,x,y,z,r=0) {
  return mesh(g,r?new RoundedBoxGeometry(w,h,d,2,r):new THREE.BoxGeometry(w,h,d),mat,x,y,z);
}
function turned(g,mat,profile,x,y,z) {
  return mesh(g,new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),36),mat,x,y,z);
}
function tube(g,mat,points,r) {
  const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
  return mesh(g,new THREE.TubeGeometry(path,20,r,8,false),mat,0,0,0);
}
function cabinetDoor(g,m,x,y,z,w,h) {
  box(g,m.sage,w,h,.022,x,y,z,.005);
  const rail=.049;
  for(const side of [-1,1]) {
    box(g,m.paint,rail,h,.015,x+side*(w-rail)/2,y,z+.013,.003);
    box(g,m.paint,w-2*rail,rail,.015,x,y+side*(h-rail)/2,z+.013,.003);
  }
  box(g,m.brass,.105,.014,.024,x,y+h*.32,z+.034,.006);
}
function base(g,m,x,w,top=true) {
  box(g,m.toe,w-.025,.103,.51,x,.055,-.025);
  box(g,m.paint,w-.007,.755,.565,x,.477,-.012,.006);
  const n=Math.ceil(w/.58),leaf=w/n;
  for(let i=0;i<n;i++)cabinetDoor(g,m,x-w/2+leaf*(i+.5),.469,.274,leaf-.008,.716);
  if(top)box(g,m.stone,w,.047,.643,x,.883,0,.009);
}
function tilework(g,m,left,right,top) {
  const span=right-left,rows=Math.round((top-.91)/.10);
  box(g,m.grout,span,top-.91,.012,(left+right)/2,(top+.91)/2,-.299);
  for(let row=0;row<rows;row++) {
    let col=0;
    for(let x=left-(row%2)*.103;x<right;x+=.206,col++) {
      const a=Math.max(left,x),b=Math.min(right,x+.206);
      if(b-a>.006)box(g,m.tile[(row*7+col*3+row*col)%m.tile.length],b-a-.004,.095,.014,(a+b)/2,.96+row*.10,-.29);
    }
  }
}
function range(g,m,x) {
  const front=.317;
  box(g,m.toe,.77,.10,.54,x,.05,0);
  box(g,m.cream,.78,.796,.61,x,.493,0,.024);
  box(g,m.iron,.73,.034,.56,x,.904,.014,.014);
  for(const side of [-1,1])for(const end of [-1,1]){
    const bx=x+side*.17,bz=end*.134;
    mesh(g,new THREE.CylinderGeometry(.082,.087,.014,24),m.iron,bx,.927,bz);
    for(const angle of [0,Math.PI/2])box(g,m.grate,.197,.014,.013,bx,.94,bz,.003).rotation.y=angle;
  }
  box(g,m.iron,.665,.424,.025,x,.482,front,.028);
  box(g,m.glass,.587,.342,.016,x,.482,front+.014,.025);
  box(g,m.brass,.64,.026,.047,x,.745,front+.012,.009);
  for(let i=0;i<5;i++)mesh(g,new THREE.CylinderGeometry(.025,.025,.024,18),m.brass,x+(i-2)*.125,.822,front).rotation.x=Math.PI/2;
  for(let i=0;i<4;i++)box(g,m.grate,.61,.009,.008,x,.18+i*.017,front);
  const kettle=group(g,'',x-.17,-.134);
  turned(kettle,m.blue,[[.001,0],[.079,0],[.099,.017],[.099,.05],[.078,.102],[.052,.111]],0,.947,0);
  turned(kettle,m.brass,[[.056,0],[.058,.006],[.039,.014],[.015,.017],[.012,.027],[.001,.029]],0,1.056,0);
  tube(kettle,m.grate,[[-.077,1.027,0],[-.075,1.106,0],[0,1.154,0],[.075,1.106,0],[.077,1.027,0]],.008);
  tube(kettle,m.blue,[[.059,.995,.025],[.099,1.012,.042],[.12,1.049,.05],[.143,1.06,.055]],.015);
}
function fireclayBowl(width) {

  const half=width/2;
  const rings=[
    [half-.016,.227,.668,.028], [half-.005,.238,.674,.034],
    [half,.242,.685,.036], [half,.242,.898,.036],
    [half-.003,.240,.907,.035], [half-.011,.232,.912,.033],
    [half-.022,.218,.912,.033], [half-.032,.207,.907,.032],
    [half-.036,.203,.898,.033], [half-.049,.190,.744,.038],
    [half-.056,.183,.729,.040], [half-.071,.168,.721,.042],
    [half-.087,.152,.718,.042]
  ];
  const positions=[],uv=[],indices=[],count=36;
  for(const [hw,hd,y,r] of rings) {
    for(let corner=0;corner<4;corner++) {
      const cx=(corner===0||corner===3?1:-1)*(hw-r);
      const cz=(corner<2?1:-1)*(hd-r);
      for(let i=0;i<=8;i++) {
        const a=(corner+i/8)*Math.PI/2;
        const px=cx+r*Math.cos(a),pz=.095+cz+r*Math.sin(a);
        positions.push(px,y,pz);uv.push(.5+px/width,.5+pz);
      }
    }
  }
  for(let row=1;row<rings.length;row++) for(let i=0;i<count;i++) {
    const a=(row-1)*count+i,b=(row-1)*count+(i+1)%count;
    indices.push(a,a+count,b,b,a+count,b+count);
  }
  const center=positions.length/3,last=center-count;
  positions.push(0,.711,.065);uv.push(.5,.565);
  for(let i=0;i<count;i++) indices.push(last+i,center,last+(i+1)%count);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}
function apronSink(g,m,x,w) {
  box(g,m.toe,w,.105,.51,x,.053,-.02);
  box(g,m.paint,w-.008,.52,.55,x,.36,-.015,.006);
  for(const s of [-1,1])cabinetDoor(g,m,x+s*w/4,.361,.274,w/2-.009,.51);
  const bowl=.67,side=(w-bowl)/2;
  box(g,m.paint,w-.008,.052,.563,x,.643,-.011,.003);
  for(const s of [-1,1]) {
    box(g,m.paint,side-.003,.201,.564,x+s*(bowl+side)/2,.763,-.010,.003);
    box(g,m.sage,side-.012,.188,.021,x+s*(bowl+side)/2,.762,.274,.003);
    box(g,m.stone,side,.047,.643,x+s*(bowl+side)/2,.883,0,.006);
  }
  box(g,m.stone,bowl,.047,.187,x,.883,-.228,.004);
  mesh(g,fireclayBowl(bowl),m.porcelain,x,0,0);
  mesh(g,new THREE.CylinderGeometry(.034,.032,.003,36),m.brass,x,.714,.065);
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4;
    mesh(g,new THREE.CircleGeometry(.0035,10),m.iron,x+.018*Math.cos(a),.7157,.065+.018*Math.sin(a)).rotation.x=-Math.PI/2;
  }
  tube(g,m.brass,[[x,.908,-.231],[x,1.02,-.231],[x,1.17,-.222],[x,1.245,-.135],[x,1.232,-.03],[x,1.182,.030],[x,1.145,.040]],.013);
  for(const s of [-1,1])mesh(g,new THREE.CylinderGeometry(.018,.026,.048,16),m.brass,x+s*.083,.931,-.23);
}

// ---- the things in the kitchen that can be picked up and used ----
const PEAR=[[-.050,.001],[-.049,.012],[-.045,.022],[-.036,.032],[-.022,.038],[-.007,.039],[.008,.035],[.021,.028],[.033,.021],[.043,.017],[.050,.012],[.053,.005],[.054,.001]];
const CUP=[[0,.031],[.055,.0345],[.108,.038]];
const radiusIn=table=>y=>{
  if(y<=table[0][0]||y>=table.at(-1)[0])return 0;
  const i=table.findIndex(p=>p[0]>y),[a,ra]=table[i-1],[b,rb]=table[i];
  return ra+(rb-ra)*(y-a)/(b-a);
};
function pearMesh(m,seed) {
  const curve=new THREE.SplineCurve(PEAR.map(([y,r])=>new THREE.Vector2(r,y)));
  const geo=new THREE.LatheGeometry(curve.getPoints(64).map(p=>new THREE.Vector2(Math.max(.0004,p.x),p.y)),72);
  const at=geo.attributes.position,whole=Float32Array.from(at.array),tint=new Float32Array(at.count*3);
  geo.setAttribute('color',new THREE.BufferAttribute(tint,3));
  const g=new THREE.Group(),skin=new THREE.Color(0xa3a34d),blush=new THREE.Color(0xb27a3f),flesh=new THREE.Color(0xf0e3bd),c=new THREE.Color();
  const speck=(a,b)=>{const s=Math.sin(a*127.1+b*311.7+seed*74.7)*43758.5453;return s-Math.floor(s);};
  const body=new THREE.Mesh(geo,m.pear);body.castShadow=body.receiveShadow=true;g.add(body);
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(.0014,.0021,.021,7),m.toe);stem.position.set(.001,.061,0);stem.rotation.z=-.22;stem.castShadow=true;g.add(stem);
  // each bite is a round scoop: the skin inside it is pushed in toward the core and shows the flesh
  function shape(bites) {
    for(let i=0;i<at.count;i++) {
      const x=whole[i*3],y=whole[i*3+1],z=whole[i*3+2],r=Math.hypot(x,z)||1e-6,dx=x/r,dz=z/r;let left=r;
      for(const b of bites) {
        const h2=b.r*b.r-(y-b.y)**2;if(h2<=0)continue;
        const along=dx*b.x+dz*b.z,off=b.x*b.x+b.z*b.z-along*along;if(off>=h2)continue;
        const near=along-Math.sqrt(h2-off);if(along+Math.sqrt(h2-off)>left)left=Math.min(left,near);
      }
      const core=Math.min(r,.0085+.0015*speck(i%73,1)),k=Math.max(core,left);
      at.setXYZ(i,dx*k,y,dz*k);
      if(k<r-.0002)c.copy(flesh).multiplyScalar(.94+.08*speck(i,3));
      else c.copy(skin).lerp(blush,Math.max(0,dx*.55+.1)*.6).multiplyScalar(speck(i,7)>.93?.80:.96+.06*speck(i,5));
      tint[i*3]=c.r;tint[i*3+1]=c.g;tint[i*3+2]=c.b;
    }
    at.needsUpdate=true;geo.attributes.color.needsUpdate=true;geo.computeVertexNormals();
  }
  shape([]);
  return {g,shape,radiusAt:radiusIn(PEAR)};
}
function usableThings(root,island,sink,m) {
  m.pear=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5});
  const things={pears:[],island,sink};
  const lying=[[-.043,-.026,.967,.16],[.043,-.022,.967,-.10],[.002,.072,.967,.95],[.001,-.018,1.032,.10]];
  lying.forEach(([x,z,y,turn],i)=>{
    const p=pearMesh(m,i+1);p.g.name='Pear';island.add(p.g);
    p.g.position.set(FRUIT.x+x,y,FRUIT.z+z);p.g.rotation.set(-Math.PI/2,turn,0,'YXZ');
    p.home={p:p.g.position.clone(),q:p.g.quaternion.clone()};things.pears.push(p);
  });
  const crock=group(island,'Compost crock',-.225,.115);
  turned(crock,m.porcelain,[[.001,.916],[.058,.916],[.066,.924],[.070,1.03],[.074,1.040],[.069,1.042],[.064,1.032],[.060,.930],[.001,.928]],0,0,0);
  turned(crock,m.blue,[[.0712,1.012],[.0722,1.018],[.0716,1.024]],0,0,0);batch(crock);things.crock=crock;
  const cup=new THREE.Group();cup.name='Drinking cup';cup.position.set(SINK_X+.405,.9068,.150);sink.add(cup);
  const wall=m.blue.clone();wall.side=THREE.DoubleSide;
  turned(cup,wall,[[.001,0],[.029,0],[.031,.003],[.0345,.055],[.038,.106],[.0372,.108],[.0355,.106],[.032,.055],[.0285,.008],[.001,.007]],0,0,0);
  cup.traverse(o=>{o.castShadow=o.receiveShadow=true;});
  const water=new THREE.MeshStandardMaterial({color:0xa9c9cc,roughness:.06,metalness:0,transparent:true,opacity:.72});
  const level=new THREE.Mesh(new THREE.CircleGeometry(1,36).rotateX(-Math.PI/2),water);level.visible=false;cup.add(level);
  things.cup={g:cup,level,radiusAt:radiusIn(CUP),height:.108,rim:.038,home:{p:cup.position.clone(),q:cup.quaternion.clone()}};
  const levers={};
  for(const [s,k] of [[-1,'cold'],[1,'hot']]){
    const l=group(sink,k+' tap');l.position.set(SINK_X+s*.083,.960,-.23);
    mesh(l,new THREE.CylinderGeometry(.015,.017,.012,16),m.brass,0,0,0);
    const arm=box(l,m.brass,.014,.011,.122,0,.004,.056,.005);arm.rotation.x=-.10;
    l.traverse(o=>{o.castShadow=true;});levers[k]=l;
  }
  // falling water: a thin rope of it, a little uneven, scaled to wherever it lands
  const rope=new THREE.CylinderGeometry(.0050,.0040,1,14,36,true).translate(0,-.5,0),rp=rope.attributes.position;
  for(let i=0;i<rp.count;i++){const y=rp.getY(i),k=1+.10*Math.sin(y*47)+.07*Math.sin(y*23+1);rp.setX(i,rp.getX(i)*k);rp.setZ(i,rp.getZ(i)*k);}
  rope.computeVertexNormals();
  const stream=new THREE.Mesh(rope,water.clone());stream.material.opacity=.62;stream.position.set(SINK_X,1.146,.040);stream.visible=false;sink.add(stream);
  const splash=new THREE.Mesh(new THREE.RingGeometry(.006,.020,28).rotateX(-Math.PI/2),water.clone());splash.material.opacity=.4;splash.position.set(SINK_X,.7195,.05);splash.visible=false;sink.add(splash);
  things.tap={levers,stream,splash,basinY:.717};
  return things;
}

const FRUIT={x:-.215,z:-.215},SINK_X=1.15;
export function buildCabinKitchen(cabin,roof,onWorktop) {
  const root=group(cabin,'Cabin kitchen');
  const m={paint:finish(0x516353),sage:finish(0x5c7060),toe:finish(0x333c31),cream:finish(0xe3d7b6,.42),
    iron:finish(0x32302b,.5,.34),grate:finish(0x514d42,.55,.44),glass:finish(0x263331,.19,.35),
    brass:finish(0xb69958,.38,.55),porcelain:finish(0xf0e9d7,.28),wood:finish(0xddae79,.52),
    stone:finish(0x686a65,.57),grout:finish(0xb8ac94),tile:[0xd7cdb2,0xe4d7b7,0xd4c9aa,0xe2d6bc].map(c=>finish(c,.41)),
    red:finish(0x9a5539),blue:finish(0x44605b,.34)};
  m.wood.map=texture('cabin-oak.webp');m.stone.map=texture('forest-gneiss.webp');
  const back=group(root,'Range and pantry',2.59,-12.47);

  box(back,m.toe,.73,.10,.55,-1.52,.05,0);
  box(back,m.cream,.75,1.79,.61,-1.52,.966,0,.042);
  for(const [y,h] of [[.64,1.10],[1.51,.61]]){
    box(back,m.cream,.741,h,.085,-1.52,y,.313,.037);
    box(back,m.brass,.022,.23,.034,-1.24,y+(y<1?.27:-.12),.374,.009);
  }
  base(back,m,-.786,.706);range(back,m,-.039);base(back,m,1.148,1.59);
  tilework(back,m,-1.135,1.94,1.71);

  const hood=new THREE.CylinderGeometry(.31,.64,.52,4);hood.rotateY(Math.PI/4);hood.scale(1,1,.66);
  mesh(back,hood,m.cream,-.039,1.996,-.052);
  box(back,m.wood,.96,.069,.64,-.039,1.718,-.026,.009);
  box(back,m.cream,.438,.37,.31,-.039,2.415,-.132,.008);
  box(back,m.wood,.98,.044,.235,1.04,1.60,-.161,.006);
  for(const [i,x] of [.69,.87,1.10,1.32].entries()){
    const h=.126+(i%3)*.035;
    turned(back,i===2?m.blue:m.porcelain,[[.048,0],[.065,.014],[.068,h-.023],[.05,h],[.048,h-.008]],x,1.623,-.14);
    turned(back,m.wood,[[.001,0],[.052,0],[.055,.009],[.046,.014],[.001,.014]],x,1.623+h,-.14);
  }
  batch(back);
  const east=group(root,'Sink run',4.23,-10.02,-Math.PI/2);
  base(east,m,-1.48,1.26);base(east,m,-.15,1.40);apronSink(east,m,1.15,1.20);base(east,m,1.99,.48);
  tilework(east,m,-2.72,2.23,1.41);
  box(east,m.paint,1.18,.65,.295,-1.19,1.86,-.15,.009);
  for(const x of [-1.48,-.90])cabinetDoor(east,m,x,1.86,.005,.577,.63);
  box(east,m.wood,1.20,.033,.308,-1.19,1.525,-.144,.006);
  batch(east);
  const island=group(root,'Butcher block island',2.43,-10.04);
  box(island,m.toe,.67,.105,1.18,0,.055,0);
  box(island,m.paint,.73,.76,1.27,0,.477,0,.008);
  for(const s of [-1,1]){
    const panel=group(island,'',s*.35,0,s*Math.PI/2);
    for(const x of [-.31,.31])cabinetDoor(panel,m,x,.475,.018,.603,.708);
  }
  for(const z of [-.636,.636]){
    for(const x of [-.321,.321])box(island,m.sage,.053,.706,.016,x,.478,z,.003);
    for(const y of [.151,.802])box(island,m.sage,.596,.054,.016,0,y,z,.003);
  }

  for(let i=0;i<7;i++){
    const stave=box(island,m.wood,.1199,.059,1.40,(i-3)*.12,.885,0,.003);
    const geo=stave.geometry,{position,normal,uv}=geo.attributes;
    for(let j=0;j<position.count;j++){
      if(Math.abs(normal.getY(j))>.85)uv.setXY(j,position.getZ(j)/1.5+.5,position.getX(j)*.74+(i+.5)/7);
    }
  }
  batch(island);
  const fruit = group(island,'Island fruit bowl');
  turned(fruit,m.red,[[.001,0],[.078,0],[.127,.026],[.170,.084],[.169,.091],[.163,.092],[.121,.037],[.072,.011],[.001,.011]],FRUIT.x,.916,FRUIT.z);
  batch(fruit);
  const things=usableThings(root,island,east,m);
  const pendant=group(roof,'Enamel island pendant',2.43,-10.04);
  mesh(pendant,new THREE.CylinderGeometry(.058,.061,.035,24),m.brass,0,2.58,0);
  mesh(pendant,new THREE.CylinderGeometry(.005,.005,.39,12),m.iron,0,2.38,0);
  const enamel=m.blue.clone();enamel.side=THREE.DoubleSide;
  turned(pendant,enamel,[[.225,0],[.233,.012],[.212,.026],[.118,.107],[.068,.146],[.027,.15]],0,2.02,0);
  const lamp=finish(0xffe3aa);lamp.emissive.setHex(0xf8c87a);lamp.emissiveIntensity=.72;
  mesh(pendant,new THREE.SphereGeometry(.046,18,12),lamp,0,2.04,0);
  batch(pendant);
  const glow=new THREE.PointLight(0xffdfae,4.6,6,2);glow.position.set(2.43,2.01,-10.04);root.add(glow);

  const worktop = { group: island, fruit, things, top: .885 + .059 / 2, hx: .42, hz: .70 };
  const { x, z } = island.position;
  worktop.bounds = [x-worktop.hx,x+worktop.hx,z-worktop.hz,z+worktop.hz,worktop.top];
  onWorktop?.(worktop);
  return [[.69,1.46,-12.78,-12.10,1.87],[1.46,4.54,-12.78,-12.14,.94],
    [3.90,4.54,-12.14,-7.78,.91],worktop.bounds];
}
