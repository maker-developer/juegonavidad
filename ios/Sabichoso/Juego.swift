import SwiftUI

struct Reaccion: Identifiable { let id = UUID(); let quien: String; let emoji: String; let x = Double.random(in: 0.08...0.8) }

/// Todo lo que la app sabe: la sala, quién soy y la conexión.
@MainActor @Observable
final class Juego {
    private(set) var sala: Sala?
    private(set) var conectado = false
    /// Hay una partida guardada y se está volviendo a ella.
    private(set) var volviendo = false
    private(set) var reacciones: [Reaccion] = []
    private(set) var fotos: [String: UIImage] = [:]
    var aviso: String?
    /// Código que llegó en un enlace.
    var codigoDelEnlace: String?

    var nombre: String { didSet { guardado.set(nombre, forKey: "nombre") } }
    var foto: Data? { didSet { guardado.set(foto, forKey: "foto") } }

    static let servidor: URL = {
        #if DEBUG
        if let otra = ProcessInfo.processInfo.environment["SABICHOSO_URL"], let u = URL(string: otra) { return u }
        #endif
        return URL(string: "https://nochebuena-se-juega.onrender.com")!
    }()

    @ObservationIgnored private let guardado = UserDefaults.standard
    @ObservationIgnored private let enchufe = Enchufe(servidor: Juego.servidor)
    /// Diferencia, en milisegundos, entre el reloj del servidor y el de este teléfono.
    @ObservationIgnored private var desfase = 0.0
    @ObservationIgnored private var vuelta = 0
    @ObservationIgnored private var pidiendo: Set<String> = []

    init() {
        nombre = guardado.string(forKey: "nombre") ?? ""
        foto = guardado.data(forKey: "foto")
        volviendo = asiento != nil
        enchufe.alConectar = { [weak self] in self?.entroLaConexion() }
        enchufe.alCortar = { [weak self] in self?.conectado = false }
        enchufe.alRecibir = { [weak self] in self?.llego($0) }
        enchufe.conectar()
        // El alojamiento gratis se duerme si nadie lo visita.
        Task { [weak self] in
            while let self {
                try? await Task.sleep(for: .seconds(240))
                if self.sala != nil { _ = try? await URLSession.shared.data(from: Juego.servidor.appending(path: "salud")) }
            }
        }
    }

    // MARK: Entrar y salir

    func crear() async -> String? { await entrar("crear", ["used": usadas]) }
    func unirse(_ codigo: String) async -> String? {
        await entrar("unirse", ["code": codigo, "used": usadas, "backup": nulo(guardado.string(forKey: "respaldo"))])
    }

    private func entrar(_ evento: String, _ extra: [String: Any]) async -> String? {
        let tope = Date().addingTimeInterval(80)
        while !enchufe.conectado, Date() < tope { try? await Task.sleep(for: .milliseconds(200)) }
        var datos = extra
        datos["name"] = nombre
        datos["photo"] = fotoEnTexto
        guard let r = await enchufe.pedir(evento, datos) else { return "No hay conexión con el juego. Prueba otra vez." }
        guard r.ok, let code = r.code, let token = r.token else { return r.error ?? "No se pudo entrar. Prueba otra vez." }
        asiento = (code, token)
        return nil
    }

    func salir() {
        enchufe.emitir("salir")
        olvidar()
        guardado.removeObject(forKey: "respaldo")
    }

    private func olvidar() { asiento = nil; sala = nil; fotos = [:]; pidiendo = [] }

    private var asiento: (code: String, token: String)? {
        get {
            guard let a = guardado.stringArray(forKey: "asiento"), a.count == 2 else { return nil }
            return (a[0], a[1])
        }
        set { guardado.set(newValue.map { [$0.code, $0.token] }, forKey: "asiento") }
    }
    private var usadas: [String] { guardado.stringArray(forKey: "usadas") ?? [] }
    private var fotoEnTexto: Any { nulo(foto.map { "data:image/jpeg;base64," + $0.base64EncodedString() }) }
    private func nulo(_ s: String?) -> Any { if let s { return s }; return NSNull() }

    // MARK: Conexión

    private func entroLaConexion() {
        conectado = true
        vuelta += 1
        let mia = vuelta
        Task {
            // Solo se abandona la sala si el servidor dice que ya no existe; con mala señal se insiste.
            while let a = asiento, mia == vuelta, enchufe.conectado {
                let r = await enchufe.pedir("volver", ["code": a.code, "token": a.token, "photo": fotoEnTexto,
                                                      "backup": nulo(guardado.string(forKey: "respaldo"))])
                guard mia == vuelta else { return }
                if r?.ok == true { break }
                if r?.gone == true { olvidar(); break }
                try? await Task.sleep(for: .seconds(1.2))
            }
            if mia == vuelta { volviendo = false }
        }
    }

    /// Al volver a la app, la conexión puede estar muerta sin saberlo.
    func despertar() {
        guard asiento != nil, enchufe.conectado else { return }
        Task {
            guard let r = await enchufe.pedir("sincronizar", espera: 3) else { return enchufe.reiniciar() }
            if !r.ok { entroLaConexion() }
        }
    }

    private func llego(_ m: Mensaje) {
        switch m {
        case .estado(let s):
            guard asiento == nil || asiento?.code == s.code else { return }
            desfase = s.now - Date().timeIntervalSince1970 * 1000
            let antes = sala
            withAnimation(.spring(duration: 0.45, bounce: 0.2)) { sala = s }
            volviendo = false
            if antes?.clave != s.clave || antes?.mini?.holder != s.mini?.holder { Sonido.uno.tocar(s) }
        case .respaldo(let copia): guardado.set(copia, forKey: "respaldo")
        case .usadas(let ids):
            let nuevas = usadas + ids.filter { !Set(usadas).contains($0) }
            guardado.set(Array(nuevas.suffix(1500)), forKey: "usadas")
        case .reaccion(let id, let emoji):
            let r = Reaccion(quien: sala?.nombre(id) ?? "", emoji: emoji)
            reacciones = reacciones.suffix(24) + [r]
            Task { try? await Task.sleep(for: .seconds(3)); reacciones.removeAll { $0.id == r.id } }
        case .expulsado: olvidar(); aviso = "Quien creó la sala te sacó de la partida."
        case .otro: break
        }
    }

    // MARK: Jugar

    func hacer(_ tipo: String, _ valor: Any? = nil, id: String? = nil) {
        var a: [String: Any] = ["type": tipo]
        if let valor { a["value"] = valor }
        if let id { a["id"] = id }
        enchufe.emitir("accion", a)
    }
    func empezar(_ minutos: Int, _ paquete: Paquete) { enchufe.emitir("accion", ["type": "start", "minutes": minutos, "pack": paquete.rawValue]) }
    func reaccionar(_ emoji: String) { enchufe.emitir("reaccion", ["emoji": emoji]) }

    /// Milisegundos que le quedan a esta fase.
    func restante(_ s: Sala, _ ahora: Date = .now) -> Double {
        max(0, s.paused ?? s.endsAt - (ahora.timeIntervalSince1970 * 1000 + desfase))
    }

    // MARK: Fotos

    static func enlaceFoto(_ s: Sala, _ j: Jugador) -> String? { j.photo > 0 ? "foto/\(s.code)/\(j.id)?v=\(j.photo)" : nil }
    func cargar(_ ruta: String) async {
        guard fotos[ruta] == nil, pidiendo.insert(ruta).inserted, let u = URL(string: ruta, relativeTo: Juego.servidor) else { return }
        if let (d, _) = try? await URLSession.shared.data(from: u), let i = UIImage(data: d) { fotos[ruta] = i }
        pidiendo.remove(ruta)
    }

    /// Recorta la foto en cuadrado y la reduce antes de enviarla.
    nonisolated static func encoger(_ datos: Data) -> Data? {
        guard let i = UIImage(data: datos) else { return nil }
        let lado = 256.0
        let k = lado / min(i.size.width, i.size.height)
        let t = CGSize(width: i.size.width * k, height: i.size.height * k)
        let f = UIGraphicsImageRendererFormat()
        f.scale = 1
        f.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: lado, height: lado), format: f).image { _ in
            i.draw(in: CGRect(x: (lado - t.width) / 2, y: (lado - t.height) / 2, width: t.width, height: t.height))
        }.jpegData(compressionQuality: 0.82)
    }

    /// `sabichoso://sala/ABCD` o el enlace de la web `…/?sala=ABCD`.
    func abrir(_ url: URL) {
        let deLaWeb = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "sala" }?.value
        codigoDelEnlace = String((deLaWeb ?? url.lastPathComponent).uppercased().filter(\.isLetter).prefix(4))
    }
    func invitacion(_ s: Sala) -> URL { URL(string: "/?sala=\(s.code)", relativeTo: Juego.servidor)!.absoluteURL }
}
