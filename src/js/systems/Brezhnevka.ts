import * as THREE from 'three';
import { Window } from '../classes/Window.js';
import { mountAirConditioners } from '../utils/airConditioners.js';
import type { AirConditionerSpot } from '../utils/airConditioners.js';
import { addInstancedBoxes } from '../utils/instancedBoxes.js';
import type { AddBox, BoxSize } from '../utils/instancedBoxes.js';
import { applyBoxWorldUV, brezhnevkaBalconyTexture, brezhnevkaTileTexture, roofTexture } from '../utils/textures.js';

export interface BrezhnevkaOptions {
  storefronts?: boolean;
  airConditioner?: THREE.Mesh;
}

const FLOOR_COUNT = 9;
const FLOOR_HEIGHT = 3;
const SECTION_WIDTH = 22;
const DEPTH = 12;
const ROOF_Y = FLOOR_COUNT * FLOOR_HEIGHT;
const WINDOW_COLUMNS = [-8.9, -5.55, -1.85, 1.6, 5.3, 8.7];

export function buildBrezhnevka(entrances: number, options: BrezhnevkaOptions = {}): THREE.Group {
  const house = new THREE.Group();
  const width = entrances * SECTION_WIDTH;
  const tile = new THREE.MeshLambertMaterial({ map: brezhnevkaTileTexture() });
  const roof = new THREE.MeshLambertMaterial({ map: roofTexture() });
  const concrete = new THREE.MeshLambertMaterial({ color: 0x9b9588 });
  const parapet = new THREE.MeshLambertMaterial({ color: 0x9f9079 });
  const recess = new THREE.MeshLambertMaterial({ color: 0x514b40 });
  const door = new THREE.MeshLambertMaterial({ color: 0x655148 });
  const frames = [0xe4e0d4, 0xbfb8a8, 0x807168].map(color => new THREE.MeshLambertMaterial({ color }));
  const glazing = [0x596e79, 0x667d86, 0x82908e].map(color => new THREE.MeshLambertMaterial({ color }));
  const ribs = brezhnevkaBalconyTexture();
  const balconyPanels = [0xdad6ca, 0xaeb7ba, 0xbfa982, 0x9b8177, 0xc7c4b2].map(color =>
    new THREE.MeshLambertMaterial({ color, map: ribs })
  );
  const storefrontPanels = [0xc6ab69, 0x736553, 0x8d9a8b].map(color => new THREE.MeshLambertMaterial({ color }));
  const litGlass = Window.getGlassMaterial(true);

  const shell = (size: BoxSize, y: number, material: THREE.Material, repeat: [number, number]): void => {
    const mesh = new THREE.Mesh(applyBoxWorldUV(new THREE.BoxGeometry(...size), ...repeat), material);
    mesh.position.y = y;
    mesh.castShadow = mesh.receiveShadow = true;
    house.add(mesh);
  };
  shell([width, ROOF_Y, DEPTH], ROOF_Y / 2, tile, [SECTION_WIDTH / 6, FLOOR_HEIGHT]);
  shell([width + 0.04, 0.5, DEPTH + 0.04], 0.25, concrete, [4, 0.5]);
  shell([width, 0.46, DEPTH], ROOF_Y + 0.23, tile, [SECTION_WIDTH / 6, FLOOR_HEIGHT]);
  shell([width + 0.18, 0.12, DEPTH + 0.18], ROOF_Y + 0.52, roof, [5, 5]);

  const glass = (seed: number): THREE.Material => seed % 7 === 0 ? litGlass : glazing[seed % glazing.length];
  const opening = (box: AddBox, x: number, y: number, w: number, h: number, z: number, seed: number, panes = 2): void => {
    const frame = frames[seed % frames.length];
    box([w + 0.17, h + 0.16, 0.075], [x, y, z], recess);
    box([w, h, 0.055], [x, y, z + 0.045], frame);
    box([w - 0.12, h - 0.12, 0.032], [x, y, z + 0.075], glass(seed));
    for (let pane = 1; pane < panes; pane++) {
      box([0.055, h - 0.1, 0.035], [x + w * (pane / panes - 0.5), y, z + 0.092], frame);
    }
  };

  const balcony = (box: AddBox, x: number, y: number, w: number, seed: number, endLoggia = false): void => {
    const depth = endLoggia ? 0.57 : 1.13;
    const panel = balconyPanels[seed % balconyPanels.length];
    const frame = frames[(seed + 1) % frames.length];
    box([w + 0.14, 0.16, depth + 0.09], [x, y + 0.08, depth / 2], concrete);
    box([w, 0.83, 0.095], [x, y + 0.575, depth], panel);
    box([w + 0.06, 0.075, 0.14], [x, y + 1.01, depth], frame);
    for (const side of [-1, 1]) {
      box([0.075, 0.83, depth], [x + side * w / 2, y + 0.575, depth / 2], panel);
    }
    if (endLoggia || seed % 8 >= 2) {
      opening(box, x, y + 1.63, w - 0.08, 1.19, depth - 0.022, seed, endLoggia ? 5 : 3);
      for (const side of [-1, 1]) {
        box([0.058, 1.17, depth - 0.12], [x + side * w / 2, y + 1.63, depth / 2], glass(seed + 2));
      }
    }
    if (endLoggia || y >= (FLOOR_COUNT - 1) * FLOOR_HEIGHT || seed % 8 >= 2) {
      box([w + 0.14, 0.12, depth + 0.1], [x, y + 2.25, depth / 2], concrete);
    }
  };

  for (const streetSide of [true, false]) {
    const face = new THREE.Group();
    face.name = streetSide ? 'brezhnevka-street' : 'brezhnevka-yard';
    face.position.z = streetSide ? DEPTH / 2 : -DEPTH / 2;
    face.rotation.y = streetSide ? 0 : Math.PI;
    house.add(face);
    const hasShops = streetSide && options.storefronts;
    const acSpots: AirConditionerSpot[] = [];

    addInstancedBoxes(face, box => {
      for (let section = 0; section < entrances; section++) {
        const x = (section - (entrances - 1) / 2) * SECTION_WIDTH;
        if (!streetSide) {
          box([2.2, 2.29, 0.12], [x, 1.145, 0.11], door);
          box([2.65, 0.16, 0.91], [x, 2.46, 0.44], concrete);
          box([2.39, 0.14, 0.65], [x, 0.07, 0.31], concrete);
        }
        if (hasShops) {
          box([SECTION_WIDTH - 0.05, 2.6, 0.16], [x, 1.45, 0.105], concrete);
          for (const offset of [-7.8, -3.95, 3.95, 7.8]) {
            opening(box, x + offset, 1.42, 3.53, 1.91, 0.19, section + Math.round(Math.abs(offset)), 3);
          }
          opening(box, x, 1.12, 2.48, 2.16, 0.19, section, 2);
          for (const [index, offset] of [-7.35, 0, 7.35].entries()) {
            box([7.16, 0.47, 0.22], [x + offset, 2.55, 0.19], storefrontPanels[(section + index) % storefrontPanels.length]);
          }
        }

        const balconyColumns = streetSide && section % 3 !== 0 ? [2, 3] : [streetSide ? 2 : 4];
        for (let floor = hasShops ? 1 : 0; floor < FLOOR_COUNT; floor++) {
          if (!streetSide && floor > 0) opening(box, x, floor * FLOOR_HEIGHT + 1.08, 0.81, 1.22, 0.027, floor + section);
          for (const [column, offset] of WINDOW_COLUMNS.entries()) {
            const seed = floor * 17 + section * 11 + column * 5 + (streetSide ? 0 : 3);
            const floorY = floor * FLOOR_HEIGHT;
            const hasBalcony = floor > 0 && balconyColumns.includes(column);
            const openingWidth = hasBalcony ? 2.38 : column % 3 === 1 ? 1.52 : 1.24;
            opening(box, x + offset, floorY + 1.64, openingWidth, 1.37, 0.027, seed, hasBalcony ? 3 : 2);
            if (hasBalcony) balcony(box, x + offset, floorY, 3.12, seed);
            else if (floor > 0 && options.airConditioner) acSpots.push([x + offset, floorY + 0.46]);
            else if (floor > 0 && seed % 29 === 0) {
              box([0.61, 0.46, 0.26], [x + offset + 0.89, floorY + 1.09, 0.146], frames[1]);
              box([0.41, 0.31, 0.025], [x + offset + 0.89, floorY + 1.09, 0.284], recess);
            }
          }
        }
        for (const offset of [-8.8, 0, 8.8]) {
          box([0.17, 0.23, 0.045], [x + offset, ROOF_Y + 0.02, 0.03], recess);
        }
      }
    });
    if (options.airConditioner) mountAirConditioners(face, options.airConditioner, acSpots, 2, 4);
  }

  for (const side of [-1, 1] as const) {
    const end = new THREE.Group();
    end.name = 'brezhnevka-glazed-end';
    end.position.x = side * width / 2;
    end.rotation.y = side * Math.PI / 2;
    house.add(end);

    addInstancedBoxes(end, box => {
      for (let floor = 0; floor < FLOOR_COUNT; floor++) {
        const y = floor * FLOOR_HEIGHT;
        for (const [index, offset] of [-2.91, 2.91].entries()) {
          balcony(box, offset, y + 0.16, 4.91, floor * 7 + index * 3 + 2, true);
        }
        opening(box, 0, y + 1.66, 0.65, 1.64, 0.027, floor + 3, 1);
      }
      for (const offset of [-3.4, 3.4]) box([0.17, 0.24, 0.04], [offset, ROOF_Y + 0.02, 0.03], recess);
    });
  }

  addInstancedBoxes(house, box => {
    for (let section = 0; section < entrances; section++) {
      const x = (section - (entrances - 1) / 2) * SECTION_WIDTH;
      box([2.48, 0.69, 1.43], [x, ROOF_Y + 0.925, -2.25], parapet);
      box([2.62, 0.13, 1.57], [x, ROOF_Y + 1.335, -2.25], roof);
    }
  });

  return house;
}
