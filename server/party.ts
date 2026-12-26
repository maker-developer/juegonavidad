import type { CardView, Pack } from '../shared/types.ts';

/** Lo que usan los minijuegos y las cartas sorpresa del tablero. */

/** «¿Quién es más probable que…?» */
const PROBABLE = [
  'se quede dormido antes de las 12',
  'repita plato tres veces esta noche',
  'llegue tarde a su propia boda',
  'llore viendo una novela',
  'se pierda con el GPS puesto',
  'gaste todo el sueldo en un día',
  'se haga famoso en TikTok',
  'baile encima de la mesa',
  'hable solo por la casa',
  'deje a alguien en visto una semana',
  'cuente el mismo cuento por décima vez',
  'se gane la lotería y pierda el boleto',
  'sobreviva a un apocalipsis zombi',
  'sea el primero en caer en un apocalipsis zombi',
  'se ría en el peor momento',
  'empiece la dieta el lunes y la deje el martes',
  'pelee con el árbitro por la televisión',
  'haga trampa en el dominó',
  'se le queme el arroz',
  'compre algo que no necesita porque estaba en oferta',
  'mande un audio de diez minutos',
  'regale algo que le regalaron a él o ella',
  'se enamore en una semana',
  'cante a toda voz sin saberse la letra',
  'se vaya de la fiesta sin despedirse',
  'sea el último en irse de la fiesta',
  'olvide un cumpleaños importante',
  'se crea el mejor cocinero de la familia',
  'diga "ya estoy llegando" sin haber salido de la casa',
  'le tenga miedo a una cucaracha voladora',
  'termine siendo presidente de algo',
  'se mude a vivir al campo',
  'adopte cinco perros',
  'se ponga a limpiar a las 6 de la mañana con música alta',
  'invente una excusa increíble para no trabajar',
  'gane este juego y lo recuerde todo el año',
];

/** «Gana la minoría»: dos opciones y ninguna es la correcta. */
const DILEMMAS: [string, string][] = [
  ['Playa', 'Montaña'], ['Madrugar', 'Trasnochar'], ['Dulce', 'Salado'], ['Perro', 'Gato'], ['Café', 'Té'],
  ['Viajar al pasado', 'Viajar al futuro'], ['Volar', 'Ser invisible'], ['Cocinar', 'Fregar'], ['Frío', 'Calor'],
  ['Llamada', 'Mensaje'], ['Tener fama', 'Tener dinero'], ['Un mes sin móvil', 'Un mes sin dulces'],
  ['Pizza', 'Hamburguesa'], ['Ir al cine', 'Ver una serie en casa'], ['Bailar', 'Cantar'], ['Ciudad', 'Campo'],
  ['Ducha fría en invierno', 'Sopa caliente en verano'], ['Leer la mente', 'Ver el futuro'],
  ['Llegar siempre temprano', 'Llegar siempre tarde'], ['Vivir sin música', 'Vivir sin películas'],
  ['Hablar todos los idiomas', 'Tocar todos los instrumentos'], ['Avión', 'Barco'],
  ['Fiesta grande', 'Cena con pocos'], ['Perder las llaves', 'Perder el móvil'], ['Desayuno', 'Cena'],
];
/**
 * «A ojo»: gana quien más se acerque. Texto, respuesta, mínimo, máximo, paso y unidad.
 * El número empieza en el centro, así que la respuesta tiene que quedar lejos de ahí.
 */
export type Guess = [text: string, answer: number, min: number, max: number, step: number, unit: string];
const GUESSES: Guess[] = [
  ['¿En qué año se inauguró la Torre Eiffel?', 1889, 1850, 2000, 1, ''],
  ['¿Cuántos metros mide la Torre Eiffel, contando la antena?', 330, 200, 1000, 5, 'm'],
  ['¿Cuántos metros de altura tiene el Everest?', 8849, 5000, 10000, 10, 'm'],
  ['¿Cuántos países son miembros de la ONU?', 193, 20, 230, 1, 'países'],
  ['¿En qué año salió a la venta el primer iPhone?', 2007, 1980, 2015, 1, ''],
  ['¿En qué año se fundó Google?', 1998, 1990, 2020, 1, ''],
  ['¿Cuántos años vivió Mozart?', 35, 20, 90, 1, 'años'],
  ['¿Cuántos kilómetros hay de la Tierra a la Luna, en promedio?', 384400, 50000, 1000000, 5000, 'km'],
  ['¿En qué año se estrenó la película "Titanic", de James Cameron?', 1997, 1965, 2005, 1, ''],
  ['¿En qué año pisó la Luna una persona por primera vez?', 1969, 1955, 2000, 1, ''],
  ['¿Cuántas constelaciones reconoce la astronomía?', 88, 50, 250, 1, 'constelaciones'],
  ['¿Cuántos elementos tiene la tabla periódica?', 118, 20, 140, 1, 'elementos'],
  ['¿Cuántos huesos hay en el cuello de una jirafa?', 7, 1, 30, 1, 'huesos'],
  ['¿Cuántos días terrestres dura un año en Marte?', 687, 200, 1500, 1, 'días'],
  ['¿A qué edad murió la reina Isabel II del Reino Unido?', 96, 60, 110, 1, 'años'],
  ['¿En qué año cayó el Imperio romano de Occidente?', 476, 300, 1200, 1, ''],
  ['¿Cuántas casillas tiene un tablero de ajedrez?', 64, 20, 144, 1, 'casillas'],
  ['¿Cuántas fichas tiene un dominó que llega al doble seis?', 28, 10, 60, 1, 'fichas'],
  ['¿En qué año nació YouTube?', 2005, 1985, 2012, 1, ''],
  ['¿Cuántos años estuvo en pie el Muro de Berlín?', 28, 10, 90, 1, 'años'],
  ['¿En qué año nació Albert Einstein?', 1879, 1800, 1920, 1, ''],
  ['¿Cuánto suman todas las caras de un dado?', 21, 10, 40, 1, 'puntos'],
  ['¿Cuántas letras tiene el alfabeto español?', 27, 10, 32, 1, 'letras'],
  ['¿Cuántos metros mide la Estatua de la Libertad, contando el pedestal?', 93, 20, 250, 1, 'm'],
  ['¿Cuántas horas tiene una semana?', 168, 100, 400, 1, 'horas'],
];
/** Lo que solo sale con ese paquete, además de lo de todos. */
interface Own { prompts: string[]; dilemmas: [string, string][]; guesses: Guess[] }
const OWN: Partial<Record<Pack, Own>> = {
  cine: {
    prompts: [
      'llore con una película de dibujos', 'se duerma a mitad de la película', 'hable durante toda la película',
      'se acabe las palomitas antes de que empiece', 'se tape los ojos en una de miedo', 'cuente el final sin querer',
      'gane un Óscar algún día', 'aplauda cuando termina la película',
    ],
    dilemmas: [
      ['Reír con una comedia', 'Gritar con una de miedo'], ['Ser el héroe', 'Ser el villano'], ['Película doblada', 'Con subtítulos'],
      ['Final feliz', 'Final sorpresa'], ['Palomitas dulces', 'Palomitas saladas'], ['Primera fila', 'Última fila'],
      ['Escribir la película', 'Protagonizarla'], ['Superhéroes', 'Dinosaurios'],
    ],
    guesses: [
      ['¿En qué año se estrenó "E. T."?', 1982, 1970, 2012, 1, ''],
      ['¿En qué año se estrenó la primera "Toy Story"?', 1995, 1985, 2025, 1, ''],
      ['¿En qué año estrenó Disney "Blancanieves"?', 1937, 1920, 2000, 1, ''],
      ['¿En qué año se entregaron los primeros premios Óscar?', 1929, 1900, 2000, 1, ''],
      ['¿Cuántos centímetros mide la estatuilla del Óscar?', 34, 10, 100, 1, 'cm'],
      ['¿En qué año subió King Kong por primera vez al Empire State?', 1933, 1915, 1985, 1, ''],
      ['¿En qué año se estrenó "El padrino"?', 1972, 1950, 2020, 1, ''],
      ['¿En qué año se estrenó "Parque Jurásico" ("Jurassic Park")?', 1993, 1960, 2010, 1, ''],
      ['¿En qué año se estrenó "Matrix"?', 1999, 1985, 2025, 1, ''],
      ['¿En qué año dieron los Lumière su primera función de cine?', 1895, 1850, 1920, 1, ''],
      ['¿Cuántas letras tenía el primer cartel de Hollywood?', 13, 5, 40, 1, 'letras'],
    ],
  },
  series: {
    prompts: [
      'vea una temporada entera en una noche', 'vea un capítulo a escondidas sin esperar a nadie', 'llore con el final de una serie',
      'se sepa de memoria los diálogos de una serie', 'pase una hora eligiendo y no vea nada', 'se enamore de un personaje de ficción',
      'se disfrace de su personaje favorito', 'siga con una serie malísima solo por terminarla',
    ],
    dilemmas: [
      ['Un capítulo por semana', 'Toda la temporada de golpe'], ['Que te cuenten el final', 'No verlo nunca'], ['Anime', 'Telenovela'],
      ['Serie de risa', 'Serie de misterio'], ['Vivir en una comedia', 'Vivir en una de fantasía'], ['Verla a solas', 'Verla en grupo'],
      ['Tener un dragón', 'Tener una nave espacial'], ['Repetir tu favorita', 'Empezar una nueva'],
    ],
    guesses: [
      ['¿En qué año empezó "Friends"?', 1994, 1980, 2020, 1, ''],
      ['¿Cuántos episodios tiene "Friends"?', 236, 100, 600, 1, 'episodios'],
      ['¿Cuántos episodios tiene "Breaking Bad"?', 62, 20, 200, 1, 'episodios'],
      ['¿Cuántos episodios tiene "Juego de tronos"?', 73, 30, 200, 1, 'episodios'],
      ['¿En qué año empezó "Stranger Things"?', 2016, 1995, 2025, 1, ''],
      ['¿En qué año empezó "La casa de papel"?', 2017, 1995, 2025, 1, ''],
      ['¿En qué año se estrenó "Yo soy Betty, la fea"?', 1999, 1985, 2025, 1, ''],
      ['¿Cuántos episodios tiene "Dragon Ball Z"?', 291, 100, 900, 1, 'episodios'],
      ['¿Cuántos años tiene Bart Simpson?', 10, 5, 20, 1, 'años'],
      ['¿En qué año empezaron "Los Picapiedra"?', 1960, 1940, 2010, 1, ''],
      ['¿Cuántos Pokémon había en los primeros juegos?', 151, 50, 500, 1, 'Pokémon'],
      ['¿Cuántos jugadores empiezan en "El juego del calamar"?', 456, 100, 600, 1, 'jugadores'],
    ],
  },
  deportes: {
    prompts: [
      'se apunte al gimnasio y vaya una sola vez', 'se lesione calentando', 'celebre un gol antes de tiempo', 'llore cuando pierde su equipo',
      'corra un maratón sin entrenar', 'dé órdenes al entrenador desde el sofá', 'pida cambio a los cinco minutos', 'haga trampa en el ping-pong',
    ],
    dilemmas: [
      ['Jugar el partido', 'Verlo con amigos'], ['Fútbol', 'Baloncesto'], ['Correr', 'Nadar'], ['Ganar en penaltis', 'Ganar por goleada'],
      ['Mundial de fútbol', 'Juegos Olímpicos'], ['Meter el gol', 'Parar el penalti'], ['Surf', 'Esquí'], ['Ser gran atleta', 'Ser gran entrenador'],
    ],
    guesses: [
      ['¿Cuántos partidos tuvo el Mundial de fútbol de 2026?', 104, 40, 300, 1, 'partidos'],
      ['¿Cuántas medallas olímpicas ganó Michael Phelps?', 28, 5, 100, 1, 'medallas'],
      ['¿Cuántas puntadas dobles tiene una pelota de béisbol?', 108, 40, 400, 1, 'puntadas'],
      ['¿En qué año se jugó el primer Super Bowl?', 1967, 1920, 1990, 1, ''],
      ['¿En qué año se inventó el baloncesto?', 1891, 1850, 1980, 1, ''],
      ['¿En qué año fue el primer torneo de Wimbledon?', 1877, 1850, 1950, 1, ''],
      ['¿A qué edad ganó Pelé su primer Mundial?', 17, 14, 40, 1, 'años'],
      ['¿Cuántos metros mide una vuelta a la pista de atletismo?', 400, 100, 1000, 10, 'm'],
      ['¿A qué edad sacó Nadia Comaneci el primer 10 olímpico?', 14, 10, 35, 1, 'años'],
      ['¿En qué año se corrió el primer Tour de Francia?', 1903, 1870, 1970, 1, ''],
      ['¿Cuántos centímetros de diámetro tiene un balón de fútbol?', 22, 10, 60, 1, 'cm'],
    ],
  },
  musica: {
    prompts: [
      'baile aunque no haya música', 'ponga la misma canción diez veces seguidas', 'toque una guitarra invisible', 'se suba al escenario en un concierto',
      'llore con una canción en el auto', 'cante en la ducha como si fuera un estadio', 'no deje que nadie más ponga la música', 'pierda la voz en un karaoke',
    ],
    dilemmas: [
      ['Rock', 'Reguetón'], ['Guitarra', 'Piano'], ['Música de los 80', 'Música de hoy'], ['Concierto en un estadio', 'Concierto para cinco'],
      ['Componer la letra', 'Componer la melodía'], ['Cantar bien', 'Bailar bien'], ['Salsa', 'Balada'], ['Cantar en público', 'Bailar en público'],
    ],
    guesses: [
      ['¿En qué año salió el disco "Thriller"?', 1982, 1965, 2015, 1, ''],
      ['¿En qué año salió "Despacito"?', 2017, 1995, 2025, 1, ''],
      ['¿En qué año se separaron los Beatles?', 1970, 1955, 2010, 1, ''],
      ['¿En qué año salió "Bohemian Rhapsody"?', 1975, 1960, 2010, 1, ''],
      ['¿Cuántos segundos dura "Bohemian Rhapsody"?', 355, 100, 1000, 5, 's'],
      ['¿A qué edad compuso Mozart su primera pieza?', 5, 2, 20, 1, 'años'],
      ['¿Cuántas teclas negras tiene un piano?', 36, 10, 88, 1, 'teclas'],
      ['¿En qué año nació Elvis Presley?', 1935, 1925, 1975, 1, ''],
      ['¿Cuántas cuerdas tiene un arpa de concierto?', 47, 10, 130, 1, 'cuerdas'],
      ['¿A qué edad murió Freddie Mercury?', 45, 20, 100, 1, 'años'],
      ['¿En qué año empezó a emitir MTV?', 1981, 1970, 2015, 1, ''],
      ['¿En qué año ganó ABBA Eurovisión?', 1974, 1955, 2015, 1, ''],
    ],
  },
  cuba: {
    prompts: ['se robe el último chicharrón', 'se cuele en una cola y se haga el bobo', 'se haga amigo de un desconocido en la guagua', 'le hable a las matas'],
    dilemmas: [
      ['Yuca con mojo', 'Tostones'], ['Casquitos de guayaba', 'Flan'], ['Dominó', 'Baraja'], ['Timba', 'Bolero'], ['Congrí', 'Arroz blanco y potaje'],
    ],
    guesses: [
      ['¿Cuántos metros de altura tiene el Pico Turquino?', 1974, 1000, 6000, 2, 'm'],
      ['¿En qué año nació José Martí?', 1853, 1840, 1900, 1, ''],
      ['¿Cuántos años tenía José Martí cuando murió?', 42, 20, 90, 1, 'años'],
      ['¿Cuántos kilómetros de largo tiene la isla de Cuba, más o menos?', 1250, 300, 3000, 10, 'km'],
      ['¿En qué año nació Celia Cruz?', 1925, 1870, 1945, 1, ''],
      ['¿En qué año salió el disco "Buena Vista Social Club"?', 1997, 1985, 2025, 1, ''],
      ['¿En qué año abrió la heladería Coppelia de La Habana?', 1966, 1900, 1990, 1, ''],
      ['¿En qué año abrió el cabaré Tropicana?', 1939, 1925, 1985, 1, ''],
      ['¿A cuántas millas de Cuba está Cayo Hueso, según se dice siempre?', 90, 10, 300, 1, 'millas'],
    ],
  },
};
/** Lo propio del paquete. En Mezcla entra lo de todos, menos las frases que solo se entienden en Cuba. */
export function own<K extends keyof Own>(k: K, pack: Pack): Own[K] {
  const from = pack === 'mezcla' ? (Object.keys(OWN) as Pack[]).filter((p) => k !== 'prompts' || p !== 'cuba') : [pack];
  return from.flatMap((p) => (OWN[p]?.[k] ?? []) as Own[K][number][]) as Own[K];
}
export const prompts = (pack: Pack) => [...PROBABLE, ...own('prompts', pack)];
export const dilemmas = (pack: Pack) => [...DILEMMAS, ...own('dilemmas', pack)];
export const guesses = (pack: Pack) => [...GUESSES, ...own('guesses', pack)];

/** «Ojo vivo»: lo que hay que recordar. */
export const SYMBOLS = ['🍎', '⭐', '🎲', '🐟', '🌙', '🔑', '🎈', '🍋'];

/** Cartas de la casilla sorpresa. El efecto está en game.ts, con el mismo id. */
export const CARDS: CardView[] = [
  { id: 'lluvia', title: 'Lluvia de puntos', text: '+50 para todo el mundo' },
  { id: 'robin', title: 'Robin Hood', text: 'Quien va primero le da 100 a quien va último' },
  { id: 'terremoto', title: '¡Terremoto!', text: 'Todas las fichas cambian de lugar' },
  { id: 'marea', title: 'Sube la marea', text: 'Los demás retroceden 3 casillas' },
  { id: 'taxi', title: 'Pasa un taxi', text: 'Te lleva a la próxima casilla segura' },
  { id: 'escudos', title: 'Escudos para todos', text: 'Cada persona queda protegida una vez' },
  { id: 'cumple', title: 'Es tu cumpleaños', text: 'Cada persona te regala 20' },
  { id: 'invita', title: 'Hoy invitas tú', text: 'Le das 20 a cada persona' },
  { id: 'bote', title: '¡El bote!', text: 'Te llevas todo lo que haya acumulado' },
  { id: 'fiesta', title: 'Fiesta sorpresa', text: 'Minijuego para todos, ahora mismo' },
];
