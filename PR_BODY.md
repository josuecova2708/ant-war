# Jugabilidad: que las decisiones del jugador cuenten

Atacar, explorar, evolucionar y disputar el mapa pasan a ser decisiones. El control sigue siendo indirecto y el arte no se rehace. Va hacia
`juego-colonias`.

## Antes y después
Partidas espejo contra la IA normal, 15 minutos como máximo, con bots que solo usan órdenes de jugador. Los bots van de 20 partidas (antes) a
40 (después), y el competente, a 100. La columna «después» usa semillas que no sirvieron para ajustar.

| | Antes | Después | Meta |
|---|---|---|---|
| Pasivo, victorias | 4 de 20 | 1 de 40 | menos del 5 % |
| Recolector | 6 de 20 | 0 de 40 | |
| Agresivo desde el inicio | 0 de 20 | 0 de 40 | |
| Agresivo desde los 200 s | 4 de 20 | 0 de 40 | |
| **Competente** | 6 de 20, 3 matando a la reina | **67 de 100, 65 matando a la reina** | 60 a 75 % |
| Tramo más largo sin bajas (competente, mediana) | 130 s | 68 s | |
| Tramo sin combate, evento ni decisión (competente, mediana) | sin medir | 46 s | menos de 60 s |
| Acaban antes de 15 min (competente) | 11 de 20 | 100 de 100 | más del 85 % |
| Duración (competente, mediana) | sin medir | 7,7 min | 8 a 12 min |
| Victorias por especie en el torneo | 44,1 a 55,1 % | 42,7 a 57,8 % | 42 a 58 % |

Dos matices sobre las metas:
- Para que el competente pasara del 57 % se bajó la cosecha de la IA normal al 95 %. Los bots no se tocaron.
- La duración mediana queda algo por debajo de los 8 minutos. En el torneo entre IA la media es de 9,4.

## Qué cambia
| | |
|---|---|
| ![Lugar tomado y columna lista](https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/lugar.jpg?raw=true) | ![Elegir una adaptación](https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/cartas.jpg?raw=true) |
| ![Rastros con su efecto](https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/rastros.jpg?raw=true) | ![Resumen de una derrota](https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/resumen.jpg?raw=true) |

<p><img src="https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/movil-lugar.jpg?raw=true" width="250" alt="Un lugar tomado, en un celular"> <img src="https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/movil-resumen.jpg?raw=true" width="250" alt="Resumen final en un celular"></p>

- **Atacar:** punto de reunión, asalto en grupo, ataque por dos lados, retirada y aviso antes de que llegue una columna rival.
- **Explorar:** niebla para el jugador y para la IA, último dato visto y exploradoras.
- **Evolucionar:** una adaptación de tres en cada hito, ocho por especie, para crecer o para la guerra.
- **Ritmo:** lugares en disputa, eventos anunciados y una gran crecida que cierra la partida.
- **Entender:** cuántas siguen cada rastro y qué traen, por qué huyen, y un resumen con gráfica, momento decisivo, causa y consejo.
- **Expedición:** cinco mapas seguidos conservando adaptaciones.
- Tutorial, campaña y enciclopedia actualizados. Las partidas guardadas con formatos anteriores siguen cargando.

![Expedición](https://github.com/josuecova2708/ant-war/blob/jugabilidad/docs/expedicion.jpg?raw=true)

## Comprobado
- `npm run check`: lint, tipos, 71 pruebas y build.
- En Chrome, en escritorio y tamaño de celular: tutorial completo con entrada real, expedición, derrota y resumen, sin errores de consola.
- Campaña: la IA normal gana los cinco capítulos y ninguno se gana sin jugar.
- Rendimiento con 1017 hormigas en Intel UHD, portátil enchufado: 79 fps con el mapa entero a 1080p y 90 en la vista de juego.

## Falta
- **Probarlo con personas.** Todo el balance sale de bots.
- Probar en un teléfono físico, Firefox y Safari.
- La cortadora es la especie más floja para el bot competente: 9 de 20, y 6 de 20 en la muestra anterior.
- Emparejamientos desiguales: la tejedora gana el 81 % a la cortadora, y la cortadora el 69 % a la legionaria.
- Los dos estilos no están igualados en todas: en partidas espejo, la guerra gana el 66 % en la cortadora y el 35 % en la legionaria.
- De varios artículos citados en la enciclopedia se leyó el resumen, no el texto completo.

Las medidas por fase están en `PLAN.md` y los motivos de cada cambio, en `DECISIONS.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
