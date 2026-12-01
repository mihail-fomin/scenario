import * as THREE from 'three';

/**
 * Процедурные текстуры (canvas) — внешние файлы не нужны.
 * Все возвращаемые текстуры бесшовные (RepeatWrapping) и кэшируются.
 */

type Rgb = [number, number, number];

const cache = new Map<string, THREE.CanvasTexture>();
let maxAnisotropy = 8;

export function setMaxAnisotropy(value: number): void {
  maxAnisotropy = Math.max(1, value);
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement, repeat = true, color = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function fill(ctx: CanvasRenderingContext2D, w: number, h: number, c: Rgb): void {
  ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
  ctx.fillRect(0, 0, w, h);
}

/** Пиксельный шум: каждый пиксель смещается по яркости на ±amount */
function addNoise(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, random: () => number): void {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (random() - 0.5) * 2 * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/** Бесшовное пятно: рисуем копии со сдвигом на размер тайла */
function blob(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let ox = -w; ox <= w; ox += w) {
    for (let oy = -h; oy <= h; oy += h) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function seededRandom(key: string): () => number {
  let state = 2166136261;
  for (const char of key) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function cached(key: string, build: (random: () => number) => THREE.CanvasTexture): THREE.CanvasTexture {
  let t = cache.get(key);
  if (!t) {
    t = build(seededRandom(key));
    cache.set(key, t);
  }
  return t;
}

/** Клон текстуры с другим повторением (изображение общее) */
export function withRepeat(tex: THREE.Texture, repeatX: number, repeatY: number): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------------------

export function grassTexture(): THREE.CanvasTexture {
  return cached('grass', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [112, 168, 84]);
    // Мягкие пятна сохраняют рисунок травы под острым углом, не давая ряби от пиксельных травинок.
    for (const [count, minRadius, maxRadius, opacity] of [[30, 19, 44, 0.32], [80, 5, 14, 0.17], [120, 2.5, 4.5, 0.11]]) {
      for (let i = 0; i < count; i++) {
        const x = random() * s;
        const y = random() * s;
        const radius = minRadius + random() * (maxRadius - minRadius);
        const tint = random() > 0.48 ? '157,195,100' : '67,122,54';
        for (const offsetX of [-s, 0, s]) {
          for (const offsetY of [-s, 0, s]) {
            const cx = x + offsetX;
            const cy = y + offsetY;
            if (cx + radius <= 0 || cx - radius >= s || cy + radius <= 0 || cy - radius >= s) continue;

            const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
            gradient.addColorStop(0, `rgba(${tint},${opacity})`);
            gradient.addColorStop(0.55, `rgba(${tint},${opacity * 0.45})`);
            gradient.addColorStop(1, `rgba(${tint},0)`);
            ctx.fillStyle = gradient;
            ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
          }
        }
      }
    }
    return toTexture(canvas);
  });
}

export function asphaltTexture(): THREE.CanvasTexture {
  return cached('asphalt', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [85, 86, 89]);
    for (let i = 0; i < 40; i++) {
      blob(ctx, s, s, random() * s, random() * s, 8 + random() * 24,
        random() > 0.5 ? 'rgba(90,90,95,0.25)' : 'rgba(40,40,44,0.28)');
    }
    ctx.strokeStyle = 'rgba(25,25,28,0.38)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      let x = 35 + random() * (s - 70);
      let y = 37 + random() * (s - 96);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 8; k++) {
        x = THREE.MathUtils.clamp(x + (random() - 0.5) * 26, 8, s - 8);
        y = THREE.MathUtils.clamp(y + (random() - 0.3) * 18, 8, s - 8);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    addNoise(ctx, s, s, 26, random);
    return toTexture(canvas);
  });
}

export function surfaceDataTexture(surface: 'asphalt' | 'metal', channel: 'height' | 'roughness'): THREE.CanvasTexture {
  return cached(`${surface}-${channel}`, random => {
    const s = 128;
    const { canvas, ctx } = makeCanvas(s, s);
    const rough = channel === 'roughness';
    const level = rough ? (surface === 'asphalt' ? 226 : 182) : 128;
    fill(ctx, s, s, [level, level, level]);
    if (surface === 'metal') {
      ctx.fillStyle = rough ? '#e6e6e6' : '#686868';
      ctx.fillRect(0, 0, 5, s);
      ctx.fillRect(s - 5, 0, 5, s);
      ctx.fillRect(0, s - 10, s, 10);
    }
    addNoise(ctx, s, s, surface === 'asphalt' ? 32 : 12, random);
    return toTexture(canvas, true, false);
  });
}

export function paintedMetalTexture(): THREE.CanvasTexture {
  return cached('painted-metal', random => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [235, 230, 220]);
    for (let i = 0; i < 80; i++) {
      const edge = i % 3;
      const x = edge === 0 ? random() * 18 : edge === 1 ? s - random() * 18 : random() * s;
      const y = edge === 2 ? s - 20 * random() : random() * s;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(245,232,216,0.6)' : 'rgba(116,66,42,0.55)';
      ctx.fillRect(x, y, 1 + random() * 9, 1 + random() * 4);
    }
    addNoise(ctx, s, s, 12, random);
    return toTexture(canvas, false);
  });
}

export function storeSidingTexture(): THREE.CanvasTexture {
  return cached('store-siding', () => {
    const { canvas, ctx } = makeCanvas(64, 32);
    for (let x = 0; x < canvas.width; x += 8) {
      const rib = ctx.createLinearGradient(x, 0, x + 8, 0);
      rib.addColorStop(0, '#dddddb');
      rib.addColorStop(0.18, '#aaa9a7');
      rib.addColorStop(0.42, '#faf9f6');
      rib.addColorStop(0.68, '#f0efec');
      rib.addColorStop(1, '#dddddb');
      ctx.fillStyle = rib;
      ctx.fillRect(x, 0, 8, canvas.height);
    }
    return toTexture(canvas);
  });
}

export function storeSignTexture(): THREE.CanvasTexture {
  return cached('store-sign', () => {
    const { canvas, ctx } = makeCanvas(512, 128);
    ctx.fillStyle = ctx.strokeStyle = '#bc211c';
    ctx.lineWidth = 9;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(114, 20);
    ctx.lineTo(42, 20);
    ctx.quadraticCurveTo(24, 20, 24, 40);
    ctx.lineTo(24, 77);
    ctx.moveTo(24, 107);
    ctx.lineTo(96, 107);
    ctx.quadraticCurveTo(114, 107, 114, 87);
    ctx.lineTo(114, 47);
    ctx.stroke();
    ctx.font = '900 67px Arial, sans-serif';
    ctx.fillText('М', 38, 88);
    ctx.font = '900 77px Arial, sans-serif';
    ctx.fillText('МАГНИТ', 144, 91, 354);
    return toTexture(canvas, false);
  });
}

export function storePosterTexture(subject: 'groceries' | 'fruit'): THREE.CanvasTexture {
  return cached(`store-poster-${subject}`, () => {
    const { canvas, ctx } = makeCanvas(512, 256);
    fill(ctx, 512, 256, [237, 230, 211]);
    const ellipse = (x: number, y: number, rx: number, ry: number, angle: number, color: string | CanvasGradient): void => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    const fruit = (x: number, y: number, radius: number, light: string, dark: string): void => {
      const color = ctx.createRadialGradient(x - radius / 3, y - radius / 3, 2, x, y, radius);
      color.addColorStop(0, light);
      color.addColorStop(1, dark);
      ellipse(x + 3, y + radius - 1, radius * 0.96, radius * 0.19, 0, '#4b372339');
      ellipse(x, y, radius, radius, 0, color);
      ellipse(x + radius * 0.25, y - radius * 0.89, radius * 0.43, radius * 0.15, -0.48, '#69833c');
    };

    if (subject === 'groceries') {
      for (const [x, y, size, angle] of [[122, 122, 1, -0.62], [93, 164, 0.76, 0.36], [169, 166, 0.64, -0.26]]) {
        ellipse(x + 4, y + 8, 38 * size, 56 * size, angle, '#8a4528');
        ellipse(x, y, 37 * size, 53 * size, angle, '#d59243');
        ellipse(x - 2, y - 3, 31 * size, 47 * size, angle, '#f5d99f');
      }
      fruit(288, 121, 41, '#e3da78', '#90943f');
      fruit(375, 103, 59, '#f9d474', '#c57027');
      fruit(256, 172, 32, '#d6cf70', '#899c48');
    } else {
      fruit(151, 140, 58, '#f4ab61', '#b13d2d');
      fruit(230, 111, 50, '#e1df84', '#929e50');
      fruit(280, 160, 44, '#f9d677', '#ce862c');
    }

    const x = 360, y = 157;
    ellipse(x, y, 59, 59, 0, '#e59a36');
    ellipse(x, y, 53, 53, 0, '#ffe1a7');
    for (let i = 0; i < 10; i++) {
      const angle = i * Math.PI / 5;
      ctx.beginPath();
      ctx.moveTo(x + 4 * Math.cos(angle), y + 4 * Math.sin(angle));
      ctx.arc(x, y, 46, angle + 0.045, angle + Math.PI / 5 - 0.045);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? '#d9583c' : '#e46f4b';
      ctx.fill();
    }
    return toTexture(canvas, false);
  });
}

export function asphaltPatchTexture(): THREE.CanvasTexture {
  return cached('asphalt-patch', random => {
    const { canvas, ctx } = makeCanvas(128, 128);
    ctx.fillStyle = '#48494e';
    ctx.strokeStyle = '#434449';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, 30);
    for (const [x, y] of [[42, 14], [104, 19], [117, 40], [115, 94], [93, 109], [21, 100], [11, 85]]) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    addNoise(ctx, 128, 128, 23, random);
    return toTexture(canvas, false);
  });
}

export function wornPaintTexture(): THREE.CanvasTexture {
  return cached('road-paint', random => {
    const { canvas, ctx } = makeCanvas(128, 64);
    ctx.fillStyle = '#dedace';
    ctx.fillRect(1, 1, 126, 62);
    for (let i = 0; i < 165; i++) ctx.clearRect(random() * 128, random() * 64, 1 + random() * 4, 1 + random() * 2);
    return toTexture(canvas, false);
  });
}

export function footballTexture(): THREE.CanvasTexture {
  return cached('football', () => {
    const { canvas, ctx } = makeCanvas(256, 128);
    fill(ctx, 256, 128, [239, 232, 216]);
    ctx.fillStyle = '#293943';
    for (const [x, y] of [[0, 35], [64, 91], [128, 35], [192, 91], [256, 35]]) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5 - 0.25) * Math.PI * 2;
        ctx.lineTo(x + Math.cos(angle) * 22, y + Math.sin(angle) * 16);
      }
      ctx.closePath();
      ctx.fill();
    }
    return toTexture(canvas);
  });
}

export function goalNetTexture(): THREE.CanvasTexture {
  return cached('goal-net', () => {
    const { canvas, ctx } = makeCanvas(256, 128);
    ctx.fillStyle = '#ffffff';
    for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 2, 128);
    for (let y = 0; y < 128; y += 13) ctx.fillRect(0, y, 256, 2);
    return toTexture(canvas, false);
  });
}

export function pavingTexture(): THREE.CanvasTexture {
  return cached('paving', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [150, 146, 138]);
    const n = 4;
    const t = s / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = (random() - 0.5) * 22;
        ctx.fillStyle = `rgb(${158 + v},${153 + v},${144 + v})`;
        ctx.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
      }
    }
    addNoise(ctx, s, s, 14, random);
    return toTexture(canvas);
  });
}

export function sandTexture(): THREE.CanvasTexture {
  return cached('sand', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [216, 193, 140]);
    for (let i = 0; i < 50; i++) {
      blob(ctx, s, s, random() * s, random() * s, 8 + random() * 22,
        random() > 0.5 ? 'rgba(235,215,165,0.3)' : 'rgba(180,155,105,0.3)');
    }
    addNoise(ctx, s, s, 22, random);
    return toTexture(canvas);
  });
}

/** Плита панельного дома. Один тайл = 6 м × 3 м (ширина × высота этажа) */
export function panelWallTexture(finish: 'neutral' | 'warm' = 'neutral'): THREE.CanvasTexture {
  return cached(finish === 'neutral' ? 'panelWall' : 'panelWallWarm', (random) => {
    const w = 256;
    const h = 128;
    const { canvas, ctx } = makeCanvas(w, h);
    fill(ctx, w, h, finish === 'warm' ? [188, 180, 161] : [222, 220, 214]);
    for (let i = 0; i < 18; i++) {
      blob(ctx, w, h, random() * w, random() * h, 6 + random() * 18,
        random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(120,110,95,0.10)');
    }
    // потёки под окнами/балконами
    for (let i = 0; i < 6; i++) {
      const x = random() * w;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(90,85,75,0.0)');
      g.addColorStop(0.64, 'rgba(96,87,73,0.18)');
      g.addColorStop(1, 'rgba(76,68,57,0.34)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 3 + random() * 5, h);
    }
    addNoise(ctx, w, h, 10, random);
    // швы между панелями (по краям тайла — после повтора получается шов)
    ctx.fillStyle = 'rgba(91,85,75,0.82)';
    ctx.fillRect(0, 0, 4, h);
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(4, 0, 1, h);
    ctx.fillRect(0, 3, w, 1);
    return toTexture(canvas);
  });
}

export function brezhnevkaTileTexture(): THREE.CanvasTexture {
  return cached('brezhnevkaTile', random => {
    const columns = 32;
    const courses = 24;
    const tileSize = 12;
    const width = columns * tileSize;
    const height = courses * tileSize;
    const { canvas, ctx } = makeCanvas(width, height);
    fill(ctx, width, height, [170, 153, 129]);
    for (let row = 0; row < courses; row++) {
      for (let col = 0; col < columns; col++) {
        const variation = Math.round((random() - 0.5) * 24);
        ctx.fillStyle = `rgb(${198 + variation},${181 + variation},${155 + variation})`;
        ctx.fillRect(col * tileSize + 1, row * tileSize + 1, tileSize - 1, tileSize - 1);
      }
    }
    addNoise(ctx, width, height, 6, random);
    ctx.fillStyle = 'rgba(95,80,67,0.38)';
    ctx.fillRect(0, 0, 2, height);
    ctx.fillRect(0, 0, width, 2);
    return toTexture(canvas);
  });
}

export function brezhnevkaBalconyTexture(): THREE.CanvasTexture {
  return cached('brezhnevkaBalcony', random => {
    const width = 192;
    const height = 64;
    const { canvas, ctx } = makeCanvas(width, height);
    fill(ctx, width, height, [220, 217, 210]);
    for (let x = 0; x < width; x += 8) {
      ctx.fillStyle = 'rgba(70,66,60,0.28)';
      ctx.fillRect(x, 0, 2, height);
      ctx.fillStyle = 'rgba(255,249,232,0.24)';
      ctx.fillRect(x + 2, 0, 1, height);
    }
    addNoise(ctx, width, height, 8, random);
    return toTexture(canvas);
  });
}

export function tvInCladdingTexture(): THREE.CanvasTexture {
  return cached('tvInCladding', random => {
    const tile = 64;
    const size = tile * 4;
    const { canvas, ctx } = makeCanvas(size, size);
    fill(ctx, size, size, [126, 128, 128]);
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const tone = 207 + Math.round(random() * 18);
        ctx.fillStyle = `rgb(${tone},${tone + 1},${tone + 2})`;
        ctx.fillRect(x + 1, y + 1, tile - 1, tile - 1);
      }
    }
    addNoise(ctx, size, size, 4, random);
    return toTexture(canvas);
  });
}

export function tvInSignTexture(): THREE.CanvasTexture {
  return cached('tvInSign', () => {
    const { canvas, ctx } = makeCanvas(512, 96);
    fill(ctx, 512, 96, [30, 55, 110]);
    ctx.fillStyle = '#e8edf5';
    ctx.font = 'bold 52px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('ТВ-ИН', 28, 50);
    ctx.font = '32px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('124/1', 484, 52);
    return toTexture(canvas, false);
  });
}

export function tvInRoofTexture(): THREE.CanvasTexture {
  return cached('tvInRoof', random => {
    const size = 192;
    const { canvas, ctx } = makeCanvas(size, size);
    fill(ctx, size, size, [145, 66, 56]);
    for (let x = 0; x < size; x += 24) {
      ctx.fillStyle = '#68372e';
      ctx.fillRect(x, 0, 3, size);
      ctx.fillStyle = '#a75748';
      ctx.fillRect(x + 3, 0, 2, size);
    }
    addNoise(ctx, size, size, 6, random);
    return toTexture(canvas);
  });
}

export function schoolBrickTexture(): THREE.CanvasTexture {
  return cached('schoolBrick', random => {
    const brickWidth = 64;
    const courseHeight = 20;
    const columns = 6;
    const courses = 12;
    const width = brickWidth * columns;
    const height = courseHeight * courses;
    const { canvas, ctx } = makeCanvas(width, height);
    fill(ctx, width, height, [156, 142, 120]);

    for (let row = 0; row < courses; row++) {
      const tones = Array.from({ length: columns }, () => Math.round((random() - 0.5) * 32));
      for (let col = -1; col < columns; col++) {
        const variation = tones[(col + columns) % columns];
        const x = (col + (row % 2) / 2) * brickWidth + 1;
        const y = row * courseHeight + 1;
        ctx.fillStyle = `rgb(${190 + variation},${170 + variation},${143 + variation})`;
        ctx.fillRect(x, y, brickWidth - 2, courseHeight - 2);
        ctx.fillStyle = 'rgba(255,250,230,0.14)';
        ctx.fillRect(x, y, brickWidth - 2, 2);
      }
    }
    addNoise(ctx, width, height, 7, random);
    return toTexture(canvas);
  });
}

export function salonSignTexture(): THREE.CanvasTexture {
  return cached('salonSign', () => {
    const { canvas, ctx } = makeCanvas(256, 288);
    fill(ctx, canvas.width, canvas.height, [105, 40, 43]);
    ctx.strokeStyle = '#d1ae63';
    ctx.lineWidth = 4;
    ctx.strokeRect(9, 9, 238, 270);
    ctx.fillStyle = '#ead193';
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('ПАРИКМАХЕРСКАЯ', 128, 47, 220);
    ctx.font = 'bold italic 62px Georgia, serif';
    ctx.fillText('Любава', 128, 118, 217);
    ctx.fillRect(31, 133, 194, 2);
    ctx.font = '26px Georgia, serif';
    ctx.fillText('Женский зал', 128, 181);
    ctx.fillText('Мужской зал', 128, 221);
    return toTexture(canvas, false);
  });
}

/** Штукатурка (детский сад). Тайл 4 м × 4 м */
export function stuccoTexture(): THREE.CanvasTexture {
  return cached('stucco', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [250, 238, 240]);
    for (let i = 0; i < 40; i++) {
      blob(ctx, s, s, random() * s, random() * s, 8 + random() * 22,
        random() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(200,170,175,0.12)');
    }
    addNoise(ctx, s, s, 16, random);
    return toTexture(canvas);
  });
}

/** Бетонная плита забора (1.5 м × 1.24 м) с рёбрами */
export function fenceConcreteTexture(): THREE.CanvasTexture {
  return cached('fenceConcrete', (random) => {
    const w = 128;
    const h = 128;
    const { canvas, ctx } = makeCanvas(w, h);
    fill(ctx, w, h, [205, 203, 198]);
    for (let i = 0; i < 14; i++) {
      blob(ctx, w, h, random() * w, random() * h, 5 + random() * 14,
        random() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(90,85,75,0.12)');
    }
    addNoise(ctx, w, h, 16, random);
    // горизонтальные рёбра
    for (const y of [24, 52, 80, 108]) {
      ctx.fillStyle = 'rgba(80,78,72,0.55)';
      ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(0, y + 3, w, 1);
    }
    return toTexture(canvas);
  });
}

export function roofTexture(): THREE.CanvasTexture {
  return cached('roof', (random) => {
    const s = 128;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [86, 86, 90]);
    for (let i = 0; i < 24; i++) {
      blob(ctx, s, s, random() * s, random() * s, 6 + random() * 14,
        random() > 0.5 ? 'rgba(120,120,125,0.25)' : 'rgba(40,40,44,0.25)');
    }
    addNoise(ctx, s, s, 20, random);
    return toTexture(canvas);
  });
}

/** Газон с полосами кошения. Растягивается на всё поле (без повтора) */
export function pitchTexture(): THREE.CanvasTexture {
  return cached('pitch', (random) => {
    const w = 256;
    const h = 128;
    const { canvas, ctx } = makeCanvas(w, h);
    const stripes = 10;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 ? 'rgb(76,160,70)' : 'rgb(66,146,62)';
      ctx.fillRect((i * w) / stripes, 0, w / stripes + 1, h);
    }
    addNoise(ctx, w, h, 14, random);
    return toTexture(canvas, false);
  });
}

export function woodTexture(): THREE.CanvasTexture {
  return cached('wood', (random) => {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    fill(ctx, s, s, [150, 108, 78]);
    for (let y = 0; y < s; y += 3) {
      const bend = (random() - 0.5) * 16;
      ctx.strokeStyle = y % 5 ? 'rgba(76,44,25,0.32)' : 'rgba(204,166,118,0.48)';
      ctx.lineWidth = 0.6 + random() * 1.7;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.32, y + bend, s * 0.68, y - bend, s, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(72,39,29,0.55)';
    for (let ring = 1; ring <= 4; ring++) {
      ctx.beginPath();
      ctx.ellipse(162, 156, ring * 7, ring * 2.2, 0.15, 0, Math.PI * 2);
      ctx.stroke();
    }
    addNoise(ctx, s, s, 10, random);
    return toTexture(canvas);
  });
}

/** Мягкое свечение (для фонарей, солнца) */
export function glowTexture(): THREE.CanvasTexture {
  return cached('glow', () => {
    const s = 128;
    const { canvas, ctx } = makeCanvas(s, s);
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    return toTexture(canvas, false);
  });
}

/**
 * Пересчитывает UV у BoxGeometry так, чтобы тайл текстуры соответствовал
 * (tileW × tileH) метрам в мире — тогда текстура не растягивается на длинных стенах.
 */
export function applyBoxWorldUV(geometry: THREE.BoxGeometry, tileW: number, tileH: number): THREE.BoxGeometry {
  const { width, height, depth } = geometry.parameters;
  // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z; по 4 вершины на грань
  const faceSizes: Array<[number, number]> = [
    [depth, height], [depth, height],
    [width, depth], [width, depth],
    [width, height], [width, height]
  ];
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let f = 0; f < 6; f++) {
    const [fw, fh] = faceSizes[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * (fw / tileW), uv.getY(i) * (fh / tileH));
    }
  }
  uv.needsUpdate = true;
  return geometry;
}
