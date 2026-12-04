import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ALL_DIALOGUE_SETS } from '../src/js/data';
import { lyubavaDialogueSet } from '../src/js/data/lyubavaDialogue';
import { getLocationForDialogue, LOCATIONS } from '../src/js/data/stages';
import { FOOTBALL_SPOT, STORY_SPOTS } from '../src/js/data/yard';
import { DialoguePlayback } from '../src/js/systems/DialoguePlayback';
import { BALL_START, FOOTBALL_ATTEMPTS, FootballRound, GOAL_X, SCORING_HALF_WIDTH, isGoal } from '../src/js/systems/FootballRound';
import { findInteraction } from '../src/js/systems/SceneInteraction';
import { SceneBuildings } from '../src/js/systems/SceneBuildings';
import { SceneDecor } from '../src/js/systems/SceneDecor';
import { StageManager } from '../src/js/systems/StageManager';
import { createYardProps } from '../src/js/systems/YardProps';
import { buildVaz2106 } from '../src/js/systems/Vaz2106';
import type { CharacterInterface, TTSInterface } from '../src/types/index';

vi.mock(import('../src/js/utils/textures'), async importOriginal => {
  const actual = await importOriginal();
  // These tests need the scene's meshes and material settings, but do not sample texture pixels.
  const texture = () => new THREE.Texture();
  const textures = Object.keys(actual).filter(name => name.endsWith('Texture')).map(name => [name, texture]);
  return { ...actual, ...Object.fromEntries(textures) };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function fakeSpeech() {
  vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
  return { getIsSupported: () => true, speak: vi.fn<TTSInterface['speak']>(), stop: vi.fn() };
}

function buildYardForPicking(): THREE.Scene {
  vi.spyOn(Math, 'random').mockReturnValue(0.4);
  const scene = new THREE.Scene();
  new SceneBuildings(scene).buildAll();
  new SceneDecor(scene);
  const draw = () => undefined;
  const context = { fillRect: draw, strokeRect: draw, fillText: draw, translate: draw, rotate: draw, save: draw, clearRect: draw, restore: draw };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
  createYardProps(scene);
  scene.updateMatrixWorld(true);
  return scene;
}

describe('Футбольный раунд', () => {
  it('учитывает размер мяча и стоек при пересечении створа', () => {
    expect(isGoal(BALL_START.z)).toBe(true);
    expect(isGoal(BALL_START.z + SCORING_HALF_WIDTH)).toBe(true);
    expect(isGoal(BALL_START.z - SCORING_HALF_WIDTH - 0.01)).toBe(false);
    expect(isGoal(BALL_START.z + SCORING_HALF_WIDTH + 0.01)).toBe(false);
  });

  it('выдаёт результат только при пересечении линии и принимает три удара', () => {
    const round = new FootballRound();
    expect(round.shoot()).toBe(true);
    expect(round.shoot()).toBe(false);
    expect(round.update(0.3)).toBeUndefined();
    expect(round.ball.x).toBeLessThan(GOAL_X);
    expect(round.update(0.5)).toBe('goal');
    expect(round.update(0.1)).toBeUndefined();
    expect(round.attempts).toBe(1);
    round.update(0.61);
    expect(round.ball).toEqual({ ...BALL_START, roll: 0 });

    round.update(Math.PI / 4.8);
    expect(round.shoot()).toBe(true);
    expect(round.update(1)).toBe('miss');
    round.update(0.1);
    round.update(0.61);

    expect(round.shoot()).toBe(true);
    expect(round.update(1)).toBe('goal');
    round.update(0.1);
    round.update(0.61);
    expect(round.phase).toBe('complete');
    expect(round.attempts).toBe(FOOTBALL_ATTEMPTS);
    expect(round.goals).toBe(2);
    expect(round.shoot()).toBe(false);
    expect(new FootballRound().attempts).toBe(0);
  });
});

it('мигает фарами и аварийкой ВАЗ-2106 в одной фазе и перезапускает цикл', () => {
  const car = buildVaz2106();
  const materials = car.group.children.flatMap(part =>
    part instanceof THREE.Mesh && part.material instanceof THREE.MeshStandardMaterial ? [part.material] : []
  );
  const headlights = materials.find(material => material.name === 'headlights')!;
  const signals = materials.find(material => material.name === 'turn-signals')!;
  const lights = () => [headlights.emissiveIntensity > 0, signals.emissiveIntensity > 0];

  expect(lights()).toEqual([false, false]);
  car.flashLights();
  for (let pulse = 0; pulse < 4; pulse++) {
    expect(lights()).toEqual([true, true]);
    car.updateLights(0.41);
    expect(lights()).toEqual([false, false]);
    car.updateLights(0.41);
  }
  car.updateLights(0.2);
  expect(lights()).toEqual([false, false]);

  car.flashLights();
  car.updateLights(0.5);
  expect(lights()).toEqual([false, false]);
  car.flashLights();
  expect(lights()).toEqual([true, true]);
});

describe('Запуск историй', () => {
  it('привязывает каждую точку к существующему диалогу', () => {
    const ids = new Set([...STORY_SPOTS, FOOTBALL_SPOT].map(spot => spot.id));
    expect(ids.size).toBe(STORY_SPOTS.length + 1);
    for (const spot of STORY_SPOTS) {
      expect(ALL_DIALOGUE_SETS.some(story => story.id === spot.dialogueId)).toBe(true);
    }
  });

  it('не запускает ожидающие и поздние события предыдущей истории', () => {
    vi.useFakeTimers();
    const playback = new DialoguePlayback();
    const advance = vi.fn();
    const oldRun = playback.reset();
    playback.after(oldRun, 100, advance);
    const newRun = playback.reset();
    playback.after(oldRun, 100, advance);
    playback.after(newRun, 200, advance);
    vi.advanceTimersByTime(100);
    expect(advance).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(advance).toHaveBeenCalledOnce();
  });

  it('даёт начавшейся озвучке закончить реплику и продлевает ожидание при прогрессе', () => {
    const tts = fakeSpeech();
    const playback = new DialoguePlayback();
    const advance = vi.fn();
    playback.playLine('Привет!', tts, advance);
    const [, start, end, , progress] = tts.speak.mock.calls[0];
    start?.();
    vi.advanceTimersByTime(12_000);
    expect(advance).not.toHaveBeenCalled();
    progress?.();
    vi.advanceTimersByTime(8_000);
    expect(tts.stop).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();

    end?.();
    vi.advanceTimersByTime(30_000);
    expect(advance).toHaveBeenCalledOnce();
    expect(tts.stop).not.toHaveBeenCalled();
  });

  it('при отсутствии старта отменяет озвучку и продолжает историю субтитрами', () => {
    const tts = fakeSpeech();
    const playback = new DialoguePlayback();
    const advance = vi.fn();
    playback.playLine('Привет!', tts, advance);
    const [, start, end] = tts.speak.mock.calls[0];
    vi.advanceTimersByTime(4_001);
    expect(tts.stop).toHaveBeenCalledOnce();
    expect(advance).toHaveBeenCalledOnce();
    start?.();
    end?.();
    expect(advance).toHaveBeenCalledOnce();

    playback.playLine('Следующая реплика.', tts, advance);
    expect(tts.speak).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1_700);
    expect(advance).toHaveBeenCalledTimes(2);
  });

  it('завершает зависшую озвучку и пробует снова в новой истории', () => {
    const tts = fakeSpeech();
    const playback = new DialoguePlayback();
    const advance = vi.fn();
    playback.playLine('Привет!', tts, advance);
    const [, start, end, error] = tts.speak.mock.calls[0];
    start?.();
    vi.advanceTimersByTime(18_001);
    expect(tts.stop).toHaveBeenCalledOnce();
    expect(advance).toHaveBeenCalledOnce();

    playback.reset();
    playback.playLine('Следующая история.', tts, advance);
    expect(tts.speak).toHaveBeenCalledTimes(2);
    error?.('synthesis_failed');
    end?.();
    expect(advance).toHaveBeenCalledOnce();

    const [, , , currentError] = tts.speak.mock.calls[1];
    currentError?.('not_allowed');
    vi.advanceTimersByTime(1_699);
    expect(advance).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    expect(advance).toHaveBeenCalledTimes(2);
  });
});

describe('Выбор предмета в сцене', () => {
  it('игнорирует невидимые элементы и учитывает непрозрачные препятствия', () => {
    const scene = new THREE.Scene();
    const story = new THREE.Group();
    story.userData.interactive = { id: 'garage-number', kind: 'story', label: 'Номер' };
    story.position.z = -3;
    story.add(new THREE.Mesh(new THREE.BoxGeometry()));
    const wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    wall.position.z = -1;
    const temporary = new THREE.Group();
    scene.add(story, temporary);
    temporary.add(wall);

    const raycaster = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
    const pick = () => {
      scene.updateMatrixWorld();
      return findInteraction(raycaster.intersectObjects(scene.children));
    };
    expect(pick()).toBeUndefined();
    temporary.visible = false;
    expect(pick()?.object).toBe(story);
    temporary.visible = true;
    wall.material.transparent = true;
    wall.material.opacity = 0.5;
    expect(pick()?.info.id).toBe('garage-number');
  });

  it('видит сюжетные предметы с заданных ракурсов в собранном дворе', () => {
    const scene = buildYardForPicking();
    const camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.3, 400);
    const raycaster = new THREE.Raycaster();
    for (const spot of STORY_SPOTS) {
      const { yaw, pitch, radius } = spot.view;
      const target = new THREE.Vector3(...spot.position);
      camera.position.copy(target).add(new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)
      ).multiplyScalar(radius));
      camera.lookAt(target);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(new THREE.Vector2(), camera);
      expect(findInteraction(raycaster.intersectObjects(scene.children))?.info.id, spot.label).toBe(spot.id);
    }
  });

  it('с ракурса прибытия предмет разговора открыт в собранном дворе', () => {
    const scene = buildYardForPicking();
    const solids: THREE.Mesh[] = [];
    scene.traverseVisible(object => {
      if (object instanceof THREE.Mesh && !object.userData.ignorePicking) solids.push(object);
    });

    for (const location of Object.values(LOCATIONS)) {
      const view = location.arrivalView;
      if (!view) throw new Error(`Отсутствует ракурс для ${location.id}`);
      const eye = new THREE.Vector3(...view.camera);
      const offset = new THREE.Vector3(...view.subject).sub(eye);
      const distance = offset.length();
      const ray = new THREE.Raycaster(eye, offset.normalize(), 0, distance - 0.035);
      const spot = STORY_SPOTS.find(candidate => candidate.position.every((coordinate, i) => coordinate === view.subject[i]));
      const hits = ray.intersectObjects(solids, false).filter(({ object, face }) => {
        const { material } = object as THREE.Mesh;
        const surface = Array.isArray(material) ? material[face?.materialIndex ?? 0] : material;
        return surface?.visible && (!surface.transparent || surface.opacity >= 0.75);
      });
      if (hits.length) {
        expect(spot, location.label).toBeDefined();
        expect(findInteraction(hits)?.info.id, location.label).toBe(spot?.id);
      }
    }
  });

  it('оставляет мяч и ворота в поле зрения вертикального экрана', () => {
    const { yaw, pitch, radius } = FOOTBALL_SPOT.view;
    const target = new THREE.Vector3(...FOOTBALL_SPOT.position);
    const camera = new THREE.PerspectiveCamera(60, 390 / 844, 0.3, 400);
    camera.position.copy(target).add(new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)
    ).multiplyScalar(radius));
    camera.lookAt(target);
    camera.updateMatrixWorld();
    for (const point of [new THREE.Vector3(BALL_START.x, BALL_START.y, BALL_START.z),
      new THREE.Vector3(GOAL_X, 2.2, BALL_START.z + SCORING_HALF_WIDTH),
      new THREE.Vector3(GOAL_X, 2.2, BALL_START.z - SCORING_HALF_WIDTH)]) {
      point.project(camera);
      expect(Math.abs(point.x)).toBeLessThan(1);
      expect(Math.abs(point.y)).toBeLessThan(1);
    }
  });

  it('передаёт действие футбола при выборе мяча или газона поля', () => {
    const scene = new THREE.Scene();
    new SceneDecor(scene);
    scene.updateMatrixWorld(true);

    const ballPosition = new THREE.Vector3(BALL_START.x, BALL_START.y, BALL_START.z);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 400);
    camera.position.set(14, 5, 18);
    camera.lookAt(ballPosition);
    camera.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    const pick = (position: THREE.Vector3) => {
      const screen = position.clone().project(camera);
      raycaster.setFromCamera(new THREE.Vector2(screen.x, screen.y), camera);
      return findInteraction(raycaster.intersectObjects(scene.children))?.info;
    };

    expect(pick(ballPosition)).toMatchObject({ id: FOOTBALL_SPOT.id, kind: 'football' });
    expect(pick(new THREE.Vector3(23, 0.11, 22))).toMatchObject({ id: 'decor-football', kind: 'football' });
  });
});

describe('Пятиэтажки', () => {
  it('размещает единственное крыльцо парикмахерской на торце Ленина-124/2 со стороны дороги', () => {
    const scene = new THREE.Scene();
    new SceneBuildings(scene).buildAll();
    scene.updateMatrixWorld(true);

    const house = scene.getObjectByName('lenina-124/2');
    const porch = house?.getObjectByName('salon-lyubava');
    expect(porch).toBeDefined();
    if (!porch) throw new Error('Крыльцо парикмахерской не собрано');
    expect(scene.getObjectsByProperty('name', 'salon-lyubava')).toEqual([porch]);
    const bounds = new THREE.Box3().setFromObject(porch);
    expect(bounds.min.z).toBeGreaterThan(34.9);
    expect(bounds.max.z).toBeGreaterThan(38.8);
    expect(bounds.min.y).toBeLessThan(0.08);
  });

  it('ставит участников нового диалога на тротуаре рядом с крыльцом «Любавы»', async () => {
    const scene = new THREE.Scene();
    new SceneBuildings(scene).buildAll();
    scene.updateMatrixWorld(true);
    const house = scene.getObjectByName('lenina-124/2');
    const porch = house?.getObjectByName('salon-lyubava');
    if (!house || !porch) throw new Error('Крыльцо «Любавы» отсутствует');

    const characters = Array.from({ length: 3 }, () => {
      const group = new THREE.Group();
      return {
        group,
        teleportTo: (x: number, z: number) => group.position.set(x, 0, z),
        faceTowards: vi.fn(),
        lookAtCharacter: vi.fn()
      } as unknown as CharacterInterface;
    });
    const location = getLocationForDialogue(lyubavaDialogueSet.id);
    await new StageManager(characters).goTo(location, true);

    const porchBounds = new THREE.Box3().setFromObject(porch);
    for (const { group } of characters) {
      const point = group.position;
      expect(point.z).toBeGreaterThan(38);
      expect(point.z).toBeLessThan(41);
      expect(porchBounds.distanceToPoint(point)).toBeLessThan(4);
      const fromAbove = point.clone().setY(18);
      const ray = new THREE.Raycaster(fromAbove, new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObject(house, true)).toHaveLength(0);
    }
  });
});

describe('Девятиэтажные брежневки', () => {
  it('сохраняет положение шести домов и остекляет оба торца каждой девятиэтажки', () => {
    const scene = new THREE.Scene();
    new SceneBuildings(scene).buildAll();
    scene.updateMatrixWorld(true);
    const buildings = [
      ['house-9-5-nw', -55, -30, -Math.PI / 2],
      ['house-9-3-sw', -50, 60, Math.PI],
      ['house-9-6-s', -77, 132, Math.PI / 2],
      ['lenina-128', 0, 240, Math.PI],
      ['lenina-124', 120, 220, Math.PI],
      ['lenina-122', 230, 240, Math.PI]
    ] as const;
    expect(scene.getObjectByName('lenina-128/2')).toBeUndefined();
    expect(scene.getObjectsByProperty('name', 'brezhnevka-glazed-end')).toHaveLength(2 * buildings.length);
    for (const [id, x, z, yaw] of buildings) {
      const house = scene.getObjectByName(id);
      if (!house) throw new Error(`Отсутствует дом ${id}`);
      expect(house.position.toArray()).toEqual([x, 0, z]);
      expect(house.rotation.y).toBe(yaw);
      const facade = house.getObjectByName('brezhnevka-street');
      expect(facade?.children.some(part => part instanceof THREE.InstancedMesh)).toBe(true);
      const ends = house.getObjectsByProperty('name', 'brezhnevka-glazed-end');
      expect(ends).toHaveLength(2);
      expect(ends[0].position.x).toBeLessThan(0);
      expect(ends[1].position.x).toBeGreaterThan(0);
      for (const end of ends) {
        const inward = new THREE.Vector3(0, 0, -1).transformDirection(end.matrixWorld);
        for (let floor = 0; floor < 9; floor++) {
          for (const loggiaX of [-2.91, 2.91]) {
            const origin = end.localToWorld(new THREE.Vector3(loggiaX, floor * 3 + 1.79, 2));
            const ray = new THREE.Raycaster(origin, inward, 0, 1.6);
            expect(ray.intersectObject(end, true).length).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe('Школа за домом с «Любавой»', () => {
  it('сохраняет план корпусов, свободный двор и границы бетонных оград', () => {
    const scene = new THREE.Scene();
    const register = vi.fn();
    new SceneBuildings(scene, register).buildAll();
    new SceneDecor(scene);
    scene.updateMatrixWorld(true);

    const school = scene.getObjectByName('academic-lyceum');
    const house = scene.getObjectByName('lenina-124/2');
    const schoolFence = school?.getObjectByName('school-fence');
    const road = scene.getObjectByName('decor-road');
    const kindergartenPanels = scene.getObjectByName('fence')?.getObjectByName('fence-panels');
    if (!school || !house || !schoolFence || !road || !(kindergartenPanels instanceof THREE.InstancedMesh)) {
      throw new Error('Школа, дом, дорога или одна из оград отсутствует в сцене');
    }
    expect(register).toHaveBeenCalledWith('academic-lyceum', 'Академический лицей', school);
    expect(school.position.toArray()).toEqual([128, 0, -44]);

    const fenceBounds = new THREE.Box3().setFromObject(schoolFence);
    expect(fenceBounds.min.x).toBeGreaterThan(new THREE.Box3().setFromObject(house).max.x);
    expect(fenceBounds.intersectsBox(new THREE.Box3().setFromObject(road))).toBe(false);
    const towardHouse = new THREE.Vector3().subVectors(house.position, school.position).normalize();
    expect(new THREE.Vector3(0, 0, 1).transformDirection(school.matrixWorld).dot(towardHouse)).toBeGreaterThan(0.9);
    const schoolPanels = schoolFence.getObjectByName('fence-panels');
    expect(schoolPanels).toBeInstanceOf(THREE.InstancedMesh);
    expect((schoolPanels as THREE.InstancedMesh).count).toBe(350);

    const schoolBlocks = [
      ['school-main', 0, 0, 84, 16, 3],
      ['school-east-wing', 33, -38.5, 18, 61, 3],
      ['school-rear-block', -14, -66, 39, 29, 2],
      ['school-courtyard-block', -13, -29, 38, 28, 2],
      ['school-east-link', 15, -50, 21, 12, 1],
      ['school-west-link', -28, -48, 8, 13, 1]
    ] as const;
    for (const [name, x, z, width, depth, floors] of schoolBlocks) {
      const block = school.getObjectByName(name);
      if (!block) throw new Error(`Отсутствует корпус ${name}`);
      expect(block.position.toArray()).toEqual([x, 0, z]);
      const bounds = new THREE.Box3().setFromObject(block);
      const size = bounds.getSize(new THREE.Vector3());
      expect(size.x).toBeCloseTo(depth);
      expect(size.z).toBeCloseTo(width);
      expect(size.y).toBeCloseTo(floors * 3.2 + 1.29);
      expect(bounds.min.x).toBeGreaterThan(fenceBounds.min.x);
      expect(bounds.max.x).toBeLessThan(fenceBounds.max.x);
      expect(bounds.min.z).toBeGreaterThan(fenceBounds.min.z);
      expect(bounds.max.z).toBeLessThan(fenceBounds.max.z);
    }

    const courtyard = new THREE.Raycaster(school.localToWorld(new THREE.Vector3(13, 20, -26)), new THREE.Vector3(0, -1, 0));
    expect(courtyard.intersectObject(school, true)).toHaveLength(0);

    expect(kindergartenPanels.count).toBe(192);
    const centers = new THREE.Box2();
    const instance = new THREE.Matrix4();
    const center = new THREE.Vector3();
    for (let index = 0; index < kindergartenPanels.count; index++) {
      kindergartenPanels.getMatrixAt(index, instance);
      center.setFromMatrixPosition(instance);
      centers.expandByPoint(new THREE.Vector2(center.x, center.z));
    }
    expect(centers.min.toArray()).toEqual([-36, -78]);
    expect(centers.max.toArray()).toEqual([36, -6]);
  });
});

describe('ТВ-ИН и соседние проезды', () => {
  it('оставляет зазор между деревьями и корпусами ТВ-ИН', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const scene = new THREE.Scene();
    new SceneBuildings(scene).buildAll();
    new SceneDecor(scene);
    scene.updateMatrixWorld(true);

    const building = scene.getObjectByName('tv-in')!;
    const trees = scene.getObjectByName('decor-yard-trees')!;
    const wings = building.children.filter(child => child instanceof THREE.Group && child.name !== 'tv-in-fence');
    const clearance = wings.map(wing => new THREE.Box3().setFromObject(wing).expandByVector(new THREE.Vector3(0.3, 0, 0.3)));
    const touchingTrees = trees.children.filter(tree => {
      const bounds = new THREE.Box3().setFromObject(tree, true);
      return clearance.some(wing => wing.intersectsBox(bounds));
    });
    expect(touchingTrees.map(({ position }) => position.toArray())).toEqual([]);
  });

  it('ориентирует вход к северному проезду и соединяет проезды с существующей дорогой и проспектом', () => {
    const scene = new THREE.Scene();
    const register = vi.fn();
    new SceneBuildings(scene, register).buildAll();
    new SceneDecor(scene);
    scene.updateMatrixWorld(true);

    const building = scene.getObjectByName('tv-in')!;
    const lyceum = scene.getObjectByName('academic-lyceum')!;
    const house = scene.getObjectByName('lenina-124')!;
    const existing = scene.getObjectByName('decor-road')!;
    const north = scene.getObjectByName('tv-in-north-drive')!;
    const south = scene.getObjectByName('tv-in-south-drive')!;
    const west = scene.getObjectByName('lyceum-south-drive')!;
    const avenue = scene.getObjectByName('lenina-west-carriageway')!;
    const parking = scene.getObjectByName('tv-in-entrance-parking')!;
    const entrance = building.getObjectByName('tv-in-main-entrance')!;
    const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);
    const fromAbove = (x: number, z: number) => new THREE.Raycaster(new THREE.Vector3(x, 20, z), new THREE.Vector3(0, -1, 0));

    expect(register).toHaveBeenCalledWith('tv-in', 'ТВ-ИН · Ленина, 124/1', building);
    expect(bounds(building).min.z).toBeGreaterThan(bounds(existing).max.z);
    expect(bounds(building).max.z).toBeLessThan(bounds(house).min.z);
    expect(bounds(west).max.x).toBeLessThan(bounds(lyceum).min.x);
    expect(bounds(north).min.x).toBeGreaterThan(bounds(building).max.x);
    expect(bounds(south).max.x).toBeLessThan(bounds(building).min.x);
    expect(new THREE.Vector3(0, 0, -1).transformDirection(entrance.matrixWorld).x).toBeCloseTo(1);

    for (const [x, z, surface] of [
      [178, 48.99, existing], [178, 49.01, north], [178, 253.99, north], [178, 254.01, avenue],
      [66, 48.99, existing], [66, 49.01, south], [66, 253.99, south], [66, 254.01, avenue],
      [94, 41.01, existing], [94, 40.99, west], [174.74, 101, parking], [174.76, 101, north]
    ] as const) {
      expect(fromAbove(x, z).intersectObject(surface, true).length).toBeGreaterThan(0);
    }
    const gateHits = fromAbove(166, 101).intersectObject(building.getObjectByName('tv-in-fence')!, true);
    expect(gateHits.length).toBeGreaterThan(0);
    expect(gateHits.every(hit => hit.point.y > 2.2)).toBe(true);
  });
});
