
const pt=(x,y,z)=>({x,y,z});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const limits={mcp:[-30,90],pip:[0,108],dip:[-8,80],spread:[-22,22],cup:[0,22],
  opposition:[0,68],abduction:[-20,43],flexion:[-16,40],thumbMcp:[-10,55],ip:[-15,80]};
const fingers=[
  ['little',-.031,.094,.155,.0083],['ring',-.010,.101,.173,.0092],
  ['middle',.011,.105,.180,.0097],['index',.031,.103,.171,.0093]
].map(([name,z,start,end,r])=>{
  const p=[pt(0,.026,z*.52),pt(.001,start,z)];
  for(const f of [.45,.75,1])p.push(pt(.001-.003*f*f,start+(end-start)*f,z*(1+.032*f)));
  return {name,p,r:[r,r*1.07,r*.97,r*.88,r*.79],keys:['cup','mcp','pip','dip']};
});
const thumb={name:'thumb',p:[pt(-.002,.030,.021),pt(-.007,.066,.048),pt(-.009,.093,.061),pt(-.012,.115,.070)],
  r:[.013,.012,.010,.0093],keys:['opposition','thumbMcp','ip']};
export const digits=[...fingers,thumb];
export {limits as handLimits};
for(const d of digits){
  const tip=d.p.at(-1),r=d.r.at(-1),knuckle=d.p.at(-3);
  d.pad={x:tip.x-.0016,y:tip.y-.003,z:tip.z,rx:r*.90,ry:r*1.38,rz:r*1.01};
  d.knuckle={x:knuckle.x+.00065,y:knuckle.y,z:knuckle.z,rx:d.r[2]*.96,ry:.012,rz:d.r[2]*.98};
}

const fingerAxis=pt(0,1,0);
const thumbVector=thumb.p.at(-1),thumbOrigin=thumb.p[0];
const thumbLength=Math.hypot(thumbVector.x-thumbOrigin.x,thumbVector.y-thumbOrigin.y,thumbVector.z-thumbOrigin.z);
const thumbAxis=pt((thumbVector.x-thumbOrigin.x)/thumbLength,(thumbVector.y-thumbOrigin.y)/thumbLength,(thumbVector.z-thumbOrigin.z)/thumbLength);

const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>pt(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const normalized=v=>{const n=Math.hypot(v.x,v.y,v.z);return pt(v.x/n,v.y/n,v.z/n);};
const end=thumb.p.at(-1),hinge=thumb.p.at(-2);
const lengthAxis=normalized(pt(end.x-hinge.x,end.y-hinge.y,end.z-hinge.z));
const widthAxis=normalized(cross(pt(.87,0,.49),lengthAxis)),nailNormal=cross(lengthAxis,widthAxis);
export const thumbnail={end,lengthAxis,widthAxis,normal:nailNormal,center:-.004,halfLength:.0075,halfWidth:.0061,power:2.65};
for(const d of digits){
  const axis=d===thumb?thumbAxis:fingerAxis,root=d.p[0];
  d.stations=d.p.map(p=>(p.x-root.x)*axis.x+(p.y-root.y)*axis.y+(p.z-root.z)*axis.z);
  d.bands=d.keys.map((_,i)=>Math.min(i===0?.020:.014,(d.stations[i+1]-d.stations[i])*.49,
    i===0?Infinity:(d.stations[i]-d.stations[i-1])*.49));
}

export const handSurfaces={
  palm:{texture:'fine palmar ridges and flexion creases',material:'palm_skin',temp:34.3,pitch:.54},
  pad:{texture:'curved fingerprint ridges',material:'finger_pad',temp:33.6,pitch:.48},
  finger:{texture:'fine skin folds',material:'hand_skin',temp:33.2,pitch:0},
  dorsal:{texture:'fine-grained skin over tendons',material:'hand_skin',temp:33.3,pitch:0},
  nail:{texture:'smooth nail plate',material:'fingernail',temp:32.6,pitch:0}
};
export function handRegion(u,t,w,d){
  if(!d)return u<0?'palm':'dorsal';
  if(d===thumb){
    const p=pt(u-end.x,t-end.y,w-end.z),s=dot(p,lengthAxis),v=dot(p,widthAxis),h=dot(p,nailNormal);
    const n=thumbnail;
    if(h>.002 && Math.abs((s-n.center)/n.halfLength)**n.power+Math.abs(v/n.halfWidth)**n.power<=1)return 'nail';
    return s>-.015 && h<0?'pad':'finger';
  }
  const tip=d.p.at(-1),r=d.r.at(-1),onTip=t>tip.y-r*1.55;
  if(onTip && u>tip.x+r*.32 && Math.abs(w-tip.z)<r*.70)return 'nail';
  if(onTip && u<tip.x)return 'pad';
  return 'finger';
}
export function digitSurface(x,y,z,capsule,ellipsoid,union){
  let nearest=1;
  for(const d of digits){
    if(d!==thumb && (y<.078 || Math.abs(z-d.p[1].z)>.031))continue;
    if(d===thumb && (z<.004 || y>.142))continue;

    const center=d.p[1].z, across=d===thumb?z:center+(z-center)/.91;
    let surface=1;
    for(let k=d===thumb?0:1;k<d.p.length-1;k++){
      surface=Math.min(surface,capsule(x,y,across,d.p[k],d.p[k+1],d.r[k],d.r[k+1]));
    }
    surface=union(surface,ellipsoid(x,y,across,d.pad),.0016);
    nearest=Math.min(nearest,union(surface,ellipsoid(x,y,across,d.knuckle),.0008));
  }
  return nearest;
}

export function buildNails(THREE,rig,pointOnHand,skinDistance,rigShader){
  const pos=[],col=[],bones=[],weights=[],neighbors=[],indices=[];
  function vertex(side,u,t,w,surface,tone){
    const q=pointOnHand(side,u,t,w);
    pos.push(q.x,q.y,q.z);col.push(...tone);
    const [a,b,weight,...blend]=rig.weights(side,...surface);
    bones.push(a,b);weights.push(weight);neighbors.push(...blend);
  }
  function thumbnailPlate(side){
    const n=thumbnail,start=pos.length/3,sectors=64,rings=16;
    function sample(s,v,rho){
      const p=pt(end.x+s*lengthAxis.x+v*widthAxis.x,end.y+s*lengthAxis.y+v*widthAxis.y,end.z+s*lengthAxis.z+v*widthAxis.z);
      let lo=0,hi=.018;
      for(let i=0;i<16;i++){
        const h=(lo+hi)*.5;
        if(skinDistance(p.x+h*nailNormal.x,p.y+h*nailNormal.y,p.z+h*nailNormal.z)<0)lo=h;else hi=h;
      }
      const surface=[p.x+hi*nailNormal.x,p.y+hi*nailNormal.y,p.z+hi*nailNormal.z];
      const crown=.00014+.00022*(1-rho*rho);
      const edge=smooth(.00225,.00315,s+.0018*(v/n.halfWidth)**2);
      const moon=.12*(1-smooth(-.0103,-.0087,s+.0018*(v/n.halfWidth)**2));
      vertex(side,surface[0]+crown*nailNormal.x,surface[1]+crown*nailNormal.y,surface[2]+crown*nailNormal.z,
        surface,[.60+.14*edge+.06*moon,.35+.21*edge+.19*moon,.295+.16*edge+.18*moon]);
    }
    const face=(a,b,c)=>side==='L'?indices.push(a,c,b):indices.push(a,b,c);
    sample(n.center,0,0);
    for(let ring=1;ring<=rings;ring++){
      const rho=ring/rings,base=start+1+(ring-1)*sectors;
      for(let j=0;j<sectors;j++){
        const angle=2*Math.PI*j/sectors,cs=Math.cos(angle),sn=Math.sin(angle);
        sample(n.center+rho*n.halfLength*Math.sign(cs)*Math.abs(cs)**(2/n.power),
          rho*n.halfWidth*Math.sign(sn)*Math.abs(sn)**(2/n.power),rho);
        const a=base+j,b=base+(j+1)%sectors;
        if(ring===1)face(start,a,b);
        else {face(a-sectors,a,b);face(a-sectors,b,b-sectors);}
      }
    }
  }
  for(const side of ['L','R'])for(const d of digits){
    if(d===thumb){thumbnailPlate(side);continue;}
    const tip=d.p.at(-1),r=d.r.at(-1),start=pos.length/3,rows=12,cols=10;
    for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
      const t=i/rows,w=j/cols*2-1;
      const along=tip.y+r*(-1.55+2.12*t+.19*w*w*(1-2*t));
      const across=tip.z+w*r*(.60+.13*Math.sin(t*Math.PI));
      let lo=tip.x,hi=lo+2*r;
      for(let k=0;k<13;k++){
        const mid=(lo+hi)/2;
        if(skinDistance(mid,along,across)<0)lo=mid;else hi=mid;
      }
      const free=smooth(.80,.98,t),moon=.22*(1-smooth(.08,.28,t+w*w*.12));
      vertex(side,hi+.00020+.00030*(1-w*w)*Math.sin(Math.PI*t),along,across,[hi,along,across],
        [.64+.17*free+.10*moon,.385+.29*free+.22*moon,.32+.23*free+.19*moon]);
      if(i&&j){
        const k=start+i*(cols+1)+j;
        if(side==='R')indices.push(k-cols-2,k,k-cols-1,k-cols-2,k-1,k);
        else indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals();
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('aBone',new THREE.Float32BufferAttribute(bones,2));g.setAttribute('aBoneW',new THREE.Float32BufferAttribute(weights,1));
  g.setAttribute('aHandBlend',new THREE.Float32BufferAttribute(neighbors,4));
  g.setAttribute('aTemp',new THREE.Float32BufferAttribute(weights.map(()=>handSurfaces.nail.temp),1));
  const mat=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.41,clearcoat:.19,clearcoatRoughness:.38,side:THREE.DoubleSide});
  mat.onBeforeCompile=rigShader;
  const nails=new THREE.Mesh(g,mat);nails.name='Fingernails';nails.frustumCulled=false;return nails;
}

export function createHands(THREE,{WR,aD,aN,bone,byName,BONES}) {
  const hands={},segments=[],start=BONES.length;
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z), rotation=new THREE.Quaternion();
  for(const [side,s] of [['L',1],['R',-1]]){
    const world=p=>vec(s*(WR.x+aN[0]*p.x+aD[0]*p.y),WR.y+aN[1]*p.x+aD[1]*p.y,WR.z+p.z);
    const wrist=byName['wr'+side],chains={};
    for(const d of digits){
      let parent=wrist;
      chains[d.name]=d.keys.map((key,i)=>{
        const a=world(d.p[i]),b=world(d.p[i+1]),joint=bone(d.name+'_'+key+side,a,parent);
        const seg={joint,id:BONES.length-1,parentId:BONES.indexOf(parent),a,b,ra:d.r[i],rb:d.r[i+1],key,side,name:d.name};
        parent=joint;segments.push(seg);return seg;
      });
    }
    hands[side]={chains,settings:{},bend:vec(0,0,-s),spread:vec(-aN[0],-s*aN[1],0),roll:vec(aD[0],s*aD[1],0)};
  }
  // rest: how far each hand has eased into its own relaxed shape (0 to 1); exact leaves it out
  const rest={L:0,R:0};let restShape=null,step=0;
  // fingers take a moment to close or open, the little finger longest
  const SPEED={index:17,middle:15.5,ring:13.5,little:12,thumb:15},shown={L:{},R:{}};
  function ease(dt,shape,on){restShape=shape;step=dt;for(const t of ['L','R']){const to=on(t)&&!Object.keys(hands[t].settings).length?1:0;rest[t]+=(to-rest[t])*(dt===Infinity?1:1-Math.exp(-Math.min(.1,dt)*6));}}
  // loose: for each side the few degrees a hand with nothing to do adds of its own (human-life.js)
  function update(curl,exact=false,loose=null) {
    for(const [side,h] of Object.entries(hands)){
      const legacy=side==='L'?curl.x:curl.y;
      for(const d of digits){
        const own=h.settings[d.name]||{},chain=h.chains[d.name],r=exact||!restShape?0:rest[side],easy=restShape?.[d.name]||{};
        const cmd=r>.001?{...own}:own;
        if(r>.001)for(const k in easy)cmd[k]=(own[k]??0)+(easy[k]-(own[k]??0))*r;
        for(const seg of chain){
          const q=seg.joint.quaternion;
          const add=(axis,deg)=>q.multiply(rotation.setFromAxisAngle(axis,deg*Math.PI/180));
          let angle=cmd[seg.key]??(d!==thumb && seg.key!=='cup'?clamp(legacy*180/Math.PI,...limits[seg.key]):0);
          if(!exact&&step>0){
            const k=d.name+seg.key,live=loose?.(side),was=shown[side][k];
            if(live&&r>.001&&seg.key!=='cup')angle+=(live.curl[d.name]||0)*live.loose*r*(d===thumb?.35:seg.key==='mcp'?.8:seg.key==='pip'?1:.6);
            angle=shown[side][k]=was===undefined||step===Infinity?angle:was+(angle-was)*(1-Math.exp(-Math.min(.1,step)*SPEED[d.name]));
          }
          q.identity();
          if(d===thumb){
            if(seg.key==='opposition'){
              add(h.roll,angle);add(h.bend,cmd.abduction||0);add(h.spread,-(cmd.flexion||0));
            }else add(h.spread,-angle);
          }else{
            if(seg.key==='mcp')add(h.spread,(cmd.spread||0)*(1-.70*smooth(15,85,angle)));
            if(seg.key==='cup'){add(h.roll,-angle*.5);add(h.bend,angle);}
            else add(h.bend,angle);
          }
        }
      }
    }
  }
  function set(side,command){
    const h=hands[side];if(!h)throw new Error('Choose hand L or R');
    if(command===null){h.settings={};return;}
    const next={...h.settings};
    for(const [name,values] of Object.entries(command)){
      const d=digits.find(d=>d.name===name);if(!d)throw new Error('Unknown digit '+name);
      const allowed=d===thumb?[...d.keys,'abduction','flexion']:[...d.keys,'spread'];
      next[name]={...next[name]};
      for(const [key,v] of Object.entries(values)){
        if(!allowed.includes(key)||!Number.isFinite(v))throw new Error('Invalid angle '+name+'.'+key);
        const range=key==='cup'?[-4,{index:3,middle:4,ring:12,little:22}[name]]:limits[key];
        next[name][key]=clamp(v,...range);
      }
    }
    h.settings=next;
  }

  function weights(side,u,t,w){
    const h=hands[side],wrist=h.chains.index[0].parentId;
    if(t<.018)return [wrist,wrist-1,smooth(-.027,.018,t),0,wrist,wrist,1];
    function pair(d){
      const chain=h.chains[d.name], axis=d===thumb?thumbAxis:fingerAxis;
      const along=(u-d.p[0].x)*axis.x+(t-d.p[0].y)*axis.y+(w-d.p[0].z)*axis.z;
      for(let i=0;i<chain.length;i++){
        const center=d.stations[i],width=d.bands[i];
        if(along<center+width)return [chain[i].id,chain[i].parentId,smooth(center-width,center+width,along)];
      }
      const last=chain.at(-1).id;return [last,last,1];
    }
    let a,b,f;
    if(w>=fingers[3].p[1].z){
      a=fingers[3];b=thumb;
      const freed=smooth(.066,.104,t);
      const edge=.043+.005*freed,band=.012+.001*freed;
      const radial=w-.36*u*smooth(.031,.044,w);
      f=smooth(edge-band,edge+band,radial);

      f+=(smooth(.046,.053,w)-f)*smooth(.094,.119,t);
    }else{
      const i=w<fingers[1].p[1].z?0:w<fingers[2].p[1].z?1:2;
      a=fingers[i];b=fingers[i+1];
      const left=a.p[1].z,right=b.p[1].z,mid=(left+right)/2;
      const band=(right-left)*.5*(1-.95*smooth(.107,.132,t));
      f=smooth(mid-band,mid+band,w);
    }
    if(f>=1)return [...pair(b),0,wrist,wrist,1];
    return [...pair(a),f,...pair(b)];
  }
  function preset(side,name){
    if(name==='scene'){set(side,null);return;}
    const cmd={};
    for(const [i,d] of fingers.entries()){
      const angles=name==='fist'?[73+i,95,63]:name==='hook'?[0,90,65]:name==='tabletop'?[85,0,0]:name==='relaxed'?[18-i*3,23-i*4,12-i*2]:[0,0,0];
      if(name==='pinch'||name==='opposition')angles.splice(0,3,21,28,16);
      cmd[d.name]={mcp:angles[0],pip:angles[1],dip:angles[2],spread:name==='spread'?(i-1.75)*11:0,cup:name==='fist'?(3-i)*3:0};
    }
    cmd.thumb={opposition:name==='fist'?49:name==='open'?0:10,abduction:name==='spread'?32:0,
      flexion:name==='fist'?23:0,thumbMcp:name==='fist'?23:0,ip:name==='fist'?20:0};

    if(name==='pinch'){
      Object.assign(cmd.index,{mcp:35,pip:56,dip:38,spread:-20});
      cmd.thumb={opposition:41,abduction:13,flexion:-6,thumbMcp:8,ip:9};
    }
    if(name==='opposition'){
      Object.assign(cmd.little,{mcp:66,pip:89,dip:63,spread:2});
      cmd.thumb={opposition:18,abduction:18,flexion:33,thumbMcp:48,ip:43};
    }
    set(side,cmd);
  }
  return {hands,segments,start,set,update,ease,weights,preset};
}

export function attachHandControls(api){
  const panel=document.getElementById('handEditor');
  if(!panel)return;
  const {hands:rig}=api;
  function select(title,opts){
    const row=document.createElement('label'),input=document.createElement('select');
    row.append(title,input);panel.append(row);
    for(const [value,label] of opts)input.add(new Option(label,value));
    return input;
  }
  const side=select('Hand',[['L','Left'],['R','Right']]);
  const poses=select('Shape',['scene','open','relaxed','spread','tabletop','hook','fist','pinch','opposition','custom'].map(k=>[k,k==='scene'?'Follow scene':k]));
  const digit=select('Adjust',['index','middle','ring','little','thumb','wrist'].map(k=>[k,k]));
  const controls=document.createElement('div'),focus=document.createElement('button');
  focus.textContent='VIEW HAND';panel.append(controls,focus);
  const selection={L:'scene',R:'scene'};
  function refresh(){
    poses.value=selection[side.value];controls.replaceChildren();
    const wrist=digit.value==='wrist',thumb=digit.value==='thumb';
    const axes={bend:['wr',0],deviation:['wr',2],rotation:['el',1]};
    const names=thumb?{opposition:'Opposition',abduction:'Abduction',flexion:'Base flexion',thumbMcp:'Knuckle',ip:'Tip'}:
      wrist?{bend:'Wrist bend',deviation:'Side bend',rotation:'Forearm rotation'}:
      {mcp:'Knuckle',pip:'Middle joint',dip:'Tip',spread:'Spread',cup:'Palm cup'};
    for(const [key,title] of Object.entries(names)){
      const row=document.createElement('label'),slider=document.createElement('input'),value=document.createElement('output');
      const [part,axis]=axes[key]||[],joint=part+side.value;
      slider.type='range';[slider.min,slider.max]=wrist?api.LIMITS[part][axis]:
        key==='cup'?[-4,{index:3,middle:4,ring:12,little:22}[digit.value]]:limits[key];
      slider.value=wrist?api.want[joint][axis]:rig.hands[side.value].settings[digit.value]?.[key]??0;
      value.textContent=slider.value+'°';
      slider.oninput=()=>{
        if(wrist){
          const angles=api.want[joint].slice();angles[axis]=Number(slider.value);api.set(joint,angles);
        }else{
          rig.set(side.value,{[digit.value]:{[key]:Number(slider.value)}});
          selection[side.value]=poses.value='custom';
        }
        value.textContent=slider.value+'°';
      };
      row.append(title,slider,value);controls.append(row);
    }
  }
  side.onchange=digit.onchange=refresh;
  poses.onchange=()=>{
    selection[side.value]=poses.value;
    if(poses.value!=='custom')rig.preset(side.value,poses.value);
    refresh();
  };
  focus.onclick=()=>{
    const seg=rig.hands[side.value].chains.middle[0],q=seg.joint.quaternion.clone();
    const center=seg.a.clone().lerp(seg.b,.85).sub(seg.a);
    seg.joint.localToWorld(center);seg.joint.getWorldQuaternion(q);
    const away=seg.b.clone().sub(seg.a).normalize(),s=side.value==='L'?1:-1;
    away.set(-away.y*s,away.x*s,.48).applyQuaternion(q).normalize();
    api.lookFrom(center.clone().addScaledVector(away,.37).toArray(),center.toArray());
  };
  refresh();
}
