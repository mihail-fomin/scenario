import * as THREE from 'three';

export type AirConditionerSpot = [x: number, y: number, z?: number, rotationY?: number];

/** Координаты в системе фасада, где +Z направлен от стены. */
export function mountAirConditioners(
  facade: THREE.Group, model: THREE.Mesh, spots: AirConditionerSpot[], min: number, max = min
): void {
  const count = Math.min(spots.length, THREE.MathUtils.randInt(min, max));
  if (count === 0) return;

  const units = new THREE.InstancedMesh(model.geometry, model.material, count);
  units.name = 'air-conditioners';
  units.castShadow = units.receiveShadow = true;
  units.userData.ignorePicking = true;

  if (!model.geometry.boundingBox) model.geometry.computeBoundingBox();
  const placement = new THREE.Object3D();
  const scale = 0.72;
  const offset = -model.geometry.boundingBox!.min.z * scale - 0.015;
  placement.scale.setScalar(scale);
  for (let i = 0; i < count; i++) {
    const index = THREE.MathUtils.randInt(i, spots.length - 1);
    [spots[i], spots[index]] = [spots[index], spots[i]];
    const [x, y, z = 0, rotation = 0] = spots[i];
    placement.position.set(x + Math.sin(rotation) * offset, y, z + Math.cos(rotation) * offset);
    placement.rotation.y = rotation;
    placement.updateMatrix();
    units.setMatrixAt(i, placement.matrix);
  }
  units.instanceMatrix.needsUpdate = true;
  facade.add(units);
}
