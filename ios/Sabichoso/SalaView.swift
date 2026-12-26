import CoreImage.CIFilterBuiltins
import SwiftUI

struct SalaView: View {
    let sala: Sala
    @Environment(Juego.self) private var juego
    @State private var minutos = 30
    @State private var paquete: Paquete?
    @State private var verQR = false
    @State private var reglas = false
    @State private var saliendo = false
    @State private var sacar: Jugador?

    private var elegido: Paquete { paquete ?? sala.pack ?? .cuba }
    private var solo: Bool { sala.players.filter(\.connected).count < 2 }

    var body: some View {
        ZStack {
            Fondo(color: .anil)
            ScrollView {
                VStack(spacing: 22) {
                    HStack {
                        Button { saliendo = true } label: { Image(systemName: "xmark").font(.headline.weight(.heavy)).frame(width: 44, height: 44).background(Circle().fill(.white.opacity(0.16))) }
                            .accessibilityLabel("Salir de la sala")
                        Spacer()
                        Button { reglas = true } label: { Text("Cómo se juega").font(.redonda(.subheadline, .bold)).padding(.horizontal, 16).frame(height: 44).background(Capsule().fill(.white.opacity(0.16))) }
                    }
                    VStack(spacing: 14) {
                        Text("Código de la sala").font(.redonda(.headline, .bold))
                        HStack(spacing: 10) {
                            ForEach(Array(sala.code.enumerated()), id: \.offset) { _, l in
                                Text(String(l)).font(.rotulo(46)).foregroundStyle(Color.tinta).frame(maxWidth: 78).frame(height: 78)
                                    .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.mango))
                            }
                        }
                        .accessibilityElement(children: .ignore).accessibilityLabel("Código: \(sala.code.map(String.init).joined(separator: " "))")
                        HStack(spacing: 10) {
                            ShareLink(item: juego.invitacion(sala), message: Text("Entra a mi sala de Sabichoso. El código es \(sala.code).")) { Label("Invitar", systemImage: "paperplane.fill") }
                                .buttonStyle(Boton(color: .palma))
                            Button { verQR = true } label: { Image(systemName: "qrcode").font(.title2.weight(.bold)) }
                                .buttonStyle(Boton(color: .white, ancho: false)).accessibilityLabel("Mostrar el código QR")
                        }
                        Text("Quien no tenga la app entra desde el navegador con ese enlace.").font(.redonda(.footnote, .medium)).opacity(0.85).multilineTextAlignment(.center)
                    }
                    VStack(alignment: .leading, spacing: 14) {
                        Text(sala.players.count == 1 ? "Falta gente" : "Ya son \(sala.players.count)").font(.redonda(.title2, .heavy))
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 74), spacing: 6)], spacing: 16) {
                            ForEach(sala.players) { j in persona(j) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if sala.mando { arrancar } else {
                        Text("\(sala.nombre(sala.hostId)) empieza la partida cuando estén todos.").font(.redonda(.headline, .semibold)).multilineTextAlignment(.center).padding(.vertical, 12)
                    }
                }
                .foregroundStyle(.white)
                .padding(18)
            }
            .scrollBounceBehavior(.basedOnSize)
            .safeAreaInset(edge: .bottom) {
                if sala.mando {
                    Button(!sala.canStart ? "Hacen falta 2 personas" : solo ? "Probar con robots" : "¡Empezar!") { juego.empezar(minutos, elegido) }
                        .buttonStyle(Boton(color: .guayaba)).disabled(!sala.canStart)
                        .padding(.horizontal, 18).padding(.top, 14).padding(.bottom, 6)
                        .background(LinearGradient(colors: [Color.anil.opacity(0), .anil, .anil], startPoint: .top, endPoint: .bottom).ignoresSafeArea())
                }
            }
        }
        .sheet(isPresented: $verQR) { CodigoQR(enlace: juego.invitacion(sala), code: sala.code) }
        .sheet(isPresented: $reglas) { ReglasView() }
        .confirmationDialog("¿Salir de la sala?", isPresented: $saliendo, titleVisibility: .visible) { Button("Salir", role: .destructive) { juego.salir() } }
        .confirmationDialog("¿Sacar a \(sacar?.name ?? "")?", isPresented: .init(get: { sacar != nil }, set: { if !$0 { sacar = nil } }), titleVisibility: .visible, presenting: sacar) { j in
            Button("Sacar", role: .destructive) { juego.hacer("kick", id: j.id) }
        }
        .sensoryFeedback(.success, trigger: sala.players.count) { a, b in b > a }
    }

    private func persona(_ j: Jugador) -> some View {
        VStack(spacing: 6) {
            Cara(sala: sala, jugador: j, lado: 64)
                .overlay(alignment: .topTrailing) {
                    if j.id == sala.hostId { Image(systemName: "crown.fill").font(.footnote).foregroundStyle(Color.tinta).padding(6).background(Circle().fill(Color.mango)).offset(x: 6, y: -4).accessibilityLabel("Creó la sala") }
                    else if sala.mando {
                        Button { sacar = j } label: { Image(systemName: "xmark").font(.caption2.weight(.heavy)).foregroundStyle(Color.tinta).frame(width: 26, height: 26).background(Circle().fill(.white)).padding(9).contentShape(Rectangle()) }
                            .offset(x: 14, y: -13).accessibilityLabel("Sacar a \(j.name)")
                    }
                }
            Text(j.name).font(.redonda(.subheadline, .bold)).lineLimit(1)
        }
        .transition(.scale(scale: 0.4).combined(with: .opacity))
    }

    private var arrancar: some View {
        VStack(spacing: 14) {
            Text("¿De qué son las preguntas?").font(.redonda(.headline, .bold))
            HStack(spacing: 8) {
                ForEach(Paquete.allCases, id: \.self) { p in
                    Button { paquete = p } label: {
                        Text(p.nombre).font(.redonda(.title3, .heavy)).lineLimit(1).minimumScaleFactor(0.7)
                            .frame(maxWidth: .infinity, minHeight: 52)
                            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(elegido == p ? Color.mango : Color.anil.opacity(0.08)))
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(elegido == p ? .isSelected : [])
                }
            }
            Text(elegido.detalle).font(.redonda(.subheadline, .semibold)).multilineTextAlignment(.center).opacity(0.8)
            Text("¿Cuánto dura la partida?").font(.redonda(.headline, .bold))
            HStack(spacing: 8) {
                ForEach([15, 30, 45, 60], id: \.self) { m in
                    Button { minutos = m } label: {
                        VStack(spacing: 0) { Text("\(m)").font(.redonda(.title2, .heavy)); Text("min").font(.redonda(.caption, .bold)) }
                            .frame(maxWidth: .infinity, minHeight: 62)
                            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(minutos == m ? Color.mango : Color.anil.opacity(0.08)))
                    }
                    .buttonStyle(.plain).accessibilityLabel("\(m) minutos").accessibilityAddTraits(minutos == m ? .isSelected : [])
                }
            }
        }
        .tarjeta()
        .sensoryFeedback(.selection, trigger: minutos)
        .sensoryFeedback(.selection, trigger: elegido)
    }
}

private struct CodigoQR: View {
    let enlace: URL, code: String
    var body: some View {
        VStack(spacing: 18) {
            Text("Que apunten con la cámara").font(.redonda(.title2, .heavy))
            if let i = imagen { Image(uiImage: i).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 280).accessibilityLabel("Código QR de la sala") }
            Text(code).font(.rotulo(44))
        }
        .foregroundStyle(Color.tinta).padding(28).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.mango.ignoresSafeArea())
        .presentationDetents([.medium, .large]).presentationDragIndicator(.visible)
    }
    private var imagen: UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(enlace.absoluteString.utf8)
        guard let o = f.outputImage?.applyingFilter("CIFalseColor", parameters: ["inputColor0": CIColor(red: 0.106, green: 0.082, blue: 0.251), "inputColor1": CIColor(red: 1, green: 0.769, blue: 0.18)]),
              let c = CIContext().createCGImage(o, from: o.extent) else { return nil }
        return UIImage(cgImage: c)
    }
}
