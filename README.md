# Sabichoso

Juego de preguntas, apuestas, robos y dados para 2 a 12 personas, cada una desde su móvil y en tiempo real.

## Jugar
1. Alguien crea la sala y comparte el código, el enlace o el QR.
2. Los demás entran con su nombre y su foto. Para la TV: abre la web y toca **Esta pantalla es la TV**, o entra a `/tv`.
   Con una TV conectada, ella enseña el tablero a pantalla completa y los móviles quedan como mandos.
3. El anfitrión 👑 elige de qué son las preguntas (Mundo, Cine, Series, Deportes, Música, Cuba o Mezcla) y la duración, y empieza. En el menú ☰ puede pausar, anular una pregunta o ir a la final.

## Si falta gente

Siempre se juega con personas: hacen falta dos, y cuatro en El impostor. Vale igual para todos los juegos.

| Qué pasa | Qué hace el juego |
|---|---|
| Alguien abandona | Pierde y sale de la sala. Los demás siguen, y en el final se ve que se fue |
| Se queda una sola persona | Gana, sin seguir jugando. Por parejas, gana la que quede |
| En El impostor quedan dos | Se acaba, porque no se puede jugar. Gana quien lleve más puntos y, con los mismos, empatan |
| Alguien pierde la señal | Se le guarda el sitio 3 minutos. Si no vuelve, es como si abandonara |
| Sin esa persona no se puede seguir | La partida se para y se la espera 1 minuto, con la cuenta a la vista. Quien manda en la sala puede esperar más |
| Alguien vuelve después de perder | Entra otra vez con los puntos de quien menos tenga: irse no da ventaja |
| Quien manda saca a alguien | No se le cuenta como derrota |
| Se va quien manda | Pasa a mandar otra persona |

Quién se va y cuándo lo decide `server/game.ts` (`muster`, `part`, `end`); lo que se ve está en `client/src/Ausencias.tsx`. Si alguien sale sin señal,
el teléfono guarda la despedida y la manda en cuanto pueda (`farewell`, en `net.ts`). Lo prueba `test/abandono.test.ts`.

## El tablero y los minijuegos
- 32 casillas: regalo, carbón, robo, escudo, doble, cambio, cohete, duelo, cárcel, carta sorpresa (10 cartas), fiesta y seguros.
- Lo que se pierde va al **bote**; quien completa la vuelta gana 200 y se lo lleva.
- Siete minijuegos para todos: relámpago, ¿quién es más probable?, reflejos, a ojo, la bomba, ojo vivo y la minoría gana. Salen en la
  casilla de fiesta y también **de repente**, si llevan varios turnos sin ninguno. El duelo es entre dos, y los demás apoyan a alguien.
- Los textos y las cartas están en `server/party.ts`; el orden de las casillas, en `shared/types.ts` (`BOARD`).

## Correrlo en una laptop (sin internet, solo con el wifi de la casa)
Hace falta Node 22. La primera vez necesita internet para instalar.

```
npm install
npm run build
npm start
```

La consola muestra la dirección que hay que abrir en los móviles.

- **Puntos por rapidez** (`shared/puntos.ts`): hay unos segundos de calma para leer y pensar, más largos si la pregunta es larga o difícil. Después
  los puntos bajan parejo hasta la mitad, en el segundo 15. El robo vale siempre la mitad: 5 segundos para pulsar y 5 para responder.

## Añadir preguntas
Cada paquete es una carpeta de `server/questions` (`mundo`, `cine`, `series`, `deportes`, `musica`, `cuba`), y Mezcla los usa todos.
Cada `.txt` es un tema, con una pregunta por línea. La primera respuesta es la correcta:

```
dificultad(1-3)|pregunta|correcta|incorrecta|incorrecta|incorrecta
```

Un paquete nuevo necesita su carpeta con seis temas o más y unas 40 preguntas por nivel, su nombre en `PACKS` (`shared/types.ts`),
sus frases para los minijuegos en `OWN` (`server/party.ts`) y su dibujo (`DISENO.md`). Las pruebas avisan de lo que falte.

## ¡Basta!
Sale una letra con el dado y hay seis casillas: nombre, animal, lugar, comida, cosa y una sorpresa que cambia. Quien las llena grita
¡Basta! y se cierra la hoja de todos. Se juega sin límite, sin repetir letra hasta que salen todas: al cerrar cada una, quien manda en la sala
puede tocar **¡La última!**, y la siguiente vale el doble y lleva al podio. En la sala también se puede fijar que sean 3, 5 u 8 letras.

- **Puntos:** 200 si nadie más llenó esa casilla, 100 si tu palabra es única y 50 si se repite. Gritar suma 50 si valen las seis, y resta 50
  por cada una que no valga.
- **Quién decide:** lo que está en la lista vale solo. Lo demás se vota, y cae si más de la mitad del resto dice que no.
- **Cómo se lee:** no importan las tildes, los espacios, el plural ni la ortografía («obeja», «ropa bieja»), y en las palabras largas se perdona
  una letra. Una palabra de verdad que no esté en la lista no se cambia por otra parecida: se vota.
- **Empates:** una palabra a la carrera, hasta tres veces.
- **Si se cae el servidor,** vuelve la misma letra y cada móvil recupera lo que tenía escrito.

La partida está en `server/basta/index.ts` y las pantallas, en `client/src/Basta.tsx`. Las palabras son los `.txt` de `server/basta/listas`:

```
# id | icono | Título | Lo que se pide | marcas
abogado/a, acróbata, actor, actriz | acarreador/a, acomodador/a
```

Son unas 30.000 palabras, con las de cada país de América Latina y las de España. Antes de «|» va lo más conocido, que es lo que el juego enseña de
ejemplo; después, todo lo demás que también vale. Añadir es escribir la palabra en la línea de su letra. `/a` añade el femenino (cocinera, presidenta,
llorona) y cuenta como la misma palabra. Marcas: `exacto` (no perdona una letra), `ambas` (el artículo es parte del nombre: La Paz
vale por la L y por la P), `sin O` (no sale con esa letra) y `con animal` (también vale lo de esa lista).

Además valen los nombres compuestos de dos conocidos (Juan Ignacio) y las preparaciones con cosas que se comen (jugo de pera, sopa de pollo con fideos).
Hay dos archivos que no se escriben a mano:

- `pueblos.txt`: 13.610 pueblos y ciudades de más de mil habitantes en los países de habla hispana, y las grandes del resto del mundo. Salen de
  [GeoNames](https://www.geonames.org) (CC BY 4.0), por el paquete `all-the-cities`. Solo valen bien escritos.
- `otras.txt`: palabras de verdad que se parecen a una de las listas, para no confundirlas con una falta. Salen de `an-array-of-spanish-words` (MIT) y
  `wordfreq` (Apache 2.0; datos CC BY-SA 4.0).

### Añadir otro juego
Cada juego tiene su carpeta en `server` y su pantalla en `client/src`; `room.game` dice cuál se juega. La sala, el ranking, la TV, el chat, el podio,
las reconexiones, los abandonos y la copia de respaldo son los mismos para todos. Se añade su losa en «¿A qué jugamos?» (`Hogar.tsx`), sus láminas en `Reglas.tsx` y lo que cuenta en las estadísticas (abajo, en «Estadísticas, tabla, crónica y marcos»).

Cumple `Engine` (`server/mesa.ts`). Para que alguien pueda irse a media partida le bastan tres cosas: `left(id)`, que sigue sin esa persona, y `least` y `camps`, que dicen
cuántos bandos hacen falta y cuántos quedan. Si tiene cabecera propia, se apunta en `hoja.css` donde pone `data-parada`: así el menú y el micrófono siguen a mano mientras se espera a alguien.

## El impostor

De 4 a 12 personas, y **se juega hablando: nadie escribe nada**. Todas reciben la misma palabra menos el impostor, que solo sabe la
categoría; desde 8 hay dos, y se conocen. La pantalla es una mesa redonda: cada quien se ve abajo, y a los demás donde estarían si se
sentaran juntos. Nadie cambia de sitio en toda la partida.

1. **La carta.** Llega boca abajo, se toca, se mira y se deja delante. Se puede volver a levantar; se tapa sola a los tres segundos.
2. **Las pistas.** Cada quien dice una palabra en voz alta, en dos vueltas. La luz corre de una persona a la siguiente. Si se le va la
   señal en su turno, se le esperan seis segundos.
3. **La votación.** Se discute con todos los micrófonos abiertos y se señala tocando una foto. Los votos cruzan la mesa a la vez: cae
   quien tenga más y, si hay empate en el corte, se escapa.
4. **La última oportunidad.** Quien cae dice qué palabra era. La palabra se enseña y quienes la sabían tocan Sí o No; en la duda, a su favor.

Se juega sin límite: al cerrar cada ronda, quien manda en la sala puede tocar **¡La última!**, y la siguiente vale el doble y lleva al podio.
En la sala también se puede fijar que sean 3, 5 u 8 rondas. Con un televisor, la mesa se ve allí y cada teléfono sigue con la suya.

| Qué | Puntos |
|---|---|
| Señalar a un impostor | 100 |
| Ser impostor y que no te descubran | 300 |
| Caer y adivinar la palabra (quien votó bien no suma) | 200 |

La partida está en `server/impostor/index.ts` y las cartas, los votos y el centro, en `client/src/Impostor.tsx`. La mesa es aparte, por si otro
juego la quiere: `corro.ts` calcula dónde se sienta cada quien y cuánto sitio queda en el centro, y `Tertulia.tsx` la dibuja.
Las palabras son `server/impostor/palabras.txt`: `# Categoría|dibujo` y debajo `palabra/otro nombre/…`. El servidor nunca manda la palabra
a la TV ni al impostor antes de que acabe la ronda.

## Dominó

Con el juego de 28, hasta el doble seis. Se juega con quienes haya, hacia la derecha, a 100, 150 o 200 puntos y con siete fichas por persona.

| Personas | Cómo se juega |
|---|---|
| Dos o tres | Cada quien por su cuenta. Las fichas que sobran son el pozo |
| Cuatro | En parejas: va contigo quien se sienta enfrente. Si alguien se va, su puesto termina la mano solo y después sigue cada quien por su cuenta |
| Más de cuatro | En parejas: la que pierde deja su sitio a quienes esperan |

| Qué | Cómo |
|---|---|
| Salir | La primera mano la abre el doble más alto que haya salido; las demás, quien ganó la anterior |
| Robar o pasar | Quien no lleva roba del pozo hasta que una le sirva; sin pozo, pasa. Lo hace el juego |
| Tranque | Gana quien tenga menos puntos; en parejas, sale quien menos tenga en ella. Con empate no anota nadie |
| Puntos | Quien gana suma todas las fichas que quedaron en las manos. El pozo no cuenta |
| Premios, si se eligen | 25 por capicúa; en parejas, también por el pase de salida y por hacer pasar a los tres |

Si la partida empezó de dos o tres, quien llega después entra en la mano siguiente, con cero puntos, hasta cuatro personas.

Cada jugada tiene 25 segundos; si se acaban, el juego pone una ficha que case. A quien se quedó sin señal se le espera menos.
El servidor manda a cada persona solo sus fichas: las de los demás, y la que alguien roba, no llegan ni a la TV ni a otro móvil.

- `server/domino/index.ts` lleva la partida y `jugada.ts`, la ficha que se pone por quien no juega a tiempo. `shared/domino.ts` es lo que comparten servidor y pantalla.
- `client/src/Domino.tsx` es la mesa y el atril, donde las fichas llegan sin ordenar y nada dice cuáles sirven; `Ficha.tsx`, la ficha; `cadena.ts`, cómo se dobla la cadena para que quepa, con los dobles siempre cruzados; `Mesita.tsx`, los puestos en la sala.
- Las fichas y la madera salen de `arte/domino.py`, `arte/fichas.py` y `arte/pareja.py`.

## El cuadrado

De cartas, para juntar cuatro del mismo número. Cada quien tiene cuatro en la mano y hay cuatro en la mesa; no hay turnos: todos cambian a la vez
y cada carta es de quien la toca antes.

| Personas | Cómo se juega |
|---|---|
| Dos o tres | Cada quien por su cuenta, sin señas |
| De cuatro a doce | En parejas: va contigo quien tienes enfrente. Si son impares, una de ellas es un trío, con una sola seña para los tres |

| Qué | Cómo |
|---|---|
| La seña | Cada pareja escoge en secreto uno de seis gestos. Toda la mesa ve quién hace cada gesto, así que también sirven para despistar |
| ¡Cuadrado! | Quien junta las cuatro hace la seña y grita su pareja: un punto. Sin parejas, grita quien las tiene |
| ¡Corto! | Quien le descubre las cuatro a otra pareja la corta y se lleva el punto |
| Equivocarse | Si gritas y no era, un punto para cada rival. Si cortas y no había nada, el punto es para la pareja que cortaste |
| La mesa | Se renueva cada 8 segundos, o cada 6 y medio sin parejas. Si en 24 mesas nadie junta cuatro, se reparte otra vez |
| Ganar | Cada punto dibuja un lado. Gana quien cierra antes uno, dos o tres cuadrados, según se elija; si dos llegan a la vez, se sigue |

El servidor resuelve los cambios en el orden en que llegan. A cada persona le manda solo sus cartas y la seña de su pareja: las manos de todos se
enseñan al acabar la ronda, y a la TV no llega ninguna seña.

- `server/cuadrado/index.ts` lleva la partida y `cambio.ts`, lo que cambia por quien se fue. `shared/cuadrado.ts` es lo que comparten servidor y pantalla.
- `client/src/Cuadrado.tsx` es la mesa; `Naipe.tsx`, la carta; `Gestos.tsx`, los gestos; `Lados.tsx`, el marcador que se va cerrando; `Duplas.tsx`, las parejas en la sala.
- Los gestos salen de `arte/gestos.py` y los dibujos del juego, de `arte/cuadrado.py`.

## Parchís

El de 68 casillas y cuatro colores. Se juega con cuatro fichas o con dos, y con dos dados o con uno.

| Personas | Cómo se juega |
|---|---|
| Dos | Una enfrente de la otra, cada quien por su cuenta |
| Tres | Cada quien por su cuenta, con una casa vacía |
| Cuatro | Cada quien por su cuenta o, si se elige, en parejas: va contigo quien tienes enfrente |
| Más de cuatro | Las demás personas esperan y, en la partida siguiente, entran por quienes iban detrás |

| Qué | Cómo |
|---|---|
| Quién empieza | Cada quien tira un dado y sale el más alto; si empatan, tiran otra vez |
| Salir | Con un cinco sale una ficha, a la fuerza. También vale si los dos dados suman cinco. Si la salida está llena y hay una rival, se la come |
| Contar | Cada dado se cuenta aparte, con la misma ficha o con dos distintas |
| Comer | Quien cae sobre una rival la manda a su casa y cuenta 20 con la ficha que quiera. En las cuatro salidas y los ocho seguros no se come |
| Barrera | Dos fichas del mismo color en una casilla no dejan pasar a nadie. En una casilla caben dos |
| Repetir | Con dobles se tira otra vez, y hay que abrir la barrera propia si se puede. A los terceros, la última ficha que se movió vuelve a su casa, salvo que ya esté en su pasillo |
| Con un dado | Repite el seis, y cuenta siete si no queda ninguna en casa. Con todas en casa hay tres intentos para sacar el cinco |
| Llegar | Se entra en la meta con el número justo, y se cuentan 10 con otra ficha |
| En parejas | No se comen entre ellas. Quien mete todas las suyas sigue tirando por su pareja, y ganan juntas |
| Ganar | Gana quien mete antes todas. Los puntos son las casillas que anduvo cada quien |

El parchís no tiene un reglamento único. Estas son las reglas en que coinciden la mayoría de los que se consultaron:
[EcuRed](https://www.ecured.cu/Juego_de_Parch%C3%ADs), [Wikipedia](https://es.wikipedia.org/wiki/Parchis), [parchis.es](https://www.parchis.es/reglas-del-parchis.html),
[Masters of Games](https://www.mastersofgames.com/rules/parchis-rules-instructions-guide.htm), [Ludoteka](https://www.ludoteka.com/clasika/parchis.html) y, para las parejas,
[otra vez Ludoteka](https://www.ludoteka.com/juegos/parchis/parchis-por-parejas/1000).

Hay 15 segundos para tirar y 20 para cada ficha. Si se acaban, el juego tira o mueve la que mejor deje el tablero. Lo que no tiene elección se mueve solo.
Si alguien abandona, recoge sus fichas; en parejas, las lleva quien se queda.

- `shared/parchis.ts` es el tablero y las reglas, lo mismo para el servidor y para la pantalla. `server/parchis/index.ts` lleva la partida y `jugada.ts`, la ficha que se mueve por quien no juega a tiempo.
- `client/src/Parchis.tsx` es la mesa; `tablon.ts`, el sitio exacto de cada ficha; `Peon.tsx`, el tablero, la ficha y la cara del dado; `Rincones.tsx`, los colores en la sala.
- El tablero se mide en casillas: cada una es de 2 × 1, los brazos de 6 × 8, las casas de 7 × 7 y la meta de 4 × 4. Son las mismas medidas en `tablon.ts` y en `arte/parchis.py`: si cambia una, cambia la otra.
- `arte/parchis.py` hornea el tablero, las fichas y los dados, y `arte/parchis_corte.py` los deja como se usan. Hay cuatro tableros porque cada quien ve su color abajo a la derecha.

## Damas y ajedrez

Dos personas, un tablero en medio y un reloj cada una. Si hay más gente, espera y reta a quien gane.

| Qué | Cómo |
|---|---|
| Quién empieza | Una de las dos escoge entre dos campanas: debajo de cada una hay un peón. En la revancha cambian de color |
| El reloj | Sin reloj, salvo que en la sala se escojan 3, 5 o 10 minutos cada quien. Con cada jugada se ganan 2, 3 o 5 segundos. Si se acaba, se pierde |
| Tablas | Se ofrecen con un botón. Si no se aceptan, hay que esperar diez jugadas para insistir |
| Devolver | Cada quien puede pedir que le devuelvan su última jugada, y la otra persona dice sí o no |
| Quien espera | Quien gana se queda y quien pierde deja el sitio. Con tablas, sale quien lleva más partidas seguidas |
| Si alguien se va | Pierde. Si solo se va la señal, el reloj se para y se la espera |

Sin reloj hay 10 minutos por jugada, para que una partida no se quede colgada. Antes de tocar una pieza no se ilumina nada: al tocarla se ve adónde llega. Se juega tocando o arrastrando.

### Damas

| Qué | Clásicas, 8 × 8 | Internacionales, 10 × 10 |
|---|---|---|
| Fichas | 12 cada quien | 20 cada quien |
| Esquina derecha de cada quien | Oscura | Clara |
| Qué hay que comer | La cadena más larga. Si hay varias iguales, la que se lleve más damas | La cadena más larga |
| El peón come | Solo hacia delante | También hacia atrás |

En las dos, comer es obligado; el peón avanza de una en una y se corona si se queda en la última fila, no si pasa por ella comiendo; la dama va y come a cualquier distancia; y lo comido se quita al final, así que la misma ficha no se salta dos veces.
Se pierde sin fichas o sin poder mover. Son tablas a la tercera vez que sale la misma posición, a las 25 jugadas de cada quien solo con damas y sin comer, y en los finales que no se ganan: una dama contra tres piezas, a las 16 jugadas, y contra dos o una, a las 5.

**Se sopla**, si se elige en la sala: comer deja de ser a la fuerza y el juego no avisa. Si a alguien se le pasa, la otra persona toca «Soplar» y la ficha que debía comer: si acierta, se la quita y además juega. Si no acierta, perdió la ocasión.

### Ajedrez

Las reglas de la FIDE, con enroque, comer al paso y coronar en la pieza que se quiera. Son tablas el rey ahogado, cuando a nadie le alcanza para dar mate, la misma posición cinco veces y 75 jugadas sin comer ni mover un peón.
Con tres veces, o con 50 jugadas, las puede pedir quien juega, y el botón se enciende. Si a alguien se le acaba el tiempo y a la otra persona no le alcanza para dar mate, también son tablas.

### De dónde salen las reglas

- **Damas clásicas**, las españolas: [Ludoteka](https://ludoteka.com/games/spanish-draughts/rules), [PlayStrategy](https://playstrategy.org/variant/portuguese), [Jocly](https://unpkg.com/jocly@0.9.13/dist/browser/games/checkers/rules-spanish-draughts.html) y [Cursa](https://cursa.app/es/articulo/como-jugar-a-las-damas-reglas-basicas-capturas-y-coronacion).
- **Internacionales:** [Ludoteka](https://ludoteka.com/games/international-draughts/rules) y [Lidraughts](https://lidraughts.org/variant/standard).
- **El soplo:** [Ruibal](https://ruibalgames.com/wp-content/uploads/2015/10/Reglas-de-juego-–-Damas-Americanas.pdf), [Laps4](https://www.laps4.com/preguntas-y-respuestas/que-es-el-soplo-en-las-damas) y [EcuRed](https://www.ecured.cu/Juego_de_Damas).
- **Ajedrez:** el [reglamento de la FIDE](https://handbook.fide.com/chapter/E012017) y su [artículo 9](https://rcc.fide.com/article9/), sobre las tablas.

### Cómo está hecho

- `shared/damas.ts` y `shared/ajedrez.ts` son las reglas, las mismas para el servidor y para el teléfono: por eso la pieza responde al instante. Quien decide es el servidor.
- `server/duelo/index.ts` es la mesa de los dos juegos: el reloj, las tablas, devolver, la revancha y quien espera. `server/duelo/damas.ts` y `ajedrez.ts` ponen lo de cada uno.
- `client/src/Duelo.tsx` es la pantalla de la partida; `Escaque.tsx`, el tablero y las piezas; `Frente.tsx`, la sala con el tablero puesto; `duelo.ts`, lo que se dice al acabar.
- `arte/ajedrez.py` hornea los tableros, las piezas y las campanas.
- `test/ajedrez.test.ts` y `test/damas.test.ts` cuentan todas las jugadas posibles y las comparan con las cifras conocidas («perft»). La mesa la prueban `test/duelo.test.ts` y `test/duelo-cuentas.test.ts`.

## Cómo está hecho
- `server/`: Node + Express + Socket.IO. Todas las reglas están en `server/game.ts` y se ejecutan en el servidor.
- `client/`: React + Vite. Solo pinta el estado que recibe.
- Las partidas viven en memoria, y cada aparato guarda una copia cifrada. Si el servidor se reinicia, la primera
  persona que vuelve trae la copia y la partida sigue; se repite como mucho el turno en curso. La clave es `BACKUP_KEY`.
- Para jugar hay que entrar con una cuenta. La TV no la necesita. Sin `DATABASE_URL`, o sin Google ni correo configurados, se juega sin cuenta.
- Las preguntas no se repiten en una partida. Cada móvil recuerda las que ya vio, y salen antes las que nadie de la sala conoce.
- Empate en el primer lugar: hasta 3 preguntas de muerte súbita; si nadie acierta, deciden los aciertos, robos,
  apuestas y fichas comidas, y en último caso la suerte.
- `npm test` prueba las reglas y simula partidas completas.

## El árbol de los regalos (retirado)

La pantalla para la entrega de regalos ya no tiene acceso desde la web: `/?arbol` abre el inicio normal. El código sigue guardado en
`server/tree.ts`, `client/src/TreeControl.tsx`, `TreeScene.tsx`, `TreeIntro.tsx`, `treeArt.tsx`, `rain.ts` y `sparks.ts` por si hiciera falta otra vez.

## Las direcciones

Lo decide `server/sitio.ts`. Con `PUBLIC_URL` puesta, si fuera `ejemplo.com`:

| Dirección | Qué abre |
|---|---|
| `ejemplo.com`, `www.ejemplo.com` | El juego |
| `ejemplo.com/KMPT` | Una sala |
| `ejemplo.com/@ana49` | Una persona, para agregarla |
| `ejemplo.com/tv`, `tv.ejemplo.com` | La pantalla de la TV. Con `/tv/KMPT`, ya en esa sala |
| La del alojamiento | «¡Nos mudamos!» (`client/mudanza.html`) |

- **La vieja ya no abre el juego.** Quien lo tenía abierto o guardado en el teléfono pasa solo a esa pantalla, por la conexión (`evict`) o por `sw.js`.
- **Lo que dice de la nueva** depende de `MUDANZA`. Sin ella no la nombra, ni en la pantalla ni en el código. Con `abierta` la enseña, con un botón que lleva a ella con la cuenta abierta. Con una fecha la enseña hasta entonces, avisa de la hora y después se queda en blanco, también en los teléfonos que la tenían guardada. **Así está desde el 27 de diciembre de 2026, y se apaga a las 12 de esa noche.** La variable se deja puesta: sin ella volvería a hablar de la mudanza.
- **No la desactives en Render** («Render Subdomain») mientras quede gente que no haya vuelto a entrar: el teléfono que tenga guardado el juego de antes lo borra al entrar por ella, y si no contesta nadie, seguiría abriéndolo.
- Al mandar un enlace, WhatsApp enseña `client/public/tarjeta.jpg`, que sale de `arte/tarjeta.mjs`. En el de una sala o una persona cambia el título.

## Publicar

Render saca lo último de la rama **`publicada`**, y solo eso. Ahí no trabaja nadie: llega lo que está terminado y probado, cuando Alejandro lo dice. Lo que esté a medias se queda en la rama de cada quien.

1. En `publicada`, `git merge --no-ff` de lo terminado. Con las pruebas y `npm run build` bien, se sube.
2. En Render, un despliegue nuevo. **Cambiar una variable también publica lo último de esa rama.**
3. Mirar en el registro que arranque: «Cuentas listas» y «Juego listo». Si falla, sigue abierta la versión de antes.

**El servidor no se duerme.** En el plan gratis se apagaría a los 15 minutos sin visitas, y quien entrara después vería casi un minuto la pantalla del alojamiento. El juego se visita a sí mismo (`stayAwake`, en `server/sitio.ts`). Gasta hasta 744 de las 750 horas gratis de cada mes: con otro servicio gratis en la misma cuenta no alcanzarían.

## Cuentas, amistades e invitaciones

Se activan con variables de entorno en el servidor:

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | Postgres. Con `memoria` se prueba en local sin instalar nada: los códigos salen en la consola y todo se borra al cerrar. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Entrar con Google. La dirección de vuelta autorizada es `https://<dominio>/entrar/google/vuelta`. |
| `RESEND_API_KEY`, `MAIL_FROM` | Entrar con un código por correo. Necesita un dominio propio verificado en Resend. |
| `PUBLIC_URL` | La dirección oficial, `https://ejemplo.com`. Con ella puesta, la del alojamiento deja de abrir el juego. |
| `MUDANZA` | `abierta`: la dirección vieja dice cuál es la nueva. Con una fecha, `2027-01-31T00:00-05:00`, lo dice hasta entonces y después no enseña nada. Sin ella, solo que ya no está ahí. |
| `GOOGLE_VUELTA` | `https://` y la dirección vieja, mientras en la consola de Google no esté autorizada la de vuelta de la nueva. Después, vacía. |
| `VOZ_MB` | Megas al mes para la voz que no puede ir directa y pasa por el servidor. Si no se pone, 2000. Con `0`, nunca pasa. El público de las partidas en vivo gasta de ahí como mucho tres cuartas partes. |

Las tablas se crean solas al arrancar. Las claves de los avisos se generan la primera vez y se guardan en la base.

### Estadísticas, tabla, crónica y marcos

Cada juego cuenta lo suyo: aciertos en las preguntas, capicúas en el dominó, fichas comidas en el parchís, mates en el ajedrez. Al terminar una partida se guarda en `results.data` lo que hizo cada quien, y con eso salen el perfil, la ficha de una amistad, la tabla y los récords del grupo, y los trofeos. Un juego nuevo lo dice en tres sitios, y `test/marcas.test.ts` falla si falta alguno:

- `shared/marcas.ts` (`MARKS`): qué se cuenta, y si de muchas partidas se queda la suma, la mayor o la menor.
- `server/marcas.ts` (`FROM`): de dónde sale cada marca. También están ahí los trofeos (`trophies`).
- `client/src/Palmares.tsx` (`LOOK`): su icono y su nombre.

El número con que acaba alguien lo dice `outcome(r, p)` (`ui.tsx`): puntos, lados en el cuadrado y, en el parchís, fichas en la meta. Damas y ajedrez no llevan puntos: ganan, pierden o quedan en tablas.

`server/tabla.ts` calcula la tabla de un grupo con las partidas en las que jugaron al menos dos de sus miembros, y escribe la crónica que la cotorra deja en el grupo al terminar. Si la sala se armó desde un grupo, sale solo en ese; si no, en los grupos donde jugó más de la mitad. Los marcos de foto (`client/src/marcos.ts`) son las insignias ganadas.

### La mesa y los dados en 3D

Sin librerías: `client/src/estudio.ts` es el estudio (un solo lienzo WebGL, la luz y las formas), `mesa3d.ts` la mesa y la cotorra del inicio, `vida.ts` cómo se mueven, `dado3d.ts` el dado, `tirada.ts` la física de una tirada, `cubilete.ts` los dados de la partida y `ruleta3d.ts` la ruleta del sorteo, con las fotos de quienes juegan. El número lo pone siempre el servidor: el dado rueda de verdad y las caras se numeran en el aire para que quede arriba el que tocaba. Si el aparato no puede con el 3D, o va demasiado lento, salen las versiones planas (`Plana.tsx`, `Cubo.tsx` y la de `Rueda.tsx`).

### Los iconos en 3D

Son fotos de piezas modeladas con código en `arte/`. `taller.py` tiene los materiales, las formas y la luz; `iconos.py`, `objetos.py` y `casillas.py`, las piezas. Para añadir o cambiar una hace falta Blender como módulo de Python (`pip install bpy shapely`):

```
python arte/hornear.py fotos 480 90 trofeo   # una foto grande de cada pieza que se nombre
python arte/recorte.py fotos client/src/horno   # las recorta y las deja en WebP, en chico y en grande
```

`client/src/Horno.tsx` las enseña: `pieza('trofeo', Plano)` da un componente que usa la foto, y el dibujo plano si el aparato no abre WebP.

### Fallos

`client/src/fallos.ts` avisa a `POST /api/fallo` y `server/fallos.ts` los agrupa en la tabla `faults`, sin nombres, correos ni direcciones. Al arrancar, el servidor escribe en su registro (🐞) los de la última semana.

### La voz en vivo

`server/microfono.ts`, `shared/voz.ts` y, en el teléfono, `client/src/microfono.ts` y `Microfono.tsx`. En la sala y en la partida, quien toca el micrófono lo deja abierto y los demás le oyen, aunque tengan el suyo cerrado. No hay turnos: el turno es solo del juego. Tocar una foto deja de oír a esa persona, y la foto de quien habla se ilumina (`hablan.ts`).

Es un sistema propio, sin proveedor ni cuenta. La voz va directa y cifrada de un teléfono a otro; como en cualquier llamada, para encontrarse cada teléfono conoce la dirección de internet del otro. Cuando no pueden, pasa por el servidor, que no guarda nada y para al llegar a `VOZ_MB`. A quien está en el mismo cuarto no se le repite la voz por el altavoz. `test/microfono.test.ts` cubre el servidor.

**El público también oye.** Quien mira una partida en vivo oye a quien lo permita, y a nadie más. Lo lleva `client/src/oyente.ts`, y el altavoz está en su barra.

- Al abrir el micrófono con la partida abierta se le pregunta a cada persona, una vez, si le oye el público. Cerrar la pregunta es que no. En la partida se cambia desde el menú, y en la sala, cerrando y abriendo el micrófono. Un sí para las amistades no vale si después puede mirar cualquiera: se pregunta otra vez.
- Esa voz va siempre por el servidor, nunca directa: así nadie de fuera conoce la dirección de internet de quien juega. Sale en tandas de 200 ms (`voz:tanda`), solo mientras alguien hable y alguien del público oiga.
- Oír una hora sin silencios gasta unos 33 MB por persona. Con el tope de siempre salen unas 45 horas al mes. Al gastarse, a quien mira se le va el altavoz y la partida sigue igual; quienes juegan conservan su parte.
- A quien mira desde la misma casa que alguien de la partida le sale apagada, porque ya se oyen. Con un toque la enciende.

**Hablar en los chats.** En un chat o en un grupo, quien toca «Hablar» ya está dentro; los demás lo ven en la conversación, en la lista y en un aviso, y entran cuando quieran. No suena ningún timbre. `server/charla.ts` lleva quién está (hasta 12 personas), el contador y lo que queda escrito («Hablaron 12:34»); en el teléfono, `client/src/charla.ts` guarda lo que dice el servidor, `microfono.ts` lleva la voz y `Charla.tsx` lo que se ve.

- El tiempo corre mientras hay dos personas o más, y es el mismo en todos los teléfonos. En las partidas no hay contador: la voz de una sala dura lo que se esté en ella.
- Se habla en un solo sitio a la vez. En la charla de un chat se puede jugar: el micrófono de la sala es entonces el de la charla, y entrar o salir de una sala no recarga la página.
- Entre dos, si alguien cuelga se acaba. En un grupo sigue mientras quede alguien; a solas se cierra a los 5 minutos, y sin que nadie diga nada, a la media hora.
- A quien pierde la señal se le guarda el sitio 45 segundos. Si se reinicia el servidor, la charla sigue por donde iba.

`test/charla.test.ts` cubre el servidor.

### Partidas en vivo

`server/vivo.ts` y, en el teléfono, `client/src/vivo.ts` y `Vivo.tsx`. En la sala, quien manda escoge quién puede mirar: nadie (así nace siempre), sus amistades o cualquiera. Las que se pueden mirar salen en el inicio, en «En vivo», y cada una tiene su enlace, `/vivo/ID`, que no dice el código de la sala. Para mirar no hace falta cuenta; para jugar, sí.

- Quien mira ve lo mismo que la TV: ni manos, ni quién es el impostor, ni el chat. Oye a quien lo permita (ver «La voz en vivo»). Puede reaccionar, y con «Quiero jugar» se apunta para la siguiente; quien manda dice sí o no, y si dice que sí entra sin escribir el código.
- Quienes juegan ven un ojo con cuánta gente mira debajo del botón del menú, y desde el menú se comparte el enlace o se cierra. Al entrar a una sala abierta sale un aviso.
- Las reacciones del público se juntan y se mandan cada medio segundo. A quien le toca hacer algo no se le enseñan.
- Google no deja entrar desde el navegador de Instagram, TikTok y otras: ahí, en vez de su botón, sale «Abrir en Safari» o «Abrir en Chrome», en la misma página.

`test/vivo.test.ts` cubre el servidor.

### Mensajes

`server/chat.ts` y `client/src/chat.ts`, `Chat.tsx`. Chats privados entre amistades y grupos de hasta 30 personas, con fotos, stickers, notas de voz, encuestas, respuestas, reacciones, «visto» y «escribiendo». Se guardan en la base de datos; las fotos se sirven en `/chat-foto/:id` solo a quien está en la conversación. El chat de la sala vive en memoria y desaparece con ella: a quien le toca responder le llega al terminar, para que nadie le sople.
