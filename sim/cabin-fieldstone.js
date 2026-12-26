import * as THREE from 'three';

export function fieldstone(width,height,depth) {
  const verts=[],uvs=[],colors=[],indices=[];
  const rand=(i)=>{const n=Math.sin(i*43.39+2.03)*4375.28;return n-Math.floor(n);};
  const palette=[0xd3ccba,0xb4b0a5,0xbdb1a0,0xb7c1c2,0xd2c4af,0xaaa8a3];
  const tones=palette.map(c=>new THREE.Color(c));
  const levels=[-height/2];
  while(levels.at(-1)<height/2-.30)levels.push(levels.at(-1)+.125+.085*rand(levels.length+2));
  levels.push(height/2);
  for(let side=0;side<4;side++) {
    const faceWidth=side%2 ? depth : width, faceDepth=side%2 ? width : depth;
    const bed=(course,x)=>levels[course]+(course===0||course===levels.length-1 ? 0 :
      .013*Math.sin(10*x+course*5+side)+.011*Math.sin(17*x-course*2.3));
    for(let row=0;row<levels.length-1;row++) {
      const wrap=(side+row)%2===0 ? .018 : -.005;
      const left=-faceWidth/2-wrap,right=faceWidth/2+wrap;
      let a=left,n=0;
      while(a<right-.001) {
        const seed=side*901+row*37+n*5;
        let b=Math.min(right,a+.24+.23*rand(seed));
        if(right-b<.16)b=right;
        const l=a+.005,r=b-.005, bevel=.014+.019*rand(seed+2),projection=.021+.017*rand(seed+4);
        const poly=[[l+bevel,0],[r-bevel,0],[r,.17],[r,.81],[r-bevel,1],[l+bevel,1],[l,.79],[l,.17]];
        const first=verts.length/3, color=tones[Math.floor(rand(seed+1)*tones.length)];
        function vertex(x,y,out,shade) {
          const z=faceDepth/2+out;
          if(side===0)verts.push(x,y,z);
          if(side===1)verts.push(z,y,-x);
          if(side===2)verts.push(-x,y,-z);
          if(side===3)verts.push(-z,y,x);
          uvs.push(x*2.15+y*.29+seed*.31,y*2.2+seed*.59);
          colors.push(color.r*shade,color.g*shade,color.b*shade);
        }
        for(let rim=0;rim<2;rim++) for(let j=0;j<8;j++) {
          let [x,v]=poly[j];
          if(rim){x += x < (l+r)/2 ? .006 : -.006; v=.045+.91*v;}
          const y0=bed(row,x)+.005,y1=bed(row+1,x)-.005;
          vertex(x,y0+(y1-y0)*v,rim?projection+.004*rand(seed+j):-.001,rim?1:.84);
        }
        const mid=(l+r)/2;
        vertex(mid,(bed(row,mid)+bed(row+1,mid))/2,projection+.008,1.01);
        for(let j=0;j<8;j++) {
          const k=(j+1)%8;
          indices.push(first+j,first+k,first+8+k, first+j,first+8+k,first+8+j,
            first+8+j,first+8+k,first+16);
        }
        a=b;n++;
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}
