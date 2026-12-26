import SwiftUI

/// Losa hidráulica: cada casilla tiene su dibujo y sus colores.
struct Losa: View {
    var casilla: Casilla = .fiesta
    /// En vez de una casilla, el dibujo de un minijuego.
    var mini: TipoMini?
    enum Dibujo { case cuartos, rombo, petalos, molino }

    private var arte: (Dibujo, Color, Color, Color) {
        switch mini {
        case .bomba, .reflejos: return (.molino, .guayaba, .mango, .naranja)
        case .memoria, .ojimetro: return (.cuartos, .palma, .white, .mango)
        case .minoria, .probable: return (.rombo, .uva, Color(hex: 0xC6AEFF), .mango)
        default: break
        }
        return switch casilla {
        case .salida, .vuelta: (.petalos, .palma, .white, .mango)
        case .estrella: (.rombo, .white, .cielo, .mango)
        case .regalo: (.cuartos, .guayaba, .white, .mango)
        case .carbon: (.molino, .tinta, Color(hex: 0x4A4378), Color(hex: 0x6C64A0))
        case .escudo: (.rombo, .cielo, .white, Color(hex: 0x9CC2FF))
        case .robo, .comer: (.molino, .uva, Color(hex: 0xC6AEFF), .mango)
        case .doble: (.petalos, .naranja, .mango, .white)
        case .cambio: (.cuartos, Color(hex: 0x12B5C4), .white, .tinta)
        case .fiesta: (.molino, .mango, .guayaba, .palma)
        case .sorpresa: (.rombo, Color(hex: 0xE0459B), .mango, .white)
        case .cohete: (.petalos, .cielo, Color(hex: 0x9CC2FF), .guayaba)
        case .duelo: (.molino, Color(hex: 0xC22B52), .mango, .tinta)
        case .carcel: (.cuartos, Color(hex: 0x57528A), .tinta, Color(hex: 0xC9C7EE))
        case .normal, .pasos: (.cuartos, Color(hex: 0x4644B4), Color(hex: 0x5C5AD0), Color(hex: 0x7A78EA))
        }
    }

    var body: some View {
        GeometryReader { g in
            let l = min(g.size.width, g.size.height)
            let (dibujo, base, a, b) = arte
            ZStack {
                Canvas { c, t in Self.pintar(&c, t.width, dibujo, base, a, b) }
                    .clipShape(RoundedRectangle(cornerRadius: l * 0.16, style: .continuous))
                if casilla != .normal || mini != nil {
                    Circle().fill(.white).frame(width: l * 0.66)
                    Simbolo(casilla: casilla, mini: mini).frame(width: l * 0.62, height: l * 0.62).font(.system(size: l * 0.31, weight: .heavy, design: .rounded))
                }
            }
            .frame(width: l, height: l)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private static func pintar(_ c: inout GraphicsContext, _ l: CGFloat, _ d: Dibujo, _ base: Color, _ a: Color, _ b: Color) {
        c.fill(Path(CGRect(x: 0, y: 0, width: l, height: l)), with: .color(base))
        let puntas = [CGPoint(x: 0, y: 0), CGPoint(x: l, y: 0), CGPoint(x: l, y: l), CGPoint(x: 0, y: l)]
        func disco(_ p: CGPoint, _ r: CGFloat, _ color: Color) {
            c.fill(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)), with: .color(color))
        }
        switch d {
        case .cuartos:
            for p in puntas { disco(p, l * 0.40, a); disco(p, l * 0.22, b) }
        case .rombo:
            for p in puntas { disco(p, l * 0.20, b) }
            var r = Path()
            r.addLines([CGPoint(x: l / 2, y: 0), CGPoint(x: l, y: l / 2), CGPoint(x: l / 2, y: l), CGPoint(x: 0, y: l / 2)])
            r.closeSubpath()
            c.fill(r, with: .color(a))
        case .petalos:
            for (i, p) in puntas.enumerated() {
                let q = puntas[(i + 2) % 4], m = CGPoint(x: l / 2, y: l / 2)
                let n = CGPoint(x: (q.y - p.y) * 0.22, y: (p.x - q.x) * 0.22)
                let medio = CGPoint(x: (p.x + m.x) / 2, y: (p.y + m.y) / 2)
                var h = Path()
                h.move(to: p)
                h.addQuadCurve(to: m, control: CGPoint(x: medio.x + n.x, y: medio.y + n.y))
                h.addQuadCurve(to: p, control: CGPoint(x: medio.x - n.x, y: medio.y - n.y))
                c.fill(h, with: .color(a))
            }
            for p in [CGPoint(x: l / 2, y: 0), CGPoint(x: l, y: l / 2), CGPoint(x: l / 2, y: l), CGPoint(x: 0, y: l / 2)] { disco(p, l * 0.13, b) }
        case .molino:
            for i in 0..<4 {
                var h = Path()
                h.move(to: CGPoint(x: l / 2, y: l / 2))
                h.addLine(to: puntas[i])
                let s = puntas[(i + 1) % 4]
                h.addLine(to: CGPoint(x: (puntas[i].x + s.x) / 2, y: (puntas[i].y + s.y) / 2))
                h.closeSubpath()
                c.fill(h, with: .color(i % 2 == 0 ? a : b))
            }
        }
    }
}

struct Simbolo: View {
    let casilla: Casilla
    var mini: TipoMini?
    var body: some View {
        if let mini { minijuego(mini) } else { deCasilla }
    }

    private func dibujo(_ nombre: String) -> some View { Image(nombre).resizable().scaledToFit().padding(.horizontal, 1).scaleEffect(0.82) }

    @ViewBuilder private func minijuego(_ m: TipoMini) -> some View {
        switch m {
        case .bomba: dibujo("losa-bomba")
        case .duelo: dibujo("losa-duelo")
        case .relampago: Image(systemName: "bolt.fill").foregroundStyle(Color.naranja)
        case .probable: Image(systemName: "hand.point.up.left.fill").foregroundStyle(Color.uva)
        case .reflejos: Image(systemName: "stopwatch.fill").foregroundStyle(Color(hex: 0xD93450))
        case .ojimetro: Image(systemName: "scope").foregroundStyle(Color(hex: 0x0E7E49))
        case .memoria: Image(systemName: "eye.fill").foregroundStyle(Color(hex: 0x0E7E49))
        case .minoria: Image(systemName: "scalemass.fill").foregroundStyle(Color.uva)
        case .otro: Image(systemName: "party.popper.fill").foregroundStyle(Color(hex: 0xD93450))
        }
    }

    @ViewBuilder private var deCasilla: some View {
        switch casilla {
        case .sorpresa: Text("?").scaleEffect(1.35).foregroundStyle(Color(hex: 0xC22B7F))
        case .cohete: dibujo("losa-cohete")
        case .duelo: dibujo("losa-duelo")
        case .carcel: dibujo("losa-carcel")
        case .carbon: Text("−50").minimumScaleFactor(0.5).foregroundStyle(Color.tinta)
        case .doble: Text("×2").foregroundStyle(Color(hex: 0xC25A00))
        case .salida: Image(systemName: "house.fill").foregroundStyle(Color(hex: 0x0E7E49))
        case .estrella: Image(systemName: "star.fill").foregroundStyle(Color.naranja)
        case .regalo: Image(systemName: "gift.fill").foregroundStyle(Color(hex: 0xD93450))
        case .escudo: Image(systemName: "shield.fill").foregroundStyle(Color.cielo)
        case .robo: Image(systemName: "theatermasks.fill").foregroundStyle(Color.uva)
        case .cambio: Image(systemName: "arrow.left.arrow.right").foregroundStyle(Color(hex: 0x0A7F8C))
        case .fiesta: Image(systemName: "party.popper.fill").foregroundStyle(Color(hex: 0xD93450))
        case .pasos: Image(systemName: "shoeprints.fill").foregroundStyle(Color.anil)
        case .vuelta: Image(systemName: "flag.checkered").foregroundStyle(Color.tinta)
        case .comer: Image(systemName: "fork.knife").foregroundStyle(Color.uva)
        case .normal: EmptyView()
        }
    }
}

struct TableroView<Centro: View>: View {
    let sala: Sala
    @ViewBuilder let centro: Centro
    /// La ficha que está caminando y por qué casilla va.
    @State private var paso: Paso?
    @State private var temblor = 0.0
    @Environment(\.accessibilityReduceMotion) private var calma
    struct Paso: Equatable { let id: String, pos: Int }

    var body: some View {
        GeometryReader { g in
            let c = g.size.width / 9
            ZStack {
                RoundedRectangle(cornerRadius: c * 0.35, style: .continuous).fill(Color.tinta.opacity(0.35))
                    .frame(width: c * 6.85, height: c * 6.85)
                ForEach(0..<RECORRIDO.count, id: \.self) { i in
                    let cae = sala.phase == .landed && sala.move?.to == i
                    Losa(casilla: RECORRIDO[i])
                        .frame(width: c - 2.5, height: c - 2.5)
                        .scaleEffect(cae ? 1.18 : 1)
                        .animation(.spring(duration: 0.4, bounce: 0.6), value: cae)
                        .position(punto(i, c))
                        .zIndex(cae ? 1 : 0)
                }
                centro.frame(width: c * 6.5, height: c * 6.5)
                ForEach(sala.players) { j in ficha(j, c) }
            }
            .frame(width: g.size.width, height: g.size.width)
            .modifier(Temblor(t: temblor))
        }
        .aspectRatio(1, contentMode: .fit)
        .task(id: sala.clave) {
            if sala.phase == .card, sala.move?.card?.id == "terremoto", !calma {
                temblor = 0
                withAnimation(.linear(duration: 1.3).delay(1)) { temblor = 1 }
            }
            await caminar()
        }
    }

    private func punto(_ i: Int, _ c: CGFloat) -> CGPoint {
        let (col, fila): (Int, Int) = i < 8 ? (0, 8 - i) : i < 16 ? (i - 8, 0) : i < 24 ? (8, i - 16) : (32 - i, 8)
        return CGPoint(x: (CGFloat(col) + 0.5) * c, y: (CGFloat(fila) + 0.5) * c)
    }

    private func casilla(_ j: Jugador) -> Int {
        if let paso, paso.id == j.id { return paso.pos }
        if sala.phase == .moving, sala.turn?.targetId == j.id, let m = sala.move { return m.from }
        return j.pos
    }

    private func ficha(_ j: Jugador, _ c: CGFloat) -> some View {
        let aqui = sala.players.filter { casilla($0) == casilla(j) }
        let k = aqui.firstIndex(of: j) ?? 0
        let porFila = aqui.count == 1 ? 1 : aqui.count <= 4 ? 2 : aqui.count <= 9 ? 3 : 4
        let hueco = c * 0.92 / CGFloat(porFila)
        let filas = (aqui.count + porFila - 1) / porFila
        let p = punto(casilla(j), c)
        let dx = (CGFloat(k % porFila) - CGFloat(porFila - 1) / 2) * hueco
        let dy = (CGFloat(k / porFila) - CGFloat(filas - 1) / 2) * hueco
        let turno = sala.turn?.targetId == j.id
        return Cara(sala: sala, jugador: j, lado: porFila == 1 ? c * 0.82 : hueco * 0.98)
            .overlay { if j.jail == true { Image("losa-carcel").resizable().padding(porFila == 1 ? 2 : 1).opacity(0.75) } }
            .shadow(color: .black.opacity(0.35), radius: 3, y: 2)
            .scaleEffect(turno && porFila == 1 ? 1.12 : 1)
            .position(x: p.x + dx, y: p.y + dy)
            .animation(.spring(duration: 0.24, bounce: 0.45), value: casilla(j))
            .zIndex(turno ? 3 : 2)
    }

    private func caminar() async {
        guard sala.phase == .moving, let m = sala.move, let id = sala.turn?.targetId else { paso = nil; return }
        let pasos = m.steps ?? (m.to - m.from + RECORRIDO.count) % RECORRIDO.count
        let cada = min(230, sala.total / Double(pasos + 2))
        paso = Paso(id: id, pos: m.from)
        for n in 1...max(1, pasos) {
            try? await Task.sleep(for: .milliseconds(cada))
            if Task.isCancelled { return }
            paso = Paso(id: id, pos: (m.from + n) % RECORRIDO.count)
        }
    }
}
