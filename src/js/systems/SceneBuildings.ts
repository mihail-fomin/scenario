import * as THREE from 'three';
import { Window } from '../classes/Window.js';
import { TV_IN_SITE } from '../data/yard.js';
import { mountAirConditioners } from '../utils/airConditioners.js';
import type { AirConditionerSpot } from '../utils/airConditioners.js';
import { buildBrezhnevka } from './Brezhnevka.js';
import type { BrezhnevkaOptions } from './Brezhnevka.js';
import { buildGroceryStore } from './GroceryStore.js';
import { buildKhrushchevHouse } from './KhrushchevHouse.js';
import { buildSchool } from './School.js';
import { buildTvIn } from './TvIn.js';
import {
  stuccoTexture, fenceConcreteTexture, panelWallTexture, roofTexture, applyBoxWorldUV
} from '../utils/textures.js';

export type RegisterBuilding = (id: string, label: string, group: THREE.Group) => void;

/**
 * Застройка: школа, детский сад, магазин, панельные дома и дворовые сооружения.
 * Вынесено из SceneManager. Если передан register, объекты регистрируются в режиме отладки ассетов.
 */
export class SceneBuildings {
  constructor(private scene: THREE.Scene, private register?: RegisterBuilding, private airConditioner?: THREE.Mesh) {}

  /** Режим отладки ассетов включён, если передан колбэк регистрации */
  private get assetDebugMode(): boolean {
    return this.register !== undefined;
  }

  private registerDebugAsset(id: string, label: string, group: THREE.Group): void {
    this.register?.(id, label, group);
  }

  /** Расставляет всю застройку района */
  public buildAll(): void {
    const kindergartenFence = this.buildConcreteFence('fence', new THREE.Box2(
      new THREE.Vector2(-36, -78), new THREE.Vector2(36, -6)
    ), true);
    this.scene.add(kindergartenFence);
    this.registerDebugAsset(kindergartenFence.name, 'Забор', kindergartenFence);
    this.createKindergarten();

    // Продуктовый магазин
    const groceryStore = buildGroceryStore(this.airConditioner);
    groceryStore.name = 'grocery-store';
    groceryStore.position.set(30, 0, 69);
    this.scene.add(groceryStore);
    this.registerDebugAsset(groceryStore.name, 'Продуктовый магазин', groceryStore);

    // Панельные дома: этажи, подъезды, позиция, поворот
    this.createPanelHouse(9, 5, { x: -55, z: -30 }, -Math.PI / 2, { id: 'house-9-5-nw', label: 'Дом 9×5 (сев-зап)' });
    this.createPanelHouse(5, 5, { x: 60, z: -20 }, -Math.PI / 2, { id: 'lenina-124/2', label: 'Ленина-124/2' });
    this.createPanelHouse(9, 3, { x: -50, z: 60 }, Math.PI, { id: 'house-9-3-sw', label: 'Дом 9×3 (юг-зап)' });
    this.createPanelHouse(9, 6, { x: -77, z: 132 }, Math.PI / 2, { id: 'house-9-6-s', label: 'Дом 9×6 (юг)' });
    this.createPanelHouse(5, 6, { x: 40, z: 140 }, -Math.PI / 2, { id: 'house-5-6-s', label: 'Дом 5×6 (юг)' });
    this.createPanelHouse(9, 4, { x: 0, z: 240 }, Math.PI, { id: 'lenina-128', label: 'Ленина 128', brezhnevka: { storefronts: true } });
    this.createPanelHouse(9, 4, { x: 120, z: 220 }, Math.PI, { id: 'lenina-124', label: 'Ленина 124', brezhnevka: { storefronts: true } });
    this.createPanelHouse(9, 4, { x: 230, z: 240 }, Math.PI, { id: 'lenina-122', label: 'Ленина 122', brezhnevka: { storefronts: true } });
    this.createPanelHouse(16, 1, { x: -80, z: 30 }, Math.PI, { id: 'zavenyagina-4', label: 'Завенягина 4' });
    this.createSchool();

    const tvIn = buildTvIn(this.airConditioner);
    tvIn.name = 'tv-in';
    tvIn.position.set(TV_IN_SITE.x, 0, TV_IN_SITE.z);
    tvIn.rotation.y = -Math.PI / 2;
    tvIn.userData.interactive = { id: tvIn.name, label: 'ТВ-ИН · Ленина, 124/1' };
    this.scene.add(tvIn);
    this.registerDebugAsset(tvIn.name, tvIn.userData.interactive.label, tvIn);

    this.createVerandas();
    this.createPipes();
    this.createSideTrees();
  }

  private createSchool(): void {
    const school = buildSchool();
    school.name = 'academic-lyceum';
    school.position.set(128, 0, -44);
    school.rotation.y = -Math.PI / 2;
    // Local X = 81 puts the eastern fence at world Z = 37, before the sidewalk starts at Z = 38.
    school.add(this.buildConcreteFence('school-fence', new THREE.Box2(
      new THREE.Vector2(-61, -94), new THREE.Vector2(81, 26)
    )));
    this.scene.add(school);
    this.registerDebugAsset(school.name, 'Академический лицей', school);
  }

  private buildConcreteFence(name: string, { min, max }: THREE.Box2, keepKindergartenSpacing = false): THREE.Group {
    const fence = new THREE.Group();
    fence.name = name;
    const panelWidth = 1.5;
    const corners = [min, new THREE.Vector2(max.x, min.y), max, new THREE.Vector2(min.x, max.y)];
    const rotations = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const sides = corners.map((start, index) => {
      const end = corners[(index + 1) % corners.length];
      const length = start.distanceTo(end);
      return { start, end, length, rotation: rotations[index], count: Math.ceil(length / panelWidth) };
    });
    const count = sides.reduce((total, side) => total + side.count, 0);
    const concrete = new THREE.MeshLambertMaterial({ map: fenceConcreteTexture() });
    const trim = new THREE.MeshLambertMaterial({ color: 0xc0c0c0 });
    const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.242, 0.2), concrete, count);
    const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.3, 0.3), trim, count);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 1.518, 0.3), trim, count);
    panels.name = 'fence-panels';
    panels.receiveShadow = true;

    const center = new THREE.Vector2();
    const placement = new THREE.Object3D();
    let index = 0;
    for (const side of sides) {
      const width = keepKindergartenSpacing ? panelWidth : side.length / side.count;
      for (let i = 0; i < side.count; i++) {
        const t = keepKindergartenSpacing ? i / Math.max(1, side.count - 1) : (i + 0.5) / side.count;
        center.lerpVectors(side.start, side.end, t);
        placement.rotation.y = side.rotation;
        placement.scale.set(width, 1, 1);
        placement.position.set(center.x, 0.621, center.y);
        placement.updateMatrix();
        panels.setMatrixAt(index, placement.matrix);

        placement.position.y = 1.3455;
        placement.updateMatrix();
        beams.setMatrixAt(index, placement.matrix);

        placement.rotation.y = 0;
        placement.scale.x = 1;
        placement.position.y = 0.759;
        placement.updateMatrix();
        posts.setMatrixAt(index, placement.matrix);
        index++;
      }
    }
    for (const batch of [panels, beams, posts]) {
      batch.instanceMatrix.needsUpdate = true;
      batch.castShadow = true;
      fence.add(batch);
    }
    return fence;
  }

  private createKindergarten(): void {
    const kindergartenGroup = new THREE.Group();
    kindergartenGroup.name = 'kindergarten';
    
    // Основное здание (первый этаж)
    const groundFloorGeometry = applyBoxWorldUV(new THREE.BoxGeometry(36, 5, 10), 4, 4);
    const groundFloorMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, map: stuccoTexture() }); // Почти белый с легким розовым оттенком
    const groundFloor = new THREE.Mesh(groundFloorGeometry, groundFloorMaterial);
    groundFloor.position.set(0, 2.5, -42);
    groundFloor.castShadow = true;
    groundFloor.receiveShadow = true;
    kindergartenGroup.add(groundFloor);

    // Второй этаж
    const secondFloorGeometry = applyBoxWorldUV(new THREE.BoxGeometry(36, 5, 10), 4, 4);
    const secondFloorMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, map: stuccoTexture() }); // Почти белый с легким розовым оттенком
    const secondFloor = new THREE.Mesh(secondFloorGeometry, secondFloorMaterial);
    secondFloor.position.set(0, 7.5, -42);
    secondFloor.castShadow = true;
    secondFloor.receiveShadow = true;
    kindergartenGroup.add(secondFloor);

    // Окна первого этажа (передняя сторона)
    for (let i = 0; i < 6; i++) {
      const windowGeometry = new THREE.BoxGeometry(3, 2, 0.5);
      const windowMaterial = Window.getGlassMaterial(Math.random() < 0.5);
      const window = new THREE.Mesh(windowGeometry, windowMaterial);
      window.position.set(i * 6.5 - 16.25, 2, -36.5);
      kindergartenGroup.add(window);
    }

    // Окна второго этажа (передняя сторона)
    for (let i = 0; i < 6; i++) {
      const windowGeometry = new THREE.BoxGeometry(3, 2, 0.5);
      const windowMaterial = Window.getGlassMaterial(Math.random() < 0.5);
      const window = new THREE.Mesh(windowGeometry, windowMaterial);
      window.position.set(i * 6.5 - 16.25, 6, -36.5);
      kindergartenGroup.add(window);
    }

    // Дверь
    const doorGeometry = new THREE.BoxGeometry(1.5, 3, 0.1);
    const doorMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
    const door = new THREE.Mesh(doorGeometry, doorMaterial);
    door.position.set(-12, 1.5, -37.9);
    kindergartenGroup.add(door);

    this.scene.add(kindergartenGroup);
    if (this.assetDebugMode) {
      this.registerDebugAsset('kindergarten', 'Детский сад', kindergartenGroup);
    }
  }

  private createFloorWindows(
    houseGroup: THREE.Group, 
    floorY: number, 
    entrances: number, 
    entranceWidth: number, 
    houseDepth: number, 
    panesPerWindow: number = 2
  ): void {
    // Окна на передней стороне
    for (let entrance = 0; entrance < entrances; entrance++) {
      const entranceX = (entrance - (entrances - 1) / 2) * entranceWidth;

      // По 2 окна на подъезд (симметрично по бокам от центра подъезда)
      for (let windowIndex = 0; windowIndex < 2; windowIndex++) {
        const windowOffsetX = (windowIndex === 0 ? -2.5 : 2.5);
        const window = new Window(panesPerWindow);
        window.setPosition(
          entranceX + windowOffsetX, 
          floorY, 
          -houseDepth / 2
        );
        houseGroup.add(window.getGroup());
      }
    }

    // Окна на задней стороне
    for (let entrance = 0; entrance < entrances; entrance++) {
      const entranceX = (entrance - (entrances - 1) / 2) * entranceWidth;

      // По 2 окна на подъезд (симметрично по бокам от центра подъезда)
      for (let windowIndex = 0; windowIndex < 2; windowIndex++) {
        const windowOffsetX = (windowIndex === 0 ? -2.5 : 2.5);
        const window = new Window(panesPerWindow);

        window.setPosition(
          entranceX + windowOffsetX,
          floorY,
          houseDepth / 2
        );

        houseGroup.add(window.getGroup());
      }
    }
  }

  private createPanelHouse(
    floors: number,
    entrances: number,
    position: { x: number, z: number } = { x: 0, z: 0 },
    rotation: number = 0,
    debugMeta?: { id: string; label: string; brezhnevka?: BrezhnevkaOptions }
  ): void {
    let houseGroup: THREE.Group;
    if (floors === 9) houseGroup = buildBrezhnevka(entrances, { ...debugMeta?.brezhnevka, airConditioner: this.airConditioner });
    else if (floors === 5) houseGroup = buildKhrushchevHouse(entrances, debugMeta?.id === 'lenina-124/2', this.airConditioner);
    else houseGroup = this.buildPanelHouse(floors, entrances);
    if (debugMeta) houseGroup.name = debugMeta.id;
    houseGroup.rotation.y = rotation;
    houseGroup.position.set(position.x, 0, position.z);
    this.scene.add(houseGroup);
    if (debugMeta) this.registerDebugAsset(debugMeta.id, debugMeta.label, houseGroup);
  }

  private buildPanelHouse(floors: number, entrances: number): THREE.Group {
    const houseGroup = new THREE.Group();

    // Параметры дома
    const floorHeight = 3; // Высота одного этажа
    const entranceWidth = 22; // Ширина одного подъезда
    const houseDepth = 12; // Глубина дома
    const totalHeight = floors * floorHeight;
    const totalWidth = entrances * entranceWidth;
    
    // Основная структура дома - панельные блоки
    const panelMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, map: panelWallTexture() }); // Панели со швами
    const acSpots: AirConditionerSpot[] = [];
    
    // Создаем этажи (относительно центра группы)
    for (let floor = 0; floor < floors; floor++) {
      const floorY = floor * floorHeight + floorHeight / 2;
      
      // Основной блок этажа
      const floorGeometry = applyBoxWorldUV(new THREE.BoxGeometry(totalWidth, floorHeight, houseDepth), 6, 3);
      const floorMesh = new THREE.Mesh(floorGeometry, panelMaterial);
      floorMesh.position.set(0, floorY, 0); // Центр группы
      floorMesh.castShadow = true;
      floorMesh.receiveShadow = true;
      houseGroup.add(floorMesh);
      
      // Окна на каждом этаже для каждого подъезда (передняя и задняя стороны)
      this.createFloorWindows(houseGroup, floorY, entrances, entranceWidth, houseDepth, 2);
      if (this.airConditioner && floor > 0) {
        for (let entrance = 0; entrance < entrances; entrance++) {
          const x = (entrance - (entrances - 1) / 2) * entranceWidth;
          for (const side of [-1, 1]) {
            for (const offset of [-4.1, 4.1]) {
              acSpots.push([x + offset, floorY - 0.25, side * houseDepth / 2, side < 0 ? Math.PI : 0]);
            }
          }
        }
      }
    }
    if (this.airConditioner) mountAirConditioners(houseGroup, this.airConditioner, acSpots, 3, 5);
    
    // Подъезды с дверями и углублениями (только на первом этаже)
    for (let entrance = 0; entrance < entrances; entrance++) {
      const entranceX = (entrance - (entrances - 1) / 2) * entranceWidth;
      
      // Дверь подъезда
      const doorGeometry = new THREE.BoxGeometry(1.2, 2.2, 0.2);
      const doorMaterial = new THREE.MeshLambertMaterial({ color: 0x4a2c1a }); // Темно-коричневая дверь
      const door = new THREE.Mesh(doorGeometry, doorMaterial);
      door.position.set(entranceX, 1.1, -houseDepth / 2 );
      door.castShadow = true;
      houseGroup.add(door);
      
      // Козырек над подъездом
      const canopyGeometry = new THREE.BoxGeometry(2, 0.3, 1.5);
      const canopyMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
      const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
      canopy.position.set(entranceX, floorHeight + 0.15, -houseDepth / 2 + 0.75);
      canopy.castShadow = true;
      houseGroup.add(canopy);
    }
    
    // Балконы на каждом этаже (кроме первого) - передняя сторона
    for (let floor = 1; floor < floors; floor++) {
      const floorY = floor * floorHeight;
      
      for (let entrance = 0; entrance < entrances; entrance++) {
        const entranceX = (entrance - (entrances - 1) / 2) * entranceWidth;
        
        // Платформа балкона
        const balconyPlatformGeometry = new THREE.BoxGeometry(1.8, 0.2, 1.2);
        const balconyPlatformMaterial = new THREE.MeshLambertMaterial({ color: 0xC0C0C0 });
        const balconyPlatform = new THREE.Mesh(balconyPlatformGeometry, balconyPlatformMaterial);
        balconyPlatform.position.set(entranceX, floorY, -houseDepth / 2 - 0.6);
        balconyPlatform.castShadow = true;
        balconyPlatform.receiveShadow = true;
        houseGroup.add(balconyPlatform);
        
        // Ограждение балкона
        const railingGeometry = new THREE.BoxGeometry(1.8, 0.8, 0.1);
        const railingMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });
        const railing = new THREE.Mesh(railingGeometry, railingMaterial);
        railing.position.set(entranceX, floorY + 0.5, -houseDepth / 2 - 1.15);
        railing.castShadow = true;
        houseGroup.add(railing);
      }
    }
    
    // Балконы на каждом этаже (кроме первого) - задняя сторона
    for (let floor = 1; floor < floors; floor++) {
      const floorY = floor * floorHeight;
      
      for (let entrance = 0; entrance < entrances; entrance++) {
        const entranceX = (entrance - (entrances - 1) / 2) * entranceWidth;
        
        // Платформа балкона
        const balconyPlatformGeometry = new THREE.BoxGeometry(1.8, 0.2, 1.2);
        const balconyPlatformMaterial = new THREE.MeshLambertMaterial({ color: 0xC0C0C0 });
        const balconyPlatform = new THREE.Mesh(balconyPlatformGeometry, balconyPlatformMaterial);
        balconyPlatform.position.set(entranceX, floorY, houseDepth / 2 + 0.6);
        balconyPlatform.castShadow = true;
        balconyPlatform.receiveShadow = true;
        houseGroup.add(balconyPlatform);
        
        // Ограждение балкона
        const railingGeometry = new THREE.BoxGeometry(1.8, 0.8, 0.1);
        const railingMaterial = new THREE.MeshLambertMaterial({ color: 0x808080 });
        const railing = new THREE.Mesh(railingGeometry, railingMaterial);
        railing.position.set(entranceX, floorY + 0.5, houseDepth / 2 + 1.15);
        railing.castShadow = true;
        houseGroup.add(railing);
      }
    }
    
    // Крыша
    const roofGeometry = applyBoxWorldUV(new THREE.BoxGeometry(totalWidth + 1, 0.5, houseDepth + 1), 4, 4);
    const roofMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, map: roofTexture() });
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, totalHeight + 0.25, 0); // Центр группы
    roof.castShadow = true;
    roof.receiveShadow = true;
    houseGroup.add(roof);
    
    return houseGroup;
  }

  private createSingleVeranda(x: number, z: number): THREE.Group {
    const verandaGroup = new THREE.Group();
    
    // Крыша веранды - увеличена высота позиции
    const roofGeometry = new THREE.BoxGeometry(8.5, 0.3, 6.5);
    const roofMaterial = new THREE.MeshLambertMaterial({ color: 0x654321 }); // Темно-коричневая крыша
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(x, 3.2, z);
    roof.castShadow = true;
    verandaGroup.add(roof);
    
    // Опорные столбы веранды - увеличена высота с 2.2 до 2.8
    for (let i = 0; i < 4; i++) {
      const postGeometry = new THREE.CylinderGeometry(0.15, 0.15, 2.8);
      const postMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
      const post = new THREE.Mesh(postGeometry, postMaterial);
      const postX = (i % 2) * 7 + (x - 3.5);
      const postZ = Math.floor(i / 2) * 5.5 + (z - 2.75);
      post.position.set(postX, 1.4, postZ);
      post.castShadow = true;
      verandaGroup.add(post);
    }
    
    // Бетонные стены веранды (3 стены) - увеличена высота с 2 до 2.5
    const wallMaterial = new THREE.MeshLambertMaterial({ color: 0xD3D3D3 }); // Светло-серый бетон
    
    // Задняя стена
    const backWallGeometry = new THREE.BoxGeometry(8, 2.5, 0.2);
    const backWall = new THREE.Mesh(backWallGeometry, wallMaterial);
    backWall.position.set(x, 1.25, z + 3);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    verandaGroup.add(backWall);
    
    // Левая стена
    const leftWallGeometry = new THREE.BoxGeometry(0.2, 2.5, 6);
    const leftWall = new THREE.Mesh(leftWallGeometry, wallMaterial);
    leftWall.position.set(x - 4, 1.25, z);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    verandaGroup.add(leftWall);
    
    // Правая стена
    const rightWallGeometry = new THREE.BoxGeometry(0.2, 2.5, 6);
    const rightWall = new THREE.Mesh(rightWallGeometry, wallMaterial);
    rightWall.position.set(x + 4, 1.25, z);
    rightWall.castShadow = true;
    rightWall.receiveShadow = true;
    verandaGroup.add(rightWall);
    
    return verandaGroup;
  }

  private createVerandas(): void {
    // Первая веранда (ближе к забору)
    const veranda1 = this.createSingleVeranda(-7, -15);
    this.scene.add(veranda1);
    
    // Вторая веранда (ближе к детскому саду)
    const veranda2 = this.createSingleVeranda(10, -15);
    this.scene.add(veranda2);
  }

  private createSinglePipe(x: number, z: number): THREE.Mesh {
    const pipeGeometry = new THREE.CylinderGeometry(0.3, 0.3, 8, 16);
    const pipeMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513 }); // Коричневый цвет
    const pipe = new THREE.Mesh(pipeGeometry, pipeMaterial);
    pipe.position.set(x, 0.3, z); // На полу (y = 0.3 - радиус трубы)
    pipe.rotation.z = Math.PI / 2; // Горизонтально
    pipe.castShadow = true;
    pipe.receiveShadow = true;
    return pipe;
  }

  private createPipes(): void {
    const pipe1 = this.createSinglePipe(0, -5);
    this.scene.add(pipe1);
    
    const pipe2 = this.createSinglePipe(0, -5.5);
    this.scene.add(pipe2);
  }

  private createSideTrees(): void {
    // Создаем деревья вдоль забора с обеих сторон
    const treePositions = [];
    
    // Левая сторона забора (отрицательные X координаты)
    for (let i = 0; i < 8; i++) {
      const x = -35 + (i * 4.5); // Распределяем деревья вдоль левой стороны с большим интервалом
      const z = -8 + (Math.random() - 0.5) * 2; // Небольшое случайное смещение по Z
      treePositions.push({ x, z, side: 'left' });
    }
    
    // Правая сторона забора (положительные X координаты)
    for (let i = 0; i < 8; i++) {
      const x = 35 - (i * 4.5); // Распределяем деревья вдоль правой стороны с большим интервалом
      const z = -8 + (Math.random() - 0.5) * 2; // Небольшое случайное смещение по Z
      treePositions.push({ x, z, side: 'right' });
    }
    
    // Создаем деревья в каждой позиции
    treePositions.forEach((pos) => {
      const treeGroup = new THREE.Group();
      
      // Случайные размеры для разнообразия
      const trunkHeight = 3 + Math.random() * 2; // Высота ствола от 3 до 5
      const trunkRadius = 0.2 + Math.random() * 0.2; // Радиус ствола от 0.2 до 0.4
      const crownRadius = 1.5 + Math.random() * 1; // Радиус кроны от 1.5 до 2.5
      
      // Ствол
      const trunkGeometry = new THREE.CylinderGeometry(trunkRadius, trunkRadius * 1.2, trunkHeight, 8);
      const trunkMaterial = new THREE.MeshLambertMaterial({ 
        color: new THREE.Color().setHSL(0.1, 0.6, 0.3 + Math.random() * 0.2) // Разные оттенки коричневого
      });
      const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
      trunk.position.y = trunkHeight / 2;
      trunk.castShadow = true;
      treeGroup.add(trunk);
      
      // Крона
      const crownGeometry = new THREE.SphereGeometry(crownRadius, 8, 6);
      const crownMaterial = new THREE.MeshLambertMaterial({ 
        color: new THREE.Color().setHSL(0.3, 0.7, 0.3 + Math.random() * 0.3) // Разные оттенки зеленого
      });
      const crown = new THREE.Mesh(crownGeometry, crownMaterial);
      crown.position.y = trunkHeight + crownRadius * 0.7;
      crown.castShadow = true;
      treeGroup.add(crown);
      
      // Небольшое случайное вращение для естественности
      treeGroup.rotation.y = Math.random() * 0.2 - 0.1;
      
      // Размещаем дерево
      treeGroup.position.set(pos.x, 0, pos.z);
      this.scene.add(treeGroup);
    });
  }
}
