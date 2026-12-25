# PLAN — Hojarasca

Juego web de estrategia sobre colonias de hormigas. Este archivo se actualiza al cerrar cada fase.

## Regla de paso
Una fase se cierra solo si `npm run check` (lint + tipos + tests + build) pasa, si la partida se jugó en Chrome real
(escritorio y tamaño celular) sin errores en consola, y si lo más flojo de las capturas se corrigió.

## Fases
| # | Contenido | Estado |
|---|-----------|--------|
| 1 | Simulación determinista, Atta contra una rival, terreno 3D, hormigas articuladas, HUD, feromonas | cerrada |
| 2 | Combate completo, castas, vista del nido, invasión y muerte de la reina | cerrada |
| 3 | Eciton, Solenopsis, Paraponera, Oecophylla y torneo de balance | cerrada |
| 4 | Biomas por semilla, lluvia y crecidas, día y noche, IA y 3 dificultades | cerrada |
| 5 | Campaña, tutorial, enciclopedia, sonido, guardado | cerrada |
| 6 | Pulido visual, rendimiento medido, celular, README | cerrada |

## Arquitectura
- `src/sim`: simulación pura (sin DOM, sin `Math.random`, sin `Date`). 20 pasos por segundo. Se ejecuta igual en Node y en el navegador.
- `src/render`: motor WebGL2 propio. Lee la simulación y nunca la modifica.
- `src/ui`: pantallas y HUD en HTML/CSS; iconos SVG escritos en código.
- `src/audio`: síntesis con Web Audio.
- `tools`: torneo de balance, capturas, medición de rendimiento.

---

# Plan de jugabilidad (rama `jugabilidad`)

Problema: el jugador influye poco y hay ratos vacíos. El arte y las animaciones no se rehacen.

| Fase | Contenido | Estado |
|---|-----------|--------|
| 0 | `tools/agency.ts`: bots con órdenes de jugador y línea base | cerrada |
| 1 | Punto de reunión, asalto, retirada, ataque por varios lados y aviso de ataques | cerrada |
| 2 | Niebla, última información vista y exploradoras dirigidas | cerrada |
| 3 | Adaptaciones: 1 de 3 al alcanzar hitos, 8 por especie | cerrada |
| 4 | Lugares neutrales, eventos anunciados y final de temporada | cerrada |
| 5 | Efecto visible de cada acción, resumen final y expedición | pendiente |

Cada fase se cierra con `npm run check`, `tools/agency.ts` y una partida en Chrome en escritorio y en tamaño celular.

## Metas contra la IA normal
| Meta | Valor |
|---|---|
| Bot pasivo | menos del 5 % de victorias |
| Bot competente | entre 60 y 75 %, la mayoría matando a la reina |
| Mediana del tramo más largo sin combate, evento ni decisión | menos de 60 s |
| Partidas que acaban antes de 15 min | más del 85 % |
| Cada especie en el torneo general | entre 42 y 58 % |

## Medidas por fase
`tools/agency.ts 20 1 900 300`: 100 partidas espejo, 20 por bot, 900 s, semillas 300 a 303. "Sin bajas" es la mediana del tramo más
largo sin bajas entre las dos colonias.

| Fase | Pasivo | Recolector | Agresivo | Agresivo a los 200 s | Competente (con reina muerta) | Sin bajas (competente) | Acaban antes de 15 min |
|---|---|---|---|---|---|---|---|
| 0 (línea base) | 4/20 | 6/20 | 0/20 | 4/20 | 6/20 (3) | 130 s | 11/20 |
| 1 | 3/20 | 7/20 | 1/20 | 3/20 | 13/40 (12) | 121 s | 38/40 |
| 2 | 8/20 | 8/20 | 0/20 | 3/20 | 7/20 (6) | 77 s | 19/20 |
| 3 | 3/20 | 5/20 | 0/20 | 1/20 | 7/20 (7) | 79 s | 19/20 |
| 4 | 0/40 | 0/40 | 0/40 | 0/40 | 56/100 (50) | 76 s | 100/100 |

Desde la fase 3 se mide también el tramo vacío: lo que pasa sin bajas, avisos, asaltos, hallazgos, adaptaciones ni eventos. Pintar
rastros no cuenta. En el competente queda en 70 s, con 3,9 elecciones por partida y una duración mediana de 5,8 min.

Estilos en la fase 3 (`tools/styles.ts 22`, 44 partidas espejo por especie, crecer contra guerra). Gana la guerra: atta 27, eciton 23,
solenopsis 28, paraponera 25, oecophylla 21. Con tan pocas partidas el margen es de unas 7 victorias.

En la fase 4 se amplió la muestra (semillas 300, 500 y, solo para el competente, 700). El tramo vacío del competente baja a 46 s, con
4,7 elecciones y 5,4 lugares tomados por partida, y la duración mediana sube a 8,2 min. Por especie, el competente gana mucho menos con
Atta (2 de 12 con las semillas 700): deja a las soldados esperando en la marca y se queda sin comida. No se ha retocado el bot.

Torneo de la fase 4 (`tools/tournament.ts 8`, semillas 3000 y 4000, 320 partidas): atta 48, eciton 56, solenopsis 53, paraponera 46,
oecophylla 47 %. Todas se deciden, con una media de 9,2 min.
