import { VAZ_2106_SPOT } from './yard.js';

/**
 * Места действия. Для каждой темы разговора персонажи идут в «своё» место двора,
 * а режиссёр камеры и время суток подстраиваются под него.
 */
export interface StageLocation {
  id: string;
  label: string;
  /** точка, вокруг которой встают персонажи (x, z) */
  center: [number, number];
  /** на что «смотрит» компания: определяет, как повёрнут треугольник персонажей */
  lookAt: [number, number];
  /** час, к которому плавно перематывается время суток */
  hour: number;
  /** Позиция камеры и предмет разговора в мировых координатах. */
  arrivalView?: { camera: [number, number, number]; subject: [number, number, number] };
  /** Показывать предмет в первой реплике и на общих планах. */
  frameSubjectDuringDialogue?: boolean;
}

export const LOCATIONS: Record<string, StageLocation> = {
  yard: {
    id: 'yard', label: 'Двор у забора', center: [0, 0], lookAt: [0, 40], hour: 13,
    arrivalView: { camera: [3.3, 3.75, 8.4], subject: [2.4, 1.05, -5.85] }
  },
  garage: {
    id: 'garage', label: 'У гаражей', center: [26, 24], lookAt: [26, 31], hour: 15.5,
    arrivalView: { camera: [30.8, 4, 15.7], subject: [25.2, 1.85, 29.89] }
  },
  garageCar: {
    id: 'garageCar', label: 'У белой шестерки', center: [31, 25.9],
    lookAt: [VAZ_2106_SPOT.position[0], VAZ_2106_SPOT.position[2]], hour: 15.5,
    arrivalView: { camera: [37.4, 3.1, 21.1], subject: VAZ_2106_SPOT.position },
    frameSubjectDuringDialogue: true
  },
  football: {
    id: 'football', label: 'Футбольное поле', center: [22, 17], lookAt: [35, 17], hour: 17.5,
    arrivalView: { camera: [13, 4.7, 12.6], subject: [35, 1.1, 18] }
  },
  flowerbed: {
    id: 'flowerbed', label: 'У клумбы', center: [-8, 14], lookAt: [-8, 8], hour: 10,
    arrivalView: { camera: [-2, 4.2, 20.2], subject: [-8, 0.64, 9.2] }
  },
  salon: {
    id: 'salon', label: 'У «Любавы»', center: [53, 38], lookAt: [53, 35], hour: 16.8,
    arrivalView: { camera: [49, 3.8, 46.5], subject: [55.69, 2.74, 35.124] }
  },
  store: {
    id: 'store', label: 'У продуктового', center: [30, 56], lookAt: [30, 69], hour: 18.7,
    arrivalView: { camera: [32.2, 3.9, 44.4], subject: [30, 4.84, 63.85] }
  },
  playground: {
    id: 'playground', label: 'Детская площадка', center: [-22, 34], lookAt: [-22, 20], hour: 19.8,
    arrivalView: { camera: [-19.5, 4.8, 41.75], subject: [-22, 0.116, 27.5] }
  },
  busstop: {
    id: 'busstop', label: 'Остановка', center: [-12, 33], lookAt: [-12, 40], hour: 21.3,
    arrivalView: { camera: [-15.6, 3.65, 26.2], subject: [-11.25, 1.65, 38.8] }
  },
  crossing: {
    id: 'crossing', label: 'Пешеходный переход', center: [0, 36], lookAt: [0, 45], hour: 23,
    arrivalView: { camera: [5, 4.9, 27], subject: [0, 0.13, 45] }
  }
};

/** id набора диалога → id места */
export const DIALOGUE_LOCATION: Record<string, string> = {
  dialogue1: 'garage',
  dialogue4: 'flowerbed',
  lyubava_hair_dialogue: 'salon',
  army_dialogue: 'football',
  tikhon_character_dialogue: 'yard',
  oreo_chocolate_dialogue: 'store',
  grisha_shit_dialogue: 'playground',
  grisha_twins_dialogue: 'busstop',
  police_station_dialogue: 'crossing',
  [VAZ_2106_SPOT.dialogueId]: 'garageCar'
};

export function getLocationForDialogue(dialogueSetId: string): StageLocation {
  return LOCATIONS[DIALOGUE_LOCATION[dialogueSetId] ?? 'yard'] ?? LOCATIONS.yard;
}

/** Позиции персонажей относительно центра: [вбок, вперёд] (вперёд — в сторону lookAt) */
export const SLOT_OFFSETS: Array<[number, number]> = [
  [0, -2],   // Лёха — чуть позади
  [-2, -1],  // Федот
  [2, -1]    // Тихон
];
