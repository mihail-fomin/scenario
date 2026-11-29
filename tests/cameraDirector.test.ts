import { afterEach, describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { CameraDirector } from '../src/js/systems/CameraDirector';
import { StageManager } from '../src/js/systems/StageManager';
import { LOCATIONS } from '../src/js/data/stages';
import { CameraController } from '../src/js/systems/CameraController';
import type { CameraShot } from '../src/js/systems/CameraController';
import type { CharacterInterface } from '../src/types/index';

function fakeCharacter(x: number, z: number): CharacterInterface {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  return {
    group,
    walkTo: () => undefined,
    teleportTo: (x: number, z: number) => group.position.set(x, 0, z),
    isMoving: () => false,
    faceTowards: () => undefined,
    lookAtCharacter: () => undefined,
    getHeadPosition: (out: THREE.Vector3) => out.set(group.position.x, 1.8, group.position.z),
    getFacingAngle: () => 0
  } as unknown as CharacterInterface;
}

function setup() {
  const chars = [fakeCharacter(0, -2), fakeCharacter(-2, -1), fakeCharacter(2, -1)];
  const stage = new StageManager(chars);
  void stage.goTo(LOCATIONS.yard, true);
  let shot: CameraShot | null = null;
  const controller = { setShot: (s: CameraShot | null) => { shot = s; } } as unknown as CameraController;
  const director = new CameraDirector(controller, chars, stage);
  return { chars, director, getShot: (): CameraShot => shot as CameraShot };
}

afterEach(() => vi.unstubAllGlobals());

describe('CameraDirector', () => {
  it.each(Object.values(LOCATIONS))('$label помещает персонажей и предмет в кадр прибытия', async location => {
    vi.stubGlobal('document', new EventTarget());
    const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.3, 400);
    const controller = new CameraController(camera);
    const chars = [fakeCharacter(0, 0), fakeCharacter(0, 0), fakeCharacter(0, 0)];
    const stage = new StageManager(chars);
    const director = new CameraDirector(controller, chars, stage);
    await stage.goTo(location, true);

    const view = location.arrivalView;
    if (!view) throw new Error(`Отсутствует ракурс для ${location.id}`);
    const subject = new THREE.Vector3(...view.subject);
    const points = [subject, ...chars.flatMap(character => [
      character.group.position,
      character.getHeadPosition(new THREE.Vector3())
    ])];

    for (const aspect of [16 / 9, 390 / 844]) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      director.establish();
      director.update(0.016);
      controller.update(16);
      camera.updateMatrixWorld();
      expect(camera.position.distanceTo(new THREE.Vector3(...view.camera))).toBeLessThan(0.001);

      for (const point of points) {
        const projected = point.clone().project(camera);
        expect(Math.abs(projected.x)).toBeLessThan(0.95);
        expect(Math.abs(projected.y)).toBeLessThan(0.95);
        expect(Math.abs(projected.z)).toBeLessThan(1);
      }
    }
    controller.dispose();
  });

  it('удерживает ракурс до первой реплики, даже если её запуск задержался', () => {
    vi.stubGlobal('document', new EventTarget());
    const camera = new THREE.PerspectiveCamera(70, 16 / 9);
    const controller = new CameraController(camera);
    const chars = [fakeCharacter(0, 0)];
    const stage = new StageManager(chars);
    const director = new CameraDirector(controller, chars, stage);
    void stage.goTo(LOCATIONS.salon, true);
    director.establish();
    director.update(0.016);
    controller.update(16);
    const arrivalPosition = camera.position.clone();
    director.update(4);
    controller.update(16);
    expect(camera.position.distanceTo(arrivalPosition)).toBeLessThan(0.001);

    director.onLine(chars[0], 'Вот и пришли!', 'neutral');
    for (let i = 0; i < 80; i++) {
      director.update(0.016);
      controller.update(16);
    }
    expect(camera.position.distanceTo(arrivalPosition)).toBeGreaterThan(1);
    controller.dispose();
  });

  it('в паузе камера облетает центр сцены', () => {
    const { director, getShot } = setup();
    director.update(0.016);
    expect(getShot().orbitSpeed).toBeGreaterThan(0);
    expect(getShot().radius).toBeGreaterThan(8);
  });

  it('на короткой реплике — крупный план говорящего', () => {
    const { chars, director, getShot } = setup();
    director.onLine(chars[1], 'Да!', 'neutral');
    director.update(0.016);

    const shot = getShot();
    expect(shot.radius).toBeLessThan(5);
    expect(shot.target.x).toBeCloseTo(chars[1].group.position.x);
  });

  it('длинная реплика не снимается общим планом', () => {
    const { chars, director, getShot } = setup();
    const long = 'очень длинная реплика '.repeat(12);
    for (let i = 0; i < 6; i++) {
      director.onLine(chars[0], long, 'neutral');
      director.update(0.016);
      expect(getShot().radius).toBeLessThan(10);
    }
  });

  it('через паузу после реплики возвращается к облёту', () => {
    const { chars, director, getShot } = setup();
    director.onLine(chars[0], 'Привет, как дела у всех вас?', 'neutral');
    director.update(0.016);
    director.onLineEnd();
    for (let i = 0; i < 120; i++) director.update(0.016); // ~1.9 с
    expect(getShot().radius).toBeGreaterThan(8);
  });
});
