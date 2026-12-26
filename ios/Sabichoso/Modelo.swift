import Foundation

// La partida la lleva el servidor; aquí solo se lee. Los nombres de los campos son los que él envía.

enum Fase: String, Decodable {
    case lobby, spin, difficulty, bet, answer, steal, stealAnswer, reveal
    case roll, rolling, moving, landed, pick
    case miniIntro, miniAsk, miniResult
    case finalBet, finalAsk, finalResult
    case tieIntro, tieAsk, tieResult, podium
}

enum Casilla: String, Decodable {
    case salida, normal, estrella, regalo, carbon, escudo, robo, doble, cambio, fiesta
    /// Solo salen como icono de lo que pasó al caer.
    case pasos, vuelta, comer
}

/// 28 casillas: el borde de una cuadrícula de 8×8.
let RECORRIDO: [Casilla] = [
    .salida, .regalo, .normal, .carbon, .normal, .robo, .normal,
    .estrella, .normal, .doble, .regalo, .fiesta, .carbon, .normal,
    .estrella, .escudo, .normal, .cambio, .regalo, .fiesta, .robo,
    .estrella, .carbon, .normal, .regalo, .fiesta, .doble, .cambio,
]

let NIVELES: [Int: (nombre: String, puntos: Int)] = [1: ("Fácil", 100), 2: ("Media", 200), 3: ("Difícil", 300)]
let REACCIONES = ["😂", "👏", "🔥", "😱", "🤡", "❤️"]

struct Jugador: Decodable, Identifiable, Equatable {
    let id: String, name: String, photo: Int, color: String
    let score: Int, pos: Int, connected: Bool
    let shield: Bool, double: Bool, done: Bool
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
    let back: Bool, again: Bool, text: String, icon: Casilla, pick: String?
}

/// En los minijuegos se vota por una opción o por una persona.
enum Voto: Decodable, Equatable {
    case opcion(Int), persona(String)
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let n = try? c.decode(Int.self) { self = .opcion(n) } else { self = .persona(try c.decode(String.self)) }
    }
}

struct Mini: Decodable, Equatable {
    let kind: String, round: Int, total: Int
    let question: Pregunta?, prompt: String?, mine: Voto?
    let votes: [String: Voto]?, winners: [String]
    var relampago: Bool { kind == "relampago" }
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
    func ganancia(_ id: String) -> Int { deltas.filter { $0.id == id }.reduce(0) { $0 + $1.amount } }
    var enTablero: Bool { [.roll, .rolling, .moving, .landed, .pick].contains(phase) }
    var conReloj: Bool { [.difficulty, .bet, .answer, .steal, .stealAnswer, .roll, .pick, .miniAsk, .finalBet, .finalAsk, .tieAsk].contains(phase) }
    /// Cambia cada vez que la pantalla debe empezar de nuevo.
    var clave: String { "\(phase.rawValue)-\(turn?.n ?? 0)-\(move?.count ?? 0)-\(mini?.round ?? 0)-\(tie?.round ?? 0)" }
    /// Le toca hacer algo a quien mira esta pantalla.
    var meToca: Bool {
        switch phase {
        case .difficulty, .answer, .roll, .pick: mio
        case .bet: !mio && turn?.myBet == nil
        case .steal: !mio
        case .stealAnswer: turn?.thiefId == me
        case .miniAsk: mini?.mine == nil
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
