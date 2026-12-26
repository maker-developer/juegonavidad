#if DEBUG
import SwiftUI

/// Solo en las pruebas: juega una partida completa y avisa por consola en cada pantalla, para sacarle una captura.
@MainActor
enum Autopiloto {
    static func arrancar(_ j: Juego) async {
        guard let modo = ProcessInfo.processInfo.environment["SABICHOSO_AUTO"] else { return }
        func di(_ s: String) { print("PILOTO \(s)"); fflush(stdout) }
        func pausa(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }
        await pausa(2.5)
        di("inicio")
        await pausa(9)
        j.nombre = "Alejandro"
        if let e = await j.crear() { return di("ERROR \(e)") }
        // Con «gente» esperan a que entren los demás jugadores simulados.
        print("CODIGO \(j.sala?.code ?? "")"); fflush(stdout)
        let llena = Date().addingTimeInterval(modo == "gente" ? 15 : 0)
        while Date() < llena, (j.sala?.players.count ?? 0) < 9 { await pausa(0.3) }
        await pausa(1.5)
        di("sala")
        await pausa(4)
        j.empezar(15, modo == "gente" ? .mezcla : .mundo)
        var ultima = ""
        let tope = Date().addingTimeInterval(400)
        while Date() < tope {
            await pausa(0.1)
            guard let s = j.sala, s.clave != ultima, s.phase != .lobby else { continue }
            ultima = s.clave
            if s.phase == .podium { await pausa(5); di("podio"); await pausa(2.5); return di("FIN") }
            await pausa(0.9)
            di(s.phase.rawValue + (s.meToca ? "-toca" : ""))
            await pausa(1.2)
            guard let a = j.sala, a.clave == s.clave else { continue }
            jugar(j, a)
        }
        di("ERROR se acabó el tiempo")
    }

    private static func jugar(_ j: Juego, _ s: Sala) {
        if s.phase == .difficulty, s.final == nil, (s.turn?.n ?? 0) >= (s.players.count > 5 ? 1 : 5) { return j.hacer("finish") }
        guard s.meToca else { return }
        let otro = s.players.first { $0.id != s.me }?.id ?? ""
        switch s.phase {
        case .difficulty: j.hacer("difficulty", 2)
        case .bet: j.hacer("bet", Bool.random())
        case .answer, .stealAnswer: j.hacer("answer", Int.random(in: 0...3))
        case .steal: j.hacer("buzz")
        case .roll: j.hacer("roll")
        case .pick: j.hacer("pick", id: otro)
        case .miniAsk: s.mini?.relampago == true ? j.hacer("mini", Int.random(in: 0...3)) : j.hacer("mini", otro)
        case .finalBet: j.hacer("finalBet", 100)
        case .finalAsk: j.hacer("finalAnswer", Int.random(in: 0...3))
        case .tieAsk: j.hacer("tieAnswer", Int.random(in: 0...3))
        default: break
        }
        j.reaccionar(REACCIONES.randomElement()!)
    }
}
#endif
