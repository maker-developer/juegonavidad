import SwiftUI

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 255) / 255, green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
    }
    init(css: String) { self.init(hex: UInt32(css.dropFirst(), radix: 16) ?? 0x888888) }
    static let tinta = Color(hex: 0x1B1540)
    static let anil = Color(hex: 0x2B2A8C)
    static let mango = Color(hex: 0xFFC42E)
    static let naranja = Color(hex: 0xFF9F0A)
    static let guayaba = Color(hex: 0xFF6675)
    static let palma = Color(hex: 0x2CC67C)
    static let cielo = Color(hex: 0x2F6BFF)
    static let uva = Color(hex: 0x7A4DF0)
}

extension Font {
    static func redonda(_ estilo: Font.TextStyle, _ peso: Font.Weight = .medium) -> Font { .system(estilo, design: .rounded, weight: peso) }
    static func rotulo(_ lado: CGFloat) -> Font { .custom("Shrikhand-Regular", size: lado, relativeTo: .largeTitle) }
}

extension Sala {
    /// Cada momento del turno tiene su color, para que se note de un vistazo que algo cambió.
    var tono: Color {
        switch phase {
        case .difficulty, .answer: mio ? .mango : .anil
        case .bet: mio ? .anil : .uva
        case .steal: .guayaba
        case .stealAnswer: turn?.thiefId == me ? .mango : .guayaba
        case .reveal: turn?.targetRight == true || turn?.robada == true ? .palma : .anil
        case .miniIntro, .miniShow: .cielo
        case .miniAsk: conBomba && mini?.holder == me ? .guayaba : .cielo
        case .miniResult: mini?.kind == .bomba ? .guayaba : .cielo
        case .finalBet, .finalAsk, .finalResult, .podium: .mango
        case .tieIntro, .tieAsk, .tieResult: .guayaba
        default: .anil
        }
    }
    var oscura: Bool { phase != .podium && [.anil, .uva, .cielo].contains(tono) }
    var sobre: Color { oscura ? .white : .tinta }
}

/// Fondo de color liso con el dibujo de una losa muy tenue.
struct Fondo: View {
    let color: Color
    var body: some View {
        ZStack {
            color
            Canvas { c, t in
                let l: CGFloat = 132
                for f in 0...Int(t.height / l) + 1 {
                    for k in 0...Int(t.width / l) + 1 {
                        let p = CGPoint(x: CGFloat(k) * l - 30, y: CGFloat(f) * l - 40)
                        for r in [l * 0.5, l * 0.34, l * 0.17] {
                            c.stroke(Path(ellipseIn: CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)), with: .color(.white.opacity(0.10)), lineWidth: 9)
                        }
                    }
                }
            }
        }
        .ignoresSafeArea()
        .animation(.easeInOut(duration: 0.35), value: color)
        .accessibilityHidden(true)
    }
}

/// Botón grueso que se hunde al tocarlo.
struct Boton: ButtonStyle {
    var color: Color = .mango
    var texto: Color = .tinta
    var ancho = true
    @Environment(\.isEnabled) private var activo

    func makeBody(configuration c: Configuration) -> some View {
        let forma = RoundedRectangle(cornerRadius: 18, style: .continuous)
        c.label
            .font(.redonda(ancho ? .title3 : .headline, .heavy))
            .multilineTextAlignment(.center)
            .foregroundStyle(texto)
            .padding(.horizontal, 18).padding(.vertical, 8)
            .frame(maxWidth: ancho ? .infinity : nil, minHeight: ancho ? 58 : 46)
            .background(forma.fill(color))
            .offset(y: c.isPressed ? 4 : 0)
            .background(forma.fill(color).overlay(forma.fill(Color.tinta.opacity(0.42))).offset(y: 5))
            .padding(.bottom, 5)
            .opacity(activo ? 1 : 0.5)
            .animation(.easeOut(duration: 0.09), value: c.isPressed)
            .sensoryFeedback(.impact(weight: .medium), trigger: c.isPressed) { _, baja in baja }
    }
}

extension View {
    func tarjeta(_ margen: CGFloat = 18) -> some View {
        padding(margen).frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(.white))
            .foregroundStyle(Color.tinta)
    }
}

/// Pantallas bajas, como la del iPhone SE: todo un poco más apretado para que quepa sin deslizar.
@MainActor let CHICA = UIScreen.main.bounds.height < 700

struct Ave: View {
    enum Gesto: String { case normal, feliz, mal }
    let gesto: Gesto
    var body: some View { Image("ave-\(gesto.rawValue)").resizable().scaledToFit().accessibilityHidden(true) }
}
