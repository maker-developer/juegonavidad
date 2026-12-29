import SwiftUI

@main
struct SabichosoApp: App {
    @State private var juego = Juego()
    @Environment(\.scenePhase) private var escena

    var body: some Scene {
        WindowGroup {
            Raiz()
                .environment(juego)
                .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                .onOpenURL { juego.abrir($0) }
        }
        .onChange(of: escena) { _, ahora in if ahora == .active { juego.despertar() } }
    }
}

struct Raiz: View {
    @Environment(Juego.self) private var juego

    var body: some View {
        @Bindable var juego = juego
        ZStack {
            if let s = juego.sala {
                switch s.phase {
                case .lobby: SalaView(sala: s).transition(.opacity)
                case .podium: PodioView(sala: s).transition(.opacity)
                default: PartidaView(sala: s).transition(.opacity)
                }
            } else if juego.volviendo {
                Volviendo()
            } else {
                InicioView().transition(.opacity)
            }
        }
        .overlay(alignment: .top) { Estado() }
        .overlay { Flotantes() }
        .preferredColorScheme(juego.sala?.oscura == true ? .dark : .light)
        .alert(juego.aviso ?? "", isPresented: .init(get: { juego.aviso != nil }, set: { if !$0 { juego.aviso = nil } })) { Button("Entendido") {} }
        // La pantalla no se apaga mientras se juega.
        .onChange(of: juego.sala != nil, initial: true) { _, jugando in UIApplication.shared.isIdleTimerDisabled = jugando }
        #if DEBUG
        .task { await Autopiloto.arrancar(juego) }
        #endif
    }
}

private struct Volviendo: View {
    @Environment(Juego.self) private var juego
    var body: some View {
        ZStack {
            Fondo(color: .mango)
            VStack(spacing: 18) {
                Ave(gesto: .normal).frame(width: 170)
                Text("Volviendo a tu partida…").font(.redonda(.title3, .bold)).foregroundStyle(Color.tinta)
                Button("Salir de esa sala") { juego.salir() }.font(.redonda(.body, .semibold)).foregroundStyle(Color.tinta).padding()
            }
        }
    }
}

/// Avisa si se cayó la conexión o la partida está en pausa.
private struct Estado: View {
    @Environment(Juego.self) private var juego
    var body: some View {
        if let s = juego.sala {
            let texto = !juego.conectado ? "Conectando…" : s.paused != nil ? "Partida en pausa" : nil
            if let texto {
                Text(texto).font(.redonda(.subheadline, .bold)).foregroundStyle(.white)
                    .padding(.horizontal, 16).padding(.vertical, 9)
                    .background(Capsule().fill(Color.tinta)).padding(.top, 4)
                    .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
    }
}
