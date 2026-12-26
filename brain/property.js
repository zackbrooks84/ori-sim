// Forest-local metres. Flood from the footpath so every destination has a return route.
export const sector=p=>'grounds '+Math.round(p.x/6)+' '+Math.round(p.z/6);
export function propertyMap(home,discs,boxes,radius=52){
  const n=radius*4+1, size=n*n, blocked=new Uint8Array(size);
  const id=(x,z)=>Math.round((z+radius)*2)*n+Math.round((x+radius)*2);
  const point=i=>({x:i%n/2-radius,z:Math.floor(i/n)/2-radius});
  for(let i=0;i<size;i++){
    const p=point(i);
    if(Math.hypot(p.x,p.z)>=radius)blocked[i]=1;
  }
  function paint(x,z,r,inside){
    for(let a=Math.max(-radius,Math.floor((x-r)*2)/2);a<=Math.min(radius,x+r);a+=.5)
      for(let b=Math.max(-radius,Math.floor((z-r)*2)/2);b<=Math.min(radius,z+r);b+=.5)
        if(inside(a-x,b-z))blocked[id(a,b)]=1;
  }
  for(const {x,z,r} of discs){
    const pad=r+.7;
    paint(x,z,pad,(a,b)=>a*a+b*b<pad*pad);
  }
  for(const {x,z,w,d,yaw=0} of boxes){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    paint(x,z,Math.hypot(w,d)/2+1,(a,b)=>Math.abs(a*c-b*s)<w/2+.7&&Math.abs(a*s+b*c)<d/2+.7);
  }
  function clear(a,b){
    // Traverse every crossed cell. Sampling can miss a corner when a leg is split.
    if([a.x,a.z,b.x,b.z].some(v=>Math.abs(v)>=radius))return false;
    let x=a.x*2,z=a.z*2,u=Math.round(x),v=Math.round(z);
    const dx=b.x*2-x,dz=b.z*2-z,sx=Math.sign(dx),sz=Math.sign(dz);
    const hit=(i,j)=>blocked[id(i/2,j/2)];
    if(hit(u,v))return false;
    while(u!==Math.round(b.x*2)||v!==Math.round(b.z*2)){
      const tx=u===Math.round(b.x*2)?Infinity:(u+sx*.5-x)/dx;
      const tz=v===Math.round(b.z*2)?Infinity:(v+sz*.5-z)/dz;
      if(Math.abs(tx-tz)<1e-9&&(hit(u+sx,v)||hit(u,v+sz)))return false;
      if(tx<=tz)u+=sx;
      if(tz<=tx)v+=sz;
      if(hit(u,v))return false;
    }
    return true;
  }
  function flood(start){
    const prev=new Int32Array(size).fill(-1),q=[start];prev[start]=start;
    for(let j=0;j<q.length;j++){
      const i=q[j];
      for(const k of [i+1,i-1,i+n,i-n])if(!blocked[k]&&prev[k]===-1){prev[k]=i;q.push(k);}
    }
    return {prev,q};
  }
  const root=id(home.x,home.z);
  if(blocked[root])throw Error('Clearing path obstructed');
  const reachable=flood(root).q;
  function nearest(p){
    let best=-1,d=Infinity;
    for(const i of reachable){
      const q=point(i),l=(q.x-p.x)**2+(q.z-p.z)**2;
      if(l<d){best=i;d=l;}
    }
    return best;
  }
  function route(from,to){
    const start=nearest(from),end=nearest(to),{prev}=flood(start);
    const path=[];
    for(let i=end;i!==start;i=prev[i])path.push(point(i));
    path.push(point(start));path.reverse();
    if(clear(point(end),to))path.push(to);
    const out=[];let p=from;
    for(let i=0;i<path.length;){
      let j=path.length-1;
      while(j>i&&!clear(p,path[j]))j--;
      const q=path[j],d=Math.hypot(q.x-p.x,q.z-p.z);
      if(!clear(p,q)&&d>1.4)throw Error('Outside the connected walking area');
      const count=Math.ceil(d/9);
      for(let k=1;k<=count;k++)out.push({x:p.x+(q.x-p.x)*k/count,z:p.z+(q.z-p.z)*k/count});
      p=q;i=j+1;
    }
    return out;
  }
  function choose(from,visits,now,random=Math.random){
    let best,score=-Infinity;
    // Mix local walks with excursions that can reach the outer trees from home.
    const distance=random()<.52 ? 6+random()*14 : 22+random()*24;
    for(let j=0;j<320;j++){
      const p=point(reachable[Math.floor(random()*reachable.length)]);
      const d=Math.hypot(p.x-from.x,p.z-from.z);
      if(d<4||d>49)continue;
      const last=visits[sector(p)]?.last;
      const fresh=last==null?1:Math.min(1,(now-last)/600);
      const value=3*fresh-Math.abs(d-distance)/5+random();
      if(value>score){best=p;score=value;}
    }
    return best||home;
  }
  return {route,choose,clear};
}
