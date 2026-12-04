import * as THREE from 'three';
import { Window } from '../classes/Window.js';
import { TV_IN_SITE } from '../data/yard.js';
import { mountAirConditioners } from '../utils/airConditioners.js';
import type { AirConditionerSpot } from '../utils/airConditioners.js';
import { addInstancedBoxes } from '../utils/instancedBoxes.js';
import { applyBoxWorldUV, pavingTexture, tvInCladdingTexture, tvInRoofTexture, tvInSignTexture } from '../utils/textures.js';

const BLOCKS = [
  { name: 'tv-in-west-wing', x: -23, z: 0, width: 16, depth: 27, height: 7.5 },
  { name: 'tv-in-east-wing', x: 19, z: 0, width: 18, depth: 27, height: 7.5 },
  { name: 'tv-in-main-entrance', x: -2, z: 7.5, width: 26, depth: 12, height: 7.1 },
  { name: 'tv-in-service-wing', x: -35, z: 1.5, width: 8, depth: 17, height: 3.6 },
  { name: 'tv-in-rear-extension', x: -2, z: 16, width: 13, depth: 5, height: 3.6 }
] as const;

function hipRoof(width: number, depth: number, rise: number): THREE.BufferGeometry {
  const x = width / 2, z = depth / 2;
  const ridgeX = Math.max(0, x - z * 0.8);
  const nw = [-x, 0, -z], sw = [-x, 0, z], se = [x, 0, z], ne = [x, 0, -z];
  const west = [-ridgeX, rise, 0], east = [ridgeX, rise, 0];
  const vertices = [nw, sw, west, sw, se, east, sw, east, west, se, ne, east, ne, nw, west, ne, west, east];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap(([u, , v]) => [u / 4, -v / 4]), 2));
  geometry.computeVertexNormals();
  return geometry;
}

export function buildTvIn(airConditioner?: THREE.Mesh): THREE.Group {
  const tvIn = new THREE.Group();
  const material = (color: number) => new THREE.MeshLambertMaterial({ color });
  const cladding = new THREE.MeshLambertMaterial({ map: tvInCladdingTexture() });
  const darkCladding = new THREE.MeshLambertMaterial({ color: 0x9ca1a2, map: tvInCladdingTexture() });
  const paving = new THREE.MeshLambertMaterial({ color: 0xb5b0a7, map: pavingTexture() });
  const roof = new THREE.MeshLambertMaterial({ map: tvInRoofTexture() });
  const fascia = material(0x6a6560);
  const concrete = material(0x99978c);
  const frame = material(0xe4e4dc);
  const recess = material(0x454947);
  const metal = material(0x2d302c);
  const fenceBase = material(0x514139);
  const darkGlass = Window.getGlassMaterial(false);
  const litGlass = Window.getGlassMaterial(true);

  const shell = (w: number, h: number, d: number, x: number, y: number, z: number,
    mat: THREE.Material, tile = 3.2): THREE.Mesh => {
    const mesh = new THREE.Mesh(applyBoxWorldUV(new THREE.BoxGeometry(w, h, d), tile, tile), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  for (const block of BLOCKS) {
    const { name, x, z, width, depth, height } = block;
    const wing = new THREE.Group();
    wing.name = name;
    wing.position.set(x, 0, z);
    wing.add(shell(width, 0.54, depth, 0, 0.27, 0, darkCladding));
    wing.add(shell(width, height - 0.54, depth, 0, (height + 0.54) / 2, 0, cladding));
    wing.add(shell(width + 0.7, 0.24, depth + 0.7, 0, height, 0, fascia));

    if (name === 'tv-in-service-wing') {
      wing.add(shell(width + 0.6, 0.17, depth + 0.6, 0, height + 0.15, 0, concrete));
    } else {
      const rise = height > 4 ? 1.9 : 0.75;
      const roofMesh = new THREE.Mesh(hipRoof(Math.max(width, depth) + 0.8, Math.min(width, depth) + 0.8, rise), roof);
      roofMesh.rotation.y = depth > width ? Math.PI / 2 : 0;
      roofMesh.position.y = height + 0.12;
      roofMesh.castShadow = roofMesh.receiveShadow = true;
      wing.add(roofMesh);
      if (height > 4) {
        wing.add(shell(0.43, 1.25, 0.43, 0, height + rise + 0.6, 0, fascia));
        wing.add(shell(0.62, 0.14, 0.62, 0, height + rise + 1.24, 0, metal));
      }
    }

    for (let side = 0; side < 4; side++) {
      const facade = new THREE.Group();
      const angle = side * Math.PI / 2;
      const levelCount = height > 4 ? 2 : 1;
      const length = side % 2 === 0 ? width : depth;
      const count = Math.floor(length / 3.7);
      const entrance = name === 'tv-in-main-entrance' && side === 2;
      const acSpots: AirConditionerSpot[] = [];
      facade.position.set(Math.sin(angle) * width / 2, 0, Math.cos(angle) * depth / 2);
      facade.rotation.y = angle;
      addInstancedBoxes(facade, box => {
        for (let floor = 0; floor < levelCount; floor++) {
          const y = 2.15 + floor * 3.25;
          box([length - 0.04, 1.75, 0.035], [0, y, 0.02], darkCladding);
          for (let bay = 0; bay < count; bay++) {
            const u = (bay - (count - 1) / 2) * 3.7;
            if (entrance && floor === 0 && Math.abs(u) < 3) continue;
            const localX = x + facade.position.x + u * Math.cos(angle) + 0.25 * Math.sin(angle);
            const localZ = z + facade.position.z - u * Math.sin(angle) + 0.25 * Math.cos(angle);
            if (BLOCKS.some(other => other !== block && other.height > y
              && Math.abs(localX - other.x) < other.width / 2 + 0.7
              && Math.abs(localZ - other.z) < other.depth / 2 + 0.7)) continue;

            box([2.62, 1.72, 0.09], [u, y, 0.05], recess);
            box([2.48, 1.58, 0.04], [u, y, 0.115], frame);
            box([2.32, 1.42, 0.025], [u, y, 0.147], (bay + floor * 3 + side * 4) % 11 === 0 ? litGlass : darkGlass);
            box([0.065, 1.42, 0.045], [u, y, 0.166], frame);
            box([2.32, 0.06, 0.045], [u, y + 0.44, 0.166], frame);
            box([2.76, 0.075, 0.26], [u, y - 0.86, 0.12], concrete);
            if (airConditioner && side === 2 && levelCount === 2 && !entrance) acSpots.push([u, y - 1.28]);
          }
        }
        if (entrance) {
          box([6.1, 0.16, 2.5], [0, 0.08, 1.02], concrete);
          box([5.7, 0.17, 1.64], [0, 0.24, 0.71], concrete);
          box([4.75, 2.72, 0.13], [0, 1.69, 0.075], recess);
          for (const u of [-1.6, 0, 1.6]) {
            box([1.51, 2.57, 0.10], [u, 1.63, 0.16], frame);
            box([1.28, 1.7, 0.04], [u, 1.9, 0.22], darkGlass);
          }
          box([7.5, 0.24, 2.75], [0, 3.12, 1.31], fascia);
          for (const u of [-3.35, 3.35]) box([0.12, 3.01, 0.12], [u, 1.505, 2.48], metal);
        }
      });
      if (airConditioner) mountAirConditioners(facade, airConditioner, acSpots, 1, 2);
      if (entrance) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.09), new THREE.MeshLambertMaterial({ map: tvInSignTexture() }));
        sign.position.set(0, 3.9, 0.095);
        facade.add(sign);
      }
      wing.add(facade);
    }
    tvIn.add(wing);
  }

  const { west, east, front, back, gateX, gateWidth } = TV_IN_SITE;
  tvIn.add(shell(22.8, 0.13, 16, gateX, 0.065, -6.5, paving));
  const approachStart = front - 2.5, courtEdge = -14.5;
  tvIn.add(shell(gateWidth, 0.13, courtEdge - approachStart, gateX, 0.065, (approachStart + courtEdge) / 2, paving));

  const fence = new THREE.Group();
  fence.name = 'tv-in-fence';
  addInstancedBoxes(fence, box => {
    const run = (start: number, end: number, offset: number, alongX: boolean): void => {
      const length = end - start;
      const piece = (along: number, y: number, width: number, height: number, depth: number, mat: THREE.Material) => {
        if (alongX) box([width, height, depth], [along, y, offset], mat);
        else box([depth, height, width], [offset, y, along], mat);
      };
      const center = (start + end) / 2;
      piece(center, 0.19, length, 0.38, 0.19, fenceBase);
      for (const y of [0.48, 1.45, 1.96]) piece(center, y, length, 0.045, 0.05, metal);
      const posts = Math.ceil(length / 3);
      const bars = Math.ceil(length / 0.24);
      for (let i = 0; i <= posts; i++) piece(start + i * length / posts, 1.03, 0.09, 2.06, 0.09, metal);
      for (let i = 0; i < bars; i++) piece(start + (i + 0.5) * length / bars, 1.21, 0.026, 1.68, 0.026, metal);
    };
    run(west, gateX - gateWidth / 2, front, true);
    run(gateX + gateWidth / 2, east, front, true);
    run(west, east, back, true);
    run(front, back, west, false);
    run(front, back, east, false);
    for (const x of [gateX - gateWidth / 2, gateX + gateWidth / 2]) box([0.15, 2.34, 0.15], [x, 1.17, front], metal);
    box([gateWidth + 0.15, 0.12, 0.14], [gateX, 2.28, front], metal);
  });
  tvIn.add(fence);
  return tvIn;
}
