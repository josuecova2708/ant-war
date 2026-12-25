# ART — Dirección visual de Hojarasca

**Idea:** un diorama macro del suelo de la selva, visto por alguien arrodillado con una lupa. Las hormigas son
animales de laca y resina; el suelo es húmedo, blando y oscuro. Lo brillante es siempre lo vivo.

## Cámara y luz
- Proyección ortográfica inclinada (34° desde la vertical): se lee como mapa y conserva volumen y altura.
- Una sola luz direccional (sol o luna) con mapa de sombras. Al mediodía es corta y casi blanca; al atardecer, larga y ámbar;
  de noche, azul verdosa y tenue. El cielo rellena las sombras con el tono complementario.
- Los cuerpos llevan un brillo especular estrecho (quitina) y un borde suave de luz de cielo.

## Paleta
| Uso | Color |
|-----|-------|
| Tierra húmeda | `#2e2018` → `#5a4230` |
| Musgo | `#4c6a2f` |
| Hoja viva | `#8fb544` |
| Agua | `#17474d` → `#4f9a92` |
| Hongo, crías | `#ece4cf` |
| Resina (acento de interfaz) | `#f0a93b` |
| Panel de interfaz | `#13201a` |
| Colonia del jugador | `#f0a93b` |
| Rivales | `#e0506e`, `#59a7e8`, `#b98be8` |
| Feromona de comida | `#c8e04a` |
| Feromona de ataque | `#ff5a3c` |
| Feromona de peligro | `#a778ff` |

El color nunca es la única señal: cada feromona tiene además su propio icono y su propia trama (puntos, púas, ondas).

## Formas
- **Corte de hoja:** los paneles y botones tienen dos esquinas opuestas redondeadas y dos casi rectas, como un trozo de hoja cortado.
- Nada perfectamente recto en el mundo: tallos curvos, piedras facetadas y suavizadas, hojas con nervadura.
- Hormigas anatómicas: cabeza, mesosoma, pecíolo (uno o dos nudos), gáster, seis patas de tres tramos, antenas acodadas.

## Rasgos por especie
| Especie | Silueta | Color |
|---------|---------|-------|
| Atta | cabeza en corazón, espinas en el dorso, patas largas; soldado cabezón | rojo óxido mate |
| Eciton | cuerpo alargado; soldado con cabeza clara y mandíbulas en hoz | ocre a castaño oscuro |
| Solenopsis | pequeña y compacta, dos nudos, gáster oscuro | cobre brillante |
| Paraponera | enorme, robusta, gáster cilíndrico con aguijón | negro rojizo |
| Oecophylla | esbelta, patas y antenas muy largas, gáster levantado | naranja con gáster verde |

## Animación
Marcha en trípode ligada a la distancia recorrida (las patas no patinan). Caminar, cargar (cabeza alta), pelear (cuerpo
alzado, mandíbulas rápidas), alimentar/cosechar (cabeza abajo, tamborileo de antenas) y morir (vuelco y patas encogidas)
son poses distintas.

## Distancia
Tres niveles de detalle: cerca (malla completa, brillo), medio (malla reducida), lejos (silueta simple con el color de la colonia).

## Tipografía
- **Fraunces** (variable, OFL) para títulos y nombres: orgánica, con peso.
- **Nunito Sans** (variable, OFL) para la interfaz y los textos; cifras tabulares.
