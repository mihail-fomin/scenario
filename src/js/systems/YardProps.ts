import * as THREE from 'three';
import { GARAGE_APRON_HEIGHT, STORY_SPOTS, VAZ_2106_SPOT } from '../data/yard.js';
import type { Interactive } from './SceneInteraction.js';
import { buildVaz2106 } from './Vaz2106.js';
import type { RegisterAsset } from './SceneDecor.js';

function labelTexture(paint: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  paint(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function plaque(title: string, subtitle: string, background: string, color: string): THREE.CanvasTexture {
  return labelTexture(ctx => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.strokeRect(12, 14, 232, 228);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.font = 'bold 51px sans-serif';
    ctx.fillText(title, 128, 129, 216);
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(subtitle, 128, 181, 209);
  });
}

function shoeTexture(): THREE.CanvasTexture {
  return labelTexture(ctx => {
    ctx.translate(126, 126);
    ctx.rotate(-0.37);
    ctx.fillStyle = '#543e2e';
    for (const [x, y] of [[-46, 25], [46, -21]]) {
      ctx.save();
      ctx.translate(x, y);
      for (let row = 0; row < 7; row++) {
        const width = row < 4 ? 48 : 34;
        ctx.fillRect(-width / 2, row * 13 - 46, width, 8);
        ctx.clearRect(-2, row * 13 - 46, 4, 8);
      }
      ctx.restore();
    }
  });
}

export function createYardProps(scene: THREE.Scene, register?: RegisterAsset): (dtSec: number) => void {
  const vaz = buildVaz2106();
  for (const spot of STORY_SPOTS) {
    const group = new THREE.Group();
    group.name = spot.id;
    group.position.set(...spot.position);
    const interaction: Interactive = { id: spot.id, kind: 'story', label: spot.label };
    group.userData.interactive = interaction;

    let panel: THREE.Mesh;
    switch (spot.id) {
      case VAZ_2106_SPOT.id: {
        vaz.group.position.y = GARAGE_APRON_HEIGHT - spot.position[1];
        interaction.onClick = vaz.flashLights;
        group.add(vaz.group);
        scene.add(group);
        register?.(spot.id, spot.label, group);
        continue;
      }
      case 'garage-number':
        panel = sign(0.85, 0.48, plaque('04', 'ГАРАЖ', '#e3d9b6', '#253430'));
        panel.rotation.y = Math.PI;
        break;
      case 'chocolate-wrapper':
        panel = sign(0.46, 0.24, plaque('ШОКО', 'ПЕЧЕНЬЕ', '#3056a8', '#faf3d9'));
        panel.rotation.set(-Math.PI / 2, 0, 0.37);
        break;
      case 'shoe-print':
        panel = sign(0.94, 0.9, shoeTexture(), true);
        panel.rotation.x = -Math.PI / 2;
        break;
      case 'bus-schedule':
        panel = sign(0.86, 0.61, plaque('4 · 12 · 18', 'РАСПИСАНИЕ', '#dedcc7', '#30414d'));
        panel.rotation.y = Math.PI;
        break;
      case 'flowerbed-marker': {
        panel = sign(0.57, 0.34, plaque('ЦВЕТЫ', 'У КЛУМБЫ', '#745140', '#f4e6bc'));
        const stake = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.54, 0.045), new THREE.MeshLambertMaterial({ color: 0x715043 }));
        stake.position.y = -0.28;
        group.add(stake);
        break;
      }
      default:
        continue;
    }
    group.add(panel);
    scene.add(group);
  }
  return vaz.updateLights;
}

function sign(width: number, height: number, map: THREE.Texture, cutout = false): THREE.Mesh {
  const material = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: cutout ? 0.4 : 0 });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  panel.receiveShadow = true;
  return panel;
}
