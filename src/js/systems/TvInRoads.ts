import * as THREE from 'three';
import { TV_IN_SITE } from '../data/yard.js';
import { asphaltTexture, pavingTexture, surfaceDataTexture } from '../utils/textures.js';
import type { RoadModels } from './YardModels.js';

type Point = [x: number, z: number];

export const LYCEUM_DRIVE = { minX: -120, maxX: 260, z: 45, width: 8 } as const;
export const TV_IN_JUNCTIONS = { west: 94, north: 178, south: 66, halfWidth: 3.25 } as const;

const SIDEWALK_WIDTH = 1.8;
const ROAD_HEIGHT = 0.11;
// В GLB ширина плитки 4 м, из них 3,2 м занимает проезжая часть.
const TILE_SIZE = 4;
const TILE_ASPHALT_WIDTH = 3.2;
const CROSS_SCALE = LYCEUM_DRIVE.width / TILE_ASPHALT_WIDTH;
export const LYCEUM_TILE_HALF_WIDTH = TILE_SIZE * CROSS_SCALE / 2;

export const TV_IN_PARKING = {
  minX: TV_IN_SITE.x - TV_IN_SITE.front + 2.4,
  maxX: TV_IN_JUNCTIONS.north - TV_IN_JUNCTIONS.halfWidth,
  minZ: TV_IN_SITE.z + TV_IN_SITE.west + 2,
  maxZ: TV_IN_SITE.z + TV_IN_SITE.east - 2,
  bayWidth: 3
} as const;

/** Полоса постоянной ширины со стыками по биссектрисе и раскладкой текстуры в метрах. */
function ribbon(points: readonly Point[], from: number, to: number, y: number, tile: number, material: THREE.Material): THREE.Mesh {
  const centers = points.map(([x, z]) => new THREE.Vector2(x, z));
  const normals = centers.slice(1).map((end, i) => {
    const start = centers[i];
    return new THREE.Vector2(end.y - start.y, start.x - end.x).normalize();
  });
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const [i, center] of centers.entries()) {
    const before = normals[Math.max(i - 1, 0)];
    const after = normals[Math.min(i, normals.length - 1)];
    const miter = before.clone().add(after).normalize();
    miter.divideScalar(miter.dot(after));
    for (const offset of [to, from]) {
      const { x, y: z } = center.clone().addScaledVector(miter, offset);
      positions.push(x, y, z);
      uvs.push(x / tile, -z / tile);
    }
    const a = i * 2;
    if (i < centers.length - 1) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function addLyceumRoadModels(roads: THREE.Group, models: RoadModels): void {
  const { minX, maxX, z } = LYCEUM_DRIVE;
  const { west, north, south, halfWidth } = TV_IN_JUNCTIONS;
  const junctionScale = 2 * halfWidth / TILE_ASPHALT_WIDTH;
  const junctionLength = TILE_SIZE * junctionScale;
  const crossingLength = 14;
  const specials = [
    { center: 0, length: crossingLength, rotation: Math.PI / 2 },
    { center: south, length: junctionLength, rotation: 0 },
    { center: west, length: junctionLength, rotation: Math.PI },
    { center: north, length: junctionLength, rotation: 0 }
  ];
  const straight: { center: number; length: number; rotation: number }[] = [];
  let start = minX;
  for (const tile of [...specials, { center: maxX, length: 0 }]) {
    const end = tile.center - tile.length / 2;
    const count = Math.ceil((end - start) / 12);
    const length = (end - start) / count;
    for (let i = 0; i < count; i++) straight.push({ center: start + (i + 0.5) * length, length, rotation: Math.PI / 2 });
    start = end + tile.length;
  }

  const addTiles = (name: string, model: THREE.Mesh, tiles: typeof straight, across: boolean): void => {
    const mesh = new THREE.InstancedMesh(model.geometry, model.material, tiles.length);
    const placement = new THREE.Object3D();
    tiles.forEach(({ center, length, rotation }, index) => {
      const along = length / TILE_SIZE;
      placement.position.set(center, 0.126, z);
      placement.scale.set(across ? CROSS_SCALE : along, 0.29, across ? along : CROSS_SCALE);
      placement.rotation.y = rotation;
      placement.updateMatrix();
      mesh.setMatrixAt(index, placement.matrix);
    });
    mesh.name = name;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.receiveShadow = true;
    roads.add(mesh);
  };

  addTiles('lyceum-straight-tiles', models.straight, straight, true);
  addTiles('lyceum-crossing', models.crossing, specials.slice(0, 1), true);
  addTiles('lyceum-t-junctions', models.junction, specials.slice(1), false);
}

export function buildTvInRoads(useRoadModels = false): THREE.Group {
  const roads = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltTexture(), bumpMap: surfaceDataTexture('asphalt', 'height'), bumpScale: 0.019,
    roughnessMap: surfaceDataTexture('asphalt', 'roughness'),
    polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5
  });
  const paving = new THREE.MeshLambertMaterial({
    map: pavingTexture(), polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6
  });
  const dirt = new THREE.MeshLambertMaterial({ color: 0xa29675 });
  const paint = new THREE.MeshLambertMaterial({ color: 0xdcd9cf, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
  const asphaltRun = (name: string, points: readonly Point[], from: number, to: number): void => {
    const mesh = ribbon(points, from, to, ROAD_HEIGHT, 8, asphalt);
    mesh.name = name;
    roads.add(mesh);
  };
  const walk = (points: readonly Point[], from: number, to: number): void => {
    roads.add(ribbon(points, from, to, 0.12, 3, paving));
  };

  const { north, south, west, halfWidth } = TV_IN_JUNCTIONS;
  const walkEdge = halfWidth + SIDEWALK_WIDTH;
  const roadEdge = useRoadModels ? LYCEUM_TILE_HALF_WIDTH : LYCEUM_DRIVE.width / 2;
  const westEdge = LYCEUM_DRIVE.z - roadEdge;
  const eastEdge = LYCEUM_DRIVE.z + roadEdge;
  const avenueEdge = 254;
  const northBends: Point[] = [[north, 149], [north + 1.6, 174], [north + 1.6, 228], [north, 244]];
  const southBends: Point[] = [[south, 73], [south + 1.3, 104], [south + 1.3, 217], [south, 244]];
  const westBends: Point[] = [[west, 31], [west - 0.6, -63], [west + 0.8, -91], [west, -150], [west, -176]];

  asphaltRun('tv-in-north-drive', [[north, eastEdge], ...northBends, [north, avenueEdge]], -halfWidth, halfWidth);
  asphaltRun('tv-in-south-drive', [[south, eastEdge], ...southBends, [south, avenueEdge]], -halfWidth, halfWidth);
  asphaltRun('lyceum-south-drive', [[west, westEdge], ...westBends], -halfWidth, halfWidth);

  const driveWalkStart = LYCEUM_DRIVE.z + LYCEUM_DRIVE.width / 2 + 3;
  const driveWalkEnd = avenueEdge - 2.6;
  for (const [from, to] of [[-walkEdge, -halfWidth], [halfWidth, walkEdge]]) {
    walk([[south, driveWalkStart], ...southBends, [south, driveWalkEnd]], from, to);
    walk([[west, LYCEUM_DRIVE.z - LYCEUM_DRIVE.width / 2 - 3], ...westBends], from, to);
  }
  walk([[north, driveWalkStart], ...northBends, [north, driveWalkEnd]], halfWidth, walkEdge);

  const parking = TV_IN_PARKING;
  const parkingWidth = parking.maxX - parking.minX;
  asphaltRun('tv-in-entrance-parking', [[parking.minX, parking.minZ], [parking.minX, parking.maxZ]], 0, parkingWidth);
  const gateWalkX = parking.minX - SIDEWALK_WIDTH / 2;
  const roadsideWalkX = north - (halfWidth + SIDEWALK_WIDTH / 2);
  walk([[roadsideWalkX, driveWalkStart], [roadsideWalkX, parking.minZ - 5], [gateWalkX, parking.minZ],
    [gateWalkX, parking.maxZ], [roadsideWalkX, parking.maxZ + 5], ...northBends.map(([x, z]): Point => [x - (north - roadsideWalkX), z]),
    [roadsideWalkX, driveWalkEnd]], -SIDEWALK_WIDTH / 2, SIDEWALK_WIDTH / 2);

  const gate = TV_IN_SITE.z + TV_IN_SITE.gateX;
  for (let z = parking.minZ + parking.bayWidth; z < parking.maxZ - 1; z += parking.bayWidth) {
    if (Math.abs(z - gate) < TV_IN_SITE.gateWidth / 2 + 1) continue;
    roads.add(ribbon([[parking.minX + 0.35, z], [parking.maxX - 0.35, z]], -0.045, 0.045, 0.126, 1, paint));
  }

  // Проспект Ленина: две проезжие части и разделительный газон.
  const avenueStart = -54, avenueEnd = 286;
  for (const [name, z] of [['lenina-west-carriageway', avenueEdge], ['lenina-east-carriageway', avenueEdge + 19]] as const) {
    const center = z + 5.5;
    asphaltRun(name, [[avenueStart, center], [avenueEnd, center]], -5.5, 5.5);
    const markers = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.2, 0.16).rotateX(-Math.PI / 2), paint, 41);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < markers.count; i++) markers.setMatrixAt(i, matrix.makeTranslation(avenueStart + 7 + i * 8, 0.125, center));
    markers.instanceMatrix.needsUpdate = true;
    markers.receiveShadow = true;
    roads.add(markers);
  }
  const avenueWalk = (start: number, end: number, z: number, from: number, to: number): void => {
    walk([[start, z], [end, z]], from, to);
  };
  avenueWalk(avenueStart, south - halfWidth, avenueEdge, 0, 2.6);
  avenueWalk(south + halfWidth, north - halfWidth, avenueEdge, 0, 2.6);
  avenueWalk(north + halfWidth, avenueEnd, avenueEdge, 0, 2.6);
  avenueWalk(avenueStart, avenueEnd, avenueEdge + 30, -2.6, 0);
  avenueWalk(avenueStart, avenueEnd, avenueEdge + 11, -0.3, 0);
  avenueWalk(avenueStart, avenueEnd, avenueEdge + 19, 0, 0.3);

  const lawnPath = [[110, driveWalkStart], [109, 91], [106, 134], [110, 178], [109, 212]] satisfies Point[];
  walk(lawnPath, -0.95, 0.95);
  roads.add(ribbon([[172, 144], [158, 143], [145, 149], [126, 163], [110, 178]], -0.65, 0.65, 0.105, 3, dirt));
  return roads;
}
