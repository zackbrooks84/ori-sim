// How the companions walk.
//
// A step goes the way a person's does. The heel lands first, the foot rolls down flat, the body passes over it, the heel comes up
// and the foot pushes off from the ball while the other heel is already down; only then does it swing. For a fifth of every step
// both feet are on the ground. The stride follows the speed (people take longer steps and quicker ones as they speed up), the hips
// drop a little on the side that swings and turn with the leg, the chest and arms turn against them, and the elbow bends as its arm
// comes forward.
//
// A foot that is down stays where it is in the room, whatever the body above it does: `root` is what the body stands on, and turning
// it turns the hips over a planted foot. To set off in another direction they first step round on the spot (`turn`).
//
// shoe: with shoes on, how thick the sole is (lift) and where it meets the floor as the foot tips back (heel) and rolls off (ball), from the ankle
export function createWalk(T,{HP,KN,AN,HIP,feet,now,want,armOut=2.5,shoe=null,root=null,female=false}){
  const pi=Math.PI,deg=180/pi,rad=pi/180;
  const clamp=T.MathUtils.clamp,mix=(a,b,k)=>a+(b-a)*k;
  const smooth=t=>t*t*(3-2*t),ramp=(a,b,t)=>smooth(clamp((t-a)/(b-a),0,1)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const state={active:false,engaged:false,distance:0,side:null,support:null,steps:0,pivoting:false};
  const offset=new T.Vector3(),pelvisQ=new T.Quaternion(),legQ=new T.Quaternion(),q=new T.Quaternion(),v=new T.Vector3();
  const e=new T.Euler(0,0,0,'YXZ'),X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Zaxis=new T.Vector3(0,0,1);
  const femur=Math.hypot(KN.y-HP.y,KN.z-HP.z),tibia=Math.hypot(AN.y-KN.y,AN.z-KN.z),leg=femur+tibia;
  const bindHip=Math.atan2(HP.z-KN.z,HP.y-KN.y),bindShin=Math.atan2(KN.z-AN.z,KN.y-AN.y);
  // his and hers: how far the hips drop, turn and shift, and how far from the middle the feet land
  const LOOK=female?{list:4.2,yaw:6.0,shift:.022,track:.060,arm:.92}:{list:2.6,yaw:4.5,shift:.021,track:.070,arm:1};
  const BOTH=.20;                               // the part of a step in which both feet are down
  const PUSH=17,OFF=54,HEEL=17,TOE=5*rad;       // degrees: the back heel when the other lands, the same as it leaves the ground, the toes of a landing foot; and how far feet point outward
  const down={L:null,R:null};                   // where each foot stands, in the room
  let placements=[],index=0,time=0,durations=[],reverseDir=1,lead=0,pivots=0,turnBy=0,turned=0,dip=.03,full=.5,pace=.85,yaw0=0,rate=0,carry=null;

  const base=()=>root?root.rotation.y:0;
  function toRoom(x,z,yaw){
    if(!root)return {x,z,yaw};
    const a=base(),c=Math.cos(a),s=Math.sin(a);
    return {x:root.position.x+x*c+z*s,z:root.position.z-x*s+z*c,yaw:yaw+a};
  }
  function toBody(p){
    if(!root)return p;
    const a=base(),c=Math.cos(a),s=Math.sin(a),dx=p.x-root.position.x,dz=p.z-root.position.z;
    return {x:dx*c-dz*s,z:dx*s+dz*c,yaw:wrap(p.yaw-a)};
  }
  function joint(key,a,b,c){
    const n=now[key],w=want[key];
    n[0]=w[0]=a;n[1]=w[1]=b;n[2]=w[2]=c;
  }
  // Puts one foot at `at` (from the body: x to the left, z forward, yaw), `clearance` off the floor and tipped by `pitch`: over the heel
  // when the toes are up, over the ball when the heel is. The hip and the knee follow from that.
  function poseLeg(side,m,at,clearance,pitch,lift){
    const a=pitch*rad,cos=Math.cos(a),sin=Math.sin(a);
    const pivot=pitch<0?(shoe?shoe.heel:-.034):(shoe?shoe.ball:.121),sole=(shoe?-shoe.lift:.003)-AN.y;
    const ankleY=AN.y+clearance+sole*(1-cos)+pivot*sin,forward=pivot*(1-cos)-sole*sin;
    v.set(m*HP.x,0,HP.z).applyQuaternion(pelvisQ);
    const wx=at.x+forward*Math.sin(at.yaw)-offset.x-v.x,wz=AN.z+at.z+forward*Math.cos(at.yaw)-offset.z-v.z,dy=ankleY-now.root.y-v.y;
    const c=Math.cos(at.yaw),s=Math.sin(at.yaw),dx=wx*c-wz*s,dz=wx*s+wz*c;      // seen along the foot
    const lateral=m*(AN.x-HP.x);
    const sagittalY=-Math.sqrt(Math.max(.0001,dx*dx+dy*dy-lateral*lateral));
    const roll=Math.atan2(dx,-dy)-Math.atan2(lateral,-sagittalY);
    const bend=Math.acos(clamp((sagittalY*sagittalY+dz*dz-femur*femur-tibia*tibia)/(2*femur*tibia),-1,1));
    const hip=Math.atan2(-dz,-sagittalY)-Math.atan2(tibia*Math.sin(bend),femur+tibia*Math.cos(bend))-bindHip;
    const knee=bend+bindHip-bindShin;
    legQ.setFromAxisAngle(Y,at.yaw).multiply(q.setFromAxisAngle(Zaxis,roll)).multiply(q.setFromAxisAngle(X,hip));
    q.copy(pelvisQ).invert().multiply(legQ);e.setFromQuaternion(q);
    joint('hp'+side,e.x*deg,m*e.y*deg,m*e.z*deg);
    joint('kn'+side,knee*deg,0,0);
    legQ.multiply(q.setFromAxisAngle(X,knee)).invert().multiply(q.setFromAxisAngle(Y,at.yaw)).multiply(q.setFromAxisAngle(X,a));e.setFromQuaternion(legQ);
    joint('an'+side,e.x*deg,m*e.y*deg,m*e.z*deg);
    feet.set(side,{lift,curl:0});
    return Math.hypot(sagittalY,dz)/leg;       // 1: the leg is as straight as it goes
  }
  // Standing with the weight on one leg: the hips moved sideways and tipped, both feet flat where they stood. k (0 to 1) is how much of it there is.
  function stand(x,ry,rz,k){
    const keep=offset.x,y=now.root.y,most=mix(.99995,.9955,k);
    offset.x=x;now.root.ry=want.root.ry=ry;now.root.rz=want.root.rz=rz;pelvisQ.setFromEuler(e.set(0,ry*rad,rz*rad,'YXZ'));
    let lo=0,hi=.04;const fits=d=>{now.root.y=HIP-d;return Math.max(poseLeg('L',1,{x:AN.x,z:0,yaw:0},0,0,0),poseLeg('R',-1,{x:-AN.x,z:0,yaw:0},0,0,0))<=most;};
    if(!fits(0)){for(let i=0;i<8;i++){const mid=(lo+hi)/2;if(fits(mid))hi=mid;else lo=mid;}fits(hi);}
    want.root.y=now.root.y;offset.x=keep;
  }
  // The same, but where a leg would have to be straighter than a leg is, the heel comes up as far as it needs to.
  function stepOn(side,m,at,clearance,pitch,lift,most=30){
    if(poseLeg(side,m,at,clearance,pitch,lift)<=(pitch<0?.9925:.9955))return;
    if(pitch<0){let lo=0,hi=.05;for(let i=0;i<8;i++){const mid=(lo+hi)/2;if(poseLeg(side,m,at,clearance+mid,pitch,lift)>.9925)lo=mid;else hi=mid;}return;}      // and a foot reaching ahead stays up until the leg can put it down
    let lo=0,hi=most;for(let i=0;i<9;i++){const mid=(lo+hi)/2;if(poseLeg(side,m,at,clearance,pitch+mid,lift+mid)>.9955)lo=mid;else hi=mid;}
  }
  // How much of a full stride lies between the feet when step k begins, and how much of the walk's sway there is by then
  const apart=k=>k<=0||k>=placements.length-2?0:clamp(Math.abs(placements[k+1]-placements[k])/full,0,1);
  const swayAt=k=>k<=0||k>=placements.length-2?0:.35+.65*apart(k);
  const sideOf=k=>(k+lead)%2===0?'L':'R',signOf=s=>s==='L'?1:-1;
  // where the foot swinging in step k comes down, from the body as it stands now
  function landing(k,m){
    const ends=k+1>=placements.length-3,w=ends?0:swayAt(k+1);
    // it comes down turned half way into what the body will turn over it, or all the way if that is where they stop
    const ahead=k<pivots?(turnedBy(k+1)-turnedBy(k))*(ends?1:.5):clamp(rate*.5*durations[k],-.4,.4);
    return {x:m*mix(AN.x,LOOK.track,w),z:placements[k+2],yaw:m*TOE*w+ahead};
  }
  // how far round they are when pivot step k is done
  const turnedBy=k=>turnBy*smooth(clamp((k+1)/pivots,0,1));
  // A foot that is down. It gives way only when the body has been pushed further from it than the leg goes.
  function planted(side,m,z){
    const at=toBody(down[side]??=toRoom(m*AN.x,z,0));
    const x=clamp(at.x,m*AN.x-.13,m*AN.x+.13),zz=clamp(at.z,z-.14,z+.14),yaw=clamp(at.yaw,-.75,.75);
    if(x!==at.x||zz!==at.z||yaw!==at.yaw){at.x=x;at.z=zz;at.yaw=yaw;down[side]=toRoom(x,zz,yaw);}
    return at;
  }
  function tick(dt){
    if(!state.active)return;
    const a0=base();rate+=((dt>0?clamp(wrap(a0-yaw0)/dt,-4,4):0)-rate)*Math.min(1,dt*9);yaw0=a0;
    time+=dt*(state.pivoting?1:1-.38*Math.min(1,Math.abs(rate)/2.4));      // nobody takes a corner at full pace
    const final=placements.length-3;
    while(time>=durations[index] && index<final){
      const s=sideOf(index),l=landing(index,signOf(s));down[s]=toRoom(l.x,l.z,l.yaw);
      time-=durations[index];index++;
    }
    const t=clamp(time/durations[index],0,1),first=index===0,last=index===final;
    if(pivots){                                  // stepping round: the body turns over the feet, one foot after the other
      const to=index<pivots?turnedBy(index+t-1):turnBy;
      if(root&&to!==turned){root.rotation.y+=to-turned;yaw0+=to-turned;turned=to;}
      state.pivoting=index<pivots;
    }
    const [from,stance,to]=placements.slice(index,index+3);
    const phase=(index+lead+t)*pi,side=sideOf(index),sign=signOf(side),other=sign===1?'R':'L';
    const envelope=mix(swayAt(index),swayAt(index+1),smooth(t)),open=apart(index),closes=apart(index+1),back=reverseDir<0?.35:1;

    const a=(from+stance)/2,b=(stance+to)/2;
    const prev=first?0:(placements[index+1]-placements[index-1])/2;
    const next=last?0:(placements[index+3]-placements[index+1])/2;
    const v0=first?0:(prev+b-a)/2,v1=last?0:(next+b-a)/2;
    offset.z=a+(b-a)*smooth(t)+v0*t*(1-t)*(1-t)-v1*t*t*(1-t);
    if(carry){const f=Math.exp(-dt*5);carry.x*=f;carry.ry*=f;carry.rz*=f;}
    offset.x=-LOOK.shift*Math.sin(phase-.12)*envelope+(carry?carry.x:0);
    now.root.y=want.root.y=HIP-envelope*(.006+HP.x*Math.sin(LOOK.list*rad))-dip*mix(open,closes,smooth(t))*Math.cos(phase-.42)**2;     // lowest just after a heel has landed, when that knee gives
    const yaw=sign*LOOK.yaw*Math.cos(t*pi)*mix(open,closes,smooth(t))+(carry?carry.ry:0),tilt=-LOOK.list*Math.sin(phase+.25*Math.sin(2*pi*t))*envelope+(carry?carry.rz:0);
    now.root.ry=want.root.ry=yaw;now.root.rz=want.root.rz=tilt;now.root.rx=want.root.rx=0;
    pelvisQ.setFromEuler(e.set(0,yaw*rad,tilt*rad,'YXZ'));

    // the foot behind: rolls up onto its ball while the other takes the weight, lets go, swings through and comes down heel first
    const u=clamp((t-BOTH)/(1-BOTH),0,1),moves=Math.abs(to-from)>1e-4||state.pivoting||index<pivots;
    const rise=PUSH*open,off=moves?Math.max(OFF*open,20*Math.min(1,Math.abs(to-from)/full),7):0;
    const pitch=u<=0?mix(rise,off,smooth(t/BOTH)):off*(1-ramp(.04,.70,u))+(u<.4?12*open*Math.sin(pi*u/.4)**2:0)-HEEL*closes*ramp(.52,.97,u);
    const start=planted(side,sign,from),end=landing(index,sign),u1=u**.80,k=smooth(u1)-.65*u1*u1*(1-u1);     // still moving forward a little as it comes down
    const foot=u<=0?start:{x:mix(start.x,end.x,k)+sign*.010*Math.sin(pi*u),z:mix(start.z,end.z,k),yaw:start.yaw+wrap(end.yaw-start.yaw)*k};
    stepOn(side,sign,foot,moves?(.022+.020*Math.min(1,open+closes))*Math.sin(pi*u)**2:0,pitch*back,Math.max(0,(u<=0?pitch:off*(1-ramp(0,.35,u)))*back));
    // the foot the body goes over: flat soon after its heel has landed, and its own heel comes up at the end
    const under=(-HEEL*open*(1-ramp(0,.24,t))+PUSH*closes*ramp(.56,1,t))*back;
    stepOn(other,-sign,planted(other,-sign,stance),0,under,Math.max(0,under));

    const amp=(7+15*Math.min(1.35,pace))*LOOK.arm*(reverseDir<0?-.35:1),sw=Math.cos(phase-.22)*envelope,el=Math.cos(phase-.55)*envelope;     // the forearm trails the upper arm a little
    const clear=armOut+1.5*envelope,bent=16+6*envelope;
    joint('shL',5-amp*sw,2+3*sw,clear);joint('shR',5+amp*sw,2-3*sw,clear);
    joint('elL',-bent-9*el,-14,0);joint('elR',-bent+9*el,-14,0);
    joint('wrL',-2+3*el,0,-4);joint('wrR',-2-3*el,0,-4);
    joint('chest',(2+1.5*Math.min(1.4,pace))*envelope,-1.65*yaw,-.85*tilt);
    joint('head',-2.5*envelope,.6*yaw+clamp(rate*9,-16,16),-.12*tilt);      // eyes level, and into the turn first
    Object.assign(state,{distance:offset.z,side,support:other,steps:index});
    if(last && t===1)Object.assign(state,{active:false,side:null,support:'both',steps:index+1,pivoting:false});
  }
  // distance in metres, speed in metres a second. turn: which way to face first, in radians to the left; they step round on the spot before they set off.
  function start({distance=2.4,speed=.85,reverse=false,turn=0,from=null}={}){
    reverseDir=reverse?-1:1;pace=speed;carry=from;
    const long=Math.min(.80*leg,Math.sqrt(.44*speed)*(leg/.80))*(reverse?.62:1);
    const n=distance<.02&&turn?0:Math.max(1,Math.round(distance/long+.2)),step=n?distance/n:0;
    full=Math.max(step,.30);
    turnBy=Math.abs(turn)>.02?turn:0;turned=0;pivots=turnBy?Math.max(2,Math.ceil(Math.abs(turnBy)/.80)):0;lead=turnBy<0?1:0;
    placements=[0,0,...Array(pivots).fill(0),...Array.from({length:n},(_,i)=>reverseDir*(i+1)*step),...(n?[reverseDir*distance]:[])];
    // with both feet down the hips dip just enough for legs of this length to reach a step of this length; the raised back heel gives some of it back
    {const drop=leg-Math.sqrt(leg*leg-(step/2)**2);dip=Math.max(.005,(.34+5*Math.max(0,drop-.045))*drop);}
    const each=Math.max(.40,distance/(speed*(n+1)));
    durations=placements.map((_,i)=>i<pivots?.42:each);
    index=0;time=0;rate=0;yaw0=base();down.L=down.R=null;
    for(const side of ['L','R'])feet.reset(side);
    Object.assign(state,{active:true,engaged:true,steps:0,pivoting:pivots>0});tick(0);return read();
  }
  function stop(){
    if(state.active && index<placements.length-3)placements.splice(index+3,Infinity,placements[index+2]);
    return read();
  }
  function reset(){
    if(state.engaged)for(const side of ['L','R'])feet.reset(side);
    Object.assign(state,{active:false,engaged:false,distance:0,steps:0,side:null,support:null,pivoting:false});offset.set(0,0,0);
  }
  const read=()=>({...state});
  return {state,offset,start,stop,reset,tick,read,stand};
}
