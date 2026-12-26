

export function createEyes(THREE, head, socket, headDistance, rigShader,skinMaterial, look = {}) {
  const IRIS=look.iris||[87,113,124],IRISW=look.irisWarm||[1,.27,-.35];
  const group=new THREE.Group();
  group.name='eyes';
  const X=socket.x,Y=head.y+socket.z,Z=head.z+(look.eyeZ||.0778);
  const eyeKey=head.y.toFixed(4);
  let matId=0;
  const WIDE=look.eyeW||1;
  const rx=.0150*WIDE,ry=.0129,rz=.0120,irisR=look.eyeW?.00625:.00600,half=.01360*WIDE;
  const OPEN_UP=look.open||.00630,OPEN_LOW=look.openLow||.00310,LID_TOP=look.lidTop||.0088,LASH=look.lashLen||1;   // how far each lid stands from the closing line
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const globeZ=(x,y)=>rz*Math.sqrt(Math.max(0,1-(x/rx)**2-(y/ry)**2));
  const capZ=(x,y)=>{
    const q=Math.min(1,(x*x+y*y)/(irisR*irisR));
    return globeZ(x,y)+.00112*(1-q)**2;
  };
  const mat=options=>{
    const id=matId++;
    const m=new THREE.MeshPhysicalMaterial(options);
    m.customProgramCacheKey=()=>'human-eye-mat-'+id+'-'+eyeKey;
    m.onBeforeCompile=rigShader;
    return m;
  };
  const white=mat({vertexColors:true,roughness:.29});
  const lining=mat({vertexColors:true,roughness:.63,side:THREE.DoubleSide});
  const lashMat=mat({color:look.lash??0x503629,roughness:.95,specularIntensity:0,side:THREE.DoubleSide});
  const lidMat=skinMaterial.clone();
  lidMat.customProgramCacheKey=()=>'human-lid-'+eyeKey;
  lidMat.onBeforeCompile=skinMaterial.onBeforeCompile;
  lidMat.defines={...lidMat.defines,MOVING_LID:1};
  lidMat.side=THREE.DoubleSide;lidMat.transparent=true;

  const cornea=mat({color:0x050708,transparent:true,opacity:.012,depthWrite:false,roughness:.16,clearcoat:.65,clearcoatRoughness:.05,
    blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
  const texSize=384,canvas=document.createElement('canvas');canvas.width=canvas.height=texSize;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(texSize,texSize);
  for(let j=0;j<texSize;j++)for(let i=0;i<texSize;i++){
    const x=(2*i+1)/texSize-1,y=(2*j+1)/texSize-1,r=Math.hypot(x,y),a=Math.atan2(y,x);
    const twist=.038*Math.sin(a*7+1.9*r)+.024*Math.sin(a*13-3*r);
    const spoke=a+twist;
    const fibres=12*Math.sin(113*spoke+3*r)+8*Math.sin(69*spoke-4*r)+5*Math.sin(173*a+8*r);
    const collar=.51+.035*Math.sin(19*a)+.026*Math.sin(11*a+1.3);
    const ridges=8*Math.cos(12*(r-collar))*Math.exp(-6*Math.abs(r-collar));
    const body=(1-.56*smooth((r-.83)/.17))*(.83+.17*smooth((r-.32)/.21));
    const pupil=smooth((r-.35)/.024),warm=(1-smooth((r-collar+.04)/.13))*11;
    const base=[IRIS[0]+IRISW[0]*warm,IRIS[1]+IRISW[1]*warm,IRIS[2]+IRISW[2]*warm],k=4*(j*texSize+i);
    for(let c=0;c<3;c++)pixels.data[k+c]=[11,15,18][c]*(1-pupil)+(base[c]+fibres+ ridges)*body*pupil;
    pixels.data[k+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const irisMap=new THREE.CanvasTexture(canvas);irisMap.colorSpace=THREE.SRGBColorSpace;
  const iris=mat({map:irisMap,roughness:.86});
  const blink={value:0};
  const leftTurn={value:new THREE.Matrix3()},rightTurn={value:new THREE.Matrix3()};

  [white,iris,cornea].forEach((m,idx)=>{
    m.customProgramCacheKey=()=>'human-eye-globe-'+idx+'-'+eyeKey;
    m.onBeforeCompile=shader=>{
    rigShader(shader);shader.uniforms.eyeBlink=blink;
    shader.uniforms.leftTurn=leftTurn;shader.uniforms.rightTurn=rightTurn;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec2 vEye; uniform mat3 leftTurn, rightTurn;
      const vec3 eyeSize=vec3(${rx},${ry},${rz});
      mat3 eyeTurn(){return position.x>0.?leftTurn:rightTurn;}`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        objectNormal=normalize((eyeTurn()*(objectNormal*eyeSize))/eyeSize);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec3 center=vec3(sign(position.x)*${X},${Y},${Z});
        transformed=center+eyeSize*(eyeTurn()*((position-center)/eyeSize));
        vEye=vec2(abs(transformed.x)-${X},transformed.y-${Y});`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vEye; uniform float eyeBlink;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float u=vEye.x/${half}, arch=pow(max(0.,1.-u*u),.71), seam=.00045*u-.00175*arch;
        float upper=seam+${OPEN_UP}*arch*(1.-.15*u)*(1.-eyeBlink),lower=seam-${OPEN_LOW}*arch*(1.+.13*u)*(1.-eyeBlink);
        if(abs(u)>1. || eyeBlink>.999 || vEye.y>upper || vEye.y<lower)discard;
        diffuseColor.rgb*=mix(.67,1.,smoothstep(0.,.0028,upper-vEye.y));`);
    };
  });
  const geometries=[];
  function mesh(name,pos,indices,material,colors,uv){
    const g=new THREE.BufferGeometry(),n=pos.length/3;
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    if(colors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute('aBone',new THREE.Float32BufferAttribute(new Float32Array(n*2).fill(2),2));
    g.setAttribute('aBoneW',new THREE.Float32BufferAttribute(new Float32Array(n).fill(1),1));
    g.setAttribute('aTemp',new THREE.Float32BufferAttribute(new Float32Array(n).fill(35),1));
    g.setIndex(indices);g.computeVertexNormals();
    const m=new THREE.Mesh(g,material);m.frustumCulled=false;m.name=name;group.add(m);geometries.push(g);return g;
  }
  function bowl(side,layer){
    const pos=[],color=[],uv=[],indices=[],cols=80,rows=layer==='sclera'?36:16;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const a=2*Math.PI*i/cols,cs=Math.cos(a),sn=Math.sin(a),t=j/rows;
      const radialLimit=1/Math.hypot(cs/rx,sn/ry);
      const theta0=Math.asin(irisR/radialLimit);
      const theta=theta0+(Math.PI-theta0)*t;
      const r=layer==='sclera'?radialLimit*Math.sin(theta):irisR*t;
      const x=r*cs,y=r*sn;
      const z=layer==='sclera'?rz*Math.cos(theta):layer==='cornea'?capZ(x,y):.0102+(globeZ(irisR*cs,irisR*sn)-.0102)*t*t;
      pos.push(side*X+x,Y+y,Z+z);
      const nasal=smooth((-side*x-.008)/.0045)*Math.exp(-((y/.0035)**2));
      color.push(.68+.016*nasal,.665-.24*nasal,.615-.18*nasal);
      uv.push(.5+x/(2*irisR),.5+y/(2*irisR));
      if(i<cols && j<rows){const n=j*(cols+1)+i,b=n+cols+1;indices.push(n,b,n+1,n+1,b,b+1);}
    }
    mesh(layer,pos,indices,layer==='sclera'?white:layer==='cornea'?cornea:iris,layer==='sclera'?color:null,layer==='iris'?uv:null);
  }

  const gridX=73,gridY=45,spacing=.0005,depth=new Float32Array(gridX*gridY);
  for(let j=0;j<gridY;j++)for(let i=0;i<gridX;i++){
    const x=X+(i-36)*spacing,y=Y+(j-22)*spacing;
    let hi=Z+.026,lo=hi;
    while(lo>Z-.024 && headDistance(x,y,lo)>0){hi=lo;lo-=.002;}
    for(let n=0;n<10;n++){const m=(lo+hi)/2;if(headDistance(x,y,m)>0)hi=m;else lo=m;}
    depth[j*gridX+i]=lo-Z;
  }
  function skinDepth(x,y){
    const u=x/spacing+36,v=y/spacing+22,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=j*gridX+i;
    return (1-b)*((1-a)*depth[k]+a*depth[k+1])+b*((1-a)*depth[k+gridX]+a*depth[k+gridX+1]);
  }

  function buildSocketBed(side){
    const pos=[],indices=[],color=[],nx=48,ny=24;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const x=.0166*WIDE*(2*i/nx-1),y=.0098*(2*j/ny-1);
      const edge=smooth((Math.max(Math.abs(x)/(.0166*WIDE),Math.abs(y)/.0098)-.77)/.23);
      const tissue=globeZ(x,y)-.0032;
      const under=skinDepth(x,y)-.0015,z=Math.min(tissue+(under-tissue)*edge,Math.hypot(x/half,y/.0060)>1?under:1);
      pos.push(side*(X+x),Y+y,Z+z);
      color.push(.35,.185,.15);
      if(i<nx && j<ny){const a=j*(nx+1)+i,b=a+nx+1;indices.push(a,a+1,b,a+1,b+1,b);}
    }
    if(side<0)indices.reverse();
    mesh('socket lining',pos,indices,lining,color);
  }
  const lids=[],levels=12,cols=64,rows=12;

  function buildLashes(side,upper,lidFrames){
    const frames=[],indices=[],count=upper?48:25,segments=4;
    let g;
    for(let k=0;k<=levels;k++){
      const pos=[],lid=lidFrames[k],closed=k/levels;
      for(let n=0;n<count;n++){
        const jitter=Math.sin(n*17.3+side*4.1);
        const t=(n+.5+.19*jitter)/count;
        const u=-.82+1.78*t, col=Math.acos(-u)*cols/Math.PI;
        const index=Math.floor(col)*3,f=col-Math.floor(col);
        const root=axis=>lid[index+axis]+(lid[index+3+axis]-lid[index+axis])*f;
        const x=root(0),y=root(1),z=root(2),start=pos.length/3;
        const length=(upper?.0047*LASH:.0027)*(.46+.54*Math.sin(Math.PI*t))*(1+.13*jitter);
        for(let j=0;j<=segments;j++){
          const s=j/segments;
          const cx=x+side*length*(.32*u+.16+.07*jitter)*s;
          const cy=y+length*(upper?(.15-1.05*closed)*s+.58*s*s:-.48*s-.24*s*s);
          const cz=z+length*(.83*s-.26*s*s)+.00006;
          const radius=(upper?.000105:.000075)*(look.liner?1.5:1)*(1-.97*s);
          for(let h=0;h<3;h++){
            const angle=h*2*Math.PI/3;
            pos.push(cx+radius*Math.cos(angle),cy+radius*Math.sin(angle),cz);
            if(k===0 && j<segments){
              const a=start+j*3+h,b=start+j*3+(h+1)%3;
              indices.push(a,b,a+3,b,b+3,a+3);
            }
          }
        }
      }
      if(!g)g=mesh(upper?'upper lashes':'lower lashes',pos,indices,lashMat);
      frames.push(new Float32Array(pos));
    }
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);
    lids.push({g,frames});
  }
  function buildLid(side,upper){
    const frames=[],normals=[],color=[],indices=[],uv=[];
    const sign=upper?1:-1;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const n=j*(cols+1)+i,b=n+cols+1;
      if(sign*side>0)indices.push(n,n+1,b,n+1,b+1,b);
      else indices.push(n,b,n+1,n+1,b,b+1);
    }
    let g;
    for(let k=0;k<=levels;k++){
      const pos=[],closed=k/levels;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const t=j/rows,u=-Math.cos(Math.PI*i/cols),arch=Math.sin(Math.PI*i/cols);
        const x=side*u*(half+(.0163*WIDE-half)*t);
        const aperture=arch**1.42,seam=.00045*u-.00175*aperture;
        const margin=seam+sign*(upper ? OPEN_UP*(1-.15*u) : OPEN_LOW*(1+.13*u))*aperture*(1-closed);
        const outer=.00045*u+sign*(upper ? LID_TOP : .0088)*arch;
        const y=margin+(outer-margin)*t;
        const skin=skinDepth(side*x,y),orb=capZ(x,y)+.00028;
        const blend=smooth(t);
        const wrapped=orb+(skin-orb)*blend+.00023*Math.sin(Math.PI*t);

        const dz=wrapped-skin;
        const z=skin+.5*(dz+Math.hypot(dz,.00045))+.00025*blend;
        pos.push(side*X+x,Y+y,Z+z);
        if(k===0){

          uv.push(Y+y-.5*(margin-seam)*(1-t),t);
          const line=upper?Math.exp(-((t/(look.liner?.13:.075))**2))*(look.liner?1.55*Math.min(1,3*arch):arch):0;
          const rim=upper?0:Math.exp(-((t/.11)**2))*arch;
          const crease=upper?.065*Math.exp(-(((t-.60)/.13)**2))*arch:0;
          color.push(.86-.47*line-crease,.63-.39*line-.028*rim-crease*.7,.52-.33*line-.021*rim-crease*.55);
        }
      }
      if(!g){
        g=mesh(upper?'upper lid':'lower lid',pos,indices,lidMat,color,uv);
      }
      g.attributes.position.array.set(pos);g.computeVertexNormals();
      const normal=g.attributes.normal.array.slice();

      for(let v=0;v<normal.length;v+=3){
        const x=pos[v]-side*X,y=pos[v+1]-Y;
        const nx=x/(rx*rx),ny=y/(ry*ry),nz=globeZ(x,y)/(rz*rz);
        const length=Math.hypot(nx,ny,nz)||1,row=Math.floor(v/3/(cols+1))/rows;
        const round=(upper ? .42 : .7)*(1-smooth(row));
        let a=(1-round)*normal[v]+round*nx/length,b=(1-round)*normal[v+1]+round*ny/length,c=(1-round)*normal[v+2]+round*nz/length;

        const join=smooth((row-.32)/.58);
        if(join>0){
          const local=side*x,h=spacing;
          const dx=-side*(skinDepth(local+h,y)-skinDepth(local-h,y))/(2*h);
          const dy=-(skinDepth(local,y+h)-skinDepth(local,y-h))/(2*h);
          const scale=join/Math.hypot(dx,dy,1);
          a=a*(1-join)+dx*scale;b=b*(1-join)+dy*scale;c=c*(1-join)+scale;
        }
        const l=Math.hypot(a,b,c)||1;normal[v]=a/l;normal[v+1]=b/l;normal[v+2]=c/l;
      }
      frames.push(new Float32Array(pos));normals.push(normal);
    }
    g.attributes.position.setUsage(THREE.DynamicDrawUsage);g.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    lids.push({g,frames,normals});
    buildLashes(side,upper,frames);
  }
  for(const side of [-1,1]){
    buildSocketBed(side);
    for(const part of ['sclera','iris','cornea'])bowl(side,part);
    buildLid(side,true);buildLid(side,false);
  }
  let elapsed=0,next=2.1+1.6*Math.random(),age=-1,last=-1;
  function pose(amount){
    if(amount===last)return;
    last=amount;blink.value=amount;group.userData.blink=amount;
    const f=amount*levels,a=Math.floor(f),b=Math.min(levels,a+1),blend=f-a;
    for(const {g,frames,normals} of lids){
      for(const [attr,states] of [[g.attributes.position,frames],[g.attributes.normal,normals]]){
        if(!states)continue;
        const out=attr.array,A=states[a],B=states[b];
        if(blend===0)out.set(A);
        else for(let i=0;i<out.length;i++)out[i]=A[i]+(B[i]-A[i])*blend;
        attr.needsUpdate=true;
      }
    }
  }
  pose(0);
  const yaw=[0,0],pitch=[0,0],rotation=new THREE.Matrix4(),angles=new THREE.Euler(0,0,0,'YXZ');
  const fixation=new THREE.Vector2(),nextFixation=new THREE.Vector2();
  let fixationTime=0;
  function step(dt,target,lidRest=0){
    if(!(dt>0))return;
    fixationTime-=dt;
    if(fixationTime<=0){
      nextFixation.set((Math.random()-.5)*.018,(Math.random()-.5)*.011);
      fixationTime=.55+1.45*Math.random();
    }
    const ease=-Math.expm1(-dt*14);
    fixation.lerp(nextFixation,ease);
    for(let i=0;i<2;i++){
      const side=i===0?1:-1;

      const dz=target?target.z-Z:1;
      const dx=target?target.x-side*X*Math.min(1,Math.max(0,dz)/.48):0;
      const dy=target?target.y-Y:0;
      const aimX=THREE.MathUtils.clamp(Math.atan2(dx,dz),-.49,.49);
      const aimY=THREE.MathUtils.clamp(Math.atan2(dy,Math.hypot(dx,dz)),-.27,.32);
      yaw[i]+=(aimX+fixation.x-yaw[i])*ease;
      pitch[i]+=(aimY+fixation.y-pitch[i])*ease;
      rotation.makeRotationFromEuler(angles.set(-pitch[i],yaw[i],0,'YXZ'));
      (i===0?leftTurn:rightTurn).value.setFromMatrix4(rotation);
    }
    group.userData.tracking=!!target;
    group.userData.gazeYaw=(yaw[0]+yaw[1])/2;
    group.userData.gazePitch=(pitch[0]+pitch[1])/2;
    elapsed+=dt;
    if(age<0 && elapsed>=next)age=elapsed-next;
    else if(age>=0)age+=dt;
    if(age>=.265){age=-1;next=elapsed+2.3+3.5*Math.random();}
    const closing=age<0?0:age<.085?smooth(age/.085):age<.103?1:1-smooth((age-.103)/.162);
    pose(lidRest+(1-lidRest)*closing);
  }
  return {group,step,dispose(){for(const g of geometries)g.dispose();for(const m of [white,iris,cornea,lidMat,lining,lashMat])m.dispose();irisMap.dispose();}};
}
