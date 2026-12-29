import SwiftUI

struct Cara: View {
    let sala: Sala
    let jugador: Jugador?
    var lado: CGFloat = 44
    @Environment(Juego.self) private var juego

    var body: some View {
        let ruta = jugador.flatMap { Juego.enlaceFoto(sala, $0) }
        ZStack {
            Circle().fill(jugador.map { Color(css: $0.color) } ?? .gray)
            if let ruta, let foto = juego.fotos[ruta] {
                Image(uiImage: foto).resizable().scaledToFill()
            } else {
                Text(jugador?.name.prefix(1).uppercased() ?? "?").font(.system(size: lado * 0.46, weight: .heavy, design: .rounded)).foregroundStyle(.white)
            }
        }
        .frame(width: lado, height: lado)
        .clipShape(Circle())
        .overlay(Circle().strokeBorder(.white, lineWidth: max(1.5, lado * 0.06)))
        .grayscale(jugador?.connected == false ? 1 : 0)
        .opacity(jugador?.connected == false ? 0.55 : 1)
        .task(id: ruta) { if let ruta { await juego.cargar(ruta) } }
        .accessibilityHidden(true)
    }
}

/// El tiempo que queda: una barra que se vacía y los segundos.
struct Reloj: View {
    let sala: Sala
    @Environment(Juego.self) private var juego

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 20, paused: sala.paused != nil)) { t in
            let ms = juego.restante(sala, t.date)
            let k = sala.total > 0 ? min(1, ms / sala.total) : 0
            let s = Int((ms / 1000).rounded(.up))
            HStack(spacing: 12) {
                Capsule().fill(sala.sobre.opacity(0.22))
                    .overlay(alignment: .leading) {
                        GeometryReader { g in
                            Capsule().fill(s <= 5 && sala.oscura ? Color.guayaba : sala.sobre).frame(width: max(12, g.size.width * k))
                        }
                    }
                    .frame(height: 12)
                Text("\(s)").font(.redonda(.title2, .heavy)).monospacedDigit().frame(minWidth: 34, alignment: .trailing)
            }
            .foregroundStyle(sala.sobre)
            .sensoryFeedback(trigger: s) { _, n in sala.meToca && n > 0 && n <= 5 ? .impact(weight: .light) : nil }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Quedan \(s) segundos")
        }
    }
}

/// Ranking en una tira: se reordena solo cuando cambian los puntos.
struct Clasificacion: View {
    let sala: Sala

    var body: some View {
        ScrollViewReader { lector in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: 6) {
                    ForEach(sala.orden) { j in puesto(j).id(j.id) }
                }
                .padding(.horizontal, 14).padding(.top, 8)
                .frame(minWidth: UIScreen.main.bounds.width)
                .animation(.spring(duration: 0.6, bounce: 0.25), value: sala.orden.map(\.id))
            }
            .onChange(of: sala.phase) { _, f in
                guard f == .difficulty || f == .reveal || f == .landed else { return }
                withAnimation { lector.scrollTo(sala.turn?.targetId, anchor: .center) }
            }
        }
        .frame(height: 100)
    }

    private func puesto(_ j: Jugador) -> some View {
        let suma = sala.ganancia(j.id)
        let turno = j.id == sala.turn?.targetId && sala.phase != .spin
        return VStack(spacing: 2) {
            Cara(sala: sala, jugador: j, lado: 46)
                .overlay { if turno { Circle().strokeBorder(sala.tono == .mango ? Color.guayaba : .mango, lineWidth: 4).padding(-4) } }
                .overlay(alignment: .topLeading) {
                    Text("\(j.place)").font(.redonda(.caption2, .heavy)).foregroundStyle(Color.tinta).frame(minWidth: 18, minHeight: 18)
                        .background(Circle().fill(j.place == 1 ? Color.mango : .white)).overlay(Circle().strokeBorder(Color.tinta, lineWidth: 1.5)).offset(x: -5, y: -5)
                }
                .overlay(alignment: .bottomTrailing) { insignia(j).offset(x: 6, y: 3) }
            Text(j.name).font(.redonda(.caption, j.id == sala.me ? .heavy : .semibold)).lineLimit(1).frame(width: 62)
            Text(j.score.puntos).font(.redonda(.subheadline, .heavy)).monospacedDigit().contentTransition(.numericText(value: Double(j.score)))
                .padding(.horizontal, 7)
                .background(Capsule().fill(j.score < 0 ? Color.guayaba : j.id == sala.me ? sala.sobre.opacity(0.22) : .clear))
        }
        .foregroundStyle(sala.sobre)
        .overlay(alignment: .top) {
            if suma != 0 {
                Text(suma.conSigno).font(.redonda(.footnote, .heavy)).foregroundStyle(Color.tinta).padding(.horizontal, 7).padding(.vertical, 2)
                    .background(Capsule().fill(suma > 0 ? Color.palma : .guayaba)).overlay(Capsule().strokeBorder(.white, lineWidth: 1.5))
                    .offset(y: 27).transition(.scale.combined(with: .opacity)).id("\(sala.clave)\(suma)")
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Puesto \(j.place): \(j.name), \(j.score) puntos\(j.connected ? "" : ", sin conexión")")
    }

    @ViewBuilder private func insignia(_ j: Jugador) -> some View {
        if j.done { Image(systemName: "checkmark.circle.fill").symbolRenderingMode(.palette).foregroundStyle(Color.tinta, Color.palma).font(.system(size: 19, weight: .bold)) }
        else if j.jail == true { Image(systemName: "lock.fill").font(.system(size: 12, weight: .bold)).foregroundStyle(.white).padding(4).background(Circle().fill(Color.tinta)) }
        else if j.double { Text("×2").font(.redonda(.caption2, .heavy)).foregroundStyle(Color.tinta).padding(3).background(Circle().fill(Color.naranja)) }
        else if j.shield { Image(systemName: "shield.fill").font(.system(size: 13)).foregroundStyle(.white).padding(4).background(Circle().fill(Color.cielo)) }
    }
}

struct RuletaView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    @Environment(\.accessibilityReduceMotion) private var calma

    var body: some View {
        let ids = sala.turn?.wheel ?? []
        let gajo = 360 / Double(max(1, ids.count))
        let i = Double(ids.firstIndex(of: sala.turn?.targetId ?? "") ?? 0)
        let fin = 360 * 6 - (i + 0.5) * gajo
        TimelineView(.animation(paused: sala.paused != nil)) { t in
            // Va por el reloj del servidor: quien entra tarde la ve por donde toca.
            let k = min(1, max(0, (sala.total - juego.restante(sala, t.date)) / max(1, sala.total * 0.78)))
            Rueda(sala: sala, ids: ids, vivos: sala.turn?.pool ?? []).equatable()
                .rotationEffect(.degrees(calma ? fin : fin * (1 - pow(1 - k, 3.6))))
        }
        .overlay { Ave(gesto: .normal).padding(8).frame(width: 92, height: 92).background(Circle().fill(Color.mango)).clipShape(Circle()).overlay(Circle().strokeBorder(.white, lineWidth: 5)) }
        .overlay(alignment: .top) {
            Triangulo().fill(.white).frame(width: 38, height: 34).shadow(color: .black.opacity(0.3), radius: 3, y: 2).offset(y: -14)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityLabel("La ruleta está girando")
    }
}

private struct Triangulo: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.midX, y: r.maxY))
        p.addLine(to: CGPoint(x: r.minX, y: r.minY))
        p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.minY), control: CGPoint(x: r.midX, y: r.minY - 12))
        p.closeSubpath()
        return p
    }
}

private struct Rueda: View, Equatable {
    let sala: Sala, ids: [String], vivos: [String]
    nonisolated static func == (a: Rueda, b: Rueda) -> Bool { a.ids == b.ids && a.vivos == b.vivos }

    var body: some View {
        GeometryReader { g in
            let l = g.size.width, gajo = 360 / Double(max(1, ids.count))
            let cara = min(l * 0.2, l * 0.33 * sin(.pi / Double(max(3, ids.count))) * 1.75)
            ZStack {
                Canvas { c, t in
                    let m = CGPoint(x: t.width / 2, y: t.height / 2)
                    let colores: [Color] = [.mango, .guayaba, .palma, .cielo]
                    for i in ids.indices {
                        var p = Path()
                        p.move(to: m)
                        p.addArc(center: m, radius: t.width / 2, startAngle: .degrees(Double(i) * gajo - 90), endAngle: .degrees(Double(i + 1) * gajo - 90), clockwise: false)
                        p.closeSubpath()
                        let ultimo = i == ids.count - 1 && ids.count % 4 == 1
                        c.fill(p, with: .color(ultimo ? .naranja : colores[i % 4]))
                        c.stroke(p, with: .color(.white), lineWidth: 3)
                    }
                }
                Circle().strokeBorder(.white, lineWidth: 9)
                ForEach(Array(ids.enumerated()), id: \.element) { i, id in
                    Cara(sala: sala, jugador: sala.jugador(id), lado: cara)
                        .opacity(vivos.contains(id) ? 1 : 0.4)
                        .offset(y: -l * 0.34)
                        .rotationEffect(.degrees((Double(i) + 0.5) * gajo))
                }
            }
        }
    }
}

struct DadosView: View {
    let valores: [Int]
    let rodando: Bool

    var body: some View {
        TimelineView(.periodic(from: .now, by: rodando ? 0.09 : 60)) { t in
            let n = Int(t.date.timeIntervalSinceReferenceDate / 0.09)
            HStack(spacing: 18) {
                ForEach(valores.indices, id: \.self) { i in
                    Dado(valor: rodando ? 1 + abs(n * 7 + i * 5 + (n / 3) * 11) % 6 : valores[i])
                        .rotationEffect(.degrees(rodando ? Double((n * 47 + i * 90) % 360) : i == 0 ? -7 : 8))
                        .offset(y: rodando ? CGFloat((n + i) % 3) * -9 : 0)
                        .animation(.linear(duration: 0.09), value: n)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(rodando ? "Tirando los dados" : "Dados: \(valores.map(String.init).joined(separator: " y "))")
    }
}

struct Dado: View {
    let valor: Int
    private static let puntos: [Int: Set<Int>] = [1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]]
    var body: some View {
        VStack(spacing: 5) {
            ForEach(0..<3, id: \.self) { f in
                HStack(spacing: 5) {
                    ForEach(0..<3, id: \.self) { k in
                        Circle().fill(Self.puntos[valor]?.contains(f * 3 + k) == true ? Color.tinta : .clear).frame(width: 14, height: 14)
                    }
                }
            }
        }
        .padding(11)
        .background(RoundedRectangle(cornerRadius: 17, style: .continuous).fill(.white).shadow(color: .black.opacity(0.35), radius: 0, y: 5))
    }
}
