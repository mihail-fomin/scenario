import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowTexture } from '../utils/textures.js';

type Point = [number, number, number];

export function buildVaz2106() {
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0xf6f5ee, roughness: 0.32 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xbec5ce, metalness: 0.3, roughness: 0.28 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x232527, roughness: 0.92 });
  const black = new THREE.MeshStandardMaterial({ color: 0x252a2d, roughness: 0.74 });
  const windowRubber = new THREE.MeshStandardMaterial({ color: 0x1d252b, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: 0x527183, roughness: 0.23, metalness: 0.12, side: THREE.DoubleSide });
  const reflection = new THREE.MeshBasicMaterial({ color: 0xb8cee0, opacity: 0.23, transparent: true,
    depthWrite: false, side: THREE.DoubleSide });
  const clearLens = new THREE.MeshStandardMaterial({ color: 0xd8dbcf, roughness: 0.2 });
  const headlight = clearLens.clone();
  headlight.name = 'headlights';
  headlight.emissive.setHex(0xffefd4);
  headlight.emissiveIntensity = 0;
  const amber = new THREE.MeshStandardMaterial({
    name: 'turn-signals', color: 0xe68c27, roughness: 0.36, emissive: 0xff820c, emissiveIntensity: 0
  });
  const headlightGlow = new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xfff0d7, transparent: true, opacity: 0.7,
    blending: THREE.AdditiveBlending, depthWrite: false, visible: false
  });
  const signalGlow = headlightGlow.clone();
  signalGlow.color.setHex(0xff8e20);
  const red = new THREE.MeshStandardMaterial({ color: 0xac3022, roughness: 0.34 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc3b9a2, roughness: 0.54 });
  const surfaces = new Map<THREE.Material, THREE.Mesh[]>();
  const shadowCasters = new Map<THREE.Material, THREE.Mesh[]>();

  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, position: Point, shadow = false): THREE.Mesh {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(...position);
    const groups = shadow ? shadowCasters : surfaces;
    const parts = groups.get(material) ?? [];
    parts.push(part);
    groups.set(material, parts);
    return part;
  }

  function box(size: Point, position: Point, material: THREE.Material, shadow = false): void {
    mesh(new THREE.BoxGeometry(...size), material, position, shadow);
  }

  function glow(position: Point, size: number, material: THREE.SpriteMaterial): void {
    const sprite = new THREE.Sprite(material);
    sprite.position.set(...position);
    sprite.scale.set(size, size, 1);
    sprite.userData.ignorePicking = true;
    car.add(sprite);
  }

  function disk(radius: number, depth: number, position: Point, material: THREE.Material, axle: 'x' | 'z',
    segments = 20): void {
    const part = mesh(new THREE.CylinderGeometry(radius, radius, depth, segments), material, position);
    if (axle === 'x') part.rotation.z = Math.PI / 2;
    else part.rotation.x = Math.PI / 2;
  }

  function quad(points: [Point, Point, Point, Point], material: THREE.Material, shadow = false): void {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    mesh(geometry, material, [0, 0, 0], shadow);
  }

  function trim(from: Point, to: Point, radius: number, material: THREE.Material): void {
    const start = new THREE.Vector3(...from);
    const offset = new THREE.Vector3(...to).sub(start);
    const part = mesh(new THREE.CylinderGeometry(radius, radius, offset.length(), 5), material,
      start.addScaledVector(offset, 0.5).toArray());
    part.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), offset.normalize());
  }

  // Кузов одной деталью с вырезами колёсных арок. Нос направлен по +X.
  const axles = [-1.22, 1.22];
  const body = new THREE.Shape();
  body.moveTo(-2.01, 0.43);
  body.lineTo(-1.85, 0.33);
  for (const x of axles) {
    body.lineTo(x - 0.35, 0.33);
    for (let i = 0; i <= 12; i++) {
      const angle = Math.PI * (1 - i / 12);
      body.lineTo(x + 0.35 * Math.cos(angle), 0.33 + 0.36 * Math.sin(angle));
    }
  }
  body.lineTo(1.86, 0.33);
  body.lineTo(2.04, 0.44);
  body.lineTo(2.04, 0.87);
  body.lineTo(1.92, 0.92);
  body.lineTo(0.78, 0.98);
  body.lineTo(-1.22, 0.96);
  body.lineTo(-1.91, 0.92);
  body.lineTo(-2.01, 0.86);
  body.closePath();
  mesh(new THREE.ExtrudeGeometry(body, {
    depth: 1.48, bevelSize: 0.03, bevelThickness: 0.036, bevelSegments: 2, steps: 1
  }), paint, [0, 0, -0.74], true);
  box([1.62, 0.12, 1.16], [0, 0.33, 0], black, true);

  // Крыша, стойки и остекление с наклоном внутрь салона.
  const lowerY = 0.97;
  const upperY = 1.415;
  const sideAt = (y: number): number => THREE.MathUtils.lerp(0.746, 0.65, (y - lowerY) / (upperY - lowerY));
  const frame = paint.clone();
  frame.side = THREE.DoubleSide;
  box([1.39, 0.065, 1.34], [-0.195, 1.432, 0], paint, true);

  for (const side of [-1, 1]) {
    const sidePoint = (x: number, y: number, offset = 0): Point => [x, y, side * (sideAt(y) + offset)];
    quad([sidePoint(-1.24, lowerY), sidePoint(0.85, lowerY),
      sidePoint(0.49, upperY), sidePoint(-0.88, upperY)], frame, true);

    const pane = (bounds: [number, number, number, number], low: number, high: number, offset: number,
      material: THREE.Material): void => {
      const [rearBottom, frontBottom, frontTop, rearTop] = bounds;
      quad([sidePoint(rearBottom, low, offset), sidePoint(frontBottom, low, offset),
        sidePoint(frontTop, high, offset), sidePoint(rearTop, high, offset)], material);
    };
    pane([-1.13, -0.24, -0.24, -0.86], 0.996, 1.392, 0.004, windowRubber);
    pane([-0.20, 0.79, 0.47, -0.20], 0.996, 1.392, 0.004, windowRubber);
    pane([-1.084, -0.268, -0.268, -0.85], 1.02, 1.373, 0.007, glass);
    pane([-0.172, 0.735, 0.456, -0.172], 1.02, 1.373, 0.007, glass);
    pane([-0.85, -0.79, -0.48, -0.54], 1.02, 1.373, 0.009, reflection);
    pane([0.17, 0.24, 0.41, 0.34], 1.02, 1.373, 0.009, reflection);

    // Дверные швы и хромированный пояс по боковинам.
    const edgeZ = side * 0.776;
    const creaseZ = side * 0.782;
    for (const [top, bottom, low] of [[-1.11, -0.86, 0.45], [-0.22, -0.26, 0.37], [0.83, 0.79, 0.44]]) {
      trim([top, 0.936, edgeZ], [bottom, low, edgeZ], 0.004, black);
    }
    box([1.64, 0.011, 0.01], [-0.035, 0.36, edgeZ], black);
    box([3.81, 0.036, 0.013], [0.01, 0.767, creaseZ], black);
    box([3.81, 0.011, 0.014], [0.01, 0.78, side * 0.788], chrome);
    for (const x of [-0.91, -0.03]) {
      box([0.127, 0.038, 0.019], [x, 0.845, creaseZ], black);
      box([0.112, 0.022, 0.024], [x, 0.852, side * 0.795], chrome);
    }
    box([0.105, 0.059, 0.025], [1.777, 0.79, creaseZ], amber);
    box([0.11, 0.09, 0.011], [-1.088, 1.06, side * 0.74], black);
    trim([0.66, 1.054, side * 0.724], [0.649, 1.094, side * 0.83], 0.018, chrome);
    box([0.085, 0.106, 0.175], [0.635, 1.127, side * 0.875], black);
    box([0.008, 0.071, 0.132], [0.589, 1.127, side * 0.875], chrome);
  }

  for (const end of [-1, 1]) {
    const [baseX, roofX] = end > 0 ? [0.85, 0.49] : [-1.24, -0.88];
    const point = (z: number, y: number, offset = 0): Point =>
      [THREE.MathUtils.lerp(baseX, roofX, (y - lowerY) / (upperY - lowerY)) + end * offset, y, z];
    quad([point(-0.746, lowerY), point(0.746, lowerY), point(0.65, upperY), point(-0.65, upperY)], frame, true);
    quad([point(-0.7, 0.993, 0.005), point(0.7, 0.993, 0.005),
      point(0.615, 1.394, 0.005), point(-0.615, 1.394, 0.005)], windowRubber);
    quad([point(-0.673, 1.011, 0.009), point(0.673, 1.011, 0.009),
      point(0.593, 1.377, 0.009), point(-0.593, 1.377, 0.009)], glass);
    quad([point(-0.51, 1.011, 0.011), point(-0.31, 1.011, 0.011),
      point(0.04, 1.377, 0.011), point(-0.16, 1.377, 0.011)], reflection);

    box([0.12, 0.103, 1.61], [end * 2.069, 0.463, 0], chrome, true);
    box([0.026, 0.038, 1.52], [end * 2.135, 0.46, 0], black);
    for (const z of [-0.774, 0.774]) {
      box([0.19, 0.122, 0.113], [end * 2.033, 0.465, z], rubber);
    }
  }

  for (const wiper of [-0.34, 0.28]) {
    trim([0.82, 1.02, wiper], [0.736, 1.123, wiper - 0.13], 0.008, black);
    trim([0.724, 1.137, wiper - 0.24], [0.752, 1.104, wiper - 0.02], 0.009, black);
  }
  for (const side of [-1, 1]) {
    trim([0.91, 1.004, side * 0.63], [1.95, 0.94, side * 0.63], 0.004, black);
    trim([-1.31, 0.984, side * 0.69], [-1.9, 0.952, side * 0.69], 0.004, black);
  }

  // Решётка радиатора с четырьмя круглыми фарами.
  box([0.035, 0.303, 1.46], [2.068, 0.727, 0], chrome);
  box([0.037, 0.27, 1.414], [2.08, 0.727, 0], black);
  for (let i = 0; i < 7; i++) {
    box([0.014, 0.009, 0.619], [2.105, 0.621 + i * 0.035, 0], chrome);
  }
  box([0.029, 0.055, 0.045], [2.114, 0.73, 0], red);
  for (const z of [-0.58, -0.365, 0.365, 0.58]) {
    disk(0.112, 0.03, [2.1, 0.734, z], chrome, 'x');
    disk(0.096, 0.017, [2.121, 0.734, z], headlight, 'x');
    glow([2.145, 0.734, z], 0.46, headlightGlow);
  }
  for (const side of [-1, 1]) {
    box([0.03, 0.087, 0.192], [2.054, 0.559, side * 0.584], black);
    box([0.018, 0.059, 0.168], [2.076, 0.559, side * 0.584], amber);
    glow([2.102, 0.559, side * 0.584], 0.34, signalGlow);

    box([0.045, 0.243, 0.389], [-2.032, 0.706, side * 0.54], chrome);
    box([0.036, 0.207, 0.354], [-2.061, 0.706, side * 0.54], red);
    box([0.015, 0.178, 0.089], [-2.083, 0.706, side * 0.651], amber);
    box([0.015, 0.053, 0.137], [-2.083, 0.706, side * 0.488], clearLens);
    glow([-2.107, 0.706, side * 0.651], 0.32, signalGlow);
  }
  box([0.028, 0.025, 1.43], [-2.046, 0.867, 0], chrome);
  box([0.03, 0.04, 0.167], [-2.05, 0.908, 0.49], black);
  box([0.043, 0.094, 0.43], [2.118, 0.553, 0], clearLens);
  box([0.047, 0.119, 0.45], [-2.057, 0.683, 0], clearLens);

  // Штампованные диски, колпаки и шины с округлым плечом.
  const tire = new THREE.LatheGeometry([
    new THREE.Vector2(0.177, -0.087), new THREE.Vector2(0.25, -0.087), new THREE.Vector2(0.284, -0.069),
    new THREE.Vector2(0.296, -0.048), new THREE.Vector2(0.296, 0.048), new THREE.Vector2(0.284, 0.069),
    new THREE.Vector2(0.25, 0.087), new THREE.Vector2(0.177, 0.087)
  ], 28);
  for (const x of axles) {
    for (const side of [-1, 1]) {
      const wheel = mesh(tire, rubber, [x, 0.296, side * 0.68], true);
      wheel.rotation.x = Math.PI / 2;
      disk(0.183, 0.16, [x, 0.296, side * 0.68], steel, 'z', 24);
      disk(0.151, 0.018, [x, 0.296, side * 0.759], steel, 'z', 24);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        disk(0.015, 0.005, [x + 0.126 * Math.cos(angle), 0.296 + 0.126 * Math.sin(angle), side * 0.77], black, 'z', 8);
      }
      disk(0.071, 0.038, [x, 0.296, side * 0.77], chrome, 'z');
    }
  }
  for (const [groups, castShadow] of [[surfaces, false], [shadowCasters, true]] as const) {
    for (const [material, parts] of groups) {
      const geometries = parts.map(part => {
        part.updateMatrix();
        const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
        return geometry.applyMatrix4(part.matrix);
      });
      const surface = new THREE.Mesh(mergeGeometries(geometries)!, material);
      surface.castShadow = castShadow;
      surface.receiveShadow = true;
      car.add(surface);
    }
  }
  const flashInterval = 0.4;
  const flashDuration = 8 * flashInterval;
  let elapsed = flashDuration;

  function setLights(on: boolean): void {
    if (headlightGlow.visible === on) return;
    headlight.emissiveIntensity = on ? 2.5 : 0;
    amber.emissiveIntensity = on ? 2 : 0;
    headlightGlow.visible = signalGlow.visible = on;
  }

  return {
    group: car,
    flashLights(): void {
      elapsed = 0;
      setLights(true);
    },
    updateLights(dtSec: number): void {
      if (elapsed >= flashDuration) return;
      elapsed += dtSec;
      setLights(elapsed < flashDuration && Math.floor(elapsed / flashInterval) % 2 === 0);
    }
  };
}
