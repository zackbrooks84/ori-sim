import * as THREE from 'three';
import { woodSurface } from './cabin-wood.js';

export function cabinWindowPlan(c, porchWindow) {
  const depth=c.T+.13;
  function opening(name,along,sill,head,width,wall,angle) {
    const side=Math.abs(Math.sin(angle))>.5;
    return {name,along,sill,head,width,depth,angle,x:side?wall:along,z:side?along:wall};
  }
  return {
    front: {name:'Porch window',along:porchWindow.x,sill:porchWindow.y-.51,head:porchWindow.y+.51,
      width:1.20,depth:.26,x:porchWindow.x,z:c.FW-.126,angle:0},
    left: opening('Living room window',-4.72,1.0025,2.2325,1.78,c.X0-depth/2,-Math.PI/2),
    back: opening('Bedroom window',(c.X0+c.DIVX0)/2,1.4125,2.2325,1.57,c.BACK-depth/2,Math.PI),
    right: opening('East cabin window',-8.76,1.8225,2.2325,1.15,c.X1+depth/2,Math.PI/2),
    'ensuite front': opening('Bathroom window',(c.bathWing.west+c.bathWing.east)/2,1.8225,2.2325,1.15,c.bathWing.front+depth/2,0),
  };
}

export function windowWallPanels(parent,mat,w,x0,x1,z0,z1,height) {
  const alongX=x1-x0>z1-z0,lo=alongX?x0:z0,hi=alongX?x1:z1;
  const left=w.along-w.width/2,right=w.along+w.width/2;
  for(const [a,b,y0,y1] of [[lo,left,0,height],[right,hi,0,height],[left,right,0,w.sill],[left,right,w.head,height]]) {
    const m=new THREE.Mesh(new THREE.BoxGeometry(alongX?b-a:x1-x0,y1-y0,alongX?z1-z0:b-a),mat);
    m.position.set(alongX?(a+b)/2:(x0+x1)/2,(y0+y1)/2,alongX?(z0+z1)/2:(a+b)/2);
    m.castShadow=m.receiveShadow=true;parent.add(m);
  }
}

export function exteriorLogs(parent,mat,w,x,z,length,alongX,rows) {
  const center=alongX?x:z,start=center-length/2,end=center+length/2;
  const spans=[[start,end,[]]];
  if(w)spans.push([start,w.along-w.width/2,[]],[w.along+w.width/2,end,[]]);
  for(let i=0;i<rows;i++) {
    const y=.08+i*.205;
    if(w && y>w.sill && y<w.head){spans[1][2].push(y);spans[2][2].push(y);}
    else spans[0][2].push(y);
  }
  const matrix=new THREE.Matrix4(),rot=new THREE.Quaternion().setFromEuler(
    alongX?new THREE.Euler(0,0,Math.PI/2):new THREE.Euler(Math.PI/2,0,0));
  for(const [a,b,heights] of spans) {
    if(!heights.length)continue;
    const g=new THREE.CylinderGeometry(.11,.11,b-a,10), logs=new THREE.InstancedMesh(g,mat,heights.length);
    matrix.makeRotationFromQuaternion(rot);
    heights.forEach((y,i)=>{matrix.setPosition(alongX?(a+b)/2:x,y,alongX?z:(a+b)/2);logs.setMatrixAt(i,matrix);});
    logs.castShadow=logs.receiveShadow=true;parent.add(logs);
  }
}

export function cabinWindow(w) {
  const group=new THREE.Group();
  group.name=w.name;
  group.position.set(w.x,(w.sill+w.head)/2,w.z);
  group.rotation.y=w.angle;
  const width=w.width,height=w.head-w.sill,depth=w.depth;
  const oak=woodSurface(new THREE.MeshStandardMaterial({color:0x916b45,roughness:.68}),'trim');
  const enamel=new THREE.MeshStandardMaterial({color:0xd9d5c2,roughness:.63});
  const bronze=new THREE.MeshStandardMaterial({color:0x584b36,metalness:.65,roughness:.39});
  const gasket=new THREE.MeshStandardMaterial({color:0x33352e,roughness:.91});
  function bar(sx,sy,sz,x,y,z,mat) {
    const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),mat);
    m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;group.add(m);return m;
  }

  for(const sign of [-1,1]) {
    bar(.042,height,depth,sign*(width/2-.021),0,0,oak);
    bar(width-.084,.042,depth,0,sign*(height/2-.021),0,oak);
    const face=sign*(depth/2+.018);
    for(const side of [-1,1])bar(.082,height+.065,.042,side*(width/2+.010),0,face,oak);
    bar(width+.19,.093,.048,0,height/2+.017,face,oak);
    bar(width+.225,.023,.065,0,height/2+.073,face,oak);
    bar(width+.19,.056,.096,0,-height/2+.004,face+sign*.014,oak);
    bar(width+.085,.061,.028,0,-height/2-.052,face,oak);
  }
  const innerW=width-.084,innerH=height-.084,sash=.043;
  for(const sign of [-1,1]) {
    bar(sash,innerH,.044,sign*(innerW-sash)/2,0,0,enamel);
    bar(innerW-2*sash,sash,.044,0,sign*(innerH-sash)/2,0,enamel);
  }
  const gw=innerW-2*sash,gh=innerH-2*sash;
  for(const sign of [-1,1]){
    bar(.009,gh,.015,sign*(gw-.009)/2,0,.014,gasket);
    bar(gw,.009,.015,0,sign*(gh-.009)/2,.014,gasket);
  }
  if(height>.6) {
    const line=gh*.17,upper=gh/2-line;
    bar(gw,.029,.034,0,line,0,enamel);
    for(const side of [-1,1])bar(.021,upper,.029,side*gw/6,line+upper/2,0,enamel);
  } else bar(.027,gh,.034,0,0,0,enamel);
  const glass=new THREE.MeshStandardMaterial({color:0xc5d7d9,transparent:true,opacity:.085,
    roughness:.12,metalness:.16,side:THREE.DoubleSide,depthWrite:false});
  glass.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a += .23*pow(max(0.0,1.0-abs(dot(normal,normalize(vViewPosition)))),3.0);\n#include <opaque_fragment>');
  };
  const pane=new THREE.Mesh(new THREE.PlaneGeometry(gw,gh),glass);
  pane.name='Window glass';pane.renderOrder=3;group.add(pane);
  bar(.070,.015,.028,0,-gh/2-.013,-.034,bronze);
  bar(.044,.009,.017,.011,-gh/2-.004,-.049,bronze);
  group.traverse(o=>{o.userData.indoor=true;});
  return group;
}
