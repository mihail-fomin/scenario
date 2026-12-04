export interface YardSpot {
  id: string;
  label: string;
  position: [number, number, number];
  view: { yaw: number; pitch: number; radius: number };
}

export interface StorySpot extends YardSpot {
  dialogueId: string;
  clue: string;
}

export const GROCERY_PORCH_HEIGHT = 0.86;

// В этом квартале +X направлен на север, +Z — на восток.
export const TV_IN_SITE = {
  x: 145, z: 103,
  west: -42, east: 33, front: -21, back: 22,
  gateX: -2, gateWidth: 6
} as const;

export const GARAGE_ROW = {
  startX: 14,
  z: 32.5,
  bayWidth: 3.2,
  depth: 5,
  roofOverhang: 0.2,
  colors: [0x8d6e63, 0x607d8b, 0x7e57c2, 0x78909c, 0x8d6e63, 0x546e7a, 0x6d4c41, 0x90a4ae]
} as const;

export const GARAGE_APRON_HEIGHT = 0.1;

export const VAZ_2106_SPOT: StorySpot = {
  id: 'vaz-2106', label: 'Белая ВАЗ-2106', dialogueId: 'vaz_2106_dialogue',
  clue: 'Эту шестерку Миша однажды вывел на лёд Урала.',
  position: [31, 0.85, 27.9], view: { yaw: 2.26, pitch: 0.24, radius: 5.7 }
};

export const STORY_SPOTS: StorySpot[] = [
  {
    id: 'garage-number', label: 'Номер на воротах', dialogueId: 'dialogue1',
    clue: 'Тихон запомнил этот гараж по прыжку с крыши.',
    position: [25.2, 1.85, 29.89], view: { yaw: Math.PI + 0.14, pitch: 0.2, radius: 4.2 }
  },
  {
    id: 'chocolate-wrapper', label: 'Обёртка от шоколадки', dialogueId: 'oreo_chocolate_dialogue',
    clue: 'Такая шоколадка однажды стала предметом торга между Лёхой и Федотом.',
    position: [30.9, GROCERY_PORCH_HEIGHT + 0.025, 61.35], view: { yaw: Math.PI, pitch: 0.53, radius: 3.4 }
  },
  {
    id: 'shoe-print', label: 'След обуви', dialogueId: 'grisha_shit_dialogue',
    clue: 'По таким следам ребята вспоминают одну из дворовых привычек Гриши.',
    position: [-22, 0.116, 27.5], view: { yaw: 0.25, pitch: 0.7, radius: 4.6 }
  },
  {
    id: 'bus-schedule', label: 'Расписание автобуса', dialogueId: 'grisha_twins_dialogue',
    clue: 'На остановке ребята вспоминают, какие истории Гриша привозил из деревни.',
    position: [-11.25, 1.65, 38.8], view: { yaw: Math.PI - 0.32, pitch: 0.18, radius: 3.7 }
  },
  {
    id: 'flowerbed-marker', label: 'Табличка среди цветов', dialogueId: 'dialogue4',
    clue: 'Рядом с этой клумбой Лёха объясняет друзьям, почему у него такая линия волос.',
    position: [-8, 0.64, 9.2], view: { yaw: 0.22, pitch: 0.43, radius: 3.1 }
  },
  VAZ_2106_SPOT
];

export const FOOTBALL_SPOT: YardSpot = {
  id: 'football-ball', label: 'Удары по воротам',
  position: [30, 0.75, 18], view: { yaw: -1.35, pitch: 0.32, radius: 11 }
};
