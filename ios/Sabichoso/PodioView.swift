import SwiftUI

struct PodioView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    @State private var visto = 0
    @State private var saliendo = false

    private static let iconos = ["acierto": "brain.head.profile", "robo": "theatermasks.fill", "adivino": "sparkles", "comer": "fork.knife", "comido": "bandage.fill", "fiesta": "party.popper.fill"]

    var body: some View {
        let o = sala.orden
        ZStack {
            Fondo(color: .mango)
            if visto >= 3 { Papelillos(lluvia: true) }
            ScrollView {
                VStack(spacing: 20) {
                    Text(visto >= 3 ? "¡Ganó \(o.first?.name ?? "")!" : "Y quien ganó es…").font(.rotulo(44)).multilineTextAlignment(.center).minimumScaleFactor(0.5).lineLimit(2).padding(.top, 24)
                        .contentTransition(.opacity)
                    HStack(alignment: .bottom, spacing: 8) {
                        if o.count > 1 { escalon(o[1], 2, 118, .white) }
                        if let j = o.first { escalon(j, 3, 164, .guayaba) }
                        if o.count > 2 { escalon(o[2], 1, 100, .naranja) }
                    }
                    .frame(height: 330, alignment: .bottom)
                    if o.count > 3 {
                        VStack(spacing: 8) { ForEach(o.dropFirst(3)) { j in resto(j) } }.opacity(visto >= 3 ? 1 : 0)
                    }
                    if let p = sala.awards, !p.isEmpty { premios(p).opacity(visto >= 3 ? 1 : 0) }
                    if sala.mando { Button("Jugar otra vez") { juego.hacer("again") }.buttonStyle(Boton(color: .anil, texto: .white)) }
                    Button("Salir de la sala") { saliendo = true }.font(.redonda(.body, .bold)).frame(minHeight: 48)
                }
                .foregroundStyle(Color.tinta).padding(.horizontal, 18).padding(.bottom, 24)
            }
        }
        .safeAreaInset(edge: .bottom) { BarraReacciones(sobre: .tinta, solida: true) }
        .confirmationDialog("¿Salir de la sala? Se pierde de vista este podio.", isPresented: $saliendo, titleVisibility: .visible) { Button("Salir", role: .destructive) { juego.salir() } }
        .sensoryFeedback(trigger: visto) { _, n in n >= 3 ? .success : .impact(weight: .heavy) }
        // Con suspenso: tercer lugar, segundo y, al final, quien gana.
        .task {
            for n in 1...3 {
                try? await Task.sleep(for: .seconds(n == 3 ? 1.5 : 1))
                withAnimation(.spring(duration: 0.6, bounce: 0.35)) { visto = n }
            }
        }
    }

    private func escalon(_ j: Jugador, _ turno: Int, _ alto: CGFloat, _ color: Color) -> some View {
        let sale = visto >= turno
        return VStack(spacing: 6) {
            Cara(sala: sala, jugador: j, lado: turno == 3 ? 92 : 68)
                .overlay(alignment: .top) { if turno == 3 { Image(systemName: "crown.fill").font(.system(size: 34)).foregroundStyle(Color.tinta).offset(y: -30) } }
            Text(j.name).font(.redonda(.headline, .heavy)).lineLimit(1).minimumScaleFactor(0.7)
            VStack(spacing: 0) {
                Text("\(j.place)").font(.rotulo(turno == 3 ? 56 : 40))
                Text(j.score.puntos).font(.redonda(.title3, .heavy)).monospacedDigit()
                if let e = j.edge { Text(e).font(.redonda(.caption2, .bold)).multilineTextAlignment(.center).padding(.horizontal, 4) }
            }
            .frame(maxWidth: .infinity).frame(height: alto)
            .background(UnevenRoundedRectangle(topLeadingRadius: 20, topTrailingRadius: 20).fill(color))
        }
        .frame(maxWidth: .infinity)
        .offset(y: sale ? 0 : 340).opacity(sale ? 1 : 0)
        .accessibilityElement(children: .ignore).accessibilityLabel("Puesto \(j.place): \(j.name), \(j.score) puntos").accessibilityHidden(!sale)
    }

    private func resto(_ j: Jugador) -> some View {
        HStack(spacing: 12) {
            Text("\(j.place)").font(.rotulo(24)).frame(width: 30)
            Cara(sala: sala, jugador: j, lado: 42)
            VStack(alignment: .leading, spacing: 0) {
                Text(j.name).font(.redonda(.headline, .bold))
                if let e = j.edge { Text(e).font(.redonda(.caption, .semibold)) }
            }
            Spacer()
            Text(j.score.puntos).font(.redonda(.title3, .heavy)).monospacedDigit()
        }
        .padding(.horizontal, 14).padding(.vertical, 8).background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(.white))
    }

    private func premios(_ p: [Premio]) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Premios de la partida").font(.redonda(.title3, .heavy))
            ForEach(p, id: \.title) { a in
                HStack(spacing: 12) {
                    Image(systemName: Self.iconos[a.icon] ?? "star.fill").font(.title3.weight(.bold)).foregroundStyle(.white).frame(width: 46, height: 46).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.anil))
                    VStack(alignment: .leading, spacing: 0) { Text("\(a.title): \(sala.nombre(a.id))").font(.redonda(.headline, .bold)); Text(a.detail).font(.redonda(.subheadline)) }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).tarjeta()
    }
}
