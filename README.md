# Hojarasca

Juego de estrategia sobre colonias de hormigas, para el navegador. No mandas a ninguna hormiga: decides qué cría la reina, pintas rastros
de feromona, marcas dónde reunir a las guerreras y eliges cómo evoluciona la colonia. Cada obrera decide por su cuenta con lo que huele y
ve a su alrededor.

![Portada del juego, con cortadoras de hojas en fila](docs/portada.jpg)

| | |
|---|---|
| ![Partida con la hormiga cortadora](docs/juego.jpg) | ![Hormigas bala contra cortadoras](docs/combate.jpg) |
| ![Interior del nido con sus cámaras](docs/nido.jpg) | ![La legionaria de noche](docs/noche.jpg) |
| ![Cuatro colonias en el mapa entero](docs/mapa.jpg) | ![Ficha de la hormiga tejedora](docs/enciclopedia.jpg) |
| ![Rastros con las hormigas que los siguen y lo que traen](docs/rastros.jpg) | ![Un lugar tomado, con la columna lista para asaltar](docs/lugar.jpg) |
| ![Tres adaptaciones a elegir](docs/cartas.jpg) | ![Resumen de una derrota, con gráfica, causa y consejo](docs/resumen.jpg) |

<p><img src="docs/movil-juego.jpg" width="270" alt="Partida en un celular"> <img src="docs/movil-lugar.jpg" width="270" alt="Un lugar tomado, en un celular"> <img src="docs/movil-resumen.jpg" width="270" alt="Resumen final en un celular"></p>

## Cómo ejecutarlo
Hace falta Node 22.12 o posterior y un navegador con WebGL2.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # versión final en dist/
npm run preview    # sirve dist/
npm run check      # lint, tipos, pruebas y build
```

Todo corre en el navegador. No hay servidor, cuentas ni claves, y la partida se guarda en `localStorage`.

## Qué se puede jugar
- **Tutorial** de trece pasos sobre una partida real.
- **Partida rápida**: cinco especies, de una a tres rivales, tres dificultades, tres terrenos y semilla.
- **Expedición**: cinco mapas seguidos, cada vez más difíciles, conservando las adaptaciones. Hay un segundo intento en todo el viaje.
- **Campaña** de cinco capítulos, uno por especie.
- **Observar**: hasta cuatro colonias de la IA, sin jugador.
- **Enciclopedia** con datos reales y sus fuentes, separados de lo que el juego simplifica.

| Especie | Lo que la hace distinta |
|---|---|
| Cortadora (*Atta cephalotes*) | Corta hojas y cultiva el hongo del que come. Más jardines, más comida. |
| Legionaria (*Eciton burchellii*) | Su vivac se muda. Caza en masa y necesita seguir a las presas. |
| Hormiga de fuego (*Solenopsis invicta*) | Barata y numerosa. Cruza el agua en balsas vivas. |
| Hormiga bala (*Paraponera clavata*) | Pocas y muy fuertes. Su ponzoña paraliza. |
| Tejedora (*Oecophylla smaragdina*) | Cose varios nidos de hojas y pelea mejor cerca de ellos. |

### Qué se decide en una partida
- **Atacar.** Una marca reúne a las guerreras. Cuando hay bastantes, se asalta o se disuelve. Atacar por dos lados debilita la defensa.
- **Explorar.** El mapa empieza con niebla. Las exploradoras descubren comida, presas y nidos; lo visto queda como último dato conocido.
- **Evolucionar.** En cada hito se elige una de tres adaptaciones. Hay ocho por especie, unas para crecer y otras para la guerra.
- **Disputar lugares.** Los termiteros y los árboles de néctar dan comida y una ventaja a quien tenga más hormigas dentro.
- **Prepararse.** Los eventos (vuelo nupcial, arañas, sequía, crecida, cadáver) se avisan 28 segundos antes. A los 11 minutos y medio llega la
  gran crecida, que cierra la partida.

Al terminar, un resumen muestra la población de cada colonia, el momento decisivo y, si se perdió, una causa con sus cifras y un consejo.

## Controles
| Acción | Ratón y teclado | Pantalla táctil |
|---|---|---|
| Mover la vista | Arrastrar, WASD o flechas | Arrastrar |
| Acercar | Rueda | Pellizcar |
| Mover, Comida, Ataque, Peligro, Explorar, Borrar | 1 a 6 | Barra inferior |
| Pintar un rastro | Elegir feromona y arrastrar | Igual |
| Reunir guerreras | Ataque y un toque en el mapa | Igual |
| Asaltar, disolver o retirar | E, R | Botones sobre la barra |
| Mandar exploradoras | Explorar y un toque en el mapa | Igual |
| Mover la vista mientras pintas | Botón derecho | Dos dedos |
| Habilidad de la especie | Q | Último botón de la barra |
| Ver el nido | N | Botón de cámaras |
| Pausa, velocidad | Espacio, + y - | Botones x1, x2, x4 |
| Menú | Esc | Botón de menú |

## Arquitectura
```
src/sim      Simulación pura: 20 pasos por segundo, sin DOM, sin Math.random ni Date
src/render   Motor WebGL2 propio: mallas, texturas y sombreadores generados por código
src/ui       Pantallas y HUD en HTML/CSS, campaña, expedición, tutorial, resumen, enciclopedia, guardado
src/audio    Efectos, ambiente y música sintetizados con Web Audio
tests        Pruebas de la simulación, el guardado, los modos y la resolución adaptable
tools        Bots con órdenes de jugador, torneo, dificultad, campaña, expedición, capturas y rendimiento
```

- **Determinista.** La misma semilla y las mismas órdenes dan la misma partida. La simulación usa su propio generador aleatorio y su
  propia trigonometría, y ESLint prohíbe las funciones que podrían variar entre navegadores.
- **El dibujo solo lee.** `src/render` interpola entre dos pasos y no cambia nada. El jugador y la IA usan la misma cola de órdenes.
- **Información local.** Una hormiga lee las feromonas de su entorno, el olor de su nido y lo que tiene cerca. No conoce el mapa. La IA
  tampoco: juega con la misma niebla que el jugador.
- **El resumen no influye.** La crónica de la partida solo anota; quitarla no cambia ningún resultado.
- **Hormigas articuladas.** El sombreador calcula la pose de cada una (paso trípode, antenas, mandíbulas, carga, pelea, muerte) con una
  sola instancia por hormiga y tres niveles de detalle.

Más detalle en [ART.md](ART.md) (estilo), [DECISIONS.md](DECISIONS.md) (decisiones y motivos), [PLAN.md](PLAN.md) (fases) y
[CREDITS.md](CREDITS.md) (tipografías y fuentes).

## Herramientas
```bash
node --experimental-strip-types tools/agency.ts 40 1 900 300       # ¿cuánto influye quien juega? partidas por bot, dificultad, límite, semilla
node --experimental-strip-types tools/styles.ts 40                # crecer contra guerra en cada especie
node --experimental-strip-types tools/expedition.ts               # hasta dónde llega el bot competente en la expedición
node --experimental-strip-types tools/tournament.ts 8 1 900 600   # balance: semillas, dificultad, límite en s, primera semilla
node --experimental-strip-types tools/levels.ts                   # ¿la dificultad alta gana a la baja?
node --experimental-strip-types tools/campaign.ts                 # ¿se puede ganar cada capítulo?
node --experimental-strip-types tools/simbench.ts                 # coste de un paso de simulación
npx vite preview --port 5299 & node tools/bench.mjs               # fotogramas por segundo con 1000 hormigas (usa Chrome)
```

## Medidas
### Rendimiento
Portátil con Intel Core i5-12450H, 15,7 GB de RAM y Windows 11, **enchufado**. Chrome 159 sin ventana, versión compilada, 1017 hormigas de
cuatro colonias con la simulación en marcha, gráfica integrada Intel UHD. Mediana de tres pasadas, que apenas variaron.

| Caso | Mapa entero | Vista de juego | De cerca |
|---|---|---|---|
| 1920x1080, sin tope | 79 fps | 90 | 107 |
| Móvil emulado 390x844, tope de la pantalla (144) | 144 | 144 | sin medir |
| Igual, con la CPU unas 2,3 veces más lenta | 144 | 144 | sin medir |

- El 1 % de fotogramas más lentos baja a 40 fps con el mapa entero en 1080p.
- Con batería va peor: antes de los cambios de jugabilidad, la misma gráfica daba 58 fps en el mapa entero y bajaba a ratos.
- **No se probó en un teléfono físico.** Las filas de móvil usan el tamaño de pantalla y el freno de CPU de Chrome, con la GPU del portátil.

### Cuánto influye quien juega
Partidas espejo contra la IA normal, con bots que solo usan órdenes de jugador (`tools/agency.ts`). Semillas que no se usaron para ajustar.

| Bot | Victorias |
|---|---|
| Pasivo | 1 de 40 |
| Recolector, agresivo, agresivo desde los 200 s | 0 de 40 cada uno |
| Competente: explora, elige adaptaciones y ataca en grupo | 67 de 100, 65 matando a la reina |

Todas acaban antes de 15 minutos, con una mediana de 7,7 en el competente. Son bots, no personas.

### Balance
480 partidas entre IA de dificultad normal, con semillas que no se usaron para ajustar. Todas se deciden, en 9,4 minutos de media.

| Cortadora | Legionaria | Hormiga de fuego | Hormiga bala | Tejedora |
|---|---|---|---|---|
| 43,3 % | 42,7 % | 51,0 % | 55,2 % | 57,8 % |

Hay emparejamientos desiguales: la tejedora gana el 81 % a la cortadora, y la cortadora el 69 % a la legionaria.

Dificultad: la IA normal gana a la fácil 29 de 30 partidas, y la difícil a la normal 26 de 30.
