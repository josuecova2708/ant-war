import type { SpeciesId } from '../sim/species.ts';

/** Solo fuentes leídas (página completa o resumen). Lo que no se pudo comprobar no está. */
export const SOURCES: Record<string, { cite: string; url: string }> = {
  sdz: { cite: 'San Diego Zoo Wildlife Alliance Library. Leafcutter Ant (Atta & Acromyrmex spp.) Fact Sheet, 2022.', url: 'https://ielc.libguides.com/sdzg/factsheets/leafcutter-ant/summary' },
  griffiths: { cite: 'Griffiths, H. M. y Hughes, W. O. H. (2010). Ecological Entomology 35: 529-537.', url: 'https://doi.org/10.1111/j.1365-2311.2010.01212.x' },
  yackulic: { cite: 'Yackulic, C. B. y Lewis, O. T. (2007). Entomologia Experimentalis et Applicata 125: 125-134.', url: 'https://doi.org/10.1111/j.1570-7458.2007.00606.x' },
  diamond: { cite: 'Diamond, S. (2005). Eciton burchellii. Animal Diversity Web, Universidad de Míchigan.', url: 'https://animaldiversity.org/accounts/Eciton_burchellii/' },
  reid: { cite: 'Reid, C. R. y cols. (2015). PNAS 112: 15113-15118.', url: 'https://doi.org/10.1073/pnas.1512241112' },
  beach: { cite: 'Beach, N. Solenopsis invicta. Animal Diversity Web, Universidad de Míchigan.', url: 'https://animaldiversity.org/accounts/Solenopsis_invicta/' },
  mlot: { cite: 'Mlot, N. J., Tovey, C. A. y Hu, D. L. (2011). PNAS 108: 7669-7673.', url: 'https://doi.org/10.1073/pnas.1016658108' },
  wpara: { cite: 'Wikipedia (en). Paraponera clavata.', url: 'https://en.wikipedia.org/wiki/Paraponera_clavata' },
  mccluskey: { cite: 'McCluskey, E. S. y Brown, W. L. (1972). Psyche 79: 335-347.', url: 'https://doi.org/10.1155/1972/25489' },
  szolajska: { cite: 'Szolajska, E. y cols. (2004). European Journal of Biochemistry 271: 2127-2136.', url: 'https://doi.org/10.1111/j.1432-1033.2004.04128.x' },
  woeco: { cite: 'Wikipedia (en). Weaver ant y Oecophylla smaragdina.', url: 'https://en.wikipedia.org/wiki/Weaver_ant' },
  holldobler: { cite: 'Hölldobler, B. y Wilson, E. O. (1977). Science 195: 900-902.', url: 'https://doi.org/10.1126/science.841318' },
  nene: { cite: 'Nene, W. A. y cols. (2017). Crop Protection 102: 81-87.', url: 'https://doi.org/10.1016/j.cropro.2017.08.013' },
  zollikofer: { cite: 'Zollikofer, C. P. E. (1994). Journal of Experimental Biology 192: 95-106.', url: 'https://doi.org/10.1242/jeb.192.1.95' },
  bochynek: { cite: 'Bochynek, T. y cols. (2019). Proceedings of the Royal Society B 286: 20182539.', url: 'https://doi.org/10.1098/rspb.2018.2539' },
  hart: { cite: 'Hart, A. G. y Ratnieks, F. L. W. (2000). Animal Behaviour 59: 587-591.', url: 'https://doi.org/10.1006/anbe.1999.1332' },
  khadempour: { cite: 'Khadempour, L. y cols. (2021). mSystems 6: e01307-20.', url: 'https://doi.org/10.1128/msystems.01307-20' },
  farji: { cite: 'Farji-Brener, A. G. y cols. (2016). Proceedings of the Royal Society B 283: 20160625.', url: 'https://doi.org/10.1098/rspb.2016.0625' },
  champer: { cite: 'Champer, J. y Schlenoff, D. (2024). Journal of Insect Science 24: 25.', url: 'https://doi.org/10.1093/jisesa/ieae064' },
  markl: { cite: 'Markl, H. (1965). Science 149: 1392-1393.', url: 'https://doi.org/10.1126/science.149.3690.1392' },
  couzin: { cite: 'Couzin, I. D. y Franks, N. R. (2003). Proceedings of the Royal Society B 270: 139-146.', url: 'https://doi.org/10.1098/rspb.2002.2210' },
  mckenzie: { cite: 'McKenzie, S. K. y cols. (2021). Molecular Ecology 30: 6627-6641.', url: 'https://doi.org/10.1111/mec.16198' },
  xuchen: { cite: 'Xu, G. y Chen, L. (2023). Toxins 15: 439.', url: 'https://doi.org/10.3390/toxins15070439' },
  phonekeo: { cite: 'Phonekeo, S. y cols. (2017). Royal Society Open Science 4: 170475.', url: 'https://doi.org/10.1098/rsos.170475' },
  fewell92: { cite: 'Fewell, J. H. y cols. (1992). Oecologia 92: 542-547.', url: 'https://doi.org/10.1007/bf00317846' },
  fewell96: { cite: 'Fewell, J. H. y cols. (1996). Oecologia 105: 419-427.', url: 'https://doi.org/10.1007/bf00330003' },
  breed: { cite: 'Breed, M. D. y cols. (1996). Journal of Insect Behavior 9: 673-682.', url: 'https://doi.org/10.1007/bf02213548' },
  dejean: { cite: 'Dejean, A. y cols. (2025). Insect Science 32: 1096-1118.', url: 'https://doi.org/10.1111/1744-7917.13461' },
  exelis: { cite: 'Exélis, M. P. y cols. (2025). PLOS ONE 20: e0326030.', url: 'https://doi.org/10.1371/journal.pone.0326030' },
  newey: { cite: 'Newey, P. S. y cols. (2010). Ecology 91: 2366-2372.', url: 'https://doi.org/10.1890/09-0561.1' },
  tuma: { cite: 'Tuma, J., Eggleton, P. y Fayle, T. M. (2020). Biological Reviews 95: 555-572.', url: 'https://doi.org/10.1111/brv.12577' },
  bluthgen: { cite: 'Blüthgen, N. y cols. (2000). Oecologia 125: 229-240.', url: 'https://doi.org/10.1007/s004420000449' },
  camargo: { cite: 'Camargo, R. S. y cols. (2026). Scientific Reports 16: 22294.', url: 'https://doi.org/10.1038/s41598-026-51306-3' },
  robinson: { cite: 'Robinson, E. J. H. y cols. (2005). Nature 438: 442.', url: 'https://doi.org/10.1038/438442a' },
};

export interface Fact { t: string; s: string[] }
export interface Entry { key: SpeciesId | 'comun'; intro: string; real: Fact[]; game: string[] }

export const CODEX: Entry[] = [
  {
    key: 'atta', intro: 'Agricultora. No se come las hojas que corta: son el abono de su cultivo.',
    real: [
      { t: 'Con los trozos de hoja cultiva un hongo, Leucoagaricus gongylophorus, y come los gongilidios, unos bultos nutritivos que este produce.', s: ['sdz'] },
      { t: 'Una colonia madura llega a millones de obreras. Una sola reina puede tener más de cinco millones.', s: ['sdz'] },
      { t: 'La reina puede vivir entre 10 y 20 años, o más.', s: ['sdz'] },
      { t: 'Las obreras más pequeñas viajan montadas en los trozos de hoja y alejan a las moscas parásitas.', s: ['sdz'] },
      { t: 'Esas pasajeras también reducen los microbios que llegarían al jardín.', s: ['griffiths'] },
      { t: 'En Atta cephalotes hay más pasajeras de noche que de día.', s: ['yackulic'] },
      { t: 'Separa los desechos en cámaras propias y mantiene despejados sus caminos.', s: ['sdz'] },
    ],
    game: ['La colonia tiene un máximo de 230 hormigas, no millones.', 'Una hoja se vuelve comida en segundos. El cultivo real tarda mucho más.', 'Abrir un jardín es una orden que se paga con comida.', 'Verás mínimas montadas en las hojas, pero es un detalle visual: aquí no hay moscas ni microbios que combatir.'],
  },
  {
    key: 'eciton', intro: 'Nómada. Su nido está hecho de ella misma: miles de obreras enganchadas por las patas.',
    real: [
      { t: 'El vivac es un nido temporal formado por los cuerpos de las obreras, que se sujetan con los ganchos de sus patas.', s: ['diamond'] },
      { t: 'Alterna unos 20 días de fase sedentaria con unos 15 de fase nómada.', s: ['diamond'] },
      { t: 'Una incursión puede medir hasta 20 metros de ancho y 200 de largo.', s: ['diamond'] },
      { t: 'Las colonias van de 100.000 a 2.000.000 de individuos.', s: ['diamond'] },
      { t: 'Es casi ciega y caza de día: tarántulas, escorpiones, escarabajos, cucarachas y saltamontes.', s: ['diamond'] },
      { t: 'Tiende puentes vivos sobre los huecos del camino y los alarga, ensancha y mueve según el tráfico.', s: ['reid'] },
    ],
    game: ['El ciclo de 35 días se reduce a 45 segundos de reposo tras cada mudanza.', 'Los puentes vivos son una adaptación y sirven para cruzar agua. Sin ella, rodea los obstáculos.', 'Puede comer algo de fruta para que una mala racha de caza no la condene.', 'La ceguera se representa con un radio de percepción corto y mucho peso del rastro.'],
  },
  {
    key: 'solenopsis', intro: 'Hormiga de fuego. Cuando el agua sube, la colonia se convierte en su propia barca.',
    real: [
      { t: 'En una inundación las obreras se enlazan en una balsa que puede flotar durante días.', s: ['mlot'] },
      { t: 'Unidas repelen el agua mejor que por separado: una hormiga sola tiene dificultades para mantenerse a flote.', s: ['mlot'] },
      { t: 'En la balsa, la reina y la cría viajan en el centro.', s: ['beach'] },
      { t: 'La colonia puede llegar a 500.000 obreras.', s: ['beach'] },
      { t: 'La reina pone unos 800 huevos al día de media, con un máximo cercano a 1000.', s: ['beach'] },
      { t: 'Las obreras miden entre 2 y 6 milímetros. Es originaria de Sudamérica.', s: ['beach'] },
    ],
    game: ['La balsa lleva 26 obreras como máximo y la reina se queda en casa.', 'La balsa va y viene a una orilla elegida. La real deriva con la corriente.', 'Cada colonia empieza con una sola reina. La segunda es una adaptación.', 'Sorprendida por la crecida, una obrera sola pierde salud poco a poco.'],
  },
  {
    key: 'paraponera', intro: 'Hormiga bala. Colonias pequeñas de obreras enormes con una picadura legendaria.',
    real: [
      { t: 'Las obreras miden entre 18 y 30 milímetros.', s: ['wpara'] },
      { t: 'La colonia tiene varios cientos de individuos y suele anidar al pie de un árbol.', s: ['wpara'] },
      { t: 'Su picadura ocupa el nivel más alto del índice de Schmidt, por encima de 4.', s: ['wpara'] },
      { t: 'Su veneno contiene poneratoxina, un péptido pequeño que paralizó larvas de insecto en el laboratorio.', s: ['szolajska'] },
      { t: 'El néctar es lo que más a menudo lleva al nido.', s: ['wpara'] },
      { t: 'En la isla de Barro Colorado salían al anochecer y buscaban comida hasta el amanecer.', s: ['mccluskey'] },
    ],
    game: ['Las guardianas son un oficio inventado: en la naturaleza las obreras no forman castas distintas.', 'La ponzoña que paraliza durante 15 segundos es una exageración.', 'El máximo es de 64 hormigas para que cada una pese en la partida.', 'De noche gana algo de velocidad en vez de dejar de salir durante el día.'],
  },
  {
    key: 'oecophylla', intro: 'Tejedora. Dobla hojas vivas entre muchas y las cose con la seda de sus larvas.',
    real: [
      { t: 'Las obreras juntan los bordes de las hojas formando cadenas vivas y los pegan con la seda que sueltan las larvas.', s: ['woeco'] },
      { t: 'Una colonia puede ocupar más de cien nidos y superar el medio millón de obreras. Se documentó una con 151 nidos en 12 árboles.', s: ['woeco'] },
      { t: 'Hay una sola reina, y vive en uno de esos nidos. También ocurre en su pariente africana, Oecophylla longinoda, que reparte la colonia en cientos.', s: ['woeco', 'nene'] },
      { t: 'Hay dos tamaños de obrera: las mayores miden de 8 a 10 milímetros y las menores, cerca de la mitad.', s: ['woeco'] },
      { t: 'No tiene un aguijón útil: muerde y rocía ácido fórmico.', s: ['woeco'] },
      { t: 'La pariente africana recluta refuerzos con un rastro químico cuando el combate se alarga.', s: ['holldobler'] },
      { t: 'En China se usaba para proteger frutales ya en el año 304.', s: ['woeco'] },
    ],
    game: ['La colonia llega a seis nidos, en arbustos y no en copas de árboles.', 'Las centinelas son un oficio inventado: en la naturaleza ese trabajo es de las mayores.', 'Tejer un nido lleva segundos.', 'La ventaja cerca del nido resume la defensa del territorio en un solo bono.'],
  },
  {
    key: 'comun', intro: 'Lo que comparten las cinco y lo que el juego recorta para caber en una partida.',
    real: [
      { t: 'Caminan en trípode: apoyan tres patas mientras mueven las otras tres. Se midió en doce especies.', s: ['zollikofer'] },
      { t: 'Algunas hormigas usan señales negativas. La hormiga faraón marca con un repelente los ramales que no llevan a nada.', s: ['robinson'] },
      { t: 'La depredación es la relación más extendida entre hormigas y termitas. Muchas especies generalistas las cazan cuando se les presenta la ocasión.', s: ['tuma'] },
      { t: 'En el dosel de una selva del Orinoco, los néctares de fuera de las flores y la melaza de insectos chupadores iban de la mano con la abundancia de hormigas. La melaza de cada árbol solía quedar en manos de una sola colonia.', s: ['bluthgen'] },
      { t: 'Fundar una colonia sale mal casi siempre. De 300 nidos de una cortadora marcados tras un vuelo nupcial en terreno abierto, a los cuatro meses seguían activos 30. En una zona con sombra, 135 de otros 300.', s: ['camargo'] },
    ],
    game: ['Las cinco especies no comparten territorio. El juego las reúne.', 'Los lugares se ganan por mayoría dentro de un círculo de piedras. El árbol de néctar que hace correr más a toda la colonia es un invento.', 'Los eventos se anuncian con 28 segundos y se turnan. En la selva nadie avisa.', 'La gran crecida cierra la partida a los once minutos y medio. Ninguna de las cinco vive una sola temporada.', 'Las etiquetas de los rastros y los motivos de huida son para quien juega. Cada hormiga solo nota lo que tiene cerca.', 'Cada hormiga decide con lo que percibe a su alrededor. No hay una orden que llegue a todas.', 'Para volver al nido siguen un olor colonial que crece al acercarse. Las hormigas reales combinan memoria del trayecto, vista y olor.', 'Un día dura 4 minutos y 20 segundos, y una obrera nace en menos de un minuto.', 'Los tamaños entre especies están comprimidos: la diferencia real es mayor.', 'La feromona de peligro repele a todas por igual. Es una idea inspirada en la señal negativa de la hormiga faraón.'],
  },
];
