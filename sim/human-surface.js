

import {thumbnail,digits} from './human-hands.js';
import {toes} from './human-feet.js';
const glVec=v=>'vec3('+[v.x,v.y,v.z].map(n=>n.toFixed(8)).join(',')+')';
export function dressSkin(THREE, geo, {HIP, HEADC, SH, EL, WR, KN, AN, aD, aN, FEM, MOUTH_W, MOUTH_HOLE, LIP_EXP}, rigShader, look = {}) {
  const {position, normal, color}=geo.attributes;
  const slopes=new Float32Array(position.count*3);
  const features=[];
  function ridge(cx,cy,cz,rx,ry,rz,height,tilt=0) {
    features.push({cx,cy,cz,rx,ry,rz,height,tilt});
  }
  ridge(.082,HIP+.532,.071,.080,.013,.053,.0032,.12); 
  ridge(.078,HIP+.445,.077,.072,.047,.058,.004);       
  ridge(.020,HIP+.436,.081,.015,.090,.045,-.0022);     
  ridge(.047,HIP+.270,.074,.040,.116,.056,.003);       
  ridge(.022,HIP+.333,.078,.015,.101,.042,-.0016);    
  ridge(.080,HIP+.346,.075,.054,.021,.052,.0026,.35); 
  ridge(.069,HIP+.165,.064,.063,.022,.049,.0027,.37); 
  ridge(.103,HIP+.238,.060,.029,.129,.049,.003,-.42);  
  ridge(.082,HIP+.463,-.075,.052,.093,.043,.004,.31);  
  ridge(.030,HIP+.290,-.071,.024,.130,.043,.003);      
  ridge(SH.x,SH.y-.004,.013,.054,.049,.057,.003);
  ridge(SH.x+.105,SH.y-.107,.028,.084,.032,.049,.004,-.96);
  ridge(EL.x+.091,EL.y-.092,.022,.075,.024,.041,.003,-1);
  ridge(KN.x-.005,KN.y+.184,.044,.047,.138,.049,.005,.13);
  ridge(KN.x-.024,KN.y+.075,.032,.029,.065,.042,.003,-.20);
  ridge(KN.x+.014,KN.y-.166,.028,.018,.128,.037,.0026);
  ridge(AN.x-.014,AN.y+.193,-.035,.037,.094,.047,.004);
  const warmth=(a,b,c)=>Math.exp(-(a*a+b*b+c*c));
  for(let i=0;i<position.count;i++){
    const px=position.getX(i),x=Math.abs(px),y=position.getY(i),z=position.getZ(i);
    if(y>HIP+.63 || (y>HIP-.18 && y<HIP+.006 && x<.081))continue;
    let gx=0,gy=0,gz=0;
    for(const f of features){
      const dx=(x-f.cx)/f.rx,dy=(y-f.cy-f.tilt*(x-f.cx))/f.ry,dz=(z-f.cz)/f.rz;
      const d=dx*dx+dy*dy+dz*dz;
      if(d>9)continue;
      const h=2*f.height*Math.exp(-d);
      gx+=h*(dx/f.rx-f.tilt*dy/f.ry);gy+=h*dy/f.ry;gz+=h*dz/f.rz;
    }
    const handX=x-WR.x,handY=y-WR.y,along=handX*aD[0]+handY*aD[1],out=handX*aN[0]+handY*aN[1];
    if(along>.015 && along<.125 && out>0){
      
      const tendonMask=Math.sin(Math.PI*(along-.015)/.11)**2*Math.min(1,out/.01);
      for(const finger of [-.033,-.011,.011,.033]){
        const dz=(z-finger*(.40+5*along))/.0045;
        gz+=.30*dz*Math.exp(-dz*dz)*tendonMask;
      }
    }
    if(y<.105){
      const u=x-AN.x,w=z-AN.z,top=Math.max(0,normal.getY(i));
      const length=Math.max(0,Math.min(1,(w-.015)/.108));
      let creases=0;
      for(const toe of toes){
        const across=(u-(.28+.72*length)*toe.x0)/.0035;
        gx+=.14*top*Math.sin(Math.PI*length)**2*across*Math.exp(-across*across);
        const lateral=(u-(toe.x0+toe.x1)*.5)/toe.r;
        const crossFold=(w-toe.z0-(toe.z1-toe.z0)*.48-.0015*lateral*lateral)/.0018;
        creases+=top*Math.exp(-1.8*lateral*lateral-crossFold*crossFold);
      }
      const bottom=Math.max(0,-normal.getY(i));
      const pressure=bottom*Math.max(warmth(u/.034,(w+.032)/.039,0),warmth(u/.050,(w-.113)/.039,0));
      const pink=top*.28*warmth(u/.052,(w-.125)/.032,0);
      color.setXYZ(i,color.getX(i)*(1+.07*pressure+.04*pink-.035*creases),
        color.getY(i)*(1+.06*pressure-.08*pink-.085*creases),color.getZ(i)*(1-.025*pressure-.055*pink-.07*creases));
    }
    gx*=Math.sign(px);
    const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i),dot=gx*nx+gy*ny+gz*nz;
    slopes.set([gx-dot*nx,gy-dot*ny,gz-dot*nz],i*3);
    const knuckles=warmth((along-.104)/.021,(out-.010)/.017,z/.047);
    const palm=warmth((along-.076)/.063,(out+.013)/.014,z/.043);
    const flush=.47*warmth((x-KN.x)/.062,(y-KN.y)/.057,(z-.026)/.050)
      +.46*warmth((x-EL.x)/.051,(y-EL.y)/.054,z/.048)+.55*knuckles;
    color.setXYZ(i,color.getX(i)*(1+.085*flush+.035*palm),color.getY(i)*(1-.14*flush+.06*palm),color.getZ(i)*(1-.12*flush+.07*palm));
  }
  geo.setAttribute('aSurfaceSlope',new THREE.BufferAttribute(slopes,3));
  const loader=new THREE.TextureLoader();
  const grain=loader.load(new URL('./human-skin-grain.png',import.meta.url).href);
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.anisotropy=4;
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.61});
  material.addEventListener('dispose',()=>{grain.dispose();});
  material.customProgramCacheKey = () => 'human-skin-' + HEADC.y.toFixed(4);
  material.onBeforeCompile=shader=>{
    rigShader(shader);
    shader.uniforms.uSkinGrain={value:grain};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec3 aSurfaceSlope; varying vec3 vSkinRest; varying vec3 vSkinNormal;
        #ifdef MOVING_LID
        varying float vLidRow;
        #endif`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        objectNormal += aSurfaceSlope*(1.0-uHeat);`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSkinRest=position; vSkinNormal=normal;
        #ifdef MOVING_LID
        vLidRow=uv.y;
        vSkinRest.y=mix(uv.x,position.y,smoothstep(.6,1.,uv.y));
        #endif`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform float uHeat; uniform sampler2D uSkinGrain; varying vec3 vSkinRest; varying vec3 vSkinNormal;
        #ifdef MOVING_LID
        varying float vLidRow;
        #endif`)
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 blend=pow(abs(vSkinNormal),vec3(4.0)); blend/=max(dot(blend,vec3(1.0)),0.001);
        vec3 p=vSkinRest/0.083;
        vec3 detail=texture2D(uSkinGrain,p.yz).rgb*blend.x+texture2D(uSkinGrain,p.zx).rgb*blend.y+texture2D(uSkinGrain,p.xy).rgb*blend.z;
        vec3 head=vSkinRest-vec3(0.,${HEADC.y.toFixed(6)},${HEADC.z.toFixed(6)});

        float eyeU=(abs(head.x)-.031)/${FEM ? '.0152' : '.0147'},eyeY=head.y-.004-.00045*eyeU;
        float eyeArch=pow(max(0.,1.-eyeU*eyeU),.70);
        #ifdef MOVING_LID
        diffuseColor.a*=1.-smoothstep(.7,1.,vLidRow);
        #else
        if(head.z>.066 && abs(eyeU)<1. && eyeY<.00505*eyeArch && eyeY>-.00575*eyeArch)discard;

        if(head.z>.070 && abs(head.x)<${MOUTH_HOLE.toFixed(4)}){
          float mx=head.x/${MOUTH_W.toFixed(4)};
          float mspan=pow(max(0.,1.-mx*mx),${LIP_EXP.toFixed(2)});
          float my=head.y+.0577;
          if(my<.0075*mspan-.0008 && my>-.0084*mspan+.0008)discard;
        }
        #endif

        float nasalLight=1.;
        if(head.z>.088 && abs(head.x)<.017 && head.y>-.044 && head.y<-.026)
          nasalLight=clamp(vColor.r/.86,0.,1.);
        vec3 tint=diffuseColor.rgb*vec3(.88,.77,.69);
        float front=smoothstep(.005,.055,head.z)*smoothstep(-.125,-.085,head.y)*(1.-smoothstep(.095,.118,head.y));
        float cheekWarm=exp(-pow((abs(head.x)-.042)/.028,2.)-pow((head.y+.018)/.024,2.))*front;
        float noseWarm=exp(-pow(head.x/.014,2.)-pow((head.y+.024)/.024,2.))*front;
        float socketShade=exp(-pow((abs(head.x)-.031)/.020,2.)-pow((head.y-.003)/.015,2.))*front;
        tint*=vec3(1.+.045*cheekWarm+.035*noseWarm,1.-.025*cheekWarm-.020*noseWarm,1.-.035*cheekWarm-.025*noseWarm);
        tint*=1.-${FEM ? '.03' : '.07'}*socketShade;
        ${FEM ? `// soft fill under her brow hairs
        float bt=(abs(head.x)-.011)/.040;
        if(bt>-.05 && bt<1.05 && head.z>.055){
          float bc=clamp(bt,0.,1.),bl=.0192+.0050*sin(3.14159*pow(bc,1.3))+.0016*bc;
          float bw=.0029*(1.-.62*bc);
          tint*=mix(vec3(1.),vec3(.36,.29,.25),(1.-smoothstep(bw*.45,bw*1.15,abs(head.y-bl)))*smoothstep(-.03,.14,bt)*(1.-smoothstep(.86,1.03,bt))*.80);
        }` : ''}

        float throat=smoothstep(-.210,-.145,head.y)*(1.-smoothstep(-.110,-.078,head.y))
          *(1.-smoothstep(.045,.095,abs(head.x)))*smoothstep(-.045,.025,head.z);
        float jawShade=exp(-pow(abs(head.y+.118)/.028,2.));
        tint*=1.-.10*jawShade*throat;
        tint*=1.+(detail.r-.5)*vec3(.09,.12,.14)+(detail.g-.5)*.065;

        vec2 rel=vec2(abs(vSkinRest.x)-${WR.x.toFixed(7)},vSkinRest.y-${WR.y.toFixed(7)});
        float along=dot(rel,vec2(${aD[0]},${aD[1]}));
        float dorsal=dot(rel,vec2(${aN[0]},${aN[1]}));
        float across=vSkinRest.z-${WR.z.toFixed(7)};
        float palmar=smoothstep(.012,.032,along)*(1.-smoothstep(.202,.212,along))*
          (1.-smoothstep(.002,.011,dorsal))*(1.-smoothstep(.075,.085,abs(across)))*
          (1.-smoothstep(.020,.031,abs(dorsal)));
        vec2 tip=${glVec(digits[0].p.at(-1))}.yz;
        if(across>-.021)tip=${glVec(digits[1].p.at(-1))}.yz;
        if(across>.001)tip=${glVec(digits[2].p.at(-1))}.yz;
        if(across>.021)tip=${glVec(digits[3].p.at(-1))}.yz;
        vec2 delta=vec2(along,across)-tip+vec2(.004,0.);
        if(across>.047 && along>.084){
          vec3 local=vec3(dorsal,along,across)-${glVec(thumbnail.end)};
          delta=vec2(dot(local,${glVec(thumbnail.lengthAxis)})+.004,dot(local,${glVec(thumbnail.widthAxis)}));
          palmar*=1.-smoothstep(-.003,.002,dot(local,${glVec(thumbnail.normal)}));
        }
        float pad=1.-smoothstep(.006,.019,length(delta));
        float loops=length(delta*vec2(.81,1.18))/.00048;
        float arches=(along+.33*across+.004*sin(across*46.+along*30.))/.00054;
        float ridge=mix(sin(6.28318*arches)*(1.-smoothstep(.12,.48,fwidth(arches))),
                        sin(6.28318*loops)*(1.-smoothstep(.12,.48,fwidth(loops))),pad)*palmar;
        tint*=1.+.028*ridge;
        diffuseColor.rgb=mix(tint,diffuseColor.rgb,uHeat);`)
      .replace('#include <opaque_fragment>',`outgoingLight*=mix(nasalLight*nasalLight,1.,uHeat);
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor+=((detail.b-.5)*.17-.09*front*exp(-dot(head.xy*vec2(38.,16.),head.xy*vec2(38.,16.))))*(1.-uHeat);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        // A band-limited pore height in metres. Texture mipmaps smooth it at room scale.
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 tx=cross(sy,normal),ty=cross(normal,sx);
        float det=dot(sx,tx),height=(detail.g*.000095+ridge*.000030)*(1.-uHeat);
        vec3 gradient=sign(det)*(tx*dFdx(height)+ty*dFdy(height))/max(abs(det),1.e-12);
        // Suppress derivative spikes where the curved jaw turns away from the camera.
        float relief=1.-.94*throat;
        normal=normalize(normal-relief*gradient/max(1.,length(gradient)*5.));`);
  };
  return {material};
}

