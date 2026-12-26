import * as THREE from 'three';
import { hangCabinObjects } from './cabin-wall-objects.js';


function moulding(width,height,rail) {
  const positions=[], uvs=[];
  function corners(inset,z) {
    const x=width/2-inset,y=height/2-inset;
    return [[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
  }
  const profile=[[0,.002],[0,.030],[.003,.035],[rail*.57,.035],[rail-.004,.021],[rail,.021],[rail,.010]];
  for(let i=1;i<profile.length;i++) {
    const outer=corners(...profile[i-1]),inner=corners(...profile[i]);
    for(let side=0;side<4;side++) {
      const next=(side+1)%4;
      for(const p of [outer[side],outer[next],inner[next],outer[side],inner[next],inner[side]]) {
        positions.push(...p);
        const upright=side%2===1;
        uvs.push((upright?p[1]:p[0])+side*.43,((upright?p[0]:p[1])+p[2])/.45);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.computeVertexNormals();
  return g;
}

function inscription() {
  const c=document.createElement('canvas');c.width=1536;c.height=144;
  const ctx=c.getContext('2d');ctx.textAlign='center';ctx.fillStyle='#392f22';
  ctx.font='52px Georgia, serif';ctx.fillText('The Window at Dusk',768,56);
  ctx.font='italic 32px Georgia, serif';ctx.fillText('A study in selective attention',768,112);
  const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}

export function hangCabinArt(wall,cabin) {
  const loader=new THREE.TextureLoader();
  function load(file) {
    const map=loader.load(new URL(file,import.meta.url).href);
    map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
    return map;
  }
  const grain=load('cabin-oak.webp');
  grain.wrapS=grain.wrapT=THREE.MirroredRepeatWrapping;
  const walnut=new THREE.MeshStandardMaterial({map:grain,color:0x8a705d,roughness:.53});
  const paper=new THREE.MeshStandardMaterial({color:0xe6dcbe,roughness:.96});
  function hang(side,title,file,x,z,angle,{printWidth=.56,aspect=.8,y=1.64,caption=false}={}) {
    const parent=wall(side);
    if (parent.getObjectByName(title)) return;
    const group=new THREE.Group(); group.name=title;
    const printHeight=printWidth/aspect;
    const margin=printWidth>1 ? .048 : .036, rail=printWidth>1 ? .034 : .024;
    const captionHeight=caption ? .117 : 0;
    const width=printWidth+2*(rail+margin),height=printHeight+2*(rail+margin)+captionHeight;
    group.position.set(x,y,z);group.rotation.y=angle;
    const rim=new THREE.Mesh(moulding(width,height,rail),walnut);
    rim.castShadow=rim.receiveShadow=true;group.add(rim);
    function plane(w,h,y,depth,material) {
      const piece=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
      piece.position.set(0,y,depth);piece.receiveShadow=true;group.add(piece);
    }
    plane(width-.012,height-.012,0,.011,paper);
    plane(printWidth,printHeight,captionHeight/2,.012,
      new THREE.MeshStandardMaterial({map:load(file),roughness:.94}));
    if(caption) {
      plane(1.20,.1125,-printHeight/2,.013,new THREE.MeshStandardMaterial({
        map:inscription(),transparent:true,depthWrite:false,roughness:1,
      }));
    }
    group.traverse(o=>{o.userData.indoor=true;});
    parent.add(group);
  }
  hang('left','Machine Vision','cabin-art-machine-vision.webp',cabin.X0+.003,-2.96,Math.PI/2);
  hang('left','Afterimage','cabin-art-afterimage.webp',cabin.X0+.003,-6.40,Math.PI/2);
  const hallCenter=(cabin.doors.bed[1]+.035+cabin.DIVX1)/2; 
  hang('hall','The Window at Dusk','cabin-art-window-study.webp',hallCenter,cabin.LZ0+.003,0,{printWidth:1.29,aspect:1.5,y:1.60,caption:true});
  const entryFace = cabin.LZ1 - .003;
  hang('front','Recollection','cabin-art-recollection.webp',-.15,entryFace,Math.PI);
  hang('front','First Light','cabin-art-first-light.webp',2.95,entryFace,Math.PI);
  hang('front','Closed Path','cabin-art-lattice.webp',-3.37,entryFace,Math.PI,{printWidth:.66});
  hang('kitchen entry','The Listening Room','cabin-art-listening.webp',3.24,cabin.LZ0+.004,0,{printWidth:1.25,aspect:1.5,y:1.67});
  hang('divider','Interleave','cabin-art-interleave.webp',cabin.DIVX0-.004,-8.62,-Math.PI/2,{printWidth:.64});
  hang('divider','Last Light on the Dock','cabin-art-last-frame.webp',cabin.DIVX0-.004,-10.95,-Math.PI/2,{printWidth:1.20,aspect:1.5,y:1.80});
  hang('hall','The Same Boat','cabin-art-mended.webp',-3.43,cabin.BZ1-.004,Math.PI,{printWidth:1.14,aspect:1.5,y:1.63});
  hang('bedroom ensuite','The World Within','cabin-art-attention.webp',cabin.X0+.004,-10.40,Math.PI/2,{printWidth:1.26,aspect:1.5,y:1.66});
  const wing=cabin.bathWing;
  hang('bedroom ensuite','Pattern Recall','cabin-art-pattern-recall.webp',wing.east-.004,(wing.back+wing.door[0])/2,-Math.PI/2,{printWidth:1.40,aspect:1.5,y:1.68});
  hang('back','Breath and Wing','cabin-art-breath.webp',-3.78,cabin.BACK+.004,0,{printWidth:.64,y:1.78});
  for(const [title,file,z] of [['Flowering Sage','sage',-9.94],['Quince Branch','quince',-10.78]]){
    hang('divider',title,'cabin-art-'+file+'.webp',cabin.DIVX1+.004,z,Math.PI/2,{printWidth:.55});
  }
  hang('ensuite back','Tidemark','cabin-art-tidemark.webp',-6.13,cabin.bathWing.back+.004,0,{printWidth:.92,aspect:1.5,y:1.67});
  hangCabinObjects(wall,cabin,walnut);
}
