import AVFoundation

/// Los sonidos se fabrican al momento, sin archivos. Respetan el botón de silencio del teléfono.
@MainActor
final class Sonido {
    static let uno = Sonido()
    enum Onda { case triangulo, cuadrada, sierra }

    var activo = UserDefaults.standard.object(forKey: "sonido") as? Bool ?? true {
        didSet { UserDefaults.standard.set(activo, forKey: "sonido"); if activo { notas([523, 784], 0.09) } }
    }
    private let motor = AVAudioEngine()
    private let nodo = AVAudioPlayerNode()
    private let formato = AVAudioFormat(standardFormatWithSampleRate: 44_100, channels: 1)!

    private init() {
        try? AVAudioSession.sharedInstance().setCategory(.ambient)
        motor.attach(nodo)
        motor.connect(nodo, to: motor.mainMixerNode, format: formato)
    }

    private func notas(_ tonos: [Double], _ largo: Double = 0.12, _ onda: Onda = .triangulo, _ volumen: Double = 0.3) {
        guard activo else { return }
        if !motor.isRunning { do { try motor.start() } catch { return } }
        let hz = formato.sampleRate
        let paso = Int(largo * hz)
        let total = paso * tonos.count + paso
        guard let b = AVAudioPCMBuffer(pcmFormat: formato, frameCapacity: AVAudioFrameCount(total)), let canal = b.floatChannelData?[0] else { return }
        b.frameLength = AVAudioFrameCount(total)
        for i in 0..<total { canal[i] = 0 }
        for (n, f) in tonos.enumerated() {
            for i in 0..<min(paso * 2, total - n * paso) {
                let t = Double(i) / hz
                let v = (t * f).truncatingRemainder(dividingBy: 1)
                let s: Double = switch onda {
                case .triangulo: 4 * abs(v - 0.5) - 1
                case .cuadrada: v < 0.5 ? 1 : -1
                case .sierra: 2 * v - 1
                }
                let ataque = min(1, t / 0.004)
                canal[n * paso + i] += Float(s * volumen * ataque * exp(-4.5 * t / largo))
            }
        }
        nodo.scheduleBuffer(b, at: nil, options: .interrupts)
        nodo.play()
    }

    /// La mecha de la bomba.
    func tic() { notas([1400], 0.03, .cuadrada, 0.04) }

    func tocar(_ r: Sala) {
        let bien: [Double] = [523, 659, 784, 1047], mal: [Double] = [311, 233, 175]
        switch r.phase {
        case .spin: notas((0..<22).map { 420 + Double($0 % 2) * 90 }, 0.18, .cuadrada, 0.05)
        case .bet: notas([392, 523])
        case .miniAsk where r.mini?.kind == .reflejos: notas([1568], 0.3)
        case .miniAsk where r.mini?.kind == .bomba: notas([880, 660], 0.06)
        case .answer, .miniAsk, .finalAsk, .tieAsk: notas([523, 659, 784])
        case .card: notas([392, 523, 659, 988], 0.12)
        case .miniShow: r.mini?.duel != nil ? notas([1200, 900, 1500], 0.07, .cuadrada, 0.06) : notas([440], 0.2)
        case .miniResult:
            if r.mini?.kind == .bomba { notas([140, 90, 60], 0.28, .sierra, 0.4) } else { notas(r.mini?.winners.isEmpty == false ? [659, 784, 1047] : [311, 233], 0.12) }
        case .steal: notas([330, 262, 330, 262], 0.13, .sierra, 0.12)
        case .stealAnswer: notas([880, 1175], 0.08)
        case .reveal: r.turn?.targetRight == true || r.turn?.robada == true ? notas(bien, 0.11) : notas(mal, 0.2)
        case .rolling: notas((0..<12).map { _ in Double.random(in: 180...380) }, 0.11, .cuadrada, 0.08)
        case .landed: r.move?.icon == .carbon || r.move?.icon == .salida ? notas([262, 196], 0.2) : notas([659, 880])
        case .tieIntro: notas([330, 330, 330, 262], 0.16, .sierra, 0.12)
        case .tieResult: r.tie?.winner != nil ? notas(bien, 0.11) : notas(mal, 0.2)
        case .miniIntro, .finalBet: notas([523, 523, 659, 784, 659, 1047])
        case .podium: notas([523, 523, 523, 659, 784, 659, 784, 1047], 0.17)
        default: break
        }
    }
}
