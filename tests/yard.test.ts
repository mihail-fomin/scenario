import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ALL_DIALOGUE_SETS } from '../src/js/data';
import { FOOTBALL_SPOT, STORY_SPOTS } from '../src/js/data/yard';
import { DialoguePlayback } from '../src/js/systems/DialoguePlayback';
import { BALL_START, FOOTBALL_ATTEMPTS, FootballRound, GOAL_X, SCORING_HALF_WIDTH, isGoal } from '../src/js/systems/FootballRound';
import { findInteraction } from '../src/js/systems/SceneInteraction';
import { SceneBuildings } from '../src/js/systems/SceneBuildings';
import { SceneDecor } from '../src/js/systems/SceneDecor';
import { createYardProps } from '../src/js/systems/YardProps';
import type { TTSInterface } from '../src/types/index';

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
    vi.spyOn(Math, 'random').mockReturnValue(0.4);
    const scene = new THREE.Scene();
    new SceneBuildings(scene).buildAll();
    new SceneDecor(scene);
    const draw = () => undefined;
    const context = { fillRect: draw, strokeRect: draw, fillText: draw, translate: draw, rotate: draw, save: draw, clearRect: draw, restore: draw };
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
    createYardProps(scene);
    scene.updateMatrixWorld(true);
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
});
