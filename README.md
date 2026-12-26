# La Nochebuena se juega

Juego de preguntas, apuestas, robos y dados para 2 a 12 personas, cada una desde su móvil y en tiempo real.

## Jugar
1. Alguien crea la sala y comparte el código, el enlace o el QR.
2. Los demás entran con su nombre y su foto. Para la TV: abre la web y elige **Soy la TV**.
   Con una TV conectada, ella enseña el tablero a pantalla completa y los móviles quedan como mandos.
3. El anfitrión 👑 elige de qué son las preguntas (Cuba, Mundo o Mezcla) y la duración, y empieza. En el menú ☰ puede pausar, anular una pregunta o ir a la final.

Para ver el juego por dentro sin nadie más, crea la sala con el nombre **Alejandro** y empieza: entran 3 jugadores simulados.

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

## Añadir preguntas
Hay dos paquetes, `server/questions/cuba` y `server/questions/mundo`; Mezcla usa los dos. Cada `.txt` es un tema, con una
pregunta por línea. La primera respuesta es la correcta:

```
dificultad(1-3)|pregunta|correcta|incorrecta|incorrecta|incorrecta
```

## Cómo está hecho
- `server/`: Node + Express + Socket.IO. Todas las reglas están en `server/game.ts` y se ejecutan en el servidor.
- `client/`: React + Vite. Solo pinta el estado que recibe.
- Las partidas viven en memoria, y cada aparato guarda una copia cifrada. Si el servidor se reinicia, la primera
  persona que vuelve trae la copia y la partida sigue; se repite como mucho el turno en curso. La clave es `BACKUP_KEY`.
- Las preguntas no se repiten en una partida. Cada móvil recuerda las que ya vio, y salen antes las que nadie de la sala conoce.
- Empate en el primer lugar: hasta 3 preguntas de muerte súbita; si nadie acierta, deciden los aciertos, robos,
  apuestas y fichas comidas, y en último caso la suerte.
- `npm test` prueba las reglas y simula partidas completas.

## El árbol de los regalos

Pantalla para la entrega de regalos, en `/?arbol` (móvil de quien controla) y `/?tv` con el código (TV).

- En el móvil se ponen fotos, nombres y el orden del ranking; el anfitrión también puede traerlos desde el podio.
- La TV presenta a cada persona, hace crecer el árbol y suelta una lluvia con las fotos de todos.
- Las bolas cuelgan al azar y se encienden una a una; el ranking va en la cinta de abajo.
- El móvil guarda el árbol entero (`localStorage`), así que sobrevive a un reinicio del servidor. **Vista previa** en el propio móvil.

Código: `server/tree.ts`, `client/src/TreeControl.tsx`, `TreeScene.tsx`, `TreeIntro.tsx`, `treeArt.tsx`, `rain.ts` y `sparks.ts`.
