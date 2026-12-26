import SwiftUI

struct PartidaView: View {
    let sala: Sala
    @State private var menu = false

    private var acierto: Bool { sala.phase == .reveal && (sala.turn?.targetRight == true || sala.turn?.robada == true) || sala.phase == .tieResult && sala.tie?.winner != nil }

    var body: some View {
        ZStack {
            Fondo(color: sala.tono)
            VStack(spacing: 6) {
                barra
                Clasificacion(sala: sala)
                Reloj(sala: sala).padding(.horizontal, 18).frame(height: 28).opacity(sala.conReloj ? 1 : 0)
                if sala.enTablero {
                    Spacer(minLength: 0)
                    TableroView(sala: sala) { CentroView(sala: sala).id(sala.clave).transition(.scale(scale: 0.85).combined(with: .opacity)) }.padding(.horizontal, 8)
                    Spacer(minLength: 0)
                } else if sala.reflejando {
                    // Fuera de todo lo que se desliza: ahí el toque llega con retraso.
                    ReflejosView(sala: sala).padding(.horizontal, 16).id("reflejos-\(sala.mini?.round ?? 0)").transition(.opacity)
                } else {
                    ViewThatFits(in: .vertical) {
                        FaseView(sala: sala).padding(.horizontal, 16).frame(maxHeight: .infinity)
                        ScrollView { FaseView(sala: sala).padding(.horizontal, 16).padding(.bottom, 12) }
                    }
                    .id(sala.clave)
                    .transition(.asymmetric(insertion: .scale(scale: 0.92).combined(with: .opacity), removal: .opacity))
                }
                AccionesView(sala: sala)
            }
            if acierto { Papelillos().id(sala.clave) }
            Banda(sala: sala)
        }
        .foregroundStyle(sala.sobre)
        .sheet(isPresented: $menu) { MenuView() }
        .sensoryFeedback(trigger: sala.clave) { _, _ in
            switch sala.phase {
            case .difficulty, .answer: sala.mio ? .warning : nil
            case .reveal: acierto ? .success : .error
            case .landed: .impact(weight: .heavy)
            case .steal: .impact(weight: .medium)
            case .card: .impact(weight: .heavy)
            case .miniResult: sala.mini?.kind == .bomba ? (sala.mini?.holder == sala.me ? .error : .impact(weight: .heavy)) : nil
            default: nil
            }
        }
        .sensoryFeedback(trigger: sala.mini?.holder) { _, h in sala.conBomba && h == sala.me ? .warning : nil }
    }

    private var barra: some View {
        let faltan = max(0, Int((sala.gameLeft / 60_000).rounded(.up)))
        let texto = sala.tie != nil ? "Desempate" : sala.final != nil ? "Gran final" : faltan > 0 ? "Quedan \(faltan) min" : "Últimos turnos"
        return HStack {
            Text(sala.code).font(.redonda(.subheadline, .heavy)).padding(.horizontal, 12).frame(height: 32).background(Capsule().fill(sala.sobre.opacity(0.14))).accessibilityLabel("Sala \(sala.code)")
            if let bote = sala.pot, bote > 0, sala.final == nil {
                Text("Bote \(bote)").font(.redonda(.subheadline, .heavy)).monospacedDigit().contentTransition(.numericText(value: Double(bote))).foregroundStyle(Color.tinta)
                    .padding(.horizontal, 12).frame(height: 32).background(Capsule().fill(sala.tono == .mango ? .white : Color.mango)).transition(.scale)
            }
            Spacer()
            Text(texto).font(.redonda(.subheadline, .bold)).lineLimit(1).minimumScaleFactor(0.8)
            Spacer()
            Button { menu = true } label: { Image(systemName: "line.3.horizontal").font(.headline.weight(.heavy)).frame(width: 44, height: 44).contentShape(Rectangle()) }.accessibilityLabel("Menú")
        }
        .padding(.leading, 16).padding(.trailing, 8).frame(height: 44)
    }
}

private struct MenuView: View {
    @Environment(Juego.self) private var juego
    @Environment(\.dismiss) private var cerrar
    @State private var sonido = Sonido.uno.activo
    @State private var pregunta: Duda?
    enum Duda: Identifiable { case laFinal, salir, sacar(Jugador)
        var id: String { texto }
        var texto: String { switch self { case .laFinal: "¿Ir ya a la gran final?"; case .salir: "¿Salir de la partida?"; case .sacar(let j): "¿Sacar a \(j.name)?" } } }
    private static let anulables: Set<Fase> = [.bet, .answer, .steal, .stealAnswer, .reveal, .finalAsk, .finalResult, .tieAsk, .tieResult]

    var body: some View {
        NavigationStack {
            List {
                Toggle(isOn: $sonido) { Label("Sonido", systemImage: "speaker.wave.2.fill") }.onChange(of: sonido) { _, s in Sonido.uno.activo = s }
                NavigationLink { ReglasLista().navigationTitle("Cómo se juega").navigationBarTitleDisplayMode(.inline) } label: { Label("Cómo se juega", systemImage: "questionmark.circle.fill") }
                if let s = juego.sala, s.mando {
                    Section("Creaste esta sala") {
                        boton(s.paused != nil ? "Seguir" : "Pausar", s.paused != nil ? "play.fill" : "pause.fill") { juego.hacer("pause") }
                        boton("Anular la pregunta y sacar otra", "nosign") { juego.hacer("annul") }.disabled(!Self.anulables.contains(s.phase) || s.paused != nil)
                        boton("Saltar esta espera", "forward.fill") { juego.hacer("skip") }.disabled(s.paused != nil)
                        Button { pregunta = .laFinal } label: { Label("Ir a la gran final", systemImage: "flag.checkered") }.disabled(s.final != nil)
                        Menu { ForEach(s.players.filter { $0.id != s.me }) { j in Button(j.name) { pregunta = .sacar(j) } } } label: { Label("Sacar a alguien", systemImage: "person.fill.xmark") }
                    }
                }
                Button(role: .destructive) { pregunta = .salir } label: { Label("Salir de la partida", systemImage: "rectangle.portrait.and.arrow.right") }
            }
            .font(.redonda(.body, .semibold))
            .navigationTitle("Sala \(juego.sala?.code ?? "")").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Listo") { cerrar() } } }
        }
        .tint(.anil).preferredColorScheme(.light).presentationDetents(juego.sala?.mando == true ? [.large] : [.medium, .large])
        .alert(pregunta?.texto ?? "", isPresented: .init(get: { pregunta != nil }, set: { if !$0 { pregunta = nil } }), presenting: pregunta) { d in
            Button("Cancelar", role: .cancel) {}
            switch d {
            case .laFinal: Button("Ir a la final") { juego.hacer("finish"); cerrar() }
            case .salir: Button("Salir", role: .destructive) { cerrar(); juego.salir() }
            case .sacar(let j): Button("Sacar", role: .destructive) { juego.hacer("kick", id: j.id); cerrar() }
            }
        }
    }
    private func boton(_ t: String, _ icono: String, _ hacer: @escaping () -> Void) -> some View { Button { hacer(); cerrar() } label: { Label(t, systemImage: icono) } }
}

struct ReglasView: View {
    @Environment(\.dismiss) private var cerrar
    var body: some View {
        NavigationStack {
            ReglasLista().navigationTitle("Cómo se juega").navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Listo") { cerrar() } } }
        }
        .tint(.anil).preferredColorScheme(.light)
    }
}

struct ReglasLista: View {
    private let pasos: [(String, String)] = [
        ("La ruleta elige", "A quien le toca escoge la dificultad: 100, 200 o 300 puntos."),
        ("Todos apuestan", "Los demás ven la pregunta y apuestan si la sabe o no. Acertar da 20. ¡No la digas en voz alta!"),
        ("Responde", "Le sale la pregunta y tiene 20 segundos."),
        ("Se puede robar", "Si falla, la roba quien pulse primero: gana la mitad o pierde 50."),
        ("Se tiran los dados", "2 si acertó y 1 si falló. Con dobles se repite, y al tercer doble se vuelve a la salida."),
        ("¡Ñam!", "Si caes encima de alguien, te lo comes: le quitas 50 y vuelve a la salida."),
        ("De repente…", "Si hace rato que no juegan todos, salta un minijuego sin avisar: reflejos, la bomba, ojo vivo…"),
        ("La gran final", "Todos apuestan sus puntos en una última pregunta. Los tres primeros en acertar suman 15, 10 y 5 extra."),
        ("Si hay empate", "Muerte súbita por el primer lugar: gana la primera respuesta correcta."),
    ]
    private let casillas: [(Casilla, String)] = [
        (.salida, "Salida: al dar la vuelta ganas 200 y te llevas el bote"), (.estrella, "Seguro: aquí nadie te come"), (.regalo, "Regalo: 50, 100 o 150 puntos"),
        (.carbon, "Pierdes 50, que van al bote"), (.escudo, "Escudo: te protege una vez"), (.robo, "Le robas 50 a quien quieras"),
        (.doble, "Tu próxima pregunta vale el doble"), (.cambio, "Cambias de puesto con alguien"), (.fiesta, "Minijuego: juegan todos"),
        (.sorpresa, "Sorpresa: una carta que puede cambiarlo todo"), (.cohete, "Cohete: avanzas 4 casillas más"),
        (.duelo, "Duelo: retas a alguien por 100 puntos"), (.carcel, "Cárcel: si fallas tu próxima pregunta, no tiras"),
    ]
    var body: some View {
        List {
            Section("El turno") {
                ForEach(Array(pasos.enumerated()), id: \.offset) { i, p in
                    HStack(alignment: .firstTextBaseline, spacing: 14) {
                        Text("\(i + 1)").font(.rotulo(24)).foregroundStyle(Color.anil).frame(width: 26)
                        VStack(alignment: .leading, spacing: 2) { Text(p.0).font(.redonda(.headline, .bold)); Text(p.1).font(.redonda(.subheadline)) }
                    }
                }
            }
            Section("Las losas del tablero") {
                ForEach(casillas, id: \.1) { c in HStack(spacing: 14) { Losa(casilla: c.0).frame(width: 44, height: 44); Text(c.1).font(.redonda(.body, .semibold)) } }
            }
            Section { Text("Se puede bajar de cero, así que piensa bien cuándo robar.").font(.redonda(.subheadline)) }
        }
    }
}
