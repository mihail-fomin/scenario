import * as THREE from 'three';

export interface Interactive {
  label: string;
  id?: string;
  kind?: 'story' | 'football' | 'reaction';
  onClick?: () => void;
}

export function findInteraction(hits: THREE.Intersection[]): { info: Interactive; object: THREE.Object3D } | undefined {
  for (const hit of hits) {
    const mesh = hit.object as THREE.Mesh;
    if (mesh.isMesh) {
      const material = Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material;
      if (!material?.visible || (material.transparent && material.opacity < 0.75)) continue;
    }

    let candidate: { info: Interactive; object: THREE.Object3D } | undefined;
    let visible = true;
    for (let object: THREE.Object3D | null = hit.object; object; object = object.parent) {
      if (!object.visible || object.userData.ignorePicking) {
        visible = false;
        break;
      }
      const info = object.userData.interactive as Interactive | undefined;
      if (info && !candidate) candidate = { info, object };
    }
    if (!visible) continue;
    if (candidate) return candidate;
    if (mesh.isMesh) return undefined;
  }
}

/**
 * Клик по объектам сцены: показывает подпись и запускает реакцию (userData.interactive.onClick).
 * Перетаскивание камеры кликом не считается.
 */
export class SceneInteraction {
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private press: { id: number; x: number; y: number; time: number } | null = null;
  private activate?: (info: Interactive, object: THREE.Object3D) => boolean;
  private toast: HTMLDivElement;
  private toastTimer = 0;

  private onDown = (e: PointerEvent): void => {
    if (!e.isPrimary || e.button !== 0 || e.target !== this.dom) {
      this.press = null;
      return;
    }
    this.press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: performance.now() };
  };

  private onMove = (e: PointerEvent): void => {
    if (this.press?.id === e.pointerId && this.moved(e)) this.press = null;
  };

  private onCancel = (): void => { this.press = null; };

  private moved(e: PointerEvent): boolean {
    return this.press !== null && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 6;
  };

  private onUp = (e: PointerEvent): void => {
    const press = this.press;
    const isClick = press?.id === e.pointerId && e.button === 0 && e.target === this.dom &&
      !this.moved(e) && performance.now() - press.time <= 400;
    this.press = null;
    if (isClick) this.pick(e.clientX, e.clientY);
  };

  constructor(
    private camera: THREE.Camera,
    private dom: HTMLCanvasElement,
    private scene: THREE.Scene
  ) {
    this.raycaster.far = 400;
    this.raycaster.params.Points = { threshold: 0 };

    this.toast = document.createElement('div');
    this.toast.id = 'scene-toast';
    document.body.appendChild(this.toast);

    document.addEventListener('pointerdown', this.onDown);
    document.addEventListener('pointermove', this.onMove);
    document.addEventListener('pointerup', this.onUp);
    document.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('blur', this.onCancel);
  }

  public setOnActivate(callback: (info: Interactive, object: THREE.Object3D) => boolean): void {
    this.activate = callback;
  }

  private pick(clientX: number, clientY: number): void {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const action = findInteraction(this.raycaster.intersectObjects(this.scene.children, true));
    if (!action || this.activate?.(action.info, action.object)) return;
    this.show(action.info.label);
    action.info.onClick?.();
  }

  private show(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastTimer = 2.2;
  }

  public update(dtSec: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dtSec;
      if (this.toastTimer <= 0) this.toast.classList.remove('show');
    }
  }

  public dispose(): void {
    document.removeEventListener('pointerdown', this.onDown);
    document.removeEventListener('pointermove', this.onMove);
    document.removeEventListener('pointerup', this.onUp);
    document.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('blur', this.onCancel);
    this.toast.remove();
  }
}
