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

## Jugabilidad
23. **Por qué esperar compañía no ayudaba (revisa la 10).** `tools/asalto.ts` manda las mismas guerreras contra el mismo nido, en goteo o
    juntas. En goteo hieren a la reina entre un 0 y un 6 %; juntas, entre un 16 y un 100 %. La idea era buena, pero la prueba anterior
    esperaba donde las defensoras ya las alcanzaban, y además iban llegando de una en una. Ahora se reúnen lejos, salen en cuadrillas de
    cinco o más y marchan todas al paso de la más lenta. Las partidas de la IA con reina muerta pasan del 64 al 98 %.
24. **La marca va dentro de Ataque.** Un toque pone, mueve o quita la marca y arrastrar pinta el rastro de siempre. Así no hace falta otro
    botón en la barra. Hay dos marcas como máximo.
25. **Atacar por dos lados.** Si dos columnas entran con más de 60 grados de separación, las defensoras pegan un 40 % menos y más asaltantes
    llegan a la reina. En campo abierto, morder por la espalda hace un 35 % más de daño.
26. **Atacar un nido vacío.** La probabilidad de llegar a la reina crece cuando hay menos defensoras dentro que asaltantes.
27. **El aviso sale al reunirse la columna,** no al llegar a la puerta. Con la IA normal da unos 30 s de margen.
28. **Reinas un 50 % más resistentes y curación más lenta.** El asalto en grupo acababa las partidas en 5 minutos. La curación lenta hace que
    un asalto a medias también cuente para el siguiente.
29. **El guardado incluye las órdenes pendientes.** Faltaban, y al cargar justo después de una orden la partida se desviaba. Las partidas del
    formato 1 se siguen abriendo: lo que no traían toma su valor inicial.
30. **Los bots no se afinan.** Aprenden cada orden nueva y sus reglas quedan fijas después. En la fase 1 se corrigió un fallo del competente:
    disolvía su columna ante cualquier aviso aunque ya la tuviera lista.
31. **La niebla es la misma para la IA.** `src/sim/lore.ts` guarda qué terreno, fuentes, presas y rivales ha visto cada colonia. La IA decide con
    eso y tiene que mandar exploradoras. El recuento de una rival es el de la última vez que alguien la vio.
32. **El terreno se intuye bajo la niebla.** Tapar del todo dejaba media pantalla en negro; así se ve la forma del mapa, pero no lo que hay.
    Portada, observación y partidas del formato 1 van sin niebla.
33. **Explorar es un punto, no un rastro.** Salen cinco forrajeras, llegan, se abren en abanico y buscan por su cuenta. Solo huyen si una rival
    casi las toca: si huían al verla nunca llegaban a encontrar el nido.
34. **Fallo corregido en el guardado:** a mitad de una mudanza de legionarias, el olor del nido se recalculaba desde otra posición.
