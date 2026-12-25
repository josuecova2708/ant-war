# Hojarasca: juego de estrategia sobre colonias de hormigas

Juego web completo en TypeScript, Vite y WebGL2, sin backend ni recursos externos salvo dos tipografías libres. El jugador elige qué
castas criar y pinta feromonas; cada hormiga decide sola con información local.

![Partida](docs/juego.jpg)

## Hecho
- Simulación determinista separada del dibujo, con guardado exacto.
- Cinco especies con mecánicas propias, castas, combate, invasión del nido y muerte de la reina.
- Tres terrenos por semilla, lluvia con crecidas, día y noche, presas, y rival con tres dificultades.
- Partida rápida (hasta tres rivales), campaña de cinco capítulos, observación, tutorial jugable y enciclopedia con fuentes.
- Arte, animación, iconos, efectos y música generados por código. Vista del nido distinta por especie.
- Escritorio, móvil vertical y apaisado. Guardado local, pausa y x1, x2, x4.

## Comprobado
- `npm run check`: lint, tipos, 44 pruebas y build.
- En Chrome real, escritorio y tamaño de móvil: todas las pantallas sin errores de consola, tutorial completado con entrada real,
  guardar y continuar, finales de capítulo y un barrido que pulsa todos los botones.
- Audio medido en la salida: no satura, y con el volumen a cero queda en silencio.
- Campaña: la IA normal gana los cinco capítulos y ninguno se gana sin jugar.

## Medidas
Portátil i5-12450H con batería, Chrome 159, unas 980 hormigas, mediana de tres pasadas.

| Caso | Mapa entero | Vista de juego |
|---|---|---|
| 1080p, RTX 3050 Laptop, sin tope | 305 fps | 413 fps |
| 1080p, Intel UHD, sin tope | 58 fps | 67 fps |
| 1080p, Intel UHD, tope de 60 | 58 fps | 43 fps |
| Móvil emulado, CPU de 4 a 7 veces más lenta | 43 fps | 44 fps |

Balance en 640 partidas: entre 44,1 % y 55,1 % de victorias por especie. El detalle está en el README.

## Limitaciones
- En la gráfica integrada con batería, 1000 hormigas no mantienen 60 fps siempre. La calidad automática baja la resolución.
- Sin prueba en un teléfono físico ni en Firefox o Safari.
- Hay emparejamientos desiguales (hormiga bala 77 % contra cortadora), aunque el total por especie esté equilibrado.
- El 36 % de las partidas entre IA llega al límite de 15 minutos sin reina muerta.
- La dificultad cambia sobre todo el rendimiento de la comida de la rival (70, 100 o 125 %), no su inteligencia.
- De varios artículos citados se leyó el resumen, no el texto completo.

## Falta
- Medir en teléfonos reales y con el portátil enchufado.
- Mover la simulación a un worker para aliviar móviles lentos.
- Afinar los emparejamientos uno a uno.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
