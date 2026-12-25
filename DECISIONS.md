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
    niveles contiguos). Ahora la comida le rinde un 70, 100 o 125 % (la normal pasó al 95 % en la decisión 53). Con eso normal gana a fácil 28 de 30 y difícil a normal 23 de 30.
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
35. **La pinza se mide por las marcas.** Antes se comparaba la dirección en la boca del nido, donde todas las rutas ya se han juntado:
    fallaba en 3 de 5 semillas y la prueba solo acertaba con una. Ahora cuenta desde qué lado sale cada columna, si entran tres por cada una.
36. **Adaptaciones con datos, no con casos sueltos.** `src/sim/perks.ts` describe las 40 como cambios sobre una lista de reglas. Guardar
    solo exige los nombres elegidos. Las partidas de formatos anteriores siguen sin ellas.
37. **Cada oferta trae los dos estilos,** crecer y guerra, mientras queden de ambos.
38. **La guerra perdía contra crecer.** En la primera versión, crecer ganaba 31 de 32 en tejedoras y 27 de 32 en legionarias. La comida daba
    casi toda la experiencia, así que crecer también adelantaba las elecciones. Ahora cuentan también el tiempo, las bajas y la exploración,
    y la IA guerrera ataca con menos ventaja.
39. **Textos corregidos al comprobar las fuentes.** No se encontró respaldo para el robo de cría de Solenopsis ni para los equipos de carga
    de Eciton, y se quitaron. Cada adaptación separa el hecho real de lo que hace en el juego.
40. **La partida se detiene al elegir, pero no a mitad de un trazo.** Las cartas esperan a que se suelte el dedo y no aceptan toques durante
    un tercio de segundo.
41. **Los lugares se ganan por mayoría.** No hay que matar a nadie: cuenta quién reúne más peso dentro del círculo de piedras. Las
    guardianas pesan el doble y las bala el triple, porque son muy pocas.
42. **Mapas justos.** El árbol de néctar solo va solo en el centro si queda casi a la misma distancia de todas; si no, hay uno por lado. En una
    semilla llegaba a quedar 22 unidades más cerca de una colonia.
43. **Los eventos avisan 28 segundos antes** y cada uno pide algo distinto: ir (vuelo nupcial, cadáver), defender (arañas), apartarse (crecida)
    o apoyarse en los lugares propios (sequía). Salen de una bolsa barajada, para que no se repitan seguidos.
44. **Final de temporada.** A los 11 minutos y medio el agua entra en los nidos y cae primero la colonia más débil. Se anuncia minuto y medio antes.
    Sustituye al recuento por puntos: ninguna partida se queda sin final.
45. **Reinas más resistentes y primer asalto más tarde.** Las partidas duraban 6 minutos. Subir la vida de la reina apenas las alargaba, porque una
    vez dentro la columna ya ha ganado; lo que contaba era cuándo llega el primer asalto de la IA. En normal pasa de 340 a 430 s.
46. **La inanición quita un porcentaje de la vida de la reina.** Era una cantidad fija, y con reinas más resistentes tardaba más de tres minutos.
47. **La campaña no tiene final de temporada.** Cada capítulo ya trae su propio objetivo. Los lugares y los demás eventos sí aparecen.
48. **La crónica solo anota.** `src/sim/story.ts` guarda asaltos, entradas al nido y lugares tomados sin cambiar la partida. Los guardados
    anteriores cargan sin ella y su resumen sale con menos detalle.
49. **Una sola causa, con cifras.** El resumen de una derrota da el motivo principal y un consejo, no una lista. El momento decisivo es el mayor
    vaivén de población, y pesa más con colonias grandes: si no, señalaba escaramuzas del primer minuto.
50. **Etiquetas de rastro solo cuando interesan.** Cuántas lo siguen y qué traen se ve al pintar y durante 30 segundos. Fijas tapaban el mapa.
51. **Las que huyen dicen por qué,** con un cartel breve. Las exploradoras no cuentan: huir es parte de su trabajo.
52. **Expedición: 3, 2, 1, 1 y 1 adaptaciones por mapa y un segundo intento en todo el viaje.** Se conservan las adaptaciones, no las hormigas,
    para que cada mapa empiece como una partida normal.
53. **La IA normal cosecha al 95 %.** El bot competente ganaba el 57 % y la meta era del 60 al 75 %. Se cambió la rival y no el bot. Con semillas
    nuevas gana el 67 %.
54. **Atta: crecer no servía y la guerra arrasaba.** El hongo limitaba la comida, así que cargar más hojas no daba nada: ahora esas adaptaciones
    mejoran el jardín. El golpe en área de las supersoldados ganaba 40 de 44 partidas y se quitó; a cambio, la soldado base es más fuerte.
55. **La campaña usa lo nuevo.** El capítulo 1 pide tomar un lugar y el tutorial lo enseña. Las partidas en calma no tienen eventos.
56. **Colores de colonia sin cambios en la gráfica.** El tercero y el cuarto se confunden con algunos daltonismos. Como identifican a cada colonia
    en todo el juego, la gráfica añade formas, nombres y una tabla con las cifras.
57. **Fallo corregido en la niebla.** Con pocos fotogramas por segundo, el fundido se pasaba de largo y oscurecía terreno que sí se veía.
