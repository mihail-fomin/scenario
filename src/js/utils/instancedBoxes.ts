import * as THREE from 'three';

export type BoxSize = [number, number, number];
export type AddBox = (size: BoxSize, position: BoxSize, material: THREE.Material, pitch?: number) => void;

export function addInstancedBoxes(group: THREE.Group, draw: (box: AddBox) => void): void {
  const parts = new Map<THREE.Material, THREE.Matrix4[]>();
  const placement = new THREE.Object3D();
  draw((size, position, material, pitch = 0) => {
    placement.scale.set(...size);
    placement.position.set(...position);
    placement.rotation.x = pitch;
    placement.updateMatrix();
    let instances = parts.get(material);
    if (!instances) {
      instances = [];
      parts.set(material, instances);
    }
    instances.push(placement.matrix.clone());
  });

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  for (const [material, matrices] of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}
