

export function createBodyMotion(THREE,{bone,byName,BONES,HIP,WAIST,NECK,SH,EL,WR,KN,aD}){
  const start=BONES.length,owners=[],sides={};
  const v=(x,y,z)=>new THREE.Vector3(x,y,z),q=()=>new THREE.Quaternion();
  const add=(name,point,parent,owner)=>{
    const joint=bone(name,point,parent);
    owners[BONES.length-1]=owner;
    return joint;
  };
  const reparent=(joint,parent)=>{
    parent.add(joint);
    joint.position.copy(joint.userData.at).sub(parent.userData.at);
  };
  const {pelvis,chest,head}=byName;
  const low=add('lowerLumbar',v(0,WAIST.y-.047,WAIST.z),pelvis,0);
  const high=add('upperLumbar',WAIST,low,1);
  const thorax=add('lowerThoracic',v(0,WAIST.y+.047,WAIST.z),high,1);
  reparent(chest,thorax);
  const neck=add('lowerCervical',v(0,NECK.y-.025,NECK.z),chest,1);
  const atlas=add('upperCervical',v(0,NECK.y+.025,NECK.z),neck,2);
  reparent(head,atlas);

  for(const [side,m,arm,knee] of [['L',1,3,7],['R',-1,9,13]]){
    const sh=byName['sh'+side],el=byName['el'+side],kn=byName['kn'+side];
    const collar=add('clavicle'+side,v(m*.022,HIP+.528,.058),chest,1);
    const blade=add('scapula'+side,v(m*(SH.x-.022),SH.y+.020,.004),collar,1);
    const ulna=add('ulna'+side,el.userData.at,el,arm+1);
    const radius=add('radius'+side,v(m*EL.x,EL.y,.010),ulna,arm+1);
    const patella=add('patella'+side,kn.userData.at,kn.parent,knee);
    const axis=v(m*aD[0],aD[1],0);
    const collarToSocket=sh.userData.at.clone().sub(collar.userData.at);
    const radiusEnd=v(m*(WR.x-EL.x),WR.y-EL.y,.014);
    sides[side]={m,sh,el,kn,collar,blade,ulna,radius,patella,axis,collarToSocket,radiusEnd,
      radiusAxis:radiusEnd.clone().sub(v(0,0,.010)).normalize()};
  }

  for(const [side,f] of Object.entries(sides)){
    f.cap=add('deltoid'+side,f.sh.userData.at,chest,BONES.indexOf(f.sh));
  }

  
  
  const identity=q(),total=q(),twist=q(),swing=q(),direction=v(0,0,0);
  function spine(){
    total.copy(chest.quaternion);
    low.quaternion.slerpQuaternions(identity,total,.32);
    high.quaternion.slerpQuaternions(identity,total,.36);
    thorax.quaternion.copy(low.quaternion);
    chest.quaternion.identity();
    total.copy(head.quaternion);
    neck.quaternion.slerpQuaternions(identity,total,.5);
    atlas.quaternion.copy(neck.quaternion);
    head.quaternion.identity();
  }
  function limbs(){
    for(const f of Object.values(sides)){
      const {m,sh,el,kn,collar,blade,ulna,radius,patella,axis}=f;
      direction.copy(axis).applyQuaternion(sh.quaternion);
      const elevation=Math.acos(THREE.MathUtils.clamp(-direction.y,-1,1));
      const rise=THREE.MathUtils.smoothstep(elevation,.32,2.55);
      const forward=direction.z;
      collar.rotation.set(0,-m*.13*forward,m*.16*rise);
      blade.rotation.set(-.10*rise,m*.22*forward,m*.42*rise);
      sh.position.copy(f.collarToSocket).applyQuaternion(collar.quaternion)
        .add(collar.userData.at).sub(chest.userData.at);

      
      
      f.cap.position.copy(sh.position);
      swing.setFromUnitVectors(axis,direction);
      f.cap.quaternion.slerpQuaternions(identity,swing,.75);

      
      
      const r=el.quaternion,dot=r.x*axis.x+r.y*axis.y+r.z*axis.z;
      twist.set(axis.x*dot,axis.y*dot,axis.z*dot,r.w).normalize();
      ulna.quaternion.copy(twist).invert();
      direction.copy(f.radiusEnd).applyQuaternion(twist);
      direction.z-=.010;
      radius.quaternion.setFromUnitVectors(f.radiusAxis,direction.normalize());

      patella.quaternion.slerpQuaternions(identity,kn.quaternion,.50);
      patella.position.copy(kn.position);
      patella.position.y-=.008*Math.sin(Math.min(Math.PI/2,Math.abs(kn.rotation.x)));
    }
  }
  const stations=[[HIP+.043,pelvis],[HIP+.109,low],[HIP+.171,high],[HIP+.225,thorax],
    [HIP+.269,chest],[NECK.y-.043,chest],[NECK.y+.001,neck],[NECK.y+.037,atlas],[NECK.y+.051,head]]
    .map(([y,b])=>[y,BONES.indexOf(b)]);
  const canonical=id=>owners[id]??id;
  function axialWeights(y){
    const i=stations.findIndex(s=>s[0]>=y);
    if(i<=0){const id=i===0?0:2;return [id,id,1];}
    const [lo,a]=stations[i-1],[hi,b]=stations[i];
    return [b,a,THREE.MathUtils.smoothstep(y,lo,hi)];
  }
  const id=joint=>BONES.indexOf(joint);
  for(const f of Object.values(sides)){
    f.capId=id(f.cap);f.ulnaId=id(f.ulna);f.elId=id(f.el);f.bladeId=id(f.blade);f.collarId=id(f.collar);f.patellaId=id(f.patella);
  }
  return {start,sides,spine,limbs,axialWeights,canonical,stations};
}
