import SwiftUI

/// Lo que se ve en cada momento del turno, salvo lo que pasa sobre el tablero.
struct FaseView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    @State private var enviada: Int?
    @State private var apuesta = 100.0

    private var objetivo: String { sala.nombre(sala.turn?.targetId) }

    var body: some View {
        VStack(spacing: CHICA ? 8 : 14) { contenido }.frame(maxWidth: .infinity).padding(.vertical, 4)
    }

    @ViewBuilder private var contenido: some View {
        switch sala.phase {
        case .spin: ruleta
        case .difficulty: dificultad
        case .bet: apuestas
        case .answer: respuesta
        case .steal: robo
        case .stealAnswer: respuestaRobada
        case .reveal: solucion
        case .miniIntro: miniEntrada
        case .miniAsk, .miniResult: mini
        case .finalBet: finalApuesta
        case .finalAsk, .finalResult: finalPregunta
        case .tieIntro: empate
        case .tieAsk, .tieResult: desempate
        default: EmptyView()
        }
    }

    // MARK: Turno

    private var ruleta: some View {
        VStack(spacing: 34) {
            Text("¿A quién le toca?").font(.rotulo(36))
            RuletaView(sala: sala).padding(.horizontal, 14)
        }
    }

    private func cabeza(_ texto: String, _ id: String?) -> some View {
        HStack(spacing: 12) {
            Cara(sala: sala, jugador: sala.jugador(id), lado: CHICA ? 44 : 56)
            Text(texto).font(.rotulo(CHICA ? 24 : 29)).lineLimit(2).minimumScaleFactor(0.7)
        }
        .accessibilityElement(children: .combine)
    }

    private var dificultad: some View {
        VStack(spacing: CHICA ? 10 : 18) {
            if sala.mio { Ave(gesto: .feliz).frame(width: CHICA ? 92 : 150) } else { Cara(sala: sala, jugador: sala.jugador(sala.turn?.targetId), lado: 132) }
            Text(sala.mio ? "¡Te toca a ti!" : "¡Le toca a \(objetivo)!").font(.rotulo(40)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
            if sala.jugador(sala.turn?.targetId)?.double == true { Text("Esta pregunta vale el doble").font(.redonda(.headline, .heavy)) }
            if sala.mio {
                VStack(spacing: 12) {
                    nivel(1, .palma)
                    nivel(2, .naranja)
                    nivel(3, .guayaba)
                }
            } else {
                Text("Está escogiendo la dificultad…").font(.redonda(.headline, .semibold))
            }
        }
    }

    private func nivel(_ n: Int, _ color: Color) -> some View {
        let hay = sala.turn?.levels.contains(n) == true
        return Button { juego.hacer("difficulty", n) } label: {
            HStack {
                Text(hay ? NIVELES[n]!.nombre : "Agotada")
                Spacer()
                Text("\(NIVELES[n]!.puntos)").font(.rotulo(30))
            }
        }
        .buttonStyle(Boton(color: color)).disabled(!hay)
    }

    private var datos: String {
        guard let t = sala.turn else { return "" }
        return [t.category, t.difficulty.flatMap { NIVELES[$0]?.nombre }, "\(t.worth) puntos"].compactMap { $0 }.joined(separator: " · ")
    }

    @ViewBuilder private var apuestas: some View {
        let faltan = sala.players.filter { $0.connected && !$0.done && $0.id != sala.turn?.targetId }.count
        if let q = sala.turn?.question {
            cabeza("¿La sabe \(objetivo)?", sala.turn?.targetId)
            PreguntaView(q: q, etiqueta: datos)
        } else {
            Ave(gesto: .normal).frame(width: CHICA ? 120 : 180)
            Text("Están apostando por ti").font(.rotulo(36)).multilineTextAlignment(.center)
            Text(datos).font(.redonda(.headline, .bold)).multilineTextAlignment(.center)
            Text("Tu pregunta sale en cuanto todos apuesten. Respira.").font(.redonda(.body, .medium)).multilineTextAlignment(.center)
            HStack(spacing: -8) { ForEach(sala.players.filter(\.done)) { Cara(sala: sala, jugador: $0, lado: 46).transition(.scale) } }.frame(height: 48)
            Text(faltan == 1 ? "Falta 1 apuesta" : "Faltan \(faltan) apuestas").font(.redonda(.headline, .bold))
        }
    }

    private func responder(_ i: Int) { enviada = i; juego.hacer("answer", i) }

    @ViewBuilder private var respuesta: some View {
        cabeza(sala.mio ? "¡Responde!" : "Responde \(objetivo)", sala.turn?.targetId)
        if let q = sala.turn?.question { PreguntaView(q: q, etiqueta: datos, elegida: enviada, tocar: sala.mio && enviada == nil ? responder : nil) }
    }

    @ViewBuilder private var robo: some View {
        cabeza(sala.turn?.answer == nil ? "A \(objetivo) se le acabó el tiempo" : "\(objetivo) falló", sala.turn?.targetId)
        if let q = sala.turn?.question { PreguntaView(q: q, etiqueta: datos, fallada: sala.turn?.answer) }
        if sala.mio { Text("A ver si alguien te la roba…").font(.redonda(.title3, .bold)) }
    }

    @ViewBuilder private var respuestaRobada: some View {
        let ladron = sala.turn?.thiefId == sala.me
        cabeza(ladron ? "¡Es tuya! Responde" : "\(sala.nombre(sala.turn?.thiefId)) la quiere robar", sala.turn?.thiefId)
        if let q = sala.turn?.question { PreguntaView(q: q, etiqueta: datos, elegida: enviada, fallada: sala.turn?.answer, tocar: ladron && enviada == nil ? responder : nil) }
    }

    @ViewBuilder private var solucion: some View {
        if let t = sala.turn, let q = t.question {
            let bien = t.targetRight == true || t.robada
            HStack(spacing: 10) {
                Ave(gesto: bien ? .feliz : .mal).frame(width: CHICA ? 58 : 78)
                Text(t.targetRight == true ? "¡\(objetivo) la sabía!" : t.robada ? "¡\(sala.nombre(t.thiefId)) la robó!" : t.thiefId != nil ? "\(sala.nombre(t.thiefId)) tampoco la sabía" : "Nadie la sabía")
                    .font(.rotulo(CHICA ? 24 : 29)).minimumScaleFactor(0.55).lineLimit(2)
            }
            PreguntaView(q: q, etiqueta: datos, elegida: t.thiefAnswer ?? t.answer, fallada: t.targetRight == true ? nil : t.answer)
            if let b = t.bets, !b.isEmpty {
                HStack(alignment: .top, spacing: 12) {
                    votantes("La sabía", b.filter(\.value).map(\.key), gano: t.targetRight == true)
                    votantes("No la sabía", b.filter { !$0.value }.map(\.key), gano: t.targetRight != true)
                }
            }
        }
    }

    private func votantes(_ titulo: String, _ ids: [String], gano: Bool) -> some View {
        VStack(spacing: 6) {
            Text(gano ? "\(titulo) +20" : titulo).font(.redonda(.subheadline, .heavy))
            HStack(spacing: -9) { ForEach(ids.sorted(), id: \.self) { Cara(sala: sala, jugador: sala.jugador($0), lado: 34) } }.frame(height: 36)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 10)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(sala.sobre.opacity(gano ? 0.2 : 0.08)))
    }

    // MARK: Minijuegos

    @ViewBuilder private var miniEntrada: some View {
        let rayo = sala.mini?.relampago == true
        Losa(casilla: .fiesta).frame(width: CHICA ? 90 : 130)
        Text(rayo ? "Relámpago" : "¿Quién es más probable que…?").font(.rotulo(42)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
        Text(rayo ? "5 preguntas para todos. Mientras más rápido, más puntos." : "Voten por alguien. Si votas con la mayoría, ganas 30.").font(.redonda(.title3, .semibold)).multilineTextAlignment(.center)
    }

    @ViewBuilder private var mini: some View {
        if let g = sala.mini {
            let fin = sala.phase == .miniResult
            if g.relampago, let q = g.question {
                Text("Relámpago \(g.round) de \(g.total)").font(.rotulo(30))
                PreguntaView(q: q, etiqueta: q.category, elegida: { if case .opcion(let n) = g.mine { n } else { nil } }(), tocar: g.mine == nil && !fin ? { juego.hacer("mini", $0) } : nil)
                if fin { Text(g.winners.isEmpty ? "Nadie acertó" : "Acertaron: \(g.winners.map(sala.nombre).joined(separator: ", "))").font(.redonda(.headline, .bold)).multilineTextAlignment(.center) }
            } else {
                Text("Votación \(g.round) de \(g.total)").font(.redonda(.headline, .heavy))
                Text("¿Quién es más probable que \(g.prompt ?? "")?").font(.redonda(.title2, .heavy)).multilineTextAlignment(.center).tarjeta(22)
                if fin {
                    let cuenta = Dictionary(grouping: (g.votes ?? [:]).values.compactMap { v -> String? in if case .persona(let id) = v { id } else { nil } }, by: { $0 }).mapValues(\.count)
                    ForEach(sala.players.filter { cuenta[$0.id] != nil }.sorted { cuenta[$0.id]! > cuenta[$1.id]! }) { j in
                        fila(j, "\(cuenta[j.id]!)", bien: g.winners.contains(j.id))
                    }
                } else if case .persona(let id) = g.mine {
                    cabeza("Votaste por \(sala.nombre(id))", id)
                } else {
                    Personas(sala: sala) { juego.hacer("mini", $0) }
                }
            }
        }
    }

    private func fila(_ j: Jugador, _ valor: String, bien: Bool) -> some View {
        HStack(spacing: 12) {
            Cara(sala: sala, jugador: j, lado: 40)
            Text(j.name).font(.redonda(.headline, .bold))
            Spacer()
            Text(valor).font(.redonda(.title3, .heavy)).monospacedDigit()
        }
        .padding(.horizontal, 14).padding(.vertical, 7)
        .foregroundStyle(Color.tinta)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(bien ? Color.palma : .white))
    }

    // MARK: Final y desempate

    @ViewBuilder private var finalApuesta: some View {
        if let f = sala.final {
            if !CHICA { Ave(gesto: .normal).frame(width: 130) }
            Text("La gran final").font(.rotulo(42))
            Text("Una última pregunta para todos. Tema: \(f.category). Si aciertas ganas lo que apuestes; si no, lo pierdes.").font(.redonda(.headline, .semibold)).multilineTextAlignment(.center)
            if let mia = f.myBet {
                Text("Apostaste \(mia)").font(.rotulo(34))
                let faltan = sala.players.filter { $0.connected && !$0.done }.count
                Text(faltan == 1 ? "Falta 1 persona" : "Faltan \(faltan) personas").font(.redonda(.headline, .bold))
            } else {
                VStack(spacing: 10) {
                    Text("\(Int(apuesta))").font(.rotulo(56)).contentTransition(.numericText(value: apuesta)).foregroundStyle(Color.anil)
                    Slider(value: $apuesta, in: 0...Double(max(10, f.maxBet)), step: 10).tint(.guayaba).accessibilityLabel("Tu apuesta")
                    HStack { Text("0"); Spacer(); Text("\(f.maxBet)") }.font(.redonda(.subheadline, .bold)).monospacedDigit()
                    Button("Apostar \(Int(apuesta))") { juego.hacer("finalBet", Int(apuesta)) }.buttonStyle(Boton(color: .guayaba))
                }
                .tarjeta()
                .sensoryFeedback(.selection, trigger: apuesta)
            }
        }
    }

    @ViewBuilder private var finalPregunta: some View {
        if let f = sala.final, let q = f.question {
            Text("La gran final").font(.rotulo(32))
            PreguntaView(q: q, etiqueta: f.category, elegida: f.mine, tocar: sala.phase == .finalAsk && f.mine == nil ? { juego.hacer("finalAnswer", $0) } : nil)
            if let r = f.results {
                let columnas = Array(repeating: GridItem(.flexible(), spacing: 6), count: min(r.count, r.count > 5 ? (r.count + 1) / 2 : 5))
                LazyVGrid(columns: columnas, spacing: 10) {
                    ForEach(r) { x in
                        VStack(spacing: -7) {
                            Cara(sala: sala, jugador: sala.jugador(x.id), lado: 48)
                            Text((x.right ? x.bet + x.bonus : -x.bet).conSigno).font(.redonda(.footnote, .heavy)).monospacedDigit().foregroundStyle(Color.tinta)
                                .padding(.horizontal, 8).padding(.vertical, 2).background(Capsule().fill(x.right ? Color.palma : .guayaba)).overlay(Capsule().strokeBorder(.white, lineWidth: 1.5))
                        }
                        .accessibilityElement(children: .ignore).accessibilityLabel("\(sala.nombre(x.id)): \(x.right ? "acertó" : "falló"), \(x.bet) puntos")
                    }
                }
            }
        }
    }

    private func duelo(_ d: Desempate) -> some View {
        HStack(spacing: 10) {
            ForEach(d.ids, id: \.self) { id in
                Cara(sala: sala, jugador: sala.jugador(id), lado: d.ids.count > 3 || CHICA || sala.phase == .tieResult ? 54 : 78)
                    .opacity(sala.phase == .tieAsk && sala.jugador(id)?.done == true || d.winner != nil && d.winner != id ? 0.4 : 1)
                    .scaleEffect(d.winner == id ? 1.15 : 1)
            }
        }
        .padding(.vertical, 6)
    }

    @ViewBuilder private var empate: some View {
        if let d = sala.tie {
            duelo(d)
            Text("¡Empate en el primer lugar!").font(.rotulo(40)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
            Text("\(d.ids.contains(sala.me ?? "") ? "¡Estás en el desempate! " : "")Gana la primera respuesta correcta, con un solo intento por pregunta.").font(.redonda(.title3, .semibold)).multilineTextAlignment(.center)
        }
    }

    @ViewBuilder private var desempate: some View {
        if let d = sala.tie, let q = d.question {
            let dentro = d.ids.contains(sala.me ?? ""), fin = sala.phase == .tieResult
            // Arriba del todo: si no cabe algo, que no sea quién ganó.
            if fin {
                Text(d.winner != nil ? "¡\(sala.nombre(d.winner)) gana!" : d.round < d.total ? "Nadie acertó. ¡Va otra!" : "Nadie acertó: decide lo hecho en la partida")
                    .font(.rotulo(CHICA ? 26 : 32)).lineLimit(2).minimumScaleFactor(0.6).multilineTextAlignment(.center)
            }
            duelo(d)
            PreguntaView(q: q, etiqueta: "Desempate · Pregunta \(d.round) de \(d.total)", elegida: d.mine, tocar: !fin && dentro && d.mine == nil ? { juego.hacer("tieAnswer", $0) } : nil)
            if !fin {
                if dentro && d.mine != nil { Text("Esa no era…").font(.redonda(.title3, .heavy)) }
                if !dentro { Text("Juegan solo quienes empataron.").font(.redonda(.headline, .bold)) }
            }
        }
    }
}

struct PreguntaView: View {
    let q: Pregunta
    let etiqueta: String
    var elegida: Int?
    var fallada: Int?
    var tocar: ((Int) -> Void)?

    var body: some View {
        VStack(spacing: tocar == nil ? (CHICA ? 6 : 8) : (CHICA ? 8 : 11)) {
            Text(etiqueta).font(.redonda(.footnote, .heavy)).foregroundStyle(Color.anil).multilineTextAlignment(.center)
            Text(q.text).font(.redonda(.title3, .heavy)).multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.bottom, 4)
            ForEach(q.options.indices, id: \.self) { i in opcion(i) }
        }
        .tarjeta(CHICA ? 11 : 14)
    }

    private func opcion(_ i: Int) -> some View {
        let bien = q.correct == i
        let mal = fallada == i || (q.correct != nil && elegida == i && !bien)
        let mia = elegida == i && q.correct == nil
        let color: Color = bien ? .palma : mal ? .guayaba : mia ? .mango : Color(hex: 0xEDECFB)
        return Button { tocar?(i) } label: {
            HStack(spacing: 12) {
                ZStack {
                    RoundedRectangle(cornerRadius: 10, style: .continuous).fill(bien || mal || mia ? Color.tinta : .anil)
                    if bien { Image(systemName: "checkmark").font(.subheadline.weight(.heavy)) } else if mal { Image(systemName: "xmark").font(.subheadline.weight(.heavy)) }
                    else { Text(["A", "B", "C", "D"][i]).font(.redonda(.headline, .heavy)) }
                }
                .foregroundStyle(.white).frame(width: 34, height: 34)
                Text(q.options[i]).font(.redonda(.body, .bold)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(tocar == nil ? (CHICA ? 3 : 6) : (CHICA ? 6 : 9)).frame(maxWidth: .infinity, minHeight: tocar == nil ? (CHICA ? 40 : 44) : (CHICA ? 46 : 52))
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(color))
            .contentShape(Rectangle())
        }
        .buttonStyle(Hundir())
        .disabled(tocar == nil || fallada == i)
        .opacity(q.correct != nil && !bien && !mal ? 0.55 : 1)
        .accessibilityLabel("\(["A", "B", "C", "D"][i]): \(q.options[i])\(bien ? ", correcta" : mal ? ", incorrecta" : "")")
        .accessibilityAddTraits(mia ? .isSelected : [])
    }

    private struct Hundir: ButtonStyle {
        func makeBody(configuration c: Configuration) -> some View { c.label.scaleEffect(c.isPressed ? 0.96 : 1).animation(.easeOut(duration: 0.1), value: c.isPressed) }
    }
}

/// Los botones que hay que encontrar rápido van fijos abajo, al alcance del pulgar.
struct AccionesView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego

    var body: some View {
        if sala.phase == .bet, !sala.mio {
            VStack(spacing: 6) {
                HStack(spacing: 12) {
                    lado(true, "La sabe", "hand.thumbsup.fill", .palma)
                    lado(false, "No la sabe", "hand.thumbsdown.fill", .guayaba)
                }
                if sala.turn?.myBet != nil {
                    let faltan = sala.players.filter { $0.connected && !$0.done && $0.id != sala.turn?.targetId }.count
                    Text(faltan == 0 ? "Apuestas cerradas" : faltan == 1 ? "Falta 1 apuesta" : "Faltan \(faltan) apuestas").font(.redonda(.subheadline, .bold))
                }
            }
            .padding(.horizontal, 16).padding(.bottom, 8)
        } else if sala.phase == .steal, !sala.mio {
            BotonRobar(premio: (NIVELES[sala.turn?.difficulty ?? 1]?.puntos ?? 100) / 2) { juego.hacer("buzz") }.padding(.horizontal, 16).padding(.bottom, 8)
        } else if !sala.meToca || sala.enTablero {
            BarraReacciones(sobre: sala.sobre).transition(.opacity)
        }
    }

    private func lado(_ v: Bool, _ texto: String, _ icono: String, _ color: Color) -> some View {
        let mia = sala.turn?.myBet
        return Button { juego.hacer("bet", v) } label: { Label(texto, systemImage: icono).lineLimit(1).minimumScaleFactor(0.7) }
            .buttonStyle(Boton(color: color))
            .opacity(mia == nil || mia == v ? 1 : 0.45)
            .overlay(alignment: .topTrailing) {
                if mia == v { Image(systemName: "checkmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(.white, Color.tinta).font(.title2).offset(x: 5, y: -7).transition(.scale) }
            }
            .accessibilityAddTraits(mia == v ? .isSelected : [])
    }
}

private struct BotonRobar: View {
    let premio: Int
    let tocar: () -> Void
    @State private var late = false
    @Environment(\.accessibilityReduceMotion) private var calma
    var body: some View {
        Button(action: tocar) {
            VStack(spacing: 0) {
                Text("¡Robar!").font(.rotulo(40))
                Text("+\(premio) si aciertas, −50 si no").font(.redonda(.subheadline, .bold))
            }
            .padding(.vertical, 6)
        }
        .buttonStyle(Boton(color: .mango))
        .scaleEffect(late ? 1.03 : 0.98)
        .onAppear { if !calma { withAnimation(.easeInOut(duration: 0.38).repeatForever()) { late = true } } }
    }
}

struct Personas: View {
    let sala: Sala
    var sinMi = false
    var lado: CGFloat = 62
    let tocar: (String) -> Void
    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: lado + 8), spacing: 8)], spacing: 10) {
            ForEach(sala.players.filter { !sinMi || $0.id != sala.me }) { j in
                Button { tocar(j.id) } label: {
                    VStack(spacing: 4) { Cara(sala: sala, jugador: j, lado: lado); Text(j.name).font(.redonda(.caption, .bold)).lineLimit(1) }.contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityLabel(j.name)
            }
        }
    }
}

/// Lo que va en el centro del tablero.
struct CentroView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    private var objetivo: String { sala.nombre(sala.turn?.targetId) }

    var body: some View {
        VStack(spacing: 14) {
            if let m = sala.move {
                switch sala.phase {
                case .roll:
                    Text(sala.mio ? "Tira los dados" : "Tira \(objetivo)").font(.rotulo(29)).multilineTextAlignment(.center).minimumScaleFactor(0.6)
                    Text(m.count > 0 ? "¡Dobles! Otra vez" : sala.turn?.targetRight == true ? "Acertó: 2 dados" : "Falló: 1 dado").font(.redonda(.headline, .bold))
                    if sala.mio { Button { juego.hacer("roll") } label: { Label("¡Tirar!", systemImage: "dice.fill") }.buttonStyle(Boton()) }
                    else { DadosView(valores: sala.turn?.targetRight == true ? [6, 6] : [6], rodando: false) }
                case .rolling: DadosView(valores: m.dice, rodando: true)
                case .moving:
                    DadosView(valores: m.dice, rodando: false)
                    Text("\(objetivo) avanza \(m.dice.reduce(0, +))").font(.redonda(.title3, .heavy)).multilineTextAlignment(.center)
                case .landed:
                    Losa(casilla: m.icon).frame(width: 92)
                    Text(m.text.replacingOccurrences(of: "Le trajeron carbón", with: "Mala suerte")).font(.redonda(.title3, .heavy)).multilineTextAlignment(.center).minimumScaleFactor(0.7)
                case .pick:
                    Text(sala.mio ? (m.pick == "robo" ? "¿A quién le robas 50?" : "¿Con quién cambias?") : "\(objetivo) está escogiendo…").font(.redonda(.title3, .heavy)).multilineTextAlignment(.center)
                    if sala.mio { Personas(sala: sala, sinMi: true, lado: sala.players.count > 7 ? 38 : 48) { juego.hacer("pick", id: $0) } }
                default: EmptyView()
                }
            }
        }
        .foregroundStyle(.white).padding(6).frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
