import * as THREE from 'three';

// Thousands of tufts, leaves or boughs in one instanced mesh are cheap to ask for, but the graphics card then works through
// every one of them each frame, also those behind the camera. Cut into square patches of ground, only the patches in view
// are drawn. Nothing about the plants changes. Instances that were cleared away (scaled to nothing) are left out.
// `mesh` is replaced by a group of the same name; setMatrixAt(i, matrix) on the group still finds instance i.
export function inPatches(mesh, size) {
  const group = new THREE.Group(), cells = new Map(), m = new THREE.Matrix4(), c = new THREE.Color(), where = new Map();
  group.name = mesh.name; group.visible = mesh.visible;
  group.position.copy(mesh.position); group.quaternion.copy(mesh.quaternion); group.scale.copy(mesh.scale);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    if (Math.abs(m.determinant()) < 1e-15) continue;
    const key = Math.floor(m.elements[12] / size) + ',' + Math.floor(m.elements[14] / size);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }
  for (const list of cells.values()) {
    const part = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length);
    list.forEach((i, k) => {
      mesh.getMatrixAt(i, m); part.setMatrixAt(k, m); where.set(i, [part, k]);
      if (mesh.instanceColor) { mesh.getColorAt(i, c); part.setColorAt(k, c); }
    });
    part.name = mesh.name; part.castShadow = mesh.castShadow; part.receiveShadow = mesh.receiveShadow; part.renderOrder = mesh.renderOrder;
    Object.assign(part.userData, mesh.userData);
    part.computeBoundingSphere(); part.boundingSphere.radius += 0.3;      // room for swaying in the wind
    group.add(part);
  }
  group.setMatrixAt = (i, matrix) => { const at = where.get(i); if (at) { at[0].setMatrixAt(at[1], matrix); at[0].instanceMatrix.needsUpdate = true; } };
  if (mesh.parent) { mesh.parent.add(group); mesh.removeFromParent(); }
  mesh.dispose();
  return group;
}
