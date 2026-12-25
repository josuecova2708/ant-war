# DECISIONS

Decisiones tomadas sin consultar, con su motivo.

1. **Nombre: Hojarasca.** Palabra común en español, describe el escenario.
2. **Sin remoto.** La carpeta no era un repositorio y no hay `gh` ni remoto configurado. No creé un repositorio en GitHub ni busqué
   credenciales guardadas: publicar código en una cuenta ajena sin destino indicado no me corresponde. Hay un commit por fase en
   la rama `juego-colonias` y el texto del PR queda en `PR_BODY.md`, listo para usar.
3. **WebGL2 propio, sin motor externo.** Hacía falta animar 1000 hormigas articuladas; la pose se calcula en el shader con una instancia
   por hormiga. Además mantiene todo el arte en código del proyecto.
4. **Vista inclinada con mallas 3D** en lugar de sprites: detalle a cualquier zoom, sombras reales y luz según la hora.
5. **Trigonometría propia en la simulación.** `Math.sin` y similares pueden variar entre navegadores; se usan polinomios con operaciones
   IEEE para que la misma semilla dé la misma partida.
6. **El regreso al nido** usa un campo de olor colonial que cada hormiga lee en su posición. En la realidad combina integración de
   trayecto, visión y olor. Está anotado como simplificación en la enciclopedia.
7. **Fuentes biológicas.** Solo se citan páginas leídas o resúmenes obtenidos de Europe PMC. Lo que no se pudo verificar se omite.
8. **TypeScript 5.9** en vez de 7 por compatibilidad con typescript-eslint.
9. **Equilibrio con el coste de cría.** Los rasgos de cada especie no se tocan para igualarlas: solo se multiplica lo que cuesta criar.
   `tools/tournament.ts` con `AJUSTE=n` mueve ese coste hacia el 50 % de victorias. Las partidas que nadie decide a los 15 minutos se
   resuelven por fuerza restante (hormigas valoradas por su coste, comida y salud de la reina).
10. **IA sin frente ancho.** Probé que la IA volcara todas sus tropas al tener ventaja y que las atacantes esperaran compañía. Con las
    mismas semillas no se decidían más partidas, así que se quedó la versión simple.
11. **Un nido distinto por especie.** Tierra para Atta y Solenopsis, raíces para Paraponera, hojas cosidas para Oecophylla y una masa de
    hormigas colgantes para Eciton. Las obreras de cámara que se ven dentro son decorado: representan a las que nunca salen.
12. **Rastros más tenues al no pintar.** Tapaban el terreno. Vuelven a su intensidad al elegir una feromona.
