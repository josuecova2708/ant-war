import type { SpeciesId } from './species.ts';
import type { Colony, World } from './world.ts';
import { tell } from './story.ts';

/**
 * Adaptaciones. Al alcanzar un hito la colonia elige una de tres. Cada una cambia una regla, no solo un número.
 * style 0: crecer y aguantar. style 1: guerra. La IA se inclina por un estilo al empezar.
 */
export interface Mods {
  loadSpeed: number; trailSpeed: number; trailKeep: number; carry: number; loadArmor: number; memory: number;
  meat: number; nectar: number; honey: number; brood: number; cheap: number; pop: number; larder: number;
  /** Cuánto hongo sale de cada hoja. */ compost: number; tox: number; nestDef: number; homeDmg: number; homeR: number; queen2: number; call: number;
  levy: number; guardHp: number; guardCost: number; splash: number; pin: number; dot: number; aura: number; reach: number; mob: number; raid: number;
  fan: number; march: number; float: number; night: number; dark: number; nomad: number; sight: number; camp: number;
  nestCheap: number; barracks: number; grudge: number; turf: number; prey: number; raft: number; stun: number;
}
export const NO_MODS: Mods = {
  loadSpeed: 1, trailSpeed: 1, trailKeep: 0, carry: 1, loadArmor: 1, memory: 0, meat: 1, nectar: 1, honey: 0, brood: 1, cheap: 1, pop: 0, larder: 0,
  compost: 1, tox: 0, nestDef: 1, homeDmg: 1, homeR: 0, queen2: 0, call: 0, levy: -1, guardHp: 1, guardCost: 1, splash: 0, pin: 0, dot: 0, aura: 0, reach: 0, mob: 0, raid: 1,
  fan: 0, march: 1, float: 0, night: 0, dark: 1, nomad: 0, sight: 0, camp: 0, nestCheap: 1, barracks: 0, grudge: 1, turf: 1, prey: 1, raft: 0, stun: 0,
};
export interface Perk { id: string; sp: SpeciesId; name: string; icon: string; style: 0 | 1; /** Qué cambia en la partida. */ does: string; /** De dónde sale. */ bio: string; src: string; mods: Partial<Mods> }

const P = (sp: SpeciesId, style: 0 | 1, id: string, icon: string, name: string, does: string, bio: string, src: string, mods: Partial<Mods>): Perk => ({ id, sp, style, icon, name, does, bio, src, mods });
export const PERKS: Perk[] = [
  // Cortadora
  P('atta', 0, 'caminos', 'comida', 'Caminos despejados', 'Sobre un rastro de comida corren un 45 % más, y ese rastro dura el doble.', 'Atta limpia de hojarasca sus caminos principales.', 'bochynek', { trailSpeed: 1.45, trailKeep: 0.5 }),
  P('atta', 0, 'escondites', 'hoja', 'Montones de hojas', 'Cada cortadora carga un 60 % más, y el jardín aprovecha las hojas un 40 % mejor.', 'Si la entrada se atasca dejan montones de hojas, que luego se recogen mejor que las sueltas.', 'hart', { carry: 1.6, compost: 1.4 }),
  P('atta', 0, 'gongilidias', 'hongo', 'Despensa de hongo', 'El hongo da un 50 % más de comida y cabe medio jardín más por cámara.', 'El hongo produce bultos ricos en lípidos, las gongilidias, que comen obreras y larvas.', 'khadempour', { larder: 1 }),
  P('atta', 0, 'autoestopistas', 'hormiga', 'Mínimas de escolta', 'Quien lleva hoja recibe la mitad de daño y camina un 25 % más rápido.', 'Las mínimas viajan sobre la hoja y protegen a quien la lleva.', 'yackulic', { loadArmor: 0.5, loadSpeed: 1.25 }),
  P('atta', 0, 'basurero', 'peligro', 'Basurero tóxico', 'Dentro de tu nido, las invasoras pierden vida cada segundo y tus defensoras pegan un 60 % más.', 'Los desechos acumulan patógenos; en zonas húmedas los guardan en cámaras aparte.', 'farji', { tox: 6, nestDef: 1.6 }),
  P('atta', 1, 'medias', 'ataque', 'Todas a la guerra', 'Una de cada tres cortadoras acude también a la marca de reunión.', 'En las batallas entre Atta, el grueso de la pelea lo llevan las obreras medias.', 'champer', { levy: 0.35 }),
  P('atta', 1, 'supersoldados', 'reina', 'Supersoldados', 'Menos y más duros: los soldados aguantan un 30 % más y cuestan un 40 % más.', 'En Atta laevigata, los soldados acuden más ante un vertebrado que ante otras hormigas.', 'champer', { guardHp: 1.3, guardCost: 1.4 }),
  P('atta', 1, 'chirrido', 'sonido', 'Chirrido de auxilio', 'Cuando muerden a una, las que están cerca acuden a pelear.', 'Una cortadora atrapada vibra, y las demás la buscan y la desentierran.', 'markl', { call: 13, homeDmg: 1.15, homeR: 260 }),
  // Legionaria
  P('eciton', 0, 'carriles', 'comida', 'Tres carriles', 'Las cargadas van un 40 % más rápido y las columnas no se frenan.', 'Forman carriles: las que vuelven cargadas van por el centro.', 'couzin', { loadSpeed: 1.4, march: 1.12 }),
  P('eciton', 0, 'equipos', 'mas', 'Río de presas', 'Cada presa rinde un 30 % más.', 'Una colonia puede llevar a casa más de 3.000 presas por hora.', 'couzin', { meat: 1.3 }),
  P('eciton', 0, 'guarderia', 'larva', 'Vivac templado', 'La cría se desarrolla un 30 % antes y la noche ya no las frena tanto.', 'El vivac cambia de forma y las mínimas mueven la cría para mantener el calor.', 'diamond', { brood: 1.3, night: 0.6 }),
  P('eciton', 0, 'nomada', 'emigrar', 'Siempre en marcha', 'Te puedes mudar el doble de a menudo y la reina sigue poniendo por el camino.', 'En fase nómada el vivac se muda casi cada noche.', 'diamond', { nomad: 1 }),
  P('eciton', 1, 'puentes', 'tejer', 'Puentes vivos', 'Cruzan zonas inundadas sin ahogarse. La columna y los rastros van un 25 % más rápido.', 'Enlazan sus cuerpos para salvar huecos del camino.', 'reid', { float: 1, march: 1.25, trailSpeed: 1.25 }),
  P('eciton', 1, 'abanico', 'ataque', 'Frente en abanico', 'Un asalto de doce o más cuenta como ataque por dos lados, y en él golpean un 20 % más.', 'Una incursión puede medir hasta 20 metros de ancho.', 'diamond', { fan: 1, raid: 1.2 }),
  P('eciton', 1, 'ganchos', 'candado', 'Garras con gancho', 'Sus mordidas sujetan: la rival queda clavada un instante.', 'Con los ganchos de las patas se agarran unas a otras en puentes y vivacs.', 'diamond', { pin: 0.4 }),
  P('eciton', 1, 'olfato', 'ojo', 'Mundo de olores', 'Descubren mucho más terreno, y el aviso de ataque llega antes.', 'Tienen más genes de un grupo de receptores de olor que sirven para distinguir presas.', 'mckenzie', { sight: 5, levy: 0.8 }),
  // Hormiga de fuego
  P('solenopsis', 0, 'poliginia', 'reina', 'Dos reinas', 'Si la reina cae, otra ocupa su lugar una vez.', 'Hay colonias de esta especie con muchas reinas.', 'beach', { queen2: 1 }),
  P('solenopsis', 0, 'minimas', 'larva', 'Primeras obreras', 'Las menores cuestan un 20 % menos y caben 80 hormigas más.', 'Las primeras obreras de una colonia joven son diminutas: apenas hubo alimento para criarlas.', 'beach', { cheap: 0.8, pop: 80 }),
  P('solenopsis', 0, 'flota', 'balsa', 'Flota preparada', 'La lluvia y las crecidas no les hacen daño, y la balsa sale con la mitad de espera.', 'Unidas forman una balsa que el agua no moja.', 'mlot', { float: 1, raft: 1, carry: 1.3 }),
  P('solenopsis', 0, 'territorio', 'mapa', 'Terreno propio', 'Pegan un 45 % más sobre sus rastros de comida.', 'Cada colonia defiende un territorio de forrajeo definido.', 'champer', { turf: 1.45 }),
  P('solenopsis', 1, 'abanico', 'lluvia', 'Veneno al aire', 'Las obreras rivales huyen de ellas, y las que se quedan golpean un 25 % menos.', 'Levantan el gáster, lo hacen vibrar y salpican veneno.', 'xuchen', { aura: 1 }),
  P('solenopsis', 1, 'alcaloides', 'ponzona', 'Alcaloides', 'Cada picadura sigue haciendo daño unos segundos.', 'Su veneno es sobre todo alcaloide, muy tóxico para otras hormigas.', 'xuchen', { dot: 1.6 }),
  P('solenopsis', 1, 'agarre', 'candado', 'Morder y clavar', 'Su mordida sujeta, y cada compañera cercana suma más fuerza.', 'Se agarran con las mandíbulas y hacen palanca para clavar el aguijón.', 'beach', { pin: 0.3, mob: 0.03 }),
  P('solenopsis', 1, 'torres', 'reunion', 'Campamento', 'Las que esperan en la marca se curan, y acuden más obreras.', 'Tras una riada levantan torres con sus propios cuerpos.', 'phonekeo', { camp: 1, levy: 0.55 }),
  // Hormiga bala
  P('paraponera', 0, 'gota', 'comida', 'Gota de néctar', 'El néctar rinde un 50 % más.', 'Llevan una gota entre las mandíbulas y reclutan según lo que vale la fuente.', 'fewell92', { nectar: 1.5 }),
  P('paraponera', 0, 'memoria', 'mapa', 'Memoria de ruta', 'Vuelven derechas a la última fuente, sin rastro y un 40 % más rápido.', 'Cada obrera mantiene su propia manera de buscar.', 'breed', { memory: 1 }),
  P('paraponera', 0, 'cazadora', 'peligro', 'Cazadora solitaria', 'Hacen el doble de daño a las presas y cada una rinde un 40 % más.', 'Una presa les da unas 17 veces más energía por esfuerzo que el néctar.', 'fewell96', { prey: 2, meat: 1.4 }),
  P('paraponera', 0, 'porteria', 'nido', 'Portería feroz', 'Dentro del nido y a su alrededor golpean un 50 % más.', 'Tranquilas lejos de casa, feroces al defender el nido.', 'wpara', { nestDef: 1.5, homeDmg: 1.35, homeR: 200 }),
  P('paraponera', 1, 'poneratoxina', 'ponzona', 'Poneratoxina', 'Una de cada tres picaduras paraliza, sin gastar la habilidad.', 'Inyectada en larvas de insecto, su toxina las paraliza.', 'szolajska', { stun: 0.33 }),
  P('paraponera', 1, 'arbol', 'brote', 'Guerra por el árbol', 'Casi todas las forrajeras acuden a la marca, y en el asalto golpean un 20 % más.', 'Defienden el árbol donde comen frente a colonias de cortadoras.', 'champer', { levy: 0.8, raid: 1.2 }),
  P('paraponera', 1, 'chirrido', 'sonido', 'Chirrido', 'Cuando atacan a una, las que están cerca acuden.', 'Chirrían al defender el nido.', 'wpara', { call: 17, homeDmg: 1.1, homeR: 300 }),
  P('paraponera', 1, 'noche', 'luna', 'Turno de noche', 'De noche corren y golpean un 30 % más.', 'La mayor parte sale a forrajear de noche.', 'mccluskey', { dark: 1.3 }),
  // Tejedora
  P('oecophylla', 0, 'melaza', 'comida', 'Rebaños de cochinillas', 'Cada nido de hojas da comida constante.', 'Protegen a insectos chupadores y beben la melaza que sueltan.', 'woeco', { honey: 0.14 }),
  P('oecophylla', 0, 'cadenas', 'tejer', 'Cadenas vivas', 'Tejer un nido cuesta menos de la mitad y tarda la mitad.', 'Se agarran por la cintura y tiran en cadena para juntar hojas grandes.', 'woeco', { nestCheap: 0.45 }),
  P('oecophylla', 0, 'marcas', 'mapa', 'Territorio marcado', 'La ventaja de pelear cerca de los nidos llega al doble de distancia.', 'Marcan su territorio con olor propio.', 'holldobler', { homeR: 310, homeDmg: 1.1 }),
  P('oecophylla', 0, 'tenaza', 'mas', 'Inmovilizar entre varias', 'Hacen el doble de daño a las presas y cada una rinde un 20 % más.', 'Sujetan a la presa grande por las patas y la estiran.', 'dejean', { prey: 2, meat: 1.2 }),
  P('oecophylla', 1, 'formico', 'lluvia', 'Ácido fórmico', 'Las centinelas atacan a distancia.', 'No tienen aguijón: muerden y rocían ácido en la herida.', 'woeco', { reach: 1.7 }),
  P('oecophylla', 1, 'cuarteles', 'reunion', 'Nidos cuartel', 'Las guerreras salen del nido más cercano a la marca y se curan en ella. En el asalto golpean un 20 % más.', 'En el borde del territorio hay nidos ocupados solo por obreras mayores.', 'exelis', { barracks: 1, camp: 1, raid: 1.2 }),
  P('oecophylla', 1, 'refuerzo', 'sonido', 'Rastro de alarma', 'Cuando muerden a una, las que están cerca acuden, y juntas golpean más fuerte.', 'Las patrulleras reclutan compañeras contra las intrusas.', 'woeco', { call: 11, mob: 0.03 }),
  P('oecophylla', 1, 'rencor', 'ataque', 'Vecinas odiosas', 'Pegan un 25 % más a cualquier colonia que ya les haya causado bajas.', 'Son más agresivas con las vecinas que con las desconocidas.', 'newey', { grudge: 1.25 }),
];
export const perkById = (sp: SpeciesId, id: string): Perk | undefined => PERKS.find((p) => p.sp === sp && p.id === id);

/** Puntos de cada hito. Suman el tiempo, la comida reunida, las bajas causadas, las presas y el terreno descubierto. */
export const HITOS = [95, 235, 430, 690, 1000];

export function modsOf(sp: SpeciesId, ids: string[]): Mods {
  const m: Mods = { ...NO_MODS };
  for (const id of ids) {
    const q = perkById(sp, id)?.mods ?? {};
    for (const k of Object.keys(q) as (keyof Mods)[]) {
      const v = q[k]!;
      // Los factores se multiplican; lo demás se queda con el valor mayor.
      if (NO_MODS[k] === 1) m[k] *= v; else m[k] = Math.max(m[k], v);
    }
  }
  return m;
}
/** Cuántas adaptaciones puede elegir en esta partida. En expedición son menos, porque se conservan las anteriores. */
export const picksOf = (w: World, c: Colony): number => Math.min(HITOS.length, w.setup.colonies[c.id]?.picks ?? HITOS.length);
/** Al llegar a un hito se sortean tres opciones, siempre con los dos estilos representados. */
export function offer(w: World, c: Colony): void {
  if (c.offer || c.level >= picksOf(w, c) || c.xp < HITOS[c.level]) return;
  const free = PERKS.filter((p) => p.sp === c.species && !c.perks.includes(p.id));
  for (let i = free.length - 1; i > 0; i--) { const j = w.rng.int(i + 1); [free[i], free[j]] = [free[j], free[i]]; }
  const three = free.slice(0, 3);
  if (three.every((p) => p.style === three[0].style)) { const q = free.slice(3).find((p) => p.style !== three[0].style); if (q) three[2] = q; }
  if (!three.length) return;
  c.level++;
  c.offer = three.map((p) => p.id);
  w.note('offer', c.nests[0].x, c.nests[0].y, c.id);
}
export function adapt(w: World, c: Colony, id: string): void {
  if (!c.offer?.includes(id)) return;
  c.offer = null; c.perks.push(id); c.mods = modsOf(c.species, c.perks);
  w.note('adapt', c.nests[0].x, c.nests[0].y, c.id);
  tell(w, 'cambia', c.id, -1, 0, 0, 0, id);
}
