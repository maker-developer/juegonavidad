import Foundation

// La partida la lleva el servidor; aquí solo se lee. Los nombres de los campos son los que él envía.

enum Fase: String, Decodable {
    case lobby, spin, difficulty, bet, answer, steal, stealAnswer, reveal
    case roll, rolling, moving, landed, pick, card
    case miniIntro, miniShow, miniAsk, miniResult
    case finalBet, finalAsk, finalResult
    case tieIntro, tieAsk, tieResult, podium
    /// Algo que el servidor ya sabe hacer y esta versión de la app todavía no.
    case otra
    init(from d: Decoder) throws { self = Fase(rawValue: try d.singleValueContainer().decode(String.self)) ?? .otra }
}

enum Casilla: String, Decodable {
    case salida, normal, estrella, regalo, carbon, escudo, robo, doble, cambio, fiesta
    case sorpresa, cohete, duelo, carcel
    /// Solo salen como icono de lo que pasó al caer.
    case pasos, vuelta, comer
    init(from d: Decoder) throws { self = Casilla(rawValue: try d.singleValueContainer().decode(String.self)) ?? .normal }
}

/// 32 casillas: el borde de una cuadrícula de 9×9.
let RECORRIDO: [Casilla] = [
    .salida, .regalo, .normal, .carbon, .sorpresa, .robo, .normal, .cohete,
    .estrella, .duelo, .regalo, .doble, .fiesta, .carbon, .normal, .escudo,
    .estrella, .sorpresa, .cambio, .regalo, .fiesta, .carcel, .robo, .normal,
    .estrella, .carbon, .duelo, .regalo, .fiesta, .cohete, .sorpresa, .doble,
]

let NIVELES: [Int: (nombre: String, puntos: Int)] = [1: ("Fácil", 100), 2: ("Media", 200), 3: ("Difícil", 300)]
let REACCIONES = ["😂", "👏", "🔥", "😱", "🤡", "❤️"]

struct Jugador: Decodable, Identifiable, Equatable {
    let id: String, name: String, photo: Int, color: String
    let score: Int, pos: Int, connected: Bool
    let shield: Bool, double: Bool, jail: Bool?, done: Bool
    let place: Int, edge: String?
}

struct Suma: Decodable, Equatable { let id: String, amount: Int, why: String }

struct Pregunta: Decodable, Equatable {
    let category: String, text: String, options: [String], correct: Int?
}

struct Turno: Decodable, Equatable {
    let n: Int, targetId: String, wheel: [String], pool: [String]
    let difficulty: Int?, category: String?, worth: Int, levels: [Int]
    let question: Pregunta?, answer: Int?, thiefId: String?, thiefAnswer: Int?
    let bets: [String: Bool]?, myBet: Bool?, targetRight: Bool?
    var robada: Bool { thiefId != nil && thiefAnswer != nil && thiefAnswer == question?.correct }
}

struct Movida: Decodable, Equatable {
    let dice: [Int], from: Int, to: Int, count: Int
    let steps: Int?
    let back: Bool, again: Bool, text: String, icon: Casilla, pick: String?
    let card: Carta?
}

/// Carta de la casilla sorpresa.
struct Carta: Decodable, Equatable { let id: String, title: String, text: String }

/// En los minijuegos se manda un número (una opción, unas milésimas, una cantidad) o una persona.
enum Voto: Decodable, Equatable {
    case opcion(Int), persona(String)
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let n = try? c.decode(Int.self) { self = .opcion(n) } else { self = .persona(try c.decode(String.self)) }
    }
    var numero: Int? { if case .opcion(let n) = self { n } else { nil } }
    var persona: String? { if case .persona(let id) = self { id } else { nil } }
}

enum TipoMini: String, Decodable {
    case relampago, probable, reflejos, ojimetro, bomba, memoria, minoria, duelo, otro
    init(from d: Decoder) throws { self = TipoMini(rawValue: try d.singleValueContainer().decode(String.self)) ?? .otro }

    var nombre: String { switch self {
        case .relampago: "Relámpago"
        case .probable: "¿Quién es más probable que…?"
        case .reflejos: "¡Reflejos!"
        case .ojimetro: "A ojo"
        case .bomba: "¡La bomba!"
        case .memoria: "Ojo vivo"
        case .minoria: "La minoría gana"
        case .duelo: "¡Duelo!"
        case .otro: "Minijuego nuevo" } }
    var como: String { switch self {
        case .relampago: "5 preguntas para todos. Mientras más rápido, más puntos."
        case .probable: "Voten por alguien. Si votas con la mayoría, ganas 30."
        case .reflejos: "Cuando la pantalla se ponga verde, toca. Si te adelantas, pierdes 20."
        case .ojimetro: "La respuesta es un número. Gana quien más se acerque."
        case .bomba: "Resuelve la cuenta para pasarla. A quien le explote pierde 80."
        case .memoria: "Miren bien los dibujos, que van a desaparecer."
        case .minoria: "Escoge una de las dos. Ganan 40 quienes estén en el grupo más pequeño."
        case .duelo: "Gana 100 quien acierte primero, y se los quita al otro."
        case .otro: "Instala la última versión de la app para poder jugarlo." } }
}

struct Mini: Decodable, Equatable {
    /// Entre qué números se contesta en «A ojo» y, al cerrar, la respuesta.
    struct Rango: Decodable, Equatable { let min: Int, max: Int, step: Int, unit: String, answer: Int? }
    let kind: TipoMini, round: Int, total: Int
    /// Saltó sin que nadie cayera en la casilla.
    let sudden: Bool?
    let grid: [String]?, range: Rango?
    /// Quien tiene la bomba. `step` cambia cada vez que pasa de manos o cambia la cuenta.
    let holder: String?, step: Int?
    /// Quienes se enfrentan en un duelo y a quién apoya cada persona.
    let duel: [String]?, backs: [String: String]?
    let question: Pregunta?, prompt: String?, mine: Voto?
    let votes: [String: Voto]?, winners: [String]
}

struct GranFinal: Decodable, Equatable {
    struct Resultado: Decodable, Equatable, Identifiable { let id: String, bet: Int, answer: Int?, right: Bool, bonus: Int }
    let category: String, question: Pregunta?, maxBet: Int, myBet: Int?, mine: Int?, results: [Resultado]?
}

struct Desempate: Decodable, Equatable {
    let ids: [String], round: Int, total: Int, question: Pregunta?, mine: Int?, winner: String?
}

struct Premio: Decodable, Equatable { let icon: String, title: String, id: String, detail: String }

/// De qué paquete salen las preguntas; lo elige quien crea la sala.
enum Paquete: String, Decodable, CaseIterable {
    case cuba, mundo, mezcla
    var nombre: String { rawValue.capitalized }
    var detalle: String { switch self {
        case .cuba: "Cubanía, historia, música y pelota"
        case .mundo: "Lógica y cultura general para todos"
        case .mezcla: "Un poco de cada paquete" } }
}

struct Sala: Decodable, Equatable {
    let code: String, now: Double, phase: Fase, endsAt: Double, total: Double, paused: Double?
    let hostId: String, canStart: Bool, me: String?, minutes: Int, pack: Paquete?, gameLeft: Double
    /// Lo que se va perdiendo en el tablero; se lo lleva quien complete la vuelta.
    let pot: Int?
    let players: [Jugador], deltas: [Suma]
    let turn: Turno?, move: Movida?, mini: Mini?, `final`: GranFinal?, tie: Desempate?
    let awards: [Premio]?
}

extension Sala {
    var yo: Jugador? { jugador(me) }
    var mando: Bool { me == hostId }
    /// El turno de ahora es mío.
    var mio: Bool { me != nil && turn?.targetId == me }
    var orden: [Jugador] { players.sorted { $0.place < $1.place } }
    func jugador(_ id: String?) -> Jugador? { players.first { $0.id == id } }
    func nombre(_ id: String?) -> String { jugador(id)?.name ?? "Alguien" }
    func nombres(_ ids: [String]) -> String {
        let n = ids.map(nombre)
        return n.count < 2 ? n.first ?? "" : "\(n.dropLast().joined(separator: ", ")) y \(n.last!)"
    }
    func ganancia(_ id: String) -> Int { deltas.filter { $0.id == id }.reduce(0) { $0 + $1.amount } }
    var enTablero: Bool { [.roll, .rolling, .moving, .landed, .pick, .card].contains(phase) }
    /// La bomba y la espera de los reflejos no dicen cuánto queda: el servidor manda un cero.
    var conReloj: Bool { total > 0 && [.difficulty, .bet, .answer, .steal, .stealAnswer, .roll, .pick, .miniShow, .miniAsk, .finalBet, .finalAsk, .tieAsk].contains(phase) }
    /// Esperando el verde, o ya en verde: es una sola pantalla que cambia de golpe.
    var reflejando: Bool { mini?.kind == .reflejos && (phase == .miniShow || phase == .miniAsk) }
    var conBomba: Bool { mini?.kind == .bomba && phase == .miniAsk }
    /// Cambia cada vez que la pantalla debe empezar de nuevo.
    var clave: String { "\(phase.rawValue)-\(turn?.n ?? 0)-\(move?.count ?? 0)-\(mini?.round ?? 0)-\(tie?.round ?? 0)" }
    /// Le toca hacer algo a quien mira esta pantalla.
    var meToca: Bool {
        switch phase {
        case .difficulty, .answer, .roll, .pick: mio
        case .bet: !mio && turn?.myBet == nil
        case .steal: !mio
        case .stealAnswer: turn?.thiefId == me
        case .miniShow: reflejando || mini?.duel?.contains(me ?? "") == false && mini?.mine == nil
        case .miniAsk:
            switch mini?.kind {
            case .bomba: mini?.holder == me
            case .duelo: mini?.duel?.contains(me ?? "") == true && mini?.mine == nil
            default: mini?.mine == nil
            }
        case .finalBet: self.final?.myBet == nil
        case .finalAsk: self.final?.mine == nil
        case .tieAsk: tie?.ids.contains(me ?? "") == true && tie?.mine == nil
        default: false
        }
    }
}

extension Int { var puntos: String { self < 0 ? "−\(-self)" : "\(self)" } 
    var conSigno: String { self < 0 ? "−\(-self)" : "+\(self)" } }

/// Lo que contesta el servidor al crear, entrar o volver a una sala.
struct Respuesta: Decodable { let ok: Bool; var code: String?; var token: String?; var error: String?; var gone: Bool?; var tree: Bool? }

enum Mensaje: Decodable {
    case estado(Sala), respaldo(String), usadas([String]), reaccion(id: String, emoji: String), expulsado, otro
    private struct Emoji: Decodable { let id: String, emoji: String }
    init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        switch try c.decode(String.self) {
        case "estado": self = .estado(try c.decode(Sala.self))
        case "respaldo": self = .respaldo(try c.decode(String.self))
        case "usadas": self = .usadas(try c.decode([String].self))
        case "reaccion": let e = try c.decode(Emoji.self); self = .reaccion(id: e.id, emoji: e.emoji)
        case "expulsado": self = .expulsado
        default: self = .otro
        }
    }
}
