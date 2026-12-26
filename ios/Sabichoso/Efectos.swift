import SwiftUI

/// Papelillos que saltan desde el centro cuando alguien acierta.
struct Papelillos: View {
    var lluvia = false
    @State private var inicio = Date()
    @Environment(\.accessibilityReduceMotion) private var calma
    private let colores: [Color] = [.mango, .guayaba, .white, .cielo, .naranja, .tinta]

    var body: some View {
        if !calma {
            TimelineView(.animation) { t in
                Canvas { c, s in
                    let e = t.date.timeIntervalSince(inicio)
                    if !lluvia && e > 3 { return }
                    for i in 0..<(lluvia ? 70 : 90) {
                        let a = Double(i) * 2.399, v = 0.55 + Double(i * 37 % 100) / 140
                        var x, y: Double
                        if lluvia {
                            let ciclo = 4.5 + Double(i % 7) * 0.5
                            let k = ((e + Double(i) * 0.37) / ciclo).truncatingRemainder(dividingBy: 1)
                            x = Double(i * 53 % 100) / 100 * s.width + sin(e * 1.6 + a) * 16
                            y = k * (s.height + 60) - 30
                        } else {
                            x = s.width / 2 + cos(a) * v * s.width * (1 - exp(-3 * e))
                            y = s.height * 0.42 + sin(a) * v * s.width * (1 - exp(-3 * e)) + 260 * e * e
                        }
                        var p = c
                        p.translateBy(x: x, y: y)
                        p.rotate(by: .radians(a + e * (3 + v * 4)))
                        p.scaleBy(x: 1, y: cos(e * (5 + v * 5) + a))
                        p.opacity = lluvia ? 0.9 : max(0, min(1, 3 - e))
                        p.fill(Path(roundedRect: CGRect(x: -5, y: -8, width: 10, height: 16), cornerRadius: 2), with: .color(colores[i % colores.count]))
                    }
                }
            }
            .ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true)
        }
    }
}

/// Banda que cruza la pantalla en los momentos fuertes.
struct Banda: View {
    let sala: Sala
    @State private var visible = false
    private struct Datos: Equatable { let titulo: String, texto: String, ids: [String], color: Color }

    private var datos: Datos? {
        let yo = sala.turn?.targetId ?? ""
        func quienes(_ por: String) -> [String] { sala.deltas.filter { $0.why == por }.map(\.id) }
        switch sala.phase {
        case .landed:
            let comidos = quienes("comido"), robados = quienes("le robaron")
            if !comidos.isEmpty { return Datos(titulo: "¡Ñam!", texto: "\(sala.nombre(yo)) se comió a \(comidos.map(sala.nombre).joined(separator: " y "))", ids: [yo] + comidos, color: .guayaba) }
            if let r = robados.first { return Datos(titulo: "¡Manos arriba!", texto: "\(sala.nombre(yo)) le robó 50 a \(sala.nombre(r))", ids: [yo, r], color: .naranja) }
            if !quienes("vuelta completa").isEmpty { return Datos(titulo: "¡Vuelta completa!", texto: "+200 para \(sala.nombre(yo))", ids: [yo], color: .palma) }
            if !quienes("bote").isEmpty { return Datos(titulo: "¡El bote!", texto: "Se lo lleva \(sala.nombre(yo))", ids: [yo], color: .mango) }
            if sala.move?.back == true { return Datos(titulo: "¡Tres dobles!", texto: "\(sala.nombre(yo)) vuelve a la salida", ids: [yo], color: .guayaba) }
            return nil
        // A quien roba no se le tapa la pregunta: tiene pocos segundos.
        case .stealAnswer where sala.turn?.thiefId != sala.me: return Datos(titulo: "¡Robo!", texto: "\(sala.nombre(sala.turn?.thiefId)) va por ella", ids: [sala.turn?.thiefId ?? ""], color: .mango)
        case .miniIntro:
            if let d = sala.mini?.duel { return Datos(titulo: "¡Duelo!", texto: d.map(sala.nombre).joined(separator: " contra "), ids: d, color: .guayaba) }
            return sala.mini?.sudden == true ? Datos(titulo: "¡De repente…!", texto: "Juegan todos: \(sala.mini?.kind.nombre ?? "")", ids: [], color: .mango) : nil
        case .miniResult where sala.mini?.kind == .bomba:
            return Datos(titulo: "¡Bum!", texto: "Le explotó a \(sala.nombre(sala.mini?.holder))", ids: [sala.mini?.holder ?? ""], color: .naranja)
        default: return nil
        }
    }

    var body: some View {
        ZStack {
            if visible, let d = datos {
                HStack(spacing: 14) {
                    HStack(spacing: -14) { ForEach(d.ids, id: \.self) { Cara(sala: sala, jugador: sala.jugador($0), lado: 62) } }
                    VStack(alignment: .leading, spacing: 0) {
                        Text(d.titulo).font(.rotulo(34)).lineLimit(1).minimumScaleFactor(0.6)
                        Text(d.texto).font(.redonda(.headline, .bold)).lineLimit(2)
                    }
                }
                .foregroundStyle(Color.tinta).padding(.vertical, 18).padding(.horizontal, 24).frame(maxWidth: .infinity)
                .background(d.color.shadow(.drop(color: .black.opacity(0.3), radius: 12, y: 6)))
                .rotationEffect(.degrees(-4)).padding(.horizontal, -20)
                .transition(.asymmetric(insertion: .move(edge: .leading), removal: .move(edge: .trailing)))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).allowsHitTesting(false)
        .task(id: sala.clave) {
            visible = false
            guard datos != nil else { return }
            withAnimation(.spring(duration: 0.45, bounce: 0.25)) { visible = true }
            try? await Task.sleep(for: .milliseconds(sala.phase == .landed ? 1900 : 1200))
            withAnimation(.easeIn(duration: 0.25)) { visible = false }
        }
    }
}

struct BarraReacciones: View {
    let sobre: Color
    /// Con fondo propio, para cuando pasa contenido por debajo.
    var solida = false
    @Environment(Juego.self) private var juego
    @State private var toques = 0
    var body: some View {
        HStack(spacing: 2) {
            ForEach(REACCIONES, id: \.self) { e in
                Button { juego.reaccionar(e); toques += 1 } label: { Text(e).font(.system(size: 27)).frame(maxWidth: .infinity, minHeight: 48).contentShape(Rectangle()) }
                    .buttonStyle(Saltarin())
            }
        }
        .padding(.horizontal, 8).background { if solida { Capsule().fill(.white).shadow(color: .black.opacity(0.22), radius: 10, y: 3) } else { Capsule().fill(sobre.opacity(0.14)) } }.padding(.horizontal, 16).padding(.bottom, 6)
        .sensoryFeedback(.impact(weight: .light), trigger: toques)
    }
    private struct Saltarin: ButtonStyle {
        func makeBody(configuration c: Configuration) -> some View { c.label.scaleEffect(c.isPressed ? 1.4 : 1).animation(.spring(duration: 0.25, bounce: 0.6), value: c.isPressed) }
    }
}

/// Las reacciones de todos suben flotando con el nombre de quien las mandó.
struct Flotantes: View {
    @Environment(Juego.self) private var juego
    var body: some View {
        GeometryReader { g in ForEach(juego.reacciones) { r in Burbuja(r: r, alto: g.size.height).position(x: g.size.width * (0.08 + r.x), y: g.size.height - 110) } }
            .allowsHitTesting(false).accessibilityHidden(true)
    }
    private struct Burbuja: View {
        let r: Reaccion, alto: CGFloat
        @State private var sube = false
        var body: some View {
            VStack(spacing: 0) {
                Text(r.emoji).font(.system(size: 46))
                Text(r.quien).font(.redonda(.caption, .heavy)).foregroundStyle(.white).padding(.horizontal, 8).padding(.vertical, 2).background(Capsule().fill(Color.tinta))
            }
            .fixedSize().scaleEffect(sube ? 1 : 0.4).offset(y: sube ? -alto * 0.55 : 0).opacity(sube ? 0 : 1)
            .onAppear { withAnimation(.easeOut(duration: 2.8)) { sube = true } }
        }
    }
}
