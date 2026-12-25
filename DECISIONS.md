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
13. **La dificultad cambia la economía de la rival.** Que la IA decidiera más o menos a menudo casi no se notaba (57-60 % de victorias entre
    niveles contiguos). Ahora la comida le rinde un 70, 100 o 125 %. Con eso normal gana a fácil 28 de 30 y difícil a normal 23 de 30.
    Es una ventaja, no una IA más lista, y por eso la pantalla de preparación lo dice.
14. **Hasta tres rivales.** La segunda y la tercera salen de la semilla para que el mapa siga siendo reproducible.
15. **La rival del tutorial no cría.** Si crecía, quien tardaba en aprender llegaba al último paso contra una colonia imposible.
16. **Campaña sin capítulos regalados.** `tools/campaign.ts` comprueba que ninguno se gana sin jugar y que la IA normal, en el sitio de la
    jugadora, puede ganarlos todos.
17. **Fases 4 y 5 en un mismo commit.** Comparten pantallas y archivos; separarlas después habría dado un commit que nunca se probó.
18. **Resolución adaptable.** En calidad automática se mide cada segundo; si no llega a 60 imágenes por segundo y el freno es la
    gráfica, baja la resolución y luego las sombras. Si bajar no ayuda, devuelve la nitidez.
19. **Plantas ligeras de lejos.** Con el mapa entero, ocho de cada diez triángulos eran helechos y hierbas con malla de primer plano.
    Ahora tienen versión lejana, y de lejos ni hormigas ni briznas proyectan sombra.
20. **Las colonias sin futuro se extinguen.** Una reina sin obreras, cría ni comida podía aguantar para siempre y dejar la partida sin final.
21. **La IA completa el rastro antes de repasarlo.** Gastaba la feromona cerca de casa y nunca llegaba a rivales lejanas.
22. **Repetir el torneo tras cada cambio de reglas.** Cada ajuste se validó con semillas que no se usaron para ajustar.
