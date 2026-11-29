import * as THREE from 'three';
import { Window } from '../classes/Window.js';
import { applyBoxWorldUV, roofTexture, schoolBrickTexture, stuccoTexture } from '../utils/textures.js';

interface SchoolBlock {
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  floors: number;
  windowSides: readonly number[];
}

const PLINTH_HEIGHT = 0.95;
const FLOOR_HEIGHT = 3.2;
const WINDOW_SPACING = 4.8;
const ENTRY_OFFSET = 21.6;
const MAIN_BLOCK: SchoolBlock = {
  name: 'school-main', x: 0, z: 0, width: 84, depth: 16, floors: 3, windowSides: [0, 2]
};

// Local +X runs east along the long facade and local +Z faces the apartment house.
const BLOCKS: readonly SchoolBlock[] = [
  MAIN_BLOCK,
  { name: 'school-east-wing', x: 33, z: -38.5, width: 18, depth: 61, floors: 3, windowSides: [1, 2, 3] },
  { name: 'school-rear-block', x: -14, z: -66, width: 39, depth: 29, floors: 2, windowSides: [0, 1, 2, 3] },
  { name: 'school-courtyard-block', x: -13, z: -29, width: 38, depth: 28, floors: 2, windowSides: [0, 1, 2, 3] },
  { name: 'school-east-link', x: 15, z: -50, width: 21, depth: 12, floors: 1, windowSides: [0, 2] },
  { name: 'school-west-link', x: -28, z: -48, width: 8, depth: 13, floors: 1, windowSides: [] }
];

export function buildSchool(): THREE.Group {
  const school = new THREE.Group();
  const brick = new THREE.MeshLambertMaterial({ map: schoolBrickTexture() });
  const plinth = new THREE.MeshLambertMaterial({ color: 0xe2dfd1, map: stuccoTexture() });
  const cornice = new THREE.MeshLambertMaterial({ color: 0x87806e });
  const roof = new THREE.MeshLambertMaterial({ map: roofTexture() });
  const reveal = new THREE.MeshLambertMaterial({ color: 0x544d42 });
  const frame = new THREE.MeshLambertMaterial({ color: 0xe0ddd3 });
  const sill = new THREE.MeshLambertMaterial({ color: 0xa8a59c });
  const door = new THREE.MeshLambertMaterial({ color: 0x4e5e62 });
  const darkGlass = Window.getGlassMaterial(false);
  const litGlass = Window.getGlassMaterial(true);
  const details = new Map<THREE.Material, THREE.Matrix4[]>();
  const placement = new THREE.Object3D();

  for (const block of BLOCKS) {
    const group = new THREE.Group();
    group.name = block.name;
    group.position.set(block.x, 0, block.z);
    school.add(group);

    const wallHeight = block.floors * FLOOR_HEIGHT;
    const roofBase = PLINTH_HEIGHT + wallHeight;
    const shell = (height: number, bottom: number, material: THREE.Material, tileW: number, tileH: number) => {
      const geometry = applyBoxWorldUV(new THREE.BoxGeometry(block.width, height, block.depth), tileW, tileH);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = bottom + height / 2;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    };
    shell(PLINTH_HEIGHT, 0, plinth, 4, 1);
    shell(wallHeight, PLINTH_HEIGHT, brick, 1.56, 0.96);
    shell(0.18, roofBase, cornice, 4, 4);
    shell(0.16, roofBase + 0.18, roof, 5, 5);

    for (const side of block.windowSides) {
      const angle = side * Math.PI / 2;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const faceX = block.x + sin * block.width / 2;
      const faceZ = block.z + cos * block.depth / 2;
      const length = side % 2 === 0 ? block.width : block.depth;
      const bays = Math.floor((length - 4) / WINDOW_SPACING);
      const hasEntry = block === MAIN_BLOCK && side === 2;

      const part = (material: THREE.Material, width: number, height: number, depth: number,
        along: number, y: number, outward: number): void => {
        placement.scale.set(width, height, depth);
        placement.rotation.y = angle;
        placement.position.set(faceX + along * cos + outward * sin, y, faceZ - along * sin + outward * cos);
        placement.updateMatrix();
        let matrices = details.get(material);
        if (!matrices) {
          matrices = [];
          details.set(material, matrices);
        }
        matrices.push(placement.matrix.clone());
      };

      for (let floor = 0; floor < block.floors; floor++) {
        const y = PLINTH_HEIGHT + floor * FLOOR_HEIGHT + 1.65;
        for (let bay = 0; bay < bays; bay++) {
          const along = (bay - (bays - 1) / 2) * WINDOW_SPACING;
          if (hasEntry && floor === 0 && Math.abs(along - ENTRY_OFFSET) < 2) continue;

          const x = faceX + along * cos + 0.25 * sin;
          const z = faceZ - along * sin + 0.25 * cos;
          const adjoiningBlock = BLOCKS.some(other => other !== block && other.floors > floor
            && Math.abs(x - other.x) < other.width / 2 + Math.abs(cos) * 1.65
            && Math.abs(z - other.z) < other.depth / 2 + Math.abs(sin) * 1.65);
          if (adjoiningBlock) continue;

          const glass = (bay * 3 + floor * 5 + side) % 13 === 1 ? litGlass : darkGlass;
          part(reveal, 3.24, 1.81, 0.08, along, y, 0.033);
          part(frame, 3.04, 1.65, 0.05, along, y, 0.095);
          part(glass, 2.9, 1.51, 0.034, along, y, 0.129);
          for (const mullion of [-0.49, 0.49]) part(frame, 0.065, 1.51, 0.038, along + mullion, y, 0.151);
          part(frame, 2.9, 0.055, 0.038, along, y + 0.41, 0.151);
          part(sill, 3.32, 0.09, 0.27, along, y - 0.91, 0.103);
        }
      }

      if (block === MAIN_BLOCK && side === 0) {
        for (const vent of [-26.4, -9.6, 9.6, 26.4]) part(reveal, 0.72, 0.28, 0.06, vent, 0.55, 0.035);
      }

      if (hasEntry) {
        part(reveal, 3.42, 2.58, 0.12, ENTRY_OFFSET, 2.19, 0.06);
        part(door, 3.16, 2.42, 0.10, ENTRY_OFFSET, 2.16, 0.14);
        for (const offset of [-0.76, 0.76]) part(darkGlass, 1.27, 0.83, 0.04, ENTRY_OFFSET + offset, 2.62, 0.21);
        part(cornice, 4.75, 0.21, 1.72, ENTRY_OFFSET, 3.64, 0.81);
        for (let step = 1; step <= 4; step++) {
          const depth = 2.5 - step * 0.35;
          part(sill, 4.52 - step * 0.15, 0.235, depth, ENTRY_OFFSET, (step - 0.5) * 0.235, depth / 2);
        }
      }
    }
  }

  const detailGeometry = new THREE.BoxGeometry(1, 1, 1);
  for (const [material, matrices] of details) {
    const batch = new THREE.InstancedMesh(detailGeometry, material, matrices.length);
    matrices.forEach((matrix, i) => batch.setMatrixAt(i, matrix));
    batch.instanceMatrix.needsUpdate = true;
    batch.castShadow = batch.receiveShadow = true;
    school.add(batch);
  }

  return school;
}
