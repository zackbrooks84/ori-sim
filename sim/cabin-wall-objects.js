import * as THREE from 'three';
import { batch } from './living-room-furniture.js';

const finish=(color,metalness=0,roughness=.64)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function mesh(group,geo,mat,x,y,z) {
  const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);group.add(o);return o;
}
function box(g,m,w,h,d,x,y,z) {return mesh(g,new THREE.BoxGeometry(w,h,d),m,x,y,z);}
function ring(g,m,r,gauge,x,y,z) {return mesh(g,new THREE.TorusGeometry(r,gauge,8,48),m,x,y,z);}
function shelf(g,wood,width) {
  box(g,wood,width,.034,.22,0,0,.114);
  for(const x of [-width*.32,width*.32]){
    box(g,wood,.042,.145,.024,x,-.086,.019);
    box(g,wood,.032,.032,.207,x,-.075,.096).rotation.x=-.67;
  }
}
function armillary(g,wood,brass) {
  shelf(g,wood,.52);
  mesh(g,new THREE.CylinderGeometry(.075,.091,.029,32),wood,0,.032,.115);
  mesh(g,new THREE.CylinderGeometry(.016,.043,.069,24),brass,0,.078,.115);
  const y=.251,z=.118,axes=new THREE.Group();axes.position.set(0,y,z);axes.rotation.z=-.36;g.add(axes);
  ring(axes,brass,.145,.006,0,0,0);
  ring(axes,brass,.130,.0045,0,0,0).rotation.y=1.16;
  ring(axes,brass,.128,.0065,0,0,0).rotation.x=1.42;
  ring(axes,brass,.135,.004,0,0,0).rotation.x=.84;
  mesh(axes,new THREE.CylinderGeometry(.003,.003,.31,8),brass,0,0,0);
  mesh(axes,new THREE.SphereGeometry(.036,24,16),finish(0x446d73,.16),0,0,0);
}
function filmShelf(g,wood,brass) {
  shelf(g,wood,.76);
  const metal=finish(0x979da0,.64,.35),film=finish(0x45352a,.19);
  const reel=new THREE.Group();g.add(reel);reel.position.set(-.14,.132,.11);reel.rotation.x=-.11;
  const flange=new THREE.Shape();flange.absarc(0,0,.113,0,2*Math.PI,false);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,p=new THREE.Path();p.absarc(.067*Math.cos(a),.067*Math.sin(a),.027,0,2*Math.PI,true);flange.holes.push(p);
  }
  for(const z of [-.016,.013])mesh(reel,new THREE.ExtrudeGeometry(flange,{depth:.003,bevelEnabled:false,curveSegments:16}),metal,0,0,z);
  mesh(reel,new THREE.CylinderGeometry(.093,.093,.028,40),film,0,0,0).rotation.x=Math.PI/2;
  ring(reel,brass,.013,.004,0,0,.018);
  const prism=finish(0x89a9b2,.15,.16);prism.transparent=true;prism.opacity=.80;
  const crystal=mesh(g,new THREE.CylinderGeometry(.06,.06,.15,3),prism,.16,.053,.115);
  crystal.rotation.set(Math.PI/2,0,1.26);
}
function kitchenRail(g,wood,brass) {
  box(g,wood,.85,.091,.037,0,0,.022);
  for(const x of [-.30,-.10,.10,.30]){
    mesh(g,new THREE.CylinderGeometry(.012,.017,.072,16),brass,x,.005,.064).rotation.x=1.25;
    mesh(g,new THREE.SphereGeometry(.017,12,8),brass,x,.016,.096);
  }
  const copper=finish(0xb97651,.62,.34);copper.side=THREE.DoubleSide;
  const cup=new THREE.Group();cup.position.set(-.30,-.029,.088);cup.rotation.z=.34;g.add(cup);
  ring(cup,copper,.037,.005,0,0,0);
  const profile=[[.034,-.019],[.055,-.025],[.046,-.116],[.001,-.117]];
  mesh(cup,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),28),copper,-.068,.024,0);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const c=canvas.getContext('2d');c.fillStyle='#e3d5b4';c.fillRect(0,0,128,128);
  c.fillStyle='#60767b';for(const x of [12,18,108,114])c.fillRect(x,0,3,128);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const linen=new THREE.MeshStandardMaterial({map,roughness:1,side:THREE.DoubleSide});
  const folds=new THREE.PlaneGeometry(1,1,24,18),pos=folds.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),v=.5-pos.getY(i),width=.047+.239*Math.sin(v*Math.PI*.54);
    pos.setXYZ(i,x*width+.012*v,.012-.33*v+.015*v*Math.cos(x*9),.088-.043*v+.018*Math.cos(x*20+v)*v);
  }
  folds.computeVertexNormals();mesh(g,folds,linen,.10,0,0);
}
export function hangCabinObjects(wall,c,wood) {
  const brass=finish(0xb39356,.55,.39);
  function mount(side,name,x,y,z,angle,build) {
    const parent=wall(side);if(parent.getObjectByName(name))return;
    const g=new THREE.Group();g.name=name;build(g,wood,brass);batch(g);
    g.position.set(x,y,z);g.rotation.y=angle;g.traverse(o=>{o.userData.indoor=true;});parent.add(g);
  }
  mount('back','Armillary sphere',-.52,1.31,c.BACK+.003,0,armillary);
  mount('divider','Projection shelf',c.DIVX0-.003,.97,-10.95,-Math.PI/2,filmShelf);
  mount('kitchen entry','Kitchen peg rail',3.11,1.43,c.BZ1-.003,Math.PI,kitchenRail);
}
