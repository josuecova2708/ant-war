# PLAN — Hojarasca

Juego web de estrategia sobre colonias de hormigas. Este archivo se actualiza al cerrar cada fase.

## Regla de paso
Una fase se cierra solo si `npm run check` (lint + tipos + tests + build) pasa, si la partida se jugó en Chrome real
(escritorio y tamaño celular) sin errores en consola, y si lo más flojo de las capturas se corrigió.

## Fases
| # | Contenido | Estado |
|---|-----------|--------|
| 1 | Simulación determinista, Atta contra una rival, terreno 3D, hormigas articuladas, HUD, feromonas | cerrada |
| 2 | Combate completo, castas, vista del nido, invasión y muerte de la reina | en curso |
| 3 | Eciton, Solenopsis, Paraponera, Oecophylla y torneo de balance | pendiente |
| 4 | Biomas por semilla, lluvia y crecidas, día y noche, IA y 3 dificultades | pendiente |
| 5 | Campaña, tutorial, enciclopedia, sonido, guardado | pendiente |
| 6 | Pulido visual, rendimiento medido, celular, README | pendiente |

## Arquitectura prevista
- `src/sim`: simulación pura (sin DOM, sin `Math.random`, sin `Date`). 20 pasos por segundo. Se ejecuta igual en Node y en el navegador.
- `src/render`: motor WebGL2 propio. Lee la simulación y nunca la modifica.
- `src/ui`: pantallas y HUD en HTML/CSS; iconos SVG escritos en código.
- `src/audio`: síntesis con Web Audio.
- `tools`: torneo de balance, capturas, medición de rendimiento.
