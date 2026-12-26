import PhotosUI
import SwiftUI

struct InicioView: View {
    @Environment(Juego.self) private var juego
    @State private var codigo = ""
    @State private var uniendose = false
    @State private var ocupado = false
    @State private var error: String?
    @State private var elegida: PhotosPickerItem?
    @State private var reglas = false
    @State private var asoma = false
    @FocusState private var foco: Campo?
    private enum Campo { case nombre, codigo }

    var body: some View {
        @Bindable var juego = juego
        ZStack {
            Fondo(color: .mango)
            ScrollView {
                VStack(spacing: 0) {
                    Text("Sabichoso").font(.rotulo(64)).minimumScaleFactor(0.6).lineLimit(1).padding(.top, 18)
                    Text("Responde, apuesta y róbales la pregunta.").font(.redonda(.headline, .semibold)).multilineTextAlignment(.center)
                    Ave(gesto: error == nil ? .normal : .mal).frame(width: CHICA ? 160 : 216)
                        .offset(y: asoma ? 0 : 160)
                        .animation(.spring(duration: 0.7, bounce: 0.45), value: asoma)
                        .frame(height: CHICA ? 152 : 206, alignment: .top).clipped()
                        .padding(.top, 10)
                    VStack(spacing: 16) {
                        HStack(spacing: 14) {
                            PhotosPicker(selection: $elegida, matching: .images) { retrato }
                                .accessibilityLabel(juego.foto == nil ? "Poner tu foto" : "Cambiar tu foto")
                            VStack(alignment: .leading, spacing: 5) {
                                Text("Tu nombre").font(.redonda(.subheadline, .bold))
                                TextField("", text: $juego.nombre).focused($foco, equals: .nombre)
                                    .font(.redonda(.title3, .bold)).textInputAutocapitalization(.words).autocorrectionDisabled().submitLabel(.done)
                                    .padding(.horizontal, 14).frame(height: 52)
                                    .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(Color.anil.opacity(0.08)))
                                    .onChange(of: juego.nombre) { _, n in if n.count > 14 { juego.nombre = String(n.prefix(14)) } }
                                    .accessibilityLabel("Tu nombre")
                            }
                        }
                        if uniendose { casillas.transition(.scale(scale: 0.9).combined(with: .opacity)) }
                        if let error { Text(error).font(.redonda(.subheadline, .bold)).foregroundStyle(Color(hex: 0xC01F3C)).multilineTextAlignment(.center) }
                        if uniendose {
                            Button(ocupado ? "Entrando…" : "Entrar a jugar") { entrar { await juego.unirse(codigo) } }
                                .buttonStyle(Boton(color: .palma)).disabled(ocupado || codigo.count < 4)
                            Button("Mejor creo una sala") { cambiar(false) }.font(.redonda(.body, .bold)).foregroundStyle(Color.anil).frame(minHeight: 44)
                        } else {
                            Button(ocupado ? "Creando la sala…" : "Crear una sala") { entrar { await juego.crear() } }
                                .buttonStyle(Boton(color: .anil, texto: .white)).disabled(ocupado)
                            Button("Tengo un código") { cambiar(true) }.buttonStyle(Boton(color: Color(hex: 0xE9E8FB), texto: .anil)).disabled(ocupado)
                        }
                    }
                    .tarjeta()
                    if ocupado && !juego.conectado {
                        Text("Despertando el servidor. La primera vez puede tardar un minuto.").font(.redonda(.footnote, .semibold)).multilineTextAlignment(.center).padding(.top, 14)
                    }
                    Button { reglas = true } label: { Label("Cómo se juega", systemImage: "questionmark.circle.fill") }
                        .font(.redonda(.body, .bold)).frame(minHeight: 48).padding(.top, 10)
                }
                .foregroundStyle(Color.tinta)
                .padding(.horizontal, 18).padding(.bottom, 20)
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
        }
        .sheet(isPresented: $reglas) { ReglasView() }
        .onAppear { asoma = true; if let c = juego.codigoDelEnlace { codigo = c; uniendose = true } }
        .onChange(of: juego.codigoDelEnlace) { _, c in if let c { codigo = c; uniendose = true } }
        .onChange(of: elegida) { _, item in
            guard let item else { return }
            Task {
                guard let d = try? await item.loadTransferable(type: Data.self), let chica = Juego.encoger(d) else { error = "No se pudo abrir esa foto. Prueba con otra."; return }
                juego.foto = chica
                error = nil
            }
        }
    }

    private var retrato: some View {
        ZStack {
            Circle().fill(Color.anil.opacity(0.1))
            if let f = juego.foto, let i = UIImage(data: f) { Image(uiImage: i).resizable().scaledToFill() }
            else { VStack(spacing: 2) { Image(systemName: "camera.fill").font(.title3); Text("Tu foto").font(.redonda(.caption2, .bold)) }.foregroundStyle(Color.anil) }
        }
        .frame(width: 82, height: 82).clipShape(Circle())
        .overlay(Circle().strokeBorder(Color.anil, lineWidth: 3))
    }

    /// Cuatro losas, una por letra.
    private var casillas: some View {
        ZStack {
            TextField("", text: $codigo).focused($foco, equals: .codigo)
                .textInputAutocapitalization(.characters).autocorrectionDisabled().keyboardType(.asciiCapable)
                .foregroundStyle(.clear).tint(.clear).frame(height: 64).accessibilityLabel("Código de la sala")
                .onChange(of: codigo) { _, n in
                    let limpio = String(n.uppercased().filter { $0.isASCII && $0.isLetter }.prefix(4))
                    if limpio != n { codigo = limpio }
                    if limpio.count == 4 { foco = nil }
                }
            HStack(spacing: 10) {
                ForEach(0..<4, id: \.self) { i in
                    let letra = i < codigo.count ? String(Array(codigo)[i]) : ""
                    LetraLosa(letra: letra, activa: foco == .codigo && i == codigo.count)
                }
            }
            .contentShape(Rectangle()).onTapGesture { foco = .codigo }.accessibilityHidden(true)
        }
    }

    private func cambiar(_ a: Bool) {
        error = nil
        withAnimation(.spring(duration: 0.35)) { uniendose = a }
        if a && !juego.nombre.isEmpty { foco = .codigo }
    }

    private func entrar(_ como: @escaping () async -> String?) {
        guard !juego.nombre.trimmingCharacters(in: .whitespaces).isEmpty else { error = "Escribe tu nombre para que te reconozcan."; foco = .nombre; return }
        foco = nil
        error = nil
        ocupado = true
        Task { error = await como(); ocupado = false; if error == nil { juego.codigoDelEnlace = nil } }
    }
}

struct LetraLosa: View {
    let letra: String
    var activa = false
    var body: some View {
        RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.anil)
            .frame(maxWidth: 74).frame(height: 68)
            .overlay { Text(letra).font(.rotulo(38)).foregroundStyle(Color.mango) }
            .overlay { RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(activa ? Color.guayaba : .clear, lineWidth: 4) }
    }
}
