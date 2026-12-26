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
        var ultima = "", jugada = ""
        let tope = Date().addingTimeInterval(540)
        while Date() < tope {
            await pausa(0.1)
            // La bomba vuelve a la misma mano sin cambiar de pantalla.
            if let s = j.sala, s.conBomba, s.meToca, s.clave == ultima, jugada != "\(s.mini?.step ?? 0)" {
                jugada = "\(s.mini?.step ?? 0)"
                await pausa(1.2)
                resolver(j)
                continue
            }
            guard let s = j.sala, s.clave != ultima, s.phase != .lobby else { continue }
            ultima = s.clave
            if s.phase == .podium { await pausa(5); di("podio"); await pausa(2.5); return di("FIN") }
            await pausa(0.9)
            di(s.phase.rawValue + (s.phase.rawValue.hasPrefix("mini") ? "-\(s.mini?.kind.rawValue ?? "")" : "") + (s.phase == .card ? "-\(s.move?.card?.id ?? "")" : "") + (s.meToca ? "-toca" : ""))
            // La carta, por delante.
            if s.phase == .card { await pausa(0.6); di("card-frente") }
            await pausa(s.reflejando ? 0.1 : 1.2)
            guard let a = j.sala, a.clave == s.clave else { continue }
            jugar(j, a)
        }
        di("ERROR se acabó el tiempo")
    }

    private static func resolver(_ j: Juego) {
        guard let s = j.sala, s.conBomba, s.meToca, let q = s.mini?.question else { return }
        let p = q.text.split(separator: " "), a = Int(p[0]) ?? 0, b = Int(p[2]) ?? 0
        let r = p[1] == "+" ? a + b : p[1] == "−" ? a - b : a * b
        j.hacer("mini", q.options.firstIndex(of: "\(r)") ?? 0)
    }

    private static func jugar(_ j: Juego, _ s: Sala) {
        if s.phase == .difficulty, s.final == nil, (s.turn?.n ?? 0) >= (s.players.count > 5 ? 2 : 5) { return j.hacer("finish") }
        guard s.meToca else { return }
        let otro = s.players.first { $0.id != s.me }?.id ?? ""
        switch s.phase {
        case .difficulty: j.hacer("difficulty", 2)
        case .bet: j.hacer("bet", Bool.random())
        case .answer, .stealAnswer: j.hacer("answer", Int.random(in: 0...3))
        case .steal: j.hacer("buzz")
        case .roll: j.hacer("roll")
        case .pick: j.hacer("pick", id: otro)
        case .miniShow: if let d = s.mini?.duel { j.hacer("mini", d[0]) }
        case .miniAsk:
            switch s.mini?.kind {
            case .probable: j.hacer("mini", otro)
            case .minoria: j.hacer("mini", Int.random(in: 0...1))
            case .reflejos: j.hacer("mini", 480)
            case .ojimetro: if let r = s.mini?.range { j.hacer("mini", r.min + Int.random(in: 0...((r.max - r.min) / r.step)) * r.step) }
            case .bomba: break
            default: j.hacer("mini", Int.random(in: 0...3))
            }
        case .finalBet: j.hacer("finalBet", 100)
        case .finalAsk: j.hacer("finalAnswer", Int.random(in: 0...3))
        case .tieAsk: j.hacer("tieAnswer", Int.random(in: 0...3))
        default: break
        }
        j.reaccionar(REACCIONES.randomElement()!)
    }
}
#endif
