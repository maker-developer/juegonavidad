# Guía de diseño de Sabichoso

Vale para las dos sesiones. Si una pantalla no cumple esto, no está terminada.

## Lo que quiere Alejandro, con sus palabras

- «No me gusta lo que luce barato. Me gusta la simetría y el buen diseño caro.»
- «Cada milímetro de pantalla (…) a detalle pro.»
- «Las aplicaciones que realmente no son baratas no tienen exceso de texto explicativo.»
- «Que haya flujo de pantallas, no una pantalla infinita hasta abajo.»
- «Me encanta (…) que sobresale el icono de la pantalla abierta.» La barra de abajo se queda así.
- «Para que sea internacional no deberíamos (…) cubanizar tanto el juego.»
- «La cotorra parlante elimínala.» En la partida no sale ni habla: la de 3D es solo del inicio.

**La referencia es el inicio** (`Hogar.tsx`, `Pasos.tsx`, `Sala.tsx`). Antes de dar por buena una pantalla, ponla al lado de una captura del inicio: tienen que parecer de la misma app.

## Simetría

- **Márgenes iguales** a izquierda y derecha: 16 px.
- **Cabecera:** título centrado y, a los lados, dos huecos iguales de 46 px. En cada uno va un botón redondo o nada; nunca un botón ancho a un solo lado.
- **Cuadrículas:** casillas del mismo tamaño, en 2, 3 o 4 columnas. Si la última fila queda incompleta, se centra.
- **Lo suelto va centrado:** foto, título, número y botón comparten el mismo eje.
- **Dentro de un botón,** el icono y el texto se centran juntos.
- **Números en columna:** `font-variant-numeric: tabular-nums` y alineados entre sí.

## Medidas

| Qué | Valor |
|---|---|
| Separaciones | 4, 8, 12, 16, 24 y 32 px; ninguna otra |
| Esquinas | 14 (pequeño), 20 (botones y filas), 26 (tarjetas y botón principal), círculo |
| Botones | 46 px redondo, 56 px normal, 74 px el principal |
| Lo mínimo que se toca | 44 × 44 px |
| Letra más pequeña | 13 px |
| Contraste del texto | 4,5 a 1 o más |

- **Un solo botón principal por pantalla** (coral, `.btn.grande`). Los demás, blancos o redondos.
- **Tres letras y cada una en lo suyo:** Shrikhand para títulos, Fredoka (`--display`) para botones, nombres y números, Nunito para lo que se lee.

## Material

- **La luz viene de arriba:** un degradado del tono claro al base, una línea clara arriba (`inset 0 2px 0 #ffffff59`) y un canto abajo.
- **El canto es del mismo color, más oscuro.** Nunca gris ni negro transparente: es lo que más abarata.
- **Los botones se hunden** al tocarlos, y se nota.
- **Ninguna pantalla con fondo blanco liso.** Añil con la losa (`<Backdrop tone="anil" />`) y encima tarjetas claras o filas translúcidas (`#ffffff1c` con su línea de luz). La conversación puede ser clara, con la losa muy tenue.
- **El aro de una foto tiene luz y sombra**, nunca un borde de un solo color: `border-color: transparent; background: var(--loza)`, con el color en `--aro`. Los marcos de los trofeos están en `marcos.ts`: metal, esmalte y piedras, iluminados desde arriba a la izquierda.
- **Paleta:** tinta `#1b1540`, añil `#2b2a8c` a `#5450d8`, coral `#fb4b61`, mango `#ffc42e`, verde `#2cc67c`, azul `#2f6bff`, violeta `#7a4df0`. No se añaden colores.

## Iconos

- **Solo los de `client/src/Iconos.tsx` y `Figuras.tsx`.** Los de línea de `lucide-react` se ven pobres al lado.
- **Son piezas en 3D:** esmalte, oro y loza, con la misma luz que la mesa del inicio. Se modelan en `arte/` y el teléfono solo enseña una foto, así que no le cuestan nada. Se usan como siempre, `<Trofeo />`; si se ven a más de 55 px, con `big`.
- **También en 3D:** los ocho dibujos de «Ojo vivo», las medallas 1, 2 y 3 y los pedestales del podio (`arte/partida.py`). El pedestal son tres fotos: la tapa y el pie guardan su proporción y el cuerpo se estira.
- **Los temas** (`arte/temas.py`, `Laminas.tsx`): cada uno es una pieza en 3D sobre su color, con su cielo detrás. Una categoría nueva necesita su pieza, su color y su cielo. Mundo va ancho, y los demás de dos en dos; en apaisado y en la TV, Mundo ocupa las dos filas. Todos caben sin deslizar, también en el móvil más pequeño.
- **El que falte** se modela en `arte/iconos.py`, se hornea y se recorta (los pasos están en el `README`), y se conecta con `pieza('nombre', DibujoPlano)`. El dibujo plano es lo que ve un aparato que no abre WebP: cuadro de 48 × 48, relleno, dos o tres tonos, luz arriba a la izquierda, sin contorno.
- Los signos (volver, cerrar, más, listo) van gruesos, redondos y de un solo color.
- Nada de emojis como iconos. Los que manda la gente salen con nuestros dibujos: `<Emo>` y `<Rico>`, en `client/src/Emociones.tsx`.

## Movimiento

- **Llega con muelle** (`--muelle`, de 350 a 550 ms) **y se va rápido** (`--suave`, 200 a 300 ms). Al tocar, 90 ms.
- **Las pantallas cambian con `morph()`**, nunca de golpe.
- **Se anima lo que significa algo:** lo que acaba de llegar, lo que cambió, lo que hay que tocar. Lo demás está quieto.
- **Solo `transform` y `opacity`,** para que no se trabe en un móvil lento.
- Con `prefers-reduced-motion`, sin movimiento.

## Texto

- **Un título y un botón bastan.** Si hace falta explicarlo, primero hay que mejorar el dibujo.
- No se repite con palabras lo que ya se ve.
- Títulos de cuatro palabras o menos. Botones de una o dos.
- **Español neutro,** que entienda cualquiera que lo hable. Sin «bolá», «dale» ni «asere». Y sin marcar género: «quien», «la gente», «cada persona».

## Flujo

- **Una decisión por pantalla,** y se avanza al tocar (`useSteps()` y `<Step>` de `Pasos.tsx`).
- Si hay que bajar para ver las opciones, son dos pantallas. Solo bajan las listas: personas, mensajes, partidas.
- «Atrás» del teléfono vuelve un paso.

## Lo que se ve barato

- Fondo blanco liso con cosas sueltas arriba y media pantalla vacía.
- Iconos de línea fina.
- Sombras grises, bordes de 1 px y tarjetas sin relieve.
- Esquinas distintas en la misma pantalla.
- Textos cortados cuando hay sitio, o que casi se tocan.
- Un botón ancho a un lado y nada al otro.
- Párrafos que explican cómo se usa.
- Dos botones principales que compiten.

## Todos los estados se diseñan

Vacío (cotorra, un título y un botón), cargando (la forma de lo que viene, sin palabras), error (qué pasó y un botón), tocado, desactivado y con el nombre más largo posible.

## La mesa redonda

La de El impostor, y la de cualquier juego donde se esté sentado con los demás (`Tertulia.tsx`):

- Cada quien se ve abajo, en el medio. Los demás, a la misma distancia unos de otros por el borde, y nunca cambian de sitio.
- La mesa llena lo que hay entre la barra de arriba y la de abajo. Con el teléfono acostado, el tiempo, el micrófono y las reacciones van a la izquierda.
- La foto se mete en el borde de la mesa y el rótulo va debajo, con el nombre y los puntos. En la TV, solo el nombre: los puntos están en el ranking.
- Quien habla tiene la luz, y la luz **va** de una persona a la siguiente: no se apaga aquí para encenderse allá.
- El centro es para una sola cosa: un título de hasta tres palabras, un renglón y un botón. Si hace falta más sitio, se recogen las cartas.
- Lo que se tiene en la mano va delante de todo, grande y con la mesa a oscuras detrás.
- Las señales van en la esquina de fuera de cada foto (`.zurda` las cambia de lado): por dentro cruzan las cartas y los votos.
- Una foto apagada se oscurece con `filter`, nunca con `opacity`: se vería el borde de la mesa a través de la cara.
- Lo mide `test/corro.test.ts`: de 4 a 12 personas, en diez pantallas, nadie pisa a nadie y en el centro cabe lo que se dice.

## Estilos que no chocan
- Una mesa de cartas (`Cuadrado.tsx`): el ancho de la carta sale del sitio que quede, no de una medida fija (`--g` la mía, `--m` la del centro). Lo que se toca, a la mano; acostado, la mesa a un lado y mis cartas al otro.
- Un tablero (`Parchis.tsx`): es cuadrado y manda. Se queda con todo el ancho del teléfono (`--b`), y los dados y la celebración viven en lo que sobre debajo (`--r`); acostado y en la TV, al lado. Todo lo que va encima se mide en casillas (`em`), así que nada se descoloca al cambiar de tamaño.
- Un tablero entre dos (`Duelo.tsx`): el tablero en medio y cada persona en su lado, con su reloj; lo mío siempre abajo. Acostado, el tablero a la izquierda y todo lo demás a la derecha; en la TV, una persona a cada lado. Las piezas (`Escaque.tsx`) también se miden en casillas, y las de ajedrez son más altas que la suya: encima del tablero hay que dejar sitio para la cruz del rey.
- La sala de esos juegos (`Frente.tsx`) es la mesa ya puesta: el tablero con sus piezas, y a cada lado quien va a jugar.
- El tablero dice adónde llega una ficha solo cuando ya se tocó. Antes, nada se ilumina: en una mesa de verdad nadie te avisa.
- Todo el CSS es global y se va sumando: inicio, sala, juego, podio. Antes de estrenar una clase o un `@keyframes`, busca que no exista: `.renglon` de
  ¡Basta! descolocaba las filas del chat, y con El impostor volvió a pasar ya publicado. Entre juegos pasa igual: un `.asiento` de El impostor descolocaba la sala del dominó. Lo vigila `test/estilos.test.ts`.
- **En Safari**, lo que va dentro de una lista que se desplaza lleva `flex: none`. Si puede encoger, mide lo mismo que la pantalla y no se mueve; en Chrome sí, y no se nota.
- **Un botón que se toca con el teclado abierto** cuenta al levantar el dedo (`firm`, en `Chat.tsx`). Con el clic normal, el iPhone baja el teclado y ese toque se pierde.
- **Teles de 2020 a 2022:** una letra suelta en `display: grid` con `place-items: center` necesita `text-align: left`, o sale corrida. Y nada puede
  montarse sobre un bloque con `overflow: hidden` mientras algo se desliza dentro: desaparece.

## Antes de subir

1. Mirar capturas en 320×568, 375×667, 393×852, 844×390, 820×1180 y 1280×800.
2. Comprobar con una lista vacía, con una persona y con doce.
3. Ponerla al lado del inicio. Si se nota el salto, falta trabajo.
- **Un `<button>` no puede ser cuadrícula en teles de hace años.** La rejilla va en un `<span>` de dentro.
