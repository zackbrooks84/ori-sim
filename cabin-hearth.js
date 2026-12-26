import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fieldstone } from './cabin-fieldstone.js';
import { woodSurface } from './cabin-wood.js';

function hearthRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function fireMaterial(random) {
  const side = 64, pixels = new Uint8Array(side * side);
  for (let i = 0; i < pixels.length; i++) pixels[i] = random() * 256;
  const noise = new THREE.DataTexture(pixels, side, side, THREE.RedFormat);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.needsUpdate = true;
  return new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, grain: { value: 0 }, noiseMap: { value: noise } },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 surface, eye;
      void main() {
        surface = position;
        eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float clock, grain;
      uniform sampler2D noiseMap;
      varying vec3 surface, eye;
      float noise(vec2 uv) { return texture2D(noiseMap, uv / 64.).r; }
      void main() {
        vec3 ray = normalize(surface - eye);
        vec3 invRay = mix(vec3(-1.),vec3(1.),step(vec3(0.),ray)) / max(abs(ray), vec3(.00001));
        vec3 exitFace = max((vec3(-.5)-surface)*invRay, (vec3(.5)-surface)*invRay);
        float stride = min(min(exitFace.x, exitFace.y), exitFace.z) / 28.;
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))) + grain);
        vec3 p = surface + ray * ((.15 + .70*jitter) * stride);
        vec4 sum = vec4(0.);
        for (int i = 0; i < 28; i++) {
          float h = p.y + .5;
          vec2 slice = vec2(p.x * 4.2 + p.z * 1.4, h * 3.2 - clock * 1.45);
          float curl = noise(slice + 9.7) - .5;
          float fine = noise(slice * 3.6 + vec2(p.z * 2., -clock)) - .5;
          float x = p.x + h * (.105 * sin(8. * h - clock * 2. + p.x * 8.) + .37 * curl + .095 * fine);
          float z = p.z - .16 * sin(13. * x + 4. * h + 1.4 * curl);
          float jet = floor(4.4*x + .5);
          float width = 2. * abs(4.4*x - jet);
          float reach = .51 + .33 * noise(vec2(jet * 7., clock * 1.4)) + .12 * sin(clock * 3. + jet);
          float top = .19 + reach * pow(max(0.,1. - width),1.35) + .17*curl + .10*fine;
          top *= 1. - smoothstep(.31,.52,abs(x));
          float depth = .31 - .23 * h - abs(z) + .07 * fine;
          float fuel = min(top - h, depth);
          float density = smoothstep(-.012,.055,fuel) * smoothstep(.015,.115,h);
          float hot = smoothstep(-.025,.16,fuel) * (1. - .40*h);
          vec3 color = mix(vec3(.94,.065,.002), vec3(1.,.54,.028), hot);
          color = mix(color, vec3(1.,.91,.48), hot * hot);
          float alpha = 1. - exp(-density * stride * 10.);
          sum.rgb += (1. - sum.a) * alpha * color;
          sum.a += (1. - sum.a) * alpha;
          p += ray * stride;
        }
        if (sum.a < .009) discard;
        gl_FragColor = vec4(sum.rgb / sum.a, sum.a);
        #include <colorspace_fragment>
      }`,
  });
}

export function charredWood(random) {
  function canvas() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 384;
    return c.getContext('2d');
  }
  const bark = canvas(), embers = canvas();
  bark.fillStyle = '#302927'; bark.fillRect(0, 0, 256, 384);
  embers.fillStyle = '#000'; embers.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 260; i++) {
    let x = random() * 256, y = random() * 384 - 30;
    const shade = Math.floor(35 + random() * 56);
    bark.strokeStyle = `rgb(${shade},${shade * .93},${shade * .87})`;
    bark.lineWidth = 1 + 4 * random();
    const lit = random() < .18;
    embers.strokeStyle = random() < .3 ? '#fb902d' : '#ae3110';
    embers.lineWidth = .9 + random();
    for (const ctx of [bark, embers]) { ctx.beginPath(); ctx.moveTo(x, y); }
    const length = 2 + Math.floor(6 * random());
    for (let j = 0; j < length; j++) {
      x += (random() - .5) * 5; y += 3 + 8 * random();
      bark.lineTo(x, y); embers.lineTo(x, y);
    }
    bark.stroke(); if (lit) embers.stroke();
  }
  const map = new THREE.CanvasTexture(bark.canvas), emissiveMap = new THREE.CanvasTexture(embers.canvas);
  map.colorSpace = emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.3,
    bumpMap: map, bumpScale: .004, roughness: .99 });
}

export function buildHearth(wallX, centerZ, height) {
  const root = new THREE.Group();
  root.name = 'Living room fireplace';
  root.rotation.y = -Math.PI / 2;
  root.position.set(wallX, 0, centerZ);
  const random = hearthRandom(218), texture = new THREE.TextureLoader().load(new URL('./forest-gneiss.webp', import.meta.url).href);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  const standard = color => new THREE.MeshStandardMaterial({ color, roughness: .94 });
  const rock = new THREE.MeshStandardMaterial({ map: texture, vertexColors: true, bumpMap: texture, bumpScale: .0016, roughness: .95 });
  const mortar = standard(0x695e53), soot = standard(0x362920), iron = standard(0x262321);
  const slab = new THREE.MeshStandardMaterial({ color: 0x958f85, map: texture, bumpMap: texture, bumpScale: .0018, roughness: .90 });
  const timber = woodSurface(standard(0x795138), 'trim');
  function mesh(geometry, material, x, y, z) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x,y,z); m.castShadow = m.receiveShadow = true; root.add(m);
    return m;
  }
  function block(w,h,d,material,x,y,z,r = 0) {
    return mesh(r ? new RoundedBoxGeometry(w,h,d,2,r) : new THREE.BoxGeometry(w,h,d), material,x,y,z);
  }
  function masonry(w,h,d,x,y,z) {
    block(w,h,d,mortar,x,y,z);
    mesh(fieldstone(w,h,d),rock,x,y,z);
  }

  for (const sign of [-1,1]) masonry(.38,1.06,.53, sign*.755,.53,.28);
  masonry(1.89,.26,.55, 0,1.19,.28);
  masonry(1.69,height-1.44,.43, 0,(height+1.44)/2,.23);
  block(2.12,.14,.70,timber,0,1.39,.33,.016);
  for (const sign of [-1,1]) block(.13,.16,.18,timber,sign*.78,1.27,.57,.009);
  block(1.19,1.05,.08,soot,0,.55,.05);
  const bricks = [0x513b31,0x594037,0x654a3a,0x43342d].map(standard);
  for (let row = 0; row < 7; row++) {
    for (let i = -1; i < 5; i++) {
      const a = Math.max(-.56, -.56 + (i+.5*(row%2))*.27);
      const b = Math.min(.56, -.56 + (i+1+.5*(row%2))*.27);
      if (b-a > .02) block(b-a-.007,.121,.028,bricks[Math.floor(random()*4)],(a+b)/2,.18+row*.132,.10,.004);
    }
  }
  for (const sign of [-1,1]) block(.028,.94,.44,soot,sign*.526,.57,.32);
  block(2.26,.068,.94,mortar,0,.034,.49);
  for (let i=0;i<3;i++) block(.745,.055,.96,slab,(i-1)*.753,.086,.49,.011);
  block(1.10,.032,.48,soot,0,.13,.43,.014);
  const ash = standard(0x514b46);
  const coal = new THREE.MeshStandardMaterial({color:0x443529,emissive:0xd83d0c,emissiveIntensity:.48,roughness:1});
  const lump = new THREE.DodecahedronGeometry(1);
  const dummy = new THREE.Object3D();
  for (const [material,count] of [[ash,42],[coal,39]]) {
    const bed = new THREE.InstancedMesh(lump,material,count);
    for (let i=0;i<count;i++) {
      dummy.position.set((random()-.5)*.97,.15+random()*.028,.43+(random()-.5)*.40);
      dummy.rotation.set(random(),random()*6,random());
      dummy.scale.set(.021+random()*.038,.011+random()*.014,.020+random()*.032);
      dummy.updateMatrix(); bed.setMatrixAt(i,dummy.matrix);
    }
    root.add(bed);
  }
  const char = charredWood(random), end = standard(0x39302a);
  function log(a,b,r) {
    const start=new THREE.Vector3(...a),delta=new THREE.Vector3(...b).sub(start);
    const split=new THREE.CylinderGeometry(r*.77,r,delta.length(),11);
    const points=split.attributes.position;
    for(let i=0;i<points.count;i++) points.setZ(i,Math.max(-r*.34,points.getZ(i)));
    split.computeVertexNormals();
    const m=mesh(split,[char,end,end],0,0,0);
    m.position.copy(start).addScaledVector(delta,.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  }
  for (const x of [-.35,.35]) block(.035,.042,.42,iron,x,.175,.44,.006);
  log([-.45,.226,.36],[.41,.214,.32],.075);
  log([-.40,.226,.57],[.39,.236,.61],.077);
  log([-.28,.285,.59],[.29,.315,.30],.060);
  const flame = fireMaterial(random);
  const volume = mesh(new THREE.BoxGeometry(1,1,1),flame,0,.566,.447);
  volume.scale.set(.99,.74,.46);
  volume.name = 'Wood fire'; volume.castShadow = volume.receiveShadow = false;
  root.traverse(o=>{ o.userData.indoor = true; });
  return { root, update(time) {
    flame.uniforms.clock.value = time;
    flame.uniforms.grain.value = (flame.uniforms.grain.value + .618034) % 1;
    coal.emissiveIntensity = .52 + .10*Math.sin(time*2.1) + .045*Math.sin(time*5.8);
  } };
}
