
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const join=(a,b,k)=>Math.min(a,b)-Math.max(0,k-Math.abs(a-b))**2/(4*k);
function oval(x,y,z,rx,ry,rz){
  const a=x/rx,b=y/ry,c=z/rz,l=Math.hypot(a,b,c);
  return l<1e-8?-Math.min(rx,ry,rz):l*(l-1)/Math.hypot(a/rx,b/ry,c/rz);
}
export const toes=[
  
  [-.032,-.034,.121,.173,.0126,.0120],
  [-.010,-.009,.125,.171,.0093,.0091],
  [ .009, .011,.124,.163,.0086,.0086],
  [ .026, .030,.118,.150,.0077,.0080],
  [ .040, .046,.106,.136,.0071,.0073]
].map(([x0,x1,z0,z1,r,h],i)=>({x0,x1,z0,z1,r,h,segments:i===0?2:3}));

export function toeCenter(d,t){
  return {x:d.x0+(d.x1-d.x0)*t,y:.022+(.004+d.h-.022)*t+.0025*Math.sin(Math.PI*t),z:d.z0+(d.z1-d.z0)*t};
}
export function footSkin(x,y,z){
  
  const far=Math.max(Math.abs(x)-.07,y-.115,-y-.012,z-.197,-.076-z);
  if(far>.025)return far;
  const arch=.014*(1-smooth(-.031,.020,x))*Math.exp(-(((z-.041)/.037)**2));
  let d=oval(x,y-.040,z+.026,.034,.042,.041);
  d=join(d,oval(x+.002,y-.055,z+.001,.027,.048,.032),.012);
  
  d=join(d,oval(x-.005,y-arch-.033+.20*(z-.045),z-.042,.034,.033,.074),.015);
  d=join(d,oval(x-.008,y-.025-.4*arch,z-.089,.043,.023,.057),.013);
  d=join(d,oval(x-.004,y-.022,z-.117+.20*x,.048,.020,.030),.009);
  
  const medialAxis=-.023-.15*(z-.081);
  d=join(d,oval(x-medialAxis,y-.022,z-.107,.017,.019,.041),.009);
  
  d=join(d,oval(x+.026,y-.077,z-.002,.010,.014,.012),.006);
  d=join(d,oval(x-.025,y-.066,z+.008,.011,.015,.014),.006);
  if(z>.080){
    let digit=1;
    for(const toe of toes){
      if(Math.abs(x-toe.x1)>toe.r+.016)continue;
      const t=Math.min(1,Math.max(0,(z-toe.z0)/(toe.z1-toe.z0)));
      const c=toeCenter(toe,t),width=toe.r*(1+.12*(1-t)-.075*Math.sin(t*Math.PI)**2);
      const g=oval(x-c.x,y-c.y,z-c.z,width,toe.h*(1+.08*(1-t)),toe.r*.93);
      digit=Math.min(digit,g);
    }
    d=join(d,digit,.006);
  }
  return -join(-d,y-.003,.003);
}

export function toenails(THREE,ankle,sides,rigShader,temp){
  const pos=[],col=[],ids=[],indices=[];
  const sectors=40,rings=9;
  for(const [side,m] of [['L',1],['R',-1]])for(const [i,toe] of toes.entries()){
    const distal=sides[side].rays[i].ids.at(-1);
    const start=pos.length/3,dx=toe.x1-toe.x0,dz=toe.z1-toe.z0,len=Math.hypot(dx,dz);
    const tx=dx/len,tz=dz/len;
    function point(t,v,rho){
      const x=toe.x1+tx*t+tz*v,z=toe.z1+tz*t-tx*v;
      let low=.004+toe.h,high=low+.022;
      for(let i=0;i<15;i++){
        const y=(low+high)*.5;
        if(footSkin(x,y,z)<0)low=y;else high=y;
      }
      pos.push(m*(ankle.x+x),high+.00018+.00018*(1-rho*rho),ankle.z+z);
      const edge=smooth(.17,.33,t/toe.r+.14*(v/toe.r)**2);
      col.push(.57+.13*edge,.33+.20*edge,.28+.16*edge);
      ids.push(distal,distal);
    }
    point(-.21*toe.r,0,0);
    const face=(a,b,c)=>m===1?indices.push(a,b,c):indices.push(a,c,b);
    for(let ring=1;ring<=rings;ring++){
      const rho=ring/rings,base=start+1+(ring-1)*sectors;
      for(let j=0;j<sectors;j++){
        const theta=2*Math.PI*j/sectors,c=Math.cos(theta),s=Math.sin(theta);
        point(toe.r*(-.21+.64*rho*Math.sign(c)*Math.abs(c)**.78),toe.r*.69*rho*Math.sign(s)*Math.abs(s)**.78,rho);
        const a=base+j,b=base+(j+1)%sectors;
        if(ring===1)face(start,a,b);
        else{face(a-sectors,a,b);face(a-sectors,b,b-sectors);}
      }
    }
  }
  const g=new THREE.BufferGeometry(),count=pos.length/3;
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals();
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('aBone',new THREE.Float32BufferAttribute(ids,2));
  g.setAttribute('aBoneW',new THREE.BufferAttribute(new Float32Array(count).fill(1),1));
  g.setAttribute('aTemp',new THREE.BufferAttribute(new Float32Array(count).fill(temp),1));
  const material=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.48,clearcoat:.10,clearcoatRoughness:.42});
  material.onBeforeCompile=rigShader;
  const result=new THREE.Mesh(g,material);result.name='Toenails';result.frustumCulled=false;
  return result;
}

export function createFeet(THREE,{AN,bone,byName,BONES}){
  const start=BONES.length, sides={};
  const clamp=THREE.MathUtils.clamp, rad=THREE.MathUtils.degToRad;
  for(const [side,sign] of [['L',1],['R',-1]]){
    const world=(x,y,z)=>new THREE.Vector3(sign*(AN.x+x),y,AN.z+z);
    const make=(name,at,parent)=>bone(name+side,at,parent);
    const blocks=[];
    function tarsal(name,parent,pivot,center,radii){
      const joint=make(name,world(...pivot),parent);
      blocks.push({joint,center:world(...center),radii});
      return joint;
    }
    const ankle=byName['an'+side];
    const talus=tarsal('talus',ankle,[0,AN.y,0],[0,.064,.002],[.019,.016,.022]);
    const heel=tarsal('calcaneus',talus,[0,.050,-.009],[.002,.033,-.029],[.021,.023,.033]);
    const nav=tarsal('navicular',talus,[-.007,.050,.018],[-.009,.050,.028],[.019,.013,.012]);
    const cub=tarsal('cuboid',heel,[.017,.030,.005],[.018,.030,.025],[.012,.013,.020]);
    const wedges=['medial','intermediate','lateral'].map((name,i)=>{
      const x=-.021+i*.013;
      return tarsal(name+'Cuneiform',nav,[x,.043,.038],[x,.042,.048],[.007,.010,.012]);
    });
    const anchors={};
    function anchor(name,joint,point){anchors[name]={joint,local:point.clone().sub(joint.userData.at)};}
    anchor('heel',heel,world(0,.003,-.034));
    const rays=toes.map((toe,i)=>{
      const stations=toe.segments===2?[0,.57,1]:[0,.48,.76,1];
      const points=stations.map(t=>{const p=toeCenter(toe,t);return world(p.x,p.y,p.z);});
      const met=make('metatarsal'+(i+1),world(toe.x0*.72,i<3?.039:.029,i<3?.055:.043),wedges[i]??cub);
      const links=[met];
      const names=toe.segments===2?['Proximal','Distal']:['Proximal','Middle','Distal'];
      for(const [j,name] of names.entries())links.push(make('toe'+(i+1)+name,points[j],links.at(-1)));
      anchor('ball'+(i+1),met,world(toe.x0,.003,toe.z0));
      anchor('toe'+(i+1),links.at(-1),world(toe.x1,.004,toe.z1));
      return {links,ids:links.map(b=>BONES.indexOf(b)),points,stations,lift:0,curl:0};
    });
    sides[side]={sign,heel,talus,nav,cub,blocks,rays,anchors,roll:0,arch:0};
  }

  function set(side,{roll,arch,toe='all',lift,curl}={}){
    const f=sides[side];
    if(!f || (toe!=='all' && !(Number.isInteger(toe)&&toe>=1&&toe<=5)))throw new RangeError('Use L or R and a toe from 1 to 5, or all.');
    for(const value of [roll,arch,lift,curl])if(value!==undefined && !Number.isFinite(value))throw new TypeError('Foot angles must be finite degrees.');
    if(roll!==undefined)f.roll=clamp(roll,-12,16);
    if(arch!==undefined)f.arch=clamp(arch,-8,10);
    f.heel.rotation.z=-f.sign*rad(f.roll);
    f.nav.rotation.set(rad(f.arch),0,f.heel.rotation.z);
    f.cub.rotation.x=rad(f.arch);
    for(const [i,ray] of f.rays.entries()){
      if(toe!=='all' && toe!==i+1)continue;
      if(lift!==undefined)ray.lift=clamp(lift,-20,i===0?65:55);
      if(curl!==undefined)ray.curl=clamp(curl,0,55);
      ray.links[1].rotation.x=-rad(ray.lift);
      for(const link of ray.links.slice(2))link.rotation.x=rad(ray.curl)/(ray.links.length-2);
    }
  }
  function read(side){
    const f=sides[side];
    return {roll:f.roll,arch:f.arch,toes:f.rays.map(({lift,curl})=>({lift,curl})),
      pads:Object.fromEntries(Object.entries(f.anchors).map(([name,{joint,local}])=>[name,joint.localToWorld(local.clone()).toArray()]))};
  }

  
  function weights(side,x,y,z){
    const f=sides[side],heel=BONES.indexOf(f.heel),ankle=BONES.indexOf(f.talus);
    if(z<.012 && y>.046)return [ankle,heel,smooth(.046,.079,y),0,0,0,0];
    const digitX=toes.map(d=>d.x0+(d.x1-d.x0)*clamp((z-d.z0)/(d.z1-d.z0),0,1));
    const right=digitX.findIndex(v=>v>x),i=right<0?4:Math.max(0,right-1),j=Math.min(i+1,4);
    function along(k){
      const ray=f.rays[k],d=toes[k],ids=ray.ids;
      const mid=BONES.indexOf(k<3?f.nav:f.cub);
      if(z<.036)return [mid,heel,smooth(.004,.036,z)];
      if(z<.074)return [ids[0],mid,smooth(.036,.074,z)];
      for(let n=0;n<ids.length-1;n++){
        const pivot=d.z0+ray.stations[n]*(d.z1-d.z0),span=n===0?.009:.0035;
        if(z<pivot+span)return [ids[n+1],ids[n],smooth(pivot-span,pivot+span,z)];
      }
      return [ids.at(-1),ids.at(-1),1];
    }
    const left=along(i),other=along(j);
    const split=(digitX[i]+digitX[j])/2+(toes[i].r-toes[j].r)/2;
    const width=.0008+.005*(1-smooth(.109,.148,z));
    return [...left,i===j?0:smooth(split-width,split+width,x),...other];
  }
  return {start,sides,set,read,weights,reset(side){set(side,{roll:0,arch:0,lift:0,curl:0});}};
}
export function attachFootControls(rig){
  const editor=document.getElementById('footEditor');
  if(!editor)return;
  const side=editor.querySelector('[name=side]'),toe=editor.querySelector('[name=toe]');
  const sliders=[...editor.querySelectorAll('input')];
  function refresh(){
    const state=rig.sides[side.value],ray=state.rays[(Number(toe.value)||1)-1];
    for(const slider of sliders){
      const key=slider.name,isToe=key==='lift'||key==='curl';
      const value=isToe?ray[key]:state[key];
      const mixed=isToe && toe.value==='all' && state.rays.some(other=>other[key]!==value);
      if(key==='lift')slider.max=toe.value==='1'?65:55;
      slider.value=value;
      slider.nextElementSibling.value=mixed?'Mixed':value+'°';
    }
  }
  editor.addEventListener('input',event=>{
    const input=event.target;
    if(sliders.includes(input))rig.set(side.value,{toe:toe.value==='all'?'all':Number(toe.value),[input.name]:Number(input.value)});
    refresh();
  });
  editor.querySelector('button').onclick=()=>{rig.reset(side.value);refresh();};
  editor.addEventListener('toggle',refresh);
}
