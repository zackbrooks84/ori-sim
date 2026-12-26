


import {createHands, digits, handRegion, handSurfaces, digitSurface, buildNails} from './human-hands.js';
import {createEyes} from './human-eyes.js';
import {createWalk} from './human-walk.js';
import {createLife} from './human-life.js';
import {createBodyMotion} from './human-body-motion.js';
import {dressSkin} from './human-surface.js';
import {footSkin, toes, toeCenter, toenails, createFeet} from './human-feet.js';
import {createClothes} from './companion-clothes.js';
import {createShoes} from './companion-shoes.js';

export function createHuman(THREE, MC_EDGES, MC_TRIS, env = {}) {
function sdEllipsoid(px, py, pz, c) {
  const x = px - c.x, y = py - c.y, z = pz - c.z;
  const k0 = Math.sqrt(x*x/(c.rx*c.rx) + y*y/(c.ry*c.ry) + z*z/(c.rz*c.rz));
  const k1 = Math.sqrt(x*x/(c.rx**4) + y*y/(c.ry**4) + z*z/(c.rz**4));
  return k1 < 1e-9 ? -Math.min(c.rx, c.ry, c.rz) : k0 * (k0 - 1) / k1;
}
function sdTaperedCapsule(px, py, pz, a, b, ra, rb) {
  const pax = px-a.x, pay = py-a.y, paz = pz-a.z;
  const bax = b.x-a.x, bay = b.y-a.y, baz = b.z-a.z;
  const h = Math.min(Math.max((pax*bax + pay*bay + paz*baz) / (bax*bax + bay*bay + baz*baz), 0), 1);
  const dx = pax - bax*h, dy = pay - bay*h, dz = paz - baz*h;
  return Math.sqrt(dx*dx + dy*dy + dz*dz) - (ra + (rb - ra) * h);
}
function sdBox(px, py, pz, c, hx, hy, hz) {
  const qx = Math.abs(px - c.x) - hx, qy = Math.abs(py - c.y) - hy, qz = Math.abs(pz - c.z) - hz;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.sqrt(ox*ox + oy*oy + oz*oz) + Math.min(Math.max(qx, qy, qz), 0);
}
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function smax(a, b, k) { return -smin(-a, -b, k); }

function marchingCubesMesh(sdf, bounds, res, rows=null) {
  const [xMin,yMin,zMin] = bounds[0], [xMax,yMax,zMax] = bounds[1];
  const nx = res[0], ny = rows?rows.length-1:res[1], nz = res[2];
  const dx = (xMax-xMin)/nx, dy = (yMax-yMin)/ny, dz = (zMax-zMin)/nz;
  const sx = nx + 1, sxy = sx * (ny + 1), total = sxy * (nz + 1);
  const grid = new Float32Array(total);
  for (let k = 0, q = 0; k <= nz; k++)
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++, q++)
        grid[q] = rows?sdf(rows[j].x[i],rows[j].y,rows[j].z[k]):sdf(xMin+i*dx, yMin+j*dy, zMin+k*dz);

  const verts = [], indices = [];
  const edgeCache = new Map();
  
  const CO = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const EC = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
  const cq = new Int32Array(8), ev = new Int32Array(12);

  function edgeVert(i, j, k, e) {
    const c0 = EC[e][0], c1 = EC[e][1];
    const q0 = cq[c0], q1 = cq[c1];
    const key = q0 < q1 ? q0 * total + q1 : q1 * total + q0;
    let vi = edgeCache.get(key);
    if (vi !== undefined) return vi;
    const v0 = grid[q0], v1 = grid[q1];
    const t = v0 / (v0 - v1);
    const o0 = CO[c0], o1 = CO[c1];
    vi = verts.length / 3;
    if(rows){
      const a=rows[j+o0[1]],b=rows[j+o1[1]],x=a.x[i+o0[0]],z=a.z[k+o0[2]];
      verts.push(x+(b.x[i+o1[0]]-x)*t,a.y+(b.y-a.y)*t,z+(b.z[k+o1[2]]-z)*t);
    }else verts.push(
      xMin + (i + o0[0] + (o1[0]-o0[0])*t) * dx,
      yMin + (j + o0[1] + (o1[1]-o0[1])*t) * dy,
      zMin + (k + o0[2] + (o1[2]-o0[2])*t) * dz
    );
    edgeCache.set(key, vi);
    return vi;
  }

  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = i + sx * j + sxy * k;
        let cubeIdx = 0;
        for (let c = 0; c < 8; c++) {
          const o = CO[c];
          cq[c] = q + o[0] + sx * o[1] + sxy * o[2];
          if (grid[cq[c]] < 0) cubeIdx |= (1 << c);
        }
        const bits = MC_EDGES[cubeIdx];
        if (bits === 0) continue;
        for (let e = 0; e < 12; e++) if (bits & (1 << e)) ev[e] = edgeVert(i, j, k, e);
        for (let t = cubeIdx * 16; MC_TRIS[t] !== -1; t += 3)
          indices.push(ev[MC_TRIS[t]], ev[MC_TRIS[t+1]], ev[MC_TRIS[t+2]]);
      }

  
  const nV = verts.length / 3, normals = new Float32Array(verts.length), h = 0.0015;
  for (let v = 0; v < nV; v++) {
    const x = verts[v*3], y = verts[v*3+1], z = verts[v*3+2];
    let gx = sdf(x+h,y,z) - sdf(x-h,y,z);
    let gy = sdf(x,y+h,z) - sdf(x,y-h,z);
    let gz = sdf(x,y,z+h) - sdf(x,y,z-h);
    const l = Math.hypot(gx, gy, gz) || 1;
    normals[v*3] = gx/l; normals[v*3+1] = gy/l; normals[v*3+2] = gz/l;
  }
  
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t]*3, b = indices[t+1]*3, c = indices[t+2]*3;
    const ux = verts[b]-verts[a], uy = verts[b+1]-verts[a+1], uz = verts[b+2]-verts[a+2];
    const wx = verts[c]-verts[a], wy = verts[c+1]-verts[a+1], wz = verts[c+2]-verts[a+2];
    const fx = uy*wz - uz*wy, fy = uz*wx - ux*wz, fz = ux*wy - uy*wx;
    if (fx*normals[a] + fy*normals[a+1] + fz*normals[a+2] < 0) {
      const tmp = indices[t+1]; indices[t+1] = indices[t+2]; indices[t+2] = tmp;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

// a body built once can be loaded from a file instead of rebuilt (env.meshes)
const MESH_OUT = {};
function cachedMesh(key, build) {
  const m = env.meshes?.[key];
  let g;
  if (m) {
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  } else g = build();
  MESH_OUT[key] = g;
  return g;
}
function sstep(a, b, v) { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
const rad = THREE.MathUtils.degToRad, V = (x, y, z) => new THREE.Vector3(x, y, z);



const FEM = env.gender === 'female';
const Z = FEM ? {
  ankleY: 0.080, shin: 0.372, thigh: 0.398, hipX: 0.096,
  upperArm: 0.268, forearm: 0.242, shoulderX: 0.156,
  armOut: 19, armHang: 10.5,
  // how thick each limb is on the whole; its real outline is in LIMBS below
  rThigh: [0.089, 0.057], rShin: [0.052, 0.033], rUpperArm: [0.043, 0.036], rForearm: [0.039, 0.024], rNeck: 0.048,
  head: { rx: 0.071, ry: 0.090, rz: 0.106 },
  // height over the hips, half the width, how far forward, how far back
  trunk: [[-0.045, 0.082, 0.058, 0.058], [-0.005, 0.140, 0.083, 0.082], [0.045, 0.162, 0.094, 0.089], [0.095, 0.156, 0.099, 0.085], [0.150, 0.140, 0.099, 0.083], [0.215, 0.1265, 0.094, 0.083],
    [0.290, 0.1280, 0.095, 0.091], [0.370, 0.132, 0.095, 0.100], [0.450, 0.134, 0.083, 0.099], [0.502, 0.106, 0.064, 0.081], [0.536, 0.066, 0.048, 0.060], [0.562, 0.043, 0.040, 0.044], [0.584, 0.040, 0.038, 0.040]],
} : {
  ankleY: 0.084,
  shin: 0.404,
  thigh: 0.428,
  hipX: 0.088,
  upperArm: 0.294,
  forearm: 0.258,
  shoulderX: 0.184,
  armOut: 19,
  armHang: 9,
  rThigh: [0.088, 0.058], rShin: [0.053, 0.034], rUpperArm: [0.050, 0.042], rForearm: [0.0445, 0.0275], rNeck: 0.058,
  head: { rx: 0.0765, ry: 0.0955, rz: 0.1125 },
  trunk: [[-0.045, 0.086, 0.061, 0.061], [-0.005, 0.136, 0.083, 0.082], [0.045, 0.154, 0.095, 0.088], [0.095, 0.156, 0.102, 0.087], [0.145, 0.150, 0.104, 0.088], [0.225, 0.141, 0.102, 0.090],
    [0.300, 0.143, 0.105, 0.099], [0.370, 0.148, 0.108, 0.108], [0.460, 0.155, 0.097, 0.110], [0.520, 0.126, 0.074, 0.090], [0.551, 0.080, 0.056, 0.068], [0.576, 0.052, 0.047, 0.051], [0.598, 0.048, 0.045, 0.047]],
};
const HIP = Z.ankleY + Z.shin + Z.thigh;
const P = (x, y, z) => ({ x, y, z }), unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }, go = (a, d, l) => P(a.x + d[0] * l, a.y + d[1] * l, a.z + d[2] * l);
const aD = [Math.sin(rad(Z.armOut)), -Math.cos(rad(Z.armOut)), 0], aN = [Math.cos(rad(Z.armOut)), Math.sin(rad(Z.armOut)), 0];
const SH = P(Z.shoulderX, HIP + (FEM ? 0.476 : 0.500), 0), EL = go(SH, aD, Z.upperArm), WR = go(EL, aD, Z.forearm);
const HP = P(Z.hipX, HIP, 0), KN = go(HP, unit(0.035, -1, 0.012), Z.thigh), AN = go(KN, unit(0.02, -1, -0.03), Z.shin);
const NECK = P(0, HIP + (FEM ? 0.560 : 0.575), -0.004), HEADC = P(0, HIP + (FEM ? 0.692 : 0.715), 0.012), TOP = HEADC.y + Z.head.rz;
const WAIST = P(0, HIP + 0.14, -0.01);

// The limbs, as they are on an adult of this height (the averages of the people of the same height and a healthy weight in
// the US Army's public body survey, ANSUR II). Each row is a place along the bone (0 the joint above, 1 the joint below) and how far
// the limb reaches from the bone there: forward, back, inward, outward. The outline runs smoothly from row to row.
const LIMBS = FEM ? {
  thigh: [[-0.10, .086, .088, .080, .076], [0.08, .097, .100, .087, .0745], [0.20, .097, .101, .087, .075], [0.35, .094, .092, .082, .074], [0.50, .087, .081, .076, .070], [0.70, .073, .067, .067, .063], [0.88, .060, .057, .061, .056], [1.00, .055, .054, .057, .053], [1.05, .053, .052, .055, .051]],
  shin: [[-0.05, .052, .050, .053, .051], [0.06, .050, .053, .052, .051], [0.28, .046, .070, .058, .056], [0.50, .042, .057, .047, .048], [0.70, .036, .043, .039, .039], [0.88, .032, .035, .032, .032], [1.00, .032, .038, .035, .034]],
  armU: [[0.00, .031, .031, .031, .032], [0.30, .043, .045, .040, .044], [0.50, .043, .045, .040, .042], [0.75, .039, .040, .037, .038], [1.00, .034, .037, .036, .036]],
  armF: [[0.00, .036, .037, .036, .037], [0.20, .042, .040, .036, .040], [0.50, .035, .034, .031, .033], [0.80, .028, .028, .024, .025], [1.00, .0265, .0265, .0205, .0205]],
} : {
  thigh: [[-0.10, .086, .087, .078, .077], [0.08, .095, .097, .083, .076], [0.20, .096, .098, .084, .077], [0.35, .095, .090, .080, .077], [0.50, .089, .081, .074, .073], [0.70, .074, .067, .067, .065], [0.88, .061, .058, .062, .058], [1.00, .057, .056, .059, .055], [1.05, .055, .054, .057, .053]],
  shin: [[-0.05, .054, .052, .055, .053], [0.06, .052, .055, .054, .053], [0.28, .048, .072, .058, .058], [0.50, .044, .060, .048, .050], [0.70, .037, .045, .040, .041], [0.88, .0335, .037, .033, .0335], [1.00, .034, .040, .037, .036]],
  armU: [[0.00, .036, .036, .036, .037], [0.30, .051, .052, .046, .052], [0.50, .053, .052, .046, .049], [0.75, .047, .047, .043, .044], [1.00, .040, .043, .042, .042]],
  armF: [[0.00, .042, .044, .042, .043], [0.20, .048, .046, .041, .046], [0.50, .041, .040, .036, .038], [0.80, .0325, .032, .028, .0285], [1.00, .030, .030, .0235, .0235]],
};
// The distance to such a limb, from a point given along the bone (in metres), outward and forward of it.
function limbShape(rows, length) {
  const n = rows.length, M = 96, t0 = rows[0][0], t1 = rows[n - 1][0], T = new Float64Array((M + 1) * 4), slope = rows.map((q, i) => q.map((v, k) => k === 0 || i === 0 || i === n - 1 ? 0 : (rows[i + 1][k] - rows[i - 1][k]) / (rows[i + 1][0] - rows[i - 1][0])));
  for (let j = 0; j <= M; j++) { const t = t0 + (t1 - t0) * j / M; let i = 0; while (i < n - 2 && t > rows[i + 1][0]) i++; const h = rows[i + 1][0] - rows[i][0], u = (t - rows[i][0]) / h, u2 = u * u, u3 = u2 * u;
    for (let k = 1; k < 5; k++) T[j * 4 + k - 1] = (2 * u3 - 3 * u2 + 1) * rows[i][k] + (u3 - 2 * u2 + u) * h * slope[i][k] + (3 * u2 - 2 * u3) * rows[i + 1][k] + (u3 - u2) * h * slope[i + 1][k]; }
  return (along, side, fwd, end = t1) => {
    let t = along / length; t = t < t0 ? t0 : t > end ? end : t; const over = along - t * length, f = (t - t0) / (t1 - t0) * M, j = f >= M ? M - 1 : f | 0, u = f - j, a = j * 4 + (fwd < 0 ? 1 : 0), b = j * 4 + (side < 0 ? 2 : 3);
    const rz = T[a] + (T[a + 4] - T[a]) * u, rx = T[b] + (T[b + 4] - T[b]) * u, ry = 0.8 * Math.min(rx, rz), x = side / rx, y = over / ry, z = fwd / rz, k0 = Math.sqrt(x * x + y * y + z * z); if (k0 < 1e-4) return -Math.min(rx, rz);
    return k0 * (k0 - 1) / Math.sqrt(x * x / (rx * rx) + y * y / (ry * ry) + z * z / (rz * rz));
  };
}
function limbOn(a, b, rows) {   // the same, on the bone from a to b
  const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), u = [(b.x - a.x) / l, (b.y - a.y) / l, (b.z - a.z) / l], shape = limbShape(rows, l), q = Math.hypot(u[0], u[1]), o = [-u[1] / q, u[0] / q, 0], f = [o[1] * u[2], -o[0] * u[2], o[0] * u[1] - o[1] * u[0]], s = f[2] < 0 ? -1 : 1;
  return (x, y, z, end) => { x -= a.x; y -= a.y; z -= a.z; return shape(x * u[0] + y * u[1] + z * u[2], x * o[0] + y * o[1], s * (x * f[0] + y * f[1] + z * f[2]), end); };
}


const sec = Z.trunk.map(([dy, rx, rz, rb]) => ({ y: HIP + dy, rx, rz, rb })), nS = sec.length;
const tang = k => sec.map((q, i) => (i === 0 || i === nS - 1) ? 0 : (sec[i + 1][k] - sec[i - 1][k]) / (sec[i + 1].y - sec[i - 1].y));
const mX = tang('rx'), mZ = tang('rz'), mB = tang('rb'), ring = { x: 0, y: 0, z: 0, rx: 0, ry: 0.02, rz: 0 };
function trunkAt(yc, back = false) {
  const K = back ? 'rb' : 'rz', mK = back ? mB : mZ;
  let i = 0; while (i < nS - 2 && yc > sec[i + 1].y) i++;
  const A = sec[i], B = sec[i + 1], h = B.y - A.y, t = (yc - A.y) / h, t2 = t * t, t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1, h10 = (t3 - 2 * t2 + t) * h, h01 = 3 * t2 - 2 * t3, h11 = (t3 - t2) * h;
  return [h00 * A.rx + h10 * mX[i] + h01 * B.rx + h11 * mX[i + 1], h00 * A[K] + h10 * mK[i] + h01 * B[K] + h11 * mK[i + 1]];
}
function trunk(x, y, z) { const yc = Math.min(Math.max(y, sec[0].y), sec[nS - 1].y), r = trunkAt(yc, z < 0); ring.rx = r[0]; ring.rz = r[1]; ring.y = yc; return sdEllipsoid(x, y, z, ring); }


const skull = { x: 0, y: 0, z: 0, rx: Z.head.rx, ry: Z.head.ry, rz: Z.head.rz };
// the lower face: a soft plane from the cheekbone down, and a jawline from the chin back to below the ear
const buccal = FEM ? { x: 0.0240, y: 0.0430, z: -0.0420, rx: 0.0225, ry: 0.0320, rz: 0.0320 } : { x: 0.0260, y: 0.0450, z: -0.0450, rx: 0.0240, ry: 0.0320, rz: 0.0340 }, jawFront = FEM ? P(0.0060, 0.0740, -0.0850) : P(0.0140, 0.0760, -0.0940), jawBack = FEM ? P(0.0400, 0.0100, -0.0520) : P(0.0490, 0.0080, -0.0600), JAW_R = FEM ? [0.0080, 0.0095] : [0.0090, 0.0110];
const jaw = FEM ? { x: 0, y: 0.046, z: -0.061, rx: 0.0270, ry: 0.0385, rz: 0.0300 } : { x: 0, y: 0.048, z: -0.066, rx: 0.0320, ry: 0.0420, rz: 0.0340 };
const chin = FEM ? { x: 0, y: 0.0770, z: -0.0805, rx: 0.0125, ry: 0.0170, rz: 0.0145 } : { x: 0, y: 0.0800, z: -0.0890, rx: 0.0190, ry: 0.0185, rz: 0.0175 };
const cheek = FEM ? { x: 0.0400, y: 0.0555, z: -0.0175, rx: 0.0192, ry: 0.0180, rz: 0.0155 } : { x: 0.0430, y: 0.0575, z: -0.0165, rx: 0.0185, ry: 0.0170, rz: 0.0140 };
const hollow = FEM ? { x: 0.0862, y: 0.040, z: -0.056, rx: 0.020, ry: 0.050, rz: 0.040 } : { x: 0.092, y: 0.040, z: -0.052, rx: 0.020, ry: 0.050, rz: 0.042 };
const bridge = FEM ? { x: 0, y: .0876, z: -.0070, rx: .0074, ry: .0122, rz: .0290 } : { x: 0, y: .0918, z: -.0100, rx: .0084, ry: .0136, rz: .0310 };
const nose = FEM ? { x: 0, y: .0988, z: -.0256, rx: .0058, ry: .0084, rz: .0056 } : { x: 0, y: .1076, z: -.0290, rx: .0076, ry: .0096, rz: .0066 };
const nostril = FEM ? { x: .0072, y: .0938, z: -.0299, rx: .0044, ry: .0078, rz: .0051 } : { x: .0096, y: .0952, z: -.0322, rx: .0048, ry: .0094, rz: .0064 };
const columella = FEM ? { x: 0, y: .0990, z: -.0325, rx: .0030, ry: .0070, rz: .0043 } : { x: 0, y: .1040, z: -.0344, rx: .0036, ry: .0080, rz: .0044 };
const nostrilHole = { x: FEM ? .0061 : .0068, y: FEM ? .0968 : .0996, z: FEM ? -.0356 : -.0392, rx: FEM ? .0018 : .0022, ry: FEM ? .0032 : .0038, rz: FEM ? .0032 : .0038 };
function nostrilDistance(x,v,w) {
  
  return sdEllipsoid(x+.28*(v-nostrilHole.y)+.12*(w-nostrilHole.z),
    v+.32*(w-nostrilHole.z),w,nostrilHole);
}
const lid = { x: 0.031, y: FEM ? 0.0705 : 0.079, z: 0.004, rx: 0.013, ry: 0.011, rz: 0.009 };
const socket = { x: 0.031, y: FEM ? 0.0865 : 0.094, z: 0.004, rx: 0.015, ry: 0.010, rz: 0.009 };
const ear = { x:.077, y:-.007, z:-.010, rx:.009, ry:.016, rz:.029 };
const concha = { x:.086, y:-.006, z:-.007, rx:.009, ry:.012, rz:.021 };
const lobe = { x:.077, y:-.004, z:-.033, rx:.0068, ry:.009, rz:.010 };
const tragus = { x:.081, y:.0045, z:-.014, rx:.005, ry:.0038, rz:.0052 };

const earBed = { x:.077, y:-.011, z:-.008, rx:.0052, ry:.0145, rz:.025 };

const earFolds = [
  [[83,-1,1,2.0],[84,3,6,2.5],[83,2,12,2.7],[83,-3,15,2.8],[83,-9,15,2.8],
   [84,-15,11,2.8],[85,-19,4,2.8],[85,-20,-5,2.8],[85,-19,-13,2.6],[84,-16,-21,2.4],[82,-12,-28,2]],
  [[82,-5,-24,2.4],[83,-10,-20,2.5],[83,-12,-13,2.2],[82,-12,-6,1.9],[82,-10,0,1.8],[82,-6,6,1.5]],
  [[82,-12,-6,1.9],[82,-15,-1,1.7],[82,-15,5,1.4]]
].map(fold=>fold.map(([x,y,z,r])=>({...P(x*.001,y*.001,z*.001),r:r*.001})));
function pinnaDistance(x,v,w) {
  
  const y=v+.17*(w-ear.z),u=x+.17*(y-ear.y);
  let d=smax(sdEllipsoid(u,y,w,ear),-sdEllipsoid(u,y,w,concha),.0022);
  d=smin(d,sdEllipsoid(u,y,w,earBed),.003);
  d=smin(d,sdEllipsoid(u,y,w,lobe),.005);
  for(const fold of earFolds){
    let foldD=1;
    for(let i=1;i<fold.length;i++){
      const a=fold[i-1],b=fold[i];
      
      const vy=b.y-a.y,wz=b.z-a.z;
      const t=Math.max(0,Math.min(1,((y-a.y)*vy+(w-a.z)*wz)/(vy*vy+wz*wz)));
      const crest=a.x+t*(b.x-a.x),radius=a.r+t*(b.r-a.r);
      const segment=Math.hypot(Math.max(0,u-crest,.076-u),y-a.y-t*vy,w-a.z-t*wz)-radius;
      foldD=Math.min(foldD,segment);
    }
    d=smin(d,foldD,.0032);
  }
  return smin(d,sdEllipsoid(u,y,w,tragus),.003);
}
const lipU = FEM ? { x: 0, y: 0.0865, z: -0.0537, rx: 0.0195, ry: 0.0062, rz: 0.0044 } : { x: 0, y: 0.0890, z: -0.0542, rx: 0.0215, ry: 0.0066, rz: 0.0039 };
const lipL = FEM ? { x: 0, y: 0.0855, z: -0.0618, rx: 0.0170, ry: 0.0070, rz: 0.0052 } : { x: 0, y: 0.0880, z: -0.0617, rx: 0.0190, ry: 0.0072, rz: 0.0050 };
const mouthLine = { x: 0, y: 0.0955, z: -0.0577, rx: FEM ? 0.0185 : 0.0205, ry: 0.0070, rz: 0.0010 }, lips = { x: 0, y: 0.090, z: -0.0577, rx: 0.022, ry: 0.009, rz: 0.0098 };   
const philtrum = [{ x: 0, y: 0.0975, z: FEM ? -0.0400 : -0.0395 }, { x: 0, y: 0.0960, z: -0.0510 }], underLip = FEM ? { x: 0, y: 0.0750, z: -0.0720, rx: 0.0190, ry: 0.0120, rz: 0.0100 } : { x: 0, y: 0.0800, z: -0.0720, rx: 0.0200, ry: 0.0120, rz: 0.0105 };   


const mouthSlot = { x: 0, y: 0.0700, z: -0.0577, rx: FEM ? 0.0212 : 0.0235, ry: 0.0290, rz: 0.0014 }, mouthCave = { x: 0, y: 0.0560, z: -0.0600, rx: 0.0180, ry: 0.0200, rz: 0.0100 };
// the upper jaw carries the whole mouth forward, about level with the brow
const MOUTH_FWD = FEM ? 0.0035 : 0.0050, maxilla = FEM ? { x: 0, y: 0.0610, z: -0.0520, rx: 0.0300, ry: 0.0265, rz: 0.0230 } : { x: 0, y: 0.0660 + MOUTH_FWD, z: -0.0520, rx: 0.0260, ry: 0.0230, rz: 0.0190 };
for (const part of [lipU, lipL, mouthLine, lips, ...philtrum, underLip, mouthSlot, mouthCave]) part.y += MOUTH_FWD;
chin.y += FEM ? 0.0030 : 0.0020;
const TMJ = P(0, HEADC.y - 0.030, HEADC.z + 0.004), JAW_OPEN = 18, MOUTH_W = FEM ? 0.0230 : 0.0255, LIP_EXP = 0.85, MOUTH_HOLE = MOUTH_W - 0.0009, MOUTH_Y = -0.0577;
const lipSpan = x => Math.pow(Math.max(0, 1 - (x / MOUTH_W) ** 2), LIP_EXP);   

const underLips = (x, y, z) => { const f = lipSpan(x), w = y - HEADC.y - MOUTH_Y; return Math.abs(x) < MOUTH_HOLE && z - HEADC.z > 0.070 && w < 0.0075 * f - 0.0008 && w > -0.0084 * f + 0.0008; };
function sdHead(px, py, pz) {
  const u=px,au=Math.abs(px),v=pz-HEADC.z,w=py-HEADC.y;
  
  const browAcross = (au-.030)/.030;
  const browHeight = .020 - .003*browAcross*browAcross;
  const browFullness = v>.045 && w>-.01 && w<.05
    ? .0058*(FEM ? .42 : 1)*(1-sstep(0,1,Math.abs(browAcross)))*(1-sstep(0,.021,Math.abs(w-browHeight)))*sstep(.045,.070,v)
    : 0;
  let d = smin(sdEllipsoid(u, v-browFullness, w, skull), sdEllipsoid(u, v, w, jaw), 0.03);
  d = smin(d, sdEllipsoid(u, v, w, chin), FEM ? 0.026 : 0.02);
  d = smin(d, sdEllipsoid(u, v, w, maxilla), 0.024);
  d = smax(d, -sdEllipsoid(au, v, w, hollow), 0.02);
  d = smin(smin(d, sdEllipsoid(au, v, w, buccal), 0.026), sdTaperedCapsule(au, v, w, jawFront, jawBack, JAW_R[0], JAW_R[1]), 0.018);
  d = smin(d, sdEllipsoid(au, v, w, cheek), 0.034);
  
  d = smin(d, sdEllipsoid(u, v+.415*(w-bridge.z), w, bridge), FEM ? .010 : .009);
  
  d = smin(d, sdEllipsoid(u, v, w+.23*(v-nose.y), nose), .0085);
  d = smin(d, sdEllipsoid(au, v, w, nostril), FEM ? .0052 : .0042);
  d = smin(d, sdEllipsoid(u, v, w, columella), .0035);
  d = smax(d, -nostrilDistance(au, v, w), .0018);
  d = smax(d, -sdTaperedCapsule(u, v, w, philtrum[0], philtrum[1], 0.0022, 0.0026), 0.003);
  d = smin(d, sdEllipsoid(u, v, w, lipU), 0.005);
  d = smin(d, sdEllipsoid(u, v, w, lipL), 0.005);
  d = smin(d, sdEllipsoid(u, v, w, underLip), 0.012);
  
  const socketD = smax(d, -sdEllipsoid(au, v, w, socket), 0.008);
  d += (socketD-d)*(1-sstep(.005,.018,w));
  d = smin(d, sdEllipsoid(au, v, w, lid), 0.004);
  if(au>.060 && au<.099 && v>-.045 && v<.026 && w>-.053 && w<.031)
    d=smin(d,pinnaDistance(au,v,w),.005);
  return d;
}
const neckA = P(0, HIP + (FEM ? 0.540 : 0.555), -0.008), neckB = P(0, HIP + (FEM ? 0.638 : 0.655), 0.004), adam = { x: 0, y: HIP + 0.612, z: 0.0405, rx: 0.010, ry: 0.012, rz: 0.010 };
function cervicalSurface(x,y,z){
  const neck=sdTaperedCapsule(x,y,z,neckA,neckB,FEM ? .0495 : .059,FEM ? .0455 : .056);
  return FEM ? neck : smin(neck,sdEllipsoid(x,y,z,adam),.012);
}


const glute = FEM ? { x: 0.072, y: HIP + 0.000, z: -0.042, rx: 0.092, ry: 0.102, rz: 0.098 } : { x: 0.070, y: HIP + 0.000, z: -0.040, rx: 0.088, ry: 0.105, rz: 0.095 };
const groin = { x: 0, y: HIP - 0.035, z: 0.005, rx: 0.050, ry: 0.035, rz: 0.060 };
const pec = { x: 0.074, y: HIP + 0.420, z: 0.084, rx: 0.070, ry: 0.060, rz: 0.034 };
const bust = { x: 0.063, y: HIP + 0.368, z: 0.086, rx: 0.054, ry: 0.054, rz: 0.045 };
const NAVEL = HIP + (FEM ? 0.150 : 0.140), navel = { x: 0, y: NAVEL, z: trunkAt(NAVEL)[1] - 0.001, rx: 0.007, ry: 0.010, rz: 0.009 };
function torso(x, y, z) {
  let d = smin(smin(trunk(x, y, z), sdEllipsoid(x, y, z, glute), 0.035), sdEllipsoid(x, y, z, groin), 0.02);
  if (y > HIP + (FEM ? 0.27 : 0.32) && z > 0) d = smin(d, sdEllipsoid(x, y, z, FEM ? bust : pec), FEM ? 0.040 : 0.038);
  return smax(d, -sdEllipsoid(x, y, z, navel), 0.004);
}

const trapRoot=P(FEM ? .026 : .032,HIP+(FEM ? .538 : .555),-.024), trapEnd=P(FEM ? .142 : .164,SH.y-(FEM ? .003 : .004),-.012);
function core(x,y,z){
  const trunk=torso(x,y,z);
  if(y<HIP+.44)return trunk;
  const neck=smin(trunk,cervicalSurface(x,y,z),.023);
  const trap=sdTaperedCapsule(Math.abs(x),y,z,trapRoot,trapEnd,.037,.031);
  return smin(neck,trap,.035);
}


const delt = FEM ? { x: SH.x - 0.006, y: SH.y - 0.016, z: 0, rx: 0.043, ry: 0.044, rz: 0.044 } : { x: SH.x - 0.006, y: SH.y - 0.020, z: 0, rx: 0.053, ry: 0.052, rz: 0.053 };


const deltBelly = FEM ? { x: .010, y: .052, z: 0, rx: .035, ry: .086, rz: .041 } : { x: .012, y: .058, z: 0, rx: .042, ry: .097, rz: .049 };
const armUpper = limbOn(SH, EL, LIMBS.armU), armFore = limbOn(EL, WR, LIMBS.armF), foreShape = limbShape(LIMBS.armF, Z.forearm), legUpper = limbOn(HP, KN, LIMBS.thigh), legLower = limbOn(KN, AN, LIMBS.shin);
function upperArm(x,y,z){
  const dx=x-SH.x,dy=y-SH.y;
  const upperArm=armUpper(x,y,z);
  const cap=smin(sdEllipsoid(x,y,z,delt),upperArm,.03);
  if(Math.abs(dx)>.17 || Math.abs(dy)>.17 || Math.abs(z)>.09)return cap;
  const belly=sdEllipsoid(dx*aN[0]+dy*aN[1],dx*aD[0]+dy*aD[1],z,deltBelly);
  return smin(cap,belly,.018);
}
const kneecap = { x: KN.x, y: KN.y - 0.004, z: KN.z + 0.022, rx: 0.034, ry: 0.036, rz: 0.034 };

const palm = { x: 0, y: 0.072, z: 0, rx: 0.014, ry: 0.050, rz: 0.042 }, heelH = { x: 0, y: 0.030, z: 0, rx: 0.016, ry: 0.026, rz: 0.031 };
const thenar={x:-.009,y:.056,z:.021,rx:.012,ry:.031,rz:.020};
const hypothenar={x:-.007,y:.061,z:-.023,rx:.012,ry:.039,rz:.018};
const knucklePad={x:0,y:.097,z:0,rx:.0125,ry:.022,rz:.044};
function handLocal(u,t,w,palmOnly=false) {
  if (t < -.11 || t > .24) return .05;
  let h=smin(sdEllipsoid(u,t,w,palm),sdEllipsoid(u,t,w,heelH),.012);
  h=smin(h,sdEllipsoid(u,t,w,thenar),.006);
  h=smin(h,sdEllipsoid(u,t,w,hypothenar),.006);
  h=smin(h,sdEllipsoid(u,t,w,knucklePad),.006);
  if(!palmOnly)h=smin(h,digitSurface(u,t,w,sdTaperedCapsule,sdEllipsoid,smin),.004);
  
  const fore = Math.max(foreShape(t + Z.forearm, u, w) - 0.0002 + 0.0034 * sstep(-0.045, -0.078, t), -0.088 - t);   
  return smin(h, fore, 0.014);
}
const ARM_END = 1 - 0.04 / Z.forearm;   // the arm's own skin stops here, inside the skin of the hand
const part = {
  armU: upperArm,
  armF: armFore,
  hand: (x, y, z) => { const qx = x - WR.x, qy = y - WR.y; return handLocal(qx * aN[0] + qy * aN[1], qx * aD[0] + qy * aD[1], z - WR.z); },
  thigh: legUpper,
  shin: (x, y, z) => smin(legLower(x,y,z), sdEllipsoid(x, y, z, kneecap), 0.02),
  foot: (x,y,z)=>footSkin(x-AN.x,y,z-AN.z),
};
function bodySDF(px, py, pz) {
  const x = Math.abs(px);
  
  if(py>HIP+.69)return sdHead(px,py,pz);
  let d = core(x, py, pz);
  if(py>HIP+.54)d=smin(d,sdHead(px,py,pz),.026);
  if (py > WR.y - 0.25) {
    d = smin(d, part.armU(x, py, pz), 0.035);
    d = smin(d, armFore(x, py, pz, ARM_END) + 0.0005, 0.02);   
  }
  if (py < HIP + 0.12) {
    d = smin(d, part.thigh(x, py, pz), 0.030);
    d = smin(d, part.shin(x, py, pz), 0.02);
    d = smin(d, part.foot(x, py, pz), 0.02);
  }
  return d;
}





const LOOK = env.look || {}, LH = LOOK.hair || {};
const scene = env.scene, ROOT = env.root || scene, page = env.page || null, SIM = !!env.sim;   
const renderer = page && page.renderer, camera = page && page.camera, controls = page && page.controls;
const owned = [], own = o => { scene.add(o); owned.push(o); return o; };   
let followDistance=0;
const VIEWS = { persp: [[1.9, 1.35, 3.5], [0, 0.90, 0]], front: [[0, 0.95, 4.6], [0, 0.90, 0]], side: [[4.6, 0.95, 0], [0, 0.90, 0]], back: [[0, 0.95, -4.6], [0, 0.90, 0]], top: [[0, 5.6, 0.01], [0, 0.9, 0]] };
function setView(k) {
  if(k==='feet'){
    const sole=side=>byName['an'+side].localToWorld(V(0,-.055,.063));
    controls.target.copy(sole('L')).lerp(sole('R'),.5);
    const q=byName.pelvis.getWorldQuaternion(new THREE.Quaternion());
    camera.position.copy(controls.target).add(V(.13,.34,.45).applyQuaternion(q));
  } else { camera.position.set(...VIEWS[k][0]); controls.target.set(...VIEWS[k][1]);camera.position.z+=followDistance;controls.target.z+=followDistance; }
  controls.update(); for (const b of document.querySelectorAll('#viewBtns button')) b.classList.toggle('on', b.dataset.view === k); }
if (page) setView('persp');

 
const BONES = [], byName = {};
function bone(name, at, parent) {
  const g = new THREE.Group(); g.name = name; g.userData.at = V(at.x, at.y, at.z);
  if (parent) { parent.add(g); g.position.copy(g.userData.at).sub(parent.userData.at); } else { ROOT.add(g); g.position.copy(g.userData.at); }
  BONES.push(g); byName[name] = g; return g;
}
const pelvis = bone('pelvis', P(0, HIP, 0)), chest = bone('chest', WAIST, pelvis), headB = bone('head', NECK, chest);
for (const [t, s] of [['L', 1], ['R', -1]]) {
  const m = p => P(p.x * s, p.y, p.z);
  const sh = bone('sh' + t, m(SH), chest), el = bone('el' + t, m(EL), sh); bone('wr' + t, m(WR), el);
  const hp = bone('hp' + t, m(HP), pelvis), kn = bone('kn' + t, m(KN), hp); bone('an' + t, m(AN), kn);
}
const B_JAW = 15; bone('jaw', TMJ, headB);
const handRig = createHands(THREE, { WR, aD, aN, bone, byName, BONES });
const footRig = createFeet(THREE, { AN, bone, byName, BONES });
const motion = createBodyMotion(THREE, { bone, byName, BONES, HIP, WAIST, NECK, SH, EL, WR, KN, aD });
ROOT.updateMatrixWorld(true);
const bindInv = BONES.map(b => b.matrixWorld.clone().invert()), uBones = { value: BONES.map(() => new THREE.Matrix4()) }, uBreath = { value: 0 };
if (FEM) headB.scale.setScalar(1.045);   // her head was drawn 4% small for her height (survey: 14.8 cm wide, 19.0 long)
const boneData = new Float32Array(BONES.length * 16);
const boneMap = new THREE.DataTexture(boneData, 4, BONES.length, THREE.RGBAFormat, THREE.FloatType);
function uploadBones() {
  for (let i = 0; i < BONES.length; i++) uBones.value[i].toArray(boneData, i * 16);
  boneMap.needsUpdate = true;
}
const uJig = { value: new THREE.Vector3() }, uRestMax = { value: 1e3 };
const uCurl = { value: new THREE.Vector2(0, 0) };
const uHugPoint = { value: V(0, 0, 0) }, uHugPush = { value: V(0, 0, 0) };
const uAt = { value: BONES.slice(0, 15).map(b => b.userData.at.clone()) }, uFill = { value: 1 }, uPad = { value: 0.008 }, uTip = { value: 0.006 };
const uHeat = { value: 0 }, uGrav = { value: 1 }, uRest = { value: new THREE.Vector2(0, -1e3) };
const uSeatM = { value: new THREE.Matrix4() }, uSeat = { value: new THREE.Vector4() }, uSeatX = { value: 0 };
const uThin = { value: new THREE.Vector3(0, HEADC.y + MOUTH_Y, HEADC.z + 0.088) };
const uRestSmile = { value: FEM ? 0.95 : 0.6 }, uContactExpression = { value: new THREE.Vector2(0, 0) };
const uMouth = { exterior: { value: 0 } };
const TEMP = { core: 37, skin: 33.8, toes: 31.5 };
const scalpDepth = (u, v, w) => (Math.abs(u) > 0.10 || Math.abs(v) > 0.13 || w < -Z.head.rz || w > 0.13 || Math.min(sdEllipsoid(Math.abs(u), v, w, ear), sdEllipsoid(Math.abs(u), v, w, lobe)) < 0.009) ? -1 : w / Z.head.rz - (-0.55 + (FEM ? 1.17 : 1.05) * sstep(-0.1, 0.6, v / Z.head.ry));
const softOf = () => 0;
 
const CELL = 0.0085, lo = [-0.78, -0.012, -0.19], hi = [0.78, TOP + 0.02, 0.21];
const bodyGeo = (() => {
  const res = lo.map((v, i) => Math.round((hi[i] - v) / CELL)), rows = [];
  
  res[2]=86;
  for(let y=lo[1];y<=hi[1];){
    const foot=sstep(.115,.30,y);
    const head=sstep(HIP+.49,HIP+.593,y);
    const width=(.255+.745*foot)*.78*(1-head)+.111*head;
    const depth=(.72+.28*foot)*.20*(1-head)+.123*head;
    const center=.01+.047*(1-foot)+.004*head;
    rows.push({
      y,
      x:Float64Array.from({length:res[0]+1},(_,i)=>width*(2*i/res[0]-1)),
      z:Float64Array.from({length:res[2]+1},(_,k)=>center+depth*(2*k/res[2]-1))
    });
    y+=y<.11 || y>HIP+.48 ? CELL/3 : CELL;
  }
  return cachedMesh('body', () => marchingCubesMesh(bodySDF, [lo, hi], res, rows));
})();

const geo = (() => {
  const hlo = [-0.036, -0.100, -0.058], hhi = [0.034, 0.214, 0.092];
  const hg = cachedMesh('hand', () => marchingCubesMesh(handLocal, [hlo, hhi], hlo.map((v, i) => Math.round((hhi[i] - v) / 0.0024))));
  const bp = bodyGeo.getAttribute('position'), bn = bodyGeo.getAttribute('normal'), bi = bodyGeo.getIndex().array;
  const hp = hg.getAttribute('position'), hn = hg.getAttribute('normal'), hi2 = hg.getIndex().array;
  const nB = bp.count, nH = hp.count;
  const pos = new Float32Array((nB + 2 * nH) * 3), nor = new Float32Array((nB + 2 * nH) * 3);
  const ind = new Uint32Array(bi.length + 2 * hi2.length);
  pos.set(bp.array.subarray(0, nB * 3)); nor.set(bn.array.subarray(0, nB * 3)); ind.set(bi);
  [1, -1].forEach((m, side) => {
    const o = nB + side * nH;
    for (let i = 0; i < nH; i++) {
      const u = hp.getX(i), t = hp.getY(i), w = hp.getZ(i), a = hn.getX(i), b = hn.getY(i), c = hn.getZ(i), k = (o + i) * 3;
      pos[k] = m * (WR.x + aN[0] * u + aD[0] * t); pos[k + 1] = WR.y + aN[1] * u + aD[1] * t; pos[k + 2] = WR.z + w;
      nor[k] = m * (aN[0] * a + aD[0] * b); nor[k + 1] = aN[1] * a + aD[1] * b; nor[k + 2] = c;
    }
    const at = bi.length + side * hi2.length;
    for (let j = 0; j < hi2.length; j += 3) { ind[at + j] = o + hi2[j]; ind[at + j + 1] = o + hi2[m > 0 ? j + 2 : j + 1]; ind[at + j + 2] = o + hi2[m > 0 ? j + 1 : j + 2]; }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.BufferAttribute(nor,3));
  g.setIndex(new THREE.BufferAttribute(ind,1));
  g.userData.handStart=nB;
  return g;
})();
{
  const pos = geo.getAttribute('position'), n = pos.count;
  const idx = new Float32Array(n * 2), wgt = new Float32Array(n), col = new Float32Array(n * 3), tmp = new Float32Array(n), sft = new Float32Array(n), gen = new Float32Array(n);
  const handBlend = new Float32Array(n * 4);
  const SKIN = [0.86, 0.63, 0.52], LIP = [0.74, 0.44, 0.40];
  const near = d => 1 / Math.pow(Math.max(d, 0) + 0.012, 3);
  for (let i = 0; i < n; i++) {
    const px = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), x = Math.abs(px), b = px >= 0 ? 3 : 9;
    const c = near(core(x, y, z)), up = sstep(HIP + 0.08, HIP + 0.20, y), hn = sstep(NECK.y - 0.01, NECK.y + 0.05, y);
    const cand = [[0, c * (1 - up)], [1, c * up * (1 - hn)], [2, c * hn], [b, near(part.armU(x, y, z))], [b + 1, near(part.armF(x, y, z))], [b + 2, near(part.hand(x, y, z)) * sstep(-0.02, 0.02, (x - WR.x) * aD[0] + (y - WR.y) * aD[1])],
      [b + 3, near(part.thigh(x, y, z)) * (1 - 0.7 * sstep(HIP - 0.02, HIP + 0.06, y)) * (0.12 + 0.88 * sstep(-0.004, 0.012, core(x, y, z) - part.thigh(x, y, z)))]    , [b + 4, near(part.shin(x, y, z))], [b + 5, near(part.foot(x, y, z)) * sstep(AN.y + 0.03, AN.y - 0.01, y)]];
    cand.sort((p, q) => q[1] - p[1]);
    const total = cand[0][1] + cand[1][1] || 1;
    idx[i * 2] = cand[0][0]; idx[i * 2 + 1] = cand[1][0]; wgt[i] = cand[0][1] / total || 1;
    const sA=(x-SH.x)*aD[0]+(y-SH.y)*aD[1];


    if ((cand[0][0] === b || cand[0][0] === b + 1) && sA >= 0.10 && Math.abs(sA - Z.upperArm) < 0.10) {
      const hw = 0.018 + 0.060 * sstep(-0.6, 0.6, z / 0.04);
      idx[i * 2] = b + 1; idx[i * 2 + 1] = b; wgt[i] = sstep(-hw, hw, sA - Z.upperArm);
    }
    if (cand[0][0] === b + 3 || cand[0][0] === b + 4) {
      const kD = unit(KN.x - HP.x, KN.y - HP.y, KN.z - HP.z), sK = (x - HP.x) * kD[0] + (y - HP.y) * kD[1] + (z - HP.z) * kD[2];
      if (Math.abs(sK - Z.thigh) < 0.11) { const hw = 0.022 + 0.065 * sstep(-0.6, 0.6, -(z - KN.z) / 0.05); idx[i * 2] = b + 4; idx[i * 2 + 1] = b + 3; wgt[i] = sstep(-hw, hw, sK - Z.thigh); }
    }
    if (y > NECK.y-.01 && x<.11) {
      idx[i * 2] = 2; idx[i * 2 + 1] = 1; wgt[i] = hn;
      
      const jv = z - HEADC.z, jw = y - HEADC.y, wide = 0.003 + 0.034 * sstep(0.010, 0.024, x), jawW = sstep(MOUTH_Y + wide / 2, MOUTH_Y - wide / 2, jw) * sstep(-0.012, 0.018, jv);   
      if (jawW > 0.02 && y>NECK.y+.051) { idx[i * 2] = B_JAW; idx[i * 2 + 1] = 2; wgt[i] = jawW*sstep(NECK.y+.051,NECK.y+.070,y); }
    }   
    
    let k = SKIN;
    if (y > NECK.y + 0.02 && sdHead(px, y, z) < 0.004) {
      const u = px, v = z - HEADC.z, w = y - HEADC.y;
      const naris=nostrilDistance(x,v,w);
      if (naris < .0020) {
        const shade=FEM ? .84*sstep(-.0400,-.0355,w)*(1-sstep(-.0008,.0010,naris))*sstep(.0022,.0040,x) : .84*sstep(-.0440,-.0390,w)*(1-sstep(-.0008,.0010,naris));
        k=SKIN.map((c,i)=>c*(1-shade*[.90,1,1][i]));
      }
      else if (x>.071 && Math.abs(v-ear.y)<.026 && Math.abs(w-ear.z)<.036) {
        const ev=v+.17*(w-ear.z),eu=x+.17*(ev-ear.y);
        const warmth=1-sstep(0,.005,Math.min(sdEllipsoid(eu,ev,w,ear),sdEllipsoid(eu,ev,w,lobe)));
        const recess=warmth*(1-sstep(.002,.011,Math.hypot(ev+.005,w+.014)))*(1-sstep(.078,.085,eu));
        k=[SKIN[0]-.05*warmth-.18*recess,SKIN[1]-.11*warmth-.19*recess,SKIN[2]-.08*warmth-.14*recess];
      }
      else { const a = (FEM ? 0.55 : 0.22) * sstep(0.03, 0.14, scalpDepth(u, v, w)); if (a > 0) k = [SKIN[0] + (0.26 - SKIN[0]) * a, SKIN[1] + (0.18 - SKIN[1]) * a, SKIN[2] + (0.12 - SKIN[2]) * a]; }
    }
    col[i * 3] = k[0]; col[i * 3 + 1] = k[1]; col[i * 3 + 2] = k[2];
    tmp[i] = TEMP.skin;
    sft[i] = 0;
  }
  for(let i=0;i<pos.count;i++){
    if(i>=geo.userData.handStart)continue;
    const px=pos.getX(i),x=Math.abs(px),y=pos.getY(i),z=pos.getZ(i);
    if(y<KN.y-.06 || y>NECK.y+.055)continue;
    const side=px>0?'L':'R',f=motion.sides[side],b=px>0?3:9;
    const a=idx[2*i],c=idx[2*i+1],w=wgt[i],weights=new Map();
    const put=(id,v)=>{if(v>0)weights.set(id,(weights.get(id)||0)+v);};
    const shoulder=sstep(.072,.155,x)*sstep(SH.y-.125,SH.y-.052,y)*(1-sstep(SH.y+.024,SH.y+.054,y));
    const knee=.65*sstep(.014,.045,z-KN.z)*(1-sstep(.015,.055,Math.abs(y-KN.y)));
    for(const [id,strength] of [[a,w],[c,1-w]]){
      if(!strength)continue;
      if(id<=2 && y>HIP+.043 && (id!==2 || y<NECK.y+.052)){
        const [upper,lower,t]=motion.axialWeights(y);
        const girdle=id===1?shoulder:0,back=1-sstep(-.04,.018,z);
        put(f.bladeId,strength*girdle*back);put(f.collarId,strength*girdle*(1-back));
        put(upper,strength*(1-girdle)*t);put(lower,strength*(1-girdle)*(1-t));
      }else if(id===f.elId){
        const along=(x-EL.x)*aD[0]+(y-EL.y)*aD[1],roll=sstep(.005,Z.forearm-.01,along);
        put(id,strength*roll);put(f.ulnaId,strength*(1-roll));
      }else if((id===b+3 || id===b+4) && knee){
        put(id,strength*(1-knee));put(f.patellaId,strength*knee);
      }else put(id,strength);
    }
    
    
    const dx=x-SH.x,dy=y-SH.y,along=dx*aD[0]+dy*aD[1];
    if(x>.074 && x<SH.x+.18 && dy>-.185 && dy<.10){
      const region=sstep(.074,.115,x)*sstep(-.185,-.130,dy)*(1-sstep(.062,.10,dy))
        *(1-sstep(.143,.18,dx));
      const cap=sstep(-.096,.031,dx);
      const onArm=sstep(-.044,.021,core(x,y,z)-part.armU(x,y,z));
      const arm=sstep(-.002,.150,along)*onArm;
      const girdle=sstep(-.095,-.020,dx)*sstep(-.135,-.047,dy)*(1-sstep(.042,.080,dy));
      const blade=(1-sstep(-.06,-.015,z))*.60;
      if(region===1)weights.clear();
      else for(const [id,amount] of weights)weights.set(id,amount*(1-region));
      const proximal=region*(1-arm)*(1-cap);
      put(b,region*arm);put(f.capId,region*(1-arm)*cap);
      put(f.collarId,proximal*girdle*(1-blade));put(f.bladeId,proximal*girdle*blade);
      put(1,proximal*(1-girdle));
    }
    const influences=[...weights].sort((a,b)=>b[1]-a[1]);
    const [first,second=first]=influences,tail=influences.slice(2,4);
    idx[2*i]=first[0];idx[2*i+1]=second[0];wgt[i]=influences.length===1?1:first[1]/(first[1]+second[1]);
    if(tail.length){
      const [[third,u],[fourth,v]=[third,0]]=tail;
      handBlend.set([(u+v)/(first[1]+second[1]+u+v),third,fourth,u/(u+v)],4*i);
    }
  }
  for(let i=0;i<geo.userData.handStart;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    if(y>=.085 || Math.abs(Math.abs(x)-AN.x)>.072)continue;
    const mix=footRig.weights(x>0?'L':'R',Math.abs(x)-AN.x,y,z-AN.z);
    if(y>.047){
      
      handBlend.set([sstep(.047,.085,y),idx[2*i],idx[2*i+1],wgt[i]],4*i);
    }else handBlend.set(mix.slice(3),4*i);
    idx[2*i]=mix[0];idx[2*i+1]=mix[1];wgt[i]=mix[2];
  }
  for(let i=geo.userData.handStart;i<pos.count;i++){
    const px=pos.getX(i),dx=Math.abs(px)-WR.x,dy=pos.getY(i)-WR.y;
    const u=dx*aN[0]+dy*aN[1],t=dx*aD[0]+dy*aD[1],w=pos.getZ(i)-WR.z;
    const mix=handRig.weights(px>0?'L':'R',u,t,w);
    if(t>.018){
      const d=digits.find(d=>t>d.p[1].y && Math.abs(w-d.p.at(-1).z)<d.r[1]*1.4);
      tmp[i]=handSurfaces[handRegion(u,t,w,d)].temp;
    }
    idx[2*i]=mix[0];idx[2*i+1]=mix[1];wgt[i]=mix[2];
    handBlend.set(mix.slice(3),i*4);
    for(const d of digits){
      const r=d.r.at(-1),thumb=d.name==='thumb',transverse=w-d.p.at(-1).z;
      if(Math.abs(transverse)>r*1.1)continue;
      for(const q of d.p.slice(thumb?1:2,-1)){
        const fold=Math.exp(-((t-q.y-.0015*(transverse/r)**2)**2)/.000003)*sstep(.002,.006,Math.abs(u-q.x));
        col[3*i]*=1-.048*fold;col[3*i+1]*=1-.083*fold;col[3*i+2]*=1-.074*fold;
      }
    }
  }
  geo.setAttribute('aTemp', new THREE.BufferAttribute(tmp, 1));
  geo.setAttribute('aSoft', new THREE.BufferAttribute(sft, 1));
  geo.setAttribute('aGen', new THREE.BufferAttribute(gen, 1));
  geo.setAttribute('aBone', new THREE.BufferAttribute(idx, 2));
  geo.setAttribute('aBoneW', new THREE.BufferAttribute(wgt, 1));
  geo.setAttribute('aHandBlend', new THREE.BufferAttribute(handBlend, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const uClothed = { value: 1 }, uJeans = { value: 1 }, uShirt = { value: 1 }, uShod = { value: -9 };   // uShod: skin below this height (at rest) is inside a sock and shoe
const rigShaderBase = shader => {
  shader.uniforms.uRestSmile = uRestSmile;
  shader.uniforms.uContactExpression = uContactExpression;
  shader.uniforms.uMouthExterior = uMouth.exterior;
  shader.uniforms.uHugPoint = uHugPoint;
  shader.uniforms.uHugPush = uHugPush;
  shader.uniforms.uBoneMap = { value: boneMap };
  shader.uniforms.uRestMax = uRestMax;
  shader.uniforms.uJig = uJig;
  shader.uniforms.uBreath = uBreath;
  shader.uniforms.uHair = { value: 0 };
  shader.uniforms.uThin = uThin;
  shader.uniforms.uAt = uAt;
  shader.uniforms.uFill = uFill;
  shader.uniforms.uPad = uPad;
  shader.uniforms.uTip = uTip;
  shader.uniforms.uHeat = uHeat;
  shader.uniforms.uGrav = uGrav;
  shader.uniforms.uRest = uRest;
  shader.uniforms.uSeatM = uSeatM;
  shader.uniforms.uSeat = uSeat;
  shader.uniforms.uSeatX = uSeatX;
  shader.fragmentShader = shader.fragmentShader.replace('#include <premultiplied_alpha_fragment>', `#include <premultiplied_alpha_fragment>
      if (any(isnan(gl_FragColor)) || any(isinf(gl_FragColor))) discard;
      gl_FragColor = clamp(gl_FragColor, vec4(0.0), vec4(16.0));`);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute float aGen;
      attribute float aSoft; uniform float uGrav; uniform vec2 uRest; uniform mat4 uSeatM; uniform vec4 uSeat; uniform float uSeatX; uniform float uRestMax; uniform vec3 uJig;
      uniform vec3 uHugPoint, uHugPush;
      attribute float aTemp; uniform float uHeat;
      attribute vec2 aBone; attribute float aBoneW;
      uniform sampler2D uBoneMap;
      attribute vec4 aHandBlend;
      mat4 boneMatrix(int b){
        return mat4(texelFetch(uBoneMap,ivec2(0,b),0),texelFetch(uBoneMap,ivec2(1,b),0),
                    texelFetch(uBoneMap,ivec2(2,b),0),texelFetch(uBoneMap,ivec2(3,b),0));
      }
      float hingeBone(float b){
        ${Object.values(motion.sides).map(f=>'if (b=='+f.ulnaId+'.0) return '+f.elId+'.0; if (b=='+f.patellaId+'.0) return '+motion.canonical(f.patellaId)+'.0;').join(' ')}
        return b;
      }
      float chestBone(float b){ return (${BONES.map((_,i)=>i).filter(i=>motion.canonical(i)===1).map(i=>'b=='+i+'.0').join(' || ')}) ? 1.0 : 0.0; }
      mat4 neighborMatrix(){
        return boneMatrix(int(aHandBlend.y))*aHandBlend.w+boneMatrix(int(aHandBlend.z))*(1.-aHandBlend.w);
      }
      uniform float uBreath;
      mat4 zBone() {
        mat4 m=boneMatrix(int(aBone.x))*aBoneW+boneMatrix(int(aBone.y))*(1.0-aBoneW);
        if(aHandBlend.x>0.)m=m*(1.-aHandBlend.x)+neighborMatrix()*aHandBlend.x;
        return m;
      }
      uniform vec3 uAt[15]; uniform float uFill; uniform float uPad; uniform float uTip;
      attribute vec3 aRoot; uniform float uHair;
      uniform vec3 uThin;
      uniform float uRestSmile;
      uniform vec2 uContactExpression;
      uniform float uMouthExterior;`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      objectNormal = normalize((mat3(zBone()) * objectNormal));`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 p0 = position;
        float br = uBreath * chestBone(aBone.x) * smoothstep(${(HIP+0.16).toFixed(4)}, ${(HIP+0.44).toFixed(4)}, p0.y) * smoothstep(-0.04, 0.10, p0.z);
        p0.z += br;
        vec3 hd = p0 - vec3(0.0, ${(HEADC.y).toFixed(5)}, ${(HEADC.z).toFixed(5)});
        float smFront = smoothstep(0.048, 0.078, hd.z);
        float cornerW = smoothstep(0.004, 0.018, abs(hd.x)) * exp(-pow((abs(hd.x) - ${(MOUTH_W + 0.0005).toFixed(4)}) / 0.015, 2.0)) * exp(-pow((hd.y - ${(MOUTH_Y).toFixed(5)}) / 0.019, 2.0)) * smFront;
        float cheekW = exp(-pow((abs(hd.x) - 0.036) / 0.022, 2.0)) * exp(-pow((hd.y + 0.022) / 0.022, 2.0)) * smFront;
        p0.y += (0.0028 * cornerW + 0.0010 * cheekW) * uRestSmile;
        p0.x += sign(hd.x) * (0.0012 * cornerW) * uRestSmile;
        p0.z += (-0.0014 * cornerW + 0.0008 * cheekW) * uRestSmile;
        transformed = (zBone() * vec4(p0, 1.0)).xyz;
        if (any(isnan(transformed)) || any(isinf(transformed)) || dot(transformed, transformed) > 400.0) transformed = (zBone() * vec4(position, 1.0)).xyz;
      }`);
};
const rigShader = shader => {
  rigShaderBase(shader); shader.uniforms.uClothed = uClothed; shader.uniforms.uJeans = uJeans; shader.uniforms.uShirt = uShirt; shader.uniforms.uShod = uShod;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n      uniform float uShod; attribute float aCov; attribute float aCovS; uniform float uClothed; uniform float uJeans; uniform float uShirt; varying float vHide;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n      transformed -= normal * (0.009 * min(1.0, min(aCov, 1.0) * uJeans + aCovS * uShirt)); vHide = max(max(step(0.985, aCov) * uJeans, step(0.985, aCovS) * uShirt), step(position.y, uShod));');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n      varying float vHide;')
    .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n      if (vHide > 0.02) discard;');
};
const {material:skinMat} = dressSkin(THREE, geo, {HIP, HEADC, SH, EL, WR, KN, AN, aD, aN, FEM, MOUTH_W, MOUTH_HOLE, LIP_EXP}, rigShader, LOOK);
if (LOOK.skin) skinMat.color.setRGB(LOOK.skin[0], LOOK.skin[1], LOOK.skin[2]);
const skin = new THREE.Mesh(geo, skinMat); skin.frustumCulled = false; own(skin);

 
{
  const NU = 72, WM = MOUTH_Y, pos = [], col = [], bn = [], bw = [], idx = [], mt = [], rim = [], lin = [];
  const faceV = (x, w) => { let v = 0.128; for (let i = 0; i < 300; i++) { const d = sdHead(x, HEADC.y + w, HEADC.z + v); if (d < 0.0002) break; v -= Math.max(d * 0.8, 0.0002); } return v; };
  const PROFILE = [
    [0.0094, 0.00012, 0, MOUTH_W], [0.0062, 0.00035, 0, MOUTH_W], [0.0038, 0.00085, 0, MOUTH_W],
    [0.0014, 0.00075, 0, MOUTH_W], [0.0000, -0.0012, 0, MOUTH_W],
    [0.0030, -0.0060, 1, 0.020], [0.0075, -0.0180, 1, 0.020], [0.0085, -0.0320, 1, 0.018], [0, -0.0380, 1, 0.0005]
  ];
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  const SM = [], LAST = PROFILE.length - 1;
  for (let k = 0; k < LAST; k++) for (let st = 0; st < 4; st++) {
    const A = PROFILE[Math.max(k - 1, 0)], B = PROFILE[k], C = PROFILE[k + 1], D = PROFILE[Math.min(k + 2, LAST)];
    SM.push([0, 1, 3].map(c => cr(A[c], B[c], C[c], D[c], st / 4)));
  }
  SM.push([0, PROFILE[LAST][1], PROFILE[LAST][3]]);
  const NP = SM.length, RING = NP * 2;
  const LIPC = [0.76, 0.48, 0.44], DEEP = [0.014, 0.005, 0.006];
  for (let i = 0; i <= NU; i++) {
    const u = -Math.cos(Math.PI * i / NU), x = u * MOUTH_W, f = lipSpan(x);
    const round = Math.sqrt(Math.max(0, 1 - u * u)), corner = 0.5 * (1 - round);
    const vB = Math.max(faceV(x, WM + 0.004 * f), faceV(x, WM - 0.004 * f));
    for (let side = 0; side < 2; side++) for (let q = 0; q < NP; q++) {
      const j = side === 0 ? q : NP - 1 - q, ht = Math.max(SM[j][0], 0), out = SM[j][1], hw = SM[j][2], inside = out < -0.0030, sgn = side === 0 ? 1 : -1.12;
      const outer = 1 - sstep(0.0055, 0.0094, ht);
      const bow = (0.0008 * Math.exp(-(((Math.abs(u) - 0.30) / 0.17) ** 2)) - 0.00065 * Math.exp(-((u / 0.17) ** 2))) * f;
      const seam = f * (0.00055 - 0.00105 * Math.exp(-((u / 0.25) ** 2))) * (1 - sstep(0.001, 0.007, ht));
      const w = WM + sgn * ht * (inside ? round : f)
        + (seam + (side === 0 ? bow * sstep(0, 0.003, ht) * outer : 0)) * (1 - sstep(0.002, 0.008, -out));
      const into = sstep(0.0015, 0.007, -out), fv = into === 1 ? vB : faceV(x, w);
      const v = fv + (vB - fv) * Math.max(into, sstep(0.0078, 0.0040, ht)) + (out < 0 ? out : out * f);
      pos.push(x + (u * hw - x) * into, HEADC.y + w, HEADC.z + v);
      const inn = sstep(-0.0015, -0.018, out), back = 0.5 * sstep(-0.016, -0.038, out);
      col.push(LIPC[0] + (DEEP[0] - LIPC[0]) * inn, LIPC[1] + (DEEP[1] - LIPC[1]) * inn, LIPC[2] + (DEEP[2] - LIPC[2]) * inn);
      mt.push(TEMP.skin);
      const share = Math.max(corner, back), ownW = side === 0 ? share : 1 - share, rimT = inside ? 1 : sstep(0.0092, 0.0026, SM[j][0]);
      const wide = 0.003 + 0.034 * sstep(0.010, 0.024, Math.abs(x)), skinW = sstep(WM + wide / 2, WM - wide / 2, w) * sstep(-0.012, 0.018, v);
      bn.push(B_JAW, 2); bw.push(skinW + (ownW - skinW) * rimT); rim.push(rimT); lin.push(sstep(-0.002, -0.008, out));
    }
  }
  for (let i = 0; i < NU; i++) for (let q = 0; q < RING - 1; q++) {
    const a = i * RING + q, b = a + 1, c = a + RING, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const mg = new THREE.BufferGeometry(), mv = bw.length;
  mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  mg.setAttribute('aBone', new THREE.Float32BufferAttribute(bn, 2));
  mg.setAttribute('aBoneW', new THREE.Float32BufferAttribute(bw, 1));
  mg.setAttribute('aSoft', new THREE.BufferAttribute(new Float32Array(mv), 1));
  mg.setAttribute('aGen', new THREE.BufferAttribute(new Float32Array(mv), 1));
  mg.setAttribute('aTemp', new THREE.Float32BufferAttribute(mt, 1));
  mg.setAttribute('aHandBlend', new THREE.BufferAttribute(new Float32Array(mv * 4), 4));
  mg.setAttribute('aCov', new THREE.BufferAttribute(new Float32Array(mv), 1));
  mg.setAttribute('aCovS', new THREE.BufferAttribute(new Float32Array(mv), 1));
  mg.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1));
  mg.setAttribute('aIn', new THREE.Float32BufferAttribute(lin, 1));
  mg.setIndex(idx); mg.computeVertexNormals();
  const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.61, metalness: 0, side: THREE.BackSide });
  if (LOOK.skin) mm.color.setRGB(LOOK.skin[0], LOOK.skin[1], LOOK.skin[2]);
  mm.customProgramCacheKey = () => 'human-mouth-' + (FEM ? 'f' : 'm');
  mm.onBeforeCompile = shader => {
    rigShader(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRim; attribute float aIn; varying vec2 vLipUV; varying float vLipOutside; varying float vLipRim; varying float vOralLight; varying float vLipSeam;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLipUV=(position.xy-vec2(0.,${HEADC.y.toFixed(6)}))/vec2(.180,.240)+.5;
        vLipRim=${FEM ? 'smoothstep(.06,.40,aRim)*(1.-smoothstep(.0205,.0230,abs(position.x)))' : 'smoothstep(.08,.70,aRim)*(1.-smoothstep(.0215,.0255,abs(position.x)))'};
        vLipSeam=exp(-pow((position.y-${(HEADC.y + MOUTH_Y).toFixed(6)})/.0016,2.))*(1.-smoothstep(${FEM ? '.014,.0202' : '.0170,.0250'},abs(position.x)))*(1.-aIn);
        vOralLight=1.-.88*aIn*smoothstep(.002,.024,${(HEADC.z + 0.095).toFixed(6)}-position.z);
        vLipOutside=1.-aIn;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLipUV; varying float vLipOutside; varying float vLipRim; varying float vOralLight; varying float vLipSeam;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 baseSkin=diffuse*vec3(.86,.63,.52)*vec3(.88,.77,.69);
        float furrow=sin(2600.*vLipUV.x+2.*sin(440.*vLipUV.x)+1.8*sin(310.*vLipUV.y));
        vec3 lip=baseSkin*vec3(${FEM ? '.90,.52,.58' : '.95,.73,.72'})*(1.+.018*furrow);
        vec3 ext=mix(baseSkin,lip,vLipRim)*(1.-.26*vLipSeam);
        diffuseColor.rgb=mix(diffuseColor.rgb*vOralLight,ext,vLipOutside);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${FEM ? 'roughnessFactor = mix(roughnessFactor, 0.44, vLipRim * vLipOutside);' : ''}`);
  };
  const mouthMesh = new THREE.Mesh(mg, mm);
  mouthMesh.name = 'mouth'; mouthMesh.frustumCulled = false;
  own(mouthMesh);
}
const hairGroup = new THREE.Group(); own(hairGroup);
const handNails = buildNails(THREE,handRig,(side,u,t,w)=>V((side==='L'?1:-1)*(WR.x+aN[0]*u+aD[0]*t),WR.y+aN[1]*u+aD[1]*t,WR.z+w),handLocal,rigShader);
if (handNails.material) handNails.material.customProgramCacheKey = () => 'human-nails-' + (FEM ? 'f' : 'm');
hairGroup.add(handNails);
const footNails = toenails(THREE,AN,footRig.sides,rigShader,TEMP.toes);
if (footNails.material) footNails.material.customProgramCacheKey = () => 'human-toenails-' + (FEM ? 'f' : 'm');
hairGroup.add(footNails);
const STRAY = { n: 0 }, uHairOn = { value: 1 }, uHairLie = { value: 0 };   
{
  const pos = geo.getAttribute('position').array, nor = geo.getAttribute('normal').array, ix = geo.getIndex().array, AB = geo.getAttribute('aBone').array, AW = geo.getAttribute('aBoneW').array;
  let seed = 0x5eed1e;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const mk = (hex, opts) => ({ sf: [], p: [], r: [], c: [], n: [], b: [], w: [], tone: new THREE.Color(hex), opts });
  const coats = { arms: mk(LH.arms ?? 0xd6a88e, { transparent: true, opacity: LH.armsOpacity ?? 0.2, depthWrite: false }), legs: mk(LH.legs ?? 0x1c1613, { transparent: true, opacity: 0.36, depthWrite: false }), scalp: mk(LH.scalp ?? 0x3b2a1e, {}),
    beard: mk(LH.beard ?? 0x34251a, { transparent: true, opacity: LH.beardOpacity ?? 0.88, depthWrite: false }) };
      
  const femBrow = t => .0192 + .0050 * Math.sin(Math.PI * Math.pow(t, 1.3)) + .0016 * t;
  const faceHair = (u, v, w) => {
    const au = Math.abs(u);
    if (au > 0.09 || v < -0.03 || v > 0.13 || w < -0.125 || w > 0.04) return 0;
    if (au<.018 && v>.087 && w>-.044 && w<-.026) return 0;
    if (Math.min(sdEllipsoid(au, v, w, ear), sdEllipsoid(au, v, w, lobe)) < 0.009 || sdEllipsoid(u, v, w, nose) < 0.004 || sdEllipsoid(au, v, w, nostril) < 0.004) return 0;
    const browT=(au-.011)/.040;
    if(browT>0 && browT<1 && v>.065){
      const arch = FEM ? femBrow(browT) : (.019+.0035*Math.sin(Math.PI*browT)-.0015*browT);
      const width = (FEM ? .0028 : .0032)*(1-.62*browT)*Math.min(1,browT/.09,(1-browT)/.15);
      if(Math.abs(w-arch)<width)return u>0?2:-2;
    }
    if (w > (au < 0.020 ? -0.0405 : Math.min(-0.026, -0.0435 + (au - 0.020) * 0.45))) return 0;
    if (sdEllipsoid(u, v, w, mouthCave) < 0.004 || sdEllipsoid(u, v, w, mouthSlot) < 0.003 || sdEllipsoid(u, v, w, mouthLine) < 0.003 || Math.min(sdEllipsoid(u, v, w, lipU), sdEllipsoid(u, v, w, lipL)) < 0.0015) return 0;
    return v > 0.012 && w > -0.078 - 0.036 * sstep(0.018, 0.058, v) ? 1 : 0;   
  };
  // under the hair the scalp takes the hair's colour, so gaps between strands don't show as pale dots
  { const col = geo.getAttribute('color'), tone = coats.scalp.tone;
    for (let i = 0; i < pos.length / 3; i++) { const w = pos[i * 3 + 1] - HEADC.y; if (w < -0.13) continue;
      const k = 0.8 * sstep(FEM ? 0.005 : 0.10, FEM ? 0.06 : 0.30, scalpDepth(pos[i * 3], pos[i * 3 + 2] - HEADC.z, w)); if (k > 0) col.setXYZ(i, col.getX(i) + (tone.r * 1.3 - col.getX(i)) * k, col.getY(i) + (tone.g * 1.3 - col.getY(i)) * k, col.getZ(i) + (tone.b * 1.3 - col.getZ(i)) * k); } }
  // her hair: strands gather into locks, are cut to one line, and rest on the shoulders
  const hash3 = (i, j, k) => { let h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const LOCK = FEM ? 0.015 : 0.0115, lockOf = (x, y, z) => {
    const ci = Math.floor(x / LOCK), cj = Math.floor(y / LOCK), ck = Math.floor(z / LOCK); let best = 1e9, out = null;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      const lx = (i + hash3(i, j, k)) * LOCK, ly = (j + hash3(j + 91, k, i)) * LOCK, lz = (k + hash3(k, i + 57, j)) * LOCK, d = (lx - x) ** 2 + (ly - y) ** 2 + (lz - z) ** 2;
      if (d < best) { best = d; out = [lx, ly, lz, hash3(i + 13, j, k), hash3(i, j + 29, k), hash3(i, j, k + 41)]; } }
    return out; };
  // the barrier is her own skin, read once into a grid, plus the thickness of the shirt
  const REST = FEM ? (() => {
    const s = 0.008, x0 = -0.264, y0 = HEADC.y - 0.36, z0 = -0.20, nx = 67, ny = 63, nz = 51, d = new Float32Array(nx * ny * nz);
    for (let i = 0; i <= nx >> 1; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) d[(i * ny + j) * nz + k] = d[((nx - 1 - i) * ny + j) * nz + k] = bodySDF(x0 + i * s, y0 + j * s, z0 + k * s);
    return (x, y, z) => { const a = (x - x0) / s, b = (y - y0) / s, c = (z - z0) / s, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c);
      if (i < 0 || j < 0 || k < 0 || i > nx - 2 || j > ny - 2 || k > nz - 2) return 1;
      const u = a - i, v = b - j, w = c - k, at = (I, J, K) => d[(I * ny + J) * nz + K], m = (I, J) => at(I, J, k) * (1 - w) + at(I, J, k + 1) * w;
      return (m(i, j) * (1 - v) + m(i, j + 1) * v) * (1 - u) + (m(i + 1, j) * (1 - v) + m(i + 1, j + 1) * v) * u; };
  })() : null;
  // each piece of a strand hangs from the one above it, falls, and slides off the shoulder to the front or the back
  const drape = (pts, thick, fwd, stiff) => {
    let ax = pts[0][0], ay = pts[0][1], az = pts[0][2];
    for (let s = 1; s < pts.length; s++) {
      const q = pts[s], bx = q[0], by = q[1], bz = q[2], p = pts[s - 1]; let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz) || 1e-6;
      const hy = p[1] - HEADC.y, fall = sstep(0.075, -0.045, hy) * (p[2] < HEADC.z + 0.02 ? 1 : 0.7) * stiff;
      const low = sstep(-0.05, -0.11, hy); dx *= (1 - fall * 0.85) * (1 - 0.7 * low); dz *= (1 - fall * 0.92) * (1 - 0.8 * low); dy -= len * Math.max(fall, low);
      let l = Math.hypot(dx, dy, dz) || 1; dx *= len / l; dy *= len / l; dz *= len / l;
      let x = p[0] + dx, y = p[1] + dy, z = p[2] + dz;
      for (let n = 0; n < 4; n++) {
        const gap = thick + 0.010 * sstep(NECK.y + 0.030, NECK.y - 0.010, y), sd = REST(x, y, z); if (sd >= gap) break;
        const e = 0.006; let gx = REST(x + e, y, z) - REST(x - e, y, z), gy = REST(x, y + e, z) - REST(x, y - e, z), gz = REST(x, y, z + e) - REST(x, y, z - e); const g = Math.hypot(gx, gy, gz) || 1; gx /= g; gy /= g; gz /= g;
        if (n === 0 && y < NECK.y + 0.060) {   // on the shoulder: along the cloth, downhill
          const into = dx * gx + dy * gy + dz * gz; dx = (dx - gx * into) * 0.2 - Math.sign(p[0]) * len * 0.22; dy -= gy * into; dz = dz - gz * into + fwd * len * 0.9 * Math.max(0, gy);
          l = Math.hypot(dx, dy, dz) || 1; x = p[0] + dx * len / l; y = p[1] + dy * len / l; z = p[2] + dz * len / l; continue; }
        x += gx * (gap - sd); y += gy * (gap - sd); z += gz * (gap - sd);
        if (n < 3) { l = Math.hypot(x - p[0], y - p[1], z - p[2]) || 1; x = p[0] + (x - p[0]) * len / l; y = p[1] + (y - p[1]) * len / l; z = p[2] + (z - p[2]) * len / l; }
      }
      // on the head it lies close, so the hair has the head's shape
      if (y > HEADC.y - 0.055) { const sd = REST(x, y, z), far = thick + 0.004 + 0.009 * sstep(0, 5, s); if (sd > far && sd < 0.2) { const e = 0.006, gx = REST(x + e, y, z) - REST(x - e, y, z), gy = REST(x, y + e, z) - REST(x, y - e, z), gz = REST(x, y, z + e) - REST(x, y, z - e), g = Math.hypot(gx, gy, gz) || 1, k = (sd - far) * 0.8 / g; x -= gx * k; y -= gy * k; z -= gz * k; } }
      q[0] = x; q[1] = y; q[2] = z; ax = bx; ay = by; az = bz;
    }
    for (let n = 0; n < 2; n++) { let o = pts[1].slice(); for (let s = 2; s < pts.length - 1; s++) { const q = pts[s], keep = q.slice(); for (let c = 0; c < 3; c++) q[c] = q[c] * 0.5 + (o[c] + pts[s + 1][c]) * 0.25; o = keep; } }
  };
  const crownF0 = y => sstep(0.000, 0.075, y - HEADC.y);
  const cutTo = (pts, yCut) => {
    let e = 1; while (e < pts.length && pts[e][1] > yCut) e++; if (e >= pts.length) return;
    const A = pts[e - 1], B = pts[e], end = e - 1 + (A[1] - yCut) / Math.max(1e-6, A[1] - B[1]), n = pts.length - 1, old = pts.map(p => p.slice());
    for (let s = 1; s <= n; s++) { const f = end * s / n, i = Math.min(n - 1, Math.floor(f)), t = f - i; for (let c = 0; c < 3; c++) pts[s][c] = old[i][c] + (old[i + 1][c] - old[i][c]) * t; } };
    for (let t = 0; t < ix.length; t += 3) {
    const va = ix[t], a = va * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const cx = (pos[a] + pos[b] + pos[c]) / 3, cy = (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, cz = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3, ax = Math.abs(cx);
    const bone = motion.canonical(AW[va] >= 0.5 ? AB[va * 2] : AB[va * 2 + 1]), limb = bone >= 3 && bone < 15 ? (bone - 3) % 6 : -1;
    
    let coat = null, density = 0, len0 = 0, len1 = 0, lift = 0, scatter = 0.6, fx = 0, fy = 0, fz = 0;
    if (cy > NECK.y + 0.02) {
      const u = cx, v = cz - HEADC.z, w = cy - HEADC.y, hairy = faceHair(u, v, w), depth = scalpDepth(u, v, w);
      if (hairy === 1) { coat = coats.beard; density = LH.beardDensity ?? 0; len0 = LH.beardLen?.[0] ?? 0.004; len1 = LH.beardLen?.[1] ?? 0.007; lift = 0.45; scatter = 0.7; fy = -1; }
      else if (hairy) { coat = coats.beard; density = FEM ? 1.9e6 : 1.8e6; len0 = FEM ? 0.0020 : 0.0024; len1 = FEM ? 0.0036 : 0.0044; lift = 0.05; scatter = FEM ? 0.20 : 0.22; fx = 0.62 * hairy; fy = FEM ? 0.34 - 0.62 * sstep(.018, .050, ax) : 0.40-.62*sstep(.013,.046,ax); }
      else if (depth > 0 && FEM) {
        const crown = sstep(0.015, 0.078, w);
        const front = sstep(0.00, 0.075, v);
        const back = sstep(0.01, -0.075, v);
        const partSide = u >= -0.016 ? 1 : -1;
        const partFlow = partSide * (0.48 + 0.52 * sstep(0.0, 0.024, Math.abs(u + 0.016)));
        coat = coats.scalp;
        density = (LH.scalpDensity ?? 1.10e6) * sstep(0, 0.055, depth);
        
        len0 = LH.scalpLen?.[0] ?? (0.215 + 0.010 * (1 - front) + 0.010 * back);
        len1 = LH.scalpLen?.[1] ?? (0.315 - 0.005 * (1 - front) + 0.010 * back);
        lift = LH.scalpLift ?? (0.025 + 0.020 * crown);
        scatter = LH.scalpScatter ?? 0.032;
        
        fx = partFlow * (0.78 * front + 0.20 * (1 - front)) * (1 - 0.65 * back);
        fy = (-0.16 * front - 0.84 * (1 - front)) - 0.10 * (1 - crown);
        fz = -0.62 * front - 0.28 * (1 - front);
      }
      else if (depth > 0) {
        const crown = sstep(0.012, 0.072, w);
        const front = sstep(-0.01, 0.075, v);
        const back = sstep(0.01, -0.075, v);
        coat = coats.scalp;
        density = (LH.scalpDensity ?? 1.30e6) * sstep(0, 0.07 + 0.11 * front + 0.36 * back, depth);   // the hairline thins out toward the forehead
        const temple = sstep(0.040, 0.072, Math.abs(u)), fade = sstep(-0.045, 0.045, w);
        len0 = LH.scalpLen?.[0] ?? (0.0030 + 0.0080 * fade + (0.014 * crown + 0.004 * crown * front) * (1 - 0.70 * temple));
        len1 = LH.scalpLen?.[1] ?? (0.0050 + 0.0110 * fade + (0.019 * crown + 0.008 * crown * front) * (1 - 0.70 * temple));
        lift = LH.scalpLift ?? (0.14 + 0.11 * crown + 0.03 * crown * front);
        scatter = LH.scalpScatter ?? (0.16 + 0.08 * crown);
        
        // short on top, the front swept up and to one side so the forehead shows
        lift += 0.30 * crown * front; lift *= (1 - 0.65 * temple) * (0.45 + 0.55 * fade);
        const topFx = -0.22 - 0.40 * front + 0.20 * (u / 0.08);
        const topFy = -0.40 + 0.95 * front;
        const topFz = -0.10 * front - 0.52 * back - 0.20 * (1 - front) * (1 - back);
        const sideFx = (u >= 0 ? 0.16 : -0.16) * (1 - back);
        const sideFy = -0.92;
        const sideFz = -0.36 * (1 - back) - 0.18 * back;
        fx = sideFx + (topFx - sideFx) * crown;
        fy = sideFy + (topFy - sideFy) * crown;
        fz = sideFz + (topFz - sideFz) * crown;
        
        const clump = Math.sin(u * 90 + v * 65) * 0.10 + Math.cos(w * 80 - v * 65) * 0.07;
        fx += clump * crown;
        fz += clump * 0.5;
      }
    } else if (!FEM && limb === 0) {
      coat = coats.arms; density = 0.6e4 * sstep(0.05, 0.12, (ax - SH.x) * aD[0] + (cy - SH.y) * aD[1]); len0 = 0.007; len1 = 0.011; lift = 0.35; fx = aD[0] * Math.sign(cx); fy = aD[1];
    } else if (!FEM && limb === 1) { coat = coats.arms; density = 1.5e4; len0 = 0.007; len1 = 0.011; lift = 0.35; fx = aD[0] * Math.sign(cx); fy = aD[1]; }
    else if (!FEM && limb === 3) { coat = coats.legs; density = 0.38e4 * sstep(HIP - 0.07, HIP - 0.20, cy); len0 = 0.008; len1 = 0.012; lift = 0.35; fy = -1; }
    else if (!FEM && limb === 4) { coat = coats.legs; density = 0.9e4 * sstep(0.10, 0.15, cy); len0 = 0.008; len1 = 0.012; lift = 0.35; fy = -1; }
    if (!coat || density <= 0) continue;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let count = density * 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    count = Math.floor(count) + (rnd() < count % 1 ? 1 : 0);
    while (count-- > 0) {
      let q1 = rnd(), q2 = rnd(); if (q1 + q2 > 1) { q1 = 1 - q1; q2 = 1 - q2; }
      const q0 = 1 - q1 - q2, own = q0 >= q1 && q0 >= q2 ? ix[t] : q1 >= q2 ? ix[t + 1] : ix[t + 2];   
      const px = pos[a] * q0 + pos[b] * q1 + pos[c] * q2, py = pos[a + 1] * q0 + pos[b + 1] * q1 + pos[c + 1] * q2, pz = pos[a + 2] * q0 + pos[b + 2] * q1 + pos[c + 2] * q2;
      let nx = nor[a] * q0 + nor[b] * q1 + nor[c] * q2, ny = nor[a + 1] * q0 + nor[b + 1] * q1 + nor[c + 1] * q2, nz = nor[a + 2] * q0 + nor[b + 2] * q1 + nor[c + 2] * q2;
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const along = fx * nx + fy * ny + fz * nz;
      const dx = fx - nx * along + nx * lift + (rnd() - 0.5) * scatter, dy = fy - ny * along + ny * lift + (rnd() - 0.5) * scatter, dz = fz - nz * along + nz * lift + (rnd() - 0.5) * scatter;
      let L = (len0 + (len1 - len0) * rnd()) / (Math.hypot(dx, dy, dz) || 1);
      if (coat === coats.beard) {   
        
        
        const underNose=(x,y,z)=>Math.abs(x)<.017 && y-HEADC.y>-.051 &&
          y-HEADC.y<-.024 && z-HEADC.z>.096;
        if(underNose(px,py,pz) || underNose(px+dx*L,py+dy*L,pz+dz*L))continue;
        const over = f => { const eu = px + dx * L * f, ev = pz + dz * L * f - HEADC.z, ew = py + dy * L * f - HEADC.y; return Math.min(sdEllipsoid(eu, ev, ew, lipU), sdEllipsoid(eu, ev, ew, lipL)) < 0.0028 || sdEllipsoid(eu, ev, ew, mouthLine) < 0.003 || (Math.abs(eu) < 0.024 && py - HEADC.y > -0.0577 && ew < -0.0535); };   
        for (let k = 0; k < 6 && (over(1) || over(0.5)); k++) L *= 0.6;
        if (over(1) || over(0.5)) continue;


        const onLip = f => { const eu = px + dx * L * f, ew = py + dy * L * f - HEADC.y; return Math.abs(eu) < 0.024 && py - HEADC.y > MOUTH_Y && ew < MOUTH_Y + 0.0082 * lipSpan(eu) + (f > 0 ? 0.0025 : 0.001); };
        for (let k = 0; k < 6 && !onLip(0) && (onLip(1) || onLip(0.5)); k++) L *= 0.6;
        if (onLip(0) || onLip(1) || onLip(0.5)) { rnd(); continue; }   
      }
       
      const SEGS = coat === coats.scalp ? (LH.scalpSegs ?? (FEM ? 12 : 5)) : 1, pts = [[px, py, pz], [px + dx * L, py + dy * L, pz + dz * L]], lock = SEGS > 1 ? lockOf(px, py, pz) : null; let deep = 1;
      if (SEGS > 1) { const dl = Math.hypot(dx, dy, dz) || 1, tx = dx / dl, ty = dy / dl, tz = dz / dl, len = L * dl; let ex = ty * 0.3 - tz * 0.9, ey = tz * 0.2 - tx * 0.3, ez = tx * 0.9 - ty * 0.2; const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
        const gx = ty * ez - tz * ey, gy = tz * ex - tx * ez, gz = tx * ey - ty * ex;
        const ph = FEM ? (lock[0] * 28 + lock[2] * 22 + lock[3] * 1.5 + rnd() * 0.40) : rnd() * 6.283;
        const turns = (LH.scalpTurns ?? (FEM ? 1.20 : 0.35)) * (FEM ? (0.85 + 0.3 * rnd()) : ((0.7 + 0.6 * rnd()) * (rnd() < 0.5 ? -1 : 1)));
        const rad = (LH.scalpCurl ?? (FEM ? 0.0120 : 0.0018)) * (0.75 + 0.5 * rnd());
        const crownF = sstep(0.015, 0.075, py - HEADC.y);
        const droop = LH.scalpDroop ?? (FEM ? (0.030 + 0.016 * crownF) : (0.003 + 0.009 * crownF) * (1 - 0.8 * sstep(0.02, 0.08, pz - HEADC.z) * crownF));
        const arch = (FEM ? 0.0020 : 0.0022) + (FEM ? 0.0022 : 0.0038) * crownF;
        const rootSide = px >= -0.016 ? 1 : -1;
        pts.length = 0; for (let s = 0; s <= SEGS; s++) { const f = s / SEGS, a = ph + 6.283 * turns * f, r = FEM ? (rad * sstep(0.20, 0.95, f)) : (rad * Math.min(1, f * 2.2)), liftArch = arch * Math.sin(Math.PI * f);
          const horiz = FEM ? (1 - 0.44 * f) : 1;
          const downY = FEM ? (ty * (1 - 0.52 * f) - 0.52 * f) : ty;
          let sx = px + tx * len * f * horiz + nx * liftArch + (ex * Math.cos(a) + gx * Math.sin(a)) * r - ex * Math.cos(ph) * r;
          let sy = py + downY * len * f + ny * liftArch + (ey * Math.cos(a) + gy * Math.sin(a)) * r - droop * f * f;
          let sz = pz + tz * len * f * horiz + nz * liftArch + (ez * Math.cos(a) + gz * Math.sin(a)) * r;
          if (FEM && s > 0) {
            sx *= 1 - 0.08 * f * f * f;
            const hy = sy - HEADC.y, hz = sz - HEADC.z;
            
            const dome = Math.pow(Math.max(0, 1 - Math.max(0, hy / 0.112) ** 2.4), 0.45);
            const minR = hy > -0.05 ? (0.083 * dome) : 0.060;
            const rXZ = Math.hypot(sx, hz);
            if (rXZ < minR && rXZ > 1e-4) {
              const push = minR - rXZ;
              sx += (sx / rXZ) * push;
              sz += (hz / rXZ) * push;
            }
            
            // the sides gather in below the cheekbone; the back hangs free
            const wide = 0.0900 - 0.008 * f * sstep(-0.03, -0.14, hy), over = Math.abs(sx) - wide, side = sstep(0.09, 0.01, hy) * 0.70;
            if (over > 0) sx -= Math.sign(sx) * over * side;
            if (hy < 0.072 && hz > 0.012) {
              const faceOpen = sstep(0.072, 0.022, hy);
              const wantX = 0.070 * faceOpen;
              if (rootSide * sx < wantX) {
                const targetX = rootSide * wantX;
                const blend = hy < 0.032 ? 1.0 : (0.88 * faceOpen);
                sx += (targetX - sx) * blend;
                sz -= 0.014 * faceOpen;
              }
              // it falls beside the face, not across the cheek
              const edge = HEADC.z + 0.030 + 0.060 * sstep(0.024, 0.072, hy);
              if (sz > edge) sz = edge + (sz - edge) * 0.12;
              // and over the temple, never through it
              const girth = Math.sqrt(Math.max(0, 1 - (hy / 0.112) ** 2)), ahead = Math.min(1, Math.max(0, (sz - HEADC.z) / (0.100 * girth + 1e-6)));
              const temple = 0.0775 * girth * Math.sqrt(1 - ahead * ahead);
              if (hy > -0.03 && sx * rootSide < temple) sx += (rootSide * temple - sx) * sstep(0.060, 0.050, hy);
            }
          }
          pts.push([sx, sy, sz]); } }
      if (lock && !FEM) {   // short hair: the locks lean their own way
        const hold = 0.30 + 0.35 * rnd(), spread = Math.min(1, Math.hypot(lock[0] - px, lock[1] - py, lock[2] - pz) / LOCK), long = Math.hypot(pts[SEGS][0] - px, pts[SEGS][1] - py, pts[SEGS][2] - pz), way = 0.24 * crownF0(py) * long, near = Math.min(1, 0.45 * long / (1e-6 + spread * LOCK)) * sstep(0.008, 0.020, long), root = [px, py, pz];
        for (let s = 1; s <= SEGS; s++) { const f = s / SEGS, k = hold * sstep(0.15, 1, f); for (let c = 0; c < 3; c++) pts[s][c] += (lock[c] - root[c]) * k * near + (lock[3 + c] - 0.5) * way * f * (c === 1 ? 0.7 : 1); }
        deep = (0.55 + 0.45 * rnd()) * (1 - 0.36 * spread * spread);
      }
      if (lock && FEM) {
        const hold = 0.50 + 0.28 * rnd(), body = rnd(), spread = Math.min(1, Math.hypot(lock[0] - px, lock[1] - py, lock[2] - pz) / LOCK), side = Math.min(1, Math.hypot(px, Math.min(0, pz - HEADC.z)) / 0.08);
        for (let s = 1; s <= SEGS; s++) { const k = hold * sstep(0.12, 0.90, s / SEGS); pts[s][0] += (lock[0] - px) * k; pts[s][2] += (lock[2] - pz) * k; }
        const v0 = pz - HEADC.z, fwd = lock[2] - HEADC.z + 0.03 * (lock[3] - 0.5) > 0.012 ? 1 : -1;
        deep = (0.50 + 0.50 * body) * (1 - 0.34 * spread * spread); drape(pts, 0.003 + 0.011 * body, fwd, 0.55 + 0.35 * lock[4]);
        cutTo(pts, HEADC.y - 0.232 - 0.014 * sstep(0.02, -0.06, v0) + 0.018 * (lock[4] - 0.5) + 0.010 * (rnd() - 0.5) * side);
        for (let s = 1; s <= SEGS; s++) { const f = s / SEGS, a = 6.283 * ((1.35 + 0.5 * lock[5]) * f + lock[3]), k = (0.0055 + 0.004 * lock[4]) * sstep(0.30, 0.90, f); pts[s][0] += Math.sin(a) * k; pts[s][2] += Math.cos(a) * k * 0.6; }
      }
      // a strand that would hang loose over the forehead is left out
      if (lock && FEM && pts.some(([x, y, z]) => (y - HEADC.y < -0.06 && y - HEADC.y > -0.135 && z - HEADC.z > 0.034) || (y - HEADC.y < -0.05 && Math.abs(x) < 0.064 && z > HEADC.z - 0.005) || (y - HEADC.y < 0.005 && Math.abs(x) < 0.058 && z > HEADC.z + 0.005) || (y - HEADC.y < 0.010 && y - HEADC.y >= -0.075 && z - HEADC.z > 0.044))) { STRAY.n++; continue; }
      if (FEM && coat === coats.scalp && pts.some(([x, y, z], s) => s > 1 && y - HEADC.y > 0.010 && y - HEADC.y < 0.050 && z - HEADC.z > 0.050 && Math.abs(x) < 0.068)) { STRAY.n++; continue; }
      coat.p.push(...pts[0], ...pts[1]); coat.r.push(px, py, pz, px, py, pz); coat.n.push(nx, ny, nz, nx, ny, nz);
      let primary = AB[2 * own], secondary = AB[2 * own + 1], weight = AW[own];
      coat.b.push(primary, secondary, primary, secondary); coat.w.push(weight, weight);
      coat.sf.push(geo.getAttribute('aSoft').array[own], geo.getAttribute('aSoft').array[own]);
      const shade = (0.62 + 0.38 * Math.max(0, ny * 0.6 + 0.4)) * (0.85 + 0.3 * rnd()), k = coat.tone;
      if (lock) {
        const toneV = 0.72 + 0.34 * rnd() + 0.22 * lock[5], hl = sstep(0.85, 1.25, toneV);
        const hr = k.r * toneV * (1 + 0.12 * hl), hg = k.g * toneV * (1 - 0.04 * hl), hb = k.b * toneV * (1 - 0.22 * hl);
        const lit = f => shade * deep * (0.62 + 0.30 * sstep(0, 0.30, f) + 0.34 * sstep(0.35, 1, f));
        // out from the head, and along the strand: what the light needs to know
        const face = p => { const h = p[1] - HEADC.y, X = p[0], Y = Math.max(0, h) * 0.9 + 0.012, Z0 = p[2] - HEADC.z + 0.012, l = Math.hypot(X, Y, Z0) || 1; return [X / l, Y / l, Z0 / l]; };
        const run = s => { const A = pts[Math.max(0, s - 1)], B = pts[Math.min(SEGS, s + 1)], l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1; return [(B[0] - A[0]) / l, (B[1] - A[1]) / l, (B[2] - A[2]) / l]; };
        const N = pts.map(face), T = pts.map((_, s) => run(s)); coat.n.length -= 6; coat.r.length -= 6; coat.n.push(...N[0], ...N[1]); coat.r.push(...T[0], ...T[1]);
        { const g0 = lit(0), g1 = lit(1 / SEGS); coat.c.push(hr * g0, hg * g0, hb * g0, hr * g1, hg * g1, hb * g1); }
        for (let s = 1; s < SEGS; s++) {
          const sf = geo.getAttribute('aSoft').array[own], sf0 = s / SEGS, sf1 = (s + 1) / SEGS;
          const g0 = lit(sf0), g1 = lit(sf1);
          coat.p.push(...pts[s], ...pts[s + 1]); coat.r.push(...T[s], ...T[s + 1]); coat.n.push(...N[s], ...N[s + 1]);
          // the ends lie on the shoulders, so they follow the chest more than the head
          const w0 = 1 - 0.65 * sstep(NECK.y + 0.050, NECK.y - 0.070, pts[s][1]), w1 = 1 - 0.65 * sstep(NECK.y + 0.050, NECK.y - 0.070, pts[s + 1][1]);
          coat.b.push(2, 1, 2, 1); coat.w.push(w0, w1); coat.sf.push(sf, sf);
          coat.c.push(hr * g0, hg * g0, hb * g0, hr * g1, hg * g1, hb * g1);
        }
      } else {
        coat.c.push(k.r * shade * 0.8, k.g * shade * 0.8, k.b * shade * 0.8, k.r * shade, k.g * shade, k.b * shade);
        for (let s = 1; s < SEGS; s++) { const sf = geo.getAttribute('aSoft').array[own], lit = shade * (1 + 0.5 * s / SEGS); coat.p.push(...pts[s], ...pts[s + 1]); coat.r.push(px, py, pz, px, py, pz); coat.n.push(nx, ny, nz, nx, ny, nz); coat.b.push(primary, secondary, primary, secondary); coat.w.push(weight, weight); coat.sf.push(sf, sf); coat.c.push(k.r * lit, k.g * lit, k.b * lit, k.r * lit, k.g * lit, k.b * lit); }
      }
    }
  }
  // Hair is lit along the strand, not across a surface (Kajiya-Kay), with two bands of shine set apart by the
  // tilted scales on every hair (Marschner): a pale one off the surface, and one that carries the hair's own colour.
  const hairLight = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n      varying vec3 vStrand; varying float vPick; varying vec3 vHairAt; varying float vHairUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n      vHairAt = position; vHairUp = (modelMatrix * vec4(mat3(zBone()) * normalize(position - vec3(' + [HEADC.x || 0, HEADC.y, HEADC.z].map(v => v.toFixed(5)).join(', ') + ')), 0.0)).y; vStrand = (modelViewMatrix * vec4(mat3(zBone()) * aRoot, 0.0)).xyz; vPick = fract(sin(float(gl_VertexID / ' + (FEM ? 24 : 10) + ') * 12.9898) * 43758.5453);');
    shader.uniforms.uSnowHair = uSnowHair;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n      varying vec3 vStrand; varying float vPick; varying vec3 vHairAt; varying float vHairUp; uniform float uSnowHair;' + SNOW_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(2.7, 2.78, 2.9), snowLying(vHairAt * 0.9, vec3(0.0, vHairUp, 0.0), uSnowHair * 0.45));')
      .replace('#include <lights_lambert_pars_fragment>', `
      varying vec3 vViewPosition;
      struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
      float hairBand(vec3 T, vec3 H, float power) { float th = dot(T, H); return smoothstep(-1.0, 0.0, th) * pow(sqrt(max(0.0, 1.0 - th * th)), power); }
      void RE_Direct_Lambert(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
        vec3 T = normalize(vStrand), L = directLight.direction, H = normalize(L + geometryViewDir);
        float side = clamp(dot(geometryNormal, L) * 0.65 + 0.35, 0.0, 1.0), tl = dot(T, L), along = sqrt(max(0.0, 1.0 - tl * tl)), jitter = (vPick - 0.5) * 0.16;
        vec3 inner = directLight.color * side;
        reflectedLight.directDiffuse += inner * (0.45 + 0.55 * along) * BRDF_Lambert(material.diffuseColor) * 1.25;
        float first = hairBand(normalize(T + geometryNormal * (-0.10 + jitter)), H, 90.0), second = hairBand(normalize(T + geometryNormal * (0.14 + jitter)), H, 22.0);
        reflectedLight.directDiffuse += inner * side * (vec3(1.0, 0.92, 0.82) * 0.020 * first + material.diffuseColor * 0.55 * second * (0.5 + vPick));
      }
      void RE_IndirectDiffuse_Lambert(const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
        reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert(material.diffuseColor);
      }
      #define RE_Direct RE_Direct_Lambert
      #define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`);
  };
  hairGroup.userData.strands = {}; hairGroup.userData.leftOut = STRAY.n; hairGroup.userData.uHairOn = uHairOn;
  for (const [name, coat] of Object.entries(coats)) {
    const g = new THREE.BufferGeometry();
    // The strands in mixed order, so that any share of them, taken from the front, still covers the whole head (see viewed()).
    const points = 2 * (name === 'scalp' ? LH.scalpSegs ?? (FEM ? 12 : 5) : 1), total = coat.p.length / 3 / points, order = Uint32Array.from({ length: total }, (_, i) => i);
    for (let i = total - 1, seed = 71; i > 0; i--) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; const j = Math.floor(seed / 4294967296 * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    for (const [key, size] of [['p', 3], ['c', 3], ['n', 3], ['b', 2], ['w', 1], ['sf', 1], ['r', 3]]) {
      const from = coat[key], block = points * size, to = new Float32Array(total * block); if (from.length !== to.length) throw new Error(`hair ${name}.${key}: ${from.length} values for ${to.length}`);
      for (let i = 0; i < total; i++) { const a = order[i] * block, b = i * block; for (let k = 0; k < block; k++) to[b + k] = from[a + k]; }
      coat[key] = to;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(coat.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(coat.c, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(coat.n, 3));
    g.setAttribute('aBone', new THREE.Float32BufferAttribute(coat.b, 2)); g.setAttribute('aBoneW', new THREE.Float32BufferAttribute(coat.w, 1)); g.setAttribute('aSoft', new THREE.Float32BufferAttribute(coat.sf, 1)); g.setAttribute('aRoot', new THREE.Float32BufferAttribute(coat.r, 3));
    const shiny = name === 'scalp', m = shiny ? new THREE.MeshLambertMaterial({ vertexColors: true, ...coat.opts }) : new THREE.LineBasicMaterial({ vertexColors: true, ...coat.opts });
    m.customProgramCacheKey = () => 'human-hair-' + (FEM ? 'f-' : 'm-') + name;
    m.onBeforeCompile = shader => { rigShader(shader); shader.uniforms.uHair = uHairOn; if (shiny) hairLight(shader);
      if (shiny && FEM) { shader.uniforms.uHairLie = uHairLie;   // lying back, the long locks fall behind onto the pillow
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n      uniform float uHairLie;').replace('vec3 p0 = position;', `vec3 p0 = position;
        { float low = p0.y - ${HEADC.y.toFixed(5)}, w = uHairLie * smoothstep(0.03, -0.11, low), z0 = p0.z - ${HEADC.z.toFixed(5)}, back = max(0.0, z0 + 0.075) * 0.72 * w;
          p0.z -= back; p0.y += back * 0.22; p0.x += sign(p0.x) * w * (0.012 + 0.10 * back + 0.09 * smoothstep(-0.10, -0.24, low) * smoothstep(0.02, 0.07, abs(p0.x))); }`); } };
    const lines = new THREE.LineSegments(g, m); lines.frustumCulled = false; lines.name = name + ' hair'; lines.userData.points = points; hairGroup.add(lines);
    hairGroup.userData.strands[name] = coat.p.length / 6;
  }
}
const CLOTHES = { on: true, group: new THREE.Group() };
own(CLOTHES.group);
// photos of real fabric (companion-denim.webp, companion-knit.webp): 4 inches of cloth per repeat. Without the file the clothes keep their drawn weave.
const FABRIC = {};
function fabricPhoto(name) {
  if (!name) return null;
  if (FABRIC[name]) return FABRIC[name];
  const on = { value: 0 }, tex = new THREE.TextureLoader().load(new URL('./companion-' + name + '.webp', import.meta.url).href, t => { on.value = 1; }, undefined, () => { on.value = 0; });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
  return FABRIC[name] = { tex: { value: tex }, on };
}
// Snow lying on hair and cloth: clumps of flakes that hold on to the strands and threads and move with them, on
// whatever faces up. p is a spot on the body at rest, much is 0 to 1 (how covered an up-facing patch is).
const uSnowHair = { value: 0 }, uSnowCloth = { value: 0 };
const SNOW_GLSL = `
      float flakeHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float flakeLayer(vec3 p, float much) { vec3 c = floor(p), f = fract(p) - 0.5, j = (vec3(flakeHash(c + 1.3), flakeHash(c + 4.1), flakeHash(c + 7.9)) - 0.5) * 0.5; float r = 0.26 + 0.22 * flakeHash(c + 9.7);
        vec3 q = f - j; float ragged = 1.0 + 0.42 * sin(q.x * 17.0 + r * 90.0) * sin(q.y * 15.0 + r * 50.0) + 0.30 * sin(q.z * 21.0 + q.x * 9.0 + r * 70.0);
        return step(flakeHash(c), much) * (1.0 - smoothstep(r * 0.62, r * 0.9, length(q) * ragged)); }
      float snowLying(vec3 p, vec3 n, float much) { if (much < 0.004) return 0.0; p = mat3(0.81, 0.33, -0.48, -0.10, 0.89, 0.44, 0.58, -0.31, 0.76) * p;   // turned, so the clumps never line up with the body
       
        float up = smoothstep(0.10, 0.80, n.y), m = much * up, far = smoothstep(0.25, 0.8, length(fwidth(p)) / 0.007);
        float flakes = max(flakeLayer(p / 0.0075, m), max(flakeLayer(p.yzx * mat3(0.90, 0.30, -0.32, -0.21, 0.93, 0.29, 0.38, -0.19, 0.90) / 0.0062 + 3.7, m), flakeLayer(p / 0.0105 + 8.3, m * 0.8)));
        return clamp(max(mix(flakes, 0.62 * m, far), smoothstep(0.72, 1.0, m + 0.25 * (flakeHash(floor(p / 0.004)) - 0.5)) * 0.9), 0.0, 1.0); }`;
const clothes = createClothes(THREE, { FEM, Z, HIP, SH, EL, WR, HP, KN, AN, NECK, HEADC, aD, aN, core, upperArm, part, geo, hairs: hairGroup.children, canonical: b => motion.canonical(b), bones: uBones, breath: uBreath, group: CLOTHES.group,
  rigShader, snow: { much: uSnowCloth, glsl: SNOW_GLSL }, pose: () => currentPose, floor: () => ROOT.position.y || 0, shoes: () => shoes.shoeCapsules(), chair: () => env.chair?.(), guest: () => env.guest?.() });
const CLOTH = clothes.state;

const eyes = createEyes(THREE, HEADC, socket, sdHead, rigShader, skinMat, FEM ? { eyeZ: .0705, eyeW: 1.08, open: .0076, openLow: .0033, lidTop: .0102, lashLen: 1.45, liner: 1, ...LOOK } : LOOK);
hairGroup.add(eyes.group);
const eyeOrigin = V(0, HEADC.y + 0.004, HEADC.z + 0.088), eyeWorld = V(0, 0, 0), eyeTarget = V(0, 0, 0), targetWorld = V(0, 0, 0);
function stepEyes(dt) {
  if (!(dt > 0)) return;
  const target = env.eyeTarget?.(targetWorld);
  let visible = false;
  if (target) {
    headB.localToWorld(eyeWorld.copy(eyeOrigin).sub(headB.userData.at));
    headB.worldToLocal(eyeTarget.copy(target)).add(headB.userData.at);
    const dx = eyeTarget.x, dy = eyeTarget.y - eyeOrigin.y, dz = eyeTarget.z - eyeOrigin.z;
    visible = dz > 0 && Math.abs(dx) < 3.1 * dz && Math.abs(dy) < 1.4 * Math.hypot(dx, dz);
  }
  eyes.step(dt, visible ? eyeTarget : null, 0);
}

 
const POSES = {
  'NEUTRAL': { sh: [2, 3, 0], el: [-14, -14, 0], wr: [-2, 0, -5] },
  'SIT': { root: { y: FEM ? 0.480 : 0.505 }, chest: [-11, 0, 0], hp: [-86, 4, 3], kn: [88, 0, 0], an: [-2, 0, 0], sh: [-18, 10, 2], el: [-58, -14, 0], wr: [8, 0, 0] },
  'CROUCH': { root: { y: FEM ? 0.6405 : 0.689 }, chest: [18, 0, 0], hp: [-52, 4, 2], kn: [88, 0, 0], an: [-36, 0, 0], sh: [-20, 4, 5], el: [-38, -14, 0], wr: [-4, 0, -4] },
  // a friendly wave: upper arm out at about shoulder height, a soft bend at the elbow, palm to the front (the palm is turned from the shoulder, not by twisting the elbow)
  'WAVE': { shR: [-80, 0, 75], elR: [-72, 0, 0], wrR: [0, 0, 0], shL: [2, 3, 0], elL: [-14, -14, 0], wrL: [-2, 0, -5] },
  'ARMS OUT': { sh: [0, 0, 78] },
};
const JOINTS = ['chest', 'head', 'jaw', ...['sh', 'el', 'wr', 'hp', 'kn', 'an'].flatMap(j => [j + 'L', j + 'R'])];
const LIMITS = {
  chest: [[-25, 75], [-40, 40], [-30, 30]], head: [[-55, 50], [-75, 75], [-40, 40]], jaw: [[0, 25], [0, 0], [0, 0]],
  sh: [[-180, 50], [-95, 95], [-32, 170]], el: [[-150, 0], [-90, 90], [0, 0]], wr: [[-70, 70], [0, 0], [-20, 50]],
  hp: [[-120, 20], [-40, 40], [-25, 45]], kn: [[0, 140], [0, 0], [0, 0]], an: [[-20, 65], [0, 0], [-15, 15]],
};
const limitOf = j => LIMITS[j] || LIMITS[j.slice(0, 2)];
const clampPose = (j, a) => { const L = limitOf(j); return a.map((v, i) => THREE.MathUtils.clamp(v, L[i][0], L[i][1])); };
const now = { root: { y: HIP, rx: 0, ry: 0, rz: 0 } }, want = { root: { ...now.root } };
for (const j of JOINTS) { now[j] = [0, 0, 0]; want[j] = [0, 0, 0]; }
const CORR = {}; for (const j of JOINTS) CORR[j] = new THREE.Quaternion();
const RAD = Math.PI / 180;
// SHOES. They are on the feet in every pose but lying in bed. The sole's thickness is added here and nowhere else: standing
// or walking it lifts the whole body (see applyPose), on a seat the hips stay on the seat and it is the feet that are higher
// (Z.ankleY is the height of the ankle joint over the floor, shoes included).
const shoes = createShoes(THREE, { AN, FEM, shin: part.shin, bindInv, snow: { glsl: SNOW_GLSL, amount: uSnowCloth }, leather: fabricPhoto('leather'),
  bones: ['L', 'R'].map(t => ({ an: { node: byName['an' + t], id: BONES.indexOf(byName['an' + t]) }, kn: { node: byName['kn' + t], id: BONES.indexOf(byName['kn' + t]) } })) });
own(shoes.mesh); Z.ankleY += shoes.lift;
let shoesAt = null;   // where they stand while their owner is in bed
const shod = () => currentPose !== 'LIE', soleLift = () => currentPose === 'LIE' || currentPose === 'SIT' ? 0 : shoes.lift;
function stepShoes() { const on = shod(); uShod.value = on ? shoes.sockTop - 0.010 : -9; shoes.update({ worn: on, stand: shoesAt, toes: ['L', 'R'].map(toeBend) }); }
// how far the toes are bent up, in degrees: as the walk says, and standing with the heel up (a crouch) as far as keeps them flat on the floor
const toeBend = t => gait.state.active ? footRig.sides[t].rays[0].lift : soleLift() ? Math.max(0, Math.asin(THREE.MathUtils.clamp(-byName['an' + t].matrixWorld.elements[9], 0, 0.6)) / RAD) : 0;
const gait = createWalk(THREE, { HP, KN, AN, HIP, feet: footRig, now, want, armOut: FEM ? 3.5 : 2.5, shoe: shoes, root: ROOT, female: FEM });
const life = createLife({ JOINTS, now, want, gait, hip: HIP, neutral: POSES.NEUTRAL, female: FEM });
let onWalkDone = null, currentPose = 'NEUTRAL', waveUntil = 0, headBaseYaw = 0, headBasePitch = 0, headHeld = null;
// while they are busy with something their head goes where the task turns it, without the idle sway
const headTo = (pitch, yaw = 0) => { headHeld = pitch == null ? null : [pitch, yaw]; };
// Turns the face toward a point in the room, allowing for how far the body leans, as far as a neck goes. Returns pitch and yaw before that limit.
const _face = V(0, 0, 0);
function headToward(point, hold = true) {
  chest.updateWorldMatrix(true, false); chest.worldToLocal(_face.copy(point)).sub(headB.position); _face.y -= HEADC.y + 0.004 - NECK.y;
  const yaw = Math.atan2(_face.x, _face.z) / RAD, pitch = -Math.atan2(_face.y, Math.hypot(_face.x, _face.z)) / RAD;
  if (hold) headTo(THREE.MathUtils.clamp(pitch, -25, 32), THREE.MathUtils.clamp(yaw * 0.85, -58, 58));
  return [pitch, yaw];
}
function bakeOffset() {
  if (gait.offset.x === 0 && gait.offset.z === 0) return;
  const fwdV = new THREE.Vector3(gait.offset.x, 0, gait.offset.z).applyQuaternion(ROOT.quaternion);
  ROOT.position.add(fwdV);
  gait.offset.set(0, 0, 0);
}
function worldPos(out = new THREE.Vector3()) {
  out.set(gait.offset.x, 0, gait.offset.z).applyQuaternion(ROOT.quaternion).add(ROOT.position);
  out.y = ROOT.position.y;
  return out;
}
// Called before each frame with the camera and the height of the picture in pixels. Off camera nothing of the body is drawn,
// and from further away fewer strands of hair are: each is a pixel wide at least, so a small head needs far fewer to look the same.
const VIEW = { ball: new THREE.Sphere(), at: new THREE.Vector3(), eye: new THREE.Vector3(), inv: new THREE.Matrix4(), parts: null, hair: null };
function viewed(camera, pixels) {
  if (!VIEW.parts) {
    VIEW.parts = []; VIEW.hair = [];
    for (const o of [skin, CLOTHES.group, hairGroup, shoes.mesh]) o.traverse(m => { if ((m.isMesh || m.isLine) && !m.frustumCulled) { m.frustumCulled = true; VIEW.parts.push(m); if (m.userData.points) VIEW.hair.push(m); } });
  }
  worldPos(VIEW.at); VIEW.at.y += 0.8;
  for (const m of VIEW.parts) { VIEW.ball.center.copy(VIEW.at); VIEW.ball.radius = 2.2; (m.boundingSphere ||= new THREE.Sphere()).copy(VIEW.ball.applyMatrix4(VIEW.inv.copy(m.matrixWorld).invert())); }
  const far = Math.max(0.05, camera.getWorldPosition(VIEW.eye).distanceTo(VIEW.at) - 0.6), head = 0.25 / (2 * far * Math.tan(camera.fov * Math.PI / 360)) * pixels;   // how many pixels high the head is, at most
  const share = Math.min(1, Math.max(0.07, (head / 200) ** 1.5));
  for (const m of VIEW.hair) { const n = m.geometry.attributes.position.count / m.userData.points; m.geometry.setDrawRange(0, m.name === 'scalp hair' ? Math.ceil(n * share) * m.userData.points : Infinity); }
  return share;
}
function turn(deltaRad) {
  if (!deltaRad) return;
  const before = worldPos(new THREE.Vector3());
  ROOT.rotation.y += deltaRad;
  ROOT.updateMatrixWorld(true);
  const after = worldPos(new THREE.Vector3());
  ROOT.position.x += before.x - after.x;
  ROOT.position.z += before.z - after.z;
}
const eyeCamBind = V(0, HEADC.y + 0.004, HEADC.z + 0.115);
const eyeLookBind = V(0, HEADC.y + 0.004, HEADC.z + 1.2);
function eyePose(posOut, lookOut) {
  headB.localToWorld(posOut.copy(eyeCamBind).sub(headB.userData.at));
  headB.localToWorld(lookOut.copy(eyeLookBind).sub(headB.userData.at));
}
function wave() {
  bakeOffset();
  if (gait.state.active || gait.state.engaged) gait.reset();
  setPose('WAVE');
  waveUntil = breathT + 3.0;
}
function startWalk(options = {}, cb = null) {
  bakeOffset();
  onWalkDone = cb;
  waveUntil = 0;
  const from = life.leave();
  setPose('NEUTRAL'); snap();
  return gait.start({ ...options, from });
}
function setPose(name) {
  handRig.set('L', null); handRig.set('R', null);
  bakeOffset();
  if (gait.state.active || gait.state.engaged) gait.reset();
  currentPose = name;
  if (name !== 'WAVE') waveUntil = 0;
  headBaseYaw = 0; headBasePitch = 0;
  const P0 = POSES[name] || POSES.NEUTRAL;
  want.root = { y: P0.root?.y ?? HIP, rx: P0.root?.rx ?? 0, ry: P0.root?.ry ?? 0, rz: P0.root?.rz ?? 0 };
  for (const j of JOINTS) {
    const base = j.length === 3 && j !== 'jaw' ? j.slice(0, 2) : j;
    want[j] = clampPose(j, P0[j] ?? P0[base] ?? [0, 0, 0]);
  }
}
function lieIn({ hipY, shoes: place = null } = {}) {
  shoesAt = place;
  handRig.set('L', null); handRig.set('R', null);
  bakeOffset();
  if (gait.state.active || gait.state.engaged) gait.reset();
  currentPose = 'LIE';
  waveUntil = 0;
  headBaseYaw = 0; headBasePitch = 14;
  const P = { chest: [0, 0, 0], head: [14, 0, 0], hp: [0, 3, 2], kn: [6, 0, 0], an: [2, 0, 0], sh: [10, 3, 9], el: [-2, -30, 0], wr: [2, 0, -2] };
  want.root = { y: hipY ?? HIP, rx: -90, ry: 0, rz: 0 };
  for (const j of JOINTS) {
    const base = j.length === 3 && j !== 'jaw' ? j.slice(0, 2) : j;
    want[j] = clampPose(j, P[j] ?? P[base] ?? [0, 0, 0]);
  }
}
function sitIn(seat = {}) {
  bakeOffset(); life.leave();
  if (gait.state.active || gait.state.engaged) gait.reset();
  currentPose = 'SIT';
  waveUntil = 0;
  const hipH = THREE.MathUtils.clamp((seat.hipH ?? (FEM ? 0.535 : 0.545)) + (FEM ? -0.004 : 0.004), 0.40, 0.80);
  const thighDrop = Math.max(0, hipH - (Z.ankleY + Z.shin + 0.018));
  const hipDeg = -(90 - Math.asin(Math.min(0.45, thighDrop / Z.thigh)) * 180 / Math.PI);
  const kneeDeg = seat.legRest ? Math.max(14, -hipDeg - (seat.legRest + 6)) : Math.min(102, -hipDeg + 2);
  const anDeg = seat.legRest ? 16 : -(hipDeg + kneeDeg);
  // seat.rx: the whole body leans back into the chair by this much (degrees, negative); without it only the chest tips
  const reclineDeg = seat.rx != null ? seat.rx * 0.8 : -THREE.MathUtils.clamp((seat.recline ?? 0.20) * 180 / Math.PI * 0.85, 8, 20);
  const shY = hipH + (FEM ? 0.476 : 0.500);
  let sh, el, wr;
  if (seat.arms && seat.arms.l && seat.arms.up) {
    const dx = Math.max(0.03, seat.arms.l - Z.shoulderX);
    const totalOutRad = Math.asin(Math.min(0.62, dx / Z.upperArm));
    const shZ = totalOutRad * 180 / Math.PI - Z.armHang;
    const elY = shY - Z.upperArm * Math.cos(totalOutRad);
    const dy = THREE.MathUtils.clamp(elY - seat.arms.up, -0.04, Z.forearm * 0.68);
    const downDeg = Math.asin(THREE.MathUtils.clamp(dy / Z.forearm, -0.25, 0.72)) * 180 / Math.PI;
    const shX = 4 - reclineDeg * 0.35;
    const elX = -(90 - downDeg + shX * 0.4);
    sh = [shX, 2, shZ];
    el = [elX, -52, 0];
    wr = [10, 0, -4];
  } else {
    
    const shX = Math.max(4, -reclineDeg * 0.6);
    const armWorldFwd = Math.max(0, -reclineDeg - shX);
    const elY = shY - Z.upperArm * Math.cos(armWorldFwd * RAD);
    const thighTopY = hipH + (FEM ? 0.008 : 0.014);
    const dropNeeded = THREE.MathUtils.clamp(elY - thighTopY, 0.06, Z.forearm * 0.96);
    const forearmFromVert = Math.acos(THREE.MathUtils.clamp(dropNeeded / Z.forearm, 0.1, 0.96)) * 180 / Math.PI;
    const elX = -Math.max(18, forearmFromVert - armWorldFwd);
    sh = [shX, 18, -4];
    el = [elX, -52, 0];
    wr = [18, 0, -6];
  }
  headBaseYaw = 0;
  headBasePitch = Math.max(0, -reclineDeg * 0.35);
  if (seat.lookAt) {
    const hx = ROOT.position.x, hy = ROOT.position.y + hipH + (HEADC.y - HIP), hz = ROOT.position.z;
    const dx = seat.lookAt.x - hx, dy = seat.lookAt.y - hy, dz = seat.lookAt.z - hz;
    const ry = ROOT.rotation.y, cs = Math.cos(ry), sn = Math.sin(ry);
    const localX = dx * cs - dz * sn;
    const localZ = dx * sn + dz * cs;
    headBaseYaw = THREE.MathUtils.clamp(Math.atan2(localX, Math.max(0.2, localZ)) * 180 / Math.PI, -52, 52);
    headBasePitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(localX, localZ)) * 180 / Math.PI - reclineDeg * 0.65, -20, 28);
  }
  const P = {
    root: { y: hipH },
    chest: [seat.rx != null ? 0 : reclineDeg, 0, 0],
    head: [headBasePitch, headBaseYaw, 0],
    hp: [hipDeg, 4, 3],
    kn: [kneeDeg, 0, 0],
    an: [anDeg, 0, 0],
    sh, el, wr,
  };
  want.root = { y: P.root.y, rx: seat.rx ?? 0, ry: 0, rz: 0 };
  for (const j of JOINTS) {
    const base = j.length === 3 && j !== 'jaw' ? j.slice(0, 2) : j;
    want[j] = clampPose(j, P[j] ?? P[base] ?? [0, 0, 0]);
  }
}
function syncBones() {
  ROOT.updateMatrixWorld(true);
  for (let i = 0; i < BONES.length; i++) uBones.value[i].multiplyMatrices(BONES[i].matrixWorld, bindInv[i]);
}
// The skin as it is posed now, as points in the room: every `every`-th point carried by a bone whose name fits `test`.
const _skinPick = {};
function skinPoints(test, every = 3) {
  syncBones();
  const g = skin.geometry, P = g.attributes.position.array, BI = g.attributes.aBone.array, BW = g.attributes.aBoneW.array, M = uBones.value, key = test.source + '/' + every;
  let ids = _skinPick[key];
  if (!ids) { const nm = new Map(Object.entries(byName).map(([k, o]) => [o, k])); ids = _skinPick[key] = []; for (let i = 0; i < P.length / 3; i += every) if (test.test(nm.get(BONES[BI[i * 2]]) || '')) ids.push(i); }
  const m = new THREE.Matrix4(), out = [];
  for (const i of ids) { const w = BW[i], a = M[BI[i * 2]].elements, b = M[BI[i * 2 + 1]].elements; for (let k = 0; k < 16; k++) m.elements[k] = a[k] * w + b[k] * (1 - w); out.push(V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(m)); }
  return out;
}
// REACH. Puts a hand somewhere: that side's shoulder, elbow and wrist are turned, within what each joint can do, until
// the middle of the palm is at the given point and (if a direction is given) the palm faces that way. Worked out by
// trying each joint a degree and seeing where the palm goes. It returns how far off the palm still is.
const PALM = { L: { p: V(WR.x + aD[0] * 0.072 - aN[0] * 0.014, WR.y + aD[1] * 0.072 - aN[1] * 0.014, WR.z), n: V(-aN[0], -aN[1], 0) } };
PALM.R = { p: V(-PALM.L.p.x, PALM.L.p.y, PALM.L.p.z), n: V(-PALM.L.n.x, PALM.L.n.y, 0) };
const _r = { p0: V(0, 0, 0), n0: V(0, 0, 0), p1: V(0, 0, 0), n1: V(0, 0, 0) };
function handNow(t, outP, outN) {
  applyPose(0); const wr = byName['wr' + t]; wr.updateWorldMatrix(true, false);
  outP.copy(PALM[t].p).sub(wr.userData.at).applyMatrix4(wr.matrixWorld); outN.copy(PALM[t].n).transformDirection(wr.matrixWorld);
}
function palmNow(t) { const p = V(0, 0, 0), n = V(0, 0, 0); handNow(t, p, n); return { p, n }; }
function reach(side, point, facing, rounds = 3, o = {}) {
  const t = side === 'left' || side === 'L' ? 'L' : 'R', Q = [['sh' + t, 0], ['sh' + t, 1], ['sh' + t, 2], ['el' + t, 0], ['el' + t, 1], ['wr' + t, 0], ['wr' + t, 2]], n = Q.length, wN = facing ? (o.face ?? 0.025) : 0, ROLL = o.roll ?? 30;
  const { p0, n0, p1, n1 } = _r, e = new Float64Array(6), J = Q.map(() => new Float64Array(6)), A = Array.from({ length: 6 }, () => new Float64Array(7));
  const put = (j, i, v) => { now[j][i] = want[j][i] = v; };
  for (const [j] of Q) for (let i = 0; i < 3; i++) want[j][i] = now[j][i];
  for (let it = 0; it < rounds; it++) {
    handNow(t, p0, n0);
    e[0] = point.x - p0.x; e[1] = point.y - p0.y; e[2] = point.z - p0.z; e[3] = facing ? wN * (facing.x - n0.x) : 0; e[4] = facing ? wN * (facing.y - n0.y) : 0; e[5] = facing ? wN * (facing.z - n0.z) : 0;
    if (Math.hypot(e[0], e[1], e[2], e[3], e[4], e[5]) < 0.0015) break;
    for (let k = 0; k < n; k++) { const [j, i] = Q[k], keep = now[j][i]; put(j, i, keep + 1); handNow(t, p1, n1); put(j, i, keep);
      J[k][0] = p1.x - p0.x; J[k][1] = p1.y - p0.y; J[k][2] = p1.z - p0.z; J[k][3] = wN * (n1.x - n0.x); J[k][4] = wN * (n1.y - n0.y); J[k][5] = wN * (n1.z - n0.z); }
    for (let a = 0; a < 6; a++) { for (let b = 0; b < 6; b++) { let v = a === b ? 4e-6 : 0; for (let k = 0; k < n; k++) v += J[k][a] * J[k][b]; A[a][b] = v; } A[a][6] = e[a]; }
    for (let c = 0; c < 6; c++) {
      let piv = c; for (let r = c + 1; r < 6; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      const tmp = A[c]; A[c] = A[piv]; A[piv] = tmp; const dv = A[c][c] || 1e-12;
      for (let r = 0; r < 6; r++) if (r !== c) { const f = A[r][c] / dv; if (f) for (let q = c; q < 7; q++) A[r][q] -= f * A[c][q]; }
    }
    for (let k = 0; k < n; k++) { const [j, i] = Q[k], L = limitOf(j)[i]; let dq = 0; for (let a = 0; a < 6; a++) dq += J[k][a] * A[a][6] / (A[a][a] || 1e-12);
      // the forearm is not rolled past `roll` at the elbow, nor the elbow folded past 100
      const lo = j.startsWith('el') ? (i === 1 ? -ROLL : i === 0 ? -(o.maxBend ?? 100) : L[0]) : L[0];
      const hi = j.startsWith('el') && i === 1 ? ROLL : L[1];
      put(j, i, THREE.MathUtils.clamp(now[j][i] + THREE.MathUtils.clamp(dq, -12, 12), Math.max(L[0], lo), Math.min(L[1], hi))); }
  }
  handNow(t, p0, n0);
  return { off_mm: +(p0.distanceTo(point) * 1000).toFixed(1), palm_turned_away_deg: facing ? +THREE.MathUtils.radToDeg(n0.angleTo(facing)).toFixed(0) : null };
}
function snap() {
  now.root = { ...want.root };
  for (const j of JOINTS) now[j] = [...want[j]];
  if (currentPose === 'NEUTRAL') handRig.ease(Infinity, RELAXED_HAND, idleHand);
  applyPose(0, currentPose !== 'NEUTRAL');
}
// A hand with nothing to do hangs loose. Working out a seat or a reach (dt 0) measures the hand exactly as it was set.
const idleHand = t => currentPose === 'NEUTRAL' || (currentPose === 'WAVE' && t === 'L');
function applyPose(dt, exact = dt === 0) {
  const f = dt > 0 ? 1 - Math.exp(-Math.min(0.1, dt) * 8) : 1;
  if (dt > 0) life.ease(dt); else { for (const k of ['y', 'rx', 'ry', 'rz']) now.root[k] = want.root[k]; for (const j of JOINTS) for (let i = 0; i < 3; i++) now[j][i] = want[j][i]; }
  now.root.sole ??= soleLift(); now.root.sole += (soleLift() - now.root.sole) * f;
  pelvis.position.set(gait.offset.x + life.stand.x, now.root.y + now.root.sole, gait.offset.z);
  pelvis.rotation.set(now.root.rx * RAD, now.root.ry * RAD, now.root.rz * RAD, 'YXZ');
  for (const j of JOINTS) {
    const b = byName[j]; if (!b) continue;
    const s = j.endsWith('R') ? -1 : 1, a = now[j];
    const zBase = j.startsWith('sh') ? -(Z.armOut - Z.armHang) : 0;
    b.rotation.set(a[0] * RAD, a[1] * s * RAD, (a[2] + zBase) * s * RAD, 'YXZ');
  }
  if (!exact) for (const t of ['L', 'R']) { const h = life.extra(t); if (h) { const w = byName['wr' + t].rotation, s = t === 'R' ? -1 : 1; w.x += h.bend * h.loose * RAD; w.z += h.side * h.loose * s * RAD; } }
  motion.spine?.();
  motion.limbs?.();
  if (dt > 0) handRig.ease(dt, RELAXED_HAND, idleHand);
  handRig.update(uCurl.value, exact, life.extra);
}
let breathT = 0.6;
function stepBreath(dt) {
  breathT += dt * 1.35;
  uBreath.value = 0.0085 * (0.5 + 0.5 * Math.sin(breathT));
  if (!gait.state.active && dt > 0) {
    
    const seen = life.glance(dt);
    const swayAmp = currentPose === 'SIT' && Math.abs(headBaseYaw) > 1 ? 2.2 : 6.0;
    want.head[1] = THREE.MathUtils.clamp(headBaseYaw + seen.yaw * swayAmp, -60, 60);
    want.head[0] = THREE.MathUtils.clamp(headBasePitch + seen.pitch * 1.8, -35, 35);
    if (headHeld) { want.head[0] = headHeld[0]; want.head[1] = headHeld[1]; }
    if (waveUntil > 0) {
      if (breathT >= waveUntil) {
        waveUntil = 0;
        setPose('NEUTRAL');
      } else {
        const wv = Math.sin((breathT - (waveUntil - 3.0)) * 7.5);
        // the hand rocks side to side from the elbow, the wrist following a little
        want.shR[2] = 75 + wv * 2;
        want.elR[0] = -72 + wv * 13;
        want.wrR[2] = wv * 8;
      }
    }
  }
}
function show(on) {
  const v = !!on;
  ROOT.visible = v;
  for (const o of owned) o.visible = v;
}
const _gh = {
  hpL: V(0, 0, 0), knL: V(0, 0, 0), hpR: V(0, 0, 0), knR: V(0, 0, 0),
  pel: V(0, 0, 0), chTop: V(0, 0, 0), shP: V(0, 0, 0), elP: V(0, 0, 0), wrP: V(0, 0, 0),
  pt: [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)],
  bestP: V(0, 0, 0), bestN: V(0, 0, 0), nTmp: V(0, 0, 0),
  axX: V(0, 0, 0), axZ: V(0, 0, 0), rVec: V(0, 0, 0), cross: V(0, 0, 0),
  qSh: new THREE.Quaternion(), qEl: new THREE.Quaternion(),
};
function _capsulePush(p, pr, a, b, ra, rb, outN) {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const ab2 = abx * abx + aby * aby + abz * abz;
  const t = ab2 > 1e-9 ? THREE.MathUtils.clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / ab2, 0, 1) : 0;
  const cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
  const r = ra + (rb - ra) * t;
  const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz;
  const d = Math.hypot(dx, dy, dz);
  const depth = (r + pr) - d;
  if (depth <= 0) return 0;
  if (d > 1e-5) outN.set(dx / d, dy / d, dz / d);
  else outN.set(0, 1, 0);
  return depth;
}
function guardHands() {
  if (!byName.hpL || !byName.knL || !byName.hpR || !byName.knR || !byName.chest) return;
  byName.hpL.getWorldPosition(_gh.hpL); byName.knL.getWorldPosition(_gh.knL);
  byName.hpR.getWorldPosition(_gh.hpR); byName.knR.getWorldPosition(_gh.knR);
  pelvis.getWorldPosition(_gh.pel);
  byName.chest.localToWorld(_gh.chTop.set(0, 0.28, 0));
  const ptR = [Z.rForearm[1] + 0.005, 0.022, 0.022, 0.018];
  const thR0 = Z.rThigh[0] + 0.016, thR1 = Z.rThigh[1] + 0.014;
  const pelR = (FEM ? 0.165 : 0.160) + 0.014, torR = (FEM ? 0.142 : 0.156) + 0.012;
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const shB = byName['sh' + side], elB = byName['el' + side], wrB = byName['wr' + side];
    if (!shB || !elB || !wrB) continue;
    for (let it = 0; it < 12; it++) {
      shB.getWorldPosition(_gh.shP);
      elB.getWorldPosition(_gh.elP);
      wrB.getWorldPosition(_gh.wrP);
      _gh.pt[0].copy(_gh.elP).lerp(_gh.wrP, 0.55);
      _gh.pt[1].copy(_gh.wrP);
      wrB.localToWorld(_gh.pt[2].set(s * aD[0] * 0.065, aD[1] * 0.065, 0));
      wrB.localToWorld(_gh.pt[3].set(s * aD[0] * 0.135, aD[1] * 0.135, 0));
      let bestD = 0;
      for (let k = 0; k < 4; k++) {
        const p = _gh.pt[k], pr = ptR[k];
        const dL = _capsulePush(p, pr, _gh.hpL, _gh.knL, thR0, thR1, _gh.nTmp);
        if (dL > bestD) { bestD = dL; _gh.bestP.copy(p); _gh.bestN.copy(_gh.nTmp); }
        const dR = _capsulePush(p, pr, _gh.hpR, _gh.knR, thR0, thR1, _gh.nTmp);
        if (dR > bestD) { bestD = dR; _gh.bestP.copy(p); _gh.bestN.copy(_gh.nTmp); }
        const dP = _capsulePush(p, pr, _gh.pel, _gh.pel, pelR, pelR, _gh.nTmp);
        if (dP > bestD) { bestD = dP; _gh.bestP.copy(p); _gh.bestN.copy(_gh.nTmp); }
        const dT = _capsulePush(p, pr, _gh.pel, _gh.chTop, torR, torR * 0.92, _gh.nTmp);
        if (dT > bestD) { bestD = dT; _gh.bestP.copy(p); _gh.bestN.copy(_gh.nTmp); }
      }
      if (bestD <= 0.0005) break;
      elB.getWorldQuaternion(_gh.qEl);
      shB.getWorldQuaternion(_gh.qSh);
      _gh.axX.set(1, 0, 0).applyQuaternion(_gh.qEl);
      _gh.rVec.subVectors(_gh.bestP, _gh.elP);
      const gElX = _gh.cross.crossVectors(_gh.axX, _gh.rVec).dot(_gh.bestN);
      _gh.axZ.set(0, 0, 1).applyQuaternion(_gh.qSh);
      _gh.rVec.subVectors(_gh.bestP, _gh.shP);
      const gShZ = _gh.cross.crossVectors(_gh.axZ, _gh.rVec).dot(_gh.bestN);
      _gh.axX.set(1, 0, 0).applyQuaternion(_gh.qSh);
      const gShX = _gh.cross.crossVectors(_gh.axX, _gh.rVec).dot(_gh.bestN);
      const denom = gElX * gElX + gShZ * gShZ + gShX * gShX + 1e-4;
      const maxG = Math.max(Math.abs(gElX), Math.abs(gShZ), Math.abs(gShX)) + 1e-3;
      const alpha = Math.min((bestD + 0.0012) / denom, 0.35 / maxG);
      elB.rotation.x = THREE.MathUtils.clamp(elB.rotation.x + gElX * alpha, -145 * RAD, 0);
      shB.rotation.z += gShZ * alpha;
      shB.rotation.x += gShX * alpha;
      shB.updateMatrixWorld(true);
    }
  }
}
function frame(dt) {
  const wasWalking = gait.state.active;
  if (wasWalking) gait.tick(dt);
  if (wasWalking && !gait.state.active) {
    
    bakeOffset();
    gait.reset();
    setPose('NEUTRAL');
    const cb = onWalkDone; onWalkDone = null;
    if (cb) cb();
  }
  if (dt > 0) {
    const idle = currentPose === 'NEUTRAL' && !headHeld, still = idle && !gait.state.active && !gait.state.engaged && !env.busy?.();
    if (currentPose === 'NEUTRAL' && !gait.state.active) life.shift(dt, still); else if (life.stand.on) life.leave();
    life.loosen(dt, t => idle && !Object.keys(handRig.hands[t].settings).length);
  }
  applyPose(dt, false);
  { const m = byName.head.matrixWorld.elements; uHairLie.value = sstep(0.35, 0.85, 1 - m[5]); }   // how far back the head is lying
  stepBreath(dt);
  stepEyes(dt);
  ROOT.updateMatrixWorld(true);
  guardHands();
  ROOT.updateMatrixWorld(true);
  for (let i = 0; i < BONES.length; i++) uBones.value[i].multiplyMatrices(BONES[i].matrixWorld, bindInv[i]);
  uploadBones(); stepShoes();
  if (ROOT.visible && dt > 0) clothes.step(dt);
}
function dispose() {
  eyes.dispose(); shoes.dispose(); skinMat.dispose(); boneMap.dispose(); clothes.dispose();
  for (const o of owned) o.removeFromParent();
}
const RELAXED_HAND = {
  little: { mcp: 24, pip: 32, dip: 18, spread: -3, cup: 6 },
  ring:   { mcp: 20, pip: 26, dip: 15, spread: -1, cup: 3 },
  middle: { mcp: 15, pip: 21, dip: 12, spread:  0, cup: 1 },
  index:  { mcp: 11, pip: 16, dip:  9, spread:  2, cup: 0 },
  thumb:  { opposition: 16, abduction: 6, flexion: 6, thumbMcp: 10, ip: 8 },
};
handRig.set('L', RELAXED_HAND);
handRig.set('R', RELAXED_HAND);
setPose('NEUTRAL'); snap(); frame(0);
clothes.settle(45);
// how far a breath lifts one spot of the skin, the same sum as in rigShader
const breathAt = i => { const p = skin.geometry.attributes.position.array, b = uBreath.value; if (!b || motion.canonical(skin.geometry.attributes.aBone.array[i * 2]) !== 1) return 0; const s = (a, c, x) => { const t = Math.min(1, Math.max(0, (x - a) / (c - a))); return t * t * (3 - 2 * t); }; return b * s(HIP + 0.16, HIP + 0.44, p[i * 3 + 1]) * s(-0.04, 0.10, p[i * 3 + 2]); };
return { breathAt, breathing: () => uBreath.value / 0.0085, root: ROOT, POSES, setPose, sitIn, lieIn, snap, syncBones, skinPoints, reach, palm: palmNow, hands: handRig, applyPose, limitOf, Z, uBones, meshes: MESH_OUT, show, frame, dispose, snow: (hair, cloth) => { uSnowHair.value = hair; uSnowCloth.value = cloth; }, walk: { start: startWalk, stop: gait.stop, read: gait.read, reset: gait.reset }, bones: byName, BONES, now, want, skin, hair: hairGroup, CLOTHES, CLOTH, clothes, shoes, shoeCapsules: shoes.shoeCapsules, worldPos, viewed, turn, wave, eyePose, headTo, headToward, bakeOffset, get poseName() { return currentPose; } };
}
