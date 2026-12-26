import { World, MAX_ANTS } from './world.ts';
import type { Colony, Command, Prey, WorldSetup } from './world.ts';
import type { Source } from './map.ts';
import { SPECIES } from './species.ts';
import { newBrain } from './ai.ts';
import { modsOf } from './perks.ts';
import type { Brain } from './ai.ts';

/**
 * Guardado exacto: tras cargar, la partida sigue paso a paso igual que si no se hubiera cortado.
 * El terreno no se guarda porque sale de la semilla; los campos de olor se recalculan.
 */
export const SAVE_VERSION = 2;
const ANTS = ['alive', 'x', 'y', 'h', 'st', 'col', 'caste', 'hp', 'load', 'loadKind', 'timer', 'cd', 'stun', 'energy', 'tk', 'tgt', 'tgen', 'gen', 'nest', 'mx', 'my', 'mem', 'side', 'ally', 'ord', 'dot', 'ox', 'oy'] as const;
const SCALARS = ['tick', 'preyId', 'winner', 'over', 'hi', 'water', 'wetAt', 'rain', 'rainLeft', 'nextRain', 'storm', 'fruitT', 'preyT', 'placeId', 'nextOmen', 'drowned'] as const;
type ColonyData = Omit<Colony, 'sp' | 'ph' | 'home' | 'fx' | 'fy' | 'brain' | 'fog' | 'mods'> & { ph: string[]; fog?: string; brain: Omit<Brain, 'route'> };
export interface SaveData {
  v: number; setup: WorldSetup; rng: number[]; scalars: Record<string, number | boolean>;
  ants: Record<string, string>; colonies: ColonyData[]; prey: Prey[]; sources: Source[];
  /** Órdenes dadas en el último paso que aún no se han aplicado. */
  commands?: Command[];
  log?: World['log'];
  wild?: { places: World['places']; omen: World['omen']; bag: World['bag'] };
}

const toText = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
const toBytes = (t: string): Uint8Array => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };

/** Rejilla dispersa: pares (ceros a saltar, cuántos valores siguen) y luego los valores. */
function packGrid(a: Float32Array): string {
  const runs: number[] = [], vals: number[] = [];
  let i = 0;
  while (i < a.length) {
    let z = i; while (z < a.length && a[z] === 0) z++;
    let e = z; while (e < a.length && a[e] !== 0) { vals.push(a[e]); e++; }
    runs.push(z - i, e - z); i = e;
  }
  const out = new Uint8Array(4 + runs.length * 4 + vals.length * 4);
  new DataView(out.buffer).setUint32(0, runs.length, true);
  out.set(new Uint8Array(new Uint32Array(runs).buffer), 4);
  out.set(new Uint8Array(new Float32Array(vals).buffer), 4 + runs.length * 4);
  return toText(out);
}
function unpackGrid(t: string, a: Float32Array): void {
  const b = toBytes(t), n = new DataView(b.buffer).getUint32(0, true), runs = new Uint32Array(b.slice(4, 4 + n * 4).buffer), vals = new Float32Array(b.slice(4 + n * 4).buffer);
  a.fill(0);
  let i = 0, q = 0;
  for (let k = 0; k < n; k += 2) { i += runs[k]; a.set(vals.subarray(q, q + runs[k + 1]), i); i += runs[k + 1]; q += runs[k + 1]; }
}

export function saveWorld(w: World): SaveData {
  const ants: Record<string, string> = {}, scalars: Record<string, number | boolean> = {};
  for (const k of ANTS) { const a = w[k].subarray(0, w.hi); ants[k] = toText(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
  for (const k of SCALARS) scalars[k] = w[k];
  const colonies = w.colonies.map((c): ColonyData => {
    const rest: Partial<Colony> = { ...c }, mind: Partial<Brain> = { ...c.brain };
    for (const k of ['sp', 'ph', 'home', 'fx', 'fy', 'brain', 'fog', 'mods'] as const) delete rest[k];
    delete mind.route;
    return { ...(structuredClone(rest) as Omit<ColonyData, 'ph' | 'brain'>), ph: c.ph.map(packGrid), fog: packGrid(c.fog), brain: mind as Omit<Brain, 'route'> };
  });
  return { v: SAVE_VERSION, setup: structuredClone(w.setup), rng: [...w.rng.s], scalars, ants, colonies, prey: structuredClone(w.prey), sources: structuredClone(w.sources), commands: structuredClone(w.commands), log: structuredClone(w.log), wild: structuredClone({ places: w.places, omen: w.omen, bag: w.bag }) };
}

export function loadWorld(d: SaveData): World {
  // Las partidas de versiones anteriores se siguen pudiendo jugar: lo que no traían toma su valor inicial.
  if (!(d.v >= 1 && d.v <= SAVE_VERSION)) throw new Error('version');
  // En las partidas del formato 1 no había niebla ni adaptaciones: se siguen jugando sin ellas.
  if (d.v < 2) { d.setup.fog = false; d.setup.plain = true; }
  const w = new World(d.setup);
  for (const k of ANTS) {
    const a = w[k];
    if (d.ants[k] === undefined) { a.fill(0); continue; }
    const b = toBytes(d.ants[k]);
    if (b.length > MAX_ANTS * a.BYTES_PER_ELEMENT) throw new Error('datos');
    a.fill(0);
    new Uint8Array(a.buffer).set(b);
  }
  d.colonies.forEach((s, i) => {
    const c = w.colonies[i], { ph, brain, fog, ...rest } = s;
    if (fog) unpackGrid(fog, c.fog);
    Object.assign(c, rest); c.sp = SPECIES[s.species];
    c.mods = modsOf(c.species, c.perks);
    c.brain = { ...newBrain(), ...brain, route: null };
    ph.forEach((t, k) => unpackGrid(t, c.ph[k]));
  });
  w.prey = d.prey; w.sources = d.sources;
  w.places = d.wild?.places ?? []; w.omen = d.wild?.omen ?? null; w.bag = d.wild?.bag ?? [];
  // El agua se fija primero en el nivel del último recálculo, para que las orillas coincidan.
  w.wetAt = -1; w.water = d.scalars.wetAt as number; w.updateWet();
  Object.assign(w, d.scalars);
  w.rng.s.set(d.rng);
  w.indexSources();
  d.colonies.forEach((s, i) => { const c = w.colonies[i]; w.computeHome(c, s.seeds); c.homeDirty = s.homeDirty; if (c.emig) w.emigField(c); c.flags.forEach((_, k) => w.warField(c, k)); if (c.strike) w.warField(c, 2); if (c.scout) w.warField(c, 3); });
  w.events.length = 0; w.commands = d.commands ?? []; w.log = d.log ?? [];
  return w;
}
