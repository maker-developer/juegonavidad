import Foundation

/// Cliente mínimo de Socket.IO (protocolo 5 sobre Engine.IO 4) con el WebSocket del sistema.
/// Se reconecta solo hasta que se le diga lo contrario.
@MainActor
final class Enchufe {
    var alConectar: () -> Void = {}
    var alCortar: () -> Void = {}
    var alRecibir: (Mensaje) -> Void = { _ in }
    private(set) var conectado = false

    private let url: URL
    private var tarea: URLSessionWebSocketTask?
    private var bucle: Task<Void, Never>?
    private var esperas: [Int: CheckedContinuation<Respuesta?, Never>] = [:]
    private var cuenta = 0
    private var ultimo = Date()
    private var fallos = 0

    init(servidor: URL) {
        var c = URLComponents(url: servidor, resolvingAgainstBaseURL: false)!
        c.scheme = c.scheme == "http" ? "ws" : "wss"
        c.path = "/socket.io/"
        c.queryItems = [.init(name: "EIO", value: "4"), .init(name: "transport", value: "websocket")]
        url = c.url!
    }

    func conectar() {
        guard bucle == nil else { return }
        bucle = Task { [weak self] in
            while !Task.isCancelled {
                guard let self else { return }
                await self.sesion()
                self.fallos += 1
                try? await Task.sleep(for: .milliseconds(min(2000, 400 * self.fallos)))
            }
        }
    }

    /// Corta la conexión actual; el bucle abre otra enseguida.
    func reiniciar() {
        fallos = 0
        tarea?.cancel(with: .goingAway, reason: nil)
    }

    func emitir(_ evento: String, _ datos: [String: Any] = [:]) {
        guard conectado else { return }
        enviar("42" + json([evento, datos]))
    }

    func pedir(_ evento: String, _ datos: [String: Any] = [:], espera: Double = 12) async -> Respuesta? {
        guard conectado else { return nil }
        cuenta += 1
        let id = cuenta
        return await withCheckedContinuation { c in
            esperas[id] = c
            enviar("42\(id)" + json([evento, datos]))
            Task { [weak self] in
                try? await Task.sleep(for: .seconds(espera))
                self?.esperas.removeValue(forKey: id)?.resume(returning: nil)
            }
        }
    }

    private func sesion() async {
        let t = URLSession.shared.webSocketTask(with: url)
        t.maximumMessageSize = 4 << 20
        tarea = t
        ultimo = .now
        t.resume()
        // El servidor saluda cada 10 s. Si calla, la conexión está muerta aunque el sistema no lo sepa.
        // Al principio se espera más: el alojamiento gratis tarda en despertar.
        let vigia = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                guard let self else { return }
                if Date().timeIntervalSince(self.ultimo) > (self.conectado ? 26 : 75) { t.cancel(with: .goingAway, reason: nil) }
            }
        }
        while let mensaje = try? await t.receive() {
            ultimo = .now
            if case .string(let texto) = mensaje, !recibir(texto) { break }
        }
        vigia.cancel()
        t.cancel(with: .goingAway, reason: nil)
        let pendientes = esperas
        esperas = [:]
        pendientes.values.forEach { $0.resume(returning: nil) }
        if conectado { conectado = false; alCortar() }
    }

    /// Devuelve `false` si hay que cerrar.
    private func recibir(_ texto: String) -> Bool {
        if texto.hasPrefix("0") { enviar("40") }
        else if texto == "2" { enviar("3") }
        else if texto.hasPrefix("40") { conectado = true; fallos = 0; alConectar() }
        else if texto.hasPrefix("41") || texto.hasPrefix("44") { return false }
        else if texto.hasPrefix("42") {
            do { alRecibir(try JSONDecoder().decode(Mensaje.self, from: Data(texto.dropFirst(2).utf8))) }
            catch { print("mensaje ilegible:", error) }
        } else if texto.hasPrefix("43") {
            let resto = texto.dropFirst(2)
            let id = Int(resto.prefix { $0.isNumber }) ?? -1
            let r = try? JSONDecoder().decode([Respuesta].self, from: Data(resto.drop { $0.isNumber }.utf8))
            esperas.removeValue(forKey: id)?.resume(returning: r?.first)
        }
        return true
    }

    private func enviar(_ texto: String) { tarea?.send(.string(texto)) { _ in } }
    private func json(_ v: [Any]) -> String {
        (try? JSONSerialization.data(withJSONObject: v)).map { String(decoding: $0, as: UTF8.self) } ?? "[]"
    }
}
