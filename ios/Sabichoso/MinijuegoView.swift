import SwiftUI

/// Los minijuegos para todos y el duelo. La espera de los reflejos va aparte, en `ReflejosView`.
struct MinijuegoView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego

    private var fin: Bool { sala.phase == .miniResult }
    private var chico: Bool { CHICA || sala.players.count > 7 }

    var body: some View {
        VStack(spacing: CHICA ? 8 : 14) {
            if let g = sala.mini {
                if sala.phase == .miniIntro { entrada(g) } else {
                    switch g.kind {
                    case .relampago, .memoria: preguntas(g)
                    case .probable: votacion(g)
                    case .minoria: minoria(g)
                    case .reflejos: tiempos(g)
                    case .ojimetro: aOjo(g)
                    case .bomba: if fin { explosion(g) } else { BombaView(sala: sala, g: g) }
                    case .duelo: duelo(g)
                    case .otro: entrada(g)
                    }
                }
            }
        }
    }

    private func mandar(_ v: Int) { juego.hacer("mini", v) }

    private func titulo(_ g: Mini) -> some View {
        Text(g.total > 1 ? "\(g.kind.nombre) · \(g.round) de \(g.total)" : g.kind.nombre).font(.rotulo(CHICA ? 24 : 29)).lineLimit(1).minimumScaleFactor(0.6)
    }

    private func nota(_ t: String) -> some View { Text(t).font(.redonda(.headline, .bold)).multilineTextAlignment(.center) }

    @ViewBuilder private func entrada(_ g: Mini) -> some View {
        if g.sudden == true { Text("¡De repente…!").font(.redonda(.title3, .heavy)).padding(.horizontal, 16).padding(.vertical, 6).background(Capsule().fill(Color.mango)).foregroundStyle(Color.tinta) }
        if g.duel == nil { Losa(mini: g.kind).frame(width: CHICA ? 104 : 150) }
        Text(g.kind.nombre).font(.rotulo(42)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
        if g.duel != nil { Versus(sala: sala, g: g) }
        Text(g.kind.como).font(.redonda(.title3, .semibold)).multilineTextAlignment(.center)
    }

    // MARK: Relámpago y ojo vivo

    @ViewBuilder private func preguntas(_ g: Mini) -> some View {
        titulo(g)
        if let dibujos = g.grid {
            Text("Miren bien…").font(.redonda(.title3, .bold))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: 4), spacing: CHICA ? 6 : 12) {
                ForEach(dibujos.indices, id: \.self) { i in Text(dibujos[i]).font(.system(size: CHICA ? 40 : 50)).frame(maxWidth: .infinity, minHeight: CHICA ? 54 : 70) }
            }
            .tarjeta(CHICA ? 10 : 16)
        } else if let q = g.question {
            PreguntaView(q: q, etiqueta: q.category, elegida: g.mine?.numero, grande: g.kind == .memoria, tocar: g.mine == nil && !fin ? mandar : nil)
            if fin { nota(g.winners.isEmpty ? "Nadie acertó" : "Acertaron: \(sala.nombres(g.winners))") }
        }
    }

    // MARK: Votaciones

    @ViewBuilder private func votacion(_ g: Mini) -> some View {
        Text("Votación \(g.round) de \(g.total)").font(.redonda(.headline, .heavy))
        Text("¿Quién es más probable que \(g.prompt ?? "")?").font(.redonda(.title2, .heavy)).multilineTextAlignment(.center).tarjeta(22)
        if fin {
            let cuenta = Dictionary(grouping: (g.votes ?? [:]).values.compactMap(\.persona), by: { $0 }).mapValues(\.count)
            tabla(cuenta.sorted { $0.value > $1.value }.map { Fila(id: $0.key, valor: "\($0.value)", bien: g.winners.contains($0.key)) })
        } else if let id = g.mine?.persona {
            HStack(spacing: 12) {
                Cara(sala: sala, jugador: sala.jugador(id), lado: 52)
                Text("Votaste por \(sala.nombre(id))").font(.rotulo(27)).lineLimit(2).minimumScaleFactor(0.7)
            }
        } else {
            Personas(sala: sala) { juego.hacer("mini", $0) }
        }
    }

    @ViewBuilder private func minoria(_ g: Mini) -> some View {
        titulo(g)
        Text("¿Qué prefieres?").font(.redonda(.title3, .bold))
        ForEach(Array((g.question?.options ?? []).enumerated()), id: \.offset) { i, texto in
            let lado = (g.votes ?? [:]).filter { $0.value.numero == i }.map(\.key).sorted()
            let gana = fin && lado.contains { g.winners.contains($0) }
            Button { mandar(i) } label: {
                VStack(spacing: 8) {
                    Text(texto).font(.rotulo(CHICA ? 25 : 30)).minimumScaleFactor(0.6)
                    if fin { HStack(spacing: -8) { ForEach(lado, id: \.self) { Cara(sala: sala, jugador: sala.jugador($0), lado: 38) } }.frame(height: 40) }
                }
                .frame(minHeight: CHICA ? 74 : 96)
            }
            .buttonStyle(Boton(color: i == 0 ? .mango : .guayaba))
            .overlay(alignment: .topTrailing) {
                if g.mine?.numero == i { Image(systemName: "checkmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(.white, Color.tinta).font(.title).offset(x: 5, y: -7) }
            }
            .allowsHitTesting(g.mine == nil && !fin)
            .opacity(fin ? (gana || g.winners.isEmpty ? 1 : 0.45) : g.mine == nil || g.mine?.numero == i ? 1 : 0.5)
        }
        if fin { nota(g.winners.isEmpty ? "Sin minoría: no gana nadie" : "Gana la minoría: +40 para \(sala.nombres(g.winners))") }
        else if g.mine != nil { nota("A ver qué escogió el resto…") }
    }

    // MARK: Reflejos y a ojo

    @ViewBuilder private func tiempos(_ g: Mini) -> some View {
        titulo(g)
        Text(g.winners.first.map { "¡\(sala.nombre($0)) fue más rápido que nadie!" } ?? "Nadie tocó a tiempo").font(.redonda(.title2, .heavy)).multilineTextAlignment(.center)
        tabla(numeros(g) { $0 < 0 ? .max : $0 }.map { Fila(id: $0.id, valor: $0.n < 0 ? "Se adelantó" : "\(Self.segundos($0.n)) s", bien: g.winners.contains($0.id)) })
    }

    private static func segundos(_ ms: Int) -> String { (Double(ms) / 1000).formatted(.number.precision(.fractionLength(2)).locale(Locale(identifier: "es"))) }

    private struct Dicho { let id: String, n: Int }
    /// Lo que dijo cada persona, del mejor al peor.
    private func numeros(_ g: Mini, _ peso: (Int) -> Int) -> [Dicho] {
        (g.votes ?? [:]).compactMap { par in par.value.numero.map { Dicho(id: par.key, n: $0) } }.sorted { peso($0.n) < peso($1.n) }
    }

    @ViewBuilder private func aOjo(_ g: Mini) -> some View {
        titulo(g)
        Text(g.prompt ?? "").font(.redonda(.title2, .heavy)).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).tarjeta(18)
        if let r = g.range {
            if fin, let bien = r.answer {
                Text("\(bien.conPunto) \(r.unit)").font(.rotulo(44)).minimumScaleFactor(0.6).lineLimit(1)
                tabla(numeros(g) { abs($0 - bien) }.map { Fila(id: $0.id, valor: $0.n.conPunto, bien: g.winners.contains($0.id)) })
            } else if let mia = g.mine?.numero {
                Text("Dijiste \(mia.conPunto)").font(.rotulo(36))
                let faltan = sala.players.filter { $0.connected && !$0.done }.count
                nota(faltan == 1 ? "Falta 1 persona" : "Faltan \(faltan) personas")
            } else {
                Cantidad(r: r, decir: mandar)
            }
        }
    }

    // MARK: Bomba y duelo

    @ViewBuilder private func explosion(_ g: Mini) -> some View {
        Cara(sala: sala, jugador: sala.jugador(g.holder), lado: 132)
            .overlay(alignment: .bottomTrailing) { Image("losa-bomba").resizable().frame(width: 66, height: 66).offset(x: 16, y: 10) }
        Text("¡Bum!").font(.rotulo(64))
        Text("Le explotó a \(sala.nombre(g.holder)): −80").font(.redonda(.title2, .heavy)).multilineTextAlignment(.center)
        nota("+20 para los demás")
    }

    @ViewBuilder private func duelo(_ g: Mini) -> some View {
        let dentro = g.duel?.contains(sala.me ?? "") == true
        if sala.phase == .miniShow {
            Text(dentro ? "Los demás están apoyando a alguien" : "¿Quién ganará? Si aciertas, +20").font(.redonda(.title3, .heavy)).multilineTextAlignment(.center)
            Versus(sala: sala, g: g)
            if dentro { Text("¡Prepárate! Es a quien acierte primero").font(.rotulo(30)).multilineTextAlignment(.center) } else {
                HStack(spacing: 12) {
                    ForEach(g.duel ?? [], id: \.self) { id in
                        Button { juego.hacer("mini", id) } label: { Text(sala.nombre(id)).lineLimit(1).minimumScaleFactor(0.6) }
                            .buttonStyle(Boton(color: .mango)).opacity(g.mine == nil || g.mine?.persona == id ? 1 : 0.45)
                            .accessibilityAddTraits(g.mine?.persona == id ? .isSelected : [])
                    }
                }
                if let id = g.mine?.persona { nota("Vas con \(sala.nombre(id))") }
            }
        } else if let q = g.question {
            if fin {
                Text(g.winners.first.map { "¡\(sala.nombre($0)) gana el duelo! +100" } ?? (g.round < g.total ? "Nadie acertó. ¡Va otra!" : "Nadie acertó: quedan en tablas"))
                    .font(.rotulo(CHICA ? 24 : 29)).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.6)
            }
            Versus(sala: sala, g: g, apoyos: fin, pequeno: true)
            PreguntaView(q: q, etiqueta: "Duelo · \(q.category)", elegida: dentro ? g.mine?.numero : nil, tocar: dentro && g.mine == nil && !fin ? mandar : nil)
        }
    }

    // MARK: Resultados

    private struct Fila: Identifiable { let id: String, valor: String, bien: Bool }

    /// Con mucha gente van en dos columnas, para que quepan sin deslizar.
    private func tabla(_ filas: [Fila]) -> some View {
        let dos = filas.count > 5
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: dos ? 2 : 1), spacing: 6) {
            ForEach(filas) { f in
                HStack(spacing: dos ? 6 : 12) {
                    Cara(sala: sala, jugador: sala.jugador(f.id), lado: dos || chico ? 30 : 40)
                    Text(sala.nombre(f.id)).font(.redonda(dos ? .subheadline : .headline, .bold)).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 2)
                    Text(f.valor).font(.redonda(dos ? .subheadline : .title3, .heavy)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7).layoutPriority(1)
                }
                .padding(.horizontal, dos ? 8 : 14).padding(.vertical, dos || chico ? 5 : 7)
                .foregroundStyle(Color.tinta)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(f.bien ? Color.palma : .white))
            }
        }
    }
}

/// Quienes se enfrentan, con las caras de quienes apoyan a cada cual.
struct Versus: View {
    let sala: Sala, g: Mini
    var apoyos = true
    var pequeno = false

    var body: some View {
        if let d = g.duel, d.count == 2 {
            HStack(spacing: 8) {
                lado(d[0])
                Text("VS").font(.rotulo(pequeno ? 20 : 30)).foregroundStyle(.white).padding(pequeno ? 9 : 14).background(Circle().fill(Color.tinta))
                lado(d[1])
            }
        }
    }

    private func lado(_ id: String) -> some View {
        let gano = g.winners.contains(id), fuera = !g.winners.isEmpty && !gano
        let fans = (g.backs ?? [:]).filter { $0.value == id }.map(\.key).sorted()
        return VStack(spacing: 5) {
            Cara(sala: sala, jugador: sala.jugador(id), lado: pequeno ? (CHICA ? 46 : 58) : (CHICA ? 84 : 112)).scaleEffect(gano ? 1.12 : 1)
            Text(sala.nombre(id)).font(.redonda(.headline, .heavy)).lineLimit(1).minimumScaleFactor(0.7)
            if apoyos && !fans.isEmpty { HStack(spacing: -9) { ForEach(fans, id: \.self) { Cara(sala: sala, jugador: sala.jugador($0), lado: 28) } }.frame(height: 28) }
        }
        .frame(maxWidth: .infinity).opacity(fuera ? 0.45 : 1)
    }
}

/// Para poner un número sin teclado: se arrastra y se afina con los botones.
private struct Cantidad: View {
    let r: Mini.Rango, decir: (Int) -> Void
    @State private var v: Int
    init(r: Mini.Rango, decir: @escaping (Int) -> Void) {
        self.r = r; self.decir = decir
        _v = State(initialValue: Int((Double(r.min + r.max) / 2 / Double(r.step)).rounded()) * r.step)
    }
    var body: some View {
        VStack(spacing: 12) {
            HStack {
                paso(-1, "minus", "Menos")
                VStack(spacing: 0) {
                    Text(v.conPunto).font(.rotulo(46)).foregroundStyle(Color.anil).lineLimit(1).minimumScaleFactor(0.5).monospacedDigit()
                    if !r.unit.isEmpty { Text(r.unit).font(.redonda(.subheadline, .bold)) }
                }
                .frame(maxWidth: .infinity)
                paso(1, "plus", "Más")
            }
            Slider(value: .init(get: { Double(v) }, set: { v = poner(Int(($0 / Double(r.step)).rounded()) * r.step) }), in: Double(r.min)...Double(r.max))
                .tint(.guayaba).accessibilityLabel("Tu respuesta").accessibilityValue("\(v)")
            Button("Digo \(v.conPunto)") { decir(v) }.buttonStyle(Boton(color: .palma))
        }
        .tarjeta()
        .sensoryFeedback(.selection, trigger: v)
    }
    private func poner(_ n: Int) -> Int { min(r.max, max(r.min, n)) }
    private func paso(_ signo: Int, _ icono: String, _ texto: String) -> some View {
        Button { v = poner(v + signo * r.step) } label: { Image(systemName: icono).font(.title2.weight(.heavy)).foregroundStyle(.white).frame(width: 52, height: 52).background(Circle().fill(Color.anil)) }
            .buttonStyle(.plain).buttonRepeatBehavior(.enabled).accessibilityLabel(texto)
    }
}

/// La bomba pasa de mano en mano y nadie sabe cuánta mecha le queda.
private struct BombaView: View {
    let sala: Sala, g: Mini
    @State private var late = false
    @Environment(\.accessibilityReduceMotion) private var calma

    var body: some View {
        let mia = g.holder == sala.me
        VStack(spacing: CHICA ? 8 : 14) {
            Image("losa-bomba").resizable().frame(width: CHICA ? 104 : 150, height: CHICA ? 104 : 150).scaleEffect(late ? 1.07 : 0.97)
                .padding(CHICA ? 12 : 18).background(Circle().fill(.white))
                .overlay(alignment: .bottomTrailing) { Cara(sala: sala, jugador: sala.jugador(g.holder), lado: CHICA ? 58 : 76).id(g.holder).transition(.scale) }
            Text(mia ? "¡La tienes tú!" : "La tiene \(sala.nombre(g.holder))").font(.rotulo(CHICA ? 30 : 38)).lineLimit(1).minimumScaleFactor(0.6)
            if let q = g.question { Cuenta(q: q, mia: mia).id(g.step) }
        }
        .task {
            while !Task.isCancelled {
                Sonido.uno.tic()
                if !calma { withAnimation(.easeInOut(duration: 0.24)) { late.toggle() } }
                try? await Task.sleep(for: .milliseconds(480))
            }
        }
    }

    /// Cada cuenta es una vista nueva, para poder contestar otra vez.
    private struct Cuenta: View {
        let q: Pregunta, mia: Bool
        @State private var enviada: Int?
        @Environment(Juego.self) private var juego
        var body: some View {
            PreguntaView(q: q, etiqueta: mia ? "Resuelve y pásala" : "", elegida: enviada, grande: true, tocar: mia && enviada == nil ? { enviada = $0; juego.hacer("mini", $0) } : nil)
        }
    }
}

/// Todo de golpe, sin animaciones: el tiempo cuenta desde que se pinta de verde en este teléfono.
struct ReflejosView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    @State private var verde: Date?
    @State private var tocado = false
    private var ya: Bool { sala.phase == .miniAsk }

    var body: some View {
        VStack(spacing: 14) {
            Text("¡Reflejos! · \(sala.mini?.round ?? 1) de \(sala.mini?.total ?? 1)").font(.rotulo(CHICA ? 24 : 29))
            if let ms = sala.mini?.mine?.numero {
                VStack(spacing: 10) {
                    Ave(gesto: ms < 0 ? .mal : .feliz).frame(width: CHICA ? 120 : 170)
                    Text(ms < 0 ? "¡Te adelantaste! −20" : "\(ms.conPunto) milésimas").font(.rotulo(36)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                Text(ya ? "¡YA!" : "Espera…").font(.rotulo(ya ? 84 : 56)).foregroundStyle(Color.tinta)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(RoundedRectangle(cornerRadius: 34, style: .continuous).fill(ya ? Color.palma : .guayaba))
                    .contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 0).onChanged { _ in tocar() })
                    .transaction { $0.animation = nil }
                    .accessibilityElement(children: .ignore).accessibilityLabel(ya ? "¡YA!" : "Espera…").accessibilityAddTraits(.isButton)
                    .accessibilityAction { tocar() }
            }
        }
        .padding(.bottom, 12)
        .onChange(of: ya, initial: true) { _, v in if v, verde == nil { verde = .now } }
    }

    private func tocar() {
        guard !tocado else { return }
        tocado = true
        // Un −1 es que tocó con la pantalla todavía en rojo.
        juego.hacer("mini", ya ? verde.map { Int(Date().timeIntervalSince($0) * 1000) } ?? -1 : -1)
    }
}

/// La carta sorpresa entra de espaldas y se voltea.
struct CartaView: View {
    let carta: Carta
    @State private var vuelta = false
    @Environment(\.accessibilityReduceMotion) private var calma

    private var icono: String {
        switch carta.id {
        case "lluvia": "dollarsign.circle.fill"
        case "robin": "arrow.up.arrow.down"
        case "terremoto": "shuffle"
        case "marea": "water.waves"
        case "taxi": "car.fill"
        case "escudos": "shield.fill"
        case "cumple": "birthday.cake.fill"
        case "invita": "creditcard.fill"
        case "bote": "banknote.fill"
        case "fiesta": "party.popper.fill"
        default: "questionmark"
        }
    }

    var body: some View {
        let forma = RoundedRectangle(cornerRadius: 22, style: .continuous)
        ZStack {
            ZStack {
                forma.fill(Color.uva)
                forma.strokeBorder(.white, lineWidth: 6)
                Losa(casilla: .sorpresa).frame(width: 104)
            }
            .opacity(vuelta ? 0 : 1)
            VStack(spacing: 8) {
                Image(systemName: icono).font(.system(size: 32, weight: .heavy)).foregroundStyle(.white).frame(width: 64, height: 64).background(Circle().fill(Color.uva))
                Text(carta.title).font(.rotulo(24)).lineLimit(2).minimumScaleFactor(0.6)
                Text(carta.text).font(.redonda(.subheadline, .bold)).minimumScaleFactor(0.7)
            }
            .multilineTextAlignment(.center).foregroundStyle(Color.tinta).padding(14).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(forma.fill(.white).overlay(forma.strokeBorder(Color.mango, lineWidth: 6)))
            .rotation3DEffect(.degrees(180), axis: (x: 0, y: 1, z: 0))
            .opacity(vuelta ? 1 : 0)
        }
        // La cara de atrás desaparece justo cuando la carta está de canto.
        .animation(calma ? nil : .linear(duration: 0.01).delay(0.18), value: vuelta)
        .rotation3DEffect(.degrees(vuelta ? 180 : 0), axis: (x: 0, y: 1, z: 0), perspective: 0.5)
        .animation(calma ? nil : .spring(duration: 0.7, bounce: 0.25), value: vuelta)
        .frame(width: 186, height: 228)
        .shadow(color: .black.opacity(0.3), radius: 10, y: 5)
        .task { try? await Task.sleep(for: .milliseconds(calma ? 0 : 650)); vuelta = true }
        .accessibilityElement(children: .ignore).accessibilityLabel("Carta sorpresa: \(carta.title). \(carta.text)")
    }
}

/// Sacudida del tablero con el terremoto.
struct Temblor: GeometryEffect {
    var t: Double
    var animatableData: Double { get { t } set { t = newValue } }
    func effectValue(size: CGSize) -> ProjectionTransform { ProjectionTransform(CGAffineTransform(translationX: sin(t * .pi * 14) * 8 * (1 - t), y: cos(t * .pi * 11) * 4 * t * (1 - t))) }
}

extension Int { var conPunto: String { formatted(.number.locale(Locale(identifier: "es"))) } }
