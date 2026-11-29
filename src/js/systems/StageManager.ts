import * as THREE from 'three';
import { CharacterInterface } from '@/types/index';
import { StageLocation, LOCATIONS, SLOT_OFFSETS } from '../data/stages.js';
import { GARAGE_ROW } from '../data/yard.js';

const garageClearance = GARAGE_ROW.roofOverhang + 0.6;
const garageBounds = new THREE.Box3(
  new THREE.Vector3(GARAGE_ROW.startX - garageClearance, -1, GARAGE_ROW.z - GARAGE_ROW.depth / 2 - garageClearance),
  new THREE.Vector3(
    GARAGE_ROW.startX + GARAGE_ROW.bayWidth * GARAGE_ROW.colors.length + garageClearance,
    1,
    GARAGE_ROW.z + GARAGE_ROW.depth / 2 + garageClearance
  )
);
const garageCorners = [garageBounds.min.x - 0.1, garageBounds.max.x + 0.1].flatMap(x =>
  [garageBounds.min.z - 0.1, garageBounds.max.z + 0.1].map(z => new THREE.Vector3(x, 0, z))
);

function clearsGarages(from: THREE.Vector3, to: THREE.Vector3): boolean {
  const direction = to.clone().sub(from);
  const length = direction.length();
  if (length === 0) return true;
  const ray = new THREE.Ray(from, direction.multiplyScalar(1 / length));
  const hit = ray.intersectBox(garageBounds, new THREE.Vector3());
  return hit === null || from.distanceToSquared(hit) > length * length;
}

function routeAroundGarages(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  if (clearsGarages(from, to)) return [to];

  // A detour around this rectangular obstacle needs at most two corners.
  let shortest = Infinity;
  let route = [to];
  for (const first of garageCorners.filter(point => clearsGarages(from, point))) {
    for (const last of garageCorners) {
      if (!clearsGarages(first, last) || !clearsGarages(last, to)) continue;
      const distance = from.distanceTo(first) + first.distanceTo(last) + last.distanceTo(to);
      if (distance < shortest) {
        shortest = distance;
        route = first === last ? [first, to] : [first, last, to];
      }
    }
  }
  return route;
}

function characterRoute(from: THREE.Vector3, to: THREE.Vector3, waypoints: THREE.Vector3[], slot: number): THREE.Vector3[] {
  // Keep the group on the same side of the garages, with room between characters at each corner.
  const spacing = 0.65 * (slot % SLOT_OFFSETS.length);
  const route = waypoints.map(point => new THREE.Vector3(
    point.x + (point.x < garageBounds.min.x ? -spacing : spacing),
    0,
    point.z + (point.z < garageBounds.min.z ? -spacing : spacing)
  ));
  route.push(to);
  if (route.every((point, i) => clearsGarages(i === 0 ? from : route[i - 1], point))) return route;
  return routeAroundGarages(from, to);
}

/**
 * Расставляет персонажей по месту действия и водит их между местами.
 */
export class StageManager {
  private current: StageLocation = LOCATIONS.yard;
  private readonly center = new THREE.Vector3(0, 0, 0);
  private readonly dir = new THREE.Vector2(0, 1);
  private walking = false;
  private arrived = true;
  private waiters: Array<() => void> = [];
  private readonly routes = new Map<CharacterInterface, { remaining: THREE.Vector3[]; speed: number }>();

  constructor(private characters: CharacterInterface[]) {}

  public getLocation(): StageLocation {
    return this.current;
  }

  public getCenter(): THREE.Vector3 {
    return this.center;
  }

  /** Единичный вектор «вперёд» (в сторону интересного объекта) в плоскости XZ */
  public getDirection(): THREE.Vector2 {
    return this.dir;
  }

  public isWalking(): boolean {
    return this.walking;
  }

  public isAt(location: StageLocation): boolean {
    return this.arrived && this.current.id === location.id;
  }

  public cancelWalk(): void {
    if (!this.walking) return;
    for (const character of this.characters) {
      const { x, z } = character.group.position;
      character.teleportTo(x, z);
    }
    this.getGroupCentroid(this.center);
    this.finishWalk();
  }

  public getLookAt(): THREE.Vector3 {
    return new THREE.Vector3(this.current.lookAt[0], 0, this.current.lookAt[1]);
  }

  private slot(i: number): THREE.Vector3 {
    const [side, fwd] = SLOT_OFFSETS[i % SLOT_OFFSETS.length];
    // «вбок» = (dir.y, -dir.x): при dir = (0, 1) даёт (1, 0)
    const px = this.center.x + this.dir.x * fwd + this.dir.y * side;
    const pz = this.center.z + this.dir.y * fwd - this.dir.x * side;
    return new THREE.Vector3(px, 0, pz);
  }

  /**
   * Отправляет персонажей на место. Промис выполняется, когда все дошли.
   * instant — без прогулки (например, при старте).
   */
  public goTo(location: StageLocation, instant = false): Promise<void> {
    this.cancelWalk();
    this.current = location;
    this.center.set(location.center[0], 0, location.center[1]);
    this.dir.set(location.lookAt[0] - location.center[0], location.lookAt[1] - location.center[1]).normalize();
    const groupWaypoints = instant ? [] : routeAroundGarages(
      this.getGroupCentroid(new THREE.Vector3()).setY(0), this.center
    ).slice(0, -1);

    this.characters.forEach((c, i) => {
      const p = this.slot(i);
      if (instant) {
        c.teleportTo(p.x, p.z);
      } else {
        const from = c.group.position.clone().setY(0);
        const [first, ...remaining] = characterRoute(from, p, groupWaypoints, i);
        let distance = from.distanceTo(first);
        let previous = first;
        for (const point of remaining) {
          distance += previous.distanceTo(point);
          previous = point;
        }
        const speed = THREE.MathUtils.clamp(distance / 6, 3.2, 10);
        this.routes.set(c, { remaining, speed });
        c.walkTo(first.x, first.z, speed);
      }
      c.faceTowards(this.center.x, this.center.z);
      c.lookAtCharacter(null);
    });

    // Все ли уже на месте?
    this.walking = !instant && this.characters.some(c => c.isMoving());
    this.arrived = !this.walking;
    if (!this.walking) {
      this.finishWalk();
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
  }

  public update(): void {
    if (!this.walking) return;
    for (const [character, route] of this.routes) {
      if (character.isMoving()) continue;
      const next = route.remaining.shift();
      if (next) character.walkTo(next.x, next.z, route.speed);
    }
    if (this.characters.every(c => !c.isMoving())) {
      this.arrived = true;
      this.finishWalk();
    }
  }

  private finishWalk(): void {
    this.walking = false;
    this.routes.clear();
    const list = this.waiters;
    this.waiters = [];
    list.forEach(resolve => resolve());
  }

  /** Центр группы персонажей (для кадра «следуем за ними») */
  public getGroupCentroid(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0);
    this.characters.forEach(c => out.add(c.group.position));
    return out.multiplyScalar(1 / Math.max(1, this.characters.length));
  }
}
