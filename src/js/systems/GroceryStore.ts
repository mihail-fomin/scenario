import * as THREE from 'three';
import { GROCERY_PORCH_HEIGHT } from '../data/yard.js';
import { mountAirConditioners } from '../utils/airConditioners.js';
import { applyBoxWorldUV, panelWallTexture, pavingTexture, storePosterTexture, storeSidingTexture, storeSignTexture, withRepeat } from '../utils/textures.js';

export function buildGroceryStore(airConditioner?: THREE.Mesh): THREE.Group {
  const store = new THREE.Group();
  const width = 30, depth = 10, height = 5.35;
  const frontZ = -depth / 2;
  const doorWidth = 2.65;
  const doorTop = GROCERY_PORCH_HEIGHT + 2.39;
  const recess = 0.68;

  const siding = new THREE.MeshLambertMaterial({ color: 0xf3f1ea, map: storeSidingTexture() });
  const redSiding = new THREE.MeshLambertMaterial({ color: 0xbc3026, map: storeSidingTexture() });
  const roof = new THREE.MeshLambertMaterial({ color: 0x777b7a });
  const mortar = new THREE.MeshLambertMaterial({ color: 0x9d9c94 });
  const pavers = new THREE.MeshLambertMaterial({ color: 0xd3ccc0, map: pavingTexture() });
  const rail = new THREE.MeshLambertMaterial({ color: 0xa85545 });
  const canopyFrame = new THREE.MeshLambertMaterial({ color: 0x9b201b });

  const box = (w: number, h: number, d: number, x: number, y: number, z: number,
    material: THREE.Material, tile?: [number, number]): THREE.Mesh => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    if (tile) applyBoxWorldUV(geometry, ...tile);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    store.add(mesh);
    return mesh;
  };
  const cladding = (w: number, h: number, d: number, x: number, y: number, z: number, material = siding): void => {
    box(w, h, d, x, y, z, material, [1.3, 3]);
  };
  const face = (w: number, h: number, x: number, y: number, z: number, material: THREE.Material): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.PI;
    mesh.castShadow = mesh.receiveShadow = true;
    store.add(mesh);
  };

  // Фасад, вертикальные выступы и две полосы обшивки.
  const wing = (width - doorWidth) / 2;
  for (const side of [-1, 1]) cladding(wing, height, depth, side * (doorWidth + wing) / 2, height / 2, 0);
  cladding(doorWidth, height, depth - recess, 0, height / 2, recess / 2);
  cladding(doorWidth, height - doorTop, recess, 0, (height + doorTop) / 2, frontZ + recess / 2);
  cladding(doorWidth, GROCERY_PORCH_HEIGHT, recess, 0, GROCERY_PORCH_HEIGHT / 2, frontZ + recess / 2);
  box(width + 0.2, 0.14, depth + 0.24, 0, height - 0.025, 0, roof);

  const stripes = [{ y: 4.02, height: 0.63 }, { y: 0.54, height: 0.46 }];
  for (const band of stripes) {
    cladding(width + 0.12, band.height, 0.07, 0, band.y, frontZ - 0.04, redSiding);
    for (const side of [-1, 1]) cladding(0.07, band.height, depth, side * (width / 2 + 0.038), band.y, 0, redSiding);
  }
  for (const x of [-12.8, -3.65, 3.85, 12.5]) {
    cladding(0.78, height + 0.19, 0.29, x, height / 2 + 0.095, frontZ - 0.105);
    for (const band of stripes) cladding(0.82, band.height, 0.05, x, band.y, frontZ - 0.266, redSiding);
  }

  const backWall = new THREE.MeshLambertMaterial({ color: 0xb3ada0, map: panelWallTexture() });
  box(8.2, 2.15, 4.1, -0.45, height + 1.075, 2.1, backWall, [4.1, 2.15]);
  box(8.34, 0.12, 4.22, -0.45, height + 2.15, 2.1, roof);

  const sign = storeSignTexture();
  face(5.04, 1.26, -0.045, 4.792, frontZ - 0.091,
    new THREE.MeshLambertMaterial({ map: sign, color: 0x774d49, alphaTest: 0.38 }));
  face(5.04, 1.26, 0, 4.84, frontZ - 0.15, new THREE.MeshLambertMaterial({ map: sign, alphaTest: 0.38 }));
  for (const [x, w, h, subject] of [[8.35, 4.35, 2.02, 'groceries'], [-9.2, 3.45, 1.72, 'fruit']] as const) {
    box(w + 0.06, h + 0.06, 0.04, x, 2.38, frontZ - 0.033, mortar);
    face(w, h, x, 2.38, frontZ - 0.067, new THREE.MeshLambertMaterial({ map: storePosterTexture(subject) }));
  }
  if (airConditioner) {
    mountAirConditioners(store, airConditioner, [[-5.8, 3.05, frontZ, Math.PI], [5.1, 3.05, frontZ, Math.PI]], 1);
    mountAirConditioners(store, airConditioner, [[-9.2, 3.05, depth / 2], [6.8, 3.05, depth / 2], [10, 3.05, depth / 2]], 1, 2);
  }

  const lightBody = new THREE.MeshLambertMaterial({ color: 0x363a37 });
  const lightFace = new THREE.MeshBasicMaterial({ color: 0xbdb3a0 });
  for (const x of [-12.8, -3.65, 3.85, 12.5]) {
    box(0.13, 0.14, 0.34, x, 5.34, frontZ - 0.4, lightBody);
    box(0.34, 0.16, 0.22, x, 5.26, frontZ - 0.53, lightBody).rotation.x = -0.36;
    box(0.26, 0.09, 0.018, x, 5.25, frontZ - 0.64, lightFace).rotation.x = -0.36;
  }

  // Стеклянная двустворчатая дверь в нише.
  const frame = new THREE.MeshLambertMaterial({ color: 0xcfcfbd });
  const glass = new THREE.MeshLambertMaterial({ color: 0x709391, transparent: true, opacity: 0.54, depthWrite: false });
  const vestibule = new THREE.MeshLambertMaterial({ color: 0x423d36, emissive: 0x282018, emissiveIntensity: 0.38 });
  box(doorWidth - 0.05, 2.38, 0.035, 0, doorTop - 1.19, frontZ + recess - 0.029, vestibule);
  const doorZ = frontZ + 0.115;
  box(doorWidth - 0.16, 2.28, 0.017, 0, doorTop - 1.19, doorZ + 0.03, glass).castShadow = false;
  for (const x of [-doorWidth / 2 + 0.045, 0, doorWidth / 2 - 0.045]) {
    box(0.08, 2.38, 0.11, x, doorTop - 1.19, doorZ, frame);
  }
  for (const y of [GROCERY_PORCH_HEIGHT + 0.04, GROCERY_PORCH_HEIGHT + 0.94, doorTop - 0.04]) {
    box(doorWidth, 0.075, 0.11, 0, y, doorZ, frame);
  }
  for (const x of [-0.18, 0.18]) box(0.045, 0.34, 0.09, x, GROCERY_PORCH_HEIGHT + 1.18, doorZ - 0.085, frame);
  box(0.59, 0.73, 0.045, 1.96, GROCERY_PORCH_HEIGHT + 1.38, frontZ - 0.032, redSiding);
  for (const y of [2.4, 2.26, 2.13]) box(0.4, 0.025, 0.014, 1.96, y, frontZ - 0.061, frame);

  // Красный арочный козырёк и рёбра каркаса.
  const canopyHalfWidth = 2.87;
  const arcHalf = 0.74;
  const arcRadius = canopyHalfWidth / Math.sin(arcHalf);
  const springY = 3.08;
  const arcY = springY - arcRadius * Math.cos(arcHalf);
  const canopyBack = frontZ - 0.16, canopyFront = -8.25;
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(arcRadius, arcRadius, canopyBack - canopyFront, 32, 1, true, -arcHalf, 2 * arcHalf),
    new THREE.MeshLambertMaterial({ color: 0xce3227, side: THREE.DoubleSide })
  );
  canopy.rotation.x = -Math.PI / 2;
  canopy.position.set(0, arcY, (canopyBack + canopyFront) / 2);
  canopy.castShadow = canopy.receiveShadow = true;
  store.add(canopy);
  for (const z of [canopyFront - 0.02, (canopyFront + canopyBack) / 2, canopyBack + 0.015]) {
    const points = Array.from({ length: 17 }, (_, i) => {
      const angle = arcHalf * (i / 8 - 1);
      return new THREE.Vector3(Math.sin(angle) * arcRadius, arcY + Math.cos(angle) * arcRadius, z);
    });
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.05, 6, false), canopyFrame);
    rib.castShadow = true;
    store.add(rib);
  }
  for (const x of [-canopyHalfWidth, canopyHalfWidth]) {
    box(0.08, 0.09, canopyBack - canopyFront, x, springY, (canopyBack + canopyFront) / 2, canopyFrame);
    box(0.095, springY - GROCERY_PORCH_HEIGHT, 0.095, x, (springY + GROCERY_PORCH_HEIGHT) / 2, -7.87, canopyFrame);
  }
  box(2 * canopyHalfWidth, 0.065, 0.06, 0, springY, canopyFront, canopyFrame);
  for (const x of [-1.45, 0, 1.45]) {
    const rise = arcY + Math.sqrt(arcRadius ** 2 - x ** 2) - springY;
    box(0.045, rise, 0.058, x, springY + rise / 2, canopyFront, canopyFrame);
  }

  const porchFront = -8.09, porchWidth = 5.94;
  const porchDepth = frontZ - porchFront;
  box(porchWidth, GROCERY_PORCH_HEIGHT - 0.09, porchDepth, 0, (GROCERY_PORCH_HEIGHT - 0.09) / 2, (frontZ + porchFront) / 2, mortar);
  box(porchWidth, 0.09, porchDepth, 0, GROCERY_PORCH_HEIGHT - 0.045, (frontZ + porchFront) / 2, pavers, [2.6, 2.6]);

  const stepCount = 4, tread = 0.45;
  const riser = GROCERY_PORCH_HEIGHT / stepCount;
  const lowerStepZ = porchFront - stepCount * tread;
  const stairEdge = new THREE.MeshLambertMaterial({ color: 0xa58b4a });
  for (let i = 0; i < stepCount; i++) {
    const surface = (i + 1) * riser;
    const z = lowerStepZ + (i + 0.5) * tread;
    box(porchWidth - 0.15, surface - 0.055, tread, 0, (surface - 0.055) / 2, z, mortar);
    box(porchWidth - 0.13, 0.055, tread, 0, surface - 0.0275, z, pavers, [2.6, 2.6]);
    box(porchWidth - 0.13, 0.039, 0.05, 0, surface - 0.028, z - tread / 2 + 0.012, stairEdge);
  }
  box(8.5, 0.1, 2.75, 0, 0.05, lowerStepZ - 1.36, pavers, [2.6, 2.6]);

  const railingMatrices: THREE.Matrix4[] = [];
  const segment = new THREE.Object3D();
  const railingPiece = (start: THREE.Vector3, end: THREE.Vector3, size: number): void => {
    const direction = new THREE.Vector3().subVectors(end, start);
    segment.position.copy(start).lerp(end, 0.5);
    segment.scale.set(size, direction.length(), size);
    segment.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, direction.normalize());
    segment.updateMatrix();
    railingMatrices.push(segment.matrix.clone());
  };
  const railingRun = (start: THREE.Vector3, end: THREE.Vector3, sections: number): void => {
    for (const y of [0.31, 0.62, 0.94]) {
      const rise = new THREE.Vector3(0, y, 0);
      railingPiece(start.clone().add(rise), end.clone().add(rise), 0.05);
    }
    for (let i = 0; i <= sections; i++) {
      const post = start.clone().lerp(end, i / sections);
      railingPiece(post, new THREE.Vector3(post.x, post.y + 0.96, post.z), 0.063);
    }
  };
  for (const x of [-2.82, 2.82]) {
    railingRun(new THREE.Vector3(x, riser, lowerStepZ + 0.08), new THREE.Vector3(x, GROCERY_PORCH_HEIGHT, porchFront + 0.04), 2);
  }
  railingRun(new THREE.Vector3(-2.88, GROCERY_PORCH_HEIGHT, porchFront + 0.12), new THREE.Vector3(-2.88, GROCERY_PORCH_HEIGHT, frontZ - 0.42), 2);

  // Пандус с левой стороны входа, если смотреть на фасад.
  const rampStart = 2.88, rampEnd = 15.35;
  const rampWidth = 2.02, rampZ = -7.02, rampLow = 0.09;
  const profile = new THREE.Shape();
  profile.moveTo(rampStart, 0);
  profile.lineTo(rampEnd, 0);
  profile.lineTo(rampEnd, rampLow);
  profile.lineTo(rampStart, GROCERY_PORCH_HEIGHT);
  profile.closePath();
  const rampBase = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: rampWidth, bevelEnabled: false }), mortar);
  rampBase.position.z = rampZ - rampWidth / 2;
  rampBase.castShadow = rampBase.receiveShadow = true;
  store.add(rampBase);
  const span = rampEnd - rampStart;
  const drop = GROCERY_PORCH_HEIGHT - rampLow;
  const rampTiles = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(span, drop), rampWidth),
    new THREE.MeshLambertMaterial({ color: pavers.color, map: withRepeat(pavingTexture(), span / 2.6, rampWidth / 2.6) }));
  rampTiles.position.set((rampStart + rampEnd) / 2, (GROCERY_PORCH_HEIGHT + rampLow) / 2 + 0.018, rampZ);
  rampTiles.rotation.set(-Math.PI / 2, Math.atan2(drop, span), 0);
  rampTiles.receiveShadow = true;
  store.add(rampTiles);
  for (const z of [rampZ - rampWidth / 2 + 0.06, rampZ + rampWidth / 2 - 0.06]) {
    railingRun(new THREE.Vector3(rampStart, GROCERY_PORCH_HEIGHT, z), new THREE.Vector3(rampEnd - 0.1, rampLow, z), 5);
  }
  const railing = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), rail, railingMatrices.length);
  railingMatrices.forEach((matrix, i) => railing.setMatrixAt(i, matrix));
  railing.instanceMatrix.needsUpdate = true;
  railing.castShadow = railing.receiveShadow = true;
  store.add(railing);
  box(2.35, 0.09, rampWidth, rampEnd + 1.16, rampLow / 2, rampZ, pavers, [2.6, 2.6]);

  return store;
}
