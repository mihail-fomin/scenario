import * as THREE from 'three';
import { Window } from '../classes/Window.js';
import { applyBoxWorldUV, panelWallTexture, roofTexture, salonSignTexture } from '../utils/textures.js';

type Dimensions = [number, number, number];
type AddBox = (size: Dimensions, position: Dimensions, material: THREE.Material, pitch?: number) => void;

const FLOOR_COUNT = 5;
const FLOOR_HEIGHT = 2.8;
const BASE_HEIGHT = 0.96;
const ENTRANCE_WIDTH = 22;
const DEPTH = 12;

/** Instancing keeps the repetitive window frames and railings out of the draw-call count. */
function addDetails(group: THREE.Group, draw: (box: AddBox) => void): void {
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

export function buildKhrushchevHouse(entrances: number, withSalon: boolean): THREE.Group {
  const house = new THREE.Group();
  const width = entrances * ENTRANCE_WIDTH;
  const facadeHeight = FLOOR_COUNT * FLOOR_HEIGHT;
  const roofY = BASE_HEIGHT + facadeHeight;
  const wall = new THREE.MeshLambertMaterial({ map: panelWallTexture('warm') });
  const concrete = new THREE.MeshLambertMaterial({ color: 0xa49a84 });
  const foundation = new THREE.MeshLambertMaterial({ color: 0xaaa298, map: panelWallTexture('warm') });
  const roof = new THREE.MeshLambertMaterial({ map: roofTexture() });
  const whiteFrame = new THREE.MeshLambertMaterial({ color: 0xe5dfce });
  const reveal = new THREE.MeshLambertMaterial({ color: 0x595347 });
  const pipe = new THREE.MeshLambertMaterial({ color: 0x61584a });
  const entranceDoor = new THREE.MeshLambertMaterial({ color: 0x55483e });
  const balconyPanels = [0x85856c, 0xd5d0bb, 0x8a6951, 0x9ba6a0].map(color => new THREE.MeshLambertMaterial({ color }));

  const shell = (size: Dimensions, y: number, material: THREE.Material, tile: [number, number]): void => {
    const mesh = new THREE.Mesh(applyBoxWorldUV(new THREE.BoxGeometry(...size), ...tile), material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    house.add(mesh);
  };
  shell([width, BASE_HEIGHT, DEPTH], BASE_HEIGHT / 2, foundation, [4, BASE_HEIGHT]);
  shell([width, facadeHeight, DEPTH], BASE_HEIGHT + facadeHeight / 2, wall, [ENTRANCE_WIDTH / 6, FLOOR_HEIGHT]);
  shell([width + 0.76, 0.24, DEPTH + 0.76], roofY + 0.12, concrete, [4, 4]);
  shell([width + 0.83, 0.11, DEPTH + 0.83], roofY + 0.285, roof, [4, 4]);

  const window = (box: AddBox, x: number, y: number, w: number, h: number, lit: boolean, columns = 2): void => {
    box([w + 0.17, h + 0.14, 0.075], [x, y, 0.025], reveal);
    box([w, h, 0.04], [x, y, 0.073], Window.getGlassMaterial(lit));
    for (let i = 0; i <= columns; i++) {
      box([0.060, h + 0.035, 0.056], [x + w * (i / columns - 0.5), y, 0.104], whiteFrame);
    }
    for (const side of [-1, 1]) box([w + 0.05, 0.064, 0.056], [x, y + side * h / 2, 0.104], whiteFrame);
    box([w + 0.26, 0.086, 0.29], [x, y - h / 2 - 0.075, 0.124], concrete, 0.15);
  };

  const balcony = (box: AddBox, x: number, y: number, variant: number, lit: boolean): void => {
    const cladding = balconyPanels[variant];
    const glazed = variant !== 0;
    box([2.56, 0.17, 1.16], [x, y + 0.045, 0.55], concrete);
    box([2.47, 0.81, 0.08], [x, y + 0.54, 1.1], cladding);
    for (const side of [-1, 1]) box([0.083, 0.82, 1.06], [x + side * 1.21, y + 0.54, 0.55], cladding);
    box([2.56, 0.075, 0.12], [x, y + 0.965, 1.115], glazed ? whiteFrame : pipe);
    if (!glazed) return;

    const glass = Window.getGlassMaterial(lit);
    box([2.42, 1.08, 0.06], [x, y + 1.52, 1.093], glass);
    for (const offset of [-1.21, -0.4, 0.4, 1.21]) box([0.057, 1.12, 0.085], [x + offset, y + 1.52, 1.142], whiteFrame);
    for (const side of [-1, 1]) {
      box([0.065, 1.08, 1.03], [x + side * 1.2, y + 1.52, 0.56], glass);
      box([0.07, 1.1, 0.055], [x + side * 1.22, y + 1.52, 0.52], whiteFrame);
    }
    box([2.59, 0.095, 1.22], [x, y + 2.11, 0.56], cladding);
  };

  // На каждой стороне детали лежат в плоскости XY, а локальный +Z направлен наружу.
  for (const entranceSide of [true, false]) {
    const facade = new THREE.Group();
    facade.rotation.y = entranceSide ? Math.PI : 0;
    facade.position.z = entranceSide ? -DEPTH / 2 : DEPTH / 2;
    house.add(facade);
    addDetails(facade, box => {
      for (let entrance = 0; entrance < entrances; entrance++) {
        const x = (entrance - (entrances - 1) / 2) * ENTRANCE_WIDTH;
        if (entranceSide) {
          box([1.65, 2.27, 0.12], [x, 1.145, 0.08], entranceDoor);
          box([2.64, 0.16, 1.05], [x, 2.42, 0.51], concrete);
          box([2.08, 0.13, 0.8], [x, 0.065, 0.39], concrete);
          box([1.42, 0.85, 0.05], [x, BASE_HEIGHT + 1.93, 0.047], Window.getGlassMaterial(entrance % 2 === 0));
        }
        for (const offset of [-6.2, 6.2]) box([0.66, 0.24, 0.05], [x + offset, 0.48, 0.036], reveal);
        for (let floor = 0; floor < FLOOR_COUNT; floor++) {
          const y = BASE_HEIGHT + floor * FLOOR_HEIGHT;
          for (const [i, offset] of [-8.2, -3.8, 3.7, 8.2].entries()) {
            const lit = (floor * 11 + entrance * 7 + i * 5 + (entranceSide ? 3 : 0)) % 9 < 4;
            window(box, x + offset, y + 1.56, i % 2 === 0 ? 1.59 : 1.87, 1.37, lit, i % 2 === 0 ? 2 : 3);
            if (floor > 0 && i === (entrance === 0 ? 0 : 3)) {
              balcony(box, x + offset, y, (entrance * 3 + floor + (entranceSide ? 1 : 0)) % balconyPanels.length, lit);
            }
          }
          if (entranceSide && floor > 0) window(box, x, y + 0.55, 0.88, 0.76, false);
        }
      }
      for (const x of [-width / 2 + 0.29, width / 2 - 0.29]) {
        box([0.22, facadeHeight, 0.095], [x, BASE_HEIGHT + facadeHeight / 2, 0.033], concrete);
        box([0.105, roofY - 0.31, 0.11], [x - Math.sign(x) * 0.31, roofY / 2 + 0.155, 0.155], pipe);
      }
    });
  }

  for (const side of [-1, 1]) {
    const end = new THREE.Group();
    end.rotation.y = side * Math.PI / 2;
    end.position.x = side * width / 2;
    house.add(end);
    const salonEnd = withSalon && side === 1;
    addDetails(end, box => {
      for (let floor = 0; floor < FLOOR_COUNT; floor++) {
        const y = BASE_HEIGHT + floor * FLOOR_HEIGHT + 1.55;
        if (!salonEnd || floor !== 0) window(box, -2.04, y, 1.77, 1.39, floor % 2 === 0);
        window(box, 1.27, y, 1.72, 1.39, floor % 3 !== 0, 3);
      }
      for (const x of [-5.73, 5.73]) box([0.23, facadeHeight, 0.1], [x, BASE_HEIGHT + facadeHeight / 2, 0.036], concrete);
      for (const x of [-3.45, 3.45]) box([0.55, 0.26, 0.06], [x, 0.49, 0.042], reveal);
      box([DEPTH + 0.5, 0.105, 0.13], [0, roofY + 0.069, 0.33], pipe);
    });
    if (salonEnd) end.add(buildSalonPorch());
  }

  addDetails(house, box => {
    for (const x of [-width / 3, width / 3]) {
      box([0.81, 0.44, 0.62], [x - 1, roofY + 0.52, 0.8], concrete);
      box([0.047, 1.46, 0.047], [x, roofY + 1.035, 2.9], pipe);
      box([0.92, 0.03, 0.038], [x, roofY + 1.625, 2.9], pipe);
    }
  });
  return house;
}

function buildSalonPorch(): THREE.Group {
  const porch = new THREE.Group();
  porch.name = 'salon-lyubava';
  const x = -2.08;
  const landing = 1.72, depth = 1.47, width = 2.49;
  const stairCount = 9, tread = 0.29;
  const stairRun = stairCount * tread;
  const rake = Math.atan2(stairRun, landing);
  const canopy = landing + 2.21;
  const cream = new THREE.MeshLambertMaterial({ color: 0xd2c3a2 });
  const iron = new THREE.MeshLambertMaterial({ color: 0xa48746 });
  const treads = new THREE.MeshLambertMaterial({ color: 0x685b46 });
  const red = new THREE.MeshLambertMaterial({ color: 0x793f38 });
  const glass = Window.getGlassMaterial(true);
  addDetails(porch, box => {
    box([width, 0.19, depth], [x, landing - 0.095, depth / 2], iron);
    box([1.42, 2.03, 0.095], [x, landing + 1.015, 0.052], cream);
    for (const offset of [-0.35, 0.35]) box([0.59, 1.23, 0.047], [x + offset, landing + 1.29, 0.113], glass);
    box([0.04, 0.29, 0.08], [x + 0.09, landing + 0.98, 0.14], iron);

    box([2.82, 0.105, depth + 0.25], [x, canopy, depth / 2 + 0.06], red, 0.04);
    box([2.86, 0.085, 0.09], [x, canopy - 0.055, depth + 0.15], cream);
    for (const side of [-1, 1]) {
      const edge = x + side * (width / 2 - 0.08);
      box([0.081, canopy, 0.081], [edge, canopy / 2, depth - 0.16], iron);
      box([0.053, 0.072, depth - 0.12], [edge, landing + 0.94, depth / 2], iron);
      box([0.043, 0.05, depth - 0.12], [edge, landing + 0.49, depth / 2], iron);
      for (const z of [0.16, 0.68, 1.2]) box([0.042, 0.95, 0.042], [edge, landing + 0.475, z], iron);

      const stringerX = x + side * 0.66;
      const diagonal = Math.hypot(stairRun, landing);
      const landingGuardWidth = Math.abs(edge - stringerX);
      for (const height of [0.49, 0.94]) {
        box([landingGuardWidth, 0.05, 0.055], [(edge + stringerX) / 2, landing + height, depth], iron);
      }
      box([0.096, diagonal, 0.135], [stringerX, landing / 2 - 0.065, depth + stairRun / 2], iron, -rake);
      box([0.053, diagonal, 0.061], [stringerX, landing / 2 + 0.92, depth + stairRun / 2], iron, -rake);
      for (let i = 0; i <= 4; i++) {
        const progress = i / 4;
        box([0.049, 0.94, 0.049], [stringerX, landing * (1 - progress) + 0.47, depth + stairRun * progress], iron);
      }
    }
    for (let i = 0; i < stairCount; i++) {
      const y = landing * (1 - (i + 1) / (stairCount + 1));
      const z = depth + (i + 0.5) * tread;
      box([1.35, 0.06, tread * 0.93], [x, y - 0.03, z], treads);
      box([1.37, 0.037, 0.055], [x, y - 0.015, z + tread / 2 - 0.02], iron);
    }

    box([1.88, 2.13, 0.085], [x - 2.23, 2.74, 0.076], iron);
  });

  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.79, 2.06), new THREE.MeshLambertMaterial({ map: salonSignTexture() }));
  plaque.position.set(x - 2.23, 2.74, 0.124);
  plaque.receiveShadow = true;
  porch.add(plaque);
  return porch;
}
