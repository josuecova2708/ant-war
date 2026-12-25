import type { SpeciesId } from '../sim/species.ts';

/** Texto de presentación de cada especie: mecánica de juego, no biología (esa vive en la enciclopedia). */
export const PITCH: Record<SpeciesId, { line: string; points: string[]; level: string }> = {
  atta: { line: 'Corta hojas para alimentar un hongo, y el hongo alimenta a la colonia.', level: 'Buena para empezar', points: ['El hongo da comida constante, de día y de noche.', 'Ignora la carne: vive de follaje, fruta y néctar.', 'La lluvia fuerte frena el corte de hojas.'] },
  eciton: { line: 'No tiene hogar fijo. Caza en masa y se muda con la reina a cuestas.', level: 'Difícil', points: ['Obtiene mucho más de la carne que las demás.', 'Pega más fuerte cuantas más hermanas tenga al lado.', 'De noche se vuelve lenta y ve poco.'] },
  solenopsis: { line: 'Barata, veloz para criar y capaz de cruzar el agua flotando.', level: 'Media', points: ['Cría rápido y come de todo.', 'La balsa viva abre islas y atajos que nadie más alcanza.', 'Una por una es frágil.'] },
  paraponera: { line: 'Pocas y enormes. Una sola le planta cara a una patrulla.', level: 'Media', points: ['Cada obrera carga y pelea por muchas.', 'Más activa de noche; el néctar le rinde más que a ninguna.', 'Reponer una baja cuesta caro.'] },
  oecophylla: { line: 'Teje hojas con seda y reparte la colonia en varios nidos.', level: 'Media', points: ['Cerca de sus nidos golpea más y aguanta más.', 'Cada nido nuevo guarda comida y acorta caminos.', 'La reina vive solo en el primero.'] },
};
