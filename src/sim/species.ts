export type SpeciesId = 'atta' | 'eciton' | 'solenopsis' | 'paraponera' | 'oecophylla';
export const SPECIES_IDS: SpeciesId[] = ['atta', 'eciton', 'solenopsis', 'paraponera', 'oecophylla'];

/** forage: recolecta. guard: patrulla y pelea. garden: se queda dentro y cuida cultivo y cría. */
export type Role = 'forage' | 'guard' | 'garden';

export interface Caste {
  key: string;
  name: string;
  plural: string;
  role: Role;
  /** Largo del cuerpo en unidades de mundo. */
  size: number;
  hp: number;
  dmg: number;
  /** Segundos entre mordidas. */
  cd: number;
  speed: number;
  carry: number;
  /** Comida que consume la larva hasta ser adulta. */
  cost: number;
  /** Segundos de huevo a adulto con la cría bien atendida. */
  time: number;
}

export type FoodKind = 'fruta' | 'nectar' | 'follaje' | 'carne';
export const FOOD_KINDS: FoodKind[] = ['fruta', 'nectar', 'follaje', 'carne'];

export interface Species {
  id: SpeciesId;
  name: string;
  latin: string;
  castes: Caste[];
  /** Comida obtenida por unidad cargada de cada recurso. 0 = lo ignora. */
  diet: Record<FoodKind, number>;
  maxPop: number;
  queenHp: number;
  /** Segundos entre huevos con la colonia bien alimentada. */
  layTime: number;
  upkeep: number;
  /** Radio de percepción directa. */
  sense: number;
  /** Peso del rastro al decidir rumbo. */
  trail: number;
  /** 0..1, propensión de las obreras a pelear en vez de huir. */
  courage: number;
  /** Bono de daño por cada aliada cercana, con tope. */
  mob: number;
  mobMax: number;
  /** Multiplicador de velocidad de noche. */
  night: number;
  startMix: number[];
  startFood: number;
  ability: { key: 'jardin' | 'emigrar' | 'balsa' | 'ponzona' | 'tejer'; name: string; cost: number; cooldown: number; target: boolean; help: string };
}

export const SPECIES: Record<SpeciesId, Species> = {
  atta: {
    id: 'atta', name: 'Cortadora', latin: 'Atta cephalotes',
    castes: [
      { key: 'media', name: 'Obrera cortadora', plural: 'Cortadoras', role: 'forage', size: 1.05, hp: 12, dmg: 2.2, cd: 0.8, speed: 4.6, carry: 1, cost: 4.14, time: 26 },
      { key: 'soldado', name: 'Soldado', plural: 'Soldados', role: 'guard', size: 1.75, hp: 42, dmg: 6.4, cd: 1, speed: 3.9, carry: 1, cost: 14.1, time: 44 },
      { key: 'minima', name: 'Jardinera mínima', plural: 'Jardineras', role: 'garden', size: 0.55, hp: 5, dmg: 1, cd: 0.8, speed: 3.6, carry: 0, cost: 2.6, time: 20 },
    ],
    diet: { fruta: 0.7, nectar: 0.4, follaje: 1, carne: 0 },
    maxPop: 230, queenHp: 1200, layTime: 1.15, upkeep: 0.0055, sense: 3.4, trail: 1, courage: 0.35, mob: 0.03, mobMax: 0.2, night: 0.95,
    startMix: [26, 3, 7], startFood: 95,
    ability: { key: 'jardin', name: 'Nuevo jardín', cost: 60, cooldown: 25, target: false, help: 'Excava otra cámara de hongo: sube el máximo de cultivo.' },
  },
  eciton: {
    id: 'eciton', name: 'Legionaria', latin: 'Eciton burchellii',
    castes: [
      { key: 'obrera', name: 'Obrera cazadora', plural: 'Cazadoras', role: 'forage', size: 0.95, hp: 12, dmg: 2.8, cd: 0.7, speed: 5.6, carry: 1.2, cost: 6.34, time: 24 },
      { key: 'soldado', name: 'Soldado', plural: 'Soldados', role: 'guard', size: 1.4, hp: 32, dmg: 6.4, cd: 0.9, speed: 5, carry: 0, cost: 17.9, time: 38 },
      { key: 'porteadora', name: 'Porteadora', plural: 'Porteadoras', role: 'forage', size: 1.2, hp: 18, dmg: 3.2, cd: 0.8, speed: 6.4, carry: 2.4, cost: 10.9, time: 30 },
    ],
    diet: { fruta: 0.4, nectar: 0, follaje: 0, carne: 2 },
    maxPop: 260, queenHp: 1200, layTime: 1.1, upkeep: 0.006, sense: 2.6, trail: 1.5, courage: 0.9, mob: 0.05, mobMax: 0.4, night: 0.72,
    startMix: [38, 4, 2], startFood: 80,
    ability: { key: 'emigrar', name: 'Emigrar', cost: 0, cooldown: 35, target: true, help: 'Elige un punto: el vivac entero se muda allí con la reina y la cría.' },
  },
  solenopsis: {
    id: 'solenopsis', name: 'Hormiga de fuego', latin: 'Solenopsis invicta',
    castes: [
      { key: 'menor', name: 'Obrera menor', plural: 'Menores', role: 'forage', size: 0.7, hp: 8, dmg: 1.9, cd: 0.7, speed: 4.7, carry: 0.7, cost: 2.69, time: 17 },
      { key: 'mayor', name: 'Obrera mayor', plural: 'Mayores', role: 'guard', size: 1.05, hp: 20, dmg: 4, cd: 0.8, speed: 4.4, carry: 1, cost: 7.58, time: 28 },
    ],
    diet: { fruta: 1, nectar: 0.8, follaje: 0, carne: 1.1 },
    maxPop: 380, queenHp: 1040, layTime: 0.62, upkeep: 0.0038, sense: 2.8, trail: 1.1, courage: 0.7, mob: 0.03, mobMax: 0.3, night: 0.95,
    startMix: [44, 6], startFood: 60,
    ability: { key: 'balsa', name: 'Balsa viva', cost: 0, cooldown: 20, target: true, help: 'Toca la otra orilla: las obreras se enlazan y cruzan el agua flotando.' },
  },
  paraponera: {
    id: 'paraponera', name: 'Hormiga bala', latin: 'Paraponera clavata',
    castes: [
      { key: 'forrajera', name: 'Forrajera', plural: 'Forrajeras', role: 'forage', size: 2.1, hp: 60, dmg: 12, cd: 1.1, speed: 5, carry: 3.2, cost: 18.7, time: 42 },
      { key: 'guardiana', name: 'Guardiana', plural: 'Guardianas', role: 'guard', size: 2.25, hp: 82, dmg: 15, cd: 1.1, speed: 4.7, carry: 2, cost: 27.9, time: 52 },
    ],
    diet: { fruta: 0.8, nectar: 1.5, follaje: 0, carne: 1.1 },
    maxPop: 64, queenHp: 1410, layTime: 4, upkeep: 0.021, sense: 4.6, trail: 0.7, courage: 0.8, mob: 0, mobMax: 0, night: 1.12,
    startMix: [10, 3], startFood: 80,
    ability: { key: 'ponzona', name: 'Ponzoña', cost: 25, cooldown: 45, target: false, help: 'Durante 15 s cada picadura paraliza a la presa o rival.' },
  },
  oecophylla: {
    id: 'oecophylla', name: 'Tejedora', latin: 'Oecophylla smaragdina',
    castes: [
      { key: 'mayor', name: 'Obrera mayor', plural: 'Mayores', role: 'forage', size: 1.2, hp: 15, dmg: 3.1, cd: 0.8, speed: 5.4, carry: 1.1, cost: 5.66, time: 28 },
      { key: 'centinela', name: 'Centinela', plural: 'Centinelas', role: 'guard', size: 1.35, hp: 25, dmg: 4.9, cd: 0.8, speed: 5.1, carry: 1, cost: 10.6, time: 36 },
      { key: 'menor', name: 'Obrera menor', plural: 'Menores', role: 'garden', size: 0.7, hp: 7, dmg: 1.4, cd: 0.8, speed: 4, carry: 0, cost: 2.78, time: 20 },
    ],
    diet: { fruta: 0.7, nectar: 1.2, follaje: 0, carne: 1.2 },
    maxPop: 200, queenHp: 1125, layTime: 1.3, upkeep: 0.006, sense: 4, trail: 1, courage: 0.8, mob: 0.02, mobMax: 0.15, night: 0.85,
    startMix: [26, 4, 5], startFood: 75,
    ability: { key: 'tejer', name: 'Tejer nido', cost: 45, cooldown: 25, target: true, help: 'Toca un arbusto cercano: las mayores unen sus hojas con seda larval.' },
  },
};
