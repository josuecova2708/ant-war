# Hojarasca

Juego de estrategia sobre colonias de hormigas, para el navegador. No mandas a ninguna hormiga: decides qué cría la reina y pintas
rastros de feromona. Cada obrera elige por su cuenta con lo que huele y ve a su alrededor.

![Portada del juego, con cortadoras de hojas en fila](docs/portada.jpg)

| | |
|---|---|
| ![Partida con la hormiga cortadora](docs/juego.jpg) | ![Hormigas bala contra cortadoras](docs/combate.jpg) |
| ![Interior del nido con sus cámaras](docs/nido.jpg) | ![La legionaria de noche](docs/noche.jpg) |
| ![Cuatro colonias en el mapa entero](docs/mapa.jpg) | ![Ficha de la hormiga tejedora](docs/enciclopedia.jpg) |

<p><img src="docs/movil-juego.jpg" width="270" alt="Partida en un celular"> <img src="docs/movil-campana.jpg" width="270" alt="Campaña en un celular"></p>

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
- **Tutorial** de nueve pasos sobre una partida real.
- **Partida rápida**: cinco especies, de una a tres rivales, tres dificultades, tres terrenos y semilla.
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

## Controles
| Acción | Ratón y teclado | Pantalla táctil |
|---|---|---|
| Mover la vista | Arrastrar, WASD o flechas | Arrastrar |
| Acercar | Rueda | Pellizcar |
| Mover, Comida, Ataque, Peligro, Borrar | 1 a 5 | Barra inferior |
| Pintar un rastro | Elegir feromona y arrastrar | Igual |
| Mover la vista mientras pintas | Botón derecho | Dos dedos |
| Habilidad de la especie | Q | Último botón de la barra |
| Ver el nido | N | Botón de cámaras |
| Pausa, velocidad | Espacio, + y - | Botones x1, x2, x4 |
| Menú | Esc | Botón de menú |

## Arquitectura
```
src/sim      Simulación pura: 20 pasos por segundo, sin DOM, sin Math.random ni Date
src/render   Motor WebGL2 propio: mallas, texturas y sombreadores generados por código
src/ui       Pantallas y HUD en HTML/CSS, campaña, tutorial, enciclopedia, guardado
src/audio    Efectos, ambiente y música sintetizados con Web Audio
tests        Pruebas de la simulación, el guardado, los modos y la resolución adaptable
tools        Torneo de balance, dificultad, campaña, capturas y rendimiento
```

- **Determinista.** La misma semilla y las mismas órdenes dan la misma partida. La simulación usa su propio generador aleatorio y su
  propia trigonometría, y ESLint prohíbe las funciones que podrían variar entre navegadores.
- **El dibujo solo lee.** `src/render` interpola entre dos pasos y no cambia nada. El jugador y la IA usan la misma cola de órdenes.
- **Información local.** Una hormiga lee las feromonas de su entorno, el olor de su nido y lo que tiene cerca. No conoce el mapa.
- **Hormigas articuladas.** El sombreador calcula la pose de cada una (paso trípode, antenas, mandíbulas, carga, pelea, muerte) con una
  sola instancia por hormiga y tres niveles de detalle.

Más detalle en [ART.md](ART.md) (estilo), [DECISIONS.md](DECISIONS.md) (decisiones y motivos), [PLAN.md](PLAN.md) (fases) y
[CREDITS.md](CREDITS.md) (tipografías y fuentes).

## Herramientas
```bash
node --experimental-strip-types tools/tournament.ts 8 1 900 600   # balance: semillas, dificultad, límite en s, primera semilla
node --experimental-strip-types tools/levels.ts                   # ¿la dificultad alta gana a la baja?
node --experimental-strip-types tools/campaign.ts                 # ¿se puede ganar cada capítulo?
node --experimental-strip-types tools/simbench.ts                 # coste de un paso de simulación
npx vite preview --port 5299 & node tools/bench.mjs               # fotogramas por segundo con 1000 hormigas (usa Chrome)
```

## Medidas
Equipo: portátil con Intel Core i5-12450H, 15,7 GB de RAM y Windows 11, **funcionando con batería**. Chrome 159 sin ventana, versión
compilada. Unas 980 hormigas de cuatro colonias con la simulación en marcha. Mediana de tres pasadas; entre paréntesis, las tres.

| Caso | Mapa entero | Vista de juego | De cerca |
|---|---|---|---|
| 1920x1080, NVIDIA RTX 3050 Laptop, sin tope | 305 fps (301, 305, 308) | 413 (412, 413, 413) | 454 (444, 454, 463) |
| 1920x1080, Intel UHD integrada, sin tope | 58 (24, 58, 59) | 67 (52, 67, 69) | 30 (30, 30, 65) |
| 1920x1080, Intel UHD integrada, tope de 60 | 58 (32, 58, 60) | 43 (42, 43, 59) | 49 (48, 49, 57) |
| Móvil emulado 390x844, Intel UHD, tope de 60 | 58 (55, 58, 58) | 60 (60, 60, 60) | sin medir |
| Igual, con la CPU de 4 a 7 veces más lenta | 43 (40, 43, 47) | 44 (43, 44, 52) | sin medir |

- **Con la gráfica dedicada se cumple el objetivo** de 1000 hormigas a 60 fps con mucho margen.
- **Con la integrada y batería no siempre.** Se queda cerca de 60, pero baja a ratos. La misma escena osciló entre 30 y 105 fps, así que
  parte de la diferencia es la gestión de energía del equipo. No se pudo medir enchufado.
- **No se probó en un teléfono físico.** Las filas de móvil usan el tamaño de pantalla y el freno de CPU de Chrome, con la GPU del portátil.

Balance: 640 partidas entre IA de dificultad normal, con semillas que no se usaron para ajustar. El 64 % acabó con la muerte de una reina;
el resto se decidió por fuerza restante a los 15 minutos.

| Cortadora | Legionaria | Hormiga de fuego | Hormiga bala | Tejedora |
|---|---|---|---|---|
| 47,7 % | 53,1 % | 44,1 % | 55,1 % | 50,0 % |

Hay emparejamientos desiguales: la hormiga bala gana el 77 % a la cortadora, y la cortadora el 72 % a la tejedora.

Dificultad: la IA normal gana a la fácil 28 de 30 partidas, y la difícil a la normal 23 de 30.
